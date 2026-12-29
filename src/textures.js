import * as THREE from 'three';

export const FONT = '"Arial Rounded MT Bold", "Arial Black", "Segoe UI", "Microsoft YaHei", Arial, sans-serif';

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, { rx = 1, ry = 1, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (rx !== 1 || ry !== 1) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(rx, ry);
  }
  t.anisotropy = 8;
  return t;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** 金色拱门 M（2D） */
export function drawArches(g, cx, baseY, width, color = '#ffc72c', outline = true) {
  const a = width / 4;
  const lw = width * 0.135;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (outline) {
    g.strokeStyle = '#e39a06';
    g.lineWidth = lw * 1.3;
    for (const ox of [-a, a]) {
      g.beginPath();
      g.arc(cx + ox, baseY, a, Math.PI, Math.PI * 2, false);
      g.stroke();
    }
  }
  g.strokeStyle = color;
  g.lineWidth = lw;
  for (const ox of [-a, a]) {
    g.beginPath();
    g.arc(cx + ox, baseY, a, Math.PI, Math.PI * 2, false);
    g.stroke();
  }
  g.restore();
}

function drawWordmark(g, text, cx, baselineY, px, { color = '#ffffff', italic = true, shadow = true } = {}) {
  g.save();
  g.font = `${italic ? 'italic ' : ''}900 ${px}px ${FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  if (shadow) {
    g.fillStyle = 'rgba(90, 6, 14, 0.35)';
    g.fillText(text, cx + px * 0.03, baselineY + px * 0.045);
  }
  g.fillStyle = color;
  g.fillText(text, cx, baselineY);
  g.restore();
}

/* ------------------------------------------------------------------ */
/* 基础材质贴图                                                          */
/* ------------------------------------------------------------------ */

export function stoneTexture({ base = '#d9c8a9', seed = 7, courses = 4, joints = true, repeat = 0.25 } = {}) {
  const [c, g] = mk(512, 512);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  const r = rng(seed);
  // 柔和的石材斑驳
  for (let i = 0; i < 1100; i++) {
    const light = r() > 0.45;
    g.fillStyle = light ? `rgba(255,247,230,${0.025 + r() * 0.05})` : `rgba(105,86,62,${0.02 + r() * 0.045})`;
    const s = 2 + r() * 12;
    g.fillRect(r() * 512, r() * 512, s, s * (0.5 + r()));
  }
  const ch = 512 / courses;
  for (let i = 0; i < courses; i++) {
    const y = i * ch;
    g.fillStyle = 'rgba(110, 88, 60, 0.42)';
    g.fillRect(0, y, 512, 3);
    g.fillStyle = 'rgba(255, 250, 236, 0.38)';
    g.fillRect(0, y + 3, 512, 2.5);
    if (joints) {
      const step = ch * 1.75;
      const off = (i % 2) * step * 0.5;
      for (let x = off; x < 512 + step; x += step) {
        g.fillStyle = 'rgba(110, 88, 60, 0.34)';
        g.fillRect(x % 512, y, 2.5, ch);
      }
    }
  }
  return toTex(c, { rx: repeat, ry: repeat });
}

export function paverTexture({ repeat = 0.25 } = {}) {
  const [c, g] = mk(512, 512);
  const r = rng(21);
  const tones = ['#d7d0c3', '#d1cabd', '#dad3c6', '#ccc4b6', '#d4ccbe'];
  const n = 4;
  const s = 512 / n;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      g.fillStyle = tones[Math.floor(r() * tones.length)];
      g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 26; k++) {
        g.fillStyle = r() > 0.5 ? 'rgba(255,250,238,0.18)' : 'rgba(110,98,82,0.10)';
        g.fillRect(i * s + r() * s, j * s + r() * s, 2 + r() * 8, 2 + r() * 8);
      }
      // 轻微倒角高光
      g.fillStyle = 'rgba(255,250,240,0.22)';
      g.fillRect(i * s + 2, j * s + 2, s - 4, 2);
    }
  }
  g.strokeStyle = 'rgba(120, 108, 92, 0.48)';
  g.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke();
  }
  return toTex(c, { rx: repeat, ry: repeat });
}

export function concreteTexture({ base = '#a9a8a3', seed = 5, repeat = 0.25, seams = 0 } = {}) {
  const [c, g] = mk(512, 512);
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  const r = rng(seed);
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = r() > 0.5 ? `rgba(255,255,250,${0.02 + r() * 0.05})` : `rgba(50,46,40,${0.02 + r() * 0.06})`;
    const s = 1 + r() * 7;
    g.fillRect(r() * 512, r() * 512, s, s);
  }
  if (seams) {
    g.strokeStyle = 'rgba(60,56,50,0.3)';
    g.lineWidth = 2.5;
    for (let i = 0; i < seams; i++) {
      const p = (i / seams) * 512;
      g.beginPath(); g.moveTo(p, 0); g.lineTo(p, 512); g.stroke();
      g.beginPath(); g.moveTo(0, p); g.lineTo(512, p); g.stroke();
    }
  }
  return toTex(c, { rx: repeat, ry: repeat });
}

export function woodTexture({ base = '#a8703d', grain = '#7a4a25', repeat = 1 } = {}) {
  const [c, g] = mk(256, 256);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  const r = rng(33);
  for (let i = 0; i < 70; i++) {
    const x = r() * 256;
    g.strokeStyle = i % 3 === 0 ? grain : 'rgba(255,220,170,0.16)';
    g.globalAlpha = 0.08 + r() * 0.24;
    g.lineWidth = 1 + r() * 2.4;
    g.beginPath();
    g.moveTo(x, 0);
    g.bezierCurveTo(x + (r() - 0.5) * 22, 85, x + (r() - 0.5) * 22, 170, x + (r() - 0.5) * 14, 256);
    g.stroke();
  }
  g.globalAlpha = 1;
  return toTex(c, { rx: repeat, ry: repeat });
}

/** 一层室内浅色地砖（与用餐区木地板区分） */
export function groundTileTexture() {
  const [c, g] = mk(512, 512);
  const n = 4, s = 512 / n;
  const tones = ['#ece0c8', '#e4d5b9', '#e8d9bf', '#dfceb0'];
  const r = rng(47);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      g.fillStyle = tones[(i + j) % tones.length];
      g.fillRect(i * s, j * s, s, s);
      for (let k = 0; k < 26; k++) {
        g.fillStyle = `rgba(150,120,80,${0.02 + r() * 0.04})`;
        g.fillRect(i * s + r() * s, j * s + r() * s, 2 + r() * 7, 2 + r() * 5);
      }
    }
  }
  g.strokeStyle = 'rgba(150,122,88,0.55)';
  g.lineWidth = 3;
  for (let i = 0; i <= n; i++) {
    g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke();
  }
  return toTex(c, { rx: 0.5, ry: 0.5 });
}

/* ------------------------------------------------------------------ */
/* 招牌 / 面板贴图（透明底，覆在红色底板上）                              */
/* ------------------------------------------------------------------ */

export function mainSignTexture() {
  const [c, g] = mk(1024, 400);
  drawArches(g, 512, 162, 272);
  drawWordmark(g, "McDonald's", 512, 344, 140);
  return toTex(c);
}

export function miniSignTexture() {
  const [c, g] = mk(512, 430);
  drawArches(g, 256, 128, 168);
  drawWordmark(g, "McDonald's", 256, 330, 86);
  return toTex(c);
}

export function squareLogoTexture() {
  const [c, g] = mk(256, 256);
  drawArches(g, 128, 138, 124);
  drawWordmark(g, "McDonald's", 128, 222, 40);
  return toTex(c);
}

export function awningTexture() {
  const [c, g] = mk(1024, 360);
  const r = rng(2);
  // 红色篷布底，带纵向布纹
  const grad = g.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, '#d21c2e');
  grad.addColorStop(1, '#b31223');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 360);
  for (let i = 0; i < 1024; i += 64) {
    g.fillStyle = 'rgba(80,0,10,0.10)';
    g.fillRect(i, 0, 3, 360);
    g.fillStyle = 'rgba(255,255,255,0.05)';
    g.fillRect(i + 3, 0, 3, 360);
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(255,255,255,${0.01 + r() * 0.025})`;
    g.fillRect(r() * 1024, r() * 360, 4 + r() * 30, 2);
  }
  drawArches(g, 236, 205, 132);
  drawWordmark(g, "McDonald's", 652, 246, 104);
  return toTex(c);
}

export function lovinTexture() {
  const [c, g] = mk(512, 860);
  drawWordmark(g, "i'm", 262, 330, 168);
  drawWordmark(g, 'lovin\'', 262, 505, 168);
  drawWordmark(g, 'it', 262, 680, 168);
  return toTex(c);
}

export function open24Texture() {
  const [c, g] = mk(360, 1000);
  drawArches(g, 180, 158, 150);
  drawWordmark(g, "McDonald's", 180, 258, 62);
  drawWordmark(g, 'OPEN', 180, 400, 92);
  drawWordmark(g, '24', 180, 584, 190);
  drawWordmark(g, 'HOURS', 180, 710, 92);
  drawWordmark(g, 'every day', 180, 790, 42, { italic: false, shadow: false });
  return toTex(c);
}

export function pylonHeaderTexture() {
  const [c, g] = mk(512, 420);
  drawArches(g, 256, 150, 180);
  drawWordmark(g, "McDonald's", 256, 330, 88);
  return toTex(c);
}

export function pylonInfoTexture() {
  const [c, g] = mk(512, 700);
  g.clearRect(0, 0, 512, 700);
  roundRect(g, 0, 0, 512, 700, 44);
  g.fillStyle = '#2a2622';
  g.fill();
  const rows = ['DRIVE THRU', 'PLAY PLACE', 'RESTROOM'];
  g.strokeStyle = '#ffffff';
  g.fillStyle = '#ffffff';
  g.lineWidth = 6;
  g.lineJoin = 'round';
  rows.forEach((label, i) => {
    const cy = 140 + i * 200;
    // 图标
    g.save();
    g.translate(78, cy);
    if (i === 0) {
      roundRect(g, -30, -10, 60, 26, 8); g.stroke();
      g.beginPath(); g.arc(-16, 20, 9, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(16, 20, 9, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.moveTo(-30, 8); g.lineTo(-40, 8); g.lineTo(-40, -4); g.stroke();
    } else if (i === 1) {
      g.beginPath(); g.moveTo(-26, 24); g.lineTo(0, -28); g.lineTo(26, 24); g.stroke();
      g.beginPath(); g.moveTo(-26, 24); g.lineTo(26, 24); g.stroke();
      g.beginPath(); g.moveTo(0, -28); g.lineTo(0, 24); g.stroke();
    } else {
      g.beginPath(); g.arc(0, -22, 11, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(-16, 26); g.lineTo(-12, -2); g.lineTo(12, -2); g.lineTo(16, 26); g.closePath(); g.fill();
    }
    g.restore();
    g.font = `800 50px ${FONT}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(label, 150, cy + 4);
  });
  // 分隔细线
  g.strokeStyle = 'rgba(255,255,255,0.18)';
  g.lineWidth = 2;
  for (const y of [245, 445]) {
    g.beginPath(); g.moveTo(40, y); g.lineTo(472, y); g.stroke();
  }
  return toTex(c);
}

/* ------------------------------------------------------------------ */
/* 橱窗 / 菜单 / 室内底图                                                */
/* ------------------------------------------------------------------ */

function drawBurger(g, cx, cy, s) {
  // 面包顶
  g.fillStyle = '#d98a2b';
  g.beginPath();
  g.ellipse(cx, cy - s * 0.22, s * 0.5, s * 0.3, 0, Math.PI, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f1c27a';
  g.beginPath();
  g.ellipse(cx, cy - s * 0.25, s * 0.44, s * 0.22, 0, Math.PI, Math.PI * 2);
  g.fill();
  // 芝麻
  g.fillStyle = '#fff3d6';
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.ellipse(cx + i * s * 0.14, cy - s * 0.33 - Math.abs(i) * -s * 0.02, s * 0.028, s * 0.018, 0.4, 0, 7);
    g.fill();
  }
  // 生菜
  g.fillStyle = '#6fae3a';
  g.beginPath();
  for (let i = 0; i <= 8; i++) {
    const x = cx - s * 0.54 + (i / 8) * s * 1.08;
    const y = cy - s * 0.06 + Math.sin(i * 2.1) * s * 0.045;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.lineTo(cx + s * 0.48, cy + s * 0.02);
  g.lineTo(cx - s * 0.48, cy + s * 0.02);
  g.closePath();
  g.fill();
  // 肉饼
  g.fillStyle = '#6d3a1c';
  roundRect(g, cx - s * 0.46, cy + s * 0.02, s * 0.92, s * 0.14, s * 0.06);
  g.fill();
  // 芝士
  g.fillStyle = '#ffc72c';
  g.beginPath();
  g.moveTo(cx - s * 0.5, cy + s * 0.14);
  g.lineTo(cx + s * 0.5, cy + s * 0.14);
  g.lineTo(cx + s * 0.42, cy + s * 0.24);
  g.lineTo(cx - s * 0.3, cy + s * 0.24);
  g.closePath();
  g.fill();
  // 面包底
  g.fillStyle = '#d98a2b';
  roundRect(g, cx - s * 0.46, cy + s * 0.2, s * 0.92, s * 0.16, s * 0.08);
  g.fill();
}

export function menuTexture() {
  const [c, g] = mk(1280, 190);
  g.fillStyle = '#3a2314';
  g.fillRect(0, 0, 1280, 190);
  const titles = ['BIG MAC', 'McNUGGETS', 'FRIES', 'McFLURRY'];
  const prices = ['5.99', '4.49', '2.29', '3.59'];
  for (let i = 0; i < 4; i++) {
    const x = 14 + i * 316;
    const grad = g.createLinearGradient(0, 12, 0, 178);
    grad.addColorStop(0, '#fff2c4');
    grad.addColorStop(1, '#ffd884');
    roundRect(g, x, 12, 300, 166, 14);
    g.fillStyle = grad;
    g.fill();
    g.strokeStyle = 'rgba(140,80,20,0.4)';
    g.lineWidth = 3;
    g.stroke();
    if (i === 0) drawBurger(g, x + 82, 102, 110);
    else if (i === 1) {
      g.fillStyle = '#c9822e';
      for (let k = 0; k < 5; k++) {
        const bx = x + 34 + (k % 3) * 44;
        const by = 66 + Math.floor(k / 3) * 38;
        g.beginPath();
        g.ellipse(bx, by, 22, 15, 0.3 * (k - 2), 0, 7);
        g.fill();
        g.fillStyle = '#e8a64c';
        g.beginPath(); g.ellipse(bx - 4, by - 4, 10, 6, 0.3, 0, 7); g.fill();
        g.fillStyle = '#c9822e';
      }
    } else if (i === 2) {
      g.fillStyle = '#d62b2b';
      g.beginPath();
      g.moveTo(x + 40, 60); g.lineTo(x + 118, 60); g.lineTo(x + 104, 138); g.lineTo(x + 56, 138);
      g.closePath(); g.fill();
      g.fillStyle = '#ffd23e';
      for (let k = 0; k < 9; k++) g.fillRect(x + 52 + (k % 4) * 13, 48 - Math.floor(k / 4) * 16, 9, 58 + Math.floor(k / 4) * 16);
    } else {
      g.fillStyle = '#f3ead8';
      roundRect(g, x + 46, 60, 66, 78, 16); g.fill();
      g.fillStyle = '#7a4320';
      g.beginPath(); g.ellipse(x + 79, 164, 12, 26, 0, 0, 7); g.fill();
    }
    g.fillStyle = '#7a2b16';
    g.font = `900 30px ${FONT}`;
    g.textAlign = 'left';
    g.fillText(titles[i], x + 138, 80);
    g.fillStyle = '#3a2314';
    g.font = `900 44px ${FONT}`;
    g.fillText('$' + prices[i], x + 138, 132);
    g.fillStyle = 'rgba(80,45,15,0.45)';
    roundRect(g, x + 238, 150, 44, 14, 7); g.fill();
  }
  return toTex(c);
}

export function kitchenTexture() {
  const [c, g] = mk(1024, 300);
  const grad = g.createLinearGradient(0, 0, 0, 300);
  grad.addColorStop(0, '#3c2411');
  grad.addColorStop(0.35, '#8a5322');
  grad.addColorStop(1, '#d99445');
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 300);
  // 后墙暖光
  const glow = g.createRadialGradient(512, 130, 20, 512, 130, 520);
  glow.addColorStop(0, 'rgba(255,214,140,0.85)');
  glow.addColorStop(0.5, 'rgba(240,160,70,0.35)');
  glow.addColorStop(1, 'rgba(60,30,10,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 1024, 300);
  // 吊灯
  for (let i = 0; i < 5; i++) {
    const x = 110 + i * 200;
    g.strokeStyle = 'rgba(30,16,6,0.8)';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 46); g.stroke();
    g.fillStyle = '#2a1a0c';
    g.beginPath(); g.moveTo(x - 26, 76); g.lineTo(x - 9, 46); g.lineTo(x + 9, 46); g.lineTo(x + 26, 76); g.closePath(); g.fill();
    const lg = g.createRadialGradient(x, 82, 2, x, 82, 52);
    lg.addColorStop(0, 'rgba(255,240,200,1)');
    lg.addColorStop(0.35, 'rgba(255,200,110,0.7)');
    lg.addColorStop(1, 'rgba(255,180,80,0)');
    g.fillStyle = lg;
    g.beginPath(); g.arc(x, 84, 52, 0, 7); g.fill();
  }
  // 后厨设备剪影
  g.fillStyle = 'rgba(40,22,10,0.78)';
  const blocks = [
    [40, 150, 130, 150], [190, 170, 90, 130], [620, 140, 110, 160], [760, 160, 150, 140], [930, 150, 70, 150],
  ];
  for (const [x, y, w, h] of blocks) { roundRect(g, x, y, w, h, 8); g.fill(); }
  // 不锈钢高光与台面
  g.fillStyle = 'rgba(255,225,170,0.35)';
  for (const [x, y, w] of [[48, 158, 114], [198, 178, 74], [628, 148, 94], [768, 168, 134]]) g.fillRect(x, y, w, 6);
  g.fillStyle = 'rgba(255,190,110,0.5)';
  g.fillRect(0, 262, 1024, 38);
  g.fillStyle = 'rgba(50,26,10,0.6)';
  g.fillRect(0, 258, 1024, 6);
  return toTex(c);
}

export function doorInteriorTexture() {
  const [c, g] = mk(512, 600);
  const grad = g.createLinearGradient(0, 0, 0, 600);
  grad.addColorStop(0, '#fff6de');
  grad.addColorStop(0.55, '#f8cf8a');
  grad.addColorStop(1, '#d99a58');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 600);
  // 天花暖光
  for (const [x, y, r] of [[150, 90, 150], [370, 110, 130], [260, 40, 160]]) {
    const rg = g.createRadialGradient(x, y, 4, x, y, r);
    rg.addColorStop(0, 'rgba(255,248,225,0.95)');
    rg.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 地板透视线
  g.strokeStyle = 'rgba(120,70,30,0.22)';
  g.lineWidth = 3;
  for (let i = 0; i <= 8; i++) {
    g.beginPath();
    g.moveTo(256 + (i - 4) * 26, 420);
    g.lineTo(256 + (i - 4) * 96, 600);
    g.stroke();
  }
  for (const y of [440, 482, 534, 592]) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
  }
  // 迎宾台
  g.fillStyle = '#8a5327';
  roundRect(g, 300, 350, 190, 86, 10); g.fill();
  g.fillStyle = '#f5e6c8';
  roundRect(g, 292, 342, 206, 16, 8); g.fill();
  g.fillStyle = '#c8102e';
  g.fillRect(310, 372, 170, 26);
  // 左侧绿植与装饰
  g.fillStyle = '#44652f';
  g.beginPath(); g.arc(86, 300, 44, 0, 7); g.fill();
  g.fillStyle = '#5b7f38';
  g.beginPath(); g.arc(112, 276, 28, 0, 7); g.fill();
  g.fillStyle = '#efe2cc';
  roundRect(g, 62, 336, 48, 46, 8); g.fill();
  // 吊灯
  for (const [x, y] of [[170, 190], [330, 205], [250, 160]]) {
    g.strokeStyle = '#4a2c14'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, y - 20); g.stroke();
    g.fillStyle = '#3a2413';
    g.beginPath(); g.ellipse(x, y - 12, 22, 10, 0, 0, 7); g.fill();
    g.fillStyle = '#fff4d0';
    g.beginPath(); g.arc(x, y + 2, 9, 0, 7); g.fill();
  }
  // 提亮中心区域，模拟室内灯光
  const light = g.createRadialGradient(256, 280, 20, 256, 280, 360);
  light.addColorStop(0, 'rgba(255, 238, 200, 0.42)');
  light.addColorStop(0.6, 'rgba(255, 220, 160, 0.16)');
  light.addColorStop(1, 'rgba(255, 210, 140, 0)');
  g.fillStyle = light;
  g.fillRect(0, 0, 512, 600);
  // 玻璃反光
  const sheen = g.createLinearGradient(0, 0, 512, 600);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.02)');
  sheen.addColorStop(0.5, 'rgba(255,255,255,0.10)');
  sheen.addColorStop(0.62, 'rgba(255,255,255,0)');
  g.fillStyle = sheen;
  g.fillRect(0, 0, 512, 600);
  return toTex(c);
}

export function sideWindowTexture(variant = 0) {
  const [c, g] = mk(512, 560);
  const grad = g.createLinearGradient(0, 0, 0, 560);
  grad.addColorStop(0, '#fff0c8');
  grad.addColorStop(0.6, '#f6c478');
  grad.addColorStop(1, '#b4743a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 560);
  const glow = g.createRadialGradient(256, 140, 20, 256, 140, 340);
  glow.addColorStop(0, 'rgba(255,248,224,0.9)');
  glow.addColorStop(1, 'rgba(255,220,160,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 560);
  // 顶灯
  for (const x of [110, 256, 402]) {
    g.fillStyle = 'rgba(255,244,214,0.95)';
    roundRect(g, x - 42, 26, 84, 16, 8); g.fill();
  }
  if (variant === 0) {
    // 陈列柜 + 点心
    g.fillStyle = 'rgba(60, 34, 16, 0.82)';
    roundRect(g, 60, 300, 392, 34, 8); g.fill();
    roundRect(g, 60, 430, 392, 40, 8); g.fill();
    g.fillStyle = 'rgba(255, 236, 200, 0.22)';
    roundRect(g, 60, 250, 392, 230, 12); g.fill();
    g.strokeStyle = 'rgba(70, 40, 18, 0.7)';
    g.lineWidth = 6;
    roundRect(g, 60, 250, 392, 230, 10); g.stroke();
    const foods = ['#e0a14a', '#c8102e', '#f5d78a', '#8a4a1f', '#e6b25e', '#d94f2b', '#ffe0a3', '#a86a2e'];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = foods[i];
      g.beginPath();
      g.ellipse(100 + i * 44, 388 - (i % 2) * 8, 15, 11, 0.2, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 7; i++) {
      g.fillStyle = foods[(i + 3) % 8];
      g.fillRect(92 + i * 48, 344, 26, 22);
    }
    // 咖啡机
    g.fillStyle = '#2f2620';
    roundRect(g, 330, 232, 110, 70, 8); g.fill();
    g.fillStyle = 'rgba(255,220,160,0.8)';
    g.fillRect(344, 244, 40, 10);
  } else {
    // 第二扇窗：高脚桌与菜单屏
    g.fillStyle = '#2f2620';
    roundRect(g, 70, 150, 160, 92, 10); g.fill();
    g.fillStyle = '#ffd98a';
    roundRect(g, 82, 162, 136, 68, 6); g.fill();
    g.fillStyle = '#c8102e';
    g.fillRect(96, 176, 46, 10);
    g.fillRect(96, 196, 70, 8);
    g.fillStyle = 'rgba(60,34,16,0.82)';
    roundRect(g, 70, 360, 372, 30, 8); g.fill();
    g.fillStyle = '#f7ead0';
    roundRect(g, 250, 330, 150, 30, 8); g.fill();
  }
  // 玻璃反光条
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath();
  g.moveTo(40, 0); g.lineTo(180, 0); g.lineTo(60, 560); g.lineTo(-40, 560); g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.09)';
  g.beginPath();
  g.moveTo(230, 0); g.lineTo(300, 0); g.lineTo(190, 560); g.lineTo(140, 560); g.closePath();
  g.fill();
  return toTex(c);
}

export function muralTexture() {
  const [c, g] = mk(512, 300);
  g.fillStyle = '#a5141f';
  g.fillRect(0, 0, 512, 300);
  g.strokeStyle = '#7d0d16';
  g.lineWidth = 14;
  g.strokeRect(7, 7, 498, 286);
  // 黄色抽象图案
  g.fillStyle = '#f4b63a';
  g.beginPath(); g.arc(150, 170, 86, 0, 7); g.fill();
  g.fillStyle = '#f9d67b';
  g.beginPath(); g.arc(150, 170, 52, 0, 7); g.fill();
  g.fillStyle = '#c8102e';
  g.beginPath(); g.arc(150, 170, 26, 0, 7); g.fill();
  drawArches(g, 372, 200, 150, '#ffc72c', false);
  g.fillStyle = '#f4b63a';
  g.fillRect(330, 230, 200, 10);
  g.fillRect(330, 252, 140, 10);
  return toTex(c);
}

export function hvacTexture() {
  const [c, g] = mk(256, 256);
  g.fillStyle = '#b6b9bc';
  g.fillRect(0, 0, 256, 256);
  // 边框
  g.strokeStyle = 'rgba(60,62,66,0.5)';
  g.lineWidth = 6;
  g.strokeRect(4, 4, 248, 248);
  // 百叶
  for (let i = 0; i < 11; i++) {
    const y = 42 + i * 17;
    g.fillStyle = 'rgba(52,56,60,0.82)';
    g.fillRect(24, y, 208, 8);
    g.fillStyle = 'rgba(255,255,255,0.28)';
    g.fillRect(24, y + 8, 208, 2.5);
  }
  g.fillStyle = 'rgba(80,84,88,0.65)';
  g.fillRect(24, 14, 90, 16);
  return toTex(c);
}

export function backdropGradient() {
  const [c, g] = mk(512, 512);
  const rg = g.createRadialGradient(256, 236, 40, 256, 256, 380);
  rg.addColorStop(0, '#fcfaf5');
  rg.addColorStop(0.55, '#f4efe5');
  rg.addColorStop(1, '#e6dfd2');
  g.fillStyle = rg;
  g.fillRect(0, 0, 512, 512);
  return toTex(c);
}

export function softShadowTexture() {
  const [c, g] = mk(256, 256);
  const rg = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  rg.addColorStop(0, 'rgba(70, 55, 40, 0.34)');
  rg.addColorStop(0.55, 'rgba(70, 55, 40, 0.14)');
  rg.addColorStop(1, 'rgba(70, 55, 40, 0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 256, 256);
  return toTex(c);
}
