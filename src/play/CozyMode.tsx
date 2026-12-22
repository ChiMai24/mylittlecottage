// Cozy mode (the bean bag): the plushies hop down to the floor, Chi walks over,
// climbs in with a book, the camera sinks low beside her, and it starts to rain
// outside while the room dims (`setRain`). It ends with the Leave button, or
// when a visitor sends her somewhere else or starts the tour. The rain's sound
// and the reading music are in src/audio/.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, LineSegments, ShaderMaterial, Vector3, type Mesh, type PerspectiveCamera } from 'three'
import { avatarState, clearBubble, lastWalkId, setSeat, walkTo } from '../avatar/store'
import { tourActive } from '../avatar/tour'
import { glideCamera } from '../interaction/cameraGlide'
import { mood, setRain } from '../mood/store'
import { setMode, usePlay } from './store'

/** Where she walks to, in front of the bean bag, and where she sits on it. */
const STAND = { x: 0.2, z: 0.2 }
const SEAT = { x: 0.82, z: 0.22, lift: 0.37, heading: -1.15 }
const VIEW = { camera: new Vector3(-0.5, 0.98, 1.95), look: new Vector3(0.72, 0.68, 0.08) }
/** How far each plushie hops to get off the seat (metres). */
const HOPS: [name: string, by: Vector3][] = [
  ['PlushWinkicorn', new Vector3(-0.45, -0.46, -0.93)],
  ['PlushPuffMonster', new Vector3(-0.48, -0.435, -0.55)],
]
const HOP_SECONDS = 0.8

export function CozyMode() {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const cozy = usePlay().mode === 'cozy'
  const walk = useRef(-1)
  const plush = useRef<{ mesh: Mesh; home: Vector3; by: Vector3; t: number; delay: number }[]>([])

  useEffect(() => {
    if (!cozy) return
    clearBubble()
    walk.current = walkTo(STAND.x, STAND.z, true)
    setRain(true)
    // narrow screens: step back along the same line so she and the bean bag both fit
    const back = Math.max(1, 1.05 / camera.aspect)
    const pos = VIEW.look.clone().lerp(VIEW.camera, back)
    pos.x = Math.max(pos.x, -0.7)
    pos.z = Math.min(pos.z, 3.4)
    glideCamera(pos, VIEW.look.clone(), 2)
    if (!plush.current.length)
      plush.current = HOPS.flatMap(([name, by], i) => {
        const mesh = scene.getObjectByName(name) as Mesh | undefined
        return mesh ? [{ mesh, home: mesh.position.clone(), by, t: 0, delay: i * 0.18 }] : []
      })
    return () => {
      setRain(false)
      // still in her seat: get up. Sent somewhere else, she's already on her way.
      if (walk.current === lastWalkId()) {
        setSeat(null)
        if (avatarState().target) walkTo(STAND.x, STAND.z, true)
      }
    }
  }, [cozy, scene, camera])

  useFrame(({ gl }, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (cozy) {
      const s = avatarState()
      if (walk.current !== lastWalkId() || tourActive()) setMode(null)
      else if (!s.seat && s.arrived === walk.current)
        setSeat({ heading: SEAT.heading, lift: SEAT.lift, clip: 'sit_floor', slide: { x: SEAT.x - STAND.x, z: SEAT.z - STAND.z }, reading: true })
    }
    // the plushies hop off as she comes, and back once she's up
    const up = !cozy && !avatarState().seat
    for (const p of plush.current) {
      const goal = cozy ? 1 : up ? 0 : p.t
      if (p.t === goal) {
        p.delay = goal ? 0.5 : 0
        continue
      }
      if ((p.delay -= dt) > 0) continue
      p.t = goal > p.t ? Math.min(1, p.t + dt / HOP_SECONDS) : Math.max(0, p.t - dt / HOP_SECONDS)
      const e = p.t * p.t * (3 - 2 * p.t)
      p.mesh.position.copy(p.home).addScaledVector(p.by, e)
      p.mesh.position.y += 0.35 * Math.sin(p.t * Math.PI)
      gl.shadowMap.needsUpdate = true
    }
  })
  return <Rain />
}

const DROPS = 900
const BOX = { x: 8, z: 8, h: 6.5 }

/** Rain falling round the cottage, never inside it: streaks moved in the shader. */
function Rain() {
  const rain = useMemo(() => {
    const pos: number[] = []
    const end: number[] = []
    const speed: number[] = []
    while (speed.length < DROPS * 2) {
      const x = (Math.random() * 2 - 1) * BOX.x
      const z = (Math.random() * 2 - 1) * BOX.z
      if (Math.abs(x) < 1.7 && Math.abs(z) < 2.7) continue // the cottage
      const y = Math.random() * BOX.h
      const v = 6.5 + Math.random() * 2.5
      pos.push(x, y, z, x, y, z)
      end.push(0, 1)
      speed.push(v, v)
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('aEnd', new Float32BufferAttribute(end, 1))
    g.setAttribute('aSpeed', new Float32BufferAttribute(speed, 1))
    const m = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uColour: { value: new Color('#cfdcec') } },
      vertexShader: /* glsl */ `
        attribute float aEnd;
        attribute float aSpeed;
        uniform float uTime;
        varying float vEnd;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - uTime * aSpeed, ${BOX.h.toFixed(1)}) - 0.4 + aEnd * 0.2;
          p.x += aEnd * 0.012;
          vEnd = aEnd;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColour;
        uniform float uStrength;
        varying float vEnd;
        void main() { gl_FragColor = vec4(uColour * uStrength * (0.75 - 0.55 * vEnd), 1.0); }`,
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    })
    const lines = new LineSegments(g, m)
    lines.name = 'Rain'
    lines.frustumCulled = false
    lines.raycast = () => {}
    lines.visible = false
    return lines
  }, [])

  useFrame(({ clock }) => {
    rain.visible = mood.rain > 0.01
    if (!rain.visible) return
    const u = (rain.material as ShaderMaterial).uniforms
    u.uTime.value = clock.elapsedTime
    u.uStrength.value = mood.rain * (0.55 - 0.3 * mood.current.lamps)
  })
  return <primitive object={rain} />
}
