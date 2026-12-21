// Adds a second UV set (TEXCOORD_1) for baked lightmaps to the original room
// models, one shared atlas per file, and writes them to source-models/uv2/.
// Everything else (nodes, names, materials, extensions) is left untouched.
//
//   node scripts/lightmap-uv.mjs [source-models] [source-models/uv2]
//
// Only large, simple surfaces get lightmap UVs: floor, plinth, walls, window
// trim, poster boards, bed, chest, bookshelf. Small or dense meshes (magnets,
// plants, plushies, the cart, garlands) and the decimated scan-style furniture
// (desk, bean bag, racks) shatter into thousands of tiny charts that bake into
// blotches, so they stay live-lit. The rugs' fur shells
// (Rug*, WavyRug*) read a top-down "floor light" map instead
// (see src/scene/lightmaps.ts). Glass is skipped, and so is the cottage
// exterior (stone faces, door, shutters, window boxes...): it's lit live, and
// the front wall and roof files get no lightmap at all.

import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { unwrapPrimitives } from '@gltf-transform/functions'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import * as watlas from 'watlas'

const SRC = process.argv[2] ?? 'source-models'
const OUT = process.argv[3] ?? join(SRC, 'uv2')
/** Atlas resolution per file: the lightmap image size the bake will use. */
export const ATLAS_SIZE = {
  room_floor_backwall: 1024,
  room_wall_left: 512,
  room_wall_right: 512,
  room_furniture: 1024,
}
const PADDING = 4 // texels between charts, so bilinear filtering never bleeds across seams
const SKIP = /^(Rug|WavyRug)|_Glass$/
/** The cottage's outside: live-lit, never baked. */
const EXTERIOR = /_(Stone|DoorSurround|DoorRecess|Door|Step|Iron|FakeGlass|LanternGlass|Sill|WindowFrame|Shutters|FlowerBox|Soil|Leaves|Flowers\d)$/
/** Most triangles per m² of surface that still unwraps into a few big charts. */
const MAX_DENSITY = { room_floor_backwall: 3200, room_wall_left: 3200, room_wall_right: 3200, room_furniture: 1200 }
const MIN_AREA = 0.2 // m²

function surfaceArea(mesh) {
  let tris = 0
  let area = 0
  const a = [], b = [], c = []
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION')
    const idx = p.getIndices()
    const n = idx ? idx.getCount() : pos.getCount()
    tris += n / 3
    for (let i = 0; i < n; i += 3) {
      pos.getElement(idx ? idx.getScalar(i) : i, a)
      pos.getElement(idx ? idx.getScalar(i + 1) : i + 1, b)
      pos.getElement(idx ? idx.getScalar(i + 2) : i + 2, c)
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
      area += 0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    }
  }
  return { tris, area }
}

/** Big, simple surfaces only (prints and other single quads count if they're not tiny). */
function wantsLightmap(mesh, file) {
  const { tris, area } = surfaceArea(mesh)
  return area >= MIN_AREA && (tris <= 12 || tris / area <= MAX_DENSITY[file])
}

await watlas.Initialize()
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
mkdirSync(OUT, { recursive: true })

for (const [name, resolution] of Object.entries(ATLAS_SIZE)) {
  const t0 = Date.now()
  const doc = await io.read(join(SRC, `${name}.glb`))
  const prims = new Set()
  const seenMeshes = new Map()
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh()
    if (!mesh || SKIP.test(node.getName()) || EXTERIOR.test(node.getName()) || !wantsLightmap(mesh, name)) continue
    if (seenMeshes.has(mesh)) {
      console.warn(`  ! ${node.getName()} shares a mesh with ${seenMeshes.get(mesh)}; they will share lightmap texels`)
      continue
    }
    seenMeshes.set(mesh, node.getName())
    for (const p of mesh.listPrimitives()) prims.add(p)
  }
  // watlas packs with no padding by default; wrap it to pass our pack options
  const packed = {
    Atlas: function PaddedAtlas() {
      const atlas = new watlas.Atlas()
      const generate = atlas.generate.bind(atlas)
      atlas.generate = () => generate({}, { padding: PADDING, resolution, bilinear: true, rotateCharts: true })
      return atlas
    },
  }
  console.log(`${name}: ${[...seenMeshes.values()].join(', ')}`)
  unwrapPrimitives([...prims], { watlas: packed, texcoord: 1, overwrite: true })
  await io.write(join(OUT, `${name}.glb`), doc)
  console.log(`${name}: ${prims.size} primitives unwrapped into a ${resolution}px atlas in ${((Date.now() - t0) / 1000).toFixed(1)} s`)
}
