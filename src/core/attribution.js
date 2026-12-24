// Shared allowlist for the page and Worker. Never transmit a raw URL or arbitrary query value.
const SOURCE_HOSTS = {
  bilibili: ['bilibili.com', 'b23.tv'],
  x: ['x.com', 'twitter.com', 't.co'],
  xhs: ['xiaohongshu.com', 'xhslink.com'],
  reddit: ['reddit.com', 'redd.it'],
  youtube: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'],
  v2ex: ['v2ex.com'],
  zhihu: ['zhihu.com'],
  wechat: ['weixin.qq.com', 'wechat.com'],
  hn: ['news.ycombinator.com'],
  github: ['github.com'],
  search: ['google.com', 'google.com.hk', 'bing.com', 'baidu.com', 'duckduckgo.com', 'sogou.com', 'search.yahoo.com'],
};

export function normalizeSource({ source, method }) {
  // Older clients also sent a method. Only their referrer values are reliable here.
  if (method !== undefined && method !== 'ref') return 'direct';
  return typeof source === 'string' && (source === 'external' || Object.hasOwn(SOURCE_HOSTS, source))
    ? source : 'direct';
}

export function referralSource(hostname, referrer) {
  try {
    const ref = new URL(referrer);
    const host = ref.hostname.replace(/\.$/, '');
    const matches = name => host === name || host.endsWith('.' + name);
    if (/^https?:$/.test(ref.protocol) && host !== hostname && !matches('droplet2000.com')) {
      const source = Object.keys(SOURCE_HOSTS).find(key => SOURCE_HOSTS[key].some(matches));
      return source || 'external';
    }
  } catch { /* A missing or opaque referrer is still a visit. */ }
  return 'direct';
}
