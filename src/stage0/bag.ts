import { skillWords } from '../play/messages';
import { inUse } from '../rules/game/actions';
import { ARMOUR, weapon } from '../rules/game/data';
import type { Game } from '../rules/game/game';
import type { Item } from '../rules/game/items';
import { bagSlots, slotLetter } from '../rules/game/prospector';
import { itemColour } from './colours';
import { icon, itemIcon } from './icons';
import { bagButtons, type BagButton, staysOpen } from './itemKeys';
import { button } from './overlays';
import type { Page } from './book';

/**
 * The bag tab: everything carried, in groups, with the chosen item's
 * details and what can be done with it. A letter key or a tap chooses an
 * item. Everything done in the bag keeps it open, except zapping,
 * throwing and firing, which need a square on the map to aim at.
 */

const GROUPS: readonly { readonly title: string; readonly kinds: readonly string[] }[] = [
  { title: 'WEAPONS', kinds: ['weapon', 'ammo'] },
  { title: 'ARMOUR', kinds: ['armour', 'shield'] },
  { title: 'POTIONS', kinds: ['potion'] },
  { title: 'SCROLLS', kinds: ['scroll'] },
  { title: 'WANDS', kinds: ['wand'] },
  { title: 'RINGS', kinds: ['ring'] },
  { title: 'STONES', kinds: ['gem', 'glass', 'rock', 'touchstone'] },
  { title: 'TREASURE', kinds: ['amulet'] },
];

export interface BagHandlers {
  /** A button was pressed for an item. The bag has already closed if the button closes it. */
  use(item: Item, button: BagButton): void;
  /** The player gave an unknown kind of item a name. */
  name(item: Item, name: string): void;
}

/** Build the bag tab. Close shuts the whole screen. */
export function bagPage(game: Game, handlers: BagHandlers, close: () => void, chosenUid?: number, naming = false): Page {
  const p = game.prospector;
  const body = document.createElement('div');
  body.className = 'bag';
  const list = document.createElement('div');
  list.className = 'list';
  const detail = document.createElement('div');
  detail.className = 'detail';
  body.append(list, detail);

  const rows = new Map<number, HTMLButtonElement>();
  let chosen: Item | undefined = p.bag.find((i) => i.uid === chosenUid) ?? p.bag[0];

  for (const group of GROUPS) {
    const items = p.bag.filter((i) => group.kinds.includes(i.kind));
    if (items.length === 0) continue;
    const title = document.createElement('div');
    title.className = 'group';
    title.textContent = group.title;
    list.append(title);
    for (const it of items) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'choice';
      row.innerHTML = `<span class="letter">${slotLetter(p.bag.indexOf(it))}</span>${icon(itemIcon(it.kind, it.type), itemColour(it, game))}<span class="label"></span>`;
      row.querySelector('.label')!.textContent = game.name(it).shown;
      if (inUse(game, it)) row.insertAdjacentHTML('beforeend', `<span class="in-use">${useWord(game, it)}</span>`);
      row.addEventListener('click', () => choose(it));
      rows.set(it.uid, row);
      list.append(row);
    }
  }
  if (p.bag.length === 0) list.textContent = 'The bag is empty.';

  function choose(it: Item | undefined, name = false): void {
    chosen = it;
    for (const [uid, row] of rows) row.classList.toggle('selected', uid === it?.uid);
    rows.get(it?.uid ?? -1)?.scrollIntoView({ block: 'nearest' });
    detail.replaceChildren();
    if (!it) return;
    const h = document.createElement('h4');
    h.textContent = game.name(it).shown;
    detail.append(h);
    // The buttons come straight after the name, so they are in view as soon as an item is chosen.
    const buttons = document.createElement('div');
    buttons.className = 'buttons';
    for (const b of bagButtons(it, game)) {
      buttons.append(
        button(b.word, () => {
          if (b.special === 'name') {
            choose(it, true);
            return;
          }
          if (!staysOpen(b)) close();
          handlers.use(it, b);
        }),
      );
    }
    detail.append(buttons);
    for (const line of detailLines(game, it)) {
      const para = document.createElement('p');
      para.textContent = line;
      detail.append(para);
    }
    if (name) {
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 30;
      input.placeholder = 'Type a name, then Enter';
      input.setAttribute('aria-label', 'Name for this kind of item');
      input.addEventListener('keydown', (event) => {
        event.stopPropagation();
        if (event.key === 'Enter') event.preventDefault();
        if (event.key === 'Enter' && input.value.trim()) {
          handlers.name(it, input.value.trim());
        } else if (event.key === 'Escape') choose(it);
      });
      detail.append(input);
      input.focus();
    }
  }

  const onKey = (event: KeyboardEvent): boolean => {
    const index = p.bag.findIndex((_, i) => slotLetter(i) === event.key);
    if (index >= 0) {
      choose(p.bag[index]);
      return true;
    }
    const order = [...rows.keys()];
    const at = chosen ? order.indexOf(chosen.uid) : -1;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const next = order[(at + (event.key === 'ArrowDown' ? 1 : -1) + order.length) % order.length];
      choose(p.bag.find((i) => i.uid === next));
      return true;
    }
    if (event.key === 'Enter' && chosen) {
      detail.querySelector<HTMLButtonElement>('.button')?.focus();
      return true;
    }
    return false;
  };
  choose(chosen, naming);
  return { body, sub: `${p.bag.length} OF ${bagSlots(p)} SLOTS`, onKey, chosen: () => chosen?.uid };
}

function useWord(game: Game, it: Item): string {
  const p = game.prospector;
  if (p.wielded === it.uid) return 'IN HAND';
  if (p.armour === it.uid) return 'WORN';
  if (p.shield === it.uid) return 'ON ARM';
  return 'ON FINGER';
}

/** A few plain lines about an item, from what the prospector knows. */
function detailLines(game: Game, it: Item): string[] {
  const lines: string[] = [];
  if (it.count > 1) lines.push(`${it.count} of them.`);
  if (inUse(game, it)) lines.push(`${useWord(game, it).charAt(0)}${useWord(game, it).slice(1).toLowerCase()}.`);
  if (['potion', 'scroll', 'wand', 'ring', 'gem', 'glass'].includes(it.kind) && !game.isKnown(it)) {
    const called = game.called.get(`${it.kind}:${it.type}`);
    lines.push(called ? `Unknown. You call it "${called}".` : 'Unknown. Not yet tried.');
  }
  const plus = (n: number): string => (n >= 0 ? `+${n}` : String(n));
  if (it.kind === 'weapon') {
    const def = weapon(it.type);
    const hands = def.hands === 2 ? 'Two hands' : 'One hand';
    lines.push(`${skillWords(def.family).charAt(0).toUpperCase()}${skillWords(def.family).slice(1)}. ${hands}.`);
    lines.push(`Damage ${def.damage ?? 'none'} (${def.kind}). Weight ${def.weight}. Sharpness ${it.sharpness}. Balance ${it.balance}.`);
    lines.push(it.known ? `Quality ${it.quality}, enchantment ${plus(it.enchantment)}.` : 'Its quality and enchantment you do not yet know.');
  }
  if (it.kind === 'armour') {
    const def = ARMOUR.armour[it.type];
    lines.push(`Defence ${def.defence}. Takes ${def.reduction} off each hit. Noise ${def.noise}.`);
    lines.push(it.known ? `Enchantment ${plus(it.enchantment)}.` : 'Its enchantment you do not yet know.');
  }
  if (it.kind === 'shield') {
    const def = ARMOUR.shields[it.type];
    lines.push(`Defence ${def.defence}. Blocks ${def.block}% of blows.${def.attackPenalty ? ` Attack ${-def.attackPenalty}.` : ''}`);
    lines.push(it.known ? `Enchantment ${plus(it.enchantment)}.` : 'Its enchantment you do not yet know.');
  }
  return lines;
}
