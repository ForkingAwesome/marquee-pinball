import {
  BALL,
  BUMPERS,
  BUMPER_KICK,
  ELEMENT_COOLDOWN_MS,
  HOLES,
  HOLE_CAPTURE_MAX_SPEED,
  HOLE_COOLDOWN_MS,
  HOLE_EXITS,
  HOLE_HOLD_MS,
  HOLE_TRAVEL_MS,
  ORBIT,
  PLUNGER,
  ROLLOVERS,
  SLINGS,
  SPINNER,
  TARGETS,
} from './constants';
import { createWorld, DEFAULT_TUNING } from './world';
import { SCORE } from '../../../shared/scoring';
import type { DailyConfig } from '../../../shared/daily';
import type { Game, GameEvent, WorldTuning } from '../../types';

export function createGame(
  daily: DailyConfig | null = null,
  tuning?: WorldTuning
): Game {
  const world = createWorld(
    tuning ??
      (daily
        ? {
            gravityScale: daily.gimmick.gravityScale,
            flipSpeedScale: daily.gimmick.flipSpeedScale,
            wallBounceBonus: daily.gimmick.wallBounceBonus,
          }
        : DEFAULT_TUNING)
  );
  const targetBodies = TARGETS.spots.map((t) =>
    world.createStaticBox(t.x, t.y, TARGETS.wPx, TARGETS.hPx)
  );

  const bumperValue = daily?.bumperValue ?? 150;
  const cooldowns = new Map<string, number>();
  let charging = false;
  let ballsLeft = SCORE.ballsPerGame;
  let bankResetAt = 0;
  let laneRestMs = 0;
  let exitHole = -1;
  let travelUntil = 0;
  let holeCooldowns = HOLES.map(() => 0);
  let rngState = 12345;

  const rng = (): number => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0xffffffff;
  };

  const ready = (key: string, ms = ELEMENT_COOLDOWN_MS): boolean => {
    const until = cooldowns.get(key) ?? 0;
    if (game.elapsedMs < until) return false;
    cooldowns.set(key, game.elapsedMs + ms);
    return true;
  };

  const parkTarget = (i: number, down: boolean): void => {
    const t = TARGETS.spots[i]!;
    world.moveBody(targetBodies[i], t.x, down ? -400 : t.y);
  };

  const resetBank = (): void => {
    bankResetAt = 0;
    game.targetsDown = TARGETS.spots.map(() => false);
    for (let i = 0; i < targetBodies.length; i++) parkTarget(i, false);
  };

  const game: Game = {
    world,
    phase: 'launch',
    score: 0,
    multiplier: 1,
    charge: 0,
    lit: ROLLOVERS.map(() => false),
    elapsedMs: 0,
    stats: { bumpers: 0, slings: 0, rollovers: 0 },
    maxMult: 1,
    targetsDown: TARGETS.spots.map(() => false),
    holeHoldUntil: 0,
    activeHole: -1,

    flip(side, pressed) {
      if (game.phase === 'gameover') return;
      world.setFlipper(side, pressed);
    },

    beginCharge() {
      if (game.phase !== 'launch') return;
      charging = true;
    },

    endCharge() {
      if (game.phase !== 'launch' || !charging) return [];
      charging = false;
      const speed =
        PLUNGER.minSpeed + (PLUNGER.maxSpeed - PLUNGER.minSpeed) * game.charge;
      game.charge = 0;
      world.kickBall(0, speed);
      game.phase = 'play';
      return [{ type: 'launch' }];
    },

    restart() {
      game.phase = 'launch';
      game.score = 0;
      game.multiplier = 1;
      game.charge = 0;
      game.lit = ROLLOVERS.map(() => false);
      game.elapsedMs = 0;
      game.stats = { bumpers: 0, slings: 0, rollovers: 0 };
      game.maxMult = 1;
      game.holeHoldUntil = 0;
      game.activeHole = -1;
      charging = false;
      ballsLeft = SCORE.ballsPerGame;
      exitHole = -1;
      travelUntil = 0;
      laneRestMs = 0;
      holeCooldowns = HOLES.map(() => 0);
      cooldowns.clear();
      resetBank();
      world.resetBall();
    },

    step(deltaMs) {
      const events: GameEvent[] = [];
      game.elapsedMs += deltaMs;

      if (charging && game.phase === 'launch') {
        game.charge = Math.min(
          1,
          game.charge + (PLUNGER.chargePerSec * deltaMs) / 1000
        );
      }

      world.step(deltaMs);
      const b = world.ball();

      if (game.phase === 'play') {
        for (let i = 0; i < BUMPERS.length; i++) {
          const bp = BUMPERS[i]!;
          const d = Math.hypot(b.x - bp.x, b.y - bp.y);
          if (d < bp.r + BALL.radiusPx + 2 && ready(`bumper${i}`)) {
            const nx = (b.x - bp.x) / (d || 1);
            const ny = (b.y - bp.y) / (d || 1);
            world.addBallVelocity(nx * BUMPER_KICK, -ny * BUMPER_KICK);
            const value = bumperValue * game.multiplier;
            game.score += value;
            game.stats.bumpers++;
            events.push({ type: 'bumper', x: bp.x, y: bp.y, value });
          }
        }

        for (let i = 0; i < SLINGS.length; i++) {
          const s = SLINGS[i]!;
          const [fx1, fy1] = s.pts[0]!;
          const [fx2, fy2] = s.pts[1]!;
          const dx = fx2 - fx1;
          const dy = fy2 - fy1;
          const t = Math.max(
            0,
            Math.min(
              1,
              ((b.x - fx1) * dx + (b.y - fy1) * dy) / (dx * dx + dy * dy)
            )
          );
          const cx = fx1 + dx * t;
          const cy = fy1 + dy * t;
          const d = Math.hypot(b.x - cx, b.y - cy);
          if (d < BALL.radiusPx + 6 && ready(`sling${i}`, 420)) {
            if (t > 0.72) {
              const len = Math.hypot(dx, dy) || 1;
              world.addBallVelocity((dx / len) * 8, (-dy / len) * 8);
            } else {
              world.addBallVelocity(s.kick.x, s.kick.y);
            }
            const value = SCORE.sling * game.multiplier;
            game.score += value;
            game.stats.slings++;
            events.push({ type: 'sling', x: cx, y: cy, value });
          }
        }

        for (let i = 0; i < ROLLOVERS.length; i++) {
          const r = ROLLOVERS[i]!;
          const d = Math.hypot(b.x - r.x, b.y - r.y);
          if (d < r.r + BALL.radiusPx && ready(`roll${i}`) && !game.lit[i]) {
            game.lit[i] = true;
            const value = SCORE.rollover * game.multiplier;
            game.score += value;
            game.stats.rollovers++;
            events.push({ type: 'rollover', x: r.x, y: r.y, value, index: i });
            if (game.lit.every(Boolean)) {
              game.multiplier = Math.min(
                SCORE.allLitMultiplierCap,
                game.multiplier + 1
              );
              game.maxMult = Math.max(game.maxMult, game.multiplier);
              game.lit = ROLLOVERS.map(() => false);
              events.push({ type: 'multiplier', value: game.multiplier });
            }
          }
        }

        for (let i = 0; i < TARGETS.spots.length; i++) {
          if (game.targetsDown[i]) continue;
          const t = TARGETS.spots[i]!;
          const d = Math.hypot(b.x - t.x, b.y - t.y);
          if (d < TARGETS.hitR + BALL.radiusPx && ready(`target${i}`)) {
            game.targetsDown[i] = true;
            parkTarget(i, true);
            const value = TARGETS.value * game.multiplier;
            game.score += value;
            events.push({ type: 'target', x: t.x, y: t.y, value, index: i });
            if (game.targetsDown.every(Boolean)) {
              const bonus = TARGETS.bankBonus * game.multiplier;
              game.score += bonus;
              bankResetAt = game.elapsedMs + TARGETS.resetMs;
              events.push({ type: 'bank', value: bonus });
            }
          }
        }
        if (bankResetAt && game.elapsedMs >= bankResetAt) resetBank();

        if (game.activeHole >= 0) {
          const entry = HOLES[game.activeHole]!;
          const exit = HOLES[exitHole]!;
          if (game.elapsedMs < game.holeHoldUntil) {
            world.resetBall(entry.x, entry.y);
          } else if (game.elapsedMs < travelUntil) {
            world.resetBall(exit.x, exit.y);
          } else {
            world.resetBall(exit.x, exit.y);
            world.kickBall(exit.eject.vx, exit.eject.vy);
            const value = entry.value * game.multiplier;
            game.score += value;
            holeCooldowns[game.activeHole] = game.elapsedMs + HOLE_COOLDOWN_MS;
            holeCooldowns[exitHole] = game.elapsedMs + HOLE_COOLDOWN_MS;
            events.push({ type: 'saucerOut', x: exit.x, y: exit.y, value });
            game.activeHole = -1;
            game.holeHoldUntil = 0;
            exitHole = -1;
            travelUntil = 0;
          }
        } else {
          for (let i = 0; i < HOLES.length; i++) {
            if (game.elapsedMs < holeCooldowns[i]!) continue;
            const h = HOLES[i]!;
            const d = Math.hypot(b.x - h.x, b.y - h.y);
            if (d < h.r && b.speed < HOLE_CAPTURE_MAX_SPEED) {
              game.activeHole = i;
              const exits = HOLE_EXITS.filter((e) => e !== i);
              exitHole = exits[Math.floor(rng() * exits.length)]!;
              game.holeHoldUntil = game.elapsedMs + HOLE_HOLD_MS;
              travelUntil = game.holeHoldUntil + HOLE_TRAVEL_MS;
              events.push({ type: 'saucerIn', x: h.x, y: h.y });
              break;
            }
          }
        }

        {
          const d = Math.hypot(b.x - SPINNER.x, b.y - SPINNER.y);
          if (d < SPINNER.r + BALL.radiusPx && ready('spinner')) {
            const spins = Math.max(2, Math.min(14, Math.round(b.speed * 0.6)));
            const value = SPINNER.valuePerSpin * spins * game.multiplier;
            game.score += value;
            events.push({
              type: 'spinner',
              x: SPINNER.x,
              y: SPINNER.y,
              value,
              spins,
            });
          }
        }

        {
          const d = Math.hypot(b.x - ORBIT.x, b.y - ORBIT.y);
          if (
            d < ORBIT.r &&
            b.speed > ORBIT.minSpeed &&
            ready('orbit', ORBIT.cooldownMs)
          ) {
            const value = ORBIT.value * game.multiplier;
            game.score += value;
            events.push({ type: 'orbit', value });
          }
        }

        if (game.ballInLane() && b.speed < 0.5) {
          laneRestMs += deltaMs;
          if (laneRestMs > 1200) {
            laneRestMs = 0;
            world.resetBall();
            game.phase = 'launch';
            events.push({ type: 'relaunch' });
          }
        } else {
          laneRestMs = 0;
        }

        if (world.isDrained()) {
          ballsLeft -= 1;
          if (ballsLeft > 0) {
            world.resetBall();
            game.phase = 'launch';
            events.push({ type: 'drain', ballsLeft });
          } else {
            game.phase = 'gameover';
            events.push({ type: 'drain', ballsLeft: 0 });
            events.push({ type: 'gameover', score: game.score });
          }
        }
      } else if (game.phase === 'launch' && world.isDrained()) {
        world.resetBall();
      }

      return events;
    },

    ballUnderground() {
      return game.activeHole >= 0 && game.elapsedMs >= game.holeHoldUntil;
    },

    ballInLane() {
      const b = world.ball();
      return b.x > PLUNGER.zone.x0 && b.y > PLUNGER.zone.y0;
    },
  };

  return game;
}
