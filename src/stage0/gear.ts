/**
 * Pictures for every weapon, piece of ammunition, armour and shield, so each
 * can be told apart at a glance in the bag and on the map. Each is drawn on
 * a 24 by 24 grid from a few parts: a part with a width is a line of that
 * width, and one without is filled. The bag draws them as SVG and the map
 * draws the same parts on its canvas, so the two always match.
 */

export interface Part {
  /** An SVG path on the 24 by 24 grid. */
  readonly d: string;
  /** Drawn as a line this wide; filled if absent. */
  readonly w?: number;
  /** Filled with holes where its shapes overlap, such as an eye in a head. */
  readonly even?: boolean;
}

/** A circle as a path on the grid. */
export const circle = (cx: number, cy: number, r: number): string => `M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`;

/** The parts of each picture, by "kind:type", such as "weapon:dagger". */
export const GEAR: Readonly<Record<string, readonly Part[]>> = {
  // Blades: longer and broader as they grow, each with a guard and grip.
  'weapon:dagger': [{ d: 'M16 6 L10 12', w: 2.6 }, { d: 'M8 10 L12 14', w: 2 }, { d: 'M9.5 12.5 L6.5 15.5', w: 2.2 }],
  'weapon:shortSword': [{ d: 'M19 4 L10 13', w: 2.8 }, { d: 'M7.5 10.5 L12.5 15.5', w: 2 }, { d: 'M9.5 13.5 L5.5 17.5', w: 2.2 }],
  'weapon:broadsword': [{ d: 'M20 3 L10 13', w: 4.2 }, { d: 'M6.5 10 L13 16.5', w: 2.2 }, { d: 'M9.5 13.5 L5 18', w: 2.2 }, { d: circle(4.3, 18.7, 1.4) }],
  'weapon:twoHandedSword': [{ d: 'M21.5 2.5 L9 15', w: 3.4 }, { d: 'M5 11 L13 19', w: 2.2 }, { d: 'M9 15 L3 21', w: 2.4 }],
  // Axes: a single bit, or two.
  'weapon:axe': [{ d: 'M5 20 L15 8', w: 2.2 }, { d: 'M12 5 C16 2 21 5 20 11 L15.5 8.5 Z' }],
  'weapon:battleAxe': [{ d: 'M4 21 L17 6', w: 2.2 }, { d: 'M13 4 C16 1 21 3 21 8 L16.5 7 Z' }, { d: 'M18 7.5 C21.5 9 21.5 13.5 18 15 L16.5 9.5 Z' }],
  'weapon:pick': [{ d: 'M6 21 L15 9', w: 2.2 }, { d: 'M6 7 Q13 2 21 9', w: 2.6 }],
  // Crushing weapons: a ball and a block.
  'weapon:mace': [{ d: 'M5 21 L13 12', w: 2.4 }, { d: circle(15.5, 8.5, 4.2) }, { d: 'M15.5 2.5 L15.5 4.5 M21.5 8.5 L19.5 8.5 M19.8 4.2 L18.5 5.5', w: 1.6 }],
  'weapon:warHammer': [{ d: 'M5 21 L14 11', w: 2.4 }, { d: 'M10.5 5.5 L16.5 11.5 L20.5 7.5 L14.5 1.5 Z' }],
  // Long weapons: a spear with its point, a staff with its ends.
  'weapon:spear': [{ d: 'M3 21 L16.5 7.5', w: 2 }, { d: 'M14 5 L21.5 2.5 L19 10 Z' }],
  'weapon:staff': [{ d: 'M5 19 L19 5', w: 2.6 }, { d: circle(19.5, 4.5, 2.2) }, { d: circle(4.5, 19.5, 1.8) }],
  // Launchers and what they fire.
  'weapon:sling': [{ d: 'M5 3 Q8 12 12 17 M19 3 Q16 12 12 17', w: 1.5 }, { d: 'M8.5 17 Q12 22 15.5 17 Q12 15 8.5 17 Z' }],
  'weapon:bow': [{ d: 'M7 3 Q23 12 7 21', w: 2.4 }, { d: 'M7 3 L7 21', w: 1 }],
  'ammo:arrow': [{ d: 'M4 20 L18 6', w: 1.8 }, { d: 'M20.5 3.5 L14 5.5 L18.5 10 Z' }, { d: 'M4 20 L4 16 M4 20 L8 20 M6 18 L6 14.5 M6 18 L9.5 18', w: 1.4 }],
  'ammo:shot': [{ d: circle(8, 9, 3) }, { d: circle(16, 9, 3) }, { d: circle(12, 16, 3) }],
  // Armour: an outline vest, a tunic, then plate with pauldrons.
  'armour:light': [{ d: 'M7 4 L10 5 Q12 7 14 5 L17 4 L21 8 L18 11 L18 20 L6 20 L6 11 L3 8 Z', w: 2 }],
  'armour:medium': [{ d: 'M7 4 L10 5 Q12 7 14 5 L17 4 L21 8 L18 11 L18 20 L6 20 L6 11 L3 8 Z' }],
  'armour:heavy': [{ d: 'M6.5 6 L17.5 6 L18 18 Q12 22 6 18 Z' }, { d: 'M2 9 Q2 4.5 7.5 4.5 L7 9 Z M22 9 Q22 4.5 16.5 4.5 L17 9 Z' }],
  // Shields: a round buckler, a heater, a tall tower.
  'shield:light': [{ d: circle(12, 12, 7.5), w: 2.4 }, { d: circle(12, 12, 2.4) }],
  'shield:medium': [{ d: 'M5 5 L19 5 L18 13 Q16 18 12 21 Q8 18 6 13 Z' }],
  'shield:heavy': [{ d: 'M6 5 Q12 1 18 5 L18 21 L6 21 Z' }],
};

/** The picture's name for an item, such as "weapon:dagger", or undefined if it has none of its own. */
export function gearName(kind: string, type: string): string | undefined {
  const name = `${kind}:${type}`;
  return GEAR[name] ? name : undefined;
}

/** A picture as SVG markup inside the 24 by 24 icon box. */
export function gearSvg(parts: readonly Part[]): string {
  return parts
    .map((p) =>
      p.w === undefined
        ? `<path d="${p.d}"${p.even ? ' fill-rule="evenodd"' : ''}/>`
        : `<path d="${p.d}" fill="none" stroke="currentColor" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
}
