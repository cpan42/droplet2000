import { BRAKE_WINDOW_SECONDS } from '../core/world.js';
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
    rescue: use('Q', '电磁急停', 'EM Brake'),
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
      title: pick('调虎离山 · 双线突围', 'Draw the Droplet away'),
      body: pick('两支编队，只有一枚水滴。先让 20 艘战舰佯动，再掩护另一翼的 5 艘战舰越过逃逸线。', 'Two squads. One Droplet. Draw it away with 20 ships and get five on the far flank across the escape line.'),
    } : {
      title: pick('驾驭水滴猎杀', 'Command the Droplet'),
      body: pick('两翼同时突围。先切入舰阵，再转向截击即将点火的战舰，最后折返清场。', 'Two wings are breaking out. Cut into the formation, intercept the first launch, then double back.'),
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
      task: pick('试试' + zoom + '。外围 3,200 公里虚线大圆即为深空逃逸边界。',
        'Try it now: ' + zoom + '. The dashed 3,200 km circle marks the deep-space escape boundary.'),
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
      done: pick('舰队四散。水滴正切入一组蓝圈，另一翼也有一艘在注液。', 'The fleet scatters. You close on four blue rings while one ship prepares on the far flank.'),
    },
    flare: {
      title: pick('另一翼告急', 'Threat on the far flank'),
      task: pick('黄圈舰即将点火！' + prompt + '，同时压制两翼。', 'A gold ring! The far ship is about to launch. ' + prompt + ' to stall both wings.'),
      done: pick('点火中断。虚线表示注液暂时停滞。', 'Ignition interrupted. Dashed rings show stalled prep.'),
    },
    chase: {
      title: pick('转向截击', 'Switch targets'),
      task: pick('趁它还没恢复，' + drag + '，单独框住刚才那艘黄圈舰。', drag + ' around the lone ship before it recovers.'),
      done: pick('水滴正在横穿舰阵。留意目标重新点火。', 'Crossing the formation. Watch for ignition.'),
    },
    dash: {
      title: pick('截击前进四', 'Intercept at Ahead Four'),
      task: pick('前进四！越线前还能拦截。' + prompt + '，追上它。', 'Ahead Four! It is still in reach until it crosses the escape line. ' + prompt + ' to catch it.'),
      done: pick('锐角穿刺，追击加速中的目标。', 'Apex Snap closes the gap.'),
    },
    return: {
      title: pick('折返清场', 'Double back'),
      task: pick('截击成功！原来的舰群已恢复注液。' + drag + '，折返拦下余舰。', 'Intercept confirmed! The first group has resumed prep. ' + drag + ' around the remaining ships.'),
      done: pick('水滴折返，追击剩余目标。', 'Returning to finish the intercept.'),
    },
    diversion: {
      title: pick('第一框 · 佯动', 'Box 1 · Draw pursuit'),
      task: pick('每个框占 1 个突围槽。' + drag + '，让 20 艘先注液，引开水滴。', 'Each box uses one breakout slot. ' + drag + ' around 20 ships to draw the Droplet away.'),
      done: pick('水滴上钩了！看底栏，两个金色短格表示还有 2 个突围槽。', 'The Droplet took the bait. Two gold bars below mean two free slots.'),
    },
    breakout: {
      title: pick('第二框 · 突围', 'Box 2 · Slip away'),
      task: pick('还有 2 个突围槽，不用等。' + drag + '，让另一翼的 5 艘同时注液。', 'Two slots are still free. ' + drag + ' around the five ships on the far flank.'),
      done: pick('两翼同时注液，还剩 1 个突围槽。整组起飞后就能腾出一槽。', 'Both wings are filling. One slot is free. Each group frees its slot when it launches.'),
    },
    boost: {
      title: pick('双线提速 · 超压注液', 'Boost both boxes'),
      task: pick(prompt + '，消耗 35 点算力，给两个框一起提速。', prompt + ' to boost both boxes for 35 power.'),
      done: pick('两队同时提速！水滴正在折返，准备掩护 5 艘突围舰。', 'Both squads surge ahead. The Droplet is turning back toward the five.'),
    },
    brake: {
      title: pick('迎头阻击 · 电磁急停', 'Slow the hunter · EM Brake'),
      task: pick('水滴逼近！' + prompt + '，让水滴减速，给小队争取注液时间。', prompt + ' to slow the Droplet and buy time for injection.'),
      done: pick('水滴减速了！等算力恢复到 50 点，准备铸云。', 'Droplet slowed! Wait for 50 power to cast Cloud Blackout.'),
    },
    cloud: {
      title: pick('绝境护航 · 舍身铸云', 'Final cover · Cloud Blackout'),
      task: pick('算力已足，水滴逼近黄圈！' + prompt + '，用金属云致盲水滴，掩护点火。', 'Power ready. The Droplet is closing in. ' + prompt + ' to blind it and cover launch.'),
      done: pick('水滴已致盲，突围小队准备前进四！', 'Droplet blinded! Prepare for Ahead Four.'),
    },
    rescue: {
      title: pick('电磁急停进阶 · 打断穿刺', 'EM Brake · Stop the Snap'),
      task: pick(`前进四战舰亮起红框，警报响两声！再${prompt}，打断穿刺。教学已暂停，实战最多 ${BRAKE_WINDOW_SECONDS} 秒。`,
        `Red brackets and two tones! ${prompt} again to stop the Snap. Training paused. Up to ${BRAKE_WINDOW_SECONDS} s in battle.`),
      done: pick('穿刺已打断！等 5 艘战舰全部越过逃逸线。', 'Snap interrupted! Watch all five ships cross the line.'),
    },
    finish: {
      title: pick(skipped ? '演练结束' : '演练圆满完成', skipped ? 'Practice ended' : 'Training complete'),
      body: pick(fleet
        ? '突围槽通常有 3 个，绝境时增至 4 个。两组各 6 艘以上时，间隔超过 3 秒再下令，或留 50 点算力铸云掩护。'
        : '优先拦截黄圈舰。实战中遇到红线，框选另一翼，用穿刺躲开撞击。',
        fleet
          ? 'Gold bars mark free slots (3, or 4 in Last Stand). For two groups of 6+, wait over 3s between orders or save 50 power for Cloud Blackout.'
          : 'Prioritize gold rings. In battle, dodge red attack lines by boxing the other flank and using Snap.'),
    },
  };
  const tourTotal = 6;
  const drillTotal = step.total - step.firstAction - 1;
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
  el('ob-badge').textContent = scene.interrupted ? (en ? 'Training interrupted' : '演练中断') : copy.badge;
  el('ob-title').textContent = copy.title;
  renderLessonKeys(el('ob-body'), copy.body, lang);

  if (final && !skipped) {
    const { count, total } = trainingResult(scene);
    const result = en
      ? (fleet ? 'ships escaped' : 'ships intercepted')
      : (fleet ? '艘战舰成功突围' : '艘目标舰全部拦截');
    const score = document.createElement('span');
    score.textContent = count + ' / ' + total;
    el('ob-title').replaceChildren(score, ' ' + result);
  }

  const roadmap = el('ob-roadmap');
  roadmap.classList.toggle('hidden', !intro);
  if (intro) {
    const stops = fleet
      ? (en ? ['Blind contact', 'Two boxes', 'Escape'] : ['盲视入场', '双框佯动', '掩护突围'])
      : (en ? ['Row pierce', 'Silver Dragon', 'Intercept & return'] : ['沿列穿刺', '银光巨龙', '截击与折返']);
    if (!step.skipTour) stops.splice(fleet ? 1 : 0, 0, en ? 'HUD tour' : '界面导览');
    roadmap.replaceChildren(...stops.map((text, i) => {
      const span = document.createElement('span');
      span.textContent = '0' + (i + 1) + ' ' + text;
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
          ? 'Save as many crews as possible. Named flagships earn bonus points.'
          : '掩护更多载人舰越过逃逸线。名舰生还可获额外分数。')
      : (en
          ? 'Stop crewed ships from escaping. Short routes and long chains earn more points.'
          : '阻止载人舰逃逸。航程越短、连穿越长，得分越高。');
    goalBox.replaceChildren(goalTag, goalText);

    const touch = platform.getViewport().isTouch;
    const trackpad = !touch && Boolean(platform.getStorage('dd_trackpad', false));
    const boxAct = touch ? (en ? 'Drag' : '单指拉框') : trackpad ? (en ? 'Left-drag' : '左键拉框') : (en ? 'Right-drag' : '右键拉框');
    const lines = fleet
      ? (en
          ? [
              `Draw pursuit with a large box, then send 4–5 ships on the far flank.`,
              `${touch ? 'EM Brake' : 'Q'} slows the Droplet. On red brackets, it also stops the Snap.`,
              `${touch ? 'Overpressure' : 'E'} boosts all boxes. ${touch ? 'Cloud Blackout' : 'Space'} covers launch.`,
            ]
          : [
              `先拉大框引敌，再在另一翼框选 4–5 艘突围。`,
              `${touch ? '电磁急停' : 'Q '}让水滴减速，红框亮起时还能打断穿刺。`,
              `${touch ? '超压注液' : 'E '}给所有突围框提速，${touch ? '舍身铸云' : 'Space 铸云'}掩护点火。`,
            ])
      : (en
          ? [
              `${boxAct} a narrow row of ships to earn an S-grade box for higher speed and energy.`,
              'Press Space inside dense crowds to ignite fuel cores in chain explosions.',
              'E stalls blue and gold rings. After ignition, box the ship and press Q to intercept.',
            ]
          : [
              `${boxAct}沿舰列拉出细长 S 级框，维持最高航速并回复推进能量。`,
              '冲入密集舰群后按 Space 开启银光巨龙，触发连锁殉爆高效清场。',
              '按 E 压制蓝圈和黄圈。前进四不受压制，重新框选后按 Q 追击。',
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
  obView.textContent = intro && !step.skipTour ? copy.view : '';
  el('btn-ob-tour').classList.toggle('hidden', !intro || !step.skipTour);
  el('btn-ob-tour').textContent = en ? 'Review HUD tour' : '重看界面导览';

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
