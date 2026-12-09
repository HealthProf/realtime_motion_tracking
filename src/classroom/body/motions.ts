// Movements of the dummy, each with its plane and axis. This file is the single source of the answers
// for the plane and axis activities and the animated questions, so the course terminology lives here:
// sagittal plane with the MEDIOLATERAL axis, frontal plane with the ANTEROPOSTERIOR axis, transverse
// plane with the LONGITUDINAL axis.
import { AXIS_OF, DOF_BY_ID, type AxisId, type PlaneId, type Pose } from './skeleton';
import type { View } from './project';

export const PLANE_LABEL: Record<PlaneId, string> = { sagittal: 'Sagittal plane', frontal: 'Frontal plane', transverse: 'Transverse plane' };
export const AXIS_LABEL: Record<AxisId, string> = { mediolateral: 'Mediolateral axis', anteroposterior: 'Anteroposterior axis', longitudinal: 'Longitudinal axis' };
/** What each plane divides the body into, as in the slides. */
export const PLANE_DIVIDES: Record<PlaneId, string> = { sagittal: 'right and left', frontal: 'front and back', transverse: 'upper and lower' };
/** The slides' whole-body example for each plane and axis. */
export const PLANE_EXAMPLE: Record<PlaneId, string> = { sagittal: 'forward roll', frontal: 'cartwheel', transverse: 'twist' };

export interface Clip {
  id: string;
  label: string;
  plane: PlaneId;
  axis: AxisId;
  /** DOF angles at the two ends of the movement, or a whole-body rotation. */
  from: Pose;
  to: Pose;
  /** A view that shows the movement well. */
  view: View;
  /** Seconds for one there-and-back cycle. */
  period: number;
  /** The joint where the pin goes (DOF id whose joint centre is the pivot), or 'body' for whole-body moves. */
  pivotDof: string | 'body';
}

const C = (id: string, label: string, dof: string, a: number, b: number, view: View, extraFrom: Record<string, number> = {}): Clip => {
  const d = DOF_BY_ID[dof];
  return { id, label, plane: d.plane, axis: AXIS_OF[d.plane], from: { dof: { ...extraFrom, [dof]: a } }, to: { dof: { ...extraFrom, [dof]: b } }, view, period: 2.4, pivotDof: dof };
};
const FRONT: View = { yaw: 20, pitch: 10 }, SIDE: View = { yaw: 70, pitch: 10 }, ABOVE: View = { yaw: 25, pitch: 55 };

export const CLIPS: Clip[] = [
  C('wrist-fe', 'Wrist flexion and extension', 'wrist_flex_l', -50, 60, SIDE, { elbow_flex_l: 90 }),
  C('elbow-fe', 'Elbow flexion and extension', 'elbow_flex_l', 0, 130, SIDE),
  C('shoulder-aa', 'Shoulder abduction and adduction', 'shoulder_abd_l', 0, 150, FRONT),
  C('shoulder-fe', 'Shoulder flexion and extension', 'shoulder_flex_l', -40, 160, SIDE),
  C('neck-fe', 'Neck flexion and extension', 'neck_flex', -45, 50, SIDE),
  C('neck-tilt', 'Neck lateral tilt', 'neck_lat', -35, 35, FRONT),
  C('neck-rot', 'Neck rotation', 'neck_rot', -60, 60, ABOVE),
  C('hip-aa', 'Hip abduction and adduction', 'hip_abd_l', -10, 40, FRONT),
  C('hip-rot', 'Hip internal and external rotation', 'hip_rot_l', -40, 35, ABOVE, { hip_flex_l: 0 }),
  C('hip-fe', 'Hip flexion and extension', 'hip_flex_l', -25, 90, SIDE),
  C('knee-fe', 'Knee flexion and extension', 'knee_flex_l', 0, 110, SIDE),
  C('ankle-inv', 'Ankle inversion and eversion', 'ankle_inv_l', -15, 30, { yaw: 15, pitch: 20 }),
  C('ankle-dp', 'Ankle dorsiflexion and plantar flexion', 'ankle_df_l', -45, 20, SIDE),
  C('trunk-fe', 'Trunk flexion and extension', 'trunk_flex', -20, 80, SIDE),
  C('trunk-lat', 'Trunk lateral flexion', 'trunk_lat', -30, 30, FRONT),
  C('trunk-rot', 'Trunk rotation (twist)', 'trunk_rot', -45, 45, ABOVE),
  C('shoulder-rot', 'Shoulder internal and external rotation', 'shoulder_rot_l', -60, 60, ABOVE, { elbow_flex_l: 90 }),
  { id: 'roll', label: 'Forward roll (whole body)', plane: 'sagittal', axis: 'mediolateral', from: { root: { pitch: 0 }, dof: { hip_flex_l: 100, hip_flex_r: 100, knee_flex_l: 120, knee_flex_r: 120, trunk_flex: 60, neck_flex: 40 } }, to: { root: { pitch: 360 }, dof: { hip_flex_l: 100, hip_flex_r: 100, knee_flex_l: 120, knee_flex_r: 120, trunk_flex: 60, neck_flex: 40 } }, view: { yaw: 90, pitch: 5 }, period: 3, pivotDof: 'body' },
  { id: 'cartwheel', label: 'Cartwheel (whole body)', plane: 'frontal', axis: 'anteroposterior', from: { root: { roll: 0 }, dof: { shoulder_abd_l: 160, shoulder_abd_r: 160, hip_abd_l: 35, hip_abd_r: 35 } }, to: { root: { roll: 360 }, dof: { shoulder_abd_l: 160, shoulder_abd_r: 160, hip_abd_l: 35, hip_abd_r: 35 } }, view: { yaw: 0, pitch: 5 }, period: 3, pivotDof: 'body' },
  { id: 'twist', label: 'Twist (whole body)', plane: 'transverse', axis: 'longitudinal', from: { root: { yaw: 0 }, dof: { shoulder_abd_l: 80, shoulder_abd_r: 80 } }, to: { root: { yaw: 360 }, dof: { shoulder_abd_l: 80, shoulder_abd_r: 80 } }, view: { yaw: 20, pitch: 30 }, period: 3, pivotDof: 'body' },
];
export const CLIP_BY_ID: Record<string, Clip> = Object.fromEntries(CLIPS.map((c) => [c.id, c]));

/** Whole-body clips rotate all the way round; joint clips go there and back. */
const continuous = (c: Clip) => c.pivotDof === 'body';

/** The pose at a time t (s) in the clip. */
export function clipPose(c: Clip, t: number): Pose {
  const ph = ((t / c.period) % 1 + 1) % 1;
  const s = continuous(c) ? ph : 0.5 - 0.5 * Math.cos(2 * Math.PI * ph);
  const lerp = (a = 0, b = 0) => a + (b - a) * s;
  const dof: Record<string, number> = {};
  for (const k of new Set([...Object.keys(c.from.dof ?? {}), ...Object.keys(c.to.dof ?? {})])) dof[k] = lerp(c.from.dof?.[k], c.to.dof?.[k]);
  const r0 = c.from.root ?? {}, r1 = c.to.root ?? {};
  return { dof, root: { yaw: lerp(r0.yaw, r1.yaw), pitch: lerp(r0.pitch, r1.pitch), roll: lerp(r0.roll, r1.roll), lift: c.id === 'roll' || c.id === 'cartwheel' ? 0.05 : 0 } };
}

/** The ten movements of the in-class table (slides, Planes and Axes), in the slides' order and wording. */
export const MOVEMENT_TABLE: { n: number; movement: string; clip: string }[] = [
  { n: 1, movement: 'wrist flexion and extension', clip: 'wrist-fe' },
  { n: 2, movement: 'elbow flexion and extension', clip: 'elbow-fe' },
  { n: 3, movement: 'shoulder adduction and abduction', clip: 'shoulder-aa' },
  { n: 4, movement: 'neck flexion and extension', clip: 'neck-fe' },
  { n: 5, movement: 'neck lateral tilt', clip: 'neck-tilt' },
  { n: 6, movement: 'hip adduction and abduction', clip: 'hip-aa' },
  { n: 7, movement: 'hip internal and external rotation', clip: 'hip-rot' },
  { n: 8, movement: 'knee flexion and extension', clip: 'knee-fe' },
  { n: 9, movement: 'ankle inversion eversion', clip: 'ankle-inv' },
  { n: 10, movement: 'ankle dorsiflexion and plantar flexion', clip: 'ankle-dp' },
];
