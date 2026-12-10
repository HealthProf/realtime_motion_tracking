// Running the pose model on a live video element, shared by the Motion Lab and the Classroom page.
import type { PoseFrame } from '../types';
import type { Landmarker } from './landmarker';

/** Runs the pose model on the current frame of `video`. Mirrored views flip x in both landmark sets. */
export function detectFrame(landmarker: Landmarker, video: HTMLVideoElement, t: number, mirror: boolean): PoseFrame {
  const w = video.videoWidth, h = video.videoHeight;
  const det = landmarker.detect(video, w, h);
  if (mirror) {
    det.lm?.forEach((p) => { p.x = w - p.x; });
    det.world?.forEach((p) => { p.x = -p.x; });
  }
  return { t, w, h, lm: det.lm, world: det.world };
}

/** A plain-language message for a failed camera start. */
export function cameraErrorMessage(err: unknown): string {
  const e = err as Error;
  return e?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access for this site in your browser settings, then try again.'
    : e?.name === 'NotFoundError' || e?.name === 'OverconstrainedError' ? 'No matching camera was found. Connect a camera or choose another one.'
    : e?.name === 'NotReadableError' ? 'The camera is in use by another application.'
    : `Could not start: ${e?.message ?? String(err)}`;
}
