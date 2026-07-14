// Pure physics world — no Phaser, no DOM. Runs identically in the browser and in
// Node (tools/sim.ts), so flipper feel and table behavior are testable headlessly.
import {
  CreateWorld,
  WorldStep,
  CreateCircle,
  CreateCapsule,
  CreateRevoluteJoint,
  b2DefaultWorldDef,
  b2DefaultBodyDef,
  b2DefaultChainDef,
  b2CreateBody,
  b2CreateChain,
  b2BodyType,
  b2Vec2,
  b2MakeRot,
  b2Rot_GetAngle,
  b2Body_GetPosition,
  b2Body_GetRotation,
  b2Body_SetTransform,
  b2Body_SetLinearVelocity,
  b2Body_GetLinearVelocity,
  b2Body_SetBullet,
  b2RevoluteJoint_SetMotorSpeed,
} from 'phaser-box2d/dist/PhaserBox2D.js';
import { SCALE, GRAVITY, BALL, WALLS, FLIPPER, PLUNGER, buildWalls } from './constants';

export const toM = (px: number) => px / SCALE;
export const toPx = (m: number) => m * SCALE;
export const vec = (xPx: number, yPx: number) => new b2Vec2(toM(xPx), -toM(yPx));

export type WorldTuning = {
  gravityScale: number;
  flipSpeedScale: number;
  wallBounceBonus: number;
  frictionScale?: number;
  ballDamping?: number; // per-second velocity fraction removed (0 = none)
};

export const DEFAULT_TUNING: WorldTuning = {
  gravityScale: 1,
  flipSpeedScale: 1,
  wallBounceBonus: 0,
  frictionScale: 1,
  ballDamping: 0,
};

export type FlipperHandle = {
  bodyId: unknown;
  jointId: unknown;
  dir: 1 | -1; // 1 = left (capsule extends +x), -1 = right
  pivotPx: { x: number; y: number };
  pressed: boolean;
};

export type BallSnapshot = {
  x: number; // px, screen coords
  y: number;
  vx: number; // m/s, y-up world coords
  vy: number;
  speed: number;
};

export class PinballWorld {
  readonly worldId: unknown;
  readonly ballId: unknown;
  readonly flippers: [FlipperHandle, FlipperHandle];
  private readonly tuning: WorldTuning;

  constructor(tuning: WorldTuning = DEFAULT_TUNING) {
    this.tuning = tuning;
    const worldDef = b2DefaultWorldDef();
    worldDef.gravity = new b2Vec2(0, -GRAVITY * tuning.gravityScale);
    const world = CreateWorld({ worldDef });
    this.worldId = world.worldId;

    this.buildWalls();
    this.flippers = [
      this.makeFlipper(FLIPPER.leftPivotPx, 1),
      this.makeFlipper(FLIPPER.rightPivotPx, -1),
    ];

    const ball = CreateCircle({
      worldId: this.worldId,
      type: b2BodyType.b2_dynamicBody,
      position: vec(PLUNGER.ballRestPx.x, PLUNGER.ballRestPx.y),
      radius: toM(BALL.radiusPx),
      density: BALL.density,
      friction: BALL.friction * (this.tuning.frictionScale ?? 1),
      restitution: BALL.restitution,
    });
    this.ballId = ball.bodyId;
    b2Body_SetBullet(this.ballId, true); // CCD: never tunnel through flippers
  }

  private buildWalls(): void {
    for (const line of buildWalls()) {
      const groundDef = b2DefaultBodyDef();
      const groundId = b2CreateBody(this.worldId, groundDef);
      const chainDef = b2DefaultChainDef();
      chainDef.points = line.pts.map(([x, y]) => vec(x, y));
      chainDef.count = chainDef.points.length;
      chainDef.isLoop = line.loop;
      chainDef.friction = WALLS.friction * (this.tuning.frictionScale ?? 1);
      chainDef.restitution = Math.min(1, WALLS.restitution + this.tuning.wallBounceBonus);
      b2CreateChain(groundId, chainDef);
    }
  }

  private makeFlipper(pivotPx: { x: number; y: number }, dir: 1 | -1): FlipperHandle {
    const pivotDef = b2DefaultBodyDef();
    pivotDef.position = vec(pivotPx.x, pivotPx.y);
    const pivotId = b2CreateBody(this.worldId, pivotDef); // static, shapeless anchor

    const cap = CreateCapsule({
      worldId: this.worldId,
      type: b2BodyType.b2_dynamicBody,
      position: vec(pivotPx.x, pivotPx.y),
      center1: new b2Vec2(0, 0),
      center2: new b2Vec2(dir * toM(FLIPPER.lengthPx), 0),
      radius: toM(FLIPPER.radiusPx),
      density: FLIPPER.density,
      friction: FLIPPER.friction,
    });

    const lower = dir === 1 ? -FLIPPER.restAngle : -FLIPPER.raisedAngle;
    const upper = dir === 1 ? FLIPPER.raisedAngle : FLIPPER.restAngle;

    const joint = CreateRevoluteJoint({
      worldId: this.worldId,
      bodyIdA: pivotId,
      bodyIdB: cap.bodyId,
      anchorA: new b2Vec2(0, 0),
      anchorB: new b2Vec2(0, 0),
      enableLimit: true,
      lowerAngle: lower,
      upperAngle: upper,
      enableMotor: true,
      motorSpeed: -dir * FLIPPER.returnSpeed,
      maxMotorTorque: FLIPPER.maxTorque,
    });

    return { bodyId: cap.bodyId, jointId: joint.jointId, dir, pivotPx, pressed: false };
  }

  step(deltaMs: number, subStepCount = 8): void {
    WorldStep({ worldId: this.worldId, deltaTime: deltaMs / 1000, subStepCount });

    const v = b2Body_GetLinearVelocity(this.ballId);
    const speed = Math.hypot(v.x, v.y);
    const damping = this.tuning.ballDamping ?? 0;
    let kv = 1;
    if (damping > 0) kv *= Math.max(0, 1 - (damping * deltaMs) / 1000);
    if (speed * kv > BALL.maxSpeed) kv = BALL.maxSpeed / speed;
    if (kv !== 1) b2Body_SetLinearVelocity(this.ballId, new b2Vec2(v.x * kv, v.y * kv));
  }

  setFlipper(side: 0 | 1, pressed: boolean): void {
    const f = this.flippers[side];
    if (f.pressed === pressed) return;
    f.pressed = pressed;
    const speed = pressed
      ? f.dir * FLIPPER.flipSpeed * this.tuning.flipSpeedScale
      : -f.dir * FLIPPER.returnSpeed;
    b2RevoluteJoint_SetMotorSpeed(f.jointId, speed);
  }

  flipperAngle(side: 0 | 1): number {
    return b2Rot_GetAngle(b2Body_GetRotation(this.flippers[side].bodyId));
  }

  ball(): BallSnapshot {
    const p = b2Body_GetPosition(this.ballId);
    const v = b2Body_GetLinearVelocity(this.ballId);
    return { x: toPx(p.x), y: -toPx(p.y), vx: v.x, vy: v.y, speed: Math.hypot(v.x, v.y) };
  }

  isDrained(): boolean {
    return this.ball().y > BALL.drainYPx;
  }

  resetBall(xPx = PLUNGER.ballRestPx.x, yPx = PLUNGER.ballRestPx.y): void {
    b2Body_SetTransform(this.ballId, vec(xPx, yPx), b2MakeRot(0));
    b2Body_SetLinearVelocity(this.ballId, new b2Vec2(0, 0));
  }

  kickBall(vx: number, vy: number): void {
    b2Body_SetLinearVelocity(this.ballId, new b2Vec2(vx, vy));
  }

  addBallVelocity(dvx: number, dvy: number): void {
    const v = b2Body_GetLinearVelocity(this.ballId);
    b2Body_SetLinearVelocity(this.ballId, new b2Vec2(v.x + dvx, v.y + dvy));
  }
}
