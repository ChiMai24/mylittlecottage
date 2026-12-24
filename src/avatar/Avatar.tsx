// Chi's avatar: loads public/models/avatar.glb (built by scripts/build-avatar.mjs),
// stands her on the ground, walks or runs her along paths from navigation.ts,
// and blends her clips: idle, walk, run, talk for chat, sitting on a chair, and
// the ones she performs once through (waving hello and goodbye, the dance).
// When she stops she turns straight to the camera.
//
// She casts no real-time shadow (the sun's shadow map is static); a soft
// round shadow under her feet stands in. An invisible cylinder (`AvatarHit`)
// is the quick first test for clicks on her; Interactions.tsx then checks her
// actual body (`userData.body`). Her speech bubble floats above her head.

import { Html, useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AnimationMixer,
  AnimationUtils,
  CanvasTexture,
  CylinderGeometry,
  LoopOnce,
  LoopPingPong,
  LoopRepeat,
  Mesh,
  MeshBasicMaterial,
  Sphere,
  Vector3,
  type AnimationAction,
  type Camera,
  type Group,
  type Material,
  type Object3D,
  type SkinnedMesh,
} from 'three'
import { ARRIVAL_BUBBLES, tourLines } from '../content/lines'
import { useInteraction } from '../interaction/store'
import { patchRoomMaterial } from '../scene/roomMaterials'
import { useSceneReady } from '../ui/sceneReady'
import { avatarGroundY, insideRoom } from './ground'
import { OpenBook } from './OpenBook'
import { buildNavigation, navigationReady, route, type Waypoint } from './navigation'
import { avatarPose, avatarState, clearBubble, markArrived, nextLine, perform, say, sayLines, SEATED_BODY, useAvatar, type Clip } from './store'

export const AVATAR_URL = '/models/avatar.glb'
const HEIGHT = 1.5 // Chi asked for 1.50 m (the plan said 1.67 m)
const SOURCE_HEIGHT = 1.9 // her height in the exported file
const WALK_SPEED = 1.0 // m/s, matched to the walk clip's stride
const RUN_SPEED = 2.7
/** Run when more than this much of the way is still outdoors; indoors she always walks. */
const RUN_FROM = 5
const TURN_RATE = 9
/** Turning on the spot once she's stopped. */
const FACE_RATE = 10
const FADE = 0.25
/** Sitting down and getting up blend slower. */
const SIT_FADE = 0.6
const PORTAL_SECONDS = 0.7
/** Starting to dance she turns to the camera for this long, then keeps to that direction. */
const DANCE_TURN = 1.5

type Mode = 'stand' | 'move' | 'portal'

const hipsAt = new Vector3()

/** Soft round shadow, drawn once. */
function blobTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  grad.addColorStop(0, 'rgba(0,0,0,0.55)')
  grad.addColorStop(0.6, 'rgba(0,0,0,0.25)')
  grad.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

const angleTo = (from: number, to: number) => {
  let d = to - from
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

export function Avatar() {
  const gltf = useGLTF(AVATAR_URL, false, true)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const root = useRef<Group>(null)
  const model = useRef<Group>(null)
  const sceneReady = useSceneReady()
  const { bubble, thinking, seat } = useAvatar()
  const shadow = useRef<Mesh>(null)
  const bubbleEl = useRef<HTMLDivElement>(null)
  const { hovered: hoveredThing } = useInteraction()

  // one-time setup: room lighting patch on her materials, no shadow casting
  useMemo(() => {
    const seen = new Set<Material>()
    gltf.scene.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      m.castShadow = false
      m.receiveShadow = true
      // three.js would measure this once, in one pose, and could stop drawing her in another
      if ((m as SkinnedMesh).isSkinnedMesh) (m as SkinnedMesh).boundingSphere = new Sphere(new Vector3(), Infinity)
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
        if (seen.has(mat)) continue
        seen.add(mat)
        patchRoomMaterial(mat)
      }
    })
  }, [gltf])

  const mixer = useMemo(() => new AnimationMixer(gltf.scene), [gltf])
  const actions = useMemo(() => {
    const map = new Map<Clip, AnimationAction>()
    for (const clip of gltf.animations) {
      // the sitting clip slumps onto her knees after 4 s: rock back and forth through its upright part only
      const used = clip.name === 'sit_chair' ? AnimationUtils.subclip(clip, clip.name, 0, 4 * 30, 30) : clip
      map.set(clip.name as Clip, mixer.clipAction(used))
    }
    return map
  }, [gltf, mixer])

  const hit = useMemo(() => {
    const m = new Mesh(new CylinderGeometry(0.55, 0.55, HEIGHT + 0.2, 10), new MeshBasicMaterial({ visible: false }))
    m.name = 'AvatarHit'
    m.position.y = HEIGHT / 2
    m.userData.body = gltf.scene.getObjectByProperty('isSkinnedMesh', true)
    return m
  }, [gltf])
  const blob = useMemo(() => new MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, opacity: 0.8 }), [])

  const hips = useMemo(() => gltf.scene.getObjectByName('mixamorigHips') ?? gltf.scene.getObjectByName('mixamorig:Hips'), [gltf])
  // sitting, her body is back on the seat and lower: her click target, bubble and shadow go with it
  const body = seat && SEATED_BODY[seat.clip]
  const at: [number, number, number] = body ? [body.x, body.y, body.z] : [0, 0, 0]

  const nav = useRef({
    path: [] as Waypoint[],
    idx: 0,
    targetId: -1,
    quiet: false,
    stroll: false,
    shadow: 0,
    lift: 0,
    slideX: 0,
    slideZ: 0,
    mode: 'stand' as Mode,
    clip: null as Clip | null,
    portalT: 0,
    portalDone: false,
    performing: null as 'wave' | 'dance' | null,
    greeted: false,
  })

  /** Cross-fade to a clip (loops unless it's a one-shot). */
  const play = (clip: Clip, once = false) => {
    const fade = /^sit_/.test(clip) || /^sit_/.test(nav.current.clip ?? '') ? SIT_FADE : FADE
    const n = nav.current
    if (n.clip === clip && !once) return
    const next = actions.get(clip)
    if (!next) return
    const prev = n.clip ? actions.get(n.clip) : null
    next.reset()
    next.setLoop(once ? LoopOnce : clip === 'sit_chair' ? LoopPingPong : LoopRepeat, once ? 1 : Infinity)
    next.clampWhenFinished = once
    next.enabled = true
    next.setEffectiveWeight(1)
    next.play()
    if (prev && prev !== next) prev.crossFadeTo(next, fade, false)
    n.clip = clip
  }

  useEffect(() => {
    play('idle')
    return () => {
      mixer.stopAllAction()
    }
  }, [mixer]) // eslint-disable-line react-hooks/exhaustive-deps

  // greet visitors once the loading screen has gone
  useEffect(() => {
    if (!sceneReady || nav.current.greeted) return
    nav.current.greeted = true
    const t = setTimeout(() => {
      if (nav.current.mode !== 'stand') return // already off somewhere (the tour, a click)
      if (avatarState().dancing) return
      perform('wave')
      sayLines(tourLines('greeting'))
    }, 1400)
    return () => clearTimeout(t)
  }, [sceneReady]) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    const g = root.current
    if (!g) return
    const n = nav.current
    const s = avatarState()
    const pos = avatarPose.position

    if (!navigationReady()) {
      const furniture = scene.getObjectByName('Furniture')
      if (furniture) buildNavigation(furniture)
    }

    // a new destination
    if (s.target && s.target.id !== n.targetId) {
      n.targetId = s.target.id
      n.quiet = s.target.quiet
      n.stroll = s.target.stroll
      const path = route({ x: pos.x, z: pos.z }, s.target)
      if (path && path.length) {
        n.path = path
        n.idx = 0
        n.mode = 'move'
      } else markArrived(s.target.id)
    } else if (!s.target && n.mode === 'move') {
      n.mode = 'stand' // stopped by the chat or the tour
    }

    let speed = 0
    if (n.mode === 'move') {
      const wp = n.path[n.idx]
      if (wp.portal) {
        n.mode = 'portal'
        n.portalT = 0
        n.portalDone = false
      } else {
        const dx = wp.x - pos.x
        const dz = wp.z - pos.z
        const d = Math.hypot(dx, dz)
        // how much of the way is still outdoors decides walk or run
        let outdoors = 0
        let px = pos.x
        let pz = pos.z
        for (let k = n.idx; k < n.path.length && !n.path[k].portal; k++) {
          if (!insideRoom(px, pz)) outdoors += Math.hypot(n.path[k].x - px, n.path[k].z - pz)
          px = n.path[k].x
          pz = n.path[k].z
        }
        const run = outdoors > RUN_FROM && !n.stroll
        speed = run ? RUN_SPEED : WALK_SPEED
        play(run ? 'run' : 'walk')
        const step = Math.min(d, speed * dt)
        if (d > 1e-4) {
          pos.x += (dx / d) * step
          pos.z += (dz / d) * step
          avatarPose.heading += angleTo(avatarPose.heading, Math.atan2(dx, dz)) * Math.min(1, TURN_RATE * dt)
        }
        if (d - step < 0.02) {
          n.idx++
          if (n.idx >= n.path.length) arrive()
        }
      }
    }

    if (n.mode === 'portal') {
      // through the magic door: shrink away, reappear on the other side
      const wp = n.path[n.idx]
      n.portalT += dt / PORTAL_SECONDS
      play('walk')
      if (n.portalT >= 0.5 && !n.portalDone) {
        n.portalDone = true
        pos.x = wp.x
        pos.z = wp.z
        pos.y = avatarGroundY(wp.x, wp.z)
        const next = n.path[n.idx + 1]
        if (next) avatarPose.heading = Math.atan2(next.x - wp.x, next.z - wp.z)
      }
      if (n.portalT >= 1) {
        n.idx++
        n.mode = 'move'
        if (n.idx >= n.path.length) arrive()
      }
    }

    // a wave or a dance: once through, then back to whatever she was doing
    const act = n.mode === 'stand' ? s.performing : null
    const acting = act && actions.get(act)
    if (act !== n.performing) {
      n.performing = act
      if (act) play(act, true)
    } else if (acting && acting.time > acting.getClip().duration - FADE) perform(null)

    if (n.mode === 'stand') {
      if (!act) play(s.seat ? s.seat.clip : (s.hold ?? 'idle'))
      // turn to a point she was told to face, else the camera; on a seat she faces its way
      const point = s.faceTo && !act ? s.faceTo : camera.position
      const want =
        act === 'dance' && acting && acting.time > DANCE_TURN
          ? avatarPose.heading
          : s.seat
            ? s.seat.heading
            : Math.atan2(point.x - pos.x, point.z - pos.z)
      avatarPose.heading += angleTo(avatarPose.heading, want) * Math.min(1, FACE_RATE * dt)
    }

    // feet on the ground (eased, so steps up and down look like steps)
    const ground = avatarGroundY(pos.x, pos.z)
    pos.y += (ground - pos.y) * Math.min(1, dt * 12)
    if (Math.abs(ground - pos.y) > 0.6) pos.y = ground

    g.position.copy(pos)
    n.lift += ((s.seat?.lift ?? 0) - n.lift) * Math.min(1, dt * 6)
    n.slideX += ((s.seat?.slide?.x ?? 0) - n.slideX) * Math.min(1, dt * 6)
    n.slideZ += ((s.seat?.slide?.z ?? 0) - n.slideZ) * Math.min(1, dt * 6)
    g.position.x += n.slideX
    g.position.y += n.lift
    g.position.z += n.slideZ
    g.rotation.y = avatarPose.heading
    const shrink = n.mode === 'portal' ? Math.abs(1 - n.portalT * 2) : 1
    const k = (HEIGHT / SOURCE_HEIGHT) * (0.05 + 0.95 * shrink)
    model.current?.scale.setScalar(k)
    avatarPose.moving = n.mode === 'move' || n.mode === 'portal'
    avatarPose.ready = true

    mixer.update(dt)

    // the dance steps about: her shadow goes with her hips
    if (shadow.current && hips) {
      hips.getWorldPosition(hipsAt)
      const k = act === 'dance' ? 1 : 0
      n.shadow += (k - n.shadow) * Math.min(1, dt * 5)
      g.worldToLocal(hipsAt)
      shadow.current.position.x = at[0] + hipsAt.x * n.shadow
      shadow.current.position.z = at[2] + hipsAt.z * n.shadow
    }

    if (s.bubble && performance.now() > s.bubble.until && !nextLine()) clearBubble()
  })

  /** Reached the end of the path: she turns to the camera and says something, unless the tour is driving. */
  function arrive() {
    const n = nav.current
    n.mode = 'stand'
    markArrived(n.targetId)
    if (n.quiet || !ARRIVAL_BUBBLES.length) return
    say(ARRIVAL_BUBBLES[Math.floor(Math.random() * ARRIVAL_BUBBLES.length)])
  }

  const hovered = hoveredThing?.interaction.id === 'avatar'
  const text = thinking ? '…' : bubble?.text ?? (hovered ? 'Chat with me?' : null)

  return (
    <group ref={root} name="Avatar">
      <group ref={model}>
        <primitive object={gltf.scene} />
      </group>
      <group position={at}>
        <primitive object={hit} />
      </group>
      {seat?.reading && <OpenBook />}
      <mesh ref={shadow} rotation-x={-Math.PI / 2} position={[at[0], 0.012, at[2]]} visible={!seat} material={blob} renderOrder={1} raycast={() => {}}>
        <planeGeometry args={[0.8, 0.8]} />
      </mesh>
      {text && (
        <Html
          position={[at[0], HEIGHT + 0.22 + at[1], at[2]]}
          center
          zIndexRange={[15, 0]}
          style={{ pointerEvents: 'none' }}
          calculatePosition={(el, cam, size) => onScreen(el, cam, size, bubbleEl.current)}
        >
          <div key={text} ref={bubbleEl} className={`speech-bubble${thinking ? ' is-thinking' : ''}`}>
            {text}
          </div>
        </Html>
      )}
    </group>
  )
}

/**
 * Where the speech bubble goes on screen: above her head, but nudged back
 * inside the edges when she's close to the camera (the tour inside the room).
 */
const bubblePoint = new Vector3()
function onScreen(el: Object3D, cam: Camera, size: { width: number; height: number }, bubble: HTMLDivElement | null) {
  bubblePoint.setFromMatrixPosition(el.matrixWorld).project(cam)
  let x = ((bubblePoint.x + 1) / 2) * size.width
  let y = ((1 - bubblePoint.y) / 2) * size.height
  if (bubble) {
    const margin = 10
    const halfW = bubble.offsetWidth / 2
    // the bubble is centred on the point and lifted by half its height (.speech-bubble)
    y = Math.max(y, bubble.offsetHeight + margin)
    x = Math.min(Math.max(x, halfW + margin), size.width - halfW - margin)
  }
  return [x, y]
}

useGLTF.preload(AVATAR_URL, false, true)
