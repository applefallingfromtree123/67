// 절차적 차량 모델 (바디 타입별 로프트 형상 + 실내 + 도색 텍스처)
import * as THREE from 'three';

// [t(0=후방~1=전방), y하단, y상단, 폭비율]  (y는 전고 대비 비율)
const BODY = {
  sedan:  [[0, .24, .52, .88], [.05, .18, .6, .97], [.22, .15, .62, 1], [.5, .14, .6, 1], [.75, .15, .57, 1], [.93, .18, .5, .96], [1, .24, .4, .84]],
  coupe:  [[0, .25, .55, .88], [.05, .18, .62, .98], [.25, .15, .64, 1], [.5, .14, .6, 1], [.78, .15, .55, 1], [.94, .18, .47, .96], [1, .24, .38, .84]],
  sports: [[0, .26, .6, .9], [.06, .2, .66, .99], [.25, .15, .68, 1], [.45, .14, .62, 1], [.75, .15, .53, 1], [.94, .18, .44, .96], [1, .23, .35, .84]],
  super:  [[0, .26, .66, .93], [.06, .2, .72, 1], [.3, .15, .76, 1], [.45, .14, .7, .98], [.7, .14, .54, 1], [.92, .16, .4, .97], [1, .2, .3, .84]],
  hyper:  [[0, .26, .7, .95], [.06, .2, .76, 1], [.3, .14, .8, 1], [.45, .13, .72, .98], [.7, .13, .55, 1], [.92, .15, .38, .97], [1, .19, .28, .85]],
  hatch:  [[0, .22, .58, .9], [.04, .17, .62, .98], [.25, .15, .62, 1], [.5, .14, .6, 1], [.78, .15, .56, 1], [.94, .18, .48, .96], [1, .24, .4, .86]],
  wagon:  [[0, .22, .55, .9], [.04, .17, .6, .98], [.25, .15, .6, 1], [.5, .14, .59, 1], [.78, .15, .56, 1], [.94, .18, .49, .96], [1, .24, .4, .86]],
  suv:    [[0, .25, .58, .92], [.04, .2, .62, .99], [.25, .18, .62, 1], [.5, .18, .62, 1], [.8, .19, .6, 1], [.95, .22, .55, .97], [1, .27, .48, .9]],
  offroad:[[0, .25, .58, .95], [.03, .22, .6, 1], [.5, .21, .6, 1], [.85, .22, .6, 1], [.97, .24, .58, 1], [1, .28, .52, .95]],
  truck:  [[0, .26, .5, .98], [.03, .23, .52, 1], [.5, .22, .52, 1], [.56, .22, .58, 1], [.85, .22, .58, 1], [.97, .25, .54, .98], [1, .29, .48, .92]],
  muscle: [[0, .24, .56, .92], [.04, .18, .62, .99], [.25, .16, .62, 1], [.5, .15, .6, 1], [.8, .16, .58, 1], [.96, .19, .55, .98], [1, .24, .5, .9]],
  classic:[[0, .25, .52, .82], [.06, .2, .6, .95], [.22, .17, .62, 1], [.5, .16, .58, .98], [.78, .17, .58, 1], [.93, .2, .5, .94], [1, .26, .4, .8]],
  rally:  [[0, .26, .58, .9], [.04, .2, .62, .98], [.25, .17, .63, 1], [.5, .16, .6, 1], [.78, .17, .57, 1], [.94, .2, .5, .96], [1, .26, .42, .86]],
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
  const groups = [[], []];
  for (let i = 0; i < slices.length - 1; i++) for (let j = 0; j < ringN; j++) {
    const a = i * (ringN + 1) + j, b = a + 1, c = a + ringN + 1, d = c + 1;
    const g = groupFn ? groupFn((j + 0.5) / ringN * Math.PI * 2, slices[i], slices[i + 1]) : 0;
    groups[g].push(a, c, b, b, c, d);
  }
  // 끝 캡
  for (const [si, flip] of [[0, true], [slices.length - 1, false]]) {
    const s = slices[si]; const center = pos.length / 3;
    pos.push(0, (s.y0 + s.y1) / 2, s.z); uv.push(s.t, 0.75);
    for (let j = 0; j < ringN; j++) {
      const a = si * (ringN + 1) + j, b = a + 1;
      groups[0].push(...(flip ? [center, a, b] : [center, b, a]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...groups[0], ...groups[1]]);
  g.addGroup(0, groups[0].length, 0); g.addGroup(groups[0].length, groups[1].length, 1);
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
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = paint.body; g.fillRect(0, 0, 1024, 512);
  // 하단 블랙 트림(사이드 스커트/하부) - v: 0=측면 중앙, 0.25=지붕, 0.5=반대 측면, 0.75=바닥
  g.fillStyle = '#0d0e10'; g.fillRect(0, 0.62 * 512, 1024, 0.26 * 512);
  const grdA = g.createLinearGradient(0, 0.56 * 512, 0, 0.62 * 512); grdA.addColorStop(0, 'rgba(13,14,16,0)'); grdA.addColorStop(1, '#0d0e10');
  g.fillStyle = grdA; g.fillRect(0, 0.56 * 512, 1024, 0.06 * 512);
  const grdB = g.createLinearGradient(0, 0.94 * 512, 0, 0.88 * 512); grdB.addColorStop(0, 'rgba(13,14,16,0)'); grdB.addColorStop(1, '#0d0e10');
  g.fillStyle = grdB; g.fillRect(0, 0.88 * 512, 1024, 0.06 * 512);
  if (paint._arches) {
    g.fillStyle = '#060607';
    for (const [u, ru, rv] of paint._arches) {
      for (const v of [0.53, 0.97, -0.03]) {
        g.beginPath(); g.ellipse(u * 1024, v * 512, ru * 1024, rv * 512, 0, 0, Math.PI * 2); g.fill();
      }
    }
  }
  const sc = paint.stripeColor || '#ffffff';
  g.fillStyle = sc;
  const band = (v0, v1) => g.fillRect(0, v0 * 512, 1024, (v1 - v0) * 512);
  if (paint.stripe === 'center') band(0.225, 0.275);
  if (paint.stripe === 'twin') { band(0.2, 0.225); band(0.275, 0.3); }
  if (paint.stripe === 'side') { band(0.035, 0.06); band(0.44, 0.465); }
  if (paint.stripe === 'livery') {
    // 사선 그래픽 (좌: v 0~0.13, 우: v 0.37~0.5)
    for (const [va, vb] of [[0.0, 0.13], [0.5, 0.37]]) {
      g.beginPath();
      g.moveTo(1024 * 0.12, va * 512); g.lineTo(1024 * 0.5, va * 512);
      g.lineTo(1024 * 0.82, vb * 512); g.lineTo(1024 * 0.44, vb * 512);
      g.closePath(); g.fill();
    }
    band(0.24, 0.26);
  }
  if (paint.number > 0) {
    // 텍스처 좌표 → 차체 방향 보정 (왼쪽 면은 좌우·상하 반전)
    for (const [v, mirror] of [[0.05, true], [0.45, false]]) {
      g.save(); g.translate(1024 * 0.5, v * 512);
      g.scale(mirror ? -1 : 1, mirror ? -1 : 1);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#111'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(paint.number), 0, 2); g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.flipY = false;
  return t;
}

const shared = {};
function sharedMats() {
  if (shared.glass) return shared;
  shared.glass = new THREE.MeshPhysicalMaterial({ color: 0x0b1118, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.55, side: THREE.DoubleSide, clearcoat: 1 });
  shared.trim = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.6, metalness: 0.2 });
  shared.tire = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.92 });
  shared.chrome = new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.15, metalness: 1 });
  shared.interior = new THREE.MeshStandardMaterial({ color: 0x1c1d20, roughness: 0.8 });
  shared.leather = new THREE.MeshStandardMaterial({ color: 0x2a1e18, roughness: 0.6 });
  shared.gauge = new THREE.MeshBasicMaterial({ color: 0x1d6f99 });
  return shared;
}

export function createCarModel(car, paint, opts = {}) {
  const M = sharedMats();
  const L = car.len, W = car.wid, H = car.hei, hw = W / 2;
  const body = car.body in BODY ? car.body : 'coupe';
  const n = BOXY[body] || 3.2;
  const group = new THREE.Group(); group.userData.len = L;
  const wr0 = WHEEL_R[body] || 0.33;
  const wb0 = L * (body === 'truck' ? 0.62 : 0.6);
  const archU = [0.5 + wb0 * 0.52 / L, 0.5 - wb0 * 0.48 / L];
  const arches = archU.map(u => [u, wr0 * 1.18 / L, 0.085 + wr0 * 0.12]);
  const withArch = p => ({ ...p, _arches: arches });
  const paintTex = makePaintTexture(withArch(paint));
  const paintMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, map: paintTex, metalness: paint.metallic, roughness: paint.rough,
    clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide, envMapIntensity: 1.2 });

  // 바디
  const slices = [];
  const SL = 34;
  for (let i = 0; i <= SL; i++) {
    const t = i / SL;
    slices.push({ t, z: (t - 0.5) * L, y0: interp(BODY[body], t, 1) * H, y1: interp(BODY[body], t, 2) * H, w: interp(BODY[body], t, 3) * hw });
  }
  const bodyGeo = loft(slices, 32, (s, a) => superPt(s.w, (s.y0 + s.y1) / 2, (s.y1 - s.y0) / 2, a, Math.sin(a) < 0 ? n + 1.5 : n, 0.1));
  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // 캐빈
  const ck = CABIN[body];
  const t0 = ck[0][0], t1 = ck[ck.length - 1][0];
  const cs = [];
  const bodyTop = t => interp(BODY[body], t, 2) * H;
  for (let i = 0; i <= 20; i++) {
    const t = t0 + (t1 - t0) * i / 20;
    const keys = ck.map(k => [k[0], k[1] == null ? bodyTop(k[0]) / H : k[1], k[2]]);
    const top = Math.max(bodyTop(t) + 0.01, interp(keys, t, 1) * H);
    const base = bodyTop(t) - 0.05;
    cs.push({ t, z: (t - 0.5) * L, y0: base, y1: top, w: interp(keys, t, 2) * hw });
  }
  const cabTop = Math.max(...cs.map(c => c.y1));
  const cabGeo = loft(cs, 24, (s, a) => {
    // 아래는 평평, 위는 둥글게
    const sn = Math.sin(a);
    const [x, y] = superPt(s.w, s.y0, s.y1 - s.y0, a, 3.5, 0.12);
    return [x, sn < 0 ? s.y0 : y];
  }, (a, s0, s1) => {
    // 지붕(평평한 최상단 구간)만 차체색, 앞/뒤 유리 경사면은 유리
    const flat = Math.min(s0.y1, s1.y1) >= cabTop - 0.06 && Math.abs(s0.y1 - s1.y1) < 0.04;
    return Math.sin(a) > 0.8 && flat ? 0 : 1;
  });
  const glassMat = M.glass.clone();
  const cabin = new THREE.Mesh(cabGeo, [paintMat, glassMat]);
  cabin.castShadow = true;
  if (body === 'track') { cabin.material = [glassMat, glassMat]; }
  group.add(cabin);

  // 그릴 / 라이트
  const frontZ = L / 2, rearZ = -L / 2;
  const yFront = interp(BODY[body], 0.98, 1) * H, yFrontTop = interp(BODY[body], 0.98, 2) * H;
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.45, (yFrontTop - yFront) * 0.45, 0.08), M.trim);
  grille.position.set(0, yFront + (yFrontTop - yFront) * 0.32, frontZ - 0.06); group.add(grille);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4e0, emissiveIntensity: 0.6, roughness: 0.1 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x550000, emissive: 0xff1010, emissiveIntensity: 0.6, roughness: 0.3 });
  const hy = yFront + (yFrontTop - yFront) * 0.68;
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), headMat);
    hl.scale.set(1.6, 0.6, 0.5); hl.position.set(s * hw * 0.62, hy, frontZ - 0.12); group.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(hw * 0.5, 0.07, 0.06), tailMat);
    const ty = interp(BODY[body], 0.02, 2) * H - 0.1;
    tl.position.set(s * hw * 0.55, ty, rearZ + 0.04); group.add(tl);
  }
  // 범퍼 하단 디퓨저 / 배기구
  const diff = new THREE.Mesh(new THREE.BoxGeometry(W * 0.7, 0.12, 0.25), M.trim);
  diff.position.set(0, interp(BODY[body], 0, 1) * H + 0.03, rearZ + 0.15); group.add(diff);
  const exN = car.engine.startsWith('V') || car.engine.startsWith('W') || car.engine === 'F12' ? 2 : 1;
  if (car.engine !== 'EV') for (let e = 0; e < exN * 2; e += 1) {
    if (exN === 1 && e > 0) break;
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.22, 10), M.chrome);
    ex.rotation.x = Math.PI / 2;
    const xs = exN === 1 ? -hw * 0.45 : (e < 2 ? -1 : 1) * hw * (0.35 + (e % 2) * 0.12);
    ex.position.set(xs, interp(BODY[body], 0, 1) * H + 0.06, rearZ + 0.05); group.add(ex);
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
    const mr = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.1), M.trim);
    mr.position.set(s * (hw * interp(BODY[body], mirrorT, 3) + 0.06), bodyTop(mirrorT) + 0.08, (mirrorT - 0.5) * L); group.add(mr);
  }
  // 트럭 적재함
  if (body === 'truck') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.06, L * 0.5), M.trim);
    bed.position.set(0, 0.53 * H, -L * 0.24); group.add(bed);
  }

  // 휠
  const wr = WHEEL_R[body] || 0.33;
  const tireW = body === 'hyper' || body === 'super' ? 0.3 : body === 'truck' || body === 'offroad' ? 0.32 : 0.24;
  const rimMat = new THREE.MeshStandardMaterial({ color: paint.rim, metalness: 0.9, roughness: 0.25 });
  const caliperMat = new THREE.MeshStandardMaterial({ color: paint.caliper || '#d4121c', roughness: 0.4 });
  const tireGeo = new THREE.CylinderGeometry(wr, wr, tireW, 28, 1, true); tireGeo.rotateZ(Math.PI / 2);
  const sideGeo = new THREE.RingGeometry(wr * 0.68, wr, 28); 
  const rimGeo = new THREE.CylinderGeometry(wr * 0.68, wr * 0.68, tireW * 0.9, 20); rimGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.03, wr * 1.25, 0.07);
  const spokes = 5 + (car.seed % 3);
  const wheelbase = L * (body === 'truck' ? 0.62 : 0.6);
  const axleF = wheelbase * 0.52, axleR = -wheelbase * 0.48;
  const wheels = [];
  for (const [zf, front] of [[axleF, true], [axleR, false]]) for (const s of [-1, 1]) {
    const pivot = new THREE.Group(); pivot.position.set(s * (hw - tireW / 2 - 0.02), wr, zf);
    const spin = new THREE.Group(); pivot.add(spin);
    const tire = new THREE.Mesh(tireGeo, M.tire); tire.castShadow = true; spin.add(tire);
    for (const side of [-1, 1]) { const sw = new THREE.Mesh(sideGeo, M.tire); sw.rotation.y = side * Math.PI / 2; sw.position.x = side * tireW / 2; spin.add(sw); }
    const rim = new THREE.Mesh(rimGeo, M.trim); spin.add(rim);
    for (let k = 0; k < spokes; k++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat); sp.rotation.x = (k / spokes) * Math.PI; sp.position.x = s * tireW * 0.46; spin.add(sp);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wr * 0.16, wr * 0.16, 0.05, 10).rotateZ(Math.PI / 2), rimMat); hub.position.x = s * tireW * 0.48; spin.add(hub);
    const cal = new THREE.Mesh(new THREE.BoxGeometry(0.06, wr * 0.5, wr * 0.35), caliperMat); cal.position.set(s * tireW * 0.3, wr * 0.25, -wr * 0.3); pivot.add(cal);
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
      paintMat.map.dispose(); paintMat.map = makePaintTexture(withArch(p));
      paintMat.metalness = p.metallic; paintMat.roughness = p.rough; paintMat.needsUpdate = true;
      rimMat.color.set(p.rim); caliperMat.color.set(p.caliper || '#d4121c');
    },
    setInterior(on) { glassMat.opacity = on ? 0.1 : 0.55; },
    setBrake(on) { tailMat.emissiveIntensity = on ? 3.5 : 0.6; },
    setHeadlights(k) { headMat.emissiveIntensity = 0.6 + k * 6; },
    dispose() { group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); paintMat.map.dispose(); paintMat.dispose(); rimMat.dispose(); caliperMat.dispose(); headMat.dispose(); tailMat.dispose(); glassMat.dispose(); },
  };
  return api;
}
