// A still plate for the title screen. Nothing here reads the simulation or its RNG.
export function drawTitleProbe(plate) {
  const width = 480, height = 240;
  plate.width = width;
  plate.height = height;
  const ctx = plate.getContext('2d');
  const pixels = ctx.createImageData(width, height);

  // Revolve one smooth profile from its round nose to its tapered tip.
  for (let x = 0; x < width; x++) {
    const u = (x + 0.5) / width;
    const radius = width * 0.75 * Math.sqrt(u) * (1 - u) ** 1.5;
    const slope = radius / width * (0.5 / u - 1.5 / (1 - u));
    const inv = 1 / Math.hypot(1, slope);
    const nx = -slope * inv;
    for (let y = Math.max(0, Math.floor(height / 2 - radius)); y < height / 2 + radius; y++) {
      const cross = (y + 0.5 - height / 2) / radius;
      if (Math.abs(cross) >= 1) continue;
      const ny = cross * inv;
      const nz = Math.sqrt(1 - cross * cross) * inv;

      // A large overhead source rolls across the convex body. A smaller
      // reflection on the nose catches the eye at the menu's actual size.
      const fill = (1 - ny) * 0.5;
      const softbox = Math.max(0, -0.38 * nx - 0.68 * ny + 0.627 * nz);
      const glint = Math.max(0, -0.54 * nx - 0.54 * ny + 0.646 * nz);
      const light = 14 + 80 * fill ** 2 + 128 * softbox ** 4
        + 68 * glint ** 48 + 22 * (1 - nz) ** 3;
      const i = (y * width + x) * 4;
      pixels.data[i] = light * 0.97;
      pixels.data[i + 1] = light + 2;
      pixels.data[i + 2] = light * 1.02 + 5;
      pixels.data[i + 3] = Math.min(1, radius - Math.abs(y + 0.5 - height / 2)) * 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
