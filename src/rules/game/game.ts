import { SeededRandom } from '../../core/random';
import scales from '../../data/monsterScales.json';
import { DIRECTIONS, STEP, add, key, stepsBetween, type Point } from '../grid';
import { shadowcast } from '../shadowcast';
import type { Action } from './action';
import { fall, perform } from './actions';
import { lineClear, monsterTurn } from './ai';
import { type Creature, canAct } from './creature';
import { ITEMS, KNOWN_FROM_START, PROSPECTOR, type SkillName, type StatName } from './data';
import { chance, roll, tenth } from './dice';
import type { ConditionName, GameEvent, ItemName, Score } from './events';
import { Appearances, type Item, ItemFactory } from './items';
import type { Level } from './level';
import { aName } from './fight';
import { type Monster, has, makeMonster, pickMonsterKind, RULES } from './monster';
import { itemName, type Knowledge, typeKey } from './names';
import {
  armourNoise,
  experienceFor,
  lanternRadius,
  newProspector,
  poisonResist,
  type Prospector,
  skillTotal,
  speed,
  stat,
  wornRings,
} from './prospector';

/**
 * The game: one run, from the first step on level 1 to the escape or death.
 *
 * Game holds the whole state and runs the turn loop. Everything that happens
 * comes out as typed events. The parts that decide what an action or a
 * monster does live in their own modules (actions, fight, use, ai) and work
 * on the game through the methods here, much as Godot nodes call up to the
 * scene that owns them.
 */

/** Makes a level when the prospector first reaches it. Build 2 supplies the dungeon generator; tests use small hand-drawn levels. */
export type LevelMaker = (depth: number, random: SeededRandom, game: Game) => Level;

export interface GameOptions {
  readonly seed: number;
  readonly makeLevel: LevelMaker;
  /** Fixed stats, for tests. Otherwise they are rolled. */
  readonly stats?: Record<StatName, number>;
  /** Leave the starting kit out, for tests. */
  readonly noKit?: boolean;
  /** Switch off late arrivals, for tests that need a quiet level. */
  readonly noLateArrivals?: boolean;
}

export interface Ending {
  readonly how: 'won' | 'died';
  readonly cause: string;
  readonly score: Score;
}

/** What the end screen and the run log need. */
export interface RunRecord {
  readonly kills: Map<string, number>;
  readonly damageTaken: Map<string, number>;
  readonly identified: string[];
  obelisksRead: number;
  skillsImproved: number;
  readonly levels: { depth: number; turns: number; healthOnLeaving: number }[];
  /** Each kind of monster the prospector has seen, by the depth and turn it was first seen. Seeing a monster costs nothing and rolls nothing. */
  readonly met: Map<string, { readonly depth: number; readonly turn: number }>;
}

/** What the prospector learns by looking at a monster. */
export interface MonsterView {
  readonly id: Monster['id'];
  readonly name: string;
  readonly letter: string;
  readonly attack: { readonly base: number; readonly learned: number };
  readonly defence: { readonly base: number; readonly learned: number };
  /** Known only through Monster Lore. */
  readonly health: { readonly now: number; readonly most: number } | null;
  readonly specials: readonly string[] | null;
  readonly asleep: boolean;
  readonly fleeing: boolean;
}

export class Game {
  readonly seed: number;
  /** The stream for play. Levels have their own streams, so a level is the same whatever happened before it. */
  readonly random: SeededRandom;
  readonly prospector: Prospector;
  readonly factory: ItemFactory;
  readonly appearances: Appearances;
  readonly known = new Set<string>();
  readonly called = new Map<string, string>();
  readonly levels = new Map<number, Level>();
  readonly record: RunRecord = {
    kills: new Map(),
    damageTaken: new Map(),
    identified: [],
    obelisksRead: 0,
    skillsImproved: 0,
    levels: [],
    met: new Map(),
  };
  turn = 0;
  depth = 1;
  ending: Ending | null = null;
  /** The amulet has been taken: the iron doors are open and the portal is awake. */
  amuletTaken = false;
  /** Squares the prospector can see now. */
  visible = new Set<string>();
  /** Squares in line of sight, lit or not: what monsters use to notice the prospector. */
  lineOfSight = new Set<string>();
  /**
   * How many of the last act's events came from the prospector's own action,
   * before the world took its turn. The screen uses it to say what an action
   * did without blaming it for what monsters did after. It rolls nothing.
   */
  actionEvents = 0;
  /** Every monster is shown this turn, after a potion of detect monsters. */
  monstersDetected = false;

  readonly #makeLevel: LevelMaker;
  readonly #lateArrivals: boolean;
  #serial = 0;
  #group = 0;
  #events: GameEvent[] = [];
  #turnOnLevel = 0;
  /** Where fighting happened this turn, for the noise rule. */
  #fights: Point[] = [];
  /** Where the prospector went down from each level, so going up lands there. */
  readonly #cameDown = new Map<number, Point>();

  constructor(options: GameOptions) {
    this.seed = options.seed >>> 0;
    this.random = new SeededRandom(this.seed);
    this.appearances = new Appearances(new SeededRandom(this.seed ^ 0x5eed1e55));
    this.factory = new ItemFactory(this.random);
    this.#makeLevel = options.makeLevel;
    this.#lateArrivals = options.noLateArrivals !== true;
    this.prospector = newProspector(this.random, options.stats);
    // Some kinds are known from the start, such as the scroll of identify, so reading one lets the player choose what it names.
    for (const k of KNOWN_FROM_START) this.known.add(k);
    if (!options.noKit) this.#giveKit();
    const level = this.#levelAt(1);
    this.prospector.pos = { ...level.arrival };
    this.emit({ kind: 'started', seed: this.seed, stats: { ...this.prospector.stats } });
    this.updateSight();
  }

  // ---- The turn loop ----

  /**
   * Do one action, then run the world until the prospector can act again.
   * Returns everything that happened. An action that cannot be done takes no
   * time and returns why.
   */
  act(action: Action): GameEvent[] {
    this.#events = [];
    if (this.ending) {
      this.emit({ kind: 'blocked', why: 'cannot' });
      return this.#events;
    }
    this.monstersDetected = false;
    if (action.kind === 'rest') {
      this.#rest();
      this.actionEvents = this.#events.length;
    } else {
      const cost = perform(this, action);
      this.actionEvents = this.#events.length;
      if (cost > 0) {
        this.prospector.actionPoints -= cost;
        this.#runWorld();
      }
    }
    this.updateSight();
    return this.#events;
  }

  /**
   * Run the world until the prospector can act. A turn the prospector cannot
   * use (asleep, stunned, paralysed) is spent, and counts down the condition,
   * exactly as for a monster.
   */
  #runWorld(): void {
    const p = this.prospector;
    while (!this.ending) {
      if (p.actionPoints >= 1) {
        if (canAct(p)) break;
        p.actionPoints -= 1;
        this.#loseTurn(p);
        continue;
      }
      this.#worldTurn();
    }
  }

  // ---- Resting ----

  /**
   * The chance in percent that the next rest brings a snore, and the word the
   * Rest button shows for it. The first rest in a row is safe.
   */
  restRisk(): { readonly percent: number; readonly word: 'safe' | 'risky' | 'veryRisky' } {
    const p = this.prospector;
    const r = PROSPECTOR.rest;
    const inARow = this.turn - p.lastRestTurn >= r.safeAfter ? 0 : p.restsInARow;
    if (inARow === 0) return { percent: 0, word: 'safe' };
    const s = r.snore;
    const percent = Math.max(s.min, s.step * inARow - s.lessPer10Sneaking * Math.floor(skillTotal(p, 'sneaking') / 10));
    return { percent, word: percent < r.veryRiskyFrom ? 'risky' : 'veryRisky' };
  }

  /**
   * Rest for up to 10 turns, healing Constitution% of maximum health, never
   * above half. A monster coming into view or a hit ends the rest early.
   */
  #rest(): void {
    const p = this.prospector;
    const r = PROSPECTOR.rest;
    const cap = p.maxHealth * r.cap;
    if (p.health >= cap) {
      this.emit({ kind: 'blocked', why: 'notHurt' });
      return;
    }
    if (this.#monsterInView()) {
      this.emit({ kind: 'blocked', why: 'monsterInView' });
      return;
    }
    const risk = this.restRisk();
    p.restsInARow = risk.percent === 0 ? 1 : p.restsInARow + 1;
    if (risk.percent > 0 && chance(this.random, risk.percent / 100)) this.#snore();
    const perTurn = (p.maxHealth * stat(p, 'constitution') * r.healPercentPerConstitution) / 100 / r.turns;
    let turns = 0;
    let healed = 0;
    // Healing is paid out in tenths, carrying the remainder, so ten turns heal the full share.
    let owed = 0;
    let ended: 'done' | 'healed' | 'monster' | 'hit' = 'done';
    while (turns < r.turns && !this.ending) {
      const before = p.health;
      p.actionPoints -= 1;
      this.#runWorld();
      turns++;
      if (this.ending) break;
      if (p.health < before) {
        ended = 'hit';
        break;
      }
      owed += perTurn;
      const gained = Math.min(Math.floor(owed * 10 + 1e-9), Math.floor((cap - p.health) * 10 + 1e-9)) / 10;
      if (gained > 0) {
        owed -= gained;
        p.health = tenth(p.health + gained);
        healed = tenth(healed + gained);
      }
      if (p.health >= tenth(cap) || cap - p.health < 0.1) {
        ended = 'healed';
        break;
      }
      this.updateSight();
      if (this.#monsterInView()) {
        ended = 'monster';
        break;
      }
    }
    p.lastRestTurn = this.turn;
    if (healed > 0) this.emit({ kind: 'healed', who: 'prospector', amount: healed, health: p.health, cause: 'rest' });
    this.emit({ kind: 'rested', turns, healed, ended });
  }

  #monsterInView(): boolean {
    return this.level.monsters.some((m) => m.alive && this.sees(m));
  }

  /** A snore wakes sleepers near by, and awake monsters further off head for the sound. */
  #snore(): void {
    const p = this.prospector;
    const s = PROSPECTOR.rest.snore;
    this.emit({ kind: 'snored' });
    this.wakeAround(p.pos, s.wakeRange, 'a loud snore');
    for (const m of this.level.monsters) {
      if (m.alive && m.conditions.asleep === 0 && stepsBetween(m.pos, p.pos) <= s.hearRange) {
        m.lastSeen = { ...p.pos };
        m.noticed = true;
      }
    }
  }

  /** One turn of the world: monsters act, then conditions, bleeding, healing and arrivals tick. */
  #worldTurn(): void {
    const level = this.level;
    for (const m of [...level.monsters]) {
      if (!m.alive || this.ending) continue;
      // Speed carries over: a speed of 1.5 acts three times in two turns.
      m.actionPoints += m.speed;
      while (m.alive && m.actionPoints >= 1 && !this.ending) {
        m.actionPoints -= 1;
        if (canAct(m) && m.downed === 0) monsterTurn(this, m);
        else this.#loseTurn(m);
      }
    }
    if (this.ending) return;
    this.#fightNoise();
    this.#sneaking();
    this.#tickProspector();
    for (const m of level.monsters) if (m.alive) this.#tickMonster(m);
    this.#lateArrival();
    for (let i = level.monsters.length - 1; i >= 0; i--) if (!level.monsters[i]!.alive) level.monsters.splice(i, 1);
    this.turn++;
    this.#turnOnLevel++;
    const p = this.prospector;
    p.actionPoints += speed(p);
    this.#fights = [];
    // Between the prospector's actions, monsters still notice the prospector,
    // by a cheap line check rather than a full sight update.
    this.#notice((m) => lineClear(this, m.pos, p.pos));
  }

  /**
   * A turn a creature cannot use. Sleep, paralysis and stun count down here,
   * one for each turn lost, so a stun of 1 costs exactly one turn.
   */
  #loseTurn(c: Creature): void {
    const k = c.conditions;
    for (const name of ['asleep', 'paralysed', 'stunned'] as const) {
      const left = k[name];
      if (left > 0 && Number.isFinite(left)) {
        k[name] = left - 1;
        if (left - 1 === 0) this.emit({ kind: 'recovered', who: c.id as Monster['id'] | 'prospector', condition: name });
      }
    }
  }

  #tickConditions(c: Creature): void {
    const k = c.conditions;
    // Sleep, paralysis and stun count down in #loseTurn; a pit counts down as its victim tries to climb out.
    const counted: [keyof typeof k & ConditionName, number][] = [
      ['confused', k.confused],
      ['blind', k.blind],
      ['hallucinating', k.hallucinating],
      ['fleeing', k.fleeing],
      ['levitating', k.levitating],
    ];
    for (const [name, left] of counted) {
      if (left > 0 && Number.isFinite(left)) {
        (k[name] as number) = left - 1;
        if (left - 1 === 0) this.emit({ kind: 'recovered', who: c.id as Monster['id'] | 'prospector', condition: name });
      }
    }
    if (k.bleeds.length > 0) {
      const total = k.bleeds.reduce((sum, b) => sum + b.amount, 0);
      // A kill by a bleed the prospector caused counts as the prospector's kill.
      const byProspector = k.bleeds.some((b) => b.byProspector);
      for (const b of k.bleeds) b.turns--;
      k.bleeds = k.bleeds.filter((b) => b.turns > 0);
      if (k.bleeds.length === 0) this.emit({ kind: 'recovered', who: c.id as Monster['id'] | 'prospector', condition: 'bleeding' });
      if (c.id === 'prospector') this.hurtProspector(total, 'bleeding', null);
      else this.hurtMonster(c as Monster, total, 'bleeding', byProspector);
    }
  }

  #tickProspector(): void {
    const p = this.prospector;
    const floating = p.conditions.levitating > 0;
    this.#tickConditions(p);
    if (this.ending) return;
    // Levitation ending over a chasm drops the prospector into it.
    if (floating && p.conditions.levitating === 0 && this.level.square(p.pos) === 'chasm') {
      fall(this, 'fell');
      if (this.ending) return;
    }
    for (const b of p.boosts) b.turns--;
    for (const b of p.boosts.filter((x) => x.turns <= 0)) {
      this.emit({ kind: 'statChanged', stat: b.stat, by: -b.amount, why: `${b.source} wore off` });
    }
    p.boosts.splice(0, p.boosts.length, ...p.boosts.filter((b) => b.turns > 0));
    if (p.nightSight > 0 && --p.nightSight === 0) this.emit({ kind: 'recovered', who: 'prospector', condition: 'nightSight' });
    if (p.speedBoost > 0 && --p.speedBoost === 0) this.emit({ kind: 'recovered', who: 'prospector', condition: 'hasted' });
    // Swallowed: the swallower digests.
    const swallower = this.monster(p.conditions.swallowedBy);
    if (swallower) {
      p.pos = { ...swallower.pos };
      const digest = has(swallower, 'swallows') ? RULES.swallows : RULES.engulfs;
      this.hurtProspector(roll(this.random, digest), aName(swallower.def.name), swallower.kind);
      if (this.ending) return;
    } else if (p.conditions.swallowedBy) p.conditions.swallowedBy = null;
    // Held: a holder that has gone away lets go.
    const held = p.conditions.heldBy;
    if (held && held !== 'web') {
      const holder = this.monster(held);
      if (!holder || stepsBetween(holder.pos, p.pos) > 1) {
        p.conditions.heldBy = null;
        this.emit({ kind: 'recovered', who: 'prospector', condition: 'held' });
      }
    }
    // Health does not come back by itself. Only the ring of regeneration heals every few turns.
    if (wornRings(p).some((r) => r.type === 'regeneration')) {
      p.regenCounter++;
      if (p.regenCounter >= ITEMS.rings.regeneration.every) {
        p.regenCounter = 0;
        this.heal(p, 1, 'ring of regeneration');
      }
    }
    // Spotting traps, secret doors and hidden monsters next to the prospector.
    this.spot(skillTotal(p, 'intuition'), 'intuition');
    p.lanternDimmed = this.level.monsters.some((m) => m.alive && has(m, 'dims lantern') && stepsBetween(m.pos, p.pos) <= RULES.dimsLanternRange);
  }

  #tickMonster(m: Monster): void {
    this.#tickConditions(m);
    if (!m.alive) return;
    for (const name of Object.keys(m.timers)) m.timers[name]!--;
    if (m.timers.slowed !== undefined && m.timers.slowed <= 0) {
      delete m.timers.slowed;
      m.speed = m.baseSpeed;
    }
    if (m.scattering > 0) m.scattering--;
    if (has(m, 'regenerates')) {
      if (m.downed > 0) {
        m.downed--;
        if (m.downed === 0) {
          m.health = tenth(m.maxHealth / 2);
          this.emit({ kind: 'effect', code: 'getsUp', who: m.id, value: m.health });
        }
      } else if (m.health < m.maxHealth) {
        m.health = Math.min(m.maxHealth, tenth(m.health + RULES.regenerates.perTurn));
      }
    }
    // A clever monster that has slipped away recovers slowly, so it can come back.
    if (m.conditions.fleeing > 0 && m.def.behaviour === 'clever' && this.turn % RULES.cleverHealEvery === 0) {
      m.health = Math.min(m.maxHealth, m.health + 1);
    }
    // Fleeing from wounds ends when the monster is over half health again.
    if (m.conditions.fleeing === Number.POSITIVE_INFINITY && m.health > m.maxHealth * RULES.returnAbove) {
      m.conditions.fleeing = 0;
      this.emit({ kind: 'recovered', who: m.id, condition: 'fleeing' });
    }
  }

  /** Each turn with fighting, sleepers in the same room, or near in a passage, may wake. */
  #fightNoise(): void {
    if (this.#fights.length === 0) return;
    const level = this.level;
    const rooms = new Set(this.#fights.map((f) => level.room(f)).filter((r) => r >= 0));
    const range = scales.placement.fightNoisePassageRange;
    for (const m of level.monsters) {
      if (!m.alive || m.conditions.asleep === 0 || has(m, 'guardian')) continue;
      const near = this.#fights.some((f) => (level.room(f) < 0 ? stepsBetween(f, m.pos) <= range : false));
      if ((rooms.has(level.room(m.pos)) || near) && chance(this.random, scales.placement.fightNoise)) {
        this.wake(m, 'the noise of fighting');
      }
    }
  }

  /** Sleeping monsters near the prospector may wake, by the Sneaking rule. */
  #sneaking(): void {
    const p = this.prospector;
    const sneaking = skillTotal(p, 'sneaking');
    const base = PROSPECTOR.skills.sneakingWakeChance / 100;
    const odds = Math.max(0, base * ((100 - sneaking) / 100) * armourNoise(p));
    for (const m of this.level.monsters) {
      if (!m.alive || m.conditions.asleep === 0 || has(m, 'guardian')) continue;
      const steps = stepsBetween(m.pos, p.pos);
      if (has(m, 'never surprised') && steps <= RULES.neverSurprisedRange) this.wake(m, 'it is never surprised');
      else if (steps <= PROSPECTOR.skills.sneakingRange && chance(this.random, odds)) this.wake(m, 'it heard the prospector');
    }
  }

  /** Each turn, with a small chance, a monster suited to the depth arrives out of sight, awake. */
  #lateArrival(): void {
    if (!this.#lateArrivals || !chance(this.random, scales.placement.lateArrivalChance)) return;
    const level = this.level;
    const spots = level.every((sq, at) => sq === 'floor' && !this.lineOfSight.has(key(at)) && !level.monsterAt(at));
    if (spots.length === 0) return;
    const at = spots[this.random.int(0, spots.length - 1)]!;
    const m = this.spawn(pickMonsterKind(this.random, this.depth), at, this.newGroup(), true);
    this.emit({ kind: 'appeared', who: m.id, at, why: 'arrived' });
  }

  // ---- Levels ----

  get level(): Level {
    return this.#levelAt(this.depth);
  }

  #levelAt(depth: number): Level {
    let level = this.levels.get(depth);
    if (!level) {
      level = this.#makeLevel(depth, new SeededRandom((this.seed ^ Math.imul(depth, 0x9e3779b1)) >>> 0), this);
      this.levels.set(depth, level);
    }
    return level;
  }

  /** Move to another level. The way down sets where the prospector lands. */
  changeLevel(depth: number, how: 'stairs' | 'fell' | 'dug', from?: Point): void {
    const p = this.prospector;
    const leaving = this.level;
    this.record.levels.push({ depth: this.depth, turns: this.#turnOnLevel, healthOnLeaving: p.health });
    this.#turnOnLevel = 0;
    this.#forget(leaving);
    if (depth > this.depth && from && how === 'stairs') this.#cameDown.set(this.depth, from);
    const goingUp = depth < this.depth;
    this.depth = depth;
    const level = this.level;
    let at: Point;
    if (goingUp) at = this.#cameDown.get(depth) ?? level.every((sq) => sq === 'stairsDown')[0] ?? level.arrival;
    else if (how === 'stairs') at = (from && leaving.stairsLead.get(key(from))) ?? level.arrival;
    else at = this.randomFreeSquare(level) ?? level.arrival;
    // A monster standing where the prospector arrives steps aside.
    const occupant = level.monsterAt(at);
    if (occupant) {
      const aside = DIRECTIONS.map((d) => add(at, STEP[d])).find((n) => level.walkable(n) && !level.monsterAt(n));
      if (aside) occupant.pos = aside;
    }
    p.pos = { ...at };
    p.conditions.heldBy = null;
    p.conditions.inPit = 0;
    this.emit({ kind: 'changedLevel', depth, how });
    if (depth > p.deepest) {
      p.deepest = depth;
      this.emit({ kind: 'newDeepest', depth });
      this.gainExperience(PROSPECTOR.experience.newDeepestPerLevel * depth, `reaching level ${depth}`);
      this.rollSkills();
    }
    this.updateSight();
  }

  /** Leaving a level keeps only part of its map: 50% + Cartography for each square. */
  #forget(level: Level): void {
    const keep = PROSPECTOR.lantern.memoryKeep + skillTotal(this.prospector, 'cartography') / 100;
    if (keep >= 1) return;
    for (const at of [...level.seen]) if (!chance(this.random, keep)) level.seen.delete(at);
  }

  randomFreeSquare(level: Level = this.level): Point | null {
    // Floor or passage: the Maze is nearly all passage.
    const spots = level.every((sq, at) => (sq === 'floor' || sq === 'corridor') && !level.monsterAt(at) && !(level === this.level && this.isProspectorAt(at)));
    return spots.length > 0 ? spots[this.random.int(0, spots.length - 1)]! : null;
  }

  /** A free walkable square next to a point, for summons, copies and knockback. */
  freeNeighbour(at: Point): Point | null {
    const options = DIRECTIONS.map((d) => add(at, STEP[d])).filter(
      (n) => this.level.walkable(n) && !this.level.monsterAt(n) && !this.isProspectorAt(n),
    );
    return options.length > 0 ? options[this.random.int(0, options.length - 1)]! : null;
  }

  isProspectorAt(at: Point): boolean {
    return this.prospector.pos.x === at.x && this.prospector.pos.y === at.y;
  }

  // ---- Sight ----

  /** Work out what the prospector sees, and remember it. */
  updateSight(): void {
    const p = this.prospector;
    const level = this.level;
    this.lineOfSight = p.conditions.swallowedBy ? new Set([key(p.pos)]) : shadowcast(p.pos, (at) => level.opaque(at), 40);
    if (p.conditions.blind > 0 || p.conditions.swallowedBy) {
      this.visible = new Set([key(p.pos)]);
    } else {
      const radius = lanternRadius(p);
      this.visible = new Set();
      for (const at of this.lineOfSight) {
        const [x, y] = at.split(',').map(Number) as [number, number];
        const point = { x, y };
        if (level.lit(point) || stepsBetween(point, p.pos) <= radius) this.visible.add(at);
      }
    }
    for (const at of this.visible) level.seen.add(at);
    this.#meet();
    this.#notice((m) => this.lineOfSight.has(key(m.pos)));
  }

  /** Note each kind of monster seen for the first time. A prospector seeing things learns nothing true. */
  #meet(): void {
    if (this.prospector.conditions.hallucinating > 0) return;
    for (const m of this.level.monsters) {
      if (m.alive && !m.hidden && this.visible.has(key(m.pos)) && !this.record.met.has(m.kind)) {
        this.record.met.set(m.kind, { depth: this.depth, turn: this.turn });
      }
    }
  }

  /** Awake monsters within the notice range that can see the prospector notice them. */
  #notice(inSight: (m: Monster) => boolean): void {
    const p = this.prospector;
    const level = this.level;
    if (p.conditions.swallowedBy) return;
    for (const m of level.monsters) {
      if (!m.alive || m.hidden || !canAct(m) || m.conditions.blind > 0) continue;
      if (stepsBetween(m.pos, p.pos) <= RULES.noticeRange && inSight(m)) {
        m.lastSeen = { ...p.pos };
        if (!m.noticed) {
          m.noticed = true;
          this.emit({ kind: 'noticed', who: m.id });
          // A pack moves together: its awake members learn where the prospector is.
          if (m.def.behaviour === 'pack') {
            for (const mate of level.monsters) {
              if (mate !== m && mate.alive && mate.group === m.group && canAct(mate) && !mate.noticed) {
                mate.noticed = true;
                mate.lastSeen = { ...p.pos };
              }
            }
          }
        }
      }
    }
  }

  /** Whether the prospector can see a monster now. */
  sees(m: Monster): boolean {
    return this.monstersDetected || (!m.hidden && this.visible.has(key(m.pos)));
  }

  /**
   * Check the squares next to the prospector for traps, secret doors and
   * hidden monsters, with a chance in percent for each.
   */
  spot(percent: number, how: 'intuition' | 'search'): void {
    const p = this.prospector;
    const level = this.level;
    for (const d of DIRECTIONS) {
      const at = add(p.pos, STEP[d]);
      const trap = level.traps.get(key(at));
      if (trap && !trap.found && chance(this.random, percent / 100)) {
        trap.found = true;
        this.emit({ kind: 'trapFound', trap: trap.kind, at });
        this.tick('intuition');
      }
      if (level.square(at) === 'secretDoor' && chance(this.random, percent / 100)) {
        level.setSquare(at, 'door');
        this.emit({ kind: 'secretDoorFound', at });
        this.tick('intuition');
      }
    }
    // Hidden monsters: those posing as floor or items next to the prospector, and trap monsters within 3 by Intuition.
    for (const m of level.monsters) {
      if (!m.alive || !m.hidden) continue;
      const steps = stepsBetween(m.pos, p.pos);
      if (has(m, 'drops from ceiling') && steps <= 1) this.reveal(m);
      else if (steps <= (how === 'intuition' ? 3 : 1) && chance(this.random, percent / 100)) {
        this.reveal(m);
        this.tick('intuition');
      }
    }
  }

  /**
   * Look at a monster. Its name, attack and defence always show. Monster
   * Lore gives one chance per monster to see its health and specials too.
   */
  look(m: Monster): MonsterView {
    if (m.lore === null) {
      m.lore = chance(this.random, skillTotal(this.prospector, 'monsterLore') / 100);
      if (m.lore) this.tick('monsterLore');
    }
    return {
      id: m.id,
      name: m.def.name,
      letter: m.def.letter,
      attack: { base: m.stats.attackBase, learned: m.stats.attackLearned },
      defence: { base: m.stats.defenceBase, learned: m.stats.defenceLearned },
      health: m.lore ? { now: m.health, most: m.maxHealth } : null,
      specials: m.lore ? [...m.def.specials] : null,
      asleep: m.conditions.asleep > 0,
      fleeing: m.conditions.fleeing > 0,
    };
  }

  reveal(m: Monster): void {
    if (!m.hidden) return;
    m.hidden = false;
    this.emit({ kind: 'appeared', who: m.id, at: { ...m.pos }, why: 'revealed' });
  }

  // ---- Monsters ----

  monster(id: string | null): Monster | undefined {
    if (!id) return undefined;
    return this.level.monsters.find((m) => m.id === id && m.alive);
  }

  newGroup(): number {
    return ++this.#group;
  }

  /**
   * Put a new monster on a level, the current one unless named. Monsters that
   * carry gems may get some. A level being made passes its own random stream,
   * so what it holds does not depend on what happened before.
   */
  spawn(kind: string, at: Point, group: number, awake = false, level: Level = this.level, random: SeededRandom = this.random): Monster {
    const m = makeMonster(random, ++this.#serial, kind, level.depth, at, group);
    if (awake && !has(m, 'guardian')) m.conditions.asleep = 0;
    if (has(m, 'carries gems') && chance(random, RULES.carriesGems.chance)) {
      const count = roll(random, RULES.carriesGems.count);
      const factory = this.factory.withRandom(random);
      for (let i = 0; i < count; i++) m.carried.push(factory.randomStone(level.depth));
    }
    level.monsters.push(m);
    return m;
  }

  wake(m: Monster, why: string): void {
    if (m.conditions.asleep === 0) return;
    m.conditions.asleep = 0;
    this.emit({ kind: 'woke', who: m.id, why });
  }

  /** Wake every sleeping monster within a range, guardians aside. */
  wakeAround(at: Point, range: number, why: string): void {
    for (const m of this.level.monsters) {
      if (m.alive && !has(m, 'guardian') && stepsBetween(m.pos, at) <= range) this.wake(m, why);
    }
  }

  /** Note a fight at a square, for the noise rule. */
  fightAt(at: Point): void {
    this.#fights.push({ ...at });
  }

  // ---- Health ----

  hurtProspector(amount: number, cause: string, byKind: string | null): void {
    const p = this.prospector;
    const dealt = tenth(amount);
    p.health = tenth(p.health - dealt);
    if (byKind) this.record.damageTaken.set(byKind, tenth((this.record.damageTaken.get(byKind) ?? 0) + dealt));
    this.emit({ kind: 'damaged', who: 'prospector', amount: dealt, health: p.health, cause });
    if (p.health <= 0) this.die(cause);
  }

  /**
   * Hurt a monster. At 0 health it dies, unless it regenerates: then it falls
   * and gets up later, unless struck again while down.
   */
  hurtMonster(m: Monster, amount: number, cause: string, byProspector: boolean): void {
    if (!m.alive) return;
    const dealt = tenth(amount);
    if (m.downed > 0) {
      this.killMonster(m, cause, byProspector);
      return;
    }
    m.health = tenth(m.health - dealt);
    this.emit({ kind: 'damaged', who: m.id, amount: dealt, health: m.health, cause });
    if (m.health > 0) return;
    if (has(m, 'regenerates')) {
      m.health = 0;
      m.downed = roll(this.random, RULES.regenerates.downFor);
      this.emit({ kind: 'condition', who: m.id, condition: 'stunned', turns: m.downed, cause: 'it falls, but it is not dead yet' });
      return;
    }
    this.killMonster(m, cause, byProspector);
  }

  killMonster(m: Monster, cause: string, byProspector: boolean): void {
    if (!m.alive) return;
    m.alive = false;
    m.health = Math.min(m.health, 0);
    this.emit({ kind: 'died', who: m.id, cause });
    for (const it of m.carried.splice(0)) this.level.addItem(m.pos, it);
    const p = this.prospector;
    if (p.conditions.swallowedBy === m.id) {
      p.conditions.swallowedBy = null;
      p.pos = { ...m.pos };
      this.emit({ kind: 'recovered', who: 'prospector', condition: 'swallowed' });
    }
    if (p.conditions.heldBy === m.id) {
      p.conditions.heldBy = null;
      this.emit({ kind: 'recovered', who: 'prospector', condition: 'held' });
    }
    if (byProspector) {
      this.record.kills.set(m.kind, (this.record.kills.get(m.kind) ?? 0) + 1);
      this.gainExperience(m.stats.experience, `killing ${m.def.name}`);
    }
  }

  heal(c: Creature, amount: number, cause: string): number {
    const before = c.health;
    c.health = tenth(Math.min(c.maxHealth, c.health + amount));
    const gained = tenth(c.health - before);
    if (gained > 0) this.emit({ kind: 'healed', who: c.id as Monster['id'] | 'prospector', amount: gained, health: c.health, cause });
    return gained;
  }

  /** Poison from a potion, dart or bite: damage and Strength −1 for 200 turns, unless Constitution resists. */
  poison(source: string, byKind: string | null): void {
    const damage = ITEMS.potions.poison.damage;
    const p = this.prospector;
    if (this.resists()) {
      this.emit({ kind: 'effect', code: 'poisonResisted', who: 'prospector' });
      return;
    }
    p.boosts.push({ source: 'poison', stat: 'strength', amount: -1, turns: ITEMS.potions.poison.turns });
    this.emit({ kind: 'condition', who: 'prospector', condition: 'poisoned', turns: ITEMS.potions.poison.turns, cause: source });
    this.emit({ kind: 'statChanged', stat: 'strength', by: -1, why: 'poison' });
    this.hurtProspector(roll(this.random, damage), source, byKind);
  }

  /** Whether the prospector resists by Constitution: the poison rule's chance. */
  resists(): boolean {
    return chance(this.random, poisonResist(this.prospector) / 100);
  }

  // ---- Growth ----

  tick(skill: SkillName): void {
    this.prospector.skills[skill].ticked = true;
  }

  gainExperience(amount: number, why: string): void {
    if (amount <= 0) return;
    const p = this.prospector;
    p.experience += amount;
    this.emit({ kind: 'experience', amount, total: p.experience, why });
    while (p.experience >= experienceFor(p.level + 1)) this.#levelUp();
  }

  #levelUp(): void {
    const p = this.prospector;
    p.level++;
    const fromCon = PROSPECTOR.health.perLevelConstitution * (stat(p, 'constitution') - 10);
    const gain = tenth(Math.max(1, roll(this.random, PROSPECTOR.health.perLevel) + fromCon));
    p.maxHealth = tenth(p.maxHealth + gain);
    p.health = tenth(p.health + gain);
    this.emit({ kind: 'levelledUp', level: p.level, healthGained: gain });
    this.rollSkills();
    const s = PROSPECTOR.stats;
    // Gains from use stop at 16, counting the roll and earlier use gains only: obelisk gains add on top.
    const useGain = (name: StatName, hits: number): void => {
      if (hits >= s.useGainHits && p.rolled[name] + p.useGains[name] < s.useGainCap && chance(this.random, s.useGainChance)) {
        p.stats[name]++;
        p.useGains[name]++;
        this.emit({ kind: 'statChanged', stat: name, by: 1, why: 'use' });
      }
    };
    useGain('strength', p.strengthHits);
    useGain('dexterity', p.dexterityHits);
    p.strengthHits = 0;
    p.dexterityHits = 0;
  }

  /** Roll every ticked skill: a d100 over its learned value raises learned by 1d6. */
  rollSkills(): void {
    const p = this.prospector;
    for (const [name, skill] of Object.entries(p.skills) as [SkillName, Prospector['skills'][SkillName]][]) {
      if (!skill.ticked) continue;
      skill.ticked = false;
      if (this.random.int(1, 100) > skill.learned) {
        const from = skill.learned;
        skill.learned += roll(this.random, PROSPECTOR.skills.growth);
        this.record.skillsImproved++;
        this.emit({ kind: 'skillImproved', skill: name, part: 'learned', from, to: skill.learned });
      }
    }
  }

  // ---- Knowledge ----

  get knowledge(): Knowledge {
    return { appearances: this.appearances, known: this.known, called: this.called };
  }

  name(item: Item): ItemName {
    return itemName(item, this.knowledge);
  }

  /** Learn an item's type. Learning it by using it gives a little experience. */
  identify(item: Item, how: string, byUse = false): void {
    const type = typeKey(item);
    if (this.known.has(type)) return;
    this.known.add(type);
    this.record.identified.push(type);
    this.emit({ kind: 'identified', what: this.name(item).shown, how });
    if (byUse) this.gainExperience(PROSPECTOR.experience.identifyByUse, 'learning what something is');
  }

  isKnown(item: Item): boolean {
    return this.known.has(typeKey(item));
  }

  // ---- The end ----

  score(won: boolean): Score {
    const p = this.prospector;
    const depthPoints = PROSPECTOR.score.perLevel * p.deepest;
    let gems = 0;
    for (const it of p.bag) if (it.kind === 'gem') gems += ITEMS.gems[it.type].value * it.count;
    const amulet = won ? PROSPECTOR.score.amuletEscape : 0;
    return { deepest: p.deepest, depthPoints, gems, amulet, total: depthPoints + gems + amulet };
  }

  die(cause: string): void {
    if (this.ending) return;
    const full = `killed by ${cause} on level ${this.depth}`;
    this.emit({ kind: 'died', who: 'prospector', cause: full });
    this.ending = { how: 'died', cause: full, score: this.score(false) };
    this.record.levels.push({ depth: this.depth, turns: this.#turnOnLevel, healthOnLeaving: this.prospector.health });
    this.emit({ kind: 'ended', how: 'died', cause: full, score: this.ending.score });
  }

  win(): void {
    if (this.ending) return;
    const cause = 'escaped through the portal with the Amulet of Yoblled';
    this.ending = { how: 'won', cause, score: this.score(true) };
    this.record.levels.push({ depth: this.depth, turns: this.#turnOnLevel, healthOnLeaving: this.prospector.health });
    this.emit({ kind: 'ended', how: 'won', cause, score: this.ending.score });
  }

  /** Taking the amulet opens every iron door, wakes the guardians and wakes the portal. */
  takeAmulet(): void {
    if (this.amuletTaken) return;
    this.amuletTaken = true;
    const level = this.level;
    for (const at of level.every((sq) => sq === 'ironDoor')) level.setSquare(at, 'door');
    this.emit({ kind: 'effect', code: 'ironDoorsOpen' });
    for (const m of level.monsters) {
      if (m.alive && has(m, 'guardian')) {
        this.wake(m, 'the amulet was taken');
        m.noticed = true;
        m.lastSeen = { ...this.prospector.pos };
      }
    }
    this.emit({ kind: 'effect', code: 'portalAwake' });
  }

  emit(event: GameEvent): void {
    this.#events.push(event);
  }

  // ---- Setup ----

  #giveKit(): void {
    const p = this.prospector;
    for (const entry of PROSPECTOR.startingKit as {
      kind: string;
      id?: string;
      quality?: string;
      enchantment?: number;
      wielded?: boolean;
      worn?: boolean;
      known?: boolean;
      random?: boolean;
      count?: number;
    }[]) {
      if (entry.kind === 'weapon') {
        const w = this.factory.weapon(entry.id as 'pick', 1, {
          quality: entry.quality as 'plain',
          enchantment: entry.enchantment ?? 0,
          known: entry.known ?? true,
        });
        p.bag.push(w);
        if (entry.wielded) p.wielded = w.uid;
      } else if (entry.kind === 'armour') {
        const a = this.factory.armour(entry.id as 'light', { enchantment: entry.enchantment ?? 0, known: entry.known ?? true });
        p.bag.push(a);
        if (entry.worn) p.armour = a.uid;
      } else if (entry.kind === 'potion') {
        p.bag.push(this.factory.randomPotion(1));
      } else if (entry.kind === 'rock') {
        p.bag.push(this.factory.rock(entry.count ?? 1));
      }
    }
  }
}
