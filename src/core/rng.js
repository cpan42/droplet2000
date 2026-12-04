// Deterministic PRNG (mulberry32) with strict logic vs visual FX stream separation

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seedInt) {
  let a = seedInt >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeedCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'DF-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function dailySeedCode() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = hashSeed(`DOOMSDAY-${y}${m}${day}`);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  let v = h;
  for (let i = 0; i < 4; i++) {
    suffix += chars[v % chars.length];
    v = Math.floor(v / chars.length);
  }
  return `DAY-${suffix}`;
}

export function createSeededRNG(seedStr) {
  const normalized = (seedStr || randomSeedCode()).trim().toUpperCase().slice(0, 16);
  const baseHash = hashSeed(normalized);
  const logicRaw = mulberry32(baseHash ^ 0x9e3779b9);
  const fxRaw = mulberry32(baseHash ^ 0x85ebca6b);

  const wrap = (fn) => ({
    next: fn,
    range: (min, max) => min + fn() * (max - min),
    int: (min, max) => Math.floor(min + fn() * (max - min + 1)),
    pick: (arr) => arr[Math.floor(fn() * arr.length)],
    chance: (p) => fn() < p,
  });

  return {
    seedCode: normalized,
    logic: wrap(logicRaw),
    fx: wrap(fxRaw),
  };
}
