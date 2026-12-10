// The practice test: which questions, in which order, and how they are marked. Pure (no DOM), so the same
// seed always gives the same test (a past attempt can be reviewed exactly as it was taken).
import { mulberry32, shuffle } from '../algo/seededRandom';
import { CLIP_BY_ID } from '../body/motions';
import type { AxisId, PlaneId } from '../body/skeleton';
import type { ClassroomPack, Question, Week } from '../schema';

export const QUIZ = { size: 15, currentShare: 0.4, keep: 20 };
export const PLANES: PlaneId[] = ['sagittal', 'frontal', 'transverse'];
export const AXES: AxisId[] = ['mediolateral', 'anteroposterior', 'longitudinal'];

export interface QuizItem {
  q: Question;
  /** For match questions: the right-hand options in the order shown. */
  options?: string[];
  /** For mcq and multi: the order the options are shown in (indexes into q.options). */
  order?: number[];
}

/**
 * Cumulative: questions from this week and every earlier week, with at least 40 % from this week when it
 * has enough. Order is random but fixed by the seed.
 */
export function buildQuiz(pack: ClassroomPack, week: Week, seed: number, size = QUIZ.size): QuizItem[] {
  const rand = mulberry32(seed);
  const current = new Set(week.sessions.map((s) => s.id));
  const earlier = new Set(pack.weeks.filter((w) => w.number < week.number).flatMap((w) => w.sessions.map((s) => s.id)));
  const cur = shuffle(pack.questions.filter((q) => current.has(q.session)), rand);
  const old = shuffle(pack.questions.filter((q) => earlier.has(q.session)), rand);
  const n = Math.min(size, cur.length + old.length);
  // At least the share from this week; more if earlier weeks run short.
  const nCur = Math.min(cur.length, Math.max(Math.ceil(QUIZ.currentShare * n), n - old.length));
  const picked = shuffle([...cur.slice(0, nCur), ...old.slice(0, n - nCur)], rand);
  return picked.map((q) => {
    if (q.type === 'match') return { q, options: shuffle(q.rows.map((r) => r.right), rand) };
    if (q.type === 'mcq' || q.type === 'multi') return { q, order: shuffle(q.options.map((_, i) => i), rand) };
    return { q };
  });
}

/** What the student entered: an index, a list of indexes, a list of chosen texts, or a number. */
export type Answer = number | number[] | string[] | null;

/** Fraction right, 0 to 1. Matching gets part marks; "choose all" counts only if exactly right. */
export function grade(q: Question, a: Answer): number {
  if (a === null || a === undefined) return 0;
  switch (q.type) {
    case 'mcq': return a === q.answer ? 1 : 0;
    case 'multi': {
      if (!Array.isArray(a)) return 0;
      const want = new Set(q.answers), got = new Set(a as number[]);
      return want.size === got.size && [...want].every((x) => got.has(x)) ? 1 : 0;
    }
    case 'match': {
      if (!Array.isArray(a)) return 0;
      return q.rows.filter((r, i) => (a as string[])[i] === r.right).length / q.rows.length;
    }
    case 'numeric': return typeof a === 'number' && Number.isFinite(a) && Math.abs(a - q.answer) <= q.tolerance + 1e-9 ? 1 : 0;
    case 'dummy': {
      const c = CLIP_BY_ID[q.clip];
      if (!c || typeof a !== 'number') return 0;
      return q.ask === 'plane' ? (PLANES[a] === c.plane ? 1 : 0) : (AXES[a] === c.axis ? 1 : 0);
    }
  }
}

/** The right answer, in words. */
export function answerText(q: Question): string {
  switch (q.type) {
    case 'mcq': return q.options[q.answer];
    case 'multi': return q.answers.map((i) => q.options[i]).join('; ');
    case 'match': return q.rows.map((r) => `${r.left}: ${r.right}`).join('; ');
    case 'numeric': return `${q.answer}${q.unit ? ` ${q.unit}` : ''} (within ${q.tolerance})`;
    case 'dummy': {
      const c = CLIP_BY_ID[q.clip];
      return !c ? '?' : q.ask === 'plane' ? `${c.plane} plane` : `${c.axis} axis`;
    }
  }
}

export interface Attempt {
  week: string;
  seed: number;
  at: number;
  score: number;
  of: number;
  answers: Answer[];
}

const key = (courseId: string, weekId: string) => `motion-lab-quiz:${courseId}:${weekId}`;

export function loadAttempts(courseId: string, weekId: string): Attempt[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(courseId, weekId)) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

export function saveAttempt(courseId: string, a: Attempt): Attempt[] {
  const list = [a, ...loadAttempts(courseId, a.week)].slice(0, QUIZ.keep);
  try { localStorage.setItem(key(courseId, a.week), JSON.stringify(list)); } catch { /* storage full or blocked: keep going */ }
  return list;
}
