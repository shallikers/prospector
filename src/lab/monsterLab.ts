import {
  AmbientLight,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import scales from '../data/monsterScales.json';
import { floorGeometry, squareOutline, wallGeometry } from '../render/models/features';
import { catalogue, type ModelEntry } from '../render/models/catalogue';
import { prospectorModel } from '../render/models/creatures';
import { BIOMES, spareMonsters } from '../rules/biomes';
import { MONSTERS, SPECIALS, inWords, monsterStats, type MonsterDefinition } from '../rules/monsterStats';
import { LookLab, browserStore, paletteFor, type Palette } from './lookSettings';

/**
 * The monster lab: the second look lab. One monster at a time stands in a
 * small dungeon room with the prospector beside it, so it can be judged as
 * the player will meet it: its size, its outline in a lit room and in
 * lantern light, its group, and its numbers at any level in its band.
 *
 * It is a developer page, opened at #monsters, and works only with the
 * mouse: it is a lab, not part of the game, so it has no game actions.
 */

type Light = 'lit' | 'lantern';

/** The room: squares from -ROOM to +ROOM each way, with walls along the north and west. */
const ROOM = 3;
const HERO = scales.prospectorAtStart;

interface State {
  id: string;
  level: number;
  light: Light;
  pack: boolean;
  turning: boolean;
  size: number;
}

export function runMonsterLab(root: HTMLElement): void {
  const look = new LookLab(browserStore('prospector.lookLab.current'));
  const palette = paletteFor(look.settings);
  const models = new Map<string, ModelEntry>();
  for (const section of catalogue()) for (const entry of section.entries) models.set(entry.id, entry);

  document.title = 'Prospector: Monster Lab';
  root.hidden = true;
  document.head.append(labStyle());
  const page = document.createElement('div');
  page.className = 'mlab';
  page.innerHTML = `<aside><h1>Monster lab</h1><p>Each biome's shortlist, then the spares. <a href="#">Look lab</a> · <a href="#gallery">Gallery</a> · <a href="#levels">Levels</a></p><div class="list"></div></aside>
    <main><canvas></canvas><section class="card"></section><div class="controls"></div></main>`;
  document.body.append(page);
  const list = need<HTMLElement>(page, '.list');
  const canvas = need<HTMLCanvasElement>(page, 'canvas');
  const card = need<HTMLElement>(page, '.card');
  const controls = need<HTMLElement>(page, '.controls');

  const fromHash = decodeURIComponent(window.location.hash.replace(/^#monsters=?/, ''));
  const first = MONSTERS[fromHash] ? fromHash : (BIOMES[0]?.monsters[0] ?? 'sewer-rat');
  const state: State = { id: first, level: MONSTERS[first]?.band[0] ?? 1, light: 'lit', pack: false, turning: true, size: look.settings.modelSize };

  // The list: one group per biome, then the spares.
  const buttons = new Map<string, HTMLButtonElement>();
  const addGroup = (title: string, ids: readonly string[], neutral: readonly string[] = []): void => {
    const heading = document.createElement('h2');
    heading.textContent = title;
    list.append(heading);
    for (const id of [...ids, ...neutral]) {
      const monster = MONSTERS[id];
      if (!monster) continue;
      const button = document.createElement('button');
      button.innerHTML = `<span class="letter">${monster.letter}</span> ${monster.name}${neutral.includes(id) ? ' <i>neutral</i>' : ''}`;
      button.addEventListener('click', () => choose(id));
      list.append(button);
      if (!buttons.has(id)) buttons.set(id, button);
    }
  };
  for (const biome of BIOMES) {
    const [from, to] = biome.levels;
    addGroup(`${biome.name}, ${from === to ? from : `${from}–${to}`}`, biome.monsters, biome.neutral);
  }
  addGroup('Spares', spareMonsters());

  // The scene: a small room, the prospector, and the monster on the middle square.
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(new Color(0x0c0a09));
  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, 0.05, 100);
  camera.position.set(0.8, 5, 6.4);
  const orbit = new OrbitControls(camera, canvas);
  orbit.target.set(-0.4, 0.4, 0);
  orbit.minDistance = 1.5;
  orbit.maxDistance = 14;
  orbit.maxPolarAngle = 1.45;
  orbit.enableDamping = true;
  orbit.update();

  scene.add(room(palette));
  const lights = makeLights();
  scene.add(lights.group);
  const hero = prospectorModel();
  hero.position.set(-2, 0, 0.5);
  hero.rotation.y = Math.PI / 2;
  scene.add(hero);
  const stand = new Group();
  scene.add(stand);

  function choose(id: string): void {
    const monster = MONSTERS[id];
    if (!monster) return;
    if (id !== state.id) state.level = monster.band[0];
    state.id = id;
    history.replaceState(null, '', `#monsters=${encodeURIComponent(id)}`);
    for (const [key, button] of buttons) button.classList.toggle('chosen', key === id);
    buttons.get(id)?.scrollIntoView({ block: 'nearest' });
    rebuild();
  }

  function rebuild(): void {
    const monster = MONSTERS[state.id];
    const entry = models.get(monster?.model ?? state.id) ?? models.get(state.id);
    if (!monster || !entry) return;
    stand.clear();
    const stats = monsterStats(monster, state.level);
    const count = state.pack ? stats.pack[1] : 1;
    for (const [x, z] of packSpots(count)) {
      const model = entry.build();
      model.scale.multiplyScalar(state.size);
      model.position.set(x, 0, z);
      // A crowd faces the prospector; a lone monster turns on its spot.
      model.rotation.y = count > 1 ? -Math.PI / 2 + (x + z) * 0.15 : 0;
      model.userData.flies = monster.specials.includes('flies');
      model.userData.base = model.position.y;
      stand.add(model);
    }
    hero.scale.setScalar(state.size);
    lights.set(state.light, hero.position);
    card.innerHTML = describe(monster, state.level, count);
    drawControls(monster);
  }

  function drawControls(monster: MonsterDefinition): void {
    const [from, to] = monster.band;
    controls.innerHTML = `
      <label>Level <input type="range" name="level" min="${from}" max="${to}" step="1" value="${state.level}" ${from === to ? 'disabled' : ''}> <b>${state.level}</b></label>
      <label>Light <select name="light"><option value="lit">Lit room</option><option value="lantern">Lantern only</option></select></label>
      <label><input type="checkbox" name="pack" ${state.pack ? 'checked' : ''}> Show the whole group</label>
      <label><input type="checkbox" name="turning" ${state.turning ? 'checked' : ''}> Turn</label>
      <label>Model size <input type="range" name="size" min="0.8" max="2" step="0.05" value="${state.size}"> <b>${state.size.toFixed(2)}</b></label>`;
    const light = controls.querySelector<HTMLSelectElement>('[name=light]');
    if (light) light.value = state.light;
    controls.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select').forEach((input) => {
      input.addEventListener('input', () => {
        if (input.name === 'level') state.level = Number(input.value);
        if (input.name === 'size') state.size = Number(input.value);
        if (input.name === 'light') state.light = input.value === 'lantern' ? 'lantern' : 'lit';
        if (input instanceof HTMLInputElement && input.name === 'pack') state.pack = input.checked;
        if (input instanceof HTMLInputElement && input.name === 'turning') state.turning = input.checked;
        rebuild();
      });
    });
  }

  let last = performance.now();
  let held = false;
  renderer.setAnimationLoop((now: number) => {
    const step = Math.min(0.1, (now - last) / 1000);
    last = now;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
    }
    if (!held) animate(stand, now / 1000, step, state.turning && !state.pack);
    orbit.update();
    renderer.render(scene, camera);
  });

  choose(first);

  // For screenshots and checks.
  (window as unknown as { monsterLab: unknown }).monsterLab = {
    ready: true,
    show: (id: string, options: Partial<State> = {}) => {
      Object.assign(state, options);
      choose(id);
      if (options.level !== undefined) {
        state.level = options.level;
        rebuild();
      }
    },
    hold: (angle: number) => {
      held = true;
      for (const child of stand.children) child.rotation.y = angle;
    },
    count: () => stand.children.length,
  };
}

/** A part of the page that must be there. */
function need<T extends Element>(page: Element, selector: string): T {
  const found = page.querySelector<T>(selector);
  if (!found) throw new Error(`The page is missing ${selector}`);
  return found;
}

/** The squares a group stands on, around the middle square, nearest first. */
function packSpots(count: number): [number, number][] {
  const spots: [number, number][] = [[0, 0], [1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [2, 0], [-1, -1], [-1, 1], [2, 1], [2, -1], [0, 2], [0, -2], [1, 2]];
  return spots.slice(0, Math.max(1, count));
}

/** Breathing for those that walk, bobbing for those that fly, and a slow turn for one alone. */
function animate(stand: Group, seconds: number, step: number, turning: boolean): void {
  stand.children.forEach((model, index) => {
    const phase = seconds * 2 + index;
    if (model.userData.flies === true) model.position.y = Number(model.userData.base ?? 0) + 0.06 * Math.sin(phase * 1.6);
    else model.scale.y = model.scale.x * (1 + 0.012 * Math.sin(phase));
    if (turning) model.rotation.y += step * 0.45;
  });
}

/** A small room: floor slabs with the grid between them, and walls along the back and left. */
function room(palette: Palette): Group {
  const group = new Group();
  const slab = floorGeometry(true);
  const floorMaterial = new MeshLambertMaterial({ color: palette.floor, flatShading: true });
  const altMaterial = new MeshLambertMaterial({ color: palette.floorAlt, flatShading: true });
  const outline = squareOutline(0.03);
  const gridMaterial = new MeshBasicMaterial({ color: palette.grid });
  for (let x = -ROOM; x <= ROOM; x++) {
    for (let z = -ROOM; z <= ROOM; z++) {
      const tile = new Mesh(slab, (x * 7 + z * 3) % 5 === 0 ? altMaterial : floorMaterial);
      tile.position.set(x, 0, z);
      const line = new Mesh(outline, gridMaterial);
      line.position.set(x, 0.002, z);
      group.add(tile, line);
    }
  }
  const wall = wallGeometry(palette, 'room');
  const wallMaterial = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  for (let i = -ROOM - 1; i <= ROOM; i++) {
    const north = new Mesh(wall, wallMaterial);
    north.position.set(i + 1, 0, -ROOM - 1);
    north.scale.y = 1.2;
    const west = new Mesh(wall, wallMaterial);
    west.position.set(-ROOM - 1, 0, i + 1);
    west.scale.y = 1.2;
    group.add(north, west);
  }
  return group;
}

/** The room's lights: daylight-ish for a lit room, or one warm lantern at the prospector. */
function makeLights(): { group: Group; set: (light: Light, at: Vector3) => void } {
  const group = new Group();
  const sky = new HemisphereLight(0xfff4e0, 0x4a4038, 0.65 * Math.PI);
  const key = new DirectionalLight(0xffffff, 0.55 * Math.PI);
  key.position.set(-2, 5, 3);
  const dim = new AmbientLight(0x2a3040, 0.25 * Math.PI);
  const lantern = new PointLight(0xffc27a, 4, 4.5, 1.4);
  group.add(sky, key, dim, lantern);
  return {
    group,
    set: (light, at) => {
      const lit = light === 'lit';
      sky.visible = lit;
      key.visible = lit;
      dim.visible = !lit;
      lantern.visible = !lit;
      lantern.position.set(at.x + 0.45, 1.0, at.z + 0.2);
    },
  };
}

/** The monster's card: its words first, then its numbers at this level, beside a new heir's. */
function describe(monster: MonsterDefinition, level: number, shown: number): string {
  const stats = monsterStats(monster, level);
  const [from, to] = monster.band;
  const damage = stats.damage.dice === 0 ? 'no damage' : `${stats.damage.dice}d${stats.damage.sides}${stats.damage.bonus ? `+${stats.damage.bonus}` : ''} ${monster.kind}`;
  const specials = monster.specials.map((s) => `<li><b>${s}</b>: ${SPECIALS[s] ?? ''}</li>`).join('');
  const [least, most] = stats.pack;
  return `<h2><span class="letter">${monster.letter}</span> ${monster.name}</h2>
    <p class="words">${inWords(monster)}. Behaviour: ${monster.behaviour}. Speed: ${monster.speed}, ${monster.damage === 'none' ? 'does no damage' : `${monster.damage} ${monster.kind} damage`}.</p>
    ${monster.note ? `<p class="note">${monster.note}</p>` : ''}
    <p class="where">${monster.biome}, ${from === to ? `level ${from}` : `levels ${from}–${to}`}${monster.variantOf ? ` · a variant of the ${MONSTERS[monster.variantOf]?.name ?? monster.variantOf}` : ''}</p>
    <table><tr><th>At level ${stats.level}</th><th>It</th><th>A new heir</th></tr>
      <tr><td>Attack</td><td>${stats.attackBase}/${stats.attackLearned}</td><td>${HERO.attackBase}/${HERO.attackLearned}</td></tr>
      <tr><td>Defence</td><td>${stats.defenceBase}/${stats.defenceLearned}</td><td>${HERO.defenceBase}/${HERO.defenceLearned}</td></tr>
      <tr><td>Health</td><td>${stats.health}</td><td>${HERO.health}</td></tr>
      <tr><td>Damage</td><td>${damage}</td><td></td></tr>
      <tr><td>Moves per turn</td><td>${stats.speed}</td><td>1</td></tr>
      <tr><td>Group</td><td>${least === most ? least : `${least}–${most}`}${shown > 1 ? ` (${shown} shown)` : ''}</td><td></td></tr>
      <tr><td>Experience</td><td>${stats.experience}</td><td></td></tr></table>
    ${specials ? `<ul>${specials}</ul>` : ''}`;
}

function labStyle(): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = `
    .mlab { position: fixed; inset: 0; display: grid; grid-template-columns: 17rem 1fr; color: #eee4d6; font: 14px/1.35 system-ui, sans-serif; background: #0c0a09; }
    .mlab aside { overflow-y: auto; padding: 0.8rem; border-right: 1px solid #3a322a; background: #14110e; }
    .mlab h1 { color: #ffc21f; margin: 0 0 0.2rem; font-size: 1.3rem; }
    .mlab aside p { color: #b8a890; margin: 0 0 0.6rem; font-size: 12px; }
    .mlab a { color: #ffc21f; }
    .mlab aside h2 { color: #ffc21f; font-size: 12px; margin: 0.8rem 0 0.2rem; text-transform: uppercase; letter-spacing: 0.04em; }
    .mlab aside button { display: block; width: 100%; text-align: left; background: none; border: 1px solid transparent; color: #eee4d6; padding: 0.15rem 0.4rem; border-radius: 0.25rem; cursor: pointer; font: inherit; }
    .mlab aside button:hover { border-color: #5a4e42; }
    .mlab aside button.chosen { background: #3a2f1c; border-color: #ffc21f; }
    .mlab aside i { color: #8fb3a0; font-size: 11px; }
    .mlab .letter { color: #ffc21f; font-family: ui-monospace, monospace; display: inline-block; width: 1ch; }
    .mlab main { position: relative; overflow: hidden; }
    .mlab canvas { width: 100%; height: 100%; display: block; }
    .mlab .card { position: absolute; top: 0.8rem; right: 0.8rem; width: 21rem; max-height: calc(100% - 6rem); overflow-y: auto; background: #0d0b0add; border: 1px solid #3a322a; border-radius: 0.4rem; padding: 0.6rem 0.8rem; }
    .mlab .card h2 { margin: 0 0 0.3rem; color: #f2e2c4; font-size: 1.15rem; }
    .mlab .card p { margin: 0 0 0.4rem; }
    .mlab .words { color: #8fb3a0; }
    .mlab .note, .mlab .where { color: #a89a86; font-size: 13px; }
    .mlab table { border-collapse: collapse; width: 100%; font-size: 13px; margin: 0.3rem 0; }
    .mlab th, .mlab td { text-align: left; padding: 0.1rem 0.3rem; border-bottom: 1px solid #2a241e; }
    .mlab th { color: #ffc21f; font-weight: 600; }
    .mlab ul { margin: 0.3rem 0 0; padding-left: 1.1rem; font-size: 13px; color: #c8baa4; }
    .mlab .controls { position: absolute; left: 0.8rem; bottom: 0.8rem; right: 0.8rem; display: flex; flex-wrap: wrap; gap: 0.4rem 1.2rem; background: #0d0b0add; border: 1px solid #3a322a; border-radius: 0.4rem; padding: 0.5rem 0.8rem; }
    .mlab .controls label { display: flex; align-items: center; gap: 0.35rem; }
  `;
  return style;
}

