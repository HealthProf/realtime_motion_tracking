// Which way is the student facing the camera? Frontal-plane movements are checked from the front (or
// back), sagittal-plane movements from the side, because the camera sees movement clearly only when it
// looks straight along the axis of rotation.
//
// Two estimates are fused: the pose model's 3D shoulder and hip lines (bodyYaw, which depends on its least
// reliable output, depth) and the width of the shoulders in the picture relative to the torso length,
// compared with the student's own width when facing the camera.
import { bodyYaw } from '../../coach/coach';
import { L } from '../../pose/landmarks';
import type { Lm } from '../../types';

export interface YawEstimate {
  /** 0 = square to the camera (front or back), 90 = side-on; NaN if unknown. */
  yaw: number;
  /** The 3D and picture estimates agree. */
  confident: boolean;
  /** True if the face is toward the camera, false if the back is, null if unclear. */
  facingCamera: boolean | null;
}

const DEG = 180 / Math.PI;
const vis = (lm: Lm[], ...names: (keyof typeof L)[]) => Math.min(...names.map((n) => lm[L[n]].v));

/** Shoulder width / torso length in the picture. Front view: about 0.65 to 0.85; side view: near 0. */
export function shoulderRatio(lm: Lm[] | null): number {
  if (!lm || vis(lm, 'l_shoulder', 'r_shoulder', 'l_hip', 'r_hip') < 0.5) return NaN;
  const ls = lm[L.l_shoulder], rs = lm[L.r_shoulder], lh = lm[L.l_hip], rh = lm[L.r_hip];
  const torso = Math.hypot((ls.x + rs.x - lh.x - rh.x) / 2, (ls.y + rs.y - lh.y - rh.y) / 2);
  return torso > 1 ? Math.hypot(ls.x - rs.x, ls.y - rs.y) / torso : NaN;
}

export function imageYaw(lm: Lm[] | null, r0 = 0.75): number {
  const r = shoulderRatio(lm);
  return Number.isFinite(r) ? Math.acos(Math.min(1, Math.max(0, r / r0))) * DEG : NaN;
}

export function estimateYaw(lm: Lm[] | null, world: Lm[] | null, mirrored: boolean, r0 = 0.75): YawEstimate {
  const yw = world && vis(world, 'l_shoulder', 'r_shoulder', 'l_hip', 'r_hip') >= 0.5 ? bodyYaw(world) : NaN;
  const yi = imageYaw(lm, r0);
  let yaw = NaN, confident = false;
  if (Number.isFinite(yw) && Number.isFinite(yi)) {
    // Depth (and so the 3D estimate) is the model's least reliable output; when the two disagree, trust
    // the picture and say so.
    confident = Math.abs(yw - yi) <= 25;
    yaw = confident ? (yw + yi) / 2 : yi;
  } else if (Number.isFinite(yi)) yaw = yi;
  else if (Number.isFinite(yw)) yaw = yw;
  let facingCamera: boolean | null = null;
  if (lm && vis(lm, 'l_shoulder', 'r_shoulder') >= 0.5 && Number.isFinite(yaw) && yaw < 45) {
    const leftOnRight = (lm[L.l_shoulder].x - lm[L.r_shoulder].x) * (mirrored ? -1 : 1) > 0;
    facingCamera = leftOnRight && lm[L.nose].v >= 0.6;
  }
  return { yaw, confident, facingCamera };
}

export type OrientationTarget = 'front' | 'side';

export const GATE = { frontEnter: 20, frontLeave: 30, sideEnter: 70, sideLeave: 60, enterSec: 0.5, leaveSec: 0.3 };

/** Holds "in position" with hysteresis and short dwell times, so the state does not flicker. */
export class OrientationGate {
  inPosition = false;
  private since: number | null = null;
  private badSince: number | null = null;
  constructor(public target: OrientationTarget) {}

  reset(target = this.target): void { this.target = target; this.inPosition = false; this.since = this.badSince = null; }

  update(t: number, yaw: number): boolean {
    const g = GATE, front = this.target === 'front';
    if (!Number.isFinite(yaw)) return this.inPosition; // a dropped frame changes nothing
    if (!this.inPosition) {
      const ok = front ? yaw <= g.frontEnter : yaw >= g.sideEnter;
      if (!ok) this.since = null;
      else if ((this.since ??= t) !== null && t - this.since >= g.enterSec) { this.inPosition = true; this.badSince = null; }
    } else {
      const bad = front ? yaw > g.frontLeave : yaw < g.sideLeave;
      if (!bad) this.badSince = null;
      else if ((this.badSince ??= t) !== null && t - this.badSince >= g.leaveSec) { this.inPosition = false; this.since = null; }
    }
    return this.inPosition;
  }

  /** A short instruction for the student. */
  hint(yaw: number): string {
    if (!Number.isFinite(yaw)) return 'Hold still so I can see your shoulders and hips.';
    if (this.target === 'front') return yaw <= GATE.frontEnter ? 'Good: square to the camera. Hold it.' : 'Turn to face the camera squarely (or turn your back to it).';
    return yaw >= GATE.sideEnter ? 'Good: side-on to the camera. Hold it.' : 'Turn so your side faces the camera.';
  }
}
