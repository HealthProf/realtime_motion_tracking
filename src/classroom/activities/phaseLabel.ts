// Concentric, eccentric and isometric muscle actions, labelled live (Muscular Work deck).
//
// The working (agonist) group is the one that resists the external moment. With free weights and body
// weight that moment comes from gravity, so the app can work out the label from the joint angle and the
// direction of the distal segment (algo/phases.ts). With a band the pull can come from any direction, so
// band exercises are reasoned through and self-confirmed rather than labelled by camera.
import type { ActivityModule, Ctx } from '../activity';
import { ActionLabeller, angularVelocity, gravityTendency, type Action, type Tendency } from '../algo/phases';
import { includedAngle } from '../../kinematics/angles';
import { L } from '../../pose/landmarks';
import type { PoseFrame } from '../../types';
import { cameraPanel } from '../runtime/cameraPanel';
import type { Pose } from '../body/skeleton';
import type { View } from '../body/project';
import { button, h, radios, say } from '../ui';

type Exercise = 'curl' | 'squat';
interface ExerciseDef {
  label: string;
  joint: 'elbow' | 'knee';
  ids: (s: 'l' | 'r') => [number, number, number];
  inView: string;
  how: string;
  /** Which group works, by what gravity tends to do to the joint angle. */
  agonist: Record<'increase' | 'decrease', string>;
}

const EX: Record<Exercise, ExerciseDef> = {
  curl: {
    label: 'Dumbbell biceps curl (side-on)',
    joint: 'elbow',
    ids: (s) => [L[`${s}_shoulder`], L[`${s}_elbow`], L[`${s}_wrist`]],
    inView: 'your shoulder, elbow and hand, side-on to the camera',
    how: 'Hold a water bottle or a dumbbell. Curl up over about 2 seconds, hold with your forearm level for 2 seconds, then lower over about 3 seconds.',
    agonist: { increase: 'elbow flexors (biceps brachii, brachialis, brachioradialis)', decrease: 'elbow extensors (triceps brachii)' },
  },
  squat: {
    label: 'Bodyweight squat (side-on)',
    joint: 'knee',
    ids: (s) => [L[`${s}_hip`], L[`${s}_knee`], L[`${s}_ankle`]],
    inView: 'your whole body, side-on to the camera, feet included',
    how: 'Lower over about 3 seconds, hold the bottom (or a half squat) for 2 seconds, then stand up over about 2 seconds.',
    agonist: { increase: 'knee flexors (hamstrings)', decrease: 'knee extensors (quadriceps)' },
  },
};

const ACTION_TEXT: Record<Action, string> = {
  concentric: 'CONCENTRIC: the muscle shortens while it works',
  eccentric: 'ECCENTRIC: the muscle lengthens while it works',
  isometric: 'ISOMETRIC: the muscle works with no change in length',
};
const ACTION_COLOR: Record<Action, string> = { concentric: '#5ec962', eccentric: '#7fb3e0', isometric: '#fde725' };
/** Seconds of each action needed before the step counts as seen. */
const NEED_SEC = 0.6;

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    let ex: Exercise = 'curl';
    let running = false, simGo = -1;
    const ts: number[] = [], angles: number[] = [];
    // Both sides' angles over the last few seconds, to follow the limb that is actually moving.
    const hist = { l: [] as { t: number; a: number }[], r: [] as { t: number; a: number }[] };
    let side: 'l' | 'r' | null = null;
    const seen: Record<Action, number> = { concentric: 0, eccentric: 0, isometric: 0 };
    const labeller = new ActionLabeller();
    let lastT = NaN, current: Action | null = null, tendencyNow: Tendency = 'none';

    // 1. Predict first (checked).
    const q1 = radios('pl-q1', 'Lowering a dumbbell slowly in a curl: what are the elbow flexors doing?', ['Concentric', 'Eccentric', 'Isometric']);
    const q2 = radios('pl-q2', 'Going down into a squat: what are the quadriceps doing?', ['Concentric', 'Eccentric', 'Isometric']);
    const q3 = radios('pl-q3', 'Standing banded knee flexion (from the lever worksheet), band pulling the ankle forward: as you bring your heel up toward your buttock, the hamstrings are…', ['Concentric', 'Eccentric', 'Isometric']);
    const predictFb = h('div', {});
    let predicted = false;
    const checkBtn = button('Check my predictions', () => {
      const ans = [q1.value(), q2.value(), q3.value()];
      if (ans.some((a) => a < 0)) return say(predictFb, 'info', 'Answer all three first.');
      const right = [1, 1, 0];
      const n = ans.filter((a, i) => a === right[i]).length;
      const why = h('ul', {},
        h('li', {}, 'Curl, lowering: gravity pulls the forearm down and the flexors control it while they lengthen, so eccentric.'),
        h('li', {}, 'Squat, going down: gravity bends the knee and the quadriceps control it while they lengthen, so eccentric.'),
        h('li', {}, 'Banded knee flexion: the band tries to straighten the knee, the hamstrings pull against it and shorten, so concentric. Letting the heel back down slowly is eccentric.'));
      if (n === 3) { predicted = true; say(predictFb, 'pass', h('div', {}, '3 of 3. ', why)); maybeDone(); }
      else say(predictFb, 'fail', h('div', {}, `${n} of 3. A muscle works concentrically when it shortens against the resistance, and eccentrically when the resistance wins and it lengthens under control. `, why));
      ctx.announce(`${n} of 3 correct.`);
    }, 'primary');

    // 2. Move and watch the labels.
    const exSel = h('select', { id: 'pl-ex' }, (Object.keys(EX) as Exercise[]).map((k) => h('option', { value: k }, EX[k].label)));
    const how = h('p', {}, EX.curl.how);
    exSel.addEventListener('change', () => { ex = exSel.value as Exercise; how.textContent = EX[ex].how; resetLive(); });
    const live = h('p', { class: 'big-number', 'aria-live': 'polite' }, 'Start the camera, then press "Label my movement".');
    const working = h('p', {});
    const tally = h('ul', { class: 'tally' });
    const liveFb = h('div', {});
    let moved = false, method: 'auto' | 'demo' | 'self' | null = null;

    function resetLive() {
      hist.l.length = 0; hist.r.length = 0; side = null;
      ts.length = 0; angles.length = 0; labeller.reset(); current = null; lastT = NaN;
      (Object.keys(seen) as Action[]).forEach((k) => { seen[k] = 0; });
      showTally();
    }
    function showTally() {
      tally.replaceChildren(...(Object.keys(seen) as Action[]).map((k) => h('li', {}, seen[k] >= NEED_SEC ? '✓ ' : '○ ', `${k}: ${seen[k].toFixed(1)} s`)));
    }
    showTally();

    function onFrame(f: PoseFrame) {
      if (!running || !f.lm) return;
      const d = EX[ex];
      const vis = (s: 'l' | 'r') => Math.min(...d.ids(s).map((i) => f.lm![i].v));
      for (const s of ['l', 'r'] as const) {
        const [a0, a1, a2] = d.ids(s);
        hist[s].push({ t: f.t, a: vis(s) >= 0.5 ? includedAngle(f.lm[a0], f.lm[a1], f.lm[a2]) : NaN });
        while (hist[s].length && f.t - hist[s][0].t > 3) hist[s].shift();
      }
      const range = (s: 'l' | 'r') => { const v = hist[s].map((x) => x.a).filter(Number.isFinite); return v.length > 5 ? Math.max(...v) - Math.min(...v) : -1; };
      // Follow the side that moves more; switch only when the other clearly moves more (and start afresh).
      const want: 'l' | 'r' = range('l') >= range('r') ? 'l' : 'r';
      if (side === null) side = want;
      else if (want !== side && range(want) > 1.5 * range(side) + 5) { side = want; ts.length = 0; angles.length = 0; labeller.reset(); }
      if (vis(side) < 0.5) { live.textContent = `I can't see ${d.inView}.`; return; }
      const [pi, ji, di] = d.ids(side);
      const p = f.lm[pi], j = f.lm[ji], q = f.lm[di];
      ts.push(f.t); angles.push(includedAngle(p, j, q));
      // Keep about 0.5 s of history; the velocity is read near the newest sample.
      while (ts.length > 2 && f.t - ts[0] > 0.5) { ts.shift(); angles.shift(); }
      if (ts.length < 4) return;
      const w = angularVelocity(ts, angles);
      const omega = w[w.length - 2];
      if (simGo < 0) simGo = f.t;
      // A straight standing knee is loaded through the bones, not the quadriceps: no label there.
      tendencyNow = ex === 'squat' ? (angles[angles.length - 1] > 165 ? 'none' : 'decrease') : gravityTendency(p, j, q);
      const raw = labeller.update(omega, tendencyNow);
      // Holding still where gravity barely loads the joint is resting, not an isometric contraction.
      const a = raw === 'isometric' && tendencyNow === 'none' ? null : raw;
      const dt = Number.isFinite(lastT) ? Math.min(0.1, f.t - lastT) : 0;
      lastT = f.t;
      current = a;
      if (!a) {
        live.textContent = ex === 'curl' ? 'Forearm nearly vertical: gravity barely loads the elbow here, so no label.' : 'Standing tall: the straight knee is held by the bones, so no label.';
        working.textContent = '';
        return;
      }
      seen[a] += dt;
      live.textContent = ACTION_TEXT[a];
      working.textContent = tendencyNow === 'none' ? '' : `Working: ${d.agonist[tendencyNow]}, resisting gravity.`;
      showTally();
      if (!moved && (Object.keys(seen) as Action[]).every((k) => seen[k] >= NEED_SEC)) {
        moved = true; method = panel.autoMethod(); running = false;
        say(liveFb, 'pass', `The camera saw all three actions in your ${d.label.split(' (')[0].toLowerCase()}.`, 'Done');
        ctx.announce('All three muscle actions seen.');
        maybeDone();
      }
    }

    const panel = cameraPanel(ctx, {
      inView: 'the joint that moves, side-on (see the exercise)',
      setup: ['Stand side-on to the camera.', 'Move slowly: about 2 to 3 seconds each way, with a 2 second hold.'],
      hooks: {
        onFrame,
        focus: [L.l_shoulder, L.l_elbow, L.l_wrist, L.r_shoulder, L.r_elbow, L.r_wrist, L.l_hip, L.l_knee, L.l_ankle, L.r_hip, L.r_knee, L.r_ankle],
        onDraw: (g) => {
          if (!running || !current) return;
          const size = Math.max(18, g.canvas.width / 28);
          g.font = `800 ${size}px system-ui`;
          g.fillStyle = 'rgba(11, 18, 32, 0.75)'; g.fillRect(0, 0, g.canvas.width, size * 1.6);
          g.fillStyle = ACTION_COLOR[current];
          g.fillText(current.toUpperCase(), size * 0.5, size * 1.15);
        },
      },
      simScript: (t): { pose: Pose; view: View } => {
        const u = simGo >= 0 ? (t - simGo) % 9 : 0;
        // up 2 s, hold 2 s, down 3 s, rest 2 s
        const s = u < 2 ? u / 2 : u < 4 ? 1 : u < 7 ? 1 - (u - 4) / 3 : 0;
        const e = 0.5 - 0.5 * Math.cos(Math.PI * s);
        if (ex === 'squat') return { pose: { dof: { hip_flex_l: 70 * e, hip_flex_r: 70 * e, knee_flex_l: 100 * e, knee_flex_r: 100 * e, ankle_df_l: 30 * e, ankle_df_r: 30 * e, trunk_flex: 25 * e }, anchor: 'l_heel' }, view: { yaw: 90, pitch: 0 } };
        return { pose: { dof: { elbow_flex_l: 5 + 85 * e }, anchor: 'r_heel' }, view: { yaw: 90, pitch: 0 } };
      },
      onUnavailable: () => liveFb.replaceChildren(noCamera()),
    });

    const noCamera = () => h('div', { class: 'card' },
      h('p', {}, 'No camera: do 3 slow curls (or squats) and call out "concentric", "eccentric" or "isometric" at each change, or have a partner call them out for you.'),
      button('I did this and called out each action: mark done', () => { method = 'self'; moved = true; maybeDone(); }, 'primary'));

    function maybeDone() {
      if (!predicted || !moved || !method) return;
      ctx.complete(method, method === 'self' ? 'predictions 3/3; actions called out without a camera' : 'predictions 3/3; all three actions seen by camera');
    }

    ctx.root.append(
      h('h3', {}, '1. Predict'),
      h('p', {}, 'The working muscle is the one resisting the load. Concentric: it shortens. Eccentric: it lengthens under control. Isometric: it holds with no change in length.'),
      q1.el, q2.el, q3.el, h('div', { class: 'row' }, checkBtn), predictFb,
      h('h3', {}, '2. Move and watch'),
      h('p', {}, 'The camera works out which way gravity pulls on your forearm or shin and labels each phase. This works for free weights and body weight. With a band the pull can come from any direction, which a single camera cannot see, so band exercises are part of the predictions above instead.'),
      h('div', { class: 'row' }, h('label', { for: 'pl-ex' }, 'Exercise'), exSel),
      how,
      h('div', { class: 'row' }, button('Label my movement', () => {
        if (!panel.stage.running) return say(liveFb, 'info', 'Start the camera first.', 'Camera');
        resetLive(); running = true; simGo = -1;
        liveFb.replaceChildren();
        ctx.announce('Labelling started.');
      }, 'primary'), button('Do this without a camera', () => liveFb.replaceChildren(noCamera()), 'link')),
      panel.el, live, working, tally, liveFb,
      h('p', { class: 'muted' }, 'How it works: the app measures the joint angle each frame and how fast it changes. Moving faster than 20°/s counts as moving and slower than 8°/s as holding. Whether a movement is concentric or eccentric depends on whether it goes with gravity or against it.'));
  },
};
export default mod;
