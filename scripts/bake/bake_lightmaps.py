"""
Bake the room's Morning, Dawn and Night lightmaps in Blender Cycles.

Run from the project folder (Blender 4.2+ / 5.x):

    blender -b -P scripts/bake/bake_lightmaps.py -- [options]

Options (all optional):
    --src DIR         models with lightmap UVs (default: source-models/uv2, made by scripts/lightmap-uv.mjs)
    --out DIR         where the images and manifest go (default: public/lightmaps)
    --moods LIST      comma list of morning,dawn,night (default: all three)
    --atlases LIST    comma list of floor_backwall,wall_left,wall_right,furniture,floorlight (default: all)
    --samples N       Cycles samples per texel (default: 128)
    --res-scale F     multiply every atlas resolution, e.g. 0.5 for a quick test (default: 1)
    --no-ceiling      bake without the hidden ceiling (sky light then pours in from above)
    --cpu             don't try the GPU

What it does:
  * imports the four room GLBs with BOTH side walls up;
  * adds a hidden ceiling (bake only), a green meadow ground and the stone base,
    so light bounces like it does in the site;
  * lights each mood with a sun (moon at night) and a sky colour. The sun stands
    behind the back wall, so inside the room sunlight only comes in through the
    window: left of the window in the Morning, right of it at Dawn;
  * bakes the soft light only (no surface colour): sky light plus everything
    that bounces, including the sun patch's glow around the room. The direct
    sunlight itself is left out (baked separately and subtracted), because the
    site draws it live with a shadow map, so walls and small objects share
    the same crisp window patch;
  * one atlas per room file (second UV set, only on large simple surfaces;
    see scripts/lightmap-uv.mjs), plus a top-down "floorlight" map for the rugs;
  * smooths sampling noise with a small blur inside each UV chart;
  * writes 8-bit sRGB-encoded WebP images and public/lightmaps/manifest.json.
    In three.js: light = texel * scale.
"""

import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

# ----------------------------------------------------------------- options

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def opt(name, default=None, flag=False):
    if flag:
        return name in argv
    if name in argv:
        return argv[argv.index(name) + 1]
    return default


ROOT = os.getcwd()
SRC = os.path.join(ROOT, opt("--src", "source-models/uv2"))
OUT = os.path.join(ROOT, opt("--out", "public/lightmaps"))
MOODS = opt("--moods", "morning,dawn,night").split(",")
ATLASES = opt("--atlases", "floor_backwall,wall_left,wall_right,furniture,floorlight").split(",")
SAMPLES = int(opt("--samples", "128"))
DIRECT_SAMPLES = 24  # the direct-sun pass that is subtracted is nearly noise-free
RES_SCALE = float(opt("--res-scale", "1"))
CEILING = not opt("--no-ceiling", flag=True)
USE_GPU = not opt("--cpu", flag=True)

FILES = {  # atlas name -> (file, atlas size). Sizes match scripts/lightmap-uv.mjs
    "floor_backwall": ("room_floor_backwall.glb", 1024),
    "wall_left": ("room_wall_left.glb", 512),
    "wall_right": ("room_wall_right.glb", 512),
    "furniture": ("room_furniture.glb", 1024),
}
FLOORLIGHT_SIZE = (256, 426)  # top-down map of the 2.7 m x 4.5 m floor
INTERIOR = {"x": (-1.35, 1.35), "z": (-2.25, 2.25), "height": 3.1}
GROUND_Y = -0.46

# Light per mood. Directions are *toward* the sun/moon in the site's coordinates
# (metres, +Y up, room open toward +Z), the same as src/mood/moods.ts.
# Strengths are the site's live intensities x STRENGTH_PER_THREE, so the bake
# and the live meadow light match; THREE_PER_BAKE converts back (incl. pi).
STRENGTH_PER_THREE = 1.48
THREE_PER_BAKE = math.pi / STRENGTH_PER_THREE
MOOD_LIGHT = {
    "morning": {"dir": (-0.55, 0.52, -0.85), "sun": (1.0, 0.97, 0.92), "sun_i": 2.7,
                "sky": (0.78, 0.86, 1.0), "sky_i": 0.9},
    "dawn": {"dir": (0.72, 0.30, -0.75), "sun": (1.0, 0.62, 0.38), "sun_i": 2.5,
             "sky": (1.0, 0.70, 0.62), "sky_i": 0.6},
    "night": {"dir": (-0.45, 0.62, -0.65), "sun": (0.55, 0.65, 1.0), "sun_i": 0.4,
              "sky": (0.10, 0.15, 0.32), "sky_i": 0.25},
}


def to_blender(v):
    """glTF (x, y-up, z) -> Blender (x, y, z-up)."""
    x, y, z = v
    return Vector((x, -z, y))


def log(*a):
    print("[bake]", *a, flush=True)


# ----------------------------------------------------------------- scene

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def setup_cycles():
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = SAMPLES
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 4
    scene.cycles.glossy_bounces = 1
    scene.cycles.transparent_max_bounces = 16
    scene.render.bake.margin = 8
    scene.render.bake.margin_type = "EXTEND"
    scene.cycles.device = "CPU"
    if USE_GPU:
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
                try:
                    prefs.compute_device_type = kind
                except TypeError:
                    continue
                prefs.get_devices()
                gpus = [d for d in prefs.devices if d.type != "CPU"]
                if gpus:
                    for d in prefs.devices:
                        d.use = d.type != "CPU"
                    scene.cycles.device = "GPU"
                    log("GPU:", kind, ", ".join(d.name for d in gpus))
                    break
        except Exception as e:  # noqa: BLE001
            log("GPU setup failed, using CPU:", e)
    if scene.cycles.device == "CPU":
        log("device: CPU")


def import_room():
    """Import each file; return {atlas: [mesh objects]}."""
    groups = {}
    for atlas, (fname, _) in FILES.items():
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, fname))
        groups[atlas] = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
        log(f"imported {fname}: {len(groups[atlas])} meshes")
    # lamps, screens and fairy lights are live in the site: no emission in the bake
    for mat in bpy.data.materials:
        if not mat.use_nodes:
            continue
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED" and "Emission Strength" in n.inputs:
                n.inputs["Emission Strength"].default_value = 0.0
            if n.type == "EMISSION":
                n.inputs["Strength"].default_value = 0.0
    return groups


def flat_material(name, rgb, roughness=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def add_box(name, x0, x1, y0, y1, z0, z1, mat):
    """Axis-aligned box in Blender coordinates."""
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    o.name = name
    o.location = ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
    o.scale = (x1 - x0, y1 - y0, z1 - z0)
    o.data.materials.append(mat)
    return o


def add_surroundings():
    # meadow ground (bounces green light) and the stone base under the room
    grass = flat_material("Bake_Grass", (0.17, 0.22, 0.12))  # muted, so walls don't turn olive
    stone = flat_material("Bake_Stone", (0.55, 0.50, 0.40))
    add_box("Bake_Ground", -150, 150, -150, 150, GROUND_Y - 1, GROUND_Y, grass)
    add_box("Bake_Base", -1.86, 1.86, -2.62, 2.76, GROUND_Y - 0.35, -0.30, stone)
    if CEILING:
        # a hidden ceiling, so daylight enters through the window (and the open front), not from above
        ceil = flat_material("Bake_Ceiling", (0.8, 0.78, 0.74))
        add_box("Bake_Ceiling", -1.55, 1.55, -2.45, 2.45, 3.17, 3.25, ceil)


def set_mood(name):
    m = MOOD_LIGHT[name]
    for o in [o for o in bpy.data.objects if o.name.startswith("Bake_Sun")]:
        bpy.data.objects.remove(o, do_unlink=True)
    sun_data = bpy.data.lights.new("Bake_Sun", type="SUN")
    sun_data.energy = m["sun_i"] * STRENGTH_PER_THREE
    sun_data.color = m["sun"]
    sun_data.angle = math.radians(1.2)  # slightly soft shadow edges
    sun = bpy.data.objects.new("Bake_Sun", sun_data)
    bpy.context.scene.collection.objects.link(sun)
    toward = to_blender(m["dir"]).normalized()
    sun.rotation_euler = (-toward).to_track_quat("-Z", "Y").to_euler()

    world = bpy.context.scene.world or bpy.data.worlds.new("Bake_World")
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background") or world.node_tree.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (*m["sky"], 1)
    bg.inputs["Strength"].default_value = m["sky_i"] * STRENGTH_PER_THREE
    out = world.node_tree.nodes.get("World Output") or world.node_tree.nodes.new("ShaderNodeOutputWorld")
    world.node_tree.links.new(bg.outputs["Background"], out.inputs["Surface"])


# ----------------------------------------------------------------- baking

def is_glass(o):
    for slot in o.material_slots:
        m = slot.material
        if m and m.use_nodes:
            b = m.node_tree.nodes.get("Principled BSDF")
            if b and not b.inputs["Alpha"].is_linked and b.inputs["Alpha"].default_value < 0.5:
                return True
    return False


def prepare_targets(objs, image, uv_index):
    """Point every material of these objects at `image` (active image node) and select them."""
    bpy.ops.object.select_all(action="DESELECT")
    added = []
    targets = []
    for o in objs:
        if len(o.data.uv_layers) <= uv_index or not o.material_slots:
            continue
        o.data.uv_layers.active_index = uv_index  # bake into the lightmap UVs; materials keep using UV 0
        for slot in o.material_slots:
            m = slot.material
            if not m:
                continue
            m.use_nodes = True
            node = m.node_tree.nodes.new("ShaderNodeTexImage")
            node.image = image
            node.name = "Bake_Target"
            m.node_tree.nodes.active = node
            added.append((m, node))
        o.select_set(True)
        targets.append(o)
    if targets:
        bpy.context.view_layer.objects.active = targets[0]
    return targets, added


def cleanup_targets(added):
    for m, node in added:
        m.node_tree.nodes.remove(node)


def bake_pixels(name, w, h, objs, uv_index, passes, samples):
    """Bake DIFFUSE light (no colour) into a float image; returns (h, w, 4) pixels or None."""
    img = bpy.data.images.new(name, w, h, alpha=True, float_buffer=True)
    img.generated_color = (0, 0, 0, 0)
    targets, added = prepare_targets(objs, img, uv_index)
    if not targets:
        bpy.data.images.remove(img)
        return None
    bpy.context.scene.cycles.samples = samples
    t0 = time.time()
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes, use_clear=True,
                        margin=8, margin_type="EXTEND", target="IMAGE_TEXTURES")
    log(f"  {name}: {len(targets)} objects, {w}x{h}, {samples} samples, {time.time() - t0:.0f} s")
    cleanup_targets(added)
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)


def set_world_strength(value):
    bg = bpy.context.scene.world.node_tree.nodes.get("Background")
    old = bg.inputs["Strength"].default_value
    bg.inputs["Strength"].default_value = value
    return old


def bake_soft_light(name, w, h, objs, uv_index):
    """Everything except the sun's direct light: (full light) - (direct sun only)."""
    full = bake_pixels(name, w, h, objs, uv_index, {"DIRECT", "INDIRECT"}, SAMPLES)
    if full is None:
        return None
    old = set_world_strength(0.0)
    sun = bake_pixels(name + "_sun", w, h, objs, uv_index, {"DIRECT"}, DIRECT_SAMPLES)
    set_world_strength(old)
    full[:, :, :3] = np.maximum(full[:, :, :3] - sun[:, :, :3], 0.0)
    return full


def chart_blur(px, radius=2):
    """Small Gaussian blur that only averages covered texels (charts are 4 texels apart)."""
    w1 = np.array([1, 4, 6, 4, 1], dtype=np.float32) if radius == 2 else np.array([1, 2, 1], dtype=np.float32)
    mask = (px[:, :, 3] > 0.5).astype(np.float32)
    rgb = px[:, :, :3] * mask[:, :, None]

    def blur(a):
        r = len(w1) // 2
        for axis in (0, 1):
            pad = [(0, 0)] * a.ndim
            pad[axis] = (r, r)
            ap = np.pad(a, pad, mode="edge")
            a = sum(w1[i] * np.take(ap, range(i, i + a.shape[axis]), axis=axis) for i in range(len(w1)))
        return a

    num = blur(rgb)
    den = blur(mask)[:, :, None]
    out = px.copy()
    out[:, :, :3] = np.where(den > 1e-6, num / np.maximum(den, 1e-6), px[:, :, :3])
    return out


def srgb_encode(x):
    return np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(np.maximum(x, 1e-8), 1 / 2.4) - 0.055)


def save_lightmap(px, path):
    """8-bit sRGB WebP of light/scale; returns scale (the site multiplies texels by it)."""
    h, w = px.shape[:2]
    rgb = px[:, :, :3]
    covered = px[:, :, 3] > 0.5
    peak = rgb.max(axis=2)[covered] if covered.any() else rgb.max(axis=2).ravel()
    scale = float(max(np.percentile(peak, 99.7), 1e-4)) if peak.size else 1.0
    enc = srgb_encode(np.clip(rgb / scale, 0, 1))
    out = bpy.data.images.new(os.path.basename(path), w, h, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    data = np.concatenate([enc, np.ones((h, w, 1), dtype=np.float32)], axis=2)
    out.pixels.foreach_set(data.astype(np.float32).ravel())
    out.file_format = "WEBP"
    out.filepath_raw = path
    out.save(filepath=path, quality=92)
    bpy.data.images.remove(out)
    return scale


def floorlight_plane():
    """A plane just above the rugs covering the room floor, UVs 0..1 over x and (Blender) y."""
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.active_object
    o.name = "Bake_FloorLight"
    x0, x1 = INTERIOR["x"]
    z0, z1 = INTERIOR["z"]
    o.location = ((x0 + x1) / 2, 0, 0.055)
    o.scale = (x1 - x0, z1 - z0, 1)
    o.data.materials.append(flat_material("Bake_FloorLightMat", (0.8, 0.8, 0.8)))
    return o


# ----------------------------------------------------------------- main

def main():
    os.makedirs(OUT, exist_ok=True)
    manifest_path = os.path.join(OUT, "manifest.json")
    manifest = {"version": 1, "exposure": 1.0, "moods": {}}
    if os.path.exists(manifest_path):
        with open(manifest_path, encoding="utf8") as f:
            manifest.update(json.load(f))

    reset()
    setup_cycles()
    groups = import_room()
    add_surroundings()
    rugs = [o for g in groups.values() for o in g if o.name.startswith(("Rug", "WavyRug"))]

    t_all = time.time()
    for mood in MOODS:
        log(f"== {mood}")
        set_mood(mood)
        entries = manifest["moods"].setdefault(mood, {})
        for atlas in ATLASES:
            if atlas == "floorlight":
                plane = floorlight_plane()
                for r in rugs:
                    r.hide_render = True
                w, h = (round(s * RES_SCALE) for s in FLOORLIGHT_SIZE)
                px = bake_soft_light(f"{mood}_floorlight", w, h, [plane], 0)
                bpy.data.objects.remove(plane, do_unlink=True)
                for r in rugs:
                    r.hide_render = False
            else:
                size = round(FILES[atlas][1] * RES_SCALE)
                objs = [o for o in groups[atlas] if o not in rugs and not is_glass(o)]
                px = bake_soft_light(f"{mood}_{atlas}", size, size, objs, 1)
            if px is None:
                log(f"  {mood}_{atlas}: nothing to bake")
                continue
            fname = f"{mood}_{atlas}.webp"
            scale = save_lightmap(chart_blur(px), os.path.join(OUT, fname))
            entries[atlas] = {"file": fname, "scale": round(scale * THREE_PER_BAKE, 5)}
            with open(manifest_path, "w", encoding="utf8") as f:
                json.dump(manifest, f, indent=2)
    log(f"done in {(time.time() - t_all) / 60:.1f} min -> {manifest_path}")


main()
