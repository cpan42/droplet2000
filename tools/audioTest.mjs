import { playFleetSignal } from '../src/audio/fiveLights.js';
// Test scheduling without speakers, external packages or an audio clock.
import assert from 'node:assert/strict';
import { ProceduralAudio } from '../src/audio/audio.js';
import { BattleEffects } from '../src/audio/effects.js';
import { Afterglow } from '../src/audio/afterglow.js';
import { platform } from '../src/core/platform.js';

function param() {
  const set = function (value, time) {
    assert.ok(Number.isFinite(value) && Number.isFinite(time));
    this.value = value;
  };
  return { value: 1, setValueAtTime: set, setTargetAtTime: set, linearRampToValueAtTime: set,
    exponentialRampToValueAtTime: set, cancelScheduledValues() {} };
}
let starts = 0;
function node() {
  return {
    gain: param(), frequency: param(), Q: param(), pan: param(), playbackRate: param(),
    connect() {}, disconnect() {}, start(t) { starts++; this.startTime = t; }, stop(t) { this.stopTime = t; },
  };
}
const ctx = {
  currentTime: 0, sampleRate: 8000, destination: node(),
  createGain: node, createStereoPanner: node, createOscillator: node, createBufferSource: node,
  createBiquadFilter: node, createWaveShaper: node,
  createDynamicsCompressor: () => ({ ...node(), threshold: param(), ratio: param(),
    attack: param(), release: param(), knee: param() }),
  createBuffer: (_, n, rate) => ({ duration: n / rate, getChannelData: () => new Float32Array(n) }),
};
const audio = new ProceduralAudio();
audio.unlock(); // Headless platform without Web Audio.
audio.update('title');
platform.createAudioContext = () => ctx;
audio.setLevel('music', 33);
audio.unlock();
audio.setLevel('effects', 120);
audio.setLevel('music', NaN);
audio.setMuted(true);
assert.equal(audio.master.gain.value, 0);
audio.setMuted(false);
assert.deepEqual([audio.music.gain.value, audio.effects.gain.value], [.33, .8125]);

audio.setLevel('effects', 80);
assert.equal(audio.effects.gain.value, .65);
// No score or recurring propulsion bass while the player is waiting.
const idle = starts;
for (const scene of ['title','intro','arena','vault','paused','departure','settlement','silence']) {
  audio.update(scene);
  ctx.currentTime += 10;
  assert.equal(starts, idle, scene);
}
const world = { fleetState: { breakoutBoxes: [] }, playerSide: 'droplet', events: [] };
for (const scene of ['training','playing']) {
  audio.update(scene, world);
  world.events = [{type: 'halo_pulse', tier: 2}];
  audio.consumeWorldEvents(world);
  assert.equal(starts, idle, scene);
}
world.events = [{type: 'nuke_kill', combo: 3}];
audio.consumeWorldEvents(world);
assert.equal(audio.battle.impacts.voices.size, 1); // Only the jade carrier.
world.playerSide = 'fleet';
world.events = [];
const effects = () => new BattleEffects(ctx, audio.effects, audio.noiseBuffer, audio.chimes);
const direct = { type: 'nuke_kill', combo: 3 };
for (const playerSide of ['droplet', 'fleet']) {
  const layer = effects();
  const play = events => layer.consume({ ...world, playerSide, events });
  play(Array(6).fill(direct));
  const [ring] = layer.impacts.voices.keys();
  assert.equal(layer.impacts.voices.size, 1);
  assert.equal(ring.frequency.value, 523.25 * 2 ** (7/12));
  assert.equal(ring.stopTime, ctx.currentTime + .62);
  const before = starts;
  play([{type: 'snap'}, {type: 'graze_hit'}, {type: 'graze_kill'}, { ...direct, isChain: true }]);
  assert.equal(starts, before); // No scrape, turn or secondary boom between chimes.
  ctx.currentTime += .031;
  play([direct]);
  assert.equal(starts, before);
  ctx.currentTime += .002;
  play([{ ...direct, isChain: true }]);
  assert.equal(layer.impacts.voices.size, 2);
  assert.ok([...layer.impacts.voices.keys()].every(v => !v.buffer && v.frequency.value >= 523));
  play([{ type: 'cloud_ignited' }]);
  assert.ok([...layer.impacts.voices.keys()].some(v => v.buffer));
  const count = starts;
  play([{ type: 'cloud_ignited' }]);
  assert.equal(starts, count);
  if (playerSide === 'droplet') {
    for (const grade of ['T', '-']) play([{type:'box_assigned', box:{grade}}]);
    play([{type:'box_assigned', box:{grade:'S'}, isAuto:true}]);
    play([{type:'box_assigned', box:{grade:'A'}, isAuto:true}]);
    assert.equal(starts, count);
    play([{type:'box_assigned', box:{grade:'A'}, isAuto:false}]);
    assert.deepEqual([...layer.cues.voices.keys()].map(v => v.frequency.value), [659.25]);
    play([{type:'box_assigned', box:{grade:'S'}, isAuto:false}]);
    assert.deepEqual([...layer.cues.voices.keys()].map(v => v.frequency.value), [659.25, 659.25, 987.77]);
  }
}
function signature(play) {
  const layer = effects();
  play(layer);
  const notes = [...layer.cues.voices.keys()].filter(n => !n.buffer).map(n => n.frequency.value);
  assert.ok(notes.length);
  return JSON.stringify(notes);
}
// Dedicated C-major pentatonic signatures for E (flare), Space (dragon), Q (brake),
// Spear Cut, Snap Dash, Ahead Four ignition, Fleet Awake, and Hero Homecoming.
const skill = (type, playerSide, extra = {}) =>
  signature(b => b.consume({...world, playerSide, events: [{type, ...extra}]}));
assert.equal(skill('flare_pulse', 'droplet'), JSON.stringify([1318.51, 1975.53, 659.25]));
assert.equal(skill('dragon_activate', 'droplet'), JSON.stringify([130.81, 196, 523.25, 783.99, 1174.66, 1567.98]));
assert.equal(skill('fleet_global_order', 'fleet'), JSON.stringify([1174.66]));
assert.equal(skill('fleet_awake', 'fleet'), JSON.stringify([261.63, 392, 587.33, 783.99]));
assert.equal(skill('snap_dash_start', 'droplet'), JSON.stringify([2093]));
assert.equal(skill('nuke_kill', 'droplet', { isSpearCut: true }), JSON.stringify([1567.98, 1318.51, 261.63]));
assert.equal(skill('ahead_four_launch', 'fleet'), JSON.stringify([587.33, 783.99, 1567.98, 392]));
assert.equal(skill('ahead_four_launch', 'droplet'), JSON.stringify([1567.98, 2093, 783.99]));
assert.equal(skill('ahead_four_launch', 'fleet', { overG: true }), JSON.stringify([261.63, 196, 523.25]));
const brake = effects();
brake.consume({...world, events:[{type:'focus_pin_salvo'}]});
assert.deepEqual([...brake.cues.voices.keys()].filter(v => !v.buffer).map(v => v.frequency.value),
  [392, 587.33, 783.99, 1174.66, 1567.98, 2093, 3135.96, 196]);
const dive = effects();
const prep = {type:'deep_sea_start', grade:'A', isAuto:false};
dive.consume({...world, events:[{...prep, isAuto:true}]});
assert.equal(dive.cues.voices.size, 0);
dive.consume({...world, events:[prep, prep]});
assert.equal(dive.cues.voices.size, 5); // 1 manual A-box tick + 4 deep-sea dive layers
const monitor = effects();
const wing = {type:'deep_sea_start'};
const alert = (...events) => monitor.consume({...world, playerSide:'droplet', events});
const beforeDive = starts;
alert(wing, wing);
assert.equal(starts - beforeDive, 4);
ctx.currentTime += 2.4;
alert(wing);
assert.equal(starts - beforeDive, 4);
ctx.currentTime += .7;
alert({...prep, grade:'S'});
assert.equal(starts - beforeDive, 8); // No enemy box grade or prep countdown.
assert.equal(audio.chimes.frequency.value, 18000);
const run = effects();
for (let i = 0; i < 33; i++) {
  ctx.currentTime += 1/30;
  const start = starts;
  run.consume({...world, events:[{...direct, combo:i}, {...direct,combo:i+1}]});
  assert.equal(starts - start, 2); // One carrier plus modulator, first hit wins.
  const step = [0,2,4,7,9,12,14,16,19,21,24][i % 11];
  assert.equal([...run.impacts.voices.keys()].at(-1).frequency.value, 523.25 * 2 ** (step/12));
}
const beforeReject = starts;
audio.rejected();
assert.ok(starts > beforeReject); // Invalid commands still give feedback.
const rej = effects();
rej.rejected();
assert.deepEqual([...rej.cues.voices.keys()].map(v => v.frequency.value), [293.66, 220]);

const burst = n => ({ ...world, events: Array(n).fill({type: 'ship_escaped'}) });
const homecoming = [392, 587.33, 783.99, 1046.5, 523.25, 659.25, 1318.51, 2093, 783.99];
const heroBell = [1567.98, 2093, 2637.02];
const arpeggio = [523.25, 659.25, 783.99, 1046.5];
for (const type of ['overpressure_cast', 'feint_lured']) {
  assert.equal(skill(type, 'fleet'), JSON.stringify(arpeggio));
}
for (const playerSide of ['fleet', 'droplet']) {
  const layer = effects();
  const play = events => layer.consume({...world, playerSide, events});
  play([{type:'ship_escaped', overGDead:true}]);
  assert.equal(layer.cues.voices.size, 0);
  play([{type:'feint_lured'}, ...burst(31).events]);
  assert.deepEqual([...layer.cues.voices.keys()].map(v => v.frequency.value), [...arpeggio, ...homecoming]);
  const count = starts;
  ctx.currentTime += 1.44;
  play(burst(1).events);
  assert.equal(starts, count);
  ctx.currentTime += .02;
  play(burst(1).events);
  assert.equal(starts - count, homecoming.length);
  // Hero escape adds crystalline silver-bell tail
  const heroLayer = effects();
  heroLayer.consume({...world, playerSide, events:[{type:'ship_escaped', isHero:true}]});
  assert.deepEqual([...heroLayer.cues.voices.keys()].map(v => v.frequency.value), [...homecoming, ...heroBell]);
}
const storm = effects();
const events = [{type: 'nuke_kill', combo: 142}, {type: 'cloud_ignited'}, {type: 'ship_escaped'}];
for (let i = 0; i < 90; i++) {
  storm.consume({...world, events});
  ctx.currentTime += 1/60;
}
assert.ok(storm.impacts.voices.size <= 24 && storm.cues.voices.size <= 32);
assert.equal(storm.cues.voices.size, 2 * homecoming.length); // Two phrases in 1.5 s.

const old = audio.battle;
old.consume({...world, events:[{type:'dragon_activate'}]});
audio.update('playing', {...world});
assert.notEqual(audio.battle, old);
for (const v of old.cues.voices.keys()) assert.ok(v.stopTime <= ctx.currentTime + .12);
audio.consumeWorldEvents({ ...world, finished: true });
assert.equal(audio.scene, 'silence');

assert.equal(audio.battle, null);
ctx.state = 'running';
audio.update('playing', world);
const beforeSignals = starts;
audio.setMuted(true);
playFleetSignal(audio, 0);
audio.setMuted(false);
audio.setLevel('effects', 0);
playFleetSignal(audio, 1);
assert.equal(starts, beforeSignals);
audio.setLevel('effects', 80);
for (const group of [0, 1, 0, 1]) playFleetSignal(audio, group);
assert.equal(starts, beforeSignals + 2);
assert.deepEqual([...audio.battle.cues.voices.keys()].map(node => node.buffer.duration), [1.88, 1.58]);
ctx.currentTime += 11;
playFleetSignal(audio, 0);
assert.equal(starts, beforeSignals + 3);
audio.update('paused');
playFleetSignal(audio, 1);
assert.equal(starts, beforeSignals + 3);
const about = new Afterglow(ctx, audio.music);
assert.ok(about.voices.size > 0);
about.stop();
for (const voice of about.voices) assert.ok(voice.stopTime <= ctx.currentTime + 1);
console.log('Audio scheduling, mixing and scene tests passed.');

// Emphasize only the confirmed manual order, using the same effects bus.
{
  const target = { grade: 'S' };
  const w = { ...world, playerSide:'droplet', events: [
    { type:'box_assigned', box:target },
    { type:'box_assigned', box:{grade:'S'} },
    { type:'box_assigned', box:target, isAuto:true },
  ] };
  audio.setMuted(false);
  audio.setLevel('effects', 80);
  audio.update('playing', w);
  const peaks = [];
  audio.battle.cues.note = (_, peak) => peaks.push(peak);
  audio.consumeWorldEvents(w, target);
  assert.equal(peaks.length, 4);
  assert.ok(peaks[0] > peaks[2] && peaks[1] > peaks[3]);
  audio.setLevel('effects', 0);
  audio.consumeWorldEvents(w, target);
  audio.setLevel('effects', 80);
  audio.setMuted(true);
  audio.consumeWorldEvents(w, target);
  assert.equal(peaks.length, 4);
}
console.log('PASS first lock accent, existing voice count, mute and effects level');

// Only the committed S order is accented, even with several events in one step.
{
  const feedback = effects(), calls = [];
  feedback.lock = (grade, accent) => calls.push([grade, accent]);
  const order = { type:'deep_sea_start', isAuto:false, grade:'S' };
  feedback.consume({ ...world, playerSide:'fleet', events:[order, {...order}, {...order, isAuto:true}] }, order);
  assert.deepEqual(calls, [['S',true],['S',false]]);
}
