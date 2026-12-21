# Chi's Room: an interactive 3D dorm room website

A cozy, cute-realistic 3D model of Chi's dorm room, set in a Ghibli-inspired flower meadow, built with **Vite + React Three Fiber**. Visitors explore the room, click objects for stories and games, take a tour with Chi's avatar, and chat with an AI version of her. The full plan, phase by phase, is in `docs/PLAN.md`. Read it before starting a phase.

## Working agreements
- Build one phase at a time, in the order of `docs/PLAN.md`. Leave the site running after each phase and commit.
- Keep every object a separate mesh: never join or flatten the room GLBs. Click targets and sliding walls depend on the node names.
- Use React Three Fiber with drei where it helps. Keep 3D logic in components and UI panels in plain React.
- Never put the Gemini API key in client code. It lives in a server function (Phase 4).
- Use only original or properly licensed music and sound. Record each track's source and licence in `public/audio/CREDITS.md`.
- Target 60 fps on a recent laptop, usable on a phone, with a "low graphics" setting.

## Models
| File | Contents |
|---|---|
| `public/models/room_floor_backwall.glb` | Floor, plinth, back wall, window, curtain, posters, magnets, rose garlands, XO pillow (static) |
| `public/models/room_wall_left.glb` | Left wall and everything hung on it (slides) |
| `public/models/room_wall_right.glb` | Right wall, ivy garland and butterfly poster (slides) |
| `public/models/room_furniture.glb` | All furniture and objects (static) |

- These web files are compressed with **meshopt geometry + WebP textures**. The loader needs `MeshoptDecoder`. drei's `useGLTF` handles this: call `useGLTF(url, true, true)`, or set the decoder on GLTFLoader.
- The uncompressed originals live in `source-models/` (a separate download). Use them for the Blender lighting bake, since Blender can't read meshopt. Re-run `scripts/compress.sh` after any change.
- Some materials use `KHR_materials_sheen` (bean bag, rugs). The rug and wavy-rug fur are 14–16 stacked alpha-MASK shell layers. Keep `alphaTest` and `doubleSided` as loaded.
- Window glass is alpha-blended and must not cast shadows.

## Coordinates
- Units are metres, +Y is up, and the room is open toward **+Z** (the visitor's side). The back wall's inner face is at z = −2.25.
- Interior: x from −1.35 (left wall) to +1.35 (right wall), z from −2.25 to +2.25. Walls are 3.10 m tall and 0.12 m thick.
- Back-wall window, measured to its decorative frame: x −0.10 to 0.93, y 0.60 to 2.70.
- Every group's name, file and bounding box is in **`scene-manifest.json`**. Use it rather than guessing positions.

## Sliding walls (Sims-style cutaway)
`Wall_Left` and `Wall_Right` are the root nodes of their files. Everything hung on a wall (posters, postcards, light, plant, fairy lights, ivy) is a child of that node. Animate the node's y down about 3.2 m to hide the wall when the camera swings to its side, and back up when the camera leaves.

## Interactions
`scene-manifest.json → interactions` maps each clickable group or node to an action id and its phase. Put these in one config file (for example `src/config/interactions.ts`) so adding an interaction is one entry. Every clickable object gets:
- on hover: a soft outline glow and a pointer cursor;
- on click: a scale pulse to about 108% and back over about 0.3 s, then its panel or action.

## Lighting summary (Phase 2)
- The mood follows the visitor's local time. Morning is about 06:00–16:00, Dawn (meaning sunset, golden evening light) is 16:00–19:00, and Night is after 19:00. There is no manual switch.
- Morning and Dawn use lightmaps baked in Blender Cycles, with both walls up and sunlight entering only through the window. The sun is left of the window in the Morning bake and right of it in the Dawn bake. Cross-fade between moods over about 2 s.
- At Night, lamps switch on automatically. Approximate positions are in `scene-manifest.json → lights`.
- Colour wheel: the floor lamp's two heads and the green table lamp. They start warm white and can be recoloured by clicking.
- Fairy-light glow, in a dim warm yellow-white with a gentle twinkle, goes on the two rose garlands, the ivy garland, the flower fairy lights (left wall) and along the bookshelf's front frame. See `scene-manifest.json → fairyLights`.

## Avatar (Phase 4)
- Chi's avatar is 1.67 m tall, delivered as a rigged GLB with named clips. The clip list is in `docs/PLAN.md`, Phase 4.
- Click to walk works anywhere in the meadow: she walks to near spots and runs to far ones. On arrival she plays a random action with a random speech bubble.
- Chat goes through Gemini via a server function. The system prompt is built from `content/about-chi.md`. The panel says it's an AI version of Chi.

## Content Chi will add
`content/` will hold `about-chi.md`, the postcard stories, book reviews, project write-ups, tour lines, arrival bubbles, the ladybug note and the social links. Never invent facts about Chi: if content is missing, use a clearly marked placeholder and ask.

## Meadow (Phase 1, built)
- Low-poly style: flat-shaded terrain with per-face colours, instanced grass tufts and five-sided blossoms, faceted pond water, low-poly clouds and mountains. Code lives in `src/meadow/`.
- `src/meadow/field.ts` defines the meadow's shape (heights, pond, path, room footprint). `src/meadow/terrainGrid.ts` → `surfaceY(x, z)` gives the height of the actual faceted ground: use it to place anything on the meadow, including the avatar's click-to-walk targets.
- Wind sway and drifting cloud shadows come from one shader patch (`meadowShader.ts`) with a shared clock.
- **The shadow map is static** (`gl.shadowMap.autoUpdate = false`). Anything that moves a shadow caster (the sliding walls, the avatar) must set `gl.shadowMap.needsUpdate = true` while it moves.
- Graphics presets are in `src/config/quality.ts`. "Low" is the default on phones and is toggled from the bottom-right button.
