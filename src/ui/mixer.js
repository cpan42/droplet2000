import { MIX_DEFAULTS } from '../audio/audio.js';

export function createMixer(audio, store, t, toggleMute) {
  const el = id => document.getElementById(id);
  const dialog = el('mix-dialog');
  const controls = [el('btn-mix'), el('btn-pause-mix')];
  controls[1].append(controls[0].firstElementChild.cloneNode(true));
  const tracks = Object.keys(MIX_DEFAULTS);
  const saved = store.getStorage('dd_mix');
  const sync = () => {
    for (const btn of controls) {
      btn.title = t.t('settingsTitle');
      btn.setAttribute('aria-label', btn.title);
    }
    el('mix-title').textContent = t.t('settingsTitle');
    el('settings-controls').textContent = t.t('settingsControls');
    el('settings-sound').textContent = t.t('mixTitle');
    el('mix-dismiss').setAttribute('aria-label', t.t('closeDialog'));
    el('mix-default').textContent = t.t('mixReset');
    el('mix-mute').textContent = t.t(audio.muted ? 'mixEnable' : 'mixSilence');
    el('mix-mute').setAttribute('aria-pressed', String(audio.muted));
    for (const track of tracks) {
      el('label-' + track).textContent = t.t(track === 'music' ? 'mixMusic' : 'mixEffects');
      el('mix-' + track).value = audio.levels[track];
      el('level-' + track).textContent = audio.levels[track] + '%';
    }
  };
  for (const track of tracks) {
    audio.setLevel(track, saved?.[track]);
    const slider = el('mix-' + track);
    slider.oninput = () => {
      audio.setLevel(track, slider.valueAsNumber);
      el('level-' + track).textContent = audio.levels[track] + '%';
      store.setStorage('dd_mix', audio.levels);
    };
    slider.onchange = () => audio.sample(track);
  }
  function open() {
    audio.unlock();
    sync();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  for (const btn of controls) btn.onclick = open;
  el('mix-default').onclick = () => {
    for (const track of tracks) audio.setLevel(track, MIX_DEFAULTS[track]);
    store.setStorage('dd_mix', audio.levels);
    sync();
  };
  el('mix-mute').onclick = toggleMute;
  el('mix-dismiss').onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  return { sync, open };
}
