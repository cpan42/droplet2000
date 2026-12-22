import { getTurnstileSitekey, isDailyOnlineEnabled } from '../core/dailyApi.js';

// Each submission owns one widget and one single-use token. Invisible mode is
// configured on the Cloudflare widget, independent of the client appearance.
export async function acquireTurnstileToken(slot, action) {
  const sitekey = getTurnstileSitekey();
  if (!sitekey || !isDailyOnlineEnabled() || !slot) return '';

  if (!window.turnstile?.render) {
    const script = document.createElement('script');
    script.src = window.__TURNSTILE_URL__;
    let timer;
    await new Promise(resolve => {
      timer = setTimeout(resolve, 9000);
      script.onload = script.onerror = resolve;
      document.head.appendChild(script);
    });
    clearTimeout(timer);
    script.remove();
  }
  const api = window.turnstile;
  if (!api?.render) return '';

  const mount = document.createElement('div');
  slot.appendChild(mount);
  let widgetId, timer;
  try {
    return await new Promise(resolve => {
      const fail = () => resolve('');
      timer = setTimeout(fail, 15000);
      widgetId = api.render(mount, {
        sitekey,
        action,
        theme: 'dark',
        appearance: 'interaction-only',
        retry: 'never',
        'response-field': false,
        callback: token => resolve(token || ''),
        'expired-callback': fail,
        'timeout-callback': fail,
        'error-callback'() {
          fail();
          return true;
        },
      });
    });
  } catch {
    return '';
  } finally {
    clearTimeout(timer);
    try {
      if (widgetId != null) api.remove(widgetId);
    } catch {
      // The widget may already have been detached during navigation.
    }
    mount.remove();
  }
}
