// Game rules on top of the physics: plunger, scoring elements, ball/game state.
// Pure logic — no Phaser, no DOM — so tools/sim.ts can play full games headlessly.
import {
  BALL,
  BUMPERS,
  BUMPER_KICK,
  ELEMENT_COOLDOWN_MS,
  PLUNGER,
  ROLLOVERS,
  SLINGS,
  LANE,
} from './constants';
import { PinballWorld, DEFAULT_TUNING, type WorldTuning } from './world';
import { SCORE } from '../../shared/scoring';
import type { DailyConfig } from '../../shared/daily';

export type GamePhase = 'launch' | 'play' | 'gameover';

export type GameEvent =
  | { type: 'bumper'; x: number; y: number; value: number }
  | { type: 'sling'; x: number; y: number; value: number }
  | { type: 'rollover'; x: number; y: number; value: number; index: number }
  | { type: 'multiplier'; value: number }
  | { type: 'launch' }
  | { type: 'drain'; ballsLeft: number }
  | { type: 'gameover'; score: number };

export type GameMode = 'daily' | 'free';

export class GameController {
  readonly world: PinballWorld;
  readonly daily: DailyConfig | null;
  readonly mode: GameMode;

  phase: GamePhase = 'launch';
  score = 0;
  ballsLeft = SCORE.ballsPerGame;
  multiplier = 1;
  charge = 0;
  charging = false;
  lit: boolean[] = ROLLOVERS.map(() => false);
  elapsedMs = 0;
  stats = { bumpers: 0, slings: 0, rollovers: 0 };
  maxMult = 1;

  private cooldowns = new Map<string, number>();

  constructor(
    daily: DailyConfig | null = null,
    opts: { tuning?: WorldTuning; mode?: GameMode } = {}
  ) {
    this.daily = daily;
    this.mode = opts.mode ?? 'daily';
    const tuning: WorldTuning =
      opts.tuning ??
      (daily
        ? {
            gravityScale: daily.gimmick.gravityScale,
            flipSpeedScale: daily.gimmick.flipSpeedScale,
            wallBounceBonus: daily.gimmick.wallBounceBonus,
          }
        : DEFAULT_TUNING);
    this.world = new PinballWorld(tuning);
  }

  private bumperValue(): number {
    return this.daily?.bumperValue ?? 150;
  }

  flip(side: 0 | 1, pressed: boolean): void {
    if (this.phase === 'gameover') return;
    this.world.setFlipper(side, pressed);
  }

  beginCharge(): void {
    if (this.phase !== 'launch') return;
    this.charging = true;
  }

  endCharge(): GameEvent[] {
    if (this.phase !== 'launch' || !this.charging) return [];
    this.charging = false;
    const speed = PLUNGER.minSpeed + (PLUNGER.maxSpeed - PLUNGER.minSpeed) * this.charge;
    this.charge = 0;
    this.world.kickBall(0, speed);
    this.phase = 'play';
    return [{ type: 'launch' }];
  }

  restart(): void {
    this.phase = 'launch';
    this.score = 0;
    this.ballsLeft = SCORE.ballsPerGame;
    this.multiplier = 1;
    this.charge = 0;
    this.charging = false;
    this.lit = ROLLOVERS.map(() => false);
    this.elapsedMs = 0;
    this.stats = { bumpers: 0, slings: 0, rollovers: 0 };
    this.maxMult = 1;
    this.cooldowns.clear();
    this.world.resetBall();
  }

  private ready(key: string): boolean {
    const until = this.cooldowns.get(key) ?? 0;
    if (this.elapsedMs < until) return false;
    this.cooldowns.set(key, this.elapsedMs + ELEMENT_COOLDOWN_MS);
    return true;
  }

  step(deltaMs: number): GameEvent[] {
    const events: GameEvent[] = [];
    this.elapsedMs += deltaMs;

    if (this.charging && this.phase === 'launch') {
      this.charge = Math.min(1, this.charge + (PLUNGER.chargePerSec * deltaMs) / 1000);
    }

    this.world.step(deltaMs);
    const b = this.world.ball();

    if (this.phase === 'play') {
      // Pop bumpers: radial kick + score.
      for (let i = 0; i < BUMPERS.length; i++) {
        const bp = BUMPERS[i]!;
        const d = Math.hypot(b.x - bp.x, b.y - bp.y);
        if (d < bp.r + BALL.radiusPx + 2 && this.ready(`bumper${i}`)) {
          const nx = (b.x - bp.x) / (d || 1);
          const ny = (b.y - bp.y) / (d || 1);
          // screen normal → world velocity (y flips)
          this.world.addBallVelocity(nx * BUMPER_KICK, -ny * BUMPER_KICK);
          const value = this.bumperValue() * this.multiplier;
          this.score += value;
          this.stats.bumpers++;
          events.push({ type: 'bumper', x: bp.x, y: bp.y, value });
        }
      }

      // Slingshots: directional kick + score.
      for (let i = 0; i < SLINGS.length; i++) {
        const s = SLINGS[i]!;
        const d = Math.hypot(b.x - s.zone.x, b.y - s.zone.y);
        if (d < s.zone.r + BALL.radiusPx && this.ready(`sling${i}`)) {
          this.world.addBallVelocity(s.kick.x, s.kick.y);
          const value = SCORE.sling * this.multiplier;
          this.score += value;
          this.stats.slings++;
          events.push({ type: 'sling', x: s.zone.x, y: s.zone.y, value });
        }
      }

      // Rollover lanes: light + score; all lit → multiplier up, lights reset.
      for (let i = 0; i < ROLLOVERS.length; i++) {
        const r = ROLLOVERS[i]!;
        const d = Math.hypot(b.x - r.x, b.y - r.y);
        if (d < r.r + BALL.radiusPx && this.ready(`roll${i}`) && !this.lit[i]) {
          this.lit[i] = true;
          const value = SCORE.rollover * this.multiplier;
          this.score += value;
          this.stats.rollovers++;
          events.push({ type: 'rollover', x: r.x, y: r.y, value, index: i });
          if (this.lit.every(Boolean)) {
            this.multiplier = Math.min(SCORE.allLitMultiplierCap, this.multiplier + 1);
            this.maxMult = Math.max(this.maxMult, this.multiplier);
            this.lit = ROLLOVERS.map(() => false);
            events.push({ type: 'multiplier', value: this.multiplier });
          }
        }
      }

      if (this.world.isDrained()) {
        this.ballsLeft -= 1;
        if (this.ballsLeft > 0) {
          this.world.resetBall();
          this.phase = 'launch';
          events.push({ type: 'drain', ballsLeft: this.ballsLeft });
        } else {
          this.phase = 'gameover';
          events.push({ type: 'drain', ballsLeft: 0 });
          events.push({ type: 'gameover', score: this.score });
        }
      }
    } else if (this.phase === 'launch' && this.world.isDrained()) {
      // Safety: if the ball somehow drains while waiting, put it back.
      this.world.resetBall();
    }

    return events;
  }

  // True while the ball is inside the plunger lane region.
  ballInLane(): boolean {
    const b = this.world.ball();
    return b.x > LANE.innerWallX && b.y > LANE.topY - 40;
  }
}
