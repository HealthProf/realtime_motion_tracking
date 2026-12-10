// Sort forces into internal and external (Movement Concepts slides).
import type { ActivityModule, Ctx } from '../activity';
import { mulberry32, shuffle } from '../algo/seededRandom';
import type { ForceSortParams } from '../schema';
import { button, h, say } from '../ui';

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const p = ctx.params as unknown as ForceSortParams;
    const items = shuffle(p.items, mulberry32(Date.now() >>> 0));
    const rows = items.map((it, i) => {
      const name = `fs-${i}`;
      const mk = (v: 'internal' | 'external') => h('label', { class: 'choice-row' }, h('input', { type: 'radio', name, value: v }), v === 'internal' ? 'Internal' : 'External');
      const mark = h('span', {});
      return { it, name, mark, el: h('fieldset', { class: 'row' }, h('legend', {}, it.label), mk('internal'), mk('external'), mark) };
    });
    const fb = h('div', {});
    ctx.root.append(h('p', {}, 'Internal forces come from inside the body; external forces act on the body from outside it.'), ...rows.map((r) => r.el),
      button('Check', () => {
        let right = 0, blank = 0;
        for (const r of rows) {
          const v = (ctx.root.querySelector(`input[name="${r.name}"]:checked`) as HTMLInputElement | null)?.value;
          if (!v) { blank++; continue; }
          const ok = v === r.it.kind;
          if (ok) right++;
          r.mark.replaceChildren(h('span', { class: ok ? 'step-done' : 'step-todo' }, ok ? '✓' : `✗ ${r.it.why ?? 'not yet'}`));
        }
        if (blank) return say(fb, 'info', `Sort every item first (${blank} left).`);
        if (right === rows.length) { say(fb, 'pass', `All ${right} sorted correctly.`); ctx.complete('auto', `${right} of ${rows.length}`); }
        else say(fb, 'fail', `${right} of ${rows.length} right. Look at the ones marked and try again.`);
      }, 'primary'), fb);
  },
};
export default mod;
