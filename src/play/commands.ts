import type { Action, Aim } from '../rules/game/action';
import type { Game } from '../rules/game/game';
import { DIRECTIONS, type Direction, type Point } from '../rules/grid';
import { slotLetter } from '../rules/game/prospector';

/**
 * The text play interface's commands. Each line is one command, named after
 * the input layer's actions, such as "move north", "drink b" or
 * "zap c down". Items in the bag are named by their letter. Commands that
 * only show something, such as "look 12 30" or "inventory", take no time.
 */

export type Command =
  | { readonly kind: 'act'; readonly action: Action }
  | { readonly kind: 'look'; readonly at: Point }
  | { readonly kind: 'show'; readonly what: 'inventory' | 'skills' | 'help' | 'map' };

export type Parsed = { readonly ok: true; readonly command: Command } | { readonly ok: false; readonly error: string };

const SHORT: Readonly<Record<string, Direction>> = {
  n: 'north',
  s: 'south',
  e: 'east',
  w: 'west',
  ne: 'northeast',
  nw: 'northwest',
  se: 'southeast',
  sw: 'southwest',
};

/** A direction from its name or short form, such as "north", "n", "north-east" or "ne". */
export function parseDirection(word: string | undefined): Direction | null {
  if (!word) return null;
  const w = word.toLowerCase().replace(/[-_ ]/g, '');
  if ((DIRECTIONS as readonly string[]).includes(w)) return w as Direction;
  return SHORT[w] ?? null;
}

export const HELP = [
  'Commands, one per line. Items in the bag are named by letter.',
  '  move <dir>            step, or attack whatever is there (dir: n s e w ne nw se sw, or in full)',
  '  attack <dir>          attack without moving (a spear reaches 2 squares)',
  '  wait | search         one turn, searching around you',
  '  rest                  rest up to 10 turns to heal',
  '  pickup [n]            pick up everything here, or the nth thing listed under "Here"',
  '  pickup auto           pick up everything here that you did not drop yourself',
  '  drop <l> [count]      drop an item',
  '  wield <l> | wield nothing',
  '  wear <l>   takeoff <l>   puton <l>   remove <l>',
  '  drink <l> | drink well',
  '  read <l> [<l>]       read a scroll; name a second item for identify | read obelisk',
  '  zap <l> <dir|down>    throw <l> <dir>    fire <dir> [l]',
  '  dig <dir>             dig sideways with the pick',
  '  down | up             take the stairs',
  '  call <l> <name>       name an unknown kind of item',
  '  look <x> <y>          describe a square (no time)',
  '  inventory | skills | map | help   (no time)',
];

/** Parse one line into a command, using the game to turn bag letters into items. */
export function parseCommand(line: string, game: Game): Parsed {
  const words = line.trim().split(/\s+/).filter(Boolean);
  const [verb = '', ...rest] = words.map((w) => w.toLowerCase());
  const raw = line.trim().split(/\s+/).slice(1);
  const act = (action: Action): Parsed => ({ ok: true, command: { kind: 'act', action } });
  const fail = (error: string): Parsed => ({ ok: false, error });

  const bagItem = (letter: string | undefined): number | null => {
    if (!letter) return null;
    const index = game.prospector.bag.findIndex((_, i) => slotLetter(i) === letter);
    return index >= 0 ? game.prospector.bag[index]!.uid : null;
  };
  // Bag letters are case-sensitive, as there can be more than 26 slots.
  const letterAt = (i: number): string | undefined => raw[i];
  const needItem = (i: number, then: (uid: number) => Parsed): Parsed => {
    const uid = bagItem(letterAt(i));
    return uid === null ? fail(`No item with the letter "${letterAt(i) ?? ''}". Type "inventory" to see the bag.`) : then(uid);
  };
  const needDirection = (word: string | undefined, then: (d: Direction) => Parsed): Parsed => {
    const d = parseDirection(word);
    return d ? then(d) : fail(`"${word ?? ''}" is not a direction. Use n s e w ne nw se sw.`);
  };

  switch (verb) {
    case '':
      return fail('Type a command, or "help".');
    case 'move':
    case 'go':
      return needDirection(rest[0], (direction) => act({ kind: 'move', direction }));
    case 'attack':
    case 'fight':
      return needDirection(rest[0], (direction) => act({ kind: 'attack', direction }));
    case 'wait':
    case 'search':
      return act({ kind: 'wait' });
    case 'rest':
      return act({ kind: 'rest' });
    case 'pickup':
    case 'pick': {
      const args = verb === 'pick' && rest[0] === 'up' ? rest.slice(1) : rest;
      if (args.length === 0) return act({ kind: 'pickUp' });
      if (args[0] === 'auto') return act({ kind: 'pickUp', auto: true });
      const n = Number(args[0]);
      const here = game.level.itemsAt(game.prospector.pos);
      const it = Number.isInteger(n) ? here[n - 1] : undefined;
      return it ? act({ kind: 'pickUp', item: it.uid }) : fail(`There is no thing ${args[0]} here.`);
    }
    case 'drop':
      return needItem(0, (item) => {
        if (rest[1] === undefined) return act({ kind: 'drop', item });
        const count = Number(rest[1]);
        return Number.isInteger(count) && count > 0 ? act({ kind: 'drop', item, count }) : fail('The count must be a whole number.');
      });
    case 'wield':
      if (rest[0] === 'nothing' || rest[0] === '-') return act({ kind: 'wield', item: null });
      return needItem(0, (item) => act({ kind: 'wield', item }));
    case 'wear':
      return needItem(0, (item) => act({ kind: 'wear', item }));
    case 'takeoff':
      return needItem(0, (item) => act({ kind: 'takeOff', item }));
    case 'puton':
      return needItem(0, (item) => act({ kind: 'putOn', item }));
    case 'remove':
      return needItem(0, (item) => act({ kind: 'remove', item }));
    case 'drink':
      if (rest[0] === 'well') return act({ kind: 'drinkWell' });
      return needItem(0, (item) => act({ kind: 'drink', item }));
    case 'read':
      if (rest[0] === 'obelisk') return act({ kind: 'readObelisk' });
      return needItem(0, (item) => {
        if (raw[1] === undefined) return act({ kind: 'read', item });
        const target = bagItem(raw[1]);
        return target === null ? fail(`No item with the letter "${raw[1]}".`) : act({ kind: 'read', item, target });
      });
    case 'zap':
      return needItem(0, (item) => {
        if (rest[1] === 'down') return act({ kind: 'zap', item, aim: 'down' satisfies Aim });
        return needDirection(rest[1], (aim) => act({ kind: 'zap', item, aim }));
      });
    case 'throw':
      return needItem(0, (item) => needDirection(rest[1], (direction) => act({ kind: 'throw', item, direction })));
    case 'fire':
      return needDirection(rest[0], (direction) => {
        if (raw[1] === undefined) return act({ kind: 'fire', direction });
        return needItem(1, (item) => act({ kind: 'fire', direction, item }));
      });
    case 'dig':
      return needDirection(rest[0], (direction) => act({ kind: 'dig', direction }));
    case 'down':
    case 'descend':
    case '>':
      return act({ kind: 'descend' });
    case 'up':
    case 'climb':
    case '<':
      return act({ kind: 'climb' });
    case 'call': {
      const name = raw.slice(1).join(' ');
      if (!name) return fail('Give a name, such as "call b fizzy one".');
      return needItem(0, (item) => act({ kind: 'call', item, name }));
    }
    case 'look': {
      const x = Number(rest[0]);
      const y = Number(rest[1]);
      if (!Number.isInteger(x) || !Number.isInteger(y)) return fail('Look needs a square: "look x y", from the map\'s ruler.');
      return { ok: true, command: { kind: 'look', at: { x, y } } };
    }
    case 'inventory':
    case 'i':
      return { ok: true, command: { kind: 'show', what: 'inventory' } };
    case 'skills':
      return { ok: true, command: { kind: 'show', what: 'skills' } };
    case 'map':
      return { ok: true, command: { kind: 'show', what: 'map' } };
    case 'help':
    case '?':
      return { ok: true, command: { kind: 'show', what: 'help' } };
    default: {
      // A bare direction is a move, to save typing.
      const d = parseDirection(verb);
      if (d && rest.length === 0) return act({ kind: 'move', direction: d });
      return fail(`Unknown command "${verb}". Type "help".`);
    }
  }
}

/**
 * The command line for an action, so that taps and clicks are logged and
 * replayed as the same text a player could type. parseCommand reads it back
 * to the same action.
 */
export function commandText(action: Action, game: Game): string {
  const letter = (uid: number): string => {
    const index = game.prospector.bag.findIndex((it) => it.uid === uid);
    if (index < 0) throw new Error(`No item ${uid} in the bag`);
    return slotLetter(index);
  };
  switch (action.kind) {
    case 'move':
      return `move ${action.direction}`;
    case 'attack':
      return `attack ${action.direction}`;
    case 'wait':
      return 'search';
    case 'rest':
      return 'rest';
    case 'pickUp': {
      if (action.auto) return 'pickup auto';
      if (action.item === undefined) return 'pickup';
      const index = game.level.itemsAt(game.prospector.pos).findIndex((it) => it.uid === action.item);
      return `pickup ${index + 1}`;
    }
    case 'drop':
      return action.count === undefined ? `drop ${letter(action.item)}` : `drop ${letter(action.item)} ${action.count}`;
    case 'wield':
      return action.item === null ? 'wield nothing' : `wield ${letter(action.item)}`;
    case 'wear':
      return `wear ${letter(action.item)}`;
    case 'takeOff':
      return `takeoff ${letter(action.item)}`;
    case 'putOn':
      return `puton ${letter(action.item)}`;
    case 'remove':
      return `remove ${letter(action.item)}`;
    case 'drink':
      return `drink ${letter(action.item)}`;
    case 'read':
      return action.target === undefined ? `read ${letter(action.item)}` : `read ${letter(action.item)} ${letter(action.target)}`;
    case 'zap':
      return `zap ${letter(action.item)} ${action.aim}`;
    case 'throw':
      return `throw ${letter(action.item)} ${action.direction}`;
    case 'fire':
      return action.item === undefined ? `fire ${action.direction}` : `fire ${action.direction} ${letter(action.item)}`;
    case 'descend':
      return 'down';
    case 'climb':
      return 'up';
    case 'readObelisk':
      return 'read obelisk';
    case 'drinkWell':
      return 'drink well';
    case 'dig':
      return `dig ${action.direction}`;
    case 'call':
      return `call ${letter(action.item)} ${action.name}`;
  }
}
