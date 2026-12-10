// Camera plane activities. Guided: one plane at a time, the app tells you how to stand. Free: you are given
// a plane or an axis, choose a movement and how to stand yourself, and the app says whether it was right.
import type { Ctx, Method } from '../activity';
import type { PlaneResult } from '../algo/planeClassify';
import { CLIP_BY_ID, clipPose, PLANE_DIVIDES, PLANE_LABEL, AXIS_LABEL } from '../body/motions';
import { AXIS_OF, DOF_BY_ID, posePoints, dofAxis, JOINT_POINT, type PlaneId } from '../body/skeleton';
import { createDummy } from '../dummy/controller';
import { PLANE_PATTERN_NAME } from '../palette';
import { cameraPanel } from '../runtime/cameraPanel';
import { FACE_FOR, HOW_TO_STAND, PlaneAttempt, PLANE_MOVEMENTS, planeAndAxis, planeSim, type PlaneMovement } from '../runtime/planeRunner';
import { button, h, radios, say, select } from '../ui';

const PLANES: PlaneId[] = ['frontal', 'sagittal', 'transverse'];
const DEMO_CLIP: Record<PlaneId, string> = { frontal: 'shoulder-aa', sagittal: 'shoulder-fe', transverse: 'trunk-rot' };

interface Prompt { plane: PlaneId; by: 'plane' | 'axis' }
const promptText = (p: Prompt) => (p.by === 'plane' ? `a movement in the ${PLANE_LABEL[p.plane].toLowerCase()}` : `a movement about the ${AXIS_LABEL[AXIS_OF[p.plane]].toLowerCase()}`);

/** A small dummy showing a movement in a plane with the plane drawn through the joint. */
function planePreview(plane: PlaneId, label: string) {
  const clip = CLIP_BY_ID[DEMO_CLIP[plane]];
  let t = 0;
  const d = DOF_BY_ID[clip.pivotDof];
  const dv = createDummy({
    label, view: clip.view, showViewButtons: false,
    build: () => {
      const posed = posePoints(clipPose(clip, t));
      const at = posed.points[JOINT_POINT[d.joint](d.side)];
      return { posed, view: clip.view, sheets: [{ plane, centre: at, normal: dofAxis(posed, d), size: 0.8, label: PLANE_LABEL[plane] }] };
    },
  });
  const stop = dv.animate((s) => { t = s; });
  return { el: dv.el, stop: () => { stop(); dv.destroy(); } };
}

export function mountPlaneCamera(ctx: Ctx, mode: 'guided' | 'free'): void {
  const status: Record<string, { method: Method; text: string } | undefined> = {};
  const prompts: Prompt[] = mode === 'guided'
    ? PLANES.map((plane) => ({ plane, by: 'plane' }))
    : [{ plane: 'sagittal', by: 'plane' }, { plane: 'frontal', by: 'axis' }, { plane: 'frontal', by: 'plane' }, { plane: 'sagittal', by: 'axis' }, { plane: 'transverse', by: 'axis' }];
  const key = (i: number) => `${i}`;
  let current = 0;
  let move: PlaneMovement | null = null;
  let attempt: PlaneAttempt | null = null;
  let preview: { el: HTMLElement; stop: () => void } | null = null;
  ctx.onCleanup(() => preview?.stop());

  const steps = h('ol', { class: 'chips', 'aria-label': 'Steps' });
  const card = h('div', { class: 'card' });
  const phaseText = h('p', { class: 'big-number', 'aria-live': 'assertive' });
  const result = h('div', {});
  const after = h('div', { class: 'row' });

  const panel = cameraPanel(ctx, {
    inView: 'the body parts named for your movement',
    setup: ['Stand 2 to 3 metres from the camera with room to move.', 'Good light in front of you, not behind you.'],
    hooks: { onFrame: (f) => attempt?.frame(f) },
    simScript: planeSim(() => move, () => attempt, () => (mode === 'guided' ? FACE_FOR[prompts[current].plane] : 'auto')),
    alternative: { label: 'I can’t do this movement: use the dummy instead', run: () => showAlternative() },
    onUnavailable: () => offerSelf('The camera is not available.'),
  });

  function renderSteps() {
    steps.replaceChildren(...prompts.map((p, i) => {
      const s = status[key(i)];
      return h('li', {}, button(`${i + 1}. ${mode === 'guided' ? PLANE_LABEL[p.plane] : promptText(p)}${s ? ' ✓' : ''}`, () => select_(i), 'chip', { 'aria-pressed': String(i === current), 'aria-label': `Step ${i + 1}${s ? ', done' : ''}` }));
    }));
  }

  function finishIfDone() {
    if (!prompts.every((_, i) => status[key(i)])) return;
    const checkable = prompts.map((p, i) => ({ p, s: status[key(i)]! })).filter((x) => x.p.plane !== 'transverse');
    const methods = checkable.map((x) => x.s.method);
    const method: Method = methods.includes('self') ? 'self' : methods.includes('alt') ? 'alt' : methods.includes('demo') ? 'demo' : 'auto';
    const detail = prompts.map((p, i) => `${mode === 'guided' ? PLANE_LABEL[p.plane] : promptText(p)}: ${status[key(i)]!.text}`).join('; ');
    ctx.complete(method, detail);
    say(result, 'pass', mode === 'guided' ? 'All three planes done. Next, try it without the guides.' : 'All done. You can tell the planes and axes apart without help.', 'Finished');
  }

  function mark(method: Method, text: string) {
    status[key(current)] = { method, text };
    renderSteps();
    after.replaceChildren(current < prompts.length - 1 ? button('Next step →', () => select_(current + 1), 'primary') : h('span', {}));
    finishIfDone();
  }

  function offerSelf(reason: string) {
    after.replaceChildren(button('I did the movement: mark this step done', () => mark('self', 'self-confirmed'), 'primary'), h('span', { class: 'muted' }, reason));
  }

  function onResult(r: PlaneResult) {
    const p = prompts[current];
    phaseText.textContent = '';
    const facing = r.facing?.plane;
    if (r.verdict === 'pass' && r.plane === p.plane) {
      say(result, 'pass', `${r.reason} That is the ${planeAndAxis(p.plane).toLowerCase()}.`);
      ctx.announce(`Correct: ${PLANE_LABEL[p.plane]}.`);
      mark(panel.autoMethod(), panel.autoMethod() === 'demo' ? 'demo' : 'auto-checked');
    } else if (r.verdict === 'pass' && r.plane) {
      say(result, 'fail', `That movement was in the ${planeAndAxis(r.plane).toLowerCase()}, not the ${PLANE_LABEL[p.plane].toLowerCase()}. ${mode === 'free' ? `Think about which axis the ${PLANE_LABEL[p.plane].toLowerCase()} turns about, and stand so the camera looks along it.` : ''}`);
      after.replaceChildren(button('Try again', () => go(), 'primary'));
    } else if (r.verdict === 'fail') {
      const why = mode === 'free' && facing && facing !== p.plane
        ? ` You were standing with your ${PLANE_LABEL[facing].toLowerCase()} facing the camera. For ${promptText(p)}, stand so the camera looks along the ${AXIS_LABEL[AXIS_OF[p.plane]].toLowerCase()}.`
        : ` Keep the movement flat across the picture and try again.`;
      say(result, 'fail', r.reason + why);
      after.replaceChildren(button('Try again', () => go(), 'primary'), button('The app got it wrong: mark it done myself', () => mark('self', 'self-confirmed after a camera "not yet"'), 'link'));
    } else {
      say(result, 'unsure', `${r.reason} You can try again, or mark it done yourself if you are sure.`);
      after.replaceChildren(button('Try again', () => go(), 'primary'), button('I did it: mark it done myself', () => mark('self', 'self-confirmed (camera unsure)'), ''));
    }
  }

  function go() {
    if (!panel.stage.running) { say(result, 'info', 'Start the camera first (button above).', 'Camera'); return; }
    result.replaceChildren(); after.replaceChildren();
    const target = mode === 'guided' ? FACE_FOR[prompts[current].plane] : null;
    attempt = new PlaneAttempt(target, {
      phase: (_, text) => { phaseText.textContent = text; },
      result: onResult,
    }, () => panel.stage.mirrored);
    attempt.begin();
  }

  function showAlternative() {
    const p = prompts[current];
    attempt?.cancel();
    const r = radios(`alt-${current}`, 'Which plane is the dummy moving in?', PLANES.map((x) => PLANE_LABEL[x]));
    const fb = h('div', {});
    const pv = planePreview(p.plane, `The dummy doing ${CLIP_BY_ID[DEMO_CLIP[p.plane]].label.toLowerCase()}`);
    ctx.onCleanup(pv.stop);
    result.replaceChildren(h('div', { class: 'card' }, h('h3', {}, 'Alternative: watch the dummy'), pv.el, r.el,
      button('Check', () => {
        const i = r.value();
        if (i < 0) return say(fb, 'info', 'Choose a plane first.');
        if (PLANES[i] === p.plane) { say(fb, 'pass', `${PLANE_LABEL[p.plane]}: it turns about the ${AXIS_LABEL[AXIS_OF[p.plane]].toLowerCase()}.`); mark('alt', 'dummy alternative'); }
        else say(fb, 'fail', 'Look at which way the limb sweeps compared with the drawn plane, and try again.');
      }, 'primary'), fb));
  }

  function select_(i: number) {
    current = i;
    attempt?.cancel(); attempt = null;
    preview?.stop(); preview = null;
    result.replaceChildren(); after.replaceChildren(); phaseText.textContent = '';
    renderSteps();
    const p = prompts[i];
    const moves = PLANE_MOVEMENTS.filter((m) => (mode === 'guided' ? m.plane === p.plane : true));
    const sel = select(`move-${i}`, mode === 'guided' ? 'Choose a movement' : 'Choose your movement', moves.map((m) => m.label));
    move = moves[0];
    sel.el.value = '0';
    sel.el.addEventListener('change', () => { move = moves[Number(sel.el.value)] ?? null; });
    if (mode === 'guided') {
      preview = planePreview(p.plane, `The dummy showing the ${PLANE_LABEL[p.plane].toLowerCase()}`);
      const transverse = p.plane === 'transverse';
      card.replaceChildren(
        h('h3', {}, `${PLANE_LABEL[p.plane]} and the ${AXIS_LABEL[AXIS_OF[p.plane]].toLowerCase()}`),
        h('div', { class: 'two-col' },
          h('div', {},
            h('p', {}, `The ${PLANE_LABEL[p.plane].toLowerCase()} divides the body into ${PLANE_DIVIDES[p.plane]} halves. Movements in it turn about the ${AXIS_LABEL[AXIS_OF[p.plane]].toLowerCase()}, which is perpendicular to the plane. It is drawn as a ${PLANE_PATTERN_NAME[p.plane]}.`),
            h('p', {}, h('strong', {}, 'How to stand: '), HOW_TO_STAND[p.plane]),
            sel.wrap,
            transverse
              ? h('div', {}, h('p', { class: 'muted' }, 'Do the movement a few times, slowly, then mark it done.'), button('I did it: mark this plane done', () => mark('self', 'self-confirmed (the camera cannot check transverse movements)'), 'primary'))
              : button(`Check my ${PLANE_LABEL[p.plane].toLowerCase()} movement`, () => go(), 'primary')),
          preview.el));
    } else {
      card.replaceChildren(
        h('h3', {}, `Show me ${promptText(p)}`),
        h('p', { class: 'muted' }, 'No guides this time: choose a movement and decide how to stand so the camera can see it. Then press Check.'),
        sel.wrap,
        p.plane === 'transverse'
          ? h('div', {}, h('p', {}, 'The camera cannot check movements about this axis from the front or side. Do one, and choose its plane below to finish this step.'), transverseQuiz())
          : button('Check my movement', () => go(), 'primary'));
    }
    if (ctx.previous) say(result, 'info', 'You finished this activity before. You can do it again for practice.', 'Already done');
  }

  function transverseQuiz() {
    const r = radios(`tq-${current}`, 'The movement you did turned about the longitudinal axis. Which plane was it in?', PLANES.map((x) => PLANE_LABEL[x]));
    const fb = h('div', {});
    return h('div', {}, r.el, button('Check', () => {
      if (PLANES[r.value()] === 'transverse') { say(fb, 'pass', 'Transverse plane, longitudinal axis (like a twist).'); mark('self', 'self-confirmed with the right plane'); }
      else say(fb, 'fail', 'The longitudinal axis runs head to toe; the plane perpendicular to it divides the body into upper and lower halves.');
    }, 'primary'), fb);
  }

  ctx.root.append(steps, card, panel.el, phaseText, result, after);
  select_(0);
}
