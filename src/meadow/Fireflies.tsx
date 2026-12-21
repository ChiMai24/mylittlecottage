// Fireflies drifting over the meadow and the pond after dark.

import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial } from 'three'
import { mood } from '../mood/store'
import { canGrow } from './drifts'
import { POND } from './field'
import { meadowUniforms } from './meadowShader'
import { mulberry32 } from './noise'
import { surfaceY } from './terrainGrid'

export function Fireflies({ count = 140 }: { count?: number }) {
  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(2024)
    const pos = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    let n = 0
    for (let tries = 0; n < count && tries < count * 20; tries++) {
      // a third gather around the pond, the rest around the room
      const nearPond = n % 3 === 0
      const r = nearPond ? 0.5 + rand() * 4 : 2.6 + Math.pow(rand(), 0.8) * 16
      const a = rand() * Math.PI * 2
      const x = (nearPond ? POND.x : 0) + Math.cos(a) * r
      const z = (nearPond ? POND.z : 0) + Math.sin(a) * r
      if (!nearPond && !canGrow(x, z)) continue
      pos.set([x, surfaceY(x, z) + 0.25 + rand() * 1.3, z], n * 3)
      seed[n] = rand()
      n++
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(pos, 3))
    geometry.setAttribute('seed', new BufferAttribute(seed, 1))
    geometry.setDrawRange(0, n)
    const material = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: meadowUniforms.uTime, uOpacity: { value: 0 }, uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float seed;
        uniform float uTime; uniform float uScale;
        varying float vBlink;
        void main() {
          float t = uTime * (0.25 + seed * 0.3) + seed * 60.0;
          vec3 p = position + vec3(sin(t) * 0.6, sin(t * 1.7 + seed * 9.0) * 0.25, cos(t * 0.8) * 0.6);
          // slow pulse, dark for part of each cycle
          vBlink = smoothstep(0.15, 0.9, 0.5 + 0.5 * sin(uTime * (1.2 + seed) + seed * 31.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (10.0 + seed * 8.0) * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uOpacity; varying float vBlink;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float core = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(vec3(1.0, 0.95, 0.45) * core * core * vBlink * uOpacity * 2.5, 1.0);
        }`,
    })
    return { geometry, material }
  }, [count])

  useFrame(({ gl, size }) => {
    const on = mood.current.fireflies
    material.uniforms.uOpacity.value = on
    material.uniforms.uScale.value = gl.getPixelRatio() * (size.height / 900) * 14
  })

  return <points name="Meadow_Fireflies" geometry={geometry} material={material} frustumCulled={false} />
}
