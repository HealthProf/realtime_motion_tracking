// Open or closed kinetic chain (Muscular Work and the Kinetic Chain slides): closed when the hand or foot
// is fixed against something and the body moves over it; open when the hand or foot moves freely.
// Predict each pair first (checked), then do both exercises. Where a pair names a limb the camera can
// test it live (algo/chain.ts); otherwise the student marks it done.
import type { ActivityModule, Ctx } from '../activity';
import { classifyChain } from '../algo/chain';
import { L } from '../../pose/landmarks';
import type { PoseFrame } from '../../types';
import type { Pose } from '../body/skeleton';
import { cameraPanel } from '../runtime/cameraPanel';
import type { ChainCheckParams, ChainItem } from '../schema';
import { beep } from '../../ui/sound';
import { button, h, radios, say } from '../ui';

const KIND = ['Open chain', 'Closed chain'] as const;
const kindIndex = (k: 'open' | 'closed') => (k === 'open' ? 0 : 1);
const COUNTDOWN = 3, RECORD = 6;

/** Demo body for the camera test (used with ?sim=1 only). */
function simPose(limb: 'arm' | 'leg', kind: 'open' | 'closed', s: number): Pose | null {
  if (limb === 'leg' && kind === 'closed') return { dof: { hip_flex_l: 70 * s, hip_flex_r: 70 * s, knee_flex_l: 100 * s, knee_flex_r: 100 * s, ankle_df_l: 30 * s, ankle_df_r: 30 * s, trunk_flex: 25 * s }, anchor: 'l_heel' };
  if (limb === 'leg') return { dof: { hip_flex_l: 90, hip_flex_r: 90, knee_flex_l: 90 * (1 - s), knee_flex_r: 90 } };
  if (kind === 'open') return { dof: { shoulder_flex_l: 80 * s, elbow_flex_l: 90 * s }, anchor: 'r_heel' };
  return null;
}

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const p = ctx.params as unknown as ChainCheckParams;
    let predicted = false, didMove = false, moveMethod: 'auto' | 'demo' | 'self' = 'self';
    const moveDetail: string[] = [];

    // 1. Predict.
    const qs = p.pairs.flatMap((pair, i) => [
      { item: pair.a, q: radios(`cc-${i}-a`, pair.a.name, [...KIND]) },
      { item: pair.b, q: radios(`cc-${i}-b`, pair.b.name, [...KIND]) },
    ]);
    const predictFb = h('div', {});
    const checkBtn = button('Check my predictions', () => {
      if (qs.some((x) => x.q.value() < 0)) return say(predictFb, 'info', 'Answer every exercise first.');
      const right = qs.filter((x) => x.q.value() === kindIndex(x.item.kind)).length;
      const list = h('ul', {}, qs.map((x) => h('li', {}, x.q.value() === kindIndex(x.item.kind) ? '✓ ' : '✗ ', h('strong', {}, `${x.item.name}: ${KIND[kindIndex(x.item.kind)].toLowerCase()}. `), x.item.why)));
      if (right === qs.length) { predicted = true; say(predictFb, 'pass', h('div', {}, `${right} of ${qs.length}.`, list)); maybeDone(); }
      else say(predictFb, 'fail', h('div', {}, `${right} of ${qs.length}. Ask: is the hand or foot fixed against something while the body moves over it?`, list));
      ctx.announce(`${right} of ${qs.length} correct.`);
    }, 'primary');

    // 2. Move: optional camera test of pairs that name a limb.
    const testable = p.pairs.flatMap((pair) => (pair.limb ? [pair.a, pair.b].map((item) => ({ item, limb: pair.limb! })) : []));
    const pick = h('select', { id: 'cc-pick' }, testable.map((t, i) => h('option', { value: i }, t.item.name)));
    const howTo = h('p', {});
    const showHow = () => { const t = testable[Number(pick.value)]; howTo.textContent = t ? t.item.howTo ?? `Do 2 slow repetitions of: ${t.item.name}.` : ''; };
    pick.addEventListener('change', showHow); showHow();
    const live = h('p', { class: 'big-number', 'aria-live': 'assertive' });
    const camFb = h('div', {});
    let phase: 'idle' | 'count' | 'rec' = 'idle', t0 = 0, simGo = -1;
    let frames: PoseFrame[] = [];
    let current: { item: ChainItem; limb: 'arm' | 'leg' } | null = null;

    function onFrame(f: PoseFrame) {
      if (phase === 'idle') return;
      if (t0 < 0) t0 = f.t;
      const u = f.t - t0;
      if (phase === 'count') {
        live.textContent = `Get ready… ${Math.ceil(COUNTDOWN - u)}`;
        if (u >= COUNTDOWN) { phase = 'rec'; t0 = f.t; simGo = f.t; frames = []; beep(990, 150); live.textContent = 'Go: 2 slow repetitions.'; }
        return;
      }
      frames.push(f);
      if (u >= RECORD) { phase = 'idle'; beep(520, 150); live.textContent = ''; judge(); }
    }

    function judge() {
      if (!current) return;
      const r = classifyChain(frames, current.limb);
      const expected = current.item.kind;
      if (r.verdict === 'open' || r.verdict === 'closed') {
        const match = r.verdict === expected;
        say(camFb, match ? 'pass' : 'fail', match ? r.reason : `${r.reason} This exercise should be ${expected} chain: check your set-up (camera still, whole limb in view) and try again.`, match ? `Camera: ${r.verdict} chain` : `Camera saw ${r.verdict}, expected ${expected}`);
        if (match) {
          didMove = true; moveMethod = panel.autoMethod();
          moveDetail.push(`${current.item.name}: ${r.verdict} (camera)`);
          maybeDone();
        }
      } else {
        say(camFb, 'unsure', r.reason, r.verdict === 'noRep' ? 'No full repetition' : 'Not sure');
      }
    }

    const panel = cameraPanel(ctx, {
      inView: 'the whole limb you are testing (shoulder to hand, or hip to foot), side-on',
      setup: ['Stand (or sit, or kneel) side-on to the camera.', 'Keep the camera still: the test compares how much your hand or foot moves with how much your body moves.'],
      hooks: { onFrame, focus: [L.l_shoulder, L.l_elbow, L.l_wrist, L.r_shoulder, L.r_elbow, L.r_wrist, L.l_hip, L.l_knee, L.l_ankle, L.r_hip, L.r_knee, L.r_ankle] },
      simScript: (t) => {
        const c = current ?? testable[0];
        const u = simGo >= 0 ? t - simGo : 0;
        const s = 0.5 - 0.5 * Math.cos((2 * Math.PI * Math.max(0, u)) / 3);
        const pose = c ? simPose(c.limb, c.item.kind, s) : null;
        return { pose: pose ?? {}, view: { yaw: 90, pitch: 0 } };
      },
      onUnavailable: () => camFb.replaceChildren(),
    });

    const selfBtn = button('I did both exercises in each pair: mark done', () => {
      if (!didMove) { didMove = true; moveMethod = 'self'; moveDetail.push('exercises done, self-confirmed'); }
      maybeDone();
    });

    function maybeDone() {
      if (!predicted || !didMove) return;
      ctx.complete(moveMethod, `predictions ${qs.length}/${qs.length}; ${moveDetail.join('; ')}`);
    }

    ctx.root.append(
      h('h3', {}, '1. Predict'),
      h('p', {}, 'Closed kinetic chain: the hand or foot is fixed (on the floor, a wall, a bar you hang from) and the body moves over it. Open kinetic chain: the hand or foot moves freely through space.'),
      ...p.pairs.map((pair, i) => h('section', { class: 'card' }, h('h4', {}, pair.title), qs[2 * i].q.el, qs[2 * i + 1].q.el)),
      h('div', { class: 'row' }, checkBtn), predictFb,
      h('h3', {}, '2. Feel the difference'),
      h('p', {}, 'Do both exercises in each pair. Notice what is fixed and what moves, and which muscles you feel working.'),
      ...(testable.length ? [h('div', {},
          h('p', {}, 'Optional: let the camera check one. It watches whether your hand or foot stays put while your shoulder or hip moves.'),
          h('div', { class: 'row' }, h('label', { for: 'cc-pick' }, 'Exercise'), pick,
            button('Test with the camera', () => {
              if (!panel.stage.running) return say(camFb, 'info', 'Start the camera first.', 'Camera');
              const t = testable[Number(pick.value)];
              if (ctx.sim !== null && !simPose(t.limb, t.item.kind, 0)) return say(camFb, 'info', 'The demo body cannot do this one. Try it with a real camera.', 'Demo');
              current = t; phase = 'count'; t0 = -1; simGo = -1; camFb.replaceChildren();
            }, 'primary')),
          howTo, panel.el, live, camFb)] : []),
      h('div', { class: 'row' }, selfBtn));
  },
};
export default mod;
