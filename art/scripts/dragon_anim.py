"""Frosty's 25 animation clips (v2 quadruped), keyed in script.

Rest pose = the cat sit. Poses are written in armature-space terms (degrees): pitch
(+ = top tips forward / hanging limb swings back), yaw (+ = turns to the dragon's left,
+X) and roll (+ = top tilts to the dragon's left), applied in the parent's posed frame.
The four IK targets (ik_hand_*, ik_foot_*) are root children, so their offsets are world
offsets: feet are planted with plant() and carried with the body via FK. Each clip is a function of the frame that
mixes base poses (stand, sit, sleep, fly) with eased timelines, overlap and
secondary motion. It is sampled every couple of frames into Bezier keys with
auto-clamped handles; loops are keyed past both ends so the seam is smooth.
"""
import math

import bpy
import numpy as np
from mathutils import Matrix, Quaternion, Vector

FPS = 30
FLY_H = 0.19           # hips lift in the air clips (metres)
WALK_STRIDE = 0.090    # foot travel per cycle (metres): four-beat walk
RUN_STRIDE = 0.110     # trot
TAU = 2 * math.pi


# --------------------------------------------------------------------------- easing

def clamp01(x):
    return min(1.0, max(0.0, x))


def smooth(x):
    x = clamp01(x)
    return x * x * (3 - 2 * x)


def smoother(x):
    x = clamp01(x)
    return x * x * x * (x * (x * 6 - 15) + 10)


def ease_in(x):
    x = clamp01(x)
    return x * x * x


def ease_out(x):
    x = clamp01(x)
    return 1 - (1 - x) ** 3


def back_out(x, s=1.6):
    x = clamp01(x) - 1
    return x * x * ((s + 1) * x + s) + 1


def ramp(f, a, b, fn=smooth):
    return fn((f - a) / (b - a)) if b != a else float(f >= b)


def track(f, pts):
    """Piecewise eased timeline: pts = [(frame, value), ...] or (frame, value, easefn)."""
    if f <= pts[0][0]:
        return pts[0][1]
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        if f <= b[0]:
            fn = b[2] if len(b) > 2 else smooth
            w = fn((f - a[0]) / (b[0] - a[0]))
            return a[1] + (b[1] - a[1]) * w
    return pts[-1][1]


def wave(f, period, phase=0.0):
    return math.sin(TAU * f / period - phase)


# --------------------------------------------------------------------------- pose algebra

class Pose(dict):
    """{(bone, channel): np.array}; channels r (deg), l (m), s (scale delta), face."""

    def add(self, bone, ch, v):
        v = np.asarray(v, dtype=float)
        k = (bone, ch)
        self[k] = self[k] + v if k in self else v.copy()
        return self

    def r(self, bone, p=0.0, y=0.0, rl=0.0):
        return self.add(bone, "r", (p, y, rl))

    def l(self, bone, x=0.0, y=0.0, z=0.0):
        return self.add(bone, "l", (x, y, z))

    def s(self, bone, x=0.0, y=0.0, z=0.0):
        return self.add(bone, "s", (x, y, z))

    def face(self, name, v):
        k = ("face", name)
        self[k] = np.array([clamp01((self[k][0] if k in self else 0.0) + v)])
        return self

    def wing(self, side, seg, lift=0.0, flap=0.0, twist=0.0):
        """In the sit frame: lift + raises the tip in the wing plane, flap + swings the tip back
        (= up in flight, the body's long axis), twist pitches the wing about X."""
        sg = 1 if side == "L" else -1
        return self.r(f"wing_{side}_{seg:02d}", twist, flap * sg, -lift * sg)

    def wings(self, seg, **kw):
        self.wing("L", seg, **kw)
        return self.wing("R", seg, **kw)

    def foot(self, side, x=0.0, y=0.0, z=0.0, toe=0.0, yaw=0.0):
        """IK foot target offset; toe + = toes point down."""
        self.l(f"ik_foot_{side}", x, y, z)
        return self.r(f"ik_foot_{side}", toe, yaw, 0.0)

    def scaled(self, w):
        out = Pose()
        for k, v in self.items():
            out[k] = v * w
        return out

    def plus(self, other):
        out = Pose({k: v.copy() for k, v in self.items()})
        for k, v in other.items():
            out[k] = out[k] + v if k in out else v.copy()
        return out


def blend(a, b, w):
    out = Pose()
    for k in set(a) | set(b):
        va = a.get(k)
        vb = b.get(k)
        if va is None:
            va = np.zeros_like(vb)
        if vb is None:
            vb = np.zeros_like(va)
        out[k] = va * (1 - w) + vb * w
    return out


def lagged(fn, f, bones, lag):
    """Take the listed bones' channels from fn at f - lag*i (overlap / follow-through)."""
    base = fn(f)
    for i, b in enumerate(bones):
        late = fn(f - lag * (i + 1))
        for k, v in late.items():
            if k[0] == b:
                base[k] = v
    return base


TAIL = [f"tail_0{i}" for i in range(1, 7)]
LIMBS = (("ik_foot_L", 0.0), ("ik_hand_L", 0.25), ("ik_foot_R", 0.5), ("ik_hand_R", 0.75))  # four-beat walk


# --------------------------------------------------------------------------- forward kinematics

class FK:
    """Posed armature-space transforms from a Pose (same algebra as key_clip; IK chains excluded).

    D(bone) maps a rest-space point carried by the bone to its posed position.
    """

    def __init__(self, rig):
        B = rig.data.bones
        self.head = {b.name: b.head_local.copy() for b in B}
        self.tail = {b.name: b.tail_local.copy() for b in B}
        self.length = {b.name: b.length for b in B}
        self.parent = {b.name: (b.parent.name if b.parent else None) for b in B}

    def D(self, P, name, cache=None):
        cache = {} if cache is None else cache
        if name in cache:
            return cache[name]
        par = self.parent[name]
        Dp = self.D(P, par, cache) if par else Matrix.Identity(4)
        h = self.head[name]
        lv = Vector(P.get((name, "l"), np.zeros(3)))
        A = _arm_quat(*P.get((name, "r"), np.zeros(3))).to_matrix().to_4x4()
        M = Dp @ Matrix.Translation(h + lv) @ A @ Matrix.Translation(-h)
        cache[name] = M
        return M

    def point(self, P, bone, p):
        return self.D(P, bone) @ Vector(p)


FKM = None   # set by build_all (needs the rig)


def plant(P, target, world):
    """Put an IK target (a root child, so its offset is in world terms) at a world position."""
    off = Vector(world) - FKM.head[target]
    P.l(target, *off)
    return P


def carried(P, target, bone, rest_offset=(0, 0, 0)):
    """World position of the IK target's rest head (plus an offset) carried by `bone` in pose P."""
    return FKM.point(P, bone, FKM.head[target] + Vector(rest_offset))


# --------------------------------------------------------------------------- base poses

def body_stand(P):
    """Standing on all fours: body tipped forward from the sit, head kept level."""
    P.l("hips", 0, -0.020, 0.084)
    P.r("hips", 40)
    P.r("spine", 6)
    P.r("chest", 6)
    P.r("neck", -20)
    P.r("head", -32)
    return P


_STAND_FEET = {}


def stand_feet():
    """World positions of the four planted IK targets in the standing pose (cached)."""
    if not _STAND_FEET:
        P = body_stand(Pose())
        for s in ("L", "R"):
            sh = FKM.point(P, "chest", FKM.head[f"upperarm_{s}"])
            w = FKM.head[f"ik_hand_{s}"]
            _STAND_FEET[f"ik_hand_{s}"] = Vector((w.x, sh.y + 0.004, w.z))
            hip = FKM.point(P, "hips", FKM.head[f"thigh_{s}"])
            a = FKM.head[f"ik_foot_{s}"]
            _STAND_FEET[f"ik_foot_{s}"] = Vector((a.x, hip.y + 0.024, a.z))
    return _STAND_FEET


def wings_stand(P, breathe=0.0):
    """Wings kept proud and tilted back over the body (counter the body tip)."""
    P.wings(1, twist=-40, flap=22, lift=-6 + breathe)
    P.wings(2, lift=-4)
    return P


def tail_stand(P, ph=0.0, amp=1.0):
    """Tail held off the floor in a gentle curve to the left (clears the floor in crouches too)."""
    P.r("tail_01", -24)
    for i, t in enumerate(TAIL):
        sway = 6 * amp * math.sin(ph - 0.5 * i)
        P.r(t, (5 if i else 0) + 1.5 * amp * math.sin(2 * ph - 0.6 * i), 24 + sway if i else sway * 0.6, 0)
    return P


def stand(f, T=105):
    """Idle stand: breathing, gentle tail sway, tiny wing and head drift (period T)."""
    P = body_stand(Pose())
    ph = TAU * f / T
    b = math.sin(2 * ph)                       # two breaths per loop
    P.r("chest", -0.8 * b)                     # breathing (no bone scale: it would shear the IK legs)
    P.r("neck", 0.8 * math.sin(2 * ph - 0.6))
    P.r("head", 1.0 * math.sin(2 * ph - 0.9), 3.0 * math.sin(ph - 1.0), 1.2 * math.sin(ph - 0.4))
    wings_stand(P, breathe=2.0 * math.sin(2 * ph - 1.2))
    tail_stand(P, ph)
    for k, v in stand_feet().items():
        plant(P, k, v)
    return GUARD_HIPS(P)


def sit(f, T=90):
    """SitIdle = the cat sit leaning a little forward, head slightly raised and tilted, with
    breathing, head drift and a lazy tail tip."""
    P = Pose()
    ph = TAU * f / T
    b = math.sin(2 * ph)
    P.r("spine", 3.0 - 0.5 * b)                # slight forward lean + breathing
    P.r("chest", 2.5)
    P.r("neck", -4.0 + 0.6 * math.sin(2 * ph - 0.6), 3 * math.sin(ph - 0.7))
    P.r("head", -6.0 + 1.0 * math.sin(2 * ph - 0.9), 5 * math.sin(ph - 0.9), 4.0 + 2.5 * math.sin(ph - 0.2))
    P.wings(1, lift=1.5 * math.sin(2 * ph - 1.2))
    for i, t in enumerate(TAIL[3:], 3):
        P.r(t, 0, 7 * math.sin(ph - 0.6 * i), 0)
    return P


def sleep(f, T=120):
    """Curled up like a cat: lying on the belly, head turned onto the paws, tail round, wings over."""
    P = Pose()
    ph = TAU * f / T
    b = math.sin(ph * 2)                      # two slow breaths per loop
    P.l("hips", 0, -0.004, 0.0)
    P.r("hips", 26)
    P.r("spine", 22 + 0.8 * b)
    P.r("chest", 16 - 1.0 * b)
    P.r("neck", -6 + 1.0 * math.sin(2 * ph - 0.7), 30, -8)
    P.r("head", -44 + 1.0 * math.sin(2 * ph - 1.0), 26, -22)
    for s in ("L", "R"):
        sh = carried(P, f"ik_hand_{s}", "chest")
        w = FKM.head[f"ik_hand_{s}"]
        plant(P, f"ik_hand_{s}", (w.x * 0.85, sh.y - 0.090, w.z))
    # the body is tipped forward, so the proud wings now lie over the back like a blanket
    P.wings(1, twist=-10, flap=18, lift=-46)     # v2.1 bind wing sits higher: fold it further down
    P.wings(2, lift=-36)
    P.wings(3, lift=-48)
    P.wings(4, lift=-34)
    P.wings(5, lift=-18)
    curl = [0, -4, -8, -12, -14, -14]
    for i, t in enumerate(TAIL):
        twitch = 8 * math.exp(-((f - 60 - i * 2) / 6) ** 2) if i >= 4 else 0.0
        P.r(t, -26 if i == 0 else 0, curl[i] + twitch, 0)   # tail_01 cancels the hips tip: curl stays level
    P.face("blink_L", 1)
    P.face("blink_R", 1)
    P.face("smile", 0.25)
    return P


def body_fly(P):
    P.r("hips", 50)
    P.r("spine", 6)
    P.r("chest", 6)
    P.r("neck", -40)
    P.r("head", -16)
    return P


def fly(f, T=30):
    P = body_fly(Pose())
    ph = TAU * f / T
    sn = math.sin(ph)
    P.l("hips", 0, 0.0, FLY_H - 0.010 * math.sin(ph - 0.6))
    P.r("chest", -2 * sn)
    P.r("neck", 2 * math.sin(ph - 0.8))
    P.r("head", 2.5 * math.sin(ph - 1.2))
    for side in ("L", "R"):
        P.wing(side, 1, lift=12, flap=-8 + 44 * sn, twist=-6 * math.cos(ph))
        P.wing(side, 2, lift=10 + 6 * (1 - math.sin(ph - 0.7)), flap=20 * math.sin(ph - 0.8))
        P.wing(side, 3, lift=8, flap=12 * math.sin(ph - 1.5))
        P.wing(side, 5, lift=-6, flap=10 * math.sin(ph - 1.5))
    tuck_legs(P, ph)
    P.r("tail_01", -48)
    for i, t in enumerate(TAIL):
        P.r(t, 6 * math.sin(ph - 0.8 * (i + 1)), (30 if i else 0) + 2 * math.sin(ph - 0.7 * i), 0)
    return P


def tuck_legs(P, ph=0.0, amt=1.0):
    """Front paws pulled up under the chest, hind feet trailing (follow the body)."""
    dang = 0.006 * math.sin(ph - 1.6)
    for s in ("L", "R"):
        p = carried(P, f"ik_hand_{s}", "chest", (0, 0.030 * amt, 0.055 * amt + dang))
        plant(P, f"ik_hand_{s}", p)
        P.r(f"ik_hand_{s}", 62 + 40 * amt)
        q = carried(P, f"ik_foot_{s}", "hips", (0, 0.045 * amt, 0.030 * amt + dang))
        plant(P, f"ik_foot_{s}", q)
        P.r(f"ik_foot_{s}", 50 + 50 * amt)
    return P


def glide(f, T=60):
    P = body_fly(Pose())
    ph = TAU * f / T
    P.l("hips", 0, 0.0, FLY_H + 0.008 * math.sin(ph))
    P.r("hips", 4, 0, 5 * math.sin(ph))
    P.r("neck", 0, 0, -2 * math.sin(ph - 0.6))
    P.r("head", 0, 0, -2 * math.sin(ph - 0.9))
    for side in ("L", "R"):
        sg = 1 if side == "L" else -1
        bank = 4 * math.sin(ph) * sg
        P.wing(side, 1, lift=16, flap=10 + bank + 2.5 * math.sin(2 * ph - 0.4), twist=-4)
        P.wing(side, 2, lift=12, flap=3 * math.sin(2 * ph - 1.0))
        P.wing(side, 3, lift=10, flap=3 * math.sin(2 * ph - 1.6))
        P.wing(side, 5, lift=-8)
    tuck_legs(P)
    P.r("tail_01", -50)
    for i, t in enumerate(TAIL):
        P.r(t, 3 * math.sin(ph - 0.6 * i), (32 if i else 0) + 5 * math.sin(ph - 0.5 * i - 0.5), 0)
    return P


def gait(P, f, N, stride, stance, lift, offsets):
    """In-place feet: each target slides back during stance and swings forward (eased)."""
    home = stand_feet()
    for tgt, off in offsets:
        u = (f / N + off) % 1.0
        if u < stance:
            v = u / stance
            y = -stride / 2 + stride * v
            z = 0.0
            toe = 0.0
        else:
            v = (u - stance) / (1 - stance)
            y = stride / 2 - stride * smooth(v)
            z = lift * math.sin(math.pi * v) ** 1.2
            toe = -12 * math.sin(math.pi * v)          # toes lift while the foot swings
        h = home[tgt]
        k = (tgt, "l")
        P[k] = np.zeros(3)
        plant(P, tgt, (h.x, h.y + y, h.z + z))
        P.r(tgt, toe)
    return P


# --------------------------------------------------------------------------- clips

CLIPS = []


def clip(name, seconds, loop=False, step=2, knees=False):
    """knees: keep all four legs a little bent (hips lowered when a leg would go straight)."""
    def deco(fn):
        CLIPS.append(dict(name=name, frames=int(round(seconds * FPS)), loop=loop, fn=fn, step=step, knees=knees))
        return fn
    return deco


def blinks(P, f, at):
    v = 0.0
    for a in at:
        v += track(f, [(a - 1, 0), (a + 2, 1, ease_in), (a + 3, 1), (a + 7, 0, ease_out)]) if a - 1 <= f <= a + 7 else 0
    P.face("blink_L", v)
    P.face("blink_R", v)
    return P


@clip("Idle", 3.5, loop=True, step=3, knees=True)
def idle_clip(f):
    return stand(f)


@clip("Blink", 8 / 30, step=1)
def blink_clip(f):
    P = Pose()
    v = track(f, [(0, 0.0), (3, 1.0, ease_in), (4, 1.0), (8, 0.0, ease_out)])
    P.face("blink_L", v)
    P.face("blink_R", v)
    return P


def look(P, yaw, pitch=0.0, roll=0.0, eyes_yaw=0.0, eyes_pitch=0.0):
    """Head turn split like the site's look-at: neck 40 %, head 60 %; eyes lead."""
    P.r("neck", pitch * 0.4, yaw * 0.4, roll * 0.3)
    P.r("head", pitch * 0.6, yaw * 0.6, roll * 0.7)
    for e in ("eye_L", "eye_R"):
        P.r(e, eyes_pitch, eyes_yaw, 0)
    return P


@clip("LookAround", 4.0, knees=True)
def lookaround_clip(f):
    P = stand(0)
    yaw = track(f, [(0, 0), (10, -3), (30, 42), (52, 40), (78, -42), (98, -39), (116, 0), (120, 0)])
    tilt = track(f, [(0, 0), (30, 0), (42, 9), (52, 0), (80, 0), (90, -8), (100, 0), (120, 0)])
    eyes = track(f, [(0, 0), (6, 0), (16, 16, ease_out), (46, 12), (58, -16, ease_out), (90, -12), (104, 0), (120, 0)])
    up = track(f, [(0, 0), (30, -6), (50, -3), (80, -7), (100, 0), (120, 0)])
    look(P, yaw, up, tilt, eyes)
    P.r("chest", 0, yaw * 0.1, 0)
    tail_yaw = track(f - 6, [(0, 0), (30, -12), (78, 12), (108, 0), (120, 0)])
    for i, t in enumerate(TAIL):
        P.r(t, 0, tail_yaw * (0.3 + 0.12 * i), 0)
    blinks(P, f, [20, 66])
    return P


def attentive(f):
    P = stand(0)
    P.r("chest", -3)
    P.r("neck", -3)
    P.r("head", -6)
    P.wings(1, lift=6)
    b = math.sin(TAU * f / 30)
    return P


@clip("LookAtTarget", 1.0, loop=True, knees=True)
def lookattarget_clip(f):
    return attentive(f)


WALK_N = 30
RUN_N = 18


@clip("Walk", WALK_N / 30, loop=True, step=1, knees=True)
def walk_clip(f):
    N = WALK_N
    P = stand(0)
    ph = TAU * f / N
    gait(P, f, N, WALK_STRIDE, 0.72, 0.024, LIMBS)
    P.l("hips", 0.004 * math.sin(ph), 0, 0.0035 * math.cos(2 * ph - 0.6) - 0.004)
    P.r("hips", 0, 4 * math.sin(ph - 0.4), 3 * math.sin(ph))
    P.r("spine", 0, -2 * math.sin(ph - 0.4), -2 * math.sin(ph - 0.3))
    P.r("chest", 0, -3 * math.sin(ph - 0.9), -2 * math.sin(ph - 0.9))
    P.r("neck", 0, 2 * math.sin(ph - 1.3))
    P.r("head", 1.5 * math.cos(2 * ph - 1.2), 1.5 * math.sin(ph - 1.8), -2 * math.sin(ph - 0.8))
    P.wings(1, lift=3 * math.sin(2 * ph - 1.4))
    for i, t in enumerate(TAIL):
        P.r(t, 1.5 * math.sin(2 * ph - 0.7 * i), 7 * math.sin(ph - 0.6 * (i + 1)), 0)
    return P


@clip("Run", RUN_N / 30, loop=True, step=1, knees=True)
def run_clip(f):
    N = RUN_N
    P = stand(0)
    ph = TAU * f / N
    trot = (("ik_foot_L", 0.0), ("ik_hand_R", 0.0), ("ik_foot_R", 0.5), ("ik_hand_L", 0.5))
    gait(P, f, N, RUN_STRIDE, 0.52, 0.030, trot)
    P.l("hips", 0, 0, -0.010 + 0.005 * math.cos(2 * ph - 0.8))
    P.r("hips", 4 + 2 * math.sin(2 * ph - 1.0), 3 * math.sin(ph), 2 * math.sin(ph))
    P.r("spine", 2 * math.sin(2 * ph - 1.4), -2 * math.sin(ph))
    P.r("chest", 0, -2 * math.sin(ph - 0.5))
    P.r("neck", -4 - 2 * math.sin(2 * ph - 1.6))
    P.r("head", -2 + 3 * math.cos(2 * ph - 1.0), 0, -2 * math.sin(ph - 0.8))
    P.wings(1, flap=6, lift=10 + 8 * math.sin(2 * ph - 0.8))
    P.wings(2, lift=6 * math.sin(2 * ph - 1.5))
    P.wings(3, lift=5 * math.sin(2 * ph - 2.1))
    for i, t in enumerate(TAIL):
        P.r(t, 3 * math.sin(2 * ph - 0.8 * i), 10 * math.sin(ph - 0.7 * (i + 1)), 0)
    P.face("smile", 0.7)
    P.face("mouth_open", 0.25)
    return P


TAKEOFF_N = 42


@clip("TakeOff", TAKEOFF_N / 30, step=1, knees=True)
def takeoff_clip(f):
    N = TAKEOFF_N
    st, fl = stand(0), fly(0)
    crouch = track(f, [(0, 0), (12, 1, smooth), (15, 0.9), (19, 0, ease_out)])
    w = track(f, [(0, 0), (13, 0), (N, 1.0, smooth)])          # body attitude: stand -> fly
    lift = track(f, [(0, 0), (13, 0), (30, 1.10, smooth), (N, 1.0)])
    P = blend(st, fl, w)
    P.l("hips", 0, 0.006 * crouch, -0.026 * crouch + FLY_H * (lift - w))
    P.r("spine", 6 * crouch)
    P.r("head", -6 * crouch)
    # feet stay planted until the spring, then follow the body into the tuck
    fw = track(f, [(0, 0), (14, 0), (26, 1, smooth)])
    tuck = tuck_legs(body_only(P))
    for k in stand_feet():
        for ch in ("l", "r"):
            P[(k, ch)] = st.get((k, ch), np.zeros(3)) * (1 - fw) + tuck[(k, ch)] * fw
    # wings open from the stand pose straight into the flight beat (phase-matched to Fly)
    open_w = track(f, [(0, 0), (5, 0), (16, 1, smooth)])
    beat = fly(f - N)
    for k in set(k for k in list(st) + list(beat) if k[0].startswith("wing_")):
        P[k] = st.get(k, np.zeros(3)) * (1 - open_w) + beat.get(k, np.zeros(3)) * open_w
    return P


def body_only(P):
    """Copy of P without the IK targets (so they can be re-planted from scratch)."""
    return Pose({k: v.copy() for k, v in P.items() if not k[0].startswith("ik_")})


@clip("Fly", 1.0, loop=True, step=1)
def fly_clip(f):
    return fly(f)


@clip("Glide", 2.0, loop=True, step=2)
def glide_clip(f):
    return glide(f)


LAND_N = 42


@clip("Land", LAND_N / 30, step=1, knees=True)
def land_clip(f):
    N = LAND_N
    fl, st = fly(f), stand(0)
    w = track(f, [(0, 0), (20, 1.0, smooth)])
    down = track(f, [(0, 0), (20, 1, ease_in)])
    P = blend(fl, st, w)
    P[("hips", "l")] = fl[("hips", "l")] * (1 - down) + st[("hips", "l")] * down
    absorb = track(f, [(0, 0), (19, 0), (24, 1, ease_out), (34, 0, smooth), (N, 0)])
    P.l("hips", 0, 0.004 * absorb, -0.022 * absorb)
    P.r("spine", 6 * absorb)
    P.r("head", 8 * absorb)
    # legs reach down for the floor; feet planted from frame 20
    fw = track(f, [(0, 0), (6, 0), (20, 1, smooth)])
    tuck = tuck_legs(body_only(P))
    for k in stand_feet():
        for ch in ("l", "r"):
            P[(k, ch)] = tuck[(k, ch)] * (1 - fw) + st.get((k, ch), np.zeros(3)) * fw
    # wings: braking beats, then fold onto the stand pose
    ww = track(f, [(0, 0), (22, 0.3), (36, 1, smooth)])
    for k in set(k for k in list(fl) + list(st) if k[0].startswith("wing_")):
        P[k] = fl.get(k, np.zeros(3)) * (1 - ww) + st.get(k, np.zeros(3)) * ww
    P.wings(1, flap=-14 * math.sin(math.pi * clamp01((f - 8) / 16)))
    return P


SIT_N = 36


@clip("StandToSit", SIT_N / 30, step=2)
def stand_to_sit_clip(f):
    N = SIT_N
    w = track(f, [(0, 0), (4, -0.04), (30, 1.0, smooth), (N, 1.0)])   # no overshoot: the sit rests on the floor
    st, si = stand(0), sit(0)
    P = blend(st, si, w)
    # front paws: one small step back (lift and set down), the hind feet stay planted
    for s, d in (("L", 0), ("R", 4)):
        k = (f"ik_hand_{s}", "l")
        pw = track(f, [(0, 0), (6 + d, 0), (18 + d, 1, smooth)])
        P[k] = st[k] * (1 - pw) + si.get(k, np.zeros(3)) * pw
        P.l(f"ik_hand_{s}", 0, 0, 0.016 * math.sin(math.pi * clamp01((f - 6 - d) / 12)))
    tail_w = track(f - 2, [(0, 0), (30, 1.0, smooth), (N, 1)])
    for k in [k for k in set(st) | set(si) if k[0] in TAIL]:
        P[k] = st.get(k, np.zeros(3)) * (1 - tail_w) + si.get(k, np.zeros(3)) * tail_w
    tail_lift(P, tail_w)
    return P


def tail_lift(P, w):
    """Keep the tail curling above the floor while it blends between the stand and the sit."""
    bump = math.sin(math.pi * clamp01(w))
    for i, t in enumerate(TAIL[1:4], 1):
        P.r(t, (7 - 2 * i) * bump)
    return P


@clip("SitIdle", 3.0, loop=True, step=3)
def sitidle_clip(f):
    P = sit(f)
    blinks(P, f, [40])
    return P


@clip("SitToStand", 1.0)
def sit_to_stand_clip(f):
    w = track(f, [(0, 0), (24, 1.02, smooth), (30, 1.0)])
    si, st = sit(0), stand(0)
    P = blend(si, st, w)
    for s, d in (("L", 0), ("R", 3)):
        k = (f"ik_hand_{s}", "l")
        pw = track(f, [(0, 0), (4 + d, 0), (16 + d, 1, smooth)])
        P[k] = si.get(k, np.zeros(3)) * (1 - pw) + st[k] * pw
        P.l(f"ik_hand_{s}", 0, 0, 0.016 * math.sin(math.pi * clamp01((f - 4 - d) / 12)))
    tail_w = track(f, [(0, 0), (22, 1.0, smooth), (30, 1)])
    for k in [k for k in set(st) | set(si) if k[0] in TAIL]:
        P[k] = si.get(k, np.zeros(3)) * (1 - tail_w) + st.get(k, np.zeros(3)) * tail_w
    tail_lift(P, tail_w)
    return P


@clip("Yawn", 2.5, knees=True)
def yawn_clip(f):
    P = stand(0)
    big = track(f, [(0, 0), (8, -0.1), (32, 1, smooth), (48, 1.05), (62, 0, smooth), (75, 0)])
    P.r("chest", -4 * big)
    P.r("neck", -8 * big)
    P.r("head", -14 * big, 0, 6 * big)
    P.wings(1, lift=14 * big, flap=-8 * big)
    P.wings(2, lift=8 * big)
    P.face("mouth_open", track(f, [(0, 0), (14, 0), (36, 1, smooth), (50, 1), (60, 0.0), (64, 0.18), (68, 0)]))
    P.face("blink_L", track(f, [(0, 0), (16, 0), (32, 0.9), (52, 0.9), (60, 0.3), (66, 0)]))
    P.face("blink_R", track(f, [(0, 0), (16, 0), (32, 0.9), (52, 0.9), (60, 0.3), (66, 0)]))
    shake = math.sin(TAU * (f - 60) / 10) * math.exp(-max(0.0, f - 60) / 6) * (f > 60)
    P.r("head", 0, 3 * shake, 0)
    for i, t in enumerate(TAIL):
        P.r(t, -6 * track(f - 3 * i, [(0, 0), (32, 1), (46, 1), (56, 0)]), 0, 0)
    return P


@clip("Stretch", 2.5, knees=True)
def stretch_clip(f):
    """Play bow: front paws reach forward, chest down, bottom and tail up, wings stretched."""
    P = stand(0)
    s = track(f, [(0, 0), (8, -0.1), (30, 1, smooth), (50, 1.03), (66, 0, smooth), (75, 0)])
    shiver = math.sin(TAU * f / 4) * ramp(f, 28, 34) * (1 - ramp(f, 46, 52))
    P.r("hips", 6 * s)
    P.r("spine", 10 * s)
    P.r("chest", 8 * s)
    P.l("hips", 0, 0.004 * s, -0.010 * s)
    P.r("neck", -16 * s)
    P.r("head", -12 * s)
    for side in ("L", "R"):
        P.l(f"ik_hand_{side}", 0, -0.055 * s, 0)
        P.r(f"ik_hand_{side}", -10 * s)
    P.wings(1, lift=28 * s + 2 * shiver, flap=-14 * s)
    P.wings(2, lift=16 * s)
    P.wings(3, lift=10 * s + 2 * shiver)
    P.wings(5, lift=-12 * s)
    for i, t in enumerate(TAIL):
        P.r(t, -12 * track(f - 2 * i, [(0, 0), (30, 1), (50, 1), (64, 0)]), 0, 0)
    P.face("squint", s * 0.8)
    P.face("blink_L", track(f, [(0, 0), (20, 0), (30, 1), (50, 1), (58, 0)]))
    P.face("blink_R", track(f, [(0, 0), (20, 0), (30, 1), (50, 1), (58, 0)]))
    P.face("mouth_open", 0.3 * s)
    shake = math.sin(TAU * (f - 56) / 8) * math.exp(-max(0.0, f - 56) / 5) * (f > 56)
    P.r("chest", 0, 0, 3 * shake)
    P.r("head", 0, 0, -4 * shake)
    return P


SLEEP_IN = 75


@clip("SleepEnter", SLEEP_IN / 30)
def sleep_enter_clip(f):
    N = SLEEP_IN
    st, si, sl = stand(0), sit(0), sleep(0)
    sitw = track(f, [(0, 0), (4, -0.04), (30, 1.0, smooth)])
    A = blend(st, si, sitw)
    for s, d in (("L", 0), ("R", 4)):
        k = (f"ik_hand_{s}", "l")
        pw = track(f, [(0, 0), (6 + d, 0), (18 + d, 1, smooth)])
        A[k] = st[k] * (1 - pw) + si.get(k, np.zeros(3)) * pw
    w = ramp(f, 28, N, smoother)
    P = blend(A, sl, w)
    yawn = math.sin(math.pi * clamp01((f - 16) / 26))
    P.face("mouth_open", 0.7 * yawn)
    P.r("head", -10 * yawn)
    return P


@clip("SleepIdle", 4.0, loop=True, step=3)
def sleepidle_clip(f):
    return sleep(f)


WAKE_N = 72


@clip("WakeUp", WAKE_N / 30)
def wakeup_clip(f):
    N = WAKE_N
    sl, si, st = sleep(0), sit(0), stand(0)
    up = ramp(f, 4, 26, smoother)
    P = blend(sl, si, up)
    eyes = track(f, [(0, 1), (8, 1), (11, 0.35), (14, 1), (19, 0.2), (24, 0.1), (30, 0.6), (34, 0)])
    P[("face", "blink_L")] = np.array([eyes])
    P[("face", "blink_R")] = np.array([eyes])
    stretch = track(f, [(0, 0), (22, 0), (34, 1, smooth), (40, 1), (48, 0)])
    P.r("neck", -8 * stretch)
    P.r("head", -12 * stretch)
    P.wings(1, lift=20 * stretch)
    P.face("mouth_open", 0.6 * stretch)
    P.face("squint", 0.5 * stretch)
    w = track(f, [(0, 0), (44, 0), (66, 1.02, smooth), (N, 1)])   # no dip below the sit (floor)
    out = blend(P, st, w)
    for s, d in (("L", 0), ("R", 3)):
        k = (f"ik_hand_{s}", "l")
        pw = track(f, [(0, 0), (46 + d, 0), (58 + d, 1, smooth)])
        out[k] = P.get(k, np.zeros(3)) * (1 - pw) + st[k] * pw
        out.l(f"ik_hand_{s}", 0, 0, 0.016 * math.sin(math.pi * clamp01((f - 46 - d) / 12)))
    return out


@clip("IceBreath", 2.0, knees=True)
def icebreath_clip(f):
    P = stand(0)
    inhale = track(f, [(0, 0), (16, 1, smooth), (20, 1.05), (24, 0, ease_in)])
    blast = track(f, [(0, 0), (18, 0), (24, 1, smooth), (44, 1), (54, 0, smooth)])
    jitter = math.sin(TAU * f / 3) * blast * (1 if 24 < f < 44 else 0)
    P.r("chest", -6 * inhale + 3 * blast)
    P.r("neck", -8 * inhale + 6 * blast)
    P.r("head", -12 * inhale + 2 * blast + 0.8 * jitter)
    P.l("hips", 0, 0.008 * inhale - 0.004 * blast, 0)
    P.wings(1, lift=14 * inhale + 8 * blast, flap=-6 * inhale)
    P.face("cheek_puff", 0.8 * inhale)
    P.face("mouth_open", 0.9 * blast)
    P.face("squint", 0.35 * blast)
    for i, t in enumerate(TAIL):
        P.r(t, -8 * track(f - 2 * i, [(0, 0), (16, 1), (24, -0.6), (40, -0.4), (50, 0)]), 0, 0)
    return P


@clip("Sneeze", 1.5, knees=True)
def sneeze_clip(f):
    P = stand(0)
    ah = track(f, [(0, 0), (9, 0.55, smooth), (12, 0.4), (21, 1.0, smooth), (23, 1.05), (26, -0.9, ease_in),
                   (30, -0.7), (40, 0, smooth), (45, 0)])
    P.r("chest", -4 * ah)
    P.r("neck", -8 * ah)
    P.r("head", -14 * ah)
    choo = track(f, [(0, 0), (23, 0), (26, 1, ease_in), (29, 0.6), (40, 0, smooth)])
    P.l("hips", 0, 0, -0.008 * choo)
    P.wings(1, lift=24 * choo, flap=-10 * choo)
    P.wings(2, lift=12 * choo)
    shake = math.sin(TAU * (f - 30) / 9) * math.exp(-max(0.0, f - 30) / 5) * (f > 30)
    P.r("head", 0, 6 * shake, 0)
    for i, t in enumerate(TAIL):
        P.r(t, -14 * track(f - 2 * i, [(0, 0), (23, 0), (27, 1, ease_out), (34, 0)]), 0, 0)
    P.face("squint", track(f, [(0, 0), (9, 0.6), (12, 0.45), (22, 1.0), (24, 0.0)]))
    P.face("blink_L", track(f, [(0, 0), (23, 0), (25, 1), (31, 1), (37, 0)]))
    P.face("blink_R", track(f, [(0, 0), (23, 0), (25, 1), (31, 1), (37, 0)]))
    P.face("mouth_open", track(f, [(0, 0), (8, 0.3), (12, 0.25), (21, 0.5), (24, 0.1), (26, 0.9), (30, 0.2), (38, 0)]))
    P.face("cheek_puff", track(f, [(0, 0), (16, 0), (22, 0.35), (25, 0)]))
    return P


CELEB_N = 48


@clip("Celebrate", CELEB_N / 30, step=1, knees=True)
def celebrate_clip(f):
    """Happy hop on all fours with a wing flap."""
    P = stand(0)
    crouch = track(f, [(0, 0), (9, 1), (12, 0.3, ease_in), (13, 0), (27, 0), (33, 0.8, smooth), (40, -0.05),
                       (CELEB_N, 0)])
    jump = track(f, [(0, 0), (11, 0), (19, 1, ease_out), (22, 1), (28, 0, ease_in)])
    H = 0.07
    P.l("hips", 0, 0, -0.022 * crouch + H * jump)
    P.r("spine", 6 * crouch - 4 * jump)
    P.r("neck", -6 * jump)
    P.r("head", -8 * jump)
    tuck = math.sin(math.pi * clamp01((f - 12) / 15))
    for k in stand_feet():
        front = k.startswith("ik_hand")
        P.l(k, 0, 0.012 * tuck if front else -0.008 * tuck, H * jump + 0.024 * tuck)
        P.r(k, (-30 if front else 28) * tuck)
    ph = TAU * (f - 8) / 10
    flap = track(f, [(0, 0), (8, 0), (12, 1), (32, 1), (42, 0)])
    P.wings(1, lift=24 * flap, flap=(36 * math.sin(ph)) * flap)
    P.wings(2, lift=14 * flap, flap=16 * math.sin(ph - 0.8) * flap)
    P.wings(3, lift=8 * flap, flap=10 * math.sin(ph - 1.5) * flap)
    for i, t in enumerate(TAIL):
        P.r(t, -10 * track(f - 2 * i, [(0, 0), (12, 1), (28, 1), (38, 0)]), 10 * math.sin(TAU * (f - 2 * i) / 16) * flap, 0)
    happy = track(f, [(0, 0), (8, 1), (38, 1), (CELEB_N, 0)])
    P.face("smile", happy)
    P.face("mouth_open", 0.45 * track(f, [(0, 0), (12, 1), (30, 1), (44, 0)]))
    return P


@clip("HeadTilt", 1.2, knees=True)
def headtilt_clip(f):
    P = stand(0)
    t = track(f, [(0, 0), (5, -0.12), (16, 1, smooth), (26, 1), (36, 0, smooth)])
    look(P, 10 * t, -4 * t, 24 * t, 6 * t, -4 * t)
    P.face("mouth_open", 0.15 * t)
    P.wings(1, lift=6 * t)
    for i, tl in enumerate(TAIL):
        P.r(tl, 0, -6 * track(f - 2 * i, [(0, 0), (12, 1), (18, 1), (24, 0)]), 0)
    return P


@clip("Peek", 2.0, knees=True)
def peek_clip(f):
    """Crouch low, stretch the neck out to one side to peek, pop back up."""
    P = stand(0)
    t = track(f, [(0, 0), (6, -0.1), (22, 1, smooth), (44, 1), (58, 0, smooth), (60, 0)])
    P.l("hips", 0, 0, -0.018 * t)
    P.r("spine", 4 * t, -4 * t)
    P.r("chest", 6 * t, -6 * t, -6 * t)
    bob = 3 * math.sin(TAU * (f - 22) / 22) * ramp(f, 22, 26) * (1 - ramp(f, 40, 44))
    look(P, -40 * t, 12 * t, 14 * t + bob, -14 * t, -4 * t)
    P.wings(1, lift=-6 * t, flap=10 * t)
    for i, tl in enumerate(TAIL):
        P.r(tl, 0, 8 * track(f - 2 * i, [(0, 0), (22, 1), (40, 1), (50, 0)]), 0)
    blinks(P, f, [32])
    return P


@clip("Wave", 1.8, knees=True)
def wave_clip(f):
    """Standing on three legs, the left front paw lifts and waves."""
    P = stand(0)
    up = track(f, [(0, 0), (3, -0.05), (16, 1, smooth), (40, 1), (52, 0, smooth), (54, 0)])
    wv = math.sin(TAU * (f - 14) / 16) * ramp(f, 14, 20) * (1 - ramp(f, 36, 44))
    P.l("hips", -0.008 * up, 0.006 * up, -0.004 * up)        # weight onto the other three legs
    P.r("hips", -2 * up, 0, -3 * up)
    P.r("chest", -6 * up, 0, -3 * up)
    P.l("ik_hand_L", 0.010 * up + 0.012 * wv, -0.040 * up, 0.110 * max(up, 0.0))   # never into the floor
    P.r("ik_hand_L", -70 * up, 22 * wv, -10 * wv)
    look(P, 8 * up, -4 * up, -8 * up, 4 * up)
    P.wing("L", 1, lift=10 * up)
    P.face("smile", up)
    P.face("mouth_open", 0.2 * up)
    for i, tl in enumerate(TAIL):
        P.r(tl, 0, 8 * math.sin(TAU * (f - 3 * i) / 18) * up, 0)
    return P


@clip("ReadBook", 3.0, loop=True, step=3)
def readbook_clip(f):
    """Sitting, reading the book on the floor (book_socket); the left paw nudges the page."""
    P = sit(0)
    ph = TAU * f / 90
    P.r("spine", 8 + 0.8 * math.sin(2 * ph))
    P.r("chest", 4)
    scan = 7 * math.sin(2 * ph - 0.3)  # reading line by line
    look(P, scan, 34 + 1.5 * math.sin(4 * ph), 3 * math.sin(ph), scan * 0.6, 8)
    nudge = math.exp(-((math.sin(ph / 2 - 1.2) ** 2) / 0.03))
    lean = carried(P, "ik_hand_L", "chest")
    w = FKM.head["ik_hand_L"]
    plant(P, "ik_hand_L", (w.x, min(w.y, lean.y - 0.004) - 0.040 * nudge, w.z + 0.022 * nudge))
    P.r("ik_hand_L", 18 * nudge)
    P.r("ik_hand_R", 0)
    lean_r = carried(P, "ik_hand_R", "chest")
    wr = FKM.head["ik_hand_R"]
    plant(P, "ik_hand_R", (wr.x, min(wr.y, lean_r.y - 0.004), wr.z))
    for i, t in enumerate(TAIL[3:], 3):
        P.r(t, 0, 6 * math.sin(ph - 0.5 * i), 0)
    bl = track(f % 90, [(0, 0), (50, 0), (53, 1, ease_in), (54, 1), (58, 0, ease_out), (90, 0)])
    P.face("blink_L", bl)
    P.face("blink_R", bl)
    return P


# --------------------------------------------------------------------------- keying

def _arm_quat(p, y, r):
    return (Quaternion((0, 0, 1), math.radians(y)) @ Quaternion((1, 0, 0), math.radians(p))
            @ Quaternion((0, 1, 0), math.radians(r)))


def _fcurve(action, datablock, path, index, group):
    ad = datablock.animation_data or datablock.animation_data_create()
    if ad.action != action:
        ad.action = action
    fc = action.fcurve_ensure_for_datablock(datablock, path, index=index, group_name=group)
    fc.keyframe_points.clear()
    return fc


def _write(fc, frames, values):
    fc.keyframe_points.add(len(frames))
    co = np.empty(len(frames) * 2)
    co[0::2] = frames
    co[1::2] = values
    fc.keyframe_points.foreach_set("co", co)
    for kp in fc.keyframe_points:
        kp.interpolation = "BEZIER"
        kp.handle_left_type = "AUTO_CLAMPED"
        kp.handle_right_type = "AUTO_CLAMPED"
    fc.update()


def sample_frames(c):
    N, step = c["frames"], c["step"]
    if c["loop"]:
        pad = 3 * step
        return list(range(-pad, N + pad + 1, step)) + ([N] if N % step else [])
    fr = list(range(0, N + 1, step))
    if fr[-1] != N:
        fr.append(N)
    return fr


def _legs(rig, margin):
    B = rig.data.bones
    out = []
    for s in ("L", "R"):
        for upper, lower, tgt, parent in ((f"upperarm_{s}", f"forearm_{s}", f"ik_hand_{s}", "chest"),
                                          (f"thigh_{s}", f"shin_{s}", f"ik_foot_{s}", "hips")):
            out.append((upper, tgt, parent, margin * (B[upper].length + B[lower].length)))
    return out


def knee_guard(rig, margin=0.97):
    """Return fn(P) that lowers the hips just enough to keep all four legs a little bent.

    A straight leg makes the IK solve jump (the knee or elbow snaps between frames), so a
    leg's root joint is never allowed further from its IK target than margin * leg length.
    """
    legs = _legs(rig, margin)

    def fix(P):
        drop = 0.0
        for upper, tgt, parent, rmax in legs:
            joint = FKM.point(P, parent, FKM.head[upper])
            t = FKM.head[tgt] + Vector(P.get((tgt, "l"), np.zeros(3)))
            d = joint - t
            if d.length <= rmax:
                continue
            zmax = math.sqrt(max(0.0, rmax * rmax - d.x * d.x - d.y * d.y))
            drop = max(drop, d.z - zmax)
        if drop > 0.0:
            P.l("hips", 0, 0, -drop)
        return P
    return fix


def reach_guard(rig, margin=0.975):
    """Return fn(P) that pulls an out-of-reach IK target toward its leg (sit and air clips,
    where lowering the hips would push the body into the floor)."""
    legs = _legs(rig, margin)

    def fix(P):
        for upper, tgt, parent, rmax in legs:
            joint = FKM.point(P, parent, FKM.head[upper])
            t = FKM.head[tgt] + Vector(P.get((tgt, "l"), np.zeros(3)))
            d = t - joint
            if d.length > rmax:
                P[(tgt, "l")] = np.array(joint + d.normalized() * rmax - FKM.head[tgt])
        return P
    return fix


GUARD_HIPS = None
GUARD_REACH = None


def key_clip(c, rig, keys):
    """Create the armature action and (if used) the face action for clip c."""
    frames = sorted(set(sample_frames(c)))
    guard = GUARD_HIPS if c["knees"] else (lambda P: P)
    poses = [GUARD_REACH(guard(c["fn"](f))) for f in frames]
    chans = sorted({k for P in poses for k in P})
    rest_q = {b.name: b.matrix_local.to_quaternion() for b in rig.data.bones}
    act = bpy.data.actions.new(c["name"])
    face_act = None
    face_used = any(k[0] == "face" for k in chans)
    if face_used:
        face_act = bpy.data.actions.new(c["name"] + "_face")
    bones = sorted({k[0] for k in chans if k[0] != "face"})
    for b in bones:
        pb_path = f'pose.bones["{b}"]'
        qr = rest_q[b]
        qri = qr.inverted()
        rot = [P.get((b, "r"), np.zeros(3)) for P in poses]
        quats = []
        prev = None
        for p, y, r in rot:
            q = qri @ _arm_quat(p, y, r) @ qr
            if prev is not None and prev.dot(q) < 0:
                q.negate()
            quats.append(q)
            prev = q
        if any((b, "r") in P for P in poses):
            for i in range(4):
                _write(_fcurve(act, rig, pb_path + ".rotation_quaternion", i, b), frames, [q[i] for q in quats])
        if any((b, "l") in P for P in poses):
            locs = [qri @ Vector(P.get((b, "l"), np.zeros(3))) for P in poses]
            for i in range(3):
                _write(_fcurve(act, rig, pb_path + ".location", i, b), frames, [v[i] for v in locs])
        if any((b, "s") in P for P in poses):
            sc = [P.get((b, "s"), np.zeros(3)) for P in poses]
            # scale deltas are in the bone's local axes (y runs along the bone)
            for i in range(3):
                _write(_fcurve(act, rig, pb_path + ".scale", i, b), frames, [1.0 + s[i] for s in sc])
    if face_used:
        for k in chans:
            if k[0] != "face":
                continue
            vals = [float(P.get(k, np.zeros(1))[0]) for P in poses]
            for key in keys:
                _write(_fcurve(face_act, key, f'key_blocks["{k[1]}"].value', 0, "face"), frames, vals)
                break  # one action shared by every head (same data paths)
    for a in (act, face_act):
        if a is None:
            continue
        a.use_frame_range = True
        a.frame_start = 0
        a.frame_end = c["frames"]
        a.use_cyclic = c["loop"]
        a.use_fake_user = True
    return act, face_act


def push_track(id_owner, action, name, frames):
    ad = id_owner.animation_data or id_owner.animation_data_create()
    tr = ad.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, 0, action)
    if hasattr(st, "action_slot") and len(action.slots):
        st.action_slot = action.slots[0]
    st.action_frame_start = 0
    st.action_frame_end = frames
    st.frame_end = frames
    tr.mute = False
    return tr


def build_all(rig, keys):
    """keys: list of shape-key datablocks (desktop and mobile heads) sharing face actions."""
    global FKM, GUARD_HIPS, GUARD_REACH
    FKM = FK(rig)
    GUARD_HIPS = knee_guard(rig)
    GUARD_REACH = reach_guard(rig)
    _STAND_FEET.clear()
    meta = []
    for c in CLIPS:
        act, face_act = key_clip(c, rig, keys)
        if act and len(act.slots):
            push_track(rig, act, c["name"], c["frames"])
        if face_act is not None:
            for k in keys:
                push_track(k, face_act, c["name"], c["frames"])
        meta.append(dict(name=c["name"], frames=c["frames"], seconds=round(c["frames"] / FPS, 4),
                         loop=c["loop"], frame_start=0, frame_end=c["frames"]))
    for owner in [rig] + list(keys):
        if owner.animation_data:
            owner.animation_data.action = None
    return meta

