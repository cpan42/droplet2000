// High-speed 2D spatial hash grid for 2,000+ ships & segment raycast checks

export class SpatialHashGrid {
  constructor(cellSize = 120) {
    this.cellSize = cellSize;
    this.invCell = 1 / cellSize;
    this.cells = new Map();
  }

  clear() {
    this.cells.clear();
  }

  _key(cx, cy) {
    return ((cx + 4096) << 14) | (cy + 4096);
  }

  insert(id, x, y) {
    const cx = Math.floor(x * this.invCell);
    const cy = Math.floor(y * this.invCell);
    const key = this._key(cx, cy);
    let bucket = this.cells.get(key);
    if (!bucket) {
      bucket = [];
      this.cells.set(key, bucket);
    }
    bucket.push(id);
  }

  queryRadius(x, y, radius, out = []) {
    out.length = 0;
    const minX = Math.floor((x - radius) * this.invCell);
    const maxX = Math.floor((x + radius) * this.invCell);
    const minY = Math.floor((y - radius) * this.invCell);
    const maxY = Math.floor((y + radius) * this.invCell);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.cells.get(this._key(cx, cy));
        if (bucket) {
          for (let i = 0; i < bucket.length; i++) out.push(bucket[i]);
        }
      }
    }
    return out;
  }

  queryAABB(minWx, minWy, maxWx, maxWy, pad = 0, out = []) {
    out.length = 0;
    const minX = Math.floor((minWx - pad) * this.invCell);
    const maxX = Math.floor((maxWx + pad) * this.invCell);
    const minY = Math.floor((minWy - pad) * this.invCell);
    const maxY = Math.floor((maxWy + pad) * this.invCell);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.cells.get(this._key(cx, cy));
        if (bucket) {
          for (let i = 0; i < bucket.length; i++) out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}

// Squared distance from point (px, py) to segment (x0, y0)-(x1, y1), plus projection t in [0,1]
export function distSqPointToSegment(px, py, x0, y0, x1, y1) {
  const vx = x1 - x0;
  const vy = y1 - y0;
  const wx = px - x0;
  const wy = py - y0;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-8) {
    return { distSq: wx * wx + wy * wy, t: 0 };
  }
  let t = (wx * vx + wy * vy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = x0 + t * vx - px;
  const dy = y0 + t * vy - py;
  return { distSq: dx * dx + dy * dy, t };
}
