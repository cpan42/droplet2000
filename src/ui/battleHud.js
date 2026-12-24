import { fleetLockSeconds } from '../render/fleetOpening.js';
import { BRAKE_COOLDOWN, BRAKE_COST, OVERPRESS_COOLDOWN, CLOUD_COOLDOWN, getActiveBreakoutBoxes } from '../core/world.js';
import { createBreakoutSlots } from './breakoutSlots.js';
import { $, escapeHtml } from './dom.js';

// Read the active world on every render. Replays and training replace it in place.
export function createBattleHud({ app, t, camera, audio, settings, updateArrivalClock, trySkill }) {
  const updateSlots = createBreakoutSlots($('breakout-slots'), t, settings);

  function buildActionDock() {
    $('hud').dataset.side = app.playerSide;
    const dock = $('action-dock');
    dock.innerHTML = '';
    if (!app.world) return;
    $('energy-bar-wrap').classList.remove('hidden');

    const addBtn = (id, text, sub, code) => {
      const b = document.createElement('button');
      b.id = id;
      b.className = 'act-btn';
      const keyMatch = /\s*\(([^)]+)\)\s*$/.exec(text);
      const key = keyMatch ? keyMatch[1] : '';
      const name = keyMatch ? text.slice(0, keyMatch.index) : text;
      const isSpace = key === 'Space';
      const keyLabel = isSpace ? (t.lang === 'en' ? 'SPACE' : '空格') : key;
      b.innerHTML = `<span class="${isSpace ? 'k k-space' : 'k'}">${escapeHtml(keyLabel)}</span><span class="n">${escapeHtml(name)}</span><span class="sub">${sub}</span>`;
      b.title = text;
      b.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        audio.unlock();
        trySkill(code, 'pointer');
      });
      dock.appendChild(b);
    };

    let tickCosts;
    if (app.playerSide === 'droplet') {
      const cfg = app.world.cfg;
      addBtn('act-snap', t.t('btnSnap'), `${cfg.skillCostSnap} ϟ`, 'S');
      addBtn('act-dragon', t.t('btnDragon'), `${cfg.skillCostDragon} ϟ`, 'D');
      addBtn('act-flare', t.t('btnFlare'), `${cfg.skillCostFlare} ϟ`, 'F');
      tickCosts = [cfg.skillCostFlare, cfg.skillCostSnap, cfg.skillCostDragon];
    } else {
      addBtn('act-fleet-pin', t.t('btnFleetFocusPin'), BRAKE_COST + ' ϟ', 'H');
      addBtn('act-fleet-overpress', t.t('btnFleetOverpress'), '35 ϟ', 'R');
      addBtn('act-fleet-cage', t.t('btnFleetCloudCage'), '50 ϟ', 'Z');
      tickCosts = [BRAKE_COST, 35, 50];
    }
    document.querySelectorAll('#energy-bar-wrap .energy-tick').forEach((tick, i) => {
      const cost = tickCosts[i] ?? 0;
      tick.style.left = `${cost}%`;
      tick.dataset.cost = String(cost);
    });
  }

  function setSkillBtnState(el, state, subText, meterPct = 0, barPct = 0) {
    if (!el) return;
    const isReady = state === 'ready';
    const prevReady = el._prevSkillReady;
    el.classList.toggle('active', state === 'active');
    el.classList.toggle('ready', isReady);
    el.classList.toggle('cooling', state === 'cooling');
    el.classList.toggle('no-energy', state === 'no-energy');
    el.classList.toggle('blocked', state === 'blocked');
    el.classList.toggle('insufficient', state !== 'ready' && state !== 'active');
    el.style.setProperty('--meter', `${Math.max(0, Math.min(100, meterPct)).toFixed(1)}%`);
    el.style.setProperty('--bar', `${Math.max(0, Math.min(100, barPct)).toFixed(1)}%`);
    const subEl = el.querySelector('.sub');
    if (subEl && subEl.textContent !== subText) subEl.textContent = subText;
    if (prevReady === false && isReady && !settings.reduceFlash) {
      el.classList.remove('ready-flash');
      void el.offsetWidth;
      el.classList.add('ready-flash');
    } else if (!isReady) {
      el.classList.remove('ready-flash');
    }
    el._prevSkillReady = isReady;
  }

  function updateEnergyTicks(currentEnergy) {
    document.querySelectorAll('#energy-bar-wrap .energy-tick').forEach((tick) => {
      tick.classList.toggle('reached', currentEnergy >= Number(tick.dataset.cost || 0));
    });
  }

  function updateHudDom() {
    const w = app.world;
    if (!w || (app.screen !== 'playing' && !app.obOpen)) return;
    const { stats, droplet, fleetState, cfg, playerSide } = w;

    if (app.obMode === 'arrival') updateArrivalClock();
    const elapsedSec = Math.floor(w.tick / 60);
    $('h-time-lbl').textContent = t.t('timeLeft');
    $('h-time-val').textContent = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`;

    $('h-kills-lbl').textContent = t.t(playerSide === 'fleet' ? 'lostShips' : 'destroyed');
    $('h-kills-val').innerHTML = `${stats.destroyed}<small>/ ${stats.totalShips}</small>`;
    $('h-esc-lbl').textContent = t.t(playerSide === 'fleet' ? 'arenaRescues' : 'escaped');
    $('h-esc-val').textContent = String(stats.escaped);

    if (playerSide === 'droplet') {
      const eNow = Math.floor(droplet.energy);
      $('h-res-lbl').textContent = t.t('energy');
      $('h-res-val').innerHTML = `${eNow}<small>ϟ</small>`;
      $('h-spd-lbl').textContent = t.t('speed');
      const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);
      const kmSpd = isSnapping ? 165 : droplet.tier === 2 ? 120 : droplet.tier === 1 ? 65 : 32;
      const mult = isSnapping ? 1.0 : (droplet.activeBox ? droplet.activeBox.speedMult : 1.0) * (droplet.dragonTimer > 0 ? cfg.dragonSpeedMult : 1.0);
      $('h-spd-val').innerHTML = `${Math.round(kmSpd * mult * (droplet.dragonTimer > 0 || isSnapping ? 1.0 : droplet.slowFactor))}<small>km/s</small>`;

      $('energy-bar-lbl').textContent = t.t('energy');
      $('energy-bar-val').textContent = `${eNow} / ${cfg.energyMax} ϟ`;
      $('energy-bar-fill').style.width = `${Math.min(100, (droplet.energy / cfg.energyMax) * 100).toFixed(1)}%`;
      updateEnergyTicks(droplet.energy);

      const bSnap = $('act-snap');
      if (bSnap) {
        if (fleetState.cloudCage) {
          setSkillBtnState(bSnap, 'cooling', fleetState.cloudCage.timer.toFixed(1) + 's', 0, 0);
        } else if (isSnapping) {
          setSkillBtnState(bSnap, 'active', t.lang === 'en' ? 'PIERCING' : '贯穿中', 0, 100);
        } else if (droplet.energy < cfg.skillCostSnap) {
          setSkillBtnState(bSnap, 'no-energy', `${cfg.skillCostSnap} ϟ`, 0, (droplet.energy / cfg.skillCostSnap) * 100);
        } else {
          setSkillBtnState(bSnap, 'ready', `${cfg.skillCostSnap} ϟ`, 0, 100);
        }
      }
      const bDragon = $('act-dragon');
      if (bDragon) {
        if (droplet.dragonTimer > 0) {
          setSkillBtnState(bDragon, 'active', `${droplet.dragonTimer.toFixed(1)}s`, 0, (droplet.dragonTimer / cfg.dragonDuration) * 100);
        } else if (droplet.dragonCd > 0) {
          const pct = (1 - droplet.dragonCd / cfg.dragonCd) * 100;
          setSkillBtnState(bDragon, 'cooling', `CD ${Math.ceil(droplet.dragonCd)}s`, pct, pct);
        } else if (droplet.energy < cfg.skillCostDragon) {
          setSkillBtnState(bDragon, 'no-energy', `${cfg.skillCostDragon} ϟ`, 0, (droplet.energy / cfg.skillCostDragon) * 100);
        } else {
          setSkillBtnState(bDragon, 'ready', `${cfg.skillCostDragon} ϟ`, 0, 100);
        }
      }
      const bFlare = $('act-flare');
      if (bFlare) {
        if (droplet.flareTimer > 0) {
          setSkillBtnState(bFlare, 'active', `${droplet.flareTimer.toFixed(1)}s`, 0, (droplet.flareTimer / cfg.flareDuration) * 100);
        } else if (droplet.flareCd > 0) {
          const pct = (1 - droplet.flareCd / cfg.flareCd) * 100;
          setSkillBtnState(bFlare, 'cooling', `CD ${Math.ceil(droplet.flareCd)}s`, pct, pct);
        } else if (droplet.energy < cfg.skillCostFlare) {
          setSkillBtnState(bFlare, 'no-energy', `${cfg.skillCostFlare} ϟ`, 0, (droplet.energy / cfg.skillCostFlare) * 100);
        } else {
          setSkillBtnState(bFlare, 'ready', `${cfg.skillCostFlare} ϟ`, 0, 100);
        }
      }
    } else {
      const activeBoxes = getActiveBreakoutBoxes(w);
      const locked = fleetState.phase === 0;
      const lockRem = Math.ceil(fleetLockSeconds(w, app.uiState.fleetOpening));
      const lockPct = locked ? (w.tick / Math.max(1, fleetState.awakeTick)) * 100 : 100;
      const lockTxt = t.lang === 'en' ? `${lockRem}s LOCK` : `${lockRem}s 解锁`;
      const eNow = Math.floor(fleetState.energy || 0);
      const eMax = fleetState.energyMax || 100;

      updateSlots(w, activeBoxes, lockRem);
      $('h-spd-lbl').textContent = t.t('commandPower');
      $('h-spd-val').innerHTML = `${eNow}<small>ϟ</small>`;

      $('energy-bar-val').textContent = `${t.t('commandPower')}  ${eNow} / ${eMax} ϟ`;
      $('energy-bar-fill').style.width = `${Math.min(100, (eNow / eMax) * 100).toFixed(1)}%`;
      updateEnergyTicks(fleetState.energy || 0);

      const bPin = $('act-fleet-pin');
      if (bPin) {
        if (locked) {
          setSkillBtnState(bPin, 'blocked', lockTxt, lockPct, 0);
        } else if (droplet.slowTimer > 0.2) {
          setSkillBtnState(bPin, 'active', `${droplet.slowTimer.toFixed(1)}s`, 0, Math.min(100, (droplet.slowTimer / 2.6) * 100));
        } else if (fleetState.pinSkillCd > 0) {
          const pct = (1 - fleetState.pinSkillCd / BRAKE_COOLDOWN) * 100;
          setSkillBtnState(bPin, 'cooling', `CD ${Math.ceil(fleetState.pinSkillCd)}s`, pct, pct);
        } else if (fleetState.energy < BRAKE_COST) {
          setSkillBtnState(bPin, 'no-energy', BRAKE_COST + ' ϟ', 0, (fleetState.energy / BRAKE_COST) * 100);
        } else {
          setSkillBtnState(bPin, 'ready', BRAKE_COST + ' ϟ', 0, 100);
        }
      }
      const bOver = $('act-fleet-overpress');
      if (bOver) {
        const hasDS = activeBoxes.length > 0;
        if (locked) {
          setSkillBtnState(bOver, 'blocked', lockTxt, lockPct, 0);
        } else if (fleetState.overpressSkillCd > 0) {
          const pct = (1 - fleetState.overpressSkillCd / OVERPRESS_COOLDOWN) * 100;
          setSkillBtnState(bOver, 'cooling', `CD ${Math.ceil(fleetState.overpressSkillCd)}s`, pct, pct);
        } else if (fleetState.energy < 35) {
          setSkillBtnState(bOver, 'no-energy', '35 ϟ', 0, (fleetState.energy / 35) * 100);
        } else if (!hasDS) {
          setSkillBtnState(bOver, 'blocked', t.lang === 'en' ? 'NEED BOX' : '需先拉突围框', 0, 0);
        } else {
          setSkillBtnState(bOver, 'ready', '35 ϟ', 0, 100);
        }
      }
      const bCage = $('act-fleet-cage');
      if (bCage) {
        const isActive = Boolean(fleetState.cloudCage);
        if (locked) {
          setSkillBtnState(bCage, 'blocked', lockTxt, lockPct, 0);
        } else if (isActive) {
          const maxT = fleetState.cloudCage.maxTimer;
          setSkillBtnState(bCage, 'active', `${fleetState.cloudCage.timer.toFixed(1)}s`, 0, (fleetState.cloudCage.timer / maxT) * 100);
        } else if (fleetState.cageSkillCd > 0) {
          const pct = (1 - fleetState.cageSkillCd / CLOUD_COOLDOWN) * 100;
          setSkillBtnState(bCage, 'cooling', `CD ${Math.ceil(fleetState.cageSkillCd)}s`, pct, pct);
        } else if (fleetState.energy < 50) {
          setSkillBtnState(bCage, 'no-energy', '50 ϟ', 0, (fleetState.energy / 50) * 100);
        } else {
          setSkillBtnState(bCage, 'ready', '50 ϟ', 0, 100);
        }
      }
    }

    const phase = t.t(`phase${fleetState.phase}`);
    $('h-phase').textContent = camera.width < 960 ? phase.split(/\s/, 1)[0] : phase;

    // Real-time Three-Fleet Status Strip (Asian 800 | North American 650 | European 550)
    if (stats.fleets) {
      const compact = camera.width < 1200;
      const fKeys = [
        compact ? 'fleetAsianShort' : 'fleetAsian',
        compact ? 'fleetEuropeanShort' : 'fleetEuropean',
        compact ? 'fleetAmericanShort' : 'fleetAmerican',
      ];
      for (let f = 0; f < 3; f++) {
        const fl = stats.fleets[f];
        const pct = fl.total > 0 ? (fl.alive / fl.total) * 100 : 0;
        const bar = $(`f-bar-${f}`);
        const lbl = $(`f-lbl-${f}`);
        const val = $(`f-val-${f}`);
        const esc = $(`f-esc-${f}`);
        if (bar) bar.style.width = `${pct.toFixed(1)}%`;
        if (lbl) lbl.textContent = t.t(fKeys[f]);
        if (val) val.textContent = camera.width < 1120 ? `${fl.alive}` : `${fl.alive}/${fl.total}`;
        if (esc) esc.textContent = fl.escaped > 0 ? t.t(playerSide === 'fleet' ? 'fleetSavedTag' : 'fleetEscTag', { n: fl.escaped }) : '';
      }
    }

    // Telemetry feed
    const teleEl = $('hud-telemetry');
    teleEl.classList.toggle('selecting', !!app.uiState.fleetBreakoutPreview);
    const recent = w.telemetryLog.slice(0, 4);
    teleEl.innerHTML = recent.map((item) => {
      return `<div class="tele-item ${item.tone}">${escapeHtml(formatTelemetryText(item))}</div>`;
    }).join('');
  }

  function formatTelemetryText(item) {
    const vars = item.vars
      ? {
          ...item.vars,
          name: t.lang === 'en' && item.vars.nameEn ? item.vars.nameEn : item.vars.name,
          a: t.lang === 'en' && item.vars.aEn ? item.vars.aEn : item.vars.a,
          b: t.lang === 'en' && item.vars.bEn ? item.vars.bEn : item.vars.b,
        }
      : null;
    return t.t(item.key, vars);
  }

  return { buildActionDock, updateHudDom, formatTelemetryText };
}
