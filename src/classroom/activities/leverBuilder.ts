// Build a lever: slide the fulcrum (F, drawn ^), the muscle effort (M) and the resistive force (R) along a
// bar and see the class, the slide notation (e.g. M — ^ — R) and the mechanical advantage.
import type { ActivityModule, Ctx } from '../activity';
import { leverNumbers, LEVER_CLASS_NOTE, type LeverClass, type LeverPart } from '../algo/lever';
import { arrow } from '../dummy/render';
import { INK } from '../palette';
import { button, h, say } from '../ui';

interface Goal { text: string; ok: (c: LeverClass | null, ma: number) => boolean }
const GOALS: Goal[] = [
  { text: 'Build a first class lever (M and R on opposite sides of the fulcrum).', ok: (c) => c === 1 },
  { text: 'Build a second class lever (R closer to the fulcrum than M). Remember "R2".', ok: (c) => c === 2 },
  { text: 'Build a third class lever, like most muscles (M closer to the fulcrum than R).', ok: (c) => c === 3 },
  { text: 'Build a third class lever where the muscle needs at least 4 times the resistive force (MA of 0.25 or less).', ok: (c, ma) => c === 3 && ma <= 0.25 },
  { text: 'Build a first class lever that favours force (MA greater than 1).', ok: (c, ma) => c === 1 && ma > 1 },
];

const NAMES: Record<LeverPart, string> = { F: 'Fulcrum (F, ^)', M: 'Muscle effort (M)', R: 'Resistive force (R)' };

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const pos: Record<LeverPart, number> = { F: 10, M: 50, R: 90 };
    const canvas = h('canvas', { width: 900, height: 260, role: 'img', class: 'lever-canvas', style: 'width:100%;height:auto;background:#050a14;border-radius:12px' });
    const g = canvas.getContext('2d')!;
    const sliders = (['F', 'M', 'R'] as LeverPart[]).map((p) => {
      const s = h('input', { type: 'range', min: 0, max: 100, step: 1, value: pos[p], id: `lb-${p}` });
      s.addEventListener('input', () => { pos[p] = Number(s.value); render(); });
      return h('div', { class: 'field' }, h('label', { for: `lb-${p}` }, `${NAMES[p]}: position along the bar`), s);
    });
    const readout = h('div', { 'aria-live': 'polite' });
    let goal = 0;
    const goalText = h('p', { class: 'big' });
    const fb = h('div', {});
    function render() {
      const n = leverNumbers(pos);
      const order = (['F', 'M', 'R'] as LeverPart[]).sort((a, b) => pos[a] - pos[b]);
      const notation = order.map((p) => (p === 'F' ? '^' : p)).join(' — ');
      const W = canvas.width, H = canvas.height, x = (v: number) => 40 + (v / 100) * (W - 80), y = 130;
      g.clearRect(0, 0, W, H); g.fillStyle = '#050a14'; g.fillRect(0, 0, W, H);
      g.fillStyle = INK.body; g.fillRect(40, y - 8, W - 80, 16);
      // Fulcrum triangle under the bar.
      g.fillStyle = '#fde725'; g.beginPath(); g.moveTo(x(pos.F), y + 8); g.lineTo(x(pos.F) - 22, y + 50); g.lineTo(x(pos.F) + 22, y + 50); g.closePath(); g.fill();
      // Class 1: M and R push the same way on opposite sides; classes 2 and 3: opposite directions on one side.
      const mUp = n.cls !== 1;
      g.lineWidth = 6;
      g.strokeStyle = g.fillStyle = INK.muscle;
      if (mUp) arrow(g, x(pos.M), y - 12, x(pos.M), y - 90, 18); else arrow(g, x(pos.M), y - 90, x(pos.M), y - 12, 18);
      g.strokeStyle = g.fillStyle = '#7fb3e0';
      arrow(g, x(pos.R), y - 90, x(pos.R), y - 12, 18);
      g.font = '700 26px system-ui'; g.fillStyle = '#f1f5f9';
      g.fillText('M', x(pos.M) + 10, y - 60); g.fillText('R', x(pos.R) + 10, y - 60); g.fillText('F', x(pos.F) + 26, y + 45);
      g.font = '20px system-ui'; g.fillStyle = '#b6c2d4'; g.fillText(`${notation}`, 40, 240);
      canvas.setAttribute('aria-label', `Lever diagram: ${notation}. ${n.cls ? `Class ${n.cls}.` : 'Two parts are at the same place.'}`);
      readout.replaceChildren(h('dl', { class: 'kv' },
        h('dt', {}, 'Notation'), h('dd', { class: 'eq' }, notation),
        h('dt', {}, 'Class'), h('dd', { class: 'big-number' }, n.cls ? `Class ${n.cls}` : '—'),
        h('dt', {}, 'Muscle arm (F to M)'), h('dd', {}, `${n.motiveArm} units`),
        h('dt', {}, 'Resistance arm (F to R)'), h('dd', {}, `${n.resistanceArm} units`),
        h('dt', {}, 'Mechanical advantage'), h('dd', {}, Number.isFinite(n.mechanicalAdvantage) ? `${n.mechanicalAdvantage.toFixed(2)} (muscle arm ÷ resistance arm)` : '—'),
        h('dt', {}, 'Muscle effort needed'), h('dd', {}, Number.isFinite(n.forcePerUnitResistance) ? `${n.forcePerUnitResistance.toFixed(2)} × the resistive force (to balance it)` : '—')),
        n.cls ? h('p', { class: 'muted' }, LEVER_CLASS_NOTE[n.cls]) : '');
    }
    function showGoal() { goalText.textContent = `Challenge ${goal + 1} of ${GOALS.length}: ${GOALS[goal].text}`; }
    const check = button('Check my lever', () => {
      const n = leverNumbers(pos);
      if (GOALS[goal].ok(n.cls, n.mechanicalAdvantage)) {
        say(fb, 'pass', 'That works.');
        if (goal < GOALS.length - 1) { goal++; showGoal(); }
        else { ctx.complete('auto', `${GOALS.length} lever challenges`); say(fb, 'pass', 'All challenges done.', 'Finished'); }
      } else say(fb, 'fail', 'Not yet: look at which part is in the middle, and at the two arm lengths.');
    }, 'primary');
    ctx.root.append(canvas, h('div', { class: 'grid2' }, h('div', {}, ...sliders), readout), h('div', { class: 'card' }, goalText, check, fb));
    render(); showGoal();
  },
};
export default mod;
