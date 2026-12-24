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
| `public/models/room_wall_left.glb` | Left wall and everything hung on it; outside: fake arched door, window, lantern (cutaway) |
| `public/models/room_wall_right.glb` | Right wall, ivy garland and butterfly poster (cutaway) |
| `public/models/room_wall_front.glb` | Front wall, painted inside, stone outside with a fake window (cutaway) |
| `public/models/room_roof.glb` | Hipped mossy-tile roof with a stone chimney (cutaway) |
| `public/models/room_furniture.glb` | All furniture and objects (static) |

The floor and back-wall file is stone outside and painted inside. Every wall's outside is a separate `*_Stone` mesh, plus trim meshes (`_Sill`, `_Shutters`, `_FlowerBox`...).

- These web files are compressed with **meshopt geometry + WebP textures**. The loader needs `MeshoptDecoder`. drei's `useGLTF` handles this: call `useGLTF(url, true, true)`, or set the decoder on GLTFLoader.
- The uncompressed originals live in `source-models/` (a separate download). Use them for the Blender lighting bake, since Blender can't read meshopt. Re-run `scripts/compress.sh` after any change.
- Some materials use `KHR_materials_sheen` (bean bag, rugs). The rug and wavy-rug fur are 14–16 stacked alpha-MASK shell layers. Keep `alphaTest` and `doubleSided` as loaded.
- Window glass is alpha-blended and must not cast shadows.

## Coordinates
- Units are metres, +Y is up, and the room is open toward **+Z** (the visitor's side). The back wall's inner face is at z = −2.25.
- Interior: x from −1.35 (left wall) to +1.35 (right wall), z from −2.25 to +2.25. Walls are 3.10 m tall and 0.12 m thick.
- Back-wall window, measured to its decorative frame: x −0.10 to 0.93, y 0.60 to 2.70.
- Every group's name, file and bounding box is in **`scene-manifest.json`**. Use it rather than guessing positions.

## Cottage cutaway
From outside, the room is a closed sandstone cottage: stone outer walls, a front wall, a roof and a chimney. `Roof`, `Wall_Front`, `Wall_Left` and `Wall_Right` are the root nodes of their files, and everything hung on a wall is its child. Built in `src/scene/Cutaway.tsx` (details in `scene-manifest.json → cutaway`):
- Farther than 11 m from the room centre (0, 1.5, 0), everything shows. Within 10 m (hysteresis; the plan's 5 / 5.5 m was widened at Chi's request), the roof lifts 1.5 m and fades (alpha-hash dither, so it stays opaque-sorted), the front wall slides down 3.2 m, and the side wall on the camera's side slides down too (`Wall_Left` when the camera's x < −1, `Wall_Right` when x > 1; it returns inside ±0.85). `Wall_Back` never moves. Fully hidden parts are set invisible.
- The fake front door (`Wall_Left_Door`) is a click target (`src/scene/DoorFlyIn.tsx`): an invisible hit box over it, parented to `Wall_Left`, brightens the door and shows "Come in" on hover. Clicking glides the camera round to the door and through it (a centripetal Catmull-Rom path, swinging round a corner when coming from the far side) to a view across the room. The orbit controls and keyboard moves pause meanwhile; the cutaway lowers the left wall on the way in and raises it behind the camera.
- A shadow-only stand-in box per side wall on layer 1 (seen only by the sun's shadow camera) keeps a lowered side wall's sun shadow, so daylight still enters only through the window.

## Interactions
`scene-manifest.json → interactions` maps each clickable group or node to an action id and its phase. Put these in one config file (for example `src/config/interactions.ts`) so adding an interaction is one entry. Every clickable object gets:
- on hover: a soft outline glow and a pointer cursor;
- on click: a scale pulse to about 108% and back over about 0.3 s, then its panel or action.

**Built (Phase 3):**
- `src/config/interactions.ts` is the one list of interactions. Each entry has an id, title, node names, action, phase, and optionally `item` (one entry covers several cards or cubes), `picture` (a print mesh whose texture is shown in the panel), `nightOnly`, `focus: false` and `content` (the file Chi's words will come from). Only entries whose phase is in `LIVE_PHASES` are clickable. `ACTION_PLACEHOLDER` holds the "coming later" text for actions that aren't built (closet, drawer): it describes the feature, never Chi. `when` (only clickable while true) and `bounce: false` are optional too.
- `src/scene/Interactions.tsx` does the picking itself. On mouse move (throttled to frames) and on a click or tap (under 6 px of movement, so orbit drags don't count), it raycasts only the clickable meshes plus the walls, roof and floor as blockers, and skips anything hidden. Hover adds a pointer cursor and a soft pink-white rim glow: an additive overlay on the mesh's own geometry, so it costs the same in low graphics. It is left off the object whose panel is open. A `facing` direction or a `distance` in an entry overrides how the focus glide frames it (the cubes, monitor and bookshelf use them). postprocessing's `Outline` drew an empty mask in this scene and was dropped. A click bounces the object, glides the camera (about 1.1 s) to face it from the room's open side or straight off its wall, shifted so the object sits left of the side panel or above the phone sheet, then opens the panel. Lamps call `onLampClick`, which opens the colour wheel.
- `src/interaction/store.ts` holds `hovered` and `open`. `src/ui/InfoPanel.tsx` picks the panel for the open object's action (see Phase 5 below). Panels are cream paper (`src/ui/panels/Paper.tsx`): a side panel on desktop and a bottom sheet below 700 px, closed with Esc or ×. Opening a panel closes the lamp wheel, and the other way round.
- Close up, the camera never sits behind the back wall. Behind its plane it must keep 6 m from the room, eased in over 1.5 m (`BACK_WALL_GUARD` in `Experience.tsx`).
- `src/ui/LoadingScreen.tsx` shows falling petals, a fluttering butterfly and a progress bar that never goes backwards. It fades only after the room has drawn a few frames (`src/ui/sceneReady.ts`). `index.html` holds a plain placeholder until the script runs.
- `src/scene/ChimneySmoke.tsx`: soft sprite puffs from the chimney top, children of `Roof` so they lift and hide with it. Their strength is the mood's `smoke` (0 in Day, 0.6 at Dawn, 0.85 at Night).

## Lighting summary (Phase 2)
- The mood follows the visitor's local time. Morning is about 06:00–16:00, Dawn (meaning sunset, golden evening light) is 16:00–19:00, and Night is after 19:00. The bottom-right switch (Auto · Day · Dawn · Night, `src/ui/TimeOfDay.tsx`) lets visitors pick a mood; Auto (the default) follows the clock.
- Morning and Dawn use lightmaps baked in Blender Cycles for the **interior**, with both side walls up, the roof and front wall left out, and sunlight entering only through the window. The cottage exterior uses real-time sun and sky light. The sun is left of the window in the Morning bake and right of it in the Dawn bake. Cross-fade between moods over about 2 s.
- At Night, lamps switch on automatically, including the warm lantern by the fake door. Approximate positions are in `scene-manifest.json → lights`.
- Colour wheel: the floor lamp's two heads and the green table lamp. They start warm white and are recoloured together from the top-right lamp button.
- Fairy-light glow, in a dim warm yellow-white with a gentle twinkle, goes on the two rose garlands, the ivy garland, the flower fairy lights (left wall) and along the bookshelf's front frame. See `scene-manifest.json → fairyLights`.

## Avatar (Phase 4)
- Chi's avatar is a rigged GLB with named clips (the plan's list is in `docs/PLAN.md`, Phase 4). She stands **1.50 m** tall, at Chi's request (the plan said 1.67 m): `HEIGHT` in `src/avatar/Avatar.tsx`.
- Click to walk works anywhere in the meadow: she walks to near spots and runs to far ones. On arrival she turns straight to the camera and says a random speech bubble (no gesture, at Chi's request).
- Chat goes through Gemini via a server function. The system prompt is built from `content/about-chi.md`. The panel says it's an AI version of Chi.

**Built (Phase 4):**
- **Model:** Chi's export (Meshy, Mixamo skeleton, 38 joints with fingers, 15 clips; replaced on 2026-12-23, the first one is kept as `chi_avatar_source_v1.glb`) lives in `source-models/avatar/chi_avatar_source.glb`. `node scripts/build-avatar.mjs` keeps the clips the site uses, renames them, and compresses to `public/models/avatar.glb` (about 1.4 MB). The mapping is `CLIPS` in that script: `idle` Idle_12, `walk` Walking_Woman, `run` Running, `talk` Talk_with_Left_Hand_on_Hip, `wave` Wave_for_Help_4 (her greeting and goodbye), `dance` Love_Option_Dance (50 s, on the spot), plus `sit_chair` (by the pond), `sit_to_stand` and `sit_floor` (reading on the bean bag). Where she sits is a `Seat` in `src/avatar/store.ts`. The plan's other actions use stand-ins Chi chose (`ACTION_CLIP` in `src/avatar/store.ts`; ask for actions with `holdAction`): `think` is idle, `point` adds nothing, `read` is `sit_floor`. Speech bubbles stay up as long as their text takes to read (`readingSeconds`). Her materials get the room lighting patch, so she's lit like the room. She casts no real-time shadow (the shadow map is static); a soft blob under her feet stands in.
- **Clips played once** (`perform('wave' | 'dance')` in the store): they play while she stands, then she goes back to what she was doing; walking off ends them.
- **Dance** (`src/avatar/Dance.tsx`): the "Make Chi dance" button beside "Take the tour". She dances exactly where she stands, indoors or out (Chi's request: never walk her to a better spot first), and the camera glides to an angle where no furniture or wall hides her. It ends by itself, with the button, or when a visitor chats, sends her somewhere, reads with her or starts the tour; if she was at the pond, she goes back.
- **Walking** (`src/avatar/navigation.ts`, `ground.ts`): A* on two grids, then string-pulled into straight legs. Inside is a 5 cm grid with every floor-standing furniture box blocked (grown by her 0.17 m radius); outside is a 25 cm grid within 31 m, with the cottage and pond blocked. The clothing rack stands right behind the fake door, so the door is **magic**: she walks up to it, shrinks away, and pops out on the free floor inside (`DOOR_OUTSIDE` / `DOOR_INSIDE`), and the reverse. She runs when more than 5 m of the way is outdoors, otherwise walks. `avatarGroundY` gives the floor, door step, plinth ledge, stone base or meadow height.
- **Clicks** (`src/scene/Interactions.tsx`): clicking her (the `avatar` entry in the interactions config: a roomy invisible cylinder, `AvatarHit`, then her real outline in her current pose, `src/avatar/bodyHit.ts`, with furniture in front blocking it) glides the camera to face her and opens the chat. Clicking any spot that isn't an object, on the room floor or the meadow, sends her there and marks it with a fading pink ring. Walls in the way block the click.
- **State:** `src/avatar/store.ts` (target, bubble, held clip, thinking, `avatarPose`). Her lines come from `content/arrival-bubbles.md` and `content/tour.md` via `src/content/lines.ts`; placeholders in [brackets] show as they are.
- **Opening view:** she waits outside the fake front door (`AVATAR_START` in `src/avatar/store.ts`), facing the camera, which starts at the front-left (`App.tsx`) with the cottage in the middle of the view; she says the greeting from `content/tour.md`.
- **Tour** (`tour.ts` stops, `TourDriver.tsx`, `src/ui/TourControls.tsx`): "Take the tour" first walks her in through the magic front door while the camera flies in after her (`flyThroughDoor` in `DoorFlyIn.tsx`). The stops are introduction, bed, postcards, desk, bean bag and bookshelf, then the goodbye. Each has a `TourView` (camera, look, stand) measured from Chi's own screenshots, so don't retune them by eye; the bed and postcards share one view, and the goodbye stays in the bookshelf's.
  - The introduction is a wide view from in front of the room, with the front wall down (`holdWallsUp('sides')`). After it every wall stays up (`'all'`) and the camera stays inside the room (`keepCameraIn`). The roof always lifts.
  - She starts talking once both she and the camera have arrived. Next shows her next line, or moves on after the last.
  - Narrow screens get a wider lens (`tourFov`, up to 75°) instead of a camera that steps back into the furniture.
  - The visitor can look around as soon as the goodbye starts. Her speech bubble is nudged back on screen when she's close (`onScreen` in `Avatar.tsx`).
- **Lines:** each line in `content/tour.md` is its own bubble, shown one after another for as long as it takes to read (`sayLines`, `nextLine` in `src/avatar/store.ts`).
- **By the pond** (`PondLife.tsx`): after the tour (finished or skipped) she walks out to her chair on the far bank (`src/meadow/PondChair.tsx`, placed by `POND_CHAIR` in `field.ts`), sits 30–55 s, strolls the bank and looks at the water, then sits again. A visitor's click or a new tour ends it; the chat pauses it, and she stays seated for it. The sitting clip is cut to its upright first 4 s.
- **Camera moves:** every scripted move goes through `src/interaction/cameraGlide.ts` (`glideCamera`, `frameView`, `followCamera`, `holdControls`). It pauses the orbit controls only on its own changes, so it doesn't fight the door fly-in.
- **Chat:** `src/chat/store.ts` and `src/ui/ChatPanel.tsx` (cream side panel, bottom sheet on phones). The server is `server/chat.ts`, one web-standard handler for both setups:
  - **Dev:** served by a Vite middleware in `vite.config.ts`, with the key in `.env.local`.
  - **Deployed:** `api/chat.ts`, a Vercel function (see Deploying).
  - **What it does:** streams Gemini's SSE back as plain text, rate-limits each visitor (15 messages per 10 min), caps message length, history and reply length, and builds the system prompt from `content/about-chi.md` (its `<!-- -->` guidance comments are stripped; the "How I talk" section and "Example replies" set her voice).
  - **Models:** `GEMINI_MODEL` (default `gemini-3.1-flash-lite`, the fastest and steadiest in testing), then `GEMINI_FALLBACK_MODELS` (default `gemini-3.5-flash-lite`, `gemini-3.7-flash`) when a model answers 503 or 429 or hasn't started answering within 8 s. Thinking is set `low`, because Gemini counts thinking tokens in the reply budget.
  - **Prompt rules:** never invent or embellish facts about Chi; ask the visitor one simple question every second or third reply (never private details); point people who want the real Chi to the mailbox; plain text with no markdown. A blank line in a reply starts a new chat bubble (`ChatPanel.tsx`), like a few short texts.
  - **Without a key:** the panel says the chat isn't switched on yet.
  - She shows "…" while waiting and plays `talk` while the reply streams.
- **Mailbox** (`src/ui/Mailbox.tsx`, `server/mail.ts`, `api/mail.ts`): a round mailbox button in the top-right corner (left of the lamp button at night) opens a letter form: optional name, optional email (so Chi can write back; it becomes the email's Reply-To), the letter (up to 2000 characters) and a hidden honeypot field that drops bot letters. The server sends it through Resend with `RESEND_API_KEY` to `MAIL_TO` (optionally from `MAIL_FROM`), 3 letters per visitor per hour. Chi's address lives only in the server's environment, never in the code or the repo. Without a domain verified at Resend, letters come from onboarding@resend.dev and can only go to the Resend account's own email. Without the settings, the form says the mailbox isn't open yet. The panel, chat, mailbox and lamp wheel close each other (`App.tsx`).

## Object interactions (Phase 5, built)
Everything in the plan's Phase 5 table except the closet and the desk drawer, which are for later.
- **Content** comes from `content/` through `src/content/objects.ts` (markdown sections, `sections.ts`). An empty field shows a marked placeholder (`ToWrite`) that names the file to fill in.
- **`activate()` in `Interactions.tsx`** decides what a click does, per action. `askToOpen(id, item)` opens an object from a panel, as if it had been clicked.
- **`src/play/store.ts`** holds the play state: `mode` (`cozy`, `photo` or null), the picked `bouquet`, the ladybugs `found`, and the `toast`. `App.tsx` closes the other pop-ups when a mode starts; photo mode hides all the other buttons.
- **Postcards** (`PostcardView.tsx`, `Jigsaw.tsx`): the card flies off the wall from its real place on screen (the wall's own print hides meanwhile), turns over to its story, and can become a 9 or 16 piece jigsaw.
- **Lion: killer sudoku** (`SudokuPanel.tsx`, `src/games/killer.ts`): puzzles are generated in a web worker with exactly one solution. The game and best times are saved in localStorage. While a puzzle or other `aria-modal` dialog is open, the arrow keys don't move the camera.
- **Bookshelf** (`BooksPanel.tsx`, `src/play/BookSpines.tsx`): invisible boxes over the spines make each book in `content/books.md` clickable. Keys are "shelf-book"; books titled `?` are left out.
- **Monitor** (`MonitorPage.tsx`, `WorkPage.tsx`): a real web page on the screen (drei `Html transform`), or full screen; phones go straight to full screen.
- **Posters:** the butterflies are cut out of the print and fly out of the window (`Butterflies.tsx`); the brain lifts its barbell and the small print changes to a line from `content/quotes.md` (`GrowthPoster.tsx`, drawn on a canvas).
- **Magnets:** a hand-drawn world map (`TravelMap.tsx`) with pins from `content/travel-map.md`; a postcard's `pin:` ties it to one.
- **Bean bag: cozy mode** (`CozyMode.tsx`): the plushies hop off, Chi sits down with a book, it rains (`setRain` in `src/mood/store.ts`, which blends over any mood) and the fairy lights come on. Don't toggle a light's `visible` for this: changing the number of lights recompiles every room material and freezes the view for a second.
- **Camera: photo mode** (`PhotoMode.tsx`, `src/play/PhotoShot.tsx`): the photo is made into a postcard with the room's stamp and the visitor's message, and downloaded. Nothing is uploaded.
- **Meadow flowers** (`src/meadow/flowerPicking.ts`): a click on a blossom puts it in the vase on the cart (`Vase.tsx`, up to `VASE_HOLDS`).
- **Five ladybugs** (`Ladybugs.tsx`): finding all of them opens Chi's note. **Plushies** squish and sparkle. **Social cubes** open their link in a new tab, or say it's missing.
- **Styles** are in `src/ui/panels/panels.css`. It loads before `styles.css`, so overriding `.info-panel` there needs a more specific selector (`.info-panel.map-panel`).

## Music and sound (Phase 6, built)
Everything is original: no recordings, samples or downloads (`public/audio/CREDITS.md`).
- **Music:** four pieces, written as notes in `scripts/music/scores.mjs` and synthesized by `synth.mjs` (felt piano, music box, strings, reverb). `node scripts/music/build.mjs` renders them to `public/audio/music/*.aac` (about 20 s; encodes with the installed Chrome; `--wav folder` also keeps WAVs). Day, Dawn and Night have their own; Night is the Day waltz on a music box; `reading` plays in cozy mode.
- **Swapping a track:** put the file in `public/audio/music/`, change its name in `src/config/music.ts`, and add its source and licence to the credits.
- **`src/audio/engine.ts`:** one AudioContext, prepared silently behind the loading screen (`onPrepare`: opening the audio device and making the noises takes about a second) and started at the visitor's first click or key press (browsers block sound before that; `onStart`). Music, outdoors and click sounds are separate channels. It sleeps when sound is off or the tab is hidden.
- **`music.ts`:** two players cross-fade (about 2.6 s). A piece rests 7 s before it repeats. A file is fetched only when its turn comes.
- **`ambience.ts`:** wind, birds (day and dawn), crickets and frogs (night), the pond, and cozy mode's rain, all made live. They are heard from their places and go softer and duller indoors. `SoundScape.tsx` steps it from the camera.
- **`sfx.ts`:** the click sounds: `playSound(id)`. `CLICK_SOUND` in `Interactions.tsx` maps an object's action to its sound (default a soft pop). Every page button taps, except inside `[data-quiet]`.
- **Speaker button** (`src/ui/SoundButton.tsx`): on/off and two volumes, saved as `chi-room:sound`.

## Deploying (Vercel, ready but not launched yet)
- `vercel.json` sets the framework, the functions' time limits, and `includeFiles` for `content/about-chi.md`, which the chat reads at runtime. A new file read by a server function must be added there.
- Relative imports in `api/` and `server/` need a `.js` ending (`'../server/chat.js'`): Vercel compiles each file separately and Node looks for that exact name. The dev server doesn't catch a missing one. TypeScript 7 is fine: Vercel runs the project's own `tsc`.
- Settings to add in the Vercel project: `GEMINI_API_KEY`, `RESEND_API_KEY`, `MAIL_TO`, and optionally the others in `.env.example`.
- Link preview: the tags in `index.html`, `public/link-preview.jpg` (1200×630, a view of the site) and the icons `favicon.svg` and `apple-touch-icon.png`. `vite.config.ts` fills `%SITE_URL%` with Vercel's main domain, or `SITE_URL` elsewhere.

## Content Chi will add
`content/` holds `about-chi.md`, the postcard stories, book reviews, project write-ups, tour lines, arrival bubbles, quotes, travel map, photo stamp, ladybug note and social links (`content/README.md` lists what goes where). Never invent facts about Chi: if content is missing, use a clearly marked placeholder and ask.

## Meadow (Phase 1, built)
- Low-poly style: flat-shaded terrain with per-face colours, instanced grass tufts and five-sided blossoms, faceted pond water, low-poly clouds and mountains. Code lives in `src/meadow/`.
- `src/meadow/field.ts` defines the meadow's shape (heights, pond, path, room footprint). `src/meadow/terrainGrid.ts` → `surfaceY(x, z)` gives the height of the actual faceted ground: use it to place anything on the meadow, including the avatar's click-to-walk targets.
- Wind sway and drifting cloud shadows come from one shader patch (`meadowShader.ts`) with a shared clock.
- **The shadow map is static** (`gl.shadowMap.autoUpdate = false`). Anything that moves a shadow caster (the sliding walls, the avatar) must set `gl.shadowMap.needsUpdate = true` while it moves.
- The orbit camera zooms toward the cursor down to 0.3 m; `CameraComfort` in `Experience.tsx` shrinks the near plane as it gets close, keeps the orbit point above the floor, and lets the camera tilt up to 30° above horizontal while never dipping below the floor or the meadow. W/A/S/D and the arrow keys slide the camera and its orbit point up, down, left and right (`src/scene/KeyboardMove.tsx`; Shift goes faster). Graphics presets are in `src/config/quality.ts`. "Low" is the default on phones and is toggled from the bottom-right button.

## Lighting (Phase 2, built)
- **Mood:** `src/mood/` holds the moods (`moods.ts`: every colour and strength per mood), the store (`store.ts`: `mood.current` is the blended state, `mood.changing` flags fade frames) and `MoodDriver` (local time, re-checked every 30 s, 2 s cross-fade). `pinMood()` (the time switch, or `?mood=morning|dawn|night` in the URL) picks a mood by hand. Anything static (shadow maps, the reflection cube) redraws only while `mood.changing`.
- **Sun:** it stands behind the back wall and enters only through the window (left of it in the Morning, right at Dawn). Its patch is drawn live by the shadow-mapped directional light. Room reflections use a sun-less sky cube (`MoodEnvironment` in `Lighting.tsx`), so the sun disc never shows in the room.
- **Room material patch** (`src/scene/roomMaterials.ts`, applied in `Room.tsx`): it turns the sky fill down inside the room (the room has no ceiling), scales the room's own soft light indoors by the mood's `indoorGain` (1.17 in Day, 1.15 at Night, 1 at Dawn), adds the per-mood indoor fill (`indoorFill` in `moods.ts`: bright in Day and Dawn, dim at Night) to baked and live-lit surfaces alike, mixes the two mood lightmaps, and adds the lamp-shade glow regions. A material shared by meshes that need different patches is cloned per patch.
- **Lightmaps** hold soft light only: sky light plus every bounce, with the direct sun subtracted. Only large, simple surfaces have them (floor, plinth, walls, window trim, poster boards, bed, chest, bookshelf). The decimated scan-style furniture shatters into tiny UV charts that bake into blotches. The rugs read a top-down floor-light map. Small, dense objects and the whole cottage exterior (`EXTERIOR` in `scripts/lightmap-uv.mjs`; the front wall and roof files have no atlas) stay live-lit. To rebuild:
  1. `node scripts/lightmap-uv.mjs` adds TEXCOORD_1 to the originals and writes `source-models/uv2/`.
  2. `bash scripts/compress.sh` writes `public/models/`, keeping TEXCOORD_1 (the front wall and roof come straight from `source-models/`).
  3. `"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P scripts/bake/bake_lightmaps.py` writes `public/lightmaps/` (about 15 min on the laptop GPU; `--samples 32 --res-scale 0.25` gives a quick preview). Tune overall brightness with `exposure` in `public/lightmaps/manifest.json`, no re-bake needed.
  The site falls back to live lighting if the manifest or any image is missing.
- **Night** (`NightLights.tsx`): floor uplight and green lamp are point lights with static 512 shadow maps (high quality only). The reading head is a spot light aimed at the butterfly poster. The tulip lamp is a small point light, and the wall light is a RectAreaLight parented to `Wall_Left`, as is the door lantern's small warm point light (its glass, `Wall_Left_LanternGlass`, glows too). Lights are hidden by day.
- **Outside at night:** the cottage's fake windows (`*_FakeGlass`) glow warm as if lit inside, and a soft warm ambient glow surrounds the cottage (`src/scene/cottageGlow.ts`): an indirect-light term, strongest at the foot of the walls and fading over about 2 m, plus a wash over the roof and chimney (brightest along the eaves, half as bright at the ridge), added in the shaders of the meadow (`meadowShader.ts`), the stone base (`Plinth.tsx`) and the cottage's outside faces (the room patch, outdoor fragments only). It is not real lights, so it never leaks into the room and adds no light count. Colour and strengths (ground, roof): `COTTAGE_GLOW` in `NightLights.tsx`.
- **Colour wheel** (`src/ui/ColourWheel.tsx`): at night only, a round light-bulb button in the top-right corner (or clicking one of the three heads, via invisible hit proxies) opens it. One colour sets all three lamps at once (`setAllLampColours`). Colours are saved in localStorage (`chi-room:lamp-colours`), and Warm white resets them. A five-step Brightness slider under the wheel (`BRIGHTNESS_STEPS` in `lamps.ts`: ×0.4, 0.7, 1, 1.35, 1.75; saved as `chi-room:lamp-brightness`) scales the three lamps, the night fill and, more gently (square root), their shade glow. At night the room's soft fill takes on the lamps' averaged colour (`NIGHT_LAMP_FILL` in `Room.tsx`) in place of the dim lavender `indoorFill`.
- **Fairy lights** (`FairyLights.tsx`): seeded instanced bulbs sampled on the garlands, the ivy and the flower string, plus a line along the bookshelf frame. Bulbs on a wall are children of that wall, so they slide with it. They twinkle via instance colours with bloom, plus one shared soft point light by the bookshelf (the one by the back-wall rose garland made a hot spot on the wall and was removed). **Fireflies** are in `src/meadow/Fireflies.tsx`.
