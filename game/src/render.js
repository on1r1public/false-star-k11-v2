// render.js — 《伪星 K-11》的全部画面，canvas 2D 手绘，无外部素材。
// 飞船：幻彩紫水滴船体＋尾环四爪 90° 均布；K-11 地表：岩浆河、
// 雷暴闪电、四颗卫星（一大三小）、苍白巨日、天空无生物。
import { SECTOR_W, SECTOR_H, RESOURCE_TABLE, RESOURCE_KEYS, stockpileLines, clockText, rhymeText } from './world.js';
import { mulberry32 } from './random.js';

const STARS = (() => {
  const rng = mulberry32(20261204);
  const arr = [];
  for (let i = 0; i < 340; i++) {
    arr.push({ x: rng() * SECTOR_W, y: rng() * SECTOR_H, r: 0.5 + rng() * 1.6, tw: rng() * Math.PI * 2, warm: rng() < 0.18 });
  }
  return arr;
})();

function hullGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, '#b678ff'); // 紫
  g.addColorStop(0.45, '#e056c8'); // 品红
  g.addColorStop(0.8, '#5a7dff'); // 蓝
  g.addColorStop(1, '#8a5cff');
  return g;
}

// 候鸟号：圆润水滴船头，尾环上四只利爪 90° 均布，环带紫色辉光。
export function drawShip(ctx, x, y, angle, scale, t, thrusting) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (thrusting) {
    const flick = 14 + Math.sin(t * 40) * 5;
    const fg = ctx.createLinearGradient(-20, 0, -20 - flick, 0);
    fg.addColorStop(0, 'rgba(190,120,255,0.95)');
    fg.addColorStop(1, 'rgba(90,125,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-18, -5);
    ctx.lineTo(-20 - flick, 0);
    ctx.lineTo(-18, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.shadowColor = '#a55cff';
  ctx.shadowBlur = 18;
  // 水滴船体：圆润船头，收窄船尾。
  ctx.fillStyle = hullGradient(ctx, 28, 0, -22, 0);
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.bezierCurveTo(20, -13, 2, -14, -16, -10);
  ctx.bezierCurveTo(-22, -7, -22, 7, -16, 10);
  ctx.bezierCurveTo(2, 14, 20, 13, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // 驾驶舱：淡紫舷窗。
  ctx.fillStyle = 'rgba(230,210,255,0.9)';
  ctx.beginPath();
  ctx.ellipse(12, 0, 8, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // 尾环：竖立的椭圆环，紫色辉光。
  ctx.strokeStyle = '#c07dff';
  ctx.lineWidth = 3;
  ctx.shadowColor = '#b45cff';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.ellipse(-20, 0, 5, 17, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // 四只利爪：绕环心 90° 均布，爪尖向外。
  ctx.fillStyle = '#d9b8ff';
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const cx = -20 + Math.cos(a) * 5;
    const cy = Math.sin(a) * 17;
    const tx = -20 + Math.cos(a) * 15;
    const ty = Math.sin(a) * 27;
    ctx.beginPath();
    ctx.moveTo(cx - 2.5, cy);
    ctx.lineTo(tx, ty);
    ctx.lineTo(cx + 2.5, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawWorldBody(ctx, world, t) {
  // 注意：调用者已 translate 到世界中心并 scale，此处只画在原点周围的星体。
  ctx.save();
  if (world.kind === 'lava') {
    const g = ctx.createRadialGradient(-world.r * 0.3, -world.r * 0.3, world.r * 0.1, 0, 0, world.r);
    g.addColorStop(0, '#8a4520');
    g.addColorStop(0.6, '#542412');
    g.addColorStop(1, '#2a120a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    // 岩浆河：暗壳下翻涌的橙红裂纹。
    ctx.strokeStyle = 'rgba(255,120,30,1)';
    ctx.lineWidth = 4;
    ctx.shadowColor = '#ff5a00';
    ctx.shadowBlur = 14;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const a0 = t * 0.05 + (i * Math.PI * 2) / 3;
      ctx.arc(0, 0, world.r * (0.35 + i * 0.2), a0, a0 + Math.PI * 0.9);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // 雷暴云：暗色漩涡。
    ctx.fillStyle = 'rgba(20,16,28,0.55)';
    for (let i = 0; i < 5; i++) {
      const a = t * 0.08 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * world.r * 0.55, Math.sin(a) * world.r * 0.55, world.r * 0.34, world.r * 0.2, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (world.kind === 'gas') {
    const g = ctx.createLinearGradient(0, -world.r, 0, world.r);
    g.addColorStop(0, '#e8c07a');
    g.addColorStop(0.5, '#c98f4e');
    g.addColorStop(1, '#8a5a2a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,235,200,0.5)';
    ctx.lineWidth = 4;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(0, i * world.r * 0.32, world.r * 0.98, world.r * 0.12, 0, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
  } else if (world.kind === 'ice') {
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, world.r);
    g.addColorStop(0, '#cfeef7');
    g.addColorStop(1, '#5fa8c4');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-world.r * 0.7 + i * world.r * 0.4, -world.r * 0.5);
      ctx.lineTo(-world.r * 0.4 + i * world.r * 0.4, world.r * 0.6);
      ctx.stroke();
    }
  } else {
    const g = ctx.createRadialGradient(-world.r * 0.3, -world.r * 0.3, 4, 0, 0, world.r);
    g.addColorStop(0, world.color);
    g.addColorStop(1, '#241d18');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, world.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-world.r * 0.4 + i * world.r * 0.3, world.r * 0.2 - i * world.r * 0.15, world.r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawStarfield(ctx, camX, camY, zoom, w, h, t) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#070510');
  g.addColorStop(0.6, '#0d0a1e');
  g.addColorStop(1, '#120a24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  const vx0 = camX - w / 2 / zoom;
  const vy0 = camY - h / 2 / zoom;
  for (const s of STARS) {
    const sx = (s.x - vx0) * zoom;
    const sy = (s.y - vy0) * zoom;
    if (sx < -4 || sx > w + 4 || sy < -4 || sy > h + 4) continue;
    const a = 0.45 + 0.45 * Math.sin(t * 1.4 + s.tw);
    ctx.fillStyle = s.warm ? `rgba(255,220,170,${a})` : `rgba(220,225,255,${a})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
}

function toScreen(camX, camY, zoom, w, h, x, y) {
  return [(x - camX) * zoom + w / 2, (y - camY) * zoom + h / 2];
}

// K-11 地表：岩浆河、雷暴闪电、四颗卫星（一大三小）、苍白巨日，天空无生物。
export function drawSurfaceScene(ctx, w, h, t, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1a0f2e');
  sky.addColorStop(0.45, '#3d1a33');
  sky.addColorStop(0.75, '#6e2a1e');
  sky.addColorStop(1, '#2a0f14');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // 苍白巨日。
  const sunX = w * 0.78;
  const sunY = h * 0.2;
  const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 150);
  sg.addColorStop(0, 'rgba(255,246,220,0.95)');
  sg.addColorStop(0.35, 'rgba(255,230,180,0.45)');
  sg.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 150, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6dc';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
  ctx.fill();
  // 四颗卫星：一大三小。
  const moons = [
    { x: 0.16, y: 0.16, r: 34, c: '#d8c9a8' },
    { x: 0.34, y: 0.1, r: 13, c: '#c9b48a' },
    { x: 0.5, y: 0.14, r: 10, c: '#b8a67e' },
    { x: 0.62, y: 0.07, r: 8, c: '#a8946e' },
  ];
  for (const m of moons) {
    ctx.fillStyle = m.c;
    ctx.beginPath();
    ctx.arc(w * m.x, h * m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.arc(w * m.x - m.r * 0.3, h * m.y - m.r * 0.2, m.r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // 雷暴乌云。
  ctx.fillStyle = 'rgba(12,10,22,0.85)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 260 + t * 12) % (w + 320)) - 160;
    const cy = 60 + (i % 3) * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 190, 42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // 闪电：每 ~2.4 秒劈一道，亮 0.25 秒。
  const cycle = t % 2.4;
  if (cycle < 0.25) {
    const lx = w * (0.25 + 0.5 * ((Math.floor(t / 2.4) % 5) / 4));
    ctx.strokeStyle = `rgba(190,200,255,${0.95 - cycle * 2})`;
    ctx.lineWidth = 3;
    ctx.shadowColor = '#aab6ff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(lx, 90);
    let px = lx;
    let py = 90;
    const rng = mulberry32(Math.floor(t / 2.4) * 97 + 5);
    while (py < h * 0.52) {
      px += (rng() - 0.5) * 46;
      py += 34 + rng() * 26;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  // 峡谷与地面。
  ctx.fillStyle = '#241019';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  for (let x = 0; x <= w; x += 80) ctx.lineTo(x, h * 0.62 + Math.sin(x * 0.01 + 2) * 26);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();
  // 岩浆河：蜿蜒的橙红光带。
  ctx.strokeStyle = '#ff6a14';
  ctx.lineWidth = 26;
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ff5a00';
  ctx.shadowBlur = 26;
  ctx.beginPath();
  ctx.moveTo(-20, h * 0.82);
  ctx.bezierCurveTo(w * 0.25, h * 0.7, w * 0.4, h * 0.92, w * 0.62, h * 0.78);
  ctx.bezierCurveTo(w * 0.8, h * 0.68, w * 0.9, h * 0.86, w + 20, h * 0.8);
  ctx.stroke();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(-20, h * 0.82);
  ctx.bezierCurveTo(w * 0.25, h * 0.7, w * 0.4, h * 0.92, w * 0.62, h * 0.78);
  ctx.bezierCurveTo(w * 0.8, h * 0.68, w * 0.9, h * 0.86, w + 20, h * 0.8);
  ctx.stroke();
  ctx.shadowBlur = 0;
  // 玄武岩缝隙里的熔核晶（第 19 天那块）。
  ctx.fillStyle = '#ff7a3c';
  ctx.shadowColor = '#ff5a00';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(w * 0.42, h * 0.86);
  ctx.lineTo(w * 0.45, h * 0.8);
  ctx.lineTo(w * 0.48, h * 0.86);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.fillText('K-11 地表 · 深渊峡谷 · 岩浆河', w - 380, h - 16);
  if (state) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('天空无生物。闪电每 2.4 秒劈落一次。', w - 380, h - 36);
  }
}

function drawSpaceScene(ctx, state, view, w, h, t) {
  const { camX, camY, zoom } = view;
  drawStarfield(ctx, camX, camY, zoom, w, h, t);
  // 恒星与星系光晕。
  for (const s of state.systems) {
    const [sx, sy] = toScreen(camX, camY, zoom, w, h, s.x, s.y);
    const g = ctx.createRadialGradient(sx, sy, 2, sx, sy, s.r * zoom * 1.6);
    g.addColorStop(0, 'rgba(255,240,200,0.9)');
    g.addColorStop(0.25, 'rgba(255,200,120,0.35)');
    g.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r * zoom * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(4, s.r * zoom * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }
  // 世界。
  for (const world of state.worlds) {
    const [wx, wy] = toScreen(camX, camY, zoom, w, h, world.x, world.y);
    const wr = Math.max(3, world.r * zoom);
    if (wx < -wr - 80 || wx > w + wr + 80 || wy < -wr - 80 || wy > h + wr + 80) continue;
    ctx.save();
    ctx.translate(wx, wy);
    ctx.scale(zoom, zoom);
    drawWorldBody(ctx, world, t);
    ctx.restore();
    if (world.id === 'K-11') {
      // 四颗卫星绕 K-11。
      for (let i = 0; i < 4; i++) {
        const a = t * 0.12 + (i * Math.PI) / 2;
        const mr = world.r * zoom * 1.5 + (i === 0 ? 26 : 0);
        const mx = wx + Math.cos(a) * mr;
        const my = wy + Math.sin(a) * mr * 0.6;
        ctx.fillStyle = '#d8c9a8';
        ctx.beginPath();
        ctx.arc(mx, my, i === 0 ? 9 : 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 轨道环 + 名称。
    ctx.strokeStyle = 'rgba(160,170,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(wx, wy, wr + 10, 0, Math.PI * 2);
    ctx.stroke();
    // 星图模式下只标已勘测世界与 K-11，避免几十个名字挤在一起。
    const showLabel = !view.mapMode || world.charted || world.id === 'K-11';
    if (showLabel) {
      ctx.fillStyle = world.charted ? '#cfd6ff' : '#8f97c9';
      ctx.font = `${Math.max(11, 12 * zoom)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(world.id === 'K-11' ? 'K-11 · 伪星' : world.name, wx, wy + wr + 22);
      if (!world.charted && !view.mapMode) {
        ctx.fillStyle = '#ffd23e';
        ctx.fillText('未勘测 · 按住 E', wx, wy + wr + 38);
      }
      ctx.textAlign = 'left';
    }
  }
  // 小行星。
  ctx.fillStyle = '#7a7268';
  for (const rock of state.asteroids) {
    const [rx, ry] = toScreen(camX, camY, zoom, w, h, rock.x, rock.y);
    if (rx < -30 || rx > w + 30 || ry < -30 || ry > h + 30) continue;
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(rock.a);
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
    ctx.strokeStyle = a.kind === 'dream-core' ? `rgba(255,120,220,${pulse})` : a.kind === 'berth-wreck' ? `rgba(180,190,210,${pulse})` : a.kind === 'echo-point' ? `rgba(120,220,255,${pulse})` : `rgba(255,255,255,${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ax, ay, 14 + 4 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e8ecff';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(a.name, ax, ay - 20);
    ctx.textAlign = 'left';
  }
  // 营地候鸟巢。
  const [cx, cy] = toScreen(camX, camY, zoom, w, h, state.camp.x, state.camp.y);
  ctx.strokeStyle = '#7dffb0';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 12, cy - 12, 24, 24);
  ctx.fillStyle = '#7dffb0';
  ctx.font = '11px sans-serif';
  ctx.fillText('候鸟巢 · 营地', cx + 16, cy + 4);
  // 方舟中枢入口（第 47 天生成）。
  if (state.ark.spawned) {
    const [ax, ay] = toScreen(camX, camY, zoom, w, h, state.ark.x, state.ark.y);
    const pulse = 0.6 + 0.4 * Math.sin(t * 2);
    ctx.strokeStyle = `rgba(255,80,220,${pulse})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ax, ay, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ff8ae2';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.ark.entered ? '方舟中枢 · 已进入' : '方舟中枢 · 入口', ax, ay - 32);
    ctx.textAlign = 'left';
  }
  // 航线：指向 Q 定位的目标。
  if (state.courseTarget) {
    const [tx, ty] = toScreen(camX, camY, zoom, w, h, state.courseTarget.x, state.courseTarget.y);
    const [sx, sy] = toScreen(camX, camY, zoom, w, h, state.ship.x, state.ship.y);
    ctx.strokeStyle = 'rgba(255,210,62,0.75)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // 飞船。
  const [shx, shy] = toScreen(camX, camY, zoom, w, h, state.ship.x, state.ship.y);
  drawShip(ctx, shx, shy, state.ship.angle, Math.max(0.8, zoom), t, state.ship.thrusting);
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('候鸟号', shx + 22, shy - 14);
}

// 星图（M）：整片星区、飞船、航线、完整库存账本。
export function drawStarMap(ctx, state, w, h, t) {
  const zoom = Math.min(w / (SECTOR_W + 200), h / (SECTOR_H + 200));
  const camX = SECTOR_W / 2;
  const camY = SECTOR_H / 2;
  ctx.fillStyle = 'rgba(4,3,10,0.92)';
  ctx.fillRect(0, 0, w, h);
  const view = { camX, camY, zoom, mapMode: true };
  drawSpaceScene(ctx, state, view, w, h, t);
  ctx.fillStyle = 'rgba(8,6,18,0.85)';
  ctx.fillRect(14, 14, 300, 30);
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('星图 · 船底座暗区 · EX-211', 24, 34);
  // 完整库存账本。
  const lines = stockpileLines(state);
  const lh = 24;
  const panelH = 44 + lines.length * lh + (state.inventory.length ? 30 : 0);
  ctx.fillStyle = 'rgba(10,8,22,0.92)';
  ctx.strokeStyle = 'rgba(165,92,255,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(w - 330, 14, 316, panelH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('库存账本 · 候鸟号货舱', w - 316, 38);
  ctx.font = '13px monospace';
  lines.forEach((line, i) => {
    const y = 62 + i * lh;
    ctx.fillStyle = '#c9cfff';
    ctx.fillText(line.name, w - 316, y);
    ctx.fillStyle = '#ffffff';
    const amount = line.key === 'retro-sand' ? `${line.amount} 粒` : `${line.amount.toLocaleString('en-US')} ${line.unit}`;
    ctx.fillText(amount, w - 316 + 110, y);
    ctx.fillStyle = '#8f97c9';
    ctx.fillText(`/ ${line.total.toLocaleString('en-US')} ${line.unit}`, w - 316 + 210, y);
  });
  if (state.inventory.length) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '13px sans-serif';
    ctx.fillText(`特殊物品：${state.inventory.join('、')}`, w - 316, 62 + lines.length * lh);
  }
  ctx.fillStyle = '#8f97c9';
  ctx.font = '12px sans-serif';
  ctx.fillText('M 关闭星图 · Q 定位最近未处理异象', 24, h - 18);
  ctx.fillText('WASD 飞行 · E 勘测 · F 采集 · 靠近恒星/气态巨行星补燃料 · 回营地维修', 24, h - 38);
}

// HUD：顶部状态条、资源条、日志可信度仪表、左下角船长日志。
export function drawHUD(ctx, state, w, h, t) {
  ctx.fillStyle = 'rgba(6,4,14,0.78)';
  ctx.fillRect(0, 0, w, 54);
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(`EX-211 · 候鸟号`, 14, 22);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#c9cfff';
  ctx.fillText(`第 ${state.day} 天 / 365 天`, 150, 22);
  ctx.fillText(`舰船时 ${clockText(state)}`, 280, 22);
  ctx.fillText(`船员 11 人`, 420, 22);
  // 燃料 / 船体条。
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
  // 日志可信度仪表。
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
  ctx.fillStyle = 'rgba(6,4,14,0.6)';
  ctx.fillRect(0, 54, w, 26);
  ctx.font = '12px monospace';
  const parts = stockpileLines(state).map((l) => `${l.name} ${l.amount.toLocaleString('en-US')}${l.unit}`);
  ctx.fillStyle = '#c9cfff';
  ctx.fillText(parts.join('   ·   '), 14, 71);
  ctx.fillStyle = '#8f97c9';
  ctx.fillText(rhymeText(state), w - 430, 71);
  // 左下角船长日志面板。
  const recent = state.log.slice(-5);
  const pw = 460;
  const ph = 30 + recent.length * 22 + 8;
  ctx.fillStyle = 'rgba(8,6,18,0.88)';
  ctx.strokeStyle = 'rgba(165,92,255,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(12, h - ph - 12, pw, ph, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8ecff';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('船长日志', 24, h - ph + 6);
  ctx.font = '12px sans-serif';
  recent.forEach((entry, i) => {
    const y = h - ph + 28 + i * 22;
    ctx.fillStyle = entry.meta ? '#ff9ad5' : entry.corrupted ? '#8a7f72' : '#d5d9f2';
    const text = `D${entry.day} ${entry.text}`;
    ctx.fillText(text.length > 62 ? text.slice(0, 62) + '…' : text, 24, y);
  });
  // 提示与消息。
  if (state.message) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.message, w / 2, 108);
    ctx.textAlign = 'left';
  }
  if (state.ending === 'stranded') {
    ctx.fillStyle = 'rgba(6,4,14,0.85)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff8a8a';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('燃料耗尽 · 漂流', w / 2, h / 2 - 20);
    ctx.fillStyle = '#e8ecff';
    ctx.font = '15px sans-serif';
    ctx.fillText('候鸟号漂流在暗区里。档案到此中断。按 R 重新开始。', w / 2, h / 2 + 16);
    ctx.textAlign = 'left';
  } else if (state.ending === 'destroyed') {
    ctx.fillStyle = 'rgba(6,4,14,0.85)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ff8a8a';
    ctx.font = 'bold 28px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('船体损毁', w / 2, h / 2 - 20);
    ctx.fillStyle = '#e8ecff';
    ctx.font = '15px sans-serif';
    ctx.fillText('候鸟号的残骸沉向 K-11 的暗壳。档案到此中断。按 R 重新开始。', w / 2, h / 2 + 16);
    ctx.textAlign = 'left';
  }
}

// 封面：标题压在 K-11 之上，四爪环船在前景。
export function drawCover(ctx, state, w, h, t) {
  const camX = state.worlds[0].x + 150;
  const camY = state.worlds[0].y + 40;
  drawSpaceScene(ctx, state, { camX, camY, zoom: 0.7 }, w, h, t);
  ctx.fillStyle = 'rgba(5,3,12,0.32)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2eaff';
  ctx.font = 'bold 54px sans-serif';
  ctx.shadowColor = '#a55cff';
  ctx.shadowBlur = 24;
  ctx.fillText('伪星 K-11', w / 2, h * 0.3);
  ctx.shadowBlur = 0;
  ctx.font = '24px sans-serif';
  ctx.fillStyle = '#d9b8ff';
  ctx.fillText('它在借我们的梦醒来', w / 2, h * 0.3 + 44);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#c9cfff';
  ctx.fillText('勘探任务 EX-211 · 候鸟号 · 11 名队员 · 365 天勘探期', w / 2, h * 0.3 + 78);
  ctx.fillText('WASD 飞行 · E 勘测 · F 采集 · M 星图 · Q 定位异象', w / 2, h - 40);
  ctx.fillText('按任意键开始', w / 2, h - 64);
  ctx.textAlign = 'left';
}

// 终章档案：最终页附录（第 58 天）。
export function drawArchive(ctx, state, w, h) {
  ctx.fillStyle = '#0b0716';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(165,92,255,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(90, 40, w - 180, h - 80, 10);
  ctx.stroke();
  ctx.fillStyle = '#f2eaff';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('最终页 · 附录（机密）', w / 2, 92);
  ctx.fillStyle = '#ff5a5a';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('EX-211 勘探档案 · 止于第 58 天', w / 2, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#d5d9f2';
  ctx.font = '15px sans-serif';
  const lines = [
    '第 58 天。3 人留守堵传导井，8 人逃出。',
    '逃出来的人再也无法拥有完整的睡眠——每天多出的一秒里，',
    '总有陌生人的记忆强行挤进脑海。',
    '',
    '货舱里封存的 612 克梦尘正在敲舱，节奏是童谣没人听清的最后一句。',
    '',
    '候鸟号没有石化。它被收编了，悬停在第 12 号停机坪上，',
    '像刚苏醒的猎手，等下一批借宿者推开舱门。',
    '',
    '「不要相信这本日志。它是我写的，但不是我。」',
  ];
  lines.forEach((line, i) => ctx.fillText(line, 150, 160 + i * 26));
  ctx.fillStyle = '#8f97c9';
  ctx.font = '13px sans-serif';
  ctx.fillText(`童谣：${state.rhymeWords.map((x) => `「${x}」`).join(' …… ')} ……（最后一句始终听不清）`, 150, h - 110);
  ctx.fillText('按 R 重新开始勘探。', 150, h - 84);
}

// 主入口：按 view.mode 分发。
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
