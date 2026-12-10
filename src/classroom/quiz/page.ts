// The optional practice test page: take a test, see the marks and explanations, and look back at past
// attempts. Attempts stay in this browser and are not on the certificate.
import { AXIS_LABEL, CLIP_BY_ID, clipPose, PLANE_LABEL } from '../body/motions';
import { posePoints } from '../body/skeleton';
import { createDummy, type DummyView } from '../dummy/controller';
import type { ClassroomPack, Week } from '../schema';
import { button, feedback, h, say } from '../ui';
import { answerText, AXES, buildQuiz, grade, loadAttempts, PLANES, QUIZ, saveAttempt, type Answer, type Attempt, type QuizItem } from './engine';

interface Rendered {
  el: HTMLElement;
  read(): Answer;
  show(a: Answer): void;
  lock(): void;
  mark: HTMLElement;
}

function renderItem(item: QuizItem, i: number, dummies: DummyView[]): Rendered {
  const q = item.q, name = `qz-${i}`;
  const mark = h('div', {});
  const legend = h('legend', {}, h('span', { class: 'muted' }, `${i + 1}. `), q.prompt);
  const wrap = (...kids: (Node | string)[]) => h('fieldset', { class: 'quiz-item card' }, legend, ...kids, mark);

  if (q.type === 'mcq' || q.type === 'multi' || q.type === 'dummy') {
    const all = q.type === 'dummy' ? (q.ask === 'plane' ? PLANES.map((p) => PLANE_LABEL[p]) : AXES.map((a) => AXIS_LABEL[a])) : q.options;
    // Shown order: orig[k] is the index (into the question's own options) of the k-th option shown.
    const orig = item.order ?? all.map((_, j) => j);
    const labels = orig.map((j) => all[j]);
    const type = q.type === 'multi' ? 'checkbox' : 'radio';
    const inputs = labels.map((_, k) => h('input', { type, name, id: `${name}-${k}`, value: k }));
    const list = h('div', { class: 'choices-list' }, labels.map((o, j) => h('label', { for: `${name}-${j}`, class: 'choice-row' }, inputs[j], ' ', o)));
    const kids: Node[] = [];
    if (q.type === 'multi') kids.push(h('p', { class: 'muted' }, 'Choose all that apply.'));
    if (q.type === 'dummy') {
      const clip = CLIP_BY_ID[q.clip];
      let t = 0;
      const dv = createDummy({ label: 'The dummy doing a movement', view: clip?.view, build: () => ({ posed: posePoints(clip ? clipPose(clip, t) : {}), view: dv.view, span: clip?.pivotDof === 'body' ? 3 : 2.3 }) });
      const stop = dv.animate((s) => { t = s; });
      dummies.push({ ...dv, destroy: () => { stop(); dv.destroy(); } });
      kids.push(h('div', { class: 'quiz-dummy' }, dv.el));
    }
    return {
      el: wrap(...kids, list), mark,
      read: () => (q.type === 'multi' ? inputs.flatMap((x, k) => (x.checked ? [orig[k]] : [])) : (() => { const k = inputs.findIndex((x) => x.checked); return k < 0 ? null : orig[k]; })()),
      show: (a) => inputs.forEach((x, k) => { x.checked = Array.isArray(a) ? (a as number[]).includes(orig[k]) : a === orig[k]; }),
      lock: () => inputs.forEach((x) => { x.disabled = true; }),
    };
  }
  if (q.type === 'match') {
    const opts = item.options ?? q.rows.map((r) => r.right);
    const sels = q.rows.map((r, j) => h('select', { id: `${name}-${j}`, 'aria-label': `Match for ${r.left}` }, h('option', { value: '' }, 'Choose…'), opts.map((o) => h('option', { value: o }, o))));
    const table = h('table', { class: 'plain match' }, h('tbody', {}, q.rows.map((r, j) => h('tr', {}, h('th', { scope: 'row' }, h('label', { for: `${name}-${j}` }, r.left)), h('td', {}, sels[j])))));
    return {
      el: wrap(table), mark,
      read: () => (sels.every((s) => !s.value) ? null : sels.map((s) => s.value)),
      show: (a) => sels.forEach((s, j) => { s.value = Array.isArray(a) ? String((a as string[])[j] ?? '') : ''; }),
      lock: () => sels.forEach((s) => { s.disabled = true; }),
    };
  }
  // numeric
  const input = h('input', { type: 'number', step: 'any', id: `${name}-n`, inputmode: 'decimal' });
  return {
    el: wrap(h('div', { class: 'row' }, h('label', { for: `${name}-n` }, 'Answer'), input, q.unit ? h('span', {}, q.unit) : null)), mark,
    read: () => (input.value.trim() === '' ? null : Number(input.value)),
    show: (a) => { input.value = typeof a === 'number' ? String(a) : ''; },
    lock: () => { input.disabled = true; },
  };
}

export function showQuiz(main: HTMLElement, pack: ClassroomPack, week: Week, announce: (m: string) => void): () => void {
  let dummies: DummyView[] = [];
  const clearDummies = () => { dummies.forEach((d) => d.destroy()); dummies = []; };
  const eligible = pack.questions.filter((q) => pack.weeks.some((w) => w.number <= week.number && w.sessions.some((s) => s.id === q.session))).length;
  const body = h('div', {});
  const history = h('div', {});

  function showHistory() {
    const list = loadAttempts(pack.course.id, week.id);
    history.replaceChildren(list.length
      ? h('section', { class: 'card' }, h('h3', {}, 'Your past attempts (this browser only)'),
        h('ul', {}, list.map((a) => h('li', {}, `${new Date(a.at).toLocaleString()}: ${fmt(a.score)} of ${a.of} `, button('Review', () => take(a.seed, a), 'link')))))
      : '');
  }
  const fmt = (x: number) => (Math.round(x * 10) / 10).toString();

  function take(seed: number, review?: Attempt) {
    clearDummies();
    const items = buildQuiz(pack, week, seed);
    const rendered = items.map((it, i) => renderItem(it, i, dummies));
    const result = h('div', { 'aria-live': 'polite' });
    const finish = (answers: Answer[], save: boolean) => {
      let score = 0;
      rendered.forEach((r, i) => {
        const q = items[i].q, s = grade(q, answers[i]);
        score += s;
        r.lock();
        const tone = s === 1 ? 'pass' : s > 0 ? 'unsure' : 'fail';
        const title = s === 1 ? 'Correct' : s > 0 ? `Part right (${Math.round(s * 100)} %)` : answers[i] === null ? 'Not answered' : 'Not yet';
        r.mark.replaceChildren(feedback(tone, h('span', {}, s === 1 ? '' : h('span', {}, h('strong', {}, 'Answer: '), answerText(q), '. '), q.explain), title));
      });
      submit.hidden = true;
      const msg = `${fmt(score)} of ${items.length}.`;
      say(result, score === items.length ? 'pass' : 'info', `${msg} Read the explanations, then try a new test: each one draws a fresh mix.`, 'Your score');
      announce(`Practice test score: ${msg}`);
      if (save) { saveAttempt(pack.course.id, { week: week.id, seed, at: Date.now(), score, of: items.length, answers }); showHistory(); }
      result.scrollIntoView({ block: 'nearest' });
    };
    const submit = button('Mark my test', () => {
      const answers = rendered.map((r) => r.read());
      const blank = answers.filter((a) => a === null).length;
      if (blank && !confirm(`${blank} question${blank > 1 ? 's are' : ' is'} not answered. Mark anyway?`)) return;
      finish(answers, true);
    }, 'primary');
    body.replaceChildren(
      h('p', { class: 'muted' }, review ? `Reviewing the attempt from ${new Date(review.at).toLocaleString()}.` : `${items.length} questions.`),
      ...rendered.map((r) => r.el),
      h('div', { class: 'row' }, submit, button('New test', () => { take(Date.now() >>> 0); body.scrollIntoView(); })),
      result);
    if (review) { rendered.forEach((r, i) => r.show(review.answers[i] ?? null)); finish(review.answers, false); }
    (body.querySelector('legend') as HTMLElement | null)?.focus?.();
  }

  main.replaceChildren(h('section', {},
    h('p', {}, h('a', { href: `#/w/${week.id}` }, `← Week ${week.number}`)),
    h('h2', {}, `Practice test: week ${week.number}`),
    h('p', {}, `Optional and private: it is not on your certificate and your instructor does not see it. Each test draws ${Math.min(QUIZ.size, eligible)} questions from this week and the weeks before (at least ${Math.round(QUIZ.currentShare * 100)} % from this week), so retake it as often as you like.`),
    eligible ? h('div', { class: 'row' }, button('Start a test', () => take(Date.now() >>> 0), 'primary')) : h('p', {}, 'There are no questions for this week yet.'),
    history, body));
  showHistory();
  return clearDummies;
}
