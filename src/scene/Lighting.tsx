// Live light for the three moods. By day the sun stands BEHIND the back wall,
// low enough that the walls shade the floor, so inside the room it only comes
// in through the window: from the left of the window in the Morning, from the
// right at Dawn. At Night the same light becomes dim blue moonlight and the
// room's own lamps take over (NightLights).

import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { CubeCamera, DirectionalLight, HalfFloatType, HemisphereLight, Scene, WebGLCubeRenderTarget } from 'three'
import { SkyDome } from '../meadow/Sky'
import { mood } from '../mood/store'
import { SHADOW_ONLY_LAYER } from './SlidingWalls'

const SUN_DISTANCE = 30

export function Lighting({ shadows }: { shadows: boolean }) {
  const gl = useThree((s) => s.gl)
  const sun = useRef<DirectionalLight>(null)
  const hemi = useRef<HemisphereLight>(null)

  // Everything that casts a shadow is static, so shadow maps are drawn only
  // when something changes: the room loading, a mood fade (the sun moves), or
  // a caster moving (e.g. the sliding walls in Phase 3), which must set
  // gl.shadowMap.needsUpdate itself.
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl, shadows])

  // the sun also sees the side walls' shadow-only stand-ins, so a lowered wall
  // still shades the room (see SlidingWalls)
  useLayoutEffect(() => {
    sun.current?.shadow.camera.layers.enable(SHADOW_ONLY_LAYER)
  }, [])

  useFrame(() => {
    const p = mood.current
    if (sun.current) {
      sun.current.position.copy(p.sunDir).multiplyScalar(SUN_DISTANCE)
      sun.current.color.copy(p.sunColor)
      sun.current.intensity = p.sunIntensity
    }
    if (hemi.current) {
      hemi.current.color.copy(p.hemiSky)
      hemi.current.groundColor.copy(p.hemiGround)
      hemi.current.intensity = p.hemiIntensity
    }
  })

  return (
    <>
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        name="Sun"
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
      <MoodEnvironment />
    </>
  )
}

/**
 * Sky reflections (for the pond and the room's glossy surfaces), rendered
 * from a sky dome without the sun disc. Redrawn only while the mood fades.
 */
function MoodEnvironment() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const { envScene, cubeCamera, target } = useMemo(() => {
    const target = new WebGLCubeRenderTarget(128, { type: HalfFloatType })
    const cubeCamera = new CubeCamera(1, 1000, target)
    return { envScene: new Scene(), cubeCamera, target }
  }, [])

  useLayoutEffect(() => {
    scene.environment = target.texture
    return () => {
      scene.environment = null
    }
  }, [scene, target])

  useFrame(() => {
    if (mood.changing) cubeCamera.update(gl, envScene)
  })

  return createPortal(<SkyDome reflection />, envScene)
}
