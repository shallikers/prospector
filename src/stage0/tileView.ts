import browser from '../data/browser.json';
import feedback from '../data/feedback.json';
import type { Game } from '../rules/game/game';
import type { Item } from '../rules/game/items';
import type { Level, Square } from '../rules/game/level';
import { key, type Point } from '../rules/grid';
import { haloOf } from '../play/halos';
import { GEAR, gearName } from './gear';
import { figureOf } from './figures';
import { drawPicture } from './picture';
import type { MapView, Marks } from './mapView';
import { type Motion, NO_MOTION, along } from '../play/motion';
import type { Who } from '../rules/game/events';
import { TILES, itemColour, monsterColour, remembered, shade } from './colours';

/**
 * The flat tile view: the level seen from directly above, one square per
 * tile, drawn as shapes on a 2D canvas so it is sharp at any size. Squares
 * in sight are in full colour, remembered squares dim and colourless, and
 * unseen squares black. The view follows the prospector.
 *
 * It only draws what the player knows, by the same rules as the text view:
 * a secret door is a wall, a trap shows once found, and monsters and items
 * show only while in sight.
 */

const S = TILES.squares;
/** Tiles across the view's narrower side, at most and at least. */
const MOST_TILES = 34;
const FEWEST_PX = 14;
const MOST_PX = 40;
/** How far the player can zoom, and the smallest and largest tiles that allows. */
const MOST_ZOOMED_OUT = 0.5;
const MOST_ZOOMED_IN = 2.5;
const SMALLEST_PX = 8;
const LARGEST_PX = 80;

export class TileView implements MapView {
  readonly canvas: HTMLCanvasElement;
  /** Creatures drawn as pictures, the classic view's way, or as their Hack letters, chosen in Options. */
  pictures = true;
  readonly #ctx: CanvasRenderingContext2D;
  /** The size of a tile in CSS pixels, and the map square at the view's top left. */
  #tile = 24;
  #origin = { x: 0, y: 0 };
  /** Where the view's origin settles once a glide ends: pop-ups and words are placed by it. */
  #settled = { x: 0, y: 0 };
  #width = 0;
  #height = 0;
  /** How far the player has zoomed, and panned in squares. A move of the prospector ends a pan. */
  #zoom = 1;
  #pan = { x: 0, y: 0 };
  #followed: Point | null = null;
  /** This turn's motion, played over the next frames: slides, fades, and the view gliding after the prospector. */
  #motion: Motion = NO_MOTION;
  #motionStart = 0;
  #motionMs = 0;
  #originFrom: Point | null = null;
  #last: { game: Game; marks: Marks } | null = null;
  #frame = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot draw the map');
    this.#ctx = ctx;
  }

  get tileSize(): number {
    return this.#tile;
  }

  /** Leave the canvas clear, so a view drawn beneath it shows through, and stop any slide. */
  clear(): void {
    cancelAnimationFrame(this.#frame);
    this.#motion = NO_MOTION;
    this.#last = null;
    this.#fit();
    this.#ctx.clearRect(0, 0, this.#width, this.#height);
  }

  /** The map square under a point on the page, or null if off the level. */
  squareAt(clientX: number, clientY: number, level: Level): Point | null {
    const box = this.canvas.getBoundingClientRect();
    const x = Math.floor((clientX - box.left) / this.#tile + this.#origin.x);
    const y = Math.floor((clientY - box.top) / this.#tile + this.#origin.y);
    return level.inside({ x, y }) ? { x, y } : null;
  }

  /** Where a square's centre is on the page once the view has settled, for tests and for placing pop-ups and words. */
  pageOf(at: Point): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    return { x: box.left + (at.x - this.#settled.x + 0.5) * this.#tile, y: box.top + (at.y - this.#settled.y + 0.5) * this.#tile };
  }

  /** Move the view by a drag of this many CSS pixels. */
  pan(dx: number, dy: number): void {
    this.#pan = { x: this.#pan.x - dx / this.#tile, y: this.#pan.y - dy / this.#tile };
  }

  /** Zoom in (more than 1) or out (less than 1). */
  zoom(by: number): void {
    this.#zoom = Math.max(MOST_ZOOMED_OUT, Math.min(MOST_ZOOMED_IN, this.#zoom * by));
  }

  /** Play a turn's motion over the next draws. Creatures slide from square to square, teleports fade out and in, and the view glides. */
  slide(motion: Motion, ms: number): void {
    this.#motion = motion;
    this.#motionMs = ms;
    this.#motionStart = performance.now();
    this.#originFrom = { ...this.#origin };
  }

  /** How far through the motion the view is, from 0 to 1, eased so it slows into place. */
  #part(): number {
    if (this.#motion === NO_MOTION || this.#motionMs <= 0) return 1;
    const raw = Math.min(1, (performance.now() - this.#motionStart) / this.#motionMs);
    return 1 - (1 - raw) * (1 - raw);
  }

  /** Whether a creature is drawn by the motion pass rather than on its square. */
  #moving(who: string): boolean {
    return this.#motion.ways.has(who as Who) || this.#motion.fades.has(who as Who);
  }

  draw(game: Game, marks: Marks = {}): void {
    this.#last = { game, marks };
    const part = this.#part();
    if (part >= 1) this.#motion = NO_MOTION;
    this.#fit();
    const ctx = this.#ctx;
    const level = game.level;
    const t = this.#tile;
    const cols = this.#width / t;
    const rows = this.#height / t;
    const pos = game.prospector.pos;
    if (marks.focus) {
      // The look cursor pans the view, only as far as it takes to keep the cursor in view.
      this.#pan = {
        x: keepInView(this.#origin.x, marks.focus.x, cols) - follow(pos.x, cols, level.width),
        y: keepInView(this.#origin.y, marks.focus.y, rows) - follow(pos.y, rows, level.height),
      };
    } else if (!this.#followed || this.#followed.x !== pos.x || this.#followed.y !== pos.y) {
      // The view follows the prospector: a pan lasts until they move.
      this.#pan = { x: 0, y: 0 };
    }
    this.#followed = { ...pos };
    // A pan may not take the level wholly out of view.
    const panned = (start: number, span: number, size: number, by: number): number => Math.max(-span / 2, Math.min(size - span / 2, start + by));
    const target = {
      x: panned(follow(pos.x, cols, level.width), cols, level.width, this.#pan.x),
      y: panned(follow(pos.y, rows, level.height), rows, level.height, this.#pan.y),
    };
    this.#settled = target;
    // While the prospector slides, the view glides after them; a jump, such as a teleport, moves it at once.
    const from = this.#originFrom;
    this.#origin =
      part < 1 && from && !this.#motion.viewJumps
        ? { x: from.x + (target.x - from.x) * part, y: from.y + (target.y - from.y) * part }
        : target;
    ctx.fillStyle = S.rock;
    ctx.fillRect(0, 0, this.#width, this.#height);
    const x0 = Math.floor(this.#origin.x);
    const y0 = Math.floor(this.#origin.y);
    for (let y = y0; y <= y0 + rows + 1; y++) {
      for (let x = x0; x <= x0 + cols + 1; x++) {
        if (!level.inside({ x, y })) continue;
        this.#square(game, { x, y });
      }
    }
    const way = this.#motion.ways.get('prospector');
    this.#glow(way ? along(way, part) : pos);
    this.#movers(game, part);
    if (marks.hover) this.#outline(marks.hover, TILES.marks.hover, 1.5);
    if (marks.target) this.#outline(marks.target, TILES.marks.target, 2.5);
    // Keep drawing until the motion ends.
    cancelAnimationFrame(this.#frame);
    if (part < 1) {
      this.#frame = requestAnimationFrame(() => {
        const last = this.#last;
        if (last) this.draw(last.game, last.marks);
      });
    }
  }

  /** The creatures in motion, drawn part of the way along their ways, fading where they teleport or leave sight. */
  #movers(game: Game, part: number): void {
    const ctx = this.#ctx;
    const badge = (who: Who, at: Point, alpha: number): void => {
      if (alpha <= 0) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha);
      if (who === 'prospector') this.#badge(at, 'prospector', '@', TILES.prospector, true);
      else {
        const m = game.level.monsters.find((x) => x.id === who);
        if (m?.alive) {
          const halo = game.prospector.conditions.hallucinating > 0 ? null : haloOf(m);
          if (halo) this.#halo(at, halo.colour);
          this.#badge(at, m.kind, m.def.letter, monsterColour(m.kind), false);
          if (m.lore) this.#healthBar(at, m.health / m.maxHealth);
        }
      }
      ctx.restore();
    };
    for (const [who, way] of this.#motion.ways) badge(who, along(way, part), this.#motion.leaving.has(who) ? 1 - part : 1);
    for (const [who, f] of this.#motion.fades) {
      if (part < 0.5) badge(who, f.from, 1 - part * 2);
      else if (!this.#motion.leaving.has(who)) badge(who, f.to, part * 2 - 1);
    }
  }

  /** Size the canvas to its box, at the screen's pixel density, and pick the tile size. */
  #fit(): void {
    const box = this.canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    if (this.canvas.width !== Math.round(w * ratio) || this.canvas.height !== Math.round(h * ratio)) {
      this.canvas.width = Math.round(w * ratio);
      this.canvas.height = Math.round(h * ratio);
    }
    this.#width = w;
    this.#height = h;
    this.#ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const fitted = Math.max(FEWEST_PX, Math.min(MOST_PX, Math.floor(Math.min(w, h * 1.6) / MOST_TILES)));
    this.#tile = Math.max(SMALLEST_PX, Math.min(LARGEST_PX, Math.round(fitted * this.#zoom)));
  }

  /** Where a square's top left is on the canvas. */
  #at(p: Point): { x: number; y: number } {
    return { x: (p.x - this.#origin.x) * this.#tile, y: (p.y - this.#origin.y) * this.#tile };
  }

  #square(game: Game, at: Point): void {
    const level = game.level;
    const k = key(at);
    const inSight = game.visible.has(k);
    const known = level.seen.has(k);
    const isProspector = at.x === game.prospector.pos.x && at.y === game.prospector.pos.y;
    const colour = (hex: string): string => (inSight ? hex : remembered(hex));
    if (known || inSight) {
      this.#ground(level, at, level.square(at), colour, game);
      const trap = level.traps.get(k);
      if ((trap?.found || (level.digs.get(k) ?? 0) > 0) && !isProspector) this.#trap(at, colour(S.trap));
      if (inSight && level.webs.has(k)) this.#web(at, colour(S.web));
      if (inSight && !isProspector) {
        const items = level.itemsAt(at);
        const top = items[items.length - 1];
        if (top) this.#item(at, top, itemColour(top, game));
      }
    }
    if (level.detectedStones.has(k) && !(inSight && level.itemsAt(at).length > 0)) this.#gem(at, remembered(TILES.marks.detectedStone));
    if (isProspector) {
      if (!this.#moving('prospector')) this.#badge(at, 'prospector', '@', TILES.prospector, true);
      return;
    }
    const m = level.monsterAt(at);
    if (m && !this.#moving(m.id) && (inSight || game.monstersDetected) && game.sees(m)) {
      // Seeing things, the prospector cannot trust a halo either.
      const halo = game.prospector.conditions.hallucinating > 0 ? null : haloOf(m);
      if (halo) this.#halo(at, halo.colour);
      this.#badge(at, m.kind, m.def.letter, monsterColour(m.kind), false);
      // Monster Lore has told the prospector its health, so a bar shows it: the skill earns the bar.
      if (m.lore) this.#healthBar(at, m.health / m.maxHealth);
    }
  }

  /** A soft coloured ring round a monster's badge: the sign of a condition, learned by looking. */
  #halo(at: Point, colour: string): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    const width = Math.max(2.5, t * 0.14);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + t * 0.02, y + t * 0.02, t * 0.96, t * 0.96, t * 0.3);
    // A dark edge first, so the colour reads on a light floor as well as a dark one.
    ctx.strokeStyle = TILES.marks.itemHalo;
    ctx.lineWidth = width + 2;
    ctx.stroke();
    ctx.shadowColor = colour;
    ctx.shadowBlur = t * 0.5;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }

  /** A thin health bar along the foot of a square. */
  #healthBar(at: Point, share: number): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    const c = feedback.colours;
    const h = Math.max(2, t * 0.1);
    const w = t * 0.72;
    const left = x + (t - w) / 2;
    const top = y + t - h - 1;
    ctx.fillStyle = c.healthBarBack;
    ctx.fillRect(left, top, w, h);
    ctx.fillStyle = share < feedback.lowHealth ? c.healthBarLow : c.healthBar;
    ctx.fillRect(left, top, w * Math.max(0, Math.min(1, share)), h);
  }

  #ground(level: Level, at: Point, square: Square, colour: (hex: string) => string, game: Game): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    const floor = level.room(at) >= 0 && level.lit(at) ? S.litFloor : square === 'corridor' ? S.passage : S.darkFloor;
    const tile = (hex: string, line = true): void => {
      ctx.fillStyle = colour(hex);
      ctx.fillRect(x, y, t, t);
      if (line) {
        ctx.strokeStyle = colour(shade(hex, -0.18));
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, t - 1, t - 1);
      }
    };
    switch (square) {
      case 'rock':
        return;
      case 'wall':
      case 'secretDoor': {
        tile(S.wall, false);
        // A lighter top edge, so walls read as raised stone.
        ctx.fillStyle = colour(S.wallEdge);
        ctx.fillRect(x, y, t, Math.max(2, t * 0.18));
        return;
      }
      case 'lever': {
        tile(S.wall, false);
        ctx.strokeStyle = colour(S.lever);
        ctx.lineWidth = Math.max(2, t * 0.1);
        ctx.beginPath();
        ctx.moveTo(x + t * 0.35, y + t * 0.75);
        ctx.lineTo(x + t * 0.62, y + t * 0.3);
        ctx.stroke();
        return;
      }
      case 'floor':
      case 'corridor':
        tile(floor);
        return;
      case 'door':
      case 'ironDoor': {
        tile(S.passage, false);
        const door = square === 'ironDoor' ? S.portcullis : S.door;
        ctx.fillStyle = colour(door);
        ctx.fillRect(x + t * 0.12, y + t * 0.08, t * 0.76, t * 0.84);
        ctx.strokeStyle = colour(square === 'ironDoor' ? shade(door, 0.3) : S.doorEdge);
        ctx.lineWidth = Math.max(1, t * 0.06);
        ctx.strokeRect(x + t * 0.12, y + t * 0.08, t * 0.76, t * 0.84);
        ctx.beginPath();
        ctx.moveTo(x + t * 0.5, y + t * 0.1);
        ctx.lineTo(x + t * 0.5, y + t * 0.9);
        ctx.stroke();
        return;
      }
      case 'stairsUp':
      case 'stairsDown': {
        tile(S.stairs);
        ctx.strokeStyle = colour(S.stairsMark);
        ctx.lineWidth = Math.max(2, t * 0.12);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        const up = square === 'stairsUp';
        ctx.moveTo(x + t * 0.28, y + t * (up ? 0.62 : 0.4));
        ctx.lineTo(x + t * 0.5, y + t * (up ? 0.38 : 0.64));
        ctx.lineTo(x + t * 0.72, y + t * (up ? 0.62 : 0.4));
        ctx.stroke();
        return;
      }
      case 'chasm': {
        ctx.fillStyle = S.chasm;
        ctx.fillRect(x, y, t, t);
        ctx.strokeStyle = colour(S.chasmRim);
        ctx.lineWidth = Math.max(1, t * 0.08);
        ctx.strokeRect(x + t * 0.08, y + t * 0.08, t * 0.84, t * 0.84);
        return;
      }
      case 'portcullis': {
        tile(floor);
        const open = level.gates.get(key(at))?.open ?? false;
        ctx.strokeStyle = colour(S.portcullis);
        ctx.globalAlpha = open ? 0.35 : 1;
        ctx.lineWidth = Math.max(1.5, t * 0.08);
        for (let i = 1; i <= 4; i++) {
          ctx.beginPath();
          ctx.moveTo(x + (t * i) / 5, y + 1);
          ctx.lineTo(x + (t * i) / 5, y + t - 1);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(x + 1, y + t * 0.5);
        ctx.lineTo(x + t - 1, y + t * 0.5);
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      case 'obelisk': {
        // A monolith: a tall black slab in the proportions 4 by 9, with a glowing edge. Once read, the glow fades.
        tile(floor);
        const read = level.obelisks.get(key(at))?.read ?? false;
        const w = t * 0.4;
        const h = t * 0.9;
        const left = x + (t - w) / 2;
        const top = y + (t - h) / 2;
        const rim = colour(read ? S.obeliskRead : S.obeliskRim);
        ctx.save();
        ctx.shadowColor = rim;
        ctx.shadowBlur = read ? t * 0.15 : t * 0.45;
        ctx.fillStyle = colour(S.obelisk);
        ctx.fillRect(left, top, w, h);
        ctx.restore();
        ctx.strokeStyle = rim;
        ctx.lineWidth = Math.max(1, t * 0.05);
        ctx.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1);
        return;
      }
      case 'well': {
        tile(floor);
        const dry = (level.wells.get(key(at))?.drinks ?? 0) <= 0;
        ctx.fillStyle = colour(dry ? S.dryWell : S.well);
        ctx.beginPath();
        ctx.arc(x + t / 2, y + t / 2, t * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = colour(shade(dry ? S.dryWell : S.well, 0.4));
        ctx.lineWidth = Math.max(1, t * 0.06);
        ctx.stroke();
        return;
      }
      case 'portal': {
        tile(floor);
        ctx.strokeStyle = colour(S.portal);
        ctx.lineWidth = Math.max(2, t * 0.1);
        ctx.globalAlpha = game.amuletTaken ? 1 : 0.5;
        ctx.beginPath();
        ctx.arc(x + t / 2, y + t / 2, t * 0.32, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      case 'altar':
        tile(floor);
        ctx.fillStyle = colour(S.altar);
        ctx.fillRect(x + t * 0.15, y + t * 0.3, t * 0.7, t * 0.4);
        return;
      case 'scenery':
        tile(floor);
        ctx.fillStyle = colour(S.scenery);
        ctx.fillRect(x + t * 0.2, y + t * 0.2, t * 0.6, t * 0.6);
        return;
    }
  }

  #trap(at: Point, colour: string): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.5, t * 0.09);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + t * 0.5, y + t * 0.24);
    ctx.lineTo(x + t * 0.78, y + t * 0.74);
    ctx.lineTo(x + t * 0.22, y + t * 0.74);
    ctx.closePath();
    ctx.stroke();
  }

  #web(at: Point, colour: string): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 2);
    ctx.lineTo(x + t - 2, y + t - 2);
    ctx.moveTo(x + t - 2, y + 2);
    ctx.lineTo(x + 2, y + t - 2);
    ctx.moveTo(x + t / 2, y + 1);
    ctx.lineTo(x + t / 2, y + t - 1);
    ctx.stroke();
  }

  #gem(at: Point, colour: string): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x + t * 0.5, y + t * 0.24);
    ctx.lineTo(x + t * 0.74, y + t * 0.46);
    ctx.lineTo(x + t * 0.5, y + t * 0.78);
    ctx.lineTo(x + t * 0.26, y + t * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = shade(colour, -0.5);
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  /** An item as a simple flat shape in its colour. */
  /** An item, with a dark halo so it stands out on light floors as well as dark ones. */
  #item(at: Point, item: Item, colour: string): void {
    const ctx = this.#ctx;
    ctx.save();
    ctx.shadowColor = TILES.marks.itemHalo;
    ctx.shadowBlur = Math.max(3, this.#tile * TILES.marks.itemHaloSize);
    // Drawn twice, so the halo is dark enough to see on the lightest floor.
    this.#itemShape(at, item, colour);
    this.#itemShape(at, item, colour);
    ctx.restore();
  }

  #itemShape(at: Point, item: Item, colour: string): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    ctx.fillStyle = colour;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.5, t * 0.08);
    ctx.lineCap = 'round';
    switch (item.kind) {
      case 'potion':
        ctx.fillRect(x + t * 0.44, y + t * 0.22, t * 0.12, t * 0.16);
        ctx.beginPath();
        ctx.roundRect(x + t * 0.32, y + t * 0.36, t * 0.36, t * 0.42, t * 0.1);
        ctx.fill();
        return;
      case 'scroll':
        ctx.fillRect(x + t * 0.26, y + t * 0.32, t * 0.48, t * 0.36);
        ctx.fillStyle = shade(colour, -0.4);
        ctx.fillRect(x + t * 0.32, y + t * 0.42, t * 0.36, t * 0.05);
        ctx.fillRect(x + t * 0.32, y + t * 0.53, t * 0.28, t * 0.05);
        return;
      case 'wand':
        ctx.beginPath();
        ctx.moveTo(x + t * 0.28, y + t * 0.74);
        ctx.lineTo(x + t * 0.72, y + t * 0.26);
        ctx.stroke();
        return;
      case 'ring':
        ctx.beginPath();
        ctx.arc(x + t / 2, y + t / 2, t * 0.2, 0, Math.PI * 2);
        ctx.stroke();
        return;
      case 'gem':
      case 'glass':
        this.#gem(at, colour);
        return;
      case 'rock':
      case 'touchstone':
        ctx.beginPath();
        ctx.ellipse(x + t / 2, y + t * 0.56, t * 0.2, t * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        return;
      case 'weapon':
      case 'ammo':
      case 'armour':
      case 'shield': {
        // Each has its own picture, the same as in the bag.
        const parts = GEAR[gearName(item.kind, item.type) ?? ''] ?? [];
        const size = t * 0.78;
        drawPicture(ctx, parts, x + (t - size) / 2, y + (t - size) / 2, size);
        return;
      }
      case 'amulet':
        ctx.beginPath();
        ctx.arc(x + t / 2, y + t * 0.42, t * 0.16, Math.PI * 0.1, Math.PI * 0.9, true);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + t / 2, y + t * 0.62, t * 0.12, 0, Math.PI * 2);
        ctx.fill();
        return;
    }
  }

  /** A creature in a round badge, as its picture or its letter: monsters in their colour, the prospector in white. */
  #badge(at: Point, kind: string, letter: string, colour: string, prospector: boolean): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    ctx.fillStyle = prospector ? TILES.marks.prospectorBadge : TILES.marks.badge;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1.5, t * 0.08);
    ctx.beginPath();
    ctx.roundRect(x + t * 0.1, y + t * 0.1, t * 0.8, t * 0.8, t * 0.26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = colour;
    if (this.pictures) {
      const size = t * 0.76;
      drawPicture(ctx, figureOf(kind), x + (t - size) / 2, y + (t - size) / 2, size);
      return;
    }
    ctx.font = `700 ${Math.round(t * 0.64)}px 'Chakra Petch', 'Arial Narrow', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, x + t / 2, y + t / 2 + t * 0.03);
  }

  /** A warm glow from the lantern around the prospector. */
  #glow(at: Point): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const p = this.#at(at);
    const cx = p.x + t / 2;
    const cy = p.y + t / 2;
    const g = ctx.createRadialGradient(cx, cy, t * 0.5, cx, cy, t * 4);
    g.addColorStop(0, TILES.marks.lanternGlow);
    g.addColorStop(1, TILES.marks.lanternEdge);
    ctx.fillStyle = g;
    ctx.fillRect(cx - t * 4, cy - t * 4, t * 8, t * 8);
  }

  #outline(at: Point, colour: string, width: number): void {
    const ctx = this.#ctx;
    const t = this.#tile;
    const { x, y } = this.#at(at);
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.strokeRect(x + 1, y + 1, t - 2, t - 2);
  }
}

/**
 * Where the view's edge goes so the prospector stays in view: centred on
 * them, but not past the level's edge, and the level centred if it fits.
 */
export function follow(pos: number, span: number, size: number): number {
  if (size <= span) return (size - span) / 2;
  return Math.max(0, Math.min(size - span, pos + 0.5 - span / 2));
}

/** Squares kept between the look cursor and the view's edge. */
const CURSOR_MARGIN = browser.look.edgeMargin;

/** Where the view's edge goes so a square stays in view: where it is, unless the square is near or past an edge. */
export function keepInView(start: number, at: number, span: number): number {
  const margin = Math.min(CURSOR_MARGIN, Math.max(0, (span - 1) / 2));
  if (at < start + margin) return at - margin;
  if (at + 1 > start + span - margin) return at + 1 - span + margin;
  return start;
}
