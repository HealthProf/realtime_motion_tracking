// Every activity the app can run, loaded only when opened.
import type { ActivityModule } from './activity';
import type { ActivityKind } from './schema';

export interface ActivityInfo {
  load: () => Promise<{ default: ActivityModule }>;
  /** Solo is always possible; these say what else works. */
  grouping: ('solo' | 'partner' | 'group')[];
  camera: boolean;
  /** How the step is checked, in one line. */
  check: string;
}

export const ACTIVITIES: Record<ActivityKind, ActivityInfo> = {
  terms: { load: () => import('./activities/terms'), grouping: ['solo', 'partner'], camera: false, check: 'Answers checked' },
  massWeight: { load: () => import('./activities/massWeight'), grouping: ['solo', 'partner'], camera: false, check: 'Answers checked' },
  frontalKnee: { load: () => import('./activities/frontalKnee'), grouping: ['solo', 'partner'], camera: true, check: 'Measured by camera, or self-confirmed' },
  leverBuilder: { load: () => import('./activities/leverBuilder'), grouping: ['solo', 'partner'], camera: false, check: 'Answers checked' },
  leverWorksheet: { load: () => import('./activities/leverWorksheet'), grouping: ['solo', 'partner', 'group'], camera: false, check: 'Answers checked' },
  leverOnMe: { load: () => import('./activities/leverOnMe'), grouping: ['solo', 'partner'], camera: true, check: 'Lever answer checked; the camera part is a demonstration' },
  forceSort: { load: () => import('./activities/forceSort'), grouping: ['solo', 'partner'], camera: false, check: 'Answers checked' },
  pathTrace: { load: () => import('./activities/pathTrace'), grouping: ['solo', 'partner'], camera: true, check: 'Path shape measured by camera' },
  sscJumps: { load: () => import('./activities/sscJumps'), grouping: ['solo', 'partner', 'group'], camera: true, check: 'Jump heights measured by camera, or entered by hand' },
  comSandbox: { load: () => import('./activities/comSandbox'), grouping: ['solo', 'partner'], camera: false, check: 'Answers checked' },
  dummyPlanes: { load: () => import('./activities/dummyPlanes'), grouping: ['solo', 'partner'], camera: false, check: 'Axis pins checked' },
  guidedPlane: { load: () => import('./activities/guidedPlane'), grouping: ['solo', 'partner', 'group'], camera: true, check: 'Auto-checked where the camera can see it; otherwise self-confirmed' },
  freePlane: { load: () => import('./activities/freePlane'), grouping: ['solo', 'partner', 'group'], camera: true, check: 'Auto-checked where the camera can see it; otherwise self-confirmed' },
  dummyClips: { load: () => import('./activities/dummyClips'), grouping: ['solo', 'partner'], camera: false, check: 'Answers checked' },
  motionTable: { load: () => import('./activities/motionTable'), grouping: ['solo', 'partner', 'group'], camera: false, check: 'Answers checked' },
  phaseLabel: { load: () => import('./activities/phaseLabel'), grouping: ['solo', 'partner'], camera: true, check: 'Labelled live by camera, or self-confirmed' },
  chainCheck: { load: () => import('./activities/chainCheck'), grouping: ['solo', 'partner', 'group'], camera: true, check: 'Checked by camera where it can see it; otherwise self-confirmed' },
  checkpointMatch: { load: () => import('./activities/checkpointMatch'), grouping: ['solo', 'partner'], camera: false, check: 'Answers checked' },
  exerciseCard: { load: () => import('./activities/exerciseCard'), grouping: ['solo', 'partner', 'group'], camera: false, check: 'Compared with the key; self-confirmed' },
};

export const GROUPING_LABEL = { solo: 'Solo', partner: 'Partner', group: 'Group' } as const;
