// Each note pairs one decision with a diagram. Keep copy short enough for the three-second cycle.
import { BATTLE_CFG, BRAKE_WINDOW_SECONDS, BRAKE_COOLDOWN, OVERPRESS_COOLDOWN, CLOUD_COOLDOWN, FLEET_COOLDOWN_RATE } from '../core/world.js';

export function pauseNotes(side, t, touch, trackpad = false) {
  const cfg = BATTLE_CFG;
  const notes = [];
  function add(category, art, zhTitle, zh, enTitle, en, data) {
    notes.push({ category, art, title: t(zhTitle, enTitle), body: t(zh, en), data });
  }
  const drag = touch ? t('单指拖动', 'Drag with one finger') : trackpad ? t('按住左键拖动', 'Left-drag') : t('按住鼠标右键拖动', 'Right-drag');
  const tap = touch ? t('轻点', 'Tap') : trackpad ? t('单击左键', 'Left-click') : t('单击鼠标右键', 'Right-click');
  if (side === 'droplet') {
    add('basics', 'strip', '贴着一排战舰拉框', drag + '，沿密集舰列框住至少 12 艘。细长的 S 级框内速度可达 1.30 倍。',
      'Follow a single row', drag + ' along a dense row of 12 or more ships. A narrow S strip gives 1.30× speed.');
    add('basics', 'grade', '松手前，先看框线', '亮白 S 级最快，橙红 C 级最慢。看到红框，试着收掉空白再松手。',
      'Read the box grade', 'White S is fastest. Red C is slowest. Trim empty space before releasing a red box.');
    add('strategy', 'rings', '黄圈比蓝圈更急', '蓝圈还在注液，黄圈已进入点火倒计时。距离相近时先框黄圈。',
      'Gold rings go first', 'Blue rings are filling. Gold rings are counting down to launch. At equal range, box gold first.');
    add('strategy', 'chase', '前进四也能拦截', '框住尾迹前端的战舰，用 Q 追击。它飞满 ' + cfg.aheadFourEscapeDuration + ' 秒或触及逃逸线就会脱离。',
      'Pursue Ahead Four', 'Box the ship at the head of the trail. Dash with Q before it reaches the ring or flies for ' + cfg.aheadFourEscapeDuration + ' s.');
    add('advanced', 'crit', '追击时的双倍速', '载人舰进入前进四满 0.45 秒后，在图示距离内追击有机会暴击。独立冷却 18 秒。',
      'A critical burst', 'Once a crewed ship has flown in Ahead Four for 0.45 s, pursuit in this range can trigger a burst. Cooldown is 18 s.');
    add('endgame', 'abandoned', '灰色弃舰，留到最后', '灰色虚线圈里的舰体已经断电，无法逃逸。优先拦截还在点火的战舰。',
      'Skip abandoned hulls', 'A gray dashed ring marks an unpowered hull. It cannot escape. Catch ships at ignition first.');
    add('strategy', 'priority', '同框时，水滴先追谁', '把相邻目标一起框住。水滴优先追前进四，再拦点火和注液中的战舰。',
      'Know the pursuit order', 'Inside the same box, the Droplet prioritizes Ahead Four, then ignition, then ships still filling.');
    add('advanced', 'route', '水滴在框内，Q 会找谁', '水滴已进入猎杀框时，按 Q 会优先寻找紧急突围目标。要指定远处目标，先框再冲。',
      'Aim your dash', 'Inside a box, Q looks for urgent breakouts. To choose a distant target yourself, box it before dashing.', 'Q');
    add('basics', 'quick', '点一下，追单舰', tap + '瞄准正在突围的战舰，水滴会在附近寻找突围目标，自动生成小框。',
      'Pick off a lone ship', tap + ' near a fleeing ship. The Droplet looks for a nearby breakout and draws a small box.', false);
    if (!touch) add('advanced', 'route', '提前排好下一框', '按住 Shift，' + drag + '预排下一框。当前框清完后自动接上。',
      'Queue your next box', 'Hold Shift and ' + drag.toLowerCase() + ' to queue a box for the next sweep.', 'Shift');
    else add('advanced', 'route', '换框会立刻转向', '想让水滴扫完这一排，就等它清框后再单指拉下一框。',
      'Time your next order', 'A new box redirects the Droplet immediately. Let the current sweep finish before drawing the next one.', '→');
    add('basics', 'auto', '别让水滴一直巡航', '灰色虚线框是自动续航区，框内速度只有 0.78 倍。主动框选接管路线。',
      'Take over from auto', 'A dashed box means auto-sweep at 0.78× speed. Draw a fresh box to take control.');
    add('advanced', 'bars', '清完一框再换目标', '手动框住至少 8 艘并清框，S 级回收 14 点推进能量，A 级回收 6 点。',
      'Finish the sweep', 'Clear a manual box of 8 or more ships for an energy refund.', [['S', '+14', 1], ['A', '+6', 6/14]]);
    add('advanced', 'bars', '清框也能触发暴击', '手动框选至少 8 艘并清框，有机会获得 3 秒的 1.5 倍速。S 级最容易触发。',
      'Sweep for a speed burst', 'Clear a manual box of at least 8 ships for a chance at 1.5× speed for 3 s. S gives the best odds.',
      [['S', '32%', .96], ['A', '22%', .66], ['B / C', '12%', .36]]);
    add('strategy', 'burst', '冲进密集舰群再开大', '进入舰群后按 Space，利用银光巨龙的 ' + cfg.dragonDuration + ' 秒连爆清扫相邻战舰。',
      'Dive in before Space', 'Trigger Silver Dragon inside a tight formation. Use its ' + cfg.dragonDuration + ' s of chain blasts on nearby ships.', 'Space');
    add('advanced', 'keys', '留够开大的能量', '银光巨龙需要 65 点。能量满时，先用一次 Q 仍够开大。',
      'Save enough for Space', 'Silver Dragon costs 65. From full energy you can dash once and still afford it.', ['100', 'Q −30', '70']);
    add('advanced', 'keys', '强光之后再冲刺', 'E 和 Q 合计消耗 55 点。技能共用 0.48 秒间隔，按完 E 稍等再按 Q。',
      'Space out your skills', 'E and Q cost 55 together. Wait for the shared 0.48 s cooldown before dashing.', ['E', '0.48 s', 'Q']);
    add('advanced', 'states', '强光能拖慢蓝圈', 'E 让未免疫的蓝圈最多回退 20 个百分点，随后暂停注液 2.6 秒。',
      'Stall a blue ring', 'E knocks up to 20 percentage points off a non-immune blue ring and stalls it for 2.6 s.', ['blue', .7, '70%', 'stall', .5, '50%', 'E']);
    add('strategy', 'states', '抢在黄圈消失前按 E', '未免疫的黄圈退回 86% 蓝圈，暂停 1.95 秒。趁机重新框选。',
      'Reset ignition', 'E resets a non-immune gold ring to 86% blue and stalls it for 1.95 s.', ['gold', .2, t('点火','Ignition'), 'stall', .86, '86%', 'E']);
    add('strategy', 'radar', '找不到蓝圈时扫全场', '强光覆盖整个战场。按 E 后有 ' + cfg.flareDuration + ' 秒观察分散在远处的突围舰。',
      'Scan for distant groups', 'E reveals distant launch groups across the field for ' + cfg.flareDuration + ' seconds. Check both flanks.', 'E');
    add('advanced', 'keys', '被减速时也能用强光', '电磁弹让航速骤降时，E 能清除当前减速。密集舰群里也可用 Space。',
      'Shake off a slowdown', 'E clears an active slowdown. Inside a cluster, Space also clears it and starts chain blasts.', ['↓', 'E', '↑']);
    add('advanced', 'states', '截杀也能补能量', '直接击毁注液或点火中的战舰，每艘回收 3 点。直接截杀前进四可回收 20 点。',
      'Intercept to refuel', 'Direct hits restore 3 energy during filling or ignition, and 20 in Ahead Four.', ['blue', .6, '+3', 'flight', 1, '+20', '']);
    add('advanced', 'burst', '连穿 35 艘的机会', '手动猎杀时，每满 35 连穿有机会触发聚变暴击，额外回收 8 点能量。',
      'Build a chain of 35', 'Each multiple of 35 in a manual sweep can trigger a fusion burst and restore 8 energy.', '35   ·   18%');
    add('scoring', 'keys', '别让连穿断在路上', '命中燃料舱会重置 2.2 秒连穿计时。下一框尽量选近处。',
      'Keep the chain alive', 'Fuel-core hits reset the 2.2 s chain timer. Choose a nearby group for the next sweep.', ['01', '2.2 s', '02']);
    add('scoring', 'route', '少走折返路', '歼灭至少 50 艘后，平均每舰航程会影响得分。相同战果下，航程越短越好。',
      'Cut wasted travel', 'After 50 kills, shorter travel per kill earns a larger efficiency bonus for the same result.', 'km');
    add('endgame', 'radar', '残局多看另一侧', '舰队在残局会分成小队，尝试从相距很远的两翼同时突围。',
      'Check the opposite flank', 'Late in battle, small groups can launch together from opposite sides. Look beyond your current box.', '↔');
    add('endgame', 'states', '红焰是追击的好时机', '前进四起飞后的头 2 秒是红焰。趁它还在加速，尽早截住。',
      'Catch the red trail', 'The first 2 seconds of Ahead Four leave a red trail. Close in while the ship is accelerating.', ['red', 1, '0–2 s', 'flight', 1, '2 s +', '→']);
    add('scoring', 'bars', '拦截优先于连穿', '少放走 1 艘载人舰，比连穿更重要。最高连穿计入战术表现，上限 120 艘。',
      'Intercept before chaining', 'One fewer escape beats any chain. Only your longest chain counts, up to 120 ships.', [['60', '50%', .5], ['120', '100%', 1]]);
    add('scoring', 'keys', '斩矛回能', '直接截杀前进四可回收 20 点能量。斩矛和深海击杀合计前 25 艘计入战术表现。',
      'Spear cuts', 'A direct Ahead Four kill restores 20 energy. Up to 25 spear cuts and Deep Sea kills combined count toward tactics.', ['Q', '✦', '+20 ϟ']);
    add('scoring', 'bars', '拉好前 10 个 S 框', '前 10 个手动 S 框计入战术表现，之后仍可提速和清框回能。',
      'Make the first ten count', 'Up to ten manual S boxes count toward tactics. Later boxes still boost speed and can restore energy.', [['S × 5', '50%', .5], ['S × 10', '100%', 1]]);
    add('scoring', 'keys', '水滴的 SSS 门槛', '歼灭至少 1,880 艘，并把载人舰逃逸数压到 2 艘以内。',
      'Aim for SSS', 'Destroy at least 1,880 ships and allow at most two crewed ships to escape.', ['≥1,880', '≤2', 'SSS']);
  } else {
    add('basics', 'breakout', '从远处的小队开始', drag + '，紧框远离水滴的 4–12 艘。常规阶段 S 框注液倍率为 1.24。',
      'Start with a distant group', drag + ' tightly around 4–12 distant ships. An S box gives a 1.24× fill multiplier before Last Stand.');
    add('strategy', 'split', '用两个突围槽牵制水滴', '每框占 1 槽。第一组注液时，底栏还有金色短格，就能在另一翼再开一框。',
      'Use two breakout slots', 'Each box uses one slot. If a gold bar remains as the first group fills, open a second box on the opposite flank.');
    add('advanced', 'fill', '多组注液，一起加速', '等几组蓝圈同时出现再用 E。每个蓝圈通常前进 28 个百分点。',
      'Boost multiple groups', 'Use E while several blue rings are active. Each normally gains 28 percentage points of fill.');
    add('strategy', 'salvo', '齐射，掩护突围', '水滴扑向突围框时用 Q。附近最多 16 艘战舰齐射电磁弹，通常让水滴降至原速的 32%。',
      'Slow the pursuit', 'Use Q as the Droplet closes in. Up to 16 nearby ships fire an EM salvo, normally slowing it to 32% speed.');
    add('strategy', 'cloud', '等水滴靠近再铸云', '用 Space 牺牲 2–8 艘战舰铸云。首次命中致盲 4 秒，后续撞击不续时。',
      'Time the cloud', 'Space sacrifices 2–8 ships to form a cloud. The first hit blinds for 4s. Later hits do not extend it.');
    add('endgame', 'last', '绝境中，单舰也能突围', '进入绝境后，紧框 1–8 艘也能拿到 S 级，注液倍率可达 1.34。',
      'A lone ship can escape', 'In Last Stand, even 1–8 ships in a tight box can earn an S grade with a 1.34× fill multiplier.');
    add('basics', 'keys', '开场先看哪边受创', '开场倒计时 10 秒，战损超过 18% 可提前接管。看清哪边受创，接管后从另一侧突围。',
      'Watch the opening hits', 'Command unlocks after a 10 s countdown or earlier if losses exceed 18%. Break out on the flank opposite the hits.', ['10', '05', '00']);
    add('basics', 'quick', '来不及拖动时点选', '指挥解锁后，' + tap + '一小群战舰，就能在落点附近快速开框。',
      'Give a quick order', 'Once command unlocks, ' + tap.toLowerCase() + ' a group to place a compact breakout box.', true);
    add('basics', 'bars', '太小的框也有代价', '常规阶段只框 1–3 艘会判为 T 级。附近有余舰时，尽量凑到 4 艘。',
      'Four beats three', 'Before Last Stand, 1–3 ships get a slower T grade. Include a fourth ship if you can.', [['T   1–3', '0.88×', .62], ['S   4–12', '1.24×', .88]]);
    add('basics', 'capacity', '一个框最多 24 艘', '框内可用战舰超过 24 艘时，只有最靠近框中心的 24 艘会执行突围。',
      'Center your box', 'Only the 24 eligible ships nearest the center of a large box receive the order.');
    add('strategy', 'bars', '大框更早暴露', '远离水滴且没有强光时，S 框通常到 74% 注液才暴露，C 框在 16% 就可能暴露。',
      'Large boxes stand out', 'Far from the Droplet without a flare, S groups stay hidden longer. The bars show fill at detection.',
      [['S', '74%', .74], ['A', '54%', .54], ['B', '34%', .34], ['C', '16%', .16]]);
    add('strategy', 'range', '先看水滴离框有多远', '框中心距水滴不足 950 km 时，即使 S 框也会产生高热信号。',
      'Give the box room', 'A box centered within 950 km of the Droplet gives off a strong signal, even with an S grade.', '950 km');
    add('strategy', 'decoy', '用大框引开水滴', '在一侧拉高热大框吸引水滴，另一侧用紧凑的 S 框悄悄注液。',
      'Draw it away', 'A hot, wide box can draw the Droplet toward one flank while a tight S group fills on the other.');
    add('basics', 'slots', '留意底栏的突围槽', '常规有 3 个突围槽。整组起飞或损失后，底栏会亮起一个金色短格，提醒你可以补框。',
      'Watch the slots', 'You start with three slots. A gold bar lights up when a group launches or is lost. You can now open another box.', 3);
    add('strategy', 'slots', '自动框可以让位', '自动框也计入可用突围槽。没有空槽时，新画的手动框会替换自动框。',
      'Replace an auto box', 'AUTO slots count as free. When all slots are occupied, your next box replaces an automatic one.', 0);
    add('advanced', 'states', '黄圈也能加速', '已经开始点火时用 E，通常能把倒计时缩短 1.3 秒。越接近零，收益越小。',
      'Speed up ignition', 'E normally cuts 1.3 s from an active ignition countdown. Use it before the ring nearly runs out.', [
        'gold', 1, cfg.deepSeaIgniteTime + ' s', 'gold', 1 - 1.3 / cfg.deepSeaIgniteTime, (cfg.deepSeaIgniteTime - 1.3).toFixed(1) + ' s', 'E',
      ]);
    add('advanced', 'keys', '一次开框，一次回能', '每个手动突围框的首舰起飞时回收 6 点算力。每艘载人舰突围再加 2 点。',
      'Earn power on launch', 'The first launch from each manual box restores 6 power. Each crewed escape adds 2 more.', [t('首舰','First'), '+6', '+2 / ' + t('舰','ship')]);
    add('endgame', 'bars', '绝境时留意技能栏', '余舰低于 18% 时冷却加快至 1.38 倍，铸云约 9 秒可再用。',
      'Watch the faster cooldowns', 'Below 18% remaining, cooldowns run at 1.38×. Space can be ready again in about 9 seconds.',
      [['Q', BRAKE_COOLDOWN], ['E', OVERPRESS_COOLDOWN], ['Space', CLOUD_COOLDOWN]].map(([key, cd]) =>
        [key, '≈' + (cd / FLEET_COOLDOWN_RATE).toFixed(1) + ' s', cd / CLOUD_COOLDOWN]));
    add('advanced', 'bars', '红框一亮，立即按 Q', `前进四载人舰遭穿刺时，红框和双音最多提前 ${BRAKE_WINDOW_SECONDS} 秒预警。此时 Q 必定打断穿刺。其他时候需要暴击才能打断。`,
      'Red brackets? Press Q', `Two tones warn of a Snap at a crewed Ahead Four ship up to ${BRAKE_WINDOW_SECONDS} s before impact. Q interrupts during the warning. Otherwise it takes a crit.`,
      [['Q', BRAKE_WINDOW_SECONDS + ' s', .7], ['Q ✦', '26%', .26]]);
    add('advanced', 'range', '齐射需要附近有舰', 'Q 只能召集距水滴 2,200 km 以内的战舰。等它靠近舰群再下令。',
      'Check salvo range', 'Q needs ships within 2,200 km of the Droplet. Let it approach the fleet first.', '2,200 km');
    add('advanced', 'keys', '别把齐射打在巨龙上', '银光巨龙持续期间，水滴会忽略减速。若前进四亮红框，仍可按 Q 打断穿刺。',
      'Wait out Silver Dragon', 'The Droplet ignores slows while Silver Dragon is active. Q can still stop a Snap during a red warning.', ['Space', '···', 'Q']);
    add('advanced', 'keys', '提前为金属云存算力', '开局有 50 点算力，刚好够用一次 Space。先用 Q 就得等回充。',
      'Keep a cloud in reserve', 'You start with exactly enough power for Space. Firing Q first means waiting for a recharge.', ['50', 'Q −30', '20']);
    add('strategy', 'martyrs', '铸云也要留意余舰', 'Space 优先征召未注液的机动舰。空闲舰不足 8 艘时，注液中的战舰也可能被选中。',
      'Count spare ships', 'Space prefers free ships. With fewer than eight available it may also take ships that are filling.');
    add('advanced', 'bars', '技能暴击共用冷却', 'Q、E 或 Space 触发暴击后，三项技能有 18 秒无法再次暴击，普通效果仍可使用。',
      'Critical hits share a timer', 'A critical Q, E or Space starts an 18 s critical cooldown for all three. Normal casts still work.',
      [['Q', '26%', .78], ['E', '26%', .78], ['Space', '25%', .75]]);
    add('advanced', 'states', '超压注液的暴击', 'E 暴击时，蓝圈一次前进 44 个百分点，已经开始的点火倒计时缩短 2.2 秒。',
      'An overpressure critical', 'A critical E adds 44 percentage points of fill and cuts 2.2 s from active ignition countdowns.', ['blue', .45, '45%', 'blue', .89, '89%', 'E ✦']);
    add('advanced', 'bars', '铸云暴击能返还算力', 'Space 暴击会返还 20 点算力，金属云的持续时间也延长到 5 秒。',
      'A stronger cloud', 'A critical Space refunds 20 power and extends the cloud to 5 seconds.', [['Space', '4 s', .8], ['Space ✦', '5 s', 1]]);
    add('endgame', 'bars', '绝境中的逃生暴击', '载人舰起飞满 0.45 秒后被水滴贴近，有机会加速 85%，持续 1.8 秒。绝境时机会更高。',
      'A close escape', 'From 0.45 s after launch, a close pursuit can give a crewed ship 85% extra speed for 1.8 s. Odds rise in Last Stand.', [['≤520 km', '32%', .64], ['≤620 km ✦', '46%', .92]]);
    add('endgame', 'slots', '余舰 ≤22% 时多开一框', '进入绝境后，第 4 个突围槽解锁。留意远处还没开始注液的散舰。',
      'Use the fourth slot', 'With 22% or less of the fleet left, Last Stand unlocks a fourth slot. Look for stragglers on the far flank.', 4);
    add('endgame', 'keys', '起飞后还要掩护', '进入前进四的载人舰要飞满 ' + cfg.aheadFourEscapeDuration + ' 秒或抵达逃逸线才算脱险。必要时用 Q 掩护。',
      'Cover the final stretch', 'Crewed ships need ' + cfg.aheadFourEscapeDuration + ' s in Ahead Four or must reach the ring. Use Q to cover them.', ['Q', cfg.aheadFourEscapeDuration + ' s', '✓']);
    add('scoring', 'bars', '看突围数冲评级', '载人舰突围 10 艘达到 A 级，30 艘达到 S 级，120 艘达到 SSS 级。',
      'Count crewed escapes', 'Get 10 crewed ships out for A, 30 for S or 120 for SSS.', [['A', '10', 10/120], ['S', '30', .25], ['SSS', '120', 1]]);
  }

  add('basics', 'slow', '拉框时可以慢慢瞄准', '拖动选框时，战局会逐渐放慢到 0.28 倍速。松手前再检查一次选区。',
    'Take time to aim', 'Dragging a box slows the battle toward 0.28× speed. Check your selection before releasing.');
  add('basics', 'map', '用小地图跳转', touch ? '轻点右下角小地图即可跳到远处。拖动白色视口框，沿途查看战况。' : '按 M 展开小地图。左键点击或拖动，就能把主镜头移到另一侧。',
    'Jump across the field', touch ? 'Tap the minimap to jump, then drag the white viewport to scout nearby groups.' : 'Press M to open the minimap. Left-click or drag to move the main view.');
  add('basics', 'pan', '移镜头，保留原指令', touch ? '用双指一起拖动画面，单指留给框选。' : trackpad ? '右键拖动或用方向键移图。' : '按住左键或中键拖动，也可用方向键移图。',
    'Pan without new orders', touch ? 'Drag with two fingers to move the camera. Save one finger for box selection.' : trackpad ? 'Right-drag or use arrow keys to pan.' : 'Left or middle drag to pan, or use arrow keys.');
  if (touch) {
    add('advanced', 'mapOrder', '两步操作远处舰群', '先轻点小地图跳转，再在主画面单指拉框，就能迅速切换到另一侧。',
      'Reach a distant group', 'Tap the minimap to jump to the far side, then use one finger to draw a box on the main view.');
  } else {
    add('advanced', 'mapOrder', '小地图也能下令', side === 'fleet' ? '指挥解锁后，右键单击小地图上的舰群，直接在远处开突围框。' : '右键单击小地图上的突围舰，直接下达拦截指令，无需先移动镜头。',
      'Order from the minimap', side === 'fleet' ? 'After command unlocks, right-click a group on the minimap to start a distant breakout.' : 'Right-click a breakout on the minimap to order an intercept without moving the camera.');
  }
  add('basics', 'zoom', '缩远，找到逃逸线', (touch ? '双指捏合' : trackpad ? '双指向下滚动' : '向下滚动鼠标滚轮') + '缩小视野。大虚线圆是半径 3,200 km 的逃逸线。',
    'Find the escape ring', (touch ? 'Pinch inward' : 'Scroll down') + ' to zoom out. The dashed ring marks the 3,200 km escape radius.');
  add('basics', 'scope', '一边看全局，一边看近景', touch ? '展开左上角跟拍小窗，切换倍率。主画面可以继续观察全局。' : '按 V 切换跟拍小窗倍率，主镜头仍可保留全局视野。',
    'Keep the big picture', touch ? 'Open the tracking scope at top left and switch magnification without changing the main view.' : 'Press V to change the tracking scope zoom without moving the main view.');
  add('basics', 'fleets', '认舰型，看战损', '双叉、尖锥和后掠翼分别对应亚洲、北美和欧洲舰队。顶部同色短条显示各舰队余量。',
    'Read the three fleets', 'Match the fork, wedge and swept wings to the colored fleet bars at the top of the screen.');
  add('strategy', 'heroes', '留意两艘特殊战舰', '量子号和青铜时代号注液快 18%。青铜时代号进入前进四后还有 22% 的速度加成。',
    'Watch the flagships', 'Quantum and Bronze Age fill 18% faster. Bronze Age also gains 22% speed in Ahead Four.');
  add('scoring', 'states', '紫色尾焰代表过载', '暗紫尾焰表示船员已因过载遇难。空舰越界不计入成绩。',
    'Spot a violet trail', 'Violet means the crew died from overload. These ships do not count as crewed escapes.',
    ['violet', 1, t('过载死舰 †','Crew lost †'), 'flight', 1, t('载人舰','Crewed'), '']);
  add('endgame', 'debris', '穿过残骸云会减速', '前进四战舰穿过浓密残骸云时，速度会降至原来的 62%。',
    'Debris slows a launch', 'A ship in Ahead Four slows to 62% speed inside dense debris clouds.');

  return notes;
}
