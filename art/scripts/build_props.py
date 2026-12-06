"""Build the wizard's props (staff, spellbook) and the magic FX sprites.

    blender -b --python art/scripts/build_props.py

Writes art/source/props.blend, art/renders/props-sheet.png and
public/textures/fx/{snowflake,sparkle,soft-glow}.png. Export the GLBs with:

    blender -b art/source/props.blend --python art/scripts/export_glb.py -- staff spellbook

Both props have their origin at the grip point, modelled in Blender axes. When
the prop's origin and axes sit on the socket bone (staff_socket / book_socket)
it lines up with the wizard's hand.

Spellbook rig: bones book_root, cover (front-cover hinge) and page (one
turnable page), all rotating about their local Y axis (the spine). Clips:
Open, Close, TurnPage. Rest pose = closed.
"""
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(__file__))
import wizard_common as wc  # noqa: E402

# ------------------------------------------------------------------ staff
STAFF_BOTTOM = -0.30
SHAFT_TOP = 0.40
ORB_Z = 0.468
ORB_R = 0.045


def build_staff(coll, mats):
    wood, gold, glow = mats["wood"], mats["gold"], mats["orb_glow"]
    prof = []
    n = 26
    for i in range(n + 1):
        t = i / n
        z = STAFF_BOTTOM + (SHAFT_TOP - STAFF_BOTTOM) * t
        r = 0.0135 + 0.0025 * t
        r += 0.0016 * math.exp(-((t - 0.18) / 0.03) ** 2)  # knots
        r += 0.0013 * math.exp(-((t - 0.62) / 0.025) ** 2)
        prof.append((r, z))
    # rounded foot
    prof = [(0.004, STAFF_BOTTOM - 0.006), (0.009, STAFF_BOTTOM - 0.002)] + prof
    # flare into the cradle
    prof += [(0.018, SHAFT_TOP + 0.012), (0.017, SHAFT_TOP + 0.02), (0.006, SHAFT_TOP + 0.026)]
    bm = wc.lathe(prof, segments=12)

    def bend(co):
        t = (co.z - STAFF_BOTTOM) / (SHAFT_TOP - STAFF_BOTTOM)
        co.x += 0.006 * math.sin(t * math.pi) * (1 if co.z > 0 else 0.6)
        return co

    wc.deform(bm, bend)
    shaft = wc.new_object("staff_shaft", bm, [wood], coll)
    wc.subdivide_apply(shaft, 1)
    wc.clay_noise(shaft, amp=0.0005, freq=60, seed=1)

    parts = [shaft]
    # three curling prongs cradling the orb
    for k in range(3):
        a0 = math.radians(90 + k * 120)
        pts, radii = [], []
        steps = 14
        for i in range(steps + 1):
            t = i / steps
            ang = math.radians(-70 + 215 * t)  # polar sweep around orb centre
            rr = ORB_R + 0.009 + 0.004 * math.sin(t * math.pi)
            rad = rr * math.cos(ang) * (0.25 + 0.75 * min(1.0, t * 3)) if t < 0.34 else rr * math.cos(ang)
            z = ORB_Z + rr * math.sin(ang)
            twist = a0 + 0.35 * t
            pts.append((rad * math.cos(twist) + 0.0, rad * math.sin(twist), z))
            radii.append(0.0075 * (1 - 0.6 * t) + 0.0015)
        pts[0] = (0.004 * math.cos(a0), 0.004 * math.sin(a0), SHAFT_TOP + 0.016)
        bm = wc.tube(pts, radii, segments=8)
        prong = wc.new_object(f"staff_prong{k}", bm, [wood], coll)
        wc.subdivide_apply(prong, 1)
        parts.append(prong)
    # gold band under the cradle
    bm = wc.lathe([(0.0135, SHAFT_TOP - 0.03), (0.0165, SHAFT_TOP - 0.026), (0.0168, SHAFT_TOP - 0.016),
                   (0.0135, SHAFT_TOP - 0.012)], segments=16, cap_bottom=False, cap_top=False)
    band = wc.new_object("staff_band", bm, [gold], coll)
    wc.subdivide_apply(band, 1)
    parts.append(band)
    # orb
    bm = wc.quad_sphere(ORB_R, cuts=3)
    wc.transform(bm, Matrix.Translation((0, 0, ORB_Z)))
    orb = wc.new_object("staff_orb", bm, [glow], coll)
    wc.subdivide_apply(orb, 2)
    parts.append(orb)

    staff = wc.join(parts, "staff")  # join keeps per-part material slots
    return staff


# ------------------------------------------------------------------ spellbook
# A chunky old tome. Origin = grip (bottom of the back cover at the spine), so the
# book still lines up with the wizard's book_socket; it grows away from the spine.
BW, BH = 0.119, 0.161  # spine-to-edge width, height (along spine): 1.4x the first pass
COVER_T = 0.0075  # thick, soft clay boards
HALF = 0.016  # thickness of each half page block
PIVOT_Z = COVER_T + HALF  # 0.0235: hinge height, open book lies flat
OVER = 0.0055  # boards overhang the page block, so the cream block reads as a recessed slab
BOOK_Z0 = 0.0


def build_spellbook(coll, mats):
    leather, paper, gold = mats["leather"], mats["paper"], mats["gold"]
    objs = []

    def add(name, bm, mat, group, levels):
        ob = wc.new_object(name, bm, [mat], coll)
        wc.subdivide_apply(ob, levels)
        ob["group"] = group
        objs.append(ob)
        return ob

    def block(name, w, h, t, x0, z0, mat, edge=0.2, levels=2, group=None, puff=0.0):
        bm = wc.rounded_box(w, h, t, edge)
        if puff:  # boards bulge a little in the middle, like padded leather
            def bulge(co, w=w, h=h, t=t):
                fx = max(0.0, 1 - (2 * co.x / w) ** 2)
                fy = max(0.0, 1 - (2 * co.y / h) ** 2)
                return Vector((co.x, co.y, co.z + math.copysign(puff * fx * fy, co.z)))
            wc.deform(bm, bulge)
        wc.transform(bm, Matrix.Translation((x0 + w / 2, 0, z0 + t / 2)))
        return add(name, bm, mat, group, levels)

    def corner_caps(z0, group):
        # gold caps wrapping the two outer corners of a board
        for sy in (1, -1):
            cs, ct = 0.024, COVER_T + 0.0022
            bm = wc.rounded_box(cs, cs, ct, 0.3)
            wc.transform(bm, Matrix.Translation((BW + OVER - cs / 2 + 0.0012,
                                                 sy * (BH / 2 + OVER - cs / 2 + 0.0012), z0 + COVER_T / 2)))
            add("corner_cap", bm, gold, group, 1)

    # back board, bottom page block (book_root)
    block("back_cover", BW + OVER, BH + 2 * OVER, COVER_T, 0.0, 0.0, leather, 0.32, 2, "book_root", puff=0.0012)
    corner_caps(0.0, "book_root")
    block("pages_bottom", BW - 0.003, BH - 0.003, HALF - 0.0004, 0.002, COVER_T, paper, 0.14, 1, "book_root")
    # rounded spine (book_root): half tube along the spine axis, flat side hidden in the pages
    ylo, yhi = -BH / 2 - OVER, BH / 2 + OVER
    bm = wc.tube([(0, ylo, PIVOT_Z), (0, ylo / 2, PIVOT_Z), (0, 0, PIVOT_Z), (0, yhi / 2, PIVOT_Z), (0, yhi, PIVOT_Z)],
                 [PIVOT_Z + 0.0008] * 5, segments=16)
    wc.deform(bm, lambda co: Vector((min(co.x, 0.0) * 0.42, co.y, co.z)))
    add("spine", bm, leather, "book_root", 1)
    for yb in (-BH * 0.32, BH * 0.32):  # gold spine bands
        bm = wc.tube([(0, yb - 0.0055, PIVOT_Z), (0, yb, PIVOT_Z), (0, yb + 0.0055, PIVOT_Z)],
                     [PIVOT_Z + 0.0016, PIVOT_Z + 0.0023, PIVOT_Z + 0.0016], segments=16)
        wc.deform(bm, lambda co: Vector((min(co.x, 0.0) * 0.44 - 0.0004, co.y, co.z)))
        add("spine_band", bm, gold, "book_root", 1)
    # top page block + front board + medallion (cover bone)
    block("pages_top", BW - 0.003, BH - 0.003, HALF - 0.0012, 0.002, PIVOT_Z + 0.0008, paper, 0.14, 1, "cover")
    ztop = PIVOT_Z + HALF
    block("front_cover", BW + OVER, BH + 2 * OVER, COVER_T, 0.0, ztop, leather, 0.32, 2, "cover", puff=0.0012)
    corner_caps(ztop, "cover")
    mx = BW * 0.56
    zs = ztop + COVER_T + 0.0012 - 0.0006  # surface of the bulged board at the medallion
    bm = wc.lathe([(0.0, 0.0), (0.0224, 0.0), (0.0245, 0.0017), (0.0224, 0.0034), (0.0, 0.0036)], segments=20,
                  cap_bottom=False, cap_top=False)
    wc.transform(bm, Matrix.Translation((mx, 0, zs)))
    add("medallion", bm, gold, "cover", 1)
    # a small star rune on the medallion
    star = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        r = 0.014 if i % 2 == 0 else 0.0059
        star.append((mx + r * math.cos(a), r * math.sin(a)))
    bm = bmesh.new()
    zt = zs + 0.0029
    top = [bm.verts.new((x, y, zt + 0.0011)) for x, y in star]
    bot = [bm.verts.new((x, y, zt - 0.0005)) for x, y in star]
    c_top = bm.verts.new((mx, 0, zt + 0.0015))
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((top[i], top[j], c_top))
        bm.faces.new((bot[i], bot[j], top[j], top[i]))
    rune = wc.new_object("rune", bm, [leather], coll)
    rune["group"] = "cover"
    objs.append(rune)
    # the turnable page, lying on the bottom block (page bone)
    page = block("page", BW - 0.006, BH - 0.008, 0.0009, 0.003, PIVOT_Z - 0.0004, paper, 0.1, 1, "page")
    for v in page.data.vertices:  # gentle curl so it reads as paper
        t = (v.co.x - 0.003) / (BW - 0.006)
        v.co.z += 0.0017 * math.sin(t * math.pi)

    groups = {ob.name: ob["group"] for ob in objs}
    # vertex groups before joining
    for ob in objs:
        vg = ob.vertex_groups.new(name=groups[ob.name])
        vg.add(range(len(ob.data.vertices)), 1.0, "REPLACE")
        if ob.name.startswith("spine"):
            # the upper half of the spine follows the cover halfway, so when the book
            # opens it folds into the gutter instead of standing up between the pages
            cv = ob.vertex_groups.new(name="cover")
            for v in ob.data.vertices:
                t = min(1.0, max(0.0, (v.co.z - (PIVOT_Z - 0.003)) / 0.014))
                w = 0.5 * t * t * (3 - 2 * t)
                if w > 0:
                    cv.add([v.index], w, "REPLACE")
                    vg.add([v.index], 1.0 - w, "REPLACE")
    book = wc.join(objs, "spellbook")
    if "group" in book:
        del book["group"]
    return book


def build_book_rig(coll, book):
    arm_data = bpy.data.armatures.new("spellbook_rig")
    arm = bpy.data.objects.new("spellbook_rig", arm_data)
    coll.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    root = eb.new("book_root")
    root.head, root.tail, root.roll = (0, -0.03, 0), (0, 0.03, 0), 0
    for name, z in (("cover", PIVOT_Z), ("page", PIVOT_Z)):
        b = eb.new(name)
        b.head, b.tail, b.roll = (0, -0.03, z), (0, 0.03, z), 0
        b.parent = root
    bpy.ops.object.mode_set(mode="OBJECT")
    book.parent = arm
    mod = book.modifiers.new("rig", "ARMATURE")
    mod.object = arm
    for pb in arm.pose.bones:
        pb.rotation_mode = "XYZ"
    return arm


def ease(t):
    return t * t * (3 - 2 * t)


PAGE_CURL = [(0, 1.0), (3, 1.0), (6, 0.66), (9, 0.45), (12, 0.62), (15, 0.9), (18, 1.0)]


def book_clips(arm):
    """Open, Close, TurnPage as NLA tracks (one action per clip)."""
    arm.animation_data_create()
    clips = {
        # frame: (cover_deg, page_deg)  rotation about the spine (local Y), open = -180
        "Open": [(0, 0, 0), (3, 6, 0), (11, -188, -2), (15, -180, 0)],
        "Close": [(0, -180, 0), (3, -186, 0), (10, 4, 0), (12, 0, 0)],
        "TurnPage": [(0, -180, 0), (3, -180, 3), (14, -180, -184), (18, -180, -180)],
    }
    for name, keys in clips.items():
        act = bpy.data.actions.new(name)
        arm.animation_data.action = act
        for f, cov, pg in keys:
            for bone, val in (("cover", cov), ("page", pg)):
                pb = arm.pose.bones[bone]
                pb.rotation_euler = (0, math.radians(val), 0)
                pb.keyframe_insert("rotation_euler", frame=f)
        # Page width (bone local X) as it turns: the page "curls" to 45% near vertical so the
        # big page clears the wizard's beard and sleeve. Every clip keys width 1 at both ends.
        pb = arm.pose.bones["page"]
        widths = PAGE_CURL if name == "TurnPage" else [(keys[0][0], 1.0), (keys[-1][0], 1.0)]
        for f, wx in widths:
            pb.scale = (wx, 1.0, 1.0)
            pb.keyframe_insert("scale", frame=f)
        pb.scale = (1.0, 1.0, 1.0)
        for fc in _fcurves(act):
            for kp in fc.keyframe_points:
                kp.interpolation = "BEZIER"
                kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"
            fc.update()
        arm.animation_data.action = None
        track = arm.animation_data.nla_tracks.new()
        track.name = name
        strip = track.strips.new(name, 0, act)
        strip.name = name
        track.mute = False
    for pb in arm.pose.bones:
        pb.rotation_euler = (0, 0, 0)


def _fcurves(act):
    if hasattr(act, "fcurves") and len(getattr(act, "fcurves", [])):
        return list(act.fcurves)
    out = []
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out


# ------------------------------------------------------------------ fx sprites

def fx_sprites():
    size = 128
    out_dir = wc.repo("public", "textures", "fx")
    os.makedirs(out_dir, exist_ok=True)
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    c = (size - 1) / 2
    x, y = (xx - c) / c, (yy - c) / c
    r = np.sqrt(x * x + y * y)

    def save(name, alpha):
        alpha = np.clip(alpha, 0, 1).astype(np.float32)
        rgba = np.dstack([np.ones_like(alpha)] * 3 + [alpha])
        wc.save_array(rgba, os.path.join(out_dir, name))

    glow = np.exp(-(r / 0.42) ** 2) * np.clip(1 - r, 0, 1)
    save("soft-glow.png", glow)

    core = np.exp(-(r / 0.12) ** 2)
    rays = np.exp(-(x / 0.035) ** 2 - (y / 0.62) ** 2) + np.exp(-(y / 0.035) ** 2 - (x / 0.62) ** 2)
    diag = 0.35 * (np.exp(-(((x - y) / 1.414) / 0.03) ** 2 - (((x + y) / 1.414) / 0.32) ** 2)
                   + np.exp(-(((x + y) / 1.414) / 0.03) ** 2 - (((x - y) / 1.414) / 0.32) ** 2))
    halo = 0.35 * np.exp(-(r / 0.35) ** 2)
    save("sparkle.png", (core + rays + diag + halo) * np.clip(1.1 - r, 0, 1))

    def seg_dist(px, py, ax, ay, bx, by):
        vx, vy = bx - ax, by - ay
        t = np.clip(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1)
        return np.sqrt((px - ax - t * vx) ** 2 + (py - ay - t * vy) ** 2)

    d = np.full_like(x, 9.0)
    for k in range(6):
        a = math.pi / 2 + k * math.pi / 3
        ca, sa = math.cos(a), math.sin(a)
        d = np.minimum(d, seg_dist(x, y, 0, 0, 0.86 * ca, 0.86 * sa))
        for s, ln in ((0.38, 0.26), (0.62, 0.18)):
            bx, by = s * ca, s * sa
            for side in (-1, 1):
                b2 = a + side * math.pi / 3
                d = np.minimum(d, seg_dist(x, y, bx, by, bx + ln * math.cos(b2), by + ln * math.sin(b2)))
    hexcore = np.clip(1 - np.abs(r - 0.13) / 0.035, 0, 1)
    flake = np.clip((0.045 - d) / 0.022 + 0.5, 0, 1)
    flake = np.maximum(flake, hexcore)
    flake = np.maximum(flake, 0.25 * np.exp(-((d) / 0.09) ** 2))  # soft bloom
    save("snowflake.png", flake)


# ------------------------------------------------------------------ main

def pose_book(arm, cover=0.0, page=0.0):
    arm.pose.bones["cover"].rotation_euler = (0, math.radians(cover), 0)
    arm.pose.bones["page"].rotation_euler = (0, math.radians(page), 0)


def main():
    scene = wc.reset_scene()
    mats = {
        "wood": wc.material("wood", "#A67647", rough=0.78),
        "gold": wc.material("gold", "#E7B96D", rough=0.55, spec=0.4),
        "orb_glow": wc.material("orb_glow", "#60A5FA", rough=0.25, spec=0.5, emit="#60A5FA", emit_strength=1.6),
        "leather": wc.material("leather", "#7A5232", rough=0.8),
        "paper": wc.material("paper", "#F3E6C8", rough=0.85),
    }
    c_staff = wc.collection("EXPORT_staff")
    c_book = wc.collection("EXPORT_spellbook")
    staff = build_staff(c_staff, mats)
    book = build_spellbook(c_book, mats)
    arm = build_book_rig(c_book, book)
    book_clips(arm)
    print(f"[props] staff tris={wc.tri_count(staff)} spellbook tris={wc.tri_count(book)}")

    os.makedirs(wc.repo("art", "source"), exist_ok=True)
    fx_sprites()
    bpy.ops.wm.save_as_mainfile(filepath=wc.repo("art", "source", "props.blend"))
    render_sheet(scene, staff, book, arm)
    # leave the saved file untouched by the render setup
    print("[props] done")


def render_sheet(scene, staff, book, arm):
    """Staff, closed book, open book, page mid-turn, side by side."""
    cam = wc.studio(scene, res=(520, 720), samples=40)
    for tr in arm.animation_data.nla_tracks:  # pose by hand, not by the clips
        tr.mute = True
    tmp = wc.repo("art", "renders", "_tmp_props.png")
    tiles = []
    arm.location = (5, 0, 0)
    staff.location = (0, 0, 0.306)
    wc.aim_camera(cam, 25, target=(0, 0, 0.42), dist=3.0, height=0.7, ortho=1.0)
    tiles.append(wc.render_to_array(scene, tmp))
    staff.location = (5, 0, 0)
    arm.location = (0, -0.0, 0)
    arm.rotation_euler = (0, 0, math.radians(-90))
    for cov, pg, yaw, ty in ((0, 0, 30, -0.06), (-180, 0, 0, 0.0), (-180, -95, 15, 0.0)):
        pose_book(arm, cov, pg)
        wc.aim_camera(cam, yaw, target=(0, ty, 0.028), dist=1.6, height=1.0, ortho=0.36)
        tiles.append(wc.render_to_array(scene, tmp))
    os.remove(tmp)
    os.makedirs(wc.repo("art", "renders"), exist_ok=True)
    wc.save_array(np.concatenate(tiles, axis=1), wc.repo("art", "renders", "props-sheet.png"))


main()
