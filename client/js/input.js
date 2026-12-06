// 입력: 아이패드 터치(슬라이드 조향/버튼/기울기), 키보드, 게임패드(블루투스 컨트롤러)
export class Input {
  constructor() {
    this.steer = 0; this.throttle = 0; this.brake = 0; this.handbrake = 0;
    this.keys = {}; this.events = []; this.mode = localStorage.getItem('rw_steer') || 'slider';
    this.touch = { steer: 0, gas: 0, brake: 0, hb: 0, steerId: null, steerX0: 0, left: 0, right: 0 };
    this.tilt = 0; this.tiltOk = false; this.enabled = true;
    this.padPrev = [];
    addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      if (!this.keys[e.code]) this.onKey(e.code);
      this.keys[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
  }
  onKey(code) {
    const map = { KeyC: 'camera', KeyR: 'reset', KeyE: 'shiftUp', KeyQ: 'shiftDown', Escape: 'menu', Enter: 'chat', KeyM: 'map', KeyH: 'horn', KeyT: 'chat', KeyF: 'interact', KeyL: 'lights' };
    if (map[code]) this.events.push(map[code]);
  }
  push(ev) { this.events.push(ev); }
  popEvents() { const e = this.events; this.events = []; return e; }

  bindTouch(root) {
    const $ = s => root.querySelector(s);
    const steerZone = $('#tc-steer'), knob = $('#tc-knob');
    const hold = (el, key) => {
      if (!el) return;
      const on = e => { e.preventDefault(); this.touch[key] = 1; el.classList.add('on'); };
      const off = e => { e.preventDefault(); this.touch[key] = 0; el.classList.remove('on'); };
      el.addEventListener('touchstart', on, { passive: false }); el.addEventListener('touchend', off, { passive: false }); el.addEventListener('touchcancel', off, { passive: false });
      el.addEventListener('mousedown', on); el.addEventListener('mouseup', off); el.addEventListener('mouseleave', off);
    };
    hold($('#tc-gas'), 'gas'); hold($('#tc-brake'), 'brake'); hold($('#tc-hb'), 'hb');
    hold($('#tc-left'), 'left'); hold($('#tc-right'), 'right');
    const W = 110;
    steerZone.addEventListener('touchstart', e => {
      e.preventDefault();
      const t = e.changedTouches[0]; this.touch.steerId = t.identifier; this.touch.steerX0 = t.clientX;
      knob.style.left = (t.clientX - steerZone.getBoundingClientRect().left) + 'px'; knob.style.opacity = 1;
      knob.dataset.x0 = t.clientX;
    }, { passive: false });
    steerZone.addEventListener('touchmove', e => {
      e.preventDefault();
      for (const t of e.changedTouches) if (t.identifier === this.touch.steerId) {
        const d = Math.max(-1, Math.min(1, (t.clientX - this.touch.steerX0) / W));
        this.touch.steer = Math.sign(d) * Math.pow(Math.abs(d), 1.3);
        knob.style.transform = `translateX(${d * W}px)`;
      }
    }, { passive: false });
    const end = e => {
      for (const t of e.changedTouches) if (t.identifier === this.touch.steerId) {
        this.touch.steerId = null; this.touch.steer = 0; knob.style.transform = ''; knob.style.opacity = 0.35;
      }
    };
    steerZone.addEventListener('touchend', end); steerZone.addEventListener('touchcancel', end);
    root.querySelectorAll('[data-ev]').forEach(b => {
      const fire = e => { e.preventDefault(); e.stopPropagation(); this.events.push(b.dataset.ev); };
      b.addEventListener('touchstart', fire, { passive: false });
      b.addEventListener('click', e => { if (!e.sourceCapabilities || !e.sourceCapabilities.firesTouchEvents) fire(e); });
    });
    this.setMode(this.mode);
  }
  setMode(m) {
    this.mode = m; localStorage.setItem('rw_steer', m);
    document.body.dataset.steer = m;
    if (m === 'tilt') this.enableTilt();
  }
  async enableTilt() {
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') return;
      }
      if (this.tiltOk) return;
      this.tiltOk = true;
      addEventListener('deviceorientation', e => {
        // 가로 모드 아이패드: beta 가 좌우 기울기
        const landscape = Math.abs(window.orientation || (screen.orientation && screen.orientation.angle) || 0) === 90;
        let v = landscape ? e.beta : e.gamma;
        const ang = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
        if (ang === -90 || ang === 270) v = -v;
        this.tilt = Math.max(-1, Math.min(1, (v || 0) / 28));
      });
    } catch { }
  }

  update(dt) {
    const k = this.keys;
    let steerT = 0, thr = 0, brk = 0, hb = 0;
    // 키보드
    const kl = k.ArrowLeft || k.KeyA, kr = k.ArrowRight || k.KeyD;
    if (kl) steerT -= 1; if (kr) steerT += 1;
    if (k.ArrowUp || k.KeyW) thr = 1;
    if (k.ArrowDown || k.KeyS) brk = 1;
    if (k.Space) hb = 1;
    let analog = false;
    // 터치
    const T = this.touch;
    if (this.mode === 'slider' && T.steerId !== null) { steerT = T.steer; analog = true; }
    if (this.mode === 'buttons') { if (T.left) steerT -= 1; if (T.right) steerT += 1; }
    if (this.mode === 'tilt' && this.tiltOk) { steerT = this.tilt; analog = true; }
    thr = Math.max(thr, T.gas); brk = Math.max(brk, T.brake); hb = Math.max(hb, T.hb);
    // 게임패드
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) {
      if (!p) continue;
      const ax = p.axes[0] || 0;
      if (Math.abs(ax) > 0.08) { steerT = Math.sign(ax) * (Math.abs(ax) - 0.08) / 0.92; analog = true; }
      const b = i => p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0;
      thr = Math.max(thr, b(7)); brk = Math.max(brk, b(6)); hb = Math.max(hb, b(0) || b(1));
      const evMap = { 3: 'camera', 2: 'reset', 4: 'shiftDown', 5: 'shiftUp', 9: 'menu', 8: 'map', 12: 'interact', 13: 'lookback' };
      for (const i in evMap) { const pr = !!(p.buttons[i] && p.buttons[i].pressed); if (pr && !this.padPrev[i]) this.events.push(evMap[i]); this.padPrev[i] = pr; }
    }
    if (!this.enabled) { steerT = 0; thr = 0; brk = 0; hb = 0; }
    if (analog) this.steer += (steerT - this.steer) * Math.min(1, dt * 20);
    else {
      const rate = steerT === 0 ? 5 : (Math.sign(steerT) !== Math.sign(this.steer) ? 6 : 2.6);
      this.steer += Math.max(-rate * dt, Math.min(rate * dt, steerT - this.steer));
    }
    this.throttle += (thr - this.throttle) * Math.min(1, dt * 12);
    this.brake += (brk - this.brake) * Math.min(1, dt * 14);
    this.handbrake = hb;
  }
}
