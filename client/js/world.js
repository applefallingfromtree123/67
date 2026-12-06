// 오픈월드: 지형(6km x 6km), 도로, 도시, 숲, 바다, 하늘
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { Lensflare, LensflareElement } from 'three/addons/objects/Lensflare.js';
import { fbm, ridged, smoothstep, lerp, clamp, mulberry32 } from './noise.js';
import { buildRoadLayout, WORLD_HALF, CIRCUITS } from './tracks.js';

const N = 1024;                       // 높이맵 셀 수
const SIZE = WORLD_HALF * 2;
const CELL = SIZE / N;
const SEA = 0;
const CITY = { x: 300, z: 300 };

export function rawHeight(x, z) {
  let h = 16 + fbm(x / 1500, z / 1500, 4) * 40 + fbm(x / 380 + 11, z / 380 - 7, 3) * 9;
  const m = smoothstep(-900, -2500, z);
  if (m > 0) h += m * (ridged(x / 1100 + 3, z / 1100, 5) * 420 - 40);
  // 동쪽 언덕 (포도밭)
  h += smoothstep(1500, 2400, x) * (fbm(x / 500, z / 500 + 4, 3) * 35 + 20);
  // 서/동쪽 끝 산맥
  h += smoothstep(2500, 3000, Math.abs(x)) * 160 + smoothstep(-2600, -3000, z) * 120;
  // 도시 평지
  const dc = Math.hypot(x - CITY.x, z - CITY.z);
  h = lerp(h, 10, smoothstep(1050, 700, dc));
  // 에어필드 평지
  h = lerp(h, 6, smoothstep(750, 520, Math.hypot(x + 2200, z - 1700)));
  // 호수
  h = lerp(h, -12, smoothstep(330, 170, Math.hypot(x + 2200, z + 700)));
  // 남쪽 해안
  const coast = 2350 + fbm(x / 600, 3.3, 3) * 180;
  h = lerp(h, -30, smoothstep(coast - 260, coast + 220, z));
  return h;
}

export class World {
  constructor(scene, renderer, quality) {
    this.scene = scene; this.renderer = renderer; this.quality = quality;
    this.h = new Float32Array((N + 1) * (N + 1));
    this.roadD = new Float32Array((N + 1) * (N + 1)).fill(1e9);
    this.roadIdx = new Int16Array((N + 1) * (N + 1)).fill(-1);
    this.colGrid = new Map();
    this.roadGrid = new Map();
    this.time = 0.38; // 하루 중 시간 (0~1)
    this.windTime = { value: 0 };
    this.nightFactor = 0;
  }

  async build(progress = () => {}) {
    const tick = () => new Promise(r => setTimeout(r, 0));
    progress('도로 네트워크 설계 중...', 0.05); await tick();
    this.roads = buildRoadLayout();
    this.computeRoadHeights();
    progress('지형 생성 중 (6km x 6km)...', 0.15); await tick();
    this.buildHeightfield();
    progress('지형 메쉬 생성 중...', 0.35); await tick();
    this.buildTerrainMesh();
    progress('도로 포장 중...', 0.5); await tick();
    this.buildRoadMeshes();
    progress('도시 건설 중...', 0.6); await tick();
    this.buildCity();
    this.buildTrackside();
    progress('숲 심는 중...', 0.72); await tick();
    this.buildTrees();
    this.buildGrass();
    progress('바다와 하늘...', 0.85); await tick();
    this.buildWater();
    this.buildSky();
    this.buildMinimap();
    progress('완료', 1);
  }

  // ---------- 도로 높이 프로파일 ----------
  computeRoadHeights() {
    const smooth = (arr, closed, win, passes) => {
      const n = arr.length; let a = arr;
      for (let p = 0; p < passes; p++) {
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          let s = 0, c = 0;
          for (let k = -win; k <= win; k++) {
            let j = i + k;
            if (closed) j = (j + n) % n; else if (j < 0 || j >= n) continue;
            s += a[j]; c++;
          }
          out[i] = s / c;
        }
        a = out;
      }
      return a;
    };
    for (const r of this.roads) {
      const raw = new Float32Array(r.pts.length);
      r.pts.forEach((p, i) => raw[i] = Math.max(1.8, rawHeight(p.x, p.z)));
      let h = smooth(raw, r.closed, r.kind === 'street' ? 30 : 45, 3);
      // 경사 제한 (최대 ~11%)
      const maxD = 0.11 * 4;
      for (let it = 0; it < 40; it++) {
        for (let i = 1; i < h.length; i++) h[i] = clamp(h[i], h[i - 1] - maxD, h[i - 1] + maxD);
        for (let i = h.length - 2; i >= 0; i--) h[i] = clamp(h[i], h[i + 1] - maxD, h[i + 1] + maxD);
      }
      h = smooth(h, r.closed, 6, 2);
      r.h = h;
    }
    // 고속도로 끝점을 서킷 높이와 일치시킴
    for (const r of this.roads) {
      if (!r.join) continue;
      const n = r.h.length;
      const h0 = this.roads[r.join[0].road].h[r.join[0].idx];
      const h1 = this.roads[r.join[1].road].h[r.join[1].idx];
      const d0 = h0 - r.h[0], d1 = h1 - r.h[n - 1];
      for (let i = 0; i < n; i++) { const t = i / (n - 1); r.h[i] += d0 * (1 - t) + d1 * t; }
    }
    // 방향/누적거리
    for (const r of this.roads) {
      const n = r.pts.length; r.dist = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const a = r.pts[i], b = r.pts[(i + 1) % n], pr = r.pts[(i - 1 + n) % n];
        let dx, dz;
        if (!r.closed && i === n - 1) { dx = a.x - pr.x; dz = a.z - pr.z; } else if (!r.closed && i === 0) { dx = b.x - a.x; dz = b.z - a.z; }
        else { dx = b.x - pr.x; dz = b.z - pr.z; }
        const L = Math.hypot(dx, dz) || 1; a.dx = dx / L; a.dz = dz / L; a.y = r.h[i];
        if (i > 0) r.dist[i] = r.dist[i - 1] + Math.hypot(a.x - pr.x, a.z - pr.z);
        const key = ((a.x / 50) | 0) + ',' + ((a.z / 50) | 0);
        if (!this.roadGrid.has(key)) this.roadGrid.set(key, []);
        this.roadGrid.get(key).push([this.roads.indexOf(r), i]);
      }
    }
  }

  // ---------- 높이맵 ----------
  buildHeightfield() {
    const { h, roadD, roadIdx } = this;
    const roadH = new Float32Array(h.length);
    const roadW = new Float32Array(h.length);
    this.roads.forEach((r, ri) => {
      const hw = r.width / 2, R = hw + 30;
      r.pts.forEach((p, i) => {
        const gx0 = Math.max(0, Math.floor((p.x - R + WORLD_HALF) / CELL)), gx1 = Math.min(N, Math.ceil((p.x + R + WORLD_HALF) / CELL));
        const gz0 = Math.max(0, Math.floor((p.z - R + WORLD_HALF) / CELL)), gz1 = Math.min(N, Math.ceil((p.z + R + WORLD_HALF) / CELL));
        for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
          const wx = gx * CELL - WORLD_HALF, wz = gz * CELL - WORLD_HALF;
          // 중심선까지 수직 거리 (진행방향 성분 제거)
          const ex = wx - p.x, ez = wz - p.z;
          const along = ex * p.dx + ez * p.dz;
          if (Math.abs(along) > 3) continue;
          const d = Math.abs(ex * p.dz - ez * p.dx) - hw;
          const k = gz * (N + 1) + gx;
          if (d < roadD[k]) { roadD[k] = d; roadH[k] = r.h[i]; roadW[k] = hw; roadIdx[k] = ri; }
        }
      });
    });
    for (let gz = 0; gz <= N; gz++) for (let gx = 0; gx <= N; gx++) {
      const k = gz * (N + 1) + gx;
      const wx = gx * CELL - WORLD_HALF, wz = gz * CELL - WORLD_HALF;
      const raw = rawHeight(wx, wz);
      const d = roadD[k];
      if (d < 40) { const t = smoothstep(1.5, 26, d); h[k] = lerp(roadH[k] - 0.02, raw, t); }
      else h[k] = raw;
    }
  }

  heightAt(x, z) {
    const fx = clamp((x + WORLD_HALF) / CELL, 0, N - 0.0001), fz = clamp((z + WORLD_HALF) / CELL, 0, N - 0.0001);
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz;
    const k = iz * (N + 1) + ix, h = this.h;
    // 렌더 메쉬와 같은 삼각형 분할로 보간
    if (tx + tz <= 1) return h[k] + (h[k + 1] - h[k]) * tx + (h[k + N + 1] - h[k]) * tz;
    return h[k + N + 2] + (h[k + N + 1] - h[k + N + 2]) * (1 - tx) + (h[k + 1] - h[k + N + 2]) * (1 - tz);
  }
  normalAt(x, z, out = new THREE.Vector3()) {
    const e = 1.5;
    return out.set(this.heightAt(x - e, z) - this.heightAt(x + e, z), 2 * e, this.heightAt(x, z - e) - this.heightAt(x, z + e)).normalize();
  }
  roadDistAt(x, z) {
    const gx = Math.round((x + WORLD_HALF) / CELL), gz = Math.round((z + WORLD_HALF) / CELL);
    if (gx < 0 || gz < 0 || gx > N || gz > N) return 1e9;
    return this.roadD[gz * (N + 1) + gx];
  }
  // (x,z)가 도로 노면(+margin) 위인지. 자기 도로의 인접 구간(ownIdx 주변)은 제외
  onRoadSurface(x, z, ownRoad = -1, ownIdx = -1, margin = 0) {
    const cx = (x / 50) | 0, cz = (z / 50) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const list = this.roadGrid.get((cx + dx) + ',' + (cz + dz)); if (!list) continue;
      for (const [ri, i] of list) {
        const r = this.roads[ri];
        if (ri === ownRoad) { const n = r.pts.length; let di = Math.abs(i - ownIdx); if (r.closed) di = Math.min(di, n - di); if (di < 12) continue; }
        const p = r.pts[i];
        const ex = x - p.x, ez = z - p.z;
        if (Math.abs(ex * p.dx + ez * p.dz) > 3) continue;
        if (Math.abs(ex * p.dz - ez * p.dx) < r.width / 2 + margin) return true;
      }
    }
    return false;
  }
  surfaceAt(x, z) { // 0 = 아스팔트, 1 = 흙/잔디, 2 = 물
    const y = this.heightAt(x, z);
    if (y < SEA - 0.4) return 2;
    return this.roadDistAt(x, z) < 0.8 ? 0 : 1;
  }
  nearestRoad(x, z, maxR = 2) {
    const cx = (x / 50) | 0, cz = (z / 50) | 0;
    let best = null, bd = 1e18;
    for (let r = 0; r <= maxR && !best; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        const list = this.roadGrid.get((cx + dx) + ',' + (cz + dz)); if (!list) continue;
        for (const [ri, i] of list) { const p = this.roads[ri].pts[i]; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { road: ri, idx: i, p, d: Math.sqrt(d) }; } }
      }
      if (best) break;
    }
    if (!best) {
      for (let ri = 0; ri < this.roads.length; ri++) { const pts = this.roads[ri].pts; for (let i = 0; i < pts.length; i += 4) { const p = pts[i]; const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { road: ri, idx: i, p, d: Math.sqrt(d) }; } } }
    }
    return best;
  }

  // ---------- 지형 메쉬 ----------
  buildTerrainMesh() {
    const CH = 64, chunks = N / CH;
    const idx = [];
    for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
      const a = z * (CH + 1) + x, b = a + 1, c = a + CH + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const index = new THREE.BufferAttribute(new Uint32Array(idx), 1);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: makeGroundTexture(), roughness: 0.95, metalness: 0 });
    this.terrainMat = mat;
    const col = new THREE.Color(), tmp = new THREE.Color();
    const grassA = new THREE.Color('#4f7a2c'), grassB = new THREE.Color('#7a8f3a'), dry = new THREE.Color('#9c8a52'),
      rock = new THREE.Color('#6b665e'), snow = new THREE.Color('#f2f5f8'), sand = new THREE.Color('#d8c690'),
      dirt = new THREE.Color('#6d5a40'), city = new THREE.Color('#5a5a58'), seabed = new THREE.Color('#5f7a74');
    const nrm = new THREE.Vector3();
    this.terrainGroup = new THREE.Group();
    for (let cz = 0; cz < chunks; cz++) for (let cx = 0; cx < chunks; cx++) {
      const V = (CH + 1) * (CH + 1);
      const pos = new Float32Array(V * 3), nor = new Float32Array(V * 3), colr = new Float32Array(V * 3), uv = new Float32Array(V * 2);
      let v = 0;
      for (let z = 0; z <= CH; z++) for (let x = 0; x <= CH; x++, v++) {
        const gx = cx * CH + x, gz = cz * CH + z, k = gz * (N + 1) + gx;
        const wx = gx * CELL - WORLD_HALF, wz = gz * CELL - WORLD_HALF, y = this.h[k];
        pos[v * 3] = wx; pos[v * 3 + 1] = y; pos[v * 3 + 2] = wz;
        const hl = this.h[k - (gx > 0 ? 1 : 0)], hr = this.h[k + (gx < N ? 1 : 0)], hu = this.h[k - (gz > 0 ? N + 1 : 0)], hd = this.h[k + (gz < N ? N + 1 : 0)];
        nrm.set(hl - hr, 2 * CELL, hu - hd).normalize();
        nor[v * 3] = nrm.x; nor[v * 3 + 1] = nrm.y; nor[v * 3 + 2] = nrm.z;
        uv[v * 2] = wx / 9; uv[v * 2 + 1] = wz / 9;
        // 색상
        const n1 = fbm(wx / 300, wz / 300, 3), n2 = fbm(wx / 60 + 5, wz / 60, 2);
        col.copy(grassA).lerp(grassB, clamp(0.5 + n1 * 0.8, 0, 1));
        col.lerp(dry, clamp(n2 * 0.6 + smoothstep(1500, 2500, wx) * 0.4, 0, 0.6));
        if (y < 3.5) col.lerp(sand, smoothstep(3.5, 1.2, y));
        if (y < -1) col.copy(seabed);
        const slope = 1 - nrm.y;
        col.lerp(rock, smoothstep(0.18, 0.35, slope) + smoothstep(200, 330, y) * 0.5);
        if (y > 260) col.lerp(snow, smoothstep(260 + n1 * 60, 330 + n1 * 60, y) * (1 - smoothstep(0.4, 0.6, slope)));
        const dc = Math.hypot(wx - CITY.x, wz - CITY.z);
        if (dc < 820) col.lerp(city, smoothstep(820, 760, dc) * 0.85);
        const rd = this.roadD[k];
        if (rd < 6) col.lerp(tmp.copy(dirt), smoothstep(6, 1, rd) * 0.7);
        colr[v * 3] = col.r; colr[v * 3 + 1] = col.g; colr[v * 3 + 2] = col.b;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(colr, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(index);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      this.terrainGroup.add(m);
    }
    this.scene.add(this.terrainGroup);
  }

  // ---------- 도로 메쉬 ----------
  buildRoadMeshes() {
    const texs = {
      kerb: makeRoadTexture({ kerbs: true, center: false }),
      circuit: makeRoadTexture({ kerbs: false, center: false }),
      highway: makeRoadTexture({ kerbs: false, center: 'yellow' }),
      street: makeRoadTexture({ kerbs: false, center: 'white' }),
    };
    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    for (const t of Object.values(texs)) t.anisotropy = Math.min(8, aniso);
    this.roadGroup = new THREE.Group();
    const across = [-1, -0.5, 0, 0.5, 1];
    for (const r of this.roads) {
      const texKey = r.kind === 'circuit' ? (r.kerbs ? 'kerb' : 'circuit') : r.kind;
      const mat = new THREE.MeshStandardMaterial({ map: texs[texKey], roughness: 0.82, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: r.kind === 'circuit' ? -4 : r.kind === 'street' ? -3 : -2, polygonOffsetUnits: -4 });
      const n = r.pts.length + (r.closed ? 1 : 0);
      const cols = across.length + 2;
      const pos = new Float32Array(n * cols * 3), uv = new Float32Array(n * cols * 2);
      const hw = r.width / 2;
      let dist = 0;
      for (let i = 0; i < n; i++) {
        const p = r.pts[i % r.pts.length];
        if (i > 0) { const q = r.pts[(i - 1) % r.pts.length]; dist += Math.hypot(p.x - q.x, p.z - q.z); }
        const nx = p.dz, nz = -p.dx; // 오른쪽 법선
        for (let j = 0; j < cols; j++) {
          let a, drop = 0;
          if (j === 0) { a = -1.04; drop = 0.6; } else if (j === cols - 1) { a = 1.04; drop = 0.6; } else a = across[j - 1];
          const wx = p.x + nx * a * hw, wz = p.z + nz * a * hw;
          const o = (i * cols + j) * 3;
          pos[o] = wx; pos[o + 1] = this.heightAt(wx, wz) + 0.07 - drop; pos[o + 2] = wz;
          uv[(i * cols + j) * 2] = clamp((a + 1) / 2, 0, 1); uv[(i * cols + j) * 2 + 1] = dist / 12;
        }
      }
      const ind = [];
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
        ind.push(a, c, b, b, c, d);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.setIndex(ind); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false;
      this.roadGroup.add(m);
    }
    this.scene.add(this.roadGroup);
  }

  // ---------- 충돌체 ----------
  addCollider(c) {
    const r = c.r || Math.max(c.hx, c.hz);
    const x0 = Math.floor((c.x - r) / 40), x1 = Math.floor((c.x + r) / 40), z0 = Math.floor((c.z - r) / 40), z1 = Math.floor((c.z + r) / 40);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const k = x + ',' + z; if (!this.colGrid.has(k)) this.colGrid.set(k, []); this.colGrid.get(k).push(c);
    }
  }
  // 원(차량)과 충돌 → 밀어낼 벡터 반환
  collide(x, z, rad, out) {
    const list = this.colGrid.get(Math.floor(x / 40) + ',' + Math.floor(z / 40));
    if (!list) return false;
    let hit = false;
    for (const c of list) {
      if (c.r) {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = rad + c.r;
        if (d < m && d > 1e-4) { const p = m - d; x += dx / d * p; z += dz / d * p; out.nx = dx / d; out.nz = dz / d; hit = true; }
      } else {
        const cx = clamp(x, c.x - c.hx, c.x + c.hx), cz = clamp(z, c.z - c.hz, c.z + c.hz);
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d < rad) {
          if (d > 1e-4) { const p = rad - d; x += dx / d * p; z += dz / d * p; out.nx = dx / d; out.nz = dz / d; }
          else { // 내부 - 가장 가까운 면으로
            const px = c.hx - Math.abs(x - c.x), pz = c.hz - Math.abs(z - c.z);
            if (px < pz) { const s = Math.sign(x - c.x) || 1; x = c.x + s * (c.hx + rad); out.nx = s; out.nz = 0; }
            else { const s = Math.sign(z - c.z) || 1; z = c.z + s * (c.hz + rad); out.nx = 0; out.nz = s; }
          }
          hit = true;
        }
      }
    }
    out.x = x; out.z = z;
    return hit;
  }

  // ---------- 도시 ----------
  buildCity() {
    const rnd = mulberry32(777);
    const pos = [], uv = [], nor = [], ind = [];
    const addBox = (x, z, hx, hz, y0, hgt, style) => {
      const y1 = y0 + hgt;
      const faces = [
        [[x - hx, z + hz], [x + hx, z + hz], [0, 0, 1], hx * 2],
        [[x + hx, z + hz], [x + hx, z - hz], [1, 0, 0], hz * 2],
        [[x + hx, z - hz], [x - hx, z - hz], [0, 0, -1], hx * 2],
        [[x - hx, z - hz], [x - hx, z + hz], [-1, 0, 0], hz * 2],
      ];
      for (const [a, b, n, w] of faces) {
        const base = pos.length / 3;
        pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]);
        for (let i = 0; i < 4; i++) nor.push(...n);
        const uw = Math.max(1, Math.round(w / 16 * 4)) / 4, vh = style === 6 ? 1 : Math.max(0.5, Math.round(hgt / 4)) / 2;
        // 텍스처는 u축 4개 스타일 영역, 반복은 셰이더 없이 소수부 사용 불가 → 스타일 영역 안에서 반복 위해 별도 처리
        uv.push(0, 0, uw, 0, uw, vh, 0, vh);
        ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
      const base = pos.length / 3;
      pos.push(x - hx, y1, z + hz, x + hx, y1, z + hz, x + hx, y1, z - hz, x - hx, y1, z - hz);
      for (let i = 0; i < 4; i++) nor.push(0, 1, 0);
      uv.push(0.01, 0.01, 0.02, 0.01, 0.02, 0.02, 0.01, 0.02); // 지붕 → 텍스처 어두운 모서리 (반복 안함)
      ind.push(base, base + 1, base + 2, base, base + 2, base + 3);
    };
    // 스타일별로 메쉬를 나누어 텍스처 반복을 사용 (0~5: 빌딩 외관, 6: 1층 상가)
    const NS = 6, SHOP = 6;
    const styles = [[], [], [], [], [], [], []];
    const placed = [];
    const detail = []; // 지붕 설비·코니스·인도·차양 (버텍스 컬러 병합)
    const box = (x, y, z, sx, sy, sz, col, ry = 0) => { const g = new THREE.BoxGeometry(sx, sy, sz); if (ry) g.rotateY(ry); g.translate(x, y + sy / 2, z); detail.push(colorGeo(g, col)); };
    const cyl = (x, y, z, r, h, col, seg = 12) => { const g = new THREE.CylinderGeometry(r, r, h, seg); g.translate(x, y + h / 2, z); detail.push(colorGeo(g, col)); };
    const SP = 58;
    let tallest = null;
    for (let gz = -15; gz <= 15; gz++) for (let gx = -15; gx <= 15; gx++) {
      const x = CITY.x + gx * SP + (rnd() - 0.5) * 10, z = CITY.z + gz * SP + (rnd() - 0.5) * 10;
      const dc = Math.hypot(x - CITY.x, z - CITY.z);
      if (dc > 800 || rnd() < 0.12) continue;
      const hx = 9 + rnd() * 11, hz = 9 + rnd() * 11;
      const corners = [[x, z], [x - hx, z - hz], [x + hx, z - hz], [x - hx, z + hz], [x + hx, z + hz], [x - hx, z], [x + hx, z], [x, z - hz], [x, z + hz]];
      if (corners.some(([a, b]) => this.roadDistAt(a, b) < 9)) continue;
      const center = 1 - dc / 800;
      const hgt = 12 + Math.pow(rnd(), 1.5) * 50 + center * center * (60 + rnd() * 160);
      const hs = corners.map(([a, b]) => this.heightAt(a, b));
      const y0 = Math.min(...hs) - 1, gy = Math.max(...hs) + 0.25;
      const top = gy + hgt;
      // 스타일: 도심 고층은 유리 커튼월 위주
      let st = Math.floor(rnd() * NS);
      if (hgt > 110 && rnd() < 0.6) st = rnd() < 0.5 ? 2 : 4;
      if (hgt < 35 && (st === 2 || st === 4)) st = rnd() < 0.5 ? 1 : 5;
      // 인도 + 연석
      box(x, y0, z, hx * 2 + 3.6, gy - y0, hz * 2 + 3.6, '#9d9d98');
      box(x, gy - 0.02, z, hx * 2 + 3.7, 0.04, hz * 2 + 3.7, '#b4b2ab');
      // 1층 상가
      let base = y0;
      if (hgt > 20 && rnd() < 0.75) {
        styles[SHOP].push([x, z, hx + 0.3, hz + 0.3, y0, gy + 5 - y0]);
        base = gy + 5;
        // 차양
        const ac = ['#a3262a', '#1f4e79', '#2d6a3e', '#333', '#b3741c'][Math.floor(rnd() * 5)];
        if (rnd() < 0.7) box(x, gy + 3.6, z + hz + 1.0, hx * 1.6, 0.25, 1.6, ac);
        if (rnd() < 0.7) box(x, gy + 3.6, z - hz - 1.0, hx * 1.6, 0.25, 1.6, ac);
        if (rnd() < 0.5) box(x + hx + 1.0, gy + 3.6, z, 1.6, 0.25, hz * 1.6, ac);
        if (rnd() < 0.5) box(x - hx - 1.0, gy + 3.6, z, 1.6, 0.25, hz * 1.6, ac);
        box(x, gy + 5, z, hx * 2 + 0.9, 0.5, hz * 2 + 0.9, '#55585c'); // 상가 위 띠
      }
      // 셋백 타워 (계단식)
      const tiers = hgt > 70 && rnd() < 0.65 ? (hgt > 150 ? 3 : 2) : 1;
      const split = tiers === 3 ? [0.55, 0.3, 0.15] : tiers === 2 ? [0.7, 0.3] : [1];
      let yb = base, thx = hx, thz = hz;
      const cornice = st === 1 || st === 5 ? '#c9bda6' : st === 2 || st === 4 ? '#2b3036' : '#6d737a';
      split.forEach((f, k) => {
        const h = k === split.length - 1 ? top - yb : (top - base) * f;
        styles[st].push([x, z, thx, thz, yb, h]);
        yb += h;
        box(x, yb, z, thx * 2 + 0.6, 0.9, thz * 2 + 0.6, cornice); // 코니스/패러핏
        if (k < split.length - 1) { thx *= 0.72 + rnd() * 0.1; thz *= 0.72 + rnd() * 0.1; }
      });
      const ry = yb + 0.9;
      // 옥상 설비
      if (rnd() < 0.5) box(x + (rnd() - 0.5) * thx, ry, z + (rnd() - 0.5) * thz, thx * 0.6, 3.5, thz * 0.5, '#7b8087'); // 엘리베이터 기계실
      const nAC = 2 + Math.floor(rnd() * 4);
      for (let k = 0; k < nAC; k++) box(x + (rnd() - 0.5) * thx * 1.4, ry, z + (rnd() - 0.5) * thz * 1.4, 2 + rnd() * 2, 1.4, 1.6 + rnd() * 2, '#a9acaf');
      if ((st === 1 || st === 5) && rnd() < 0.6) { const tx = x + (rnd() - 0.5) * thx, tz = z + (rnd() - 0.5) * thz; cyl(tx, ry, tz, 2.2, 4, '#6a4b33', 14); for (const [ax, az] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) box(tx + ax, ry - 0.0, tz + az, 0.2, 0.01, 0.2, '#333'); }
      if (hgt > 90 && rnd() < 0.7) { cyl(x + thx * 0.4, ry, z - thz * 0.4, 0.25, 12 + rnd() * 20, '#bfc3c7', 6); }
      if (!tallest || top > tallest.top) tallest = { x, z, top: ry, thx, thz };
      placed.push([x, z]);
      this.addCollider({ x, z, hx, hz });
    }
    // 최고층 빌딩 옥상 헬리패드 + 첨탑
    if (tallest) {
      const { x, z, top } = tallest;
      cyl(x, top, z, Math.min(tallest.thx, tallest.thz) * 0.8, 0.4, '#2c3036', 24);
      const ring = new THREE.TorusGeometry(Math.min(tallest.thx, tallest.thz) * 0.62, 0.35, 4, 32); ring.rotateX(Math.PI / 2); ring.translate(x, top + 0.45, z); detail.push(colorGeo(ring, '#f2c200'));
      box(x - 2, top + 0.4, z, 0.8, 0.08, 7, '#ffffff'); box(x + 2, top + 0.4, z, 0.8, 0.08, 7, '#ffffff'); box(x, top + 0.4, z, 4, 0.08, 0.8, '#ffffff');
    }
    // 교외 주택
    const houses = [];
    for (let i = 0; i < 2600 && houses.length < 420; i++) {
      const c = CIRCUITS[Math.floor(rnd() * CIRCUITS.length)];
      const ang = rnd() * Math.PI * 2, rr = 200 + rnd() * 900;
      const x = c.cx + Math.cos(ang) * rr, z = c.cz + Math.sin(ang) * rr;
      if (Math.abs(x) > 2850 || Math.abs(z) > 2850) continue;
      const rd = this.roadDistAt(x, z);
      if (rd < 14 || rd > 70) continue;
      const y = this.heightAt(x, z); if (y < 2 || y > 220) continue;
      if (Math.hypot(x - CITY.x, z - CITY.z) < 820) continue;
      const nn = this.normalAt(x, z); if (nn.y < 0.93) continue;
      houses.push([x, z, 5 + rnd() * 4, 5 + rnd() * 4, y - 1, 5 + rnd() * 4]);
      this.addCollider({ x, z, hx: houses[houses.length - 1][2], hz: houses[houses.length - 1][3] });
    }
    this.buildingMats = [];
    this.cityGroup = new THREE.Group();
    styles.forEach((list, s) => {
      pos.length = 0; uv.length = 0; nor.length = 0; ind.length = 0;
      for (const b of list) addBox(...b, s);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(ind);
      const { map, emissive, rough } = makeBuildingTexture(s);
      const glass = s === 2 || s === 4;
      const m = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: 0xffe2a8, emissiveIntensity: 0, roughnessMap: rough, roughness: 1, metalness: glass ? 0.85 : 0.25, envMapIntensity: glass ? 1.6 : 1 });
      this.buildingMats.push(m);
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = true; mesh.receiveShadow = true;
      this.cityGroup.add(mesh);
    });
    {
      const dm = new THREE.Mesh(mergeGeoms(detail), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.1 }));
      dm.castShadow = true; dm.receiveShadow = true; this.cityGroup.add(dm);
    }
    // 주택 (벽 + 지붕)
    {
      const wall = new THREE.BoxGeometry(1, 1, 1); wall.translate(0, 0.5, 0);
      const roof = new THREE.ConeGeometry(0.75, 1, 4); roof.rotateY(Math.PI / 4); roof.translate(0, 0.5, 0);
      const wm = new THREE.InstancedMesh(wall, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), houses.length);
      const rm = new THREE.InstancedMesh(roof, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), houses.length);
      const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
      const wallCols = ['#e8e1d3', '#d9c7a7', '#f4f1ea', '#c9d3d9', '#e3c9b5'], roofCols = ['#8b3a2b', '#4a4f57', '#6b4b3a', '#2f4858'];
      houses.forEach(([x, z, hx, hz, y, hg], i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0);
        mtx.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(hx * 2, hg, hz * 2)); wm.setMatrixAt(i, mtx);
        wm.setColorAt(i, c.set(wallCols[i % wallCols.length]));
        mtx.compose(new THREE.Vector3(x, y + hg, z), q, new THREE.Vector3(hx * 2.1, 3.5, hz * 2.1)); rm.setMatrixAt(i, mtx);
        rm.setColorAt(i, c.set(roofCols[i % roofCols.length]));
      });
      wm.castShadow = rm.castShadow = true; wm.receiveShadow = true;
      wm.computeBoundingSphere(); rm.computeBoundingSphere();
      this.cityGroup.add(wm, rm);
    }
    this.scene.add(this.cityGroup);
  }

  // ---------- 서킷 시설물 (스타트 게이트, 관중석, 가로등) ----------
  buildTrackside() {
    this.trackside = new THREE.Group();
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.5, metalness: 0.6 });
    const checker = makeCheckerTexture();
    const bannerMat = new THREE.MeshStandardMaterial({ map: checker, emissive: 0xffffff, emissiveMap: checker, emissiveIntensity: 0.25 });
    const standMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.7 });
    const crowdMat = new THREE.MeshStandardMaterial({ map: makeCrowdTexture(), roughness: 1 });
    for (const r of this.roads) {
      if (r.kind !== 'circuit') continue;
      const p = r.pts[0], hw = r.width / 2 + 1.5, y = p.y;
      const nx = p.dz, nz = -p.dx;
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.8, 9, 0.8), gateMat);
        pil.position.set(p.x + nx * hw * s, y + 4.5, p.z + nz * hw * s); pil.castShadow = true; g.add(pil);
        this.addCollider({ x: pil.position.x, z: pil.position.z, r: 0.6 });
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 + 0.8, 1.8, 0.6), bannerMat);
      beam.position.set(p.x, y + 8.4, p.z); beam.rotation.y = Math.atan2(p.dx, p.dz); beam.castShadow = true;
      g.add(beam);
      g.children.forEach(c => { if (c !== beam) c.rotation.y = beam.rotation.y; });
      // 관중석 (출발 직선 옆)
      if (r.kerbs) {
        for (let k = 8; k < 60; k += 13) {
          const q = r.pts[k % r.pts.length];
          const qx = q.dz, qz = -q.dx, off = r.width / 2 + 14;
          const stand = new THREE.Group();
          for (let s = 0; s < 4; s++) {
            const step = new THREE.Mesh(new THREE.BoxGeometry(48, 1.4, 3), s % 2 ? standMat : crowdMat);
            step.position.set(0, s * 1.4 + 0.7, s * 3); stand.add(step);
          }
          const roof = new THREE.Mesh(new THREE.BoxGeometry(50, 0.4, 14), gateMat); roof.position.set(0, 9, 4.5); stand.add(roof);
          stand.position.set(q.x - qx * off, this.heightAt(q.x - qx * off, q.z - qz * off), q.z - qz * off);
          stand.lookAt(q.x, stand.position.y, q.z); stand.rotateY(Math.PI);
          stand.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
          g.add(stand);
          this.addCollider({ x: stand.position.x, z: stand.position.z, r: 16 });
        }
      }
      this.trackside.add(g);
    }
    // 가로등 (시내/고속도로)
    const lampPos = [];
    for (const [ri, r] of this.roads.entries()) {
      if (r.kind === 'circuit' && r.id !== 'city') continue;
      const step = r.kind === 'street' || r.id === 'city' ? 10 : 18;
      for (let i = 0; i < r.pts.length; i += step) {
        const p = r.pts[i]; const nx = p.dz, nz = -p.dx, o = r.width / 2 + 1.2;
        const s = (i / step) % 2 ? 1 : -1;
        const x = p.x + nx * o * s, z = p.z + nz * o * s;
        if (this.onRoadSurface(x, z, ri, i, 2.5)) continue; // 교차로 등 다른 도로 위면 생략
        lampPos.push([x, this.heightAt(x, z), z, Math.atan2(-nx * s, -nz * s)]);
      }
    }
    const pole = new THREE.CylinderGeometry(0.12, 0.16, 8, 6); pole.translate(0, 4, 0);
    const head = new THREE.BoxGeometry(0.5, 0.18, 1.6); head.translate(0, 8, 0.7);
    const pm = new THREE.InstancedMesh(pole, gateMat, lampPos.length);
    this.lampHeadMat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xffd9a0, emissiveIntensity: 0 });
    const hm = new THREE.InstancedMesh(head, this.lampHeadMat, lampPos.length);
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    lampPos.forEach(([x, y, z, a], i) => { q.setFromAxisAngle(up, a); mtx.compose(new THREE.Vector3(x, y, z), q, one); pm.setMatrixAt(i, mtx); hm.setMatrixAt(i, mtx); this.addCollider({ x, z, r: 0.3 }); });
    pm.computeBoundingSphere(); hm.computeBoundingSphere();
    this.trackside.add(pm, hm);
    this.scene.add(this.trackside);
  }

  // ---------- 나무 ----------
  buildTrees() {
    const rnd = mulberry32(99);
    const REG = 6, regSize = SIZE / REG;
    const buckets = []; for (let i = 0; i < REG * REG * 3; i++) buckets.push([]);
    const target = this.quality === 'low' ? 7000 : this.quality === 'medium' ? 14000 : 22000;
    let placed = 0;
    for (let i = 0; i < target * 6 && placed < target; i++) {
      const x = (rnd() - 0.5) * SIZE * 0.98, z = (rnd() - 0.5) * SIZE * 0.98;
      const y = this.heightAt(x, z);
      if (y < 2.5 || y > 320) continue;
      if (this.roadDistAt(x, z) < 5) continue;
      const dc = Math.hypot(x - CITY.x, z - CITY.z); if (dc < 860) continue;
      if (Math.hypot(x + 2200, z - 1700) < 560) continue; // 에어필드
      const dens = fbm(x / 700 + 9, z / 700, 3) + (Math.hypot(x - 1550, z + 850) < 900 ? 0.5 : 0) + smoothstep(-800, -1800, z) * 0.3;
      if (dens < 0.05 + rnd() * 0.25) continue;
      const nn = this.normalAt(x, z); if (nn.y < 0.78) continue;
      let type = y > 120 || z < -1100 || rnd() < 0.35 ? 0 : 1; // 0 침엽수 1 활엽수
      if (y < 7 && z > 1800) type = 2; // 해안 야자수
      const rx = Math.min(REG - 1, Math.floor((x + WORLD_HALF) / regSize)), rz = Math.min(REG - 1, Math.floor((z + WORLD_HALF) / regSize));
      const s = 0.7 + rnd() * 0.7;
      buckets[(rz * REG + rx) * 3 + type].push([x, y - 0.3, z, s, rnd() * Math.PI * 2]);
      this.addCollider({ x, z, r: 0.45 * s });
      placed++;
    }
    // 지오메트리
    const conifer = mergeGeoms([
      colorGeo(new THREE.CylinderGeometry(0.25, 0.35, 3, 5).translate(0, 1.5, 0), '#5a3d26'),
      colorGeo(new THREE.ConeGeometry(2.6, 5, 7).translate(0, 4.5, 0), '#24502a'),
      colorGeo(new THREE.ConeGeometry(2.0, 4.2, 7).translate(0, 7, 0), '#2b5d31'),
      colorGeo(new THREE.ConeGeometry(1.3, 3.4, 7).translate(0, 9.3, 0), '#316a37'),
    ]);
    const broad = mergeGeoms([
      colorGeo(new THREE.CylinderGeometry(0.3, 0.45, 4, 5).translate(0, 2, 0), '#5e4630'),
      colorGeo(new THREE.IcosahedronGeometry(3, 1).scale(1, 0.85, 1).translate(0, 6, 0), '#4c7d2e'),
      colorGeo(new THREE.IcosahedronGeometry(2.2, 1).translate(1.4, 7.2, 0.6), '#5b8d36'),
      colorGeo(new THREE.IcosahedronGeometry(2.0, 1).translate(-1.3, 5.6, -0.8), '#46742a'),
    ]);
    const palm = mergeGeoms([
      colorGeo(new THREE.CylinderGeometry(0.2, 0.32, 8, 6).translate(0, 4, 0).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.12, 0, 0, 0)), '#8a7055'),
      ...[0, 1, 2, 3, 4, 5].map(k => colorGeo(new THREE.ConeGeometry(0.6, 4.2, 4).rotateZ(Math.PI / 2.4).translate(1.8, 7.8, 0).rotateY(k * Math.PI / 3), '#3f7d33')),
    ]);
    const geos = [conifer, broad, palm];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.windTime;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 ip = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
        #else
          vec2 ip = vec2(0.0);
        #endif
        float hgt = max(0.0, position.y - 1.2);
        float gust = 0.55 + 0.45 * sin(uTime * 0.31 + ip.x * 0.004 + ip.y * 0.003);
        float sway = (sin(uTime * 1.25 + ip.x * 0.07 + ip.y * 0.05) * 0.7 + sin(uTime * 2.9 + ip.x * 0.13) * 0.3) * gust;
        transformed.x += sway * hgt * hgt * 0.0065;
        transformed.z += cos(uTime * 1.05 + ip.y * 0.06) * gust * hgt * hgt * 0.0035;
        transformed += normal * sin(uTime * 8.0 + position.x * 3.1 + position.y * 2.3 + ip.x) * 0.05 * step(2.6, position.y) * gust;`);
    };
    this.treeGroup = new THREE.Group();
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    buckets.forEach((list, bi) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geos[bi % 3], mat, list.length);
      list.forEach(([x, y, z, s, a], i) => {
        q.setFromAxisAngle(up, a); mtx.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * (0.85 + (i % 7) * 0.05), s));
        im.setMatrixAt(i, mtx); im.setColorAt(i, c.setHSL(0.25 + (i % 11) * 0.006, 0.3, 0.78 + (i % 5) * 0.05));
      });
      im.castShadow = this.quality !== 'low'; im.receiveShadow = false;
      im.computeBoundingSphere();
      this.treeGroup.add(im);
    });
    this.scene.add(this.treeGroup);
    // 바위
    const rocks = [];
    for (let i = 0; i < 2500; i++) {
      const x = (rnd() - 0.5) * SIZE, z = (rnd() - 0.5) * SIZE, y = this.heightAt(x, z);
      if (y < 30 || this.roadDistAt(x, z) < 8) continue;
      rocks.push([x, y, z, 1 + rnd() * 4]);
    }
    const rg = new THREE.DodecahedronGeometry(1, 0);
    const rm = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ color: 0x7a756d, roughness: 1, flatShading: true }), rocks.length);
    rocks.forEach(([x, y, z, s], i) => { q.setFromEuler(new THREE.Euler(i, i * 2, i * 3)); mtx.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s * 0.7, s * 1.2)); rm.setMatrixAt(i, mtx); if (s > 2.5) this.addCollider({ x, z, r: s * 0.8 }); });
    rm.computeBoundingSphere(); rm.castShadow = true;
    this.treeGroup.add(rm);
  }

  // ---------- 잔디 (GPU 인스턴싱, 플레이어 주변에서 끝없이 반복) ----------
  buildGrass() {
    const count = this.quality === 'high' ? 90000 : this.quality === 'medium' ? 45000 : 16000;
    const RAD = this.quality === 'low' ? 32 : 55;
    // 높이 + 잔디 밀도 텍스처
    const M1 = N + 1, data = new Float32Array(M1 * M1 * 2);
    for (let gz = 0; gz <= N; gz++) for (let gx = 0; gx <= N; gx++) {
      const k = gz * M1 + gx, h = this.h[k];
      const x = gx * CELL - WORLD_HALF, z = gz * CELL - WORLD_HALF;
      let d = 1;
      if (h < 2.2 || h > 170) d = 0;
      else if (this.roadD[k] < 1.8) d = 0;
      else if (Math.hypot(x - CITY.x, z - CITY.z) < 860 || Math.hypot(x + 2200, z - 1700) < 560) d = 0;
      else if (gx < N && gz < N && (Math.abs(this.h[k + 1] - h) > CELL * 0.55 || Math.abs(this.h[k + M1] - h) > CELL * 0.55)) d = 0;
      else if (z < -1300) d = 0.4; // 산악: 드문드문
      data[k * 2] = h; data[k * 2 + 1] = d;
    }
    const tex = new THREE.DataTexture(data, M1, M1, THREE.RGFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    // 풀잎 (2단 굽힘)
    const base = new THREE.BufferGeometry();
    base.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0], 3));
    base.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    base.setAttribute('color', new THREE.Float32BufferAttribute([0.2, 0.34, 0.07, 0.2, 0.34, 0.07, 0.36, 0.55, 0.12, 0.36, 0.55, 0.12, 0.66, 0.78, 0.3], 3));
    base.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    const geo = new THREE.InstancedBufferGeometry().copy(base);
    geo.instanceCount = count;
    const off = new Float32Array(count * 4), rnd = mulberry32(4242);
    for (let i = 0; i < count; i++) { off[i * 4] = (rnd() * 2 - 1) * RAD; off[i * 4 + 1] = (rnd() * 2 - 1) * RAD; off[i * 4 + 2] = rnd(); off[i * 4 + 3] = rnd(); }
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
    const u = this.grassU = { uTime: this.windTime, uCam: { value: new THREE.Vector3() }, uHD: { value: tex }, uRad: { value: RAD }, uN: { value: N }, uHalf: { value: WORLD_HALF }, uCell: { value: CELL } };
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = `uniform float uTime; uniform vec3 uCam; uniform sampler2D uHD; uniform float uRad, uN, uHalf, uCell;
        attribute vec4 aOff; varying float vFade;
        vec2 hd(vec2 w) {
          vec2 f = clamp((w + uHalf) / uCell, vec2(0.0), vec2(uN - 0.001)); ivec2 i = ivec2(floor(f)); vec2 t = fract(f);
          vec2 a = texelFetch(uHD, i, 0).rg, b = texelFetch(uHD, i + ivec2(1, 0), 0).rg, c = texelFetch(uHD, i + ivec2(0, 1), 0).rg, d = texelFetch(uHD, i + ivec2(1, 1), 0).rg;
          return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
        }
        ` + sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', `
          vec2 cam = uCam.xz;
          vec2 wp = cam + mod(aOff.xy - cam + uRad, 2.0 * uRad) - uRad;
          vec2 h = hd(wp);
          float patchN = 0.55 + 0.45 * sin(wp.x * 0.045 + sin(wp.y * 0.03) * 2.0) * sin(wp.y * 0.05 + 1.3);
          float dist = length(wp - cam);
          float keep = step(aOff.z, h.y * patchN) * (1.0 - smoothstep(uRad * 0.65, uRad, dist));
          float ht = (0.28 + 0.42 * aOff.w) * keep;
          float ang = aOff.w * 37.0;
          vec2 dir = vec2(cos(ang), sin(ang));
          float gust = 0.6 + 0.4 * sin(uTime * 0.4 + wp.x * 0.01);
          float bend = (sin(uTime * 2.2 + wp.x * 0.21 + wp.y * 0.17) * 0.6 + sin(uTime * 4.7 + wp.y * 0.5) * 0.15) * gust;
          float py = position.y * position.y;
          vec3 transformed = vec3(wp.x + dir.x * position.x * 0.13 * keep + bend * py * ht * 0.45,
                                  h.x + position.y * ht - 0.03,
                                  wp.y + dir.y * position.x * 0.13 * keep + bend * py * ht * 0.2);
          vFade = keep;`);
      sh.fragmentShader = 'varying float vFade;\n' + sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;').replace('#include <dithering_fragment>', '#include <dithering_fragment>\n if (vFade < 0.01) discard;');
    };
    const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false; mesh.receiveShadow = this.quality === 'high';
    this.grass = mesh; this.scene.add(mesh);
  }

  // ---------- 물 ----------
  buildWater() {
    const nTex = makeWaterNormal();
    nTex.wrapS = nTex.wrapT = THREE.RepeatWrapping; nTex.repeat.set(400, 400);
    this.waterMat = new THREE.MeshPhysicalMaterial({ color: 0x0d4a63, roughness: 0.08, metalness: 0.0, normalMap: nTex,
      normalScale: new THREE.Vector2(0.35, 0.35), transparent: true, opacity: 0.88, clearcoat: 1, clearcoatRoughness: 0.1 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 3, SIZE * 3), this.waterMat);
    water.rotation.x = -Math.PI / 2; water.position.y = SEA; water.receiveShadow = true;
    this.water = water;
    this.scene.add(water);
  }

  // ---------- 하늘/조명 ----------
  buildSky() {
    const sky = new Sky(); sky.scale.setScalar(20000);
    const u = sky.material.uniforms;
    u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.85;
    this.sky = sky; this.scene.add(sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = this.quality !== 'low';
    const ss = this.quality === 'high' ? 4096 : 2048;
    this.sun.shadow.mapSize.set(ss, ss);
    const sc = this.sun.shadow.camera; sc.left = -110; sc.right = 110; sc.top = 110; sc.bottom = -110; sc.near = 1; sc.far = 1200;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x4a4030, 0.6);
    this.scene.add(this.hemi);
    this.scene.fog = new THREE.FogExp2(0xbfd0e0, 0.00028);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.skyScene = new THREE.Scene();
    this.skyForEnv = new Sky(); this.skyForEnv.scale.setScalar(1000); this.skyScene.add(this.skyForEnv);
    // 구름
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), new THREE.MeshBasicMaterial({ map: makeCloudTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0.85 }));
    cloud.rotation.x = Math.PI / 2; cloud.position.y = 1100; this.cloud = cloud; this.scene.add(cloud);
    if (this.quality !== 'low') {
      const glow = (size, stops) => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(c); return t; };
      const t0 = glow(256, [[0, 'rgba(255,255,240,1)'], [0.12, 'rgba(255,240,200,0.8)'], [0.4, 'rgba(255,200,120,0.12)'], [1, 'rgba(255,180,100,0)']]);
      const t1 = glow(64, [[0, 'rgba(255,255,255,0.0)'], [0.6, 'rgba(180,220,255,0.18)'], [0.8, 'rgba(255,220,180,0.25)'], [1, 'rgba(255,200,150,0)']]);
      const t2 = glow(64, [[0, 'rgba(255,230,190,0.35)'], [1, 'rgba(255,200,150,0)']]);
      this.flareLight = new THREE.PointLight(0xffffff, 0, 1);
      const lf = new Lensflare();
      lf.addElement(new LensflareElement(t0, 420, 0, new THREE.Color(1, 0.95, 0.85)));
      lf.addElement(new LensflareElement(t1, 90, 0.35));
      lf.addElement(new LensflareElement(t2, 50, 0.55));
      lf.addElement(new LensflareElement(t1, 160, 0.8));
      lf.addElement(new LensflareElement(t2, 70, 1.0));
      this.flareLight.add(lf); this.lensflare = lf; this.scene.add(this.flareLight);
    }
    this.setTimeOfDay(this.time);
  }

  setTimeOfDay(t) {
    this.time = t;
    // t: 0=자정, 0.25=일출, 0.5=정오, 0.75=일몰
    const elev = Math.sin((t - 0.25) * Math.PI * 2) * 70; // 도
    const az = 200 + (t - 0.5) * 180;
    const phi = THREE.MathUtils.degToRad(90 - Math.max(elev, -8)), theta = THREE.MathUtils.degToRad(az);
    this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, phi, theta);
    for (const s of [this.sky, this.skyForEnv]) s.material.uniforms.sunPosition.value.copy(this.sunDir);
    const day = smoothstep(-6, 12, elev);
    this.nightFactor = 1 - day;
    const warm = smoothstep(25, 2, elev) * day;
    // 밤에는 달빛(푸른 약한 직사광)으로 전환
    this.sun.intensity = 3.2 * day + (1 - day) * 0.5;
    if (day > 0.02) this.sun.color.setRGB(1, lerp(0.97, 0.62, warm), lerp(0.92, 0.38, warm)).lerp(new THREE.Color(0.55, 0.65, 1), 1 - day);
    else this.sun.color.setRGB(0.55, 0.65, 1);
    if (elev < -4) this.sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(40), theta + Math.PI);
    this.hemi.intensity = lerp(0.45, 0.65, day);
    this.hemi.color.setRGB(lerp(0.35, 0.75, day), lerp(0.42, 0.85, day), lerp(0.7, 1, day));
    this.hemi.groundColor.setRGB(lerp(0.08, 0.29, day), lerp(0.08, 0.25, day), lerp(0.12, 0.19, day));
    const fogC = new THREE.Color().setRGB(lerp(0.03, 0.75, day), lerp(0.04, 0.8, day) - warm * 0.12, lerp(0.08, 0.88, day) - warm * 0.3);
    this.scene.fog.color.copy(fogC);
    this.renderer.toneMappingExposure = lerp(0.95, 0.5, day);
    for (const m of this.buildingMats || []) m.emissiveIntensity = this.nightFactor * 1.1;
    if (this.lampHeadMat) this.lampHeadMat.emissiveIntensity = this.nightFactor * 3;
    if (this.cloud) this.cloud.material.color.setScalar(lerp(0.04, 1, day));
    // 환경맵 갱신
    if (this.envRT) this.envRT.dispose();
    this.skyForEnv.material.uniforms.turbidity.value = 4;
    this.envRT = this.pmrem.fromScene(this.skyScene, 0, 0.1, 2000);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = lerp(0.25, 0.9, day);
  }

  update(dt, focus) {
    // 그림자 카메라를 플레이어 주변으로
    const d = this.sunDir;
    this.sun.position.set(focus.x + d.x * 500, focus.y + Math.max(d.y, 0.15) * 500, focus.z + d.z * 500);
    this.sun.target.position.copy(focus);
    this.waveT = (this.waveT || 0) + dt * 0.004;
    // 물/구름 평면은 플레이어를 따라다니되 텍스처는 월드에 고정
    const wx = Math.round(focus.x / 45) * 45, wz = Math.round(focus.z / 45) * 45;
    this.water.position.x = wx; this.water.position.z = wz;
    this.water.material.normalMap.offset.set(wx / 45 + this.waveT, -wz / 45 + this.waveT * 0.7);
    this.windTime.value += dt;
    if (this.grassU) this.grassU.uCam.value.copy(focus);
    // 구름이 천천히 흘러감
    this.cloudT = (this.cloudT || 0) + dt;
    this.cloud.position.x = Math.sin(this.cloudT * 0.0012) * 1800; this.cloud.position.z = Math.cos(this.cloudT * 0.0009) * 900;
    if (this.flareLight) {
      this.flareLight.position.set(focus.x + d.x * 6000, focus.y + d.y * 6000, focus.z + d.z * 6000);
      this.lensflare.visible = d.y > 0.02;
    }

  }

  // ---------- 미니맵 ----------
  buildMinimap() {
    const S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = Math.floor(y * N / S) * (N + 1) + Math.floor(x * N / S);
      const h = this.h[k]; const o = (y * S + x) * 4;
      if (h < 0) { img.data[o] = 20; img.data[o + 1] = 60; img.data[o + 2] = 95; }
      else if (h > 250) { img.data[o] = 200; img.data[o + 1] = 205; img.data[o + 2] = 210; }
      else { const v = clamp(h / 250, 0, 1); img.data[o] = 45 + v * 70; img.data[o + 1] = 75 + v * 40; img.data[o + 2] = 45 + v * 40; }
      img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const toM = v => (v + WORLD_HALF) / SIZE * S;
    for (const r of this.roads) {
      g.strokeStyle = r.kind === 'circuit' ? '#ffffff' : r.kind === 'highway' ? '#e8d27a' : '#cfcfcf';
      g.lineWidth = r.kind === 'circuit' ? 3 : 2;
      g.beginPath();
      r.pts.forEach((p, i) => i ? g.lineTo(toM(p.x), toM(p.z)) : g.moveTo(toM(p.x), toM(p.z)));
      if (r.closed) g.closePath();
      g.stroke();
    }
    this.minimapCanvas = cv; this.toMap = toM;
  }
}

// ---------- 텍스처 생성 ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function makeGroundTexture() {
  const [c, g] = canvas(256, 256);
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const n = 0.5 + 0.5 * fbm(x / 16, y / 16, 4); const r = Math.random() * 0.12;
    const v = 200 + n * 45 + r * 80 - 40; const o = (y * 256 + x) * 4;
    img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v * 0.97; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeRoadTexture({ kerbs, center }) {
  const [c, g] = canvas(256, 512);
  const img = g.createImageData(256, 512);
  for (let i = 0; i < 256 * 512; i++) { const v = 52 + Math.random() * 30; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v + 2; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  // 타이어 자국 (라인)
  g.fillStyle = 'rgba(20,20,20,0.18)'; g.fillRect(70, 0, 30, 512); g.fillRect(156, 0, 30, 512);
  g.fillStyle = '#e8e8e8'; g.fillRect(14, 0, 5, 512); g.fillRect(237, 0, 5, 512);
  if (kerbs) {
    for (let y = 0; y < 512; y += 64) {
      g.fillStyle = '#d01818'; g.fillRect(0, y, 13, 32); g.fillRect(243, y, 13, 32);
      g.fillStyle = '#f2f2f2'; g.fillRect(0, y + 32, 13, 32); g.fillRect(243, y + 32, 13, 32);
    }
  }
  if (center) {
    g.fillStyle = center === 'yellow' ? '#e2b81c' : '#e8e8e8';
    if (center === 'yellow') { g.fillRect(122, 0, 4, 512); g.fillRect(130, 0, 4, 512); }
    else for (let y = 0; y < 512; y += 128) g.fillRect(126, y, 5, 70);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeBuildingTexture(style) {
  // 타일 하나 = 가로 16m x 세로 8m (4열 x 2층). 512x512
  const S = 512, [c, g] = canvas(S, S), [ce, ge] = canvas(S, S), [cr, gr] = canvas(S, S);
  ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
  const lit = () => { ge.fillStyle = `rgb(${200 + Math.random() * 55},${165 + Math.random() * 65},${100 + Math.random() * 70})`; };
  if (style === 6) {
    // 1층 상가: 쇼윈도 + 간판
    g.fillStyle = '#3c3f44'; g.fillRect(0, 0, S, S);
    gr.fillStyle = '#b0b0b0'; gr.fillRect(0, 0, S, S);
    for (let k = 0; k < 2; k++) {
      const x = 8 + k * 256;
      const hue = Math.floor(Math.random() * 360);
      g.fillStyle = `hsl(${hue},65%,45%)`; g.fillRect(x, 20, 240, 70);
      g.fillStyle = '#fff'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center';
      g.fillText(['CAFE', 'PIZZA', 'SHOP', 'BANK', 'MART', 'BAR', 'HOTEL', 'MOTORS'][Math.floor(Math.random() * 8)], x + 120, 70);
      ge.fillStyle = `hsl(${hue},80%,55%)`; ge.fillRect(x, 20, 240, 70);
      const grd = g.createLinearGradient(0, 110, 0, 500); grd.addColorStop(0, '#5a7088'); grd.addColorStop(1, '#1a2430');
      g.fillStyle = grd; g.fillRect(x + 6, 110, 228, 390);
      gr.fillStyle = '#151515'; gr.fillRect(x + 6, 110, 228, 390);
      g.fillStyle = '#25282c'; g.fillRect(x + 116, 110, 8, 390); g.fillRect(x + 6, 300, 228, 6);
      ge.fillStyle = '#ffdca0'; ge.fillRect(x + 6, 110, 228, 390); ge.fillStyle = '#000'; ge.fillRect(x + 116, 110, 8, 390);
    }
  } else {
    const pal = [
      ['#8d96a3', '#1b2836', '#2e4a66', '#6d7580'], ['#b9a487', '#232220', '#3d3a35', '#9a876c'], ['#1d2630', '#0d1722', '#3a5e80', '#141b22'],
      ['#e2e2df', '#1d2833', '#4d6d8d', '#c6c6c2'], ['#26403f', '#0b1d1f', '#3e8a8a', '#1a2c2c'], ['#8a4a3a', '#1e1a18', '#3b3633', '#6e3a2c'],
    ][style];
    const glass = style === 2 || style === 4;
    g.fillStyle = pal[0]; g.fillRect(0, 0, S, S);
    gr.fillStyle = glass ? '#3a3a3a' : '#c8c8c8'; gr.fillRect(0, 0, S, S);
    for (let fl = 0; fl < 2; fl++) for (let col = 0; col < 4; col++) {
      let x = col * 128, y = fl * 256, w = 128, h = 256;
      if (glass) { x += 3; y += 3; w -= 6; h -= 30; }
      else if (style === 3) { x += 0; y += 70; w = 128; h = 120; }
      else { x += 18; y += 46; w -= 36; h -= 92; }
      const grd = g.createLinearGradient(x, y, x + w * 0.6, y + h);
      grd.addColorStop(0, pal[2]); grd.addColorStop(1, pal[1]);
      g.fillStyle = grd; g.fillRect(x, y, w, h);
      gr.fillStyle = '#121212'; gr.fillRect(x, y, w, h);
      // 반사 하이라이트·블라인드
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, y, w, h * 0.12);
      if (Math.random() < 0.35) { g.fillStyle = 'rgba(220,215,200,0.35)'; g.fillRect(x, y, w, h * (0.2 + Math.random() * 0.5)); }
      // 멀리언(창틀)
      g.fillStyle = pal[3];
      g.fillRect(x + w / 2 - 2, y, 4, h);
      if (!glass) { g.fillRect(x, y + h * 0.3, w, 3); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - 4, y + h, w + 8, 6); }
      if (Math.random() < 0.32) { lit(); ge.fillRect(x, y, w, h); ge.fillStyle = '#000'; ge.fillRect(x + w / 2 - 2, y, 4, h); }
    }
    // 층 슬래브 라인
    g.fillStyle = glass ? '#0a0e12' : 'rgba(0,0,0,0.18)';
    for (let fl = 0; fl < 2; fl++) g.fillRect(0, fl * 256 + 250, S, 6);
  }
  g.fillStyle = '#3a3d42'; g.fillRect(0, 0, 16, 16); // 지붕 색 (uv 0.01~0.02)
  ge.fillStyle = '#000'; ge.fillRect(0, 0, 16, 16);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const e = new THREE.CanvasTexture(ce); e.wrapS = e.wrapT = THREE.RepeatWrapping; e.colorSpace = THREE.SRGBColorSpace;
  const r = new THREE.CanvasTexture(cr); r.wrapS = r.wrapT = THREE.RepeatWrapping;
  return { map: t, emissive: e, rough: r };
}
function makeCheckerTexture() {
  const [c, g] = canvas(256, 32);
  for (let x = 0; x < 32; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 8, y * 8, 8, 8); }
  g.fillStyle = 'rgba(200,20,30,0.95)'; g.fillRect(88, 4, 80, 24);
  g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText('RACING WORLD', 128, 23);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeCrowdTexture() {
  const [c, g] = canvas(256, 32);
  g.fillStyle = '#3a3f46'; g.fillRect(0, 0, 256, 32);
  for (let i = 0; i < 300; i++) { g.fillStyle = `hsl(${Math.random() * 360},60%,${40 + Math.random() * 30}%)`; g.fillRect(Math.random() * 256, Math.random() * 28, 3, 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeWaterNormal() {
  const S = 256, [c, g] = canvas(S, S); const img = g.createImageData(S, S);
  const hh = (x, y) => fbm(x / 24, y / 24, 3) + 0.5 * Math.sin((x + y) / 9);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = hh(x + 1, y) - hh(x - 1, y), dy = hh(x, y + 1) - hh(x, y - 1);
    const o = (y * S + x) * 4; img.data[o] = 128 + dx * 160; img.data[o + 1] = 128 + dy * 160; img.data[o + 2] = 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); return new THREE.CanvasTexture(c);
}
function makeCloudTexture() {
  const S = 1024, [c, g] = canvas(S, S); const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / 70 + 3, y / 70 - 8, 5) + fbm(x / 18, y / 18, 2) * 0.15;
    const edge = smoothstep(0, 120, Math.min(x, y, S - x, S - y));
    const v = smoothstep(0.12, 0.55, n) * edge;
    const o = (y * S + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = v * 230;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function colorGeo(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(hex), n = g.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
export function mergeGeoms(list) {
  let total = 0; for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}
