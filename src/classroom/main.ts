// Classroom page: class code gate, list of weeks, and the in-class activities for each session.
import './classroom.css';
import { METHOD_LABEL, type Ctx } from './activity';
import { rememberCode, rememberedCode, unlock, NoPackError, WrongCodeError } from './pack';
import { ProgressStore } from './progress';
import { ACTIVITIES, GROUPING_LABEL } from './registry';
import type { ActivityRef, ClassroomPack, Session, Week } from './schema';
import { openKV } from './store';
import { button, h } from './ui';
import { registerServiceWorker } from '../ui/sw';

const main = document.getElementById('main')!;
const status = document.getElementById('status')!;
const announcer = document.getElementById('announce')!;
const sim = new URLSearchParams(location.search).get('sim');

let pack: ClassroomPack | null = null;
let store: ProgressStore | null = null;
let persistent = true;
let cleanups: (() => void)[] = [];

const announce = (msg: string) => { announcer.textContent = ''; window.setTimeout(() => { announcer.textContent = msg; }, 50); };
const fmtDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

function findActivity(id: string): { week: Week; session: Session; ref: ActivityRef; index: number } | null {
  for (const week of pack!.weeks) for (const session of week.sessions) {
    const index = session.activities.findIndex((a) => a.id === id);
    if (index >= 0) return { week, session, ref: session.activities[index], index };
  }
  return null;
}

function weekCounts(w: Week): { done: number; total: number } {
  const ids = w.sessions.flatMap((s) => s.activities.map((a) => a.id));
  if (w.challenge) ids.push(w.challenge.id);
  return { done: ids.filter((id) => store!.p.steps[id]).length, total: ids.length };
}

function setTitle(text: string) {
  document.title = `${text} · ${pack?.course.code ?? 'Classroom'}`;
}

/** Moves focus to the new page's heading so keyboard and screen reader users know the page changed. */
function focusHeading() {
  const h2 = main.querySelector('h2');
  if (h2) { h2.setAttribute('tabindex', '-1'); h2.focus({ preventScroll: false }); }
}

// ---- Gate ------------------------------------------------------------------------------------------

function showGate(message = '') {
  setTitle('Enter your class code');
  const input = h('input', { id: 'gate-code', type: 'text', autocapitalize: 'none', autocomplete: 'off', spellcheck: 'false', required: true });
  const remember = h('input', { id: 'gate-remember', type: 'checkbox', checked: true });
  const err = h('p', { class: 'error', role: 'alert', id: 'gate-error' }, message);
  const go = h('button', { type: 'submit', class: 'primary', id: 'gate-open' }, 'Open class');
  const form = h('form', { class: 'gate', autocomplete: 'off' },
    h('label', { for: 'gate-code' }, 'Class code'), input,
    h('label', { class: 'inline' }, remember, ' Remember the code on this device'),
    go, err);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    go.disabled = true; err.textContent = ''; status.textContent = 'Opening the class (this takes a few seconds)…';
    try {
      await open(input.value, remember.checked);
    } catch (ex) {
      err.textContent = ex instanceof WrongCodeError ? 'That code does not open this class. Check it and try again (capitals and extra spaces do not matter).' : (ex as Error).message;
      status.textContent = '';
      go.disabled = false;
      input.focus();
    }
  });
  main.replaceChildren(h('section', { class: 'narrow' },
    h('h2', {}, 'Enter your class code'),
    h('p', { class: 'muted' }, 'Your instructor gives you this code. It opens the weekly in-class activities on this device. Your progress stays on this device: nothing is uploaded.'),
    form));
  input.focus();
}

async function open(code: string, remember: boolean) {
  pack = await unlock(code);
  if (remember) rememberCode(code); else rememberCode(null);
  const kv = await openKV();
  persistent = kv.persistent;
  store = await ProgressStore.open(kv.kv, pack.course.id);
  status.textContent = persistent ? '' : 'This browser is blocking storage (a private window?). Your progress will be lost when you close the tab.';
  document.getElementById('course-title')!.textContent = `${pack.course.code} Classroom`;
  window.addEventListener('hashchange', route);
  route();
}

// ---- Home: weeks -------------------------------------------------------------------------------------

function showHome() {
  const c = pack!.course;
  setTitle('Weeks');
  const name = h('input', { id: 'student-name', type: 'text', autocomplete: 'name', value: store!.p.student, placeholder: 'First and last name' });
  name.addEventListener('change', () => void store!.setStudent(name.value).then(() => announce('Name saved.')));
  const weeks = pack!.weeks.map((w) => {
    const n = weekCounts(w);
    return h('li', {}, h('a', { class: 'week-card', href: `#/w/${w.id}` },
      h('span', { class: 'week-num' }, `Week ${w.number}`),
      h('span', { class: 'week-title' }, w.title),
      h('span', { class: 'muted' }, w.sessions.map((s) => `${fmtDate(s.date)}: ${s.deck}`).join(' · ')),
      h('span', { class: 'progress-line' }, progressBar(n.done, n.total), ` ${n.done} of ${n.total} done`)));
  });
  main.replaceChildren(h('section', {},
    h('h2', {}, c.title),
    c.welcome ? h('p', { class: 'lede' }, c.welcome) : null,
    h('div', { class: 'field name-field' }, h('label', { for: 'student-name' }, 'Your name (printed on your certificates)'), name),
    h('ul', { class: 'weeks' }, weeks),
    h('details', { class: 'small-print' }, h('summary', {}, 'About this page'),
      h('p', {}, 'Each week lists the in-class activities for each lecture. Do them solo, with a partner or in a group: a partner is never required, and a laptop camera filming yourself always works. Camera activities can be replaced by the on-screen dummy if you cannot do a movement.'),
      h('p', {}, 'When you finish a week, download the certificate (PDF) and upload it to Canvas. It lists what you did and how each step was completed. Practice tests are just for you: they are not on the certificate.'),
      h('p', {}, 'No video leaves this device. ', h('a', { href: 'methods.html#classroom' }, 'Methods and limitations')),
      h('p', {}, button('Forget the class code on this device', () => { rememberCode(null); location.hash = ''; location.reload(); }, 'link')))));
  focusHeading();
}

function progressBar(done: number, total: number) {
  return h('span', { class: 'bar', role: 'img', 'aria-label': `${done} of ${total} done` }, h('span', { class: 'bar-fill', style: `width:${total ? (100 * done) / total : 0}%` }));
}

// ---- Week ------------------------------------------------------------------------------------------

function stepStatus(id: string) {
  const r = store!.p.steps[id];
  return r ? h('span', { class: `step-done m-${r.method}` }, h('span', { 'aria-hidden': 'true' }, '✓ '), `Done (${METHOD_LABEL[r.method]})`) : h('span', { class: 'step-todo' }, 'Not done');
}

function showWeek(weekId: string) {
  const w = pack!.weeks.find((x) => x.id === weekId);
  if (!w) return notFound();
  setTitle(`Week ${w.number}`);
  const n = weekCounts(w);
  const sessions = w.sessions.map((s) => h('section', { class: 'session', 'aria-labelledby': `s-${s.id}` },
    h('h3', { id: `s-${s.id}` }, `${fmtDate(s.date)}: ${s.deck}`),
    h('p', { class: 'muted' }, s.summary),
    h('ol', { class: 'acts' }, s.activities.map((a) => {
      const info = ACTIVITIES[a.kind];
      return h('li', {}, h('a', { href: `#/a/${a.id}`, class: 'act' },
        h('span', { class: 'act-title' }, a.title),
        h('span', { class: 'act-meta' },
          info.camera ? h('span', { class: 'tag' }, 'Camera') : h('span', { class: 'tag' }, 'On screen'),
          info.grouping.map((g) => h('span', { class: 'tag tag-soft' }, GROUPING_LABEL[g])),
          a.minutes ? h('span', { class: 'tag tag-soft' }, `about ${a.minutes} min`) : null),
        stepStatus(a.id)));
    }))));
  const ch = w.challenge;
  main.replaceChildren(h('section', {},
    h('p', { class: 'crumbs' }, h('a', { href: '#/' }, 'All weeks')),
    h('h2', {}, `Week ${w.number}: ${w.title}`),
    h('p', { class: 'progress-line' }, progressBar(n.done, n.total), ` ${n.done} of ${n.total} done`),
    sessions,
    ch ? h('section', { class: 'session challenge-card' },
      h('h3', {}, 'Beyond class: ', ch.title),
      h('p', {}, ch.prompt),
      h('p', {}, h('a', { href: `#/c/${w.id}`, class: 'btn' }, 'Open the challenge'), ' ', stepStatus(ch.id))) : null,
    h('section', { class: 'session' },
      h('h3', {}, 'Practice test (optional)'),
      h('p', { class: 'muted' }, 'Questions from every week so far, with more from this one. Take it as often as you like. Your scores stay on this device and are not on the certificate.'),
      h('p', {}, h('a', { href: `#/q/${w.id}`, class: 'btn' }, 'Start a practice test'))),
    h('section', { class: 'session' },
      h('h3', {}, 'Certificate'),
      h('p', { class: 'muted' }, 'A PDF of what you completed this week, how each step was completed, and your challenge photos. Upload it to Canvas.'),
      certificateControls(w))));
  focusHeading();
}

function certificateControls(w: Week) {
  const msg = h('p', { role: 'status', class: 'muted' });
  const make = button('Download certificate (PDF)', async () => {
    if (!store!.p.student.trim()) {
      msg.textContent = 'Add your name on the All weeks page first: it is printed on the certificate.';
      return;
    }
    make.disabled = true; msg.textContent = 'Making the PDF…';
    try {
      const { downloadCertificate } = await import('./certificate');
      const file = await downloadCertificate(pack!, w, store!);
      msg.textContent = `Saved ${file}. Upload it to Canvas.`;
    } catch (e) {
      msg.textContent = `Could not make the PDF: ${(e as Error).message}`;
    } finally { make.disabled = false; }
  }, 'primary', { id: `cert-${w.id}` });
  return h('div', {}, make, msg);
}

// ---- Activity ----------------------------------------------------------------------------------------

async function showActivity(id: string) {
  const found = findActivity(id);
  if (!found) return notFound();
  const { week, session, ref, index } = found;
  const info = ACTIVITIES[ref.kind];
  setTitle(ref.title);
  const body = h('div', { class: 'activity-body' }, h('p', { class: 'muted' }, 'Loading…'));
  const record = h('div', { class: 'record', role: 'status' }, stepStatus(ref.id));
  const next = session.activities[index + 1];
  main.replaceChildren(h('section', { class: 'activity' },
    h('p', { class: 'crumbs' }, h('a', { href: '#/' }, 'All weeks'), ' › ', h('a', { href: `#/w/${week.id}` }, `Week ${week.number}`), ' › ', `${fmtDate(session.date)}: ${session.deck}`),
    h('h2', {}, ref.title),
    ref.intro ? h('p', { class: 'lede' }, ref.intro) : null,
    h('p', { class: 'act-meta' },
      info.grouping.map((g) => h('span', { class: 'tag tag-soft' }, GROUPING_LABEL[g])),
      h('span', { class: 'tag tag-soft' }, info.check),
      sim && info.camera ? h('span', { class: 'tag' }, 'Demo body (no camera)') : null),
    record,
    body,
    h('nav', { class: 'act-nav', 'aria-label': 'Activity navigation' },
      h('a', { href: `#/w/${week.id}`, class: 'btn' }, `Back to week ${week.number}`),
      next ? h('a', { href: `#/a/${next.id}`, class: 'btn' }, `Next: ${next.title} →`) : null)));
  focusHeading();
  const ctx: Ctx = {
    root: body, ref, pack: pack!, params: ref.params ?? {}, sim,
    previous: store!.p.steps[ref.id],
    complete: (method, detail) => {
      void store!.complete(ref.id, method, detail).then((changed) => {
        record.replaceChildren(stepStatus(ref.id));
        if (changed) announce(`Step recorded: ${METHOD_LABEL[method]}.`);
      });
    },
    announce,
    onCleanup: (fn) => cleanups.push(fn),
    go: (hash) => { location.hash = hash; },
  };
  try {
    const mod = (await info.load()).default;
    if (location.hash !== `#/a/${id}`) return; // the student moved on while it loaded
    body.replaceChildren();
    await mod.mount(ctx);
  } catch (e) {
    body.replaceChildren(h('p', { class: 'error' }, `This activity could not start: ${(e as Error).message}`));
  }
}

// ---- Router ------------------------------------------------------------------------------------------

function notFound() {
  main.replaceChildren(h('section', {}, h('h2', {}, 'Not found'), h('p', {}, 'That page is not in this class. ', h('a', { href: '#/' }, 'Back to all weeks'))));
  focusHeading();
}

function route() {
  for (const fn of cleanups.splice(0)) { try { fn(); } catch { /* keep going */ } }
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const [page, id] = parts;
  window.scrollTo(0, 0);
  if (!page) return showHome();
  if (page === 'w' && id) return showWeek(id);
  if (page === 'a' && id) return void showActivity(id);
  if (page === 'c' && id) return void import('./challenge').then((m) => {
    const w = pack!.weeks.find((x) => x.id === id);
    if (!w?.challenge) return notFound();
    setTitle(w.challenge.title);
    m.showChallenge(main, w, store!, announce);
    focusHeading();
  });
  if (page === 'q' && id) return void import('./quiz/page').then((m) => {
    const w = pack!.weeks.find((x) => x.id === id);
    if (!w) return notFound();
    setTitle(`Practice test, week ${w.number}`);
    cleanups.push(m.showQuiz(main, pack!, w, announce));
    focusHeading();
  });
  notFound();
}

// ---- Start -------------------------------------------------------------------------------------------

registerServiceWorker(() => { status.textContent = 'A new version of the site is ready: reload the page to use it.'; });

(async () => {
  const code = rememberedCode();
  if (!code) return showGate();
  status.textContent = 'Opening the class…';
  try {
    await open(code, true);
  } catch (e) {
    status.textContent = '';
    if (e instanceof WrongCodeError) { rememberCode(null); showGate('The saved code no longer opens this class. Your instructor may have changed it.'); }
    else if (e instanceof NoPackError) showGate(e.message);
    else showGate((e as Error).message);
  }
})();
