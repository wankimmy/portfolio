"""Studio set-up and stills for Frosty: white floor, soft key, fill, rim, contact shadows."""
import math
import os

import bpy
import numpy as np
from mathutils import Vector


def material(name, base=(1, 1, 1), rough=0.75, spec=0.3, vcol=None, emit=None, emit_strength=0.0,
             alpha=1.0, image=None, double=False):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = (*base[:3], 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    bsdf.inputs["Specular IOR Level"].default_value = spec
    if vcol:
        vc = nt.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = vcol
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    if image is not None:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = image
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        nt.nodes.active = tex
    mat.use_backface_culling = not double
    if emit is not None:
        bsdf.inputs["Emission Color"].default_value = (*emit[:3], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_strength
    if alpha < 1.0:
        bsdf.inputs["Alpha"].default_value = alpha
        for attr, val in (("surface_render_method", "BLENDED"), ("blend_method", "BLEND")):
            try:
                setattr(mat, attr, val)
            except Exception:
                pass
        try:
            mat.use_backface_culling = True
        except Exception:
            pass
    return mat


def build_stage(coll, backdrop=None, ref_look=False):
    """backdrop None = pure white seamless studio; an (r, g, b) linear colour = plain backdrop.
    ref_look: look-dev like the style reference (soft top key, stronger rim, a lighter floor)."""
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    world = bpy.data.worlds.get("studio") or bpy.data.worlds.new("studio")
    scene.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    amb = nt.nodes.new("ShaderNodeBackground")      # soft ambient seen by the model
    amb.inputs["Color"].default_value = (0.92, 0.95, 1.0, 1)
    amb.inputs["Strength"].default_value = 0.30
    cam_bg = nt.nodes.new("ShaderNodeBackground")   # pure white seen by the camera
    cam_bg.inputs["Color"].default_value = (*(backdrop or (1, 1, 1)), 1)
    cam_bg.inputs["Strength"].default_value = 1.0
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
    nt.links.new(amb.outputs[0], mix.inputs[1])
    nt.links.new(cam_bg.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])
    ee = scene.eevee
    for attr, val in (("taa_render_samples", 64), ("use_shadows", True), ("use_raytracing", True),
                      ("shadow_ray_count", 2), ("shadow_step_count", 8), ("use_gtao", True)):
        try:
            setattr(ee, attr, val)
        except Exception:
            pass

    def area(name, loc, size, energy, color=(1, 1, 1)):
        li = bpy.data.lights.new(name, "AREA")
        li.size = size
        li.energy = energy
        li.color = color
        ob = bpy.data.objects.new(name, li)
        ob.location = loc
        d = Vector((0, 0, 0.25)) - Vector(loc)
        ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        coll.objects.link(ob)
        return ob

    if ref_look:
        area("key", (-0.35, -0.75, 1.9), 1.8, 30, (1.0, 0.97, 0.93))      # soft top key
        area("fill", (1.2, -1.0, 0.5), 1.8, 6, (0.95, 0.97, 1.0))
        area("rim", (-0.6, 1.1, 0.9), 0.9, 26, (1.0, 0.98, 0.95))
        area("rim2", (0.7, 1.0, 0.7), 0.7, 14, (0.95, 0.97, 1.0))
    else:
        area("key", (-0.9, -1.1, 1.4), 1.4, 22)
        area("fill", (1.2, -0.9, 0.6), 1.6, 7, (0.95, 0.97, 1.0))
        area("rim", (0.5, 1.2, 1.1), 0.8, 14, (0.9, 0.95, 1.0))
    me = bpy.data.meshes.new("floor")
    fc = backdrop or (1, 1, 1)
    if ref_look and backdrop:
        # seamless cyc: floor curving up into a wall behind, darker toward the top
        prof = [(y, 0.0) for y in np.linspace(-6.0, 1.4, 12)]
        for k in range(1, 13):
            t = math.radians(-90 + 90 * k / 12)
            prof.append((1.4 + 1.4 * math.cos(t), 1.4 + 1.4 * math.sin(t)))
        prof += [(2.8, z) for z in (2.5, 4.0, 8.0)]
        xs = (-9.0, 9.0)
        verts = [(x, y, z) for (y, z) in prof for x in xs]
        faces = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)]
        me.from_pydata(verts, [], faces)
        floor = bpy.data.objects.new("floor", me)
        mat = bpy.data.materials.get("studio_cyc") or bpy.data.materials.new("studio_cyc")
        try:
            mat.use_nodes = True
        except Exception:
            pass
        n = mat.node_tree
        n.nodes.clear()
        o = n.nodes.new("ShaderNodeOutputMaterial")
        bs = n.nodes.new("ShaderNodeBsdfPrincipled")
        bs.inputs["Base Color"].default_value = (*[min(1.0, c * 1.6) for c in backdrop], 1)
        bs.inputs["Roughness"].default_value = 0.95
        bs.inputs["Specular IOR Level"].default_value = 0.05
        tc = n.nodes.new("ShaderNodeTexCoord")
        sp = n.nodes.new("ShaderNodeSeparateXYZ")
        rp = n.nodes.new("ShaderNodeValToRGB")
        n.links.new(tc.outputs["Object"], sp.inputs[0])
        n.links.new(sp.outputs["Z"], rp.inputs["Fac"])
        rp.color_ramp.elements[0].position = 0.0
        rp.color_ramp.elements[0].color = (*[min(1.0, c * 1.7) for c in backdrop], 1)
        rp.color_ramp.elements[1].position = 1.0
        rp.color_ramp.elements[1].color = (*[c * 0.85 for c in backdrop], 1)
        n.links.new(rp.outputs["Color"], bs.inputs["Emission Color"])
        bs.inputs["Emission Strength"].default_value = 1.0
        n.links.new(bs.outputs["BSDF"], o.inputs["Surface"])
        floor.data.materials.append(mat)
    else:
        s6 = 6.0
        me.from_pydata([(-s6, -s6, 0), (s6, -s6, 0), (s6, s6, 0), (-s6, s6, 0)], [], [(0, 1, 2, 3)])
        floor = bpy.data.objects.new("floor", me)
        floor.data.materials.append(material("studio_floor" if backdrop is None else "studio_floor_grey", fc,
                                             rough=0.9, spec=0.1, emit=fc, emit_strength=0.86))
    coll.objects.link(floor)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    cam.data.lens = 85
    coll.objects.link(cam)
    scene.camera = cam
    return cam


def aim_camera(cam, yaw_deg, dist=2.1, target=(0, 0.02, 0.27), elev_deg=8.0, lens=85):
    t = Vector(target)
    yaw, el = math.radians(yaw_deg), math.radians(elev_deg)
    # yaw 0 = front (camera on -Y looking +Y)
    d = Vector((math.sin(yaw) * math.cos(el), -math.cos(yaw) * math.cos(el), math.sin(el)))
    cam.location = t + d * dist
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens


def render(path, w, h, transparent=False):
    scene = bpy.context.scene
    scene.render.resolution_x = w
    scene.render.resolution_y = h
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    ext = os.path.splitext(path)[1].lower()
    scene.render.image_settings.file_format = "WEBP" if ext == ".webp" else "PNG"
    scene.render.image_settings.color_mode = "RGBA" if transparent else "RGB"
    if ext == ".webp":
        scene.render.image_settings.quality = 90
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def compose_sheet(tiles, cols, tile_w, tile_h, out, labels_h=0):
    """Paste PNG tiles (row-major) onto one white sheet with Blender's image API."""
    rows = math.ceil(len(tiles) / cols)
    W, H = cols * tile_w, rows * tile_h
    sheet = np.ones((H, W, 4), dtype=np.float32)
    for i, path in enumerate(tiles):
        img = bpy.data.images.load(path)
        px = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
        r, c = divmod(i, cols)
        y0 = H - (r + 1) * tile_h
        x0 = c * tile_w
        sheet[y0:y0 + img.size[1], x0:x0 + img.size[0]] = px[:tile_h, :tile_w]
        bpy.data.images.remove(img)
    im = bpy.data.images.new("sheet", W, H, alpha=True)
    im.pixels.foreach_set(sheet.reshape(-1))
    im.filepath_raw = out
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)


def compose_sheet_rows(rows, out):
    """Stack row images (top to bottom), centred, on white."""
    imgs = [bpy.data.images.load(p) for p in rows]
    W = max(i.size[0] for i in imgs)
    H = sum(i.size[1] for i in imgs)
    sheet = np.ones((H, W, 4), dtype=np.float32)
    y = H
    for img in imgs:
        w, h = img.size
        px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
        y -= h
        x0 = (W - w) // 2
        sheet[y:y + h, x0:x0 + w] = px
        bpy.data.images.remove(img)
    im = bpy.data.images.new("sheet_rows", W, H, alpha=True)
    im.pixels.foreach_set(sheet.reshape(-1))
    im.filepath_raw = out
    im.file_format = "PNG"
    im.save()
    bpy.data.images.remove(im)
