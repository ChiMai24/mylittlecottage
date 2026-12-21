// One shader patch for every room material. It adds:
//  - indoor ambient: the room has no ceiling, so the live sky fill would light
//    the inside as brightly as the meadow. Inside the room's volume the sky
//    fill is turned down, so sunlight through the window reads as the main light.
//  - baked lightmaps (when present): two lightmaps (A, B) cross-faded by uLmMix,
//    replacing the live sky fill. They hold the soft light only (sky + bounces);
//    the sun itself stays live, shadow-mapped through the window. Rugs use a
//    top-down "floor light" map instead (their fur shells have no UV2).
//  - glow regions: lamp shades and the wall light glow at night, in their own colour.

import { Color, Texture, Vector2, Vector4, type Material, type WebGLProgramParametersWithUniforms } from 'three'
import { COTTAGE_GLOW_GLSL, cottageGlowUniforms } from './cottageGlow'

/** Shared by all room materials; driven by RoomLightingDriver each frame. */
export const roomUniforms = {
  uIndoorGain: { value: 1 }, // the mood's indoorGain: scales the room's soft light indoors
  uBakeWeight: { value: 0 }, // 0 = live sky fill, 1 = lightmap replaces it
  uLmMix: { value: 0 }, // 0 = lightmap A, 1 = lightmap B
  uIndoorAmbient: { value: 0.34 }, // sky fill inside the room when there's no bake
  // live direct light inside the room: 1 normally; without shadows (low graphics)
  // nothing stops the sun shining through the back wall, so by day it's turned off indoors
  uIndoorDirect: { value: 1 },
  // extra soft light inside the room only (by day), on baked and live-lit surfaces alike
  uIndoorFill: { value: new Color(0, 0, 0) },
}

/** Interior volume (metres): x, z ranges and wall height. From scene-manifest.json. */
export const INTERIOR = { x: [-1.35, 1.35], z: [-2.25, 2.25], height: 3.1 } as const

export type LightmapSlot = { uLmA: { value: Texture | null }; uLmB: { value: Texture | null }; uLmScaleA: { value: number }; uLmScaleB: { value: number } }
export const newLightmapSlot = (): LightmapSlot => ({
  uLmA: { value: null },
  uLmB: { value: null },
  uLmScaleA: { value: 1 },
  uLmScaleB: { value: 1 },
})

export type GlowRegion = {
  /** Cylinder centre (x, z) and radius; use a large radius for "the whole mesh". */
  cx: number
  cz: number
  r: number
  yMin: number
  yMax: number
  /** Linear colour × strength; written each frame by the lamp code. */
  color: { value: Color }
}

export type RoomPatch = {
  lightmap?: LightmapSlot
  /** Sample the lightmap by world XZ over the room floor (rugs) instead of UV2. */
  planar?: boolean
  glows?: GlowRegion[] // up to 2
  /** How much the surface's own colour tints the glow (0 = pure light colour). */
  glowTint?: number
}

const VERT_HEAD = /* glsl */ `
varying vec3 vRoomWorld;
#if defined(ROOM_LIGHTMAP) && !defined(ROOM_PLANAR)
  #ifndef USE_UV1
    attribute vec2 uv1;
  #endif
  varying vec2 vLmUv;
#endif
`

const VERT_BODY = /* glsl */ `
#include <project_vertex>
vRoomWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#if defined(ROOM_LIGHTMAP) && !defined(ROOM_PLANAR)
  vLmUv = uv1;
#endif
`

const FRAG_HEAD = /* glsl */ `
${COTTAGE_GLOW_GLSL}
varying vec3 vRoomWorld;
uniform float uBakeWeight;
uniform float uIndoorGain;
uniform float uIndoorAmbient;
uniform float uIndoorDirect;
uniform vec3 uIndoorFill;
#ifdef ROOM_LIGHTMAP
  uniform sampler2D uLmA;
  uniform sampler2D uLmB;
  uniform float uLmScaleA;
  uniform float uLmScaleB;
  uniform float uLmMix;
  #ifndef ROOM_PLANAR
    varying vec2 vLmUv;
  #endif
#endif
#ifdef ROOM_GLOW
  uniform vec4 uGlowCyl0; uniform vec2 uGlowY0; uniform vec3 uGlowColor0;
  uniform vec4 uGlowCyl1; uniform vec2 uGlowY1; uniform vec3 uGlowColor1;
  uniform float uGlowTint;
  float roomGlowMask(vec4 cyl, vec2 yr) {
    float r = length(vRoomWorld.xz - cyl.xy);
    return (1.0 - smoothstep(cyl.z * 0.9, cyl.z, r)) * step(yr.x, vRoomWorld.y) * step(vRoomWorld.y, yr.y);
  }
#endif
float roomIndoor() {
  vec3 p = vRoomWorld;
  // the walls' inner faces count as inside; their outer faces (0.12 m further out) don't
  float inX = step(${INTERIOR.x[0].toFixed(3)} - 0.04, p.x) * step(p.x, ${INTERIOR.x[1].toFixed(3)} + 0.04);
  float inZ = step(${INTERIOR.z[0].toFixed(3)} - 0.04, p.z) * step(p.z, ${INTERIOR.z[1].toFixed(3)} + 0.1);
  float inY = step(p.y, ${INTERIOR.height.toFixed(3)} - 0.05);
  return inX * inZ * inY;
}
`

const FRAG_MAPS = /* glsl */ `
#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
{
  float indoor = roomIndoor();
  float skyFill = mix(1.0, uIndoorAmbient, indoor);
  irradiance *= skyFill;
  #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && defined( STANDARD )
    iblIrradiance *= skyFill;
  #endif
  #ifdef ROOM_LIGHTMAP
    #ifdef ROOM_PLANAR
      vec2 lmUv = vec2((vRoomWorld.x - ${INTERIOR.x[0].toFixed(3)}) / ${(INTERIOR.x[1] - INTERIOR.x[0]).toFixed(3)},
                       (-vRoomWorld.z - ${(-INTERIOR.z[1]).toFixed(3)}) / ${(INTERIOR.z[1] - INTERIOR.z[0]).toFixed(3)});
    #else
      vec2 lmUv = vLmUv;
    #endif
    vec3 lm = mix(texture2D(uLmA, lmUv).rgb * uLmScaleA, texture2D(uLmB, lmUv).rgb * uLmScaleB, uLmMix);
    irradiance = mix(irradiance, lm, uBakeWeight);
    #if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_PMREM ) && defined( STANDARD )
      iblIrradiance *= 1.0 - uBakeWeight;
    #endif
  #endif
  irradiance *= mix(1.0, uIndoorGain, indoor);
  irradiance += uIndoorFill * indoor;
  irradiance += cottageGlow(vRoomWorld) * (1.0 - indoor); // night glow on the cottage's outside
}
#endif
`

const FRAG_END = /* glsl */ `
#include <lights_fragment_end>
{
  float directScale = mix(1.0, uIndoorDirect, roomIndoor());
  reflectedLight.directDiffuse *= directScale;
  reflectedLight.directSpecular *= directScale;
}
`

const FRAG_GLOW = /* glsl */ `
#include <emissivemap_fragment>
#ifdef ROOM_GLOW
{
  vec3 tint = mix(vec3(1.0), diffuseColor.rgb, uGlowTint);
  totalEmissiveRadiance += tint * (uGlowColor0 * roomGlowMask(uGlowCyl0, uGlowY0) + uGlowColor1 * roomGlowMask(uGlowCyl1, uGlowY1));
}
#endif
`

const OFF: GlowRegion = { cx: 0, cz: 0, r: 0, yMin: 1, yMax: 0, color: { value: new Color(0, 0, 0) } }

export function patchRoomMaterial(material: Material, opts: RoomPatch = {}) {
  const defines: Record<string, unknown> = { ...(material.defines ?? {}) }
  delete defines.ROOM_LIGHTMAP // a re-patch starts clean
  delete defines.ROOM_PLANAR
  delete defines.ROOM_GLOW
  if (opts.lightmap) defines.ROOM_LIGHTMAP = ''
  if (opts.planar) defines.ROOM_PLANAR = ''
  if (opts.glows?.length) defines.ROOM_GLOW = ''
  material.defines = defines

  const g0 = opts.glows?.[0] ?? OFF
  const g1 = opts.glows?.[1] ?? OFF
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, roomUniforms, cottageGlowUniforms)
    if (opts.lightmap) Object.assign(shader.uniforms, opts.lightmap)
    if (opts.glows?.length) {
      shader.uniforms.uGlowCyl0 = { value: new Vector4(g0.cx, g0.cz, g0.r, 0) }
      shader.uniforms.uGlowY0 = { value: new Vector2(g0.yMin, g0.yMax) }
      shader.uniforms.uGlowColor0 = g0.color
      shader.uniforms.uGlowCyl1 = { value: new Vector4(g1.cx, g1.cz, g1.r, 0) }
      shader.uniforms.uGlowY1 = { value: new Vector2(g1.yMin, g1.yMax) }
      shader.uniforms.uGlowColor1 = g1.color
      shader.uniforms.uGlowTint = { value: opts.glowTint ?? 0.35 }
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
      .replace('#include <project_vertex>', VERT_BODY)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
      .replace('#include <lights_fragment_maps>', FRAG_MAPS)
      .replace('#include <lights_fragment_end>', FRAG_END)
      .replace('#include <emissivemap_fragment>', FRAG_GLOW)
  }
  material.customProgramCacheKey = () =>
    `room-${opts.lightmap ? 'lm' : ''}-${opts.planar ? 'pl' : ''}-${opts.glows?.length ?? 0}`
  material.needsUpdate = true
}
