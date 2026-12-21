import type { Part } from './gear';

/**
 * Draw a picture made of parts on the 24 by 24 grid onto a canvas, in the
 * canvas's current fill and stroke colour, at a size in pixels with its top
 * left corner at x, y. The gear and the creature figures share it. Each
 * part's canvas path is made once and kept, as the map redraws many times
 * a second while things slide.
 */
export function drawPicture(ctx: CanvasRenderingContext2D, parts: readonly Part[], x: number, y: number, size: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 24, size / 24);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const part of parts) {
    const path = pathOf(part.d);
    if (part.w === undefined) ctx.fill(path, part.even ? 'evenodd' : 'nonzero');
    else {
      ctx.lineWidth = part.w;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

const PATHS = new Map<string, Path2D>();
function pathOf(d: string): Path2D {
  let path = PATHS.get(d);
  if (!path) {
    path = new Path2D(d);
    PATHS.set(d, path);
  }
  return path;
}
