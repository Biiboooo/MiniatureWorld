import * as THREE from 'three';

export function roundedRectPath(p, w, d, r) {
  const x = -w / 2;
  const y = -d / 2;
  r = Math.min(r, w / 2, d / 2);
  p.moveTo(x + r, y);
  p.lineTo(x + w - r, y);
  p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x + w, y + d - r);
  p.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  p.lineTo(x + r, y + d);
  p.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x, y + r);
  p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}

export function roundedRectShape(w, d, r) {
  return roundedRectPath(new THREE.Shape(), w, d, r);
}

export function ringShape(w, d, r, iw, id, ir) {
  const outer = roundedRectShape(w, d, r);
  const hole = roundedRectPath(new THREE.Path(), iw, id, ir);
  outer.holes.push(hole);
  return outer;
}

/** 水平圆角板：底面位于 y，厚度 h */
export function slab(w, d, r, h, mat, { y = 0, curveSegments = 10 } = {}) {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, d, r), {
    depth: h,
    bevelEnabled: false,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function ringSlab(w, d, r, iw, id, ir, h, mat, { y = 0, curveSegments = 10 } = {}) {
  const geo = new THREE.ExtrudeGeometry(ringShape(w, d, r, iw, id, ir), {
    depth: h,
    bevelEnabled: false,
    curveSegments,
  });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function box(w, h, d, mat, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

export function plane(w, h, mat, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = false, receive = false } = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** 两点之间的圆柱（管道、车架等） */
export function tubeBetween(a, b, radius, mat, radial = 8) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, radial, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 圆角小方块（招牌底板、坐垫等） */
export function roundedBoxGeo(w, h, d, r = 0.05, curveSegments = 5, bevelSegments = 2) {
  const shape = roundedRectShape(w, h, r);
  const bevel = Math.min(0.02, d * 0.3);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments,
    curveSegments,
  });
  geo.translate(0, 0, -(d - bevel * 2) / 2);
  return geo;
}

/** 圆角盒（种植箱、矮绿篱等） */
export function softBox(w, h, d, r, mat, x = 0, y = 0, z = 0) {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), {
    depth: d,
    bevelEnabled: false,
    curveSegments: 6,
  });
  geo.translate(0, 0, -d / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
