// Lever classes as taught in the course: the class is named by what sits in the middle.
//   F (fulcrum / axis) in the middle   -> first class
//   R (resistance) in the middle       -> second class
//   M (motive force / effort) in the middle -> third class
// Mechanical advantage = motive-force arm / resistance arm (both measured from the fulcrum).

export type LeverPart = 'F' | 'M' | 'R';
export type LeverClass = 1 | 2 | 3;

const MIDDLE: Record<LeverPart, LeverClass> = { F: 1, R: 2, M: 3 };

/** Class from the order of the three parts along the bar, e.g. ['M','F','R'] -> 1. */
export function classFromOrder(order: readonly LeverPart[]): LeverClass | null {
  if (order.length !== 3 || new Set(order).size !== 3) return null;
  return MIDDLE[order[1]];
}

/** Class from positions along the bar (any length unit). Null when two parts coincide. */
export function classFromPositions(pos: Record<LeverPart, number>): LeverClass | null {
  const parts = (['F', 'M', 'R'] as LeverPart[]).sort((a, b) => pos[a] - pos[b]);
  if (pos[parts[0]] === pos[parts[1]] || pos[parts[1]] === pos[parts[2]]) return null;
  return classFromOrder(parts);
}

export interface LeverNumbers {
  cls: LeverClass | null;
  /** Distance from the fulcrum to the motive force and to the resistance. */
  motiveArm: number;
  resistanceArm: number;
  /** motiveArm / resistanceArm: > 1 favours force, < 1 favours speed and range of motion. */
  mechanicalAdvantage: number;
  /** Motive force needed to balance a resistance of 1 unit (= 1 / MA). */
  forcePerUnitResistance: number;
}

export function leverNumbers(pos: Record<LeverPart, number>): LeverNumbers {
  const motiveArm = Math.abs(pos.M - pos.F), resistanceArm = Math.abs(pos.R - pos.F);
  const ma = resistanceArm > 0 ? motiveArm / resistanceArm : NaN;
  return { cls: classFromPositions(pos), motiveArm, resistanceArm, mechanicalAdvantage: ma, forcePerUnitResistance: ma > 0 ? 1 / ma : NaN };
}

/** What the class means, in course wording. */
export const LEVER_CLASS_NOTE: Record<LeverClass, string> = {
  1: 'First class: the axis (F) is between the motive force and the resistance. It can favour force or speed, depending on the arm lengths.',
  2: 'Second class: the resistance is between the axis and the motive force. The motive-force arm is always longer, so it favours force (MA > 1).',
  3: 'Third class: the motive force is between the axis and the resistance. The resistance arm is always longer, so it favours speed and range of motion (MA < 1). Most muscle levers in the body are third class.',
};
