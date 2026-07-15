import type { AudioGraph } from '../../types';

export function createGraph(
  volume: number,
  resumeOnVisible: () => boolean
): AudioGraph {
  const ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = volume;
  master.connect(ctx.destination);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void ctx.suspend();
    else if (resumeOnVisible()) void ctx.resume();
  });
  return { ctx, master };
}
