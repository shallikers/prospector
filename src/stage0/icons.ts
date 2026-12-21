import { figureOf } from './figures';
import { GEAR, gearName, gearSvg } from './gear';

/**
 * Small flat icons for the console keys and the bag, as SVG drawn on a
 * 24 by 24 grid. Colours come from CSS, through currentColor, unless an
 * icon is given its own.
 */

const PATHS: Readonly<Record<string, string>> = {
  potion: '<rect x="10" y="3" width="4" height="5" rx="1"/><rect x="6" y="8" width="12" height="13" rx="4"/>',
  scroll: '<rect x="4" y="6" width="16" height="12" rx="2"/><rect x="7" y="10" width="10" height="1.6" fill="#150a28"/><rect x="7" y="13.4" width="7" height="1.6" fill="#150a28"/>',
  wand: '<path d="M5 20 L18 7" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="19" cy="5" r="2.4"/>',
  throw: '<ellipse cx="12" cy="14" rx="8" ry="5.5"/>',
  fire: '<path d="M6 4 Q18 12 6 20" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 12 H20 M16 9 L20 12 L16 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  weapon: '<path d="M19 4 L9 14" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M6 13 L11 18 M5 19 L8 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  armour: '<path d="M7 4 L10 5 Q12 7 14 5 L17 4 L21 8 L18 11 L18 20 L6 20 L6 11 L3 8 Z"/>',
  shield: '<path d="M5 5 L19 5 L18 13 Q16 18 12 21 Q8 18 6 13 Z"/>',
  ring: '<circle cx="12" cy="13" r="6.5" fill="none" stroke="currentColor" stroke-width="3"/><path d="M10 4 L14 4 L12 7 Z"/>',
  bag: '<path d="M8 8 Q8 3 12 3 Q16 3 16 8" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="8" width="16" height="13" rx="3"/>',
  look: '<path d="M2 12 Q12 3 22 12 Q12 21 2 12 Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.5"/>',
  wait: '<path d="M6 3 H18 L12 12 L18 21 H6 L12 12 Z"/>',
  rest: '<path d="M15 3 A9 9 0 1 0 21 15 A7 7 0 1 1 15 3 Z"/>',
  menu: '<rect x="4" y="5" width="16" height="2.6" rx="1"/><rect x="4" y="10.7" width="16" height="2.6" rx="1"/><rect x="4" y="16.4" width="16" height="2.6" rx="1"/>',
  gem: '<path d="M12 3 L20 10 L12 21 L4 10 Z"/>',
  stone: '<ellipse cx="12" cy="13" rx="7" ry="5"/>',
  amulet: '<path d="M6 4 Q12 14 18 4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="15" r="4.5"/>',
  arrow: '<path d="M12 4 L19 12 H15 V20 H9 V12 H5 Z"/>',
  pickUp: '<path d="M12 3 V12 M8 8.5 L12 3 L16 8.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 14 H20 L18 21 H6 Z"/>',
  stairsDown: '<path d="M3 5 H8 V10 H13 V15 H18 V20 H21 V22 H3 Z"/><path d="M15 3 L20 8 M20 4 V8 H16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  stairsUp: '<path d="M3 20 H8 V15 H13 V10 H18 V5 H21 V22 H3 Z"/><path d="M4 9 L9 4 M5 4 H9 V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  aimDown: '<path d="M12 19 L19 11 H15 V3 H9 V11 H5 Z"/><rect x="3" y="20.5" width="18" height="2" rx="0.6"/>',
  cancel: '<path d="M6 6 L18 18 M18 6 L6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
  obelisk: '<rect x="7.55" y="2" width="8.9" height="20" rx="0.4"/>',
};

/** An icon as SVG markup. Names such as "weapon:dagger" are the pictures of each weapon, armour and shield. */
export function icon(name: string, colour?: string): string {
  const gear = GEAR[name];
  const body = gear ? gearSvg(gear) : (PATHS[name] ?? PATHS.stone!);
  const style = colour ? ` style="color:${colour}"` : '';
  return `<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"${style}>${body}</svg>`;
}

/** The icon for an item: its own picture if it is a weapon, armour, shield or ammunition, or else its kind's. */
export function itemIcon(kind: string, type?: string): string {
  const own = type === undefined ? undefined : gearName(kind, type);
  if (own) return own;
  switch (kind) {
    case 'potion':
    case 'scroll':
    case 'wand':
    case 'ring':
    case 'armour':
    case 'shield':
    case 'gem':
    case 'amulet':
      return kind;
    case 'glass':
      return 'gem';
    case 'weapon':
      return 'weapon';
    case 'ammo':
      return 'fire';
    default:
      return 'stone';
  }
}

/** A creature's picture, as on the classic map, in the colour of the text around it. */
export function figureIcon(kind: string): string {
  return `<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${gearSvg(figureOf(kind))}</svg>`;
}
