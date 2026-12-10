// The practice test engine: cumulative mix, seeding, and marking.
import { describe, expect, it } from 'vitest';
import { buildQuiz, grade } from '../../src/classroom/quiz/engine';
import type { ClassroomPack, Question } from '../../src/classroom/schema';

const mcq = (id: string, session: string): Question => ({ id, session, type: 'mcq', prompt: id, explain: 'x', options: ['a', 'b'], answer: 1 });
const pack: ClassroomPack = {
  version: 1,
  course: { id: 'c', code: 'C1', title: 'T' },
  weeks: [
    { id: 'w2', number: 2, title: 'W2', sessions: [{ id: 's1', date: '2026-01-19', deck: 'd', summary: 's', activities: [] }] },
    { id: 'w3', number: 3, title: 'W3', sessions: [{ id: 's2', date: '2026-01-26', deck: 'd', summary: 's', activities: [] }] },
    { id: 'w4', number: 4, title: 'W4', sessions: [{ id: 's3', date: '2026-02-02', deck: 'd', summary: 's', activities: [] }] },
  ],
  questions: [
    ...Array.from({ length: 20 }, (_, i) => mcq(`a${i}`, 's1')),
    ...Array.from({ length: 20 }, (_, i) => mcq(`b${i}`, 's2')),
    ...Array.from({ length: 4 }, (_, i) => mcq(`c${i}`, 's3')),
  ],
};

describe('practice test', () => {
  it('is cumulative, never draws from later weeks, and keeps at least 40 % from this week', () => {
    for (let seed = 1; seed < 40; seed++) {
      const q = buildQuiz(pack, pack.weeks[1], seed).map((x) => x.q.id);
      expect(q).toHaveLength(15);
      expect(new Set(q).size).toBe(15);
      expect(q.some((id) => id.startsWith('c'))).toBe(false);
      expect(q.filter((id) => id.startsWith('b')).length).toBeGreaterThanOrEqual(6);
    }
  });
  it('takes all of a small current week and fills from earlier weeks', () => {
    const q = buildQuiz(pack, pack.weeks[2], 5).map((x) => x.q.id);
    expect(q.filter((id) => id.startsWith('c'))).toHaveLength(4);
    expect(q).toHaveLength(15);
  });
  it('the first week has nothing earlier to draw on', () => {
    expect(buildQuiz(pack, pack.weeks[0], 3).every((x) => x.q.session === 's1')).toBe(true);
  });
  it('the same seed gives the same test', () => {
    expect(buildQuiz(pack, pack.weeks[2], 77)).toEqual(buildQuiz(pack, pack.weeks[2], 77));
    expect(buildQuiz(pack, pack.weeks[2], 77)).not.toEqual(buildQuiz(pack, pack.weeks[2], 78));
  });
  it('marks every question type', () => {
    const base = { id: 'q', session: 's1', prompt: 'p', explain: 'e' };
    expect(grade({ ...base, type: 'mcq', options: ['a', 'b'], answer: 1 }, 1)).toBe(1);
    expect(grade({ ...base, type: 'mcq', options: ['a', 'b'], answer: 1 }, null)).toBe(0);
    const multi: Question = { ...base, type: 'multi', options: ['a', 'b', 'c'], answers: [0, 2] };
    expect(grade(multi, [2, 0])).toBe(1);
    expect(grade(multi, [0])).toBe(0);
    expect(grade(multi, [0, 1, 2])).toBe(0);
    const match: Question = { ...base, type: 'match', rows: [{ left: 'x', right: '1' }, { left: 'y', right: '2' }] };
    expect(grade(match, ['1', '2'])).toBe(1);
    expect(grade(match, ['1', ''])).toBe(0.5);
    const num: Question = { ...base, type: 'numeric', answer: 686, tolerance: 2 };
    expect(grade(num, 687.5)).toBe(1);
    expect(grade(num, 690)).toBe(0);
    // Clip "trunk-lat" is trunk lateral flexion: frontal plane (index 1), anteroposterior axis (index 1).
    expect(grade({ ...base, type: 'dummy', clip: 'trunk-lat', ask: 'plane' }, 1)).toBe(1);
    expect(grade({ ...base, type: 'dummy', clip: 'trunk-lat', ask: 'axis' }, 1)).toBe(1);
    expect(grade({ ...base, type: 'dummy', clip: 'trunk-lat', ask: 'axis' }, 0)).toBe(0);
  });
});

describe('option order', () => {
  it('shuffles multiple-choice options so the answer is not always in the same place', () => {
    const firsts = new Set<number>();
    for (let seed = 1; seed < 30; seed++) for (const it of buildQuiz(pack, pack.weeks[2], seed)) firsts.add(it.order![0]);
    expect(firsts).toEqual(new Set([0, 1]));
  });
});
