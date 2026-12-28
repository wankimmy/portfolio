"""The page's still renders (transparent), shown before the 3D loads and instead of it without WebGL.

    blender -b art/source/wizard.blend --python art/scripts/render_cutouts.py -- wizard
    blender -b art/source/dragon.blend --python art/scripts/render_cutouts.py -- frosty

Writes public/images/fallback/<name>-cutout.webp at the size the markup declares (the character is
cropped to its outline, fitted, and stands on the bottom edge).
"""
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wizard_common as wc  # noqa: E402

# yaw, clip, face keys, meshes hidden from the render, and the size in the markup
SHOTS = {
    "wizard": dict(yaw=22, clip="Idle", keys={}, coll="EXPORT_wizard", size=(508, 931)),
    "frosty": dict(yaw=24, clip="SitIdle", keys={"smile": 0.25}, coll="EXPORT_dragon", size=(646, 656)),
}


def pose(rig, clip):
    ad = rig.animation_data
    for tr in ad.nla_tracks:
        tr.is_solo = False
        tr.mute = True
    ad.action = bpy.data.actions[clip]
    ad.action_slot = next(s for s in ad.action.slots if s.target_id_type == "OBJECT")
    bpy.context.scene.frame_set(1)
    bpy.context.scene.frame_set(0)


def main():
    name = sys.argv[sys.argv.index("--") + 1]
    shot, scene = SHOTS[name], bpy.context.scene
    show = set(bpy.data.collections[shot["coll"]].all_objects)
    props = bpy.data.collections.get("PROPS")
    if props:
        show |= set(props.all_objects)
    for ob in scene.objects:
        ob.hide_render = ob not in show
    for c in bpy.data.collections:
        c.hide_render = False
    rig = next(o for o in show if o.type == "ARMATURE" and o.name != "spellbook_rig")
    pose(rig, shot["clip"])
    for ob in show:
        keys = ob.data.shape_keys if ob.type == "MESH" else None
        if keys:
            if keys.animation_data:
                keys.animation_data_clear()
            for kb in keys.key_blocks[1:]:
                kb.value = shot["keys"].get(kb.name, 0.0)
    for pb in rig.pose.bones:  # nothing left over from another clip
        pb.matrix_basis.identity()
    pose(rig, shot["clip"])
    cam = wc.studio(scene, res=(1200, 1200), samples=48)
    bpy.data.objects["floor"].hide_render = True
    big = name == "frosty"
    scene.view_settings.exposure = -0.30 if big else 0.0  # white clay must keep its shading
    wc.aim_camera(cam, shot["yaw"], target=(0, 0, 0.29 if big else 0.52), dist=4.2, height=0.55 if big else 0.8,
                  ortho=0.86 if big else 1.3)
    tmp = os.path.join(bpy.app.tempdir, "cut.png")
    scene.render.filepath = tmp
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(tmp)
    px = np.array(img.pixels[:], dtype=np.float32).reshape(1200, 1200, 4)
    ys, xs = np.nonzero(px[..., 3] > 0.02)
    crop = px[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    w, h = shot["size"]
    k = min(w / crop.shape[1], h / crop.shape[0])
    cw, ch = min(w, round(crop.shape[1] * k)), min(h, round(crop.shape[0] * k))
    part = bpy.data.images.new("part", crop.shape[1], crop.shape[0], alpha=True)
    part.pixels.foreach_set(np.ascontiguousarray(crop).ravel())
    part.scale(cw, ch)
    out = np.zeros((h, w, 4), dtype=np.float32)
    x0 = (w - cw) // 2
    out[:ch, x0:x0 + cw] = np.array(part.pixels[:], dtype=np.float32).reshape(ch, cw, 4)
    res = bpy.data.images.new("res", w, h, alpha=True)
    res.pixels.foreach_set(out.ravel())
    s = scene.render.image_settings
    s.file_format, s.color_mode, s.quality = "WEBP", "RGBA", 88
    path = wc.repo("public", "images", "fallback", f"{name}-cutout.webp")
    res.save_render(path, scene=scene)
    print(f"[cutout] {path} {w}x{h}, character {cw}x{ch}, {os.path.getsize(path)} bytes")


main()
