import { createGraph } from './context';
import type { AudioGraph } from '../../types';

let graph: AudioGraph | null = null;
let muted = localStorage.getItem('audio.sfx') === '0';

function tone(
  freq: number,
  durS: number,
  type: OscillatorType,
  vol: number,
  slideHz = 0,
  delayS = 0
): void {
  if (!graph || muted) return;
  const { ctx, master } = graph;
  const t0 = ctx.currentTime + delayS;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideHz)
    osc.frequency.linearRampToValueAtTime(
      Math.max(30, freq + slideHz),
      t0 + durS
    );
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + durS);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + durS + 0.02);
}

function noise(durS: number, vol: number, delayS = 0): void {
  if (!graph || muted) return;
  const { ctx, master } = graph;
  const t0 = ctx.currentTime + delayS;
  const len = Math.max(1, Math.floor(ctx.sampleRate * durS));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + durS);
  src.connect(gain).connect(master);
  src.start(t0);
}

export const sfx = {
  get muted() {
    return muted;
  },

  unlock(): void {
    graph ??= createGraph(0.5, () => !muted);
    if (graph.ctx.state === 'suspended' && !muted) void graph.ctx.resume();
  },

  toggleMute(): boolean {
    sfx.setMuted(!muted);
    return muted;
  },

  setMuted(next: boolean): void {
    muted = next;
    localStorage.setItem('audio.sfx', next ? '0' : '1');
    if (graph) void (next ? graph.ctx.suspend() : graph.ctx.resume());
  },

  flip(): void {
    tone(110, 0.05, 'square', 0.18, -40);
  },

  bumper(streak: number): void {
    tone(420 + Math.min(streak, 8) * 55, 0.08, 'square', 0.22, 140);
    noise(0.03, 0.08);
  },

  sling(): void {
    tone(240, 0.06, 'sawtooth', 0.16, 90);
  },

  rollover(): void {
    tone(880, 0.1, 'triangle', 0.2, 240);
  },

  multiplier(): void {
    tone(523, 0.09, 'square', 0.2);
    tone(659, 0.09, 'square', 0.2, 0, 0.08);
    tone(784, 0.14, 'square', 0.22, 0, 0.16);
  },

  launch(charge: number): void {
    noise(0.18, 0.15);
    tone(120 + 180 * charge, 0.25, 'sawtooth', 0.14, 300 * charge);
  },

  drain(): void {
    tone(300, 0.35, 'triangle', 0.2, -220);
  },

  gameover(): void {
    tone(392, 0.16, 'square', 0.18);
    tone(311, 0.16, 'square', 0.18, 0, 0.16);
    tone(233, 0.3, 'square', 0.2, 0, 0.32);
  },
};
