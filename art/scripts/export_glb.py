"""Export and compress production GLBs (shared by every character and prop).

Run inside Blender with the source .blend open, naming one or more targets:

    blender -b art/source/wizard.blend --python art/scripts/export_glb.py -- wizard
    blender -b art/source/props.blend  --python art/scripts/export_glb.py -- staff spellbook

A target exports the objects in collection ``EXPORT_<name>`` to
``public/models/<name>.glb`` and, when it exists, ``EXPORT_<name>_mobile`` to
``public/models/<name>-mobile.glb``. Add an entry to TARGETS only to override
that convention. After the Blender export each file goes through
gltf-transform (resample, dedup, prune, meshopt) and the Khronos validator.
A non-zero exit means an export or validation error.
"""
import os
import shutil
import subprocess
import sys
import tempfile

import bpy

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
GLTF_TRANSFORM = ["@gltf-transform/cli@4.5.1"]

# Per-target overrides. Keys: outputs [(collection, relative output path)],
# gltf (extra keyword arguments for bpy.ops.export_scene.gltf).
TARGETS = {
    # Wizard: one multi-slot Action per clip (armature + head shape keys); ACTIONS mode assigns
    # each action/slot directly (Blender 5.2 shape-key NLA strips evaluate wrongly in NLA mode).
    "wizard": {"gltf": {"export_animation_mode": "ACTIONS", "export_vertex_color": "ACTIVE"}},
    "spellbook": {"gltf": {"export_animation_mode": "NLA_TRACKS"}},
    "staff": {"gltf": {"export_animations": False}},
    # Dragon: deform bones only (drops the IK foot controls; the sampled clips keep the IK result).
    "dragon": {"gltf": {"export_animation_mode": "NLA_TRACKS", "export_def_bones": True}},
    "ice-crystal": {"gltf": {"export_animations": False, "export_skins": False}},
}

BASE_GLTF = dict(
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=False,
    export_texcoords=True,
    export_normals=True,
    export_tangents=False,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
    export_extras=False,
    export_skins=True,
    export_def_bones=False,  # keep sockets, eye and other helper bones
    export_all_influences=False,  # at most 4 weights per vertex
    export_morph=True,
    export_morph_normal=True,
    export_animations=True,
    export_force_sampling=True,
    export_frame_step=1,
    export_anim_slide_to_zero=True,
    export_optimize_animation_size=True,
    export_reset_pose_bones=True,
)


def outputs_for(name):
    cfg = TARGETS.get(name, {})
    if "outputs" in cfg:
        return cfg["outputs"]
    outs = [(f"EXPORT_{name}", f"public/models/{name}.glb")]
    if bpy.data.collections.get(f"EXPORT_{name}_mobile"):
        outs.append((f"EXPORT_{name}_mobile", f"public/models/{name}-mobile.glb"))
    return outs


def npx(*args):
    exe = shutil.which("npx.cmd") or shutil.which("npx") or "npx"
    cmd = [exe, "--yes", *GLTF_TRANSFORM, *args]
    res = subprocess.run(cmd, cwd=REPO, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return res.returncode, res.stdout + res.stderr


def export_collection(coll_name, raw_path, gltf_opts):
    coll = bpy.data.collections.get(coll_name)
    if coll is None:
        raise SystemExit(f"export_glb: collection {coll_name!r} not found")
    for ob in bpy.context.view_layer.objects:
        ob.select_set(False)
    objs = list(coll.all_objects)
    for ob in objs:
        ob.hide_set(False)
        ob.hide_viewport = False
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    opts = dict(BASE_GLTF)
    opts.update(gltf_opts)
    bpy.ops.export_scene.gltf(filepath=raw_path, **opts)


def compress_and_validate(raw, out):
    tmp = os.path.dirname(raw)
    a, b, c, d = (os.path.join(tmp, n) for n in ("a.glb", "b.glb", "c.glb", "d.glb"))
    steps = [
        ("resample", raw, a),
        ("dedup", a, b),
        ("prune", b, c, "--keep-leaves", "true", "--keep-attributes", "false"),
        ("meshopt", c, d, "--level", "medium"),
    ]
    for step in steps:
        code, log = npx(*step)
        if code != 0:
            print(log)
            raise SystemExit(f"export_glb: gltf-transform {step[0]} failed for {out}")
    # The validator cannot decode EXT_meshopt_compression, so validate the
    # uncompressed stage (full mesh, skin and animation checks) and the final file.
    bad = 0
    for label, path in (("uncompressed", c), ("final", d)):
        code, log = npx("validate", path, "--format", "csv")
        rows = [ln.split(",") for ln in log.splitlines() if ln.count(",") >= 3 and not ln.startswith("code,")]
        sev = {"0": "error", "1": "warning", "2": "info", "3": "hint"}
        counts = {}
        for r in rows:
            counts[sev.get(r[-2], r[-2])] = counts.get(sev.get(r[-2], r[-2]), 0) + 1
        errors = counts.get("error", 0)
        print(f"[validate] {os.path.relpath(out, REPO)} ({label}): exit {code}, {counts or 'no issues'}")
        for r in rows:
            print(f"    {sev.get(r[-2], r[-2])}: {r[0]} {r[-1]}")
        bad += errors + (code != 0)
    if bad:
        raise SystemExit(f"export_glb: validation errors in {out} (file not written)")
    # Only a file that passed validation replaces the production GLB.
    shutil.copyfile(d, out)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not argv:
        raise SystemExit("usage: blender -b <file.blend> --python export_glb.py -- <target> [...]")
    for name in argv:
        cfg = TARGETS.get(name, {})
        for coll_name, rel_out in outputs_for(name):
            out = os.path.join(REPO, rel_out)
            os.makedirs(os.path.dirname(out), exist_ok=True)
            with tempfile.TemporaryDirectory(prefix=f"glb-{name}-") as tmp:
                raw = os.path.join(tmp, "raw.glb")
                export_collection(coll_name, raw, cfg.get("gltf", {}))
                compress_and_validate(raw, out)
            print(f"[export_glb] wrote {rel_out} ({os.path.getsize(out) / 1024:.1f} KiB)")


main()
