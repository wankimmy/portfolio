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
CLAY = srgb_to_lin("#F4F1EC")       # warm white body
TAN = srgb_to_lin("#D9B98C")        # belly plate, horn tips, toe tips, tail fin
MEMBRANE = srgb_to_lin("#E3C79F")   # wing membranes (lighter tan)
FRECKLE = srgb_to_lin("#D9954A")    # gold-orange dots
MOUTH = srgb_to_lin("#6B4636")      # smile line
TONGUE = srgb_to_lin("#E39191")
RIB = srgb_to_lin("#CFAE7F")          # wing finger ribs
FIN = srgb_to_lin("#D6A064")          # tail fin, a warmer tan

# ----------------------------------------------------------------------------- landmarks
HEAD_C = Vector((0.0, -0.024, 0.405))
HEAD_R = (0.126, 0.104, 0.102)
SNOUT_C = Vector((0.0, -0.096, 0.362))
MUZZLE_C = Vector((0.0, -0.128, 0.371))
CHEEK_L = Vector((0.080, -0.060, 0.352))
NOSTRIL_L = Vector((0.012, -0.141, 0.380))
MOUTH_Z = 0.339

EYE_R = 0.044          # eyeball radius (a true sphere: it can rotate in its socket)
EYE_X = 0.074
EYE_Z = 0.393
EYE_TOE = math.radians(20.0)
EYE_PROTRUDE = 0.020   # how far the eyeball dome stands out of the skin

NECK_A = Vector((0.0, -0.014, 0.232))
NECK_B = Vector((0.0, -0.022, 0.330))

SHOULDER_L = Vector((0.052, -0.030, 0.205))
ELBOW_L = Vector((0.057, -0.024, 0.118))
WRIST_L = Vector((0.060, -0.064, 0.032))
PAW_L = Vector((0.060, -0.100, 0.014))      # front toe base

HIP_L = Vector((0.062, 0.036, 0.080))
KNEE_L = Vector((0.092, -0.030, 0.066))
ANKLE_L = Vector((0.095, 0.040, 0.024))     # heel, at the back
TOE_L = Vector((0.098, -0.046, 0.012))      # hind toe base

# Wing (left), rest = half raised: shoulder, elbow, wrist, three finger tips, flank attach.
WING_S = Vector((0.045, 0.040, 0.228))
WING_E = Vector((0.128, 0.070, 0.262))
WING_W = Vector((0.196, 0.080, 0.300))
WING_T = [Vector((0.360, 0.096, 0.212)), Vector((0.290, 0.100, 0.170)), Vector((0.200, 0.090, 0.150))]
WING_B = Vector((0.060, 0.066, 0.165))

# Tail centreline (lies on the floor, curls round to the dragon's left) and radii.
TAIL_CTRL = [Vector((0.0, 0.070, 0.075)), Vector((0.004, 0.140, 0.044)), Vector((0.046, 0.200, 0.030)),
             Vector((0.118, 0.218, 0.024)), Vector((0.182, 0.178, 0.020)), Vector((0.232, 0.122, 0.017)),
             Vector((0.284, 0.090, 0.016))]
TAIL_RAD = [0.046, 0.036, 0.028, 0.022, 0.017, 0.013, 0.010]
N_TAIL = 6

HORN_L = [Vector((0.070, -0.010, 0.462)), Vector((0.082, -0.002, 0.512)), Vector((0.094, 0.028, 0.544))]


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
    mb_ellipsoid(mb, Vector((0, -0.014, 0.196)), (0.060, 0.056, 0.056))  # chest
    mb_capsule(mb, NECK_A, NECK_B, 0.050, 0.044)
    faces = 3300 if lod == "desktop" else 1350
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
    return [0.075 + 0.026 * k for k in range(10)]


def belly_plate_mask(co, nr):
    """Tan belly plate from the throat down to the belly, on the front of the torso."""
    z = co[:, 2]
    half_w = np.interp(z, [0.04, 0.10, 0.18, 0.25, 0.33], [0.032, 0.046, 0.040, 0.026, 0.022])
    across = 1 - smoothstep(half_w - 0.007, half_w + 0.003, np.abs(co[:, 0]))
    front = smoothstep(-0.15, -0.45, nr[:, 1])
    height = smoothstep(0.035, 0.055, z) * (1 - smoothstep(0.322, 0.338, z))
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
    """Small two-lobed tan fin at the tail tip (leaf / heart-like)."""
    j = tail_joints()
    tip, d = j[-1], (j[-1] - j[-2]).normalized()
    up = Vector((0, 0, 1))
    side = d.cross(up).normalized()
    lobes = []
    for sgn, deg in ((1, 62.0), (-1, 14.0)):   # both lobes rise off the floor, splayed like a leaf pair
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=18 if lod == "desktop" else 8,
                                  v_segments=10 if lod == "desktop" else 6, radius=1.0)
        for v in bm.verts:   # teardrop leaf along +x, flat in z
            x = v.co.x
            k = 0.55 + 0.45 * (1 - (x + 1) / 2) ** 0.3
            v.co = Vector((0.024 * (x + 1), v.co.y * 0.018 * k, v.co.z * 0.0045))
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

def build_front_legs(lod):
    parts = []
    for side in (1, -1):
        ob, mb = new_metaball(f"fleg_mb_{side}", 0.003)
        s = lambda v: sx(v, side)  # noqa: E731
        mb_ball(mb, s(SHOULDER_L) + Vector((0.004 * side, 0.004, 0.0)), 0.036)
        mb_capsule(mb, s(SHOULDER_L), s(ELBOW_L), 0.031, 0.028)
        mb_capsule(mb, s(ELBOW_L), s(WRIST_L), 0.027, 0.024)
        mb_ellipsoid(mb, s(Vector((0.060, -0.074, 0.019))), (0.029, 0.034, 0.019))
        for dx in (-0.016, 0.0, 0.016):
            mb_ball(mb, s(Vector((0.060 + dx * 1.1, -0.104, 0.0125))), 0.0122, stiff=1.2)
        faces = 520 if lod == "desktop" else 210
        o = blob_to_quads(ob, f"fleg_{'L' if side > 0 else 'R'}", 0.0026, faces)
        floor_clamp(o.data)
        parts.append(o)
    return parts


def build_hind_legs(lod):
    parts = []
    for side in (1, -1):
        ob, mb = new_metaball(f"hleg_mb_{side}", 0.003)
        s = lambda v: sx(v, side)  # noqa: E731
        mb_ball(mb, s(HIP_L) + Vector((-0.006 * side, 0.004, 0.004)), 0.034)
        # rounded haunch: the folded thigh bulging on the flank
        mb_ellipsoid(mb, s(Vector((0.090, 0.004, 0.074))), (0.048, 0.064, 0.052))
        mb_capsule(mb, s(KNEE_L), s(ANKLE_L), 0.022, 0.018)
        mb_ellipsoid(mb, s(Vector((0.098, -0.004, 0.017))), (0.027, 0.050, 0.017))
        for dx in (-0.016, 0.0, 0.016):
            mb_ball(mb, s(Vector((0.098 + dx * 1.1, -0.054, 0.0118))), 0.0115, stiff=1.2)
        faces = 600 if lod == "desktop" else 240
        o = blob_to_quads(ob, f"hleg_{'L' if side > 0 else 'R'}", 0.0028, faces)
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
        verts.append(bm.verts.new(to3(q, 0.010 * math.tanh(dmin / 0.03))))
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
    arm_r = list(np.linspace(0.0125, 0.0085, len(arm_pts)))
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
    """Ear-like horn sweeping back and up, slightly flattened, tan tip."""
    p = [sx(h, side) for h in HORN_L]
    pts, _ = resample(catmull(p, 6), 16 if lod == "desktop" else 8)
    s = np.linspace(0, 1, len(pts))
    rad = list(0.024 * (1 - s) ** 0.7 + 0.0065)
    ob = tube(f"horn_{side}", pts, rad, 16 if lod == "desktop" else 8, flat=0.72, tip_len=0.008)
    shade_smooth(ob.data)
    return ob


def build_frill(side, lod):
    """Small soft fin on the side of the head, with a round bud below it."""
    base = Vector((0.110 * side, 0.012, 0.420))
    d = Vector((0.78 * side, 0.40, 0.48)).normalized()
    pts = [base, base + d * 0.022, base + d * 0.044]
    ob = tube(f"frill_{side}", pts, [0.019, 0.0135, 0.006], 10 if lod == "desktop" else 7, flat=0.45, tip_len=0.008)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=10 if lod == "desktop" else 7, v_segments=7 if lod == "desktop" else 5,
                              radius=0.0105)
    bud = bm_to_object(bm, f"bud_{side}")
    bud.data.transform(Matrix.Translation((0.110 * side, -0.004, 0.366)))
    frill = join([ob, bud], f"frill_{'L' if side > 0 else 'R'}")
    subdivide(frill, 1 if lod == "desktop" else 0)
    return frill


def build_nubs(head, torso, lod):
    """3 soft nubs over the top of the head and 2 down the back of the neck."""
    dg = bpy.context.evaluated_depsgraph_get()
    bvh_h = BVHTree.FromObject(head, dg)
    bvh_t = BVHTree.FromObject(torso, dg)
    specs = []
    for ang, r in ((-14, 0.0130), (10, 0.0140), (34, 0.0125), (58, 0.0110)):
        a = math.radians(ang)
        d = Vector((0, math.sin(a), math.cos(a)))
        hit, nrm = ray_surface(bvh_h, HEAD_C + d * 0.3, -d)
        specs.append((hit, nrm, r, "head"))
    for z, r in ((0.300, 0.0105), (0.262, 0.0090)):
        o = Vector((0, 0.3, z))
        hit, nrm = ray_surface(bvh_t, o, Vector((0, -1, 0)))
        specs.append((hit, nrm, r, "neck"))
    objs = []
    for k, (hit, nrm, r, bone) in enumerate(specs):
        if hit is None:
            continue
        axis = (nrm + Vector((0, 0.15 if bone == "head" else 0.45, 0.25 if bone == "head" else 0))).normalized()
        pts = [hit - nrm * r * 0.5, hit + axis * r * 0.5, hit + axis * r * 1.35]
        ob = tube(f"nub_{k}", pts, [r, r * 0.85, r * 0.45], 10 if lod == "desktop" else 7, tip_len=r * 0.45)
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
    """Big round head with cheeks, a short rounded snout and muzzle bump, soft lid rims."""
    ob, mb = new_metaball("head_mb", 0.0038)
    mb_ellipsoid(mb, HEAD_C, HEAD_R)
    mb_ellipsoid(mb, SNOUT_C, (0.050, 0.042, 0.034))
    mb_ellipsoid(mb, Vector((0, -0.088, 0.402)), (0.026, 0.040, 0.036), stiff=1.4)   # bridge between the eyes
    mb_ball(mb, MUZZLE_C, 0.020, stiff=1.6)
    mb_ellipsoid(mb, Vector((0, -0.086, 0.334)), (0.052, 0.036, 0.020))     # chin
    for side in (1, -1):
        mb_ball(mb, sx(CHEEK_L, side), 0.040, stiff=1.4)
    mb_ellipsoid(mb, Vector((0, 0.006, 0.336)), (0.070, 0.064, 0.050))      # jowl over the neck top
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
        plane_c = c + f * (EYE_R - EYE_PROTRUDE)
        for a_deg in range(10, 171, 16):   # upper lid
            a = math.radians(a_deg)
            lift = math.sin(a)
            p = plane_c + (r * math.cos(a) + u * math.sin(a)) * (rho + 0.0015) - f * 0.002
            mb_ball(mb, p, 0.0052 + 0.0022 * lift, stiff=1.1)
        for a_deg in range(205, 336, 22):  # lower lid, thinner
            a = math.radians(a_deg)
            p = plane_c + (r * math.cos(a) + u * math.sin(a)) * (rho + 0.0012) - f * 0.002
            mb_ball(mb, p, 0.0040, stiff=1.1)
    remove(pob)
    faces = 3500 if lod == "desktop" else 1700
    head = blob_to_quads(ob, "head_skin", 0.0032, faces)
    # Tiny nostril dimples on the muzzle.
    me = head.data
    co, nr = verts_np(me), normals_np(me)
    for side in (1, -1):
        co -= nr * (0.0016 * gauss(co, sx(NOSTRIL_L, side), 0.0042))[:, None]
    set_verts(me, co)
    return head, centres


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
        # catchlights: a big one up toward the key light, a small one low on the other side
        L = Vector((-0.30, -0.88, 0.37)).normalized()
        S2 = Vector((0.26, -0.93, -0.22)).normalized()
        sh = []
        for dirv, ang in ((L, 0.30), (S2, 0.13)):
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


def eye_texture(size=512):
    """Golden-green iris with darker limbal ring and fibres, big black pupil (RGBA float)."""
    yy, xx = np.mgrid[0:size, 0:size]
    x = (xx + 0.5) / size - 0.5
    y = (yy + 0.5) / size - 0.5
    rr = np.sqrt(x * x + y * y) / 0.5          # 0 centre .. 1 at EYE_UV_MAX
    th = rr * math.degrees(EYE_UV_MAX)         # degrees from the eye axis
    ang = np.arctan2(y, x)
    iris_deg, pupil_deg = 52.0, 37.0
    inner = srgb_to_lin("#CDBE45")
    mid = srgb_to_lin("#B8A23A")
    outer = srgb_to_lin("#8A7A22")
    limbal = srgb_to_lin("#3A3414")
    t = np.clip((th - pupil_deg) / (iris_deg - pupil_deg), 0, 1)
    col = np.where(t[..., None] < 0.45,
                   inner + (mid - inner) * (t[..., None] / 0.45),
                   mid + (outer - mid) * ((t[..., None] - 0.45) / 0.55))
    fib = 0.5 + 0.5 * np.sin(ang * 46 + np.sin(ang * 7) * 2.0) * np.sin(ang * 23 + 1.3)
    col = col * (0.88 + 0.16 * fib[..., None])
    ring = smoothstep(iris_deg - 7, iris_deg - 1, th)
    col = col * (1 - ring[..., None]) + limbal * ring[..., None]
    pup = 1 - smoothstep(pupil_deg - 1.2, pupil_deg + 0.6, th)
    col = col * (1 - pup[..., None]) + srgb_to_lin("#050403") * pup[..., None]
    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., :3] = col
    return out


MOUTH_NU = 26
MOUTH_NV = 3


def mouth_shape(kind):
    """2D (x, z) grids for the mouth decal and tongue, same topology per key."""
    nu, nv = MOUTH_NU, MOUTH_NV
    u = np.linspace(-1, 1, nu + 1)
    if kind == "neutral":       # gentle closed smile line
        w, curve, th, tip = 0.070, 0.0085, 0.0018, 0.0
    elif kind == "smile":       # wide, deep, corners up
        w, curve, th, tip = 0.084, 0.0200, 0.0030, 0.0040
    elif kind == "open":
        w, curve, th, tip = 0.050, 0.0040, 0.0260, 0.0
    else:                       # puff: small pursed line
        w, curve, th, tip = 0.026, 0.0015, 0.0034, 0.0
    up = curve * (u ** 2) - curve * 0.62 + tip * np.abs(u) ** 6
    prof = np.sqrt(np.clip(1 - u ** 2, 0, 1)) ** (0.55 if kind == "open" else 0.75)
    lo = up - th * prof
    if kind == "open":
        up = up + 0.002 * prof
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
            lo_t = (curve * uu ** 2 - curve * 0.62) - th * np.sqrt(np.clip(1 - uu ** 2, 0, 1)) ** 0.55
            top = lo_t + 0.012 * np.sqrt(np.clip(1 - tu ** 2, 0, 1))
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
    """Where freckles may appear (0..1); the bake scatters the dots inside it."""
    if part == "torso":
        w = np.zeros(len(co))
        for side in (1, -1):   # shoulders
            w = np.maximum(w, gauss(co, (0.060 * side, -0.040, 0.212), 0.036))
        return w
    if part == "fleg":
        z = co[:, 2]
        return smoothstep(0.03, 0.06, z) * (1 - smoothstep(0.17, 0.21, z)) * 0.85
    if part == "hleg":
        return smoothstep(0.03, 0.06, co[:, 2]) * 0.8
    if part == "tail":
        return 0.55 * np.ones(len(co))
    return np.zeros(len(co))


def freckle_mask_head(co):
    w = gauss(co, (0.0, -0.090, 0.458), 0.048)              # forehead
    for side in (1, -1):
        w = np.maximum(w, gauss(co, (0.104 * side, -0.050, 0.400), 0.032))  # beside the eyes
        w = np.maximum(w, gauss(co, (0.092 * side, -0.070, 0.350), 0.026))  # cheeks
    w = np.maximum(w, 0.7 * gauss(co, (0.0, -0.118, 0.405), 0.012))       # bridge of the snout
    return np.clip(w * 1.3, 0, 1)


def body_colors(me, part):
    co, nr = verts_np(me), normals_np(me)
    col = np.tile(CLAY, (len(co), 1))
    w = np.zeros(len(co))
    if part == "torso":
        w = belly_plate_mask(co, nr)
    elif part in ("fleg", "hleg"):
        toe_y = -0.107 if part == "fleg" else -0.057
        w = smoothstep(toe_y + 0.005, toe_y - 0.006, co[:, 1]) * (1 - smoothstep(0.014, 0.024, co[:, 2]))
    elif part == "membrane":
        col = np.tile(MEMBRANE, (len(co), 1))
    elif part in ("horn", "frill"):
        pass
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
