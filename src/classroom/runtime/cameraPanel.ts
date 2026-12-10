// The standard frame around a camera activity: what must be in view, start and stop, a fallback when the
// camera or model fails, and "I can't do this movement" (switch to the dummy alternative).
import type { Ctx } from '../activity';
import { button, h, say } from '../ui';
import { createStage, type SimScript, type Stage, type StageHooks } from './poseRuntime';

export interface CameraPanelOptions {
  /** e.g. "your whole body, side-on" */
  inView: string;
  setup: string[];
  hooks: StageHooks;
  simScript?: SimScript;
  /** What to do instead if the student cannot do the movement (shown as a button). */
  alternative?: { label: string; run: () => void };
  /** Called when the camera cannot start: offer the self-confirm route. */
  onUnavailable?: (reason: string) => void;
}

export interface CameraPanel {
  el: HTMLElement;
  stage: Stage;
  status: HTMLElement;
  /** Method to record for an automatic check: demo runs are never recorded as auto. */
  autoMethod(): 'auto' | 'demo';
}

export function cameraPanel(ctx: Ctx, o: CameraPanelOptions): CameraPanel {
  const stage = createStage(o.hooks, ctx.sim, o.simScript);
  const status = h('div', { class: 'cam-status' });
  const startBtn = button(ctx.sim !== null && o.simScript ? 'Start the demo body' : 'Start camera', async () => {
    startBtn.disabled = true;
    try {
      await stage.start();
      startBtn.hidden = true; stopBtn.hidden = false;
      ctx.announce(stage.kind === 'sim' ? 'Demo body started.' : 'Camera started.');
    } catch (e) {
      startBtn.disabled = false;
      const msg = (e as Error).message;
      say(status, 'info', `${msg} You can still complete this step: follow the instructions and mark it done yourself.`, 'Camera unavailable');
      o.onUnavailable?.(msg);
    }
  }, 'primary');
  const stopBtn = button('Stop camera', () => { stage.stop(); stopBtn.hidden = true; startBtn.hidden = false; startBtn.disabled = false; }, '', { hidden: true });
  ctx.onCleanup(() => stage.stop());
  const el = h('div', { class: 'cam-panel' },
    h('div', { class: 'card' },
      h('h3', {}, 'Set up'),
      h('ul', {}, h('li', {}, h('strong', {}, 'In view: '), o.inView), o.setup.map((s) => h('li', {}, s)),
        h('li', {}, 'Laptop on a desk and filming yourself works. A partner can hold the camera or a phone instead. Video stays on this device.')),
      h('div', { class: 'row' }, startBtn, stopBtn,
        o.alternative ? button(o.alternative.label, o.alternative.run, 'link') : null)),
    stage.el, status);
  return { el, stage, status, autoMethod: () => (stage.kind === 'sim' ? 'demo' : 'auto') };
}
