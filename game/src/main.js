// main.js — 《伪星 K-11》的启动与主循环。
// 启动顺序只有一条路：建世界 → 接输入 → 每帧 tick + 渲染。
// URL 参数分岔：?shot=<场景> 摆截图分镜，?test=1 跑浏览器自测，
// ?seed=<n> 换星区种子（默认世界模块的 SEED）。
import {
  createWorld, tick, advanceTime, chartWorld, collect, discardOre,
  workAnomaly, enterArk, nearestWorld, nearestAnomaly, nearCamp,
  RESOURCE_KEYS, SEED,
} from './world.js';
import { render } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seedArg = Number(params.get('seed') || SEED);

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function announce(text) {
  statusEl.textContent = text;
}

function newGame() {
  return createWorld(seedArg);
}

function boot() {
  fitCanvas();
  window.addEventListener('resize', fitCanvas);
  const input = createInput();

  // 分镜模式：摆好场景只画一帧，标题与全局标记双报就绪。
  const shotName = params.get('shot');
  if (shotName) {
    const staged = stageShot(shotName);
    render(ctx, staged.state, staged.view, window.innerWidth, window.innerHeight, staged.t);
    document.title = `K-11 shot:${shotName} ready`;
    window.__shotReady = true;
    return;
  }

  // 自测模式：走真实启动路径跑断言，结果写进标题与 DOM。
  if (params.get('test') === '1') {
    const verdict = selfTest();
    document.title = verdict;
    const div = document.createElement('div');
    div.id = 'test-result';
    div.textContent = verdict;
    document.body.appendChild(div);
    window.__testResult = verdict;
    return;
  }

  let state = newGame();
  const view = { mode: 'cover', camX: state.ship.x, camY: state.ship.y, zoom: 0.85, mapOpen: false };
  let started = false;
  let chartProgress = 0;
  let msgTimer = 0;
  let lastTime = performance.now();

  const say = (text, holdSeconds) => {
    state.message = text;
    msgTimer = holdSeconds;
  };

  function restart() {
    state = newGame();
    view.mode = 'cover';
    started = false;
  }

  function handleInteractions(dt) {
    // E 按住勘测：1.5 秒读条，读满由 world 结算（耗半天）。
    const world = nearestWorld(state, 280);
    if (input.chart && world && !world.charted) {
      chartProgress += dt;
      state.message = `勘测 ${world.name}……${Math.min(99, Math.floor((chartProgress / 1.5) * 100))}%`;
      if (chartProgress >= 1.5) {
        chartWorld(state, world);
        say(`${world.name} 勘测完成。`, 3);
        chartProgress = 0;
      }
    } else {
      chartProgress = 0;
      if (input.wasPressed('KeyE') && world && world.charted) {
        say(`${world.name} 已勘测。按 F 采集。`, 2);
      }
    }

    // F 采集：把这颗星球上每种资源的当日配给一次领完。
    if (input.wasPressed('KeyF') && world) {
      const got = [];
      for (const key of RESOURCE_KEYS) {
        if (key === 'retro-sand') continue; // 逆时砂采不到，只能等午夜
        const r = collect(state, world, key, 100000);
        if (r.granted > 0) got.push(`${r.granted} ${key}`);
      }
      if (state.stoppage) say('全员停工：拒绝采集。', 3);
      else if (got.length === 0) say('今日配给已满，或此处已采空。', 3);
      else say(`采集：${got.join('、')}。`, 3);
    }

    // 异象与方舟共用 G：谁近先处理谁，方舟入口优先提示。
    const anomaly = nearestAnomaly(state, 200);
    if (anomaly) state.message = `${anomaly.name}：按 G 处理。`;
    if (input.wasPressed('KeyG') && anomaly) {
      workAnomaly(state, anomaly);
      say(`${anomaly.name} 已处理。`, 3);
    }
    if (state.ark.spawned && !state.ark.entered) {
      const gap = Math.hypot(state.ark.x - state.ship.x, state.ark.y - state.ship.y);
      if (gap < 160) {
        state.message = '方舟中枢入口：按 G 进入。';
        if (input.wasPressed('KeyG')) {
          enterArk(state);
          say('十一位前任船长的档案。最后一页，同一句话。', 4);
        }
      }
    }

    // M 星图、Q 定位未处理异象、J 把一半星骸铁丢进岩浆河。
    if (input.wasPressed('KeyM')) view.mapOpen = !view.mapOpen;
    if (input.wasPressed('KeyQ')) {
      const target = state.anomalies.find((a) => !a.worked);
      state.courseTarget = target ? { x: target.x, y: target.y } : null;
      say(target ? `已定位：${target.name}（未处理）。` : '全部异象已处理。', 3);
    }
    if (input.wasPressed('KeyJ')) {
      const gone = discardOre(state, 'star-wreck-iron', Math.floor(state.stockpile['star-wreck-iron'] / 2));
      say(gone > 0 ? `把 ${gone} kg 星骸铁丢进岩浆河。明天清点时再看。` : '货舱里没有星骸铁可丢。', 3);
    }
    if (nearCamp(state) && state.ship.hull < 100) {
      state.message = '候鸟巢：维修中……';
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const t = now / 1000;

    if (!started) {
      const kick = input.wasPressed('Enter') || input.wasPressed('Space')
        || input.up || input.down || input.left || input.right;
      if (kick) {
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

    // 结局后的画面与重开：逃出 → 档案页；沉没/漂流 → R 重开。
    if (state.ending === 'escape') view.mode = 'archive';
    else if (view.mode === 'archive' && input.wasPressed('KeyR')) restart();
    if ((state.ending === 'stranded' || state.ending === 'destroyed') && input.wasPressed('KeyR')) restart();

    if (!state.ending) {
      tick(state, dt, input);
      if (msgTimer > 0) {
        msgTimer -= dt;
        if (msgTimer <= 0) state.message = '';
      }
      handleInteractions(dt);
    }

    view.camX = state.ship.x;
    view.camY = state.ship.y;
    if (view.mode !== 'archive') view.mode = 'space';
    render(ctx, state, view, window.innerWidth, window.innerHeight, t);
    input.endFrame();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// 浏览器自测：与正式玩法共用同一条启动路径——建世界、
// 飞行、勘测、采集、推日，最后把关键计数拼成一行结论。
export function selfTest() {
  try {
    const s = newGame();
    if (s.day !== 1 || s.ship.fuel !== 100 || s.ship.hull !== 100) return 'TEST FAIL boot state';
    const k11 = s.worlds.find((w) => w.id === 'K-11');
    if (!k11 || k11.kind !== 'lava') return 'TEST FAIL k11';
    s.ship.x = k11.x + k11.r + 60;
    s.ship.y = k11.y;
    for (let i = 0; i < 30; i += 1) tick(s, 1 / 60, { up: true, down: false, left: false, right: false });
    chartWorld(s, k11);
    if (!k11.charted) return 'TEST FAIL chart';
    const ironWorld = s.worlds.find((w) => (w.deposits['star-wreck-iron'] ?? 0) > 0);
    const haul = collect(s, ironWorld, 'star-wreck-iron', 100000);
    if (haul.granted <= 0) return 'TEST FAIL collect';
    advanceTime(s, 22 * 3); // 再推 3 天
    if (s.day !== 4 && s.day !== 5) return `TEST FAIL day=${s.day}`;
    const cores = s.anomalies.filter((a) => a.kind === 'dream-core').length;
    return `TEST PASS stock=${s.stockpile['star-wreck-iron']} charted=${s.stats.charted} cores=${cores} day=${s.day} fuel=${Math.round(s.ship.fuel)}`;
  } catch (err) {
    return `TEST FAIL exception ${err.message}`;
  }
}

boot();
