import {
  DEFAULT_LOOK,
  PALETTES,
  RANGES,
  SURFACES,
  paletteFor,
  type LookChange,
  type LookLab,
  type LookSettings,
  type Presets,
} from './lookSettings';

/** One control on the panel: how to read its value from the settings, and the change it asks for. */
type Control =
  | {
      readonly type: 'choice';
      readonly label: string;
      readonly options: readonly (readonly [string, string])[];
      readonly get: (s: LookSettings) => string;
      readonly set: (value: string) => LookChange;
    }
  | {
      readonly type: 'toggle';
      readonly label: string;
      readonly get: (s: LookSettings) => boolean;
      readonly set: (value: boolean) => LookChange;
    }
  | {
      readonly type: 'slider';
      readonly label: string;
      readonly range: readonly [number, number];
      readonly step: number;
      readonly show: (value: number) => string;
      readonly get: (s: LookSettings) => number;
      readonly set: (value: number) => LookChange;
      readonly disabled?: (s: LookSettings) => boolean;
    }
  | {
      readonly type: 'colour';
      readonly label: string;
      readonly get: (s: LookSettings) => string;
      readonly set: (value: string) => LookChange;
      /** The settings with this colour back to the palette's own. */
      readonly reset: (s: LookSettings) => LookSettings;
    };

const percent = (value: number): string => `${Math.round(value * 100)}%`;

/** A size in squares, as the panel shows it. */
const squares = (v: number): string => `${v.toFixed(2)} of a square`;

/** The panel's sections and controls, in order. */
const SECTIONS: readonly (readonly [string, readonly Control[]])[] = [
  ['Camera', [
    { type: 'choice', label: 'View', options: [['topDown', 'Straight down'], ['tilted', 'Tilted']], get: (s) => s.camera.view, set: (v) => ({ camera: { view: v as LookSettings['camera']['view'] } }) },
    { type: 'slider', label: 'Tilt', range: RANGES.tilt, step: 1, show: (v) => `${v}°`, get: (s) => s.camera.tilt, set: (v) => ({ camera: { tilt: v } }), disabled: (s) => s.camera.view === 'topDown' },
    { type: 'toggle', label: 'Perspective', get: (s) => s.camera.perspective, set: (v) => ({ camera: { perspective: v } }) },
  ]],
  ['Walls', [
    { type: 'choice', label: 'Height', options: [['tall', 'Tall'], ['full', 'Full'], ['half', 'Half'], ['low', 'Low']], get: (s) => s.walls.height, set: (v) => ({ walls: { height: v as LookSettings['walls']['height'] } }) },
    { type: 'choice', label: 'Tops', options: [['fade', 'Fade into the dark'], ['hard', 'Hard edge']], get: (s) => s.walls.tops, set: (v) => ({ walls: { tops: v as LookSettings['walls']['tops'] } }) },
  ]],
  ['Dug corridors', [
    { type: 'slider', label: 'Corner rounding', range: RANGES.dugRounding, step: 0.01, show: squares, get: (s) => s.dug.rounding, set: (v) => ({ dug: { rounding: v } }) },
    { type: 'slider', label: 'Rock roughness', range: RANGES.dugRoughness, step: 0.01, show: squares, get: (s) => s.dug.roughness, set: (v) => ({ dug: { roughness: v } }) },
    { type: 'slider', label: 'Floor bumps', range: RANGES.dugBumps, step: 0.005, show: squares, get: (s) => s.dug.bumps, set: (v) => ({ dug: { bumps: v } }) },
    { type: 'slider', label: 'Top edge roughness', range: RANGES.dugTopEdge, step: 0.05, show: (v) => `${Math.round(v * 100)}%`, get: (s) => s.dug.topEdge, set: (v) => ({ dug: { topEdge: v } }) },
  ]],
  ['Pillars', [
    { type: 'slider', label: 'Waist', range: RANGES.pillarWaist, step: 0.01, show: squares, get: (s) => s.pillar.waist, set: (v) => ({ pillar: { waist: v } }) },
    { type: 'slider', label: 'Foot', range: RANGES.pillarFoot, step: 0.01, show: squares, get: (s) => s.pillar.foot, set: (v) => ({ pillar: { foot: v } }) },
    { type: 'slider', label: 'Top', range: RANGES.pillarTop, step: 0.01, show: squares, get: (s) => s.pillar.top, set: (v) => ({ pillar: { top: v } }) },
    { type: 'slider', label: 'Flare height', range: RANGES.pillarFlare, step: 0.01, show: squares, get: (s) => s.pillar.flare, set: (v) => ({ pillar: { flare: v } }) },
  ]],
  ['Grid', [
    { type: 'toggle', label: 'Gaps between tiles', get: (s) => s.grid.gaps, set: (v) => ({ grid: { gaps: v } }) },
    { type: 'slider', label: 'Grid lines', range: RANGES.lineStrength, step: 0.05, show: percent, get: (s) => s.grid.lineStrength, set: (v) => ({ grid: { lineStrength: v } }) },
    { type: 'toggle', label: 'Highlight squares in reach', get: (s) => s.grid.reach, set: (v) => ({ grid: { reach: v } }) },
    { type: 'toggle', label: 'Highlight the target and the walk to it', get: (s) => s.grid.target, set: (v) => ({ grid: { target: v } }) },
  ]],
  ['Light', [
    { type: 'slider', label: 'Lit rooms', range: RANGES.litRoom, step: 0.05, show: percent, get: (s) => s.light.litRoom, set: (v) => ({ light: { litRoom: v } }) },
    { type: 'slider', label: 'Corridors', range: RANGES.corridor, step: 0.05, show: percent, get: (s) => s.light.corridor, set: (v) => ({ light: { corridor: v } }) },
    { type: 'slider', label: 'Dark rooms', range: RANGES.darkRoom, step: 0.05, show: percent, get: (s) => s.light.darkRoom, set: (v) => ({ light: { darkRoom: v } }) },
    { type: 'slider', label: 'Lantern radius', range: RANGES.lanternRadius, step: 1, show: (v) => `${v} ${v === 1 ? 'square' : 'squares'}`, get: (s) => s.lanternRadius, set: (v) => ({ lanternRadius: v }) },
  ]],
  ['Remembered areas', [
    { type: 'slider', label: 'Brightness', range: RANGES.memoryBrightness, step: 0.05, show: percent, get: (s) => s.memory.brightness, set: (v) => ({ memory: { brightness: v } }) },
    { type: 'slider', label: 'Colour kept', range: RANGES.memoryColour, step: 0.05, show: percent, get: (s) => s.memory.colour, set: (v) => ({ memory: { colour: v } }) },
  ]],
  ['Palette and HUD', [
    { type: 'choice', label: 'Palette', options: Object.entries(PALETTES).map(([id, p]) => [id, p.name] as const), get: (s) => s.palette, set: (v) => ({ palette: v }) },
    { type: 'choice', label: 'HUD layout', options: [['classic', 'Classic side panel and log'], ['modern', 'Modern overlay'], ['hybrid', 'Hybrid']], get: (s) => s.hud, set: (v) => ({ hud: v as LookSettings['hud'] }) },
    { type: 'toggle', label: 'Show each monster’s letter', get: (s) => s.letters, set: (v) => ({ letters: v }) },
  ]],
  ['Colours', SURFACES.map(([surface, label]): Control => ({
    type: 'colour',
    label,
    get: (s) => paletteFor(s)[surface],
    set: (v) => ({ colours: { [surface]: v } }),
    reset: (s) => ({ ...s, colours: Object.fromEntries(Object.entries(s.colours).filter(([key]) => key !== surface)) }),
  }))],
];

/**
 * The look lab's settings panel. Every control changes the look at once,
 * with no reload. Settings can be saved as named presets, loaded again, and
 * compared by flipping between two of them.
 */
export class SettingsPanel {
  readonly #root: HTMLElement;
  readonly #lab: LookLab;
  readonly #presets: Presets;
  readonly #syncs: ((s: LookSettings) => void)[] = [];
  readonly #presetLists: HTMLSelectElement[] = [];
  #showingA = false;

  constructor(root: HTMLElement, lab: LookLab, presets: Presets) {
    this.#root = root;
    this.#lab = lab;
    this.#presets = presets;
    const title = heading('h2', 'Look lab');
    // A right click on the title puts every setting back to its starting value.
    title.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.#lab.replace(DEFAULT_LOOK);
    });
    root.replaceChildren(
      title,
      note('Every change shows at once. Press ` (the key left of 1) to hide or show this panel. Right-click a control to put it back to its starting value, or the title to put them all back.'),
    );
    for (const [title, controls] of SECTIONS) {
      const section = element('section');
      section.append(heading('h3', title));
      for (const control of controls) section.append(this.#control(control));
      if (title === 'Palette and HUD') section.append(this.#paletteNote());
      if (title === 'Colours') {
        section.append(button("Back to the palette's colours", () => this.#lab.replace({ ...this.#lab.settings, colours: {} })));
      }
      root.append(section);
    }
    root.append(this.#presetSection());
    lab.changed.connect((settings) => this.#sync(settings));
    presets.changed.connect(() => this.#refreshPresetLists());
    this.#sync(lab.settings);
    this.#refreshPresetLists();
  }

  get open(): boolean {
    return !this.#root.hidden;
  }

  toggle(open = this.#root.hidden): void {
    this.#root.hidden = !open;
  }

  #control(control: Control): HTMLElement {
    const row = element('label', 'row');
    const name = element('span', 'name');
    name.textContent = control.label;
    // A right click puts the control back to its starting value.
    row.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      this.#reset(control);
    });
    if (control.type === 'toggle') {
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.addEventListener('change', () => {
        this.#lab.change(control.set(box.checked));
        box.blur();
      });
      this.#syncs.push((s) => {
        box.checked = control.get(s);
      });
      row.classList.add('toggle');
      row.append(box, name);
      return row;
    }
    if (control.type === 'colour') {
      const picker = document.createElement('input');
      picker.type = 'color';
      picker.addEventListener('input', () => this.#lab.change(control.set(picker.value)));
      picker.addEventListener('change', () => picker.blur());
      this.#syncs.push((s) => {
        picker.value = control.get(s);
      });
      row.append(name, picker);
      return row;
    }
    if (control.type === 'choice') {
      const select = document.createElement('select');
      for (const [value, text] of control.options) select.append(option(value, text));
      select.addEventListener('change', () => {
        this.#lab.change(control.set(select.value));
        select.blur();
      });
      this.#syncs.push((s) => {
        select.value = control.get(s);
      });
      row.append(name, select);
      return row;
    }
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = String(control.range[0]);
    slider.max = String(control.range[1]);
    slider.step = String(control.step);
    const value = element('span', 'value');
    slider.addEventListener('input', () => this.#lab.change(control.set(Number(slider.value))));
    // Hand the arrow keys back to the game once the slider is let go.
    slider.addEventListener('pointerup', () => slider.blur());
    this.#syncs.push((s) => {
      const current = control.get(s);
      slider.value = String(current);
      value.textContent = control.show(current);
      slider.disabled = control.disabled?.(s) ?? false;
    });
    row.append(name, value, slider);
    return row;
  }

  #reset(control: Control): void {
    switch (control.type) {
      case 'colour':
        this.#lab.replace(control.reset(this.#lab.settings));
        return;
      case 'toggle':
        this.#lab.change(control.set(control.get(DEFAULT_LOOK)));
        return;
      case 'choice':
        this.#lab.change(control.set(control.get(DEFAULT_LOOK)));
        return;
      case 'slider':
        this.#lab.change(control.set(control.get(DEFAULT_LOOK)));
        return;
    }
  }

  #paletteNote(): HTMLElement {
    const about = note('');
    this.#syncs.push((s) => {
      about.textContent = PALETTES[s.palette]?.about ?? '';
    });
    return about;
  }

  #presetSection(): HTMLElement {
    const section = element('section', 'presets');
    section.append(heading('h3', 'Presets'));

    const nameBox = document.createElement('input');
    nameBox.type = 'text';
    nameBox.placeholder = 'Name this look';
    nameBox.id = 'preset-name';
    const save = button('Save', () => {
      if (this.#presets.save(nameBox.value, this.#lab.settings)) nameBox.value = '';
    });
    save.id = 'preset-save';
    nameBox.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') save.click();
    });
    section.append(row(nameBox, save));

    const saved = this.#presetList('preset-list');
    const load = button('Load', () => {
      const settings = this.#presets.get(saved.value);
      if (settings) this.#lab.replace(settings);
    });
    load.id = 'preset-load';
    const remove = button('Delete', () => {
      if (saved.value) this.#presets.remove(saved.value);
    });
    section.append(row(saved, load, remove));

    section.append(note('Compare: pick two presets, then flip between them.'));
    const a = this.#presetList('compare-a');
    const b = this.#presetList('compare-b');
    const flip = button('Show A', () => {
      const name = this.#showingA ? b.value : a.value;
      const settings = this.#presets.get(name);
      if (!settings) return;
      this.#showingA = !this.#showingA;
      this.#lab.replace(settings);
      flip.textContent = this.#showingA ? 'Showing A: show B' : 'Showing B: show A';
    });
    flip.id = 'compare-flip';
    section.append(row(labelled('A', a), labelled('B', b)), flip);
    return section;
  }

  #presetList(id: string): HTMLSelectElement {
    const select = document.createElement('select');
    select.id = id;
    select.addEventListener('change', () => select.blur());
    this.#presetLists.push(select);
    return select;
  }

  #refreshPresetLists(): void {
    const names = this.#presets.names;
    this.#presetLists.forEach((select, i) => {
      const keep = select.value;
      select.replaceChildren(...(names.length ? names.map((name) => option(name, name)) : [option('', 'No presets yet')]));
      // The compare lists start on different presets, so a flip shows a difference.
      select.value = names.includes(keep) ? keep : (names[i === 2 ? 1 : 0] ?? names[0] ?? '');
    });
  }

  #sync(settings: LookSettings): void {
    for (const sync of this.#syncs) sync(settings);
  }
}

function element(tag: string, className?: string): HTMLElement {
  const made = document.createElement(tag);
  if (className) made.className = className;
  return made;
}

function heading(tag: 'h2' | 'h3', text: string): HTMLElement {
  const made = element(tag);
  made.textContent = text;
  return made;
}

function note(text: string): HTMLElement {
  const made = element('p', 'note');
  made.textContent = text;
  return made;
}

function option(value: string, text: string): HTMLOptionElement {
  const made = document.createElement('option');
  made.value = value;
  made.textContent = text;
  return made;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const made = document.createElement('button');
  made.type = 'button';
  made.textContent = text;
  made.addEventListener('click', () => {
    onClick();
    made.blur();
  });
  return made;
}

function row(...children: HTMLElement[]): HTMLElement {
  const made = element('div', 'row inline');
  made.append(...children);
  return made;
}

function labelled(text: string, child: HTMLElement): HTMLElement {
  const made = element('label', 'pair');
  made.append(text, child);
  return made;
}
