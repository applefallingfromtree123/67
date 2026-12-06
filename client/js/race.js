// 이벤트: 서킷 레이스(AI), 타임어택, 드리프트 존, 스피드 트랩
import * as THREE from 'three';
import { CARS, CAR_BY_ID } from '/shared/cars.js';
import { carStats, defaultUpgrades, defaultTune, defaultPaint, classColor } from '/shared/economy.js';
import { CIRCUITS, DRIFT_ZONES } from './tracks.js';
import { Vehicle, collideVehicles } from './physics.js';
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
          this.g.reward({ type: 'skill', xp: 150 + stars * 400, credits: 1000 + stars * 4000, speed: kmh }, false);
          this.g.emit('trap', { kmh });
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
          this.g.reward({ type: 'drift', xp: 300 + stars * 1000, credits: 2000 + stars * 8000 + Math.min(40000, score / 3), drift: score }, true);
          this.g.emit('drift', { score });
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

  start(m, opts = {}) {
    if (m.kind === 'race') this.startRace(m, false, opts);
    if (m.kind === 'timeattack') this.startRace(m, true, opts);
  }

  get difficulty() { return Math.max(0, Math.min(3, +(localStorage.getItem('rw_diff') ?? 1))); }

  // ---------------- 레이스 ----------------
  startRace(m, solo, opts = {}) {
    const g = this.g, r = m.data.road, c = m.data.circuit, n = r.pts.length;
    const player = g.player;
    const st = player.veh.stats;
    const diff = opts.diff ?? this.difficulty;
    const baseSkill = [0.86, 0.92, 0.965, 0.995][diff];
    const rival = opts.rival || null;
    // AI 차량: 같은 클래스 근처 PI
    const pool = CARS.filter(x => Math.abs(carStats(x.id).pi - st.pi) < 45);
    const pool2 = opts.aiCars ? opts.aiCars.map(id => CAR_BY_ID[id]).filter(Boolean) : pool.length >= 7 ? pool : CARS.slice().sort((a, b) => Math.abs(carStats(a.id).pi - st.pi) - Math.abs(carStats(b.id).pi - st.pi)).slice(0, 12);
    const count = solo ? 0 : 7;
    const gridSlots = [];
    for (let i = 0; i < count + 1; i++) {
      const row = i, col = i % 2 ? 1 : -1; // 지그재그 그리드 (실제 F1 방식, 8m 간격)
      const idx = (n - 2 - row * 2) % n;
      const p = r.pts[(idx + n) % n];
      const nx = p.dz, nz = -p.dx; const lat = col * r.width * 0.22;
      gridSlots.push({ x: p.x + nx * lat, z: p.z + nz * lat, yaw: Math.atan2(p.dx, p.dz), idx: (idx + n) % n });
    }
    const playerSlot = solo ? 0 : opts.slot ?? (rival ? 1 : 3 + Math.floor(Math.random() * 3));
    this.clearAI();
    const names = AI_NAMES.slice().sort(() => Math.random() - 0.5);
    let si = 0;
    for (let i = 0; i < count + 1; i++) {
      if (i === playerSlot) continue;
      const isRival = rival && i === 0;
      const car = isRival ? CAR_BY_ID[rival.carId] : opts.aiCars ? pool2[si % pool2.length] : pool2[Math.floor(Math.random() * pool2.length)];
      const up = defaultUpgrades();
      if (isRival) for (const k in up) up[k] = rival.skill >= 1 ? 2 : 1;
      const paint = defaultPaint(car);
      if (isRival) { paint.body = '#b0000f'; paint.stripe = 'livery'; paint.stripeColor = '#111111'; paint.number = 1; paint.rim = '#1a1a1a'; paint.rough = 0.12; }
      else {
        paint.body = '#' + new THREE.Color().setHSL(Math.random(), 0.7, 0.45).getHexString(); paint.number = 2 + si;
        if (Math.random() < 0.5) { paint.stripe = ['center', 'twin', 'livery', 'side'][si % 4]; }
      }
      const veh = new Vehicle(this.world, car.id, up, defaultTune());
      veh.assist = { tcs: true, stm: true, abs: true }; veh.wearOn = true;
      const model = createCarModel(car, paint);
      model.group.traverse(o => { if (o.isMesh) o.castShadow = g.quality === 'high'; });
      this.scene.add(model.group);
      const s = gridSlots[i]; veh.place(s.x, s.z, s.yaw);
      const voice = g.audio.createEngine(car, false);
      const skill = isRival ? rival.skill : baseSkill + (Math.random() - 0.5) * 0.05;
      this.ai.push({ veh, model, car, name: isRival ? '레온 크로스' : names[si % names.length], rival: isRival, voice, idx: s.idx, lap: 0,
        lane: (i % 2 ? 1 : -1) * 0.25, laneT: 0, skill, finished: null, prog: 0, dist: 0, mistakeT: 0 });
      si++;
    }
    const ps = gridSlots[playerSlot];
    player.veh.place(ps.x, ps.z, ps.yaw);
    player.veh.wear = 0; player.veh.wearOn = true;
    const laps = opts.laps || (solo ? 3 : c.laps);
    const race = {
      kind: solo ? 'timeattack' : 'race', marker: m, road: r, circuit: c, laps, t: -7, started: false, idx: ps.idx,
      lap: 0, lapStart: 0, best: null, lapTimes: [], finished: null, results: [], prog: 0, rival, diff, prologue: !!opts.prologue,
      penalty: 0, warnings: 0, offT: 0, wrongT: 0, sector: 0, sectorStart: 0, sectorBest: [null, null, null], sectorTimes: [],
      lightsOut: -(0.3 + Math.random() * 1.2), gridPos: new THREE.Vector3(ps.x, 0, ps.z), gridYaw: ps.yaw,
      update: dt => this.updateRace(dt), passedHalf: false,
    };
    this.active = race;
    g.input.enabled = true; // 출발 전 RPM 올리기 가능 (차는 브레이크로 고정)
    g.ui.closeMenu();
    g.ui.startLights(0);
    this.checkpointMesh(r);
    if (!opts.prologue) g.ui.popup(c.name, rival ? '라이벌 레이스 · 레온 크로스' : solo ? '타임어택' : `${['쉬움', '보통', '어려움', '프로'][diff]} 난이도 · ${laps}랩 · ${count + 1}대`, rival ? '#ff4d4d' : '#ffb300');
  }

  checkpointMesh(r) {
    if (this.finishLine) this.scene.remove(this.finishLine);
    const p = r.pts[0];
    const geo = new THREE.PlaneGeometry(r.width, 2.5); geo.rotateX(-Math.PI / 2);
    const tex = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 16; const g = c.getContext('2d'); for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#fff'; g.fillRect(x * 8, y * 8, 8, 8); } const t = new THREE.CanvasTexture(c); return t; })();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    mesh.position.set(p.x, p.y + 0.12, p.z); mesh.rotation.y = Math.atan2(p.dx, p.dz);
    this.scene.add(mesh); this.finishLine = mesh;
  }

  // 출발 신호등: -6~-2초 동안 빨간불 5개 점등 → 무작위 대기 후 소등 = 출발
  updateStart(R, dt) {
    const g = this.g, v = g.player.veh;
    const lit = Math.max(0, Math.min(5, Math.floor(R.t + 7)));
    if (lit !== R.lit) { R.lit = lit; if (lit > 0) g.audio.beep(520, 0.12, 0.2); }
    g.ui.startLights(lit);
    // 출발 전에는 차를 그리드에 고정 (엔진 회전수는 올릴 수 있음)
    v.vx = 0; v.vy = 0; v.r = 0; v.pos.x = R.gridPos.x; v.pos.z = R.gridPos.z; v.yaw = R.gridYaw;
    if (R.t >= R.lightsOut) {
      R.started = true; R.t = 0; R.lapStart = 0; R.sectorStart = 0;
      g.ui.startLights(-1); g.ui.countdown('GO!'); g.audio.beep(1200, 0.4, 0.3);
      // 출발 반응: 스로틀이 적당하면 좋은 스타트
      if (v.throttle > 0.4 && v.throttle < 0.95) { v.vx = 3; g.ui.popup('완벽한 스타트!', '', '#2ee68a'); }
    }
    for (const a of this.ai) { a.veh.vx = a.veh.vy = 0; this.driveAI(a, dt, true); }
  }

  updateRace(dt) {
    const g = this.g, R = this.active, r = R.road, n = r.pts.length, v = g.player.veh;
    R.t += dt;
    if (!R.started) { this.updateStart(R, dt); return; }
    // ---- 플레이어 진행 ----
    const prevIdx = R.idx;
    const pIdx = trackIndex(r, v.pos, R.idx, 30);
    let crossed = false;
    if (pIdx < n * 0.2 && prevIdx > n * 0.8) { if (R.passedHalf || R.lap === 0) { this.lapDone(R); crossed = true; } R.passedHalf = false; }
    else if (pIdx > n * 0.8 && prevIdx < n * 0.2 && R.lap > 0) { R.lap--; }
    if (pIdx > n * 0.45 && pIdx < n * 0.55) R.passedHalf = true;
    // 코너 컷 감지 (짧은 시간에 많은 구간을 건너뜀)
    const jump = ((pIdx - prevIdx) + n) % n;
    if (!crossed && jump > 14 && jump < n / 2 && v.speed * dt * 3 < jump * 4) { R.penalty += 3; g.ui.popup('코너 컷!', '+3초 페널티', '#ff5050'); }
    R.idx = pIdx;
    // 섹터 타임
    const sec = Math.min(2, Math.floor(pIdx / n * 3));
    if (R.lap >= 1 && sec !== R.sector && sec === (R.sector + 1) % 3 && !crossed) this.sectorDone(R, R.sector);
    R.sector = sec;
    // 트랙 리밋
    const pp = Math.hypot(r.pts[pIdx].x - v.pos.x, r.pts[pIdx].z - v.pos.z);
    R.offTrack = pp > r.width / 2 + 25;
    if (pp > r.width / 2 + 3.5) R.offT += dt; else {
      if (R.offT > 0.7) {
        R.warnings++;
        if (R.warnings >= 3) { R.penalty += 2; g.ui.popup('트랙 리밋 위반', `+2초 페널티 (경고 ${R.warnings}회)`, '#ff5050'); }
        else g.ui.popup('트랙 리밋 경고', `${R.warnings}/3 - 세 번째부터 페널티`, '#ff8c2a');
      }
      R.offT = 0;
    }
    // 역주행
    const tp = r.pts[pIdx];
    const along = v.lastVw ? v.lastVw[0] * tp.dx + v.lastVw[1] * tp.dz : 1;
    R.wrongT = along < -3 ? R.wrongT + dt : 0;
    R.prog = (R.lap - 1) + pIdx / n;
    // ---- AI ----
    for (const a of this.ai) {
      this.driveAI(a, dt, false);
      const prev = a.idx;
      const ai = trackIndex(r, a.veh.pos, a.idx, 30);
      if (ai < n * 0.2 && prev > n * 0.8) { a.lap++; if (a.lap > R.laps && !a.finished) { a.finished = R.t; R.results.push({ name: a.name, car: a.car, time: R.t, rival: a.rival }); } }
      a.idx = ai; a.prog = (a.lap - 1) + ai / n;
      if (a.finished) a.prog = R.laps + 1 - R.results.findIndex(x => x.name === a.name) * 0.001;
    }
    // ---- 차량 충돌 / 슬립스트림 ----
    const vehs = [v, ...this.ai.map(a => a.veh)];
    collideVehicles(vehs, (a, b, k) => { if (a === v || b === v) { if (k > 0.1) g.audio.impact(k * 0.8); } });
    for (const a of vehs) {
      let d = 0;
      const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      for (const b of vehs) {
        if (a === b) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const ahead = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
        if (ahead > 3 && ahead < 30 && lat < 2.2 && a.speed > 20) d = Math.max(d, 0.38 * (1 - ahead / 30));
      }
      a.draft += (d - a.draft) * Math.min(1, dt * 3);
    }
    // ---- 순위 / 타이밍 타워 ----
    const pDist = (R.lap - 1) * r.len + r.dist[pIdx];
    const all = [{ me: true, name: g.net.profile.name, prog: R.finished ? R.laps + 1 - R.results.findIndex(x => x.me) * 0.001 : R.prog, dist: pDist, speed: v.speed },
      ...this.ai.map(a => ({ name: a.name, prog: a.prog, rival: a.rival, dist: (a.lap - 1) * r.len + r.dist[a.idx], speed: a.veh.speed }))];
    all.sort((a, b) => b.prog - a.prog);
    R.position = all.findIndex(x => x.me) + 1;
    const lead = all[0];
    const avgV = Math.max(25, pDist / Math.max(1, R.t));
    const tower = all.map((x, i) => ({ pos: i + 1, name: x.name, me: x.me, rival: x.rival, gap: i === 0 ? '선두' : `+${((lead.dist - x.dist) / avgV).toFixed(1)}` }));
    const lapT = R.t - R.lapStart;
    g.ui.setRaceHud({
      pos: R.position, total: all.length, lap: Math.min(Math.max(1, R.lap), R.laps), laps: R.laps, time: fmtTime(R.t), lapTime: fmtTime(lapT), best: R.best ? fmtTime(R.best) : '--:--.--',
      solo: R.kind === 'timeattack', off: R.offTrack, wrong: R.wrongT > 1.5, tower: R.kind === 'race' ? tower : null,
      tire: Math.round((1 - v.wear) * 100), draft: v.draft > 0.08, penalty: R.penalty, warnings: R.warnings,
    });
    if (R.finished && R.t - R.finished > 0.1) this.finishRace();
  }

  sectorDone(R, s) {
    const t = R.t - R.sectorStart; R.sectorStart = R.t;
    const best = R.sectorBest[s];
    let col = '#ffd23f', txt = '';
    if (best == null || t < best) { col = best == null ? '#2ee68a' : '#c06bff'; R.sectorBest[s] = t; txt = best == null ? '' : ` (-${(best - t).toFixed(2)})`; }
    else txt = ` (+${(t - best).toFixed(2)})`;
    this.g.ui.sectorFlash(`S${s + 1}  ${t.toFixed(2)}${txt}`, col);
  }

  lapDone(R) {
    const g = this.g;
    if (R.lap >= 1) {
      this.sectorDone(R, 2);
      const lt = R.t - R.lapStart; R.lapTimes.push(lt);
      const isBest = !R.best || lt < R.best;
      if (isBest) R.best = lt;
      g.ui.popup(`랩 ${R.lap} 완료`, fmtTime(lt) + (isBest ? '  베스트 랩!' : ''), isBest ? '#c06bff' : '#ffb300');
    }
    R.lap++; R.lapStart = R.t; R.sectorStart = R.t;
    if (R.lap === R.laps && R.laps > 1) g.ui.popup('파이널 랩!', '', '#ffffff');
    if (R.lap > R.laps) { R.finished = R.t; R.results.push({ me: true, name: g.net.profile.name, car: g.player.car, time: R.t }); }
  }

  finishRace() {
    const g = this.g, R = this.active;
    if (R.done) return; R.done = true;
    // 페널티 반영 후 결승 순서 재정렬
    for (const x of R.results) x.total = x.time + (x.me ? R.penalty : 0);
    const fin = R.results.slice().sort((a, b) => a.total - b.total);
    const rest = this.ai.filter(a => !a.finished).sort((a, b) => b.prog - a.prog);
    const results = [...fin, ...rest.map(a => ({ name: a.name, car: a.car, time: null, dnf: true, rival: a.rival }))];
    const pos = results.findIndex(x => x.me) + 1;
    const rivalPos = results.findIndex(x => x.rival) + 1;
    const rivalBeaten = R.rival ? pos < rivalPos : false;
    if (R.prologue) { g.emit('prologueFinish', { pos }); this.endEvent(false); return; }
    const st = g.player.veh.stats;
    const diffMult = [0.8, 1, 1.35, 1.7][R.diff] * (R.rival ? 1.5 : 1);
    const base = (12000 + st.pi * 50 + R.road.len * R.laps * 1.2) * diffMult;
    let credits, xp;
    if (R.kind === 'race') {
      credits = Math.round(base * [1, 0.7, 0.55, 0.45, 0.38, 0.32, 0.27, 0.22][pos - 1] / 100) * 100;
      if (R.best && R.best === Math.min(R.best, ...R.lapTimes)) credits += 2000;
      xp = Math.round((1500 + R.laps * R.road.len * 0.3 + (8 - pos) * 400) * diffMult);
    } else {
      credits = Math.round(base * 0.4 / 100) * 100; xp = Math.round(1000 + R.laps * R.road.len * 0.25);
    }
    g.reward({ type: R.kind === 'race' ? 'race' : 'ta', position: R.kind === 'race' ? pos : 0, circuit: R.circuit.id, xp, credits }, true);
    if (R.kind === 'timeattack') {
      const key = 'rw_ta_' + R.circuit.id; const prev = +localStorage.getItem(key) || 0;
      if (R.best && (!prev || R.best < prev)) localStorage.setItem(key, R.best);
    }
    g.ui.showResults({ title: R.circuit.name, kind: R.kind, results, pos, credits, xp, best: R.best ? fmtTime(R.best) : '-', lapTimes: R.lapTimes.map(fmtTime), fmt: fmtTime,
      penalty: R.penalty, rival: !!R.rival, rivalBeaten });
    g.emit('raceFinish', { kind: R.kind, circuit: R.circuit.id, pos, rival: !!R.rival, rivalBeaten });
    this.endEvent(false);
  }

  endEvent(cancel = true) {
    if (this.active && (this.active.kind === 'race' || this.active.kind === 'timeattack')) {
      setTimeout(() => this.clearAI(), cancel ? 0 : 4000);
      if (this.finishLine) { this.scene.remove(this.finishLine); this.finishLine = null; }
      this.g.ui.setRaceHud(null); this.g.ui.startLights(-1);
      const v = this.g.player.veh; v.wearOn = false; v.wear = 0; v.draft = 0;
      if (cancel) this.g.ui.popup('이벤트 종료', '자유 주행으로 돌아갑니다', '#aaa');
    }
    if (this.active && this.active.kind === 'drift') this.g.ui.setEventHud('');
    this.active = null; this.g.input.enabled = true;
  }

  clearAI() {
    for (const a of this.ai) { this.scene.remove(a.model.group); a.model.dispose(); if (a.voice) a.voice.dispose(); }
    this.ai = [];
  }

  // 부호 있는 곡률 (+: 왼쪽 코너)
  curv(r, i) {
    const n = r.pts.length, p0 = r.pts[(i + n) % n], p1 = r.pts[(i + 3 + n) % n];
    return -(p0.dx * p1.dz - p0.dz * p1.dx) / 12;
  }

  driveAI(a, dt, frozen) {
    const R = this.active; const v = a.veh;
    if (!R || frozen) { v.throttle = R && R.t > -2 ? 0.5 + Math.random() * 0.3 : 0; v.brake = 1; v.steer = 0; }
    else {
      const r = R.road, n = r.pts.length, hw = r.width / 2;
      // 레이싱 라인: 진입 시 바깥, 에이펙스에서 안쪽
      let kNear = 0, kFar = 0;
      for (let k = 2; k <= 8; k++) kNear += this.curv(r, a.idx + k);
      for (let k = 12; k <= 22; k++) kFar += this.curv(r, a.idx + k);
      let line = Math.max(-0.7, Math.min(0.7, kNear / 7 * 90 - kFar / 11 * 55));
      // 앞차 추월: 같은 라인 앞에 느린 차가 있으면 반대편으로
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      const others = [this.g.player.veh, ...this.ai.filter(b => b !== a).map(b => b.veh)];
      let block = null;
      for (const o of others) {
        const dx = o.pos.x - v.pos.x, dz = o.pos.z - v.pos.z;
        const ahead = dx * fx + dz * fz, lat = dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw);
        if (ahead > 0 && ahead < 18 && Math.abs(lat) < 2.6 && (!block || ahead < block.ahead)) block = { ahead, lat, o };
      }
      if (block) {
        if (!a.passSide) a.passSide = block.lat > 0 ? -1 : 1;
        a.laneT = Math.min(1, a.laneT + dt * 1.5);
      } else { a.laneT = Math.max(0, a.laneT - dt * 0.5); if (a.laneT === 0) a.passSide = 0; }
      const target = Math.max(-0.82, Math.min(0.82, line * (1 - a.laneT) + (a.passSide || 0) * 0.6 * a.laneT + a.lane * 0.25));
      const look = 7 + v.speed * 0.5;
      const t = r.pts[(a.idx + Math.round(look / 4)) % n];
      const nx = t.dz, nz = -t.dx;
      const tx = t.x + nx * target * hw, tz = t.z + nz * target * hw;
      const dx = tx - v.pos.x, dz = tz - v.pos.z;
      const local = Math.atan2(dx * Math.cos(v.yaw) - dz * Math.sin(v.yaw), dx * fx + dz * fz);
      v.steer = Math.max(-1, Math.min(1, -local * 2.4));
      // 곡률 기반 목표 속도 (제동 거리 고려)
      let minV = 1e9;
      const span = Math.max(12, Math.round((v.speed * v.speed / 14 + 30) / 4));
      for (let k = 2; k < span; k += 2) {
        const ang = Math.abs(this.curv(r, a.idx + k));
        const vlim = Math.sqrt(v.mu * 9.81 * 1.05 * (1 - v.wear * 0.09) / Math.max(ang, 1e-4));
        const reach = Math.sqrt(vlim * vlim + 2 * 9.81 * v.mu * 0.8 * k * 4);
        minV = Math.min(minV, reach);
      }
      // 가끔 실수 (브레이킹 지점 놓침 / 너무 일찍 제동)
      a.mistakeT -= dt;
      if (a.mistakeT <= 0 && Math.random() < dt * (1 - a.skill) * 0.4) { a.mistakeT = 1.5; a.mistake = Math.random() < 0.5 ? 1.07 : 0.85; }
      const mk = a.mistakeT > 0 ? a.mistake : 1;
      let tv = minV * a.skill * mk;
      // 러버밴딩 (쉬움/보통에서만 약하게)
      if (R.diff <= 1 && !a.rival) { const gap = a.prog - R.prog; tv *= gap > 0.1 ? 0.95 : gap < -0.1 ? 1.04 : 1; }
      if (block && block.ahead < 8 && block.o.speed < v.speed - 2 && a.laneT < 0.6) tv = Math.min(tv, block.o.speed + 1);
      if (v.speed < tv - 1) { v.throttle = 1; v.brake = 0; }
      else if (v.speed > tv + 1.5) { v.throttle = 0; v.brake = Math.min(1, (v.speed - tv) / 6); }
      else { v.throttle = 0.45; v.brake = 0; }
      v.handbrake = 0;
      const off = Math.hypot(r.pts[a.idx].x - v.pos.x, r.pts[a.idx].z - v.pos.z);
      a.stuck = (v.speed < 2 ? (a.stuck || 0) + dt : 0);
      if (off > r.width + 20 || a.stuck > 4 || v.inWater > 1) {
        const p = r.pts[a.idx]; v.place(p.x, p.z, Math.atan2(p.dx, p.dz)); a.stuck = 0;
      }
    }
    const sub = 2; for (let i = 0; i < sub; i++) v.step(dt / sub);
    v.applyTo(a.model);
    a.model.setBrake(v.brake > 0.1);
    a.model.setHeadlights(this.world.nightFactor);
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
