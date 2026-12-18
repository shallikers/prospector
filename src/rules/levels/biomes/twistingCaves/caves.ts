import type { Point } from '../../../grid';
import type { LevelBuilder, Made } from '../../level';

/**
 * A rounded cave filling roughly a rectangle: two or three overlapping
 * ovals with a ragged edge, so no two caves are alike. Returns its floor.
 */
export function blob(b: LevelBuilder, rect: { x: number; y: number; width: number; height: number }, made: Made): Point[] {
  const parts = b.random.int(2, 3);
  const ovals = Array.from({ length: parts }, (_, i) => {
    const rx = (rect.width / 2) * (i === 0 ? 1 : 0.55 + b.random.next() * 0.3);
    const ry = (rect.height / 2) * (i === 0 ? 0.85 : 0.6 + b.random.next() * 0.35);
    const cx = rect.x + (rect.width - 1) / 2 + (i === 0 ? 0 : (b.random.next() - 0.5) * (rect.width - 2 * rx + 2));
    const cy = rect.y + (rect.height - 1) / 2 + (i === 0 ? 0 : (b.random.next() - 0.5) * (rect.height - 2 * ry + 2));
    return { cx, cy, rx, ry };
  });
  const squares: Point[] = [];
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      if (!b.interior(x, y)) continue;
      const inside = ovals.some((o) => ((x - o.cx) / o.rx) ** 2 + ((y - o.cy) / o.ry) ** 2 <= 1 + (b.random.next() - 0.5) * 0.3);
      if (inside) squares.push({ x, y });
    }
  }
  // Keep the largest joined part, so a cave is one space.
  const keys = new Set(squares.map((p) => p.y * b.width + p.x));
  let best: Point[] = [];
  const done = new Set<number>();
  for (const p of squares) {
    const k0 = p.y * b.width + p.x;
    if (done.has(k0)) continue;
    const part: Point[] = [p];
    done.add(k0);
    for (let i = 0; i < part.length; i++) {
      const q = part[i]!;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const k = (q.y + dy) * b.width + q.x + dx;
        if (keys.has(k) && !done.has(k)) {
          done.add(k);
          part.push({ x: q.x + dx, y: q.y + dy });
        }
      }
    }
    if (part.length > best.length) best = part;
  }
  for (const p of best) b.set(p.x, p.y, 'floor', made, false);
  return best;
}
