// Painted gradient sky dome and low-poly clouds: puffy clouds drifting
// overhead, and tall cloud banks standing behind the far hills.

import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  IcosahedronGeometry,
  MeshLambertMaterial,
  ShaderMaterial,
  Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from './noise'

export const SKY = {
  zenith: '#4f9ee0',
  mid: '#8cc3ec',
  horizon: '#dcebef',
  sunDir: new Vector3(-0.55, 0.62, 0.55).normalize(),
}

export function SkyDome() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          zenith: { value: new Color(SKY.zenith) },
          mid: { value: new Color(SKY.mid) },
          horizon: { value: new Color(SKY.horizon) },
          sunDir: { value: SKY.sunDir },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_Position = p.xyww; // always at the far plane
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 zenith; uniform vec3 mid; uniform vec3 horizon; uniform vec3 sunDir;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 c = mix(horizon, mid, smoothstep(0.0, 0.22, h));
            c = mix(c, zenith, smoothstep(0.2, 0.75, h));
            float s = max(dot(normalize(vDir), sunDir), 0.0);
            c += vec3(1.0, 0.95, 0.8) * (pow(s, 40.0) * 0.5 + pow(s, 6.0) * 0.08);
            gl_FragColor = vec4(c, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  return (
    <mesh name="Sky_Dome" material={material} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[800, 24, 16]} />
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
