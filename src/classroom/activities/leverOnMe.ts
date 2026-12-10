// The lever on your own arm (biceps curl, side-on). First classify the lever; then the app draws F at the
// elbow, M at the biceps insertion and R at the hand, and shows how the moment arms and the muscle force
// needed change through the curl. "Just show me" runs the same graphs from a slider, without a camera.
//
// The numbers are a teaching model (see momentArm.ts): segment lengths from standing height, forearm and
// hand masses from de Leva (1996), biceps moment arm peaking at 4.7 cm (Murray et al. 2000).
import type { ActivityModule, Ctx } from '../activity';
import { includedAngle } from '../../kinematics/angles';
import { curlStatics, muscleMomentArm, SEGMENT_FRACTION, type CurlInput } from '../algo/momentArm';
import { arrow } from '../dummy/render';
import { L } from '../../pose/landmarks';
import type { PoseFrame } from '../../types';
import { cameraPanel } from '../runtime/cameraPanel';
import { button, h, radios, say } from '../ui';

const MID = ['F (the fulcrum)', 'R (the resistive force)', 'M (the muscle effort)'];

interface Inputs { heightM: number; bodyMassKg: number; loadKg: number }

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    // ---- Step 1: classify ----
    const mid = radios('lom-mid', 'In a biceps curl, which part of the lever is in the middle?', MID);
    const cls = radios('lom-cls', 'So which class of lever is it?', ['Class 1', 'Class 2', 'Class 3']);
    const fb1 = h('div', {});
    const step2 = h('div', { hidden: true });
    const classify = h('div', { class: 'card' }, h('h3', {}, '1. Classify the lever first'),
      h('p', {}, 'Stand side-on and slowly curl one arm (with or without a light weight). Feel where it turns and where the muscle pulls.'),
      mid.el, cls.el,
      button('Check', () => {
        if (mid.value() < 0 || cls.value() < 0) return say(fb1, 'info', 'Answer both.');
        if (mid.value() === 2 && cls.value() === 2) {
          say(fb1, 'pass', 'Class 3: F at the elbow, M at the biceps insertion on the forearm just below the elbow, R at the hand. M is closer to F than R.');
          ctx.complete('auto', 'biceps curl classified as class 3');
          step2.hidden = false;
        } else say(fb1, 'fail', 'Where does the forearm turn (F)? Where does the biceps attach (M)? Where is the weight (R)? Which one is in the middle?');
      }, 'primary'), fb1);

    // ---- Step 2: model inputs ----
    const inp: Inputs = { heightM: 1.7, bodyMassKg: 70, loadKg: 5 };
    const num = (id: string, label: string, v: number, min: number, max: number, step: number, set: (x: number) => void) => {
      const el = h('input', { type: 'number', id, value: v, min, max, step, inputmode: 'decimal' });
      el.addEventListener('change', () => { const x = Number(el.value); if (x >= min && x <= max) { set(x); draw(); } });
      return h('div', { class: 'field' }, h('label', { for: id }, label), el);
    };
    const inputs = h('div', { class: 'grid2' },
      num('lom-h', 'Your height (m)', inp.heightM, 1.2, 2.2, 0.01, (x) => { inp.heightM = x; }),
      num('lom-m', 'Your body mass (kg)', inp.bodyMassKg, 30, 200, 1, (x) => { inp.bodyMassKg = x; }),
      num('lom-w', 'Weight in the hand (kg)', inp.loadKg, 0, 30, 0.5, (x) => { inp.loadKg = x; }));

    // ---- Graph ----
    const graph = h('canvas', { width: 720, height: 420, role: 'img', style: 'width:100%;height:auto;background:#050a14;border-radius:12px' });
    const gg = graph.getContext('2d')!;
    const live = h('dl', { class: 'kv', 'aria-live': 'off' });
    const liveText = h('p', { class: 'sr-only', 'aria-live': 'polite' });
    let current: { flex: number; below: number } | null = null;
    let lastSpoken = 0;

    function model(flex: number, below: number) {
      const ci: CurlInput = { elbowDeg: 180 - flex, forearmBelowHorizDeg: below, heightM: inp.heightM, bodyMassKg: inp.bodyMassKg, loadKg: inp.loadKg };
      return curlStatics(ci);
    }

    function draw() {
      const W = graph.width, H = graph.height, padL = 64, padR = 20, top = 24, mid = H / 2, bot = H - 40;
      gg.clearRect(0, 0, W, H); gg.fillStyle = '#050a14'; gg.fillRect(0, 0, W, H);
      const x = (flex: number) => padL + (flex / 150) * (W - padL - padR);
      const a = SEGMENT_FRACTION.upperArm * inp.heightM;
      // Curves with the upper arm hanging straight down: forearm below horizontal = 90 - flexion.
      const flexes = Array.from({ length: 151 }, (_, i) => i);
      const rm = flexes.map((f) => muscleMomentArm(180 - f, a) * 100);
      const force = flexes.map((f) => model(f, 90 - f).muscleForceN);
      const fMax = Math.max(...force, 1) * 1.1;
      const yA = (cm: number) => mid - 20 - (cm / 6) * (mid - 20 - top);
      const yB = (n: number) => bot - (n / fMax) * (bot - mid - 20);
      gg.strokeStyle = '#33415a'; gg.lineWidth = 1; gg.font = '13px system-ui'; gg.fillStyle = '#b6c2d4';
      for (const f of [0, 30, 60, 90, 120, 150]) { gg.beginPath(); gg.moveTo(x(f), top); gg.lineTo(x(f), bot); gg.stroke(); gg.fillText(`${f}°`, x(f) - 10, H - 20); }
      gg.fillText('Elbow flexion', W / 2 - 40, H - 4);
      gg.fillText('Muscle moment arm (cm)', padL + 4, top + 12);
      gg.fillText('Muscle force needed (N)', padL + 4, mid + 30);
      for (const cm of [0, 2, 4, 6]) gg.fillText(String(cm), 30, yA(cm) + 4);
      for (const n of [0, Math.round(fMax / 2 / 100) * 100, Math.round(fMax * 0.9 / 100) * 100]) gg.fillText(String(n), 18, yB(n) + 4);
      const line = (ys: number[], color: string, dash: number[]) => { gg.strokeStyle = color; gg.lineWidth = 3; gg.setLineDash(dash); gg.beginPath(); ys.forEach((y, i) => (i ? gg.lineTo(x(i), y) : gg.moveTo(x(i), y))); gg.stroke(); gg.setLineDash([]); };
      line(rm.map(yA), '#5ec962', []);
      line(force.map(yB), '#fde725', [8, 5]);
      if (current) {
        const r = model(current.flex, current.below);
        gg.fillStyle = '#f1f5f9';
        gg.beginPath(); gg.arc(x(current.flex), yA(r.muscleArmM * 100), 7, 0, 2 * Math.PI); gg.fill();
        gg.beginPath(); gg.arc(x(current.flex), yB(r.muscleForceN), 7, 0, 2 * Math.PI); gg.fill();
        live.replaceChildren(
          h('dt', {}, 'Elbow flexion'), h('dd', {}, `${current.flex.toFixed(0)}°`),
          h('dt', {}, 'Resistance moment arm (d)'), h('dd', {}, `${(r.loadArmM * 100).toFixed(1)} cm to the weight (horizontal distance)`),
          h('dt', {}, 'Resistance torque'), h('dd', { class: 'eq' }, `τ = F × d = ${r.resistanceTorqueNm.toFixed(1)} N·m`),
          h('dt', {}, 'Muscle moment arm'), h('dd', {}, `${(r.muscleArmM * 100).toFixed(1)} cm`),
          h('dt', {}, 'Muscle force needed'), h('dd', { class: 'big-number' }, `${r.muscleForceN.toFixed(0)} N`),
          h('dt', {}, ''), h('dd', {}, inp.loadKg > 0 ? `${r.forceTimesLoad.toFixed(1)} times the weight in your hand` : ''),
          h('dt', {}, 'Mechanical advantage'), h('dd', {}, `${r.mechanicalAdvantage.toFixed(2)} (muscle arm ÷ load arm): less than 1, so the muscle trades force for speed and range`));
        const now = performance.now();
        if (now - lastSpoken > 4000) { lastSpoken = now; liveText.textContent = `At ${current.flex.toFixed(0)} degrees, the muscle needs about ${r.muscleForceN.toFixed(0)} newtons.`; }
      }
      graph.setAttribute('aria-label', 'Two graphs against elbow flexion: the biceps moment arm (solid line) rises to a peak near 100 degrees; the muscle force needed to hold the weight (dashed line), with the upper arm hanging down, is largest when the forearm is horizontal.');
    }

    // ---- Just show me (slider) ----
    const slider = h('input', { type: 'range', min: 0, max: 145, value: 60, id: 'lom-slider' });
    const armCanvas = h('canvas', { width: 360, height: 360, role: 'img', 'aria-label': 'An arm with the lever drawn on it', style: 'width:100%;max-width:360px;background:#050a14;border-radius:12px' });
    const ag = armCanvas.getContext('2d')!;
    const drawArm = (flex: number) => {
      const W = armCanvas.width, cx = 120, cy = 110, ua = 120, fa = 120;
      ag.clearRect(0, 0, W, W); ag.fillStyle = '#050a14'; ag.fillRect(0, 0, W, W);
      const ex = cx, ey = cy + ua, hx = ex + fa * Math.sin((flex * Math.PI) / 180), hy = ey + fa * Math.cos((flex * Math.PI) / 180);
      ag.lineCap = 'round'; ag.strokeStyle = '#c9d4e5'; ag.lineWidth = 18;
      ag.beginPath(); ag.moveTo(cx, cy); ag.lineTo(ex, ey); ag.lineTo(hx, hy); ag.stroke();
      labelLever(ag, ex, ey, hx, hy);
    };
    slider.addEventListener('input', () => { const f = Number(slider.value); current = { flex: f, below: 90 - f }; drawArm(f); draw(); });
    const showMe = h('div', { class: 'card' }, h('h3', {}, 'Just show me'), h('div', { class: 'field' }, h('label', { for: 'lom-slider' }, 'Elbow flexion (upper arm hanging straight down)'), slider), armCanvas);

    // ---- Camera ----
    let side: 'l' | 'r' = 'l';
    const panel = cameraPanel(ctx, {
      inView: 'shoulder, elbow and hand of the arm nearest the camera, side-on',
      setup: ['Stand side-on to the camera with the curling arm nearest it.', 'Keep your upper arm still at your side and curl slowly.', 'The 2D angles are only right side-on.'],
      hooks: {
        focus: [L.l_shoulder, L.l_elbow, L.l_wrist, L.r_shoulder, L.r_elbow, L.r_wrist],
        onFrame: (f) => onFrame(f),
        onDraw: (g, f) => {
          if (!f.lm) return;
          const e = f.lm[L[`${side}_elbow`]], w = f.lm[L[`${side}_wrist`]];
          if (Math.min(e.v, w.v) < 0.5) return;
          labelLever(g, e.x, e.y, w.x, w.y, Math.max(1, g.canvas.width / 640));
        },
      },
      simScript: (t) => ({ pose: { dof: { elbow_flex_l: 70 - 65 * Math.cos((2 * Math.PI * t) / 5), shoulder_flex_l: 0 }, anchor: 'r_heel' }, view: { yaw: 90, pitch: 0 } }),
      onUnavailable: () => say(fb1, 'info', 'Use "Just show me" below instead.', 'No camera'),
    });
    function onFrame(f: PoseFrame) {
      if (!f.lm) return;
      const vis = (s: 'l' | 'r') => Math.min(f.lm![L[`${s}_shoulder`]].v, f.lm![L[`${s}_elbow`]].v, f.lm![L[`${s}_wrist`]].v);
      side = vis('l') >= vis('r') ? 'l' : 'r';
      if (vis(side) < 0.5) return;
      const s = f.lm[L[`${side}_shoulder`]], e = f.lm[L[`${side}_elbow`]], w = f.lm[L[`${side}_wrist`]];
      const flex = 180 - includedAngle(s, e, w);
      const below = (Math.atan2(w.y - e.y, Math.abs(w.x - e.x)) * 180) / Math.PI;
      current = { flex: Math.max(0, Math.min(150, flex)), below };
      draw();
    }

    step2.append(
      h('div', { class: 'card' }, h('h3', {}, '2. See it on your arm'), h('p', {}, 'Enter your details (they stay on this device), then start the camera or use the slider.'), inputs),
      h('div', { class: 'two-col' }, panel.el, h('div', {}, graph, live, liveText)),
      showMe,
      h('p', { class: 'muted' }, 'Model estimate: segment lengths from height (Drillis and Contini, 1966), segment masses from de Leva (1996), biceps moment arm peaking at about 4.7 cm (Murray et al., 2000). It ignores the other elbow flexors and the speed of the movement, so treat the numbers as a picture of the idea, not a measurement.'));
    ctx.root.append(classify, step2);
    if (ctx.previous) step2.hidden = false;
    current = { flex: 60, below: 30 };
    drawArm(60); draw();
  },
};

/** F at the elbow, M at the biceps insertion (about 12 % down the forearm), R at the hand. */
function labelLever(g: CanvasRenderingContext2D, ex: number, ey: number, wx: number, wy: number, s = 1) {
  const mx = ex + 0.12 * (wx - ex), my = ey + 0.12 * (wy - ey);
  g.font = `700 ${18 * s}px system-ui`;
  g.fillStyle = '#fde725'; g.beginPath(); g.moveTo(ex, ey + 4 * s); g.lineTo(ex - 10 * s, ey + 22 * s); g.lineTo(ex + 10 * s, ey + 22 * s); g.closePath(); g.fill();
  g.fillText('F', ex - 28 * s, ey + 20 * s);
  g.strokeStyle = g.fillStyle = '#5ec962'; g.lineWidth = 4 * s; arrow(g, mx, my, mx, my - 50 * s, 10 * s); g.fillText('M', mx + 6 * s, my - 36 * s);
  g.strokeStyle = g.fillStyle = '#7fb3e0'; arrow(g, wx, wy, wx, wy + 50 * s, 10 * s); g.fillText('R', wx + 6 * s, wy + 44 * s);
}

export default mod;
