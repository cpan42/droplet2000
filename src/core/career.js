// Personal results are independent of the 24 recent replays. Copy and ranking
// awards use separate signals and never create personal battle records.
import { HERO_SHIP_DEFS } from './names.js';
import { utcDateKey, prevUtcDateKey } from './rng.js';

const CAREER_KEY = 'dd_career_v1';
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function dailyKeyFromSeed(seedCode) {
  const m = /^D-(\d{4})(\d{2})(\d{2})$/.exec(String(seedCode || ''));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

export function summarizeDailyStreak(days, todayKey = utcDateKey()) {
  const clean = [...new Set((Array.isArray(days) ? days : []).filter(d => ISO_DAY_RE.test(d)))].sort();
  const set = new Set(clean);
  const completedToday = set.has(todayKey);
  const yesterdayKey = prevUtcDateKey(todayKey);

  let current = 0;
  let cursor = completedToday ? todayKey : (set.has(yesterdayKey) ? yesterdayKey : null);
  while (cursor && set.has(cursor)) {
    current++;
    cursor = prevUtcDateKey(cursor);
  }

  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of clean) {
    run = prev && prevUtcDateKey(day) === prev ? run + 1 : 1;
    if (run > best) best = run;
    prev = day;
  }

  const week = [];
  let w = todayKey;
  for (let i = 0; i < 7; i++) {
    week.unshift({ day: w, done: set.has(w), isToday: i === 0 });
    w = prevUtcDateKey(w);
  }
  return { completedToday, current, best, total: clean.length, week };
}

export function readDailyStreak(store, todayKey = utcDateKey()) {
  return summarizeDailyStreak(readCareer(store).dailyDays, todayKey);
}
export const medals = [
  ['contact', 'both', '黑暗战役', 'Dark Battle', '完成第一场战役', 'Finish your first battle', () => true],
  ['mirror', 'both', '两个世界', 'Two Worlds', '两个阵营各完成一局', 'Finish a battle on each side', (_, p) => p.droplet && p.fleet],
  ['orbit', 'both', '同一个宇宙', 'One Universe', '首次完成今日竞技场对局', 'Finish your first Daily Arena match', s => s.mode === 'daily'],
  ['echo', 'both', '回声', 'Echo', '打破任一阵营的突围或拦截纪录', 'Beat either side’s escape record', s => s.improved],
  ['signal', 'both', '向宇宙广播', 'Cosmic Broadcast', '首次复制录像链接或分享码', 'Copy a replay link or code for the first time', null],
  ['hall', 'ultimate', '星海留名', 'Written in the Stars', '任一阵营的认证战绩入围历史 20 强', 'Reach the verified All-Time Top 20 on either side', null],
  ['postman', 'droplet', '邮差', 'The Postman', '在同一手动猎杀框连续穿刺 100 艘', 'Chain 100 hits in one manual zone', s => s.postman],
  ['angle', 'droplet', '锐角转向', 'Acute Turn', '一局成功发动 10 次锐角穿刺', 'Use Apex Snap 10 times in one battle', s => s.commands.S >= 10],
  ['dragon', 'droplet', '银光巨龙', 'Silver Dragon', '银光巨龙期间引发连锁爆破', 'Trigger a chain blast during Silver Dragon', s => s.dragonBlast],
  ['light', 'droplet', '深海之光', 'Deep Light', '击毁 10 艘注液中的战舰', 'Destroy 10 ships during infusion', s => s.deepSeaKills >= 10],
  ['spear', 'droplet', '最后一刻', 'Last Instant', '截获一艘载人前进四战舰', 'Intercept a crewed ship at Ahead Four', s => s.intercepted],
  ['tear', 'droplet', '水滴的眼泪', 'A Single Tear', '恰好 2 艘载人战舰逃脱', 'Allow exactly 2 crewed ships to escape', s => s.escaped === 2],
  ['zero', 'droplet', '绝对零度', 'Absolute Zero', '全歼 2,000 艘战舰', 'Destroy all 2,000 ships', s => s.destroyed === 2000, true],
  ['ahead', 'fleet', '自然选择，前进四！', 'Natural Selection, Ahead Four!', '掩护首艘载人战舰突围', 'Get a crewed ship through the ring', s => s.escaped >= 1],
  ['spark', 'fleet', '文明的火种', 'Embers of Civilization', '至少 3 艘战舰成功突围', 'Save at least 3 ships', s => s.escaped >= 3],
  ['cloud', 'fleet', '舍身铸云', 'A Cloud of Steel', '成功发动舍身铸云', 'Activate the fleet’s sacrificial cloud', s => s.commands.Z >= 1],
  ['beacon', 'fleet', '灯塔', 'Beacon', '掩护一艘名舰突围', 'Save a named flagship', s => s.heroEscaped >= 1],
  ['earth', 'fleet', '星舰地球', 'Starship Earth', '单局突围 120 艘或以上', 'Save at least 120 ships', s => s.escaped >= 120],
  ['dawn', 'fleet', '改写历史', 'Rewrite History', '单局突围 200 艘或以上', 'Save at least 200 ships', s => s.escaped >= 200],
  ['twinLights', 'fleet', '两点微光', 'Twin Lights', '同局护送量子号和青铜时代号载人突围', 'Save Quantum and Bronze Age with their crews in one battle', s => s.survivorPair],
  ['firstTruth', 'fleet', '最早的真相', 'First to Know', '同局护送北方号和万年鲲鹏号载人突围', 'Save Northern and Eternal Roc with their crews in one battle',
    s => s.savedFlagships?.includes('northern') && s.savedFlagships.includes('kunpeng')],
  ['noSacrifice', 'fleet', '无需牺牲', 'No Sacrifice', '护送爱因斯坦号载人突围', 'Save Einstein with its crew', s => s.savedFlagships?.includes('einstein')],
  ['lastLight', 'fleet', '孤灯不灭', 'The Last Light', '护送方舟号载人突围', 'Save Ark with its crew', s => s.savedFlagships?.includes('ark')],
  ['sixStars', 'fleet', '群星闪耀时', 'When the Stars Shine', '同局护送全部 6 艘名舰载人突围', 'Save all six flagships with their crews in one battle', s => s.savedFlagships?.length === HERO_SHIP_DEFS.length],
];

// Retired medals can appear in old reports, but never count toward current progress.
export const medalHistory = [
  ...medals,
  ['lone', 'legacy', '幸存者', 'Sole Survivor', '仅有 1 艘载人战舰突围', 'Finish with exactly 1 crewed ship saved'],
];

export function readCareer(store) {
  const data = store.getStorage(CAREER_KEY, null);
  const profile = { awards: {}, dailyDays: [] };
  for (const [id] of medalHistory) {
    const date = data?.awards?.[id];
    if (Number.isSafeInteger(date) && date > 0 && date < 8640000000000000) profile.awards[id] = date;
  }
  for (const side of ['droplet', 'fleet']) {
    const record = data?.[side];
    if (Number.isInteger(record?.escaped) && record.escaped >= 0 && record.escaped <= 2000 &&
        Number.isFinite(record.score) && typeof record.seed === 'string' &&
        Number.isSafeInteger(record.date) && typeof record.rank === 'string') profile[side] = record;
  }
  // Older profiles retain a best result but have no match counter.
  profile.fleetGames = Number.isSafeInteger(data?.fleetGames) && data.fleetGames >= 0
    ? data.fleetGames : Number(!!profile.fleet);
  if (Array.isArray(data?.dailyDays)) {
    profile.dailyDays = [...new Set(data.dailyDays.filter(d => typeof d === 'string' && ISO_DAY_RE.test(d)))].sort().slice(-400);
  }
  return profile;
}

// A copy counts only after clipboard success. The arena supplies the first
// confirmed Hall of Fame timestamp, including qualifications while offline.
export function recordMilestone(store, id, date) {
  if (!['signal', 'hall'].includes(id) || !Number.isSafeInteger(date) || date < 1 || date >= 8640000000000000) return false;
  const profile = readCareer(store);
  if (profile.awards[id]) return false;
  profile.awards[id] = date;
  return store.setStorage(CAREER_KEY, profile);
}

export function recordCareer(store, summary, record, mode, moments) {
  const side = summary.playerSide;
  if (!record || record.featured || !['droplet', 'fleet'].includes(side) ||
      summary.seedCode === 'TUT-01' || summary.destroyed + summary.escaped + summary.overGEscaped !== summary.totalShips) return null;
  const profile = readCareer(store);
  if (side === 'fleet') profile.fleetGames++;
  const old = profile[side];
  const delta = old ? (summary.escaped - old.escaped) * (side === 'fleet' ? 1 : -1) : 0;
  const status = !old ? 'first' : delta > 0 ? 'better' : delta === 0 ? 'tie' : 'behind';
  if (!old || delta > 0 || (delta === 0 && ((summary.scoreVersion ?? 1) > (old.scoreVersion ?? 1) || summary.score > old.score))) {
    profile[side] = { escaped: summary.escaped, score: summary.score, scoreVersion: summary.scoreVersion, rank: summary.rank,
      seed: summary.seedCode, date: record.createdAt, mode };
  }
  if (mode === 'daily') {
    const dayKey = dailyKeyFromSeed(summary.seedCode) || utcDateKey(record.createdAt);
    if (dayKey && !profile.dailyDays.includes(dayKey)) {
      profile.dailyDays = [...profile.dailyDays, dayKey].sort().slice(-400);
    }
  }
  const commands = {};
  for (const [, code] of record.actions) commands[code] = (commands[code] || 0) + 1;
  const result = { ...summary, commands, mode, improved: delta > 0,
    postman: moments.postman, dragonBlast: moments.dragonBlast, intercepted: !!moments.intercept };
  const earned = [];
  for (const [id, faction, , , , , meets] of medals) {
    if (!meets || profile.awards[id] || (faction !== 'both' && faction !== side) || !meets(result, profile)) continue;
    profile.awards[id] = record.createdAt;
    earned.push(id);
  }
  if (!store.setStorage(CAREER_KEY, profile)) return { status: 'unavailable', earned: [] };
  return { status, earned, delta, best: profile[side] };
}
