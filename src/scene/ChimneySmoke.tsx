// A few soft puffs of smoke curling up from the chimney in the evening and at
// night (the mood's `smoke`). They're children of the Roof node, so they lift,
// fade and hide with the roof in the cutaway.

import { createPortal, useFrame, useThree } from '@react-three/fiber'
import { useMemo, useState } from 'react'
import { CanvasTexture, Color, Object3D, Sprite, SpriteMaterial, Vector3 } from 'three'
import { mood } from '../mood/store'

/** Top of the chimney pot (scene-manifest.json → exterior.chimneyTop). */
const CHIMNEY_TOP = new Vector3(0.72, 5.28, -1.05)
const PUFFS = 9
const LIFE = 7 // seconds from the pot to gone
const RISE = 2.6 // metres risen over a life

/** A soft round puff, drawn once. */
function puffTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  grad.addColorStop(0, 'rgba(255,255,255,0.9)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.45)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

const DAY_TINT = new Color('#efe6de')
const NIGHT_TINT = new Color('#7d8299')

export function ChimneySmoke() {
  const scene = useThree((s) => s.scene)
  const [roof, setRoof] = useState<Object3D | null>(null)
  const [local, setLocal] = useState<Vector3 | null>(null)

  const puffs = useMemo(() => {
    const map = puffTexture()
    return Array.from({ length: PUFFS }, (_, i) => {
      const s = new Sprite(new SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }))
      s.raycast = () => {}
      s.userData.phase = i / PUFFS
      s.userData.drift = (i * 0.37) % 1
      return s
    })
  }, [])

  useFrame(({ clock }) => {
    if (!roof) {
      const r = scene.getObjectByName('Roof')
      if (r) {
        r.updateMatrixWorld(true)
        setLocal(r.worldToLocal(CHIMNEY_TOP.clone()))
        setRoof(r)
      }
      return
    }
    const strength = mood.current.smoke
    const tint = DAY_TINT.clone().lerp(NIGHT_TINT, mood.current.lamps)
    for (const s of puffs) {
      s.visible = strength > 0.01
      if (!s.visible || !local) continue
      const t = (clock.elapsedTime / LIFE + s.userData.phase) % 1
      const sway = Math.sin(t * 5 + s.userData.drift * 6) * 0.12 * t
      s.position.set(local.x + t * 0.55 + sway, local.y + t * RISE, local.z + s.userData.drift * 0.1)
      const size = 0.28 + t * 0.9
      s.scale.set(size, size, 1)
      const m = s.material as SpriteMaterial
      m.color.copy(tint)
      // fade in off the pot, then thin out as it rises
      m.opacity = strength * 0.5 * Math.min(1, t * 6) * (1 - t)
    }
  })

  if (!roof) return null
  return createPortal(
    <group name="ChimneySmoke">
      {puffs.map((p, i) => (
        <primitive key={i} object={p} />
      ))}
    </group>,
    roof,
  )
}
