// V2.0 Cinematic Procedural Canvas 2D Renderer
// Features: Deep-Space Nebula HDR, Panicked Firefly Ships, Real-Time Kill-Box Postman Polyline Preview,
// Sci-Fi Corner Brackets + Grade Badges, Mirror Droplet Reflection & Silver Dragon Comet Trail

import { ShipState } from '../core/world.js';

const GRADE_COLORS = {
  S: '#ffd740',
  A: '#40e0ff',
  B: '#90caf9',
  C: '#ff7875',
  T: '#ffab40',
  '-': '#8aa7be',
};

export class BattleRenderer {
  constructor() {
    this.stars = [];
    this.pipCamX = 0;
    this.pipCamY = 0;
    this.pipInit = false;
    this.pipPitch = 0;
    this.lastDropletAngle = 0;
    this.shipSprites = null;
    this.minimapPings = [];
    this._initStars();
    this._initShipSprites();
  }

  addMinimapPing(wx, wy, color = '#40f4ff') {
    this.minimapPings.push({ x: wx, y: wy, color, age: 0, maxAge: 0.75 });
    if (this.minimapPings.length > 8) this.minimapPings.shift();
  }

  _initStars() {
    let s = 2051337;
    const rand = () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
    // Subtle deep-space background stars (dimmer & finer so Star Destroyer warships NEVER blend into star dots!)
    for (let i = 0; i < 420; i++) {
      this.stars.push({
        rx: rand(),
        ry: rand(),
        size: rand() < 0.08 ? 1.5 : 0.75 + rand() * 0.65,
        alpha: 0.08 + rand() * 0.34,
        hue: rand() < 0.30 ? '#8ec4f0' : rand() < 0.55 ? '#ead4b0' : '#d6e4f2',
        twinklePhase: rand() * Math.PI * 2,
      });
    }
  }

  // Pre-render 3 distinct sleek hard-sci-fi Fleet Warship architectures × 7 visual states (160x68 supersampled, zero external assets!)
  // Fleet 0 = Asian Fleet (800): Split-Prow Catamaran Rail-Cruiser (Titanium + Amber-Gold trim)
  // Fleet 2 = North American Fleet (650): Razor Needle-Dagger Dreadnought (Forged Steel + Ice-Blue trim)
  // Fleet 1 = European Fleet (550): Swept-Wing Trimaran Cruiser (Pearl-Teal + Emerald-Mint trim)
  _initShipSprites() {
    if (typeof document === 'undefined') return;
    const baseFleets = [
      // 0: Asian Fleet — Warm Titanium & Imperial Amber-Gold
      { lit: '#d8ccb8', mid: '#8e8474', dark: '#4c463e', accent: '#f6bd60', eng: '#78d8ff', rim: '#ffecd0' },
      // 1: European Fleet — Sleek Pearl-Teal & Emerald-Cyan
      { lit: '#c2e2de', mid: '#6f9c98', dark: '#355458', accent: '#48ebb8', eng: '#5ef2d6', rim: '#dcfaf4' },
      // 2: North American Fleet — Forged Cool Steel & Ice-Blue
      { lit: '#cfe0f4', mid: '#768ea8', dark: '#3c4e64', accent: '#62c4ff', eng: '#7ce2ff', rim: '#eaf4ff' },
    ];

    const stateOverrides = {
      normal: null,
      hero: { lit: '#ffe688', mid: '#c89e3c', dark: '#6d5118', accent: '#ffffff', eng: '#ffd740', rim: '#fff9d6' },
      deepSeaPrep: { lit: '#74beff', mid: '#3a72b8', dark: '#1a3868', accent: '#38a3ff', eng: '#40c4ff', rim: '#c4ecff' },
      deepSeaReady: { lit: '#fff1a8', mid: '#d89b24', dark: '#6e470c', accent: '#ffd740', eng: '#ffca28', rim: '#fff9d6' },
      aheadFour: { lit: '#ffffff', mid: '#b6f0ff', dark: '#54a6cc', accent: '#ffffff', eng: '#ffffff', rim: '#ffffff' },
      overGDead: { lit: '#f3e8ff', mid: '#9353d3', dark: '#3b0764', accent: '#d8b4fe', eng: '#c084fc', rim: '#f5d0fe' },
      abandoned: { lit: '#5b6676', mid: '#3a424e', dark: '#1e232b', accent: '#6b7280', eng: '#262b33', rim: '#7b8798' },
      redHot: { lit: '#ff7c64', mid: '#bd3a28', dark: '#5c1410', accent: '#ffe082', eng: '#ff5252', rim: '#ffd2c2' },
    };

    const W = 160;
    const H = 68;
    const cx = 78;
    const cy = 34;

    const drawEngineGlow = (g, ex, ey, er, color) => {
      const eg = g.createRadialGradient(ex, ey, 0.5, ex - 4, ey, er * 3.1);
      eg.addColorStop(0, '#ffffff');
      eg.addColorStop(0.32, color);
      eg.addColorStop(0.72, color + '55');
      eg.addColorStop(1, 'rgba(64, 200, 255, 0)');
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
      ag.addColorStop(0, pal.eng + '38');
      ag.addColorStop(0.5, pal.accent + '1c');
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

  _getShipSprite(s) {
    if (!this.shipSprites) return null;
    const f = s.fleet === 0 || s.fleet === 1 || s.fleet === 2 ? s.fleet : 2;
    const bank = this.shipSprites[f];
    if (s.state === ShipState.RED_HOT || s.kamikazeTimer > 0) return bank.redHot;
    if (s.state === ShipState.ABANDONED) return bank.abandoned;
    if (s.state === ShipState.AHEAD_FOUR && s.overGDead) return bank.overGDead;
    if (s.state === ShipState.AHEAD_FOUR) return bank.aheadFour;
    if (s.state === ShipState.DEEP_SEA_READY) return bank.deepSeaReady;
    if (s.state === ShipState.DEEP_SEA_PREP) return bank.deepSeaPrep;
    if (s.heroId) return bank.hero;
    return bank.normal;
  }

  render(ctx, world, camera, fx, uiState, t) {
    const W = camera.width;
    const H = camera.height;
    const { cfg, playerSide, droplet, fleetState, ships, squads } = world;
    const timeSec = world.tick / 60;

    // 1. Layer 0: Deep Velvet Space + Cosmic Nebula + Dynamic HDR Dimming on Multi-Fireball Blooms
    const activeFbs = fx.getActiveFireballCount();
    const hdrDim = activeFbs >= 8 ? Math.max(0.32, 1 - (activeFbs - 7) * 0.055) : 1.0;

    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#03060d';
    ctx.fillRect(0, 0, W, H);

    // Rich layered cosmic dust nebula
    const neb1 = ctx.createRadialGradient(W * 0.28, H * 0.25, 20, W * 0.28, H * 0.25, Math.max(W, H) * 0.7);
    neb1.addColorStop(0, `rgba(28, 62, 118, ${(0.22 * hdrDim).toFixed(3)})`);
    neb1.addColorStop(0.5, `rgba(18, 30, 68, ${(0.10 * hdrDim).toFixed(3)})`);
    neb1.addColorStop(1, 'rgba(3, 6, 13, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, W, H);

    const neb2 = ctx.createRadialGradient(W * 0.78, H * 0.76, 20, W * 0.78, H * 0.76, Math.max(W, H) * 0.62);
    neb2.addColorStop(0, `rgba(74, 24, 62, ${(0.16 * hdrDim).toFixed(3)})`);
    neb2.addColorStop(0.6, `rgba(16, 36, 62, ${(0.08 * hdrDim).toFixed(3)})`);
    neb2.addColorStop(1, 'rgba(3, 6, 13, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, W, H);

    // V4.5 Clean star-dot-free deep space nebula (zero background star dots so human warships NEVER blend into star noise at min zoom!)
    ctx.globalAlpha = 1;

    // 2. Enter World Space Transform (with auto Portrait 90° rotation!)
    ctx.save();
    camera.applyTransform(ctx);

    // Subtle polar tactical coordinate rings & Deep Space Escape Boundary
    ctx.strokeStyle = 'rgba(92, 196, 245, 0.08)';
    ctx.lineWidth = 1.5 / camera.zoom;
    ctx.beginPath();
    ctx.arc(0, 0, 1600, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(64, 224, 255, 0.28)';
    ctx.lineWidth = 2.6 / camera.zoom;
    ctx.setLineDash([36 / camera.zoom, 22 / camera.zoom]);
    ctx.beginPath();
    ctx.arc(0, 0, cfg.escapeRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Subtle sci-fi legend along the dashed Deep-Space Escape Line
    ctx.save();
    const rimLabel = t.t('escapeRingLabel');
    const rimFont = Math.round(11 / Math.max(0.06, camera.zoom));
    ctx.font = `600 ${rimFont}px ui-monospace, Menlo, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(102, 224, 255, 0.44)';
    if (camera.portraitRotated) {
      ctx.save();
      ctx.translate(-cfg.escapeRadius + 18 / camera.zoom, 0);
      ctx.rotate(-Math.PI * 0.5);
      ctx.fillText(rimLabel, 0, 0);
      ctx.restore();
    } else {
      ctx.fillText(rimLabel, 0, -cfg.escapeRadius + 18 / camera.zoom);
    }
    ctx.restore();

    // Layer 1: Expanding Molten Metallic Debris Clouds ("金属岩浆血河" + Silver Dragon Ignition!)
    const clouds = world.debrisClouds;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const hot = Math.max(0, 1 - c.age / 14);
      const ig = c.ignitedTimer > 0 ? Math.min(1, c.ignitedTimer / 1.0) : 0;
      const grad = ctx.createRadialGradient(c.x, c.y, c.r * 0.08, c.x, c.y, c.r * (1 + ig * 0.2));
      if (ig > 0.05) {
        grad.addColorStop(0, `rgba(255, 250, 220, ${(0.72 * ig).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(255, 165, 64, ${(0.55 * ig).toFixed(3)})`);
        grad.addColorStop(0.8, `rgba(210, 62, 36, ${(0.30 * ig).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(90, 20, 20, 0)');
      } else {
        grad.addColorStop(0, `rgba(${Math.round(140 + 95 * hot)}, ${Math.round(52 + 34 * hot)}, 48, ${(c.alpha * 0.34).toFixed(3)})`);
        grad.addColorStop(0.6, `rgba(92, 66, 68, ${(c.alpha * 0.18).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(40, 32, 38, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r * (1 + ig * 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // Layer 2: Fleet Tactical Overlays (Droplet invisible during Canon 15s Hubris Phase 0!)
    const canSeeDroplet = playerSide !== 'fleet' || fleetState.phase >= 1 || fleetState.illuminatedTimer > 0;
    if (playerSide === 'fleet' && canSeeDroplet) {
      // Red Kill Circle around Droplet once High Command identifies the threat
      const killR = droplet.speed * droplet.slowFactor * 2.5;
      ctx.strokeStyle = 'rgba(255, 77, 79, 0.46)';
      ctx.fillStyle = 'rgba(255, 77, 79, 0.04)';
      ctx.lineWidth = 2.2 / camera.zoom;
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
    const isTightArray = fleetState.phase === 0;
    const minScreenPx = !isTightArray && camera.zoom < 0.22 ? 5.2 : 4.8;
    const maxLen = isTightArray ? 30 : 46;
    const baseShipLen = Math.min(maxLen, Math.max(24.0, minScreenPx / Math.max(0.08, camera.zoom)));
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
          lg.addColorStop(0, '#f5d0fe');
          lg.addColorStop(0.30, 'rgba(192, 132, 252, 0.88)');
          lg.addColorStop(0.72, 'rgba(139, 92, 246, 0.45)');
          lg.addColorStop(1, 'rgba(126, 34, 206, 0)');
        } else if (isRedBoost) {
          lg.addColorStop(0, '#ffe082');
          lg.addColorStop(0.28, 'rgba(255, 82, 54, 0.94)');
          lg.addColorStop(0.68, 'rgba(255, 56, 32, 0.55)');
          lg.addColorStop(1, 'rgba(255, 40, 20, 0)');
        } else {
          lg.addColorStop(0, '#ffffff');
          lg.addColorStop(0.28, 'rgba(64,224,255,0.92)');
          lg.addColorStop(1, 'rgba(64,224,255,0)');
        }
        ctx.strokeStyle = lg;
        ctx.lineWidth = (isRedBoost ? 3.2 + boostFrac * 2.0 : 4.4) / Math.max(0.35, camera.zoom);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - Math.cos(s.angle) * tailLen, s.y - Math.sin(s.angle) * tailLen);
        ctx.stroke();
        ctx.restore();

        // Golden turbo escape ring when Human Fleet Ahead-Four triggers Clutch Escape Crit (+85%)!
        if (playerSide === 'fleet' && s.escapeCritTimer > 0) {
          ctx.save();
          ctx.strokeStyle = '#ffd740';
          ctx.lineWidth = 2.4 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, (19 + 4 * Math.sin(timeSec * 18)) / camera.zoom, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        // Intercept reticle: solid red/orange for LIVING ships vs dashed violet for OVER-G DEAD ghost hulls (player chooses!)
        if (playerSide === 'droplet') {
          const pulse = 1 + 0.22 * Math.sin(timeSec * 12 + i);
          ctx.save();
          if (isOverG) {
            ctx.strokeStyle = '#c084fc';
            ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
          } else {
            ctx.strokeStyle = isRedBoost ? '#ff7043' : '#ff4d4f';
          }
          ctx.lineWidth = 1.8 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, (16 * pulse) / camera.zoom, 0, Math.PI * 2);
          ctx.stroke();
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
          ? (s.kamikazeCrit ? 'rgba(255, 232, 110, 0.88)' : 'rgba(255, 138, 80, 0.82)')
          : (s.kamikazeCrit ? 'rgba(255, 215, 64, 0.56)' : 'rgba(255, 108, 54, 0.48)');
        ctx.lineWidth = (isWarmup ? 2.6 : 1.7) / Math.max(0.25, camera.zoom);
        if (!isWarmup) ctx.setLineDash([12 / Math.max(0.25, camera.zoom), 10 / Math.max(0.25, camera.zoom)]);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(droplet.x, droplet.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // Blazing 120G Ahead-Four crimson-orange-gold comet plume
        const kg = ctx.createLinearGradient(s.x, s.y, s.x - Math.cos(s.angle) * kTail, s.y - Math.sin(s.angle) * kTail);
        kg.addColorStop(0, '#ffffff');
        kg.addColorStop(0.16, '#ffd740');
        kg.addColorStop(0.45, 'rgba(255, 88, 36, 0.94)');
        kg.addColorStop(0.80, 'rgba(220, 38, 38, 0.48)');
        kg.addColorStop(1, 'rgba(180, 20, 20, 0)');
        ctx.strokeStyle = kg;
        ctx.lineWidth = (isWarmup ? 4.2 : 5.8) / Math.max(0.32, camera.zoom);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - Math.cos(s.angle) * kTail, s.y - Math.sin(s.angle) * kTail);
        ctx.stroke();

        // Incandescent pulsing suicide halo around hull
        const kPulse = 1 + 0.28 * Math.sin(timeSec * 24 + i);
        ctx.strokeStyle = isWarmup ? '#ffd740' : (s.kamikazeCrit ? '#ffd740' : '#ff7043');
        ctx.lineWidth = (isWarmup ? 2.8 : 2.2) / Math.max(0.32, camera.zoom);
        ctx.beginPath();
        ctx.arc(s.x, s.y, ((isWarmup ? 22 : 17) * kPulse) / Math.max(0.32, camera.zoom), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Star Destroyer Warship Silhouette Sprite (unified with Left Optical Scope!)
      const shipW = s.heroId ? baseShipLen * 1.32 : baseShipLen;
      const shipH = shipW * spriteAspect;
      const sprite = this._getShipSprite(s);
      if (sprite) {
        ctx.save();
        if (isAbandoned) ctx.globalAlpha = 0.65;
        ctx.translate(s.x, s.y);
        if (s.angle !== 0) ctx.rotate(s.angle);
        ctx.drawImage(sprite, -shipW * 0.485, -shipH * 0.5, shipW, shipH);
        ctx.restore();
      } else {
        ctx.fillStyle = isAbandoned ? '#64748b' : '#d0e9ff';
        ctx.fillRect(s.x - shipW * 0.4, s.y - shipH * 0.35, shipW * 0.8, shipH * 0.7);
      }

      // Abandoned derelict hull indicator: muted dashed slate ring so player knows it's powerless & can't escape!
      if (isAbandoned && camera.zoom >= 0.22) {
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
        ctx.lineWidth = 1.2 / camera.zoom;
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
        ctx.fillStyle = s.fleet === 0 ? 'rgba(255, 214, 130, 0.80)' : s.fleet === 1 ? 'rgba(110, 245, 210, 0.80)' : 'rgba(130, 224, 255, 0.80)';
        ctx.fillRect(s.x - Math.cos(s.angle) * tailOff - gSz * 0.5, s.y - Math.sin(s.angle) * tailOff - gSz * 0.5, gSz, gSz);
      }

      // Stage 1 (Blue Circle Prep) & Stage 2 (Yellow 3s Ignition Countdown Ring)!
      if (isDeepSea && (playerSide === 'fleet' || droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress >= 0.15)) {
        const stalled = s.deepSeaStallTimer > 0;
        const isReadyYellow = s.state === ShipState.DEEP_SEA_READY;
        const ringR = Math.max(shipW * 0.64, (isReadyYellow ? 13 : droplet.flareTimer > 0 ? 11.5 : 9.5) / Math.max(0.32, camera.zoom));
        ctx.save();
        // Faint guide track so countdown circle reads unmistakably at any zoom
        ctx.strokeStyle = isReadyYellow ? 'rgba(255, 215, 64, 0.25)' : stalled ? 'rgba(255, 215, 64, 0.22)' : 'rgba(56, 163, 255, 0.22)';
        ctx.lineWidth = 1.1 / camera.zoom;
        ctx.beginPath();
        ctx.arc(s.x, s.y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        if (stalled) {
          // Dashed amber-gold stun arc when suppressed by E Deep-Sea Flare!
          ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
          ctx.strokeStyle = '#ffd740';
          ctx.lineWidth = 2.0 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.12, s.prepProgress));
          ctx.stroke();
        } else if (isReadyYellow) {
          // Stage 2: Pulsing YELLOW shrinking 3-second pre-ignition countdown ring!
          const frac = Math.max(0.08, (s.readyCountdown || 0) / Math.max(0.1, cfg.deepSeaIgniteTime || 3.0));
          const pulse = 1 + 0.14 * Math.sin(timeSec * 14 + i);
          ctx.strokeStyle = '#ffd740';
          ctx.lineWidth = 2.4 / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, ringR * pulse, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
          ctx.stroke();
        } else {
          // Stage 1: Crisp BLUE circular fluid-injection progress ring!
          ctx.strokeStyle = '#38a3ff';
          ctx.lineWidth = (droplet.flareTimer > 0 ? 2.2 : 1.7) / camera.zoom;
          ctx.beginPath();
          ctx.arc(s.x, s.y, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.08, s.prepProgress));
          ctx.stroke();
        }
        ctx.restore();
      }

      // Subtle golden landmark label for Quantum / Bronze Age / Ark (staggered vertically so they never collide!)
      if (s.heroId && (s.heroId === 'quantum' || s.heroId === 'bronze' || s.heroId === 'ark')) {
        ctx.save();
        const yOff = s.heroId === 'bronze' ? 24 / camera.zoom : -18 / camera.zoom;
        ctx.translate(s.x, s.y + yOff);
        if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
        ctx.font = `600 ${Math.round(10.5 / camera.zoom)}px ui-monospace, Menlo, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255, 224, 130, 0.90)';
        ctx.fillText(t.lang === 'en' ? s.nameEn : s.nameZh, 0, 0);
        ctx.restore();
      }
    }

    // Lifeboats
    if (world.lifeboats.length > 0) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < world.lifeboats.length; i++) {
        ctx.fillRect(world.lifeboats[i].x - 2, world.lifeboats[i].y - 2, 4, 4);
      }
    }

    // Layer 4: Active Kill Box + Optional Queued Next Kill Box (Shift + Right-Drag!)
    if (droplet.activeBox && playerSide === 'droplet') {
      this._drawKillBox(ctx, droplet.activeBox, camera, timeSec, t, false, false);
    }
    if (droplet.queuedBox && playerSide === 'droplet') {
      this._drawQueuedKillBox(ctx, droplet.activeBox, droplet.queuedBox, camera, t);
    }

    // Live Dragging Kill Box with REAL-TIME Postman Zig-Zag Preview Polyline + Grade Badge!
    if (playerSide === 'droplet' && uiState.previewBox) {
      this._drawKillBox(ctx, uiState.previewBox, camera, timeSec, t, true, Boolean(uiState.previewIsQueue));
    }

    // V4.0 Human Fleet Tactical Field Overlays (Molten Cloud Cage + Feint Decoy Beacon + Sacrifice Pin + Breakout Boxes!)
    if (playerSide === 'fleet') {
      // 1) Super Molten Metallic Cloud Blackout (V4.4 Space 舍身铸云 — 600u blinding plasma storm trapping Droplet in blind zig-zag wander!)
      if (fleetState.cloudCage) {
        const cg = fleetState.cloudCage;
        const frac = Math.max(0.05, cg.timer / Math.max(0.1, cg.maxTimer));
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 10);
        ctx.save();
        const grad = ctx.createRadialGradient(cg.x, cg.y, cg.r * 0.12, cg.x, cg.y, cg.r);
        grad.addColorStop(0, cg.isCrit ? 'rgba(255, 215, 64, 0.30)' : 'rgba(255, 118, 48, 0.28)');
        grad.addColorStop(0.55, 'rgba(215, 52, 32, 0.18)');
        grad.addColorStop(1, 'rgba(120, 18, 18, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cg.x, cg.y, cg.r, 0, Math.PI * 2);
        ctx.fill();

        // Rotating inner electromagnetic interference ring
        ctx.strokeStyle = cg.isCrit ? 'rgba(255, 224, 102, 0.45)' : 'rgba(255, 145, 77, 0.40)';
        ctx.lineWidth = 2.0 / camera.zoom;
        ctx.setLineDash([16 / camera.zoom, 18 / camera.zoom]);
        ctx.beginPath();
        ctx.arc(cg.x, cg.y, cg.r * 0.66, timeSec * 1.4, timeSec * 1.4 + Math.PI * 1.65);
        ctx.stroke();

        // Outer countdown ring
        ctx.strokeStyle = cg.isCrit ? `rgba(255, 215, 64, ${(0.90 * pulse).toFixed(2)})` : `rgba(255, 112, 67, ${(0.88 * pulse).toFixed(2)})`;
        ctx.lineWidth = 3.4 / camera.zoom;
        ctx.setLineDash([24 / camera.zoom, 12 / camera.zoom]);
        ctx.beginPath();
        ctx.arc(cg.x, cg.y, cg.r, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.translate(cg.x, cg.y - cg.r - 18 / camera.zoom);
        if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
        const fSz = Math.round(13.5 / camera.zoom);
        ctx.font = `800 ${fSz}px ui-monospace, Menlo, sans-serif`;
        ctx.textAlign = 'center';
        const cLbl = t.lang === 'en'
          ? `⚠ SENSOR BLACKOUT · ${cg.timer.toFixed(1)}s · BLIND WANDER`
          : `⚠ 致盲迷航 · ${cg.timer.toFixed(1)}s · 传感失灵乱撞`;
        const tw = ctx.measureText(cLbl).width + 18 / camera.zoom;
        const th = 23 / camera.zoom;
        ctx.fillStyle = 'rgba(32, 8, 8, 0.90)';
        ctx.fillRect(-tw * 0.5, -th * 0.78, tw, th);
        ctx.fillStyle = cg.isCrit ? '#ffd740' : '#ffab40';
        ctx.fillText(cLbl, 0, 0);
        ctx.restore();
      }

      // 2) Feint Decoy Beacon (E 声东击西 — blazing crimson-amber radar taunt!)
      if (fleetState.feintBeacon) {
        const fb = fleetState.feintBeacon;
        const wave1 = ((timeSec * 1.4) % 1) * 320;
        const wave2 = (((timeSec * 1.4) + 0.5) % 1) * 320;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 171, 64, ${(1 - wave1 / 320).toFixed(2)})`;
        ctx.lineWidth = 2.6 / camera.zoom;
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, 40 + wave1, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 82, 82, ${(1 - wave2 / 320).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, 40 + wave2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffd740';
        ctx.lineWidth = 2.2 / camera.zoom;
        ctx.beginPath();
        ctx.arc(fb.x, fb.y, 130, 0, Math.PI * 2);
        ctx.stroke();

        ctx.translate(fb.x, fb.y - 150);
        if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
        const fSz = Math.round(13 / camera.zoom);
        ctx.font = `800 ${fSz}px ui-monospace, Menlo, sans-serif`;
        ctx.textAlign = 'center';
        const fLbl = t.lang === 'en'
          ? `⚠ FEINT DECOY · ${fb.timer.toFixed(1)}s · LURING DROPLET`
          : `⚠ 声东击西 · 佯动诱饵 ${fb.timer.toFixed(1)}s`;
        const tw = ctx.measureText(fLbl).width + 16 / camera.zoom;
        const th = 22 / camera.zoom;
        ctx.fillStyle = 'rgba(32, 10, 8, 0.88)';
        ctx.fillRect(-tw * 0.5, -th * 0.78, tw, th);
        ctx.fillStyle = '#ffd740';
        ctx.fillText(fLbl, 0, 0);
        ctx.restore();
      }

      // 3) Active 🔴 Sacrifice Pin Circle (martyrs converging on Droplet to slow & forge clouds!)
      if (fleetState.sacrificeBox) {
        const sb = fleetState.sacrificeBox;
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 12);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 82, 82, ${(0.82 * pulse).toFixed(2)})`;
        ctx.fillStyle = 'rgba(255, 64, 64, 0.07)';
        ctx.lineWidth = 2.6 / camera.zoom;
        ctx.setLineDash([12 / camera.zoom, 8 / camera.zoom]);
        ctx.beginPath();
        ctx.arc(sb.cx, sb.cy, 250, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.translate(sb.cx, sb.cy + 275);
        if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
        ctx.font = `800 ${Math.round(12 / camera.zoom)}px ui-monospace, Menlo, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff8a80';
        ctx.fillText(
          t.lang === 'en' ? `🔴 SACRIFICE PIN · ${sb.timer.toFixed(1)}s` : `🔴 死士合围筑云 · ${sb.timer.toFixed(1)}s`,
          0,
          0
        );
        ctx.restore();
      }

      const activeBoxes = fleetState.breakoutBoxes || [];
      if (activeBoxes.length >= 2) {
        ctx.save();
        ctx.setLineDash([12 / camera.zoom, 8 / camera.zoom]);
        ctx.lineWidth = 1.6 / camera.zoom;
        for (let i = 0; i < activeBoxes.length; i++) {
          for (let j = i + 1; j < activeBoxes.length; j++) {
            const a = activeBoxes[i];
            const b = activeBoxes[j];
            const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
            const wide = dist >= 2400;
            ctx.strokeStyle = wide ? 'rgba(255, 215, 64, 0.42)' : 'rgba(64, 224, 255, 0.32)';
            ctx.beginPath();
            ctx.moveTo(a.cx, a.cy);
            ctx.lineTo(b.cx, b.cy);
            ctx.stroke();

            const mx = (a.cx + b.cx) * 0.5;
            const my = (a.cy + b.cy) * 0.5;
            ctx.save();
            ctx.translate(mx, my);
            if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
            ctx.font = `700 ${Math.round(10 / camera.zoom)}px ui-monospace, Menlo, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillStyle = wide ? 'rgba(255, 224, 120, 0.88)' : 'rgba(128, 228, 255, 0.78)';
            ctx.fillText(`${(dist / 1000).toFixed(1)}k km`, 0, -4 / camera.zoom);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      for (let i = 0; i < activeBoxes.length; i++) {
        this._drawBreakoutBox(ctx, activeBoxes[i], camera, timeSec, t, false);
      }
      if (uiState && uiState.fleetBreakoutPreview) {
        this._drawBreakoutBox(ctx, uiState.fleetBreakoutPreview, camera, timeSec, t, true);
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
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.lineWidth = 3.2 / Math.max(0.3, camera.zoom);
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.maxR * p, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Blazing 3-Stage Nuclear Suns
    for (let i = 0; i < fx.fireballs.length; i++) {
      const fb = fx.fireballs[i];
      const p = fb.age / fb.maxAge;
      const grow = p < 0.32 ? p / 0.32 : 1 - (p - 0.32) / 0.68;
      const r = Math.max(2, fb.maxR * grow);
      const g = ctx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, r);
      if (fb.isSpearCut) {
        g.addColorStop(0, `rgba(255, 255, 255, ${(grow * 0.98).toFixed(2)})`);
        g.addColorStop(0.35, `rgba(110, 244, 255, ${(grow * 0.88).toFixed(2)})`);
        g.addColorStop(0.7, `rgba(255, 110, 50, ${(grow * 0.55).toFixed(2)})`);
        g.addColorStop(1, 'rgba(180, 25, 25, 0)');
      } else {
        g.addColorStop(0, `rgba(255, 255, 255, ${(grow * 0.96).toFixed(2)})`);
        g.addColorStop(0.30, `rgba(255, 218, 105, ${(grow * 0.84).toFixed(2)})`);
        g.addColorStop(0.68, `rgba(255, 88, 32, ${(grow * 0.48).toFixed(2)})`);
        g.addColorStop(1, 'rgba(150, 20, 20, 0)');
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Droplet Embroidery Polyline Trail, Propulsion Halos & Mirror Body
    if (canSeeDroplet) {
      const trail = droplet.trail;
      const isDragon = droplet.dragonTimer > 0;
      const isCrit = droplet.critTimer > 0;
      const isClutchCrit = isCrit && droplet.critType === 'clutch';
      const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);
      if (trail.length > 1) {
        // Outer luminous aura
        ctx.beginPath();
        ctx.moveTo(trail[0].x, trail[0].y);
        for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
        ctx.lineTo(droplet.x, droplet.y);
        ctx.strokeStyle = isClutchCrit
          ? 'rgba(255, 224, 64, 0.96)'
          : isCrit
            ? 'rgba(255, 215, 96, 0.90)'
            : isSnapping
              ? 'rgba(160, 248, 255, 0.92)'
              : isDragon
                ? 'rgba(255, 198, 92, 0.84)'
                : 'rgba(105, 215, 255, 0.48)';
        ctx.lineWidth = (isClutchCrit ? 11.5 : isCrit || isSnapping ? 9.5 : isDragon ? 8.5 : 4.2) / Math.max(0.3, camera.zoom);
        ctx.stroke();

        // Razor-sharp white embroidery core
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (isCrit || isSnapping || isDragon ? 2.9 : 1.5) / Math.max(0.3, camera.zoom);
        ctx.stroke();

        // Acute turn diamond glints
        ctx.fillStyle = '#ffffff';
        for (let i = Math.max(0, trail.length - 28); i < trail.length; i++) {
          if (trail[i].snap) {
            const s = 5.5 / Math.max(0.3, camera.zoom);
            ctx.fillRect(trail[i].x - s * 0.5, trail[i].y - s * 0.5, s, s);
          }
        }
      }

      // Apex Snap razor-sharp piercing lance & destination lock!
      if (isSnapping) {
        const dash = droplet.snapDash;
        ctx.strokeStyle = 'rgba(128, 244, 255, 0.85)';
        ctx.lineWidth = 6.5 / Math.max(0.3, camera.zoom);
        ctx.beginPath();
        ctx.moveTo(dash.startX, dash.startY);
        ctx.lineTo(droplet.x, droplet.y);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4 / Math.max(0.3, camera.zoom);
        ctx.beginPath();
        ctx.moveTo(dash.startX, dash.startY);
        ctx.lineTo(dash.targetX, dash.targetY);
        ctx.stroke();

        ctx.strokeStyle = '#80f4ff';
        ctx.lineWidth = 2.0 / Math.max(0.3, camera.zoom);
        ctx.beginPath();
        ctx.arc(dash.targetX, dash.targetY, 22 / Math.max(0.35, camera.zoom), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Crit Surge supersonic electric-gold resonance ring around Droplet!
      if (isCrit) {
        const critR = (isClutchCrit ? 34 : 26) / Math.max(0.32, camera.zoom);
        const maxDur = droplet.critType === 'sweep' ? 3.0 : 2.2;
        const frac = Math.max(0.05, droplet.critTimer / maxDur);
        ctx.save();
        ctx.strokeStyle = isClutchCrit ? '#ffd740' : '#ffe57f';
        ctx.lineWidth = (isClutchCrit ? 3.2 : 2.4) / Math.max(0.35, camera.zoom);
        ctx.beginPath();
        ctx.arc(droplet.x, droplet.y, critR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
        ctx.stroke();
        ctx.restore();
      }

      // Silver Dragon molten thermal resonance ring around Droplet!
      if (isDragon) {
        const pulseR = world.cfg.dragonOverheatRadius * (0.92 + 0.12 * Math.sin(timeSec * 16));
        ctx.strokeStyle = 'rgba(255, 210, 96, 0.68)';
        ctx.lineWidth = 2.4 / Math.max(0.3, camera.zoom);
        ctx.beginPath();
        ctx.arc(droplet.x, droplet.y, pulseR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Blue -> Yellow -> Red tail propulsion rings
      for (let i = 0; i < fx.halos.length; i++) {
        const h = fx.halos[i];
        const p = h.age / h.maxAge;
        const r = 5 + h.maxR * p;
        const color = p < 0.35 ? `rgba(64, 196, 255, ${(1 - p).toFixed(2)})`
          : p < 0.70 ? `rgba(255, 215, 64, ${(1 - p).toFixed(2)})`
          : `rgba(255, 82, 82, ${(1 - p).toFixed(2)})`;
        ctx.save();
        ctx.translate(h.x, h.y);
        ctx.rotate(h.angle);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.6 / Math.max(0.35, camera.zoom);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.42, r, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Mirror Teardrop Body (sleek needle relative to towering Star Destroyers, with crisp beacon aura!)
      ctx.save();
      ctx.translate(droplet.x, droplet.y);
      ctx.rotate(droplet.angle);
      const dScale = Math.max(0.42, Math.min(1.18, 0.24 / Math.max(0.14, camera.zoom)));
      const energyFrac = Math.max(0.25, droplet.energy / Math.max(1, world.cfg.energyMax));
      const auraR = Math.max(16 * dScale, 14 / Math.max(0.14, camera.zoom));

      const aura = ctx.createRadialGradient(0, 0, 1.5, 0, 0, auraR * (0.9 + 0.35 * energyFrac));
      aura.addColorStop(0, 'rgba(255, 255, 255, 0.90)');
      aura.addColorStop(
        0.35,
        isDragon ? 'rgba(255, 200, 96, 0.55)' : `rgba(80, 215, 255, ${(0.24 + 0.30 * energyFrac).toFixed(2)})`
      );
      aura.addColorStop(1, 'rgba(80, 210, 255, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR * (0.9 + 0.35 * energyFrac), 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(9.5 * dScale, 0);
      ctx.bezierCurveTo(9.5 * dScale, 5.2 * dScale, 1.5 * dScale, 5.8 * dScale, -12.0 * dScale, 0);
      ctx.bezierCurveTo(1.5 * dScale, -5.8 * dScale, 9.5 * dScale, -5.2 * dScale, 9.5 * dScale, 0);
      ctx.closePath();

      const bodyGrad = ctx.createRadialGradient(2.5 * dScale, -1.2 * dScale, 0.8, 0, 0, 11 * dScale);
      bodyGrad.addColorStop(0, '#ffffff');
      bodyGrad.addColorStop(0.55, droplet.lastReflectionColor || '#c0eeff');
      bodyGrad.addColorStop(1, '#3c5876');
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.restore();
    }

    // Floating Callouts
    for (let i = 0; i < fx.callouts.length; i++) {
      const co = fx.callouts[i];
      ctx.save();
      ctx.translate(co.x, co.y);
      if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
      ctx.globalAlpha = Math.max(0, 1 - co.age / co.maxAge);
      ctx.font = `800 ${Math.round(co.size / Math.max(0.32, camera.zoom))}px ui-monospace, Menlo, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = co.color;
      ctx.fillText(co.text, 0, 0);
      ctx.restore();
    }

    ctx.restore(); // end lighter
    ctx.restore(); // end world transform

    // Screen-Space Canon 15s Hubris Lock Banner for Human Fleet (Phase 0 — Droplet Invisible!)
    if (playerSide === 'fleet' && fleetState.phase === 0) {
      const remSec = Math.max(1, Math.ceil((fleetState.awakeTick - world.tick) / 60));
      const msg = t.t('fleetHubrisBanner', { s: remSec });
      ctx.save();
      ctx.font = '700 13px ui-monospace, Menlo, sans-serif';
      const tw = ctx.measureText(msg).width + 32;
      const bx = W * 0.5 - tw * 0.5;
      const by = camera.hudTopPad + 14;
      const pulse = 0.72 + 0.28 * Math.sin(timeSec * 6.5);
      ctx.fillStyle = 'rgba(28, 8, 12, 0.88)';
      ctx.strokeStyle = `rgba(255, 82, 82, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.fillRect(bx, by, tw, 30);
      ctx.strokeRect(bx, by, tw, 30);
      ctx.fillStyle = '#ff9e9e';
      ctx.textAlign = 'center';
      ctx.fillText(msg, W * 0.5, by + 19.5);
      ctx.restore();
    } else if (playerSide === 'fleet' && fleetState.endgameClimaxTriggered) {
      // V4.3 Last-Stand Climax Banner (dramatic 6.5s alert -> sleek persistent overdrive badge!)
      const isAlert = fleetState.endgameClimaxBannerTimer > 0;
      const msg = isAlert ? t.t('fleetClimaxBanner') : t.t('fleetClimaxBadge');
      ctx.save();
      ctx.font = isAlert ? '800 13px ui-monospace, Menlo, sans-serif' : '700 11.5px ui-monospace, Menlo, sans-serif';
      const tw = ctx.measureText(msg).width + (isAlert ? 34 : 24);
      const th = isAlert ? 30 : 22;
      const bx = W * 0.5 - tw * 0.5;
      const by = camera.hudTopPad + (isAlert ? 14 : 10);
      const pulse = 0.65 + 0.35 * Math.sin(timeSec * (isAlert ? 9.0 : 4.5));
      ctx.fillStyle = isAlert ? 'rgba(34, 18, 6, 0.90)' : 'rgba(14, 16, 28, 0.80)';
      ctx.strokeStyle = isAlert ? `rgba(255, 215, 64, ${pulse.toFixed(2)})` : `rgba(255, 196, 64, ${(0.55 * pulse).toFixed(2)})`;
      ctx.lineWidth = isAlert ? 1.8 : 1.2;
      ctx.fillRect(bx, by, tw, th);
      ctx.strokeRect(bx, by, tw, th);
      ctx.fillStyle = isAlert ? '#ffd740' : '#ffe082';
      ctx.textAlign = 'center';
      ctx.fillText(msg, W * 0.5, by + (isAlert ? 19.5 : 14.5));
      ctx.restore();
    }

    // Screen-Space Directional Threat Pointers for Droplet (when Flare reveals Deep-Sea OR Ahead-Four active!)
    if (playerSide === 'droplet') {
      this._drawThreatPointers(ctx, world, camera, timeSec, t);
    }

    // Left-Side Continuous Zoom-Synced Optical PiP Scope
    if ((playerSide === 'droplet' || playerSide === 'fleet') && uiState && uiState.pipOpen) {
      this._drawOpticalPiP(ctx, world, camera, fx, uiState, canSeeDroplet, timeSec, t);
    }

    // Bottom-Right Warcraft III-Style RTS Tactical Minimap
    if ((playerSide === 'droplet' || playerSide === 'fleet') && uiState && uiState.minimapOpen) {
      this._drawMinimap(ctx, world, camera, uiState, canSeeDroplet, timeSec, t);
    }

    // V2.8 Tactical Slow-Mo (Bullet-Time) Subtle Ice-Blue Focus Frame & Badge while Dragging!
    if (uiState && uiState.slowMoAlpha > 0.04) {
      const a = Math.min(1, uiState.slowMoAlpha);
      ctx.save();
      const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.34, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      vig.addColorStop(0, 'rgba(64, 210, 255, 0)');
      vig.addColorStop(1, `rgba(28, 128, 188, ${(0.22 * a).toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = `rgba(110, 232, 255, ${(0.42 * a).toFixed(3)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, W - 4, H - 4);

      const badgeTxt = t.t('slowMoBadge');
      ctx.font = '700 11px ui-monospace, Menlo, sans-serif';
      const bw = ctx.measureText(badgeTxt).width + 20;
      const bx = W * 0.5 - bw * 0.5;
      const by = camera.hudTopPad + 8;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(6, 18, 34, 0.86)';
      ctx.strokeStyle = 'rgba(92, 225, 230, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.fillRect(bx, by, bw, 22);
      ctx.strokeRect(bx, by, bw, 22);
      ctx.fillStyle = '#80f4ff';
      ctx.textAlign = 'center';
      ctx.fillText(badgeTxt, W * 0.5, by + 14.5);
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
        let maxPrep = 0;
        let maxStall = 0;
        let minReadyCd = Infinity;
        let hasReady = sq.readyCount > 0;
        for (let j = 0; j < sq.shipIds.length; j++) {
          const s = ships[sq.shipIds[j]];
          if (!s) continue;
          if (s.state === ShipState.DEEP_SEA_READY) {
            hasReady = true;
            maxPrep = 1.0;
            const rcd = s.readyCountdown || 0;
            if (rcd < minReadyCd) minReadyCd = rcd;
          } else if (s.state === ShipState.DEEP_SEA_PREP) {
            if (s.prepProgress > maxPrep) maxPrep = s.prepProgress;
            if (s.deepSeaStallTimer > maxStall) maxStall = s.deepSeaStallTimer;
          }
        }
        // Show Blue Prep badge from 35% (or anytime during Flare) & Yellow 3s Ignition badge immediately!
        if (droplet.flareTimer > 0 || hasReady || maxPrep >= 0.35) {
          const remSec = hasReady
            ? Math.max(1, Math.ceil(minReadyCd === Infinity ? 0 : minReadyCd))
            : Math.max(1, Math.ceil((1 - maxPrep) * world.cfg.deepSeaTime + maxStall));
          markers.push({
            x: sq.cx,
            y: sq.cy,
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
      const px = offScreen ? Math.max(padX, Math.min(W - padX, sp.x)) : sp.x;
      const py = offScreen ? Math.max(padTop, Math.min(H - padBot, sp.y)) : sp.y - 22;

      const color =
        m.kind === 'a4'
          ? '#ff4d4f'
          : m.kind === 'boost'
            ? '#ff7043'
            : m.kind === 'overg'
              ? '#d8b4fe'
              : m.kind === 'ready'
                ? '#ffd740'
                : m.kind === 'stalled'
                  ? '#ffca28'
                  : m.kind === 'abandoned'
                    ? '#94a3b8'
                    : '#38a3ff';
      const pulse = m.kind === 'abandoned' ? 0.72 : 0.82 + 0.18 * Math.sin(timeSec * 10 + i);
      ctx.globalAlpha = pulse;

      if (offScreen) {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-7, -7);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-7, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else if (m.kind !== 'a4') {
        // Crisp tactical bracket arrow + clear stage label!
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(px, py + 7);
        ctx.lineTo(px - 5.5, py - 2.5);
        ctx.lineTo(px + 5.5, py - 2.5);
        ctx.closePath();
        ctx.fill();

        let tag = '';
        if (m.kind === 'boost') {
          tag = t.lang === 'en' ? `IGNITING · ${m.remSec}s` : `红焰加速 · ${m.remSec}s`;
        } else if (m.kind === 'overg') {
          tag = t.lang === 'en' ? 'OVER-G DEAD · EMPTY' : '过载死舰 · 全员阵亡';
        } else if (m.kind === 'ready') {
          tag = t.lang === 'en' ? `LAUNCH×${m.count} · ${m.remSec}s` : `点火倒计时×${m.count} · ${m.remSec}s`;
        } else if (m.kind === 'stalled') {
          tag = t.lang === 'en' ? `FLARE HELD · ${Math.ceil(m.stalledSec)}s` : `强光压制 · 停${Math.ceil(m.stalledSec)}s`;
        } else if (m.kind === 'abandoned') {
          tag = t.lang === 'en' ? `DERELICT×${m.count} · SAFE` : `已弃舰×${m.count} · 失能`;
        } else {
          tag = t.lang === 'en' ? `DS PREP×${m.count} · ${m.remSec}s` : `深海注液×${m.count} · ${m.remSec}s`;
        }
        ctx.font = '700 10.5px ui-monospace, Menlo, sans-serif';
        const tw = ctx.measureText(tag).width + 10;
        ctx.fillStyle = m.kind === 'abandoned' ? 'rgba(15, 20, 30, 0.72)' : 'rgba(4, 12, 24, 0.86)';
        ctx.fillRect(px - tw * 0.5, py - 19, tw, 15);
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.fillText(tag, px, py - 8);
      }
    }
    ctx.restore();
  }

  _drawQueuedKillBox(ctx, activeBox, qBox, camera, t) {
    const color = '#c49bff';
    const lw = 2.0 / camera.zoom;
    ctx.save();
    // Dotted handoff connector arrow from Active Box -> Queued Next Box
    if (activeBox) {
      ctx.strokeStyle = 'rgba(196, 155, 255, 0.65)';
      ctx.lineWidth = 1.8 / camera.zoom;
      ctx.setLineDash([12 / camera.zoom, 8 / camera.zoom]);
      ctx.beginPath();
      ctx.moveTo(activeBox.cx, activeBox.cy);
      ctx.lineTo(qBox.cx, qBox.cy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = 'rgba(180, 120, 255, 0.06)';
    ctx.fillRect(qBox.minX, qBox.minY, qBox.w, qBox.h);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.setLineDash([10 / camera.zoom, 7 / camera.zoom]);
    ctx.strokeRect(qBox.minX, qBox.minY, qBox.w, qBox.h);
    ctx.setLineDash([]);

    ctx.translate(qBox.cx, qBox.minY - 14 / camera.zoom);
    if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
    const fontSize = Math.round(12 / camera.zoom);
    ctx.font = `700 ${fontSize}px ui-monospace, Menlo, sans-serif`;
    ctx.textAlign = 'center';
    const label = `${t.t('boxQueued')} [${qBox.grade}] · ${t.t('boxShips', { n: qBox.count })}`;
    const tw = ctx.measureText(label).width + 14 / camera.zoom;
    const th = 20 / camera.zoom;
    ctx.fillStyle = 'rgba(16, 10, 32, 0.85)';
    ctx.fillRect(-tw * 0.5, -th * 0.78, tw, th);
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  _drawKillBox(ctx, box, camera, timeSec, t, isPreview, isQueuePreview = false) {
    const color = isQueuePreview
      ? '#c49bff'
      : box.isAuto
        ? 'rgba(130, 210, 255, 0.58)'
        : (GRADE_COLORS[box.grade] || '#40e0ff');
    const lw = (isPreview ? 2.6 : 2.0) / camera.zoom;

    ctx.save();
    // Subtle translucent tactical fill
    ctx.fillStyle = isPreview
      ? (isQueuePreview ? 'rgba(196, 155, 255, 0.11)' : box.grade === 'S' ? 'rgba(255, 215, 64, 0.09)' : box.grade === 'C' ? 'rgba(255, 77, 79, 0.09)' : 'rgba(64, 224, 255, 0.08)')
      : (box.isAuto ? 'rgba(64, 224, 255, 0.03)' : 'rgba(255, 215, 64, 0.05)');
    ctx.fillRect(box.minX, box.minY, box.w, box.h);

    // Border (dashed for auto-sweep, sharp corner brackets for player Kill Box)
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    if (box.isAuto) {
      ctx.setLineDash([14 / camera.zoom, 10 / camera.zoom]);
      ctx.strokeRect(box.minX, box.minY, box.w, box.h);
      ctx.setLineDash([]);
    } else {
      ctx.globalAlpha = 0.35;
      ctx.strokeRect(box.minX, box.minY, box.w, box.h);
      ctx.globalAlpha = 1.0;

      // Glowing sci-fi corner L-brackets
      const cLen = Math.min(box.w * 0.28, box.h * 0.28, 36 / camera.zoom);
      ctx.lineWidth = lw * 1.65;
      ctx.beginPath();
      // TL
      ctx.moveTo(box.minX, box.minY + cLen); ctx.lineTo(box.minX, box.minY); ctx.lineTo(box.minX + cLen, box.minY);
      // TR
      ctx.moveTo(box.maxX - cLen, box.minY); ctx.lineTo(box.maxX, box.minY); ctx.lineTo(box.maxX, box.minY + cLen);
      // BL
      ctx.moveTo(box.minX, box.maxY - cLen); ctx.lineTo(box.minX, box.maxY); ctx.lineTo(box.minX + cLen, box.maxY);
      // BR
      ctx.moveTo(box.maxX - cLen, box.maxY); ctx.lineTo(box.maxX, box.maxY); ctx.lineTo(box.maxX, box.maxY - cLen);
      ctx.stroke();

      // Animated subtle radar scanline sweeping through active Kill Box
      if (!isPreview) {
        const scanY = box.minY + ((timeSec * 0.6) % 1) * box.h;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1.5 / camera.zoom;
        ctx.beginPath();
        ctx.moveTo(box.minX, scanY);
        ctx.lineTo(box.maxX, scanY);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // LIVE POSTMAN POLYLINE PREVIEW INSIDE DRAGGED BOX!
    if (isPreview && box.previewPath && box.previewPath.length > 1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.0 / camera.zoom;
      ctx.setLineDash([8 / camera.zoom, 6 / camera.zoom]);
      ctx.beginPath();
      ctx.moveTo(box.previewPath[0].x, box.previewPath[0].y);
      for (let i = 1; i < box.previewPath.length; i++) {
        ctx.lineTo(box.previewPath[i].x, box.previewPath[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Floating Grade & Count Tag above box (upright even in portrait 90° mode!)
    const tagX = box.cx;
    const tagY = box.minY - 14 / camera.zoom;
    ctx.save();
    ctx.translate(tagX, tagY);
    if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
    const fontSize = Math.round(13 / camera.zoom);
    ctx.font = `700 ${fontSize}px ui-monospace, Menlo, sans-serif`;
    ctx.textAlign = 'center';
    const label = isPreview
      ? `${isQueuePreview ? `${t.t('boxQueued')} · ` : ''}${t.t('boxShips', { n: box.count })} · ${t.t(box.gradeKey)}`
      : `${box.isAuto ? t.t('boxAuto') : `${t.t('boxActive')} [${box.grade}]`} · ${t.t('boxShips', { n: box.remainingCount })}`;

    const tw = ctx.measureText(label).width + 14 / camera.zoom;
    const th = 22 / camera.zoom;
    ctx.fillStyle = 'rgba(4, 10, 20, 0.82)';
    ctx.fillRect(-tw * 0.5, -th * 0.78, tw, th);
    ctx.fillStyle = color;
    ctx.fillText(label, 0, 0);
    ctx.restore();

    ctx.restore();
  }

  _drawBreakoutBox(ctx, box, camera, timeSec, t, isPreview) {
    const isSacrifice = box.kind === 'sacrifice';
    const color = isSacrifice
      ? '#ff5252'
      : box.isAuto
        ? 'rgba(130, 210, 255, 0.65)'
        : (GRADE_COLORS[box.grade] || '#40e0ff');
    const lw = (isPreview ? 2.6 : 2.0) / camera.zoom;

    ctx.save();
    ctx.fillStyle = isSacrifice
      ? 'rgba(255, 72, 66, 0.14)'
      : isPreview
        ? (box.grade === 'S' ? 'rgba(255, 215, 64, 0.11)' : box.grade === 'C' ? 'rgba(255, 120, 117, 0.10)' : 'rgba(64, 224, 255, 0.10)')
        : (box.isAuto ? 'rgba(64, 224, 255, 0.04)' : box.readyCount > 0 ? 'rgba(255, 215, 64, 0.09)' : 'rgba(56, 163, 255, 0.06)');
    ctx.fillRect(box.minX, box.minY, box.w, box.h);

    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    if (box.isAuto) {
      ctx.setLineDash([12 / camera.zoom, 9 / camera.zoom]);
      ctx.strokeRect(box.minX, box.minY, box.w, box.h);
      ctx.setLineDash([]);
    } else {
      ctx.globalAlpha = 0.36;
      ctx.strokeRect(box.minX, box.minY, box.w, box.h);
      ctx.globalAlpha = 1.0;

      // Glowing sci-fi corner L-brackets (exact visual mirror of Droplet Kill-Box!)
      const cLen = Math.min(box.w * 0.28, box.h * 0.28, 34 / camera.zoom);
      ctx.lineWidth = lw * 1.65;
      ctx.beginPath();
      ctx.moveTo(box.minX, box.minY + cLen); ctx.lineTo(box.minX, box.minY); ctx.lineTo(box.minX + cLen, box.minY);
      ctx.moveTo(box.maxX - cLen, box.minY); ctx.lineTo(box.maxX, box.minY); ctx.lineTo(box.maxX, box.minY + cLen);
      ctx.moveTo(box.minX, box.maxY - cLen); ctx.lineTo(box.minX, box.maxY); ctx.lineTo(box.minX + cLen, box.maxY);
      ctx.moveTo(box.maxX - cLen, box.maxY); ctx.lineTo(box.maxX, box.maxY); ctx.lineTo(box.maxX, box.maxY - cLen);
      ctx.stroke();

      // Live Deep-Sea charge progress bar along bottom edge of active Breakout Box
      if (!isPreview) {
        const prog = Math.max(0.02, Math.min(1, box.maxPrep || 0));
        const barH = 4.5 / camera.zoom;
        ctx.fillStyle = 'rgba(4, 14, 28, 0.72)';
        ctx.fillRect(box.minX, box.maxY - barH, box.w, barH);
        ctx.fillStyle = box.readyCount > 0 ? '#ffd740' : '#40e0ff';
        ctx.fillRect(box.minX, box.maxY - barH, box.w * prog, barH);

        // Pulsing red-amber heat-aggro warning border on oversized B/C boxes so player feels the threat / bait!
        if ((box.aggro || 0) >= 1.8) {
          const hp = 0.35 + 0.35 * Math.sin(timeSec * 8);
          ctx.strokeStyle = `rgba(255, 92, 92, ${hp.toFixed(2)})`;
          ctx.lineWidth = 2.4 / camera.zoom;
          ctx.setLineDash([14 / camera.zoom, 10 / camera.zoom]);
          ctx.strokeRect(box.minX - 10 / camera.zoom, box.minY - 10 / camera.zoom, box.w + 20 / camera.zoom, box.h + 20 / camera.zoom);
          ctx.setLineDash([]);
        }
      }
    }

    // Floating Grade, Ship Count & Progress Tag above box
    const tagX = box.cx;
    const tagY = box.minY - 14 / camera.zoom;
    ctx.save();
    ctx.translate(tagX, tagY);
    if (camera.portraitRotated) ctx.rotate(-Math.PI * 0.5);
    const fontSize = Math.round(12.5 / camera.zoom);
    ctx.font = `700 ${fontSize}px ui-monospace, Menlo, sans-serif`;
    ctx.textAlign = 'center';
    let label = '';
    if (isPreview && isSacrifice) {
      label = box.count === 0
        ? t.t('boxEmpty')
        : t.t('sacrificePinPreview', { n: box.count });
    } else if (isPreview) {
      const gKey =
        box.grade === 'S'
          ? 'breakoutGradeS'
          : box.grade === 'A'
            ? 'breakoutGradeA'
            : box.grade === 'B'
              ? 'breakoutGradeB'
              : box.grade === 'T'
                ? 'breakoutGradeT'
                : 'breakoutGradeC';
      label = box.count === 0
        ? t.t('boxEmpty')
        : `${t.t('boxShips', { n: box.count })} · ${t.t(gKey)}`;
    } else {
      const pct = Math.round((box.maxPrep || 0) * 100);
      const statusTxt = box.readyCount > 0
        ? (t.lang === 'en' ? 'IGNITING!' : '即将点火!')
        : `${pct}%`;
      const heatTag = !box.isAuto && (box.aggro || 0) >= 1.8 ? (t.lang === 'en' ? ' ⚠BEACON' : ' ⚠高热引敌') : '';
      label = box.isAuto
        ? `${t.t('breakoutBoxAuto')} · ${t.t('boxShips', { n: box.aliveCount })} · ${statusTxt}`
        : `${t.t('breakoutBoxActive')} [${box.grade}] · ${t.t('boxShips', { n: box.aliveCount })} · ${statusTxt}${heatTag}`;
    }

    const tw = ctx.measureText(label).width + 14 / camera.zoom;
    const th = 22 / camera.zoom;
    ctx.fillStyle = 'rgba(4, 10, 20, 0.84)';
    ctx.fillRect(-tw * 0.5, -th * 0.78, tw, th);
    ctx.fillStyle = !isPreview && box.readyCount > 0 ? '#ffd740' : color;
    ctx.fillText(label, 0, 0);
    ctx.restore();

    ctx.restore();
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
    const headerH = 22;
    const footerH = 20;

    // Continuous zoom synchronization: PiP ALWAYS renders the REAL world around The Droplet,
    // zooming deeper seamlessly as the player zooms in (capped at 2.45 so nearby warships & collisions stay squarely in frame!)
    const boost = uiState.pipBoost ? 1.85 : 1.0;
    const pipZoom = Math.max(0.76, Math.min(2.45, camera.zoom * 4.8 * boost));
    const isMacro = pipZoom >= 1.55;

    ctx.save();
    const rad = 10;
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();

    ctx.fillStyle = 'rgba(3, 8, 18, 0.90)';
    ctx.fill();

    ctx.save();
    ctx.clip();

    if (!canSeeDroplet) {
      ctx.fillStyle = '#040914';
      ctx.fillRect(x, y, w, h);
      const scanY = y + ((timeSec * 0.55) % 1) * h;
      ctx.strokeStyle = 'rgba(64, 224, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, scanY);
      ctx.lineTo(x + w, scanY);
      ctx.stroke();
      ctx.font = '700 11px ui-monospace, Menlo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(130, 195, 235, 0.72)';
      ctx.fillText(t.lang === 'en' ? 'NO OPTICAL LOCK' : '光学未锁定目标', x + w * 0.5, y + h * 0.5);
    } else {
      this._drawPipRealWorld(ctx, world, fx, rect, pipZoom, timeSec);
    }

    // Subtle optical scanline glass sheen
    ctx.fillStyle = 'rgba(120, 210, 255, 0.03)';
    for (let sy = y + headerH; sy < y + h - footerH; sy += 4) {
      ctx.fillRect(x, sy, w, 1);
    }

    // Top optical header bar showing real-time synchronized magnification!
    ctx.fillStyle = 'rgba(4, 10, 22, 0.78)';
    ctx.fillRect(x, y, w, headerH);
    ctx.font = '700 10px ui-monospace, Menlo, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = isMacro ? '#ffd740' : '#5ce1e6';
    const magStr = `${(pipZoom * 10).toFixed(0)}×`;
    const modeTitle = isMacro
      ? (t.lang === 'en' ? `CAM · MACRO ${magStr}` : `实景微距 · ${magStr}`)
      : (t.lang === 'en' ? `CAM · FOLLOW ${magStr}` : `实景随动 · ${magStr}`);
    ctx.fillText((uiState.pipBoost ? '◆ ' : '● ') + modeTitle, x + 8, y + 14.5);

    // Bottom optical telemetry strip
    ctx.fillStyle = 'rgba(4, 10, 22, 0.80)';
    ctx.fillRect(x, y + h - footerH, w, footerH);
    ctx.font = '700 9.5px ui-monospace, Menlo, sans-serif';
    ctx.textAlign = 'left';

    const underFire = droplet.deflectTimer > 0;
    const inDragon = droplet.dragonTimer > 0;
    const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);
    let statusTxt = !canSeeDroplet
      ? (t.lang === 'en' ? 'SIGNAL LOST · FOG' : '光学搜索中 · 未锁定')
      : (t.lang === 'en' ? '2.7K · DMG 0.000%' : '表温 2.7K · 损伤 0.000%');
    let statusColor = !canSeeDroplet ? '#7fa0ba' : '#9bd8f5';
    if (canSeeDroplet && underFire) {
      statusTxt = t.lang === 'en' ? 'DEFLECTED · 0.000% DMG' : '弹幕弹开 · 0.000% 损伤';
      statusColor = (Math.floor(timeSec * 8) & 1) === 0 ? '#ffd740' : '#ff9e80';
    } else if (canSeeDroplet && isSnapping) {
      statusTxt = t.lang === 'en' ? 'APEX SNAP · MACH∞' : '锐角穿刺 · 极速贯通';
      statusColor = '#80f4ff';
    } else if (canSeeDroplet && inDragon) {
      statusTxt = t.lang === 'en' ? 'SILVER DRAGON · IGNITE' : '银光巨龙 · 残骸引燃';
      statusColor = '#ffd740';
    } else if (canSeeDroplet && droplet.flareTimer > 0) {
      statusTxt = t.lang === 'en' ? 'SOLAR FLARE · SCAN' : '强光扫描 · 深海压制';
      statusColor = '#e0f7ff';
    }
    ctx.fillStyle = statusColor;
    ctx.fillText(statusTxt, x + 8, y + h - 6.5);

    ctx.restore(); // end inner clip

    ctx.strokeStyle = droplet.deflectTimer > 0 ? 'rgba(255, 196, 80, 0.75)' : 'rgba(92, 225, 230, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const bLen = 12;
    ctx.strokeStyle = isMacro ? '#ffd740' : '#5ce1e6';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(x, y + bLen); ctx.lineTo(x, y); ctx.lineTo(x + bLen, y);
    ctx.moveTo(x + w - bLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + bLen);
    ctx.moveTo(x, y + h - bLen); ctx.lineTo(x, y + h); ctx.lineTo(x + bLen, y + h);
    ctx.moveTo(x + w - bLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - bLen);
    ctx.stroke();

    ctx.restore();
  }

  // Unified Continuous Zoom-Synced Real-World Optical Scope (always mirrors live attacks, kills & mirror hull detail!)
  _drawPipRealWorld(ctx, world, fx, rect, pipZoom, timeSec) {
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
    if (!this.pipInit || Math.hypot(leadX - this.pipCamX, leadY - this.pipCamY) > 360) {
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
      bg.addColorStop(0, `rgba(${Math.round(35 + 75 * cloudHeat)}, ${Math.round(16 + 24 * cloudHeat)}, 26, 1)`);
      bg.addColorStop(1, '#030711');
      ctx.fillStyle = bg;
    } else {
      ctx.fillStyle = '#030711';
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
    ctx.strokeStyle = 'rgba(72, 165, 220, 0.08)';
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
        g.addColorStop(0, `rgba(255, 245, 205, ${(0.65 * ig).toFixed(2)})`);
        g.addColorStop(0.5, `rgba(255, 130, 50, ${(0.45 * ig).toFixed(2)})`);
        g.addColorStop(1, 'rgba(100, 20, 20, 0)');
      } else {
        g.addColorStop(0, `rgba(185, 70, 56, ${(c.alpha * 0.34).toFixed(2)})`);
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
      ctx.strokeStyle = b.isAuto ? 'rgba(130, 210, 255, 0.32)' : (GRADE_COLORS[b.grade] || '#40e0ff');
      ctx.lineWidth = 1.5 / pipZoom;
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
          tg.addColorStop(0, '#f5d0fe');
          tg.addColorStop(0.35, 'rgba(192, 132, 252, 0.90)');
          tg.addColorStop(1, 'rgba(126, 34, 206, 0)');
        } else if (isRedBoost) {
          tg.addColorStop(0, '#ffe082');
          tg.addColorStop(0.35, 'rgba(255, 82, 54, 0.92)');
          tg.addColorStop(1, 'rgba(255, 40, 20, 0)');
        } else {
          tg.addColorStop(0, isA4 ? '#ffffff' : 'rgba(128, 228, 255, 0.88)');
          tg.addColorStop(1, 'rgba(64, 180, 255, 0)');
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
        ctx.strokeStyle = s.deepSeaStallTimer > 0 ? '#ffd740' : '#40e0ff';
        ctx.lineWidth = 1.4 / Math.sqrt(pipZoom);
        ctx.beginPath();
        ctx.arc(s.x, s.y, shipW * 0.62, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * Math.max(0.1, s.prepProgress));
        ctx.stroke();
      }
    }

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

    for (let i = 0; i < fx.fireballs.length; i++) {
      const fb = fx.fireballs[i];
      if (Math.abs(fb.x - this.pipCamX) > halfSpan + fb.maxR || Math.abs(fb.y - this.pipCamY) > halfSpan + fb.maxR) continue;
      const p = fb.age / fb.maxAge;
      const grow = p < 0.32 ? p / 0.32 : 1 - (p - 0.32) / 0.68;
      const r = Math.max(2, fb.maxR * grow * (isMacro ? 0.52 : 0.65));
      const g = ctx.createRadialGradient(fb.x, fb.y, 0, fb.x, fb.y, r);
      g.addColorStop(0, `rgba(255, 255, 255, ${(grow * 0.96).toFixed(2)})`);
      g.addColorStop(0.35, fb.isSpearCut ? `rgba(110, 244, 255, ${(grow * 0.85).toFixed(2)})` : `rgba(255, 210, 96, ${(grow * 0.82).toFixed(2)})`);
      g.addColorStop(1, 'rgba(180, 30, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Recent embroidery polyline trail
    const trail = droplet.trail;
    const startIdx = Math.max(0, trail.length - 55);
    if (trail.length - startIdx > 1) {
      ctx.beginPath();
      ctx.moveTo(trail[startIdx].x, trail[startIdx].y);
      for (let i = startIdx + 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
      ctx.lineTo(droplet.x, droplet.y);
      ctx.strokeStyle = droplet.dragonTimer > 0 ? 'rgba(255, 205, 96, 0.82)' : 'rgba(110, 225, 255, 0.68)';
      ctx.lineWidth = 4.0 / Math.sqrt(pipZoom);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / Math.sqrt(pipZoom);
      ctx.stroke();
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
      ctx.strokeStyle = p < 0.35 ? `rgba(64,196,255,${(1 - p).toFixed(2)})` : p < 0.7 ? `rgba(255,215,64,${(1 - p).toFixed(2)})` : `rgba(255,82,82,${(1 - p).toFixed(2)})`;
      ctx.lineWidth = 1.8 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.38, r, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end lighter

    // Draw the REAL Strong-Interaction Mirror Droplet at (droplet.x, droplet.y) with macro chrome reflections & human attack deflections!
    this._drawMacroMirrorDroplet(ctx, world, pipZoom, timeSec);

    ctx.restore(); // end world transform

    // Subtle optical center reticle ticks
    ctx.strokeStyle = 'rgba(92, 225, 230, 0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy); ctx.lineTo(cx - 7, cy);
    ctx.moveTo(cx + 7, cy); ctx.lineTo(cx + 16, cy);
    ctx.moveTo(cx, cy - 16); ctx.lineTo(cx, cy - 7);
    ctx.moveTo(cx, cy + 7); ctx.lineTo(cx, cy + 16);
    ctx.stroke();
  }

  // High-detail real-world Mirror Teardrop (scales seamlessly from tactical to macro super-closeup!)
  _drawMacroMirrorDroplet(ctx, world, pipZoom, timeSec) {
    const { droplet } = world;
    const isMacro = pipZoom >= 1.5;
    const cloudHeat = Math.min(1, droplet.inCloudDensity * 1.15 + (droplet.dragonTimer > 0 ? 0.65 : 0));
    const impact = Math.min(1, droplet.impactFlashTimer / 0.24);
    const deflect = Math.min(1, droplet.deflectTimer / 1.4);
    const glare = Math.min(1, droplet.laserGlareTimer / 1.0 + (droplet.flareTimer > 0 ? 0.45 : 0));
    const isDragon = droplet.dragonTimer > 0;
    const isSnapping = Boolean(droplet.snapDash && droplet.snapDash.active);

    ctx.save();
    ctx.translate(droplet.x, droplet.y);
    ctx.rotate(droplet.angle);

    // Sleek mirror teardrop proportionate to the towering Star Destroyers (still showcases mirror reflections & sparks!)
    const dScale = isMacro ? 0.72 : 0.62;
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
    aura.addColorStop(0, isDragon ? 'rgba(255, 196, 86, 0.45)' : isSnapping ? 'rgba(130, 248, 255, 0.50)' : 'rgba(95, 215, 255, 0.28)');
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
    baseGrad.addColorStop(0.0, '#d8f4ff');
    baseGrad.addColorStop(0.20, '#ffffff');
    baseGrad.addColorStop(0.38, '#5882aa');
    baseGrad.addColorStop(0.54, '#0c1829');
    baseGrad.addColorStop(0.78, '#284668');
    baseGrad.addColorStop(1.0, '#c8eeff');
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
    ctx.strokeStyle = impact > 0.2 ? '#fff4d0' : 'rgba(225, 248, 255, 0.90)';
    ctx.lineWidth = Math.max(0.4, 1.1 / pipZoom);
    ctx.stroke();

    // Canon Zero-Damage Human Attack Effects (live on the real Droplet!)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Human Laser Glare reflecting off mirror dome
    if (glare > 0.05) {
      ctx.strokeStyle = `rgba(145, 246, 255, ${(0.80 * glare).toFixed(2)})`;
      ctx.lineWidth = 1.4 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.moveTo(26, -16);
      ctx.lineTo(9, -3);
      ctx.lineTo(20, -21);
      ctx.stroke();

      const fg = ctx.createRadialGradient(9, -3, 0, 9, -3, 7 * glare);
      fg.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * glare).toFixed(2)})`);
      fg.addColorStop(1, 'rgba(128, 240, 255, 0)');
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
          ctx.strokeStyle = `rgba(255, 224, 130, ${(0.9 * deflect).toFixed(2)})`;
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
            ctx.strokeStyle = sp % 2 === 0 ? `rgba(255, 215, 96, ${a.toFixed(2)})` : `rgba(255, 112, 67, ${a.toFixed(2)})`;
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
      ctx.strokeStyle = 'rgba(255, 210, 96, 0.72)';
      ctx.lineWidth = 1.1 / Math.sqrt(pipZoom);
      ctx.beginPath();
      ctx.moveTo(14.5, 0);
      ctx.bezierCurveTo(10, -8.5 - Math.sin(timeSec * 18) * 0.8, -3, -7.2, -17, -1.6);
      ctx.moveTo(14.5, 0);
      ctx.bezierCurveTo(10, 8.5 + Math.cos(timeSec * 18) * 0.8, -3, 7.2, -17, 1.6);
      ctx.stroke();
    } else if (isSnapping) {
      ctx.strokeStyle = 'rgba(150, 248, 255, 0.88)';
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
    if (W < 820) {
      const plot = Math.min(132, Math.max(106, Math.round(availH * 0.30)));
      const w = plot + 8;
      const h = plot + headerH + footerH;
      return {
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
    const worldSpan = (world && world.cfg ? world.cfg.escapeRadius : 3600) * 1.07;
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
    const rad = 10;
    const traceFrame = () => {
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
      ctx.lineTo(x, y + rad);
      ctx.quadraticCurveTo(x, y, x + rad, y);
      ctx.closePath();
    };

    traceFrame();
    ctx.fillStyle = 'rgba(3, 9, 19, 0.90)';
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Radar plot backdrop
    ctx.fillStyle = '#040a16';
    ctx.fillRect(plotX, plotY, plotSize, plotSize);

    // Subtle tactical grid & polar range rings
    ctx.strokeStyle = 'rgba(72, 165, 220, 0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, plotY); ctx.lineTo(cx, plotY + plotSize);
    ctx.moveTo(plotX, cy); ctx.lineTo(plotX + plotSize, cy);
    ctx.arc(cx, cy, 1600 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Dashed Deep-Space Escape Line (r = 3600)
    ctx.strokeStyle = 'rgba(64, 224, 255, 0.42)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, cfg.escapeRadius * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Molten debris clouds (warm faint mist)
    for (let i = 0; i < debrisClouds.length; i++) {
      const c = debrisClouds[i];
      const cr = Math.max(2, c.r * scale);
      ctx.fillStyle = c.ignitedTimer > 0 ? 'rgba(255, 196, 80, 0.35)' : `rgba(195, 72, 52, ${(c.alpha * 0.24).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(toMx(c.x), toMy(c.y), cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // All living ships plotted cleanly by Three-Fleet signature tint & tactical state
    let aliveShips = 0;
    const aheadFourList = [];
    const deepSeaList = [];
    const heroList = [];
    const fleetMiniColors = ['rgba(246, 204, 134, 0.88)', 'rgba(130, 238, 212, 0.88)', 'rgba(176, 218, 255, 0.88)'];

    for (let i = 0; i < ships.length; i++) {
      const s = ships[i];
      if (s.state === ShipState.DESTROYED || s.state === ShipState.ESCAPED) continue;
      aliveShips++;
      if (s.state === ShipState.AHEAD_FOUR || s.kamikazeTimer > 0) {
        aheadFourList.push(s);
      } else if (s.state === ShipState.ABANDONED) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.52)';
        ctx.fillRect(toMx(s.x) - 0.7, toMy(s.y) - 0.7, 1.4, 1.4);
      } else if (s.state === ShipState.DEEP_SEA_READY || s.state === ShipState.DEEP_SEA_PREP) {
        const showDS = playerSide === 'fleet' || droplet.flareTimer > 0 || s.state === ShipState.DEEP_SEA_READY || s.prepProgress >= 0.35;
        if (showDS) deepSeaList.push(s);
        else {
          ctx.fillStyle = fleetMiniColors[s.fleet] || fleetMiniColors[2];
          ctx.fillRect(toMx(s.x) - 0.8, toMy(s.y) - 0.8, 1.6, 1.6);
        }
      } else if (s.heroId) {
        heroList.push(s);
      } else {
        ctx.fillStyle = fleetMiniColors[s.fleet] || fleetMiniColors[2];
        ctx.fillRect(toMx(s.x) - 0.75, toMy(s.y) - 0.75, 1.5, 1.5);
      }
    }

    // Highlighted Hero flagships (gold pips)
    if (heroList.length > 0) {
      ctx.fillStyle = '#ffd740';
      for (let i = 0; i < heroList.length; i++) {
        const s = heroList[i];
        ctx.fillRect(toMx(s.x) - 1.5, toMy(s.y) - 1.5, 3, 3);
      }
    }

    // Highlighted Deep-Sea ships (Stage 1 Blue prep vs Stage 2 Yellow 3s Ignition!)
    if (deepSeaList.length > 0) {
      const blink = (Math.floor(timeSec * 6) & 1) === 0;
      for (let i = 0; i < deepSeaList.length; i++) {
        const s = deepSeaList[i];
        ctx.fillStyle =
          s.state === ShipState.DEEP_SEA_READY
            ? (blink ? '#ffd740' : '#ffab00')
            : (blink ? '#40c4ff' : '#2979ff');
        ctx.fillRect(toMx(s.x) - 1.5, toMy(s.y) - 1.5, 3.0, 3.0);
      }
    }

    // Urgent Ahead-Four breakout spears (blazing red for living ships; bright violet for Over-G dead ghost hulls!)
    for (let i = 0; i < aheadFourList.length; i++) {
      const s = aheadFourList[i];
      const mx = toMx(s.x);
      const my = toMy(s.y);
      ctx.strokeStyle = s.kamikazeTimer > 0 ? '#ff9100' : s.overGDead ? '#c084fc' : '#ff4d4f';
      ctx.lineWidth = s.kamikazeTimer > 0 ? 2.0 : 1.6;
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx - Math.cos(s.angle) * (s.kamikazeTimer > 0 ? 9 : 7), my - Math.sin(s.angle) * (s.kamikazeTimer > 0 ? 9 : 7));
      ctx.stroke();
      ctx.fillStyle = s.kamikazeTimer > 0 ? '#ffd740' : s.overGDead ? '#f5d0fe' : '#ffffff';
      ctx.fillRect(mx - 1.6, my - 1.6, 3.2, 3.2);
    }

    // Active & Queued Droplet Kill-Box outlines on minimap
    if (playerSide === 'droplet' && droplet.activeBox) {
      const b = droplet.activeBox;
      ctx.strokeStyle = b.isAuto ? 'rgba(128, 210, 255, 0.55)' : (GRADE_COLORS[b.grade] || '#ffd740');
      ctx.lineWidth = 1.1;
      ctx.strokeRect(toMx(b.minX), toMy(b.minY), b.w * scale, b.h * scale);
    }
    if (playerSide === 'droplet' && droplet.queuedBox) {
      const qb = droplet.queuedBox;
      ctx.strokeStyle = 'rgba(196, 155, 255, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(toMx(qb.minX), toMy(qb.minY), qb.w * scale, qb.h * scale);
    }
    if (playerSide === 'fleet' && world.fleetState.breakoutBoxes && world.fleetState.breakoutBoxes.length > 0) {
      const bbs = world.fleetState.breakoutBoxes;
      for (let i = 0; i < bbs.length; i++) {
        const bb = bbs[i];
        ctx.strokeStyle = bb.isAuto ? 'rgba(128, 210, 255, 0.6)' : (GRADE_COLORS[bb.grade] || '#40e0ff');
        ctx.lineWidth = 1.15;
        ctx.strokeRect(toMx(bb.minX), toMy(bb.minY), bb.w * scale, bb.h * scale);
      }
    }
    if (playerSide === 'fleet' && world.fleetState.feintBeacon) {
      const fb = world.fleetState.feintBeacon;
      ctx.strokeStyle = '#ffd740';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(toMx(fb.x), toMy(fb.y), 6.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (playerSide === 'fleet' && world.fleetState.cloudCage) {
      const cg = world.fleetState.cloudCage;
      ctx.strokeStyle = 'rgba(255, 112, 67, 0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(toMx(cg.x), toMy(cg.y), cg.r * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Droplet position & brief razor tail (respects Fleet fog of war!)
    if (canSeeDroplet) {
      const tr = droplet.trail;
      const tStart = Math.max(0, tr.length - 28);
      if (tr.length - tStart > 1) {
        ctx.strokeStyle = droplet.dragonTimer > 0 ? 'rgba(255, 210, 96, 0.78)' : 'rgba(110, 232, 255, 0.72)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(toMx(tr[tStart].x), toMy(tr[tStart].y));
        for (let i = tStart + 1; i < tr.length; i++) ctx.lineTo(toMx(tr[i].x), toMy(tr[i].y));
        ctx.lineTo(toMx(droplet.x), toMy(droplet.y));
        ctx.stroke();
      }
      const dmx = toMx(droplet.x);
      const dmy = toMy(droplet.y);
      const pulse = 3.2 + 1.2 * Math.sin(timeSec * 10);
      ctx.strokeStyle = playerSide === 'fleet' ? 'rgba(255, 77, 79, 0.85)' : 'rgba(128, 240, 255, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(dmx, dmy, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(dmx, dmy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Minimap tactical click pings (Warcraft III style expanding ring!)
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
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toMx(p.x), toMy(p.y), 2 + prog * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Classic Warcraft III White Camera Viewport Box (clamped cleanly inside radar plot bounds!)
    const clampMx = (v) => Math.max(plotX + 1, Math.min(plotX + plotSize - 1, v));
    const clampMy = (v) => Math.max(plotY + 1, Math.min(plotY + plotSize - 1, v));
    const c0 = camera.screenToWorld(0, camera.hudTopPad);
    const c1 = camera.screenToWorld(camera.width, camera.hudTopPad);
    const c2 = camera.screenToWorld(camera.width, camera.height - camera.hudBottomPad);
    const c3 = camera.screenToWorld(0, camera.height - camera.hudBottomPad);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(clampMx(toMx(c0.x)), clampMy(toMy(c0.y)));
    ctx.lineTo(clampMx(toMx(c1.x)), clampMy(toMy(c1.y)));
    ctx.lineTo(clampMx(toMx(c2.x)), clampMy(toMy(c2.y)));
    ctx.lineTo(clampMx(toMx(c3.x)), clampMy(toMy(c3.y)));
    ctx.closePath();
    ctx.stroke();

    // Header bar
    ctx.fillStyle = 'rgba(4, 10, 22, 0.84)';
    ctx.fillRect(x, y, w, headerH);
    ctx.font = '700 9.5px ui-monospace, Menlo, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#5ce1e6';
    ctx.fillText(t.t('minimapTitle'), x + 8, y + 13.5);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#a8cce6';
    ctx.fillText(`${aliveShips}`, x + w - 8, y + 13.5);

    // Footer interaction hint
    ctx.fillStyle = 'rgba(4, 10, 22, 0.84)';
    ctx.fillRect(x, y + h - footerH, w, footerH);
    ctx.font = '600 9px ui-monospace, Menlo, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(170, 214, 240, 0.85)';
    ctx.fillText(playerSide === 'droplet' ? t.t('minimapHintDroplet') : t.t('minimapHintFleet'), x + w * 0.5, y + h - 5.5);

    ctx.restore(); // end clip

    // Outer frame + sci-fi corner L-brackets (re-trace frame path after clip restore!)
    traceFrame();
    ctx.strokeStyle = 'rgba(92, 225, 230, 0.45)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    const bLen = 11;
    ctx.strokeStyle = '#5ce1e6';
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(x, y + bLen); ctx.lineTo(x, y); ctx.lineTo(x + bLen, y);
    ctx.moveTo(x + w - bLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + bLen);
    ctx.moveTo(x, y + h - bLen); ctx.lineTo(x, y + h); ctx.lineTo(x + bLen, y + h);
    ctx.moveTo(x + w - bLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - bLen);
    ctx.stroke();

    ctx.restore();
  }
}
