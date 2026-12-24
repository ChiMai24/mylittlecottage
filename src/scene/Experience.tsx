import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { Vector3, type PerspectiveCamera } from 'three'
import { surfaceY } from '../meadow/terrainGrid'
import { Suspense, useEffect, useRef } from 'react'
import type { QualitySettings } from '../config/quality'
import { Meadow } from '../meadow/Meadow'
import { MoodDriver } from '../mood/MoodDriver'
import { mood, setMood } from '../mood/store'
import { FairyLights } from './FairyLights'
import { KeyboardMove } from './KeyboardMove'
import { Lighting } from './Lighting'
import { Interactions } from './Interactions'
import { Avatar } from '../avatar/Avatar'
import { Dance } from '../avatar/Dance'
import { PondLife } from '../avatar/PondLife'
import { TourDriver } from '../avatar/TourDriver'
import { CameraGlide } from '../interaction/cameraGlide'
import { SoundScape } from '../audio/SoundScape'
import { BookSpines } from '../play/BookSpines'
import { Butterflies } from '../play/Butterflies'
import { CozyMode } from '../play/CozyMode'
import { GrowthPoster } from '../play/GrowthPoster'
import { Ladybugs } from '../play/Ladybugs'
import { MonitorPage } from '../play/MonitorPage'
import { PhotoShot } from '../play/PhotoShot'
import { Sparkles } from '../play/Sparkles'
import { Vase } from '../play/Vase'
import { NightLights } from './NightLights'
import { PostFX } from './PostFX'
import { Room } from './Room'
import { ChimneySmoke } from './ChimneySmoke'
import { Cutaway } from './Cutaway'
import { DoorFlyIn } from './DoorFlyIn'
import { roomUniforms } from './roomMaterials'
import { markSceneReady } from '../ui/sceneReady'

/** Inside the room's Suspense: once it has drawn a few frames, the loading screen may fade. */
function SceneReady() {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 4) markSceneReady()
  })
  return null
}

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
 * The camera may tilt up to LOOK_UP above horizontal, but never so far that it
 * would sink below the room floor or the meadow. Up close it also stays on the
 * room's open side, never behind the back wall (see BACK_WALL_GUARD).
 */
const LOOK_UP = Math.PI / 6 // 30°
const MAX_POLAR = Math.PI / 2 + LOOK_UP
const EYE_CLEARANCE = 0.12 // metres the camera keeps above the ground
/**
 * Close up, the camera stays on the room's open side, never behind the back
 * wall: past the wall's plane (z < -2.1) it must keep `distance` metres from
 * the room centre, a rule that eases in over the first `ease` metres behind
 * the wall, so swinging round the back pushes the camera gently outward
 * instead of jumping. From farther away the back of the cottage is free to see.
 */
const BACK_WALL_GUARD = { z: -2.1, ease: 1.5, distance: 6 }
const ROOM_CENTRE = new Vector3(0, 1.5, 0)

/** Height of whatever the camera would stand over: the room floor or the meadow. */
function groundY(x: number, z: number) {
  const onPlinth = Math.abs(x) <= 1.59 && z >= -2.49 && z <= 2.4
  return onPlinth ? 0 : surfaceY(x, z)
}

function CameraComfort() {
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; maxPolarAngle: number; enabled: boolean } | null
  useFrame(({ camera }) => {
    if (!controls) return
    if (controls.enabled && camera.position.z < BACK_WALL_GUARD.z) {
      const g = BACK_WALL_GUARD
      const away = camera.position.clone().sub(ROOM_CENTRE)
      const t = Math.min(1, (g.z - camera.position.z) / g.ease)
      const need = g.distance * t * t * (3 - 2 * t)
      if (away.length() < need) camera.position.copy(ROOM_CENTRE).addScaledVector(away.normalize(), need)
    }
    const t = controls.target
    t.y = Math.min(Math.max(t.y, 0.05), 8)
    const r = Math.hypot(t.x, t.z)
    if (r > 25) {
      t.x *= 25 / r
      t.z *= 25 / r
    }
    // Camera height = target.y + dist·cos(polar); cap the polar angle so it stays above the ground.
    const dist = camera.position.distanceTo(t)
    const floor = groundY(camera.position.x, camera.position.z) + EYE_CLEARANCE
    const cosMin = Math.min(Math.max((floor - t.y) / Math.max(dist, 1e-3), -1), 1)
    controls.maxPolarAngle = Math.min(MAX_POLAR, Math.acos(cosMin))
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
export function Experience({ quality, onLampClick }: { quality: QualitySettings; onLampClick: () => void }) {
  return (
    <>
      <color attach="background" args={['#dcebef']} />
      <fog attach="fog" args={['#dcebef', 60, 620]} />
      <MoodDriver />
      <Lighting shadows={quality.shadows} />
      <Meadow quality={quality} />
      <Suspense fallback={null}>
        <Room shadows={quality.shadows} />
        <NightLights shadows={quality.shadows} />
        <FairyLights />
        <Cutaway shadows={quality.shadows} />
        <DoorFlyIn />
        <ChimneySmoke />
        <BookSpines />
        <Vase />
        <Ladybugs />
        <Butterflies />
        <GrowthPoster />
        <Sparkles />
        <SoundScape />
        <CozyMode />
        <MonitorPage />
        <PhotoShot />
        <SceneReady />
        <Interactions onLampClick={onLampClick} />
      </Suspense>
      {/* the avatar streams in after the room */}
      <Suspense fallback={null}>
        <Avatar />
      </Suspense>
      <TourDriver />
      <PondLife />
      <Dance />
      <CameraGlide />
      <OrbitControls
        makeDefault
        target={[-0.4, 1.4, 0.3]}
        enableDamping
        minDistance={0.3}
        zoomToCursor
        maxDistance={45}
        maxPolarAngle={MAX_POLAR}
      />
      {quality.postFX && <PostFX />}
      <CameraComfort />
      <KeyboardMove />
      <DevHandle />
    </>
  )
}
