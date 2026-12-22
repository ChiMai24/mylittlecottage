// Hover and click for every object in src/config/interactions.ts.
//
// - Hover (mouse): the object gets a soft pink-white glow, strongest at its
//   edges (a rim-lit overlay drawn over its own geometry), and a pointer cursor.
//   No glow on the object whose panel is open, so it can be seen clearly.
// - Click or tap: the object grows to 108% and springs back over 0.3 s (soft
//   toys squish instead), the camera glides to face it, and its panel opens.
//   Some objects do their own thing instead of a panel: see `activate`.
// - A flower that's close enough to see is picked; its flower goes in the vase.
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
import { playSound, type SoundId } from '../audio/sfx'
import { bodyHit } from '../avatar/bodyHit'
import { avatarGroundY, insideRoom } from '../avatar/ground'
import { clampTarget } from '../avatar/navigation'
import { avatarPose, avatarState, clearBubble, SEATED_BODY, stopWalking, walkTo } from '../avatar/store'
import { tourActive } from '../avatar/tour'
import { openChat } from '../chat/store'
import { INTERACTIONS, isClickable, type Interaction } from '../config/interactions'
import { profileLink } from '../content/objects'
import { cameraBusy, frameView, glideCamera } from '../interaction/cameraGlide'
import { closePanel, interactionState, openPanel, setHovered, takeAsked, type OpenPanel, type Picked } from '../interaction/store'
import { flowerAt, pickFlower } from '../meadow/flowerPicking'
import { mood } from '../mood/store'
import { releaseButterflies } from '../play/Butterflies'
import { liftBrain } from '../play/GrowthPoster'
import { sparkle } from '../play/Sparkles'
import { addFlower, findLadybug, playState, setMode, type LadybugId } from '../play/store'

/** Meshes that block picking: walls, the cottage's outside and the roof. */
const OCCLUDERS = /^(Wall_(Back|Left|Right|Front)_(Body|Stone)|Roof_(Tiles|Soffit)|Floor_Marble)$/
/** When Chi's click cylinder is narrower than this on screen (px), anywhere on it counts: she's small and hard to hit. */
const SMALL_ON_SCREEN = 45
/** What a click sounds like, where it isn't the usual soft pop. */
const CLICK_SOUND: Partial<Record<Interaction['action'], SoundId>> = {
  killerSudoku: 'squeak',
  plushSquish: 'squeak',
  postcard: 'paper',
  travelMap: 'paper',
  bookReviews: 'page',
  colourWheel: 'switch',
  cozyMode: 'sink',
  butterfliesTakeFlight: 'flutter',
  quoteOfTheDay: 'lift',
}
/** Bigger toys squeak lower. */
const SQUEAK_SIZE: Record<string, number> = { Winkicorn: 1.25, PuffMonster: 0.9 }
const PULSE_SECONDS = 0.3
const PULSE_SCALE = 0.08
/** A soft toy's squish: longer, and it wobbles as it settles. */
const SQUISH_SECONDS = 0.95
const SQUISH_DEPTH = 0.34
/** A tap or click moves the pointer less than this (px); more is a drag to orbit. */
const CLICK_SLOP = 6

type Controls = { target: Vector3; enabled: boolean; update: () => void }
type Pulse = { meshes: Mesh[]; squish: boolean; centre: Vector3; t: number; base: Map<Mesh, { pos: Vector3; scale: Vector3 }> }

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

let roomScene: Object3D | null = null
/** A postcard's picture, for the travel map. */
export const postcardPicture = (id: string) => (roomScene ? pictureOf(roomScene, `Postcard_${id}_Print`) : null)

export function Interactions({ onLampClick }: { onLampClick: () => void }) {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as Controls | null

  useEffect(() => {
    roomScene = scene
  }, [scene])

  const lookup = useRef<{ owner: Map<Mesh, Interaction>; pickables: Mesh[]; occluders: Set<Mesh>; partial: boolean } | null>(null)
  const pointer = useRef({ x: 0, y: 0, dirty: false, inside: false, downX: 0, downY: 0, downId: -1 })
  const pulse = useRef<Pulse | null>(null)
  const liftedCard = useRef<Mesh[] | null>(null)
  const pendingOpen = useRef<{ at: number; open: () => void } | null>(null)
  const tools = useMemo(() => ({ ray: new Raycaster(), ndc: new Vector2(), box: new Box3(), v: new Vector3(), scale: new Vector3() }), [])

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
    playSound('pop')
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
    if (!l || (controls && !controls.enabled) || tourActive() || playState().mode === 'photo') return null
    aim(clientX, clientY)
    const hits = tools.ray.intersectObjects(l.pickables, false)
    for (const h of hits) {
      const mesh = h.object as Mesh
      if (!shown(mesh)) continue
      if (l.occluders.has(mesh)) return null
      const it = l.owner.get(mesh)!
      if (it.id === 'avatar' && !onAvatar(h)) continue
      if (it.nightOnly && mood.name !== 'night') continue
      if (it.when && !it.when()) continue
      const item = it.item ? it.item(mesh.name) : null
      return { interaction: it, item, meshes: meshesOf(it, item) }
    }
    return null
  }

  /** The meshes that make up an object, or one of its items. */
  const meshesOf = (it: Interaction, item: string | null) =>
    [...(lookup.current?.owner.entries() ?? [])].filter(([m, o]) => o === it && (!it.item || it.item(m.name) === item)).map(([m]) => m)

  /** The flower under the pointer, if it's close enough to pick and nothing's in front of it. Call after `pick`. */
  const flowerUnder = (clientX: number, clientY: number) => {
    const l = lookup.current
    if (!l || (controls && !controls.enabled) || tourActive() || playState().mode || insideRoom(camera.position.x, camera.position.z)) return null
    aim(clientX, clientY)
    const flower = flowerAt(tools.ray.ray, camera, gl.domElement.clientHeight)
    if (!flower) return null
    const blocker = tools.ray.intersectObjects([...l.occluders], false).find((h) => shown(h.object))
    if (blocker && blocker.distance < flower.distance) return null
    const ground = groundHit(tools.ray.ray)
    return ground && ground.distanceTo(tools.ray.ray.origin) < flower.distance - 0.1 ? null : flower
  }

  /** Where some meshes are on screen (px), or null when they're not in view. */
  const onScreen = (meshes: Mesh[]): OpenPanel['from'] => {
    tools.box.makeEmpty()
    for (const m of meshes) tools.box.expandByObject(m)
    const rect = gl.domElement.getBoundingClientRect()
    const { min, max } = tools.box
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (const x of [min.x, max.x])
      for (const y of [min.y, max.y])
        for (const z of [min.z, max.z]) {
          tools.v.set(x, y, z).project(camera)
          if (tools.v.z > 1) return null // behind the camera
          x0 = Math.min(x0, tools.v.x)
          x1 = Math.max(x1, tools.v.x)
          y0 = Math.min(y0, tools.v.y)
          y1 = Math.max(y1, tools.v.y)
        }
    if (x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1 || !meshes.every(shown)) return null
    return {
      x: rect.left + ((x0 + 1) / 2) * rect.width,
      y: rect.top + ((1 - y1) / 2) * rect.height,
      w: ((x1 - x0) / 2) * rect.width,
      h: ((y1 - y0) / 2) * rect.height,
    }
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
      if (playState().mode === 'photo') return
      const picked = pick(e.clientX, e.clientY)
      if (picked) return activate(picked)
      const flower = flowerUnder(e.clientX, e.clientY)
      const colour = flower && pickFlower(flower.i)
      if (colour) {
        playSound('pick')
        addFlower(colour)
      }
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
    if (it.action !== 'ladybug') playSound(CLICK_SOUND[it.action] ?? 'pop', it.id === 'lion' ? 1.1 : SQUEAK_SIZE[picked.item ?? ''])
    if (it.action === 'chat') {
      // stop her, glide round to face her (she sits left of the chat panel), open the chat
      stopWalking()
      closePanel()
      clearBubble()
      const dir = new Vector3(Math.sin(avatarPose.heading), 0, Math.cos(avatarPose.heading))
      const { seat: seated } = avatarState()
      const her = avatarPose.position.clone()
      her.y += 1.05
      if (seated) {
        const { x, y, z } = SEATED_BODY[seated.clip]
        her.add(new Vector3(x, y + Math.max(0, seated.lift), z).applyAxisAngle(camera.up, avatarPose.heading))
        her.x += seated.slide?.x ?? 0
        her.z += seated.slide?.z ?? 0
      }
      // face her from the camera's side when she's turned away
      const toCam = new Vector3().subVectors(camera.position, her).setY(0).normalize()
      if (!seated && dir.dot(toCam) < 0.2) dir.copy(toCam)
      dir.setY(0.12)
      const { toPos, toTarget } = frameView(her, dir, 2.1, camera)
      glideCamera(toPos, toTarget)
      openChat()
      return
    }
    if (it.action === 'ladybug') {
      // off it flies; the last one brings Chi's note once it's gone
      closePanel()
      if (!picked.item) openSoon(picked, 0) // asked for by the ladybug counter
      else {
        const last = findLadybug(picked.item as LadybugId)
        playSound(last ? 'win' : 'ladybug')
        if (last) openSoon(picked, 1700)
      }
      return
    }
    if (it.action === 'postcard') {
      // the card comes to the visitor (PostcardView), so the camera stays where it is
      openSoon({ ...picked, from: onScreen(picked.meshes) }, 0)
      return
    }
    startPulse(picked.meshes, it.bounce === 'squish')
    switch (it.action) {
      case 'colourWheel':
        return onLampClick()
      case 'plushSquish':
        if (picked.item === 'Winkicorn') {
          sparkle(tools.box.getCenter(new Vector3()), tools.box.getSize(new Vector3()))
          playSound('sparkle')
        }
        return
      case 'openProfileLink': {
        const link = profileLink(picked.item ?? '')
        if (!link) break // not written yet: the panel says so
        window.open(link, '_blank', 'noopener')
        return
      }
      case 'cozyMode':
        closePanel()
        setMode('cozy')
        return
      case 'photoMode':
        closePanel()
        setMode('photo')
        return
      case 'butterfliesTakeFlight':
        closePanel()
        startGlide(picked.meshes, it, false)
        releaseButterflies()
        return
      case 'quoteOfTheDay':
        liftBrain()
    }
    if (it.focus !== false) startGlide(picked.meshes, it)
    openSoon(picked, PULSE_SECONDS * 800)
  }

  /** Open the object's panel after a moment. */
  const openSoon = (picked: Picked & Pick<OpenPanel, 'from'>, ms: number) => {
    const it = picked.interaction
    const title = picked.item && it.itemTitle ? it.itemTitle(picked.item) : it.title
    const pictureName = typeof it.picture === 'function' ? (picked.item ? it.picture(picked.item) : null) : it.picture
    pendingOpen.current = {
      at: performance.now() + ms,
      open: () => openPanel({ ...picked, title, picture: pictureName ? pictureOf(scene, pictureName) : null }),
    }
  }

  const startPulse = (meshes: Mesh[], squish = false) => {
    finishPulse()
    tools.box.makeEmpty()
    for (const m of meshes) tools.box.expandByObject(m)
    const base = new Map<Mesh, { pos: Vector3; scale: Vector3 }>()
    for (const m of meshes) base.set(m, { pos: m.position.clone(), scale: m.scale.clone() })
    const centre = tools.box.getCenter(new Vector3())
    if (squish) centre.y = tools.box.min.y // it sits where it is and squashes down
    pulse.current = { meshes, squish, centre, t: 0, base }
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
  const startGlide = (meshes: Mesh[], it: Interaction, panel = true) => {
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
    const { toPos, toTarget } = frameView(centre, dir, dist, camera, panel)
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
      if (m.userData.noGlow) continue // click targets, and the flowers in the vase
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
      setHovered(hovered)
      const cursor = hovered || (p.inside && flowerUnder(p.x, p.y)) ? 'pointer' : ''
      if (gl.domElement.style.cursor !== cursor) gl.domElement.style.cursor = cursor
    }
    // glow on hover, but not on the object whose panel is open: the camera is already on it
    const { hovered, open } = interactionState()
    const isOpen = hovered && open && hovered.interaction === open.interaction && hovered.item === open.item
    setOverlay(hovered && !isOpen && hovered.interaction.glow !== false ? hovered.meshes : null)

    // click bounce
    const pl = pulse.current
    if (pl) {
      pl.t += Math.min(dt, 0.05) / (pl.squish ? SQUISH_SECONDS : PULSE_SECONDS)
      if (pl.t >= 1) finishPulse()
      else {
        const s = tools.scale.setScalar(1 + PULSE_SCALE * Math.sin(Math.PI * pl.t) * (1 - 0.25 * pl.t))
        if (pl.squish) {
          // down, up past its height, and a wobble that dies away; it bulges as it flattens
          const squash = SQUISH_DEPTH * Math.sin(pl.t * Math.PI * 5) * Math.pow(1 - pl.t, 1.6)
          s.set(1 + squash * 0.45, 1 - squash, 1 + squash * 0.45)
        }
        for (const [m, b] of pl.base) {
          const c = m.parent ? m.parent.worldToLocal(tools.v.copy(pl.centre)) : tools.v.copy(pl.centre)
          m.scale.copy(b.scale).multiply(s)
          m.position.copy(b.pos).sub(c).multiply(s).add(c)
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

    // an open postcard has left the wall: hide it there until it's put back
    const lifted = open?.interaction.action === 'postcard' ? open.meshes : null
    if (lifted !== liftedCard.current) {
      liftedCard.current?.forEach((m) => (m.visible = true))
      lifted?.forEach((m) => (m.visible = false))
      liftedCard.current = lifted
    }

    // a panel asked for another object (the travel map's postcards)
    const asked = takeAsked()
    const it = asked && INTERACTIONS.find((i) => i.id === asked.id)
    if (it) activate({ interaction: it, item: asked.item, meshes: meshesOf(it, asked.item) })

    // open the panel once the bounce has peaked
    if (pendingOpen.current && performance.now() >= pendingOpen.current.at) {
      pendingOpen.current.open()
      pendingOpen.current = null
    }
  })

  return <primitive object={ring} />
}
