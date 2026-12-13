// Shared allowlist for the page and Worker. Never transmit a raw URL or arbitrary query value.
const SOURCE_HOSTS = {
  bilibili: ['bilibili.com', 'b23.tv'],
  xhs: ['xiaohongshu.com', 'xhslink.com'],
  reddit: ['reddit.com', 'redd.it'],
  v2ex: ['v2ex.com'],
  zhihu: ['zhihu.com'],
  wechat: ['weixin.qq.com', 'wechat.com'],
  github: ['github.com'],
  search: ['google.com', 'google.com.hk', 'bing.com', 'baidu.com', 'duckduckgo.com', 'sogou.com', 'search.yahoo.com'],
};
const ACQ_CAMPAIGNS = ['launch', 'beta', 'playtest'];
const ACQ_CONTENT = /^(post|video|note|link|thread|comment|qr|bio)[0-9]{2}$/;

export function normalizeChannel({ source, method, campaign, content }) {
  const known = typeof source === 'string' && Object.hasOwn(SOURCE_HOSTS, source);
  if (method === 'utm' && known) {
    return {
      source, method,
      campaign: ACQ_CAMPAIGNS.includes(campaign) ? campaign : '',
      content: typeof content === 'string' && ACQ_CONTENT.test(content) ? content : '',
    };
  }
  if (method === 'ref' && (known || source === 'external')) return { source, method };
  return { source: 'direct', method: 'none' };
}

export function resolveChannel(url, referrer) {
  const read = name => (url.searchParams.get('utm_' + name) || '').trim().toLowerCase();
  const tagged = normalizeChannel({ method: 'utm', source: read('source'), campaign: read('campaign'), content: read('content') });
  if (tagged.method === 'utm') return tagged;
  try {
    const ref = new URL(referrer);
    const host = ref.hostname.replace(/\.$/, '');
    const matches = name => host === name || host.endsWith('.' + name);
    if (/^https?:$/.test(ref.protocol) && host !== url.hostname && !matches('droplet2000.com')) {
      const source = Object.keys(SOURCE_HOSTS).find(key => SOURCE_HOSTS[key].some(matches));
      return { source: source || 'external', method: 'ref' };
    }
  } catch { /* A missing or opaque referrer is still a visit. */ }
  return { source: 'direct', method: 'none' };
}
