// A rising drive and four answering signals. Only synthesize each cue on first discovery.
const cueRate = 24000;
function renderCue(group) {
  const length = Math.round(cueRate * (group ? 1.58 : 1.88));
  const channels = [new Float32Array(length), new Float32Array(length)];
  let random = 7656482, rumble = 0, air = 0, low = 0;
  const notes = [587.33, 493.88, 440, 391.995];
  const times = [0, .184, .4, .636];
  const pans = [-.34, .16, -.16, .32];
  for (let i = 0; i < length; i++) {
    const time = i / cueRate - .055;
    random = random * 16807 % 2147483647;
    const white = random / 1073741824 - 1;
    rumble += .023 * (white - rumble);
    air += .18 * (white - air);
    low += .003 * (rumble - low);
    for (let c = 0; c < 2; c++) {
      let sample = 0;
      function voice(delay, hz, start, glide, gain, attack, decay, pan = 0) {
        const t = time - delay;
        if (t < 0) return;
        const phase = hz * t + (start - hz) * glide * (1 - Math.exp(-t / glide));
        sample += gain * (1 + (c * 2 - 1) * pan) * (1 - Math.exp(-t / attack))
          * Math.exp(-t / decay) * Math.sin(Math.PI * 2 * phase);
      }
      if (!group) {
        voice(0, 293.66, 300, .019, .083, .008, .18, -.09);
        voice(.006, 586.9, 609, .014, .024, .003, .15, .22);
        voice(.145, 97.999, 42, .206, .24, .107, .59);
        voice(.148, 196, 87, .253, .164, .129, .51, .11);
        voice(.169, 293.66, 131, .29, .066, .148, .66, -.19);
        voice(.245, 392, 163, .24, .065, .18, .46, .18);
        voice(.33, 587.32, 313, .34, .033, .22, .45, -.11);
        const z = time - .114;
        if (z > 0) sample += (rumble - low + .08 * air) * .65 * (1 - Math.exp(-z / .14)) * Math.exp(-z / .38);
      } else {
        for (let j = 0; j < notes.length; j++) {
          const d = times[j], f = notes[j], p = pans[j];
          voice(d, f, f * 1.041, .014, .145, .012, .102, p);
          voice(d, f * .5, .49 * f, .026, .061, .021, .205, p);
          voice(d, 2 * f, 2 * f, .025, .017, .006, .074, -p);
          voice(d + .068, f, f, .03, .021, .022, .235, -p);
        }
        voice(.48, 146.83, 146.83, .1, .036, .168, .36, -.07);
      }
      sample += .126 * (channels[1 - c][i - 1937] || 0) + .087 * (channels[c][i - 3077] || 0);
      channels[c][i] = sample;
    }
  }
  for (const channel of channels) {
    for (let i = 0; i < length; i++) channel[i] = Math.tanh(channel[i]) * Math.min(1, (length - i) / 5200) ** 2;
  }
  return channels;
}

const signalBuffers = [];
export function playFleetSignal(audio, group) {
  const { ctx, battle } = audio;
  if (!battle || audio.muted || !audio.levels.effects || ctx.state !== 'running') return;
  if (!battle.allow('signal' + group, 10)) return;
  if (!signalBuffers[group]) {
    const data = renderCue(group);
    const buffer = ctx.createBuffer(2, data[0].length, cueRate);
    data.forEach((samples, i) => buffer.getChannelData(i).set(samples));
    signalBuffers[group] = buffer;
  }
  const src = ctx.createBufferSource();
  src.buffer = signalBuffers[group];
  const gain = ctx.createGain();
  gain.gain.value = .46;
  src.connect(gain);
  gain.connect(battle.cues.output);
  battle.cues.schedule(src, gain, ctx.currentTime, src.buffer.duration);
}
