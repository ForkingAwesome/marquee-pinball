import { createWorld } from '../src/client/game/core/world';
import { createGame } from '../src/client/game/core/rules';
import { getDailyConfig } from '../src/shared/daily';
import { GRAVITY, PLUNGER } from '../src/client/game/core/constants';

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

const inLane = (b: { x: number; y: number }) =>
  b.x > PLUNGER.zone.x0 && b.y > PLUNGER.zone.y0;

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
    bounced && minX > -45,
    `minX=${minX.toFixed(0)}px`
  );
}

for (const power of [PLUNGER.minSpeed, PLUNGER.maxSpeed]) {
  const w = createWorld();
  w.kickBall(0, power);
  let exited = false;
  let minY = 9999;
  for (let i = 0; i < 90; i++) {
    w.step(DT);
    const b = w.ball();
    minY = Math.min(minY, b.y);
    if (b.y < 120 || (b.x < 630 && b.y < 560)) exited = true;
  }
  check(
    `launch exits lane via gate @${power}m/s`,
    exited,
    `exited=${exited}, minY=${minY.toFixed(0)}`
  );
}

{
  const w = createWorld();
  w.resetBall(668, 500);
  w.kickBall(0, -2);
  let reenteredLane = false;
  for (let i = 0; i < 180; i++) {
    w.step(DT);
    const b = w.ball();
    if (inLane(b) && b.y > 640) reenteredLane = true;
  }
  const end = w.ball();
  check(
    'gate blocks re-entry from above',
    !reenteredLane,
    `reentered=${reenteredLane}, end=(${end.x.toFixed(0)},${end.y.toFixed(0)})`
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
  w.resetBall(524, 1132);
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
  let stuckInLane = 0;
  let maxLaneStreak = 0;
  let stall = 0;
  let maxStall = 0;

  gc.beginCharge();
  for (let i = 0; i < 60; i++) gc.step(DT);
  count(gc.endCharge());

  while (gc.phase !== 'gameover' && frames < 3600 * 6) {
    frames++;
    if (gc.phase === 'launch') {
      gc.beginCharge();
      for (let i = 0; i < 45; i++) gc.step(DT);
      count(gc.endCharge());
      continue;
    }
    if (frames % 12 === 0) {
      gc.flip(0, rnd() < 0.35);
      gc.flip(1, rnd() < 0.35);
    }
    count(gc.step(DT));
    if (gc.phase === 'play' && gc.world.ball().speed < 0.3) {
      stall++;
      maxStall = Math.max(maxStall, stall);
    } else {
      stall = 0;
    }
    if (gc.phase === 'play' && gc.ballInLane()) {
      stuckInLane++;
      maxLaneStreak = Math.max(maxLaneStreak, stuckInLane);
    } else {
      stuckInLane = 0;
    }
  }

  const counts = [...eventCounts.entries()]
    .map(([k, v]) => `${k}:${v}`)
    .join(' ');
  check(
    'full game completes with scoring',
    gc.phase === 'gameover' &&
      gc.score > 0 &&
      maxLaneStreak < 300 &&
      maxStall < 600,
    `score=${gc.score}, mult=${gc.multiplier}, frames=${frames}, laneStreak=${maxLaneStreak}f, maxStall=${maxStall}f, events: ${counts}`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  gc.beginCharge();
  for (let i = 0; i < 30; i++) gc.step(DT);
  gc.endCharge();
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
  const w = createWorld();
  const box = w.createStaticBox(360, 800, 60, 16);
  const settledGap = (): number => {
    w.resetBall(360, 700);
    let minGap = 9999;
    for (let i = 0; i < 90; i++) {
      w.step(DT);
      minGap = Math.min(minGap, 800 - w.ball().y);
    }
    return minGap;
  };
  const fresh = settledGap();
  w.moveBody(box, 360, -400);
  const parked = settledGap();
  w.moveBody(box, 360, 800);
  const restored = settledGap();
  check(
    'park/restore keeps targets solid',
    fresh > 15 && parked < 0 && restored > 15,
    `fresh=${fresh.toFixed(0)}px, parked=${parked.toFixed(0)}px, restored=${restored.toFixed(0)}px`
  );
}

{
  const gc = createGame(getDailyConfig('2026-07-14'));
  gc.beginCharge();
  gc.step(DT);
  gc.endCharge();
  gc.world.resetBall(572, 895);
  let kicked = false;
  let moved = 0;
  for (let f = 0; f < 240; f++) {
    for (const e of gc.step(DT)) if (e.type === 'sling') kicked = true;
    moved = Math.max(
      moved,
      Math.hypot(gc.world.ball().x - 572, gc.world.ball().y - 895)
    );
  }
  check(
    'sling face kicks a settling ball',
    kicked && moved > 60,
    `kicked=${kicked}, moved=${moved.toFixed(0)}px`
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
