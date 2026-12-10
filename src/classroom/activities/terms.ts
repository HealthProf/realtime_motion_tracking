// Key terms: match each term to its meaning; put items in order (e.g. viscosity, high to low).
import type { ActivityModule, Ctx } from '../activity';
import type { TermsParams } from '../schema';
import { button, h, say } from '../ui';
import { matchTable, orderList } from './matchUtil';

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const p = ctx.params as unknown as TermsParams;
    const tables = p.sets.map((s, i) => matchTable(`terms-${i}`, { title: s.title, rows: s.items.map((it) => ({ left: it.term, right: it.def })) }));
    const order = p.order ? orderList('terms-order', p.order.items, p.order.ends, ctx.announce) : null;
    const fb = h('div', {});
    const check = button('Check my answers', () => {
      let right = 0, blank = 0, total = 0;
      for (const t of tables) { const [r, b] = t.check(); right += r; blank += b; total += t.size; }
      if (blank) return say(fb, 'info', `Answer every row first (${blank} left).`);
      const ordRight = order ? order.check() : 0, ordTotal = order?.size ?? 0;
      const all = right + ordRight, of = total + ordTotal;
      if (all === of) {
        say(fb, 'pass', `All ${of} right.`);
        ctx.complete('auto', `${of} of ${of}`);
      } else say(fb, 'fail', `${all} of ${of} right${order ? ` (order: ${ordRight} of ${ordTotal} in the right place)` : ''}. Fix the ones marked and check again.`);
    }, 'primary');
    ctx.root.append(
      ...p.sets.map((s, i) => h('section', { class: 'card' }, h('h3', {}, s.title), tables[i].el)),
      p.order ? h('section', { class: 'card' }, h('h3', {}, p.order.title), h('p', {}, p.order.instruction), order!.el) : '',
      check, fb);
  },
};
export default mod;
