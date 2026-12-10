// Name the plane and the axis of each animated dummy movement.
import type { ActivityModule, Ctx } from '../activity';
import { mulberry32, shuffle } from '../algo/seededRandom';
import { AXIS_LABEL, CLIPS, CLIP_BY_ID, clipPose, PLANE_LABEL } from '../body/motions';
import { posePoints, type AxisId, type PlaneId } from '../body/skeleton';
import { createDummy } from '../dummy/controller';
import { button, h, radios, say } from '../ui';

const PLANES: PlaneId[] = ['sagittal', 'frontal', 'transverse'];
const AXES: AxisId[] = ['mediolateral', 'anteroposterior', 'longitudinal'];

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const pool = Array.isArray(ctx.params.clips) ? (ctx.params.clips as string[]).filter((id) => CLIP_BY_ID[id]) : CLIPS.map((c) => c.id);
    const n = Math.min(pool.length, typeof ctx.params.count === 'number' ? ctx.params.count : 8);
    let order = shuffle(pool, mulberry32(Date.now() >>> 0)).slice(0, n);
    let i = 0, right = 0, t = 0, firstTry = true;
    const clip = () => CLIP_BY_ID[order[i]];
    const dv = createDummy({ label: 'The dummy doing a movement', build: () => ({ posed: posePoints(clipPose(clip(), t)), view: dv.view, span: clip().pivotDof === 'body' ? 3 : 2.3 }) });
    const stop = dv.animate((s) => { t = s; });
    ctx.onCleanup(() => { stop(); dv.destroy(); });
    const head = h('h3', {}), rp = h('div', {}), ra = h('div', {}), fb = h('div', {}), nav = h('div', { class: 'row' });
    let pr = radios('clip-plane', 'Plane', PLANES.map((p) => PLANE_LABEL[p])), ar = radios('clip-axis', 'Axis', AXES.map((a) => AXIS_LABEL[a]));
    function load() {
      firstTry = true; fb.replaceChildren(); nav.replaceChildren();
      head.textContent = `Movement ${i + 1} of ${order.length}`;
      pr = radios(`clip-plane-${i}`, 'Which plane is this movement in?', PLANES.map((p) => PLANE_LABEL[p]));
      ar = radios(`clip-axis-${i}`, 'Which axis does it turn about?', AXES.map((a) => AXIS_LABEL[a]));
      rp.replaceChildren(pr.el); ra.replaceChildren(ar.el);
      dv.setView(clip().view);
    }
    const check = button('Check', () => {
      const c = clip(), p = pr.value(), a = ar.value();
      if (p < 0 || a < 0) return say(fb, 'info', 'Choose a plane and an axis.');
      const ok = PLANES[p] === c.plane && AXES[a] === c.axis;
      if (ok) {
        if (firstTry) right++;
        say(fb, 'pass', `${c.label}: ${PLANE_LABEL[c.plane].toLowerCase()}, ${AXIS_LABEL[c.axis].toLowerCase()}.`);
        nav.replaceChildren(i < order.length - 1 ? button('Next →', () => { i++; load(); }, 'primary') : button('Finish', () => {
          ctx.complete('auto', `${right} of ${order.length} right first time`);
          say(fb, 'pass', `${right} of ${order.length} right first time.`, 'Finished');
          nav.replaceChildren(button('New set', () => { order = shuffle(pool, mulberry32(Date.now() >>> 0)).slice(0, n); i = 0; right = 0; load(); }));
        }, 'primary'));
      } else {
        firstTry = false;
        const planeOk = PLANES[p] === c.plane;
        say(fb, 'fail', planeOk ? 'The plane is right. The axis is always perpendicular to the plane: try the axis again.' : 'Not that plane. Walk around the dummy (drag it) until the limb sweeps flat across the screen: you are then looking along the axis, and the plane faces you.');
      }
    }, 'primary');
    ctx.root.append(h('div', { class: 'two-col' }, dv.el, h('div', {}, head, rp, ra, check, fb, nav)));
    load();
  },
};
export default mod;
