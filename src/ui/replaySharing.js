import { platform } from '../core/platform.js';
import { encodeReplayToShareCode, saveBattleRecord } from '../core/replay.js';
import {
  isDailyOnlineEnabled,
  getOrCreateDailyNickname,
  shareReplayOnline,
  buildShareShortUrl,
} from '../core/dailyApi.js';

// Keep the file export, offline share code and online short link on the same path.
export function createReplaySharing({ t, showToast, announceMilestone, acquisition }) {
  function replayCopyResult(ok, success, failure = t.t('copyFailed')) {
    if (!ok) return showToast(failure);
    acquisition.share();
    const award = announceMilestone('signal', Date.now());
    showToast(award ? (t.lang === 'en' ? 'Copied · ' : '已复制 · ') + award : success);
  }

  async function copyShareShortUrl(shareCode) {
    const url = buildShareShortUrl(shareCode);
    const ok = await platform.copyText(url);
    replayCopyResult(ok, t.t('dailyShareLinkCopied', { url }));
    return ok;
  }

  async function shareReplayRecord(rec, triggerBtn = null) {
    if (!rec) return;
    // The short-link API requires at least one command. An idle match can still replay by seed.
    if (!isDailyOnlineEnabled() || !rec.actions?.length) {
      const code = encodeReplayToShareCode(rec);
      const isHttp = typeof window !== 'undefined' && /^https?:/i.test(window.location.protocol);
      const text = isHttp ? `${platform.gameShareBase()}#replay=${code}` : code;
      const ok = await platform.copyText(text);
      replayCopyResult(ok, t.t(isHttp ? 'replaySharedToast' : 'replayCodeCopied'));
      return ok;
    }

    if (rec.shareCode) {
      return copyShareShortUrl(rec.shareCode);
    }

    const prevLabel = triggerBtn ? triggerBtn.textContent : '';
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = t.t('dailySharingLink');
    }
    try {
      const replayDdr1 = encodeReplayToShareCode(rec);
      const res = await shareReplayOnline(platform, {
        replayDdr1,
        nickname: getOrCreateDailyNickname(platform),
      });
      rec.shareCode = res.shareCode;
      if (!rec.featured) {
        saveBattleRecord(platform, rec);
      }
      const url = res.url || buildShareShortUrl(res.shareCode);
      const ok = await platform.copyText(url);
      replayCopyResult(ok, t.t('dailyShareLinkCopied', { url }), t.t('dailyShareLinkReady', { url }));
      return ok;
    } catch (err) {
      showToast(t.t('dailyShareErr', { err: err?.message || 'error' }));
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = prevLabel;
      }
    }
  }

  function exportReplayFile(rec) {
    try {
      const blob = new Blob([JSON.stringify(rec)], { type: 'application/json;charset=utf-8' });
      const ok = platform.downloadBlob(blob, `doomsday-replay-${rec.seed}-${rec.summary?.rank || 'S'}.json`);
      showToast(t.t(ok ? 'replayExportedToast' : 'exportFailed'));
    } catch {
      showToast(t.t('exportFailed'));
    }
  }

  return { copyShareShortUrl, shareReplayRecord, exportReplayFile };
}
