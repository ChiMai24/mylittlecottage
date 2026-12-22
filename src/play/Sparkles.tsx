// A trail of little four-pointed sparkles (the Winkicorn leaves one when it's
// squished): soft pastel sprites that drift down and twinkle out.

import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, CanvasTexture, Color, Group, Sprite, SpriteMaterial, Vector3 } from 'three'

const COUNT = 42
const SECONDS = 1.7
const COLOURS = ['#ffd1ec', '#ffe9a8', '#c4f5e2', '#d9ccff', '#ffffff']

let burst: { at: Vector3; size: Vector3 } | null = null
/** Sparkle over an object: its centre and size. */
export const sparkle = (at: Vector3, size: Vector3) => {
  burst = { at: at.clone(), size: size.clone() }
}

function starTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const glow = g.createRadialGradient(32, 32, 0, 32, 32, 30)
  glow.addColorStop(0, 'rgba(255,255,255,0.6)')
  glow.addColorStop(0.35, 'rgba(255,255,255,0.12)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = glow
  g.fillRect(0, 0, 64, 64)
  g.fillStyle = '#fff'
  g.beginPath()
  for (let k = 0; k < 8; k++) {
    const r = k % 2 ? 4 : 29
    const a = (k / 8) * Math.PI * 2
    g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r)
  }
  g.fill()
  return new CanvasTexture(c)
}

export function Sparkles() {
  const { group, bits } = useMemo(() => {
    const map = starTexture()
    const group = new Group()
    group.name = 'Sparkles'
    const bits = Array.from({ length: COUNT }, (_, i) => {
      const sprite = new Sprite(
        new SpriteMaterial({ map, color: new Color(COLOURS[i % COLOURS.length]), blending: AdditiveBlending, transparent: true, depthWrite: false }),
      )
      sprite.visible = false
      sprite.raycast = () => {}
      group.add(sprite)
      return { sprite, t: 2, delay: 0, v: new Vector3(), size: 0.03 }
    })
    return { group, bits }
  }, [])

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05)
    if (burst) {
      const { at, size } = burst
      burst = null
      for (const b of bits) {
        const a = Math.random() * Math.PI * 2
        b.t = 0
        b.delay = Math.random() * 0.8
        b.sprite.position.set(at.x + Math.cos(a) * size.x * 0.55, at.y + (Math.random() - 0.2) * size.y * 0.7, at.z + Math.sin(a) * size.z * 0.55)
        b.v.set(Math.cos(a) * 0.16, 0.25 + Math.random() * 0.3, Math.sin(a) * 0.16)
        b.size = 0.025 + Math.random() * 0.04
      }
    }
    for (const b of bits) {
      if (b.t > 1) continue
      if (b.delay > 0) {
        b.delay -= dt
        continue
      }
      b.t += dt / SECONDS
      b.sprite.visible = b.t < 1
      b.v.y -= 0.55 * dt
      b.sprite.position.addScaledVector(b.v, dt)
      const k = Math.sin(Math.min(1, b.t) * Math.PI)
      b.sprite.scale.setScalar(b.size * (0.4 + k) * (0.8 + 0.2 * Math.sin(b.t * 40)))
      ;(b.sprite.material as SpriteMaterial).opacity = k
    }
  })
  return <primitive object={group} />
}
