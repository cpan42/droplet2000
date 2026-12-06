// A still plate for the title screen. Nothing here reads the simulation or its RNG.
export function drawTitleProbe(plate) {
  const width = 480, height = 164;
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
}
