// Centre of mass sandbox: a dummy (not a real person) holds a barbell. Move the bar forward and add load,
// watch the centre of mass (COM) and its line of gravity move relative to the base of support, then lean
// to bring it back. Segment masses: de Leva (1996), as in the Motion Lab.
import type { ActivityModule, Ctx } from '../activity';
import { centreOfMass } from '../../analysis/com';
import { LANDMARK_NAMES } from '../../pose/landmarks';
import type { Lm } from '../../types';
import { posePoints, type Pose, type Posed } from '../body/skeleton';
import type { Vec } from '../body/vec';
import { createDummy } from '../dummy/controller';
import { button, h, radios, say } from '../ui';

export interface ComState { arm: number; barKg: number; lean: number; bodyKg: number }

/** The pose for a state: arms raised forward by `arm` degrees, whole body tipped back by `lean` with feet flat. */
export function comPose(s: ComState): Pose {
  return {
    dof: { shoulder_flex_l: s.arm, shoulder_flex_r: s.arm, ankle_df_l: -s.lean, ankle_df_r: -s.lean },
    root: { pitch: -s.lean },
    anchor: 'l_heel',
  };
}

/** Whole-body + bar centre of mass and the base of support, along the anteroposterior axis (m). */
export function comNumbers(posed: Posed, s: ComState) {
  const P = posed.points;
  const lm: Lm[] = LANDMARK_NAMES.map((n) => ({ x: P[n][1], y: -P[n][2], z: P[n][0], v: 1 }));
  const body = centreOfMass(lm, 'average', 0.5)!.com;
  const bar: Vec = [0, (P.l_wrist[1] + P.r_wrist[1]) / 2, (P.l_wrist[2] + P.r_wrist[2]) / 2];
  const M = s.bodyKg + s.barKg;
  const comAp = (body.x * s.bodyKg + bar[1] * s.barKg) / M, comUp = (-body.y * s.bodyKg + bar[2] * s.barKg) / M;
  const feet = ['l_heel', 'r_heel', 'l_toe', 'r_toe'].map((n) => P[n][1]);
  const back = Math.min(...feet), front = Math.max(...feet);
  return { comAp, comUp, bar, back, front, inside: comAp >= back && comAp <= front, margin: Math.min(comAp - back, front - comAp) };
}

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const s: ComState = { arm: 0, barKg: 30, lean: 0, bodyKg: 70 };
    const posed = () => posePoints(comPose(s));
    const dv = createDummy({
      label: 'A dummy holding a barbell, with its centre of mass and base of support marked',
      view: { yaw: 90, pitch: 0 },
      build: () => {
        const p = posed(), n = comNumbers(p, s);
        const bw = 0.9;
        return {
          posed: p, view: dv.view, span: 2.4,
          props: [{ a: [-bw, n.bar[1], n.bar[2]], b: [bw, n.bar[1], n.bar[2]], width: 0.03, color: '#9fb0c8' }, { a: [-bw, n.bar[1], n.bar[2]], b: [-bw + 0.04, n.bar[1], n.bar[2]], width: 0.08 + s.barKg / 400, color: '#3b528b' }, { a: [bw - 0.04, n.bar[1], n.bar[2]], b: [bw, n.bar[1], n.bar[2]], width: 0.08 + s.barKg / 400, color: '#3b528b' }],
          marks: [{ at: [0, n.comAp, n.comUp], label: 'COM', color: '#fde725', r: 9 }],
          arrows: [{ from: [0, n.comAp, n.comUp], to: [0, n.comAp, 0.02], color: '#fde725', label: '', width: 2 },
            { from: [0.25, n.back, 0.005], to: [0.25, n.front, 0.005], color: n.inside ? '#5ec962' : '#b4a7d6', label: 'base', width: 5 }],
        };
      },
    });
    ctx.onCleanup(() => dv.destroy());
    const readout = h('p', { 'aria-live': 'polite' });
    const update = () => {
      dv.redraw();
      const n = comNumbers(posed(), s);
      readout.textContent = n.inside
        ? `The line of gravity falls inside the base of support, ${(n.margin * 100).toFixed(0)} cm from the nearest edge: balanced.`
        : `The line of gravity falls ${(-n.margin * 100).toFixed(0)} cm ${n.comAp > n.front ? 'in front of the toes' : 'behind the heels'}: the dummy would tip ${n.comAp > n.front ? 'forward' : 'backward'}.`;
    };
    const slider = (id: string, label: string, min: number, max: number, val: number, set: (v: number) => void, unit: string) => {
      const el = h('input', { type: 'range', id, min, max, step: 1, value: val });
      const out = h('output', { for: id }, `${val}${unit}`);
      el.addEventListener('input', () => { set(Number(el.value)); out.textContent = `${el.value}${unit}`; update(); });
      return h('div', { class: 'field' }, h('label', { for: id }, label, ': ', out), el);
    };
    const q = radios('com-q', 'Where does the line of gravity fall?', ['Still over the feet', 'In front of the toes', 'Behind the heels']);
    const fb = h('div', {});
    let predicted = false;
    ctx.root.append(h('div', { class: 'two-col' }, dv.el,
      h('div', {},
        slider('com-arm', 'Bar out in front (shoulder flexion)', 0, 90, 0, (v) => { s.arm = v; }, '°'),
        slider('com-kg', 'Bar mass', 0, 60, 30, (v) => { s.barKg = v; }, ' kg'),
        slider('com-lean', 'Lean back from the ankles', 0, 15, 0, (v) => { s.lean = v; }, '°'),
        readout,
        h('div', { class: 'card' },
          h('h3', {}, 'Predict'),
          h('p', {}, 'The dummy holds a 30 kg bar straight out in front (arms at 90°) and stands straight. (A dummy can hold this; a person could not for long.)'),
          q.el,
          h('div', { class: 'row' }, button('Check my prediction', () => {
            if (q.value() < 0) return say(fb, 'info', 'Choose an answer.');
            const n = comNumbers(posePoints(comPose({ ...s, arm: 90, barKg: 30, lean: 0 })), { ...s, arm: 90, barKg: 30, lean: 0 });
            const truth = n.inside ? 0 : n.comAp > n.front ? 1 : 2;
            predicted = true;
            say(fb, q.value() === truth ? 'pass' : 'info', `${['Still over the feet', 'In front of the toes', 'Behind the heels'][truth]}: the combined centre of mass of the body and bar moves forward toward the bar (${(n.comAp * 100).toFixed(0)} cm in front of the heels, toes at ${(n.front * 100).toFixed(0)} cm). Now set the sliders to 90° and 30 kg and lean back until the dummy is balanced with the COM over the middle of the feet.`);
          }, 'primary'),
          button('Check my balance', () => {
            if (!predicted) return say(fb, 'info', 'Make and check your prediction first.');
            const n = comNumbers(posed(), s);
            if (s.arm >= 80 && s.barKg >= 30 && n.inside && n.margin >= 0.04) {
              say(fb, 'pass', `Balanced with the bar out front: leaning back ${s.lean}° moves the body's mass behind the feet to offset the bar. This is why lifters shift their hips or lean when a load moves away from the body.`);
              ctx.complete('auto', `balanced ${s.barKg} kg at ${s.arm}° by leaning ${s.lean}°`);
            } else say(fb, 'fail', 'Set the bar to at least 80° and 30 kg, then lean until the COM is at least 4 cm inside the base of support.');
          })), fb))));
    update();
  },
};
export default mod;
