// 실시간 엔진 사운드 합성 (차량별 실린더 수/엔진형식/과급/시드에 따라 다른 배기음)
import { ENGINE_PROFILES } from '/shared/cars.js';

export class AudioSys {
  constructor() { this.ctx = null; this.enabled = true; this.volume = 0.8; }
  init() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = this.volume;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 5;
    this.cabinFilter = c.createBiquadFilter(); this.cabinFilter.type = 'lowpass'; this.cabinFilter.frequency.value = 20000;
    this.master.connect(this.cabinFilter).connect(this.comp).connect(c.destination);
    // 화이트 노이즈 버퍼
    const len = c.sampleRate * 2; const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    // 타이어 스키드
    this.skid = this.noiseChain('bandpass', 1300, 2.5); this.skid.gain.gain.value = 0;
    this.skid2 = this.noiseChain('bandpass', 2600, 6); this.skid2.gain.gain.value = 0;
    // 바람
    this.wind = this.noiseChain('lowpass', 500, 0.5); this.wind.gain.gain.value = 0;
    // 오프로드 럼블
    this.gravel = this.noiseChain('lowpass', 260, 1); this.gravel.gain.gain.value = 0;
    if (c.state !== 'running') c.resume();
  }
  noiseChain(type, f, q) {
    const c = this.ctx; const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const filt = c.createBiquadFilter(); filt.type = type; filt.frequency.value = f; filt.Q.value = q;
    const gain = c.createGain(); src.connect(filt).connect(gain).connect(this.master); src.start();
    return { src, filt, gain };
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }
  setCabin(on) { if (this.cabinFilter) this.cabinFilter.frequency.setTargetAtTime(on ? 2400 : 20000, this.ctx.currentTime, 0.1); }

  createEngine(car, isPlayer = true) { if (!this.ctx) return null; return new EngineVoice(this, car, isPlayer); }

  updateWorld(speed, skid, offroad) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.skid.gain.gain.setTargetAtTime(Math.min(0.5, skid * 0.55), t, 0.04);
    this.skid2.gain.gain.setTargetAtTime(Math.min(0.15, skid * 0.15), t, 0.04);
    this.skid.filt.frequency.setTargetAtTime(1100 + Math.min(speed, 40) * 12, t, 0.1);
    this.wind.gain.gain.setTargetAtTime(Math.min(0.35, (speed / 90) ** 2 * 0.35), t, 0.2);
    this.gravel.gain.gain.setTargetAtTime(offroad ? Math.min(0.4, speed / 50 * 0.4) : 0, t, 0.1);
  }
  impact(k) {
    if (!this.ctx || k < 0.05) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400 + k * 900;
    const g = c.createGain(); g.gain.setValueAtTime(Math.min(1, k * 1.3), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.connect(f).connect(g).connect(this.master); src.start(t, Math.random()); src.stop(t + 0.4);
  }
  beep(freq = 880, dur = 0.15, vol = 0.3) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'square'; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  chime() { this.beep(660, 0.12, 0.2); setTimeout(() => this.beep(990, 0.25, 0.2), 110); }
}

class EngineVoice {
  constructor(sys, car, isPlayer) {
    this.sys = sys; const c = sys.ctx; this.car = car;
    const p = ENGINE_PROFILES[car.engine]; this.p = p;
    const seed = car.seed;
    this.detune = 1 + ((seed % 97) / 97 - 0.5) * 0.08;      // 차량별 음색 차이
    this.harm = 0.5 + ((seed >> 7) % 50) / 100;
    this.out = c.createGain(); this.out.gain.value = 0;
    this.panner = null;
    if (!isPlayer) {
      this.panner = c.createPanner(); this.panner.panningModel = 'equalpower'; this.panner.distanceModel = 'inverse';
      this.panner.refDistance = 8; this.panner.maxDistance = 400; this.panner.rolloffFactor = 1.4;
      this.out.connect(this.panner).connect(sys.master);
    } else this.out.connect(sys.master);
    this.nodes = [];
    if (p.electric) {
      this.o1 = osc(c, 'sine'); this.o2 = osc(c, 'triangle'); this.o3 = osc(c, 'sine');
      this.g1 = gain(c, 0.25); this.g2 = gain(c, 0.08); this.g3 = gain(c, 0.06);
      this.o1.connect(this.g1).connect(this.out); this.o2.connect(this.g2).connect(this.out); this.o3.connect(this.g3).connect(this.out);
      this.nodes.push(this.o1, this.o2, this.o3);
      return;
    }
    // 연소 엔진: 점화 주파수 기반 다중 오실레이터 + 웨이브셰이퍼 + 필터
    this.shaper = c.createWaveShaper(); this.shaper.curve = distCurve(8 + p.rough * 30); this.shaper.oversample = '2x';
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 1.2 + p.rough * 3;
    this.body = c.createBiquadFilter(); this.body.type = 'peaking'; this.body.frequency.value = 180 * p.tone; this.body.gain.value = 6; this.body.Q.value = 1;
    this.pre = gain(c, 0.5);
    this.pre.connect(this.shaper).connect(this.lp).connect(this.body).connect(this.out);
    this.o1 = osc(c, p.rotary ? 'square' : 'sawtooth');           // 기본 점화음
    this.o2 = osc(c, 'square');                                    // 크로스플레인/박서 럼블 (반주파)
    this.o3 = osc(c, 'sawtooth');                                  // 2차 하모닉 (V10/V12 고음)
    this.o4 = osc(c, 'sine');                                      // 서브 저음
    this.g1 = gain(c, 0.5); this.g2 = gain(c, p.crossplane || p.boxer ? 0.45 : p.rough * 0.25); this.g3 = gain(c, (p.tone - 0.7) * 0.5 * this.harm); this.g4 = gain(c, 0.35);
    this.o1.connect(this.g1).connect(this.pre); this.o2.connect(this.g2).connect(this.pre); this.o3.connect(this.g3).connect(this.pre); this.o4.connect(this.g4).connect(this.out);
    // 불규칙 점화 LFO (V8 크로스플레인 '두두두')
    this.lfo = osc(c, 'sine'); this.lfoG = gain(c, 0);
    this.lfo.connect(this.lfoG).connect(this.g1.gain);
    // 배기 노이즈
    this.nsrc = c.createBufferSource(); this.nsrc.buffer = sys.noiseBuf; this.nsrc.loop = true;
    this.nbp = c.createBiquadFilter(); this.nbp.type = 'bandpass'; this.nbp.Q.value = 1.5;
    this.ng = gain(c, 0);
    this.nsrc.connect(this.nbp).connect(this.ng).connect(this.out); this.nsrc.start();
    this.nodes.push(this.o1, this.o2, this.o3, this.o4, this.lfo, this.nsrc);
    // 터보 휘슬
    if (p.turbo) { this.turbo = osc(c, 'sine'); this.tg = gain(c, 0); this.turbo.connect(this.tg).connect(this.out); this.nodes.push(this.turbo); }
    // 슈퍼차저 와인
    if (p.super) { this.sc = osc(c, 'sawtooth'); this.scf = c.createBiquadFilter(); this.scf.type = 'bandpass'; this.scf.Q.value = 8; this.scg = gain(c, 0); this.sc.connect(this.scf).connect(this.scg).connect(this.out); this.nodes.push(this.sc); }
    this.boost = 0; this.lastThr = 0; this.popT = 0;
  }

  update(rpm, throttle, load, dt, pos, listener) {
    const c = this.sys.ctx, t = c.currentTime, p = this.p;
    if (this.panner && pos) {
      if (this.panner.positionX) { this.panner.positionX.value = pos.x; this.panner.positionY.value = pos.y; this.panner.positionZ.value = pos.z; }
      else this.panner.setPosition(pos.x, pos.y, pos.z);
    }
    const x = rpm / p.red;
    if (p.electric) {
      const f = 80 + rpm / 16000 * 1400 * this.detune;
      this.o1.frequency.setTargetAtTime(f, t, 0.03); this.o2.frequency.setTargetAtTime(f * 2.01, t, 0.03); this.o3.frequency.setTargetAtTime(f * 3.5, t, 0.03);
      this.out.gain.setTargetAtTime(0.06 + throttle * 0.22 + x * 0.1, t, 0.05);
      return;
    }
    const fire = rpm / 60 * Math.max(1, p.cyl) / 2 * this.detune;
    const base = Math.max(20, fire);
    this.o1.frequency.setTargetAtTime(base, t, 0.015);
    this.o2.frequency.setTargetAtTime(base * 0.5, t, 0.015);
    this.o3.frequency.setTargetAtTime(base * 2 * this.harm * 1.02, t, 0.015);
    this.o4.frequency.setTargetAtTime(base * 0.5, t, 0.015);
    this.lfo.frequency.setTargetAtTime(base * 0.25, t, 0.02);
    this.lfoG.gain.setTargetAtTime(p.crossplane ? 0.35 : p.boxer ? 0.25 : p.rough * 0.15, t, 0.05);
    const thr = Math.max(0.18, throttle);
    this.lp.frequency.setTargetAtTime(Math.min(9000, (300 + base * (2.5 + thr * 4) * p.tone)), t, 0.03);
    this.nbp.frequency.setTargetAtTime(base * 2.2, t, 0.03);
    this.ng.gain.setTargetAtTime((0.04 + throttle * 0.12) * (0.5 + p.rough), t, 0.04);
    const vol = (0.22 + throttle * 0.35 + x * 0.18) * (this.panner ? 1.2 : 1);
    this.out.gain.setTargetAtTime(vol, t, 0.04);
    // 터보
    if (this.turbo) {
      this.boost += ((throttle > 0.5 && x > 0.35 ? 1 : 0) - this.boost) * Math.min(1, dt * (throttle > 0.5 ? 1.8 : 6));
      this.turbo.frequency.setTargetAtTime(1800 + this.boost * 4200 * (0.6 + x * 0.6), t, 0.05);
      this.tg.gain.setTargetAtTime(this.boost * 0.045 * p.turbo, t, 0.05);
      // 블로우오프
      if (this.lastThr > 0.6 && throttle < 0.2 && this.boost > 0.5) this.blowoff();
    }
    if (this.sc) { this.sc.frequency.setTargetAtTime(400 + rpm * 0.9, t, 0.03); this.scf.frequency.setTargetAtTime(400 + rpm * 0.9, t, 0.03); this.scg.gain.setTargetAtTime(0.03 + x * throttle * 0.08 * p.super, t, 0.05); }
    // 감속 시 팝앤뱅
    this.popT -= dt;
    if (throttle < 0.1 && x > 0.55 && this.popT <= 0 && Math.random() < dt * (p.crossplane ? 10 : 6) * (p.turbo ? 1 : 0.7)) { this.pop(); this.popT = 0.05; }
    this.lastThr = throttle;
  }
  blowoff() {
    const c = this.sys.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.sys.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 1.5;
    const g = c.createGain(); g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    s.connect(f).connect(g).connect(this.panner || this.sys.master); s.start(t, Math.random()); s.stop(t + 0.5);
    this.boost = 0;
  }
  pop() {
    const c = this.sys.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.sys.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900 + Math.random() * 900;
    const g = c.createGain(); g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    s.connect(f).connect(g).connect(this.panner || this.sys.master); s.start(t, Math.random()); s.stop(t + 0.1);
  }
  dispose() {
    for (const n of this.nodes) { try { n.stop(); } catch { } }
    try { this.out.disconnect(); } catch { }
  }
}

function osc(c, type) { const o = c.createOscillator(); o.type = type; o.start(); return o; }
function gain(c, v) { const g = c.createGain(); g.gain.value = v; return g; }
function distCurve(k) {
  const n = 1024, curve = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; curve[i] = (3 + k) * x * 20 * Math.PI / 180 / (Math.PI + k * Math.abs(x)); }
  return curve;
}
