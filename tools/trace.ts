import { PinballWorld } from '../src/client/game/world';
const DT = 1000/60;
const w = new PinballWorld();
w.resetBall(620, 480);
let lastLog = -99;
for (let i = 0; i < 360; i++) {
  w.step(DT);
  const b = w.ball();
  if (i - lastLog >= 6) { lastLog = i; console.log(`f${i} x=${b.x.toFixed(0)} y=${b.y.toFixed(0)} v=${b.speed.toFixed(1)}`); }
  if (b.y > 1360) { console.log('DRAINED'); break; }
}
const e = w.ball();
console.log(`END x=${e.x.toFixed(0)} y=${e.y.toFixed(0)} v=${e.speed.toFixed(2)}`);
