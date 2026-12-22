// Keyboard camera movement: W / ↑ up, S / ↓ down, A / ← left, D / → right
// (left and right as seen on screen). The camera and the point it orbits move
// together, so the view slides without turning. Speed scales with how far the
// camera is from that point (slow in close-ups, quick far out); hold Shift to go faster.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector3 } from 'three'

const KEYS: Record<string, 'up' | 'down' | 'left' | 'right'> = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
}

/** Metres per second for each metre between the camera and its orbit point. */
const SPEED_PER_METRE = 0.5
const MIN_SPEED = 0.35
const MAX_SPEED = 14
const SHIFT_BOOST = 2.5
/** Seconds to reach full speed or stop (a soft start and stop). */
const EASE = 0.12
/** Height range of the orbit point (above the floor, below the clouds). */
const TARGET_Y: [number, number] = [0.05, 8]

const typingInto = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

export function KeyboardMove() {
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; enabled?: boolean; update?: () => void } | null
  const held = useRef(new Set<string>())
  const shift = useRef(false)
  const velocity = useMemo(() => new Vector3(), [])
  const tmp = useMemo(() => ({ right: new Vector3(), want: new Vector3(), step: new Vector3() }), [])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      shift.current = e.shiftKey
      const dir = KEYS[e.code]
      if (!dir || typingInto(e.target) || document.querySelector('[aria-modal]') || e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault() // arrows would otherwise scroll the page
      held.current.add(dir)
    }
    const up = (e: KeyboardEvent) => {
      shift.current = e.shiftKey
      const dir = KEYS[e.code]
      if (dir) held.current.delete(dir)
    }
    const clear = () => held.current.clear() // e.g. switching tabs mid-press
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
    }
  }, [])

  useFrame(({ camera }, dt) => {
    if (!controls || controls.enabled === false) return // e.g. while the camera glides in through the door
    dt = Math.min(dt, 0.1)
    const h = held.current
    const x = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0)
    const y = (h.has('up') ? 1 : 0) - (h.has('down') ? 1 : 0)

    // screen-right, kept level so left/right never drifts up or down
    // (the camera's own x axis, which stays valid even when looking straight down)
    tmp.right.setFromMatrixColumn(camera.matrixWorld, 0).setY(0).normalize()

    const distance = camera.position.distanceTo(controls.target)
    const speed =
      Math.min(Math.max(distance * SPEED_PER_METRE, MIN_SPEED), MAX_SPEED) * (shift.current ? SHIFT_BOOST : 1)
    tmp.want.copy(tmp.right).multiplyScalar(x)
    tmp.want.y += y
    if (tmp.want.lengthSq() > 0) tmp.want.normalize().multiplyScalar(speed)
    velocity.lerp(tmp.want, 1 - Math.exp(-dt / EASE))
    if (velocity.lengthSq() < 1e-6) return

    tmp.step.copy(velocity).multiplyScalar(dt)
    // keep the orbit point between the floor and the clouds
    const ty = controls.target.y + tmp.step.y
    if (ty < TARGET_Y[0]) tmp.step.y = TARGET_Y[0] - controls.target.y
    if (ty > TARGET_Y[1]) tmp.step.y = TARGET_Y[1] - controls.target.y
    camera.position.add(tmp.step)
    controls.target.add(tmp.step)
    controls.update?.()
  })

  return null
}
