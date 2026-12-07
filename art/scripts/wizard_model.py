"""Wizard geometry: quad cages, subdivided, with clay noise, weights and face shape keys.

build(hi, coll, suffix) returns {"head", "hat", "body"} skinned meshes.
Every cage is subdivided once; hi=True uses denser cages (desktop), False lighter (mobile). Weights and shape keys are functions of
the rest position, so both resolutions share the same rig and morph names.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

import wizard_common as wc
import wizard_rig as wr

V = Vector
SHAPE_KEYS = ("blink_L", "blink_R", "smile", "mouth_open", "brow_raise")
MOUTH_C = V((0.0, -0.168, 0.497))


def gauss(d, r):
    return math.exp(-(d / r) ** 2)


# ------------------------------------------------------------------ shape key offsets

def key_offsets(part, co, meta):
    """Return {key: offset} for a head-part vertex at rest position co."""
    out = {}
    side = 1 if co.x >= 0 else -1
    if part.startswith("eye"):
        c = meta["center"]
        rel = co - c
        rz = meta["rz"]
        # blink: squash the bead into a soft downward arc
        xn = rel.x / meta["rx"]
        target_z = c.z - 0.006 - 0.004 * (xn ** 2) + rel.z * 0.10
        blink = V((rel.x * 1.05, rel.y * 0.6 + 0.002, 0)) + V((0, 0, target_z - c.z)) - rel
        out["blink_L" if side > 0 else "blink_R"] = blink
        # smile: the lower lid rises into an upward arc (happy crescent eye). Vertices under the
        # arc are packed just below it and tucked back into the skull, which hides them.
        xc = min(1.0, xn * xn)
        arc = c.z + rz * (-0.62 + 0.40 * (1 - xc))  # middle -0.22 rz, corners -0.62 rz
        if co.z < arc:
            depth = arc - co.z
            new_z = arc - depth * 0.12
            out["smile"] = V((0, 0.35 * depth, new_z - co.z))
    elif part.startswith("hl"):
        out["blink_L" if side > 0 else "blink_R"] = V((0.0055, 0.03, -0.0085))  # tuck behind the closed lid
        out["smile"] = V((0, 0, 0.0015))
    elif part == "brow":
        lift = 0.015 + 0.004 * gauss(abs(co.x) - 0.075, 0.03)
        out["brow_raise"] = V((0, -0.002, lift))
        # smile: relaxed brows (inner ends drop, outer ends lift) instead of the worried rest shape
        ax = abs(co.x)
        out["smile"] = V((0, 0, -0.005 * gauss(ax - 0.03, 0.03) + 0.004 * gauss(ax - 0.115, 0.03)))
    elif part == "moustache":
        ax = abs(co.x)
        # smile: the whole lobe rises with the cheeks and the corners curl up and out
        k = min(1.0, ax / 0.126)
        out["smile"] = V((side * 0.010 * k, -0.002 * k, 0.005 + 0.030 * k ** 1.5))
        out["mouth_open"] = V((0, -0.002, 0.004))
    elif part == "beard":
        d = (co - MOUTH_C).length
        if co.z < MOUTH_C.z + 0.01:
            fall = gauss(d, 0.11)
            out["mouth_open"] = V((0, -0.004 * fall, -0.02 * fall))
        g = gauss(abs(co.x) - 0.1, 0.05) * gauss(co.z - 0.51, 0.06)
        out["smile"] = V((side * 0.006 * g, -0.002 * g, 0.012 * g))
    elif part == "mouth":
        rel = co - MOUTH_C
        out["mouth_open"] = V((rel.x * 0.15, -0.012, rel.z * 2.2 - 0.008))
        out["smile"] = V((rel.x * 0.25, 0, 0.004 * (rel.x / 0.03) ** 2))
    elif part == "skull":
        for sx in (1, -1):
            # apple of the cheek, on the skull surface between the eye and the moustache tip
            cheek = V((0.105 * sx, -0.139, 0.545))
            g = gauss((co - cheek).length, 0.036)
            if g > 0.01:
                out["smile"] = out.get("smile", V()) + V((0.004 * sx, -0.014, 0.012)) * g
    return out


# ------------------------------------------------------------------ helpers

def make(name, bm, mat, coll, level, noise=0.0006, seed=0.0):
    ob = wc.new_object(name, bm, [mat], coll)
    wc.subdivide_apply(ob, level)
    if noise:
        wc.clay_noise(ob, amp=noise, freq=26.0, seed=seed)
    return ob


def ellipsoid(c, r, cuts, rot=None):
    bm = wc.quad_sphere(1.0, cuts)
    m = Matrix.Diagonal((r[0], r[1], r[2], 1.0))
    if rot is not None:
        m = rot.to_4x4() @ m
    wc.transform(bm, Matrix.Translation(c) @ m)
    return bm


def add_keys_and_weights(ob, part, weight_fn, meta=None):
    wr.assign(ob, weight_fn)
    if part is None:
        return
    ob.shape_key_add(name="Basis", from_mix=False)
    keys = {k: ob.shape_key_add(name=k, from_mix=False) for k in SHAPE_KEYS}
    for kb in ob.data.shape_keys.key_blocks:
        kb.value = 0.0  # Blender 5 starts new keys at 1.0
    for v in ob.data.vertices:
        offs = key_offsets(part, v.co.copy(), meta or {})
        for k, off in offs.items():
            keys[k].data[v.index].co = v.co + off


# ------------------------------------------------------------------ parts

def build_head(coll, mats, hi, suffix):
    level = 1
    cuts = 3 if hi else 2
    skin, hair, eye = mats["skin"], mats["hair"], mats["eye"]
    parts = []

    def part(name, bm, mat, kind, meta=None, noise=0.0006, lvl=None, weights=None):
        ob = make(f"{name}{suffix}", bm, mat, coll, level if lvl is None else lvl, noise, seed=len(parts))
        wf = weights or (lambda co, k=kind: wr.head_weights(co, k))
        add_keys_and_weights(ob, kind, wf, meta)
        parts.append(ob)
        return ob

    # skull: slightly pear shaped, fuller cheeks
    bm = wc.quad_sphere(1.0, cuts + 2 if hi else cuts + 1)

    def skull(co):
        x, y, z = co
        r = wr.HEAD_R
        p = V((x * r.x, y * r.y, z * r.z))
        if z < 0:  # fuller jowls under the beard
            p.x *= 1 + 0.06 * (-z)
        return wr.HEAD_C + p

    wc.deform(bm, skull)
    part("skull", bm, skin, "skull", noise=0.0005)
    # ears
    for sx in (1, -1):
        bm = ellipsoid(V((0.183 * sx, 0.01, 0.575)), (0.022, 0.034, 0.045), cuts if hi else 1,
                       Matrix.Rotation(math.radians(-12 * sx), 3, "Y"))
        part(f"ear{sx}", bm, skin, "ear")
    # nose
    bm = ellipsoid(V((0.0, -0.19, 0.548)), (0.036, 0.03, 0.031), cuts)
    part("nose", bm, skin, "nose")
    # eyes and highlights
    for sx, sfx in ((1, "L"), (-1, "R")):
        c = wr.eye_center(sx)
        rad = (0.0165, 0.010, 0.0235)
        bm = ellipsoid(c, rad, 2 if hi else 1)
        part(f"eye_{sfx}", bm, eye, f"eye_{sfx}", {"center": c, "rx": rad[0], "rz": rad[2]}, noise=0)
        hc = c + V((-0.0055, -0.0085, 0.0085))
        bm = ellipsoid(hc, (0.0042, 0.003, 0.0048), 1)
        part(f"hl_{sfx}", bm, mats["highlight"], f"hl_{sfx}", noise=0, lvl=1 if hi else 0)
    # brows: bushy arcs, outer ends droop
    for sx in (1, -1):
        pts = [(0.026, -0.176, 0.649), (0.056, -0.175, 0.656), (0.090, -0.164, 0.651), (0.116, -0.142, 0.634),
               (0.128, -0.124, 0.614)]
        pts = [V((x * sx, y, z)) for x, y, z in pts]
        bm = wc.tube(pts, [0.011, 0.0165, 0.0165, 0.012, 0.007], segments=8 if hi else 6)
        part(f"brow{sx}", bm, hair, "brow", noise=0.0008)
    # moustache: two plump lobes curling up at the tips
    for sx in (1, -1):
        pts = [(0.0, -0.207, 0.527), (0.035, -0.204, 0.517), (0.07, -0.19, 0.505), (0.098, -0.168, 0.503),
               (0.118, -0.148, 0.515), (0.126, -0.138, 0.528)]
        pts = [V((x * sx, y, z)) for x, y, z in pts]
        bm = wc.tube(pts, [0.017, 0.021, 0.019, 0.015, 0.010, 0.005], segments=10 if hi else 6)
        part(f"moustache{sx}", bm, hair, "moustache", noise=0.0008)
    # mouth (hidden until mouth_open)
    bm = ellipsoid(MOUTH_C, (0.026, 0.008, 0.006), 2 if hi else 1)
    part("mouth", bm, eye, "mouth", noise=0)
    # beard: a full sculpted volume from the sideburns to a soft rounded point
    bm = wc.quad_sphere(1.0, cuts + 2 if hi else cuts + 1)

    def beard(co):
        x, y, z = co.normalized()
        zz = (z + 1) / 2  # 0 bottom, 1 top
        width = 0.150 * (0.42 + 0.58 * math.sin(min(1.0, zz * 1.25) * math.pi / 2))
        px = x * width
        pz = 0.44 + z * 0.122
        # wavy clumps along the lower edge
        if z < -0.2:
            pz -= 0.012 * (0.5 + 0.5 * math.cos(x * math.pi * 3.0)) * smooth01(-0.2, -0.9, z)
        depth = 0.075 * (0.65 + 0.35 * math.cos((zz - 0.45) * 2.4))
        py = -0.135 + y * depth
        # top half wraps back along the jaw to the ears (sideburns)
        wrap = smooth01(0.1, 0.9, z) * abs(x) ** 1.4
        py += 0.12 * wrap
        pz += 0.07 * wrap
        # pull the very top in under the moustache
        if z > 0.6 and abs(x) < 0.5:
            py += 0.03 * smooth01(0.6, 1.0, z) * (1 - abs(x) * 2)
        return V((px, py, pz))

    wc.deform(bm, beard)
    part("beard", bm, hair, "beard", noise=0.0012)
    head = wc.join(parts, f"wizard_head{suffix}")
    return head


def smooth01(e0, e1, x):
    return wr.smooth(e0, e1, x)


def build_hat(coll, mats, hi, suffix):
    level = 1
    seg = 24 if hi else 12
    prof = [(0.150, 0.690), (0.228, 0.684), (0.246, 0.692), (0.247, 0.699), (0.236, 0.706),
            (0.200, 0.709), (0.178, 0.714)]
    n = 14 if hi else 8
    for i in range(1, n + 1):
        t = i / n
        z = 0.714 + (wr.HAT_TIP_Z - 0.714) * t
        r = 0.178 * (1 - t) ** 1.12 + 0.004
        r *= 1 + 0.035 * math.sin(t * math.pi * 3.0)  # soft cloth folds
        prof.append((r, z))
    prof[-1] = (0.0, wr.HAT_TIP_Z + 0.006)
    bm = wc.lathe(prof[:-1], segments=seg, cap_bottom=True, cap_top=True)
    # replace the top cap with a pole at the true tip
    wc.deform(bm, wr.hat_bend)
    hat = make(f"hat{suffix}", bm, mats["hat"], coll, level, noise=0.0008, seed=7)
    band_prof = [(0.1795, 0.712), (0.1835, 0.716), (0.1795, 0.745), (0.1645, 0.75)]
    bm = wc.lathe([(0.178, 0.711), (0.1825, 0.715), (0.181, 0.742), (0.172, 0.748)], segments=seg,
                  cap_bottom=False, cap_top=False)
    wc.deform(bm, wr.hat_bend)
    band = make(f"hatband{suffix}", bm, mats["gold"], coll, level, noise=0.0004, seed=8)
    del band_prof
    for ob in (hat, band):
        wr.assign(ob, wr.hat_weights)
    return wc.join([hat, band], f"wizard_hat{suffix}")


def build_body(coll, mats, hi, suffix):
    level = 1
    seg = 24 if hi else 14
    robe_m, gold, leather = mats["robe"], mats["gold"], mats["leather"]
    sy = 0.9
    parts = []

    def part(name, bm, mat, fn, noise=0.0007, lvl=None):
        ob = make(f"{name}{suffix}", bm, mat, coll, level if lvl is None else lvl, noise, seed=len(parts) + 20)
        wr.assign(ob, fn)
        parts.append(ob)
        return ob

    robe = [(0.200, 0.030), (0.212, 0.050), (0.206, 0.090), (0.192, 0.160), (0.178, 0.220), (0.172, 0.260),
            (0.164, 0.300), (0.152, 0.340), (0.132, 0.380), (0.102, 0.415), (0.060, 0.442), (0.020, 0.452)]
    bm = wc.lathe(robe, segments=seg, sy=sy)
    part("robe", bm, robe_m, wr.robe_weights)
    bm = wc.lathe([(0.201, 0.029), (0.2135, 0.034), (0.2155, 0.050), (0.2115, 0.064), (0.204, 0.067)],
                  segments=seg, cap_bottom=False, cap_top=False, sy=sy)
    part("hemtrim", bm, gold, wr.hem_weights)
    bm = wc.lathe([(0.170, 0.214), (0.1805, 0.218), (0.1835, 0.235), (0.1805, 0.252), (0.169, 0.256)],
                  segments=seg, cap_bottom=False, cap_top=False, sy=sy)
    part("belt", bm, leather, wr.hem_weights)
    bm = wc.rounded_box(0.046, 0.014, 0.036, 0.3)
    wc.transform(bm, Matrix.Translation((0, -0.1835 * sy - 0.004, 0.235)))
    part("buckle", bm, gold, wr.hem_weights, lvl=1 if hi else 0)
    # boots
    for sx, sfx in ((1, "L"), (-1, "R")):
        bm = wc.quad_sphere(1.0, 3 if hi else 2)

        def boot(co, sx=sx):
            x, y, z = co
            p = V((0.07 * sx + x * 0.047, -0.125 + y * 0.078, 0.040 + z * 0.042))
            if p.z < 0.0012:
                p.z = 0.0012 - (0.0012 - p.z) * 0.12  # flat sole on the floor (clay noise stays above 0)
            if y < -0.5:
                p.z += 0.008 * (-y - 0.5) * 2 * max(0.0, z + 0.4)  # toe turns up a little
            return p

        wc.deform(bm, boot)
        ob = part(f"boot_{sfx}", bm, leather, lambda co, s=sfx: {f"foot_{s}": 1.0})
        # subdivision rounds the sole back up: drop it onto the floor and flatten it
        lo = min(v.co.z for v in ob.data.vertices)
        for v in ob.data.vertices:
            z = v.co.z - lo + 0.0002
            if z < 0.005:
                z = 0.0002 + (z - 0.0002) * 0.2
            v.co.z = z
        ob.data.update()
    # sleeves, cuffs and mitten hands
    for side, sfx in ((1, "L"), (-1, "R")):
        s, e, w, d = wr.arm_points(side)
        start = s - d * 0.05
        # bell sleeve with an inward lip at the cuff, so the end cap is a small dark-blue ring
        pts = [start, s - d * 0.01, s + d * 0.04, e, e + d * 0.05, w - d * 0.016, w - d * 0.004, w + d * 0.002]
        radii = [0.050, 0.053, 0.050, 0.047, 0.052, 0.061, 0.058, 0.044]
        bm = wc.tube(pts, radii, segments=12 if hi else 8, cap_start=True, cap_end=True)
        part(f"sleeve_{sfx}", bm, robe_m, wr.sleeve_weights)
        # cuff trim: an open ring hugging the sleeve end (no caps, or it renders as a gold disc)
        cuff = [w - d * 0.024, w - d * 0.014, w - d * 0.004]
        bm = wc.tube(cuff, [0.0605, 0.0655, 0.0605], segments=12 if hi else 8, cap_start=False, cap_end=False)
        part(f"cuff_{sfx}", bm, gold, lambda co, s=sfx: {f"forearm_{s}": 1.0})
        m, hc = wr.hand_frame(side)
        rot = m
        bm = ellipsoid(hc, (0.035, 0.041, 0.029), 3 if hi else 2, rot)
        part(f"hand_{sfx}", bm, mats["skin"], lambda co, s=sfx: {f"hand_{s}": 1.0}, noise=0.0004)
        thumb_c = hc + m.col[0] * (0.028 * side) + m.col[1] * (-0.006) + m.col[2] * 0.010
        trot = m @ Matrix.Rotation(math.radians(-25 * side), 3, "Z")
        bm = ellipsoid(thumb_c, (0.014, 0.022, 0.014), 2 if hi else 1, trot)
        part(f"thumb_{sfx}", bm, mats["skin"], lambda co, s=sfx: {f"hand_{s}": 1.0}, noise=0.0003)
    return wc.join(parts, f"wizard_body{suffix}")


def build(hi, coll, suffix, mats):
    head = build_head(coll, mats, hi, suffix)
    hat = build_hat(coll, mats, hi, suffix)
    body = build_body(coll, mats, hi, suffix)
    return {"head": head, "hat": hat, "body": body}


def materials():
    return {
        "skin": wc.material("skin", "#F2C9A8", rough=0.72),
        "hair": wc.material("beard", "#F8FAFC", rough=0.8),
        "eye": wc.material("eye", "#17233D", rough=0.35, spec=0.5),
        "highlight": wc.material("eye_highlight", "#FFFFFF", rough=0.4, emit="#FFFFFF", emit_strength=0.6),
        "robe": wc.material("robe", "#4275C5", rough=0.78),
        "hat": wc.material("hat", "#3A66B0", rough=0.78),
        "gold": wc.material("gold_trim", "#E7B96D", rough=0.55, spec=0.4),
        "leather": wc.material("leather", "#7A5232", rough=0.8),
    }
