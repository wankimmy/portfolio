"""Build Frosty, the baby ice dragon, from scratch (model, rig, shape keys, textures, 25 clips).

    "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup \
        --python art/scripts/build_dragon.py [-- --preview | --poses | --no-renders | --v21 | --tris]

v3 (default): the body sculpt comes from tools/ref/frosty-hunyuan-raw-s21.glb through
dragon_v3_sculpt.py (owner decision 2026-12-06; see art/manifest/provenance.md), with procedural
v2 eyes, v2.1 wings, tail, fin and hind legs. --v21 builds the all-procedural v2.1 model instead.

--preview renders the unrigged model only; --poses renders a debug grid of clip frames
(both into the gitignored art/renders/_preview).

Writes art/source/dragon.blend with collections EXPORT_dragon, EXPORT_dragon_mobile and
EXPORT_ice-crystal (export them with export_glb.py -- dragon ice-crystal), plus the
reference sheet art/renders/dragon-sheet.png and public/images/fallback/dragon-hero.webp.
"""
import math
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import dragon_anim as da  # noqa: E402
import dragon_bake as db  # noqa: E402
import dragon_model as dm  # noqa: E402
import dragon_rig as dr  # noqa: E402
import dragon_studio as ds  # noqa: E402
import dragon_v3_sculpt as v3  # noqa: E402

REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
V3 = "--v21" not in ARGS


def repo(*p):
    return os.path.join(REPO, *p)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = 30
    sc.unit_settings.system = "METRIC"
    return sc


def coll(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(c)
    return c


def move_to(ob, c):
    for old in list(ob.users_collection):
        old.objects.unlink(ob)
    c.objects.link(ob)


TEX_DIR = None


def np_image(name, arr, path=None):
    """float RGBA numpy (rows bottom-up) -> Blender image, optionally saved as PNG."""
    h, w = arr.shape[:2]
    im = bpy.data.images.get(name) or bpy.data.images.new(name, w, h, alpha=True)
    if tuple(im.size) != (w, h):
        im.scale(w, h)
    im.pixels.foreach_set(arr.astype("float32").reshape(-1))
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        im.filepath_raw = path
        im.file_format = "PNG"
        im.save()
    return im


CLAY_ROUGH = 0.46      # owner 2026-12-06 (v2.1): slightly glossier clay, roughness about 0.4 to 0.5


def make_materials():
    tex = v3.eye_texture(512) if V3 else dm.eye_texture(512)
    eye_img = np_image("dragon_eye_tex", tex, repo("art", "source", "textures", "dragon-eye.png"))
    return {
        "clay": ds.material("dragon_clay", rough=CLAY_ROUGH, spec=0.40, vcol="Col"),
        "clay_m": ds.material("dragon_clay_mobile", rough=CLAY_ROUGH, spec=0.40, vcol="Col"),
        "eye": ds.material("dragon_eye", rough=0.08, spec=0.6, image=eye_img),
        "shine": ds.material("dragon_eye_shine", (1, 1, 1), rough=0.3, spec=0.2, emit=(1, 1, 1), emit_strength=1.6),
    }


def build_lod(lod, mats):
    """All parts of one LOD, coloured, with materials, unjoined."""
    if V3:
        return v3.build_lod(lod, mats, "--tris" in ARGS)
    torso = dm.build_torso(lod)
    tail, _ = dm.build_tail(lod)
    fin = dm.build_tail_fin(lod)
    flegs = dm.build_front_legs(lod)
    hlegs = dm.build_hind_legs(lod)
    wings = [dm.build_wing(s, lod) for s in (1, -1)]
    head, centres = dm.build_head_skin(lod)
    horns = [dm.build_horn(s, lod) for s in (1, -1)]
    frills = [dm.build_frill(s, lod) for s in (1, -1)]
    nubs = dm.build_nubs(head, torso, lod)
    eyes, shines = dm.build_eyes(centres, lod)
    mouth, _bvh, project = dm.build_mouth(head, lod)
    for i, o in enumerate([torso, tail] + flegs + hlegs):
        dm.clay_noise(o.data, 0.0005, seed=float(i * 3))
    dm.clay_noise(head.data, 0.0004, seed=3.0)
    dm.set_colors(torso.data, dm.body_colors(torso.data, "torso"))
    dm.set_colors(tail.data, dm.body_colors(tail.data, "tail"))
    dm.set_colors(fin.data, dm.body_colors(fin.data, "fin"))
    for o in flegs:
        dm.set_colors(o.data, dm.body_colors(o.data, "fleg"))
    for o in hlegs:
        dm.set_colors(o.data, dm.body_colors(o.data, "hleg"))
    for mem, ribs in wings:
        dm.set_colors(mem.data, dm.body_colors(mem.data, "membrane"))
    dm.set_colors(head.data, dm.body_colors(head.data, "head"))
    for o, side in zip(horns, (1, -1)):
        dm.set_colors(o.data, dm.tip_colors(o.data, dm.sx(dm.HORN_L[0], side), dm.sx(dm.HORN_L[2], side), 0.5))
    for o in nubs:                     # the cheek spikes carry their own tan tips (build_frill)
        dm.set_colors(o.data, dm.body_colors(o.data, "nub"))
    clay = [torso, tail, fin] + flegs + hlegs + [w[0] for w in wings] + [w[1] for w in wings]         + [head, mouth] + horns + frills + nubs
    clay_mat = mats["clay"] if lod == "desktop" else mats["clay_m"]
    for o in clay:
        o.data.materials.clear()
        o.data.materials.append(clay_mat)
        co = dm.verts_np(o.data)
        part = {torso.name: "torso", tail.name: "tail"}.get(o.name)
        if o in flegs:
            part = "fleg"
        elif o in hlegs:
            part = "hleg"
        w = dm.freckle_mask_head(co) if o is head else dm.freckle_mask_body(co, part)
        dm.set_mask(o.data, w)
    for o in eyes:
        o.data.materials.clear()
        o.data.materials.append(mats["eye"])
    for o in shines:
        o.data.materials.clear()
        o.data.materials.append(mats["shine"])
    if "--tris" in ARGS:
        for o in clay + eyes + shines:
            print(f"[tris] {lod} {o.name}: {tri_count(o)}")
    return dict(torso=torso, tail=tail, fin=fin, flegs=flegs, hlegs=hlegs, wings=wings, head=head,
                horns=horns, frills=frills, nubs=nubs, eyes=eyes, shines=shines, mouth=mouth,
                eye_centres=centres, project=project)


GREY = (0.034, 0.034, 0.035)     # dark grey seamless backdrop, like the style reference
REF_IMG = None


def side_by_side(left, right, out, h=700):
    """Two images scaled to the same height, side by side (look-dev only)."""
    imgs = []
    for p in (left, right):
        im = bpy.data.images.load(p)
        w0, h0 = im.size
        im.scale(max(1, round(w0 * h / h0)), h)
        imgs.append(im)
    W = sum(i.size[0] for i in imgs) + 20
    sheet = np.ones((h, W, 4), dtype=np.float32)
    x = 0
    for im in imgs:
        w = im.size[0]
        px = np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)
        sheet[:, x:x + w] = px
        x += w + 20
        bpy.data.images.remove(im)
    np_image("sbs", sheet, out)


def clay_objects(parts):
    if "clay" in parts:
        return parts["clay"]
    return [parts["torso"], parts["tail"], parts["fin"]] + parts["flegs"] + parts["hlegs"]         + [w[0] for w in parts["wings"]] + [w[1] for w in parts["wings"]]         + [parts["head"], parts["mouth"]] + parts["horns"] + parts["frills"] + parts["nubs"]


def texture(objs, mats, lod):
    """Bake the clay atlas for these meshes and switch dragon_clay to the baked map."""
    size = 1024 if lod == "desktop" else 512
    suffix = "" if lod == "desktop" else "-mobile"
    path = repo("art", "source", "textures", f"dragon-clay{suffix}.png")
    clay = mats["clay"] if lod == "desktop" else mats["clay_m"]
    img = db.bake_atlas(objs, clay, size, path, others=[mats["eye"], mats["shine"]])
    ds.material(clay.name, rough=CLAY_ROUGH, spec=0.40, image=img)
    # The atlas now holds the colours. Drop the bake-only attributes so the GLB has no COLOR_0:
    # three.js GLTFLoader turns on vertexColors for it and would tint the atlas a second time.
    for o in objs:
        for name in ("Col", "Frk"):
            a = o.data.color_attributes.get(name)
            if a is not None:
                o.data.color_attributes.remove(a)
        for name in ("lid", "nostril"):              # bake-only tags
            a = o.data.attributes.get(name)
            if a is not None:
                o.data.attributes.remove(a)
    return img


def preview(parts, mats):
    texture(clay_objects(parts), mats, "desktop")
    out = repo("art", "renders", "_preview")
    os.makedirs(out, exist_ok=True)
    stage = coll("stage")
    cam = ds.build_stage(stage)
    tiles = []
    for i, yaw in enumerate((0, 35, 90, 180)):
        ds.aim_camera(cam, yaw, dist=2.15)
        p = os.path.join(out, f"v{i}.png")
        ds.render(p, 480, 560)
        tiles.append(p)
    ds.compose_sheet(tiles, 4, 480, 560, os.path.join(out, "preview.png"))
    for p in tiles:
        os.remove(p)
    for ob in list(stage.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    hero_grey(os.path.join(out, "hero-grey.png"))
    ref = repo("art", "ref", "dragon-style-reference.png")
    if os.path.exists(ref):
        side_by_side(os.path.join(out, "hero-grey.png"), ref, os.path.join(out, "dragon-vs-reference.png"))


def hero_grey(path):
    stage = coll("stage_grey")
    cam = ds.build_stage(stage, backdrop=GREY, ref_look=True)
    # low three-quarter front view at about eye level
    ds.aim_camera(cam, 14, dist=2.3, target=(0, 0.0, 0.29), elev_deg=3, lens=70)
    ds.render(path, 1100, 600)
    for ob in list(stage.objects):
        bpy.data.objects.remove(ob, do_unlink=True)


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def set_pose(rig, keys, clip, frame):
    """Show one clip frame (for stills) without touching the NLA tracks."""
    for owner, name in [(rig, clip)] + [(k, clip + "_face") for k in keys]:
        ad = owner.animation_data or owner.animation_data_create()
        act = bpy.data.actions.get(name)
        for tr in ad.nla_tracks:
            tr.mute = True
        ad.action = act
        if act is not None and len(act.slots):
            ad.action_slot = act.slots[0]
    # step off and back so the new action is evaluated even when the frame number did not change
    bpy.context.scene.frame_set(frame + 1)
    bpy.context.scene.frame_set(frame)


def rest_pose(rig, keys):
    """The rest pose (cat sit) with every NLA track muted, for stills."""
    for owner in [rig] + list(keys):
        ad = owner.animation_data
        if ad:
            ad.action = None
            for tr in ad.nla_tracks:
                tr.mute = True
    for pb in rig.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    for k in keys:
        for kb in k.key_blocks[1:]:
            kb.value = 0.0
    bpy.context.scene.frame_set(0)


def clear_pose(rig, keys):
    for owner in [rig] + list(keys):
        ad = owner.animation_data
        if ad:
            ad.action = None
            for tr in ad.nla_tracks:
                tr.mute = False
    for pb in rig.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    for k in keys:
        for kb in k.key_blocks[1:]:
            kb.value = 0.0
    bpy.context.scene.frame_set(0)


def renders(rig, head, keys, hide):
    for o in hide:
        o.hide_render = True
    out_dir = repo("art", "renders")
    tmp = os.path.join(out_dir, "_tiles")
    os.makedirs(tmp, exist_ok=True)
    stage = coll("stage")
    cam = ds.build_stage(stage)
    tiles = []
    rest_pose(rig, keys)
    set_pose(rig, keys, "SitIdle", 0)          # the hero sit: SitIdle frame 0
    for i, yaw in enumerate((0, 90, 180, 35)):
        ds.aim_camera(cam, yaw, dist=2.15)
        p = os.path.join(tmp, f"view{i}.png")
        ds.render(p, 520, 620)
        tiles.append(p)
    rest_pose(rig, keys)                       # expressions on the bind pose, no face action
    expressions = [{}, {"blink_L": 1, "blink_R": 1}, {"smile": 1}, {"mouth_open": 1}, {"squint": 1}]
    for i, ex in enumerate(expressions):
        for k in keys:
            for b in k.key_blocks[1:]:
                b.value = ex.get(b.name, 0.0)
        ds.aim_camera(cam, 12, dist=0.95, target=getattr(dm, "FACE_TARGET", (0, -0.03, 0.38 + dm.HL)), elev_deg=4)
        p = os.path.join(tmp, f"expr{i}.png")
        ds.render(p, 416, 400)
        tiles.append(p)
    rest_pose(rig, keys)
    ds.compose_sheet(tiles[:4], 4, 520, 620, os.path.join(tmp, "row1.png"))
    ds.compose_sheet(tiles[4:], 5, 416, 400, os.path.join(tmp, "row2.png"))
    ds.compose_sheet_rows([os.path.join(tmp, "row1.png"), os.path.join(tmp, "row2.png")],
                          repo("art", "renders", "dragon-sheet.png"))
    # Hero fallback: the sitting pose (SitIdle frame 0), three-quarter, on white.
    set_pose(rig, keys, "SitIdle", 0)
    ds.aim_camera(cam, 24, dist=2.05, target=(0, 0.0, 0.29), elev_deg=6)
    hero = repo("public", "images", "fallback", "dragon-hero.webp")
    os.makedirs(os.path.dirname(hero), exist_ok=True)
    ds.render(hero, 1000, 1000)
    for ob in list(stage.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    # Look-dev only (gitignored): the same sit on grey beside the style reference.
    prev = repo("art", "renders", "_preview")
    os.makedirs(prev, exist_ok=True)
    hero_grey(os.path.join(prev, "hero-grey.png"))
    ref = repo("art", "ref", "dragon-style-reference.png")
    if os.path.exists(ref):
        side_by_side(os.path.join(prev, "hero-grey.png"), ref, os.path.join(prev, "dragon-vs-reference.png"))
    os.remove(os.path.join(prev, "hero-grey.png"))
    rest_pose(rig, keys)
    for p in os.listdir(tmp):
        os.remove(os.path.join(tmp, p))
    os.rmdir(tmp)
    for o in hide:
        o.hide_render = False


def pose_grid(rig, keys, hide):
    """Debug: a few clip frames from the side and three-quarter (art/renders/_preview/poses.png)."""
    for o in hide:
        o.hide_render = True
    stage = coll("stage")
    cam = ds.build_stage(stage)
    out = repo("art", "renders", "_preview")
    os.makedirs(out, exist_ok=True)
    picks = [a for a in ARGS if ":" in a]      # e.g. Idle:0 Walk:6
    shots = [(a.split(":")[0], int(a.split(":")[1])) for a in picks] or [("Idle", 0), ("Fly", 8)]
    tiles = []
    for name, fr in shots:
        set_pose(rig, keys, name, fr)
        for yaw in (90, 30, 180):
            ds.aim_camera(cam, yaw, dist=2.4, target=(0, 0.0, 0.22))
            p = os.path.join(out, f"pg_{name}_{yaw}.png")
            ds.render(p, 420, 420)
            tiles.append(p)
    ds.compose_sheet(tiles, 6, 420, 420, os.path.join(out, "poses.png"))
    for p in tiles:
        os.remove(p)
    clear_pose(rig, keys)


def write_manifest(meta, look_at):
    import json
    path = repo("art", "manifest", "animations.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    walk_v = round(da.WALK_STRIDE / (da.WALK_N / da.FPS), 3)
    run_v = round(da.RUN_STRIDE / (da.RUN_N / da.FPS), 3)
    data["dragon"] = {
        "file": "public/models/dragon.glb",
        "mobile": "public/models/dragon-mobile.glb",
        "fps": 30,
        "in_place": True,
        "rest_pose": "neutral cat sit; SitIdle (the hero pose) adds a slight forward lean and a raised, tilted head",
        "root_speed_mps": {"Walk": walk_v, "Run": run_v},
        "notes": {
            "Walk": f"four-beat walk (LH, LF, RH, RF); each foot travels {da.WALK_STRIDE} m per "
                    f"{da.WALK_N}-frame cycle: move the root forward at {walk_v} m/s so planted feet do not slide",
            "Run": f"trot (diagonal pairs); {da.RUN_STRIDE} m per {da.RUN_N}-frame cycle: move the root at {run_v} m/s",
            "air": f"TakeOff, Fly, Glide and Land lift the hips {da.FLY_H} m inside the clip",
            "Blink": "morph-only (blink_L, blink_R); layer it additively",
            "LookAtTarget": "attentive standing hold; add the procedural look-at (dragon.lookAt) on top",
            "ReadBook": "sitting loop looking down at the book on the floor; parent spellbook.glb to the "
                        "book_socket bone and play its Open clip, holding the last frame",
        },
        "lookAt": look_at,
        "clips": meta,
    }
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)
        fh.write("\n")


LOOK_AT = {
    "bones": ["neck", "head", "eye_L", "eye_R"],
    "split": {"neck": 0.4, "head": 0.6},
    # Bind-pose local axes after glTF export, measured in three.js by art/harness/render-lookat.mjs
    # (world: +Y up, +Z the dragon's forward, +X its left). Yaw toward the dragon's left = a positive
    # rotation about the local up axis; pitch up = a positive rotation about pitch_up_axis (= forward x up).
    "axes": {
        "neck": {"up": "+y", "forward": "+z", "pitch_up_axis": "-x"},
        "head": {"up": "+y", "forward": "+z", "pitch_up_axis": "-x"},
        "eye_L": {"up": "+z", "forward": "+y", "pitch_up_axis": "+x",
                  "note": "the eye's +y is its gaze, toed out 14 deg from the head's forward"},
        "eye_R": {"up": "+z", "forward": "+y", "pitch_up_axis": "+x",
                  "note": "the eye's +y is its gaze, toed out 14 deg from the head's forward"},
    },
    "pivots": "neck pivots at the base of the neck, head at the top of the neck, each eye at its eyeball centre",
    "limits_deg": {"head_neck": {"yaw": 55, "up": 25, "down": 20}, "eyes": {"yaw": 25, "pitch": 25}},
    "catchlight": "separate highlight discs (in dragon_head, weighted to head) stay fixed toward the key "
                  "light while the eyeballs turn; nothing to re-aim on the site",
    "blink_note": "blink_L/R squash the eyeball toward its closed curve in the eye's own frame, so blink "
                  "with the eyes near centre or ease the eye turn back during a blink",
    "proof": "art/renders/strips/dragon-LookAtRig.png",
}


def main():
    if V3 and not os.path.exists(v3.RAW):
        raise SystemExit("[dragon] " + v3.RAW_HELP)
    reset()
    if V3:
        v3.apply_constants()
        toe = f"toed out {round(math.degrees(dm.EYE_TOE))} deg from the head's forward"
        for k in ("eye_L", "eye_R"):
            LOOK_AT["axes"][k]["note"] = f"the eye's +y is its gaze, {toe}"
    weight_all = v3.weight_all if V3 else dr.weight_all
    join_parts = v3.join_parts if V3 else dr.join_parts
    mats = make_materials()
    parts = build_lod("desktop", mats)
    if "--preview" in ARGS:
        preview(parts, mats)
        return
    rig = dr.build_armature(parts["eye_centres"])
    weight_all(parts, rig)
    body, head = join_parts(parts, rig, "")
    texture([body, head], mats, "desktop")       # before the shape keys (the bake moves vertices)
    dr.build_shape_keys(head, parts["project"], parts["eye_centres"])
    mparts = build_lod("mobile", mats)
    v3.finish_hi()
    weight_all(mparts, rig)
    mbody, mhead = join_parts(mparts, rig, "_mobile")
    texture([mbody, mhead], mats, "mobile")       # before the shape keys (the bake moves vertices)
    dr.build_shape_keys(mhead, mparts["project"], mparts["eye_centres"])
    keys = [head.data.shape_keys, mhead.data.shape_keys]
    meta = da.build_all(rig, keys)

    crystal = dm.build_crystal()
    crystal.data.materials.append(ds.material("ice_crystal", dm.srgb_to_lin("#CFE9FF"), rough=0.2, spec=0.5,
                                              emit=dm.srgb_to_lin("#EAF6FF"), emit_strength=0.08, alpha=0.88))
    c_d, c_m, c_x = coll("EXPORT_dragon"), coll("EXPORT_dragon_mobile"), coll("EXPORT_ice-crystal")
    for o in (rig, body, head):
        move_to(o, c_d)
    c_m.objects.link(rig)
    for o in (mbody, mhead):
        move_to(o, c_m)
    move_to(crystal, c_x)
    crystal.location = (0.0, 0.0, 0.0)  # exported at its own origin (centred; the site places it)
    for name, ob in (("desktop", (body, head)), ("mobile", (mbody, mhead))):
        print(f"[dragon] {name}: {sum(tri_count(o) for o in ob)} triangles, "
              f"{sum(len(o.data.vertices) for o in ob)} vertices")
    print(f"[dragon] crystal: {tri_count(crystal)} triangles")
    write_manifest(meta, LOOK_AT)
    if "--poses" in ARGS:
        pose_grid(rig, keys, [mbody, mhead, crystal])
    elif "--no-renders" not in ARGS:
        renders(rig, head, keys, [mbody, mhead, crystal])
    clear_pose(rig, keys)
    out = repo("art", "source", "dragon.blend")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0  # no .blend1 backups
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
    print("[dragon] saved", out)


main()
