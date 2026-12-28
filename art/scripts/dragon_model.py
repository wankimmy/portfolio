"""Frosty v2 geometry: a four-legged baby dragon modelled in its cat-sit rest pose.

Every part is built procedurally (metaball blobs -> voxel remesh -> quadriflow, plus
swept tubes for the tail, horns and wing ribs) so build_dragon.py is reproducible.
Units are metres, Blender Z-up, the dragon faces -Y, its left side is +X.

Rest pose = the cat sit (SitIdle): front legs straight, haunches folded, tail curled
round to the dragon's left on the floor, wings half raised.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, geometry, noise
from mathutils.bvhtree import BVHTree

# Isolated metaball visible radius = radius * VIS (stiffness 2, threshold 0.6).
VIS = math.sqrt(1.0 - 0.3 ** (1.0 / 3.0))


def srgb_to_lin(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return np.array(out)


# Palette (STYLE_GUIDE, owner 2026-12-06: like art/ref/dragon-style-reference.png).
CLAY = srgb_to_lin("#F8FAFE")       # snow white body (owner 2026-12-28: all white, no freckles)
TAN = srgb_to_lin("#EDF2FB")        # belly plate, horn and toe tips: a white one breath cooler
MEMBRANE = srgb_to_lin("#EAF0FB")   # wing membranes
FRECKLE = srgb_to_lin("#D9954A")    # gold-orange dots (the bake varies them toward FRECKLE_DARK)
FRECKLE_DARK = srgb_to_lin("#C98543")
MOUTH = srgb_to_lin("#5A6480")      # smile line
TONGUE = srgb_to_lin("#E39191")
RIB = srgb_to_lin("#FBFCFF")          # wing finger ribs
FIN = srgb_to_lin("#EAF0FB")          # tail fin

# ----------------------------------------------------------------------------- landmarks
HL = 0.025             # v2.1: the head sits this much higher than v2 (a slimmer, longer neck)
HEAD_C = Vector((0.0, -0.024, 0.405 + HL))
HEAD_R = (0.124, 0.100, 0.085)      # flatter on top
SNOUT_C = Vector((0.0, -0.128, 0.346 + HL))    # short rounded muzzle, forward and a little down
MUZZLE_C = Vector((0.0, -0.152, 0.359 + HL))   # nose tip
CHEEK_L = Vector((0.088, -0.050, 0.344 + HL))
NOSTRIL_L = Vector((0.013, -0.175, 0.365 + HL))
MOUTH_Z = 0.338 + HL
MOUTH_OPEN_H = 0.0240  # how far the open mouth drops below the mouth line

EYE_R = 0.056          # eyeball radius (a true sphere: it can rotate in its socket)
EYE_X = 0.077
EYE_Z = 0.397 + HL
EYE_TOE = math.radians(14.0)
EYE_PROTRUDE = 0.018   # how far the eyeball dome stands out of the skin (the lids cover the rest)

NECK_A = Vector((0.0, -0.014, 0.232))
NECK_B = Vector((0.0, -0.022, 0.330 + HL))

SHOULDER_L = Vector((0.048, -0.030, 0.205))
ELBOW_L = Vector((0.054, -0.026, 0.118))
WRIST_L = Vector((0.058, -0.064, 0.032))
PAW_L = Vector((0.058, -0.100, 0.014))      # front toe base

HIP_L = Vector((0.062, 0.036, 0.080))
KNEE_L = Vector((0.094, -0.034, 0.070))
ANKLE_L = Vector((0.100, 0.034, 0.024))     # heel, at the back
TOE_L = Vector((0.106, -0.066, 0.012))      # hind toe base (the hind feet show beside the front paws)


def _wing_xf(d, scale=0.80, lift=6.0, back=10.0):
    """v2 wing layout -> smaller, tilted up and swept back (relative to the shoulder)."""
    x, y, z = d[0] * scale, d[1] * scale, d[2] * scale
    cl, sl = math.cos(math.radians(lift)), math.sin(math.radians(lift))
    x, z = x * cl - z * sl, x * sl + z * cl
    cb, sb = math.cos(math.radians(back)), math.sin(math.radians(back))
    x, y = x * cb - y * sb, x * sb + y * cb
    return Vector((x, y, z))


# Wing (left): shoulder, elbow, wrist, three finger tips, flank attach. Set high on the shoulders.
WING_S = Vector((0.046, 0.034, 0.234))
WING_E = WING_S + _wing_xf((0.083, 0.030, 0.046))     # leading edge rises about 35 deg
WING_W = WING_S + _wing_xf((0.151, 0.040, 0.094))
WING_T = [WING_S + _wing_xf(d) for d in ((0.315, 0.056, -0.016), (0.245, 0.060, -0.058), (0.155, 0.050, -0.078))]
WING_B = WING_S + _wing_xf((0.015, 0.026, -0.063))

# Tail centreline (lies on the floor, curls round to the dragon's left) and radii.
TAIL_CTRL = [Vector((0.0, 0.070, 0.075)), Vector((0.004, 0.140, 0.044)), Vector((0.046, 0.200, 0.030)),
             Vector((0.118, 0.218, 0.024)), Vector((0.182, 0.178, 0.020)), Vector((0.232, 0.122, 0.017)),
             Vector((0.284, 0.090, 0.016))]
TAIL_RAD = [0.052, 0.040, 0.030, 0.022, 0.016, 0.012, 0.009]
N_TAIL = 6

# Short thick horns at the top-outer corners of the head, curving out and back.
HORN_L = [Vector((0.082, 0.004, 0.452 + HL)), Vector((0.100, 0.018, 0.496 + HL)), Vector((0.118, 0.046, 0.518 + HL))]


def mirror(v):
    return Vector((-v.x, v.y, v.z))


def sx(v, side):
    return Vector((v.x * side, v.y, v.z))


# --------------------------------------------------------------------------- helpers

def link_scene(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def new_metaball(name, resolution):
    mb = bpy.data.metaballs.new(name)
    mb.resolution = resolution
    mb.render_resolution = resolution
    mb.threshold = 0.6
    ob = link_scene(bpy.data.objects.new(name, mb))
    return ob, mb


def mb_ball(mb, co, r, stiff=2.0, negative=False):
    el = mb.elements.new(type="BALL")
    el.co = co
    el.radius = r / VIS
    el.stiffness = stiff
    el.use_negative = negative
    return el


def mb_ellipsoid(mb, co, radii, rot=None, stiff=2.0):
    el = mb.elements.new(type="ELLIPSOID")
    m = max(radii)
    el.co = co
    el.radius = m / VIS
    el.size_x, el.size_y, el.size_z = (r / m for r in radii)
    el.stiffness = stiff
    if rot is not None:
        el.rotation = rot
    return el


def mb_capsule(mb, a, b, ra, rb=None, stiff=2.0):
    """Chain of balls between a and b with a radius taper (smooth, no orientation fiddling)."""
    rb = ra if rb is None else rb
    n = max(2, int((b - a).length / (min(ra, rb) * 0.5)) + 1)
    for i in range(n):
        t = i / (n - 1)
        mb_ball(mb, a.lerp(b, t), (ra + (rb - ra) * t) * 0.92, stiff)


def eval_to_mesh(ob, name):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.name = name
    return me


def remove(ob):
    data = ob.data
    bpy.data.objects.remove(ob, do_unlink=True)
    if data is not None and data.users == 0:
        if isinstance(data, bpy.types.Mesh):
            bpy.data.meshes.remove(data)
        elif isinstance(data, bpy.types.MetaBall):
            bpy.data.metaballs.remove(data)


def apply_modifiers(ob):
    me = eval_to_mesh(ob, ob.data.name)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)


def set_active(ob):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def blob_to_quads(mball_ob, name, voxel, faces, subdiv=0):
    """Metaball -> manifold voxel mesh -> quadriflow quads (decimate fallback)."""
    me = eval_to_mesh(mball_ob, name)
    remove(mball_ob)
    ob = link_scene(bpy.data.objects.new(name, me))
    symmetric = abs(sum(v.co.x for v in me.vertices) / max(1, len(me.vertices))) < 0.002
    ok = False
    for attempt, vs in enumerate((voxel, voxel * 1.13, voxel * 0.91)):
        if attempt:
            ob.data = eval_to_mesh(ob, name)
        rm = ob.modifiers.new("vox", "REMESH")
        rm.mode = "VOXEL"
        rm.voxel_size = vs
        apply_modifiers(ob)
        keep_largest_island(ob.data)
        set_active(ob)
        try:
            res = bpy.ops.object.quadriflow_remesh(
                use_mesh_symmetry=symmetric, mode="FACES", target_faces=faces, seed=7)
            ok = "FINISHED" in res and len(ob.data.polygons) < faces * 2
        except RuntimeError as exc:  # pragma: no cover - fallback path
            print("quadriflow failed:", exc)
        if ok:
            break
    if not ok:
        dec = ob.modifiers.new("dec", "DECIMATE")
        dec.ratio = min(1.0, faces * 2.0 / max(1, len(ob.data.polygons) * 2))
        apply_modifiers(ob)
        print(f"[dragon] {name}: quadriflow unavailable, decimated instead")
    if subdiv:
        sd = ob.modifiers.new("sub", "SUBSURF")
        sd.levels = subdiv
        sd.render_levels = subdiv
        apply_modifiers(ob)
    shade_smooth(ob.data)
    return ob


def keep_largest_island(me):
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    seen = set()
    islands = []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, isl = [v], []
        seen.add(v.index)
        while stack:
            x = stack.pop()
            isl.append(x)
            for e in x.link_edges:
                w = e.other_vert(x)
                if w.index not in seen:
                    seen.add(w.index)
                    stack.append(w)
        islands.append(isl)
    if len(islands) > 1:
        islands.sort(key=len, reverse=True)
        bmesh.ops.delete(bm, geom=[v for isl in islands[1:] for v in isl], context="VERTS")
        bm.to_mesh(me)
        me.update()
    bm.free()


def shade_smooth(me):
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()


def verts_np(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", a)
    return a.reshape(-1, 3)


def set_verts(me, co):
    me.vertices.foreach_set("co", co.reshape(-1))
    me.update()


def normals_np(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("normal", a)
    return a.reshape(-1, 3)


def clay_noise(me, amp, scale=38.0, seed=0.0):
    """Low-amplitude handcrafted lumpiness along the normals."""
    co = verts_np(me)
    nr = normals_np(me)
    off = np.array([noise.noise(Vector((x * scale + seed, y * scale, z * scale))) for x, y, z in co])
    off2 = np.array([noise.noise(Vector((x * scale * 2.7, y * scale * 2.7 + seed, z * scale * 2.7))) for x, y, z in co])
    set_verts(me, co + nr * (amp * (off + 0.35 * off2))[:, None])


def set_colors(me, rgb, name="Col"):
    attr = me.color_attributes.get(name) or me.color_attributes.new(name, "FLOAT_COLOR", "POINT")
    rgba = np.concatenate([rgb, np.ones((len(rgb), 1))], axis=1)
    attr.data.foreach_set("color", rgba.reshape(-1))
    if name == "Col":
        me.color_attributes.active_color = attr
        me.color_attributes.render_color_index = me.color_attributes.find(name)


def set_mask(me, w, name="Frk"):
    """Scalar per-vertex mask stored in the red channel of a colour attribute (bake input)."""
    set_colors(me, np.stack([w, w, w], 1), name)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def gauss(co, c, sigma):
    return np.exp(-((co - np.asarray(c)) ** 2).sum(1) / sigma ** 2)


def bm_to_object(bm, name):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link_scene(bpy.data.objects.new(name, me))


def join(objs, name):
    """Join objects into the first; returns the joined object."""
    set_active(objs[0])
    for o in objs[1:]:
        o.select_set(True)
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


def floor_clamp(me, z0=0.0):
    """Flatten whatever dips below the floor so the lowest point sits exactly on z = 0."""
    co = verts_np(me)
    co[:, 2] = np.maximum(co[:, 2], z0)
    set_verts(me, co)


def catmull(pts, n):
    out = []
    P = [pts[0] * 2 - pts[1]] + list(pts) + [pts[-1] * 2 - pts[-2]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(n):
            t = k / n
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
    out.append(pts[-1].copy())
    return out


def resample(pts, n):
    """n+1 points evenly spaced by arc length along a polyline."""
    lens = [0.0]
    for a, b in zip(pts, pts[1:]):
        lens.append(lens[-1] + (b - a).length)
    out = []
    for k in range(n + 1):
        s = lens[-1] * k / n
        i = max(0, min(len(pts) - 2, int(np.searchsorted(lens, s) - 1)))
        t = (s - lens[i]) / max(1e-9, lens[i + 1] - lens[i])
        out.append(pts[i].lerp(pts[i + 1], t))
    return out, lens[-1]


def tube(name, pts, radii, sides, cap_tip=True, flat=1.0, tip_len=None):
    """Swept tube along pts (parallel-transport frames), radius per point, rounded tip.

    flat < 1 squashes the cross-section along the frame's second axis (ear-like horns).
    """
    bm = bmesh.new()
    T = [(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(len(pts))]
    ref = Vector((0, 0, 1)) if abs(T[0].z) < 0.9 else Vector((1, 0, 0))
    N = (ref - T[0] * ref.dot(T[0])).normalized()
    rings = []
    for i, p in enumerate(pts):
        if i:
            N = (N - T[i] * N.dot(T[i])).normalized()
        B = T[i].cross(N)
        ring = []
        for k in range(sides):
            a = 2 * math.pi * k / sides
            ring.append(bm.verts.new(p + (N * math.cos(a) * flat + B * math.sin(a)) * radii[i]))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(sides):
            bm.faces.new((rings[i][k], rings[i][(k + 1) % sides], rings[i + 1][(k + 1) % sides], rings[i + 1][k]))
    bm.faces.new(list(reversed(rings[0])))
    tl = radii[-1] * 1.1 if tip_len is None else tip_len
    tipv = bm.verts.new(pts[-1] + T[-1] * tl)
    for k in range(sides):
        bm.faces.new((rings[-1][k], rings[-1][(k + 1) % sides], tipv))
    bm.normal_update()
    return bm_to_object(bm, name)


def subdivide(ob, levels=1):
    sd = ob.modifiers.new("sub", "SUBSURF")
    sd.levels = levels
    sd.render_levels = levels
    apply_modifiers(ob)
    shade_smooth(ob.data)


def ray_surface(bvh, origin, direction):
    hit, nrm, idx, dist = bvh.ray_cast(origin, direction)
    return hit, nrm


# --------------------------------------------------------------------------- torso + tail

def build_torso(lod):
    """Pear-shaped sitting body with a slim neck (the head is its own mesh)."""
    ob, mb = new_metaball("torso_mb", 0.004)
    mb_ellipsoid(mb, Vector((0, 0.034, 0.078)), (0.088, 0.086, 0.080))   # bottom
    mb_ellipsoid(mb, Vector((0, 0.002, 0.135)), (0.076, 0.070, 0.076))   # belly
    mb_ellipsoid(mb, Vector((0, -0.014, 0.194)), (0.055, 0.053, 0.054))  # narrow chest
    mb_capsule(mb, NECK_A, NECK_B, 0.042, 0.035)                          # slim neck
    faces = 3300 if lod == "desktop" else 1300
    torso = blob_to_quads(ob, "torso", 0.0038, faces)
    floor_clamp(torso.data)
    # Soft horizontal grooves across the belly plate (clay-soft, never scaly).
    me = torso.data
    co, nr = verts_np(me), normals_np(me)
    plate = belly_plate_mask(co, nr)
    groove = np.zeros(len(co))
    for z in plate_rows():
        groove += np.exp(-((co[:, 2] - z) / 0.0026) ** 2)
    set_verts(me, co - nr * (0.0011 * groove * plate)[:, None])
    return torso


def plate_rows():
    return [0.075 + 0.026 * k for k in range(12)]


def belly_plate_mask(co, nr):
    """Tan belly plate from the throat down to the belly, on the front of the torso."""
    z = co[:, 2]
    half_w = np.interp(z, [0.04, 0.10, 0.18, 0.25, 0.36], [0.034, 0.050, 0.044, 0.025, 0.021])
    across = 1 - smoothstep(half_w - 0.007, half_w + 0.003, np.abs(co[:, 0]))
    front = smoothstep(-0.15, -0.45, nr[:, 1])
    height = smoothstep(0.035, 0.055, z) * (1 - smoothstep(0.340 + HL, 0.356 + HL, z))
    return across * front * height


def build_tail(lod):
    pts = catmull(TAIL_CTRL, 6)
    n = 44 if lod == "desktop" else 20
    pts, length = resample(pts, n)
    s = np.linspace(0, 1, len(pts))
    rad = np.interp(s, np.linspace(0, 1, len(TAIL_RAD)), TAIL_RAD)
    for p, r in zip(pts, rad):
        p.z = max(p.z, r * 0.94)  # rests on the floor
    ob = tube("tail", pts, list(rad), 18 if lod == "desktop" else 9)
    floor_clamp(ob.data)
    return ob, pts


def tail_joints():
    """N_TAIL + 1 joint positions along the rest tail (shared with the rig)."""
    pts, _ = resample(catmull(TAIL_CTRL, 6), 60)
    rad = np.interp(np.linspace(0, 1, len(pts)), np.linspace(0, 1, len(TAIL_RAD)), TAIL_RAD)
    for p, r in zip(pts, rad):
        p.z = max(p.z, r * 0.94)
    idx = np.linspace(0, len(pts) - 1, N_TAIL + 1).round().astype(int)
    return [pts[i].copy() for i in idx]


def build_tail_fin(lod):
    """Larger three-lobed tan fin at the tail tip (leaf / flower-like)."""
    j = tail_joints()
    tip, d = j[-1], (j[-1] - j[-2]).normalized()
    up = Vector((0, 0, 1))
    side = d.cross(up).normalized()
    lobes = []
    for sgn, deg, ln in ((1, 76.0, 0.033), (0, 42.0, 0.039), (-1, 10.0, 0.031)):   # fan of three, all off the floor
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=20 if lod == "desktop" else 10,
                                  v_segments=12 if lod == "desktop" else 6, radius=1.0)
        for v in bm.verts:   # rounded leaf along +x, flat in z
            x = v.co.x
            k = 0.45 + 0.55 * max(0.0, 1 - (x + 1) / 2) ** 0.25
            v.co = Vector((ln * (x + 1), v.co.y * 0.026 * k, v.co.z * 0.0050))
        ob = bm_to_object(bm, f"fin_{sgn}")
        ang = math.radians(deg)
        # leaf frame: x along the splayed lobe direction, z = leaf normal (faces front / back)
        dh = Vector((d.x, d.y, 0)).normalized()
        lobe_dir = (dh * math.cos(ang) + up * math.sin(ang)).normalized()
        nrm = dh.cross(up).normalized()
        yv = nrm.cross(lobe_dir).normalized()
        M = Matrix((lobe_dir, yv, nrm)).transposed().to_4x4()
        ob.data.transform(Matrix.Translation(tip - d * 0.004) @ M)
        shade_smooth(ob.data)
        lobes.append(ob)
    fin = join(lobes, "tail_fin")
    floor_clamp(fin.data, 0.0)
    return fin


# --------------------------------------------------------------------------- legs

FRONT_TOES = (-0.017, 0.0, 0.017)
HIND_TOES = (-0.017, 0.0, 0.017)


def toe_tips(part, side=1):
    """Centres of the rounded tan toe tips (claws) of one paw: 3 per paw."""
    if part == "fleg":
        return [sx(Vector((PAW_L.x + dx, -0.1155, 0.0085)), side) for dx in FRONT_TOES]
    return [sx(Vector((TOE_L.x + dx, TOE_L.y - 0.0155, 0.0080)), side) for dx in HIND_TOES]


def _toe_tip_objects(part, side, lod):
    objs = []
    for k, c in enumerate(toe_tips(part, side)):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=8 if lod == "desktop" else 6,
                                  v_segments=5 if lod == "desktop" else 4, radius=1.0)
        for v in bm.verts:     # soft rounded nail, a little longer than wide, flat underneath
            v.co = Vector((v.co.x * 0.0068, v.co.y * 0.0080, v.co.z * 0.0056))
        ob = bm_to_object(bm, f"toe_{part}_{side}_{k}")
        ob.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.radians(-12), 4, "X"))
        shade_smooth(ob.data)
        objs.append(ob)
    return objs


def build_front_legs(lod):
    parts = []
    for side in (1, -1):
        ob, mb = new_metaball(f"fleg_mb_{side}", 0.003)
        s = lambda v: sx(v, side)  # noqa: E731
        mb_ball(mb, s(SHOULDER_L) + Vector((0.004 * side, 0.004, 0.0)), 0.030)
        mb_capsule(mb, s(SHOULDER_L), s(ELBOW_L), 0.025, 0.021)        # slim legs
        mb_capsule(mb, s(ELBOW_L), s(WRIST_L), 0.0205, 0.019)
        mb_ellipsoid(mb, s(Vector((PAW_L.x, -0.076, 0.019))), (0.030, 0.034, 0.019))   # big round paw
        for dx in FRONT_TOES:
            mb_ball(mb, s(Vector((PAW_L.x + dx, -0.103, 0.0125))), 0.0118, stiff=1.3)
        faces = 520 if lod == "desktop" else 200
        o = blob_to_quads(ob, f"fleg_{'L' if side > 0 else 'R'}", 0.0026, faces)
        o = join([o] + _toe_tip_objects("fleg", side, lod), o.name)
        floor_clamp(o.data)
        parts.append(o)
    return parts


def build_hind_legs(lod):
    parts = []
    for side in (1, -1):
        ob, mb = new_metaball(f"hleg_mb_{side}", 0.003)
        s = lambda v: sx(v, side)  # noqa: E731
        mb_ball(mb, s(HIP_L) + Vector((-0.006 * side, 0.004, 0.004)), 0.034)
        # large round haunch: the folded thigh bulging on the flank
        mb_ellipsoid(mb, s(Vector((0.090, 0.008, 0.082))), (0.054, 0.066, 0.062))
        mb_capsule(mb, s(KNEE_L), s(ANKLE_L), 0.021, 0.017)
        mb_ellipsoid(mb, s(Vector((TOE_L.x, -0.018, 0.017))), (0.028, 0.056, 0.017))
        for dx in HIND_TOES:
            mb_ball(mb, s(Vector((TOE_L.x + dx * 1.0, TOE_L.y - 0.004, 0.0118))), 0.0112, stiff=1.3)
        faces = 600 if lod == "desktop" else 230
        o = blob_to_quads(ob, f"hleg_{'L' if side > 0 else 'R'}", 0.0028, faces)
        o = join([o] + _toe_tip_objects("hleg", side, lod), o.name)
        floor_clamp(o.data)
        parts.append(o)
    return parts


# --------------------------------------------------------------------------- wings

def wing_points(side):
    s = lambda v: sx(v, side)  # noqa: E731
    return s(WING_S), s(WING_E), s(WING_W), [s(t) for t in WING_T], s(WING_B)


def wing_frame(side):
    S, E, W, T, B = wing_points(side)
    n = (W - S).cross(T[1] - S).normalized()
    if n.y > 0:   # membrane normal faces forward (-Y)
        n = -n
    u = (W - S).normalized()
    v = n.cross(u).normalized()
    return S, u, v, n


def build_wing(side, lod):
    """Bat wing: scalloped tan membrane between three finger ribs, white arm and ribs."""
    S, E, W, T, B = wing_points(side)
    O, u, v, n = wing_frame(side)

    def to2(p):
        d = p - O
        return Vector((d.dot(u), d.dot(v)))

    def to3(q, bulge=0.0):
        return O + u * q.x + v * q.y + n * bulge

    # Outline: shoulder -> elbow -> wrist -> tip1 ~ tip2 ~ tip3 ~ flank -> shoulder.
    ns = 7 if lod == "desktop" else 4
    outline = []

    def edge(a, b, k, scallop=0.0):
        a2, b2 = to2(a), to2(b)
        mid_n = Vector((-(b2 - a2).y, (b2 - a2).x)).normalized()
        cen = (to2(W) + to2(S)) * 0.5
        if mid_n.dot(cen - (a2 + b2) * 0.5) < 0:
            mid_n = -mid_n
        for i in range(k):
            t = i / k
            outline.append(a2.lerp(b2, t) + mid_n * scallop * math.sin(math.pi * t))

    edge(S, E, ns)
    edge(E, W, ns)
    edge(W, T[0], ns + 3)
    edge(T[0], T[1], ns + 2, 0.030)
    edge(T[1], T[2], ns + 1, 0.022)
    edge(T[2], B, ns + 1, 0.026)
    edge(B, S, ns)
    # interior points on a jittered grid, kept inside the outline
    xs = [p.x for p in outline]
    ys = [p.y for p in outline]
    step = 0.017 if lod == "desktop" else 0.028
    inner = []
    poly = [tuple(p) for p in outline]
    for gx in np.arange(min(xs) + step * 0.5, max(xs), step):
        for gy in np.arange(min(ys) + step * 0.5, max(ys), step * 0.9):
            q = Vector((gx + 0.3 * step * math.sin(gy * 97), gy))
            if _inside(q, poly) and min((q - o).length for o in outline) > step * 0.45:
                inner.append(q)
    pts2 = outline + inner
    m = len(outline)
    edges = [(i, (i + 1) % m) for i in range(m)]
    res = geometry.delaunay_2d_cdt([tuple(p) for p in pts2], edges, [], 1, 1e-6)
    vco, _, faces = res[0], res[1], res[2]
    bm = bmesh.new()
    # membrane billows back a little between the ribs
    ribs2 = [(to2(W), to2(t)) for t in T]
    verts = []
    for q in vco:
        q = Vector(q)
        dmin = min(_seg_dist(q, a, b) for a, b in ribs2 + [(to2(S), to2(E)), (to2(E), to2(W))])
        verts.append(bm.verts.new(to3(q, 0.014 * math.tanh(dmin / 0.03))))
    for f in faces:
        if len(f) >= 3:
            try:
                bm.faces.new([verts[i] for i in f])
            except ValueError:
                pass
    bm.normal_update()
    mem = bm_to_object(bm, f"membrane_{'L' if side > 0 else 'R'}")
    so = mem.modifiers.new("solid", "SOLIDIFY")
    so.thickness = 0.0026
    so.offset = 0.0
    apply_modifiers(mem)
    shade_smooth(mem.data)
    # Arm and finger ribs (white clay), plus a little thumb nub at the wrist.
    rib_objs = []
    arm_pts, _ = resample(catmull([S, E, W], 4), 10)
    arm_r = list(np.linspace(0.0095, 0.0065, len(arm_pts)))     # slim pale leading-edge bone
    rib_objs.append(tube("wing_arm", arm_pts, arm_r, 10 if lod == "desktop" else 7))
    for k, t in enumerate(T):
        fp, _ = resample([W, W.lerp(t, 0.5) + n * 0.004, t], 8)
        fr = list(np.linspace(0.0062, 0.0026, len(fp)))
        rib_objs.append(tube(f"wing_rib{k}", fp, fr, 8 if lod == "desktop" else 6))
    thumb_dir = ((W - E).normalized() + Vector((0, -0.4, 0.5))).normalized()
    rib_objs.append(tube("wing_thumb", [W, W + thumb_dir * 0.012], [0.0068, 0.0045], 8, tip_len=0.005))
    for k, o in enumerate(rib_objs):   # white arm and thumb, tan finger ribs a shade darker than the membrane
        tone = RIB if o.name.startswith("wing_rib") else CLAY
        set_colors(o.data, np.tile(tone, (len(o.data.vertices), 1)))
    ribs = join(rib_objs, f"wingribs_{'L' if side > 0 else 'R'}")
    shade_smooth(ribs.data)
    return mem, ribs


def _inside(q, poly):
    x, y = q.x, q.y
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi:
            c = not c
        j = i
    return c


def _seg_dist(q, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (q - a).dot(ab) / max(1e-12, ab.dot(ab))))
    return (q - (a + ab * t)).length


# --------------------------------------------------------------------------- head parts

def build_horn(side, lod):
    """Short thick horn at the top-outer corner of the head, curving out and back, tan tip."""
    p = [sx(h, side) for h in HORN_L]
    pts, _ = resample(catmull(p, 6), 14 if lod == "desktop" else 7)
    s = np.linspace(0, 1, len(pts))
    rad = list(0.0215 * (1 - s) ** 0.85 + 0.0085)
    ob = tube(f"horn_{side}", pts, rad, 16 if lod == "desktop" else 8, flat=0.86, tip_len=0.0095)
    shade_smooth(ob.data)
    return ob


# Cheek / jaw spikes (left side): (base, direction, length, base radius). Upper one at the back of
# the cheek, a smaller one lower at the jaw; both point sideways and a little back.
SPIKES_L = [(Vector((0.104, 0.014, 0.394 + HL)), Vector((0.90, 0.36, 0.30)), 0.050, 0.0230),
            (Vector((0.098, -0.010, 0.338 + HL)), Vector((0.88, 0.42, -0.10)), 0.030, 0.0115)]


def build_frill(side, lod):
    """Short soft cheek and jaw spikes with tan tips."""
    objs = []
    for k, (base, d, ln, r0) in enumerate(SPIKES_L):
        b = sx(base, side)
        dv = sx(d, side).normalized()
        pts = [b, b + dv * ln * 0.5, b + dv * ln]
        ob = tube(f"spike_{side}_{k}", pts, [r0, r0 * 0.78, r0 * 0.42], 10 if lod == "desktop" else 7,
                  flat=0.55, tip_len=r0 * 0.60)
        set_colors(ob.data, tip_colors(ob.data, b, b + dv * (ln + r0 * 0.55), 0.48))
        objs.append(ob)
    frill = join(objs, f"frill_{'L' if side > 0 else 'R'}")
    subdivide(frill, 1 if lod == "desktop" else 0)
    shade_smooth(frill.data)
    return frill


def build_nubs(head, torso, lod):
    """Crest: 4 rounded nubs along the top of the head (smaller toward the back), 3 down the neck."""
    dg = bpy.context.evaluated_depsgraph_get()
    bvh_h = BVHTree.FromObject(head, dg)
    bvh_t = BVHTree.FromObject(torso, dg)
    specs = []
    for ang, r in ((0, 0.0205), (21, 0.0185), (41, 0.0158), (60, 0.0128)):
        a = math.radians(ang)
        d = Vector((0, math.sin(a), math.cos(a)))
        hit, nrm = ray_surface(bvh_h, HEAD_C + d * 0.3, -d)
        specs.append((hit, nrm, r, "head"))
    for z, r in ((0.322 + HL * 0.5, 0.0092), (0.290, 0.0084), (0.258, 0.0076)):
        o = Vector((0, 0.3, z))
        hit, nrm = ray_surface(bvh_t, o, Vector((0, -1, 0)))
        specs.append((hit, nrm, r, "neck"))
    objs = []
    for k, (hit, nrm, r, bone) in enumerate(specs):
        if hit is None:
            continue
        axis = (nrm + Vector((0, 0.12 if bone == "head" else 0.45, 0.20 if bone == "head" else 0))).normalized()
        pts = [hit - nrm * r * 0.5, hit + axis * r * 0.50, hit + axis * r * 1.20]
        ob = tube(f"nub_{k}", pts, [r, r * 0.88, r * 0.55], 10 if lod == "desktop" else 7, tip_len=r * 0.62)
        subdivide(ob, 1 if lod == "desktop" else 0)
        ob["bone"] = bone
        objs.append(ob)
    return objs


def eye_frame(side):
    f = Vector((math.sin(EYE_TOE) * side, -math.cos(EYE_TOE), -0.04)).normalized()
    u = Vector((0, 0, 1))
    r = f.cross(u).normalized()   # lateral axis (points to the viewer's left for both eyes)
    u = r.cross(f).normalized()
    return r, f, u


def build_head_skin(lod):
    """Big head, wide at the cheeks, brow ridges, a short rounded muzzle that protrudes forward
    and a little down from between the eyes, soft lid rims round the eyes."""
    ob, mb = new_metaball("head_mb", 0.0036)
    mb_ellipsoid(mb, HEAD_C, HEAD_R)
    mb_ellipsoid(mb, SNOUT_C, (0.041, 0.044, 0.033))                                  # muzzle
    mb_ellipsoid(mb, Vector((0, -0.100, 0.392 + HL)), (0.014, 0.036, 0.021), stiff=1.4)   # bridge between the eyes
    mb_ball(mb, MUZZLE_C, 0.022, stiff=1.6)                                            # nose tip
    mb_ellipsoid(mb, Vector((0, -0.098, 0.328 + HL)), (0.046, 0.040, 0.020))         # chin
    for side in (1, -1):
        mb_ball(mb, sx(CHEEK_L, side), 0.047, stiff=1.4)                               # wide cheeks
    mb_ellipsoid(mb, Vector((0, 0.004, 0.338 + HL)), (0.056, 0.054, 0.042))          # jowl over the neck top
    # Find where the eyes sit on the plain head, then add soft lid rims around them.
    probe = eval_to_mesh(ob, "head_probe")
    pob = link_scene(bpy.data.objects.new("head_probe", probe))
    bvh = BVHTree.FromObject(pob, bpy.context.evaluated_depsgraph_get())
    centres = []
    for side in (1, -1):
        r, f, u = eye_frame(side)
        hit, _ = ray_surface(bvh, Vector((EYE_X * side, -0.5, EYE_Z)), Vector((0, 1, 0)))
        c = hit - f * (EYE_R - EYE_PROTRUDE)
        centres.append(c)
        rho = math.sqrt(2 * EYE_R * EYE_PROTRUDE - EYE_PROTRUDE ** 2)
        # Socket: a ball about the eye's size, set a little behind it, so the skin wraps the
        # eyeball's back and sides (no bulge out of the head). carve_eye_openings cuts the opening.
        mb_ball(mb, c - f * 0.008, EYE_R - 0.004, stiff=2.0)
        plane_c = c + f * (EYE_R - EYE_PROTRUDE)
        for a_deg in range(10, 171, 16):   # upper lid
            a = math.radians(a_deg)
            lift = math.sin(a)
            p = plane_c + (r * math.cos(a) + u * math.sin(a)) * (rho + 0.0015) - f * 0.002
            mb_ball(mb, p, 0.0042 + 0.0014 * lift, stiff=1.1)
        for a_deg in range(205, 336, 22):  # lower lid, thinner
            a = math.radians(a_deg)
            p = plane_c + (r * math.cos(a) + u * math.sin(a)) * (rho + 0.0012) - f * 0.002
            mb_ball(mb, p, 0.0040, stiff=1.1)
        # one smooth brow bulge above the upper lid (no lumps, no crease)
        p = plane_c + u * (rho + 0.0130) - f * 0.012
        rot = Matrix((r, f, u)).transposed().to_quaternion()
        mb_ellipsoid(mb, p, (0.030, 0.014, 0.011), rot=rot, stiff=0.8)
    remove(pob)
    faces = 3500 if lod == "desktop" else 1650
    head = blob_to_quads(ob, "head_skin", 0.0032, faces)
    carve_eye_openings(head, centres)
    head = join([head] + [lid_ring(side, centres[k], lod) for k, side in enumerate((1, -1))], "head_skin")
    # Two small nostril dimples at the muzzle tip (found on the final surface).
    me = head.data
    bvh = BVHTree.FromObject(head, bpy.context.evaluated_depsgraph_get())
    co, nr = verts_np(me), normals_np(me)
    for side in (1, -1):
        hit, _ = ray_surface(bvh, Vector((NOSTRIL_L.x * side, -0.5, NOSTRIL_L.z)), Vector((0, 1, 0)))
        c = hit if hit is not None else sx(NOSTRIL_L, side)
        co -= nr * (0.0042 * gauss(co, c, 0.0042))[:, None]
    set_verts(me, co)
    return head, centres


def carve_eye_openings(head, centres):
    """Inside the lid circle, pull the skin just under the eyeball surface (so the iris fills the
    opening and a blink closes over a smooth lid); outside it, make sure the skin covers the ball."""
    me = head.data
    co = verts_np(me)
    th_v = math.degrees(math.acos((EYE_R - EYE_PROTRUDE) / EYE_R))
    for k, side in enumerate((1, -1)):
        _, f, _ = eye_frame(side)
        c, f = np.array(centres[k]), np.array(f)
        rel = co - c
        d = np.linalg.norm(rel, axis=1) + 1e-9
        ang = np.degrees(np.arccos(np.clip((rel @ f) / d, -1, 1)))
        dirs = rel / d[:, None]
        near = 1 - smoothstep(EYE_R + 0.010, EYE_R + 0.024, d)
        w_in = (1 - smoothstep(th_v - 1.5, th_v + 1.5, ang)) * near      # the edge hides under the lid ring
        co = co + (c + dirs * (EYE_R - 0.006) - co) * w_in[:, None]
        rel = co - c
        d = np.linalg.norm(rel, axis=1) + 1e-9
        # Outside the opening the skin must cover the ball: a smooth max (no crease where the
        # ball passes under the muzzle) lifts any skin that is too close to the eyeball.
        a0, soft = EYE_R + 0.0055, 0.0025
        d2 = a0 + soft * np.logaddexp(0.0, (d - a0) / soft)
        cover = smoothstep(th_v + 1.5, th_v + 4.0, ang)
        co = co + (c + rel / d[:, None] * d2[:, None] - co) * cover[:, None]
        # Inside the opening the skin never pokes through the eyeball (lid_ring hides the edge).
        rel = co - c
        d = np.linalg.norm(rel, axis=1) + 1e-9
        ang = np.degrees(np.arccos(np.clip((rel @ f) / d, -1, 1)))
        inside = (ang < th_v + 1.0) & (d > EYE_R - 0.005) & (d < EYE_R + 0.006)
        co[inside] = c + (rel / d[:, None])[inside] * (EYE_R - 0.005)
    set_verts(me, co)


def lid_ring(side, c, lod):
    """A smooth skin lid round the eye opening (thicker on top), hiding the remeshed edge."""
    r, f, u = eye_frame(side)
    th = math.acos((EYE_R - EYE_PROTRUDE) / EYE_R) + math.radians(0.5)
    nu, nv = (30, 5) if lod == "desktop" else (20, 5)
    bm = bmesh.new()
    rings = []
    for i in range(nu):
        ph = 2 * math.pi * i / nu
        lat = r * math.cos(ph) + u * math.sin(ph)
        radial = (f * math.cos(th) + lat * math.sin(th)).normalized()
        merid = (-f * math.sin(th) + lat * math.cos(th)).normalized()
        tube_r = 0.0058 + 0.0010 * math.sin(ph)
        centre = c + radial * (EYE_R + 0.0012)
        rings.append([bm.verts.new(centre + (radial * math.cos(2 * math.pi * j / nv)
                                             + merid * math.sin(2 * math.pi * j / nv)) * tube_r)
                      for j in range(nv)])
    for i in range(nu):
        a, b = rings[i], rings[(i + 1) % nu]
        for j in range(nv):
            bm.faces.new((a[j], a[(j + 1) % nv], b[(j + 1) % nv], b[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)     # outward, or it bakes and shades dark
    # A skin band behind the ring, just above the eyeball: where one big skin face spans the edge of
    # the opening it dips under the ball, and without this the ball shows as a black chip.
    band = []
    for deg in (0, 12, 24, 36):
        t = th + math.radians(deg)
        band.append([bm.verts.new(c + (f * math.cos(t) + (r * math.cos(2 * math.pi * i / nu)
                                                          + u * math.sin(2 * math.pi * i / nu)) * math.sin(t))
                                  * (EYE_R + 0.0024)) for i in range(nu)])
    for a, b in zip(band, band[1:]):
        for i in range(nu):
            fc = bm.faces.new((a[i], a[(i + 1) % nu], b[(i + 1) % nu], b[i]))
            fc.normal_update()
            if fc.normal.dot(fc.calc_center_median() - Vector(c)) < 0:
                fc.normal_flip()
    bm.normal_update()
    ob = bm_to_object(bm, f"lid_{'L' if side > 0 else 'R'}")
    shade_smooth(ob.data)
    # tag the rim faces: the atlas bake keeps them out of the occlusion (half the tube is buried)
    ob.data.attributes.new("lid", "INT", "FACE").data.foreach_set("value", [1] * len(ob.data.polygons))
    return ob


def build_eyes(centres, lod):
    """Spherical eyeballs (rotate on eye_L / eye_R) and fixed catchlights (follow the head).

    Returns (eyeballs, shines): each eyeball has an azimuthal UV map for the eye texture;
    the shine discs sit just above the eyeball surface toward the key light.
    """
    eyes, shines = [], []
    seg_u, seg_v = (26, 18) if lod == "desktop" else (16, 12)
    for k, side in enumerate((1, -1)):
        r, f, u = eye_frame(side)
        c = centres[k]
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg_u, v_segments=seg_v, radius=EYE_R)
        q = Vector((0, 0, 1)).rotation_difference(f)
        for v in bm.verts:
            v.co = c + q @ v.co
        uvl = bm.loops.layers.uv.new("UVMap")
        for fc in bm.faces:
            for lp in fc.loops:
                lp[uvl].uv = eye_uv(lp.vert.co - c, r, f, u)
        eb = bm_to_object(bm, f"eye_{'L' if side > 0 else 'R'}")
        shade_smooth(eb.data)
        eyes.append(eb)
        # catchlights: a big one up toward the key light, a small one high on the other side
        L = Vector((-0.30, -0.88, 0.37)).normalized()
        S2 = Vector((0.24, -0.92, 0.26)).normalized()
        sh = []
        for dirv, ang in ((L, 0.17), (S2, 0.085)):
            sh.append(_cap(c, dirv, ang, EYE_R + 0.0007, 10 if lod == "desktop" else 7))
        shines.append(join(sh, f"shine_{'L' if side > 0 else 'R'}"))
    return eyes, shines


EYE_UV_MAX = math.radians(100.0)


def eye_uv(d, r, f, u):
    d = d.normalized()
    th = math.acos(max(-1.0, min(1.0, d.dot(f))))
    ph = math.atan2(d.dot(u), d.dot(r))
    rr = min(th / EYE_UV_MAX, 1.0) * 0.5
    return (0.5 + rr * math.cos(ph), 0.5 + rr * math.sin(ph))


def _cap(c, axis, ang, radius, seg):
    """Spherical cap (catchlight disc) of angular radius ang around axis."""
    bm = bmesh.new()
    q = Vector((0, 0, 1)).rotation_difference(axis)
    rings = 3
    centre = bm.verts.new(c + axis * radius)
    prev = None
    ring_list = []
    for i in range(1, rings + 1):
        a = ang * i / rings
        ring = []
        for k in range(seg):
            phi = 2 * math.pi * k / seg
            dloc = Vector((math.sin(a) * math.cos(phi), math.sin(a) * math.sin(phi), math.cos(a)))
            ring.append(bm.verts.new(c + (q @ dloc) * radius))
        ring_list.append(ring)
    for k in range(seg):
        bm.faces.new((centre, ring_list[0][k], ring_list[0][(k + 1) % seg]))
    for i in range(rings - 1):
        a, b = ring_list[i], ring_list[i + 1]
        for k in range(seg):
            bm.faces.new((a[k], b[k], b[(k + 1) % seg], a[(k + 1) % seg]))
    bm.normal_update()
    ob = bm_to_object(bm, "cap")
    shade_smooth(ob.data)
    return ob


IRIS_DEG = 42.0        # iris edge, degrees from the eye axis (fills about 90% of the visible eye)
PUPIL_DEG = 28.0       # pupil edge (about 70% of the iris width: a big dark pupil)


def lin_to_srgb(lin):
    lin = np.clip(lin, 0, None)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)


def eye_texture(size=512):
    """Golden-green iris (radial gradient, lighter inner ring, fibres, darker rim), black pupil,
    a thin dark limbal ring, a dark olive rim out to the lids, and an eye white beyond that is only
    seen when the eye turns far.
    Returns sRGB-encoded RGBA floats (the PNG is a colour map; three.js reads it as sRGB)."""
    yy, xx = np.mgrid[0:size, 0:size]
    x = (xx + 0.5) / size - 0.5
    y = (yy + 0.5) / size - 0.5
    rr = np.sqrt(x * x + y * y) / 0.5          # 0 centre .. 1 at EYE_UV_MAX
    th = rr * math.degrees(EYE_UV_MAX)         # degrees from the eye axis
    ang = np.arctan2(y, x)
    t = np.clip((th - PUPIL_DEG) / (IRIS_DEG - PUPIL_DEG), 0, 1)[..., None]
    stops = [(0.00, "#7E6E1C"), (0.30, "#B09A2C"), (0.62, "#C7B03E"), (0.86, "#A28E2A"), (1.00, "#55491A")]
    col = np.zeros((size, size, 3))
    for (t0, c0), (t1, c1) in zip(stops[:-1], stops[1:]):
        k = np.clip((t - t0) / (t1 - t0), 0, 1)
        seg = (t >= t0) & (t <= t1)
        col = np.where(seg, srgb_to_lin(c0) + (srgb_to_lin(c1) - srgb_to_lin(c0)) * k, col)
    lower = smoothstep(0.0, 1.0, -np.sin(ang))[..., None]       # lighter gold low in the iris,
    upper = smoothstep(0.0, 1.0, np.sin(ang))[..., None]        # darker under the upper lid
    col = col * (1 + 0.22 * lower) * (1 - 0.38 * upper)
    fib = 0.5 + 0.5 * np.sin(ang * 46 + np.sin(ang * 7) * 2.0) * np.sin(ang * 23 + 1.3)
    col = col * (0.90 + 0.14 * fib[..., None])
    band = srgb_to_lin("#221C0E")                                # thin dark limbal ring
    ring = smoothstep(IRIS_DEG - 3.0, IRIS_DEG + 0.5, th)[..., None]
    col = col * (1 - ring) + band * ring
    rim = srgb_to_lin("#3A3316")                                 # dark olive rim that fills the opening at rest
    rr2 = smoothstep(IRIS_DEG + 1.5, IRIS_DEG + 4.0, th)[..., None]
    col = col * (1 - rr2) + rim * rr2
    white = srgb_to_lin("#E9E3D6")                               # eye white: only seen when the eye turns far,
    wt = smoothstep(57.0, 63.0, th)[..., None]                   # so a turned eye never shows a dark smear
    col = col * (1 - wt) + white * wt
    pup = (1 - smoothstep(PUPIL_DEG - 1.0, PUPIL_DEG + 0.6, th))[..., None]
    col = col * (1 - pup) + srgb_to_lin("#050403") * pup
    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., :3] = lin_to_srgb(col)
    return out


MOUTH_NU = 26
MOUTH_NV = 3


def mouth_shape(kind):
    """2D (x, z) grids for the mouth decal and tongue, same topology per key."""
    nu, nv = MOUTH_NU, MOUTH_NV
    u = np.linspace(-1, 1, nu + 1)
    if kind == "neutral":       # wide gentle closed smile along the muzzle, corners up
        w, curve, th, tip = 0.094, 0.0100, 0.0019, 0.0030
    elif kind == "smile":       # wider, deeper, corners well up
        w, curve, th, tip = 0.104, 0.0200, 0.0030, 0.0055
    elif kind == "open":        # rounded oval
        w, curve, th, tip = 0.046, 0.0030, MOUTH_OPEN_H, 0.0
    else:                       # puff: small pursed line
        w, curve, th, tip = 0.026, 0.0015, 0.0034, 0.0
    up = curve * (u ** 2) - curve * 0.62 + tip * np.abs(u) ** 6
    prof = np.sqrt(np.clip(1 - u ** 2, 0, 1)) ** (1.0 if kind == "open" else 0.75)
    lo = up - th * prof
    if kind == "open":          # the top arcs up too, so the opening is an oval, never a box
        up = up + 0.0045 * np.sqrt(np.clip(1 - u ** 2, 0, 1))
    mouth = []
    for j in range(nv + 1):
        t = j / nv
        z = up * (1 - t) + lo * t
        mouth.append(np.stack([u * w / 2, z], 1))
    mouth = np.array(mouth)
    tongue = []
    tu = np.linspace(-1, 1, 12)
    for j in range(3):
        t = j / 2
        if kind == "open":
            tw = 0.028
            uu = tu * tw / w
            lo_t = (curve * uu ** 2 - curve * 0.62) - th * np.sqrt(np.clip(1 - uu ** 2, 0, 1))
            top = lo_t + 0.010 * np.sqrt(np.clip(1 - tu ** 2, 0, 1))
            z = top * (1 - t) + (lo_t + 0.0012) * t
            x = tu * tw / 2
        else:
            x = tu * 0.004
            z = np.interp(x, u * w / 2, lo) + 0.0003 + 0 * t
        tongue.append(np.stack([x, z], 1))
    return mouth, np.array(tongue)


def build_mouth(head, lod):
    """Decal mouth pressed onto the face; shape keys re-project other shapes."""
    bvh = BVHTree.FromObject(head, bpy.context.evaluated_depsgraph_get())
    m2, t2 = mouth_shape("neutral")
    bm = bmesh.new()

    def project(xz, lift):
        out = []
        for x, z in xz.reshape(-1, 2):
            hit, nrm = ray_surface(bvh, Vector((x, -0.5, MOUTH_Z + z)), Vector((0, 1, 0)))
            out.append(hit + nrm * lift)
        return out

    mv = project(m2, 0.0010)
    tv = project(t2, 0.0015)
    mverts = [bm.verts.new(p) for p in mv]
    tverts = [bm.verts.new(p) for p in tv]
    nu1 = MOUTH_NU + 1
    for j in range(MOUTH_NV):
        for i in range(MOUTH_NU):
            a = j * nu1 + i
            bm.faces.new((mverts[a], mverts[a + nu1], mverts[a + nu1 + 1], mverts[a + 1]))
    for j in range(2):
        for i in range(11):
            a = j * 12 + i
            bm.faces.new((tverts[a], tverts[a + 12], tverts[a + 13], tverts[a + 1]))
    bm.normal_update()
    ob = bm_to_object(bm, "mouth")
    col = np.concatenate([np.tile(MOUTH, (len(mv), 1)), np.tile(TONGUE, (len(tv), 1))])
    set_colors(ob.data, col)
    shade_smooth(ob.data)
    return ob, bvh, project


# --------------------------------------------------------------------------- colours

def freckle_mask_body(co, part):
    """Where freckle dots appear (0..1 = chance per dot cell): clusters, not an even scatter."""
    w = np.zeros(len(co))
    if part == "torso":
        for side in (1, -1):   # shoulder clusters
            w = np.maximum(w, gauss(co, (0.058 * side, -0.030, 0.214), 0.028))
            w = np.maximum(w, 0.8 * gauss(co, (0.072 * side, 0.010, 0.150), 0.022))
    elif part == "fleg":
        for side in (1, -1):   # upper leg and wrist clusters on the front
            w = np.maximum(w, gauss(co, (PAW_L.x * side, -0.048, 0.150), 0.020))
            w = np.maximum(w, gauss(co, (PAW_L.x * side, -0.082, 0.050), 0.019))
    elif part == "hleg":
        for side in (1, -1):   # a big patch on the outer haunch, a few on the foot
            w = np.maximum(w, gauss(co, (0.138 * side, -0.010, 0.104), 0.034))
            w = np.maximum(w, 0.7 * gauss(co, (TOE_L.x * side, -0.030, 0.030), 0.016))
    elif part == "tail":
        for k, c in enumerate(tail_joints()[1:6]):
            w = np.maximum(w, (0.9 if k % 2 == 0 else 0.6) * gauss(co, (c.x, c.y, c.z + 0.012), 0.026))
    return np.clip(w * 1.15, 0, 1)


def freckle_mask_head(co):
    w = gauss(co, (0.0, -0.100, 0.455 + HL), 0.030)            # forehead patch between the eyes
    w = np.maximum(w, 0.8 * gauss(co, (0.0, -0.040, 0.495 + HL), 0.032))   # top of the head
    for side in (1, -1):
        w = np.maximum(w, 0.8 * gauss(co, (0.100 * side, -0.066, 0.356 + HL), 0.019))  # a few on each cheek
        w = np.maximum(w, 0.7 * gauss(co, (0.114 * side, -0.032, 0.418 + HL), 0.018))  # beside the eyes
    return np.clip(w * 1.2, 0, 1)


def head_plate_mask(co, nr):
    """The tan plate continues under the chin and up the throat to just below the mouth."""
    across = 1 - smoothstep(0.016, 0.023, np.abs(co[:, 0]))
    under = smoothstep(0.05, 0.45, -nr[:, 2] - 0.4 * nr[:, 1])
    below = 1 - smoothstep(MOUTH_Z - 0.026, MOUTH_Z - 0.016, co[:, 2])
    front = 1 - smoothstep(-0.060, -0.040, co[:, 1])        # the throat front only, not the jowl underside
    return across * under * below * front


def body_colors(me, part):
    co, nr = verts_np(me), normals_np(me)
    col = np.tile(CLAY, (len(co), 1))
    w = np.zeros(len(co))
    if part == "torso":
        w = belly_plate_mask(co, nr)
    elif part in ("fleg", "hleg"):
        for c in toe_tips(part, 1) + toe_tips(part, -1):
            d = np.linalg.norm(co - np.array(c), axis=1)
            w = np.maximum(w, 1 - smoothstep(0.0078, 0.0092, d))
    elif part == "head":
        w = head_plate_mask(co, nr)
    elif part == "membrane":
        col = np.tile(MEMBRANE, (len(co), 1))
    elif part == "fin":
        col = np.tile(FIN, (len(co), 1))
    col = col * (1 - w[:, None]) + TAN * w[:, None]
    return col


def tip_colors(me, base, tip, start=0.62):
    """Tan tips along base->tip (horns, frills)."""
    co = verts_np(me)
    d = (tip - base)
    t = ((co - np.array(base)) @ np.array(d)) / d.length_squared
    w = smoothstep(start, start + 0.16, t)
    return np.tile(CLAY, (len(co), 1)) * (1 - w[:, None]) + TAN * w[:, None]


# --------------------------------------------------------------------------- crystal

def build_crystal():
    """Faceted-but-soft hexagonal ice crystal (<1k triangles), origin at centre."""
    bm = bmesh.new()
    seg = 6
    rings = [(-0.060, 0.0), (-0.034, 0.022), (0.030, 0.026), (0.062, 0.0)]
    vs = []
    for z, r in rings:
        if r == 0.0:
            vs.append([bm.verts.new((0, 0, z))])
        else:
            vs.append([bm.verts.new((math.cos(2 * math.pi * k / seg + 0.3) * r,
                                     math.sin(2 * math.pi * k / seg + 0.3) * r, z)) for k in range(seg)])
    for k in range(seg):
        bm.faces.new((vs[0][0], vs[1][(k + 1) % seg], vs[1][k]))
        bm.faces.new((vs[1][k], vs[1][(k + 1) % seg], vs[2][(k + 1) % seg], vs[2][k]))
        bm.faces.new((vs[2][k], vs[2][(k + 1) % seg], vs[3][0]))
    bm.normal_update()
    ob = bm_to_object(bm, "ice_crystal")
    bv = ob.modifiers.new("bevel", "BEVEL")
    bv.width = 0.0035
    bv.segments = 3
    bv.limit_method = "NONE"
    bv.harden_normals = False
    apply_modifiers(ob)
    me = ob.data
    shade_smooth(me)
    me.transform(Matrix.Rotation(math.radians(6), 4, "X") @ Matrix.Rotation(math.radians(-4), 4, "Y"))
    return ob
