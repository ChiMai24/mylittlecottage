// Shared shader patch for the meadow: wind sway for grass and flowers, and
// slow-moving cloud shadows drifting across everything on the ground.

import type { Material, WebGLProgramParametersWithUniforms } from 'three'
import { COTTAGE_GLOW_GLSL, cottageGlowUniforms } from '../scene/cottageGlow'

/** One shared clock for every meadow material, ticked by <MeadowClock />. */
export const meadowUniforms = {
  uTime: { value: 0 },
  uCloudShadow: { value: 0.38 }, // how dark a cloud's shadow is (0 = none)
}

const NOISE = /* glsl */ `
uniform float uTime;
uniform float uCloudShadow;
varying vec3 vMeadowWorld;
float mHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float mNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mHash(i), mHash(i + vec2(1, 0)), f.x), mix(mHash(i + vec2(0, 1)), mHash(i + vec2(1, 1)), f.x), f.y);
}
`

const VERT_HEAD = /* glsl */ `
${NOISE}
#ifdef MEADOW_SWAY
uniform float uSwayHeight;
vec2 meadowWind(vec2 p, float t) {
  float gust = mNoise(p * 0.06 + vec2(t * 0.35, t * 0.12));
  float w = sin(t * 1.7 + p.x * 0.45 + p.y * 0.25) * 0.5 + sin(t * 1.1 - p.x * 0.17 + p.y * 0.38) * 0.5;
  return vec2(0.9, 0.4) * (0.05 + 0.16 * gust) + vec2(0.9, 0.4) * w * (0.03 + 0.05 * gust)
       + vec2(-0.4, 0.9) * 0.025 * sin(t * 2.6 + p.y * 1.3);
}
#endif
`

const PROJECT = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vec4 meadowWorld = modelMatrix * mvPosition;
#ifdef MEADOW_SWAY
  float sh = clamp(position.y / uSwayHeight, 0.0, 1.0);
  meadowWorld.xz += meadowWind(meadowWorld.xz, uTime) * sh * sh;
#endif
vMeadowWorld = meadowWorld.xyz;
mvPosition = viewMatrix * meadowWorld;
gl_Position = projectionMatrix * mvPosition;
`

const FRAG_SHADE = /* glsl */ `
#include <color_fragment>
{
  vec2 cp = vMeadowWorld.xz * 0.035 + vec2(uTime * 0.018, uTime * 0.007);
  float c = mNoise(cp) * 0.65 + mNoise(cp * 2.3 + 4.1) * 0.35;
  float shade = smoothstep(0.52, 0.66, c);
  diffuseColor.rgb *= 1.0 - uCloudShadow * shade;
}
`

/** The cottage's warm night glow, added to the meadow's ambient light. */
const FRAG_GLOW = /* glsl */ `
#include <lights_fragment_maps>
irradiance += cottageGlow(vMeadowWorld);
`

/**
 * Patch a built-in material (Lambert/Standard) so it gets cloud shadows and,
 * with `swayHeight`, wind sway that grows with the vertex's local height.
 */
export function patchMeadowMaterial<M extends Material>(material: M, swayHeight?: number): M {
  if (swayHeight) material.defines = { ...(material.defines ?? {}), MEADOW_SWAY: '' }
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTime = meadowUniforms.uTime
    shader.uniforms.uCloudShadow = meadowUniforms.uCloudShadow
    Object.assign(shader.uniforms, cottageGlowUniforms)
    if (swayHeight) shader.uniforms.uSwayHeight = { value: swayHeight }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <project_vertex>', PROJECT)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}\n${COTTAGE_GLOW_GLSL}`)
      .replace('#include <color_fragment>', FRAG_SHADE)
      .replace('#include <lights_fragment_maps>', FRAG_GLOW)
  }
  material.customProgramCacheKey = () => `meadow-${swayHeight ?? 0}`
  return material
}
