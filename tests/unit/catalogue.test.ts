import { describe, expect, it } from 'vitest';
import { catalogue } from '../../src/render/models/catalogue';
import { MONSTERS } from '../../src/rules/monsterStats';

const sections = catalogue();
const entries = sections.flatMap((section) => section.entries);
const byId = new Map(entries.map((entry) => [entry.id, entry]));

describe('the model catalogue', () => {
  it('gives every model its own id', () => {
    const seen = new Set<string>();
    const repeats = entries.map((e) => e.id).filter((id) => (seen.has(id) ? true : (seen.add(id), false)));
    expect(repeats).toEqual([]);
  });

  it('has a model for every monster, with the same letter', () => {
    const missing = Object.entries(MONSTERS).filter(([, m]) => !byId.has(m.model)).map(([id]) => id);
    expect(missing).toEqual([]);
    const wrongLetter = Object.entries(MONSTERS)
      .filter(([, m]) => byId.get(m.model)?.letter !== m.letter)
      .map(([id, m]) => `${id}: data ${m.letter}, model ${byId.get(m.model)?.letter ?? '-'}`);
    expect(wrongLetter).toEqual([]);
  });

  it('builds every model without error', () => {
    const failed: string[] = [];
    for (const entry of entries) {
      try {
        entry.build();
      } catch (error) {
        failed.push(`${entry.id}: ${String(error)}`);
      }
    }
    expect(failed).toEqual([]);
  });
});
