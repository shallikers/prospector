import { CanvasTexture, Group, Sprite, SpriteMaterial, Vector3, SRGBColorSpace } from 'three';
import lookLab from '../data/lookLab.json';
import type { Shade } from '../lab/shading';
import { STEP, type Direction, type Point } from '../rules/grid';
import { disposeObject, makeShadeUniform, setShade, shadeObject } from './shadeMaterial';
import { easeOut, outAndBack, type Tweens } from './tween';

const MOTION = lookLab.animation;

/**
 * One creature on screen: the prospector or a monster. It owns its model and
 * moves it with simple tweens: a hop from square to square, a lunge towards
 * what it attacks, and a recoil when struck.
 *
 * Like a node in Godot's scene tree, it owns its own three.js objects and
 * nothing else draws them.
 */
export class ActorView {
  readonly object = new Group();
  readonly #model: Group;
  /** Holds the model at the size the look lab sets, apart from the squash of a recoil. */
  readonly #sizer = new Group();
  readonly #shade = makeShadeUniform();
  readonly #tweens: Tweens;
  /** Where the actor rests: the centre of its square. */
  readonly #home = new Vector3();
  /** A short move away from home, for lunges and recoils. */
  readonly #offset = new Vector3();
  #hop = 0;
  #letter: Sprite | null = null;
  /** The floor's height at a point, so the actor stands on dips and bumps. */
  #ground: (x: number, z: number) => number = () => 0;

  constructor(model: Group, at: Point, tweens: Tweens) {
    this.#model = model;
    this.#tweens = tweens;
    shadeObject(model, this.#shade);
    this.#sizer.add(model);
    this.object.add(this.#sizer);
    this.#home.set(at.x, 0, at.y);
    this.#apply();
  }

  /** Where the actor stands now, for the camera to follow. */
  get position(): Vector3 {
    return this.object.position;
  }

  setShade(shade: Shade): void {
    setShade(this.#shade, shade);
  }

  /** Draw the model at a multiple of the size it was made at. */
  setSize(size: number): void {
    this.#sizer.scale.setScalar(size);
  }

  /** Turn to face a direction. Models are built facing south. */
  face(direction: Direction): void {
    const step = STEP[direction];
    this.#model.rotation.y = Math.atan2(step.x, step.y);
  }

  /** Hop from one square to the next. */
  hop(to: Point, direction: Direction): void {
    this.face(direction);
    const from = this.#home.clone();
    const target = new Vector3(to.x, 0, to.y);
    this.#tweens.add(MOTION.hopMs, (t) => {
      this.#home.lerpVectors(from, target, easeOut(t));
      this.#hop = outAndBack(t) * MOTION.hopHeight;
      this.#apply();
    });
  }

  /** Lunge part way into the next square and back. */
  lunge(direction: Direction): void {
    this.face(direction);
    const step = STEP[direction];
    this.#tweens.add(MOTION.lungeMs, (t) => {
      const reach = outAndBack(t) * MOTION.lungeReach;
      this.#offset.set(step.x * reach, 0, step.y * reach);
      this.#apply();
    });
  }

  /** Recoil away from a blow coming from a direction, squashing a little. */
  recoil(direction: Direction): void {
    const step = STEP[direction];
    this.#tweens.add(MOTION.recoilMs, (t) => {
      // The blow lands as the lunge reaches its furthest, so the recoil waits for the first part of the lunge.
      const wait = MOTION.recoilWaitShare;
      const k = outAndBack(Math.max(0, (t - wait) / (1 - wait))) * MOTION.recoilDistance;
      this.#offset.set(step.x * k, 0, step.y * k);
      const squash = k * MOTION.recoilSquash;
      this.#model.scale.set(1 + squash, 1 - k, 1 + squash);
      this.#apply();
    });
  }

  /** Show or hide the classic letter above the creature. */
  showLetter(letter: string | null, colour: string): void {
    if (this.#letter) {
      this.object.remove(this.#letter);
      this.#letter.material.map?.dispose();
      this.#letter.material.dispose();
      this.#letter = null;
    }
    if (!letter) return;
    this.#letter = letterSprite(letter, colour);
    this.#letter.position.set(0, 0.95, 0);
    this.object.add(this.#letter);
  }

  dispose(): void {
    this.showLetter(null, '');
    disposeObject(this.object);
  }

  /** Stand on a floor whose height varies, and step onto it now. */
  setGround(ground: (x: number, z: number) => number): void {
    this.#ground = ground;
    this.#apply();
  }

  #apply(): void {
    this.object.position.copy(this.#home).add(this.#offset);
    this.object.position.y += this.#hop + this.#ground(this.object.position.x, this.object.position.z);
  }
}

/**
 * A creature's classic letter, such as "r" for a rat, drawn on a sprite that
 * always faces the camera and shows through walls. The series' 3D letters
 * have capitals only, and Hack's letters for animals are small letters, so
 * this draws the letter as text.
 */
function letterSprite(letter: string, colour: string): Sprite {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    context.font = `bold ${size * 0.78}px ui-monospace, "Cascadia Mono", Menlo, Consolas, monospace`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = size * 0.12;
    context.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    context.strokeText(letter, size / 2, size / 2);
    context.fillStyle = colour;
    context.fillText(letter, size / 2, size / 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, depthTest: false, transparent: true }));
  sprite.scale.set(0.5, 0.5, 1);
  sprite.renderOrder = 10;
  return sprite;
}
