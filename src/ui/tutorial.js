import { trainingResult } from './training.js';
import { platform } from '../core/platform.js';

export function lessonCopy(step, side, lang, skipped = false) {
  const en = lang === 'en';
  const fleet = side === 'fleet';
  const touch = platform.getViewport().isTouch;
  const trackpad = !touch && Boolean(platform.getStorage('dd_trackpad', false));
  const pick = (zh, english) => en ? english : zh;
  const drag = touch ? pick('单指拖动', 'Drag one finger')
    : trackpad ? pick('按住左键拉框', 'Drag with the left button')
      : pick('按住鼠标右键拉框', 'Drag with the right mouse button');
  const use = (key, zh, english) => touch ? pick('轻点「' + zh + '」', 'Tap ' + english) : pick('按下 ' + key, 'Press ' + key);
  const prompt = {
    dragon: use('Space', '银光巨龙', 'Silver Dragon'),
    flare: use('E', '强光扫深海', 'Deep-Sea Flare'),
    dash: use('Q', '锐角穿刺', 'Apex Snap'),
    boost: use('E', '超压注液', 'Overpressure'),
    brake: use('Q', '电磁急停', 'EM Brake'),
    cloud: use('Space', '舍身铸云', 'Cloud Blackout'),
  }[step.id];
  const zoom = touch ? pick('双指张开放大，捏合缩小', 'Spread two fingers to zoom in, pinch to zoom out')
    : pick('滚动鼠标滚轮，向上放大、向下缩小', 'Scroll the mouse wheel up to zoom in or down to zoom out');
  const pan = touch ? pick('双指拖动画面', 'Drag with two fingers')
    : trackpad ? pick('按住右键或用方向键移图', 'Right-drag or use arrow keys to pan')
      : pick('按住鼠标左键或中键拖动', 'Drag with the left or middle mouse button');
  const resource = fleet ? pick('指挥算力', 'command power') : pick('推进能量', 'propulsion energy');
  const scenes = {
    intro: fleet ? {
      title: pick('带领舰队突围', 'Lead the fleet out'),
      body: pick('开局约 10 秒内舰队尚未识破水滴，暂时无法下令。指挥权解锁后，框选外围小队深海注液，配合技能减速、致盲水滴，掩护战舰冲入前进四。', 'For the opening ~10 seconds the fleet has not yet spotted the Droplet. Once command unlocks, box an outer squad for Deep Sea prep and use skills to slow or blind the Droplet as they launch.'),
    } : {
      title: pick('驾驭水滴猎杀', 'Command the Droplet'),
      body: pick('你只需框选目标空域，水滴会自动规划最优穿刺航迹。优先压制并截杀正在深海注液的战舰，不让任何一艘冲入前进四。', 'Box a target zone and the Droplet flies the optimal pierce route. Prioritize ships filling Deep Sea rings before they ignite into Ahead Four.'),
    },
    arrival: {
      title: pick('盲视入场 · 等待识破', 'First contact · Blind window'),
      task: pick('舰队尚未发现水滴，指挥权暂时锁定。留意阵列中接连消失的战舰与上方战损。', 'The fleet has not detected the Droplet yet and orders are locked. Watch ships vanish and losses climb.'),
    },
    status: {
      title: pick('上方战局状态栏', 'Top battle status bar'),
      task: pick((fleet ? '水滴已现形，指挥权解锁。' : '') + '这里实时呈现用时、歼灭与逃逸数，三段色带代表三大舰队余兵；右上角可调音效、查手册或暂停。',
        (fleet ? 'Droplet detected — command unlocked. ' : '') + 'Track elapsed time, losses, escapes, and the three fleet strength bars here. Audio, manual, restart, and pause sit on the right.'),
    },
    skills: {
      title: pick('下方技能与能量槽', 'Bottom skill dock & energy'),
      task: pick('三项技能共用' + resource + '（ϟ）。冷却与缺能状态一目了然，' + (touch ? '实操时轻点按钮施放。' : '实操时按 Q、Space、E 或点击即可施放。'),
        'All three skills share ' + resource + ' (ϟ) with clear ready, cooldown, and energy states. ' + (touch ? 'Tap a skill to cast.' : 'Press Q, Space, E, or click to cast.')),
    },
    optics: {
      title: pick('左上光学放大镜', 'Upper-left optical scope'),
      task: pick('实时紧跟水滴近距离观察穿刺与撞击细节。' + (touch ? '轻点下方按钮可切换倍率。' : '按 V 可随时切换联动缩放与超微距。'),
        'Follows the Droplet up close to show pierces and impacts. ' + (touch ? 'Tap the zoom button below to switch modes.' : 'Press V anytime to toggle magnification.')),
    },
    map: {
      title: pick('右下战术小地图', 'Lower-right tactical minimap'),
      task: pick('白框标记当前视野，红蓝光点对应全局异动。' + (touch ? '轻点或拖动可瞬间切镜头。' : '左键点击或拖动快速移镜，按 M 可展开或收起。'),
        'The white frame marks your viewport while colored pings flag breakouts. ' + (touch ? 'Tap or drag to jump the camera.' : 'Left-click or drag to jump the camera; press M to toggle.')),
    },
    zoom: {
      title: pick('缩放视野 · 逃逸线', 'Zoom view · Escape ring'),
      task: pick('试试' + zoom + '。外围 3,600 公里虚线大圆即为深空逃逸边界。',
        'Try it now: ' + zoom + '. The dashed 3,600 km circle marks the deep-space escape boundary.'),
    },
    pan: {
      title: pick('平移视野 · 巡视两翼', 'Pan camera · Check the flanks'),
      task: pick('试试' + pan + '，巡视舰阵两翼。随时可点「复位视角」回到阵列中央。',
        'Try it now: ' + pan + ' to inspect both flanks. Click Reset view anytime to recenter.'),
    },
    row: {
      title: pick('沿列切入舰阵', 'Enter along a ship row'),
      task: pick(drag + '，顺着示范框选中一列战舰后松开。', drag + ' along the marked row of ships, then release.'),
      done: pick('航迹已锁定，水滴正沿最优折线高速贯穿舰列。', 'Route locked. Watch the Droplet slice straight through the row.'),
    },
    dragon: {
      title: pick('密群清场 · 银光巨龙', 'Crowd surge · Silver Dragon'),
      task: pick('水滴已扎进密集舰群！' + prompt + '，引燃燃料舱触发连锁殉爆。', 'The Droplet is deep in the crowd. ' + prompt + ' to ignite fuel cores in chain blasts.'),
      done: pick('舰队惊恐四散！留意角落亮起的 5 个深海蓝圈。', 'The fleet scatters in panic. Spot the five blue Deep Sea rings in the corner.'),
    },
    flare: {
      title: pick('全图压制 · 强光扫深海', 'Stall prep · Deep-Sea Flare'),
      task: pick('角落 5 艘战舰正在注液突围。' + prompt + '，打断并回退它们的注液进度。', 'Five corner ships are filling Deep Sea fluid. ' + prompt + ' to roll back and stall their prep.'),
      done: pick('蓝圈转为虚线停滞，为你抢出了宝贵的截杀窗口。', 'Dashed rings confirm their preparation has stalled — window secured.'),
    },
    dash: {
      title: pick('极速斩杀 · 锐角穿刺', 'Final intercept · Apex Snap'),
      task: pick('目标空域已标定，' + prompt + '，直线高速折转拦截全部 5 艘注液舰！', 'Target zone locked. ' + prompt + ' to dash straight in and intercept all five ships!'),
      done: pick('银白光矛直贯目标空域，正在收割最后 5 艘突围舰……', 'White needle inbound — clearing the final five breakout ships…'),
    },
    breakout: {
      title: pick('框选外围突围小队', 'Box an outer breakout squad'),
      task: pick(drag + '，框住角落标出的 5 艘战舰，启动深海注液。', drag + ' around the five marked corner ships to start Deep Sea prep.'),
      done: pick('蓝圈亮起，小队已开始注液，注满倒计时结束后将自动前进四。', 'Blue rings are filling — once full, they ignite into Ahead Four automatically.'),
    },
    boost: {
      title: pick('抢跑提速 · 超压注液', 'Accelerate · Overpressure'),
      task: pick('水滴即将察觉异动。' + prompt + '，瞬间抬升注液进度抢占先机。', 'The Droplet is turning this way. ' + prompt + ' to surge Deep Sea fill progress.'),
      done: pick('注液进度大幅跃升！注意水滴已调头高速扑来。', 'Fill progress surged! Watch the Droplet turn straight toward your squad.'),
    },
    brake: {
      title: pick('迎头阻击 · 电磁急停', 'Slow the hunter · EM Brake'),
      task: pick('水滴正在高速逼近！' + prompt + '，令周边战舰齐射电磁弹强行压低其航速。', 'The Droplet is closing fast! ' + prompt + ' to fire a converging EM salvo and brake it.'),
      done: pick('电磁弹幕命中，水滴航速骤降，为小队争取到了关键数秒。', 'Direct EM hit — the Droplet slows sharply, buying precious seconds.'),
    },
    cloud: {
      title: pick('绝境护航 · 舍身铸云', 'Final cover · Cloud Blackout'),
      task: pick('水滴迫近突围框！' + prompt + '，遣近舰决死撞击铸出致盲金属云，掩护点火！', 'The Droplet is right on the box! ' + prompt + ' to forge a blinding cloud and cover launch!'),
      done: pick('金属云成功致盲水滴，黄圈倒计时归零，突围小队即将冲入前进四……', 'Metal cloud blinds the Droplet — yellow countdown expiring for Ahead Four launch…'),
    },
    finish: {
      title: pick(skipped ? '演练结束' : '演练圆满完成', skipped ? 'Practice ended' : 'Training complete'),
      body: pick(fleet
        ? '你已掌握人类舰队核心突围循环。实战中多线分散开框，巧用减速与铸云为生还者抢出逃逸通道。'
        : '你已掌握水滴核心猎杀节奏。实战中善用细长 S 框维持高速，盯紧蓝黄预警环抢先截杀。',
        fleet
          ? 'You have mastered the fleet breakout loop. In a real match, split squads across flanks and time your brakes and clouds.'
          : 'You have mastered the Droplet hunt loop. In a real match, draw narrow S-boxes for speed and hunt blue/gold rings early.'),
    },
  };
  const tourTotal = 6;
  const drillTotal = 4;
  let phaseLabel = '';
  if (step.tour) {
    const tourIdx = step.index - (fleet ? 2 : 1) + 1;
    phaseLabel = pick(`界面导览 ${tourIdx}/${tourTotal}`, `Tour ${tourIdx}/${tourTotal}`);
  } else if (step.code) {
    const drillIdx = step.index - step.firstAction + 1;
    phaseLabel = pick(`实战演练 ${drillIdx}/${drillTotal}`, `Drill ${drillIdx}/${drillTotal}`);
  } else if (step.id === 'arrival') {
    phaseLabel = pick('开局体验', 'Opening');
  }
  return {
    ...scenes[step.id],
    phaseLabel,
    action: step.id === 'zoom' ? zoom : step.id === 'pan' ? pan : step.box ? drag : prompt,
    view: touch
      ? pick('双指捏合或张开缩放 · 双指拖动画面', 'Pinch to zoom · Two-finger drag to pan')
      : trackpad
        ? pick('触控板双指缩放 · 右键或方向键移图', 'Scroll to zoom · Right-drag or arrows to pan')
        : pick('滚轮缩放视野 · 按住鼠标左键拖动画面', 'Scroll to zoom · Left-drag to pan'),
    badge: pick(fleet ? '人类舰队 · 实战教学' : '水滴 · 实战教学', fleet ? 'Human fleet · Training' : 'Droplet · Training') +
      (step.id === 'finish' ? pick(' · 已结业', ' · Complete') : `  ${step.index + 1} / ${step.total}`),
  };
}

export function renderLessonKeys(element, text, lang = 'zh') {
  element.replaceChildren(...text.split(/\b(Space|E|Q|V|M)\b/).map((part, i) => {
    if (i % 2 === 0) return part;
    const key = document.createElement('kbd');
    const isSpace = part === 'Space';
    key.textContent = isSpace && lang !== 'en' ? '空格' : part;
    if (isSpace) key.className = 'kbd-space';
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
  el('onboarding-overlay').dataset.side = side;
  el('ob-badge').textContent = copy.badge;
  el('ob-title').textContent = copy.title;
  renderLessonKeys(el('ob-body'), copy.body, lang);

  if (final && !skipped) {
    const { count, total } = trainingResult(scene);
    const result = en
      ? (fleet ? 'ships launched into Ahead Four' : 'ships intercepted')
      : (fleet ? '艘战舰成功进入前进四' : '艘注液舰全部拦截');
    const score = document.createElement('span');
    score.textContent = count + ' / ' + total;
    el('ob-title').replaceChildren(score, ' ' + result);
  }

  // Intro 4-step roadmap preview
  const roadmap = el('ob-roadmap');
  roadmap.classList.toggle('hidden', !intro);
  if (intro) {
    const stops = fleet
      ? (en
          ? ['01 Blind contact', '02 HUD tour', '03 Box breakout', '04 Brake & cloud']
          : ['01 盲视入场', '02 界面导览', '03 深海突围', '04 急停与铸云'])
      : (en
          ? ['01 HUD tour', '02 Row pierce', '03 Silver Dragon', '04 Flare & snap']
          : ['01 界面导览', '02 沿列穿刺', '03 银光巨龙', '04 压制与斩杀']);
    roadmap.replaceChildren(...stops.map(text => {
      const span = document.createElement('span');
      span.textContent = text;
      return span;
    }));
  }

  // Finish recap strip + match objective callout + 3 concise tactical takeaways
  const recap = el('ob-recap');
  const goalBox = el('ob-goal');
  const takeaways = el('ob-takeaways');
  const showRecap = final && !scene.interrupted;
  recap.classList.toggle('hidden', !showRecap);
  goalBox.classList.toggle('hidden', !showRecap);
  takeaways.classList.toggle('hidden', !showRecap);
  if (showRecap) {
    const { count, total } = trainingResult(scene);
    const secs = Math.max(1, Math.round(scene.world.tick / 60));
    const kills = scene.world.stats.destroyed;
    const stats = [
      {
        label: en ? (fleet ? 'Breakout goal' : 'Intercept goal') : (fleet ? '突围目标' : '拦截目标'),
        value: `${count} / ${total}`,
        accent: true,
      },
      {
        label: en ? 'Drill battle' : '演练战损',
        value: en ? `${kills} · ${secs}s` : `${kills} 舰 · ${secs}s`,
      },
      {
        label: en ? 'Status' : '结业评估',
        value: skipped
          ? (en ? 'Guided demo' : '演示通过')
          : (en ? 'Combat ready' : '已掌握核心'),
      },
    ];
    recap.replaceChildren(...stats.map(item => {
      const box = document.createElement('div');
      box.className = 'ob-recap-item' + (item.accent ? ' accent' : '');
      const l = document.createElement('span');
      l.textContent = item.label;
      const v = document.createElement('strong');
      v.className = 'mono';
      v.textContent = item.value;
      box.append(l, v);
      return box;
    }));

    const goalTag = document.createElement('span');
    goalTag.className = 'ob-goal-tag';
    goalTag.textContent = en ? 'MATCH OBJECTIVE' : '正式对局目标';
    const goalText = document.createElement('p');
    goalText.textContent = fleet
      ? (en
          ? 'Escort as many crewed ships as possible through Deep Sea fill and Ahead Four escape. Split flanks to stall the Droplet; saving named flagships earns bonus points.'
          : '掩护尽可能多的载人战舰完成深海注液并进入前进四逃逸；多线拉扯水滴，护送名舰生还可获额外高分。')
      : (en
          ? 'Destroy as many ships as possible and stop crewed Ahead Four escapes. Cut wasted travel—shorter total distance and longer chains earn higher scores.'
          : '尽可能歼灭更多战舰，阻止载人战舰进入前进四逃逸；少走折返路，总航程越短、连穿越长，得分越高。');
    goalBox.replaceChildren(goalTag, goalText);

    const touch = platform.getViewport().isTouch;
    const trackpad = !touch && Boolean(platform.getStorage('dd_trackpad', false));
    const boxAct = touch ? (en ? 'Drag' : '单指拉框') : trackpad ? (en ? 'Left-drag' : '左键拉框') : (en ? 'Right-drag' : '右键拉框');
    const lines = fleet
      ? (en
          ? [
              `${boxAct} an outer squad of 4–12 ships far from the Droplet to start Deep Sea prep.`,
              'Press E when blue rings are filling to accelerate ignition across all active boxes.',
              'Press Q to slow an approaching Droplet, then Space to blind it with a metal cloud.',
            ]
          : [
              `${boxAct}远离水滴的 4–12 艘外围战舰，悄然启动深海注液。`,
              '注液期间按 E 开启超压，同时推进多组突围框进度。',
              '水滴逼近先按 Q 电磁急停减速，紧要关头按 Space 舍身铸云护航。',
            ])
      : (en
          ? [
              `${boxAct} a narrow row of ships to earn an S-grade box for higher speed and energy.`,
              'Press Space inside dense crowds to ignite fuel cores in chain explosions.',
              'Press E to stall blue/gold rings, box the preparing ships, then press Q to intercept.',
            ]
          : [
              `${boxAct}沿舰列拉出细长 S 级框，维持最高航速并回复推进能量。`,
              '冲入密集舰群后按 Space 开启银光巨龙，触发连锁殉爆高效清场。',
              '发现蓝圈/黄圈先按 E 强光拖延，正式局记得自己框选目标再按 Q 穿刺斩杀。',
            ]);
    takeaways.replaceChildren(...lines.map(line => {
      const li = document.createElement('li');
      renderLessonKeys(li, line, lang);
      return li;
    }));
  }

  el('ob-sides').classList.toggle('hidden', !intro);
  el('btn-ob-droplet').textContent = en ? 'Droplet' : '水滴';
  el('btn-ob-fleet').textContent = en ? 'Human fleet' : '人类舰队';
  el('btn-ob-droplet').setAttribute('aria-pressed', String(!fleet));
  el('btn-ob-fleet').setAttribute('aria-pressed', String(fleet));

  // Only show camera controls hint on intro (irrelevant on the finish screen!)
  const obView = el('ob-view');
  obView.textContent = intro ? copy.view : '';
  obView.classList.toggle('hidden', !intro);

  el('ob-note').classList.toggle('hidden', !intro);
  el('ob-note').textContent = en
    ? 'Live practice battle · Faster fill & recharge · No score or replay saved'
    : '实景教学战局 · 加快注液与回能 · 不计入战绩与录像';
  el('btn-ob-home').textContent = en ? 'Title screen' : '返回主界面';
  el('btn-ob-skip').classList.toggle('hidden', final);
  el('btn-ob-skip').textContent = en ? 'Skip & play' : '跳过并开局';
  el('btn-ob-cta').textContent = fleet
    ? (en ? 'Begin first contact →' : '开始观察入场 →')
    : (en ? 'Begin guided drill →' : '开始实战教学 →');
  el('btn-ob-cta').classList.toggle('hidden', final);
  el('ob-final-actions').classList.toggle('hidden', !final);
  el('btn-ob-continue-match').textContent = en ? 'Enter real battle →' : '进入正式对局 →';
  el('btn-ob-play-fleet').textContent = fleet
    ? (en ? 'Train as Droplet' : '继续练习水滴')
    : (en ? 'Train as fleet' : '继续练习舰队');
  if (scene.interrupted) {
    el('ob-title').textContent = en ? 'Practice interrupted' : '演练中断';
    el('ob-body').textContent = en
      ? 'The group missed its timing window. Retry the drill cleanly or jump straight into a real match.'
      : '演练小队错过了最佳时机，你可以重新演练这一局，或直接进入正式对局。';
    el('btn-ob-play-fleet').textContent = en ? 'Retry drill' : '重新演练';
  }
  el('btn-ob-open-tut').textContent = en ? 'Field manual' : '翻阅战术手册';
  el('ob-dots').replaceChildren();
  for (let i = 0; i < step.total; i++) {
    const dot = document.createElement('span');
    dot.className = 'ob-dot' + (i === step.index ? ' active' : i < step.index ? ' done' : '');
    el('ob-dots').appendChild(dot);
  }
}
