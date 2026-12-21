import { CanvasTexture, SRGBColorSpace } from 'three';
import board from '../../data/board3d.json';
import { figureOf } from '../figures';
import type { Part } from '../gear';
import { drawPicture } from '../picture';

/**
 * Pictures for the 3D board, painted once onto small canvases and kept:
 * the creature figures, or their letters, for the stand-in figures, and
 * the gear pictures that lie on the floor. They are the same drawings as
 * the classic view's, so the two views always match.
 */

const SIZE = board.figure.textureSize;
const CACHE = new Map<string, CanvasTexture>();

function painted(name: string, paint: (ctx: CanvasRenderingContext2D) => void): CanvasTexture {
  let texture = CACHE.get(name);
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot paint the 3D figures');
  paint(ctx);
  texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  CACHE.set(name, texture);
  return texture;
}

/** A picture with a dark edge round it, so it reads on any floor. */
function outlined(ctx: CanvasRenderingContext2D, parts: readonly Part[], colour: string, margin: number): void {
  ctx.fillStyle = colour;
  ctx.strokeStyle = colour;
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = SIZE * 0.06;
  // Drawn twice, so the dark edge is solid.
  drawPicture(ctx, parts, margin, margin, SIZE - margin * 2);
  drawPicture(ctx, parts, margin, margin, SIZE - margin * 2);
  ctx.shadowBlur = 0;
  drawPicture(ctx, parts, margin, margin, SIZE - margin * 2);
}

/** A creature's stand-in picture: its figure, or its Hack letter, in its colour. */
export function creatureTexture(kind: string, letter: string, colour: string, pictures: boolean): CanvasTexture {
  return painted(`${pictures ? kind : `letter:${letter}`}:${colour}`, (ctx) => {
    if (pictures) {
      outlined(ctx, figureOf(kind), colour, SIZE * 0.06);
      return;
    }
    ctx.font = `700 ${Math.round(SIZE * 0.8)}px 'Chakra Petch', 'Arial Narrow', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = SIZE * 0.08;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(letter, SIZE / 2, SIZE * 0.54);
    ctx.fillStyle = colour;
    ctx.fillText(letter, SIZE / 2, SIZE * 0.54);
  });
}

/** A gear picture, to lie on the floor. */
export function gearTexture(name: string, parts: readonly Part[], colour: string): CanvasTexture {
  return painted(`gear:${name}:${colour}`, (ctx) => outlined(ctx, parts, colour, SIZE * 0.08));
}

/** Let go of every painted picture, when the 3D board closes. */
export function forgetPictures(): void {
  for (const texture of CACHE.values()) texture.dispose();
  CACHE.clear();
}
