# Chi's Room: starter kit for Claude Code

1. Create an empty GitHub repo and copy everything in this folder into it.
2. Open the repo in Claude Code. `CLAUDE.md` is read automatically.
3. Ask for one phase at a time, for example: "Set up the project (Vite + React Three Fiber) and load the four room models from public/models." Then: "Build Phase 1 from docs/PLAN.md."
4. Keep `chi-room-source-models` (the uncompressed GLBs) outside the repo or in `source-models/` (git-ignored, or tracked with Git LFS). You need them for the Blender lighting bake.

Contents: `CLAUDE.md` (project rules and facts), `docs/PLAN.md` (the full plan), `scene-manifest.json` (every object's name, file and position, plus interactions, lights and fairy lights), `public/models/` (compressed room, 17 MB), `scripts/compress.sh`, `content/` (what you need to write), `previews/`.
