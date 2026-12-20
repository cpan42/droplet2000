// V2.6 Deterministic War Replay Recorder, Player, Local Vault ("My Battles") & Share Codec
// Because the 60Hz BattleWorld is 100% seed-deterministic, storing only the sparse command log
// reproduces the entire 2,000-ship battle bit-for-bit in just ~2-5 KB!

import { recordingKey, updateBattleReports } from './reportStore.js';
import {
  ENGINE_VER, COORDINATED_VERSIONS,
  setDropletKillBox,
  queueDropletKillBox,
  quickInterceptAt,
  commandDropletSnapSkill,
  commandDropletDragonSkill,
  commandDropletFlareSkill,
  selectFleetByBox,
  commandFleetScatter,
  commandFleetDeepSea,
  commandFleetAheadFour,
  commandFleetIntercept,
  commandFleetAbandonDecoy,
  commandFleetGlobalScatter,
  commandFleetAutoRailgun,
  commandFleetQuickDeepSeaAt,
  commandFleetRegionPush,
  commandFleetToggleMode,
  setFleetBreakoutBox,
  commandFleetEvadeSkill,
  commandFleetBarrageSkill,
  commandFleetForceAheadFour,
  commandFleetFocusPin,
  commandFleetOverpressure,
  commandFleetFeintBeacon,
  commandFleetCloudCage,
} from './world.js';

export const REPLAY_STORAGE_KEY = 'dd_my_battles_v1';
export const REPLAY_MAX_SAVED = 24;

export function isLegacyReplay(rec) {
  // Supported recordings select their original flagship layout and cloud timing.
  return Boolean(rec && !rec.featured && ![...COORDINATED_VERSIONS, 'V5.4', 'V5.3', 'V5.2', 'V5.1', 'V5.0'].includes(rec.engineVer));
}

export function createReplayRecorder({ seed, playerSide, difficulty }) {
  return {
    v: 1,
    seed,
    playerSide,
    difficulty,
    actions: [],
  };
}

// Sanitize arguments to integers/short arrays so live play & replay execute bit-for-bit identically!
export function sanitizeActionArgs(code, args) {
  switch (code) {
    case 'B': // setDropletKillBox(x0, y0, x1, y1)
    case 'N': // queueDropletKillBox(x0, y0, x1, y1)
    case 'L': // selectFleetByBox(x0, y0, x1, y1)
      return [Math.round(args[0]), Math.round(args[1]), Math.round(args[2]), Math.round(args[3])];
    case 'Q': // quickInterceptAt(x, y)
      return [Math.round(args[0]), Math.round(args[1])];
    case 'S':
    case 'D':
    case 'F':
      return [];
    case 'C': // commandFleetScatter(ids, dx, dy)
      return [Array.isArray(args[0]) ? args[0].slice() : [], Math.round(args[1]), Math.round(args[2])];
    case 'P':
    case 'A':
    case 'I':
    case 'X':
      return [Array.isArray(args[0]) ? args[0].slice() : []];
    case 'G': // commandFleetGlobalScatter(mode: 0 radial, 1 split)
      return [args[0] ? 1 : 0];
    case 'K': // commandFleetAutoRailgun()
      return [];
    case 'U': // commandFleetQuickDeepSeaAt(wx, wy)
      return [Math.round(args[0]), Math.round(args[1])];
    case 'W': // commandFleetRegionPush(wx, wy, dx, dy)
      return [Math.round(args[0]), Math.round(args[1]), Math.round(args[2]), Math.round(args[3])];
    case 'T': // commandFleetToggleMode(autoLaunch, wingSize)
      return [args[0] ? 1 : 0, args[1] === 5 ? 5 : 12];
    case 'O': // setFleetBreakoutBox(x0, y0, x1, y1)
      return [Math.round(args[0]), Math.round(args[1]), Math.round(args[2]), Math.round(args[3])];
    case 'V': // commandFleetEvadeSkill() (legacy)
    case 'J': // commandFleetForceAheadFour() (legacy)
    case 'M': // commandFleetBarrageSkill() (legacy)
    case 'H': // V4.1 commandFleetFocusPin() (Q 电磁急停)
    case 'R': // V4.1 commandFleetOverpressure() (E 超压注液)
    case 'Y': // legacy alias
    case 'Z': // V4.1 commandFleetCloudCage() (Space 舍身铸云)
      return [];
    default:
      return args || [];
  }
}

export function applyReplayAction(world, action) {
  const code = action[1];
  switch (code) {
    case 'B':
      return setDropletKillBox(world, action[2], action[3], action[4], action[5], false);
    case 'N':
      return queueDropletKillBox(world, action[2], action[3], action[4], action[5]);
    case 'Q':
      return quickInterceptAt(world, action[2], action[3]);
    case 'S':
      return commandDropletSnapSkill(world);
    case 'D':
      return commandDropletDragonSkill(world);
    case 'F':
      return commandDropletFlareSkill(world);
    case 'L':
      return selectFleetByBox(world, action[2], action[3], action[4], action[5]);
    case 'C':
      return commandFleetScatter(world, action[2], action[3], action[4]);
    case 'P':
      return commandFleetDeepSea(world, action[2]);
    case 'A':
      return commandFleetAheadFour(world, action[2]);
    case 'I':
      return commandFleetIntercept(world, action[2]);
    case 'X':
      return commandFleetAbandonDecoy(world, action[2]);
    case 'G':
      return commandFleetGlobalScatter(world, action[2]);
    case 'K':
      return commandFleetAutoRailgun(world);
    case 'U':
      return commandFleetQuickDeepSeaAt(world, action[2], action[3]);
    case 'W':
      return commandFleetRegionPush(world, action[2], action[3], action[4], action[5]);
    case 'T':
      return commandFleetToggleMode(world, Boolean(action[2]), action[3]);
    case 'O':
      return setFleetBreakoutBox(world, action[2], action[3], action[4], action[5], false);
    case 'V':
      return commandFleetEvadeSkill(world);
    case 'M':
      return commandFleetBarrageSkill(world);
    case 'J':
      return commandFleetForceAheadFour(world);
    case 'H':
      return commandFleetFocusPin(world);
    case 'R':
      return commandFleetOverpressure(world);
    case 'Y':
      return commandFleetFeintBeacon(world);
    case 'Z':
      return commandFleetCloudCage(world);
    default:
      return false;
  }
}

// Execute a live player command using identical sanitized args AND record it at world.tick!
export function dispatchPlayerAction(world, recorder, code, ...rawArgs) {
  const clean = sanitizeActionArgs(code, rawArgs);
  const entry = [world.tick, code, ...clean];
  const res = applyReplayAction(world, entry);
  if (recorder && res !== false) {
    recorder.actions.push(entry);
  }
  return res;
}

export function finalizeReplayRecord(recorder, summary, meta = {}) {
  const ts = meta.createdAt || Date.now();
  const id = meta.id || `rep_${ts.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    v: 1,
    engineVer: meta.engineVer || ENGINE_VER,
    id,
    featured: Boolean(meta.featured),
    title: meta.title || '',
    titleEn: meta.titleEn || '',
    note: meta.note || '',
    noteEn: meta.noteEn || '',
    author: meta.author || '',
    createdAt: ts,
    seed: summary.seedCode || recorder.seed,
    playerSide: summary.playerSide || recorder.playerSide,
    difficulty: summary.difficulty || recorder.difficulty,
    totalTicks: Math.max(1, (summary.elapsedSec || 1) * 60),
    exactTicks: meta.exactTicks || 0,
    summary: {
      rank: summary.rank,
      score: summary.score,
      scoreVersion: summary.scoreVersion,
      destroyed: summary.destroyed,
      escaped: summary.escaped,
      overGEscaped: summary.overGEscaped || 0,
      elapsedSec: summary.elapsedSec,
      spearCuts: summary.spearCuts || 0,
      deepSeaKills: summary.deepSeaKills || 0,
      maxChain: summary.maxChain || 0,
      totalDistance: summary.totalDistance || 0,
      avgDistPerKill: summary.avgDistPerKill || 0,
      distanceBonus: summary.distanceBonus || 0,
    },
    actions: recorder.actions.slice(),
  };
}

// =========================================================================
// Compact URL-Safe Share Codec (DDR1:<base64url>) + JSON File Import/Export
// =========================================================================

function toBase64Url(str) {
  if (typeof TextEncoder !== 'undefined' && typeof btoa !== 'undefined') {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64url');
  }
  return '';
}

function fromBase64Url(b64) {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  if (typeof TextDecoder !== 'undefined' && typeof atob !== 'undefined') {
    const bin = atob(norm + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(norm + pad, 'base64').toString('utf8');
  }
  return '';
}

export function encodeReplayToShareCode(rec) {
  const sm = rec.summary ? { ...rec.summary } : {};
  if (
    sm.overGEscaped === undefined &&
    Number.isInteger(sm.destroyed) &&
    Number.isInteger(sm.escaped)
  ) {
    const rem = 2000 - sm.destroyed - sm.escaped;
    if (rem >= 0 && rem <= 10) sm.overGEscaped = rem;
  }
  const ev = rec.engineVer || (rec.featured ? ENGINE_VER : '');
  const payload = {
    v: 1,
    ...(ev ? { ev } : {}),
    ...(rec.legacyHud4 ? { hud4: true } : {}),
    t: rec.title || '',
    te: rec.titleEn || '',
    a: rec.author || '',
    s: rec.seed,
    p: rec.playerSide === 'fleet' ? 'f' : 'd',
    d: rec.difficulty === 'easy' ? 'e' : rec.difficulty === 'hard' ? 'h' : 'n',
    k: rec.exactTicks || rec.totalTicks || 18000,
    sm,
    ac: rec.actions || [],
  };
  return `DDR1:${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeReplayInput(rawText) {
  if (!rawText || typeof rawText !== 'string') return null;
  let txt = rawText.trim();
  // Extract from URL hash (#replay=DDR1:...) if user pasted a full URL
  const hashMatch = txt.match(/[#&?]replay=([A-Za-z0-9:_-]+)/);
  if (hashMatch) txt = hashMatch[1];

  try {
    if (txt.startsWith('DDR1:')) {
      const jsonStr = fromBase64Url(txt.slice(5));
      const p = JSON.parse(jsonStr);
      if (!p || !p.s || !Array.isArray(p.ac)) return null;
      return {
        v: 1,
        legacyHud4: p.hud4 === true,
        engineVer: typeof p.ev === 'string' ? p.ev.slice(0, 12) : '',
        id: `imp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        featured: false,
        title: p.t || '',
        titleEn: p.te || '',
        author: p.a || '',
        createdAt: Date.now(),
        seed: String(p.s).toUpperCase().slice(0, 12),
        playerSide: p.p === 'f' ? 'fleet' : 'droplet',
        difficulty: p.d === 'e' ? 'easy' : p.d === 'h' ? 'hard' : 'normal',
        totalTicks: Number(p.k) || 18000,
        exactTicks: Number(p.k) || 18000,
        summary: p.sm || {},
        actions: p.ac,
      };
    }
    const obj = JSON.parse(txt);
    if (!obj || !obj.seed || !Array.isArray(obj.actions)) return null;
    return {
      v: 1,
      engineVer: typeof obj.engineVer === 'string' ? obj.engineVer.slice(0, 12) : '',
      id: obj.id || `imp_${Date.now().toString(36)}`,
      featured: false,
      title: obj.title || '',
      titleEn: obj.titleEn || '',
      note: obj.note || '',
      noteEn: obj.noteEn || '',
      author: obj.author || '',
      createdAt: obj.createdAt || Date.now(),
      seed: String(obj.seed).toUpperCase().slice(0, 12),
      playerSide: obj.playerSide === 'fleet' ? 'fleet' : 'droplet',
      difficulty: obj.difficulty === 'easy' || obj.difficulty === 'hard' ? obj.difficulty : 'normal',
      totalTicks: Number(obj.totalTicks) || Number(obj.exactTicks) || 18000,
      exactTicks: Number(obj.exactTicks) || Number(obj.totalTicks) || 18000,
      summary: obj.summary || {},
      actions: obj.actions,
    };
  } catch {
    return null;
  }
}

export function loadSavedBattles(platform) {
  const list = platform.getStorage(REPLAY_STORAGE_KEY, []);
  return Array.isArray(list) ? list : [];
}

export function saveBattleRecord(platform, rec, report = null) {
  if (!rec || rec.featured) return loadSavedBattles(platform);
  const next = loadSavedBattles(platform).filter(Boolean);
  // DDR1 has no persistent id. Re-importing the same commands should
  // neither evict another battle nor replace personal metadata.
  if (rec._source) {
    const key = recordingKey(rec);
    if (next.some(r => r.seed === rec.seed && r.engineVer === rec.engineVer && recordingKey(r) === key)) return next;
    if (next.some(r => r.id === rec.id)) rec.id = 'imp_' + Date.now().toString(36);
  }
  const index = next.findIndex(r => r.id === rec.id);
  if (index < 0) next.unshift(rec);
  else next[index] = rec;
  const evicted = next.splice(REPLAY_MAX_SAVED).map(r => r.id);
  if (!platform.setStorage(REPLAY_STORAGE_KEY, next)) return null;
  updateBattleReports(rec, report, evicted);
  return next;
}

export function deleteBattleRecord(platform, id) {
  const next = loadSavedBattles(platform).filter((r) => r && r.id !== id);
  if (platform.setStorage(REPLAY_STORAGE_KEY, next)) updateBattleReports(null, null, [id]);
  return next;
}
