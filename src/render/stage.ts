import {
  Color,
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Camera,
} from 'three';
import lookLab from '../data/lookLab.json';
import type { PlayPoint } from '../input/input';
import type { LookSettings } from '../lab/lookSettings';
import type { Point } from '../rules/grid';

const VIEW = lookLab.view;

/** How far the orthographic camera stands back. With no perspective, distance changes nothing on screen. */
const ORTHO_DISTANCE = 60;

/**
 * The camera, on a rig that follows the prospector. It looks straight down,
 * or from the south at a tilt, with or without perspective, as the look
 * lab's settings ask. Either way about the same number of squares fits the
 * screen's height.
 */
export class CameraRig {
  readonly #ortho = new OrthographicCamera();
  readonly #perspective = new PerspectiveCamera();
  readonly #target = new Vector3();
  #settings: LookSettings['camera'];
  #aspect = 1;

  constructor(settings: LookSettings['camera']) {
    this.#settings = settings;
    this.#place();
  }

  get camera(): Camera {
    return this.#settings.perspective ? this.#perspective : this.#ortho;
  }

  /** The camera's height above the floor, as an angle: 90 degrees is straight down. */
  get elevation(): number {
    return this.#settings.view === 'topDown' ? 90 : this.#settings.tilt;
  }

  apply(settings: LookSettings['camera']): void {
    this.#settings = settings;
    this.#place();
  }

  resize(aspect: number): void {
    this.#aspect = aspect;
    this.#place();
  }

  /** Glide towards a point on the floor; snap there at once if asked. */
  follow(point: Vector3, seconds: number, snap = false): void {
    const share = snap ? 1 : 1 - Math.exp(-VIEW.followPerSecond * seconds);
    this.#target.lerp(point, share);
    this.#place();
  }

  /** The square of the floor under a point on the screen, or null if the point is off the floor. */
  pick(point: PlayPoint): Point | null {
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(point.x, point.y), this.camera);
    const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3());
    return hit ? { x: Math.round(hit.x), y: Math.round(hit.z) } : null;
  }

  /** Where the centre of a square appears on the screen, from -1 to 1 each way. The opposite of pick. */
  project(square: Point): PlayPoint {
    const point = new Vector3(square.x, 0, square.y).project(this.camera);
    return { x: point.x, y: point.y };
  }

  #place(): void {
    // Exactly straight down leaves the camera no way to tell which way is up, so stop just short.
    const elevation = (Math.min(this.elevation, 89.9) * Math.PI) / 180;
    const direction = new Vector3(0, Math.sin(elevation), Math.cos(elevation));
    const halfHeight = VIEW.tilesTall / 2;

    const ortho = this.#ortho;
    ortho.left = -halfHeight * this.#aspect;
    ortho.right = halfHeight * this.#aspect;
    ortho.top = halfHeight;
    ortho.bottom = -halfHeight;
    ortho.near = 0.1;
    ortho.far = ORTHO_DISTANCE * 3;
    ortho.position.copy(this.#target).addScaledVector(direction, ORTHO_DISTANCE);
    ortho.lookAt(this.#target);
    ortho.updateProjectionMatrix();

    const perspective = this.#perspective;
    perspective.fov = VIEW.perspectiveFov;
    perspective.aspect = this.#aspect;
    perspective.near = 0.1;
    perspective.far = 200;
    const distance = halfHeight / Math.tan(((VIEW.perspectiveFov / 2) * Math.PI) / 180);
    perspective.position.copy(this.#target).addScaledVector(direction, distance);
    perspective.lookAt(this.#target);
    perspective.updateProjectionMatrix();
  }
}

/**
 * The stage: the renderer, the scene, the lights and the camera rig.
 *
 * The lights only shape the models, so each face reads. How bright a square
 * is comes from its baked light and the lantern, applied by the shading.
 */
export class Stage {
  readonly scene = new Scene();
  readonly renderer: WebGLRenderer;
  readonly rig: CameraRig;

  constructor(canvas: HTMLCanvasElement, settings: LookSettings['camera']) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // Unexplored squares are black.
    this.scene.background = new Color(0x000000);
    this.rig = new CameraRig(settings);

    // three.js measures light in physical units, so a light of strength π lights a face fully.
    const sky = new HemisphereLight(0xffffff, 0x6a6058, 0.62 * Math.PI);
    const key = new DirectionalLight(0xffffff, 0.5 * Math.PI);
    key.position.set(-0.4, 1, 0.7);
    this.scene.add(sky, key);

    this.#fit();
    new ResizeObserver(() => this.#fit()).observe(canvas);
  }

  render(): void {
    this.renderer.render(this.scene, this.rig.camera);
  }

  #fit(): void {
    const canvas = this.renderer.domElement;
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    this.renderer.setSize(width, height, false);
    this.rig.resize(width / height);
  }
}
