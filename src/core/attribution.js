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

// A public link label is independent of the browser's referrer. Never retain free text.
const PROMOTIONS = new Set(['youtube', 'bilibili', 'x', 'reddit', 'github', 'itch',
  'xhs', 'v2ex', 'zhihu', 'wechat', 'hn']);
export function promotionChannel(value) {
  if (typeof value !== 'string' || value.length > 12) return;
  const key = value.toLowerCase();
  if (key === 'itch.io') return 'itch';
  return PROMOTIONS.has(key) ? key : undefined;
}

export function normalizeSource({ source, method }) {
  // Older clients also sent a method. Only their referrer values are reliable here.
  if (method !== undefined && method !== 'ref') return 'direct';
  return typeof source === 'string' && (source === 'external' || Object.hasOwn(SOURCE_HOSTS, source))
    ? source : 'direct';
}

function classifyHost(host) {
  const matches = name => host === name || host.endsWith('.' + name);
  if (matches('droplet2000.com')) return 'direct';
  return Object.keys(SOURCE_HOSTS).find(key => SOURCE_HOSTS[key].some(matches)) || 'external';
}

export function referralSource(hostname, referrer) {
  try {
    const ref = new URL(referrer);
    const host = ref.hostname.replace(/\.$/, '');
    if (/^https?:$/.test(ref.protocol) && host !== hostname) return classifyHost(host);
  } catch { /* A missing or opaque referrer is still a visit. */ }
  return 'direct';
}

// Coarse site grouping, not a public suffix lookup. Drop tenant/user labels,
// keeping one more label for common country-code suffixes. Never truncate a key.
export function externalSite(host) {
  if (typeof host !== 'string' || host.length > 253 ||
      !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(host)) return;
  const parts = host.split('.');
  const tld = parts.at(-1);
  if (/^(local|localhost|localdomain|internal|intranet|private|corp|lan|home|test|invalid|example|onion|arpa|alt|localnet)$/.test(tld)) return;
  const n = tld.length === 2 && /^(co|com|net|org|ac|edu|gov|ne|or|go|id|asn|gen|firm)$/.test(parts.at(-2)) ? 3 : 2;
  const site = parts.slice(-n).join('.');
  if (parts.length >= n && site.length <= 43 && classifyHost(host) === 'external' &&
      (site === host || classifyHost(site) === 'external')) return site;
}
