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

export function normalizeChannel({ source, method }) {
  const known = typeof source === 'string' && Object.hasOwn(SOURCE_HOSTS, source);
  if (method === 'ref' && (known || source === 'external')) return { source, method };
  return { source: 'direct', method: 'none' };
}

export function resolveChannel(hostname, referrer) {
  try {
    const ref = new URL(referrer);
    const host = ref.hostname.replace(/\.$/, '');
    const matches = name => host === name || host.endsWith('.' + name);
    if (/^https?:$/.test(ref.protocol) && host !== hostname && !matches('droplet2000.com')) {
      const source = Object.keys(SOURCE_HOSTS).find(key => SOURCE_HOSTS[key].some(matches));
      return { source: source || 'external', method: 'ref' };
    }
  } catch { /* A missing or opaque referrer is still a visit. */ }
  return { source: 'direct', method: 'none' };
}
