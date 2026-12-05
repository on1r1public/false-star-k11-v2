// world.js — 《伪星 K-11：它在借我们的梦醒来》的全部世界逻辑。
// 纯逻辑、无 DOM、无网络：Node 里能直接跑测试，浏览器里由
// main.js 驱动。星区生成、资源配给、日志腐败、每日 beats、
// 停工、方舟与三种结局都收敛在这一个模块里。
import { mulberry32, splitExact, pick, range } from './random.js';

export const SEED = 20261204;
export const SECTOR_W = 6400;
export const SECTOR_H = 4800;
export const DAY_SECONDS = 22; // 飞满 22 秒，任务时钟走完一天
export const MISSION_DAYS = 365;
export const ARCHIVE_END_DAY = 58;
export const CREW = 11;

// 资源总表：每种资源的星区总量是写死的，测试逐项对账。
// 逆时砂不在任何矿点里——它来自每天被偷走的那一秒，
// 午夜自动凝结一粒，最多攒 96 粒。
export const RESOURCE_TABLE = {
  'molten-core': { name: '熔核晶', unit: 'kg', total: 9400 },
  'storm-silver': { name: '雷暴银', unit: 'kg', total: 2750 },
  'star-wreck-iron': { name: '星骸铁', unit: 'kg', total: 18200 },
  'plasma-ice': { name: '等离子冰', unit: 'L', total: 44000 },
  'dream-dust': { name: '梦尘', unit: 'g', total: 612 },
  'retro-sand': { name: '逆时砂', unit: '粒', total: 96 },
};
export const RESOURCE_KEYS = Object.keys(RESOURCE_TABLE);

// 可采的五种（逆时砂除外），可信度按这五种的开采比例算。
const MINABLE_KEYS = ['molten-core', 'storm-silver', 'star-wreck-iron', 'plasma-ice', 'dream-dust'];

// 每日配给：第 9 天起每种资源每天只放出固定一份，与派工
// 人数、作业时长无关；第 40 天真相揭开后，这份配给减半。
export const RATION = {
  'molten-core': 120,
  'storm-silver': 40,
  'star-wreck-iron': 250,
  'plasma-ice': 600,
  'dream-dust': 12,
};

export const ANOMALY_KINDS = {
  'dream-core': { name: '梦核', hint: '凝固的梦在低鸣' },
  'berth-wreck': { name: '停机坪残骸', hint: '石化的船，船体与岩壁融为一体' },
  'echo-point': { name: '回声点', hint: '有人在这里说过话，声音还没走' },
  'white-projection': { name: '白色投影', hint: '一座无窗白城的影子，投在虚空里' },
};

// 可信度跌破每一档，都会有一页旧日志被悄悄改掉。
export const CORRUPTION_THRESHOLDS = [75, 50, 25];

const KIND_SPECS = [
  { kind: 'lava', name: '熔岩行星', color: '#c1440e' },
  { kind: 'rock', name: '岩石行星', color: '#8a7f72' },
  { kind: 'ice', name: '等离子冰原', color: '#7fd4e6' },
  { kind: 'gas', name: '气态巨行星', color: '#d8a35d' },
  { kind: 'wreck', name: '残骸带', color: '#6b6f7a' },
];

function blankStock() {
  const bag = {};
  for (const key of RESOURCE_KEYS) bag[key] = 0;
  return bag;
}

// ---- 星区生成：恒星、行星、矿点、异象、小行星 ----
// 下面每个生成器的 rng 取数顺序都是定死的，种子相同则星区相同。

function layOutSystems(rng) {
  const systems = [];
  for (let i = 0; i < 8; i += 1) {
    systems.push({
      id: `SYS-${i + 1}`,
      x: 500 + (i % 4) * 1750 + range(rng, -260, 260),
      y: 550 + Math.floor(i / 4) * 2600 + range(rng, -260, 260),
      r: range(rng, 90, 150),
      hue: Math.floor(range(rng, 0, 360)),
    });
  }
  return systems;
}

function layOutWorlds(rng, systems) {
  const worlds = [];
  // K-11 钉在第 1 星系：熔岩、雷暴、四颗卫星，是全图的主行星。
  worlds.push({
    id: 'K-11', name: 'K-11', kind: 'lava', system: 0,
    x: systems[0].x + 420, y: systems[0].y + 180, r: 150,
    color: '#c1440e', charted: false, deposits: {}, surveyedKm2: 0,
    surface: true, moons: 4, storm: true,
  });
  let serial = 1;
  for (let s = 0; s < 8; s += 1) {
    const perSystem = s === 0 ? 3 : 3 + Math.floor(rng() * 2);
    for (let j = 0; j < perSystem; j += 1) {
      const bearing = range(rng, 0, Math.PI * 2);
      const orbit = range(rng, 320, 900);
      const spec = pick(rng, KIND_SPECS);
      const isGas = spec.kind === 'gas';
      worlds.push({
        id: `W-${String(serial).padStart(2, '0')}`,
        name: isGas ? `气态巨行星 ${serial}` : `${spec.name} ${serial}`,
        kind: spec.kind, system: s,
        x: Math.max(120, Math.min(SECTOR_W - 120, systems[s].x + Math.cos(bearing) * orbit)),
        y: Math.max(120, Math.min(SECTOR_H - 120, systems[s].y + Math.sin(bearing) * orbit)),
        r: isGas ? range(rng, 90, 130) : range(rng, 42, 95),
        color: spec.color, charted: false, deposits: {}, surveyedKm2: 0,
        surface: false, moons: 0, storm: spec.kind === 'lava',
      });
      serial += 1;
    }
  }
  return worlds;
}

// 每种资源挑合它脾性的世界落矿点；splitExact 保证所有矿点
// 相加恰好等于资源表总量，分毫不差。
const DEPOSIT_TASTE = {
  'molten-core': ['lava', 'rock'],
  'storm-silver': ['wreck', 'rock', 'lava'],
  'star-wreck-iron': ['wreck', 'rock', 'lava', 'ice', 'gas'],
  'plasma-ice': ['ice', 'gas', 'rock'],
  'dream-dust': ['lava', 'wreck'],
};

function scatterDeposits(rng, worlds) {
  for (const key of MINABLE_KEYS) {
    const liked = worlds.filter((w) => DEPOSIT_TASTE[key].includes(w.kind));
    const sites = liked.length >= 6 ? liked.slice(0, 6 + Math.floor(rng() * 3)) : liked;
    const amounts = splitExact(rng, RESOURCE_TABLE[key].total, sites.length);
    sites.forEach((w, i) => { w.deposits[key] = amounts[i]; });
  }
}

const ANOMALY_LINEUP = [
  'dream-core', 'dream-core', 'dream-core', 'dream-core',
  'berth-wreck', 'berth-wreck', 'berth-wreck',
  'echo-point', 'echo-point', 'echo-point',
  'white-projection', 'white-projection',
];

function placeAnomalies(rng, worlds) {
  return ANOMALY_LINEUP.map((kind, i) => {
    const anchor = worlds[1 + Math.floor(rng() * (worlds.length - 1))];
    const bearing = range(rng, 0, Math.PI * 2);
    const offset = range(rng, 180, 420);
    return {
      id: `AN-${String(i + 1).padStart(2, '0')}`, kind,
      name: ANOMALY_KINDS[kind].name,
      x: Math.max(80, Math.min(SECTOR_W - 80, anchor.x + Math.cos(bearing) * offset)),
      y: Math.max(80, Math.min(SECTOR_H - 80, anchor.y + Math.sin(bearing) * offset)),
      worked: false, nearWorld: anchor.id,
    };
  });
}

function seedAsteroids(rng) {
  const rocks = [];
  for (let i = 0; i < 46; i += 1) {
    rocks.push({
      x: range(rng, 100, SECTOR_W - 100), y: range(rng, 100, SECTOR_H - 100),
      r: range(rng, 8, 26), vx: range(rng, -6, 6), vy: range(rng, -6, 6),
      spin: range(rng, -0.4, 0.4), a: range(rng, 0, Math.PI * 2),
    });
  }
  return rocks;
}

// ---- 世界状态 ----

export function createWorld(seed = SEED) {
  const rng = mulberry32(seed);
  const systems = layOutSystems(rng);
  const worlds = layOutWorlds(rng, systems);
  scatterDeposits(rng, worlds);
  const anomalies = placeAnomalies(rng, worlds);
  const asteroids = seedAsteroids(rng);
  const home = systems[0];
  const state = {
    seed,
    day: 1,
    dayTime: 0, // 今天已经飞过的秒数，攒满 DAY_SECONDS 进下一天
    clockStuck: false, // 第 15 天起，午夜多出一秒卡在 23:59:60
    ship: { x: home.x + 620, y: home.y + 320, vx: 0, vy: 0, angle: -Math.PI / 2, fuel: 100, hull: 100, thrusting: false },
    camp: { x: home.x + 700, y: home.y + 430, name: '候鸟巢' },
    stockpile: blankStock(),
    collectedToday: blankStock(),
    discardedPending: blankStock(), // 丢进岩浆河、等午夜补齐的量
    discardedTotal: blankStock(),
    systems, worlds, anomalies, asteroids,
    ark: { spawned: false, entered: false, x: 0, y: 0, archives: [] },
    log: [],
    rhymeWords: [],
    inventory: [], // 特殊物品（第 35 天多出来的那件）
    credibility: 100,
    corruptedThresholds: [],
    metaNoteAdded: false,
    stoppage: false,
    beatsFired: [],
    ending: null, // null | 'stranded' | 'destroyed' | 'escape'
    archiveComplete: false,
    stats: { charted: 0, collectedKg: 0, anomaliesWorked: 0, skims: 0, repairs: 0 },
    message: '',
    courseTarget: null,
  };
  addLog(state, 1, 'EX-211 勘探任务开始。候鸟号载 11 名队员切入船底座暗区，K-11 在黄巨日下像一颗生锈的铁心。星图上写着：无价值岩石行星。勘探期 365 天。');
  addLog(state, 1, '我是船长。这本日志只记我亲眼所见——如果哪天字迹还是我的、内容却不是，请后来的人替我记住这一点。');
  return state;
}

// ---- 日志与可信度 ----

export function addLog(state, day, text, opts = {}) {
  const entry = { day, text, corrupted: false, meta: Boolean(opts.meta), id: state.log.length + 1 };
  state.log.push(entry);
  return entry;
}

export function minedFraction(state) {
  let acc = 0;
  for (const key of MINABLE_KEYS) acc += state.stockpile[key] / RESOURCE_TABLE[key].total;
  return acc / MINABLE_KEYS.length;
}

// 采得越多，可信度掉得越狠：资源是沉睡者凝固的梦，
// 把梦搬空，记梦的这本日志就先烂掉。
export function recomputeCredibility(state) {
  const value = Math.max(0, 100 - Math.round(70 * minedFraction(state)));
  state.credibility = value;
  for (const mark of CORRUPTION_THRESHOLDS) {
    if (value < mark && !state.corruptedThresholds.includes(mark)) {
      state.corruptedThresholds.push(mark);
      spoilOldestPage(state);
    }
  }
  return value;
}

function spoilOldestPage(state) {
  const page = state.log.find((e) => !e.corrupted && !e.meta);
  if (!page) return;
  const rng = mulberry32(state.seed + page.id * 7919 + state.corruptedThresholds.length * 131);
  const chars = [...page.text];
  let hits = 0;
  for (let i = 0; i < chars.length; i += 1) {
    if (chars[i] === ' ' || chars[i] === '。' || chars[i] === '，') continue;
    if (rng() < 0.3) { chars[i] = '█'; hits += 1; }
  }
  if (hits === 0) return;
  page.text = chars.join('');
  page.corrupted = true;
  if (!state.metaNoteAdded) {
    state.metaNoteAdded = true;
    addLog(state, state.day, '（夹页批注）这一页的笔迹是你的，文字不是你的。——字迹鉴定：船长本人。内容鉴定：不是。', { meta: true });
  }
}

// ---- 配给、采集、丢弃 ----

export function rationCap(state, key) {
  if (state.day < 9) return Infinity; // 第 9 天之前，星球还没开始发配给
  const base = RATION[key] ?? 0;
  return state.day >= 40 ? Math.floor(base / 2) : base;
}

export function collect(state, world, key, requested) {
  if (state.ending) return { granted: 0, reason: 'ended' };
  if (state.stoppage) return { granted: 0, reason: 'stoppage' };
  const deposit = world.deposits[key] ?? 0;
  if (deposit <= 0) return { granted: 0, reason: 'depleted' };
  const allowance = rationCap(state, key) - state.collectedToday[key];
  if (allowance <= 0) return { granted: 0, reason: 'ration' };
  const granted = Math.max(0, Math.min(requested, deposit, allowance));
  if (granted <= 0) return { granted: 0, reason: 'ration' };
  world.deposits[key] = deposit - granted;
  state.stockpile[key] += granted;
  state.collectedToday[key] += granted;
  state.stats.collectedKg += granted;
  recomputeCredibility(state);
  return { granted, reason: 'ok' };
}

// 丢进岩浆河的矿石并不会消失：午夜清点时它会一克不少地
// 回到货舱——见 midnight()。这里只记账，不销毁。
export function discardOre(state, key, amount) {
  const gone = Math.max(0, Math.min(amount, state.stockpile[key]));
  if (gone <= 0) return 0;
  state.stockpile[key] -= gone;
  state.discardedPending[key] += gone;
  state.discardedTotal[key] += gone;
  recomputeCredibility(state);
  return gone;
}

// ---- 勘测、异象、方舟 ----

export function chartWorld(state, world) {
  if (world.charted) return false;
  world.charted = true;
  world.surveyedKm2 = Math.round((world.r * world.r * Math.PI) / 1000);
  state.stats.charted += 1;
  if (world.id === 'K-11') {
    addLog(state, state.day, 'K-11 勘测完成：岩浆河在暗壳下翻涌，闪电乌云拧成绞索，四颗卫星死气沉沉地绕着它打转——一大三小。苍白的巨日挂在天边，天空里没有任何生物。');
  } else if (world.kind === 'gas') {
    addLog(state, state.day, `勘测完成：${world.name}，气态巨行星，可掠气补充燃料。测绘面积 ${world.surveyedKm2} km²。`);
  } else {
    addLog(state, state.day, `勘测完成：${world.name}，已登记矿点与地貌。测绘面积 ${world.surveyedKm2} km²。`);
  }
  advanceTime(state, DAY_SECONDS / 2); // 一次完整勘测耗掉半天
  return true;
}

const ANOMALY_YIELD = {
  'dream-core': ['dream-dust', 6],
  'berth-wreck': ['star-wreck-iron', 90],
  'echo-point': [null, 0],
  'white-projection': [null, 0],
};

const ANOMALY_LOG = {
  'dream-core': '梦核被撬开一角：里面没有矿石，只有一段没做完的梦，温热的，像刚熄灭的体温。回收梦尘 6 g。',
  'berth-wreck': '停机坪残骸：又一艘石化飞船，船体与岩壁融为一体。驾驶舱里没有尸体，只有一本翻开的日志，最后一页的字迹和我们的船长一模一样。回收星骸铁 90 kg。',
  'echo-point': '回声点：仪器录到一段对话，是我们自己的声音，在讨论一件还没发生的事。',
  'white-projection': '白色投影：一座无窗白城的影子投在虚空里。11 个人站在不同的街道上，看到的却是同一间房间。',
};

export function workAnomaly(state, anomaly) {
  if (anomaly.worked) return { ok: false, reason: 'done' };
  anomaly.worked = true;
  state.stats.anomaliesWorked += 1;
  const [key, amount] = ANOMALY_YIELD[anomaly.kind] || [null, 0];
  if (key) {
    state.stockpile[key] += amount;
    state.stats.collectedKg += amount;
  }
  addLog(state, state.day, ANOMALY_LOG[anomaly.kind]);
  recomputeCredibility(state);
  return { ok: true, key, amount };
}

export function enterArk(state) {
  if (!state.ark.spawned) return { ok: false, reason: 'not-spawned' };
  if (state.ark.entered) return { ok: false, reason: 'done' };
  state.ark.entered = true;
  state.ark.archives = [];
  for (let captain = 1; captain <= CREW; captain += 1) {
    state.ark.archives.push({
      captain,
      text: `第 ${captain} 任船长档案：着陆、选址、开采、做梦、钻向地心。最后一页写着同一句话——「不要相信这本日志。它是我写的，但不是我。」`,
    });
  }
  addLog(state, state.day, '进入方舟中枢：十一位前任船长的档案整齐排列。十一本日志，最后一页是完全相同的句子。');
  return { ok: true, archives: state.ark.archives };
}

// ---- 每日 beats：故事只在这些天推进，一天不落 ----

const BEATS = {
  3(s) {
    s.rhymeWords.push('醒');
    addLog(s, 3, '第 3 天夜里，深空监听阵列吐出的不再是遥测脉冲，而是一段用已灭绝古语吟唱的童谣。声线稚嫩得像刚学会呼吸的小女孩。风噪盖住了大半，只剩最后一个字清晰得贴在耳膜上——「醒」。');
  },
  9(s) {
    addLog(s, 9, '配给异常：无论派 3 人还是 11 人下井，无论连续作业 4 小时还是 16 小时，今天回收的矿石重量分毫不差。从今天起，每天每种资源只给固定的一份——星球在按它的规矩发配给。');
  },
  15(s) {
    s.clockStuck = true;
    addLog(s, 15, '第 25 小时：午夜，全舰计时器在 23:59:60 卡了一秒。原子钟校准无误——那一秒是多出来的。多出的一秒被提取出来，凝成一粒逆时砂。握着它时，指尖闪过不属于自己的画面。');
  },
  19(s) {
    addLog(s, 19, '全员第一次坠入同一个梦：一座纯白得刺眼的无窗城市。醒来拼凑见闻，11 个人看到的街道、栏杆、窗框，是同一间房间的不同视角——我们只是借住在一具庞大躯体里的盲人，各自摸着一块皮肤。');
    addLog(s, 19, '惊悚·其一：地质组阿凯在岩浆河边切开一块熔核晶，晶体里渗出温热的血珠，整块晶石像一颗活过来的眼球，在他掌心眨了一下。船医在阿凯视网膜背面拍到一张陌生男人的人脸照片——闭着眼，嘴角微微上扬。照片的时间戳，正是切开晶石的那一秒。');
  },
  23(s) {
    addLog(s, 23, '童谣唱出了第二句。全员投票：继续勘探，还是立刻撤离。9 票对 2 票，留下来。我们留下来了。——投票记录附后，投撤离票的是船医和轮机长老周。');
  },
  35(s) {
    s.inventory.push('第12人的脚印');
    addLog(s, 35, '营地外的灰烬地上多了一串脚印。第 12 个人的脚印。我们只有 11 个人。脚印被收进货舱，编号 EX-211-35，列入库存。');
  },
  40(s) {
    addLog(s, 40, '梦的真相：我们挖的根本不是矿。熔核晶是沉睡文明凝固的梦，是他们的体温；雷暴银是冻住的神经信号。从今天起配给减半——星球开始收紧给养。');
  },
  41(s) {
    s.stoppage = true;
    addLog(s, 41, '钻探队在深渊峡谷岩壁上撞出 11 个停机坪，上面停着 11 艘彻底石化的历代飞船，船体与岩壁融为一体，宛如墓碑。全员停工：从今天起，拒绝采集。');
  },
  47(s) {
    s.ark.spawned = true;
    const k11 = s.worlds.find((w) => w.id === 'K-11');
    s.ark.x = k11.x + 260;
    s.ark.y = k11.y - 190;
    addLog(s, 47, '峡谷深处裂开一道入口：方舟中枢。K-11 根本不是行星，而是一艘伪装成行星的远古方舟。入口已经生成，等我们进去。');
  },
  52(s) {
    s.rhymeWords.push('走');
    addLog(s, 52, '惊悚·其二：深夜，通讯器自动接通。没有外星信号，只有我们 11 个人自己的声音在舰桥回响，用平静的语调向着虚空汇报——「一切顺利」。');
    addLog(s, 52, '值班员老周转身去拿扳手，一扭头，看见自己的影子没有贴在金属地板上，而是立在旁边的隔板上，正用影子的手指，一点一点抠着舱壁的铆钉。');
    addLog(s, 52, '副官在日志夹层里发现一行烧焦边缘的字迹，第 7 任船长的笔迹：「不要相信这本日志。它是我写的，但不是我。」童谣在通风管道里轻轻哼起，这一次唱出了第二个词——「走」。');
  },
  58(s) {
    s.ending = 'escape';
    s.archiveComplete = true;
    addLog(s, 58, '第 58 天，紧急脱离：为了扯断地心深处那根正在把全员意识抽干的梦境脐带，三名队员留在塌陷的峡谷里，用自己的身体堵住了传导井。');
    addLog(s, 58, '8 个人逃出来了，却再也无法拥有完整的睡眠——每天多出的一秒里，总有陌生人的记忆强行挤进脑海，分不清哪段童年属于自己。');
    addLog(s, 58, '跃迁刚稳住，货舱警报骤响。封存的 612 克梦尘在金属箱里剧烈震动，敲击舱壁的节奏，正是那首童谣里过去 58 天谁也没听清的最后一句——像一声轻柔的晚安，又像一声催命的门铃。');
    addLog(s, 58, '最终页·附录：候鸟号没有石化。它被收编了——通体流转着紫色幻彩、尾环绕着四道利爪，悬停在第 12 号停机坪上，像刚苏醒的猎手，等下一批借宿者推开舱门。');
  },
};

function fireBeat(state, day) {
  const beat = BEATS[day];
  if (!beat || state.beatsFired.includes(day)) return;
  state.beatsFired.push(day);
  beat(state);
}

// ---- 时间推进 ----

// 午夜结算：被偷走的一秒凝成一粒逆时砂；白天丢进岩浆河的
// 矿石一克不少地补齐；当日配给计数清零。
function midnight(state) {
  if (state.stockpile['retro-sand'] < RESOURCE_TABLE['retro-sand'].total) {
    state.stockpile['retro-sand'] += 1;
  }
  let restored = 0;
  for (const key of RESOURCE_KEYS) {
    restored += state.discardedPending[key];
    state.stockpile[key] += state.discardedPending[key];
    state.discardedPending[key] = 0;
    state.collectedToday[key] = 0;
  }
  if (restored > 0) {
    addLog(state, state.day, `清点：昨天丢进岩浆河的矿石，一克不少，全回来了（${restored} 单位）。星球在强制补齐——总量恒定。`);
  }
}

export function advanceDay(state) {
  if (state.ending) return;
  state.day += 1;
  // dayTime 不在这里动：飞行攒下的余数由 advanceTime 保留，
  // 直接 advanceDay 时它本来就是 0。
  midnight(state);
  fireBeat(state, state.day);
  recomputeCredibility(state);
}

export function advanceTime(state, seconds) {
  if (state.ending) return;
  state.dayTime += seconds;
  while (state.dayTime >= DAY_SECONDS && !state.ending) {
    state.dayTime -= DAY_SECONDS;
    advanceDay(state);
  }
}

export function advanceDays(state, n) {
  for (let i = 0; i < n; i += 1) advanceDay(state);
}

// ---- 空间查询 ----

function closestOf(list, state, reach, measure) {
  let best = null;
  let bestDist = reach;
  for (const item of list) {
    const d = measure(item);
    if (d < bestDist) { bestDist = d; best = item; }
  }
  return best;
}

export function nearestWorld(state, maxDist = 260) {
  return closestOf(state.worlds, state, maxDist,
    (w) => Math.hypot(w.x - state.ship.x, w.y - state.ship.y) - w.r);
}

export function nearestAnomaly(state, maxDist = 220) {
  return closestOf(state.anomalies.filter((a) => !a.worked), state, maxDist,
    (a) => Math.hypot(a.x - state.ship.x, a.y - state.ship.y));
}

export function nearestStar(state) {
  let star = null;
  let dist = Infinity;
  for (const s of state.systems) {
    const d = Math.hypot(s.x - state.ship.x, s.y - state.ship.y);
    if (d < dist) { dist = d; star = s; }
  }
  return { star, dist };
}

export function nearCamp(state) {
  return Math.hypot(state.camp.x - state.ship.x, state.camp.y - state.ship.y) < 130;
}

// ---- 飞行一帧 ----

export function tick(state, dt, input) {
  if (state.ending) return;
  const ship = state.ship;
  const THRUST = 260;

  ship.thrusting = Boolean(input.up || input.down || input.left || input.right);
  if (input.up) ship.vy -= THRUST * dt;
  if (input.down) ship.vy += THRUST * dt;
  if (input.left) ship.vx -= THRUST * dt;
  if (input.right) ship.vx += THRUST * dt;

  // 动量飞行：只有轻微阻尼，不松手也不会自己停下。
  const drag = Math.pow(0.4, dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 8) ship.angle = Math.atan2(ship.vy, ship.vx);
  ship.x = Math.max(40, Math.min(SECTOR_W - 40, ship.x + ship.vx * dt));
  ship.y = Math.max(40, Math.min(SECTOR_H - 40, ship.y + ship.vy * dt));

  // 燃料：推进烧得多，漂着也烧一点；贴近恒星或气态巨行星能补。
  ship.fuel = Math.max(0, ship.fuel - (ship.thrusting ? 1.1 : 0.04) * dt);
  const sun = nearestStar(state);
  if (sun.dist < sun.star.r + 220) ship.fuel = Math.min(100, ship.fuel + 9 * dt);
  const gasGiant = state.worlds.find((w) => w.kind === 'gas'
    && Math.hypot(w.x - ship.x, w.y - ship.y) < w.r + 160);
  if (gasGiant) ship.fuel = Math.min(100, ship.fuel + 6 * dt);

  // 小行星：慢速擦过没事，高速撞上才伤船体；营地能慢修。
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.a += rock.spin * dt;
    if (rock.x < 20 || rock.x > SECTOR_W - 20) rock.vx *= -1;
    if (rock.y < 20 || rock.y > SECTOR_H - 20) rock.vy *= -1;
    const gap = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (gap < rock.r + 16 && speed > 60) {
      ship.hull = Math.max(0, ship.hull - 9);
      ship.vx *= -0.4;
      ship.vy *= -0.4;
      state.message = '撞上小行星！船体受损。';
      rock.vx *= -1;
      rock.vy *= -1;
    }
  }
  if (nearCamp(state) && speed < 40 && ship.hull < 100) {
    ship.hull = Math.min(100, ship.hull + 5 * dt);
    state.stats.repairs += dt;
  }

  if (ship.hull <= 0) {
    state.ending = 'destroyed';
    addLog(state, state.day, '船体损毁。候鸟号的残骸沉向 K-11 的暗壳——第 12 个停机坪边上，又多了一块墓碑。档案到此中断。');
  } else if (ship.fuel <= 0 && speed < 6) {
    state.ending = 'stranded';
    addLog(state, state.day, '燃料耗尽，候鸟号漂流在暗区里。11 个人望着舷窗外的 K-11——它还在那里等着，等下一批借宿者。档案到此中断。');
  }

  advanceTime(state, dt);
}

// ---- 给渲染层与测试的只读查询 ----

export function stockpileLines(state) {
  return RESOURCE_KEYS.map((key) => ({
    key,
    name: RESOURCE_TABLE[key].name,
    unit: RESOURCE_TABLE[key].unit,
    amount: state.stockpile[key],
    total: RESOURCE_TABLE[key].total,
  }));
}

export function depositTotals(state) {
  const sums = blankStock();
  for (const w of state.worlds) {
    for (const key of RESOURCE_KEYS) sums[key] += w.deposits[key] ?? 0;
  }
  return sums;
}

export function clockText(state) {
  // 第 15 天起，午夜卡住的那一秒对所有人可见：23:59:60。
  if (state.clockStuck && state.day >= 15) return '23:59:60';
  const elapsed = Math.floor((state.dayTime / DAY_SECONDS) * 86400);
  const pad = (v) => String(v).padStart(2, '0');
  return `${pad(Math.floor(elapsed / 3600))}:${pad(Math.floor((elapsed % 3600) / 60))}:${pad(elapsed % 60)}`;
}

export function rhymeText(state) {
  if (state.rhymeWords.length === 0) return '童谣：……（尚未听清）';
  const heard = state.rhymeWords.map((w) => `「${w}」`).join(' …… ');
  return `童谣：${heard} ……（最后一句始终听不清）`;
}
