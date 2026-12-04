// Illustrated Bilingual Field Manual (Tutorial) & Interactive Skippable Onboarding Controller
// 100% Procedural Inline SVG + Canvas Practice Pad — Zero External Assets!

const TUT_SVGS = {
  battlefield: `
    <svg viewBox="0 0 360 150" class="tut-svg" aria-hidden="true">
      <defs>
        <radialGradient id="tutBgGrad" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stop-color="#14325c" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#040814" stop-opacity="0.95"/>
        </radialGradient>
        <linearGradient id="tutA4" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#40e0ff" stop-opacity="0"/>
          <stop offset="65%" stop-color="#40e0ff" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="1"/>
        </linearGradient>
      </defs>
      <rect width="360" height="150" rx="10" fill="url(#tutBgGrad)" stroke="rgba(92,225,230,0.28)"/>
      <circle cx="180" cy="75" r="64" fill="none" stroke="rgba(64,224,255,0.45)" stroke-width="1.6" stroke-dasharray="7 5"/>
      <circle cx="180" cy="75" r="32" fill="none" stroke="rgba(92,196,245,0.18)" stroke-width="1"/>
      <!-- Three Fleet Clusters -->
      <g fill="#f6bd60"><polygon points="118,62 126,65 118,68"/><polygon points="122,74 130,77 122,80"/><polygon points="115,84 123,87 115,90"/></g>
      <g fill="#62c4ff"><polygon points="172,58 180,61 172,64"/><polygon points="176,72 184,75 176,78"/><polygon points="170,86 178,89 170,92"/></g>
      <g fill="#48ebb8"><polygon points="224,62 232,65 224,68"/><polygon points="228,74 236,77 228,80"/><polygon points="220,86 228,89 220,92"/></g>
      <!-- Droplet & Zig-Zag Postman Trail -->
      <polyline points="82,42 124,65 128,78 178,61 182,76" fill="none" stroke="#80f4ff" stroke-width="1.8"/>
      <ellipse cx="184" cy="76" rx="7" ry="4" fill="#ffffff" stroke="#5ce1e6" stroke-width="1.5"/>
      <!-- Escape Spear -->
      <line x1="232" y1="62" x2="296" y2="32" stroke="url(#tutA4)" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="296" cy="32" r="3" fill="#ffffff"/>
      <text x="180" y="144" text-anchor="middle" fill="#80f4ff" font-size="9" font-family="ui-monospace,monospace">3,600 km ESCAPE RING · 2,000 SHIPS vs 1 DROPLET</text>
    </svg>`,

  fleetShips: `
    <svg viewBox="0 0 360 92" class="tut-svg" aria-hidden="true">
      <rect width="360" height="92" rx="9" fill="#060c1a" stroke="rgba(120,180,255,0.22)"/>
      <!-- Asian Fleet -->
      <g transform="translate(60,36)">
        <polygon points="34,-4 34,-7 10,-12 -28,-14 -32,-4 10,-3" fill="#d8ccb8"/>
        <polygon points="34,4 34,7 10,12 -28,14 -32,4 10,3" fill="#6e6558"/>
        <line x1="30" y1="-5" x2="8" y2="-5" stroke="#f6bd60" stroke-width="2"/>
        <line x1="30" y1="5" x2="8" y2="5" stroke="#f6bd60" stroke-width="2"/>
        <circle cx="-33" cy="0" r="5" fill="#78d8ff" opacity="0.7"/>
      </g>
      <!-- American Fleet -->
      <g transform="translate(180,36)">
        <polygon points="36,0 8,-8 -28,-15 -32,0 -28,15 8,8" fill="#cfe0f4"/>
        <polygon points="36,0 8,8 -28,15 -32,0" fill="#4f6785"/>
        <line x1="30" y1="0" x2="-16" y2="0" stroke="#62c4ff" stroke-width="2"/>
        <circle cx="-34" cy="0" r="5" fill="#7ce2ff" opacity="0.75"/>
      </g>
      <!-- European Fleet -->
      <g transform="translate(300,36)">
        <polygon points="36,0 10,-6 -30,-5 -30,5 10,6" fill="#c2e2de"/>
        <polygon points="8,-4 -12,-17 -28,-17 -14,-5" fill="#48ebb8" opacity="0.85"/>
        <polygon points="8,4 -12,17 -28,17 -14,5" fill="#2c9e7d" opacity="0.85"/>
        <circle cx="-33" cy="0" r="5" fill="#5ef2d6" opacity="0.75"/>
      </g>
      <text x="60" y="76" text-anchor="middle" fill="#f6bd60" font-size="10" font-weight="700">ASIAN · 800</text>
      <text x="180" y="76" text-anchor="middle" fill="#62c4ff" font-size="10" font-weight="700">N. AMERICAN · 650</text>
      <text x="300" y="76" text-anchor="middle" fill="#48ebb8" font-size="10" font-weight="700">EUROPEAN · 550</text>
    </svg>`,
};

function tutSvgDeepSeaFlow(en) {
  return `
    <svg viewBox="0 0 360 88" class="tut-svg" aria-hidden="true">
      <rect width="360" height="88" rx="9" fill="#060c1a" stroke="rgba(56,163,255,0.28)"/>
      <g transform="translate(52,38)">
        <circle r="17" fill="none" stroke="rgba(56,163,255,0.25)" stroke-width="2.5"/>
        <path d="M 0,-17 A 17,17 0 1,1 -14,9" fill="none" stroke="#38a3ff" stroke-width="3"/>
        <polygon points="8,0 -6,-5 -6,5" fill="#74beff"/>
      </g>
      <path d="M 80,38 L 106,38" stroke="#64748b" stroke-width="1.6"/>
      <polygon points="106,34 114,38 106,42" fill="#94a3b8"/>
      <g transform="translate(148,38)">
        <circle r="17" fill="none" stroke="rgba(255,215,64,0.28)" stroke-width="2.5"/>
        <circle r="17" fill="none" stroke="#ffd740" stroke-width="3" stroke-dasharray="78 30"/>
        <polygon points="8,0 -6,-5 -6,5" fill="#fff1a8"/>
      </g>
      <path d="M 176,38 L 202,38" stroke="#64748b" stroke-width="1.6"/>
      <polygon points="202,34 210,38 202,42" fill="#94a3b8"/>
      <g transform="translate(248,38)">
        <line x1="-28" y1="0" x2="10" y2="0" stroke="#ff6b3d" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="-10" y1="0" x2="16" y2="0" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
        <polygon points="22,0 8,-5 8,5" fill="#ffffff"/>
      </g>
      <g transform="translate(320,38)">
        <circle r="15" fill="none" stroke="#c084fc" stroke-width="1.8" stroke-dasharray="4 3"/>
        <line x1="-18" y1="0" x2="8" y2="0" stroke="#c084fc" stroke-width="3"/>
        <polygon points="11,0 1,-4 1,4" fill="#f3e8ff"/>
      </g>
      <text x="52" y="75" text-anchor="middle" fill="#62c4ff" font-size="9">${en ? '1. Blue Prep' : '1. 蓝圈注液'}</text>
      <text x="148" y="75" text-anchor="middle" fill="#ffd740" font-size="9">${en ? '2. Yellow 3s' : '2. 黄圈 3s 点火'}</text>
      <text x="248" y="75" text-anchor="middle" fill="#e8f8ff" font-size="9">${en ? '3. 120G Ahead-4' : '3. 120G 前进四'}</text>
      <text x="320" y="75" text-anchor="middle" fill="#d8b4fe" font-size="9">${en ? '☠ Over-G Dead' : '☠ 过载死舰'}</text>
    </svg>`;
}

function tutSvgBoxGrades(en) {
  return `
    <svg viewBox="0 0 360 96" class="tut-svg" aria-hidden="true">
      <rect width="360" height="96" rx="9" fill="#060c1a" stroke="rgba(255,215,64,0.24)"/>
      <rect x="18" y="18" width="96" height="44" rx="4" fill="rgba(255,215,64,0.09)" stroke="#ffd740" stroke-width="2"/>
      <polyline points="28,28 52,28 76,28 100,28 100,50 76,50 52,50 28,50" fill="none" stroke="#ffd740" stroke-width="1.5" stroke-dasharray="3 2"/>
      <g fill="#fff59d"><circle cx="28" cy="28" r="2.5"/><circle cx="52" cy="28" r="2.5"/><circle cx="76" cy="28" r="2.5"/><circle cx="100" cy="28" r="2.5"/><circle cx="100" cy="50" r="2.5"/><circle cx="76" cy="50" r="2.5"/><circle cx="52" cy="50" r="2.5"/><circle cx="28" cy="50" r="2.5"/></g>
      <text x="66" y="80" text-anchor="middle" fill="#ffd740" font-size="9.5" font-weight="700">${en ? 'S · Fast / Stealth' : 'S 框 · 极速/隐蔽'}</text>
      <rect x="134" y="16" width="92" height="48" rx="4" fill="rgba(64,224,255,0.08)" stroke="#40e0ff" stroke-width="1.8"/>
      <g fill="#80f4ff"><circle cx="152" cy="30" r="2.5"/><circle cx="180" cy="26" r="2.5"/><circle cx="206" cy="34" r="2.5"/><circle cx="164" cy="48" r="2.5"/><circle cx="196" cy="52" r="2.5"/></g>
      <text x="180" y="80" text-anchor="middle" fill="#40e0ff" font-size="9.5" font-weight="700">${en ? 'A · Balanced' : 'A 框 · 均衡标准'}</text>
      <rect x="244" y="12" width="102" height="54" rx="4" fill="rgba(255,77,79,0.09)" stroke="#ff4d4f" stroke-width="1.8" stroke-dasharray="5 3"/>
      <g fill="#ff9e9e"><circle cx="262" cy="26" r="2.5"/><circle cx="328" cy="24" r="2.5"/><circle cx="294" cy="42" r="2.5"/><circle cx="268" cy="54" r="2.5"/><circle cx="330" cy="52" r="2.5"/></g>
      <text x="295" y="80" text-anchor="middle" fill="#ff7875" font-size="9.5" font-weight="700">${en ? 'C · Wide / Bait' : 'C 框 · 宽扫 / 诱敌'}</text>
    </svg>`;
}

function tutSvgMouseUnified(en) {
  return `
    <svg viewBox="0 0 360 116" class="tut-svg" aria-hidden="true">
      <rect width="360" height="116" rx="10" fill="#060c1a" stroke="rgba(92,225,230,0.28)"/>
      <g transform="translate(86,58)">
        <rect x="-28" y="-40" width="56" height="80" rx="26" fill="#0d192e" stroke="#5ce1e6" stroke-width="2"/>
        <path d="M -27,-12 L -27,-14 A 25,25 0 0,1 -1,-39 L -1,-12 Z" fill="rgba(98,196,255,0.45)" stroke="#62c4ff" stroke-width="1.3"/>
        <path d="M 1,-39 A 25,25 0 0,1 27,-14 L 27,-12 L 1,-12 Z" fill="rgba(255,215,64,0.68)" stroke="#ffd740" stroke-width="1.6"/>
        <rect x="-4" y="-30" width="8" height="16" rx="4" fill="#ffffff"/>
      </g>
      <line x1="66" y1="34" x2="26" y2="34" stroke="#62c4ff" stroke-width="1.4"/>
      <text x="22" y="30" text-anchor="start" fill="#80d8ff" font-size="9.5" font-weight="700">LMB</text>
      <text x="150" y="32" fill="#ffd740" font-size="11" font-weight="800">${en ? 'Right-Drag / Click = Core Box Action' : '右键拖拽 / 单击 = 拉框核心操作'}</text>
      <text x="150" y="48" fill="#cfe8ff" font-size="9.3">${en ? 'Droplet: Kill Box (0.3× slow-mo) · Shift+RMB Queue' : '水滴：猎杀框(自动0.3×缓时) · Shift+右键预排'}</text>
      <text x="150" y="62" fill="#cfe8ff" font-size="9.3">${en ? 'Fleet: Deep-Sea Breakout Box (auto Ahead Four)' : '人类：深海突围框(自动连贯前进四)'}</text>
      <text x="150" y="84" fill="#80d8ff" font-size="10.8" font-weight="700">${en ? 'Left-Drag / Wheel = Pan &amp; Zoom Map' : '左键拖拽 / 滚轮 = 移图 &amp; 缩放'}</text>
      <text x="150" y="100" fill="#9fb6cc" font-size="9.3">${en ? 'Mobile: 1-Finger Box · 2-Finger Pinch &amp; Pan' : '手机端：单指拉框 · 双指捏合缩放与拖图'}</text>
    </svg>`;
}

function tutGetData(lang) {
  const en = lang === 'en';
  const deepSeaSvg = tutSvgDeepSeaFlow(en);
  const boxGradesSvg = tutSvgBoxGrades(en);
  const mouseSvg = tutSvgMouseUnified(en);
  return {
    tabs: [
      { id: 'overview', label: en ? '⚔️ Overview' : '⚔️ 游戏介绍' },
      { id: 'glossary', label: en ? '📘 Glossary' : '📘 核心术语' },
      { id: 'skills', label: en ? '⚡ Skills' : '⚡ 技能图鉴' },
      { id: 'controls', label: en ? '🎮 Controls' : '🎮 操作指南' },
    ],
    title: en ? 'DOOMSDAY · TACTICAL FIELD MANUAL' : '末日之战 · 图文战术教程',
    sub: en ? 'Quick illustrated guide to rules, canon terms, skills & unified controls' : '游戏规则、原著术语、阵营技能与统一操作一图速览',
    launchObBtn: en ? '🎯 Start Interactive Onboarding' : '🎯 启动交互式新手引导',
    closeBtn: en ? 'Close' : '关闭',

    overviewHtml: en
      ? `
        <div class="tut-hero-grid">
          <div>${TUT_SVGS.battlefield}</div>
          <div class="tut-callout-box">
            <h4>🌌 The Doomsday Battle (2,000 vs 1)</h4>
            <p>Adapted from Cixin Liu's <i>The Dark Forest</i>. One invincible Trisolaran strong-interaction probe (<b>The Droplet</b>) tears through humanity's 2,000 stellar-class warships inside a <b>3,600 km</b> space perimeter.</p>
            <p><b>Canon Benchmark:</b> In history, only <b>2 warships</b> escaped. Can you seal every escape as The Droplet, or save dozens as Joint Fleet Command?</p>
            <p><b>Natural Finish:</b> No 5-minute cutoff—matches end naturally once all 2,000 ships are destroyed or escape.</p>
          </div>
        </div>
        <div class="tut-two-col">
          <div class="tut-card cyan">
            <h4>💧 Play as The Droplet (Hunter)</h4>
            <ul>
              <li><b>Right-Drag</b> Kill Boxes: The Droplet auto-stitches targets using an optimal Postman route (S-strip skewer / 2-Opt TSP).</li>
              <li><b>Hunt Priority:</b> Prioritize <b>Ahead-Four</b> spears &amp; <b>Deep-Sea</b> prep ships; clear boxes efficiently to earn energy &amp; crit surges.</li>
              <li><b>SSS Ceiling:</b> ≤2 escaped ships &amp; shortest km/kill Postman distance!</li>
            </ul>
          </div>
          <div class="tut-card gold">
            <h4>🛡️ Command Human Joint Fleet (Survivor)</h4>
            <ul>
              <li><b>15s Canon Hubris Lock:</b> Droplet is invisible for the first 15s while Queue 1 burns—then full command unlocks!</li>
              <li><b>Right-Drag Breakout Boxes (max 3; 4 in endgame):</b> Compact <b>S</b> boxes stay stealthy &amp; fast; wide <b>B/C</b> boxes lure Droplet as decoys!</li>
              <li><b>SSS Ceiling:</b> Rescue ≥120 living warships across the 3,600km ring!</li>
            </ul>
          </div>
        </div>
        <div class="tut-section-title">🚀 Three Stellar Fleets (2,000 Warships · Unified Silhouettes)</div>
        ${TUT_SVGS.fleetShips}
      `
      : `
        <div class="tut-hero-grid">
          <div>${TUT_SVGS.battlefield}</div>
          <div class="tut-callout-box">
            <h4>🌌 末日之战全景（2,000 艘战舰 vs 1 枚水滴）</h4>
            <p>改编自刘慈欣《三体II·黑暗森林》。强互作用力探测器「<b>水滴</b>」突入半径 <b>3,600 km</b> 战场，单枪匹马迎战人类三大恒星级舰队 2,000 艘主力舰。</p>
            <p><b>原著历史标杆：</b>史上仅 <b>2 艘战舰</b>成功进入深海并挂前进四逃出生天。扮演水滴争取 <b>≤2 艘逃逸（SSS）</b>，或指挥人类舰队改写命运！</p>
            <p><b>自然终局：</b>无 5 分钟硬截断，场上 2,000 艘战舰全部歼灭或逃逸后自然结算。</p>
          </div>
        </div>
        <div class="tut-two-col">
          <div class="tut-card cyan">
            <h4>💧 扮演三体水滴（邮差猎杀）</h4>
            <ul>
              <li><b>右键拉猎杀框：</b>框内自动以邮差最优折线连穿歼灭（规整列弓字串烧 / 散群 2-Opt TSP）。</li>
              <li><b>牧羊犬式围猎：</b>紧盯 <b>深海蓝/黄圈</b> 与 <b>前进四光矛</b>，高效清 S/A 框赢取能量与暴击超频。</li>
              <li><b>SSS 天花板：</b>逃逸 ≤2 艘并压低水滴均舰航程（邮差效率分）！</li>
            </ul>
          </div>
          <div class="tut-card gold">
            <h4>🛡️ 指挥人类联合舰队（绝境突围）</h4>
            <ul>
              <li><b>前 15 秒原著傲慢僵直：</b>水滴完全隐匿、第一队列静止受创，15 秒后全舰指挥权解锁并向 360° 大外环扩散。</li>
              <li><b>右键拉深海突围框（常规 3 槽 / 绝境 4 槽）：</b>满后自动连贯起飞前进四；小框隐蔽极速，大框高热可亲手声东击西引敌！</li>
              <li><b>SSS 天花板：</b>掩护 ≥120 艘活舰冲破 3,600 km 深空逃逸线！</li>
            </ul>
          </div>
        </div>
        <div class="tut-section-title">🚀 人类三大舰队编制与专属舰型（主视角 / 小窗 / 小地图三端统一）</div>
        ${TUT_SVGS.fleetShips}
      `,

    glossaryHtml: en
      ? `
        <div class="tut-section-title">🔄 Breakout Lifecycle &amp; Visual Signals</div>
        ${deepSeaSvg}
        <div class="tut-glossary-grid">
          <div class="tut-term"><b style="color:#62c4ff;">🔵 Deep-Sea Prep (Blue Ring)</b><span>Injecting protective fluid (~14.8s base) so crew survive 120G acceleration. Stalls with a dashed gold ring when hit by Droplet's Flare.</span></div>
          <div class="tut-term"><b style="color:#ffd740;">🟡 Ignition Countdown (Yellow 3s)</b><span>Fluid full! Final 3.0s countdown (1.75s in Fleet Last-Stand) before automatically firing Ahead Four—highest-priority intercept target!</span></div>
          <div class="tut-term"><b style="color:#ffffff;">🚀 Ahead Four 120G (Red → White Spear)</b><span>2s crimson acceleration → blazing cyan-white spear (495 u/s). Only Ahead-Four ships can pierce the dashed 3,600 km escape ring.</span></div>
          <div class="tut-term"><b style="color:#d8b4fe;">☠ Over-G Dead Ship (Violet Plume)</b><span>1–6 panicked ships per match fire Ahead Four before finishing Deep-Sea—crew perish instantly. Does NOT count as living escape; Droplet may ignore or cut for +20⚡.</span></div>
          <div class="tut-term"><b style="color:#ffd740;">⚡ Shared Energy / Command Power (0–100⚡)</b><span>Powers all 3 faction skills. Droplet earns bonus energy from S/A boxes &amp; Spear Cuts; Fleet regenerates steadily and gains +6⚡ per Breakout Box launch &amp; +2⚡ per escaped ship.</span></div>
          <div class="tut-term"><b style="color:#ffab40;">🔥 Last-Stand Overdrive (&lt;18% Fleet)</b><span>Fleet endgame climax: unlocks 4th Breakout Slot, removes Tiny penalty (1–8 lone ships get S 1.34×!), boosts regen to 3.8⚡/s, cooldowns 1.38×, and 46% clutch escape crits!</span></div>
        </div>
        <div class="tut-section-title">📐 Box Grading: Postman Efficiency vs Thermal Aggro</div>
        ${boxGradesSvg}
      `
      : `
        <div class="tut-section-title">🔄 逃逸生命周期与战舰视觉信号</div>
        ${deepSeaSvg}
        <div class="tut-glossary-grid">
          <div class="tut-term"><b style="color:#62c4ff;">🔵 深海注液（蓝圈进度）</b><span>向船舱注入深海加速液（基础 ~14.8s），保护官兵承受 120G 过载。遭水滴「强光扫深海」时会转为金色虚线环停滞。</span></div>
          <div class="tut-term"><b style="color:#ffd740;">🟡 点火倒计时（黄圈 3 秒）</b><span>注液完毕进入 3.0s（绝境期 1.75s）起飞前摇，倒计时归零自动挂起前进四——水滴最该优先斩首、人类最该重点保护！</span></div>
          <div class="tut-term"><b style="color:#ffffff;">🚀 前进四 120G（红焰 2s → 炽白光矛）</b><span>唯一能冲破 3,600 km 虚线逃逸线的推进档位（最高 495 u/s）。穿过浓密金属残骸云会被迫减速至 62%。</span></div>
          <div class="tut-term"><b style="color:#d8b4fe;">☠ 过载死舰（暗紫幽灵尾焰）</b><span>每局随机 1~6 艘战舰恐慌未毕深海强推前进四，官兵瞬间压成肉泥。逃出不计入活人逃逸；水滴可放过或顺手斩矛赚 +20⚡。</span></div>
          <div class="tut-term"><b style="color:#ffd740;">⚡ 推进能量 / 指挥算力（0–100⚡）</b><span>三技能共享资源槽。水滴清 S/A 框、狙杀深海与斩矛可大量回能；人类稳定回充，且手动突围框起飞返还 +6⚡、活舰逃逸每艘 +2⚡。</span></div>
          <div class="tut-term"><b style="color:#ffab40;">🔥 末日绝境超频（残舰 &lt;18%）</b><span>人类局终盘高潮：开放第 4 突围槽、取消小框惩罚（1–8 艘孤舟直享 S 1.34× 极速）、算力回充飙至 3.8⚡/s、冷却加速 1.38×、贴脸逃生暴击率飙升至 46%！</span></div>
        </div>
        <div class="tut-section-title">📐 框选评级：水滴邮差提速 vs 人类热信号声东击西</div>
        ${boxGradesSvg}
      `,

    skillsHtml: en
      ? `
        <div class="tut-section-title" style="color:#5ce1e6;">💧 The Droplet · 3 Core Skills + 3 Crit Surges</div>
        <div class="tut-skill-grid">
          <div class="tut-skill-card cyan">
            <div class="tut-sk-head"><span class="tut-key">Q</span><b>Apex Snap (锐角穿刺)</b><span class="tut-cost">30⚡</span></div>
            <p>Instant <b>2,300 u/s</b> straight-line spear dash straight to your Kill Box or the most urgent Ahead-Four / Deep-Sea ship. Spear-cutting refunds <b>+20⚡</b> (net 10⚡)!</p>
          </div>
          <div class="tut-skill-card cyan">
            <div class="tut-sk-head"><span class="tut-key">E</span><b>Deep-Sea Flare (强光扫深海)</b><span class="tut-cost">25⚡ · CD 15.5s</span></div>
            <p>Reveals ALL Deep-Sea ships map-wide with countdowns, rolls back prep <b>-20%</b>, stalls them for <b>2.6s</b>, and cleanses EM slow.</p>
          </div>
          <div class="tut-skill-card cyan">
            <div class="tut-sk-head"><span class="tut-key">Space</span><b>Silver Dragon (银光巨龙)</b><span class="tut-cost">65⚡ · CD 8.5s</span></div>
            <p><b>4.6s</b> unstoppable overdrive: immune to EM slow, +18% speed, chain-detonates nearby ships &amp; ignites molten clouds into firestorms!</p>
          </div>
        </div>
        <div class="tut-mini-note">⚡ <b>Droplet Manual Crits:</b> S/A/B Clear Overdrive (+50% · 3s) · Clutch Ahead-Four Pursuit (+100% · 2.2s) · 35-Chain Fusion Blast (+8⚡).</div>

        <div class="tut-section-title" style="color:#ffd740;margin-top:14px;">🛡️ Human Joint Fleet · 3 Zero-Overlap Skills + 3 Escape Crits</div>
        <div class="tut-skill-grid">
          <div class="tut-skill-card gold">
            <div class="tut-sk-head"><span class="tut-key">Q</span><b>EM Brake (电磁急停)</b><span class="tut-cost">30⚡ · CD 8s</span></div>
            <p><b>Target: Droplet.</b> 16 nearest ships fire converging beams braking Droplet to <b>32% (2.6s)</b>. Crit (26%): <b>20% (3.4s) &amp; shatters Apex Snap!</b></p>
          </div>
          <div class="tut-skill-card gold">
            <div class="tut-sk-head"><span class="tut-key">E</span><b>Overpressure (超压注液)</b><span class="tut-cost">35⚡ · CD 10s</span></div>
            <p><b>Target: Your Boxes.</b> Instantly cleanses ALL enemy Flare stalls &amp; surges every active Breakout Box by <b>+28%</b> (Crit: <b>+44%</b> instant launch!).</p>
          </div>
          <div class="tut-skill-card gold">
            <div class="tut-sk-head"><span class="tut-key">Space</span><b>Kamikaze Cloud (舍身铸云)</b><span class="tut-cost">50⚡ · CD 14s</span></div>
            <p><b>Target: Vision.</b> 8 mid-range ships lock on &amp; ram Droplet at 120G Ahead Four, <b>shattering its Kill Box</b> &amp; trapping it in a <b>600km blind-wander storm for 4.5s</b> (Crit: 5.5s + 20⚡)!</p>
          </div>
        </div>
        <div class="tut-mini-note">🔥 <b>Fleet Escape Crits:</b> EM Paralyze Crit · Overpressure +44% Surge · Clutch Ahead-Four Turbo (+85% speed when chased!) · Martyr Nebula Crit.</div>
      `
      : `
        <div class="tut-section-title" style="color:#5ce1e6;">💧 三体水滴 · 三大核心技能与暴击超频</div>
        <div class="tut-skill-grid">
          <div class="tut-skill-card cyan">
            <div class="tut-sk-head"><span class="tut-key">Q</span><b>锐角穿刺</b><span class="tut-cost">30⚡</span></div>
            <p>以 <b>2,300 u/s</b> 银白光矛直线贯通切入目标框或动态追锁最危急的前进四/深海舰。精准斩矛返还 <b>+20⚡</b>（净耗仅 10⚡）！</p>
          </div>
          <div class="tut-skill-card cyan">
            <div class="tut-sk-head"><span class="tut-key">E</span><b>强光扫深海</b><span class="tut-cost">25⚡ · CD 15.5s</span></div>
            <p>全图标亮所有深海舰并显示精确剩余秒数，同时令其注液回退 <b>-20%</b> 并强光压制 <b>2.6s</b>，顺带净化自身电磁减速。</p>
          </div>
          <div class="tut-skill-card cyan">
            <div class="tut-sk-head"><span class="tut-key">Space</span><b>银光巨龙</b><span class="tut-cost">65⚡ · CD 8.5s</span></div>
            <p>持续 <b>4.6s</b> 霸体爆发：免疫电磁减速、高温链爆周边战舰，穿过金属残骸云时整片引燃星云火海！</p>
          </div>
        </div>
        <div class="tut-mini-note">⚡ <b>水滴手操三类暴击：</b>清框共振超频 (+50%·3s) · 极限追猎前进四 (+100%·2.2s) · 每 35 连穿聚变爆破 (+8⚡)。</div>

        <div class="tut-section-title" style="color:#ffd740;margin-top:14px;">🛡️ 人类联合舰队 · 三大零重叠技能与逃亡暴击</div>
        <div class="tut-skill-grid">
          <div class="tut-skill-card gold">
            <div class="tut-sk-head"><span class="tut-key">Q</span><b>电磁急停</b><span class="tut-cost">30⚡ · CD 8s</span></div>
            <p><b>专控水滴：</b>周边 16 艘战舰齐射光束急停水滴至 <b>32%（2.6s）</b>。暴击（26%）：压至 <b>20%（3.4s）并当场折断锐角穿刺！</b></p>
          </div>
          <div class="tut-skill-card gold">
            <div class="tut-sk-head"><span class="tut-key">E</span><b>超压注液</b><span class="tut-cost">35⚡ · CD 10s</span></div>
            <p><b>专保己方框：</b>瞬间净化全图所有突围框的强光压制，并令注液进度暴涨 <b>+28%</b>（暴击 <b>+44%</b> 直接变黄抢飞！）。</p>
          </div>
          <div class="tut-skill-card gold">
            <div class="tut-sk-head"><span class="tut-key">Space</span><b>舍身铸云</b><span class="tut-cost">50⚡ · CD 14s</span></div>
            <p><b>强断锁致盲：</b>全图随时可放！中距 8 舰挂 120G 前进四齐撞水滴自爆，<b>强行清空水滴猎杀框</b>并将其困在 <b>600km 金属云内随机锐角盲扫迷航 4.5s</b>（暴击 5.5s + 20⚡）！</p>
          </div>
        </div>
        <div class="tut-mini-note">🔥 <b>人类三类逃亡暴击：</b>电磁瘫痪暴击 · 超压注液 +44% · 贴脸追杀极限逃生 (+85% 引擎狂飙，绝境期 46% 概率！) · 烈士星云暴击。</div>
      `,

    controlsHtml: en
      ? `
        ${mouseSvg}
        <div class="tut-two-col" style="margin-top:10px;">
          <div class="tut-card cyan">
            <h4>🖱️ Unified Mouse &amp; Keyboard (PC)</h4>
            <ul>
              <li><b>Right-Drag:</b> Draw Kill Box (Droplet) or Deep-Sea Breakout Box (Fleet) — auto <b>0.28× Tactical Slow-Mo</b> while aiming!</li>
              <li><b>Right-Click:</b> Instant surgical intercept / compact S-grade Breakout Box.</li>
              <li><b>Shift + Right-Drag (Droplet):</b> Queue your Next Kill Box for seamless handoff.</li>
              <li><b>Left-Drag / Middle-Drag / Arrow Keys:</b> Pan battlefield freely; <b>Scroll Wheel</b> zooms in/out.</li>
              <li><b>Hotkeys:</b> <code>Q</code> / <code>E</code> / <code>Space</code> (Skills) · <code>V</code> (Optical Scope zoom) · <code>M</code> (Minimap) · <code>R</code> (Restart) · <code>Esc</code> (Pause).</li>
            </ul>
          </div>
          <div class="tut-card gold">
            <h4>🗺️ RTS Minimap &amp; Mobile Touch</h4>
            <ul>
              <li><b>Minimap Left-Click/Drag:</b> Instantly jump &amp; pan the main camera.</li>
              <li><b>Minimap Right-Click:</b> Direct strike (Droplet) or remote Breakout Box (Fleet) without moving the camera!</li>
              <li><b>Mobile 1-Finger Drag/Tap:</b> Draw Kill Box / Breakout Box with auto tactical slow-mo.</li>
              <li><b>Mobile 2-Finger Pinch &amp; Drag:</b> Smooth zoom &amp; pan; Portrait auto-rotates 90° for full-screen clarity.</li>
            </ul>
          </div>
        </div>
      `
      : `
        ${mouseSvg}
        <div class="tut-two-col" style="margin-top:10px;">
          <div class="tut-card cyan">
            <h4>🖱️ 双阵营 100% 统一键鼠操控（PC）</h4>
            <ul>
              <li><b>右键拖拽：</b>拉出猎杀框（水滴）或深海突围框（人类）——拖拽期间自动平滑进入 <b>0.28× 战术子弹时间</b>，从容瞄准！</li>
              <li><b>右键单击：</b>快速精准斩首（水滴）或一键放紧凑 S 级突围框（人类）。</li>
              <li><b>Shift + 右键（水滴）：</b>预排下一顺位猎杀框，当前框清完无缝衔接。</li>
              <li><b>左键拖拽 / 中键 / 方向键：</b>自由拖动视野；<b>鼠标滚轮：</b>缩放全场/特写。</li>
              <li><b>常用快捷键：</b><code>Q</code> / <code>E</code> / <code>Space</code>（三技能）· <code>V</code>（切换光学小窗超微距）· <code>M</code>（收起/展开小地图）· <code>R</code>（重开）· <code>Esc</code>（暂停）。</li>
            </ul>
          </div>
          <div class="tut-card gold">
            <h4>🗺️ 魔兽风小地图 &amp; 手机触控</h4>
            <ul>
              <li><b>小地图左键点击/拖动：</b>瞬间定位并拖动主镜头视角。</li>
              <li><b>小地图右键点击：</b>无需移镜，直接跨图下达精准斩首（水滴）或远端突围框（人类）！</li>
              <li><b>手机单指拖拽/轻点：</b>直接拉框（自动缓时）或快捷点框。</li>
              <li><b>手机双指捏合与拖动：</b>自由缩放和拖图；竖屏自动旋转 90° 横阵适配。</li>
            </ul>
          </div>
        </div>
      `,

    liveOnboardingBeats: [
      {
        idx: 0,
        badge: en ? 'LIVE TRAINING 1 / 5 · THE BATTLEFIELD' : '实战教学 1 / 5 · 认识末日战场',
        title: en ? 'Welcome! You Are The Invincible Trisolaran Droplet' : '欢迎入场！你正驾驶强互作用力「水滴」',
        body: en
          ? 'Look at the live battlefield behind this card: <b>2,000 human stellar warships</b> (Asian Gold 800 · N. American Blue 650 · European Teal 550) sit inside a <b>3,600 km escape ring</b>.<br/>Your mission: slice through the fleet and stop ships from escaping at <b>120G Ahead Four</b> (Canon ceiling: ≤2 escapes = <b>SSS</b>)!'
          : '看身后实时呈现的战场：<b>2,000 艘人类恒星级战舰</b>（亚洲琥珀金 800 / 北美冰蓝 650 / 欧洲翡翠青 550）正列阵于半径 <b>3,600 km 逃逸圈</b>内。<br/>你的目标：如牧羊犬般围猎穿刺，阻止战舰挂 <b>120G 前进四</b>逃出圈外（原著天花板：逃逸 ≤2 艘拿 <b>SSS</b>）！',
        cta: en ? 'Next: Draw Your First Kill Box →' : '下一步：学习右键拉框穿刺 →',
        spotlight: 'hud',
      },
      {
        idx: 1,
        badge: en ? 'LIVE TRAINING 2 / 5 · CORE ACTION' : '实战教学 2 / 5 · 核心操作（双阵营统一）',
        title: en ? 'Right-Drag to Draw a Kill Box (Auto 0.28× Slow-Mo!)' : '按住【鼠标右键】拉框猎杀（自动 0.28× 战术缓时）',
        body: en
          ? 'Both Droplet and Human Fleet share the <b>exact same mouse controls</b>:<br/>• Hold <b>Right Mouse Button</b> (or <b>1 Finger</b> on touch) &amp; drag a rectangle over ships — time automatically slows to <b>0.28×</b> so you can aim calmly!<br/>• Narrow/compact boxes earn <b>Grade S (Max Speed +14⚡)</b>. Let\'s try drawing a real Kill Box right now!'
          : '水滴与人类阵营已<b>100% 统一操控</b>：<br/>• 按住<b>鼠标右键</b>（手机单指）在战舰上拖出矩形框，拖拽瞬间自动进入 <b>0.28× 战术子弹时间</b>从容瞄准！<br/>• 松手后水滴自动按邮差最优折线穿刺（窄条/紧凑高密评 <b>S 级极速 +14⚡</b>）。<b>现在就亲自拉一个框试试！</b>',
        cta: en ? '🎯 Try It Live: Right-Drag a Box!' : '🎯 立即实战：右键拉一个猎杀框！',
        taskMsg: en
          ? '🎯 Mission 1/3: Hold RIGHT Mouse Button (or 1 Finger) and drag a Kill Box over the warships!'
          : '🎯 实战演练 1/3：按住【鼠标右键】（手机单指）在舰队上拖出一个猎杀框！',
        doneMsg: en
          ? '✓ Awesome! Watch The Droplet slice through your Kill Box!'
          : '✓ 干得漂亮！欣赏水滴沿邮差折线连穿殉爆！',
        practiceKind: 'box',
        spotlight: 'canvas',
      },
      {
        idx: 2,
        badge: en ? 'LIVE TRAINING 3 / 5 · CAMERA & INTEL' : '实战教学 3 / 5 · 视野缩放与双情报窗',
        title: en ? 'Left-Drag to Pan · Scroll to Zoom · Scope & Minimap' : '左键移图 · 滚轮缩放 · 光学小窗与小地图',
        body: en
          ? '• Hold <b>Left Mouse Button</b> (or Arrow Keys) to pan; <b>Scroll Wheel</b> to zoom from full-disc overview down to macro close-up.<br/>• <b>Left Optical Scope (<code>V</code>):</b> Live synchronized camera on The Droplet.<br/>• <b>Bottom-Right Minimap (<code>M</code>):</b> Left-click to jump camera; Right-click to strike anywhere!'
          : '• 按住<b>鼠标左键</b>（或方向键）自由拖动视野；<b>滚轮</b>可缩放到最小看 3,600 km 全局，或放大看镜面特写。<br/>• <b>左侧光学小窗（<code>V</code>）</b>实时微距追踪水滴；<b>右下角小地图（<code>M</code>）</b>支持左键跳镜、右键跨图直击！',
        cta: en ? '🎯 Try It Live: Pan or Zoom Camera!' : '🎯 立即实战：左键拖图或滚轮缩放！',
        taskMsg: en
          ? '🎯 Mission 2/3: Hold LEFT Mouse Button to pan the map, or scroll your mouse wheel to zoom!'
          : '🎯 实战演练 2/3：按住【鼠标左键】拖动地图，或滚动鼠标滚轮缩放视野！',
        doneMsg: en
          ? '✓ Great! Camera & tactical overview mastered!'
          : '✓ 完美！已掌握自由视野与全局缩放！',
        practiceKind: 'camera',
        spotlight: 'minimap',
      },
      {
        idx: 3,
        badge: en ? 'LIVE TRAINING 4 / 5 · SHARED ENERGY SKILLS' : '实战教学 4 / 5 · 共享能量三大技能',
        title: en ? 'Cast Q / E / Space from Your Bottom Energy Bar' : '底部共享能量槽 · Q / E / Space 三大绝招',
        body: en
          ? 'Look at the glowing <b>Energy Bar &amp; 3 Skill Buttons</b> at the bottom:<br/>• <code>Q</code> <b>Apex Snap (30⚡):</b> 2,300 u/s straight-line spear cut across the map.<br/>• <code>E</code> <b>Deep-Sea Flare (25⚡):</b> Reveals &amp; stalls ALL Deep-Sea ships (-20% · 2.6s).<br/>• <code>Space</code> <b>Silver Dragon (65⚡):</b> 4.6s unstoppable chain-detonation overdrive.<br/>Try pressing <b>Q</b> or <b>E</b> (or clicking a skill button) live!'
          : '看下方亮起的<b>共享推进能量槽与 3 个技能键</b>：<br/>• <code>Q</code> <b>锐角穿刺 (30⚡)</b>：2,300 u/s 跨图直线光矛斩首，截杀前进四返还 +20⚡；<br/>• <code>E</code> <b>强光扫深海 (25⚡)</b>：全图暴露并压制深海注液 -20% · 2.6s；<br/>• <code>Space</code> <b>银光巨龙 (65⚡)</b>：4.6s 霸体过热链爆 + 引燃残骸云火海。<br/><b>现在按一下 Q 或 E（或点底部按钮）体验吧！</b>',
        cta: en ? '🎯 Try It Live: Press Q or E!' : '🎯 立即实战：按 Q 或 E 释放技能！',
        taskMsg: en
          ? '🎯 Mission 3/3: Press Q / E / Space (or click any bottom skill button) to fire a skill!'
          : '🎯 实战演练 3/3：按下 Q / E / Space（或点击下方技能键）释放一次技能！',
        doneMsg: en
          ? '✓ Boom! Skill combo unlocked!'
          : '✓ 漂亮！已掌握技能释放节奏！',
        practiceKind: 'skill',
        spotlight: 'dock',
      },
      {
        idx: 4,
        badge: en ? 'LIVE TRAINING 5 / 5 · READY FOR DOOMSDAY' : '实战教学 5 / 5 · 读懂逃亡信号 · 正式开战',
        title: en ? 'Spot Deep-Sea Escapes & Try Both Factions!' : '盯紧深海逃亡信号 · 双阵营随时畅玩！',
        body: en
          ? 'Watch for ships entering <b>🔵 Blue Prep → 🟡 Yellow 3s Ignition → 🚀 120G Ahead Four</b>—cut them down first! (<b>☠ Violet</b> ships are Over-G dead ghost hulls and do not count as living escapes.)<br/>Want the other side? Try <b>Human Joint Fleet</b> with the exact same controls (<code>Q</code> EM Brake / <code>E</code> Overpressure / <code>Space</code> 8-Ship Kamikaze Cloud)! You can reopen the full <b>📖 Tutorial</b> anytime via <code>?</code>.'
          : '实战中盯紧进入 <b>🔵 蓝圈注液 → 🟡 黄圈 3s 点火 → 🚀 120G 前进四</b>的战舰优先拦截！（<b>☠ 暗紫尾焰</b>为过载死舰，全员已阵亡，不计活人逃逸。）<br/>打完也可换边体验<b>人类联合舰队</b>（相同键鼠操控 + <code>Q</code> 电磁急停 / <code>E</code> 超压注液 / <code>Space</code> 8 舰舍身铸云致盲 + 残舰 &lt;18% 绝境超频），随时点顶部 <code>?</code> 可查阅完整图文教程！',
        svg: deepSeaSvg,
        isFinal: true,
        spotlight: null,
      },
    ],
  };
}

export function renderLiveOnboardingBeat(beatIdx, lang, fromFirstVisit = false) {
  const d = tutGetData(lang);
  const en = lang === 'en';
  const beats = d.liveOnboardingBeats;
  const idx = Math.max(0, Math.min(beats.length - 1, beatIdx));
  const bt = beats[idx];

  const badgeEl = document.getElementById('ob-badge');
  const titleEl = document.getElementById('ob-title');
  const bodyEl = document.getElementById('ob-body');
  const visualEl = document.getElementById('ob-visual');
  const dotsEl = document.getElementById('ob-dots');
  const ctaBtn = document.getElementById('btn-ob-cta');
  const skipBtn = document.getElementById('btn-ob-skip');
  const titleBtn = document.getElementById('btn-ob-home');
  const finalBtns = document.getElementById('ob-final-actions');

  if (badgeEl) badgeEl.textContent = bt.badge;
  if (titleEl) titleEl.textContent = bt.title;
  if (bodyEl) bodyEl.innerHTML = bt.body;
  if (skipBtn) skipBtn.textContent = en ? 'Skip & Play Free (Esc)' : '跳过教学 · 自由开打 (Esc)';
  if (titleBtn) {
    titleBtn.textContent = en ? 'Title Screen' : '返回主界面';
    titleBtn.classList.toggle('hidden', !fromFirstVisit && idx > 0 && !bt.isFinal);
  }
  if (visualEl) {
    visualEl.innerHTML = bt.svg || '';
    visualEl.classList.toggle('hidden', !bt.svg);
  }
  if (ctaBtn) {
    ctaBtn.textContent = bt.cta || '';
    ctaBtn.classList.toggle('hidden', Boolean(bt.isFinal));
  }
  if (finalBtns) {
    finalBtns.classList.toggle('hidden', !bt.isFinal);
    const bCont = document.getElementById('btn-ob-continue-match');
    const bFleet = document.getElementById('btn-ob-play-fleet');
    const bTut = document.getElementById('btn-ob-open-tut');
    if (bCont) bCont.textContent = en ? '🔥 Keep Playing This Match!' : '🔥 继续打完这局水滴！';
    if (bFleet) bFleet.textContent = en ? '🛡️ Try Human Fleet' : '🛡️ 换人类舰队试试';
    if (bTut) bTut.textContent = en ? '📖 Full Tutorial' : '📖 看完整教程';
  }
  if (dotsEl) {
    dotsEl.innerHTML = '';
    for (let i = 0; i < beats.length; i++) {
      const dot = document.createElement('span');
      dot.className = `ob-dot${i === idx ? ' active' : i < idx ? ' done' : ''}`;
      dotsEl.appendChild(dot);
    }
  }
  return bt;
}

export function getLiveOnboardingBeatMeta(beatIdx, lang) {
  const d = tutGetData(lang);
  return d.liveOnboardingBeats[Math.max(0, Math.min(d.liveOnboardingBeats.length - 1, beatIdx))];
}

export function renderTutorialModalContent(tabId, lang) {
  const d = tutGetData(lang);
  const titleEl = document.getElementById('tut-title');
  const subEl = document.getElementById('tut-sub');
  const tabsEl = document.getElementById('tut-tabs');
  const bodyEl = document.getElementById('tut-body');
  const launchObEl = document.getElementById('btn-tut-launch-ob');
  const closeEl = document.getElementById('btn-tut-close-foot');

  if (titleEl) titleEl.textContent = d.title;
  if (subEl) subEl.textContent = d.sub;
  if (launchObEl) launchObEl.textContent = d.launchObBtn;
  if (closeEl) closeEl.textContent = d.closeBtn;

  if (tabsEl) {
    tabsEl.innerHTML = '';
    d.tabs.forEach((tb) => {
      const btn = document.createElement('button');
      btn.className = `pill-btn tut-tab-btn${tb.id === tabId ? ' active' : ''}`;
      btn.textContent = tb.label;
      btn.dataset.tab = tb.id;
      tabsEl.appendChild(btn);
    });
  }
  if (bodyEl) {
    const map = {
      overview: d.overviewHtml,
      glossary: d.glossaryHtml,
      skills: d.skillsHtml,
      controls: d.controlsHtml,
    };
    bodyEl.innerHTML = map[tabId] || d.overviewHtml;
    bodyEl.scrollTop = 0;
  }
}
