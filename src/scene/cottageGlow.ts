// A soft warm glow around the outside of the cottage at night, as if light
// spilled from its windows and door: strongest at the foot of the walls,
// fading over a couple of metres across the meadow and up the walls.
//
// It's an ambient (indirect) term added in the shaders of the meadow and of
// the cottage's outside faces, not real lights, so it costs almost nothing,
// never leaks into the room, and doesn't change the scene's light count.

import { Color, type Material, type WebGLProgramParametersWithUniforms } from 'three'

export const cottageGlowUniforms = {
  /** Glow colour × strength; black by day. Driven by NightLights. */
  uCottageGlow: { value: new Color(0, 0, 0) },
  /** The same glow washing over the roof and chimney; black by day. */
  uCottageRoofGlow: { value: new Color(0, 0, 0) },
}

/** Outer footprint of the cottage walls (x, z half-extents, metres). */
const HALF = [1.55, 2.6] as const
/** How quickly the glow fades away from the walls, and up them (metres). */
const REACH = 1.7
const HEIGHT = [0.4, 3.4] as const
/** Roof footprint (to the eaves), where the roof glow starts, and where it has faded to half (metres). */
const ROOF_HALF = [1.9, 2.8] as const
const ROOF_Y = [2.7, 3.1, 5.4] as const

/** GLSL: declares the uniform and `vec3 cottageGlow(vec3 worldPos)`. */
export const COTTAGE_GLOW_GLSL = /* glsl */ `
uniform vec3 uCottageGlow;
uniform vec3 uCottageRoofGlow;
vec3 cottageGlow(vec3 p) {
  vec2 d2 = max(abs(p.xz) - vec2(${HALF[0].toFixed(2)}, ${HALF[1].toFixed(2)}), 0.0);
  float d = length(d2);
  float fall = exp(-d / ${REACH.toFixed(2)});
  float lift = 1.0 - smoothstep(${HEIGHT[0].toFixed(2)}, ${HEIGHT[1].toFixed(2)}, p.y);
  // the roof: brightest along the eaves, still half as bright at the ridge and chimney top
  float dr = length(max(abs(p.xz) - vec2(${ROOF_HALF[0].toFixed(2)}, ${ROOF_HALF[1].toFixed(2)}), 0.0));
  float roof = exp(-dr / 0.6) * smoothstep(${ROOF_Y[0].toFixed(2)}, ${ROOF_Y[1].toFixed(2)}, p.y)
             * mix(1.0, 0.5, smoothstep(${ROOF_Y[1].toFixed(2)}, ${ROOF_Y[2].toFixed(2)}, p.y));
  return uCottageGlow * fall * fall * lift + uCottageRoofGlow * roof;
}
`

/** Give a plain Lambert/Standard material the glow (for meadow pieces with no other patch, like the stone base). */
export function patchCottageGlow<M extends Material>(material: M): M {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, cottageGlowUniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGlowWorld;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGlowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGlowWorld;\n${COTTAGE_GLOW_GLSL}`)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nirradiance += cottageGlow(vGlowWorld);')
  }
  material.customProgramCacheKey = () => 'cottage-glow'
  return material
}
