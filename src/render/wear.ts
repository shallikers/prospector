import { Color, type Material } from 'three';
import lookLab from '../data/lookLab.json';

/** How worn the level looks: the shared values every worn material reads, so a slider changes them all at once. */
export interface WearUniforms {
  /** How dirty, from 0 for clean to 1 for filthy. */
  readonly uDirt: { value: number };
  /** The colour dirt multiplies into a surface. */
  readonly uDirtColour: { value: Color };
  /** How strongly the dug rock shows its layers and grain, from 0 to 1. */
  readonly uGrain: { value: number };
}

export function makeWear(): WearUniforms {
  return { uDirt: { value: 0 }, uDirtColour: { value: new Color(lookLab.wear.dirtColour) }, uGrain: { value: 0 } };
}

/** What a material is, which decides how it wears: dug rock shows grain, everything shows dirt. */
export type WearPart = 'surface' | 'rock';

/** The end of three.js's fragment shader, where the colour is written out. */
const OUTPUT = '#include <opaque_fragment>';

/** A smooth value noise in three dimensions, from a cheap hash, written for a shader. */
const NOISE = `
float wearHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float wearNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(wearHash(i), wearHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(wearHash(i + vec3(0.0, 1.0, 0.0)), wearHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(wearHash(i + vec3(0.0, 0.0, 1.0)), wearHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(wearHash(i + vec3(0.0, 1.0, 1.0)), wearHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}`;

const D = lookLab.wear;
const num = (value: number): string => value.toFixed(4);

/**
 * Dirt gathers in blotches across the floor and in a band at the foot of every wall, thickest at the bottom.
 * Grain is the dug rock's layers, wavering bands running along the wall, with a fine speckle over them.
 */
const WEAR_CODE = (part: WearPart): string => `
  {
    float broad = wearNoise(vWearWorld * vec3(${num(D.blotchScale)}, ${num(D.blotchScale * 2)}, ${num(D.blotchScale)}));
    float fine = wearNoise(vWearWorld * ${num(D.speckleScale)});
    float blotch = smoothstep(${num(D.blotchFrom)}, ${num(D.blotchTo)}, broad * 0.7 + fine * 0.3);
    float foot = 1.0 - smoothstep(0.0, ${num(D.footHeight)}, vWearWorld.y);
    float grime = clamp(blotch * ${num(D.blotchStrength)} + foot * (0.4 + 0.6 * broad) * ${num(D.footStrength)}, 0.0, 1.0);
    outgoingLight = mix(outgoingLight, outgoingLight * uDirtColour, uDirt * grime);
  }${
    part === 'rock'
      ? `
  {
    vec3 w = vWearWorld;
    float wander = wearNoise(w * ${num(D.layerWander)}) * 3.0;
    float layer = wearNoise(vec3(w.x * ${num(D.layerStretch)}, w.y * ${num(D.layerScale)} + wander, w.z * ${num(D.layerStretch)}));
    float grain = wearNoise(w * ${num(D.grainScale)});
    outgoingLight *= 1.0 - uGrain * (smoothstep(0.35, 0.75, layer) * ${num(D.layerStrength)} + grain * ${num(D.grainStrength)});
  }`
      : ''
  }
  ${OUTPUT}`;

/**
 * Teach a material to wear: dirt, and grain on dug rock. It runs after any patch the material already has, so it
 * works on every shaded material in the level, instanced or not.
 */
export function addWear(material: Material, wear: WearUniforms, part: WearPart): void {
  const earlier = material.onBeforeCompile.bind(material);
  const earlierKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    earlier(shader, renderer);
    Object.assign(shader.uniforms, wear);
    shader.vertexShader = `varying vec3 vWearWorld;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  #ifdef USE_INSTANCING
    vWearWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  #else
    vWearWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif`,
    )}`;
    shader.fragmentShader = `varying vec3 vWearWorld;\nuniform float uDirt;\nuniform vec3 uDirtColour;\nuniform float uGrain;\n${NOISE}\n${shader.fragmentShader.replace(
      OUTPUT,
      WEAR_CODE(part),
    )}`;
  };
  material.customProgramCacheKey = () => `${earlierKey()}-wear-${part}`;
}
