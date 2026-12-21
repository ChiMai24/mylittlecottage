// A worn dirt path from the room's front steps out across the meadow.

import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Color, DodecahedronGeometry, InstancedMesh, MeshLambertMaterial, Object3D, Vector3 } from 'three'
import { PATH_CURVE, pathHalfWidth } from './field'
import { patchMeadowMaterial } from './meadowShader'
import { mulberry32, noise2 } from './noise'
import { surfaceY } from './terrainGrid'

const DIRT = ['#d4ab74', '#c99d66', '#ddb985', '#bf915c'].map((c) => new Color(c))
const LIFT = 0.03

function pathGeometry() {
  const rand = mulberry32(77)
  const SAMPLES = 220
  const ACROSS = [-1, -0.45, 0.1, 0.6, 1] // columns across the path
  const rows: Vector3[][] = []
  const p = new Vector3()
  const tan = new Vector3()
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES
    PATH_CURVE.getPointAt(t, p)
    PATH_CURVE.getTangentAt(t, tan)
    const nx = -tan.z
    const nz = tan.x
    const w = pathHalfWidth(t) * (0.85 + noise2(t * 40, 3) * 0.35)
    rows.push(
      ACROSS.map((a, k) => {
        const edge = k === 0 || k === ACROSS.length - 1
        const ww = w * a * (edge ? 0.9 + rand() * 0.25 : 1)
        const x = p.x + nx * ww
        const z = p.z + nz * ww
        return new Vector3(x, surfaceY(x, z) + LIFT + (edge ? -0.012 : 0), z)
      }),
    )
  }
  const pos: number[] = []
  const col: number[] = []
  const tri = (a: Vector3, b: Vector3, c: Vector3) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    const cc = DIRT[Math.floor(rand() * DIRT.length)]
    for (let k = 0; k < 3; k++) col.push(cc.r, cc.g, cc.b)
  }
  for (let i = 0; i < SAMPLES; i++) {
    for (let k = 0; k < ACROSS.length - 1; k++) {
      const a = rows[i][k], b = rows[i][k + 1], c = rows[i + 1][k], d = rows[i + 1][k + 1]
      tri(a, c, b)
      tri(b, c, d)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.computeVertexNormals()
  return g
}

function pebbles() {
  const rand = mulberry32(31)
  const count = 70
  const geo = new DodecahedronGeometry(1, 0)
  const mesh = new InstancedMesh(geo, new MeshLambertMaterial({ flatShading: true }), count)
  const o = new Object3D()
  const c = new Color()
  const p = new Vector3()
  const tan = new Vector3()
  for (let i = 0; i < count; i++) {
    const t = Math.pow(rand(), 1.6) * 0.6
    PATH_CURVE.getPointAt(t, p)
    PATH_CURVE.getTangentAt(t, tan)
    const side = rand() < 0.5 ? -1 : 1
    const off = pathHalfWidth(t) * (0.8 + rand() * 0.5) * side
    const x = p.x - tan.z * off
    const z = p.z + tan.x * off
    const s = 0.04 + rand() * 0.07
    o.position.set(x, surfaceY(x, z) + LIFT, z)
    o.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    o.scale.set(s * 1.3, s * 0.6, s)
    o.updateMatrix()
    mesh.setMatrixAt(i, o.matrix)
    mesh.setColorAt(i, c.set(['#b9b2a3', '#a9a397', '#d0c7b3'][i % 3]))
  }
  mesh.receiveShadow = true
  return mesh
}

export function Path() {
  const geometry = useMemo(pathGeometry, [])
  const stones = useMemo(pebbles, [])
  const material = useMemo(
    () =>
      patchMeadowMaterial(
        new MeshLambertMaterial({ vertexColors: true, flatShading: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      ),
    [],
  )
  return (
    <group name="Meadow_Path">
      <mesh geometry={geometry} material={material} receiveShadow />
      <primitive object={stones} />
    </group>
  )
}
