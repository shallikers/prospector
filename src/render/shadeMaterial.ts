import { Vector2, Vector3, type Material, type Mesh, type Object3D, type Texture } from 'three';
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

/** What the wall shader needs to know about the open floor around it. */
export interface WallFieldUniforms {
  /**
   * The open field, two bytes a sample. Red: 0 is open floor, up to 254 is two squares into a wall, 255 is
   * rock. Green: the distance to rock, 0 to 254 for up to two squares, 255 for further.
   */
  readonly uField: { value: Texture };
  /** Each square's light, one sample a square: red is brightness over two, green is colour kept. */
  readonly uLight: { value: Texture };
  /** The map's size in squares, and the samples per square. */
  readonly uFieldSize: { value: Vector3 };
  /** 0 keeps wall tops whole, 1 fades them where they run back into rock, 2 fades them on every side. */
  readonly uFadeTops: { value: number };
  /**
   * How far a top stays fully lit from its front edge, how far it then takes to fade, and how near rock
   * must be for it to fade at all, in squares.
   */
  readonly uTopFade: { value: Vector3 };
}

/**
 * The instanced shade, plus two rules for walls, read from the open field:
 * - A side face that looks into rock, rather than onto floor, is black, so
 *   the back of a wall never shows against the dark.
 * - A wall's top keeps a lit edge along the floor, then fades to black as it
 *   runs back into the rock. A wall with floor on both sides can stay whole.
 * - A wall's top takes its light from a blend of the squares around it, so
 *   light fades smoothly along the tops instead of stepping square by square.
 */
export function shadeWallWithField(material: Material, field: WallFieldUniforms): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, field);
    shader.vertexShader = `attribute vec2 aShade;\nvarying vec2 vShade;\nvarying vec3 vWallWorld;\nvarying vec3 vWallNormal;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
  vShade = aShade;
  vWallNormal = normal;
  vWallWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`,
    )}`;
    shader.fragmentShader = `varying vec2 vShade;\nvarying vec3 vWallWorld;\nvarying vec3 vWallNormal;
uniform sampler2D uField;\nuniform sampler2D uLight;\nuniform vec3 uFieldSize;\nuniform float uFadeTops;\nuniform vec3 uTopFade;
${shader.fragmentShader.replace(
  OUTPUT,
  `vec2 wallLight = vShade;
  {
    float perSquare = uFieldSize.z;
    if (abs(vWallNormal.y) < 0.5) {
      // Look half a sample past the face: anything but open floor there means the face looks into rock.
      vec2 beyond = vWallWorld.xz + vWallNormal.xz * (0.5 / perSquare);
      ivec2 sampleAt = ivec2(floor((beyond + 0.5) * perSquare));
      if (texelFetch(uField, sampleAt, 0).r > 0.0) outgoingLight = vec3(0.0);
    } else if (vWallNormal.y > 0.5) {
      vec2 uv = (vWallWorld.xz + 0.5) / uFieldSize.xy;
      // Blend the light of the squares around this point, so it fades smoothly along the top.
      wallLight = texture(uLight, uv).rg * vec2(2.0, 1.0);
      if (uFadeTops > 0.5) {
        vec2 field = texture(uField, uv).rg * 255.0 / 254.0 * 2.0;
        float fade = smoothstep(uTopFade.x, uTopFade.x + uTopFade.y, field.r);
        // Fading only into rock: a top far from any rock stays whole.
        if (uFadeTops < 1.5) fade *= 1.0 - smoothstep(uTopFade.z, uTopFade.z + 0.5, field.g);
        outgoingLight *= 1.0 - fade;
      }
    }
  }
${SHADE_CODE('wallLight')}`,
)}`;
  };
  material.customProgramCacheKey = () => 'shade-wall-field';
}
