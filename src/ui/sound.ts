// Short tones for countdowns and confirmations. Sound is optional: failures are ignored.
let ac: AudioContext | null = null;

export function beep(freq: number, ms: number): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ac ??= new AC();
    const osc = ac.createOscillator(), gain = ac.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + ms / 1000);
  } catch { /* sound is optional */ }
}
