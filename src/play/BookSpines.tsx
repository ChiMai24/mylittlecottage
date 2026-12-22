// The books on the shelf. The shelf is one single model, so each spine gets an
// invisible box over it (measured from the model) that can be hovered and
// clicked once the shelf is open. This also moves the camera: the whole shelf
// first, then closer to the book that's open.

import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BoxGeometry, Mesh, MeshBasicMaterial, Vector3, type PerspectiveCamera } from 'three'
import { NAMED_BOOKS } from '../content/objects'
import { frameView, glideCamera } from '../interaction/cameraGlide'
import { useInteraction } from '../interaction/store'

/** shelf-book: the spine's face x, centre z, centre y, width and height (metres). Shelf 1 is the top one. */
const SPINES: Record<string, [x: number, z: number, y: number, w: number, h: number]> = {
  '1-1': [1.091, 1.797, 1.526, 0.068, 0.239],
  '1-2': [1.085, 1.861, 1.548, 0.049, 0.284],
  '1-3': [1.079, 1.93, 1.552, 0.074, 0.291],
  '2-1': [1.09, 1.382, 1.196, 0.043, 0.342],
  '2-2': [1.082, 1.421, 1.193, 0.03, 0.326],
  '2-3': [1.078, 1.462, 1.181, 0.048, 0.313],
  '2-4': [1.073, 1.524, 1.172, 0.075, 0.293],
  '2-5': [1.084, 1.576, 1.168, 0.027, 0.283],
  '2-6': [1.08, 1.6, 1.151, 0.029, 0.246],
  '2-7': [1.084, 1.624, 1.169, 0.016, 0.167],
  '2-8': [1.095, 1.638, 1.168, 0.012, 0.166],
  '3-1': [1.081, 1.644, 0.76, 0.032, 0.159],
  '3-2': [1.087, 1.684, 0.785, 0.044, 0.207],
  '3-3': [1.086, 1.729, 0.849, 0.04, 0.17],
  '3-4': [1.089, 1.768, 0.859, 0.03, 0.191],
  '3-5': [1.09, 1.801, 0.826, 0.029, 0.289],
  '3-6': [1.09, 1.836, 0.826, 0.038, 0.291],
  '3-7': [1.075, 1.888, 0.832, 0.06, 0.306],
  '3-8': [1.075, 1.933, 0.833, 0.026, 0.31],
  '3-9': [1.079, 1.965, 0.833, 0.031, 0.306],
  '4-1': [1.07, 1.372, 0.508, 0.027, 0.261],
  '4-2': [1.069, 1.402, 0.509, 0.028, 0.26],
  '4-3': [1.079, 1.448, 0.501, 0.041, 0.24],
  '4-4': [1.082, 1.483, 0.492, 0.023, 0.221],
  '4-5': [1.08, 1.513, 0.491, 0.032, 0.219],
  '4-6': [1.08, 1.547, 0.482, 0.034, 0.206],
  '5-1': [1.089, 1.73, 0.269, 0.049, 0.072],
  '5-2': [1.083, 1.778, 0.272, 0.043, 0.087],
  '5-3': [1.09, 1.816, 0.254, 0.028, 0.06],
  '5-4': [1.082, 1.849, 0.192, 0.041, 0.226],
  '5-5': [1.08, 1.886, 0.201, 0.041, 0.247],
  '5-6': [1.073, 1.934, 0.207, 0.065, 0.258],
}
const DEPTH = 0.024
const FACING = new Vector3(-1, 0.12, 0)

export function BookSpines() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const { open } = useInteraction()
  const reading = open?.interaction.action === 'bookReviews'
  const spine = reading ? open.item : null

  const boxes = useMemo(() => {
    const hidden = new MeshBasicMaterial({ visible: false })
    return NAMED_BOOKS.flatMap((b) => {
      const s = SPINES[b.spine]
      if (!s) return []
      const [x, z, y, w, h] = s
      const m = new Mesh(new BoxGeometry(DEPTH, h, w), hidden)
      m.position.set(x - 0.004, y, z)
      m.name = `Spine_${b.spine}`
      return [m]
    })
  }, [])

  useEffect(() => {
    if (!reading) return
    const s = spine ? SPINES[spine] : null
    // phones are too narrow for the whole shelf's width: the list in the panel helps there
    const { toPos, toTarget } = s
      ? frameView(new Vector3(s[0], s[2], s[1]), FACING, 1.0, camera)
      : frameView(new Vector3(1.08, 1.05, 1.6), FACING, 1.7, camera)
    toPos.z = Math.min(toPos.z, 2.1) // inside the front wall
    glideCamera(toPos, toTarget)
  }, [reading, spine, camera])

  return (
    <group name="BookSpines">
      {boxes.map((b) => (
        <primitive key={b.name} object={b} />
      ))}
    </group>
  )
}
