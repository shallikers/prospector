import {
  Box3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Sphere,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { floorGeometry, squareOutline } from '../render/models/features';
import { catalogue, isLifeSize, type CatalogueSection, type ModelEntry } from '../render/models/catalogue';
import { prospectorModel } from '../render/models/creatures';
import { MONSTERS, SPECIALS, inWords } from '../rules/monsterStats';
import { LookLab, browserStore, paletteFor } from './lookSettings';

/**
 * The model gallery: every model in the catalogue, each on its own floor
 * square, turning slowly, so the whole set can be checked side by side for
 * size, outline and fit. It is a developer page, opened from the look lab.
 *
 * One canvas sits behind the page. Each model has its own little scene, drawn
 * into its card's patch of the canvas, so the page scrolls as an ordinary page.
 */

interface Card {
  readonly element: HTMLElement;
  readonly stage: HTMLElement;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly turntable: Group;
}

/** How far the camera looks down, in radians: close to the game's tilted view. */
const TILT = 0.85;
const TURN_SPEED = 0.35;

export function runGallery(root: HTMLElement): void {
  const look = new LookLab(browserStore('prospector.lookLab.current'));
  const size = look.settings.modelSize;
  const palette = paletteFor(look.settings);
  const filter = decodeURIComponent(window.location.hash.replace(/^#gallery=?/, '')).toLowerCase();

  document.title = 'Prospector: Model Gallery';
  document.documentElement.style.overflow = 'auto';
  document.body.style.overflow = 'auto';
  document.body.style.height = 'auto';
  root.hidden = true;

  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block';
  document.body.append(canvas);
  const page = document.createElement('div');
  page.className = 'gallery';
  document.body.append(page);
  document.head.append(galleryStyle());

  const sections = catalogue();
  const shown = sections
    .map((section) => ({ ...section, entries: section.entries.filter((entry) => matches(section, entry, filter)) }))
    .filter((section) => section.entries.length > 0);
  const total = shown.reduce((sum, section) => sum + section.entries.length, 0);

  const header = document.createElement('header');
  header.innerHTML = `<h1>Model gallery</h1>
    <p>${total} models. Each stands on one floor square. Creatures and items are drawn at ${size.toFixed(2)} times their made size, the look lab's model size; traps, scenery and building pieces keep their true size.
    Creatures have the prospector beside them for scale.</p>`;
  const nav = document.createElement('nav');
  nav.append(link('All', '#gallery'), link('Back to the look lab', '#'), link('Monster lab', '#monsters'), link('Level prototypes', '#levels'));
  for (const section of sections) nav.append(link(section.title, `#gallery=${encodeURIComponent(section.title.toLowerCase())}`));
  header.append(nav);
  page.append(header);

  const cards: Card[] = [];
  for (const section of shown) {
    const heading = document.createElement('h2');
    heading.textContent = `${section.title} (${section.entries.length})`;
    const grid = document.createElement('div');
    grid.className = 'grid';
    for (const entry of section.entries) {
      const card = makeCard(entry, section, size, palette.floor, palette.grid);
      grid.append(card.element);
      cards.push(card);
    }
    page.append(heading, grid);
  }

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(new Color(0x14110e));
  renderer.setScissorTest(true);

  let held = false;
  let last = performance.now();
  const draw = (now: number): void => {
    const step = (now - last) / 1000;
    last = now;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (canvas.width !== Math.floor(width * renderer.getPixelRatio()) || canvas.height !== Math.floor(height * renderer.getPixelRatio())) {
      renderer.setSize(width, height, false);
    }
    renderer.setScissor(0, 0, width, height);
    renderer.setViewport(0, 0, width, height);
    renderer.clear();
    for (const card of cards) {
      const rect = card.stage.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > height || rect.right < 0 || rect.left > width) continue;
      if (!held) card.turntable.rotation.y += step * TURN_SPEED;
      const y = height - rect.bottom;
      renderer.setViewport(rect.left, y, rect.width, rect.height);
      renderer.setScissor(rect.left, y, rect.width, rect.height);
      renderer.render(card.scene, card.camera);
    }
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);

  // For screenshots and checks: how many models are shown, and which failed to build.
  (window as unknown as { gallery: unknown }).gallery = {
    ready: true,
    count: total,
    failed: cards.filter((card) => card.element.classList.contains('failed')).map((card) => card.element.dataset.id),
    /** Turn every model to a set angle and stop, for a steady screenshot. */
    hold: (angle: number) => {
      held = true;
      for (const card of cards) card.turntable.rotation.y = angle;
    },
  };
}

function matches(section: CatalogueSection, entry: ModelEntry, filter: string): boolean {
  if (!filter) return true;
  return [section.title, section.category, entry.id, entry.name].some((text) => text.toLowerCase().includes(filter));
}

function link(text: string, href: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.textContent = text;
  anchor.href = href;
  return anchor;
}

function makeCard(entry: ModelEntry, section: CatalogueSection, size: number, floorColour: string, gridColour: string): Card {
  const element = document.createElement('figure');
  element.dataset.id = entry.id;
  const stage = document.createElement('div');
  stage.className = 'stage';
  const caption = document.createElement('figcaption');
  caption.innerHTML = `<b>${entry.name}</b>${entry.letter ? ` <span class="letter">${entry.letter}</span>` : ''}<br><code>${entry.id}</code>${entry.note ? `<br><span class="note">${entry.note}</span>` : ''}${statsLine(entry)}`;
  element.append(stage, caption);

  const scene = new Scene();
  scene.add(new HemisphereLight(0xffffff, 0x6a6058, 0.62 * Math.PI));
  const key = new DirectionalLight(0xffffff, 0.5 * Math.PI);
  key.position.set(-0.4, 1, 0.7);
  scene.add(key);

  const turntable = new Group();
  scene.add(turntable);
  const creature = section.category === 'creature' && entry.id !== 'prospector';
  // The model's own square, and the prospector's square beside it for creatures.
  for (const x of creature ? [0, -1] : [0]) {
    if (x === 0 && entry.ownFloor) continue;
    const slab = new Mesh(floorGeometry(true), new MeshLambertMaterial({ color: floorColour, flatShading: true }));
    slab.position.x = x;
    const outline = new Mesh(squareOutline(0.03), new MeshBasicMaterial({ color: gridColour }));
    outline.position.set(x, 0.002, 0);
    turntable.add(slab, outline);
  }
  let model: Object3D;
  try {
    model = entry.build();
  } catch (error) {
    element.classList.add('failed');
    caption.insertAdjacentHTML('beforeend', `<br><span class="error">Failed to build: ${String(error)}</span>`);
    model = new Group();
  }
  if (!isLifeSize(section, entry)) model.scale.multiplyScalar(size);
  turntable.add(model);
  if (creature) {
    const beside = prospectorModel();
    beside.scale.setScalar(size);
    beside.position.x = -1;
    turntable.add(beside);
  }

  // Frame everything on the turntable, however it turns.
  const sphere = new Box3().setFromObject(turntable).getBoundingSphere(new Sphere());
  const centre = creature ? -0.5 : 0;
  const radius = Math.max(0.8, sphere.radius + Math.abs(sphere.center.x - centre) * 0.2);
  turntable.position.x = -centre;
  const camera = new PerspectiveCamera(30, 1, 0.05, 100);
  const distance = radius / Math.sin((30 * Math.PI) / 360) * 1.05;
  const lookY = Math.max(0.15, sphere.center.y * 0.8);
  camera.position.set(0, lookY + Math.sin(TILT) * distance, Math.cos(TILT) * distance);
  camera.lookAt(0, lookY, 0);
  return { element, stage, scene, camera, turntable };
}

function galleryStyle(): HTMLStyleElement {
  const style = document.createElement('style');
  style.textContent = `
    .gallery { position: relative; z-index: 1; color: #eee4d6; font: 14px/1.35 system-ui, sans-serif; padding: 1rem 1.5rem 4rem; }
    .gallery h1 { color: #ffc21f; margin: 0 0 0.3rem; }
    .gallery h2 { color: #ffc21f; font-size: 1.1rem; margin: 1.6rem 0 0.6rem; }
    .gallery header p { margin: 0 0 0.6rem; color: #b8a890; max-width: 60rem; }
    .gallery nav { display: flex; flex-wrap: wrap; gap: 0.4rem; }
    .gallery nav a { color: #eee4d6; background: #221d18; border: 1px solid #5a4e42; border-radius: 0.3rem; padding: 0.15rem 0.5rem; text-decoration: none; }
    .gallery nav a:hover { border-color: #ffc21f; }
    .gallery .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr)); gap: 0.6rem; }
    .gallery figure { margin: 0; border: 1px solid #3a322a; border-radius: 0.4rem; overflow: hidden; }
    .gallery .stage { height: 13rem; }
    .gallery figcaption { padding: 0.35rem 0.55rem; background: #0d0b0aee; font-size: 12px; min-height: 3.2rem; }
    .gallery figcaption b { color: #f2e2c4; font-size: 13px; }
    .gallery .letter { color: #ffc21f; font-family: ui-monospace, monospace; }
    .gallery code { color: #8a7c6a; font-size: 11px; }
    .gallery .note { color: #a89a86; }
    .gallery .stats { color: #8fb3a0; }
    .gallery .error { color: #ff6a5a; }
    .gallery figure.failed { border-color: #ff6a5a; }
  `;
  return style;
}

/** A monster's level band, behaviour and stats in words, from the monster list, if the model is a monster. */
function statsLine(entry: ModelEntry): string {
  const monster = MONSTERS[entry.id];
  if (!monster) return '';
  const [first, last] = monster.band;
  const levels = first === last ? `level ${first}` : `levels ${first}–${last}`;
  const specials = monster.specials.map((s) => `<span title="${SPECIALS[s] ?? ''}">${s}</span>`).join(', ');
  return `<br><span class="stats">${levels} · ${monster.behaviour} · ${inWords(monster)}, ${monster.damage === 'none' ? 'does no damage' : `${monster.damage} ${monster.kind} damage`}${specials ? ` · ${specials}` : ''}</span>`;
}
