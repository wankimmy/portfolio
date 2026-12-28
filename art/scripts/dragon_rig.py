"""Frosty v2 rig: quadruped armature in the cat-sit rest pose, weights and facial shape keys.

Front legs: upperarm -> forearm -> hand (paw), IK on the forearm (target ik_hand_*, elbow pole
behind the elbow, carried by the chest). Hind legs: thigh -> shin -> foot, IK on the shin
(target ik_foot_*, knee pole in front, carried by the hips). The IK targets and poles are
not deform bones, so the glTF export drops them and keeps the sampled result.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Vector

import dragon_model as dm

V = Vector
# io_scene_gltf2 (export_yup): joint = bone matrix @ GLTF_BONE_AXIS, so bone Y becomes the node's up.
GLTF_BONE_AXIS = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
GLTF_BONE_AXIS_INV = GLTF_BONE_AXIS.inverted()

HIPS_H = V((0, 0.030, 0.092))
SPINE_H = V((0, 0.006, 0.150))
CHEST_H = V((0, -0.010, 0.200))
BOOK_POS = V((0.0, -0.215, 0.0))   # book lies on the floor in front of the sitting dragon
TAIL_BONES = [f"tail_0{i}" for i in range(1, dm.N_TAIL + 1)]
WING_SEGS = (1, 2, 3, 4, 5)


def bone_specs(eye_centres):
    """(name, head, tail, parent, deform) in rest pose (Blender armature space)."""
    s = []
    add = lambda *a: s.append(a)  # noqa: E731
    add("root", V((0, 0, 0)), V((0, 0, 0.06)), None, True)
    add("hips", HIPS_H, SPINE_H, "root", True)
    add("spine", SPINE_H, CHEST_H, "hips", True)
    add("chest", CHEST_H, dm.NECK_A, "spine", True)
    add("neck", dm.NECK_A, dm.NECK_B, "chest", True)
    add("head", dm.NECK_B, dm.NECK_B + V((0, 0, 0.17)), "neck", True)
    add("jaw", V((0, -0.060, 0.345 + dm.HL)), V((0, -0.140, 0.332 + dm.HL)), "head", True)
    for side, nm in ((1, "L"), (-1, "R")):
        m = lambda v: dm.sx(v, side)  # noqa: E731
        c = eye_centres[0 if side > 0 else 1]
        _, f, _ = dm.eye_frame(side)
        add(f"eye_{nm}", c.copy(), c + f * 0.03, "head", True)
        # front leg
        add(f"upperarm_{nm}", m(dm.SHOULDER_L), m(dm.ELBOW_L), "chest", True)
        add(f"forearm_{nm}", m(dm.ELBOW_L), m(dm.WRIST_L), f"upperarm_{nm}", True)
        add(f"hand_{nm}", m(dm.WRIST_L), m(dm.PAW_L), f"forearm_{nm}", True)
        add(f"ik_hand_{nm}", m(dm.WRIST_L), m(dm.PAW_L), "root", False)
        pole = m(dm.ELBOW_L) + V((0, 0.12, 0))
        add(f"pole_elbow_{nm}", pole, pole + V((0, 0, 0.02)), "chest", False)
        # hind leg
        add(f"thigh_{nm}", m(dm.HIP_L), m(dm.KNEE_L), "hips", True)
        add(f"shin_{nm}", m(dm.KNEE_L), m(dm.ANKLE_L), f"thigh_{nm}", True)
        toe = V((dm.TOE_L.x, dm.TOE_L.y, dm.ANKLE_L.z))
        add(f"foot_{nm}", m(dm.ANKLE_L), m(toe), f"shin_{nm}", True)
        add(f"ik_foot_{nm}", m(dm.ANKLE_L), m(toe), "root", False)
        pole = m(dm.KNEE_L) + V((0, -0.12, 0))
        add(f"pole_knee_{nm}", pole, pole + V((0, 0, 0.02)), "hips", False)
        # wing: arm (shoulder -> elbow -> wrist) and three finger ribs
        S, E, W, T, _B = dm.wing_points(side)
        add(f"wing_{nm}_01", S, E, "chest", True)
        add(f"wing_{nm}_02", E, W, f"wing_{nm}_01", True)
        for k in range(3):
            add(f"wing_{nm}_0{k + 3}", W, T[k], f"wing_{nm}_02", True)
    j = dm.tail_joints()
    for i, nm in enumerate(TAIL_BONES):
        add(nm, j[i], j[i + 1], "hips" if i == 0 else TAIL_BONES[i - 1], True)
    return s


def build_armature(eye_centres):
    arm = bpy.data.armatures.new("dragon_rig")
    ob = bpy.data.objects.new("dragon_rig", arm)
    bpy.context.scene.collection.objects.link(ob)
    dm.set_active(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, h, t, parent, deform in bone_specs(eye_centres):
        eb = arm.edit_bones.new(name)
        eb.head, eb.tail = h, t
        eb.roll = 0.0
        eb.use_deform = deform
        if parent:
            eb.parent = arm.edit_bones[parent]
            eb.use_connect = False
    # Book socket: prop frame (book X = world X, spine along world Y, Z up) on the floor.
    eb = arm.edit_bones.new("book_socket")
    eb.head, eb.tail = BOOK_POS, BOOK_POS + V((0, 0, 0.03))
    eb.matrix = Matrix.Translation(BOOK_POS) @ GLTF_BONE_AXIS_INV
    eb.length = 0.03
    eb.parent = arm.edit_bones["root"]
    eb.use_deform = True   # exported (no weights): the site parents the book to it
    bpy.ops.object.mode_set(mode="OBJECT")
    for side in ("L", "R"):
        add_ik(ob, f"forearm_{side}", f"ik_hand_{side}", f"pole_elbow_{side}", f"hand_{side}")
        add_ik(ob, f"shin_{side}", f"ik_foot_{side}", f"pole_knee_{side}", f"foot_{side}")
    for pb in ob.pose.bones:
        pb.rotation_mode = "QUATERNION"
    arm.display_type = "STICK"
    for side in ("L", "R"):
        calibrate_pole(ob, f"forearm_{side}", (f"upperarm_{side}", f"forearm_{side}"))
        calibrate_pole(ob, f"shin_{side}", (f"thigh_{side}", f"shin_{side}"))
    return ob


def add_ik(ob, bone, target, pole, end):
    pb = ob.pose.bones[bone]
    ik = pb.constraints.new("IK")
    ik.name = "IK"
    ik.target = ob
    ik.subtarget = target
    ik.chain_count = 2
    ik.use_tail = True
    ik.use_stretch = False
    ik.pole_target = ob
    ik.pole_subtarget = pole
    for nm in (bone, pb.parent.name):   # no IK stretch: the bend direction comes from the pole
        ob.pose.bones[nm].ik_stretch = 0.0
    cr = ob.pose.bones[end].constraints.new("COPY_ROTATION")
    cr.target = ob
    cr.subtarget = target
    cr.owner_space = "WORLD"
    cr.target_space = "WORLD"


def calibrate_pole(ob, bone, names):
    """Pick the IK pole angle that leaves the rest pose unchanged (search, then refine)."""
    ik = ob.pose.bones[bone].constraints["IK"]
    rest = [ob.data.bones[n].matrix_local.copy() for n in names]

    def err(deg):
        ik.pole_angle = math.radians(deg)
        bpy.context.view_layer.update()
        e = 0.0
        for n, r in zip(names, rest):
            m = ob.pose.bones[n].matrix
            e += (m.col[0].xyz - r.col[0].xyz).length + (m.col[1].xyz - r.col[1].xyz).length
        return e

    best = min(range(-180, 180, 5), key=err)
    for step in (1.0, 0.1):
        best = min((best + step * k for k in range(-5, 6)), key=err)
    e = err(best)
    print(f"[rig] pole_angle {bone} = {best:.1f} deg (rest error {e:.5f})")
    if e > 0.01:
        raise SystemExit(f"[rig] IK pole calibration failed for {bone} (error {e:.4f})")
    return best


# --------------------------------------------------------------------------- weights

def _seg_param(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0.0, 1.0)
    d = np.linalg.norm(p - (a + t[:, None] * ab), axis=1)
    return t, d


def chain_weights(co, joints, names, blend=0.22):
    """Smooth weights along a bone chain (joints has len(names)+1 points)."""
    joints = [np.array(j) for j in joints]
    lens = [np.linalg.norm(b - a) for a, b in zip(joints, joints[1:])]
    cum = np.concatenate([[0], np.cumsum(lens)])
    best_s = np.zeros(len(co))
    best_d = np.full(len(co), 1e9)
    for i, (a, b) in enumerate(zip(joints, joints[1:])):
        t, d = _seg_param(co, a, b)
        better = d < best_d
        best_d[better] = d[better]
        best_s[better] = (cum[i] + t * lens[i])[better]
    W = np.zeros((len(co), len(names)))
    for i in range(len(names)):
        lo, hi = cum[i], cum[i + 1]
        bw = blend * lens[i]
        up = dm.smoothstep(lo - bw, lo + bw, best_s) if i > 0 else np.ones(len(co))
        down = 1 - dm.smoothstep(hi - bw, hi + bw, best_s) if i < len(names) - 1 else np.ones(len(co))
        W[:, i] = up * down
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    return W, best_s / cum[-1], best_d


def assign(ob, weights_by_bone):
    """weights_by_bone: {bone: np.array(len(verts))}; replaces existing groups of those names."""
    for name, w in weights_by_bone.items():
        vg = ob.vertex_groups.get(name) or ob.vertex_groups.new(name=name)
        vg.remove(list(range(len(ob.data.vertices))))
        idx = np.nonzero(w > 1e-4)[0]
        for i in idx:
            vg.add([int(i)], float(w[i]), "REPLACE")


def rigid(ob, bone):
    assign(ob, {bone: np.ones(len(ob.data.vertices))})


def add_armature_mod(ob, rig):
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = rig
    ob.parent = None  # skinned meshes stay at the scene root (glTF NODE_SKINNED_MESH_NON_ROOT)


def read_groups(ob):
    out = {g.name: np.zeros(len(ob.data.vertices)) for g in ob.vertex_groups}
    for v in ob.data.vertices:
        for g in v.groups:
            out[ob.vertex_groups[g.group].name][v.index] = g.weight
    return out


def finalize(ob, wmap, limit=4):
    names = list(wmap.keys())
    M = np.stack([wmap[n] for n in names], 1)
    M[M < 1e-3] = 0
    if M.shape[1] > limit:
        order = np.argsort(-M, axis=1)
        mask = np.zeros_like(M, dtype=bool)
        np.put_along_axis(mask, order[:, :limit], True, axis=1)
        M = M * mask
    s = M.sum(1, keepdims=True)
    M = np.where(s > 0, M / np.maximum(s, 1e-9), 0)
    for g in list(ob.vertex_groups):
        ob.vertex_groups.remove(g)
    for j, n in enumerate(names):
        if M[:, j].max() > 0:
            assign(ob, {n: M[:, j]})


def auto_weight_torso(torso, rig):
    """Heat weights over the body core; the neck top blends into the head."""
    core = {"hips", "spine", "chest", "neck", "head"}
    saved = {}
    for b in rig.data.bones:
        saved[b.name] = b.use_deform
        b.use_deform = b.name in core
    dm.set_active(rig)
    torso.select_set(True)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    for b in rig.data.bones:
        b.use_deform = saved[b.name]
    w = read_groups(torso)
    co = dm.verts_np(torso.data)
    # The bottom (below the hips joint) follows the hips only: no spine pull into the floor.
    low = dm.smoothstep(0.13, 0.10, co[:, 2])
    for k in w:
        if k != "hips":
            w[k] = w[k] * (1 - low)
    w["hips"] = w.get("hips", np.zeros(len(co))) + low
    # Neck/head: smooth split along the neck so a head turn never twists the throat.
    t = np.clip((co[:, 2] - dm.NECK_A.z) / (dm.NECK_B.z - dm.NECK_A.z), 0, 1.3)
    neckzone = dm.smoothstep(0.215, 0.245, co[:, 2])
    head_w = dm.smoothstep(0.80, 1.12, t) * neckzone
    neck_w = (1 - head_w) * neckzone * dm.smoothstep(0.0, 0.25, t)
    keep = 1 - neckzone * dm.smoothstep(0.0, 0.25, t)
    for k in list(w):
        w[k] = w[k] * keep
    w["neck"] = w.get("neck", 0) + neck_w
    w["head"] = w.get("head", 0) + head_w
    finalize(torso, w)


def weight_tail(ob):
    co = dm.verts_np(ob.data)
    j = dm.tail_joints()
    W, s, _ = chain_weights(co, j, TAIL_BONES, blend=0.35)
    root = dm.smoothstep(0.05, 0.0, s)          # first few cm blend into the hips
    wm = {n: W[:, i] * (1 - root) for i, n in enumerate(TAIL_BONES)}
    wm["hips"] = root
    finalize(ob, wm)


def weight_front_leg(ob, side):
    s = 1 if side == "L" else -1
    m = lambda v: dm.sx(v, s)  # noqa: E731
    co = dm.verts_np(ob.data)
    joints = [m(dm.SHOULDER_L) + V((0, 0, 0.02)), m(dm.ELBOW_L), m(dm.WRIST_L), m(dm.PAW_L) + V((0, -0.02, 0))]
    names = [f"upperarm_{side}", f"forearm_{side}", f"hand_{side}"]
    W, _, _ = chain_weights(co, joints, names, blend=0.3)
    paw = dm.smoothstep(0.040, 0.026, co[:, 2])
    W[:, 2] = np.maximum(W[:, 2], paw)
    W[:, :2] *= (1 - paw)[:, None]
    top = dm.smoothstep(dm.SHOULDER_L.z - 0.03, dm.SHOULDER_L.z + 0.02, co[:, 2])   # shoulder blends into the chest
    wm = {n: W[:, i] * (1 - top) for i, n in enumerate(names)}
    wm["chest"] = top
    finalize(ob, wm)


def weight_hind_leg(ob, side):
    s = 1 if side == "L" else -1
    m = lambda v: dm.sx(v, s)  # noqa: E731
    co = dm.verts_np(ob.data)
    toe = V((dm.TOE_L.x, dm.TOE_L.y - 0.02, dm.ANKLE_L.z))
    joints = [m(dm.HIP_L), m(dm.KNEE_L), m(dm.ANKLE_L), m(toe)]
    names = [f"thigh_{side}", f"shin_{side}", f"foot_{side}"]
    W, _, _ = chain_weights(co, joints, names, blend=0.3)
    # The haunch (folded thigh bulge) follows the thigh; the foot pad follows the foot.
    hc = np.array(m(V((0.090, 0.004, 0.074))))
    e = (((co - hc) / np.array([0.050, 0.066, 0.054])) ** 2).sum(1)
    haunch = dm.smoothstep(1.1, 0.6, e) * dm.smoothstep(0.034, 0.05, co[:, 2])
    pad = dm.smoothstep(0.034, 0.022, co[:, 2]) * dm.smoothstep(0.05, 0.02, co[:, 1])
    W[:, 0] = np.maximum(W[:, 0], haunch)
    W[:, 1:] *= (1 - haunch)[:, None]
    W[:, 2] = np.maximum(W[:, 2], pad)
    W[:, :2] *= (1 - pad)[:, None]
    top = dm.smoothstep(dm.HIP_L.z + 0.0, dm.HIP_L.z + 0.04, co[:, 2]) * dm.smoothstep(0.07, 0.04, np.abs(co[:, 0]))
    wm = {n: W[:, i] * (1 - top) for i, n in enumerate(names)}
    wm["hips"] = top
    finalize(ob, wm)


def weight_wing(objs, side):
    """Inverse-distance blend to the arm and finger segments; the inner edge stays on the chest."""
    s = 1 if side == "L" else -1
    S, E, W, T, B = dm.wing_points(s)
    segs = [(S, E, f"wing_{side}_01"), (E, W, f"wing_{side}_02")] + \
        [(W, T[k], f"wing_{side}_0{k + 3}") for k in range(3)] + [(S, B, "chest")]
    for ob in objs:
        co = dm.verts_np(ob.data)
        D = np.stack([_seg_param(co, np.array(a), np.array(b))[1] for a, b, _ in segs], 1)
        Wt = 1.0 / np.maximum(D, 0.002) ** 3
        wm = {}
        for i, (_, _, n) in enumerate(segs):
            wm[n] = wm.get(n, 0) + Wt[:, i]
        finalize(ob, wm)


def weight_all(parts, rig):
    auto_weight_torso(parts["torso"], rig)
    weight_tail(parts["tail"])
    rigid(parts["fin"], TAIL_BONES[-1])
    for ob, side in zip(parts["flegs"], ("L", "R")):
        weight_front_leg(ob, side)
    for ob, side in zip(parts["hlegs"], ("L", "R")):
        weight_hind_leg(ob, side)
    for (mem, ribs), side in zip(parts["wings"], ("L", "R")):
        weight_wing([mem, ribs], side)
    for ob in parts["horns"] + parts["frills"]:
        rigid(ob, "head")
    for ob in parts["nubs"]:
        rigid(ob, ob.get("bone", "head"))
    rigid(parts["head"], "head")
    rigid(parts["mouth"], "head")
    for ob in parts["shines"]:
        rigid(ob, "head")                  # catchlights stay put while the eyeballs turn
    for ob, side in zip(parts["eyes"], ("L", "R")):
        rigid(ob, f"eye_{side}")
    # marker groups for the shape keys (removed afterwards)
    for ob, mark in [(parts["mouth"], "_mouth"), (parts["eyes"][0], "_eyeL"), (parts["eyes"][1], "_eyeR"),
                     (parts["shines"][0], "_shineL"), (parts["shines"][1], "_shineR"), (parts["head"], "_skin")]:
        assign(ob, {mark: np.ones(len(ob.data.vertices))})


def join_parts(parts, rig, suffix):
    body_objs = [parts["torso"], parts["tail"], parts["fin"]] + parts["flegs"] + parts["hlegs"] \
        + [w[0] for w in parts["wings"]] + [w[1] for w in parts["wings"]] + parts["horns"] \
        + parts["frills"] + parts["nubs"]
    body = dm.join(body_objs, f"dragon_body{suffix}")
    head = dm.join([parts["head"], parts["mouth"]] + parts["eyes"] + parts["shines"], f"dragon_head{suffix}")
    for o in (body, head):
        o.parent = None
        for m in list(o.modifiers):
            o.modifiers.remove(m)
        add_armature_mod(o, rig)
    return body, head


# --------------------------------------------------------------------------- shape keys

def group_indices(ob, name):
    gi = ob.vertex_groups[name].index
    return np.array([v.index for v in ob.data.vertices if any(g.group == gi and g.weight > 0.5 for g in v.groups)])


def build_shape_keys(head, project, eye_centres):
    me = head.data
    base = dm.verts_np(me)
    nrm = dm.normals_np(me)
    mouth_idx = group_indices(head, "_mouth")
    skin_idx = group_indices(head, "_skin")
    eyes = [group_indices(head, "_eyeL"), group_indices(head, "_eyeR")]
    shines = [group_indices(head, "_shineL"), group_indices(head, "_shineR")]
    head.shape_key_add(name="Basis", from_mix=False)
    R = dm.EYE_R

    def mouth_coords(kind):
        m2, t2 = dm.mouth_shape(kind)
        pm = project(m2, 0.0011)
        pt = project(t2, 0.0016)
        return np.array([tuple(p) for p in pm + pt])

    def key(name, co):
        kb = head.shape_key_add(name=name, from_mix=False)
        kb.data.foreach_set("co", co.reshape(-1))
        kb.slider_min, kb.slider_max = 0.0, 1.0
        return kb

    def squash(co, idx, k, mode, amount=1.0):
        side = 1 if k == 0 else -1
        r, f, u = (np.array(a) for a in dm.eye_frame(side))
        c = np.array(eye_centres[k])
        rel = co[idx] - c
        l, d, h = rel @ r, rel @ f, rel @ u
        if mode == "blink":       # closes to a gentle smiling curve just below the middle
            h0 = -0.20 * R
            h2 = h0 + (h - h0) * 0.035 + 0.0050 * (l / R) ** 2
            d2 = d * 1.0          # the squashed ball stays on the lid surface: a dark closed-eye line
        else:                     # squint: the lower lid rises
            h0 = 0.30 * R
            h2 = h0 + (h - h0) * (1 - 0.55 * amount)
            h2 = np.where(h > h0, h, h2)      # the top stays under the upper lid
            d2 = d * (1 - 0.04 * amount)
        co[idx] = c + np.outer(l, r) + np.outer(d2, f) + np.outer(h2, u)

    def eye(co, which, mode, amount=1.0):
        for k in which:
            squash(co, eyes[k], k, mode, amount)
            if mode == "blink":   # catchlights sink into the eye centre (hidden behind the closed lid)
                co[shines[k]] = np.array(eye_centres[k])
            else:
                squash(co, shines[k], k, mode, amount)

    def field(centre, sigma):
        d2 = ((base[skin_idx] - np.array(centre)) ** 2).sum(1)
        return np.exp(-d2 / sigma ** 2)

    cheeks = [dm.CHEEK_L, dm.mirror(dm.CHEEK_L)]

    co = base.copy()
    eye(co, [0], "blink")
    key("blink_L", co)
    co = base.copy()
    eye(co, [1], "blink")
    key("blink_R", co)

    co = base.copy()                       # smile: wide curved mouth, cheeks up, happy half-squint
    co[mouth_idx] = mouth_coords("smile")
    for c in cheeks:
        w = field(c, 0.030)
        co[skin_idx] += np.outer(w, [0, -0.0015, 0.0050])
    eye(co, [0, 1], "squint", 0.45)
    key("smile", co)

    co = base.copy()
    co[mouth_idx] = mouth_coords("open")
    w = field(getattr(dm, "CHIN_C", V((0, -0.11, 0.313 + dm.HL))), 0.03)  # soft chin drop below the mouth
    co[skin_idx] += np.outer(w, [0, 0.0, -0.004])
    key("mouth_open", co)

    co = base.copy()
    eye(co, [0, 1], "squint", 1.0)
    for c in cheeks:
        w = field(c + V((0, -0.01, 0.01)), 0.03)
        co[skin_idx] += np.outer(w, [0, -0.0015, 0.0045])
    for sgn in (1, -1):
        w = field(dm.sx(dm.NOSTRIL_L, sgn), 0.018)
        co[skin_idx] += np.outer(w, [0, 0.0006, -0.0018])
    key("squint", co)

    co = base.copy()
    co[mouth_idx] = mouth_coords("puff")
    for c in cheeks:
        w = field(c, 0.034)
        co[skin_idx] += nrm[skin_idx] * (0.0095 * w)[:, None]
    key("cheek_puff", co)

    for g in ("_mouth", "_eyeL", "_eyeR", "_shineL", "_shineR", "_skin"):
        head.vertex_groups.remove(head.vertex_groups[g])
