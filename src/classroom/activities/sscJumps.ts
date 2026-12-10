// Stretch-shortening cycle: compare squat jumps (pause at the bottom, no dip) with countermovement jumps
// (quick dip then jump). Heights from flight time, h = g t² / 8; or type in heights measured another way.
import type { ActivityModule, Ctx } from '../activity';
import { detectJumps, type JumpResult } from '../../analysis/jump';
import { L } from '../../pose/landmarks';
import type { PoseFrame } from '../../types';
import { cameraPanel } from '../runtime/cameraPanel';
import { beep } from '../../ui/sound';
import { button, h, say } from '../ui';

type Kind = 'squat' | 'cmj';
const KIND_LABEL: Record<Kind, string> = { squat: 'Squat jumps (hold the bottom 2 s, no dip)', cmj: 'Countermovement jumps (quick dip, then jump)' };

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const results: Record<Kind, number[]> = { squat: [], cmj: [] };
    let recording: Kind | null = null, t0 = 0;
    let ts: number[] = [], foot: number[] = [], scaleRef: number[] = [];
    const phaseText = h('p', { class: 'big-number', 'aria-live': 'assertive' });
    const table = h('div', { 'aria-live': 'polite' });
    const fb = h('div', {});

    function onFrame(f: PoseFrame) {
      if (!recording || !f.lm) return;
      if (!t0) { t0 = f.t; simGo = f.t; }
      const pts = ['l_heel', 'r_heel', 'l_toe', 'r_toe'].map((n) => f.lm![L[n as 'l_heel']]).filter((p) => p.v >= 0.5);
      ts.push(f.t);
      foot.push(pts.length ? -Math.max(...pts.map((p) => p.y)) : NaN);
      const nose = f.lm[L.nose], ank = f.lm[L.l_ankle];
      if (nose.v > 0.5 && ank.v > 0.5) scaleRef.push(Math.abs(ank.y - nose.y));
      if (f.t - t0 >= 10) stop();
    }

    function stop() {
      const kind = recording!;
      recording = null; beep(520, 150); phaseText.textContent = '';
      const body = scaleRef.sort((a, b) => a - b)[Math.floor(scaleRef.length / 2)] || 400;
      const jumps: JumpResult[] = detectJumps(ts, foot, 0.025 * body);
      if (!jumps.length) return say(fb, 'unsure', 'No jumps were seen. Keep your feet in the picture the whole time and try again, or type your heights in below.');
      results[kind].push(...jumps.map((j) => j.heightFlight * 100));
      say(fb, 'info', `${jumps.length} jump(s) found. Heights come from flight time; with a 30 frames-per-second camera each is only good to about ±${(jumps[0].heightResolution * 100).toFixed(0)} cm.`, 'Measured');
      render();
    }

    function render() {
      const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
      const sj = avg(results.squat), cmj = avg(results.cmj);
      table.replaceChildren(h('table', { class: 'plain' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Jump'), h('th', {}, 'Heights (cm)'), h('th', {}, 'Average'))),
        h('tbody', {}, (['squat', 'cmj'] as Kind[]).map((k) => h('tr', {}, h('td', {}, KIND_LABEL[k]), h('td', {}, results[k].map((x) => x.toFixed(0)).join(', ') || '—'), h('td', {}, Number.isFinite(avg(results[k])) ? `${avg(results[k]).toFixed(0)} cm` : '—'))))));
      if (results.squat.length && results.cmj.length) {
        const diff = cmj - sj;
        say(fb, 'pass', `The countermovement jumps were ${diff >= 0 ? `${diff.toFixed(0)} cm higher` : `${(-diff).toFixed(0)} cm lower`} on average. Most people jump higher with the countermovement: the quick stretch of the muscles and tendons just before the push (the stretch-shortening cycle) adds stored elastic energy (mechanical model) and a stretch reflex from the muscle spindles (neurophysiological model).${diff < 0 ? ' If yours did not, check that the squat jumps really had no dip, and try a quicker dip in the countermovement jumps.' : ''}`, 'Compare');
        ctx.complete(manual ? 'self' : panel.autoMethod(), `squat jump ${sj.toFixed(0)} cm, countermovement ${cmj.toFixed(0)} cm`);
      }
    }

    let manual = false;
    const manualIn = (k: Kind) => {
      const el = h('input', { type: 'number', min: 1, max: 120, step: 1, id: `ssc-${k}`, inputmode: 'numeric' });
      const add = button('Add', () => { const v = Number(el.value); if (v > 0 && v < 120) { manual = true; results[k].push(v); el.value = ''; render(); } }, '', { 'aria-label': `Add a ${k === 'squat' ? 'squat jump' : 'countermovement jump'} height` });
      return h('div', { class: 'row' }, h('label', { for: `ssc-${k}` }, `${k === 'squat' ? 'Squat jump' : 'Countermovement jump'} height (cm)`), el, add);
    };

    let simGo = -1, simKind: Kind = 'squat';
    const panel = cameraPanel(ctx, {
      inView: 'your whole body, feet included, the whole time (side-on or facing)',
      setup: ['Clear space around you. Land softly.', 'If you prefer not to jump, a partner can jump, or skip to typing in heights.'],
      hooks: { onFrame, focus: [L.l_heel, L.r_heel, L.l_toe, L.r_toe] },
      simScript: (t) => {
        const u = simGo >= 0 ? (t - simGo) % 3 : 0;
        const dip = simKind === 'cmj' ? (u > 0.5 && u < 1.0 ? Math.sin((Math.PI * (u - 0.5)) / 0.5) : 0) : (u < 1.0 ? 1 : 0);
        const air = u > 1.0 && u < (simKind === 'cmj' ? 1.55 : 1.48) ? 1 : 0;
        const flight = simKind === 'cmj' ? 0.55 : 0.48, tau = u - 1.0;
        const lift = air ? Math.max(0, (9.81 / 2) * tau * (flight - tau)) : 0;
        return { pose: { dof: { hip_flex_l: 60 * dip, hip_flex_r: 60 * dip, knee_flex_l: 80 * dip, knee_flex_r: 80 * dip, ankle_df_l: 20 * dip, ankle_df_r: 20 * dip, trunk_flex: 20 * dip }, root: { lift }, anchor: 'l_heel' }, view: { yaw: 90, pitch: 0 } };
      },
      onUnavailable: () => say(fb, 'info', 'Type in heights measured another way (for example, reach marks on a wall) below.', 'No camera'),
    });

    const startBtn = (k: Kind) => button(`Record 10 s: ${KIND_LABEL[k]}`, () => {
      if (!panel.stage.running) return say(fb, 'info', 'Start the camera first, or type heights in below.', 'Camera');
      recording = k; t0 = 0; ts = []; foot = []; scaleRef = []; simKind = k; simGo = -1;
      beep(990, 150); phaseText.textContent = `Go: 2 or 3 ${k === 'squat' ? 'squat jumps' : 'countermovement jumps'}.`;
    }, 'primary');

    ctx.root.append(
      h('p', {}, 'The stretch-shortening cycle (SSC) increases the power of a movement that follows a rapid stretch. Test it: jump without a dip, then with one.'),
      h('div', { class: 'row' }, startBtn('squat'), startBtn('cmj')),
      panel.el, phaseText, fb, table,
      h('details', {}, h('summary', {}, 'No camera, or prefer to measure another way?'), manualIn('squat'), manualIn('cmj')));
    render();
  },
};
export default mod;
