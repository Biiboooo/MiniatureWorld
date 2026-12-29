import './style.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as T from './textures.js';
import { getMaterials } from './materials.js';
import { buildIsland, buildBuilding } from './building.js';
import { buildPlaza } from './props.js';
import { OBJECTS, findObject } from './registry.js';
import { createConsole } from './console.js';
import { createCrowd } from './crowd.js';

const stage = document.getElementById('stage');
const loader = document.getElementById('loader');
const btnRotate = document.getElementById('btn-rotate');
const btnReset = document.getElementById('btn-reset');

let renderer, scene, camera, controls;
let homePos = new THREE.Vector3(23.5, 20.5, 27);
const homeTarget = new THREE.Vector3(-0.2, 3.7, 0.2);

let tween = null;
// 不属于物体目录的布景（地面、接触阴影、动态人群），进管理台隔离时一并隐藏
const envExtras = [];
let consoleCtrl = null;
let doorCtrl = null;
let crowdCtrl = null;

function initRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  stage.appendChild(renderer.domElement);
}

function initScene() {
  const M = getMaterials();

  scene = new THREE.Scene();
  scene.background = T.backdropGradient();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  /* ---------- 相机与控制器 ---------- */
  camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.5, 260);
  homePos = computeHomePosition();
  camera.position.copy(homePos);
  camera.lookAt(homeTarget);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(homeTarget);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.7;
  controls.minDistance = 9;
  controls.maxDistance = 135;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 0.55;
  controls.update();

  /* ---------- 灯光 ---------- */
  const hemi = new THREE.HemisphereLight(0xfff5e6, 0xb6a288, 0.48);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffedd2, 3.25);
  sun.position.set(-15, 24, 13);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -21;
  sun.shadow.camera.right = 21;
  sun.shadow.camera.top = 21;
  sun.shadow.camera.bottom = -21;
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 75;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.045;
  scene.add(sun);
  scene.add(sun.target);

  // 冷色补光，让阴影通透
  const fill = new THREE.DirectionalLight(0xdbe8ff, 0.24);
  fill.position.set(18, 11, 16);
  scene.add(fill);

  // 后侧暖色轮廓光
  const rim = new THREE.DirectionalLight(0xffd9b3, 0.5);
  rim.position.set(8, 9, -18);
  scene.add(rim);

  // 二层室内暖光
  const in1 = new THREE.PointLight(0xffc98a, 88, 17, 2);
  in1.position.set(-2.4, 7.25, 0.3);
  scene.add(in1);
  const in2 = new THREE.PointLight(0xffc07a, 58, 13, 2);
  in2.position.set(1.9, 7.05, -2.6);
  scene.add(in2);
  // 一层柜台暖光溢出到人行道
  const counterGlow = new THREE.PointLight(0xffc27c, 16, 8, 2);
  counterGlow.position.set(0.4, 2.95, 4.4);
  scene.add(counterGlow);

  // 一层室内暖光：用餐区、前厅与楼梯间
  const inG1 = new THREE.PointLight(0xffcf96, 76, 14, 2);
  inG1.position.set(-4.3, 3.75, -0.5);
  scene.add(inG1);
  const inG2 = new THREE.PointLight(0xffc47f, 52, 11, 2);
  inG2.position.set(0.5, 3.7, 1.15);
  scene.add(inG2);
  const inG3 = new THREE.PointLight(0xffbf7a, 30, 8, 2);
  inG3.position.set(2.9, 2.8, -3.2);
  scene.add(inG3);


  /* ---------- 地面与远景 ---------- */
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(90, 64),
    new THREE.MeshStandardMaterial({ color: '#ebe4d8', roughness: 0.96, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  scene.add(ground);

  // 基座下的柔和接触阴影
  const soft = new THREE.Mesh(
    new THREE.PlaneGeometry(31, 28),
    new THREE.MeshBasicMaterial({ map: T.softShadowTexture(), transparent: true, depthWrite: false }),
  );
  soft.rotation.x = -Math.PI / 2;
  soft.position.set(0.6, 0.004, 0.5);
  scene.add(soft);
  envExtras.push(ground, soft);

  /* ---------- 场景搭建 ---------- */
  const world = new THREE.Group();
  world.add(buildIsland(M));
  world.add(buildBuilding(M));
  world.add(buildPlaza(M));
  scene.add(world);
}

function computeHomePosition() {
  const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
  const base = new THREE.Vector3(23.5, 20.5, 27);
  // 窄屏（竖屏手机）自动拉远，保证基座完整入镜
  const k = aspect < 1.35 ? Math.min(2.5, Math.pow(1.35 / aspect, 0.86)) : 1;
  return homeTarget.clone().add(base.sub(homeTarget).multiplyScalar(k));
}

/* ------------------------------- 相机缓动 --------------------------- */
function flyTo(pos, target, dur = 700) {
  if (dur <= 0) {
    tween = null;
    camera.position.copy(pos);
    controls.target.copy(target);
    controls.update();
    return;
  }
  tween = {
    start: performance.now(),
    dur,
    fromPos: camera.position.clone(),
    fromTarget: controls.target.clone(),
    toPos: pos.clone(),
    toTarget: target.clone(),
  };
}

/* ------------------------------- 交互 ------------------------------- */
function bindUI() {
  btnRotate.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    btnRotate.classList.toggle('is-on', controls.autoRotate);
  });
  btnReset.addEventListener('click', () => {
    flyTo(computeHomePosition(), homeTarget, 700);
  });
  // 用户开始操作时打断复位动画
  controls.addEventListener('start', () => { tween = null; });

  window.addEventListener('resize', onResize);
}

function onResize() {
  if (!renderer) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

/* ------------------------------ 正门开合 ---------------------------- */
// 直接驱动 entrance 里两扇实体门扇的铰链枢轴：支持 HUD 按钮、点击门扇与 API，带缓动动画
function createDoorController() {
  const entry = findObject('entrance');
  const entrance = entry && entry.object;
  const d = entrance && entrance.userData.door;
  if (!d) return null;
  const btn = document.getElementById('btn-door');
  const label = btn ? btn.querySelector('span') : null;
  const SPEED = 3.4; // rad/s（按真实时间计时，低帧率下也能按时开合）

  const apply = () => {
    d.left.rotation.y = -d.angle;
    d.right.rotation.y = d.angle;
    // 主场景平时不逐帧重算阴影，门动起来时按需重渲阴影贴图
    if (renderer && !renderer.shadowMap.autoUpdate) renderer.shadowMap.needsUpdate = true;
  };
  const syncUI = () => {
    if (!btn) return;
    btn.classList.toggle('is-on', d.open);
    btn.setAttribute('aria-pressed', d.open ? 'true' : 'false');
    btn.title = d.open ? '关闭正门' : '打开正门';
    if (label) label.textContent = d.open ? '关闭正门' : '打开正门';
  };
  const anim = { from: 0, to: 0, start: 0, dur: 0 };
  const begin = () => {
    anim.from = d.angle;
    anim.to = d.target;
    anim.start = performance.now();
    anim.dur = (Math.abs(anim.to - anim.from) / SPEED) * 1000;
    if (anim.dur < 1) {
      d.angle = anim.to;
      anim.dur = 0;
      apply();
    }
  };
  const set = (open, { instant = false } = {}) => {
    d.open = !!open;
    d.target = d.open ? d.openAngle : 0;
    if (instant) {
      d.angle = d.target;
      anim.dur = 0;
      apply();
    } else {
      begin();
    }
    syncUI();
    return d.open;
  };
  const toggle = (opts) => set(!d.open, opts);
  const update = () => {
    if (!anim.dur) return false;
    const t = Math.min(1, (performance.now() - anim.start) / anim.dur);
    const e = t * t * (3 - 2 * t); // smoothstep 缓动
    d.angle = anim.from + (anim.to - anim.from) * e;
    if (t >= 1) {
      d.angle = anim.to;
      anim.dur = 0;
    }
    apply();
    return true;
  };

  // 点击门扇开合（区分拖拽旋转与点击）
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let down = null;
  const dom = renderer.domElement;
  dom.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
  });
  dom.addEventListener('pointerup', (e) => {
    if (!down || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 5 || !quick) return;
    const app = document.getElementById('app');
    if (!app || app.classList.contains('is-isolated')) return;
    if (!entrance.visible) return;
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObjects([d.left, d.right], true).length) toggle();
  });
  if (btn) btn.addEventListener('click', () => toggle());

  apply();
  syncUI();
  return {
    set,
    toggle,
    update,
    isOpen: () => d.open,
    getAngle: () => d.angle,
    getTarget: () => d.target,
    openAngle: d.openAngle,
    state: d,
  };
}

/* ------------------------------- 主循环 ----------------------------- */
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (tween) {
    const t = Math.min(1, (performance.now() - tween.start) / tween.dur);
    const e = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(tween.fromPos, tween.toPos, e);
    controls.target.lerpVectors(tween.fromTarget, tween.toTarget, e);
    if (t >= 1) tween = null;
  }

  if (doorCtrl) doorCtrl.update();
  // 管理台隔离查看单件物体时暂停并隐藏动态人群（隔离时会隐藏 extras），回到全景后继续
  if (crowdCtrl && !(consoleCtrl && consoleCtrl.getState().isolated)) crowdCtrl.update(dt);
  controls.update();
  renderer.render(scene, camera);
}

function boot() {
  try {
    initRenderer();
    initScene();
    bindUI();
    doorCtrl = createDoorController();
    crowdCtrl = createCrowd({ scene, doorCtrl });
    envExtras.push(crowdCtrl.root);
    consoleCtrl = createConsole({
      scene,
      camera,
      controls,
      renderer,
      extras: envExtras,
      flyTo,
      getHome: () => ({ pos: computeHomePosition(), target: homeTarget }),
    });
    animate();
    // 首帧渲染完成后淡出加载层
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        // 场景为静态布景，阴影贴图只需渲染一次，后续仅相机运动
        renderer.shadowMap.autoUpdate = false;
        loader.classList.add('is-done');
        window.__dbg = { camera, controls, renderer, scene, objects: OBJECTS, console: consoleCtrl, door: doorCtrl, crowd: crowdCtrl };
        // 支持 #console 或 #console/<物体id> 直接进入管理台
        consoleCtrl.openFromHash();
        window.__READY = true;
      });
    });
  } catch (err) {
    console.error(err);
    loader.innerHTML = '<div class="loader-text" style="max-width:80%;text-align:center;line-height:1.8">当前浏览器无法初始化 3D 场景（WebGL 不可用）。请更换现代浏览器或开启硬件加速后重试。</div>';
  }
}

// 先让加载层绘制一帧，再开始搭建
setTimeout(boot, 60);
