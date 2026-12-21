import type { Cue } from '../play/feedback';
import { FEEDBACK } from '../play/feedback';
import { TILES, monsterColour } from './colours';
import { figureIcon } from './icons';
import type { MapView } from './mapView';

/**
 * Plays the cues for a turn over the map: words that rise and fade,
 * flashes, monsters that shrink away, rewards from the status strip, and a
 * buzz on phones that can vibrate. It only shows things; Play decides what
 * happened. Everything it adds removes itself.
 */
export class FeedbackView {
  readonly #root: HTMLElement;
  readonly #view: MapView;
  readonly #status: HTMLElement;
  readonly #frame: HTMLElement;
  #shakeTimer = 0;

  constructor(root: HTMLElement, view: MapView, status: HTMLElement, frame: HTMLElement) {
    this.#root = root;
    this.#view = view;
    this.#status = status;
    this.#frame = frame;
  }

  /** Play one turn's cues. Vibration only where the phone allows it and the player has it on. */
  play(cues: readonly Cue[], vibrate: boolean): void {
    // Words close together stack upwards, so none hides another, and each starts a moment after the one before, so they read in order.
    const placed: { x: number; y: number }[] = [];
    const tile = this.#view.tileSize;
    // Only squares shown on the map get words, so nothing lands over the console.
    const box = this.#view.canvas.getBoundingClientRect();
    const onMap = (p: { x: number; y: number }): boolean => p.x >= box.left && p.x <= box.right && p.y >= box.top && p.y <= box.bottom;
    let rewards = 0;
    let order = 0;
    for (const cue of cues) {
      switch (cue.kind) {
        case 'word': {
          // Monsters' words start above them and rise; the prospector's start below and sink, so the two are told apart at a glance.
          const p = this.#view.pageOf(cue.at);
          if (!onMap(p)) break;
          const way = cue.prospector ? 1 : -1;
          let y = p.y + way * tile * 0.5;
          while (placed.some((q) => Math.abs(q.x - p.x) < FEEDBACK.spacing.across && Math.abs(q.y - y) < FEEDBACK.spacing.up)) y += way * FEEDBACK.spacing.up;
          placed.push({ x: p.x, y });
          const el = this.#add(cue.prospector ? 'float-word sink' : 'float-word', cue.text, cue.colour, p.x, y, cue.big, FEEDBACK.riseMs, order * FEEDBACK.staggerMs);
          el.style.animationDelay = `${order * FEEDBACK.staggerMs}ms`;
          order++;
          break;
        }
        case 'flash': {
          const p = this.#view.pageOf(cue.at);
          if (!onMap(p)) break;
          const el = this.#add('float-flash', '', cue.colour, p.x, p.y, false, FEEDBACK.flashMs);
          el.style.width = el.style.height = `${tile}px`;
          break;
        }
        case 'vanish': {
          const p = this.#view.pageOf(cue.at);
          if (!onMap(p)) break;
          if (this.#view.vanish?.(cue.at, cue.monster, cue.letter, FEEDBACK.riseMs)) break;
          const el = this.#add('float-vanish', '', monsterColour(cue.monster), p.x, p.y, false, FEEDBACK.riseMs);
          this.#creature(el, cue.monster, cue.letter);
          el.style.width = el.style.height = `${tile * 0.8}px`;
          el.style.fontSize = `${tile * 0.64}px`;
          break;
        }
        case 'reward': {
          // Rewards rise from the status strip; a big one fills the middle of the map.
          const r = (cue.big ? this.#frame : this.#status).getBoundingClientRect();
          const y = cue.big ? r.top + r.height * 0.4 : r.top - rewards * 22;
          rewards++;
          this.#add('float-word reward', cue.text, FEEDBACK.colours.reward, r.left + r.width / 2, y, cue.big, FEEDBACK.riseMs * (cue.big ? 1.6 : 1));
          break;
        }
        case 'lunge': {
          const from = this.#view.pageOf(cue.from);
          const to = this.#view.pageOf(cue.to);
          if (!onMap(from)) break;
          // Lunges and words share one timeline: each blow's lunge plays just before its word, so an exchange reads in order.
          const delay = order * FEEDBACK.staggerMs;
          order++;
          if (this.#view.lunge?.(cue.who, cue.from, cue.to, delay, FEEDBACK.lungeMs)) break;
          const el = this.#add('float-lunge', '', cue.prospector ? TILES.prospector : monsterColour(cue.monster), from.x, from.y, false, FEEDBACK.lungeMs, delay);
          this.#creature(el, cue.prospector ? 'prospector' : cue.monster, cue.letter);
          el.style.animationDelay = `${delay}ms`;
          el.style.background = cue.prospector ? TILES.marks.prospectorBadge : TILES.marks.badge;
          el.style.width = el.style.height = `${tile * 0.8}px`;
          el.style.fontSize = `${tile * 0.64}px`;
          el.style.setProperty('--dx', `${(to.x - from.x) * FEEDBACK.lungeShare}px`);
          el.style.setProperty('--dy', `${(to.y - from.y) * FEEDBACK.lungeShare}px`);
          break;
        }
        case 'shake':
          this.#status.classList.remove('shake');
          // Reading the width restarts the animation when two shakes come close together.
          void this.#status.offsetWidth;
          this.#status.style.animationDuration = `${FEEDBACK.shakeMs}ms`;
          this.#status.classList.add('shake');
          window.clearTimeout(this.#shakeTimer);
          this.#shakeTimer = window.setTimeout(() => this.#status.classList.remove('shake'), FEEDBACK.shakeMs);
          break;
        case 'buzz':
          if (vibrate && typeof navigator.vibrate === 'function') navigator.vibrate([...cue.pattern]);
          break;
      }
    }
  }

  /** Show a creature on a cue's element the way the map shows it: its picture or its letter. */
  #creature(el: HTMLElement, kind: string, letter: string): void {
    if (this.#view.pictures) el.innerHTML = figureIcon(kind);
    else el.textContent = letter;
  }

  /** Add a cue's element, playing for ms after any delay, and remove it once done. */
  #add(className: string, text: string, colour: string, x: number, y: number, big: boolean, ms: number, delay = 0): HTMLElement {
    const el = document.createElement('div');
    el.className = `${className}${big ? ' big' : ''}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--cue', colour);
    el.style.animationDuration = `${ms}ms`;
    el.setAttribute('aria-hidden', 'true');
    this.#root.append(el);
    window.setTimeout(() => el.remove(), ms + delay + 50);
    return el;
  }
}
