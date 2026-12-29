import * as THREE from 'three';
import { roundedRectShape, roundedRectPath, roundedBoxGeo } from './helpers.js';

/**
 * 精修用的共用几何小工具。
 * 只负责“把基础体做得更有厚度与倒角”，不改变物体的整体尺寸与位置逻辑。
 */

/** 水平圆角板（带上下倒角）：外轮廓尺寸保持 w × d，底面位于 y，厚度 h */
export function bevelSlab(w, d, r, h, mat, { y = 0, bevel = 0.03, curveSegments = 10 } = {}) {
  const b = Math.max(0.001, Math.min(bevel, h * 0.45, w * 0.2, d * 0.2));
  const rr = Math.max(0.002, Math.min(r - b, w / 2 - b, d / 2 - b));
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w - 2 * b, d - 2 * b, rr), {
    depth: Math.max(0.002, h - 2 * b),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y + b;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 圆角方块（带倒角），位置为几何中心 */
export function rbox(w, h, d, r, mat, x = 0, y = 0, z = 0, { curveSegments = 0, bevelSegments = 0 } = {}) {
  // 小圆角/小件自动降段数：肉眼无差，面数省一半以上
  const cs = curveSegments || (r >= 0.1 ? 4 : r >= 0.05 ? 3 : r >= 0.025 ? 2 : 1);
  const bs = bevelSegments || (r >= 0.05 ? 2 : 1);
  const m = new THREE.Mesh(roundedBoxGeo(w, h, d, r, cs, bs), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 圆柱/圆台，位置为几何中心 */
export function cyl(rTop, rBot, h, mat, x = 0, y = 0, z = 0, {
  seg = 12, rx = 0, ry = 0, rz = 0, open = false, cast = true, receive = true,
} = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/**
 * 车削回转体：profile 为 [半径, 高度] 列表（自下而上）。
 * 未以轴心点收口的轮廓会自动补上封口。
 */
export function lathe(profile, mat, { segments = 20, x = 0, y = 0, z = 0, cast = true, receive = true } = {}) {
  const pts = profile.map(([r, yy]) => new THREE.Vector2(Math.max(r, 0.0001), yy));
  if (profile[0][0] > 0.0001) pts.unshift(new THREE.Vector2(0.0001, profile[0][1]));
  if (profile[profile.length - 1][0] > 0.0001) pts.push(new THREE.Vector2(0.0001, profile[profile.length - 1][1]));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, segments), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** 沿折线/曲线的圆管（拱、车把、弯管等） */
export function tube(points, radius, mat, {
  radial = 8, tubular = null, closed = false, tension = 0.5, curveType = 'centripetal',
} = {}) {
  const vs = points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(...p)));
  const curve = new THREE.CatmullRomCurve3(vs, closed, curveType, tension);
  const geo = new THREE.TubeGeometry(curve, tubular || Math.max(12, vs.length * 6), radius, radial, closed);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 薄环带（石材压顶、绿篱围边、镶边等），水平放置，底面位于 y */
export function trimRing(w, d, r, iw, id, ir, h, mat, { y = 0, curveSegments = 10 } = {}) {
  return bevelSlabRing(w, d, r, iw, id, ir, h, mat, { y, curveSegments, bevel: 0 });
}

/** 带倒角的环形板（边框、压顶） */
export function bevelSlabRing(w, d, r, iw, id, ir, h, mat, { y = 0, bevel = 0.02, curveSegments = 10 } = {}) {
  const b = Math.max(0.001, Math.min(bevel, h * 0.45, (w - iw) * 0.24, (d - id) * 0.24));
  const outer = roundedRectShape(w - 2 * b, d - 2 * b, Math.max(0.002, Math.min(r - b, w / 2 - b, d / 2 - b)));
  // 孔洞的倒角会向内收，因此倒角前的孔要预放大 2b
  const hole = roundedRectPath(new THREE.Path(), iw + 2 * b, id + 2 * b, Math.max(0.002, ir + b));
  outer.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: Math.max(0.002, h - 2 * b),
    bevelEnabled: true,
    bevelThickness: b,
    bevelSize: b,
    bevelSegments: 2,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y + b;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 沿 Z 轴的圆头螺栓/支柱（招牌挂件、把手连接柱等） */
export function standoffZ(r, len, mat, x, y, z) {
  return cyl(r, r, len, mat, x, y, z, { rx: Math.PI / 2, seg: 10 });
}
