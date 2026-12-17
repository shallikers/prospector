import { AdditiveBlending, CanvasTexture, CircleGeometry, Group, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import lookLab from '../data/lookLab.json';
import type { Shade } from '../lab/shading';
import type { Point } from '../rules/grid';
import { itemModel } from './models/items';
import { disposeObject, makeShadeUniform, setShade, shadeObject } from './shadeMaterial';

const MOTION = lookLab.animation;

/**
 * One item lying on the floor. A gem is given more life than anything else
 * on screen: it floats, turns slowly and glints now and then.
 */
export class ItemView {
  readonly object = new Group();
  readonly #model: Group;
  /** Holds the model at the size the look lab sets. */
  readonly #sizer = new Group();
  readonly #shade = makeShadeUniform();
  readonly #isGem: boolean;
  readonly #glint: Sprite | null;
  /** A soft pool of the gem's colour on the floor beneath it. */
  readonly #pool: Mesh | null;
  /** Each gem glints out of step with the others. */
  readonly #phase: number;
  #lit = false;

  constructor(kind: string, at: Point) {
    this.#model = itemModel(kind);
    this.#isGem = kind === 'gem';
    this.#phase = (at.x * 0.37 + at.y * 0.61) % 1;
    shadeObject(this.#model, this.#shade);
    this.#sizer.add(this.#model);
    this.object.add(this.#sizer);
    this.object.position.set(at.x, 0, at.y);
    this.#glint = this.#isGem ? glintSprite() : null;
    if (this.#glint) this.object.add(this.#glint);
    this.#pool = this.#isGem ? colourPool(0xff2f6a) : null;
    if (this.#pool) this.object.add(this.#pool);
    if (this.#isGem) this.#model.position.y = MOTION.gemFloatHeight;
  }

  /** Draw the model at a multiple of the size it was made at. */
  setSize(size: number): void {
    this.#sizer.scale.setScalar(size);
  }

  /** Rest on a floor whose height varies. */
  setGround(ground: (x: number, z: number) => number): void {
    this.object.position.y = ground(this.object.position.x, this.object.position.z);
  }

  setShade(shade: Shade, inView: boolean): void {
    setShade(this.#shade, shade);
    this.object.visible = shade.brightness > 0;
    this.#lit = inView;
    if (this.#pool) this.#pool.visible = inView;
  }

  /** Move the gem's float, turn and glint on to a moment in time. */
  animate(seconds: number): void {
    if (!this.#isGem) return;
    this.#model.rotation.y = seconds * MOTION.gemSpinPerSecond * Math.PI * 2;
    const bob = Math.sin(seconds * MOTION.gemBobPerSecond);
    this.#model.position.y = MOTION.gemFloatHeight + bob * MOTION.gemBobHeight;
    if (this.#pool) (this.#pool.material as MeshBasicMaterial).opacity = MOTION.gemPoolOpacity + bob * MOTION.gemPoolPulse;
    if (!this.#glint) return;
    // A brief star of light once each glint period, only while the gem is in view.
    const cycle = (seconds / MOTION.gemGlintEverySeconds + this.#phase) % 1;
    const window = MOTION.gemGlintShare;
    const flash = cycle < window ? Math.sin((cycle / window) * Math.PI) : 0;
    this.#glint.visible = this.#lit && flash > 0;
    this.#glint.material.rotation = seconds * 1.5;
    this.#glint.scale.setScalar(0.2 + flash * 0.6);
    this.#glint.position.set(0.07, this.#model.position.y + 0.08, 0.07);
  }

  dispose(): void {
    if (this.#glint) {
      this.#glint.material.map?.dispose();
      this.#glint.material.dispose();
    }
    if (this.#pool) {
      (this.#pool.material as MeshBasicMaterial).map?.dispose();
    }
    disposeObject(this.object);
  }
}

/** A soft disc of coloured light lying on the floor. */
function colourPool(colour: number): Mesh {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const glow = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  const pool = new Mesh(
    new CircleGeometry(0.42, 16),
    new MeshBasicMaterial({ color: colour, map: texture, transparent: true, opacity: 0.45, blending: AdditiveBlending, depthWrite: false }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.01;
  pool.renderOrder = 4;
  return pool;
}

/** A four-pointed star of light, for a gem's glint. */
function glintSprite(): Sprite {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const middle = size / 2;
    const glow = context.createRadialGradient(middle, middle, 0, middle, middle, middle);
    glow.addColorStop(0, 'rgba(255,255,255,1)');
    glow.addColorStop(0.25, 'rgba(255,220,235,0.6)');
    glow.addColorStop(1, 'rgba(255,200,220,0)');
    context.fillStyle = glow;
    context.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const radius = i % 2 === 0 ? middle : middle * 0.14;
      context.lineTo(middle + Math.cos(angle) * radius, middle + Math.sin(angle) * radius);
    }
    context.closePath();
    context.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, blending: AdditiveBlending, depthWrite: false, transparent: true }));
  sprite.visible = false;
  sprite.renderOrder = 5;
  return sprite;
}
