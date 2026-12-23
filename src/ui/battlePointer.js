import { evaluateKillBox, evaluateBreakoutBox } from '../core/world.js';
import { snapTrainingDrag } from './training.js';

// Mouse and touch share the same camera, minimap and command gestures.
export function bindBattlePointer({
  app,
  canvas,
  camera,
  renderer,
  audio,
  settings,
  onLessonCameraMove,
  learnCamera,
  guideFeedback,
  tapSelection,
  dragBox,
  lockedDrag,
}) {
  let pinchStart;
  const isTrackpad = () => Boolean(settings?.trackpadMode);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const clearHover = () => { app.uiState.shipHover = null; };
  function resetDrag() {
    app.pointer.down = app.pointer.minimapPan = app.pointer.panning = false;
    app.pointer.orderMode = app.pointer.shiftKey = false;
    canvas.style.cursor = 'default';
  }

  function updateHover(e) {
    if (e.pointerType !== 'mouse' || e.buttons || app.obActive || app.screen !== 'playing') return;
    // Keep screen coordinates so moving ships and zoom track a stationary mouse.
    app.uiState.shipHover = { x: e.clientX, y: e.clientY };
  }

  canvas.addEventListener('pointerleave', clearHover);
  canvas.addEventListener('pointercancel', clearHover);
  canvas.addEventListener('pointerdown', (e) => {
    clearHover();
    audio.unlock();
    if (app.screen !== 'playing' || !app.world) return;

    if (e.pointerType === 'touch') {
      app.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const lights = app.obActive || app.replayPlayer.active ? null : app.uiState.fiveLights;
      if (lights && app.activeTouches.size === 1 && lights.press(e)) return;
      if (app.activeTouches.size >= 2) {
        lights?.cancel();
        // Switch smoothly into 2-finger pinch zoom & map pan (cancel any in-progress box drag)
        app.pointer.down = false;
        app.uiState.previewBox = null;
        app.uiState.fleetDrag = null;
        app.uiState.fleetBreakoutPreview = null;
        const pts = [...app.activeTouches.values()];
        app.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        app.lastPinchCenter = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
        pinchStart = { ...app.lastPinchCenter, dist: app.lastPinchDist, zoom: camera.targetZoom };
        return;
      }
    }

    // Warcraft III-Style RTS Minimap Interaction (Left-Click/Drag Pan Camera; Right-Click Direct Strike/Scatter!)
    if (renderer.hitTestMinimap(e.clientX, e.clientY, camera, app.uiState)) {
      const mWorld = renderer.minimapScreenToWorld(e.clientX, e.clientY, camera, app.world);
      if (app.obActive && e.button === 2) return;
      if (e.button === 2 && !app.replayPlayer.active) {
        if (app.playerSide === 'droplet') {
          tapSelection('Q', mWorld.x, mWorld.y);
          renderer.addMinimapPing(mWorld.x, mWorld.y, '#e8e5de');
        } else if (app.world.fleetState.phase > 0) {
          tapSelection('O', mWorld.x - 135, mWorld.y - 115, mWorld.x + 135, mWorld.y + 115);
          renderer.addMinimapPing(mWorld.x, mWorld.y, '#e8e5de');
        }
        return;
      }
      app.pointer.down = true;
      app.pointer.minimapPan = true;
      if (app.obActive && e.buttons) canvas.setPointerCapture(e.pointerId);
      onLessonCameraMove();
      app.pointer.button = e.button;
      app.pointer.isTouch = e.pointerType === 'touch';
      camera.panToWorld(mWorld.x, mWorld.y, true);
      if (app.replayPlayer.active) app.replayPlayer.followDroplet = false;
      canvas.style.cursor = 'crosshair';
      return;
    }

    const wPos = camera.screenToWorld(e.clientX, e.clientY);
    const isTouch = e.pointerType === 'touch';
    const trackpad = !isTouch && isTrackpad();
    // Camera controls remain live when the simulation is waiting for a lesson action.
    const pan = !isTouch && (trackpad ? (e.button === 2 || e.button === 1 || (e.button === 0 && e.altKey)) : (e.button === 0 || e.button === 1));
    const isOrderBtn = isTouch || (trackpad ? (e.button === 0 && !e.altKey) : e.button === 2);
    if (app.obActive && !pan && (app.obMode !== 'practice' || !app.obStep.box)) return;
    if (app.obActive && e.buttons) canvas.setPointerCapture(e.pointerId);
    app.pointer.down = true;
    app.pointer.minimapPan = false;
    app.pointer.button = e.button;
    app.pointer.isTouch = isTouch;
    app.pointer.orderMode = isOrderBtn;
    app.pointer.startX = e.clientX;
    app.pointer.startY = e.clientY;
    app.pointer.lastX = e.clientX;
    app.pointer.lastY = e.clientY;
    app.pointer.worldStart = wPos;
    app.pointer.worldCurr = wPos;
    app.pointer.panning = false;
    app.pointer.shiftKey = Boolean(e.shiftKey);

    // During War Replay, dragging freely pans the cinema camera without altering recorded commands!
    if (app.replayPlayer.active) {
      app.pointer.panning = true;
      app.replayPlayer.followDroplet = false;
      canvas.style.cursor = 'grabbing';
      return;
    }

    if (app.playerSide === 'droplet') {
      if (isOrderBtn) {
        app.uiState.previewIsQueue = Boolean(e.shiftKey);
        app.uiState.previewBox = evaluateKillBox(app.world, wPos.x - 40, wPos.y - 40, wPos.x + 40, wPos.y + 40, 26);
      } else if (pan) {
        app.pointer.panning = true;
        canvas.style.cursor = 'grabbing';
      }
    } else {
      // Unified 3A Controls (Droplet & Fleet): Default Right-Drag / Trackpad Left-Drag = Breakout Box; Pan on opposite button!
      if (isOrderBtn) {
        if (app.world.fleetState.phase > 0) {
          app.uiState.fleetBreakoutPreview = evaluateBreakoutBox(app.world, wPos.x - 45, wPos.y - 45, wPos.x + 45, wPos.y + 45);
        }
      } else if (pan) {
        app.pointer.panning = true;
        canvas.style.cursor = 'grabbing';
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (app.screen !== 'playing' || !app.world) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      // The HUD or another window may have received the release. Cancel the
      // stale gesture without issuing an order when the mouse returns.
      if (app.pointer.down && !app.pointer.isTouch) {
        resetDrag();
        app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
        app.uiState.previewIsQueue = false;
      }
      if (!app.pointer.down) updateHover(e);
      return;
    }
    clearHover();

    if (e.pointerType === 'touch' && app.activeTouches.has(e.pointerId)) {
      app.activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      app.uiState.fiveLights?.move(e);
      if (app.activeTouches.size >= 2) {
        const pts = [...app.activeTouches.values()];
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const center = { x: (pts[0].x + pts[1].x) * 0.5, y: (pts[0].y + pts[1].y) * 0.5 };
        if (app.lastPinchDist > 10 && dist > 10) {
          const previous = camera.targetZoom;
          camera.zoomBy(dist / app.lastPinchDist);
          if (camera.targetZoom !== previous) onLessonCameraMove('zoom');
        }
        if (app.lastPinchCenter) {
          if (center.x !== app.lastPinchCenter.x || center.y !== app.lastPinchCenter.y) onLessonCameraMove('pan');
          camera.panByScreenDelta(center.x - app.lastPinchCenter.x, center.y - app.lastPinchCenter.y);
        }
        app.lastPinchDist = dist;
        app.lastPinchCenter = center;
        return;
      }
    }

    if (!app.pointer.down) return;
    if (app.pointer.minimapPan) {
      const mWorld = renderer.minimapScreenToWorld(e.clientX, e.clientY, camera, app.world);
      camera.panToWorld(mWorld.x, mWorld.y, true);
      return;
    }
    const dx = e.clientX - app.pointer.lastX;
    const dy = e.clientY - app.pointer.lastY;
    app.pointer.lastX = e.clientX;
    app.pointer.lastY = e.clientY;

    if (app.pointer.panning) {
      if (dx || dy) onLessonCameraMove('pan');
      camera.panByScreenDelta(dx, dy);
      return;
    }

    const wPos = camera.screenToWorld(e.clientX, e.clientY);
    app.pointer.worldCurr = wPos;

    if (app.playerSide === 'droplet' && app.pointer.orderMode) {
      const ws = app.pointer.worldStart;
      app.pointer.shiftKey = Boolean(e.shiftKey);
      app.uiState.previewIsQueue = app.pointer.shiftKey;
      app.uiState.previewBox = evaluateKillBox(app.world, ws.x, ws.y, wPos.x, wPos.y, 28);
    } else if (app.playerSide === 'fleet' && app.uiState.fleetBreakoutPreview) {
      const ws = app.pointer.worldStart;
      const coords = [ws.x, ws.y, wPos.x, wPos.y];
      const drag = app.obActive ? snapTrainingDrag(app.obBattle.targets, camera.zoom, coords.map(Math.round)) : coords;
      app.uiState.fleetBreakoutPreview = evaluateBreakoutBox(app.world, ...drag);
    }
  });

  function handlePointerEnd(e) {
    if (e.pointerType === 'touch') {
      app.uiState.fiveLights?.release(e);
      app.activeTouches.delete(e.pointerId);
      if (app.activeTouches.size < 2) {
        // Touch pointers move one at a time. Classify the net gesture so a
        // single pinch doesn't also retire the two-finger pan hint.
        if (pinchStart && app.lastPinchCenter && e.type === 'pointerup') {
          const pan = Math.hypot(app.lastPinchCenter.x - pinchStart.x, app.lastPinchCenter.y - pinchStart.y);
          const spread = Math.abs(app.lastPinchDist - pinchStart.dist);
          if (pan >= 18 && pan > spread) learnCamera('pan');
          else if (spread >= 12 && camera.targetZoom !== pinchStart.zoom) learnCamera('zoom');
        }
        pinchStart = null;
        app.lastPinchDist = 0;
        app.lastPinchCenter = null;
      }
    }
    if (!app.pointer.down) return;
    if (app.pointer.minimapPan) {
      resetDrag();
      return;
    }
    const screenDrag = Math.hypot(e.clientX - app.pointer.startX, e.clientY - app.pointer.startY);
    const ws = app.pointer.worldStart;
    const we = camera.screenToWorld(e.clientX, e.clientY);
    const isOrderBtn = Boolean(app.pointer.orderMode);
    const wasPanning = app.pointer.panning;
    const isQueue = Boolean(e.shiftKey || app.pointer.shiftKey);
    resetDrag();
    if (e.type === 'pointerup') updateHover(e);

    if (e.type === 'pointercancel' || app.screen !== 'playing' || !app.world || app.replayPlayer.active) {
      app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
      return;
    }
    if (app.obActive && !wasPanning && screenDrag < 18) {
      app.uiState.previewBox = app.uiState.fleetBreakoutPreview = null;
      guideFeedback({ key: 'trainDrag' });
      return;
    }
    if (wasPanning) {
      if (screenDrag >= 18) learnCamera('pan');
      const guide = app.guide;
      if (guide && !guide.boxed && e.pointerType !== 'touch' && e.button === (isTrackpad() ? 2 : 0) && (guide.side === 'droplet' || app.world.fleetState.phase) && screenDrag >= 18 && ++guide.pans === 2) {
        guide.mark?.('pan');
        guide.hint(isTrackpad() ? guide.dragKey() : 'guidePan', app.world.tick);
      }
      return;
    }

    if (app.guide) app.guide.pans = 0;
    if (app.playerSide === 'droplet') {
      app.uiState.previewBox = null;
      app.uiState.previewIsQueue = false;
      if (isOrderBtn) {
        if (screenDrag < 18) {
          // Quick click / tap -> surgical intercept attack command (or Shift+Click queue!)
          if (isQueue) tapSelection('N', we.x - 145, we.y - 145, we.x + 145, we.y + 145);
          else tapSelection('Q', we.x, we.y);
        } else {
          dragBox(isQueue ? 'N' : 'B', ws, we);
        }
      }
    } else if (app.uiState.fleetBreakoutPreview) {
      app.uiState.fleetBreakoutPreview = null;
      if (isOrderBtn) {
        if (screenDrag < 18) {
          // Quick Click / Tap = instant compact S-grade Breakout Box around cursor!
          tapSelection('O', we.x - 135, we.y - 115, we.x + 135, we.y + 115);
        } else {
          dragBox('O', ws, we);
        }
      }
    } else if (isOrderBtn && screenDrag >= 18 && !app.world.fleetState.phase) lockedDrag?.();
  }

  canvas.addEventListener('pointerup', handlePointerEnd);
  canvas.addEventListener('pointercancel', handlePointerEnd);
}
