> Exported from the Claude Doc "3D room: next steps plan" (https://claude.ai/artifact/RXbfSZLq4YvtFDAxniqRbg) on 2026-12-20. The doc is the living version; this copy is for Claude Code.

# 3D room: next steps plan

2026-12-20 · Chi

## Overview

All the room’s objects are now modelled and placed, in 4 GLBs: floor + back wall, left wall, right wall, and furniture. That includes the lion on the bed, the social cubes on the desk and the lace curtain. The next work runs in six phases: build the world around the room, light it, add the basic click-and-camera layer, bring in your avatar, wire up each object’s interaction, then add music and sound. Each phase leaves the site working, so you can publish after any of them.

1. **Surroundings** — a painted flower meadow, pond, path, sky and drifting clouds, inspired by (not copied from) the Ghibli meadow look.
2. **Lighting** — baked Morning and Dawn (sunset) light coming in only through the window; Night lit live by the room’s lamps. The mood follows the visitor’s local time.
3. **Interaction basics** — the app shell: camera, cottage cutaway, hover glow, click-to-grow, pop-up panels.
4. **Avatar** — your model and animations, a guided tour, and a chat powered by Gemini.
5. **Object stories** — postcards, lion sudoku, monitor, bookshelf, closet, and more.
6. **Sound** — gentle original music, ambience that changes with time of day, and click sounds.

Phases 1–3 can be built now with what exists. Phase 4 waits on your avatar files; Phase 5 waits mostly on your writing (book reviews, postcard stories, work samples).

## Phase 1: flower-meadow surroundings

The room sits on a gently rolling hillside of bright grass and wildflowers, with a small pond, a dirt path, low hills and soft painted clouds. It borrows the *feel* of your reference (saturated greens, flower drifts in pink, yellow and white, big cloud shadows) without copying the film’s scene, house or mountains.

**What gets built**

- **Ground:** a large terrain mesh (about 60 × 60 m) that rises into hills behind the room, with a painted grass colour map so distant areas still look lush.
- **Grass and flowers:** tens of thousands of grass blades and flower heads drawn as GPU instances in a wind-sway shader. They are densest near the room and thin out with distance, in clusters of pink, yellow, white, red and lilac.
- **Water:** a small pond near the room with a calm, sky-reflecting surface, plus a stone edge.
- **Path:** a worn dirt path leading up to the room’s open front.
- **Sky:** a painted gradient sky dome with soft volumetric-looking clouds (layered cards) and slow-moving cloud shadows across the meadow.
- **Plinth:** a stone or grassy base under the room so it reads as a little diorama in the field.

**Style tools:** a light painterly post-process (slight colour lift, soft bloom, gentle edge softening) so the meadow and room feel like one illustration.

**Performance:** instancing, distance-based thinning and a cap on grass density on phones keep it at 60 fps on a laptop.

**Who:** Claude Code builds all of this in three.js. No Blender work is needed from you, unless you later want hand-sculpted hills.

## Phase 2: lighting

Three moods, chosen automatically by the visitor’s local time: **Morning** and **Dawn** (sunset) are baked in Blender, with sunlight entering the room only through the window; **Night** is lit live in three.js by the room’s lamps, which switch on by themselves after dark.

| Mood | Local time (adjustable) | How it’s made | What it looks like |
|---|---|---|---|
| Morning | About 6 am to 4 pm | Baked lightmaps (Blender Cycles) | Bright, slightly cool sun coming in from the left side of the window; soft bounce light; clear sky over the meadow |
| Dawn (sunset) | About 4 pm to 7 pm | Baked lightmaps (Blender Cycles) | Low, warm golden-pink sun coming in from the right side of the window; long shadows across the floor; peach sky and pink-lit clouds |
| Night | About 7 pm to 6 am | Live three.js lights + a dim baked base | Dark blue sky with stars and fireflies; every lamp on, in warm pools of light; fairy lights twinkling on the garlands and bookshelf; glow from the monitor and laptop screens |

**How the bake works**

1. A Blender Python script imports the four room GLBs with **both side walls up**, gives every object a second UV layout for its lightmap, and sets up the sun and sky for each mood.
2. The only sunlight reaching the inside comes through the window. The sun sits to the left of the window in the Morning bake and moves to the right of it for Dawn, so the patch of light on the floor travels across the room over the day.
3. Cycles bakes the light only (not the textures) into lightmap images, one atlas per group of objects.
4. three.js loads both lightmap sets and cross-fades between them when the local time crosses into the next mood, over about 2 seconds.
5. Lightmaps are compressed (KTX2) so both moods together add roughly 5–10 MB.

**Night lighting:** each lamp becomes a warm point or spot light in three.js, and all of them turn on automatically at night. Only 1–2 lights cast real-time shadows, to stay fast, and the screens and lamp shades glow with a light bloom effect.

- **Colour-changing lights (3):** the two heads of the floor lamp next to the desk, and the green table lamp on the bedside cart. They start in a default warm white; clicking one opens a small colour wheel so visitors can change it.
- **Fairy-light glow:** tiny bulbs that twinkle softly in the same dim warm yellow-white are added along the two rose garlands, the ivy garland around the butterfly poster, the flower fairy lights on the left wall and the fairy lights on the bookshelf. They’re drawn as glowing dots plus a few shared soft lights, so dozens of bulbs stay cheap to render.

**When a wall slides down:** the interior bake is done with both side walls up and the roof and front wall hidden, so the room keeps its “lit through the window” look even when a wall is lowered. The lowered wall’s baked shadow stays on the floor, which reads as natural indoor light.

**Who:** Claude Code writes the Blender script and the three.js mood system. You run the script in Blender on your computer, since baking needs Blender and ideally a GPU. Claude Code can also run it for you if Blender is installed where it works.

## Phase 3: interaction basics

This is the app skeleton every later feature plugs into. Build it before the avatar so each object interaction is just a small add-on.

- **Camera:** orbit all the way around the cottage when zoomed out, with limits (no going under the floor or through the meadow), smooth zoom, and a “focus” move that glides the camera to face an object when it’s clicked. Once inside the 5 m cutaway range, keep the camera on the open (+Z) side of the room so it never sits behind the back wall.
- **Cottage cutaway:** from the meadow the room is a closed sandstone cottage with a mossy roof, a chimney, and a fake door and windows. When the camera comes within about 5 m of the room, the roof lifts away, the front wall slides down, and the side wall on the camera's side slides down too, with everything hung on it. They come back past about 5.5 m. The fake door can be a click target that glides the camera inside.
- **Chimney smoke (optional):** a few soft particle puffs from the chimney top, a cozy touch for evening and night.
- **Hover and click feedback:** hovering an interactive object gives it a soft outline glow and a pointer cursor. Clicking makes it grow to about 108% and spring back over about 0.3 s, then opens its panel.
- **Pop-up panels:** one reusable side panel (title, picture, text, buttons) in a style that matches the room: cream paper, rounded corners, a hand-drawn feel.
- **Interactive object list:** one config file maps each object name in the GLBs (for example `Bookshelf_Mesh`, `Monitor_MonitorScreen`) to what happens on click, so adding an interaction is one entry.
- **Phone support:** tap instead of hover, a bottom sheet instead of a side panel, and lighter grass on small screens.
- **Loading screen:** a small animated scene (petals or a butterfly) with a progress bar while the models load (about 40 MB today, roughly 10–15 MB once compressed).

**Tech choice:** Vite + three.js, with React Three Fiber if you want to build UI panels in React, or plain three.js if you prefer simpler code. Claude Code can set up either. React Three Fiber is the easier road for lots of panels.

## Phase 4: avatar, tour and chat

Your avatar greets visitors, gives a guided tour, and then becomes the way to chat with an AI version of you.

**What to send Claude Code**

- One rigged GLB of the avatar, 1.67 m tall, facing +Z, standing at the origin, ideally under 30k triangles and 5 MB.
- Animations as separate clips in that GLB (or one GLB per clip on the same skeleton). Mixamo works well for auto-rigging and stock moves.

**Animations to send** — all on the same skeleton, named exactly as below. Loops should start and end on the same pose; one-shots should start and end close to `idle` so they blend smoothly. Make the first group first; the site works with just those.

*Needed first (core movement and chat)*

| Clip name | Loop? | When it plays |
|---|---|---|
| `idle` | Loop | Standing and breathing, the default |
| `walk` | Loop | Moving between tour stops and to a spot the visitor clicks nearby |
| `run` | Loop | Going to a clicked spot far away, out in the meadow |
| `wave` | One-shot | Greeting on arrival and saying goodbye |
| `talk` | Loop | Gesturing while a chat reply or speech bubble appears |
| `think` | Loop | Hand on chin while the AI is writing a reply |
| `point` | One-shot | Pointing at an object during the tour |

*Object and fun actions (can come later)*

| Clip name | Loop? | When it plays |
|---|---|---|
| `sit_chair` | Loop | Sitting at the desk (monitor clicked) |
| `type` | Loop | Typing at the laptop while seated |
| `sit_beanbag` | Loop | Lounging on the bean bag in cozy mode |
| `read` | Loop | Holding and reading a book (bookshelf, cozy mode) |
| `take_photo` | One-shot | Raising a camera to her face (camera on the bookshelf clicked) |
| `celebrate` | One-shot | A happy hop or fist pump when a sudoku, puzzle or the ladybug hunt is finished |
| `stretch` | One-shot | Random action on arriving at a clicked spot |
| `look_around` | One-shot | Random action on arriving: shades her eyes and looks out |
| `twirl` | One-shot | Random action on arriving; also used when changing outfits |
| `thumbs_up` | One-shot | Random action on arriving (“Ready to help!”) |

**Guided tour:** a “Take the tour” button starts a scripted walk. The avatar walks to each stop (window, bed and lion, desk, bookshelf, postcards, bean bag), points, and a speech bubble shows 1–2 lines you write. The camera follows, there are Next and Skip buttons, and the tour ends with “Click me if you want to chat!”.

**Click to walk:** clicking any spot on the floor or out in the meadow sends the avatar there. She walks to nearby spots and runs to far ones, steering around furniture. When she arrives she plays one random action (`stretch`, `look_around`, `twirl` or `thumbs_up`) with a random speech bubble such as “Here!”, “Ready to help!” or “What a nice day!”. You can write the full list of bubble lines.

**Chat with Gemini:** clicking the avatar glides the camera to face it, and a chat box slides in on the side.

- The Gemini API key must live on a small server function (for example a Cloudflare Worker or Vercel function), never in the website code, or anyone could copy it and run up your bill.
- That function adds a system prompt built from an “About Chi” file you write (studies, FlexPilot, interests, favourite books, travels), plus rules: stay friendly, don’t invent facts about you, and say “I’m not sure, ask Chi directly” when unsure.
- Basic protections: a per-visitor rate limit and a monthly spending cap in Google’s console.
- The chat panel should say it’s an AI version of you, so visitors know they aren’t talking to you live.
- Replies stream in word by word while the avatar plays `talk`.

**Who:** you make the avatar and animations and write the About Chi file. Claude Code builds the walking, tour, camera, chat UI and server function, and helps you write the system prompt.

## Phase 5: object interactions from your list

Each object opens its own experience. The table lists what happens and what you need to provide; Claude Code builds the rest.

| Click | What happens | You provide |
|---|---|---|
| Postcards | The card lifts off the wall and enlarges to fill the visitor’s screen, then flips over to show where you got it and a short story. It then offers a fun fact or a mini-puzzle (a 9- or 16-piece jigsaw of that postcard) | For each card: place, when you were there, 1–2 lines, a fun fact |
| Lion (on the bed) | Opens a killer sudoku in a paper-style panel, with notes mode, checking, a timer and an easy/medium/hard choice. Puzzles are generated with one guaranteed solution | Nothing beyond your difficulty preferences |
| Monitor | The camera zooms into the screen and your work appears on it as a real, scrollable page (projects, FlexPilot, investment club, resume), with a button to open it full screen | Project titles, short write-ups, images, links |
| Bookshelf | The shelf fills the view and each book spine is clickable. A review card shows the cover, your star rating, a few lines and a favourite quote | Your list of books with ratings and reviews |
| Camera (top of the bookshelf) | Opens photo mode: visitors frame a shot of the room with a viewfinder overlay, take the picture, and it comes out as a postcard with your room’s stamp and a short message they can type, ready to download | A stamp design or room name for the postcard |
| Social cubes | Each cube on the desk’s top shelf opens your profile on that site (Instagram, TikTok, LinkedIn, YouTube) in a new tab | Your four profile links |
| Floor lamp heads, green lamp (night) | Opens a small colour wheel to change that light’s colour | Nothing |
| Clothing rack (later) | A closet panel with outfit cards; picking one changes the avatar’s outfit with a `twirl` | Outfit meshes on the same skeleton as the avatar |
| Avatar | Camera faces the avatar, chat box on the side (Phase 4) | The About Chi file |

**Games:** the lion sudoku and the postcard puzzles are the first two. More ideas are in the next section. All game progress can be saved in the visitor’s browser so they can come back to it.

## Phase 6: music and sound

Use original or properly licensed music in a gentle, whimsical, piano-and-strings style. The actual Ghibli soundtrack, and covers of it, are copyrighted and can’t be put on a public site without a licence.

**Where to get music**

**Music shortlist**

These match the mood and come with licences that allow use on a public website. Pixabay music is free for commercial and non-commercial use, and credit is optional ([Pixabay FAQ](https://pixabay.com/service/faq/)). I picked them from their titles and descriptions and couldn’t listen to them, so play each one before deciding.

| Slot | Track to audition | Where | Cost |
|---|---|---|---|
| Morning | “Cozy Morning Instrumental” and “Bird song Instrumental” by folk_acoustic_music (acoustic guitar and piano) | [Pixabay](https://pixabay.com/users/34397232) | Free |
| Dawn (sunset) | “Fantasy Craft Loop” by BackgroundMusicMaster (tagged fantasy, dreamy, children’s) | [Pixabay](https://pixabay.com/music/search/soft%20loop/) | Free |
| Night | “Stargazing” by VirtueXII (soft lo-fi) | [Pixabay](https://pixabay.com/users/virtuexii-42467110/) | Free |
| Cozy mode reading music | “Left in the Rain” and “Umbrella” by VirtueXII (cozy lo-fi) | [Pixabay](https://pixabay.com/users/virtuexii-42467110/) | Free |
| Upgrade option for the whole room | *Gentle Exploration*, a pack of hopeful solo-piano tracks made for cozy games, by composer Preston Peak | [itch.io](https://ppeak.itch.io/gentle-exploration) | From $4.50 |

If none of these feel right, the fallback is a short original theme commissioned from a student composer.

**Sound layers**

| Layer | Morning / Dawn | Night |
|---|---|---|
| Music | Light piano waltz | Slower music-box version |
| Reading music (cozy mode) | Soft piano and gentle rain | Same, a little quieter |
| Ambience | Birdsong, soft wind through the grass | Crickets, distant frogs by the pond |
| Click sounds | Soft pop on click, page flip (books), paper rustle (postcards), plush squeak, chair roll, sudoku pencil scratch | Same |

**How it works:** sound starts only after the visitor’s first click (browsers block autoplay), with a small speaker button for mute and volume. Room sounds are positional, so the pond is louder when the camera is near it. Music cross-fades when the mood changes. Free sound effects are available from libraries such as Freesound (check each file’s licence).

## More interaction ideas

These use objects already in the room, so most need only a little writing from you. Effort is Claude Code’s build time, roughly: Low is under an hour, Medium a few hours, High a day or more.

| Idea | Object | What happens | Effort |
|---|---|---|---|
| Butterflies take flight | Butterfly poster | A few butterflies flutter off the poster, loop the room and drift out the window | Medium |
| Quote of the day | “Struggle is part of growth” poster | The brain does a little lift and a new encouraging line appears | Low |
| Travel map | Magnets | A hand-drawn map pops up with pins for San Juan, Vietnam, New York, Hollywood and San Francisco, linked to the matching postcards | Medium |
| Plush reactions | Winkicorn, Puff Monster, lion, XO pillow | Squish-and-bounce on click with a squeak; the Winkicorn leaves a sparkle trail | Low |
| Cozy mode + reading music | Bean bag | The avatar sits, the camera lowers, lights dim, rain sounds start and a soft reading playlist plays | Medium |
| Flower picking | Meadow | Click flowers outside to pick them; your bouquet appears in a vase by the window | Medium |
| Hidden ladybugs | Whole room | Five tiny ladybugs are hidden around the room; finding all five unlocks a secret note from you | Low |
| Desk drawer surprise (later) | Desk | A drawer slides open to reveal a little keepsake and its story | Low |

(Create later)

## Who does what

You make the things only you can (your avatar, your words, your choices). Claude Code writes and runs the code.

| Phase | You | Claude Code |
|---|---|---|
| Setup | Create a GitHub repo, put the 4 room GLBs and the build scripts in it | Set up Vite + three.js, the loader, and a `CLAUDE.md` describing the room’s units and layout |
| 1. Meadow | Approve the look from screenshots | Terrain, grass and flowers, pond, path, sky, clouds, post-processing |
| 2. Lighting | Run the bake script in Blender | Write the bake script; build the local-time mood system, the night lamps and the colour wheel |
| 3. Interaction | Pick plain three.js or React Three Fiber | Camera, walls, hover and click, panels, phone layout, loading screen |
| 4. Avatar | Model and rig the avatar and make the animations listed in Phase 4 (core set first); write the About Chi file and the speech-bubble lines; get a Gemini API key | Avatar controller, click-to-walk with path-finding, tour, chat UI, server function for Gemini |
| 5. Objects | Write postcard stories, book reviews and project write-ups | Every panel, the sudoku, the puzzles, the monitor page |
| 6. Sound | Listen to the music shortlist and pick the tracks | Audio system, ambience, click sounds |

**Your to-do list to get started**

- [ ] Make a GitHub repo for the site and add the current room files
- [ ] Install Blender (4.x) for the lighting bake
- [ ] Make the avatar: model, then rig (Mixamo is fine), then the core clips first (`idle`, `walk`, `run`, `wave`, `talk`, `think`, `point`), then the rest of the Phase 4 list
- [ ] Write the About Chi file (one page: background, studies, FlexPilot, interests, fun facts, what not to share)
- [ ] Write the tour lines (1–2 per stop) and 8–10 random arrival bubbles (“Here!”, “Ready to help!”, “What a nice day!”…)
- [ ] List the postcards (place, when, a line or two, a fun fact)
- [ ] List your favourite books with ratings and a few lines each
- [ ] Write the secret note for the ladybug hunt
- [ ] Pick a room name or stamp design for photo-mode postcards
- [ ] Collect your Instagram, TikTok, LinkedIn and YouTube profile links for the cubes
- [ ] Listen to the music shortlist and pick tracks
- [ ] Create a Gemini API key and a small monthly spending cap

**How to run it in Claude Code:** open the repo in Claude Code and ask for one phase at a time, for example “Build Phase 1 from the plan: the flower meadow around the room.” Check the result in your browser, ask for changes, then commit before the next phase.

## Performance, hosting and open questions

With every item now in, the room files total about 40.6 MB (furniture 23.5 MB, floor and back wall 10.8 MB, left wall 3.9 MB, right wall 2.4 MB). Compressing them should bring that down to roughly 10–15 MB before the avatar, meadow and lightmaps are added.

- **Compression:** done: gltf-transform with meshopt geometry and WebP textures took the room from 41.7 MB to 17.2 MB with every object still separate and clickable. Lightmaps get the same treatment after the bake.
- **Loading:** the room loads first; the meadow’s far areas, music and the avatar stream in afterwards.
- **Hosting:** a free static host (Vercel, Netlify or Cloudflare Pages) for the site, with the Gemini server function on the same platform, plus a custom domain if you want one.
- **Target:** smooth on a recent laptop and usable on a phone, with a “low graphics” setting that turns off grass density, shadows and bloom.

**Decided**

- “Dawn” means sunset: a golden evening light.
- The mood follows the visitor’s local time: Morning about 6 am–4 pm, Dawn 4–7 pm, Night after 7 pm (times confirmed). A switch (Auto · Day · Dawn · Night) also lets visitors pick a mood; Auto follows the clock.
- Colour-changing lights: the floor lamp’s two heads and the green lamp on the bedside cart.
- Fairy-light glow (dim warm yellow-white) on both rose garlands, the ivy garland, the flower fairy lights, and along the frame of the bookshelf.
- The lion on the bed opens the killer sudoku; the camera on the bookshelf opens photo mode.
- Tech: Vite + React Three Fiber.
- First version: every idea on the list except the desk drawer surprise; the closet also comes later.
- Avatar height: 1.67 m.
- Visitors can send the avatar anywhere in the meadow.
- Cozy-mode rain plays only when the bean bag is clicked.

**Still open:** nothing blocking. Claude Code will ask if anything comes up while building.
