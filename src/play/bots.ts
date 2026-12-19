import { SeededRandom } from '../core/random';
import { shownHealth } from '../rules/game/creature';
import type { GameEvent } from '../rules/game/events';
import type { Game } from '../rules/game/game';
import { DIRECTIONS, type Direction, STEP, add, directionTo, key, type Point, stepsBetween } from '../rules/grid';
import { slotLetter } from '../rules/game/prospector';
import { PlaySession, type RunLog } from './session';

/**
 * Bots that play through the text commands, for balancing. A bot sees only
 * what a player sees: the squares the prospector has seen, and the monsters
 * and items in sight. It sends the same commands a player types, so it
 * cannot do anything a player cannot.
 *
 * The cautious bot explores each level fully and rests when hurt. The diver
 * heads for the stairs down as soon as it knows where they are.
 */

export type BotStyle = 'cautious' | 'diver';

interface Settings {
  /** Explore the whole level before going down. */
  readonly explore: boolean;
  /** Rest when health falls below this share of the most. */
  readonly restBelow: number;
  /** Drink an unknown potion in a fight when health falls below this share. */
  readonly gambleBelow: number;
  /** Rest only while the rest is safe, or while it is not very risky. */
  readonly restWhile: 'safe' | 'risky';
}

const STYLES: Readonly<Record<BotStyle, Settings>> = {
  cautious: { explore: true, restBelow: 0.5, gambleBelow: 0.3, restWhile: 'safe' },
  diver: { explore: false, restBelow: 0.3, gambleBelow: 0.2, restWhile: 'risky' },
};

/** Wall-searches on one level (one search counts once for each square around) before the bot gives up and digs. */
const SEARCH_BUDGET = 1500;
/** Searches next to each wall square before it counts as searched. */
const SEARCHES_PER_SPOT = 5;

export class Bot {
  readonly style: BotStyle;
  readonly #settings: Settings;
  readonly #random: SeededRandom;
  #depth = 0;
  /** Squares the bot has stood on, this level. */
  #visited = new Set<string>();
  /** Squares a move into was refused, this level. */
  #refused = new Set<string>();
  /** Searches made at each square, this level. */
  #searched = new Map<string, number>();
  /** Where items were last seen, this level. */
  #itemsSeen = new Set<string>();
  #dryWells = new Set<string>();
  /** Squares where a pickup was refused, this level. */
  #noPickup = new Set<string>();
  #bagFull = false;
  #lastRestHealed = true;
  #digDirection: Direction | null = null;
  #last: { command: string; at: string } | null = null;

  constructor(style: BotStyle, seed: number) {
    this.style = style;
    this.#settings = STYLES[style];
    this.#random = new SeededRandom(seed ^ 0xb07);
  }

  /** The next command, given what the last one did. */
  next(session: PlaySession, lastEvents: readonly GameEvent[]): string {
    const game = session.game;
    const p = game.prospector;
    if (game.depth !== this.#depth) this.#newLevel(game.depth);
    this.#learn(lastEvents);
    const here = key(p.pos);
    this.#visited.add(here);
    for (const k of game.visible) if (game.level.itemsAt(this.#point(k)).length > 0) this.#itemsSeen.add(k);
    this.#itemsSeen.delete(here);

    const command = this.#choose(game);
    this.#last = { command, at: here };
    return command;
  }

  #newLevel(depth: number): void {
    this.#depth = depth;
    this.#visited = new Set();
    this.#refused = new Set();
    this.#searched = new Map();
    this.#itemsSeen = new Set();
    this.#dryWells = new Set();
    this.#noPickup = new Set();
    this.#digDirection = null;
  }

  /** Learn from what the last command did: refused moves, a full bag, a rest that did not heal. */
  #learn(events: readonly GameEvent[]): void {
    const last = this.#last;
    if (!last) return;
    for (const e of events) {
      if (e.kind === 'blocked') {
        if (e.why === 'bagFull') this.#bagFull = true;
        // A pickup refused for another reason, such as floating, is not tried again on that square.
        if (last.command === 'pickup' && e.why !== 'bagFull') this.#noPickup.add(last.at);
        if (e.why === 'dry' && e.at) this.#dryWells.add(key(e.at));
        // A rest that could not start is not tried again until the prospector is hurt again.
        if (last.command === 'rest') this.#lastRestHealed = false;
        if (e.at && (e.why === 'wall' || e.why === 'gateDown' || e.why === 'cannotDig')) {
          this.#refused.add(key(e.at));
          if (e.why === 'cannotDig') this.#digDirection = null;
        }
      }
      if (e.kind === 'rested') this.#lastRestHealed = e.healed > 0;
      if (e.kind === 'damaged' && e.who === 'prospector') this.#lastRestHealed = true;
      if (e.kind === 'dropped' || e.kind === 'used') this.#bagFull = false;
    }
    if (last.command === 'search') {
      const at = this.#point(last.at);
      for (const d of DIRECTIONS) {
        const n = key(add(at, STEP[d]));
        this.#searched.set(n, (this.#searched.get(n) ?? 0) + 1);
      }
    }
  }

  #choose(game: Game): string {
    const p = game.prospector;
    const level = game.level;
    const share = shownHealth(p.health) / shownHealth(p.maxHealth);
    const s = this.#settings;
    const adjacent = this.#hostiles(game).filter((m) => stepsBetween(m.pos, p.pos) === 1);

    // In a fight and badly hurt: drink a potion and hope.
    if (adjacent.length > 0 && share < s.gambleBelow) {
      const potion = this.#bagLetter(game, (i) => i.kind === 'potion');
      if (potion) return `drink ${potion}`;
    }
    // Fight anything next to the prospector, whatever the doorway allows.
    for (const m of adjacent) {
      const d = directionTo(p.pos, m.pos)!;
      if (!this.#doorwayBlocks(game, p.pos, m.pos)) return `attack ${d}`;
    }
    // The amulet is the way out: carry it to the portal.
    const hasAmulet = p.bag.some((i) => i.kind === 'amulet');
    if (hasAmulet) {
      const portal = this.#goals(game, (at) => level.square(at) === 'portal');
      const step = this.#stepToward(game, portal);
      if (step) return `move ${step}`;
    }
    // Hurt, with nothing in view: drink from a well next door, or rest.
    if (share < s.restBelow && !game.level.monsters.some((m) => m.alive && game.sees(m))) {
      for (const d of DIRECTIONS) {
        const at = add(p.pos, STEP[d]);
        if (level.seen.has(key(at)) && level.square(at) === 'well' && !this.#dryWells.has(key(at))) return 'drink well';
      }
      const risk = game.restRisk().word;
      if (this.#lastRestHealed && (risk === 'safe' || (s.restWhile === 'risky' && risk === 'risky'))) return 'rest';
      if (risk !== 'safe' && s.restWhile === 'safe') return 'search';
    }
    // Take what lies here, and read an obelisk next door.
    if (!this.#bagFull && !this.#noPickup.has(key(p.pos)) && level.itemsAt(p.pos).length > 0) return 'pickup';
    for (const d of DIRECTIONS) {
      const at = add(p.pos, STEP[d]);
      if (level.seen.has(key(at)) && level.square(at) === 'obelisk' && level.obelisks.get(key(at))?.read === false) return 'read obelisk';
    }
    const onStairs = level.square(p.pos) === 'stairsDown';
    const stairs = this.#goals(game, (at) => level.square(at) === 'stairsDown');
    if (!s.explore && onStairs && share >= s.restBelow) return 'down';
    if (!s.explore && stairs.size > 0) {
      const step = this.#stepToward(game, stairs);
      if (step) return `move ${step}`;
    }
    // Explore: things seen, obelisks not read, then the edge of the known map.
    const wanted = new Set<string>([...(this.#bagFull ? [] : this.#itemsSeen)]);
    for (const [k, o] of level.obelisks) if (!o.read && level.seen.has(k)) for (const d of DIRECTIONS) wanted.add(key(add(this.#point(k), STEP[d])));
    for (const k of this.#frontier(game)) wanted.add(k);
    const step = this.#stepToward(game, wanted);
    if (step) {
        this.#digDirection = null;
      return `move ${step}`;
    }
    if (onStairs) return 'down';
    if (stairs.size > 0) {
      const toStairs = this.#stepToward(game, stairs);
      if (toStairs) return `move ${toStairs}`;
    }
    return this.#stuck(game);
  }

  /** Nowhere left to go: search for a hidden way, then move to search elsewhere, then dig. */
  #stuck(game: Game): string {
    const p = game.prospector;
    const total = [...this.#searched.values()].reduce((x, y) => x + y, 0);
    if (total < SEARCH_BUDGET) {
      const here = this.#searchValue(game, p.pos);
      // Search next where the walls around have been searched least, dead ends first.
      let best: string | null = null;
      let bestScore = here > 0 ? here : -Infinity;
      for (const k of this.#visited) {
        const at = this.#point(k);
        const value = this.#searchValue(game, at);
        const score = value - stepsBetween(at, p.pos) * 0.2;
        if (value > 0 && k !== key(p.pos) && score > bestScore + 1) {
          best = k;
          bestScore = score;
        }
      }
      if (best) {
        const step = this.#stepToward(game, new Set([best]));
        if (step) return `move ${step}`;
      }
      if (here > 0) return 'search';
    }
    // Dig towards the middle of the unseen ground, aiming again only when the way ahead is refused.
    const level = game.level;
    const next = this.#digDirection ? add(p.pos, STEP[this.#digDirection]) : null;
    if (!this.#digDirection || !next || !level.inside(next) || this.#refused.has(key(next))) this.#digDirection = this.#mostUnseen(game);
    const d = this.#digDirection;
    const to = add(p.pos, STEP[d]);
    return level.seen.has(key(to)) && level.walkable(to) ? `move ${d}` : `dig ${d}`;
  }

  /** How much a search here could find: unsearched wall around it, more at a dead end. */
  #searchValue(game: Game, at: Point): number {
    let value = 0;
    let ways = 0;
    for (const d of DIRECTIONS) {
      const n = add(at, STEP[d]);
      if (this.#looksLikeWall(game, n)) value += Math.max(0, SEARCHES_PER_SPOT - (this.#searched.get(key(n)) ?? 0));
      else if (game.level.walkable(n) && game.level.seen.has(key(n))) ways++;
    }
    return ways <= 1 ? value * 3 : value;
  }

  /** A wall as the player sees it: a secret door looks just the same. */
  #looksLikeWall(game: Game, at: Point): boolean {
    const sq = game.level.square(at);
    return game.level.seen.has(key(at)) && (sq === 'wall' || sq === 'secretDoor');
  }

  /**
   * The direction towards the middle of the ground not yet seen, away from
   * the level's edge. A refused square ahead turns the bot by its own dice.
   */
  #mostUnseen(game: Game): Direction {
    const level = game.level;
    const p = game.prospector;
    let sx = 0;
    let sy = 0;
    let n = 0;
    for (let y = 2; y < level.height - 2; y++) {
      for (let x = 2; x < level.width - 2; x++) {
        if (level.seen.has(key({ x, y }))) continue;
        sx += x;
        sy += y;
        n++;
      }
    }
    const straight = DIRECTIONS.filter((d) => d.length <= 5);
    const open = straight.filter((d) => {
      const at = add(p.pos, STEP[d]);
      return level.inside(at) && !this.#refused.has(key(at));
    });
    const choices = open.length > 0 ? open : straight;
    if (n === 0) return choices[this.#random.int(0, choices.length - 1)]!;
    const target = { x: sx / n, y: sy / n };
    const dx = target.x - p.pos.x;
    const dy = target.y - p.pos.y;
    const wanted = (Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'east' : 'west') : dy >= 0 ? 'south' : 'north') as Direction;
    return choices.includes(wanted) ? wanted : choices[this.#random.int(0, choices.length - 1)]!;
  }

  #point(k: string): Point {
    const [x, y] = k.split(',').map(Number) as [number, number];
    return { x, y };
  }

  #hostiles(game: Game): Game['level']['monsters'] {
    return game.level.monsters.filter((m) => m.alive && m.hostile && game.sees(m));
  }

  #bagLetter(game: Game, test: (i: Game['prospector']['bag'][number]) => boolean): string | null {
    const i = game.prospector.bag.findIndex(test);
    return i >= 0 ? slotLetter(i) : null;
  }

  /** Seen squares matching a test. */
  #goals(game: Game, test: (at: Point) => boolean): Set<string> {
    const out = new Set<string>();
    for (const k of game.level.seen) if (test(this.#point(k))) out.add(k);
    return out;
  }

  /** Seen squares the bot could walk to with an unseen square beside them, and not yet stood on. */
  #frontier(game: Game): Set<string> {
    const level = game.level;
    const out = new Set<string>();
    for (const k of level.seen) {
      if (this.#visited.has(k)) continue;
      const at = this.#point(k);
      if (!this.#passable(game, at)) continue;
      if (DIRECTIONS.some((d) => {
        const n = add(at, STEP[d]);
        return level.inside(n) && !level.seen.has(key(n));
      })) out.add(k);
    }
    return out;
  }

  #doorwayBlocks(game: Game, from: Point, to: Point): boolean {
    if (from.x === to.x || from.y === to.y) return false;
    return game.level.square(from) === 'door' || game.level.square(to) === 'door';
  }

  /** Whether the bot will step on a square: known, walkable, no found trap, and no monster it would not fight. */
  #passable(game: Game, at: Point): boolean {
    const level = game.level;
    const k = key(at);
    if (!level.seen.has(k) || this.#refused.has(k) || !level.walkable(at)) return false;
    if (level.traps.get(k)?.found) return false;
    const m = level.monsterAt(at);
    if (m && game.sees(m) && !m.hostile) return false;
    return true;
  }

  /** The first step of a shortest known path to any goal, or null if none can be reached. */
  #stepToward(game: Game, goals: ReadonlySet<string>): Direction | null {
    if (goals.size === 0) return null;
    const p = game.prospector;
    const start = key(p.pos);
    const first = new Map<string, Direction>();
    const queue: Point[] = [p.pos];
    const seen = new Set([start]);
    for (let i = 0; i < queue.length; i++) {
      const at = queue[i]!;
      const k = key(at);
      if (k !== start && goals.has(k)) return first.get(k)!;
      for (const d of DIRECTIONS) {
        const n = add(at, STEP[d]);
        const nk = key(n);
        if (seen.has(nk) || !this.#passable(game, n) || this.#doorwayBlocks(game, at, n)) continue;
        seen.add(nk);
        first.set(nk, k === start ? d : first.get(k)!);
        queue.push(n);
      }
    }
    return null;
  }
}

/** How a bot's run went. */
export interface BotRun {
  readonly seed: number;
  readonly style: BotStyle;
  readonly how: 'won' | 'died' | 'stopped';
  readonly cause: string;
  readonly deepest: number;
  readonly turns: number;
  readonly commands: number;
  readonly score: number;
  readonly log: RunLog;
}

/** Commands with no new ground seen before a bot's run is stopped as stuck. */
const STALL_LIMIT = 1500;

/** Play one run with a bot, up to a number of commands. A bot that sees no new ground for a long time is stopped. */
export function playBot(style: BotStyle, seed: number, maxCommands = 20000): BotRun {
  const session = new PlaySession(seed, `${style} bot`);
  const bot = new Bot(style, seed);
  const game = session.game;
  let events: readonly GameEvent[] = [];
  let progress = '';
  let since = 0;
  let stuck = false;
  while (!game.ending && session.commandCount < maxCommands) {
    events = session.run(bot.next(session, events)).events;
    const now = `${game.depth}:${game.level.seen.size}`;
    since = now === progress ? since + 1 : 0;
    progress = now;
    if (since >= STALL_LIMIT) {
      stuck = true;
      break;
    }
  }
  const ending = game.ending;
  return {
    seed,
    style,
    how: ending ? ending.how : 'stopped',
    cause: ending ? ending.cause : stuck ? `stuck on level ${game.depth}: no new ground for ${STALL_LIMIT} commands` : `stopped after ${maxCommands} commands`,
    deepest: game.prospector.deepest,
    turns: game.turn,
    commands: session.commandCount,
    score: (ending?.score ?? game.score(false)).total,
    log: session.toLog(),
  };
}
