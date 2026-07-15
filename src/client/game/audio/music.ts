import { createGraph } from './context';
import type { AudioGraph, MusicNote } from '../../types';

const BPM = 108;
const SPB = 60 / BPM;
const LOOP_BEATS = 32;
const VOLUME = 0.14;

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

function buildPattern(): MusicNote[] {
  const evs: MusicNote[] = [];
  const lead: [number, number, number][] = [
    [0, 64, 0.5],
    [0.5, 67, 0.5],
    [1, 72, 1],
    [2, 67, 0.5],
    [2.5, 69, 0.5],
    [3, 67, 1],
    [4, 64, 0.5],
    [4.5, 67, 0.5],
    [5, 76, 1],
    [6, 74, 0.5],
    [6.5, 72, 0.5],
    [7, 74, 1],
    [8, 72, 0.5],
    [8.5, 69, 0.5],
    [9, 65, 1],
    [10, 69, 0.5],
    [10.5, 72, 0.5],
    [11, 74, 1],
    [12, 76, 1],
    [13, 72, 0.5],
    [13.5, 67, 0.5],
    [14, 64, 2],
    [16, 71, 0.5],
    [16.5, 69, 0.5],
    [17, 67, 1],
    [18, 74, 0.5],
    [18.5, 71, 0.5],
    [19, 67, 1],
    [20, 72, 0.5],
    [20.5, 76, 0.5],
    [21, 79, 1],
    [22, 76, 0.5],
    [22.5, 72, 0.5],
    [23, 76, 1],
    [24, 77, 1],
    [25, 74, 1],
    [26, 71, 1],
    [27, 74, 1],
    [28, 72, 2],
    [30, 67, 0.5],
    [30.5, 64, 0.5],
    [31, 72, 1],
  ];
  for (const [beat, midi, dur] of lead)
    evs.push({ beat, midi, dur, voice: 'lead' });

  const roots = [48, 48, 53, 48, 55, 48, 55, 48];
  for (let bar = 0; bar < 8; bar++) {
    const r = roots[bar]!;
    evs.push({ beat: bar * 4, midi: r, dur: 0.45, voice: 'bass' });
    evs.push({ beat: bar * 4 + 1, midi: r + 7, dur: 0.45, voice: 'bass' });
    evs.push({ beat: bar * 4 + 2, midi: r, dur: 0.45, voice: 'bass' });
    evs.push({ beat: bar * 4 + 3, midi: r + 7, dur: 0.45, voice: 'bass' });
    for (let b = 0; b < 4; b++) {
      evs.push({
        beat: bar * 4 + b + 0.5,
        midi: r + 12,
        dur: 0.18,
        voice: 'stab',
      });
      evs.push({ beat: bar * 4 + b + 0.5, midi: 0, dur: 0.02, voice: 'hat' });
    }
  }
  return evs.sort((a, b) => a.beat - b.beat);
}

const pattern = buildPattern();
let graph: AudioGraph | null = null;
let timer: number | null = null;
let loopStart = 0;
let nextIdx = 0;
let enabled = localStorage.getItem('audio.music') !== '0';

function tick(): void {
  if (!graph || !enabled) return;
  const horizon = graph.ctx.currentTime + 0.35;
  for (;;) {
    if (nextIdx >= pattern.length) {
      loopStart += LOOP_BEATS * SPB;
      nextIdx = 0;
    }
    const ev = pattern[nextIdx]!;
    const t = loopStart + ev.beat * SPB;
    if (t > horizon) break;
    nextIdx++;
    if (t < graph.ctx.currentTime - 0.02) continue;
    play(ev, t);
  }
}

function play(ev: MusicNote, t: number): void {
  const { ctx, master } = graph!;
  if (ev.voice === 'hat') {
    const len = Math.floor(ctx.sampleRate * 0.02);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++)
      d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
    src.connect(g).connect(master);
    src.start(t);
    return;
  }
  const durS = ev.dur * SPB * 0.92;
  const voices: [OscillatorType, number, number][] =
    ev.voice === 'lead'
      ? [
          ['square', ev.midi, 0.32],
          ['triangle', ev.midi + 12, 0.22],
        ]
      : ev.voice === 'bass'
        ? [['triangle', ev.midi, 0.5]]
        : [['square', ev.midi, 0.13]];
  for (const [type, midi, vol] of voices) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz(midi), t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.setTargetAtTime(0.0001, t + durS * 0.7, durS * 0.12);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + durS + 0.1);
  }
}

export const music = {
  get enabled() {
    return enabled;
  },

  start(): void {
    if (!enabled) return;
    graph ??= createGraph(VOLUME, () => enabled);
    if (graph.ctx.state === 'suspended') void graph.ctx.resume();
    if (timer === null) {
      loopStart = graph.ctx.currentTime + 0.1;
      nextIdx = 0;
      timer = window.setInterval(tick, 60);
    }
  },

  setEnabled(on: boolean): void {
    enabled = on;
    localStorage.setItem('audio.music', on ? '1' : '0');
    if (graph)
      graph.master.gain.setTargetAtTime(
        on ? VOLUME : 0,
        graph.ctx.currentTime,
        0.05
      );
    if (on) {
      music.start();
    } else if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  },
};
