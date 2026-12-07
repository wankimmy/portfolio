"""Clay previews of the raw Hunyuan seeds (front, three-quarter, side, back, underside).

    blender -b --factory-startup --python tools/render_frosty_raw_seeds.py -- s7 s21 s1234
Writes art/renders/_preview/frosty-raw-seeds.png (one row per seed).
"""
import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "art", "scripts"))
import dragon_studio as ds  # noqa: E402

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["s7", "s21", "s1234"]
OUT = os.path.join(ROOT, "art", "renders", "_preview")
TMP = os.path.join(OUT, "_seedtiles")


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)


def main():
    os.makedirs(TMP, exist_ok=True)
    rows = []
    for tag in ARGS:
        clear()
        bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "tools", "ref", f"frosty-hunyuan-raw-{tag}.glb"))
        meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        ob = meshes[0]
        bpy.context.view_layer.update()
        pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
        hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
        s = 0.55 / (hi.z - lo.z)
        ob.scale = ob.scale * s
        bpy.context.view_layer.update()
        pts = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
        cx = sum(p.x for p in pts) / 8
        cy = sum(p.y for p in pts) / 8
        ob.location -= Vector((cx, cy, min(p.z for p in pts)))
        ob.data.materials.clear()
        ob.data.materials.append(ds.material("clay_preview", (0.86, 0.85, 0.83), rough=0.55))
        for p in ob.data.polygons:
            p.use_smooth = True
        coll = bpy.data.collections.new("stage")
        bpy.context.scene.collection.children.link(coll)
        cam = ds.build_stage(coll)
        tiles = []
        for i, (yaw, el) in enumerate(((0, 6), (35, 8), (90, 6), (180, 8), (20, -35))):
            ds.aim_camera(cam, yaw, dist=2.3, target=(0, 0, 0.27), elev_deg=el, lens=85)
            p = os.path.join(TMP, f"{tag}_{i}.png")
            ds.render(p, 360, 420)
            tiles.append(p)
        row = os.path.join(TMP, f"{tag}_row.png")
        ds.compose_sheet(tiles, 5, 360, 420, row)
        rows.append(row)
        print(f"[seeds] {tag}: faces={len(ob.data.polygons)}")
    ds.compose_sheet_rows(rows, os.path.join(OUT, "frosty-raw-seeds.png"))
    for f in os.listdir(TMP):
        os.remove(os.path.join(TMP, f))
    os.rmdir(TMP)


main()
