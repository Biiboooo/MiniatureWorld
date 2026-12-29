// 场景动态人物（人群）系统
// 程序化低模角色 + 状态机（入场 / 点餐 / 进门 / 入座 / 起身 / 离座 / 出门 / 离场消失）
// 路网寻路（外墙-广场-室内）+ 圆/矩形障碍碰撞 + 角色间软排斥 + 与正门控制器联动自动开门
import * as THREE from 'three';
import { roundedBoxGeo } from './helpers.js';

/* ------------------------------- 小工具 ------------------------------- */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
function angDelta(from, to) {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 折线路径（楼梯）：累计水平距离 + 按距离采样 / 投影
function makePolyline(pts) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push(l);
    total += l;
  }
  return { pts, segs, total };
}
function samplePolyline(pl, d) {
  const pts = pl.pts;
  let rem = Math.max(0, d);
  for (let i = 0; i < pl.segs.length; i++) {
    const l = pl.segs[i];
    if (rem <= l || i === pl.segs.length - 1) {
      const t = l > 1e-6 ? Math.min(1, rem / l) : 1;
      const a = pts[i], b = pts[i + 1];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    }
    rem -= l;
  }
  const last = pts[pts.length - 1];
  return last.slice();
}
function projectPolyline(pl, x, z) {
  let best = 0, bd = Infinity, acc = 0;
  for (let i = 0; i < pl.segs.length; i++) {
    const a = pl.pts[i], b = pl.pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
    const px = a[0] + dx * t, pz = a[1] + dz * t;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < bd) { bd = d; best = acc + pl.segs[i] * t; }
    acc += pl.segs[i];
  }
  return best;
}
// 折线上距 (x,z) 最近的点 [px, pz, s]
function nearestOnPolyline(pl, x, z) {
  let best = [pl.pts[0][0], pl.pts[0][1], 0], bd = Infinity, acc = 0;
  for (let i = 0; i < pl.segs.length; i++) {
    const a = pl.pts[i], b = pl.pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
    const px = a[0] + dx * t, pz = a[1] + dz * t;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < bd) { bd = d; best = [px, pz, acc + pl.segs[i] * t]; }
    acc += pl.segs[i];
  }
  return best;
}

/* ------------------------------- 路网 ------------------------------- */
// 地图边界出入口（人行道边缘，角色由此进入 / 离开并消失）
const BOUNDARY = ['FL', 'FR', 'RF', 'RB', 'LF', 'LB', 'BL', 'BR'];

const EXT_NODES = {
  // 边界
  FL: [-4.2, 8.80], FR: [6.2, 8.80], RF: [10.15, 4.85], RB: [10.15, -4.0],
  LF: [-10.15, 4.85], LB: [-10.15, -4.0], BL: [-6.2, -8.80], BR: [4.6, -8.80],
  // 广场步道
  FL1: [-4.2, 7.15], FL2: [-4.2, 5.10], WL: [-6.0, 4.25], LLT: [-8.35, 4.25],
  LBM: [-8.35, -4.0], LLB: [-8.35, -6.5],
  DO: [-3.9, 4.55], HUB: [0.55, 4.95], CTR1: [0.45, 3.75], CTR2: [1.55, 3.75],
  FR3: [2.6, 5.0], FR4: [4.9, 5.0],
  R0: [6.35, 4.9], R1: [6.35, 1.6], R2: [6.35, -0.4], R3: [6.35, -3.0], R4: [6.35, -4.0], R5: [6.35, -5.9],
  BKR: [4.6, -7.05], BKC: [-0.8, -7.05], BKL: [-6.2, -7.05],
  // 广场长椅：椅前站位与支路（长椅面向 -x）
  BR1: [7.50, -1.70], BR2: [7.50, 2.45],
  B1: [8.20, -2.02], B2: [8.20, -1.38], B3: [8.20, 2.13], B4: [8.20, 2.77],
};
const EXT_EDGES = [
  ['FL', 'FL1'], ['FL1', 'FL2'], ['FL2', 'DO'], ['FL2', 'WL'], ['WL', 'LLT'], ['LLT', 'LF'], ['LLT', 'LBM'],
  ['LBM', 'LB'], ['LBM', 'LLB'], ['LLB', 'BKL'], ['BKL', 'BL'], ['BKL', 'BKC'], ['BKC', 'BKR'], ['BKR', 'BR'],
  ['BKR', 'R5'], ['R5', 'R4'], ['R4', 'R3'], ['R4', 'RB'], ['R3', 'R2'], ['R2', 'R1'], ['R1', 'R0'],
  ['R0', 'RF'], ['R0', 'FR4'], ['R0', 'FR'], ['FR4', 'FR3'], ['FR3', 'HUB'], ['HUB', 'DO'],
  ['HUB', 'CTR1'], ['HUB', 'CTR2'],
  ['R2', 'BR1'], ['R3', 'BR1'], ['BR1', 'B1'], ['BR1', 'B2'],
  ['R1', 'BR2'], ['R0', 'BR2'], ['BR2', 'B3'], ['BR2', 'B4'],
];

// 室内路网骨架（座位叶节点在运行时按实际空座位补上）
// DIN 取门内偏侧一点，与门洞中线上的穿门终点错开，避免进出角色在门口顶牛
// G0..GSB 为通往楼梯起步点的右侧走道（沿隔断矮墙右侧，避开圆桌/卡座）
const INT_BASE_NODES = {
  DIN: [-3.55, 1.85], D1: [-3.35, 1.55], D2: [-4.55, 1.15], AT: [-5.02, 0.84],
  A1: [-5.05, 0.30], A2: [-5.05, -0.60], A3: [-5.05, -1.30], A4: [-5.05, -2.30], A5: [-5.05, -3.30],
  G0: [-1.95, 1.35], G1: [-1.55, 0.30], G2: [-1.45, -1.30], G3: [-1.40, -3.00], G4: [-1.25, -4.70], GSB: [-0.50, -5.35],
};
// 穿门终点（门洞中线，室内侧 / 室外侧）
const DOOR_IN = [-3.90, 2.30];
const INT_BASE_EDGES = [
  ['DIN', 'D1'], ['D1', 'D2'], ['D2', 'AT'], ['AT', 'A1'], ['A1', 'A2'], ['A2', 'A3'], ['A3', 'A4'], ['A4', 'A5'],
  ['DIN', 'G0'], ['G0', 'G1'], ['G1', 'G2'], ['G2', 'G3'], ['G3', 'G4'], ['G4', 'GSB'],
];
// 空座位按此顺序接入室内路网（C1..C6）
const SEAT_LINKS = [['C1', 'A1'], ['C2', 'A1'], ['C3', 'A3'], ['C4', 'A4'], ['C5', 'A5'], ['C6', 'A2']];

// 兜底座位（与 building.js 一层圆桌空椅一致；正常从 interior-ground.userData.crowdSeats 读取）
const FALLBACK_SEATS = [
  [-5.62, 0.62, 0], [-6.08, 0.25, Math.PI], [-6.08, -1.35, 0],
  [-6.08, -1.85, Math.PI], [-6.08, -3.45, 0], [-4.69, -0.30, Math.PI / 2],
];

// 自动门等待队列的站位（错开到门洞两侧，避免堵住穿门路径；0 号为当前可通行者）
const DOOR_SLOTS = {
  out: [[-3.10, 4.75], [-4.70, 4.80], [-2.55, 4.90], [-3.90, 5.35]],
  in: [[-3.15, 2.12], [-4.70, 2.12], [-4.85, 1.60]],
};

/* ------------------------------- 二层 / 长椅可坐座位 ------------------------------- */
// 二层地面标高、可通行范围
const UP_Y = 4.98;
const UPPER_BOUNDS = { x0: -7.05, x1: 3.88, z0: -5.82, z1: 2.70 };
// 二层座位（x,z 为椅子中心，rotY 面向桌心；node 为椅外入座起点，也作为二层路网起终点）
const UPPER_SEATS = [
  { id: 'U1', x: 1.97, z: 1.99, rotY: 3.842, node: [2.32, 2.41] },
  { id: 'U2', x: 2.00, z: -1.96, rotY: 3.892, node: [2.37, -1.56] },
  { id: 'U3', x: -0.19, z: -2.98, rotY: 5.042, node: [0.33, -3.16] },
  { id: 'U4', x: -2.11, z: 1.20, rotY: 5.092, node: [-1.60, 1.00] },
  { id: 'U5', x: -5.10, z: 0.70, rotY: 6.742, node: [-5.35, 0.21] },
  { id: 'U6', x: -3.82, z: -1.25, rotY: 5.142, node: [-3.32, -1.48] },
];
// 二层取餐台前停留点（面向取餐台 -z）
const UPPER_STAY_SPOTS = [
  { id: 'UCTR1', x: -5.60, z: -4.30, faceYaw: Math.PI },
  { id: 'UCTR2', x: -3.90, z: -4.30, faceYaw: Math.PI },
];
// 广场长椅座位（长椅 x≈8.86，面向 -x；node 为椅前站位，避开长椅矩形）
const BENCH_SEATS = [
  { id: 'B1', x: 8.86, z: -2.02, rotY: -Math.PI / 2, node: [8.20, -2.02] },
  { id: 'B2', x: 8.86, z: -1.38, rotY: -Math.PI / 2, node: [8.20, -1.38] },
  { id: 'B3', x: 8.86, z: 2.13, rotY: -Math.PI / 2, node: [8.20, 2.13] },
  { id: 'B4', x: 8.86, z: 2.77, rotY: -Math.PI / 2, node: [8.20, 2.77] },
];
// 上下楼梯折线（水平沿踏步走，y 沿坡度插值；下段沿后墙 +X，平台转身，上段沿右墙 +Z）
const STAIR_UP_PATH = makePolyline([
  [-0.50, -5.35, 1.30],
  [0.05, -5.375, 1.30],
  [2.78, -5.375, 3.324],
  [3.28, -5.05, 3.324],
  [3.33, -3.92, 3.324],
  [3.33, -1.79, UP_Y],
  [3.28, -1.25, UP_Y],
]);
const STAIR_DOWN_PATH = makePolyline(STAIR_UP_PATH.pts.slice().reverse());
// 楼梯占用时的等候位（分别让开上端落脚点 UTOP 与下端落脚点 GSB，避免落地瞬间重叠）
const STAIR_WAIT_UP = [-1.05, -5.15];
const STAIR_WAIT_DOWN = [3.64, -1.06];

/* ------------------------------- 障碍 ------------------------------- */
// 圆障碍 [x, z, r]：室内圆桌 / 卡座桌 / 点餐区工作 NPC / 广场盆栽、垃圾桶、灌木
const CIRCLES = [
  // 室内
  [-5.62, 1.42, 0.47], [-6.08, -0.55, 0.47], [-6.08, -2.65, 0.47], [-3.85, -0.30, 0.52],
  [-3.55, -4.20, 0.40], [-3.55, -2.05, 0.40],
  [0.28, 2.48, 0.24],
  // 室外
  [-5.42, 3.58, 0.30], [-2.72, 3.66, 0.29], [4.68, 1.05, 0.29], [4.68, -1.55, 0.29],
  [-7.72, 4.75, 0.27],
  [9.72, -3.3, 0.36], [9.62, 0.45, 0.35], [9.62, 3.95, 0.37],
  [-9.72, -3.3, 0.36], [-9.62, 0.45, 0.35], [-9.62, 3.95, 0.37],
];
// 矩形障碍 [x0, x1, z0, z1]
const RECTS = [
  // 建筑外墙（正面留门洞 x -4.90 ~ -2.90）
  [-7.45, -4.90, 2.70, 3.05], [-2.90, 4.25, 2.70, 3.05],
  [-7.45, -7.05, -6.25, 3.05], [3.86, 4.25, -6.25, 3.05], [-7.45, 4.25, -6.25, -5.89],
  // 室内：楼梯区、隔断矮墙、卡座长椅、外立面柜台
  [0.0, 3.92, -5.92, -1.70], [-2.57, -2.23, -5.30, -0.90],
  [-2.97, -2.47, -5.04, -3.36], [-2.97, -2.47, -2.89, -1.21],
  [-4.63, -4.13, -5.04, -3.36], [-4.63, -4.13, -2.89, -1.21],
  [-2.30, 2.92, 3.00, 3.47],
  // 广场：长椅、绿篱、树池、花坛、导视牌、单车与停车架
  [8.55, 9.20, -2.55, -0.85], [8.55, 9.20, 1.60, 3.30],
  [-10.15, -9.30, -2.90, -0.50], [-10.15, -9.30, 1.40, 3.50],
  [9.30, 10.15, -2.90, -0.50], [9.30, 10.15, 1.40, 3.50], [-4.95, 2.55, -8.45, -7.65],
  [-9.85, -7.35, 5.30, 7.50], [7.55, 9.95, -6.95, -4.75], [-2.75, 3.45, 5.95, 8.45],
  [4.35, 5.85, 5.45, 6.65], [-6.95, -5.35, 6.05, 7.75],
];

/* --------------------------- 二层障碍 + 网格寻路 --------------------------- */
// 二层圆桌 / 椅子（与 building.js 的 buildUpperInterior 一致）
const UPPER_TABLES = [
  [-4.75, 1.42, [0.55, 2.05, 3.6, 5.1]],
  [-2.85, 1.5, [0.5, 1.95, 3.5, 5.0]],
  [-0.78, 1.42, [0.45, 1.9, 3.45, 4.95]],
  [1.45, 1.38, [0.7, 3.7]],
  [3.22, 0.38, [0.9, 3.95]],
  [-4.55, -0.92, [0.5, 2.0, 3.55, 5.05]],
  [-2.25, -0.82, [0.6, 2.1, 3.65]],
  [0.22, -0.62, [0.2, 3.25]],
  [-0.95, -2.72, [0.5, 1.9, 3.5, 4.9]],
  [1.45, -2.55, [0.75, 3.7]],
];
const UPPER_CIRCLES = [];
for (const [tx, tz, angles] of UPPER_TABLES) {
  UPPER_CIRCLES.push([tx, tz, 0.50]);
  for (const a of angles) UPPER_CIRCLES.push([tx + Math.sin(a) * 0.8, tz + Math.cos(a) * 0.8, 0.22]);
}
// 二层矩形障碍：后厨取餐台、右后卡座、楼梯井口与护栏
const UPPER_RECTS = [
  [-7.10, -2.42, -5.86, -4.65],
  [0.24, 3.76, -5.86, -3.88],
  [2.70, 3.95, -3.96, -1.74],
];
function upperFree(x, z, pad = 0.16) {
  const B = UPPER_BOUNDS;
  if (x < B.x0 + pad || x > B.x1 - pad || z < B.z0 + pad || z > B.z1 - pad) return false;
  for (let i = 0; i < UPPER_CIRCLES.length; i++) {
    const c = UPPER_CIRCLES[i];
    const dx = x - c[0], dz = z - c[1], min = c[2] + pad;
    if (dx * dx + dz * dz < min * min) return false;
  }
  for (let i = 0; i < UPPER_RECTS.length; i++) {
    const q = UPPER_RECTS[i];
    if (x > q[0] - pad && x < q[1] + pad && z > q[2] - pad && z < q[3] + pad) return false;
  }
  return true;
}
function upperSegmentFree(a, b, pad = 0.15) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const d = Math.hypot(dx, dz);
  const n = Math.max(1, Math.ceil(d / 0.05));
  for (let i = 0; i <= n; i++) {
    if (!upperFree(a[0] + dx * (i / n), a[1] + dz * (i / n), pad)) return false;
  }
  return true;
}
// 0.12m 占位格：只算一次；上层移动用 A* + 视线简化生成平滑折线
const UCELL = 0.12;
const UNX = Math.floor((UPPER_BOUNDS.x1 - UPPER_BOUNDS.x0) / UCELL) + 1;
const UNZ = Math.floor((UPPER_BOUNDS.z1 - UPPER_BOUNDS.z0) / UCELL) + 1;
const UPPER_OCC = new Uint8Array(UNX * UNZ);
for (let j = 0; j < UNZ; j++) {
  for (let i = 0; i < UNX; i++) {
    const x = UPPER_BOUNDS.x0 + i * UCELL, z = UPPER_BOUNDS.z0 + j * UCELL;
    UPPER_OCC[j * UNX + i] = upperFree(x, z, 0.17) ? 0 : 1;
  }
}
function snapUpperCell(x, z) {
  let best = -1, bd = Infinity;
  for (let j = 0; j < UNZ; j++) {
    for (let i = 0; i < UNX; i++) {
      if (UPPER_OCC[j * UNX + i]) continue;
      const cx = UPPER_BOUNDS.x0 + i * UCELL, cz = UPPER_BOUNDS.z0 + j * UCELL;
      const d = (cx - x) * (cx - x) + (cz - z) * (cz - z);
      if (d < bd) { bd = d; best = j * UNX + i; }
    }
  }
  return best;
}
function planUpperPath(from, to) {
  const start = snapUpperCell(from[0], from[1]);
  const goal = snapUpperCell(to[0], to[1]);
  if (start < 0 || goal < 0 || start === goal) return [[to[0], to[1]]];
  const N = UNX * UNZ;
  const gS = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const heap = [];
  const h = (idx) => {
    const ix = idx % UNX, iz = (idx - ix) / UNX;
    const gx = goal % UNX, gz = (goal - gx) / UNX;
    const dx = Math.abs(ix - gx), dz = Math.abs(iz - gz);
    return dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz);
  };
  const push = (f, idx) => {
    heap.push([f, idx]);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  gS[start] = 0;
  push(h(start), start);
  const dirs = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.length) {
    const cur = pop()[1];
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goal) break;
    const ix = cur % UNX, iz = (cur - ix) / UNX;
    for (let k = 0; k < dirs.length; k++) {
      const dx = dirs[k][0], dz = dirs[k][1];
      const nx = ix + dx, nz = iz + dz;
      if (nx < 0 || nx >= UNX || nz < 0 || nz >= UNZ) continue;
      const ni = nz * UNX + nx;
      if (UPPER_OCC[ni] || closed[ni]) continue;
      if (dx && dz && (UPPER_OCC[iz * UNX + nx] || UPPER_OCC[nz * UNX + ix])) continue;
      const ng = gS[cur] + dirs[k][2];
      if (ng < gS[ni]) { gS[ni] = ng; came[ni] = cur; push(ng + h(ni), ni); }
    }
  }
  if (came[goal] === -1) return [[to[0], to[1]]];
  const cells = [[from[0], from[1]]];
  let cur = goal;
  const back = [];
  while (cur !== start && cur !== -1) {
    const ix = cur % UNX, iz = (cur - ix) / UNX;
    back.push([UPPER_BOUNDS.x0 + ix * UCELL, UPPER_BOUNDS.z0 + iz * UCELL]);
    cur = came[cur];
  }
  for (let i = back.length - 1; i >= 0; i--) cells.push(back[i]);
  cells.push([to[0], to[1]]);
  // 视线简化
  const out = [];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !upperSegmentFree(cells[i], cells[j], 0.145)) j--;
    out.push(cells[j]);
    i = j;
  }
  return out;
}

function resolveObstacles(pos, r, zone = 'ground') {
  const circles = zone === 'upper' ? UPPER_CIRCLES : CIRCLES;
  const rects = zone === 'upper' ? UPPER_RECTS : RECTS;
  if (zone === 'upper') {
    const B = UPPER_BOUNDS;
    pos.x = clamp(pos.x, B.x0 + r, B.x1 - r);
    pos.z = clamp(pos.z, B.z0 + r, B.z1 - r);
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < circles.length; i++) {
      const c = circles[i];
      const dx = pos.x - c[0], dz = pos.z - c[1];
      const min = c[2] + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2) || 1e-4;
        pos.x = c[0] + (dx / d) * min;
        pos.z = c[1] + (dz / d) * min;
      }
    }
    for (let i = 0; i < rects.length; i++) {
      const q = rects[i];
      const x0 = q[0] - r, x1 = q[1] + r, z0 = q[2] - r, z1 = q[3] + r;
      if (pos.x > x0 && pos.x < x1 && pos.z > z0 && pos.z < z1) {
        const dl = pos.x - x0, dr = x1 - pos.x, dt = pos.z - z0, db = z1 - pos.z;
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) pos.x = x0;
        else if (m === dr) pos.x = x1;
        else if (m === dt) pos.z = z0;
        else pos.z = z1;
      }
    }
  }
}

// 地面高度：广场人行道 1.24，一层室内 1.30，门槛处平滑过渡
function groundYAt(x, z) {
  if (x > -7.45 && x < 4.25 && z > -6.25 && z < 3.05) {
    if (z <= 2.72) return 1.30;
    if (z < 3.04) return lerp(1.30, 1.24, smooth((z - 2.72) / 0.32));
  }
  return 1.24;
}

function buildGraph(nodes, edges) {
  const adj = new Map();
  for (const id of Object.keys(nodes)) adj.set(id, []);
  for (const [a, b] of edges) { adj.get(a).push(b); adj.get(b).push(a); }
  return { nodes, adj };
}
function shortestPath(graph, from, to) {
  if (from === to) return [];
  const dist = new Map([[from, 0]]);
  const prev = new Map();
  const open = new Set(Object.keys(graph.nodes));
  while (open.size) {
    let u = null, best = Infinity;
    for (const id of open) {
      const d = dist.has(id) ? dist.get(id) : Infinity;
      if (d < best) { best = d; u = id; }
    }
    if (u === null || best === Infinity) break;
    open.delete(u);
    if (u === to) break;
    const [ux, uz] = graph.nodes[u];
    for (const v of graph.adj.get(u)) {
      if (!open.has(v)) continue;
      const [vx, vz] = graph.nodes[v];
      const nd = best + Math.hypot(vx - ux, vz - uz);
      if (nd < (dist.has(v) ? dist.get(v) : Infinity)) { dist.set(v, nd); prev.set(v, u); }
    }
  }
  if (!prev.has(to)) return [];
  const out = [];
  let cur = to;
  while (cur !== from) {
    out.unshift(cur);
    cur = prev.get(cur);
    if (cur === undefined) return [];
  }
  return out;
}

/* ------------------------------- 角色骨架参数 ------------------------------- */
const HIP_STAND = 0.72;
const HIP_SIT = 0.42;

/* ------------------------------- 主入口 ------------------------------- */
export function createCrowd({ scene, doorCtrl, seed = 20261228 }) {
  let rng = mulberry32(seed);
  const root = new THREE.Group();
  root.name = 'crowd';
  scene.add(root);

  /* ---------- 可坐座位 & 路网 ---------- */
  function readSeats() {
    const grp = scene.getObjectByName('interior-ground');
    const list = grp && grp.userData && grp.userData.crowdSeats;
    let raw;
    if (Array.isArray(list) && list.length >= 6) {
      // 取靠走道的 6 个座位（左前圆桌最内侧 1 把留空，不接入人群路网）
      raw = list.filter((s) => (s.x < -5.2 && s.z < 1.5) || Math.abs(s.x + 4.69) < 0.06).slice(0, 6)
        .map((s) => [s.x, s.z, s.rotY]);
    } else {
      raw = FALLBACK_SEATS.slice();
    }
    if (raw.length < 6) raw = FALLBACK_SEATS.slice();
    const ground = raw.map(([x, z, rotY], i) => ({
      id: `C${i + 1}`, zone: 'int', place: 'ground', x, z, rotY, y: 1.30, approach: [x, z], taken: null,
    }));
    const upper = UPPER_SEATS.map((s) => ({
      id: s.id, zone: 'upper', place: 'upper', x: s.x, z: s.z, rotY: s.rotY, y: UP_Y, approach: s.node, taken: null,
    }));
    const bench = BENCH_SEATS.map((s) => ({
      // 长椅座面顶 = 广场 y(1.24) + 座板局部高 0.485 → 坐姿根节点 y 抬到 1.305 使臀部落在座面上
      id: s.id, zone: 'ext', place: 'bench', x: s.x, z: s.z, rotY: s.rotY, y: 1.305, approach: s.node, taken: null,
    }));
    return [...ground, ...upper, ...bench];
  }
  const seats = readSeats();
  const seatsById = Object.fromEntries(seats.map((s) => [s.id, s]));
  const intNodes = { ...INT_BASE_NODES };
  for (const s of seats) if (s.zone === 'int') intNodes[s.id] = [s.x, s.z];
  const upperNodes = { UTOP: [3.28, -1.25] };
  for (const s of seats) if (s.zone === 'upper') upperNodes[s.id] = s.approach;
  const upperStaySpots = UPPER_STAY_SPOTS.map((s) => ({ ...s, taken: null }));
  for (const s of upperStaySpots) upperNodes[s.id] = [s.x, s.z];
  const GRAPHS = {
    ext: buildGraph(EXT_NODES, EXT_EDGES),
    int: buildGraph(intNodes, [...INT_BASE_EDGES, ...SEAT_LINKS]),
  };
  const nodeXY = (zone, id) => (zone === 'ext' ? EXT_NODES : zone === 'upper' ? upperNodes : intNodes)[id];

  const orderSpots = [
    { id: 'CTR1', x: 0.45, z: 3.75, taken: null },
    { id: 'CTR2', x: 1.55, z: 3.75, taken: null },
  ];
  const orderById = Object.fromEntries(orderSpots.map((s) => [s.id, s]));

  /* ---------- 共享几何与材质 ---------- */
  const G = {
    thigh: new THREE.CylinderGeometry(0.064, 0.055, 0.35, 6),
    shin: new THREE.CylinderGeometry(0.054, 0.048, 0.34, 6),
    foot: roundedBoxGeo(0.11, 0.06, 0.22, 0.024, 2, 1),
    torso: new THREE.CylinderGeometry(0.145, 0.172, 0.46, 8),
    shoulders: new THREE.SphereGeometry(0.155, 8, 6),
    neck: new THREE.CylinderGeometry(0.05, 0.06, 0.08, 6),
    head: new THREE.SphereGeometry(0.115, 8, 6),
    hair: new THREE.SphereGeometry(0.123, 8, 5, 0, TAU, 0, Math.PI * 0.55),
    arm: new THREE.CylinderGeometry(0.048, 0.042, 0.25, 5),
    forearm: new THREE.CylinderGeometry(0.04, 0.035, 0.24, 5),
    hand: new THREE.SphereGeometry(0.048, 6, 5),
    blob: new THREE.PlaneGeometry(0.62, 0.62),
  };
  const std = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.86 });
  const skinMats = ['#e7b795', '#dba67f', '#c99169'].map(std);
  const hairMats = ['#2c2520', '#3a2a1e', '#5a3d28', '#1f1b18', '#6b4a2f'].map(std);
  const topMats = ['#3f5c78', '#b05a2a', '#496b4f', '#8a4b6b', '#c9b28a', '#7a8b99', '#a8483f', '#e6e2da', '#4d4f6d', '#c97e3a'].map(std);
  const pantMats = ['#33383d', '#2b3f55', '#4a4038', '#262b32', '#5b6470'].map(std);
  const shoeMats = ['#1f1c1a', '#2e2a26', '#3a3f45'].map(std);

  const blobMat = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    const grd = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grd.addColorStop(0, 'rgba(28,20,14,0.52)');
    grd.addColorStop(0.55, 'rgba(28,20,14,0.24)');
    grd.addColorStop(1, 'rgba(28,20,14,0)');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  })();

  function buildRig(pal) {
    const rigRoot = new THREE.Group();
    const blob = new THREE.Mesh(G.blob, blobMat);
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.014;
    blob.renderOrder = 1;
    rigRoot.add(blob);

    const pelvis = new THREE.Group();
    pelvis.position.y = HIP_STAND;
    rigRoot.add(pelvis);
    const torso = new THREE.Mesh(G.torso, pal.top); torso.position.y = 0.24; pelvis.add(torso);
    const shoulders = new THREE.Mesh(G.shoulders, pal.top);
    shoulders.scale.set(1.06, 0.55, 0.82); shoulders.position.y = 0.42; pelvis.add(shoulders);
    const neck = new THREE.Mesh(G.neck, pal.skin); neck.position.y = 0.505; pelvis.add(neck);
    const headGrp = new THREE.Group(); headGrp.position.y = 0.60; pelvis.add(headGrp);
    headGrp.add(new THREE.Mesh(G.head, pal.skin));
    const hair = new THREE.Mesh(G.hair, pal.hair); hair.position.y = 0.012; headGrp.add(hair);

    const mkArm = (side) => {
      const arm = new THREE.Group(); arm.position.set(side * 0.195, 0.42, 0); pelvis.add(arm);
      const upper = new THREE.Mesh(G.arm, pal.top); upper.position.y = -0.125; arm.add(upper);
      const elbow = new THREE.Group(); elbow.position.y = -0.25; arm.add(elbow);
      const fore = new THREE.Mesh(G.forearm, pal.skin); fore.position.y = -0.11; elbow.add(fore);
      const hand = new THREE.Mesh(G.hand, pal.skin); hand.position.y = -0.245; elbow.add(hand);
      return { arm, elbow };
    };
    const mkLeg = (side) => {
      const leg = new THREE.Group(); leg.position.set(side * 0.085, 0, 0); pelvis.add(leg);
      const thigh = new THREE.Mesh(G.thigh, pal.pants); thigh.position.y = -0.175; leg.add(thigh);
      const knee = new THREE.Group(); knee.position.y = -0.35; leg.add(knee);
      const shin = new THREE.Mesh(G.shin, pal.pants); shin.position.y = -0.17; knee.add(shin);
      const foot = new THREE.Mesh(G.foot, pal.shoes); foot.position.set(0, -0.338, 0.04); knee.add(foot);
      return { leg, knee };
    };
    const L = mkLeg(-1), R = mkLeg(1), AL = mkArm(-1), AR = mkArm(1);
    rigRoot.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    return {
      root: rigRoot, pelvis, headGrp,
      legL: L.leg, legR: R.leg, kneeL: L.knee, kneeR: R.knee,
      armL: AL.arm, armR: AR.arm, elbowL: AL.elbow, elbowR: AR.elbow,
    };
  }

  function pickPalette() {
    const pick = (arr) => arr[Math.floor(rng() * arr.length)];
    return { skin: pick(skinMats), hair: pick(hairMats), top: pick(topMats), pants: pick(pantMats), shoes: pick(shoeMats) };
  }

  /* ---------- 状态容器 ---------- */
  let agents = [];
  let idSeq = 0;
  let paused = false;
  let spawnTimer = 4.0;
  let lockOwner = null;
  let autoDoor = false;
  let doorHold = 0;
  const doorQueues = { out: [], in: [] };
  const MAX_AGENTS = 11;
  const stats = {};
  function resetStats() {
    Object.assign(stats, {
      spawned: 0, despawned: 0, sitStarted: 0, standStarted: 0, orderStarted: 0, orderDone: 0,
      enterDoor: 0, exitDoor: 0, doorAutoOpened: 0, doorAutoClosed: 0,
      stayStarted: 0, stayDone: 0, stairsUp: 0, stairsDown: 0,
      maxDelta: 0, maxDeltaPerSec: 0, minPairDist: Infinity,
    });
  }
  resetStats();

  const isFixed = (a) => {
    const st = a.steps[a.stepIdx];
    return !!st && (st.kind === 'sit' || st.kind === 'order' || st.kind === 'stay');
  };
  const isLeaving = (a) => {
    const st = a.steps[a.stepIdx];
    return !!st && st.kind === 'leave';
  };
  const isOnStairs = (a) => {
    const st = a.steps[a.stepIdx];
    return !!st && st.kind === 'stairs' && !!st.started;
  };
  const doorOpenFrac = () => (doorCtrl ? doorCtrl.getAngle() / doorCtrl.openAngle : 1);

  /* ---------- 角色工厂 ---------- */
  function createAgentBase(role) {
    const id = ++idSeq;
    const rig = buildRig(pickPalette());
    const scale = 0.92 + rng() * 0.12;
    rig.root.scale.setScalar(scale);
    root.add(rig.root);
    const a = {
      id, role, rig, baseScale: scale,
      yaw: 0, faceYaw: 0, speedCur: 0, maxSpeed: 0.80 + rng() * 0.22,
      walkPhase: rng() * TAU, walkAmp: 0,
      sitBlend: 0, sitTarget: 0, orderBlend: 0, orderTarget: 0,
      steps: [], stepIdx: 0, age: 0, node: null, zone: 'ext',
      removed: false, seatId: null, orderId: null, stayId: null,
    };
    agents.push(a);
    stats.spawned++;
    return a;
  }

  function setExtStart(a, spawnId, targetId) {
    a.zone = 'ext';
    a.node = spawnId;
    const [x, z] = EXT_NODES[spawnId];
    a.rig.root.position.set(x, groundYAt(x, z), z);
    const r = shortestPath(GRAPHS.ext, spawnId, targetId);
    const first = r.length ? EXT_NODES[r[0]] : null;
    a.yaw = first ? Math.atan2(first[0] - x, first[1] - z) : 0;
    a.faceYaw = a.yaw;
  }

  function pickExit() {
    return BOUNDARY[Math.floor(rng() * BOUNDARY.length)];
  }

  function spawnPasser(spawnId, exitId) {
    const a = createAgentBase('passer');
    setExtStart(a, spawnId, exitId);
    a.steps = [
      { kind: 'move', zone: 'ext', from: spawnId, to: exitId },
      { kind: 'leave' },
    ];
  }

  function spawnOrderLeave(spawnId, orderId, exitId) {
    const a = createAgentBase('order-leave');
    orderById[orderId].taken = a.id;
    a.orderId = orderId;
    setExtStart(a, spawnId, orderId);
    a.steps = [
      { kind: 'move', zone: 'ext', from: spawnId, to: orderId },
      { kind: 'order', spot: orderId, duration: 2.4 + rng() * 1.2 },
      { kind: 'move', zone: 'ext', from: orderId, to: exitId },
      { kind: 'leave' },
    ];
  }
  function spawnDiner({ spawnId, seatId, orderId, exitId, sitDuration }) {
    const seat = seatsById[seatId];
    const a = createAgentBase(orderId ? 'diner-order' : 'diner-direct');
    seat.taken = a.id;
    a.seatId = seatId;
    if (orderId) { orderById[orderId].taken = a.id; a.orderId = orderId; }
    const sd = sitDuration ?? (28 + rng() * 16);
    const steps = [];
    if (orderId) {
      steps.push({ kind: 'move', zone: 'ext', from: spawnId, to: orderId });
      steps.push({ kind: 'order', spot: orderId, duration: 2.4 + rng() * 1.2 });
      steps.push({ kind: 'move', zone: 'ext', from: orderId, to: 'DO' });
    } else {
      steps.push({ kind: 'move', zone: 'ext', from: spawnId, to: 'DO' });
    }
    steps.push(
      { kind: 'door', dir: 'in' },
      { kind: 'move', zone: 'int', from: 'DIN', to: seatId },
      { kind: 'sit', seat: seatId, duration: sd },
      { kind: 'move', zone: 'int', from: seatId, to: 'DIN' },
      { kind: 'door', dir: 'out' },
      { kind: 'move', zone: 'ext', from: 'DO', to: exitId },
      { kind: 'leave' },
    );
    a.steps = steps;
    setExtStart(a, spawnId, orderId || 'DO');
  }

  function spawnPreseated(seatId, sitDuration) {
    const seat = seatsById[seatId];
    const a = createAgentBase('diner');
    seat.taken = a.id;
    a.seatId = seatId;
    a.zone = seat.zone;
    a.node = seatId;
    a.rig.root.position.set(seat.x, seat.y, seat.z);
    a.yaw = seat.rotY;
    a.faceYaw = seat.rotY;
    a.sitBlend = 1;
    a.sitTarget = 1;
    a.age = 1;
    a.rig.root.scale.setScalar(a.baseScale);
    a.rig.root.rotation.y = a.yaw;
    a.steps = [
      { kind: 'sit', seat: seatId, duration: sitDuration, alreadySeated: true, phase: 'hold' },
      { kind: 'move', zone: 'int', from: seatId, to: 'DIN' },
      { kind: 'door', dir: 'out' },
      { kind: 'move', zone: 'ext', from: 'DO', to: pickExit() },
      { kind: 'leave' },
    ];
  }

  // 广场长椅就座：走到椅前站位 → 坐下停留 → 起身到椅前 → 离开地图
  function spawnBenchSitter(spawnId, seatId, exitId, sitDuration) {
    const seat = seatsById[seatId];
    const a = createAgentBase('bench-sitter');
    seat.taken = a.id;
    a.seatId = seatId;
    const sd = sitDuration ?? (18 + rng() * 12);
    setExtStart(a, spawnId, seatId);
    a.steps = [
      { kind: 'move', zone: 'ext', from: spawnId, to: seatId },
      { kind: 'sit', seat: seatId, duration: sd },
      { kind: 'move', zone: 'ext', from: seatId, to: exitId },
      { kind: 'leave' },
    ];
  }

  // 上二楼入座：进正门 → 室内走到楼梯口 → 上楼 → 二层座位坐下 → 下楼离店
  function spawnUpperDiner({ spawnId, seatId, exitId, sitDuration }) {
    const seat = seatsById[seatId];
    const a = createAgentBase('upper-diner');
    seat.taken = a.id;
    a.seatId = seatId;
    const sd = sitDuration ?? (32 + rng() * 18);
    setExtStart(a, spawnId, 'DO');
    a.steps = [
      { kind: 'move', zone: 'ext', from: spawnId, to: 'DO' },
      { kind: 'door', dir: 'in' },
      { kind: 'move', zone: 'int', from: 'DIN', to: 'GSB' },
      { kind: 'stairs', dir: 'up' },
      { kind: 'move', zone: 'upper', from: 'UTOP', to: seatId },
      { kind: 'sit', seat: seatId, duration: sd },
      { kind: 'move', zone: 'upper', from: seatId, to: 'UTOP' },
      { kind: 'stairs', dir: 'down' },
      { kind: 'move', zone: 'int', from: 'GSB', to: 'DIN' },
      { kind: 'door', dir: 'out' },
      { kind: 'move', zone: 'ext', from: 'DO', to: exitId },
      { kind: 'leave' },
    ];
  }

  // 上二楼活动停留：进正门 → 上楼 → 到二层取餐台前站定等待 → 下楼离店
  function spawnUpperVisitor({ spawnId, spotId, exitId, stayDuration }) {
    const spot = upperStaySpots.find((s) => s.id === spotId);
    const a = createAgentBase('upper-visitor');
    spot.taken = a.id;
    a.stayId = spotId;
    const dur = stayDuration ?? (22 + rng() * 12);
    setExtStart(a, spawnId, 'DO');
    a.steps = [
      { kind: 'move', zone: 'ext', from: spawnId, to: 'DO' },
      { kind: 'door', dir: 'in' },
      { kind: 'move', zone: 'int', from: 'DIN', to: 'GSB' },
      { kind: 'stairs', dir: 'up' },
      { kind: 'move', zone: 'upper', from: 'UTOP', to: spotId },
      { kind: 'stay', spot: spotId, duration: dur },
      { kind: 'move', zone: 'upper', from: spotId, to: 'UTOP' },
      { kind: 'stairs', dir: 'down' },
      { kind: 'move', zone: 'int', from: 'GSB', to: 'DIN' },
      { kind: 'door', dir: 'out' },
      { kind: 'move', zone: 'ext', from: 'DO', to: exitId },
      { kind: 'leave' },
    ];
  }

  // 初始已在二楼餐桌就座（sitBlend=1）
  function spawnUpperPreseated(seatId, sitDuration) {
    const seat = seatsById[seatId];
    const a = createAgentBase('upper-guest');
    seat.taken = a.id;
    a.seatId = seatId;
    a.zone = 'upper';
    a.node = seatId;
    a.rig.root.position.set(seat.x, seat.y, seat.z);
    a.yaw = seat.rotY;
    a.faceYaw = seat.rotY;
    a.sitBlend = 1;
    a.sitTarget = 1;
    a.age = 1;
    a.rig.root.scale.setScalar(a.baseScale);
    a.rig.root.rotation.y = a.yaw;
    a.steps = [
      { kind: 'sit', seat: seatId, duration: sitDuration, alreadySeated: true, phase: 'hold' },
      { kind: 'move', zone: 'upper', from: seatId, to: 'UTOP' },
      { kind: 'stairs', dir: 'down' },
      { kind: 'move', zone: 'int', from: 'GSB', to: 'DIN' },
      { kind: 'door', dir: 'out' },
      { kind: 'move', zone: 'ext', from: 'DO', to: pickExit() },
      { kind: 'leave' },
    ];
  }

  // 初始已在二楼取餐台前停留
  function spawnUpperWaiter(spotId, stayDuration) {
    const spot = upperStaySpots.find((s) => s.id === spotId);
    const a = createAgentBase('upper-waiter');
    spot.taken = a.id;
    a.stayId = spotId;
    a.zone = 'upper';
    a.node = spotId;
    a.rig.root.position.set(spot.x, UP_Y, spot.z);
    a.yaw = spot.faceYaw;
    a.faceYaw = spot.faceYaw;
    a.orderBlend = 1;
    a.orderTarget = 1;
    a.age = 1;
    a.rig.root.scale.setScalar(a.baseScale);
    a.rig.root.rotation.y = a.yaw;
    a.steps = [
      { kind: 'stay', spot: spotId, duration: stayDuration },
      { kind: 'move', zone: 'upper', from: spotId, to: 'UTOP' },
      { kind: 'stairs', dir: 'down' },
      { kind: 'move', zone: 'int', from: 'GSB', to: 'DIN' },
      { kind: 'door', dir: 'out' },
      { kind: 'move', zone: 'ext', from: 'DO', to: pickExit() },
      { kind: 'leave' },
    ];
  }

  /* ---------- 初始人群（多种行为同时进行）---------- */
  function seedInitial() {
    rng = mulberry32(seed);
    // 一层、二层已在餐桌边就座的食客：延长驻留，稍后起身离店
    spawnPreseated('C2', 38);
    spawnPreseated('C5', 48);
    spawnUpperPreseated('U1', 58);
    // 二层取餐台前停留的顾客：站定等待后下楼离开（与 U1 错开离场时刻）
    spawnUpperWaiter('UCTR1', 44);
    // 一位纯外带点餐者：走到点餐窗口点餐 → 离开地图
    spawnOrderLeave('RF', 'CTR2', 'LF');
    // 进店食客：先从背面远路点餐再进店入座（C1）
    spawnDiner({ spawnId: 'BL', seatId: 'C1', orderId: 'CTR1', exitId: 'RB', sitDuration: 38 });
    // 广场长椅就座：从右前边界走到右侧长椅坐下停留，再离开
    spawnBenchSitter('FR', 'B3', 'LB', 28);
    // 两位直接进店入座的食客（延长停留）
    spawnDiner({ spawnId: 'LB', seatId: 'C6', orderId: null, exitId: 'FR', sitDuration: 36 });
    spawnDiner({ spawnId: 'FL', seatId: 'C4', orderId: null, exitId: 'RF', sitDuration: 34 });
    // 一位正从广场走向店内的二楼食客（衔接初始二层顾客离场后的空档）
    spawnUpperDiner({ spawnId: 'RB', seatId: 'U3', exitId: 'LB', sitDuration: 42 });
    // 一位沿街经过广场的行人：从左前边界进入、从右后边界离开
    spawnPasser('LF', 'BR');
    spawnTimer = 4.0;
  }

  /* ---------- 运行时补充生成 ---------- */
  function weightedPick(opts) {
    let total = 0;
    for (const o of opts) total += o[1];
    let r = rng() * total;
    for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[opts.length - 1][0];
  }
  function trySpawn() {
    if (agents.length >= MAX_AGENTS) return false;
    const freeB = BOUNDARY.filter((id) => !agents.some((a) => {
      const [x, z] = EXT_NODES[id];
      return Math.hypot(a.rig.root.position.x - x, a.rig.root.position.z - z) < 0.9;
    }));
    if (freeB.length < 2) return false;
    const freeGround = seats.filter((s) => s.place === 'ground' && !s.taken);
    const freeUpper = seats.filter((s) => s.place === 'upper' && !s.taken);
    const freeBench = seats.filter((s) => s.place === 'bench' && !s.taken);
    const freeStay = upperStaySpots.filter((s) => !s.taken);
    const freeOrders = orderSpots.filter((s) => !s.taken);
    // 楼层/长椅占用引导：二层（含在途上楼者）偏少时提高上楼角色权重，长椅空着时提高就座权重
    const upperNow = agents.filter((a) => a.zone === 'upper' || a.steps.slice(a.stepIdx).some((s) => (s.kind === 'move' && s.zone === 'upper') || (s.kind === 'stairs' && s.dir === 'up'))).length;
    const upBoost = upperNow < 2 ? 3.6 : upperNow < 3 ? 2.2 : upperNow < 4 ? 1.2 : 0.6;
    const benchNow = agents.filter((a) => a.seatId && seatsById[a.seatId] && seatsById[a.seatId].place === 'bench').length;
    const benchBoost = benchNow === 0 ? 2.0 : benchNow < 2 ? 1.3 : 0.7;
    const opts = [];
    if (freeGround.length) {
      opts.push(['diner-direct', 2]);
      if (freeOrders.length) opts.push(['diner-order', 1.5]);
    }
    if (freeUpper.length) opts.push(['upper-diner', 1.6 * upBoost]);
    if (freeStay.length) opts.push(['upper-visitor', 1.6 * upBoost]);
    if (freeBench.length) opts.push(['bench-sitter', 1.6 * benchBoost]);
    if (freeOrders.length) opts.push(['order-leave', 1.2]);
    opts.push(['passer', 2.2]);
    const role = weightedPick(opts);
    const spawnId = freeB[Math.floor(rng() * freeB.length)];
    const exits = freeB.filter((id) => id !== spawnId);
    const exitId = exits[Math.floor(rng() * exits.length)];
    if (role === 'passer') { spawnPasser(spawnId, exitId); return true; }
    if (role === 'order-leave') {
      const o = freeOrders[Math.floor(rng() * freeOrders.length)];
      spawnOrderLeave(spawnId, o.id, exitId);
      return true;
    }
    if (role === 'upper-diner') {
      const seat = freeUpper[Math.floor(rng() * freeUpper.length)];
      spawnUpperDiner({ spawnId, seatId: seat.id, exitId });
      return true;
    }
    if (role === 'upper-visitor') {
      const spot = freeStay[Math.floor(rng() * freeStay.length)];
      spawnUpperVisitor({ spawnId, spotId: spot.id, exitId });
      return true;
    }
    if (role === 'bench-sitter') {
      const seat = freeBench[Math.floor(rng() * freeBench.length)];
      spawnBenchSitter(spawnId, seat.id, exitId);
      return true;
    }
    const seat = freeGround[Math.floor(rng() * freeGround.length)];
    let orderId = null;
    if (role === 'diner-order' && freeOrders.length) orderId = freeOrders[Math.floor(rng() * freeOrders.length)].id;
    spawnDiner({ spawnId, seatId: seat.id, orderId, exitId });
    return true;
  }

  /* ---------- 资源释放 ---------- */
  function releaseSeat(a) {
    if (a.seatId && seatsById[a.seatId] && seatsById[a.seatId].taken === a.id) seatsById[a.seatId].taken = null;
    a.seatId = null;
  }
  function releaseOrder(a) {
    if (a.orderId && orderById[a.orderId] && orderById[a.orderId].taken === a.id) orderById[a.orderId].taken = null;
    a.orderId = null;
  }
  function releaseStay(a) {
    if (a.stayId) {
      const sp = upperStaySpots.find((s) => s.id === a.stayId);
      if (sp && sp.taken === a.id) sp.taken = null;
    }
    a.stayId = null;
  }
  function finalize(a) {
    if (a.removed) return;
    a.removed = true;
    if (lockOwner === a) lockOwner = null;
    for (const side of ['out', 'in']) {
      const i = doorQueues[side].indexOf(a);
      if (i >= 0) doorQueues[side].splice(i, 1);
    }
    releaseSeat(a);
    releaseOrder(a);
    releaseStay(a);
    if (a.rig.root.parent) a.rig.root.parent.remove(a.rig.root);
    const idx = agents.indexOf(a);
    if (idx >= 0) agents.splice(idx, 1);
  }

  /* ---------- 步进：单个角色 ---------- */
  function steer(a, tx, tz, dt, maxSpeed, arriveR) {
    const p = a.rig.root.position;
    const dx = tx - p.x, dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= arriveR) {
      a.speedCur *= Math.max(0, 1 - dt * 10);
      return true;
    }
    let ux = dx / dist, uz = dz / dist;
    // 局部避让：离目标较远才启用；接近路点/终点时直奔目标（互挤交给 separate），
    // 否则多人同向汇入同一路点时侧向分量会压过目标方向，围着路点打转。
    const LOOK = 0.95;
    const avoidW = clamp((dist - 0.35) / 0.5, 0, 1);
    let ax = 0, az = 0, slow = 1;
    if (avoidW > 0) {
      for (let i = 0; i < agents.length; i++) {
        const b = agents[i];
        if (b === a || b.removed || isLeaving(b) || isOnStairs(b)) continue;
        const bp = b.rig.root.position;
        if (Math.abs(bp.y - p.y) > 1.2) continue;
        const rx = bp.x - p.x, rz = bp.z - p.z;
        const bd = Math.hypot(rx, rz);
        if (bd > LOOK) continue;
        if (bd < 1e-4) { ax += -uz; az += ux; continue; }
        const ahead = rx * ux + rz * uz;
        if (ahead <= 0.02) continue;
        const near = 1 - bd / LOOK;
        // 同向同行的前方角色：不超车、不侧绕，减速跟随（让他们依次通过路点）
        const bForward = b.speedCur > 0.2 && (Math.sin(b.yaw) * ux + Math.cos(b.yaw) * uz) > 0.35;
        if (bForward) {
          slow = Math.min(slow, clamp(1 - near * 0.85, 0.28, 1));
          continue;
        }
        const px = -uz, pz = ux; // 前进方向右侧
        const lat = rx * px + rz * pz;
        // 侧向选择加滞回：正前方附近沿用上次绕行侧，避免左右来回翻烧饼
        let side;
        if (Math.abs(lat) < 0.14) side = a.avoidSide || 1;
        else side = lat > 0 ? -1 : 1;
        a.avoidSide = side;
        const amt = near * (0.55 + 0.45 * clamp(ahead / LOOK, 0, 1)) * avoidW;
        ax += px * side * amt;
        az += pz * side * amt;
      }
    }
    // 限幅：侧向偏转有上限，避免把行进方向拧到目标反方向（原地转圈的主因）
    const al = Math.hypot(ax, az);
    if (al > 0.85) { ax = (ax / al) * 0.85; az = (az / al) * 0.85; }
    let nx = ux + ax * 1.15, nz = uz + az * 1.15;
    const base = Math.atan2(ux, uz);
    const dev = angDelta(base, Math.atan2(nx, nz));
    const MAX_DEV = 1.05; // ±60°
    if (Math.abs(dev) > MAX_DEV) {
      const t2 = base + Math.sign(dev) * MAX_DEV;
      nx = Math.sin(t2); nz = Math.cos(t2);
    }
    const nl = Math.hypot(nx, nz) || 1;
    ux = nx / nl; uz = nz / nl;
    const desired = Math.atan2(ux, uz);
    const d = angDelta(a.yaw, desired);
    const turn = 8.5 * dt;
    a.yaw += clamp(d, -turn, turn);
    let v = maxSpeed * slow;
    if (dist < 0.5) v *= Math.max(0.32, dist / 0.5);
    if (Math.abs(d) > 1.25) v *= 0.5;
    a.speedCur += (v - a.speedCur) * Math.min(1, dt * 7);
    const step = Math.min(a.speedCur * dt, dist);
    p.x += ux * step;
    p.z += uz * step;
    a.walkPhase += step * 6.2;
    return false;
  }
  function turnToward(a, target, dt, rate = 5) {
    const d = angDelta(a.yaw, target);
    a.yaw += clamp(d, -rate * dt, rate * dt);
  }

  function startStep(a, st) {
    st.started = true;
    switch (st.kind) {
      case 'order':
        a.faceYaw = Math.PI;
        a.orderTarget = 1;
        st.timer = st.duration;
        stats.orderStarted++;
        break;
      case 'sit': {
        const seat = seatsById[st.seat];
        a.sitTarget = 1;
        a.speedCur = 0;
        a.zone = seat.zone;
        a.node = st.seat;
        a.rig.root.position.y = seat.y;
        a.faceYaw = seat.rotY;
        if (st.alreadySeated) {
          a.sitBlend = 1;
          a.yaw = seat.rotY;
          st.phase = 'hold';
          st.timer = st.duration;
          stats.sitStarted++;
        } else {
          st.phase = 'down';
          st.timer = st.duration;
        }
        break;
      }
      case 'stay': {
        const spot = upperStaySpots.find((s) => s.id === st.spot);
        a.faceYaw = spot ? spot.faceYaw : Math.PI;
        a.orderTarget = 1;
        a.speedCur = 0;
        st.timer = st.duration;
        stats.stayStarted++;
        break;
      }
      case 'stairs': {
        const path = st.dir === 'up' ? STAIR_UP_PATH : STAIR_DOWN_PATH;
        st.path = path;
        a.speedCur = 0;
        const p = a.rig.root.position;
        st.s = projectPolyline(path, p.x, p.z);
        const ahead = samplePolyline(path, Math.min(path.total, st.s + 0.2));
        const here = samplePolyline(path, st.s);
        const dx = ahead[0] - here[0], dz = ahead[1] - here[1];
        if (Math.hypot(dx, dz) > 1e-4) a.faceYaw = Math.atan2(dx, dz);
        break;
      }
      case 'door': {
        st.side = st.dir === 'in' ? 'out' : 'in';
        st.phase = 'queue';
        a.speedCur = 0;
        a.faceYaw = st.dir === 'in' ? Math.PI : 0;
        doorQueues[st.side].push(a);
        break;
      }
      case 'leave':
        a.speedCur = 0;
        break;
      default:
        break;
    }
  }

  function completeStep(a) {
    a.stepIdx += 1;
  }

  function updateAgent(a, dt) {
    a.age += dt;
    if (a.stepIdx >= a.steps.length) { finalize(a); return; }
    const st = a.steps[a.stepIdx];
    if (!st.started) {
      // 楼梯同一时间只放行一人（单向通行）：其余人在楼梯口等前者走完；
      // 轮到自己时先走到楼梯折线最近点（楼梯口/落脚点）再踏上，避免从被挤偏的站位硬拉到折线上
      if (st.kind === 'stairs') {
        const path = st.dir === 'up' ? STAIR_UP_PATH : STAIR_DOWN_PATH;
        const busy = agents.some((b) => b !== a && !b.removed && isOnStairs(b));
        if (busy) {
          // 楼梯口让开落脚点：在旁边的等候位等（避免与刚踏上/走下楼梯的人重叠被硬推开）
          const w = st.dir === 'up' ? STAIR_WAIT_UP : STAIR_WAIT_DOWN;
          const p = a.rig.root.position;
          if (Math.hypot(w[0] - p.x, w[1] - p.z) > 0.07) {
            steer(a, w[0], w[1], dt, a.maxSpeed * 0.8, 0.05);
          } else {
            a.speedCur *= Math.max(0, 1 - dt * 8);
            const ahead = samplePolyline(path, Math.min(path.total, 0.5));
            const dx = ahead[0] - p.x, dz = ahead[1] - p.z;
            if (Math.hypot(dx, dz) > 0.1) turnToward(a, Math.atan2(dx, dz), dt, 6);
          }
          return;
        }
        const near = nearestOnPolyline(path, a.rig.root.position.x, a.rig.root.position.z);
        const arrived = steer(a, near[0], near[1], dt, a.maxSpeed * 0.85, 0.04);
        if (!arrived) return;
        a.speedCur = 0;
      }
      startStep(a, st);
    }

    if (st.kind === 'move') {
      if (!st.route) {
        if (st.zone === 'upper') {
          const fromXY = nodeXY('upper', st.from);
          const toXY = nodeXY('upper', st.to);
          st.route = planUpperPath(fromXY, toXY);
        } else {
          const ids = shortestPath(GRAPHS[st.zone], st.from, st.to);
          st.route = ids.map((id) => nodeXY(st.zone, id));
        }
        st.ri = 0;
      }
      if (st.ri >= st.route.length) {
        a.node = st.to;
        a.zone = st.zone;
        completeStep(a);
        return;
      }
      const pt = st.route[st.ri];
      const isLast = st.ri === st.route.length - 1;
      const p = a.rig.root.position;
      const dToPt = Math.hypot(pt[0] - p.x, pt[1] - p.z);
      // 中间路点用较大的“擦过”半径（> 角色间分离直径的一半），多人同向汇入同一节点时
      // 不必挤进 0.11m 小圆；终点仍要求落点准确
      const arriveR = isLast ? 0.07 : 0.22;
      let arrived = steer(a, pt[0], pt[1], dt, a.maxSpeed, arriveR);
      if (!arrived) {
        // 兜底：路点/终点被其他角色占住原地打转超过阈值，放行到下一段，避免围着目标绕圈
        if (dToPt < 0.45) {
          st.waitT = (st.waitT || 0) + dt;
          if (st.waitT > (isLast ? 1.2 : 0.7)) arrived = true;
        } else if (st.waitT) {
          st.waitT = 0;
        }
      }
      if (arrived) {
        st.waitT = 0;
        st.ri += 1;
      }
      return;
    }

    if (st.kind === 'order') {
      a.orderTarget = 1;
      a.speedCur *= Math.max(0, 1 - dt * 8);
      turnToward(a, Math.PI, dt, 6);
      st.timer -= dt;
      if (st.timer <= 0) {
        releaseOrder(a);
        a.orderTarget = 0;
        stats.orderDone++;
        completeStep(a);
      }
      return;
    }

    if (st.kind === 'sit') {
      const seat = seatsById[st.seat];
      // 平滑靠拢座位点 / 起身时滑回椅前站位：限速 0.58 m/s，避免一帧内弹到座位（瞬移感）
      const sp = a.rig.root.position;
      const tx = st.phase === 'up' ? seat.approach[0] : seat.x;
      const tz = st.phase === 'up' ? seat.approach[1] : seat.z;
      const dx = tx - sp.x, dz = tz - sp.z;
      const dRem = Math.hypot(dx, dz);
      if (dRem > 1e-4) {
        const step = Math.min(dRem, 0.58 * dt);
        sp.x += (dx / dRem) * step;
        sp.z += (dz / dRem) * step;
      }
      sp.y = seat.y;
      if (st.phase === 'down') {
        a.sitTarget = 1;
        a.speedCur = 0;
        turnToward(a, seat.rotY, dt, 8);
        if (a.sitBlend >= 0.999 && dRem < 0.015) {
          st.phase = 'hold';
          st.timer = st.duration;
          stats.sitStarted++;
        }
      } else if (st.phase === 'hold') {
        a.sitTarget = 1;
        turnToward(a, seat.rotY, dt, 8);
        st.timer -= dt;
        if (st.timer <= 0) {
          st.phase = 'up';
          stats.standStarted++;
        }
      } else { // up
        a.sitTarget = 0;
        if (a.sitBlend <= 0.001 && dRem < 0.015) {
          releaseSeat(a);
          completeStep(a);
        }
      }
      return;
    }

    if (st.kind === 'stay') {
      a.orderTarget = 1;
      a.speedCur *= Math.max(0, 1 - dt * 8);
      turnToward(a, a.faceYaw, dt, 6);
      st.timer -= dt;
      if (st.timer <= 0) {
        releaseStay(a);
        a.orderTarget = 0;
        stats.stayDone++;
        completeStep(a);
      }
      return;
    }

    if (st.kind === 'stairs') {
      const path = st.path;
      const p = a.rig.root.position;
      // 接近落脚点时出口被非楼梯上的人占着：在最后一级稍候，避免落地瞬间与人重叠
      if (path.total - st.s < 0.22) {
        const end = path.pts[path.pts.length - 1];
        let blocked = false;
        for (const b of agents) {
          if (b === a || b.removed || isOnStairs(b)) continue;
          const bp = b.rig.root.position;
          if (Math.abs(bp.y - end[2]) > 1.1) continue;
          if (Math.hypot(bp.x - end[0], bp.z - end[1]) < 0.3) { blocked = true; break; }
        }
        if (blocked) { a.speedCur *= Math.max(0, 1 - dt * 6); return; }
      }
      const sp = Math.max(0.46, a.maxSpeed * 0.78);
      a.speedCur += (sp - a.speedCur) * Math.min(1, dt * 6);
      st.s = Math.min(path.total, st.s + a.speedCur * dt);
      const cur = samplePolyline(path, st.s);
      const ahead = samplePolyline(path, Math.min(path.total, st.s + 0.16));
      const here = samplePolyline(path, Math.max(0, st.s - 0.06));
      let dx = ahead[0] - here[0], dz = ahead[1] - here[1];
      if (Math.hypot(dx, dz) < 1e-4) { dx = Math.sin(a.yaw); dz = Math.cos(a.yaw); }
      const desired = Math.atan2(dx, dz);
      a.yaw += clamp(angDelta(a.yaw, desired), -9 * dt, 9 * dt);
      const moved = Math.hypot(cur[0] - p.x, cur[1] - p.z);
      p.x = cur[0]; p.z = cur[1]; p.y = cur[2];
      a.walkPhase += moved * 6.0;
      if (st.s >= path.total - 1e-4) {
        const last = path.pts[path.pts.length - 1];
        p.x = last[0]; p.z = last[1]; p.y = last[2];
        if (st.dir === 'up') { a.zone = 'upper'; a.node = 'UTOP'; stats.stairsUp++; }
        else { a.zone = 'int'; a.node = 'GSB'; stats.stairsDown++; }
        a.speedCur = 0;
        a.faceYaw = a.yaw;
        completeStep(a);
      }
      return;
    }

    if (st.kind === 'door') {
      const slots = DOOR_SLOTS[st.side];
      const dpos = a.rig.root.position;
      if (st.phase === 'queue') {
        const q = doorQueues[st.side];
        const idx = q.indexOf(a);
        const sp = slots[Math.min(Math.max(idx, 0), slots.length - 1)];
        let arrived = steer(a, sp[0], sp[1], dt, a.maxSpeed * 0.95, 0.06);
        if (!arrived) {
          // 排队站位被占 / 被挤开：已在站位附近且长时间不到位时按已就位处理，避免原地打转
          const dq = Math.hypot(sp[0] - dpos.x, sp[1] - dpos.z);
          if (dq < (idx === 0 ? 0.3 : 0.55)) {
            st.waitT = (st.waitT || 0) + dt;
            if (st.waitT > (idx === 0 ? 0.8 : 0.7)) arrived = true;
          } else if (st.waitT) st.waitT = 0;
        }
        if (arrived) {
          a.speedCur *= Math.max(0, 1 - dt * 8);
          turnToward(a, a.faceYaw, dt, 6);
          if (idx === 0 && !lockOwner && doorOpenFrac() >= 0.86) {
            q.splice(idx, 1);
            lockOwner = a;
            st.phase = 'cross';
          }
        }
      } else { // cross
        const tgt = st.dir === 'in' ? DOOR_IN : EXT_NODES.DO;
        let arrived = steer(a, tgt[0], tgt[1], dt, Math.max(a.maxSpeed * 1.1, 0.82), 0.07);
        if (!arrived) {
          // 穿门终点被路人短暂挡住：已在门口近处却迟迟到不了时放行
          const dc = Math.hypot(tgt[0] - dpos.x, tgt[1] - dpos.z);
          if (dc < 0.42) {
            st.crossT = (st.crossT || 0) + dt;
            if (st.crossT > 0.6) arrived = true;
          } else if (st.crossT) st.crossT = 0;
        }
        if (arrived) {
          if (lockOwner === a) lockOwner = null;
          if (st.dir === 'in') { a.zone = 'int'; a.node = 'DIN'; stats.enterDoor++; }
          else { a.zone = 'ext'; a.node = 'DO'; stats.exitDoor++; }
          a.faceYaw = st.dir === 'in' ? Math.PI : 0;
          completeStep(a);
        }
      }
      return;
    }

    if (st.kind === 'leave') {
      // 走到离场点即移除，不做缩小过渡
      a.speedCur = 0;
      stats.despawned++;
      finalize(a);
    }
  }

  /* ---------- 自动门联动 ---------- */
  function updateDoorAuto(dt, opts) {
    let need = false;
    for (const a of agents) {
      const st = a.steps[a.stepIdx];
      if (st && st.kind === 'door') { need = true; break; }
    }
    if (!doorCtrl) return;
    if (need) {
      doorHold = 0;
      if (!doorCtrl.isOpen()) {
        if (opts && opts.instantDoor) doorCtrl.set(true, { instant: true });
        else doorCtrl.set(true);
        autoDoor = true;
        stats.doorAutoOpened++;
      }
    } else if (autoDoor) {
      doorHold += dt;
      if (doorHold > 0.8) {
        if (doorCtrl.isOpen()) {
          if (opts && opts.instantDoor) doorCtrl.set(false, { instant: true });
          else doorCtrl.set(false);
          stats.doorAutoClosed++;
        }
        autoDoor = false;
        doorHold = 0;
      }
    }
  }

  /* ---------- 角色间软排斥 ---------- */
  function separate() {
    const R = 0.34; // 身体软碰撞直径（略小于肩宽，窄走道内可侧身通过）
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (a.removed || isLeaving(a) || isOnStairs(a)) continue;
        for (let j = i + 1; j < agents.length; j++) {
          const b = agents[j];
          if (b.removed || isLeaving(b) || isOnStairs(b)) continue;
          if (Math.abs(a.rig.root.position.y - b.rig.root.position.y) > 1.2) continue;
          let dx = b.rig.root.position.x - a.rig.root.position.x;
          let dz = b.rig.root.position.z - a.rig.root.position.z;
          let d = Math.hypot(dx, dz);
          const minD = R * (a.baseScale + b.baseScale) / 2;
          if (d >= minD) continue;
          const fa = isFixed(a), fb = isFixed(b);
          if (fa && fb) continue;
          if (d < 1e-4) { dx = (i % 2 ? 1 : -1); dz = 0.001; d = 1; }
          const nx = dx / d, nz = dz / d;
          // 单帧弹开限幅：大重叠分多帧化解，避免落地/交错瞬间一帧弹开 10cm+ 的跳变
          const ov = Math.min(minD - d, 0.05);
          if (fa) {
            b.rig.root.position.x += nx * ov; b.rig.root.position.z += nz * ov;
          } else if (fb) {
            a.rig.root.position.x -= nx * ov; a.rig.root.position.z -= nz * ov;
          } else {
            a.rig.root.position.x -= nx * ov * 0.5; a.rig.root.position.z -= nz * ov * 0.5;
            b.rig.root.position.x += nx * ov * 0.5; b.rig.root.position.z += nz * ov * 0.5;
          }
        }
      }
    }
  }

  /* ---------- 姿态 ---------- */
  function applyPose(a, dt) {
    const r = a.rig;
    a.sitBlend = clamp(a.sitBlend + clamp(a.sitTarget - a.sitBlend, -dt / 0.5, dt / 0.5), 0, 1);
    a.orderBlend += (a.orderTarget - a.orderBlend) * Math.min(1, dt * 7);
    const sit = smooth(a.sitBlend);
    const ord = a.orderBlend;
    const moving = clamp(a.speedCur / 0.95, 0, 1) * (1 - sit);
    a.walkAmp += (moving - a.walkAmp) * Math.min(1, dt * 8);
    const sw = Math.sin(a.walkPhase) * a.walkAmp;
    const bob = Math.abs(Math.sin(a.walkPhase)) * 0.018 * a.walkAmp;

    r.pelvis.position.y = lerp(HIP_STAND, HIP_SIT, sit) + bob;
    const fwdL = sw * 0.55, fwdR = -sw * 0.55;
    r.legL.rotation.x = -fwdL - (Math.PI / 2) * sit;
    r.legR.rotation.x = -fwdR - (Math.PI / 2) * sit;
    r.kneeL.rotation.x = (Math.PI / 2) * sit + Math.max(0, sw) * 0.55 * a.walkAmp;
    r.kneeR.rotation.x = (Math.PI / 2) * sit + Math.max(0, -sw) * 0.55 * a.walkAmp;

    // 手臂与同侧腿反向摆动；坐下后双臂前搭，点餐时右臂前伸
    let aLx = -0.04 + sw * 0.42;
    let aRx = -0.04 - sw * 0.42;
    let eL = -0.14, eR = -0.14;
    aLx = lerp(aLx, -0.55, sit);
    aRx = lerp(aRx, -0.55, sit);
    eL = lerp(eL, -0.85, sit);
    eR = lerp(eR, -0.85, sit);
    aRx = lerp(aRx, -1.15, ord);
    eR = lerp(eR, -0.45, ord);
    r.armL.rotation.set(aLx, 0, -0.06);
    r.armR.rotation.set(aRx, 0, 0.06 - 0.12 * ord);
    r.elbowL.rotation.x = eL;
    r.elbowR.rotation.x = eR;
    r.headGrp.rotation.x = 0.05 * Math.sin(a.age * 1.3) + 0.1 * ord * Math.sin(a.age * 4.0);
    r.headGrp.rotation.y = 0.22 * ord * Math.sin(a.age * 1.8);
  }

  /* ---------- 每步推进 ---------- */
  function advance(dt, opts) {
    if (!(dt > 0)) return;
    const prev = new Map();
    for (const a of agents) prev.set(a, [a.rig.root.position.x, a.rig.root.position.z]);

    updateDoorAuto(dt, opts);

    const snapshot = agents.slice();
    for (const a of snapshot) {
      if (a.removed) continue;
      updateAgent(a, dt);
    }
    separate();

    for (const a of agents) {
      if (a.removed) continue;
      const p = a.rig.root.position;
      const cur = a.steps[a.stepIdx];
      const onStairs = cur && cur.kind === 'stairs' && cur.started;
      if (cur && cur.kind === 'sit') {
        p.y = seatsById[cur.seat].y;
      } else if (!isFixed(a) && !isLeaving(a) && !onStairs) {
        resolveObstacles(p, 0.15, a.zone === 'upper' ? 'upper' : 'ground');
        p.y = a.zone === 'upper' ? UP_Y : groundYAt(p.x, p.z);
      }
      a.rig.root.rotation.y = a.yaw;
      applyPose(a, dt);
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnTimer = 3.2 + rng() * 3.0;
      trySpawn();
    }

    // 统计：单步最大位移 / 角色间最近距离（用于自动化验收）
    let maxDelta = 0;
    for (const a of agents) {
      if (a.removed) continue;
      const pv = prev.get(a);
      if (!pv) continue;
      const d = Math.hypot(a.rig.root.position.x - pv[0], a.rig.root.position.z - pv[1]);
      if (d > maxDelta) maxDelta = d;
    }
    if (maxDelta > stats.maxDelta) stats.maxDelta = maxDelta;
    if (maxDelta / dt > stats.maxDeltaPerSec) stats.maxDeltaPerSec = maxDelta / dt;

    let minPair = Infinity;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      if (a.removed || isLeaving(a) || isOnStairs(a)) continue;
      for (let j = i + 1; j < agents.length; j++) {
        const b = agents[j];
        if (b.removed || isLeaving(b) || isOnStairs(b)) continue;
        if (Math.abs(a.rig.root.position.y - b.rig.root.position.y) > 1.2) continue;
        const d = Math.hypot(a.rig.root.position.x - b.rig.root.position.x, a.rig.root.position.z - b.rig.root.position.z);
        if (d < minPair) minPair = d;
      }
    }
    if (minPair < stats.minPairDist) stats.minPairDist = minPair;
  }

  seedInitial();

  /* ---------- 对外接口 ---------- */
  function update(dt) {
    if (paused) return;
    advance(dt, { instantDoor: false });
  }
  function step(seconds, opts = {}) {
    const dt = 1 / 30;
    const n = Math.max(1, Math.round(seconds / dt));
    const instant = opts.instantDoor !== false;
    for (let i = 0; i < n; i++) advance(dt, { instantDoor: instant });
    return getStats();
  }
  function reset() {
    // 若是人群自动打开的门，复位时一并关上；用户手动打开的门保持不动
    if (autoDoor && doorCtrl && doorCtrl.isOpen()) doorCtrl.set(false, { instant: true });
    for (const a of agents.slice()) finalize(a);
    for (const s of seats) s.taken = null;
    for (const o of orderSpots) o.taken = null;
    for (const s of upperStaySpots) s.taken = null;
    doorQueues.out.length = 0;
    doorQueues.in.length = 0;
    lockOwner = null;
    autoDoor = false;
    doorHold = 0;
    resetStats();
    idSeq = 0;
    seedInitial();
  }
  function getStats() {
    const counts = {};
    for (const a of agents) {
      const st = a.steps[a.stepIdx];
      const k = st ? st.kind + (st.kind === 'door' ? ':' + st.phase : st.kind === 'sit' ? ':' + st.phase : '') : 'none';
      counts[k] = (counts[k] || 0) + 1;
    }
    return {
      alive: agents.length,
      paused,
      autoDoor,
      doorOpen: doorCtrl ? doorCtrl.isOpen() : null,
      doorAngle: doorCtrl ? +doorCtrl.getAngle().toFixed(3) : null,
      stats: { ...stats },
      counts,
    };
  }
  function getAgents() {
    return agents.map((a) => {
      const st = a.steps[a.stepIdx];
      return {
        id: a.id, role: a.role,
        kind: st ? st.kind : 'done', phase: st && st.phase ? st.phase : '',
        x: +a.rig.root.position.x.toFixed(3), y: +a.rig.root.position.y.toFixed(3), z: +a.rig.root.position.z.toFixed(3),
        yaw: +a.yaw.toFixed(3), speed: +a.speedCur.toFixed(2),
        sitBlend: +a.sitBlend.toFixed(2), zone: a.zone, node: a.node,
        seat: st && st.kind === 'sit' ? st.seat : null,
        seatId: a.seatId, orderId: a.orderId, stayId: a.stayId,
        stay: st && st.kind === 'stay' ? st.spot : null,
        target: st && st.kind === 'move' ? st.to : st && st.kind === 'order' ? st.spot : st && st.kind === 'door' ? (st.dir || null) : st && st.kind === 'stairs' ? st.dir : null,
        onStairs: isOnStairs(a),
        stepIdx: a.stepIdx, steps: a.steps.length,
        inScene: !!a.rig.root.parent,
      };
    });
  }

  // 摆放合法性诊断：返回与障碍物/边界/地面高度的冲突列表（供自动化验收）
  function checkPlacement(r = 0.05) {
    const issues = [];
    for (const a of agents) {
      if (a.removed) continue;
      const p = a.rig.root.position;
      const st = a.steps[a.stepIdx];
      const onStairs = st && st.kind === 'stairs' && st.started;
      const sitting = st && st.kind === 'sit';
      if (Math.abs(p.x) > 10.8 || Math.abs(p.z) > 9.4) issues.push({ id: a.id, why: 'bounds', x: +p.x.toFixed(2), z: +p.z.toFixed(2) });
      if (!onStairs && !sitting) {
        const up = a.zone === 'upper';
        const circles = up ? UPPER_CIRCLES : CIRCLES;
        const rects = up ? UPPER_RECTS : RECTS;
        for (const c of circles) {
          const d = Math.hypot(p.x - c[0], p.z - c[1]);
          if (d < c[2] + r - 0.005) issues.push({ id: a.id, why: 'circle', x: +p.x.toFixed(2), z: +p.z.toFixed(2), d: +d.toFixed(2) });
        }
        for (const q of rects) {
          if (p.x > q[0] - r + 0.005 && p.x < q[1] + r - 0.005 && p.z > q[2] - r + 0.005 && p.z < q[3] + r - 0.005) {
            issues.push({ id: a.id, why: 'rect', x: +p.x.toFixed(2), z: +p.z.toFixed(2) });
          }
        }
      }
      if (!onStairs) {
        const gy = sitting && seatsById[st.seat] ? seatsById[st.seat].y : a.zone === 'upper' ? UP_Y : groundYAt(p.x, p.z);
        if (Math.abs(p.y - gy) > 0.04) issues.push({ id: a.id, why: 'y', y: +p.y.toFixed(3), gy: +gy.toFixed(3) });
      }
    }
    return issues;
  }

  const api = {
    root, seats, orderSpots, upperStaySpots, stats,
    update, step, reset, getStats, getAgents, checkPlacement,
    setPaused: (v) => { paused = !!v; },
    isPaused: () => paused,
  };
  return api;
}
