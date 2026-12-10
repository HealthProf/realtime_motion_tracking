// One "show me a movement in this plane" attempt with the camera: get into position (guided mode),
// count down, record about four seconds, then judge the movement where the camera can see it reliably.
import { estimateYaw, OrientationGate, type OrientationTarget } from '../algo/orientation';
import { classifyPlane, type PlaneResult, type SegmentId } from '../algo/planeClassify';
import { AXIS_OF, type PlaneId, type Pose } from '../body/skeleton';
import { AXIS_LABEL, PLANE_LABEL } from '../body/motions';
import type { View } from '../body/project';
import type { PoseFrame } from '../../types';
import { beep } from '../../ui/sound';

export interface PlaneMovement {
  id: string;
  label: string;
  plane: PlaneId;
  /** For the demo body. */
  dof: string;
  peak: number;
  base?: Record<string, number>;
  /** Body parts the camera must see. */
  inView: string;
  segments?: SegmentId[];
}

/** Movements the camera can check, by plane. Transverse movements are self-confirmed (see methods). */
export const PLANE_MOVEMENTS: PlaneMovement[] = [
  { id: 'sh-abd', label: 'Raise one arm out to the side and back down (shoulder abduction and adduction)', plane: 'frontal', dof: 'shoulder_abd_l', peak: 120, inView: 'head to hips, arms included' },
  { id: 'hip-abd', label: 'Lift one leg out to the side and back (hip abduction and adduction); hold a chair if you like', plane: 'frontal', dof: 'hip_abd_l', peak: 35, inView: 'your whole body' },
  { id: 'trunk-lat', label: 'Bend your trunk to one side and back up (lateral flexion)', plane: 'frontal', dof: 'trunk_lat', peak: 35, inView: 'head to knees' },
  { id: 'neck-tilt', label: 'Tilt your head toward one shoulder and back (neck lateral tilt)', plane: 'frontal', dof: 'neck_lat', peak: 40, inView: 'head and shoulders', segments: ['head'] },
  { id: 'sh-flex', label: 'Raise one arm forward and up, then back down (shoulder flexion and extension)', plane: 'sagittal', dof: 'shoulder_flex_l', peak: 130, inView: 'head to hips, the near arm included' },
  { id: 'elbow', label: 'Bend and straighten one elbow (elbow flexion and extension)', plane: 'sagittal', dof: 'elbow_flex_l', peak: 120, inView: 'shoulder to hand' },
  { id: 'hip-flex', label: 'Lift one knee up in front and lower it (hip flexion and extension); hold a chair if you like', plane: 'sagittal', dof: 'hip_flex_l', peak: 80, base: { knee_flex_l: 0 }, inView: 'your whole body' },
  { id: 'knee', label: 'Bend one knee, heel toward your seat, and straighten it (knee flexion and extension)', plane: 'sagittal', dof: 'knee_flex_l', peak: 90, inView: 'hips to feet' },
  { id: 'trunk-flex', label: 'Bend forward at the waist and stand back up (trunk flexion and extension)', plane: 'sagittal', dof: 'trunk_flex', peak: 60, inView: 'head to knees' },
  { id: 'trunk-rot', label: 'Twist your trunk to one side and back (trunk rotation)', plane: 'transverse', dof: 'trunk_rot', peak: 40, inView: 'head to hips' },
  { id: 'neck-rot', label: 'Turn your head to look over one shoulder and back (neck rotation)', plane: 'transverse', dof: 'neck_rot', peak: 60, inView: 'head and shoulders' },
  { id: 'hip-rot', label: 'Turn one foot and knee in and out with the leg straight (hip internal and external rotation)', plane: 'transverse', dof: 'hip_rot_l', peak: 35, inView: 'hips to feet' },
];

/** Where the camera must look from to see each plane straight on. */
export const FACE_FOR: Record<PlaneId, OrientationTarget | null> = { frontal: 'front', sagittal: 'side', transverse: null };
export const HOW_TO_STAND: Record<PlaneId, string> = {
  frontal: 'Face the camera squarely (or turn your back to it). The camera then looks along your anteroposterior axis, so frontal plane movements sweep across the picture.',
  sagittal: 'Turn so one side of your body faces the camera. The camera then looks along your mediolateral axis, so sagittal plane movements sweep across the picture.',
  transverse: 'The camera would have to look down from above (along your longitudinal axis) to see transverse plane movements well, so these are not checked by the camera. Do the movement and mark it done.',
};

export const planeAndAxis = (p: PlaneId) => `${PLANE_LABEL[p]}, ${AXIS_LABEL[AXIS_OF[p]].toLowerCase()}`;

export type Phase = 'idle' | 'orient' | 'ready' | 'record' | 'done';

export interface RunnerEvents {
  phase(p: Phase, text: string): void;
  result(r: PlaneResult): void;
}

export const TIMES = { readySec: 2.5, recordSec: 4.5 };

/** Drives one attempt from pose frames. `target` null = no orientation guidance (free mode). */
export class PlaneAttempt {
  phase: Phase = 'idle';
  private gate: OrientationGate | null;
  private t0 = 0;
  private frames: PoseFrame[] = [];
  private lastCount = -1;
  /** Demo body: when the recording started (sim seconds), so the demo moves at the right moment. */
  goAt = -1;

  constructor(target: OrientationTarget | null, private ev: RunnerEvents, private mirrored: () => boolean) {
    this.gate = target ? new OrientationGate(target) : null;
  }

  begin(): void {
    this.phase = this.gate ? 'orient' : 'ready';
    this.t0 = NaN; this.frames = []; this.lastCount = -1; this.goAt = -1;
    this.gate?.reset();
    this.ev.phase(this.phase, this.gate ? 'Get into position.' : 'Get ready…');
  }

  cancel(): void { this.phase = 'idle'; }

  frame(f: PoseFrame): void {
    if (this.phase === 'idle' || this.phase === 'done') return;
    const yaw = estimateYaw(f.lm, f.world, this.mirrored()).yaw;
    if (this.phase === 'orient') {
      const ok = this.gate!.update(f.t, yaw);
      this.ev.phase('orient', this.gate!.hint(yaw));
      if (ok) { this.phase = 'ready'; this.t0 = f.t; this.lastCount = -1; }
      return;
    }
    if (this.phase === 'ready') {
      if (!Number.isFinite(this.t0)) this.t0 = f.t;
      if (this.gate && !this.gate.update(f.t, yaw)) { this.phase = 'orient'; this.ev.phase('orient', this.gate.hint(yaw)); return; }
      const left = Math.ceil(TIMES.readySec - (f.t - this.t0));
      if (left !== this.lastCount) { this.lastCount = left; if (left > 0) { beep(660, 80); this.ev.phase('ready', `Hold still… ${left}`); } }
      if (f.t - this.t0 >= TIMES.readySec) {
        this.phase = 'record'; this.t0 = f.t; this.goAt = f.t; this.frames = [];
        beep(990, 150);
        this.ev.phase('record', 'Go! Do the movement once, slowly, and come back to the start.');
      }
      return;
    }
    // record
    this.frames.push(f);
    if (f.t - this.t0 >= TIMES.recordSec) {
      this.phase = 'done';
      beep(520, 150);
      this.ev.phase('done', 'Checking…');
      this.ev.result(classifyPlane(this.frames, this.mirrored()));
    }
  }
}

/** Demo body: turn to face the camera as asked, then do the movement when the recording starts. */
export function planeSim(getMove: () => PlaneMovement | null, getAttempt: () => PlaneAttempt | null, face: () => OrientationTarget | 'auto' | null) {
  let yaw = 35;
  return (t: number): { pose: Pose; view: View } => {
    const m = getMove(), a = getAttempt();
    const want = face();
    const target = want === 'front' ? 0 : want === 'side' ? 90 : want === 'auto' && m ? (m.plane === 'sagittal' ? 90 : 0) : yaw;
    yaw += Math.max(-1.5, Math.min(1.5, target - yaw));
    let s = 0;
    if (m && a && a.goAt >= 0) {
      const u = (t - a.goAt - 0.4) / 3;
      s = u > 0 && u < 1 ? 0.5 - 0.5 * Math.cos(2 * Math.PI * u) : 0;
    }
    const dof: Record<string, number> = { ...(m?.base ?? {}) };
    if (m) dof[m.dof] = m.peak * s;
    return { pose: { dof, anchor: 'r_heel' }, view: { yaw, pitch: 0 } };
  };
}
