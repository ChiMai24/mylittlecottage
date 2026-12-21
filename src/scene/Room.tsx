// Loads the four room GLBs (meshopt-compressed, WebP textures) exactly as
// authored: every object stays a separate, named node so later phases can
// find click targets and slide Wall_Left / Wall_Right.

import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { Mesh, type Material } from 'three'

export const ROOM_FILES = [
  '/models/room_floor_backwall.glb',
  '/models/room_wall_left.glb',
  '/models/room_wall_right.glb',
  '/models/room_furniture.glb',
] as const

const USE_DRACO = false
const USE_MESHOPT = true

function isSeeThrough(material: Material | Material[]) {
  const list = Array.isArray(material) ? material : [material]
  return list.some((m) => m.transparent || m.opacity < 1)
}

export function Room({ shadows }: { shadows: boolean }) {
  const gltfs = useGLTF(ROOM_FILES as unknown as string[], USE_DRACO, USE_MESHOPT)
  const gl = useThree((s) => s.gl)

  useLayoutEffect(() => {
    for (const gltf of gltfs) {
      gltf.scene.traverse((o) => {
        if (!(o as Mesh).isMesh) return
        const mesh = o as Mesh
        // window glass (alpha-blended) must not cast shadows; alpha-mask rug fur is fine
        const glass = /glass/i.test(mesh.name) || isSeeThrough(mesh.material)
        mesh.castShadow = shadows && !glass
        mesh.receiveShadow = shadows
      })
    }
    // the shadow map is static (see Lighting); redraw it now that the room is in
    gl.shadowMap.needsUpdate = true
  }, [gltfs, shadows, gl])

  return (
    <group name="Room">
      {gltfs.map((gltf, i) => (
        <primitive key={ROOM_FILES[i]} object={gltf.scene} />
      ))}
    </group>
  )
}

useGLTF.preload(ROOM_FILES as unknown as string[], USE_DRACO, USE_MESHOPT)
