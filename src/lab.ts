/**
 * The look lab: one hand-made test level where Steve settles the look and
 * the HUD by experiment. This file only connects the parts:
 *
 *   input → rules engine (LabWorld) → events → narrator → HUD
 *                                          └→ renderer (LabView)
 *   look lab settings → renderer, HUD and lantern, live
 */
import creatures from './data/creatures.json';
import lookLab from './data/lookLab.json';
import testLevel from './data/testLevel.json';
import { Input, type PlayPoint } from './input/input';
import { Hud, LAB_STATUS } from './lab/hud';
import { LookLab, Presets, browserStore, paletteFor, type LookChange, type LookSettings } from './lab/lookSettings';
import { SettingsPanel } from './lab/settingsPanel';
import { Narrator } from './presentation/narrator';
import { LabView } from './render/labView';
import { Stage } from './render/stage';
import type { LabEvent } from './rules/events';
import { samePoint, type Point } from './rules/grid';
import { LabWorld, nextStep, type Command } from './rules/labWorld';

/** The look lab's monsters wander the same way every visit. */
const LAB_SEED = 1;

const app = document.querySelector<HTMLElement>('#app');
const canvas = document.querySelector<HTMLCanvasElement>('#game');
const panelRoot = document.querySelector<HTMLElement>('#panel');
const lookButton = document.querySelector<HTMLButtonElement>('#look-button');
if (!app || !canvas || !panelRoot || !lookButton) throw new Error('The page is missing part of the look lab');

const look = new LookLab(browserStore('prospector.lookLab.current'));
const presets = new Presets(browserStore('prospector.lookLab.presets'));
const world = new LabWorld(testLevel, creatures.creatures, LAB_SEED, look.settings.lanternRadius);
const narrator = new Narrator(world, creatures.items);
const stage = new Stage(canvas, look.settings.camera);
const view = new LabView(stage, world, look.settings, testLevel.finish);
const hud = new Hud(app);
const panel = new SettingsPanel(panelRoot, look, presets);
const input = new Input(canvas);

function applyLook(settings: LookSettings): void {
  hud.setLayout(settings.hud);
  hud.setColours(paletteFor(settings).hud);
  // A bigger lantern can bring a monster into view, which is worth a message.
  hud.say(narrator.describe(world.setLanternRadius(settings.lanternRadius)));
  view.apply(settings);
}
look.changed.connect(applyLook);
applyLook(look.settings);
hud.setStatus(LAB_STATUS);
hud.say(['Welcome to the look lab. Walk with the arrows, the number pad, the Hack keys or a click.']);

function takeTurn(command: Command): LabEvent[] {
  const events = world.act(command);
  view.play(events);
  hud.say(narrator.describe(events));
  turnTaken = true;
  return events;
}
let turnTaken = false;

// Click to move: the walk goes one step at a time, and stops when anything new happens.
let walk: Point[] = [];
let walkTimer: number | undefined;

function stopWalking(): void {
  walk = [];
  window.clearTimeout(walkTimer);
}

function walkOn(): void {
  const direction = nextStep(world.prospector, walk);
  const next = walk[0];
  // A monster that has stepped into the way stops the walk: the player chooses whether to attack it.
  const blocked = next !== undefined && walk.length > 1 && world.monsterAt(next) !== undefined;
  if (!direction || blocked) {
    stopWalking();
    return;
  }
  walk.shift();
  const events = takeTurn({ kind: 'step', direction });
  const surprise = events.some((event) => event.kind !== 'moved' && event.kind !== 'sightChanged' && event.kind !== 'enteredArea');
  if (surprise || walk.length === 0) stopWalking();
  else walkTimer = window.setTimeout(walkOn, lookLab.animation.walkStepMs);
}

input.interrupted.connect(stopWalking);
input.action.connect((action) => takeTurn(action));
input.pointerPressed.connect((point) => {
  const square = stage.rig.pick(point);
  if (!square) return;
  // Clicking the prospector waits a turn.
  if (samePoint(square, world.prospector)) {
    takeTurn({ kind: 'wait' });
    return;
  }
  const path = world.pathTo(square);
  if (!path || path.length === 0) return;
  walk = path;
  walkOn();
});
// The target highlight follows the pointer, and is checked again each frame, as the camera glides after the prospector.
let pointer: PlayPoint | null = null;
let hovered: Point | null = null;
input.pointerMoved.connect((point) => {
  pointer = point;
});
function updateHover(force: boolean): void {
  const square = pointer ? stage.rig.pick(pointer) : null;
  if (!force && (square === hovered || (square && hovered && samePoint(square, hovered)))) return;
  hovered = square;
  view.setHover(square);
}

// The settings panel opens and closes with its button, or the key left of 1.
panel.toggle(false);
lookButton.addEventListener('click', () => {
  panel.toggle();
  lookButton.blur();
});
input.panelToggled.connect(() => panel.toggle());
// Starting again reloads the page: a fresh level, nothing seen yet. The look settings are kept in the browser, so they stay.
input.restartAsked.connect(() => window.location.reload());

let last = performance.now();
stage.renderer.setAnimationLoop((now: number) => {
  const delta = Math.min(0.1, (now - last) / 1000);
  last = now;
  updateHover(turnTaken);
  turnTaken = false;
  view.frame(now / 1000, delta);
});

/** A testing aid: browser tests drive and read the lab through this. */
interface TestHook {
  ready: boolean;
  prospector: () => Point;
  look: (change: LookChange) => void;
  settings: () => LookSettings;
  messages: () => string[];
  /** Finish every animation at once, and let the camera catch up, so a screenshot shows things at rest. */
  settle: () => void;
  /** Where a square is on the page, in pixels, for tests that click it. */
  screenOf: (square: Point) => { x: number; y: number };
}
const hook: TestHook = {
  ready: true,
  prospector: () => world.prospector,
  look: (change) => look.change(change),
  settings: () => look.settings,
  messages: () => [...document.querySelectorAll('#messages li')].map((item) => item.textContent ?? ''),
  settle: () => {
    view.tweens.finish();
    view.frame(performance.now() / 1000, 10);
  },
  screenOf: (square) => {
    const point = stage.rig.project(square);
    const box = canvas.getBoundingClientRect();
    return { x: box.left + ((point.x + 1) / 2) * box.width, y: box.top + ((1 - point.y) / 2) * box.height };
  },
};
(window as Window & { prospector?: TestHook }).prospector = hook;
