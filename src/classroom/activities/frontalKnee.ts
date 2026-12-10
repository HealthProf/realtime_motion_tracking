// Knee collapse and hip drop in a single-leg squat or step-down, seen from the front (Intro slides:
// "26° knee collapse, 16° hip drop"). The app measures the frontal plane projection angle and pelvic drop
// against the student's own standing baseline and says whether the change is bigger than measurement
// error. It is a learning tool, not a screening test.
import type { ActivityModule, Ctx } from '../activity';
import { estimateYaw, OrientationGate } from '../algo/orientation';
import { fppa, FPPA_ERROR, pelvisTilt, summariseFrontal } from '../algo/frontal';
import { L } from '../../pose/landmarks';
import type { Lm, PoseFrame } from '../../types';
import { cameraPanel } from '../runtime/cameraPanel';
import { beep } from '../../ui/sound';
import { button, h, say } from '../ui';

type Phase = 'idle' | 'face' | 'baseline' | 'squat' | 'done';

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    let phase: Phase = 'idle', t0 = 0;
    let stance: 'l' | 'r' = 'r';
    const gate = new OrientationGate('front');
    let standing: (Lm[] | null)[] = [], rep: (Lm[] | null)[] = [];
    const phaseText = h('p', { class: 'big-number', 'aria-live': 'assertive' });
    const result = h('div', {});
    const stanceSel = h('select', { id: 'fk-stance' }, h('option', { value: 'r' }, 'Right leg'), h('option', { value: 'l' }, 'Left leg'));
    stanceSel.addEventListener('change', () => { stance = stanceSel.value as 'l' | 'r'; });
    let simGo = -1;

    function onFrame(f: PoseFrame, mirrored: boolean) {
      if (phase === 'idle' || phase === 'done') return;
      const yaw = estimateYaw(f.lm, f.world, mirrored).yaw;
      if (phase === 'face') {
        phaseText.textContent = gate.hint(yaw);
        if (gate.update(f.t, yaw)) { phase = 'baseline'; t0 = f.t; standing = []; beep(660, 80); phaseText.textContent = 'Stand still on both feet…'; }
        return;
      }
      if (phase === 'baseline') {
        standing.push(f.lm);
        if (f.t - t0 >= 2) { phase = 'squat'; t0 = f.t; rep = []; simGo = f.t; beep(990, 150); phaseText.textContent = `Go: stand on your ${stance === 'r' ? 'right' : 'left'} leg and do 3 slow single-leg squats (or step-downs).`; }
        return;
      }
      rep.push(f.lm);
      if (f.t - t0 >= 9) { phase = 'done'; beep(520, 150); phaseText.textContent = ''; report(); }
    }

    function report() {
      const s = summariseFrontal(standing, rep, stance);
      if (!Number.isFinite(s.peakFppa) || !Number.isFinite(s.baselineFppa)) {
        say(result, 'unsure', 'I could not see your hips, knees and ankles well enough. Make sure your whole body is in the picture, facing the camera, and try again.');
        return;
      }
      const dir = s.changeFppa > 0 ? 'toward the midline (knee collapse, dynamic valgus)' : 'away from the midline';
      result.replaceChildren(h('div', { class: 'card' },
        h('h3', {}, 'Your result'),
        h('dl', { class: 'kv' },
          h('dt', {}, 'Knee angle, standing'), h('dd', {}, `${s.baselineFppa.toFixed(0)}°`),
          h('dt', {}, 'Knee angle, peak in the squats'), h('dd', {}, `${s.peakFppa.toFixed(0)}°`),
          h('dt', {}, 'Change'), h('dd', { class: 'big-number' }, `${Math.abs(s.changeFppa).toFixed(0)}° ${dir}`),
          h('dt', {}, 'Hip (pelvic) drop'), h('dd', {}, Number.isFinite(s.peakDrop) ? `${Math.max(0, s.peakDrop).toFixed(0)}° on the lifted-leg side` : 'not measured')),
        s.beyondError
          ? h('p', {}, `The change is larger than the measurement error of this kind of 2D measure (about ${FPPA_ERROR.sddDeg}°), so it is probably real.`)
          : h('p', {}, `The change is within the measurement error of this kind of 2D measure (about ${FPPA_ERROR.sddDeg}°), so treat it as "no clear collapse".`),
        h('p', { class: 'muted' }, 'The slide photo showed 26° of knee collapse and 16° of hip drop while running. Try again focusing on keeping your knee over your second toe and your pelvis level, and compare. This is a classroom demonstration, not an injury screen.')));
      ctx.complete(panel.autoMethod(), `stance ${stance === 'r' ? 'right' : 'left'}: knee ${s.changeFppa >= 0 ? '+' : ''}${s.changeFppa.toFixed(0)}°, hip drop ${Number.isFinite(s.peakDrop) ? Math.max(0, s.peakDrop).toFixed(0) : '?'}°`);
    }

    const panel = cameraPanel(ctx, {
      inView: 'your whole body from the front, feet included',
      setup: ['Face the camera, 2 to 3 metres away. Shorts or fitted clothing help the tracking.', 'Have a wall or chair within reach for balance.', 'A partner can film you instead.'],
      hooks: {
        onFrame,
        focus: [L.l_hip, L.r_hip, L.l_knee, L.r_knee, L.l_ankle, L.r_ankle],
        onDraw: (g, f) => {
          if (!f.lm) return;
          const a = fppa(f.lm, stance), tilt = pelvisTilt(f.lm);
          g.font = `700 ${Math.max(16, g.canvas.width / 40)}px system-ui`; g.fillStyle = '#fde725';
          if (Number.isFinite(a)) { const k = f.lm[L[`${stance}_knee`]]; g.fillText(`${a.toFixed(0)}°`, k.x + 12, k.y); }
          if (Number.isFinite(tilt)) { const p = f.lm[L.l_hip]; g.fillText(`pelvis ${tilt.toFixed(0)}°`, p.x + 12, p.y - 12); }
        },
      },
      simScript: (t) => {
        const u = simGo >= 0 ? t - simGo : -1;
        const s = u > 0 ? Math.max(0, Math.sin((Math.PI * u) / 3)) : 0;
        const lift = u > 0 ? 1 : 0;
        return { pose: { dof: { hip_flex_l: 40 * lift, knee_flex_l: 70 * lift, hip_flex_r: 55 * s, knee_flex_r: 70 * s, ankle_df_r: 15 * s, hip_abd_r: -12 * s, hip_rot_r: 20 * s, trunk_flex: 15 * s }, anchor: 'r_heel' }, view: { yaw: 0, pitch: 0 } };
      },
      onUnavailable: () => result.replaceChildren(button('I did the single-leg squats and watched my knee in a mirror: mark done', () => ctx.complete('self', 'mirror, no camera'), 'primary')),
    });

    ctx.root.append(
      h('p', {}, 'Knee collapse (the knee moving toward the midline) and hip drop are frontal plane movements, so the camera checks them from the front.'),
      h('div', { class: 'row' }, h('label', { for: 'fk-stance' }, 'Stand on'), stanceSel,
        button('Measure me', () => {
          if (!panel.stage.running) return say(result, 'info', 'Start the camera first.', 'Camera');
          result.replaceChildren(); gate.reset(); phase = 'face'; simGo = -1;
        }, 'primary')),
      panel.el, phaseText, result);
  },
};
export default mod;
