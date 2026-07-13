import * as Phaser from 'phaser';
import {
  GAME_W,
  BALL,
  BUMPERS,
  FLIPPER,
  ROLLOVERS,
  SLINGS,
  buildWalls,
} from './constants';
import { GameController, type GameEvent } from './GameController';
import { getDailyConfig, utcDateKey } from '../../shared/daily';
import { fetchInit, postScore, postSpotlight } from '../net';
import { showForm, showToast } from '@devvit/web/client';
import type { InitResponse, ScoreResponse } from '../../shared/api';
import { palette, type Palette } from './palette';
import { Sfx } from './audio';

type BumperPulse = { t: number };

export class TableScene extends Phaser.Scene {
  private gc!: GameController;
  private pal!: Palette;
  private sfx = new Sfx();

  private staticG!: Phaser.GameObjects.Graphics;
  private dynG!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private marqueeText!: Phaser.GameObjects.Text;
  private boardText!: Phaser.GameObjects.Text;
  private muteBtn!: Phaser.GameObjects.Text;
  private spotBtn!: Phaser.GameObjects.Text;

  private ballSprite!: Phaser.GameObjects.Image;
  private burst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private trail!: Phaser.GameObjects.Particles.ParticleEmitter;

  private init: InitResponse | null = null;
  private lastResult: ScoreResponse | null = null;
  private pulses = new Map<number, BumperPulse>();
  private flipWasPressed = [false, false];
  private bumperStreak = 0;
  private lastBumperAt = 0;

  constructor() {
    super('Table');
  }

  create(): void {
    const daily = getDailyConfig(utcDateKey(new Date()));
    this.pal = palette(daily.paletteIndex);
    this.gc = new GameController(daily);
    void this.loadInit();

    this.cameras.main.setBackgroundColor(this.pal.bg);
    this.makeTextures();

    this.staticG = this.add.graphics();
    this.drawStatic();

    // Particles under the ball sprite, above the table art.
    this.trail = this.add.particles(0, 0, 'spark', {
      speed: 8,
      lifespan: 260,
      scale: { start: 0.45, end: 0 },
      alpha: { start: 0.5, end: 0 },
      frequency: 22,
      blendMode: Phaser.BlendModes.ADD,
      tint: this.pal.walls,
      emitting: false,
    });
    this.burst = this.add.particles(0, 0, 'spark', {
      speed: { min: 60, max: 340 },
      lifespan: { min: 200, max: 480 },
      scale: { start: 0.9, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });

    this.dynG = this.add.graphics();
    this.ballSprite = this.add.image(-100, -100, 'orb');

    this.buildHud(daily.tableNo);
    this.setupInput();
    this.refreshHud();

    // Phaser 4 camera filter: subtle vignette pulls focus to the playfield.
    this.cameras.main.filters.internal.addVignette(0.5, 0.5, 0.95, 0.38);
  }

  private makeTextures(): void {
    // Soft radial spark for particles.
    const spark = this.make.graphics({ x: 0, y: 0 }, false);
    for (let i = 8; i >= 1; i--) {
      spark.fillStyle(0xffffff, i / 24);
      spark.fillCircle(16, 16, (i / 8) * 15);
    }
    spark.fillStyle(0xffffff, 1);
    spark.fillCircle(16, 16, 4);
    spark.generateTexture('spark', 32, 32);
    spark.destroy();

    // Metallic ball with specular highlight.
    const r = BALL.radiusPx;
    const orb = this.make.graphics({ x: 0, y: 0 }, false);
    orb.fillStyle(this.pal.ball, 1);
    orb.fillCircle(r + 1, r + 1, r);
    orb.fillStyle(0xffffff, 0.85);
    orb.fillCircle(r + 1 - r * 0.35, r + 1 - r * 0.35, r * 0.3);
    orb.fillStyle(0x000000, 0.18);
    orb.fillCircle(r + 1 + r * 0.3, r + 1 + r * 0.35, r * 0.42);
    orb.generateTexture('orb', r * 2 + 2, r * 2 + 2);
    orb.destroy();
  }

  private buildHud(tableNo: number): void {
    this.scoreText = this.add
      .text(GAME_W / 2, 34, '0', {
        fontFamily: 'Courier New, monospace',
        fontSize: '46px',
        fontStyle: 'bold',
        color: this.pal.text,
      })
      .setOrigin(0.5, 0);
    this.infoText = this.add
      .text(GAME_W / 2, 88, `TABLE #${tableNo}`, {
        fontFamily: 'Courier New, monospace',
        fontSize: '19px',
        color: this.pal.subtext,
      })
      .setOrigin(0.5, 0);
    this.marqueeText = this.add
      .text(GAME_W / 2, 122, '', {
        fontFamily: 'Courier New, monospace',
        fontSize: '19px',
        color: '#ffd700',
      })
      .setOrigin(0.5, 0);
    // Phaser 4 glow filter makes the marquee literally glow.
    this.marqueeText.enableFilters();
    this.marqueeText.filters?.internal.addGlow(0xffd700, 3, 0);

    this.promptText = this.add
      .text(GAME_W / 2, 856, '', {
        fontFamily: 'Courier New, monospace',
        fontSize: '25px',
        color: this.pal.text,
        align: 'center',
      })
      .setOrigin(0.5, 0.5);
    this.boardText = this.add
      .text(GAME_W / 2, 560, '', {
        fontFamily: 'Courier New, monospace',
        fontSize: '20px',
        color: this.pal.subtext,
        align: 'center',
      })
      .setOrigin(0.5, 0);
    this.muteBtn = this.add
      .text(GAME_W - 16, 16, '🔊', { fontSize: '26px' })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    this.muteBtn.on('pointerdown', () => {
      const muted = this.sfx.toggleMute();
      this.muteBtn.setText(muted ? '🔇' : '🔊');
    });
    this.spotBtn = this.add
      .text(GAME_W / 2, 152, '', {
        fontFamily: 'Courier New, monospace',
        fontSize: '18px',
        color: '#67e8f9',
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true });
    this.spotBtn.on('pointerdown', () => void this.pickSpotlight());
  }

  // The reigning champ picks which community shines on today's marquee.
  private async pickSpotlight(): Promise<void> {
    if (!this.isChamp()) return;
    const res = await showForm({
      title: 'Marquee Spotlight',
      description: 'You own the marquee today. Pick a community to shine the spotlight on.',
      acceptLabel: 'Shine',
      fields: [
        {
          type: 'string',
          name: 'subreddit',
          label: 'Subreddit (without r/)',
          required: true,
        },
      ],
    });
    if (res.action !== 'SUBMITTED') return;
    const name = String(res.values.subreddit ?? '').replace(/^r\//i, '').trim();
    const ok = await postSpotlight(name);
    if (ok) {
      showToast(`Spotlight set: r/${name}`);
      if (this.init?.marquee) {
        this.init.marquee.spotlight = { kind: 'subreddit', value: name };
      }
    } else {
      showToast('Could not set spotlight — check the subreddit name');
    }
    this.refreshHud();
  }

  private isChamp(): boolean {
    return Boolean(
      this.init?.marquee && this.init.username && this.init.marquee.username === this.init.username
    );
  }

  private async loadInit(): Promise<void> {
    this.init = await fetchInit();
    this.refreshHud();
  }

  private async submitFinalScore(): Promise<void> {
    this.lastResult = await postScore({
      score: this.gc.score,
      durationMs: this.gc.elapsedMs,
      stats: this.gc.stats,
    });
    this.refreshHud();
  }

  private setupInput(): void {
    this.input.addPointer(2);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.sfx.unlock();
      if (this.gc.phase === 'gameover') {
        this.gc.restart();
        this.lastResult = null;
        this.refreshHud();
        return;
      }
      if (this.gc.phase === 'launch') {
        this.gc.beginCharge();
        return;
      }
      this.applyFlipPointers(p);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.gc.phase === 'launch') {
        const charge = this.gc.charge;
        const evts = this.gc.endCharge();
        if (evts.length) this.sfx.launch(charge);
        this.handleEvents(evts);
        return;
      }
      this.applyFlipPointers(p);
    });

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-LEFT', () => {
        this.sfx.unlock();
        this.setFlip(0, true);
      });
      kb.on('keyup-LEFT', () => this.setFlip(0, false));
      kb.on('keydown-RIGHT', () => {
        this.sfx.unlock();
        this.setFlip(1, true);
      });
      kb.on('keyup-RIGHT', () => this.setFlip(1, false));
      kb.on('keydown-SPACE', () => {
        this.sfx.unlock();
        if (this.gc.phase === 'gameover') {
          this.gc.restart();
          this.lastResult = null;
          this.refreshHud();
        } else {
          this.gc.beginCharge();
        }
      });
      kb.on('keyup-SPACE', () => {
        const charge = this.gc.charge;
        const evts = this.gc.endCharge();
        if (evts.length) this.sfx.launch(charge);
        this.handleEvents(evts);
      });
    }
  }

  private setFlip(side: 0 | 1, pressed: boolean): void {
    if (pressed && !this.flipWasPressed[side]) this.sfx.flip();
    this.flipWasPressed[side] = pressed;
    this.gc.flip(side, pressed);
  }

  private applyFlipPointers(_p: Phaser.Input.Pointer): void {
    let left = false;
    let right = false;
    for (const ptr of this.input.manager.pointers) {
      if (!ptr.isDown) continue;
      if (ptr.worldX < GAME_W / 2) left = true;
      else right = true;
    }
    this.setFlip(0, left);
    this.setFlip(1, right);
  }

  override update(_time: number, deltaMs: number): void {
    const events = this.gc.step(Math.min(deltaMs, 50));
    this.handleEvents(events);
    this.drawDynamic(deltaMs);
  }

  private popScore(x: number, y: number, value: number, color: string): void {
    const t = this.add
      .text(x, y, `+${value}`, {
        fontFamily: 'Courier New, monospace',
        fontSize: '22px',
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5, 0.5);
    this.tweens.add({
      targets: t,
      y: y - 60,
      alpha: 0,
      duration: 600,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  private handleEvents(events: GameEvent[]): void {
    const now = this.gc.elapsedMs;
    for (const e of events) {
      switch (e.type) {
        case 'bumper': {
          if (now - this.lastBumperAt > 2000) this.bumperStreak = 0;
          this.lastBumperAt = now;
          this.bumperStreak++;
          const idx = BUMPERS.findIndex((b) => b.x === e.x && b.y === e.y);
          this.pulses.set(idx, { t: 1 });
          this.burst.setParticleTint(this.pal.bumperRing);
          this.burst.explode(14, e.x, e.y);
          this.popScore(e.x, e.y - 44, e.value, this.pal.text);
          this.cameras.main.shake(60, 0.0035);
          this.sfx.bumper(this.bumperStreak);
          break;
        }
        case 'sling':
          this.burst.setParticleTint(this.pal.walls);
          this.burst.explode(10, e.x, e.y);
          this.popScore(e.x, e.y - 36, e.value, this.pal.text);
          this.sfx.sling();
          break;
        case 'rollover':
          this.burst.setParticleTint(this.pal.accent);
          this.burst.explode(12, e.x, e.y);
          this.popScore(e.x, e.y + 40, e.value, this.pal.text);
          this.sfx.rollover();
          break;
        case 'multiplier': {
          this.sfx.multiplier();
          this.cameras.main.flash(140, 40, 30, 90);
          this.tweens.add({
            targets: this.cameras.main,
            zoom: 1.035,
            duration: 90,
            yoyo: true,
            ease: 'Sine.easeInOut',
          });
          break;
        }
        case 'drain':
          this.cameras.main.shake(150, 0.005);
          this.sfx.drain();
          break;
        case 'gameover':
          this.sfx.gameover();
          void this.submitFinalScore();
          break;
        default:
          break;
      }
    }
    if (events.length) this.refreshHud();
  }

  private refreshHud(): void {
    this.scoreText.setText(this.gc.score.toLocaleString('en-US'));
    const d = this.gc.daily;
    const gimmick = d ? d.gimmick.name.toUpperCase() : '';
    const balls = '●'.repeat(this.gc.ballsLeft) + '○'.repeat(Math.max(0, 3 - this.gc.ballsLeft));
    this.infoText.setText(
      `${d ? `TABLE #${d.tableNo}` : ''} · ${gimmick} · ${balls} · x${this.gc.multiplier}`
    );

    if (this.gc.phase === 'launch') {
      this.promptText.setText('HOLD & RELEASE\nTO LAUNCH');
    } else if (this.gc.phase === 'gameover') {
      const lines = [`GAME OVER — ${this.gc.score.toLocaleString('en-US')}`];
      const r = this.lastResult;
      if (r?.accepted) {
        if (r.beatMarquee) lines.push('🔥 YOU BEAT THE MARQUEE SCORE!');
        if (r.rank) lines.push(`TODAY'S RANK: #${r.rank}`);
      } else if (this.init && !this.init.loggedIn) {
        lines.push('LOG IN TO ENTER THE BOARD');
      }
      lines.push('TAP TO PLAY AGAIN');
      this.promptText.setText(lines.join('\n'));
    } else {
      this.promptText.setText('');
    }

    const m = this.init?.marquee;
    if (m) {
      const spot =
        m.spotlight && m.spotlight.kind === 'subreddit' ? ` · 🔦 r/${m.spotlight.value}` : '';
      this.marqueeText.setText(`👑 u/${m.username} · ${m.score.toLocaleString('en-US')}${spot}`);
    } else if (this.init) {
      this.marqueeText.setText('👑 MARQUEE UNCLAIMED — TOP THE BOARD TO OWN IT');
    }
    this.spotBtn.setText(this.isChamp() ? '[ 🔦 SET YOUR SPOTLIGHT ]' : '');

    if (this.gc.phase === 'gameover') {
      const top = this.lastResult?.top ?? this.init?.top ?? [];
      const rows = top
        .slice(0, 5)
        .map((e) => `#${e.rank}  u/${e.username}  ${e.score.toLocaleString('en-US')}`);
      this.boardText.setText(rows.length ? ['— TODAY —', ...rows].join('\n') : '');
    } else {
      this.boardText.setText('');
    }
  }

  private drawStatic(): void {
    const g = this.staticG;
    g.clear();

    // Neon tube walls: wide dim under-stroke + bright core.
    for (const pass of [
      { width: 9, color: this.pal.wallsDim, alpha: 0.9 },
      { width: 3, color: this.pal.walls, alpha: 1 },
    ]) {
      g.lineStyle(pass.width, pass.color, pass.alpha);
      for (const line of buildWalls()) {
        if (line.oneSided) continue;
        const pts = line.loop ? [...line.pts, line.pts[0]!] : line.pts;
        g.beginPath();
        g.moveTo(pts[0]![0], pts[0]![1]);
        for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]![0], pts[i]![1]);
        g.strokePath();
      }
    }

    // One-way gate: faint lit strip.
    g.lineStyle(2, this.pal.accent, 0.35);
    for (const line of buildWalls()) {
      if (!line.oneSided) continue;
      const pts = line.pts;
      g.beginPath();
      g.moveTo(pts[0]![0], pts[0]![1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]![0], pts[i]![1]);
      g.strokePath();
    }

    // Slingshot bodies.
    for (const s of SLINGS) {
      g.fillStyle(this.pal.sling, 1);
      g.fillTriangle(
        s.pts[0]![0], s.pts[0]![1],
        s.pts[1]![0], s.pts[1]![1],
        s.pts[2]![0], s.pts[2]![1]
      );
      g.lineStyle(3, this.pal.walls, 0.9);
      g.strokeTriangle(
        s.pts[0]![0], s.pts[0]![1],
        s.pts[1]![0], s.pts[1]![1],
        s.pts[2]![0], s.pts[2]![1]
      );
    }
  }

  private drawDynamic(deltaMs: number): void {
    const g = this.dynG;
    g.clear();

    // Bumpers with hit pulses.
    for (let i = 0; i < BUMPERS.length; i++) {
      const b = BUMPERS[i]!;
      const pulse = this.pulses.get(i);
      const k = pulse ? Math.max(0, pulse.t) : 0;
      g.fillStyle(this.pal.bumper, 1);
      g.fillCircle(b.x, b.y, b.r);
      g.lineStyle(3 + 3 * k, this.pal.bumperRing, 1);
      g.strokeCircle(b.x, b.y, b.r + 6 * k);
      g.fillStyle(this.pal.bumperRing, 0.5 + 0.5 * k);
      g.fillCircle(b.x, b.y, b.r * 0.35);
      if (pulse) {
        pulse.t -= deltaMs / 260;
        if (pulse.t <= 0) this.pulses.delete(i);
      }
    }

    // Rollover lights.
    for (let i = 0; i < ROLLOVERS.length; i++) {
      const r = ROLLOVERS[i]!;
      const lit = this.gc.lit[i] === true;
      if (lit) {
        g.fillStyle(this.pal.accent, 0.9);
        g.fillCircle(r.x, r.y, r.r * 0.55);
      }
      g.lineStyle(2, this.pal.accent, lit ? 1 : 0.5);
      g.strokeCircle(r.x, r.y, r.r * 0.55);
    }

    // Plunger charge meter.
    if (this.gc.phase === 'launch') {
      const h = 220 * this.gc.charge;
      g.fillStyle(0xff5544, 0.95);
      g.fillRect(GAME_W - 30, 1240 - h, 18, h);
      g.lineStyle(2, this.pal.walls, 0.7);
      g.strokeRect(GAME_W - 30, 1020, 18, 220);
    }

    // Flippers: neon capsules.
    for (const side of [0, 1] as const) {
      const f = this.gc.world.flippers[side];
      const angle = this.gc.world.flipperAngle(side);
      const tipX = f.pivotPx.x + f.dir * FLIPPER.lengthPx * Math.cos(angle);
      const tipY = f.pivotPx.y - f.dir * FLIPPER.lengthPx * Math.sin(angle);
      g.lineStyle(FLIPPER.radiusPx * 2 + 8, this.pal.wallsDim, 0.8);
      g.lineBetween(f.pivotPx.x, f.pivotPx.y, tipX, tipY);
      g.fillStyle(this.pal.flipper, 1);
      g.fillCircle(f.pivotPx.x, f.pivotPx.y, FLIPPER.radiusPx);
      g.fillCircle(tipX, tipY, FLIPPER.radiusPx);
      g.lineStyle(FLIPPER.radiusPx * 2, this.pal.flipper, 1);
      g.lineBetween(f.pivotPx.x, f.pivotPx.y, tipX, tipY);
    }

    // Ball sprite + speed-reactive trail.
    const ball = this.gc.world.ball();
    this.ballSprite.setPosition(ball.x, ball.y);
    this.trail.setPosition(ball.x, ball.y);
    const moving = this.gc.phase === 'play' && ball.speed > 4;
    if (moving && !this.trail.emitting) this.trail.start();
    if (!moving && this.trail.emitting) this.trail.stop();

    // Launch hint ring.
    if (this.gc.phase === 'launch') {
      g.lineStyle(2, this.pal.accent, 0.6);
      g.strokeCircle(ball.x, ball.y, BALL.radiusPx + 6);
    }
  }
}
