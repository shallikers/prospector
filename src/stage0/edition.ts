import type { MakeView } from './mapView';

/**
 * Which edition a build is. The full game offers both map views. Prospector
 * Classic is the flat 2D game on its own, with the monster pictures and the
 * letters option but no 3D view (Steve, 21 Dec 2026: "It feels like a
 * complete game"). Classic is built with `npm run build:classic`.
 */
export const CLASSIC: boolean = import.meta.env.MODE === 'classic';

/**
 * Load the 3D board. The edition is tested right here, where the build can
 * see it is fixed, so Prospector Classic's download leaves the 3D code and
 * three.js out altogether.
 */
export const load3d: () => Promise<MakeView> =
  import.meta.env.MODE === 'classic'
    ? () => Promise.reject(new Error('Prospector Classic has no 3D view'))
    : () => import('./board3d/board').then((m) => m.makeBoard);
