// Hover and click for every object in src/config/interactions.ts.
//
// - Hover (mouse): the object gets a soft pink-white glow, strongest at its
//   edges (a rim-lit overlay drawn over its own geometry), and a pointer cursor.
//   No glow on the object whose panel is open, so it can be seen clearly.
// - Click or tap: the object grows to 108% and springs back over 0.3 s, the
//   camera glides to face it, and its panel opens.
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
  Raycaster,
  Vector2,
  Vector3,
  type MeshStandardMaterial,
  type PerspectiveCamera,
} from 'three'
import { INTERACTIONS, isClickable, type Interaction } from '../config/interactions'
import { interactionState, openPanel, setHovered, type Picked } from '../interaction/store'
import { mood } from '../mood/store'

/** Meshes that block picking: walls, the cottage's outside and the roof. */
const OCCLUDERS = /^(Wall_(Back|Left|Right|Front)_(Body|Stone)|Roof_(Tiles|Soffit)|Floor_Marble)$/
const PULSE_SECONDS = 0.3
const PULSE_SCALE = 0.08
const GLIDE_SECONDS = 1.1
/** A tap or click moves the pointer less than this (px); more is a drag to orbit. */
const CLICK_SLOP = 6

type Controls = { target: Vector3; enabled: boolean; update: () => void }
type Glide = { fromPos: Vector3; fromTarget: Vector3; toPos: Vector3; toTarget: Vector3; t: number }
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

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)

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

  const lookup = useRef<{ owner: Map<Mesh, Interaction>; pickables: Mesh[]; occluders: Set<Mesh> } | null>(null)
  const pointer = useRef({ x: 0, y: 0, dirty: false, inside: false, downX: 0, downY: 0, downId: -1 })
  const glide = useRef<Glide | null>(null)
  const pulse = useRef<Pulse | null>(null)
  const pendingOpen = useRef<{ at: number; open: () => void } | null>(null)
  const tools = useMemo(() => ({ ray: new Raycaster(), ndc: new Vector2(), box: new Box3(), v: new Vector3() }), [])

  /** Find every clickable mesh once the room has loaded. */
  const build = () => {
    const owner = new Map<Mesh, Interaction>()
    for (const it of INTERACTIONS) {
      if (!isClickable(it)) continue
      for (const name of it.nodes) {
        const node = scene.getObjectByName(name)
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
    return { owner, occluders, pickables: [...owner.keys(), ...occluders] }
  }

  /** What's under the pointer: the nearest clickable mesh not hidden behind a wall. */
  const pick = (clientX: number, clientY: number): Picked | null => {
    const l = lookup.current
    if (!l || (controls && !controls.enabled)) return null
    const rect = gl.domElement.getBoundingClientRect()
    tools.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    tools.ray.setFromCamera(tools.ndc, camera)
    const hits = tools.ray.intersectObjects(l.pickables, false)
    for (const h of hits) {
      const mesh = h.object as Mesh
      if (!shown(mesh)) continue
      if (l.occluders.has(mesh)) return null
      const it = l.owner.get(mesh)!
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
    if (!controls) return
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
    const toTarget = centre.clone()
    const toPos = centre.clone().addScaledVector(dir, dist)

    // leave room for the panel: object a little left of centre (side panel) or above it (phone bottom sheet)
    const phone = window.innerWidth < 700
    const right = new Vector3().subVectors(toTarget, toPos).cross(camera.up).normalize()
    const offset = phone
      ? new Vector3(0, -Math.tan(halfFov) * dist * 0.4, 0)
      : right.multiplyScalar(Math.tan(halfFov) * camera.aspect * dist * 0.3)
    toTarget.add(offset)
    toPos.add(offset)
    toPos.y = Math.max(toPos.y, 0.25)

    glide.current = { fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos, toTarget, t: 0 }
    controls.enabled = false
  }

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
    if (!lookup.current) lookup.current = build()

    // hover
    const p = pointer.current
    if (p.dirty || (controls && !controls.enabled)) {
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
    setOverlay(hovered && !isOpen ? hovered.meshes : null)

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

    // camera glide
    const g = glide.current
    if (g && controls) {
      g.t = Math.min(1, g.t + Math.min(dt, 0.05) / GLIDE_SECONDS)
      const k = easeInOut(g.t)
      camera.position.lerpVectors(g.fromPos, g.toPos, k)
      controls.target.lerpVectors(g.fromTarget, g.toTarget, k)
      camera.lookAt(controls.target)
      if (g.t >= 1) {
        glide.current = null
        controls.enabled = true
        controls.update()
      }
    }

    // open the panel once the bounce has peaked
    if (pendingOpen.current && performance.now() >= pendingOpen.current.at) {
      pendingOpen.current.open()
      pendingOpen.current = null
    }
  })

  return null
}
