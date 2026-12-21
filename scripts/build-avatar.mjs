// Build the web avatar (public/models/avatar.glb) from Chi's exported model.
//
//   node scripts/build-avatar.mjs [source.glb]
//
// The source (default source-models/avatar/chi_avatar_source.glb) is the rigged
// character with every animation she picked, on one Mixamo skeleton. This keeps
// only the clips the site uses, renames them to the site's clip names
// (docs/PLAN.md, Phase 4), then compresses the result like the room files:
// meshopt geometry and WebP textures. Her size (1.67 m) is set at runtime in
// src/avatar/Avatar.tsx, so the source stays untouched.

import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { prune } from '@gltf-transform/functions'

const SRC = process.argv[2] ?? 'source-models/avatar/chi_avatar_source.glb'
const TMP = 'source-models/avatar/avatar_clips.glb'
const OUT = 'public/models/avatar.glb'

/** site clip name ← animation name in the export */
const CLIPS = {
  idle: 'Idle_12',
  walk: 'Walking_Woman',
  run: 'Running',
  talk: 'Talk_with_Left_Hand_on_Hip',
  gesture: 'Hand_on_Hip_Gesture', // stands in for wave / thumbs_up until those clips exist
  sit_chair: 'Chair_Sit_Idle_F',
  sit_to_stand: 'Sit_to_Stand_Transition_F',
  sit_floor: 'Sit_Cross_Legged',
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(SRC)
const root = doc.getRoot()
const wanted = new Map(Object.entries(CLIPS).map(([site, src]) => [src, site]))
const found = new Set()
for (const anim of root.listAnimations()) {
  const site = wanted.get(anim.getName())
  if (site) {
    anim.setName(site)
    found.add(site)
  } else anim.dispose()
}
const missing = Object.keys(CLIPS).filter((c) => !found.has(c))
if (missing.length) throw new Error(`clips not found in ${SRC}: ${missing.join(', ')}`)
await doc.transform(prune())
mkdirSync('public/models', { recursive: true })
await io.write(TMP, doc)

// same settings as the room (scripts/compress.sh), but never simplify a skinned mesh
execFileSync(
  'npx',
  ['--yes', '@gltf-transform/cli@4', 'optimize', TMP, OUT,
    '--compress', 'meshopt', '--texture-compress', 'webp', '--texture-size', '2048',
    '--simplify', 'false', '--join', 'false', '--flatten', 'false', '--instance', 'false', '--palette', 'false'],
  { stdio: 'inherit', shell: process.platform === 'win32' },
)
console.log(`${OUT}: ${(statSync(OUT).size / 1e6).toFixed(2)} MB, clips: ${Object.keys(CLIPS).join(', ')}`)
