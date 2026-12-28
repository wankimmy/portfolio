"""Build the elderly wizard from scratch: model, rig, weights, face shape keys, 16 clips.

    blender -b --python art/scripts/build_wizard.py            # build + save + renders
    blender -b --python art/scripts/build_wizard.py -- --look  # bind pose stills only
    blender -b --python art/scripts/build_wizard.py -- --no-render

Needs art/source/props.blend (run build_props.py first) for the props parented
to the sockets in the renders. Writes art/source/wizard.blend, then export with:

    blender -b art/source/wizard.blend --python art/scripts/export_glb.py -- wizard

Collections: EXPORT_wizard (rig + desktop meshes), EXPORT_wizard_mobile (same rig
+ low-res meshes), PROPS (staff and spellbook, constrained to the sockets, not exported).
"""
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
import wizard_common as wc  # noqa: E402
import wizard_model as wm  # noqa: E402
import wizard_rig as wr  # noqa: E402


def link_props(arm):
    """Append staff and spellbook from props.blend and pin them to the sockets."""
    path = wc.repo("art", "source", "props.blend")
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n in ("staff", "spellbook", "spellbook_rig")]
    coll = wc.collection("PROPS")
    objs = {ob.name: ob for ob in dst.objects if ob}
    # The book's clips live in props.blend / spellbook.glb. Drop the appended copies so they
    # cannot take the wizard's clip names (TurnPage) or be exported into wizard.glb.
    book = objs["spellbook_rig"]
    if book.animation_data:
        book.animation_data_clear()
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)
    for ob in objs.values():
        coll.objects.link(ob)
    for name, socket in (("staff", "staff_socket"), ("spellbook_rig", "book_socket")):
        # mount empty follows the socket bone; the prop sits in the socket's glTF frame
        mount = bpy.data.objects.new(f"{socket}_mount", None)
        mount.empty_display_size = 0.03
        coll.objects.link(mount)
        c = mount.constraints.new("COPY_TRANSFORMS")
        c.target = arm
        c.subtarget = socket
        ob = objs[name]
        ob.parent = mount
        ob.matrix_parent_inverse.identity()
        ob.matrix_basis = wr.GLTF_BONE_AXIS
    return objs


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    scene = wc.reset_scene()
    mats = wm.materials()
    c_desk = wc.collection("EXPORT_wizard")
    c_mob = wc.collection("EXPORT_wizard_mobile")
    arm = wr.build_armature(c_desk)
    c_mob.objects.link(arm)

    desk = wm.build(True, c_desk, "", mats)
    mob = wm.build(False, c_mob, "_mobile", mats)
    for ob in list(desk.values()) + list(mob.values()):
        wr.skin(ob, arm)
    tri_d = sum(wc.tri_count(o) for o in desk.values())
    tri_m = sum(wc.tri_count(o) for o in mob.values())
    print(f"[wizard] desktop tris={tri_d} " + " ".join(f"{k}={wc.tri_count(o)}" for k, o in desk.items()))
    print(f"[wizard] mobile tris={tri_m} " + " ".join(f"{k}={wc.tri_count(o)}" for k, o in mob.items()))
    c_mob.hide_render = True

    props = link_props(arm)
    if "--look" in argv:  # fast look-dev: bind pose, no clips, nothing saved
        import wizard_render as wrd  # noqa: E402
        wrd.look(scene, desk)
        return

    import wizard_anim as wa  # noqa: E402
    clips = wa.build_clips(arm, [desk["head"], mob["head"]], props)
    wa.write_manifest(clips)

    scene.frame_start, scene.frame_end = 0, 120
    bpy.ops.wm.save_as_mainfile(filepath=wc.repo("art", "source", "wizard.blend"))
    print("[wizard] saved art/source/wizard.blend")
    if "--no-render" not in argv:
        import wizard_render as wrd  # noqa: E402
        wrd.render_all(scene, arm, desk, props, quick="--quick" in argv)


main()
