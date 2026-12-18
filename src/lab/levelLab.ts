import {
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { randomSeed } from '../core/random';
import { catalogue, type ModelEntry } from '../render/models/catalogue';
import { BIOMES } from '../rules/biomes';
import { MONSTERS } from '../rules/monsterStats';
import { GENERATORS, biomeIdFor, generateLevel } from '../rules/levels/generate';
import { isWalkable, type GeneratedLevel, type LevelId } from '../rules/levels/level';
import { levelAsText } from '../rules/levels/text';
import type { Knowledge } from '../rules/sight';
import { FinishMap } from '../render/finish';
import { LevelView } from '../render/levelView';
import { disposeObject, makeShadeUniform, setShade, shadeObject } from '../render/shadeMaterial';
import { WaterView, type Liquid, type LiquidSquare } from '../render/waterView';
import { biomePalette, lookOf, palettesOf, settingsFor, type LevelLook, type Overlay } from './levelLook';
import { LookLab, WALL_HEIGHTS, browserStore, type LookSettings, type Palette } from './lookSettings';
import { bannerFitting, cellDoorModel, ironDoorClosedModel, ironDoorOpenModel, torchSconceFitting, wallRingFitting } from '../render/models/mazeKit';
import { shadeFor } from './shading';

/**
 * The level prototypes: every level of the dungeon, generated from a seed
 * and drawn whole from above, so the generators can be judged and tuned.
 * Press Regenerate for a new dungeon and see how much each level varies.
 *
 * It is a developer page, opened at #levels. It draws with the look lab's
 * own renderer and the look last set in the look lab, with each biome's
 * finish and rounding from levelLooks.json.
 */

interface View {
  level: LevelId;
  seed: number;
  variant: string;
  monsters: boolean;
  items: boolean;
  scenery: boolean;
  dark: boolean;
  text: boolean;
  /** Which of the biome's suggested palettes to draw with, by id, or 'lab' for the look lab's own. */
  colours: string;
}

const MODEL_SIZE = 1.3;

export function runLevelLab(root: HTMLElement): void {
  root.hidden = true;
  document.title = 'Prospector: Level Prototypes';
  document.head.append(labStyle());
  const models = new Map<string, ModelEntry>();
  for (const section of catalogue()) for (const entry of section.entries) models.set(entry.id, entry);

  const params = new URLSearchParams(window.location.hash.replace(/^#levels=?/, ''));
  const asked = params.get('level');
  const view: View = {
    level: asked === 'sanctuary' || asked === 'vault' ? asked : Math.min(20, Math.max(1, Number(asked) || 1)),
    seed: Number(params.get('seed')) || randomSeed(),
    variant: params.get('variant') ?? '',
    monsters: true,
    items: true,
    scenery: true,
    dark: true,
    text: false,
    colours: params.get('colours') ?? '',
  };

  const page = document.createElement('div');
  page.className = 'llab';
  page.innerHTML = `<header>
      <h1>Level prototypes</h1>
      <nav class="levels"></nav>
      <div class="row">
        <button class="regenerate" title="A new dungeon: every level made again from a new seed">Regenerate</button>
        <label>Variant <select name="variant"></select></label>
        <label>Colours <select name="colours"></select></label>
        <label>Seed <input name="seed" size="11"></label>
        <label><input type="checkbox" name="monsters"> Monsters</label>
        <label><input type="checkbox" name="items"> Items</label>
        <label><input type="checkbox" name="scenery"> Scenery</label>
        <label><input type="checkbox" name="dark"> Dark as in play</label>
        <label><input type="checkbox" name="text"> Text map</label>
        <span class="links"><a href="#">Look lab</a> · <a href="#monsters">Monster lab</a> · <a href="#gallery">Gallery</a></span>
      </div>
    </header>
    <main><canvas></canvas><pre class="map" hidden></pre><section class="notes"></section></main>`;
  document.body.append(page);
  const levels = need<HTMLElement>(page, '.levels');
  const canvas = need<HTMLCanvasElement>(page, 'canvas');
  const notes = need<HTMLElement>(page, '.notes');
  const map = need<HTMLPreElement>(page, '.map');
  const variantSelect = need<HTMLSelectElement>(page, '[name=variant]');
  const colourSelect = need<HTMLSelectElement>(page, '[name=colours]');
  const seedInput = need<HTMLInputElement>(page, '[name=seed]');

  // One button per level, grouped and coloured by biome, then the two extra places.
  const levelButtons = new Map<LevelId, HTMLButtonElement>();
  const addLevel = (id: LevelId, label: string, title: string): void => {
    const button = document.createElement('button');
    button.textContent = label;
    button.title = title;
    button.dataset.biome = biomeIdFor(id);
    button.addEventListener('click', () => {
      view.level = id;
      view.variant = '';
      show();
    });
    levels.append(button);
    levelButtons.set(id, button);
  };
  for (let level = 1; level <= 20; level++) {
    const biome = BIOMES.find((b) => level >= b.levels[0] && level <= b.levels[1]);
    addLevel(level, String(level), biome?.name ?? '');
  }
  addLevel('sanctuary', 'Sanctuary', "The Not-for-Profit Oracle's sanctuary");
  addLevel('vault', 'Vault', 'The treasure vault, reached by the PLOVER jump');

  need<HTMLButtonElement>(page, '.regenerate').addEventListener('click', () => {
    view.seed = randomSeed();
    show();
  });
  colourSelect.addEventListener('change', () => {
    view.colours = colourSelect.value;
    show(false);
  });
  variantSelect.addEventListener('change', () => {
    view.variant = variantSelect.value;
    show();
  });
  seedInput.addEventListener('change', () => {
    view.seed = Number(seedInput.value) >>> 0;
    show();
  });
  for (const name of ['monsters', 'items', 'scenery', 'dark', 'text'] as const) {
    const box = need<HTMLInputElement>(page, `[name=${name}]`);
    box.checked = view[name];
    box.addEventListener('change', () => {
      view[name] = box.checked;
      show(false);
    });
  }

  // The look Steve last set in the look lab, kept in this browser, so the prototypes look as the lab does.
  const labSettings = new LookLab(browserStore('prospector.lookLab.current')).settings;
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(new Color(0x000000));
  const scene = new Scene();
  // The look lab's own lights, which only shape the models; each square's brightness comes from its shading.
  scene.add(new HemisphereLight(0xffffff, 0x6a6058, 0.62 * Math.PI));
  const sun = new DirectionalLight(0xffffff, 0.5 * Math.PI);
  sun.position.set(-0.4, 1, 0.7);
  scene.add(sun);
  const camera = new PerspectiveCamera(40, 1, 0.1, 500);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.maxPolarAngle = 1.4;
  let drawn: Group | null = null;
  let current: GeneratedLevel | null = null;
  let framedFor = '';

  function show(remake = true): void {
    const generator = GENERATORS.get(biomeIdFor(view.level));
    if (remake || !current) {
      if (!generator) {
        current = null;
        notes.innerHTML = `<p>No generator yet for ${biomeIdFor(view.level)}.</p>`;
        if (drawn) scene.remove(drawn);
        return;
      }
      current = generateLevel(view.level, view.seed, view.variant || undefined);
    }
    const level = current;
    for (const [id, button] of levelButtons) button.classList.toggle('chosen', id === view.level);
    variantSelect.innerHTML = `<option value="">Any variant</option>${(generator?.variants ?? []).map((v) => `<option>${v}</option>`).join('')}`;
    variantSelect.value = view.variant;
    // The biome's suggested palettes, first one chosen unless another is asked for, and the look lab's own.
    const suggested = palettesOf(level.biome);
    if (view.colours !== 'lab' && !suggested.some((p) => p.id === view.colours)) view.colours = suggested[0]?.id ?? 'lab';
    colourSelect.innerHTML = [...suggested.map((p, i) => `<option value="${p.id}">${String.fromCharCode(65 + i)}: ${p.name}</option>`), '<option value="lab">The look lab\'s colours</option>'].join('');
    colourSelect.value = view.colours;
    seedInput.value = String(view.seed);
    history.replaceState(null, '', `#levels=${new URLSearchParams({ level: String(view.level), seed: String(view.seed), ...(view.variant ? { variant: view.variant } : {}), colours: view.colours }).toString()}`);

    if (drawn) {
      scene.remove(drawn);
      dispose(drawn);
    }
    drawn = drawLevel(level, view, models, labSettings);
    scene.add(drawn);
    const frameKey = `${level.width}x${level.height}`;
    if (frameKey !== framedFor) {
      frame(camera, orbit, level);
      framedFor = frameKey;
    }
    map.hidden = !view.text;
    map.textContent = view.text ? levelAsText(level, view.monsters).join('\n') : '';
    notes.innerHTML = describe(level, view.seed);
  }

  renderer.setAnimationLoop(() => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    }
    orbit.update();
    (drawn?.userData.water as WaterView | undefined)?.tick(performance.now() / 1000);
    renderer.render(scene, camera);
  });

  show();

  // For screenshots and checks.
  (window as unknown as { levelLab: unknown }).levelLab = {
    ready: true,
    show: (level: LevelId, seed: number, variant = '', options: Partial<View> = {}) => {
      Object.assign(view, options, { level, seed, variant });
      for (const name of ['monsters', 'items', 'scenery', 'dark', 'text'] as const) need<HTMLInputElement>(page, `[name=${name}]`).checked = view[name];
      show();
    },
    regenerate: () => need<HTMLButtonElement>(page, '.regenerate').click(),
    /** Put the camera at a point, looking at another, for close-up checks. */
    look: (from: [number, number, number], at: [number, number, number]) => {
      camera.position.set(...from);
      orbit.target.set(...at);
      orbit.update();
    },
    current: () => (current ? { id: current.id, seed: current.seed, variant: current.variant, width: current.width, height: current.height, monsters: current.monsters.length } : null),
  };
}

/** Look down on the whole level from the south, tilted as the game's camera is. Squares are centred on whole numbers. */
function frame(camera: PerspectiveCamera, orbit: OrbitControls, level: GeneratedLevel): void {
  const cx = (level.width - 1) / 2;
  const cz = (level.height - 1) / 2;
  const span = Math.max(level.width * 0.78, level.height * 1.25);
  orbit.target.set(cx, 0, cz + level.height * 0.04);
  camera.position.set(cx, span * 1.0, cz + span * 0.7);
  orbit.update();
}

/** Knows every square, so the whole level is drawn at once. */
const ALL_SEEN = { knowledge: (): Knowledge => 'visible' };
/** The lantern is carried far off the map, so only each square's own light shows. */
const NOBODY = { x: -1000, y: -1000 };

/**
 * Draw a level with the look lab's own renderer: thin set-back walls, dug rock with rounded corners and smooth
 * tops, and the biome's finish. Then the stairs, scenery, items and monsters as the catalogue's models.
 */
function drawLevel(level: GeneratedLevel, view: View, models: ReadonlyMap<string, ModelEntry>, labSettings: LookSettings): Group {
  const group = new Group();
  const look = lookOf(level);
  const shape = settingsFor(level.biome, labSettings);
  // Out of the dark, every square is lit as a lit room is.
  const settings: LookSettings = view.dark ? shape : { ...shape, light: { litRoom: shape.light.litRoom, corridor: shape.light.litRoom, darkRoom: shape.light.litRoom } };
  const palette = biomePalette(view.colours, settings);
  const levelView = new LevelView(look.map, palette, settings, new FinishMap(look.map, look.finish));
  levelView.applySettings(settings);
  levelView.refresh({ sight: ALL_SEEN, prospector: NOBODY, settings });
  group.add(levelView.object);
  const ground = (x: number, y: number): number => levelView.groundAt(x, y);
  const shadeAt = (x: number, y: number) => shadeFor(look.map.at({ x, y }), 'visible', 1000, settings);

  // Water and lava as smooth surfaces with round shores; deep water's shore is shallow.
  const liquid = (kinds: readonly Overlay[]): LiquidSquare[] =>
    look.overlays.filter((o) => kinds.includes(o.kind)).map(({ x, y }) => ({ x, y, brightness: shadeAt(x, y).brightness }));
  const water = new WaterView(level.width, level.height, new Map<Liquid, LiquidSquare[]>([
    ['shallow', liquid(['shallowWater', 'deepWater'])],
    ['deep', liquid(['deepWater'])],
    ['lava', liquid(['lava'])],
  ]), palette.water);
  group.add(water.object);
  group.userData.water = water;

  const batches = new Batches();
  const bridges = new Set(look.overlays.filter((o) => o.kind === 'bridge').map(({ x, y }) => `${x},${y}`));
  const stone = level.biome === 'river-argand';
  const wet = new Set(look.overlays.filter((o) => o.kind === 'shallowWater' || o.kind === 'deepWater').map(({ x, y }) => `${x},${y}`));
  for (const { kind, x, y } of look.overlays) {
    if (kind === 'bridge' && stone) drawStoneBridge(batches, x, y, ground(x, y), shadeAt(x, y).brightness, bridges, wet);
    else drawOverlay(batches, kind, x, y, ground(x, y), shadeAt(x, y).brightness);
  }
  const laid = batches.meshes();
  if (laid.length > 0) group.add(...laid);

  // Each kind of model is built once for each light it stands in, then copied: a copy shares the original's shapes
  // and materials, so a level with hundreds of mushrooms or rails draws quickly.
  const built = new Map<string, Object3D | null>();
  const place = (id: string, x: number, y: number, turn: number, scale: number): void => {
    const shade = shadeAt(x, y);
    const key = `${id}|${shade.brightness.toFixed(2)}|${shade.saturation.toFixed(2)}`;
    let original = built.get(key);
    if (original === undefined) {
      original = null;
      try {
        original = (fitted(id, palette, WALL_HEIGHTS[settings.walls.height]) ?? models.get(id)?.build()) ?? null;
      } catch {
        original = null;
      }
      if (original) {
        const uniform = makeShadeUniform();
        shadeObject(original, uniform);
        setShade(uniform, shade);
      }
      built.set(key, original);
    }
    if (!original) return;
    const model = original.clone();
    model.scale.multiplyScalar(scale);
    model.position.set(x, ground(x, y), y);
    model.rotation.y = turn * (Math.PI / 2);
    group.add(model);
  };
  // The stairs up stand where the ground says so; the vault, reached by magic, has none.
  for (const { kind, x, y } of look.overlays) if (kind === 'stairsUp') place('castle-stairs-up', x, y, 0, 1);
  for (const gate of portcullises(level, look.overlays)) place(gate.id, gate.x, gate.y, gate.turn, 1);
  if (view.scenery) for (const f of level.features) place(f.id, f.x, f.y, f.turn ?? 0, 1);
  if (view.items) for (const i of level.items) place(i.id, i.x, i.y, 0, MODEL_SIZE);
  if (view.monsters) for (const m of level.monsters) place(MONSTERS[m.id]?.model ?? m.id, m.x, m.y, 0, MODEL_SIZE);
  return group;
}

/**
 * The portcullis model for each portcullis square, turned to stand across the gap: a gate with wall (or another
 * gate square) to its east and west stands east to west, and one between walls to its north and south is turned a
 * quarter. A gate is down unless a feature on one of its squares says it is raised; each gate (a run of portcullis
 * squares side by side) is otherwise down or raised by a hash of where it is, so about half are open. A square
 * with its own portcullis feature is left to that feature.
 */
function portcullises(level: GeneratedLevel, overlays: LevelLook['overlays']): { id: string; x: number; y: number; turn: number }[] {
  const squares = overlays.filter((o) => o.kind === 'portcullis');
  if (squares.length === 0) return [];
  const groundAt = (x: number, y: number) => (x >= 0 && y >= 0 && x < level.width && y < level.height ? level.squares[y * level.width + x]?.ground : 'rock');
  const solid = (x: number, y: number): boolean => {
    const g = groundAt(x, y);
    return g === undefined || g === 'portcullis' || !isWalkable(g);
  };
  const featureAt = (x: number, y: number): string | undefined => level.features.find((f) => f.x === x && f.y === y && f.id.startsWith('portcullis'))?.id;
  // Each gate's squares, joined side by side, share one state.
  const gateOf = new Map<string, string>();
  for (const { x, y } of squares) {
    if (gateOf.has(`${x},${y}`)) continue;
    const gate: { x: number; y: number }[] = [{ x, y }];
    gateOf.set(`${x},${y}`, '');
    for (let i = 0; i < gate.length; i++) {
      const here = gate[i];
      if (!here) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const key = `${here.x + dx},${here.y + dy}`;
        if (groundAt(here.x + dx, here.y + dy) !== 'portcullis' || gateOf.has(key)) continue;
        gateOf.set(key, '');
        gate.push({ x: here.x + dx, y: here.y + dy });
      }
    }
    const told = gate.map((p) => featureAt(p.x, p.y)).find((id) => id !== undefined);
    const hash = ((Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(level.seed, 83492791)) >>> 0) % 2;
    const id = told ?? (hash === 0 ? 'portcullis-closed' : 'portcullis-open');
    for (const p of gate) gateOf.set(`${p.x},${p.y}`, id);
  }
  return squares
    .filter(({ x, y }) => featureAt(x, y) === undefined)
    .map(({ x, y }) => ({ id: gateOf.get(`${x},${y}`) ?? 'portcullis-closed', x, y, turn: solid(x - 1, y) && solid(x + 1, y) ? 0 : solid(x, y - 1) && solid(x, y + 1) ? 1 : 0 }));
}

/** Instanced meshes, one per shape and material, filled square by square. */
class Batches {
  readonly #parts = new Map<string, { geometry: BufferGeometry; material: Material; matrices: Matrix4[]; colours: Color[] }>();

  add(key: string, geometry: () => BufferGeometry, material: () => Material, matrix: Matrix4, colour: number, shade = 1): void {
    let part = this.#parts.get(key);
    if (!part) {
      part = { geometry: geometry(), material: material(), matrices: [], colours: [] };
      this.#parts.set(key, part);
    }
    part.matrices.push(matrix);
    part.colours.push(new Color(colour).multiplyScalar(shade));
  }

  meshes(): InstancedMesh[] {
    return [...this.#parts.values()].map((part) => {
      const mesh = new InstancedMesh(part.geometry, part.material, part.matrices.length);
      part.matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, part.colours[i] ?? new Color(0xffffff));
      });
      return mesh;
    });
  }
}

/**
 * Kit pieces made for the gallery stand on a wall of their own, in the gallery's colours. On a level the wall is
 * already there: a fitting hangs on the level's wall alone, and a doorway takes the level's colours and height.
 */
function fitted(id: string, palette: Palette, wallHeight: number): Object3D | null {
  const fittings: Record<string, () => Object3D> = { 'torch-sconce': torchSconceFitting, 'wall-ring-chain': wallRingFitting, 'wall-banner': bannerFitting };
  const doorways: Record<string, (palette: Palette) => Object3D> = { 'cell-door': cellDoorModel, 'iron-door-closed': ironDoorClosedModel, 'iron-door-open': ironDoorOpenModel };
  const fitting = fittings[id];
  if (fitting) return fitting();
  const doorway = doorways[id];
  if (!doorway) return null;
  const model = doorway(palette);
  model.scale.y = wallHeight / WALL_HEIGHTS.tall;
  return model;
}

/** How high bridge planks lie above the floor, clear of the water under them. */
const BRIDGE_LIFT = 0.12;
const lambert = (): Material => new MeshLambertMaterial({ flatShading: true });
const UP = new Vector3(0, 1, 0);
const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, turn = 0): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(sx, sy, sz));

/** What the tile map cannot show: water, lava, rubble, webs and bridge planks, laid on their squares. */
function drawOverlay(batches: Batches, kind: Overlay, x: number, z: number, floor: number, shade: number): void {
  const wobble = (((x * 73856093) ^ (z * 19349663)) >>> 0) % 1000 / 1000;
  switch (kind) {
    case 'shallowWater':
    case 'deepWater':
    case 'lava':
      // Drawn by the water view.
      return;
    case 'rubble':
      for (let i = 0; i < 4; i++) {
        const ox = ((wobble * (i + 3) * 7) % 1) - 0.5;
        const oz = ((wobble * (i + 5) * 11) % 1) - 0.5;
        batches.add('rubble', () => new IcosahedronGeometry(0.2, 0), lambert, at(x + ox * 0.7, floor + 0.08, z + oz * 0.7, 1, 0.7, 1, i), 0x7d7268, shade);
      }
      return;
    case 'web':
      for (const turn of [Math.PI / 4, -Math.PI / 4]) {
        batches.add('web', () => new PlaneGeometry(0.95, 0.75).translate(0, 0.38, 0), () => new MeshLambertMaterial({ transparent: true, opacity: 0.4, side: DoubleSide }), at(x, floor, z, 1, 1, 1, turn), 0xe8e8f0, shade);
      }
      return;
    case 'bridge':
      batches.add('planks', () => new BoxGeometry(0.98, 0.08, 0.98).translate(0, -0.04, 0), lambert, at(x, floor + BRIDGE_LIFT, z), 0x7a6146, shade);
      return;
    case 'stairsUp':
    case 'portcullis':
      // Drawn as models.
      return;
  }
}

/** A square of the dwarves' stone bridge: a stone deck, with a parapet on each side that faces water. */
function drawStoneBridge(batches: Batches, x: number, z: number, floor: number, shade: number, bridges: ReadonlySet<string>, wet: ReadonlySet<string>): void {
  batches.add('bridge-deck', () => new BoxGeometry(1, 0.16, 1).translate(0, -0.08, 0), lambert, at(x, floor + BRIDGE_LIFT, z), 0x8d8a84, shade);
  for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    const key = `${x + dx},${z + dz}`;
    if (bridges.has(key) || !wet.has(key)) continue;
    const along = dx === 0;
    batches.add('bridge-parapet', () => new BoxGeometry(1, 0.42, 0.18).translate(0, 0.21, 0), lambert,
      at(x + dx * 0.41, floor + BRIDGE_LIFT, z + dz * 0.41, 1, 1, 1, along ? 0 : Math.PI / 2), 0xa19d95, shade);
    // A post with a cap on every other square, so the parapet reads as dressed stone.
    if ((along ? x : z) % 2 === 0) {
      batches.add('bridge-post', () => new BoxGeometry(0.3, 0.6, 0.3).translate(0, 0.3, 0), lambert,
        at(x + dx * 0.41, floor + BRIDGE_LIFT, z + dz * 0.41), 0xb3ada3, shade);
    }
  }
}

/** The side panel: what this level is, its variant and notes, and who is on it. */
function describe(level: GeneratedLevel, dungeonSeed: number): string {
  const biome = BIOMES.find((b) => b.id === level.biome)?.name ?? (level.biome === 'sanctuary' ? "The Oracle's sanctuary" : 'The treasure vault');
  const counts = new Map<string, number>();
  for (const m of level.monsters) counts.set(m.id, (counts.get(m.id) ?? 0) + 1);
  const who = [...counts].map(([id, n]) => `${MONSTERS[id]?.name ?? id}${n > 1 ? ` ×${n}` : ''}`).join(', ');
  const title = typeof level.id === 'number' ? `Level ${level.id}` : biome;
  return `<h2>${title}: ${biome}</h2>
    <p class="variant">${level.variant}</p>
    <p>${level.width} × ${level.height} squares · dungeon seed ${dungeonSeed}</p>
    <ul>${level.notes.map((n) => `<li>${n}</li>`).join('')}</ul>
    ${who ? `<p><b>Monsters</b>: ${who}</p>` : '<p>No monsters.</p>'}
    <p><b>Items</b>: ${level.items.length} · <b>Scenery</b>: ${level.features.length}</p>
    <p class="hint">Drag to turn, scroll to zoom, right-drag to slide.</p>`;
}

function dispose(group: Group): void {
  group.traverse((object) => {
    if (object instanceof InstancedMesh) object.dispose();
  });
  (group.userData.water as WaterView | undefined)?.dispose();
  disposeObject(group);
}

function need<T extends Element>(page: Element, selector: string): T {
  const found = page.querySelector<T>(selector);
  if (!found) throw new Error(`The page is missing ${selector}`);
  return found;
}

function labStyle(): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = `
    .llab { position: fixed; inset: 0; display: grid; grid-template-rows: auto 1fr; color: #eee4d6; font: 14px/1.35 system-ui, sans-serif; background: #07060a; }
    .llab header { padding: 0.5rem 0.8rem; background: #14110e; border-bottom: 1px solid #3a322a; }
    .llab h1 { display: inline; color: #ffc21f; font-size: 1.15rem; margin: 0 1rem 0 0; }
    .llab .levels { display: inline-flex; flex-wrap: wrap; gap: 0.25rem; vertical-align: middle; }
    .llab .levels button { min-width: 2.1rem; padding: 0.15rem 0.4rem; border-radius: 0.25rem; border: 1px solid #5a4e42; background: #221d18; color: #eee4d6; cursor: pointer; font: inherit; }
    .llab .levels button.chosen { background: #ffc21f; color: #14110e; border-color: #ffc21f; }
    .llab .levels button[data-biome="mine-town"], .llab .levels button[data-biome="river-argand"], .llab .levels button[data-biome="mushroom-forest"],
    .llab .levels button[data-biome="twisting-caves"], .llab .levels button[data-biome="fire-deep"], .llab .levels button[data-biome="temple"] { border-color: #8a7a52; }
    .llab .row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 1rem; margin-top: 0.45rem; }
    .llab .regenerate { font: 600 15px system-ui, sans-serif; padding: 0.3rem 1rem; border-radius: 0.3rem; border: 0; background: #ffc21f; color: #14110e; cursor: pointer; }
    .llab .regenerate:hover { background: #ffd65a; }
    .llab select, .llab input[name=seed] { background: #221d18; color: #eee4d6; border: 1px solid #5a4e42; border-radius: 0.2rem; font: inherit; }
    .llab .links a { color: #ffc21f; }
    .llab main { position: relative; overflow: hidden; }
    .llab canvas { width: 100%; height: 100%; display: block; }
    .llab .notes { position: absolute; top: 0.7rem; right: 0.7rem; width: 20rem; max-height: calc(100% - 1.4rem); overflow-y: auto; background: #0d0b0add; border: 1px solid #3a322a; border-radius: 0.4rem; padding: 0.5rem 0.8rem; font-size: 13px; }
    .llab .notes h2 { margin: 0 0 0.2rem; color: #f2e2c4; font-size: 1.05rem; }
    .llab .notes .variant { color: #ffc21f; margin: 0 0 0.3rem; text-transform: capitalize; }
    .llab .notes p { margin: 0 0 0.35rem; }
    .llab .notes ul { margin: 0 0 0.4rem; padding-left: 1.1rem; color: #c8baa4; }
    .llab .notes .hint { color: #8a7c6a; font-size: 12px; }
    .llab .map { position: absolute; left: 0.7rem; top: 0.7rem; margin: 0; max-width: calc(100% - 23rem); max-height: calc(100% - 1.4rem); overflow: auto; background: #0d0b0ae8; border: 1px solid #3a322a; border-radius: 0.4rem; padding: 0.5rem; font: 11px/1.05 ui-monospace, monospace; color: #d8cdb8; }
  `;
  return style;
}
