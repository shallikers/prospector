import { scaleFor } from '../rules/game/combat';
import { shownHealth } from '../rules/game/creature';
import { ITEMS, SKILL_NAMES, STAT_NAMES } from '../rules/game/data';
import type { Game } from '../rules/game/game';
import { inUse } from '../rules/game/actions';
import type { Square } from '../rules/game/level';
import {
  attackNumbers,
  bagSlots,
  defenceNumbers,
  experienceFor,
  skillTotal,
  slotLetter,
  stat,
  wielding,
} from '../rules/game/prospector';
import { key, type Point } from '../rules/grid';
import { HELP } from './commands';
import { letterMap, squareLetter } from './letterMap';
import { skillWords } from './messages';

/**
 * The text screens: the status line, what lies underfoot, the bag, the
 * skills, and what a look at a square shows. Each is plain lines of text,
 * worked out from the game as the prospector knows it.
 */

const SQUARE_WORDS: Readonly<Record<Square, string>> = {
  rock: 'solid rock',
  wall: 'a wall',
  floor: 'floor',
  corridor: 'a passage',
  door: 'a doorway',
  secretDoor: 'a wall',
  stairsUp: 'stairs up',
  stairsDown: 'stairs down',
  well: 'a health well',
  obelisk: 'an obelisk',
  chasm: 'a chasm',
  ironDoor: 'an iron door',
  portal: 'a portal',
  altar: 'an altar',
  portcullis: 'a portcullis',
  lever: 'a lever on the wall',
  scenery: 'something in the way',
};

const CONDITION_SHORT: readonly [keyof Game['prospector']['conditions'], string][] = [
  ['asleep', 'Asleep'],
  ['paralysed', 'Paralysed'],
  ['stunned', 'Stunned'],
  ['confused', 'Confused'],
  ['blind', 'Blind'],
  ['hallucinating', 'Seeing things'],
  ['levitating', 'Floating'],
  ['inPit', 'In a pit'],
];

/** The status line: where, health, level and any conditions. */
export function statusLine(game: Game): string {
  const p = game.prospector;
  const parts = [
    `Dlvl ${game.depth}`,
    `Turn ${game.turn}`,
    `HP ${shownHealth(p.health)}/${shownHealth(p.maxHealth)}`,
    `XL ${p.level} (${p.experience}/${experienceFor(p.level + 1)})`,
    `Str ${stat(p, 'strength')} Dex ${stat(p, 'dexterity')} Con ${stat(p, 'constitution')} Int ${stat(p, 'intelligence')} Wis ${stat(p, 'wisdom')}`,
  ];
  const c = p.conditions;
  for (const [name, word] of CONDITION_SHORT) if ((c[name] as number) > 0) parts.push(word);
  if (c.heldBy) parts.push('Held');
  if (c.swallowedBy) parts.push('Swallowed');
  if (c.bleeds.length > 0) parts.push('Bleeding');
  const risk = game.restRisk();
  parts.push(`Rest: ${risk.word === 'veryRisky' ? 'very risky' : risk.word}${risk.percent > 0 ? ` (${risk.percent}%)` : ''}`);
  return parts.join('  ');
}

/** What lies on the prospector's square, numbered for "pickup n". */
export function underfoot(game: Game): string[] {
  const p = game.prospector;
  const lines: string[] = [];
  const square = game.level.square(p.pos);
  if (square !== 'floor' && square !== 'corridor') lines.push(`You are on ${SQUARE_WORDS[square]}.`);
  const items = game.level.itemsAt(p.pos);
  if (items.length === 1) lines.push(`Here: ${game.name(items[0]!).shown}.`);
  else if (items.length > 1) lines.push(`Here: ${items.map((it, i) => `${i + 1}) ${game.name(it).shown}`).join('; ')}.`);
  return lines;
}

/** The bag, by letter, with what is in use marked. */
export function inventory(game: Game): string[] {
  const p = game.prospector;
  const lines = [`Bag (${p.bag.length}/${bagSlots(p)} slots):`];
  p.bag.forEach((it, i) => {
    let use = '';
    if (inUse(game, it)) {
      if (p.wielded === it.uid) use = ' (wielded)';
      else if (p.armour === it.uid) use = ' (worn)';
      else if (p.shield === it.uid) use = ' (on arm)';
      else use = ' (on finger)';
    }
    lines.push(`  ${slotLetter(i)} - ${game.name(it).shown}${use}`);
  });
  if (p.bag.length === 0) lines.push('  (empty)');
  return lines;
}

/** Stats, skills and the fighting numbers. */
export function skills(game: Game): string[] {
  const p = game.prospector;
  const w = wielding(p);
  const atk = attackNumbers(p, w);
  const def = defenceNumbers(p);
  const lines = [
    `Stats: ${STAT_NAMES.map((n) => `${n} ${stat(p, n)}`).join(', ')}`,
    `Attack ${atk.base} + d100 x${scaleFor(atk.learned).toFixed(2)} (learned ${atk.learned}) with ${w.def.name}. Defence ${def.base} (learned ${def.learned}).`,
    'Skills (base + learned = total):',
  ];
  for (const name of SKILL_NAMES) {
    const s = p.skills[name];
    lines.push(`  ${skillWords(name).padEnd(20)} ${String(s.base).padStart(3)} + ${String(s.learned).padStart(3)} = ${skillTotal(p, name)}`);
  }
  return lines;
}

/** What a look at a square shows. Looking at a monster may teach its health and specials, by Monster Lore. */
export function lookAt(game: Game, at: Point): string[] {
  const level = game.level;
  if (!level.inside(at)) return ['That is off the map.'];
  const k = key(at);
  if (!level.seen.has(k) && !game.visible.has(k)) return [`${at.x} ${at.y}: you have not seen that square.`];
  const lines = [`${at.x} ${at.y} (${squareLetter(game, at)}): ${SQUARE_WORDS[level.square(at)]}.`];
  const m = level.monsterAt(at);
  if (m && game.sees(m)) {
    const v = game.look(m);
    const state = [v.asleep ? 'asleep' : '', v.fleeing ? 'fleeing' : '', m.hostile ? '' : 'not hostile'].filter(Boolean).join(', ');
    lines.push(`A ${v.name} (${v.letter})${state ? `, ${state}` : ''}. Attack ${v.attack.base} (learned ${v.attack.learned}), defence ${v.defence.base} (learned ${v.defence.learned}).`);
    if (v.health) lines.push(`Monster lore: health ${shownHealth(v.health.now)}/${shownHealth(v.health.most)}; ${v.specials && v.specials.length > 0 ? v.specials.join(', ') : 'nothing special'}.`);
  }
  if (game.visible.has(k)) for (const it of level.itemsAt(at)) lines.push(`There is ${game.name(it).shown}.`);
  const trap = level.traps.get(k);
  if (trap?.found) lines.push(`A ${trap.kind} trap.`);
  // How many drinks are left is not known: a well only shows when it has run dry.
  if (level.square(at) === 'well') lines.push((level.wells.get(k)?.drinks ?? 0) > 0 ? 'It holds clear water.' : 'It is dry.');
  if (level.square(at) === 'obelisk') lines.push(level.obelisks.get(k)?.read ? 'You have read it.' : 'You have not read it yet.');
  return lines;
}

/**
 * One line describing a square, for hovering the mouse over the map. It
 * never rolls Monster Lore, so hovering does not change the game: it shows
 * what lore has already taught, if anything.
 */
export function describeSquare(game: Game, at: Point): string {
  const level = game.level;
  const k = key(at);
  if (!level.inside(at) || (!level.seen.has(k) && !game.visible.has(k))) return '';
  const parts: string[] = [];
  const p = game.prospector;
  if (at.x === p.pos.x && at.y === p.pos.y) parts.push('you');
  const m = level.monsterAt(at);
  if (m && game.sees(m)) {
    const s = m.stats;
    let text = `${aWord(m.def.name)}: attack ${s.attackBase}+${s.attackLearned}, defence ${s.defenceBase}+${s.defenceLearned}`;
    if (m.lore) text += `, health ${shownHealth(m.health)}/${shownHealth(m.maxHealth)}`;
    if (m.conditions.asleep > 0) text += ', asleep';
    if (!m.hostile) text += ', not hostile';
    parts.push(text);
  }
  if (game.visible.has(k)) for (const it of level.itemsAt(at)) parts.push(game.name(it).shown);
  const trap = level.traps.get(k);
  if (trap?.found) parts.push(`a ${trap.kind} trap`);
  parts.push(SQUARE_WORDS[level.square(at)]);
  return `${at.x} ${at.y}: ${parts.join('; ')}`;
}

function aWord(name: string): string {
  return /^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`;
}

/** The whole screen after a turn: map, status, messages, and what lies underfoot. */
export function screen(game: Game, messages: readonly string[]): string[] {
  return [...letterMap(game), '', statusLine(game), ...messages, ...underfoot(game)];
}

export { HELP };

/**
 * The score as the prospector can know it during a run: depth points, and
 * only the gems already identified. The full score, with every gem, waits
 * for the end of the run, so the score never gives away what a gem is.
 */
export function knownScore(game: Game): number {
  const s = game.score(false);
  let gems = 0;
  for (const it of game.prospector.bag) if (it.kind === 'gem' && game.isKnown(it)) gems += ITEMS.gems[it.type].value * it.count;
  return s.depthPoints + gems;
}
