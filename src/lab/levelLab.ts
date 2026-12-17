import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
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
import type { GeneratedLevel, Ground, LevelId, Square } from '../rules/levels/level';
import { levelAsText } from '../rules/levels/text';

/**
 * The level prototypes: every level of the dungeon, generated from a seed
 * and drawn whole from above, so the generators can be judged and tuned.
 * Press Regenerate for a new dungeon and see how much each level varies.
 *
 * It is a developer page, opened at #levels. The drawing is plain on
 * purpose: flat slabs, blocks and the catalogue's models, so the layout
 * reads clearly. The look lab sets the finished look.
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
}

/** Colours for the plain drawing: how each kind of making reads. */
const MADE_FLOOR = { built: 0x8a8f98, dug: 0x7a6a58, natural: 0x5e5a52 } as const;
const MADE_WALL = { built: 0xa7a199, dug: 0x6b5a48, natural: 0x4a4540 } as const;
const CORRIDOR = 0x6c6156;
const DARK_SHADE = 0.3;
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
  };

  const page = document.createElement('div');
  page.className = 'llab';
  page.innerHTML = `<header>
      <h1>Level prototypes</h1>
      <nav class="levels"></nav>
      <div class="row">
        <button class="regenerate" title="A new dungeon: every level made again from a new seed">Regenerate</button>
        <label>Variant <select name="variant"></select></label>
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

  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(new Color(0x07060a));
  const scene = new Scene();
  scene.add(new HemisphereLight(0xfff4e0, 0x403830, 0.7 * Math.PI));
  const sun = new DirectionalLight(0xffffff, 0.45 * Math.PI);
  sun.position.set(-20, 40, 25);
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
    seedInput.value = String(view.seed);
    history.replaceState(null, '', `#levels=${new URLSearchParams({ level: String(view.level), seed: String(view.seed), ...(view.variant ? { variant: view.variant } : {}) }).toString()}`);

    if (drawn) {
      scene.remove(drawn);
      dispose(drawn);
    }
    drawn = drawLevel(level, view, models);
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
    current: () => (current ? { id: current.id, seed: current.seed, variant: current.variant, width: current.width, height: current.height, monsters: current.monsters.length } : null),
  };
}

/** Look down on the whole level from the south, tilted as the game's camera is. */
function frame(camera: PerspectiveCamera, orbit: OrbitControls, level: GeneratedLevel): void {
  const cx = level.width / 2;
  const cz = level.height / 2;
  const span = Math.max(level.width * 0.78, level.height * 1.25);
  orbit.target.set(cx, 0, cz + level.height * 0.04);
  camera.position.set(cx, span * 1.0, cz + span * 0.7);
  orbit.update();
}

/** Draw a level plainly: ground as instanced slabs and blocks, then scenery, items and monsters as models. */
function drawLevel(level: GeneratedLevel, view: View, models: ReadonlyMap<string, ModelEntry>): Group {
  const group = new Group();
  const batches = new Batches();
  const squareAt = (x: number, y: number): Square | undefined =>
    x >= 0 && y >= 0 && x < level.width && y < level.height ? level.squares[y * level.width + x] : undefined;

  for (let y = 0; y < level.height; y++) {
    for (let x = 0; x < level.width; x++) {
      const square = squareAt(x, y);
      if (!square || square.ground === 'rock') continue;
      const shade = view.dark && !square.lit ? DARK_SHADE : 1;
      drawSquare(batches, square, x, y, shade, (dx, dy) => squareAt(x + dx, y + dy)?.ground ?? 'rock');
    }
  }
  group.add(...batches.meshes());

  const place = (id: string, x: number, y: number, turn: number, scale: number, cache: Map<string, Object3D | null>): void => {
    let model = cache.get(id);
    if (model === undefined) {
      const entry = models.get(id);
      try {
        model = entry ? entry.build() : null;
      } catch {
        model = null;
      }
      cache.set(id, model);
    }
    if (!model) return;
    const copy = model.clone();
    copy.scale.multiplyScalar(scale);
    copy.position.set(x + 0.5, 0, y + 0.5);
    copy.rotation.y = turn * (Math.PI / 2);
    group.add(copy);
  };
  const cache = new Map<string, Object3D | null>();
  // The stairs, as the catalogue draws them.
  place('castle-stairs-up', level.start.x, level.start.y, 0, 1, cache);
  if (level.exit) place('stairs', level.exit.x, level.exit.y, 0, 1, cache);
  if (view.scenery) for (const f of level.features) place(f.id, f.x, f.y, f.turn ?? 0, 1, cache);
  if (view.items) for (const i of level.items) place(i.id, i.x, i.y, 0, MODEL_SIZE, cache);
  if (view.monsters) for (const m of level.monsters) place(MONSTERS[m.id]?.model ?? m.id, m.x, m.y, 0, MODEL_SIZE, cache);
  return group;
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

const slab = (): BufferGeometry => new BoxGeometry(0.96, 0.1, 0.96).translate(0, -0.05, 0);
const block = (): BufferGeometry => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const plane = (): BufferGeometry => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const lambert = (): Material => new MeshLambertMaterial({ flatShading: true });
const UP = new Vector3(0, 1, 0);
const at = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, turn = 0): Matrix4 =>
  new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(sx, sy, sz));

/** One square's ground. `near` gives the ground of a neighbour, for doors and wall heights. */
function drawSquare(batches: Batches, square: Square, x: number, y: number, shade: number, near: (dx: number, dy: number) => Ground): void {
  const cx = x + 0.5;
  const cz = y + 0.5;
  const floorColour = square.ground === 'corridor' ? CORRIDOR : MADE_FLOOR[square.made];
  const floor = (colour = floorColour): void => batches.add('slab', slab, lambert, at(cx, 0, cz), colour, shade);
  // A small wobble so natural rock and rough walls do not look machined.
  const wobble = ((x * 73856093) ^ (y * 19349663)) % 1000 / 1000;
  switch (square.ground) {
    case 'wall': {
      const height = square.made === 'built' ? 1.1 : 0.85 + wobble * 0.5;
      batches.add(`wall`, block, lambert, at(cx, 0, cz, 1, height, 1), MADE_WALL[square.made], shade);
      return;
    }
    case 'secretDoor':
      batches.add('wall', block, lambert, at(cx, 0, cz, 1, 1.1, 1), 0x9a8f7a, shade);
      return;
    case 'floor':
    case 'corridor':
      floor();
      return;
    case 'door': {
      floor();
      const across = near(-1, 0) === 'wall' || near(1, 0) === 'wall';
      batches.add('door', () => new BoxGeometry(0.9, 0.95, 0.12).translate(0, 0.475, 0), lambert, at(cx, 0, cz, 1, 1, 1, across ? 0 : Math.PI / 2), 0x8a5a2e, shade);
      return;
    }
    case 'stairsUp':
    case 'stairsDown':
      floor();
      return;
    case 'chasm':
      batches.add('chasm', plane, () => new MeshBasicMaterial({ color: 0xffffff }), at(cx, -2.2, cz), 0x0d0c12, 1);
      return;
    case 'shallowWater':
      floor(0x5d6a70);
      batches.add('water', plane, () => new MeshLambertMaterial({ transparent: true, opacity: 0.55, side: DoubleSide }), at(cx, 0.03, cz), 0x3f86b8, shade);
      return;
    case 'deepWater':
      batches.add('deep', plane, () => new MeshLambertMaterial({ transparent: true, opacity: 0.85 }), at(cx, -0.25, cz), 0x1c4f86, shade);
      batches.add('bed', plane, lambert, at(cx, -0.9, cz), 0x30383c, shade);
      return;
    case 'lava':
      batches.add('lava', plane, () => new MeshBasicMaterial({ color: 0xffffff }), at(cx, -0.12, cz), wobble > 0.5 ? 0xff6a1a : 0xff8c2a, 1);
      return;
    case 'bridge':
      batches.add('bridge', slab, lambert, at(cx, 0, cz, 1.04, 1.6, 1.04), square.made === 'natural' ? 0x2c2628 : 0x9a8e7c, shade);
      return;
    case 'rubble':
      floor();
      for (let i = 0; i < 3; i++) {
        const ox = ((wobble * (i + 3) * 7) % 1) - 0.5;
        const oz = ((wobble * (i + 5) * 11) % 1) - 0.5;
        batches.add('rubble', () => new IcosahedronGeometry(0.22, 0), lambert, at(cx + ox * 0.6, 0.12, cz + oz * 0.6, 1, 0.8, 1, i), 0x7d7268, shade);
      }
      return;
    case 'pillar':
      floor();
      batches.add('pillar', () => new CylinderGeometry(0.32, 0.36, 1.4, 8).translate(0, 0.7, 0), lambert, at(cx, 0, cz), MADE_WALL[square.made === 'built' ? 'built' : 'natural'], shade);
      return;
    case 'web':
      floor();
      batches.add('web', () => new PlaneGeometry(0.95, 0.7).translate(0, 0.35, 0), () => new MeshLambertMaterial({ transparent: true, opacity: 0.45, side: DoubleSide }), at(cx, 0, cz, 1, 1, 1, Math.PI / 4), 0xe8e8f0, shade);
      batches.add('web', () => new PlaneGeometry(0.95, 0.7).translate(0, 0.35, 0), () => new MeshLambertMaterial({ transparent: true, opacity: 0.45, side: DoubleSide }), at(cx, 0, cz, 1, 1, 1, -Math.PI / 4), 0xe8e8f0, shade);
      return;
    case 'portcullis': {
      floor();
      const across = near(-1, 0) === 'wall' || near(1, 0) === 'wall';
      for (let i = -2; i <= 2; i++) {
        const offset = i * 0.18;
        batches.add('bars', () => new BoxGeometry(0.05, 1.05, 0.05).translate(0, 0.52, 0), lambert, at(cx + (across ? offset : 0), 0, cz + (across ? 0 : offset)), 0x3c3f44, shade);
      }
      return;
    }
    case 'rock':
      return;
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
