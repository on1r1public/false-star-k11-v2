// shots.js — 截图分镜 staging：?shot=cover|surface|chart|archive。
// 每个场景都从同一个种子出发、用世界逻辑本身搭出确定状态，
// 再由 render.js 画一帧。封面（按名字排序第一张）是游戏的门面。
import { createWorld, advanceDays, collect, chartWorld, workAnomaly, RESOURCE_KEYS } from './world.js';

function fillLedger(state) {
  // 星图账本要一眼看清六种资源：按一次满配给日的采集量填入。
  state.stockpile['molten-core'] = 1240;
  state.stockpile['storm-silver'] = 380;
  state.stockpile['star-wreck-iron'] = 2860;
  state.stockpile['plasma-ice'] = 7400;
  state.stockpile['dream-dust'] = 96;
  state.stockpile['retro-sand'] = 30;
}

export function stageShot(name) {
  const state = createWorld();
  const k11 = state.worlds.find((w) => w.id === 'K-11');
  const view = { mode: 'space', camX: state.ship.x, camY: state.ship.y, zoom: 0.85, mapOpen: false };
  const t = 6.0; // 固定时刻：闪电、卫星、辉光每次都一样
  if (name === 'cover') {
    state.ship.x = k11.x + 330;
    state.ship.y = k11.y + 120;
    state.ship.angle = -0.6;
    view.mode = 'cover';
    return { state, view, t };
  }
  if (name === 'surface') {
    advanceDays(state, 11); // 第 12 天：童谣已响过，配给已开始
    chartWorld(state, k11);
    const w = state.worlds[3];
    collect(state, w, 'star-wreck-iron', 250);
    view.mode = 'surface';
    return { state, view, t: 7.3 }; // 7.3 % 2.4 = 0.1：正好劈下一道闪电
  }
  if (name === 'chart') {
    advanceDays(state, 29); // 第 30 天：星图 + 完整账本
    chartWorld(state, k11);
    for (const w of state.worlds.slice(1, 6)) chartWorld(state, w);
    fillLedger(state);
    const anomaly = state.anomalies.find((a) => a.kind === 'dream-core');
    if (anomaly) {
      state.courseTarget = { x: anomaly.x, y: anomaly.y };
      state.message = 'Q 已定位：梦核（未处理）';
    }
    state.ship.angle = -0.5; // 星图上船头朝向航线，别垂直杵着
    state.ship.thrusting = true;
    view.mapOpen = true;
    return { state, view, t };
  }
  if (name === 'archive') {
    advanceDays(state, 57); // 第 58 天：终章
    fillLedger(state);
    state.inventory.push('第12人的脚印');
    view.mode = 'archive';
    return { state, view, t };
  }
  return { state, view, t };
}
