import { quoteSource } from '../config/quotes.js';
import { CREDITS, CREATOR } from '../config/credits.js';
import { Afterglow } from '../audio/afterglow.js';
import { WreckageScene } from '../render/wreckage.js';

export function createAboutPage(t, renderer, audio, motion, online) {
  const el = id => document.getElementById(id);
  const overlay = el('about-overlay');
  const windowEl = el('credit-window');
  const roll = el('credit-roll');
  const panels = [el('about-credits'), el('about-info'), el('feedback-form')];
  const tabs = [el('about-credits-btn'), el('about-info-btn'), el('about-feedback-btn')];
  const scene = new WreckageScene(el('about-scene'), renderer.shipSprites);
  let opened = false;
  let music = null;
  let panel = 0;
  let paused = false;
  let rollTime = 0;
  let elapsed = 0;
  let lastFrame = 0;
  let dirty = true;

  // The offline build keeps GitHub references as plain text.
  const repoUrl = window.__DROPLET_REPO_URL__;
  function githubLink(url, text) {
    const link = document.createElement('a');
    link.href = url;
    link.textContent = text;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }
  if (repoUrl) {
    const repo = el('about-repo-val');
    const link = githubLink(repoUrl, repo.textContent + ' ↗');
    link.className = 'about-link';
    repo.replaceChildren(link);
    el('btn-github').href = repoUrl;
    el('btn-github').classList.remove('hidden');
  }

  function select(index) {
    panels.forEach((p, i) => {
      p.classList.toggle('hidden', index !== i);
      tabs[i].setAttribute('aria-pressed', String(index === i));
    });
    panel = index;
    dirty = true;
  }
  tabs[2].classList.toggle('hidden', !online);
  tabs.forEach((tab, i) => tab.addEventListener('click', () => select(i)));
  select(0);

  function syncAudio() {
    const btn = el('btn-about-audio');
    btn.setAttribute('aria-pressed', String(audio.muted));
    const musicOff = !audio.levels.music;
    btn.title = t.t(musicOff ? 'mixTitle' : audio.muted ? 'aboutUnmute' : 'aboutMute');
    btn.setAttribute('aria-label', btn.title);
    el('about-track').textContent = t.t(musicOff ? 'mixTitle' : audio.muted ? 'aboutMuted' : 'aboutTrack');
    if (!opened || audio.muted || musicOff) {
      music?.stop();
      music = null;
    } else if (!music && audio.ctx) {
      music = new Afterglow(audio.ctx, audio.music);
    }
  }

  function syncMotion() {
    el('about-motion-label').textContent = t.t(paused ? 'aboutPlay' : 'aboutPause');
    el('about-motion-icon').setAttribute('d', paused ? 'M4 2L13 8 4 14Z' : 'M5 2v12M11 2v12');
  }

  function localize() {
    el('t-about-title').textContent = t.t('title');
    el('about-back').textContent = t.t('backTitle');
    el('about-epilogue').textContent = t.t('aboutEpilogue');
    el('about-epilogue').title = quoteSource[t.lang];
    tabs.forEach((tab, i) => tab.textContent = t.t(['aboutCredits', 'aboutInfo', 'feedbackLabel'][i]));
    const element = (tag, text) => {
      const node = document.createElement(tag);
      node.textContent = typeof text === 'string' ? text : text[t.lang];
      return node;
    };
    roll.replaceChildren();
    for (const { role, names, detail } of CREDITS.groups) {
      const group = document.createElement('section');
      group.className = 'credit-block';
      group.append(element('h3', role));
      for (const name of names) {
        const line = element('p', name);
        if (repoUrl && name === CREATOR) {
          const link = githubLink(new URL('/' + name, repoUrl), name);
          link.onfocus = pauseMotion;
          line.replaceChildren(link);
        }
        group.append(line);
      }
      if (detail) group.append(element('small', detail));
      roll.append(group);
    }
    const dedication = element('p', CREDITS.dedication);
    dedication.className = 'credit-dedication';
    roll.append(dedication);
    dirty = true; // Recalculate the scroll distance even when motion is paused.
    syncMotion();
  }

  function open() {
    if (opened) return;
    opened = true;
    paused = motion.matches;
    lastFrame = elapsed = rollTime = 0;
    select(0);
    overlay.classList.remove('hidden');
    el('title-overlay').inert = true;
    el('btn-close-about').focus({ preventScroll: true });
    panels[1].scrollTop = panels[2].scrollTop = 0;
    if (!audio.muted) audio.unlock();
    syncAudio();
    syncMotion();
  }

  function close() {
    opened = false;
    syncAudio();
    overlay.classList.add('hidden');
    el('title-overlay').inert = false;
    el('btn-about').focus({ preventScroll: true });
    scene.release();
  }

  function pauseMotion() {
    if (!opened) return;
    paused = true;
    roll.style.opacity = '1';
    dirty = true;
    syncMotion();
  }
  // Native scrolling takes over until the player explicitly resumes the roll.
  windowEl.addEventListener('wheel', pauseMotion, { passive: true });
  windowEl.addEventListener('touchstart', pauseMotion, { passive: true });
  windowEl.addEventListener('keydown', e => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageUp', 'PageDown', 'Space'].includes(e.code)) pauseMotion();
  });
  windowEl.addEventListener('scroll', () => {
    if (!paused || !opened || panel !== 0) return;
    const limit = windowEl.scrollHeight - windowEl.clientHeight;
    if (limit > 0) rollTime = 3 + 63 * windowEl.scrollTop / limit;
    dirty = true;
  });
  el('btn-about-motion').addEventListener('click', () => {
    paused = !paused;
    dirty = true;
    syncMotion();
  });
  el('btn-close-about').addEventListener('click', close);
  motion.addEventListener('change', () => { if (motion.matches) pauseMotion(); });
  window.addEventListener('resize', () => { dirty = true; });

  function frame(now) {
    if (document.hidden) return;
    music?.schedule();
    if (!dirty && (paused || now - lastFrame < 1000 / 30 - 1)) return;
    const dt = paused || !lastFrame ? 0 : Math.min(0.08, (now - lastFrame) / 1000);
    lastFrame = now;
    dirty = false;
    elapsed += dt;
    scene.draw(elapsed);
    if (panel !== 0) return;
    const limit = windowEl.scrollHeight - windowEl.clientHeight;
    if (limit <= 0) return;
    // One pass fits the score at every window size. Hold the last line
    // for five seconds, then dissolve back to the original author.
    rollTime = (rollTime + dt) % 72;
    const progress = Math.min(1, Math.max(0, (rollTime - 3) / 63));
    const offset = progress * limit;
    roll.style.opacity = paused || elapsed < 1 ? '1' : String(Math.min(1, rollTime, 72 - rollTime));
    windowEl.scrollTop = offset;
    // Some browsers snap scrollTop to device pixels. Carry the subpixel part
    // on the content so a slow pan doesn't judder.
    roll.style.transform = 'translateY(' + (windowEl.scrollTop - offset) + 'px)';
    el('about-progress').style.transform = 'scaleX(' + progress + ')';
  }

  return { open, close, frame, localize, syncAudio, get opened() { return opened; } };
}
