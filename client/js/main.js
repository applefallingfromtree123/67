// Racing World - 메인 게임 루프
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { CAR_BY_ID } from '/shared/cars.js';
import * as E from '/shared/economy.js';
import { World } from './world.js';
import { createCarModel } from './carModel.js';
import { Vehicle } from './physics.js';
import { AudioSys } from './audio.js';
import { Input } from './input.js';
import { Net } from './net.js';
import { Events } from './race.js';
import { UI } from './ui.js';
import { Story } from './storyMode.js';

const $ = s => document.querySelector(s);
const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

class Skills {
  constructor(game) { this.g = game; this.total = 0; this.chain = 0; this.mult = 1; this.dt = 0; this.idle = 0; this.label = ''; this.pending = 0; this.lostT = 0; }
  update(dt, v) {
    const ang = Math.abs(v.slipAngle);
    const drifting = !v.airborne && v.speed > 9 && ang > 0.22 && v.vx > 0 && v.inWater === 0;
    if (drifting) {
      this.chain += dt * v.speed * Math.min(ang, 1.2) * 28 * this.mult;
      this.dt += dt; this.idle = 0; this.label = ang > 0.7 ? '익스트림 드리프트' : ang > 0.45 ? '그레이트 드리프트' : '드리프트';
      this.mult = Math.min(6, 1 + Math.floor(this.dt / 2.5) * 0.5);
    } else if (this.chain > 0) {
      this.idle += dt;
      if (v.landed && v.landed > 0) { }
      if (this.idle > 1.8) this.bank();
    }
    if (v._wasAir && !v.airborne) {
      if (v.airTime > 0.5) { this.chain += v.airTime * 600 * this.mult; this.label = v.airTime > 1.5 ? '메가 점프!' : '점프!'; this.idle = 0; }
    }
    v._wasAir = v.airborne;
    if (v.collision > 0.35 && this.chain > 0) { this.chain = 0; this.mult = 1; this.dt = 0; this.lostT = 1.2; this.g.audio.beep(180, 0.3, 0.2); }
    if (this.lostT > 0) { this.lostT -= dt; this.g.ui.setSkill({ label: '크래시! 스킬 체인 소멸', score: 0, mult: 1, lost: true }); }
    else this.g.ui.setSkill(this.chain > 0 ? { label: this.label, score: this.chain, mult: this.mult } : null);
  }
  bank() {
    if (this.chain > 0) { this.total += this.chain; this.pending += this.chain; if (this.chain > 3000) this.g.ui.popup('스킬 체인 획득', `+${Math.round(this.chain).toLocaleString()} 점`, '#ff3df2'); }
    this.chain = 0; this.mult = 1; this.dt = 0; this.idle = 0;
  }
}

class Smoke {
  constructor(scene) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32); grd.addColorStop(0, 'rgba(235,235,235,0.9)'); grd.addColorStop(1, 'rgba(235,235,235,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    this.pool = [];
    for (let i = 0; i < 140; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; scene.add(s); this.pool.push({ s, life: 0, vel: new THREE.Vector3() });
    }
    this.i = 0;
  }
  emit(p, vx, vz, dirt) {
    const o = this.pool[this.i++ % this.pool.length];
    o.s.position.copy(p); o.s.position.x += (Math.random() - 0.5) * 0.4; o.s.position.z += (Math.random() - 0.5) * 0.4;
    o.vel.set(vx * 0.15 + (Math.random() - 0.5), 0.6 + Math.random() * 0.6, vz * 0.15 + (Math.random() - 0.5));
    o.life = 1; o.s.visible = true; o.s.material.color.set(dirt ? 0x9c8460 : 0xe8e8e8); o.s.scale.setScalar(1);
  }
  update(dt) {
    for (const o of this.pool) {
      if (o.life <= 0) continue;
      o.life -= dt * 0.55; if (o.life <= 0) { o.s.visible = false; continue; }
      o.s.position.addScaledVector(o.vel, dt); o.vel.multiplyScalar(1 - dt * 0.8);
      o.s.scale.setScalar(1 + (1 - o.life) * 6); o.s.material.opacity = o.life * 0.45;
    }
  }
}

class Game {
  constructor() {
    this.quality = localStorage.getItem('rw_quality') || (isTouch ? 'medium' : 'high');
    this.paused = false; this.camMode = 'chase'; this.dayCycle = false;
    this.remotes = new Map(); this.auctions = [];
    this.net = new Net(); this.audio = new AudioSys(); this.input = new Input();
    this.handlers = {};
  }
  on(t, f) { (this.handlers[t] = this.handlers[t] || []).push(f); }
  emit(t, d) { (this.handlers[t] || []).forEach(f => { try { f(d); } catch (e) { console.error(e); } }); }

  async boot() {
    const canvas = $('#game');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality !== 'low', powerPreference: 'high-performance', logarithmicDepthBuffer: false });
    r.setSize(innerWidth, innerHeight);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.55;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = this.quality !== 'low'; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 9000);
    this.applyQuality(this.quality, true);
    addEventListener('resize', () => this.resize());
    this.world = new World(this.scene, r, this.quality);
    await this.world.build((t, p) => { $('#load-text').textContent = t; $('#load-bar i').style.width = (p * 100) + '%'; });
    // 포스트 프로세싱
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.22, 0.35, 0.95);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    // 컬러 그레이딩 + 비네팅 (시네마틱 룩)
    this.grade = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uVig: { value: 0.32 }, uSat: { value: 1.12 }, uCon: { value: 1.06 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uVig, uSat, uCon; varying vec2 vUv;
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
          c.rgb = mix(vec3(l), c.rgb, uSat);
          c.rgb = (c.rgb - 0.5) * uCon + 0.5;
          c.rgb *= vec3(1.02, 1.0, 0.98);
          vec2 d = vUv - 0.5; c.rgb *= 1.0 - uVig * smoothstep(0.25, 0.85, dot(d, d) * 2.2);
          gl_FragColor = vec4(clamp(c.rgb, 0.0, 1.0), c.a);
        }`,
    });
    this.composer.addPass(this.grade);
    this.grade.enabled = this.quality !== 'low';
    this.bloom.enabled = this.quality === 'high';
    this.resize();
    this.ui = new UI(this);
    this.events = new Events(this);
    this.skills = new Skills(this);
    this.smoke = new Smoke(this.scene);
    // 헤드라이트
    this.headlight = new THREE.SpotLight(0xfff2dd, 0, 120, 0.55, 0.5, 1.2);
    this.scene.add(this.headlight, this.headlight.target);
    $('#loading').classList.add('hidden');
    $('#title').classList.remove('hidden');
    $('#name').value = localStorage.getItem('rw_name') || '';
    $('#quality').value = this.quality;
    // 타이틀 배경용 카메라 회전
    this.titleT = 0;
    this.titleLoop();
    await new Promise(res => $('#start').onclick = res);
    this.audio.init();
    const name = ($('#name').value.trim() || 'Driver' + Math.floor(Math.random() * 1000)).slice(0, 16);
    localStorage.setItem('rw_name', name);
    if ($('#quality').value !== this.quality) { localStorage.setItem('rw_quality', $('#quality').value); location.reload(); return; }
    $('#start').disabled = true; $('#start').textContent = '서버 연결 중...';
    if (isTouch && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => { });
    const online = await this.net.connect(name);
    this.titleDone = true;
    $('#title').classList.add('hidden');
    this.setupNet();
    this.ui.setOnline(online);
    this.makePlayer();
    if (isTouch) document.body.classList.add('show-touch');
    this.input.bindTouch(document.body);
    this.story = new Story(this);
    if (!this.net.profile.cars.length && !localStorage.getItem('rw_prologue')) await this.prologue();
    if (!this.net.profile.cars.length) {
      $('#hud').classList.add('hidden');
      this.menuCam = true;
      await this.ui.showStarter();
      this.menuCam = false;
      this.applyCurrentCar();
      this.ui.popup('Racing World 에 오신 것을 환영합니다!', '이벤트 마커(빛기둥)로 가서 레이스를 시작하세요. 목표: 골드 등급!', '#ffd23f');
    }
    $('#hud').classList.remove('hidden');
    this.ui.updateProfileChip();
    this.net.on('profileChanged', () => this.ui.updateProfileChip());
    this.startLoop();
    setTimeout(() => this.story.begin(), 800);
  }

  startLoop() { if (this.looping) return; this.looping = true; this.last = performance.now(); this.loop(); }

  // ---------- 프롤로그: 페스티벌 차량(하이퍼카)으로 오프닝 레이스 ----------
  async prologue() {
    const P = this.player, keep = P.oc, prevTime = this.world.time;
    const carId = CAR_BY_ID.lamborghini_revuelto_2024 ? 'lamborghini_revuelto_2024' : E.STARTER_CARS[0];
    const oc = E.makeOwnedCar(carId);
    oc.paint = { ...E.defaultPaint(CAR_BY_ID[carId]), body: '#f2b300', rim: '#141414', caliper: '#f2b300', metallic: 0.75, rough: 0.16, stripe: 'none', number: 0 };
    P.oc = oc; P.car = CAR_BY_ID[carId]; P.veh.setCar(carId, oc.up, oc.tune); this.buildPlayerModel();
    this.world.setTimeOfDay(0.69); // 골든아워
    $('#hud').classList.remove('hidden');
    this.ui.updateProfileChip();
    this.startLoop();
    const aiCars = ['ferrari_sf90_stradale_2020', 'mclaren_720s_2017', 'lamborghini_huracan_sto_2021', 'bugatti_chiron_super_sport_2022', 'koenigsegg_jesko_absolut_2022', 'porsche_918_spyder_2015', 'ford_gt_2017', 'mclaren_senna_2018', 'pagani_huayra_bc_2017']
      .filter(id => CAR_BY_ID[id]);
    const m = this.events.markers.find(x => x.kind === 'race' && x.data.circuit.id === 'coast');
    this.camMode = 'chase';
    this.events.start(m, { prologue: true, laps: 1, diff: 0, slot: 4, aiCars });
    const skip = document.createElement('button'); skip.id = 'skip-prologue'; skip.textContent = '프롤로그 건너뛰기 ▶▶';
    document.body.appendChild(skip);
    await this.story.dialog([
      ['seoyun', '레이싱 월드 페스티벌 개막식에 오신 걸 환영해요! 저는 페스티벌 디렉터 한서윤이에요.'],
      ['seoyun', '오프닝 레이스의 주인공은 바로 당신이에요. 페스티벌이 준비한 람보르기니 레부엘토, 1001마력이에요!'],
      ['seoyun', '코스탈 하이웨이 한 바퀴! 노을 지는 해안선을 따라 최고의 하이퍼카들과 달려 보세요.'],
      ['marco', '출발 신호 다섯 개가 모두 꺼지면 출발이야. 그 전에 출발하면 안 돼!'],
    ], '프롤로그 · 페스티벌 개막');
    const res = await new Promise(done => {
      this.on('prologueFinish', e => done(e));
      skip.onclick = () => { if (this.events.active) this.events.endEvent(false); done(null); };
    });
    skip.remove();
    await new Promise(r => setTimeout(r, 1200));
    await this.story.dialog(res ? [
      ['seoyun', res.pos === 1 ? '우승이에요! 관중들이 열광하고 있어요! 정말 화려한 데뷔네요!' : `${res.pos}위! 첫 레이스치고 대단해요. 관중들의 함성 들리죠?`],
      ['seoyun', '하지만 아쉽게도 그 레부엘토는 페스티벌 소유예요. 반납해 주셔야 해요.'],
      ['seoyun', '이제 당신만의 첫 차를 골라요. 실력을 쌓으면 언젠가 이런 하이퍼카를 직접 갖게 될 거예요!'],
    ] : [['seoyun', '좋아요, 바로 시작해요! 당신만의 첫 차를 골라 주세요.']], '프롤로그');
    localStorage.setItem('rw_prologue', '1');
    this.world.setTimeOfDay(prevTime);
    P.oc = keep; P.car = CAR_BY_ID[keep.carId]; P.veh.setCar(keep.carId, keep.up, keep.tune); this.buildPlayerModel();
    const sp = this.world.roads.find(r => r.id === 'city').pts[30];
    P.veh.place(sp.x, sp.z, Math.atan2(sp.dx, sp.dz));
  }

  titleLoop() {
    if (this.titleDone) return;
    this.titleT += 0.0015;
    const t = this.titleT, c = this.camera;
    c.position.set(Math.cos(t) * 700 - 1300, 180, Math.sin(t) * 700 + 500);
    c.lookAt(-1300, 20, 500);
    this.world.update(0.016, c.position);
    this.composer.render();
    requestAnimationFrame(() => this.titleLoop());
  }

  applyQuality(q, init) {
    this.quality = q;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 1) : q === 'medium' ? Math.min(dpr, 1.35) : dpr);
    if (this.bloom) this.bloom.enabled = q === 'high';
    if (!init) this.resize();
  }
  resize() {
    this.renderer.setSize(innerWidth, innerHeight);
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    if (this.composer) { this.composer.setSize(innerWidth, innerHeight); this.composer.setPixelRatio(this.renderer.getPixelRatio()); }
  }

  // ---------- 플레이어 ----------
  makePlayer() {
    const p = this.net.profile;
    const oc = p.cars.find(c => c.uid === p.current) || E.makeOwnedCar(E.STARTER_CARS[0]);
    this.player = { oc, car: CAR_BY_ID[oc.carId] };
    this.player.veh = new Vehicle(this.world, oc.carId, oc.up, oc.tune);
    this.player.veh.onShift = () => { };
    // 시작 위치: 도시 서킷 근처
    const sp = this.world.roads.find(r => r.id === 'city').pts[30];
    this.player.veh.place(sp.x, sp.z, Math.atan2(sp.dx, sp.dz));
    this.buildPlayerModel();
  }
  buildPlayerModel() {
    const P = this.player;
    if (P.model) { this.scene.remove(P.model.group); P.model.dispose(); }
    P.model = createCarModel(P.car, P.oc.paint);
    this._inCab = null;
    P.model.group.traverse(o => { if (o.isMesh) o.castShadow = this.quality !== 'low'; });
    this.scene.add(P.model.group);
    if (P.voice) P.voice.dispose();
    P.voice = this.audio.createEngine(P.car, true);
  }
  applyCurrentCar() {
    const p = this.net.profile; const oc = p.cars.find(c => c.uid === p.current); if (!oc) return;
    const P = this.player, changed = P.oc.carId !== oc.carId || P.oc.uid !== oc.uid;
    P.oc = oc; P.car = CAR_BY_ID[oc.carId];
    const assist = P.veh.assist;
    P.veh.setCar(oc.carId, oc.up, oc.tune); P.veh.assist = assist;
    this.restorePreview();
    if (changed || true) this.buildPlayerModel();
    this.ui.updateProfileChip();
  }
  // 메뉴 프리뷰
  previewCar(carId, paint) {
    const car = CAR_BY_ID[carId];
    if (this.preview) { this.scene.remove(this.preview.group); this.preview.dispose(); }
    this.preview = createCarModel(car, paint || E.defaultPaint(car));
    this.preview.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.player.veh.applyTo(this.preview);
    this.scene.add(this.preview.group);
    this.player.model.group.visible = false;
  }
  previewOwned(oc) {
    if (oc.uid === this.player.oc.uid) { this.restorePreview(); this.player.model.setPaint(oc.paint); }
    else this.previewCar(oc.carId, oc.paint);
  }
  previewPaint(paint) { (this.preview || this.player.model).setPaint(paint); }
  restorePreview() {
    if (this.preview) { this.scene.remove(this.preview.group); this.preview.dispose(); this.preview = null; }
    if (this.player && this.player.model) { this.player.model.group.visible = true; this.player.model.setPaint(this.player.oc.paint); }
  }
  revPreview(carId) {
    const v = this.audio.createEngine(CAR_BY_ID[carId], true); if (!v) return;
    const prof = v.p; let t = 0;
    const id = setInterval(() => {
      t += 0.05;
      const rpm = t < 0.4 ? prof.idle || 800 : t < 1.4 ? (prof.idle || 800) + (prof.red * 0.95 - (prof.idle || 800)) * Math.min(1, (t - 0.4) / 0.8) : t < 2.4 ? prof.red * 0.9 - (t - 1.4) * prof.red * 0.6 : prof.idle || 800;
      v.update(rpm || 3000, t > 0.4 && t < 1.4 ? 1 : 0, 0, 0.05);
      if (t > 3) { clearInterval(id); v.dispose(); }
    }, 50);
  }
  onMenu(open) {
    if (open) { this.orbit = 0; this.player.veh.throttle = 0; }
    else this.restorePreview();
  }

  teleport(x, z, yaw) {
    if (this.events.active) this.events.endEvent(true);
    const near = this.world.nearestRoad(x, z, 3);
    if (near && yaw == null) { x = near.p.x; z = near.p.z; yaw = Math.atan2(near.p.dx, near.p.dz); }
    this.player.veh.place(x, z, yaw || 0);
  }
  resetCar() {
    const v = this.player.veh;
    let ref = null;
    const ev = this.events.active;
    if (ev && ev.road && ev.idx != null) ref = { p: ev.road.pts[ev.idx] };
    else ref = this.world.nearestRoad(v.pos.x, v.pos.z, 4);
    if (ref) v.place(ref.p.x, ref.p.z, Math.atan2(ref.p.dx, ref.p.dz));
    this.skills.chain = 0;
  }

  async reward(r, show) {
    const res = await this.net.act({ type: 'reward', r });
    if (!res.ok) return;
    if (show) this.ui.popup('보상 획득', `+${res.xp.toLocaleString()} XP · +${res.credits.toLocaleString()} CR`, '#ffd23f');
    if (res.levelUp) {
      const tier = E.tierFor(res.level), prevTier = E.tierFor(res.level - res.spins);
      this.ui.popup(`레벨 업! Lv.${res.level}`, `휠스핀 +${res.spins}`, '#2ee6c8'); this.audio.chime();
      this.emit('level', { level: res.level });
      if (tier.key !== prevTier.key) {
        this.ui.popup(`${tier.name} 등급 승급!`, tier.key === 'gold' ? '🏅 금색 배지 획득! 최고의 드라이버!' : `${tier.name} 배지를 획득했습니다`, tier.color);
        $('#promo').innerHTML = `<div class="badge huge ${tier.key}"></div><h1>${tier.name} 등급 승급!</h1><p>${tier.key === 'gold' ? '금색 배지를 획득했습니다! 축하합니다!' : '다음 목표: ' + (E.TIERS.find(t => t.min > res.level) || tier).name}</p>`;
        $('#promo').classList.remove('hidden'); setTimeout(() => $('#promo').classList.add('hidden'), 5000);
      }
    }
    this.ui.updateProfileChip();
  }

  // ---------- 네트워크 ----------
  setupNet() {
    const n = this.net;
    n.on('status', on => this.ui.setOnline(on));
    n.on('chat', m => this.ui.addChat(m));
    n.on('sys', m => this.ui.addChat({ sys: true, text: m.text }));
    n.on('notice', m => this.ui.popup('알림', m.text, '#4fc3ff'));
    n.on('auctions', m => { this.auctions = m.list; });
    n.on('pos', m => this.onRemotePos(m.list));
    n.on('leave', m => this.removeRemote(m.id));
    if (!n.online) this.ui.addChat({ sys: true, text: '오프라인 모드 - 서버에 연결되지 않아 진행 상황이 기기에만 저장됩니다.' });
    else this.ui.addChat({ sys: true, text: '서버에 연결되었습니다. Enter 또는 💬 버튼으로 채팅하세요.' });
  }
  sendChat(t) { if (this.net.online) this.net.send({ t: 'chat', text: t }); else this.ui.addChat({ sys: true, text: '오프라인 상태에서는 채팅할 수 없습니다' }); }
  onRemotePos(list) {
    const seen = new Set();
    for (const o of list) {
      if (o.id === this.net.myId) continue;
      seen.add(o.id);
      let R = this.remotes.get(o.id);
      if (!R || R.carId !== o.s.car || R.col !== o.s.col) {
        if (R) this.removeRemote(o.id);
        const car = CAR_BY_ID[o.s.car]; if (!car) continue;
        const paint = E.defaultPaint(car); paint.body = /^#[0-9a-f]{6}$/i.test(o.s.col) ? o.s.col : paint.body;
        const model = createCarModel(car, paint);
        const label = nameSprite(o.name); label.position.y = car.hei + 1.2; model.group.add(label);
        this.scene.add(model.group);
        R = { model, carId: o.s.car, col: o.s.col, pos: new THREE.Vector3(...o.s.p), q: new THREE.Quaternion(...o.s.q), tp: new THREE.Vector3(), tq: new THREE.Quaternion(), name: o.name, voice: null };
        R.voice = this.audio.createEngine(car, false);
        this.remotes.set(o.id, R);
      }
      R.tp.fromArray(o.s.p); R.tq.fromArray(o.s.q); R.speed = o.s.v; R.t = performance.now();
    }
    for (const id of [...this.remotes.keys()]) if (!seen.has(id)) this.removeRemote(id);
  }
  removeRemote(id) {
    const R = this.remotes.get(id); if (!R) return;
    this.scene.remove(R.model.group); R.model.dispose(); if (R.voice) R.voice.dispose(); this.remotes.delete(id);
  }
  remotePositions() { return [...this.remotes.values()].map(r => r.pos); }

  // ---------- 루프 ----------
  loop() {
    requestAnimationFrame(() => this.loop());
    const now = performance.now();
    let dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.frame(dt);
  }

  frame(dt) {
    const P = this.player, v = P.veh;
    this.input.update(dt);
    for (const ev of this.input.popEvents()) this.handleEvent(ev);
    if (!this.paused && !this.menuCam) {
      v.steer = this.input.steer; v.throttle = this.input.throttle; v.brake = this.input.brake; v.handbrake = this.input.handbrake;
      const sub = 4; for (let i = 0; i < sub; i++) v.step(dt / sub);
      if (v.inWater > 1.5) { this.ui.popup('물에 빠졌습니다', '가까운 도로로 이동합니다', '#4fc3ff'); this.resetCar(); }
      this.skills.update(dt, v);
      if (this.skills.pending > 6000 || (this.skills.pending > 0 && (this.pendT = (this.pendT || 0) + dt) > 25)) {
        const s = this.skills.pending; this.skills.pending = 0; this.pendT = 0;
        this.reward({ type: 'skill', xp: s / 6, credits: s / 2, drift: s }, false);
      }
      // 주행 거리 보상
      this.distAcc = (this.distAcc || 0) + v.speed * dt;
      if (this.distAcc > 2000) { this.distAcc = 0; this.reward({ type: 'drive', xp: 300, credits: 2500, distance: 2 }, false); this.ui.popup('주행 보너스', '+2,500 CR · 2km 주행', '#2ee68a'); }
      this.events.update(dt);
      if (v.collision > 0.15 && (this.lastImpact || 0) < now() - 250) { this.audio.impact(v.collision); this.lastImpact = now(); }
    }
    v.applyTo(P.model, 0.02 - (P.oc.tune.rideHeight - 0.5) * 0.06);
    const inCab = this.camMode === 'cockpit' && !this.paused;
    if (inCab !== this._inCab) { this._inCab = inCab; P.model.setInterior(inCab); this.audio.setCabin(inCab); }
    P.model.setBrake(v.brake > 0.1 || v.handbrake > 0);
    if (this.preview) v.applyTo(this.preview);
    // 연기
    if (!this.paused && (Math.abs(v.slipAngle) > 0.3 && v.speed > 8 || v.spin > 0.3 || (v.handbrake && v.speed > 6)) && !v.airborne) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), lx = Math.cos(v.yaw), lz = -Math.sin(v.yaw);
      for (const s of [-1, 1]) {
        if (Math.random() < 0.6) this.smoke.emit(new THREE.Vector3(v.pos.x - fx * v.L * 0.5 + lx * s * v.halfW * 0.8, v.pos.y + 0.3, v.pos.z - fz * v.L * 0.5 + lz * s * v.halfW * 0.8), v.lastVw[0], v.lastVw[1], v.surface === 1);
      }
    } else if (!this.paused && v.surface === 1 && v.speed > 12 && Math.random() < 0.4) {
      const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
      this.smoke.emit(new THREE.Vector3(v.pos.x - fx * v.L * 0.5, v.pos.y + 0.2, v.pos.z - fz * v.L * 0.5), v.lastVw[0], v.lastVw[1], true);
    }
    this.smoke.update(dt);
    // 오디오
    if (P.voice) P.voice.update(v.rpm, this.paused ? 0 : v.throttle, 0, dt);
    const skid = v.airborne ? 0 : Math.max(Math.min(1, (Math.abs(v.slipAngle) - 0.15) * 2.5) * Math.min(1, v.speed / 10), v.spin * 0.8, v.handbrake && v.speed > 3 ? 0.7 : 0, v.brake > 0.8 && v.speed > 15 && !v.assist.abs ? 0.6 : 0);
    this.audio.updateWorld(this.paused ? 0 : v.speed, this.paused ? 0 : Math.max(0, skid) * (v.surface === 0 ? 1 : 0.3), v.surface === 1 && !this.paused);
    if (this.audio.ctx && this.audio.ctx.listener) {
      const L = this.audio.ctx.listener, c = this.camera.position;
      if (L.positionX) { L.positionX.value = c.x; L.positionY.value = c.y; L.positionZ.value = c.z; } else L.setPosition(c.x, c.y, c.z);
      const f = new THREE.Vector3(); this.camera.getWorldDirection(f);
      if (L.forwardX) { L.forwardX.value = f.x; L.forwardY.value = f.y; L.forwardZ.value = f.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; } else L.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
    // 원격 플레이어 보간
    for (const R of this.remotes.values()) {
      R.pos.lerp(R.tp, Math.min(1, dt * 8)); R.q.slerp(R.tq, Math.min(1, dt * 8));
      R.model.group.position.copy(R.pos); R.model.group.quaternion.copy(R.q);
      for (const w of R.model.wheels) w.spin.rotation.x += (R.speed || 0) / w.r * dt;
      if (R.voice) { const d = R.pos.distanceTo(this.camera.position); R.voice.update(d < 200 ? 1500 + (R.speed || 0) * 60 : 800, Math.min(1, (R.speed || 0) / 30), 0, dt, R.pos); }
    }
    // 위치 전송
    this.sendT = (this.sendT || 0) + dt;
    if (this.sendT > 0.1 && this.net.online) {
      this.sendT = 0; const g = P.model.group;
      this.net.send({ t: 'state', s: { p: [g.position.x, g.position.y, g.position.z].map(x => +x.toFixed(2)), q: g.quaternion.toArray().map(x => +x.toFixed(3)), v: +v.vx.toFixed(1), car: P.oc.carId, col: P.oc.paint.body } });
    }
    // 낮/밤
    if (this.dayCycle) { this.dayT = (this.dayT || 0) + dt; if (this.dayT > 0.5) { this.world.setTimeOfDay((this.world.time + this.dayT / 1200) % 1); this.dayT = 0; } }
    const night = this.world.nightFactor;
    P.model.setHeadlights(night);
    this.headlight.intensity = night * 220;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    this.headlight.position.set(v.pos.x + fx * v.L * 0.5, v.pos.y + 0.8, v.pos.z + fz * v.L * 0.5);
    this.headlight.target.position.set(v.pos.x + fx * 30, v.pos.y - 1, v.pos.z + fz * 30);
    // 카메라
    this.updateCamera(dt);
    this.world.update(dt, v.pos);
    // 이벤트 프롬프트
    const near = this.events.nearby(v.pos);
    this.ui.setPrompt(this.paused ? null : near);
    this.nearMarker = near;
    // HUD
    this.hudT = (this.hudT || 0) + dt;
    if (this.hudT > 0.05) { this.hudT = 0; this.ui.drawSpeedo(v); }
    this.mmT = (this.mmT || 0) + dt;
    if (this.mmT > 0.1) { this.mmT = 0; this.ui.drawMinimap(v.pos, v.yaw, this.remotePositions(), this.events.markers.filter(m => m.kind !== 'timeattack')); }
    $('#cam-name').textContent = { chase: '추적', far: '원거리', hood: '후드', cockpit: '1인칭 (실내)', bumper: '범퍼' }[this.camMode];
    this.renderer.info.autoReset = true;
    this.composer.render();
  }

  handleEvent(ev) {
    const ui = this.ui;
    if (this.dialogOpen) return;
    if (ev === 'menu') { if (ui.mapOpen) ui.toggleMap(false); else if (ui.menuOpen) ui.closeMenu(); else ui.openMenu(); return; }
    if (ev === 'map') { ui.toggleMap(); return; }
    if (ev === 'chat') { $('#chat').classList.remove('collapsed'); setTimeout(() => $('#chat-input').focus(), 30); return; }
    if (this.paused) return;
    if (ev === 'camera') {
      const modes = ['chase', 'far', 'cockpit', 'hood', 'bumper'];
      this.camMode = modes[(modes.indexOf(this.camMode) + 1) % modes.length];
      this.audio.setCabin(this.camMode === 'cockpit');
      this.player.model.setInterior(this.camMode === 'cockpit');
    }
    if (ev === 'reset') this.resetCar();
    if (ev === 'shiftUp') this.player.veh.shiftUp();
    if (ev === 'shiftDown') this.player.veh.shiftDown();
    if (ev === 'lookback') this.lookBack = !this.lookBack;
    if (ev === 'interact') {
      if (this.events.active && (this.events.active.kind === 'race' || this.events.active.kind === 'timeattack')) { if (confirm('이벤트를 포기할까요?')) this.events.endEvent(true); }
      else if (this.nearMarker) this.events.start(this.nearMarker);
    }
    if (ev === 'quit') { if (this.events.active) this.events.endEvent(true); }
  }

  updateCamera(dt) {
    const v = this.player.veh, cam = this.camera, model = this.preview || this.player.model;
    const g = model.group;
    if (this.paused || this.menuCam) {
      // 쇼룸 오비트
      this.orbit = (this.orbit || 0) + dt * 0.25;
      const menuShift = this.ui && this.ui.menuOpen ? 1 : 0;
      const len = this.preview ? this.preview.group.userData.len || v.car.len : v.car.len;
      const d = Math.max(7.5, len * 1.9);
      const a = this.orbit + v.yaw + 0.7;
      cam.position.set(g.position.x + Math.sin(a) * d, g.position.y + 1.9, g.position.z + Math.cos(a) * d);
      cam.lookAt(g.position.x, g.position.y + 0.55, g.position.z);
      // 메뉴 패널이 오른쪽을 가리므로 차가 화면 왼쪽-가운데에 오도록 시선을 오른쪽으로 이동
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
      const look = new THREE.Vector3(g.position.x, g.position.y + 0.55, g.position.z).addScaledVector(right, menuShift * d * 0.2);
      cam.lookAt(look);
      cam.fov = 50; cam.updateProjectionMatrix();
      g.updateMatrixWorld();
      return;
    }
    const interior = this.player.model.group.children[this.player.model.group.children.length - 1];
    const fwd = new THREE.Vector3(Math.sin(v.yaw), 0, Math.cos(v.yaw));
    const speedK = Math.min(1, v.speed / 80);
    let fov = 62 + speedK * 16;
    if (this.camMode === 'chase' || this.camMode === 'far') {
      const far = this.camMode === 'far';
      const dist = (far ? 9.5 : 6.2) + v.car.len * 0.3 + speedK * 1.5;
      const hgt = (far ? 3.4 : 2.0) + v.car.hei * 0.4;
      // 이동 방향을 부드럽게 따라감 (드리프트 시 차 측면이 보이도록)
      const velDir = v.speed > 3 ? new THREE.Vector3(v.lastVw[0], 0, v.lastVw[1]).normalize() : fwd.clone();
      const want = fwd.clone().lerp(velDir, 0.5).normalize();
      if (this.lookBack) want.negate();
      this.camDir = this.camDir ? this.camDir.lerp(want, Math.min(1, dt * 4)).normalize() : want;
      const target = new THREE.Vector3(v.pos.x, v.pos.y + 1.0, v.pos.z);
      const desired = target.clone().addScaledVector(this.camDir, -dist); desired.y += hgt;
      const gh = this.world.heightAt(desired.x, desired.z) + 1.2; if (desired.y < gh) desired.y = gh;
      cam.position.lerp(desired, Math.min(1, dt * 10));
      cam.lookAt(target.x + fwd.x * 2, target.y + 0.4, target.z + fwd.z * 2);
      // 고속 카메라 흔들림
      if (v.speed > 40) { cam.rotation.z += (Math.random() - 0.5) * 0.002 * speedK; }
      interior.visible = false;
    } else {
      g.updateMatrixWorld();
      let local;
      if (this.camMode === 'cockpit') { local = model.cockpit.clone(); interior.visible = true; fov = 70 + speedK * 8; }
      else if (this.camMode === 'hood') { local = new THREE.Vector3(0, v.car.hei * 0.82 + 0.1, v.car.len * 0.08); interior.visible = false; }
      else { local = new THREE.Vector3(0, 0.55, v.car.len * 0.5 + 0.1); interior.visible = false; }
      const wp = local.applyMatrix4(g.matrixWorld);
      cam.position.copy(wp);
      const look = new THREE.Vector3(0, local.y - 0.05, 30);
      const q = g.quaternion.clone();
      cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.lookBack ? 0 : Math.PI));
      void look;
      cam.rotateY(-v.steerAngle * 0.25);
    }
    cam.fov += (fov - cam.fov) * Math.min(1, dt * 3); cam.updateProjectionMatrix();
  }
}

function nameSprite(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 8, 256, 48); g.fillStyle = '#4fc3ff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillText(name, 128, 43);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); s.scale.set(4, 1, 1); return s;
}
const now = () => performance.now();

const game = new Game();
window.RW = game;
game.boot().catch(e => { console.error(e); $('#load-text').textContent = '오류: ' + e.message; });
