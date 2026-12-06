"""Wizard skeleton: rest layout, armature creation and procedural skin weights.

Rest pose: standing, facing -Y, arms out and down (about 50 degrees from the
body), so the robe and sleeves bind cleanly. Sockets follow the hand frames:
  hand Z = palm normal, hand Y = wrist to fingertips, thumb on +X (R) / -X (L).
  staff_socket axes = (hand Y, hand Z, hand X): staff Z (shaft) runs up the thumb.
  book_socket axes = hand axes, lifted onto the palm: book Z = palm normal.

glTF export note: the Blender exporter appends a fixed axis change to every bone
node (GLTF_BONE_AXIS: bone Y becomes the child's up axis). So a socket bone's
matrix is the prop frame times GLTF_BONE_AXIS inverse; a prop added as a child
of the socket node in three.js then sits exactly in the prop frame.
"""
import math

import bpy
from mathutils import Matrix, Vector

V = Vector

HEAD_C = V((0.0, 0.0, 0.585))
HEAD_R = V((0.19, 0.175, 0.18))
EYE_X, EYE_Z = 0.07, 0.60

SHOULDER = V((0.118, -0.005, 0.372))
ARM_DIR = V((0.75, -0.12, -0.65)).normalized()
UPPER_LEN, FORE_LEN, HAND_LEN = 0.115, 0.11, 0.06
HAND_OFF = 0.03  # hand centre along hand Y from the wrist
# io_scene_gltf2 tree.py axis_basis_change (export_yup): joint = bone matrix @ GLTF_BONE_AXIS
GLTF_BONE_AXIS = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
GLTF_BONE_AXIS_INV = GLTF_BONE_AXIS.inverted()
BOOK_LIFT = 0.031  # book socket above the palm

# hat centreline (shared with the hat mesh)
HAT_BASE_Z, HAT_TIP_Z = 0.705, 1.06
HAT_BEND_Z0 = 0.80
HAT_BEND_DEG = 78.0
HAT_CURL_DEG = 70.0  # playful hook at the tip (the tip ends past horizontal)
HAT_BEND_DIR = V((0.55, 0.835, 0.0)).normalized()  # flops back and to his left
HAT_TILT_DEG = -7.0  # back tilt (shows the face)
HAT_PIVOT = V((0.0, 0.0, 0.70))


def mirror(v):
    return V((-v.x, v.y, v.z))


def eye_center(side):
    x = EYE_X * side
    dz = EYE_Z - HEAD_C.z
    y = -HEAD_R.y * math.sqrt(max(0.0, 1 - (x / HEAD_R.x) ** 2 - (dz / HEAD_R.z) ** 2))
    return V((x, y + 0.0025, EYE_Z))


def _hat_table(n=64):
    H = HAT_TIP_Z - HAT_BEND_Z0
    pts, angs = [V((0, 0, HAT_BEND_Z0))], [0.0]
    for i in range(1, n + 1):
        h = H * i / n
        u = h / H
        th = math.radians(HAT_BEND_DEG * u ** 2 + HAT_CURL_DEG * u ** 3.5)  # extra curl near the tip
        step = H / n
        pts.append(pts[-1] + (HAT_BEND_DIR * math.sin(th) + V((0, 0, 1)) * math.cos(th)) * step)
        angs.append(th)
    return pts, angs, H


_HAT = _hat_table()


def hat_tilt(p):
    return HAT_PIVOT + Matrix.Rotation(math.radians(HAT_TILT_DEG), 3, "X") @ (p - HAT_PIVOT)


def hat_bend(p):
    """Map a point of the straight hat cone onto the floppy, tilted hat."""
    p = V(p)
    if p.z > HAT_BEND_Z0:
        pts, angs, H = _HAT
        h = min(p.z - HAT_BEND_Z0, H)
        f = h / H * (len(pts) - 1)
        i = min(int(f), len(pts) - 2)
        t = f - i
        c = pts[i].lerp(pts[i + 1], t)
        th = angs[i] + (angs[i + 1] - angs[i]) * t
        r = V((p.x, p.y, 0.0))
        a = r.dot(HAT_BEND_DIR)
        b = r - HAT_BEND_DIR * a
        p = c + b + (HAT_BEND_DIR * math.cos(th) - V((0, 0, 1)) * math.sin(th)) * a
    return hat_tilt(p)


def hat_centerline(z):
    return hat_bend(V((0.0, 0.0, z)))


def arm_points(side):
    s = SHOULDER if side > 0 else mirror(SHOULDER)
    d = ARM_DIR if side > 0 else mirror(ARM_DIR)
    e = s + d * UPPER_LEN
    w = e + d * FORE_LEN
    return s, e, w, d


def hand_frame(side):
    """Rest hand frame (3x3, columns X, Y, Z) and hand centre."""
    s, e, w, d = arm_points(side)
    y = d.copy()
    palm = V((-side, 0.0, 0.0))  # palms face the body at rest
    z = (palm - y * palm.dot(y)).normalized()
    x = y.cross(z)
    m = Matrix((x, y, z)).transposed()
    return m, w + y * HAND_OFF


def bone_layout():
    """name -> (head, tail, parent, z_axis or None, matrix or None)."""
    B = {}
    B["root"] = (V((0, 0, 0)), V((0, 0.12, 0)), None, V((0, 0, 1)), None)
    B["hips"] = (V((0, 0, 0.17)), V((0, 0, 0.25)), "root", V((0, -1, 0)), None)
    B["spine"] = (V((0, 0, 0.25)), V((0, 0, 0.32)), "hips", V((0, -1, 0)), None)
    B["chest"] = (V((0, 0, 0.32)), V((0, 0, 0.415)), "spine", V((0, -1, 0)), None)
    B["neck"] = (V((0, 0, 0.415)), V((0, 0, 0.46)), "chest", V((0, -1, 0)), None)
    B["head"] = (V((0, 0, 0.46)), V((0, 0, 0.70)), "neck", V((0, -1, 0)), None)
    for side, sfx in ((1, "L"), (-1, "R")):
        c = eye_center(side)
        B[f"eye_{sfx}"] = (c, c + V((0, -0.03, 0)), "head", V((0, 0, 1)), None)
    B["beard_01"] = (V((0, -0.13, 0.50)), V((0, -0.175, 0.33)), "head", V((0, -1, 0)), None)
    zs = [0.735, 0.84, 0.94, HAT_TIP_Z]
    parent = "head"
    for i in range(3):
        h, t = hat_centerline(zs[i]), hat_centerline(zs[i + 1])
        name = f"hat_0{i + 1}"
        B[name] = (h, t, parent, V((0, -1, 0)), None)
        parent = name
    for side, sfx in ((1, "L"), (-1, "R")):
        s, e, w, d = arm_points(side)
        B[f"shoulder_{sfx}"] = (V((0.04 * side, 0.0, 0.385)), s, "chest", V((0, -1, 0)), None)
        B[f"upperarm_{sfx}"] = (s, e, f"shoulder_{sfx}", V((0, -1, 0)), None)
        B[f"forearm_{sfx}"] = (e, w, f"upperarm_{sfx}", V((0, -1, 0)), None)
        m, hc = hand_frame(side)
        B[f"hand_{sfx}"] = (w, w + d * HAND_LEN, f"forearm_{sfx}", m.col[2].copy(), None)
        foot = V((0.07 * side, -0.10, 0.035))
        B[f"foot_{sfx}"] = (foot, foot + V((0, -0.09, 0)), "root", V((0, 0, 1)), None)
    # sockets: full matrices
    mR, hcR = hand_frame(-1)
    staff_rot = Matrix((mR.col[1], mR.col[2], mR.col[0])).transposed()
    B["staff_socket"] = (hcR, None, "hand_R", None,
                         Matrix.Translation(hcR) @ staff_rot.to_4x4() @ GLTF_BONE_AXIS_INV)
    mL, hcL = hand_frame(1)
    pos = hcL + mL.col[2] * BOOK_LIFT
    B["book_socket"] = (pos, None, "hand_L", None, Matrix.Translation(pos) @ mL.to_4x4() @ GLTF_BONE_AXIS_INV)
    return B


DEFORM = {"root", "hips", "spine", "chest", "neck", "head", "eye_L", "eye_R", "beard_01",
          "hat_01", "hat_02", "hat_03", "shoulder_L", "shoulder_R", "upperarm_L", "upperarm_R",
          "forearm_L", "forearm_R", "hand_L", "hand_R", "foot_L", "foot_R"}


def build_armature(coll):
    data = bpy.data.armatures.new("wizard_rig")
    arm = bpy.data.objects.new("wizard_rig", data)
    coll.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    layout = bone_layout()
    for name, (head, tail, parent, zaxis, mat) in layout.items():
        eb = data.edit_bones.new(name)
        if mat is not None:
            eb.head = head
            eb.tail = head + V((0, 0.04, 0))
            eb.matrix = mat
            eb.length = 0.04
        else:
            eb.head, eb.tail = head, tail
            eb.align_roll(zaxis)
        eb.use_deform = name in DEFORM
    for name, (_, _, parent, _, _) in layout.items():
        if parent:
            data.edit_bones[name].parent = data.edit_bones[parent]
            data.edit_bones[name].use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    data.display_type = "STICK"
    return arm


# ------------------------------------------------------------------ weights

def smooth(e0, e1, x):
    if e0 == e1:
        return 1.0 if x >= e1 else 0.0
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


TORSO_KEYS = [(0.035, "root"), (0.16, "hips"), (0.27, "spine"), (0.36, "chest"), (0.445, "neck")]


def torso_weights(z):
    keys = TORSO_KEYS
    if z <= keys[0][0]:
        return {keys[0][1]: 1.0}
    for (z0, b0), (z1, b1) in zip(keys, keys[1:]):
        if z <= z1:
            t = smooth(z0, z1, z)
            return {b0: 1 - t, b1: t}
    return {keys[-1][1]: 1.0}


def hem_weights(co):
    """Robe: torso blend by height; the hem leans on the root so it stays put."""
    w = torso_weights(co.z)
    if co.z < 0.13:  # hem keeps some hips so it follows sway softly
        r = smooth(0.13, 0.05, co.z) * 0.55
        w = {k: v * (1 - r) for k, v in w.items()}
        w["root"] = w.get("root", 0.0) + r
        w["hips"] = w.get("hips", 0.0) + (1 - sum(w.values()))
    return w


def arm_param(co, side):
    s, e, w, d = arm_points(side)
    total = UPPER_LEN + FORE_LEN
    t = (co - s).dot(d) / total
    return t


def robe_weights(co):
    """Robe body: torso by height; only the region right at the shoulder joint follows the arm
    (weighting the robe along the whole arm line tears it into a fin when the arm lifts)."""
    w = hem_weights(co)
    side = 1 if co.x >= 0 else -1
    sfx = "L" if side > 0 else "R"
    s = arm_points(side)[0]
    amt = smooth(0.09, 0.035, (co - s).length) * 0.8
    if amt <= 0:
        return w
    out = {k: v * (1 - amt) for k, v in w.items()}
    out[f"shoulder_{sfx}"] = out.get(f"shoulder_{sfx}", 0.0) + amt * 0.75
    out[f"upperarm_{sfx}"] = out.get(f"upperarm_{sfx}", 0.0) + amt * 0.25
    return out


def sleeve_weights(co):
    """Sleeve: shoulder -> upper arm -> forearm by distance along the arm axis."""
    side = 1 if co.x >= 0 else -1
    sfx = "L" if side > 0 else "R"
    tf = arm_param(co, side) * (UPPER_LEN + FORE_LEN)
    into = smooth(-0.02, 0.03, tf)  # 0 inside the body, 1 past the shoulder joint
    up = 1 - smooth(UPPER_LEN - 0.03, UPPER_LEN + 0.025, tf)
    w = {f"shoulder_{sfx}": (1 - into) * (1 - 0.4 * smooth(-0.01, -0.05, tf)),
         "chest": (1 - into) * 0.4 * smooth(-0.01, -0.05, tf),
         f"upperarm_{sfx}": into * up, f"forearm_{sfx}": into * (1 - up)}
    return {k: v for k, v in w.items() if v > 1e-4}


def body_weights(co):
    """(Legacy) robe + sleeves: torso by height, arms by distance along the arm axis."""
    w = hem_weights(co)
    side = 1 if co.x >= 0 else -1
    sfx = "L" if side > 0 else "R"
    s, e, wr, d = arm_points(side)
    t = arm_param(co, side)
    radial = ((co - s) - d * (co - s).dot(d)).length
    # how much this vertex belongs to the arm (sleeve) rather than the torso
    arm_amt = smooth(-0.32, 0.12, t) * smooth(0.11, 0.06, radial)
    if arm_amt <= 0:
        return w
    tf = t * (UPPER_LEN + FORE_LEN)
    up = 1 - smooth(UPPER_LEN - 0.03, UPPER_LEN + 0.025, tf)
    aw = {f"shoulder_{sfx}": (1 - smooth(-0.05, 0.03, tf)) * 1.0}
    aw[f"upperarm_{sfx}"] = smooth(-0.05, 0.03, tf) * up
    aw[f"forearm_{sfx}"] = smooth(-0.05, 0.03, tf) * (1 - up)
    tot = sum(aw.values()) or 1.0
    out = {k: v * (1 - arm_amt) for k, v in w.items()}
    for k, v in aw.items():
        out[k] = out.get(k, 0.0) + v / tot * arm_amt
    return out


def head_weights(co, part):
    if part.startswith("eye") or part.startswith("hl"):
        return {"eye_L" if co.x > 0 else "eye_R": 1.0}
    if part == "beard":
        b = smooth(0.48, 0.38, co.z)
        return {"head": 1 - b, "beard_01": b}
    if part == "skull" and co.z < 0.45:
        n = smooth(0.45, 0.41, co.z) * 0.6
        return {"head": 1 - n, "neck": n}
    return {"head": 1.0}


def hat_weights(co):
    # parameter along the hat: use height of the un-tilted point, approx by distance from base
    base = hat_centerline(0.735)
    h = (co - base).length
    l1 = (hat_centerline(0.84) - base).length
    l2 = l1 + (hat_centerline(0.94) - hat_centerline(0.84)).length
    if co.z < 0.745:
        return {"head": 1.0}
    w = {}
    a = smooth(l1 * 0.35, l1 * 1.0, h)  # lower cone stays rigid with the head and band
    b = smooth(l1 * 0.75, l2 * 0.95, h)
    c = smooth(l2 * 0.8, l2 + 0.08, h)
    w["head"] = 1 - a
    w["hat_01"] = a - b
    w["hat_02"] = b - c
    w["hat_03"] = c
    return {k: v for k, v in w.items() if v > 1e-4}


def assign(ob, fn):
    """fn(co) -> {bone: weight}; keeps the top 4, normalised."""
    groups = {}
    for v in ob.data.vertices:
        w = fn(v.co.copy())
        items = sorted(((k, x) for k, x in w.items() if x > 1e-4), key=lambda kv: -kv[1])[:4]
        tot = sum(x for _, x in items) or 1.0
        for k, x in items:
            g = groups.get(k) or ob.vertex_groups.get(k) or ob.vertex_groups.new(name=k)
            groups[k] = g
            g.add([v.index], x / tot, "REPLACE")


def skin(ob, arm):
    ob.parent = arm
    mod = ob.modifiers.new("rig", "ARMATURE")
    mod.object = arm
    mod.use_deform_preserve_volume = False
