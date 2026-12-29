import * as THREE from 'three';
import { OBJECTS, CATEGORY_ORDER, findObject } from './registry.js';

/** 隔离查看时的纯色背景（无地面、无远景） */
const ISOLATE_BG = new THREE.Color('#e8e5df');
/** 默认观察方向：右前上方 3/4 视角，和主场景默认机位同一侧 */
const VIEW_DIR = new THREE.Vector3(0.62, 0.42, 0.66).normalize();
const MOBILE_BP = 720;

/**
 * 物体管理台：直接拿 OBJECTS 里的主场景对象做隔离与取景。
 * 不克隆任何对象/材质/贴图——隔离只是切换同一批 Object3D 的 visible，并临时改背景与控制器参数。
 */
export function createConsole({ scene, camera, controls, renderer, extras, flyTo, getHome }) {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const panel = $('console-panel');
  const listEl = $('console-list');
  const searchEl = $('console-search');
  const countEl = $('console-count');
  const btnConsole = $('btn-console');
  const btnClose = $('console-close');
  const cardEl = $('inspect-card');
  const cardCat = $('inspect-cat');
  const cardName = $('inspect-name');
  const cardDesc = $('inspect-desc');
  const cardTris = $('inspect-tris');
  const cardMeshes = $('inspect-meshes');
  const cardSize = $('inspect-size');

  const state = { open: false, isolated: false, selected: null, snapshot: null };

  /* ----------------------------- 列表渲染 ----------------------------- */

  function matches(entry, q) {
    if (!q) return true;
    return `${entry.name} ${entry.cat} ${entry.desc} ${entry.id}`.toLowerCase().includes(q);
  }

  function renderList() {
    const q = searchEl.value.trim().toLowerCase();
    listEl.textContent = '';
    let shown = 0;
    for (const cat of CATEGORY_ORDER) {
      const items = OBJECTS.filter((o) => o.cat === cat && matches(o, q));
      if (!items.length) continue;
      const group = document.createElement('section');
      group.className = 'obj-group';
      const title = document.createElement('div');
      title.className = 'obj-group-title';
      title.innerHTML = `<span>${cat}</span><em>${items.length}</em>`;
      group.appendChild(title);
      for (const entry of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'obj-item' + (state.selected === entry ? ' is-active' : '');
        btn.dataset.id = entry.id;
        btn.textContent = entry.name;
        btn.addEventListener('click', () => isolate(entry));
        group.appendChild(btn);
        shown++;
      }
      listEl.appendChild(group);
    }
    if (!shown) {
      const empty = document.createElement('div');
      empty.className = 'obj-empty';
      empty.textContent = '没有匹配的物体，换个关键词试试。';
      listEl.appendChild(empty);
    }
    countEl.textContent = q ? `${shown} / ${OBJECTS.length} 件` : `共 ${OBJECTS.length} 件`;
  }

  function setActive() {
    listEl.querySelectorAll('.obj-item').forEach((el) => {
      const on = !!state.selected && el.dataset.id === state.selected.id;
      el.classList.toggle('is-active', on);
      if (on) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
    });
    // 选中项（含深链进入）滚到列表可见范围内
    const active = listEl.querySelector('.obj-item.is-active');
    if (!active) return;
    const r = active.getBoundingClientRect();
    const lr = listEl.getBoundingClientRect();
    if (r.top < lr.top + 4) listEl.scrollTop -= lr.top + 4 - r.top;
    else if (r.bottom > lr.bottom - 4) listEl.scrollTop += r.bottom - lr.bottom + 4;
  }

  /* --------------------------- 选中物体的信息卡 --------------------------- */

  function updateCard(entry) {
    entry.object.updateWorldMatrix(true, true);
    const size = new THREE.Box3().setFromObject(entry.object).getSize(new THREE.Vector3());
    let tris = 0;
    let meshes = 0;
    entry.object.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      meshes++;
      const geo = o.geometry;
      const count = geo.index ? geo.index.count : (geo.attributes.position ? geo.attributes.position.count : 0);
      tris += Math.floor(count / 3);
    });
    cardCat.textContent = entry.cat;
    cardName.textContent = entry.name;
    cardDesc.textContent = entry.desc || '';
    cardTris.textContent = tris.toLocaleString('en-US');
    cardMeshes.textContent = String(meshes);
    cardSize.textContent = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)} m`;
    cardEl.classList.add('is-visible');
    cardEl.setAttribute('aria-hidden', 'false');
  }

  /* ----------------------------- 取景与背景 ----------------------------- */

  // 个别物体用更合适的默认观察方向（registry 条目里的 view），其余用统一 3/4 视角
  function entryViewDir(entry) {
    if (entry.view && entry.view.length === 3) {
      return new THREE.Vector3(entry.view[0], entry.view[1], entry.view[2]).normalize();
    }
    return VIEW_DIR;
  }

  // 面板遮住的区域（像素）。取景时把物体放到剩余区域的中心，并相应拉远相机。
  function overlayInsets() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    if (!state.open) return { right: 0, bottom: 0 };
    // 用布局尺寸而不是 getBoundingClientRect：不受面板入场位移的 transition 影响
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;
    if (!pw || !ph) return { right: 0, bottom: 0 };
    if (W <= MOBILE_BP) {
      return { right: 0, bottom: Math.max(0, Math.min(H * 0.6, H - panel.offsetTop + 8)) };
    }
    return { right: Math.max(0, Math.min(W * 0.5, W - panel.offsetLeft + 8)), bottom: 0 };
  }

  function applyFraming({ dir = VIEW_DIR, animate = true } = {}) {
    const entry = state.selected;
    if (!entry) return null;
    entry.object.updateWorldMatrix(true, true);
    const sphere = new THREE.Box3().setFromObject(entry.object).getBoundingSphere(new THREE.Sphere());
    const center = sphere.center.clone();
    const radius = Math.max(sphere.radius, 0.02);

    const W = window.innerWidth;
    const H = window.innerHeight;
    const ins = overlayInsets();
    // 把画面中心挪到未被面板遮住的区域中心
    camera.setViewOffset(W, H, ins.right / 2, ins.bottom / 2, W, H);

    const freeW = Math.max(W - ins.right, W * 0.35);
    const freeH = Math.max(H - ins.bottom, H * 0.35);
    // 相机仍按整幅视角成像，这里换算“未被面板遮挡的那块区域”对应的半视角
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const halfW = Math.atan(tanV * (freeW / H));
    const halfH = Math.atan(tanV * (freeH / H));
    const fit = radius / Math.sin(Math.min(halfW, halfH));
    const dist = fit * 1.14;

    controls.minDistance = radius * 0.16; // 允许贴近看细节（近裁剪面同步降到 0.02）
    controls.maxDistance = dist * 4.5;
    const pos = center.clone().addScaledVector(dir, dist);
    if (animate) {
      flyTo(pos, center, 680);
    } else {
      camera.position.copy(pos);
      controls.target.copy(center);
      controls.update();
    }
    return { center, radius, dist };
  }

  function takeSnapshot() {
    return {
      bg: scene.background,
      camPos: camera.position.clone(),
      target: controls.target.clone(),
      near: camera.near,
      minDistance: controls.minDistance,
      maxDistance: controls.maxDistance,
      minPolarAngle: controls.minPolarAngle,
      maxPolarAngle: controls.maxPolarAngle,
      enablePan: controls.enablePan,
      autoRotate: controls.autoRotate,
      shadowAuto: renderer.shadowMap.autoUpdate,
    };
  }

  /* --------------------------- 隔离 / 返回全景 / 退出 --------------------------- */

  function isolate(entryOrId, { instant = false } = {}) {
    const entry = typeof entryOrId === 'string' ? findObject(entryOrId) : entryOrId;
    if (!entry) return;
    if (!state.open) {
      openConsole(entry.id, { instant });
      return;
    }
    if (!state.isolated) state.snapshot = takeSnapshot();
    state.isolated = true;
    state.selected = entry;
    app.classList.add('is-isolated');

    // 同一批主场景对象：只留当前这一件可见
    for (const o of OBJECTS) o.object.visible = o === entry;
    for (const e of extras) e.visible = false;
    scene.background = ISOLATE_BG;
    // 阴影贴图在隔离状态恢复逐帧更新，只给当前物体投影
    renderer.shadowMap.autoUpdate = true;
    renderer.shadowMap.needsUpdate = true;

    // 近距检查：去掉俯仰限制与平移，放宽最近距离，降低近裁剪面
    controls.autoRotate = false;
    controls.enablePan = false;
    controls.minPolarAngle = 0.02;
    controls.maxPolarAngle = Math.PI - 0.02;
    camera.near = 0.02;
    camera.updateProjectionMatrix();

    applyFraming({ dir: entryViewDir(entry), animate: !instant });
    updateCard(entry);
    setActive();
    syncHash();
  }

  function showOverview({ fly = true, instant = false } = {}) {
    if (!state.isolated) return;
    const s = state.snapshot;
    state.isolated = false;
    state.selected = null;
    state.snapshot = null;
    app.classList.remove('is-isolated');

    for (const o of OBJECTS) o.object.visible = true;
    for (const e of extras) e.visible = true;
    scene.background = s.bg;

    camera.clearViewOffset();
    camera.near = s.near;
    camera.updateProjectionMatrix();
    controls.minDistance = s.minDistance;
    controls.maxDistance = s.maxDistance;
    controls.minPolarAngle = s.minPolarAngle;
    controls.maxPolarAngle = s.maxPolarAngle;
    controls.enablePan = s.enablePan;
    controls.autoRotate = s.autoRotate;
    // 回到主场景后恢复“静态阴影只渲染一次”，并强制重渲一次去掉隔离时的阴影数据
    renderer.shadowMap.autoUpdate = s.shadowAuto;
    renderer.shadowMap.needsUpdate = true;

    cardEl.classList.remove('is-visible');
    cardEl.setAttribute('aria-hidden', 'true');
    setActive();
    syncHash();
    if (fly) flyTo(s.camPos, s.target, instant ? 0 : 600);
  }

  function step(delta) {
    if (!state.selected) return;
    const idx = OBJECTS.indexOf(state.selected);
    const next = OBJECTS[(idx + delta + OBJECTS.length) % OBJECTS.length];
    isolate(next);
  }

  function openConsole(entryId = null, { instant = false } = {}) {
    if (state.open) {
      if (entryId) isolate(entryId, { instant });
      return;
    }
    state.open = true;
    app.classList.add('mode-console');
    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');
    btnConsole.setAttribute('aria-expanded', 'true');
    searchEl.value = '';
    renderList();
    if (entryId) isolate(entryId, { instant });
    else syncHash();
  }

  function closeConsole() {
    if (!state.open) return;
    if (state.isolated) showOverview({ fly: false });
    state.open = false;
    app.classList.remove('mode-console');
    panel.classList.remove('is-open');
    panel.setAttribute('aria-hidden', 'true');
    btnConsole.setAttribute('aria-expanded', 'false');
    searchEl.value = '';
    renderList();
    syncHash();
    const home = getHome();
    flyTo(home.pos, home.target, 600);
  }

  /* ------------------------------- 地址栏同步 ------------------------------- */

  function syncHash() {
    let hash = '';
    if (state.open) hash = '#console' + (state.selected ? `/${state.selected.id}` : '');
    try {
      const base = location.href.replace(/#.*$/, '');
      history.replaceState(null, '', hash ? base + hash : base);
    } catch {
      /* 某些浏览器对 file:// 限制 replaceState，忽略即可 */
    }
  }

  function openFromHash() {
    const m = location.hash.match(/^#console(?:\/([\w-]+))?$/);
    if (!m) return;
    const entry = m[1] ? findObject(m[1]) : null;
    openConsole(entry ? entry.id : null, { instant: true });
  }

  /* --------------------------------- 事件 --------------------------------- */

  btnConsole.addEventListener('click', () => openConsole());
  btnClose.addEventListener('click', closeConsole);
  searchEl.addEventListener('input', renderList);
  $('inspect-prev').addEventListener('click', () => step(-1));
  $('inspect-next').addEventListener('click', () => step(1));
  $('inspect-back').addEventListener('click', () => showOverview());

  window.addEventListener('keydown', (e) => {
    if (!state.open) return;
    if (e.key === 'Escape') {
      if (document.activeElement === searchEl) searchEl.blur();
      if (state.isolated) showOverview();
      else closeConsole();
      return;
    }
    const tag = e.target && e.target.tagName;
    if (state.isolated && tag !== 'INPUT' && tag !== 'TEXTAREA') {
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    }
  });

  // 手动改地址栏 hash 或浏览器前进/后退时，跟上管理台状态
  window.addEventListener('hashchange', () => {
    const m = location.hash.match(/^#console(?:\/([\w-]+))?$/);
    if (!m) {
      if (state.open) closeConsole();
      return;
    }
    const entry = m[1] ? findObject(m[1]) : null;
    if (!state.open) openConsole(entry ? entry.id : null, { instant: true });
    else if (entry) isolate(entry);
    else showOverview();
  });

  window.addEventListener('resize', () => {
    if (!state.open || !state.isolated) return;
    // 窗口变化后按当前观察方向重新取景，保持未被面板遮挡
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-8) dir.copy(VIEW_DIR); else dir.normalize();
    applyFraming({ dir, animate: false });
  });

  renderList();

  const api = {
    open: openConsole,
    close: closeConsole,
    isolate: (id) => isolate(id),
    exit: () => showOverview(),
    prev: () => step(-1),
    next: () => step(1),
    openFromHash,
    getState: () => ({
      open: state.open,
      isolated: state.isolated,
      selected: state.selected ? state.selected.id : null,
      count: OBJECTS.length,
    }),
  };
  window.__console = api;
  return api;
}
