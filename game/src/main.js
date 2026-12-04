// main.js — 《伪星 K-11》的启动与主循环。
// 真实启动路径：建世界 → 读输入 → tick 物理与时间 → 渲染。
// ?test=1 跑浏览器自测；?shot=cover|surface|chart|archive 摆分镜。
import { createWorld, tick, advanceTime, chartWorld, collect, discardOre, workAnomaly, enterArk, nearestWorld, nearestAnomaly, nearCamp, RESOURCE_KEYS, SEED } from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SEED_PARAM = Number(params.get('seed') || SEED);

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function announce(text) {
  statusEl.textContent = text;
}

function freshState() {
  return createWorld(SEED_PARAM);
}

function boot() {
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  const input = createInput();

  // 分镜模式：摆好场景，画一帧，标记就绪，停住不动。
  const shot = params.get('shot');
  if (shot) {
    const { state, view, t } = stageShot(shot);
    render(ctx, state, view, window.innerWidth, window.innerHeight, t);
    document.title = `K-11 shot:${shot} ready`;
    window.__shotReady = true;
    return;
  }

  // 自测模式：走真实启动路径，断言关键状态，写进标题与 DOM。
  if (params.get('test') === '1') {
    const result = selfTest();
    document.title = result;
    const div = document.createElement('div');
    div.id = 'test-result';
    div.textContent = result;
    document.body.appendChild(div);
    window.__testResult = result;
    return;
  }

  let state = freshState();
  const view = { mode: 'cover', camX: state.ship.x, camY: state.ship.y, zoom: 0.85, mapOpen: false };
  let started = false;
  let chartProgress = 0;
  let lastTime = performance.now();
  let msgTimer = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const t = now / 1000;

    if (!started) {
      if (input.wasPressed('Enter') || input.wasPressed('Space') || input.up || input.down || input.left || input.right) {
        started = true;
        view.mode = 'space';
        state.message = '勘测 K-11：飞近行星，按住 E。';
        announce('勘探开始。飞向 K-11，按住 E 勘测。');
      }
      render(ctx, state, view, window.innerWidth, window.innerHeight, t);
      input.endFrame();
      requestAnimationFrame(frame);
      return;
    }

    if (state.ending === 'escape') view.mode = 'archive';
    else if (view.mode === 'archive' && input.wasPressed('KeyR')) {
      state = freshState();
      view.mode = 'cover';
      started = false;
    }
    if ((state.ending === 'stranded' || state.ending === 'destroyed') && input.wasPressed('KeyR')) {
      state = freshState();
      view.mode = 'cover';
      started = false;
    }

    if (!state.ending) {
      tick(state, dt, input);
      if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) state.message = ''; }

      // E：按住勘测最近的世界（1.5 秒完成，耗半天）。
      const world = nearestWorld(state, 280);
      if (input.chart && world && !world.charted) {
        chartProgress += dt;
        state.message = `勘测 ${world.name}……${Math.min(99, Math.floor((chartProgress / 1.5) * 100))}%`;
        if (chartProgress >= 1.5) {
          chartWorld(state, world);
          state.message = `${world.name} 勘测完成。`;
          msgTimer = 3;
          chartProgress = 0;
        }
      } else {
        chartProgress = 0;
        if (input.wasPressed('KeyE') && world && world.charted) {
          state.message = `${world.name} 已勘测。按 F 采集。`;
          msgTimer = 2;
        }
      }

      // F：采集最近世界的全部矿点（受当日配给封顶）。
      if (input.wasPressed('KeyF') && world) {
        let got = [];
        for (const key of RESOURCE_KEYS) {
          if (key === 'retro-sand') continue;
          const r = collect(state, world, key, 100000);
          if (r.granted > 0) got.push(`${r.granted} ${key}`);
        }
        if (state.stoppage) {
          state.message = '全员停工：拒绝采集。';
        } else if (got.length === 0) {
          state.message = '今日配给已满，或此处已采空。';
        } else {
          state.message = `采集：${got.join('、')}。`;
        }
        msgTimer = 3;
      }

      // 异象：飞近后按 G 处理。
      const anomaly = nearestAnomaly(state, 200);
      if (anomaly) state.message = `${anomaly.name}：按 G 处理。`;
      if (input.wasPressed('KeyG') && anomaly) {
        workAnomaly(state, anomaly);
        state.message = `${anomaly.name} 已处理。`;
        msgTimer = 3;
      }

      // 方舟中枢：飞近后按 G 进入。
      if (state.ark.spawned && !state.ark.entered) {
        const d = Math.hypot(state.ark.x - state.ship.x, state.ark.y - state.ship.y);
        if (d < 160) {
          state.message = '方舟中枢入口：按 G 进入。';
          if (input.wasPressed('KeyG')) {
            enterArk(state);
            state.message = '十一位前任船长的档案。最后一页，同一句话。';
            msgTimer = 4;
          }
        }
      }

      // M：星图开关；Q：定位最近未处理异象；J：丢弃矿石进岩浆河（演示配给崩坏）。
      if (input.wasPressed('KeyM')) view.mapOpen = !view.mapOpen;
      if (input.wasPressed('KeyQ')) {
        const target = state.anomalies.find((a) => !a.worked);
        if (target) {
          state.courseTarget = { x: target.x, y: target.y };
          state.message = `已定位：${target.name}（未处理）。`;
        } else {
          state.courseTarget = null;
          state.message = '全部异象已处理。';
        }
        msgTimer = 3;
      }
      if (input.wasPressed('KeyJ')) {
        const key = 'star-wreck-iron';
        const gone = discardOre(state, key, Math.floor(state.stockpile[key] / 2));
        state.message = gone > 0 ? `把 ${gone} kg 星骸铁丢进岩浆河。明天清点时再看。` : '货舱里没有星骸铁可丢。';
        msgTimer = 3;
      }
      if (nearCamp(state) && state.ship.hull < 100) {
        state.message = '候鸟巢：维修中……';
      }
    }

    // 相机跟随飞船。
    view.camX = state.ship.x;
    view.camY = state.ship.y;
    if (view.mode !== 'archive') view.mode = 'space';
    render(ctx, state, view, window.innerWidth, window.innerHeight, t);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// 浏览器自测：真实启动路径（建世界 → tick → 勘测 → 采集 → 推天）。
export function selfTest() {
  try {
    const s = freshState();
    if (s.day !== 1 || s.ship.fuel !== 100 || s.ship.hull !== 100) return 'TEST FAIL boot state';
    const k11 = s.worlds.find((w) => w.id === 'K-11');
    if (!k11 || k11.kind !== 'lava') return 'TEST FAIL k11';
    // 飞向 K-11 并 tick 几帧。
    s.ship.x = k11.x + k11.r + 60;
    s.ship.y = k11.y;
    for (let i = 0; i < 30; i++) tick(s, 1 / 60, { up: true, down: false, left: false, right: false });
    chartWorld(s, k11);
    if (!k11.charted) return 'TEST FAIL chart';
    const iron = s.worlds.find((w) => (w.deposits['star-wreck-iron'] ?? 0) > 0);
    const r = collect(s, iron, 'star-wreck-iron', 100000);
    if (r.granted <= 0) return 'TEST FAIL collect';
    advanceTime(s, 22 * 3); // 推 3 天
    if (s.day !== 4 && s.day !== 5) return `TEST FAIL day=${s.day}`;
    const cores = s.anomalies.filter((a) => a.kind === 'dream-core').length;
    const charted = s.stats.charted;
    const stock = s.stockpile['star-wreck-iron'];
    return `TEST PASS stock=${stock} charted=${charted} cores=${cores} day=${s.day} fuel=${Math.round(s.ship.fuel)}`;
  } catch (err) {
    return `TEST FAIL exception ${err.message}`;
  }
}

boot();
