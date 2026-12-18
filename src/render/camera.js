// Panoramic Strategic Camera2D with Portrait 90-deg Auto-Rotation, Zoom/Pan & Tactile Shake

export class Camera2D {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.zoom = 0.32;
    this.targetZoom = 0.32;
    this.minZoom = 0.08;
    this.width = 1280;
    this.height = 720;
    this.hudTopPad = 44;
    this.hudBottomPad = 62;
    this.centerY = 360;
    this.portraitRotated = false;
    this.shakeAmp = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.userPanX = 0;
    this.userPanY = 0;
    this.escapeRadius = 3200;
  }

  _recomputeBounds() {
    // Match the HUD bands in style.css. Narrow screens move the fleet strip to row two.
    this.hudTopPad = this.width <= 760 ? 64 : 44;
    // Fleet breakout row plus the dock gap.
    this.hudBottomPad = (this.width <= 680 ? 70 : 62) + (this.fleetDock ? 33 : 0);
    const availW = Math.max(200, this.width - 24);
    const availH = Math.max(1, this.height - this.hudTopPad - this.hudBottomPad);
    this.centerY = this.hudTopPad + availH * 0.5;

    // Guarantee full dashed Escape Circle fills maximum unobstructed space between compact top & bottom HUD at minZoom!
    const fitCircleZoom = Math.min(availW, availH) / (this.escapeRadius * 2.03);
    this.minZoom = Math.min(0.18, fitCircleZoom * 0.99);
    if (this.targetZoom < this.minZoom) this.targetZoom = this.minZoom;
    if (this.zoom < this.minZoom) this.zoom = this.minZoom;
  }

  resize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.portraitRotated = height > width * 1.12;
    this._recomputeBounds();
  }

  addShake(amount, reduceShake = false) {
    const mult = reduceShake ? 0.25 : 1.0;
    this.shakeAmp = Math.min(18, Math.max(this.shakeAmp, amount * mult));
  }

  // Panoramic strategic framing: fits the entire 100x20 matrix + outer breakout space clearly!
  resetForWorld(world) {
    this.fleetDock = world?.playerSide === 'fleet';
    this.userPanX = 0;
    this.userPanY = 0;
    this.shakeAmp = 0;
    this.x = 0;
    this.y = 0;
    if (world && world.cfg && world.cfg.escapeRadius) {
      this.escapeRadius = world.cfg.escapeRadius;
    }
    this._recomputeBounds();

    const availW = Math.max(200, this.width - 36);
    const availH = Math.max(1, this.height - this.hudTopPad - this.hudBottomPad);
    const longSpan = Math.max(availW, availH);
    const shortSpan = Math.min(availW, availH);
    // Matrix is ~2500 x 720; leave generous perimeter for outer scatter & Ahead-Four breakouts
    const fitLong = (longSpan * 0.90) / 3650;
    const fitShort = (shortSpan * 0.84) / 2450;
    this.zoom = Math.max(this.minZoom, Math.min(0.46, fitLong, fitShort));
    this.targetZoom = this.zoom;
  }

  update(world, dt, fxRng) {
    const lerp = 1 - Math.exp(-7 * dt);
    this.x += (this.userPanX - this.x) * lerp;
    this.y += (this.userPanY - this.y) * lerp;
    this.updateZoom(dt);

    if (this.shakeAmp > 0.1) {
      this.shakeX = (fxRng.next() * 2 - 1) * this.shakeAmp;
      this.shakeY = (fxRng.next() * 2 - 1) * this.shakeAmp;
      this.shakeAmp *= Math.exp(-11 * dt);
    } else {
      this.shakeAmp = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  applyTransform(ctx) {
    ctx.translate(this.width * 0.5 + this.shakeX, this.centerY + this.shakeY);
    if (this.portraitRotated) ctx.rotate(Math.PI * 0.5);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  worldToScreen(wx, wy) {
    const dx = (wx - this.x) * this.zoom;
    const dy = (wy - this.y) * this.zoom;
    if (this.portraitRotated) {
      return { x: this.width * 0.5 - dy + this.shakeX, y: this.centerY + dx + this.shakeY };
    }
    return { x: this.width * 0.5 + dx + this.shakeX, y: this.centerY + dy + this.shakeY };
  }

  screenToWorld(sx, sy) {
    const rx = sx - this.width * 0.5;
    const ry = sy - this.centerY;
    if (this.portraitRotated) {
      return { x: this.x + ry / this.zoom, y: this.y - rx / this.zoom };
    }
    return { x: this.x + rx / this.zoom, y: this.y + ry / this.zoom };
  }

  panByScreenDelta(dsx, dsy) {
    if (this.portraitRotated) {
      this.userPanX -= dsy / this.zoom;
      this.userPanY += dsx / this.zoom;
    } else {
      this.userPanX -= dsx / this.zoom;
      this.userPanY -= dsy / this.zoom;
    }
    this.userPanX = Math.max(-3400, Math.min(3400, this.userPanX));
    this.userPanY = Math.max(-3400, Math.min(3400, this.userPanY));
  }

  panToWorld(wx, wy, immediate = false) {
    this.userPanX = Math.max(-3400, Math.min(3400, wx));
    this.userPanY = Math.max(-3400, Math.min(3400, wy));
    if (immediate) {
      this.x = this.userPanX;
      this.y = this.userPanY;
    }
  }

  updateZoom(dt) {
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-6 * dt));
  }

  zoomBy(factor) {
    this.targetZoom = Math.max(this.minZoom, Math.min(1.5, this.targetZoom * factor));
  }
}
