// Cross-Engine Bit-Exact Deterministic Math (Pure IEEE-754 + - * / Math.sqrt)
// ECMA-262 leaves Math.sin / Math.cos / Math.atan2 / Math.hypot implementation-approximated,
// causing 1-ULP differences across Chrome, Safari, Firefox, and Node/V8 versions that cascade
// into replay divergence in a chaotic 2,000-ship simulation.
// Every function below uses ONLY IEEE-754 exact operations (+, -, *, /, Math.sqrt, Math.abs, Math.floor)
// so all JS engines and CPUs produce identical bits on every tick.

const DET_PI = 3.141592653589793;
const DET_HALF_PI = 1.5707963267948966;
const DET_INV_HALF_PI = 0.6366197723675814;

// Cody-Waite high-precision split of pi/2 for accurate quadrant range reduction
const DET_PIO2_HI = 1.5707963267341256;
const DET_PIO2_LO = 6.077100506506192e-11;
const DET_PIO2_LO2 = 2.0222662487959506e-21;

// fdlibm minimax coefficients for sin(r) and cos(r) on |r| <= pi/4 (< 2e-16 max error)
const DET_S1 = -1.6666666666666632e-1;
const DET_S2 = 8.333333333322489e-3;
const DET_S3 = -1.984126982985795e-4;
const DET_S4 = 2.7557313707070068e-6;
const DET_S5 = -2.5050760253406863e-8;
const DET_S6 = 1.58969099521155e-10;

const DET_C1 = 4.16666666666666e-2;
const DET_C2 = -1.388888888887411e-3;
const DET_C3 = 2.480158728947673e-5;
const DET_C4 = -2.7557314351390663e-7;
const DET_C5 = 2.087572321298175e-9;
const DET_C6 = -1.1359647557788195e-11;

// fdlibm atan(x) segment anchors & degree-23 minimax polynomial (< 5e-16 max error)
const DET_ATAN_HI = [
  0.0,
  0.4636476090008061,   // atan(0.5)
  0.7853981633974483,   // atan(1.0)
  0.982793723247329,    // atan(1.5)
  1.5707963267948966,   // atan(inf)
];
const DET_ATAN_LO = [
  0.0,
  2.2698777452961687e-17,
  3.061616997868383e-17,
  1.3903311031230998e-17,
  6.123233995736766e-17,
];
const DET_AT0 = 3.333333333333293e-1;
const DET_AT1 = -1.9999999999876483e-1;
const DET_AT2 = 1.4285714272503466e-1;
const DET_AT3 = -1.1111110405462356e-1;
const DET_AT4 = 9.090887133436507e-2;
const DET_AT5 = -7.69187620504483e-2;
const DET_AT6 = 6.661073137387531e-2;
const DET_AT7 = -5.8335701337905735e-2;
const DET_AT8 = 4.9768779946159324e-2;
const DET_AT9 = -3.6531572744216916e-2;
const DET_AT10 = 1.6285820115365782e-2;

function detKernelSin(r) {
  const z = r * r;
  return r + r * z * (DET_S1 + z * (DET_S2 + z * (DET_S3 + z * (DET_S4 + z * (DET_S5 + z * DET_S6)))));
}

function detKernelCos(r) {
  const z = r * r;
  return 1.0 - 0.5 * z + z * z * (DET_C1 + z * (DET_C2 + z * (DET_C3 + z * (DET_C4 + z * (DET_C5 + z * DET_C6)))));
}

export function detSin(x) {
  if (!Number.isFinite(x)) return NaN;
  const q = Math.floor(x * DET_INV_HALF_PI + 0.5);
  const r = ((x - q * DET_PIO2_HI) - q * DET_PIO2_LO) - q * DET_PIO2_LO2;
  const quad = ((q % 4) + 4) % 4;
  if (quad === 0) return detKernelSin(r);
  if (quad === 1) return detKernelCos(r);
  if (quad === 2) return -detKernelSin(r);
  return -detKernelCos(r);
}

export function detCos(x) {
  if (!Number.isFinite(x)) return NaN;
  const q = Math.floor(x * DET_INV_HALF_PI + 0.5);
  const r = ((x - q * DET_PIO2_HI) - q * DET_PIO2_LO) - q * DET_PIO2_LO2;
  const quad = ((q % 4) + 4) % 4;
  if (quad === 0) return detKernelCos(r);
  if (quad === 1) return -detKernelSin(r);
  if (quad === 2) return -detKernelCos(r);
  return detKernelSin(r);
}

function detAtanPos(x) {
  let id;
  let u;
  if (x < 0.4375) {
    id = 0;
    u = x;
  } else if (x < 0.6875) {
    id = 1;
    u = (2.0 * x - 1.0) / (2.0 + x);
  } else if (x < 1.1875) {
    id = 2;
    u = (x - 1.0) / (x + 1.0);
  } else if (x < 2.4375) {
    id = 3;
    u = (x - 1.5) / (1.0 + 1.5 * x);
  } else {
    id = 4;
    u = -1.0 / x;
  }
  const z = u * u;
  const w = z * z;
  const s1 = z * (DET_AT0 + w * (DET_AT2 + w * (DET_AT4 + w * (DET_AT6 + w * (DET_AT8 + w * DET_AT10)))));
  const s2 = w * (DET_AT1 + w * (DET_AT3 + w * (DET_AT5 + w * (DET_AT7 + w * DET_AT9))));
  if (id === 0) return u - u * (s1 + s2);
  return DET_ATAN_HI[id] - ((u * (s1 + s2) - DET_ATAN_LO[id]) - u);
}

export function detAtan2(y, x) {
  if (x === 0) {
    if (y > 0) return DET_HALF_PI;
    if (y < 0) return -DET_HALF_PI;
    return 0;
  }
  if (y === 0) return x > 0 ? 0 : DET_PI;
  const absY = Math.abs(y);
  const absX = Math.abs(x);
  const a = detAtanPos(absY / absX);
  if (x > 0) return y > 0 ? a : -a;
  return y > 0 ? DET_PI - a : -(DET_PI - a);
}

export function detHypot(dx, dy) {
  return Math.sqrt(dx * dx + dy * dy);
}
