import * as THREE from 'three';
import {
  slab, ringSlab, box, plane, roundedBoxGeo, softBox, roundedRectShape, tubeBetween,
} from './helpers.js';
import {
  bevelSlab, bevelSlabRing, rbox, cyl, lathe, tube,
} from './parts.js';
import * as T from './textures.js';
import { registerObject, createPart } from './registry.js';

/** 场景布局常量（世界单位） */
export const L = {
  cx: -1.6, cz: -1.6, hw: 5.8, hd: 4.6, R: 1.3,
  PLAZA_Y: 1.24,
  GROUND_TOP: 4.44,
  F2: 4.86,
  GLASS_BOT: 4.98,
  GLASS_TOP: 8.16,
  ROOF_Y: 8.58,
  ISLAND_W: 21, ISLAND_D: 18, ISLAND_R: 3.1,
};

const put = (o, x, y, z) => { o.position.set(x, y, z); return o; };

/** 带厚度和正面贴花的招牌；可选金色包边与背面安装柱 */
export function makeSignPanel({ w, h, d = 0.12, r = 0.1, M, bodyMat, tex, decalScale = 0.985, trim = 0, trimMat = null }) {
  const g = new THREE.Group();
  const mat = bodyMat || M.signRed;
  if (trim > 0) {
    // 包边：略大一圈的衬板后退半个身位，露出金色边缘
    const frame = new THREE.Mesh(
      roundedBoxGeo(w + trim * 2, h + trim * 2, d * 0.66, r + trim * 0.55),
      trimMat || M.archYellowDark,
    );
    frame.position.z = -d * 0.12;
    frame.castShadow = true;
    frame.receiveShadow = true;
    g.add(frame);
  }
  const body = new THREE.Mesh(roundedBoxGeo(w, h, d, r), mat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const decal = new THREE.Mesh(
    new THREE.PlaneGeometry(w * decalScale, h * decalScale),
    M.decal(tex),
  );
  decal.position.z = d / 2 + 0.004;
  g.add(decal);
  // 背面四颗安装柱：让招牌与墙面/玻璃之间有明确的连接件
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.08, 8), M.darkMetal);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(sx * w * 0.31, sy * h * 0.3, -d / 2 - 0.034);
      g.add(bolt);
    }
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* 圆角展示基座                                                         */
/* ------------------------------------------------------------------ */

export function buildIsland(M) {
  const g = new THREE.Group();
  registerObject(
    { id: 'island', name: '展示基座', cat: '基座', desc: '圆角混凝土底盘、品牌红腰线与浅色人行道砖，是整个门店的舞台。' },
    g,
  );
  // 底层灰色石材（倒角）
  g.add(bevelSlab(L.ISLAND_W, L.ISLAND_D, L.ISLAND_R, 0.44, M.baseConcrete, { y: 0, bevel: 0.05 }));
  // 红色腰线（内收，带倒角）
  g.add(bevelSlab(L.ISLAND_W - 0.55, L.ISLAND_D - 0.55, L.ISLAND_R - 0.16, 0.53, M.redBand, { y: 0.4, bevel: 0.035 }));
  // 腰线顶部的深色阴影缝：交代人行道压顶在腰线之上的层次
  g.add(ringSlab(L.ISLAND_W - 0.24, L.ISLAND_D - 0.24, L.ISLAND_R - 0.12, L.ISLAND_W - 0.5, L.ISLAND_D - 0.5, L.ISLAND_R - 0.16, 0.035, M.shadowGap, { y: 0.895 }));
  // 顶层浅色人行道（倒角 + 外圈石材压边）
  g.add(bevelSlab(L.ISLAND_W - 0.12, L.ISLAND_D - 0.12, L.ISLAND_R - 0.06, 0.32, M.sidewalk, { y: 0.92, bevel: 0.04 }));
  g.add(ringSlab(L.ISLAND_W - 0.12, L.ISLAND_D - 0.12, L.ISLAND_R - 0.06, L.ISLAND_W - 0.5, L.ISLAND_D - 0.5, L.ISLAND_R - 0.28, 0.035, M.curb, { y: 1.205 }));
  return g;
}

/* ------------------------------------------------------------------ */
/* 门店主体                                                             */
/* ------------------------------------------------------------------ */

export function buildBuilding(M) {
  const root = new THREE.Group();
  const { cx, cz, hw, hd, R } = L;
  const frontZ = cz + hd;      // 3.0
  const rightX = cx + hw;      // 4.2
  const cornerFX = cx + hw - R; // 2.9
  const cornerFZ = cz + hd - R; // 1.7

  /* ---------- 一层：石材壳体（带门窗洞口与壁厚，内部为餐厅） ---------- */
  const shellGround = createPart(root, {
    id: 'shell-ground', name: '一层石材主体', cat: '建筑',
    desc: '米色分缝石材砌成的圆角外墙壳体（壁厚 0.28），保留原外轮廓并开出正门、点餐窗口与右侧两扇展示窗洞口，内部为用餐区。',
  });
  buildGroundShell(shellGround, M);
  buildGroundCeiling(shellGround, M);

  /* ---------- 层间腰线 ---------- */
  const bands = createPart(root, {
    id: 'shell-bands', name: '层间腰线与线脚', cat: '建筑',
    desc: '红白腰线、奶油色线脚与窗下石台，划分上下两层的横向比例并封住玻璃下口。',
  });
  // 腰线/线脚全部做成环形（内孔 = 一层室内净空 11.04×8.64），只包外墙一圈，不封住室内楼板与楼梯井
  const bandAt = (w, d, r, h, mat, y, bevel = 0.025) => {
    const b = bevelSlabRing(w, d, r, 11.04, 8.64, 1.02, h, mat, { y, bevel });
    b.position.x = cx; b.position.z = cz;
    bands.add(b);
  };
  bandAt(hw * 2 + 0.66, hd * 2 + 0.66, R + 0.28, 0.15, M.redBand, 4.44, 0.028);
  bandAt(hw * 2 + 0.78, hd * 2 + 0.78, R + 0.33, 0.05, M.whiteTrim, 4.59, 0.018);
  bandAt(hw * 2 + 0.82, hd * 2 + 0.82, R + 0.35, 0.24, M.bandCream, 4.64, 0.032);
  // 玻璃下口石台（补齐腰线与幕墙之间的收口）
  bandAt(hw * 2 + 0.70, hd * 2 + 0.70, R + 0.29, 0.10, M.trimStone, 4.885, 0.022);

  /* ---------- 二层外壳：石材墙段 ---------- */
  const upper = createPart(root, {
    id: 'shell-upper', name: '二层墙体与圆角', cat: '建筑',
    desc: '石材墙段与三处圆角转角，正面右侧留给弧形玻璃幕墙；墙段带倒角与竖向分缝压条。',
  });
  const H2 = 3.44;
  const Y2 = 4.86 + H2 / 2; // 6.58
  // 正面左段石材
  upper.add(rbox(1.8, H2, 0.28, 0.04, M.upperStone, -6.5, Y2, frontZ - 0.14));
  // 背墙
  upper.add(rbox(hw * 2, H2, 0.26, 0.05, M.upperStone, cx, Y2, cz - hd + 0.13));
  // 左墙
  const leftWall = rbox(hd * 2, H2, 0.26, 0.05, M.upperStone, 0, Y2, 0);
  leftWall.rotation.y = -Math.PI / 2;
  leftWall.position.set(cx - hw + 0.13, Y2, cz);
  upper.add(leftWall);
  // 右侧后段石材
  const rightWall = rbox(2.6, H2, 0.26, 0.05, M.upperStone, 0, Y2, 0);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(rightX - 0.13, Y2, -4.9);
  upper.add(rightWall);

  // 石材圆角（除正面右角为玻璃弧面外）
  const cornerCyl = (x, z, thetaStart) => {
    const geo = new THREE.CylinderGeometry(R, R, H2, 30, 1, true, thetaStart, Math.PI / 2);
    const m = new THREE.Mesh(geo, M.creamPlain);
    m.position.set(x, Y2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };
  const corners = [[-6.1, 1.7, -Math.PI / 2], [-6.1, -4.5, Math.PI], [2.9, -4.5, Math.PI / 2]];
  for (const [ccx, ccz, cth] of corners) upper.add(cornerCyl(ccx, ccz, cth));
  // 石材转角顶部与底部压条（让圆角与上下线脚自然过渡）
  for (const [ccx, ccz, cth] of corners) {
    for (const yy of [8.225, 4.875]) {
      const capRing = new THREE.Mesh(
        new THREE.CylinderGeometry(R + 0.035, R + 0.035, 0.11, 30, 1, true, cth, Math.PI / 2),
        M.bandCream,
      );
      capRing.position.set(ccx, yy, ccz);
      capRing.castShadow = true;
      upper.add(capRing);
    }
  }

  /* ---------- 二层玻璃幕墙 ---------- */
  const curtain = createPart(root, {
    id: 'curtain-wall', name: '二层玻璃幕墙与窗框', cat: '建筑',
    desc: 'L 形落地玻璃、弧形转角玻璃与古铜色窗棂；上下横框、转角立柱与窗台压条形成完整框系。',
  });
  const glassH = L.GLASS_TOP - L.GLASS_BOT; // 3.18
  const glassY = (L.GLASS_BOT + L.GLASS_TOP) / 2; // 6.57
  const glassFront = plane(8.5, glassH, M.glass, { x: -1.35, y: glassY, z: frontZ });
  const glassRight = plane(5.3, glassH, M.glass, { x: rightX, y: glassY, z: -0.95, ry: Math.PI / 2 });
  const glassCurve = new THREE.Mesh(
    new THREE.CylinderGeometry(R - 0.02, R - 0.02, glassH, 32, 1, true, 0, Math.PI / 2),
    M.glass,
  );
  glassCurve.position.set(cornerFX, glassY, cornerFZ);
  [glassFront, glassRight, glassCurve].forEach((m) => { m.renderOrder = 6; curtain.add(m); });

  /* ---------- 二层古铜色窗框 ---------- */
  const mullionMat = M.bronze;
  // 横梁（直段）：底槛、腰横档、顶槛
  for (const [w, y, th] of [[8.5, 5.02, 0.12], [8.5, 7.3, 0.075], [8.5, 8.115, 0.12]]) {
    curtain.add(rbox(w, th, 0.16, 0.02, mullionMat, -1.35, y, frontZ + 0.012));
  }
  for (const [y, th] of [[5.02, 0.12], [7.3, 0.075], [8.115, 0.12]]) {
    curtain.add(rbox(0.16, th, 5.3, 0.02, mullionMat, rightX + 0.012, y, -0.95));
  }
  // 弧形横梁（底槛、腰横档、顶槛）
  for (const y of [5.02, 7.3, 8.115]) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(R + 0.01, y === 7.3 ? 0.038 : 0.06, 8, 36, Math.PI / 2), mullionMat);
    torus.rotation.x = Math.PI / 2;
    torus.position.set(cornerFX, y, cornerFZ);
    torus.castShadow = true;
    curtain.add(torus);
  }
  // 竖向窗棂 - 正面（底槛与顶槛之间）
  const vH = 3.04;
  const frontXs = [-5.6, -4.62, -3.64, -2.66, -1.68, -0.7, 0.28, 1.26, 2.24];
  for (const x of frontXs) curtain.add(rbox(0.085, vH, 0.13, 0.018, mullionMat, x, glassY, frontZ + 0.016));
  // 竖向窗棂 - 右侧
  const rightZs = [-3.6, -2.78, -1.96, -1.14, -0.32, 0.5, 1.32];
  for (const z of rightZs) curtain.add(rbox(0.13, vH, 0.085, 0.018, mullionMat, rightX + 0.016, glassY, z));
  // 竖向窗棂 - 弧形转角
  for (const th of [Math.PI / 6, Math.PI / 3]) {
    const post = rbox(0.075, vH, 0.115, 0.016, mullionMat, 0, glassY, 0);
    post.position.set(cornerFX + (R + 0.005) * Math.sin(th), glassY, cornerFZ + (R + 0.005) * Math.cos(th));
    post.rotation.y = th;
    curtain.add(post);
  }
  // 石材与弧面玻璃交接处的方柱（加粗的转角立柱，交代收口）
  curtain.add(rbox(0.115, 3.1, 0.17, 0.022, mullionMat, cornerFX, glassY, frontZ + 0.012));
  curtain.add(rbox(0.17, 3.1, 0.115, 0.022, mullionMat, rightX + 0.012, glassY, cornerFZ));
  // 底槛外侧的滴水压条
  curtain.add(box(8.52, 0.035, 0.05, M.bronzeLight, -1.35, 4.972, frontZ + 0.085));
  curtain.add(box(0.05, 0.035, 5.32, M.bronzeLight, rightX + 0.085, 4.972, -0.95));

  /* ---------- 二层室内 ---------- */
  buildUpperInterior(root, M);

  /* ---------- 一层室内：用餐区 + 通往二层的实体楼梯 ---------- */
  buildGroundInterior(root, M);
  buildStaircase(root, M);

  /* ---------- 一层门脸 ------ */
  buildGroundFront(root, M);
  buildGroundRight(root, M);

  /* ---------- 招牌 ---------- */
  const mainSign = makeSignPanel({ w: 3.45, h: 1.34, d: 0.17, r: 0.16, M, tex: T.mainSignTexture(), trim: 0.07, trimMat: M.archYellowDark });
  mainSign.position.set(-3.78, 7.36, frontZ + 0.1);
  registerObject({ id: 'sign-main', name: '主招牌', cat: '招牌', desc: "金拱门徽标与 McDonald's 字标，悬于二层玻璃幕墙左上方。" }, mainSign);
  root.add(mainSign);

  const miniTex = T.miniSignTexture();
  const rightSign = makeSignPanel({ w: 0.98, h: 0.86, d: 0.11, r: 0.1, M, tex: miniTex });
  rightSign.rotation.y = Math.PI / 2;
  rightSign.position.set(rightX + 0.07, 7.36, -4.75);
  registerObject({ id: 'sign-right-upper', name: '二层右侧小招牌', cat: '招牌', desc: '右侧立面后端的金拱门字标，从广场右后方可见。' }, rightSign);
  root.add(rightSign);

  const openBanner = makeSignPanel({ w: 0.9, h: 2.62, d: 0.1, r: 0.1, M, tex: T.open24Texture() });
  openBanner.rotation.y = Math.PI / 2;
  openBanner.position.set(rightX + 0.06, 2.86, 1.2);
  registerObject({ id: 'sign-open24', name: 'OPEN 24 HOURS 竖幅', cat: '招牌', desc: '右侧立面靠前的 24 小时营业红色竖招。' }, openBanner);
  root.add(openBanner);

  const rightMini = makeSignPanel({ w: 0.92, h: 0.82, d: 0.1, r: 0.09, M, tex: miniTex });
  rightMini.rotation.y = Math.PI / 2;
  rightMini.position.set(rightX + 0.06, 3.2, -1.78);
  registerObject({ id: 'sign-right-lower', name: '一层右侧小招牌', cat: '招牌', desc: '右侧立面中段的小幅金拱门字标。' }, rightMini);
  root.add(rightMini);

  const sqSign = makeSignPanel({ w: 0.62, h: 0.62, d: 0.08, r: 0.08, M, tex: T.squareLogoTexture() });
  sqSign.rotation.y = Math.PI / 2;
  sqSign.position.set(rightX + 0.052, 4.04, -0.2);
  registerObject({ id: 'sign-square', name: '右侧方形 M 标', cat: '招牌', desc: '右侧展示窗上方的小型方形徽标，位于侧雨棚与层间腰线之间。' }, sqSign);
  root.add(sqSign);

  /* ---------- 屋顶 ---------- */
  buildRoof(root, M);

  /* ---------- 背面与左侧立面细节 ---------- */
  buildBackAndSide(root, M);

  return root;
}

/* ------------------------------------------------------------------ */
/* 背面与左侧立面：后门、后勤窗、设备与标识，保证任意角度都耐看          */
/* ------------------------------------------------------------------ */

function buildBackAndSide(g, M) {
  const grp = createPart(g, {
    id: 'back-facade', name: '背面与左侧立面', cat: '建筑',
    desc: '背面空调外机（托板、支架、冷媒管、减振脚垫）、落水管（管卡、弯头、出水口）、电表箱与进线管；左侧墙已清空。', view: [-0.78, 0.36, -0.72],
  });
  const backZ = L.cz - L.hd; // -6.2
  const doorMat = new THREE.MeshStandardMaterial({ color: '#8a9094', roughness: 0.5, metalness: 0.45 });
  const doorDark = new THREE.MeshStandardMaterial({ color: '#3c4043', roughness: 0.6, metalness: 0.3 });

  // 背面空调外机（机身 + 支架托板 + 冷媒管 + 减振脚垫）
  const acSide = new THREE.MeshStandardMaterial({ map: T.hvacTexture(), roughness: 0.55, metalness: 0.3 });
  const acMats = [acSide, acSide, M.hvacBody, M.hvacBody, acSide, acSide];
  const acBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.34), acMats);
  acBody.position.set(1.55, 3.74, backZ - 0.2);
  acBody.castShadow = true;
  grp.add(acBody);
  grp.add(bevelSlab(1.07, 0.44, 0.04, 0.06, M.darkMetal, { y: 3.37, bevel: 0.015 }).translateX(1.55).translateZ(backZ - 0.21));
  for (const sx of [-0.34, 0.34]) {
    grp.add(rbox(0.06, 0.3, 0.06, 0.012, M.darkMetal, 1.55 + sx, 3.24, backZ - 0.04));
    grp.add(rbox(0.12, 0.035, 0.14, 0.012, M.darkMetal, 1.55 + sx, 3.405, backZ - 0.2));
    grp.add(rbox(0.14, 0.04, 0.07, 0.014, doorDark, 1.55 + sx, 3.44, backZ - 0.2));
  }
  // 冷媒管（贴墙入墙）
  grp.add(tube([
    [2.06, 3.62, backZ - 0.26], [2.2, 3.62, backZ - 0.2], [2.26, 3.78, backZ - 0.1], [2.26, 4.02, backZ - 0.07],
  ], 0.026, M.bronzeLight, { radial: 8, tubular: 28 }));
  grp.add(tube([
    [2.02, 3.54, backZ - 0.26], [2.16, 3.54, backZ - 0.18], [2.2, 3.74, backZ - 0.09], [2.2, 4.02, backZ - 0.07],
  ], 0.022, M.darkMetal, { radial: 8, tubular: 28 }));

  // 落水管（带弯头、管卡与出水口）
  const drainX = 2.72;
  const drain = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 6.55, 12), M.bronzeLight);
  drain.position.set(drainX, 4.58, backZ - 0.12);
  drain.castShadow = true;
  grp.add(drain);
  for (const y of [2.0, 3.6, 5.4, 7.2]) {
    grp.add(rbox(0.2, 0.065, 0.13, 0.02, M.darkMetal, drainX, y, backZ - 0.09));
    grp.add(cyl(0.068, 0.068, 0.05, M.darkMetal, drainX, y, backZ - 0.12, { seg: 12, rx: Math.PI / 2 }));
  }
  // 底部弯头与出水口
  grp.add(tube([
    [drainX, 1.34, backZ - 0.12], [drainX, 1.29, backZ - 0.16], [drainX, 1.27, backZ - 0.28], [drainX, 1.26, backZ - 0.4],
  ], 0.055, M.bronzeLight, { radial: 10, tubular: 20 }));

  // 电表箱（箱体 + 面板 + 进线管）
  grp.add(rbox(0.42, 0.56, 0.16, 0.035, doorMat, 0.55, 2.35, backZ - 0.09));
  grp.add(rbox(0.3, 0.1, 0.025, 0.012, doorDark, 0.55, 2.5, backZ - 0.18));
  grp.add(rbox(0.11, 0.11, 0.02, 0.01, M.screen, 0.48, 2.32, backZ - 0.18));
  grp.add(cyl(0.028, 0.028, 1.0, M.bronzeLight, 0.55, 3.13, backZ - 0.05, { seg: 8 }));
  grp.add(rbox(0.14, 0.06, 0.1, 0.014, M.darkMetal, 0.55, 2.67, backZ - 0.05));
  grp.add(rbox(0.14, 0.06, 0.1, 0.014, M.darkMetal, 0.55, 2.02, backZ - 0.05));
}

/** 点餐区工作 NPC：深色工装 + 红色围裙（胸兜 + 工牌）+ 红工帽（帽冠与帽檐），正面朝 +z，右手前伸在台面上操作 */
function makeWorkerNpc(M, { elbow = [0.26, 1.03, 0.16], hand = [0.18, 1.02, 0.30] } = {}) {
  const p = new THREE.Group();
  const uniform = new THREE.MeshStandardMaterial({ color: '#2f3a46', roughness: 0.85 });
  const slacks = new THREE.MeshStandardMaterial({ color: '#262b32', roughness: 0.88 });
  const shoes = new THREE.MeshStandardMaterial({ color: '#1b1e22', roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: '#e7b795', roughness: 0.8 });
  const hair = new THREE.MeshStandardMaterial({ color: '#2c2520', roughness: 0.9 });
  const red = M.interiorRed;

  // 腿 + 鞋
  for (const lx of [-0.085, 0.085]) {
    p.add(cyl(0.06, 0.055, 0.60, slacks, lx, 0.33, 0, { seg: 8 }));
    p.add(rbox(0.115, 0.06, 0.22, 0.025, shoes, lx, 0.03, 0.035));
  }
  // 躯干 + 肩
  p.add(cyl(0.135, 0.168, 0.50, uniform, 0, 0.86, 0, { seg: 10 }));
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), uniform);
  shoulders.scale.set(1.08, 0.55, 0.82); shoulders.position.y = 1.03; shoulders.castShadow = true; p.add(shoulders);
  // 红围裙：前片（胸到膝）+ 胸兜 + 工牌
  p.add(rbox(0.27, 0.46, 0.03, 0.03, red, 0, 0.85, 0.158));
  p.add(rbox(0.20, 0.17, 0.028, 0.02, red, 0, 1.045, 0.15));
  p.add(rbox(0.06, 0.075, 0.012, 0.006, M.whiteTrim, 0.06, 1.045, 0.168));
  // 颈 + 头 + 头发
  p.add(cyl(0.05, 0.06, 0.08, skin, 0, 1.105, 0, { seg: 8 }));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), skin);
  head.position.y = 1.19; head.castShadow = true; p.add(head);
  const capHair = new THREE.Mesh(new THREE.SphereGeometry(0.122, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hair);
  capHair.position.y = 1.205; p.add(capHair);
  // 红工帽：帽冠 + 帽檐（帽檐朝 +z）
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), red);
  crown.position.y = 1.218; crown.castShadow = true; p.add(crown);
  const brim = rbox(0.23, 0.022, 0.17, 0.03, red, 0, 1.232, 0.14);
  brim.rotation.x = 0.14; p.add(brim);
  // 手臂：上臂为工装袖、前臂为皮肤色，末端球形手
  const arm = (shoulder, el, hd) => {
    const a = new THREE.Vector3(...shoulder), b = new THREE.Vector3(...el), c = new THREE.Vector3(...hd);
    p.add(tubeBetween(a, b, 0.045, uniform, 8));
    p.add(tubeBetween(b, c, 0.036, skin, 8));
    const hm = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), skin);
    hm.position.copy(c); hm.castShadow = true; p.add(hm);
  };
  arm([0.195, 1.04, 0.01], elbow, hand);                  // 右臂前伸（台面操作 / 递餐）
  arm([-0.195, 1.04, 0.01], [-0.235, 0.88, 0.09], [-0.205, 0.775, 0.17]); // 左臂自然屈肘
  return p;
}

/* ------------------------------------------------------------------ */
/* 二层室内家具                                                         */
/* ------------------------------------------------------------------ */

function buildUpperInterior(g, M) {
  const { cx, cz } = L;
  const floorY = 4.98;
  const grp = new THREE.Group();

  // 地板（在右上角楼梯井处开洞：世界 x 2.73~3.92、z -3.94~-1.76，与楼梯上口衔接）
  const floor = slabWithHole(11.5, 9.1, 1.3, 0.12, M.woodFloor, {
    y: 4.86,
    hole: [2.73 - cx, 3.92 - cx, cz + 1.76, cz + 3.94],
  });
  floor.position.x = cx;
  floor.position.z = cz;
  grp.add(floor);

  // 内墙
  grp.add(box(11.3, 3.4, 0.12, M.interiorCream, cx, 6.64, -5.9));
  grp.add(box(0.12, 3.4, 9.0, M.interiorCream, -7.12, 6.64, cz));
  grp.add(box(0.12, 3.4, 2.6, M.interiorCream, 4.0, 6.64, -4.92));

  // 踢脚线
  grp.add(box(11.26, 0.13, 0.035, M.woodDark, cx, floorY + 0.065, -5.825));
  grp.add(box(0.035, 0.13, 8.94, M.woodDark, -7.045, floorY + 0.065, cz));

  // 护墙板与红色腰线
  grp.add(box(11.28, 0.95, 0.05, M.woodMid, cx, 5.5, -5.83));
  grp.add(box(11.28, 0.3, 0.06, M.interiorRed, cx, 6.5, -5.80));
  grp.add(box(0.05, 0.95, 8.95, M.woodMid, -7.05, 5.5, cz));
  grp.add(box(0.06, 0.3, 8.95, M.interiorRed, -7.03, 6.5, cz));
  // 护墙板上的压条线
  grp.add(box(11.28, 0.045, 0.075, M.bronze, cx, 6.0, -5.80));
  grp.add(box(0.075, 0.045, 8.95, M.bronze, -7.02, 6.0, cz));

  // 背墙装饰画（古铜画框 + 卡纸边）
  const mural = plane(2.3, 1.32, M.print(T.muralTexture()), { x: 2.0, y: 7.36, z: -5.80 });
  grp.add(mural);
  grp.add(rbox(2.46, 0.065, 0.075, 0.02, M.bronze, 2.0, 7.36 + 0.692, -5.795));
  grp.add(rbox(2.46, 0.065, 0.075, 0.02, M.bronze, 2.0, 7.36 - 0.692, -5.795));
  grp.add(rbox(0.065, 1.45, 0.075, 0.02, M.bronze, 2.0 - 1.197, 7.36, -5.795));
  grp.add(rbox(0.065, 1.45, 0.075, 0.02, M.bronze, 2.0 + 1.197, 7.36, -5.795));

  // 天花板与灯带
  grp.add(box(11.5, 0.12, 9.06, M.ceiling, cx, 8.2, cz));
  for (const z of [1.1, -1.2, -3.5]) {
    grp.add(box(8.2, 0.035, 0.13, M.bulbWarm, cx + 0.1, 8.125, z, { cast: false, receive: false }));
  }
  // 木质格栅吊顶装饰
  for (const z of [0.2, -2.2, -4.4]) {
    grp.add(box(9.0, 0.06, 0.12, M.woodMid, cx + 0.05, 8.11, z, { cast: false }));
  }

  // 后墙左侧：菜单屏与取餐台
  const menuMat = M.print(T.menuTexture());
  grp.add(plane(3.8, 0.62, menuMat, { x: -4.85, y: 7.28, z: -5.82 }));
  grp.add(rbox(3.94, 0.055, 0.085, 0.018, M.bronze, -4.85, 7.28 + 0.345, -5.795));
  grp.add(rbox(3.94, 0.055, 0.085, 0.018, M.bronze, -4.85, 7.28 - 0.345, -5.795));
  grp.add(rbox(0.055, 0.72, 0.085, 0.018, M.bronze, -4.85 - 1.975, 7.28, -5.795));
  grp.add(rbox(0.055, 0.72, 0.085, 0.018, M.bronze, -4.85 + 1.975, 7.28, -5.795));

  // 取餐台
  grp.add(box(4.6, 0.95, 0.65, M.woodMid, -4.75, floorY + 0.475, -5.05));
  grp.add(box(4.6, 0.12, 0.05, M.woodDark, -4.75, floorY + 0.06, -4.745));  // 踢脚内缩
  grp.add(box(4.6, 0.46, 0.06, M.interiorRed, -4.75, floorY + 0.48, -4.712));
  grp.add(box(4.6, 0.03, 0.035, M.brass, -4.75, floorY + 0.725, -4.70));    // 黄铜压条
  // 台面下暖色灯带
  grp.add(box(4.44, 0.028, 0.035, M.bulbWarm, -4.75, floorY + 0.925, -4.70, { cast: false, receive: false }));
  grp.add(box(4.8, 0.08, 0.8, M.whiteTrim, -4.75, floorY + 0.99, -5.05));
  // 台上：收银机
  const reg = new THREE.Group();
  reg.add(rbox(0.42, 0.3, 0.36, 0.03, M.darkMetal, 0, 0.15, 0));
  reg.add(rbox(0.12, 0.1, 0.1, 0.02, M.darkMetal, 0, 0.34, -0.06));
  const regScreen = rbox(0.36, 0.27, 0.035, 0.02, M.darkMetal, 0, 0.46, -0.03);
  regScreen.rotation.x = -0.28;
  reg.add(regScreen);
  reg.add(plane(0.31, 0.22, M.screen, { x: 0, y: 0.465, z: -0.011, rx: -0.28 }));
  reg.position.set(-6.2, floorY + 1.03, -5.6);
  grp.add(reg);
  // 保温陈列柜（暖光 + 两层搁板 + 汉堡/薯条）
  const warmDisp = new THREE.MeshStandardMaterial({ color: '#ffdfae', emissive: '#ffb45a', emissiveIntensity: 1.1, roughness: 0.6 });
  grp.add(rbox(1.05, 0.42, 0.38, 0.03, warmDisp, -4.95, floorY + 1.24, -5.66, { cast: false }));
  grp.add(rbox(1.12, 0.05, 0.42, 0.02, M.bronze, -4.95, floorY + 1.475, -5.66));
  grp.add(rbox(1.02, 0.025, 0.03, 0.012, M.bronze, -4.95, floorY + 1.26, -5.465));
  for (let i = 0; i < 4; i++) {
    grp.add(cyl(0.07, 0.07, 0.06, M.bun, -5.34 + i * 0.26, floorY + 1.335, -5.54, { seg: 10 }));
  }
  for (let i = 0; i < 3; i++) {
    grp.add(rbox(0.12, 0.08, 0.1, 0.02, i === 1 ? M.archYellowDark : M.foodWarm, -5.28 + i * 0.3, floorY + 1.12, -5.52));
  }
  // 后墙搁架（带托架）
  grp.add(box(4.2, 0.07, 0.34, M.woodDark, -4.85, floorY + 1.85, -5.68));
  for (const bx of [-6.6, -4.85, -3.1]) grp.add(rbox(0.05, 0.2, 0.26, 0.012, M.bronze, bx, floorY + 1.72, -5.7));
  for (let i = 0; i < 7; i++) {
    grp.add(rbox(0.22, 0.24, 0.2, 0.025, i % 2 ? M.interiorRed : M.creamPlain, -6.5 + i * 0.54, floorY + 2.0, -5.66));
  }

  // 靠墙卡座（右后区）
  const boothX = 2.0;
  const seatY = floorY + 0.36;
  const addBoothBench = (zSeat, zBack, dir) => {
    grp.add(rbox(3.4, 0.3, 0.52, 0.03, M.woodDark, boothX, floorY + 0.15, zSeat));
    grp.add(rbox(3.38, 0.16, 0.52, 0.05, M.interiorRed, boothX, seatY, zSeat));
    grp.add(rbox(3.38, 0.78, 0.15, 0.05, M.interiorRed, boothX, seatY + 0.44, zBack));
    grp.add(rbox(3.4, 0.05, 0.2, 0.022, M.woodDark, boothX, seatY + 0.86, zBack + dir * 0.02));
  };
  addBoothBench(-5.52, -5.78, -1);
  addBoothBench(-4.2, -3.94, 1);
  // 卡座桌面 + 桌脚 + 桌面餐具
  grp.add(rbox(3.2, 0.07, 0.72, 0.03, M.woodMid, boothX, floorY + 0.74, -4.86));
  for (const dx of [-1.2, 1.2]) {
    grp.add(box(0.08, 0.7, 0.08, M.darkMetal, boothX + dx, floorY + 0.36, -4.86));
    grp.add(rbox(0.18, 0.025, 0.18, 0.02, M.darkMetal, boothX + dx, floorY + 0.0125, -4.86));
  }
  grp.add(cyl(0.035, 0.03, 0.09, M.whitePlastic, boothX - 0.7, floorY + 0.82, -4.98, { seg: 10 }));
  grp.add(cyl(0.035, 0.03, 0.09, M.whitePlastic, boothX + 0.45, floorY + 0.82, -4.78, { seg: 10 }));
  grp.add(rbox(0.2, 0.03, 0.14, 0.02, M.interiorRed, boothX + 0.95, floorY + 0.79, -4.9));

  // 圆桌与椅子
  const tableTops = [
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

  const cushMat = new THREE.MeshStandardMaterial({ color: '#b3242c', roughness: 0.7 });
  const cushMat2 = new THREE.MeshStandardMaterial({ color: '#8f1c25', roughness: 0.72 });
  const legGeo = new THREE.CylinderGeometry(0.019, 0.024, 0.42, 6);

  const makeChair = (x, z, rotY, tone = 0) => {
    const c = new THREE.Group();
    const seat = rbox(0.42, 0.075, 0.42, 0.05, tone ? cushMat2 : cushMat, 0, 0.46, 0);
    c.add(seat);
    const back = rbox(0.42, 0.44, 0.06, 0.045, tone ? cushMat2 : cushMat, 0, 0.71, -0.185);
    back.rotation.x = 0.06;
    c.add(back);
    // 靠背两端金属立柱 + 座下横撑
    for (const lx of [-0.185, 0.185]) {
      c.add(cyl(0.015, 0.015, 0.48, M.woodDark, lx, 0.71, -0.17, { seg: 6 }));
    }
    c.add(box(0.36, 0.03, 0.03, M.woodDark, 0, 0.405, 0));
    for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
      const leg = new THREE.Mesh(legGeo, M.woodDark);
      leg.position.set(lx, 0.21, lz); leg.castShadow = true; c.add(leg);
    }
    c.position.set(x, floorY, z);
    c.rotation.y = rotY;
    return c;
  };

  const lampPositions = [];
  const seatSlots = [];
  tableTops.forEach(([tx, tz, angles], ti) => {
    // 桌面
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.055, 28), M.woodMid);
    top.position.set(tx, floorY + 0.74, tz); top.castShadow = true; top.receiveShadow = true; grp.add(top);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.47, 0.022, 28), M.creamPlain);
    rim.position.set(tx, floorY + 0.705, tz); grp.add(rim);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.7, 12), M.darkMetal);
    stem.position.set(tx, floorY + 0.35, tz); stem.castShadow = true; grp.add(stem);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.05, 14), M.darkMetal);
    collar.position.set(tx, floorY + 0.06, tz); grp.add(collar);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.035, 18), M.darkMetal);
    base.position.set(tx, floorY + 0.018, tz); grp.add(base);
    // 桌面餐具：杯子 / 托盘 / 调味瓶，按桌位错开
    const topY = floorY + 0.7675;
    if (ti % 2 === 0) {
      grp.add(cyl(0.036, 0.03, 0.085, M.whitePlastic, tx + 0.16, topY + 0.0425, tz + 0.12, { seg: 10 }));
      grp.add(cyl(0.036, 0.03, 0.085, M.whitePlastic, tx - 0.14, topY + 0.0425, tz - 0.16, { seg: 10 }));
    }
    if (ti % 3 === 0) {
      grp.add(rbox(0.26, 0.022, 0.18, 0.03, M.interiorRed, tx - 0.02, topY + 0.011, tz + 0.06));
      grp.add(rbox(0.1, 0.05, 0.07, 0.02, M.bun, tx - 0.04, topY + 0.047, tz + 0.06));
    } else if (ti % 3 === 1) {
      grp.add(cyl(0.026, 0.03, 0.1, M.interiorRed, tx - 0.05, topY + 0.05, tz - 0.02, { seg: 8 }));
    }
    // 椅子
    angles.forEach((a, ai) => {
      const rad = 0.8;
      const chx = tx + Math.sin(a) * rad;
      const chz = tz + Math.cos(a) * rad;
      grp.add(makeChair(chx, chz, a + Math.PI, (ti + ai) % 3 === 0 ? 1 : 0));
      seatSlots.push({ x: chx, z: chz, a });
    });
    if (ti < 8) lampPositions.push([tx, tz]);
  });

  // 吊灯（吸顶盘 + 吊线 + 灯罩 + 罩沿 + 灯泡）
  lampPositions.forEach(([x, z]) => {
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.03, 14), M.bronze);
    canopy.position.set(x, 8.125, z); grp.add(canopy);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), M.darkMetal);
    cord.position.set(x, 7.86, z); grp.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.2, 20, 1, true), M.bronze);
    shade.position.set(x, 7.56, z); shade.castShadow = true; grp.add(shade);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.013, 6, 22), M.bronzeLight);
    rimRing.rotation.x = Math.PI / 2; rimRing.position.set(x, 7.466, z); grp.add(rimRing);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), M.bulbWarm);
    bulb.position.set(x, 7.47, z); grp.add(bulb);
  });

  // 二层点餐区工作 NPC：站在取餐台后（台面与后墙之间），面向店堂，右手伸到台面上方
  const workerUpper = makeWorkerNpc(M);
  workerUpper.position.set(-3.35, floorY, -5.625);
  grp.add(workerUpper);

  registerObject({ id: 'interior-upper', name: '二层室内', cat: '建筑', desc: '木地板、圆桌红椅、卡座、取餐台、菜单屏、吊灯、桌面餐具与取餐台后的点餐区工作 NPC。', view: [0.32, 0.03, 1] }, grp);
  g.add(grp);
}

/* ------------------------------------------------------------------ */
/* 一层：石材壳体、室内用餐区与通往二层的实体楼梯                          */
/* ------------------------------------------------------------------ */

const WALL_T = 0.28;        // 一层石材外墙壁厚
const GROUND_FLOOR = 1.30;  // 一层室内地面完成面标高

/** 矩形墙板（可开矩形洞口）的挤出几何：形状在 (u, v) 平面，厚度沿 +Z 挤出 WALL_T */
function wallPanelGeo(u0, u1, v0, v1, holes = []) {
  const shape = new THREE.Shape();
  shape.moveTo(u0, v0); shape.lineTo(u1, v0); shape.lineTo(u1, v1); shape.lineTo(u0, v1); shape.closePath();
  for (const [a0, a1, b0, b1] of holes) {
    const p = new THREE.Path();
    p.moveTo(a0, b0); p.lineTo(a0, b1); p.lineTo(a1, b1); p.lineTo(a1, b0); p.closePath();
    shape.holes.push(p);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: WALL_T, bevelEnabled: false, curveSegments: 1 });
}

/** 圆角转角墙：外半径 R、内半径 R-WALL_T 的扇形环，高 3.2，底标高 1.24 */
function annularCornerGeo(a0, a1) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, L.R, a0, a1, false);
  shape.absarc(0, 0, L.R - WALL_T, a1, a0, true);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 3.2, bevelEnabled: false, curveSegments: 16 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/** 带矩形洞口的水平圆角板（hole 为板本地形状坐标 [x0, x1, y0, y1]） */
function slabWithHole(w, d, r, h, mat, { y = 0, hole = null } = {}) {
  const shape = roundedRectShape(w, d, r);
  if (hole) {
    const [x0, x1, z0, z1] = hole;
    const p = new THREE.Path();
    p.moveTo(x0, z0); p.lineTo(x1, z0); p.lineTo(x1, z1); p.lineTo(x0, z1); p.closePath();
    shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 12 });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 一层石材外墙：四块带洞口的直墙板 + 四个圆角扇形转角，围合出壁厚 0.28 的室内空腔 */
function buildGroundShell(grp, M) {
  const { cx, cz, hw, hd, R } = L;
  const frontZ = cz + hd, backZ = cz - hd, leftX = cx - hw, rightX = cx + hw;
  const y0 = L.PLAZA_Y, y1 = L.GROUND_TOP;
  const xA = leftX + R, xB = rightX - R; // -6.1 ~ 2.9
  const zA = backZ + R, zB = frontZ - R; // -4.5 ~ 1.7
  const add = (geo, place) => {
    const m = new THREE.Mesh(geo, M.groundWall);
    place(m);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  };
  // 正面：入口门洞 + 点餐取餐窗口（窗口下沿对齐柜台台面 2.17，上沿收在菜单灯箱下方 2.90）
  add(wallPanelGeo(xA, xB, y0, y1, [
    [-4.90, -2.90, 1.28, 3.84],
    [-2.13, 2.68, 2.17, 2.90],
  ]), (m) => m.position.set(0, 0, frontZ - WALL_T));
  // 背面（无洞）
  add(wallPanelGeo(xA, xB, y0, y1), (m) => m.position.set(0, 0, backZ));
  // 右侧：两扇展示窗洞口（形状 u 轴即世界 z）
  add(wallPanelGeo(zA, zB, y0, y1, [
    [-0.69, 0.49, 1.72, 3.12],
    [-3.46, -2.44, 1.72, 3.00],
  ]), (m) => {
    m.rotation.y = -Math.PI / 2;
    m.position.x = rightX;
  });
  // 左侧：形状 u 轴为 -世界 z
  add(wallPanelGeo(-zB, -zA, y0, y1), (m) => {
    m.rotation.y = Math.PI / 2;
    m.position.x = leftX;
  });
  // 四个圆角转角
  const corners = [
    [rightX - R, frontZ - R, -Math.PI / 2, 0],
    [leftX + R, frontZ - R, Math.PI, Math.PI * 1.5],
    [rightX - R, backZ + R, 0, Math.PI / 2],
    [leftX + R, backZ + R, Math.PI / 2, Math.PI],
  ];
  for (const [ccx, ccz, a0, a1] of corners) {
    const m = new THREE.Mesh(annularCornerGeo(a0, a1), M.groundWall);
    m.position.set(ccx, y0, ccz);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  }
}

/** 一层吊顶（归入石材壳体）：米色发光顶棚在楼梯井处开洞，配木梁与嵌入式筒灯 */
function buildGroundCeiling(grp, M) {
  const { cx, cz } = L;
  const CEIL = 4.38;
  const lid = slabWithHole(11.04, 8.64, 1.02, 0.10, M.ceiling, {
    y: CEIL,
    hole: [2.73 - cx, 3.92 - cx, cz + 1.76, cz + 3.94],
  });
  lid.position.x = cx;
  lid.position.z = cz;
  grp.add(lid);
  // 木梁避开楼梯井（右侧 x > 2.73 处留空）
  for (const bz of [1.5, -0.6, -2.7, -4.8]) {
    grp.add(box(9.0, 0.07, 0.16, M.woodMid, cx - 0.7, CEIL - 0.035, bz, { cast: false }));
  }
  // 嵌入式筒灯（楼梯井洞口范围外）
  const rows = [
    [1.85, [-5.6, -3.4, -1.2, 1.0, 3.0]],
    [-0.1, [-5.6, -3.4, -1.2, 1.0, 3.0]],
    [-2.05, [-5.6, -3.4, -1.2, 0.9]],
    [-4.15, [-5.6, -3.4, -1.2, 0.9]],
  ];
  for (const [lz, lxs] of rows) {
    for (const lx of lxs) {
      grp.add(cyl(0.095, 0.095, 0.02, M.bulbWarm, lx, CEIL - 0.011, lz, { seg: 12, cast: false, receive: false }));
    }
  }
}

/** 一层室内：左侧木地板用餐区（点餐区已按要求拆除，右侧与前部保留通铺地砖的空地） */
function buildGroundInterior(g, M) {
  const F = GROUND_FLOOR;
  const CEIL = 4.38;
  const grp = createPart(g, {
    id: 'interior-ground', name: '一层室内（用餐区）', cat: '建筑',
    desc: '一层餐厅室内：左侧木地板用餐区（圆桌红椅、靠隔断矮墙的双组卡座、绿植花槽、左墙装饰画与吊灯），右侧及前部通铺浅色地砖（原室内点餐区已拆除，现为取餐前厅），取餐窗口后站 1 位点餐区工作 NPC，后墙与左墙木护墙板加红腰线。',
    view: [0.26, 0.62, 0.78],
  });

  /* ---------- 地面：室内通铺地砖 + 用餐区 L 形木地板 ---------- */
  const { cx, cz } = L;
  const tileFloor = slab(11.04, 8.64, 1.02, 0.06, M.tileFloor, { y: L.PLAZA_Y });
  tileFloor.position.x = cx; tileFloor.position.z = cz;
  grp.add(tileFloor);
  const woodA = slab(4.72, 6.87, 0.03, 0.016, M.woodFloor, { y: 1.297 });
  woodA.position.x = -4.76; woodA.position.z = -2.485;
  grp.add(woodA);
  const woodB = slab(2.22, 1.79, 0.03, 0.016, M.woodFloor, { y: 1.297 });
  woodB.position.x = -6.01; woodB.position.z = 1.825;
  grp.add(woodB);

  /* ---------- 后墙 / 左墙：木护墙板 + 红腰线 + 米色墙漆 ---------- */
  const backFace = -5.895, leftFace = -7.095;
  grp.add(box(11.0, 0.90, 0.05, M.woodMid, -1.6, F + 0.45, backFace));
  grp.add(box(11.0, 0.24, 0.065, M.interiorRed, -1.6, F + 1.02, backFace + 0.003));
  grp.add(box(11.0, 1.94, 0.05, M.interiorCream, -1.6, F + 2.11, backFace));
  grp.add(box(11.0, 0.12, 0.035, M.woodDark, -1.6, F + 0.06, backFace + 0.03));
  grp.add(box(11.0, 0.04, 0.072, M.bronze, -1.6, F + 0.905, backFace + 0.01));
  grp.add(box(11.0, 0.04, 0.072, M.bronze, -1.6, F + 1.145, backFace + 0.01));
  grp.add(box(0.05, 0.90, 8.60, M.woodMid, leftFace, F + 0.45, -1.6));
  grp.add(box(0.065, 0.24, 8.60, M.interiorRed, leftFace + 0.003, F + 1.02, -1.6));
  grp.add(box(0.05, 1.94, 8.60, M.interiorCream, leftFace, F + 2.11, -1.6));
  grp.add(box(0.035, 0.12, 8.60, M.woodDark, leftFace + 0.03, F + 0.06, -1.6));
  grp.add(box(0.072, 0.04, 8.60, M.bronze, leftFace + 0.01, F + 0.905, -1.6));
  grp.add(box(0.072, 0.04, 8.60, M.bronze, leftFace + 0.01, F + 1.145, -1.6));
  // 左墙两幅古铜框装饰画
  for (const pz of [0.5, -2.9]) {
    grp.add(rbox(0.06, 1.22, 2.04, 0.02, M.bronze, leftFace + 0.06, 3.10, pz));
    grp.add(plane(1.90, 1.08, M.print(T.muralTexture()), { x: leftFace + 0.095, y: 3.10, z: pz, ry: Math.PI / 2 }));
  }

  /* ---------- 吊顶筒灯与梁在 shell-ground 内（buildGroundCeiling），此处只留吊灯 ---------- */

  /* ---------- 用餐区隔断矮墙（x = -2.40，z -5.25 ~ -0.95）---------- */
  const px = -2.40, pz0 = -5.25, pz1 = -0.95, plen = pz1 - pz0, pzc = (pz0 + pz1) / 2;
  grp.add(rbox(0.13, 0.14, plen, 0.02, M.woodDark, px, F + 0.07, pzc));
  grp.add(rbox(0.09, 0.86, plen - 0.06, 0.02, M.slatWood, px, F + 0.55, pzc));
  grp.add(rbox(0.12, 0.24, plen - 0.04, 0.025, M.interiorRed, px, F + 1.04, pzc));
  grp.add(rbox(0.18, 0.08, plen + 0.04, 0.025, M.woodDark, px, F + 1.20, pzc));
  for (const zc of [-4.35, -2.05]) {
    grp.add(rbox(0.26, 0.14, 1.30, 0.035, M.woodMid, px, F + 1.31, zc));
    grp.add(rbox(0.20, 0.20, 1.16, 0.08, M.hedges[1], px, F + 1.46, zc));
  }

  /* ---------- 卡座（靠隔断矮墙两组，座面相对）---------- */
  const boothZ = [-4.2, -2.05];
  const blen = 1.68;
  const addBoothBench = (xSeat, xBack, zc) => {
    grp.add(rbox(0.50, 0.30, blen, 0.03, M.woodDark, xSeat, F + 0.15, zc));
    grp.add(rbox(0.50, 0.14, blen - 0.04, 0.05, M.interiorRed, xSeat, F + 0.37, zc));
    grp.add(rbox(0.14, 0.78, blen, 0.05, M.interiorRed, xBack, F + 0.83, zc));
    grp.add(rbox(0.16, 0.05, blen + 0.04, 0.02, M.woodDark, xBack, F + 1.245, zc));
  };
  for (const zc of boothZ) {
    addBoothBench(-2.72, -2.52, zc); // 靠隔断一侧
    addBoothBench(-4.38, -4.58, zc); // 对侧
    grp.add(rbox(0.74, 0.06, 1.22, 0.025, M.woodMid, -3.55, F + 0.745, zc));
    for (const dx of [-0.27, 0.27]) {
      grp.add(box(0.07, 0.72, 0.07, M.darkMetal, -3.55 + dx, F + 0.36, zc));
      grp.add(rbox(0.16, 0.025, 0.16, 0.018, M.darkMetal, -3.55 + dx, F + 0.0125, zc));
    }
    grp.add(cyl(0.036, 0.03, 0.085, M.whitePlastic, -3.64, F + 0.8175, zc - 0.32, { seg: 10 }));
    grp.add(cyl(0.036, 0.03, 0.085, M.whitePlastic, -3.46, F + 0.8175, zc + 0.36, { seg: 10 }));
    grp.add(rbox(0.26, 0.024, 0.20, 0.03, M.interiorRed, -3.55, F + 0.787, zc + 0.06));
    grp.add(rbox(0.09, 0.05, 0.07, 0.02, M.bun, -3.55, F + 0.824, zc + 0.06));
  }

  /* ---------- 圆桌与红椅 ---------- */
  const cushMat = new THREE.MeshStandardMaterial({ color: '#b3242c', roughness: 0.7 });
  const cushMat2 = new THREE.MeshStandardMaterial({ color: '#8f1c25', roughness: 0.72 });
  const legGeo = new THREE.CylinderGeometry(0.019, 0.024, 0.42, 6);
  const makeChair = (x, z, rotY, tone = 0) => {
    const c = new THREE.Group();
    const seat = rbox(0.42, 0.075, 0.42, 0.05, tone ? cushMat2 : cushMat, 0, 0.46, 0);
    c.add(seat);
    const back = rbox(0.42, 0.44, 0.06, 0.045, tone ? cushMat2 : cushMat, 0, 0.71, -0.185);
    back.rotation.x = 0.06;
    c.add(back);
    for (const lx of [-0.185, 0.185]) c.add(cyl(0.015, 0.015, 0.48, M.woodDark, lx, 0.71, -0.17, { seg: 6 }));
    c.add(box(0.36, 0.03, 0.03, M.woodDark, 0, 0.405, 0));
    for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]]) {
      const leg = new THREE.Mesh(legGeo, M.woodDark);
      leg.position.set(lx, 0.21, lz); leg.castShadow = true; c.add(leg);
    }
    c.position.set(x, F, z);
    c.rotation.y = rotY;
    return c;
  };
  const roundTables = [
    [-5.62, 1.42, 0.42, [0, Math.PI]],
    [-6.08, -0.55, 0.42, [0, Math.PI]],
    [-6.08, -2.65, 0.42, [0, Math.PI]],
    [-3.85, -0.30, 0.46, [0, Math.PI / 2, Math.PI, Math.PI * 1.5]],
  ];
  const seatSlots = [];
  roundTables.forEach(([tx, tz, r, angles], ti) => {
    grp.add(cyl(r, r, 0.055, M.woodMid, tx, F + 0.74, tz, { seg: 24 }));
    grp.add(cyl(r + 0.01, r + 0.01, 0.022, M.creamPlain, tx, F + 0.705, tz, { seg: 24 }));
    grp.add(cyl(0.045, 0.06, 0.70, M.darkMetal, tx, F + 0.35, tz, { seg: 12 }));
    grp.add(cyl(0.075, 0.095, 0.05, M.darkMetal, tx, F + 0.06, tz, { seg: 14 }));
    grp.add(cyl(0.24, 0.26, 0.035, M.darkMetal, tx, F + 0.018, tz, { seg: 18 }));
    const topY = F + 0.7675;
    grp.add(cyl(0.036, 0.03, 0.085, M.whitePlastic, tx + 0.15, topY + 0.0425, tz + 0.12, { seg: 10 }));
    grp.add(cyl(0.036, 0.03, 0.085, M.whitePlastic, tx - 0.14, topY + 0.0425, tz - 0.15, { seg: 10 }));
    if (ti % 2 === 0) {
      grp.add(rbox(0.26, 0.022, 0.18, 0.03, M.interiorRed, tx - 0.02, topY + 0.011, tz + 0.05));
      grp.add(rbox(0.1, 0.05, 0.07, 0.02, M.bun, tx - 0.04, topY + 0.047, tz + 0.05));
    } else {
      grp.add(cyl(0.026, 0.03, 0.1, M.interiorRed, tx - 0.05, topY + 0.05, tz - 0.02, { seg: 8 }));
    }
    angles.forEach((a, ai) => {
      const rad = r + 0.38;
      const chx = tx + Math.sin(a) * rad;
      const chz = tz + Math.cos(a) * rad;
      grp.add(makeChair(chx, chz, a + Math.PI, (ti + ai) % 3 === 0 ? 1 : 0));
      seatSlots.push({ x: chx, z: chz, a });
    });
  });

  /* ---------- 吊灯（圆桌与卡座上方）---------- */
  const lampPos = roundTables.map(([tx, tz]) => [tx, tz]);
  lampPos.push([-3.55, -4.2], [-3.55, -2.05]);
  for (const [x, z] of lampPos) {
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.03, 14), M.bronze);
    canopy.position.set(x, CEIL - 0.015, z); grp.add(canopy);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.56, 6), M.darkMetal);
    cord.position.set(x, CEIL - 0.34, z); grp.add(cord);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.2, 20, 1, true), M.bronze);
    shade.position.set(x, CEIL - 0.62, z); shade.castShadow = true; grp.add(shade);
    const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.013, 6, 22), M.bronzeLight);
    rimRing.rotation.x = Math.PI / 2; rimRing.position.set(x, CEIL - 0.715, z); grp.add(rimRing);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), M.bulbWarm);
    bulb.position.set(x, CEIL - 0.712, z); grp.add(bulb);
  }

  /* ---------- 一层点餐区工作 NPC ---------- */
  // 一层点餐区工作 NPC：站在室内取餐窗口后（窗洞 x -2.13 ~ 2.68 正中），面向窗外
  const workerGround = makeWorkerNpc(M, { elbow: [0.25, 1.0, 0.05], hand: [0.17, 0.97, 0.13] });
  workerGround.position.set(0.28, F, 2.48);
  grp.add(workerGround);
  // 动态人群可用的空座位：位置 + 入座朝向，供 crowd.js 读取
  grp.userData.crowdSeats = seatSlots.map((s) => ({ x: s.x, z: s.z, rotY: s.a + Math.PI }));
}

/** 通往二层的 L 形实体楼梯：下段沿后墙（+X 上行）→ 转角平台 → 上段沿右墙（+Z 上行）接二层 4.98 地面 */
function buildStaircase(g, M) {
  const grp = createPart(g, {
    id: 'staircase', name: '室内楼梯（通往二层）', cat: '建筑',
    desc: '右上角 L 形实体楼梯：下段沿后墙 11 级、转角平台、上段沿右墙 9 级，共 20 级（踏步高 0.184、进深 0.27，木踏步 + 米色踢面 + 深色斜梁）；每级立柱、古铜扶手与起步/转角/顶部望柱，二层楼梯井四周设护栏并与 4.98 地面齐平衔接。',
    view: [-0.52, 0.30, 0.80],
  });
  const F = GROUND_FLOOR;
  const RISE = 0.184, GO = 0.27;
  const X0 = 0.05, X1 = 2.75, XW = 3.92;
  const ZB = -5.90, ZF = -4.85, ZM = -3.92, ZT = -1.76;
  const LAND = F + 11 * RISE; // 3.324
  const TOP = LAND + 9 * RISE; // 4.98

  /* ----- 下段：沿后墙向 +X 上行 11 级（10 个踏面 + 平台）----- */
  const zLowerMid = (ZB + ZF) / 2;
  for (let k = 1; k <= 10; k++) {
    const sx = X0 + (k - 1) * GO;
    const top = F + k * RISE;
    grp.add(rbox(0.30, 0.055, 1.05, 0.02, M.woodMid, sx + 0.12, top - 0.0275, zLowerMid));
    grp.add(rbox(0.022, RISE, 1.03, 0.008, M.creamPlain, sx - 0.011, top - RISE / 2, zLowerMid));
  }
  /* ----- 转角平台 ----- */
  const lx = (X1 + XW) / 2, lz = (ZB + ZM) / 2;
  grp.add(rbox(1.15, 0.12, 1.96, 0.02, M.woodMid, lx, LAND - 0.06, lz));
  grp.add(rbox(1.17, 0.12, 0.06, 0.015, M.darkMetal, lx, LAND - 0.16, ZM - 0.02));
  grp.add(rbox(0.06, 0.12, 1.98, 0.015, M.darkMetal, X1 + 0.01, LAND - 0.16, lz));
  for (const pz of [ZM - 0.07, -4.82]) {
    grp.add(rbox(0.09, LAND - 0.12 - F, 0.09, 0.02, M.darkMetal, X1 + 0.06, (F + LAND - 0.12) / 2, pz));
  }
  /* ----- 上段：沿右墙向 +Z 上行 9 级（8 个踏面 + 二层地面），开洞与二层地板衔接 ----- */
  for (let k = 1; k <= 8; k++) {
    const sz = ZM + (k - 1) * GO;
    const top = LAND + k * RISE;
    grp.add(rbox(1.15, 0.055, 0.30, 0.02, M.woodMid, lx, top - 0.0275, sz + 0.12));
    grp.add(rbox(1.15, RISE, 0.022, 0.008, M.creamPlain, lx, top - RISE / 2, sz - 0.011));
  }
  // 顶层收口踢面（接二层地面 4.98；二层洞口 z 边在 -1.76）
  grp.add(rbox(1.15, RISE, 0.026, 0.008, M.creamPlain, lx, TOP - RISE / 2, ZT - 0.015));

  /* ----- 斜梁（开敞侧 + 靠墙侧）----- */
  const angL = Math.atan2(LAND - F, X1 - X0);
  const lenL = Math.hypot(X1 - X0, LAND - F);
  for (const sz of [ZF - 0.035, ZB + 0.045]) {
    const s = rbox(lenL, 0.22, 0.07, 0.02, M.darkMetal, (X0 + X1) / 2, (F + LAND) / 2 - 0.16, sz);
    s.rotation.z = angL;
    grp.add(s);
  }
  const angU = Math.atan2(TOP - LAND, ZT - ZM);
  const lenU = Math.hypot(ZT - ZM, TOP - LAND);
  for (const sx of [X1 + 0.04, XW - 0.04]) {
    const s = rbox(0.07, 0.22, lenU, 0.02, M.darkMetal, sx, (LAND + TOP) / 2 - 0.16, (ZM + ZT) / 2);
    s.rotation.x = -angU;
    grp.add(s);
  }

  /* ----- 栏杆：望柱 + 每级立柱 + 古铜扶手 ----- */
  const rail = (a, b) => grp.add(tubeBetween(a, b, 0.034, M.bronze, 10));
  const baluster = (x, z, y0, y1) => {
    if (y1 - y0 < 0.05) return;
    grp.add(cyl(0.017, 0.017, y1 - y0, M.darkMetal, x, (y0 + y1) / 2, z, { seg: 8 }));
  };
  const newel = (x, z, yBase, h) => {
    grp.add(rbox(0.07, h, 0.07, 0.018, M.darkMetal, x, yBase + h / 2, z));
    grp.add(rbox(0.10, 0.03, 0.10, 0.01, M.darkMetal, x, yBase + h + 0.015, z));
  };
  // 下段开敞侧（z = ZF - 0.035）
  const zR = ZF - 0.035;
  rail(new THREE.Vector3(X0, F + 0.95, zR), new THREE.Vector3(X1, LAND + 0.95, zR));
  newel(X0 - 0.03, zR, F, 1.06);
  for (let k = 1; k <= 10; k++) {
    const x = X0 + (k - 1) * GO + 0.14;
    const yTop = F + 0.95 + (x - X0) / (X1 - X0) * (LAND - F);
    baluster(x, zR, F + k * RISE, yTop - 0.005);
  }
  // 平台左缘护栏
  rail(new THREE.Vector3(X1, LAND + 0.95, zR), new THREE.Vector3(X1, LAND + 0.95, ZM - 0.035));
  for (const z of [-4.50, -4.20]) baluster(X1, z, LAND, LAND + 0.95);
  newel(X1, ZM - 0.035, LAND, 1.06);
  // 上段开敞侧（x = X1 + 0.04）
  const xr = X1 + 0.04;
  rail(new THREE.Vector3(xr, LAND + 0.95, ZM), new THREE.Vector3(xr, TOP + 0.95, ZT));
  for (let k = 1; k <= 8; k++) {
    const z = ZM + (k - 1) * GO + 0.14;
    const yTop = LAND + 0.95 + (z - ZM) / (ZT - ZM) * (TOP - LAND);
    baluster(xr, z, LAND + k * RISE, yTop - 0.005);
  }
  // 二层楼梯井护栏（左侧临空边 + 后侧临空边，顶部扶手 5.93）
  const gy = TOP + 0.95;
  rail(new THREE.Vector3(2.72, gy, -3.94), new THREE.Vector3(2.72, gy, -1.78));
  newel(2.72, -3.94, TOP, 1.06);
  newel(2.72, -1.78, TOP, 1.06);
  for (const z of [-3.62, -3.30, -2.98, -2.66, -2.34, -2.02]) baluster(2.72, z, TOP, gy - 0.005);
  rail(new THREE.Vector3(2.72, gy, -3.94), new THREE.Vector3(3.90, gy, -3.94));
  for (const x of [3.02, 3.32, 3.62]) baluster(x, -3.94, TOP, gy - 0.005);
  // 二层洞口收边铜条（左侧、后侧与上口鼻线）
  grp.add(box(0.06, 0.03, 2.22, M.bronze, 2.705, TOP + 0.012, -2.85));
  grp.add(box(1.24, 0.03, 0.06, M.bronze, 3.30, TOP + 0.012, -3.97));
  grp.add(box(1.24, 0.03, 0.05, M.bronze, 3.30, TOP + 0.012, -1.755));
}

/* ------------------------------------------------------------------ */
/* 一层门脸 - 正面（入口 + 点餐柜台）                                    */
/* ------------------------------------------------------------------ */

function buildGroundFront(g, M) {
  const z0 = 3.0;

  /* ----- 入口：可开合的古铜玻璃双开门（实体门框 + 门扇 + 合页 + 拉手） ----- */
  const ent = createPart(g, {
    id: 'entrance', name: '入口双开门', cat: '建筑',
    desc: '三维实体双开玻璃门：古铜门框、两扇绕铰链开合的玻璃门扇（边梃、上冒头、下踢脚板、实体玻璃、内外竖向拉手、PUSH / PULL 字牌与闭门器）、门槛铜条与合页；点右上角「打开正门 / 关闭正门」或直接点击门扇即可开合。',
  });
  const leafZ = z0 + 0.065;
  const doorY0 = 1.33, doorY1 = 3.78, leafW = 0.98;
  // 门框：两侧门框、上槛、门槛铜条（墙体门洞 x -4.90 ~ -2.90，y 1.28 ~ 3.84）
  for (const x of [-4.93, -2.87]) ent.add(rbox(0.10, 2.62, 0.18, 0.02, M.bronze, x, 2.55, z0 + 0.06));
  ent.add(rbox(2.24, 0.10, 0.20, 0.025, M.bronze, -3.9, 3.84, z0 + 0.06));
  ent.add(rbox(2.16, 0.03, 0.24, 0.012, M.bronzeLight, -3.9, 1.285, z0 + 0.06));
  // 内侧门套（包住墙体洞口侧面）
  for (const x of [-4.885, -2.915]) ent.add(rbox(0.05, 2.56, 0.06, 0.015, M.bronze, x, 2.56, 2.74));
  ent.add(rbox(2.02, 0.05, 0.06, 0.015, M.bronze, -3.9, 3.815, 2.74));

  // 单扇门：以铰链为原点，dir = +1 向左门洞中央延伸、-1 向右延伸
  const makeLeaf = (dir, label) => {
    const leaf = new THREE.Group();
    const w = leafW;
    const xAt = (off) => dir * off;
    const stileW = 0.075;
    leaf.add(rbox(stileW, doorY1 - doorY0, 0.07, 0.015, M.bronze, xAt(stileW / 2), (doorY0 + doorY1) / 2, 0));
    leaf.add(rbox(stileW, doorY1 - doorY0, 0.07, 0.015, M.bronze, xAt(w - stileW / 2), (doorY0 + doorY1) / 2, 0));
    leaf.add(rbox(w - stileW * 2, 0.10, 0.07, 0.015, M.bronze, xAt(w / 2), doorY1 - 0.05, 0));
    leaf.add(rbox(w - stileW * 2, 0.26, 0.07, 0.015, M.bronze, xAt(w / 2), doorY0 + 0.13, 0));
    leaf.add(rbox(w - stileW * 2 - 0.04, 0.17, 0.078, 0.012, M.bronzeLight, xAt(w / 2), doorY0 + 0.12, 0));
    // 玻璃（有厚度的实体薄板）
    const pane = box(w - stileW * 2, 2.09, 0.014, M.glass, xAt(w / 2), 2.635, 0, { cast: false });
    pane.renderOrder = 5;
    leaf.add(pane);
    // 内外两侧竖向拉手：圆柱把手 + 连接柱 + 端盖
    const hx = xAt(w - 0.115);
    for (const hz of [0.105, -0.105]) {
      leaf.add(cyl(0.021, 0.021, 0.62, M.darkMetal, hx, 2.55, hz, { seg: 12 }));
      for (const hy of [2.30, 2.80]) {
        leaf.add(cyl(0.015, 0.015, 0.078, M.darkMetal, hx, hy, Math.sign(hz) * 0.070, { rx: Math.PI / 2, seg: 8 }));
        leaf.add(cyl(0.030, 0.030, 0.014, M.bronze, hx, hy, Math.sign(hz) * 0.038, { rx: Math.PI / 2, seg: 12 }));
      }
      for (const hy of [2.225, 2.875]) leaf.add(cyl(0.024, 0.024, 0.02, M.bronze, hx, hy, hz, { seg: 12 }));
    }
    // 外侧 PUSH / PULL 字牌（随门扇开合）
    const px = xAt(0.46);
    leaf.add(rbox(0.42, 0.14, 0.018, 0.026, M.darkMetal, px, 2.22, 0.042));
    leaf.add(plane(0.38, 0.125, M.decal(mkJText(label)), { x: px, y: 2.22, z: 0.0525 }));
    // 顶部闭门器
    leaf.add(rbox(0.30, 0.07, 0.08, 0.02, M.darkMetal, xAt(0.22), 3.70, 0.075));
    return leaf;
  };

  const leftPivot = new THREE.Group();
  leftPivot.position.set(-4.88, 0, leafZ);
  leftPivot.add(makeLeaf(1, 'PUSH'));
  ent.add(leftPivot);
  const rightPivot = new THREE.Group();
  rightPivot.position.set(-2.92, 0, leafZ);
  rightPivot.add(makeLeaf(-1, 'PULL'));
  ent.add(rightPivot);
  // 合页（固定在门框一侧的铰链柱）
  for (const hx of [-4.88, -2.92]) {
    for (const hy of [1.68, 2.56, 3.44]) ent.add(cyl(0.021, 0.021, 0.16, M.bronzeLight, hx, hy, leafZ + 0.038, { seg: 10 }));
  }
  // 开合状态：0 = 关闭，openAngle = 向外敞开角；由主场景 doorCtrl 驱动
  ent.userData.door = { left: leftPivot, right: rightPivot, openAngle: 1.32, angle: 0, target: 0, open: false };

  /* ----- “i'm lovin' it” 红色侧板 ----- */
  const lovin = makeSignPanel({ w: 1.02, h: 1.8, d: 0.1, r: 0.1, M, tex: T.lovinTexture() });
  lovin.position.set(-5.62, 2.62, z0 + 0.06);
  registerObject({ id: 'sign-lovin', name: '“i\'m lovin\' it” 侧板', cat: '招牌', desc: '入口左侧的红色竖幅品牌侧板，带包边厚度与背部安装柱。' }, lovin);
  g.add(lovin);

  /* ----- 入口红色雨棚 ----- */
  const awn = new THREE.Group();
  const awnTex = T.awningTexture();
  const awnC = new THREE.Vector3(-3.55, 4.04, z0 + 0.57);
  const awnAng = -Math.PI / 2 + 0.32;
  const awnN = new THREE.Vector3(0, -Math.sin(awnAng), Math.cos(awnAng));
  const awnTop = new THREE.Mesh(
    new THREE.PlaneGeometry(3.3, 1.2),
    new THREE.MeshStandardMaterial({ map: awnTex, roughness: 0.72, side: THREE.DoubleSide }),
  );
  awnTop.rotation.x = awnAng;
  awnTop.position.copy(awnC);
  awnTop.castShadow = true;
  awn.add(awnTop);
  // 篷布底衬：给坡面真实厚度
  const awnUnder = box(3.3, 1.2, 0.045, M.awningRed, 0, 0, 0);
  awnUnder.rotation.x = awnAng;
  awnUnder.position.copy(awnC).addScaledVector(awnN, -0.026);
  awn.add(awnUnder);
  // 前沿垂帘（布边倒角）+ 白色饰边
  awn.add(rbox(3.3, 0.27, 0.05, 0.022, M.awningRed, -3.55, 3.735, 4.155));
  awn.add(rbox(3.32, 0.055, 0.062, 0.02, M.whiteTrim, -3.55, 3.582, 4.158));
  // 两侧封板：沿篷面坡度收口（上沿贴合坡面，下沿与垂帘齐平），带真实厚度
  for (const [x0, panelX] of [[-5.2, -5.155], [-1.9, -1.9]]) {
    const shape = new THREE.Shape();
    shape.moveTo(3.0, 3.84);
    shape.lineTo(4.16, 3.60);
    shape.lineTo(4.16, 3.866);
    shape.lineTo(3.0, 4.229);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.045, bevelEnabled: false });
    geo.rotateY(-Math.PI / 2);
    const side = new THREE.Mesh(geo, M.awningRed);
    side.position.x = panelX;
    side.castShadow = true;
    side.receiveShadow = true;
    awn.add(side);
    // 侧封板下沿白色滚边
    awn.add(tubeBetween(new THREE.Vector3(x0 + 0.0225, 3.832, 3.02), new THREE.Vector3(x0 + 0.0225, 3.598, 4.155), 0.02, M.whiteTrim, 8));
  }
  // 斜撑与墙面连接件（从下往上看有明确的受力结构）
  for (const x of [-4.92, -2.18]) {
    awn.add(tubeBetween(new THREE.Vector3(x, 3.76, 3.02), new THREE.Vector3(x, 3.88, 3.82), 0.022, M.bronze, 8));
    awn.add(rbox(0.09, 0.12, 0.035, 0.015, M.bronze, x, 3.76, z0 + 0.018));
  }
  registerObject({ id: 'awning-entrance', name: '入口红色雨棚', cat: '建筑', desc: "红色坡面雨棚，顶面印有金拱门与 McDonald's 字标，带篷布厚度、贴合坡度的侧封板、白色滚边与斜撑。" }, awn);
  g.add(awn);

  /* ----- 点餐 / 取餐柜台区 ----- */
  const counter = createPart(g, {
    id: 'counter', name: '点餐与取餐柜台', cat: '建筑',
    desc: '木饰面柜台与石材勒脚、菜单灯箱、带搁板和食物的保温陈列柜、收银机、带支柱的防飞沫玻璃、台面下灯带与红色小雨棚；窗洞后为真实的一层室内。',
  });
  const baseStone = new THREE.MeshStandardMaterial({ color: '#6d6861', roughness: 0.86 });
  // 石材勒脚 + 木饰面柜体 + 台面
  counter.add(rbox(4.9, 0.11, 0.16, 0.02, baseStone, 0.285, 1.295, z0 + 0.045));
  counter.add(rbox(4.87, 0.76, 0.1, 0.022, M.slatWood, 0.285, 1.67, z0 + 0.04));
  counter.add(rbox(5.02, 0.11, 0.44, 0.03, M.whiteTrim, 0.285, 2.11, z0 + 0.15));
  // 台面下暖色灯带（呼应参考图的柜下光）
  counter.add(box(4.86, 0.024, 0.024, M.bulbWarm, 0.285, 2.04, z0 + 0.345, { cast: false, receive: false }));
  // 菜单灯箱（收在两立柱之间）+ 底压条 + 上压条
  counter.add(plane(4.88, 0.66, M.toneMapOff(T.menuTexture()), { x: 0.285, y: 3.25, z: z0 + 0.058 }));
  counter.add(rbox(4.96, 0.05, 0.09, 0.016, M.bronze, 0.285, 2.9, z0 + 0.06));
  counter.add(rbox(4.94, 0.035, 0.1, 0.014, M.bronze, 0.285, 3.592, z0 + 0.06));
  // 菜单上方红色门楣
  counter.add(rbox(5.14, 0.3, 0.09, 0.022, M.awningRed, 0.285, 3.72, z0 + 0.05));
  // 边框立柱
  counter.add(rbox(0.085, 2.64, 0.14, 0.02, M.bronze, -2.2, 2.56, z0 + 0.05));
  counter.add(rbox(0.085, 2.64, 0.14, 0.02, M.bronze, 2.77, 2.56, z0 + 0.05));

  // 保温陈列柜：上下铜板、四角立柱、玻璃罩、暖光背板、两层搁板与食物
  const dispX = -0.95, dispZ = z0 + 0.18;
  const warmBack = new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffab4d', emissiveIntensity: 1.25, roughness: 0.6 });
  counter.add(rbox(0.96, 0.05, 0.4, 0.02, M.bronze, dispX, 2.19, dispZ));
  counter.add(rbox(0.96, 0.045, 0.4, 0.02, M.bronze, dispX, 2.732, dispZ));
  for (const [dx, dz] of [[-0.45, -0.175], [0.45, -0.175], [-0.45, 0.175], [0.45, 0.175]]) {
    counter.add(rbox(0.03, 0.5, 0.03, 0.01, M.bronze, dispX + dx, 2.46, dispZ + dz));
  }
  counter.add(plane(0.86, 0.46, warmBack, { x: dispX, y: 2.46, z: dispZ - 0.155 }));
  for (const sy of [2.35, 2.555]) counter.add(rbox(0.88, 0.02, 0.3, 0.008, M.bronzeLight, dispX, sy, dispZ - 0.01));
  const caseGlass = box(0.9, 0.49, 0.36, M.glassCase, dispX, 2.46, dispZ, { cast: false });
  caseGlass.renderOrder = 4;
  counter.add(caseGlass);
  // 上层：汉堡与薯条盒；下层：派盒与鸡块盒
  for (let i = 0; i < 3; i++) {
    const bx = dispX - 0.28 + i * 0.28;
    counter.add(cyl(0.075, 0.075, 0.055, M.bun, bx, 2.395, dispZ + 0.01, { seg: 12 }));
    counter.add(cyl(0.08, 0.08, 0.018, M.foodWarm, bx, 2.375, dispZ + 0.01, { seg: 12 }));
  }
  counter.add(rbox(0.1, 0.13, 0.07, 0.015, M.interiorRed, dispX + 0.38, 2.44, dispZ + 0.02));
  for (let i = 0; i < 3; i++) {
    counter.add(rbox(0.16, 0.06, 0.12, 0.02, i === 1 ? M.interiorRed : M.creamPlain, dispX - 0.24 + i * 0.24, 2.305, dispZ + 0.01));
  }

  // 收银机（底座 + 支架颈 + 倾斜屏幕 + 钱箱缝）
  for (const x of [1.25, 1.95]) {
    const rg = new THREE.Group();
    rg.add(rbox(0.34, 0.22, 0.3, 0.028, M.darkMetal, 0, 0.11, 0));
    rg.add(rbox(0.09, 0.1, 0.09, 0.02, M.darkMetal, 0, 0.26, 0.02));
    const scr = rbox(0.3, 0.22, 0.032, 0.02, M.darkMetal, 0, 0.37, 0.015);
    scr.rotation.x = -0.3;
    rg.add(scr);
    rg.add(plane(0.25, 0.17, M.screen, { x: 0, y: 0.375, z: 0.0315, rx: -0.3 }));
    rg.add(box(0.28, 0.012, 0.012, M.bronzeLight, 0, 0.14, 0.152));
    rg.position.set(x, 2.165, z0 + 0.2);
    counter.add(rg);
  }
  // 台面小物：托盘与纸巾盒
  counter.add(rbox(0.38, 0.035, 0.26, 0.03, M.bronzeLight, 0.22, 2.1825, z0 + 0.18));
  counter.add(rbox(0.14, 0.11, 0.1, 0.025, M.creamPlain, 0.22, 2.255, z0 + 0.18));

  // 防飞沫玻璃（顶部铜压条 + 两根立柱与夹块）
  const guard = plane(4.6, 0.58, M.glassSparkle, { x: 0.285, y: 2.66, z: z0 + 0.33 });
  guard.renderOrder = 4;
  counter.add(guard);
  counter.add(rbox(4.64, 0.03, 0.035, 0.012, M.bronze, 0.285, 2.955, z0 + 0.33));
  for (const gx of [-1.98, 2.55]) {
    counter.add(cyl(0.016, 0.016, 0.79, M.bronze, gx, 2.56, z0 + 0.33, { seg: 10 }));
    counter.add(rbox(0.09, 0.028, 0.09, 0.012, M.bronze, gx, 2.179, z0 + 0.33));
    for (const gy of [2.42, 2.9]) counter.add(rbox(0.055, 0.045, 0.05, 0.012, M.bronze, gx, gy, z0 + 0.33));
  }

  // 柜台上方红色小雨棚 + 墙面安装轨 + 底部筒灯
  const can = new THREE.Group();
  const canTop = rbox(5.3, 0.07, 0.68, 0.03, M.awningRed, 0.285, 4.0, z0 + 0.31);
  canTop.rotation.x = 0.26;
  can.add(canTop);
  can.add(rbox(5.3, 0.15, 0.05, 0.02, M.awningRed, 0.285, 3.865, z0 + 0.64));
  can.add(rbox(5.32, 0.045, 0.062, 0.016, M.whiteTrim, 0.285, 3.78, z0 + 0.645));
  can.add(rbox(5.3, 0.09, 0.08, 0.02, M.bronze, 0.285, 4.055, z0 + 0.02));
  // 篷下四盏小筒灯：与篷面同角度
  const soffit = new THREE.Group();
  soffit.position.set(0.285, 4.0, z0 + 0.31);
  soffit.rotation.x = 0.26;
  for (const lx of [-2.05, -0.75, 0.55, 1.85]) {
    const dl = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.02, 12), M.bulbWarm);
    dl.position.set(lx, -0.045, -0.04);
    soffit.add(dl);
  }
  can.add(soffit);
  counter.add(can);
}

function mkJText(text, { w = 256, h = 80, px = 38 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,0)';
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#f4ede0';
  g.font = `700 ${px}px ${T.FONT}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ */
/* 一层门脸 - 右侧面                                                     */
/* ------------------------------------------------------------------ */

function buildGroundRight(g, M) {
  const x0 = 4.2;
  const grp = createPart(g, {
    id: 'ground-right', name: '右侧展示窗', cat: '建筑',
    desc: '一层右侧两扇古铜框展示窗（墙体真实开洞、玻璃后即一层室内）、窗下木饰墙板、展示窗上方的小徽标与带斜撑的红色小雨棚。',
  });
  const addWindow = (zc, w, yc, h, variant) => {
    // 玻璃退入 0.28 厚墙体中部，透过玻璃看到真实的一层室内
    const glass = plane(w - 0.02, h - 0.02, M.glassSparkle, { x: x0 - 0.06, y: yc, z: zc, ry: Math.PI / 2 });
    glass.renderOrder = 4;
    grp.add(glass);
    // 窗框（倒角）
    grp.add(rbox(0.14, h + 0.16, 0.09, 0.022, M.bronze, x0 + 0.05, yc, zc - w / 2 - 0.04));
    grp.add(rbox(0.14, h + 0.16, 0.09, 0.022, M.bronze, x0 + 0.05, yc, zc + w / 2 + 0.04));
    grp.add(rbox(0.16, 0.09, w + 0.18, 0.022, M.bronze, x0 + 0.05, yc + h / 2 + 0.04, zc));
    grp.add(rbox(0.16, 0.09, w + 0.18, 0.022, M.bronze, x0 + 0.05, yc - h / 2 - 0.04, zc));
    // 横档
    grp.add(rbox(0.115, 0.045, w - 0.04, 0.015, M.bronze, x0 + 0.055, yc + h * 0.2, zc));
    if (variant === 0) {
      grp.add(rbox(0.13, h, 0.065, 0.018, M.bronze, x0 + 0.055, yc, zc));
    }
    // 窗台板（白色石材，带倒角与小托座）
    grp.add(rbox(0.24, 0.095, w + 0.28, 0.03, M.whiteTrim, x0 + 0.11, yc - h / 2 - 0.115, zc));
    for (const dz of [-w * 0.32, w * 0.32]) {
      grp.add(rbox(0.12, 0.1, 0.09, 0.02, M.trimStone, x0 + 0.065, yc - h / 2 - 0.165, zc + dz));
    }
  };

  // 展示窗 A（转角旁）
  addWindow(-0.1, 1.2, 2.42, 1.42, 0);
  // 展示窗 B（靠后）
  addWindow(-2.95, 1.05, 2.36, 1.3, 1);

  // 窗下木饰板（两扇窗对称）
  grp.add(rbox(0.08, 0.32, 1.32, 0.02, M.slatWood, x0 + 0.045, 1.5, -0.1));
  grp.add(rbox(0.08, 0.32, 1.17, 0.02, M.slatWood, x0 + 0.045, 1.5, -2.95));

  // 右侧小雨棚（带倒角、托架与白色饰边）
  const can = new THREE.Group();
  const top = rbox(1.44, 0.06, 0.58, 0.026, M.awningRed, 0, 3.56, 0.27);
  top.rotation.x = 0.26;
  can.add(top);
  can.add(rbox(1.44, 0.13, 0.05, 0.02, M.awningRed, 0, 3.44, 0.55));
  can.add(rbox(1.46, 0.04, 0.062, 0.015, M.whiteTrim, 0, 3.36, 0.555));
  for (const sx of [-0.55, 0.55]) {
    can.add(tubeBetween(new THREE.Vector3(sx, 3.37, 0.02), new THREE.Vector3(sx, 3.46, 0.36), 0.018, M.bronze, 8));
  }
  can.rotation.y = Math.PI / 2;
  can.position.set(x0, 0, -0.06);
  grp.add(can);

  // 挑檐下两盏小筒灯
  for (const zz of [-0.1, -2.95]) {
    grp.add(cyl(0.06, 0.06, 0.02, M.bulbWarm, x0 + 0.3, 4.432, zz, { seg: 12, cast: false, receive: false }));
  }
}

/* ------------------------------------------------------------------ */
/* 屋顶：女儿墙、屋顶花园、金拱门、空调机组                               */
/* ------------------------------------------------------------------ */

function buildRoof(g, M) {
  const { cx, cz } = L;

  const structure = createPart(g, {
    id: 'roof-structure', name: '屋面与女儿墙', cat: '屋顶',
    desc: '檐口暖色灯带、带倒角的屋面板与女儿墙、白色压顶滴水线、屋面周边石材压边。', view: [0.45, 0.8, 0.55],
  });
  // 檐口（带暖色灯带）
  const roofAt = (mesh) => { mesh.position.x = cx; mesh.position.z = cz; structure.add(mesh); };
  roofAt(bevelSlab(12.62, 10.22, 1.8, 0.13, M.ledWarm, { y: 8.13, bevel: 0.028 }));
  roofAt(bevelSlab(12.5, 10.1, 1.74, 0.29, M.bandCream, { y: 8.24, bevel: 0.035 }));
  // 屋面板
  roofAt(bevelSlab(12.36, 9.96, 1.66, 0.34, M.roofDeck, { y: 8.24, bevel: 0.02 }));
  // 女儿墙
  roofAt(ringSlab(12.52, 10.12, 1.78, 12.0, 9.6, 1.52, 0.52, M.upperStone, { y: 8.52 }));
  // 女儿墙根部深色收口线
  roofAt(ringSlab(12.6, 10.2, 1.81, 12.46, 10.06, 1.74, 0.03, M.shadowGap, { y: 8.52 }));
  // 女儿墙压顶（带倒角）+ 压顶下口滴水线
  roofAt(bevelSlabRing(12.64, 10.24, 1.84, 11.9, 9.5, 1.47, 0.078, M.whiteTrim, { y: 9.04, bevel: 0.024 }));
  roofAt(ringSlab(12.585, 10.185, 1.81, 12.4, 10.0, 1.72, 0.032, M.whiteTrim, { y: 8.998 }));
  // 檐口暖色灯带（嵌入外沿）
  roofAt(ringSlab(12.56, 10.16, 1.77, 12.42, 10.02, 1.7, 0.085, M.ledWarm, { y: 8.34 }));
  // 屋面周边石材压边
  roofAt(ringSlab(12.1, 9.7, 1.57, 11.78, 9.38, 1.41, 0.03, M.curb, { y: 8.575 }));

  const roofY = L.ROOF_Y;
  const garden = createPart(g, {
    id: 'roof-garden', name: '屋顶花园', cat: '屋顶',
    desc: '三块互不重叠的石砌种植带、绿篱、灌木丛、小树、景石与庭院地灯；所有植被都落在种植带内。', view: [0.42, 0.95, 0.5],
  });

  /* ----- 屋顶种植带：石质围边 + 内部土壤（三块恰好拼接成 L 形）----- */
  const beds = [
    [-7.35, -5.30, -5.80, 2.90, 0.50],   // 左侧长条
    [-5.30, 0.25, -6.10, -4.70, 0.42],   // 后侧长条
    [-5.30, -1.35, 1.30, 2.90, 0.46],    // 前侧长条
  ];
  for (const [x0, x1, z0, z1, r] of beds) {
    const w = x1 - x0, d = z1 - z0;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const rim = bevelSlabRing(w, d, r, w - 0.2, d - 0.2, Math.max(0.06, r - 0.08), 0.14, M.curb, { y: roofY - 0.02, bevel: 0.022 });
    rim.position.x = mx; rim.position.z = mz;
    garden.add(rim);
    const soil = bevelSlab(w - 0.18, d - 0.18, Math.max(0.04, r - 0.07), 0.12, M.soil, { y: roofY - 0.015, bevel: 0.02 });
    soil.position.x = mx; soil.position.z = mz;
    garden.add(soil);
  }

  const hedgeMats = M.hedges;
  const addHedge = (w, h, d, x, yCenter, z, matIdx) => {
    const m = bevelSlab(w, d, Math.min(0.2, d * 0.3), h, hedgeMats[matIdx % hedgeMats.length], { y: yCenter - h / 2, bevel: 0.035 });
    m.position.x = x; m.position.z = z;
    garden.add(m);
  };
  // 左侧绿篱
  addHedge(0.95, 0.4, 1.5, -6.42, roofY + 0.16, -3.15, 0);
  addHedge(0.9, 0.44, 1.4, -6.4, roofY + 0.18, -1.6, 1);
  addHedge(0.95, 0.38, 1.4, -6.42, roofY + 0.15, -0.05, 0);
  addHedge(0.88, 0.42, 1.1, -6.42, roofY + 0.17, 1.0, 2);
  // 后侧绿篱
  addHedge(1.3, 0.4, 0.92, -4.85, roofY + 0.16, -5.45, 1);
  addHedge(1.25, 0.42, 0.95, -3.45, roofY + 0.17, -5.42, 0);
  addHedge(1.0, 0.36, 0.9, -2.2, roofY + 0.14, -5.45, 2);
  // 前侧绿篱（矮一些，露出后方拱门）
  addHedge(1.15, 0.34, 0.86, -6.0, roofY + 0.14, 2.16, 0);
  addHedge(1.15, 0.36, 0.86, -4.65, roofY + 0.15, 2.18, 1);
  addHedge(0.95, 0.3, 0.82, -3.45, roofY + 0.12, 2.18, 2);

  // 灌木丛（全部落在三块种植带内）
  const bushSpots = [
    [-5.72, -5.05, 0.44, 3], [-4.65, -5.12, 0.42, 4], [-3.6, -5.15, 0.46, 2], [-2.55, -5.15, 0.4, 1], [-1.55, -5.2, 0.34, 3],
    [-5.68, -3.72, 0.44, 1], [-5.68, -2.75, 0.4, 2], [-5.6, -1.72, 0.46, 3], [-5.68, -0.8, 0.4, 0], [-5.72, 0.12, 0.44, 4], [-5.68, 0.92, 0.4, 2],
    [-6.55, -0.45, 0.36, 1], [-6.52, 1.65, 0.38, 3], [-6.52, 2.28, 0.34, 4],
    [-5.62, 2.25, 0.36, 0], [-4.4, 2.22, 0.34, 3], [-3.2, 2.2, 0.36, 2], [-2.05, 2.15, 0.32, 1],
    [-1.1, -5.2, 0.28, 4], [-0.35, -5.2, 0.26, 1],
  ];
  const rnd = T.rng(99);
  bushSpots.forEach(([x, z, r, c]) => garden.add(makeBush(M, x, roofY + 0.105, z, r, c, rnd)));

  // 屋顶小树
  garden.add(makeSmallTree(M, -5.92, roofY + 0.08, -2.45, 1.2, 0.66, rnd));
  garden.add(makeSmallTree(M, -4.5, roofY + 0.08, -5.15, 1.3, 0.58, rnd));
  garden.add(makeSmallTree(M, -3.8, roofY + 0.08, 1.95, 0.98, 0.52, rnd));

  // 景石（按埋深落在土面上）
  const rocks = [[-5.5, -4.15, 0.24], [-4.55, -4.85, 0.18], [-5.95, -1.5, 0.2], [-2.0, -4.75, 0.2], [-6.3, 2.1, 0.16], [-1.95, 2.2, 0.15]];
  rocks.forEach(([x, z, sz], i) => garden.add(makeRock(M, x, roofY + 0.085 + sz * 0.36, z, sz, i)));

  // 庭院小地灯（灯柱 + 球形灯 + 底环）
  const lights = [[-7.02, -3.9], [-7.02, -2.15], [-7.0, -0.1], [-6.75, 1.55], [-4.7, -4.5], [-2.35, -4.48], [-3.3, 2.6]];
  lights.forEach(([x, z]) => {
    const inBed = beds.some(([x0, x1, z0, z1]) => x > x0 + 0.08 && x < x1 - 0.08 && z > z0 + 0.08 && z < z1 - 0.08);
    const baseY = inBed ? roofY + 0.0 : roofY;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, inBed ? 0.27 : 0.2, 8), M.darkMetal);
    post.position.set(x, baseY + (inBed ? 0.12 : 0.1) + 0.005, z); garden.add(post);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.025, 10), M.darkMetal);
    collar.position.set(x, baseY + (inBed ? 0.02 : 0.02), z); garden.add(collar);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), M.bulbWarm);
    bulb.position.set(x, baseY + (inBed ? 0.30 : 0.23), z); garden.add(bulb);
  });

  /* ----- 屋顶金拱门 ----- */
  const arches = buildRoofArches(M, -2.5, roofY, -1.95, 0.28);
  registerObject({ id: 'roof-arches', name: '屋顶金拱门', cat: '屋顶', desc: '立体金色双拱、拱脚套环与倒角石材底座，是整个场景的制高点。' }, arches);
  g.add(arches);

  /* ----- 空调机组 ----- */
  const hvac = createPart(g, {
    id: 'roof-hvac', name: '屋顶空调机组', cat: '屋顶',
    desc: '两组带风扇护网、管道法兰、减振脚垫与顶部压边的商用空调外机，置于屋面右后角。',
  });
  hvac.add(buildHvac(M, 1.5, roofY, -4.72, 1.2, 0.72, 0.84, 0.001));
  hvac.add(buildHvac(M, 2.82, roofY, -4.68, 1.0, 0.74, 0.84, 0.001));
}

/** 3D 金拱门：两段连续拱形管道 + 石材底座 + 金色脚座与拱脚套环 */
export function buildRoofArches(M, x, baseY, z, rotY) {
  const grp = new THREE.Group();
  const a = 0.68;       // 单拱半径
  const leg = 1.95;     // 直腿高度
  const tubeR = 0.23;

  // 底座：下层大圆角石台 + 上层收分石台（均带倒角）
  const plinth1 = bevelSlab(3.85, 1.55, 0.12, 0.16, M.trimStone, { y: 0, bevel: 0.03 });
  plinth1.castShadow = true; plinth1.receiveShadow = true;
  grp.add(plinth1);
  const plinth2 = bevelSlab(3.42, 1.2, 0.08, 0.3, M.trimStone, { y: 0.16, bevel: 0.026 });
  grp.add(plinth2);
  // 金色底条（带倒角）
  const footStrip = bevelSlab(3.34, 0.74, 0.1, 0.14, M.archYellowDark, { y: 0.455, bevel: 0.03 });
  grp.add(footStrip);
  // 底条上的细金属嵌条（前后各一道）
  for (const sz of [-0.315, 0.315]) grp.add(rbox(3.18, 0.016, 0.025, 0.008, M.archYellow, 0, 0.603, sz));

  // 拱形中心线
  const pts = [];
  pts.push(new THREE.Vector3(-2 * a, 0, 0));
  pts.push(new THREE.Vector3(-2 * a, leg * 0.55, 0));
  pts.push(new THREE.Vector3(-2 * a, leg, 0));
  for (let i = 1; i <= 14; i++) {
    const th = Math.PI - (i / 14) * Math.PI;
    pts.push(new THREE.Vector3(-a + a * Math.cos(th), leg + a * Math.sin(th) + tubeR * 0.2, 0));
  }
  for (let i = 1; i <= 14; i++) {
    const th = Math.PI - (i / 14) * Math.PI;
    pts.push(new THREE.Vector3(a + a * Math.cos(th), leg + a * Math.sin(th) + tubeR * 0.2, 0));
  }
  pts.push(new THREE.Vector3(2 * a, leg * 0.55, 0));
  pts.push(new THREE.Vector3(2 * a, 0, 0));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const tubeMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 180, tubeR, 16, false), M.archYellow);
  tubeMesh.scale.z = 1.35;
  tubeMesh.castShadow = true; tubeMesh.receiveShadow = true;
  const archGroup = new THREE.Group();
  archGroup.add(tubeMesh);

  // 拱脚收口球 + 金色套环（遮住管脚与底条交接）
  for (const sx of [-2 * a, 2 * a]) {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(tubeR * 1.02, 16, 12), M.archYellow);
    cap.position.set(sx, 0.02, 0);
    cap.scale.z = 1.35;
    cap.castShadow = true;
    archGroup.add(cap);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.282, 0.09, 22), M.archYellowDark);
    cuff.position.set(sx, 0.19, 0);
    cuff.scale.z = 1.22;
    cuff.castShadow = true;
    cuff.receiveShadow = true;
    archGroup.add(cuff);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.262, 0.018, 8, 24), M.archYellow);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(sx, 0.235, 0);
    collar.scale.y = 1.22;
    archGroup.add(collar);
  }
  archGroup.position.y = 0.46;
  grp.add(archGroup);

  grp.position.set(x, baseY, z);
  grp.rotation.y = rotY;
  return grp;
}

function buildHvac(M, x, y, z, w, h, d, rot) {
  const g = new THREE.Group();
  const pad = rbox(w + 0.14, 0.08, d + 0.14, 0.025, M.hvacDark, 0, 0.04, 0);
  g.add(pad);
  const tex = T.hvacTexture();
  const sideMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.3 });
  const topMat = M.hvacBody;
  const mats = [sideMat, sideMat, topMat, topMat, sideMat, sideMat];
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  body.position.y = 0.08 + h / 2;
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  // 顶部压边 + 底部腰线
  g.add(rbox(w + 0.06, 0.05, d + 0.06, 0.02, M.hvacBody, 0, 0.08 + h + 0.005, 0));
  g.add(rbox(w + 0.045, 0.04, d + 0.045, 0.016, M.hvacDark, 0, 0.1, 0));
  // 减振脚垫
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.add(rbox(0.13, 0.05, 0.13, 0.014, M.darkMetal, sx * (w / 2 - 0.16), 0.105, sz * (d / 2 - 0.14)));
  }
  // 顶部风扇罩
  const fanX = -w * 0.12;
  const fanBase = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.06, 20), M.hvacDark);
  fanBase.position.set(fanX, 0.08 + h + 0.06, 0); fanBase.castShadow = true; g.add(fanBase);
  const fanCap = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.035, 20), M.hvacBody);
  fanCap.position.set(fanX, 0.08 + h + 0.105, 0); g.add(fanCap);
  // 护网三根
  for (let k = 0; k < 3; k++) {
    const bar = rbox(0.36, 0.018, 0.028, 0.008, M.hvacDark, fanX, 0.08 + h + 0.126, 0);
    bar.rotation.y = (k * Math.PI) / 3;
    g.add(bar);
  }
  // 顶部管道 + 弯头 + 法兰
  const px = w * 0.28, pz = d * 0.2;
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10), M.hvacBody);
  pipe.position.set(px, 0.08 + h + 0.14, pz); g.add(pipe);
  g.add(cyl(0.065, 0.065, 0.035, M.hvacDark, px, 0.08 + h + 0.035, pz, { seg: 12 }));
  const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.36, 10), M.hvacBody);
  elbow.rotation.z = Math.PI / 2;
  elbow.position.set(px - 0.16, 0.08 + h + 0.39, pz); g.add(elbow);
  g.add(cyl(0.062, 0.062, 0.03, M.hvacDark, px - 0.33, 0.08 + h + 0.39, pz, { seg: 12, rz: Math.PI / 2 }));
  g.position.set(x, y, z);
  g.rotation.y = rot;
  return g;
}

/* ------------------------------------------------------------------ */
/* 植被与石块的小工具（供建筑屋顶与景观复用）                             */
/* ------------------------------------------------------------------ */

const sphereGeoCache = new Map();
function getSphereGeo(detail) {
  if (!sphereGeoCache.has(detail)) {
    sphereGeoCache.set(detail, new THREE.IcosahedronGeometry(1, detail));
  }
  return sphereGeoCache.get(detail);
}

export function makeBush(M, x, y, z, radius, colorIdx, rnd) {
  const g = new THREE.Group();
  const n = 3 + Math.floor(rnd() * 3);
  const mats = M.leaf;
  let minY = Infinity;
  for (let i = 0; i < n; i++) {
    const s = radius * (0.62 + rnd() * 0.45);
    const m = new THREE.Mesh(getSphereGeo(2), mats[(colorIdx + i) % mats.length]);
    const ang = rnd() * Math.PI * 2;
    const rad = i === 0 ? 0 : radius * (0.5 + rnd() * 0.45);
    m.position.set(Math.cos(ang) * rad, s * (0.62 + rnd() * 0.1), Math.sin(ang) * rad);
    m.scale.set(s, s * (0.78 + rnd() * 0.16), s);
    // 只保留轻微俯仰/侧倾 + 随机朝向：避免椭球翻转后底缘忽高忽低
    m.rotation.set((rnd() - 0.5) * 0.35, rnd() * 3, (rnd() - 0.5) * 0.35);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    minY = Math.min(minY, m.position.y - s * 0.96);
  }
  // 整体上提，使最低一瓣恰好落在 y=0 的种植面/铺装上，不悬空也不穿地
  for (const m of g.children) m.position.y -= minY;
  g.position.set(x, y, z);
  return g;
}

export function makeSmallTree(M, x, y, z, height, canopyR, rnd) {
  const g = new THREE.Group();
  const trunkH = height * 0.48;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(canopyR * 0.07, canopyR * 0.11, trunkH, 7), M.trunk);
  trunk.position.y = trunkH / 2; trunk.castShadow = true; g.add(trunk);
  // 两段分枝让树更自然
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(canopyR * 0.045, canopyR * 0.06, height * 0.3, 6), M.trunk);
  b1.position.set(canopyR * 0.13, trunkH + height * 0.08, 0);
  b1.rotation.z = -0.5; b1.castShadow = true; g.add(b1);
  const b2 = new THREE.Mesh(new THREE.CylinderGeometry(canopyR * 0.04, canopyR * 0.055, height * 0.26, 6), M.trunk);
  b2.position.set(-canopyR * 0.11, trunkH + height * 0.07, canopyR * 0.05);
  b2.rotation.z = 0.55; b2.rotation.x = 0.3; b2.castShadow = true; g.add(b2);

  const canopyY = height - canopyR * 0.72;
  const blobs = [
    [0, canopyY + canopyR * 0.15, 0, canopyR * 0.72, 1],
    [canopyR * 0.5, canopyY - canopyR * 0.12, 0.12, canopyR * 0.52, 2],
    [-canopyR * 0.5, canopyY - canopyR * 0.1, -0.08, canopyR * 0.55, 0],
    [0.08, canopyY - canopyR * 0.32, canopyR * 0.42, canopyR * 0.48, 2],
    [-0.1, canopyY - canopyR * 0.34, -canopyR * 0.4, canopyR * 0.46, 1],
    [canopyR * 0.25, canopyY + canopyR * 0.42, -canopyR * 0.2, canopyR * 0.42, 3],
    [-canopyR * 0.3, canopyY + canopyR * 0.34, canopyR * 0.22, canopyR * 0.4, 1],
  ];
  for (const [bx, by, bz, br, ci] of blobs) {
    const m = new THREE.Mesh(getSphereGeo(2), M.leaf[ci % M.leaf.length]);
    m.position.set(bx, by, bz);
    m.scale.set(br, br * 0.82, br);
    m.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  g.position.set(x, y, z);
  return g;
}

export function makeRock(M, x, y, z, size, seed = 0) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), seed % 2 ? M.rock : M.rockLight);
  m.position.set(x, y + size * 0.35, z);
  m.scale.set(1.15, 0.72 + (seed % 3) * 0.08, 0.95);
  m.rotation.set(seed * 0.7, seed * 1.3, seed * 0.4);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
