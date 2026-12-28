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
        target_z = c.z - 0.004 - 0.010 * (xn ** 2) + rel.z * 0.12
        blink = V((rel.x * 1.05, rel.y * 0.6 - 0.001, 0)) + V((0, 0, target_z - c.z)) - rel
        if part.startswith("eyein"):  # iris and pupil slip behind the closed lid line
            blink.y += 0.022
        out["blink_L" if side > 0 else "blink_R"] = blink
        # smile: the lower lid rises into an upward arc (happy crescent eye). Vertices under the
        # arc are packed just below it and tucked back into the skull, which hides them.
        xc = min(1.0, xn * xn)
        arc = c.z + rz * (-0.80 + 0.34 * (1 - xc))  # middle -0.46 rz, corners -0.80 rz
        if co.z < arc:
            depth = arc - co.z
            new_z = arc - depth * 0.12
            tuck = 1.1 if part.startswith("eyein") else 0.35
            out["smile"] = V((0, tuck * depth, new_z - co.z))
    elif part.startswith("hl"):
        out["blink_L" if side > 0 else "blink_R"] = V((0.0055, 0.03, -0.0085))  # tuck behind the closed lid
        # the small low catch-light would float under the smiling eye: it tucks away
        out["smile"] = V((0, 0.03, 0.004)) if part.startswith("hl2") else V((0, 0, 0.0015))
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


# ------------------------------------------------------------------ look

# role -> (material, colour). The clay's colours live in one vertex colour attribute ("Col"), so one
# material carries skin, cloth, hair, blush, gradients and baked occlusion. The other four materials have
# a fixed colour: Blender 5.2's glTF exporter writes white vertex colours for every material after the
# first of a mesh, which leaves a fixed base colour untouched.
LOOK = {
    "skin": ("clay", "#F4C9A9"), "hair": ("clay", "#F8FAFD"), "robe": ("clay", "#4275C5"),
    "hat": ("clay", "#3A66B0"), "collar": ("clay", "#31579A"), "leather": ("clay", "#7A5232"),
    "sole": ("clay", "#53361F"), "gold": ("trim", "#EDBE6C"), "eye": ("eye", "#131C33"),
    "iris": ("iris", "#4C8DEB"), "pupil": ("eye", "#131C33"), "highlight": ("highlight", "#FFFFFF"),
    "potion": ("iris", "#4C8DEB"), "cork": ("clay", "#B98A55"),
}
BLUSH = "#EF8E7C"


def lin(hexcol):
    return V(wc.srgb(hexcol)[:3])


def mixc(a, b, t):
    t = min(1.0, max(0.0, t))
    return a * (1 - t) + b * t


def paint(ob, fn):
    """fn(co) -> linear rgb, stored per vertex."""
    me = ob.data
    attr = me.color_attributes.get("Col") or me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for v in me.vertices:
        attr.data[v.index].color = (*fn(v.co), 1.0)
    me.color_attributes.active_color = attr


def tint(role):
    """The colour function of a role: flat, or a soft gradient that gives the clay some depth."""
    base = lin(LOOK[role][1])
    if role == "skin":
        blush = lin(BLUSH)

        def skin(co):
            c = base
            for sx in (1, -1):
                c = mixc(c, blush, 0.62 * gauss((co - V((0.122 * sx, -0.128, 0.553))).length, 0.030))
                c = mixc(c, blush, 0.45 * gauss((co - V((0.205 * sx, 0.0, 0.572))).length, 0.026))
            return mixc(c, blush, 0.50 * gauss((co - V((0.0, -0.225, 0.548))).length, 0.030))
        return skin
    if role == "hat":
        return lambda co: mixc(base * 0.90, base * 1.22, smooth01(0.72, 1.02, co.z))
    if role == "robe":
        return lambda co: mixc(base * 0.84, base * 1.08, smooth01(0.05, 0.36, co.z))
    return lambda co: base


# ------------------------------------------------------------------ helpers

def make(name, bm, role, mats, coll, level, noise=0.0006, seed=0.0):
    ob = wc.new_object(name, bm, [mats[LOOK[role][0]]], coll)
    wc.subdivide_apply(ob, level)
    if noise:
        wc.clay_noise(ob, amp=noise, freq=26.0, seed=seed)
    paint(ob, tint(role))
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


def smooth01(e0, e1, x):
    return wr.smooth(e0, e1, x)


def interp(prof, z):
    """Radius of a (radius, z) profile at height z."""
    for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
        if z0 <= z <= z1 and z1 > z0:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return prof[0][0] if z < prof[0][1] else prof[-1][0]


def star_patch(surf, size, turn=0.0, height=0.003, points=5):
    """A puffy star laid on a surface. surf(u, v, h) -> point; u and v in metres."""
    bm = bmesh.new()
    n = points * 2
    rings = []
    for scale, h in ((1.0, -0.002), (0.97, height * 0.55), (0.55, height)):
        ring = []
        for i in range(n):
            a = turn + math.pi / 2 + math.pi * i / points
            r = size * scale * (1.0 if i % 2 == 0 else 0.44)
            ring.append(bm.verts.new(surf(r * math.cos(a), r * math.sin(a), h)))
        rings.append(ring)
    top = bm.verts.new(surf(0, 0, height * 1.15))
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            k = (i + 1) % n
            bm.faces.new((a[i], a[k], b[k], b[i]))
    for i in range(n):
        bm.faces.new((rings[-1][i], rings[-1][(i + 1) % n], top))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def moon_patch(surf, size, turn=0.0, height=0.003, steps=12):
    """A puffy crescent laid on a surface."""
    bm = bmesh.new()
    rows = []
    for i in range(steps + 1):
        a = math.radians(38 + 284 * i / steps)
        out = V((math.cos(a), math.sin(a), 0)) * size
        b = math.radians(68 + 224 * i / steps)
        inn = V((0.42 * size + math.cos(b) * size * 0.76, math.sin(b) * size * 0.76, 0))
        row = []
        for t, h in ((0.0, -0.002), (0.18, height * 0.8), (0.5, height), (0.82, height * 0.8), (1.0, -0.002)):
            q = Matrix.Rotation(turn, 3, "Z") @ out.lerp(inn, t)
            row.append(bm.verts.new(surf(q.x, q.y, h)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(4):
            bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def plane_surf(c, right, up, out):
    return lambda u, v, h: c + right * u + up * v + out * h


# ------------------------------------------------------------------ head

EYE_RAD = (0.0290, 0.0125, 0.0385)


def build_head(coll, mats, hi, suffix):
    cuts = 3 if hi else 2
    parts = []

    def part(name, bm, role, kind, meta=None, noise=0.0006, lvl=1):
        ob = make(f"{name}{suffix}", bm, role, mats, coll, lvl, noise, seed=len(parts))
        add_keys_and_weights(ob, kind, lambda co, k=kind: wr.head_weights(co, k), meta)
        parts.append(ob)
        return ob

    # skull: slightly pear shaped, full cheeks (dense enough for a soft blush)
    bm = wc.quad_sphere(1.0, 7 if hi else 4)

    def skull(co):
        x, y, z = co
        r = wr.HEAD_R
        p = V((x * r.x, y * r.y, z * r.z))
        if z < 0:  # fuller jowls under the beard
            p.x *= 1 + 0.06 * (-z)
        p = wr.HEAD_C + p
        for sx in (1, -1):  # apple cheeks
            g = gauss((p - V((0.118 * sx, -0.135, 0.552))).length, 0.040)
            p += V((0.004 * sx, -0.007, 0.0)) * g
        return p

    wc.deform(bm, skull)
    part("skull", bm, "skin", "skull", noise=0.0004)
    for sx in (1, -1):  # ears: a cupped shell with an inner fold
        rot = Matrix.Rotation(math.radians(-14 * sx), 3, "Y")
        part(f"ear{sx}", ellipsoid(V((0.188 * sx, 0.004, 0.578)), (0.024, 0.036, 0.047), cuts if hi else 1, rot),
             "skin", "ear")
        if hi:
            part(f"earin{sx}", ellipsoid(V((0.203 * sx, -0.010, 0.577)), (0.012, 0.020, 0.028), 2, rot), "skin", "ear")
    # nose: a round button with soft nostril wings
    part("nose", ellipsoid(V((0.0, -0.196, 0.549)), (0.037, 0.034, 0.032), cuts), "skin", "nose")
    for sx in (1, -1) if hi else ():
        part(f"nostril{sx}", ellipsoid(V((0.027 * sx, -0.188, 0.541)), (0.016, 0.018, 0.015), 2), "skin", "nose")

    # eyes: a big dark bead, a blue iris that glows low, the pupil and two catch-lights
    for sx, sfx in ((1, "L"), (-1, "R")):
        c = wr.eye_center(sx)
        meta = {"center": c, "rx": EYE_RAD[0], "rz": EYE_RAD[2]}
        part(f"eye_{sfx}", ellipsoid(c, EYE_RAD, 3 if hi else 2), "eye", f"eye_{sfx}", meta, noise=0)
        part(f"iris_{sfx}", ellipsoid(c + V((0, -0.0006, -0.0035)), (0.0225, 0.0131, 0.0295), 3 if hi else 2),
             "iris", f"eyein_{sfx}", meta, noise=0)
        part(f"pupil_{sfx}", ellipsoid(c + V((0, -0.0012, 0.0005)), (0.0170, 0.0137, 0.0218), 3 if hi else 2),
             "pupil", f"eyein_{sfx}", meta, noise=0)
        for name, off, r in (("hl", (-0.0090, -0.0122, 0.0140), (0.0086, 0.0038, 0.0098)),
                             ("hl2", (0.0098, -0.0116, -0.0150), (0.0042, 0.0028, 0.0048))):
            part(f"{name}_{sfx}", ellipsoid(c + V(off), r, 1), "highlight", f"{name}_{sfx}", noise=0)

    # brows: plump, friendly arcs, each made of a body and an outer tuft
    for sx in (1, -1):
        pts = [(0.024, -0.182, 0.664), (0.056, -0.180, 0.676), (0.092, -0.167, 0.672), (0.121, -0.145, 0.654),
               (0.137, -0.124, 0.630)]
        bm = wc.tube([V((x * sx, y, z)) for x, y, z in pts], [0.011, 0.0185, 0.0195, 0.015, 0.006],
                     segments=10 if hi else 6)
        part(f"brow{sx}", bm, "hair", "brow", noise=0.0008)
        if hi:
            pts = [(0.090, -0.174, 0.684), (0.120, -0.156, 0.676), (0.146, -0.132, 0.660)]
            bm = wc.tube([V((x * sx, y, z)) for x, y, z in pts], [0.010, 0.0115, 0.004], segments=8)
            part(f"browtuft{sx}", bm, "hair", "brow", noise=0.0006)

    # moustache: two plump lobes with curled tips and a second lock under each
    for sx in (1, -1):
        pts = [(0.0, -0.216, 0.524), (0.036, -0.214, 0.515), (0.074, -0.200, 0.503), (0.106, -0.178, 0.502),
               (0.130, -0.156, 0.517), (0.138, -0.144, 0.537), (0.128, -0.146, 0.549)]
        bm = wc.tube([V((x * sx, y, z)) for x, y, z in pts], [0.017, 0.0245, 0.0235, 0.0185, 0.0125, 0.0085, 0.004],
                     segments=12 if hi else 7)
        part(f"moustache{sx}", bm, "hair", "moustache", noise=0.0008)
        if hi:
            pts = [(0.012, -0.217, 0.509), (0.046, -0.212, 0.496), (0.082, -0.194, 0.487), (0.108, -0.172, 0.490)]
            bm = wc.tube([V((x * sx, y, z)) for x, y, z in pts], [0.012, 0.0165, 0.0135, 0.004], segments=10)
            part(f"moustacheb{sx}", bm, "hair", "moustache", noise=0.0006)
    part("mouth", ellipsoid(MOUTH_C, (0.026, 0.008, 0.006), 2 if hi else 1), "pupil", "mouth", noise=0)

    # beard: one full volume with carved, gently waving locks that end in soft points
    strands = 3.5

    def lock(x, z):  # 0 in a groove, 1 on the crest of a lock
        return abs(math.cos(math.pi * strands * (x * (1 + 0.10 * z) + 0.05 * math.sin(z * 4.2)))) ** 0.7

    def beard(co):
        x, y, z = co.normalized()
        zz = (z + 1) / 2  # 0 bottom, 1 top
        width = 0.158 * (0.44 + 0.56 * math.sin(min(1.0, zz * 1.25) * math.pi / 2))
        px = x * width
        pz = 0.436 + z * 0.126
        crest = lock(x, z)
        low = smooth01(0.45, -0.35, z)
        front = smooth01(0.25, -0.35, y)
        if z < -0.2:
            pz -= 0.026 * (crest - 0.35) * smooth01(-0.2, -0.9, z)
        depth = 0.080 * (0.65 + 0.35 * math.cos((zz - 0.45) * 2.4))
        py = -0.135 + y * depth - 0.0125 * (crest - 0.6) * low * front
        wrap = smooth01(0.1, 0.9, z) * abs(x) ** 1.4  # sideburns back along the jaw
        py += 0.12 * wrap
        pz += 0.07 * wrap
        if z > 0.6 and abs(x) < 0.5:  # the very top tucks in under the moustache
            py += 0.03 * smooth01(0.6, 1.0, z) * (1 - abs(x) * 2)
        return V((px, py, pz))

    bm = wc.deform(wc.quad_sphere(1.0, 14 if hi else 6), beard)
    ob = part("beard", bm, "hair", "beard", noise=0.0008)
    white, cool = lin(LOOK["hair"][1]), lin("#C9D6EC")
    paint(ob, lambda co: mixc(white, cool, 0.55 * smooth01(0.42, 0.31, co.z)))

    # hair: chunky locks from under the hat round the back of the head, flicking out at the nape
    n = 11 if hi else 8
    for i in range(n):
        phi = math.radians(-84 + 168 * i / (n - 1))
        d = V((math.sin(phi), math.cos(phi), 0))
        drop = 0.012 * (i % 2)
        pts = []
        for z, extra in ((0.690, 0.000), (0.640, 0.004), (0.580, 0.006), (0.520, 0.006), (0.474 - drop, 0.010),
                         (0.446 - drop, 0.026)):
            k = math.sqrt(max(0.05, 1 - ((max(z, 0.49) - wr.HEAD_C.z) / wr.HEAD_R.z) ** 2))
            sway = 0.010 * math.sin((0.69 - z) * 26 + i * 1.7) * smooth01(0.66, 0.54, z)  # each lock waves its own way
            pts.append(V((d.x * (wr.HEAD_R.x * k + extra) + d.y * sway, d.y * (wr.HEAD_R.y * k + extra) - d.x * sway, z)))
        w = 0.035 if hi else 0.043
        bm = wc.tube(pts, [w * 0.8, w, w, w * 0.95, w * 0.70, w * 0.18], segments=8 if hi else 6)
        ob = part(f"lock{i}", bm, "hair", "hair", noise=0.0008)
        paint(ob, lambda co: mixc(white, cool, 0.45 * smooth01(0.53, 0.43, co.z)))
    return wc.join(parts, f"wizard_head{suffix}")


# ------------------------------------------------------------------ hat

def hat_profile(hi):
    prof = [(0.150, 0.690), (0.232, 0.683), (0.254, 0.690), (0.256, 0.699), (0.244, 0.707),
            (0.202, 0.710), (0.178, 0.714)]
    n = 18 if hi else 8
    for i in range(1, n + 1):
        t = i / n
        z = 0.714 + (wr.HAT_TIP_Z - 0.714) * t
        r = 0.178 * (1 - t) ** 1.08 + 0.005
        r *= 1 + 0.055 * math.sin(t * math.pi * 4.2) * smooth01(0.12, 0.3, t)  # slouchy cloth folds
        prof.append((r, z))
    prof[-1] = (0.0, wr.HAT_TIP_Z + 0.006)
    return prof


def hat_shape(p):
    """The straight hat onto the floppy one: a soft wave in the brim, then the bend and the tilt."""
    p = V(p)
    r = math.hypot(p.x, p.y)
    if r > 0.185 and p.z < 0.72:
        a = math.atan2(p.y, p.x)
        p.z += 0.011 * math.cos(3 * a + 0.9) * smooth01(0.185, 0.25, r)
    return wr.hat_bend(p)


def hat_surf(prof, deg, z0):
    """Patch frame on the hat: deg from the front (toward his left), height z0."""
    upper = prof[6:]

    def surf(u, v, h):
        z = z0 + v * 0.93
        r = interp(upper, z)
        a = math.radians(-90 + deg) + u / max(r, 0.03)
        return hat_shape(V(((r + h) * math.cos(a), (r + h) * math.sin(a), z)))
    return surf


def build_hat(coll, mats, hi, suffix):
    seg = 32 if hi else 16
    prof = hat_profile(hi)
    parts = []

    def part(name, bm, role, noise=0.0004, lvl=1, weights=wr.hat_weights):
        ob = make(f"{name}{suffix}", bm, role, mats, coll, lvl, noise, seed=len(parts) + 7)
        wr.assign(ob, weights)
        parts.append(ob)
        return ob

    rigid = lambda co: {"head": 1.0}  # noqa: E731
    part("hat", wc.deform(wc.lathe(prof[:-1], segments=seg), hat_shape), "hat", noise=0.0008)
    part("hatband", wc.deform(wc.lathe([(0.178, 0.711), (0.1850, 0.715), (0.1835, 0.744), (0.171, 0.749)], segments=seg,
                                       cap_bottom=False, cap_top=False), hat_shape), "collar")
    for z, r in ((0.716, 0.1850), (0.745, 0.1795)):  # two gold cords on the band
        ring = [(r - 0.004, z - 0.004), (r + 0.0030, z - 0.003), (r + 0.0030, z + 0.003), (r - 0.004, z + 0.004)]
        part(f"cord{z}", wc.deform(wc.lathe(ring, segments=seg, cap_bottom=False, cap_top=False), hat_shape), "gold")
    rim = [(0.249, 0.6885), (0.2585, 0.690), (0.2595, 0.6985), (0.250, 0.7035)]  # gold piping round the brim
    part("brimtrim", wc.deform(wc.lathe(rim, segments=seg, cap_bottom=False, cap_top=False), hat_shape), "gold",
         weights=rigid)
    # the big star on the band, then stars and moons sewn on the cone
    band = lambda u, v, h: hat_shape(V(((0.184 + h) * math.sin(u / 0.184), -(0.184 + h) * math.cos(u / 0.184),  # noqa: E731
                                        0.7305 + v)))
    part("bandstar", star_patch(band, 0.034, height=0.009), "gold", weights=rigid, noise=0)
    for kind, deg, z, size, turn in (("star", -34, 0.815, 0.021, 0.2), ("moon", 20, 0.830, 0.027, 0.5),
                                     ("star", 58, 0.785, 0.017, -0.2), ("star", -4, 0.900, 0.0145, 0.1),
                                     ("moon", -86, 0.800, 0.024, 2.6), ("star", 104, 0.830, 0.021, 0.3),
                                     ("star", 150, 0.790, 0.022, 0.0), ("moon", -160, 0.820, 0.026, 0.4),
                                     ("star", -125, 0.860, 0.016, 0.3)):
        fn = star_patch if kind == "star" else moon_patch
        part(f"{kind}{deg}", fn(hat_surf(prof, deg, z), size * 1.25, turn), "gold", noise=0, lvl=1 if hi else 0)
    # a little star charm hanging from the curled tip
    tip = wr.hat_centerline(wr.HAT_TIP_Z - 0.022)
    tipw = lambda co: {"hat_03": 1.0}  # noqa: E731
    part("charmcord", wc.tube([tip + V((0, 0, 0.004)), tip + V((0.004, -0.002, -0.014)), tip + V((0.004, -0.003, -0.030))],
                              [0.0032, 0.0028, 0.0028], segments=6), "gold", weights=tipw, noise=0, lvl=0)
    c = tip + V((0.004, -0.003, -0.050))
    for back in (1, -1):
        surf = plane_surf(c, V((back, 0, 0)), V((0, 0, 1)), V((0, -back, 0)))
        part(f"charm{back}", star_patch(surf, 0.024, height=0.007), "gold", weights=tipw, noise=0)
    return wc.join(parts, f"wizard_hat{suffix}")


# ------------------------------------------------------------------ body

ROBE_SY = 0.9
ROBE = [(0.206, 0.030), (0.219, 0.050), (0.212, 0.090), (0.196, 0.160), (0.180, 0.220), (0.173, 0.260),
        (0.165, 0.300), (0.153, 0.340), (0.133, 0.380), (0.102, 0.415), (0.060, 0.442), (0.020, 0.452)]


def drape(p):
    """Soft cloth folds: none at the belt, deepest at the hem."""
    p = V(p)
    a = math.atan2(p.y / ROBE_SY, p.x)
    k = 0.050 * smooth01(0.215, 0.05, p.z)
    f = 1 + k * (0.65 * math.cos(9 * a + 0.4) + 0.35 * math.cos(5 * a - 1.1))
    return V((p.x * f, p.y * f, p.z))


def robe_surf(deg, z0):
    def surf(u, v, h):
        z = z0 + v
        r = interp(ROBE, z)
        a = math.radians(-90 + deg) + u / r
        return drape(V(((r + h) * math.cos(a), (r + h) * math.sin(a) * ROBE_SY, z)))
    return surf


def build_body(coll, mats, hi, suffix):
    seg = 36 if hi else 18
    parts = []

    def part(name, bm, role, fn, noise=0.0007, lvl=1):
        ob = make(f"{name}{suffix}", bm, role, mats, coll, lvl, noise, seed=len(parts) + 20)
        wr.assign(ob, fn)
        parts.append(ob)
        return ob

    def ring(prof, dy=True):
        bm = wc.lathe(prof, segments=seg, cap_bottom=False, cap_top=False, sy=ROBE_SY)
        return wc.deform(bm, drape) if dy else bm

    part("robe", wc.deform(wc.lathe(ROBE, segments=seg, sy=ROBE_SY), drape), "robe", wr.robe_weights)
    part("hemtrim", ring([(0.207, 0.029), (0.2205, 0.034), (0.2225, 0.050), (0.2185, 0.064), (0.210, 0.067)]),
         "gold", wr.hem_weights)
    part("hemcord", ring([(0.209, 0.0765), (0.2165, 0.078), (0.2160, 0.0835), (0.208, 0.085)]), "gold", wr.hem_weights,
         noise=0.0003)
    part("belt", ring([(0.172, 0.214), (0.1835, 0.218), (0.1865, 0.235), (0.1835, 0.252), (0.171, 0.256)], False),
         "leather", wr.hem_weights)
    # a rolled hood collar round the neck
    bm = wc.lathe([(0.070, 0.405), (0.108, 0.398), (0.130, 0.412), (0.126, 0.434), (0.098, 0.446), (0.064, 0.440)],
                  segments=seg // 2, sy=ROBE_SY)
    part("collar", wc.deform(bm, lambda p: V((p.x, p.y * (1.12 if p.y > 0 else 1.0), p.z + 0.10 * max(0, p.y)))),
         "collar", wr.robe_weights)
    # buckle: a gold frame with a star
    surf = plane_surf(V((0, -0.1865 * ROBE_SY - 0.001, 0.235)), V((1, 0, 0)), V((0, 0, 1)), V((0, -1, 0)))
    bm = wc.rounded_box(0.056, 0.013, 0.046, 0.3)
    wc.transform(bm, Matrix.Translation(surf(0, 0, 0.001)))
    part("buckle", bm, "gold", wr.hem_weights)
    part("bucklestar", star_patch(lambda u, v, h: surf(u, v, h + 0.0075), 0.017, height=0.0035), "robe", wr.hem_weights,
         noise=0)
    # stars and moons sewn on the robe
    for kind, deg, z, size, turn in (("star", -26, 0.150, 0.019, 0.2), ("moon", 14, 0.128, 0.023, 0.4),
                                     ("star", 40, 0.175, 0.015, -0.2), ("star", -62, 0.115, 0.016, 0.1),
                                     ("star", 72, 0.120, 0.020, 0.2), ("moon", 108, 0.155, 0.022, 0.8),
                                     ("star", 145, 0.120, 0.020, 0.0), ("star", 178, 0.165, 0.024, 0.0),
                                     ("moon", -145, 0.125, 0.024, 0.3), ("star", -105, 0.160, 0.018, 0.2),
                                     ("moon", 180, 0.330, 0.034, 0.5)):
        fn = star_patch if kind == "star" else moon_patch
        part(f"{kind}{deg}{z}", fn(robe_surf(deg, z), size * 1.2, turn), "gold", wr.hem_weights, noise=0, lvl=1 if hi else 0)
    # a pouch and a potion on the belt
    pouch = robe_surf(-46, 0.205)
    part("pouch", ellipsoid(pouch(0, 0, 0.012), (0.030, 0.022, 0.032), 3 if hi else 2), "leather", wr.hem_weights)
    part("pouchflap", ellipsoid(pouch(0, 0.013, 0.016), (0.031, 0.023, 0.019), 2), "sole", wr.hem_weights)
    part("pouchpin", ellipsoid(pouch(0, 0.002, 0.040), (0.006, 0.006, 0.006), 1), "gold", wr.hem_weights, noise=0)
    vial = robe_surf(50, 0.196)(0, 0, 0.016)
    part("vial", ellipsoid(vial, (0.020, 0.020, 0.022), 2), "potion", wr.hem_weights, noise=0)
    part("vialneck", wc.tube([vial + V((0, 0, 0.014)), vial + V((0, 0, 0.034))], [0.0085, 0.0085], segments=8), "potion",
         wr.hem_weights, noise=0)
    part("vialcork", wc.tube([vial + V((0, 0, 0.031)), vial + V((0, 0, 0.044))], [0.0092, 0.0080], segments=8), "cork",
         wr.hem_weights, noise=0)
    # boots: round toes that curl up, a sole and a gold button
    for sx, sfx in ((1, "L"), (-1, "R")):
        foot = lambda co, s=sfx: {f"foot_{s}": 1.0}  # noqa: E731

        def boot(co, sx=sx, grow=1.0):
            x, y, z = co
            p = V((0.07 * sx + x * 0.051 * grow, -0.128 + y * 0.084 * grow, 0.043 + z * 0.044))
            if p.z < 0.0012:
                p.z = 0.0012 - (0.0012 - p.z) * 0.12  # flat sole on the floor
            if y < -0.45:
                p.z += 0.030 * smooth01(-0.45, -1.0, y) * max(0.0, z + 0.5)  # the toe curls up
            return p

        ob = part(f"boot_{sfx}", wc.deform(wc.quad_sphere(1.0, 4 if hi else 2), boot), "leather", foot)
        lo = min(v.co.z for v in ob.data.vertices)
        for v in ob.data.vertices:  # subdivision rounds the sole back up: drop it onto the floor
            z = v.co.z - lo + 0.0002
            v.co.z = 0.0002 + (z - 0.0002) * 0.2 if z < 0.005 else z
        ob.data.update()
        sole, tan = lin(LOOK["sole"][1]), lin(LOOK["leather"][1])
        paint(ob, lambda co: mixc(sole, tan, smooth01(0.010, 0.016, co.z)))
        part(f"bootpin_{sfx}", ellipsoid(V((0.07 * sx, -0.196, 0.058)), (0.009, 0.007, 0.009), 1), "gold", foot, noise=0)
    # sleeves, cuffs and mitten hands
    for side, sfx in ((1, "L"), (-1, "R")):
        s, e, w, d = wr.arm_points(side)
        fore = lambda co, s=sfx: {f"forearm_{s}": 1.0}  # noqa: E731
        hand = lambda co, s=sfx: {f"hand_{s}": 1.0}  # noqa: E731
        # bell sleeve with an inward lip at the cuff, so the end cap is a small dark-blue ring
        pts = [s - d * 0.05, s - d * 0.01, s + d * 0.04, e, e + d * 0.05, w - d * 0.016, w - d * 0.004, w + d * 0.002]
        bm = wc.tube(pts, [0.050, 0.055, 0.052, 0.048, 0.054, 0.065, 0.062, 0.044], segments=16 if hi else 9)
        part(f"sleeve_{sfx}", bm, "robe", wr.sleeve_weights)
        for name, off, r in (("cuff", 0.014, 0.0690), ("cuffcord", 0.034, 0.0640)):
            t = 0.010 if name == "cuff" else 0.004
            pts = [w - d * (off + t), w - d * off, w - d * (off - t)]
            bm = wc.tube(pts, [r - 0.006, r, r - 0.006], segments=16 if hi else 9, cap_start=False, cap_end=False)
            part(f"{name}_{sfx}", bm, "gold", fore)
        m, hc = wr.hand_frame(side)
        X, Y, Z = m.col[0], m.col[1], m.col[2]
        part(f"hand_{sfx}", ellipsoid(hc - Y * 0.003, (0.036, 0.038, 0.029), 3 if hi else 2, m), "skin", hand, noise=0.0004)
        for off in (-0.021, 0.0, 0.021):  # three chubby fingertips
            part(f"finger{off}_{sfx}", ellipsoid(hc + Y * (0.026 - 40 * off * off * 0.25) + X * off, (0.0125, 0.019, 0.0165),
                                                2 if hi else 1, m), "skin", hand, noise=0)
        trot = m @ Matrix.Rotation(math.radians(-25 * side), 3, "Z")
        part(f"thumb_{sfx}", ellipsoid(hc + X * (0.030 * side) - Y * 0.006 + Z * 0.010, (0.0150, 0.023, 0.0150),
                                       2 if hi else 1, trot), "skin", hand, noise=0.0003)
    return wc.join(parts, f"wizard_body{suffix}")


# ------------------------------------------------------------------ occlusion

def bake_occlusion(meshes):
    """Soft contact shadows in the vertex colours: colour x (0.72 + 0.28 AO), creases lean warm."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 64
    others = [o for o in sc.objects if o.type == "MESH" and o not in meshes and not o.hide_render]
    for o in others:
        o.hide_render = True
    for ob in meshes:
        ob.data.color_attributes.active_color = ob.data.color_attributes.new("AO", "FLOAT_COLOR", "POINT")
        with bpy.context.temp_override(active_object=ob, object=ob, selected_objects=[ob], selected_editable_objects=[ob]):
            bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        me = ob.data
        ao, col = me.color_attributes["AO"], me.color_attributes["Col"]
        gloss = {i for i, m in enumerate(me.materials) if m.name != "clay"}
        skip = {v for p in me.polygons if p.material_index in gloss for v in p.vertices}
        for v in me.vertices:
            if v.index in skip:
                continue
            a = min(1.0, ao.data[v.index].color[0] * 1.25)
            k = 0.72 + 0.28 * a
            c = col.data[v.index].color
            warm = math.sqrt(a)
            col.data[v.index].color = (c[0] * k, c[1] * k * (0.94 + 0.06 * warm), c[2] * k * (0.92 + 0.08 * warm), 1)
        me.color_attributes.remove(me.color_attributes["AO"])
        me.color_attributes.active_color = me.color_attributes["Col"]
        me.color_attributes.render_color_index = 0
    for o in others:
        o.hide_render = False


def build(hi, coll, suffix, mats):
    parts = {"head": build_head(coll, mats, hi, suffix), "hat": build_hat(coll, mats, hi, suffix),
             "body": build_body(coll, mats, hi, suffix)}
    bake_occlusion(list(parts.values()))
    return parts


def materials():
    mats = {
        "clay": wc.material("clay", "#FFFFFF", rough=0.74),
        "trim": wc.material("gold_trim", LOOK["gold"][1], rough=0.42, spec=0.5),
        "eye": wc.material("eye", LOOK["eye"][1], rough=0.12, spec=0.6),
        "iris": wc.material("iris", LOOK["iris"][1], rough=0.12, spec=0.6),
        "highlight": wc.material("eye_highlight", "#FFFFFF", rough=0.4, emit="#FFFFFF", emit_strength=0.8),
    }
    nt = mats["clay"].node_tree  # its colour comes from the vertices
    node = nt.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "Col"
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    nt.links.new(node.outputs["Color"], bsdf.inputs["Base Color"])
    return mats
