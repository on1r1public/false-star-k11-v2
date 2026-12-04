// tests/story-test.mjs — 故事系统测试：Node 直接驱动 game/src/world.js，
// 不经过浏览器。覆盖资源精确总量、配给、丢弃补齐、腐败、每一天
// beats、停工、方舟、结局与 stranded。用法：node tests/story-test.mjs
import {
  createWorld, advanceDay, advanceDays, advanceTime, chartWorld, collect,
  discardOre, workAnomaly, enterArk, tick, depositTotals, stockpileLines,
  rationCap, clockText, recomputeCredibility, RESOURCE_TABLE, RESOURCE_KEYS,
} from '../game/src/world.js';

let pass = 0;
let total = 0;
const failures = [];
function check(name, cond, extra = '') {
  total += 1;
  if (cond) { pass += 1; }
  else failures.push(`${name}${extra ? ` (${extra})` : ''}`);
}
function logHas(state, needle) {
  return state.log.some((e) => e.text.includes(needle));
}

// ---- 1. 资源精确总量与覆盖 ----
{
  const s = createWorld();
  const sums = depositTotals(s);
  for (const k of ['molten-core', 'storm-silver', 'star-wreck-iron', 'plasma-ice', 'dream-dust']) {
    check(`资源总量 ${RESOURCE_TABLE[k].name}`, sums[k] === RESOURCE_TABLE[k].total, `得 ${sums[k]}，应 ${RESOURCE_TABLE[k].total}`);
  }
  check('逆时砂永不开采（矿点为 0）', sums['retro-sand'] === 0, `得 ${sums['retro-sand']}`);
  check('星区 8 个星系', s.systems.length === 8, `得 ${s.systems.length}`);
  check('星区约 28 个世界', s.worlds.length >= 24 && s.worlds.length <= 32, `得 ${s.worlds.length}`);
  const k11 = s.worlds.find((w) => w.id === 'K-11');
  check('K-11 是熔岩行星', k11 && k11.kind === 'lava');
  check('K-11 四颗卫星', k11 && k11.moons === 4);
  check('K-11 有雷暴', k11 && k11.storm === true);
  const kinds = {};
  for (const a of s.anomalies) kinds[a.kind] = (kinds[a.kind] || 0) + 1;
  check('异象 12 个：梦核 4', kinds['dream-core'] === 4, `得 ${kinds['dream-core']}`);
  check('异象：停机坪残骸 3', kinds['berth-wreck'] === 3);
  check('异象：回声点 3', kinds['echo-point'] === 3);
  check('异象：白色投影 2', kinds['white-projection'] === 2);
}

// ---- 2. 配给精确性 ----
{
  const s = createWorld();
  const ironWorld = s.worlds.find((w) => (w.deposits['star-wreck-iron'] ?? 0) > 0);
  const deposit = ironWorld.deposits['star-wreck-iron'];
  const first = collect(s, ironWorld, 'star-wreck-iron', 100000);
  check('第 9 天前无配给封顶（一次采空整点）', first.granted === deposit, `得 ${first.granted}，应 ${deposit}`);
  const s2 = createWorld();
  advanceDays(s2, 8); // 到第 9 天
  const coreWorld = s2.worlds.find((w) => (w.deposits['molten-core'] ?? 0) > 0);
  const capped = collect(s2, coreWorld, 'molten-core', 100000);
  check('第 9 天配给封顶：熔核晶 120 kg/天', capped.granted === 120, `得 ${capped.granted}`);
  const again = collect(s2, coreWorld, 'molten-core', 100000);
  check('同日二次采集为零', again.granted === 0 && again.reason === 'ration', `得 ${again.granted}/${again.reason}`);
}

// ---- 3. 丢弃矿石次日补齐 ----
{
  const s = createWorld();
  const w = s.worlds.find((x) => (x.deposits['star-wreck-iron'] ?? 0) > 0);
  collect(s, w, 'star-wreck-iron', 100000);
  const before = s.stockpile['star-wreck-iron'];
  const gone = discardOre(s, 'star-wreck-iron', 500);
  check('丢弃 500 kg 星骸铁', gone === 500 && s.stockpile['star-wreck-iron'] === before - 500);
  advanceDay(s);
  check('次日清点总量一克不少', s.stockpile['star-wreck-iron'] === before, `得 ${s.stockpile['star-wreck-iron']}，应 ${before}`);
  check('补齐有日志记录', logHas(s, '一克不少'));
}

// ---- 4. 逆时砂：每天一粒，上限 96 ----
{
  const s = createWorld();
  advanceDays(s, 10);
  check('10 天攒 10 粒逆时砂', s.stockpile['retro-sand'] === 10, `得 ${s.stockpile['retro-sand']}`);
  s.stockpile['retro-sand'] = 95;
  advanceDay(s);
  check('逆时砂到 96 封顶', s.stockpile['retro-sand'] === 96, `得 ${s.stockpile['retro-sand']}`);
  advanceDay(s);
  check('逆时砂 96 后不再增加', s.stockpile['retro-sand'] === 96);
}

// ---- 5. 勘测：耗半天，登记面积 ----
{
  const s = createWorld();
  const k11 = s.worlds.find((w) => w.id === 'K-11');
  const ok = chartWorld(s, k11);
  check('勘测 K-11 成功', ok && k11.charted);
  check('勘测耗半天（11 秒）', s.dayTime === 11, `得 ${s.dayTime}`);
  check('勘测登记面积', k11.surveyedKm2 > 0);
  check('勘测日志写 K-11 地貌', logHas(s, '岩浆河'));
}

// ---- 6. 异象与方舟 ----
{
  const s = createWorld();
  const core = s.anomalies.find((a) => a.kind === 'dream-core');
  const r1 = workAnomaly(s, core);
  check('梦核处理得 6 g 梦尘', r1.ok && s.stockpile['dream-dust'] === 6, `得 ${s.stockpile['dream-dust']}`);
  const r2 = workAnomaly(s, core);
  check('异象不可重复处理', !r2.ok);
  check('方舟未生成时进不去', enterArk(s).reason === 'not-spawned');
}

// ---- 7. 每一天 beats（9/15/19/23/35/40/41/47/52/58）----
{
  const s = createWorld();
  advanceDays(s, 2); // 第 3 天
  check('第 3 天童谣首词「醒」', s.rhymeWords.includes('醒') && logHas(s, '「醒」'));
  check('第 3 天时钟未卡', clockText(s) !== '23:59:60');
  advanceDays(s, 6); // 第 9 天
  check('第 9 天配给异常入日志', logHas(s, '配给异常'));
  advanceDays(s, 6); // 第 15 天
  check('第 15 天第 25 小时', logHas(s, '第 25 小时'));
  check('第 15 天时钟卡在 23:59:60', clockText(s) === '23:59:60', `得 ${clockText(s)}`);
  advanceDays(s, 4); // 第 19 天
  check('第 19 天全员同一个梦', logHas(s, '同一个梦'));
  check('惊悚 1：熔核晶渗血、眼球眨动', logHas(s, '眼球') && logHas(s, '血珠'));
  check('惊悚 1：视网膜背面人脸照片', logHas(s, '视网膜') && logHas(s, '人脸照片'));
  check('惊悚 1：时间戳＝切开那一秒', logHas(s, '切开晶石的那一秒'));
  advanceDays(s, 4); // 第 23 天
  check('第 23 天童谣第二句与投票', logHas(s, '童谣唱出了第二句') && logHas(s, '9 票对 2 票'));
  advanceDays(s, 12); // 第 35 天
  check('第 35 天第 12 人的脚印', logHas(s, '第 12 个人'));
  check('脚印进库存为一件物品', s.inventory.includes('第12人的脚印'));
  advanceDays(s, 5); // 第 40 天
  check('第 40 天梦的真相', logHas(s, '梦的真相') && logHas(s, '凝固的梦'));
  check('第 40 天配给减半：熔核晶 60', rationCap(s, 'molten-core') === 60, `得 ${rationCap(s, 'molten-core')}`);
  check('第 40 天配给减半：星骸铁 125', rationCap(s, 'star-wreck-iron') === 125);
  advanceDays(s, 1); // 第 41 天
  check('第 41 天停工', s.stoppage === true && logHas(s, '11 艘') && logHas(s, '石化'));
  const w = s.worlds.find((x) => (x.deposits['star-wreck-iron'] ?? 0) > 0);
  const refused = collect(s, w, 'star-wreck-iron', 100);
  check('第 41 天停工拒绝采集', refused.granted === 0 && refused.reason === 'stoppage');
  advanceDays(s, 6); // 第 47 天
  check('第 47 天方舟中枢生成', s.ark.spawned === true);
  const entered = enterArk(s);
  check('方舟可进入', entered.ok === true);
  check('方舟内十一位前任船长档案', entered.archives && entered.archives.length === 11);
  advanceDays(s, 5); // 第 52 天
  check('第 52 天童谣第二词「走」', s.rhymeWords.includes('走'));
  check('惊悚 2：通讯器里自己的声音', logHas(s, '一切顺利') && logHas(s, '通讯器'));
  check('惊悚 2：老周的影子抠铆钉', logHas(s, '老周') && logHas(s, '影子') && logHas(s, '铆钉'));
  check('第 52 天夹层字迹', logHas(s, '不要相信这本日志'));
  advanceDays(s, 6); // 第 58 天
  check('第 58 天半悲剧结局', s.ending === 'escape' && s.archiveComplete === true);
  check('结局：3 人留守堵传导井', logHas(s, '传导井'));
  check('结局：8 人逃出但失去完整睡眠', logHas(s, '完整的睡眠'));
  check('结局：梦尘敲舱', logHas(s, '梦尘') && logHas(s, '敲'));
  check('结局：候鸟号被收编、第 12 号停机坪', logHas(s, '第 12 号停机坪') && logHas(s, '收编'));
}

// ---- 8. 腐败：可信度下降、页面改写、meta 记录 ----
{
  const s = createWorld();
  advanceDays(s, 8); // 第 9 天，配给开始
  for (let d = 9; d <= 40; d++) {
    for (const w of s.worlds) {
      for (const k of ['molten-core', 'storm-silver', 'star-wreck-iron', 'plasma-ice', 'dream-dust']) {
        collect(s, w, k, 100000);
      }
    }
    advanceDay(s);
  }
  check('满仓开采后可信度低于 75', s.credibility < 75, `得 ${s.credibility}`);
  check('旧日志页被改写（字符腐败）', s.log.some((e) => e.corrupted));
  check('meta 记录：笔迹是你的、文字不是你的', s.log.some((e) => e.meta && e.text.includes('笔迹是你的')));
}

// ---- 9. stranded / destroyed 结局 ----
{
  const s = createWorld();
  s.ship.fuel = 0;
  s.ship.vx = 0;
  s.ship.vy = 0;
  tick(s, 0.1, { up: false, down: false, left: false, right: false });
  check('燃料耗尽 stranded', s.ending === 'stranded', `得 ${s.ending}`);
  const s2 = createWorld();
  s2.ship.hull = 0;
  tick(s2, 0.1, { up: false, down: false, left: false, right: false });
  check('船体损毁 destroyed', s2.ending === 'destroyed', `得 ${s2.ending}`);
}

// ---- 汇总 ----
console.log(`STORY TEST: ${pass}/${total} pass`);
if (failures.length) {
  console.log('FAILURES:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exitCode = 1;
}
