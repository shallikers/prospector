/**
 * Stage 0 in the browser: the start screen over an attract replay, a run
 * played on the flat tile map, and the end of the run. This file only
 * connects the parts:
 *
 *   input → Play → play session → rules engine
 *                └→ tile view, console, overlays
 */
import './style.css';
import { GameInput, browserKey } from '../input/gameInput';
import { PlaySession, writeRunLog } from '../play/session';
import { Attract } from './attract';
import { Console, consoleButton } from './console';
import { CardView } from './cardView';
import { FeedbackView } from './feedbackView';
import { letters } from './letters';
import { Layer, button } from './overlays';
import { Play } from './play';
import { showEnd, showHighScores, showHowToPlay, showOptions } from './screens';
import { type Options, Store, browserStorage, parseSeed, randomSeed } from './store';
import { CLASSIC, load3d } from './edition';
import { MapSwitch } from './mapView';
import { TileView } from './tileView';

const PLAYER = 'player';

function find<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`The page is missing ${selector}`);
  return el;
}

const root = find('#game');
const canvas = find<HTMLCanvasElement>('#map');
const startEl = find('#start');
const foot = find('#map-foot');
const scoreEl = find('#score');
const depthEl = find('#depth');

const store = new Store(browserStorage());
const input = new GameInput(canvas);
const layer = new Layer(find('#layer'), input);
// The classic view, with the 3D board loaded only if the player chooses it. Prospector Classic has no 3D board at all.
const view = new MapSwitch(new TileView(canvas), find('#frame-inner'), load3d);
let play: Play | null = null;

/** Save the options and put the ones that change the picture into effect straight away. */
function setOptions(options: Options): void {
  store.setOptions(options);
  applyOptions(options);
}
function applyOptions(options: Options): void {
  view.pictures = options.monsters === 'pictures';
  void view.use(CLASSIC ? 'classic' : options.map, redraw, (why) => {
    // The classic view stays. A device with no WebGL never will run 3D, so the choice goes back to classic; a failed download can be tried again.
    if (why === 'device') store.setOptions({ ...store.options(), map: 'classic' });
    const text =
      why === 'device'
        ? 'The 3D view cannot start on this device, so the classic view stays.'
        : 'The 3D view could not be downloaded, so the classic view stays. Check the connection and choose 3D again in Options.';
    gameConsole.say([{ text, tone: 'plain' }]);
  });
  redraw();
}
function redraw(): void {
  if (play) play.draw();
  else attract.draw();
}

const feedback = new FeedbackView(find('#floats'), view, find('#status'), find('#frame'));
const card = new CardView(find('#card'));
const gameConsole = new Console(
  { status: find('#status'), conditions: find('#conditions'), log: find('#log'), messages: find('#messages'), actions: find('#actions'), pad: find('#pad') },
  input,
);

/** The score and depth in the frame's top corners, in the display letters. */
let shownFrame = '';
function frame(score: number, depth: number): void {
  const text = `${score}:${depth}`;
  if (text === shownFrame) return;
  shownFrame = text;
  scoreEl.replaceChildren(letters(String(score).padStart(6, '0')));
  depthEl.replaceChildren(letters(`DEPTH ${String(depth).padStart(2, '0')}`));
}

// ---- The start screen ----

let replayLabel: HTMLElement | null = null;
const attract = new Attract({ view, console: gameConsole, frame, foot, label: (text) => replayLabel && (replayLabel.textContent = text) });
let chosenSeed: number | null = null;

function showStart(): void {
  play?.dispose();
  play = null;
  layer.close();
  root.dataset.screen = 'start';
  startEl.hidden = false;
  startEl.replaceChildren();

  const title = document.createElement('div');
  title.className = 'title';
  title.append(letters('PROSPECTOR'));
  const tagline = document.createElement('div');
  tagline.className = 'tagline';
  tagline.textContent = 'GATHER GEMS. FETCH THE AMULET OF YOBLLED. GET RICH.';
  const high = document.createElement('div');
  high.className = 'high';
  const best = store.highScores()[0]?.score ?? 0;
  high.append(letters(`HIGH ${String(best).padStart(6, '0')}`));
  const replay = document.createElement('div');
  replay.className = 'replay';
  replay.innerHTML = '<span class="tag">REPLAY</span><span class="what"></span>';
  replayLabel = replay.querySelector('.what');

  const menu = document.createElement('nav');
  menu.className = 'menu';
  menu.setAttribute('aria-label', 'Start menu');
  const saved = store.savedRun();
  const items: HTMLButtonElement[] = [];
  if (saved) items.push(button('Carry on', () => carryOn(), true));
  items.push(button('New run', () => newRun(chosenSeed ?? randomSeed()), !saved));
  const seedButton = button(chosenSeed === null ? 'Seed - random' : `Seed - ${chosenSeed}`, () => askSeed());
  items.push(seedButton);
  items.push(button('How to play', () => showHowToPlay(layer)));
  items.push(button('Options', () => showOptions(layer, () => store.options(), setOptions)));
  items.push(button('High scores', () => showHighScores(layer, store.highScores())));
  menu.append(...items);
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = 'CLICK OR TAP A KEY, OR ARROWS AND ENTER';
  menu.append(hint);

  function askSeed(): void {
    const field = document.createElement('input');
    field.type = 'text';
    field.inputMode = 'numeric';
    field.placeholder = 'Seed, then Enter';
    field.setAttribute('aria-label', 'Seed');
    field.addEventListener('keydown', (event) => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        // Keep the Enter, or it would press the button that takes focus next.
        event.preventDefault();
        chosenSeed = field.value.trim() === '' ? null : parseSeed(field.value);
        if (field.value.trim() !== '' && chosenSeed === null) {
          field.value = '';
          field.placeholder = 'A whole number, please';
          return;
        }
        showStart();
      } else if (event.key === 'Escape') showStart();
    });
    seedButton.replaceWith(field);
    field.focus();
  }

  let selected = 0;
  const select = (i: number): void => {
    selected = (i + items.length) % items.length;
    items.forEach((b, j) => b.classList.toggle('selected', j === selected));
    if (startEl.contains(document.activeElement) || document.activeElement === document.body) items[selected]!.focus({ preventScroll: true });
  };
  input.capture = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      select(selected + (event.key === 'ArrowDown' ? 1 : -1));
      return 'used';
    }
    if (event.key === 'Enter' || event.key === ' ') {
      items[selected]!.click();
      return 'used';
    }
    return browserKey(event) ? 'browser' : 'used';
  };

  startEl.append(title, tagline, high, menu, replay);
  select(0);
  attract.start();
}

// ---- A run ----

function begin(session: PlaySession, welcome: string): void {
  attract.stop();
  layer.close();
  input.capture = null;
  startEl.hidden = true;
  root.dataset.screen = 'play';
  gameConsole.clear();
  play?.dispose();
  play = new Play(
    session,
    { view, console: gameConsole, layer, store, setOptions, prompt: find('#prompt'), hoverLine: find('#hover-line'), foot, frame, feedback, card, frameEl: find('#frame') },
    {
      ended: () => window.setTimeout(ended, 700),
      newRun: () => newRun(randomSeed()),
      title: () => showStart(),
      saveLog: () => saveLog(),
    },
  );
  gameConsole.say([{ text: welcome, tone: 'plain' }]);
  play.draw();
}

function newRun(seed: number): void {
  store.startRun(seed);
  begin(new PlaySession(seed, PLAYER), `Seed ${seed}. You stand at the top of the dungeon. Tap a square to walk, or open the menu for help.`);
}

function carryOn(): void {
  const saved = store.savedRun();
  if (!saved) return;
  const session = new PlaySession(saved.seed, PLAYER);
  const kept: string[] = [];
  for (const command of saved.commands) {
    if (session.game.ending) break;
    if (session.run(command).ok) kept.push(command);
  }
  if (session.game.ending) {
    // The run ended before it was forgotten: show its end, once.
    store.endRun();
    begin(session, `Your run on seed ${saved.seed} is over.`);
    ended();
    return;
  }
  store.startRun(saved.seed, kept);
  begin(session, `Your run on seed ${saved.seed} carries on from where you left it.`);
  // What the player looked at before the reload is not kept, so a carried-on run starts with nothing marked new.
  play?.noticed.look('character', session.game);
  play?.noticed.look('journal', session.game);
  play?.draw();
}

function ended(): void {
  const p = play;
  if (!p || !p.game.ending) return;
  const game = p.game;
  store.endRun();
  const place = store.addScore({
    score: game.ending!.score.total,
    depth: game.prospector.deepest,
    how: game.ending!.how,
    cause: game.ending!.cause,
    seed: game.seed,
    turn: game.turn,
    date: new Date().toISOString().slice(0, 10),
  });
  root.dataset.screen = 'end';
  showEnd(layer, game, place, {
    again: () => newRun(randomSeed()),
    same: () => newRun(game.seed),
    title: () => showStart(),
    save: () => saveLog(),
  });
}

/** Download the run as a run log, which the text interface can replay. */
function saveLog(): void {
  if (!play) return;
  const text = writeRunLog(play.session.toLog());
  const url = URL.createObjectURL(new Blob([text], { type: 'application/jsonl' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `prospector-seed-${play.session.seed}.jsonl`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---- Input ----

input.intent.connect((intent) => {
  if (root.dataset.screen === 'play' && play) play.intent(intent);
});
input.pressed.connect((press) => {
  if (root.dataset.screen === 'play' && play) play.press(press);
});
input.hovered.connect((at) => {
  if (root.dataset.screen === 'play' && play) play.hover(at);
});
input.button.connect((press) => {
  const b = consoleButton(press.button);
  if (!b || root.dataset.screen !== 'play' || !play) return;
  if (b.kind === 'bar') play.bar(b.key, press.long);
  else if (b.kind === 'pad') play.pad(b.direction, press.long);
  else if (b.kind === 'status') play.openBook('character');
  else play.intent({ kind: 'history' });
});
input.panned.connect(({ dx, dy }) => {
  view.pan(dx, dy);
  if (play) play.draw();
  else attract.draw();
});
input.zoomed.connect((by) => {
  view.zoom(by);
  if (play) play.draw();
  else attract.draw();
});
input.interrupted.connect(() => play?.stopWalk());

window.addEventListener('resize', () => {
  if (play) play.draw();
  else attract.draw();
});

// ---- Start ----

/** A seed in the address, as ?seed=4127, starts a run straight away: for sharing a run, and for the browser tests. */
const params = new URLSearchParams(window.location.search);
const urlSeed = parseSeed(params.get('seed') ?? '');
void document.fonts.ready.then(() => {
  shownFrame = '';
  if (play) play.draw();
  else attract.draw();
});
applyOptions(store.options());
if (urlSeed !== null) newRun(urlSeed);
else showStart();

/** A window into the game for the browser tests. */
export interface Stage0Hook {
  readonly screen: string;
  readonly session: PlaySession | null;
  readonly attract: PlaySession | null;
  pageOf(x: number, y: number): { x: number; y: number };
  newRun(seed: number): void;
  /** Run a text command as if typed, through the same path as a tap. */
  command(line: string): boolean;
}
const hook: Stage0Hook = {
  get screen() {
    return root.dataset.screen ?? '';
  },
  get session() {
    return play?.session ?? null;
  },
  get attract() {
    return attract.session;
  },
  pageOf: (x, y) => view.pageOf({ x, y }),
  newRun,
  command: (line) => play?.command(line)?.ok ?? false,
};
(window as unknown as { stage0: Stage0Hook }).stage0 = hook;
