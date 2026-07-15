import {
  CreateWorld,
  WorldStep,
  CreateCircle,
  CreateCapsule,
  CreateRevoluteJoint,
  b2DefaultBodyDef,
  b2DefaultChainDef,
  b2DefaultWorldDef,
  b2CreateBody,
  b2CreateChain,
  b2DestroyBody,
  b2DestroyJoint,
  b2World_SetGravity,
  b2BodyType,
  b2Vec2,
  b2MakeRot,
  b2Rot_GetAngle,
  b2Body_GetPosition,
  b2Body_GetRotation,
  b2Body_SetTransform,
  b2Body_SetLinearVelocity,
  b2Body_SetAngularVelocity,
  b2Body_GetLinearVelocity,
  b2Body_SetBullet,
  b2Body_SetAwake,
  b2RevoluteJoint_SetMotorSpeed,
  CreateBoxPolygon,
} from 'phaser-box2d/dist/PhaserBox2D.js';
import {
  SCALE,
  GRAVITY,
  BALL,
  WALLS,
  FLIPPER,
  PLUNGER,
  buildWalls,
} from './constants';
import type {
  BallSnapshot,
  FlipperHandle,
  PinballWorld,
  WorldTuning,
} from '../../types';

export const toM = (px: number) => px / SCALE;
export const toPx = (m: number) => m * SCALE;
export const vec = (xPx: number, yPx: number) =>
  new b2Vec2(toM(xPx), -toM(yPx));

export const DEFAULT_TUNING: WorldTuning = {
  gravityScale: 1,
  flipSpeedScale: 1,
  wallBounceBonus: 0,
  frictionScale: 1,
  ballDamping: 0,
};

let worldId: unknown = null;
let bodies: unknown[] = [];
let joints: unknown[] = [];

const track = (bodyId: unknown): unknown => {
  bodies.push(bodyId);
  return bodyId;
};

export function createWorld(
  tuning: WorldTuning = DEFAULT_TUNING
): PinballWorld {
  const gravity = new b2Vec2(0, -GRAVITY * tuning.gravityScale);
  if (worldId === null) {
    const worldDef = b2DefaultWorldDef();
    worldDef.gravity = gravity;
    worldId = CreateWorld({ worldDef }).worldId;
  } else {
    for (const j of joints) b2DestroyJoint(j);
    for (const b of bodies) b2DestroyBody(b);
    joints = [];
    bodies = [];
    b2World_SetGravity(worldId, gravity);
  }
  const frictionScale = tuning.frictionScale ?? 1;

  for (const line of buildWalls()) {
    const groundId = track(b2CreateBody(worldId, b2DefaultBodyDef()));
    const chainDef = b2DefaultChainDef();
    chainDef.points = line.pts.map(([x, y]) => vec(x, y));
    chainDef.count = chainDef.points.length;
    chainDef.isLoop = line.loop;
    chainDef.friction = (line.friction ?? WALLS.friction) * frictionScale;
    chainDef.restitution = Math.min(
      1,
      (line.restitution ?? WALLS.restitution) + tuning.wallBounceBonus
    );
    b2CreateChain(groundId, chainDef);
  }

  function makeFlipper(
    pivotPx: { x: number; y: number },
    dir: 1 | -1
  ): FlipperHandle {
    const pivotDef = b2DefaultBodyDef();
    pivotDef.position = vec(pivotPx.x, pivotPx.y);
    const pivotId = track(b2CreateBody(worldId, pivotDef));

    const cap = CreateCapsule({
      worldId,
      type: b2BodyType.b2_dynamicBody,
      position: vec(pivotPx.x, pivotPx.y),
      center1: new b2Vec2(0, 0),
      center2: new b2Vec2(dir * toM(FLIPPER.lengthPx), 0),
      radius: toM(FLIPPER.radiusPx),
      density: FLIPPER.density,
      friction: FLIPPER.friction,
    });
    track(cap.bodyId);

    const joint = CreateRevoluteJoint({
      worldId,
      bodyIdA: pivotId,
      bodyIdB: cap.bodyId,
      anchorA: new b2Vec2(0, 0),
      anchorB: new b2Vec2(0, 0),
      enableLimit: true,
      lowerAngle: dir === 1 ? -FLIPPER.restAngle : -FLIPPER.raisedAngle,
      upperAngle: dir === 1 ? FLIPPER.raisedAngle : FLIPPER.restAngle,
      enableMotor: true,
      motorSpeed: -dir * FLIPPER.returnSpeed,
      maxMotorTorque: FLIPPER.maxTorque,
    });
    joints.push(joint.jointId);

    return {
      bodyId: cap.bodyId,
      jointId: joint.jointId,
      dir,
      pivotPx,
      pressed: false,
    };
  }

  const flippers: [FlipperHandle, FlipperHandle] = [
    makeFlipper(FLIPPER.leftPivotPx, 1),
    makeFlipper(FLIPPER.rightPivotPx, -1),
  ];

  const { bodyId: ballId } = CreateCircle({
    worldId,
    type: b2BodyType.b2_dynamicBody,
    position: vec(PLUNGER.ballRestPx.x, PLUNGER.ballRestPx.y),
    radius: toM(BALL.radiusPx),
    density: BALL.density,
    friction: BALL.friction * frictionScale,
    restitution: BALL.restitution,
  });
  track(ballId);
  b2Body_SetBullet(ballId, true);

  function ball(): BallSnapshot {
    const p = b2Body_GetPosition(ballId);
    const v = b2Body_GetLinearVelocity(ballId);
    return {
      x: toPx(p.x),
      y: -toPx(p.y),
      vx: v.x,
      vy: v.y,
      speed: Math.hypot(v.x, v.y),
    };
  }

  return {
    flippers,
    ball,

    step(deltaMs, subStepCount = 8) {
      WorldStep({ worldId, deltaTime: deltaMs / 1000, subStepCount });

      const v = b2Body_GetLinearVelocity(ballId);
      const speed = Math.hypot(v.x, v.y);
      const damping = tuning.ballDamping ?? 0;
      let kv = 1;
      if (damping > 0) kv *= Math.max(0, 1 - (damping * deltaMs) / 1000);
      if (speed * kv > BALL.maxSpeed) kv = BALL.maxSpeed / speed;
      if (kv !== 1)
        b2Body_SetLinearVelocity(ballId, new b2Vec2(v.x * kv, v.y * kv));
    },

    setFlipper(side, pressed) {
      const f = flippers[side];
      if (f.pressed === pressed) return;
      f.pressed = pressed;
      const speed = pressed
        ? f.dir * FLIPPER.flipSpeed * tuning.flipSpeedScale
        : -f.dir * FLIPPER.returnSpeed;
      b2RevoluteJoint_SetMotorSpeed(f.jointId, speed);
    },

    flipperAngle(side) {
      return b2Rot_GetAngle(b2Body_GetRotation(flippers[side].bodyId));
    },

    isDrained() {
      return ball().y > BALL.drainYPx;
    },

    resetBall(xPx = PLUNGER.ballRestPx.x, yPx = PLUNGER.ballRestPx.y) {
      b2Body_SetAwake(ballId, true);
      b2Body_SetTransform(ballId, vec(xPx, yPx), b2MakeRot(0));
      b2Body_SetLinearVelocity(ballId, new b2Vec2(0, 0));
      b2Body_SetAngularVelocity(ballId, 0);
    },

    kickBall(vx, vy) {
      b2Body_SetLinearVelocity(ballId, new b2Vec2(vx, vy));
    },

    addBallVelocity(dvx, dvy) {
      const v = b2Body_GetLinearVelocity(ballId);
      b2Body_SetLinearVelocity(ballId, new b2Vec2(v.x + dvx, v.y + dvy));
    },

    createStaticBox(xPx, yPx, wPx, hPx) {
      const box = CreateBoxPolygon({
        worldId,
        type: b2BodyType.b2_staticBody,
        position: vec(xPx, yPx),
        size: new b2Vec2(toM(wPx / 2), toM(hPx / 2)),
        density: 1,
        friction: 0.3,
        restitution: 0.35,
      });
      return track(box.bodyId);
    },

    moveBody(bodyId, xPx, yPx) {
      b2Body_SetTransform(bodyId, vec(xPx, yPx), b2MakeRot(0));
      b2Body_SetAwake(ballId, true);
    },
  };
}
