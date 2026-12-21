// Loads the six room GLBs (meshopt-compressed, WebP textures) exactly as
// authored: every object stays a separate, named node so later phases can
// find click targets, and the cutaway can move Roof, Wall_Front, Wall_Left and
// Wall_Right. Every material gets the room lighting patch (indoor ambient,
// baked lightmaps, lamp-shade glow).

import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useState } from 'react'
import { Color, Mesh, MeshStandardMaterial, type Material } from 'three'
import { mood, moodEase } from '../mood/store'
import { lampBrightness, lampColour, SHADE_GLOW, type LampId } from './lamps'
import { FILE_ATLAS, fetchLightmapManifest, isComplete, lightmapSlots, loadLightmaps, usesFloorLight, type LoadedLightmaps } from './lightmaps'
import { patchRoomMaterial, roomUniforms, type RoomPatch } from './roomMaterials'

export const ROOM_FILES = [
  '/models/room_floor_backwall.glb',
  '/models/room_wall_left.glb',
  '/models/room_wall_right.glb',
  '/models/room_wall_front.glb',
  '/models/room_roof.glb',
  '/models/room_furniture.glb',
] as const

const USE_DRACO = false
const USE_MESHOPT = true

/** Room surfaces reflect the (sun-less) sky only softly. */
const ROOM_ENV_INTENSITY = 0.5

function isSeeThrough(material: Material | Material[]) {
  const list = Array.isArray(material) ? material : [material]
  return list.some((m) => m.transparent || m.opacity < 1)
}

/** Lamp meshes: the light inside should pass through them, and their shades glow. */
const LAMP_MESHES: Record<string, RoomPatch['glows']> = {
  FloorLamp_Mesh0: [SHADE_GLOW.floorUp, SHADE_GLOW.floorReading],
  GreenTableLamp_Mesh: [SHADE_GLOW.green],
  TulipLamp: [SHADE_GLOW.tulip],
}
const NO_SHADOW_CASTERS = /^(FloorLamp_Mesh0|GreenTableLamp_Mesh|TulipLamp)$/

/** Meshes whose built-in emissive glow follows the mood. */
const EMISSIVE = {
  screens: ['Monitor_MonitorScreen', 'Laptop_LaptopScreen'],
  wallLight: ['WallLight_Mesh'],
  fairy: ['FairyLights_Mesh'],
  lantern: ['Wall_Left_LanternGlass'],
  windows: ['Wall_Left_FakeGlass', 'Wall_Front_FakeGlass'],
}
/** The cottage's fake windows glow warm at night, as if lit from inside. */
const WINDOW_GLOW = '#ffc477'
/** At night the room's soft fill takes on the three lamps' colour, this bright. */
const NIGHT_LAMP_FILL = 0.52
const LAMP_IDS: LampId[] = ['floorUp', 'floorReading', 'green']

/** The door lantern's glass glows this colour at night. */
const LANTERN_GLOW = '#ffb45c'

export function Room({ shadows }: { shadows: boolean }) {
  const gltfs = useGLTF(ROOM_FILES as unknown as string[], USE_DRACO, USE_MESHOPT)
  const gl = useThree((s) => s.gl)
  const [lightmaps, setLightmaps] = useState<LoadedLightmaps | null>(null)
  const [tint] = useState(() => ({ sum: new Color(), one: new Color() }))
  const [emissive] = useState(() => ({
    screens: [] as MeshStandardMaterial[],
    wallLight: [] as MeshStandardMaterial[],
    fairy: [] as MeshStandardMaterial[],
    lantern: [] as MeshStandardMaterial[],
    windows: [] as MeshStandardMaterial[],
  }))

  // baked lightmaps, if a bake exists
  useEffect(() => {
    let alive = true
    fetchLightmapManifest().then(async (manifest) => {
      if (!manifest) return
      const loaded = await loadLightmaps(manifest)
      if (alive && isComplete(loaded)) setLightmaps(loaded)
      else if (alive) console.warn('[lightmaps] manifest found but some moods or atlases are missing; using live lighting')
    })
    return () => {
      alive = false
    }
  }, [])

  // shadows and material patches; re-run when lightmaps arrive (adds the lightmap variant).
  // A material shared by meshes that need different patches (one has a lightmap,
  // another doesn't) is cloned, one variant per patch, so each mesh gets the right one.
  useLayoutEffect(() => {
    const variants = new Map<string, Material>()
    emissive.screens.length = emissive.wallLight.length = emissive.fairy.length = emissive.lantern.length = emissive.windows.length = 0
    gltfs.forEach((gltf, fileIndex) => {
      gltf.scene.traverse((o) => {
        if (!(o as Mesh).isMesh) return
        const mesh = o as Mesh
        // window and poster glass (alpha-blended) must not cast shadows; alpha-mask rug fur is fine
        const glass = /glass/i.test(mesh.name) || isSeeThrough(mesh.material)
        mesh.castShadow = shadows && !glass && !NO_SHADOW_CASTERS.test(mesh.name)
        mesh.receiveShadow = shadows

        const planar = usesFloorLight(mesh.name)
        const hasUv2 = !!mesh.geometry.getAttribute('uv1')
        const atlas = lightmaps && !glass && (planar || hasUv2) ? (planar ? 'floorlight' : FILE_ATLAS[fileIndex]) : null
        const glows = LAMP_MESHES[mesh.name]
        const key = `${atlas ?? '-'}|${glows ? mesh.name : '-'}`

        mesh.userData.sourceMaterial ??= mesh.material
        const sources = mesh.userData.sourceMaterial as Material | Material[]
        const variantOf = (src: Material) => {
          const id = `${src.uuid}|${key}`
          let m = variants.get(id)
          if (!m) {
            // the first variant of each source material is the original itself
            const firstUse = ![...variants.keys()].some((k) => k.startsWith(src.uuid))
            m = firstUse ? src : src.clone()
            patchRoomMaterial(m, { lightmap: atlas ? lightmapSlots[atlas] : undefined, planar, glows })
            const std = m as MeshStandardMaterial
            if (std.isMeshStandardMaterial && !glass) std.envMapIntensity = ROOM_ENV_INTENSITY
            variants.set(id, m)
          }
          return m
        }
        mesh.material = Array.isArray(sources) ? sources.map(variantOf) : variantOf(sources)

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const [k, names] of Object.entries(EMISSIVE) as [keyof typeof EMISSIVE, string[]][])
          if (names.includes(mesh.name))
            for (const m of mats) if ((m as MeshStandardMaterial).isMeshStandardMaterial) emissive[k].push(m as MeshStandardMaterial)
      })
    })
    // the shadow maps are static (see Lighting); redraw them now that the room is in
    gl.shadowMap.needsUpdate = true
  }, [gltfs, shadows, gl, lightmaps, emissive])

  useFrame((_, dt) => {
    const p = mood.current
    // lightmaps: A = the mood we're leaving, B = the mood we're entering
    if (lightmaps) {
      for (const [atlas, slot] of Object.entries(lightmapSlots)) {
        const a = lightmaps.textures[mood.fromName]?.[atlas as keyof typeof lightmapSlots]
        const b = lightmaps.textures[mood.name]?.[atlas as keyof typeof lightmapSlots]
        if (a && b) {
          slot.uLmA.value = a.texture
          slot.uLmScaleA.value = a.scale
          slot.uLmB.value = b.texture
          slot.uLmScaleB.value = b.scale
        }
      }
      roomUniforms.uLmMix.value = moodEase()
      roomUniforms.uBakeWeight.value = Math.min(1, roomUniforms.uBakeWeight.value + dt) // fade the bake in once loaded
    } else {
      roomUniforms.uBakeWeight.value = 0
    }

    roomUniforms.uIndoorDirect.value = shadows ? 1 : p.lamps
    roomUniforms.uIndoorGain.value = p.indoorGain
    // night fill: the mood's dim fill gives way to the lamps' (averaged, linear) colour as they come on
    tint.sum.setRGB(0, 0, 0)
    for (const id of LAMP_IDS) tint.sum.add(tint.one.set(lampColour(id)))
    tint.sum.multiplyScalar((NIGHT_LAMP_FILL * lampBrightness()) / LAMP_IDS.length)
    roomUniforms.uIndoorFill.value.copy(p.indoorFill).lerp(tint.sum, p.lamps)

    for (const m of emissive.screens) m.emissiveIntensity = 0.5 + p.screens * 1.6
    for (const m of emissive.wallLight) m.emissiveIntensity = 1 + p.lamps * 3
    for (const m of emissive.fairy) m.emissiveIntensity = 1 + p.fairy * 2.5
    for (const m of emissive.lantern) {
      m.emissive.set(LANTERN_GLOW)
      m.emissiveIntensity = p.lamps * 2.2
    }
    for (const m of emissive.windows) {
      m.emissive.set(WINDOW_GLOW)
      m.emissiveIntensity = p.lamps * 0.9
    }
  })

  return (
    <group name="Room">
      {gltfs.map((gltf, i) => (
        <primitive key={ROOM_FILES[i]} object={gltf.scene} />
      ))}
    </group>
  )
}

useGLTF.preload(ROOM_FILES as unknown as string[], USE_DRACO, USE_MESHOPT)
