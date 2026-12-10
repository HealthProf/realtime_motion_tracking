// The ten-item exercise analysis: draw a card (an exercise from the slides), try it, write your analysis,
// then compare with the key. Written answers cannot be marked by the app, so this step is self-confirmed.
import type { ActivityModule, Ctx } from '../activity';
import { mulberry32 } from '../algo/seededRandom';
import type { ExerciseCardParams } from '../schema';
import { button, h, say } from '../ui';

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const p = ctx.params as unknown as ExerciseCardParams;
    const done = new Set<string>();
    const picker = h('select', { id: 'card-pick' }, p.cards.map((c, i) => h('option', { value: i }, c.name)));
    const area = h('div', {});
    const fb = h('div', {});
    const draw = () => { picker.value = String(Math.floor(mulberry32(Date.now() >>> 0)() * p.cards.length)); show(); };
    function show() {
      const c = p.cards[Number(picker.value)];
      const inputs = p.items.map((it, i) => h('textarea', { id: `ans-${i}`, rows: 2, 'aria-label': it }));
      const keyRows = h('tbody', {});
      const keyTable = h('table', { class: 'plain', hidden: true }, h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', {}, 'Your answer'), h('th', {}, 'Key'))), keyRows);
      const reveal = button('Compare with the key', () => {
        const filled = inputs.filter((x) => x.value.trim().length >= 2).length;
        if (filled < p.items.length) return say(fb, 'info', `Write something for every item first (${p.items.length - filled} left). It is fine to be unsure.`);
        keyRows.replaceChildren(...p.items.map((it, i) => h('tr', {}, h('th', { scope: 'row' }, `${i + 1}. ${it}`), h('td', {}, inputs[i].value), h('td', {}, c.key[i]))));
        keyTable.hidden = false;
        fb.replaceChildren();
        confirm.hidden = false;
      }, 'primary');
      const confirm = h('div', { hidden: true }, h('p', {}, 'Compare your answers with the key and fix anything you missed in your notes.'),
        button('I compared my analysis with the key', () => {
          done.add(c.id);
          ctx.complete('self', `analysed: ${[...done].map((id) => p.cards.find((x) => x.id === id)!.name).join(', ')}`);
          say(fb, 'pass', 'Recorded. Draw another card if you have time.', 'Done');
        }, 'primary'));
      area.replaceChildren(h('div', { class: 'card' },
        h('h3', {}, c.name), c.equipment ? h('p', { class: 'muted' }, `Equipment: ${c.equipment}`) : '',
        h('p', {}, 'Try the exercise a few times (mover), then write the analysis together (narrator). Working alone is fine too.'),
        h('ol', {}, p.items.map((it, i) => h('li', { class: 'field' }, h('label', { for: `ans-${i}` }, it), inputs[i]))),
        reveal, keyTable, confirm));
    }
    picker.addEventListener('change', show);
    ctx.root.append(h('div', { class: 'row' }, h('label', { for: 'card-pick' }, 'Exercise card'), picker, button('Draw a random card', draw)), area, fb);
    show();
  },
};
export default mod;
