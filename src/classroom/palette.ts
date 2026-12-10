// Colour-blind-friendly colours (viridis family) for the planes, with a line pattern for each so that
// nothing depends on colour alone. Contrast against the page background #0b1220 is at least 4.9:1.
import type { PlaneId } from './body/skeleton';

export const PLANE_COLOR: Record<PlaneId, string> = { sagittal: '#21918c', frontal: '#5ec962', transverse: '#fde725' };
export const PLANE_DASH: Record<PlaneId, number[]> = { sagittal: [], frontal: [10, 6], transverse: [2, 5] };
export const PLANE_PATTERN_NAME: Record<PlaneId, string> = { sagittal: 'solid line', frontal: 'dashed line', transverse: 'dotted line' };
/** Other drawing colours (viridis/cividis ends and neutrals). */
export const INK = { body: '#c9d4e5', bodyDim: '#6b7a93', joint: '#f1f5f9', pin: '#fde725', pinWrong: '#b4a7d6', muscle: '#5ec962', resist: '#3b528b', com: '#fde725', grid: '#33415a' };
