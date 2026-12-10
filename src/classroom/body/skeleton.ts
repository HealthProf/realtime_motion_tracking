// A simple 3D body (the classroom "test dummy") with named degrees of freedom, built by forward
// kinematics from the anatomical position. One model drives the dummy drawings, the animated clips and the
// synthetic camera frames used to test the camera checks, so all three agree.
//
// Body coordinates are [ml, ap, up] in metres (see vec.ts); the feet stand on up = 0.
import { add, IDENTITY, mulMM, mulMV, rotation, sub, type Mat, type Vec } from './vec';

export type Side = 'l' | 'r';
export type PlaneId = 'sagittal' | 'frontal' | 'transverse';
export type AxisId = 'mediolateral' | 'anteroposterior' | 'longitudinal';

/** The axis of rotation that pairs with each plane, in the course's terminology. */
export const AXIS_OF: Record<PlaneId, AxisId> = { sagittal: 'mediolateral', frontal: 'anteroposterior', transverse: 'longitudinal' };
export const PLANE_OF: Record<AxisId, PlaneId> = { mediolateral: 'sagittal', anteroposterior: 'frontal', longitudinal: 'transverse' };
/** Unit vector of each axis in body coordinates (in the anatomical position). */
export const AXIS_VEC: Record<AxisId, Vec> = { mediolateral: [1, 0, 0], anteroposterior: [0, 1, 0], longitudinal: [0, 0, 1] };

type SegId = 'pelvis' | 'trunk' | 'head' | `${'upperarm' | 'forearm' | 'hand' | 'thigh' | 'shank' | 'foot'}_${Side}`;

/** Joint type (for the exercise analysis), in plain language. */
export type JointId = 'trunk' | 'neck' | 'shoulder' | 'elbow' | 'wrist' | 'hip' | 'knee' | 'ankle';

export interface DofDef {
  id: string;
  joint: JointId;
  side: Side | null;
  seg: SegId;
  /** Rotation axis in the parent segment's frame (anatomical position). */
  axis: AxisId;
  /** Multiplies the angle so that positive values mean the named movement (e.g. flexion). */
  sign: 1 | -1;
  plane: PlaneId;
  /** Movement for positive and negative values, e.g. ['flexion', 'extension']. */
  names: [string, string];
  min: number;
  max: number;
}

const D = (id: string, joint: JointId, side: Side | null, seg: SegId, axis: AxisId, sign: 1 | -1, names: [string, string], min: number, max: number): DofDef =>
  ({ id, joint, side, seg, axis, sign, plane: axis === 'mediolateral' ? 'sagittal' : axis === 'anteroposterior' ? 'frontal' : 'transverse', names, min, max });

// Signs are chosen so positive = the first name; they are checked in tests/unit/classroom-body.test.ts.
const sided = (side: Side): DofDef[] => {
  const s = side === 'l' ? 1 : -1;
  return [
    D(`shoulder_flex_${side}`, 'shoulder', side, `upperarm_${side}`, 'mediolateral', 1, ['flexion', 'extension'], -50, 180),
    D(`shoulder_abd_${side}`, 'shoulder', side, `upperarm_${side}`, 'anteroposterior', (-s) as 1 | -1, ['abduction', 'adduction'], -20, 180),
    D(`shoulder_rot_${side}`, 'shoulder', side, `upperarm_${side}`, 'longitudinal', s as 1 | -1, ['internal rotation', 'external rotation'], -90, 70),
    D(`elbow_flex_${side}`, 'elbow', side, `forearm_${side}`, 'mediolateral', 1, ['flexion', 'extension'], 0, 145),
    D(`wrist_flex_${side}`, 'wrist', side, `hand_${side}`, 'mediolateral', 1, ['flexion', 'extension'], -70, 80),
    D(`wrist_dev_${side}`, 'wrist', side, `hand_${side}`, 'anteroposterior', (-s) as 1 | -1, ['radial deviation', 'ulnar deviation'], -30, 20),
    D(`hip_flex_${side}`, 'hip', side, `thigh_${side}`, 'mediolateral', 1, ['flexion', 'extension'], -30, 120),
    D(`hip_abd_${side}`, 'hip', side, `thigh_${side}`, 'anteroposterior', (-s) as 1 | -1, ['abduction', 'adduction'], -25, 45),
    D(`hip_rot_${side}`, 'hip', side, `thigh_${side}`, 'longitudinal', s as 1 | -1, ['internal rotation', 'external rotation'], -45, 40),
    D(`knee_flex_${side}`, 'knee', side, `shank_${side}`, 'mediolateral', -1, ['flexion', 'extension'], 0, 140),
    D(`ankle_df_${side}`, 'ankle', side, `foot_${side}`, 'mediolateral', 1, ['dorsiflexion', 'plantarflexion'], -50, 20),
    D(`ankle_inv_${side}`, 'ankle', side, `foot_${side}`, 'anteroposterior', s as 1 | -1, ['inversion', 'eversion'], -15, 30),
  ];
};

export const DOFS: DofDef[] = [
  D('trunk_flex', 'trunk', null, 'trunk', 'mediolateral', -1, ['flexion', 'extension'], -30, 90),
  D('trunk_lat', 'trunk', null, 'trunk', 'anteroposterior', 1, ['lateral flexion to the left', 'lateral flexion to the right'], -35, 35),
  D('trunk_rot', 'trunk', null, 'trunk', 'longitudinal', -1, ['rotation to the left', 'rotation to the right'], -45, 45),
  D('neck_flex', 'neck', null, 'head', 'mediolateral', -1, ['flexion', 'extension'], -60, 60),
  D('neck_lat', 'neck', null, 'head', 'anteroposterior', 1, ['lateral tilt to the left', 'lateral tilt to the right'], -45, 45),
  D('neck_rot', 'neck', null, 'head', 'longitudinal', -1, ['rotation to the left', 'rotation to the right'], -80, 80),
  ...sided('l'), ...sided('r'),
];
export const DOF_BY_ID: Record<string, DofDef> = Object.fromEntries(DOFS.map((d) => [d.id, d]));

/** Joint angles in degrees by DOF id (missing = 0, the anatomical position), plus whole-body placement. */
export interface Pose {
  dof?: Record<string, number>;
  /**
   * Whole body: turn about the longitudinal axis (deg, positive = to the left), tip forward (deg, 90 = lying
   * face down) and height of the lowest point above the ground (m, for jumps).
   */
  root?: { yaw?: number; pitch?: number; roll?: number; lift?: number };
  /**
   * A point that stays where it is in the standing pose, horizontally (e.g. 'l_heel' for a squat, 'l_wrist'
   * for a push-up), so the body moves over a fixed hand or foot as in a closed chain.
   */
  anchor?: string;
}

interface SegDef { parent: SegId | null; joint: Vec; points: Record<string, Vec> }

// Rest positions (anatomical position, palms forward) of a 1.75 m figure.
const SEGS: Record<SegId, SegDef> = {
  pelvis: { parent: null, joint: [0, 0, 0.95], points: { l_hip: [0.09, 0, 0.95], r_hip: [-0.09, 0, 0.95], mid_hip: [0, 0, 0.95] } },
  trunk: { parent: 'pelvis', joint: [0, 0, 0.95], points: { l_shoulder: [0.19, 0, 1.45], r_shoulder: [-0.19, 0, 1.45], mid_shoulder: [0, 0, 1.45], neck: [0, 0, 1.5] } },
  head: {
    parent: 'trunk', joint: [0, 0, 1.5], points: {
      nose: [0, 0.1, 1.62], l_eye_inner: [0.015, 0.09, 1.66], l_eye: [0.032, 0.085, 1.66], l_eye_outer: [0.048, 0.078, 1.66],
      r_eye_inner: [-0.015, 0.09, 1.66], r_eye: [-0.032, 0.085, 1.66], r_eye_outer: [-0.048, 0.078, 1.66],
      l_ear: [0.075, 0, 1.63], r_ear: [-0.075, 0, 1.63], mouth_l: [0.025, 0.085, 1.57], mouth_r: [-0.025, 0.085, 1.57], head_top: [0, 0, 1.75], head_c: [0, 0.01, 1.64],
    },
  },
  upperarm_l: { parent: 'trunk', joint: [0.19, 0, 1.45], points: { l_elbow: [0.19, 0, 1.16] } },
  forearm_l: { parent: 'upperarm_l', joint: [0.19, 0, 1.16], points: { l_wrist: [0.19, 0, 0.9] } },
  hand_l: { parent: 'forearm_l', joint: [0.19, 0, 0.9], points: { l_index: [0.19, 0.01, 0.8], l_pinky: [0.16, 0.005, 0.82], l_thumb: [0.215, 0.02, 0.85] } },
  upperarm_r: { parent: 'trunk', joint: [-0.19, 0, 1.45], points: { r_elbow: [-0.19, 0, 1.16] } },
  forearm_r: { parent: 'upperarm_r', joint: [-0.19, 0, 1.16], points: { r_wrist: [-0.19, 0, 0.9] } },
  hand_r: { parent: 'forearm_r', joint: [-0.19, 0, 0.9], points: { r_index: [-0.19, 0.01, 0.8], r_pinky: [-0.16, 0.005, 0.82], r_thumb: [-0.215, 0.02, 0.85] } },
  thigh_l: { parent: 'pelvis', joint: [0.09, 0, 0.95], points: { l_knee: [0.09, 0, 0.52] } },
  shank_l: { parent: 'thigh_l', joint: [0.09, 0, 0.52], points: { l_ankle: [0.09, 0, 0.08] } },
  foot_l: { parent: 'shank_l', joint: [0.09, 0, 0.08], points: { l_heel: [0.09, -0.05, 0.02], l_toe: [0.1, 0.17, 0.02], l_foot_lat: [0.135, 0.12, 0.02], l_foot_med: [0.065, 0.12, 0.02] } },
  thigh_r: { parent: 'pelvis', joint: [-0.09, 0, 0.95], points: { r_knee: [-0.09, 0, 0.52] } },
  shank_r: { parent: 'thigh_r', joint: [-0.09, 0, 0.52], points: { r_ankle: [-0.09, 0, 0.08] } },
  foot_r: { parent: 'shank_r', joint: [-0.09, 0, 0.08], points: { r_heel: [-0.09, -0.05, 0.02], r_toe: [-0.1, 0.17, 0.02], r_foot_lat: [-0.135, 0.12, 0.02], r_foot_med: [-0.065, 0.12, 0.02] } },
};
const ORDER = Object.keys(SEGS) as SegId[]; // parents are listed before children

export type Points = Record<string, Vec>;

export interface Posed {
  points: Points;
  /** Orientation of each segment in body coordinates (rows), and its joint centre. */
  frames: Record<string, { R: Mat; origin: Vec }>;
}

const AXIS_V: Record<AxisId, Vec> = { mediolateral: [1, 0, 0], anteroposterior: [0, 1, 0], longitudinal: [0, 0, 1] };

/** Local rotation of a segment from its DOFs (sagittal, then frontal, then transverse). */
function localRotation(seg: SegId, pose: Pose): Mat {
  let R = IDENTITY;
  for (const d of DOFS) {
    if (d.seg !== seg) continue;
    const a = pose.dof?.[d.id] ?? 0;
    if (a) R = mulMM(R, rotation(AXIS_V[d.axis], d.sign * a));
  }
  return R;
}

/** Positions of every named point for a pose. Extra rotation about any axis can be added with `extra`. */
export function posePoints(pose: Pose = {}, extra?: Partial<Record<SegId, Mat>>): Posed {
  const frames: Posed['frames'] = {};
  const points: Points = {};
  const yaw = pose.root?.yaw ?? 0, pitch = pose.root?.pitch ?? 0, roll = pose.root?.roll ?? 0, lift = pose.root?.lift ?? 0;
  // Roll: positive tips the body toward its left (a cartwheel to the left), about the anteroposterior axis.
  const rootR = mulMM(mulMM(rotation([0, 0, 1], -yaw), rotation([1, 0, 0], -pitch)), rotation([0, 1, 0], roll));
  for (const id of ORDER) {
    const s = SEGS[id];
    let R: Mat, origin: Vec;
    if (!s.parent) {
      R = rootR;
      origin = s.joint;
    } else {
      const p = frames[s.parent], ps = SEGS[s.parent];
      origin = add(p.origin, mulMV(p.R, sub(s.joint, ps.joint)));
      R = mulMM(p.R, localRotation(id, pose));
    }
    if (extra?.[id]) R = mulMM(R, extra[id]!);
    frames[id] = { R, origin };
    for (const [name, rest] of Object.entries(s.points)) points[name] = add(origin, mulMV(R, sub(rest, s.joint)));
  }
  // Put the lowest point on the ground (plus `lift`), so bent knees lower the body as in a squat, and keep
  // the anchor point (if any) where it stands at rest.
  const dz = 0.02 + lift - Math.min(...Object.values(points).map((p) => p[2]));
  let dx = 0, dy = 0;
  if (pose.anchor && points[pose.anchor]) {
    const rest = restPoint(pose.anchor);
    dx = rest[0] - points[pose.anchor][0];
    dy = rest[1] - points[pose.anchor][1];
  }
  if (Math.abs(dz) + Math.abs(dx) + Math.abs(dy) > 1e-12) {
    const d: Vec = [dx, dy, dz];
    for (const k of Object.keys(points)) points[k] = add(points[k], d);
    for (const f of Object.values(frames)) f.origin = add(f.origin, d);
  }
  return { points, frames };
}

const restCache: Points = {};
function restPoint(name: string): Vec {
  if (!restCache[name]) Object.assign(restCache, posePoints().points);
  return restCache[name];
}

/** Joint centre (the pivot) of each DOF's joint, by joint and side, in the given pose. */
export function jointCentre(posed: Posed, d: DofDef): Vec {
  return posed.frames[d.seg].origin;
}

/** Bones drawn for the dummy: point name pairs, with a thickness (m). */
export const BONES: [string, string, number][] = [
  ['mid_hip', 'mid_shoulder', 0.12], ['l_hip', 'r_hip', 0.07], ['l_shoulder', 'r_shoulder', 0.07], ['mid_shoulder', 'neck', 0.05],
  ['l_shoulder', 'l_elbow', 0.055], ['l_elbow', 'l_wrist', 0.045], ['l_wrist', 'l_index', 0.035],
  ['r_shoulder', 'r_elbow', 0.055], ['r_elbow', 'r_wrist', 0.045], ['r_wrist', 'r_index', 0.035],
  ['l_hip', 'l_knee', 0.075], ['l_knee', 'l_ankle', 0.06], ['l_heel', 'l_toe', 0.04], ['l_ankle', 'l_heel', 0.04], ['l_foot_med', 'l_foot_lat', 0.035],
  ['r_hip', 'r_knee', 0.075], ['r_knee', 'r_ankle', 0.06], ['r_heel', 'r_toe', 0.04], ['r_ankle', 'r_heel', 0.04], ['r_foot_med', 'r_foot_lat', 0.035],
];

/** Points that carry a visible marker dot, like a crash-test dummy's targets. */
export const MARKERS = ['l_shoulder', 'r_shoulder', 'l_elbow', 'r_elbow', 'l_wrist', 'r_wrist', 'l_hip', 'r_hip', 'l_knee', 'r_knee', 'l_ankle', 'r_ankle', 'neck', 'mid_hip'];

/** Where the pin goes for each joint: the joint centre point name. */
export const JOINT_POINT: Record<JointId, (side: Side | null) => string> = {
  trunk: () => 'mid_hip', neck: () => 'neck', shoulder: (s) => `${s}_shoulder`, elbow: (s) => `${s}_elbow`,
  wrist: (s) => `${s}_wrist`, hip: (s) => `${s}_hip`, knee: (s) => `${s}_knee`, ankle: (s) => `${s}_ankle`,
};

/** The axis of a DOF in body coordinates for a given pose (it moves with the parent segment). */
export function dofAxis(posed: Posed, d: DofDef): Vec {
  const parent = SEGS[d.seg].parent;
  const R = parent ? posed.frames[parent].R : IDENTITY;
  return mulMV(R, AXIS_V[d.axis]);
}
