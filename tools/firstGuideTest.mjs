import { FleetCoach } from '../src/ui/fleetCoach.js';
import { HuntFeedback } from '../src/ui/huntFeedback.js';
import {
  LESSON_PAUSE_SECONDS, LESSON_RESULT_SECONDS, trainingStep, createTrainingBattle, issueTrainingOrder, advanceTraining,
  trainingBoxSelection, frameTrainingOverview, frameTrainingBattle, trainingGroupRect, trainingResult, snapTrainingDrag,
} from '../src/ui/training.js';
import { glossaryNotes } from '../src/ui/glossary.js';
import { pauseNotes } from '../src/ui/pauseNotes.js';
import { lessonCopy } from '../src/ui/tutorial.js';
import assert from 'node:assert/strict';
import { updateDropletAI } from '../src/ai/dropletAI.js';
import { updateFleetAI } from '../src/ai/fleetAI.js';
import { dispatchPlayerAction } from '../src/core/replay.js';
import { BATTLE_CFG, computeMatchSummary, createWorld, stepWorld, ShipState, evaluateBreakoutBox, evaluateKillBox } from '../src/core/world.js';
import { advanceFleetOpening, fleetOpeningRate, fleetLockSeconds } from '../src/render/fleetOpening.js';
import { Camera2D } from '../src/render/camera.js';
import { FirstGuide, openingGuide, rememberBox, guideRect, skillFailure } from '../src/ui/firstGuide.js';
import { createCameraHints, showCameraHint } from '../src/ui/cameraHints.js';
import { bindBattlePointer } from '../src/ui/battlePointer.js';
import { availableBreakoutSlots } from '../src/ui/breakoutSlots.js';

// Exercise the actual canvas listeners, including the 18 px threshold and modifier keys.
for (const playerSide of ['droplet', 'fleet']) {
  const world = createWorld({ playerSide, seed: 'DF-2201' });
  const fleet = playerSide === 'fleet';
  const app = { playerSide, world, screen: 'playing', pointer: {}, uiState: {}, replayPlayer: {} };
  const listeners = {}, orders = [], pans = [];
  let locked = 0;
  bindBattlePointer({
    app,
    canvas: { style: {}, addEventListener(k, f) { listeners[k] = f; } },
    renderer: { hitTestMinimap: x => x < 0, minimapScreenToWorld: () => ({ x: 2, y: 3 }), addMinimapPing() {} },
    camera: {
      screenToWorld: (x, y) => ({ x, y }),
      panByScreenDelta: (...d) => pans.push(d), panToWorld: () => pans.push('map'),
    },
    audio: { unlock() {} }, onLessonCameraMove() {}, learnCamera() {},
    tapSelection: (...args) => orders.push(['tap', ...args]),
    dragBox: (code, a, b) => orders.push(['drag', code, a.x, a.y, b.x, b.y]),
    lockedDrag: () => locked++,
  });
  function gesture(button, distance, mods = {}, x = 100) {
    const e = { pointerType: 'mouse', button, buttons: [1, 4, 2][button], clientX: x, clientY: 100, ...mods };
    listeners.pointerdown(e);
    if (distance) listeners.pointermove({ ...e, clientX: x + distance });
    listeners.pointerup({ ...e, type: 'pointerup', clientX: x + distance, buttons: 0 });
    assert.equal(app.pointer.down, false);
  }
  if (fleet) {
    gesture(0, 20);
    assert.equal(locked, 1);
    world.fleetState.phase = 1;
  }
  gesture(2, 0);
  gesture(2, 24);
  gesture(1, 25);
  gesture(0, 26, { altKey: true });
  assert.deepEqual(pans, [[24, 0], [25, 0], [26, 0]]);
  assert.deepEqual(orders, []);
  gesture(0, 17);
  assert.deepEqual(orders.pop(), fleet ? ['tap', 'O', -18, -15, 252, 215] : ['tap', 'Q', 117, 100]);
  gesture(0, 18);
  assert.deepEqual(orders.pop(), ['drag', fleet ? 'O' : 'B', 100, 100, 118, 100]);
  if (!fleet) {
    gesture(0, 0, { shiftKey: true });
    assert.deepEqual(orders.pop(), ['tap', 'N', -45, -45, 245, 245]);
    gesture(0, 40, { shiftKey: true });
    assert.deepEqual(orders.pop(), ['drag', 'N', 100, 100, 140, 100]);
  }
  gesture(0, 0, {}, -1);
  assert.equal(pans.at(-1), 'map');
  gesture(2, 0, {}, -1);
  assert.equal(orders.pop()[1], fleet ? 'O' : 'Q');
  app.replayPlayer.active = true;
  gesture(0, 30);
  assert.deepEqual(pans.at(-1), [30, 0]);
  assert.deepEqual(orders, []);
}

{
  const storage = new Map();
  const store = { getStorage: (k, fallback) => storage.get(k) ?? fallback, setStorage: (k, v) => storage.set(k, v) };
  let visible;
  const el = { style: {}, classList: { add() { visible = null; } } };
  let guide = createCameraHints(store, el);
  function frame(tick, blocked = false, space = true) {
    guide.update({ tick }, blocked, key => {
      assert.equal(visible, null, 'camera tips must be exclusive');
      if (space) visible = key;
      return space;
    });
    return visible;
  }
  guide.start(false);
  assert.equal(frame(600), null);
  guide.start(true);
  assert.equal(frame(900, true), null); // Locked or boxing
  assert.equal(frame(1079), null);
  assert.equal(frame(1080, false, false), null);
  assert.equal(storage.size, 0, 'no free space must not count as an exposure');
  assert.equal(frame(1140), 'zoom');
  assert.equal(frame(1439), 'zoom');
  assert.equal(frame(1440), null);
  assert.equal(frame(1679), null);
  assert.equal(frame(1680), 'pan');
  assert.equal(frame(1681, true), null);
  assert.equal(frame(2000), null);
  assert.deepEqual([...storage.values()], [1, 1]);
  guide = createCameraHints(store, el);
  guide.start(true);
  assert.equal(frame(180), 'zoom');
  guide.learned('zoom', 190);
  assert.equal(visible, null);
  assert.equal(frame(429), null);
  assert.equal(frame(430), 'pan');
  guide.start(true);
  assert.equal(frame(180), null);
  assert.equal(frame(900), null);
  assert.deepEqual([...storage.values()], [2, 2]);
  storage.clear();
  guide = createCameraHints(store, el);
  guide.start(true);
  guide.learned('pan', 10);
  assert.equal(frame(180), 'zoom');
  guide.learned('zoom', 200);
  assert.equal(frame(600), null, 'pan already learned');
  assert.deepEqual([...storage.values()], [2, 2]);
  storage.clear();
  guide = createCameraHints(store, el);
  guide.start(true);
  assert.equal(frame(2701), null, 'no late prompts');
  guide.start(true);
  guide.learned('zoom', 50);
  assert.equal(frame(180), 'pan');
  guide.start(false);
  assert.equal(frame(500), null, 'skip closes the current prompt');
}

{
  const world = createWorld({ playerSide: 'fleet', seed: 'CLOCK' });
  const clock = { unlockedAt: null };
  let visible;
  const el = { style: {}, classList: { add() { visible = null; } } };
  const storage = new Map();
  const hints = createCameraHints({
    getStorage: (key, fallback) => storage.get(key) ?? fallback,
    setStorage: (key, n) => storage.set(key, n),
  }, el);
  function frame(tick, blocked = false) {
    world.tick = tick;
    hints.update(world, blocked, key => {
      assert.equal(visible, null);
      visible = key;
      return true;
    });
    return visible;
  }
  hints.start(true);
  assert.equal(frame(89), null);
  assert.equal(frame(90), 'zoom');
  assert.equal(fleetLockSeconds(world, clock), 9);
  assert.equal(el.style.animationDuration, '4s');
  assert.equal(frame(449), 'zoom');
  assert.equal(frame(450), null);
  assert.equal(frame(494), null);
  assert.equal(frame(495), 'pan');
  assert.equal(fleetLockSeconds(world, clock), 4.5);
  assert.equal(el.style.animationDuration, '3.5s');
  assert.equal(frame(809), 'pan');
  assert.equal(frame(810), null);
  assert.equal(fleetLockSeconds(world, clock), 1);

  // A busy or learned zoom slot never pulls pan forward. A casualty
  // unlock immediately preempts a visible tip, even without a drag guide.
  hints.start(true);
  assert.equal(frame(90, true), null);
  assert.equal(frame(400), null);
  assert.equal(frame(495), 'pan');
  world.stats.destroyed = 361;
  stepWorld(world);
  assert.ok(world.fleetState.phase);
  assert.equal(frame(world.tick), null);
  assert.equal(frame(1080), null);
  assert.equal(storage.get('dd_camera_zoom'), 1);
  assert.equal(storage.get('dd_camera_pan'), 2);
  world.fleetState.phase = 0;
  hints.start(true);
  assert.equal(frame(90), 'zoom');
  world.fleetState.phase = 1;
  assert.equal(frame(95, true), null);
  assert.equal(frame(510), null);
  assert.equal(frame(1100), null);
}

{
  const camera = new Camera2D();
  camera.resize(1280, 720);
  const el = {
    getBoundingClientRect() { return { x: this.className.startsWith('zoom') ? 1014 : 16, width: 250, height: 40 }; },
    style: {}, classList: { add() {} },
  };
  const world = { ships: [], droplet: { x: 0, y: 0 } };
  const show = (key, input, en = false) => showCameraHint(el, key, input, en, world, camera, {}, {});
  for (const [input, zoom, pan] of [['mouse', '鼠标滚轮', '鼠标右键'], ['touch', '双指捏合', '双指拖动']]) {
    assert.ok(show('zoom', input));
    assert.ok(el.textContent.includes(zoom));
    assert.ok(show('pan', input));
    assert.ok(el.textContent.includes(pan));
    for (const key of ['zoom', 'pan']) {
      assert.ok(show(key, input, true));
      assert.ok(el.textContent.includes(key));
    }
  }
  show('zoom', 'mouse');
  const original = el.style.top;
  world.ships.push(camera.screenToWorld(1150, parseInt(original) + 20));
  assert.ok(show('zoom', 'mouse'));
  assert.notEqual(original, el.style.top);
  camera.resize(390, 844);
  camera.resetForWorld(world);
  el.getBoundingClientRect = () => ({ x: 16, width: 86, height: 48 });
  camera.zoom *= 1.55;
  world.ships = createWorld({ playerSide: 'droplet', seed: 'DF-2201' }).ships;
  assert.ok(show('pan', 'touch', true), 'leave room for a hint after pinching to zoom');
  assert.ok(el.className.includes('compact'));
  assert.ok(el.textContent.includes('\n'));
}

{
  const manual = { isAuto: false };
  const auto = { isAuto: true };
  const w = createWorld({ playerSide: 'fleet', seed: 'PREVIEW0' });
  assert.equal(availableBreakoutSlots(w), 3);
  assert.equal(availableBreakoutSlots(w, [manual, auto, manual]), 1);
  assert.equal(availableBreakoutSlots(w, [manual, manual, manual]), 0);
  w.fleetState.endgameClimaxTriggered = true;
  assert.equal(availableBreakoutSlots(w, [manual, manual, manual]), 1);
  assert.equal(availableBreakoutSlots(w, [manual, manual, manual, manual]), 0);
}

for (const side of ['droplet', 'fleet']) {
  for (const en of [false, true]) {
    const t = (zh, english) => en ? english : zh;
    if (side === 'fleet') {
      const ignition = glossaryNotes(t).find(n => n.data?.[0] === 'gold' && n.data[3] === 'gold');
      const boost = pauseNotes(side, t, false).find(n => n.data?.[0] === 'gold' && n.data[3] === 'gold');
      assert.equal(ignition.data[2], BATTLE_CFG.deepSeaIgniteTime + ' s');
      assert.equal(boost.data[2], ignition.data[2]);
    }
    {
      const notes = pauseNotes(side, t, false);
      const order = notes.find(n => n.art === (side === 'fleet' ? 'breakout' : 'strip'));
      assert.match(order.body, /左键|Left-drag/);
      assert.match(notes.find(n => n.art === 'quick').body, /左键|left-click/i);
      assert.match(notes.find(n => n.art === 'pan').body, /右键|Right-drag/);
      assert.doesNotMatch(JSON.stringify(notes), /[+]320/);
    }
  }
}

// The retinal clock and skill labels count down in real seconds in live play and full replays at 1×.
{
  const world = createWorld({ playerSide: 'fleet', seed: 'CLOCK' });
  const opening = { unlockedAt: null };
  const replay = { fleetOpening: opening };
  assert.equal(fleetOpeningRate(null), 1);
  assert.equal(fleetOpeningRate(opening), 1.5);
  assert.equal(fleetLockSeconds(world, null), 15);
  const clock = pauseNotes('fleet', zh => zh, false).find(n => n.art === 'keys' && n.title.includes('开场'));
  assert.deepEqual(clock.data.map(Number), [0, 0.5, 1].map(fraction =>
    fleetLockSeconds({ ...world, tick: world.fleetState.awakeTick * fraction }, opening)));
  for (let tick = 0; tick < 900; tick++) {
    world.tick = tick;
    assert.equal(fleetLockSeconds(world, opening), (900 - tick) / (60 * fleetOpeningRate(opening)));
    assert.equal(Math.ceil(fleetLockSeconds(world, opening)), 10 - Math.floor(tick / 90));
  }
  world.tick = 900;
  assert.equal(fleetLockSeconds(world, opening), 0);
  world.tick = 500;
  world.fleetState.phase = 1;
  assert.equal(fleetLockSeconds(world, opening), 0);
  assert.equal(advanceFleetOpening(replay, world), true);
  assert.equal(fleetOpeningRate(opening), 1);
  assert.equal(fleetLockSeconds(world, replay.fleetOpening), 0);
  world.tick += 164;
  assert.equal(advanceFleetOpening(replay, world), false);
  assert.equal(replay.fleetOpening.unlockedAt, 500);
  world.tick++;
  advanceFleetOpening(replay, world);
  assert.equal(replay.fleetOpening, null);
}

const sizes = [[320, 568], [390, 844], [768, 1024], [844, 390], [1280, 760], [1440, 900], [1920, 1080]];
// Use the actual grade evaluator for every demonstrated gesture, including portrait.
for (const [width, height] of sizes) {
  const w = createWorld({ playerSide: 'fleet', seed: 'PREVIEW0' });
  while (w.tick < 1000) stepWorld(w, updateDropletAI, updateFleetAI);
  const camera = new Camera2D();
  camera.resize(width, height);
  camera.resetForWorld(w);
  const coach = new FleetCoach();
  for (let i = 0; i < 2; i++) {
    assert.ok(dispatchPlayerAction(w, null, 'O', 0, -2400, 3800, 2400));
    assert.equal(w.fleetState.breakoutBoxes.at(-1).grade, 'C');
    coach.order(w, true);
    assert.equal(coach.ready(w), i === 1);
  }
  assert.equal(coach.ready(w), false);
  w.droplet.currentTargetId = -1;
  assert.equal(coach.message(w).key, 'guideDivert');
  w.droplet.currentTargetId = w.fleetState.breakoutBoxes[0].shipIds[0];
  assert.equal(coach.message(w).key, 'guideDecoy');
  const before = structuredClone(w.fleetState.breakoutBoxes);
  const rect = coach.example(w, camera);
  assert.ok(rect, 'Missing valid S example at ' + width);
  assert.deepEqual(w.fleetState.breakoutBoxes, before);
  const {left,top,width:dx,height:dy} = rect;
  assert.ok(Math.hypot(dx,dy) >= 18);
  const a = camera.screenToWorld(left,top);
  const b = camera.screenToWorld(left+dx,top+dy);
  assert.ok(dispatchPlayerAction(w, null, 'O', ...[a.x,a.y,b.x,b.y].map(Math.round)));
  coach.order(w, true);
  assert.equal(coach.notice?.speed, 24);
  assert.equal(coach.accent.type, 'deep_sea_start');
  assert.equal(coach.message(w), null);
  const c = new FleetCoach();
  const boxes = w.fleetState.breakoutBoxes;
  boxes[2].grade = 'C';
  c.order(w,true);
  c.order(w,true);
  assert.equal(c.ready(w), false, 'wait for a free slot');
  boxes.pop();
  assert.ok(c.ready(w));
  w.tick += 300;
  assert.equal(c.message(w), null);
  c.order(w,true);
  assert.equal(c.ready(w),false, 'only once per game');
  const d = new FleetCoach();
  d.order(w,true);
  d.order(w,false);
  d.order(w,true);
  assert.equal(d.ready(w),false, 'a tap breaks the sequence');
  w.fleetState.endgameClimaxTriggered = true;
  d.order(w,true);
  boxes[1].grade = 'S';
  d.order(w,true);
  assert.ok(!d.ready(w) && !d.notice);
}
console.log('PASS fleet coaching on seven layouts, decoy, real S selections, cooldown and last stand');

// At the widest zoom the escape ring must clear both HUD bands, even on a short landscape phone.
for (const [width, height] of [...sizes, [680, 320]]) {
  const camera = new Camera2D();
  camera.resize(width, height);
  const original = camera.hudBottomPad;
  for (const playerSide of ['fleet', 'droplet']) {
    camera.resetForWorld({ playerSide });
    assert.equal(camera.hudBottomPad, original);
    const radius = camera.escapeRadius * camera.minZoom;
    assert.ok(camera.centerY - radius >= camera.hudTopPad, `Top HUD overlaps at ${width}×${height}`);
    assert.ok(camera.centerY + radius <= height - camera.hudBottomPad, `Bottom HUD overlaps at ${width}×${height}`);
  }
}

for (const playerSide of ['droplet', 'fleet']) {
  const fleet = playerSide === 'fleet';
  for (const seed of ['GUIDE0', 'GUIDE1', 'GUIDE2']) {
    const world = createWorld({ playerSide, seed });
    if (fleet) {
      while (!world.fleetState.phase && world.tick < 910) stepWorld(world, updateDropletAI, updateFleetAI);
      assert.ok(world.fleetState.phase);
    }
    for (const [width, height] of sizes) {
      const camera = new Camera2D();
      camera.resize(width, height);
      camera.resetForWorld(world);
      const rect = guideRect(world, camera);
      assert.ok(rect, [playerSide, seed, width]);
      const [x, y, w, h] = [rect.left, rect.top, rect.width, rect.height].map(Math.round);
      assert.ok(Math.hypot(w, h) >= 18);
      const a = camera.screenToWorld(x, y);
      const b = camera.screenToWorld(x + w, y + h);
      const evaluate = fleet ? evaluateBreakoutBox : evaluateKillBox;
      const result = evaluate(world, ...[a.x, a.y, b.x, b.y].map(Math.round));
      assert.ok(result.count > 0 && (!fleet || result.count <= 12), [playerSide, seed, width, result.count]);
    }
  }
}

// Follow the moving examples in a real match. Read-only guide queries must not
// change box centers in the simulation or count extra first-drag conversions.
for (const [width, height] of sizes) {
  const w = createWorld({ playerSide: 'fleet', seed: 'PREVIEW0' });
  while (!w.fleetState.phase && w.tick < 910) stepWorld(w, updateDropletAI, updateFleetAI);
  const camera = new Camera2D();
  camera.resize(width, height);
  camera.resetForWorld(w);
  const events = [];
  const guide = openingGuide('fleet', { getStorage() {} }, e => events.push(e.key));
  for (const n of [1, 2, 3]) {
    const before = structuredClone(w.fleetState.breakoutBoxes);
    const tip = guide.message(w);
    if (n === 1) assert.equal(tip.key, 'guideFleet');
    else assert.deepEqual(tip, { key: 'guideSplit', vars: { n } });
    const rect = guideRect(w, camera, guide.anchor, false, guide.groups);
    assert.deepEqual(w.fleetState.breakoutBoxes, before);
    guide.anchor = rect.anchor;
    const [x, y, dx, dy] = [rect.left, rect.top, rect.width, rect.height].map(Math.round);
    const a = camera.screenToWorld(x, y);
    const b = camera.screenToWorld(x + dx, y + dy);
    assert.ok(dispatchPlayerAction(w, null, 'O', a.x, a.y, b.x, b.y));
    const group = w.fleetState.breakoutBoxes.at(-1);
    for (const other of guide.groups || []) {
      assert.ok(Math.hypot(group.cx - other.cx, group.cy - other.cy) > 500);
    }
    assert.equal(guide.nextBox(w.tick), n < 3);
    if (n < 3) {
      assert.equal(guide.anchor, null);
      guide.mark('empty');
      for (let i = 0; i < 45; i++) stepWorld(w, updateDropletAI, updateFleetAI);
    }
  }
  assert.equal(guide.message(w), null);
  assert.equal(w.fleetState.maxManualBoxes, 3);
  // A held selection must not reserve a slot or require another pointer move.
  const target = w.ships.find(s => s.state === ShipState.ARRAY_IDLE || s.state === ShipState.MANEUVER);
  const coords = [target.x - 60, target.y - 60, target.x + 60, target.y + 60];
  const snapshot = structuredClone(w.fleetState.breakoutBoxes);
  assert.equal(availableBreakoutSlots(w), 0);
  assert.equal(dispatchPlayerAction(w, null, 'O', ...coords), false);
  assert.equal(availableBreakoutSlots(w), 0);
  assert.deepEqual(w.fleetState.breakoutBoxes, snapshot);
  for (const state of [ShipState.DESTROYED, ShipState.AHEAD_FOUR]) {
    for (const id of snapshot[0].shipIds) w.ships[id].state = state;
    assert.equal(availableBreakoutSlots(w), 1);
  }
  assert.deepEqual(w.fleetState.breakoutBoxes, snapshot);
  assert.ok(dispatchPlayerAction(w, null, 'O', ...coords));
  assert.equal(availableBreakoutSlots(w), 0);
  assert.deepEqual(events, ['box:f:shown', 'box:f:under10']);
}
{
  const w = { tick: 900, ships: [{state: ShipState.DEEP_SEA_PREP, x: 0, y: 0}],
    fleetState: { phase: 1, breakoutBoxes: [{shipIds: [0]}, {shipIds: [0], isAuto: true}] } };
  const guide = openingGuide('fleet', { getStorage() {} }, () => {});
  guide.message(w);
  guide.nextBox(w.tick);
  assert.equal(guide.message(w).vars.n, 2, 'automatic groups are replaceable');
  w.tick += 360;
  assert.equal(guide.message(w), null, 'do not keep prompting');
  w.tick = 920;
  for (const state of [ShipState.DESTROYED, ShipState.AHEAD_FOUR]) {
    w.ships[0].state = state;
    assert.equal(guide.message(w), null, 'no group left to coordinate with');
  }
}
// Target the first guided hunt only. A tap follow-up and skill follow-up share
// one slot. Neither the reminder nor missed drags shift the time denominator.
{
  const events = [];
  const guide = () => openingGuide('droplet', { getStorage() {} }, e => events.push(e.key));
  const g = guide();
  assert.equal(g.message({tick:1}).key, 'guideDrag');
  g.taps = 4;
  assert.equal(g.message({tick:481}), null);
  g.hint('guideEmpty', 490);
  g.taps++;
  assert.equal(g.message({tick:639}).key, 'guideEmpty');
  assert.equal(g.message({tick:640}).key, 'guideTapRow');
  g.usedSkill = true;
  assert.equal(g.message({tick:939}).key, 'guideTapRow');
  assert.equal(g.message({tick:940}), null);
  g.taps++;
  assert.equal(g.message({tick:1200}), null);
  assert.equal(g.nextBox(1210), false);
  assert.deepEqual(events, ['box:d:shown','box:d:tapHint','box:d:tapBox','box:d:under30']);
  const early = guide();
  early.taps = 5;
  early.message({tick:4});
  assert.equal(early.message({tick:483}).key, 'guideDrag');
  assert.equal(early.message({tick:484}).key, 'guideTapRow');
  const skill = guide();
  skill.message({tick:1});
  skill.usedSkill = true;
  assert.equal(skill.message({tick:601}).key, 'guideDrag');
  skill.taps = 8;
  assert.equal(skill.message({tick:841}), null);
  const manual = new FirstGuide('droplet');
  manual.taps = 5;
  assert.equal(manual.message({tick:1000}).key, 'guideDrag');
}

{
  const hunt = new HuntFeedback();
  const w = {tick:10, droplet:{}};
  const drag = (grade, speedMult) => {
    w.droplet.activeBox = {grade, speedMult, initialCount:20};
    hunt.drag(w);
    return hunt.notice;
  };
  const first = drag('C', .9);
  assert.equal(first.speed, 0);
  assert.equal(drag('B', 1), first);
  const fast = drag('A', 1.12);
  assert.equal(fast.speed, 12);
  assert.equal(drag('S', 1.24), fast);
  hunt.clear({amount:6}, 20);
  hunt.clear({clearedBox: {...w.droplet.activeBox}, restored:14}, 21);
  assert.equal(hunt.notice, fast, 'only the actual drag can earn this notice');
  const next = new HuntFeedback();
  next.drag(w, {grade:'S', count:18});
  assert.equal(next.notice.queued, true);
  assert.equal(next.notice.speed, 0);
  next.drag(w);
  assert.equal(next.notice.speed, 24);
}

// Real rewards, including energy capped by the tank. No fake full refunds.
for (const energy of [0, 95, 100]) {
  const w = createWorld({ seed:'DF-2201', playerSide:'droplet' });
  const h = new HuntFeedback();
  assert.ok(dispatchPlayerAction(w, null, 'B', -350,-35,350,35));
  h.drag(w);
  assert.equal(h.notice.speed, 30);
  for (let i=0; i<600 && !h.rewarded; i++) {
    w.droplet.energy = energy;
    stepWorld(w);
    for (const e of w.events) if (e.type === 'energy_gain') h.clear(e, w.tick);
    w.events.length = 0;
  }
  assert.ok(h.rewarded);
  assert.equal(h.notice.gain, energy === 0 ? 14 : energy === 95 ? 4.9 : 0);
  const end = h.notice;
  h.clear({clearedBox:h.active, restored:14}, w.tick+1);
  assert.equal(end, h.notice);
}
console.log('PASS tap reminders, first hunt, queue, speed and capped clear feedback');
{
  const saved = new Map([['dd_onboarding_done_droplet', true]]);
  const store = { getStorage: key => saved.get(key), setStorage: (key, val) => saved.set(key,val),
    getViewport: () => ({ isTouch: false }) };
  const events = [];
  const auto = side => openingGuide(side, store, e => events.push(e));
  assert.equal(auto('droplet'), null);
  const g = auto('fleet');
  const w = { tick: 0, fleetState: { phase: 0 } };
  assert.equal(g.message(w), null);
  assert.equal(events.length, 0);
  assert.ok(!saved.has('dd_box_fleet'));
  w.tick = 900;
  w.fleetState.phase = 1;
  assert.equal(g.message(w).key, 'guideFleet');
  assert.ok(!saved.has('dd_box_fleet'));
  g.mark('empty');
  g.mark('empty');
  w.tick += 480;
  assert.equal(g.message(w), null);
  g.usedSkill = true;
  assert.equal(g.message(w), null);
  w.tick += 120;
  assert.equal(g.message(w).key, 'guideFleet');
  w.tick += 240;
  assert.equal(g.message(w), null);
  assert.deepEqual(events.map(e => e.key), ['box:f:shown','box:f:empty']);
  assert.equal(events[0].minute, events[1].minute);
  for (let i = 0; i < 5; i++) {
    const retry = auto('fleet');
    assert.equal(retry.message(w).key, 'guideFleet');
    retry.mark('busy');
  }
  assert.ok(!saved.has('dd_box_fleet'), 'exposure and rejected orders never complete the guide');
  saved.delete('dd_onboarding_done_droplet');
  assert.equal(auto('droplet').message(w).key, 'guideDrag');
  rememberBox('droplet', store);
  assert.equal(auto('droplet'), null, 'success or dismissal ends the automatic hints');
  assert.ok(auto('fleet'), 'each faction is independent');
  // Reload the module to simulate a fresh page without the in-memory fallback.
  const fresh = await import('../src/ui/firstGuide.js?reload');
  assert.equal(fresh.openingGuide('droplet', store), null);
  for (const oldValue of [true, 1, 2]) {
    saved.set('dd_box_fleet', oldValue);
    assert.ok(fresh.openingGuide('fleet', store), 'previous preview values only indicated exposure');
  }
  const blocked = { ...store, getStorage() {}, setStorage() {} };
  for (let i = 0; i < 4; i++) fresh.openingGuide('fleet', blocked, () => {}).message(w);
  fresh.rememberBox('fleet', blocked);
  assert.equal(fresh.openingGuide('fleet', blocked), null);
}
const guide = new FirstGuide('droplet');
const world = createWorld({ seed: 'GUIDE', playerSide: 'droplet' });
assert.equal(guide.message(world).key, 'guideDrag');
guide.onBox(0);
assert.equal(guide.message(world), null);
for (const [state, key] of [
  [ShipState.DEEP_SEA_PREP, 'guideBlue'],
  [ShipState.DEEP_SEA_READY, 'guideYellow'],
  [ShipState.AHEAD_FOUR, 'guideRed'],
]) {
  Object.assign(world.ships[0], { state, prepProgress: 0.5 });
  world.tick += 250;
  assert.equal(guide.message(world).key, key);
  world.tick += 250;
  assert.equal(guide.message(world), null);
}
assert.equal(dispatchPlayerAction(world, null, 'D'), false);
assert.equal(skillFailure(world, 'D').key, 'guideEnergy');
assert.equal(dispatchPlayerAction(world, null, 'F'), true);
assert.equal(dispatchPlayerAction(world, null, 'F'), false);
assert.equal(skillFailure(world, 'F').key, 'guideCooldown');

const fleet = createWorld({ seed: 'GUIDE', playerSide: 'fleet' });
const fleetGuide = new FirstGuide('fleet');
assert.equal(fleetGuide.message(fleet).key, 'guideWatch');
assert.equal(skillFailure(fleet, 'R').key, 'guideLocked');
fleet.fleetState.phase = 1;
assert.equal(fleetGuide.message(fleet).key, 'guideFleet');
assert.equal(dispatchPlayerAction(fleet, null, 'R'), false);
assert.equal(skillFailure(fleet, 'R').key, 'guideNoBox');
fleetGuide.onBox(0);
assert.equal(fleetGuide.message(fleet).key, 'guideLaunch');
fleet.tick += 241;
assert.equal(fleetGuide.message(fleet).key, 'guideBoost');
console.log('PASS optional guidance: 42 projected selections, per-side tips, skill feedback');

// Each route uses one real 60 Hz world from the first drag to the result.
// Compare the uninterrupted demonstrations and stress the trigger windows
// with a few extra simulation ticks in the gesture cases.
function walkPrelude(battle) {
  const w = battle.world;
  const side = w.playerSide;
  const first = trainingStep(side, 0).firstAction;
  assert.equal(w.tick, 0);
  if (side === 'fleet') {
    const arrival = trainingStep(side, 1);
    assert.equal(arrival.id, 'arrival');
    assert.equal(arrival.pace, 2);
    assert.equal(w.fleetState.phase, 0);
    assert.ok(!issueTrainingOrder(battle, trainingStep(side, first)));
    assert.ok(!dispatchPlayerAction(w, null, 'H'));
    assert.ok(!dispatchPlayerAction(w, null, 'O', -200, -150, 200, 150));
    for (let frames = 0; frames < 1200; frames++) {
      if (advanceTraining(battle, arrival)) break;
      assert.equal(w.fleetState.phase, 0);
      assert.equal(w.fleetState.illuminatedTimer, 0);
      assert.equal(battle.targets.length, 0);
      w.events.length = 0;
    }
    assert.equal(w.tick, w.fleetState.awakeTick);
    assert.equal(w.tick, 900);
    assert.equal(w.fleetState.phase, 1);
    assert.ok(w.stats.destroyed > 0 && w.droplet.trail.length > 1);
    assert.equal(battle.targets.length, 20);
  }
  const before = [w.tick, w.stats.destroyed, w.droplet.x, w.droplet.y];
  const lessonIds = [];
  for (let i = side === 'fleet' ? 2 : 1; i < first; i++) {
    const step = trainingStep(side, i);
    assert.ok(step.tour);
    lessonIds.push(step.id);
    assert.ok(!issueTrainingOrder(battle, step));
    assert.ok(!advanceTraining(battle, step));
  }
  assert.deepEqual(lessonIds, ['status', 'skills', 'optics', 'map', 'zoom', 'pan']);
  assert.deepEqual([w.tick, w.stats.destroyed, w.droplet.x, w.droplet.y], before);
  return first;
}

const originalConfig = JSON.stringify(BATTLE_CFG);
const demoSeconds = { droplet: [], fleet: [] };
for (const side of ['droplet', 'fleet']) {
  const fleet = side === 'fleet';
  const quick = trainingStep(side, 0, true);
  const full = trainingStep(side, 0);
  const ids = Array.from({ length: quick.total }, (_, i) => trainingStep(side, i, true).id);
  assert.equal(quick.total, full.total - 6);
  assert.deepEqual(ids, fleet
    ? ['intro', 'arrival', 'diversion', 'breakout', 'boost', 'brake', 'cloud', 'rescue', 'finish']
    : ['intro', 'row', 'dragon', 'flare', 'chase', 'dash', 'return', 'finish']);
  const spawn = createWorld({ playerSide: side, seed: 'TUT-01' });
  for (const [i, size] of [...sizes, null].entries()) {
    const battle = createTrainingBattle(side);
    const { world: w } = battle;
    assert.equal(w.ships.length, spawn.ships.length);
    assert.equal(w.fleetState.energy, 50);
    assert.equal(w.droplet.energy, spawn.droplet.energy);
    assert.equal(w.cfg.energyRegenPerSec, spawn.cfg.energyRegenPerSec);
    for (const ship of w.ships) {
      const original = spawn.ships[ship.id];
      assert.ok(ship.x === original.x && ship.y === original.y, 'Training moved ship ' + ship.id);
    }
    const events = new Set();
    const camera = new Camera2D();
    const [width, height] = size || sizes[0];
    camera.resize(width, height);
    frameTrainingBattle(camera, w);
    const top = height < 480 ? 170 : 220;
    const bottom = height < 480 ? height : height - 100;
    frameTrainingOverview(camera, top, bottom);
    camera.update(w, 2, w.rng.fx);
    const center = camera.worldToScreen(0, 0);
    const radius = w.cfg.escapeRadius * camera.zoom;
    assert.ok(center.y - radius >= top && center.y + radius <= bottom && 2 * radius <= width);
    frameTrainingBattle(camera, w);
    const inView = r => {
      assert.ok(r.left > 0 && r.left + r.width < width, [side, width]);
      assert.ok(r.top > 110 && r.top + r.height < height - 80, [side, height]);
    };
    assert.notEqual(w.cfg, BATTLE_CFG);
    let targets;
    const first = walkPrelude(battle);
    for (let index = first; index < full.total - 1; index++) {
      const step = trainingStep(side, index);
      let coords;
      if (step.box) frameTrainingBattle(camera, w);
      if (step.box && size) {
        const r = step.id !== 'row' ? trainingGroupRect(battle.targets, camera, true) : guideRect(w, camera, null, true);
        inView(r);
        assert.ok(Math.hypot(r.width, r.height) >= 18);
        assert.equal(trainingBoxSelection(battle, step, [1900, 1900, 2000, 2000]).error, 'guideEmpty');
        const wrong = fleet ? [-200, -150, 200, 150] : [-1000, -710, 1000, -570];
        assert.ok(trainingBoxSelection(battle, step, wrong).error);
        const a = camera.screenToWorld(Math.round(r.left), Math.round(r.top));
        const b = camera.screenToWorld(Math.round(r.left + r.width), Math.round(r.top + r.height));
        const drag = i % 2 ? [b.x, b.y, a.x, a.y] : [a.x, a.y, b.x, b.y];
        const rounded = drag.map(Math.round);
        if (step.id === 'row') {
          const opening = evaluateKillBox(w, ...rounded);
          assert.ok(opening.minX < 0 && opening.maxX > 0 && opening.minY < 0 && opening.maxY > 0);
          assert.ok(Math.max(r.width, r.height) >= 76 && Math.min(r.width, r.height) >= 18);
          assert.equal(opening.gradeKey, 'gradeS_strip');
          assert.equal(trainingBoxSelection(battle, step, [-12, -18, 12, 18]).error, 'trainStrip');
          assert.equal(trainingBoxSelection(battle, step, [630, -285, 1070, -235]).error, 'trainAim');
        }
        if (step.id === 'chase' || step.id === 'return') {
          assert.equal(trainingBoxSelection(battle, step, [-2000, -1000, 2000, 1000]).error, 'trainTight');
        }
        if (step.id === 'breakout') {
          const [a, , , b] = battle.targets;
          assert.deepEqual(trainingBoxSelection(battle, step, [a.x, a.y, b.x, b.y]),
            { error: 'trainMiss', vars: { n: 1 } });
        }
        const selection = trainingBoxSelection(battle, step, step.id !== 'row' ? snapTrainingDrag(battle.targets, camera.zoom, rounded) : rounded);
        assert.ok(selection.coords, [side, width, selection.error]);
        coords = selection.coords;
        if (fleet) {
          const near = camera.screenToWorld(r.left - 6, r.top - 5);
          const cropped = snapTrainingDrag(battle.targets, camera.zoom, [b.x, b.y, near.x, near.y]);
          assert.deepEqual(cropped, selection.coords);
          assert.deepEqual(snapTrainingDrag(battle.targets, camera.zoom, wrong), wrong);
        }
      }
      if (step.id === 'diversion' && i === 1) {
        const [a, b] = [w.ships[0], w.ships[302]];
        coords = trainingBoxSelection(battle, step, [a.x, a.y, b.x, b.y].map(Math.round)).coords;
        assert.ok(coords);
        assert.equal(evaluateBreakoutBox(w, ...coords).count, 12);
      }
      if (step.button && size) {
        for (let k = 0; k < [0, 6, 12][i % 3]; k++) stepWorld(w);
      }
      const decoys = step.id === 'boost'
        ? w.ships.filter(s => s.state === ShipState.DEEP_SEA_PREP && !battle.targets.includes(s)) : [];
      const decoyPrep = decoys.map(s => s.prepProgress);
      const prep = battle.targets.map(s => s.prepProgress);
      if (step.id === 'flare') assert.equal(battle.targets[0].state, ShipState.DEEP_SEA_READY);
      if (step.id === 'dash') assert.equal(battle.targets[0].state, ShipState.AHEAD_FOUR);
      const { tick, stats, droplet } = w;
      const before = [tick, stats.destroyed, droplet.x, droplet.y];
      // No coordinates exercises the same automatic demonstration as "Show me".
      assert.equal(issueTrainingOrder(battle, step, coords), true, [side, step.id, width]);
      assert.deepEqual([w.tick, w.stats.destroyed, w.droplet.x, w.droplet.y], before);
      if (step.id === 'flare') {
        assert.equal(battle.targets[0].prepProgress, 0.86);
        assert.ok(targets.filter(s => s.state !== ShipState.DESTROYED).every(s =>
          s.state === ShipState.DEEP_SEA_PREP && s.deepSeaStallTimer > 0));
      }
      if (step.id === 'boost') {
        const cast = w.events.find(e => e.type === 'overpressure_cast');
        assert.ok(decoys.length && cast && cast.count === 5 + decoys.length && cast.cleansed === 0);
        assert.ok(decoys.every((s, j) => s.prepProgress > decoyPrep[j]));
        const boost = cast.isCrit ? 0.44 : 0.28;
        assert.ok(targets.every((s, j) => Math.abs(s.prepProgress - prep[j] - boost) < 1e-6));
      }
      if (step.id === 'rescue') {
        assert.equal(droplet.snapDash.active, false);
        assert.ok(battle.targets.some(s => s.id === w.fleetState.lastBrake.shipId));
      }
      if (step.id === 'brake') {
        assert.ok(w.fleetState.energy < 5 && !battle.supplied);
        assert.equal(w.fleetState.energyRegenPerSec, spawn.fleetState.energyRegenPerSec);
        const salvo = w.events.find(e => e.type === 'focus_pin_salvo');
        assert.equal(salvo.beams.length, 16);
        assert.ok(droplet.slowTimer > 0 && droplet.slowFactor < 1);
      }
      let advanced = false;
      let frames = 0;
      let seconds = 0;
      let inFlight = false;
      for (; frames < 600 && !advanced; frames++) {
        seconds += 1 / (60 * step.pace);
        advanced = advanceTraining(battle, step);
        if (step.id === 'cloud') {
          const escaped = targets.filter(s => s.state === ShipState.ESCAPED && !s.overGDead).length;
          assert.equal(trainingResult(battle).count, escaped);
          assert.equal(escaped, 0);
          if (!escaped && targets.every(s => s.state === ShipState.AHEAD_FOUR)) inFlight = true;
        }
        if (step.id === 'rescue') assert.equal(advanced, trainingResult(battle).count === 5);
        for (const event of w.events) events.add(event.type);
        w.events.length = 0;
      }
      assert.ok(advanced && !battle.interrupted, [side, step.id, width, 'stuck']);
      if (!size) demoSeconds[side].push(seconds + (step.lastAction ? LESSON_RESULT_SECONDS : LESSON_PAUSE_SECONDS));
      if (step.id === 'cloud') {
        assert.ok(inFlight);
        const cast = w.telemetryHistory.find(e => ['evFleetCloudCage', 'evFleetCritCage'].includes(e.key));
        const impacts = w.telemetryHistory.filter(e => e.key === 'evFleetCloudHit');
        assert.equal(impacts.length, 1);
        assert.ok(cast && impacts[0].tick > cast.tick);
        assert.equal(impacts[0].vars.dur, cast.key === 'evFleetCritCage' ? 5 : 4);
        assert.deepEqual(computeMatchSummary(w).fleetOrders, { maxBoxes: 2, clouds: 1, covered: 1 });
        assert.ok(battle.signalTick && w.tick > battle.signalTick);
        assert.ok(droplet.snapDash.active);
      }
      if (step.id === 'rescue') {
        assert.ok(w.fleetState.lastBrake.savedTick <= w.tick);
        assert.ok(!droplet.snapDash?.active);
      }
      assert.equal(battle.world, w);
      assert.ok(w.tick > tick && stats.destroyed >= before[1]);
      if (step.id === 'row') {
        assert.ok(w.tick - tick >= 270 && stats.destroyed > 0);
        assert.equal(battle.targets.length, 0);
        assert.ok(!events.has('fleet_global_order'));
      }
      if (step.id === 'dragon') {
        assert.ok(events.has('fleet_global_order'));
        const moving = w.ships.filter(s => s.state === ShipState.MANEUVER);
        // Ships on both flanks should have dispersed by the first blue-ring prompt.
        assert.ok(moving.some(s => s.x < spawn.ships[s.id].x - 10));
        assert.ok(moving.some(s => s.x > spawn.ships[s.id].x + 10));
        targets = battle.objective;
        assert.equal(targets.length, 5);
        assert.ok(targets.some(s => s.state === ShipState.DESTROYED));
        assert.ok(targets.some(s => s.state === ShipState.DEEP_SEA_PREP && s.x < 0));
        assert.ok(battle.targets[0].x > 0 && battle.targets[0].state === ShipState.DEEP_SEA_READY);
      }
      if (step.id === 'diversion') {
        const [decoy] = w.fleetState.breakoutBoxes;
        assert.equal(decoy.shipIds.length, i === 1 ? 12 : 20);
        assert.equal(battle.targets.length, 5);
        assert.ok(droplet.y < before[3] && droplet.x < 0);
        assert.ok(battle.targets.every(s => s.x > 0 && !decoy.shipIds.includes(s.id)));
      }
      if (step.id === 'breakout') {
        targets = battle.targets;
        assert.equal(targets.length, 5);
        const { matrixRows, matrixCols } = w.cfg;
        const { col, row } = targets[0];
        assert.ok(col === 0 || col === matrixCols - 1);
        assert.ok(row === 0 || row === matrixRows - targets.length);
        assert.ok(targets.every((s, index) => s === w.ships[s.id] && s.col === col && s.row === row + index));
        assert.deepEqual(new Set(w.fleetState.breakoutBoxes.at(-1).shipIds), new Set(targets.map(s => s.id)));
        assert.equal(w.fleetState.breakoutBoxes.length, 2);
        assert.ok(w.fleetState.breakoutBoxes[0].aliveCount > 0);
        inView(trainingGroupRect(targets, camera));
        assert.ok(targets.every(s => s.state === ShipState.DEEP_SEA_PREP && !s.deepSeaStallTimer &&
          s.prepProgress >= 0.06 && s.prepProgress < 0.5));
      }
      if (step.id === 'flare') {
        // Switch only when the nearby pass is complete and one real countdown is urgent.
        const runner = targets.at(-1);
        assert.ok(runner.state === ShipState.DEEP_SEA_READY && runner.readyCountdown > 0 && runner.readyCountdown <= 0.7);
        assert.equal(trainingResult(battle).count, 2);
        assert.ok(targets.slice(0, 2).every(s => s.state === ShipState.DEEP_SEA_PREP && s.deepSeaStallTimer === 0));
      }
      if (step.id === 'chase') {
        assert.equal(targets.at(-1).readyCountdown, 0);
        assert.equal(targets.at(-1).state, ShipState.AHEAD_FOUR);
        assert.equal(droplet.currentTargetId, targets.at(-1).id);
      }
      if (step.id === 'dash') {
        assert.equal(targets.at(-1).state, ShipState.DESTROYED);
        assert.equal(battle.targets.length, 2);
        assert.ok(battle.targets.every(s => s.x < 0));
      }
      if (step.id === 'boost' || step.id === 'brake') {
        const distance = Math.min(...targets.map(s => Math.hypot(s.x - droplet.x, s.y - droplet.y)));
        if (step.id === 'boost') {
          assert.ok(distance > 600 && distance <= 650, 'Q should follow a visible approach');
        } else {
          assert.ok(battle.supplied && w.fleetState.energy >= 50 && w.fleetState.energy < 60);
          if (!size) assert.ok(Math.abs(w.fleetState.energy - 56.755) < 0.001);
          assert.ok(distance > 350 && distance <= 400, 'Space should be prompted near the group');
          assert.ok(targets.every(s => s.state === ShipState.DEEP_SEA_READY && s.readyCountdown > 1));
        }
      }
    }
    assert.equal(trainingStep(side, full.total - 1).id, 'finish');
    assert.equal(battle.objective || battle.targets, targets);
    assert.deepEqual(trainingResult(battle), { count: 5, total: 5 });
    assert.ok(events.has(fleet ? 'kamikaze_impact' : 'dragon_overheat'));
  }
}
assert.ok(LESSON_PAUSE_SECONDS >= 0.5);
for (const side of ['fleet', 'droplet']) {
  const intro = trainingStep(side, 0);
  const fleet = side === 'fleet';
  assert.match(lessonCopy(intro, side, 'zh', 'mouse').body, fleet ? /自行疏散.*分组/ : /自动猎杀.*加速/);
  assert.match(lessonCopy(intro, side, 'en', 'touch').body, fleet ? /scatter on their own.*Save more/ : /hunts on its own.*faster/);
  for (let i = 0; i < trainingStep(side, 0).total; i++) {
    const step = trainingStep(side, i);
    for (const lang of ['zh', 'en']) {
      for (const input of ['mouse', 'touch']) {
        const { task, action } = lessonCopy(step, side, lang, input);
        if (action) assert.ok(task?.includes(action), [step.id, lang, input, action]);
        else assert.ok(!step.code, step.id);
      }
    }
  }
  const first = trainingStep(side, trainingStep(side, 0).firstAction);
  assert.match(lessonCopy(first, side, 'zh', 'mouse').task, /左键/);
  assert.match(lessonCopy(first, side, 'en', 'mouse').task, /left mouse button/);
  const touch = lessonCopy(first, side, 'zh', 'touch');
  assert.match(touch.task, /单指/);
  assert.doesNotMatch([touch.q, touch.e, touch.space].join(''), /Q|E|Space/);
}
// Both drills hold for decisions. The pulse lets the near pass finish,
// while the last fleet action must allow for the whole trip to the rim.
for (const side of ['droplet', 'fleet']) {
  const bounds = side === 'fleet'
    ? [[1.5, 2.2], [2.4, 3], [3.5, 5], [3.5, 5], [5, 8], [3, 5]]
    : [[4, 5.5], [5, 7], [3.5, 5], [2, 2.5], [2.5, 3.5], [5, 8]];
  for (const [i, [min, max]] of bounds.entries()) {
    const seconds = demoSeconds[side][i];
    assert.ok(seconds >= min && seconds <= max, [side, i, seconds]);
  }
}

// A valid wide strip may not pay its clear bonus before Dragon. The original
// pause would freeze this run at 25.85 energy, short of the 30 needed to Snap.
const wide = createTrainingBattle('droplet');
for (let i = 1; i <= 6; i++) {
  const step = trainingStep('droplet', i, true);
  const coords = i === 1 ? trainingBoxSelection(wide, step, [-775, -211, 15, -1]).coords : undefined;
  if (i === 1) assert.ok(coords);
  if (step.id === 'dash') assert.ok(wide.world.droplet.energy >= wide.world.cfg.skillCostSnap);
  assert.ok(issueTrainingOrder(wide, step, coords));
  while (!advanceTraining(wide, step)) wide.world.events.length = 0;
  assert.ok(!wide.interrupted);
}
assert.equal(trainingResult(wide).count, 5);

// An unexpected loss of the group cannot hang automatic playback.
const lost = createTrainingBattle('fleet');
const firstBox = trainingStep('fleet', walkPrelude(lost));
assert.ok(issueTrainingOrder(lost, firstBox));
while (!advanceTraining(lost, firstBox)) lost.world.events.length = 0;
const breakout = trainingStep('fleet', firstBox.index + 1);
assert.ok(issueTrainingOrder(lost, breakout));
lost.targets[0].state = ShipState.DESTROYED;
for (let i = 0; i < 600 && !advanceTraining(lost, breakout); i++) lost.world.events.length = 0;
assert.ok(lost.interrupted);
assert.equal(JSON.stringify(BATTLE_CFG), originalConfig);
console.log('PASS continuous training: both sides, 7 layouts and automatic demonstrations');
