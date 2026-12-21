// Phase 1 daylight: a warm sun from the upper left plus sky fill.
// Phase 2 replaces this with the time-of-day mood system and baked lightmaps.

import { Environment } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import { SKY, SkyDome } from '../meadow/Sky'

const SUN_DISTANCE = 30

export function Lighting({ shadows }: { shadows: boolean }) {
  const sun = SKY.sunDir.clone().multiplyScalar(SUN_DISTANCE)
  const gl = useThree((s) => s.gl)

  // Everything that casts a shadow (room, plinth, rocks) is static, so the
  // shadow map is drawn once rather than every frame. Anything that moves a
  // caster (e.g. the sliding walls in Phase 3) sets gl.shadowMap.needsUpdate.
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl, shadows])

  return (
    <>
      <hemisphereLight args={['#d6ecff', '#5d8a3a', 0.95]} />
      <directionalLight
        position={sun.toArray()}
        intensity={2.3}
        color="#fff1d6"
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-camera-near={5}
        shadow-camera-far={70}
      />
      {/* sky reflections for the pond and the room's glossy surfaces */}
      <Environment frames={1} resolution={128} environmentIntensity={0.55}>
        <SkyDome />
      </Environment>
    </>
  )
}
