import { describe, expect, it } from 'vitest';
import { estimateYaw, OrientationGate } from '../../src/classroom/algo/orientation';
import { classifyPlane, eig3sym } from '../../src/classroom/algo/planeClassify';
import { toPoseFrame, type View } from '../../src/classroom/body/project';
import { posePoints, type Pose } from '../../src/classroom/body/skeleton';
import type { PoseFrame } from '../../src/types';

/** Deterministic random numbers for repeatable noise. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A movement: hold still 0.5 s, go to the end position and back over 3 s, at 30 fps. */
function record(dof: string, peak: number, view: View, o: { mirror?: boolean; noiseZ?: number; noiseXY?: number; noisePx?: number; seed?: number; base?: Pose['dof'] } = {}): PoseFrame[] {
  const rand = rng(o.seed ?? 1), out: PoseFrame[] = [];
  for (let i = 0; i < 105; i++) {
    const t = i / 30, s = t < 0.5 ? 0 : 0.5 - 0.5 * Math.cos((2 * Math.PI * (t - 0.5)) / 3);
    const pts = posePoints({ dof: { ...o.base, [dof]: peak * s } }).points;
    out.push(toPoseFrame(pts, view, t, { mirror: o.mirror, noiseZ: o.noiseZ ?? 0, noiseXY: o.noiseXY ?? 0, noisePx: o.noisePx ?? 0, rand }));
  }
  return out;
}

const FRONT: View = { yaw: 0, pitch: 0 }, SIDE: View = { yaw: 90, pitch: 0 };

describe('facing the camera', () => {
  it('estimates the turn from front to side, mirrored or not', () => {
    for (const mirror of [false, true]) for (const yaw of [0, 15, 30, 45, 60, 75, 90]) {
      const f = toPoseFrame(posePoints().points, { yaw, pitch: 0 }, 0, { mirror });
      const e = estimateYaw(f.lm, f.world, mirror);
      expect(Math.abs(e.yaw - yaw), `yaw ${yaw}`).toBeLessThan(8);
    }
  });

  it('tells the face from the back in a front view', () => {
    for (const mirror of [false, true]) {
      const f = toPoseFrame(posePoints().points, FRONT, 0, { mirror });
      expect(estimateYaw(f.lm, f.world, mirror).facingCamera).toBe(true);
      const b = toPoseFrame(posePoints().points, { yaw: 180, pitch: 0 }, 0, { mirror });
      b.lm![0].v = 0.1; // the nose is hidden from behind
      expect(estimateYaw(b.lm, b.world, mirror).facingCamera).toBe(false);
    }
  });

  it('is never "in position" for both front and side, and never flickers on noise', () => {
    const rand = rng(7);
    for (const noiseZ of [0.02, 0.05, 0.1]) for (let yaw = 0; yaw <= 90; yaw += 5) {
      const front = new OrientationGate('front'), side = new OrientationGate('side');
      let inF = false, inS = false;
      for (let i = 0; i < 60; i++) {
        const f = toPoseFrame(posePoints().points, { yaw, pitch: 0 }, i / 30, { noiseZ, rand });
        const e = estimateYaw(f.lm, f.world, false);
        inF = front.update(i / 30, e.yaw); inS = side.update(i / 30, e.yaw);
      }
      expect(inF && inS).toBe(false);
      if (yaw <= 10) expect(inF, `front at ${yaw}`).toBe(true);
      if (yaw >= 80) expect(inS, `side at ${yaw}`).toBe(true);
    }
  });

  it('holds its state through small wobbles and leaves after a clear turn', () => {
    const g = new OrientationGate('front');
    let t = 0;
    for (; t < 1; t += 0.05) g.update(t, 10);
    expect(g.inPosition).toBe(true);
    for (let i = 0; i < 20; i++, t += 0.05) g.update(t, i % 2 ? 18 : 26);
    expect(g.inPosition).toBe(true);
    for (let i = 0; i < 4; i++, t += 0.05) g.update(t, 35);
    expect(g.inPosition).toBe(true); // 0.2 s is not enough
    for (let i = 0; i < 6; i++, t += 0.05) g.update(t, 35);
    expect(g.inPosition).toBe(false);
  });
});

describe('plane of a movement', () => {
  it('eig3sym finds the principal axes', () => {
    const { values, vectors } = eig3sym([[4, 1, 0], [1, 3, 0], [0, 0, 1]]);
    expect(values[2]).toBeCloseTo(1, 9);
    expect(Math.abs(vectors[2][2])).toBeCloseTo(1, 9);
    expect(values[0] + values[1]).toBeCloseTo(7, 9);
  });

  const cases: [string, number, View, string][] = [
    ['shoulder_abd_l', 120, FRONT, 'frontal'],
    ['hip_abd_r', 35, FRONT, 'frontal'],
    ['trunk_lat', 30, FRONT, 'frontal'],
    ['shoulder_flex_l', 150, SIDE, 'sagittal'],
    ['elbow_flex_l', 120, SIDE, 'sagittal'],
    ['hip_flex_l', 80, SIDE, 'sagittal'],
    ['knee_flex_l', 100, SIDE, 'sagittal'],
    ['trunk_flex', 60, SIDE, 'sagittal'],
  ];

  it('passes movements made in the plane facing the camera, with realistic noise, mirrored or not', () => {
    for (const [dof, peak, view, plane] of cases) for (const mirror of [false, true]) for (const seed of [1, 2, 3]) {
      const r = classifyPlane(record(dof, peak, view, { mirror, noiseZ: 0.06, noiseXY: 0.015, noisePx: 2, seed }), mirror);
      expect(r.verdict, `${dof} ${mirror} ${seed}: ${r.reason}`).toBe('pass');
      expect(r.plane).toBe(plane);
    }
  });

  it('names the moving joint', () => {
    expect(classifyPlane(record('elbow_flex_l', 120, SIDE), false).segment).toBe('forearm_l');
    expect(classifyPlane(record('shoulder_abd_l', 120, FRONT), false).segment).toBe('upperarm_l');
    expect(classifyPlane(record('knee_flex_l', 100, SIDE), false).segment).toBe('shank_l');
  });

  it('says "not yet" when the limb swings toward the camera (wrong plane for this view)', () => {
    const r = classifyPlane(record('shoulder_flex_l', 90, FRONT, { noiseZ: 0.05, noisePx: 2 }), false);
    expect(r.verdict).toBe('fail');
    expect(r.facing?.plane).toBe('frontal');
  });

  it('never fails a correct movement under noise (regression guard for false "not yet")', () => {
    let fails = 0;
    for (const [dof, peak, view] of cases) for (let seed = 10; seed < 20; seed++) {
      const r = classifyPlane(record(dof, peak, view, { noiseZ: 0.1, noiseXY: 0.03, noisePx: 4, seed }), seed % 2 === 0);
      if (r.verdict === 'fail') fails++;
    }
    expect(fails).toBe(0);
  });

  it('does not judge transverse-plane movements or turned-away views (falls back to the student)', () => {
    expect(classifyPlane(record('hip_rot_l', 40, FRONT, { noiseZ: 0.05 }), false).verdict).not.toBe('pass');
    expect(classifyPlane(record('shoulder_abd_l', 120, { yaw: 45, pitch: 0 }), false).verdict).toBe('unsure');
    expect(classifyPlane(record('shoulder_abd_l', 5, FRONT), false).verdict).toBe('unsure');
  });
});
