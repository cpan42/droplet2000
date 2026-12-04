// Canonical ship names from "The Dark Forest" (bilingual) + procedural Three-Fleet generator

export const CANONICAL_SHIPS = [
  { zh: '无限边疆', en: 'Infinite Frontier', fleet: 2 },
  { zh: '远方', en: 'Distant', fleet: 2 },
  { zh: '雾角', en: 'Foghorn', fleet: 1 },
  { zh: '南极洲', en: 'Antarctica', fleet: 2 },
  { zh: '极限', en: 'Ultimate', fleet: 1 },
  { zh: '亚当', en: 'Adam', fleet: 1 },
  { zh: '恒河', en: 'Ganges', fleet: 0 },
  { zh: '哥伦比亚', en: 'Columbia', fleet: 2 },
  { zh: '正义', en: 'Justice', fleet: 1 },
  { zh: '马萨达', en: 'Masada', fleet: 1 },
  { zh: '质子', en: 'Proton', fleet: 0 },
  { zh: '炎帝', en: 'Yan Emperor', fleet: 0 },
  { zh: '大西洋', en: 'Atlantic', fleet: 2 },
  { zh: '天狼', en: 'Sirius', fleet: 0 },
  { zh: '感恩节', en: 'Thanksgiving', fleet: 2 },
  { zh: '前进', en: 'Advance', fleet: 0 },
  { zh: '汉', en: 'Han', fleet: 0 },
  { zh: '暴风雨', en: 'Tempest', fleet: 1 },
  { zh: '明治', en: 'Meiji', fleet: 0 },
  { zh: '牛顿', en: 'Newton', fleet: 1 },
  { zh: '启蒙', en: 'Enlightenment', fleet: 1 },
  { zh: '白垩纪', en: 'Cretaceous', fleet: 2 },
  { zh: '纳尔逊', en: 'Nelson', fleet: 1 },
  { zh: '绿', en: 'Green', fleet: 1 },
  { zh: '喜马拉雅', en: 'Himalaya', fleet: 0 },
  { zh: '雷神', en: 'Thor', fleet: 1 },
  { zh: '信使', en: 'Messenger', fleet: 2 },
  { zh: '创世纪', en: 'Genesis', fleet: 2 },
  { zh: '夏', en: 'Xia', fleet: 0 },
  { zh: '自然选择', en: 'Natural Selection', fleet: 0 },
  { zh: '蓝色空间', en: 'Blue Space', fleet: 0 },
  { zh: '深空', en: 'Deep Space', fleet: 2 },
  { zh: '终极规律', en: 'Ultimate Law', fleet: 1 },
  { zh: '企业', en: 'Enterprise', fleet: 2 },
];

export const HERO_SHIP_DEFS = [
  { id: 'quantum', zh: '量子', en: 'Quantum', fleet: 1 },
  { id: 'bronze', zh: '青铜时代', en: 'Bronze Age', fleet: 0 },
  { id: 'northern', zh: '北方', en: 'Northern', fleet: 0 },
  { id: 'kunpeng', zh: '万年昆鹏', en: 'Eternal Roc', fleet: 0 },
  { id: 'einstein', zh: '爱因斯坦', en: 'Einstein', fleet: 1 },
  { id: 'ark', zh: '方舟', en: 'Ark', fleet: 2 },
];

const ZH_PREFIX = [
  '苍穹', '昆仑', '银河', '星炬', '曙光', '泰山', '极光', '天枢', '破晓', '沧海',
  '猎户', '天鹅', '北极', '远征', '长城', '轩辕', '太行', '天问', '星海', '逐日',
  '黎明', '光年', '晨星', '脉冲', '恒星', '深蓝', '星尘', '玄武', '朱雀', '白虎',
  '青龙', '星河', '天琴', '天鹰', '仙女', '牧夫', '双子', '南十字', '麒麟', '玉衡',
];
const ZH_SUFFIX = ['一号', '二号', '三号', '号', '先驱', '之星', '守望', '远航', '卫士', '光辉'];

const EN_PREFIX = [
  'Vanguard', 'Aurora', 'Orion', 'Cygnus', 'Polaris', 'Helios', 'Aegis', 'Horizon',
  'Eclipse', 'Zenith', 'Solstice', 'Nova', 'Pulsar', 'Quasar', 'Meridian', 'Odyssey',
  'Sovereign', 'Valiant', 'Dauntless', 'Reliant', 'Concord', 'Valkyrie', 'Hyperion', 'Titan',
  'Cassiopeia', 'Andromeda', 'Lyra', 'Aquila', 'Centauri', 'Vega', 'Altair', 'Rigel',
];

export function generateShipName(index, rng) {
  if (index < CANONICAL_SHIPS.length) {
    const c = CANONICAL_SHIPS[index];
    return { zh: `${c.zh}号`, en: c.en, fleet: c.fleet };
  }
  const fleet = index % 3;
  const zp = ZH_PREFIX[index % ZH_PREFIX.length];
  const zs = ZH_SUFFIX[Math.floor(index / ZH_PREFIX.length) % ZH_SUFFIX.length];
  const ep = EN_PREFIX[index % EN_PREFIX.length];
  const num = Math.floor(index / EN_PREFIX.length) + 1;
  const roman = num > 1 ? `-${num}` : '';
  return {
    zh: `${zp}${zs}${num > 3 ? index % 97 : ''}`,
    en: `${ep}${roman}`,
    fleet,
  };
}
