import * as THREE from 'three';

/**
 * 主场景物体目录。
 * 每个条目里的 object 就是主场景场景图上的那个 Object3D 本体——
 * 主场景用它渲染，管理台直接引用它做隔离/查看，不克隆、不建副本。
 */
export const OBJECTS = [];

/** 管理台列表的分类顺序 */
export const CATEGORY_ORDER = ['基座', '建筑', '招牌', '屋顶', '景观'];

export function registerObject(meta, object) {
  if (!(object instanceof THREE.Object3D)) {
    throw new Error(`registerObject: ${meta.id} 不是 Object3D`);
  }
  if (OBJECTS.some((o) => o.id === meta.id)) {
    throw new Error(`registerObject: 重复的物体 id "${meta.id}"`);
  }
  const entry = { desc: '', ...meta, object };
  object.name = entry.id;
  object.userData.objectId = entry.id;
  OBJECTS.push(entry);
  return object;
}

/**
 * 在主场景里新建一个物体分组并立即登记。
 * 返回的分组照常 add 网格，它本身就是目录条目引用的对象。
 */
export function createPart(parent, meta) {
  const group = new THREE.Group();
  group.name = meta.id;
  parent.add(group);
  registerObject(meta, group);
  return group;
}

export function findObject(id) {
  return OBJECTS.find((o) => o.id === id) || null;
}
