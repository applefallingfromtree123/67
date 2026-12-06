// 서킷 10개 + 고속도로 + 시내 도로 정의
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

export const WORLD_HALF = 3000; // 6km x 6km 맵

export const CIRCUITS = [
  { id: 'gp', name: 'RW 그랑프리 서킷', desc: '고속 직선과 헤어핀이 조화로운 정통 레이싱 서킷', cx: -1300, cz: 500, R: 450, harm: [[2, 0.22, 0.3], [3, 0.16, 1.1], [5, 0.07, 2.0]], laps: 3, width: 16, kerbs: true },
  { id: 'city', name: '다운타운 스트리트', desc: '빌딩 숲 사이를 질주하는 시가지 서킷', cx: 300, cz: 300, rect: [430, 290, 70], laps: 3, width: 14, kerbs: true },
  { id: 'coast', name: '코스탈 하이웨이', desc: '해안선을 따라 달리는 초고속 루프', cx: 1500, cz: 1650, R: 620, sx: 1.35, sz: 0.68, harm: [[2, 0.1, 0.5], [3, 0.12, 2.2]], laps: 2, width: 16 },
  { id: 'alpine', name: '알파인 패스', desc: '눈 덮인 산악 고갯길 - 고저차와 연속 코너', cx: -1500, cz: -2100, R: 520, harm: [[3, 0.18, 0.1], [4, 0.1, 1.4], [6, 0.08, 0.7], [7, 0.05, 0.2]], laps: 2, width: 12 },
  { id: 'forest', name: '포레스트 링', desc: '울창한 숲속을 가르는 테크니컬 코스', cx: 1550, cz: -850, R: 520, harm: [[2, 0.15, 2.4], [3, 0.12, 0.3], [5, 0.08, 1.7]], laps: 2, width: 13 },
  { id: 'lake', name: '레이크 루프', desc: '호숫가를 도는 플로우 코스', cx: -2200, cz: -700, R: 420, harm: [[2, 0.18, 1.0], [3, 0.1, 0.4]], laps: 3, width: 14 },
  { id: 'canyon', name: '캐니언 드리프트', desc: '드리프트 성지 - 연속 헤어핀', cx: 100, cz: -1500, R: 400, harm: [[3, 0.15, 0.9], [5, 0.12, 0.2], [7, 0.06, 1.3]], laps: 3, width: 13, kerbs: true },
  { id: 'airfield', name: '에어필드 스프린트', desc: '활주로를 개조한 초고속 서킷', cx: -2200, cz: 1700, rect: [480, 240, 110], laps: 3, width: 20, kerbs: true },
  { id: 'vineyard', name: '바인야드 투어', desc: '포도밭 언덕을 오르내리는 로드 코스', cx: 2150, cz: 300, R: 480, harm: [[2, 0.2, 1.9], [4, 0.1, 0.6], [5, 0.06, 2.6]], laps: 2, width: 13 },
  { id: 'oval', name: '선셋 오벌', desc: '해질녘 바닷가 고속 오벌 트랙', cx: -200, cz: 1950, oval: [650, 260], laps: 4, width: 22, kerbs: true },
];

function circuitControlPoints(c) {
  const pts = [];
  if (c.rect) {
    const [hx, hz, r] = c.rect;
    // 둥근 직사각형
    const corners = [[hx - r, hz - r, 0], [-(hx - r), hz - r, Math.PI / 2], [-(hx - r), -(hz - r), Math.PI], [hx - r, -(hz - r), Math.PI * 1.5]];
    for (const [ox, oz, a0] of corners) {
      for (let k = 0; k <= 3; k++) { const a = a0 + (k / 3) * Math.PI / 2; pts.push([c.cx + ox + Math.cos(a) * r, c.cz + oz + Math.sin(a) * r]); }
    }
    return pts;
  }
  if (c.oval) {
    const [hx, hz] = c.oval; const r = hz;
    for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI; pts.push([c.cx + (hx - r) + Math.cos(a) * r, c.cz + Math.sin(a) * r]); }
    for (let k = 0; k <= 6; k++) { const a = Math.PI / 2 + (k / 6) * Math.PI; pts.push([c.cx - (hx - r) + Math.cos(a) * r, c.cz + Math.sin(a) * r]); }
    return pts;
  }
  const M = 28;
  for (let k = 0; k < M; k++) {
    const t = (k / M) * Math.PI * 2;
    let r = 1;
    for (const [n, a, ph] of c.harm) r += a * Math.sin(n * t + ph);
    r *= c.R;
    pts.push([c.cx + Math.cos(t) * r * (c.sx || 1), c.cz + Math.sin(t) * r * (c.sz || 1)]);
  }
  return pts;
}

function sampleCurve(pts2, closed, spacing = 4) {
  const curve = new THREE.CatmullRomCurve3(pts2.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal', 0.5);
  const len = curve.getLength();
  const n = Math.max(8, Math.round(len / spacing));
  const sp = curve.getSpacedPoints(n);
  if (closed) sp.pop(); // 마지막 점 = 첫 점
  return { pts: sp.map(v => ({ x: v.x, z: v.z })), len };
}

export function buildRoadLayout() {
  const roads = [];
  for (const c of CIRCUITS) {
    const s = sampleCurve(circuitControlPoints(c), true);
    roads.push({ id: c.id, name: c.name, kind: 'circuit', closed: true, width: c.width, kerbs: !!c.kerbs, pts: s.pts, len: s.len, circuit: c });
  }
  // 고속도로: 서킷 중심들의 최소신장트리 + 추가 연결
  const n = CIRCUITS.length;
  const edges = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = CIRCUITS[i], b = CIRCUITS[j];
    edges.push([Math.hypot(a.cx - b.cx, a.cz - b.cz), i, j]);
  }
  edges.sort((a, b) => a[0] - b[0]);
  const parent = [...Array(n).keys()];
  const find = x => parent[x] === x ? x : (parent[x] = find(parent[x]));
  const chosen = [];
  for (const e of edges) { const a = find(e[1]), b = find(e[2]); if (a !== b) { parent[a] = b; chosen.push(e); } }
  // 추가 순환 연결 몇 개
  const extra = edges.filter(e => !chosen.includes(e)).slice(0, 4);
  const rnd = mulberry32(42);
  for (const [, i, j] of [...chosen, ...extra]) {
    const A = roads[i].pts, B = roads[j].pts;
    // 가장 가까운 두 점
    let best = 1e18, ia = 0, ib = 0;
    for (let p = 0; p < A.length; p += 3) for (let q = 0; q < B.length; q += 3) {
      const d = (A[p].x - B[q].x) ** 2 + (A[p].z - B[q].z) ** 2;
      if (d < best) { best = d; ia = p; ib = q; }
    }
    const a = A[ia], b = B[ib];
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    if (L < 60) continue;
    const nx = -dz / L, nz = dx / L;
    const cps = [[a.x, a.z]];
    const segs = Math.max(2, Math.round(L / 450));
    for (let k = 1; k < segs; k++) {
      const t = k / segs, off = (rnd() - 0.5) * L * 0.25;
      cps.push([a.x + dx * t + nx * off, a.z + dz * t + nz * off]);
    }
    cps.push([b.x, b.z]);
    const s = sampleCurve(cps, false);
    roads.push({ id: `hw_${i}_${j}`, name: `${CIRCUITS[i].name} ↔ ${CIRCUITS[j].name} 하이웨이`, kind: 'highway', closed: false, width: 12, pts: s.pts, len: s.len,
      join: [{ road: i, idx: ia }, { road: j, idx: ib }] });
  }
  // 시내 격자 도로
  const C = CIRCUITS[1];
  for (const off of [-200, 0, 200]) {
    for (const vert of [false, true]) {
      const cps = vert
        ? [[C.cx + off, C.cz - 700], [C.cx + off, C.cz - 250], [C.cx + off, C.cz + 250], [C.cx + off, C.cz + 700]]
        : [[C.cx - 850, C.cz + off * 0.7], [C.cx - 300, C.cz + off * 0.7], [C.cx + 300, C.cz + off * 0.7], [C.cx + 850, C.cz + off * 0.7]];
      const s = sampleCurve(cps, false);
      roads.push({ id: `st_${vert ? 'v' : 'h'}${off}`, name: '다운타운 거리', kind: 'street', closed: false, width: 12, pts: s.pts, len: s.len });
    }
  }
  return roads;
}

// 이벤트 위치 정의 (월드 생성 후 채워짐)
export const SPEED_TRAP_COUNT = 6;
export const DRIFT_ZONES = [
  { road: 'canyon', from: 0.05, to: 0.45, name: '캐니언 헤어핀 드리프트 존' },
  { road: 'alpine', from: 0.3, to: 0.7, name: '알파인 드리프트 존' },
  { road: 'forest', from: 0.55, to: 0.95, name: '포레스트 드리프트 존' },
];
