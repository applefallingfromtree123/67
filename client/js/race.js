// 이벤트: 서킷 레이스(AI), 타임어택, 드리프트 존, 스피드 트랩
import * as THREE from 'three';
import { CARS, CAR_BY_ID } from '/shared/cars.js';
import { carStats, defaultUpgrades, defaultTune, defaultPaint, classColor } from '/shared/economy.js';
import { CIRCUITS, DRIFT_ZONES } from './tracks.js';
import { Vehicle } from './physics.js';
import { createCarModel } from './carModel.js';

const AI_NAMES = ['Kai', 'Mina', 'Leo', 'Yuna', 'Diego', 'Sora', 'Hana', 'Max', 'Rin', 'Theo', 'Ava', 'Jin', 'Nico', 'Lena', 'Ravi', 'Ivy'];

function labelSprite(text, sub, color = '#ffd23f') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,12,18,0.78)'; roundRect(g, 4, 4, 504, 152, 26); g.fill();
  g.fillStyle = color; g.fillRect(4, 4, 12, 152);
  g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.fillText(text, 34, 70);
  g.fillStyle = '#c8cdd6'; g.font = '30px sans-serif'; g.fillText(sub, 34, 122);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, fog: false }));
  s.scale.set(16, 5, 1); s.renderOrder = 10;
  return s;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

export class Events {
  constructor(game) {
    this.g = game; this.world = game.world; this.scene = game.scene;
    this.markers = []; this.active = null; this.ai = [];
    this.buildMarkers();
  }

  buildMarkers() {
    const W = this.world;
    const beamGeo = new THREE.CylinderGeometry(4, 4, 160, 24, 1, true); beamGeo.translate(0, 80, 0);
    const ringGeo = new THREE.RingGeometry(5, 6.5, 40); ringGeo.rotateX(-Math.PI / 2);
    const mk = (kind, title, sub, x, z, color, data) => {
      const y = W.heightAt(x, z);
      const grp = new THREE.Group(); grp.position.set(x, y, z);
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
      grp.add(new THREE.Mesh(beamGeo, mat));
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
      ring.position.y = 0.3; grp.add(ring);
      const lab = labelSprite(title, sub, '#' + new THREE.Color(color).getHexString()); lab.position.y = 12; grp.add(lab);
      this.scene.add(grp);
      const m = { kind, title, sub, x, z, color, grp, data, label: lab };
      this.markers.push(m); return m;
    };
    // 서킷
    for (const c of CIRCUITS) {
      const r = W.roads.find(r => r.id === c.id); const n = r.pts.length;
      const p = r.pts[(n - 12) % n];
      mk('race', c.name, `서킷 레이스 · ${c.laps}랩 · ${(r.len / 1000).toFixed(1)}km`, p.x, p.z, 0xffb300, { road: r, circuit: c });
      const q = r.pts[(n - 40) % n]; const nx = q.dz, nz = -q.dx;
      mk('timeattack', c.name + ' 타임어택', '솔로 랩 타임 도전', q.x + nx * (r.width / 2 + 10), q.z + nz * (r.width / 2 + 10), 0x31c4ff, { road: r, circuit: c });
    }
    // 드리프트 존
    for (const dz of DRIFT_ZONES) {
      const r = W.roads.find(r => r.id === dz.road); const n = r.pts.length;
      const a = Math.floor(dz.from * n), b = Math.floor(dz.to * n);
      const p = r.pts[a];
      const m = mk('drift', dz.name, '구간 내 드리프트 점수 경쟁', p.x, p.z, 0xff3df2, { road: r, a, b });
      m.passive = true; m.grp.children[0].material.opacity = 0.12;
    }
    // 스피드 트랩 (고속도로 중간 지점)
    const hws = W.roads.filter(r => r.kind === 'highway').sort((a, b) => b.len - a.len).slice(0, 6);
    hws.forEach((r, i) => {
      const k = Math.floor(r.pts.length * 0.5);
      // 가장 직선적인 구간 근처로
      let best = k, bc = 1e9;
      for (let j = Math.floor(r.pts.length * 0.25); j < r.pts.length * 0.75; j += 5) {
        const a = r.pts[j - 10], b = r.pts[j + 10]; if (!a || !b) continue;
        const c = Math.abs(a.dx * b.dz - a.dz * b.dx); if (c < bc) { bc = c; best = j; }
      }
      const p = r.pts[best];
      const m = mk('speedtrap', `스피드 트랩 #${i + 1}`, '최고 속도로 통과하세요', p.x, p.z, 0x2ee68a, { road: r, idx: best });
      m.passive = true;
    });
    this.speedBest = JSON.parse(localStorage.getItem('rw_traps') || '{}');
    this.driftBest = JSON.parse(localStorage.getItem('rw_driftzones') || '{}');
  }

  // 근처 마커 (UI 프롬프트용)
  nearby(pos) {
    if (this.active) return null;
    for (const m of this.markers) {
      if (m.passive) continue;
      if ((m.x - pos.x) ** 2 + (m.z - pos.z) ** 2 < 15 * 15) return m;
    }
    return null;
  }

  update(dt) {
    const v = this.g.player.veh, pos = v.pos;
    // 마커 애니메이션 + 거리에 따른 라벨 크기
    const cam = this.g.camera.position;
    for (const m of this.markers) {
      const d = Math.hypot(m.x - cam.x, m.z - cam.z);
      m.grp.visible = d < 2200 && (!this.active || this.active.marker === m) && !this.g.paused;
      m.label.visible = d > 25 && d < (m.kind === 'race' ? 1600 : 700);
      const s = Math.max(1, d / 80); m.label.scale.set(16 * s * 0.6, 5 * s * 0.6, 1); m.label.position.y = 10 + s * 2;
      m.grp.children[1].rotation.y += dt;
    }
    // 스피드 트랩
    for (const m of this.markers) {
      if (m.kind !== 'speedtrap') continue;
      const d2 = (m.x - pos.x) ** 2 + (m.z - pos.z) ** 2;
      if (d2 < 14 * 14) {
        if (!m.cool) {
          m.cool = true;
          const kmh = Math.round(v.kmh);
          const prev = this.speedBest[m.title] || 0;
          const stars = kmh >= 300 ? 3 : kmh >= 220 ? 2 : kmh >= 150 ? 1 : 0;
          this.g.ui.popup(`📸 ${m.title}`, `${kmh} km/h ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}${kmh > prev ? '  신기록!' : ''}`, '#2ee68a');
          if (kmh > prev) { this.speedBest[m.title] = kmh; localStorage.setItem('rw_traps', JSON.stringify(this.speedBest)); }
          this.g.reward({ type: 'skill', xp: 50 + stars * 150, credits: stars * 800, speed: kmh }, false);
          this.g.audio.chime();
        }
      } else if (d2 > 40 * 40) m.cool = false;
    }
    // 드리프트 존 (자유주행 중 자동)
    if (!this.active || this.active.kind === 'drift') this.updateDriftZones(dt);
    if (this.active && this.active.update) this.active.update(dt);
  }

  updateDriftZones() {
    const v = this.g.player.veh;
    if (this.active && this.active.kind === 'drift') {
      const z = this.active; const r = z.road;
      const idx = trackIndex(r, v.pos, z.idx, 40); z.idx = idx;
      z.score = this.g.skills.total - z.startTotal + this.g.skills.chain;
      this.g.ui.setEventHud(`<b>${z.marker.title}</b><br>드리프트 점수 <span class="big">${Math.round(z.score).toLocaleString()}</span><br><small>남은 구간 ${Math.max(0, Math.round((r.dist[z.b] - r.dist[idx]) ))}m</small>`);
      const off = Math.hypot(r.pts[idx].x - v.pos.x, r.pts[idx].z - v.pos.z) > 45;
      if (idx >= z.b - 2 || off || idx < z.a - 15) {
        this.g.skills.bank();
        const score = Math.round(this.g.skills.total - z.startTotal);
        const prev = this.driftBest[z.marker.title] || 0;
        const stars = score >= 60000 ? 3 : score >= 25000 ? 2 : score >= 8000 ? 1 : 0;
        if (off || idx < z.a - 15) this.g.ui.popup('드리프트 존 이탈', '코스를 벗어났습니다', '#ff3df2');
        else {
          this.g.ui.popup(`🌀 ${z.marker.title}`, `${score.toLocaleString()} 점 ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}${score > prev ? '  신기록!' : ''}`, '#ff3df2');
          if (score > prev) { this.driftBest[z.marker.title] = score; localStorage.setItem('rw_driftzones', JSON.stringify(this.driftBest)); }
          this.g.reward({ type: 'drift', xp: 100 + stars * 400, credits: stars * 2000 + Math.min(10000, score / 10), drift: score }, true);
        }
        this.active = null; this.g.ui.setEventHud('');
      }
      return;
    }
    for (const m of this.markers) {
      if (m.kind !== 'drift') continue;
      if ((m.x - v.pos.x) ** 2 + (m.z - v.pos.z) ** 2 < 18 * 18 && v.speed > 5) {
        const r = m.data.road;
        this.active = { kind: 'drift', marker: m, road: r, a: m.data.a, b: m.data.b, idx: m.data.a, startTotal: this.g.skills.total + this.g.skills.chain, score: 0 };
        this.g.skills.bank(); this.active.startTotal = this.g.skills.total;
        this.g.ui.popup('드리프트 존 시작!', m.title, '#ff3df2');
        this.g.audio.chime();
        break;
      }
    }
  }

  start(m) {
    if (m.kind === 'race') this.startRace(m, false);
    if (m.kind === 'timeattack') this.startRace(m, true);
  }

  // ---------------- 레이스 ----------------
  startRace(m, solo) {
    const g = this.g, r = m.data.road, c = m.data.circuit, n = r.pts.length;
    const player = g.player;
    const st = player.veh.stats;
    // AI 차량: 같은 클래스 근처 PI
    const pool = CARS.filter(x => Math.abs(carStats(x.id).pi - st.pi) < 45);
    const pool2 = pool.length >= 7 ? pool : CARS.slice().sort((a, b) => Math.abs(carStats(a.id).pi - st.pi) - Math.abs(carStats(b.id).pi - st.pi)).slice(0, 12);
    const count = solo ? 0 : 7;
    const gridSlots = [];
    for (let i = 0; i < count + 1; i++) {
      const row = Math.floor(i / 2), col = i % 2 ? 1 : -1;
      const idx = (n - 3 - row * 3) % n; // 4m 간격 샘플 → 12m
      const p = r.pts[(idx + n) % n];
      const nx = p.dz, nz = -p.dx; const lat = col * r.width * 0.22;
      gridSlots.push({ x: p.x + nx * lat, z: p.z + nz * lat, yaw: Math.atan2(p.dx, p.dz) });
    }
    const playerSlot = solo ? 0 : 5;
    this.clearAI();
    const names = AI_NAMES.slice().sort(() => Math.random() - 0.5);
    let si = 0;
    for (let i = 0; i < count + 1; i++) {
      if (i === playerSlot) continue;
      const car = pool2[Math.floor(Math.random() * pool2.length)];
      const up = defaultUpgrades();
      const paint = defaultPaint(car); paint.body = '#' + new THREE.Color().setHSL(Math.random(), 0.7, 0.45).getHexString(); paint.number = 2 + si;
      if (Math.random() < 0.4) { paint.stripe = ['center', 'twin', 'livery', 'side'][si % 4]; }
      const veh = new Vehicle(this.world, car.id, up, defaultTune());
      veh.assist = { tcs: true, stm: true, abs: true };
      const model = createCarModel(car, paint);
      model.group.traverse(o => { if (o.isMesh) o.castShadow = g.quality === 'high'; });
      this.scene.add(model.group);
      const s = gridSlots[i]; veh.place(s.x, s.z, s.yaw);
      const voice = g.audio.createEngine(car, false);
      this.ai.push({ veh, model, car, name: names[si % names.length], voice, idx: (n - 3 - Math.floor(i / 2) * 3 + n) % n, lap: 0, lane: (i % 2 ? 1 : -1) * (0.15 + Math.random() * 0.2), skill: 0.9 + Math.random() * 0.08, finished: null, prog: 0 });
      si++;
    }
    const ps = gridSlots[playerSlot];
    player.veh.place(ps.x, ps.z, ps.yaw);
    const laps = solo ? 3 : c.laps;
    const race = {
      kind: solo ? 'timeattack' : 'race', marker: m, road: r, circuit: c, laps, t: -4, started: false, idx: (n - 3 - Math.floor(playerSlot / 2) * 3 + n) % n,
      lap: 0, lapStart: 0, best: null, lapTimes: [], finished: null, results: [], prog: 0,
      update: dt => this.updateRace(dt), passedHalf: false,
    };
    // 시작 그리드는 출발선 뒤 → 랩 카운트 보정 (첫 통과 시 lap 1 시작)
    race.lap = 0; for (const a of this.ai) a.lap = 0;
    this.active = race;
    g.input.enabled = false;
    g.ui.closeMenu();
    g.ui.showCountdown();
    g.camMode = g.camMode === 'cockpit' ? 'cockpit' : 'chase';
    this.checkpointMesh(r);
  }

  checkpointMesh(r) {
    // 출발/결승선 강조 라인
    if (this.finishLine) this.scene.remove(this.finishLine);
    const p = r.pts[0];
    const geo = new THREE.PlaneGeometry(r.width, 2.5); geo.rotateX(-Math.PI / 2);
    const tex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 16; const g = c.getContext('2d'); for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8); } const t = new THREE.CanvasTexture(c); return t; })();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    mesh.position.set(p.x, p.y + 0.12, p.z); mesh.rotation.y = Math.atan2(p.dx, p.dz);
    this.scene.add(mesh); this.finishLine = mesh;
  }

  updateRace(dt) {
    const g = this.g, R = this.active, r = R.road, n = r.pts.length, v = g.player.veh;
    R.t += dt;
    if (!R.started) {
      v.vx = v.vy = v.r = 0;
      const cd = Math.ceil(-R.t);
      if (cd !== R.lastCd) { R.lastCd = cd; if (cd > 0 && cd <= 3) { g.ui.countdown(String(cd)); g.audio.beep(600, 0.18, 0.25); } }
      if (R.t >= 0) { R.started = true; g.input.enabled = true; g.ui.countdown('GO!'); g.audio.beep(1200, 0.4, 0.3); R.t = 0; R.lapStart = 0; }
      for (const a of this.ai) { a.veh.vx = a.veh.vy = 0; this.driveAI(a, dt, true); }
      return;
    }
    // 플레이어 진행
    const pIdx = trackIndex(r, v.pos, R.idx, 30);
    if (pIdx < n * 0.2 && R.idx > n * 0.8) { if (R.passedHalf || R.lap === 0) { this.lapDone(R); } R.passedHalf = false; }
    else if (pIdx > n * 0.8 && R.idx < n * 0.2 && R.lap > 0) { R.lap--; } // 역주행 보정
    if (pIdx > n * 0.45 && pIdx < n * 0.55) R.passedHalf = true;
    R.idx = pIdx;
    const pp = Math.hypot(r.pts[pIdx].x - v.pos.x, r.pts[pIdx].z - v.pos.z);
    R.offTrack = pp > r.width / 2 + 25;
    R.prog = (R.lap - 1) + pIdx / n;
    // AI
    for (const a of this.ai) {
      this.driveAI(a, dt, false);
      const ai = trackIndex(r, a.veh.pos, a.idx, 30);
      if (ai < n * 0.2 && a.idx > n * 0.8) { a.lap++; if (a.lap > R.laps && !a.finished) { a.finished = R.t; R.results.push({ name: a.name, car: a.car, time: R.t }); } }
      a.idx = ai; a.prog = (a.lap - 1) + ai / n;
      if (a.finished) a.prog = R.laps + 1 - R.results.findIndex(x => x.name === a.name) * 0.001;
    }
    // 순위
    const all = [{ me: true, prog: R.finished ? R.laps + 1 - R.results.findIndex(x => x.me) * 0.001 : R.prog }, ...this.ai];
    all.sort((a, b) => b.prog - a.prog);
    R.position = all.findIndex(x => x.me) + 1;
    const lapT = R.t - R.lapStart;
    g.ui.setRaceHud({
      pos: R.position, total: all.length, lap: Math.min(Math.max(1, R.lap), R.laps), laps: R.laps, time: fmtTime(R.t), lapTime: fmtTime(lapT), best: R.best ? fmtTime(R.best) : '--:--.--',
      solo: R.kind === 'timeattack', off: R.offTrack,
    });
    if (R.finished && R.t - R.finished > 0.1) this.finishRace();
  }

  lapDone(R) {
    const g = this.g;
    if (R.lap >= 1) {
      const lt = R.t - R.lapStart; R.lapTimes.push(lt);
      if (!R.best || lt < R.best) R.best = lt;
      g.ui.popup(`랩 ${R.lap} 완료`, fmtTime(lt) + (R.best === lt ? '  베스트 랩!' : ''), '#ffb300');
    }
    R.lap++; R.lapStart = R.t;
    if (R.lap > R.laps) { R.finished = R.t; R.results.push({ me: true, name: g.net.profile.name, car: g.player.car, time: R.t }); }
  }

  finishRace() {
    const g = this.g, R = this.active;
    if (R.done) return; R.done = true;
    // 아직 못 들어온 AI는 진행도 기준
    const rest = this.ai.filter(a => !a.finished).sort((a, b) => b.prog - a.prog);
    const results = [...R.results, ...rest.map(a => ({ name: a.name, car: a.car, time: null, dnf: true }))];
    const pos = results.findIndex(x => x.me) + 1;
    const st = g.player.veh.stats;
    const base = 3000 + st.pi * 12 + R.road.len * R.laps * 0.4;
    let credits, xp;
    if (R.kind === 'race') {
      credits = Math.round(base * [1, 0.7, 0.5, 0.35, 0.25, 0.2, 0.15, 0.1][pos - 1] / 100) * 100;
      xp = Math.round(600 + R.laps * R.road.len * 0.15 + (8 - pos) * 220);
    } else {
      credits = Math.round(base * 0.35 / 100) * 100; xp = Math.round(400 + R.laps * R.road.len * 0.12);
    }
    g.reward({ type: R.kind === 'race' ? 'race' : 'ta', position: R.kind === 'race' ? pos : 0, circuit: R.circuit.id, xp, credits }, true);
    if (R.kind === 'timeattack') {
      const key = 'rw_ta_' + R.circuit.id; const prev = +localStorage.getItem(key) || 0;
      if (!prev || R.best < prev) localStorage.setItem(key, R.best);
    }
    g.ui.showResults({ title: R.circuit.name, kind: R.kind, results, pos, credits, xp, best: R.best ? fmtTime(R.best) : '-', lapTimes: R.lapTimes.map(fmtTime), fmt: fmtTime });
    this.endEvent(false);
  }

  endEvent(cancel = true) {
    if (this.active && (this.active.kind === 'race' || this.active.kind === 'timeattack')) {
      setTimeout(() => this.clearAI(), cancel ? 0 : 4000);
      if (this.finishLine) { this.scene.remove(this.finishLine); this.finishLine = null; }
      this.g.ui.setRaceHud(null);
      if (cancel) this.g.ui.popup('이벤트 종료', '자유 주행으로 돌아갑니다', '#aaa');
    }
    if (this.active && this.active.kind === 'drift') this.g.ui.setEventHud('');
    this.active = null; this.g.input.enabled = true;
  }

  clearAI() {
    for (const a of this.ai) { this.scene.remove(a.model.group); a.model.dispose(); if (a.voice) a.voice.dispose(); }
    this.ai = [];
  }

  driveAI(a, dt, frozen) {
    const R = this.active; const v = a.veh;
    if (!R || frozen) { v.throttle = 0; v.brake = 1; v.steer = 0; }
    else {
      const r = R.road, n = r.pts.length;
      const look = 6 + v.speed * 0.55;
      const steps = Math.round(look / 4);
      const t = r.pts[(a.idx + steps) % n];
      const nx = t.dz, nz = -t.dx;
      // 차선 오프셋 + 다른 차 피하기
      let lane = a.lane * r.width * 0.5;
      const tx = t.x + nx * lane, tz = t.z + nz * lane;
      const dx = tx - v.pos.x, dz = tz - v.pos.z;
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const local = Math.atan2(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw), dx * fx + dz * fz); // +: 왼쪽
      v.steer = Math.max(-1, Math.min(1, -local * 2.4));
      // 곡률 기반 목표 속도
      let maxK = 0;
      const span = Math.max(12, Math.round((v.speed * v.speed / 14 + 30) / 4));
      for (let k = 2; k < span; k += 2) {
        const p0 = r.pts[(a.idx + k) % n], p1 = r.pts[(a.idx + k + 3) % n];
        const ang = Math.abs(Math.atan2(p0.dx * p1.dz - p0.dz * p1.dx, p0.dx * p1.dx + p0.dz * p1.dz)) / 12;
        // 멀리 있는 커브는 제동거리 고려
        const dist = k * 4; const vlim = Math.sqrt(v.mu * 9.81 * 1.1 / Math.max(ang, 1e-4));
        const reach = Math.sqrt(vlim * vlim + 2 * 9.81 * v.mu * 0.85 * dist);
        maxK = Math.max(maxK, 1 / (reach * reach + 1e-3));
      }
      let target = Math.sqrt(1 / Math.max(maxK, 1e-6)) * a.skill;
      // 러버밴딩
      const gap = a.prog - R.prog;
      target *= gap > 0.08 ? 0.93 : gap < -0.08 ? 1.06 : 1;
      if (v.speed < target - 1) { v.throttle = 1; v.brake = 0; }
      else if (v.speed > target + 2) { v.throttle = 0; v.brake = Math.min(1, (v.speed - target) / 8); }
      else { v.throttle = 0.4; v.brake = 0; }
      v.handbrake = 0;
      // 리셋 (막혔거나 이탈)
      const off = Math.hypot(r.pts[a.idx].x - v.pos.x, r.pts[a.idx].z - v.pos.z);
      a.stuck = (v.speed < 2 ? (a.stuck || 0) + dt : 0);
      if (off > r.width + 20 || a.stuck > 4 || v.inWater > 1) {
        const p = r.pts[a.idx]; v.place(p.x, p.z, Math.atan2(p.dx, p.dz)); a.stuck = 0;
      }
    }
    const sub = 2; for (let i = 0; i < sub; i++) v.step(dt / sub);
    v.applyTo(a.model);
    a.model.setBrake(v.brake > 0.1);
    if (a.voice) {
      const d = a.veh.pos.distanceTo(this.g.camera.position);
      if (d < 250) a.voice.update(v.rpm, v.throttle, 0, dt, v.pos); else a.voice.update(v.idle, 0, 0, dt, v.pos);
    }
  }
}

// 진행 인덱스 추적 (이전 위치 근처 탐색, 멀어지면 전체 탐색)
export function trackIndex(r, pos, last, win) {
  const n = r.pts.length; let best = last, bd = 1e18;
  for (let k = -win; k <= win; k++) {
    let i = last + k; if (r.closed) i = (i + n) % n; else if (i < 0 || i >= n) continue;
    const p = r.pts[i]; const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  if (bd > 60 * 60) for (let i = 0; i < n; i += 2) { const p = r.pts[i]; const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2; if (d < bd) { bd = d; best = i; } }
  return best;
}
export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
