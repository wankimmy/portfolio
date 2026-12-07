"""Bake Frosty's clay atlas: region colours + gold freckles + soft warm occlusion in one texture.

The parts carry two colour attributes: "Col" (warm white, tan plate, tips, membranes, mouth)
and "Frk" (where freckles may appear). Cycles bakes Col mixed with procedural freckle dots
(EMIT), then ambient occlusion (AO); numpy combines both into one sRGB PNG whose shadowed
creases lean warm (fake subsurface). The result is a plain MeshStandard base-colour map.
"""
import math
import os

import bmesh
import bpy
import numpy as np

import dragon_model as dm

FRECKLE_SCALE = 76.0  # voronoi cells per metre: dots of about 4 to 9 mm, varied


def _clay_faces(o, clay):
    return [f.material_index < len(o.material_slots) and o.material_slots[f.material_index].material == clay
            for f in o.data.polygons]


def unwrap(objs, clay):
    """One shared smart-projected atlas for every clay face of objs (other faces keep their UVs)."""
    for o in objs:
        if not o.data.uv_layers:
            o.data.uv_layers.new(name="UVMap")
    dm.set_active(objs[0])
    for o in objs:
        o.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    for o in objs:
        bm = bmesh.from_edit_mesh(o.data)
        sel = _clay_faces(o, clay)
        for f in bm.faces:
            f.select = sel[f.index]
        bmesh.update_edit_mesh(o.data)
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.004, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode="OBJECT")


def _bake_nodes(mat, target):
    """Emission = mix(Col, freckle colour, freckle dots inside the Frk mask)."""
    nt = mat.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    out = N("ShaderNodeOutputMaterial")
    emit = N("ShaderNodeEmission")
    col = N("ShaderNodeAttribute")
    col.attribute_name = "Col"
    frk = N("ShaderNodeAttribute")
    frk.attribute_name = "Frk"
    geo = N("ShaderNodeNewGeometry")
    vor = N("ShaderNodeTexVoronoi")
    vor.voronoi_dimensions = "3D"
    vor.feature = "F1"
    vor.inputs["Scale"].default_value = FRECKLE_SCALE
    vor.inputs["Randomness"].default_value = 0.85
    L(geo.outputs["Position"], vor.inputs["Vector"])
    sep = N("ShaderNodeSeparateColor")
    L(vor.outputs["Color"], sep.inputs["Color"])
    rad = N("ShaderNodeMapRange")              # dot radius 0.16 .. 0.34 of a cell
    rad.inputs["To Min"].default_value = 0.16
    rad.inputs["To Max"].default_value = 0.34
    L(sep.outputs["Red"], rad.inputs["Value"])
    lo = N("ShaderNodeMath")
    lo.operation = "SUBTRACT"
    lo.inputs[1].default_value = 0.035
    L(rad.outputs["Result"], lo.inputs[0])
    dot = N("ShaderNodeMapRange")              # 1 inside the dot, soft 0 edge
    dot.interpolation_type = "SMOOTHSTEP"
    dot.inputs["To Min"].default_value = 1.0
    dot.inputs["To Max"].default_value = 0.0
    L(vor.outputs["Distance"], dot.inputs["Value"])
    L(lo.outputs[0], dot.inputs["From Min"])
    L(rad.outputs["Result"], dot.inputs["From Max"])
    dens = N("ShaderNodeMath")                 # keep a cell when its random < mask density
    dens.operation = "MULTIPLY"
    dens.inputs[1].default_value = 1.0
    L(frk.outputs["Fac"], dens.inputs[0])
    keep = N("ShaderNodeMath")
    keep.operation = "LESS_THAN"
    L(sep.outputs["Green"], keep.inputs[0])
    L(dens.outputs[0], keep.inputs[1])
    fac = N("ShaderNodeMath")
    fac.operation = "MULTIPLY"
    L(dot.outputs["Result"], fac.inputs[0])
    L(keep.outputs[0], fac.inputs[1])
    tone = N("ShaderNodeMix")                  # each dot somewhere between the two freckle colours
    tone.data_type = "RGBA"
    tone.inputs["A"].default_value = (*dm.FRECKLE, 1)
    tone.inputs["B"].default_value = (*dm.FRECKLE_DARK, 1)
    L(sep.outputs["Blue"], tone.inputs["Factor"])
    mix = N("ShaderNodeMix")
    mix.data_type = "RGBA"
    L(tone.outputs["Result"], mix.inputs["B"])
    L(fac.outputs[0], mix.inputs["Factor"])
    L(col.outputs["Color"], mix.inputs["A"])
    L(mix.outputs["Result"], emit.inputs["Color"])
    L(emit.outputs["Emission"], out.inputs["Surface"])
    tex = N("ShaderNodeTexImage")
    tex.image = target
    nt.nodes.active = tex


def _face_mask(objs, attr, size, grow=4):
    """Pixels of the atlas covered by faces whose int face attribute attr is 1 (grown a little)."""
    mask = np.zeros((size, size), dtype=bool)
    for o in objs:
        me = o.data
        a = me.attributes.get(attr)
        if a is None or not me.uv_layers:
            continue
        flags = np.zeros(len(me.polygons), dtype=np.int32)
        a.data.foreach_get("value", flags)
        uv = np.zeros(len(me.loops) * 2)
        me.uv_layers.active.data.foreach_get("uv", uv)
        uv = uv.reshape(-1, 2) * size
        for p in me.polygons:
            if not flags[p.index]:
                continue
            pts = uv[list(p.loop_indices)]
            for k in range(1, len(pts) - 1):
                t = np.array([pts[0], pts[k], pts[k + 1]])
                x0, y0 = np.floor(t.min(0)).astype(int)
                x1, y1 = np.ceil(t.max(0)).astype(int)
                x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
                if x1 < x0 or y1 < y0:
                    continue
                yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
                (ax, ay), (bx, by), (cx, cy) = t
                den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
                if abs(den) < 1e-12:
                    continue
                w0 = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / den
                w1 = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / den
                inside = (w0 >= -0.02) & (w1 >= -0.02) & (1 - w0 - w1 >= -0.02)
                mask[y0:y1 + 1, x0:x1 + 1] |= inside
    for _ in range(grow):
        g = mask.copy()
        g[1:] |= mask[:-1]
        g[:-1] |= mask[1:]
        g[:, 1:] |= mask[:, :-1]
        g[:, :-1] |= mask[:, 1:]
        mask = g
    return mask


def bake_atlas(objs, clay, size, path, others=()):
    """Unwrap, bake and save the atlas; returns the Blender image (sRGB, saved to path)."""
    unwrap(objs, clay)
    sc = bpy.context.scene
    old_engine = sc.render.engine
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 1
    sc.render.bake.margin = 6
    sc.render.bake.use_clear = True
    emit_img = bpy.data.images.new("bake_emit", size, size, alpha=False, float_buffer=True)
    ao_img = bpy.data.images.new("bake_ao", size, size, alpha=False, float_buffer=True)
    # Other materials on these meshes bake into a throwaway image, never into their own textures.
    junk = bpy.data.images.new("bake_junk", 8, 8)
    added = []
    for m in others:
        n = m.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = junk
        added.append((m, n, m.node_tree.nodes.active))
        m.node_tree.nodes.active = n
    _bake_nodes(clay, emit_img)
    dm.set_active(objs[0])
    for o in objs:
        o.select_set(True)
    bpy.ops.object.bake(type="EMIT")
    clay.node_tree.nodes.active.image = ao_img
    sc.cycles.samples = 48
    # The eyeballs must not shadow the skin under them (it shows when the eyes close):
    # tuck every non-clay vertex into the head while baking AO, then put it back.
    saved = []
    for o in objs:
        me = o.data
        if me.shape_keys:
            raise RuntimeError("bake_atlas runs before the shape keys are added")
        clay_f = _clay_faces(o, clay)
        idx = sorted({v for p, c in zip(me.polygons, clay_f) if not c for v in p.vertices})
        if idx:
            co = dm.verts_np(me)
            saved.append((me, co.copy()))
            co[idx] = co[idx].mean(0)
            dm.set_verts(me, co)
    # Only these meshes may occlude: the desktop LOD sits on the same spot when the mobile LOD
    # bakes, and its surface (a hair off the mobile one) blotched the whole mobile AO.
    hidden = [o for o in bpy.context.scene.objects
              if o.type in ("MESH", "META", "CURVE") and o not in objs and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    bpy.ops.object.bake(type="AO")
    for o in hidden:
        o.hide_render = False
    for me, co in saved:
        dm.set_verts(me, co)
    for m, n, act in added:
        m.node_tree.nodes.remove(n)
        if act is not None:
            m.node_tree.nodes.active = act
    bpy.data.images.remove(junk)
    sc.render.engine = old_engine
    col = np.array(emit_img.pixels[:], dtype=np.float32).reshape(size, size, 4)[..., :3]
    ao = np.array(ao_img.pixels[:], dtype=np.float32).reshape(size, size, 4)[..., :1]
    bpy.data.images.remove(emit_img)
    bpy.data.images.remove(ao_img)
    ao = np.clip(ao, 0, 1)
    lid = _face_mask(objs, "lid", size)
    ao[lid] = 1.0                                # lid rims: no occlusion from the buried half
    warm = np.array([1.0, 0.84, 0.72], dtype=np.float32)
    tint = warm + (1 - warm) * np.sqrt(ao)       # creases lean warm, like light through clay
    lin = col * (0.80 + 0.20 * ao) * tint        # v2.1: stronger occlusion in the creases
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(np.clip(lin, 0, None), 1 / 2.4) - 0.055)
    out = np.ones((size, size, 4), dtype=np.float32)
    out[..., :3] = np.clip(srgb, 0, 1)
    name = os.path.splitext(os.path.basename(path))[0]
    im = bpy.data.images.get(name) or bpy.data.images.new(name, size, size, alpha=False)
    im.pixels.foreach_set(out.reshape(-1))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.filepath_raw = path
    im.file_format = "PNG"
    im.save()
    im.colorspace_settings.name = "sRGB"
    return im
