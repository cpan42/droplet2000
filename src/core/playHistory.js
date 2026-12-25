// Only v1 counters indicate explicit consent. Never import career,
// arena, training or first-guide records, or send a counter, date or ID.
export const playHistoryKey = 'dd_play_history_v1';
// Keep automatic counters separate so an ask-only page never reads them.
const autoKey = 'dd_play_auto_v1';
const emptyHistory = () => ({ starts:0, days:0, last:0, streak:0, sides:0, flags:0 });
const historyBand = (n, cuts) => cuts.filter(c => n >= c).length;
const experienceBand = n => historyBand(n, [1, 3, 10, 30]);
const firstGoals = ['drag','skill','trio','triple','finish','high','sss','both'];

export function createPlayHistory(store, allowed, send, discard, now = Date.now,
    policy = globalThis.document?.documentElement?.dataset?.learning) {
  let page, game, reportedDays = false;
  let key = playHistoryKey, disabled = false;
  const blocked = () => policy === 'off' || !allowed();
  const automatic = policy === 'auto';
  const undecided = () => !blocked() && !disabled && store.getStorage(playHistoryKey) == null;
  const firstAuto = automatic && undecided() && store.getStorage(autoKey) == null;
  if (firstAuto) store.setStorage(autoKey, emptyHistory());

  function read() {
    if (blocked() || disabled) return;
    const choice = store.getStorage(playHistoryKey);
    key = choice == null && automatic ? autoKey : playHistoryKey;
    const h = key === autoKey ? store.getStorage(autoKey) : choice;
    if (h && [h.starts,h.days,h.last,h.streak,h.sides,h.flags].every(n => Number.isSafeInteger(n) && n >= 0) &&
        h.streak <= h.days && h.days <= h.starts && h.sides <= 3 && h.flags < 256) return h;
  }
  function stop() {
    page = game = undefined;
    discard();
  }
  function report(key, minute) {
    send({ event:'experience', key, minute });
  }
  function mark(goal) {
    if (game.seen.has(goal)) return;
    game.seen.add(goal);
    const h = read();
    if (!h) return stop();
    const bit = 1 << firstGoals.indexOf(goal);
    if (!(h.flags & bit)) {
      h.flags |= bit;
      if (!store.setStorage(key, h)) return stop();
      report('first:' + goal + ':' + game.band, game.minute);
    }
    if (goal !== 'both') report(game.prefix + goal, game.minute);
  }
  return {
    blocked,
    notice() {
      if (undecided()) return automatic ? firstAuto && read() && 'auto' : 'ask';
    },
    enabled: () => !!read(),
    sync() { if (!read()) stop(); },
    set(on) {
      if (!on) {
        stop();
        // Persist a refusal across reloads and region changes. Even when
        // storage becomes unavailable, suppress this document immediately.
        disabled = !store.setStorage(playHistoryKey, false);
        if (disabled) store.removeStorage(playHistoryKey);
        store.removeStorage(autoKey);
      } else if (!blocked() && !read() && store.setStorage(playHistoryKey, emptyHistory())) {
        disabled = false;
        store.removeStorage(autoKey);
      }
    },
    // Capture only at an actual arrival. Enabling during play is not a new visit.
    open(minute) {
      const h = read();
      if (!h) return;
      page = { minute, band:experienceBand(h.starts), level:0 };
      report('v:' + page.band + ':0', minute);
      return page.band;
    },
    stage(stage) {
      if (!page) return;
      const target = { start:1, active:2, late:2, engaged:3, span:3, multi:4 }[stage];
      if (!(target > page.level)) return;
      if (!read()) return stop();
      while (page.level < target) report('v:' + page.band + ':' + ++page.level, page.minute);
    },
    start(side) {
      game = undefined;
      const h = read();
      if (!h) return;
      const minute = Math.floor(now() / 60000);
      const day = Math.floor(minute / 1440);
      const gap = h.starts ? Math.max(0, day - h.last) : -1;
      const band = experienceBand(h.starts++);
      if (gap !== 0) {
        h.days++;
        h.last = day;
        h.streak = gap === 1 ? h.streak + 1 : 1;
      }
      h.sides |= side === 'droplet' ? 1 : 2;
      if (!store.setStorage(key, h)) return stop();
      game = { minute, band, prefix:'m:' + side[0] + ':' + band + ':', seen:new Set(), active:false };
      report(game.prefix + 'start', minute);
      if (!reportedDays) {
        reportedDays = true;
        report('days:' + historyBand(h.days, [2,3,7,14]), minute);
        report('gap:' + historyBand(gap, [0,1,2,8,31]), minute);
        report('streak:' + historyBand(h.streak, [2,3,4,7]), minute);
      }
      if (h.sides === 3) mark('both');
    },
    command(world, kind, code, skills) {
      if (!game) return;
      if (!game.active) {
        if (!read()) return stop();
        game.active = true;
        report(game.prefix + 'order', game.minute);
      }
      if (kind === 'drag') mark('drag');
      if (kind === 'skill') {
        mark('skill');
        if (game && skills.size === 3) mark('trio');
      }
      if (game && code === 'O' && !game.seen.has('triple') &&
          world.fleetState.breakoutBoxes.filter(b => !b.isAuto).length >= 3) mark('triple');
    },
    finish(rank) {
      if (!game) return;
      mark('finish');
      if (game?.active) report(game.prefix + 'active', game.minute);
      if (game && (rank === 'S' || rank === 'SSS')) mark('high');
      if (game && rank === 'SSS') mark('sss');
      game = undefined;
    },
  };
}

export function bindPlayHistory(playHistory, $) {
  const opt = $('history-opt'), notice = $('history-choice');
  const yes = $('history-yes'), no = $('history-no');
  const auto = playHistory.notice() === 'auto';
  let dismissed = false;
  function syncHistory() {
    playHistory.sync();
    opt.checked = playHistory.enabled();
    opt.disabled = playHistory.blocked();
    notice.hidden = dismissed || !playHistory.notice();
  }
  function choose(on) {
    playHistory.set(on);
    syncHistory();
  }
  $('history-pref').hidden = false;
  opt.addEventListener('change', () => choose(opt.checked));
  no.addEventListener('click', () => choose(false));
  yes.addEventListener('click', () => {
    if (auto) {
      dismissed = true; // Dismissing a notice is never explicit consent.
      syncHistory();
    } else choose(true);
  });
  $('history-details').addEventListener('click', () => $('btn-mix').click());
  window.addEventListener('storage', e => {
    if (!e.key || e.key === playHistoryKey || e.key === autoKey) syncHistory();
  });
  window.addEventListener('pageshow', syncHistory);
  syncHistory();
  return lang => {
    const en = lang === 'en';
    $('history-prompt').textContent = auto
      ? (en ? 'Learning stats are on to help improve training.' : '已开启成长统计，用于改进教学。')
      : (en ? 'Store play stats locally and share grouped results to improve training?' : '允许本机记录游玩数据并分享分组统计，改进教学吗？');
    $('history-details').textContent = en ? 'Settings' : '设置';
    no.textContent = auto ? (en ? 'Turn off' : '关闭') : (en ? 'Decline' : '不同意');
    yes.textContent = auto ? (en ? 'Dismiss' : '知道了') : (en ? 'Allow' : '同意');
  };
}
