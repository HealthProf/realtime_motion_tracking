import { describe, expect, it } from 'vitest';
import { classifyChain } from '../../src/classroom/algo/chain';
import { fppa, pelvicDrop, pelvisTilt, summariseFrontal } from '../../src/classroom/algo/frontal';
import { classFromOrder, classFromPositions, leverNumbers } from '../../src/classroom/algo/lever';
import { BICEPS_PEAK_ARM_M, curlStatics, MIN_MUSCLE_ARM_M, muscleMomentArm } from '../../src/classroom/algo/momentArm';
import { classifyPath, fitCircle } from '../../src/classroom/algo/path';
import { gravityTendency, labelActions, type Action } from '../../src/classroom/algo/phases';
import { hashSeed, mulberry32, sample, shuffle } from '../../src/classroom/algo/seededRandom';
import { toPoseFrame, type View } from '../../src/classroom/body/project';
import { posePoints, type Pose } from '../../src/classroom/body/skeleton';
import { L } from '../../src/pose/landmarks';
import type { Lm, PoseFrame } from '../../src/types';

const blank = (): Lm[] => Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, v: 0.99 }));

describe('seeded random', () => {
  it('repeats exactly for one seed and differs for another', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    expect(shuffle(items, mulberry32(42))).toEqual(shuffle(items, mulberry32(42)));
    expect(shuffle(items, mulberry32(42))).not.toEqual(shuffle(items, mulberry32(43)));
    expect(shuffle(items, mulberry32(1)).slice().sort((a, b) => a - b)).toEqual(items);
    expect(new Set(sample(items, 5, mulberry32(3))).size).toBe(5);
    expect(hashSeed('week-3')).toBe(hashSeed('week-3'));
    expect(hashSeed('week-3')).not.toBe(hashSeed('week-4'));
  });
});

describe('levers', () => {
  it('names the class by what is in the middle', () => {
    expect(classFromOrder(['M', 'F', 'R'])).toBe(1);
    expect(classFromOrder(['F', 'R', 'M'])).toBe(2);
    expect(classFromOrder(['F', 'M', 'R'])).toBe(3);
    expect(classFromOrder(['R', 'M', 'F'])).toBe(3);
    expect(classFromOrder(['F', 'F', 'R'])).toBeNull();
    expect(classFromPositions({ F: 0, M: 0.04, R: 0.35 })).toBe(3);
    expect(classFromPositions({ F: 0.2, M: 0, R: 0.3 })).toBe(1);
    expect(classFromPositions({ F: 0, M: 0.2, R: 0.2 })).toBeNull();
  });
  it('mechanical advantage favours force in class 2 and speed in class 3', () => {
    expect(leverNumbers({ F: 0, R: 0.1, M: 0.2 }).mechanicalAdvantage).toBeCloseTo(2, 9);
    expect(leverNumbers({ F: 0, M: 0.05, R: 0.35 }).mechanicalAdvantage).toBeLessThan(1);
    expect(leverNumbers({ F: 0, M: 0.05, R: 0.35 }).forcePerUnitResistance).toBeCloseTo(7, 9);
  });
});

describe('elbow moment arms', () => {
  it('the biceps moment arm peaks at b, near 100 deg of flexion, and never drops below the floor', () => {
    const a = 0.32;
    let best = 0, at = 0;
    for (let inc = 30; inc <= 180; inc += 1) { const r = muscleMomentArm(inc, a); if (r > best) { best = r; at = inc; } }
    expect(best).toBeCloseTo(BICEPS_PEAK_ARM_M, 3);
    expect(180 - at).toBeGreaterThan(90);
    expect(180 - at).toBeLessThan(105);
    expect(muscleMomentArm(180, a)).toBe(MIN_MUSCLE_ARM_M);
  });
  it('the static curl needs most force with the forearm horizontal, and a muscle force many times the load', () => {
    const base = { heightM: 1.75, bodyMassKg: 75, loadKg: 5 };
    const horiz = curlStatics({ ...base, elbowDeg: 90, forearmBelowHorizDeg: 0 });
    const down = curlStatics({ ...base, elbowDeg: 150, forearmBelowHorizDeg: 60 });
    expect(horiz.resistanceTorqueNm).toBeGreaterThan(down.resistanceTorqueNm);
    // 5 kg at about 0.33 m: 16 N m plus the forearm; over a 4.7 cm arm that is roughly 400 N, about 8x the load.
    expect(horiz.loadArmM).toBeCloseTo(0.146 * 1.75 + 0.4 * 0.108 * 1.75, 6);
    expect(horiz.forceTimesLoad).toBeGreaterThan(6);
    expect(horiz.forceTimesLoad).toBeLessThan(12);
    expect(horiz.mechanicalAdvantage).toBeLessThan(0.2);
  });
});

describe('muscle action phases', () => {
  it('gravity tends to extend an elbow with the forearm out in front, either way the person faces', () => {
    expect(gravityTendency({ x: 0, y: -1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe('increase');
    expect(gravityTendency({ x: 0, y: -1 }, { x: 0, y: 0 }, { x: -1, y: 0.2 })).toBe('increase');
    // Upper arm forward and up, forearm hanging back down toward the body: gravity closes the angle.
    expect(gravityTendency({ x: 1, y: -0.2 }, { x: 0, y: 0 }, { x: 0.3, y: -1 })).toBe('decrease');
    expect(gravityTendency({ x: 0, y: -1 }, { x: 0, y: 0 }, { x: 0.05, y: 1 })).toBe('none');
  });
  it('labels a curl: up = concentric, hold = isometric, down = eccentric (>= 90 % right)', () => {
    const t: number[] = [], ang: number[] = [], truth: Action[] = [];
    const rand = mulberry32(5);
    for (let i = 0; i < 30 * 8; i++) {
      const s = i / 30;
      let a: number, act: Action;
      if (s < 1) { a = 170; act = 'isometric'; }
      else if (s < 3) { a = 170 - 120 * (0.5 - 0.5 * Math.cos((Math.PI * (s - 1)) / 2)); act = 'concentric'; }
      else if (s < 4) { a = 50; act = 'isometric'; }
      else if (s < 7) { a = 50 + 120 * (0.5 - 0.5 * Math.cos((Math.PI * (s - 4)) / 3)); act = 'eccentric'; }
      else { a = 170; act = 'isometric'; }
      t.push(s); ang.push(a + (rand() - 0.5) * 2); truth.push(act);
    }
    const got = labelActions(t, ang, 'increase');
    const right = got.filter((g, i) => g === truth[i]).length;
    expect(right / got.length).toBeGreaterThanOrEqual(0.9);
    // In a squat gravity flexes the knee: rising (angle increasing) is concentric.
    const sq = labelActions([0, 0.1, 0.2, 0.3, 0.4], [90, 100, 110, 120, 130], 'decrease');
    expect(sq[2]).toBe('concentric');
  });
});

describe('knee collapse and pelvic drop', () => {
  function legs(kneeShiftPx: number, mirror: boolean, leftHipDropPx = 0): Lm[] {
    // Front view, not mirrored: the subject's left is on the image right.
    const lm = blank(), s = mirror ? -1 : 1, cx = 640;
    const set = (n: keyof typeof L, x: number, y: number) => { lm[L[n]].x = cx + s * x; lm[L[n]].y = y; };
    set('l_hip', 50, 400 + leftHipDropPx); set('r_hip', -50, 400);
    set('l_knee', 50 - kneeShiftPx, 550); set('l_ankle', 50, 700);
    set('r_knee', -50, 550); set('r_ankle', -50, 700);
    return lm;
  }
  it('is 0 for a straight leg and positive when the knee moves toward the midline, mirrored or not', () => {
    for (const mirror of [false, true]) {
      expect(fppa(legs(0, mirror), 'l')).toBeCloseTo(0, 6);
      const valgus = fppa(legs(30, mirror), 'l'), varus = fppa(legs(-30, mirror), 'l');
      expect(valgus).toBeCloseTo(2 * Math.atan(30 / 150) * 180 / Math.PI, 6);
      expect(varus).toBeLessThan(0);
    }
  });
  it('measures pelvic drop on the lifted-leg side against standing', () => {
    const stand = legs(0, false), squat = legs(20, false, 15);
    expect(pelvisTilt(stand)).toBeCloseTo(0, 6);
    // Standing on the right leg, the left (lifted) side drops by about 8.5 deg.
    expect(pelvicDrop(pelvisTilt(squat), pelvisTilt(stand), 'r')).toBeCloseTo(Math.atan(15 / 100) * 180 / Math.PI, 6);
    const sum = summariseFrontal([stand, stand], [stand, legs(10, false), squat], 'l');
    expect(sum.baselineFppa).toBeCloseTo(0, 6);
    expect(sum.changeFppa).toBeGreaterThan(8);
    expect(sum.beyondError).toBe(true);
  });
});

describe('path of motion', () => {
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 40) => Array.from({ length: n }, (_, i) => { const a = a0 + ((a1 - a0) * i) / (n - 1); return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }; });
  it('fits a circle exactly', () => {
    const c = fitCircle(arc(10, -5, 3, 0, 2));
    expect(c!.cx).toBeCloseTo(10, 6); expect(c!.cy).toBeCloseTo(-5, 6); expect(c!.r).toBeCloseTo(3, 6);
  });
  it('tells linear, angular and curvilinear apart', () => {
    const rand = mulberry32(9), jit = (p: { x: number; y: number }) => ({ x: p.x + (rand() - 0.5) * 2, y: p.y + (rand() - 0.5) * 2 });
    const line = Array.from({ length: 40 }, (_, i) => jit({ x: 100 + 8 * i, y: 300 + 2 * i }));
    expect(classifyPath(line).shape).toBe('linear');
    const elbow = { x: 400, y: 300 };
    expect(classifyPath(arc(400, 300, 120, 0, 2).map(jit), [{ x: 0, y: 0 }, elbow]).shape).toBe('angular');
    expect(classifyPath(arc(400, 300, 120, 0, 2).map(jit), [{ x: 0, y: 0 }]).shape).toBe('curvilinear');
    const throwPath = Array.from({ length: 40 }, (_, i) => jit({ x: 100 + 10 * i, y: 500 - 12 * i + 0.4 * i * i }));
    expect(classifyPath(throwPath, [elbow]).shape).toBe('curvilinear');
    expect(classifyPath(line.slice(0, 4)).shape).toBe('tooSmall');
  });
});

describe('open or closed chain', () => {
  function rec(pose: (s: number) => Pose, view: View, mirror = false): PoseFrame[] {
    const out: PoseFrame[] = [], rand = mulberry32(2);
    for (let i = 0; i < 90; i++) {
      const s = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 89);
      out.push(toPoseFrame(posePoints(pose(s)).points, view, i / 30, { mirror, noisePx: 1.5, rand, imageOrigin: posePoints().points.mid_hip }));
    }
    return out;
  }
  const SIDE: View = { yaw: 90, pitch: 0 };
  it('a squat is closed (feet fixed) and a seated knee extension is open', () => {
    const squat = rec((s) => ({ dof: { hip_flex_l: 70 * s, hip_flex_r: 70 * s, knee_flex_l: 100 * s, knee_flex_r: 100 * s, ankle_df_l: 30 * s, ankle_df_r: 30 * s, trunk_flex: 25 * s }, anchor: 'l_heel' }), SIDE);
    const sq = classifyChain(squat, 'leg');
    expect(sq.verdict, JSON.stringify(sq)).toBe('closed');
    const seated = rec((s) => ({ dof: { hip_flex_l: 90, hip_flex_r: 90, knee_flex_l: 90 * (1 - s), knee_flex_r: 90 } }), SIDE);
    expect(classifyChain(seated, 'leg', 'l').verdict).toBe('open');
  });
  it('arm raises are open; a tiny wiggle is not a rep', () => {
    const raise = rec((s) => ({ dof: { shoulder_flex_l: 80 * s, elbow_flex_l: 90 * s } }), SIDE);
    expect(classifyChain(raise, 'arm', 'l').verdict).toBe('open');
    const wiggle = rec((s) => ({ dof: { elbow_flex_l: 10 * s } }), SIDE);
    expect(classifyChain(wiggle, 'arm', 'l').verdict).toBe('noRep');
  });
});
