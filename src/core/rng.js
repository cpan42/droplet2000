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
  function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  next.state = () => a;
  return next;
}

export function randomSeedCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'DF-';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function utcDateKey(now = Date.now()) {
  const d = now instanceof Date ? now : new Date(now);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function prevUtcDateKey(input = Date.now()) {
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const ms = Date.parse(`${input}T00:00:00Z`);
    return utcDateKey(ms - 86400000);
  }
  const ms = input instanceof Date ? input.getTime() : Number(input);
  return utcDateKey(ms - 86400000);
}

export function nextUtcResetMs(now = Date.now()) {
  const d = now instanceof Date ? now : new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
}

export function dailySeedCode(dayKey = utcDateKey()) {
  const clean = String(dayKey || utcDateKey()).replace(/[^0-9]/g, '').slice(0, 8);
  return `D-${clean}`;
}

export function createSeededRNG(seedStr, state) {
  const normalized = (seedStr || randomSeedCode()).trim().toUpperCase().slice(0, 16);
  const baseHash = hashSeed(normalized);
  const logicRaw = mulberry32(state?.logic ?? (baseHash ^ 0x9e3779b9));
  const fxRaw = mulberry32(state?.fx ?? (baseHash ^ 0x85ebca6b));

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
