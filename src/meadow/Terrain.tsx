import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Color, MeshLambertMaterial } from 'three'
import { driftWeight, type Drift } from './drifts'
import { GROUND_Y, WATER_Y, pathMask } from './field'
import { patchMeadowMaterial } from './meadowShader'
import { fbm, noise2, smoothstep } from './noise'
import { cellFlipped, SEG, terrainGrid } from './terrainGrid'

const C = {
  grassA: new Color('#5aa83a'),
  grassB: new Color('#78bb45'),
  grassC: new Color('#3f8d33'),
  grassWarm: new Color('#a3c450'),
  shadowGreen: new Color('#3d8a3a'),
  dirt: new Color('#b98a57'),
  mud: new Color('#5b7b4a'),
  hillBlue: new Color('#7fa592'),
  rock: new Color('#9aaab8'),
  snow: new Color('#eef3f7'),
}

/** Paint one face's colour from where it sits in the meadow. */
function faceColour(x: number, z: number, y: number, drifts: Drift[], out: Color) {
  const n = fbm(x * 0.08, z * 0.08, 3)
  const n2 = noise2(x * 0.9 + 11, z * 0.9 - 4)
  out.copy(C.grassA).lerp(C.grassB, smoothstep(0.35, 0.7, n))
  out.lerp(C.grassC, smoothstep(0.55, 0.8, fbm(x * 0.03 + 5, z * 0.03, 2)) * 0.6)
  out.lerp(C.grassWarm, smoothstep(0.6, 0.85, n2) * 0.35)

  // painted flower drifts (visible from afar)
  const d = Math.hypot(x, z)
  if (d < 110) {
    let best = 0
    let bestDrift: Drift | null = null
    for (const dr of drifts) {
      if (Math.abs(x - dr.x) > dr.rx + 0.5 || Math.abs(z - dr.z) > dr.rx + 0.5) continue
      const w = driftWeight(dr, x, z) * dr.strength
      if (w > best) {
        best = w
        bestDrift = dr
      }
    }
    if (bestDrift) {
      // stronger with distance, where there are fewer real flowers
      const soft = bestDrift.kind === 'red' || bestDrift.kind === 'orange' ? 0.55 : 1
      const amt = best * soft * (0.2 + 0.3 * smoothstep(6, 40, d)) * (0.75 + 0.5 * n2)
      out.lerp(bestDrift.colour, Math.min(amt, 0.5))
    }
  }

  // worn path
  const pm = pathMask(x, z)
  if (pm > 0) out.lerp(C.dirt, pm * 0.7)

  // damp ground around the pond
  if (y < GROUND_Y - 0.05) out.lerp(C.mud, smoothstep(GROUND_Y - 0.05, WATER_Y - 0.05, y))

  // mountains: blue haze, rock, then snow on the tallest peaks
  if (y > 6) {
    const far = smoothstep(70, 160, d)
    out.lerp(C.hillBlue, smoothstep(6, 16, y) * 0.85 * far)
    out.lerp(C.rock, smoothstep(16, 26, y) * 0.6 * far)
    out.lerp(C.snow, smoothstep(29, 33, y + n * 5) * far)
  }
}

function buildTerrain(drifts: Drift[]) {
  const N = SEG + 1
  const { xs, heights } = terrainGrid()

  const tris = SEG * SEG * 2
  const pos = new Float32Array(tris * 9)
  const col = new Float32Array(tris * 9)
  const c = new Color()
  let p = 0

  const pushTri = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number, ha: number, hb: number, hc: number) => {
    pos.set([ax, ha, az, bx, hb, bz, cx, hc, cz], p)
    const mx = (ax + bx + cx) / 3
    const mz = (az + bz + cz) / 3
    faceColour(mx, mz, (ha + hb + hc) / 3, drifts, c)
    for (let k = 0; k < 3; k++) col.set([c.r, c.g, c.b], p + k * 3)
    p += 9
  }

  for (let j = 0; j < SEG; j++) {
    for (let i = 0; i < SEG; i++) {
      const x0 = xs[i], x1 = xs[i + 1], z0 = xs[j], z1 = xs[j + 1]
      const h00 = heights[j * N + i]
      const h10 = heights[j * N + i + 1]
      const h01 = heights[(j + 1) * N + i]
      const h11 = heights[(j + 1) * N + i + 1]
      // alternate the diagonal for a less regular low-poly look
      if (!cellFlipped(i, j)) {
        pushTri(x0, z0, x0, z1, x1, z0, h00, h01, h10)
        pushTri(x1, z0, x0, z1, x1, z1, h10, h01, h11)
      } else {
        pushTri(x0, z0, x0, z1, x1, z1, h00, h01, h11)
        pushTri(x0, z0, x1, z1, x1, z0, h00, h11, h10)
      }
    }
  }

  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('color', new BufferAttribute(col, 3))
  g.computeVertexNormals() // non-indexed, so these are flat face normals
  g.computeBoundingSphere()
  return g
}

export function Terrain({ drifts }: { drifts: Drift[] }) {
  const geometry = useMemo(() => buildTerrain(drifts), [drifts])
  const material = useMemo(
    () => patchMeadowMaterial(new MeshLambertMaterial({ vertexColors: true, flatShading: true })),
    [],
  )
  return <mesh name="Meadow_Terrain" geometry={geometry} material={material} receiveShadow />
}
