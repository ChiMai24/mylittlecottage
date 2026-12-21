// Painted gradient sky dome and low-poly clouds: puffy clouds drifting
// overhead, and tall cloud banks standing behind the far hills.

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  ShaderMaterial,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mood } from '../mood/store'
import { meadowUniforms } from './meadowShader'
import { mulberry32 } from './noise'

/**
 * Gradient sky dome whose colours follow the mood. The copy used for
 * reflections (`reflection`) leaves out the sun's glow, so glossy surfaces
 * in the room don't show a sun that the walls should be hiding.
 */
export function SkyDome({ reflection = false }: { reflection?: boolean }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          zenith: { value: new Color() },
          mid: { value: new Color() },
          horizon: { value: new Color() },
          glow: { value: new Color() },
          glowStrength: { value: 0 },
          sunDir: { value: new Vector3(0, 1, 0) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww; // always at the far plane
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 zenith; uniform vec3 mid; uniform vec3 horizon;
          uniform vec3 glow; uniform float glowStrength; uniform vec3 sunDir;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.22, h));
            c = mix(c, zenith, smoothstep(0.2, 0.75, h));
            float s = max(dot(d, sunDir), 0.0);
            // a tight sun disc plus a wide warm halo around it
            c += glow * glowStrength * (pow(s, 60.0) * 0.9 + pow(s, 5.0) * 0.25);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useFrame(() => {
    const p = mood.current
    const u = material.uniforms
    u.zenith.value.copy(p.skyZenith)
    u.mid.value.copy(p.skyMid)
    u.horizon.value.copy(p.skyHorizon)
    u.glow.value.copy(p.sunGlow)
    u.glowStrength.value = reflection ? 0 : p.sunGlowStrength
    u.sunDir.value.copy(p.sunDir)
  })
  return (
    <mesh name={reflection ? 'Sky_Dome_Reflection' : 'Sky_Dome'} material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[800, 24, 16]} />
    </mesh>
  )
}

// ---------------------------------------------------------------- stars and moon

/** Twinkling stars, faded in by the mood (night). */
export function Stars({ count = 1400 }: { count?: number }) {
  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(404)
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    for (let i = 0; i < count; i++) {
      // upper hemisphere, denser toward the zenith
      const y = 0.06 + Math.pow(rand(), 0.7) * 0.94
      const a = rand() * Math.PI * 2
      const r = Math.sqrt(1 - y * y)
      pos.set([Math.cos(a) * r * 700, y * 700, Math.sin(a) * r * 700], i * 3)
      seed[i] = rand()
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(pos, 3))
    geometry.setAttribute('seed', new BufferAttribute(seed, 1))
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: AdditiveBlending,
      uniforms: { uTime: meadowUniforms.uTime, uOpacity: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime; uniform float uScale;
        varying float vTw;
        void main() {
          vTw = 0.55 + 0.45 * sin(uTime * (0.8 + seed * 2.2) + seed * 40.0);
          gl_PointSize = (1.2 + seed * seed * 2.6) * uScale;
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity; varying float vTw;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vec3(1.0, 0.97, 0.9) * a * vTw * uOpacity, 1.0);
        }`,
    })
    return { geometry, material }
  }, [count])
  useFrame(({ gl }) => {
    material.uniforms.uOpacity.value = mood.current.stars
    material.uniforms.uScale.value = gl.getPixelRatio()
  })
  return <points name="Sky_Stars" geometry={geometry} material={material} renderOrder={-1} frustumCulled={false} />
}

/** A low-poly moon hanging in the night sky, in the direction of the moonlight. */
export function Moon() {
  const ref = useRef<Mesh>(null)
  const material = useMemo(
    () => new MeshBasicMaterial({ color: '#f4f1e2', fog: false, transparent: true, toneMapped: false }),
    [],
  )
  useFrame(() => {
    const p = mood.current
    material.opacity = p.moon
    if (ref.current) {
      ref.current.visible = p.moon > 0.01
      // keep it above the far hills even if the light direction is low
      const d = p.sunDir
      ref.current.position.set(d.x, Math.max(d.y, 0.35), d.z).normalize().multiplyScalar(600)
    }
  })
  return (
    <mesh ref={ref} name="Sky_Moon" material={material} renderOrder={-1}>
      <icosahedronGeometry args={[16, 1]} />
    </mesh>
  )
}

// ---------------------------------------------------------------- clouds

const CLOUD_TOP = new Color('#ffffff')
const CLOUD_BASE = new Color('#c9d6e6')

/** A cumulus made of a few faceted puffs, flat underneath. Unit-ish size. */
function cloudGeometry(seed: number, tall = false) {
  const rand = mulberry32(seed)
  const puffs: BufferGeometry[] = []
  const n = 5 + Math.floor(rand() * 4)
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1)
    const r = (0.45 + rand() * 0.35) * (1 - Math.abs(t - 0.5) * 0.9)
    const g = new IcosahedronGeometry(r, 1)
    g.translate((t - 0.5) * 2.6 + (rand() - 0.5) * 0.3, r * 0.35, (rand() - 0.5) * 0.5)
    puffs.push(g)
  }
  // a second layer of puffs on top; tall banks get a third
  const layers = tall ? 2 : 1
  for (let l = 1; l <= layers; l++) {
    const m = 2 + Math.floor(rand() * 2)
    for (let i = 0; i < m; i++) {
      const r = (0.5 + rand() * 0.3) * (tall ? 1.1 : 0.9) / l
      const g = new IcosahedronGeometry(r, 1)
      g.translate((rand() - 0.5) * 1.4 / l, 0.45 * l + r * 0.5, (rand() - 0.5) * 0.4)
      puffs.push(g)
    }
  }
  const merged = mergeGeometries(puffs)! // icosahedra are already non-indexed
  const p = merged.getAttribute('position')
  const col = new Float32Array(p.count * 3)
  const c = new Color()
  const top = tall ? 2.2 : 1.3
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0) p.setY(i, 0) // flat bottoms
    c.copy(CLOUD_BASE).lerp(CLOUD_TOP, Math.min(p.getY(i) / top + 0.25, 1))
    col.set([c.r, c.g, c.b], i * 3)
  }
  merged.setAttribute('color', new BufferAttribute(col, 3))
  merged.computeVertexNormals()
  return merged
}

type CloudSpec = { geo: BufferGeometry; pos: [number, number, number]; scale: [number, number, number]; rotY: number }

const DRIFT_SPEED = 0.5 // m/s along +x, matching the cloud shadows on the ground
const WRAP = 260

export function Clouds({ count = 14 }: { count?: number }) {
  const drifting = useRef<Group>(null)
  const material = useMemo(
    () => new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#dfe8f5', emissiveIntensity: 0.35, fog: false }),
    [],
  )

  const { overhead, banks } = useMemo(() => {
    const rand = mulberry32(99)
    const overhead: CloudSpec[] = []
    for (let i = 0; i < count; i++) {
      const s = 7 + rand() * 9
      overhead.push({
        geo: cloudGeometry(100 + i),
        pos: [(rand() * 2 - 1) * WRAP, 26 + rand() * 22, -200 + rand() * 230],
        scale: [s, s * (0.7 + rand() * 0.3), s * (0.8 + rand() * 0.4)],
        rotY: (rand() - 0.5) * 0.6,
      })
    }
    // tall banks along the horizon, mostly behind the hill at the back
    const banks: CloudSpec[] = []
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI / 2 + (i / 8 - 0.5) * Math.PI * 1.4 + (rand() - 0.5) * 0.2
      const r = 430 + rand() * 120
      const s = 18 + rand() * 16
      banks.push({
        geo: cloudGeometry(300 + i, true),
        pos: [Math.cos(a) * r, 55 + rand() * 35, Math.sin(a) * r],
        scale: [s * 1.3, s * (0.9 + rand() * 0.5), s],
        rotY: -a + Math.PI / 2,
      })
    }
    return { overhead, banks }
  }, [count])

  useFrame((_, dt) => {
    const p = mood.current
    material.color.copy(p.cloudColor)
    material.emissive.copy(p.cloudEmissive)
    material.emissiveIntensity = p.cloudEmissiveIntensity
    const g = drifting.current
    if (!g) return
    for (const c of g.children) {
      c.position.x += DRIFT_SPEED * dt
      if (c.position.x > WRAP) c.position.x -= WRAP * 2
    }
  })

  return (
    <group name="Sky_Clouds">
      <group ref={drifting}>
        {overhead.map((c, i) => (
          <mesh key={i} geometry={c.geo} material={material} position={c.pos} scale={c.scale} rotation={[0, c.rotY, 0]} />
        ))}
      </group>
      {banks.map((c, i) => (
        <mesh key={i} geometry={c.geo} material={material} position={c.pos} scale={c.scale} rotation={[0, c.rotY, 0]} />
      ))}
    </group>
  )
}
