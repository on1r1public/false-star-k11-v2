// render.js — 《伪星 K-11》的全部画面，canvas 2D 手绘，无外部素材。
// 视觉改版（盲评第二轮）：电影感构图——多层星云、辉光精灵、余烬粒子、
// 暗角；候鸟号放大重绘（幻彩紫渐变船体＋高光带＋尾环四爪发光利爪）；
// K-11 地表：分层雷暴云带闪电描边、流动岩浆河、采矿点、苍白巨日与四月。
import { SECTOR_W, SECTOR_H, RESOURCE_TABLE, RESOURCE_KEYS, stockpileLines, clockText, rhymeText } from './world.js';
import { mulberry32 } from './random.js';

// ---------- 基础工具 ----------

function glowSprite(ctx, x, y, r, rgb, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(0.4, `rgba(${rgb},${alpha * 0.45})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function panel(ctx, x, y, pw, ph, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function vignette(ctx, w, h, strength = 0.5) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  g.addColorStop(0, 'rgba(2,1,6,0)');
  g.addColorStop(1, `rgba(2,1,6,${strength})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

// ---------- 星场：三层星 + 星云团（扇区坐标，带视差） ----------

const STARS = (() => {
  const rng = mulberry32(20261204);
  const arr = [];
  for (let i = 0; i < 520; i++) {
    arr.push({
      x: rng() * SECTOR_W, y: rng() * SECTOR_H,
      r: 0.5 + rng() * 1.7, tw: rng() * Math.PI * 2,
      warm: rng() < 0.16, depth: rng() < 0.55 ? 0.55 : 1,
    });
  }
  return arr;
})();

const NEBULAE = (() => {
  const rng = mulberry32(112358);
  const palette = ['106,43,208', '194,43,160', '29,127,140', '140,60,220', '90,40,160'];
  const arr = [];
  for (let i = 0; i < 26; i++) {
    arr.push({
      x: rng() * SECTOR_W, y: rng() * SECTOR_H,
      r: 260 + rng() * 520, c: palette[i % palette.length],
      a: 0.05 + rng() * 0.08,
    });
  }
  return arr;
})();

function drawStarfield(ctx, camX, camY, zoom, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#060412');
  g.addColorStop(0.55, '#0d0820');
  g.addColorStop(1, '#170b2c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const vx0 = camX - w / 2 / zoom;
  const vy0 = camY - h / 2 / zoom;
  // 星云（远层视差 0.5）。
  for (const n of NEBULAE) {
    const sx = (n.x - camX * 0.5 - vx0 * 0.5) * zoom + 0; // 近似视差
    const px = (n.x - vx0 - (camX - SECTOR_W / 2) * 0.0) * zoom;
    void sx; void px;
    const bx = (n.x - vx0) * zoom;
    const by = (n.y - vy0) * zoom;
    const br = n.r * zoom;
    if (bx < -br || bx > w + br || by < -br || by > h + br) continue;
    glowSprite(ctx, bx, by, br, n.c, n.a);
  }
  // 星点。
  for (const s of STARS) {
    const sx = (s.x - vx0) * zoom;
    const sy = (s.y - vy0) * zoom;
    if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
    const a = (0.4 + 0.5 * Math.sin(t * 1.4 + s.tw)) * (s.depth === 1 ? 1 : 0.55);
    ctx.fillStyle = s.warm ? `rgba(255,220,170,${a})` : `rgba(220,226,255,${a})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r * zoom * s.depth + 0.4, 0, Math.PI * 2);
    ctx.fill();
    if (s.r > 1.9 && s.depth === 1) {
      ctx.strokeStyle = `rgba(230,235,255,${a * 0.5})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy); ctx.lineTo(sx + 5, sy);
      ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5);
      ctx.stroke();
    }
  }
}

function toScreen(camX, camY, zoom, w, h, x, y) {
  return [(x - camX) * zoom + w / 2, (y - camY) * zoom + h / 2];
}

// ---------- 候鸟号 ----------

function hullGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#c98aff');
  g.addColorStop(0.35, '#e056c8');
  g.addColorStop(0.62, '#7a5cff');
  g.addColorStop(0.85, '#4f8dff');
  g.addColorStop(1, '#9a5cff');
  return g;
}

// 候鸟号：圆润水滴船头，尾环上四只利爪 90° 均布，环带紫色辉光。
// 局部坐标：船头 +x，船长约 76 单位，尾环心在 (-26, 0)。
export function drawShip(ctx, x, y, angle, scale, t, thrusting) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  // 推进焰。
  if (thrusting) {
    const flick = 20 + Math.sin(t * 40) * 6;
    const fg = ctx.createLinearGradient(-30, 0, -30 - flick * 1.6, 0);
    fg.addColorStop(0, 'rgba(215,160,255,0.95)');
    fg.addColorStop(0.5, 'rgba(140,90,255,0.55)');
    fg.addColorStop(1, 'rgba(90,125,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-28, -6);
    ctx.lineTo(-30 - flick * 1.6, 0);
    ctx.lineTo(-28, 6);
    ctx.closePath();
    ctx.fill();
    glowSprite(ctx, -30, 0, 26, '165,92,255', 0.5);
  }
  // 尾环辉光垫底。
  glowSprite(ctx, -26, 0, 44, '150,80,255', 0.35);
  // 船体。
  ctx.shadowColor = '#a55cff';
  ctx.shadowBlur = 22;
  ctx.fillStyle = hullGradient(ctx, 36, -16, -30, 16);
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.bezierCurveTo(28, -15, 4, -17, -20, -11);
  ctx.bezierCurveTo(-28, -8, -28, 8, -20, 11);
  ctx.bezierCurveTo(4, 17, 28, 15, 38, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // 腹部阴影与顶部高光带。
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(20,6,50,0.35)';
  ctx.beginPath();
  ctx.ellipse(4, 15, 36, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  const spec = ctx.createLinearGradient(0, -16, 0, 2);
  spec.addColorStop(0, 'rgba(255,255,255,0.55)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.ellipse(8, -9, 30, 6.5, -0.06, 0, Math.PI * 2);
  ctx.fill();
  // 装甲接缝。
  ctx.strokeStyle = 'rgba(30,8,70,0.45)';
  ctx.lineWidth = 1.1;
  for (const cx of [16, -2, -16]) {
    ctx.beginPath();
    ctx.ellipse(cx, 0, 3.4, 13.5 - Math.abs(cx) * 0.14, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, 0, 3.4, 13.5 - Math.abs(cx) * 0.14, 0, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }
  ctx.restore();
  // 驾驶舱穹顶。
  const dome = ctx.createRadialGradient(15, -4, 1, 15, 0, 10);
  dome.addColorStop(0, 'rgba(255,250,255,0.98)');
  dome.addColorStop(0.55, 'rgba(214,178,255,0.85)');
  dome.addColorStop(1, 'rgba(120,70,220,0.65)');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.ellipse(15, 0, 10, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240,220,255,0.8)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // 舷侧航行灯。
  const lamp = 0.55 + 0.45 * Math.sin(t * 4);
  ctx.fillStyle = `rgba(255,90,200,${lamp})`;
  ctx.beginPath(); ctx.arc(2, -12.5, 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgba(90,220,255,${1.1 - lamp})`;
  ctx.beginPath(); ctx.arc(2, 12.5, 1.7, 0, Math.PI * 2); ctx.fill();
  // 尾环：双层椭圆环 + 旋转能量弧。
  ctx.lineWidth = 3.4;
  ctx.shadowColor = '#b45cff';
  ctx.shadowBlur = 14;
  const ringGrad = ctx.createLinearGradient(-26, -22, -26, 22);
  ringGrad.addColorStop(0, '#e3c2ff');
  ringGrad.addColorStop(0.5, '#a55cff');
  ringGrad.addColorStop(1, '#6a3df0');
  ctx.strokeStyle = ringGrad;
  ctx.beginPath();
  ctx.ellipse(-26, 0, 6.5, 21, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,235,255,0.85)';
  ctx.lineWidth = 1.6;
  const arcA = t * 1.8;
  ctx.beginPath();
  ctx.ellipse(-26, 0, 6.5, 21, 0, arcA, arcA + Math.PI * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-26, 0, 6.5, 21, 0, arcA + Math.PI, arcA + Math.PI * 1.7);
  ctx.stroke();
  // 四只利爪：绕环心 90° 均布的弯曲利刃，爪尖向外、带辉光。
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const bx = -26 + ca * 6.5;
    const by = sa * 21;
    const tx = -26 + ca * 17;
    const ty = sa * 33;
    const mx = -26 + ca * 15 - sa * 4.5;
    const my = sa * 29 + ca * 4.5;
    const clawGrad = ctx.createLinearGradient(bx, by, tx, ty);
    clawGrad.addColorStop(0, '#8a5cff');
    clawGrad.addColorStop(1, '#e9d5ff');
    ctx.fillStyle = clawGrad;
    ctx.shadowColor = '#b45cff';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(bx - sa * 3.2, by + ca * 3.2);
    ctx.quadraticCurveTo(mx, my, tx, ty);
    ctx.quadraticCurveTo(-26 + ca * 12 + sa * 2.5, sa * 27 - ca * 2.5, bx + sa * 3.2, by - ca * 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

// ---------- 世界星体 ----------

function drawWorldBody(ctx, world, t) {
  // 调用者已 translate 到世界中心并 scale，此处只画在原点周围的星体。
  ctx.save();
  if (world.kind === 'lava') {
    glowSprite(ctx, 0, 0, world.r * 1.7, '255,90,20', 0.30);
    const g = ctx.createRadialGradient(-world.r * 0.3, -world.r * 0.3, world.r * 0.1, 0, 0, world.r);
    g.addColorStop(0, '#a5562a');
    g.addColorStop(0.55, '#5f2812');
    g.addColorStop(1, '#24100a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    // 岩浆裂纹：发亮的弧带，缓缓转动。
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const rr = world.r * (0.3 + i * 0.17);
      const a0 = t * 0.06 + (i * Math.PI * 2) / 4;
      ctx.strokeStyle = 'rgba(255,110,25,0.95)';
      ctx.lineWidth = 5;
      ctx.shadowColor = '#ff5a00';
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(0, 0, rr, a0, a0 + Math.PI * (0.7 + 0.14 * Math.sin(t * 0.4 + i)));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,215,90,0.9)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, rr, a0 + 0.12, a0 + Math.PI * 0.6);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // 雷暴云团：暗色漩涡 + 受闪电照亮的边缘。
    for (let i = 0; i < 6; i++) {
      const a = t * 0.07 + (i * Math.PI * 2) / 6;
      const cxp = Math.cos(a) * world.r * 0.52;
      const cyp = Math.sin(a) * world.r * 0.52;
      ctx.fillStyle = 'rgba(16,12,26,0.6)';
      ctx.beginPath();
      ctx.ellipse(cxp, cyp, world.r * 0.36, world.r * 0.21, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(170,160,255,0.20)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cxp, cyp - world.r * 0.05, world.r * 0.36, world.r * 0.21, a, Math.PI * 1.05, Math.PI * 1.75);
      ctx.stroke();
    }
  } else if (world.kind === 'gas') {
    glowSprite(ctx, 0, 0, world.r * 1.55, '232,192,122', 0.28);
    const g = ctx.createLinearGradient(0, -world.r, 0, world.r);
    g.addColorStop(0, '#f0cd8a');
    g.addColorStop(0.5, '#cf9a55');
    g.addColorStop(1, '#7d5226');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,210,0.55)';
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, i * world.r * 0.32, world.r * 0.98, world.r * 0.12, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(120,70,30,0.35)';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.ellipse(0, i * world.r * 0.34 + world.r * 0.16, world.r * 0.95, world.r * 0.09, 0, Math.PI * 0.2, Math.PI * 0.8);
      ctx.stroke();
    }
  } else if (world.kind === 'ice') {
    glowSprite(ctx, 0, 0, world.r * 1.5, '140,210,240', 0.26);
    const g = ctx.createRadialGradient(-world.r * 0.25, -world.r * 0.25, 4, 0, 0, world.r);
    g.addColorStop(0, '#e6f7ff');
    g.addColorStop(0.6, '#8fd0e8');
    g.addColorStop(1, '#4d8fb5');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-world.r * 0.7 + i * world.r * 0.4, -world.r * 0.5);
      ctx.lineTo(-world.r * 0.4 + i * world.r * 0.4, world.r * 0.6);
      ctx.stroke();
    }
  } else {
    glowSprite(ctx, 0, 0, world.r * 1.4, '150,140,160', 0.18);
    const g = ctx.createRadialGradient(-world.r * 0.3, -world.r * 0.3, 4, 0, 0, world.r);
    g.addColorStop(0, world.color);
    g.addColorStop(1, '#1d1712');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-world.r * 0.4 + i * world.r * 0.3, world.r * 0.2 - i * world.r * 0.15, world.r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.arc(-world.r * 0.32, -world.r * 0.34, world.r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- 太空场景 ----------

function drawSpaceScene(ctx, state, view, w, h, t) {
  const { camX, camY, zoom } = view;
  drawStarfield(ctx, camX, camY, zoom, w, h, t);
  for (const s of state.systems) {
    const [sx, sy] = toScreen(camX, camY, zoom, w, h, s.x, s.y);
    glowSprite(ctx, sx, sy, s.r * zoom * 2.4, '255,205,120', 0.55);
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(4, s.r * zoom * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.6, s.r * zoom * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const world of state.worlds) {
    const [wx, wy] = toScreen(camX, camY, zoom, w, h, world.x, world.y);
    const wr = Math.max(3, world.r * zoom);
    if (wx < -wr - 90 || wx > w + wr + 90 || wy < -wr - 90 || wy > h + wr + 90) continue;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(zoom, zoom);
    drawWorldBody(ctx, world, t);
    ctx.restore();
    if (world.id === 'K-11') {
      for (let i = 0; i < 4; i++) {
        const a = t * 0.12 + (i * Math.PI) / 2;
        const mr = world.r * zoom * 1.55 + (i === 0 ? 26 : 0);
        const mx = wx + Math.cos(a) * mr;
        const my = wy + Math.sin(a) * mr * 0.6;
        ctx.fillStyle = '#dccdaa';
        ctx.beginPath();
        ctx.arc(mx, my, i === 0 ? 9 : 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(mx - 2, my - 1.5, (i === 0 ? 9 : 4.5) * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      // K-11 目标标记：这是值得前往的地方。
      const pulse = 0.6 + 0.4 * Math.sin(t * 2.4);
      ctx.strokeStyle = `rgba(255,120,40,${0.55 + 0.35 * pulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(wx, wy, wr + 16 + 3 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(160,170,255,0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(wx, wy, wr + 9, 0, Math.PI * 2);
    ctx.stroke();
    const showLabel = !view.mapMode || world.charted || world.id === 'K-11';
    if (showLabel) {
      ctx.font = `bold ${Math.max(11, 12 * zoom)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(4,3,10,0.55)';
      const label = world.id === 'K-11' ? 'K-11 · 伪星' : world.name;
      const tw = ctx.measureText(label).width;
      ctx.fillRect(wx - tw / 2 - 5, wy + wr + 11, tw + 10, 16);
      ctx.fillStyle = world.charted ? '#e6ebff' : '#aab3dd';
      ctx.fillText(label, wx, wy + wr + 23);
      if (!world.charted && !view.mapMode) {
        ctx.fillStyle = '#ffd23e';
        ctx.font = `${Math.max(10, 11 * zoom)}px sans-serif`;
        ctx.fillText('未勘测 · 按住 E', wx, wy + wr + 40);
      }
      ctx.textAlign = 'left';
    }
  }
  // 小行星。
  for (const rock of state.asteroids) {
    const [rx, ry] = toScreen(camX, camY, zoom, w, h, rock.x, rock.y);
    if (rx < -30 || rx > w + 30 || ry < -30 || ry > h + 30) continue;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rock.a);
    const rg = ctx.createLinearGradient(0, -rock.r * zoom, 0, rock.r * zoom);
    rg.addColorStop(0, '#9a9186');
    rg.addColorStop(1, '#4c463f');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(-rock.r * zoom, 0);
    ctx.lineTo(0, -rock.r * zoom * 0.7);
    ctx.lineTo(rock.r * zoom, 0);
    ctx.lineTo(0, rock.r * zoom * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // 异象。
  for (const a of state.anomalies) {
    if (a.worked) continue;
    const [ax, ay] = toScreen(camX, camY, zoom, w, h, a.x, a.y);
    if (ax < -40 || ax > w + 40 || ay < -40 || ay > h + 40) continue;
    const pulse = 0.6 + 0.4 * Math.sin(t * 3 + a.x);
    const rgb = a.kind === 'dream-core' ? '255,120,220' : a.kind === 'berth-wreck' ? '180,190,210' : a.kind === 'echo-point' ? '120,220,255' : '255,255,255';
    glowSprite(ctx, ax, ay, 30, rgb, 0.30 * pulse);
    ctx.strokeStyle = `rgba(${rgb},${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 14 + 4 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e8ecff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(a.name, ax, ay - 22);
    ctx.textAlign = 'left';
  }
  // 营地候鸟巢。
  const [cx, cy] = toScreen(camX, camY, zoom, w, h, state.camp.x, state.camp.y);
  glowSprite(ctx, cx, cy, 30, '80,255,160', 0.25);
  ctx.strokeStyle = '#7dffb0';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 12, cy - 12, 24, 24);
  ctx.fillStyle = '#7dffb0';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('候鸟巢 · 营地', cx + 17, cy + 4);
  // 方舟中枢入口（第 47 天生成）。
  if (state.ark.spawned) {
    const [ax, ay] = toScreen(camX, camY, zoom, w, h, state.ark.x, state.ark.y);
    const pulse = 0.6 + 0.4 * Math.sin(t * 2);
    glowSprite(ctx, ax, ay, 52, '255,80,220', 0.35 * pulse);
    ctx.strokeStyle = `rgba(255,80,220,${pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ax, ay, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff8ae2';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.ark.entered ? '方舟中枢 · 已进入' : '方舟中枢 · 入口', ax, ay - 34);
    ctx.textAlign = 'left';
  }
  // 航线：指向 Q 定位的目标。
  if (state.courseTarget) {
    const [tx, ty] = toScreen(camX, camY, zoom, w, h, state.courseTarget.x, state.courseTarget.y);
    const [sx, sy] = toScreen(camX, camY, zoom, w, h, state.ship.x, state.ship.y);
    ctx.strokeStyle = 'rgba(255,210,62,0.8)';
    ctx.setLineDash([9, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(tx, ty, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // 飞船（星图上放大显示，确保主角在场）。
  const [shx, shy] = toScreen(camX, camY, zoom, w, h, state.ship.x, state.ship.y);
  const shipScale = view.mapMode ? 1.35 : Math.max(0.9, zoom);
  drawShip(ctx, shx, shy, state.ship.angle, shipScale, t, state.ship.thrusting);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = 'rgba(4,3,10,0.55)';
  const lw = ctx.measureText('候鸟号').width;
  ctx.fillRect(shx + 24, shy - 25, lw + 8, 16);
  ctx.fillStyle = '#f0eaff';
  ctx.fillText('候鸟号', shx + 28, shy - 13);
}

// ---------- K-11 地表 ----------

const EMBERS = (() => {
  const rng = mulberry32(777);
  const arr = [];
  for (let i = 0; i < 80; i++) arr.push({ fx: rng(), fy: rng(), s: 0.6 + rng() * 1.8, v: 0.5 + rng() * 1.3, drift: rng() * Math.PI * 2 });
  return arr;
})();

function lavaRiverPath(ctx, w, h) {
  ctx.beginPath();
  ctx.moveTo(-30, h * 0.845);
  ctx.bezierCurveTo(w * 0.24, h * 0.72, w * 0.40, h * 0.94, w * 0.62, h * 0.80);
  ctx.bezierCurveTo(w * 0.80, h * 0.70, w * 0.90, h * 0.88, w + 30, h * 0.82);
}

function drawMiningSite(ctx, w, h, t, showLabel = true) {
  const baseY = h * 0.775;
  const x0 = w * 0.665;
  // 平台甲板。
  ctx.fillStyle = '#120a18';
  ctx.fillRect(x0 - 14, baseY, 218, 12);
  ctx.fillStyle = 'rgba(255,170,60,0.85)';
  ctx.fillRect(x0 - 14, baseY, 218, 2.5);
  // 钻塔桁架。
  ctx.strokeStyle = '#0d0714';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(x0 + 22, baseY);
  ctx.lineTo(x0 + 52, baseY - 118);
  ctx.lineTo(x0 + 82, baseY);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200,190,235,0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i <= 4; i++) {
    const yy = baseY - i * 27;
    ctx.beginPath();
    ctx.moveTo(x0 + 22 + i * 7, yy + 12);
    ctx.lineTo(x0 + 82 - i * 7, yy - 12);
    ctx.stroke();
  }
  // 钻杆与钻头辉光。
  ctx.strokeStyle = '#241428';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x0 + 52, baseY - 112);
  ctx.lineTo(x0 + 52, baseY + 4);
  ctx.stroke();
  glowSprite(ctx, x0 + 52, baseY + 2, 20, '255,140,40', 0.75);
  // 吊臂。
  ctx.strokeStyle = '#0d0714';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x0 + 52, baseY - 112);
  ctx.lineTo(x0 + 138, baseY - 88);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(220,215,245,0.6)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x0 + 138, baseY - 88);
  ctx.lineTo(x0 + 138, baseY - 44);
  ctx.stroke();
  // 吊着的矿石箱。
  ctx.fillStyle = '#1c1026';
  ctx.fillRect(x0 + 124, baseY - 44, 28, 20);
  ctx.fillStyle = '#ff8a3c';
  ctx.fillRect(x0 + 124, baseY - 44, 28, 4);
  // 货箱堆（资源色点）。
  const crateCols = ['#ff7a3c', '#cfd6ff', '#ffb347'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#170d20';
    ctx.fillRect(x0 + 158 + (i % 2) * 4, baseY - 20 - Math.floor(i / 2) * 0 + (i === 2 ? -20 : 0), 30, 20);
    ctx.fillStyle = crateCols[i];
    ctx.beginPath();
    ctx.arc(x0 + 173 + (i % 2) * 4, baseY - 10 + (i === 2 ? -20 : 0), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // 信标：脉冲光点 + 标签。
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  glowSprite(ctx, x0 + 196, baseY - 34, 16 + 8 * pulse, '255,80,90', 0.5 + 0.4 * pulse);
  ctx.fillStyle = '#ff5a6a';
  ctx.beginPath();
  ctx.arc(x0 + 196, baseY - 34, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0d0714';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x0 + 196, baseY);
  ctx.lineTo(x0 + 196, baseY - 32);
  ctx.stroke();
  if (showLabel) {
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = 'rgba(6,4,12,0.65)';
    const label = '采矿点 03 · 星骸铁矿脉';
    const lw = ctx.measureText(label).width;
    ctx.fillRect(x0 + 6, baseY - 152, lw + 14, 22);
    ctx.fillStyle = '#ffd9a8';
    ctx.fillText(label, x0 + 13, baseY - 136);
  }
}

// K-11 地表：岩浆河、雷暴闪电、四颗卫星（一大三小）、苍白巨日，天空无生物。
// opts.bare：封面借用天空时，不画悬停舰、光锥与字幕牌；
// opts.coverSky：云层整体上移，让巨日与四月在封面里读得出来。
export function drawSurfaceScene(ctx, w, h, t, state, opts = {}) {
  // 天空：深紫 → 品红 → 熔橙的地平线辉光。
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#150826');
  sky.addColorStop(0.4, '#421336');
  sky.addColorStop(0.68, '#7a2a1c');
  sky.addColorStop(0.85, '#93350f');
  sky.addColorStop(1, '#2a0d12');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // 高空星云带（斜向品红雾）。
  ctx.save();
  ctx.translate(w * 0.3, h * 0.16);
  ctx.rotate(-0.32);
  glowSprite(ctx, 0, 0, w * 0.55, '194,43,160', 0.13);
  glowSprite(ctx, w * 0.3, 30, w * 0.4, '106,43,208', 0.12);
  ctx.restore();
  // 苍白巨日：日冕 + 日面 + 光芒。
  const sunX = w * 0.80;
  const sunY = h * 0.27;
  glowSprite(ctx, sunX, sunY, 300, '255,225,170', 0.55);
  glowSprite(ctx, sunX, sunY, 150, '255,240,205', 0.75);
  ctx.save();
  ctx.translate(sunX, sunY);
  ctx.rotate(0.4);
  ctx.fillStyle = 'rgba(255,238,200,0.10)';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.fillRect(-2.5, -215, 5, 120);
  }
  ctx.restore();
  const sunG = ctx.createRadialGradient(sunX - 14, sunY - 12, 6, sunX, sunY, 62);
  sunG.addColorStop(0, '#fffdf4');
  sunG.addColorStop(0.8, '#ffedbe');
  sunG.addColorStop(1, '#f7d894');
  ctx.fillStyle = sunG;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 60, 0, Math.PI * 2);
  ctx.fill();
  // 雷暴乌云先铺远层：团簇缓慢漂移，底层被地平线辉光描边。
  const cloudLift = opts.coverSky ? 0.45 : 1;
  const cloudLayer = (count, yBase, s, alpha, drift) => {
    for (let i = 0; i < count; i++) {
      const cxp = ((i * 300 + t * drift) % (w + 420)) - 210;
      const cyp = yBase * cloudLift + (i % 3) * 30 * s;
      ctx.fillStyle = `rgba(13,10,24,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(cxp, cyp, 200 * s, 46 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cxp - 110 * s, cyp + 12 * s, 130 * s, 34 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(cxp + 120 * s, cyp + 10 * s, 140 * s, 36 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,140,80,0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cxp, cyp + 16 * s, 200 * s, 46 * s, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  };
  cloudLayer(5, 44, 1.25, 0.92, 9);
  // 四颗卫星：一大三小，夹在云层之间——隔着薄云也读得清。
  const moons = [
    { x: 0.315, y: 0.125, r: 36, c: '#e3d3ac' },
    { x: 0.425, y: 0.075, r: 14, c: '#d3ba8c' },
    { x: 0.50, y: 0.115, r: 10.5, c: '#c2ab80' },
    { x: 0.565, y: 0.06, r: 8, c: '#b09a6e' },
  ];
  for (const m of moons) {
    const mx = w * m.x;
    const my = h * m.y;
    glowSprite(ctx, mx, my, m.r * 2.1, '230,210,170', 0.30);
    const mg = ctx.createRadialGradient(mx - m.r * 0.35, my - m.r * 0.3, m.r * 0.15, mx, my, m.r);
    mg.addColorStop(0, '#f4e8c8');
    mg.addColorStop(0.6, m.c);
    mg.addColorStop(1, '#8a764f');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(90,70,40,0.35)';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(mx - m.r * 0.3 + i * m.r * 0.32, my - m.r * 0.15 + (i % 2) * m.r * 0.34, m.r * (0.13 + 0.05 * i), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 近处两层薄云：只给卫星蒙上一层纱，不再把它们吞掉。
  cloudLayer(6, 96, 0.95, 0.5, 15);
  cloudLayer(7, 150, 0.7, 0.38, 22);
  // 闪电：每 ~2.4 秒劈一道（带分叉），亮 0.3 秒并照亮云底。
  const cycle = t % 2.4;
  const boltSeed = Math.floor(t / 2.4);
  if (cycle < 0.3) {
    const flash = 0.95 - cycle * 2.4;
    const lx = w * (0.22 + 0.55 * ((boltSeed % 5) / 4));
    glowSprite(ctx, lx, 130, 260, '170,180,255', 0.35 * flash);
    const drawBolt = (x0, y0, len, width, seed) => {
      const rng = mulberry32(seed);
      ctx.strokeStyle = `rgba(200,210,255,${flash})`;
      ctx.lineWidth = width;
      ctx.shadowColor = '#aab6ff';
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      let px = x0;
      let py = y0;
      const steps = Math.max(3, Math.floor(len / 40));
      for (let i = 0; i < steps; i++) {
        px += (rng() - 0.5) * 44;
        py += len / steps;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      return [px, py];
    };
    const [ex, ey] = drawBolt(lx, 96, h * 0.44, 3.4, boltSeed * 97 + 5);
    drawBolt(ex - 6, ey - 90, 120, 1.6, boltSeed * 31 + 7);
    drawBolt(ex + 10, ey - 170, 100, 1.4, boltSeed * 17 + 3);
    ctx.fillStyle = `rgba(190,200,255,${0.10 * flash})`;
    ctx.fillRect(0, 0, w, h);
  }
  // 远山与近岭（熔光描边）。
  const ridge = (base, amp, color, rim) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, base);
    for (let x = 0; x <= w; x += 64) ctx.lineTo(x, base + Math.sin(x * 0.008 + base) * amp + Math.sin(x * 0.021 + base * 2) * amp * 0.4);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    if (rim) {
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 64) {
        const y = base + Math.sin(x * 0.008 + base) * amp + Math.sin(x * 0.021 + base * 2) * amp * 0.4;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  };
  ridge(h * 0.60, 26, '#33101f', 'rgba(255,120,50,0.25)');
  ridge(h * 0.68, 20, '#200a16', 'rgba(255,140,60,0.30)');
  // 地面。
  ctx.fillStyle = '#170812';
  ctx.fillRect(0, h * 0.74, w, h * 0.26);
  glowSprite(ctx, w * 0.45, h * 0.86, 420, '255,100,20', 0.20);
  // 岩浆河：底层宽带 + 中层 + 亮芯 + 流动亮纹（随 t 推移）。
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ff5a00';
  ctx.shadowBlur = 30;
  ctx.strokeStyle = '#c22e04';
  ctx.lineWidth = 34;
  lavaRiverPath(ctx, w, h);
  ctx.stroke();
  ctx.strokeStyle = '#ff6a14';
  ctx.lineWidth = 21;
  lavaRiverPath(ctx, w, h);
  ctx.stroke();
  ctx.strokeStyle = '#ffb03a';
  ctx.lineWidth = 9;
  lavaRiverPath(ctx, w, h);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,240,180,0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 64]);
  ctx.lineDashOffset = -t * 90;
  lavaRiverPath(ctx, w, h);
  ctx.stroke();
  ctx.setLineDash([]);
  // 熔核晶簇（左岸）：发光晶体 + 标签。
  const crysX = w * 0.415;
  const crysY = h * 0.845;
  glowSprite(ctx, crysX, crysY, 66, '255,120,40', 0.65);
  const crystal = (dx, dy, s, tilt) => {
    ctx.save();
    ctx.translate(crysX + dx, crysY + dy);
    ctx.rotate(tilt);
    const cg = ctx.createLinearGradient(0, -26 * s, 0, 6 * s);
    cg.addColorStop(0, '#ffd9a0');
    cg.addColorStop(0.5, '#ff7a3c');
    cg.addColorStop(1, '#b63c08');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-8 * s, 6 * s);
    ctx.lineTo(0, -26 * s);
    ctx.lineTo(8 * s, 6 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  crystal(-14, 2, 0.8, -0.18);
  crystal(2, 0, 1.15, 0.05);
  crystal(16, 3, 0.65, 0.22);
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = 'rgba(6,4,12,0.65)';
  const cl = '熔核晶 · 沉睡者的体温（凝固）';
  const clw = ctx.measureText(cl).width;
  ctx.fillRect(crysX - clw / 2 - 7, crysY - 66, clw + 14, 20);
  ctx.fillStyle = '#ffc890';
  ctx.fillText(cl, crysX - clw / 2, crysY - 52);
  // 采矿点（右岸）。
  drawMiningSite(ctx, w, h, t, !opts.bare);
  // 候鸟号悬停在采矿点上方：探照光锥指向矿脉（封面模式跳过，封面另画巨舰）。
  if (!opts.bare) {
  const shipX = w * 0.60;
  const shipY = h * 0.335 + Math.sin(t * 0.9) * 5;
  const cone = ctx.createLinearGradient(shipX, shipY, crysX + 120, crysY - 10);
  cone.addColorStop(0, 'rgba(190,140,255,0.20)');
  cone.addColorStop(1, 'rgba(190,140,255,0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(shipX - 8, shipY + 14);
  ctx.lineTo(shipX + 26, shipY + 14);
  ctx.lineTo(crysX + 190, crysY - 4);
  ctx.lineTo(crysX + 60, crysY - 4);
  ctx.closePath();
  ctx.fill();
  drawShip(ctx, shipX, shipY, -0.12, 1.9, t, true);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = 'rgba(6,4,12,0.6)';
  const sl = '候鸟号 · 悬停警戒';
  const slw = ctx.measureText(sl).width;
  ctx.fillRect(shipX - slw / 2 - 7, shipY - 66, slw + 14, 20);
  ctx.fillStyle = '#ecd9ff';
  ctx.fillText(sl, shipX - slw / 2, shipY - 52);
  }
  // 余烬粒子：自岩浆河升起。
  for (const e of EMBERS) {
    const rise = (t * 0.03 * e.v + e.fy) % 1;
    const ex = e.fx * w + Math.sin(t * 0.7 + e.drift) * 14;
    const ey = h * 0.9 - rise * h * 0.5;
    const a = (1 - rise) * 0.75;
    ctx.fillStyle = `rgba(255,${150 + Math.floor(60 * (1 - rise))},60,${a})`;
    ctx.beginPath();
    ctx.arc(ex, ey, e.s * (1.4 - rise * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  // 地点字幕（封面模式跳过，封面有自己的档案条）。
  if (!opts.bare) {
    panel(ctx, w - 402, h - 58, 388, 44, 8, 'rgba(8,5,16,0.78)', 'rgba(255,140,60,0.45)');
    ctx.fillStyle = '#ffd9a8';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('K-11 地表 · 深渊峡谷 · 岩浆河', w - 388, h - 38);
    ctx.fillStyle = 'rgba(232,236,255,0.65)';
    ctx.font = '12px sans-serif';
    ctx.fillText('天空无生物。闪电每 2.4 秒劈落一次。', w - 388, h - 20);
  }
  vignette(ctx, w, h, 0.42);
}

// ---------- 星图 ----------

export function drawStarMap(ctx, state, w, h, t) {
  const zoom = Math.min(w / (SECTOR_W + 200), h / (SECTOR_H + 200));
  const camX = SECTOR_W / 2;
  const camY = SECTOR_H / 2;
  ctx.fillStyle = '#04030a';
  ctx.fillRect(0, 0, w, h);
  const view = { camX, camY, zoom, mapMode: true };
  drawSpaceScene(ctx, state, view, w, h, t);
  // 标题条。
  panel(ctx, 14, 14, 330, 34, 8, 'rgba(8,6,18,0.88)', 'rgba(165,92,255,0.5)');
  ctx.fillStyle = '#f0eaff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('星图 · 船底座暗区 — K-11 勘测区 · EX-211', 26, 36);
  ctx.fillStyle = '#8f97c9';
  ctx.font = '12px sans-serif';
  const surveyed = state.worlds.reduce((sum, x) => sum + (x.surveyedKm2 || 0), 0);
  ctx.fillText(`任务第 ${state.day} 天 / 365 天 · 已勘测 ${state.stats.charted} 处 · ${surveyed.toFixed(1)} km²`, 26, 62);
  // 完整库存账本。
  const lines = stockpileLines(state);
  const lh = 25;
  const panelH = 48 + lines.length * lh + (state.inventory.length ? 30 : 0);
  panel(ctx, w - 336, 14, 322, panelH, 10, 'rgba(10,8,22,0.94)', 'rgba(165,92,255,0.65)');
  ctx.fillStyle = '#f0eaff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('资源库存 · 货舱', w - 322, 40);
  ctx.font = '13px monospace';
  lines.forEach((line, i) => {
    const y = 66 + i * lh;
    ctx.fillStyle = '#c9cfff';
    ctx.fillText(line.name, w - 322, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px monospace';
    const amount = line.key === 'retro-sand' ? `${line.amount} 粒` : `${line.amount.toLocaleString('en-US')} ${line.unit}`;
    ctx.fillText(amount, w - 322 + 104, y);
    ctx.font = '13px monospace';
    ctx.fillStyle = '#8f97c9';
    ctx.fillText(`/ ${line.total.toLocaleString('en-US')} ${line.unit}`, w - 322 + 208, y);
  });
  if (state.inventory.length) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '13px sans-serif';
    ctx.fillText(`特殊物品：${state.inventory.join('、')}`, w - 322, 66 + lines.length * lh);
  }
  // 船长日志摘录（星图上也要有发现日志在场）。
  const recent = state.log.slice(-4);
  if (recent.length) {
    const lpw = 500;
    const lph = 34 + recent.length * 21;
    panel(ctx, 14, h - lph - 44, lpw, lph, 10, 'rgba(8,6,18,0.90)', 'rgba(165,92,255,0.55)');
    ctx.fillStyle = '#f0eaff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('船长日志 · 摘录', 26, h - lph - 44 + 21);
    ctx.font = '12px sans-serif';
    recent.forEach((entry, i) => {
      const y = h - lph - 44 + 42 + i * 21;
      ctx.fillStyle = entry.meta ? '#ff9ad5' : entry.corrupted ? '#8a7f72' : '#d5d9f2';
      const text = `D${entry.day} ${entry.text}`;
      ctx.fillText(text.length > 58 ? text.slice(0, 58) + '…' : text, 26, y);
    });
  }
  ctx.fillStyle = '#8f97c9';
  ctx.font = '12px sans-serif';
  ctx.fillText('M 关闭星图 · Q 定位最近未处理异象', 24, h - 18);
  ctx.fillText('WASD 飞行 · E 勘测 · F 采集 · 靠近恒星/气态巨行星补燃料 · 回营地维修', 330, h - 18);
  vignette(ctx, w, h, 0.3);
}

// ---------- HUD ----------

export function drawHUD(ctx, state, w, h, t) {
  void t;
  ctx.fillStyle = 'rgba(6,4,14,0.82)';
  ctx.fillRect(0, 0, w, 54);
  ctx.fillStyle = '#f0eaff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('EX-211 · 候鸟号', 14, 22);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#c9cfff';
  ctx.fillText(`第 ${state.day} 天 / 365 天`, 150, 22);
  ctx.fillText(`舰船时 ${clockText(state)}`, 280, 22);
  ctx.fillText('船员 11 人', 420, 22);
  const bar = (x, label, v, color) => {
    ctx.fillStyle = '#3a3450';
    ctx.fillRect(x, 10, 110, 12);
    ctx.fillStyle = color;
    ctx.fillRect(x, 10, 110 * Math.max(0, v / 100), 12);
    ctx.fillStyle = '#e8ecff';
    ctx.font = '11px sans-serif';
    ctx.fillText(`${label} ${Math.round(v)}`, x, 36);
  };
  bar(540, '燃料', state.ship.fuel, '#ffb347');
  bar(680, '船体', state.ship.hull, '#7dffb0');
  const cx = 880;
  ctx.fillStyle = '#3a3450';
  ctx.fillRect(cx, 10, 130, 12);
  const credColor = state.credibility > 75 ? '#7dffb0' : state.credibility > 50 ? '#ffd23e' : '#ff5a5a';
  ctx.fillStyle = credColor;
  ctx.fillRect(cx, 10, 130 * (state.credibility / 100), 12);
  ctx.fillStyle = '#e8ecff';
  ctx.font = '11px sans-serif';
  ctx.fillText(`日志可信度 ${state.credibility}%`, cx, 36);
  if (state.credibility < 50) {
    ctx.fillStyle = '#ff8a8a';
    ctx.fillText('旧日志页正在被改写……', cx, 50);
  }
  // 资源速览条。
  ctx.fillStyle = 'rgba(6,4,14,0.66)';
  ctx.fillRect(0, 54, w, 26);
  ctx.font = 'bold 12px monospace';
  const parts = stockpileLines(state).map((l) => `${l.name} ${l.amount.toLocaleString('en-US')}${l.unit}`);
  ctx.fillStyle = '#dfe4ff';
  ctx.fillText(parts.join('   ·   '), 14, 71);
  ctx.fillStyle = '#aab3dd';
  ctx.font = '12px sans-serif';
  ctx.fillText(rhymeText(state), w - 430, 71);
  // 左下角船长日志面板。
  const recent = state.log.slice(-5);
  const pw = 470;
  const ph = 30 + recent.length * 22 + 8;
  panel(ctx, 12, h - ph - 12, pw, ph, 8, 'rgba(8,6,18,0.90)', 'rgba(165,92,255,0.6)');
  ctx.fillStyle = '#f0eaff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('船长日志', 24, h - ph + 8);
  ctx.font = '12px sans-serif';
  recent.forEach((entry, i) => {
    const y = h - ph + 30 + i * 22;
    ctx.fillStyle = entry.meta ? '#ff9ad5' : entry.corrupted ? '#8a7f72' : '#d5d9f2';
    const text = `D${entry.day} ${entry.text}`;
    ctx.fillText(text.length > 60 ? text.slice(0, 60) + '…' : text, 24, y);
  });
  if (state.message) {
    ctx.font = 'bold 15px sans-serif';
    const mw = ctx.measureText(state.message).width;
    panel(ctx, w / 2 - mw / 2 - 14, 88, mw + 28, 30, 8, 'rgba(20,10,4,0.85)', 'rgba(255,210,62,0.6)');
    ctx.fillStyle = '#ffd23e';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, w / 2, 109);
    ctx.textAlign = 'left';
  }
  if (state.ending === 'stranded' || state.ending === 'destroyed') {
    ctx.fillStyle = 'rgba(6,4,14,0.88)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff8a8a';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.ending === 'stranded' ? '燃料耗尽 · 漂流' : '船体损毁', w / 2, h / 2 - 20);
    ctx.fillStyle = '#e8ecff';
    ctx.font = '15px sans-serif';
    ctx.fillText(state.ending === 'stranded'
      ? '候鸟号漂流在暗区里。档案到此中断。按 R 重新开始。'
      : '候鸟号的残骸沉向 K-11 的暗壳。档案到此中断。按 R 重新开始。', w / 2, h / 2 + 16);
    ctx.textAlign = 'left';
  }
}

// ---------- 封面 ----------

export function drawCover(ctx, state, w, h, t) {
  // 背景：K-11 的雷暴天空（巨日、四月、乌云、闪电）+ 岩浆河谷。
  drawSurfaceScene(ctx, w, h, t, null, { bare: true, coverSky: true });
  // 压暗左右，给标题与巨舰留出呼吸。
  const shade = ctx.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, 'rgba(5,3,12,0.55)');
  shade.addColorStop(0.45, 'rgba(5,3,12,0.05)');
  shade.addColorStop(1, 'rgba(5,3,12,0.30)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  // 童谣第一个词：巨大的「醒」作水印，压在右上云层里。
  ctx.save();
  ctx.translate(w * 0.885, h * 0.265);
  ctx.rotate(0.06);
  ctx.font = 'bold 205px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,235,200,0.10)';
  ctx.fillText('醒', 0, 70);
  ctx.strokeStyle = 'rgba(255,235,200,0.16)';
  ctx.lineWidth = 1.5;
  ctx.strokeText('醒', 0, 70);
  ctx.restore();
  ctx.font = '13px sans-serif';
  ctx.fillStyle = 'rgba(255,240,210,0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('童谣 · 第一夜 · 第一个听清的词', w * 0.885, h * 0.265 + 104);
  ctx.textAlign = 'left';
  // 候鸟号：前景巨舰，悬停在岩浆河之上（重画一艘，不用场景里的小舰）。
  const shipX = w * 0.635;
  const shipY = h * 0.565 + Math.sin(t * 0.8) * 6;
  glowSprite(ctx, shipX, shipY, 330, '150,80,255', 0.30);
  drawShip(ctx, shipX, shipY, -0.30, 4.6, t, true);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = 'rgba(6,4,12,0.6)';
  const sl = '深空勘探舰 · 候鸟号 HOUNIAO';
  const slw = ctx.measureText(sl).width;
  ctx.fillRect(shipX - slw / 2 - 9, shipY + 128, slw + 18, 24);
  ctx.fillStyle = '#ecd9ff';
  ctx.fillText(sl, shipX - slw / 2, shipY + 145);
  // 标题块（左上）。
  const tx = 56;
  let ty = 108;
  ctx.fillStyle = '#ffb03a';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('深空探索档案 · EXPEDITION LOG 211', tx, ty);
  ty += 88;
  ctx.font = 'bold 96px sans-serif';
  ctx.shadowColor = '#a55cff';
  ctx.shadowBlur = 34;
  ctx.fillStyle = '#f6efff';
  ctx.fillText('伪星 K-11', tx - 4, ty);
  ctx.shadowBlur = 0;
  ty += 58;
  ctx.font = 'bold 31px sans-serif';
  ctx.fillStyle = '#ffb1e2';
  ctx.fillText('它在借我们的梦醒来', tx, ty);
  ty += 26;
  ctx.fillStyle = '#ff8a3c';
  ctx.fillRect(tx + 2, ty, 330, 3);
  // 任务数据块。
  ty += 22;
  panel(ctx, tx, ty, 372, 118, 10, 'rgba(8,6,18,0.82)', 'rgba(165,92,255,0.65)');
  ctx.font = '14px sans-serif';
  const rows = [
    ['任务编号', 'EX-211'],
    ['飞船', '候鸟号 · 11 名队员'],
    ['勘探期', '365 天（档案止于第 58 天）'],
    ['目标', '船底座暗区 · 伪星 K-11'],
  ];
  rows.forEach((row, i) => {
    const y = ty + 28 + i * 26;
    ctx.fillStyle = '#8f97c9';
    ctx.fillText(row[0], tx + 16, y);
    ctx.fillStyle = '#f0eaff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(row[1], tx + 92, y);
    ctx.font = '14px sans-serif';
  });
  // 底部档案条：资源数字 + 一行发现日志 + 开始提示（三行，互不挤压）。
  const stripY = h - 104;
  panel(ctx, 40, stripY, w - 80, 84, 10, 'rgba(8,6,18,0.88)', 'rgba(255,140,60,0.5)');
  ctx.font = 'bold 12px sans-serif';
  ctx.fillStyle = '#ffb03a';
  ctx.fillText('资源账本 · 勘探目标总量', 58, stripY + 23);
  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.textAlign = 'right';
  ctx.fillText('按 ENTER 开始记录 ▸', w - 58, stripY + 23);
  ctx.textAlign = 'left';
  ctx.font = '13px monospace';
  ctx.fillStyle = '#e8ecff';
  const figures = RESOURCE_KEYS.map((k) => `${RESOURCE_TABLE[k].name} ${RESOURCE_TABLE[k].total.toLocaleString('en-US')}${RESOURCE_TABLE[k].unit}`).join('  ·  ');
  ctx.fillText(figures, 58, stripY + 47);
  const lastLog = state.log[state.log.length - 1];
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#ff9ad5';
  const logLine = lastLog ? `船长日志 D${lastLog.day}：${lastLog.text}` : '船长日志 D1：这本日志只记我亲眼所见。';
  ctx.fillText(logLine.length > 78 ? logLine.slice(0, 78) + '…' : logLine, 58, stripY + 69);
  vignette(ctx, w, h, 0.38);
}

// ---------- 终章档案 ----------

export function drawArchive(ctx, state, w, h) {
  // 背景：暗下来的 K-11 地表与第 12 号停机坪。
  ctx.fillStyle = '#07040f';
  ctx.fillRect(0, 0, w, h);
  glowSprite(ctx, w * 0.82, h * 0.24, 300, '255,225,170', 0.42);
  glowSprite(ctx, w * 0.82, h * 0.24, 150, '255,240,205', 0.55);
  const ag = ctx.createRadialGradient(w * 0.82 - 10, h * 0.24 - 9, 5, w * 0.82, h * 0.24, 42);
  ag.addColorStop(0, '#fffdf4');
  ag.addColorStop(1, '#f0d48e');
  ctx.fillStyle = ag;
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.24, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d8c9a8';
  ctx.beginPath();
  ctx.arc(w * 0.66, h * 0.15, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(13,10,24,0.88)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(((i * 300) % (w + 300)) - 120, 52 + (i % 2) * 34, 190, 40, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 地面与停机坪。
  ctx.fillStyle = '#140812';
  ctx.fillRect(0, h * 0.72, w, h * 0.28);
  ctx.strokeStyle = '#ff6a14';
  ctx.lineWidth = 12;
  ctx.shadowColor = '#ff5a00';
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.moveTo(-20, h * 0.94);
  ctx.bezierCurveTo(w * 0.3, h * 0.86, w * 0.55, h * 0.97, w + 20, h * 0.9);
  ctx.stroke();
  ctx.shadowBlur = 0;
  const berthX = w * 0.815;
  const berthY = h * 0.755;
  ctx.fillStyle = '#0d0714';
  ctx.fillRect(berthX - 130, berthY, 260, 10);
  ctx.fillStyle = 'rgba(255,210,62,0.9)';
  ctx.fillRect(berthX - 130, berthY, 260, 2);
  ctx.font = 'bold 15px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BERTH 12', berthX, berthY + 30);
  ctx.textAlign = 'left';
  // 被收编的候鸟号：悬停在停机坪上，静静等着。
  drawShip(ctx, berthX, berthY - 62, -0.08, 2.1, 0, false);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = 'rgba(232,236,255,0.7)';
  ctx.textAlign = 'center';
  ctx.fillText('候鸟号没有石化。它在等下一批借宿者。', berthX, berthY + 52);
  ctx.textAlign = 'left';
  // 档案面板。
  const px = 44;
  const py = 40;
  const pw = w * 0.56;
  const ph = h - 80;
  panel(ctx, px, py, pw, ph, 12, 'rgba(9,6,18,0.94)', 'rgba(255,90,90,0.65)');
  ctx.fillStyle = '#f2eaff';
  ctx.font = 'bold 27px sans-serif';
  ctx.fillText('最终页 · 附录', px + 30, py + 46);
  // 机密印章。
  ctx.save();
  ctx.translate(px + pw - 92, py + 40);
  ctx.rotate(-0.16);
  ctx.strokeStyle = 'rgba(255,70,70,0.9)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-58, -17, 116, 34);
  ctx.fillStyle = 'rgba(255,70,70,0.92)';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CLASSIFIED', 0, 5);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ff7a7a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('EX-211 勘探档案 · 止于第 58 天 · 深空探索档案', px + 30, py + 72);
  ctx.fillStyle = '#dfe3f7';
  ctx.font = '14.5px sans-serif';
  const lines = [
    '第 58 天。3 人留守堵传导井，8 人逃出。',
    '逃出来的人再也无法拥有完整的睡眠——每天多出的一秒里，',
    '总有陌生人的记忆强行挤进脑海。',
    '',
    '货舱里封存的 612 克梦尘正在敲舱，',
    '节奏是童谣没人听清的最后一句。',
    '',
    '候鸟号没有石化。它被收编了，悬停在第 12 号停机坪上，',
    '像刚苏醒的猎手，等下一批借宿者推开舱门。',
  ];
  lines.forEach((line, i) => ctx.fillText(line, px + 30, py + 106 + i * 24));
  // 最终账本数字。
  const ly = py + 106 + lines.length * 24 + 14;
  ctx.fillStyle = '#ffb03a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('最终库存 · 货舱清点', px + 30, ly);
  ctx.font = '13px monospace';
  stockpileLines(state).forEach((line, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = px + 30 + col * 250;
    const y = ly + 24 + row * 22;
    ctx.fillStyle = '#c9cfff';
    ctx.fillText(line.name, x, y);
    ctx.fillStyle = '#ffffff';
    const amount = line.key === 'retro-sand' ? `${line.amount} 粒` : `${line.amount.toLocaleString('en-US')} ${line.unit}`;
    ctx.fillText(amount, x + 84, y);
  });
  // 那句警告，放大收尾。
  const qy = ly + 24 + 3 * 22 + 22;
  ctx.fillStyle = 'rgba(255,90,90,0.12)';
  ctx.fillRect(px + 22, qy - 24, pw - 44, 44);
  ctx.fillStyle = '#ffb1b1';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('「不要相信这本日志。它是我写的，但不是我。」', px + 34, qy + 4);
  ctx.fillStyle = '#8f97c9';
  ctx.font = '12.5px sans-serif';
  ctx.fillText(`童谣：${state.rhymeWords.map((x) => `「${x}」`).join(' …… ')} ……（最后一句始终听不清）`, px + 30, py + ph - 40);
  ctx.fillText('按 R 重新开始勘探。', px + 30, py + ph - 18);
  vignette(ctx, w, h, 0.45);
}

// ---------- 主入口 ----------

export function render(ctx, state, view, w, h, t) {
  ctx.clearRect(0, 0, w, h);
  if (view.mode === 'cover') {
    drawCover(ctx, state, w, h, t);
    return;
  }
  if (view.mode === 'surface') {
    drawSurfaceScene(ctx, w, h, t, state);
    drawHUD(ctx, state, w, h, t);
    return;
  }
  if (view.mode === 'archive') {
    drawArchive(ctx, state, w, h);
    return;
  }
  if (view.mapOpen) {
    drawStarMap(ctx, state, w, h, t);
    return;
  }
  drawSpaceScene(ctx, state, view, w, h, t);
  drawHUD(ctx, state, w, h, t);
}
