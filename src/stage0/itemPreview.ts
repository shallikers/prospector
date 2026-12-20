import { Game } from '../rules/game/game';
import { Level } from '../rules/game/level';
import { key } from '../rules/grid';
import type { Item } from '../rules/game/items';
import './style.css';
import { type ItemLook, TileView } from './tileView';

/**
 * Preview only, for issue #35: the same items drawn several ways on lit and
 * dark floor, so Steve can choose how items stand out. Not part of the game.
 */

const MAP = [
  '----------------  ----------------',
  '|..............|  |,,,,,,,,,,,,,,|',
  '|..............|  |,,,,,,,,,,,,,,|',
  '|..............|  |,,,,,,,,,,,,,,|',
  '|..............|  |,,,,,,,,,,,,,,|',
  '|..............|  |,,,,,,,,,,,,,,|',
  '----------------  ----------------',
];

const VARIANTS: readonly { readonly name: string; readonly about: string; readonly look: ItemLook }[] = [
  { name: 'A. As now', about: 'For comparison: items drawn straight on the floor.', look: {} },
  { name: 'B. Dark halo', about: 'For comparison: the halo alone.', look: { halo: '#0b0516' } },
  { name: 'B1. Halo, faint disc', about: 'The halo, with a dark disc at a quarter strength behind it.', look: { halo: '#0b0516', disc: '#150a2840' } },
  { name: 'B2. Halo, light disc', about: 'The halo, with a dark disc at about 40% strength.', look: { halo: '#0b0516', disc: '#150a2866' } },
  { name: 'B3. Halo, medium disc', about: 'The halo, with a dark disc at about 55% strength.', look: { halo: '#0b0516', disc: '#150a288c' } },
  { name: 'B4. Halo, strong disc', about: 'The halo, with a dark disc at about 70% strength.', look: { halo: '#0b0516', disc: '#150a28b3' } },
];

function makeGame(): Game {
  const game = new Game({
    seed: 35,
    stats: { strength: 14, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10 },
    makeLevel: (depth) => Level.parse(depth, MAP),
    noKit: true,
    noLateArrivals: true,
  });
  const f = game.factory;
  const items = (): Item[] => [
    f.scroll('identify'),
    f.scroll('light'),
    f.glass('white'),
    f.gem('diamond'),
    f.weapon('dagger', 1),
    f.weapon('shortSword', 1),
    f.ammo('arrow', 10),
    f.rock(2),
    f.armour('light'),
    f.shield('medium'),
    f.amulet(),
    f.touchstone(),
    ...(['healing', 'greaterHealing', 'strength'] as const).map((p) => f.potion(p)),
    ...(['striking', 'fire', 'cold'] as const).map((w) => f.wand(w)),
    ...(['strength', 'dexterity', 'protection'] as const).map((r) => f.ring(r)),
  ];
  const level = game.level;
  for (const [left, top] of [[2, 2], [21, 2]] as const) {
    items().forEach((it, i) => level.addItem({ x: left + (i % 7) * 2, y: top + Math.floor(i / 7) }, it));
  }
  // Show the whole map as seen, with the prospector out of the way in the wall.
  game.prospector.pos = { x: 17, y: 0 };
  for (let y = 0; y < level.height; y++) for (let x = 0; x < level.width; x++) {
    level.seen.add(key({ x, y }));
    game.visible.add(key({ x, y }));
  }
  return game;
}

const root = document.getElementById('preview')!;
root.innerHTML = `<h1>Items that are hard to see: the halo with a see-through disc</h1><p>Lit room on the left, dark room on the right. The same items in each panel. A and B are for comparison; B1 to B4 add a disc from faint to strong. Pick one.</p>`;
const game = makeGame();
for (const v of VARIANTS) {
  const panel = document.createElement('section');
  panel.innerHTML = `<h2>${v.name}</h2><p>${v.about}</p>`;
  const canvas = document.createElement('canvas');
  panel.append(canvas);
  root.append(panel);
  const view = new TileView(canvas, v.look);
  view.zoom(1.8);
  const draw = (): void => view.draw(game);
  requestAnimationFrame(draw);
  window.addEventListener('resize', draw);
}

const style = document.createElement('style');
style.textContent = `
  html { overflow: auto !important; height: auto !important; }
  body { height: auto !important; position: static !important; margin: 0; background: #05030c; color: #e8e0f4; font-family: 'Chakra Petch', sans-serif; overflow: auto; }
  #preview { max-width: 1100px; margin: 0 auto; padding: 1.5rem; }
  h1 { color: #ffc21f; font-size: 1.6rem; margin: 0 0 0.3rem; }
  h2 { color: #ffc21f; font-size: 1.15rem; margin: 1.6rem 0 0.2rem; }
  p { margin: 0.2rem 0 0.6rem; color: #b9a6c4; }
  canvas { display: block; width: 100%; height: 380px; background: #06040c; border: 1px solid #4a4260; border-radius: 6px; }
`;
document.head.append(style);
