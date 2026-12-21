import type { Roll } from '../rules/game/combat';
import { shownHealth } from '../rules/game/creature';
import type { BlockReason, ConditionName, GameEvent, Who } from '../rules/game/events';
import type { Game } from '../rules/game/game';
import type { Monster } from '../rules/game/monster';

/**
 * Turns the rules engine's events into the message log's words, with every
 * roll shown. The engine never writes words itself, so the wording can
 * change here without touching the rules.
 *
 * Only what the prospector could know is told. Monsters out of sight are
 * "something", and what they do away from the prospector is not told.
 */

const BLOCKED: Readonly<Record<BlockReason, string>> = {
  wall: 'Something solid is in the way.',
  doorway: 'You cannot go diagonally through a doorway.',
  monster: 'Something is in the way.',
  held: 'You are held fast and cannot get free.',
  pit: 'You try to climb out of the pit.',
  swallowed: 'You cannot do that from inside.',
  bagFull: 'Your bag is full.',
  nothingHere: 'There is nothing there.',
  notHere: 'You cannot do that here.',
  cursed: 'It is cursed and will not come off.',
  twoHanded: 'Your weapon needs both hands.',
  noAmmo: 'You have nothing to fire.',
  outOfRange: 'That is out of range.',
  levitating: 'You are floating and cannot reach.',
  sealed: 'The way up is sealed. There is no going home without the amulet.',
  cannotDig: 'You cannot dig there.',
  alreadyRead: 'You have already read this obelisk.',
  dry: 'The well is dry.',
  noItem: 'You have no such item.',
  notHurt: 'You are not hurt, so there is no need to rest.',
  gateDown: 'The portcullis is down.',
  gateBlocked: 'Something stands under the gate, so it will not come down.',
  monsterInView: 'You cannot rest with a monster in view.',
  cannot: 'You cannot do that.',
};

const CONDITION: Readonly<Record<ConditionName, string>> = {
  asleep: 'asleep',
  paralysed: 'paralysed',
  stunned: 'stunned',
  confused: 'confused',
  blind: 'blind',
  hallucinating: 'seeing things',
  fleeing: 'fleeing',
  levitating: 'floating',
  held: 'held',
  swallowed: 'swallowed',
  inPit: 'stuck in a pit',
  bleeding: 'bleeding',
  poisoned: 'poisoned',
  slowed: 'slowed',
  hasted: 'fast',
  nightSight: 'able to see in the dark',
};

/** Words for the effects that have no event of their own. Missing codes are shown by name. */
const EFFECT: Readonly<Record<string, (detail: string, value: string) => string>> = {
  alarm: () => 'An alarm rings out!',
  amnesia: () => 'Your memory of this level fades.',
  arrowBroke: () => 'The arrow breaks.',
  breath: (detail) => `A blast of ${detail}!`,
  cursesLifted: () => 'You feel as if someone is watching over you.',
  destroyed: (detail) => `${capital(detail)} is destroyed.`,
  detectGems: (_, value) => `You sense ${value} stones on this level.`,
  detectMonsters: (_, value) => `You sense ${value} monsters on this level.`,
  enchanted: (detail) => `${capital(detail)} glows blue.`,
  getsUp: () => 'It gets back up!',
  ironDoorsOpen: () => 'Somewhere, iron doors grind open.',
  lit: () => 'The room fills with light.',
  mapped: () => 'A map of the level forms in your mind.',
  maxHealthUp: () => 'You feel healthier than ever.',
  memoryDrained: () => 'You feel your skills slip away.',
  misfire: () => 'The shot misfires.',
  monsterFaster: () => 'It speeds up.',
  poisonResisted: () => 'You shrug off the poison.',
  portalAwake: () => 'The portal hums into life.',
  recharged: (detail) => `${capital(detail)} is recharged.`,
  scrollsBurnt: (_, value) => `${value} of your scrolls burn up!`,
  shattered: (detail) => `${capital(detail)} shatters.`,
  wandCrumbles: (detail) => `${capital(detail)} crumbles to dust.`,
  wandExploded: (detail) => `${capital(detail)} explodes!`,
  web: () => 'A web is spun.',
  rusted: (detail) => `${capital(detail)} rusts.`,
  corroded: (detail) => `${capital(detail)} corrodes.`,
  honing: (detail, value) => `${capital(detail)} is sharper (sharpness ${value}).`,
  balancing: (detail, value) => `${capital(detail)} is better balanced (balance ${value}).`,
};

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function one(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** A roll as the log shows it: the dice, then the total. A side that rolls nothing shows only its total. */
export function rollText(name: string, r: Roll): string {
  if (r.dice.length === 0) return `${name} ${one(r.total)} (no roll)`;
  const dice = r.dice.join('+');
  const notes = [r.fumble ? 'fumble' : '', r.openEnded ? 'open-ended' : ''].filter(Boolean).join(', ');
  return `${name} d100 ${dice} → ${one(r.total)}${notes ? ` (${notes})` : ''}`;
}

/** How a message reads: good news, bad news, a discovery, or plain. */
export type Tone = 'good' | 'bad' | 'found' | 'plain';

export interface Message {
  readonly text: string;
  readonly tone: Tone;
}

/** The tone of an event's message. */
export function toneOf(e: GameEvent): Tone {
  switch (e.kind) {
    case 'attacked':
      if (e.attacker === 'prospector') return e.exchange.hit && !e.exchange.selfHit ? 'good' : 'plain';
      return e.exchange.hit ? 'bad' : 'plain';
    case 'damaged':
    case 'died':
    case 'ended':
      return e.kind === 'ended' ? (e.how === 'won' ? 'good' : 'bad') : e.who === 'prospector' ? 'bad' : 'good';
    case 'condition':
    case 'stolen':
    case 'trapSprung':
    case 'snored':
    case 'cursedStuck':
      return 'bad';
    case 'levelledUp':
    case 'skillImproved':
    case 'statChanged':
    case 'healed':
    case 'wellDrunk':
    case 'rested':
    case 'newDeepest':
    case 'experience':
      return 'good';
    case 'pickedUp':
    case 'identified':
    case 'gemSorted':
    case 'trapFound':
    case 'secretDoorFound':
    case 'obeliskRead':
    case 'appeared':
    case 'noticed':
    case 'digging':
      return 'found';
    default:
      return 'plain';
  }
}

/** Writes a turn's events as lines for the message log. */
export class MessageWriter {
  readonly #game: Game;
  /** Monsters that fought the prospector this turn: what happens to them is told even out of sight. */
  #involved = new Set<string>();
  /** Each monster's name, and whether it was in sight, before the turn: one killed this turn is gone from the level. */
  #before = new Map<string, { readonly name: string; readonly seen: boolean }>();

  constructor(game: Game) {
    this.#game = game;
  }

  /** Note who is in sight before an action, so the messages can name a monster that dies during it. */
  noteBefore(): void {
    this.#before = new Map();
    for (const m of this.#game.level.monsters) this.#before.set(m.id, { name: m.def.name, seen: m.alive && this.#game.sees(m) });
  }

  describe(events: readonly GameEvent[]): string[] {
    return this.describeWithTone(events).map((m) => m.text);
  }

  /** The messages with a tone each, so the message log can colour them. */
  describeWithTone(events: readonly GameEvent[]): Message[] {
    this.#involved = new Set();
    for (const e of events) {
      if (e.kind === 'attacked' && (e.attacker === 'prospector' || e.defender === 'prospector')) {
        this.#involved.add(e.attacker);
        this.#involved.add(e.defender);
      }
    }
    const lines: Message[] = [];
    for (const e of events) {
      const text = this.#line(e);
      if (text) lines.push({ text, tone: toneOf(e) });
    }
    return lines;
  }

  #monster(who: Who): Monster | undefined {
    return this.#game.level.monsters.find((m) => m.id === who);
  }

  /** Whether the prospector knows about what a creature does. */
  #told(who: Who): boolean {
    return who === 'prospector' || this.#involved.has(who) || this.#inSight(who);
  }

  /** Whether a monster is in sight now, or was before the turn. */
  #inSight(who: Who): boolean {
    const m = this.#monster(who);
    return (m !== undefined && m.alive && this.#game.sees(m)) || this.#before.get(who)?.seen === true;
  }

  /** A creature's name in a sentence: "you", "the goblin", or "something" if unseen. */
  #name(who: Who): string {
    if (who === 'prospector') return 'you';
    if (!this.#inSight(who)) return 'something';
    return `the ${this.#monster(who)?.def.name ?? this.#before.get(who)?.name ?? 'something'}`;
  }

  #line(e: GameEvent): string | null {
    switch (e.kind) {
      case 'started':
        return `A new run, seed ${e.seed}. You go down the stairs into the dark.`;
      case 'moved':
        return null;
      case 'blocked':
        return BLOCKED[e.why];
      case 'attacked': {
        const attacker = this.#name(e.attacker);
        const defender = this.#name(e.defender);
        const x = e.exchange;
        const verb = x.selfHit ? 'fumbles and hits' : x.hit ? 'hits' : 'misses';
        const subject = capital(attacker);
        const action = e.attacker === 'prospector' ? (x.selfHit ? 'fumble and hit yourself' : x.hit ? 'hit' : 'miss') : verb;
        const target = x.selfHit ? (e.attacker === 'prospector' ? '' : ' itself') : ` ${defender}`;
        const how = e.ranged ? ` with ${e.with}` : '';
        const unseen = e.unseen ? ' An unseen attack.' : '';
        const crit = x.critical ? ` A ${x.critical} critical!` : '';
        const rolls = `[${rollText('attack', x.attack)}; ${rollText('defence', x.defence)}; margin ${one(x.margin)}]`;
        return `${subject} ${action}${target}${how}.${unseen}${crit} ${rolls}`;
      }
      case 'damaged': {
        if (e.who === 'prospector') return `You take ${one(e.amount)} damage from ${e.cause}. Health ${shownHealth(e.health)}.`;
        if (!this.#told(e.who)) return null;
        return `${capital(this.#name(e.who))} takes ${one(e.amount)} damage.`;
      }
      case 'healed':
        if (e.who === 'prospector') return `You heal ${one(e.amount)} from ${e.cause}. Health ${shownHealth(e.health)}.`;
        return this.#told(e.who) ? `${capital(this.#name(e.who))} looks healthier.` : null;
      case 'shieldBlocked':
        return e.who === 'prospector' ? `Your shield takes the blow (${e.chance}% chance).` : `${capital(this.#name(e.who))} blocks with a shield.`;
      case 'condition': {
        if (!this.#told(e.who)) return null;
        const turns = e.turns > 0 ? ` for ${e.turns} turns` : '';
        return e.who === 'prospector'
          ? `You are ${CONDITION[e.condition]}${turns}, from ${e.cause}.`
          : `${capital(this.#name(e.who))} is ${CONDITION[e.condition]}${turns}.`;
      }
      case 'recovered':
        if (!this.#told(e.who)) return null;
        return e.who === 'prospector' ? `You are no longer ${CONDITION[e.condition]}.` : `${capital(this.#name(e.who))} is no longer ${CONDITION[e.condition]}.`;
      case 'knockedBack':
        return this.#told(e.who) ? `${capital(this.#name(e.who))} ${e.who === 'prospector' ? 'are' : 'is'} knocked back.` : null;
      case 'died':
        if (e.who === 'prospector') return `You die: ${e.cause}.`;
        return this.#told(e.who) ? `${capital(this.#name(e.who))} dies.` : null;
      case 'woke':
        if (e.who === 'prospector') return 'You wake up.';
        return this.#told(e.who) ? `${capital(this.#name(e.who))} wakes up.` : null;
      case 'noticed':
        return this.#told(e.who) ? `${capital(this.#name(e.who))} notices you.` : null;
      case 'digging':
        return this.#told(e.who) ? `${capital(this.#name(e.who))} starts digging.` : null;
      case 'fled':
        return this.#told(e.who) ? `${capital(this.#name(e.who))} turns to flee.` : null;
      case 'appeared': {
        if (!this.#told(e.who)) return null;
        const why = { summoned: 'is summoned', arrived: 'arrives', spread: 'spreads', split: 'splits in two', revealed: 'was hiding here' }[e.why];
        return `${capital(this.#name(e.who))} ${why}!`;
      }
      case 'teleported':
        return e.who === 'prospector' ? 'You feel yourself pulled elsewhere.' : this.#told(e.who) ? `${capital(this.#name(e.who))} vanishes.` : null;
      case 'pickedUp':
        return `${e.letter} - ${e.item.shown}.`;
      case 'dropped':
        return `You drop ${e.item.shown}.`;
      case 'used': {
        const verb = { drink: 'drink', read: 'read', zap: 'zap', throw: 'throw', fire: 'fire' }[e.how];
        return `You ${verb} ${e.item.shown}.`;
      }
      case 'equipped': {
        const verb = { wield: 'You wield', wear: 'You put on', putOn: 'You put on', takeOff: 'You take off', remove: 'You take off' }[e.how];
        return `${verb} ${e.item.shown}.`;
      }
      case 'cursedStuck':
        return `${capital(e.item.shown)} is cursed. You cannot let go of it.`;
      case 'identified':
        return `You now know this is ${e.what} (from ${e.how}).`;
      case 'effect': {
        if (e.who && e.who !== 'prospector' && !this.#told(e.who)) return null;
        const words = EFFECT[e.code];
        return words ? words(e.detail ?? '', e.value === undefined ? '' : String(e.value)) : `Effect: ${e.code}${e.detail ? ` (${e.detail})` : ''}.`;
      }
      case 'stolen':
        return `${capital(this.#name(e.by))} steals ${e.item.shown}!`;
      case 'gemSorted':
        return e.real ? `${capital(e.item.shown)}: a real gem (${e.how === 'touchstone' ? 'the touchstone' : 'gem knowledge'}).` : `${capital(e.item.shown)}: only glass.`;
      case 'levelledUp':
        return `Welcome to experience level ${e.level}. You gain ${one(e.healthGained)} health.`;
      case 'experience':
        return `+${e.amount} experience for ${e.why} (total ${e.total}).`;
      case 'skillImproved':
        return `Your ${skillWords(e.skill)} ${e.part === 'base' ? 'base' : 'learning'} rises from ${e.from} to ${e.to}.`;
      case 'statChanged':
        return `Your ${e.stat} ${e.by > 0 ? 'rises' : 'falls'} by ${Math.abs(e.by)} (${e.why}).`;
      case 'obeliskRead':
        return `The obelisk's words give you ${e.gift === 'knowledge' ? `knowledge: ${e.detail}` : `a gift of ${e.gift}: ${skillWords(e.detail)}`}.`;
      case 'trapSprung':
        if (e.who !== 'prospector' && !this.#told(e.who)) return null;
        return `${capital(this.#name(e.who))} ${e.who === 'prospector' ? 'set' : 'sets'} off a ${e.trap} trap!`;
      case 'trapFound':
        return `You find a ${e.trap} trap at ${e.at.x} ${e.at.y}.`;
      case 'secretDoorFound':
        return `You find a secret door at ${e.at.x} ${e.at.y}.`;
      case 'wellDrunk':
        return `You drink from the well and heal ${one(e.healed)}.${e.left > 0 ? '' : ' The well runs dry.'}`;
      case 'snored':
        return 'You snore! Monsters nearby may have heard.';
      case 'leverPulled':
        return `You pull the lever. A portcullis ${e.open ? 'rises' : 'comes down'}.`;
      case 'rested': {
        const why = { done: '', healed: ' You feel fully rested.', monster: ' A monster comes into view!', hit: ' Something hits you!' }[e.ended];
        return `You rest for ${e.turns} turns and heal ${one(e.healed)}.${why}`;
      }
      case 'dug':
        return `You dig through at ${e.at.x} ${e.at.y} in ${e.turns} turns.`;
      case 'changedLevel': {
        const how = { stairs: 'You take the stairs', fell: 'You fall', dug: 'You fall through the hole' }[e.how];
        return `${how} to level ${e.depth}.`;
      }
      case 'newDeepest':
        return `Deeper than ever: level ${e.depth}.`;
      case 'ended':
        return e.how === 'won'
          ? `You escape with the Amulet of Yoblled! Score ${e.score.total}.`
          : `The run is over: ${e.cause}. Score ${e.score.total} (depth ${e.score.depthPoints}, gems ${e.score.gems}).`;
    }
  }
}

/** A skill or stat name in words: "monsterLore" is "monster lore". */
export function skillWords(name: string): string {
  return name.replace(/([A-Z])/g, ' $1').toLowerCase();
}
