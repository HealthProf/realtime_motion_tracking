// Kinetic chain checkpoints: is each joint a "stable" or a "mobile" link, and what goes wrong when it
// does not do its job? (Muscular Work and the Kinetic Chain slides.)
import type { ActivityModule, Ctx } from '../activity';
import type { CheckpointParams } from '../schema';
import { button, h, say } from '../ui';
import { matchTable } from './matchUtil';

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const p = ctx.params as unknown as CheckpointParams;
    const sm = matchTable('cp-kind', { title: 'Stable (S) or mobile (M)?', rows: p.joints.map((j) => ({ left: j.name, right: j.kind === 'stable' ? 'Stable' : 'Mobile' })) });
    const mal = matchTable('cp-mal', { title: 'Which problem shows up at each checkpoint?', rows: p.joints.map((j) => ({ left: j.name, right: j.malfunction })) });
    const fb = h('div', {});
    ctx.root.append(
      h('p', {}, 'In a healthy kinetic chain, stable and mobile links alternate from the foot to the head. Work from the ground up.'),
      h('div', { class: 'grid2' }, h('section', { class: 'card' }, sm.el), h('section', { class: 'card' }, mal.el)),
      button('Check', () => {
        const [a, b1] = sm.check(), [c, b2] = mal.check();
        if (b1 + b2) return say(fb, 'info', `Answer every row first (${b1 + b2} left).`);
        const all = a + c, of = sm.size + mal.size;
        if (all === of) { say(fb, 'pass', 'All right. Notice how stable and mobile alternate up the chain.'); ctx.complete('auto', `${of} of ${of}`); }
        else say(fb, 'fail', `${all} of ${of} right. Fix the ones marked and check again.`);
      }, 'primary'), fb);
  },
};
export default mod;
