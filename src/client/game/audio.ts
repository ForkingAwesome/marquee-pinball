// Zero-asset arcade audio: every sound is synthesized with WebAudio at runtime.
// The context is only created after a user gesture (Devvit webview rule), and
// suspends automatically when the page is hidden.

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  // Call from any user-input handler; safe to call repeatedly.
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend();
        else if (!this.muted) void this.ctx.resume();
      });
    }
    if (this.ctx.state === 'suspended' && !this.muted) void this.ctx.resume();
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) {
      if (this.muted) void this.ctx.suspend();
      else void this.ctx.resume();
    }
    return this.muted;
  }

  private tone(
    freq: number,
    durS: number,
    type: OscillatorType,
    vol: number,
    slideHz = 0,
    delayS = 0
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delayS;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideHz) osc.frequency.linearRampToValueAtTime(Math.max(30, freq + slideHz), t0 + durS);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + durS);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + durS + 0.02);
  }

  private noise(durS: number, vol: number, delayS = 0): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delayS;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * durS));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + durS);
    src.connect(gain).connect(this.master);
    src.start(t0);
  }

  flip(): void {
    this.tone(110, 0.05, 'square', 0.18, -40);
  }

  bumper(streak: number): void {
    this.tone(420 + Math.min(streak, 8) * 55, 0.08, 'square', 0.22, 140);
    this.noise(0.03, 0.08);
  }

  sling(): void {
    this.tone(240, 0.06, 'sawtooth', 0.16, 90);
  }

  rollover(): void {
    this.tone(880, 0.1, 'triangle', 0.2, 240);
  }

  multiplier(): void {
    this.tone(523, 0.09, 'square', 0.2);
    this.tone(659, 0.09, 'square', 0.2, 0, 0.08);
    this.tone(784, 0.14, 'square', 0.22, 0, 0.16);
  }

  launch(charge: number): void {
    this.noise(0.18, 0.15);
    this.tone(120 + 180 * charge, 0.25, 'sawtooth', 0.14, 300 * charge);
  }

  drain(): void {
    this.tone(300, 0.35, 'triangle', 0.2, -220);
  }

  gameover(): void {
    this.tone(392, 0.16, 'square', 0.18);
    this.tone(311, 0.16, 'square', 0.18, 0, 0.16);
    this.tone(233, 0.3, 'square', 0.2, 0, 0.32);
  }
}
