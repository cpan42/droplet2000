import { BATTLE_CFG, BRAKE_WINDOW_SECONDS, MATCH_SECONDS } from '../core/world.js';

// Curated essential terms indexed by both names and visual cues in either language.
export function glossaryNotes(t) {
  const cfg = BATTLE_CFG;
  const notes = [];
  let category = 'signals';
  function add(art, zh, en, meaning, translation, data, aliases = '') {
    notes.push({
      category,
      art,
      title: t(zh, en),
      body: t(meaning, translation),
      data,
      search: [zh, en, aliases].join(' ').toLowerCase(),
    });
  }

  // 1. Core battlefield signals (6)
  add('states', '深海注液 · 蓝圈', 'Deep Sea fill · Blue ring',
    '战舰用保护液包裹船员以承受前进四过载。蓝色圆弧越长越接近完成，基础用时 ' + cfg.deepSeaTime + ' 秒，框选评级与技能会改变实际速度。',
    'Protective fluid prepares the crew for Ahead Four. The blue arc fills over a ' + cfg.deepSeaTime + ' s base window, modified by box grade and skills.',
    ['blue', .22, '22%', 'blue', .85, '85%', '→'], '深海状态 深海准备 保护液 蓝色圆圈 蓝环 filling deep-sea');
  add('states', '注液受阻 · 黄虚线', 'Stalled fill · Gold dashes',
    '蓝圈外出现一圈断续的黄线，表示水滴强光暂时打断了注液。虚线消失后才会继续填充，此时尚未进入点火倒计时。',
    'Gold dashes around a blue ring mean a Droplet flare has stalled the fill. Filling resumes once the dashes fade.',
    ['stall', .48, t('暂停', 'Stalled'), 'blue', .55, t('继续', 'Resumed'), '→'], '黄色虚线 压制 停滞 黄虚圈 dashed gold');
  add('states', '点火倒计时 · 黄圈', 'Ignition · Gold ring',
    '注液完成后转为黄色圆弧并逐渐缩短，通常 ' + cfg.deepSeaIgniteTime + ' 秒后自动点火起飞。黄圈越短，留给水滴拦截的时间越少。',
    'Once filled, a shrinking gold arc counts down ' + cfg.deepSeaIgniteTime + ' seconds to automatic launch. Shorter arcs mean less time to intercept.',
    ['gold', 1, '3 s', 'gold', .33, '1 s', '→'], '黄环 黄色圆圈 金圈 yellow ring countdown');
  add('states', '前进四', 'Ahead Four',
    '战舰以 120 G 加速突围，前 2 秒尾焰发红，随后转白。水滴仍可追击；载人战舰抵达逃逸线或飞满 ' + cfg.aheadFourEscapeDuration + ' 秒即算逃逸。',
    'A 120 G escape burn: red exhaust for 2 s, then white. Still interceptable until it reaches the escape ring or flies ' + cfg.aheadFourEscapeDuration + ' s.',
    ['red', 0, '0–2 s', 'flight', 0, '2 s +', '→'], '尾焰 红光 红焰 白焰 120G ahead 4 a4 exhaust');
  add('states', '过载死舰 †', 'Overload casualty †',
    '深海准备未完成就强行进入前进四，过载会让全舰遇难。暗紫尾焰的空舰即使脱离战场也不计入活舰逃逸，战报单列在 † 下。',
    'A premature launch kills the unprotected crew. The empty hull still flies with a violet trail and is listed separately under †.',
    ['flight', 0, t('载人', 'Crewed'), 'violet', 0, t('死舰 †', 'Lost †')], '死亡舰 紫色尾焰 暗紫 过载 失控 死舰 over-g dead ship violet purple');
  add('abandoned', '弃舰', 'Abandoned ship',
    '船员已撤离，留下灰色虚线圈标记的无动力空舰。它只能缓慢漂浮、无法逃逸，水滴可留到最后顺手清理。',
    'The crew evacuated, leaving a powerless hull marked by a gray dashed ring. It cannot escape and can be left for last.',
    null, '灰圈 灰色虚线 熄火 空壳 漂浮 derelict');

  // 2. Battlefield & command mechanics (7)
  category = 'mechanics';
  add('blind', '盲视期', 'Opening blind spot',
    '舰队开场尚未察觉水滴，前 15 秒战局时间以 1.5 倍速推进（实际约 10 秒）或战损超 18% 时水滴显形、指挥权解锁。',
    'Before spotting the Droplet, the fleet cannot issue orders. Command unlocks after 15 battle seconds (~10 s at 1.5×) or 18% losses.',
    null, '傲慢 僵直 隐匿 盲视窗口 hubris lock');
  add('heroes', '名舰', 'Named ships',
    '六艘原著传奇名舰中，量子号和青铜时代号注液快 18%，青铜时代号前进四还快 22%。每艘名舰载人逃逸额外加 600 分。',
    'Among six named ships, Quantum and Bronze Age fill 18% faster, and Bronze Age flies 22% faster in Ahead Four. Each crewed escape adds 600 points.',
    null, '量子号 青铜时代号 方舟号 北方号 万年鲲鹏号 爱因斯坦号 quantum bronze age ark northern eternal roc einstein hero');
  add('zoom', '逃逸线', 'Escape ring',
    '缩小视野可见半径 3,200 km 的虚线大圆。普通机动无法越界；载人战舰进入前进四后抵达圆周，立即计为成功逃逸。',
    'Zoom out to see the 3,200 km dashed circle. Ordinary flight turns back here, while a crewed Ahead Four ship escapes on contact.',
    null, '战场边界 逃逸圈 外环 大圆 boundary');
  add('grade', '猎杀框评级', 'Kill box grades',
    '水滴拉框按紧凑度评为 S/A/B/C。细长 S 框速度可达 1.30 倍且清框回收 14 点能量；未手动拉框时灰虚线自动续航仅 0.78 倍速。',
    'Droplet boxes grade S to C by density. Narrow S strips reach 1.30× speed and refund 14 energy on clear; dashed auto-hunt runs at 0.78×.',
    null, '框选质量 颜色 S框 S级 自动续航区 自动框 grade');
  add('slots', '突围槽', 'Breakout slots',
    '每框占 1 槽，底栏金色短格表示可用。整组起飞或损失后腾出一槽，自动框可被手动框替换。常规有 3 槽，余舰 ≤22% 时开放第 4 槽。',
    'Each box uses one slot. Gold bars show free slots. A slot clears when the group launches or is lost. Manual orders can replace auto boxes. At ≤22% remaining, three slots become four.',
    3, '槽位 金色短格 自动框 可用突围槽 突围槽已满 free slots auto');
  add('decoy', '突围框与热信号', 'Breakout grades & heat',
    '舰队常规阶段紧框 4–12 艘易拿 S 级（1.24× 注液、74% 才暴露）；大框或距水滴不足 950 km 会产生高热信号，可用于声东击西。',
    'Tight boxes of 4–12 earn S grade (1.24× fill, hidden until 74%). Wide boxes or groups within 950 km emit high heat—useful as decoys.',
    null, '隐蔽 高热 诱饵 侦测 暴露 S级 突围框评级 槽位 stealth');
  add('last', '绝境期', 'Last stand',
    '余舰 ≤22% 时解锁第 4 个突围槽，紧框 1–8 艘可获 S 级（1.34× 注液）。余舰低于 18% 后，技能冷却提速至 1.38 倍。',
    'At ≤22% remaining, a fourth slot opens and tight groups of 1–8 earn 1.34× S fill. Below 18%, skill cooldowns run 1.38× faster.',
    null, '残局 终局 槽位 endgame');

  // 3. Faction abilities (8)
  category = 'abilities';
  add('dragon', '银光巨龙 · Space', 'Silver Dragon · Space',
    '水滴消耗 ' + cfg.skillCostDragon + ' 点推进能量，进入 ' + cfg.dragonDuration + ' 秒高速穿刺并无视减速，命中燃料舱引发连锁殉爆清场。',
    'Spend ' + cfg.skillCostDragon + ' energy for ' + cfg.dragonDuration + ' s of faster piercing, slow immunity and fuel-core chain explosions.',
    null, '水滴大招 连爆 过热 空格 spacebar');
  add('chase', '锐角穿刺 · Q', 'Apex Snap · Q',
    '水滴消耗 ' + cfg.skillCostSnap + ' 点能量高速冲刺。追击远处突围舰时先框定目标再按 Q；身处框内时优先扑向紧急突围舰。',
    'Spend ' + cfg.skillCostSnap + ' energy to dash. Box a distant fleeing ship before pressing Q, or cast inside a box to lunge at urgent breakouts.',
    null, '水滴Q 突进 冲刺 dash');
  add('states', '强光扫深海 · E', 'Deep-Sea Flare · E',
    '全图照出突围舰群并清除当前减速；未免疫的蓝圈回退 20% 并暂停 ' + cfg.flareDeepSeaStall + ' 秒，黄圈退回 86% 蓝圈。',
    'Reveals launch groups across the field and clears slows. Non-immune blue rings lose 20% and stall ' + cfg.flareDeepSeaStall + ' s; gold reverts to 86% blue.',
    ['gold', .4, t('点火中', 'Ignition'), 'stall', .86, '86%', 'E'], '水滴E 压制 扫描 闪光');
  add('states', '斩矛', 'Spear cut',
    '水滴直接撞毁已进入前进四的战舰即为斩矛，每次立刻回收 ' + cfg.energyRewardSpearCut + ' 点推进能量，并在战报额外加 320 分。',
    'A direct intercept on a ship in Ahead Four restores ' + cfg.energyRewardSpearCut + ' propulsion energy and awards 320 bonus points.',
    ['red', 0, '+20 ϟ', 'flight', 0, '+20 ϟ'], '前进四截杀 推进能量 spearcuts');
  add('salvo', '电磁急停 · Q', 'EM Brake · Q',
    `最多 16 艘战舰齐射，通常将水滴降至原速的 32%，持续 2.6 秒。前进四载人舰亮红框时，最多有 ${BRAKE_WINDOW_SECONDS} 秒按 Q 打断穿刺。只有载人舰成功突围才算极限救援。`,
    `Up to 16 ships fire, normally slowing the Droplet to 32% for 2.6 s. Red brackets give up to ${BRAKE_WINDOW_SECONDS} s to stop a Snap at a crewed Ahead Four ship. A Clutch Rescue counts only if it escapes.`,
    null, '舰队Q 电磁弹 减速 齐射 红框 双音 精准阻击 极限救援 穿刺 interrupt rescue');
  add('fill', '超压注液 · E', 'Overpressure · E',
    '加快全图舰队突围准备：所有蓝圈通常立刻推进 28 个百分点，进行中的黄圈倒计时缩短 1.3 秒。',
    'Accelerates all preparing ships: normally adds 28 percentage points to blue rings and cuts 1.3 s off gold countdowns.',
    null, '舰队E 加速注液 加快注液');
  add('martyrs', '舍身铸云 · Space', 'Cloud Blackout · Space',
    '牺牲 2–8 艘战舰跨空撞向水滴。命中后强制打断其猎杀框并铸出致盲金属云，为突围舰争取宝贵起飞窗口。',
    'Sacrifices 2–8 ships to rush the Droplet. Impact breaks its active hunt box and creates a blinding metal cloud.',
    'Space', '舰队大招 自牺牲 空格 指挥算力');
  add('cloud', '致盲金属云', 'Blinding metal cloud',
    '舍身铸云命中后形成的高密度残骸云，打断水滴锁定。首次撞击致盲 4 秒，暴击 5 秒并返还 20 算力。后续撞击不续时。',
    'The first hit breaks the lock and blinds the Droplet for 4s (5s and +20 power on a crit). Later hits do not extend it.',
    null, '迷航 困住 致盲 金属云 暴击');

  // 4. Report & scoring (4)
  category = 'scoring';
  add('boats', '有生逃逸', 'Crewed escapes',
    '成功脱离战场且船员存活的战舰数，是人类舰队核心胜负指标（过载死舰单列在 † 后，不计入活舰逃逸）。',
    'Ships leaving the battle with living crews—the fleet’s core metric. Overloaded hulls appear separately under †.',
    true, '已逃逸 活舰 获救人数 救生艇 †');
  add('bars', '均舰航程与效率分', 'Distance per kill',
    '水滴总航程除以已歼灭舰数。歼灭 50 艘以上开始结算效率加分——少走折返路、均舰航程越短，相同战果下总分越高。',
    'Total Droplet travel divided by kills. Above 50 kills, shorter travel per kill earns a larger efficiency bonus for the same result.',
    [['95 km', '100%', 1], ['178 km', '50%', 82 / 165], ['260 km', '0%', 0]], '平均航程 邮差效率 效率分 航程加分 连穿 km/kill');
  add('ranks', '战局评级 · SSS', 'Battle rank · SSS',
    '水滴需歼灭 ≥1,880 艘且活舰逃逸 ≤2 艘；人类舰队需护送 ≥120 艘活舰逃逸。全场清空或满 ' + MATCH_SECONDS / 60 + ' 分钟时结算。',
    'Droplet needs ≥1,880 kills and ≤2 crewed escapes; Fleet needs ≥120 crewed escapes. Matches end on field clear or at ' + MATCH_SECONDS / 60 + ' min.',
    null, '评分 结算 分数 等级 排名 score');
  add('keys', '每日竞技场与录像码', 'Daily Arena & replay code',
    '每日竞技场按 UTC 零点刷新全球同一种子；所有对局均生成以 DDR1 开头的确定性录像码，可在「我的战局」粘贴回放或分享。',
    'Daily Arena shares one global seed each UTC day. Every match generates a deterministic DDR1 replay code for sharing and exact playback.',
    ['DDR1', t('同种子', 'Seed'), t('回放', 'Replay')], '战局种子 每日同局 录像分享码 导入录像 replay');

  return notes;
}
