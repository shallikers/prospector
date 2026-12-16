import { hash } from './stonework';

/**
 * Smooth noise from a lattice of random values, the same at the same place
 * every time. Two pieces of rock that share a corner work out the same bump
 * there, so they meet with no seam.
 */
export function noise3(x: number, y: number, z: number, salt: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fade = (t: number): number => t * t * (3 - 2 * t);
  const u = fade(x - xi);
  const v = fade(y - yi);
  const w = fade(z - zi);
  const corner = (a: number, b: number, c: number): number => hash(xi + a + (zi + c) * 131, yi + b, salt) * 2 - 1;
  const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
  const x00 = lerp(corner(0, 0, 0), corner(1, 0, 0), u);
  const x10 = lerp(corner(0, 1, 0), corner(1, 1, 0), u);
  const x01 = lerp(corner(0, 0, 1), corner(1, 0, 1), u);
  const x11 = lerp(corner(0, 1, 1), corner(1, 1, 1), u);
  return lerp(lerp(x00, x10, v), lerp(x01, x11, v), w);
}

/** Two layers of noise, a broad one and a finer one, so rock is lumpy at more than one size. */
export function lumps(x: number, y: number, z: number, scale: number, salt: number): number {
  return noise3(x * scale, y * scale, z * scale, salt) * 0.7 + noise3(x * scale * 2.3, y * scale * 2.3, z * scale * 2.3, salt + 7) * 0.3;
}

/** How far a point of rock is pushed, each way, before it is scaled by how rough the rock is there. */
export function rockPush(x: number, y: number, z: number, scale: number): readonly [number, number, number] {
  return [lumps(x, y, z, scale, 41), lumps(x, y, z, scale, 42) * 0.6, lumps(x, y, z, scale, 43)];
}

/** The height of a dug floor at a point, before it is scaled by how bumpy the floor is there. */
export function floorLump(x: number, z: number, scale: number): number {
  return lumps(x, 0.5, z, scale, 51);
}
