// Procedural Canvas 2D battle renderer — "Cold Silence" palette.
// The void is near-black; the Droplet is the only pure mirror-white; destruction is the only warmth.
// Escape signals keep their blue -> brass -> white progression, desaturated so they read as instruments.

import { drawFirstRow, drawGlints, drawMetalStorm, drawSeveredHulls } from './opticalAction.js';
import { availableBreakoutSlots } from '../ui/breakoutSlots.js';
import { drawFleetOpening } from './fleetOpening.js';
import { PREP_RING_THRESHOLD, ShipState } from '../core/world.js';

const MONO = '"SF Mono", ui-monospace, Menlo, Consolas, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", monospace';

const distanceKm = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const INK = '232, 229, 222';
const EMBER = '212, 87, 60';
const BRASS = '214, 184, 116';
const FROST = '159, 185, 204';
// Option A ("Cold Silence Crisp Instrument") three-stage escape signal palette:
// Ice-cyan prep -> amber-gold 3s ignition -> vivid crimson-orange Ahead-Four alert.
const PREP = '79, 216, 255';
const PREP_LABEL = '#a8ecff';
const READY = '247, 202, 79';
const READY_LABEL = '#ffe494';
const ALERT = '255, 90, 67';
const ALERT_LABEL = '#ff9685';
const LAUNCH = '222, 240, 255';
const VIOLET = '169, 148, 200';

export const GRADE_COLORS = {
  S: '#f5f8fb',
  A: '#c9cfd3',
  B: '#8c9195',
  C: '#d4573c',
  T: '#b89a6a',
  '-': '#6f7478',
};

const FLEET_TINTS = ['201, 180, 140', '143, 181, 166', '143, 168, 192'];

function setSpacing(ctx, px) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

// A soft halo for world labels, with optional backing over dense formations.
function drawWorldLabel(ctx, text, x, y, zoom, portrait, color, size = 11, weight = 500, backing = false, spacing = 1.4) {
  ctx.save();
  ctx.translate(x, y);
  if (portrait) ctx.rotate(-Math.PI * 0.5);
  ctx.font = `${weight} ${Math.round(size / zoom)}px ${MONO}`;
  setSpacing(ctx, spacing / zoom);
  ctx.textAlign = 'center';
  if (backing) {
    const width = ctx.measureText(text).width + 10 / zoom;
    ctx.fillStyle = 'rgba(5, 5, 6, 0.84)';
    ctx.fillRect(-width / 2, -(size + 2) / zoom, width, (size + 6) / zoom);
  }
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 6;
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

// Keep portrait labels and the live slot warning within the visible battlefield.
function drawBoxLabel(ctx, label, box, camera, color, size, preview = false, prefix = '') {
  if (!camera.portraitRotated && !prefix) {
    return drawWorldLabel(ctx, label, box.cx, box.minY - 12 / camera.zoom, camera.zoom, false, color, size);
  }
  const { x, y } = camera.portraitRotated
    ? camera.worldToScreen(box.minX, box.cy) : camera.worldToScreen(box.cx, box.minY);
  if (preview && box.count) label = `${box.grade}  ·  ${preview}  ·  ${box.speedMult.toFixed(2)}×`;
  if (prefix) label = prefix + ' · ' + label.replaceAll('  ·  ', ' · ');
  const spacing = prefix ? 0.4 : 1.4;
  ctx.save();
  const scale = ctx.canvas.width / camera.width;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.font = `500 11px ${MONO}`;
  setSpacing(ctx, spacing);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const width = ctx.measureText(label).width;
  const fit = Math.min(1, (camera.width - 16) / width);
  const margin = width * fit / 2 + 8;
  ctx.scale(fit, 1);
  drawWorldLabel(ctx, label, clamp(x, margin, camera.width - margin) / fit,
    clamp(y - 8, camera.hudTopPad + 16, camera.height - camera.hudBottomPad - 6), 1, false, color, 11, 500, true, spacing);
  ctx.restore();
}

// Cache only soft gradients. Two 384px screen tiles and at most ten 128px
// debris tiles stay below 1.8 MiB of RGBA pixels regardless of screen DPR.
function glowTile(radius, inner, stops) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = radius * 2;
  const g = tile.getContext('2d');
  const grad = g.createRadialGradient(radius, radius, inner * radius, radius, radius, radius);
  for (const [offset, color] of stops) grad.addColorStop(offset, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, tile.width, tile.height);
  return tile;
}

function drawGlow(ctx, tile, x, y, r, alpha, smooth = false) {
  ctx.save();
  ctx.imageSmoothingEnabled = smooth;
  ctx.globalAlpha = alpha;
  ctx.drawImage(tile, x - r, y - r, 2 * r, 2 * r);
  ctx.restore();
}

// Only the cooling tint is quantized. Opacity, ignition and expansion
// still follow the live cloud on every frame.
const COOL_STEPS = 8;
const BURNING = COOL_STEPS + 1;
function cloudTile(index) {
  const hot = index / COOL_STEPS;
  return glowTile(64, 0.08, index === BURNING ? [
    [0, 'rgba(255,246,228,.66)'], [0.45, 'rgba(232,150,84,.48)'],
    [0.8, `rgba(${EMBER},.26)`], [1, 'rgba(70,20,14,0)'],
  ] : [
    [0, `rgba(${96 + 64 * hot},${Math.round(72 + 14 * hot)},${Math.round(62 - 4 * hot)},.28)`],
    [0.6, 'rgba(70,64,60,.14)'], [1, 'rgba(30,28,28,0)'],
  ]);
}

export class BattleRenderer {
  constructor() {
    this.cloudTiles = [];
    this.pipCamX = 0;
    this.pipCamY = 0;
    this.pipInit = false;
    this.pipPitch = 0;
    this.lastDropletAngle = 0;
    this.shipSprites = null;
    this.minimapPings = [];
    this._initShipSprites();
  }

  addMinimapPing(wx, wy, color = '#e8e5de') {
    this.minimapPings.push({ x: wx, y: wy, color, age: 0, maxAge: 0.75 });
    if (this.minimapPings.length > 8) this.minimapPings.shift();
  }

  // Pre-render 3 distinct sleek hard-sci-fi Fleet Warship architectures × 9 visual states (160x68 supersampled, zero external assets!)
  // Fleet 0 = Asian Fleet (800): Split-Prow Catamaran Rail-Cruiser (Titanium + pale brass trim)
  // Fleet 2 = North American Fleet (650): Razor Needle-Dagger Dreadnought (Forged Steel + slate-blue trim)
  // Fleet 1 = European Fleet (550): Swept-Wing Trimaran Cruiser (Pearl grey + sage trim)
  _initShipSprites() {
    if (typeof document === 'undefined') return;
    const baseFleets = [
      // 0: Asian Fleet — warm titanium, pale brass trim
      { lit: '#d2cabb', mid: '#817a6e', dark: '#3e3a34', accent: '#c9b48c', eng: '#efe6d2', rim: '#ede5d5' },
      // 1: European Fleet — pearl grey, sage trim
      { lit: '#c6d0cc', mid: '#6f7c77', dark: '#323a37', accent: '#8fb5a6', eng: '#dcebe4', rim: '#e3ece8' },
      // 2: North American Fleet — cold steel, slate-blue trim
      { lit: '#c8d0d9', mid: '#6d7785', dark: '#313843', accent: '#8fa8c0', eng: '#dde7f1', rim: '#e5ebf2' },
    ];

    const stateOverrides = {
      normal: null,
      hero: { lit: '#e8dcbc', mid: '#a6915f', dark: '#52442a', accent: '#f4eddc', eng: '#ecd8a4', rim: '#f6efdb' },
      rescue: { lit: '#fff6bb', mid: '#ffc441', dark: '#a26210', accent: '#fffad6', eng: '#ffd24a', rim: '#ffffff' },
      deepSeaPrep: { lit: '#b8e6f8', mid: '#5694b4', dark: '#1e394a', accent: '#4fd8ff', eng: '#b4ecff', rim: '#dcf5ff' },
      deepSeaReady: { lit: '#f6e8b8', mid: '#c4a44e', dark: '#59471e', accent: '#f7ca4f', eng: '#fae29a', rim: '#fbf3d6' },
      aheadFour: { lit: '#ffffff', mid: '#d6dee5', dark: '#7d8b97', accent: '#ffffff', eng: '#ffffff', rim: '#ffffff' },
      overGDead: { lit: '#ded5ea', mid: '#83729b', dark: '#372d46', accent: '#a994c8', eng: '#c3b4dc', rim: '#ece6f4' },
      abandoned: { lit: '#4f545b', mid: '#33373d', dark: '#1a1c20', accent: '#5a5f66', eng: '#22252a', rim: '#666b72' },
      redHot: { lit: '#e2907a', mid: '#a5452f', dark: '#4a1a11', accent: '#f1c9a0', eng: '#e4603f', rim: '#f4d2c4' },
    };

    const W = 160;
    const H = 68;
    const cx = 78;
    const cy = 34;

    const drawEngineGlow = (g, ex, ey, er, color) => {
      const eg = g.createRadialGradient(ex, ey, 0.5, ex - 4, ey, er * 3.1);
      eg.addColorStop(0, '#ffffff');
      eg.addColorStop(0.3, color);
      eg.addColorStop(0.7, color + '40');
      eg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = eg;
      g.beginPath();
      g.arc(ex - 2, ey, er * 3.1, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.fillRect(ex - 1.8, ey - Math.max(1.4, er * 0.46), 3.0, Math.max(2.8, er * 0.92));
    };

    // Subtle built-in engine & hull ambient glow baked into sprites — crisp cosmic depth without crowding!
    const drawHullAura = (g, pal, isAbandoned) => {
      if (isAbandoned) return;
      const ag = g.createRadialGradient(-16, 0, 4, -16, 0, 44);
      ag.addColorStop(0, pal.eng + '26');
      ag.addColorStop(0.5, pal.accent + '12');
      ag.addColorStop(1, 'rgba(0, 0, 0, 0)');
      g.fillStyle = ag;
      g.beginPath();
      g.arc(-16, 0, 44, 0, Math.PI * 2);
      g.fill();
    };

    // Fleet 0: Asian Fleet — Split-Prow Catamaran Rail-Cruiser ("玄铁重戟")
    const drawAsianHull = (g, pal) => {
      drawEngineGlow(g, -60, -8.5, 4.2, pal.eng);
      drawEngineGlow(g, -60, 8.5, 4.2, pal.eng);
      drawEngineGlow(g, -62, 0, 3.4, pal.accent);

      // Upper lit port half (iconic twin-prong split railgun bow!)
      g.beginPath();
      g.moveTo(72, -3.5);
      g.lineTo(72, -6.5);
      g.lineTo(36, -11.5);
      g.lineTo(24, -9.5);
      g.lineTo(-10, -19.5);
      g.lineTo(-48, -21.5);
      g.lineTo(-59, -14.5);
      g.lineTo(-59, -4);
      g.lineTo(-55, -2.5);
      g.lineTo(26, -2.5);
      g.lineTo(36, -3.5);
      g.closePath();
      g.fillStyle = pal.lit;
      g.fill();

      // Lower shaded starboard half
      g.beginPath();
      g.moveTo(72, 3.5);
      g.lineTo(72, 6.5);
      g.lineTo(36, 11.5);
      g.lineTo(24, 9.5);
      g.lineTo(-10, 19.5);
      g.lineTo(-48, 21.5);
      g.lineTo(-59, 14.5);
      g.lineTo(-59, 4);
      g.lineTo(-55, 2.5);
      g.lineTo(26, 2.5);
      g.lineTo(36, 3.5);
      g.closePath();
      g.fillStyle = pal.dark;
      g.fill();

      // Central armored keel connecting the twin prongs
      g.beginPath();
      g.moveTo(40, 0);
      g.lineTo(24, -4.5);
      g.lineTo(-55, -7);
      g.lineTo(-60, 0);
      g.lineTo(-55, 7);
      g.lineTo(24, 4.5);
      g.closePath();
      g.fillStyle = pal.mid;
      g.fill();

      // Sleek armored bridge & amber-gold fleet tactical stripes
      g.fillStyle = pal.lit;
      g.fillRect(-38, -6.5, 26, 13);
      g.strokeStyle = 'rgba(8, 16, 28, 0.7)';
      g.lineWidth = 1.2;
      g.strokeRect(-38, -6.5, 26, 13);

      // Signature warm amber-gold rail stripes along twin prows & flanks
      g.strokeStyle = pal.accent;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(67, -5); g.lineTo(28, -5);
      g.moveTo(67, 5); g.lineTo(28, 5);
      g.moveTo(-8, -14.5); g.lineTo(-44, -16.5);
      g.moveTo(-8, 14.5); g.lineTo(-44, 16.5);
      g.stroke();

      // Subtle glowing rail slot & bridge visor
      g.fillStyle = pal.rim;
      g.fillRect(-16, -4.5, 2.5, 9);
      g.fillStyle = pal.accent;
      g.fillRect(28, -1.3, 18, 2.6);
    };

    // Fleet 1: European Fleet — Swept-Wing Trimaran Cruiser ("天鹅绒翼")
    const drawEuropeanHull = (g, pal) => {
      // Twin outboard nacelle engines + central vernier drive
      drawEngineGlow(g, -49, -20.5, 4.0, pal.eng);
      drawEngineGlow(g, -49, 20.5, 4.0, pal.eng);
      drawEngineGlow(g, -59, 0, 4.6, pal.eng);

      // Swept wing pylons + outboard engine pods (port lit, starboard shaded)
      g.beginPath();
      g.moveTo(14, -4);
      g.lineTo(-14, -22.5);
      g.lineTo(-47, -23.5);
      g.lineTo(-49, -17.5);
      g.lineTo(-22, -14.5);
      g.lineTo(-34, -5);
      g.closePath();
      g.fillStyle = pal.lit;
      g.fill();

      g.beginPath();
      g.moveTo(14, 4);
      g.lineTo(-14, 22.5);
      g.lineTo(-47, 23.5);
      g.lineTo(-49, 17.5);
      g.lineTo(-22, 14.5);
      g.lineTo(-34, 5);
      g.closePath();
      g.fillStyle = pal.dark;
      g.fill();

      // Slender aerodynamic needle fuselage (upper lit, lower shaded)
      g.beginPath();
      g.moveTo(74, 0);
      g.lineTo(30, -7.5);
      g.lineTo(-24, -10.5);
      g.lineTo(-57, -5.5);
      g.lineTo(-57, 0);
      g.closePath();
      g.fillStyle = pal.lit;
      g.fill();

      g.beginPath();
      g.moveTo(74, 0);
      g.lineTo(30, 7.5);
      g.lineTo(-24, 10.5);
      g.lineTo(-57, 5.5);
      g.lineTo(-57, 0);
      g.closePath();
      g.fillStyle = pal.dark;
      g.fill();

      // Sculpted dorsal keel & emerald-teal energy veins along swept wings
      g.beginPath();
      g.moveTo(46, 0);
      g.lineTo(8, -4.5);
      g.lineTo(-42, -5.5);
      g.lineTo(-42, 5.5);
      g.lineTo(8, 4.5);
      g.closePath();
      g.fillStyle = pal.mid;
      g.fill();

      g.strokeStyle = pal.accent;
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(-14, -20.5); g.lineTo(-44, -20.5);
      g.moveTo(-14, 20.5); g.lineTo(-44, 20.5);
      g.moveTo(56, 0); g.lineTo(-38, 0);
      g.stroke();

      // Sleek forward-canted bridge canopy
      g.fillStyle = pal.rim;
      g.beginPath();
      g.moveTo(22, 0);
      g.lineTo(12, -3.5);
      g.lineTo(6, -3.2);
      g.lineTo(6, 3.2);
      g.lineTo(12, 3.5);
      g.closePath();
      g.fill();
    };

    // Fleet 2: North American Fleet — Razor Needle-Dagger Dreadnought ("星际长矛")
    const drawAmericanHull = (g, pal) => {
      // Triple tight plasma nozzles
      drawEngineGlow(g, -59, -9.5, 3.5, pal.eng);
      drawEngineGlow(g, -61, 0, 4.6, pal.eng);
      drawEngineGlow(g, -59, 9.5, 3.5, pal.eng);

      // Ultra-sleek elongated needle dagger hull (2.8:1 aspect ratio!)
      g.beginPath();
      g.moveTo(74, 0);
      g.lineTo(18, -9.5);
      g.lineTo(11, -8);
      g.lineTo(-42, -23.5);
      g.lineTo(-55, -18.5);
      g.lineTo(-53, -12.5);
      g.lineTo(-58, -10.5);
      g.lineTo(-58, 0);
      g.closePath();
      g.fillStyle = pal.lit;
      g.fill();

      g.beginPath();
      g.moveTo(74, 0);
      g.lineTo(18, 9.5);
      g.lineTo(11, 8);
      g.lineTo(-42, 23.5);
      g.lineTo(-55, 18.5);
      g.lineTo(-53, 12.5);
      g.lineTo(-58, 10.5);
      g.lineTo(-58, 0);
      g.closePath();
      g.fillStyle = pal.dark;
      g.fill();

      // Slender stepped superstructure terrace
      g.beginPath();
      g.moveTo(32, 0);
      g.lineTo(-32, -11.5);
      g.lineTo(-46, -9.5);
      g.lineTo(-46, 9.5);
      g.lineTo(-32, 11.5);
      g.closePath();
      g.fillStyle = pal.mid;
      g.fill();
      g.strokeStyle = 'rgba(8, 18, 34, 0.65)';
      g.lineWidth = 1.2;
      g.stroke();

      // Ice-blue dorsal spine & lateral radiator ribs
      g.strokeStyle = pal.accent;
      g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(64, 0); g.lineTo(-26, 0);
      g.moveTo(8, -6.5); g.lineTo(-40, -18.5);
      g.moveTo(8, 6.5); g.lineTo(-40, 18.5);
      g.stroke();

      // Compact razor T-bridge tower
      g.fillStyle = pal.lit;
      g.fillRect(-42, -7.5, 9, 15);
      g.strokeStyle = 'rgba(8, 16, 30, 0.78)';
      g.lineWidth = 1.2;
      g.strokeRect(-42, -7.5, 9, 15);
      g.fillStyle = pal.rim;
      g.fillRect(-35.5, -5.5, 2.2, 11);
    };

    const drawers = [drawAsianHull, drawEuropeanHull, drawAmericanHull];
    this.shipSprites = [{}, {}, {}];

    for (let f = 0; f < 3; f++) {
      for (const [stKey, ov] of Object.entries(stateOverrides)) {
        const pal = ov || baseFleets[f];
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const g = c.getContext('2d');
        g.save();
        g.translate(cx, cy);
        drawHullAura(g, pal, stKey === 'abandoned');
        drawers[f](g, pal);
        // Subtle crisp outline polish
        g.restore();
        this.shipSprites[f][stKey] = c;
      }
    }
  }

  _getShipSprite(s, rescue = false) {
    if (!this.shipSprites) return null;
    const f = s.fleet === 0 || s.fleet === 1 || s.fleet === 2 ? s.fleet : 2;
    const bank = this.shipSprites[f];
    if (s.state === ShipState.RED_HOT || s.kamikazeTimer > 0) return bank.redHot;
    if (s.state === ShipState.ABANDONED) return bank.abandoned;
    if (s.state === ShipState.AHEAD_FOUR && s.overGDead) return bank.overGDead;
    if (s.state === ShipState.AHEAD_FOUR) return bank.aheadFour;
    if (s.state === ShipState.DEEP_SEA_READY) return bank.deepSeaReady;
    if (s.state === ShipState.DEEP_SEA_PREP) return bank.deepSeaPrep;
    if (rescue) return bank.rescue;
    if (s.heroId) return bank.hero;
    return bank.normal;
  }

  render(ctx, world, camera, fx, uiState, t, isHighlight = false, lights = null) {
    const W = camera.width;
    const H = camera.height;
    // Share one presentation pose across the field, optics and minimap.
    world = fx.optics.view(world);
    const { cfg, playerSide, droplet, fleetState, ships, squads } = world;
    const timeSec = world.tick / 60;

    // 1. Layer 0: Deep Velvet Space + Cosmic Nebula + Dynamic HDR Dimming on Multi-Fireball Blooms
    const activeFbs = fx.getActiveFireballCount();
    const hdrDim = activeFbs >= 8 ? Math.max(0.32, 1 - (activeFbs - 7) * 0.055) : 1.0;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#050506';
    ctx.fillRect(0, 0, W, H);

    // A barely-there cold falloff around the battlefield: the void, not a nebula.
    const skyRadius = Math.max(W, H) * 0.62;
    const edgeRadius = Math.hypot(W, H) * 0.62;
    if (this.skyRadius !== skyRadius || this.edgeRadius !== edgeRadius) {
      this.skyTile = glowTile(192, 10 / skyRadius, [[0, 'rgb(150,158,170)'], [1, 'rgba(5,5,6,0)']]);
      this.edgeTile = glowTile(192, Math.min(W, H) * 0.42 / edgeRadius, [[0, 'transparent'], [1, 'rgba(0,0,0,.5)']]);
      this.skyRadius = skyRadius;
      this.edgeRadius = edgeRadius;
    }
    drawGlow(ctx, this.skyTile, W / 2, camera.centerY, skyRadius, 0.05 * hdrDim);

    // 2. Enter World Space Transform (with auto Portrait 90° rotation!)
    ctx.save();
    camera.applyTransform(ctx);

    const z = camera.zoom;
    ctx.strokeStyle = `rgba(${INK}, 0.045)`;
    ctx.lineWidth = 1 / z;
    ctx.beginPath();
    ctx.arc(0, 0, 1600, 0, Math.PI * 2);
    ctx.stroke();

    // Escape boundary: a fine dashed hairline with a measured graticule, like an instrument dial.
    const R = cfg.escapeRadius;
    ctx.strokeStyle = uiState?.trainingOverview ? '#e6c688' : `rgba(${INK}, 0.26)`;
    ctx.lineWidth = (uiState?.trainingOverview ? 1.8 : 1.1) / z;
    ctx.setLineDash([3 / z, 9 / z]);
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    for (let deg = 0; deg < 360; deg += 5) {
      const a = (deg * Math.PI) / 180;
      const major = deg % 30 === 0;
      const r0 = R + 10 / z;
      const r1 = R + (major ? 26 : 16) / z;
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    }
    ctx.strokeStyle = `rgba(${INK}, 0.14)`;
    ctx.lineWidth = 1 / z;
    ctx.stroke();

    if (uiState) {
      ctx.save();
      const rimLabel = uiState.trainingOverview ? '3,200 km' : t.t('escapeRingLabel');
      ctx.font = `400 ${Math.round(10 / Math.max(0.06, z))}px ${MONO}`;
      setSpacing(ctx, 3 / Math.max(0.06, z));
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(${INK}, 0.34)`;
      if (camera.portraitRotated) {
        ctx.translate(-R + 28 / z, 0);
        ctx.rotate(-Math.PI * 0.5);
        ctx.fillText(rimLabel, 0, 0);
      } else {
        ctx.fillText(rimLabel, 0, -R + 28 / z);
      }
      ctx.restore();
    }

    // Layer 1: metallic debris clouds — dull rust ash that only burns when ignited.
    const clouds = world.debrisClouds;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const ig = c.ignitedTimer > 0 ? Math.min(1, c.ignitedTimer) : 0;
      const r = c.r * (1 + ig * 0.2);
      const index = ig > 0.05 ? BURNING : Math.round(COOL_STEPS * Math.max(0, 1 - c.age / 14));
      const tile = this.cloudTiles[index] ??= cloudTile(index);
      // Use filtered sampling for close-ups when a cloud grows beyond twice its tile size.
      drawGlow(ctx, tile, c.x, c.y, r, index === BURNING ? ig : c.alpha, r * z > 128);
    }

    // Layer 2: Fleet Tactical Overlays (Droplet invisible during Canon 15s Hubris Phase 0!)
    const canSeeDroplet = isHighlight || playerSide !== 'fleet' || fleetState.phase >= 1 || fleetState.illuminatedTimer > 0;
    if (playerSide === 'fleet' && canSeeDroplet) {
      // Red Kill Circle around Droplet once High Command identifies the threat
      const killR = droplet.speed * droplet.slowFactor * 2.5;
      ctx.strokeStyle = `rgba(${EMBER}, 0.38)`;
      ctx.fillStyle = `rgba(${EMBER}, 0.03)`;
      ctx.lineWidth = 1.2 / camera.zoom;
      ctx.beginPath();
      ctx.arc(droplet.x, droplet.y, killR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Layer 3: 2,000 Star-Destroyer Stellar Warships — Crisp Wedge Silhouettes + Panicked Thrusters + Deep-Sea Beacons!
    // Frustum bounds for fast offscreen culling when zoomed in
    const viewPad = 140 / Math.max(0.06, camera.zoom);
    const viewHalfW = ((camera.portraitRotated ? H : W) * 0.52) / camera.zoom + viewPad;
    const viewHalfH = ((camera.portraitRotated ? W : H) * 0.52) / camera.zoom + viewPad;
    const vMinX = camera.x - viewHalfW;
    const vMaxX = camera.x + viewHalfW;
    const vMinY = camera.y - viewHalfH;
    const vMaxY = camera.y + viewHalfH;

    // V4.7 Balanced cosmic-depth warship scale: sleek & spacious inside the enlarged 3,600km circle while staying crisp with zero star dots!
    const showRescueHull = playerSide === 'fleet' && uiState && !uiState.trainingOverview &&
      !uiState.trainingTargets && !uiState.trainingHideAutoBox;
    const mouse = uiState?.shipHover;
    let hover = null;
    const isTightArray = fleetState.phase === 0;
    const minScreenPx = !isTightArray && camera.zoom < 0.22 ? 5.2 : 4.8;
    const maxLen = isTightArray ? 30 : 46;
    const baseShipLen = Math.min(maxLen, Math.max(24.0, minScreenPx / Math.max(0.08, camera.zoom)));
    // One path per fleet for distant, ordinary ships. Hidden preparations must
    // look exactly like their neighbours until the real ring becomes visible.
    const distant = uiState?.distantHulls && baseShipLen * z < 10
      ? FLEET_TINTS.map(() => new Path2D()) : null;
    const spriteAspect = 68 / 160; // matches 160x68 sleek offscreen warship canvases

    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
      if (s.x < vMinX || s.x > vMaxX || s.y < vMinY || s.y > vMaxY) continue;

      const isAheadFour = s.state === ShipState.AHEAD_FOUR;
      const isDeepSea = s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY;
      const isAbandoned = s.state === ShipState.ABANDONED;

      // Stage 3: Living Ahead-Four (2.0s red boost -> blazing white-cyan) vs Over-G Dead Ghost Ship (eerie violet plume!)
      if (isAheadFour) {
        const isOverG = Boolean(s.overGDead);
        const isRedBoost = !isOverG && s.aheadFourTimer < 2.0;
        const boostFrac = Math.min(1, s.aheadFourTimer / 2.0);
        const tailLen = isOverG
          ? Math.min(480, 90 + s.aheadFourTimer * 120)
          : isRedBoost
            ? 45 + boostFrac * 195
            : Math.min(540, 240 + (s.aheadFourTimer - 2.0) * 115);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createLinearGradient(s.x, s.y, s.x - Math.cos(s.angle) * tailLen, s.y - Math.sin(s.angle) * tailLen);
        if (isOverG) {
          lg.addColorStop(0, '#ece6f4');
          lg.addColorStop(0.30, `rgba(${VIOLET}, 0.8)`);
          lg.addColorStop(0.72, `rgba(${VIOLET}, 0.32)`);
          lg.addColorStop(1, `rgba(${VIOLET}, 0)`);
        } else if (isRedBoost) {
          lg.addColorStop(0, '#f6dcc0');
          lg.addColorStop(0.28, `rgba(${EMBER}, 0.92)`);
          lg.addColorStop(0.68, `rgba(${EMBER}, 0.45)`);
          lg.addColorStop(1, `rgba(${EMBER}, 0)`);
        } else {
          lg.addColorStop(0, '#ffffff');
          lg.addColorStop(0.28, `rgba(${FROST}, 0.85)`);
          lg.addColorStop(1, `rgba(${FROST}, 0)`);
        }
        ctx.strokeStyle = lg;
        ctx.lineWidth = (isRedBoost ? 2.6 + boostFrac * 1.6 : 3.4) / Math.max(0.35, camera.zoom);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - Math.cos(s.angle) * tailLen, s.y - Math.sin(s.angle) * tailLen);
        ctx.stroke();
        ctx.restore();

        // F1 Ice-white ignition ripple when a living Human Fleet ship launches into Ahead Four (fades out cleanly before full 120G lance at 2.0s)
        if (playerSide === 'fleet' && !isOverG && s.aheadFourTimer < 2.0) {
          const age = Math.max(0, s.aheadFourTimer || 0);
          const launchShipW = s.heroId ? baseShipLen * 1.32 : baseShipLen;
          const launchBaseR = Math.max(launchShipW * 0.72, 13.5 / Math.max(0.28, camera.zoom));
          const reducedFx = Boolean(uiState && uiState.reducedFx);
          ctx.save();
          if (!reducedFx && age < 1.45) {
            const p = age / 1.45;
            const ease = 1 - (1 - p) * (1 - p);
            const rippleR = launchBaseR * (0.7 + ease * 1.85);
            const alpha = (1 - p) * (1 - p) * 0.85;
            ctx.strokeStyle = `rgba(${LAUNCH}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = (2.2 * (1 - p * 0.55)) / camera.zoom;
            ctx.beginPath();
            ctx.arc(s.x, s.y, rippleR, 0, Math.PI * 2);
            ctx.stroke();
          }
          const fade = Math.max(0, 1 - age / 2.0);
          const pulse = reducedFx ? 1 : 1 + 0.08 * Math.sin(timeSec * 14 + i);
          const haloR = launchBaseR * pulse;
          ctx.fillStyle = `rgba(${LAUNCH}, ${(0.1 * fade).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, haloR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(${LAUNCH}, ${(0.68 * fade).toFixed(3)})`;
          ctx.lineWidth = 1.5 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, haloR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Golden turbo escape ring when Human Fleet Ahead-Four triggers Clutch Escape Crit (+85%)!
        if (playerSide === 'fleet' && s.escapeCritTimer > 0) {
          ctx.save();
          ctx.strokeStyle = `rgba(${BRASS}, 0.9)`;
          ctx.lineWidth = 1.4 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, (19 + 4 * Math.sin(timeSec * 18)) / camera.zoom, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Intercept reticle: compact pulsing crimson-orange ring + expanding sonar ping for LIVING ships vs dashed violet for OVER-G DEAD ghost hulls
        if (playerSide === 'droplet') {
          const a4ShipW = s.heroId ? baseShipLen * 1.32 : baseShipLen;
          const compactBaseR = Math.max(a4ShipW * 0.78, 15.5 / Math.max(0.28, camera.zoom));
          const reducedFx = Boolean(uiState && uiState.reducedFx);
          const pulse = reducedFx ? 1 : 1 + (isOverG ? 0.16 : 0.14) * Math.sin(timeSec * 12 + i);
          const reticleR = compactBaseR * pulse;
          ctx.save();
          if (isOverG) {
            ctx.strokeStyle = `rgba(${VIOLET}, 0.9)`;
            ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
            ctx.lineWidth = 1.3 / camera.zoom;
            ctx.beginPath();
            ctx.arc(s.x, s.y, reticleR, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = `rgba(${ALERT}, 0.14)`;
            ctx.beginPath();
            ctx.arc(s.x, s.y, reticleR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = isRedBoost ? '#ff7357' : `rgb(${ALERT})`;
            ctx.lineWidth = 2.1 / camera.zoom;
            ctx.beginPath();
            ctx.arc(s.x, s.y, reticleR, 0, Math.PI * 2);
            ctx.stroke();
            if (!reducedFx) {
              const pingPhase = ((timeSec * 1.18) + (i * 0.19)) % 1;
              const pingR = compactBaseR * (1.05 + pingPhase * 1.05);
              const pingAlpha = (1 - pingPhase) * (1 - pingPhase) * 0.68;
              ctx.strokeStyle = `rgba(${ALERT}, ${pingAlpha.toFixed(3)})`;
              ctx.lineWidth = (1.5 * (1 - pingPhase * 0.5)) / camera.zoom;
              ctx.beginPath();
              ctx.arc(s.x, s.y, pingR, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
          ctx.restore();
        }
      }

      // V4.2/V4.4 Epic Ahead-Four Kamikaze Comet Plume + Fiery Lock-On Trajectory toward The Droplet!
      if (s.kamikazeTimer > 0) {
        const isWarmup = s.kamikazeWarmup > 0;
        const kTail = isWarmup ? 110 : 390;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // Crisp crimson-gold lock-on line connecting kamikaze ship to The Droplet (solid bright during 0.18s warmup!)
        ctx.strokeStyle = isWarmup
          ? (s.kamikazeCrit ? `rgba(${BRASS}, 0.85)` : `rgba(${EMBER}, 0.8)`)
          : (s.kamikazeCrit ? `rgba(${BRASS}, 0.45)` : `rgba(${EMBER}, 0.38)`);
        ctx.lineWidth = (isWarmup ? 1.6 : 1.0) / Math.max(0.25, camera.zoom);
        if (!isWarmup) ctx.setLineDash([12 / Math.max(0.25, camera.zoom), 10 / Math.max(0.25, camera.zoom)]);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(droplet.x, droplet.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Blazing 120G Ahead-Four crimson-orange-gold comet plume
        const kg = ctx.createLinearGradient(s.x, s.y, s.x - Math.cos(s.angle) * kTail, s.y - Math.sin(s.angle) * kTail);
        kg.addColorStop(0, '#ffffff');
        kg.addColorStop(0.16, '#f1dfb4');
        kg.addColorStop(0.45, `rgba(${EMBER}, 0.9)`);
        kg.addColorStop(0.80, 'rgba(150, 40, 24, 0.4)');
        kg.addColorStop(1, 'rgba(120, 24, 16, 0)');
        ctx.strokeStyle = kg;
        ctx.lineWidth = (isWarmup ? 3.2 : 4.4) / Math.max(0.32, camera.zoom);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - Math.cos(s.angle) * kTail, s.y - Math.sin(s.angle) * kTail);
        ctx.stroke();

        // Incandescent pulsing suicide halo around hull
        const kPulse = 1 + 0.28 * Math.sin(timeSec * 24 + i);
        ctx.strokeStyle = isWarmup || s.kamikazeCrit ? `rgb(${BRASS})` : `rgb(${EMBER})`;
        ctx.lineWidth = (isWarmup ? 1.8 : 1.4) / Math.max(0.32, camera.zoom);
        ctx.beginPath();
        ctx.arc(s.x, s.y, ((isWarmup ? 22 : 17) * kPulse) / Math.max(0.32, camera.zoom), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Star Destroyer Warship Silhouette Sprite (unified with Left Optical Scope!)
      const highlighted = (isDeepSea || isAheadFour) && uiState?.trainingTargets?.includes(s);
      const ring = uiState && isDeepSea && (highlighted || playerSide === 'fleet' || droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress >= PREP_RING_THRESHOLD);
      if (distant && !ring && !s.heroId && !isAheadFour && !isAbandoned && !s.kamikazeTimer && s.state !== ShipState.RED_HOT) {
        const path = distant[s.fleet] || distant[2];
        const dx = Math.cos(s.angle) * baseShipLen / 2;
        const dy = Math.sin(s.angle) * baseShipLen / 2;
        path.moveTo(s.x + dx, s.y + dy);
        path.lineTo(s.x - dx - dy * .4, s.y - dy + dx * .4);
        path.lineTo(s.x - dx + dy * .4, s.y - dy - dx * .4);
        continue;
      }
      const shipW = highlighted ? Math.max(22, 8 / camera.zoom) : s.heroId ? baseShipLen * 1.32 : baseShipLen;
      const shipH = shipW * spriteAspect;
      const rescue = showRescueHull && s.heroId &&
        !isAbandoned && !s.overGDead && !s.kamikazeTimer && s.state !== ShipState.RED_HOT;
      const hullW = rescue && !isDeepSea && !isAheadFour ? Math.max(shipW, Math.min(13 / z, shipW * 2.4)) : shipW;
      const sprite = this._getShipSprite(s, rescue);
      if (sprite) {
        ctx.save();
        if (isAbandoned) ctx.globalAlpha = 0.65;
        ctx.translate(s.x, s.y);
        if (s.angle !== 0) ctx.rotate(s.angle);
        // A steady, hull-aligned glint. Preserve the true size of all status rings.
        if (rescue) {
          const r = Math.min(16 / z, hullW * 1.15);
          const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
          glow.addColorStop(0, '#fff5a6');
          glow.addColorStop(0.3, '#ffbc27cf');
          glow.addColorStop(1, '#ffae1400');
          ctx.fillStyle = glow;
          ctx.save();
          ctx.globalAlpha *= 0.3;
          ctx.scale(1, 0.53);
          ctx.fillRect(-r, -r, 2 * r, 2 * r);
          ctx.restore();
          ctx.scale(hullW / shipW, hullW / shipW);
        }
        ctx.drawImage(sprite, -shipW * 0.485, -shipH * 0.5, shipW, shipH);
        ctx.restore();
      } else {
        ctx.fillStyle = isAbandoned ? '#64748b' : '#d0e9ff';
        ctx.fillRect(s.x - shipW * 0.4, s.y - shipH * 0.35, shipW * 0.8, shipH * 0.7);
      }

      // Abandoned derelict hull indicator: muted dashed slate ring so player knows it's powerless & can't escape!
      if (isAbandoned && camera.zoom >= 0.22) {
        ctx.save();
        ctx.strokeStyle = `rgba(${INK}, 0.22)`;
        ctx.lineWidth = 1 / camera.zoom;
        ctx.setLineDash([4 / camera.zoom, 4 / camera.zoom]);
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(shipW * 0.58, 9 / Math.max(0.32, camera.zoom)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Subtle stern engine pinpoint (keeps scattered warships luminous & distinct against clean deep space without crowding!)
      if (!isAbandoned && s.state !== ShipState.RED_HOT && (camera.zoom < 0.22 || (s.state === ShipState.MANEUVER && ((i + world.tick) & 7) < 3))) {
        const tailOff = shipW * 0.42;
        const gSz = camera.zoom < 0.22 ? Math.max(2.6, 2.0 / Math.max(0.08, camera.zoom)) : Math.max(2.4, 2.0 / Math.max(0.16, camera.zoom));
        ctx.fillStyle = `rgba(${FLEET_TINTS[s.fleet] || FLEET_TINTS[2]}, 0.78)`;
        ctx.fillRect(s.x - Math.cos(s.angle) * tailOff - gSz * 0.5, s.y - Math.sin(s.angle) * tailOff - gSz * 0.5, gSz, gSz);
      }

      // Stage 1 (Ice-Cyan Prep) & Stage 2 (Amber-Gold 3s Ignition Countdown Ring)!
      if (ring) {
        const stalled = s.deepSeaStallTimer > 0;
        const isReadyYellow = s.state === ShipState.DEEP_SEA_READY;
        // The corner column has 36 units between ships. Keep all five training arcs distinct.
        const baseRingR = Math.max(shipW * 0.64, (isReadyYellow ? 13 : droplet.flareTimer > 0 ? 11.5 : 9.5) / Math.max(0.32, camera.zoom));
        const ringR = highlighted
          ? (uiState.trainingTargets.length === 1 ? 12 / camera.zoom : Math.min(14.5, 15 / camera.zoom))
          : baseRingR * (isReadyYellow ? 1.08 : 1.12);
        const prog = Math.max(0.08, s.prepProgress);
        const ringColor = isReadyYellow || stalled ? READY : PREP;
        ctx.save();

        if (isReadyYellow) {
          // Stage 2: Pulsing AMBER-GOLD shrinking 3-second pre-ignition countdown ring!
          const frac = Math.max(0.08, (s.readyCountdown || 0) / Math.max(0.1, cfg.deepSeaIgniteTime || 3.0));
          const pulse = 1 + 0.09 * Math.sin(timeSec * 14 + i);
          const pr = ringR * pulse;
          ctx.fillStyle = `rgba(${READY}, 0.13)`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(${READY}, ${highlighted ? 0.62 : 0.34})`;
          ctx.lineWidth = 1.1 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, pr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = `rgb(${READY})`;
          ctx.lineWidth = 2.1 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, pr, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
          ctx.stroke();
        } else {
          // Subtle translucent disc separates prep/stalled rings cleanly from slate-blue & sage warships
          ctx.fillStyle = stalled ? `rgba(${READY}, 0.08)` : `rgba(${PREP}, ${(0.09 + prog * 0.06).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
          ctx.fill();
          // Crisp guide track so countdown circle reads unmistakably at any zoom
          ctx.strokeStyle = `rgba(${ringColor}, ${highlighted ? 0.62 : 0.34})`;
          ctx.lineWidth = 1.1 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
          ctx.stroke();

          if (stalled) {
            ctx.setLineDash([4 / camera.zoom, 4 / camera.zoom]);
            ctx.strokeStyle = `rgb(${READY})`;
            ctx.lineWidth = 1.7 / camera.zoom;
            ctx.beginPath();
            ctx.arc(s.x, s.y, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.12, s.prepProgress));
            ctx.stroke();
          } else {
            // Stage 1: Crisp ICE-CYAN circular fluid-injection progress ring!
            ctx.strokeStyle = highlighted ? '#8ce4ff' : `rgb(${PREP})`;
            ctx.lineWidth = (droplet.flareTimer > 0 ? 2.2 : 1.9) / camera.zoom;
            ctx.beginPath();
            ctx.arc(s.x, s.y, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * prog);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      if (!s.heroId || !uiState || uiState.trainingOverview || uiState.trainingTargets) continue;
      if (s.heroId === 'quantum' || s.heroId === 'bronze') {
        const yOff = s.heroId === 'bronze' ? 24 / z : -18 / z;
        drawWorldLabel(ctx, t.lang === 'en' ? s.nameEn : s.nameZh, s.x, s.y + yOff, z, camera.portraitRotated, `rgba(${BRASS}, 0.78)`, 10, 400);
      } else if (mouse && !uiState.trainingHideAutoBox) {
        // Cover the glow even when the hull is only a few CSS pixels wide.
        const point = camera.worldToScreen(s.x, s.y);
        const dx = mouse.x - point.x, dy = mouse.y - point.y;
        const angle = s.angle + (camera.portraitRotated ? Math.PI / 2 : 0);
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const along = (dx * cos + dy * sin) / Math.max(13, hullW * z * 0.5 + 3);
        const across = (dy * cos - dx * sin) / Math.max(12, hullW * z * spriteAspect * 0.5 + 3);
        const dist = dx * dx + dy * dy;
        if (along * along + across * across <= 1 && (!hover || dist < hover.dist)) {
          hover = { ship: s, point, dist };
        }
      }
    }

    distant?.forEach((path, i) => {
      ctx.fillStyle = 'rgb(' + FLEET_TINTS[i] + ')';
      ctx.fill(path);
    });

    // Lifeboats remain tracked in simulation/debrief stats, intentionally omitted from main canvas
    // so stray white dots are never confused with active warships.

    // Layer 4: Active Kill Box + Optional Queued Next Kill Box (Shift + Left-Drag!)
    if (
      droplet.activeBox &&
      playerSide === 'droplet' &&
      !uiState?.trainingOverview &&
      !((uiState?.trainingTargets || uiState?.trainingHideAutoBox) && droplet.activeBox.isAuto)
    ) {
      this._drawKillBox(ctx, droplet.activeBox, camera, timeSec, t, false, false, !!uiState?.trainingTargets);
    }
    if (droplet.queuedBox && playerSide === 'droplet') {
      this._drawQueuedKillBox(ctx, droplet.activeBox, droplet.queuedBox, camera, t);
    }

    // Live Dragging Kill Box with REAL-TIME Postman Zig-Zag Preview Polyline + Grade Badge!
    if (playerSide === 'droplet' && uiState.previewBox) {
      this._drawKillBox(ctx, uiState.previewBox, camera, timeSec, t, true, Boolean(uiState.previewIsQueue));
    }

    // V4.0 Human Fleet Tactical Field Overlays (Molten Cloud Cage + Feint Decoy Beacon + Sacrifice Pin + Breakout Boxes!)
    if (playerSide === 'fleet' || fleetState.cloudCage) {
      // 1) Super Molten Metallic Cloud Blackout (V4.4 Space 舍身铸云 — 600u blinding plasma storm trapping Droplet in blind zig-zag wander!)
      if (fleetState.cloudCage) {
        const cg = fleetState.cloudCage;
        const frac = Math.max(0.05, cg.timer / Math.max(0.1, cg.maxTimer));
        const pulse = 0.7 + 0.3 * Math.sin(timeSec * 8);
        const z = camera.zoom;
        ctx.save();
        const grad = ctx.createRadialGradient(cg.x, cg.y, cg.r * 0.12, cg.x, cg.y, cg.r);
        grad.addColorStop(0, cg.isCrit ? `rgba(${BRASS}, 0.26)` : `rgba(${EMBER}, 0.24)`);
        grad.addColorStop(0.55, 'rgba(120, 44, 30, 0.14)');
        grad.addColorStop(1, 'rgba(60, 18, 14, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cg.x, cg.y, cg.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(${EMBER}, 0.3)`;
        ctx.lineWidth = 1 / z;
        ctx.setLineDash([10 / z, 14 / z]);
        ctx.beginPath();
        ctx.arc(cg.x, cg.y, cg.r * 0.66, timeSec * 1.2, timeSec * 1.2 + Math.PI * 1.65);
        ctx.stroke();

        ctx.strokeStyle = cg.isCrit ? `rgba(${BRASS}, ${(0.85 * pulse).toFixed(2)})` : `rgba(${EMBER}, ${(0.85 * pulse).toFixed(2)})`;
        ctx.lineWidth = 1.6 / z;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(cg.x, cg.y, cg.r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();
        ctx.restore();

        const cLbl = t.lang === 'en'
          ? `SENSOR BLACKOUT  ${cg.timer.toFixed(1)}s`
          : `致盲迷航  ${cg.timer.toFixed(1)}s`;
        if (!world.coordinatedFleet) drawWorldLabel(ctx, cLbl, cg.x, cg.y - cg.r - 16 / z, z, camera.portraitRotated, cg.isCrit ? `rgb(${BRASS})` : '#e9a48f', 11.5);
      }

      // Legacy V4.0 overlays (kept for old replays that still trigger them)
      if (fleetState.feintBeacon) {
        const fb = fleetState.feintBeacon;
        const wave = ((timeSec * 1.2) % 1) * 320;
        ctx.save();
        ctx.strokeStyle = `rgba(${BRASS}, ${(0.6 * (1 - wave / 320)).toFixed(2)})`;
        ctx.lineWidth = 1.2 / camera.zoom;
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, 40 + wave, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(${BRASS}, 0.7)`;
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, 130, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        drawWorldLabel(ctx, t.lang === 'en' ? `FEINT  ${fb.timer.toFixed(1)}s` : `佯动诱饵  ${fb.timer.toFixed(1)}s`, fb.x, fb.y - 150, camera.zoom, camera.portraitRotated, `rgb(${BRASS})`);
      }

      if (fleetState.sacrificeBox) {
        const sb = fleetState.sacrificeBox;
        ctx.save();
        ctx.strokeStyle = `rgba(${EMBER}, 0.7)`;
        ctx.fillStyle = `rgba(${EMBER}, 0.04)`;
        ctx.lineWidth = 1.2 / camera.zoom;
        ctx.setLineDash([10 / camera.zoom, 8 / camera.zoom]);
        ctx.beginPath();
        ctx.arc(sb.cx, sb.cy, 250, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        drawWorldLabel(ctx, t.lang === 'en' ? `SACRIFICE PIN  ${sb.timer.toFixed(1)}s` : `死士合围  ${sb.timer.toFixed(1)}s`, sb.cx, sb.cy + 275, camera.zoom, camera.portraitRotated, '#e9a48f');
      }

      const activeBoxes = fleetState.breakoutBoxes || [];
      this._drawBreakoutSpacing(ctx, activeBoxes, uiState?.fleetBreakoutPreview, world.tick, camera, ships);

      for (let i = 0; i < activeBoxes.length; i++) {
        const box = activeBoxes[i];
        this._drawBreakoutBox(ctx, box, camera, timeSec, t, false, uiState?.trainingTargets && camera.portraitRotated);
        if (box === uiState?.fleetAccent) {
          ctx.save();
          ctx.strokeStyle = '#8ceaff';
          ctx.lineWidth = 2 / camera.zoom;
          ctx.strokeRect(box.minX, box.minY, box.w, box.h);
          ctx.restore();
        }
      }
      // Read live capacity even if the pointer has not moved. Keep the first
      // explanation in the selection label, never in a modal or timed toast.
      const preview = uiState?.fleetBreakoutPreview;
      const full = preview && availableBreakoutSlots(world) <= 0;
      if (!full) this.explainFull = false;
      else if (this.fullFleet !== fleetState) {
        this.fullFleet = fleetState;
        this.explainFull = true;
      }
      if (preview) {
        const status = full && t.t(this.explainFull ? 'slotsRelease' : 'slotsFull');
        this._drawBreakoutBox(ctx, preview, camera, timeSec, t, true, false, status);
      }
    }

    // Layer 5: Additive Glow FX (Blood River Embers, Fireballs, Shockwaves, Tracers, Droplet & Trail)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < fx.embers.length; i++) {
      const e = fx.embers[i];
      ctx.globalAlpha = Math.max(0, 1 - e.age / e.maxAge) * 0.88;
      ctx.fillStyle = e.color;
      ctx.fillRect(e.x - e.size * 0.5, e.y - e.size * 0.5, e.size, e.size);
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < fx.tracers.length; i++) {
      const tr = fx.tracers[i];
      ctx.globalAlpha = 1 - tr.age / tr.maxAge;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.width / Math.max(0.3, camera.zoom);
      ctx.beginPath();
      ctx.moveTo(tr.x0, tr.y0);
      ctx.lineTo(tr.x1, tr.y1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < fx.shockwaves.length; i++) {
      const sw = fx.shockwaves[i];
      const p = sw.age / sw.maxAge;
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = (1 - p) * 0.7;
      ctx.lineWidth = 1.8 / Math.max(0.3, camera.zoom);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.maxR * p, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Detonations: white core -> pale fire -> ember. The only warmth on the battlefield.
    for (let i = 0; i < fx.fireballs.length; i++) {
      const fb = fx.fireballs[i];
      const p = fb.age / fb.maxAge;
      const grow = p < 0.32 ? p / 0.32 : 1 - (p - 0.32) / 0.68;
      const r = Math.max(2, fb.maxR * grow);
      const g = ctx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, r);
      if (fb.isSpearCut) {
        g.addColorStop(0, `rgba(255, 255, 255, ${(grow * 0.98).toFixed(2)})`);
        g.addColorStop(0.35, `rgba(226, 236, 244, ${(grow * 0.75).toFixed(2)})`);
        g.addColorStop(0.7, `rgba(${EMBER}, ${(grow * 0.45).toFixed(2)})`);
        g.addColorStop(1, 'rgba(110, 22, 14, 0)');
      } else {
        g.addColorStop(0, `rgba(255, 252, 244, ${(grow * 0.95).toFixed(2)})`);
        g.addColorStop(0.30, `rgba(246, 210, 150, ${(grow * 0.78).toFixed(2)})`);
        g.addColorStop(0.68, `rgba(${EMBER}, ${(grow * 0.42).toFixed(2)})`);
        g.addColorStop(1, 'rgba(100, 20, 14, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // The Droplet: embroidery-needle trail, propulsion rings, mirror body
    if (canSeeDroplet) {
      const trail = droplet.trail;
      const isDragon = droplet.dragonTimer > 0;
      const isCrit = droplet.critTimer > 0;
      const isClutchCrit = isCrit && droplet.critType === 'clutch';
      const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);
      const zf = Math.max(0.3, camera.zoom);
      if (trail.length > 1) {
        ctx.beginPath();
        ctx.moveTo(trail[0].x, trail[0].y);
        for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
        ctx.lineTo(droplet.x, droplet.y);
        ctx.strokeStyle = isCrit
          ? `rgba(${BRASS}, ${isClutchCrit ? 0.75 : 0.6})`
          : isSnapping
            ? 'rgba(235, 243, 250, 0.7)'
            : isDragon
              ? `rgba(${BRASS}, 0.55)`
              : 'rgba(220, 230, 240, 0.22)';
        ctx.lineWidth = (isClutchCrit ? 7 : isCrit || isSnapping ? 6 : isDragon ? 5.5 : 3.2) / zf;
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 255, 255, ${uiState ? 0.92 : 0.20})`;
        ctx.lineWidth = (isCrit || isSnapping || isDragon ? 1.8 : 1.0) / zf;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        for (let i = Math.max(0, trail.length - 28); i < trail.length; i++) {
          if (trail[i].snap) {
            const s = 3.5 / zf;
            ctx.fillRect(trail[i].x - s * 0.5, trail[i].y - s * 0.5, s, s);
          }
        }
      }

      if (isSnapping) {
        const dash = droplet.snapDash;
        ctx.strokeStyle = 'rgba(235, 243, 250, 0.55)';
        ctx.lineWidth = 4 / zf;
        ctx.beginPath();
        ctx.moveTo(dash.startX, dash.startY);
        ctx.lineTo(droplet.x, droplet.y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.2 / zf;
        ctx.beginPath();
        ctx.moveTo(dash.startX, dash.startY);
        ctx.lineTo(dash.targetX, dash.targetY);
        ctx.stroke();

        ctx.lineWidth = 1 / zf;
        ctx.beginPath();
        ctx.arc(dash.targetX, dash.targetY, 20 / Math.max(0.35, camera.zoom), 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isCrit) {
        const critR = (isClutchCrit ? 32 : 24) / Math.max(0.32, camera.zoom);
        const maxDur = droplet.critType === 'sweep' ? 3.0 : 2.2;
        const frac = Math.max(0.05, droplet.critTimer / maxDur);
        ctx.strokeStyle = `rgba(${BRASS}, 0.9)`;
        ctx.lineWidth = (isClutchCrit ? 1.8 : 1.3) / Math.max(0.35, camera.zoom);
        ctx.beginPath();
        ctx.arc(droplet.x, droplet.y, critR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();
      }

      if (isDragon) {
        const pulseR = world.cfg.dragonOverheatRadius * (0.94 + 0.08 * Math.sin(timeSec * 16));
        ctx.strokeStyle = `rgba(${BRASS}, 0.45)`;
        ctx.lineWidth = 1.2 / zf;
        ctx.beginPath();
        ctx.arc(droplet.x, droplet.y, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Propulsion rings: frost -> brass -> ember as each ring expands and fades
      for (let i = 0; i < fx.halos.length; i++) {
        const h = fx.halos[i];
        const p = h.age / h.maxAge;
        const r = 5 + h.maxR * p;
        const a = ((1 - p) * 0.8).toFixed(2);
        const color = p < 0.35 ? `rgba(${FROST}, ${a})` : p < 0.7 ? `rgba(${BRASS}, ${a})` : `rgba(${EMBER}, ${a})`;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.angle);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5 / Math.max(0.35, camera.zoom);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.42, r, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(droplet.x, droplet.y);
      ctx.rotate(droplet.angle);
      const dScale = Math.max(0.42, Math.min(1.18, 0.24 / Math.max(0.14, camera.zoom)));
      const energyFrac = Math.max(0.25, droplet.energy / Math.max(1, world.cfg.energyMax));
      const auraR = Math.max(16 * dScale, 14 / Math.max(0.14, camera.zoom)) * (0.9 + 0.35 * energyFrac);

      const aura = ctx.createRadialGradient(0, 0, 1.5, 0, 0, auraR);
      aura.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
      aura.addColorStop(0.3, isDragon ? `rgba(${BRASS}, 0.42)` : `rgba(225, 235, 245, ${(0.14 + 0.18 * energyFrac).toFixed(2)})`);
      aura.addColorStop(1, 'rgba(225, 235, 245, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(9.5 * dScale, 0);
      ctx.bezierCurveTo(9.5 * dScale, 5.2 * dScale, 1.5 * dScale, 5.8 * dScale, -12.0 * dScale, 0);
      ctx.bezierCurveTo(1.5 * dScale, -5.8 * dScale, 9.5 * dScale, -5.2 * dScale, 9.5 * dScale, 0);
      ctx.closePath();

      const bodyGrad = ctx.createLinearGradient(0, -5.5 * dScale, 0, 5.5 * dScale);
      bodyGrad.addColorStop(0, '#ffffff');
      bodyGrad.addColorStop(0.42, droplet.lastReflectionColor === '#ff6b3d' ? '#d6aa9a' : '#b6c3cf');
      bodyGrad.addColorStop(0.62, '#2a3139');
      bodyGrad.addColorStop(1, '#c9d3dc');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.restore();
    }

    if (uiState && playerSide === 'droplet' && fx.optics.used) {
      drawFirstRow(ctx, fx.optics, camera.zoom, uiState.reducedFx);
    }

    if (uiState) {
      for (let i = 0; i < fx.callouts.length; i++) {
        const co = fx.callouts[i];
        ctx.save();
        ctx.translate(co.x, co.y);
        if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
        ctx.globalAlpha = Math.max(0, 1 - co.age / co.maxAge);
        const cz = Math.max(0.32, camera.zoom);
        ctx.font = `500 ${Math.round((co.size * 0.72) / cz)}px ${MONO}`;
        setSpacing(ctx, 1.5 / cz);
        ctx.textAlign = 'center';
        ctx.fillStyle = co.color;
        ctx.fillText(co.text, 0, 0);
        ctx.restore();
      }
    }

    ctx.restore(); // end lighter
    ctx.restore(); // end world transform

    // Screen-space edge falloff: the battlefield sinks into the dark at its borders.
    drawGlow(ctx, this.edgeTile, W / 2, camera.centerY, edgeRadius, 1);

    // Replays retain the compact fleet banner. Live matches use the opening clock.
    const compactBanner = W < 680;
    const drawBanner = (msg, color, alpha, y) => {
      ctx.save();
      ctx.font = `400 11.5px ${MONO}`;
      setSpacing(ctx, compactBanner ? 0.5 : 2.5);
      ctx.textAlign = 'center';
      const tw = ctx.measureText(msg).width;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(W * 0.5 - tw * 0.5 - 52, y - 4);
      ctx.lineTo(W * 0.5 - tw * 0.5 - 16, y - 4);
      ctx.moveTo(W * 0.5 + tw * 0.5 + 16, y - 4);
      ctx.lineTo(W * 0.5 + tw * 0.5 + 52, y - 4);
      ctx.stroke();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = color;
      ctx.fillText(msg, W * 0.5, y);
      ctx.restore();
    };

    if (uiState?.fleetOpening && !uiState.guideCountdown) {
      drawFleetOpening(ctx, camera, world, uiState.fleetOpening, t);
    } else if (playerSide === 'fleet' && fleetState.endgameClimaxTriggered) {
      const isAlert = fleetState.endgameClimaxBannerTimer > 0;
      const pulse = isAlert ? 0.75 + 0.25 * Math.sin(timeSec * 7) : 0.6;
      drawBanner(isAlert ? t.t(compactBanner ? 'fleetClimaxShort' : 'fleetClimaxBanner') : t.t('fleetClimaxBadge'), `rgb(${BRASS})`, pulse, camera.hudTopPad + (compactBanner ? 20 : 68));
    }

    // The drill marks its detached ships directly, not their original squad centroid.
    if (playerSide === 'droplet' && !uiState?.trainingTargets) {
      this._drawThreatPointers(ctx, world, camera, timeSec, t);
    }

    if (hover && !this.hitTestMinimap(mouse.x, mouse.y, camera, uiState)) {
      const pip = uiState.pipOpen && this.getPipRect(camera);
      if (!pip || mouse.x < pip.x || mouse.x > pip.x + pip.w || mouse.y < pip.y || mouse.y > pip.y + pip.h) {
        const { ship, point } = hover;
        const name = t.lang === 'en' ? ship.nameEn : ship.nameZh;
        const x = Math.max(64, Math.min(W - 64, point.x));
        const top = Math.min(point.y, mouse.y);
        const y = top < camera.hudTopPad + 36 ? Math.max(point.y, mouse.y) + 28 : top - 17;
        drawWorldLabel(ctx, name, x, y, 1, false, '#ffe6a3', 13, 500, true);
      }
    }

    lights?.draw(ctx, camera, world, uiState, t.lang === 'en');

    if ((playerSide === 'droplet' || playerSide === 'fleet') && uiState && uiState.pipOpen) {
      this._drawOpticalPiP(ctx, world, camera, fx, uiState, canSeeDroplet, timeSec, t);
    }

    if ((playerSide === 'droplet' || playerSide === 'fleet') && uiState && uiState.minimapOpen) {
      this._drawMinimap(ctx, world, camera, uiState, canSeeDroplet, timeSec, t);
    }

    // Tactical slow-mo: the world dims at the edges and time is written down, nothing more.
    if (uiState && uiState.slowMoAlpha > 0.04) {
      const a = Math.min(1, uiState.slowMoAlpha);
      ctx.save();
      const sv = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.3, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
      sv.addColorStop(0, 'rgba(0, 0, 0, 0)');
      sv.addColorStop(1, `rgba(0, 0, 0, ${(0.42 * a).toFixed(3)})`);
      ctx.fillStyle = sv;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = `rgba(${INK}, ${(0.14 * a).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(10.5, 10.5, W - 21, H - 21);
      ctx.restore();
      drawBanner(t.t('slowMoBadge'), `rgba(${INK}, 0.85)`, a, camera.portraitRotated ? H - camera.hudBottomPad - 48 : camera.hudTopPad + 46);
    }

    const { chargeEnd, cloudCage } = fleetState;
    if (world.coordinatedFleet && (cloudCage || world.tick < chargeEnd)) {
      const sp = camera.worldToScreen(droplet.x, droplet.y);
      const en = t.lang === 'en';
      const text = cloudCage
        ? (en ? 'SENSORS OFFLINE  ' : '致盲迷航  ') + cloudCage.timer.toFixed(1) + 's'
        : en ? 'INCOMING  ·  Retarget, then dash' : '铸云来袭  ·  换框后穿刺';
      ctx.save();
      ctx.font = '600 12px ' + MONO;
      const half = ctx.measureText(text).width / 2 + 12;
      const x = Math.min(W - half, Math.max(half, sp.x));
      const y = Math.min(H - camera.hudBottomPad - 22, Math.max(camera.hudTopPad + 24, sp.y + (sp.y < H * 0.67 ? 66 : -76)));
      ctx.fillStyle = 'rgba(24,10,6,.93)';
      ctx.fillRect(x - half, y - 14, 2 * half, 28);
      ctx.fillStyle = '#ffad83';
      ctx.fillRect(x - half, y + 13, 2 * half * (cloudCage ? cloudCage.timer / cloudCage.maxTimer : (chargeEnd - world.tick) / 99), 1.5);
      ctx.textAlign = 'center';
      ctx.fillText(text, x, y + 4);
      ctx.restore();
    }

    if (fx.flashAlpha > 0.01) {
      ctx.fillStyle = fx.flashColor;
      ctx.globalAlpha = fx.flashAlpha;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  _drawThreatPointers(ctx, world, camera, timeSec, t) {
    const { droplet, squads, ships } = world;
    const W = camera.width;
    const H = camera.height;
    const padX = 36;
    const padTop = camera.hudTopPad + 8;
    const padBot = camera.hudBottomPad + 8;

    // Gather threat & status centroids:
    // 1) Stage 3 Ahead-Four (red-orange 2s boost -> blazing red 120G)
    // 2) Stage 2 Deep-Sea Ready 3s Yellow Countdown / Stage 1 Deep-Sea Blue Prep / Flare Suppressed
    // 3) Muted Abandoned Derelict squads ("safe to ignore for now — cannot escape!")
    const markers = [];
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.state === ShipState.AHEAD_FOUR) {
        markers.push({
          x: s.x,
          y: s.y,
          kind: s.overGDead ? 'overg' : s.aheadFourTimer < 2.0 ? 'boost' : 'a4',
          count: 1,
          remSec: Math.max(1, Math.ceil(2.0 - s.aheadFourTimer)),
          stalledSec: 0,
        });
        if (markers.length >= 6) break;
      }
    }
    for (let i = 0; i < squads.length; i++) {
      const sq = squads[i];
      const dsCount = sq.prepCount + sq.readyCount;
      if (dsCount > 0) {
        let maxPrep = 0, earliest = Infinity;
        let maxStall = 0;
        let minReadyCd = Infinity;
        let hasReady = sq.readyCount > 0;
        let sumSx = 0;
        let minSy = Infinity;
        let sxCount = 0;
        for (let j = 0; j < sq.shipIds.length; j++) {
          const s = ships[sq.shipIds[j]];
          if (!s) continue;
          if (s.state === ShipState.DEEP_SEA_READY) {
            hasReady = true;
            maxPrep = 1.0;
            const rcd = s.readyCountdown || 0;
            if (rcd < minReadyCd) minReadyCd = rcd;
            const spShip = camera.worldToScreen(s.x, s.y);
            sumSx += spShip.x;
            if (spShip.y < minSy) minSy = spShip.y;
            sxCount++;
          } else if (s.state === ShipState.DEEP_SEA_PREP) {
            const boosted = (world.stats.destroyed + world.stats.escaped) >= world.stats.totalShips * 0.72;
            const rate = (s.microPodBoost || 1) * (boosted ? 1.44 : 1) *
              (s.heroId === 'quantum' || s.heroId === 'bronze' ? 1.18 : 1);
            earliest = Math.min(earliest, (1 - s.prepProgress) * world.cfg.deepSeaTime / rate + s.deepSeaStallTimer);
            if (s.prepProgress > maxPrep) maxPrep = s.prepProgress;
            if (s.deepSeaStallTimer > maxStall) maxStall = s.deepSeaStallTimer;
            const spShip = camera.worldToScreen(s.x, s.y);
            sumSx += spShip.x;
            if (spShip.y < minSy) minSy = spShip.y;
            sxCount++;
          }
        }
        // Show Blue Prep badge from 35% (or anytime during Flare) & Yellow 3s Ignition badge immediately!
        if (droplet.flareTimer > 0 || hasReady || maxPrep >= 0.35) {
          const remSec = hasReady
            ? Math.max(1, Math.ceil(minReadyCd === Infinity ? 0 : minReadyCd))
            : Math.max(1, Math.ceil(earliest));
          markers.push({
            x: sq.cx,
            y: sq.cy,
            anchorSx: sxCount > 0 ? sumSx / sxCount : null,
            anchorTopSy: sxCount > 0 ? minSy : null,
            kind: hasReady ? 'ready' : maxStall > 0.2 ? 'stalled' : 'prep',
            count: dsCount,
            remSec,
            stalledSec: maxStall,
          });
        }
      } else if (sq.abandoned) {
        // Check if powered-down derelict hulls still exist on map -> show soft "safe/derelict" marker!
        let abCount = 0;
        let ax = 0;
        let ay = 0;
        for (let j = 0; j < sq.shipIds.length; j++) {
          const s = ships[sq.shipIds[j]];
          if (s && s.state === ShipState.ABANDONED) {
            abCount++;
            ax += s.x;
            ay += s.y;
          }
        }
        if (abCount > 0) {
          markers.push({
            x: ax / abCount,
            y: ay / abCount,
            kind: 'abandoned',
            count: abCount,
            remSec: 0,
            stalledSec: 0,
          });
        }
      }
    }
    if (markers.length === 0) return;

    ctx.save();
    for (let i = 0; i < markers.length; i++) {
      const m = markers[i];
      const sp = camera.worldToScreen(m.x, m.y);
      const offScreen = sp.x < padX || sp.x > W - padX || sp.y < padTop || sp.y > H - padBot;

      // Never clutter screen edge arrows with powerless abandoned hulls!
      if (offScreen && m.kind === 'abandoned') continue;

      const cx = W * 0.5;
      const cy = H * 0.5;
      const ang = Math.atan2(sp.y - cy, sp.x - cx);
      const px = offScreen
        ? Math.max(padX, Math.min(W - padX, sp.x))
        : (m.anchorSx !== null && m.anchorSx !== undefined ? m.anchorSx : sp.x);
      const py = offScreen
        ? Math.max(padTop, Math.min(H - padBot, sp.y))
        : (m.anchorTopSy !== null && m.anchorTopSy !== undefined
            ? Math.max(padTop + 16, m.anchorTopSy - 18)
            : sp.y - 22);

      const arrowColor =
        m.kind === 'a4' || m.kind === 'boost'
          ? `rgb(${ALERT})`
          : m.kind === 'overg'
            ? `rgb(${VIOLET})`
            : m.kind === 'ready' || m.kind === 'stalled'
              ? `rgb(${READY})`
              : m.kind === 'abandoned'
                ? `rgba(${INK}, 0.4)`
                : `rgb(${PREP})`;
      const labelColor =
        m.kind === 'a4' || m.kind === 'boost'
          ? ALERT_LABEL
          : m.kind === 'overg'
            ? `rgb(${VIOLET})`
            : m.kind === 'ready' || m.kind === 'stalled'
              ? READY_LABEL
              : m.kind === 'abandoned'
                ? `rgba(${INK}, 0.4)`
                : PREP_LABEL;
      const pulse = m.kind === 'abandoned' ? 0.7 : 0.88 + 0.12 * Math.sin(timeSec * 6.5 + i);
      ctx.globalAlpha = pulse;

      if (offScreen) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.strokeStyle = arrowColor;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(-6, -6);
        ctx.lineTo(4, 0);
        ctx.lineTo(-6, 6);
        ctx.stroke();
        ctx.restore();
      } else if (m.kind !== 'a4') {
        ctx.strokeStyle = labelColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(px, py + 7);
        ctx.lineTo(px, py - 2);
        ctx.stroke();

        let tag = '';
        if (m.kind === 'boost') {
          tag = t.lang === 'en' ? `IGNITING  ${m.remSec}s` : `点火加速  ${m.remSec}s`;
        } else if (m.kind === 'overg') {
          tag = t.lang === 'en' ? 'OVER-G · NO SURVIVORS' : '过载死舰 · 无人生还';
        } else if (m.kind === 'ready') {
          tag = t.lang === 'en' ? `LAUNCH ×${m.count}  ${m.remSec}s` : `点火 ×${m.count}  ${m.remSec}s`;
        } else if (m.kind === 'stalled') {
          tag = t.lang === 'en' ? `FLARE HELD  ${Math.ceil(m.stalledSec)}s` : `强光压制  ${Math.ceil(m.stalledSec)}s`;
        } else if (m.kind === 'abandoned') {
          tag = t.lang === 'en' ? `DERELICT ×${m.count}` : `已弃舰 ×${m.count}`;
        } else {
          tag = t.lang === 'en' ? `DEEP-SEA ×${m.count}  ${m.remSec}s` : `深海注液 ×${m.count}  ${m.remSec}s`;
        }
        ctx.font = `500 10.5px ${MONO}`;
        setSpacing(ctx, 1.1);
        ctx.textAlign = 'center';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.98)';
        ctx.shadowBlur = 7;
        ctx.fillStyle = labelColor;
        ctx.fillText(tag, px, py - 7);
        ctx.shadowBlur = 0;
      }
    }
    ctx.restore();
  }

  _drawQueuedKillBox(ctx, activeBox, qBox, camera, t) {
    const z = camera.zoom;
    const color = `rgba(${INK}, 0.55)`;
    ctx.save();
    if (activeBox) {
      ctx.strokeStyle = `rgba(${INK}, 0.28)`;
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([2 / z, 7 / z]);
      ctx.beginPath();
      ctx.moveTo(activeBox.cx, activeBox.cy);
      ctx.lineTo(qBox.cx, qBox.cy);
      ctx.stroke();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1 / z;
    ctx.setLineDash([6 / z, 6 / z]);
    ctx.strokeRect(qBox.minX, qBox.minY, qBox.w, qBox.h);
    ctx.setLineDash([]);
    ctx.restore();
    const label = `${t.t('boxQueued')}  ${qBox.grade}  ·  ${t.t('boxShips', { n: qBox.count })}`;
    drawBoxLabel(ctx, label, qBox, camera, color, 10.5);
  }

  // Shared frame language for kill boxes and breakout boxes: faint full outline, firm corner marks.
  strokeBracketFrame(ctx, box, color, z, cornerPx = 22) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.26;
    ctx.lineWidth = 1 / z;
    ctx.strokeRect(box.minX, box.minY, box.w, box.h);
    ctx.globalAlpha = 1;
    const cLen = Math.min(box.w * 0.22, box.h * 0.22, cornerPx / z);
    ctx.lineWidth = 1.6 / z;
    ctx.beginPath();
    ctx.moveTo(box.minX, box.minY + cLen); ctx.lineTo(box.minX, box.minY); ctx.lineTo(box.minX + cLen, box.minY);
    ctx.moveTo(box.maxX - cLen, box.minY); ctx.lineTo(box.maxX, box.minY); ctx.lineTo(box.maxX, box.minY + cLen);
    ctx.moveTo(box.minX, box.maxY - cLen); ctx.lineTo(box.minX, box.maxY); ctx.lineTo(box.minX + cLen, box.maxY);
    ctx.moveTo(box.maxX - cLen, box.maxY); ctx.lineTo(box.maxX, box.maxY); ctx.lineTo(box.maxX, box.maxY - cLen);
    ctx.stroke();
  }

  _drawKillBox(ctx, box, camera, timeSec, t, isPreview, isQueuePreview = false, hideLabel = false) {
    const z = camera.zoom;
    const color = isQueuePreview
      ? `rgba(${INK}, 0.6)`
      : box.isAuto
        ? `rgba(${INK}, 0.4)`
        : (GRADE_COLORS[box.grade] || GRADE_COLORS['-']);

    ctx.save();
    ctx.fillStyle = isPreview
      ? (box.grade === 'C' && !isQueuePreview ? `rgba(${EMBER}, 0.05)` : `rgba(${INK}, 0.035)`)
      : `rgba(${INK}, ${box.isAuto ? 0.012 : 0.022})`;
    ctx.fillRect(box.minX, box.minY, box.w, box.h);

    if (box.isAuto || isQueuePreview) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([6 / z, 8 / z]);
      ctx.strokeRect(box.minX, box.minY, box.w, box.h);
      ctx.setLineDash([]);
    } else {
      this.strokeBracketFrame(ctx, box, color, z);

      if (!isPreview) {
        const scanY = box.minY + ((timeSec * 0.5) % 1) * box.h;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.1;
        ctx.lineWidth = 1 / z;
        ctx.beginPath();
        ctx.moveTo(box.minX, scanY);
        ctx.lineTo(box.maxX, scanY);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    if (isPreview && box.previewPath && box.previewPath.length > 1) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([4 / z, 5 / z]);
      ctx.beginPath();
      ctx.moveTo(box.previewPath[0].x, box.previewPath[0].y);
      for (let i = 1; i < box.previewPath.length; i++) {
        ctx.lineTo(box.previewPath[i].x, box.previewPath[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      if (!isQueuePreview) {
        const [a, b] = box.previewPath;
        const part = Math.min(1, 18 / (z * Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))));
        ctx.lineWidth = 2 / z;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + part * (b.x - a.x), a.y + part * (b.y - a.y));
        ctx.stroke();
      }
    }
    ctx.restore();

    if (hideLabel) return;
    const label = isPreview
      ? `${isQueuePreview ? `${t.t('boxQueued')}  ·  ` : ''}${t.t('boxShips', { n: box.count })}  ·  ${t.t(box.gradeKey)}`
      : `${box.isAuto ? t.t('boxAuto') : `${t.t('boxActive')}  ${box.grade}`}  ·  ${t.t('boxShips', { n: box.remainingCount })}`;
    drawBoxLabel(ctx, label, box, camera, color, 11, isPreview && t.t('boxShips', { n: box.count }));
  }

  _drawBreakoutSpacing(ctx, boxes, preview, tick, camera, ships) {
    // Boxes are appended in order. Only the current gesture or latest manual order
    // needs a ruler. Using simulation ticks keeps the fade in sync with replays.
    let from = preview;
    for (let i = boxes.length - 1; !from && i >= 0; i--) {
      if (!boxes[i].isAuto) from = boxes[i];
    }
    if (!from) return;
    const age = preview ? 0 : tick - from.createdTick;
    const hold = 2 * 60, fade = 0.5 * 60;
    if (age >= hold + fade) return;

    // Match the live fleet centroid even when the drag only clips the formation.
    let { cx, cy } = from;
    if (preview?.shipIds.length) {
      cx = cy = 0;
      for (const id of preview.shipIds) {
        cx += ships[id].x;
        cy += ships[id].y;
      }
      cx /= preview.shipIds.length;
      cy /= preview.shipIds.length;
    }

    const { zoom, portraitRotated } = camera;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, (hold + fade - age) / fade);
    ctx.setLineDash([2 / zoom, 8 / zoom]);
    ctx.lineWidth = 1 / zoom;
    for (const to of boxes) {
      if (to.isAuto || to === from) continue;
      const dist = Math.hypot(cx - to.cx, cy - to.cy);
      const wide = dist >= 2400;
      ctx.strokeStyle = wide ? `rgba(${INK}, 0.34)` : `rgba(${INK}, 0.16)`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(to.cx, to.cy);
      ctx.stroke();
      const x = (cx + to.cx) / 2 - (portraitRotated ? 4 / zoom : 0);
      const y = (cy + to.cy) / 2 - (portraitRotated ? 0 : 4 / zoom);
      drawWorldLabel(ctx, `${distanceKm.format(dist)} km`, x, y, zoom, portraitRotated,
        wide ? `rgb(${INK})` : `rgba(${INK}, 0.78)`, 11, 500, true);
    }
    ctx.restore();
  }

  _drawBreakoutBox(ctx, box, camera, timeSec, t, isPreview, hideLabel = false, slotStatus = '') {
    const z = camera.zoom;
    const color = slotStatus ? ALERT_LABEL : box.isAuto
      ? `rgba(${INK}, 0.42)`
      : (GRADE_COLORS[box.grade] || GRADE_COLORS['-']);

    ctx.save();
    ctx.fillStyle = isPreview
      ? (box.grade === 'C' ? `rgba(${EMBER}, 0.05)` : `rgba(${INK}, 0.035)`)
      : box.readyCount > 0 ? `rgba(${READY}, 0.05)` : `rgba(${PREP}, 0.04)`;
    ctx.fillRect(box.minX, box.minY, box.w, box.h);

    if (box.isAuto || slotStatus) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([6 / z, 8 / z]);
      ctx.strokeRect(box.minX, box.minY, box.w, box.h);
      ctx.setLineDash([]);
    } else {
      this.strokeBracketFrame(ctx, box, color, z, 20);
    }

    // Deep-sea charge progress along the bottom edge
    if (!isPreview) {
      const prog = Math.max(0.02, Math.min(1, box.maxPrep || 0));
      const barH = 2 / z;
      ctx.fillStyle = `rgba(${INK}, 0.08)`;
      ctx.fillRect(box.minX, box.maxY + 4 / z, box.w, barH);
      ctx.fillStyle = box.readyCount > 0 ? `rgb(${READY})` : `rgb(${PREP})`;
      ctx.fillRect(box.minX, box.maxY + 4 / z, box.w * prog, barH);

      if (!box.isAuto && (box.aggro || 0) >= 1.8) {
        const hp = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(timeSec * 6));
        ctx.strokeStyle = `rgba(${EMBER}, ${hp.toFixed(2)})`;
        ctx.lineWidth = 1 / z;
        ctx.setLineDash([3 / z, 6 / z]);
        const pad = 10 / z;
        ctx.strokeRect(box.minX - pad, box.minY - pad, box.w + pad * 2, box.h + pad * 2);
        ctx.setLineDash([]);
      }
    }
    ctx.restore();
    if (hideLabel) return;

    let label = '';
    if (isPreview) {
      label = !box.count ? t.t('boxEmpty') : t.t('boxShips', { n: box.count }) + '  ·  ' +
        t.t('breakoutGrade' + box.grade, { speed: box.speedMult.toFixed(2) });
    } else {
      const pct = Math.round((box.maxPrep || 0) * 100);
      const statusTxt = box.readyCount > 0 ? (t.lang === 'en' ? 'IGNITION' : '即将点火') : `${pct}%`;
      const heatTag = !box.isAuto && (box.aggro || 0) >= 1.8 ? (t.lang === 'en' ? '  ·  BEACON' : '  ·  高热引敌') : '';
      label = box.isAuto
        ? `${t.t('breakoutBoxAuto')}  ·  ${t.t('boxShips', { n: box.aliveCount })}  ·  ${statusTxt}`
        : `${camera.portraitRotated ? '' : t.t('breakoutBoxActive') + '  '}${box.grade}  ·  ${t.t('boxShips', { n: box.aliveCount })}  ·  ${statusTxt}${heatTag}`;
    }
    drawBoxLabel(ctx, label, box, camera, !isPreview && box.readyCount > 0 ? `rgb(${BRASS})` : color, 10.5,
      isPreview && t.t('boxShips', { n: box.count }), slotStatus);
  }

  getPipRect(camera) {
    const W = camera.width;
    const H = camera.height;
    const availH = Math.max(160, H - camera.hudTopPad - camera.hudBottomPad - 24);
    if (W < 780) {
      const size = Math.min(156, Math.max(126, Math.round(availH * 0.34)));
      return { x: 10, y: camera.hudTopPad + 8, w: size, h: size };
    }
    const size = Math.round(Math.max(196, Math.min(256, W * 0.185, availH * 0.52)));
    return { x: 14, y: camera.hudTopPad + 12, w: size, h: size };
  }

  _drawOpticalPiP(ctx, world, camera, fx, uiState, canSeeDroplet, timeSec, t) {
    const rect = this.getPipRect(camera);
    const { x, y, w, h } = rect;
    const { droplet } = world;
    const en = t.lang === 'en';

    // Continuous zoom synchronization: PiP ALWAYS renders the REAL world around The Droplet,
    // zooming deeper seamlessly as the player zooms in (capped at 2.45 so nearby warships & collisions stay squarely in frame!)
    const boost = uiState.pipBoost ? 1.85 : 1.0;
    const pipZoom = Math.max(0.76, Math.min(2.45, camera.zoom * 4.8 * boost));
    const isMacro = pipZoom >= 1.55;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.fillStyle = 'rgba(5, 5, 6, 0.94)';
    ctx.fill();
    ctx.save();
    ctx.clip();

    if (!canSeeDroplet) {
      ctx.fillStyle = '#050506';
      ctx.fillRect(x, y, w, h);
      const scanY = y + ((timeSec * 0.4) % 1) * h;
      ctx.strokeStyle = `rgba(${INK}, 0.12)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, scanY);
      ctx.lineTo(x + w, scanY);
      ctx.stroke();
      ctx.font = `400 10px ${MONO}`;
      setSpacing(ctx, 2);
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(${INK}, 0.4)`;
      ctx.fillText(en ? 'NO OPTICAL LOCK' : '光学未锁定', x + w * 0.5, y + h * 0.5);
    } else {
      const clip = uiState.scopeClip;
      const offset = clip && world.tick - clip.tick;
      const anchored = clip && world.playerSide === 'droplet' && Number.isFinite(clip.x) && Number.isFinite(clip.y) && offset >= -7 && offset <= 12;
      const simple = uiState.reducedFx || fx.lowPerfMode;
      this._drawPipRealWorld(ctx, world, fx, rect, pipZoom, timeSec, simple, anchored ? clip : null);
      if (world.fleetState.cloudCage) drawMetalStorm(ctx, rect, world.fleetState.cloudCage, simple);
    }
    ctx.restore();

    // Instrument labels sit inside the frame corners, no header bars.
    const magStr = `${(pipZoom * 10).toFixed(0)}×`;
    ctx.font = `400 9.5px ${MONO}`;
    setSpacing(ctx, 1.6);
    ctx.textAlign = 'left';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    ctx.shadowBlur = 4;
    ctx.fillStyle = isMacro ? `rgba(${BRASS}, 0.85)` : `rgba(${INK}, 0.55)`;
    ctx.fillText(isMacro ? (en ? `MACRO ${magStr}` : `微距 ${magStr}`) : (en ? `OPTICAL ${magStr}` : `光学 ${magStr}`), x + 9, y + 15);

    const underFire = canSeeDroplet && droplet.deflectTimer > 0;
    const inDragon = droplet.dragonTimer > 0;
    const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);
    let statusTxt = !canSeeDroplet
      ? (en ? 'SEARCHING' : '搜索中')
      : (en ? '2.7 K · DAMAGE 0.000%' : '表温 2.7 K · 损伤 0.000%');
    let statusColor = `rgba(${INK}, 0.42)`;
    if (canSeeDroplet && world.fleetState.cloudCage) {
      statusTxt = en ? 'METAL CLOUD' : '金属云遮蔽';
      statusColor = '#ffd3a6';
    } else if (underFire) {
      statusTxt = en ? 'DEFLECTED · 0.000%' : '弹幕弹开 · 0.000%';
      statusColor = `rgba(${BRASS}, 0.9)`;
    } else if (canSeeDroplet && isSnapping) {
      statusTxt = en ? 'APEX SNAP' : '锐角穿刺';
      statusColor = 'rgba(245, 248, 251, 0.9)';
    } else if (canSeeDroplet && inDragon) {
      statusTxt = en ? 'SILVER DRAGON' : '银光巨龙';
      statusColor = `rgba(${BRASS}, 0.9)`;
    } else if (canSeeDroplet && droplet.flareTimer > 0) {
      statusTxt = en ? 'SOLAR FLARE' : '强光扫描';
      statusColor = 'rgba(245, 248, 251, 0.85)';
    }
    ctx.fillStyle = statusColor;
    ctx.fillText(statusTxt, x + 9, y + h - 9, w - 18);
    ctx.shadowBlur = 0;

    ctx.strokeStyle = underFire ? `rgba(${BRASS}, 0.55)` : `rgba(${INK}, 0.16)`;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    const bLen = 9;
    ctx.strokeStyle = isMacro ? `rgba(${BRASS}, 0.8)` : `rgba(${INK}, 0.6)`;
    ctx.beginPath();
    ctx.moveTo(x, y + bLen); ctx.lineTo(x, y); ctx.lineTo(x + bLen, y);
    ctx.moveTo(x + w - bLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + bLen);
    ctx.moveTo(x, y + h - bLen); ctx.lineTo(x, y + h); ctx.lineTo(x + bLen, y + h);
    ctx.moveTo(x + w - bLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - bLen);
    ctx.stroke();

    ctx.restore();
  }

  // Unified Continuous Zoom-Synced Real-World Optical Scope (always mirrors live attacks, kills & mirror hull detail!)
  _drawPipRealWorld(ctx, world, fx, rect, pipZoom, timeSec, simple, anchor) {
    const { x, y, w, h } = rect;
    const { droplet, ships, debrisClouds } = world;
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const halfSpan = (Math.max(w, h) * 0.58) / pipZoom;
    const isMacro = pipZoom >= 1.65;

    // Subtle forward lead so incoming enemy warships right ahead of the Droplet's nose are always visible in frame!
    const leadDist = Math.max(14, 28 / Math.max(1, pipZoom * 0.7));
    const leadX = droplet.x + Math.cos(droplet.angle) * leadDist;
    const leadY = droplet.y + Math.sin(droplet.angle) * leadDist;
    if (anchor) {
      // The main map keeps following. Only the highlight scope holds the real impact site.
      this.pipCamX = anchor.x;
      this.pipCamY = anchor.y;
      this.pipInit = true;
    } else if (!this.pipInit || Math.hypot(leadX - this.pipCamX, leadY - this.pipCamY) > 360) {
      this.pipCamX = leadX;
      this.pipCamY = leadY;
      this.pipInit = true;
    } else {
      const followRate = isMacro ? 0.52 : 0.30;
      this.pipCamX += (leadX - this.pipCamX) * followRate;
      this.pipCamY += (leadY - this.pipCamY) * followRate;
    }

    // Deep space background with subtle warm glow if Droplet is inside molten debris clouds
    const cloudHeat = Math.min(1, droplet.inCloudDensity * 1.15 + (droplet.dragonTimer > 0 ? 0.55 : 0));
    if (cloudHeat > 0.12) {
      const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.72);
      bg.addColorStop(0, `rgba(${Math.round(18 + 60 * cloudHeat)}, ${Math.round(12 + 20 * cloudHeat)}, ${Math.round(12 + 10 * cloudHeat)}, 1)`);
      bg.addColorStop(1, '#050506');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = '#050506';
    }
    ctx.fillRect(x, y, w, h);

    // Clean star-dot-free PiP deep-space backdrop (high contrast for ships & reflections)

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(pipZoom, pipZoom);
    ctx.translate(-this.pipCamX, -this.pipCamY);

    // Subtle tactical reference grid (adapts grid spacing to zoom!)
    const gridStep = pipZoom >= 2.2 ? 40 : 100;
    const gStartX = Math.floor((this.pipCamX - halfSpan) / gridStep) * gridStep;
    const gEndX = this.pipCamX + halfSpan;
    const gStartY = Math.floor((this.pipCamY - halfSpan) / gridStep) * gridStep;
    const gEndY = this.pipCamY + halfSpan;
    ctx.strokeStyle = `rgba(${INK}, 0.035)`;
    ctx.lineWidth = 1 / pipZoom;
    ctx.beginPath();
    for (let gx = gStartX; gx <= gEndX; gx += gridStep) {
      ctx.moveTo(gx, gStartY);
      ctx.lineTo(gx, gEndY);
    }
    for (let gy = gStartY; gy <= gEndY; gy += gridStep) {
      ctx.moveTo(gStartX, gy);
      ctx.lineTo(gEndX, gy);
    }
    ctx.stroke();

    // Nearby molten debris clouds
    for (let i = 0; i < debrisClouds.length; i++) {
      const c = debrisClouds[i];
      if (Math.abs(c.x - this.pipCamX) > halfSpan + c.r || Math.abs(c.y - this.pipCamY) > halfSpan + c.r) continue;
      const ig = c.ignitedTimer > 0 ? Math.min(1, c.ignitedTimer) : 0;
      const g = ctx.createRadialGradient(c.x, c.y, 4, c.x, c.y, c.r);
      if (ig > 0.05) {
        g.addColorStop(0, `rgba(255, 244, 226, ${(0.6 * ig).toFixed(2)})`);
        g.addColorStop(0.5, `rgba(${EMBER}, ${(0.4 * ig).toFixed(2)})`);
        g.addColorStop(1, 'rgba(100, 20, 20, 0)');
      } else {
        g.addColorStop(0, `rgba(150, 82, 66, ${(c.alpha * 0.3).toFixed(2)})`);
        g.addColorStop(1, 'rgba(40, 25, 32, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Kill-Box boundary visible inside PiP
    if (droplet.activeBox) {
      const b = droplet.activeBox;
      ctx.strokeStyle = b.isAuto ? `rgba(${INK}, 0.25)` : (GRADE_COLORS[b.grade] || GRADE_COLORS['-']);
      ctx.lineWidth = 1 / pipZoom;
      ctx.setLineDash([8 / pipZoom, 6 / pipZoom]);
      ctx.strokeRect(b.minX, b.minY, b.w, b.h);
      ctx.setLineDash([]);
    }

    // Real Star-Destroyer Stellar Warships (100% unified hull silhouette with main view, supersampled in PiP!)
    const nearIds = world.grid.queryAABB(
      this.pipCamX - halfSpan,
      this.pipCamY - halfSpan,
      this.pipCamX + halfSpan,
      this.pipCamY + halfSpan,
      44,
      []
    );
    const spriteAspect = 68 / 160;
    for (let i = 0; i < nearIds.length; i++) {
      const s = ships[nearIds[i]];
      if (!s || s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
      const isA4 = s.state === ShipState.AHEAD_FOUR;
      const isDS = s.state === ShipState.DEEP_SEA_PREP || s.state === ShipState.DEEP_SEA_READY;
      const shipW = s.heroId ? 33.0 : 26.5;
      const shipH = shipW * spriteAspect;

      ctx.save();
      ctx.translate(s.x, s.y);
      if (droplet.dragonTimer > 0 && !simple) {
        // Short, depth-weighted streaks. Keep the probe itself sharp.
        ctx.save();
        ctx.rotate(droplet.angle);
        ctx.fillStyle = 'rgba(195,225,252,.32)';
        ctx.fillRect(0, -.65, -12 - (s.id % 5) * 4, 1.3);
        ctx.restore();
      }
      if (s.kamikazeTimer > 0 && !simple) {
        // Charged wakes follow actual converging ships, including glancing misses.
        ctx.save();
        ctx.rotate(Math.atan2(s.vy, s.vx));
        const wake = ctx.createLinearGradient(-120, 0, -10, 0);
        wake.addColorStop(0, 'transparent');
        wake.addColorStop(1, '#ffab69');
        ctx.fillStyle = wake;
        ctx.fillRect(-120, -1.2, 108, 2.4);
        ctx.restore();
      }
      ctx.rotate(s.angle);

      // Thruster plume behind recessed stern (powered-down ABANDONED stay dark; Over-G dead glow violet; kamikaze & living Ahead-Four burn fiery crimson-gold!)
      if (s.state !== ShipState.ABANDONED && (isA4 || s.kamikazeTimer > 0 || s.state === ShipState.MANEUVER || isMacro)) {
        const isKamikaze = s.kamikazeTimer > 0;
        const isOverG = isA4 && Boolean(s.overGDead);
        const isRedBoost = isKamikaze || (isA4 && !isOverG && s.aheadFourTimer < 2.0);
        const tail = isKamikaze ? 58 : isA4 ? (isRedBoost ? 34 : 48) : s.state === ShipState.MANEUVER ? 12 : 5.5;
        const sternX = -shipW * 0.42;
        const tg = ctx.createLinearGradient(sternX, 0, sternX - tail, 0);
        if (isOverG) {
          tg.addColorStop(0, '#ece6f4');
          tg.addColorStop(0.35, `rgba(${VIOLET}, 0.85)`);
          tg.addColorStop(1, `rgba(${VIOLET}, 0)`);
        } else if (isRedBoost) {
          tg.addColorStop(0, '#f6dcc0');
          tg.addColorStop(0.35, `rgba(${EMBER}, 0.9)`);
          tg.addColorStop(1, `rgba(${EMBER}, 0)`);
        } else {
          tg.addColorStop(0, isA4 ? '#ffffff' : `rgba(${FROST}, 0.8)`);
          tg.addColorStop(1, `rgba(${FROST}, 0)`);
        }
        ctx.strokeStyle = tg;
        ctx.lineWidth = isA4 ? 4.4 : 2.2;
        ctx.beginPath();
        ctx.moveTo(sternX, 0);
        ctx.lineTo(sternX - tail, 0);
        ctx.stroke();
      }

      const sprite = this._getShipSprite(s);
      if (sprite) {
        ctx.drawImage(sprite, -shipW * 0.485, -shipH * 0.5, shipW, shipH);
      }
      ctx.restore();

      if (isDS) {
        const isReadyOrStalled = s.deepSeaStallTimer > 0 || s.state === ShipState.DEEP_SEA_READY;
        const pipCol = isReadyOrStalled ? READY : PREP;
        const pipR = shipW * 0.68;
        ctx.save();
        ctx.fillStyle = `rgba(${pipCol}, ${s.state === ShipState.DEEP_SEA_READY ? 0.13 : 0.1})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, pipR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(${pipCol}, 0.34)`;
        ctx.lineWidth = 1.0 / Math.sqrt(pipZoom);
        ctx.beginPath();
        ctx.arc(s.x, s.y, pipR, 0, Math.PI * 2);
        ctx.stroke();
        if (s.deepSeaStallTimer > 0) ctx.setLineDash([4 / Math.sqrt(pipZoom), 4 / Math.sqrt(pipZoom)]);
        ctx.strokeStyle = `rgb(${pipCol})`;
        ctx.lineWidth = 1.8 / Math.sqrt(pipZoom);
        ctx.beginPath();
        ctx.arc(s.x, s.y, pipR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.1, s.prepProgress));
        ctx.stroke();
        ctx.restore();
      }
    }

    drawSeveredHulls(ctx, fx.optics, this.shipSprites, simple);

    // Additive FX inside real-world PiP (embers, tracers, shockwaves, nuclear fireballs, trail, halos)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < fx.embers.length; i++) {
      const e = fx.embers[i];
      if (Math.abs(e.x - this.pipCamX) > halfSpan || Math.abs(e.y - this.pipCamY) > halfSpan) continue;
      ctx.globalAlpha = Math.max(0, 1 - e.age / e.maxAge) * 0.9;
      ctx.fillStyle = e.color;
      const es = Math.max(1.2, 2.8 / Math.sqrt(pipZoom));
      ctx.fillRect(e.x - es * 0.5, e.y - es * 0.5, es, es);
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < fx.tracers.length; i++) {
      const tr = fx.tracers[i];
      ctx.globalAlpha = 1 - tr.age / tr.maxAge;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 2.0 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.moveTo(tr.x0, tr.y0);
      ctx.lineTo(tr.x1, tr.y1);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < fx.shockwaves.length; i++) {
      const sw = fx.shockwaves[i];
      if (Math.abs(sw.x - this.pipCamX) > halfSpan + sw.maxR || Math.abs(sw.y - this.pipCamY) > halfSpan + sw.maxR) continue;
      const p = sw.age / sw.maxAge;
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = (1 - p) * 0.8;
      ctx.lineWidth = 2.2 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.maxR * p, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.globalAlpha = simple ? .34 : .58;
    for (let i = 0; i < fx.fireballs.length; i++) {
      const fb = fx.fireballs[i];
      if (Math.abs(fb.x - this.pipCamX) > halfSpan + fb.maxR || Math.abs(fb.y - this.pipCamY) > halfSpan + fb.maxR) continue;
      const p = fb.age / fb.maxAge;
      const grow = p < 0.32 ? p / 0.32 : 1 - (p - 0.32) / 0.68;
      const r = Math.max(2, fb.maxR * grow * (isMacro ? 0.52 : 0.65));
      const g = ctx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${(grow * 0.96).toFixed(2)})`);
      g.addColorStop(0.35, fb.isSpearCut ? `rgba(226, 236, 244, ${(grow * 0.75).toFixed(2)})` : `rgba(246, 210, 150, ${(grow * 0.78).toFixed(2)})`);
      g.addColorStop(1, 'rgba(110, 22, 14, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    // Recent embroidery polyline trail
    const trail = droplet.trail;
    const startIdx = Math.max(0, trail.length - 55);
    if (trail.length - startIdx > 1) {
      ctx.beginPath();
      ctx.moveTo(trail[startIdx].x, trail[startIdx].y);
      for (let i = startIdx + 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.lineTo(droplet.x, droplet.y);
      ctx.strokeStyle = droplet.dragonTimer > 0 ? `rgba(${BRASS}, 0.6)` : 'rgba(220, 230, 240, 0.28)';
      ctx.lineWidth = 3.0 / Math.sqrt(pipZoom);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.0 / Math.sqrt(pipZoom);
      ctx.stroke();
    }

    if (!simple) for (const turn of fx.optics.turns) {
      ctx.save();
      ctx.translate(turn.x, turn.y);
      ctx.rotate(turn.angle);
      ctx.globalAlpha = 1 - turn.age / .24;
      ctx.strokeStyle = '#badefa';
      ctx.lineWidth = 1.3 / pipZoom;
      ctx.beginPath();
      ctx.moveTo(-5, -6);
      ctx.lineTo(1, 0);
      ctx.lineTo(-5, 6);
      ctx.stroke();
      ctx.restore();
    }

    // Blue -> Yellow -> Red tail propulsion halos in real world space
    for (let i = 0; i < fx.halos.length; i++) {
      const hl = fx.halos[i];
      if (Math.abs(hl.x - this.pipCamX) > halfSpan || Math.abs(hl.y - this.pipCamY) > halfSpan) continue;
      const p = hl.age / hl.maxAge;
      const r = 3 + hl.maxR * 0.50 * p;
      ctx.save();
      ctx.translate(hl.x, hl.y);
      ctx.rotate(hl.angle);
      ctx.strokeStyle = p < 0.35 ? `rgba(${FROST},${((1 - p) * 0.8).toFixed(2)})` : p < 0.7 ? `rgba(${BRASS},${((1 - p) * 0.8).toFixed(2)})` : `rgba(${EMBER},${((1 - p) * 0.8).toFixed(2)})`;
      ctx.lineWidth = 1.2 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.38, r, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end lighter

    // Draw the REAL Strong-Interaction Mirror Droplet at (droplet.x, droplet.y) with macro chrome reflections & human attack deflections!
    this._drawMacroMirrorDroplet(ctx, world, pipZoom, timeSec, nearIds, fx, simple);

    ctx.restore(); // end world transform

    // Subtle optical center reticle ticks
    ctx.strokeStyle = `rgba(${INK}, 0.16)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy); ctx.lineTo(cx - 7, cy);
    ctx.moveTo(cx + 7, cy); ctx.lineTo(cx + 16, cy);
    ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy - 7);
    ctx.moveTo(cx, cy + 7); ctx.lineTo(cx, cy + 16);
    ctx.stroke();
  }

  // High-detail real-world Mirror Teardrop (scales seamlessly from tactical to macro super-closeup!)
  _drawMacroMirrorDroplet(ctx, world, pipZoom, timeSec, near, fx, simple) {
    const { droplet } = world;
    const isMacro = pipZoom >= 1.5;
    const cloudHeat = Math.min(1, droplet.inCloudDensity * 1.15 + (droplet.dragonTimer > 0 ? 0.65 : 0));
    const impact = Math.min(1, droplet.impactFlashTimer / 0.24) * (simple ? .16 : .50);
    const deflect = Math.min(1, droplet.deflectTimer / 1.4);
    const glare = Math.min(1, droplet.laserGlareTimer / 1.0 + (droplet.flareTimer > 0 ? 0.45 : 0));
    const isDragon = droplet.dragonTimer > 0;
    const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);

    ctx.save();
    ctx.translate(droplet.x, droplet.y);
    ctx.rotate(droplet.angle);

    // Sleek mirror teardrop proportionate to the towering Star Destroyers (still showcases mirror reflections & sparks!)
    const dScale = isMacro ? 0.80 : 0.72;
    ctx.scale(dScale, dScale);

    const traceHull = () => {
      ctx.beginPath();
      ctx.moveTo(12.5, 0);
      ctx.bezierCurveTo(12.5, 6.4, 5.5, 7.6, -2.0, 4.8);
      ctx.bezierCurveTo(-7.5, 2.7, -12.5, 1.0, -16.5, 0);
      ctx.bezierCurveTo(-12.5, -1.0, -7.5, -2.7, -2.0, -4.8);
      ctx.bezierCurveTo(5.5, -7.6, 12.5, -6.4, 12.5, 0);
      ctx.closePath();
    };

    // Ambient chrome glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const aura = ctx.createRadialGradient(2, 0, 1, 0, 0, 20);
    aura.addColorStop(0, isDragon ? `rgba(${BRASS}, 0.4)` : isSnapping ? 'rgba(240, 246, 252, 0.45)' : 'rgba(220, 232, 244, 0.2)');
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Liquid-mercury mirror surface + live clipped reflections
    ctx.save();
    traceHull();
    ctx.clip();

    const baseGrad = ctx.createLinearGradient(0, -7.5, 0, 7.5);
    baseGrad.addColorStop(0.0, '#e9eef3');
    baseGrad.addColorStop(0.20, '#ffffff');
    baseGrad.addColorStop(0.38, '#8494a3');
    baseGrad.addColorStop(0.54, '#0b0e12');
    baseGrad.addColorStop(0.78, '#3a434d');
    baseGrad.addColorStop(1.0, '#d6dee6');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(-18, -9, 32, 18);

    // Molten nebula reflection across mirror belly
    if (cloudHeat > 0.08) {
      const mg = ctx.createLinearGradient(-10, 7, 10, -2);
      mg.addColorStop(0, `rgba(255, 78, 36, ${(0.72 * cloudHeat).toFixed(2)})`);
      mg.addColorStop(0.55, `rgba(255, 195, 76, ${(0.55 * cloudHeat).toFixed(2)})`);
      mg.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(-17, -8, 30, 16);
    }

    // Nuclear fireball reflection flash on the nose at the exact moment of piercing a warship!
    if (impact > 0.04) {
      const ig = ctx.createRadialGradient(10.5, 0, 0.5, 7, 0, 15);
      ig.addColorStop(0, `rgba(255, 255, 255, ${(0.98 * impact).toFixed(2)})`);
      ig.addColorStop(0.45, `rgba(255, 215, 110, ${(0.78 * impact).toFixed(2)})`);
      ig.addColorStop(1, 'rgba(255, 90, 35, 0)');
      ctx.fillStyle = ig;
      ctx.fillRect(-17, -8, 30, 16);
    }

    drawGlints(ctx, droplet, world.ships, near, fx, simple);

    // Specular upper-dome highlight ribbon
    const hi = ctx.createRadialGradient(6, -3.5, 0.3, 5, -2.8, 7);
    hi.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    hi.addColorStop(0.5, 'rgba(220, 246, 255, 0.45)');
    hi.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = hi;
    ctx.beginPath();
    ctx.ellipse(5.5, -3, 6, 2.2, -0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Fresnel chrome rim
    traceHull();
    ctx.strokeStyle = impact > 0.2 ? '#fff4e4' : 'rgba(240, 245, 250, 0.9)';
    ctx.lineWidth = Math.max(0.4, 1.1 / pipZoom);
    ctx.stroke();

    // Canon Zero-Damage Human Attack Effects (live on the real Droplet!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Human Laser Glare reflecting off mirror dome
    if (glare > 0.05) {
      ctx.strokeStyle = `rgba(230, 240, 248, ${(0.8 * glare).toFixed(2)})`;
      ctx.lineWidth = 1.4 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.moveTo(26, -16);
      ctx.lineTo(9, -3);
      ctx.lineTo(20, -21);
      ctx.stroke();

      const fg = ctx.createRadialGradient(9, -3, 0, 9, -3, 7 * glare);
      fg.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * glare).toFixed(2)})`);
      fg.addColorStop(1, 'rgba(230, 240, 248, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(9, -3, 7 * glare, 0, Math.PI * 2);
      ctx.fill();
    }

    // Human Railgun Kinetic Slugs shattering & ricocheting harmlessly off mirror nose!
    if (deflect > 0.05) {
      for (let k = 0; k < 5; k++) {
        const phase = (timeSec * 4.2 + k * 0.41) % 1;
        const side = k % 2 === 0 ? -1 : 1;
        const hx = 5 + (k % 3) * 2.8;
        const hy = side * (4.0 - (k % 3) * 0.9);
        if (phase < 0.42) {
          const tIn = phase / 0.42;
          const sx = hx + 18 * (1 - tIn);
          const sy = hy + side * 13 * (1 - tIn);
          ctx.strokeStyle = `rgba(${BRASS}, ${(0.9 * deflect).toFixed(2)})`;
          ctx.lineWidth = 1.2 / Math.sqrt(pipZoom);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + 4.5, sy + side * 3);
          ctx.stroke();
        } else {
          const tOut = (phase - 0.42) / 0.58;
          const a = (1 - tOut) * deflect;
          ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(hx, hy, 1.4 * (1 - tOut), 0, Math.PI * 2);
          ctx.fill();
          for (let sp = 0; sp < 3; sp++) {
            const ang = side * (0.55 + sp * 0.48) + 0.3;
            const d0 = 1.2 + tOut * 8;
            const d1 = d0 + 2.8;
            ctx.strokeStyle = sp % 2 === 0 ? `rgba(${BRASS}, ${a.toFixed(2)})` : `rgba(${EMBER}, ${a.toFixed(2)})`;
            ctx.lineWidth = 0.9 / Math.sqrt(pipZoom);
            ctx.beginPath();
            ctx.moveTo(hx + Math.cos(ang) * d0, hy + Math.sin(ang) * d0);
            ctx.lineTo(hx + Math.cos(ang) * d1, hy + Math.sin(ang) * d1);
            ctx.stroke();
          }
        }
      }
    }

    // Silver Dragon plasma / Apex Snap shock cone
    if (isDragon) {
      ctx.strokeStyle = `rgba(${BRASS}, 0.65)`;
      ctx.lineWidth = 1.0 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.moveTo(14.5, 0);
      ctx.bezierCurveTo(10, -8.5 - Math.sin(timeSec * 18) * 0.8, -3, -7.2, -17, -1.6);
      ctx.moveTo(14.5, 0);
      ctx.bezierCurveTo(10, 8.5 + Math.cos(timeSec * 18) * 0.8, -3, 7.2, -17, 1.6);
      ctx.stroke();
    } else if (isSnapping) {
      ctx.strokeStyle = 'rgba(240, 246, 252, 0.85)';
      ctx.lineWidth = 1.3 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.moveTo(15, 0); ctx.lineTo(-11, -10);
      ctx.moveTo(15, 0); ctx.lineTo(-11, 10);
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  // =========================================================================
  // Bottom-Right Warcraft III-Style RTS Tactical Minimap
  // =========================================================================
  getMinimapRect(camera) {
    const W = camera.width;
    const H = camera.height;
    const availH = Math.max(150, H - camera.hudTopPad - camera.hudBottomPad - 24);
    const headerH = 20;
    const footerH = 18;
    // Move above the dock when even the smallest side map would overlap it.
    if (W < 1000) {
      const plot = Math.min(132, Math.max(106, Math.round(availH * 0.30)));
      const w = plot + 8;
      const h = plot + headerH + footerH;
      return {
        compact: true,
        x: W - w - 10,
        y: H - camera.hudBottomPad - h - 30,
        w,
        h,
        plotX: W - w - 6,
        plotY: H - camera.hudBottomPad - h - 30 + headerH,
        plotSize: plot,
        headerH,
        footerH,
      };
    }
    const plot = Math.round(Math.max(166, Math.min(204, W * 0.145, availH * 0.38)));
    const w = plot + 8;
    const h = plot + headerH + footerH;
    const x = W - w - 14;
    const y = H - h - 34;
    return { x, y, w, h, plotX: x + 4, plotY: y + headerH, plotSize: plot, headerH, footerH };
  }

  hitTestMinimap(sx, sy, camera, uiState) {
    if (!uiState || !uiState.minimapOpen) return false;
    const r = this.getMinimapRect(camera);
    return sx >= r.x && sx <= r.x + r.w && sy >= r.y && sy <= r.y + r.h;
  }

  minimapScreenToWorld(sx, sy, camera, world) {
    const r = this.getMinimapRect(camera);
    const worldSpan = (world && world.cfg ? world.cfg.escapeRadius : 3200) * 1.07;
    const nx = Math.max(-1, Math.min(1, ((sx - r.plotX) / Math.max(1, r.plotSize)) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((sy - r.plotY) / Math.max(1, r.plotSize)) * 2 - 1));
    return { x: nx * worldSpan, y: ny * worldSpan };
  }

  _drawMinimap(ctx, world, camera, uiState, canSeeDroplet, timeSec, t) {
    const r = this.getMinimapRect(camera);
    const { x, y, w, h, plotX, plotY, plotSize, headerH, footerH } = r;
    const { cfg, playerSide, droplet, ships, debrisClouds } = world;
    const worldSpan = cfg.escapeRadius * 1.07;
    const cx = plotX + plotSize * 0.5;
    const cy = plotY + plotSize * 0.5;
    const scale = (plotSize * 0.5) / worldSpan;

    const toMx = (wx) => cx + wx * scale;
    const toMy = (wy) => cy + wy * scale;

    ctx.save();
    ctx.fillStyle = 'rgba(5, 5, 6, 0.92)';
    ctx.fillRect(x, y, w, h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    ctx.strokeStyle = `rgba(${INK}, 0.05)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, plotY + 4); ctx.lineTo(cx, plotY + plotSize - 4);
    ctx.moveTo(plotX + 4, cy); ctx.lineTo(plotX + plotSize - 4, cy);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 1600 * scale, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(${INK}, 0.3)`;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, cfg.escapeRadius * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < debrisClouds.length; i++) {
      const c = debrisClouds[i];
      const cr = Math.max(2, c.r * scale);
      ctx.fillStyle = c.ignitedTimer > 0 ? `rgba(${EMBER}, 0.35)` : `rgba(150, 82, 66, ${(c.alpha * 0.2).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(toMx(c.x), toMy(c.y), cr, 0, Math.PI * 2);
      ctx.fill();
    }

    let aliveShips = 0;
    const aheadFourList = [];
    const deepSeaList = [];
    const heroList = [];
    const fleetMiniColors = FLEET_TINTS.map((c) => `rgba(${c}, 0.82)`);

    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
      aliveShips++;
      if (s.state === ShipState.AHEAD_FOUR || s.kamikazeTimer > 0) {
        aheadFourList.push(s);
      } else if (s.state === ShipState.ABANDONED) {
        ctx.fillStyle = `rgba(${INK}, 0.25)`;
        ctx.fillRect(toMx(s.x) - 0.7, toMy(s.y) - 0.7, 1.4, 1.4);
      } else if (s.state === ShipState.DEEP_SEA_READY || s.state === ShipState.DEEP_SEA_PREP) {
        const showDS = playerSide === 'fleet' || droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress >= 0.35;
        if (showDS) deepSeaList.push(s);
        else {
          ctx.fillStyle = fleetMiniColors[s.fleet] || fleetMiniColors[2];
          ctx.fillRect(toMx(s.x) - 0.75, toMy(s.y) - 0.75, 1.5, 1.5);
        }
      } else if (s.heroId) {
        heroList.push(s);
      } else {
        ctx.fillStyle = fleetMiniColors[s.fleet] || fleetMiniColors[2];
        ctx.fillRect(toMx(s.x) - 0.75, toMy(s.y) - 0.75, 1.5, 1.5);
      }
    }

    ctx.fillStyle = `rgb(${BRASS})`;
    for (let i = 0; i < heroList.length; i++) {
      const s = heroList[i];
      ctx.fillRect(toMx(s.x) - 1.25, toMy(s.y) - 1.25, 2.5, 2.5);
    }

    if (deepSeaList.length > 0) {
      const blink = 0.78 + 0.22 * Math.sin(timeSec * 8);
      for (let i = 0; i < deepSeaList.length; i++) {
        const s = deepSeaList[i];
        const mx = toMx(s.x);
        const my = toMy(s.y);
        const base = s.state === ShipState.DEEP_SEA_READY ? READY : PREP;
        ctx.fillStyle = `rgba(${base}, ${(0.34 * blink).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(mx, my, 4.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${base}, ${blink.toFixed(2)})`;
        ctx.fillRect(mx - 1.6, my - 1.6, 3.2, 3.2);
      }
    }

    for (let i = 0; i < aheadFourList.length; i++) {
      const s = aheadFourList[i];
      const mx = toMx(s.x);
      const my = toMy(s.y);
      const isK = s.kamikazeTimer > 0;
      if (!isK && !s.overGDead) {
        ctx.fillStyle = `rgba(${ALERT}, 0.4)`;
        ctx.beginPath();
        ctx.arc(mx, my, 4.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = isK ? `rgb(${READY})` : s.overGDead ? `rgb(${VIOLET})` : `rgb(${ALERT})`;
      ctx.lineWidth = isK || s.overGDead ? 1.2 : 1.6;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx - Math.cos(s.angle) * (isK ? 9 : 8), my - Math.sin(s.angle) * (isK ? 9 : 8));
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx - 1.3, my - 1.3, 2.6, 2.6);
    }

    if (playerSide === 'droplet' && droplet.activeBox) {
      const b = droplet.activeBox;
      ctx.strokeStyle = b.isAuto ? `rgba(${INK}, 0.4)` : (GRADE_COLORS[b.grade] || GRADE_COLORS['-']);
      ctx.lineWidth = 1;
      ctx.strokeRect(toMx(b.minX), toMy(b.minY), b.w * scale, b.h * scale);
    }
    if (playerSide === 'droplet' && droplet.queuedBox) {
      const qb = droplet.queuedBox;
      ctx.strokeStyle = `rgba(${INK}, 0.5)`;
      ctx.setLineDash([2, 2]);
      ctx.strokeRect(toMx(qb.minX), toMy(qb.minY), qb.w * scale, qb.h * scale);
      ctx.setLineDash([]);
    }
    if (playerSide === 'fleet' && world.fleetState.breakoutBoxes && world.fleetState.breakoutBoxes.length > 0) {
      const bbs = world.fleetState.breakoutBoxes;
      for (let i = 0; i < bbs.length; i++) {
        const bb = bbs[i];
        ctx.strokeStyle = bb.isAuto ? `rgba(${INK}, 0.4)` : (GRADE_COLORS[bb.grade] || GRADE_COLORS['-']);
        ctx.lineWidth = 1;
        ctx.strokeRect(toMx(bb.minX), toMy(bb.minY), bb.w * scale, bb.h * scale);
      }
    }
    if (playerSide === 'fleet' && world.fleetState.feintBeacon) {
      const fb = world.fleetState.feintBeacon;
      ctx.strokeStyle = `rgb(${BRASS})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(toMx(fb.x), toMy(fb.y), 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (playerSide === 'fleet' && world.fleetState.cloudCage) {
      const cg = world.fleetState.cloudCage;
      ctx.strokeStyle = `rgba(${EMBER}, 0.85)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(toMx(cg.x), toMy(cg.y), cg.r * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (canSeeDroplet) {
      const tr = droplet.trail;
      const tStart = Math.max(0, tr.length - 28);
      if (tr.length - tStart > 1) {
        ctx.strokeStyle = droplet.dragonTimer > 0 ? `rgba(${BRASS}, 0.7)` : 'rgba(235, 242, 248, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(toMx(tr[tStart].x), toMy(tr[tStart].y));
        for (let i = tStart + 1; i < tr.length; i++) ctx.lineTo(toMx(tr[i].x), toMy(tr[i].y));
        ctx.lineTo(toMx(droplet.x), toMy(droplet.y));
        ctx.stroke();
      }
      const dmx = toMx(droplet.x);
      const dmy = toMy(droplet.y);
      const pulse = 3.4 + 1.0 * Math.sin(timeSec * 6);
      ctx.strokeStyle = playerSide === 'fleet' ? `rgba(${EMBER}, 0.85)` : 'rgba(245, 248, 251, 0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(dmx, dmy, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(dmx, dmy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = this.minimapPings.length - 1; i >= 0; i--) {
      const p = this.minimapPings[i];
      p.age += 1 / 60;
      if (p.age >= p.maxAge) {
        this.minimapPings.splice(i, 1);
        continue;
      }
      const prog = p.age / p.maxAge;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = 1 - prog;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(toMx(p.x), toMy(p.y), 2 + prog * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Camera viewport outline (clamped to the plot)
    const clampMx = (v) => Math.max(plotX + 1, Math.min(plotX + plotSize - 1, v));
    const clampMy = (v) => Math.max(plotY + 1, Math.min(plotY + plotSize - 1, v));
    const c0 = camera.screenToWorld(0, camera.hudTopPad);
    const c1 = camera.screenToWorld(camera.width, camera.hudTopPad);
    const c2 = camera.screenToWorld(camera.width, camera.height - camera.hudBottomPad);
    const c3 = camera.screenToWorld(0, camera.height - camera.hudBottomPad);
    ctx.strokeStyle = `rgba(${INK}, 0.62)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(clampMx(toMx(c0.x)), clampMy(toMy(c0.y)));
    ctx.lineTo(clampMx(toMx(c1.x)), clampMy(toMy(c1.y)));
    ctx.lineTo(clampMx(toMx(c2.x)), clampMy(toMy(c2.y)));
    ctx.lineTo(clampMx(toMx(c3.x)), clampMy(toMy(c3.y)));
    ctx.closePath();
    ctx.stroke();

    ctx.font = `400 9px ${MONO}`;
    setSpacing(ctx, 1.6);
    ctx.textAlign = 'left';
    ctx.fillStyle = `rgba(${INK}, 0.5)`;
    ctx.fillText(t.t('minimapTitle'), x + 8, y + headerH - 6);
    ctx.textAlign = 'right';
    ctx.fillStyle = `rgba(${INK}, 0.72)`;
    ctx.fillText(`${aliveShips}`, x + w - 8, y + headerH - 6);
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(${INK}, 0.3)`;
    ctx.fillText(playerSide === 'droplet' ? t.t('minimapHintDroplet') : t.t('minimapHintFleet'), x + w * 0.5, y + h - footerH * 0.32);

    ctx.restore(); // end clip

    ctx.strokeStyle = `rgba(${INK}, 0.16)`;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

    const bLen = 8;
    ctx.strokeStyle = `rgba(${INK}, 0.55)`;
    ctx.beginPath();
    ctx.moveTo(x, y + bLen); ctx.lineTo(x, y); ctx.lineTo(x + bLen, y);
    ctx.moveTo(x + w - bLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + bLen);
    ctx.moveTo(x, y + h - bLen); ctx.lineTo(x, y + h); ctx.lineTo(x + bLen, y + h);
    ctx.moveTo(x + w - bLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - bLen);
    ctx.stroke();

    ctx.restore();
  }
}
