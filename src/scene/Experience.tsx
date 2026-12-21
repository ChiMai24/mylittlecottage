import { OrbitControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { Suspense, useEffect } from 'react'
import type { QualitySettings } from '../config/quality'
import { Meadow } from '../meadow/Meadow'
import { MoodDriver } from '../mood/MoodDriver'
import { mood, setMood } from '../mood/store'
import { FairyLights } from './FairyLights'
import { Lighting } from './Lighting'
import { NightLights, type LampClick } from './NightLights'
import { PostFX } from './PostFX'
import { Room } from './Room'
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
      </Suspense>
      <OrbitControls
        makeDefault
        target={[0, 1.6, 0]}
        enableDamping
        minDistance={3}
        maxDistance={45}
        maxPolarAngle={1.42}
      />
      {quality.postFX && <PostFX />}
      <DevHandle />
    </>
  )
}
