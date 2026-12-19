// 刘慈欣《三体Ⅱ：黑暗森林》· 覆灭。中文为原文短摘，英文为游戏译写。
// 每个阵营第一条用于首次开场。保留已有 id，便于浏览器记录已读进度。
const mantisDing = { zh: '丁仪 · 螳螂号考察队', en: 'Ding Yi · Mantis expedition' };
export const quoteSource = { zh: '刘慈欣《三体Ⅱ：黑暗森林》· 覆灭', en: 'Liu Cixin · The Dark Forest' };

export const openingQuotes = {
  droplet: [
    {
      id: 'D01', by: mantisDing,
      zh: '毁灭你，与你有何相干？',
      en: 'If I destroy you, what business is it of yours?',
    },
    {
      id: 'D02',
      zh: '水滴就像一枚死神的绣花针，灵巧地上下翻飞',
      en: 'The Droplet darted deftly up and down like Death’s embroidery needle.',
    },
    {
      id: 'D03',
      zh: '在一定的区域内，它完美地解决了邮差问题',
      en: 'Within a given region, it solved the postman problem perfectly.',
    },
    {
      id: 'D04',
      zh: '水滴的每一次转向都是一个尖锐的折角',
      en: 'Every turn the Droplet made was a sharp angle.',
    },
    {
      id: 'D09',
      zh: '尾迹最初像一颗怒发冲冠的彗星，但很快拉长，变成一条上万公里长的银光巨龙。',
      en: 'At first the wake bristled like a furious comet. Then it stretched into a silver dragon over ten thousand kilometers long.',
    },
  ],
  fleet: [
    {
      id: 'F01', by: mantisDing,
      zh: '傻孩子们，快跑——啊！',
      en: 'Stupid children, run!',
    },
    {
      id: 'F02', by: { zh: '西子 · 螳螂号考察队', en: 'Xizi · Mantis expedition' },
      zh: '向哪儿跑？',
      en: 'Run where?',
    },
    {
      id: 'F03', by: { zh: '中校 · 螳螂号考察队', en: 'Lieutenant Colonel · Mantis expedition' },
      zh: '舰队！舰队疏散！',
      en: 'The fleet! Disperse the fleet!',
    },
    {
      id: 'F05',
      zh: '直到这时，联合舰队的指挥系统还没有做出任何反应。',
      en: 'Even then, Joint Fleet Command had yet to react.',
    },
    {
      id: 'F07', by: { zh: '李维 · 万年鲲鹏号', en: 'Li Wei · Eternal Roc' },
      zh: '还是看看外边吧，又有一百艘战舰爆炸了。',
      en: 'Take a look outside. Another hundred ships just blew up.',
    },
    {
      id: 'F10',
      zh: '唯一的敌人就是一个小小的探测器',
      en: 'Their only enemy was one tiny probe.',
    },
    {
      id: 'F11',
      zh: '但另外两艘进入“前进四”的战舰却成功地逃脱了水滴的攻击',
      en: 'But two other warships went to Ahead Four and escaped the Droplet.',
    },
  ],
};

export const closingQuotes = {
  departure: { // D12
    zh: '水滴离开了它的杀戮战场，掉头向太阳方向飞去。',
    en: 'The Droplet left the scene of the slaughter, turned, and flew toward the Sun.',
  },
  fleetLost: { // E01
    zh: '至此，人类的太空武装力量全军覆没。',
    en: 'And so humanity’s entire space force was lost.',
  },
  silence: { // E02
    zh: '那片太空沉寂下来',
    en: 'That stretch of space fell silent.',
  },
  dropletSSS: { // E03
    zh: '毁灭人类全部太空力量的，只是三体世界的一粒探测器',
    en: 'A single Trisolaran probe had destroyed humanity’s entire space force.',
  },
  about: { // E04
    zh: '就像那百万个不能安息的灵魂一样，永远飘浮在太阳系冷寂的外围空间。',
    en: 'Like those million restless souls, it would drift forever in the cold silence at the edge of the Solar System.',
  },
};

// Battle outcomes only. Archived reports identify flagships by their English names.
export const flagshipHistory = {
  Quantum: { zh: '听从丁仪建议，提前进入深海状态后突围。', en: 'Followed Ding Yi’s advice, entered Deep Sea early and escaped.' },
  'Bronze Age': { zh: '与量子号一同启动前进四，逃离战场。', en: 'Escaped alongside Quantum at Ahead Four.' },
  Northern: { zh: '赵鑫发现异常航迹，北方号未能突围。', en: 'Zhao Xin spotted an odd flight path in optical images. The ship was lost.' },
  'Eternal Roc': { zh: '李维看出只有一个目标。该舰未能突围。', en: 'Li Wei traced the strikes to a single object. The ship was lost.' },
  Einstein: { zh: '为保住舰体强启前进四，仍被水滴击毁。', en: 'Forced Ahead Four to save the hull. The droplet caught and destroyed it.' },
  Ark: { zh: '冲出金属云，成为最后一艘被击毁的战舰。', en: 'Cleared the metal cloud and was the last ship destroyed by the droplet.' },
};
