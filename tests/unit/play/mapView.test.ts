import { describe, expect, it } from 'vitest';
import { NO_MOTION } from '../../../src/play/motion';
import { type MakeView, type MapView, MapSwitch } from '../../../src/stage0/mapView';

/** A stand-in view that records what it was asked to do. */
function fakeView(name: string, log: string[]): MapView & { clear(): void } {
  return {
    canvas: {} as HTMLCanvasElement,
    tileSize: 10,
    pictures: true,
    squareAt: () => null,
    pageOf: () => ({ x: 0, y: 0 }),
    pan: () => log.push(`${name} pan`),
    zoom: () => log.push(`${name} zoom`),
    slide: () => log.push(`${name} slide`),
    draw: () => log.push(`${name} draw`),
    dispose: () => log.push(`${name} dispose`),
    clear: () => log.push(`${name} clear`),
  };
}

/** A load that waits until it is told to finish, or to fail. */
function deferred(): { load: () => Promise<MakeView>; finish(make: MakeView): void; fail(): void } {
  let resolve: (m: MakeView) => void = () => undefined;
  let reject: (e: Error) => void = () => undefined;
  const promise = new Promise<MakeView>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { load: () => promise, finish: (m) => resolve(m), fail: () => reject(new Error('offline')) };
}

describe('the map switch', () => {
  it('shows the 3D view once loaded, clears the classic canvas, and hands it the picture setting', async () => {
    const log: string[] = [];
    const flat = fakeView('flat', log);
    const deep = fakeView('deep', log);
    const switcher = new MapSwitch(flat, {} as HTMLElement, async () => () => deep);
    switcher.pictures = false;
    await switcher.use('3d', () => log.push('redraw'), () => log.push('failed'));
    expect(log).toEqual(['flat clear', 'redraw']);
    expect(deep.pictures).toBe(false);
    switcher.pan(1, 1);
    switcher.slide(NO_MOTION, 0);
    expect(log.slice(-2)).toEqual(['deep pan', 'deep slide']);
  });

  it('lets go of the 3D view when classic is chosen again', async () => {
    const log: string[] = [];
    const switcher = new MapSwitch(fakeView('flat', log), {} as HTMLElement, async () => () => fakeView('deep', log));
    await switcher.use('3d', () => undefined, () => undefined);
    await switcher.use('classic', () => log.push('redraw'), () => undefined);
    switcher.zoom(2);
    expect(log).toEqual(['flat clear', 'deep dispose', 'redraw', 'flat zoom']);
  });

  it('drops a slow load once classic has been chosen in the meantime', async () => {
    const log: string[] = [];
    const slow = deferred();
    const switcher = new MapSwitch(fakeView('flat', log), {} as HTMLElement, slow.load);
    const loading = switcher.use('3d', () => log.push('redraw 3d'), () => log.push('failed'));
    await switcher.use('classic', () => log.push('redraw classic'), () => undefined);
    slow.finish(() => fakeView('deep', log));
    await loading;
    switcher.zoom(2);
    expect(log).toEqual(['redraw classic', 'flat zoom']);
  });

  it('keeps the classic view and says why when the 3D code cannot download or the device cannot draw it', async () => {
    const log: string[] = [];
    const offline = deferred();
    const a = new MapSwitch(fakeView('flat', log), {} as HTMLElement, offline.load);
    const loading = a.use('3d', () => log.push('redraw'), (why) => log.push(`failed ${why}`));
    offline.fail();
    await loading;
    const b = new MapSwitch(fakeView('flat', log), {} as HTMLElement, async () => () => {
      throw new Error('no WebGL');
    });
    await b.use('3d', () => log.push('redraw'), (why) => log.push(`failed ${why}`));
    b.zoom(2);
    // The classic canvas is never cleared, so it still shows.
    expect(log).toEqual(['failed download', 'failed device', 'redraw', 'flat zoom']);
  });
});
