"""Frosty v3: the body sculpt from the Hunyuan3D-2mini raw mesh, made rig-ready.

Owner decision 2026-12-06: the v3 SHAPE derives from the style reference through
Hunyuan3D-2mini (tools/generate_dragon_hunyuan_v4.py, seed 21). Only the shape is used:
colours come from our palette and the freckles from dragon_bake.py.

Steps (all from tools/ref/frosty-hunyuan-raw-s21.glb, so the build stays reproducible):
  1. scale and place to the contract (0.549 m to the horn tips, facing -Y, origin between the
     feet on z = 0), the front toes where the rig's front paws are;
  2. cut away the AI wings and tail (thick blobs) and the AI hind legs (fused with the front paws,
     so they could not walk): procedural v2.1 wings, tail, fin and hind legs replace them, and a
     procedural rump fills the cut behind the hips;
  3. mirror the dragon's right half (-X, where the hind leg shows) onto the left;
  4. fill holes, voxel remesh (closes the cuts, drops floaters), smooth the photo noise, then
     QuadriFlow to clean quads for each LOD;
  5. carve eye sockets where the reference's eyes are (the v2 eyeballs, lids and catchlights are
     procedural).
The second half (apply_constants, build_lod, weight_all, join_parts) is the v3 path of build_dragon.py.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import dragon_model as dm

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, "tools", "ref", "frosty-hunyuan-raw-s21.glb")
RAW_HELP = ("missing tools/ref/frosty-hunyuan-raw-s21.glb (gitignored, never committed). Make it first:\n"
            "  tools/hy3d-venv/Scripts/python.exe tools/prep_frosty_v3_ref.py\n"
            "  tools/hy3d-venv/Scripts/python.exe tools/generate_dragon_hunyuan_v4.py --seed 21\n"
            "or build the all-procedural v2.1 model with -- --v21")
HEIGHT = 0.549          # floor to horn tips (v2.1 contract)
FRONT_TOE_Y = -0.123    # the rig's front paws (v2.1 hand bones) reach this far forward
VOXEL = 0.0024
FACES = {"desktop": 9200, "mobile": 4000}    # quads: about 18.4k / 8k triangles (totals ~27.8k / ~11.7k)

# Regions cut from the raw sculpt (after placement), in metres. The wing is the thin part
# (membrane under WING_THIN thick) beside and behind the shoulders, below the head frills.
WING_CUT = dict(x_min=0.070, z_min=0.120, z_max=0.315, y_min=-0.050)
WING_THIN = 0.022
TAIL_CUT_Y = 0.118      # behind the rump: the AI tail (lies straight back, thick)
HIND_CUT = dict(y_min=0.005, z_max=0.135)   # the AI hind legs (thin, pointing back): v2.1 hind legs replace them
OUTER_X = 0.078         # below HIND_CUT z_max, outside this: the AI hind feet beside the front paws


def _import_raw():
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=RAW)
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == "MESH"]
    ob = meshes[0] if len(meshes) == 1 else dm.join(meshes, "sculpt_raw")
    bpy.context.view_layer.update()
    me = ob.data
    me.transform(ob.matrix_world)
    ob.matrix_world.identity()
    for o in new:
        if o is not ob:
            bpy.data.objects.remove(o, do_unlink=True)
    ob.name = me.name = "sculpt_raw"
    return ob


def place(ob):
    """Scale to HEIGHT, centre X on the head, put the front toes at FRONT_TOE_Y, floor at z = 0."""
    co = dm.verts_np(ob.data)
    co -= [0, 0, co[:, 2].min()]
    co *= HEIGHT / co[:, 2].max()
    head = co[co[:, 2] > 0.30]
    co[:, 0] -= 0.5 * (np.percentile(head[:, 0], 2) + np.percentile(head[:, 0], 98))
    low = co[co[:, 2] < 0.012]
    co[:, 1] += FRONT_TOE_Y - low[:, 1].min()
    dm.set_verts(ob.data, co)
    return co


def thickness(ob):
    """Distance through the mesh along each vertex's inward normal (ray cast)."""
    me = ob.data
    bvh = BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())
    co, nr = dm.verts_np(me), dm.normals_np(me)
    out = np.full(len(co), 1.0)
    for i in range(len(co)):
        d = Vector(-nr[i])
        hit = bvh.ray_cast(Vector(co[i]) + d * 0.0004, d, 0.2)
        if hit[0] is not None:
            out[i] = hit[3]
    return out


def cut_mask(ob, co):
    ax = np.abs(co[:, 0])
    w = WING_CUT
    zone = (ax > w["x_min"]) & (co[:, 2] > w["z_min"]) & (co[:, 2] < w["z_max"]) & (co[:, 1] > w["y_min"])
    idx = np.nonzero(zone)[0]
    wing = np.zeros(len(co), dtype=bool)
    if len(idx):
        th = thickness(ob)
        wing = zone & (th < WING_THIN)
        # grow the thin set through the zone a little so the membrane edge goes with it
        wing = _grow(ob, wing, 4) & zone
    return wing


def box_cut(ob, lo, hi):
    """Boolean away an axis-aligned box (exact solver; the raw mesh is closed, so is the result)."""
    me = bpy.data.meshes.new("cutter")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector([lo[i] + (v.co[i] + 0.5) * (hi[i] - lo[i]) for i in range(3)])
    bm.to_mesh(me)
    bm.free()
    cutter = dm.link_scene(bpy.data.objects.new("cutter", me))
    mod = ob.modifiers.new("cut", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.object = cutter
    ob.data = dm.eval_to_mesh(ob, ob.name)
    ob.modifiers.clear()
    bpy.data.objects.remove(cutter, do_unlink=True)
    bpy.context.view_layer.update()      # drop the removed cutter from the view layer


def _grow(ob, mask, steps):
    me = ob.data
    ev = np.zeros(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", ev)
    ev = ev.reshape(-1, 2)
    m = mask.copy()
    for _ in range(steps):
        g = m.copy()
        g[ev[:, 0]] |= m[ev[:, 1]]
        g[ev[:, 1]] |= m[ev[:, 0]]
        m = g
    return m


def delete_verts(ob, mask):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.nonzero(mask)[0]], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def symmetrize(ob):
    """Keep the dragon's right half (-X: its hind leg shows; the tail hides the left one) and mirror it."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.symmetrize(bm, input=bm.verts[:] + bm.edges[:] + bm.faces[:], direction="-X", dist=0.0008)
    bm.to_mesh(ob.data)
    bm.free()


def fill_holes(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
    edges = [e for e in bm.edges if e.is_boundary]
    if edges:
        bmesh.ops.holes_fill(bm, edges=edges, sides=0)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def voxel(ob, size):
    rm = ob.modifiers.new("vox", "REMESH")
    rm.mode = "VOXEL"
    rm.voxel_size = size
    rm.use_smooth_shade = True
    ob.data = dm.eval_to_mesh(ob, ob.name)
    ob.modifiers.clear()
    _keep_largest(ob)


def _keep_largest(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    seen, parts = set(), []
    for v in bm.verts:
        if v in seen:
            continue
        stack, comp = [v], []
        seen.add(v)
        while stack:
            a = stack.pop()
            comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        parts.append(comp)
    parts.sort(key=len, reverse=True)
    junk = [v for comp in parts[1:] for v in comp]
    if junk:
        bmesh.ops.delete(bm, geom=junk, context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def smooth(ob, factor=0.5, iters=6, keep=None):
    """Laplacian smoothing of the photo noise; keep (0..1 per vertex) holds detail in place."""
    me = ob.data
    co = dm.verts_np(me)
    ev = np.zeros(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", ev)
    ev = ev.reshape(-1, 2)
    deg = np.bincount(ev.ravel(), minlength=len(co)).astype(float)[:, None]
    f = factor * (1 - keep)[:, None] if keep is not None else factor
    for _ in range(iters):
        acc = np.zeros_like(co)
        np.add.at(acc, ev[:, 0], co[ev[:, 1]])
        np.add.at(acc, ev[:, 1], co[ev[:, 0]])
        avg = acc / np.maximum(deg, 1)
        co = co + (avg - co) * f
        # Taubin back-step so the volume does not shrink
        acc = np.zeros_like(co)
        np.add.at(acc, ev[:, 0], co[ev[:, 1]])
        np.add.at(acc, ev[:, 1], co[ev[:, 0]])
        avg = acc / np.maximum(deg, 1)
        co = co - (avg - co) * (f * 1.04 if np.ndim(f) else f * 1.04)
    dm.set_verts(me, co)


def quads(ob, faces, name):
    """QuadriFlow to about `faces` quads (decimate fallback), smooth shaded."""
    src = ob.data.copy()
    dm.set_active(ob)
    ok = False
    for attempt in range(3):
        try:
            res = bpy.ops.object.quadriflow_remesh(target_faces=int(faces * (1.0, 0.94, 1.06)[attempt]),
                                                   use_mesh_symmetry=True, use_preserve_sharp=False,
                                                   use_preserve_boundary=False, smooth_normals=True,
                                                   seed=attempt)
            ok = "FINISHED" in res and len(ob.data.polygons) > faces * 0.5
        except RuntimeError:
            ok = False
        if ok:
            break
        ob.data = src.copy()
    if not ok:
        print(f"[v3] {name}: quadriflow failed, decimated instead")
        dec = ob.modifiers.new("dec", "DECIMATE")
        dec.ratio = min(1.0, faces * 2 / max(1, len(ob.data.polygons)))
        ob.data = dm.eval_to_mesh(ob, name)
        ob.modifiers.clear()
    ob.name = ob.data.name = name
    dm.shade_smooth(ob.data)
    return ob


def rump():
    """A procedural rump that fills the cut behind the hips (the tail and the v2.1 hind legs,
    separate meshes, cover the rest). The AI hind feet are fused with its front paws, so they
    cannot be rigged to walk: v2.1 hind legs replace them."""
    ob, mb = dm.new_metaball("rump_mb", 0.0026)
    dm.mb_ellipsoid(mb, Vector((0.0, 0.050, 0.095)), (0.074, 0.074, 0.088))
    dm.mb_ellipsoid(mb, Vector((0.0, 0.070, 0.150)), (0.050, 0.050, 0.060))    # back above the rump
    for side in (1, -1):
        dm.mb_ball(mb, dm.sx(dm.HIP_L, side) + Vector((-0.012 * side, 0.004, 0.004)), 0.030)
    me = dm.eval_to_mesh(ob, "rump")
    dm.remove(ob)
    bpy.context.view_layer.update()
    return dm.link_scene(bpy.data.objects.new("rump", me))


def clean_sculpt():
    """The placed, cut, mirrored and remeshed high-resolution sculpt (shared by both LODs)."""
    ob = _import_raw()
    place(ob)
    box_cut(ob, (-1, TAIL_CUT_Y, -1), (1, 1, 1))
    box_cut(ob, (-1, HIND_CUT["y_min"], -1), (1, 1, HIND_CUT["z_max"]))
    for sgn in (1, -1):      # the AI hind feet and tail pieces beside the front paws
        box_cut(ob, (OUTER_X if sgn > 0 else -1, -1, -1), (1 if sgn > 0 else -OUTER_X, 1, HIND_CUT["z_max"]))
    voxel(ob, VOXEL)                     # clean manifold first, so the wing cut leaves fillable holes
    delete_verts(ob, cut_mask(ob, dm.verts_np(ob.data)))
    symmetrize(ob)
    fill_holes(ob)
    ob = dm.join([ob, rump()], "sculpt_raw")
    voxel(ob, VOXEL)                     # union: one skin
    smooth(ob, 0.45, 4)
    # the cut caps (rump, hindquarters, wing roots) get hidden under procedural parts: round them off
    co = dm.verts_np(ob.data)
    cap = np.maximum.reduce([
        dm.smoothstep(0.060, 0.100, co[:, 1]),
        dm.smoothstep(0.125, 0.095, co[:, 2]) * dm.smoothstep(-0.020, 0.010, co[:, 1]),
        dm.smoothstep(0.045, 0.065, np.abs(co[:, 0])) * dm.smoothstep(0.330, 0.300, co[:, 2])
        * dm.smoothstep(0.150, 0.180, co[:, 2]) * dm.smoothstep(-0.040, -0.010, co[:, 1]),
        dm.smoothstep(OUTER_X - 0.014, OUTER_X - 0.003, np.abs(co[:, 0])) * dm.smoothstep(0.160, 0.125, co[:, 2]),
    ])
    smooth(ob, 0.5, 24, keep=1 - cap)
    co = dm.verts_np(ob.data)            # enlarge the head, blended through the neck
    a, b, c = HEAD_PLANE
    k = dm.smoothstep(-0.030, 0.012, co[:, 2] - (a + b * (co[:, 1] - c)))[:, None]
    piv = np.array(HEAD_PIVOT)
    dm.set_verts(ob.data, co + (co - piv) * (HEAD_SCALE - 1) * k)
    ob.name = ob.data.name = "sculpt_hi"
    return ob


def lod_mesh(hi, lod):
    ob = dm.link_scene(bpy.data.objects.new(f"sculpt_{lod}", hi.data.copy()))
    quads(ob, FACES[lod], f"sculpt_{lod}")
    smooth(ob, 0.25, 2)
    return ob


def bvh_of(ob):
    return BVHTree.FromObject(ob, bpy.context.evaluated_depsgraph_get())


def front_hit(bvh, x, z):
    hit, _ = dm.ray_surface(bvh, Vector((x, -0.6, z)), Vector((0, 1, 0)))
    return hit


# --------------------------------------------------------------------------- v3 build parts
# build_dragon.py calls apply_constants() once, then build_lod / weight_all / join_parts.

HEAD_SCALE, HEAD_PIVOT = 1.12, Vector((0.0, -0.040, 0.306))      # a bigger, more babyish head


def head_pt(p):
    """A point of the original head on the enlarged one."""
    return HEAD_PIVOT + (Vector(p) - HEAD_PIVOT) * HEAD_SCALE


EYE_V3 = dict(R=0.0510, P=0.0235, TOE=10.0, X=0.0795, Z=head_pt((0, 0, 0.391)).z)
IRIS_V2, PUPIL_V2 = 52.0, 37.0      # the v2 eye the owner preferred (big dark pupil, golden ring)
WING_SCALE = 0.90                   # v2.1: 0.80
HEAD_PLANE = (0.296, 0.20, -0.10)   # head rigid above z = a + b * (y - c): under the chin, behind the skull


def apply_constants():
    """Point the shared dragon_model constants at the v3 sculpt (rig joints, eyes, mouth, face keys).
    The body, tail and hind-leg joints stay v2.1 (the clips were authored on them); the wing joints
    scale with the wing (WING_SCALE), and the clips rotate them relative to that rest pose."""
    dm.EYE_R, dm.EYE_PROTRUDE = EYE_V3["R"], EYE_V3["P"]
    dm.EYE_TOE = math.radians(EYE_V3["TOE"])
    dm.EYE_X, dm.EYE_Z = EYE_V3["X"], EYE_V3["Z"]
    dm.IRIS_DEG, dm.PUPIL_DEG = IRIS_V2, PUPIL_V2
    dm.NECK_A = Vector((0.0, -0.030, 0.222))
    dm.NECK_B = Vector((0.0, -0.040, 0.298))
    # the sculpt's front legs stand closer together than v2.1's
    dm.SHOULDER_L = Vector((0.054, -0.045, 0.195))
    dm.ELBOW_L = Vector((0.056, -0.050, 0.112))
    dm.WRIST_L = Vector((0.050, -0.072, 0.032))
    dm.PAW_L = Vector((0.048, -0.104, 0.014))
    dm.MOUTH_Z = head_pt((0, 0, 0.324)).z
    dm.MOUTH_OPEN_H = 0.017     # the v3 muzzle turns under at z 0.30: keep the open mouth on its front
    dm.CHEEK_L = head_pt((0.080, -0.150, 0.330))
    dm.NOSTRIL_L = head_pt((0.016, -0.205, 0.346))
    dm.CHIN_C = head_pt((0.0, -0.180, 0.297))
    dm.FACE_TARGET = (0.0, -0.090, 0.395)
    # v2.1 wings, a little larger (the reference's wings reach past the haunches)
    xf = lambda d: dm._wing_xf(d, scale=WING_SCALE)  # noqa: E731
    dm.WING_E = dm.WING_S + xf((0.083, 0.030, 0.046))
    dm.WING_W = dm.WING_S + xf((0.151, 0.040, 0.094))
    dm.WING_T = [dm.WING_S + xf(d) for d in ((0.315, 0.056, -0.016), (0.245, 0.060, -0.058), (0.155, 0.050, -0.078))]
    dm.WING_B = dm.WING_S + xf((0.015, 0.026, -0.063))


def head_weight(co):
    a, b, c = HEAD_PLANE
    return dm.smoothstep(-0.010, 0.008, co[:, 2] - (a + b * (co[:, 1] - c)))


def eye_centres(sculpt):
    """Eyeball centres where the reference's eyes are: the skin level round each eye ring, set back
    so the ball stands EYE_PROTRUDE out of it (the v2 proportion)."""
    bvh = bvh_of(sculpt)
    R, P = dm.EYE_R, dm.EYE_PROTRUDE
    rho = math.sqrt(2 * R * P - P * P)
    out = []
    for side in (1, -1):
        _, f, _ = dm.eye_frame(side)
        x0, z0 = dm.EYE_X * side, dm.EYE_Z
        ys = []
        for k in range(12):
            a = 2 * math.pi * k / 12
            hit = front_hit(bvh, x0 + rho * math.cos(a), z0 + rho * math.sin(a))
            if hit is not None:
                ys.append(hit.y)
        plane_c = Vector((x0, float(np.mean(ys)), z0))
        out.append(plane_c - f * (R - P))
    return out


def build_eyes(centres, lod):
    """dm.build_eyes with the v2 catchlights (a big one toward the key light, a small one low)."""
    eyes, old = dm.build_eyes(centres, lod)
    for o in old:                            # drop dm.build_eyes' own v2.1 catchlights
        bpy.data.objects.remove(o, do_unlink=True)
    shines = []
    L = Vector((-0.30, -0.88, 0.37)).normalized()
    S2 = Vector((0.26, -0.93, -0.22)).normalized()
    for k, side in enumerate((1, -1)):
        caps = [dm._cap(centres[k], d, ang, dm.EYE_R + 0.0007, 22 if lod == "desktop" else 12)
                for d, ang in ((L, 0.30), (S2, 0.13))]
        shines.append(dm.join(caps, f"shine_{'L' if side > 0 else 'R'}"))
    return eyes, shines


def eye_texture(size=512):
    """The v2 eye: golden iris (light inner, darker outer), fibres, dark limbal ring out to the lids,
    big black pupil. v2 stored these linear values without sRGB encoding, so three.js shows them
    darker and richer than the hex values; the owner preferred that look, so v3 keeps it on purpose."""
    yy, xx = np.mgrid[0:size, 0:size]
    x = (xx + 0.5) / size - 0.5
    y = (yy + 0.5) / size - 0.5
    th = np.sqrt(x * x + y * y) / 0.5 * math.degrees(dm.EYE_UV_MAX)
    ang = np.arctan2(y, x)
    inner, mid = dm.srgb_to_lin("#CDBE45"), dm.srgb_to_lin("#B8A23A")
    outer, limbal = dm.srgb_to_lin("#8A7A22"), dm.srgb_to_lin("#3A3414")
    t = np.clip((th - PUPIL_V2) / (IRIS_V2 - PUPIL_V2), 0, 1)[..., None]
    col = np.where(t < 0.45, inner + (mid - inner) * (t / 0.45), mid + (outer - mid) * ((t - 0.45) / 0.55))
    fib = 0.5 + 0.5 * np.sin(ang * 46 + np.sin(ang * 7) * 2.0) * np.sin(ang * 23 + 1.3)
    col = col * (0.88 + 0.16 * fib[..., None])
    glow = np.clip(-y * 2.6, 0, 1)[..., None]      # light pools low in the iris
    col = col * (1 + 1.5 * glow)
    ring = dm.smoothstep(IRIS_V2 - 7, IRIS_V2 - 1, th)[..., None]
    col = col * (1 - ring) + limbal * ring
    pup = (1 - dm.smoothstep(PUPIL_V2 - 1.2, PUPIL_V2 + 0.6, th))[..., None]
    col = col * (1 - pup) + dm.srgb_to_lin("#050403") * pup
    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., :3] = col
    return out


def plate_mask(co, nr):
    """Tan belly plate up the front of the body and throat to under the chin."""
    z = co[:, 2]
    half_w = np.interp(z, [0.04, 0.10, 0.18, 0.25, 0.30], [0.030, 0.044, 0.040, 0.027, 0.024])
    across = 1 - dm.smoothstep(half_w - 0.007, half_w + 0.003, np.abs(co[:, 0]))
    facing = np.maximum(dm.smoothstep(-0.15, -0.45, nr[:, 1]),
                        dm.smoothstep(0.05, 0.45, -nr[:, 2] - 0.4 * nr[:, 1]) * dm.smoothstep(0.26, 0.28, z))
    height = dm.smoothstep(0.040, 0.060, z) * (1 - dm.smoothstep(0.298, 0.306, z))
    front = 1 - dm.smoothstep(-0.050, -0.020, co[:, 1])
    return across * facing * height * front


def sculpt_colors(me):
    co, nr = dm.verts_np(me), dm.normals_np(me)
    ax = np.abs(co[:, 0])
    w = plate_mask(co, nr)
    w = np.maximum(w, dm.smoothstep(0.022, 0.016, co[:, 2]) * dm.smoothstep(-0.104, -0.112, co[:, 1]))  # toe tips
    w = np.maximum(w, dm.smoothstep(0.520, 0.537, co[:, 2]) * dm.smoothstep(0.045, 0.060, ax))         # horn tips
    w = np.maximum(w, dm.smoothstep(0.143, 0.159, ax) * dm.smoothstep(0.30, 0.32, co[:, 2]))           # frill tips
    col = np.tile(dm.CLAY, (len(co), 1)) * (1 - w[:, None]) + dm.TAN * w[:, None]
    attr = me.attributes.get("nostril")
    if attr is not None:
        hit = np.zeros(len(co), dtype=np.int32)
        attr.data.foreach_get("value", hit)
        col[hit == 1] = dm.MOUTH
    return col


def nostrils(ob):
    """Two small almond nostrils laid on the muzzle."""
    bvh, out = bvh_of(ob), []
    for side in (1, -1):
        hit = front_hit(bvh, dm.NOSTRIL_L.x * side, dm.NOSTRIL_L.z + 0.004)
        if hit is None:
            continue
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1.0)
        turn = Matrix.Rotation(math.radians(-32 * side), 4, "Y")
        bmesh.ops.transform(bm, matrix=Matrix.Translation(hit) @ turn @ Matrix.Diagonal((0.0026, 0.0012, 0.0040, 1)),
                            verts=bm.verts)
        o = dm.bm_to_object(bm, f"nostril_{side}")
        dm.shade_smooth(o.data)
        o.data.attributes.new("nostril", "INT", "POINT").data.foreach_set("value", [1] * len(o.data.vertices))
        out.append(o)
    return out


def tail_spines(lod):
    """A row of soft little spines down the tail (they follow the tail bones by position)."""
    j, out = dm.tail_joints(), []
    for i in range(len(j) - 2):
        for t in (0.15, 0.65):
            p, d = j[i].lerp(j[i + 1], t), (j[i + 1] - j[i]).normalized()
            k = (i + t) / (len(j) - 2)
            up = (Vector((0, 0, 1)) - d * d.z).normalized()
            r = float(np.interp(k, np.linspace(0, 1, len(dm.TAIL_RAD)), dm.TAIL_RAD))
            h = 0.020 * (1 - 0.55 * k)
            base = p + up * (r - 0.004)
            o = dm.tube("spine", [base, base + up * h * 0.55 + d * 0.002, base + up * h + d * 0.007],
                        [h * 0.50, h * 0.36, h * 0.14], 10 if lod == "desktop" else 6)
            # small parts: no baked occlusion, or they turn grey
            o.data.attributes.new("lid", "INT", "FACE").data.foreach_set("value", [1] * len(o.data.polygons))
            out.append(o)
    return out


def plate_grooves(ob):
    """Soft horizontal grooves across the belly plate (clay-soft, never scaly), as v2.1."""
    me = ob.data
    co, nr = dm.verts_np(me), dm.normals_np(me)
    plate = plate_mask(co, nr) * dm.smoothstep(0.285, 0.270, co[:, 2])
    groove = np.zeros(len(co))
    for z in dm.plate_rows():
        groove += np.exp(-((co[:, 2] - z) / 0.0026) ** 2)
    dm.set_verts(me, co - nr * (0.0021 * groove * plate)[:, None])


_HI = {}


def build_sculpt(lod):
    """The rig-ready sculpt for one LOD: quads, clay noise, plate grooves, eye openings and lids."""
    if "hi" not in _HI:
        _HI["hi"] = clean_sculpt()
        _HI["hi"].hide_render = True
    ob = lod_mesh(_HI["hi"], lod)
    dm.floor_clamp(ob.data)
    dm.clay_noise(ob.data, 0.0004 if lod == "desktop" else 0.0002, seed=3.0)   # big mobile faces facet
    plate_grooves(ob)
    centres = eye_centres(ob)
    dm.carve_eye_openings(ob, centres)
    lids = [dm.lid_ring(side, centres[k], lod) for k, side in enumerate((1, -1))]
    ob = dm.join([ob] + lids + nostrils(ob), f"sculpt_{lod}")
    return ob, centres


def finish_hi():
    hi = _HI.pop("hi", None)
    if hi is not None:
        bpy.data.objects.remove(hi, do_unlink=True)
        bpy.context.view_layer.update()


def no_occlusion(ob):
    """The flank under each haunch is hidden at rest but shows when Frosty stands or walks: keep it
    out of the baked occlusion (the bake treats faces tagged "lid" as unshadowed; tag removed after)."""
    me = ob.data
    attr = me.attributes.get("lid") or me.attributes.new("lid", "INT", "FACE")
    c = np.zeros(len(me.polygons) * 3)
    me.polygons.foreach_get("center", c)
    c = c.reshape(-1, 3)
    vals = np.zeros(len(me.polygons), dtype=np.int32)
    attr.data.foreach_get("value", vals)
    flank = (np.abs(c[:, 0]) > 0.050) & (c[:, 2] < 0.165) & (c[:, 1] > -0.060) & (c[:, 1] < 0.110)
    vals[flank] = 1
    attr.data.foreach_set("value", vals)


def build_lod(lod, mats, tri_report=False):
    """All v3 parts of one LOD, coloured, with materials, unjoined (same dict as build_dragon v2.1)."""
    sculpt, centres = build_sculpt(lod)
    tail, _ = dm.build_tail(lod)
    tail = dm.join([tail] + tail_spines(lod), tail.name)
    fin = dm.build_tail_fin(lod)
    hlegs = dm.build_hind_legs(lod)
    wings = [dm.build_wing(s, lod) for s in (1, -1)]
    eyes, shines = build_eyes(centres, lod)
    mouth, _bvh, project = dm.build_mouth(sculpt, lod)
    for i, o in enumerate([tail] + hlegs):
        dm.clay_noise(o.data, 0.0005, seed=float(i * 3))
    dm.set_colors(sculpt.data, sculpt_colors(sculpt.data))
    no_occlusion(sculpt)
    dm.set_colors(tail.data, dm.body_colors(tail.data, "tail"))
    dm.set_colors(fin.data, dm.body_colors(fin.data, "fin"))
    for o in hlegs:
        dm.set_colors(o.data, dm.body_colors(o.data, "hleg"))
    for mem, _ribs in wings:
        dm.set_colors(mem.data, dm.body_colors(mem.data, "membrane"))
    clay = [sculpt, tail, fin] + hlegs + [w[0] for w in wings] + [w[1] for w in wings] + [mouth]
    clay_mat = mats["clay"] if lod == "desktop" else mats["clay_m"]
    for o in clay:
        o.data.materials.clear()
        o.data.materials.append(clay_mat)
        dm.set_mask(o.data, np.zeros(len(o.data.vertices)))      # no freckles (owner 2026-12-28)
    for o in eyes:
        o.data.materials.clear()
        o.data.materials.append(mats["eye"])
    for o in shines:
        o.data.materials.clear()
        o.data.materials.append(mats["shine"])
    if tri_report:
        for o in clay + eyes + shines:
            print(f"[tris] {lod} {o.name}: {sum(len(p.vertices) - 2 for p in o.data.polygons)}")
    return dict(sculpt=sculpt, head=sculpt, tail=tail, fin=fin, flegs=[], hlegs=hlegs, wings=wings,
                horns=[], frills=[], nubs=[], eyes=eyes, shines=shines, mouth=mouth,
                eye_centres=centres, project=project, clay=clay)


# --------------------------------------------------------------------------- v3 weights

def weight_sculpt(ob, rig):
    """Heat (auto) weights over the body core, then scripted fixes: the bottom on the hips, a smooth
    neck, the head rigid above HEAD_PLANE (eyes, lids, horns, frills), and the front legs."""
    import dragon_rig as dr
    core = {"hips", "spine", "chest", "neck", "head"}
    saved = {b.name: b.use_deform for b in rig.data.bones}
    for b in rig.data.bones:
        b.use_deform = b.name in core
    dm.set_active(rig)
    ob.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    for b in rig.data.bones:
        b.use_deform = saved[b.name]
    w = dr.read_groups(ob)
    co = dm.verts_np(ob.data)
    n = len(co)
    for k in core:
        w.setdefault(k, np.zeros(n))
    low = dm.smoothstep(0.13, 0.10, co[:, 2])            # the bottom follows the hips (no spine pull into the floor)
    for k in core - {"hips"}:
        w[k] = w[k] * (1 - low)
    w["hips"] = w["hips"] + low
    # neck: a smooth split along the short neck; head: rigid above the plane
    t = np.clip((co[:, 2] - dm.NECK_A.z) / (dm.NECK_B.z - dm.NECK_A.z), 0, 1.5)
    neckzone = dm.smoothstep(0.205, 0.235, co[:, 2]) * dm.smoothstep(0.090, 0.070, np.abs(co[:, 0]))
    hw = head_weight(co)
    neck_w = (1 - hw) * neckzone * dm.smoothstep(0.0, 0.35, t)
    keep = (1 - hw) * (1 - neckzone * dm.smoothstep(0.0, 0.35, t))
    for k in core:
        w[k] = w[k] * keep
    w["neck"] += neck_w
    w["head"] += hw
    # front legs: chain weights near each leg, blended over the auto weights
    for side, nm in ((1, "L"), (-1, "R")):
        m = lambda v: dm.sx(v, side)  # noqa: E731
        joints = [m(dm.SHOULDER_L) + Vector((0, 0, 0.02)), m(dm.ELBOW_L), m(dm.WRIST_L),
                  m(dm.PAW_L) + Vector((0, -0.02, 0))]
        names = [f"upperarm_{nm}", f"forearm_{nm}", f"hand_{nm}"]
        W, _, d = dr.chain_weights(co, joints, names, blend=0.3)
        paw = dm.smoothstep(0.040, 0.026, co[:, 2])
        W[:, 2] = np.maximum(W[:, 2], paw)
        W[:, :2] *= (1 - paw)[:, None]
        top = dm.smoothstep(dm.SHOULDER_L.z - 0.06, dm.SHOULDER_L.z + 0.005, co[:, 2])
        mask = (1 - dm.smoothstep(0.032, 0.048, d)) * dm.smoothstep(0.006, 0.016, co[:, 0] * side) \
            * (1 - dm.smoothstep(0.18, 0.215, co[:, 2])) * (1 - hw)
        # everything at paw height in front belongs to the paw (a hips pull would sink it into the floor)
        paw_zone = dm.smoothstep(0.060, 0.040, co[:, 2]) * dm.smoothstep(-0.005, -0.025, co[:, 1]) \
            * dm.smoothstep(0.0, 0.006, co[:, 0] * side)
        mask = np.maximum(mask, paw_zone)
        for k in list(w):
            w[k] = w[k] * (1 - mask)
        for i, nb in enumerate(names):
            w[nb] = w.get(nb, np.zeros(n)) + W[:, i] * (1 - top) * mask
        w["chest"] = w["chest"] + top * mask
    dr.finalize(ob, w)


def weight_all(parts, rig):
    import dragon_rig as dr
    weight_sculpt(parts["sculpt"], rig)
    dr.weight_tail(parts["tail"])
    dr.rigid(parts["fin"], dr.TAIL_BONES[-1])
    for ob, side in zip(parts["hlegs"], ("L", "R")):
        dr.weight_hind_leg(ob, side)
    for (mem, ribs), side in zip(parts["wings"], ("L", "R")):
        dr.weight_wing([mem, ribs], side)
    dr.rigid(parts["mouth"], "head")
    for ob in parts["shines"]:
        dr.rigid(ob, "head")
    for ob, side in zip(parts["eyes"], ("L", "R")):
        dr.rigid(ob, f"eye_{side}")
    for ob, mark in [(parts["mouth"], "_mouth"), (parts["eyes"][0], "_eyeL"), (parts["eyes"][1], "_eyeR"),
                     (parts["shines"][0], "_shineL"), (parts["shines"][1], "_shineR"), (parts["sculpt"], "_skin")]:
        dr.assign(ob, {mark: np.ones(len(ob.data.vertices))})


def join_parts(parts, rig, suffix):
    """dragon_body: tail, fin, hind legs, wings. dragon_head: the whole sculpt (one skin, so no seam),
    mouth, eyeballs and catchlights; it carries the face shape keys (exported sparse)."""
    import dragon_rig as dr
    body_objs = [parts["tail"], parts["fin"]] + parts["hlegs"] + [w[0] for w in parts["wings"]] \
        + [w[1] for w in parts["wings"]]
    body = dm.join(body_objs, f"dragon_body{suffix}")
    head = dm.join([parts["sculpt"], parts["mouth"]] + parts["eyes"] + parts["shines"], f"dragon_head{suffix}")
    for o in (body, head):
        o.parent = None
        for mo in list(o.modifiers):
            o.modifiers.remove(mo)
        dr.add_armature_mod(o, rig)
    return body, head
