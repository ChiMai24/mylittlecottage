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
`Wall_Left` and `Wall_Right` are the root nodes of their files. Everything hung on a wall (posters, postcards, light, plant, fairy lights, ivy) is a child of that node. Animate the node's y down about 3.2 m to hide the wall when the camera swings to its side, and back up when the camera leaves. Built in `src/scene/SlidingWalls.tsx`: a wall lowers when the camera is beyond its outer face and either more than 40° round to that side or with the wall between it and the orbit target (close-ups). It rises again below 32° once the wall is out of the way. A shadow-only stand-in box on layer 1 (seen only by the sun's shadow camera) keeps the lowered wall's sun shadow, so daylight still enters only through the window.

## Interactions
`scene-manifest.json → interactions` maps each clickable group or node to an action id and its phase. Put these in one config file (for example `src/config/interactions.ts`) so adding an interaction is one entry. Every clickable object gets:
- on hover: a soft outline glow and a pointer cursor;
- on click: a scale pulse to about 108% and back over about 0.3 s, then its panel or action.

## Lighting summary (Phase 2)
- The mood follows the visitor's local time. Morning is about 06:00–16:00, Dawn (meaning sunset, golden evening light) is 16:00–19:00, and Night is after 19:00. The bottom-right switch (Auto · Day · Dawn · Night, `src/ui/TimeOfDay.tsx`) lets visitors pick a mood; Auto (the default) follows the clock.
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
- The orbit camera zooms toward the cursor down to 0.3 m; `CameraComfort` in `Experience.tsx` shrinks the near plane as it gets close and keeps the orbit point above the floor. W/A/S/D and the arrow keys slide the camera and its orbit point up, down, left and right (`src/scene/KeyboardMove.tsx`; Shift goes faster). Graphics presets are in `src/config/quality.ts`. "Low" is the default on phones and is toggled from the bottom-right button.

## Lighting (Phase 2, built)
- **Mood:** `src/mood/` holds the moods (`moods.ts`: every colour and strength per mood), the store (`store.ts`: `mood.current` is the blended state, `mood.changing` flags fade frames) and `MoodDriver` (local time, re-checked every 30 s, 2 s cross-fade). `pinMood()` (the time switch, or `?mood=morning|dawn|night` in the URL) picks a mood by hand. Anything static (shadow maps, the reflection cube) redraws only while `mood.changing`.
- **Sun:** it stands behind the back wall and enters only through the window (left of it in the Morning, right at Dawn). Its patch is drawn live by the shadow-mapped directional light. Room reflections use a sun-less sky cube (`MoodEnvironment` in `Lighting.tsx`), so the sun disc never shows in the room.
- **Room material patch** (`src/scene/roomMaterials.ts`, applied in `Room.tsx`): it turns the sky fill down inside the room (the room has no ceiling), adds the per-mood indoor fill (`indoorFill` in `moods.ts`: bright in Day and Dawn, dim at Night) to baked and live-lit surfaces alike, mixes the two mood lightmaps, and adds the lamp-shade glow regions. A material shared by meshes that need different patches is cloned per patch.
- **Lightmaps** hold soft light only: sky light plus every bounce, with the direct sun subtracted. Only large, simple surfaces have them (floor, plinth, walls, window trim, poster boards, bed, chest, bookshelf). The decimated scan-style furniture shatters into tiny UV charts that bake into blotches. The rugs read a top-down floor-light map. Small, dense objects stay live-lit. To rebuild:
  1. `node scripts/lightmap-uv.mjs` adds TEXCOORD_1 to the originals and writes `source-models/uv2/`.
  2. `bash scripts/compress.sh` writes `public/models/`, keeping TEXCOORD_1.
  3. `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P scripts/bake/bake_lightmaps.py` writes `public/lightmaps/` (about 15 min on the laptop GPU; `--samples 32 --res-scale 0.25` gives a quick preview). Tune overall brightness with `exposure` in `public/lightmaps/manifest.json`, no re-bake needed.
  The site falls back to live lighting if the manifest or any image is missing.
- **Night** (`NightLights.tsx`): floor uplight and green lamp are point lights with static 512 shadow maps (high quality only). The reading head is a spot light aimed at the butterfly poster. The tulip lamp is a small point light, and the wall light is a RectAreaLight parented to `Wall_Left`. Lights are hidden by day.
- **Colour wheel** (`src/ui/ColourWheel.tsx`): at night only, invisible hit proxies around the three heads open it. Colours are saved in localStorage (`chi-room:lamp-colours`) and Reset returns a lamp to warm white.
- **Fairy lights** (`FairyLights.tsx`): seeded instanced bulbs sampled on the garlands, the ivy and the flower string, plus a line along the bookshelf frame. Bulbs on a wall are children of that wall, so they slide with it. They twinkle via instance colours with bloom, plus two shared soft point lights. **Fireflies** are in `src/meadow/Fireflies.tsx`.
