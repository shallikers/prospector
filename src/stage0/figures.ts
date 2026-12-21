import tiles from '../data/tiles.json';
import { type Part, circle } from './gear';

/**
 * Flat silhouettes for the monsters and the prospector, drawn in the
 * classic view in place of the Hack letters. Each is a few shapes on the
 * same 24 by 24 grid as the gear pictures, facing right, so it stays sharp
 * at any size. A part with a width is a line; one without is filled, and a
 * filled part marked `even` has holes where its shapes overlap, for eyes
 * and mouths. Monsters of one family share a figure and differ by colour,
 * as the requirements set out. Which figure each monster uses is in
 * tiles.json.
 */

const ellipse = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${cx - rx} ${cy} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;

/**
 * A path moved, scaled or mirrored. Only absolute M, L, C, Q and Z are
 * allowed, so every number is one of an x and y pair.
 */
export function placed(d: string, map: (x: number, y: number) => [number, number]): string {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? [];
  const out: string[] = [];
  let pending: number | null = null;
  for (const t of tokens) {
    if (/[A-Za-z]/.test(t)) {
      if (!'MLCQZ'.includes(t)) throw new Error(`placed() cannot move a path with ${t}`);
      out.push(t);
    } else if (pending === null) pending = Number(t);
    else {
      const [x, y] = map(pending, Number(t));
      out.push(`${+x.toFixed(2)} ${+y.toFixed(2)}`);
      pending = null;
    }
  }
  return out.join(' ');
}

/** A path seen in a mirror: left and right swapped. */
const mirror = (d: string): string => placed(d, (x, y) => [24 - x, y]);
/** A path shrunk by a share about the grid's corner, then moved. */
const shrunk = (d: string, s: number, dx: number, dy: number): string => placed(d, (x, y) => [x * s + dx, y * s + dy]);

/** A shaggy outline: a ring of points, in and out by turns. */
function shaggy(cx: number, cy: number, r: number, spikes: number, depth: number): string {
  const points: string[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = (Math.PI * i) / spikes - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r - depth;
    points.push(`${+(cx + Math.cos(a) * rr).toFixed(2)} ${+(cy + Math.sin(a) * rr).toFixed(2)}`);
  }
  return `M${points.join(' L')} Z`;
}

const BAT = 'M12 9 C13.5 9 14 10 14 11 C16 8 19 7 22.5 8 C21 9.5 21 11 21.5 13 C19.5 12 18 12.5 17 14 C16 13 15 13 14 14 L12 16 L10 14 C9 13 8 13 7 14 C6 12.5 4.5 12 2.5 13 C3 11 3 9.5 1.5 8 C5 7 8 8 10 11 C10 10 10.5 9 12 9 Z M10.8 9.6 L10.4 7 L11.9 9.1 Z M13.2 9.6 L13.6 7 L12.1 9.1 Z';
const MOTH_UPPER = 'M11.4 11 C8 4 3 3.5 2.5 7.5 C2 11.5 7 13 11.4 12.2 Z';
const MOTH_LOWER = 'M11.4 12.8 C8 13 4.5 15 5.5 18.5 C7 20.5 10 17.5 11.4 14.2 Z';
const BEE_WINGS = 'M13 10 C10 8 9 3 11.5 2.5 C14 2 15 7 13 10 Z M14 10 C14 6 17 3 18.5 4.5 C20 6 17 9 14 10 Z';
const CRAB_CLAW = 'M2.5 7.5 C1 4 4 1.5 6 3.5 L4.4 5 L6.3 6 C5.6 8 3.6 8.6 2.5 7.5 Z';
const SPIDER_LEGS = 'M10.5 8.5 L6.5 5.5 L4.5 1.5 M10.2 10 L5.5 9.5 L2 6.5 M10.2 12.5 L5.5 14 L2.5 18.5 M10.8 14.5 L7.5 18.5 L6.5 22.5';

/** The figures, by name. */
export const FIGURES: Readonly<Record<string, readonly Part[]>> = {
  // The prospector: a miner's helmet and lamp, a lantern in hand and a pick on the shoulder.
  prospector: [
    { d: 'M8.6 6.2 C8.6 2.6 14.6 2.6 14.6 6.2 Z' },
    { d: 'M7.4 6.2 L15.8 6.2', w: 1.4 },
    { d: circle(15.2, 4.6, 1.2) },
    { d: circle(11.6, 8.3, 2.3) },
    { d: 'M8 10.8 L15.2 10.8 L15.7 17 L7.5 17 Z' },
    { d: 'M9.6 17 L9.1 21.6 M13.6 17 L14.1 21.6', w: 2.1 },
    { d: 'M15 11.6 L18 15', w: 1.5 },
    { d: 'M16.8 15.4 L19.8 15.4 L20.2 19.8 L16.4 19.8 Z' },
    { d: 'M8.6 11.2 L4.6 3', w: 1.3 },
    { d: 'M1.8 5.6 Q4.6 1.8 8.2 2.6', w: 1.5 },
  ],
  rat: [
    { d: 'M3.5 15 C3.5 10.5 8.5 8.5 12.5 9 C16 9.5 18 11 20.5 13 L22.5 14.6 L19.5 15.6 C17 16.6 14 17.2 10 17.2 C6.5 17.2 3.5 17 3.5 15 Z' },
    { d: circle(15.6, 9.6, 1.9) },
    { d: 'M4 15.6 C1.5 16.2 1.2 19.2 3.6 20.2 C5.8 21 8 20.2 9.2 19.2', w: 1.2 },
    { d: 'M8 17 L7.4 19.4 M14.2 16.6 L14.8 19', w: 1.5 },
  ],
  newt: [
    { d: 'M1.5 14 C5 12.6 8 12.6 11 13 C14 12 17 11.5 19.2 12 C21.4 12.4 22.8 13 22.4 14 C21.6 15 19.4 15.1 17 15.1 C14 15.6 11 15.6 8 15.3 C5.5 15.4 3.5 15.4 1.5 14 Z' },
    { d: 'M9 15 L7 17.8 M16 15 L18 17.8 M9.5 13 L7.5 10.4 M16 12.4 L18 10.2', w: 1.4 },
  ],
  salamander: [
    { d: 'M1.5 15 C5 13.6 8 13.6 11 14 C14 13 17 12.5 19.2 13 C21.4 13.4 22.8 14 22.4 15 C21.6 16 19.4 16.1 17 16.1 C14 16.6 11 16.6 8 16.3 C5.5 16.4 3.5 16.4 1.5 15 Z' },
    { d: 'M7.5 14 L8.6 9 L10.2 12.6 L11.8 6.5 L13.6 12.4 L15.2 8 L16.4 12.8 Z' },
    { d: 'M9 16 L7 18.8 M16 16 L18 18.8', w: 1.4 },
  ],
  gridBug: [
    { d: 'M7 9 L17 9 L17 15 L7 15 Z' },
    { d: 'M7 10.2 L3 10.2 M7 13.8 L3 13.8 M17 10.2 L21 10.2 M17 13.8 L21 13.8 M10 9 L10 5 M14 9 L14 5 M10 15 L10 19 M14 15 L14 19', w: 1.4 },
  ],
  dog: [
    { d: 'M5 11 C8 10 13 10 16 10.5 L17 8 L18 4.8 L19.6 7.5 L22.2 8.5 L22.6 10.1 L19.6 11 L18.6 13 C18 15 17 15 16 15 L16 20 L14.4 20 L13.9 15.5 L8.6 15.5 L8.1 20 L6.5 20 L6 15 C5 14 4.5 12.5 5 11 Z' },
    { d: 'M5.6 11.5 C3.5 11 2.4 9 2 6.8', w: 1.7 },
  ],
  mould: [
    { d: circle(7, 16, 4) },
    { d: circle(13, 14.2, 5) },
    { d: circle(18.4, 17, 3.4) },
    { d: 'M2 20.2 L22 20.2', w: 1.4 },
    { d: circle(9.5, 6.8, 1.1) },
    { d: circle(15, 5.2, 0.9) },
    { d: circle(19.6, 9, 0.9) },
  ],
  mushroom: [
    { d: 'M3.6 12.4 C3.6 5.6 20.4 5.6 20.4 12.4 Z' },
    { d: 'M10 12 L9.4 20.6 L14.6 20.6 L14 12 Z' },
    { d: 'M7 12.2 C6 15 7 17 4.8 19.4 M17 12.2 C18 15 17 17 19.2 19.4', w: 1.2 },
  ],
  kobold: [
    { d: circle(11, 7, 2.9) },
    { d: 'M8.6 6.2 L4.2 3.8 L8.4 8.4 Z M13.4 6.2 L17.2 3.4 L13.8 8.4 Z' },
    { d: 'M8 10.2 L14 10.2 L15 16 L7 16 Z' },
    { d: 'M9 16 L8.5 21 M13 16 L13.5 21', w: 2 },
    { d: 'M8 15 C5 16 4 18 2.8 20.2', w: 1.3 },
    { d: 'M14 11 L18 13', w: 1.6 },
    { d: 'M18.2 22 L18.2 4', w: 1.2 },
    { d: 'M17 4.6 L18.2 1.4 L19.4 4.6 Z' },
  ],
  eye: [
    { d: circle(12, 10.5, 7.6) + circle(13.4, 10.5, 4), even: true },
    { d: circle(13.8, 10.5, 2) },
    { d: 'M8 18 C8 20 7 21 6 22.4 M12 18.6 L12 22.8 M16 18 C16 20 17 21 18 22.4', w: 1.2 },
  ],
  bat: [{ d: BAT }],
  batSwarm: [{ d: shrunk(BAT, 0.55, 0.5, 0) }, { d: shrunk(BAT, 0.55, 10.5, 3.5) }, { d: shrunk(BAT, 0.55, 3, 10.5) }],
  moth: [
    { d: MOTH_UPPER },
    { d: mirror(MOTH_UPPER) },
    { d: MOTH_LOWER },
    { d: mirror(MOTH_LOWER) },
    { d: 'M12 8 L12 18.4', w: 2 },
    { d: 'M12 8 C11 5 9.5 4 8.4 3.4 M12 8 C13 5 14.5 4 15.6 3.4', w: 0.9 },
  ],
  goblin: [
    { d: circle(10, 7.6, 3.1) },
    { d: 'M7.2 7 L2.8 5.4 L7.2 9.2 Z M12.8 7 L17.2 5.4 L12.8 9.2 Z' },
    { d: 'M7 11 L13 11 L14 17 L6 17 Z' },
    { d: 'M8 17 L7.5 21.6 M12 17 L12.5 21.6', w: 2 },
    { d: 'M13.5 12 L17 14', w: 1.8 },
    { d: 'M16 15.5 L19.8 6.5', w: 2.4 },
    { d: circle(20.2, 6, 2) },
  ],
  gnome: [
    { d: 'M7.6 8 L11 1.2 L14.4 8 Z' },
    { d: circle(11, 9.2, 2.5) },
    { d: 'M8.4 10.2 C9 15.4 13 15.4 13.6 10.2 Z' },
    { d: 'M7 12.4 L15 12.4 L16 18.2 L6 18.2 Z' },
    { d: 'M8.5 18 L8.5 21.6 M13.5 18 L13.5 21.6', w: 2 },
    { d: 'M16 19.4 L19 7', w: 1.5 },
    { d: 'M15.4 7.2 Q19 4.8 22.2 8.6', w: 1.6 },
  ],
  leprechaun: [
    { d: 'M8 6 L8 1.4 L14 1.4 L14 6 Z' },
    { d: 'M5.8 6 L16.2 6', w: 1.6 },
    { d: circle(11, 8.5, 2.4) },
    { d: 'M8 11 L14 11 L14.5 17 L7.5 17 Z' },
    { d: 'M9 17 L8.5 21.6 M13 17 L13 21.6', w: 1.8 },
    { d: 'M14.6 16.2 C14.6 21.4 21.4 21.4 21.4 16.2 Z' },
    { d: 'M14 16.2 L22 16.2', w: 1.4 },
    { d: circle(16.8, 14.6, 1.2) },
    { d: circle(19.2, 14.4, 1.2) },
  ],
  imp: [
    { d: circle(12, 8, 2.8) },
    { d: 'M10 6.4 L8.4 2.8 L11 5.4 Z M14 6.4 L15.6 2.8 L13 5.4 Z' },
    { d: 'M10 11 C6 7 3 8 2 10 C4 10.5 4.5 12 4.5 13.5 C6 12.5 8 13 10 14 Z' },
    { d: mirror('M10 11 C6 7 3 8 2 10 C4 10.5 4.5 12 4.5 13.5 C6 12.5 8 13 10 14 Z') },
    { d: 'M10 10.6 L14 10.6 L14.5 16 L9.5 16 Z' },
    { d: 'M10.5 16 L10 20.6 M13.5 16 L14 20.6', w: 1.6 },
    { d: 'M13.4 15.4 C17 17 19 16 20 18.8', w: 1.2 },
    { d: 'M19 18.4 L21.8 20.4 L19.4 20.9 Z' },
  ],
  blob: [
    {
      d:
        'M3 19 C3 13 7 8 12 8 C17 8 21 13 21 19 C19 20.5 17 19 15 20 C13 21 11 19.5 9 20.5 C7 21 5 19.5 3 19 Z' +
        circle(9, 13, 1.3) +
        circle(14.6, 12, 1) +
        circle(12.2, 16, 0.9),
      even: true,
    },
  ],
  cube: [
    { d: 'M4 9 L8 5 L20 5 L20 17 L16 21 L4 21 Z M4 9 L16 9 L16 21 M16 9 L20 5', w: 1.5 },
    { d: circle(10, 13.4, 2.3) },
    { d: 'M8.8 15 L11.2 15 L11 17 L9 17 Z' },
  ],
  orc: [
    { d: circle(11, 6.4, 3) },
    { d: 'M9.6 8.6 L9.2 10.8 L10.4 9.2 Z M12.4 8.6 L12.8 10.8 L11.6 9.2 Z' },
    { d: 'M4.8 10 L17.2 10 L16 17 L6 17 Z' },
    { d: 'M5.4 10.5 L3.4 16 M16.6 10.5 L18.6 14', w: 2.2 },
    { d: 'M8 17 L7.5 21.6 M14 17 L14.5 21.6', w: 2.4 },
    { d: 'M18.6 20.4 L19.6 4.8', w: 1.4 },
    { d: 'M19.4 4.8 C23 4.8 23.6 9 22.6 11.2 L19.5 10.2 Z' },
  ],
  bee: [
    {
      d: ellipse(8.6, 13, 5.4, 3.8) + 'M6.8 9.8 L8 9.8 L8 16.2 L6.8 16.2 Z M9.8 9.4 L11 9.4 L11 16.6 L9.8 16.6 Z',
      even: true,
    },
    { d: circle(14.2, 12, 2.6) },
    { d: circle(17.6, 11.2, 2.3) },
    { d: 'M3.6 12.6 L1.2 13.6 L3.6 14.2 Z' },
    { d: BEE_WINGS },
    { d: 'M11.4 16 L10.4 19.2 M13.6 14.6 L13.6 18.6 M15.6 13.8 L17 17.6', w: 1 },
    { d: 'M18.4 9.4 L20.4 6.6', w: 0.9 },
  ],
  ant: [
    { d: circle(6, 13, 3.4) },
    { d: circle(11.6, 12.6, 2) },
    { d: circle(16.6, 11, 2.5) },
    { d: 'M18.6 12 L21.2 13.6 M18.6 10.6 L21.6 10.4', w: 1.2 },
    { d: 'M11 13.6 L8 18.6 M11.8 14 L12 19 M12.8 13.6 L16 18.6', w: 1.2 },
    { d: 'M17 8.8 C18 6 20 5 21.6 5.4', w: 0.9 },
  ],
  beetle: [
    { d: 'M2.6 15 C2.6 8 8 6 13 6 C17 6 19 9 19 13 L19 15 Z' },
    { d: 'M18.4 10 C21 10 22.6 11.6 22 14.2 L18.8 14.6 Z' },
    { d: 'M21 11 L23.2 7.4', w: 1.4 },
    { d: 'M6 15 L4.4 19.2 M10.4 15 L10.4 19.6 M15 15 L16.6 19.2', w: 1.4 },
  ],
  scorpion: [
    { d: ellipse(11, 16, 6, 2.6) },
    { d: 'M5.6 15.6 C2 14 2 8 5 5.6 C7 4 10 5 10.6 7.6', w: 1.9 },
    { d: 'M10.4 7.2 L12.8 9 L10 9.6 Z' },
    { d: 'M16.4 15 L19 13', w: 1.5 },
    { d: 'M18 13 C19 10 22.6 10 22.6 12.6 L20.6 12.6 L22.6 14 C21.6 15.6 19 15 18 13 Z' },
    { d: 'M8 17.6 L6.4 20.2 M11 18.2 L10.6 20.8 M14 17.6 L15 20.2', w: 1 },
  ],
  rustMonster: [
    { d: 'M3 16 C3 11 7 9 12 9 C16 9 19 11 20 14 L21 16 Z' },
    { d: 'M6 16 L6 20 M10 16 L10 20 M14 16 L14 20 M18 16 L18 20', w: 2 },
    { d: 'M19 11 C20 7 21.6 5 23 4 M18 10.6 C18 6 17 4 15.4 3', w: 1 },
    { d: 'M23 4 C21 2 19.8 4.4 21.2 6 Z M15.4 3 C17.6 1.4 18.4 3.8 16.8 5 Z' },
    { d: 'M3.6 14 L1.2 11.6', w: 1.4 },
    { d: 'M1.2 11.6 L-0.2 10 L2.4 10.2 Z' },
  ],
  nymph: [
    { d: circle(12, 5.4, 2.3) },
    { d: 'M9.8 5 C9 9 8 12 6.4 14.2 L10.2 12 Z' },
    { d: 'M10.4 8 L13.6 8 L17 20.6 L7 20.6 Z' },
    { d: 'M10.6 9 L7.6 13 M13.4 9 L17 6', w: 1.1 },
  ],
  spider: [
    { d: circle(12, 14.6, 4) },
    { d: circle(12, 8.8, 2.5) },
    { d: SPIDER_LEGS, w: 1.3 },
    { d: mirror(SPIDER_LEGS), w: 1.3 },
  ],
  gnoll: [
    { d: 'M9 7 C9 4 12 3 14 4 L18.6 6 L18.2 7.6 L14 8.6 C12 9.6 9.5 9.2 9 7 Z' },
    { d: 'M10 4.6 L9 1.4 L12 3.6 Z' },
    { d: 'M9.2 6 L7 8 L9.4 10 Z' },
    { d: 'M8 9.6 L13 9.6 L14 16 L7 16 Z' },
    { d: 'M8.5 16 L7.5 21.6 M12.5 16 L13.5 21.6', w: 2 },
    { d: 'M12.6 11 L16.2 12.2', w: 1.6 },
    { d: 'M16.6 21.6 L16.6 4.4', w: 1.2 },
    { d: 'M15.4 5 L16.6 1.8 L17.8 5 Z' },
  ],
  troll: [
    { d: 'M6 6.4 C9 3 15 4 16 8 L17 15 L13 16 L9 16 L6 14 Z' },
    { d: 'M15 6 C17 5 20 6 20 8.6 L22.2 9.6 L20 10.6 C18.6 11.6 16 11 15 9.6 Z' },
    { d: 'M8 8 L4 15 L3.6 20.4 M15.6 10 L18 16 L19.6 21', w: 2.2 },
    { d: 'M9.6 16 L9 21.6 M13.6 16 L14 21.6', w: 2.6 },
  ],
  eel: [
    { d: 'M2 18.6 C6 10 10 22 14 14 C17 8 19 9 20.6 7.4', w: 3 },
    { d: 'M19.2 5.6 C22 5 23.6 6.6 22.6 8.6 L20 9.2 Z' },
    { d: 'M7.6 14.6 L6.6 12 L9.2 13.4 Z M13.4 12.6 L13.8 9.8 L15.4 11.6 Z' },
  ],
  crab: [
    { d: 'M5 13 C5 9.8 19 9.8 19 13 C19 16.2 5 16.2 5 13 Z' },
    { d: 'M6 11 L4.4 7.4 M18 11 L19.6 7.4', w: 1.6 },
    { d: CRAB_CLAW },
    { d: mirror(CRAB_CLAW) },
    { d: 'M6.6 15 L3.4 18 M8.6 15.6 L6.6 19.6 M17.4 15 L20.6 18 M15.4 15.6 L17.4 19.6', w: 1.2 },
    { d: 'M10.6 10.6 L10 8.4 M13.4 10.6 L14 8.4', w: 1 },
    { d: circle(10, 8, 1) },
    { d: circle(14, 8, 1) },
  ],
  cloud: [
    { d: circle(7, 13, 4) },
    { d: circle(12, 10, 5) },
    { d: circle(17, 12.6, 4) },
    { d: circle(12, 15, 4.4) },
    { d: 'M3.6 19.4 L10 19.4 M13 21 L20.4 21', w: 1.3 },
  ],
  owlbear: [
    { d: ellipse(11, 14.2, 6, 6.4) },
    { d: circle(12, 6, 3.6) + circle(10.8, 5.8, 0.9) + circle(13.3, 5.8, 0.9), even: true },
    { d: 'M9 3.8 L8 0.8 L10.8 2.8 Z M15 3.8 L16 0.8 L13.2 2.8 Z' },
    { d: 'M15.2 6 L18 7.2 L15.2 8.2 Z' },
    { d: 'M6 11 L3 16 M16 11 L19 15.6', w: 2.4 },
    { d: 'M8.6 19.6 L8 22.6 M13.4 19.6 L14 22.6', w: 2.6 },
  ],
  slug: [
    { d: 'M2 19.4 C2 16 6 15 10 15 C14 15 16 13 18 12 C20.6 11 22 13 21.6 16 C21 19 19 19.6 17 19.6 Z' },
    { d: 'M19 12 L19.6 8 M21 12.6 L22.6 9', w: 1 },
    { d: circle(19.6, 7.8, 0.9) },
    { d: circle(22.6, 8.8, 0.9) },
    { d: 'M2 21 L10 21', w: 0.8 },
  ],
  worm: [
    { d: 'M3.6 21 C3.6 13 8 10 12 10 C16 10 17 7 17.4 5', w: 5 },
    { d: circle(17.6, 3.8, 3.2) + circle(17.6, 3.8, 1.6), even: true },
    { d: 'M1 22.4 L8 22.4', w: 1.4 },
  ],
  dwarf: [
    { d: 'M8 6.4 C8 2.6 14 2.6 14 6.4 Z' },
    { d: circle(11, 7.2, 2.5) },
    { d: 'M8 7.6 C7.6 13 10 15 11 15.6 C12 15 14.4 13 14 7.6 Z' },
    { d: 'M6.4 10.6 L15.6 10.6 L16 17.6 L6 17.6 Z' },
    { d: 'M8.6 17.6 L8.6 21.6 M13.4 17.6 L13.4 21.6', w: 2.4 },
    { d: 'M18.2 21 L18.2 7.4', w: 1.4 },
    { d: 'M15.6 4.4 L20.8 4.4 L20.8 8.2 L15.6 8.2 Z' },
  ],
  ogre: [
    { d: ellipse(11, 14, 7, 6) },
    { d: circle(11, 5.6, 3) },
    { d: 'M8 19 L7.5 22.6 M14 19 L14.5 22.6', w: 3 },
    { d: 'M15 11 L17 12.2 M5 11 L3.6 16', w: 2.4 },
    { d: 'M16.4 12.4 L20 3.6', w: 3 },
    { d: circle(20.4, 3.2, 2.5) },
  ],
  mimic: [
    { d: 'M3 13 L5 11 L7 13 L9 11 L11 13 L13 11 L15 13 L17 11 L19 13 L21 11 L21 21 L3 21 Z' + circle(12, 16.4, 1.2), even: true },
    { d: 'M3 10 L4.6 3.4 L21 5.6 L21 9 L19 7.6 L17 9.6 L15 7.6 L13 9.6 L11 7.6 L9 9.6 L7 7.6 L5 9.6 Z' },
  ],
  piercer: [
    { d: 'M4 3 L20 3', w: 2.2 },
    { d: 'M7 3.4 L17 3.4 L15.2 9 L14 13.4 L12.6 21.4 L11.4 21.4 L10 13.4 L8.8 9 Z' + circle(12, 8, 1.3), even: true },
  ],
  lampEater: [
    { d: 'M3 20.4 C2 12 5 5 11 4 C17 3.4 21 7 21 12 L16 11 L18 14 L21 14.6 C21 18 19 20.4 17 20.4 Z' + circle(14, 7.6, 1.1), even: true },
    { d: 'M17.4 11.6 L17.4 9.6 M19.2 12 L19.4 10.2 M18.4 14.2 L18.6 16', w: 0.9 },
  ],
  lurker: [
    { d: 'M2 12 C5 7 9 9 12 8 C15 9 19 7 22 12 C19 14 17 13.6 16 15 L12 13.6 L8 15 C7 13.6 5 14 2 12 Z' },
    { d: 'M6 13.8 L6 16.6 M9 14.6 L9 17.2 M12 14 L12 17.6 M15 14.6 L15 17.2 M18 13.8 L18 16.6', w: 1 },
  ],
  xorn: [
    { d: 'M6 21 L5 10 C5 6 19 6 19 10 L18 21 Z' + circle(12, 9.4, 1.6) + circle(8.6, 12.4, 0.9) + circle(15.4, 12.4, 0.9), even: true },
    { d: 'M5.4 12 L2 9.4 L1.6 6 M18.6 12 L22 9.4 L22.4 6', w: 1.6 },
    { d: 'M7.6 21 L7 23 M12 21 L12 23 M16.4 21 L17 23', w: 1.6 },
  ],
  giant: [
    { d: ellipse(11.6, 3.4, 5.4, 3) },
    { d: circle(11.6, 9.4, 2.4) },
    { d: 'M7.4 12 L15.6 12 L16 18 L7 18 Z' },
    { d: 'M8 12.6 L6 6 M15.2 12.6 L17.2 6', w: 2.2 },
    { d: 'M9 18 L8.5 22.6 M14 18 L14.5 22.6', w: 2.6 },
  ],
  golem: [
    { d: 'M9 3 L15 3 L15 8.2 L9 8.2 Z M10 5 L11.4 5 L11.4 6 L10 6 Z M12.6 5 L14 5 L14 6 L12.6 6 Z', even: true },
    { d: 'M6 9 L18 9 L17 16 L7 16 Z' },
    { d: 'M3 9.6 L5.4 9.6 L5.4 17 L3 17 Z M18.6 9.6 L21 9.6 L21 17 L18.6 17 Z' },
    { d: 'M8 16.6 L11 16.6 L11 22 L8 22 Z M13 16.6 L16 16.6 L16 22 L13 22 Z' },
  ],
  ettin: [
    { d: circle(8.4, 5, 2.4) },
    { d: circle(14.6, 5, 2.4) },
    { d: 'M5.4 8 L17.6 8 L16.6 16 L6.4 16 Z' },
    { d: 'M8.4 16 L8 22 M14 16 L14.4 22', w: 2.6 },
    { d: 'M6 9 L3 15 M17 9 L20 14', w: 2.2 },
    { d: 'M19.2 15 L21.6 6.4', w: 2.6 },
    { d: circle(21.8, 5.6, 1.9) },
  ],
  dragon: [
    { d: 'M6 15 C6 12 9 11 12 11.5 C14 12 15 11 16 9 L17 6 C17.5 4.5 19.5 4 21 5 L23 6 L21 7 C20 7.5 19 8 18.5 10 L17.5 13 C17 16 15 17 12 17 C9 17 6.5 17 6 15 Z' },
    { d: 'M10 12 L7 3 L10.4 5 L12.6 2.4 L13 6 L15.6 5 L13.6 12 Z' },
    { d: 'M9 16.6 L8.4 20.6 M14 16.6 L14.6 20.6', w: 1.8 },
    { d: 'M6.6 15.6 C3 16 2 13 3.6 11 C4.6 9.6 3 8 1.4 8.6', w: 1.6 },
    { d: 'M19 4.6 L18 2', w: 1 },
  ],
  jabberwock: [
    { d: ellipse(11, 14, 4, 5) },
    { d: 'M13 11 C15 7 15 5 17 3.6', w: 2.2 },
    { d: 'M16 2.6 C18 1.6 21 2 22.6 3.6 L19.6 5 C18 5.6 16.6 5 16 3.6 Z' },
    { d: 'M21 4 C22 6 22 8 21 9 M19.6 5 C19.6 7 19 8.6 18 9.4 M17 2.6 C16 0.6 14.4 0.6 14 1.6', w: 0.8 },
    { d: 'M9.6 11 L3 4 L4.6 8 L2 9 L4.6 11 L2.6 13 L9 14 Z' },
    { d: 'M9.6 18.6 L8.6 22.6 M12.4 18.6 L13.4 22.6', w: 2 },
    { d: 'M8 17 C4 19 3 21 1.4 21', w: 1.4 },
    { d: 'M14 13 L17 14.6', w: 1.4 },
  ],
  minotaur: [
    { d: 'M9 6 C9 3.6 13 3.6 13 6 L13.6 8.6 L11 10 L8.4 8.6 Z' },
    { d: 'M9.6 4.6 C7 4.6 5.6 3 5.6 1 M12.4 4.6 C15 4.6 16.4 3 16.4 1', w: 1.6 },
    { d: 'M6 10 L16 10 L15 16.6 L7 16.6 Z' },
    { d: 'M8.6 16.6 L8 22 M13.4 16.6 L14 22', w: 2.4 },
    { d: 'M6.6 10.6 L4 16 M15.4 10.6 L18 13', w: 2.2 },
    { d: 'M19.4 21.4 L19.4 4.6', w: 1.3 },
    { d: 'M19.4 5.6 C22.8 4.6 23.8 9 22.8 11 L19.4 10 Z' },
  ],
  wumpus: [
    { d: shaggy(12, 11.6, 8.4, 16, 1.6) + circle(9.4, 9.4, 1.1) + circle(14.6, 9.4, 1.1) + 'M8.6 13.4 L15.4 13.4 L12 15.6 Z', even: true },
    { d: 'M6 18.6 L4 22.4 L9.4 22.4 Z M18 18.6 L20 22.4 L14.6 22.4 Z' },
  ],
  collector: [
    { d: 'M7.6 21.4 L9 11 C9 6 10.6 3 12.6 1.6 C14.6 3 16.2 6 16.2 11 L17.6 21.4 Z' + ellipse(13.4, 8.2, 1.4, 2), even: true },
    { d: circle(5.6, 10, 3.4) },
    { d: 'M5.6 6.6 L6.6 5 L4.6 5 Z' },
    { d: 'M7.6 8 L10.4 10.6', w: 1.2 },
  ],
};

const MONSTER_FIGURES = tiles.figures as Readonly<Record<string, string>>;

/** The figure a monster, or the prospector, is drawn with in the classic view. */
export function figureOf(kind: string): readonly Part[] {
  return FIGURES[kind === 'prospector' ? 'prospector' : (MONSTER_FIGURES[kind] ?? '')] ?? FIGURES.prospector!;
}

/** The figure's name for a monster, or undefined if it has none. */
export function figureName(kind: string): string | undefined {
  return kind === 'prospector' ? 'prospector' : MONSTER_FIGURES[kind];
}
