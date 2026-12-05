[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/on1r1public/false-star-k11-v2/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/on1r1public/false-star-k11-v2/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# 伪星 K-11：它在借我们的梦醒来

> **「不要相信这本日志。它是我写的，但不是我。」**
> ——十一位前任船长，在各自档案的最后一页，写下了同一句话。

make.fun 参赛作品 · 赛项 `best-space-exploration-game-20261204-1200`（太空探索游戏，奖金 $175）。

勘探任务 EX-211：飞船「候鸟号」载 11 名队员、365 天勘探期，在船底座暗区勘探行星 K-11。
星图上写着「无价值岩石行星」——直到第 3 天夜里，深空监听阵列吐出的不再是遥测脉冲，
而是一段用已灭绝古语吟唱的童谣。第一个听清的词是：「醒。」

**这不是一颗行星。** K-11 是一艘伪装成行星的远古方舟：岩浆河是它的散热系统，
雷暴是它的心跳，四颗卫星是它的锚。你挖的也不是矿——熔核晶是沉睡者的体温，
雷暴银是冻住的神经信号，梦尘是他们凝固的梦。开采，就是把别人的记忆挖走卖钱；
而它唯一能做的，是提前写好一本探索日志，放在文明必经之路上——谁捡到，
谁就会照着日志一步步走完：着陆、开采、做梦、钻穿、唤醒中枢。
档案止于第 58 天。第 12 号停机坪，还空着。

| 资源 | 总量 | 真相 |
|---|---|---|
| 熔核晶 | 9,400 kg | 沉睡者的体温，凝固的 |
| 雷暴银 | 2,750 kg | 他们的神经信号，冻住的 |
| 星骸铁 | 18,200 kg | 方舟本体的骨架碎屑 |
| 等离子冰 | 44,000 L | 冷却液，也是他们的血 |
| 梦尘 | 612 g | 梦的残渣，吸入者会梦见别人的童年 |
| 逆时砂 | 96 粒 | 每粒封着被偷走的那 1 秒——永不开采，每天午夜自动凝一粒 |

## 玩法

- **WASD** 动量飞行，横跨 6400×4800 程序化星区（8 个星系、约 28 个世界、小行星带）
- **E** 按住勘测世界（耗半天），**F** 采集资源，**G** 处理异象 / 进入方舟中枢
- **M** 星图（星区、飞船、航线、完整库存账本），**Q** 定位最近未处理异象
- **J** 把星骸铁丢进岩浆河——次日清点，总量一克不少
- 靠近恒星或气态巨行星掠星补充燃料；回营地「候鸟巢」维修船体
- 一个任务日约 22 秒飞行，完整弧线约 20–25 分钟；船体损毁或燃料耗尽提前结束

## 故事即机制（全部按 STORY-V3 落实）

- 资源表精确总量：熔核晶 9,400 kg · 雷暴银 2,750 kg · 星骸铁 18,200 kg · 等离子冰 44,000 L · 梦尘 612 g · 逆时砂 96 粒（永不开采，每天被偷走的一秒凝一粒）
- 第 9 天起每日配给封顶；第 40 天真相揭开后配给减半；第 41 天全面停工，拒绝采集
- 每天午夜计时器在 23:59:60 卡一秒（第 15 天「第 25 小时」）
- 童谣：第 3 天首词「醒」；第 23 天第二句与 9–2 投票；第 52 天第二词「走」
- 第 19 天惊悚桥段 1：熔核晶切开渗血、如眼球眨动；阿凯视网膜背面的人脸照片，时间戳＝切开那一秒
- 第 35 天第 12 人的脚印（进库存为一件物品）；第 47 天方舟中枢（十一位前任船长档案）
- 第 52 天惊悚桥段 2：通讯器里 11 人自己的声音汇报「一切顺利」；老周的影子脱离身体抠铆钉；夹层字迹「不要相信这本日志」
- HUD 带「日志可信度」仪表：库存越满越低，跌破阈值旧日志页被悄悄改写
- 第 58 天半悲剧结局：3 人留守堵传导井献祭，8 人逃出但永远失去完整睡眠；梦尘敲舱；候鸟号没有石化——它被收编，悬停在第 12 号停机坪等下一批人

## 本地试玩与验证

```sh
node serve.ts            # http://localhost:8080
node tests/story-test.mjs   # 故事系统测试（Node 直接驱动世界逻辑）
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # 交卷产物 + dossier.json
```

截图：`?shot=cover|surface|chart|archive`（种子 20261204），1280×720。

## 文件

- `game/src/world.js` — 世界逻辑：星区、资源、配给、腐败、beats、结局（纯逻辑，可 Node 测试）
- `game/src/render.js` — 全部画面：幻彩紫水滴船＋四爪尾环、K-11 地表、星图、HUD、终章档案
- `game/src/main.js` — 启动、主循环、?test=1 浏览器自测
- `game/src/shots.js` — 截图分镜 staging；`game/src/input.js` — 键盘；`game/src/random.js` — 种子随机
- `main.ts` — 交卷程序（Node 22 标准库 only）；`vendor/makefun-game.ts` — kit 原样提供
