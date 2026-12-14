import { SeededRandom } from '../core/random';
import {
  DIRECTIONS,
  STEP,
  add,
  directionTo,
  isDiagonal,
  samePoint,
  stepsBetween,
  type Direction,
  type Point,
} from './grid';
import type { ActorId, BlockedBy, LabEvent } from './events';
import { findPath } from './pathfinding';
import { Sight } from './sight';
import { TileMap, isWalkable, type Area } from './tileMap';

/** A kind of creature, as the data file defines it. */
export interface CreatureKind {
  readonly name: string;
  /** The classic letter, such as "r" for a rat. */
  readonly letter: string;
  /** The chance each turn of staying put. */
  readonly idleChance: number;
  /** How far, in squares, it strays from where it started. */
  readonly wanderRadius: number;
}

export interface ItemKind {
  readonly name: string;
}

/** The look lab's level, as the data file defines it. */
export interface LabLevel {
  readonly map: readonly string[];
  readonly start: Point;
  readonly monsters: readonly { readonly kind: string; readonly x: number; readonly y: number }[];
  readonly items: readonly { readonly kind: string; readonly x: number; readonly y: number }[];
}

export interface Monster {
  readonly id: ActorId;
  readonly kind: string;
  readonly home: Point;
  position: Point;
}

export interface Item {
  readonly id: number;
  readonly kind: string;
  readonly position: Point;
}

/** What the prospector asks to do in a turn. */
export type Command = { readonly kind: 'step'; readonly direction: Direction } | { readonly kind: 'wait' };

/**
 * The look lab's world: one hand-made level, the prospector, a few monsters
 * and some items. It runs the turn loop and reports what happened as events.
 *
 * Combat, generation and working items are out of scope for the look lab.
 * Walking into a monster lunges at it, and nothing more. Monsters only idle
 * or wander. This is plain TypeScript with no drawing in it.
 */
export class LabWorld {
  readonly map: TileMap;
  readonly sight: Sight;
  readonly monsters: Monster[];
  readonly items: readonly Item[];
  readonly #creatures: Readonly<Record<string, CreatureKind>>;
  readonly #random: SeededRandom;
  #prospector: Point;
  #lanternRadius: number;
  #area: Area;
  readonly #spotted = new Set<ActorId>();

  constructor(level: LabLevel, creatures: Readonly<Record<string, CreatureKind>>, seed: number, lanternRadius: number) {
    this.map = TileMap.parse(level.map);
    this.sight = new Sight(this.map);
    this.#creatures = creatures;
    this.#random = new SeededRandom(seed);
    this.#prospector = { ...level.start };
    this.#lanternRadius = lanternRadius;
    this.monsters = level.monsters.map((monster, i) => {
      if (!creatures[monster.kind]) throw new Error(`The level names an unknown creature: ${monster.kind}`);
      return { id: `monster-${i}`, kind: monster.kind, home: { x: monster.x, y: monster.y }, position: { x: monster.x, y: monster.y } };
    });
    this.items = level.items.map((item, i) => ({ id: i, kind: item.kind, position: { x: item.x, y: item.y } }));
    this.#area = this.map.at(this.#prospector).area;
    this.sight.update(this.#prospector, this.#lanternRadius);
    for (const monster of this.monsters) if (this.sight.canSee(monster.position)) this.#spotted.add(monster.id);
  }

  get prospector(): Point {
    return this.#prospector;
  }

  creature(kind: string): CreatureKind {
    const creature = this.#creatures[kind];
    if (!creature) throw new Error(`Unknown creature: ${kind}`);
    return creature;
  }

  monsterAt(point: Point): Monster | undefined {
    return this.monsters.find((monster) => samePoint(monster.position, point));
  }

  itemsAt(point: Point): Item[] {
    return this.items.filter((item) => samePoint(item.position, point));
  }

  /** Change how far the lantern reaches. Sight is worked out again at once. */
  setLanternRadius(radius: number): LabEvent[] {
    this.#lanternRadius = radius;
    this.sight.update(this.#prospector, radius);
    return [{ kind: 'sightChanged' }, ...this.#spot()];
  }

  /** Carry out the prospector's command. If it takes a turn, the monsters act too. */
  act(command: Command): LabEvent[] {
    const events: LabEvent[] = [];
    let tookTurn: boolean;
    if (command.kind === 'wait') {
      events.push({ kind: 'waited' });
      tookTurn = true;
    } else {
      tookTurn = this.#prospectorStep(command.direction, events);
    }
    if (!tookTurn) return events;
    this.#monstersAct(events);
    this.sight.update(this.#prospector, this.#lanternRadius);
    events.push({ kind: 'sightChanged' }, ...this.#spot());
    return events;
  }

  /**
   * The walk to a square the player clicked, over squares the prospector
   * knows, or null if there is no known way. A monster in the way is walked
   * round, unless it is the target.
   */
  pathTo(goal: Point): Point[] | null {
    if (!this.sight.knows(goal)) return null;
    return findPath(this.#prospector, goal, (from, to) => {
      if (!this.sight.knows(to)) return false;
      if (this.#refusal(from, to) !== null) return false;
      return samePoint(to, goal) || !this.#seenMonsterAt(to);
    });
  }

  /** The squares the prospector could step to, or strike at, this turn. */
  reach(): Point[] {
    return DIRECTIONS.map((direction) => add(this.#prospector, STEP[direction])).filter(
      (to) => this.#seenMonsterAt(to) !== undefined || this.#refusal(this.#prospector, to) === null,
    );
  }

  /** A monster the prospector can see on a square. Unseen monsters must not show through the highlights. */
  #seenMonsterAt(point: Point): Monster | undefined {
    return this.sight.canSee(point) ? this.monsterAt(point) : undefined;
  }

  /** Why a step from one square to its neighbour is refused, or null if it is allowed. */
  #refusal(from: Point, to: Point): BlockedBy | null {
    const kind = this.map.at(to).kind;
    if (kind === 'chasm') return 'chasm';
    if (kind === 'well') return 'well';
    if (!isWalkable(kind)) return 'wall';
    // As in Hack, nobody moves diagonally into or out of a doorway.
    const diagonal = isDiagonal({ x: to.x - from.x, y: to.y - from.y });
    if (diagonal && (this.map.at(from).kind === 'door' || kind === 'door')) return 'doorway';
    return null;
  }

  #prospectorStep(direction: Direction, events: LabEvent[]): boolean {
    const to = add(this.#prospector, STEP[direction]);
    const monster = this.monsterAt(to);
    if (monster) {
      events.push({ kind: 'bumped', actor: 'prospector', target: monster.id, direction });
      return true;
    }
    const refusal = this.#refusal(this.#prospector, to);
    if (refusal) {
      events.push({ kind: 'blocked', by: refusal, at: to });
      return false;
    }
    const from = this.#prospector;
    this.#prospector = to;
    events.push({ kind: 'moved', actor: 'prospector', from, to, direction });
    const area = this.map.at(to).area;
    // A doorway belongs to its room, so passing through one says nothing new until the next square.
    if (area !== this.#area && this.map.at(to).kind !== 'door') {
      this.#area = area;
      events.push({ kind: 'enteredArea', area });
    }
    for (const item of this.itemsAt(to)) events.push({ kind: 'itemUnderfoot', item: item.id });
    return true;
  }

  /** Each monster idles, or wanders one step, staying near its home. */
  #monstersAct(events: LabEvent[]): void {
    for (const monster of this.monsters) {
      const creature = this.creature(monster.kind);
      if (this.#random.next() < creature.idleChance) continue;
      const choices = DIRECTIONS.filter((direction) => {
        const to = add(monster.position, STEP[direction]);
        return (
          this.#refusal(monster.position, to) === null &&
          this.map.at(to).kind !== 'door' &&
          stepsBetween(to, monster.home) <= creature.wanderRadius &&
          !samePoint(to, this.#prospector) &&
          !this.monsterAt(to)
        );
      });
      if (choices.length === 0) continue;
      const direction = choices[this.#random.int(0, choices.length - 1)];
      if (!direction) continue;
      const from = monster.position;
      monster.position = add(from, STEP[direction]);
      events.push({ kind: 'moved', actor: monster.id, from, to: monster.position, direction });
    }
  }

  /** Report each monster seen for the first time. */
  #spot(): LabEvent[] {
    const events: LabEvent[] = [];
    for (const monster of this.monsters) {
      if (this.#spotted.has(monster.id) || !this.sight.canSee(monster.position)) continue;
      this.#spotted.add(monster.id);
      events.push({ kind: 'spotted', monster: monster.id });
    }
    return events;
  }
}

/** The direction of one step along a path, from where the prospector stands. */
export function nextStep(from: Point, path: readonly Point[]): Direction | null {
  const next = path[0];
  return next ? directionTo(from, next) : null;
}
