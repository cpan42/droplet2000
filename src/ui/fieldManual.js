// Keep each page in one layout for both languages.
import { BATTLE_CFG } from '../core/world.js';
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

function manualOverview(t) {
  const drag = platform.getViewport().isTouch
    ? t('单指拖动框选，松手下令。', 'Drag with one finger to select ships. Release to give the order.')
    : t('按住鼠标右键拖动框选，松开下令。', 'Hold the right mouse button and drag to select ships. Release to give the order.');
  return `<p class="tut-lead">${t('一枚水滴，2,000 艘战舰', 'One Droplet against 2,000 ships')}</p>
    <p>${drag}</p>
    <div class="tut-sides">
      <section class="tut-droplet">
        <h3>${t('水滴', 'Droplet')}</h3>
        <b>${t('拦截突围的战舰，尽量减少逃逸。', 'Intercept as many escaping ships as you can.')}</b>
        ${manualDiagram(false)}
        <p>${t('先框住<b>一列战舰</b>。水滴会自动规划路线，连续穿过舰体。',
          'Box <b>one column of ships</b>. The Droplet plots its own path through them.')}</p>
        <p>${t('看到黄圈时，优先框住它们，抢在点火前拦截。',
          'Look for gold rings next. Box those ships before they launch.')}</p>
      </section>
      <section class="tut-fleet">
        <h3>${t('人类舰队', 'Human fleet')}</h3>
        <b>${t('掩护尽可能多的战舰带着船员逃生。', 'Help as many ships escape with their crews as you can.')}</b>
        ${manualDiagram(true)}
        <p>${t('开局最多 15 秒无法下令。等水滴显形，在远离它的一侧框住相邻的 <b>4–12 艘</b>。',
          'Wait up to 15 seconds for orders to unlock. Box <b>4–12 nearby ships</b> far from the Droplet.')}</p>
        <p>${t('战舰会自动准备起飞。趁这时在另一侧再框一组。',
          'They prepare to launch automatically. Start another group on the opposite flank.')}</p>
      </section>
    </div>
    <div class="tut-escape">
      <div class="tut-sequence">
        <span>${t('蓝圈注液', 'Blue · Fill')}</span>
        <span>${t('黄圈倒计时', 'Gold · Countdown')}</span>
        <span>${t('前进四', 'Ahead Four')}</span>
      </div>
      <p>${t(`进入前进四后仍可拦截。载人战舰飞满 ${BATTLE_CFG.aheadFourEscapeDuration} 秒或抵达逃逸线，即算逃逸。`,
        `A ship in Ahead Four can still be intercepted. It escapes with its crew after ${BATTLE_CFG.aheadFourEscapeDuration} seconds or upon reaching the escape ring.`)}</p>
    </div>`;
}

function manualSkills(t, labels) {
  const cfg = BATTLE_CFG;
  const skill = (key, label, cost, cd, description) => {
    const name = label.replace(/ \([^)]+\)$/, '');
    return `<button type="button" class="tut-skill" data-tab="glossary" data-term="${name}">
      <span class="tut-skill-head">
        <kbd>${key}</kbd>
        <b>${name}</b>
        <span>${cost}&nbsp;ϟ · ${cd ? cd + ' s' : t('仅公共冷却', 'Shared only')}</span>
      </span>
      <span>${description}</span>
    </button>`;
  };
  return `<p class="tut-note">${t('右侧为消耗和基础冷却时间。点击技能查看图解。',
    'Each skill lists its cost and base cooldown. Select a skill for its diagram.')}</p>
    <div class="tut-sides tut-skills">
      <section class="tut-droplet">
        <h3>${t('水滴', 'Droplet')}</h3>
        ${skill('Q', labels.btnSnap, cfg.skillCostSnap, 0, t(
          '追击远处的战舰时，先框住目标，再向它冲刺。',
          'To catch a distant ship, box it first, then dash toward it.'))}
        ${skill('E', labels.btnFlare, cfg.skillCostFlare, cfg.flareCd, t(
          '照出突围舰。未免疫的蓝圈会回退并短暂停止注液，黄圈会退回蓝圈。',
          'Reveal launch groups and delay ignition by rolling back fill progress on ships without immunity.'))}
        ${skill('Space', labels.btnDragon, cfg.skillCostDragon, cfg.dragonCd, t(
          `冲入密集舰群后开启，加速穿刺并引发连爆，持续 ${cfg.dragonDuration} 秒。`,
          `Trigger inside a dense group for ${cfg.dragonDuration} seconds of faster piercing and chain explosions.`))}
        <p class="tut-note">${t(`三项技能共用推进能量。每次施放后都要等 ${cfg.skillGlobalCd} 秒才能再用技能。`,
          `All three use propulsion energy and share a ${cfg.skillGlobalCd}-second cooldown.`)}</p>
      </section>
      <section class="tut-fleet">
        <h3>${t('人类舰队', 'Human fleet')}</h3>
        ${skill('Q', labels.btnFleetFocusPin, 30, 8, t(
          '水滴靠近时，附近战舰齐射电磁弹。水滴通常会降至原速的 32%，持续 2.6 秒。',
          'As the Droplet approaches, nearby ships fire an EM salvo, normally slowing it to 32% speed for 2.6 seconds.'))}
        ${skill('E', labels.btnFleetOverpress, 35, 10, t(
          '多组舰船准备起飞时，加快蓝圈注液，缩短黄圈倒计时。',
          'When several groups are preparing, boost all blue rings and shorten gold countdowns.'))}
        ${skill('Space', labels.btnFleetCloudCage, 50, 14, t(
          '水滴逼近突围队时，牺牲 2–8 艘战舰铸云。命中后通常困住水滴 4.5 秒。',
          'Sacrifice 2–8 ships to cover a launch. A hit normally traps the Droplet in a cloud for 4.5 seconds.'))}
        <p class="tut-note">${t('三项技能共用指挥算力。手动突围框首舰起飞和载人战舰逃逸都能恢复算力。',
          'All three use command power. First launches in manual boxes and crewed escapes restore it.')}</p>
      </section>
    </div>`;
}

function manualControls(body, t) {
  body.innerHTML = `<div class="tut-tip-sides" role="group" aria-label="${t('操作方式','Input method')}">
      <button class="pill-btn" data-input="mouse">${t('键盘与鼠标', 'Mouse &amp; keyboard')}</button>
      <button class="pill-btn" data-input="touch">${t('触屏', 'Touch')}</button>
    </div>
    <div class="tut-sides tut-controls"></div>`;
  const buttons = body.querySelectorAll('[data-input]');
  function show(touch) {
    for (const btn of buttons) btn.setAttribute('aria-pressed', String((btn.dataset.input === 'touch') === touch));
    const row = (action, value) => `<div><dt>${action}</dt><dd>${value}</dd></div>`;
    const block = (heading, rows) => `<section><h3>${heading}</h3><dl>${rows.join('')}</dl></section>`;
    body.querySelector('.tut-controls').innerHTML = block(t('下令与对局', 'Orders &amp; match'), [
      row(t('框选下令', 'Box order'), touch ? t('单指拖动后松开', 'Drag one finger and release') : t('按住鼠标右键拖动后松开', 'Right-drag and release')),
      row(t('快速点选', 'Quick order'), touch ? t('单指轻点', 'Tap once') : t('单击鼠标右键', 'Right-click')),
      ...(touch ? [] : [row(t('水滴预排下一框', 'Queue next hunt'), t('<kbd>Shift</kbd> + 右键拖动', '<kbd>Shift</kbd> + right-drag'))]),
      row(t('使用技能', 'Use skill'), touch ? t('点底部技能按钮','Tap a skill at the bottom') : '<kbd>Q</kbd> <kbd>E</kbd> <kbd>Space</kbd>'),
      row(t('暂停或继续', 'Pause / resume'), touch ? t('点右上角 Ⅱ 或「继续战斗」', 'Tap Ⅱ or Resume') : '<kbd>Esc</kbd>'),
      row(t('重新开局', 'Restart'), touch ? t('点右上角 R', 'Tap R at top right') : '<kbd>R</kbd>'),
    ]) + block(t('视野与小地图', 'Camera &amp; minimap'), [
      row(t('移动视野', 'Pan'), touch ? t('双指拖动', 'Drag two fingers') : t('左键或中键拖动，也可用方向键', 'Left or middle drag, or arrow keys')),
      row(t('缩放视野', 'Zoom'), touch ? t('双指捏合或张开', 'Pinch or spread') : t('滚动鼠标滚轮', 'Scroll the mouse wheel')),
      row(t('小地图定位', 'Move to location'), touch ? t('在小地图上轻点或拖动', 'Tap or drag on the minimap') : t('在小地图上左键点击或拖动', 'Left-click or drag on the minimap')),
      ...(touch ? [] : [row(t('远程下令', 'Remote order'), t('在小地图上单击右键', 'Right-click the minimap'))]),
      row(t('切换小窗倍率', 'Scope zoom'), touch ? t('点小窗下方的倍率按钮', 'Tap the zoom button below the scope') : '<kbd>V</kbd>'),
      row(t('展开或收起地图', 'Toggle map'), touch ? t('点小地图旁的按钮', 'Tap the map toggle') : '<kbd>M</kbd>'),
    ]);
  }
  for (const btn of buttons) btn.addEventListener('click', () => show(btn.dataset.input === 'touch'));
  show(platform.getViewport().isTouch);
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

function manualLibrary(body, t, renderer, side, onSideChange, tab, term) {
  const glossary = tab === 'glossary';
  const topics = glossary ? [
    ['battle', t('战场与阵营', 'Battlefield'), t('水滴、名舰、盲视期', 'Droplet, fleets, opening'), 'probe'],
    ['escape', t('战舰状态', 'Ship states'), t('深海、前进四、死舰', 'Deep Sea, Ahead Four'), 'rings'],
    ['orders', t('框选与指挥', 'Orders'), t('框选评级、热信号、槽位', 'Boxes, grades, slots'), 'path'],
    ['droplet', t('水滴技能与机制', 'Droplet abilities'), t('银光巨龙、斩矛、连穿', 'Silver Dragon, chains'), 'dragon'],
    ['fleet', t('舰队技能与机制', 'Fleet abilities'), t('电磁急停、铸云、算力', 'EM Brake, clouds, power'), 'salvo'],
    ['report', t('战报与回放', 'Results & replays'), t('逃逸数、评级、录像码', 'Escapes, ranks, codes'), 'timeline'],
  ] : [
    ['basics', t('基础技巧', 'Basics')],
    ['advanced', t('进阶战术', 'Advanced tactics')],
    ['strategy', t('实战策略', 'Field strategy')],
    ['endgame', t('终局决策', 'Endgame')],
    ['scoring', t('高分攻略', 'Scoring')],
  ];
  const touch = platform.getViewport().isTouch;
  body.classList.add('tut-library');
  const toolbar = glossary ? `
    <button class="pill-btn tut-back hidden">← ${t('分类目录', 'Categories')}</button>
    <input type="search" aria-label="${t('搜索全部名词', 'Search all terms')}" aria-controls="tut-tip-list"
      autocomplete="off">` : `
    <div class="tut-tip-sides" role="group" aria-label="${t('阵营', 'Side')}">
      <button class="pill-btn" data-side="droplet" aria-controls="tut-tip-list">${t('水滴', 'Droplet')}</button>
      <button class="pill-btn" data-side="fleet" aria-controls="tut-tip-list">${t('人类舰队', 'Fleet')}</button>
    </div>
    <select aria-label="${t('选择分类', 'Topic')}" aria-controls="tut-tip-list">
      <option value="all"></option>
      ${topics.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}
    </select>`;
  body.innerHTML = `
    <div class="tut-tip-toolbar">${toolbar}</div>
    <div id="tut-tip-list" tabindex="0" role="region" aria-label="${glossary ? t('名词解释', 'Glossary') : t('战术技巧', 'Tactical tips')}"></div>`;
  const list = body.querySelector('#tut-tip-list');
  const select = body.querySelector('select');
  const search = body.querySelector('input');
  const back = body.querySelector('.tut-back');
  let notes, category;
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

  function renderIndex() {
    list.innerHTML = `<div class="tut-index">${topics.map(([id, name, example]) => `
      <button data-category="${id}">
        <canvas width="294" height="126" aria-hidden="true"></canvas>
        <span><b>${name}</b><small>${example}</small></span>
      </button>`).join('')}</div>`;
    for (const [i, canvas] of list.querySelectorAll('canvas').entries()) {
      drawTipDiagram(canvas, renderer, { art: topics[i][3] }, t, true);
    }
  }

  function renderList() {
    diagramObserver?.disconnect();
    list.replaceChildren();
    list.scrollTop = 0;
    const query = search?.value.toLowerCase().trim();
    if (glossary) {
      const index = !category && !query;
      back.classList.toggle('hidden', index);
      search.placeholder = index ? t('搜索全部名词、信号或按键', 'Find a term, signal or key') : t('搜索全部名词', 'Search all');
      if (index) return renderIndex();
    }
    // Search across every category even if the player is browsing a single one.
    const shortcut = ['q', 'e', 'space'].includes(query);
    const results = query ? notes.filter(note => shortcut
      ? note.title.toLowerCase().endsWith(' · ' + query)
      : note.search.includes(query)) : notes;
    const active = glossary ? category : select.value;
    for (const [id, name] of topics) {
      if (!query && active !== 'all' && id !== active) continue;
      const group = results.filter(note => note.category === id);
      if (!group.length) continue;
      const section = document.createElement('section');
      section.innerHTML = `<h3>${name} <span class="mono">${String(group.length).padStart(2, '0')}</span></h3>
        <div class="tut-tip-grid">${group.map(note => `
          <article>
            <canvas data-index="${notes.indexOf(note)}" width="0" height="0" aria-hidden="true"></canvas>
            <h4>${note.title}</h4>
            <p>${note.body}</p>
          </article>`).join('')}</div>`;
      list.appendChild(section);
    }
    if (!list.children.length) {
      list.textContent = t('未找到匹配的名词。试试「蓝圈」「死舰」或 Q。', 'No matching terms. Try “blue ring”, “Ahead Four” or Q.');
    }
    for (const canvas of list.querySelectorAll('canvas')) {
      if (diagramObserver) diagramObserver.observe(canvas);
      else draw(canvas);
    }
  }

  if (glossary) {
    notes = glossaryNotes(t);
    list.addEventListener('click', event => {
      const button = event.target.closest('[data-category]');
      if (!button) return;
      category = button.dataset.category;
      renderList();
      list.focus({ preventScroll: true });
    });
    back.addEventListener('click', () => {
      const previous = category;
      category = null;
      search.value = '';
      renderList();
      if (previous) list.querySelector(`[data-category="${previous}"]`).focus();
      else list.focus({ preventScroll: true });
    });
    search.value = term;
    search.addEventListener('input', renderList);
    renderList();
    return;
  }

  const buttons = body.querySelectorAll('[data-side]');
  function chooseSide(value) {
    notes = pauseNotes(value, t, touch);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.side === value));
    list.className = 'tut-' + value;
    select.options[0].textContent = t('全部技巧', 'All tips') + ' · ' + notes.length;
    onSideChange(value);
    renderList();
  }
  for (const button of buttons) button.addEventListener('click', () => chooseSide(button.dataset.side));
  select.addEventListener('change', renderList);
  chooseSide(side);
}

export function renderTutorialModalContent(tabId, lang, renderer, side, onSideChange, term = '') {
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
  for (const [id, name] of pages) {
    // Reuse buttons to retain keyboard focus when the page changes.
    let button = tabs.querySelector(`[data-tab="${id}"]`);
    if (!button) {
      button = document.createElement('button');
      button.className = 'pill-btn tut-tab-btn';
      button.dataset.tab = id;
      button.setAttribute('aria-controls', 'tut-body');
      tabs.appendChild(button);
    }
    button.textContent = name;
    button.classList.toggle('active', id === current);
    button.setAttribute('aria-pressed', String(id === current));
  }
  const body = document.getElementById('tut-body');
  if (render === manualLibrary) render(body, t, renderer, side, onSideChange, current, term);
  else if (render === manualControls) render(body, t);
  else {
    body.innerHTML = render(t, labels);
    const sides = body.querySelector('.tut-sides');
    if (side === 'fleet' && platform.getViewport().width <= 720) sides.prepend(sides.querySelector('.tut-fleet'));
  }
  body.scrollTop = 0;
}
