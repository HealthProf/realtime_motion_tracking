import { describe, expect, it } from 'vitest';
import { bodyFrame, facingPlane } from '../../src/analysis/bodyFrame';
import { CLIPS, clipPose, MOVEMENT_TABLE, CLIP_BY_ID } from '../../src/classroom/body/motions';
import { cameraBasis, toCamera, toPoseFrame } from '../../src/classroom/body/project';
import { AXIS_OF, AXIS_VEC, DOFS, dofAxis, posePoints } from '../../src/classroom/body/skeleton';
import { len, lineAngle, sub } from '../../src/classroom/body/vec';

const P = (dof: Record<string, number>) => posePoints({ dof }).points;
const rest = posePoints().points;

describe('dummy body model', () => {
  it('keeps segment lengths in every pose', () => {
    const a = P({ shoulder_flex_l: 70, shoulder_abd_l: 40, elbow_flex_l: 90, hip_flex_r: 60, knee_flex_r: 80 });
    for (const [p, q] of [['l_shoulder', 'l_elbow'], ['l_elbow', 'l_wrist'], ['r_hip', 'r_knee'], ['r_knee', 'r_ankle']]) {
      expect(len(sub(a[p], a[q]))).toBeCloseTo(len(sub(rest[p], rest[q])), 9);
    }
  });

  it('moves each limb the way its movement is named', () => {
    // [ml (toward the left), ap (forward), up]
    expect(P({ shoulder_flex_l: 90 }).l_elbow[1]).toBeGreaterThan(0.25); // forward
    expect(P({ shoulder_abd_l: 90 }).l_elbow[0]).toBeGreaterThan(0.4); // out to the left
    expect(P({ shoulder_abd_r: 90 }).r_elbow[0]).toBeLessThan(-0.4); // out to the right
    expect(P({ elbow_flex_l: 90 }).l_wrist[1]).toBeGreaterThan(0.2);
    expect(P({ hip_flex_l: 90 }).l_knee[1]).toBeGreaterThan(0.3);
    expect(P({ hip_abd_l: 30 }).l_ankle[0]).toBeGreaterThan(rest.l_ankle[0] + 0.15);
    expect(P({ hip_abd_r: 30 }).r_ankle[0]).toBeLessThan(rest.r_ankle[0] - 0.15);
    const kf = P({ knee_flex_l: 90 });
    expect(kf.l_ankle[1]).toBeLessThan(-0.3); // shank swings backward
    expect(P({ ankle_df_l: 20 }).l_toe[2]).toBeGreaterThan(rest.l_toe[2]);
    expect(P({ trunk_flex: 45 }).mid_shoulder[1]).toBeGreaterThan(0.2);
    expect(P({ trunk_lat: 20 }).mid_shoulder[0]).toBeGreaterThan(0.1);
    expect(P({ neck_flex: 40 }).nose[2]).toBeLessThan(rest.nose[2]);
    // Hip internal rotation of the left leg turns the toes toward the midline (to the right).
    const ir = P({ hip_rot_l: 30 });
    expect(ir.l_toe[0] - ir.l_heel[0]).toBeLessThan(rest.l_toe[0] - rest.l_heel[0] - 0.05);
    // Inversion of the left foot lifts its medial border (the sole faces the midline).
    const inv = P({ ankle_inv_l: 25 });
    expect(inv.l_foot_med[2]).toBeGreaterThan(inv.l_foot_lat[2]);
  });

  it('turns about the axis paired with each movement plane', () => {
    const posed = posePoints();
    for (const d of DOFS) expect(lineAngle(dofAxis(posed, d), AXIS_VEC[AXIS_OF[d.plane]])).toBeLessThan(1e-6);
  });

  it('keeps the feet on the ground in a squat', () => {
    const sq = P({ hip_flex_l: 90, hip_flex_r: 90, knee_flex_l: 90, knee_flex_r: 90, ankle_df_l: 10, ankle_df_r: 10, trunk_flex: 30 });
    expect(Math.min(sq.l_heel[2], sq.l_toe[2])).toBeCloseTo(0.02, 2);
    expect(sq.mid_hip[2]).toBeLessThan(0.75);
  });
});

describe('camera views of the dummy', () => {
  it('a front view puts the subject\'s left on the right of the picture', () => {
    const b = cameraBasis({ yaw: 0, pitch: 0 });
    expect(toCamera(rest.l_shoulder, b)[0]).toBeGreaterThan(toCamera(rest.r_shoulder, b)[0]);
    expect(toCamera(rest.nose, b)[2]).toBeLessThan(toCamera(rest.mid_hip, b)[2]); // the face is nearer
    expect(toCamera(rest.nose, b)[1]).toBeLessThan(toCamera(rest.mid_hip, b)[1]); // head above
  });

  it('synthetic frames give the lab\'s body frame the right facing plane, mirrored or not', () => {
    for (const mirror of [false, true]) {
      const front = toPoseFrame(rest, { yaw: 0, pitch: 0 }, 0, { mirror });
      expect(facingPlane(bodyFrame(front.world, mirror, 'heading')!).plane).toBe('frontal');
      const side = toPoseFrame(rest, { yaw: 90, pitch: 0 }, 0, { mirror });
      expect(facingPlane(bodyFrame(side.world, mirror, 'heading')!).plane).toBe('sagittal');
      // The front of the body points at the camera (negative z) in a front view.
      expect(bodyFrame(front.world, mirror, 'heading')!.ap.z).toBeLessThan(-0.9);
    }
  });

  it('keeps the figure in the picture with arms overhead', () => {
    const f = toPoseFrame(P({ shoulder_flex_l: 180, shoulder_flex_r: 180 }), { yaw: 0, pitch: 0 }, 0);
    for (const p of f.lm!) { expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(f.h); }
  });
});

describe('movement clips', () => {
  it('cover the ten movements of the in-class table with the course\'s plane and axis names', () => {
    const answers = MOVEMENT_TABLE.map((m) => [m.n, CLIP_BY_ID[m.clip].plane, CLIP_BY_ID[m.clip].axis]);
    expect(answers).toEqual([
      [1, 'sagittal', 'mediolateral'], [2, 'sagittal', 'mediolateral'], [3, 'frontal', 'anteroposterior'],
      [4, 'sagittal', 'mediolateral'], [5, 'frontal', 'anteroposterior'], [6, 'frontal', 'anteroposterior'],
      [7, 'transverse', 'longitudinal'], [8, 'sagittal', 'mediolateral'], [9, 'frontal', 'anteroposterior'],
      [10, 'sagittal', 'mediolateral'],
    ]);
  });

  it('every clip moves', () => {
    for (const c of CLIPS) {
      const a = posePoints(clipPose(c, 0)).points, b = posePoints(clipPose(c, c.period * 0.4)).points;
      const moved = Math.max(...Object.keys(a).map((k) => len(sub(a[k], b[k]))));
      expect(moved, c.id).toBeGreaterThan(0.02);
    }
  });
});
