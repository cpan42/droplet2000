// A still plate for the title screen. Nothing here reads the simulation or its RNG.
export function drawTitleProbe(plate) {
  const width = 480, height = 164;
  plate.width = width;
  plate.height = height;
  const ctx = plate.getContext('2d');
  const pixels = ctx.createImageData(width, height);

  // Revolve one smooth profile from its round nose to its tapered tip.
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

      // Trace the reflected view ray into a distant sky and a sunlit planet.
      // All the visible contrast comes from the environment seen in the mirror.
      const rx = 2 * nz * nx;
      const ry = 2 * nz * ny;
      const rz = 2 * nz * nz - 1;
      const planetDirection = -0.35 * rx - 0.91 * ry + 0.22 * rz;
      const limb = Math.max(0, Math.min(1, (planetDirection - 0.20) / 0.14));
      const coverage = limb * limb * (3 - 2 * limb);
      const backlight = Math.max(0, 0.36 * rx + 0.85 * ry - 0.39 * rz);
      const sky = 12 + 27 * (1 - rz) ** 2 / 4 + 76 * backlight ** 3;
      const sunward = Math.max(0, -0.58 * rx - 0.58 * ry + 0.57 * rz);
      const planet = 103 + 115 * sunward ** 2 + 60 * sunward ** 32;
      const light = sky + coverage * (planet - sky);
      const i = (y * width + x) * 4;
      pixels.data[i] = light * 0.97;
      pixels.data[i + 1] = light;
      pixels.data[i + 2] = light * 1.025 + 2;
      pixels.data[i + 3] = Math.min(1, radius - Math.abs(y + 0.5 - height / 2)) * 255;
    }
  }
  ctx.putImageData(pixels, 0, 0);
}
