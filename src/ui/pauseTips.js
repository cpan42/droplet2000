import { drawTipDiagram } from './tipDiagram.js';
import { pauseNotes } from './pauseNotes.js';

const PAUSE_TIP_SECONDS = 3;

export function createPauseTips(renderer) {
  const prev = document.getElementById('pause-tip-prev');
  const next = document.getElementById('pause-tip-next');
  const toggle = document.getElementById('pause-tip-toggle');
  const content = document.getElementById('pause-tip-content');
  const canvas = document.getElementById('pause-tip-art');
  const starts = new Map();
  let notes, translate, index, elapsed, playing;

  function show(i) {
    elapsed = 0;
    index = (i + notes.length) % notes.length;
    const { title, body } = notes[index];
    document.getElementById('pause-tip-count').textContent = String(index + 1).padStart(2, '0') + ' / ' + notes.length;
    document.getElementById('pause-tip-title').textContent = title;
    document.getElementById('pause-tip-body').textContent = body;
    drawTipDiagram(canvas, renderer, notes[index], translate);
  }

  function setPlaying(on) {
    playing = on;
    elapsed = 0;
    toggle.classList.toggle('is-stopped', !on);
    toggle.title = on ? translate('暂停轮播', 'Pause tips') : translate('继续轮播', 'Play tips');
    toggle.setAttribute('aria-label', toggle.title);
    content.setAttribute('aria-live', on ? 'off' : 'polite');
  }

  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  toggle.addEventListener('click', () => setPlaying(!playing));

  return {
    open(side, lang, touch) {
      translate = (zh, en) => lang === 'en' ? en : zh;
      document.getElementById('pause-tip-label').textContent = side === 'fleet'
        ? translate('舰队 · 战术提示', 'Fleet · Tactics') : translate('水滴 · 战术提示', 'Droplet · Tactics');
      document.getElementById('btn-pause-tips').textContent = translate('查看全部技巧 →', 'View all tips →');
      prev.setAttribute('aria-label', translate('上一条提示', 'Previous tip'));
      next.setAttribute('aria-label', translate('下一条提示', 'Next tip'));
      const last = notes?.[index].title;
      notes = pauseNotes(side, translate, touch);
      // Pick unused openers without drawing from the simulation RNG.
      let pool = starts.get(side);
      const eligible = i => i !== pool?.previous && notes[i].title !== last;
      if (!pool || !pool.remaining.some(eligible)) {
        pool = { previous: pool?.previous, remaining: notes.map((_, i) => i) };
        starts.set(side, pool);
      }
      const options = pool.remaining.filter(eligible);
      const first = options[Math.floor(Math.random() * options.length)];
      pool.remaining.splice(pool.remaining.indexOf(first), 1);
      pool.previous = first;
      setPlaying(true);
      show(first);
    },
    // Only called from the visible pause menu. Reading the manual preserves this page.
    update(dt) {
      if (!playing || document.hidden) return;
      elapsed += dt;
      if (elapsed >= PAUSE_TIP_SECONDS) show(index + 1);
    },
  };
}
