// Seeded randomness for 《伪星 K-11》. Pure functions, no DOM, no network:
// the sector, the deposits and the storm are all derived from one seed,
// so the same seed always builds the same sector.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Split an exact integer total across `count` buckets with seeded weights.
// The buckets always sum back to `total` — no gram is created or lost.
export function splitExact(rng, total, count) {
  const weights = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const w = 0.35 + rng() * 1.3;
    weights.push(w);
    sum += w;
  }
  const out = weights.map((w) => Math.floor((total * w) / sum));
  let left = total - out.reduce((a, b) => a + b, 0);
  let i = 0;
  while (left > 0) {
    out[i % out.length] += 1;
    left -= 1;
    i += 1;
  }
  return out;
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function range(rng, min, max) {
  return min + rng() * (max - min);
}
