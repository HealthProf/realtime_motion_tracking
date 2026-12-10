// Which plane did a movement happen in? Checked from a single camera.
//
// The robust evidence is in the picture itself. When the student stands so that the camera looks
// straight along one body axis, a limb turning about that axis stays its full length in the picture and
// sweeps through an angle; a limb moving in another plane swings toward or away from the camera and
// shortens in the picture. So: full length + a clear sweep = a movement in the plane facing the camera.
// The model's 3D estimate (principal axes of the segment's directions) is used only as a cross-check and
// to name the plane of a movement that left the picture plane. Anything less clear is not judged.
import { bodyFrame, facingPlane, type BodyFrame, type PlaneId, type V3 } from '../../analysis/bodyFrame';
import { L } from '../../pose/landmarks';
import type { Lm, PoseFrame } from '../../types';

export type SegmentId = 'trunk' | 'head' | 'upperarm_l' | 'upperarm_r' | 'thigh_l' | 'thigh_r' | 'forearm_l' | 'forearm_r' | 'shank_l' | 'shank_r';

type Getter = (p: Lm[]) => Lm;
const pt = (n: keyof typeof L): Getter => (p) => p[L[n]];
const mid = (...g: Getter[]): Getter => (p) => {
  const q = g.map((f) => f(p));
  return { x: q.reduce((s, a) => s + a.x, 0) / q.length, y: q.reduce((s, a) => s + a.y, 0) / q.length, z: q.reduce((s, a) => s + a.z, 0) / q.length, v: Math.min(...q.map((a) => a.v)) };
};
const MID_SH = mid(pt('l_shoulder'), pt('r_shoulder')), MID_HIP = mid(pt('l_hip'), pt('r_hip'));

/** Proximal and distal ends of each segment, from proximal to distal levels. */
export const SEGMENTS: Record<SegmentId, { a: Getter; b: Getter; level: number; label: string; joint: string }> = {
  trunk: { a: MID_HIP, b: MID_SH, level: 0, label: 'trunk', joint: 'trunk' },
  head: { a: MID_SH, b: mid(pt('nose'), pt('l_ear'), pt('r_ear')), level: 1, label: 'head', joint: 'neck' },
  upperarm_l: { a: pt('l_shoulder'), b: pt('l_elbow'), level: 2, label: 'left upper arm', joint: 'left shoulder' },
  upperarm_r: { a: pt('r_shoulder'), b: pt('r_elbow'), level: 2, label: 'right upper arm', joint: 'right shoulder' },
  thigh_l: { a: pt('l_hip'), b: pt('l_knee'), level: 2, label: 'left thigh', joint: 'left hip' },
  thigh_r: { a: pt('r_hip'), b: pt('r_knee'), level: 2, label: 'right thigh', joint: 'right hip' },
  forearm_l: { a: pt('l_elbow'), b: pt('l_wrist'), level: 3, label: 'left forearm', joint: 'left elbow' },
  forearm_r: { a: pt('r_elbow'), b: pt('r_wrist'), level: 3, label: 'right forearm', joint: 'right elbow' },
  shank_l: { a: pt('l_knee'), b: pt('l_ankle'), level: 3, label: 'left lower leg', joint: 'left knee' },
  shank_r: { a: pt('r_knee'), b: pt('r_ankle'), level: 3, label: 'right lower leg', joint: 'right knee' },
};

/** Eigen-decomposition of a symmetric 3x3 matrix (Jacobi). Values descending, vectors as rows. */
export function eig3sym(m: number[][]): { values: number[]; vectors: number[][] } {
  const a = m.map((r) => r.slice());
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
    if (off < 1e-22) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-30) continue;
      const th = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
      const c = Math.cos(th), s = Math.sin(th);
      for (let k = 0; k < 3; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
      for (let k = 0; k < 3; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
      for (let k = 0; k < 3; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
    }
  }
  const idx = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]);
  return { values: idx.map((i) => a[i][i]), vectors: idx.map((i) => [v[0][i], v[1][i], v[2][i]]) };
}

const dot3 = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const norm3 = (a: V3): V3 | null => { const n = Math.hypot(a.x, a.y, a.z); return n > 1e-9 ? { x: a.x / n, y: a.y / n, z: a.z / n } : null; };
const median = (xs: number[]) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const pct = (xs: number[], q: number) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : NaN; };

/** Body frame averaged over the first frames of a window (while the student is still in position). */
export function restFrame(frames: PoseFrame[], mirrored: boolean): BodyFrame | null {
  const fs = frames.slice(0, Math.max(3, Math.ceil(frames.length * 0.15))).map((f) => bodyFrame(f.world, mirrored, 'heading')).filter((f): f is BodyFrame => !!f);
  if (!fs.length) return null;
  const avg = (k: 'ml' | 'ap' | 'up'): V3 => norm3({ x: median(fs.map((f) => f[k].x)), y: median(fs.map((f) => f[k].y)), z: median(fs.map((f) => f[k].z)) }) ?? fs[0][k];
  return { ml: avg('ml'), ap: avg('ap'), up: avg('up'), source: 'model' };
}

export interface SegmentMotion {
  segment: SegmentId;
  /** Distal end's movement in the picture relative to the segment's length (0 = still, 1.4 = 90 deg sweep). */
  imageTravel: number;
  /** Sweep of the segment's direction in the picture (deg). */
  imageSweep: number;
  /** Shortest / longest length of the segment in the picture. */
  lengthRatio: number;
  /** Largest 3D change of direction from rest (deg), from the model's estimate. */
  sweep3d: number;
}

export function segmentMotion(frames: PoseFrame[], id: SegmentId, minVis = 0.5): SegmentMotion | null {
  const s = SEGMENTS[id];
  const img: { x: number; y: number }[] = [], dirs: V3[] = [];
  for (const f of frames) {
    if (!f.lm) continue;
    const a = s.a(f.lm), b = s.b(f.lm);
    if (Math.min(a.v, b.v) < minVis) continue;
    img.push({ x: b.x - a.x, y: b.y - a.y });
    if (f.world) { const wa = s.a(f.world), wb = s.b(f.world), d = norm3({ x: wb.x - wa.x, y: wb.y - wa.y, z: wb.z - wa.z }); if (d) dirs.push(d); }
  }
  if (img.length < Math.max(5, frames.length * 0.8)) return null;
  const lens = img.map((d) => Math.hypot(d.x, d.y)), maxLen = Math.max(...lens);
  if (maxLen < 5) return null;
  const n0 = Math.max(1, Math.ceil(img.length * 0.1));
  const r0 = { x: median(img.slice(0, n0).map((d) => d.x)), y: median(img.slice(0, n0).map((d) => d.y)) };
  const a0 = Math.atan2(r0.y, r0.x);
  const angs = img.map((d) => { let x = Math.atan2(d.y, d.x) - a0; while (x > Math.PI) x -= 2 * Math.PI; while (x < -Math.PI) x += 2 * Math.PI; return (x * 180) / Math.PI; });
  // Only directions of a clearly visible segment count toward its sweep in the picture.
  const seen = angs.filter((_, i) => lens[i] > 0.5 * maxLen);
  const imageSweep = seen.length ? pct(seen, 0.97) - pct(seen, 0.03) : 0;
  const imageTravel = pct(img.map((d) => Math.hypot(d.x - r0.x, d.y - r0.y) / maxLen), 0.95);
  const d0 = dirs.length ? norm3({ x: median(dirs.slice(0, n0).map((d) => d.x)), y: median(dirs.slice(0, n0).map((d) => d.y)), z: median(dirs.slice(0, n0).map((d) => d.z)) }) : null;
  const sweep3d = d0 ? pct(dirs.map((d) => (Math.acos(Math.max(-1, Math.min(1, dot3(d, d0)))) * 180) / Math.PI), 0.95) : NaN;
  return { segment: id, imageTravel, imageSweep, lengthRatio: pct(lens, 0.05) / pct(lens, 0.95), sweep3d };
}

export interface PlaneResult {
  /** 'pass'/'fail' are confident judgements; 'unsure' means let the student confirm it themselves. */
  verdict: 'pass' | 'fail' | 'unsure';
  /** Plane the movement happened in, when it could be told. */
  plane: PlaneId | null;
  segment: SegmentId | null;
  /** Plane facing the camera during the movement and how far from square-on (deg). */
  facing: { plane: PlaneId; offDeg: number } | null;
  confidence: number;
  /** Plain-language reason, shown to the student. */
  reason: string;
  motion: SegmentMotion | null;
  /** The model's 3D estimate of the movement's plane, for information. */
  model: { plane: PlaneId; offDeg: number; planarity: number } | null;
}

/** 3D principal-axis estimate of the plane a segment moved in (directions in body coordinates). */
export function modelPlane(frames: PoseFrame[], id: SegmentId, F: BodyFrame, minVis = 0.5): PlaneResult['model'] {
  const s = SEGMENTS[id];
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let n = 0;
  for (const f of frames) {
    if (!f.world) continue;
    const a = s.a(f.world), b = s.b(f.world);
    if (Math.min(a.v, b.v) < minVis) continue;
    const d = norm3({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z });
    if (!d) continue;
    const u = [dot3(d, F.ml), dot3(d, F.ap), dot3(d, F.up)];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) S[i][j] += u[i] * u[j];
    n++;
  }
  if (n < 5) return null;
  const { values, vectors } = eig3sym(S);
  const ax = vectors[2].map(Math.abs), k = ax.indexOf(Math.max(...ax));
  const plane: PlaneId = k === 0 ? 'sagittal' : k === 1 ? 'frontal' : 'transverse';
  return { plane, offDeg: (Math.acos(Math.min(1, ax[k])) * 180) / Math.PI, planarity: values[1] > 1e-9 ? 1 - values[2] / values[1] : 0 };
}

export const PLANE_CHECK = {
  /** A segment counts as "the one that moved" if its distal end travels this far (x its length). */
  minTravel: 0.35,
  /** A clear sweep in the picture (deg) with the segment keeping this much of its length. */
  minSweep: 25,
  keepLength: 0.8,
  /** Shortening this much while moving means the movement left the picture plane. */
  foreshortened: 0.6,
  /** The camera must look within this angle (deg) of square-on to the plane. */
  maxOffDeg: 25,
};

/** Classifies a movement recorded over `frames`. `segments` limits which body parts are considered. */
export function classifyPlane(frames: PoseFrame[], mirrored: boolean, segments: SegmentId[] = Object.keys(SEGMENTS) as SegmentId[]): PlaneResult {
  const none = (reason: string, extra: Partial<PlaneResult> = {}): PlaneResult => ({ verdict: 'unsure', plane: null, segment: null, facing: null, confidence: 0, reason, motion: null, model: null, ...extra });
  if (frames.length < 10) return none('Not enough of the movement was seen.');
  const F = restFrame(frames, mirrored);
  if (!F) return none('I could not see your shoulders and hips clearly.');
  const facing = facingPlane(F);
  const motions = segments.map((id) => segmentMotion(frames, id)).filter((m): m is SegmentMotion => !!m && m.imageTravel >= PLANE_CHECK.minTravel);
  if (!motions.length) return none('I did not see a clear movement. Try a bigger, slower movement with the moving body part in view.', { facing });
  // The most proximal segment that moved is the one that turned at its joint (the rest just rode along).
  const level = Math.min(...motions.map((m) => SEGMENTS[m.segment].level));
  const m = motions.filter((x) => SEGMENTS[x.segment].level === level).sort((a, b) => b.imageTravel - a.imageTravel)[0];
  const model = modelPlane(frames, m.segment, F);
  const base = { segment: m.segment, facing, motion: m, model };
  const what = `your ${SEGMENTS[m.segment].label} (at the ${SEGMENTS[m.segment].joint})`;
  if (facing.offDeg > PLANE_CHECK.maxOffDeg) return none(`The camera was not square to any plane of your body (${Math.round(facing.offDeg)} degrees off), so I could not judge it.`, base);
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  if (m.lengthRatio >= PLANE_CHECK.keepLength && m.imageSweep >= PLANE_CHECK.minSweep) {
    const agree = !model || model.plane === facing.plane ? 1 : 0.7;
    const confidence = clamp(Math.min((m.imageSweep - 15) / 15, (m.lengthRatio - 0.7) / 0.15, (PLANE_CHECK.maxOffDeg + 5 - facing.offDeg) / 15)) * agree;
    return { ...base, verdict: confidence >= 0.6 ? 'pass' : 'unsure', plane: facing.plane, confidence, reason: `${what[0].toUpperCase()}${what.slice(1)} turned in the picture while keeping its full length: a movement in the plane facing the camera.` };
  }
  if (m.lengthRatio <= PLANE_CHECK.foreshortened && (m.imageTravel >= 0.6 || m.sweep3d >= 40)) {
    const other = model && model.plane !== facing.plane && model.offDeg <= 35 ? model.plane : null;
    return { ...base, verdict: 'fail', plane: other, confidence: 0.8, reason: `${what[0].toUpperCase()}${what.slice(1)} swung toward or away from the camera (it looked much shorter part of the time), so that movement was not in the plane facing the camera.` };
  }
  return none('The movement was partly toward the camera and partly across it, so I could not judge it reliably.', base);
}
