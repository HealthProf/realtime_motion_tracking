// Paths of motion: trace your hand (or foot) with the camera, predict the kind of path, then compare
// with what the app measured. Linear = straight path; angular = carried round a joint (an arc about the
// joint); curvilinear = any other curved path.
import type { ActivityModule, Ctx } from '../activity';
import { classifyPath, type PathShape } from '../algo/path';
import { L } from '../../pose/landmarks';
import type { PoseFrame } from '../../types';
import { cameraPanel } from '../runtime/cameraPanel';
import { beep } from '../../ui/sound';
import { button, h, radios, say } from '../ui';

const SHAPES: PathShape[] = ['linear', 'curvilinear', 'angular'];
const SHAPE_LABEL: Record<string, string> = { linear: 'Linear', curvilinear: 'Curvilinear', angular: 'Angular' };
const TASKS = [
  { id: 'slide', text: 'Slide your hand in a straight line along the edge of a desk or a wall.', want: 'linear' as PathShape },
  { id: 'curl', text: 'Keep your upper arm still and bend your elbow (the hand swings round the elbow).', want: 'angular' as PathShape },
  { id: 'toss', text: 'Pretend to toss a ball underhand to a partner: a swooping path, not round one fixed joint.', want: 'curvilinear' as PathShape },
];

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    let rec: { x: number; y: number }[] = [], joints: { elbow: { x: number; y: number }[]; shoulder: { x: number; y: number }[] } = { elbow: [], shoulder: [] };
    let recording = false, t0 = 0, side: 'l' | 'r' = 'r', simGo = -1;
    const found = new Set<PathShape>();
    const fb = h('div', {}), phaseText = h('p', { class: 'big-number', 'aria-live': 'assertive' });
    const pred = radios('pt-pred', 'Before you move: what kind of path will your hand make?', SHAPES.map((s) => SHAPE_LABEL[s]));
    const taskSel = h('select', { id: 'pt-task' }, TASKS.map((t, i) => h('option', { value: i }, `${i + 1}. ${t.text}`)));
    const mean = (ps: { x: number; y: number }[]) => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });

    function onFrame(f: PoseFrame) {
      if (!recording || !f.lm) return;
      if (!t0) { t0 = f.t; simGo = f.t; }
      const v = (s: 'l' | 'r') => f.lm![L[`${s}_wrist`]].v;
      if (!rec.length) side = v('l') > v('r') ? 'l' : 'r';
      const w = f.lm[L[`${side}_wrist`]], e = f.lm[L[`${side}_elbow`]], sh = f.lm[L[`${side}_shoulder`]];
      if (w.v >= 0.5) rec.push({ x: w.x, y: w.y });
      if (e.v >= 0.5) joints.elbow.push({ x: e.x, y: e.y });
      if (sh.v >= 0.5) joints.shoulder.push({ x: sh.x, y: sh.y });
      if (f.t - t0 >= 3.5) { recording = false; beep(520, 150); phaseText.textContent = ''; finish(f.h); }
    }

    function finish(h0: number) {
      const js = [joints.elbow, joints.shoulder].filter((j) => j.length > 5).map(mean);
      const r = classifyPath(rec, js, 0.08 * h0);
      const guess = SHAPES[pred.value()];
      if (r.shape === 'tooSmall') return say(fb, 'unsure', 'The hand did not move far enough, or was not seen. Make a bigger movement with your hand in view.');
      found.add(r.shape);
      const about = r.shape === 'angular' ? ` It went round your ${r.joint === 0 ? 'elbow' : 'shoulder'}.` : r.shape === 'linear' ? ` It stayed within ${(r.lineRmsFrac * 100).toFixed(1)} % of a straight line.` : '';
      const msg = `Measured: ${SHAPE_LABEL[r.shape].toLowerCase()} path.${about} You predicted ${SHAPE_LABEL[guess].toLowerCase()}.`;
      say(fb, guess === r.shape ? 'pass' : 'info', msg, guess === r.shape ? 'Prediction right' : 'Compare');
      if (SHAPES.every((s) => found.has(s))) ctx.complete(panel.autoMethod(), 'made linear, curvilinear and angular paths');
      else say(progress, 'info', `Paths made so far: ${[...found].map((s) => SHAPE_LABEL[s]).join(', ')}. Make all three to finish.`, 'Progress');
    }

    const progress = h('div', {});
    const panel = cameraPanel(ctx, {
      inView: 'your moving arm, from shoulder to hand',
      setup: ['Face the camera or stand side-on: whichever shows the path flat across the picture.', 'Move slowly; the trace is drawn on the picture.'],
      hooks: {
        onFrame,
        focus: [L.l_wrist, L.r_wrist],
        onDraw: (g) => {
          if (rec.length < 2) return;
          g.strokeStyle = '#fde725'; g.lineWidth = Math.max(3, g.canvas.width / 200); g.beginPath();
          rec.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
        },
      },
      simScript: (t) => {
        const u = simGo >= 0 ? (t - simGo) / 3 : 0, s = u > 0 && u < 1 ? 0.5 - 0.5 * Math.cos(2 * Math.PI * u) : 0;
        return { pose: { dof: { elbow_flex_l: 20 + 110 * s, shoulder_flex_l: 0 }, anchor: 'r_heel' }, view: { yaw: 90, pitch: 0 } };
      },
      onUnavailable: () => progress.replaceChildren(button('I traced the three paths with a partner and named them: mark done', () => ctx.complete('self', 'no camera'), 'primary')),
    });

    ctx.root.append(
      h('div', { class: 'card' }, h('h3', {}, 'Three paths'), h('div', { class: 'field' }, h('label', { for: 'pt-task' }, 'Movement'), taskSel), pred.el,
        button('Trace it (3.5 seconds)', () => {
          if (!panel.stage.running) return say(fb, 'info', 'Start the camera first.', 'Camera');
          if (pred.value() < 0) return say(fb, 'info', 'Make your prediction first.');
          rec = []; joints = { elbow: [], shoulder: [] }; t0 = 0; simGo = -1; recording = true; fb.replaceChildren();
          beep(990, 150); phaseText.textContent = 'Go!';
        }, 'primary')),
      panel.el, phaseText, fb, progress,
      h('p', { class: 'muted' }, 'From the slides: linear motion is when all parts move the same distance, in the same direction, at the same time; curvilinear motion follows a curved path; angular motion is rotation about an axis (here, a joint).'));
  },
};
export default mod;
