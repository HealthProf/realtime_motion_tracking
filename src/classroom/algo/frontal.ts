// Knee collapse and pelvic drop seen from the front (single-leg squat or step-down).
//
// Frontal plane projection angle (FPPA): the angle between the thigh (hip to knee) and the shank (knee to
// ankle) in the picture, 0 when they line up, positive when the knee moves toward the midline (dynamic
// knee valgus), negative when it moves away. Willson & Davis (2008, JOSPT 38:353-361) described the
// measure; Munro, Herrington & Carolan (2012, J Sport Rehabil 21:7-11) found a standard error of
// measurement of about 3 deg and a smallest detectable difference of about 8-9 deg for 2D FPPA.
// The pose model's hip point is the hip joint estimate, not a skin marker, so values are comparable
// within one student over time, not directly with published norms.
//
// Pelvic drop: tilt of the line joining the hips against the student's own standing baseline. Positive
// means the side of the lifted leg dropped (as in a positive Trendelenburg sign).
import { includedAngle } from '../../kinematics/angles';
import { L } from '../../pose/landmarks';
import type { Lm } from '../../types';

export const FPPA_ERROR = { semDeg: 3, sddDeg: 8 };
const DEG = 180 / Math.PI;

export function fppa(lm: Lm[] | null, side: 'l' | 'r', minVis = 0.5): number {
  if (!lm) return NaN;
  const h = lm[L[`${side}_hip`]], k = lm[L[`${side}_knee`]], a = lm[L[`${side}_ankle`]];
  const oh = lm[L[side === 'l' ? 'r_hip' : 'l_hip']];
  if (Math.min(h.v, k.v, a.v, oh.v) < minVis) return NaN;
  const bend = 180 - includedAngle(h, k, a);
  // Which side of the hip-to-ankle line is the knee, compared with the other hip (the midline side)?
  const ax = a.x - h.x, ay = a.y - h.y;
  const kSide = ax * (k.y - h.y) - ay * (k.x - h.x);
  const midSide = ax * (oh.y - h.y) - ay * (oh.x - h.x);
  if (!Number.isFinite(bend)) return NaN;
  return kSide * midSide >= 0 ? bend : -bend;
}

/** Tilt of the hip line in degrees: positive when the LEFT hip is lower in the picture. */
export function pelvisTilt(lm: Lm[] | null, minVis = 0.5): number {
  if (!lm) return NaN;
  const l = lm[L.l_hip], r = lm[L.r_hip];
  if (Math.min(l.v, r.v) < minVis) return NaN;
  return Math.atan2(l.y - r.y, Math.abs(l.x - r.x)) * DEG;
}

/** Drop of the unsupported side relative to standing, degrees (positive = the lifted-leg side dropped). */
export function pelvicDrop(tiltDeg: number, baselineDeg: number, stance: 'l' | 'r'): number {
  const d = tiltDeg - baselineDeg;
  return stance === 'r' ? d : -d;
}

export interface FrontalSummary {
  baselineFppa: number;
  peakFppa: number;
  changeFppa: number;
  peakDrop: number;
  /** Change larger than the smallest detectable difference? */
  beyondError: boolean;
}

/** Summary of one rep: standing frames for the baseline, then the squat frames. */
export function summariseFrontal(standing: (Lm[] | null)[], rep: (Lm[] | null)[], stance: 'l' | 'r'): FrontalSummary {
  const med = (v: number[]) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
  const baselineFppa = med(standing.map((lm) => fppa(lm, stance)));
  const baseTilt = med(standing.map((lm) => pelvisTilt(lm)));
  const f = rep.map((lm) => fppa(lm, stance)).filter(Number.isFinite);
  const d = rep.map((lm) => pelvicDrop(pelvisTilt(lm), baseTilt, stance)).filter(Number.isFinite);
  const peakFppa = f.length ? f.reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0) : NaN;
  const changeFppa = peakFppa - baselineFppa;
  return { baselineFppa, peakFppa, changeFppa, peakDrop: d.length ? Math.max(...d) : NaN, beyondError: Math.abs(changeFppa) > FPPA_ERROR.sddDeg };
}
