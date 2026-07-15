import {
  BALL,
  BUMPERS,
  BUMPER_KICK,
  ELEMENT_COOLDOWN_MS,
  EXTRA_HOLE,
  HOLES,
  HOLE_CAPTURE_MAX_SPEED,
  HOLE_COOLDOWN_MS,
  HOLE_HOLD_MS,
  LAUNCH,
  MINI_COOLDOWN_MS,
  MINI_HIT_R,
  MINI_TARGETS,
  PLUNGER,
  ROLLOVERS,
  SLINGS,
  SPIN_HOLE,
  TUBE,
} from './constants';
import { createWorld, DEFAULT_TUNING } from './world';
import { SCORE } from '../../../shared/scoring';
import type { DailyConfig } from '../../../shared/daily';
import type {
  Game,
  GameEvent,
  MiniKind,
  TransitBall,
  WorldTuning,
} from '../../types';

const pathSegs = (() => {
  const segs: { from: [number, number]; to: [number, number]; len: number }[] =
    [];
  for (let i = 1; i < LAUNCH.path.length; i++) {
    const from = LAUNCH.path[i - 1]!;
    const to = LAUNCH.path[i]!;
    segs.push({ from, to, len: Math.hypot(to[0] - from[0], to[1] - from[1]) });
  }
  return segs;
})();
const pathLen = pathSegs.reduce((sum, s) => sum + s.len, 0);
const distAtY = (y: number): number => {
  let acc = 0;
  for (const s of pathSegs) {
    if (s.from[1] >= y && s.to[1] < y) {
      return acc + s.len * ((s.from[1] - y) / (s.from[1] - s.to[1]));
    }
    acc += s.len;
  }
  return acc;
};
const weakDist = distAtY(LAUNCH.weakExit.y);
const medDist = distAtY(LAUNCH.medExit.y);

function pathAt(dist: number): [number, number] {
  let acc = 0;
  for (const s of pathSegs) {
    if (dist <= acc + s.len) {
      const f = (dist - acc) / s.len;
      return [
        s.from[0] + (s.to[0] - s.from[0]) * f,
        s.from[1] + (s.to[1] - s.from[1]) * f,
      ];
    }
    acc += s.len;
  }
  return LAUNCH.path[LAUNCH.path.length - 1]!;
}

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

  const bumperValue = daily?.bumperValue ?? 100;
  const cooldowns = new Map<string, number>();
  let charging = false;
  let ballsLeft = SCORE.ballsPerGame;
  let restMs = 0;
  let extraAwarded = false;
  let laneRestMs = 0;
  let holeCooldowns = HOLES.map(() => 0);
  let bumperSpots = BUMPERS.map(() => ({ x: -999, y: -999 }));
  let bumperWedges = BUMPERS.map(() => 0);
  let rngState = 12345;
  let ride: {
    kind: 'launch' | 'topRun' | 'skillHold' | 'skillTube' | 'tube';
    dist: number;
    charge: number;
    until: number;
    lit: boolean;
  } | null = null;

  const rng = (): number => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0x100000000;
  };

  const ready = (key: string, ms = ELEMENT_COOLDOWN_MS): boolean => {
    const until = cooldowns.get(key) ?? 0;
    if (game.elapsedMs < until) return false;
    cooldowns.set(key, game.elapsedMs + ms);
    return true;
  };

  const val = (base: number): number =>
    base * game.multiplier * (game.elapsedMs < game.x2Until ? 2 : 1);

  const bumpMultiplier = (events: GameEvent[]): void => {
    game.multiplier = Math.min(SCORE.multiplierCap, game.multiplier + 1);
    game.maxMult = Math.max(game.maxMult, game.multiplier);
    events.push({ type: 'multiplier', value: game.multiplier });
  };

  const lightLamp = (i: number, events: GameEvent[]): void => {
    if (game.lit[i]) return;
    game.lit[i] = true;
    const r = ROLLOVERS[i]!;
    const value = val(SCORE.lamp);
    game.score += value;
    game.stats.rollovers++;
    events.push({ type: 'lamp', x: r.x, y: r.y, value, index: i });
    if (game.lit.every(Boolean)) {
      if (!extraAwarded && !game.extraLit) {
        game.extraLit = true;
        events.push({ type: 'extraLit' });
      } else {
        game.lit = ROLLOVERS.map(() => false);
        bumpMultiplier(events);
      }
    }
  };

  const applyMystery = (x: number, y: number, events: GameEvent[]): void => {
    const roll = rng();
    if (roll < 0.45) {
      const value = val([1000, 2500, 5000][Math.floor(rng() * 3)]!);
      game.score += value;
      events.push({ type: 'mystery', x, y, label: 'POINTS', value });
    } else if (roll < 0.7) {
      const unlit = game.lit.findIndex((l) => !l);
      events.push({ type: 'mystery', x, y, label: 'LAMP LIT', value: 0 });
      if (unlit >= 0) lightLamp(unlit, events);
    } else if (roll < 0.9) {
      events.push({ type: 'mystery', x, y, label: 'MULTIPLIER', value: 0 });
      bumpMultiplier(events);
    } else {
      events.push({ type: 'mystery', x, y, label: 'LOCK LIT', value: 0 });
      if (!game.lockLit) {
        game.lockLit = true;
        events.push({ type: 'lockLit' });
      }
    }
  };

  const hitMini = (kind: MiniKind, x: number, y: number, events: GameEvent[]): void => {
    game.miniHit[kind] = true;
    if (kind === 'bonus') {
      const value = val(SCORE.bonusTarget);
      game.score += value;
      events.push({ type: 'bonus', x, y, value });
    } else if (kind === 'x2') {
      game.x2Until = game.elapsedMs + SCORE.x2DurationMs;
      events.push({ type: 'x2', until: game.x2Until });
    } else {
      applyMystery(x, y, events);
    }
    if (
      !game.lockLit &&
      game.miniHit.bonus &&
      game.miniHit.x2 &&
      game.miniHit.mystery
    ) {
      game.lockLit = true;
      events.push({ type: 'lockLit' });
    }
  };

  const stepRide = (deltaMs: number, events: GameEvent[]): void => {
    const r = ride!;
    if (r.kind === 'launch') {
      r.dist += (LAUNCH.speedPxPerSec * (0.7 + 0.5 * r.charge) * deltaMs) / 1000;
      if (r.charge < LAUNCH.weakMax && r.dist >= weakDist) {
        ride = null;
        world.resetBall(LAUNCH.weakExit.x, LAUNCH.weakExit.y);
        world.kickBall(LAUNCH.weakExit.vx - 4 * r.charge, LAUNCH.weakExit.vy);
        return;
      }
      if (r.charge < LAUNCH.medMax && r.dist >= medDist) {
        ride = null;
        world.resetBall(LAUNCH.medExit.x, LAUNCH.medExit.y);
        world.kickBall(LAUNCH.medExit.vx, LAUNCH.medExit.vy);
        return;
      }
      if (r.dist >= pathLen) {
        const [sw0, sw1] = LAUNCH.skillWindow;
        if (r.charge >= sw0 && r.charge <= sw1) {
          const value = val(SCORE.skillShot);
          game.score += value;
          events.push({ type: 'skill', value });
          ride = {
            kind: 'skillHold',
            dist: pathLen,
            charge: r.charge,
            until: game.elapsedMs + LAUNCH.holdMs,
            lit: false,
          };
        } else {
          ride = {
            kind: 'topRun',
            dist: pathLen,
            charge: r.charge,
            until: game.elapsedMs + LAUNCH.topRunMs,
            lit: false,
          };
        }
        return;
      }
      const [x, y] = pathAt(r.dist);
      world.resetBall(x, y);
      return;
    }
    if (game.elapsedMs < r.until) {
      const park =
        r.kind === 'tube'
          ? TUBE.exit
          : { x: LAUNCH.path[6]![0], y: LAUNCH.path[6]![1] };
      world.resetBall(park.x, park.y);
      return;
    }
    if (r.kind === 'topRun') {
      const value = val(SCORE.luckyExit);
      game.score += value;
      events.push({
        type: 'saucerOut',
        x: LAUNCH.topDrop.x,
        y: 60,
        value,
      });
      ride = null;
      world.resetBall(LAUNCH.topDrop.x, LAUNCH.topDrop.y);
      world.kickBall(LAUNCH.topDrop.vx, LAUNCH.topDrop.vy);
      return;
    }
    if (r.kind === 'skillHold') {
      ride = {
        kind: 'skillTube',
        dist: 0,
        charge: 0,
        until: game.elapsedMs + LAUNCH.tubeMs,
        lit: false,
      };
      return;
    }
    if (r.kind === 'skillTube') {
      ride = null;
      world.resetBall(LAUNCH.spoutExit.x, LAUNCH.spoutExit.y);
      world.kickBall(LAUNCH.spoutEject.vx, LAUNCH.spoutEject.vy);
      return;
    }
    const value = val(r.lit ? SCORE.lockBonus : SCORE.tubeRide);
    game.score += value;
    events.push({ type: 'lockOut', value });
    if (r.lit) {
      game.miniHit = { bonus: false, x2: false, mystery: false };
      game.lockLit = false;
      bumpMultiplier(events);
    }
    ride = null;
    world.resetBall(TUBE.exit.x, TUBE.exit.y);
    world.kickBall(TUBE.eject.vx, TUBE.eject.vy);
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
    miniHit: { bonus: false, x2: false, mystery: false },
    lockLit: false,
    extraLit: false,
    x2Until: 0,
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
      ride = {
        kind: 'launch',
        dist: 0,
        charge: game.charge,
        until: 0,
        lit: false,
      };
      game.charge = 0;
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
      game.miniHit = { bonus: false, x2: false, mystery: false };
      game.lockLit = false;
      game.extraLit = false;
      game.x2Until = 0;
      game.holeHoldUntil = 0;
      game.activeHole = -1;
      charging = false;
      restMs = 0;
      laneRestMs = 0;
      bumperSpots = BUMPERS.map(() => ({ x: -999, y: -999 }));
      bumperWedges = BUMPERS.map(() => 0);
      ballsLeft = SCORE.ballsPerGame;
      extraAwarded = false;
      ride = null;
      holeCooldowns = HOLES.map(() => 0);
      cooldowns.clear();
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

      if (ride) {
        stepRide(deltaMs, events);
        return events;
      }

      const b = world.ball();

      if (game.phase === 'play') {
        for (let i = 0; i < BUMPERS.length; i++) {
          const bp = BUMPERS[i]!;
          const d = Math.hypot(b.x - bp.x, b.y - bp.y);
          if (d < bp.r + BALL.radiusPx + 2 && ready(`bumper${i}`)) {
            const spot = bumperSpots[i]!;
            const wedged =
              Math.hypot(b.x - spot.x, b.y - spot.y) < 24 && b.speed < 6;
            bumperSpots[i] = { x: b.x, y: b.y };
            bumperWedges[i] = wedged ? bumperWedges[i]! + 1 : 0;
            if (wedged) {
              const nx = (b.x - bp.x) / (d || 1);
              const ny = (b.y - bp.y) / (d || 1);
              const dir = (nx < 0 ? 1 : -1) * (bumperWedges[i]! % 2 ? 1 : -1);
              world.kickBall(dir * ny * 14, dir * nx * 14);
            } else {
              const nx = (b.x - bp.x) / (d || 1);
              const ny = (b.y - bp.y) / (d || 1);
              world.addBallVelocity(
                nx * BUMPER_KICK + (rng() - 0.5) * 4,
                -ny * BUMPER_KICK
              );
            }
            const value = val(bumperValue);
            game.score += value;
            game.stats.bumpers++;
            events.push({ type: 'bumper', x: bp.x, y: bp.y, value });
          }
        }

        for (let i = 0; i < SLINGS.length; i++) {
          const sl = SLINGS[i]!;
          const [fx1, fy1] = sl.pts[0]!;
          const [fx2, fy2] = sl.pts[1]!;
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
              world.addBallVelocity(sl.kick.x, sl.kick.y);
            }
            const value = val(SCORE.sling);
            game.score += value;
            game.stats.slings++;
            events.push({ type: 'sling', x: cx, y: cy, value });
          }
        }

        for (let i = 0; i < ROLLOVERS.length; i++) {
          const r = ROLLOVERS[i]!;
          if (game.lit[i]) continue;
          const d = Math.hypot(b.x - r.x, b.y - r.y);
          if (d < r.r + BALL.radiusPx && ready(`lamp${i}`)) {
            lightLamp(i, events);
          }
        }

        for (const m of MINI_TARGETS) {
          const d = Math.hypot(b.x - m.x, b.y - m.y);
          if (d < MINI_HIT_R + BALL.radiusPx && ready(m.kind, MINI_COOLDOWN_MS)) {
            hitMini(m.kind, m.x, m.y, events);
          }
        }

        if (b.y < TUBE.zone.y1 && b.x < TUBE.zone.x1 && ready('tube', TUBE.cooldownMs)) {
          ride = {
            kind: 'tube',
            dist: 0,
            charge: 0,
            until:
              game.elapsedMs + (game.lockLit ? TUBE.lockHoldMs : TUBE.holdMs),
            lit: game.lockLit,
          };
          events.push({ type: 'lockIn', lit: game.lockLit });
          return events;
        }

        if (game.activeHole >= 0) {
          const h = HOLES[game.activeHole]!;
          if (game.elapsedMs < game.holeHoldUntil) {
            world.resetBall(h.x, h.y);
          } else {
            world.resetBall(h.x, h.y);
            world.kickBall(h.eject.vx, h.eject.vy);
            holeCooldowns[game.activeHole] = game.elapsedMs + HOLE_COOLDOWN_MS;
            if (game.activeHole === SPIN_HOLE) {
              const spins = 4 + Math.floor(rng() * 8);
              const value = val(SCORE.spinPerSpin * spins);
              game.score += value;
              events.push({ type: 'spin', x: h.x, y: h.y, value, spins });
            } else if (game.activeHole === EXTRA_HOLE && game.extraLit) {
              extraAwarded = true;
              game.extraLit = false;
              game.lit = ROLLOVERS.map(() => false);
              ballsLeft += 1;
              events.push({ type: 'extraBall', ballsLeft });
            } else {
              const value = val(h.value);
              game.score += value;
              events.push({ type: 'saucerOut', x: h.x, y: h.y, value });
            }
            game.activeHole = -1;
            game.holeHoldUntil = 0;
          }
        } else {
          for (let i = 0; i < HOLES.length; i++) {
            if (game.elapsedMs < holeCooldowns[i]!) continue;
            const h = HOLES[i]!;
            const d = Math.hypot(b.x - h.x, b.y - h.y);
            if (d < h.r && b.speed < HOLE_CAPTURE_MAX_SPEED) {
              game.activeHole = i;
              game.holeHoldUntil = game.elapsedMs + HOLE_HOLD_MS;
              events.push({ type: 'saucerIn', x: h.x, y: h.y });
              break;
            }
          }
        }

        if (game.ballInLane() && b.speed < 0.5) {
          laneRestMs += deltaMs;
          if (laneRestMs > 1200) {
            laneRestMs = 0;
            world.resetBall();
            game.phase = 'launch';
          }
        } else {
          laneRestMs = 0;
        }

        if (b.speed < 0.4 && !game.ballInLane() && game.activeHole < 0) {
          restMs += deltaMs;
          if (restMs > 2000) {
            restMs = 0;
            const inward = b.x < 360 ? 1 : -1;
            world.addBallVelocity(inward * (2 + rng() * 3), 5);
          }
        } else {
          restMs = 0;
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

    transit(): TransitBall | null {
      if (!ride) return null;
      if (ride.kind === 'launch') {
        const [x, y] = pathAt(ride.dist);
        return { x, y, visible: y > LAUNCH.hideAboveY };
      }
      if (ride.kind === 'topRun') {
        const [x, y] = LAUNCH.path[LAUNCH.path.length - 1]!;
        return { x, y, visible: false };
      }
      if (ride.kind === 'skillHold') {
        const [x, y] = LAUNCH.path[LAUNCH.path.length - 1]!;
        return { x, y, visible: true };
      }
      if (ride.kind === 'skillTube') {
        return { x: LAUNCH.spoutExit.x, y: LAUNCH.spoutExit.y, visible: false };
      }
      return { x: TUBE.exit.x, y: TUBE.exit.y, visible: false };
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
