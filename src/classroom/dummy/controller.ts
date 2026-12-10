// An orbiting view of the dummy: drag, arrow keys or buttons to walk around it; click or Tab + Enter to
// choose a marked joint. Redraws on demand and while an animation runs.
import { describeView, type View } from '../body/project';
import { button, h } from '../ui';
import { drawScene, pickTarget, type Scene } from './render';

export interface DummyView {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  view: View;
  /** Re-draws with the scene from `build()`. */
  redraw(): void;
  /** Animation: calls `tick(t)` every frame until stop(). */
  animate(tick: (t: number) => void): () => void;
  setView(v: View): void;
  destroy(): void;
}

export interface DummyOptions {
  build: () => Scene;
  view?: View;
  label: string;
  /** Called when a target is chosen (click or keyboard). */
  onPick?: (name: string) => void;
  /** Accessible names of targets, e.g. { l_elbow: 'Left elbow' }. */
  targetNames?: Record<string, string>;
  showViewButtons?: boolean;
}

export function createDummy(o: DummyOptions): DummyView {
  const canvas = h('canvas', { tabindex: 0, role: 'img', class: 'dummy-canvas' });
  const stage = h('div', { class: 'stage stage-dummy' }, canvas);
  const viewText = h('p', { class: 'muted', 'aria-live': 'polite' });
  const g = canvas.getContext('2d')!;
  const dv: DummyView = {
    el: h('div', {}),
    canvas,
    view: { ...(o.view ?? { yaw: 30, pitch: 12 }) },
    redraw,
    animate,
    setView: (v) => { dv.view = { ...v }; redraw(); viewText.textContent = describeView(dv.view); },
    destroy: () => { ro.disconnect(); stopAnim?.(); },
  };
  let stopAnim: (() => void) | null = null;

  function size() {
    const r = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(200, Math.round(r.width * dpr)), hh = Math.max(200, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
  }
  function redraw() {
    size();
    const scene = { ...o.build(), view: dv.view };
    drawScene(g, scene);
    canvas.setAttribute('aria-label', `${o.label}. ${describeView(dv.view)}.`);
  }
  function animate(tick: (t: number) => void) {
    stopAnim?.();
    let id = 0, run = true;
    const t0 = performance.now();
    const step = () => { if (!run) return; tick((performance.now() - t0) / 1000); redraw(); id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    stopAnim = () => { run = false; cancelAnimationFrame(id); };
    return stopAnim;
  }
  const orbit = (dy: number, dp: number) => {
    dv.view.yaw = (((dv.view.yaw + dy) % 360) + 360) % 360;
    dv.view.pitch = Math.max(-80, Math.min(85, dv.view.pitch + dp));
    redraw();
    viewText.textContent = describeView(dv.view);
  };

  // Drag to orbit; a click without a drag picks a target.
  let drag: { x: number; y: number; moved: boolean } | null = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
    if (drag.moved) { orbit(-dx * 0.5, dy * 0.4); drag.x = e.clientX; drag.y = e.clientY; }
  });
  canvas.addEventListener('pointerup', (e) => {
    const d = drag; drag = null;
    if (!d || d.moved || !o.onPick) return;
    const r = canvas.getBoundingClientRect(), sx = canvas.width / r.width, sy = canvas.height / r.height;
    const name = pickTarget({ ...o.build(), view: dv.view }, canvas.width, canvas.height, (e.clientX - r.left) * sx, (e.clientY - r.top) * sy, 50 * sx);
    if (name) o.onPick(name);
  });
  canvas.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 45 : 15;
    if (e.key === 'ArrowLeft') orbit(step, 0); else if (e.key === 'ArrowRight') orbit(-step, 0);
    else if (e.key === 'ArrowUp') orbit(0, step); else if (e.key === 'ArrowDown') orbit(0, -step);
    else return;
    e.preventDefault();
  });

  const ro = new ResizeObserver(() => redraw());
  ro.observe(stage);
  const viewButtons = o.showViewButtons === false ? null : h('div', { class: 'row', role: 'group', 'aria-label': 'Camera position' },
    button('Front', () => dv.setView({ yaw: 0, pitch: 5 })),
    button('Left side', () => dv.setView({ yaw: 90, pitch: 5 })),
    button('Back', () => dv.setView({ yaw: 180, pitch: 5 })),
    button('Right side', () => dv.setView({ yaw: 270, pitch: 5 })),
    button('Above', () => dv.setView({ yaw: 10, pitch: 80 })),
    button('↺ Turn', () => orbit(30, 0), '', { 'aria-label': 'Walk around to the left' }),
    button('↻ Turn', () => orbit(-30, 0), '', { 'aria-label': 'Walk around to the right' }));
  dv.el.append(stage, viewButtons ?? '', viewText, h('p', { class: 'muted small' }, 'Drag the picture, or focus it and use the arrow keys, to walk around the dummy.'));
  viewText.textContent = describeView(dv.view);
  requestAnimationFrame(redraw);
  return dv;
}
