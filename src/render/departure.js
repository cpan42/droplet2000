// A cut to the wreckage after the last battle tick. This scene owns no match state.
import { codaGlow, paintStarfield, debrisField, drawShard } from './wreckage.js';

export const DEPARTURE_SECONDS = 5.8;

function departureEase(x) {
  const u = Math.min(1, Math.max(0, x));
  return u * u * (3 - 2 * u);
}

export class DepartureScene {
  constructor(sprites, probe) {
    this.sprites = sprites;
    this.probe = probe;
    this.debris = debrisField();
    this.sky = document.createElement('canvas');
    this.sky.width = 0;
    this.elapsed = 0;
  }

  draw(layer, w, h, still) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3500000 / (w * h)));
    const pw = Math.round(w * ratio), ph = Math.round(h * ratio);
    if (layer.width !== pw || layer.height !== ph) {
      layer.width = pw;
      layer.height = ph;
    } else if (still && this.still) return;
    this.still = still;
    const g = layer.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    const time = still ? 2.55 : this.elapsed;
    const sunX = .79*w, sunY = .24*h;
    const unit = Math.min(w, h);
    if (this.sky.width !== w || this.sky.height !== h) {
      this.sky.width = w;
      this.sky.height = h;
      const bg = this.sky.getContext('2d');
      paintStarfield(bg, w, h, w, h);
      bg.globalCompositeOperation = 'lighter';
      codaGlow(bg, sunX, sunY, unit*.47, '#fff1d68c', '#f9b97b29');
      codaGlow(bg, sunX, sunY, unit*.11, '#fff4da', '#ffc48952');
      codaGlow(bg, sunX, sunY, unit*.024, '#fff', '#fff2cbef');
      bg.translate(sunX, sunY);
      bg.scale(1, .012);
      codaGlow(bg, 0, 0, unit*.29, '#fff8eb', '#ffcb7e49');
    }

    g.save();
    g.drawImage(this.sky, 0, 0, w, h);
    // The nearer pieces drift faster across the lens.
    const span = Math.min(w, h*1.7);
    for (const piece of this.debris) {
      const parallax = 1 + piece.size / 4;
      const x = w*(piece.x + (.5-piece.x)*.09 - time*piece.speed*parallax);
      const y = h*(piece.y + piece.x*.27 - .06 + time*piece.speed*parallax*.5);
      g.save();
      g.globalAlpha = .76;
      drawShard(g, piece, time, x, y, span*.74, this.sprites);
      g.restore();
    }

    // Drift nose first, reverse course, then recede along the solar sightline.
    const turn = departureEase((time-.85)/1.25);
    const launch = Math.max(0, time-2.12);
    const depth = 1 + launch**3 * 1.9;
    const x0 = w*(.35 + .13*(1 - Math.min(1, time/1.65))**2);
    const y0 = h*(.49 - .031*turn);
    const x = sunX + (x0-sunX)/depth, y = sunY + (y0-sunY)/depth;
    const angle = Math.atan2(sunY-y0, sunX-x0) * turn + Math.PI*(turn-1);
    const size = Math.min(span*.235, unit*.34)/depth;
    const fade = 1 - departureEase((time-3.65)/.65);
    if (fade > 0) {
      g.save();
      g.translate(x, y);
      g.rotate(angle);
      g.globalAlpha = fade;
      // The title probe's rounded nose faces left. Keep the nose forward.
      g.scale(-1, 1);
      codaGlow(g, 0, 0, size*.85, '#a5d7ff30');
      g.drawImage(this.probe, -.38*size, -.17*size, size, .34*size);
      g.globalCompositeOperation = 'lighter';
      const ignition = departureEase((time-1.85)/.44);
      const tail = .60*size;
      if (ignition) {
        g.globalAlpha = fade*ignition;
        const length = span*.39*departureEase(launch/.85);
        const trail = g.createLinearGradient(tail, 0, tail + length + 1, 0);
        trail.addColorStop(0, '#edfaff');
        trail.addColorStop(.26, '#9ccaff99');
        trail.addColorStop(1, '#8fb5ff00');
        g.fillStyle = trail;
        g.beginPath();
        g.moveTo(tail, -1.2);
        g.lineTo(tail+length, 0);
        g.lineTo(tail, 1.2);
        g.fill();
        codaGlow(g, tail, 0, 9 + size*.23, '#ffffff', '#9dcfff68');
        for (let i = 0; i < 3; i++) {
          const phase = (launch*1.7 + i/3)%1;
          const r = size*(.045 + .18*phase);
          g.globalAlpha = fade*ignition*(1-phase);
          g.strokeStyle = '#a2d6ff';
          g.beginPath();
          g.ellipse(tail + phase*size*.42, 0, r*.24, r, 0, 0, Math.PI*2);
          g.stroke();
        }
      }
      g.restore();
    }
    const shade = g.createLinearGradient(0, .51*h, 0, h);
    shade.addColorStop(0, 'transparent');
    shade.addColorStop(.58, '#030406ce');
    shade.addColorStop(1, '#030406f2');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
    g.restore();
  }
}
