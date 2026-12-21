import browser from '../data/browser.json';
import type { Intent, Press } from '../input/gameInput';
import { aimAt, firstStep, knownWalkable } from '../play/paths';
import { FEEDBACK, before, cuesFor, healthLow } from '../play/feedback';
import { discoveryFor } from '../play/discovery';
import { NO_MOTION, motionFor } from '../play/motion';
import { haloLesson } from '../play/halos';
import { type BookTab, Noticed } from '../play/journal';
import { describeSquare } from '../play/screen';
import type { PlaySession, TurnResult } from '../play/session';
import type { Action, Aim } from '../rules/game/action';
import { inUse } from '../rules/game/actions';
import type { Item } from '../rules/game/items';
import { slotLetter } from '../rules/game/prospector';
import { DIRECTIONS, type Direction, STEP, add, directionTo, key, samePoint, stepsBetween, type Point } from '../rules/grid';
import { Book } from './book';
import { itemColour } from './colours';
import type { BarKey, Console } from './console';
import { icon, itemIcon } from './icons';
import { hereAction, hereStep } from './here';
import { ITEM_KEYS, type ItemKey, ItemKeys, LIST_KEYS, LIST_VERBS, itemsFor, useFor, type Use } from './itemKeys';
import type { Choice, Layer } from './overlays';
import { showHowToPlay, showOptions } from './screens';
import type { Options, Store } from './store';
import { WALK_MS } from './store';
import type { CardView } from './cardView';
import type { FeedbackView } from './feedbackView';
import { type MapView, reducedMotion } from './mapView';

/**
 * Playing a run in the browser. Taps, keys and console keys come here as
 * intents and presses, and become actions for the play session, so every
 * one is logged as the text command a player could type, and a browser
 * run can be replayed by the text interface.
 */

/** What the next tap on the map is for. */
type Mode =
  | { readonly kind: 'normal' }
  | { readonly kind: 'aim'; readonly verb: string; readonly down: boolean; readonly make: (aim: Aim) => Action; readonly key: BarKey | null }
  | { readonly kind: 'look'; readonly cursor: Point };

/** Steps a run or a walk goes at most, so each always ends. */
const MOST_RUN = browser.mostRunSteps;
const MOST_WALK = browser.mostWalkSteps;
/** How far the look cursor jumps on a run key or a held pad key. */
const LOOK_FAST = browser.look.fastStep;

export interface PlayParts {
  readonly view: MapView;
  readonly console: Console;
  readonly layer: Layer;
  readonly store: Store;
  /** Save new options and put them into effect. */
  readonly setOptions: (options: Options) => void;
  readonly prompt: HTMLElement;
  readonly hoverLine: HTMLElement;
  readonly foot: HTMLElement;
  /** Words, flashes and buzzes over the map as things happen. */
  readonly feedback: FeedbackView;
  /** The card that says what a turn found out. */
  readonly card: CardView;
  /** The map's frame, which pulses red when health is low. */
  readonly frameEl: HTMLElement;
  /** Redraw the score and depth in the frame. */
  readonly frame: (score: number, depth: number) => void;
}

export interface PlayHandlers {
  ended(): void;
  newRun(): void;
  title(): void;
  saveLog(): void;
}

export class Play {
  readonly session: PlaySession;
  readonly items = new ItemKeys();
  /** The halo colours the player has learned this run, by looking at a monster that wore one. */
  readonly halos = new Set<string>();
  /** What the player has looked at on the Character and Journal tabs, so new things can be marked. */
  readonly noticed = new Noticed();
  readonly #parts: PlayParts;
  readonly #book: Book;
  readonly #handlers: PlayHandlers;
  #mode: Mode = { kind: 'normal' };
  #walk: number | null = null;
  /** A walk or run is taking a step, so a slide must fit inside one walking step. */
  #stepping = false;
  /** When the last action happened, so a slide never outlasts the gap between actions. */
  #lastAct = 0;
  #hover: Point | null = null;
  #over = false;

  constructor(session: PlaySession, parts: PlayParts, handlers: PlayHandlers) {
    this.session = session;
    this.#parts = parts;
    this.#handlers = handlers;
    this.#book = new Book(parts.layer, this.noticed, () => parts.console.history, this.halos, () => parts.view.pictures);
    // What is known from the start, such as the scroll of identify, is not news.
    if (session.game.turn === 0) this.noticed.startOf(session.game);
  }

  get game() {
    return this.session.game;
  }

  get walking(): boolean {
    return this.#walk !== null;
  }

  /** Draw everything from the game as it stands. */
  draw(): void {
    const game = this.game;
    const p = this.#parts;
    const mode = this.#mode;
    const cursor = mode.kind === 'look' ? mode.cursor : null;
    const target = cursor ?? (mode.kind !== 'normal' ? this.#hover : null);
    p.view.draw(game, { hover: this.#hover, target, focus: cursor });
    p.console.update(game, this.items, this.noticed.any(game));
    p.console.setHere(this.#middleKey());
    // The full score, unknown gems and all: a sharp player can tell a gem by how much the score jumps.
    p.frame(game.ending?.score.total ?? game.score(false).total, game.depth);
    // The seed is in Options, so it is there when wanted but not on screen all the time.
    p.foot.textContent = `TURN ${game.turn}`;
    p.frameEl.classList.toggle('low', healthLow(game));
    const described = cursor ?? this.#hover;
    p.hoverLine.textContent = described ? describeSquare(game, described).replace(/^\d+ \d+: /, '') : '';
  }

  /** What the middle pad key shows: looking, aiming down, or what suits the square. */
  #middleKey(): { icon: string; label: string } {
    const mode = this.#mode;
    if (mode.kind === 'look') return { icon: 'look', label: 'Look here' };
    if (mode.kind === 'aim') return mode.down ? { icon: 'aimDown', label: `${mode.verb} down` } : { icon: 'cancel', label: 'Cancel' };
    return hereAction(this.game);
  }

  /** The middle key's own action: pick up, take the stairs, read an obelisk or search. */
  doHere(): void {
    const here = hereAction(this.game);
    const action = hereStep(here);
    if (action) this.act(action);
    else this.pickUp();
  }

  /** Do one action, as a tap or key asks. */
  act(action: Action): TurnResult | null {
    if (this.#over) return null;
    // A new action puts away the last discovery card.
    this.#parts.card.hide();
    const was = before(this.game);
    return this.#after(this.session.act(action), was);
  }

  /** Run one text command, such as a look. */
  command(line: string): TurnResult | null {
    if (this.#over) return null;
    this.#parts.card.hide();
    const was = before(this.game);
    return this.#after(this.session.run(line), was);
  }

  #after(result: TurnResult, was: ReturnType<typeof before>): TurnResult {
    if (result.ok) this.#parts.store.addCommand(result.command);
    this.#parts.console.say(result.messages);
    // A change made in the bag, such as wielding, keeps the screen open: it shows the new state and what the turn said.
    this.#book.refresh(result.messages);
    // Creatures slide to their new squares, and the words and lunges follow once they arrive.
    const motion = motionFor(this.game, result.events, was);
    const moved = motion.ways.size > 0 || motion.fades.size > 0;
    // A slide never outlasts the time since the last action, so held keys and walks keep up.
    const now = performance.now();
    const since = now - this.#lastAct;
    this.#lastAct = now;
    const pace = this.#stepping ? WALK_MS[this.#parts.store.options().walkSpeed] : FEEDBACK.slideMs;
    const ms = moved && !reducedMotion() ? Math.min(FEEDBACK.slideMs, pace, since) : 0;
    // Always set, so a turn with no motion ends the last turn's slide at once.
    this.#parts.view.slide(ms > 0 ? motion : NO_MOTION, ms);
    this.draw();
    const cues = cuesFor(this.game, result.events, was);
    const vibrate = this.#parts.store.options().vibrate;
    if (ms > 0) window.setTimeout(() => this.#parts.feedback.play(cues, vibrate), ms);
    else this.#parts.feedback.play(cues, vibrate);
    // The card tells only what the prospector's own action did, not what monsters did after it.
    const found = discoveryFor(this.game, result.events.slice(0, this.game.actionEvents), was);
    if (found && !this.game.ending) this.#parts.card.show(found, this.game, (uid) => this.openBook('bag', uid, true));
    if (this.game.ending && !this.#over) {
      this.#over = true;
      // Forget the kept run at once, so a reload cannot carry on a run that is over.
      this.#parts.store.endRun();
      this.stopWalk();
      this.#setMode({ kind: 'normal' });
      this.#book.close();
      this.#parts.frameEl.classList.remove('low');
      this.#handlers.ended();
    }
    return result;
  }

  stopWalk(): void {
    if (this.#walk !== null) window.clearTimeout(this.#walk);
    this.#walk = null;
  }

  dispose(): void {
    this.stopWalk();
    this.#parts.card.hide();
    this.#parts.view.slide(NO_MOTION, 0);
    this.#parts.frameEl.classList.remove('low');
    this.#parts.prompt.hidden = true;
    this.#parts.console.setActive(null);
  }

  // ---- Intents from keys ----

  intent(intent: Intent): void {
    if (this.#over) return;
    const mode = this.#mode;
    if (intent.kind === 'cancel') {
      this.stopWalk();
      this.#setMode({ kind: 'normal' });
      return;
    }
    // Enter does just what the middle pad key does, in every mode.
    if (intent.kind === 'confirm') {
      this.pad(null, false);
      return;
    }
    if (mode.kind === 'aim' && intent.kind === 'move') {
      this.#aim(intent.direction);
      return;
    }
    if (mode.kind === 'aim' && intent.kind === 'wait' && mode.down) {
      this.#aim('down');
      return;
    }
    if (mode.kind === 'look') {
      switch (intent.kind) {
        case 'move':
          this.#moveCursor(intent.direction, intent.run ? LOOK_FAST : 1);
          return;
        case 'wait':
          this.#optionsAtCursor(mode.cursor);
          return;
        case 'look':
          this.#setMode({ kind: 'normal' });
          return;
      }
    }
    if (mode.kind !== 'normal') this.#setMode({ kind: 'normal' });
    switch (intent.kind) {
      case 'move':
        if (intent.run) this.run(intent.direction);
        else this.step(intent.direction);
        return;
      case 'wait':
        this.act({ kind: 'wait' });
        return;
      case 'rest':
        this.act({ kind: 'rest' });
        return;
      case 'pickUp':
        this.pickUp();
        return;
      case 'use':
        this.#chooseFrom('Use which?', this.game.prospector.bag.filter((i) => ['potion', 'scroll', 'wand', 'ring'].includes(i.kind)), (it) =>
          this.useItem(it.kind as ItemKey, it),
        );
        return;
      case 'wieldWear':
        this.#chooseFrom('Wield or wear which?', this.game.prospector.bag.filter((i) => ['weapon', 'armour', 'shield'].includes(i.kind) && !inUse(this.game, i)), (it) =>
          this.useItem(it.kind === 'weapon' ? 'weapon' : 'armour', it),
        );
        return;
      case 'takeOff': {
        const p = this.game.prospector;
        this.#chooseFrom('Take off which?', p.bag.filter((i) => i.uid === p.armour || i.uid === p.shield || p.rings.includes(i.uid)), (it) =>
          this.useItem(it.kind === 'ring' ? 'ring' : 'armour', it),
        );
        return;
      }
      case 'drop':
        this.#chooseFrom('Drop which?', this.game.prospector.bag.filter((i) => !inUse(this.game, i)), (it) => this.act({ kind: 'drop', item: it.uid }));
        return;
      case 'throw':
        this.bar('throw', false);
        return;
      case 'fire':
        this.bar('fire', false);
        return;
      case 'name': {
        const unknown = this.game.prospector.bag.filter((i) => ['potion', 'scroll', 'wand', 'ring'].includes(i.kind) && !this.game.isKnown(i));
        this.#chooseFrom('Name which?', unknown, (it) => this.openBook('bag', it.uid, true));
        return;
      }
      case 'bag':
        this.openBook('bag');
        return;
      case 'down':
        this.act({ kind: 'descend' });
        return;
      case 'up':
        this.act({ kind: 'climb' });
        return;
      case 'look':
        this.#startLook();
        return;
      case 'skills':
        this.openBook('character');
        return;
      case 'journal':
        this.openBook('journal');
        return;
      case 'history':
        this.openBook('messages');
        return;
      case 'newGame':
        this.#confirmNewRun();
        return;
      case 'zoomIn':
      case 'zoomOut':
        this.#parts.view.zoom(intent.kind === 'zoomIn' ? 1.25 : 0.8);
        this.draw();
        return;
    }
  }

  // ---- Presses on the map ----

  press(press: Press): void {
    if (this.#over) return;
    const at = this.#parts.view.squareAt(press.x, press.y, this.game.level);
    if (!at) return;
    this.stopWalk();
    const mode = this.#mode;
    if (mode.kind === 'aim') {
      const pos = this.game.prospector.pos;
      if (samePoint(at, pos)) {
        if (mode.down) this.#aim('down');
        return;
      }
      this.#aim(aimAt(pos, at)!);
      return;
    }
    if (mode.kind === 'look') {
      this.#setMode({ kind: 'normal' });
      this.#look(at);
      return;
    }
    if (press.long) this.squareOptions(at, press);
    else this.tap(at);
  }

  hover(page: { x: number; y: number } | null): void {
    const at = page ? this.#parts.view.squareAt(page.x, page.y, this.game.level) : null;
    if (at === this.#hover || (at && this.#hover && samePoint(at, this.#hover))) return;
    this.#hover = at;
    this.draw();
  }

  /** A tap on a square: step, attack, walk, or act on the prospector's own square. */
  tap(at: Point): void {
    const game = this.game;
    const level = game.level;
    const pos = game.prospector.pos;
    if (samePoint(at, pos)) {
      this.doHere();
      return;
    }
    const direction = directionTo(pos, at);
    if (direction) {
      // Only a square the prospector has seen counts as an obelisk or a well.
      const square = level.seen.has(key(at)) ? level.square(at) : 'floor';
      if (square === 'obelisk') this.act({ kind: 'readObelisk' });
      else if (square === 'well') this.act({ kind: 'drinkWell' });
      else this.step(direction);
      return;
    }
    this.walkTo(at);
  }

  /** Walk to a square by the known way, a step at a time, stopping if a monster comes into view. */
  walkTo(goal: Point): void {
    this.stopWalk();
    const game = this.game;
    const k = key(goal);
    const m = game.level.monsterAt(goal);
    const monster = m !== undefined && game.sees(m);
    if (!game.level.seen.has(k) || (!monster && !knownWalkable(game, goal))) {
      this.#parts.console.say([{ text: 'You know no way there.', tone: 'plain' }]);
      return;
    }
    const goals = new Set([k]);
    let steps = 0;
    const start = { ...game.prospector.pos };
    // Each step says whether the walk goes on. Where it stops, autopickup may pick up.
    const go = (): boolean => {
      if (this.#over || steps++ >= MOST_WALK) return false;
      const pos = game.prospector.pos;
      if (samePoint(pos, goal)) return false;
      // Walking up to a monster stops beside it: the attack is the player's choice.
      if (monster && stepsBetween(pos, goal) <= 1) return false;
      const direction = firstStep(game, goals, undefined, true);
      if (!direction) {
        this.#parts.console.say([{ text: 'You know no way there.', tone: 'plain' }]);
        return false;
      }
      const before = this.session.monstersInSight();
      this.#stepping = true;
      const result = this.act({ kind: 'move', direction });
      this.#stepping = false;
      if (!result || this.session.interruption(result, before)) return false;
      // A step that went nowhere, as when held or swallowed, ends the walk.
      if (samePoint(game.prospector.pos, pos)) return false;
      return true;
    };
    const step = (): void => {
      this.#walk = null;
      if (go()) this.#walk = window.setTimeout(step, WALK_MS[this.#parts.store.options().walkSpeed]);
      else this.#autopickup(start);
    };
    step();
  }

  /** Run in a direction until something needs a look. */
  run(direction: Direction): void {
    this.stopWalk();
    const game = this.game;
    let steps = 0;
    const start = { ...game.prospector.pos };
    const go = (): boolean => {
      if (this.#over || steps++ >= MOST_RUN) return false;
      const next = add(game.prospector.pos, STEP[direction]);
      if (!knownWalkable(game, next) && steps > 1) return false;
      const before = this.session.monstersInSight();
      const from = game.prospector.pos;
      this.#stepping = true;
      const result = this.act({ kind: 'move', direction });
      this.#stepping = false;
      if (!result || this.session.interruption(result, before)) return false;
      const pos = game.prospector.pos;
      if (samePoint(pos, from)) return false;
      // Stop on anything worth a look: things on the floor, a doorway, stairs.
      const square = game.level.square(pos);
      return !(game.level.itemsAt(pos).length > 0 || (square !== 'floor' && square !== 'corridor'));
    };
    const step = (): void => {
      this.#walk = null;
      if (go()) this.#walk = window.setTimeout(step, WALK_MS[this.#parts.store.options().walkSpeed]);
      else this.#autopickup(start);
    };
    step();
  }

  /** One step, or an attack if a monster is in the way. A step that lands is a stop, so autopickup may pick up. */
  step(direction: Direction): void {
    const from = { ...this.game.prospector.pos };
    this.act({ kind: 'move', direction });
    this.#autopickup(from);
  }

  /**
   * With autopickup on, pick up what lies where the prospector has stopped,
   * if they moved: everything but what they dropped themselves.
   */
  #autopickup(from: Point): void {
    const game = this.game;
    const pos = game.prospector.pos;
    if (this.#over || !this.#parts.store.options().autopickup || samePoint(pos, from)) return;
    if (game.prospector.conditions.levitating > 0) return;
    if (game.level.itemsAt(pos).some((it) => !it.dropped)) this.act({ kind: 'pickUp', auto: true });
  }

  pickUp(): void {
    const here = this.game.level.itemsAt(this.game.prospector.pos);
    if (here.length <= 1) {
      this.act({ kind: 'pickUp' });
      return;
    }
    const choices: Choice[] = [
      { label: 'Everything', pick: () => this.act({ kind: 'pickUp' }) },
      ...here.map((it) => ({ label: this.game.name(it).shown, icon: icon(itemIcon(it.kind, it.type), itemColour(it, this.game)), pick: () => this.act({ kind: 'pickUp', item: it.uid }) })),
    ];
    this.#parts.layer.list('Pick up what?', choices, this.#parts.view.pageOf(this.game.prospector.pos));
  }

  /** The choices for a held square: look, walk, throw, zap; or, on the prospector, what can be done here. */
  squareOptions(at: Point, near: { x: number; y: number }): void {
    const game = this.game;
    const pos = game.prospector.pos;
    const choices: Choice[] = [];
    if (samePoint(at, pos)) {
      const level = game.level;
      if (level.itemsAt(pos).length > 0) choices.push({ label: 'Pick up', pick: () => this.pickUp() });
      if (level.square(pos) === 'stairsDown') choices.push({ label: 'Go down the stairs', pick: () => this.act({ kind: 'descend' }) });
      if (level.square(pos) === 'stairsUp') choices.push({ label: 'Go up the stairs', pick: () => this.act({ kind: 'climb' }) });
      for (const d of DIRECTIONS) {
        const next = add(pos, STEP[d]);
        if (!level.seen.has(key(next))) continue;
        const square = level.square(next);
        if (square === 'well') choices.push({ label: 'Drink from the well', pick: () => this.act({ kind: 'drinkWell' }) });
        if (square === 'obelisk') choices.push({ label: 'Read the obelisk', pick: () => this.act({ kind: 'readObelisk' }) });
      }
      const risk = game.restRisk();
      choices.push({ label: 'Rest', note: risk.word === 'safe' ? 'Safe' : risk.word === 'risky' ? 'Risky' : 'Very risky', pick: () => this.act({ kind: 'rest' }) });
      choices.push({ label: 'Search', pick: () => this.act({ kind: 'wait' }) });
      const wand = this.items.shown('wand', game);
      if (wand) choices.push({ label: 'Zap down', icon: icon('wand', itemColour(wand, game)), pick: () => this.#useAt(wand, 'wand', 'down') });
      this.#parts.layer.list('Here', choices, near);
      return;
    }
    const title = describeSquare(game, at).replace(/^\d+ \d+: /, '') || 'Unknown';
    choices.push({ label: 'Look', pick: () => this.#look(at) });
    choices.push({ label: 'Walk here', pick: () => this.walkTo(at) });
    for (const [k, word] of [['throw', 'Throw here'], ['fire', 'Fire here'], ['wand', 'Zap here']] as const) {
      const it = this.items.shown(k, game);
      if (it) choices.push({ label: word, icon: icon(itemIcon(it.kind, it.type), itemColour(it, game)), note: game.name(it).shown, pick: () => this.#useAt(it, k, aimAt(pos, at)!) });
    }
    this.#parts.layer.list(title.length > 60 ? `${title.slice(0, 57)}...` : title, choices, near);
  }

  // ---- The console ----

  bar(id: BarKey, long: boolean): void {
    if (this.#over) return;
    this.stopWalk();
    if ((ITEM_KEYS as readonly string[]).includes(id)) {
      this.#itemKey(id as ItemKey, long);
      return;
    }
    const looking = this.#mode.kind === 'look';
    this.#setMode({ kind: 'normal' });
    switch (id) {
      case 'bag':
        this.openBook('bag');
        return;
      case 'look':
        // The look key starts looking, and a second press stops.
        if (!looking) this.#startLook();
        return;
      case 'rest':
        this.act({ kind: 'rest' });
        return;
      case 'menu':
        this.menu();
        return;
    }
  }

  pad(direction: Direction | null, long: boolean): void {
    if (this.#over) return;
    const mode = this.#mode;
    if (direction === null) {
      if (mode.kind === 'look') {
        if (long) this.#optionsAtCursor(mode.cursor);
        else this.#look(mode.cursor);
        return;
      }
      if (long) {
        this.stopWalk();
        this.#setMode({ kind: 'normal' });
        this.squareOptions(this.game.prospector.pos, this.#parts.view.pageOf(this.game.prospector.pos));
        return;
      }
      if (mode.kind === 'aim') {
        // While aiming, the middle key aims down if it can, and otherwise cancels.
        if (mode.down) this.#aim('down');
        else this.#setMode({ kind: 'normal' });
        return;
      }
      this.stopWalk();
      this.#setMode({ kind: 'normal' });
      this.doHere();
      return;
    }
    this.intent({ kind: 'move', direction, run: long });
  }

  // ---- Looking ----

  #startLook(): void {
    this.stopWalk();
    this.#setMode({ kind: 'look', cursor: { ...this.game.prospector.pos } });
  }

  #moveCursor(direction: Direction, by: number): void {
    const mode = this.#mode;
    if (mode.kind !== 'look') return;
    let cursor = mode.cursor;
    for (let i = 0; i < by; i++) {
      const next = add(cursor, STEP[direction]);
      if (!this.game.level.inside(next)) break;
      cursor = next;
    }
    this.#setMode({ kind: 'look', cursor });
  }

  /** The choices for the cursor's square, such as walk or throw there. Looking stops, as the choice is about to act. */
  #optionsAtCursor(cursor: Point): void {
    const near = this.#parts.view.pageOf(cursor);
    this.#setMode({ kind: 'normal' });
    this.squareOptions(cursor, near);
  }

  /**
   * Look at a square, and say what is there in the log. Looking carries on.
   * The look names a monster's conditions; the first time a halo colour is
   * seen, it also says what the colour means.
   */
  #look(at: Point): void {
    const m = this.game.level.monsterAt(at);
    const lesson = m && this.game.sees(m) ? haloLesson(m, this.halos) : null;
    this.command(`look ${at.x} ${at.y}`);
    if (lesson) this.#parts.console.say([{ text: lesson, tone: 'found' }]);
  }

  #itemKey(k: ItemKey, long: boolean): void {
    const game = this.game;
    const all = itemsFor(k, game);
    // Potions, scrolls and wands always list what is carried: a tap on one uses it, and the list goes.
    if (LIST_KEYS.includes(k)) {
      const verb = LIST_VERBS[k];
      if (all.length === 0) {
        this.#parts.console.say([{ text: `You have no ${k}.`, tone: 'plain' }]);
        return;
      }
      this.#chooseFrom(`${verb} which?`, all, (it) => this.useItem(k, it), this.#keyPlace(k));
      return;
    }
    if (long) {
      this.#chooseFrom(`${k.charAt(0).toUpperCase()}${k.slice(1)} which?`, all, (it) => this.useItem(k, it), this.#keyPlace(k));
      return;
    }
    const shown = this.items.shown(k, game);
    if (!shown) {
      const why = k === 'fire' ? 'You have nothing to fire. Wield a sling or a bow, and carry shot, rocks or arrows.' : `You have no ${k === 'throw' ? 'thing to throw' : k}.`;
      this.#parts.console.say([{ text: why, tone: 'plain' }]);
      return;
    }
    this.useItem(k, shown);
  }

  /** Use an item by a key's rules, and show it on that key from now on. */
  useItem(k: ItemKey, it: Item): void {
    this.items.remember(k, it.uid);
    this.#use(useFor(k, it, this.game), k);
  }

  #use(use: Use, k: BarKey | null): void {
    switch (use.kind) {
      case 'now':
        this.#setMode({ kind: 'normal' });
        this.act(use.action);
        return;
      case 'aim':
        this.#setMode({ kind: 'aim', verb: use.verb, down: use.down, make: use.make, key: k });
        return;
      case 'pick':
        this.#chooseFrom(use.title, use.choices, (it) => this.act(use.make(it.uid)));
        return;
    }
  }

  #useAt(it: Item, k: ItemKey, aim: Aim): void {
    this.items.remember(k, it.uid);
    const use = useFor(k, it, this.game);
    if (use.kind === 'aim') this.act(use.make(aim));
    else this.#use(use, k);
  }

  #aim(aim: Aim): void {
    const mode = this.#mode;
    if (mode.kind !== 'aim') return;
    this.#setMode({ kind: 'normal' });
    this.act(mode.make(aim));
  }

  #setMode(mode: Mode): void {
    this.#mode = mode;
    const prompt = this.#parts.prompt;
    if (mode.kind === 'aim') {
      prompt.textContent = `${mode.verb} where? Tap a square or a direction${mode.down ? ', or yourself for down' : ''}. Esc to cancel.`;
      prompt.hidden = false;
      this.#parts.console.setActive(mode.key);
    } else if (mode.kind === 'look') {
      prompt.textContent = 'Look: move with the pad. The middle key looks; hold it for more. Esc to stop.';
      prompt.hidden = false;
      this.#parts.console.setActive('look');
    } else {
      prompt.hidden = true;
      this.#parts.console.setActive(null);
    }
    this.draw();
  }

  #keyPlace(k: BarKey): { x: number; y: number } | undefined {
    const el = document.querySelector<HTMLElement>(`#actions [data-key="${k}"]`);
    if (!el) return undefined;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top };
  }

  #chooseFrom(title: string, items: readonly Item[], pick: (it: Item) => void, near?: { x: number; y: number }, onClose?: () => void): void {
    const game = this.game;
    if (items.length === 0) {
      this.#parts.console.say([{ text: 'You have nothing for that.', tone: 'plain' }]);
      return;
    }
    const choices: Choice[] = items.map((it) => ({
      label: game.name(it).shown,
      letter: slotLetter(game.prospector.bag.indexOf(it)),
      icon: icon(itemIcon(it.kind, it.type), itemColour(it, game)),
      ...(inUse(game, it) ? { note: 'in use' } : {}),
      pick: () => pick(it),
    }));
    this.#parts.layer.list(title, choices, near, onClose);
  }

  /** Open the Bag, Character, Journal or Messages tab. In the bag, an item can be chosen, and naming started for it. */
  openBook(tab: BookTab, uid?: number, naming = false): void {
    if (this.#over) return;
    this.stopWalk();
    this.#book.show(
      tab,
      this.game,
      {
        use: (it, b) => {
          if (b.special === 'drop') this.act({ kind: 'drop', item: it.uid });
          else if (b.key) {
            const use = useFor(b.key, it, this.game);
            if (use.kind === 'pick') {
              // A scroll of identify asks which item; the bag comes back once it is chosen.
              this.items.remember(b.key, it.uid);
              let picked = false;
              this.#chooseFrom(
                use.title,
                use.choices,
                (target) => {
                  picked = true;
                  this.act(use.make(target.uid));
                  this.openBook('bag', target.uid);
                },
                undefined,
                () => {
                  // Cancelled: the bag comes back as it was.
                  if (!picked) this.openBook('bag', it.uid);
                },
              );
            } else this.useItem(b.key, it);
          }
          else if (b.action) this.act(b.action);
        },
        name: (it, name) => this.act({ kind: 'call', item: it.uid, name }),
      },
      uid,
      naming,
    );
    // Looking at a tab marks its news seen, so the strip's mark may go.
    this.draw();
  }

  menu(): void {
    const layer = this.#parts.layer;
    const choices: Choice[] = [
      { label: 'Character', letter: 'K', pick: () => this.openBook('character') },
      { label: 'Journal', letter: 'J', pick: () => this.openBook('journal') },
      { label: 'Message history', pick: () => this.openBook('messages') },
      { label: 'Zoom in', letter: '+', pick: () => this.intent({ kind: 'zoomIn' }) },
      { label: 'Zoom out', letter: '-', pick: () => this.intent({ kind: 'zoomOut' }) },
      { label: 'How to play', pick: () => showHowToPlay(layer) },
      {
        label: 'Options',
        pick: () => showOptions(layer, () => this.#parts.store.options(), this.#parts.setOptions, this.game.seed),
      },
      { label: 'Save run log', pick: () => this.#handlers.saveLog() },
      { label: 'New run', letter: 'N', pick: () => this.#confirmNewRun() },
      { label: 'Title screen', pick: () => this.#handlers.title() },
    ];
    layer.list('Menu', choices, this.#keyPlace('menu'));
  }

  #confirmNewRun(): void {
    this.#parts.layer.list('Start a new run? This one ends.', [
      { label: 'Yes, start again', pick: () => this.#handlers.newRun() },
      { label: 'No, keep playing', pick: () => {} },
    ]);
  }
}
