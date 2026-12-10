// What every activity module receives, and how a finished step is recorded.
import type { ActivityRef, ClassroomPack } from './schema';

/** How a step was completed. Shown on the certificate. */
export type Method = 'auto' | 'self' | 'alt' | 'demo';
export const METHOD_LABEL: Record<Method, string> = { auto: 'Auto-checked', self: 'Self-confirmed', alt: 'Alternative', demo: 'Demo' };
export const METHOD_HELP: Record<Method, string> = {
  auto: 'the app checked the movement or the answers',
  self: 'the student marked it done',
  alt: 'the student used the on-screen dummy instead of moving',
  demo: 'run with the built-in demo instead of a camera',
};
const RANK: Record<Method, number> = { auto: 4, self: 3, alt: 2, demo: 1 };
export const betterMethod = (a: Method | undefined, b: Method) => !a || RANK[b] > RANK[a];

export interface StepRecord {
  method: Method;
  /** Epoch ms. */
  at: number;
  /** A short result, e.g. "6/6 correct" or "frontal plane, auto-checked". */
  detail?: string;
}

export interface Ctx {
  root: HTMLElement;
  ref: ActivityRef;
  pack: ClassroomPack;
  params: Record<string, unknown>;
  /** The ?sim= value: run camera activities on the built-in demo body. */
  sim: string | null;
  /** The record so far, if the step was done before. */
  previous: StepRecord | undefined;
  /** Records the step (an earlier, better method is kept). */
  complete(method: Method, detail?: string): void;
  /** Reads text to screen reader users. */
  announce(msg: string): void;
  /** Called when the student leaves the activity. */
  onCleanup(fn: () => void): void;
  /** Opens another activity of this session (e.g. the dummy alternative). */
  go(hash: string): void;
}

export interface ActivityModule {
  mount(ctx: Ctx): void | Promise<void>;
}
