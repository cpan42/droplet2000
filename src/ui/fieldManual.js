// Keep each page in one layout for both languages.
import { BATTLE_CFG, MATCH_SECONDS } from '../core/world.js';
import { I18N } from '../core/i18n.js';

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
  const cfg = BATTLE_CFG;
  return `<p class="tut-lead">${t('末日之战 · 一枚水滴迎战 2,000 艘战舰',
    'Doomsday Battle · One Droplet against 2,000 ships')}</p>
    <p>${t('<b>按住鼠标右键拖动</b>，松开下令。触屏用<b>单指拖动</b>。',
      '<b>Hold the right mouse button and drag</b>, or <b>drag one finger</b> on touchscreens. Release to give an order.')}</p>
    <div class="tut-sides">
      <section class="tut-droplet">
        <h3>${t('水滴', 'Droplet')}</h3>
        <p>${t('拦截突围的战舰，尽量减少逃逸。', 'Intercept ships before they escape.')}</p>
        ${manualDiagram(false)}
        <p>${t('由你框选目标，水滴自动规划穿刺路线。先试着框住<b>一列战舰</b>。', 'Start with <b>one column</b>. You select the targets and the Droplet plots its route.')}</p>
        <p>${t('优先拦截带蓝圈或黄圈的战舰，阻止它们进入前进四。', 'Switch to ships with blue or gold rings to stop them from launching into Ahead Four.')}</p>
        <p class="tut-rank"><b>SSS</b>${t('击毁至少 1,880 艘，且逃逸不超过 2 艘', 'Destroy at least 1,880 ships and let at most 2 escape.')}</p>
      </section>
      <section class="tut-fleet">
        <h3>${t('人类舰队', 'Human fleet')}</h3>
        <p>${t('让尽可能多的船员随舰逃生。', 'Get as many crews to safety as possible.')}</p>
        ${manualDiagram(true)}
        <p>${t('开局暂时看不到水滴，<b>15 秒内</b>解锁指挥权。在远离水滴的一侧框住相邻的 <b>4–12 艘战舰</b>。', 'The Droplet starts hidden. Orders unlock within <b>15s</b>. Box <b>4–12 nearby ships</b> far from the Droplet.')}</p>
        <p>${t('战舰自动注液、点火后进入前进四。换一侧再框一组。', 'Ships fill with fluid, ignite and launch automatically. Start a second group elsewhere to split the pursuit.')}</p>
        <p class="tut-rank"><b>SSS</b>${t('至少 120 艘载人战舰成功逃逸', 'At least 120 crewed ships escape.')}</p>
      </section>
    </div>
    <div class="tut-note">
      <p><b>${t('何时算逃逸？', 'When is a ship safe?')}</b> ${t(
        `进入前进四后，战舰仍可被拦截。存活满 ${cfg.aheadFourEscapeDuration} 秒，或抵达距战场中心 ${cfg.escapeRadius.toLocaleString('en-US')} km 的逃逸线，即算逃逸。`,
        `Ships remain vulnerable until they survive ${cfg.aheadFourEscapeDuration} seconds in Ahead Four or reach the escape ring ${cfg.escapeRadius.toLocaleString('en-US')} km from the center.`)}</p>
      <p>${t(`所有战舰退出战场后结算，单局上限为 ${MATCH_SECONDS / 60} 分钟（游戏时间）。`,
        `The battle ends when no active ships remain or after ${MATCH_SECONDS / 60} minutes of game time.`)}</p>
    </div>`;
}

function manualFleets(t) {
  return `<figure class="tut-fleets">
    <svg viewBox="0 0 360 66" aria-hidden="true">
      <!-- Asian Fleet -->
      <g transform="translate(60,36)">
        <polygon points="34,-4 34,-7 10,-12 -28,-14 -32,-4 10,-3" fill="#d8ccb8"/>
        <polygon points="34,4 34,7 10,12 -28,14 -32,4 10,3" fill="#6e6558"/>
        <line x1="30" y1="-5" x2="8" y2="-5" stroke="#c9b48c" stroke-width="2"/>
        <line x1="30" y1="5" x2="8" y2="5" stroke="#c9b48c" stroke-width="2"/>
        <circle cx="-33" cy="0" r="5" fill="#e6dcc8" opacity="0.7"/>
      </g>
      <!-- American Fleet -->
      <g transform="translate(180,36)">
        <polygon points="36,0 8,-8 -28,-15 -32,0 -28,15 8,8" fill="#cfe0f4"/>
        <polygon points="36,0 8,8 -28,15 -32,0" fill="#4f6785"/>
        <line x1="30" y1="0" x2="-16" y2="0" stroke="#8fa8c0" stroke-width="2"/>
        <circle cx="-34" cy="0" r="5" fill="#dde7f1" opacity="0.75"/>
      </g>
      <!-- European Fleet -->
      <g transform="translate(300,36)">
        <polygon points="36,0 10,-6 -30,-5 -30,5 10,6" fill="#c2e2de"/>
        <polygon points="8,-4 -12,-17 -28,-17 -14,-5" fill="#8fb5a6" opacity="0.85"/>
        <polygon points="8,4 -12,17 -28,17 -14,5" fill="#5d7d71" opacity="0.85"/>
        <circle cx="-33" cy="0" r="5" fill="#dcebe4" opacity="0.75"/>
      </g>
    </svg>
    <figcaption>
      <span>${t('亚洲', 'Asia')} · 800</span>
      <span>${t('北美', 'N. America')} · 650</span>
      <span>${t('欧洲', 'Europe')} · 550</span>
    </figcaption>
  </figure>`;
}

function manualSignals(t) {
  const cfg = BATTLE_CFG;
  const signals = [
    ['prep', t('蓝圈 · 深海注液', 'Blue ring · Deep Sea'),
      t(`向舱内注液，帮助船员承受加速时的过载。蓝圈填满的基础用时为 ${cfg.deepSeaTime} 秒，突围框评级会影响用时。`,
        `Fluid protects the crew during acceleration. The ring fills in ${cfg.deepSeaTime} seconds at base speed. Box grade affects the time.`)],
    ['stall', t('黄虚线 · 注液受阻', 'Dashed gold · Stalled'),
      t('强光让注液暂停。虚线消失后，蓝圈会继续填充。', 'A flare has paused the fill. The blue ring resumes when the dashes disappear.')],
    ['ready', t('黄圈 · 点火倒计时', 'Gold ring · Ignition'),
      t(`黄圈逐渐缩短，通常 ${cfg.deepSeaIgniteTime} 秒后自动起飞。水滴应优先拦截。`,
        `The ring shrinks to launch, normally in ${cfg.deepSeaIgniteTime} seconds. Prioritize these ships as the Droplet.`)],
    ['flight', t('红转白 · 前进四', 'Red to white · Ahead Four'),
      t('战舰已起飞。尾焰变白后，水滴仍有机会追上。', 'A ship is accelerating. It can still be caught after its trail turns white.')],
    ['lost', t('暗紫尾焰 · 过载死舰 †', 'Violet trail · Crew lost †'),
      t('船员已因过载遇难。空舰逃逸单独标记，不计入评级。', 'The crew died from excess acceleration. Escaped hulls marked † do not count toward the fleet’s rank.')],
  ];
  return `<div class="tut-sides">
    <section>
      <h3>${t('识别突围进度', 'Reading a breakout')}</h3>
      ${signals.map(([kind, name, desc]) => `<div class="tut-signal">
        <span class="tut-marker ${kind}" aria-hidden="true"></span>
        <div><b>${name}</b><p>${desc}</p></div></div>`).join('')}
    </section>
    <section class="tut-guide">
      <h3>${t('框选评级', 'Box grades')}</h3>
      <p><b>${t('水滴 · 猎杀框', 'Droplet · Kill box')}</b></p>
      <p>${t('沿舰列拉出窄框，尽量避开空地。评级越高，水滴在框内穿刺越快。',
        'Draw a narrow box along a line of ships. Leave little empty space. Higher grades increase speed inside the box.')}</p>
      <p><b>${t('舰队 · 突围框', 'Fleet · Breakout box')}</b></p>
      <p>${t('框紧相邻的 4–12 艘战舰，容易拿到 S 级，注液快又隐蔽。只框 1–3 艘通常较慢。大框更容易引来水滴，每框最多 24 艘。',
        'A tight group of 4–12 can earn S for speed and stealth. Groups of 1–3 usually fill slowly. Larger boxes draw attention and take up to 24 ships.')}</p>
      <p>${t(`可同时维持 ${cfg.deepSeaSlots} 个突围框。进入绝境期后（剩余战舰不超过 18%）增加到 ${cfg.deepSeaSlots + 1} 个，小队也能快速注液。`,
        `Use up to ${cfg.deepSeaSlots} boxes at once. With 18% or fewer ships left, you get ${cfg.deepSeaSlots + 1} slots and even small groups can fill quickly.`)}</p>
      <h3>${t('舰型与编制', 'Fleet identification')}</h3>
      ${manualFleets(t)}
    </section>
  </div>`;
}

function manualSkills(t, labels) {
  const cfg = BATTLE_CFG;
  const skill = (key, label, cost, cd, description) => `<div class="tut-skill">
    <div class="tut-skill-head">
      <kbd>${key}</kbd>
      <b>${label.replace(/ \([^)]+\)$/, '')}</b>
      <span>${cost}&nbsp;ϟ${cd ? ` · ${cd}s` : ''}</span>
    </div>
    <p>${description}</p>
  </div>`;
  return `<p class="tut-note">${t('按快捷键或点底部技能按钮。每方的三个技能共用一条能量槽（上限 100&nbsp;ϟ），随时间恢复。下列数值为消耗和基础冷却时间。',
    'Each side shares a regenerating pool of 100&nbsp;ϟ. Values show cost and base cooldown.')}</p>
    <div class="tut-sides tut-skills">
      <section class="tut-droplet">
        <h3>${t('水滴', 'Droplet')}</h3>
        ${skill('Q', labels.btnSnap, cfg.skillCostSnap, 0, t(`框选远处目标后冲刺。直接击毁前进四战舰可回收 ${cfg.energyRewardSpearCut}&nbsp;ϟ。`,
          `Box a distant target and dash in. A direct hit on a ship in Ahead Four restores ${cfg.energyRewardSpearCut}&nbsp;ϟ.`))}
        ${skill('E', labels.btnFlare, cfg.skillCostFlare, cfg.flareCd, t(
          `发现多组突围舰时，用强光标记它们。对未免疫的战舰，蓝圈回退 ${cfg.flareDeepSeaSetback * 100} 个百分点并暂停 ${cfg.flareDeepSeaStall} 秒，黄圈退回注液阶段。`,
          `Reveal all launch groups. Unless immune, blue rings lose ${cfg.flareDeepSeaSetback * 100} percentage points and pause for ${cfg.flareDeepSeaStall}s. Gold rings revert to filling.`))}
        ${skill('Space', labels.btnDragon, cfg.skillCostDragon, cfg.dragonCd, t(
          `等水滴冲进密集舰群再开。接下来 ${cfg.dragonDuration} 秒内加速穿刺，触发连环爆炸。`,
          `Wait until the Droplet is inside a dense cluster. Gain speed and trigger chain explosions for ${cfg.dragonDuration}s.`))}
        <p class="tut-note">${t(`手动框选至少 8 艘并清空猎杀框，S 级回收 ${cfg.energyRewardSBox}&nbsp;ϟ，A 级回收 ${cfg.energyRewardABox}&nbsp;ϟ。`,
          `Clear a manual box of 8 or more ships to recover ${cfg.energyRewardSBox}&nbsp;ϟ for S or ${cfg.energyRewardABox}&nbsp;ϟ for A.`)}</p>
      </section>
      <section class="tut-fleet">
        <h3>${t('人类舰队', 'Human fleet')}</h3>
        ${skill('Q', labels.btnFleetFocusPin, 30, 8, t('附近最多 16 艘战舰齐射电磁弹，通常让水滴减速至原速的 32%，持续 2.6 秒。',
          'Up to 16 nearby ships fire an EM salvo, normally slowing the Droplet to 32% speed for 2.6s.'))}
        ${skill('E', labels.btnFleetOverpress, 35, 10, t('所有蓝圈的注液进度立即提高 28 个百分点，暴击时提高 44 个百分点。黄圈的点火倒计时也会缩短。',
          'Advance all blue rings by 28 percentage points (44 on a critical hit) and shorten active ignition countdowns.'))}
        ${skill('Space', labels.btnFleetCloudCage, 50, 14, t('起飞前需要掩护时，牺牲 2–8 艘可用战舰。命中后打断水滴当前的猎杀路线，通常可困住它 4.5 秒。',
          'Sacrifice 2–8 ships for cover. A hit breaks the Droplet’s route and usually traps it for 4.5s.'))}
        <p class="tut-note">${t('每个手动突围框的首舰起飞时恢复 6&nbsp;ϟ。每艘活舰逃逸再恢复 2&nbsp;ϟ。',
          'Recover 6&nbsp;ϟ for the first launch in each manual box and 2&nbsp;ϟ per crewed escape.')}</p>
      </section>
    </div>`;
}

function manualControls(t) {
  const rows = [
    [t('框选下令', 'Select ships'), t('按住鼠标右键拖动，松开下令', 'Right-drag and release'), t('单指拖动后松开', 'Drag one finger and release')],
    [t('快速点选', 'Quick order'), t('单击鼠标右键', 'Right-click'), t('单指轻点', 'Tap')],
    [t('移动视野', 'Pan'), t('左键或中键拖动，也可用方向键', 'Left or middle drag, or arrow keys'), t('双指拖动', 'Drag two fingers')],
    [t('缩放', 'Zoom'), t('滚动鼠标滚轮', 'Scroll wheel'), t('双指捏合或张开', 'Pinch or spread')],
    [t('使用技能', 'Skills'), 'Q / E / Space', t('点底部技能按钮', 'Tap a skill at the bottom')],
    [t('小地图定位', 'Minimap navigation'), t('小地图上左键点击或拖动', 'Left-click or drag on the minimap'), t('在小地图上轻点或拖动', 'Tap or drag on the minimap')],
  ];
  return `<p class="tut-note">${t('在战场上拉框时，游戏会逐渐放慢至 0.28 倍速。松开后恢复正常速度。',
    'As you draw a box on the battlefield, time slows to 0.28×. Release to return to normal speed.')}</p>
    <table class="tut-controls">
      <thead><tr><th>${t('操作', 'Action')}</th><th>${t('键盘与鼠标', 'Mouse &amp; keyboard')}</th><th>${t('触屏', 'Touch')}</th></tr></thead>
      <tbody>${rows.map(([action, mouse, touch]) => `<tr><th scope="row">${action}</th><td>${mouse}</td><td>${touch}</td></tr>`).join('')}</tbody>
    </table>
    <div class="tut-guide">
      <h3>${t('键鼠快捷操作', 'Desktop shortcuts')}</h3>
      <p>${t('<b>水滴预排目标</b>　执行手动猎杀框时，按住 Shift 用鼠标右键拉框，可预排下一个猎杀框。',
        '<b>Queue a kill box</b>　While the Droplet is clearing a manual box, hold Shift and right-drag to queue the next one.')}</p>
      <p>${t('<b>小地图下令</b>　在小地图上单击右键，无需移动主视野即可远程点选。',
        '<b>Remote order</b>　Right-click the minimap to give a quick order without moving the camera.')}</p>
      <p class="tut-keys">${[['V', t('小窗倍率', 'Scope zoom')], ['M', t('小地图', 'Minimap')], ['Esc', t('暂停或继续', 'Pause or resume')], ['R', t('重新开局', 'Restart')]]
        .map(([key, text]) => `<span><kbd>${key}</kbd> ${text}</span>`).join('')}</p>
    </div>`;
}

export function renderTutorialModalContent(tabId, lang) {
  const labels = I18N[lang] || I18N.zh;
  const t = (zh, en) => lang === 'en' ? en : zh;
  const pages = [
    ['overview', t('快速上手', 'Quick start'), manualOverview],
    ['glossary', t('战场信号', 'Signals'), manualSignals],
    ['skills', t('技能速查', 'Skills'), manualSkills],
    ['controls', t('操作指南', 'Controls'), manualControls],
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
  body.innerHTML = render(t, labels);
  body.scrollTop = 0;
}
