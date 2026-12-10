// Small DOM builders. Text is always set as text (never parsed as HTML).
type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, string | number | boolean | EventListener | undefined | null>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export type Tone = 'pass' | 'fail' | 'info' | 'unsure';
const ICON: Record<Tone, string> = { pass: '✓', fail: '✗', info: 'ℹ', unsure: '?' };
const WORD: Record<Tone, string> = { pass: 'Correct', fail: 'Not yet', info: 'Note', unsure: 'Not sure' };

/** A feedback message with an icon and a word as well as a colour. */
export function feedback(tone: Tone, text: string | Node, title = WORD[tone]): HTMLElement {
  return h('div', { class: `fb fb-${tone}`, role: 'status' }, h('span', { class: 'fb-icon', 'aria-hidden': 'true' }, ICON[tone]), h('div', {}, h('strong', {}, title, ': '), text));
}

/** Replaces the contents of `slot` with a feedback message. */
export function say(slot: HTMLElement, tone: Tone, text: string | Node, title?: string): void {
  slot.replaceChildren(feedback(tone, text, title));
}

/** A radio-button question. Returns the fieldset and a getter for the chosen index (-1 if none). */
export function radios(name: string, legend: string, options: string[]): { el: HTMLFieldSetElement; value: () => number; set: (i: number) => void; disable: (d: boolean) => void } {
  const inputs = options.map((_, i) => h('input', { type: 'radio', name, value: i, id: `${name}-${i}` }));
  const el = h('fieldset', { class: 'choices-list' }, h('legend', {}, legend), options.map((o, i) => h('label', { for: `${name}-${i}`, class: 'choice-row' }, inputs[i], ' ', o)));
  return {
    el,
    value: () => inputs.findIndex((x) => x.checked),
    set: (i) => inputs.forEach((x, j) => { x.checked = i === j; }),
    disable: (d) => inputs.forEach((x) => { x.disabled = d; }),
  };
}

/** A <select> with a blank first option. */
export function select(id: string, label: string, options: string[], placeholder = 'Choose…'): { wrap: HTMLElement; el: HTMLSelectElement } {
  const el = h('select', { id }, h('option', { value: '' }, placeholder), options.map((o, i) => h('option', { value: i }, o)));
  return { wrap: h('div', { class: 'field' }, h('label', { for: id }, label), el), el };
}

export const button = (text: string, onclick: () => void, cls = '', attrs: Attrs = {}) => h('button', { type: 'button', class: cls, onclick: onclick as EventListener, ...attrs }, text);

/** "I did it" button for steps the app cannot check. */
export function selfConfirm(label: string, onDone: () => void): HTMLElement {
  return h('div', { class: 'self-confirm' }, button(label, onDone, 'primary'));
}
