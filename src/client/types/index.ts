import type { MetaState } from '../../shared/meta';

export type WorldTuning = {
  gravityScale: number;
  flipSpeedScale: number;
  wallBounceBonus: number;
  frictionScale?: number;
  ballDamping?: number;
};

export type FlipperHandle = {
  bodyId: unknown;
  jointId: unknown;
  dir: 1 | -1;
  pivotPx: { x: number; y: number };
  pressed: boolean;
};

export type BallSnapshot = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
};

export type PinballWorld = {
  flippers: [FlipperHandle, FlipperHandle];
  step(deltaMs: number, subStepCount?: number): void;
  setFlipper(side: 0 | 1, pressed: boolean): void;
  flipperAngle(side: 0 | 1): number;
  ball(): BallSnapshot;
  isDrained(): boolean;
  resetBall(xPx?: number, yPx?: number): void;
  kickBall(vx: number, vy: number): void;
  addBallVelocity(dvx: number, dvy: number): void;
};

export type GamePhase = 'launch' | 'play' | 'gameover';
export type GameMode = 'daily' | 'free';

export type MiniKind = 'bonus' | 'x2' | 'mystery';

export type GameEvent =
  | { type: 'launch' }
  | { type: 'skill'; value: number }
  | { type: 'bumper'; x: number; y: number; value: number }
  | { type: 'sling'; x: number; y: number; value: number }
  | { type: 'lamp'; x: number; y: number; value: number; index: number }
  | { type: 'extraLit' }
  | { type: 'extraBall'; ballsLeft: number }
  | { type: 'multiplier'; value: number }
  | { type: 'x2'; until: number }
  | { type: 'bonus'; x: number; y: number; value: number }
  | { type: 'mystery'; x: number; y: number; label: string; value: number }
  | { type: 'lockLit' }
  | { type: 'lockIn'; lit: boolean }
  | { type: 'lockOut'; value: number }
  | { type: 'saucerIn'; x: number; y: number }
  | { type: 'saucerOut'; x: number; y: number; value: number }
  | { type: 'spin'; x: number; y: number; value: number; spins: number }
  | { type: 'drain'; ballsLeft: number }
  | { type: 'gameover'; score: number };

export type TransitBall = { x: number; y: number; visible: boolean };

export type Game = {
  readonly world: PinballWorld;
  phase: GamePhase;
  score: number;
  multiplier: number;
  charge: number;
  lit: boolean[];
  elapsedMs: number;
  stats: { bumpers: number; slings: number; rollovers: number };
  maxMult: number;
  miniHit: Record<MiniKind, boolean>;
  lockLit: boolean;
  extraLit: boolean;
  x2Until: number;
  holeHoldUntil: number;
  activeHole: number;
  flip(side: 0 | 1, pressed: boolean): void;
  beginCharge(): void;
  endCharge(): GameEvent[];
  restart(): void;
  step(deltaMs: number): GameEvent[];
  transit(): TransitBall | null;
  ballUnderground(): boolean;
  ballInLane(): boolean;
};

export type Bumper = { x: number; y: number; r: number };

export type Sling = {
  pts: [number, number][];
  kick: { x: number; y: number };
};

export type Rollover = { x: number; y: number; r: number };

export type MiniTarget = { x: number; y: number; kind: MiniKind };

export type Hole = {
  x: number;
  y: number;
  r: number;
  value: number;
  eject: { vx: number; vy: number };
};

export type Polyline = {
  pts: [number, number][];
  loop: boolean;
  oneSided?: boolean;
  friction?: number;
  restitution?: number;
  role?: string;
};

export type Projected = { x: number; y: number; k: number };

export type Palette = {
  name: string;
  bg: number;
  walls: number;
  wallsDim: number;
  flipper: number;
  bumper: number;
  bumperRing: number;
  sling: number;
  accent: number;
  ball: number;
  text: string;
  subtext: string;
};

export type ThemeDef = {
  id: string;
  name: string;
  paletteIndices: number[];
};

export type AudioGraph = { ctx: AudioContext; master: GainNode };

export type MusicNote = {
  beat: number;
  midi: number;
  dur: number;
  voice: 'lead' | 'bass' | 'stab' | 'hat';
};

export type LabelOpts = {
  color?: string;
  stroke?: [string, number];
  origin?: number | [number, number];
};

export type PauseData = {
  meta: MetaState | null;
  onResume: () => void;
  onQuit: () => void;
};
