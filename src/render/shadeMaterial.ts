import { Vector2, type Material, type Object3D, type Mesh } from 'three';
import type { Shade } from '../lab/shading';

/** One shared value for every material of a view: x is brightness, y is how much colour is kept. */
export interface ShadeUniform {
  value: Vector2;
}

export function makeShadeUniform(): ShadeUniform {
  return { value: new Vector2(1, 1) };
}

export function setShade(uniform: ShadeUniform, shade: Shade): void {
  uniform.value.set(shade.brightness, shade.saturation);
}

/** The last line of three.js's standard fragment shaders, before the colour is written out. */
const OUTPUT = '#include <opaque_fragment>';

/** Dim the lit colour, and drain its colour towards grey, after three.js has lit it. */
const SHADE_CODE = (shade: string): string => `
  vec3 shadeGrey = vec3(dot(outgoingLight, vec3(0.299, 0.587, 0.114)));
  outgoingLight = mix(shadeGrey, outgoingLight, ${shade}.y) * ${shade}.x;
  ${OUTPUT}`;

/**
 * Teach a three.js material to take its light from the sight rules, so a
 * square can be bright, dim and colourless when remembered, or anything
 * between. The material keeps all of three.js's own lighting; this only adds
 * one step at the very end.
 *
 * The baked room light is applied this way rather than with real lights,
 * as the requirements keep dynamic lighting to a minimum.
 */
export function shadeWithUniform(material: Material, uniform: ShadeUniform): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uShade = uniform;
    shader.fragmentShader = `uniform vec2 uShade;\n${shader.fragmentShader.replace(OUTPUT, SHADE_CODE('uShade'))}`;
  };
  material.customProgramCacheKey = () => 'shade-uniform';
}

/**
 * The same for an instanced mesh: each copy reads its own shade from an
 * `aShade` attribute, so a whole floor of tiles is one draw call.
 */
export function shadeWithAttribute(material: Material): void {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec2 aShade;\nvarying vec2 vShade;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vShade = aShade;',
    )}`;
    shader.fragmentShader = `varying vec2 vShade;\n${shader.fragmentShader.replace(OUTPUT, SHADE_CODE('vShade'))}`;
  };
  material.customProgramCacheKey = () => 'shade-attribute';
}

/** Give every material in an object one shared shade. */
export function shadeObject(object: Object3D, uniform: ShadeUniform): void {
  object.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) shadeWithUniform(material, uniform);
  });
}

/** Free the geometry and materials of everything in an object. */
export function disposeObject(object: Object3D): void {
  object.traverse((child) => {
    const mesh = child as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) material.dispose();
  });
}
