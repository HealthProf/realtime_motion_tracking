// The in-class table from the Planes and Axes slides: plane and axis for ten movements, then the
// team acronym (Flexion/Extension, Abduction/Adduction, Twist/Rotate).
import type { ActivityModule, Ctx } from '../activity';
import { AXIS_LABEL, CLIP_BY_ID, clipPose, MOVEMENT_TABLE, PLANE_LABEL } from '../body/motions';
import { posePoints, type AxisId, type PlaneId } from '../body/skeleton';
import { createDummy } from '../dummy/controller';
import { button, h, say } from '../ui';

const PLANES: PlaneId[] = ['sagittal', 'frontal', 'transverse'];
const AXES: AxisId[] = ['mediolateral', 'anteroposterior', 'longitudinal'];

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    let showing = MOVEMENT_TABLE[0].clip, t = 0;
    const dv = createDummy({ label: 'The dummy showing a movement from the table', showViewButtons: false, build: () => ({ posed: posePoints(clipPose(CLIP_BY_ID[showing], t)), view: dv.view }) });
    const stop = dv.animate((s) => { t = s; });
    ctx.onCleanup(() => { stop(); dv.destroy(); });
    const showText = h('p', { class: 'muted', 'aria-live': 'polite' }, `Showing: ${CLIP_BY_ID[showing].label}`);
    const rows = MOVEMENT_TABLE.map((r) => {
      const ps = h('select', { 'aria-label': `Plane for ${r.movement}` }, h('option', { value: '' }, 'Plane…'), PLANES.map((p) => h('option', { value: p }, PLANE_LABEL[p])));
      const as = h('select', { 'aria-label': `Axis for ${r.movement}` }, h('option', { value: '' }, 'Axis…'), AXES.map((a) => h('option', { value: a }, AXIS_LABEL[a])));
      const mark = h('td', { 'aria-live': 'polite' });
      const show = button('Show me', () => { showing = r.clip; dv.setView(CLIP_BY_ID[r.clip].view); showText.textContent = `Showing: ${CLIP_BY_ID[r.clip].label}`; }, '', { 'aria-label': `Show ${r.movement} on the dummy` });
      return { r, ps, as, mark, tr: h('tr', {}, h('td', {}, `${r.n}. ${r.movement}`), h('td', {}, ps), h('td', {}, as), h('td', {}, show), mark) };
    });
    const fb = h('div', {});
    const check = button('Check the table', () => {
      let right = 0, blank = 0;
      for (const x of rows) {
        const c = CLIP_BY_ID[x.r.clip];
        if (!x.ps.value || !x.as.value) { blank++; x.mark.textContent = ''; continue; }
        const ok = x.ps.value === c.plane && x.as.value === c.axis;
        if (ok) right++;
        x.mark.replaceChildren(h('span', { class: ok ? 'step-done' : 'step-todo' }, ok ? '✓ right' : '✗ not yet'));
      }
      if (blank) return say(fb, 'info', `Fill in every row first (${blank} left).`);
      if (right === rows.length) {
        say(fb, 'pass', 'All ten right. Notice the pattern: flexion and extension are sagittal; abduction, adduction, lateral tilt, inversion and eversion are frontal; rotations are transverse.');
        acronym.hidden = false;
        ctx.complete('auto', 'table 10 of 10');
      } else say(fb, 'fail', `${right} of ${rows.length} right. Use "Show me" and walk around the dummy for the ones marked not yet.`);
    }, 'primary');
    const acr = h('input', { type: 'text', id: 'acronym', maxlength: 60, placeholder: 'e.g. a word or phrase from the letters' });
    const acrFb = h('div', {});
    const acronym = h('div', { class: 'card', hidden: true },
      h('h3', {}, 'Make your team acronym'),
      h('table', { class: 'plain' }, h('thead', {}, h('tr', {}, h('th', {}, 'Movements'), h('th', {}, 'Plane'), h('th', {}, 'Axis'))),
        h('tbody', {},
          h('tr', {}, h('td', {}, 'Flexion, Extension (F, E)'), h('td', {}, 'Sagittal (S)'), h('td', {}, 'Mediolateral (M)')),
          h('tr', {}, h('td', {}, 'Abduction, Adduction (A, A)'), h('td', {}, 'Frontal (F)'), h('td', {}, 'Anteroposterior (A)')),
          h('tr', {}, h('td', {}, 'Twist, Rotate (T, R)'), h('td', {}, 'Transverse (T)'), h('td', {}, 'Longitudinal (L)')))),
      h('div', { class: 'field' }, h('label', { for: 'acronym' }, 'Your acronym or memory phrase (share your favourite on the whiteboard)'), acr),
      button('Save my acronym', () => {
        if (acr.value.trim().length < 3) return say(acrFb, 'info', 'Write at least a few letters.');
        ctx.complete('auto', `table 10 of 10; acronym "${acr.value.trim()}"`);
        say(acrFb, 'pass', 'Saved. It will appear on your certificate.', 'Saved');
      }), acrFb);
    ctx.root.append(
      h('div', { class: 'two-col' },
        h('div', {}, h('table', { class: 'plain' }, h('thead', {}, h('tr', {}, h('th', {}, 'Movement'), h('th', {}, 'Plane'), h('th', {}, 'Axis'), h('th', {}, ''), h('th', {}, ''))), h('tbody', {}, rows.map((x) => x.tr))), check, fb),
        h('div', {}, dv.el, showText)),
      acronym);
  },
};
export default mod;
