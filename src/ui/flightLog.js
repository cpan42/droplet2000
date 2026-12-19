import { $ } from './dom.js';
import { VoiceLayer } from '../audio/voices.js';
import { createSurvivorScene } from '../render/survivors.js';

// Eight four-second bars. A second, distant voice joins at the change of scene.
function playFlightBar(layer, bar) {
  const root = [146.83, 130.81, 110, 98, 146.83, 164.81, 130.81, 146.83][bar];
  layer.tone(root, root, .08, 8, 0, -.25, 1.7);
  layer.tone(root * 1.5, root * 1.502, .049, 9, .18, .32, 2);
  const bell = [587.33, 440, 392, 293.66, 440, 659.25, 523.25, 587.33][bar];
  layer.tone(bell, bell, .036, 5, .55, -.42, .08);
  if (bar >= 4) layer.tone(bell / 2, bell / 2, .032, 6, 1.85, .46, .12);
}

export function createFlightLog(t, audio, motion) {
  const dialog = $('flight-log');
  const film = dialog.querySelector('canvas');
  const caption = dialog.querySelector('.flight-caption');
  const pause = $('flight-pause');
  const next = $('flight-next');
  const close = $('flight-close');
  const words = (zh, en) => t.lang === 'en' ? en : zh;
  let draw, music, last, elapsed, paused, chapter, bar, dirty;
  const end = 38;

  function labels() {
    pause.textContent = elapsed >= end ? words('重看', 'Replay')
      : paused ? words('继续', 'Resume') : words('暂停', 'Pause');
    next.hidden = chapter === 2;
    next.textContent = chapter === 0 ? words('同行  →', 'Together  →') : words('尾声  →', 'Epilogue  →');
  }

  function stopMusic() {
    music?.fade(.35);
    music = null;
    bar = -1;
  }

  function frame(now) {
    if (document.hidden) { last = null; return; }
    if (!dirty && (paused || elapsed >= end || (last !== null && now - last < 32))) return;
    if (!paused && last !== null) elapsed = Math.min(end, elapsed + Math.min(.2, (now - last) / 1000));
    last = now;
    const leg = Math.min(2, Math.floor(elapsed / 16));
    const seconds = elapsed - leg * 16;
    const change = chapter !== leg;
    if (change) {
      chapter = leg;
      caption.querySelector('h2').textContent = [words('深海', 'Deep Sea'), words('同行', 'Together'), ''][leg];
      caption.querySelector('p').textContent = [
        words('她梦见地球上正在下雨。', 'She dreamed it was raining on Earth.'),
        words('太阳暗下去以后，他们成了彼此的星。', 'When the Sun grew dim, they became each other’s stars.'),
        words('人类的历史，从此有了两个方向。', 'From that moment, human history took two paths.'),
      ][leg];
      caption.classList.toggle('final', leg === 2);
      labels();
    }
    if (leg < 2 && (dirty || change || !motion.matches)) {
      draw(leg, motion.matches ? 5 : seconds);
    }
    const fade = motion.matches ? 1 : Math.min(1, seconds / 1.35, (16 - seconds) / 1.35);
    film.style.opacity = leg === 2 ? 0 : fade;
    caption.style.opacity = fade;
    if (!paused && elapsed < 32 && bar !== Math.floor(elapsed / 4) &&
        audio.ctx && !audio.muted && audio.levels.music) {
      music ??= new VoiceLayer(audio.ctx, audio.music, null, 18);
      bar = Math.floor(elapsed / 4);
      playFlightBar(music, bar);
    }
    if (elapsed === end) { stopMusic(); labels(); }
    dirty = false;
  }

  function seek(seconds) {
    stopMusic();
    elapsed = seconds;
    paused = false;
    dirty = true;
    last = null;
    frame(performance.now());
    labels();
  }

  function togglePause() {
    if (elapsed >= end) return seek(0);
    paused = !paused;
    if (paused) stopMusic();
    last = null;
    labels();
  }

  next.onclick = () => {
    seek((chapter + 1) * 16);
    if (next.hidden) pause.focus();
  };
  pause.onclick = togglePause;
  close.onclick = () => dialog.close();
  dialog.onkeydown = e => {
    if (e.isComposing) return;
    if (e.code === 'Escape') {
      // Closing synchronously must not also dismiss the report or archive beneath it.
      e.preventDefault();
      e.stopPropagation();
      dialog.close();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) togglePause();
    }
  };
  dialog.onclose = () => {
    if (dialog.open) return;
    stopMusic();
    draw = null;
    film.width = film.height = 1;
  };
  window.addEventListener('resize', () => { dirty = true; });
  return {
    get opened() { return dialog.open; },
    showSignal(row, signals, text) {
      const stars = document.createElement('span');
      stars.setAttribute('aria-hidden', 'true');
      for (const signal of signals) {
        const star = document.createElement('i');
        if (signal) star.className = 'lit';
        stars.append(star);
      }
      row.replaceChildren(stars, text);
    },
    open() {
      if (dialog.open) return;
      $('flight-title').textContent = words('航行日志　/　两点微光', 'Flight log  /  Twin Lights');
      close.textContent = words('返回  ×', 'Back  ×');
      dialog.showModal();
      if (!audio.muted) audio.unlock();
      draw = createSurvivorScene(film);
      chapter = -1;
      seek(0);
    },
    frame,
  };
}
