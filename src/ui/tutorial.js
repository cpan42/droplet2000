import { trainingResult } from './training.js';
import { platform } from '../core/platform.js';

export function lessonCopy(step, side, lang, skipped = false) {
  const en = lang === 'en';
  const fleet = side === 'fleet';
  const touch = platform.getViewport().isTouch;
  const pick = (zh, english) => en ? english : zh;
  const drag = touch ? pick('单指拖动', 'Drag one finger') : pick('按住鼠标右键拉框', 'Drag with the right mouse button');
  const use = (key, zh, english) => touch ? pick('点「' + zh + '」', 'Tap ' + english) : pick('按一下 ' + key, 'Press ' + key);
  const prompt = {
    dragon: use('Space', '银光巨龙', 'Silver Dragon'),
    flare: use('E', '强光扫深海', 'Deep-Sea Flare'),
    dash: use('Q', '锐角穿刺', 'Apex Snap'),
    boost: use('E', '超压注液', 'Overpressure'),
    brake: use('Q', '电磁急停', 'EM Brake'),
    cloud: use('Space', '舍身铸云', 'Cloud Blackout'),
  }[step.id];
  const zoom = touch ? pick('双指张开放大，捏合缩小', 'Spread two fingers to zoom in, pinch to zoom out')
    : pick('滚动鼠标中键（滚轮），向上放大，向下缩小', 'Scroll the mouse wheel up to zoom in or down to zoom out');
  const pan = touch ? pick('双指拖动画面', 'Drag with two fingers') : pick('按住鼠标左键或中键拖动', 'Drag with the left or middle mouse button');
  const resource = fleet ? pick('指挥算力', 'command power') : pick('推进能量', 'propulsion energy');
  const scenes = {
    intro: fleet ? {
      title: pick('带领舰队突围', 'Lead the fleet out'),
      body: pick('舰队起初无法发现水滴，盲视期最长 15 秒战局时间，实战中约等 10 秒。指挥权解锁后，框选一支小队，掩护它们完成深海注液、点火进入前进四。', 'The fleet cannot detect the Droplet or take orders for up to 15 battle seconds (about 10 seconds in a regular match). Once command unlocks, box a squad and protect it through Deep Sea preparation and launch into Ahead Four.'),
    } : {
      title: pick('认识水滴', 'Meet the Droplet'),
      body: pick('由你框选目标，水滴会自动规划穿刺路线。优先拦截正在深海注液的战舰，阻止它们进入前进四逃逸。', 'Box your targets. The Droplet flies the route. Intercept ships preparing for Deep Sea before they launch into Ahead Four.'),
    },
    arrival: {
      title: pick('水滴入场 · 盲视期', 'First contact · Blind window'),
      task: pick('舰队还没发现水滴，暂时无法下令。留意消失的战舰和上方的战损。', 'The fleet has not detected the Droplet yet. Watch ships disappear and losses rise until command unlocks.'),
    },
    status: {
      title: pick('上方 · 战局状态', 'Top bar · Battle status'),
      task: pick((fleet ? '水滴已现身，指挥权已解锁。' : '') + '顶部显示用时、战损和逃逸数，色带表示三支舰队的剩余兵力。右上角可静音、查手册、重开或暂停。',
        (fleet ? 'Droplet detected. Command unlocked. ' : '') + 'Track time, losses, escapes and each fleet’s strength here. Find sound, the manual, restart and pause on the right.'),
    },
    skills: {
      title: pick('下方 · 技能区', 'Bottom bar · Skills'),
      task: pick('技能共用' + resource + '。ϟ 表示消耗，秒数表示持续时间或冷却倒计时。' + (touch ? '实操时轻点技能施放。' : '实操时按 Q、Space、E 或点击技能施放。'),
        'Skills share ' + resource + '. Check costs (ϟ) and timers here. ' + (touch ? 'Tap a skill during the drill.' : 'Use Q, Space and E or click a skill during the drill.')),
    },
    optics: {
      title: pick('左上 · 放大镜头', 'Upper left · Close-up camera'),
      task: pick('小窗跟随水滴，放大显示附近的战舰与碰撞。' + (touch ? '点小窗下方的倍率按钮切换放大模式。' : '按 V 切换放大模式。'),
        'This camera follows the Droplet and shows nearby ships and impacts. ' + (touch ? 'Tap the zoom control below it to change magnification.' : 'Press V to change magnification.')),
    },
    map: {
      title: pick('右下 · 战场缩略图', 'Lower right · Minimap'),
      task: pick('白框是当前视野。' + (touch ? '轻点或拖动缩略图，快速移动视角。' : '左键点击或拖动缩略图，快速移动视角。按 M 收起或展开。'),
        'The white frame shows your view. ' + (touch ? 'Tap or drag on the map to move the camera.' : 'Click or drag to move the camera. Press M to hide or show the map.')),
    },
    zoom: {
      title: pick('缩放视野 · 深空逃逸线', 'Zoom · Escape line'),
      task: pick(zoom + '。舰队在大圆内活动，金色虚线是半径 3,600 公里的逃逸线。',
        zoom + '. The fleet maneuvers inside the gold escape ring, 3,600 km from the center.'),
    },
    pan: {
      title: pick('移动视角', 'Pan the camera'),
      task: pick(pan + '，看看舰阵两端。点「复位视角」回到舰阵中央。',
        pan + ' to explore both flanks. Choose Reset view to return to the formation.'),
    },
    row: {
      title: pick('切入舰阵', 'Enter the formation'),
      task: pick(drag + '，框住一列战舰后松开。', drag + ' across a row of ships, then release.'),
      done: pick('目标已选定，留意水滴的航迹。', 'Targets marked. Watch the Droplet fly the route.'),
    },
    dragon: {
      title: pick('密集舰群 · 银光巨龙', 'Dense formation · Silver Dragon'),
      task: pick('水滴周围挤满了战舰。' + prompt + '，在密集处引发连锁爆炸。', 'The Droplet is surrounded. ' + prompt + ' to trigger chain blasts in the crowd.'),
      done: pick('舰队开始四散。留意角落里亮起的 5 个蓝圈。', 'The fleet is scattering. Watch for five blue rings in the corner.'),
    },
    flare: {
      title: pick('拖延点火 · 强光扫深海', 'Delay ignition · Deep-Sea Flare'),
      task: pick('角落的 5 艘战舰正在注液。' + prompt + '，让注液进度回退并暂停。', 'Five ships in the corner are preparing to escape. ' + prompt + ' to push back and pause their progress.'),
      done: pick('蓝圈变成了黄虚线，注液暂时中断。', 'The dashed gold rings show that preparation has stalled.'),
    },
    dash: {
      title: pick('抢在点火前 · 锐角穿刺', 'Intercept · Apex Snap'),
      task: pick('教学已框选这片区域。' + prompt + '，优先拦截 5 艘注液舰。', 'The area is boxed for you. ' + prompt + ' to intercept the five preparing ships first.'),
      done: pick('留意白色航迹，水滴正冲向目标。', 'Follow the white trail into the group.'),
    },
    breakout: {
      title: pick('框选突围小队', 'Choose a breakout squad'),
      task: pick(drag + '，框住舰阵角落标出的 5 艘战舰。', drag + ' around the five marked ships in the corner.'),
      done: pick('蓝圈表示正在深海注液，注满后会自动点火。', 'Blue rings show preparation. The ships will launch automatically.'),
    },
    boost: {
      title: pick('抢先点火 · 超压注液', 'Prepare to launch · Overpressure'),
      task: pick('蓝圈还没满。' + prompt + '，加快深海注液。', prompt + ' to fill the blue rings faster.'),
      done: pick('注液进度提高了。留意水滴，它正冲向突围小队。', 'The blue rings advanced. Watch the Droplet close in on your ships.'),
    },
    brake: {
      title: pick('水滴逼近 · 电磁急停', 'Incoming Droplet · EM Brake'),
      task: pick(prompt + '，指挥附近战舰齐射电磁弹，让水滴减速。', prompt + ' to order an EM salvo from nearby ships and slow the Droplet.'),
      done: pick('电磁弹命中，水滴减速了。留意它和小队之间的距离。', 'The salvo slowed the Droplet. Watch the gap between it and your ships.'),
    },
    cloud: {
      title: pick('最后掩护 · 舍身铸云', 'Cover the launch · Cloud Blackout'),
      task: pick('水滴快到突围框了！' + prompt + '，牺牲部分战舰制造干扰云，掩护小队点火。', 'The Droplet is almost at the box! ' + prompt + ' to sacrifice ships for cover as the group launches.'),
      done: pick('观察干扰云和黄圈。倒计时结束，小队就会自动进入前进四。', 'Watch the cloud and the yellow rings. The group launches automatically.'),
    },
    finish: {
      title: pick(skipped ? '练习结束' : '训练完成', skipped ? 'Practice ended' : 'Training complete'),
      body: pick(fleet ? '框选小队，用 E 加快注液。水滴逼近时，按 Q 指挥战舰齐射电磁弹，让水滴减速，再用 Space 掩护点火。' : '舰群密集时用 Space。见到蓝圈先用 E 压制。正式对局中，记得自己框选这组战舰，再用 Q 冲刺。', fleet ? 'Box a small group. Use E to fill the blue rings faster, Q to slow the Droplet with an EM salvo, and Space to cover the launch.' : 'Use Space in a crowd. Stall blue rings with E. In a match, box the group yourself before dashing with Q.'),
    },
  };
  return {
    ...scenes[step.id],
    action: step.id === 'zoom' ? zoom : step.id === 'pan' ? pan : step.box ? drag : prompt,
    view: touch
      ? pick('双指捏合或张开缩放 · 双指拖动画面', 'Pinch to zoom · Two-finger drag to pan')
      : pick('滚轮缩放视野 · 按住鼠标左键拖动画面', 'Scroll to zoom · Left-drag to pan'),
    badge: pick(fleet ? '舰队教学' : '水滴教学', fleet ? 'Fleet training' : 'Droplet training') + '  ' + (step.index + 1) + ' / ' + step.total,
  };
}

export function renderLessonKeys(element, text) {
  element.replaceChildren(...text.split(/\b(Space|E|Q|V|M)\b/).map((part, i) => {
    if (i % 2 === 0) return part;
    const key = document.createElement('kbd');
    key.textContent = part;
    return key;
  }));
}

export function renderLiveOnboardingBeat(step, scene, lang, skipped) {
  const side = scene.world.playerSide;
  const el = id => document.getElementById(id);
  const en = lang === 'en';
  const fleet = side === 'fleet';
  const intro = step.id === 'intro';
  const final = step.id === 'finish';
  const copy = lessonCopy(step, side, lang, skipped);
  el('ob-badge').textContent = copy.badge;
  el('ob-title').textContent = copy.title;
  renderLessonKeys(el('ob-body'), copy.body);
  if (final && !skipped) {
    const { count, total } = trainingResult(scene);
    const result = en ? (fleet ? 'ships launched into Ahead Four' : 'ships intercepted')
      : (fleet ? '艘进入前进四' : '艘被成功拦截');
    const score = document.createElement('span');
    score.textContent = count + ' / ' + total;
    el('ob-title').replaceChildren(score, ' ' + result);
  }
  el('ob-sides').classList.toggle('hidden', !intro);
  el('btn-ob-droplet').textContent = en ? 'Droplet' : '水滴';
  el('btn-ob-fleet').textContent = en ? 'Human fleet' : '人类舰队';
  el('btn-ob-droplet').setAttribute('aria-pressed', String(!fleet));
  el('btn-ob-fleet').setAttribute('aria-pressed', String(fleet));
  el('ob-view').textContent = copy.view;
  el('ob-note').classList.toggle('hidden', !intro);
  el('ob-note').textContent = en ? 'One practice battle · Faster preparation and recharge · No score or replay' : '连续教学战局 · 加快注液与回能 · 不计分，不保存录像';
  el('btn-ob-home').textContent = en ? 'Title screen' : '返回主界面';
  el('btn-ob-skip').classList.toggle('hidden', final);
  el('btn-ob-skip').textContent = en ? 'Play now' : '跳过并开局';
  el('btn-ob-cta').textContent = fleet ? (en ? 'Watch first contact' : '观察水滴入场') : (en ? 'Explore the battlefield' : '认识战场');
  el('btn-ob-cta').classList.toggle('hidden', final);
  el('ob-final-actions').classList.toggle('hidden', !final);
  el('btn-ob-continue-match').textContent = en ? 'Start a match' : '正式开局';
  el('btn-ob-play-fleet').textContent = fleet ? (en ? 'Train as Droplet' : '练习水滴') : (en ? 'Train as fleet' : '练习舰队');
  if (scene.interrupted) {
    el('ob-title').textContent = en ? 'Practice interrupted' : '练习中断';
    el('ob-body').textContent = en ? 'The group missed its window. Try the drill again or start a match.' : '小队错过了演练时机，可以重新练习或直接开局。';
    el('btn-ob-play-fleet').textContent = en ? 'Retry' : '重新练习';
  }
  el('btn-ob-open-tut').textContent = en ? 'Field manual' : '战术手册';
  el('ob-dots').replaceChildren();
  for (let i = 0; i < step.total; i++) {
    const dot = document.createElement('span');
    dot.className = 'ob-dot' + (i === step.index ? ' active' : i < step.index ? ' done' : '');
    el('ob-dots').appendChild(dot);
  }
}
