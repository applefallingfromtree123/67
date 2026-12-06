// 차량 물리 (자전거 모델 + 단순화 Pacejka 타이어 + 변속기 + 서스펜션 비주얼)
import * as THREE from 'three';
import { CAR_BY_ID, ENGINE_PROFILES } from '/shared/cars.js';
import { carStats } from '/shared/economy.js';

const G = 9.81;
const tire = (alpha) => Math.sin(1.45 * Math.atan(9 * alpha)); // 정규화 횡력

export class Vehicle {
  constructor(world, carId, up, tune) {
    this.world = world;
    this.pos = new THREE.Vector3();
    this.yaw = 0; this.vx = 0; this.vy = 0; this.r = 0; // 로컬 전진/횡속도, 요레이트
    this.velY = 0; this.airborne = false; this.airTime = 0;
    this.pitch = 0; this.roll = 0; this.bodyPitch = 0; this.bodyRoll = 0;
    this.steerAngle = 0; this.rpm = 900; this.gear = 1; this.shiftT = 0;
    this.throttle = 0; this.brake = 0; this.handbrake = 0; this.steer = 0;
    this.wheelRot = 0; this.slipFront = 0; this.slipRear = 0; this.spin = 0; this.ax = 0;
    this.surface = 0; this.inWater = 0; this.collision = 0;
    this.assist = { tcs: true, stm: true, abs: true };
    this.draft = 0;      // 슬립스트림 (0~0.4 공기저항 감소)
    this.wear = 0;       // 타이어 마모 (0~1)
    this.wearOn = false; // 레이스 중에만 마모
    this.setCar(carId, up, tune);
  }

  setCar(carId, up, tune) {
    const c = CAR_BY_ID[carId]; this.car = c; this.up = up; this.tune = tune;
    const st = carStats(carId, up, tune); this.stats = st;
    this.mass = st.weight;
    this.power = st.power * 745.7;
    this.mu = 1.05 * st.grip;
    this.handling = st.handling;
    this.brakeForce = st.braking;
    this.cda = st.cda;
    this.cl = st.downforce * 1.1;
    this.L = c.len * 0.6; this.halfW = c.wid / 2;
    const rearBias = ['super', 'hyper', 'track'].includes(c.body) ? 0.57 : c.engine.startsWith('F') && c.brand === 'Porsche' ? 0.6 : 0.47;
    this.b = this.L * (1 - rearBias); this.a = this.L * rearBias; // a: 무게중심~앞차축, b: ~뒷차축
    // (rearBias가 클수록 무게중심이 뒤에)
    this.a = this.L * rearBias; this.b = this.L - this.a;
    this.I = this.mass * this.a * this.b * 1.05;
    this.cgH = c.hei * 0.36;
    this.drive = c.drive;
    this.eng = ENGINE_PROFILES[c.engine];
    this.electric = !!this.eng.electric;
    this.redline = this.eng.red; this.idle = this.eng.idle || 0;
    this.wheelR = ({ truck: 0.43, offroad: 0.42, suv: 0.38 })[c.body] || 0.34;
    this.offroadK = ['offroad', 'truck', 'rally', 'suv'].includes(c.body) ? 0.92 : 0.72;
    // 변속비: 최고단에서 레드라인 = 최고속 * 1.03
    const vmax = st.topSpeed / 3.6 * 1.03;
    this.gears = this.electric ? 1 : (c.hp > 600 ? 7 : c.year < 1980 ? 4 : c.year < 2000 ? 5 : 6);
    const wRed = this.redline * Math.PI / 30;
    const topRatio = wRed * this.wheelR / vmax;
    const spread = this.electric ? 1 : (this.gears >= 7 ? 3.6 : this.gears === 6 ? 3.3 : this.gears === 5 ? 3.0 : 2.6) * (1 + (up.transmission || 0) * 0.04);
    this.ratios = [];
    for (let i = 0; i < this.gears; i++) this.ratios.push(topRatio * Math.pow(spread, 1 - i / Math.max(1, this.gears - 1)));
    this.finalDrive = 1 / (tune.finalDrive || 1);
    if (this.gear > this.gears) this.gear = this.gears;
    this.maxSteer = 0.55 + (tune.steerLock - 0.5) * 0.25;
    this.manual = !!tune.manual;
    this.driftMode = !!tune.driftMode;
  }

  place(x, z, yaw) {
    this.pos.set(x, this.world.heightAt(x, z), z); this.yaw = yaw;
    this.vx = this.vy = this.r = this.velY = 0; this.airborne = false; this.gear = 1;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get kmh() { return this.speed * 3.6; }
  get slipAngle() { return this.speed > 3 ? Math.atan2(this.vy, Math.abs(this.vx)) : 0; }

  powerCurve(x) { // x = rpm/redline
    if (this.electric) return x < 0.35 ? 0.95 : Math.max(0.55, 1 - (x - 0.35) * 0.65);
    const t = this.eng.turbo || 0;
    let p = Math.pow(Math.sin(Math.min(x, 0.92) / 0.92 * Math.PI / 2), 1.1 + t * 0.6);
    if (x > 0.92) p *= 1 - (x - 0.92) * 2;
    return Math.max(0.12, p);
  }

  shiftUp() { if (this.gear < this.gears && this.shiftT <= 0) { this.gear++; this.shiftT = 0.14; this.onShift && this.onShift(1); } }
  shiftDown() { if (this.gear > 1 && this.shiftT <= 0) { this.gear--; this.shiftT = 0.1; this.onShift && this.onShift(-1); } }

  step(dt) {
    const w = this.world;
    const speed = this.speed;
    // ----- 조향 -----
    const speedK = Math.min(1, speed / 55);
    const maxSteer = this.maxSteer * (1 - speedK * 0.72) * (0.9 + this.handling * 0.1);
    let target = -this.steer * maxSteer;
    // 카운터스티어 보조 (드리프트 시 자연스럽게)
    if (this.assist.stm && speed > 6 && !this.driftMode) target += this.slipAngle * 0.35;
    const rate = 3.2;
    this.steerAngle += Math.max(-rate * dt, Math.min(rate * dt, target - this.steerAngle));

    // ----- 지면 -----
    const fwdX = Math.sin(this.yaw), fwdZ = Math.cos(this.yaw);
    const ground = w.heightAt(this.pos.x, this.pos.z);
    this.surface = w.surfaceAt(this.pos.x, this.pos.z);
    const surfMu = this.surface === 0 ? 1 : this.surface === 1 ? this.offroadK : 0.4;
    const mu = this.mu * surfMu * (1 - this.wear * 0.09);

    // ----- 변속/엔진 -----
    const wheelW = this.vx / this.wheelR;
    const ratio = this.ratios[this.gear - 1] * this.finalDrive;
    let engRpm = Math.abs(wheelW) * ratio * 30 / Math.PI;
    const reversing = this.vx < 0.5 && this.brake > 0.1 && this.throttle < 0.1 && speed < 1.5 ? true : (this.reverse && this.brake > 0.05);
    this.reverse = reversing;
    // 휠스핀/드리프트 중에는 바퀴가 노면보다 빨리 돌아 RPM 유지
    const sliding = Math.abs(this.slipAngle) > 0.2 && this.drive !== 'FWD';
    const freeRev = (this.wasSpinning || (sliding && this.throttle > 0.4)) && this.throttle > 0.3 && !this.airborne;
    if (freeRev) engRpm = Math.max(engRpm, this.redline * (0.62 + 0.3 * this.throttle));
    if (!this.manual && !this.reverse && this.shiftT <= 0) {
      if (engRpm > this.redline * 0.94 && this.gear < this.gears && this.throttle > 0.2 && !freeRev) this.shiftUp();
      else if (engRpm < this.redline * 0.42 && this.gear > 1 && !sliding) this.shiftDown();
    }
    if (this.shiftT > 0) this.shiftT -= dt;
    const clutchRpm = this.idle + this.throttle * (this.electric ? 0 : this.redline * 0.35);
    if (!this.electric && this.gear === 1 && engRpm < clutchRpm) engRpm = clutchRpm; // 클러치 슬립
    engRpm = Math.max(engRpm, this.idle);
    this.rpm += (Math.min(engRpm, this.redline * 1.01) - this.rpm) * Math.min(1, dt * 18);
    const x = this.rpm / this.redline;
    let driveF = 0;
    const thr = this.reverse ? 0 : this.throttle;
    if (freeRev && this.rpm > this.redline * 0.97) this.rpm = this.redline * 0.97;
    if (this.shiftT <= 0 && thr > 0 && this.rpm < this.redline * 1.0) {
      const P = this.power * this.powerCurve(x) * thr;
      const wEng = Math.max(this.rpm, this.idle || 1500) * Math.PI / 30;
      driveF = P / wEng * ratio / this.wheelR * 0.9;
    }
    if (this.reverse) driveF = -this.brake * this.mass * 4.5 * (this.vx > -12 ? 1 : 0);

    // ----- 하중 -----
    const v2 = this.vx * this.vx;
    const down = 0.5 * 1.2 * this.cl * v2;
    const Fz = this.airborne ? 0 : this.mass * G + down;
    const trans = this.mass * this.ax * this.cgH / this.L;
    const Fzf = Math.max(0, Fz * this.b / this.L - trans), Fzr = Math.max(0, Fz * this.a / this.L + trans);

    // ----- 구동/제동 분배 -----
    const fwdShare = this.drive === 'FWD' ? 1 : this.drive === 'RWD' ? 0 : 0.38;
    let Fxf = driveF * fwdShare, Fxr = driveF * (1 - fwdShare);
    const braking = !this.reverse && this.brake > 0;
    if (braking && Math.abs(this.vx) > 0.3) {
      const bf = this.brake * this.mass * G * 1.15 * this.brakeForce * mu;
      const bias = this.tune.brakeBias || 0.55;
      Fxf -= Math.sign(this.vx) * bf * bias; Fxr -= Math.sign(this.vx) * bf * (1 - bias);
    } else if (braking) { this.vx *= 0.9; }
    // 핸드브레이크: 뒷바퀴 잠금
    let rearLatK = 1;
    if (this.handbrake > 0 && Math.abs(this.vx) > 0.5) {
      Fxr = -Math.sign(this.vx) * mu * Fzr * 0.75 * this.handbrake; rearLatK = 0.4;
      if (this.drive !== 'FWD') Fxr += 0; 
    }
    // 트랙션 한계 / TCS
    const maxF = mu * Fzf * 1.05, maxR = mu * Fzr * 1.05;
    this.spin = 0;
    const tcs = this.assist.tcs && !this.driftMode && driveF > 0 && this.handbrake === 0;
    const tcsK = Math.max(0.35, 0.95 - Math.abs(this.slipRear) * 5); // 코너 중에는 구동력 제한
    if (Math.abs(Fxr) > maxR * (tcs ? tcsK : 1)) {
      this.spin = Math.max(this.spin, (Math.abs(Fxr) - maxR) / maxR);
      Fxr = Math.sign(Fxr) * maxR * (tcs ? tcsK : 1);
      if (tcs) this.spin = Math.min(this.spin, 0.2);
    }
    if (Math.abs(Fxf) > maxF * (tcs ? tcsK : 1)) { this.spin = Math.max(this.spin, (Math.abs(Fxf) - maxF) / maxF); Fxf = Math.sign(Fxf) * maxF * (tcs ? tcsK : 1); if (tcs) this.spin = Math.min(this.spin, 0.2); }
    this.wasSpinning = this.spin > 0.25 && driveF > 0;
    if (braking && this.assist.abs) this.spin = 0;

    // ----- 횡력 -----
    let Fyf = 0, Fyr = 0;
    const absVx = Math.max(Math.abs(this.vx), 0.5);
    if (!this.airborne) {
      const sgn = this.vx >= 0 ? 1 : -1;
      const af = Math.atan2(this.vy + this.a * this.r, absVx) - this.steerAngle * sgn;
      const ar = Math.atan2(this.vy - this.b * this.r, absVx);
      this.slipFront = af; this.slipRear = ar;
      const capF = Math.sqrt(Math.max(0, (mu * Fzf) ** 2 - Fxf * Fxf));
      let capR = Math.sqrt(Math.max(0, (mu * Fzr) ** 2 - Fxr * Fxr)) * rearLatK;
      if (this.driftMode) capR *= 0.86;
      Fyf = -tire(af) * capF * (0.95 + this.handling * 0.05);
      Fyr = -tire(ar) * capR * (0.95 + this.handling * 0.05);
      // 저속에서는 기구학적 회전으로 안정화
      if (speed < 4) {
        const kin = this.vx * Math.tan(this.steerAngle) / this.L;
        const k = 1 - speed / 4;
        this.r += (kin - this.r) * Math.min(1, dt * 12 * k);
        this.vy *= 1 - Math.min(1, dt * 10 * k);
      }
    }

    // ----- 저항 -----
    const drag = 0.5 * 1.2 * this.cda * this.speed * (1 - this.draft);
    const roll = this.surface === 0 ? 12 : 40;
    const dragX = -drag * this.vx - roll * this.vx * (this.airborne ? 0 : 1);
    const dragY = -drag * this.vy;
    // 엔진 브레이크
    const engBrake = (!this.airborne && thr < 0.05 && !this.electric) ? -Math.sign(this.vx) * Math.min(Math.abs(this.vx) * 60, this.mass * 0.9) * (this.gear <= 2 ? 1.3 : 0.8) : 0;
    const regen = (this.electric && thr < 0.05 && !this.airborne) ? -Math.sign(this.vx) * Math.min(Math.abs(this.vx) * 80, this.mass * 1.3) : 0;

    // 경사(중력) - 로컬 전진방향 성분
    const n = this.groundN || (this.groundN = new THREE.Vector3(0, 1, 0));
    const slopeF = this.airborne ? 0 : -(n.x * fwdX + n.z * fwdZ) * -this.mass * G;
    const sinYaw = Math.sin(this.yaw), cosYaw = Math.cos(this.yaw);
    const slopeLat = this.airborne ? 0 : (n.x * cosYaw - n.z * sinYaw) * this.mass * G;

    const cosd = Math.cos(this.steerAngle), sind = Math.sin(this.steerAngle);
    const Fx = Fxf * cosd - Fyf * sind + Fxr + dragX + engBrake + regen + slopeF;
    const Fy = Fxf * sind + Fyf * cosd + Fyr + dragY + slopeLat;
    const torque = this.a * (Fyf * cosd + Fxf * sind) - this.b * Fyr;

    const ax = Fx / this.mass, ay = Fy / this.mass;
    this.ax += (ax - this.ax) * Math.min(1, dt * 6);
    this.vx += (ax + this.vy * this.r) * dt;
    this.vy += (ay - this.vx * this.r) * dt;
    if (!this.airborne) {
      this.r += torque / this.I * dt;
      // 안정성 보조: 과도한 요레이트 감쇠
      if (this.assist.stm && !this.driftMode && this.handbrake === 0) this.r *= 1 - Math.min(0.5, dt * 1.6);
      // 드리프트 각 제한 보조 (스핀 방지): 일정 각도를 넘으면 차체를 진행방향으로 되돌림
      const beta = speed > 6 ? Math.atan2(this.vy, Math.abs(this.vx) + 0.01) : 0;
      const lim = this.assist.stm && !this.driftMode ? 0.42 : 0.9;
      if (Math.abs(beta) > lim) this.r += Math.sign(beta) * (Math.abs(beta) - lim) * dt * 9;
      this.r *= 1 - Math.min(0.5, dt * 0.6);
    } else this.r *= 1 - dt * 0.3;
    if (Math.abs(this.vx) < 0.05 && thr === 0 && !this.reverse) this.vx = 0;
    // 후진 최대속도
    if (this.vx < -14) this.vx = -14;

    // ----- 위치 적분 -----
    this.yaw += this.r * dt;
    const vwx = fwdX * this.vx + Math.cos(this.yaw) * this.vy;
    const vwz = fwdZ * this.vx - Math.sin(this.yaw) * this.vy;
    this.pos.x += vwx * dt; this.pos.z += vwz * dt;

    // ----- 수직 -----
    const newGround = w.heightAt(this.pos.x, this.pos.z);
    if (this.airborne) {
      this.velY -= G * dt; this.pos.y += this.velY * dt; this.airTime += dt;
      if (this.pos.y <= newGround) { this.pos.y = newGround; this.airborne = false; this.landed = Math.min(1, -this.velY / 8); this.velY = 0; }
    } else {
      const gv = (newGround - ground) / dt; // 지면을 따라가는 수직속도
      const ballistic = this.pos.y + this.velY * dt - 0.5 * G * dt * dt;
      if (ballistic > newGround + 0.04 && speed > 12) { // 지면이 중력보다 빨리 떨어짐 → 점프
        this.airborne = true; this.airTime = 0; this.velY -= G * dt; this.pos.y = ballistic;
      } else { this.velY = gv; this.pos.y = newGround; }
    }

    // ----- 경계/충돌 -----
    const lim = 2960;
    if (Math.abs(this.pos.x) > lim || Math.abs(this.pos.z) > lim) {
      this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x)); this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));
      this.vx *= -0.3; this.vy *= 0.3; this.collision = Math.max(this.collision, 0.6);
    }
    const out = this._co || (this._co = {});
    const rad = this.halfW * 1.05;
    // 앞/뒤 두 개의 원으로 충돌 판정
    for (const off of [this.L * 0.45, -this.L * 0.45]) {
      const cx = this.pos.x + fwdX * off, cz = this.pos.z + fwdZ * off;
      if (w.collide(cx, cz, rad, out)) {
        this.pos.x += out.x - cx; this.pos.z += out.z - cz;
        const vn = vwx * out.nx + vwz * out.nz;
        if (vn < 0) {
          const nwx = vwx - 1.35 * vn * out.nx, nwz = vwz - 1.35 * vn * out.nz;
          this.vx = (nwx * fwdX + nwz * fwdZ) * 0.7;
          this.vy = (nwx * Math.cos(this.yaw) - nwz * Math.sin(this.yaw)) * 0.7;
          this.r += (off > 0 ? -1 : 1) * vn * 0.02;
          this.collision = Math.max(this.collision, Math.min(1, -vn / 20));
        }
      }
    }
    this.collision *= 1 - Math.min(1, dt * 4);

    // ----- 물 -----
    if (this.pos.y < -0.6) { this.inWater += dt; this.vx *= 1 - dt * 2; this.vy *= 1 - dt * 2; } else this.inWater = 0;

    // ----- 자세 (피치/롤) -----
    const fl = this.L * 0.5, hwid = this.halfW * 0.9;
    const cosY = Math.cos(this.yaw), sinY = Math.sin(this.yaw);
    const hF = w.heightAt(this.pos.x + fwdX * fl, this.pos.z + fwdZ * fl), hB = w.heightAt(this.pos.x - fwdX * fl, this.pos.z - fwdZ * fl);
    const hL = w.heightAt(this.pos.x + cosY * hwid, this.pos.z - sinY * hwid), hR = w.heightAt(this.pos.x - cosY * hwid, this.pos.z + sinY * hwid);
    if (!this.airborne) {
      this.pitch += (Math.atan2(hF - hB, fl * 2) - this.pitch) * Math.min(1, dt * 10);
      this.roll += (Math.atan2(hL - hR, hwid * 2) - this.roll) * Math.min(1, dt * 10);
      this.groundN.set(0, 1, 0); w.normalAt(this.pos.x, this.pos.z, this.groundN);
    }
    // 차체 기울어짐 (가감속/코너링)
    const stiff = 1 / (1 + (this.up.suspension || 0) * 0.35);
    this.bodyPitch += ((-this.ax * 0.006) * stiff - this.bodyPitch) * Math.min(1, dt * 8);
    const latAcc = this.vx * this.r;
    this.bodyRoll += ((latAcc * 0.0075) * stiff - this.bodyRoll) * Math.min(1, dt * 8);
    this.wheelRot += this.vx / this.wheelR * dt * (this.handbrake > 0 ? 0 : 1);
    this.lastVw = [vwx, vwz];
    if (this.wearOn && !this.airborne) {
      const slipW = Math.abs(this.slipRear) + Math.abs(this.slipFront) * 0.7 + this.spin * 0.5 + (this.handbrake ? 0.3 : 0);
      this.wear = Math.min(1, this.wear + dt * speed * (0.0000045 + slipW * 0.00004) * (this.surface === 0 ? 1 : 1.6));
    }
  }

  applyTo(model, rideOffset = 0) {
    const g = model.group;
    g.position.copy(this.pos); g.position.y += rideOffset;
    g.rotation.set(0, 0, 0);
    g.rotation.order = 'YXZ';
    g.rotation.y = this.yaw;
    g.rotation.x = -this.pitch + this.bodyPitch;
    g.rotation.z = this.roll + this.bodyRoll;
    for (const wh of model.wheels) {
      wh.spin.rotation.x = this.wheelRot;
      if (wh.front) wh.pivot.rotation.y = this.steerAngle;
    }
    if (model.steer) model.steer.rotation.z = this.steerAngle * 6;
  }
}

// 차량 간 충돌 (각 차를 앞/뒤 원 2개로 근사)
export function collideVehicles(list, onHit) {
  const circles = v => {
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), o = v.L * 0.42;
    return [[v.pos.x + fx * o, v.pos.z + fz * o], [v.pos.x - fx * o, v.pos.z - fz * o]];
  };
  const worldVel = v => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw); return [Math.sin(v.yaw) * v.vx + c * v.vy, Math.cos(v.yaw) * v.vx - s * v.vy]; };
  const setVel = (v, wx, wz) => { const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), lx = Math.cos(v.yaw), lz = -Math.sin(v.yaw); v.vx = wx * fx + wz * fz; v.vy = wx * lx + wz * lz; };
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (Math.abs(a.pos.x - b.pos.x) > 8 || Math.abs(a.pos.z - b.pos.z) > 8 || Math.abs(a.pos.y - b.pos.y) > 3) continue;
    const ca = circles(a), cb = circles(b), ra = a.halfW * 0.95, rb = b.halfW * 0.95;
    for (const [ax, az] of ca) for (const [bx, bz] of cb) {
      const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), m = ra + rb;
      if (d >= m || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, pen = (m - d);
      const wa = b.mass / (a.mass + b.mass), wb = a.mass / (a.mass + b.mass);
      a.pos.x -= nx * pen * wa; a.pos.z -= nz * pen * wa; b.pos.x += nx * pen * wb; b.pos.z += nz * pen * wb;
      const [avx, avz] = worldVel(a), [bvx, bvz] = worldVel(b);
      const rel = (bvx - avx) * nx + (bvz - avz) * nz;
      if (rel < 0) {
        const jimp = -(1 + 0.3) * rel / (1 / a.mass + 1 / b.mass);
        setVel(a, avx - jimp / a.mass * nx, avz - jimp / a.mass * nz);
        setVel(b, bvx + jimp / b.mass * nx, bvz + jimp / b.mass * nz);
        // 측면 접촉 시 회전
        a.r += (Math.random() - 0.5) * Math.min(1.2, -rel * 0.05); b.r += (Math.random() - 0.5) * Math.min(1.2, -rel * 0.05);
        const k = Math.min(1, -rel / 15);
        a.collision = Math.max(a.collision, k); b.collision = Math.max(b.collision, k);
        if (onHit) onHit(a, b, k);
      }
    }
  }
}
