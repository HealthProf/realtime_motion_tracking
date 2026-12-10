// The crash-test dummy: an orthographic drawing of the body model, with optional plane sheets, an axis
// pin and markers. Painter's algorithm (far things first); no WebGL needed.
import { cameraBasis, toCamera, type View } from '../body/project';
import { BONES, MARKERS, type PlaneId, type Posed } from '../body/skeleton';
import { add, cross, scale, unit, type Vec } from '../body/vec';
import { INK, PLANE_COLOR, PLANE_DASH } from '../palette';

export interface SheetSpec { plane: PlaneId; centre: Vec; normal: Vec; size?: number; label?: string }
export interface PinSpec { at: Vec; dir: Vec; tone: 'neutral' | 'right' | 'wrong'; length?: number }
export interface MarkSpec { at: Vec; label: string; color: string; r?: number }
export interface ArrowSpec { from: Vec; to: Vec; color: string; label?: string; width?: number }

export interface Scene {
  posed: Posed;
  view: View;
  sheets?: SheetSpec[];
  pin?: PinSpec | null;
  marks?: MarkSpec[];
  arrows?: ArrowSpec[];
  /** Point names whose bones are drawn highlighted. */
  highlight?: string[];
  /** Point names that get a clickable marker dot (for choosing a joint). */
  targets?: string[];
  /** Target currently selected. */
  selected?: string | null;
  /** Extra rigid items (e.g. a barbell) as bones between two points. */
  props?: { a: Vec; b: Vec; width: number; color: string }[];
  ground?: boolean;
  /** Metres shown across the canvas (zoom). */
  span?: number;
  /** Body point at the centre of the picture. */
  centre?: Vec;
}

export interface Projected { x: number; y: number; depth: number }

export function projector(scene: Scene, w: number, hgt: number) {
  const b = cameraBasis(scene.view);
  const k = Math.min(w, hgt) / (scene.span ?? 2.2);
  const c = toCamera(scene.centre ?? [0, 0, 0.95], b);
  return (p: Vec): Projected => {
    const q = toCamera(p, b);
    return { x: w / 2 + (q[0] - c[0]) * k, y: hgt / 2 + (q[1] - c[1]) * k, depth: q[2] };
  };
}

type Item = { depth: number; draw: () => void };

export function drawScene(g: CanvasRenderingContext2D, scene: Scene): void {
  const w = g.canvas.width, hgt = g.canvas.height;
  const P = projector(scene, w, hgt);
  const k = Math.min(w, hgt) / (scene.span ?? 2.2);
  const pts = scene.posed.points;
  g.clearRect(0, 0, w, hgt);
  g.fillStyle = '#050a14'; g.fillRect(0, 0, w, hgt);
  const items: Item[] = [];
  if (scene.ground !== false) {
    // A floor grid so the view direction is easy to read.
    const lines: [Vec, Vec][] = [];
    for (let i = -3; i <= 3; i++) { lines.push([[i * 0.4, -1.2, 0], [i * 0.4, 1.2, 0]]); lines.push([[-1.2, i * 0.4, 0], [1.2, i * 0.4, 0]]); }
    items.push({ depth: Infinity, draw: () => {
      g.strokeStyle = INK.grid; g.lineWidth = 1;
      for (const [a, c] of lines) { const p = P(a), q = P(c); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }
      // "Front" arrow on the floor.
      const f0 = P([0, 0.5, 0]), f1 = P([0, 1.0, 0]);
      g.strokeStyle = '#6b7a93'; g.lineWidth = 2; arrow(g, f0.x, f0.y, f1.x, f1.y, 8);
      g.fillStyle = '#9fb0c8'; g.font = `${Math.max(11, w / 60)}px system-ui`; g.fillText('front', f1.x + 4, f1.y);
    } });
  }
  const hl = new Set(scene.highlight ?? []);
  for (const [a, c, thick] of BONES) {
    const pa = pts[a], pc = pts[c];
    if (!pa || !pc) continue;
    const A = P(pa), C = P(pc);
    const hot = hl.has(a) && hl.has(c);
    const right = a.startsWith('r_') || c.startsWith('r_');
    items.push({ depth: (A.depth + C.depth) / 2, draw: () => {
      g.lineCap = 'round';
      g.strokeStyle = '#050a14'; g.lineWidth = thick * k + 3;
      g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(C.x, C.y); g.stroke();
      g.strokeStyle = hot ? '#fde725' : right ? INK.bodyDim : INK.body; g.lineWidth = thick * k;
      g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(C.x, C.y); g.stroke();
    } });
  }
  for (const pr of scene.props ?? []) {
    const A = P(pr.a), C = P(pr.b);
    items.push({ depth: (A.depth + C.depth) / 2, draw: () => { g.lineCap = 'round'; g.strokeStyle = pr.color; g.lineWidth = pr.width * k; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(C.x, C.y); g.stroke(); } });
  }
  if (pts.head_c) {
    const H = P(pts.head_c), nose = pts.nose ? P(pts.nose) : null;
    items.push({ depth: H.depth, draw: () => {
      g.fillStyle = hl.has('head_c') ? '#fde725' : INK.body; g.strokeStyle = '#050a14'; g.lineWidth = 2;
      g.beginPath(); g.arc(H.x, H.y, 0.105 * k, 0, 2 * Math.PI); g.fill(); g.stroke();
      // A face mark so front and back are clear.
      if (nose && nose.depth < H.depth) { g.fillStyle = '#3b528b'; g.beginPath(); g.arc(nose.x, nose.y, 0.03 * k, 0, 2 * Math.PI); g.fill(); }
    } });
  }
  for (const m of MARKERS) {
    const p = pts[m];
    if (!p) continue;
    const Q = P(p);
    // Crash-test-dummy target: a small split disc.
    items.push({ depth: Q.depth - 0.03, draw: () => {
      const r = 0.022 * k;
      g.fillStyle = '#fde725'; g.beginPath(); g.moveTo(Q.x, Q.y); g.arc(Q.x, Q.y, r, 0, Math.PI / 2); g.arc(Q.x, Q.y, r, Math.PI, 1.5 * Math.PI); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.moveTo(Q.x, Q.y); g.arc(Q.x, Q.y, r, Math.PI / 2, Math.PI); g.arc(Q.x, Q.y, r, 1.5 * Math.PI, 2 * Math.PI); g.fill();
    } });
  }
  for (const s of scene.sheets ?? []) {
    const n = unit(s.normal);
    const ref: Vec = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const u = unit(cross(n, ref)), v = unit(cross(n, u)), half = (s.size ?? 0.9) / 2;
    const corners = [add(s.centre, add(scale(u, half), scale(v, half))), add(s.centre, add(scale(u, -half), scale(v, half))), add(s.centre, add(scale(u, -half), scale(v, -half))), add(s.centre, add(scale(u, half), scale(v, -half)))].map(P);
    const depth = P(s.centre).depth;
    items.push({ depth: depth + 0.001, draw: () => {
      g.fillStyle = hexA(PLANE_COLOR[s.plane], 0.22); g.strokeStyle = PLANE_COLOR[s.plane]; g.lineWidth = 3;
      g.setLineDash(PLANE_DASH[s.plane].map((d) => d * Math.max(1, w / 600)));
      g.beginPath(); corners.forEach((c, i) => (i ? g.lineTo(c.x, c.y) : g.moveTo(c.x, c.y))); g.closePath(); g.fill(); g.stroke();
      g.setLineDash([]);
      if (s.label) { g.fillStyle = PLANE_COLOR[s.plane]; g.font = `600 ${Math.max(12, w / 45)}px system-ui`; g.fillText(s.label, corners[1].x + 4, corners[1].y - 6); }
    } });
  }
  for (const t of scene.targets ?? []) {
    const p = pts[t];
    if (!p) continue;
    const Q = P(p), sel = scene.selected === t;
    items.push({ depth: Q.depth - 0.2, draw: () => {
      g.strokeStyle = sel ? '#fde725' : '#f1f5f9'; g.lineWidth = sel ? 4 : 2; g.setLineDash(sel ? [] : [4, 3]);
      g.beginPath(); g.arc(Q.x, Q.y, 0.06 * k, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
    } });
  }
  if (scene.pin) {
    const L = scene.pin.length ?? 0.45, d = unit(scene.pin.dir);
    const A = P(add(scene.pin.at, scale(d, -L / 2))), C = P(add(scene.pin.at, scale(d, L / 2)));
    const col = scene.pin.tone === 'wrong' ? INK.pinWrong : INK.pin;
    items.push({ depth: Math.min(A.depth, C.depth) - 0.25, draw: () => {
      g.lineCap = 'round'; g.strokeStyle = '#050a14'; g.lineWidth = 9; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(C.x, C.y); g.stroke();
      g.strokeStyle = col; g.lineWidth = 5; if (scene.pin!.tone === 'wrong') g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(C.x, C.y); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.beginPath(); g.arc(C.x, C.y, 7, 0, 2 * Math.PI); g.fill();
      // If the pin points at the viewer it shows as a dot: draw a ring so it stays visible.
      if (Math.hypot(C.x - A.x, C.y - A.y) < 10) { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(C.x, C.y, 13, 0, 2 * Math.PI); g.stroke(); }
    } });
  }
  for (const a of scene.arrows ?? []) {
    const A = P(a.from), C = P(a.to);
    items.push({ depth: Math.min(A.depth, C.depth) - 0.3, draw: () => {
      g.strokeStyle = a.color; g.fillStyle = a.color; g.lineWidth = a.width ?? 4; arrow(g, A.x, A.y, C.x, C.y, 12);
      if (a.label) { g.font = `700 ${Math.max(13, w / 40)}px system-ui`; g.fillText(a.label, C.x + 6, C.y + 4); }
    } });
  }
  for (const m of scene.marks ?? []) {
    const Q = P(m.at);
    items.push({ depth: Q.depth - 0.35, draw: () => {
      g.fillStyle = m.color; g.strokeStyle = '#050a14'; g.lineWidth = 2;
      g.beginPath(); g.arc(Q.x, Q.y, m.r ?? 8, 0, 2 * Math.PI); g.fill(); g.stroke();
      if (m.label) { g.font = `700 ${Math.max(13, w / 42)}px system-ui`; g.fillStyle = '#f1f5f9'; g.fillText(m.label, Q.x + 10, Q.y - 8); }
    } });
  }
  items.sort((a, c) => c.depth - a.depth).forEach((it) => it.draw());
}

export function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, head: number): void {
  const a = Math.atan2(y1 - y0, x1 - x0);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - head * Math.cos(a - 0.45), y1 - head * Math.sin(a - 0.45)); g.lineTo(x1 - head * Math.cos(a + 0.45), y1 - head * Math.sin(a + 0.45)); g.closePath(); g.fill();
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** The target point nearest a canvas position (within `maxPx`), or null. */
export function pickTarget(scene: Scene, w: number, hgt: number, x: number, y: number, maxPx = 40): string | null {
  const P = projector(scene, w, hgt);
  let best: string | null = null, bd = maxPx;
  for (const t of scene.targets ?? []) {
    const p = scene.posed.points[t];
    if (!p) continue;
    const q = P(p), d = Math.hypot(q.x - x, q.y - y);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
