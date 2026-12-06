// Racing World - 경제/레벨/성능지수(PI) 공용 로직 (서버·클라이언트 공용)
import { CARS, CAR_BY_ID } from './cars.js';
import { CHAPTERS } from './story.js';

export const MAX_LEVEL = 50;
export const TIERS = [
  { name: '루키', key: 'rookie', min: 1, color: '#7fd17f' },
  { name: '브론즈', key: 'bronze', min: 10, color: '#cd7f32' },
  { name: '실버', key: 'silver', min: 25, color: '#c0c7d0' },
  { name: '골드', key: 'gold', min: 45, color: '#ffd23f' },
];
export function tierFor(level) {
  let t = TIERS[0];
  for (const x of TIERS) if (level >= x.min) t = x;
  return t;
}
export function xpForLevel(level) { return 1000 + 300 * (level - 1); } // level → level+1 필요 XP
export function levelFromXp(xp) {
  let lv = 1, rest = xp;
  while (lv < MAX_LEVEL && rest >= xpForLevel(lv)) { rest -= xpForLevel(lv); lv++; }
  return { level: lv, into: rest, need: lv >= MAX_LEVEL ? 0 : xpForLevel(lv) };
}

export const UPGRADES = {
  engine:       { name: '엔진 (캠/흡배기)', max: 3, desc: '출력 +8%/단계' },
  turbo:        { name: '과급 (터보/슈퍼차저)', max: 3, desc: '출력 +7%/단계' },
  weight:       { name: '경량화', max: 3, desc: '무게 -4%/단계' },
  tires:        { name: '타이어 컴파운드', max: 3, desc: '그립 +6%/단계' },
  suspension:   { name: '서스펜션', max: 3, desc: '핸들링 +5%/단계' },
  brakes:       { name: '브레이크', max: 3, desc: '제동력 +12%/단계' },
  transmission: { name: '변속기', max: 3, desc: '가속 +3%/단계, 최고속 증가' },
  aero:         { name: '에어로 (윙/스플리터)', max: 3, desc: '다운포스 +' },
};

const BODY_GRIP = { track: 1.18, hyper: 1.1, super: 1.06, sports: 1.02, coupe: 0.98, sedan: 0.96, hatch: 0.97,
  wagon: 0.94, muscle: 0.9, classic: 0.86, rally: 0.97, suv: 0.88, truck: 0.82, offroad: 0.84 };

const BODY_CDA = { track: 0.7, hyper: 0.62, super: 0.66, sports: 0.66, coupe: 0.68, sedan: 0.7, hatch: 0.72,
  wagon: 0.74, muscle: 0.8, classic: 0.78, rally: 0.75, suv: 1.0, truck: 1.15, offroad: 1.1 };
export function dragArea(body) { return BODY_CDA[body] || 0.7; }

export function defaultUpgrades() { return { engine: 0, turbo: 0, weight: 0, tires: 0, suspension: 0, brakes: 0, transmission: 0, aero: 0 }; }
export function defaultTune() { return { finalDrive: 1.0, downforce: 0.5, brakeBias: 0.55, rideHeight: 0.5, driftMode: false, steerLock: 0.5, manual: false }; }
export function defaultPaint(car) {
  return { body: car.color, metallic: 0.6, rough: 0.25, rim: '#c9ccd1', stripe: 'none', stripeColor: '#ffffff', caliper: '#d4121c', number: 0 };
}

export function carStats(carId, up = defaultUpgrades(), tune = defaultTune()) {
  const c = CAR_BY_ID[carId];
  if (!c) return null;
  const power = c.hp * (1 + up.engine * 0.08 + up.turbo * 0.07 + up.transmission * 0.03);
  const weight = c.kg * (1 - up.weight * 0.04);
  const grip = (BODY_GRIP[c.body] || 1) * (1 + up.tires * 0.06) * (c.drive === 'AWD' ? 1.03 : 1);
  const handling = 1 + up.suspension * 0.05 + up.aero * 0.03;
  const braking = 1 + up.brakes * 0.12;
  const downforce = (['hyper', 'super', 'track'].includes(c.body) ? 0.6 : 0.2) + up.aero * 0.35 * (0.5 + tune.downforce);
  const pw = power / weight * 1000; // hp per tonne
  let pi = 100 + 235 * Math.log(Math.max(pw, 40) / 40) + (grip - 1) * 650 + (handling - 1) * 300 + downforce * 25 + (braking - 1) * 80;
  pi = Math.round(Math.min(999, Math.max(100, pi)));
  const cda = dragArea(c.body) * (1 + downforce * 0.04);
  const topSpeed = Math.min(500, Math.cbrt(power * 745.7 * 0.8 / (0.5 * 1.2 * cda)) * 3.6);
  return { power, weight, grip, handling, braking, downforce, pi, cls: classFor(pi), topSpeed,
    cda, accel: Math.min(10, pw / 90), speedRating: Math.min(10, topSpeed / 45), handlingRating: Math.min(10, grip * handling * 6.5),
    brakingRating: Math.min(10, braking * 5 + grip * 2) };
}

export const CLASSES = [
  { cls: 'D', min: 100, color: '#3fb8e6' }, { cls: 'C', min: 401, color: '#f5d33f' },
  { cls: 'B', min: 501, color: '#ff8c2a' }, { cls: 'A', min: 601, color: '#f0453a' },
  { cls: 'S1', min: 701, color: '#a35cf0' }, { cls: 'S2', min: 801, color: '#3a5cf0' },
  { cls: 'X', min: 901, color: '#2ee68a' },
];
export function classFor(pi) { let r = CLASSES[0]; for (const c of CLASSES) if (pi >= c.min) r = c; return r.cls; }
export function classColor(cls) { return (CLASSES.find(c => c.cls === cls) || CLASSES[0]).color; }

export function upgradeCost(carId, key, toLevel) {
  const c = CAR_BY_ID[carId];
  const base = Math.max(1500, Math.min(60000, c.price * 0.025));
  const mult = { engine: 1.3, turbo: 1.4, weight: 1.0, tires: 0.8, suspension: 0.9, brakes: 0.7, transmission: 1.0, aero: 0.9 }[key] || 1;
  return Math.round(base * mult * toLevel * toLevel / 100) * 100;
}

export const STARTER_CARS = ['mazda_mx_5_miata_nd_2019', 'volkswagen_golf_r_mk8_2022', 'hyundai_elantra_n_2022'];

let uidCounter = 0;
export function newUid() { return Date.now().toString(36) + (uidCounter++).toString(36) + Math.random().toString(36).slice(2, 6); }

export function makeOwnedCar(carId) {
  const c = CAR_BY_ID[carId];
  return { uid: newUid(), carId, paint: defaultPaint(c), up: defaultUpgrades(), tune: defaultTune(), km: 0 };
}

export function newProfile(name) {
  return {
    name: String(name || 'Driver').slice(0, 16), credits: 300000, xp: 0, level: 1, v2: true, story: { ch: 0 },
    cars: [], current: null, starterPicked: false, wheelspins: 1,
    stats: { races: 0, wins: 0, podiums: 0, driftBest: 0, speedBest: 0, distance: 0, circuitsWon: {} },
    created: Date.now(),
  };
}

// ---- 액션들: 성공시 {ok:true,...}, 실패시 {ok:false, err} ----
export function actPickStarter(p, carId) {
  if (p.starterPicked) return { ok: false, err: '이미 스타터 차량을 받았습니다' };
  if (!STARTER_CARS.includes(carId)) return { ok: false, err: '잘못된 스타터' };
  const oc = makeOwnedCar(carId); p.cars.push(oc); p.current = oc.uid; p.starterPicked = true;
  return { ok: true, car: oc };
}
export function actBuyCar(p, carId) {
  const c = CAR_BY_ID[carId];
  if (!c) return { ok: false, err: '없는 차량' };
  if (p.cars.length >= 120) return { ok: false, err: '차고가 가득 찼습니다 (120대)' };
  if (p.credits < c.price) return { ok: false, err: '크레딧이 부족합니다' };
  p.credits -= c.price;
  const oc = makeOwnedCar(carId); p.cars.push(oc);
  return { ok: true, car: oc };
}
export function sellValue(oc) {
  const c = CAR_BY_ID[oc.carId];
  let up = 0; for (const k in oc.up) for (let l = 1; l <= oc.up[k]; l++) up += upgradeCost(oc.carId, k, l);
  return Math.round((c.price * 0.7 + up * 0.5) / 100) * 100;
}
export function actSellCar(p, uid) {
  const i = p.cars.findIndex(c => c.uid === uid);
  if (i < 0) return { ok: false, err: '차량 없음' };
  if (p.cars.length <= 1) return { ok: false, err: '마지막 차량은 팔 수 없습니다' };
  const v = sellValue(p.cars[i]); p.credits += v; p.cars.splice(i, 1);
  if (p.current === uid) p.current = p.cars[0].uid;
  return { ok: true, value: v };
}
export function actUpgrade(p, uid, key, level) {
  const oc = p.cars.find(c => c.uid === uid);
  if (!oc || !UPGRADES[key]) return { ok: false, err: '잘못된 요청' };
  level = Math.max(0, Math.min(UPGRADES[key].max, level | 0));
  const cur = oc.up[key];
  if (level <= cur) { oc.up[key] = level; return { ok: true, cost: 0 }; } // 다운그레이드는 무료(환불 없음)
  let cost = 0; for (let l = cur + 1; l <= level; l++) cost += upgradeCost(oc.carId, key, l);
  if (p.credits < cost) return { ok: false, err: '크레딧이 부족합니다' };
  p.credits -= cost; oc.up[key] = level;
  return { ok: true, cost };
}
export function actPaint(p, uid, paint) {
  const oc = p.cars.find(c => c.uid === uid);
  if (!oc) return { ok: false, err: '차량 없음' };
  const hex = v => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
  const np = { ...oc.paint };
  if (hex(paint.body)) np.body = paint.body;
  if (hex(paint.rim)) np.rim = paint.rim;
  if (hex(paint.stripeColor)) np.stripeColor = paint.stripeColor;
  if (hex(paint.caliper)) np.caliper = paint.caliper;
  if (['none', 'center', 'twin', 'side', 'livery'].includes(paint.stripe)) np.stripe = paint.stripe;
  if (typeof paint.metallic === 'number') np.metallic = Math.max(0, Math.min(1, paint.metallic));
  if (typeof paint.rough === 'number') np.rough = Math.max(0.02, Math.min(1, paint.rough));
  if (typeof paint.number === 'number') np.number = Math.max(0, Math.min(99, paint.number | 0));
  oc.paint = np; if (p.credits >= 500) p.credits -= 500; // 도색 비용
  return { ok: true };
}
export function actTune(p, uid, tune) {
  const oc = p.cars.find(c => c.uid === uid);
  if (!oc) return { ok: false, err: '차량 없음' };
  const t = { ...oc.tune };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, +v));
  if (tune.finalDrive != null) t.finalDrive = clamp(tune.finalDrive, 0.7, 1.4);
  if (tune.downforce != null) t.downforce = clamp(tune.downforce, 0, 1);
  if (tune.brakeBias != null) t.brakeBias = clamp(tune.brakeBias, 0.3, 0.8);
  if (tune.rideHeight != null) t.rideHeight = clamp(tune.rideHeight, 0, 1);
  if (tune.steerLock != null) t.steerLock = clamp(tune.steerLock, 0, 1);
  if (tune.driftMode != null) t.driftMode = !!tune.driftMode;
  if (tune.manual != null) t.manual = !!tune.manual;
  oc.tune = t; return { ok: true };
}
export function actSelect(p, uid) {
  if (!p.cars.find(c => c.uid === uid)) return { ok: false, err: '차량 없음' };
  p.current = uid; return { ok: true };
}

// 이벤트 보상 (클라이언트에서 계산된 결과 → 상한 적용)
export function actReward(p, r) {
  const xp = Math.max(0, Math.min(25000, r.xp | 0));
  const cr = Math.max(0, Math.min(600000, r.credits | 0));
  const before = levelFromXp(p.xp).level;
  p.xp += xp; p.credits += cr;
  const lv = levelFromXp(p.xp).level; p.level = lv;
  let spins = 0; if (lv > before) { spins = lv - before; p.wheelspins += spins; }
  const s = p.stats;
  if (r.type === 'race') { s.races++; if (r.position === 1) { s.wins++; if (r.circuit) s.circuitsWon[r.circuit] = (s.circuitsWon[r.circuit] || 0) + 1; } if (r.position <= 3) s.podiums++; }
  if (r.drift) s.driftBest = Math.max(s.driftBest, r.drift | 0);
  if (r.speed) s.speedBest = Math.max(s.speedBest, +r.speed || 0);
  if (r.distance) s.distance += Math.min(100, +r.distance || 0);
  return { ok: true, xp, credits: cr, levelUp: lv > before, level: lv, spins };
}

// 휠스핀: 크레딧 또는 차량
export function actWheelspin(p, rnd = Math.random) {
  if (p.wheelspins <= 0) return { ok: false, err: '휠스핀이 없습니다' };
  p.wheelspins--;
  const roll = rnd();
  if (roll < 0.35) {
    const pool = CARS.filter(c => c.price <= (roll < 0.04 ? 3000000 : 250000));
    const c = pool[Math.floor(rnd() * pool.length)];
    const oc = makeOwnedCar(c.id); if (p.cars.length < 120) p.cars.push(oc);
    return { ok: true, prize: 'car', carId: c.id, car: oc };
  }
  const amounts = [20000, 40000, 60000, 100000, 200000, 400000, 1000000];
  const w = [30, 25, 18, 12, 9, 5, 1]; let t = rnd() * 100, a = amounts[0];
  for (let i = 0; i < w.length; i++) { if (t < w[i]) { a = amounts[i]; break; } t -= w[i]; }
  p.credits += a;
  return { ok: true, prize: 'credits', amount: a };
}

// 기존 플레이어 데이터 업데이트 (v2: 시작 자금 증가 + 스토리)
export function migrateProfile(p) {
  if (!p) return p;
  if (!p.v2) { p.v2 = true; p.credits = (p.credits || 0) + 240000; }
  if (!p.story || typeof p.story.ch !== 'number') p.story = { ch: 0 };
  return p;
}

// 스토리 챕터 완료 → 보상 (순서대로만 가능)
export function actStory(p, ch) {
  migrateProfile(p);
  if (ch !== p.story.ch || !CHAPTERS[ch]) return { ok: false, err: '잘못된 챕터' };
  const rw = CHAPTERS[ch].reward;
  const r = actReward(p, { type: 'story', xp: rw.xp, credits: 0 });
  p.credits += rw.credits; r.credits = rw.credits;
  let car = null;
  if (rw.car && CAR_BY_ID[rw.car]) { car = makeOwnedCar(rw.car); p.cars.push(car); }
  p.story.ch++;
  return { ...r, ok: true, car, ch: p.story.ch };
}

export function sanitizeProfile(p) {
  if (!p || typeof p !== 'object') return null;
  const n = newProfile(p.name);
  n.credits = Math.max(0, Math.min(1e9, +p.credits || 0));
  n.xp = Math.max(0, Math.min(5e7, +p.xp || 0)); n.level = levelFromXp(n.xp).level;
  n.wheelspins = Math.max(0, Math.min(999, p.wheelspins | 0));
  n.starterPicked = !!p.starterPicked;
  n.cars = (Array.isArray(p.cars) ? p.cars : []).filter(c => c && CAR_BY_ID[c.carId]).slice(0, 120).map(c => ({
    uid: String(c.uid || newUid()).slice(0, 40), carId: c.carId,
    paint: { ...defaultPaint(CAR_BY_ID[c.carId]), ...(c.paint || {}) },
    up: { ...defaultUpgrades(), ...(c.up || {}) }, tune: { ...defaultTune(), ...(c.tune || {}) }, km: +c.km || 0,
  }));
  n.current = n.cars.find(c => c.uid === p.current) ? p.current : (n.cars[0] && n.cars[0].uid) || null;
  n.stats = { ...n.stats, ...(p.stats || {}) };
  n.v2 = !!p.v2; n.credits = n.credits; if (!p.v2) n.v2 = false;
  n.story = { ch: Math.max(0, Math.min(CHAPTERS.length, (p.story && p.story.ch) | 0)) };
  return migrateProfile(n);
}
