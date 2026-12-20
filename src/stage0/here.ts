import type { Action } from '../rules/game/action';
import type { Game } from '../rules/game/game';
import { DIRECTIONS, STEP, add, key } from '../rules/grid';

/**
 * What the middle pad key does on the square the prospector stands on.
 * What is underfoot comes first: things to pick up, then stairs. Then an
 * unread obelisk next to them that they have seen. Otherwise a search.
 */
export interface Here {
  readonly kind: 'pickUp' | 'descend' | 'climb' | 'readObelisk' | 'search';
  /** The icon the middle key shows. */
  readonly icon: string;
  /** What the key says it does, for screen readers and the tooltip. */
  readonly label: string;
}

export function hereAction(game: Game): Here {
  const level = game.level;
  const pos = game.prospector.pos;
  if (level.itemsAt(pos).length > 0) return { kind: 'pickUp', icon: 'pickUp', label: 'Pick up' };
  const square = level.square(pos);
  if (square === 'stairsDown') return { kind: 'descend', icon: 'stairsDown', label: 'Go down the stairs' };
  // The stairs up from level 1 are sealed, so there the key searches.
  if (square === 'stairsUp' && game.depth > 1) return { kind: 'climb', icon: 'stairsUp', label: 'Go up the stairs' };
  // The same obelisk the rules would read: the first one next to the prospector.
  for (const d of DIRECTIONS) {
    const at = add(pos, STEP[d]);
    if (level.square(at) !== 'obelisk') continue;
    if (level.seen.has(key(at)) && level.obelisks.get(key(at))?.read === false) return { kind: 'readObelisk', icon: 'obelisk', label: 'Read the obelisk' };
    break;
  }
  return { kind: 'search', icon: 'wait', label: 'Search' };
}

/** The action for a middle key press, except pick up, which may need a choice. */
export function hereStep(here: Here): Action | null {
  switch (here.kind) {
    case 'descend':
      return { kind: 'descend' };
    case 'climb':
      return { kind: 'climb' };
    case 'readObelisk':
      return { kind: 'readObelisk' };
    case 'search':
      return { kind: 'wait' };
    case 'pickUp':
      return null;
  }
}
