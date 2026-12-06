// A still plate for the title screen. Nothing here reads the simulation or its RNG.
function makeProbePlate() {
  const width = 1024, height = 350;
  const plate = document.createElement('canvas');
  plate.width = width;
  plate.height = height;
  const ctx = plate.getContext('2d');
  const pixels = ctx.createImageData(width, height);

  // Revolve a rounded nose into a long, narrowing tail. Reflect a distant
  // planetary limb and streaks of light using the surface normal at each pixel.
  for (let x = 0; x < width; x++) {
    const u = (x + 0.5) / width;
    const radius = height * 1.28 * Math.sqrt(u) * (1 - u) ** 1.45;
    const slope = radius / width * (0.5 / u - 1.45 / (1 - u));
    const inv = 1 / Math.hypot(1, slope);
    const nx = -slope * inv;
    for (let y = Math.max(0, Math.floor(height / 2 - radius)); y < height / 2 + radius; y++) {
      const cross = (y + 0.5 - height / 2) / radius;
      if (Math.abs(cross) >= 1) continue;
      const ny = cross * inv;
      const nz = Math.sqrt(1 - cross * cross) * inv;
      const rx = 2 * nx * nz, ry = 2 * ny * nz, rz = 2 * nz * nz - 1;
      const horizon = ry + 0.24 * rx + 0.16 * rz;
      const limb = Math.exp(-Math.abs(horizon + 0.53) * 12);
      const sky = Math.max(0, -horizon) ** 2.4;
      const rim = (1 - nz) ** 4;
      const sheen = Math.exp(-((rx + 0.62) ** 2 * 9 + (ry + 0.72) ** 2 * 25));
      const earth = Math.exp(-Math.abs(horizon - 0.59 + 0.1 * rx) * 16);
      const light = 9 + 115 * sky + 95 * limb + 130 * sheen + 132 * rim + 9 * rz;
      const i = (y * width + x) * 4;
      pixels.data[i] = light * 0.95 + 92 * earth;
      pixels.data[i + 1] = light + 55 * earth + 3;
      pixels.data[i + 2] = light * 1.035 + 38 * earth + 6;
      pixels.data[i + 3] = Math.min(1, radius - Math.abs(y + 0.5 - height / 2)) * 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
  return plate;
}

export function mountTitlePlate(canvas) {
  let probe;
  const ctx = canvas.getContext('2d');
  const observer = new ResizeObserver(() => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const compact = w < 680;
    const scale = Math.min(compact ? w / 740 : w / 1050, h / 430);
    ctx.fillStyle = '#080b0e';
    ctx.fillRect(0, 0, w, h);

    // Dust hanging over the rim, then the backlit arc of a planet.
    const cx = w * (compact ? 0.65 : 0.72);
    const cy = h * (compact ? 0.72 : 0.54);
    const haze = ctx.createRadialGradient(cx, cy, 0, cx, cy, 470 * scale);
    haze.addColorStop(0, '#424449');
    haze.addColorStop(0.47, '#262b31');
    haze.addColorStop(1, '#080b0e');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);
    let seed = 1029;
    const noise = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 560; i++) {
      const x = noise() * w, y = noise() * h;
      const size = 0.35 + noise() ** 5 * 1.15;
      ctx.fillStyle = 'rgba(211,220,226,' + (0.1 + noise() * 0.54) + ')';
      ctx.fillRect(x, y, size, size);
    }
    ctx.save();
    ctx.translate(cx + 130 * scale, cy + 103 * scale);
    ctx.rotate(-0.24);
    ctx.scale(scale, scale);
    const radius = 2700;
    const planet = ctx.createRadialGradient(0, radius, radius - 160, 0, radius, radius + 72);
    for (const [stop, color] of [[0,'#090d11'],[0.59,'#191d22'],[0.677,'#50423e'],[0.686,'#ae8774'],[0.696,'#61514d'],[0.73,'rgba(126,99,84,.42)'],[1,'rgba(101,84,78,0)']]) {
      planet.addColorStop(stop, color);
    }
    ctx.fillStyle = planet;
    ctx.fillRect(-3200, -400, 6400, 2600);
    ctx.restore();

    // Twenty ranks of one hundred hulls in perspective, below the probe.
    ctx.save();
    ctx.translate(cx - 45 * scale, cy + 120 * scale);
    ctx.rotate(-0.22);
    ctx.scale(scale, scale);
    for (let row = 0; row < 20; row++) {
      const depth = 1 / (1.36 - row * 0.049);
      for (let col = 0; col < 100; col++) {
        const x = (col - 49.5) * depth * 5.2 + row * 2.5;
        const y = depth * 25;
        ctx.fillStyle = 'rgba(198,201,201,' + (0.26 + noise() * 0.5) + ')';
        ctx.fillRect(x, y, depth * 1.8, Math.max(0.5, depth * 0.42));
      }
    }
    ctx.restore();

    if (!probe) probe = makeProbePlate();
    ctx.save();
    ctx.translate(cx, cy - 24 * scale);
    ctx.rotate(-0.43);
    ctx.drawImage(probe, -205 * scale, -83 * scale, 485 * scale, 166 * scale);
    ctx.restore();
    const fade = ctx.createLinearGradient(0, 0, w, 0);
    fade.addColorStop(0, '#080b0e');
    fade.addColorStop(compact ? 0.22 : 0.34, 'rgba(8,11,14,.89)');
    fade.addColorStop(compact ? 0.65 : 0.59, 'rgba(8,11,14,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);
  });
  observer.observe(canvas);
}
