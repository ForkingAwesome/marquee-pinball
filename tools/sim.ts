import { createWorld } from '../src/client/game/core/world';
import { createGame } from '../src/client/game/core/rules';
import { getDailyConfig } from '../src/shared/daily';
import { GRAVITY, PLUNGER } from '../src/client/game/core/constants';
import type { Game, GameEvent } from '../src/client/types';

const DT = 1000 / 60;

type Result = { name: string; pass: boolean; detail: string };
const results: Result[] = [];

function check(name: string, pass: boolean, detail: string): void {
  results.push({ name, pass, detail });
}

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function launchAt(gc: Game, charge: number): GameEvent[] {
  gc.beginCharge();
  const frames = Math.ceil((charge / 0.7) * 60);
  for (let i = 0; i < frames; i++) gc.step(DT);
  return gc.endCharge();
}

function collect(gc: Game, frames: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (let f = 0; f < frames; f++) {
    for (const e of gc.step(DT))
      counts.set(e.type, (counts.get(e.type) ?? 0) + 1);
  }
  return counts;
}

function playAt(gc: Game, x: number, y: number): void {
  launchAt(gc, 0.4);
  for (let f = 0; f < 240 && gc.transit(); f++) gc.step(DT);
  gc.world.resetBall(x, y);
}

{
  const w = createWorld();
  w.resetBall(460, 420);
  for (let i = 0; i < 24; i++) w.step(DT);
  const b = w.ball();
  const expectedVy = -GRAVITY * 0.4;
  check(
    'gravity free-fall',
    Math.abs(b.vy - expectedVy) < 3,
    `vy=${b.vy.toFixed(1)} m/s (expected ≈${expectedVy.toFixed(1)})`
  );
}

{
  const w = createWorld();
  w.resetBall(200, 600);
  w.kickBall(-30, 0);
  let bounced = false;
  let minX = 9999;
  for (let i = 0; i < 60; i++) {
    w.step(DT);
    const b = w.ball();
    minX = Math.min(minX, b.x);
    if (b.vx > 5) bounced = true;
  }
  check(
    'left wall reflects ball',
    bounced && minX > -85,
    `minX=${minX.toFixed(0)}px`
  );
}

function firstEmergence(gc: Game, frames: number): { x: number; y: number } | null {
  for (let f = 0; f < frames; f++) {
    gc.step(DT);
    if (!gc.transit()) return { x: gc.world.ball().x, y: gc.world.ball().y };
  }
  return null;
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  launchAt(gc, 0.3);
  const at = firstEmergence(gc, 300);
  check(
    'weak launch drops by the spin hole',
    !!at && at.x < 680 && at.y > 580 && at.y < 700,
    `emerged at (${at?.x.toFixed(0)},${at?.y.toFixed(0)})`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  launchAt(gc, 0.6);
  const at = firstEmergence(gc, 300);
  check(
    'medium launch exits at the purple arrow',
    !!at && at.x < 680 && at.y > 350 && at.y < 460,
    `emerged at (${at?.x.toFixed(0)},${at?.y.toFixed(0)})`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  launchAt(gc, 0.9);
  const counts = collect(gc, 360);
  const b = gc.world.ball();
  check(
    'skill-window launch awards skill shot',
    (counts.get('skill') ?? 0) === 1 && !gc.transit() && b.x < 700,
    `skill=${counts.get('skill') ?? 0}, end=(${b.x.toFixed(0)},${b.y.toFixed(0)})`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  launchAt(gc, 1.0);
  const at = firstEmergence(gc, 300);
  let dropped = false;
  for (let f = 0; f < 150; f++) {
    gc.step(DT);
    const b = gc.world.ball();
    if (b.y > 150 && b.x > 240 && b.x < 480) dropped = true;
  }
  check(
    'full launch drops down the center lane from the top',
    !!at && at.y < 60 && at.x > 280 && at.x < 430 && dropped,
    `emerged at (${at?.x.toFixed(0)},${at?.y.toFixed(0)}), droppedCenter=${dropped}`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  playAt(gc, 100, 40);
  const counts = collect(gc, 200);
  const b = gc.world.ball();
  check(
    'purple tube captures and ejects',
    (counts.get('lockIn') ?? 0) === 1 &&
      (counts.get('lockOut') ?? 0) === 1 &&
      b.y > 400,
    `in=${counts.get('lockIn') ?? 0}, out=${counts.get('lockOut') ?? 0}, end=(${b.x.toFixed(0)},${b.y.toFixed(0)})`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  playAt(gc, 105, 660);
  const counts = collect(gc, 240);
  check(
    'extra-ball hole captures and pays',
    (counts.get('saucerIn') ?? 0) === 1 && (counts.get('saucerOut') ?? 0) === 1,
    `in=${counts.get('saucerIn') ?? 0}, out=${counts.get('saucerOut') ?? 0}`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  playAt(gc, 616, 640);
  const counts = collect(gc, 240);
  check(
    'spin hole captures and spins',
    (counts.get('saucerIn') ?? 0) === 1 && (counts.get('spin') ?? 0) === 1,
    `in=${counts.get('saucerIn') ?? 0}, spin=${counts.get('spin') ?? 0}`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  playAt(gc, 357, 560);
  const counts = collect(gc, 150);
  check(
    'lamp rollover + X2 target trigger',
    (counts.get('lamp') ?? 0) >= 1 && (counts.get('x2') ?? 0) >= 1,
    `lamp=${counts.get('lamp') ?? 0}, x2=${counts.get('x2') ?? 0}`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  playAt(gc, 80, 920);
  let kicked = false;
  let moved = 0;
  for (let f = 0; f < 240; f++) {
    for (const e of gc.step(DT)) if (e.type === 'sling') kicked = true;
    moved = Math.max(
      moved,
      Math.hypot(gc.world.ball().x - 80, gc.world.ball().y - 920)
    );
  }
  check(
    'sling face kicks a settling ball',
    kicked && moved > 60,
    `kicked=${kicked}, moved=${moved.toFixed(0)}px`
  );
}

{
  const w = createWorld();
  for (let i = 0; i < 30; i++) w.step(DT);
  const before = w.flipperAngle(1);
  w.setFlipper(1, true);
  const angles: number[] = [];
  for (let i = 0; i < 12; i++) {
    w.step(DT);
    angles.push(w.flipperAngle(1));
  }
  const sweep = before - angles[angles.length - 1]!;
  const framesToFull = angles.findIndex((a) => before - a > 0.9) + 1;
  check(
    'flipper sweeps fast & full',
    sweep > 0.9 && framesToFull > 0 && framesToFull <= 5,
    `sweep=${sweep.toFixed(2)} rad, full in ${framesToFull || '>12'} frames`
  );
}

{
  const w = createWorld();
  w.resetBall(430, 1168);
  for (let i = 0; i < 18; i++) w.step(DT);
  const at = w.ball();
  w.setFlipper(1, true);
  let minY = at.y;
  let maxUpVy = 0;
  for (let i = 0; i < 60; i++) {
    w.step(DT);
    const b = w.ball();
    minY = Math.min(minY, b.y);
    maxUpVy = Math.max(maxUpVy, b.vy);
  }
  const risePx = at.y - minY;
  check(
    'flipper launches ball',
    risePx > 200 || maxUpVy > 15,
    `from=(${at.x.toFixed(0)},${at.y.toFixed(0)}), rise=${risePx.toFixed(0)}px, peak vy=+${maxUpVy.toFixed(1)}`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  const rnd = lcg(777);
  const eventCounts = new Map<string, number>();
  const count = (events: { type: string }[]) => {
    for (const e of events)
      eventCounts.set(e.type, (eventCounts.get(e.type) ?? 0) + 1);
  };
  let frames = 0;
  let stall = 0;
  let maxStall = 0;

  count(launchAt(gc, 0.85));
  while (gc.phase !== 'gameover' && frames < 3600 * 6) {
    frames++;
    if (gc.phase === 'launch') {
      count(launchAt(gc, 0.2 + rnd() * 0.8));
      continue;
    }
    if (frames % 12 === 0) {
      gc.flip(0, rnd() < 0.22);
      gc.flip(1, rnd() < 0.22);
    }
    count(gc.step(DT));
    if (gc.phase === 'play' && !gc.transit() && gc.world.ball().speed < 0.3) {
      stall++;
      maxStall = Math.max(maxStall, stall);
    } else {
      stall = 0;
    }
  }

  const counts = [...eventCounts.entries()]
    .map(([k, v]) => `${k}:${v}`)
    .join(' ');
  check(
    'full game completes with scoring',
    gc.phase === 'gameover' && gc.score > 0 && maxStall < 600,
    `score=${gc.score}, mult=${gc.multiplier}, frames=${frames}, maxStall=${maxStall}f, events: ${counts}`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  launchAt(gc, 0.5);
  let drained = false;
  for (let f = 0; f < 3600 && !drained; f++) {
    for (const e of gc.step(DT)) if (e.type === 'drain') drained = true;
  }
  let maxDrift = 0;
  for (let f = 0; f < 300; f++) {
    gc.step(DT);
    const b = gc.world.ball();
    maxDrift = Math.max(
      maxDrift,
      Math.hypot(b.x - PLUNGER.ballRestPx.x, b.y - PLUNGER.ballRestPx.y)
    );
  }
  check(
    'post-drain ball stays seated',
    drained && maxDrift < 6,
    `drained=${drained}, maxDrift=${maxDrift.toFixed(1)}px over 5s idle`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  const t0 = performance.now();
  for (let i = 0; i < 600; i++) gc.step(DT);
  const perStep = (performance.now() - t0) / 600;
  check('perf: step cost', perStep < 2, `${perStep.toFixed(3)} ms/step`);
}

let failed = 0;
for (const r of results) {
  if (!r.pass) failed++;
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}: ${r.detail}`);
}
process.exit(failed ? 1 : 0);
