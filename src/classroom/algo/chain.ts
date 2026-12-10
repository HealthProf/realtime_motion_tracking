// Open or closed kinetic chain, from what the camera sees.
//
// Closed chain: the distal end of the limb (hand or foot) stays fixed against something and the
// proximal part (shoulder or hip) moves. Open chain: the distal end moves freely.
// The camera must stay still. One real repetition is required (the joint must move at least 30 deg).
import { includedAngle } from '../../kinematics/angles';
import { L } from '../../pose/landmarks';
import type { Lm, PoseFrame } from '../../types';

export type Limb = 'arm' | 'leg';
export const CHAIN = { closedSpread: 0.08, openSpread: 0.25, minRangeDeg: 30, minVis: 0.5 };

export interface ChainResult {
  verdict: 'open' | 'closed' | 'unsure' | 'noRep';
  side: 'l' | 'r';
  /** Movement of the hand/foot and of the shoulder/hip, as fractions of trunk length. */
  distalSpread: number;
  proximalSpread: number;
  /** Range of the elbow/knee angle, degrees. */
  jointRangeDeg: number;
  reason: string;
}

const NAMES = { arm: { prox: 'shoulder', joint: 'elbow', dist: 'wrist', distName: 'hand', proxName: 'shoulder' }, leg: { prox: 'hip', joint: 'knee', dist: 'ankle', distName: 'foot', proxName: 'hip' } } as const;

const pct = (v: number[], p: number) => { const s = v.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
/** Robust size of a point cloud: the 5th-95th percentile range in x and y, combined. */
const spread = (pts: { x: number; y: number }[]) => Math.hypot(pct(pts.map((p) => p.x), 0.95) - pct(pts.map((p) => p.x), 0.05), pct(pts.map((p) => p.y), 0.95) - pct(pts.map((p) => p.y), 0.05));

function trunkLength(lm: Lm[]): number {
  return Math.hypot((lm[L.l_shoulder].x + lm[L.r_shoulder].x - lm[L.l_hip].x - lm[L.r_hip].x) / 2, (lm[L.l_shoulder].y + lm[L.r_shoulder].y - lm[L.l_hip].y - lm[L.r_hip].y) / 2);
}

export function classifyChain(frames: PoseFrame[], limb: Limb, side: 'l' | 'r' | 'auto' = 'auto'): ChainResult {
  const n = NAMES[limb];
  const ids = (s: 'l' | 'r') => [L[`${s}_${n.prox}`], L[`${s}_${n.joint}`], L[`${s}_${n.dist}`]];
  const visible = (s: 'l' | 'r') => frames.filter((f) => f.lm && ids(s).every((i) => f.lm![i].v >= CHAIN.minVis)).length;
  const sd: 'l' | 'r' = side !== 'auto' ? side : visible('l') >= visible('r') ? 'l' : 'r';
  const [pi, ji, di] = ids(sd);
  const ok = frames.filter((f) => f.lm && [pi, ji, di].every((i) => f.lm![i].v >= CHAIN.minVis));
  const empty = { side: sd, distalSpread: NaN, proximalSpread: NaN, jointRangeDeg: NaN };
  if (ok.length < 10) return { verdict: 'unsure', ...empty, reason: `I could not see your ${n.proxName}, ${n.joint} and ${n.distName} clearly enough.` };
  const trunk = pct(ok.map((f) => trunkLength(f.lm!)), 0.5);
  const angles = ok.map((f) => includedAngle(f.lm![pi], f.lm![ji], f.lm![di]));
  const jointRangeDeg = pct(angles, 0.95) - pct(angles, 0.05);
  const distalSpread = spread(ok.map((f) => f.lm![di])) / trunk, proximalSpread = spread(ok.map((f) => f.lm![pi])) / trunk;
  const base = { side: sd, distalSpread, proximalSpread, jointRangeDeg };
  if (!(jointRangeDeg >= CHAIN.minRangeDeg)) return { verdict: 'noRep', ...base, reason: `Your ${n.joint} moved only ${jointRangeDeg.toFixed(0)}°. Do one full repetition (at least ${CHAIN.minRangeDeg}°).` };
  if (distalSpread <= CHAIN.closedSpread && proximalSpread > 2 * distalSpread)
    return { verdict: 'closed', ...base, reason: `Your ${n.distName} stayed put while your ${n.proxName} moved: the distal end was fixed, so this is a closed chain.` };
  if (distalSpread >= CHAIN.openSpread)
    return { verdict: 'open', ...base, reason: `Your ${n.distName} moved freely through space: the distal end was not fixed, so this is an open chain.` };
  return { verdict: 'unsure', ...base, reason: `In between: your ${n.distName} moved a little (${(distalSpread * 100).toFixed(0)} % of trunk length). Keep the camera still and try again, or decide yourself.` };
}
