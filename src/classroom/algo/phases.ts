// Concentric, eccentric or isometric, from a joint angle over time.
//
// Which muscle group is working is decided by the external (gravity) moment at the joint: the agonist is
// the group that resists it. If gravity tends to INCREASE the included joint angle (extend the elbow in a
// curl), the flexors resist; they shorten (concentric) while the angle decreases, lengthen under tension
// (eccentric) while it increases, and are isometric while it holds.
// Angular velocity: central difference of a lightly smoothed angle. Moving above 20 deg/s, still below
// 8 deg/s; in between the previous label is kept (hysteresis), so labels do not flicker.
export type Action = 'concentric' | 'eccentric' | 'isometric';
export type Tendency = 'increase' | 'decrease' | 'none';
export const PHASE = { movingDps: 20, stillDps: 8, smoothSec: 0.1 };

/**
 * What gravity tends to do to the included angle at `joint`, when gravity acts on the distal segment
 * (open chain), in image coordinates (y down). 'none' when the distal segment is near vertical.
 */
export function gravityTendency(prox: { x: number; y: number }, joint: { x: number; y: number }, dist: { x: number; y: number }): Tendency {
  const dx = dist.x - joint.x, dy = dist.y - joint.y, px = prox.x - joint.x, py = prox.y - joint.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 0) || Math.abs(dx) < 0.15 * len) return 'none';
  // Moment of a downward force at the distal end: sign of d x (0, 1) = dx. Turning d toward p reduces the angle.
  const towardProx = Math.sign(dx * py - dy * px);
  return Math.sign(dx) === towardProx ? 'decrease' : 'increase';
}

/** Angular velocity (deg/s) by central differences on a moving-average-smoothed angle. */
export function angularVelocity(t: ArrayLike<number>, angle: ArrayLike<number>, smoothSec = PHASE.smoothSec): number[] {
  const n = angle.length, sm: number[] = [];
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let j = i; j >= 0 && t[i] - t[j] <= smoothSec / 2; j--) if (Number.isFinite(angle[j])) { s += angle[j]; c++; }
    for (let j = i + 1; j < n && t[j] - t[i] <= smoothSec / 2; j++) if (Number.isFinite(angle[j])) { s += angle[j]; c++; }
    sm.push(c ? s / c : NaN);
  }
  return sm.map((_, i) => {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    return b > a ? (sm[b] - sm[a]) / (t[b] - t[a]) : NaN;
  });
}

/** Live labeller: feed one sample at a time. */
export class ActionLabeller {
  private moving: 1 | -1 | 0 = 0;
  /** Returns the label for this sample, or null when it cannot be decided. */
  update(omegaDps: number, tendency: Tendency): Action | null {
    if (Number.isFinite(omegaDps)) {
      const a = Math.abs(omegaDps);
      if (a >= PHASE.movingDps) this.moving = omegaDps > 0 ? 1 : -1;
      else if (a <= PHASE.stillDps) this.moving = 0;
    }
    if (!Number.isFinite(omegaDps)) return null;
    if (this.moving === 0) return 'isometric';
    if (tendency === 'none') return null;
    const withGravity = (this.moving > 0) === (tendency === 'increase');
    return withGravity ? 'eccentric' : 'concentric';
  }
  reset(): void { this.moving = 0; }
}

/** Labels a whole recording. `tendency` may be one value or one per sample. */
export function labelActions(t: ArrayLike<number>, angle: ArrayLike<number>, tendency: Tendency | Tendency[]): (Action | null)[] {
  const w = angularVelocity(t, angle), lab = new ActionLabeller();
  return w.map((o, i) => lab.update(o, Array.isArray(tendency) ? tendency[i] : tendency));
}
