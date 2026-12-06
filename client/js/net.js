// 서버 통신 (Render WebSocket). 서버 연결 실패 시 오프라인 모드(로컬 저장)로 동작
import * as E from '/shared/economy.js';

export class Net {
  constructor() {
    this.ws = null; this.online = false; this.rid = 1; this.pending = new Map();
    this.handlers = {}; this.profile = null; this.token = localStorage.getItem('rw_token');
    this.myId = null; this.retry = 0;
  }
  on(t, fn) { (this.handlers[t] = this.handlers[t] || []).push(fn); }
  emit(t, d) { (this.handlers[t] || []).forEach(f => f(d)); }

  connect(name) {
    this.name = name;
    return new Promise(resolve => {
      let done = false;
      const finish = ok => { if (!done) { done = true; resolve(ok); } };
      try {
        const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = (window.RW_SERVER || `${proto}//${location.host}`) + '/ws';
        const ws = new WebSocket(url); this.ws = ws;
        const to = setTimeout(() => { if (!this.online) { try { ws.close(); } catch { } this.goOffline(); finish(false); } }, 6000);
        ws.onopen = async () => {
          clearTimeout(to);
          this.online = true; this.retry = 0;
          const r = await this.req({ t: 'login', token: this.token, name, backup: this.localBackup() });
          if (r.ok) { this.token = r.token; localStorage.setItem('rw_token', r.token); this.setProfile(r.profile); }
          this.emit('status', true);
          finish(true);
        };
        ws.onmessage = ev => {
          let m; try { m = JSON.parse(ev.data); } catch { return; }
          if (m.t === 'res') { const p = this.pending.get(m.rid); if (p) { this.pending.delete(m.rid); p(m); } return; }
          if (m.t === 'hello') this.myId = m.id;
          if (m.t === 'profile' && m.profile) this.setProfile(m.profile);
          this.emit(m.t, m);
        };
        ws.onclose = () => {
          const was = this.online; this.online = false;
          for (const [, p] of this.pending) p({ ok: false, err: '연결 끊김' }); this.pending.clear();
          if (!done) { clearTimeout(to); this.goOffline(); finish(false); return; }
          if (was) { this.emit('status', false); setTimeout(() => this.reconnect(), Math.min(15000, 1000 * 2 ** this.retry++)); }
        };
        ws.onerror = () => { };
      } catch { this.goOffline(); finish(false); }
    });
  }
  reconnect() { if (!this.online) this.connect(this.name); }
  goOffline() {
    this.online = false;
    const b = this.localBackup();
    this.setProfile(b ? E.sanitizeProfile(b) : E.newProfile(this.name));
    this.emit('status', false);
  }
  localBackup() { try { return JSON.parse(localStorage.getItem('rw_profile') || 'null'); } catch { return null; } }
  setProfile(p) { this.profile = p; localStorage.setItem('rw_profile', JSON.stringify(p)); this.emit('profileChanged', p); }

  req(msg) {
    return new Promise(res => {
      if (!this.ws || this.ws.readyState !== 1) return res({ ok: false, err: '오프라인' });
      msg.rid = this.rid++; this.pending.set(msg.rid, res);
      this.ws.send(JSON.stringify(msg));
      setTimeout(() => { if (this.pending.has(msg.rid)) { this.pending.delete(msg.rid); res({ ok: false, err: '시간 초과' }); } }, 10000);
    });
  }
  send(msg) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg)); }

  // 프로필 액션: 온라인이면 서버 권한, 오프라인이면 로컬 계산
  async act(a) {
    if (this.online) {
      const r = await this.req({ t: 'act', a });
      if (r.profile) this.setProfile(r.profile);
      return r;
    }
    const p = this.profile; let r;
    switch (a.type) {
      case 'starter': r = E.actPickStarter(p, a.carId); break;
      case 'buy': r = E.actBuyCar(p, a.carId); break;
      case 'sell': r = E.actSellCar(p, a.uid); break;
      case 'upgrade': r = E.actUpgrade(p, a.uid, a.key, a.level); break;
      case 'paint': r = E.actPaint(p, a.uid, a.paint); break;
      case 'tune': r = E.actTune(p, a.uid, a.tune); break;
      case 'select': r = E.actSelect(p, a.uid); break;
      case 'reward': r = E.actReward(p, a.r); break;
      case 'wheelspin': r = E.actWheelspin(p); break;
      case 'story': r = E.actStory(p, a.ch | 0); break;
      case 'rename': p.name = String(a.name).slice(0, 16); r = { ok: true }; break;
      default: r = { ok: false, err: '?' };
    }
    this.setProfile(p);
    return { ...r, profile: p };
  }
}
