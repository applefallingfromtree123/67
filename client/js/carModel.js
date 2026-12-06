// 절차적 차량 모델 (바디 타입별 로프트 형상 + 실내 + 도색 텍스처)
import * as THREE from 'three';

// [t(0=후방~1=전방), y하단, y상단, 폭비율]  (y는 전고 대비 비율)
const BODY = {
  sedan:  [[0, .2, .55, .9], [.04, .16, .6, .98], [.22, .15, .62, 1], [.5, .14, .6, 1], [.75, .15, .57, 1], [.94, .17, .51, .98], [1, .2, .46, .9]],
  coupe:  [[0, .21, .57, .9], [.04, .16, .62, .98], [.25, .15, .64, 1], [.5, .14, .6, 1], [.78, .15, .55, 1], [.95, .17, .48, .97], [1, .2, .43, .9]],
  sports: [[0, .22, .6, .92], [.05, .17, .66, .99], [.25, .15, .68, 1], [.45, .14, .62, 1], [.75, .15, .57, 1], [.95, .16, .5, .97], [1, .19, .44, .9]],
  super:  [[0, .22, .64, .94], [.05, .17, .72, 1], [.3, .15, .76, 1], [.45, .14, .7, .98], [.7, .14, .61, 1], [.94, .15, .5, .97], [1, .17, .42, .9]],
  hyper:  [[0, .22, .68, .95], [.05, .16, .76, 1], [.3, .14, .8, 1], [.45, .13, .72, .98], [.7, .13, .6, 1], [.94, .14, .48, .97], [1, .16, .4, .9]],
  hatch:  [[0, .2, .6, .92], [.03, .16, .62, .98], [.25, .15, .62, 1], [.5, .14, .6, 1], [.78, .15, .56, 1], [.95, .17, .5, .97], [1, .2, .45, .9]],
  wagon:  [[0, .2, .58, .92], [.03, .16, .6, .98], [.25, .15, .6, 1], [.5, .14, .59, 1], [.78, .15, .56, 1], [.95, .17, .51, .97], [1, .2, .46, .9]],
  suv:    [[0, .22, .6, .94], [.03, .19, .62, .99], [.25, .18, .62, 1], [.5, .18, .62, 1], [.8, .19, .6, 1], [.96, .21, .57, .98], [1, .24, .52, .93]],
  offroad:[[0, .25, .58, .95], [.03, .22, .6, 1], [.5, .21, .6, 1], [.85, .22, .6, 1], [.97, .24, .58, 1], [1, .28, .52, .95]],
  truck:  [[0, .26, .5, .98], [.03, .23, .52, 1], [.5, .22, .52, 1], [.56, .22, .58, 1], [.85, .22, .58, 1], [.97, .25, .54, .98], [1, .29, .48, .92]],
  muscle: [[0, .22, .58, .94], [.03, .17, .62, .99], [.25, .16, .62, 1], [.5, .15, .6, 1], [.8, .16, .58, 1], [.96, .18, .56, .98], [1, .21, .52, .93]],
  classic:[[0, .25, .52, .82], [.06, .2, .6, .95], [.22, .17, .62, 1], [.5, .16, .58, .98], [.78, .17, .58, 1], [.93, .2, .5, .94], [1, .26, .4, .8]],
  rally:  [[0, .21, .6, .92], [.03, .17, .62, .98], [.25, .16, .63, 1], [.5, .16, .6, 1], [.78, .17, .57, 1], [.95, .18, .5, .97], [1, .21, .45, .9]],
  track:  [[0, .24, .62, .85], [.08, .17, .7, .95], [.3, .14, .7, .9], [.5, .13, .62, .82], [.75, .13, .5, .9], [.93, .14, .36, .95], [1, .16, .26, .9]],
};
// 캐빈(유리 하우스): [t, y상단(null=바디 상단), 폭비율]
const CABIN = {
  sedan:  [[.16, null, .9], [.3, .97, .8], [.55, 1, .8], [.73, null, .92]],
  coupe:  [[.14, null, .9], [.36, .97, .78], [.55, 1, .78], [.73, null, .92]],
  sports: [[.12, null, .88], [.3, .97, .76], [.46, 1, .76], [.62, null, .9]],
  super:  [[.28, null, .86], [.38, .96, .72], [.53, 1, .72], [.71, null, .88]],
  hyper:  [[.3, null, .84], [.39, .95, .7], [.53, 1, .7], [.7, null, .86]],
  hatch:  [[.03, null, .88], [.08, .95, .8], [.55, 1, .8], [.74, null, .92]],
  wagon:  [[.03, null, .88], [.07, .98, .82], [.58, 1, .82], [.75, null, .92]],
  suv:    [[.03, null, .9], [.07, .98, .85], [.6, 1, .85], [.76, null, .94]],
  offroad:[[.04, null, .94], [.05, 1, .9], [.62, 1, .9], [.66, null, .96]],
  truck:  [[.55, null, .95], [.56, 1, .9], [.72, 1, .9], [.8, null, .95]],
  muscle: [[.18, null, .9], [.32, .96, .78], [.55, 1, .78], [.7, null, .92]],
  classic:[[.2, null, .86], [.3, 1, .76], [.52, 1, .76], [.66, null, .88]],
  rally:  [[.04, null, .88], [.1, .95, .8], [.55, 1, .8], [.73, null, .92]],
  track:  [[.38, null, .7], [.45, .86, .6], [.5, .86, .55], [.56, null, .7]],
};
const BOXY = { suv: 5, offroad: 7, truck: 6, classic: 2.6, muscle: 4 };
const WHEEL_R = { truck: 0.43, offroad: 0.42, suv: 0.38, hyper: 0.36, super: 0.35, classic: 0.3 };

function interp(keys, t, idx) {
  if (t <= keys[0][0]) return keys[0][idx];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t <= b[0]) { const u = (t - a[0]) / (b[0] - a[0]); const s = (1 - Math.cos(u * Math.PI)) / 2; return a[idx] + (b[idx] - a[idx]) * s; }
  }
  return keys[keys.length - 1][idx];
}

// 로프트 지오메트리 (단면: 수퍼엘립스)
function loft(slices, ringN, sectionFn, groupFn) {
  const pos = [], uv = [], idx = [];
  slices.forEach((s, i) => {
    for (let j = 0; j <= ringN; j++) {
      const a = (j / ringN) * Math.PI * 2;
      const [x, y] = sectionFn(s, a);
      pos.push(x, y, s.z); uv.push(s.t, j / ringN);
    }
  });
  const groups = [[], [], [], []];
  for (let i = 0; i < slices.length - 1; i++) for (let j = 0; j < ringN; j++) {
    const a = i * (ringN + 1) + j, b = a + 1, c = a + ringN + 1, d = c + 1;
    const g = groupFn ? groupFn((j + 0.5) / ringN * Math.PI * 2, slices[i], slices[i + 1]) : 0;
    groups[g].push(a, c, b, b, c, d);
  }
  // 끝 캡
  for (const [si, flip] of [[0, true], [slices.length - 1, false]]) {
    const s = slices[si]; const center = pos.length / 3;
    let cy = 0; for (let j = 0; j < ringN; j++) cy += pos[(si * (ringN + 1) + j) * 3 + 1]; cy /= ringN;
    pos.push(0, cy, s.z); uv.push(s.t, 0.75);
    for (let j = 0; j < ringN; j++) {
      const a = si * (ringN + 1) + j, b = a + 1;
      groups[3].push(...(flip ? [center, a, b] : [center, b, a]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([].concat(...groups));
  let off = 0; groups.forEach((gr, k) => { g.addGroup(off, gr.length, k); off += gr.length; });
  g.computeVertexNormals();
  return g;
}

function superPt(w, cy, hh, a, n, topNarrow = 0) {
  const c = Math.cos(a), s = Math.sin(a), e = 2 / n;
  let x = w * Math.sign(c) * Math.pow(Math.abs(c), e);
  const y = cy + hh * Math.sign(s) * Math.pow(Math.abs(s), e);
  x *= 1 - topNarrow * Math.max(0, s);
  return [x, y];
}

// 도색 텍스처
export function makePaintTexture(paint) {
  // UV v 레이아웃 (단면 각도 a = 2πv):
  //  0 = 왼쪽 숄더라인, 0~0.5 = 상판(0.25 = 중앙), 0.5 = 오른쪽 숄더
  //  0.5~0.7 = 오른쪽 측면 벽, 0.7~0.8 = 바닥, 0.8~1.0 = 왼쪽 측면 벽
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  const V = v => v * 512;
  g.fillStyle = paint.body; g.fillRect(0, 0, 1024, 512);
  // 측면 음영 (아래로 갈수록 살짝 어둡게 → 볼륨감)
  for (const [a, b] of [[0.5, 0.7], [1.0, 0.8]]) {
    const gr = g.createLinearGradient(0, V(a), 0, V(b)); gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = gr; g.fillRect(0, Math.min(V(a), V(b)), 1024, Math.abs(V(b) - V(a)));
  }
  // 하부 / 사이드 스커트 (무광 블랙)
  g.fillStyle = '#0c0d0f'; g.fillRect(0, V(0.655), 1024, V(0.19));
  g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, V(0.655), 1024, 2); g.fillRect(0, V(0.845) - 2, 1024, 2);
  if (paint._doors) {
    // 도어 패널 라인 + 손잡이
    const [d0, d1, d2] = paint._doors;
    const runs = [[0, 0.07], [0.8, 1], [0.43, 0.7]];
    for (const u of [d0, d1, d2]) if (u) for (const [va, vb] of runs) {
      g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(u * 1024 - 1, V(va), 2, V(vb - va));
      g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(u * 1024 + 1, V(va), 1, V(vb - va));
    }
    // 캐릭터 라인
    for (const v of [0.955, 0.545]) { g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(0, V(v), 1024, 2); g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(0, V(v) + 2, 1024, 2); }
    // 손잡이
    for (const u of [d1, d2]) if (u) for (const v of [0.975, 0.525]) {
      g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillRect(u * 1024 + 8, V(v) - 3, 20, 6);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(u * 1024 + 8, V(v) - 3, 20, 1);
    }
  }
  // 후드/트렁크 패널 라인 (u: 0=후방, 1=전방)
  if (paint._hood) for (const u of paint._hood) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(u * 1024 - 1, V(0.06), 2, V(0.38)); }
  const sc = paint.stripeColor || '#ffffff';
  g.fillStyle = sc;
  const band = (v0, v1) => g.fillRect(0, V(v0), 1024, V(v1 - v0));
  if (paint.stripe === 'center') band(0.225, 0.275);
  if (paint.stripe === 'twin') { band(0.2, 0.225); band(0.275, 0.3); }
  if (paint.stripe === 'side') { band(0.9, 0.915); band(0.585, 0.6); }
  if (paint.stripe === 'livery') {
    for (const [va, vb] of [[0.99, 0.83], [0.51, 0.67]]) {
      g.beginPath();
      g.moveTo(1024 * 0.12, V(va)); g.lineTo(1024 * 0.5, V(va));
      g.lineTo(1024 * 0.82, V(vb)); g.lineTo(1024 * 0.44, V(vb));
      g.closePath(); g.fill();
    }
    band(0.24, 0.26);
  }
  if (paint.number > 0) {
    for (const [v, mirror] of [[0.9, true], [0.6, false]]) {
      g.save(); g.translate(1024 * 0.5, V(v));
      g.scale(mirror ? -1 : 1, mirror ? -1 : 1);
      g.scale(1, 0.8);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(paint.number), 0, 2); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false;
  // 클리어코트 맵: 무광 하부에는 광택 없음
  const cc = document.createElement('canvas'); cc.width = 64; cc.height = 128;
  const q = cc.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 64, 128);
  q.fillStyle = '#000'; q.fillRect(0, 0.655 * 128, 64, 0.19 * 128);
  const ct = new THREE.CanvasTexture(cc); ct.flipY = false; t.userData.cc = ct;
  return t;
}

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const shared = {};
function sharedMats() {
  if (shared.glass) return shared;
  shared.glass = new THREE.MeshPhysicalMaterial({ color: 0x05080b, roughness: 0.02, metalness: 0.35, transparent: true, opacity: 0.88, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 1.8 });
  shared.trim = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.6, metalness: 0.2 });
  shared.tire = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92 });
  shared.chrome = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.15, metalness: 1 });
  shared.interior = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.8 });
  shared.leather = new THREE.MeshStandardMaterial({ color: 0x2a1e18, roughness: 0.6 });
  // 메탈릭 플레이크 노멀맵
  shared.flake = canvasTex(256, 256, (g, w, h) => {
    const im = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { im.data[i * 4] = 128 + (Math.random() - 0.5) * 90; im.data[i * 4 + 1] = 128 + (Math.random() - 0.5) * 90; im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
  }, false);
  shared.flake.wrapS = shared.flake.wrapT = THREE.RepeatWrapping; shared.flake.repeat.set(10, 6);
  // 타이어 트레드
  const tread = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#202020';
    for (const y of [0.3, 0.5, 0.7]) g.fillRect(0, y * h - 2, w, 4);
    for (let x = 0; x < w; x += 8) { g.fillRect(x, 0, 3, h * 0.22); g.fillRect(x + 4, h * 0.78, 3, h * 0.22); }
  }, false);
  tread.wrapS = tread.wrapT = THREE.RepeatWrapping; tread.repeat.set(6, 1);
  shared.tread = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9, bumpMap: tread, bumpScale: 1.5 });
  shared.sidewall = new THREE.MeshStandardMaterial({ color: 0x191919, roughness: 0.75, map: canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b8b8b8'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center';
    g.save(); g.translate(w / 2, h / 2);
    for (let k = 0; k < 2; k++) { g.save(); g.rotate(k * Math.PI); g.fillText('RW · RACING', 0, -h * 0.4); g.restore(); }
    g.restore();
  }) });
  // 허니컴 그릴
  const hex = canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#050505'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3a3c40'; g.lineWidth = 2;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 9; x++) {
      const cx = x * 16 + (y % 2) * 8, cy = y * 16; g.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; g.lineTo(cx + Math.cos(a) * 8, cy + Math.sin(a) * 8); }
      g.closePath(); g.stroke();
    }
  });
  hex.wrapS = hex.wrapT = THREE.RepeatWrapping; hex.repeat.set(4, 1);
  shared.grille = new THREE.MeshStandardMaterial({ map: hex, roughness: 0.5, metalness: 0.4 });
  shared.lens = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.18, clearcoat: 1, envMapIntensity: 2 });
  shared.lensRed = new THREE.MeshPhysicalMaterial({ color: 0xff2020, roughness: 0.05, transparent: true, opacity: 0.35, clearcoat: 1 });
  shared.headliner = new THREE.MeshStandardMaterial({ color: 0x1a1b1e, roughness: 0.9, side: THREE.DoubleSide });
  shared.liner = new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 0.95, side: THREE.BackSide });
  shared.trimGloss = new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.15, metalness: 0.2, clearcoat: 1 });
  shared.rubber = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.88 });
  shared.barrel = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.5, metalness: 0.7 });
  shared.disc = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.35, metalness: 0.9 });
  shared.housing = new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 0.2, metalness: 0.6 });
  shared.plate = new THREE.MeshStandardMaterial({ roughness: 0.4, map: canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#222'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#1340a0'; g.fillRect(6, 6, 30, h - 12); g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText('RW', 21, h / 2 + 5);
    g.fillStyle = '#111'; g.font = 'bold 38px sans-serif'; g.fillText('RW 2026', w / 2 + 16, h / 2 + 13);
  }) });
  // 접지 그림자 (AO)
  shared.shadow = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.85, map: canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }), polygonOffset: true, polygonOffsetFactor: -4 });
  shared.gauge = new THREE.MeshBasicMaterial({ color: 0x1d6f99 });
  return shared;
}

export function createCarModel(car, paint, opts = {}) {
  const M = sharedMats();
  const L = car.len, W = car.wid, H = car.hei, hw = W / 2;
  const body = car.body in BODY ? car.body : 'coupe';
  const n = BOXY[body] || 3.2;
  const group = new THREE.Group(); group.userData.len = L;
  // 휠/액슬 (차체 휠아치 계산에 먼저 필요)
  const wr = WHEEL_R[body] || 0.33;
  const wheelbase = L * (body === 'truck' ? 0.62 : 0.6);
  const axleF = wheelbase * 0.52, axleR = -wheelbase * 0.48;
  const archR = wr * 1.07 + 0.015;
  const archTop = wr + archR;
  const archU = [0.5 + axleF / L, 0.5 + axleR / L], archRu = archR / L;
  const ck0 = CABIN[body], ct0 = ck0[0][0], ct1 = ck0[ck0.length - 1][0];
  const fourDoor = ['sedan', 'wagon', 'suv'].includes(body) || (body === 'hatch' && car.seed % 2);
  const dFront = Math.min(ct1 - 0.01, archU[0] - archRu - 0.02);
  const doors = body === 'truck' ? [ct1, (ct1 + ct0) / 2, 0] : fourDoor
    ? [dFront, ct1 - (ct1 - ct0) * 0.42, Math.max(archU[1] + archRu + 0.02, ct1 - (ct1 - ct0) * 0.8)]
    : [dFront, Math.max(archU[1] + archRu + 0.04, ct1 - (ct1 - ct0) * 0.55), 0];
  const hood = [Math.min(0.97, ct1 + 0.035), body === 'hatch' || body === 'suv' || body === 'wagon' || body === 'offroad' ? 0 : Math.max(0.04, ct0 - 0.03)].filter(Boolean);
  const withArch = p => ({ ...p, _doors: doors, _hood: hood });
  const paintTex = makePaintTexture(withArch(paint));
  const paintMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: paintTex, metalness: paint.metallic, roughness: paint.rough,
    clearcoat: 1, clearcoatRoughness: 0.03, clearcoatMap: paintTex.userData.cc, side: THREE.DoubleSide, envMapIntensity: 1.3,
    normalMap: M.flake, normalScale: new THREE.Vector2(0.1 * paint.metallic, 0.1 * paint.metallic) });
  // 단색 차체색 (미러 등 소품)
  const solidPaint = new THREE.MeshPhysicalMaterial({ color: paint.body, metalness: paint.metallic, roughness: paint.rough, clearcoat: 1, clearcoatRoughness: 0.04 });

  // 바디: 숄더라인 기준 상판(크라운) + 하부 측면 벽(박시) + 실제 휠아치 컷
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const slices = [];
  const SL = 120;
  for (let i = 0; i <= SL; i++) {
    const t = i / SL, z = (t - 0.5) * L;
    const y0b = interp(BODY[body], t, 1) * H, yc = interp(BODY[body], t, 2) * H;
    let w = interp(BODY[body], t, 3) * hw;
    let y0 = y0b, near = 0;
    for (const az of [axleF, axleR]) {
      const dz = z - az;
      if (Math.abs(dz) < archR) y0 = Math.max(y0, wr + Math.sqrt(archR * archR - dz * dz) * 0.98);
      near = Math.max(near, 1 - sm(archR * 0.8, archR * 2.0, Math.abs(dz)));
    }
    const ySdef = y0b + (yc - y0b) * (body === 'suv' || body === 'offroad' || body === 'truck' ? 0.62 : 0.55);
    const yS = Math.min(Math.max(yc, archTop + 0.06), Math.max(ySdef, (archTop + 0.05) * near + ySdef * (1 - near)));
    y0 = Math.min(y0, yS - 0.04);
    const ycE = Math.max(yc, (yS - 0.04) * near + yc * (1 - near)); // 휠 근처 후드가 펜더보다 너무 낮지 않게
    const yF = Math.max(ycE, yS + 0.02 * near);
    w *= 1 + 0.03 * near;
    slices.push({ t, z, y0, yS, yc: ycE, yF, w });
  }
  const nLow = BOXY[body] ? 9 : 7, nTop = body === 'classic' ? 2.6 : BOXY[body] ? 4.2 : 3.4;
  const bodyGeo = loft(slices, 56, (s, a) => {
    const c = Math.cos(a), sn = Math.sin(a);
    if (sn >= 0) {
      const xn = Math.pow(Math.abs(c), 2 / nTop), yn = Math.pow(sn, 2 / nTop);
      const T = s.yc + (s.yF - s.yc) * sm(0.2, 0.95, xn);
      return [Math.sign(c) * s.w * xn * (1 - 0.05 * yn), s.yS + (T - s.yS) * yn];
    }
    const xn = Math.pow(Math.abs(c), 2 / nLow), yn = Math.pow(-sn, 2 / nLow);
    return [Math.sign(c) * s.w * xn * (1 - 0.06 * yn * yn), s.yS - (s.yS - s.y0) * yn];
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, [paintMat, paintMat, paintMat, solidPaint]);
  bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
  group.add(bodyMesh);
  // 휠하우스 안쪽 (검은 라이너) - 아치 안이 비어 보이지 않게
  for (const az of [axleF, axleR]) {
    const liner = new THREE.Mesh(new THREE.CylinderGeometry(archR * 0.99, archR * 0.99, W * 0.9, 24, 1, true, 0, Math.PI), M.liner);
    liner.rotation.z = Math.PI / 2; liner.position.set(0, wr, az); group.add(liner);
  }

  // 캐빈 (그린하우스): 0=지붕(차체색) 1=유리 2=블랙 트림(필러·창틀)
  const ck = CABIN[body];
  const t0 = ck[0][0], t1 = ck[ck.length - 1][0];
  const cs = [];
  const bodyTop = t => interp(BODY[body], t, 2) * H;
  for (let i = 0; i <= 40; i++) {
    const t = t0 + (t1 - t0) * i / 40;
    const keys = ck.map(k => [k[0], k[1] == null ? bodyTop(k[0]) / H : k[1], k[2]]);
    const top = Math.max(bodyTop(t) + 0.01, interp(keys, t, 1) * H);
    const base = bodyTop(t) - 0.05;
    cs.push({ t, z: (t - 0.5) * L, y0: base, y1: top, w: interp(keys, t, 2) * hw });
  }
  const cabTop = Math.max(...cs.map(c => c.y1));
  const bPill = fourDoor ? doors[1] : body === 'truck' ? -1 : -1;
  const cabGeo = loft(cs, 36, (s, a) => {
    const sn = Math.sin(a), c = Math.cos(a);
    if (sn < 0) return [Math.sign(c) * s.w * Math.pow(Math.abs(c), 0.3), s.y0];
    const xn = Math.pow(Math.abs(c), 2 / 4.5), yn = Math.pow(sn, 2 / 4.5);
    return [Math.sign(c) * s.w * xn * (1 - 0.2 * yn), s.y0 + (s.y1 - s.y0) * yn];
  }, (a, s0, s1) => {
    const sn = Math.sin(a);
    const yn = sn > 0 ? Math.pow(sn, 2 / 4.5) : 0;
    const slope = Math.abs(s1.y1 - s0.y1) / Math.max(1e-4, Math.abs(s1.z - s0.z));
    const high = Math.min(s0.y1, s1.y1) >= cabTop - 0.16;
    const tm = (s0.t + s1.t) / 2;
    if (sn < 0.07) return 2; // 벨트라인 창틀
    if (yn > 0.93) return slope < 0.32 && high ? 0 : 1; // 지붕 / 앞뒤 유리
    if (yn > 0.86 || (slope >= 0.32 && yn > 0.8)) return 0; // 루프 가장자리, A·C 필러
    if (Math.abs(tm - bPill) < 0.012 || tm < t0 + (t1 - t0) * 0.03 || tm > t1 - (t1 - t0) * 0.02) return 2; // B필러, 앞뒤 끝
    return 1;
  });
  const glassMat = M.glass.clone();
  const cabin = new THREE.Mesh(cabGeo, [paintMat, glassMat, M.trimGloss, glassMat]);
  cabin.castShadow = true;
  if (body === 'track') { cabin.material = [glassMat, glassMat, M.trimGloss, glassMat]; }
  group.add(cabin);

  // 그릴 / 라이트 (앞뒤 끝면 위에 부착)
  const frontZ = L / 2, rearZ = -L / 2;
  const F = slices[SL], R0 = slices[0];
  const yFront = F.y0, yFrontTop = F.yc;
  const modern = car.year >= 2015, retro = car.year < 1985;
  const sporty = ['sports', 'super', 'hyper', 'track', 'rally'].includes(body);
  const big = ['suv', 'offroad', 'truck', 'muscle'].includes(body);
  const fh = F.yS - F.y0; // 앞면 높이
  // 메인 그릴
  const gw = F.w * (big ? 1.15 : sporty ? 0.7 : 0.9), gh = fh * (big ? 0.6 : sporty ? 0.32 : 0.48);
  const gy = F.y0 + fh * (sporty ? 0.3 : 0.48);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, 0.03), M.grille); grille.position.set(0, gy, frontZ + 0.012); group.add(grille);
  const gFrame = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.04, gh + 0.04, 0.02), modern && !sporty ? M.chrome : M.trimGloss); gFrame.position.set(0, gy, frontZ + 0.004); group.add(gFrame);
  // 하단 인테이크 (스포츠카는 좌우 대형)
  if (sporty) for (const s of [-1, 1]) {
    const ai = new THREE.Mesh(new THREE.BoxGeometry(F.w * 0.42, fh * 0.42, 0.03), M.grille);
    ai.position.set(s * F.w * 0.58, F.y0 + fh * 0.32, frontZ + 0.008); group.add(ai);
  } else { const ai = new THREE.Mesh(new THREE.BoxGeometry(F.w * 1.2, fh * 0.14, 0.03), M.grille); ai.position.set(0, F.y0 + fh * 0.12, frontZ + 0.008); group.add(ai); }
  // 프런트 스플리터
  if (sporty || body === 'muscle' || modern) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(F.w * 1.9, 0.025, 0.14), M.trimGloss);
    sp.position.set(0, F.y0 - 0.005, frontZ - 0.02); group.add(sp);
  }
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0.6, roughness: 0.1 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1010, emissiveIntensity: 0.6, roughness: 0.3 });
  const hlW = F.w * (sporty ? 0.62 : 0.55), hlH = Math.min(0.12, fh * 0.28), hy = F.yS - hlH * 0.5 - 0.02;
  const ty = R0.yS - 0.05, tlW = R0.w * 0.55, tlH = Math.min(0.11, (R0.yS - R0.y0) * 0.22);
  for (const s of [-1, 1]) {
    // 헤드램프: 블랙 하우징 + 유리 커버 + LED DRL + 프로젝터 (모서리를 감싸도록 살짝 회전)
    const hx = s * (F.w - hlW * 0.55);
    const hl = new THREE.Group(); hl.position.set(hx, hy, frontZ + 0.005); hl.rotation.y = s * 0.28; group.add(hl);
    const house = new THREE.Mesh(new THREE.BoxGeometry(hlW, hlH, 0.04), M.housing); hl.add(house);
    if (retro) {
      for (const k of [-1, 1]) { const lamp = new THREE.Mesh(new THREE.CircleGeometry(hlH * 0.45, 20), headMat); lamp.position.set(k * hlW * 0.22, 0, 0.022); hl.add(lamp); }
    } else {
      const drl = new THREE.Mesh(new THREE.BoxGeometry(hlW * 0.92, 0.014, 0.01), headMat); drl.position.set(0, hlH * 0.32, 0.024); hl.add(drl);
      const drl2 = new THREE.Mesh(new THREE.BoxGeometry(0.014, hlH * 0.6, 0.01), headMat); drl2.position.set(-s * hlW * 0.44, 0, 0.024); hl.add(drl2);
      for (const k of [0, 1]) { const proj = new THREE.Mesh(new THREE.CircleGeometry(hlH * 0.26, 16), headMat); proj.position.set(s * (k ? 0.08 : -0.06) * hlW / 0.4, -hlH * 0.1, 0.023); hl.add(proj); }
    }
    const cover = new THREE.Mesh(new THREE.BoxGeometry(hlW + 0.01, hlH + 0.01, 0.05), M.lens); cover.position.z = 0.004; hl.add(cover);
    // 테일램프
    const tl = new THREE.Group(); tl.position.set(s * (R0.w - tlW * 0.55), ty, rearZ - 0.005); tl.rotation.y = Math.PI - s * 0.28; group.add(tl);
    const th = new THREE.Mesh(new THREE.BoxGeometry(tlW, tlH, 0.04), M.housing); tl.add(th);
    const tlit = new THREE.Mesh(new THREE.BoxGeometry(tlW * 0.94, tlH * 0.6, 0.01), tailMat); tlit.position.z = 0.022; tl.add(tlit);
    const tc = new THREE.Mesh(new THREE.BoxGeometry(tlW + 0.01, tlH + 0.01, 0.05), M.lensRed); tc.position.z = 0.004; tl.add(tc);
  }
  if (modern) {
    // 풀와이드 LED 테일바
    const bar = new THREE.Mesh(new THREE.BoxGeometry(R0.w * 0.95, 0.018, 0.02), tailMat);
    bar.position.set(0, ty + tlH * 0.3, rearZ - 0.012); group.add(bar);
  }
  // 리어 블랙 패널 / 디퓨저
  const rh = R0.yS - R0.y0;
  const rd = new THREE.Mesh(new THREE.BoxGeometry(R0.w * 1.6, rh * 0.22, 0.03), M.trimGloss); rd.position.set(0, R0.y0 + rh * 0.1, rearZ - 0.008); group.add(rd);
  // 번호판
  const plateGeo = new THREE.PlaneGeometry(0.52, 0.12);
  const pf = new THREE.Mesh(plateGeo, M.plate); pf.position.set(0, sporty ? F.y0 + fh * 0.62 : F.y0 + fh * 0.2, frontZ + 0.03); group.add(pf);
  const pr = new THREE.Mesh(plateGeo, M.plate); pr.rotation.y = Math.PI;
  pr.position.set(0, R0.y0 + rh * 0.45, rearZ - 0.012); group.add(pr);
  // 접지 그림자
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.35, L * 1.12), M.shadow);
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; shadow.renderOrder = -1; group.add(shadow);
  // 범퍼 하단 디퓨저 / 배기구
  const diff = new THREE.Mesh(new THREE.BoxGeometry(R0.w * 1.3, 0.05, 0.3), M.trim);
  diff.position.set(0, R0.y0 - 0.02, rearZ + 0.12); group.add(diff);
  const exN = car.engine.startsWith('V') || car.engine.startsWith('W') || car.engine === 'F12' ? 2 : 1;
  if (car.engine !== 'EV') for (let e = 0; e < exN * 2; e += 1) {
    if (exN === 1 && e > 0) break;
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.22, 10), M.chrome);
    ex.rotation.x = Math.PI / 2;
    const xs = exN === 1 ? -hw * 0.45 : (e < 2 ? -1 : 1) * hw * (0.35 + (e % 2) * 0.12);
    ex.position.set(Math.max(-R0.w * 0.8, Math.min(R0.w * 0.8, xs)), R0.y0 + 0.05, rearZ - 0.02); group.add(ex);
  }
  // 스포일러
  const rng = (car.seed >>> 4) % 100;
  const wantWing = ['hyper', 'track', 'rally'].includes(body) || (body === 'super' && rng < 60) || (['sports', 'coupe', 'sedan', 'hatch'].includes(body) && rng < 18);
  let wing = null;
  if (wantWing && !opts.noWing) {
    wing = new THREE.Group();
    const deckY = interp(BODY[body], 0.06, 2) * H;
    const wh = body === 'hyper' || body === 'track' ? 0.32 : 0.2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.04, 0.32), body === 'track' || rng % 2 ? M.trim : paintMat);
    blade.position.set(0, deckY + wh, rearZ + 0.32); blade.rotation.x = -0.12; wing.add(blade);
    for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, wh, 0.12), M.trim); post.position.set(s * W * 0.3, deckY + wh / 2, rearZ + 0.34); wing.add(post); }
    for (const s of [-1, 1]) { const ep = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.14, 0.36), M.trim); ep.position.set(s * W * 0.45, deckY + wh, rearZ + 0.32); wing.add(ep); }
    wing.traverse(o => { o.castShadow = true; });
    group.add(wing);
  }
  // 사이드 미러
  const mirrorT = ck[ck.length - 1][0] - 0.04;
  for (const s of [-1, 1]) {
    const mx = s * (hw * interp(BODY[body], mirrorT, 3) * 0.86 + 0.1), my = bodyTop(mirrorT) + 0.1, mz = (mirrorT - 0.5) * L;
    const mr = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), solidPaint); mr.scale.set(1.25, 0.75, 0.9); mr.position.set(mx, my, mz); group.add(mr);
    const mg = new THREE.Mesh(new THREE.CircleGeometry(0.075, 12), M.chrome); mg.scale.set(1.2, 0.7, 1); mg.rotation.y = Math.PI; mg.position.set(mx, my, mz - 0.075); group.add(mg);
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.05), M.trim); st.position.set(mx - s * 0.08, my - 0.04, mz + 0.02); group.add(st);
  }
  // 트럭 적재함
  if (body === 'truck') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.06, L * 0.5), M.trim);
    bed.position.set(0, 0.53 * H, -L * 0.24); group.add(bed);
  }

  // 휠
  const tireW = body === 'hyper' || body === 'super' ? 0.3 : body === 'truck' || body === 'offroad' ? 0.32 : 0.25;
  const sportyW = ['sports', 'super', 'hyper', 'track'].includes(body);
  const rr = wr * (sportyW ? 0.75 : body === 'offroad' || body === 'truck' ? 0.6 : 0.68); // 림 반경 (저편평 타이어)
  const rimMat = new THREE.MeshStandardMaterial({ color: paint.rim, metalness: 0.85, roughness: 0.32, envMapIntensity: 0.9 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: paint.caliper || '#d4121c', roughness: 0.35 });
  // 타이어: 둥근 숄더를 가진 선반(lathe) 형상
  const prof = [];
  const hwT = tireW / 2;
  prof.push(new THREE.Vector2(rr * 0.98, -hwT * 0.9));
  prof.push(new THREE.Vector2(wr * 0.93, -hwT));
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI / 2; prof.push(new THREE.Vector2(wr - 0.035 + Math.cos(a) * 0.035, -hwT + 0.035 + Math.sin(a) * 0.035)); }
  for (let k = 0; k <= 6; k++) { const a = (k / 6) * Math.PI / 2; prof.push(new THREE.Vector2(wr - 0.035 + Math.cos(a) * 0.035, hwT - 0.035 + Math.sin(a) * 0.035)); }
  prof.push(new THREE.Vector2(wr * 0.93, hwT));
  prof.push(new THREE.Vector2(rr * 0.98, hwT * 0.9));
  const tireGeo = new THREE.LatheGeometry(prof, 48); tireGeo.rotateZ(Math.PI / 2);
  // 림 배럴 + 립 + 안쪽 면
  const barrelGeo = new THREE.CylinderGeometry(rr, rr, tireW * 0.92, 32, 1, true); barrelGeo.rotateZ(Math.PI / 2);
  const lipGeo = new THREE.TorusGeometry(rr, 0.014, 6, 40); lipGeo.rotateY(Math.PI / 2);
  const backGeo = new THREE.CircleGeometry(rr, 24); backGeo.rotateY(Math.PI / 2);
  const discGeo = new THREE.CylinderGeometry(rr * 0.82, rr * 0.82, 0.03, 32); discGeo.rotateZ(Math.PI / 2);
  const hatGeo = new THREE.CylinderGeometry(rr * 0.32, rr * 0.32, 0.05, 16); hatGeo.rotateZ(Math.PI / 2);
  // 스포크 디자인 (시드별)
  const design = (car.seed >> 3) % 4;
  const nSp = [5, 10, 6, 14][design];
  const spokeGeo = (() => {
    const len = rr * 0.78, wdt = [rr * 0.2, rr * 0.08, rr * 0.16, rr * 0.06][design];
    const g = new THREE.BoxGeometry(0.035, len, wdt); g.translate(0, rr * 0.22 + len / 2, 0);
    // 오목한 디쉬: 바깥쪽 끝이 바깥으로
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + ((y - rr * 0.22) / len) * 0.03); }
    g.computeVertexNormals(); return g;
  })();
  const capGeo = new THREE.CylinderGeometry(rr * 0.22, rr * 0.24, 0.04, 20); capGeo.rotateZ(Math.PI / 2);
  const nutGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6); nutGeo.rotateZ(Math.PI / 2);
  const wheels = [];
  for (const [zf, front] of [[axleF, true], [axleR, false]]) for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * (hw - tireW / 2 - 0.03), wr, zf);
    const spin = new THREE.Group(); pivot.add(spin);
    const tire = new THREE.Mesh(tireGeo, M.rubber); tire.castShadow = true; spin.add(tire);
    const barrel = new THREE.Mesh(barrelGeo, M.barrel); spin.add(barrel);
    const back = new THREE.Mesh(backGeo, M.liner); back.position.x = -s * tireW * 0.3; back.rotation.y = s > 0 ? 0 : Math.PI; spin.add(back);
    const face = s * tireW * 0.4;
    const lip = new THREE.Mesh(lipGeo, rimMat); lip.position.x = face + s * 0.005; spin.add(lip);
    for (let k = 0; k < nSp; k++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat); sp.rotation.x = (k / nSp) * Math.PI * 2;
      if (design === 0 || design === 2) sp.rotation.x += (k % 2) * 0.12; // 더블 스포크 느낌
      sp.position.x = face - s * 0.03; sp.scale.x = s; spin.add(sp);
    }
    const cap = new THREE.Mesh(capGeo, rimMat); cap.position.x = face - s * 0.01; spin.add(cap);
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; const nut = new THREE.Mesh(nutGeo, M.chrome); nut.position.set(face + s * 0.012, Math.sin(a) * rr * 0.15, Math.cos(a) * rr * 0.15); spin.add(nut); }
    const disc = new THREE.Mesh(discGeo, M.disc); disc.position.x = -s * 0.02; pivot.add(disc);
    const hat = new THREE.Mesh(hatGeo, M.barrel); hat.position.x = 0; pivot.add(hat);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.07, rr * 0.55, rr * 0.4), caliperMat); cal.position.set(s * 0.02, rr * 0.55, front ? -rr * 0.35 : rr * 0.35); pivot.add(cal);
    group.add(pivot);
    wheels.push({ pivot, spin, front, side: s, r: wr });
  }

  // 실내 (1인칭 시점용)
  const interior = new THREE.Group();
  const cabMid = ck[ck.length - 1][0] - 0.16;
  const seatZ = (cabMid - 0.5) * L - 0.05;
  const floorY = interp(BODY[body], cabMid, 1) * H + 0.12;
  const beltY = bodyTop(ck[ck.length - 1][0]);
  const dx = hw * 0.42;
  for (const s of [1, -1]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.5), M.leather); seat.position.set(s * dx, floorY + 0.15, seatZ); interior.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.12), M.leather); back.position.set(s * dx, floorY + 0.5, seatZ - 0.3); back.rotation.x = -0.18; interior.add(back);
  }
  const dashZ = (ck[ck.length - 1][0] - 0.5) * L - 0.1;
  const dash = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.22, 0.45), M.interior); dash.position.set(0, beltY - 0.06, dashZ); interior.add(dash);
  const gauge = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.08), M.gauge); gauge.position.set(dx, beltY + 0.02, dashZ - 0.08); gauge.rotation.y = Math.PI; gauge.rotation.x = -0.5; interior.add(gauge);
  const wheelGrp = new THREE.Group();
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 8, 24), M.interior); wheelGrp.add(sw);
  for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.17, 0.02), M.chrome); sp.rotation.z = k * Math.PI * 2 / 3 + Math.PI; sp.position.set(Math.sin(k * Math.PI * 2 / 3) * 0.08, -Math.cos(k * Math.PI * 2 / 3) * 0.08, 0); wheelGrp.add(sp); }
  wheelGrp.position.set(dx, beltY - 0.04, dashZ - 0.32); wheelGrp.rotation.x = -0.35;
  const steerInner = new THREE.Group(); steerInner.add(...wheelGrp.children.slice()); wheelGrp.add(steerInner);
  interior.add(wheelGrp);
  group.add(interior);

  const roofY = Math.max(...cs.map(s => s.y1));
  const cockpit = new THREE.Vector3(dx, Math.min(roofY - 0.1, floorY + 0.88), seatZ - 0.12);

  // 브레이크 라이트용 포인트 라이트 대신 머티리얼 밝기 조절
  const api = {
    group, wheels, steer: steerInner, cockpit, paintMat, rimMat, caliperMat, headMat, tailMat, wing, wheelbase, axleF, axleR, wheelR: wr, body,
    setPaint(p) {
      paintMat.map.userData.cc.dispose(); paintMat.map.dispose(); paintMat.map = makePaintTexture(withArch(p)); paintMat.clearcoatMap = paintMat.map.userData.cc;
      paintMat.metalness = p.metallic; paintMat.roughness = p.rough; paintMat.needsUpdate = true;
      rimMat.color.set(p.rim); solidPaint.color.set(p.body); solidPaint.metalness = p.metallic; solidPaint.roughness = p.rough; caliperMat.color.set(p.caliper || '#d4121c');
    },
    setInterior(on) { glassMat.opacity = on ? 0.08 : 0.88; if (body !== 'track') cabin.material = on ? [M.headliner, glassMat, M.trimGloss, glassMat] : [paintMat, glassMat, M.trimGloss, glassMat]; },
    setBrake(on) { tailMat.emissiveIntensity = on ? 3.5 : 0.6; },
    setHeadlights(k) { headMat.emissiveIntensity = 0.6 + k * 6; },
    dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); paintMat.map.userData.cc.dispose(); paintMat.map.dispose(); paintMat.dispose(); rimMat.dispose(); caliperMat.dispose(); solidPaint.dispose(); headMat.dispose(); tailMat.dispose(); glassMat.dispose(); },
  };
  return api;
}
