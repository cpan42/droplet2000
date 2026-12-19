// Keep each page in one layout for both languages.
import { BATTLE_CFG, BRAKE_WINDOW_SECONDS, BRAKE_COOLDOWN, BRAKE_COST, OVERPRESS_COOLDOWN, CLOUD_COOLDOWN } from '../core/world.js';
import { I18N } from '../core/i18n.js';
import { platform } from '../core/platform.js';
import { pauseNotes } from './pauseNotes.js';
import { drawTipDiagram } from './tipDiagram.js';
import { glossaryNotes } from './glossary.js';

// Show the same formation before the first strike and after the fleet disperses.
function manualDiagram(fleet) {
  const ships = [];
  const colors = ['var(--f-asian)', 'var(--f-american)', 'var(--f-european)'];
  for (let i = 0; i < (fleet ? 8 : 15); i++) {
    for (let j = 0; j < 5; j++) {
      const x = 31 + i * 21;
      const y = 22 + j * 14;
      const selected = i === 10;
      const dx = fleet ? (i * 7 + j * 11) % 19 : 0;
      const dy = fleet ? (i * 13 + j * 5) % 17 - 8 : 0;
      ships.push(`<path d="M${x + dx} ${y + dy}l-5 -2 12 2 -12 2Z"
        fill="${selected ? '#fff' : colors[Math.floor(i / 5)]}" opacity="${selected ? 1 : 0.65}"/>`);
    }
  }
  const droplet = `<path d="M0 0l-42 12" stroke="var(--frost)" stroke-width="1.5" opacity=".7"/>
    <path d="M-13 4L0 -3a3.5 3.5 0 1 1 2 6Z" fill="#fff"/>`;
  const group = [[236, 39], [259, 33], [279, 46], [243, 61], [268, 68]];
  const scene = fleet
    ? `<g transform="translate(96 59) rotate(-10)">${droplet}</g>
      ${group.map(([x, y]) => `<g transform="translate(${x} ${y})">
        <circle r="9" fill="none" stroke="#7fb8e9" stroke-dasharray="42 15"/>
        <path d="M-5 -2L6 0 -5 2Z" fill="#c2e2de"/></g>`).join('')}`
    : `<path d="M183 78L241 78V22" fill="none" stroke="var(--frost)" stroke-dasharray="3 3"/>
       <g transform="translate(183 78)">${droplet}</g>`;
  const [left, top, width, height] = fleet ? [218, 16, 79, 68] : [229, 10, 24, 80];
  return `<svg class="tut-diagram" viewBox="0 0 360 100" aria-hidden="true">
    ${ships.join('')}${scene}
    <rect x="${left}" y="${top}" width="${width}" height="${height}" fill="currentColor"
      fill-opacity=".06" stroke="currentColor" stroke-dasharray="5 3"/>
    <path transform="translate(${left + width} ${top + height})" d="M0 0l3 13 3 -4 5 5 2 -2 -5 -5 5 -2Z"
      fill="white" stroke="#08090b"/>
  </svg>`;
}

function manualOverview(t, _labels, settings) {
  const isTouch = platform.getViewport().isTouch;
  const isTrackpad = !isTouch && Boolean(settings?.trackpadMode);
  const drag = isTouch
    ? t('单指拖动框选，松手即下令', 'Drag with one finger to select ships; release to give the order')
    : isTrackpad
      ? t('按住左键拖动框选，松手即下令（触控板模式）', 'Left-drag to box ships; release to order (Trackpad mode)')
      : t('按住右键拖动框选，松手即下令', 'Hold right-click and drag to box ships; release to order');
  return `<div class="tut-hero-strip">
      <div class="tut-hero-copy">
        <p class="tut-lead">${t('一枚水滴，2,000 艘战舰', 'One Droplet against 2,000 ships')}</p>
        <p class="tut-hero-gesture"><span class="tut-gesture-pill">${isTouch ? t('触屏手势', 'Touch') : t('核心指令', 'Core order')}</span>${drag}</p>
      </div>
      <div class="tut-loop-steps" aria-hidden="true">
        <span><i class="mono">01</i>${t('拉框下令', 'Box order')}</span>
        <span><i class="mono">02</i>${t('读懂状态环', 'Read rings')}</span>
        <span><i class="mono">03</i>${t('控能放技能', 'Time skills')}</span>
      </div>
    </div>
    <div class="tut-sides">
      <section class="tut-droplet tut-side-card">
        <div class="tut-side-head">
          <h3>${t('水滴', 'Droplet')}</h3>
          <span class="tut-side-badge">${t('猎杀拦截', 'Intercept')}</span>
        </div>
        <b class="tut-side-goal">${t('尽量拦截突围舰。逃逸的载人舰越少，得分越高。', 'Intercept escaping ships and hold crewed escapes to a minimum.')}</b>
        ${manualDiagram(false)}
        <ol class="tut-steps">
          <li><span>${t('先沿队列框住<b>一排战舰</b>，拿到高速 S 级猎杀框，水滴会自动规划穿刺路线。',
            'Box <b>one column of ships</b> for a fast S-grade strip; the Droplet plots its own path.')}</span></li>
          <li><span>${t('距离相近时，<b>先拦黄圈，再拦蓝圈</b>。已经起飞的载人舰也能追击。',
            'At similar range, prioritize <b>gold over blue</b>. Launched ships can still be intercepted.')}</span></li>
        </ol>
      </section>
      <section class="tut-fleet tut-side-card">
        <div class="tut-side-head">
          <h3>${t('人类舰队', 'Human fleet')}</h3>
          <span class="tut-side-badge">${t('掩护突围', 'Escort')}</span>
        </div>
        <b class="tut-side-goal">${t('多线突围，掩护尽可能多的载人舰脱险。', 'Coordinate multi-flank breakouts to get as many crewed ships out as possible.')}</b>
        ${manualDiagram(true)}
        <ol class="tut-steps">
          <li><span>${t('开场倒计时 10 秒，战损超过 18% 可提前接管。在远离水滴的一侧紧框 <b>4–12 艘</b>。',
            'Command unlocks after 10 s or earlier if losses exceed 18%. Tightly box <b>4–12 ships</b> far from the Droplet.')}</span></li>
          <li><span>${t('每框占 1 个<b>突围槽</b>。底栏还有金色短格，就能在<b>另一翼</b>同时拉框。',
            'Each box uses one <b>breakout slot</b>. A gold bar means you can open another on the <b>opposite flank</b>.')}</span></li>
        </ol>
      </section>
    </div>
    <div class="tut-escape">
      <div class="tut-escape-label mono">${t('突围三阶段信号', 'ESCAPE SIGNAL STAGES')}</div>
      <div class="tut-sequence">
        <span class="tut-stage-blue"><i class="tut-dot"></i>${t('蓝圈 · 深海注液', 'Blue · Fill')}</span>
        <i class="tut-seq-arrow" aria-hidden="true">→</i>
        <span class="tut-stage-gold"><i class="tut-dot"></i>${t('黄圈 · 点火倒计时', 'Gold · Ignition')}</span>
        <i class="tut-seq-arrow" aria-hidden="true">→</i>
        <span class="tut-stage-red"><i class="tut-dot"></i>${t('炽红 · 120G 前进四', 'Crimson · Ahead Four')}</span>
      </div>
      <p>${t(`进入前进四后仍可拦截。载人舰飞满 ${BATTLE_CFG.aheadFourEscapeDuration} 秒或抵达逃逸线，即算逃逸。`,
        `A ship in Ahead Four can still be intercepted. It escapes with its crew after ${BATTLE_CFG.aheadFourEscapeDuration} seconds or upon reaching the escape ring.`)}</p>
    </div>`;
}

function manualSkills(t, labels) {
  const cfg = BATTLE_CFG;
  const skill = (key, keyLabel, label, role, cost, cd, description) => {
    const name = label.replace(/ \([^)]+\)$/, '');
    const kbdCls = key === 'Space' ? ' class="kbd-space"' : '';
    return `<button type="button" class="tut-skill" data-tab="glossary" data-term="${name}">
      <span class="tut-skill-head">
        <kbd${kbdCls}>${keyLabel}</kbd>
        <b>${name}</b>
        <em class="tut-role-tag">${role}</em>
        <span class="tut-skill-meta">
          <i class="tut-meta-cost">${cost}&nbsp;ϟ</i>
          <i class="tut-meta-cd">${cd ? cd + ' s' : t('公共冷却', 'GCD only')}</i>
        </span>
      </span>
      <span class="tut-skill-desc">${description}</span>
    </button>`;
  };
  const spaceKey = t('空格', 'Space');
  return `<div class="tut-skills-intro">
      <p class="tut-note">${t('每张技能卡标注了定位、能耗与基础冷却。点击任意卡片可直达图解词条。',
        'Each card shows tactical role, cost and base cooldown. Select any skill to inspect its diagram.')}</p>
    </div>
    <div class="tut-sides tut-skills">
      <section class="tut-droplet tut-side-card">
        <div class="tut-side-head">
          <h3>${t('水滴', 'Droplet')}</h3>
          <span class="tut-side-badge mono">${t('推进能量 ϟ', 'ENERGY ϟ')}</span>
        </div>
        ${skill('Q', 'Q', labels.btnSnap, t('追击斩首', 'Pursuit'), cfg.skillCostSnap, 0, t(
          '追击远处的战舰时，先框住目标，再向它冲刺；框内直接施放则优先锁定突围舰。',
          'To catch a distant ship, box it first, then dash toward it; inside a box, targets urgent breakouts.'))}
        ${skill('E', 'E', labels.btnFlare, t('全图压制', 'Scan & Stall'), cfg.skillCostFlare, cfg.flareCd, t(
          '照出全图突围舰，令未免疫的蓝圈回退并停滞注液，黄圈退回蓝圈，同时清除减速。',
          'Reveal launch groups across the field, roll back non-immune fills and clear active slows.'))}
        ${skill('Space', spaceKey, labels.btnDragon, t('密群清屏', 'Cluster Sweep'), cfg.skillCostDragon, cfg.dragonCd, t(
          `冲入密集舰群后开启，加速穿刺并引发连爆，持续 ${cfg.dragonDuration} 秒且无视减速。`,
          `Trigger inside a dense group for ${cfg.dragonDuration} s of faster piercing, chain blasts and slow immunity.`))}
        <p class="tut-note">${t('舰队能加速注液、打断穿刺。红线来袭时，框选另一翼再穿刺闪避。被撞后致盲 2 秒，仍可框选。', 'The fleet can boost launches and interrupt a dash. When red lines appear, target the other flank and dash. On impact, keep issuing orders through the 2 s blackout.')}</p>
        <p class="tut-note tut-energy-note">${t(`三项技能共用推进能量，施放后共享 ${cfg.skillGlobalCd} 秒公共冷却；清框与截杀均可回能。`,
          `Shared propulsion energy with a ${cfg.skillGlobalCd}s global cooldown; box clears and intercepts restore energy.`)}</p>
      </section>
      <section class="tut-fleet tut-side-card">
        <div class="tut-side-head">
          <h3>${t('人类舰队', 'Human fleet')}</h3>
          <span class="tut-side-badge mono">${t('指挥算力 ϟ', 'POWER ϟ')}</span>
        </div>
        ${skill('Q', 'Q', labels.btnFleetFocusPin, t('减速 / 打断', 'Slow / Interrupt'), BRAKE_COST, BRAKE_COOLDOWN, t(
          `通常将水滴降至原速的 32%，持续 2.6 秒。前进四载人舰亮红框、响双音时，立即按 Q 打断穿刺，无需暴击。预警最多 ${BRAKE_WINDOW_SECONDS} 秒。`,
          `Slows to 32% speed for 2.6 s normally. Red brackets and two tones on a crewed Ahead Four ship? Press Q to stop the Snap without a crit (up to ${BRAKE_WINDOW_SECONDS} s).`))}
        ${skill('E', 'E', labels.btnFleetOverpress, t('加速突围', 'Boost'), 35, OVERPRESS_COOLDOWN, t(
          '多组舰船同时注液时施放，大幅推进所有蓝圈进度，并缩短进行中的黄圈倒计时。',
          'Best used with multiple active groups: boosts all blue rings and shortens gold countdowns.'))}
        ${skill('Space', spaceKey, labels.btnFleetCloudCage, t('盲视护航', 'Cloud Blackout'), 50, CLOUD_COOLDOWN, t(
          '牺牲 2–8 艘战舰。首次命中致盲 4 秒，暴击 5 秒。后续撞击不续时。',
          'Sacrifice 2–8 ships. The first hit blinds for 4s (5s on a crit). Later hits do not extend it.'))}
        <p class="tut-note">${t('3 秒内连下两道突围令，两组各有至少 6 艘准备突围时，水滴会加快追击。可错开下令或用铸云掩护。', 'Two groups of 6+ ordered within 3s draw a faster response. Stagger orders or use Cloud Blackout.')}</p>
        <p class="tut-note tut-energy-note">${t('三项技能共用指挥算力；手动突围框首舰起飞（+6）与载人舰突围（+2）可恢复算力。',
          'Shared command power; first launch per manual box (+6) and each crewed escape (+2) restore power.')}</p>
      </section>
    </div>`;
}

function manualControls(body, t, settings, openSettings) {
  const isTouchDevice = platform.getViewport().isTouch;
  body.innerHTML = `<div class="tut-controls-bar">
      <div class="tut-tip-sides" role="group" aria-label="${t('操作方式', 'Input method')}">
        <button class="pill-btn" data-input="mouse">${t('键盘与鼠标', 'Mouse &amp; keyboard')}</button>
        <button class="pill-btn" data-input="trackpad">${t('触控板', 'Trackpad')}</button>
        <button class="pill-btn" data-input="touch">${t('触屏', 'Touch')}</button>
      </div>
      <button type="button" class="pill-btn tut-settings-link" aria-haspopup="dialog" aria-controls="mix-dialog">
        ${t('在设置中切换触控板模式', 'Change trackpad mode in Settings')} <span aria-hidden="true">→</span>
      </button>
    </div>
    <div class="tut-sides tut-controls"></div>`;
  const buttons = body.querySelectorAll('[data-input]');
  const link = body.querySelector('.tut-settings-link');
  if (openSettings) link.addEventListener('click', openSettings);
  function show(mode) {
    const touch = mode === 'touch';
    const trackpad = mode === 'trackpad';
    for (const btn of buttons) btn.setAttribute('aria-pressed', String(btn.dataset.input === mode));
    link.classList.toggle('hidden', !trackpad || !openSettings);
    const coreBadge = `<span class="tut-core-badge">${t('高频', 'CORE')}</span>`;
    const row = (action, value, core = false) =>
      `<div${core ? ' class="is-core"' : ''}><dt>${action}${core ? coreBadge : ''}</dt><dd>${value}</dd></div>`;
    const block = (heading, sub, rows) => `<section class="tut-ctrl-card">
      <div class="tut-ctrl-head"><h3>${heading}</h3><span>${sub}</span></div>
      <dl>${rows.join('')}</dl>
    </section>`;
    const skillKeys = t('<kbd>Q</kbd> <kbd>E</kbd> <kbd class="kbd-space">空格</kbd>', '<kbd>Q</kbd> <kbd>E</kbd> <kbd class="kbd-space">Space</kbd>');
    body.querySelector('.tut-controls').innerHTML = block(
      t('下令与对局', 'Orders &amp; match'),
      t('战斗指挥', 'Combat'),
      [
        row(t('框选下令', 'Box order'),
          touch ? t('单指拖动后松开', 'Drag one finger and release')
            : trackpad ? t('按住左键拖动后松开', 'Left-drag and release')
              : t('按住鼠标右键拖动后松开', 'Right-drag and release'), true),
        row(t('快速点选', 'Quick order'),
          touch ? t('单指轻点', 'Tap once')
            : trackpad ? t('单击左键', 'Left-click')
              : t('单击鼠标右键', 'Right-click'), true),
        row(t('使用技能', 'Use skill'), touch ? t('点底部技能按钮', 'Tap a skill at the bottom') : skillKeys, true),
        ...(touch ? [] : [row(t('水滴预排下一框', 'Queue next hunt'),
          trackpad ? t('<kbd>Shift</kbd> + 左键拖动', '<kbd>Shift</kbd> + left-drag')
            : t('<kbd>Shift</kbd> + 右键拖动', '<kbd>Shift</kbd> + right-drag'))]),
        row(t('暂停或继续', 'Pause / resume'), touch ? t('点右上角 Ⅱ 或「继续战斗」', 'Tap Ⅱ or Resume') : '<kbd>Esc</kbd>'),
        row(t('重新开局', 'Restart'), touch ? t('点右上角 R', 'Tap R at top right') : '<kbd>R</kbd>'),
      ]
    ) + block(
      t('视野与小地图', 'Camera &amp; minimap'),
      t('态势观察', 'Recon'),
      [
        row(t('移动视野', 'Pan'),
          touch ? t('双指拖动', 'Drag two fingers')
            : trackpad ? t('右键拖动、<kbd>Option/Alt</kbd> + 左键拖动，或方向键', 'Right-drag, <kbd>Option/Alt</kbd> + left-drag, or arrow keys')
              : t('左键或中键拖动，也可用方向键', 'Left or middle drag, or arrow keys')),
        row(t('缩放视野', 'Zoom'),
          touch ? t('双指捏合或张开', 'Pinch or spread')
            : trackpad ? t('触控板双指上下滑动', 'Two-finger scroll on trackpad')
              : t('滚动鼠标滚轮', 'Scroll the mouse wheel')),
        row(t('小地图定位', 'Move to location'), touch ? t('在小地图上轻点或拖动', 'Tap or drag on the minimap') : t('在小地图上左键点击或拖动', 'Left-click or drag on the minimap')),
        ...(touch ? [] : [row(t('远程下令', 'Remote order'), t('在小地图上单击右键', 'Right-click the minimap'))]),
        row(t('切换小窗倍率', 'Scope zoom'), touch ? t('点小窗下方的倍率按钮', 'Tap the zoom button below the scope') : '<kbd>V</kbd>'),
        row(t('展开或收起地图', 'Toggle map'), touch ? t('点小地图旁的按钮', 'Tap the map toggle') : '<kbd>M</kbd>'),
      ]
    );
  }
  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const m = btn.dataset.input;
      show(m);
    });
  }
  show(isTouchDevice ? 'touch' : settings?.trackpadMode ? 'trackpad' : 'mouse');
}

// Only allocate pixels for the visible rows and their neighbors.
let diagramObserver;

export function clearManualLibrary() {
  diagramObserver?.disconnect();
  diagramObserver = null;
  const body = document.getElementById('tut-body');
  if (body.classList.contains('tut-library')) {
    body.classList.remove('tut-library');
    body.replaceChildren();
  }
}

function sidePillars(side, t) {
  if (side === 'fleet') {
    return {
      title: t('人类舰队 · 3 条取胜铁律', 'Human Fleet · 3 Core Rules'),
      items: [
        [t('远离水滴拉小框', 'Tight S-box far away'), t('紧框 4–12 艘。远离水滴且无强光时，S 框通常到 74% 才暴露', 'Box 4–12 tightly. Distant S boxes stay hidden until 74% unless scanned.')],
        [t('两翼交替调虎离山', 'Split both flanks'), t('双线注液拉扯水滴，多组注液时按 E', 'Run opposite flanks; pop E when several groups fill')],
        [t('关键节点 Q/Space 护航', 'Escort with Q / Space'), t('Space 铸云掩护点火，前进四亮红框按 Q 打断穿刺', 'Cloud covers launch. Use Q on red brackets to stop a Snap.')],
      ],
    };
  }
  return {
    title: t('水滴 · 3 条取胜铁律', 'Droplet · 3 Core Rules'),
    items: [
      [t('贴列拉细长 S 框', 'Draw narrow S strips'), t('贴着一排拉 1.30× 速 S 框，别让自动巡航 0.78× 拖慢', 'Tight rows fly at 1.30×; never coast on 0.78× auto')],
      [t('留意即将逃逸的载人舰', 'Watch for imminent escapes'), t('距离相近先拦黄圈，再拦蓝圈。前进四仍可用 Q 追击', 'At similar range, gold before blue. Use Q to chase launched ships.')],
      [t('冲群开大不断连穿', 'Dive in for Space'), t('留 65 ϟ 冲入密群开银光巨龙，连穿不断冲高分', 'Save 65 ϟ for dense clusters and keep chains alive')],
    ],
  };
}

function curatedTactics(side, t, touch, trackpad) {
  const all = pauseNotes(side, t, touch, trackpad);
  const picks = side === 'fleet'
    ? [
        [6, 'basics'], [0, 'basics'], [1, 'basics'], [10, 'basics'],
        [2, 'skills'], [3, 'skills'], [4, 'skills'], [16, 'skills'],
        [5, 'scoring'], [28, 'scoring'], [38, 'scoring'], [29, 'scoring'],
      ]
    : [
        [0, 'basics'], [1, 'basics'], [2, 'basics'], [3, 'basics'],
        [13, 'skills'], [17, 'skills'], [7, 'skills'], [11, 'skills'],
        [5, 'scoring'], [22, 'scoring'], [23, 'scoring'], [29, 'scoring'],
      ];
  return picks.map(([index, category]) => ({ ...all[index], category }));
}

function manualLibrary(body, t, renderer, side, onSideChange, tab, term, trackpad) {
  const glossary = tab === 'glossary';
  const topics = glossary ? [
    ['signals', t('核心信号', 'Signals'), t('蓝圈、黄圈、前进四与死舰', 'Rings, Ahead Four & casualties')],
    ['mechanics', t('战场与指挥', 'Mechanics'), t('盲视期、名舰、评级与绝境', 'Opening, flagships, grades & Last Stand')],
    ['abilities', t('双阵营技能', 'Abilities'), t('六大技能、斩矛与致盲金属云', 'All 6 skills, Spear Cut & metal cloud')],
    ['scoring', t('战报与评分', 'Scoring & Replays'), t('逃逸数、均舰航程、SSS 与录像码', 'Escapes, distance/kill, SSS & codes')],
  ] : [
    ['basics', t('拉框与控场', 'Core & Control'), t('开局节奏、S 级框与目标优先级', 'Opening rhythm, S-grades & priority')],
    ['skills', t('技能与回能', 'Skills & Energy'), t('三大技能释放时机与资源循环', 'Skill timing & resource recovery')],
    ['scoring', t('残局与高分', 'Endgame & Scoring'), t('残局决胜、航程效率与 SSS 门槛', 'Late game, efficiency & SSS ranks')],
  ];
  const hotTerms = [
    [t('蓝圈', 'Blue ring'), t('蓝圈', 'Blue ring')],
    [t('黄圈', 'Gold ring'), t('黄圈', 'Gold ring')],
    [t('前进四', 'Ahead Four'), t('前进四', 'Ahead Four')],
    [t('过载死舰', 'Overload'), t('死舰', 'Overload')],
    [t('弃舰', 'Abandoned'), t('弃舰', 'Abandoned')],
    [t('名舰', 'Named ships'), t('名舰', 'Named ships')],
    ['Q', 'Q'],
    ['E', 'E'],
    [t('空格', 'Space'), 'Space'],
  ];
  const touch = platform.getViewport().isTouch;
  body.classList.add('tut-library');
  const toolbar = glossary ? `
    <input type="search" aria-label="${t('搜索全部名词', 'Search all terms')}" aria-controls="tut-tip-list"
      placeholder="${t('搜索名词、信号或按键', 'Find a term, signal or key')}" autocomplete="off">
    <select class="tut-topic-select" aria-label="${t('选择分类', 'Topic')}" aria-controls="tut-tip-list">
      <option value="all"></option>
      ${topics.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}
    </select>` : `
    <div class="tut-tip-sides" role="group" aria-label="${t('阵营', 'Side')}">
      <button class="pill-btn" data-side="droplet" aria-controls="tut-tip-list">${t('水滴', 'Droplet')}</button>
      <button class="pill-btn" data-side="fleet" aria-controls="tut-tip-list">${t('人类舰队', 'Fleet')}</button>
    </div>
    <select class="tut-topic-select" aria-label="${t('选择分类', 'Topic')}" aria-controls="tut-tip-list">
      <option value="all"></option>
      ${topics.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}
    </select>`;
  body.innerHTML = `
    <div class="tut-tip-toolbar">${toolbar}</div>
    <div class="tut-topic-pills" role="group" aria-label="${t('按分类筛选', 'Filter by topic')}"></div>
    <div id="tut-tip-list" tabindex="0" role="region" aria-label="${glossary ? t('名词解释', 'Glossary') : t('战术技巧', 'Tactical tips')}"></div>`;
  const list = body.querySelector('#tut-tip-list');
  const select = body.querySelector('select');
  const topicPills = body.querySelector('.tut-topic-pills');
  const search = body.querySelector('input');
  let notes, currentSide = side;
  function draw(canvas) {
    canvas.width = 756;
    canvas.height = 324;
    drawTipDiagram(canvas, renderer, notes[canvas.dataset.index], t);
  }
  if (typeof IntersectionObserver !== 'undefined') {
    diagramObserver = new IntersectionObserver(entries => {
      for (const { target, isIntersecting } of entries) {
        if (!list.contains(target)) continue;
        if (isIntersecting) draw(target);
        else target.width = target.height = 0;
      }
    }, { root: list, rootMargin: '300px 0px' });
  }

  function syncTopicPills() {
    const active = select.value;
    const counts = new Map();
    for (const note of notes) counts.set(note.category, (counts.get(note.category) || 0) + 1);
    const pills = [['all', t('全部', 'All'), notes.length], ...topics.map(([id, name]) => [id, name, counts.get(id) || 0])];
    topicPills.innerHTML = pills.map(([id, name, count]) =>
      `<button type="button" class="tut-topic-pill" data-topic="${id}" aria-pressed="${String(active === id)}">${name} <span class="mono">${count}</span></button>`
    ).join('');
  }

  function renderList() {
    diagramObserver?.disconnect();
    list.replaceChildren();
    list.scrollTop = 0;
    const query = search?.value.toLowerCase().trim() || '';
    syncTopicPills();
    const shortcut = ['q', 'e', 'space'].includes(query);
    const results = query ? notes.filter(note => shortcut
      ? note.title.toLowerCase().endsWith(' · ' + query)
      : note.search.includes(query)) : notes;
    const active = select.value;
    if (glossary && !query) {
      const chips = document.createElement('div');
      chips.className = 'tut-hot-terms';
      chips.innerHTML = `<span class="tut-hot-label">${t('常用速查', 'Quick lookup')}</span>` +
        hotTerms.map(([label, q]) => `<button type="button" class="tut-hot-chip" data-chip="${q}">${label}</button>`).join('');
      list.appendChild(chips);
    }
    if (!glossary && active === 'all') {
      const p = sidePillars(currentSide, t);
      const box = document.createElement('div');
      box.className = 'tut-pillars';
      box.innerHTML = `<div class="tut-pillars-head">
          <span class="tut-pillars-tag">${t('核心纲要', 'ESSENTIALS')}</span>
          <strong>${p.title}</strong>
        </div>
        <div class="tut-pillars-grid">${p.items.map(([head, desc], idx) => `
          <div class="tut-pillar-item">
            <span class="tut-pillar-num mono">0${idx + 1}</span>
            <div><b>${head}</b><small>${desc}</small></div>
          </div>`).join('')}</div>`;
      list.appendChild(box);
    }
    for (const [id, name, subtitle] of topics) {
      if (!query && active !== 'all' && id !== active) continue;
      const group = results.filter(note => note.category === id);
      if (!group.length) continue;
      const section = document.createElement('section');
      const subHtml = subtitle ? `<em class="tut-sec-sub">${subtitle}</em>` : '';
      section.innerHTML = `<h3>${name} <span class="mono">${String(group.length).padStart(2, '0')}</span>${subHtml}</h3>
        <div class="tut-tip-grid">${group.map(note => `<article>
            <canvas data-index="${notes.indexOf(note)}" width="0" height="0" aria-hidden="true"></canvas>
            <h4>${note.title}</h4>
            <p>${note.body}</p>
          </article>`).join('')}</div>`;
      list.appendChild(section);
    }
    if (!list.querySelector('section')) {
      const empty = document.createElement('div');
      empty.className = 'tut-empty';
      empty.textContent = t('未找到匹配的名词。试试「蓝圈」「死舰」「名舰」或输入 Q / E / Space。', 'No matching terms. Try “blue ring”, “Ahead Four”, “named ships” or Q / E / Space.');
      list.appendChild(empty);
    }
    for (const canvas of list.querySelectorAll('canvas')) {
      if (diagramObserver) diagramObserver.observe(canvas);
      else draw(canvas);
    }
  }

  select.addEventListener('change', renderList);
  topicPills.addEventListener('click', event => {
    const pill = event.target.closest('[data-topic]');
    if (!pill) return;
    if (search && search.value) search.value = '';
    select.value = pill.dataset.topic;
    renderList();
  });

  if (glossary) {
    notes = glossaryNotes(t);
    list.className = 'tut-droplet';
    topicPills.className = 'tut-topic-pills tut-droplet';
    select.options[0].textContent = t('全部词条', 'All terms') + ' · ' + notes.length;
    list.addEventListener('click', event => {
      const chip = event.target.closest('[data-chip]');
      if (!chip) return;
      search.value = chip.dataset.chip;
      renderList();
      search.focus();
    });
    search.value = term;
    search.addEventListener('input', renderList);
    renderList();
    return;
  }

  const buttons = body.querySelectorAll('[data-side]');
  function chooseSide(value) {
    currentSide = value;
    notes = curatedTactics(value, t, touch, trackpad);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.side === value));
    list.className = 'tut-' + value;
    topicPills.className = 'tut-topic-pills tut-' + value;
    select.options[0].textContent = t('精选技巧', 'Core tips') + ' · ' + notes.length;
    onSideChange(value);
    renderList();
  }
  for (const button of buttons) button.addEventListener('click', () => chooseSide(button.dataset.side));
  chooseSide(side);
}

export function renderTutorialModalContent(tabId, lang, renderer, side, onSideChange, term = '', settings = null, openSettings = null) {
  clearManualLibrary();
  const labels = I18N[lang] || I18N.zh;
  const t = (zh, en) => lang === 'en' ? en : zh;
  const pages = [
    ['overview', t('快速上手', 'Quick start'), manualOverview],
    ['controls', t('操作指南', 'Controls'), manualControls],
    ['skills', t('技能速查', 'Skills'), manualSkills],
    ['tips', t('战术技巧', 'Tactics'), manualLibrary],
    ['glossary', t('名词解释', 'Glossary'), manualLibrary],
  ];
  const [current, , render] = pages.find(([id]) => id === tabId) || pages[0];
  document.getElementById('tut-title').textContent = labels.btnTutorial;
  document.getElementById('btn-tut-launch-ob').textContent = t('开始实战教学', 'Start training');
  document.getElementById('btn-tut-close-foot').textContent = labels.btnClose;
  document.getElementById('btn-close-tut').setAttribute('aria-label', labels.btnClose);

  const tabs = document.getElementById('tut-tabs');
  for (const [idx, [id, name]] of pages.entries()) {
    // Reuse buttons to retain keyboard focus when the page changes.
    let button = tabs.querySelector(`[data-tab="${id}"]`);
    if (!button) {
      button = document.createElement('button');
      button.className = 'pill-btn tut-tab-btn';
      button.dataset.tab = id;
      button.setAttribute('aria-controls', 'tut-body');
      tabs.appendChild(button);
    }
    button.innerHTML = `<span class="tut-tab-idx mono">0${idx + 1}</span><span>${name}</span>`;
    button.classList.toggle('active', id === current);
    button.setAttribute('aria-pressed', String(id === current));
  }
  const body = document.getElementById('tut-body');
  if (render === manualLibrary) render(body, t, renderer, side, onSideChange, current, term, settings?.trackpadMode);
  else if (render === manualControls) render(body, t, settings, openSettings);
  else {
    body.innerHTML = render(t, labels, settings);
    const sides = body.querySelector('.tut-sides');
    if (side === 'fleet' && platform.getViewport().width <= 720) sides.prepend(sides.querySelector('.tut-fleet'));
  }
  body.scrollTop = 0;
}
