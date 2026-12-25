// Thin cross-platform adapter (Web / iOS & Android WebView / WeChat Mini Game ready)

const isWeChatMiniGame = typeof wx !== 'undefined' && typeof wx.getSystemInfoSync === 'function';
const isBrowser = typeof window !== 'undefined' && typeof document !== 'undefined';

export const platform = {
  isWeChatMiniGame,
  isBrowser,

  getStorage(key, fallback = null) {
    try {
      if (isWeChatMiniGame) {
        const v = wx.getStorageSync(key);
        return v === '' || v === undefined ? fallback : JSON.parse(v);
      }
      if (isBrowser && window.localStorage) {
        const raw = window.localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      }
    } catch (_) {
      // ignore storage errors in private mode
    }
    return fallback;
  },

  setStorage(key, value) {
    try {
      const str = JSON.stringify(value);
      if (isWeChatMiniGame) {
        wx.setStorageSync(key, str);
      } else if (isBrowser && window.localStorage) {
        window.localStorage.setItem(key, str);
      } else return false;
      return true;
    } catch (_) {
      return false;
    }
  },

  removeStorage(key) {
    try { window.localStorage.removeItem(key); } catch { /* unavailable */ }
  },

  detectLanguage() {
    const saved = this.getStorage('dd_lang', null);
    if (saved === 'zh' || saved === 'en') return saved;
    if (isWeChatMiniGame) {
      const lang = (wx.getSystemInfoSync().language || 'zh').toLowerCase();
      return lang.startsWith('zh') ? 'zh' : 'en';
    }
    if (isBrowser && navigator.language) {
      return navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
    }
    return 'zh';
  },

  createAudioContext() {
    if (isWeChatMiniGame && typeof wx.createWebAudioContext === 'function') {
      return wx.createWebAudioContext();
    }
    if (isBrowser) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) return new Ctx();
    }
    return null;
  },

  getViewport() {
    if (isWeChatMiniGame) {
      const info = wx.getSystemInfoSync();
      return {
        width: info.windowWidth,
        height: info.windowHeight,
        dpr: Math.min(info.pixelRatio || 1, 2),
        isTouch: true,
      };
    }
    if (isBrowser) {
      const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      return {
        width: window.innerWidth,
        height: window.innerHeight,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
        isTouch,
      };
    }
    return { width: 1280, height: 720, dpr: 1, isTouch: false };
  },

  parseUrlHash() {
    if (!isBrowser || !window.location) return {};
    const raw = (window.location.hash || window.location.search || '').replace(/^[#?]/, '');
    const out = {};
    if (!raw) return out;
    for (const part of raw.split('&')) {
      const [k, v] = part.split('=');
      if (k && v !== undefined) {
        out[decodeURIComponent(k)] = decodeURIComponent(v);
      }
    }
    return out;
  },

  // Only construct a link. Offline exports never request the public site.
  gameShareBase() {
    // The embedded itch.io upload URL can change with every release.
    const loc = (typeof __ITCH__ === 'undefined' || !__ITCH__) && isBrowser && window.location;
    if (!loc || loc.protocol === 'file:' || /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(loc.hostname)) {
      // Avoid folding the share-only URL into an apparent offline asset.
      return ['https:', '//droplet2000.com/'].join('');
    }
    // A challenge issued from a shared replay must not reopen that replay.
    return loc.origin + (loc.pathname.startsWith('/r/') ? '/' : loc.pathname);
  },

  buildChallengeUrl(params) {
    const base = this.gameShareBase();
    const query = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    return `${base}#${query}`;
  },

  async copyText(text) {
    if (!isBrowser) return false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) {
      // fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  },

  downloadBlob(blob, filename) {
    if (!isBrowser || !blob) return false;
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    try {
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      return true;
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    }
  },

  async shareOrDownloadImage(canvas, filename, title) {
    if (isWeChatMiniGame) {
      return new Promise((resolve) => {
        canvas.toTempFilePath({
          success: (res) => {
            if (typeof wx.shareAppMessage === 'function') {
              wx.shareAppMessage({ title, imageUrl: res.tempFilePath });
            }
            resolve(true);
          },
          fail: () => resolve(false),
        });
      });
    }
    if (!isBrowser) return false;
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    return this.downloadBlob(blob, filename);
  },
};
