"""Shared Blender helpers for the wizard and prop build scripts.

Mesh helpers build quad-based base cages (lathes and cube-spheres) that are
then subdivided, so every surface is smooth and subdivision-friendly.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLENDER_VERSION = ".".join(str(v) for v in bpy.app.version)


def repo(*parts):
    return os.path.join(REPO, *parts)


# --------------------------------------------------------------------------- scene

def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.unit_settings.system = "METRIC"
    return scene


def collection(name, parent=None):
    coll = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    parent = parent or bpy.context.scene.collection
    if coll.name not in parent.children:
        parent.children.link(coll)
    return coll


def link(ob, *colls):
    for c in colls:
        if ob.name not in c.objects:
            c.objects.link(ob)
    return ob


# --------------------------------------------------------------------------- materials

def srgb(hexstr):
    h = hexstr.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


def material(name, hexcol, rough=0.75, spec=0.3, emit=None, emit_strength=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = srgb(hexcol)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if emit:
        bsdf.inputs["Emission Color"].default_value = srgb(emit)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.surface_render_method = "BLENDED"
    mat.diffuse_color = srgb(hexcol)
    return mat


# --------------------------------------------------------------------------- meshes

def new_object(name, bm, mats=(), coll=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    for m in mats:
        me.materials.append(m)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def lathe(profile, segments=24, cap_bottom=True, cap_top=True, sx=1.0, sy=1.0):
    """Revolve [(radius, z), ...] (bottom to top) around Z. Returns bmesh."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            ring.append(bm.verts.new((r * math.cos(a) * sx, r * math.sin(a) * sy, z)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        a, b = rings[j], rings[j + 1]
        for i in range(segments):
            k = (i + 1) % segments
            bm.faces.new((a[i], a[k], b[k], b[i]))
    if cap_bottom:
        _cap(bm, rings[0], profile[0][1], flip=True)
    if cap_top:
        _cap(bm, rings[-1], profile[-1][1], flip=False)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def _cap(bm, ring, z, flip):
    c = bm.verts.new((sum(v.co.x for v in ring) / len(ring), sum(v.co.y for v in ring) / len(ring), z))
    n = len(ring)
    for i in range(n):
        tri = (ring[i], ring[(i + 1) % n], c)
        bm.faces.new(tri[::-1] if flip else tri)


def quad_sphere(radius=1.0, cuts=4):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co = v.co.normalized() * radius
    return bm


def tube(points, radii, segments=10, cap_start=True, cap_end=True):
    """Sweep a circle along a polyline (parallel-transport frames). Returns bmesh."""
    pts = [Vector(p) for p in points]
    bm = bmesh.new()
    t0 = (pts[1] - pts[0]).normalized()
    ref = Vector((0, 0, 1)) if abs(t0.z) < 0.9 else Vector((1, 0, 0))
    n = t0.cross(ref).normalized()
    rings = []
    prev_t = t0
    for i, p in enumerate(pts):
        if i == 0:
            t = t0
        elif i == len(pts) - 1:
            t = (pts[i] - pts[i - 1]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        # parallel transport the normal
        axis = prev_t.cross(t)
        if axis.length > 1e-8:
            ang = prev_t.angle(t)
            n = (Matrix.Rotation(ang, 3, axis.normalized()) @ n).normalized()
        prev_t = t
        b = t.cross(n).normalized()
        ring = []
        for k in range(segments):
            a = 2 * math.pi * k / segments
            ring.append(bm.verts.new(p + (n * math.cos(a) + b * math.sin(a)) * radii[i]))
        rings.append(ring)
    for j in range(len(rings) - 1):
        a, c = rings[j], rings[j + 1]
        for k in range(segments):
            m = (k + 1) % segments
            bm.faces.new((a[k], a[m], c[m], c[k]))
    for ring, p, do in ((rings[0], pts[0], cap_start), (rings[-1], pts[-1], cap_end)):
        if do:
            cv = bm.verts.new(p)
            for k in range(segments):
                bm.faces.new((ring[k], ring[(k + 1) % segments], cv))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def rounded_box(sx, sy, sz, edge=0.18):
    """Box cage with support loops near the edges: subdivides to a soft-edged block."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    for v in bm.verts:
        c = []
        for x in v.co:
            if abs(abs(x) - 1.0) < 1e-4:
                c.append(math.copysign(1.0, x))
            else:
                c.append(math.copysign(1.0 - edge, x))
        v.co = Vector((c[0] * sx / 2, c[1] * sy / 2, c[2] * sz / 2))
    return bm


def deform(bm, fn):
    for v in bm.verts:
        v.co = Vector(fn(v.co.copy()))
    return bm


def transform(bm, mat):
    bmesh.ops.transform(bm, matrix=mat, verts=bm.verts[:])
    return bm


def subdivide_apply(ob, levels=2):
    """Catmull-Clark subdivide and apply, then smooth shade."""
    if levels > 0:
        mod = ob.modifiers.new("subsurf", "SUBSURF")
        mod.levels = levels
        mod.render_levels = levels
        mod.quality = 3
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        old = ob.data
        ob.modifiers.clear()
        ob.data = me
        me.name = old.name
        bpy.data.meshes.remove(old)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def clay_noise(ob, amp=0.0006, freq=28.0, seed=0.0):
    """Low-amplitude handmade lumpiness along vertex normals (no visible facets)."""
    me = ob.data
    off = Vector((seed * 13.1, seed * 7.7, seed * 3.3))
    for v in me.vertices:
        p = v.co * freq + off
        d = noise.noise(p) * 0.7 + noise.noise(p * 2.3) * 0.3
        v.co += v.normal * (d * amp)
    me.update()
    return ob


def join(objs, name):
    """Join meshes (data stays separate per material slot)."""
    base = objs[0]
    with bpy.context.temp_override(active_object=base, selected_editable_objects=objs, object=base):
        bpy.ops.object.join()
    base.name = name
    base.data.name = name
    return base


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def apply_transform(ob):
    ob.data.transform(ob.matrix_world)
    ob.matrix_world = Matrix.Identity(4)


def rot(axis, deg):
    return Matrix.Rotation(math.radians(deg), 4, axis)


# --------------------------------------------------------------------------- rendering

def studio(scene, res=(900, 1100), samples=48):
    """Cycles look-dev: soft key, fill, faint rim, shadow-catcher floor, transparent film."""
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for backend in ("OPTIX", "CUDA", "HIP", "ONEAPI"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                if any(d.type == backend for d in prefs.devices):
                    for d in prefs.devices:
                        d.use = d.type == backend
                    scene.cycles.device = "GPU"
                    break
            except TypeError:
                continue
    except Exception:  # noqa: BLE001 - CPU fallback is fine
        pass
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"

    world = bpy.data.worlds.new("studio") if not scene.world else scene.world
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = next(n for n in nt.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (1.0, 1.0, 1.0, 1.0)
    bg.inputs["Strength"].default_value = 0.28

    coll = collection("_studio")

    def area(name, loc, energy, size, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.energy = energy
        ld.size = size
        ld.color = color
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        direction = Vector((0, 0, 0.45)) - Vector(loc)
        ob.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        coll.objects.link(ob)
        return ob

    area("key", (-1.6, -2.2, 2.6), 150, 2.6, (1.0, 0.98, 0.95))
    area("fill", (2.2, -1.6, 1.2), 40, 3.0, (0.95, 0.97, 1.0))
    area("rim", (0.8, 2.4, 2.0), 70, 1.5, (0.92, 0.96, 1.0))

    bpy.ops.mesh.primitive_plane_add(size=20)
    floor = bpy.context.active_object
    floor.name = "floor"
    floor.is_shadow_catcher = True
    for c in floor.users_collection:
        c.objects.unlink(floor)
    coll.objects.link(floor)

    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    coll.objects.link(cam)
    scene.camera = cam
    return cam


def aim_camera(cam, yaw_deg, target=(0, 0, 0.5), dist=3.2, height=0.62, lens=70, ortho=None):
    a = math.radians(yaw_deg)
    # yaw 0 = front (camera on -Y looking +Y)
    pos = Vector((math.sin(a) * dist, -math.cos(a) * dist, height))
    cam.location = pos
    cam.rotation_euler = (Vector(target) - pos).to_track_quat("-Z", "Y").to_euler()
    if ortho:
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = ortho
    else:
        cam.data.type = "PERSP"
        cam.data.lens = lens


def render_to_array(scene, path):
    """Render, composite over white, return float RGB array (H, W, 3) top-down."""
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    bpy.data.images.remove(img)
    rgb, a = px[..., :3], px[..., 3:4]
    # PNG from Blender is straight alpha in sRGB space: composite in display space.
    out = rgb * a + (1.0 - a)
    return out[::-1]


def save_array(arr, path, fmt="PNG", quality=90):
    """Save top-down float RGB(A) array with Blender's image writer."""
    h, w = arr.shape[:2]
    if arr.shape[2] == 3:
        arr = np.concatenate([arr, np.ones((h, w, 1), np.float32)], axis=2)
    img = bpy.data.images.new("tmp_save", w, h, alpha=True)
    img.colorspace_settings.name = "sRGB"
    img.pixels[:] = np.ascontiguousarray(arr[::-1]).ravel()
    img.filepath_raw = path
    img.file_format = fmt
    scene = bpy.context.scene
    if fmt == "WEBP":
        scene.render.image_settings.file_format = "WEBP"
        scene.render.image_settings.quality = quality
        scene.render.image_settings.color_mode = "RGB"
        img.save_render(path, scene=scene)
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGBA"
    else:
        img.save()
    bpy.data.images.remove(img)
