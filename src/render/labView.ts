import { Vector3 } from 'three';
import { paletteFor, type LookSettings } from '../lab/lookSettings';
import { shadeFor } from '../lab/shading';
import type { LabEvent } from '../rules/events';
import { distance, type Point } from '../rules/grid';
import type { LabWorld } from '../rules/labWorld';
import { ActorView } from './actorView';
import { HighlightView } from './highlightView';
import { ItemView } from './itemView';
import { FinishMap, type FinishArea } from './finish';
import { LevelView } from './levelView';
import { creatureModel, prospectorModel } from './models/creatures';
import type { Stage } from './stage';
import { Tweens } from './tween';

/**
 * The look lab's whole scene: the level, the prospector, the monsters, the
 * items and the highlights. It is the root of the scene tree. It turns the
 * rules engine's events into movement, and redraws the light whenever the
 * world or the look lab's settings change.
 */
export class LabView {
  readonly tweens = new Tweens();
  readonly #stage: Stage;
  readonly #world: LabWorld;
  readonly #level: LevelView;
  readonly #prospector: ActorView;
  readonly #monsters = new Map<string, ActorView>();
  readonly #items: ItemView[];
  readonly #highlights = new HighlightView();
  #settings: LookSettings;
  #hover: Point | null = null;

  constructor(stage: Stage, world: LabWorld, settings: LookSettings, finish: readonly FinishArea[] = []) {
    this.#stage = stage;
    this.#world = world;
    this.#settings = settings;
    const palette = paletteFor(settings);
    this.#level = new LevelView(world.map, palette, settings, new FinishMap(world.map, finish));
    this.#prospector = new ActorView(prospectorModel(), world.prospector, this.tweens);
    for (const monster of world.monsters) {
      this.#monsters.set(monster.id, new ActorView(creatureModel(monster.kind), monster.position, this.tweens));
    }
    this.#items = world.items.map((item) => new ItemView(item.kind, item.position));
    stage.scene.add(this.#level.object, this.#prospector.object, this.#highlights.object);
    for (const view of this.#monsters.values()) stage.scene.add(view.object);
    for (const view of this.#items) stage.scene.add(view.object);
    this.apply(settings);
    stage.rig.follow(this.#prospector.position, 0, true);
  }

  /** Apply new look settings at once, with no reload. */
  apply(settings: LookSettings): void {
    const paletteChanged =
      settings.palette !== this.#settings.palette || JSON.stringify(settings.colours) !== JSON.stringify(this.#settings.colours);
    this.#settings = settings;
    const palette = paletteFor(settings);
    this.#stage.rig.apply(settings.camera);
    if (paletteChanged) this.#level.setPalette(palette, settings);
    this.#level.applySettings(settings);
    // The floor's bumps can change with the settings, so everything steps onto it again.
    const ground = (x: number, z: number): number => this.#level.groundAt(x, z);
    this.#prospector.setGround(ground);
    for (const view of this.#monsters.values()) view.setGround(ground);
    for (const view of this.#items) view.setGround(ground);
    this.#highlights.setGround(ground);
    this.#refreshHighlights();
    this.#highlights.setColour(palette.hud.accent);
    this.#prospector.setSize(settings.modelSize);
    for (const view of this.#monsters.values()) view.setSize(settings.modelSize);
    for (const view of this.#items) view.setSize(settings.modelSize);
    for (const monster of this.#world.monsters) {
      const letter = settings.letters ? this.#world.creature(monster.kind).letter : null;
      this.#monsters.get(monster.id)?.showLetter(letter, palette.letter);
    }
    this.refresh();
  }

  /** Turn a turn's events into movement, then redraw the light. */
  play(events: readonly LabEvent[]): void {
    for (const event of events) {
      if (event.kind === 'moved') this.#viewOf(event.actor)?.hop(event.to, event.direction);
      if (event.kind === 'bumped') {
        this.#viewOf(event.actor)?.lunge(event.direction);
        this.#viewOf(event.target)?.recoil(event.direction);
      }
    }
    this.refresh();
  }

  /** The square under the pointer, for the target highlight, or null. */
  setHover(point: Point | null): void {
    this.#hover = point;
    this.#refreshHighlights();
  }

  /** Redraw every square's light, and who and what can be seen. */
  refresh(): void {
    const { sight, prospector } = this.#world;
    const settings = this.#settings;
    this.#level.refresh({ sight, prospector, settings });
    const shadeAt = (point: Point) => shadeFor(this.#world.map.at(point), sight.knowledge(point), distance(point, prospector), settings);
    this.#prospector.setShade(shadeAt(prospector));
    for (const monster of this.#world.monsters) {
      const view = this.#monsters.get(monster.id);
      if (!view) continue;
      // Monsters are only drawn while in view: a remembered square shows no one.
      view.object.visible = sight.canSee(monster.position);
      view.setShade(shadeAt(monster.position));
    }
    for (const item of this.#world.items) {
      this.#items[item.id]?.setShade(shadeAt(item.position), sight.canSee(item.position));
    }
    this.#refreshHighlights();
  }

  /** Move everything on by a frame, follow the prospector, and draw. */
  frame(seconds: number, deltaSeconds: number): void {
    this.tweens.step(deltaSeconds * 1000);
    for (const item of this.#items) item.animate(seconds);
    const target = new Vector3(this.#prospector.position.x, 0, this.#prospector.position.z);
    this.#stage.rig.follow(target, deltaSeconds);
    this.#stage.render();
  }

  #refreshHighlights(): void {
    const settings = this.#settings.grid;
    this.#highlights.showReach(settings.reach ? this.#world.reach() : []);
    const hover = settings.target ? this.#hover : null;
    const path = hover ? (this.#world.pathTo(hover) ?? []) : [];
    this.#highlights.showTarget(hover && this.#world.sight.knows(hover) ? hover : null, path);
  }

  #viewOf(actor: string): ActorView | undefined {
    return actor === 'prospector' ? this.#prospector : this.#monsters.get(actor);
  }
}
