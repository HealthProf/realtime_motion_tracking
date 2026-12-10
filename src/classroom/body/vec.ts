// Small 3D vector and matrix helpers. Body coordinates are [ml, ap, up] in metres: ml toward the
// subject's left, ap toward the subject's front, up toward the head. Cross products are taken
// component-wise in that order; every sign convention built on them is pinned down by unit tests.

export type Vec = [number, number, number];
export type Mat = [Vec, Vec, Vec]; // rows

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec): Vec => { const n = len(a); return n > 1e-12 ? scale(a, 1 / n) : [0, 0, 0]; };
export const DEG = Math.PI / 180;

export const IDENTITY: Mat = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

export const mulMV = (m: Mat, v: Vec): Vec => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
export function mulMM(a: Mat, b: Mat): Mat {
  const c = (i: number, j: number) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  return [[c(0, 0), c(0, 1), c(0, 2)], [c(1, 0), c(1, 1), c(1, 2)], [c(2, 0), c(2, 1), c(2, 2)]];
}
export const transpose = (m: Mat): Mat => [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];

/** Rotation by `deg` about unit axis `k` (Rodrigues): v' = v cos + (k x v) sin + k (k.v)(1 - cos). */
export function rotation(k: Vec, deg: number): Mat {
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG), t = 1 - c, [x, y, z] = unit(k);
  // Columns are the images of the basis vectors under the formula above.
  const img = (v: Vec): Vec => add(add(scale(v, c), scale(cross([x, y, z], v), s)), scale([x, y, z], dot([x, y, z], v) * t));
  const e0 = img([1, 0, 0]), e1 = img([0, 1, 0]), e2 = img([0, 0, 1]);
  return [[e0[0], e1[0], e2[0]], [e0[1], e1[1], e2[1]], [e0[2], e1[2], e2[2]]];
}

/** Angle (deg) between two lines through the origin, ignoring direction: 0 to 90. */
export function lineAngle(a: Vec, b: Vec): number {
  const c = Math.abs(dot(unit(a), unit(b)));
  return Math.acos(Math.min(1, c)) / DEG;
}
