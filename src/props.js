import * as THREE from 'three';
import { box, plane, tubeBetween } from './helpers.js';
import { bevelSlab, bevelSlabRing, rbox, cyl, lathe } from './parts.js';
import { L, makeBush, makeSmallTree, makeRock } from './building.js';
import * as T from './textures.js';
import { registerObject, createPart } from './registry.js';

const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };

/* ------------------------------- 长椅 ------------------------------- */
function makeBench(M) {
  const g = new THREE.Group();
  // 座板 3 根木条（带倒角与小缝）
  for (const z of [-0.135, 0, 0.135]) {
    g.add(rbox(1.56, 0.045, 0.115, 0.02, M.benchWood, 0, 0.4625, z));
  }
  // 靠背 2 根木条（后仰）
  for (const y of [0.69, 0.845]) {
    const slat = rbox(1.56, 0.11, 0.045, 0.018, M.benchWood, 0, y, -0.204 - (y - 0.69) * 0.168);
    slat.rotation.x = -0.17;
    g.add(slat);
  }
  // 两侧支架：前后腿、侧撑、靠背立柱、扶手
  for (const x of [-0.62, 0.62]) {
    g.add(rbox(0.05, 0.44, 0.05, 0.016, M.darkMetal, x, 0.22, 0.16));
    g.add(rbox(0.05, 0.44, 0.05, 0.016, M.darkMetal, x, 0.22, -0.17));
    g.add(rbox(0.055, 0.055, 0.46, 0.018, M.darkMetal, x, 0.41, -0.005));
    // 靠背立柱（与靠背同角度倾斜）
    const post = rbox(0.05, 0.56, 0.05, 0.016, M.darkMetal, x, 0.66, -0.255);
    post.rotation.x = -0.17;
    g.add(post);
    // 扶手与扶手前支撑
    g.add(rbox(0.06, 0.045, 0.47, 0.02, M.darkMetal, x, 0.665, -0.02));
    g.add(rbox(0.05, 0.2, 0.05, 0.016, M.darkMetal, x, 0.555, 0.19));
    // 四只脚垫
    g.add(rbox(0.075, 0.02, 0.075, 0.01, M.darkMetal, x, 0.01, 0.16));
    g.add(rbox(0.075, 0.02, 0.075, 0.01, M.darkMetal, x, 0.01, -0.17));
  }
  // 前后横撑
  g.add(rbox(1.2, 0.035, 0.035, 0.012, M.darkMetal, 0, 0.2, 0.16));
  g.add(rbox(1.2, 0.035, 0.035, 0.012, M.darkMetal, 0, 0.2, -0.17));
  return g;
}

/* ------------------------------- 垃圾桶 ----------------------------- */
function makeTrashBin(M) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#4d4a46', roughness: 0.6, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: '#141210', roughness: 1 });
  // 车削桶身（底沿外翻、桶口收圆）
  g.add(lathe([
    [0.212, 0], [0.212, 0.035], [0.2, 0.05], [0.2, 0.075], [0.214, 0.13],
    [0.226, 0.32], [0.23, 0.6], [0.238, 0.645], [0.238, 0.668], [0.222, 0.672],
    [0.212, 0.66], [0.2, 0.66], [0.2, 0.63],
  ], mat, { segments: 20 }));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.229, 0.023, 8, 22), mat);
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.672; rim.castShadow = true; g.add(rim);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.221, 0.013, 6, 20), mat);
  band.rotation.x = Math.PI / 2; band.position.y = 0.33; g.add(band);
  // 桶口内胆（下沉的深色内壁）
  g.add(cyl(0.2, 0.2, 0.02, dark, 0, 0.645, 0, { seg: 20, cast: false }));
  // 桶身竖向压筋
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.31;
    g.add(box(0.02, 0.42, 0.022, mat, Math.cos(a) * 0.213, 0.4, Math.sin(a) * 0.213, { ry: -a }));
  }
  return g;
}

/* ------------------------------- 自行车 ----------------------------- */
function makeBike(M) {
  const g = new THREE.Group();
  const R = 0.32;
  const hubY = R + 0.02;
  for (const x of [-0.5, 0.5]) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(R, 0.03, 8, 26), M.tire);
    tire.position.set(x, hubY, 0); tire.castShadow = true; g.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.045, 0.012, 6, 24), M.bronzeLight);
    rim.position.set(x, hubY, 0); rim.castShadow = true; g.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.07, 10), M.darkMetal);
    hub.rotation.x = Math.PI / 2; hub.position.set(x, hubY, 0); g.add(hub);
    // 辐条：4 根细杆十字交叉
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 2 * (R - 0.05), 4), M.bronzeLight);
      sp.position.set(x, hubY, 0); sp.rotation.z = (i * Math.PI) / 4; g.add(sp);
    }
    // 挡泥板（半圆弧管）
    const fender = new THREE.Mesh(new THREE.TorusGeometry(R + 0.045, 0.02, 5, 14, 1.9), M.bikeRed);
    fender.position.set(x, hubY, 0);
    fender.rotation.z = x < 0 ? 0.55 : 0.75;
    fender.castShadow = true; g.add(fender);
    // 挡泥板支杆（从轴心到弧尾）
    const a = (x < 0 ? 0.55 : 0.75) + 1.9;
    g.add(tubeBetween(
      new THREE.Vector3(x, hubY, 0.012),
      new THREE.Vector3(x + (R + 0.045) * Math.cos(a), hubY + (R + 0.045) * Math.sin(a), 0.012),
      0.009, M.bronzeLight, 6,
    ));
  }
  const V = (x, y) => new THREE.Vector3(x, y, 0);
  const rear = V(-0.5, hubY), front = V(0.5, hubY);
  const bracket = V(-0.06, 0.32), seatTop = V(-0.23, 0.82), headTop = V(0.31, 0.9), headBot = V(0.37, 0.7);
  const tubes = [[rear, bracket], [rear, seatTop], [bracket, seatTop], [seatTop, headTop], [bracket, headBot], [headBot, headTop], [headBot, front]];
  for (const [a, b] of tubes) g.add(tubeBetween(a, b, 0.027, M.bikeRed, 8));
  // 前叉（双叉腿）
  g.add(tubeBetween(headBot, front, 0.026, M.bikeRed, 8));
  // 立管与车把
  g.add(tubeBetween(headTop, V(0.3, 1.02), 0.02, M.darkMetal, 8));
  g.add(tubeBetween(new THREE.Vector3(0.3, 1.02, -0.18), new THREE.Vector3(0.3, 1.02, 0.18), 0.019, M.darkMetal, 8));
  for (const s of [-1, 1]) g.add(rbox(0.042, 0.042, 0.1, 0.019, M.tire, 0.3, 1.02, s * 0.205));
  // 座管与车座
  g.add(tubeBetween(seatTop, V(-0.245, 0.872), 0.02, M.darkMetal, 8));
  const saddle = rbox(0.27, 0.06, 0.14, 0.03, M.tire, -0.25, 0.9, 0);
  saddle.rotation.z = 0.06; g.add(saddle);
  // 齿盘、曲柄与踏板
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.01, 6, 16), M.bronzeLight);
  ring.position.set(-0.06, 0.32, 0.045); ring.castShadow = true; g.add(ring);
  const armA = rbox(0.018, 0.15, 0.014, 0.006, M.darkMetal, -0.06, 0.32, 0.052);
  armA.rotation.z = 0.9; g.add(armA);
  const armB = rbox(0.018, 0.15, 0.014, 0.006, M.darkMetal, -0.06, 0.32, -0.052);
  armB.rotation.z = 0.9 + Math.PI; g.add(armB);
  g.add(rbox(0.09, 0.022, 0.06, 0.008, M.darkMetal, 0.002, 0.268, 0.09));
  g.add(rbox(0.09, 0.022, 0.06, 0.008, M.darkMetal, -0.122, 0.372, -0.09));
  // 车筐（带翻边）与安装支架
  g.add(rbox(0.25, 0.18, 0.29, 0.035, M.bronze, 0.52, 0.84, 0));
  g.add(rbox(0.27, 0.03, 0.31, 0.02, M.bronzeLight, 0.52, 0.928, 0));
  g.add(tubeBetween(V(0.33, 0.9), V(0.42, 0.86), 0.014, M.darkMetal, 6));
  g.add(tubeBetween(V(0.37, 0.735), V(0.45, 0.77), 0.012, M.darkMetal, 6));
  // 脚撑（落在 +Z 一侧地面）
  g.add(tubeBetween(new THREE.Vector3(-0.3, 0.3, 0.03), new THREE.Vector3(-0.36, 0.012, 0.23), 0.012, M.darkMetal, 6));
  return g;
}

/* ------------------------------- 自行车停放架 ----------------------- */
function makeHoop(M) {
  const g = new THREE.Group();
  const HW = 0.40; // 架宽半宽：内净半宽 0.374m > 车轮外缘半径 0.357m，前轮可整圈插入拱洞
  const pts = [new THREE.Vector3(-HW, 0.015, 0), new THREE.Vector3(-HW, 0.42, 0)];
  for (let i = 0; i <= 10; i++) {
    const th = Math.PI - (i / 10) * Math.PI;
    pts.push(new THREE.Vector3(HW * Math.cos(th), 0.76 + HW * Math.sin(th), 0));
  }
  pts.push(new THREE.Vector3(HW, 0.42, 0), new THREE.Vector3(HW, 0.015, 0));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const geo = new THREE.TubeGeometry(curve, 48, 0.026, 8, false);
  const m = new THREE.Mesh(geo, M.darkMetal);
  m.castShadow = true; m.receiveShadow = true; g.add(m);
  // 两组地脚法兰（带螺栓）
  for (const s of [-1, 1]) {
    g.add(cyl(0.06, 0.068, 0.026, M.darkMetal, s * HW, 0.013, 0, { seg: 12 }));
    for (const dz of [-0.038, 0.038]) {
      g.add(cyl(0.011, 0.011, 0.014, M.bronzeLight, s * HW, 0.032, dz, { seg: 6 }));
    }
  }
  return g;
}

/* ------------------------------- 立式导视牌 ------------------------- */
export function makePylon(M) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#cfc9bd', roughness: 0.85 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: '#b9b3a7', roughness: 0.88 });

  // 两级石质底座
  g.add(rbox(1.26, 0.18, 0.88, 0.035, stoneDark, 0, 0.09, 0));
  g.add(rbox(1.04, 0.12, 0.66, 0.03, stone, 0, 0.24, 0));
  // 牌身
  g.add(rbox(0.84, 1.48, 0.44, 0.03, stone, 0, 1.04, 0));
  // 信息面板：古铜压框 + 深色贴图面
  g.add(rbox(0.76, 1.0, 0.04, 0.02, M.bronze, 0, 1.04, 0.21));
  g.add(plane(0.69, 0.93, M.print(T.pylonInfoTexture()), { x: 0, y: 1.04, z: 0.2325 }));
  // 灯箱石托与金色束腰
  g.add(rbox(0.92, 0.07, 0.52, 0.022, stoneDark, 0, 1.805, 0));
  g.add(rbox(1.0, 0.03, 0.56, 0.01, M.archYellowDark, 0, 2.635, 0));
  // 顶部红色灯箱
  g.add(rbox(0.98, 0.84, 0.54, 0.035, M.signRed, 0, 2.22, 0));
  g.add(plane(0.93, 0.8, M.decal(T.pylonHeaderTexture()), { x: 0, y: 2.22, z: 0.273 }));
  g.add(rbox(1.06, 0.07, 0.62, 0.026, M.signRed, 0, 2.675, 0));
  return g;
}

/* ------------------------------- 盆栽 ------------------------------- */
function makePot(M, x, z, kind = 0, scale = 1) {
  const g = new THREE.Group();
  const mat = kind ? M.potTerracotta : M.potStone;
  // 接水托盘
  g.add(cyl(0.265, 0.28, 0.035, mat, 0, 0.0175, 0, { seg: 20 }));
  // 盆身（上宽下窄）
  g.add(cyl(0.235, 0.16, 0.36, mat, 0, 0.23, 0, { seg: 20 }));
  // 盆沿（外翻厚口 + 滚边）
  g.add(cyl(0.278, 0.262, 0.07, mat, 0, 0.425, 0, { seg: 20 }));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.012, 6, 22), mat);
  lip.rotation.x = Math.PI / 2; lip.position.y = 0.46; lip.castShadow = true; g.add(lip);
  // 盆土
  g.add(cyl(0.232, 0.232, 0.02, M.soil, 0, 0.44, 0, { seg: 20 }));
  const rnd = T.rng(kind * 17 + 3);
  g.add(makeBush(M, 0, 0.448, 0, 0.3, 1 + kind, rnd));
  g.scale.setScalar(scale);
  g.position.set(x, L.PLAZA_Y, z);
  return g;
}

/* ------------------------------- 主入口：布置所有广场景观 ------------ */
export function buildPlaza(M) {
  const g = new THREE.Group();
  const rnd = T.rng(2026);
  const PZ = L.PLAZA_Y;

  // 圆角石砌树池/花池：环形压顶石 + 内填种植土（土面低于石沿约 2.5cm）
  const addBed = (target, w, d, r, x, z, h = 0.16) => {
    const curb = bevelSlabRing(w, d, r, w - 0.26, d - 0.26, Math.max(0.04, r - 0.13), h, M.curb, { y: PZ, bevel: 0.022 });
    curb.position.x = x; curb.position.z = z; target.add(curb);
    const soil = bevelSlab(w - 0.24, d - 0.24, Math.max(0.04, r - 0.12), h - 0.03, M.soil, { y: PZ + 0.005, bevel: 0.02 });
    soil.position.x = x; soil.position.z = z; target.add(soil);
    return PZ + 0.005 + (h - 0.03); // 实际土面高度（soil 顶面）
  };

  /* ---- 左前角大树与树池 ---- */
  const treeL = createPart(g, {
    id: 'plaza-tree-left', name: '左前角大树', cat: '景观',
    desc: '左前角树池里的主景树，树下配灌木、景石与石砌池沿。',
  });
  {
    const soilTop = addBed(treeL, 2.4, 2.1, 0.8, -8.6, 6.4);
    treeL.add(makeSmallTree(M, -8.65, soilTop - 0.03, 6.45, 3.25, 1.2, rnd));
    treeL.add(makeBush(M, -9.35, soilTop, 5.98, 0.38, 1, rnd));
    treeL.add(makeBush(M, -7.85, soilTop, 7.0, 0.36, 3, rnd));
    treeL.add(makeBush(M, -9.25, soilTop, 6.95, 0.33, 4, rnd));
    treeL.add(makeRock(M, -8.0, soilTop - 0.04, 5.78, 0.22, 1));
    treeL.add(makeRock(M, -9.22, soilTop - 0.04, 6.62, 0.17, 2));
  }

  /* ---- 右后大树 ---- */
  const treeR = createPart(g, {
    id: 'plaza-tree-right', name: '右后角大树', cat: '景观',
    desc: '右后角树池里的主景树，与左前大树隔广场呼应，池内配灌木与景石。',
  });
  {
    const soilTop = addBed(treeR, 2.3, 2.1, 0.8, 8.75, -5.85);
    treeR.add(makeSmallTree(M, 8.8, soilTop - 0.03, -5.88, 3.35, 1.25, rnd));
    treeR.add(makeBush(M, 9.5, soilTop, -5.25, 0.4, 1, rnd));
    treeR.add(makeBush(M, 8.0, soilTop, -6.32, 0.38, 3, rnd));
    treeR.add(makeBush(M, 9.45, soilTop, -6.42, 0.34, 4, rnd));
    treeR.add(makeRock(M, 8.15, soilTop - 0.04, -5.4, 0.2, 0));
    treeR.add(makeRock(M, 9.5, soilTop - 0.04, -5.92, 0.16, 3));
  }

  /* ---- 正面中央花坛 ---- */
  const bed = createPart(g, {
    id: 'plaza-flowerbed', name: '中央花坛', cat: '景观',
    desc: '正面中央的圆角石砌花坛，内有灌木丛、小树、成簇花点与景石，池沿带倒角压顶。',
  });
  {
    const top = addBed(bed, 6.1, 2.42, 0.98, 0.35, 7.2, 0.17);
    const spots = [
      [-1.9, 7.25, 0.44, 3], [-0.95, 7.55, 0.4, 4], [-0.05, 7.08, 0.47, 2],
      [0.85, 7.48, 0.43, 1], [1.72, 7.1, 0.45, 3], [2.55, 7.4, 0.36, 4],
      [0.35, 6.75, 0.3, 0], [-1.3, 6.85, 0.3, 2], [1.35, 7.95, 0.3, 2],
    ];
    for (const [x, z, r, c] of spots) bed.add(makeBush(M, x, top, z, r, c, rnd));
    bed.add(makeSmallTree(M, 2.45, top - 0.02, 7.02, 1.45, 0.5, rnd));
    // 花点：短茎 + 1~3 朵小花头，根部落在土面
    const stemGeo = new THREE.CylinderGeometry(0.007, 0.01, 0.11, 5);
    const headGeo = new THREE.SphereGeometry(0.036, 6, 5);
    const fcols = M.flowers;
    for (let i = 0; i < 20; i++) {
      const fx = -2.05 + rnd() * 4.5;
      const fz = 6.72 + rnd() * 1.0;
      const stem = new THREE.Mesh(stemGeo, M.leaf[i % M.leaf.length]);
      stem.position.set(fx, top + 0.05, fz); stem.castShadow = true; bed.add(stem);
      const n = 1 + (i % 3);
      for (let k = 0; k < n; k++) {
        const hd = new THREE.Mesh(headGeo, fcols[(i + k) % fcols.length]);
        const a = (k / n) * Math.PI * 2 + i;
        hd.position.set(fx + Math.cos(a) * 0.035, top + 0.105 + k * 0.012, fz + Math.sin(a) * 0.035);
        hd.castShadow = true; bed.add(hd);
      }
    }
    bed.add(makeRock(M, -2.35, top - 0.04, 7.55, 0.19, 1));
    bed.add(makeRock(M, 0.5, top - 0.04, 7.9, 0.16, 2));
    bed.add(makeRock(M, 1.25, top - 0.04, 6.72, 0.14, 4));
  }

  /* ---- 沿街绿篱 ---- */
  const hedges = createPart(g, {
    id: 'plaza-hedges', name: '沿街绿篱', cat: '景观',
    desc: '沿广场左、右、后三侧外缘布置的矮石槽绿篱及点缀灌木，全部退进基座压边以内。',
  });
  const addHedge = (w, h, d, x, z, ry = 0, mi = 0) => {
    const grp = new THREE.Group();
    grp.add(rbox(w + 0.16, 0.09, d + 0.16, 0.03, M.curb, 0, 0.045, 0)); // 矮石槽
    grp.add(rbox(w, h, d, 0.16, M.hedges[mi % M.hedges.length], 0, 0.08 + h / 2, 0));
    grp.position.set(x, PZ, z);
    grp.rotation.y = ry;
    hedges.add(grp);
  };
  // 左侧沿街（靠基座外缘 x=-9.72，与右侧 9.72 镜像，离店墙留出 2.3m 通行步道；前端止于左前树池之前）
  addHedge(0.78, 0.52, 2.3, -9.72, -1.7, 0, 0);
  addHedge(0.78, 0.5, 2.0, -9.72, 2.45, 0, 1);
  // 右侧沿边（中心内收至 9.72，避开外圈石材压边）
  addHedge(0.78, 0.52, 2.3, 9.72, -1.7, 0, 0);
  addHedge(0.78, 0.5, 2.0, 9.72, 2.45, 0, 1);
  hedges.add(makeBush(M, 9.72, PZ, -3.3, 0.34, 3, rnd));
  hedges.add(makeBush(M, 9.62, PZ, 0.45, 0.33, 2, rnd));
  hedges.add(makeBush(M, 9.62, PZ, 3.95, 0.35, 4, rnd));
  // 后侧沿边（从背面看也不空）
  addHedge(2.3, 0.55, 0.7, -3.6, -8.05, 0, 0);
  addHedge(2.1, 0.55, 0.7, -1.1, -8.05, 0, 1);
  addHedge(2.1, 0.55, 0.7, 1.35, -8.05, 0, 0);
  // 左侧点缀灌木（与右侧镜像位置；半径略收，叶簇外缘留在铺装面内）
  hedges.add(makeBush(M, -9.72, PZ, -3.3, 0.30, 3, rnd));
  hedges.add(makeBush(M, -9.62, PZ, 0.45, 0.29, 2, rnd));
  hedges.add(makeBush(M, -9.62, PZ, 3.95, 0.31, 4, rnd));
  /* ---- 垃圾桶 ---- */
  const bin = put(makeTrashBin(M), -7.72, PZ, 4.75);
  registerObject({ id: 'plaza-trash', name: '垃圾桶', cat: '景观', desc: '深色金属圆桶，车削桶身带压筋与桶口卷边，位于左前树池旁。' }, bin);
  g.add(bin);

  /* ---- 自行车停放架 ---- */
  const rack = createPart(g, {
    id: 'plaza-bike-rack', name: '自行车停放架', cat: '景观',
    desc: '三组倒 U 形钢管停车架，横向排列于左前树池旁，每组带地脚法兰与螺栓；红色单车的前轮插在其中一组拱洞内。',
  });
  for (const [x, z, r] of [[-6.72, 6.75, 0.08], [-6.15, 6.62, 0.08], [-5.58, 6.5, 0.08]]) {
    const hoop = makeHoop(M);
    hoop.position.set(x, PZ, z);
    hoop.rotation.y = Math.PI / 2 + r; // 环面朝 Z 向并排，与行进方向垂直
    rack.add(hoop);
  }

  /* ---- 红色单车（停入中间一组停车架，车身沿架面法线穿过三组倒 U 拱）---- */
  const bike = makeBike(M);
  bike.position.set(-6, PZ, 7); // 前轮轮轴精确落在中间倒 U 架中心 (-6.15, 6.62)
  bike.rotation.order = 'YXZ';
  bike.rotation.y = 0.08 + Math.PI / 2; // 车身沿架面法线、轮面与架面平行：竖着停，前轮朝 +Z 插入拱洞，后轮在架外
  bike.rotation.x = 0.16; // 向脚撑一侧微侧倾（约 9°），车架下管让开倒 U 架近侧立腿
  bike.scale.setScalar(1.02); // 车轮外缘半径 0.357m < 拱内净半宽 0.374m；车把顶 1.06m < 拱内顶 1.13m
  registerObject({ id: 'plaza-bike', name: '红色单车', cat: '景观', desc: '前轮插入停车架拱洞、后轮落在架外的红色单车，带车筐、辐条、挡泥板、曲柄踏板与脚撑。' }, bike);
  g.add(bike);

  /* ---- 立式导视牌 ---- */
  const pylon = makePylon(M);
  pylon.position.set(5.1, PZ, 6.05);
  pylon.rotation.y = 0.3;
  registerObject({ id: 'plaza-pylon', name: '立式导视牌', cat: '招牌', desc: '红顶石材导视牌，两级倒角底座、古铜信息面板压框与金拱门灯箱。' }, pylon);
  g.add(pylon);

  /* ---- 长椅 ---- */
  const benches = [
    { id: 'plaza-bench-1', name: '长椅 · 右侧中段', x: 8.86, z: -1.7, ry: -Math.PI / 2 },
    { id: 'plaza-bench-2', name: '长椅 · 右侧前段', x: 8.86, z: 2.45, ry: -Math.PI / 2 },
  ];
  benches.forEach((b) => {
    const bench = makeBench(M);
    bench.position.set(b.x, PZ, b.z);
    bench.rotation.y = b.ry;
    registerObject({ id: b.id, name: b.name, cat: '景观', desc: '倒角木条座面与后仰靠背、深色金属腿架与扶手、前后横撑的长椅。' }, bench);
    g.add(bench);
  });

  /* ---- 门口与墙边盆栽（逐盆登记）---- */
  const pots = [
    ['门口左', -5.42, 3.58, 0, 1.0], ['门口右', -2.72, 3.66, 1, 0.95],
    ['转角前', 4.68, 1.05, 0, 0.9], ['转角后', 4.68, -1.55, 1, 0.9],
  ];
  pots.forEach(([label, x, z, kind, scale], i) => {
    const pot = makePot(M, x, z, kind, scale);
    registerObject({
      id: `plaza-pot-${i + 1}`, name: `盆栽 · ${label}`, cat: '景观',
      desc: `${kind ? '陶土' : '石质'}花盆，带托盘、外翻盆沿与滚边，种有修剪成球状的绿植。`,
    }, pot);
    g.add(pot);
  });

  return g;
}
