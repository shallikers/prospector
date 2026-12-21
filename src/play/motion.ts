import type { GameEvent, Who } from '../rules/game/events';
import type { Game } from '../rules/game/game';
import { type Point, stepsBetween } from '../rules/grid';
import type { before } from './feedback';

/**
 * How creatures move on the map in one turn: the squares each one slid
 * through, step by step, and who vanished in one place and appeared in
 * another, as by teleport. The screen plays them as slides and fades.
 * This holds no DOM, so it is tested like the rules.
 */
export interface Motion {
  /** Each creature's way through the turn, from where it stood to where it stands, one square at a time. */
  readonly ways: ReadonlyMap<Who, readonly Point[]>;
  /** Creatures that vanished and appeared elsewhere: fade out, then fade in. */
  readonly fades: ReadonlyMap<Who, { readonly from: Point; readonly to: Point }>;
  /** Creatures sliding out of sight: they fade as they go. */
  readonly leaving: ReadonlySet<Who>;
  /** The prospector jumped, so the view moves at once rather than gliding. */
  readonly viewJumps: boolean;
}

export const NO_MOTION: Motion = { ways: new Map(), fades: new Map(), leaving: new Set(), viewJumps: false };

/** The motion for one turn's events. Only creatures in sight before the turn slide; one that steps into view simply appears. */
export function motionFor(game: Game, events: readonly GameEvent[], was: ReturnType<typeof before>): Motion {
  // A change of level redraws everything: nothing slides.
  if (game.depth !== was.depth || events.some((e) => e.kind === 'changedLevel')) return NO_MOTION;
  const ways = new Map<Who, Point[]>();
  const fades = new Map<Who, { from: Point; to: Point }>();
  const at = new Map<Who, Point>();
  const where = (who: Who): Point | undefined => at.get(who) ?? was.creatures.get(who)?.at;
  const step = (who: Who, to: Point): void => {
    const from = where(who);
    if (!from) return;
    at.set(who, { ...to });
    if (fades.has(who)) return;
    // Anything longer than a step or two is a jump, not a slide.
    if (stepsBetween(from, to) > 2) {
      ways.delete(who);
      return;
    }
    const way = ways.get(who) ?? [{ ...from }];
    way.push({ ...to });
    ways.set(who, way);
  };
  for (const e of events) {
    if (e.kind === 'moved') step(e.who, e.to);
    else if (e.kind === 'knockedBack') step(e.who, e.to);
    else if (e.kind === 'teleported') {
      const from = where(e.who);
      if (from) fades.set(e.who, { from: { ...from }, to: { ...e.to } });
      ways.delete(e.who);
      at.set(e.who, { ...e.to });
    }
  }
  const leaving = new Set<Who>();
  for (const who of [...ways.keys(), ...fades.keys()]) {
    if (who === 'prospector') continue;
    const seen = was.creatures.get(who);
    const m = game.level.monsters.find((x) => x.id === who);
    const visibleNow = m !== undefined && m.alive && game.sees(m);
    // A monster not in sight before the turn just appears where it now stands.
    if (!seen?.inSight) {
      ways.delete(who);
      fades.delete(who);
    } else if (!visibleNow) leaving.add(who);
  }
  return { ways, fades, leaving, viewJumps: fades.has('prospector') };
}

/** Where a slide along a way stands, part of the way through, from 0 to 1. */
export function along(way: readonly Point[], part: number): Point {
  if (way.length === 1 || part <= 0) return way[0]!;
  if (part >= 1) return way[way.length - 1]!;
  const legs = way.length - 1;
  const leg = Math.min(legs - 1, Math.floor(part * legs));
  const t = part * legs - leg;
  const a = way[leg]!;
  const b = way[leg + 1]!;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
