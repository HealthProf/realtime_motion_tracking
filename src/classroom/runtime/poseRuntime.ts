// The camera (or the built-in demo body) for camera activities: shows the picture with the tracked
// skeleton and hands every pose frame to the activity. Video never leaves the device.
import { closeCamera, openCamera, startFrameLoop } from '../../camera/camera';
import { Landmarker } from '../../pose/landmarker';
import { L, SKELETON } from '../../pose/landmarks';
import { cameraErrorMessage, detectFrame } from '../../pose/session';
import type { Lm, ModelTier, PoseFrame } from '../../types';
import { isMobile } from '../../ui/dom';
import { posePoints, type Pose } from '../body/skeleton';
import { gauss, toPoseFrame, type View } from '../body/project';
import { mulberry32 } from '../algo/seededRandom';
import { h } from '../ui';

/** What the demo body does over time (used with ?sim=1, for testing without a camera). */
export type SimScript = (t: number) => { pose: Pose; view: View };

export interface StageHooks {
  onFrame(f: PoseFrame, mirrored: boolean): void;
  /** Extra drawing over the picture (landmarks are in picture pixels). */
  onDraw?(g: CanvasRenderingContext2D, f: PoseFrame, mirrored: boolean): void;
  /** Which landmarks matter for this activity (drawn brighter). */
  focus?: number[];
}

export interface Stage {
  el: HTMLElement;
  hud: HTMLElement;
  running: boolean;
  kind: 'camera' | 'sim' | null;
  mirrored: boolean;
  start(): Promise<void>;
  stop(): void;
}

let landmarkerPromise: Promise<Landmarker> | null = null;
function getLandmarker(): Promise<Landmarker> {
  if (!landmarkerPromise) {
    const tier: ModelTier = isMobile ? 'lite' : 'full';
    const lmk = new Landmarker(tier);
    landmarkerPromise = lmk.load().then(() => lmk).catch((e) => { landmarkerPromise = null; throw e; });
  }
  return landmarkerPromise;
}

export function drawSkeleton(g: CanvasRenderingContext2D, lm: Lm[], focus: number[] = [], minVis = 0.5): void {
  const scale = Math.max(1, g.canvas.width / 640);
  g.lineCap = 'round';
  for (const [a, b] of SKELETON) {
    const p = lm[L[a]], q = lm[L[b]];
    if (p.v < minVis || q.v < minVis) continue;
    const hot = focus.includes(L[a]) && focus.includes(L[b]);
    g.strokeStyle = hot ? '#fde725' : 'rgba(201, 212, 229, 0.85)';
    g.lineWidth = (hot ? 5 : 3) * scale;
    g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
  }
  g.fillStyle = '#f1f5f9';
  for (let i = 11; i < 33; i++) {
    const p = lm[i];
    if (p.v < minVis) continue;
    g.beginPath(); g.arc(p.x, p.y, (focus.includes(i) ? 5 : 3.5) * scale, 0, 2 * Math.PI); g.fill();
  }
}

/** Builds a camera stage. Nothing starts until start() (the camera is only opened when needed). */
export function createStage(hooks: StageHooks, sim: string | null, simScript?: SimScript): Stage {
  const video = h('video', { muted: true, playsinline: true, 'aria-hidden': 'true' });
  const canvas = h('canvas', { role: 'img', 'aria-label': 'Camera picture with the tracked body drawn over it' });
  const hud = h('div', { class: 'hud', 'aria-hidden': 'true' });
  const el = h('div', { class: 'stage' }, video, canvas, hud);
  const g = canvas.getContext('2d')!;
  let stopLoop: (() => void) | null = null;

  const draw = (f: PoseFrame) => {
    if (canvas.width !== f.w || canvas.height !== f.h) { canvas.width = f.w; canvas.height = f.h; }
    g.clearRect(0, 0, f.w, f.h);
    if (stage.kind === 'sim') { g.fillStyle = '#0b1220'; g.fillRect(0, 0, f.w, f.h); }
    if (f.lm) drawSkeleton(g, f.lm, hooks.focus);
    hooks.onDraw?.(g, f, stage.mirrored);
  };

  const stage: Stage = {
    el, hud, running: false, kind: null, mirrored: true,
    async start() {
      if (stage.running) return;
      if (sim !== null && simScript) {
        stage.kind = 'sim'; stage.mirrored = true; stage.running = true;
        video.hidden = true;
        const t0 = performance.now(), rand = mulberry32(11), origin = posePoints().points.mid_hip;
        let id = 0;
        const step = () => {
          if (!stage.running) return;
          const t = (performance.now() - t0) / 1000;
          const { pose, view } = simScript(t);
          const f = toPoseFrame(posePoints(pose).points, view, t, { mirror: true, noisePx: 1.2, noiseZ: 0.02, rand, imageOrigin: origin, w: 960, h: 720, pxPerM: 300 });
          // Keep the demo body's feet in the picture and jitter visibility a little, as a real model does.
          f.lm?.forEach((p) => { p.v = Math.min(1, 0.9 + 0.05 * gauss(rand)); });
          hooks.onFrame(f, true);
          draw(f);
          id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        stopLoop = () => cancelAnimationFrame(id);
        return;
      }
      hud.replaceChildren(h('span', {}, 'Starting the camera and loading the pose model…'));
      try {
        const [lmk, cam] = await Promise.all([getLandmarker(), openCamera(video, { frameRate: 30, height: 720, facingMode: 'user' })]);
        stage.kind = 'camera'; stage.running = true;
        stage.mirrored = cam.facingMode !== 'environment';
        video.style.transform = stage.mirrored ? 'scaleX(-1)' : '';
        hud.replaceChildren();
        const loop = startFrameLoop(video, (t) => {
          const f = detectFrame(lmk, video, t, stage.mirrored);
          hooks.onFrame(f, stage.mirrored);
          draw(f);
        });
        stopLoop = loop.stop;
      } catch (e) {
        closeCamera(video);
        stage.running = false; stage.kind = null;
        hud.replaceChildren();
        throw new Error(e instanceof Error && /model|wasm|fetch|tflite|task/i.test(e.message) && !/permission/i.test(e.message) ? `The pose model could not load (${e.message}).` : cameraErrorMessage(e));
      }
    },
    stop() {
      stage.running = false;
      stopLoop?.(); stopLoop = null;
      closeCamera(video);
    },
  };
  return stage;
}

/** Plain-language list of the named body parts that are not clearly in view. */
export function missingParts(lm: Lm[] | null, parts: Record<string, (keyof typeof L)[]>, minVis = 0.5): string[] {
  if (!lm) return Object.keys(parts);
  return Object.entries(parts).filter(([, names]) => names.some((n) => !(lm[L[n]].v >= minVis))).map(([label]) => label);
}
