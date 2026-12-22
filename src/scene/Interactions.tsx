// Hover and click for every object in src/config/interactions.ts.
//
// - Hover (mouse): the object gets a soft pink-white glow, strongest at its
//   edges (a rim-lit overlay drawn over its own geometry), and a pointer cursor.
//   No glow on the object whose panel is open, so it can be seen clearly.
// - Click or tap: the object grows to 108% and springs back over 0.3 s, the
//   camera glides to face it, and its panel opens.
// - Clicking the avatar glides to face her and opens the chat; clicking the
//   floor or the meadow anywhere else sends her walking there (a little ring
//   marks the spot). Both wait while the tour is running.
//
// Picking uses its own raycaster against just the clickable meshes plus the
// big walls and roof (so nothing is picked through a wall), which is far
// cheaper than testing the whole room on every mouse move.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  Color,
  ShaderMaterial,
  Box3,
  Mesh,
  Object3D,
  Ray,
  Raycaster,
  RingGeometry,
  MeshBasicMaterial,
  Vector2,
  Vector3,
  type Intersection,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  type SkinnedMesh,
} from 'three'
import { bodyHit } from '../avatar/bodyHit'
import { avatarGroundY } from '../avatar/ground'
import { clampTarget } from '../avatar/navigation'
import { avatarPose, avatarState, clearBubble, stopWalking, walkTo } from '../avatar/store'
import { SIT_OFFSET } from '../avatar/Avatar'
import { tourActive } from '../avatar/tour'
import { openChat } from '../chat/store'
import { INTERACTIONS, isClickable, type Interaction } from '../config/interactions'
import { cameraBusy, frameView, glideCamera } from '../interaction/cameraGlide'
import { closePanel, interactionState, openPanel, setHovered, type Picked } from '../interaction/store'
import { mood } from '../mood/store'

/** Meshes that block picking: walls, the cottage's outside and the roof. */
const OCCLUDERS = /^(Wall_(Back|Left|Right|Front)_(Body|Stone)|Roof_(Tiles|Soffit)|Floor_Marble)$/
/** When Chi's click cylinder is narrower than this on screen (px), anywhere on it counts: she's small and hard to hit. */
const SMALL_ON_SCREEN = 45
const PULSE_SECONDS = 0.3
const PULSE_SCALE = 0.08
/** A tap or click moves the pointer less than this (px); more is a drag to orbit. */
const CLICK_SLOP = 6

type Controls = { target: Vector3; enabled: boolean; update: () => void }
type Pulse = { meshes: Mesh[]; centre: Vector3; t: number; base: Map<Mesh, { pos: Vector3; scale: Vector3 }> }

/** Soft pink-white glow: a faint wash plus a rim that brightens where the surface turns away. */
function glowMaterial() {
  return new ShaderMaterial({
    uniforms: { uColour: { value: new Color('#ffc2dd') }, uStrength: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColour;
      uniform float uStrength;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        float facing = abs(dot(normalize(vNormal), normalize(vView)));
        float rim = pow(1.0 - facing, 2.0);
        gl_FragColor = vec4(uColour * (0.12 + 0.55 * rim) * uStrength, 1.0);
      }`,
    blending: AdditiveBlending,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: 2, // DoubleSide: thin cards and posters glow from either side
    toneMapped: false,
  })
}

/** Where a ray first meets the ground (room floor, step, ledge, base or meadow), within 70 m. */
function groundHit(ray: Ray) {
  const p = new Vector3()
  let prev = 0
  for (let t = 0.1; t < 70; t += t < 12 ? 0.04 : 0.15) {
    ray.at(t, p)
    if (p.y <= avatarGroundY(p.x, p.z)) {
      // refine between the last step above ground and this one
      let lo = prev
      let hi = t
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2
        ray.at(mid, p)
        if (p.y <= avatarGroundY(p.x, p.z)) hi = mid
        else lo = mid
      }
      return ray.at(hi, p)
    }
    prev = t
  }
  return null
}

/** Is the mesh drawn right now (it and every ancestor visible)? */
function shown(o: Object3D | null) {
  for (; o; o = o.parent) if (!o.visible) return false
  return true
}

/** Which wall an object hangs on, if any. */
function wallOf(o: Object3D | null) {
  for (; o; o = o.parent) if (/^Wall_(Back|Left|Right)$/.test(o.name)) return o.name
  return null
}

const pictureCache = new Map<string, string | null>()
/** The colour texture of a mesh (a postcard or poster print) as a data URL, for the panel. */
function pictureOf(scene: Object3D, meshName: string) {
  if (pictureCache.has(meshName)) return pictureCache.get(meshName)!
  let url: string | null = null
  const mesh = scene.getObjectByName(meshName) as Mesh | undefined
  const img = (mesh?.material as MeshStandardMaterial | undefined)?.map?.image as CanvasImageSource & { width: number; height: number } | undefined
  if (img?.width) {
    const scale = Math.min(1, 900 / Math.max(img.width, img.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.width * scale)
    canvas.height = Math.round(img.height * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    url = canvas.toDataURL('image/jpeg', 0.88)
  }
  pictureCache.set(meshName, url)
  return url
}

export function Interactions({ onLampClick }: { onLampClick: () => void }) {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as Controls | null

  const lookup = useRef<{ owner: Map<Mesh, Interaction>; pickables: Mesh[]; occluders: Set<Mesh>; partial: boolean } | null>(null)
  const pointer = useRef({ x: 0, y: 0, dirty: false, inside: false, downX: 0, downY: 0, downId: -1 })
  const pulse = useRef<Pulse | null>(null)
  const pendingOpen = useRef<{ at: number; open: () => void } | null>(null)
  const tools = useMemo(() => ({ ray: new Raycaster(), ndc: new Vector2(), box: new Box3(), v: new Vector3() }), [])

  /** Find every clickable mesh once the room has loaded. */
  const build = () => {
    const owner = new Map<Mesh, Interaction>()
    let partial = false
    for (const it of INTERACTIONS) {
      if (!isClickable(it)) continue
      for (const name of it.nodes) {
        const node = scene.getObjectByName(name)
        if (!node && it.optional) {
          partial = true // the avatar streams in after the room: pick up her target on a later frame
          continue
        }
        if (!node) return null // not loaded yet
        node.traverse((o) => {
          if ((o as Mesh).isMesh) owner.set(o as Mesh, it)
        })
      }
    }
    const occluders = new Set<Mesh>()
    scene.traverse((o) => {
      if ((o as Mesh).isMesh && OCCLUDERS.test(o.name)) occluders.add(o as Mesh)
    })
    return { owner, occluders, pickables: [...owner.keys(), ...occluders], partial }
  }

  /** Point the raycaster through a pixel. */
  const aim = (clientX: number, clientY: number) => {
    const rect = gl.domElement.getBoundingClientRect()
    tools.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    tools.ray.setFromCamera(tools.ndc, camera)
  }

  /** A click on no object: send the avatar to that spot on the floor or meadow. */
  const groundClick = (clientX: number, clientY: number) => {
    const l = lookup.current
    if (!l || (controls && !controls.enabled) || tourActive() || !avatarPose.ready) return
    aim(clientX, clientY)
    // the first visible wall, roof or floor in the way decides
    const blocker = tools.ray.intersectObjects([...l.occluders], false).find((h) => shown(h.object))
    let spot: Vector3 | null = null
    if (blocker && blocker.object.name === 'Floor_Marble') spot = blocker.point.clone()
    else if (!blocker) spot = groundHit(tools.ray.ray)
    else {
      const ground = groundHit(tools.ray.ray)
      if (ground && ground.distanceTo(tools.ray.ray.origin) < blocker.distance) spot = ground
    }
    if (!spot) return
    const { x, z } = clampTarget(spot.x, spot.z)
    walkTo(x, z)
    ring.position.set(x, avatarGroundY(x, z) + 0.015, z)
    ringLife.current = 1
  }

  /**
   * Is the pointer really on her? `AvatarHit` is a roomy cylinder round her, so
   * test her body in its current pose, and that no furniture is in front of it.
   */
  const onAvatar = (h: Intersection) => {
    const halfFov = ((camera.fov * Math.PI) / 180) / 2
    const width = (1.1 * gl.domElement.clientHeight) / (2 * Math.tan(halfFov) * h.distance)
    if (width < SMALL_ON_SCREEN) return true
    const body = bodyHit(tools.ray.ray, h.object.userData.body as SkinnedMesh)
    if (body === null) return false
    const furniture = scene.getObjectByName('Furniture')
    if (!furniture) return true
    const far = tools.ray.far
    tools.ray.far = body
    const blocked = tools.ray.intersectObject(furniture, true).length > 0
    tools.ray.far = far
    return !blocked
  }

  /** What's under the pointer: the nearest clickable mesh not hidden behind a wall. */
  const pick = (clientX: number, clientY: number): Picked | null => {
    const l = lookup.current
    if (!l || (controls && !controls.enabled) || tourActive()) return null
    aim(clientX, clientY)
    const hits = tools.ray.intersectObjects(l.pickables, false)
    for (const h of hits) {
      const mesh = h.object as Mesh
      if (!shown(mesh)) continue
      if (l.occluders.has(mesh)) return null
      const it = l.owner.get(mesh)!
      if (it.id === 'avatar' && !onAvatar(h)) continue
      if (it.nightOnly && mood.name !== 'night') continue
      const item = it.item ? it.item(mesh.name) : null
      const meshes = [...l.owner.entries()]
        .filter(([m, o]) => o === it && (!it.item || it.item(m.name) === item))
        .map(([m]) => m)
      return { interaction: it, item, meshes }
    }
    return null
  }

  // pointer events on the canvas
  useEffect(() => {
    const el = gl.domElement
    const p = pointer.current
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return // touch: no hover, just taps
      p.x = e.clientX
      p.y = e.clientY
      p.dirty = true
      p.inside = true
    }
    const leave = () => {
      p.inside = false
      p.dirty = true
    }
    const down = (e: PointerEvent) => {
      p.downX = e.clientX
      p.downY = e.clientY
      p.downId = e.pointerId
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== p.downId || e.button > 0) return
      p.downId = -1
      if (Math.hypot(e.clientX - p.downX, e.clientY - p.downY) > CLICK_SLOP) return // a drag to orbit
      const picked = pick(e.clientX, e.clientY)
      if (picked) activate(picked)
      else groundClick(e.clientX, e.clientY)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointerup', up)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointerup', up)
    }
  })

  /** Click: bounce, glide the camera to face it, then open its panel. */
  const activate = (picked: Picked) => {
    const it = picked.interaction
    if (it.action === 'chat') {
      // stop her, glide round to face her (she sits left of the chat panel), open the chat
      stopWalking()
      closePanel()
      clearBubble()
      const dir = new Vector3(Math.sin(avatarPose.heading), 0, Math.cos(avatarPose.heading))
      const seated = avatarState().seat
      const her = avatarPose.position.clone()
      her.y += seated ? 0.85 : 1.05
      if (seated) her.add(new Vector3(SIT_OFFSET.x, 0, SIT_OFFSET.z).applyAxisAngle(camera.up, avatarPose.heading))
      // face her from the camera's side when she's turned away
      const toCam = new Vector3().subVectors(camera.position, her).setY(0).normalize()
      if (!seated && dir.dot(toCam) < 0.2) dir.copy(toCam)
      dir.setY(0.12)
      const { toPos, toTarget } = frameView(her, dir, 2.1, camera)
      glideCamera(toPos, toTarget)
      openChat()
      return
    }
    startPulse(picked.meshes)
    if (it.action === 'colourWheel') {
      onLampClick()
      return
    }
    if (it.focus !== false) startGlide(picked.meshes, it)
    const title = picked.item && it.itemTitle ? it.itemTitle(picked.item) : it.title
    const pictureName = typeof it.picture === 'function' ? (picked.item ? it.picture(picked.item) : null) : it.picture
    pendingOpen.current = {
      at: performance.now() + PULSE_SECONDS * 800,
      open: () => openPanel({ ...picked, title, picture: pictureName ? pictureOf(scene, pictureName) : null }),
    }
  }

  const startPulse = (meshes: Mesh[]) => {
    finishPulse()
    tools.box.makeEmpty()
    for (const m of meshes) tools.box.expandByObject(m)
    const base = new Map<Mesh, { pos: Vector3; scale: Vector3 }>()
    for (const m of meshes) base.set(m, { pos: m.position.clone(), scale: m.scale.clone() })
    pulse.current = { meshes, centre: tools.box.getCenter(new Vector3()), t: 0, base }
  }

  const finishPulse = () => {
    const p = pulse.current
    if (!p) return
    for (const [m, b] of p.base) {
      m.position.copy(b.pos)
      m.scale.copy(b.scale)
    }
    pulse.current = null
    gl.shadowMap.needsUpdate = true
  }

  /** Glide so the object fills about half the view, from the open side, a little to the left of a side panel. */
  const startGlide = (meshes: Mesh[], it: Interaction) => {
    tools.box.makeEmpty()
    for (const m of meshes) tools.box.expandByObject(m)
    const centre = tools.box.getCenter(new Vector3())
    const radius = Math.max(0.12, tools.box.getSize(new Vector3()).length() / 2)

    const wall = wallOf(meshes[0])
    const dir = it.facing
      ? new Vector3(...it.facing)
      : wall === 'Wall_Back'
        ? new Vector3(0, 0, 1)
        : wall === 'Wall_Left'
          ? new Vector3(1, 0, 0)
          : wall === 'Wall_Right'
            ? new Vector3(-1, 0, 0)
            : new Vector3(-centre.x, 0, 1.3 - centre.z) // furniture: from the room's open side
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1)
    if (!it.facing) {
      dir.normalize()
      dir.y = 0.42 // look slightly down onto it
    }
    dir.normalize()

    const halfFov = ((camera.fov * Math.PI) / 180) / 2
    const dist = it.distance ?? Math.max(0.6, radius / (Math.tan(halfFov) * 0.42))
    const { toPos, toTarget } = frameView(centre, dir, dist, camera)
    glideCamera(toPos, toTarget)
  }

  // the walk-to marker: a soft pink ring on the ground that widens and fades
  const ringMaterial = useMemo(() => new MeshBasicMaterial({ color: '#ff9ccc', transparent: true, opacity: 0, depthWrite: false }), [])
  const ring = useMemo(() => {
    const m = new Mesh(new RingGeometry(0.16, 0.22, 32), ringMaterial)
    m.rotation.x = -Math.PI / 2
    m.visible = false
    m.raycast = () => {}
    m.renderOrder = 2
    return m
  }, [ringMaterial])
  const ringLife = useRef(0)

  // the glow: an additive copy of each mesh, faint all over and brighter towards its silhouette
  const overlays = useRef<Mesh[]>([])
  const overlayMaterial = useMemo(() => glowMaterial(), [])
  const overlayOn = useRef<Mesh[] | null>(null)
  const setOverlay = (meshes: Mesh[] | null) => {
    if (meshes === overlayOn.current) return
    overlayOn.current = meshes
    for (const o of overlays.current) o.removeFromParent()
    overlays.current = []
    if (!meshes) return
    for (const m of meshes) {
      const o = new Mesh(m.geometry, overlayMaterial)
      o.raycast = () => {}
      o.renderOrder = 10
      m.add(o)
      overlays.current.push(o)
    }
  }
  useEffect(() => () => setOverlay(null), []) // eslint-disable-line react-hooks/exhaustive-deps

  useFrame((_, dt) => {
    // an avatar target that has left the scene (she was reloaded) would still catch clicks where it last stood
    const stale = lookup.current?.pickables.some((m) => m.name === 'AvatarHit' && !m.parent)
    if (!lookup.current || stale || (lookup.current.partial && Math.random() < 0.05)) lookup.current = build() ?? lookup.current

    // hover
    const p = pointer.current
    if (p.dirty || cameraBusy() || (controls && !controls.enabled)) {
      p.dirty = false
      const hovered = p.inside ? pick(p.x, p.y) : null
      const before = interactionState().hovered
      setHovered(hovered)
      const after = interactionState().hovered
      if (before !== after) gl.domElement.style.cursor = after ? 'pointer' : ''
    }
    // glow on hover, but not on the object whose panel is open: the camera is already on it
    const { hovered, open } = interactionState()
    const isOpen = hovered && open && hovered.interaction === open.interaction && hovered.item === open.item
    setOverlay(hovered && !isOpen && hovered.interaction.glow !== false ? hovered.meshes : null)

    // click bounce
    const pl = pulse.current
    if (pl) {
      pl.t += dt / PULSE_SECONDS
      if (pl.t >= 1) finishPulse()
      else {
        const s = 1 + PULSE_SCALE * Math.sin(Math.PI * pl.t) * (1 - 0.25 * pl.t)
        for (const [m, b] of pl.base) {
          const c = m.parent ? m.parent.worldToLocal(tools.v.copy(pl.centre)) : tools.v.copy(pl.centre)
          m.scale.copy(b.scale).multiplyScalar(s)
          m.position.copy(b.pos).sub(c).multiplyScalar(s).add(c)
        }
        gl.shadowMap.needsUpdate = true
      }
    }

    // the walk-to ring fades out
    if (ringLife.current > 0) {
      ringLife.current = Math.max(0, ringLife.current - dt / 1.2)
      ring.visible = ringLife.current > 0
      ringMaterial.opacity = 0.85 * ringLife.current
      ring.scale.setScalar(0.6 + 0.6 * (1 - ringLife.current))
    }

    // open the panel once the bounce has peaked
    if (pendingOpen.current && performance.now() >= pendingOpen.current.at) {
      pendingOpen.current.open()
      pendingOpen.current = null
    }
  })

  return <primitive object={ring} />
}
