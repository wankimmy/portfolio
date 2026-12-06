/**
 * LookAt: procedural head and eye aim, applied AFTER the mixer each frame, so the clip pose and the aim never
 * fight. Axes, split and limits come from art/manifest/animations.json (dragon.lookAt):
 *   neck and head: up +y, forward +z, pitch up = rotation about -x; split neck 0.4 / head 0.6;
 *   eyes: up +z, forward +y, pitch up = rotation about +x; yaw about the up axis.
 *   limits: head+neck yaw 55, up 25, down 20; eyes yaw 25, pitch 25 (degrees).
 * The eyes lead (fast damping), the neck and head follow (slow damping). `weight` eases the whole effect in and
 * out: scripted moments (landing, flight, sleep) set it to 0 and the head glides back to the clip's pose.
 * Bones without a track in the current clip would accumulate the added rotation, so the pre-aim quaternions are
 * saved and put back before the next mixer update (restore()).
 */
import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three'

export interface LookAtLimits {
  yaw: number
  up: number
  down: number
  eyeYaw: number
  eyePitch: number
}

export const DRAGON_LIMITS: LookAtLimits = { yaw: 55, up: 25, down: 20, eyeYaw: 25, eyePitch: 25 }

const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const tmpQ = new Quaternion()
const tmpV = new Vector3()
const inv = new Matrix4()

export class LookAt {
  private readonly neck: Object3D | null
  private readonly head: Object3D | null
  private readonly eyes: Object3D[]
  private readonly saved = new Map<Object3D, Quaternion>()
  private readonly limits: LookAtLimits
  private readonly rad: LookAtLimits
  /** smoothed angles in radians */
  private headYaw = 0
  private headPitch = 0
  private eyeYaw = 0
  private eyePitch = 0
  private w = 0
  /** 0..1, eased toward `weightTarget` */
  weightTarget = 0
  /** world-space target point */
  readonly target = new Vector3()
  /** 0..1 cap on the eyes and head (reduced motion uses a small value) */
  amount = 1

  constructor(root: Object3D, limits: LookAtLimits = DRAGON_LIMITS) {
    this.neck = root.getObjectByName('neck') ?? null
    this.head = root.getObjectByName('head') ?? null
    this.eyes = ['eye_L', 'eye_R'].map((n) => root.getObjectByName(n)).filter((o): o is Object3D => Boolean(o))
    this.limits = limits
    const r = MathUtils.degToRad
    this.rad = { yaw: r(limits.yaw), up: r(limits.up), down: r(limits.down), eyeYaw: r(limits.eyeYaw), eyePitch: r(limits.eyePitch) }
  }

  get weight(): number {
    return this.w
  }

  /** Puts back the bones' pre-aim rotation (call before the mixer update). */
  restore(): void {
    for (const [bone, q] of this.saved) bone.quaternion.copy(q)
  }

  /**
   * Aims toward `target`. `frame` is the character's root (its world matrix defines forward = +z, up = +y).
   */
  apply(dt: number, frame: Object3D): void {
    this.w += (this.weightTarget - this.w) * (1 - Math.exp(-dt * 3))
    for (const bone of [this.neck, this.head, ...this.eyes]) {
      if (!bone) continue
      let q = this.saved.get(bone)
      if (!q) {
        q = new Quaternion()
        this.saved.set(bone, q)
      }
      q.copy(bone.quaternion)
    }
    if (!this.head || this.w < 0.002) return

    // the target in the character's own frame, measured from the head
    frame.updateWorldMatrix(true, false)
    inv.copy(frame.matrixWorld).invert()
    const local = tmpV.copy(this.target).applyMatrix4(inv)
    const headPos = new Vector3()
    this.head.getWorldPosition(headPos).applyMatrix4(inv)
    local.sub(headPos)
    const rawYaw = Math.atan2(local.x, Math.max(1e-4, local.z))
    const rawPitch = Math.atan2(local.y, Math.hypot(local.x, local.z))

    const amt = this.amount
    const yaw = MathUtils.clamp(rawYaw, -this.rad.yaw, this.rad.yaw) * amt
    const pitch = MathUtils.clamp(rawPitch, -this.rad.down, this.rad.up) * amt
    const kHead = 1 - Math.exp(-dt * 4)
    const kEye = 1 - Math.exp(-dt * 18)
    this.headYaw += (yaw - this.headYaw) * kHead
    this.headPitch += (pitch - this.headPitch) * kHead
    // the eyes cover what the head has not turned yet
    const eyeYaw = MathUtils.clamp(rawYaw * amt - this.headYaw, -this.rad.eyeYaw, this.rad.eyeYaw)
    const eyePitch = MathUtils.clamp(rawPitch * amt - this.headPitch, -this.rad.eyePitch, this.rad.eyePitch)
    this.eyeYaw += (eyeYaw - this.eyeYaw) * kEye
    this.eyePitch += (eyePitch - this.eyePitch) * kEye

    const w = this.w
    const addTurn = (bone: Object3D | null, share: number): void => {
      if (!bone) return
      // yaw about the bone's up (+y), then pitch up about -x
      bone.quaternion.multiply(tmpQ.setFromAxisAngle(Y, this.headYaw * share * w))
      bone.quaternion.multiply(tmpQ.setFromAxisAngle(X, -this.headPitch * share * w))
    }
    addTurn(this.neck, 0.4)
    addTurn(this.head, this.neck ? 0.6 : 1)
    for (const eye of this.eyes) {
      // eyes: up is +z, so yaw toward +x (the character's left) is a negative turn about +z; pitch up about +x
      eye.quaternion.multiply(tmpQ.setFromAxisAngle(Z, -this.eyeYaw * w))
      eye.quaternion.multiply(tmpQ.setFromAxisAngle(X, this.eyePitch * w))
    }
  }

  /** Limits from the manifest, for the test hook. */
  get limitsDeg(): LookAtLimits {
    return this.limits
  }
}
