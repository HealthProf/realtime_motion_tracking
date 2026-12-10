// Pin the axis on the dummy. For each movement, the plane is drawn; the student chooses the joint it turns
// at and the direction of the axis pin, then presses "Try it": the limb turns about THEIR pin. A wrong pin
// visibly takes the limb out of the plane. Right = right joint and right axis direction.
import type { ActivityModule, Ctx } from '../activity';
import { AXIS_LABEL, CLIP_BY_ID, PLANE_LABEL, type Clip } from '../body/motions';
import { AXIS_VEC, DOF_BY_ID, JOINT_POINT, posePoints, dofAxis, type AxisId, type Pose } from '../body/skeleton';
import { mulMM, rotation, transpose, type Mat } from '../body/vec';
import { createDummy } from '../dummy/controller';
import { button, h, radios, say } from '../ui';

const DEFAULT_CLIPS = ['elbow-fe', 'shoulder-aa', 'knee-fe', 'hip-rot', 'neck-tilt', 'trunk-rot', 'cartwheel'];
const AXES: AxisId[] = ['mediolateral', 'anteroposterior', 'longitudinal'];
const AXIS_WORDS: Record<AxisId, string> = { mediolateral: 'Side to side', anteroposterior: 'Front to back', longitudinal: 'Head to toe' };

/** Joints the student can pin, with the segment that turns there and a name. */
const JOINTS: { point: string; seg: string; name: string }[] = [
  { point: 'neck', seg: 'head', name: 'Neck' },
  { point: 'l_shoulder', seg: 'upperarm_l', name: 'Left shoulder' },
  { point: 'l_elbow', seg: 'forearm_l', name: 'Left elbow' },
  { point: 'l_wrist', seg: 'hand_l', name: 'Left wrist' },
  { point: 'mid_hip', seg: 'trunk', name: 'Trunk (low back)' },
  { point: 'l_hip', seg: 'thigh_l', name: 'Left hip' },
  { point: 'l_knee', seg: 'shank_l', name: 'Left knee' },
  { point: 'l_ankle', seg: 'foot_l', name: 'Left ankle' },
  { point: 'body', seg: 'body', name: 'Whole body (centre)' },
];

/** The right joint point for a clip. */
function truth(c: Clip): { point: string; axis: AxisId } {
  if (c.pivotDof === 'body') return { point: 'body', axis: c.axis };
  const d = DOF_BY_ID[c.pivotDof];
  return { point: JOINT_POINT[d.joint](d.side), axis: d.axis };
}

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const ids = (Array.isArray(ctx.params.clips) ? (ctx.params.clips as string[]) : DEFAULT_CLIPS).filter((id) => CLIP_BY_ID[id]);
    let i = 0, firstTry = 0, tries = 0;
    let joint: string | null = null, axis: AxisId | null = null, spin = 0, spinning = false;
    let stopSpin: (() => void) | null = null;

    const clip = () => CLIP_BY_ID[ids[i]];
    const startPose = (): Pose => {
      const c = clip();
      // Start half way so the limb can turn both ways, except whole-body clips which start upright.
      if (c.pivotDof === 'body') return { dof: { ...(c.from.dof ?? {}) } };
      const d = DOF_BY_ID[c.pivotDof], a = c.from.dof?.[d.id] ?? 0, b = c.to.dof?.[d.id] ?? 0;
      return { dof: { ...(c.from.dof ?? {}), [d.id]: (a + b) / 2 } };
    };
    const centre = () => posePoints(startPose()).points.mid_hip;

    const dv = createDummy({
      label: 'The crash-test dummy with the plane of the movement drawn on it',
      view: { yaw: 30, pitch: 15 },
      targetNames: Object.fromEntries(JOINTS.map((j) => [j.point, j.name])),
      onPick: (name) => { if (spinning) return; joint = name === 'mid_shoulder' ? 'mid_hip' : name; jointSel.value = joint; update(); },
      build: () => {
        const c = clip(), base = startPose(), t = truth(c);
        const rest = posePoints(base);
        const pinPoint = joint === 'body' ? centre() : joint ? rest.points[joint] : null;
        let posed = rest;
        if (spinning && joint && axis) {
          if (joint === 'body') {
            // Whole body: turn the root about the chosen axis.
            const ang = spin;
            const root = axis === 'mediolateral' ? { pitch: ang } : axis === 'anteroposterior' ? { roll: ang } : { yaw: ang };
            posed = posePoints({ ...base, root: { ...root, lift: 0.05 } });
          } else {
            // Turn the segment about the pin as drawn (body coordinates): R' = Rot * R, so the extra
            // rotation in the segment's own frame is R^T Rot R.
            const seg = JOINTS.find((j) => j.point === joint)!.seg;
            const Rs = rest.frames[seg].R;
            const extra: Record<string, Mat> = { [seg]: mulMM(mulMM(transpose(Rs), rotation(AXIS_VEC[axis], spin)), Rs) };
            posed = posePoints(base, extra as Parameters<typeof posePoints>[1]);
          }
        }
        const d = c.pivotDof === 'body' ? null : DOF_BY_ID[c.pivotDof];
        const sheetAt = c.pivotDof === 'body' ? centre() : rest.points[t.point];
        const normal = d ? dofAxis(rest, d) : AXIS_VEC[c.axis];
        const right = joint === t.point && axis === t.axis;
        return {
          posed, view: dv.view,
          sheets: [{ plane: c.plane, centre: sheetAt, normal, size: c.pivotDof === 'body' ? 2.0 : 0.9, label: PLANE_LABEL[c.plane] }],
          targets: spinning ? [] : JOINTS.filter((j) => j.point !== 'body').map((j) => j.point),
          selected: joint,
          pin: pinPoint && axis ? { at: pinPoint, dir: AXIS_VEC[axis], tone: spinning ? (right ? 'right' : 'wrong') : 'neutral', length: joint === 'body' ? 0.9 : 0.45 } : null,
          span: c.pivotDof === 'body' ? 3 : 2.3,
          centre: c.pivotDof === 'body' ? [0, 0, 0.9] : undefined,
        };
      },
    });
    ctx.onCleanup(() => { stopSpin?.(); dv.destroy(); });

    const title = h('h3', {});
    const prompt = h('p', {});
    const jointSel = h('select', { id: 'pin-joint' }, h('option', { value: '' }, 'Choose a joint…'), JOINTS.map((j) => h('option', { value: j.point }, j.name)));
    jointSel.addEventListener('change', () => { joint = jointSel.value || null; update(); });
    const axisR = radios('pin-axis', 'Which way does the pin point?', AXES.map((a) => AXIS_WORDS[a]));
    axisR.el.addEventListener('change', () => { axis = AXES[axisR.value()] ?? null; update(); });
    const tryBtn = button('Try it: turn about my pin', () => tryIt(), 'primary');
    const fb = h('div', {});
    const nav = h('div', { class: 'row' });
    const counter = h('p', { class: 'muted' });

    function update() { dv.redraw(); tryBtn.disabled = !joint || !axis || spinning; }

    function load() {
      stopSpin?.(); spinning = false; joint = null; axis = null; spin = 0; tries = 0;
      jointSel.value = ''; axisR.set(-1);
      const c = clip();
      title.textContent = `${i + 1} of ${ids.length}: ${c.label}`;
      prompt.textContent = c.pivotDof === 'body'
        ? `This whole-body movement happens in the ${PLANE_LABEL[c.plane].toLowerCase()}. Put the pin through the middle of the body, pointing along the axis it turns about.`
        : `This movement happens in the ${PLANE_LABEL[c.plane].toLowerCase()} (drawn on the dummy). Click the joint it turns at (or choose it from the list), choose which way the pin points, then try it.`;
      fb.replaceChildren(); nav.replaceChildren();
      counter.textContent = `Right first time so far: ${firstTry} of ${i}.`;
      dv.setView(c.view);
      update();
    }

    function tryIt() {
      if (!joint || !axis) return;
      tries++;
      spinning = true; update();
      const c = clip(), t = truth(c), right = joint === t.point && axis === t.axis;
      const amp = c.pivotDof === 'body' ? 360 : 40;
      stopSpin = dv.animate((s) => {
        spin = c.pivotDof === 'body' ? (amp * s) / 3 : amp * Math.sin((2 * Math.PI * s) / 2.4);
        if (s > (c.pivotDof === 'body' ? 3 : 4.8)) { stopSpin?.(); spinning = false; spin = 0; update(); }
      });
      if (right) {
        if (tries === 1) firstTry++;
        say(fb, 'pass', `The ${c.pivotDof === 'body' ? 'body' : 'limb'} turns inside the ${PLANE_LABEL[c.plane].toLowerCase()}: it turns about the ${AXIS_LABEL[t.axis].toLowerCase()} at the ${JOINTS.find((j) => j.point === t.point)!.name.toLowerCase()}. The axis is perpendicular to the plane.`);
        ctx.announce('Correct.');
        nav.replaceChildren(i < ids.length - 1 ? button('Next movement →', () => { i++; load(); }, 'primary') : button('Finish', () => finish(), 'primary'));
      } else {
        const wrongJoint = joint !== t.point;
        const hint = wrongJoint
          ? 'Watch the dummy: that turned a different body part than the movement uses. Which joint does this movement turn at?'
          : `Right joint, but the limb leaves the ${PLANE_LABEL[c.plane].toLowerCase()} when it turns about that pin. The axis must be perpendicular to the plane.`;
        say(fb, 'fail', hint);
        ctx.announce('Not yet.');
      }
    }

    function finish() {
      ctx.complete('auto', `${firstTry} of ${ids.length} pins right first time`);
      say(fb, 'pass', `Finished: ${firstTry} of ${ids.length} right first time.`, 'Done');
      nav.replaceChildren(button('Start again', () => { i = 0; firstTry = 0; load(); }));
    }

    ctx.root.append(h('div', { class: 'two-col' },
      dv.el,
      h('div', {}, title, prompt,
        h('div', { class: 'field' }, h('label', { for: 'pin-joint' }, 'Joint'), jointSel),
        axisR.el, tryBtn, fb, nav, counter)));
    load();
  },
};
export default mod;
