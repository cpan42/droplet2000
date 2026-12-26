import { newId } from './timeline.js';
import { isPrivacyOptOutEnabled, timeline, transmitMetric } from './dailyApi.js';

const playerChoice = 'dd_link_choice_v1';
const playerStorage = 'dd_link_id_v1';
const playerTTL = 90 * 86400000;

// No identifier in the regular metric queue. Recheck the choice immediately
// before each independent beacon, including when a tab resumes from bfcache.
export function createPlayerHistory(store, policy, allowed, send, now = Date.now, unlink = () => {}) {
  let page, current, ordinal, game, linked = false, disabled = false;
  const blocked = () => !policy || disabled || !allowed();
  const choice = () => store.getStorage(playerChoice);
  // A default is not a saved choice. A later EU visit still needs consent.
  function mode() {
    if (blocked()) return;
    const saved = choice();
    if (saved === true) return 'explicit';
    if (saved == null && policy === 'auto') return 'auto';
  }
  const enabled = () => !!mode();
  function reset() {
    // Once a session has a link, later rows would still be reachable through
    // that link even without another player beacon. Stop the linked trace too.
    if (linked) unlink();
    linked = false;
    page = current = game = undefined;
    ordinal = 0;
  }
  function read() {
    if (!enabled()) return;
    const b = store.getStorage(playerStorage);
    if (b && Number.isSafeInteger(b.born) && b.born <= now() && now()-b.born < playerTTL &&
        typeof b.id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(b.id)) return b;
  }
  function sync() {
    const b = read();
    if (!b || current?.id !== b.id || current.born !== b.born) reset();
  }
  function emit(fields) {
    sync();
    if (!page) return;
    const basis = mode();
    if (basis) send({ event:'player', player_id:current.id, born:current.born,
      ...(basis === 'auto' ? { automatic:true } : { consent:true }), page, ordinal, ...fields });
  }
  function open(sid) {
    sync();
    if (page || !enabled()) return;
    let b = read();
    if (!b) {
      const { id } = newId();
      if (!id || !store.setStorage(playerStorage, { id, born:now() })) return;
      b = read();
    }
    if (!b) return;
    page = newId().id;
    if (!page) return;
    linked = !!sid;
    current = b;
    ordinal = 0;
    emit({ sid });
  }
  function snapshot(outcome, result) {
    if (!game) return;
    const seconds = Math.min(86400,Math.max(0,Math.floor((now() - game.at) / 1000)));
    if (outcome === 'playing' && seconds - game.last < 25) return;
    game.last = seconds;
    emit({ side:game.side, mode:game.mode, seconds, outcome, rank:result?.rank,
      score:result?.score, escaped:result?.escaped });
  }
  return {
    blocked, enabled, sync, open,
    ask: () => !blocked() && policy === 'ask' && choice() == null,
    set(on) {
      reset();
      disabled = !store.setStorage(playerChoice, on);
      if (!on || disabled) store.removeStorage(playerStorage);
      if (on) open();
    },
    start(side, mode) {
      open();
      if (!page) return;
      ordinal++;
      game = { side, mode, at:now(), last:-25 };
      snapshot('playing');
    },
    sample() { snapshot('playing'); },
    end(reason, result) { snapshot(reason, result); game = undefined; },
  };
}

export function bindPlayerHistory(store, $) {
  const policy = document.documentElement.dataset.player;
  if (!['ask','auto'].includes(policy)) return null;
  const history = createPlayerHistory(store, policy, () => !isPrivacyOptOutEnabled(), transmitMetric, Date.now, timeline.stop);
  $('player-pref').hidden = false;
  const dialog = $('player-choice');
  const opt = $('player-opt');
  function sync() {
    history.sync();
    opt.checked = history.enabled();
    opt.disabled = history.blocked();
    if (dialog.open && !history.ask()) dialog.close();
  }
  function choose(on) {
    history.set(on);
    if (dialog.open) dialog.close();
    sync();
  }
  opt.onchange = () => choose(opt.checked);
  $('player-no').onclick = () => choose(false);
  $('player-yes').onclick = () => choose(true);
  dialog.oncancel = () => choose(false);
  window.addEventListener('storage', sync);
  window.addEventListener('pageshow', sync);
  function open() {
    if (document.hidden) {
      document.addEventListener('visibilitychange', open, { once:true });
      return;
    }
    sync();
    if (history.ask()) dialog.showModal?.();
    else history.open(timeline.pageId);
  }
  sync();
  return {
    ...history, open,
    get promptOpen() { return dialog.open; },
    localize(lang) {
      const en = lang === 'en';
      const intro = policy === 'auto' ? (en ? 'On by default. ' : '默认开启，可随时关闭。') : '';
      const help = intro + (en
        ? 'A random ID on this browser links visits, match times, results and available 7-day session logs to study how players learn. The ID renews after 90 days and old summaries expire. Optional. Turn off in Settings to stop linking and clear the local ID.'
        : '在本浏览器保存随机编号，关联访问、对局时长、战绩和可用的 7 天会话明细，用于了解玩家如何学习。编号每 90 天更新，旧摘要到期清除。关闭不影响游戏，并会清除本机编号。');
      $('player-label').querySelector('span').textContent = en ? 'Link visits on this browser' : '关联本浏览器的多次访问';
      $('player-help').textContent = $('player-note').textContent = help;
      $('t-about-priv-body').textContent += ' ' + help;
      $('player-title').textContent = en ? 'Allow linking your visits?' : '允许关联多次访问吗？';
      $('player-no').textContent = en ? 'Decline' : '不同意';
      $('player-yes').textContent = en ? 'Allow' : '同意';
    },
  };
}
