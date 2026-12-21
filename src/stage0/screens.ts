import type { Game } from '../rules/game/game';
import { CLASSIC } from './edition';
import { letters } from './letters';
import { button, type Layer } from './overlays';
import type { HighScore, Options, WalkSpeed } from './store';

/** The panels opened from the menu, and the end of a run. */

function textBlock(lines: readonly string[]): HTMLElement {
  const div = document.createElement('div');
  div.className = 'text';
  for (const line of lines) {
    const p = document.createElement('p');
    p.textContent = line;
    div.append(p);
  }
  return div;
}

export const HOW_TO_PLAY: readonly string[] = [
  'Go down through the dungeon. Gather gems on the way. The Amulet of Yoblled waits on the deepest level: bring it back up to win.',
  'Tap a square next to you to step there, or to attack what is there. Tap a square further off to walk to it by the way you know. A walk stops when a monster comes into view.',
  'The middle key of the pad does what suits your square, and its picture shows what: pick up, take the stairs, read an obelisk next to you, or search. Tapping yourself does the same. Hold it, or hold a finger on any square, or right-click it, for more choices: look, walk, throw or zap.',
  'Autopickup picks up what lies where you stop, after a step, a walk or a run, as part of the step and at no cost in time, but not what you dropped yourself. Things you throw or fire are picked up again. Turn it off in Options.',
  'Look moves a cursor with the pad, so you can see the whole map without touching it. The middle key looks at the square under the cursor; hold it to walk, throw or zap there. Press Look again to stop. Zoom in and out from the menu.',
  'Potion, Scroll and Wand list what you carry: tap one to use it. Throw and Fire use the item they show; hold one to choose another, and it is shown from then on. Wands, throw and fire then ask for a square or a direction.',
  'The Bag opens one screen with four tabs. Bag: wield, wear, put on rings and drop, and the bag stays open while you do. Character: your stats and skills, with what has improved this run in gold. Journal: what you have identified, and a manual of the monsters you have met. Messages: everything said this run. Tap the status strip to open Character, or the message log to open Messages. NEW marks what you have not yet looked at.',
  'The middle key searches for traps, hidden doors and hidden monsters when there is nothing else to do. Rest heals. The first rest is safe; rest again soon after and you may snore and wake what is near. The Rest key shows the risk.',
  CLASSIC
    ? 'Options can show monsters as their classic letters instead of pictures.'
    : 'Options can show the map in 3D, as a board seen from behind the prospector, and can show monsters as their classic letters instead of pictures.',
  'Keys: arrows, the number pad, or q w e a d z x c to move; Shift with them to run. Space, s or . to search. Enter does what the middle key does. h rest. g or comma to pick up. u use. t throw. f fire. Shift W wield or wear, Shift T take off, Shift D drop, Shift C name. i the bag. > and < the stairs. ; or l look; while looking, Enter looks and Space gives more choices. + and - zoom. Shift K character. Shift J journal. Left and right arrows change tab. Ctrl P messages. Shift N new run. Escape to cancel.',
];

export function showHowToPlay(layer: Layer): void {
  layer.panel('How to play', 'TAP, HOLD, OR USE THE KEYS', textBlock(HOW_TO_PLAY));
}

/**
 * The options screen. During a run it also shows the run's seed, with a button to copy it.
 * Options are read afresh for each choice, as the game can change one itself, such as
 * turning 3D back off on a device that cannot draw it.
 */
export function showOptions(layer: Layer, read: () => Options, change: (options: Options) => void, seed?: number): void {
  const options = read();
  const body = document.createElement('div');
  body.className = 'options';
  if (seed !== undefined) {
    const seedRow = document.createElement('div');
    seedRow.className = 'row';
    const seedLabel = document.createElement('span');
    seedLabel.className = 'label';
    seedLabel.textContent = 'SEED';
    const value = document.createElement('span');
    value.className = 'seed num';
    value.textContent = String(seed);
    const copy = button('copy', () => {
      // The clipboard can be refused, as on a page not served securely; the seed is still on screen.
      navigator.clipboard?.writeText(String(seed)).then(
        () => (copy.textContent = 'copied'),
        () => (copy.textContent = 'not copied'),
      );
    });
    seedRow.append(seedLabel, value, copy);
    body.append(seedRow);
  }
  // Each choice changes the options as they stand now, so one choice does not undo another.
  /** A row of buttons, one per choice, with the chosen one marked. */
  const choices = <T,>(label: string, values: readonly T[], names: readonly string[], chosen: T, pick: (value: T) => Options): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'row';
    const name = document.createElement('span');
    name.className = 'label';
    name.textContent = label;
    row.append(name);
    const buttons = values.map((value, i) => {
      const b = button(names[i]!, () => {
        change(pick(value));
        buttons.forEach((x, k) => x.classList.toggle('selected', k === i));
      });
      b.classList.toggle('selected', value === chosen);
      return b;
    });
    row.append(...buttons);
    return row;
  };
  const speeds: WalkSpeed[] = ['slow', 'normal', 'fast'];
  body.append(choices('WALK SPEED', speeds, speeds, options.walkSpeed, (walkSpeed) => ({ ...read(), walkSpeed })));
  body.append(choices('AUTOPICKUP', [true, false], ['on', 'off'], options.autopickup, (autopickup) => ({ ...read(), autopickup })));
  // Prospector Classic has the flat map only.
  if (!CLASSIC) body.append(choices('MAP', ['classic', '3d'] as const, ['classic', '3D'], options.map, (map) => ({ ...read(), map })));
  body.append(choices('MONSTERS', ['pictures', 'letters'] as const, ['pictures', 'letters'], options.monsters, (monsters) => ({ ...read(), monsters })));
  // Vibration: phones that allow it buzz when something hits hard. iPhones do not allow it, so only phones that can vibrate show the switch.
  if (typeof navigator.vibrate === 'function') body.append(choices('VIBRATION', [true, false], ['on', 'off'], options.vibrate, (vibrate) => ({ ...read(), vibrate })));
  layer.panel('Options', 'KEPT IN THIS BROWSER', body);
}

export function showHighScores(layer: Layer, scores: readonly HighScore[]): void {
  const body = document.createElement('div');
  if (scores.length === 0) body.append(textBlock(['No runs yet. Yours will be the first.']));
  else {
    const table = document.createElement('table');
    table.className = 'scores';
    table.innerHTML = '<tr><th></th><th>SCORE</th><th>DEPTH</th><th>HOW IT ENDED</th><th>SEED</th></tr>';
    scores.forEach((s, i) => {
      const tr = document.createElement('tr');
      const cells = [String(i + 1), s.score.toLocaleString('en-GB'), String(s.depth), s.how === 'won' ? `Won: ${s.cause}` : s.cause, String(s.seed)];
      cells.forEach((text, j) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (j === 1 || j === 2) td.className = 'num';
        tr.append(td);
      });
      table.append(tr);
    });
    body.append(table);
  }
  layer.panel('High scores', 'BEST IN THIS BROWSER', body);
}

/** The end of a run: how it ended, the score, and what next. */
export function showEnd(layer: Layer, game: Game, place: number, actions: { again: () => void; same: () => void; title: () => void; save: () => void }): void {
  const ending = game.ending;
  if (!ending) return;
  const body = document.createElement('div');
  body.className = 'end';
  const cause = document.createElement('div');
  cause.className = 'cause';
  cause.append(letters(ending.how === 'won' ? 'YOU GOT RICH' : headline(ending.cause)));
  const where = document.createElement('div');
  where.className = 'where';
  where.textContent = `ON DEPTH ${game.depth}, TURN ${game.turn}, SEED ${game.seed}`.toUpperCase();
  const s = ending.score;
  const r = game.record;
  const kills = [...r.kills.values()].reduce((a, b) => a + b, 0);
  const rows: [string, string][] = [
    [`Deepest level ${s.deepest}`, s.depthPoints.toLocaleString('en-GB')],
    ['Gems', s.gems.toLocaleString('en-GB')],
    ...(s.amulet > 0 ? ([['The Amulet of Yoblled', s.amulet.toLocaleString('en-GB')]] as [string, string][]) : []),
    ['Experience level', String(game.prospector.level)],
    ['Kills', String(kills)],
    ['Obelisks read', String(r.obelisksRead)],
    ['Skills improved', String(r.skillsImproved)],
  ];
  const table = document.createElement('table');
  for (const [label, value] of rows) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td></td><td></td>';
    tr.children[0]!.textContent = label;
    tr.children[1]!.textContent = value;
    table.append(tr);
  }
  const total = document.createElement('tr');
  total.className = 'total';
  total.innerHTML = '<td>SCORE</td><td></td>';
  total.children[1]!.textContent = s.total.toLocaleString('en-GB');
  table.append(total);
  const note = document.createElement('div');
  note.className = 'where';
  note.textContent = place > 0 ? `NUMBER ${place} IN THE HIGH SCORES` : '';
  const buttons = document.createElement('div');
  buttons.className = 'buttons';
  // Closing the panel any other way goes back to the title screen.
  let leaving = false;
  const go = (then: () => void) => (): void => {
    leaving = true;
    then();
  };
  buttons.append(
    button('Play again', go(actions.again), true),
    button('Same seed', go(actions.same)),
    button('Save run log', actions.save),
    button('Title', go(actions.title)),
  );
  body.append(cause, where, table, note, buttons);
  const panel = layer.panel('', '', body, (event) => {
    if (event.key === 'Enter') {
      go(actions.again)();
      return true;
    }
    return false;
  }, () => {
    if (!leaving) actions.title();
  });
  panel.setAttribute('aria-label', 'The end of the run');
}

/** The cause of death as a short headline in the display letters, which have no small letters or marks. */
export function headline(cause: string): string {
  return cause
    .replace(/ on level \d+$/i, '')
    .toUpperCase()
    .replace(/[^A-Z0-9 .,-]/g, '');
}
