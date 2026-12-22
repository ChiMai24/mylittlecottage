// Chi's chair on the pond's far bank, facing the water: a little painted-wood
// chair with a heart cut out of its back and a pink cushion, flat-shaded like
// the rest of the meadow. PondLife.tsx sends her to sit here.

import { useMemo } from 'react'
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, MeshLambertMaterial, Path, Shape } from 'three'
import { POND_CHAIR } from './field'
import { patchMeadowMaterial } from './meadowShader'
import { surfaceY } from './terrainGrid'

/** Top of the cushion above the chair's feet: the sitting clip's seat height. */
export const SEAT_HEIGHT = 0.33
const W = 0.5
const D = 0.4
const PLANK = 0.045
const CUSHION = 0.055
const SINK = 0.05 // legs pushed into the soft ground, so none floats on the slope

/** World height the chair's feet stand at. */
export const chairY = () => surfaceY(POND_CHAIR.x, POND_CHAIR.z)

/** The back board: rounded top, with a heart-shaped hole. */
function backGeometry() {
  const w = W / 2
  const s = new Shape()
  s.moveTo(-w, 0)
  s.lineTo(w, 0)
  s.lineTo(w, 0.34)
  s.quadraticCurveTo(w, 0.54, 0, 0.56)
  s.quadraticCurveTo(-w, 0.54, -w, 0.34)
  s.closePath()
  const h = new Path()
  const y = 0.31
  const r = 0.085
  h.moveTo(0, y - r)
  h.bezierCurveTo(-r * 1.6, y + r * 0.2, -r * 0.9, y + r * 1.4, 0, y + r * 0.6)
  h.bezierCurveTo(r * 0.9, y + r * 1.4, r * 1.6, y + r * 0.2, 0, y - r)
  s.holes.push(h)
  return new ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: false, curveSegments: 7 })
}

export function PondChair() {
  const { leg, plank, cushion, back, wood, pink } = useMemo(() => {
    const seatY = SEAT_HEIGHT - CUSHION - PLANK
    return {
      leg: new CylinderGeometry(0.027, 0.02, seatY + SINK, 6),
      plank: new BoxGeometry(W, PLANK, D),
      cushion: new CylinderGeometry(0.2, 0.215, CUSHION, 10),
      back: backGeometry(),
      wood: patchMeadowMaterial(new MeshLambertMaterial({ color: '#f3e6cf', flatShading: true })),
      pink: patchMeadowMaterial(new MeshLambertMaterial({ color: '#ec9dbb', flatShading: true })),
    }
  }, [])
  const legY = (SEAT_HEIGHT - CUSHION - PLANK - SINK) / 2
  return (
    <group name="Meadow_PondChair" position={[POND_CHAIR.x, chairY(), POND_CHAIR.z]} rotation-y={POND_CHAIR.heading}>
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} geometry={leg} material={wood} position={[sx * (W / 2 - 0.05), legY, sz * (D / 2 - 0.05)]} castShadow receiveShadow />
        )),
      )}
      <mesh geometry={plank} material={wood} position-y={SEAT_HEIGHT - CUSHION - PLANK / 2} castShadow receiveShadow />
      <mesh geometry={cushion} material={pink} position={[0, SEAT_HEIGHT - CUSHION / 2, 0.005]} castShadow receiveShadow />
      {/* leaning back a little */}
      <mesh geometry={back} material={wood} position={[0, SEAT_HEIGHT - CUSHION - PLANK, -D / 2 - 0.02]} rotation-x={-0.12} castShadow receiveShadow />
    </group>
  )
}
