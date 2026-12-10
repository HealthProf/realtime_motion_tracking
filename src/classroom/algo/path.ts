// Shape of the path a tracked point traces (wrist, ankle, ...).
//   linear      - a straight line: line-fit RMS error <= 3 % of the path's length.
//   angular     - an arc of a circle whose centre is at a joint: the point is carried round by a segment
//                 rotating about that joint (radius varies <= 5 %, centre within 25 % of the radius of a joint).
//   curvilinear - any other curved path.
export type PathShape = 'linear' | 'curvilinear' | 'angular' | 'tooSmall';
export const PATH = { lineRms: 0.03, radiusCv: 0.05, centreTol: 0.25, minArcDeg: 30 };

interface P { x: number; y: number }

export interface PathResult {
  shape: PathShape;
  length: number;
  lineRmsFrac: number;
  circle: { cx: number; cy: number; r: number; cv: number; arcDeg: number } | null;
  /** Index of the joint at the centre, for 'angular'. */
  joint: number;
}

function lineFitRms(pts: P[]): { rms: number; extent: number } {
  const n = pts.length, mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) { sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; sxy += (p.x - mx) * (p.y - my); }
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th);
  let ss = 0, lo = Infinity, hi = -Infinity;
  for (const p of pts) {
    const along = (p.x - mx) * ux + (p.y - my) * uy, across = -(p.x - mx) * uy + (p.y - my) * ux;
    ss += across * across; lo = Math.min(lo, along); hi = Math.max(hi, along);
  }
  return { rms: Math.sqrt(ss / n), extent: hi - lo };
}

/** Algebraic (Kasa) circle fit. */
export function fitCircle(pts: P[]): { cx: number; cy: number; r: number } | null {
  // Solve [x y 1] [D E F]' = -(x^2 + y^2) in least squares.
  let a11 = 0, a12 = 0, a13 = 0, a22 = 0, a23 = 0, b1 = 0, b2 = 0, b3 = 0;
  const n = pts.length;
  for (const { x, y } of pts) {
    const z = -(x * x + y * y);
    a11 += x * x; a12 += x * y; a13 += x; a22 += y * y; a23 += y; b1 += x * z; b2 += y * z; b3 += z;
  }
  const M = [[a11, a12, a13], [a12, a22, a23], [a13, a23, n]], b = [b1, b2, b3];
  const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const d = det(M);
  if (!(Math.abs(d) > 1e-12)) return null;
  const col = (k: number) => M.map((row, i) => row.map((v, j) => (j === k ? b[i] : v)));
  const D = det(col(0)) / d, E = det(col(1)) / d, F = det(col(2)) / d;
  const cx = -D / 2, cy = -E / 2, r2 = cx * cx + cy * cy - F;
  return r2 > 0 ? { cx, cy, r: Math.sqrt(r2) } : null;
}

export function classifyPath(points: P[], joints: P[] = [], minLength = 0): PathResult {
  const pts = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  const out: PathResult = { shape: 'tooSmall', length, lineRmsFrac: NaN, circle: null, joint: -1 };
  if (pts.length < 8 || !(length > minLength)) return out;
  const lf = lineFitRms(pts);
  out.lineRmsFrac = lf.rms / Math.max(lf.extent, 1e-9);
  if (out.lineRmsFrac <= PATH.lineRms) return { ...out, shape: 'linear' };
  const c = fitCircle(pts);
  if (c) {
    const rs = pts.map((p) => Math.hypot(p.x - c.cx, p.y - c.cy)), mean = rs.reduce((s, v) => s + v, 0) / rs.length;
    const cv = Math.sqrt(rs.reduce((s, v) => s + (v - mean) ** 2, 0) / rs.length) / mean;
    const ang = pts.map((p) => Math.atan2(p.y - c.cy, p.x - c.cx));
    let arc = 0, lo = 0, hi = 0;
    for (let i = 1; i < ang.length; i++) { let d = ang[i] - ang[i - 1]; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); arc += d; lo = Math.min(lo, arc); hi = Math.max(hi, arc); }
    out.circle = { ...c, cv, arcDeg: ((hi - lo) * 180) / Math.PI };
    if (cv <= PATH.radiusCv && out.circle.arcDeg >= PATH.minArcDeg) {
      const j = joints.findIndex((q) => Math.hypot(q.x - c.cx, q.y - c.cy) <= PATH.centreTol * c.r);
      if (j >= 0) return { ...out, shape: 'angular', joint: j };
    }
  }
  return { ...out, shape: 'curvilinear' };
}
