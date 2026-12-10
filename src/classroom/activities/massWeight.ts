// Mass versus weight. Mass (kg) measures inertia and is the same everywhere; weight is the force of
// gravity on that mass, W = m x g (newtons), so it changes with g. On the ground and standing still, the
// ground pushes up with a force equal to body weight; while accelerating (jumping, landing) it does not.
import type { ActivityModule, Ctx } from '../activity';
import { button, h, radios, say } from '../ui';

const PLACES = [
  { name: 'Earth', g: 9.81 },
  { name: 'Moon', g: 1.62 },
  { name: 'Mars', g: 3.71 },
  { name: 'Jupiter (cloud tops)', g: 24.79 },
  // Not the space station: in orbit gravity is still about 90 % of Earth's; astronauts float because they are falling.
  { name: 'Deep space, far from any planet', g: 0 },
];

const mod: ActivityModule = {
  mount(ctx: Ctx) {
    const mass = h('input', { type: 'range', min: 20, max: 150, step: 1, value: 70, id: 'mw-mass' });
    const place = h('select', { id: 'mw-place' }, PLACES.map((p, i) => h('option', { value: i }, p.name)));
    const out = h('dl', { class: 'kv', 'aria-live': 'polite' });
    const render = () => {
      const m = Number(mass.value), p = PLACES[Number(place.value)];
      const w = m * p.g;
      out.replaceChildren(
        h('dt', {}, 'Mass'), h('dd', { class: 'big-number' }, `${m} kg`),
        h('dt', {}, 'g here'), h('dd', {}, `${p.g.toFixed(2)} m/s²`),
        h('dt', {}, 'Weight'), h('dd', { class: 'big-number' }, `${w.toFixed(0)} N`),
        h('dt', {}, 'Equation'), h('dd', { class: 'eq' }, `W = m × g = ${m} × ${p.g.toFixed(2)} = ${w.toFixed(0)} N`),
        h('dt', {}, 'Inertia'), h('dd', {}, p.g === 0 ? 'Almost no weight here, but it is just as hard to start or stop your body moving: mass (inertia) has not changed.' : 'Same mass, so it is just as hard to start or stop moving it sideways as on Earth.'));
    };
    mass.addEventListener('input', render); place.addEventListener('change', render);
    const q1 = radios('mw-q1', 'An astronaut with a mass of 80 kg goes to the Moon. Which changes?', ['Mass only', 'Weight only', 'Both mass and weight', 'Neither']);
    const q2 = radios('mw-q2', 'A running back is hard to stop. Which property is this mostly about?', ['Weight', 'Inertia (mass)', 'Viscosity', 'Friction']);
    const q3 = radios('mw-q3', 'When is the ground reaction force under you equal to your body weight?', ['Always', 'Only when standing still (not accelerating)', 'Only when jumping', 'Never']);
    const fb = h('div', {});
    ctx.root.append(
      h('div', { class: 'grid2' },
        h('div', { class: 'card' },
          h('div', { class: 'field' }, h('label', { for: 'mw-mass' }, 'Mass (kg)'), mass),
          h('div', { class: 'field' }, h('label', { for: 'mw-place' }, 'Where?'), place), out),
        h('div', { class: 'card' }, h('h3', {}, 'Check yourself'), q1.el, q2.el, q3.el,
          button('Check', () => {
            const a = [q1.value(), q2.value(), q3.value()];
            if (a.some((x) => x < 0)) return say(fb, 'info', 'Answer all three.');
            const right = Number(a[0] === 1) + Number(a[1] === 1) + Number(a[2] === 1);
            if (right === 3) { say(fb, 'pass', 'Mass measures inertia and does not change; weight is a force (W = m·g) and changes with gravity. Ground reaction force equals body weight only when you are not accelerating.'); ctx.complete('auto', '3 of 3'); }
            else say(fb, 'fail', `${right} of 3 right. Use the panel: change the place and watch what stays the same.`);
          }, 'primary'), fb)));
    render();
  },
};
export default mod;
