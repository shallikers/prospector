import type { LabEvent } from '../rules/events';
import type { LabWorld } from '../rules/labWorld';

/** Items whose kind needs a word after its name when found underfoot. */
const UNDERFOOT_EXTRA: Readonly<Record<string, string>> = {
  gem: ' It glints in the light.',
};

/**
 * Turns the rules engine's events into words for the message log. The
 * rules never write words themselves, so the wording can change without
 * touching them.
 */
export class Narrator {
  readonly #world: LabWorld;
  readonly #itemNames: Readonly<Record<string, { readonly name: string }>>;

  constructor(world: LabWorld, itemNames: Readonly<Record<string, { readonly name: string }>>) {
    this.#world = world;
    this.#itemNames = itemNames;
  }

  /** The messages for a turn's events, in order. Events with nothing to say give nothing. */
  describe(events: readonly LabEvent[]): string[] {
    const lines: string[] = [];
    for (const event of events) {
      const line = this.#line(event);
      if (line) lines.push(line);
    }
    return lines;
  }

  #line(event: LabEvent): string | null {
    switch (event.kind) {
      case 'blocked':
        if (event.by === 'chasm') return 'The floor drops away into a chasm. You can make out the level below.';
        if (event.by === 'well') return 'The water in the well looks clean and cold.';
        if (event.by === 'doorway') return 'You cannot squeeze diagonally through a doorway.';
        return null;
      case 'bumped': {
        const name = this.#monsterName(event.target);
        return event.actor === 'prospector' ? `You swing at the ${name}. Fighting comes later in the build.` : null;
      }
      case 'enteredArea':
        if (event.area === 'litRoom') return 'You step into a lit room.';
        if (event.area === 'darkRoom') return 'You step into a dark room. Your lantern shows only what is close.';
        if (event.area === 'corridor') return 'You enter a narrow passage.';
        return null;
      case 'itemUnderfoot': {
        const item = this.#world.items[event.item];
        if (!item) return null;
        const name = this.#itemNames[item.kind]?.name ?? 'something';
        return `There is ${name} here.${UNDERFOOT_EXTRA[item.kind] ?? ''}`;
      }
      case 'spotted':
        return `You see a ${this.#monsterName(event.monster)}.`;
      case 'moved':
      case 'waited':
      case 'sightChanged':
        return null;
    }
  }

  #monsterName(id: string): string {
    const monster = this.#world.monsters.find((m) => m.id === id);
    return monster ? this.#world.creature(monster.kind).name : 'shape';
  }
}
