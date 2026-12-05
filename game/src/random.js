// random.js — 带种子的随机数工具（《伪星 K-11》）。
// 整个星区只由一个种子派生：同样的种子永远搭出同样的星区，
// 截图分镜与测试因此完全可复现。这里没有任何 DOM 与网络依赖。

// mulberry32：32 位状态的小型 PRNG，返回 [0, 1) 的浮点数发生器。
export function mulberry32(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 15), z | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
  return next;
}

// 把字符串哈希成 32 位无符号整数（FNV-1a），给需要文本种子的场合用。
export function hashSeed(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

// 把整数总量 total 按随机权重切成 count 份，份份都是整数，
// 且加起来分毫不差地等于 total——先按权重向下取整，再把余数
// 从头开始逐个 +1 补回去，一克不多、一克不少。
export function splitExact(rng, total, count) {
  const weights = [];
  let weightSum = 0;
  for (let i = 0; i < count; i += 1) {
    const w = 0.35 + rng() * 1.3;
    weights.push(w);
    weightSum += w;
  }
  const parts = weights.map((w) => Math.floor((total * w) / weightSum));
  let remainder = total - parts.reduce((acc, v) => acc + v, 0);
  for (let i = 0; remainder > 0; i += 1) {
    parts[i % parts.length] += 1;
    remainder -= 1;
  }
  return parts;
}

// 从列表里等概率抽一个元素。
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// [min, max) 之间的均匀浮点数。
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
