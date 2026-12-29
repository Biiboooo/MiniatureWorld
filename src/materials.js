import * as THREE from 'three';
import * as T from './textures.js';

let cache = null;

export function getMaterials() {
  if (cache) return cache;

  const std = (o) => new THREE.MeshStandardMaterial(o);

  const stoneBeige = T.stoneTexture({ base: '#d2bc95', seed: 7 });
  const stoneCream = T.stoneTexture({ base: '#e3d2b0', seed: 11 });
  const stoneTrim = T.stoneTexture({ base: '#eadfc8', seed: 13, courses: 3 });
  const roofConcrete = T.concreteTexture({ base: '#9b9a96', seed: 15, seams: 4 });

  const leafMats = [
    std({ color: '#1c3619', roughness: 0.94, flatShading: true }),
    std({ color: '#294a22', roughness: 0.94, flatShading: true }),
    std({ color: '#385f29', roughness: 0.94, flatShading: true }),
    std({ color: '#4e7030', roughness: 0.94, flatShading: true }),
    std({ color: '#728338', roughness: 0.94, flatShading: true }),
  ];

  const flowerMats = [
    std({ color: '#f2b23a', roughness: 0.8 }),
    std({ color: '#e2643a', roughness: 0.8 }),
    std({ color: '#f4d76b', roughness: 0.8 }),
    std({ color: '#d94b64', roughness: 0.8 }),
    std({ color: '#f3ede0', roughness: 0.8 }),
  ];

  const M = {
    // 基座
    baseConcrete: std({ map: T.concreteTexture({ base: '#93918c', seed: 4 }), roughness: 0.92 }),
    redBand: std({ color: '#c30e28', roughness: 0.5 }),
    sidewalk: std({ map: T.paverTexture(), roughness: 0.88 }),
    curb: std({ color: '#d3cdc1', roughness: 0.9 }),

    // 建筑外墙
    groundWall: std({ map: stoneBeige, roughness: 0.86 }),
    bandCream: std({ map: stoneCream, roughness: 0.84 }),
    upperStone: std({ map: stoneCream, roughness: 0.84 }),
    creamPlain: std({ color: '#e2d4b8', roughness: 0.86 }),
    trimStone: std({ map: stoneTrim, roughness: 0.84 }),

    // 金属与玻璃
    bronze: std({ color: '#5a3a28', roughness: 0.42, metalness: 0.65 }),
    bronzeLight: std({ color: '#8a6244', roughness: 0.45, metalness: 0.55 }),
    darkMetal: std({ color: '#36322e', roughness: 0.5, metalness: 0.5 }),
    glass: new THREE.MeshStandardMaterial({
      color: '#d7ecf2', roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.2,
      side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6,
    }),
    glassSparkle: new THREE.MeshStandardMaterial({
      color: '#eef8fb', roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.16,
      depthWrite: false, envMapIntensity: 2.2,
    }),
    glassCase: new THREE.MeshStandardMaterial({
      color: '#e8f5f8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.24,
      depthWrite: false,
    }),

    // 品牌
    signRed: std({ color: '#c10c27', roughness: 0.42, emissive: '#8f0a1e', emissiveIntensity: 0.22 }),
    awningRed: std({ color: '#c60f29', roughness: 0.72 }),
    whiteTrim: std({ color: '#f4ede0', roughness: 0.7 }),
    archYellow: std({ color: '#ffc72c', roughness: 0.28, metalness: 0.35, envMapIntensity: 1.2 }),
    archYellowDark: std({ color: '#e8a30f', roughness: 0.35, metalness: 0.3 }),

    // 发光
    ledWarm: std({ color: '#ffd08a', emissive: '#ff9f3e', emissiveIntensity: 3.4, roughness: 0.6 }),
    lampGlow: std({ color: '#fff0cf', emissive: '#ffcb85', emissiveIntensity: 2.6, roughness: 0.6 }),
    bulbWarm: std({ color: '#fff3d8', emissive: '#ffd08a', emissiveIntensity: 3.0, roughness: 0.5 }),
    ceiling: std({ color: '#f6e7cf', emissive: '#ffd7a0', emissiveIntensity: 0.5, roughness: 0.9 }),
    interiorCream: std({ color: '#f0e3cb', roughness: 0.92 }),
    interiorRed: std({ color: '#b01f29', roughness: 0.75 }),

    // 木材
    tileFloor: std({ map: T.groundTileTexture(), roughness: 0.62 }),
    woodFloor: std({ map: T.woodTexture({ base: '#c99a62', grain: '#9c6c3c', repeat: 3 }), roughness: 0.78 }),
    woodMid: std({ map: T.woodTexture({ base: '#a8703d', grain: '#744620', repeat: 1 }), roughness: 0.72 }),
    woodDark: std({ color: '#6b4426', roughness: 0.7 }),
    woodLight: std({ color: '#e2c79c', roughness: 0.75 }),
    slatWood: std({ map: T.woodTexture({ base: '#9c6537', grain: '#6c4220', repeat: 2 }), roughness: 0.7 }),

    // 屋顶
    roofDeck: std({ map: roofConcrete, roughness: 0.92 }),
    hvacBody: std({ color: '#b9bcbf', roughness: 0.55, metalness: 0.35 }),
    hvacDark: std({ color: '#4a4d50', roughness: 0.6, metalness: 0.4 }),

    // 景观
    soil: std({ color: '#4b3a2a', roughness: 1 }),
    trunk: std({ color: '#6c4b34', roughness: 0.92, flatShading: true }),
    rock: std({ color: '#8f8a82', roughness: 0.95, flatShading: true }),
    rockLight: std({ color: '#b3aea4', roughness: 0.95, flatShading: true }),
    leaf: leafMats,
    flowers: flowerMats,
    hedges: [
      std({ color: '#2c5025', roughness: 0.95 }),
      std({ color: '#3a632c', roughness: 0.95 }),
      std({ color: '#4a7433', roughness: 0.95 }),
    ],
    potTerracotta: std({ color: '#b9836a', roughness: 0.85 }),
    potStone: std({ color: '#cfc6b6', roughness: 0.9 }),
    benchWood: std({ color: '#8f5f38', roughness: 0.78 }),
    bikeRed: std({ color: '#c8202d', roughness: 0.45, metalness: 0.4 }),
    tire: std({ color: '#2a2826', roughness: 0.9 }),
    whitePlastic: std({ color: '#f0ebe0', roughness: 0.6 }),
    // 收口阴影缝 / 屏幕 / 食物
    shadowGap: std({ color: '#451018', roughness: 0.95 }),
    screen: std({ color: '#8fc4de', emissive: '#3a7aa6', emissiveIntensity: 0.75, roughness: 0.25 }),
    foodWarm: std({ color: '#e2a04a', roughness: 0.62 }),
    bun: std({ color: '#e8b25c', roughness: 0.75 }),
    brass: std({ color: '#b08a46', roughness: 0.4, metalness: 0.6 }),
  };

  // 贴图类平面材质
  M.decal = (tex, opts = {}) =>
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: true, ...opts });

  M.print = (tex) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: true });
  M.toneMapOff = (tex) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });

  cache = M;
  return M;
}
