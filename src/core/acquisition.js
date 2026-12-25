import { createFirstMatch } from './firstMatch.js';
import { externalSite, promotionChannel, referralSource } from './attribution.js';
import { timeline, isDailyOnlineEnabled, isPrivacyOptOutEnabled, sendGameplayMetric } from './dailyApi.js';

// One in-memory funnel per interactive homepage load. No persisted visitor identifier.
export function createAcquisition(store, history) {
  let visit;
  let starts = 0;
  let finished = false;
  let shared = false;
  let source, site, promotion;
  if (isDailyOnlineEnabled()) {
    try {
      const url = new URL(window.location.href);
      const tags = [...url.searchParams.keys()].filter(key => /^(source$|utm_)/i.test(key));
      if (!isPrivacyOptOutEnabled()) {
        const keys = tags.filter(key => key.toLowerCase() === 'source');
        if (keys.length === 1) promotion = promotionChannel(url.searchParams.get(keys[0]));
        const ref = document.referrer;
        source = referralSource(url.hostname, ref);
        if (source === 'external') site = externalSite(new URL(ref).hostname.replace(/\.$/, ''));
      }
      // Also strip ambiguous labels and legacy UTM fields, even on opted-out pages.
      if (tags.length) {
        for (const key of tags) url.searchParams.delete(key);
        window.history.replaceState(window.history.state, '', url.href);
      }
    } catch { /* URL cleanup must never block boot. */ }
  }

  function current() {
    return isPrivacyOptOutEnabled() ? undefined : visit;
  }

  const first = store && createFirstMatch(store, current, site, history, promotion);
  return {
    first,
    open(lang, mobile) {
      if (visit || !source || isPrivacyOptOutEnabled()) return;
      if (document.visibilityState === 'hidden') {
        document.addEventListener('visibilitychange', () => this.open(lang, mobile), { once: true });
        return;
      }
      visit = { source, minute: Math.floor(Date.now() / 60000), lang, mobile };
      const experience = history?.open(visit.minute);
      const cohort = first?.open();
      const marked = document.documentElement?.hasAttribute('data-timeline');
      if (marked) timeline.enable(visit, cohort, experience);
      sendGameplayMetric({ event: 'title_view', visit, detail: marked ? timeline.method : 'unmarked' });
    },
    current,
    start(side) {
      first?.start(side);
      starts++;
      return current() && { ...visit, order: Math.min(starts, 3) };
    },
    finish() {
      if (starts !== 1 || finished) return;
      finished = true;
      first?.finish();
      return current();
    },
    share() {
      if (shared || !current()) return;
      shared = true;
      sendGameplayMetric({ event: 'share_success', visit });
    },
  };
}
