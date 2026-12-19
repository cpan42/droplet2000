import { BATTLE_CFG, BRAKE_WINDOW_SECONDS } from '../core/world.js';
import { trainingResult } from './training.js';

export function lessonCopy(step, side, lang, input, skipped = 0) {
  const en = lang === 'en';
  const fleet = side === 'fleet';
  const touch = input === 'touch';
  const trackpad = input === 'trackpad';
  const pick = (zh, english) => en ? english : zh;
  const drag = touch ? pick('单指拖动', 'Drag one finger')
    : trackpad ? pick('按住左键拉框', 'Drag with the left button')
      : pick('按住鼠标右键拉框', 'Drag with the right mouse button');
  const skill = (key, zh, english) => touch ? pick(zh, english) : key;
  const q = fleet ? skill('Q', '电磁急停', 'EM Brake') : skill('Q', '锐角穿刺', 'Apex Snap');
  const e = fleet ? skill('E', '超压注液', 'Overpressure') : skill('E', '强光扫深海', 'Deep-Sea Flare');
  const space = fleet ? skill('Space', '舍身铸云', 'Cloud Blackout') : skill('Space', '银光巨龙', 'Silver Dragon');
  const key = { dragon: space, flare: e, dash: q, boost: e, rescue: q, brake: q, cloud: space }[step.id];
  const prompt = !key ? '' : touch ? pick('轻点「' + key + '」', 'Tap ' + key) : pick('按下 ' + key, 'Press ' + key);
  const zoom = trackpad ? pick('触控板双指缩放', 'Scroll to zoom') : touch ? pick('双指张开放大，捏合缩小', 'Spread two fingers to zoom in, pinch to zoom out')
    : pick('滚动鼠标滚轮，向上放大、向下缩小', 'Scroll the mouse wheel up to zoom in or down to zoom out');
  const pan = touch ? pick('双指拖动画面', 'Drag with two fingers')
    : trackpad ? pick('按住右键或用方向键移图', 'Right-drag or use arrow keys to pan')
      : pick('按住鼠标左键或中键拖动', 'Drag with the left or middle mouse button');
  const resource = fleet ? pick('指挥算力', 'command power') : pick('推进能量', 'propulsion energy');
  const scenes = {
    intro: fleet ? {
      title: pick('调虎离山 · 双线突围', 'Draw the Droplet away'),
      body: pick('先用大队引开水滴，再掩护另一翼的 5 艘载人舰突围。', 'Draw pursuit with a large group. Get five ships out on the far flank.'),
    } : {
      title: pick('驾驭水滴猎杀', 'Command the Droplet'),
      body: pick('切入舰阵，拦截两翼准备突围的 5 艘战舰。', 'Pierce the formation. Intercept five ships on two flanks.'),
    },
    arrival: {
      title: pick('盲视入场 · 等待识破', 'First contact · Blind window'),
      task: pick('发现水滴后才能下令。留意阵列缺口和上方战损。', 'Orders locked until detection. Watch ships vanish and losses rise.'),
    },
    status: {
      title: pick('上方战局状态栏', 'Top battle status bar'),
      task: pick('上方显示用时、战损和' + (fleet ? '突围' : '逃逸') + '数。色带代表三大舰队余量。右上可暂停、查手册或调音效。', 'Track time, losses, escapes and fleet strength above. Pause, manual and audio are top right.'),
    },
    skills: {
      title: pick('下方技能与能量槽', 'Bottom skill dock & energy'),
      task: pick('三项技能共用' + resource + '。' + (touch ? '轻点施放。' : '按 Q、Space、E 或点击施放。'),
        'Skills share ' + resource + '. ' + (touch ? 'Tap to cast.' : 'Use Q, Space, E or click.')),
    },
    optics: {
      title: pick('左上光学放大镜', 'Upper-left optical scope'),
      task: pick('跟随水滴观察撞击。' + (touch ? '轻点切换倍率。' : '按 V 切换倍率。'), 'Watch impacts up close. ' + (touch ? 'Tap to zoom.' : 'Press V to zoom.')),
    },
    map: {
      title: pick('右下战术小地图', 'Lower-right tactical minimap'),
      task: pick('白框是当前视野。' + (touch ? '轻点或拖动移镜。' : '左键移镜，按 M 收放。'), 'White frame = current view. ' + (touch ? 'Tap or drag to pan.' : 'Click to pan. M toggles the map.')),
    },
    zoom: {
      title: pick('缩放视野 · 逃逸线', 'Zoom view · Escape ring'),
      task: pick(zoom + '。3,200 公里虚线圆是逃逸线。', zoom + '. The dashed 3,200 km ring is the escape line.'),
    },
    pan: {
      title: pick('平移视野 · 巡视两翼', 'Pan camera · Check the flanks'),
      task: pick(pan + '，巡视两翼。点「复位视角」回到中央。', pan + ' to check both flanks. Reset view to recenter.'),
    },
    row: {
      title: pick('沿列切入舰阵', 'Enter along a ship row'),
      task: pick(drag + '，沿舰阵中部框出一条长带后松开。', drag + ' across the center row, then release.'),
      done: pick('S 级长框！沿列穿刺提速，清空目标可回能。', 'S grade! Pierce faster and clear the box to regain energy.'),
    },
    dragon: {
      title: pick('密群清场 · 银光巨龙', 'Crowd surge · Silver Dragon'),
      task: pick('水滴已深入密集舰群，' + prompt + '。战舰越密，越容易连锁殉爆。', 'Ships are packed close. ' + prompt + ' here to chain explosions.'),
      done: pick('舰队四散。切入蓝圈，留意另一翼的单舰。', 'Closing on blue rings. Watch the far flank.'),
    },
    flare: {
      title: pick('另一翼告急', 'Threat on the far flank'),
      task: pick('黄圈即将点火！' + prompt + '，让两翼的注液和点火都停下来。', 'Gold means launch is near! ' + prompt + ' to stall both flanks.'),
      done: pick('虚线表示停滞。趁机扫清身边的目标。', 'Dashed rings mean stalled. Finish the close pass.'),
    },
    chase: {
      title: pick('转向截击', 'Switch targets'),
      task: pick('蓝圈仍在注液，远处黄圈即将点火。' + drag + '，只锁黄圈舰。', 'Blue rings are still filling. ' + drag + ' around the gold ring before launch.'),
      done: pick('目标锁定，注意点火。', 'Crossing the formation. Watch for ignition.'),
    },
    dash: {
      title: pick('截击前进四', 'Intercept at Ahead Four'),
      task: pick('拖尾出现，已进入前进四！压制无效，' + prompt + '，趁它逃逸前追上去。', 'Engine trail! Flare cannot stop Ahead Four. ' + prompt + ' before it escapes.'),
      done: pick('锐角穿刺，追击加速中的目标。', 'Apex Snap closes the gap.'),
    },
    return: {
      title: pick('折返清场', 'Double back'),
      task: pick('截击成功！' + drag + '，折返拦下余舰。', 'Intercept confirmed! ' + drag + ' around the remaining ships.'),
      done: pick('水滴折返，追击剩余目标。', 'Returning to finish the intercept.'),
    },
    diversion: {
      title: pick('第一框 · 佯动', 'Box 1 · Draw pursuit'),
      task: pick('每框占 1 个突围槽。' + drag + '，选中约 20 艘引开水滴。', 'Each box uses one slot. ' + drag + ' to select roughly 20 decoys.'),
      done: pick('留意白色航迹，水滴正转向佯动舰群。', 'Follow the white trail toward the decoys.'),
    },
    breakout: {
      title: pick('第二框 · 突围', 'Box 2 · Slip away'),
      task: pick('还有 2 个突围槽。' + drag + '，只选另一翼标出的 5 艘，避免触发快速回追。', 'Two slots free. ' + drag + ' around the five marked ships. Larger groups draw pursuit.'),
      done: pick('两翼同时注液，还剩 1 个突围槽。整组起飞后归还一槽。', 'One slot left. Each group frees a slot at launch.'),
    },
    boost: {
      title: pick('双线提速 · 超压注液', 'Boost both boxes'),
      task: pick(prompt + '，消耗 35 点算力，给两个框一起提速。', prompt + ' to boost both boxes for 35 power.'),
      done: pick('两队同时提速！水滴正在折返，准备掩护 5 艘突围舰。', 'Both squads surge ahead. The Droplet is turning back toward the five.'),
    },
    brake: {
      title: pick('迎头阻击 · 电磁急停', 'Slow the hunter · EM Brake'),
      task: pick('水滴逼近！' + prompt + '减速。冷却 7 秒，期间无法打断穿刺。', prompt + ' to slow it. During the 7s cooldown you cannot interrupt a Snap.'),
      done: pick('水滴已减速。实战想铸云，须提前留出 50 点算力。', 'Slowed. In battle, save 50 power for Cloud Blackout.'),
    },
    cloud: {
      title: pick('绝境护航 · 舍身铸云', 'Final cover · Cloud Blackout'),
      task: pick('演练补给 +50 算力。' + prompt + '，派战舰撞击水滴，掩护黄圈舰。', 'Training only: +50 power. ' + prompt + ' to send ships to ram the Droplet.'),
      done: pick('拦截舰正冲向水滴，首次撞击才会致盲。', 'Interceptors closing in. The first impact blinds the Droplet.'),
    },
    rescue: {
      title: pick('电磁急停进阶 · 打断穿刺', 'EM Brake · Stop the Snap'),
      task: pick(`急停已恢复！看到红框、听到两声警报，${prompt}打断穿刺。已暂停，实战最多 ${BRAKE_WINDOW_SECONDS} 秒。`,
        `Brake ready! Red brackets, two tones! ${prompt} to stop the Snap. Paused. Up to ${BRAKE_WINDOW_SECONDS} s in battle.`),
      done: pick('穿刺已打断！等 5 艘载人舰全部突围。', 'Snap interrupted! Wait for all five ships to escape.'),
    },
    finish: {
      title: pick(skipped ? '演练结束' : '演练圆满完成', skipped ? 'Practice ended' : 'Training complete'),
      body: pick(fleet
        ? '突围槽通常有 3 个，绝境时增至 4 个。两组都达 6 艘时，错开 3 秒以上可避免水滴快速回追。'
        : '距离相近时，先拦黄圈，再拦蓝圈。遇到红线，框选另一翼，用穿刺躲开撞击。',
        fleet
          ? '3 slots, 4 in Last Stand. Space two groups of 6+ over 3s apart to avoid a faster response.'
          : 'At similar range, prioritize gold over blue. Dodge red attack lines by boxing the other flank and using Snap.'),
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
    drag, q, e, space,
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

export function renderLiveOnboardingBeat(step, scene, lang, input, skipped) {
  const side = scene.world.playerSide;
  const el = id => document.getElementById(id);
  const en = lang === 'en';
  const fleet = side === 'fleet';
  const intro = step.id === 'intro';
  const final = step.id === 'finish';
  const copy = lessonCopy(step, side, lang, input, skipped);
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
    const actions = step.index - step.firstAction;
    const stats = [
      {
        label: en ? (fleet ? 'Breakout goal' : 'Intercept goal') : (fleet ? '突围目标' : '拦截目标'),
        value: `${count} / ${total}`,
        accent: true,
      },
      {
        label: fleet ? (en ? 'Fleet losses' : '舰队损失') : (en ? 'Destroyed' : '共歼灭'),
        value: en ? `${kills} · ${secs}s` : `${kills} 舰 · ${secs}s`,
      },
      {
        label: en ? 'Status' : '结业评估',
        value: skipped
          ? (en ? 'Manual ' : '亲自完成 ') + (actions - skipped) + '/' + actions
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
          ? 'Save as many crewed ships as possible. They escape after ' + BATTLE_CFG.aheadFourEscapeDuration + ' s in Ahead Four or at the ring. Flagships earn extra points.'
          : '掩护更多载人舰突围。前进四飞满 ' + BATTLE_CFG.aheadFourEscapeDuration + ' 秒或抵达逃逸线即成功。名舰突围有额外加分。')
      : (en
          ? 'The fewer crewed ships escape, the higher your score. Stopping one more outweighs all tactical bonuses combined.'
          : '逃逸的载人舰越少，总分越高。少放走 1 艘，胜过所有战术加分。');
    goalBox.replaceChildren(goalTag, goalText);

    const { drag, q, e, space } = copy;
    const lines = fleet
      ? (en ? [
          'Draw pursuit, then send 4–5 ships on the far flank.',
          `${q} slows pursuit. On red brackets it stops the Snap.`,
          `${e} boosts all groups. Save 50 power for ${space}.`,
        ] : [
          '先拉大框引敌，再在另一翼框选 4–5 艘突围。',
          `${q} 可减速，红框亮起时还能打断穿刺。`,
          `${e} 给两翼提速。为 ${space} 预留 50 点算力。`,
        ])
      : (en ? [
          `${drag} along a row for S grade and extra speed.`,
          `Use ${space} in crowds to chain explosions.`,
          `${e} stalls blue and gold rings. After ignition, box and use ${q}.`,
        ] : [
          `${drag}，沿舰列拉长。S 级框提速，清框回能。`,
          `冲入密集舰群后用 ${space} 触发连锁殉爆。`,
          `${e} 压制蓝圈和黄圈。点火后框选目标，用 ${q} 追击。`,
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
    ? '6 actions · Training only · No score or replay'
    : '6 步实操 · 演练不计入战绩与录像';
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
      ? 'Missed the window. Retry or start a match.'
      : '错过时机。可以重新演练或进入实战。';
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
