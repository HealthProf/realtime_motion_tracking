// Moment arms for the elbow-flexion ("biceps curl") lever. A teaching model, not a measurement.
//
// Muscle moment arm: the muscle runs in a straight line from an origin at distance a from the elbow
// (along the upper arm) to an insertion at distance b (along the forearm). With the included elbow
// angle theta (180 deg = straight arm), the perpendicular distance from the elbow to that line is
//     r = a b sin(theta) / sqrt(a^2 + b^2 - 2 a b cos(theta)).
// For a > b this peaks at exactly b (where cos(theta) = b / a), so b is set to the measured peak biceps
// moment arm, about 4.7 cm (Murray et al. 2000, J Biomech 33:943-952). A straight line through the
// elbow would give zero at full extension; real tendons wrap around the joint, so r is held at no less
// than 1.5 cm. The shape of the curve is schematic.
//
// Resistance moment arm: the horizontal distance from the elbow to where the weight acts (gravity is
// vertical, so only the horizontal distance counts). Segment lengths are proportions of standing height
// (Drillis & Contini 1966: upper arm 0.186 H, forearm 0.146 H, hand 0.108 H); masses and centres of
// mass from de Leva (1996).
import { G } from '../../analysis/statics';

export const BICEPS_PEAK_ARM_M = 0.047;
export const MIN_MUSCLE_ARM_M = 0.015;
export const SEGMENT_FRACTION = { upperArm: 0.186, forearm: 0.146, hand: 0.108 };
/** de Leva (1996): percent of body mass; forearm CM as a fraction of elbow-to-wrist length. */
export const DE_LEVA_ARM = { forearmMassPct: { male: 1.62, female: 1.38 }, handMassPct: { male: 0.61, female: 0.56 }, forearmCm: { male: 0.4574, female: 0.4559 } };

const DEG = Math.PI / 180;

/** Muscle moment arm (m) for an included elbow angle in degrees. */
export function muscleMomentArm(includedDeg: number, a: number, b = BICEPS_PEAK_ARM_M): number {
  const th = includedDeg * DEG, line = Math.sqrt(a * a + b * b - 2 * a * b * Math.cos(th));
  if (!(line > 0)) return MIN_MUSCLE_ARM_M;
  return Math.max(MIN_MUSCLE_ARM_M, (a * b * Math.sin(th)) / line);
}

export interface CurlInput {
  /** Included elbow angle, degrees (180 = straight). */
  elbowDeg: number;
  /** Angle of the forearm below the horizontal, degrees (0 = horizontal, 90 = hanging straight down, negative = above horizontal). */
  forearmBelowHorizDeg: number;
  heightM: number;
  bodyMassKg: number;
  loadKg: number;
  sex?: 'male' | 'female';
}

export interface CurlResult {
  muscleArmM: number;
  /** Horizontal distance from the elbow to the load in the hand and to the forearm+hand centre of mass. */
  loadArmM: number;
  segmentArmM: number;
  segmentMassKg: number;
  /** Gravity moment about the elbow, N m (always tends to extend the elbow while the forearm is below vertical-up). */
  resistanceTorqueNm: number;
  /** Muscle force needed to hold the position (static), N, and as a multiple of the load's weight. */
  muscleForceN: number;
  forceTimesLoad: number;
  /** Muscle arm / load arm. */
  mechanicalAdvantage: number;
}

/** Static elbow-flexor force needed to hold a dumbbell at the given position. */
export function curlStatics(i: CurlInput): CurlResult {
  const sex = i.sex ?? 'male', H = i.heightM;
  const fa = SEGMENT_FRACTION.forearm * H, hand = SEGMENT_FRACTION.hand * H;
  const cos = Math.cos(i.forearmBelowHorizDeg * DEG);
  // The grip and the hand's centre of mass are taken as about 40 % of hand length past the wrist.
  const gripDist = fa + 0.4 * hand;
  const mFa = (DE_LEVA_ARM.forearmMassPct[sex] / 100) * i.bodyMassKg, mHand = (DE_LEVA_ARM.handMassPct[sex] / 100) * i.bodyMassKg;
  const segCmDist = (mFa * DE_LEVA_ARM.forearmCm[sex] * fa + mHand * gripDist) / (mFa + mHand);
  const loadArmM = Math.abs(gripDist * cos), segmentArmM = Math.abs(segCmDist * cos);
  const resistanceTorqueNm = G * (i.loadKg * loadArmM + (mFa + mHand) * segmentArmM);
  const muscleArmM = muscleMomentArm(i.elbowDeg, SEGMENT_FRACTION.upperArm * H);
  const muscleForceN = resistanceTorqueNm / muscleArmM;
  return {
    muscleArmM, loadArmM, segmentArmM, segmentMassKg: mFa + mHand, resistanceTorqueNm, muscleForceN,
    forceTimesLoad: i.loadKg > 0 ? muscleForceN / (i.loadKg * G) : NaN,
    mechanicalAdvantage: loadArmM > 0 ? muscleArmM / loadArmM : NaN,
  };
}
