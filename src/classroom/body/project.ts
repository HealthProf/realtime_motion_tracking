// Looking at the body from a camera: an orbit view (orthographic) for the dummy drawings, and synthetic
// MediaPipe-style frames (image + world landmarks) for testing the camera checks without a camera.
import { LANDMARK_NAMES, L } from '../../pose/landmarks';
import type { Lm, PoseFrame } from '../../types';
import { cross, DEG, dot, type Vec } from './vec';
import type { Points } from './skeleton';

export interface View {
  /** Where the camera stands around the subject (deg): 0 in front, 90 at the subject's left, 180 behind. */
  yaw: number;
  /** Camera height (deg): positive looks down from above. */
  pitch: number;
}

export interface CameraBasis {
  /** Image right, image down and the viewing direction (into the screen), in body coordinates. */
  right: Vec;
  down: Vec;
  forward: Vec;
}

export function cameraBasis(v: View): CameraBasis {
  const y = v.yaw * DEG, p = v.pitch * DEG;
  const toCamera: Vec = [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), Math.sin(p)];
  const forward: Vec = [-toCamera[0], -toCamera[1], -toCamera[2]];
  const right: Vec = [Math.cos(y), -Math.sin(y), 0];
  const down = cross(right, forward);
  return { right, down, forward };
}

/** Camera coordinates (x right, y down, z into the screen) of a body point. */
export function toCamera(p: Vec, b: CameraBasis): Vec {
  return [dot(p, b.right), dot(p, b.down), dot(p, b.forward)];
}

/** A short description of the view for screen readers. */
export function describeView(v: View): string {
  const y = ((v.yaw % 360) + 360) % 360;
  const names = ['front', 'front-left', 'left side', 'back-left', 'back', 'back-right', 'right side', 'front-right'];
  const dir = names[Math.round(y / 45) % 8];
  const h = Math.abs(v.pitch) < 8 ? 'at body height' : v.pitch > 0 ? `${Math.round(v.pitch)} degrees from above` : `${Math.round(-v.pitch)} degrees from below`;
  return `Seen from the ${dir}, ${h}`;
}

export interface SynthOptions {
  w?: number;
  h?: number;
  pxPerM?: number;
  /** Mirror the picture like a selfie camera (as the app does for a front camera). */
  mirror?: boolean;
  /** Standard deviation (m) of noise added to world x/y and to world z (depth is the least reliable). */
  noiseXY?: number;
  noiseZ?: number;
  /** Image noise (px). */
  noisePx?: number;
  rand?: () => number;
  /** Visibility given to every landmark. */
  vis?: number;
  /**
   * A fixed point (body coordinates) placed at the picture's centre, as with a camera on a tripod. By
   * default the picture follows the hips.
   */
  imageOrigin?: Vec;
}

/** Gaussian sample from a uniform generator (Box-Muller). */
export function gauss(rand: () => number): number {
  const u = Math.max(1e-12, rand()), v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/**
 * A PoseFrame as the app would see it: 33 image landmarks in pixels and 33 world landmarks in metres
 * (centred on the hips, x right, y down, z away from the camera), already mirrored if `mirror` is set.
 */
export function toPoseFrame(points: Points, view: View, t: number, o: SynthOptions = {}): PoseFrame {
  const w = o.w ?? 1280, h = o.h ?? 720, k = o.pxPerM ?? 260, rand = o.rand ?? Math.random, vis = o.vis ?? 0.95;
  const b = cameraBasis(view);
  const hip = toCamera(points.mid_hip, b);
  const o0 = o.imageOrigin ? toCamera(o.imageOrigin, b) : hip;
  const lm: Lm[] = [], world: Lm[] = [];
  for (const n of LANDMARK_NAMES) {
    const p = points[n];
    const c = toCamera(p, b);
    const wx = c[0] - hip[0] + (o.noiseXY ? gauss(rand) * o.noiseXY : 0);
    const wy = c[1] - hip[1] + (o.noiseXY ? gauss(rand) * o.noiseXY : 0);
    const wz = c[2] - hip[2] + (o.noiseZ ? gauss(rand) * o.noiseZ : 0);
    let ix = w / 2 + (c[0] - o0[0]) * k + (o.noisePx ? gauss(rand) * o.noisePx : 0);
    const iy = h * 0.48 + (c[1] - o0[1]) * k + (o.noisePx ? gauss(rand) * o.noisePx : 0);
    if (o.mirror) ix = w - ix;
    lm[L[n]] = { x: ix, y: iy, z: wz, v: vis };
    world[L[n]] = { x: o.mirror ? -wx : wx, y: wy, z: wz, v: vis };
  }
  return { t, w, h, lm, world };
}
