// The levers practice worksheet: for each exercise pick the fulcrum, the prime movers, what is in the
// middle and the class, then see the answer key's reasoning.
import type { ActivityModule, Ctx } from '../activity';
import { mulberry32, shuffle } from '../algo/seededRandom';
import type { LeverWorksheetParams } from '../schema';
import { button, h, radios, say } from '../ui';

const MIDDLE = ['F (the fulcrum)', 'R (the resistive force)', 'M (the muscle effort)'];

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const p = ctx.params as unknown as LeverWorksheetParams;
    let i = 0, firstTry = 0, tries = 0;
    const area = h('div', {});
    const rand = mulberry32(Date.now() >>> 0);
    function load() {
      tries = 0;
      const x = p.exercises[i];
      const fOpts = shuffle([x.fulcrum, ...x.fulcrumChoices], rand);
      const mOpts = shuffle([...x.movers, ...x.moverChoices], rand);
      const fr = radios(`ws-f-${i}`, 'Where is the fulcrum (F)?', fOpts);
      const boxes = mOpts.map((m, k) => h('label', { class: 'choice-row' }, h('input', { type: 'checkbox', value: m, id: `ws-m-${i}-${k}` }), m));
      const mv = h('fieldset', { class: 'choices-list' }, h('legend', {}, 'Which muscles are the prime movers (agonists)? Choose all that apply.'), boxes);
      const mid = radios(`ws-mid-${i}`, 'Draw the lever: which part is in the middle?', MIDDLE);
      const cls = radios(`ws-c-${i}`, 'Which class is it?', ['Class 1', 'Class 2', 'Class 3']);
      const fb = h('div', {}), nav = h('div', { class: 'row' });
      const check = button('Check', () => {
        const f = fOpts[fr.value()], movers = boxes.map((b) => b.querySelector('input')!).filter((b) => b.checked).map((b) => b.value);
        if (fr.value() < 0 || !movers.length || mid.value() < 0 || cls.value() < 0) return say(fb, 'info', 'Answer all four parts.');
        tries++;
        const midPart = x.arrangement.trim().split(/\s+/)[1];
        const okF = f === x.fulcrum, okM = movers.length === x.movers.length && movers.every((m) => x.movers.includes(m));
        const okMid = ['F', 'R', 'M'][mid.value()] === midPart, okC = cls.value() + 1 === x.cls;
        const parts = [okF ? null : 'the fulcrum', okM ? null : 'the prime movers', okMid ? null : 'what is in the middle', okC ? null : 'the class'].filter(Boolean);
        if (!parts.length) {
          if (tries === 1) firstTry++;
          fb.replaceChildren(h('div', {},
            h('div', { class: 'fb fb-pass', role: 'status' }, h('span', { class: 'fb-icon', 'aria-hidden': 'true' }, '✓'), h('div', {}, h('strong', {}, 'Correct: '), `Class ${x.cls}.`)),
            h('dl', { class: 'kv' },
              h('dt', {}, 'Rigid body (lever)'), h('dd', {}, x.rigidBody),
              h('dt', {}, 'Fulcrum'), h('dd', {}, x.fulcrum),
              h('dt', {}, 'Prime movers'), h('dd', {}, x.movers.join(', ')),
              h('dt', {}, 'Resistance'), h('dd', {}, x.resistance),
              h('dt', {}, 'Diagram'), h('dd', { class: 'eq' }, x.arrangement.replace(/F/g, '^').split(/\s+/).join(' — ')),
              h('dt', {}, 'Reasoning'), h('dd', {}, x.reasoning)),
            x.note ? h('div', { class: 'fb fb-info' }, h('span', { class: 'fb-icon', 'aria-hidden': 'true' }, 'ℹ'), h('div', {}, h('strong', {}, 'Note: '), x.note)) : ''));
          nav.replaceChildren(i < p.exercises.length - 1 ? button('Next exercise →', () => { i++; load(); }, 'primary') : button('Finish', () => {
            ctx.complete('auto', `${firstTry} of ${p.exercises.length} right first time`);
            say(fb, 'pass', `Worksheet finished: ${firstTry} of ${p.exercises.length} right first time.`, 'Finished');
            nav.replaceChildren(button('Start again', () => { i = 0; firstTry = 0; load(); }));
          }, 'primary'));
        } else say(fb, 'fail', `Check ${parts.join(', ')}. Hints: the fulcrum is always a joint; M goes at the insertion of the agonist; R is often gravity acting at the centre of mass.`);
      }, 'primary');
      area.replaceChildren(h('div', { class: 'card' },
        h('h3', {}, `${i + 1} of ${p.exercises.length}: ${x.name}`),
        h('p', {}, x.description),
        fr.el, mv, mid.el, cls.el, check, fb, nav));
    }
    ctx.root.append(h('p', { class: 'muted' }, 'Work alone, with a partner or in a trio. Try each exercise with your own body as you answer.'), area);
    load();
  },
};
export default mod;
