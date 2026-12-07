"""Wizard animation: 16 clips baked per frame into NLA tracks (armature + head shape keys).

How a clip is made:
  1. Keys set animation channels (body rotations in world axes, hand sockets as
     targets, morph values). Channels carry forward between keys and are
     interpolated with eased, overshoot-free cubic Hermite curves.
  2. Every frame is posed with a small evaluator: forward kinematics for the
     body, two-bone IK for the arms so the staff and book sit exactly where the
     keys put them, and the feet stay on the floor unless a key lifts them.
  3. The hat tip (hat_01..03) and beard_01 get follow-through from damped
     springs driven by the head's motion (loops are simulated until periodic;
     one-shots fade the springs in and out so chained clips meet exactly).
  4. Results are written as one Action per clip and pushed to an NLA track of
     the same name, which the glTF exporter turns into one animation per clip.

Rotation channels are degrees: (pitch forward, yaw to his left, roll to his left).
Hand channels are the socket (grip) position and orientation, in rest-world
coordinates that ride with the chest ("space" 0) or stay with the root (1).
"""
import json
import math
import os

import bpy
from mathutils import Matrix, Quaternion, Vector

import wizard_common as wc
import wizard_rig as wr

V = Vector
FPS = 30
MORPHS = ("blink_L", "blink_R", "smile", "mouth_open", "brow_raise")
ROT_BONES = ("hips", "spine", "chest", "neck", "head")

# --------------------------------------------------------------------------- base poses

STAFF_GRIP = (-0.215, -0.10, 0.309)  # staff foot just touches the floor


def base_pose():
    p = {
        "hips.loc": (0.0, 0.0, 0.0), "hips.rot": (0, 0, 0),
        "spine.rot": (2, 0, 0), "chest.rot": (2, 0, 0), "neck.rot": (-2, 0, 0), "head.rot": (-3, 0, 0),
        "shoulder_L": (0, 0), "shoulder_R": (0, 0),  # (lift, forward) degrees
        "hand_R.pos": STAFF_GRIP, "hand_R.rot": (0, 0, -3), "hand_R.pole": (-0.25, 0.22, -0.08), "hand_R.space": 1.0,
        "hand_L.pos": (0.165, -0.15, 0.228), "hand_L.rot": (25, 12, 0), "hand_L.pole": (0.25, 0.22, -0.08),
        "hand_L.space": 0.0,
        "foot_L.loc": (0, 0, 0), "foot_R.loc": (0, 0, 0),
        "eyes": (0, 0), "root.scale": 1.0,
    }
    for m in MORPHS:
        p["m." + m] = 0.0
    return p


IDLE = base_pose()

# Reading: book held low at his left, tilted up to his face, head down-left.
READ = dict(IDLE)
READ.update({
    "spine.rot": (2, 2, 0), "chest.rot": (3, 3, 0), "neck.rot": (5, 5, 2), "head.rot": (9, 8, 3),
    "hand_L.pos": (0.118, -0.18, 0.282), "hand_L.rot": (10, -32, -16), "shoulder_L": (3, 12),
    "eyes": (12, 4),
})

# End of CloseBook: book closed at his side, eyes on the visitor, staff gripped.
PRE_RAISE = dict(IDLE)
PRE_RAISE.update({
    "spine.rot": (0, 0, 0), "chest.rot": (-1, 0, 0), "neck.rot": (-2, 0, 0), "head.rot": (-5, 0, 0),
    "hand_L.pos": (0.19, -0.11, 0.235), "hand_L.rot": (25, 10, 8),
    "hand_R.pos": (-0.215, -0.11, 0.33), "hand_R.space": 0.6, "m.brow_raise": 0.45,
})

# Staff raised overhead-forward (RaiseStaff end, ChargeMagic loop pose).
STAFF_UP = dict(PRE_RAISE)
STAFF_UP.update({
    "hips.loc": (0, 0, 0.004), "spine.rot": (-1, -4, 0), "chest.rot": (-3, -6, -2), "neck.rot": (-2, -4, 0),
    "head.rot": (-4, -6, -2),
    "hand_R.pos": (-0.165, -0.145, 0.50), "hand_R.rot": (10, 14, -10), "hand_R.space": 0.0,
    "hand_R.pole": (-0.28, 0.1, -0.2), "shoulder_R": (8, 6),
    "hand_L.pos": (0.2, -0.07, 0.25), "hand_L.rot": (25, 10, 12),
    "eyes": (-6, -4), "m.brow_raise": 0.6, "m.mouth_open": 0.15,
})

# After the cast: staff pointing out in front, a proud little stance.
CAST_END = dict(STAFF_UP)
CAST_END.update({
    "hips.loc": (0, -0.004, 0.0), "spine.rot": (3, -2, 0), "chest.rot": (5, -4, 0), "neck.rot": (-2, -2, 0),
    "head.rot": (-4, -3, 0),
    "hand_R.pos": (-0.15, -0.215, 0.43), "hand_R.rot": (0, 48, -6), "hand_R.pole": (-0.3, 0.12, -0.15),
    "shoulder_R": (4, 10), "eyes": (-2, -2),
    "m.brow_raise": 0.35, "m.mouth_open": 0.0, "m.smile": 0.55,
})


def look(pitch=0.0, yaw=0.0, roll=0.0, neck=0.38):
    """Split a head look between neck and head."""
    return {"neck.rot": (pitch * neck, yaw * neck, roll * neck),
            "head.rot": (pitch * (1 - neck), yaw * (1 - neck), roll * (1 - neck))}


def add(pose, **deltas):
    """Pose + deltas (vector channels add element-wise). Use __ for dots: hand_L__pos."""
    out = dict(pose)
    for k, d in deltas.items():
        k = k.replace("__", ".")
        cur = out[k]
        if isinstance(cur, tuple):
            out[k] = tuple(a + b for a, b in zip(cur, d))
        else:
            out[k] = cur + d
    return out


def merge(pose, upd):
    out = dict(pose)
    out.update(upd)
    return out


def addlook(pose, pitch=0.0, yaw=0.0, roll=0.0):
    lk = look(pitch, yaw, roll)
    out = dict(pose)
    for k, v in lk.items():
        out[k] = tuple(a + b for a, b in zip(pose[k], v))
    return out


# --------------------------------------------------------------------------- clips

def blink(pose, amount=1.0):
    return merge(pose, {"m.blink_L": amount, "m.blink_R": amount})


def clip_defs():
    C = {}
    I = IDLE

    # Idle: two slow breaths, a gentle weight shift, small head drift. No blink
    # (the site layers Blink at random times).
    inhale = add(I, chest__rot=(-1.6, 0, 0), spine__rot=(-0.6, 0, 0), neck__rot=(0.8, 0, 0), head__rot=(0.9, 0, 0),
                 hips__loc=(0, 0, 0.0025), shoulder_L=(1.8, 0), shoulder_R=(1.8, 0))
    C["Idle"] = dict(frames=120, loop=True, keys=[
        (0, I),
        (30, add(inhale, hips__loc=(0.003, 0, 0), hips__rot=(0, 0, 1.0), head__rot=(0, 2.5, -1.0))),
        (60, add(I, hips__loc=(0.001, 0, 0), head__rot=(0, 3.0, -0.5))),
        (90, add(inhale, hips__loc=(-0.003, 0, 0), hips__rot=(0, 0, -1.0), head__rot=(0, -1.5, 1.0))),
        (120, I),
    ])

    C["Blink"] = dict(frames=8, loop=False, morph_only=True, keys=[
        (0, I), (3, blink(I, 1.0)), (4, blink(I, 1.0)), (8, I)])

    def look_side(sign):
        a = addlook(I, 0, -3 * sign)  # tiny anticipation the other way
        t = addlook(I, 3, 40 * sign, 4 * sign)
        t = add(t, chest__rot=(0, 7 * sign, 0), spine__rot=(0, 3 * sign, 0))
        over = addlook(t, -1, 4 * sign, 1 * sign)
        return [
            (0, I),
            (5, merge(a, {"eyes": (0, 14 * sign)})),
            (9, blink(merge(addlook(I, 1, 14 * sign), {"eyes": (2, 18 * sign)}), 0.9)),
            (13, merge(t, {"eyes": (2, 14 * sign)})),
            (17, merge(over, {"eyes": (0, 10 * sign)})),
            (24, merge(t, {"eyes": (0, 8 * sign)})),
            (38, merge(add(t, head__rot=(-1, 2 * sign, 0)), {"eyes": (-1, 10 * sign)})),
            (44, merge(addlook(I, 1, 12 * sign), {"eyes": (0, -6 * sign)})),
            (50, merge(addlook(I, 0, -3 * sign), {"eyes": (0, -2 * sign)})),
            (60, I),
        ]

    C["LookLeft"] = dict(frames=60, loop=False, keys=look_side(1))
    C["LookRight"] = dict(frames=60, loop=False, keys=look_side(-1))

    attentive = merge(addlook(add(I, chest__rot=(-2.5, 0, 0), spine__rot=(-1, 0, 0)), -6, 0),
                      {"m.brow_raise": 0.4, "eyes": (-3, 0)})
    C["LookAtVisitor"] = dict(frames=30, loop=False, keys=[
        (0, I),
        (5, addlook(I, 2.5, 0)),
        (16, merge(addlook(attentive, -2.5, 0), {"m.brow_raise": 0.55})),
        (30, attentive),
    ])

    tilt = merge(addlook(I, 2, 7, 15), {"m.brow_raise": 0.75, "m.smile": 0.2, "eyes": (0, 4)})
    C["HeadTilt"] = dict(frames=48, loop=False, keys=[
        (0, I),
        (5, addlook(I, 0, -1, -2.5)),
        (16, addlook(tilt, 0, 1, 2)),
        (22, tilt),
        (32, addlook(tilt, 0, -1, -1)),
        (42, addlook(I, 0, 0, -1.5)),
        (48, I),
    ])

    happy = merge(add(I, shoulder_L=(3, 0), shoulder_R=(3, 0), chest__rot=(-1.5, 0, 0)),
                  {"m.smile": 1.0, "m.brow_raise": 0.3})
    C["Smile"] = dict(frames=60, loop=False, keys=[
        (0, I),
        (8, merge(addlook(I, 4, 0, 2), {"m.smile": 0.45})),
        (16, merge(addlook(happy, -4, 0, 5), {"m.smile": 1.0})),
        (24, addlook(happy, -2, 2, 6)),
        (40, addlook(happy, -1, 3, 5)),
        (50, merge(addlook(I, 1, 1, 1), {"m.smile": 0.25})),
        (60, I),
    ])

    # ReadBook loop: reading lines, small nods, one blink, one brow lift.
    r = READ
    C["ReadBook"] = dict(frames=120, loop=True, keys=[
        (0, r),
        (24, merge(addlook(add(r, chest__rot=(-0.8, 0, 0)), 1, -4, 0), {"eyes": (7, -6)})),
        (46, merge(addlook(r, 2.5, 4, 1), {"eyes": (7, 6)})),
        (54, blink(addlook(r, 2.5, 3, 1))),
        (58, merge(addlook(r, 2.5, 2, 1), {"eyes": (7, 4)})),
        (80, merge(addlook(add(r, chest__rot=(-0.8, 0, 0)), 0, -4, -1), {"eyes": (6, -6), "m.brow_raise": 0.25})),
        (100, merge(addlook(r, 1.5, 3, 0), {"eyes": (7, 5)})),
        (120, r),
    ])

    # TurnPage: a little flick of the book hand, eyes follow the page (spellbook
    # TurnPage clip runs from frame 10 to 28 of this clip).
    C["TurnPage"] = dict(frames=45, loop=False, keys=[
        (0, r),
        (6, addlook(add(r, hand_L__pos=(0, 0, -0.006)), -2, 0, 0)),
        # while the (tall) page stands up, the book moves forward and down, clear of the beard
        (12, merge(add(r, hand_L__pos=(-0.004, -0.024, -0.006), hand_L__rot=(0, -4, 6)),
                   {"m.brow_raise": 0.35, "eyes": (6, 8)})),
        (20, merge(addlook(add(r, hand_L__pos=(0, -0.022, -0.008)), 1, -6, 0), {"eyes": (6, -2)})),
        (28, merge(addlook(r, 2, -9, -1), {"eyes": (7, -8), "m.brow_raise": 0.1})),
        (36, addlook(r, 1, -3, 0)),
        (45, r),
    ])

    # Summoning chain -------------------------------------------------------
    C["CloseBook"] = dict(frames=18, loop=False, keys=[
        (0, r),
        (4, merge(addlook(add(r, hand_L__pos=(0, 0, -0.01)), -6, -3, 0), {"m.brow_raise": 0.3, "eyes": (0, -2)})),
        (9, merge(addlook(add(r, hand_L__pos=(0.03, 0.02, -0.02), hand_L__rot=(5, 20, 10)), -14, -8, -2),
                  {"m.brow_raise": 0.55, "eyes": (-2, -3)})),
        (13, addlook(add(PRE_RAISE, hand_L__pos=(0, 0, 0.006)), -2, 0, 0)),
        (18, PRE_RAISE),
    ])

    crouch = merge(add(PRE_RAISE, hips__loc=(0, 0, -0.013), chest__rot=(5, 0, 0), spine__rot=(2, 0, 0),
                       hand_R__pos=(0.005, -0.01, -0.02)), {"hand_R.space": 0.3, "m.brow_raise": 0.5})
    C["RaiseStaff"] = dict(frames=24, loop=False, keys=[
        (0, PRE_RAISE),
        (6, crouch),
        (14, merge(add(STAFF_UP, hand_R__pos=(0, 0, 0.022), chest__rot=(-2, 0, 0), hips__loc=(0, 0, 0.006),
                       head__rot=(-2, 0, 0)), {"m.mouth_open": 0.3})),
        (19, add(STAFF_UP, hand_R__pos=(0, 0, -0.004))),
        (24, STAFF_UP),
    ])

    s = STAFF_UP
    C["ChargeMagic"] = dict(frames=30, loop=True, keys=[
        (0, s),
        (8, add(s, hand_R__pos=(0.006, 0.004, 0.006), hand_R__rot=(0, 2, 3), hips__loc=(0, 0, 0.003),
                chest__rot=(-1, 0, 1), head__rot=(-1, 0, 0))),
        (15, merge(add(s, hand_R__pos=(0, -0.006, 0.01), hand_R__rot=(0, -2, 0), chest__rot=(-1.5, 0, 0)),
                   {"m.brow_raise": 0.75, "m.mouth_open": 0.25})),
        (23, add(s, hand_R__pos=(-0.006, 0.003, 0.004), hand_R__rot=(0, 1, -3), hips__loc=(0, 0, 0.002),
                 chest__rot=(-0.5, 0, -1))),
        (30, s),
    ])

    windup = merge(add(s, hand_R__pos=(0.01, 0.045, 0.03), hand_R__rot=(0, -22, -6), chest__rot=(-5, -4, 0),
                       spine__rot=(-2, 0, 0), head__rot=(-1, 0, 0), hips__loc=(0, 0.004, -0.008),
                       hand_L__pos=(0, 0.01, 0.01)), {"m.brow_raise": 0.8, "m.mouth_open": 0.1})
    thrust = merge(add(CAST_END, hand_R__pos=(0.0, -0.012, -0.012), hand_R__rot=(0, 10, 0), chest__rot=(5, 0, 0),
                       spine__rot=(2, 0, 0), head__rot=(4, 0, 0), hips__loc=(0, -0.006, -0.006),
                       hand_L__pos=(0.01, 0.05, 0.01)), {"m.mouth_open": 0.45, "m.smile": 0.2, "m.brow_raise": 0.7})
    C["CastSpell"] = dict(frames=36, loop=False, keys=[
        (0, s),
        (10, windup),
        (16, thrust),
        (22, add(CAST_END, hand_R__rot=(0, -4, 0), chest__rot=(-1, 0, 0), hand_R__pos=(0, 0, 0.004))),
        (29, add(CAST_END, hand_R__rot=(0, 1.5, 0))),
        (36, CAST_END),
    ])

    bow = merge(addlook(add(CAST_END, chest__rot=(16, 3, 0), spine__rot=(6, 0, 0),
                            hand_R__pos=(-0.04, 0.06, -0.12), hand_R__rot=(0, -40, 0)), 10, 3, 0),
                {"m.smile": 0.9, "m.blink_L": 0.85, "m.blink_R": 0.85, "m.brow_raise": 0.2})
    squat = merge(add(addlook(CAST_END, -4, 0, 0), hips__loc=(0, 0, -0.02), chest__rot=(2, 0, 0),
                      hand_R__pos=(-0.04, 0.05, -0.1), hand_R__rot=(0, -38, 0)), {"m.smile": 0.8, "m.brow_raise": 0.5})
    hop = merge(add(addlook(CAST_END, -8, 0, 0), hips__loc=(0, 0, 0.065), foot_L__loc=(0, 0, 0.05),
                    foot_R__loc=(0, 0, 0.05), chest__rot=(-6, 0, 0),
                    hand_R__pos=(-0.03, 0.04, -0.02), hand_R__rot=(0, -30, 0)), {"m.smile": 1.0, "m.brow_raise": 0.8})
    C["Disappear"] = dict(frames=30, loop=False, keys=[
        (0, CAST_END),
        (8, bow),
        (12, squat),
        (17, merge(hop, {"root.scale": 0.78})),
        (24, merge(add(hop, hips__loc=(0, 0, 0.012)), {"root.scale": 0.16})),
        (28, merge(hop, {"root.scale": 0.001})),
        (30, merge(hop, {"root.scale": 0.001})),
    ])

    # Celebrate: crouch, happy hop with staff and book up, land, small bounce.
    c_squat = merge(add(I, hips__loc=(0, 0, -0.016), chest__rot=(6, 0, 0), hand_R__pos=(0, 0, -0.01)),
                    {"hand_R.space": 0.0, "m.smile": 0.5})
    c_up = merge(addlook(add(I, hips__loc=(0, 0, 0.05), foot_L__loc=(0, 0, 0.038), foot_R__loc=(0, 0, 0.038),
                             chest__rot=(-8, 0, 0), spine__rot=(-3, 0, 0), shoulder_L=(10, 0), shoulder_R=(10, 0),
                             hand_R__pos=(0.045, -0.04, 0.24), hand_L__pos=(0.03, 0.03, 0.27)), -10, 0, 0),
                 {"hand_R.space": 0.0, "hand_L.rot": (-150, 5, 0), "hand_R.rot": (0, 4, 12),
                  "m.smile": 1.0, "m.brow_raise": 0.9, "m.mouth_open": 0.45})
    c_land = merge(add(I, hips__loc=(0, 0, -0.02), chest__rot=(5, 0, 0), hand_R__pos=(0.02, -0.02, 0.15),
                       hand_L__pos=(0.02, 0.0, 0.12)),
                   {"hand_R.space": 0.0, "hand_L.rot": (-60, 15, 0), "m.smile": 1.0, "m.brow_raise": 0.5,
                    "m.mouth_open": 0.2})
    C["Celebrate"] = dict(frames=54, loop=False, keys=[
        (0, I),
        (7, c_squat),
        (13, c_up),
        (17, add(c_up, hips__loc=(0, 0, 0.006), foot_L__loc=(0, 0, 0.004), foot_R__loc=(0, 0, 0.004))),
        (22, c_land),
        (28, merge(add(c_land, hips__loc=(0, 0, 0.026), chest__rot=(-6, 0, 0)), {"m.mouth_open": 0.3})),
        (33, add(c_land, hips__loc=(0, 0, 0.004))),
        (44, merge(addlook(I, 0, 0, 3), {"m.smile": 0.6, "hand_R.space": 0.6})),
        (54, I),
    ])

    # Wave: book hand up, palm out, three waves, back down.
    w_up = merge(addlook(add(I, chest__rot=(-2, 4, -2), shoulder_L=(12, 4)), -3, 8, 8),
                 {"hand_L.pos": (0.215, -0.115, 0.47), "hand_L.rot": (180, 88, 0), "hand_L.pole": (0.3, 0.15, -0.25),
                  "m.smile": 0.9, "m.brow_raise": 0.5})
    def wv(x, side, smile=0.9):
        return merge(add(w_up, hand_L__pos=(x, 0, 0), hand_L__rot=(0, 0, side), head__rot=(0, 0, side * 0.12)),
                     {"m.smile": smile})
    C["Wave"] = dict(frames=66, loop=False, keys=[
        (0, I),
        (5, add(I, hand_L__pos=(0.01, 0, -0.012), chest__rot=(1, 0, 0))),
        (13, w_up),
        (19, wv(0.016, 22)),
        (25, wv(-0.014, -20)),
        (31, wv(0.014, 20)),
        (37, wv(-0.012, -18)),
        (43, wv(0.008, 10)),
        (48, merge(w_up, {"m.smile": 0.8})),
        (56, merge(add(I, hand_L__pos=(0.005, 0, 0.02)), {"m.smile": 0.35})),
        (66, I),
    ])
    return C


ORDER = ["Idle", "Blink", "LookLeft", "LookRight", "LookAtVisitor", "HeadTilt", "Smile", "ReadBook", "TurnPage",
         "CloseBook", "RaiseStaff", "ChargeMagic", "CastSpell", "Celebrate", "Wave", "Disappear"]
CHAIN = ["CloseBook", "RaiseStaff", "ChargeMagic", "CastSpell", "Disappear"]


# --------------------------------------------------------------------------- interpolation

def _flatten(v):
    return list(v) if isinstance(v, tuple) else [v]


def sample_channels(keys, frames, loop, scale_ease=None):
    """Return {channel: [values per frame]} (vectors as tuples)."""
    times = [k[0] for k in keys]
    chans = list(keys[0][1].keys())
    out = {}
    for ch in chans:
        vals = [_flatten(k[1][ch]) for k in keys]
        dim = len(vals[0])
        series = [[0.0] * dim for _ in range(frames + 1)]
        for d in range(dim):
            p = [v[d] for v in vals]
            if ch == "root.scale" and scale_ease == "in":
                ys = _linear_ease_in(times, p, frames)
            else:
                ys = _hermite(times, p, frames, loop)
            for f in range(frames + 1):
                series[f][d] = ys[f]
        out[ch] = [tuple(s) if dim > 1 else s[0] for s in series]
    return out


def _linear_ease_in(t, p, frames):
    ys = []
    for f in range(frames + 1):
        for i in range(len(t) - 1):
            if t[i] <= f <= t[i + 1]:
                u = (f - t[i]) / (t[i + 1] - t[i])
                ys.append(p[i] + (p[i + 1] - p[i]) * (u * u))
                break
        else:
            ys.append(p[-1])
    return ys


def _hermite(t, p, frames, loop):
    n = len(t)
    m = [0.0] * n
    for i in range(n):
        if loop:
            if i == 0 or i == n - 1:
                prev_t, prev_p = t[n - 2] - t[n - 1], p[n - 2]
                next_t, next_p = t[1], p[1]
                cur_t = 0.0
            else:
                prev_t, prev_p, next_t, next_p, cur_t = t[i - 1], p[i - 1], t[i + 1], p[i + 1], t[i]
        else:
            if i == 0 or i == n - 1:
                m[i] = 0.0
                continue
            prev_t, prev_p, next_t, next_p, cur_t = t[i - 1], p[i - 1], t[i + 1], p[i + 1], t[i]
        cur_p = p[i]
        dl = (cur_p - prev_p) / (cur_t - prev_t)
        dr = (next_p - cur_p) / (next_t - cur_t)
        if dl * dr <= 0:
            m[i] = 0.0  # extremum: ease in and out (no overshoot)
        else:
            mm = (next_p - prev_p) / (next_t - prev_t)
            lim = 3 * min(abs(dl), abs(dr))
            m[i] = math.copysign(min(abs(mm), lim), mm)
    ys = []
    for f in range(frames + 1):
        for i in range(n - 1):
            if t[i] <= f <= t[i + 1]:
                h = t[i + 1] - t[i]
                u = (f - t[i]) / h
                h00 = 2 * u ** 3 - 3 * u ** 2 + 1
                h10 = u ** 3 - 2 * u ** 2 + u
                h01 = -2 * u ** 3 + 3 * u ** 2
                h11 = u ** 3 - u ** 2
                ys.append(h00 * p[i] + h10 * h * m[i] + h01 * p[i + 1] + h11 * h * m[i + 1])
                break
        else:
            ys.append(p[-1])
    return ys


# --------------------------------------------------------------------------- pose evaluator

def rot_world(pitch, yaw, roll):
    """World-axis rotation: pitch forward (+X), yaw to his left (+Z), roll to his left (+Y)."""
    return (Matrix.Rotation(math.radians(yaw), 3, "Z") @ Matrix.Rotation(math.radians(pitch), 3, "X")
            @ Matrix.Rotation(math.radians(roll), 3, "Y"))


def socket_rot(side, yaw, fwd, sidetilt):
    """Socket orientation from the base hold (staff upright / book flat) plus tilts."""
    base = Matrix.Rotation(math.radians(-90 if side < 0 else 180), 3, "Z")
    return (Matrix.Rotation(math.radians(sidetilt), 3, "Y") @ Matrix.Rotation(math.radians(fwd), 3, "X")
            @ Matrix.Rotation(math.radians(yaw), 3, "Z") @ base)


class Rig:
    def __init__(self, arm):
        self.arm = arm
        self.bones = [b.name for b in arm.data.bones]
        self.parent = {b.name: (b.parent.name if b.parent else None) for b in arm.data.bones}
        self.rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}
        self.rel = {}
        for b in self.bones:
            p = self.parent[b]
            self.rel[b] = (self.rest[p].inverted() @ self.rest[b]) if p else self.rest[b].copy()
        self.order = []
        seen = set()

        def visit(b):
            if b in seen:
                return
            if self.parent[b]:
                visit(self.parent[b])
            seen.add(b)
            self.order.append(b)

        for b in self.bones:
            visit(b)
        self.len = {b.name: b.length for b in arm.data.bones}

    def spec_basis(self, b, R=None, loc=None, scale=1.0):
        rr = self.rest[b].to_3x3()
        m = Matrix.Identity(4)
        if R is not None:
            m = (rr.inverted() @ R @ rr).to_4x4()
        if loc is not None:
            m = Matrix.Translation(rr.inverted() @ V(loc)) @ m
        if scale != 1.0:
            m = m @ Matrix.Diagonal((scale, scale, scale, 1.0))
        return m

    def inherited(self, b, world):
        p = self.parent[b]
        return (world[p] @ self.rel[b]) if p else self.rel[b].copy()


def arm_ik(rig, world, basis, side, target):
    sfx = "L" if side > 0 else "R"
    ua, fa, hd = f"upperarm_{sfx}", f"forearm_{sfx}", f"hand_{sfx}"
    sock = "book_socket" if side > 0 else "staff_socket"
    sock_rel_hand = rig.rest[hd].inverted() @ rig.rest[sock]
    hand_des = target @ sock_rel_hand.inverted()
    inh_ua = rig.inherited(ua, world)
    sc = inh_ua.to_scale()[1]
    l1, l2 = rig.len[ua] * sc, rig.len[fa] * sc
    S = inh_ua.translation
    W = hand_des.translation
    d_vec = W - S
    d = d_vec.length
    d = min(max(d, abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999)
    W = S + d_vec.normalized() * d
    pole = target.translation  # replaced below by caller-provided pole in world
    return S, W, hand_des, inh_ua, l1, l2


def solve_arm(rig, world, basis, side, target, pole_world):
    sfx = "L" if side > 0 else "R"
    ua, fa, hd = f"upperarm_{sfx}", f"forearm_{sfx}", f"hand_{sfx}"
    S, W, hand_des, inh_ua, l1, l2 = arm_ik(rig, world, basis, side, target)
    dv = W - S
    d = dv.length
    dirv = dv / d
    cos_a = max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
    a = math.acos(cos_a)
    v = pole_world - S
    perp = v - dirv * v.dot(dirv)
    if perp.length < 1e-6:
        perp = V((side, 0.3, -0.2))
    u = perp.normalized()
    E = S + (dirv * math.cos(a) + u * math.sin(a)) * l1

    def aim(inh, head, tail):
        # rotate the inherited frame (scale included) so its Y axis points at the tail
        cur_y = (inh.to_3x3() @ V((0, 1, 0))).normalized()
        q = cur_y.rotation_difference((tail - head).normalized())
        r = q.to_matrix() @ inh.to_3x3()
        return Matrix.Translation(head) @ r.to_4x4()

    world[ua] = aim(inh_ua, S, E)
    basis[ua] = inh_ua.inverted() @ world[ua]
    inh_fa = rig.inherited(fa, world)
    world[fa] = aim(inh_fa, inh_fa.translation, W)
    basis[fa] = inh_fa.inverted() @ world[fa]
    inh_hd = rig.inherited(hd, world)
    s = inh_hd.to_scale()
    world[hd] = (Matrix.Translation(inh_hd.translation) @ hand_des.to_3x3().normalized().to_4x4()
                 @ Matrix.Diagonal((s[0], s[1], s[2], 1.0)))
    basis[hd] = inh_hd.inverted() @ world[hd]


def pose_frame(rig, ch, secondary=None):
    """Channels for one frame -> (world matrices, basis matrices)."""
    world, basis = {}, {}
    secondary = secondary or {}
    for b in rig.order:
        if b in ("upperarm_L", "forearm_L", "hand_L", "upperarm_R", "forearm_R", "hand_R"):
            continue  # posed by IK once the chest is known
        if b in ("staff_socket", "book_socket"):
            continue
        if b == "root":
            basis[b] = rig.spec_basis(b, scale=ch["root.scale"])
        elif b == "hips":
            basis[b] = rig.spec_basis(b, rot_world(*ch["hips.rot"]), ch["hips.loc"])
        elif b in ROT_BONES:
            basis[b] = rig.spec_basis(b, rot_world(*ch[f"{b}.rot"]))
        elif b.startswith("shoulder_"):
            side = 1 if b.endswith("L") else -1
            lift, fwd = ch[b]
            R = Matrix.Rotation(math.radians(-lift * side), 3, "Y") @ Matrix.Rotation(math.radians(-fwd * side), 3, "Z")
            basis[b] = rig.spec_basis(b, R)
        elif b.startswith("foot_"):
            basis[b] = rig.spec_basis(b, None, ch[f"{b}.loc"])
        elif b.startswith("eye_"):
            pitch, yaw = ch["eyes"]
            basis[b] = rig.spec_basis(b, rot_world(pitch, yaw, 0))
        elif b in secondary:
            basis[b] = rig.spec_basis(b, secondary[b])
        else:
            basis[b] = Matrix.Identity(4)
        world[b] = rig.inherited(b, world) @ basis[b]
    # arms (after chest; shoulders were posed in the loop above)
    chest_dev = world["chest"] @ rig.rest["chest"].inverted()
    root_dev = world["root"] @ rig.rest["root"].inverted()
    for side, sfx in ((1, "L"), (-1, "R")):
        pos = V(ch[f"hand_{sfx}.pos"])
        R = socket_rot(side, *ch[f"hand_{sfx}.rot"])
        t_rest = Matrix.Translation(pos) @ R.to_4x4()
        sp = ch[f"hand_{sfx}.space"]
        tc, tr = chest_dev @ t_rest, root_dev @ t_rest
        loc = tc.translation.lerp(tr.translation, sp)
        q = tc.to_quaternion().slerp(tr.to_quaternion(), sp)
        # target is the prop frame; the socket bone carries the glTF bone-axis change
        target = Matrix.Translation(loc) @ q.to_matrix().to_4x4() @ wr.GLTF_BONE_AXIS_INV
        shoulder = rig.rest[f"upperarm_{sfx}"].translation
        pole_rest = shoulder + V(ch[f"hand_{sfx}.pole"])
        pole_world = chest_dev @ pole_rest
        solve_arm(rig, world, basis, side, target, pole_world)
        sock = "book_socket" if side > 0 else "staff_socket"
        basis[sock] = Matrix.Identity(4)
        world[sock] = rig.inherited(sock, world)
    return world, basis


# --------------------------------------------------------------------------- secondary motion

SPRINGS = {
    # bone: (frequency Hz, damping ratio, angular-velocity gain s, accel gain rad/(m/s^2), kind)
    "hat_01": (3.2, 0.5, 0.020, 0.005, "up"),
    "hat_02": (2.7, 0.45, 0.026, 0.007, "up"),
    "hat_03": (2.3, 0.4, 0.032, 0.009, "up"),
    "beard_01": (2.4, 0.5, 0.030, 0.010, "down"),
}
MAX_SEC = math.radians(11)


def secondary_motion(rig, channels, frames, loop, envelope=6):
    """Spring follow-through for the hat chain and beard, driven by the head."""
    n = frames + 1
    heads = []
    for f in range(n):
        ch = {k: v[f] for k, v in channels.items()}
        world, _ = pose_frame(rig, ch)
        heads.append(world["head"])
    dt = 1.0 / FPS

    def at(f):
        if loop:
            return heads[f % frames]
        return heads[min(max(f, 0), n - 1)]

    rest_head_rot = rig.rest["head"].to_3x3()
    drive = []
    droop_axis = V((0, 0, 1)).cross(wr.HAT_BEND_DIR).normalized()
    for f in range(n):
        m0, m1 = at(f - 1), at(f + 1)
        r0, r1 = m0.to_3x3(), m1.to_3x3()
        dq = (r1 @ r0.transposed()).to_quaternion()
        axis, ang = dq.to_axis_angle()
        omega = axis * (ang / (2 * dt))
        p0, p1, pc = m0.translation, m1.translation, at(f).translation
        acc = (p1 - 2 * pc + p0) / (dt * dt)
        dev = at(f).to_3x3() @ rest_head_rot.inverted()
        omega_s = dev.transposed() @ omega
        acc_s = dev.transposed() @ acc
        drive.append((omega_s, acc_s))

    pitch_ch = [channels["neck.rot"][f][0] + channels["head.rot"][f][0] for f in range(n)]
    yaw_ch = [channels["neck.rot"][f][1] + channels["head.rot"][f][1] for f in range(n)]
    out = {b: [None] * n for b in SPRINGS}
    for b, (freq, zeta, gw, ga, kind) in SPRINGS.items():
        k = (2 * math.pi * freq) ** 2
        c = 2 * zeta * math.sqrt(k)
        th, vel = V((0, 0, 0)), V((0, 0, 0))
        cycles = 3 if loop else 1
        sub = 4
        rec = []
        for cyc in range(cycles):
            rec = []
            for f in range(n if not loop else frames):
                om, ac = drive[f]
                u = -om * gw
                if kind == "up":
                    u += V((ac.y, -ac.x, 0)) * ga + droop_axis * (ac.z * ga * 0.6)
                else:
                    u += V((-ac.y, ac.x, 0)) * ga
                for _ in range(sub):
                    h = dt / sub
                    a = (u - th) * k - vel * c
                    vel += a * h
                    th += vel * h
                rec.append(th.copy())
        if loop:
            rec.append(rec[0].copy())
            drift = rec[-1] - rec[0]
            rec = [r - drift * (i / frames) for i, r in enumerate(rec)]
        for f in range(n):
            th = rec[f]
            if not loop:
                w = wr.smooth(0, envelope, f) * wr.smooth(frames, frames - envelope, f)
                th = th * w
            if th.length > MAX_SEC:
                th = th.normalized() * MAX_SEC
            extra = Matrix.Identity(3)
            if b == "beard_01":
                # keep the beard off the chest when the head nods, and lag turns a little
                counter = -0.55 * max(0.0, pitch_ch[f]) - 0.1 * min(0.0, pitch_ch[f])
                extra = rot_world(counter, -0.22 * yaw_ch[f], 0)
            q = Quaternion(th.normalized(), th.length) if th.length > 1e-9 else Quaternion()
            out[b][f] = extra @ q.to_matrix()
    return out


# --------------------------------------------------------------------------- writing

def _ensure_fcurve(act, idb, path, index=0):
    if hasattr(act, "fcurve_ensure_for_datablock"):
        return act.fcurve_ensure_for_datablock(idb, path, index=index)
    return act.fcurves.new(path, index=index)


def _write_curve(act, idb, path, index, vals):
    fc = _ensure_fcurve(act, idb, path, index)
    fc.keyframe_points.add(len(vals))
    co = []
    for f, v in enumerate(vals):
        co += [float(f), float(v)]
    fc.keyframe_points.foreach_set("co", co)
    fc.update()


def write_clip_action(name, frames_data, morph_series, arm, key0):
    """One Action per clip, named exactly as the clip, with an OBJECT slot for the
    armature and a KEY slot for the head shape keys. (Shape-key NLA strips do not
    evaluate reliably in Blender 5.2, so export uses ACTIONS mode, which assigns
    each action + slot directly.)"""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    if frames_data:
        arm.animation_data_create()
        arm.animation_data.action = act
        for b in arm.pose.bones.keys():
            if b in ("staff_socket", "book_socket"):
                continue
            locs, quats, scales = [], [], []
            prev = None
            for fb in frames_data:
                loc, q, sc = fb[b].decompose()
                if prev is not None and prev.dot(q) < 0:
                    q = -q
                prev = q
                locs.append(loc)
                quats.append(q)
                scales.append(sc)
            for prop, series, dim in (("location", locs, 3), ("rotation_quaternion", quats, 4), ("scale", scales, 3)):
                for i in range(dim):
                    vals = [x[i] for x in series]
                    if prop != "rotation_quaternion" and b != "root" and max(vals) - min(vals) < 1e-6                             and abs(vals[0] - (1.0 if prop == "scale" else 0.0)) < 1e-6:
                        continue  # identity channel
                    _write_curve(act, arm, f'pose.bones["{b}"].{prop}', i, vals)
        arm.animation_data.action = None
    if morph_series:
        key0.animation_data_create()
        key0.animation_data.action = act
        for m, vals in morph_series.items():
            _write_curve(act, key0, f'key_blocks["{m}"].value', 0, [max(0.0, min(1.0, v)) for v in vals])
        key0.animation_data.action = None
    return act


def push_track(idb, name, act, id_type):
    ad = idb.animation_data or idb.animation_data_create()
    tr = ad.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 0, act)
    st.action_slot = next(sl for sl in act.slots if sl.target_id_type == id_type)
    st.use_animated_influence = False
    st.influence = 1.0
    st.blend_type = "REPLACE"
    tr.mute = name != "Idle"
    return tr


def build_clips(arm, heads, props=None):
    rig = Rig(arm)
    defs = clip_defs()
    info = {}
    for name in ORDER:
        d = defs[name]
        frames, loop = d["frames"], d["loop"]
        chans = sample_channels(d["keys"], frames, loop, d.get("scale_ease"))
        morph_series = {m: chans["m." + m] for m in MORPHS if max(chans["m." + m]) > 1e-4}
        frames_data = []
        if not d.get("morph_only"):
            sec = secondary_motion(rig, chans, frames, loop)
            for f in range(frames + 1):
                ch = {k: v[f] for k, v in chans.items()}
                _, basis = pose_frame(rig, ch, {b: sec[b][f] for b in sec})
                frames_data.append(basis)
        act = write_clip_action(name, frames_data, morph_series, arm, heads[0].data.shape_keys)
        if frames_data:
            push_track(arm, name, act, "OBJECT")
        if morph_series:
            for h in heads:
                push_track(h.data.shape_keys, name, act, "KEY")
        info[name] = {"frames": frames, "loop": loop, "morphs": sorted(morph_series)}
        print(f"[anim] {name}: {frames} frames ({frames / FPS:.2f} s) loop={loop} morphs={sorted(morph_series)}")
    return info


NOTES = {
    "Idle": "Breathing and weight shift; staff planted, book held at the belly. No blink: layer Blink.",
    "Blink": "Morph targets only (blink_L, blink_R), for additive layering.",
    "LookLeft": "Looks to his own left (screen right when facing the camera) and back to Idle.",
    "LookRight": "Looks to his own right (screen left) and back to Idle.",
    "LookAtVisitor": "Short attentive pose; hold the last frame and add procedural head/eye look-at.",
    "HeadTilt": "Curious tilt with a brow lift, back to Idle.",
    "Smile": "Friendly smile with a little shoulder lift, back to Idle.",
    "ReadBook": "Reading loop; book open (spellbook Open, last frame).",
    "TurnPage": "Starts and ends on ReadBook; play spellbook TurnPage at 0.33 s.",
    "CloseBook": "Chain 1/5 (0.6 s). Starts on ReadBook; play spellbook Close at 0.1 s.",
    "RaiseStaff": "Chain 2/5 (0.8 s). Starts where CloseBook ends.",
    "ChargeMagic": "Chain 3/5, loop (1.0 s). Pulse the orb_glow emissive here.",
    "CastSpell": "Chain 4/5 (1.2 s). Starts on ChargeMagic, ends on the Disappear start pose.",
    "Celebrate": "Happy hop (feet leave the floor 0.3-0.65 s), back to Idle.",
    "Wave": "Waves with the book hand, back to Idle.",
    "Disappear": "Chain 5/5 (1.0 s). Bow, hop, root scales to 0.001. Site adds the sparkles.",
}


def write_manifest(info):
    path = wc.repo("art", "manifest", "animations.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = {}
    if os.path.exists(path):
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
    clips = []
    for name in ORDER:
        i = info[name]
        clips.append({"name": name, "duration": round(i["frames"] / FPS, 3), "loop": i["loop"],
                      "frame_start": 0, "frame_end": i["frames"], "morphs": i["morphs"], "notes": NOTES[name]})
    chain_s = sum(info[c]["frames"] for c in CHAIN[:-1]) / FPS
    data["wizard"] = {
        "file": "public/models/wizard.glb", "mobile": "public/models/wizard-mobile.glb", "fps": FPS,
        "clips": clips,
        "summoning_chain": {"order": CHAIN, "seconds_before_disappear": round(chain_s, 2),
                            "rule": "each clip ends on the next clip's start pose; ChargeMagic plays one cycle"},
        "props": {
            "staff": {"file": "public/models/staff.glb", "socket": "staff_socket", "emissive_material": "orb_glow"},
            "spellbook": {"file": "public/models/spellbook.glb", "socket": "book_socket",
                          "rig": ["book_root", "cover", "page"],
                          "clips": {"Open": 0.5, "Close": 0.4, "TurnPage": 0.6},
                          "rest": "closed"},
        },
    }
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)
        fh.write("\n")
