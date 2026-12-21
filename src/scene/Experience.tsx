import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import type { PerspectiveCamera, Vector3 } from 'three'
import { Suspense, useEffect } from 'react'
import type { QualitySettings } from '../config/quality'
import { Meadow } from '../meadow/Meadow'
import { MoodDriver } from '../mood/MoodDriver'
import { mood, setMood } from '../mood/store'
import { FairyLights } from './FairyLights'
import { KeyboardMove } from './KeyboardMove'
import { Lighting } from './Lighting'
import { NightLights, type LampClick } from './NightLights'
import { PostFX } from './PostFX'
import { Room } from './Room'
import { SlidingWalls } from './SlidingWalls'
import { roomUniforms } from './roomMaterials'

/** Dev only: exposes the camera, controls, renderer and scene as window.__chi for debugging views. */
function DevHandle() {
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __chi: { camera, controls, gl, scene, mood, setMood, roomUniforms } })
  }, [camera, controls, gl, scene])
  return null
}

/**
 * Keeps close-ups clean: the near clip plane shrinks as the camera gets close
 * to what it orbits (so nearby objects aren't cut off) and grows again when it
 * pulls back (keeping depth precision for the far mountains). Zooming toward
 * the cursor moves the orbit point, so it's kept above the floor and near the room.
 */
function CameraComfort() {
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3 } | null
  useFrame(({ camera }) => {
    if (!controls) return
    const t = controls.target
    t.y = Math.min(Math.max(t.y, 0.05), 8)
    const r = Math.hypot(t.x, t.z)
    if (r > 25) {
      t.x *= 25 / r
      t.z *= 25 / r
    }
    const persp = camera as PerspectiveCamera
    const near = Math.min(Math.max(camera.position.distanceTo(t) * 0.08, 0.01), 0.5)
    if (Math.abs(near - persp.near) > persp.near * 0.15) {
      persp.near = near
      persp.updateProjectionMatrix()
    }
  })
  return null
}

/** Everything inside the <Canvas>. Phase 3 replaces the basic orbit camera. */
export function Experience({ quality, onLampClick }: { quality: QualitySettings; onLampClick: (c: LampClick) => void }) {
  return (
    <>
      <color attach="background" args={['#dcebef']} />
      <fog attach="fog" args={['#dcebef', 60, 620]} />
      <MoodDriver />
      <Lighting shadows={quality.shadows} />
      <Meadow quality={quality} />
      <Suspense fallback={null}>
        <Room shadows={quality.shadows} />
        <NightLights shadows={quality.shadows} onLampClick={onLampClick} />
        <FairyLights />
        <SlidingWalls shadows={quality.shadows} />
      </Suspense>
      <OrbitControls
        makeDefault
        target={[0, 1.6, 0]}
        enableDamping
        minDistance={0.3}
        zoomToCursor
        maxDistance={45}
        maxPolarAngle={1.42}
      />
      {quality.postFX && <PostFX />}
      <CameraComfort />
      <KeyboardMove />
      <DevHandle />
    </>
  )
}
