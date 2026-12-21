import { describe, expect, it } from 'vitest';
import { before } from '../../../src/play/feedback';
import { along, motionFor } from '../../../src/play/motion';
import { testGame } from '../game/helpers';

const quiet = () => testGame(3, undefined, { noLateArrivals: true });

describe('motion on the map', () => {
  it('slides a monster in sight through each square it moved, and the prospector too', () => {
    const g = quiet();
    const jackal = g.spawn('jackal', { x: 7, y: 2 }, g.newGroup(), true);
    g.updateSight();
    const was = before(g);
    const p = { ...g.prospector.pos };
    jackal.pos = { x: 5, y: 2 };
    const motion = motionFor(g, [
      { kind: 'moved', who: 'prospector', from: p, to: { x: p.x + 1, y: p.y } },
      { kind: 'moved', who: jackal.id, from: { x: 7, y: 2 }, to: { x: 6, y: 2 } },
      { kind: 'moved', who: jackal.id, from: { x: 6, y: 2 }, to: { x: 5, y: 2 } },
    ], was);
    expect(motion.ways.get(jackal.id)).toEqual([{ x: 7, y: 2 }, { x: 6, y: 2 }, { x: 5, y: 2 }]);
    expect(motion.ways.get('prospector')).toEqual([p, { x: p.x + 1, y: p.y }]);
    expect(motion.viewJumps).toBe(false);
  });

  it('fades a teleport out and in, and the view jumps with a teleported prospector', () => {
    const g = quiet();
    const was = before(g);
    const motion = motionFor(g, [{ kind: 'teleported', who: 'prospector', to: { x: 13, y: 8 } }], was);
    expect(motion.fades.get('prospector')).toEqual({ from: was.creatures.get('prospector')!.at, to: { x: 13, y: 8 } });
    expect(motion.ways.size).toBe(0);
    expect(motion.viewJumps).toBe(true);
  });

  it('does not slide a monster that was out of sight before the turn, nor anything across a change of level', () => {
    const g = quiet();
    const far = g.spawn('jackal', { x: 13, y: 8 }, g.newGroup(), true);
    g.updateSight();
    const was = before(g);
    expect(motionFor(g, [{ kind: 'moved', who: far.id, from: { x: 13, y: 8 }, to: { x: 12, y: 8 } }], was).ways.size).toBe(0);
    expect(motionFor(g, [{ kind: 'changedLevel', depth: 2, how: 'stairs' }], was).ways.size).toBe(0);
  });

  it('finds the point part of the way along a way of several squares', () => {
    const way = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }];
    expect(along(way, 0)).toEqual({ x: 0, y: 0 });
    expect(along(way, 0.5)).toEqual({ x: 1, y: 0 });
    expect(along(way, 0.75)).toEqual({ x: 1.5, y: 0 });
    expect(along(way, 1)).toEqual({ x: 2, y: 0 });
  });
});
