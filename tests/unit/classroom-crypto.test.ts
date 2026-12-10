import { describe, expect, it } from 'vitest';
import { normaliseCode, openPack, sealPack, WrongCodeError } from '../../src/classroom/crypto';
import { validatePack } from '../../src/classroom/schema';

const FAST = 1000;
const minimal = () => ({
  version: 1,
  course: { id: 'c', code: 'C1', title: 'Course' },
  weeks: [{ id: 'w', number: 1, title: 'Week', sessions: [{ id: 's', date: '2026-01-19', deck: 'Deck', summary: 'Sum', activities: [{ id: 'a', kind: 'dummyPlanes', title: 'Dummy' }] }] }],
  questions: [{ id: 'q', session: 's', type: 'mcq', prompt: 'P?', options: ['a', 'b'], answer: 1, explain: 'E' }],
});

describe('class code encryption', () => {
  it('opens with the code however it is typed, and not with another code', async () => {
    const env = await sealPack({ hello: 'class' }, 'Brisk Otter Maple Seven', FAST);
    expect(await openPack(env, '  brisk otter   MAPLE seven ')).toEqual({ hello: 'class' });
    await expect(openPack(env, 'brisk otter maple six')).rejects.toBeInstanceOf(WrongCodeError);
    expect(normaliseCode(' A  b ')).toBe('a b');
  });
  it('rejects a pack that was altered', async () => {
    const env = await sealPack({ a: 1 }, 'some long class code', FAST);
    const bytes = atob(env.data);
    const flipped = String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1);
    await expect(openPack({ ...env, data: btoa(flipped) }, 'some long class code')).rejects.toBeInstanceOf(WrongCodeError);
  });
});

describe('pack validation', () => {
  it('accepts a minimal pack', () => expect(validatePack(minimal())).toEqual([]));
  it('finds the problems', () => {
    const p = minimal() as any;
    p.weeks[0].sessions[0].activities.push({ id: 'a', kind: 'nope', title: 'X' });
    p.questions.push({ id: 'q2', session: 'missing', type: 'mcq', prompt: 'P', options: ['a', 'b'], answer: 5, explain: 'E' });
    const errs = validatePack(p).join('\n');
    expect(errs).toMatch(/"a" is used twice/);
    expect(errs).toMatch(/unknown kind "nope"/);
    expect(errs).toMatch(/must name a session/);
    expect(errs).toMatch(/answer" index/);
  });
  it('checks lever arrangements against the class', () => {
    const p = minimal() as any;
    p.weeks[0].sessions[0].activities = [{ id: 'lw', kind: 'leverWorksheet', title: 'W', params: { exercises: [{
      id: 'curl', name: 'Curl', description: 'd', fulcrum: 'elbow', movers: ['biceps brachii'], resistance: 'r', rigidBody: 'forearm',
      arrangement: 'F R M', cls: 3, reasoning: 'r', fulcrumChoices: [], moverChoices: [] }] } }];
    expect(validatePack(p).join()).toMatch(/is class 2, not 3/);
  });
});
