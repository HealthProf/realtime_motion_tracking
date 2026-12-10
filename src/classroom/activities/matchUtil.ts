// Shared pieces for matching and ordering exercises (one select per row, so it works with a keyboard and
// a screen reader; no drag and drop needed).
import { mulberry32, shuffle } from '../algo/seededRandom';
import { button, h } from '../ui';

export interface MatchSet { title: string; rows: { left: string; right: string }[] }

/** A matching table: pick the right-hand text for each left-hand item. */
export function matchTable(id: string, set: MatchSet, seed = Date.now() >>> 0) {
  const options = shuffle(set.rows.map((r) => r.right), mulberry32(seed));
  const rows = set.rows.map((r, i) => {
    const sel = h('select', { id: `${id}-${i}`, 'aria-label': `Match for ${r.left}` }, h('option', { value: '' }, 'Choose…'), options.map((o) => h('option', { value: o }, o)));
    const mark = h('td', {});
    return { r, sel, mark, tr: h('tr', {}, h('th', { scope: 'row' }, h('label', { for: `${id}-${i}` }, r.left)), h('td', {}, sel), mark) };
  });
  const el = h('table', { class: 'plain match' }, h('caption', { class: 'muted' }, set.title), h('tbody', {}, rows.map((x) => x.tr)));
  return {
    el,
    /** Marks each row; returns [right, blank]. */
    check(): [number, number] {
      let right = 0, blank = 0;
      for (const x of rows) {
        if (!x.sel.value) { blank++; x.mark.textContent = ''; continue; }
        const ok = x.sel.value === x.r.right;
        if (ok) right++;
        x.mark.replaceChildren(h('span', { class: ok ? 'step-done' : 'step-todo' }, ok ? '✓' : '✗ not yet'));
      }
      return [right, blank];
    },
    size: rows.length,
  };
}

/** Put items in order with Move up / Move down buttons. `correct` is the right order. */
export function orderList(id: string, correct: string[], ends: [string, string], announce: (m: string) => void, seed = Date.now() >>> 0) {
  let items = shuffle(correct, mulberry32(seed));
  if (items.every((x, i) => x === correct[i])) items = items.slice().reverse();
  const list = h('ol', { class: 'order-list', id });
  const render = (focusIdx = -1, dir: 'up' | 'down' = 'up') => {
    list.replaceChildren(...items.map((it, i) => {
      const up = button('↑', () => move(i, -1), '', { 'aria-label': `Move ${it} up`, disabled: i === 0 });
      const down = button('↓', () => move(i, 1), '', { 'aria-label': `Move ${it} down`, disabled: i === items.length - 1 });
      return h('li', { class: 'row' }, h('span', { style: 'min-width: 10rem' }, it), up, down);
    }));
    if (focusIdx >= 0) (list.children[focusIdx]?.querySelectorAll('button')[dir === 'up' ? 0 : 1] as HTMLButtonElement | undefined)?.focus();
  };
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    render(j, d < 0 ? 'up' : 'down');
    announce(`${items[j]} is now number ${j + 1}.`);
  };
  render();
  return {
    el: h('div', {}, h('p', { class: 'muted' }, `Top: ${ends[0]}. Bottom: ${ends[1]}.`), list),
    check: () => items.map((x, i) => x === correct[i]).filter(Boolean).length,
    size: correct.length,
  };
}
