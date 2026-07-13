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
import { fetchInit, postScore } from '../net';
import type { InitResponse, ScoreResponse } from '../../shared/api';

type Flash = { x: number; y: number; r: number; t: number };

export class TableScene extends Phaser.Scene {
  private gc!: GameController;
  private staticG!: Phaser.GameObjects.Graphics;
  private dynG!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private marqueeText!: Phaser.GameObjects.Text;
  private boardText!: Phaser.GameObjects.Text;
  private flashes: Flash[] = [];
  private init: InitResponse | null = null;
  private lastResult: ScoreResponse | null = null;

  constructor() {
    super('Table');
  }

  create(): void {
    const daily = getDailyConfig(utcDateKey(new Date()));
    this.gc = new GameController(daily);
    void this.loadInit();

    this.staticG = this.add.graphics();
    this.dynG = this.add.graphics();
    this.drawStatic();

    this.scoreText = this.add
      .text(GAME_W / 2, 40, '0', { fontFamily: 'monospace', fontSize: '44px', color: '#ffffff' })
      .setOrigin(0.5, 0);
    this.infoText = this.add
      .text(GAME_W / 2, 92, '', { fontFamily: 'monospace', fontSize: '20px', color: '#8899cc' })
      .setOrigin(0.5, 0);
    this.promptText = this.add
      .text(GAME_W / 2, 860, '', { fontFamily: 'monospace', fontSize: '26px', color: '#ffcc44', align: 'center' })
      .setOrigin(0.5, 0.5);
    this.marqueeText = this.add
      .text(GAME_W / 2, 130, '', { fontFamily: 'monospace', fontSize: '20px', color: '#ffd700' })
      .setOrigin(0.5, 0);
    this.boardText = this.add
      .text(GAME_W / 2, 600, '', { fontFamily: 'monospace', fontSize: '20px', color: '#aabbee', align: 'center' })
      .setOrigin(0.5, 0);

    this.setupInput();
    this.refreshHud();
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
      if (this.gc.phase === 'gameover') {
        this.gc.restart();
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
        this.handleEvents(this.gc.endCharge());
        return;
      }
      this.applyFlipPointers(p);
    });

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-LEFT', () => this.gc.flip(0, true));
      kb.on('keyup-LEFT', () => this.gc.flip(0, false));
      kb.on('keydown-RIGHT', () => this.gc.flip(1, true));
      kb.on('keyup-RIGHT', () => this.gc.flip(1, false));
      kb.on('keydown-SPACE', () => {
        if (this.gc.phase === 'gameover') {
          this.gc.restart();
          this.refreshHud();
        } else {
          this.gc.beginCharge();
        }
      });
      kb.on('keyup-SPACE', () => this.handleEvents(this.gc.endCharge()));
    }
  }

  private applyFlipPointers(_p: Phaser.Input.Pointer): void {
    let left = false;
    let right = false;
    for (const ptr of this.input.manager.pointers) {
      if (!ptr.isDown) continue;
      if (ptr.worldX < GAME_W / 2) left = true;
      else right = true;
    }
    this.gc.flip(0, left);
    this.gc.flip(1, right);
  }

  override update(_time: number, deltaMs: number): void {
    const events = this.gc.step(Math.min(deltaMs, 50));
    this.handleEvents(events);
    this.drawDynamic(deltaMs);
  }

  private handleEvents(events: GameEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'bumper':
          this.flashes.push({ x: e.x, y: e.y, r: 44, t: 1 });
          this.cameras.main.shake(60, 0.004);
          break;
        case 'sling':
          this.flashes.push({ x: e.x, y: e.y, r: 36, t: 1 });
          break;
        case 'rollover':
          this.flashes.push({ x: e.x, y: e.y, r: 30, t: 1 });
          break;
        case 'multiplier':
          this.cameras.main.flash(120, 60, 40, 120);
          break;
        case 'drain':
          this.cameras.main.shake(150, 0.006);
          break;
        case 'gameover':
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
    const table = d ? `TABLE #${d.tableNo} · ${d.gimmick.name.toUpperCase()}` : '';
    this.infoText.setText(
      `${table}   BALLS ${this.gc.ballsLeft}   x${this.gc.multiplier}`
    );
    if (this.gc.phase === 'launch') {
      this.promptText.setText('HOLD & RELEASE TO LAUNCH');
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

    // Marquee banner
    const m = this.lastResult ? this.init?.marquee : this.init?.marquee;
    if (m) {
      const spot = m.spotlight && m.spotlight.kind === 'subreddit' ? ` · 🔦 r/${m.spotlight.value}` : '';
      this.marqueeText.setText(`👑 u/${m.username} · ${m.score.toLocaleString('en-US')}${spot}`);
    } else if (this.init) {
      this.marqueeText.setText('👑 MARQUEE UNCLAIMED — TOP THE BOARD TO OWN IT');
    }

    // Leaderboard panel (only while idle at gameover)
    if (this.gc.phase === 'gameover') {
      const top = this.lastResult?.top ?? this.init?.top ?? [];
      const rows = top.slice(0, 5).map((e) => `#${e.rank}  u/${e.username}  ${e.score.toLocaleString('en-US')}`);
      this.boardText.setText(rows.length ? ['— TODAY —', ...rows].join('\n') : '');
    } else {
      this.boardText.setText('');
    }
  }

  private drawStatic(): void {
    const g = this.staticG;
    g.clear();
    g.lineStyle(4, 0x3355aa, 1);
    for (const line of buildWalls()) {
      if (line.oneSided) g.lineStyle(2, 0x2255ff, 0.5);
      const pts = line.loop ? [...line.pts, line.pts[0]!] : line.pts;
      g.beginPath();
      g.moveTo(pts[0]![0], pts[0]![1]);
      for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]![0], pts[i]![1]);
      g.strokePath();
      if (line.oneSided) g.lineStyle(4, 0x3355aa, 1);
    }
    // Slingshot fills
    g.fillStyle(0x224477, 1);
    for (const s of SLINGS) {
      g.fillTriangle(s.pts[0]![0], s.pts[0]![1], s.pts[1]![0], s.pts[1]![1], s.pts[2]![0], s.pts[2]![1]);
    }
    // Bumper bases
    for (const b of BUMPERS) {
      g.fillStyle(0x333366, 1);
      g.fillCircle(b.x, b.y, b.r);
      g.lineStyle(3, 0x6688ff, 1);
      g.strokeCircle(b.x, b.y, b.r);
    }
  }

  private drawDynamic(deltaMs: number): void {
    const g = this.dynG;
    g.clear();

    // Rollover lights
    for (let i = 0; i < ROLLOVERS.length; i++) {
      const r = ROLLOVERS[i]!;
      if (this.gc.lit[i]) {
        g.fillStyle(0xffcc44, 0.9);
        g.fillCircle(r.x, r.y, r.r * 0.6);
      }
      g.lineStyle(2, 0xffcc44, 0.8);
      g.strokeCircle(r.x, r.y, r.r * 0.6);
    }

    // Element hit flashes
    for (const f of this.flashes) {
      f.t -= deltaMs / 220;
      if (f.t > 0) {
        g.lineStyle(4, 0xffffff, f.t);
        g.strokeCircle(f.x, f.y, f.r * (1.6 - 0.6 * f.t));
      }
    }
    this.flashes = this.flashes.filter((f) => f.t > 0);

    // Plunger charge meter
    if (this.gc.phase === 'launch') {
      const h = 220 * this.gc.charge;
      g.fillStyle(0xff5544, 0.9);
      g.fillRect(GAME_W - 30, 1240 - h, 18, h);
      g.lineStyle(2, 0xffffff, 0.6);
      g.strokeRect(GAME_W - 30, 1020, 18, 220);
    }

    // Ball
    const ball = this.gc.world.ball();
    g.fillStyle(0xdddddd, 1);
    g.fillCircle(ball.x, ball.y, BALL.radiusPx);

    // Flippers
    g.fillStyle(0xff9933, 1);
    for (const side of [0, 1] as const) {
      const f = this.gc.world.flippers[side];
      const angle = this.gc.world.flipperAngle(side);
      const tipX = f.pivotPx.x + f.dir * FLIPPER.lengthPx * Math.cos(angle);
      const tipY = f.pivotPx.y - f.dir * FLIPPER.lengthPx * Math.sin(angle);
      g.fillCircle(f.pivotPx.x, f.pivotPx.y, FLIPPER.radiusPx);
      g.fillCircle(tipX, tipY, FLIPPER.radiusPx);
      g.lineStyle(FLIPPER.radiusPx * 2, 0xff9933, 1);
      g.lineBetween(f.pivotPx.x, f.pivotPx.y, tipX, tipY);
    }

    // Lane hint while waiting
    if (this.gc.phase === 'launch') {
      g.lineStyle(2, 0xffcc44, 0.5);
      g.strokeCircle(ball.x, ball.y, BALL.radiusPx + 6);
    }
  }
}
