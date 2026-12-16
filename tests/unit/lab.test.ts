import { describe, expect, it } from 'vitest';
import creatures from '../../src/data/creatures.json';
import testLevel from '../../src/data/testLevel.json';
import { actionForKey } from '../../src/input/input';
import {
  DEFAULT_LOOK,
  LookLab,
  PALETTES,
  Presets,
  changeLook,
  paletteFor,
  sanitiseLook,
  type TextStore,
} from '../../src/lab/lookSettings';
import { HIDDEN, lanternLight, shadeFor } from '../../src/lab/shading';
import { Narrator } from '../../src/presentation/narrator';
import { LabWorld } from '../../src/rules/labWorld';

function memoryStore(initial: string | null = null): TextStore & { text: string | null } {
  const store = {
    text: initial,
    load: () => store.text,
    save: (text: string) => {
      store.text = text;
    },
  };
  return store;
}

describe('input layer', () => {
  it('maps the arrows, the Hack letters and the number pad to the same steps', () => {
    expect(actionForKey({ key: 'ArrowUp', code: 'ArrowUp' })).toEqual({ kind: 'step', direction: 'north' });
    expect(actionForKey({ key: 'k', code: 'KeyK' })).toEqual({ kind: 'step', direction: 'north' });
    expect(actionForKey({ key: '8', code: 'Numpad8' })).toEqual({ kind: 'step', direction: 'north' });
    // With Num Lock off the pad sends arrow keys, but its code is still the pad's.
    expect(actionForKey({ key: 'Home', code: 'Numpad7' })).toEqual({ kind: 'step', direction: 'northwest' });
    expect(actionForKey({ key: 'y', code: 'KeyY' })).toEqual({ kind: 'step', direction: 'northwest' });
    expect(actionForKey({ key: 'n', code: 'KeyN' })).toEqual({ kind: 'step', direction: 'southeast' });
  });

  it('waits on the full stop and the pad’s 5, and ignores other keys', () => {
    expect(actionForKey({ key: '.', code: 'Period' })).toEqual({ kind: 'wait' });
    expect(actionForKey({ key: '5', code: 'Numpad5' })).toEqual({ kind: 'wait' });
    expect(actionForKey({ key: 'q', code: 'KeyQ' })).toBeNull();
    // The top row's 8 is not the number pad.
    expect(actionForKey({ key: '8', code: 'Digit8' })).toBeNull();
  });
});

describe('look settings', () => {
  it('offers three to five palettes, as the requirements ask', () => {
    const count = Object.keys(PALETTES).length;
    expect(count).toBeGreaterThanOrEqual(3);
    expect(count).toBeLessThanOrEqual(5);
  });

  it('repairs damaged settings, keeping numbers inside their ranges', () => {
    const repaired = sanitiseLook({ camera: { view: 'sideways', tilt: 500 }, lanternRadius: 'far', palette: 'nope', hud: 'classic' });
    expect(repaired.camera.view).toBe(DEFAULT_LOOK.camera.view);
    expect(repaired.camera.tilt).toBe(70);
    expect(repaired.lanternRadius).toBe(DEFAULT_LOOK.lanternRadius);
    expect(repaired.palette).toBe(DEFAULT_LOOK.palette);
    expect(repaired.hud).toBe('classic');
  });

  it('changes one setting and leaves the rest alone', () => {
    const changed = changeLook(DEFAULT_LOOK, { walls: { height: 'low' } });
    expect(changed.walls.height).toBe('low');
    expect(changed.grid).toEqual(DEFAULT_LOOK.grid);
    expect(changed.camera).toEqual(DEFAULT_LOOK.camera);
  });

  it('lays picked colours over the palette, and drops ones that are not colours', () => {
    const picked = changeLook(DEFAULT_LOOK, { colours: { roomWall: '#123456' } });
    expect(paletteFor(picked).roomWall).toBe('#123456');
    expect(paletteFor(picked).corridorWall).toBe(paletteFor(DEFAULT_LOOK).corridorWall);
    const damaged = sanitiseLook({ ...DEFAULT_LOOK, colours: { roomWall: 'red', moat: '#000000', strip: '#abcdef' } });
    expect(damaged.colours).toEqual({ strip: '#abcdef' });
  });

  it('clears picked colours when another palette is chosen', () => {
    const picked = changeLook(DEFAULT_LOOK, { colours: { floor: '#123456' } });
    const other = Object.keys(PALETTES).find((name) => name !== DEFAULT_LOOK.palette) ?? '';
    expect(changeLook(picked, { palette: other }).colours).toEqual({});
    expect(changeLook(picked, { lanternRadius: 4 }).colours).toEqual({ floor: '#123456' });
  });

  it('tells its views when a setting changes, and keeps it between visits', () => {
    const store = memoryStore();
    const lab = new LookLab(store);
    const heard: string[] = [];
    lab.changed.connect((settings) => heard.push(settings.hud));
    lab.change({ hud: 'modern' });
    expect(heard).toEqual(['modern']);
    expect(new LookLab(store).settings.hud).toBe('modern');
  });

  it('saves, loads and removes named presets', () => {
    const store = memoryStore();
    const presets = new Presets(store);
    const dark = changeLook(DEFAULT_LOOK, { light: { darkRoom: 0 } });
    expect(presets.save('  Very dark  ', dark)).toBe(true);
    expect(presets.save('   ', dark)).toBe(false);
    const again = new Presets(store);
    expect(again.names).toEqual(['Very dark']);
    expect(again.get('Very dark')?.light.darkRoom).toBe(0);
    again.remove('Very dark');
    expect(new Presets(store).names).toEqual([]);
  });

  it('survives presets damaged in storage', () => {
    expect(new Presets(memoryStore('not json')).names).toEqual([]);
  });
});

describe('shading', () => {
  const litFloor = { kind: 'floor', lit: true, area: 'litRoom' } as const;
  const darkFloor = { kind: 'floor', lit: false, area: 'darkRoom' } as const;

  it('draws nothing unexplored, and remembered squares dim and colourless', () => {
    expect(shadeFor(litFloor, 'unseen', 0, DEFAULT_LOOK)).toEqual(HIDDEN);
    expect(shadeFor(litFloor, 'remembered', 0, DEFAULT_LOOK)).toEqual({
      brightness: DEFAULT_LOOK.memory.brightness,
      saturation: DEFAULT_LOOK.memory.colour,
    });
  });

  it('lights a lit room evenly and a dark room by the lantern, fading with distance', () => {
    expect(shadeFor(litFloor, 'visible', 6, DEFAULT_LOOK).brightness).toBe(DEFAULT_LOOK.light.litRoom);
    const near = shadeFor(darkFloor, 'visible', 1, DEFAULT_LOOK).brightness;
    const far = shadeFor(darkFloor, 'visible', 3, DEFAULT_LOOK).brightness;
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThanOrEqual(DEFAULT_LOOK.light.darkRoom);
    expect(lanternLight(10, 3)).toBe(0);
  });
});

describe('Narrator', () => {
  it('turns events into plain words', () => {
    const world = new LabWorld(testLevel, creatures.creatures, 1, 3);
    const narrator = new Narrator(world, creatures.items);
    expect(narrator.describe([{ kind: 'blocked', by: 'chasm', at: { x: 0, y: 0 } }])[0]).toMatch(/chasm/);
    expect(narrator.describe([{ kind: 'itemUnderfoot', item: 2 }])).toEqual(['There is a glittering stone here. It glints in the light.']);
    expect(narrator.describe([{ kind: 'spotted', monster: 'monster-2' }])).toEqual(['You see a jackal.']);
    expect(narrator.describe([{ kind: 'moved', actor: 'prospector', from: { x: 0, y: 0 }, to: { x: 1, y: 0 }, direction: 'east' }])).toEqual([]);
  });
});

describe('HUD words', () => {
  it('describes health in words, as the game does by default', async () => {
    const { healthInWords } = await import('../../src/lab/hud');
    expect(healthInWords(6, 6)).toBe('Unhurt');
    expect(healthInWords(5, 6)).toBe('Bruised');
    expect(healthInWords(2, 6)).toBe('Badly hurt');
    expect(healthInWords(0, 6)).toBe('Near collapse');
  });
});

describe('shading never draws what is in view darker than what is remembered', () => {
  it('holds at the lantern’s edge, even with dark rooms at nothing and memory at its brightest', () => {
    const darkFloor = { kind: 'floor', lit: false, area: 'darkRoom' } as const;
    const harsh = changeLook(DEFAULT_LOOK, { light: { darkRoom: 0, corridor: 0 }, memory: { brightness: 0.6 } });
    for (let distance = 0; distance <= harsh.lanternRadius + 0.5; distance += 0.25) {
      expect(shadeFor(darkFloor, 'visible', distance, harsh).brightness).toBeGreaterThan(shadeFor(darkFloor, 'remembered', distance, harsh).brightness);
    }
  });
});
