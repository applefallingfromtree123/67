// Racing World 서버 - Express(정적 파일) + WebSocket(멀티플레이/채팅/경매장/프로필)
import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { db, load, markDirty } from './db.js';
import { CAR_BY_ID } from '../shared/cars.js';
import * as E from '../shared/economy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PORT = process.env.PORT || 3000;

load();

const app = express();
app.disable('x-powered-by');
app.use('/vendor/three', express.static(path.join(ROOT, 'node_modules/three'), { maxAge: '7d' }));
app.use('/shared', express.static(path.join(ROOT, 'shared')));
app.use(express.static(path.join(ROOT, 'client')));
app.get('/health', (req, res) => res.json({ ok: true, players: clients.size }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });

const clients = new Map(); // ws -> {id, token, name, state, lastChat, chatCount}
let nextId = 1;

function send(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(msg, except) {
  const s = JSON.stringify(msg);
  for (const [ws] of clients) if (ws !== except && ws.readyState === 1) ws.send(s);
}
function profileOf(c) { return c && c.token ? db.profiles[c.token] : null; }
function cleanText(t, n) { return String(t || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n); }

function sendProfile(ws, c) { send(ws, { t: 'profile', profile: profileOf(c) }); }
function findClientByToken(token) { for (const [ws, c] of clients) if (c.token === token) return ws; return null; }

// ---------- 경매장 ----------
function publicAuction(a) {
  return { id: a.id, seller: a.sellerName, car: a.car, start: a.start, buyout: a.buyout, bid: a.bid,
    bidder: a.bidderName || null, ends: a.ends, bids: a.bids || 0 };
}
function settleAuctions() {
  const now = Date.now();
  let changed = false;
  for (const a of db.auctions) {
    if (a.done || a.ends > now) continue;
    a.done = true; changed = true;
    const seller = db.profiles[a.seller];
    if (a.bidder && db.profiles[a.bidder]) {
      const buyer = db.profiles[a.bidder];
      buyer.cars.push({ ...a.car, uid: E.newUid() });
      if (seller) seller.credits += Math.round(a.bid * 0.95); // 수수료 5%
      notify(a.bidder, `경매 낙찰! ${CAR_BY_ID[a.car.carId].name}`);
      notify(a.seller, `경매 판매 완료: ${a.bid.toLocaleString()} CR (수수료 5%)`);
    } else if (seller) {
      seller.cars.push(a.car); // 유찰 → 반환
      notify(a.seller, `유찰되어 차량이 반환되었습니다: ${CAR_BY_ID[a.car.carId].name}`);
    }
  }
  if (changed) {
    db.auctions = db.auctions.filter(a => !a.done || a.ends > now - 3600e3).filter(a => !a.done);
    markDirty();
    broadcast({ t: 'auctions', list: db.auctions.map(publicAuction) });
  }
}
setInterval(settleAuctions, 5000).unref();
function notify(token, text) {
  const ws = findClientByToken(token);
  if (ws) { send(ws, { t: 'notice', text }); sendProfile(ws, clients.get(ws)); }
}

// 서버 NPC 경매 매물 (경매장이 비지 않도록)
function seedAuctions() {
  const live = db.auctions.filter(a => a.seller === 'npc').length;
  const ids = Object.keys(CAR_BY_ID);
  for (let i = live; i < 12; i++) {
    const id = ids[Math.floor(Math.random() * ids.length)];
    const car = E.makeOwnedCar(id);
    const c = CAR_BY_ID[id];
    for (const k of Object.keys(car.up)) car.up[k] = Math.floor(Math.random() * 3);
    car.paint.body = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
    const start = Math.round(c.price * (0.55 + Math.random() * 0.3) / 1000) * 1000;
    db.auctions.push({ id: db.auctionSeq++, seller: 'npc', sellerName: 'RW 딜러', car, start,
      buyout: Math.round(start * 1.6 / 1000) * 1000, bid: 0, ends: Date.now() + (20 + Math.random() * 100) * 60e3 });
  }
  markDirty();
}
seedAuctions();
setInterval(seedAuctions, 10 * 60e3).unref();

// ---------- WebSocket ----------
wss.on('connection', (ws) => {
  const c = { id: nextId++, token: null, name: 'Guest', state: null, chatT: 0, chatN: 0, alive: true };
  clients.set(ws, c);
  ws.on('pong', () => { c.alive = true; });
  send(ws, { t: 'hello', id: c.id });

  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    const reply = (data) => send(ws, { t: 'res', rid: m.rid, ...data });
    const p = profileOf(c);
    switch (m.t) {
      case 'login': {
        let token = typeof m.token === 'string' && m.token.length === 48 ? m.token : null;
        if (!token || !db.profiles[token]) {
          const backup = E.sanitizeProfile(m.backup);
          token = token || crypto.randomBytes(24).toString('hex');
          db.profiles[token] = backup || E.newProfile(cleanText(m.name, 16) || 'Driver');
          markDirty();
        }
        E.migrateProfile(db.profiles[token]); markDirty();
        c.token = token; c.name = db.profiles[token].name;
        reply({ ok: true, token, profile: db.profiles[token] });
        send(ws, { t: 'auctions', list: db.auctions.map(publicAuction) });
        send(ws, { t: 'players', list: [...clients.values()].filter(o => o.state && o !== c).map(o => ({ id: o.id, name: o.name, s: o.state })) });
        broadcast({ t: 'sys', text: `${c.name} 님이 접속했습니다` }, ws);
        break;
      }
      case 'state': { // 위치 동기화
        if (!c.token) return;
        const s = m.s; if (!s || !Array.isArray(s.p)) return;
        c.state = { p: s.p.slice(0, 3).map(Number), q: (s.q || []).slice(0, 4).map(Number), v: +s.v || 0, car: String(s.car || ''), col: String(s.col || '#ffffff').slice(0, 7) };
        break;
      }
      case 'chat': {
        if (!c.token) return;
        const now = Date.now();
        if (now - c.chatT > 10000) { c.chatT = now; c.chatN = 0; }
        if (++c.chatN > 6) return send(ws, { t: 'sys', text: '채팅을 너무 빨리 보내고 있습니다' });
        const text = cleanText(m.text, 160); if (!text) return;
        broadcast({ t: 'chat', from: c.name, id: c.id, text, lv: p ? p.level : 1 });
        break;
      }
      case 'act': { // 프로필 액션 (서버 권한)
        if (!p) return reply({ ok: false, err: '로그인 필요' });
        const a = m.a || {};
        let r;
        switch (a.type) {
          case 'starter': r = E.actPickStarter(p, a.carId); break;
          case 'buy': r = E.actBuyCar(p, a.carId); break;
          case 'sell': r = E.actSellCar(p, a.uid); break;
          case 'upgrade': r = E.actUpgrade(p, a.uid, a.key, a.level); break;
          case 'paint': r = E.actPaint(p, a.uid, a.paint || {}); break;
          case 'tune': r = E.actTune(p, a.uid, a.tune || {}); break;
          case 'select': r = E.actSelect(p, a.uid); break;
          case 'reward': r = E.actReward(p, a.r || {}); break;
          case 'wheelspin': r = E.actWheelspin(p); break;
          case 'story': r = E.actStory(p, a.ch | 0); break;
          case 'rename': { const n = cleanText(a.name, 16); if (n) { p.name = n; c.name = n; } r = { ok: !!n }; break; }
          default: r = { ok: false, err: '알 수 없는 액션' };
        }
        if (r.ok) markDirty();
        reply({ ...r, profile: p });
        break;
      }
      case 'auctionList': reply({ ok: true, list: db.auctions.map(publicAuction) }); break;
      case 'auctionCreate': {
        if (!p) return;
        const i = p.cars.findIndex(x => x.uid === m.uid);
        if (i < 0) return reply({ ok: false, err: '차량 없음' });
        if (p.cars.length <= 1) return reply({ ok: false, err: '마지막 차량은 출품할 수 없습니다' });
        if (db.auctions.filter(a => a.seller === c.token).length >= 5) return reply({ ok: false, err: '동시에 5대까지 출품 가능' });
        const start = Math.max(1000, Math.min(50e6, Math.round(+m.start || 0)));
        const buyout = m.buyout ? Math.max(start, Math.min(100e6, Math.round(+m.buyout))) : 0;
        const hours = [0.5, 1, 3, 6, 12, 24].includes(+m.hours) ? +m.hours : 1;
        const [car] = p.cars.splice(i, 1);
        if (p.current === car.uid) p.current = p.cars[0].uid;
        const a = { id: db.auctionSeq++, seller: c.token, sellerName: p.name, car, start, buyout, bid: 0, ends: Date.now() + hours * 3600e3 };
        db.auctions.push(a); markDirty();
        reply({ ok: true, profile: p });
        broadcast({ t: 'auctions', list: db.auctions.map(publicAuction) });
        broadcast({ t: 'sys', text: `경매장 신규 출품: ${CAR_BY_ID[car.carId].name}` });
        break;
      }
      case 'auctionBid': case 'auctionBuyout': {
        if (!p) return;
        const a = db.auctions.find(x => x.id === m.id && !x.done && x.ends > Date.now());
        if (!a) return reply({ ok: false, err: '종료된 경매입니다' });
        if (a.seller === c.token) return reply({ ok: false, err: '본인 출품입니다' });
        const isBuyout = m.t === 'auctionBuyout';
        if (isBuyout && !a.buyout) return reply({ ok: false, err: '즉시구매 불가' });
        const amount = isBuyout ? a.buyout : Math.round(+m.amount || 0);
        const min = a.bid ? Math.ceil(a.bid * 1.05) : a.start;
        if (!isBuyout && amount < min) return reply({ ok: false, err: `최소 입찰가 ${min.toLocaleString()} CR` });
        if (p.credits < amount) return reply({ ok: false, err: '크레딧이 부족합니다' });
        // 이전 입찰자 환불
        if (a.bidder && db.profiles[a.bidder]) { db.profiles[a.bidder].credits += a.bid; notify(a.bidder, `상위 입찰 발생 - ${a.bid.toLocaleString()} CR 환불`); }
        p.credits -= amount; a.bid = amount; a.bidder = c.token; a.bidderName = p.name; a.bids = (a.bids || 0) + 1;
        if (isBuyout) a.ends = Date.now() - 1;
        else if (a.ends - Date.now() < 60e3) a.ends += 60e3; // 막판 입찰 연장
        markDirty();
        reply({ ok: true, profile: p });
        if (isBuyout) settleAuctions(); else broadcast({ t: 'auctions', list: db.auctions.map(publicAuction) });
        break;
      }
      case 'leaderboard': {
        const list = Object.values(db.profiles).sort((a, b) => b.xp - a.xp).slice(0, 30)
          .map(x => ({ name: x.name, level: x.level, xp: x.xp, wins: x.stats.wins, drift: x.stats.driftBest, speed: x.stats.speedBest }));
        reply({ ok: true, list });
        break;
      }
      case 'ping': reply({ ok: true, now: Date.now() }); break;
    }
  });

  ws.on('close', () => {
    clients.delete(ws);
    broadcast({ t: 'leave', id: c.id });
    if (c.token) broadcast({ t: 'sys', text: `${c.name} 님이 나갔습니다` });
  });
});

// 위치 브로드캐스트 10Hz
setInterval(() => {
  const list = [];
  for (const c of clients.values()) if (c.state) list.push({ id: c.id, name: c.name, s: c.state });
  if (list.length) broadcast({ t: 'pos', list });
}, 100).unref();

// 연결 유지 확인
setInterval(() => {
  for (const [ws, c] of clients) { if (!c.alive) { ws.terminate(); continue; } c.alive = false; ws.ping(); }
}, 30000).unref();

server.listen(PORT, () => console.log(`Racing World server on :${PORT}`));
