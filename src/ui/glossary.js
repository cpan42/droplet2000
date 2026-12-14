import { BATTLE_CFG, MATCH_SECONDS } from '../core/world.js';

// Index both names and visual cues so a signal can be looked up in either language.
export function glossaryNotes(t) {
  const cfg = BATTLE_CFG;
  const notes = [];
  let category = 'battle';
  function add(art, zh, en, meaning, translation, data, aliases = '') {
    notes.push({ category, art, title: t(zh, en), body: t(meaning, translation), data,
      search: [zh, en, aliases].join(' ').toLowerCase() });
  }

  add('probe', '水滴', 'Droplet',
    '三体的强相互作用力探测器。战场上，银白折线的亮点就是它。你框定目标，它会自行转向，连续穿过舰体。',
    'A Trisolaran probe held together by the strong interaction. Look for the bright tip of the silver trail. It plots its own turns through the ships you select.',
    null, '三体 探测器 银白折线 probe');
  add('fleets', '人类联合舰队', 'Human fleet',
    '2,000 艘战舰列成 20 排。金色双叉来自亚洲舰队，浅蓝尖锥来自北美舰队，青绿色后掠翼来自欧洲舰队。',
    'The 2,000 ships form 20 rows. Look for gold twin prongs from Asia, blue wedges from North America and green swept wings from Europe.',
    null, '亚洲舰队 北美舰队 欧洲舰队 舰型 编制 Asia North America Europe');
  add('fleetStatus', '舰队状态栏', 'Fleet status',
    '顶部三段色条从左到右代表亚洲、北美和欧洲舰队，亮色部分表示仍在战场的比例。下方显示在场舰数，蓝色数字单列已逃逸舰数。',
    'From left to right, the bars track the Asian, North American and European fleets. The lit portion shows the fraction still in battle. The numbers below show ships remaining and, in blue, ships that escaped.',
    null, '战况 在场 已逃逸 亚洲 北美 欧洲 remaining escaped');
  add('heroes', '名舰', 'Named ships',
    '六艘名舰中，量子号和青铜时代号的注液速度提高 18%，青铜时代号进入前进四后还会快 22%。每艘名舰载人逃逸加 600 分。',
    'Of the six named ships, Quantum and Bronze Age fill 18% faster. Bronze Age also flies 22% faster in Ahead Four. Each named ship that escapes with its crew earns 600 points.',
    null, '量子号 青铜时代号 方舟号 北方号 万年鲲鹏号 爱因斯坦号 quantum bronze age ark northern eternal roc einstein hero');
  add('phases', '战局阶段', 'Battle phases',
    '左上角的罗马数字标出战况。Ⅰ 舰阵保持队列，Ⅱ 舰队四散，Ⅲ 更多战舰准备深海突围，Ⅳ 战场进入金属云密布的终局。',
    'Read the numeral at the top left. I marks the initial formation, II the scatter, III widespread launch preparation and IV the final phase among metal clouds.',
    null, '傲慢 惊恐 识破 死亡直线 萤火四散 深海暗涌 金属云 终局 phase');
  add('blind', '盲视期', 'Opening blind spot',
    '舰队尚未察觉水滴，只看得见战舰接连消失。舰队玩家暂时无法下令。开场以 1.5 倍速推进。战局计时满 15 秒（实际约 10 秒）或战损超过 18% 时，水滴显形，指挥权解锁。',
    'Ships vanish from the formation before the fleet can see the Droplet. Fleet orders unlock and the probe appears after 15 battle seconds (about 10 seconds at 1.5×) or once losses exceed 18%.',
    null, '傲慢 僵直 隐匿 死亡直线 盲视窗口 hubris lock');
  add('scatter', '前进三', 'Ahead Three',
    '舰阵解散后的常规航速。战舰向不同方向疏散，即使飞到大圆边缘也会转回。要带着船员逃逸，还需要完成深海注液。',
    'Normal flight after the formation breaks. Ships fan out but turn back at the outer ring. A crewed escape requires Deep Sea preparation.',
    null, '常规机动 惊恐 萤火四散 疏散 scatter');
  add('zoom', '逃逸线', 'Escape ring',
    '缩小视野能看到半径 3,600 km 的虚线大圆。圆内是常规活动范围。载人战舰进入前进四后抵达圆周，立即计为逃逸。',
    'Zoom out to see the dashed circle, 3,600 km from the center. It bounds ordinary flight. A crewed ship in Ahead Four escapes as soon as it reaches the ring.',
    null, '战场边界 逃逸圈 外环 大圆 世界范围 boundary');
  add('scope', '光学小窗', 'Optical scope',
    '左上角跟拍水滴的特写镜头。主画面拉远时，仍能在这里看清水滴怎样转弯、穿舰。按 V 切换倍率。',
    'The upper-left close-up follows the Droplet. Watch it turn and pierce hulls while the main view stays wide. V changes magnification.',
    null, '放大镜 摄像机 微距 镜头 V zoom camera');
  add('map', '战术小地图', 'Tactical minimap',
    '右下角是整个战场的缩略图，矩形标出主视野。放大画面后，可以借它找回视野外的舰群。按 M 展开或收起。',
    'The lower-right map shows the whole battlefield. Its rectangle marks your current view. Use it to find distant groups when zoomed in. Press M to toggle it.',
    null, '战场缩略图 视野 M mini map');

  category = 'escape';
  add('rings', '深海状态', 'Deep Sea',
    '战舰用保护液包裹船员，让人体能承受前进四的巨大加速度。蓝圈表示正在注液，转为黄圈才表示准备完成。',
    'Protective fluid supports the crew through the extreme acceleration of Ahead Four. A blue ring means filling is underway. Gold means the crew is ready.',
    null, '深海准备 保护液 蓝圈 黄圈 deep-sea');
  add('states', '深海注液 · 蓝圈', 'Deep Sea fill · Blue ring',
    '蓝色圆弧越长，注液越接近完成。基础用时 ' + cfg.deepSeaTime + ' 秒，突围框评级、舰船和技能都会改变实际用时。',
    'The blue arc grows as fluid fills the ship. The base time is ' + cfg.deepSeaTime + ' seconds. Box grade, ship bonuses and skills can change it.',
    ['blue', .22, '22%', 'blue', .85, '85%', '→'], '蓝色圆圈 蓝环 进度条 filling');
  add('states', '注液受阻 · 黄虚线', 'Stalled fill · Gold dashes',
    '蓝圈外出现一圈断续的黄线，表示强光暂时打断了注液。虚线消失后继续填充。此时还没有进入点火倒计时。',
    'Gold dashes around a blue ring mean a flare has stalled the fill. Filling resumes once the dashes disappear. Ignition is still ahead.',
    ['stall', .48, t('暂停','Stalled'), 'blue', .55, t('继续','Resumed'), '→'], '黄色虚线 压制 停滞 黄虚圈 dashed gold');
  add('states', '点火倒计时 · 黄圈', 'Ignition · Gold ring',
    '注液完成后，黄色圆弧逐渐缩短，通常 ' + cfg.deepSeaIgniteTime + ' 秒后自动点火。黄圈越短，离起飞越近。',
    'Once the ship is filled, the gold arc shrinks. Launch is automatic, normally after ' + cfg.deepSeaIgniteTime + ' seconds. A shorter arc means less time to intercept.',
    ['gold', 1, '3 s', 'gold', .33, '1 s', '→'], '黄环 黄色圆圈 金圈 yellow ring countdown');
  add('states', '前进四', 'Ahead Four',
    '战舰以 120 G 加速突围，前两秒尾焰发红，随后转白。水滴仍可追击。抵达逃逸线或存活满 ' + cfg.aheadFourEscapeDuration + ' 秒，满足任一条件即可脱离战场。',
    'A 120 G escape burn. Exhaust turns from red to white after two seconds. The ship can still be intercepted until it reaches the ring or survives ' + cfg.aheadFourEscapeDuration + ' seconds in flight.',
    ['red', 0, '0–2 s', 'flight', 0, '2 s +', '→'], '尾焰 红光 红焰 白焰 白色 红色 120G ahead 4 a4 exhaust');
  add('states', '过载死舰 †', 'Overload casualty †',
    '深海准备未完成就强行进入前进四，过载会让全舰人员遇难。暗紫尾焰的舰体仍在飞行，即使脱离战场也只记在 † 项下。',
    'A premature launch kills the unprotected crew. The empty hull still flies, leaving a violet trail. If it escapes, the report records it separately under †.',
    ['flight', 0, t('载人','Crewed'), 'violet', 0, t('死舰 †','Lost †')], '死亡舰 紫色尾焰 暗紫 过载 失控 死船 死舰 over-g dead ship violet purple');
  add('abandoned', '弃舰', 'Abandoned ship',
    '船员已撤离，留下灰色虚线圈标记的空舰。它失去动力，只能缓慢漂浮，无法自行逃逸。水滴可以留到最后处理。',
    'The crew has evacuated. The gray dashed ring marks a powerless hull that can only drift. It cannot escape, so the Droplet can leave it until last.',
    null, '弃键 灰圈 灰色虚线 熄火 空壳 漂浮 derelict');
  add('collision', '战舰相撞', 'Ship collision',
    '疏散中，两艘战舰可能因转向不及时而相撞。密集舰群和浓厚的残骸云里更容易发生。两舰都会计入已歼灭，即使水滴没有经过。',
    'Scattering ships can collide, especially in crowded areas and thick debris. Both ships count as destroyed even if the Droplet never reached them.',
    null, '碰撞 恐慌 撞舰 已歼灭 战损');
  add('boats', '救生艇', 'Lifeboats',
    '从舰体附近散开的小光点。水滴不会追击它们。抵达安全区域的救生艇计入获救人数，载人战舰逃逸数保持不变。',
    'Small points of light moving away from a hull. The Droplet ignores them. Boats that reach safety add to the rescued crew count without adding a ship escape.',
    null, '救生舱 救援 小白点 evacuation');

  category = 'orders';
  add('strip', '猎杀框', 'Kill box',
    '水滴的目标区。框内的战舰组成一条连续穿刺路线。框线颜色表示这次框选的效率。',
    'The Droplet’s target area. The selected ships form a single attack route. Border color shows how efficient the selection is.',
    null, '猎杀区 拉框 框选 右键 selection');
  add('grade', '猎杀框评级', 'Kill box grades',
    '框边颜色对应 S、A、B、C 四档，影响框内穿刺速度。紧凑的 S 框能达到 1.24 倍速，沿密集舰列拉出的长条 S 框可达 1.30 倍。',
    'Border color shows the speed grade inside the box. Compact S boxes give 1.24× speed. A tight strip along a dense line can reach 1.30×.',
    null, '框选质量 颜色 S框 S级 S 级 评级 框选评级 grade');
  add('path', '邮差路线', 'Postman route',
    '水滴为框内各舰规划的穿刺顺序。整齐舰阵里，它会沿舰列折返，尽量缩短两次命中间的空飞距离。',
    'The path the Droplet plans through a box. In a regular formation it weaves along rows, reducing the distance between hits.',
    null, '自动寻路 路径 规划 折线 蛇形 path');
  add('priority', '拦截优先级', 'Intercept priority',
    '同一猎杀框内，水滴会优先追击进入前进四的战舰，再处理准备点火和正在注液的目标。弃舰排在最后。',
    'Within one box the Droplet pursues ships in Ahead Four first, then ships at ignition or filling. Abandoned hulls come last.',
    null, '目标顺序 追击');
  add('route', '预排框', 'Queued box',
    '电脑上，在水滴执行手动猎杀时按住 Shift 再右键拉框，可预留下一道命令。清完当前框后，水滴自动接上。',
    'On desktop, hold Shift and right-drag while a manual order is active. This queues one box to start as soon as the current one clears.',
    'Shift', 'Shift 预约框 队列');
  add('auto', '自动续航区', 'Auto hunt',
    '没有手动目标时，水滴会自己寻找下一片舰群。灰色虚线框表示自动续航，框内速度为 0.78 倍。随时可以手动接管。',
    'Without a manual target, the Droplet finds another group. A gray dashed box marks auto hunt at 0.78× speed. Draw your own box to take over.',
    null, '自动框 自动巡航 灰框 自动猎杀 autopilot');
  add('slow', '战术缓时', 'Tactical slow motion',
    '拉框期间，战局以 0.28 倍速推进。舰船和水滴仍在移动，松手下令后恢复正常速度。',
    'Time runs at 0.28× while you drag a box. Ships and the Droplet keep moving. Release to issue the order and restore normal speed.',
    null, '子弹时间 慢动作 减速 slow-mo');
  add('capacity', '突围框', 'Breakout box',
    '人类舰队的集体突围命令。每框最多选择靠近框中心的 24 艘可用战舰。入选后会自动注液、点火并进入前进四。',
    'A fleet order for up to 24 eligible ships nearest the center of the box. Selected ships automatically fill, ignite and enter Ahead Four.',
    null, '深海框 深海突围框 容量 上限');
  add('breakout', '突围框评级', 'Breakout grades',
    '评级影响注液速度和隐蔽性。常规阶段框紧相邻的 4–12 艘，容易拿到 S 级。只框 1–3 艘通常反而更慢。',
    'Grade affects fill speed and visibility. A tight group of 4–12 can earn S. During ordinary play, groups of just 1–3 usually fill more slowly.',
    null, 'S级 S框 S 级 框选评级');
  add('slots', '突围槽位', 'Breakout slots',
    '每个仍在准备的突围框占用一个槽位。通常可以同时维持 ' + cfg.deepSeaSlots + ' 个框。槽位已满时，手动命令可以替换自动框。',
    'Each group preparing to launch occupies a slot. Normally ' + cfg.deepSeaSlots + ' boxes can run together. A manual order can replace an automatic box when all slots are full.',
    0, '通道 并发 自动框');
  add('decoy', '热信号', 'Heat signature',
    '注液舰群暴露位置的程度。大框更容易被发现。框中心距水滴不足 950 km 时，即使紧凑的 S 框也会发出强信号。',
    'How visible a filling group is to the Droplet. Larger boxes stand out. Even a compact S box gives off a strong signal within 950 km of the probe.',
    null, '隐蔽 高热 诱饵 侦测 暴露 stealth');
  add('last', '绝境期', 'Last stand',
    '场上战舰剩下 18% 或更少时，突围槽位增加到 ' + (cfg.deepSeaSlots + 1) + ' 个。此时框紧 1–8 艘也有机会获得 1.34 倍的注液速度。',
    'With 18% or fewer ships left, the fleet gets ' + (cfg.deepSeaSlots + 1) + ' slots. Even a tight group of 1–8 can now fill at 1.34× speed.',
    null, '残局 终局 endgame');

  category = 'droplet';
  add('dragon', '银光巨龙 · Space', 'Silver Dragon · Space',
    '水滴消耗 ' + cfg.skillCostDragon + ' 点能量，进入持续 ' + cfg.dragonDuration + ' 秒的高速穿刺状态。穿过燃料舱会引发连环爆炸，舰群越密集，波及的目标就越多。',
    'Spend ' + cfg.skillCostDragon + ' energy for ' + cfg.dragonDuration + ' seconds of faster piercing. Fuel cores trigger chain explosions that spread through tightly packed formations.',
    null, '水滴大招 连爆 过热 空格 spacebar');
  add('chase', '锐角穿刺 · Q', 'Apex Snap · Q',
    '水滴向目标快速冲刺。想追上已起飞的战舰，可以先把它框住，再发动穿刺。',
    'The Droplet dashes toward its target. Box a ship that has already launched, then use the dash to close the gap.',
    null, '水滴Q 突进 冲刺 dash');
  add('states', '强光扫深海 · E', 'Deep-Sea Flare · E',
    '强光照出突围舰群。未免疫的蓝圈回退 20 个百分点并暂停 ' + cfg.flareDeepSeaStall + ' 秒。黄圈会退回蓝圈，注液进度变为 86%。',
    'A flash reveals launch groups. Unless immune, blue rings lose 20 percentage points and pause for ' + cfg.flareDeepSeaStall + ' seconds. Gold rings revert to blue at 86%.',
    ['gold', .4, t('点火中','Ignition'), 'stall', .86, '86%', 'E'], '水滴E 压制 扫描 闪光');
  add('radar', '强光免疫', 'Flare immunity',
    '战舰受到强光干扰后，有 ' + cfg.flareShipImmuneTime + ' 秒不会再次被强光拖慢。期间仍可能被发现和拦截。',
    'A disrupted ship resists further flare delays for ' + cfg.flareShipImmuneTime + ' seconds. It can still be spotted and intercepted.',
    '14 s', '免疫期');
  add('bars', '推进能量', 'Propulsion energy',
    '水滴的三个技能共用这条能量槽。初始 ' + cfg.energyStart + ' 点，每秒恢复 ' + cfg.energyRegenPerSec + ' 点。直接击毁注液或点火中的战舰还能回收 ' + cfg.energyRewardDeepSeaKill + ' 点。',
    'All three Droplet skills draw from one pool. Start with ' + cfg.energyStart + ' and regenerate ' + cfg.energyRegenPerSec + ' per second. Directly intercept a filling or igniting ship for ' + cfg.energyRewardDeepSeaKill + ' more.',
    [['Q', cfg.skillCostSnap, .3], ['E', cfg.skillCostFlare, .25], ['Space', cfg.skillCostDragon, .65]], 'ϟ 能量条 消耗');
  add('states', '斩矛', 'Spear cut',
    '水滴直接撞毁处于前进四的战舰就算一次斩矛。每次回收 ' + cfg.energyRewardSpearCut + ' 点推进能量，战报加 320 分。直接截住过载死舰也算。',
    'A direct hit on a ship in Ahead Four earns ' + cfg.energyRewardSpearCut + ' energy and 320 points. An overloaded hull in flight also counts.',
    ['red', 0, '+20 ϟ', 'flight', 0, '+20 ϟ'], '前进四截杀 spearcuts');
  add('core', '燃料舱', 'Fuel core',
    '水滴穿过战舰时，命中燃料舱会引发爆炸并延续连穿。如果只擦过舰体，战舰仍可能损毁，但连穿计时不会刷新。',
    'Piercing a fuel core triggers an explosion and renews the chain timer. A glancing hit can still destroy the ship without extending the streak.',
    null, '聚变 燃料核心 擦伤 core hit');
  add('keys', '技能冷却', 'Skill cooldown',
    '技能栏里的秒数是再次使用前要等的时间。水滴每次发动技能，三个技能还会一起短暂锁定 ' + cfg.skillGlobalCd + ' 秒。冷却结束后仍需足够能量。',
    'The seconds on a skill show its remaining wait. Each Droplet cast also locks all three skills for ' + cfg.skillGlobalCd + ' seconds. You still need enough energy when the timer ends.',
    ['E', cfg.skillGlobalCd + ' s', 'Q'], '公共冷却 CD global cooldown');
  add('chain', '连穿', 'Piercing chain',
    '连续命中燃料舱的次数。每次直接命中都会把窗口续到 2.2 秒。错过窗口就从头计数，战报保留最高连穿。',
    'A streak of direct fuel-core hits. Each one renews a 2.2-second window. A longer gap resets the streak. The report keeps your longest chain.',
    null, '最高连穿 连击 燃料舱 combo streak');
  add('bars', '清框', 'Box clear',
    '清完一个手动猎杀框内的目标。起初框住至少 8 艘，清框时 S 级可回收 ' + cfg.energyRewardSBox + ' 点推进能量，A 级可回收 ' + cfg.energyRewardABox + ' 点。',
    'Finish the targets in a manual kill box. If it started with at least 8 ships, clearing an S box restores ' + cfg.energyRewardSBox + ' energy and an A box restores ' + cfg.energyRewardABox + '.',
    [['S', '+14 ϟ', 1], ['A', '+6 ϟ', 6 / 14]], '回能 清空猎杀框');
  add('bars', '清框暴击', 'Box clear critical',
    '清完一个起初至少有 8 艘的手动框，有机会让水滴以 1.5 倍速飞行 3 秒。S 框触发概率最高。',
    'Clear a manual box that started with 8 or more ships for a chance at 1.5× speed for 3 seconds. S boxes have the best odds.',
    [['S', '32%', .32], ['A', '22%', .22], ['B / C', '12%', .12]], '超频 crit');
  add('burst', '聚变暴击', 'Fusion critical',
    '水滴执行手动猎杀时，每满 35 连穿就有机会引发额外殉爆。触发时水滴加速，并恢复 8 点能量。',
    'During a manual hunt, every 35th hit in a chain can trigger extra explosions, a speed boost and 8 energy.',
    t('35 连穿','35 hits'), '链式过热 殉爆 crit');
  add('crit', '极限追击暴击', 'Pursuit critical',
    '载人战舰进入前进四满 0.45 秒后，水滴在图示距离内追击有 30% 的机会获得双倍速度，持续 2.2 秒。独立冷却 18 秒。',
    'Once a crewed ship has flown for 0.45 seconds in Ahead Four, pursuit at the range shown has a 30% chance to grant double speed for 2.2 seconds. Separate 18-second cooldown.',
    null, '追杀 双倍速 crit');

  category = 'fleet';
  add('salvo', '电磁急停 · Q', 'EM Brake · Q',
    '附近最多 16 艘战舰向水滴齐射电磁弹。通常能将水滴减速至原速的 32%，持续 2.6 秒，给突围舰争取时间。',
    'Up to 16 nearby ships fire an electromagnetic salvo. It normally slows the Droplet to 32% speed for 2.6 seconds, buying time for launch.',
    null, '舰队Q 电磁弹 减速 齐射');
  add('fill', '超压注液 · E', 'Overpressure · E',
    '加快舰队的逃逸准备。所有蓝圈通常立即增加 28 个百分点，已经转黄的舰船则缩短 1.3 秒点火倒计时。',
    'Accelerates launch preparation across the fleet. Normally adds 28 percentage points to all blue rings and cuts 1.3 seconds from gold countdowns.',
    null, '舰队E 加速注液 加快注液');
  add('martyrs', '舍身铸云 · Space', 'Cloud Blackout · Space',
    '舰队牺牲 2–8 艘战舰冲向水滴。命中后形成金属云，打断水滴的猎杀路线，为其他战舰争取起飞时间。',
    'The fleet sacrifices 2–8 ships to rush the Droplet. On impact they form a metal cloud that breaks its route, giving other ships time to launch.',
    'Space', '舰队大招 自牺牲 空格');
  add('cloud', '致盲金属云', 'Blinding metal cloud',
    '舍身铸云命中后，水滴失去锁定，在云内无序折返，通常持续 4.5 秒。云中的水滴仍能撞毁战舰。',
    'After Cloud Blackout hits, the Droplet loses its lock and zigzags inside the cloud, usually for 4.5 seconds. It can still hit ships there.',
    null, '迷航 困住 致盲 金属云');
  add('debris', '残骸云', 'Debris cloud',
    '战舰爆炸后留下的碎片区。前进四战舰穿过浓密残骸时，航速降到原来的 62%。选择突围位置时要留意前方航道。',
    'Wreckage left by exploding ships. Dense debris cuts Ahead Four flight to 62% speed. Check the path ahead when choosing where to launch.',
    null, '碎片 金属残骸云');
  add('bars', '指挥算力', 'Command power',
    '舰队技能共用的资源，开局 50 点。手动突围框的第一艘战舰起飞时回收 6 点。每艘载人战舰逃逸再回收 2 点。',
    'Fleet skills share a pool that starts at 50. The first launch in each manual breakout box restores 6. Each crewed escape restores another 2.',
    [['Q', '30', .3], ['E', '35', .35], ['Space', '50', .5]], 'ϟ 舰队能量');
  add('keys', '技能暴击', 'Fleet skill critical',
    '舰队技能有机会触发强化效果，如超压注液一次推进 44 个百分点。三项技能共用 18 秒暴击冷却，期间仍可使用普通效果。',
    'Fleet skills can trigger stronger effects, such as a 44-point fill boost. An 18-second cooldown applies to criticals across all three skills. Normal casts remain available.',
    [t('暴击','Crit'), '18 s', t('可暴击','Ready')], '冷却时间 CD crit cooldown');
  add('states', '逃生暴击', 'Escape critical',
    '在舰队局里，载人战舰起飞满 0.45 秒并被水滴逼近时，有机会突然提速 85%，持续 1.8 秒。绝境期触发机会更高。',
    'In fleet play, a crewed ship at least 0.45 seconds into flight can surge by 85% for 1.8 seconds if the Droplet closes in. The odds improve in the last stand.',
    ['flight', 0, '1×', 'flight', 0, '1.85×', '→'], '逃逸暴击 crit');

  category = 'report';
  add('boats', '有生逃逸', 'Crewed escapes',
    '成功脱离战场且仍有船员存活的战舰数。战报把过载死舰单列在 † 后。获救人数还会计入救生艇带走的人员。',
    'Ships that leave the battle with living crews. Overloaded hulls appear separately under †. The rescued crew total also includes lifeboat survivors.',
    true, '已逃逸 活舰 获救人数 救生艇 †');
  add('keys', '均舰航程', 'Distance per kill',
    '水滴总航程除以已歼灭舰数。例如飞行 9,500 km，歼灭 100 艘，均舰航程就是 95 km。',
    'Total distance traveled by the Droplet divided by ships destroyed. Flying 9,500 km for 100 kills gives 95 km per kill.',
    ['9500 km', '÷ 100', '95 km'], '平均航程 已歼灭 km/kill');
  add('bars', '邮差效率', 'Postman efficiency',
    '歼灭至少 50 艘后开始计算这项加分。歼灭数相同时，均舰航程越短加分越高。降到 95 km 或更低就能拿到该歼灭数下的最高加分。',
    'This bonus starts at 50 kills. For the same kill count, shorter travel per kill scores more. At or below 95 km per kill you get the maximum for that count.',
    [['95 km', '100%', 1], ['178 km', '50%', 82 / 165], ['260 km', '0%', 0]], '效率分 航程加分');
  add('ranks', '战局评级 · SSS', 'Battle rank · SSS',
    '水滴要歼灭至少 1,880 艘且最多放走 2 艘载人战舰。人类舰队要让至少 120 艘载人战舰逃逸。战场清空时结算，单局上限为 ' + MATCH_SECONDS / 60 + ' 分钟。',
    'The Droplet needs at least 1,880 kills and at most 2 crewed escapes. The fleet needs 120 crewed escapes. The match ends when the field clears or after ' + MATCH_SECONDS / 60 + ' minutes.',
    null, '评分 结算 分数 等级 排名 上限 时长 score time limit');
  add('timeline', '关键帧', 'Key moments',
    '战报里可以回看的战局节点，例如首次逃逸、最高连穿。沿时间线回到这些时刻，能看清失手前水滴或舰队的位置。',
    'Saved points in a battle, such as the first escape or longest chain. Return to them on the timeline to see where the ships and the Droplet were.',
    null, '关键时刻 录像 回放 replay keyframe');
  add('keys', '战局种子', 'Battle seed',
    '决定开局条件和随机序列的代码。同一种子可以重试相同开局。录像还保存了玩家下令的时刻和内容，才能重现整场战斗。',
    'A code that sets the starting conditions and random sequence. Reuse it to retry an opening. Replays also store timed player orders to reconstruct the whole battle.',
    [t('种子','Seed'), t('指令','Orders'), t('回放','Replay')], '种子码 随机 每日同局 录像 回放 replay');
  add('keys', '每日竞技场', 'Daily Arena',
    '同一天的玩家共用一枚战局种子，方便比较相同开局下的不同选择。每日按 UTC 零点刷新，即北京时间早上 8 点。',
    'Everyone uses the same seed for the day, so you can compare decisions from the same opening. The seed changes at midnight UTC.',
    ['UTC', '00:00', t('新种子','Seed')], '每日同局 每日战局 每日挑战 UTC 每日种子 daily battle daily seed');
  add('keys', '录像分享码', 'Replay code',
    '以 DDR1 开头的一段文字，保存了重现战局所需的数据。在录像导入框粘贴分享码或完整链接，就能观看这场对局。',
    'A string starting with DDR1 that holds the data needed to replay a match. Paste the code or the full link into the replay importer to watch it.',
    ['DDR1', t('导入','Import'), t('回放','Replay')], 'DDR1 录像码 导入录像 分享链接 回放');
  return notes;
}
