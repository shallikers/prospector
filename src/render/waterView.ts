import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, ShaderMaterial } from 'three';
import lookLab from '../data/lookLab.json';
import type { Point } from '../rules/grid';
import { blur } from './dugRock';

const WATER = lookLab.water;

/** The kinds of liquid the level can hold. */
export type Liquid = 'shallow' | 'deep' | 'lava';

/** Colours for a kind of liquid, over the data file's own. */
export type LiquidColours = Partial<Record<Liquid, { readonly shore?: string; readonly colour?: string; readonly hot?: string }>>;

/** One square of liquid, and how brightly it is lit, from 0 to 1 or more. */
export interface LiquidSquare extends Point {
  readonly brightness: number;
}

/**
 * Water and lava, drawn as one smooth surface per kind with rounded shores,
 * not as squares. The squares are blurred into a field, as dug rock is, and
 * the surface shows wherever the field is more than half full. A shader
 * moves ripples across water and lets lava creep and glow.
 */
export class WaterView {
  readonly object = new Group();
  readonly #materials: ShaderMaterial[] = [];

  constructor(width: number, height: number, liquids: ReadonlyMap<Liquid, readonly LiquidSquare[]>, colours: LiquidColours = {}) {
    for (const [kind, squares] of liquids) {
      if (squares.length === 0) continue;
      const material = liquidMaterial(kind, colours[kind] ?? {});
      this.#materials.push(material);
      const mesh = new Mesh(surface(width, height, squares, WATER[kind].height), material);
      mesh.frustumCulled = false;
      // Drawn after the floor and the solid models, so see-through water shows what lies under it.
      mesh.renderOrder = 2;
      this.object.add(mesh);
    }
  }

  /** Move the ripples and the lava on. */
  tick(seconds: number): void {
    for (const material of this.#materials) {
      const time = material.uniforms.uTime;
      if (time) time.value = seconds;
    }
  }

  dispose(): void {
    for (const child of this.object.children) if (child instanceof Mesh) child.geometry.dispose();
    for (const material of this.#materials) material.dispose();
  }
}

/**
 * A grid of quads over every square near the liquid, each corner carrying how full of liquid it is and how lit.
 * The shader cuts the surface where the field falls below half, so the shore follows the blurred field smoothly.
 */
function surface(width: number, height: number, squares: readonly LiquidSquare[], y: number): BufferGeometry {
  const n = WATER.perSquare;
  const fieldWidth = width * n + 1;
  const fieldHeight = height * n + 1;
  const full = new Float32Array(fieldWidth * fieldHeight);
  const light = new Float32Array(width * height);
  const wet = new Uint8Array(width * height);
  for (const square of squares) {
    if (square.x < 0 || square.y < 0 || square.x >= width || square.y >= height) continue;
    wet[square.y * width + square.x] = 1;
    light[square.y * width + square.x] = square.brightness;
  }
  // A sample takes the share of the squares it touches that hold liquid, as the dug rock's plan does.
  const squaresOf = (i: number): number[] => (i % n === 0 ? [i / n - 1, i / n] : [Math.floor(i / n)]);
  for (let j = 0; j < fieldHeight; j++) {
    for (let i = 0; i < fieldWidth; i++) {
      let count = 0;
      let filled = 0;
      for (const sy of squaresOf(j)) {
        for (const sx of squaresOf(i)) {
          count++;
          if (sx >= 0 && sy >= 0 && sx < width && sy < height && wet[sy * width + sx]) filled++;
        }
      }
      full[j * fieldWidth + i] = filled / count;
    }
  }
  const field = blur(full, fieldWidth, fieldHeight, WATER.rounding * n);
  const worldOf = (i: number): number => i / n - 0.5;

  const positions: number[] = [];
  const amounts: number[] = [];
  const shades: number[] = [];
  const nearWater = (x: number, z: number): boolean => {
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const sx = x + dx;
        const sz = z + dz;
        if (sx >= 0 && sz >= 0 && sx < width && sz < height && wet[sz * width + sx]) return true;
      }
    }
    return false;
  };
  const brightnessNear = (x: number, z: number): number => {
    // The light of the nearest wet square, so the shore takes the light of its own water.
    let best = 0;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const sx = Math.round(x) + dx;
        const sz = Math.round(z) + dz;
        if (sx >= 0 && sz >= 0 && sx < width && sz < height && wet[sz * width + sx]) best = Math.max(best, light[sz * width + sx] ?? 0);
      }
    }
    return best;
  };
  const corner = (i: number, j: number): void => {
    const x = worldOf(i);
    const z = worldOf(j);
    positions.push(x, y, z);
    amounts.push(field[j * fieldWidth + i] ?? 0);
    shades.push(brightnessNear(x, z));
  };
  for (let sz = 0; sz < height; sz++) {
    for (let sx = 0; sx < width; sx++) {
      if (!nearWater(sx, sz)) continue;
      for (let j = sz * n; j < (sz + 1) * n; j++) {
        for (let i = sx * n; i < (sx + 1) * n; i++) {
          // Skip quads with no liquid at any corner.
          const a = field[j * fieldWidth + i] ?? 0;
          const b = field[j * fieldWidth + i + 1] ?? 0;
          const c = field[(j + 1) * fieldWidth + i + 1] ?? 0;
          const d = field[(j + 1) * fieldWidth + i] ?? 0;
          if (Math.max(a, b, c, d) < 0.4) continue;
          // Wound to face up.
          corner(i, j);
          corner(i, j + 1);
          corner(i + 1, j + 1);
          corner(i, j);
          corner(i + 1, j + 1);
          corner(i + 1, j);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aFull', new Float32BufferAttribute(amounts, 1));
  geometry.setAttribute('aShade', new Float32BufferAttribute(shades, 1));
  return geometry;
}

const VERTEX = `
  attribute float aFull;
  attribute float aShade;
  varying float vFull;
  varying float vShade;
  varying vec2 vPlace;
  void main() {
    vFull = aFull;
    vShade = aShade;
    vPlace = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Smooth value noise, for ripples and the lava's crust. */
const NOISE = `
  float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x), u.y);
  }
`;

const WATER_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uShore;
  uniform vec3 uColour;
  uniform float uOpacity;
  uniform float uDeepOpacity;
  uniform float uScale;
  uniform float uSpeed;
  uniform float uGlint;
  varying float vFull;
  varying float vShade;
  varying vec2 vPlace;
  ${NOISE}
  void main() {
    // The shore is where the field crosses a half; the edge is softened over a hair, so it never steps.
    float edge = smoothstep(0.47, 0.53, vFull);
    if (edge <= 0.0) discard;
    float depth = smoothstep(0.5, 0.95, vFull);
    vec2 p = vPlace * uScale;
    float t = uTime * uSpeed;
    // Two sets of ripples crossing, and a slow swell under them.
    float ripple = noise2(p + vec2(t, t * 0.6)) * 0.6 + noise2(p * 2.1 - vec2(t * 0.8, -t * 1.3)) * 0.4;
    float swell = noise2(vPlace * 0.35 + vec2(t * 0.2, 0.0));
    vec3 colour = mix(uShore, uColour, depth);
    colour *= (0.85 + 0.3 * swell) * (0.9 + 0.2 * ripple);
    // Light catching the crests of the ripples: thin bright lines where two sets of ripples meet, tinted by the water.
    float ridgeA = 1.0 - abs(2.0 * noise2(p * 1.3 + vec2(t, t * 0.6)) - 1.0);
    float ridgeB = 1.0 - abs(2.0 * noise2(p * 1.9 - vec2(t * 0.8, -t * 1.3)) - 1.0);
    float glint = pow(ridgeA * ridgeB, 6.0) * uGlint;
    colour += mix(uShore, vec3(1.0), 0.5) * glint;
    // A thin bright line along the shore, where the water laps.
    float lap = (1.0 - smoothstep(0.5, 0.6, vFull)) * (0.5 + 0.5 * sin(uTime * 1.7 + vPlace.x * 3.0 + vPlace.y * 2.0));
    colour = mix(colour, uShore * 1.4, lap * 0.6);
    float alpha = mix(uOpacity, uDeepOpacity, depth) * edge;
    gl_FragColor = vec4(colour * vShade, alpha);
  }
`;

const LAVA_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uShore;
  uniform vec3 uColour;
  uniform vec3 uHot;
  uniform float uScale;
  uniform float uSpeed;
  varying float vFull;
  varying float vShade;
  varying vec2 vPlace;
  ${NOISE}
  void main() {
    float edge = smoothstep(0.47, 0.53, vFull);
    if (edge <= 0.0) discard;
    float depth = smoothstep(0.5, 0.9, vFull);
    vec2 p = vPlace * uScale * 0.7;
    float t = uTime * uSpeed;
    // Cooler crust drifts over the molten rock; the cracks between plates glow hottest.
    float crust = noise2(p + vec2(t, t * 0.4)) * 0.65 + noise2(p * 2.7 - vec2(t * 0.5, t)) * 0.35;
    float cracks = 1.0 - smoothstep(0.0, 0.12, abs(crust - 0.5));
    vec3 molten = mix(uColour, uHot, cracks);
    vec3 colour = mix(uShore, molten, smoothstep(0.35, 0.6, crust) * 0.6 + cracks * 0.4);
    colour = mix(uShore, colour, depth * 0.85 + 0.15);
    // Lava gives its own light: it stays bright in the dark.
    gl_FragColor = vec4(colour * max(vShade, 0.85), edge);
  }
`;

function liquidMaterial(kind: Liquid, colours: NonNullable<LiquidColours[Liquid]>): ShaderMaterial {
  const look = WATER[kind];
  const common = {
    uTime: { value: 0 },
    uShore: { value: new Color(colours.shore ?? look.shore) },
    uColour: { value: new Color(colours.colour ?? look.colour) },
    uScale: { value: WATER.rippleScale },
  };
  if (kind === 'lava') {
    return new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: LAVA_FRAGMENT,
      uniforms: { ...common, uHot: { value: new Color(colours.hot ?? WATER.lava.hot) }, uSpeed: { value: WATER.flowSpeed } },
      transparent: true,
      side: DoubleSide,
    });
  }
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: WATER_FRAGMENT,
    uniforms: {
      ...common,
      uOpacity: { value: look.opacity },
      uDeepOpacity: { value: look.deepOpacity },
      uSpeed: { value: WATER.rippleSpeed },
      uGlint: { value: WATER.glint },
    },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
  });
}
