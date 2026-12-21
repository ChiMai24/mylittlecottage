// Baked lightmaps from the Blender bake (scripts/bake/bake_lightmaps.py).
// public/lightmaps/manifest.json lists one image per mood per atlas. If it's
// missing, the room simply uses live lighting.
//
// Images are 8-bit sRGB-encoded light values: decoded = texel * scale.

import { LinearFilter, SRGBColorSpace, Texture, TextureLoader } from 'three'
import type { MoodName } from '../mood/moods'
import { newLightmapSlot, type LightmapSlot } from './roomMaterials'

/** One atlas per room GLB, plus the top-down floor-light map used by the rugs. */
export type AtlasName = 'floor_backwall' | 'wall_left' | 'wall_right' | 'furniture' | 'floorlight'
export const ATLASES: AtlasName[] = ['floor_backwall', 'wall_left', 'wall_right', 'furniture', 'floorlight']

/** Which atlas each room file's meshes use (same order as ROOM_FILES); the front wall and roof have none. */
export const FILE_ATLAS: (AtlasName | null)[] = ['floor_backwall', 'wall_left', 'wall_right', null, null, 'furniture']

/** Meshes that read the top-down floor-light map instead of their own UV2 (the rugs' fur shells). */
export const usesFloorLight = (name: string) => /^(Rug|WavyRug)/.test(name)

type ManifestEntry = { file: string; scale: number }
export type LightmapManifest = {
  version: number
  /** Overall brightness of the bake in three.js; tune here without re-baking. */
  exposure: number
  moods: Partial<Record<MoodName, Partial<Record<AtlasName, ManifestEntry>>>>
}

export type LoadedLightmaps = {
  manifest: LightmapManifest
  textures: Partial<Record<MoodName, Partial<Record<AtlasName, { texture: Texture; scale: number }>>>>
}

/** One uniform slot per atlas, shared by every material in that atlas. */
export const lightmapSlots: Record<AtlasName, LightmapSlot> = {
  floor_backwall: newLightmapSlot(),
  wall_left: newLightmapSlot(),
  wall_right: newLightmapSlot(),
  furniture: newLightmapSlot(),
  floorlight: newLightmapSlot(),
}

let manifestPromise: Promise<LightmapManifest | null> | null = null

/** The manifest, or null when no bake has been done yet. */
export function fetchLightmapManifest() {
  manifestPromise ??= fetch('/lightmaps/manifest.json')
    .then((r) => (r.ok && r.headers.get('content-type')?.includes('json') ? r.json() : null))
    .catch(() => null)
  return manifestPromise
}

/** Load every lightmap image listed in the manifest. */
export async function loadLightmaps(manifest: LightmapManifest): Promise<LoadedLightmaps> {
  const loader = new TextureLoader()
  const textures: LoadedLightmaps['textures'] = {}
  const jobs: Promise<void>[] = []
  for (const [moodName, atlases] of Object.entries(manifest.moods) as [MoodName, Partial<Record<AtlasName, ManifestEntry>>][]) {
    textures[moodName] = {}
    for (const [atlas, entry] of Object.entries(atlases) as [AtlasName, ManifestEntry][]) {
      jobs.push(
        loader.loadAsync(`/lightmaps/${entry.file}`).then((t) => {
          t.colorSpace = SRGBColorSpace
          // atlases follow glTF UV convention (no flip); the floor-light map is a plain top-down image
          t.flipY = atlas === 'floorlight'
          // no mipmaps: they would blend neighbouring UV charts together in the distance
          t.generateMipmaps = false
          t.minFilter = LinearFilter
          t.magFilter = LinearFilter
          t.needsUpdate = true
          textures[moodName]![atlas] = { texture: t, scale: entry.scale * manifest.exposure }
        }),
      )
    }
  }
  await Promise.all(jobs)
  return { manifest, textures }
}

/** Does every atlas have a lightmap for every mood? */
export function isComplete(l: LoadedLightmaps) {
  return (['morning', 'dawn', 'night'] as MoodName[]).every((m) => ATLASES.every((a) => l.textures[m]?.[a]))
}
