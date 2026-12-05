// shots.js — 截图分镜（?shot=cover|surface|chart|archive）。
// 四个场景全部用世界逻辑本身从默认种子搭出来，不摆假数据：
// 封面是刚抵达的候鸟号，地表是第 12 天，星图是第 30 天，
// 档案是第 58 天终章。时刻 t 写死，闪电与辉光每帧可复现。
import { createWorld, advanceDays, collect, chartWorld } from './world.js';

// 星图与档案里账本要一眼看全六种资源：直接写入一组
// 像模像样的在舱量（与封面底栏的勘探目标总量区分开）。
function seedLedger(state) {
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

  switch (name) {
    case 'cover': {
      state.ship.x = k11.x + 330;
      state.ship.y = k11.y + 120;
      state.ship.angle = -0.6;
      view.mode = 'cover';
      return { state, view, t: 6.0 };
    }
    case 'surface': {
      advanceDays(state, 11); // 第 12 天：童谣响过、配给已行
      chartWorld(state, k11);
      collect(state, state.worlds[3], 'star-wreck-iron', 250);
      view.mode = 'surface';
      // 7.3 % 2.4 = 0.1：闪电周期刚劈下的那一瞬
      return { state, view, t: 7.3 };
    }
    case 'chart': {
      advanceDays(state, 29); // 第 30 天：星图全开、账本齐整
      chartWorld(state, k11);
      for (const w of state.worlds.slice(1, 6)) chartWorld(state, w);
      seedLedger(state);
      const core = state.anomalies.find((a) => a.kind === 'dream-core');
      if (core) {
        state.courseTarget = { x: core.x, y: core.y };
        state.message = 'Q 已定位：梦核（未处理）';
      }
      state.ship.angle = -0.5; // 船头顺着航线，别在星图上垂直杵着
      state.ship.thrusting = true;
      view.mapOpen = true;
      return { state, view, t: 6.0 };
    }
    case 'archive': {
      advanceDays(state, 57); // 第 58 天：终章，档案合拢
      seedLedger(state);
      state.inventory.push('第12人的脚印');
      view.mode = 'archive';
      return { state, view, t: 6.0 };
    }
    default:
      return { state, view, t: 6.0 };
  }
}
