import type { Bumper, Hole, MiniTarget, Polyline, Rollover, Sling } from '../../types';

export const GAME_W = 720;
export const GAME_H = 1280;

export const SCALE = 40;

export const GRAVITY = 38;

export const BALL = {
  radiusPx: 16,
  density: 1.0,
  friction: 0.12,
  restitution: 0.1,
  drainYPx: 1345,
  maxSpeed: 62,
};

export const WALLS = {
  restitution: 0.06,
  friction: 0.25,
};

export const FLIPPER = {
  lengthPx: 115,
  radiusPx: 13,
  density: 20,
  friction: 0.6,
  leftPivotPx: { x: 227, y: 1186 },
  rightPivotPx: { x: 480, y: 1186 },
  restAngle: 0.585,
  raisedAngle: 0.5,
  flipSpeed: 28,
  returnSpeed: 12,
  limitSag: 0.14,
  maxTorque: 220000,
  artButtR: 27,
  artTipPad: 32,
  artScaleY: 1,
  artOriginX: 160 / 1024,
  artOriginY: 0.5,
};

export const PLUNGER = {
  ballRestPx: { x: 698, y: 1228 },
  floorTopY: 1246,
  chargePerSec: 0.7,
  zone: { x0: 648, y0: 1080 },
};

export const LAUNCH = {
  path: [
    [698, 1229],
    [692, 1094],
    [711, 861],
    [739, 612],
    [773, 357],
    [779, 121],
    [748, 47],
  ] as [number, number][],
  speedPxPerSec: 1450,
  weakMax: 0.45,
  medMax: 0.75,
  skillWindow: [0.85, 0.95] as [number, number],
  weakExit: { x: 650, y: 640, vx: -3, vy: 0 },
  medExit: { x: 645, y: 405, vx: -4, vy: -2 },
  topDrop: { x: 355, y: -10, vx: 0, vy: -3 },
  topRunMs: 340,
  hideAboveY: 1030,
  holdMs: 480,
  tubeMs: 520,
  spoutExit: { x: 648, y: 300 },
  spoutEject: { vx: -6, vy: -5 },
};

export const TUBE = {
  zone: { x1: 150, y1: 50 },
  holdMs: 700,
  lockHoldMs: 1600,
  exit: { x: 66, y: 500 },
  eject: { vx: 5, vy: -4 },
  cooldownMs: 2500,
};

export const BUMPERS: Bumper[] = [
  { x: 166, y: 287, r: 60 },
  { x: 549, y: 285, r: 60 },
  { x: 354, y: 449, r: 60 },
];
export const BUMPER_KICK = 8;
export const ELEMENT_COOLDOWN_MS = 120;

export const SLINGS: Sling[] = [
  {
    pts: [
      [6, 887],
      [112, 1012],
      [110, 1048],
      [-20, 1040],
    ],
    kick: { x: 6.5, y: 9.5 },
  },
  {
    pts: [
      [674, 875],
      [577, 987],
      [580, 1024],
      [668, 1046],
      [700, 1046],
    ],
    kick: { x: -6.5, y: 9.5 },
  },
];

export const ROLLOVERS: Rollover[] = [
  { x: 298, y: 603, r: 22 },
  { x: 357, y: 601, r: 22 },
  { x: 416, y: 603, r: 22 },
];

export const MINI_TARGETS: MiniTarget[] = [
  { x: 285, y: 850, kind: 'bonus' },
  { x: 353, y: 849, kind: 'x2' },
  { x: 423, y: 849, kind: 'mystery' },
];
export const MINI_HIT_R = 30;
export const MINI_COOLDOWN_MS = 900;

export const HOLES: Hole[] = [
  { x: 69, y: 174, r: 26, value: 1000, eject: { vx: 6, vy: -3 } },
  { x: 621, y: 174, r: 26, value: 1000, eject: { vx: -6, vy: -3 } },
  { x: 105, y: 701, r: 26, value: 1500, eject: { vx: 6, vy: -3 } },
  { x: 616, y: 676, r: 26, value: 0, eject: { vx: -6, vy: 2 } },
];
export const EXTRA_HOLE = 2;
export const SPIN_HOLE = 3;
export const HOLE_HOLD_MS = 520;
export const HOLE_COOLDOWN_MS = 4000;
export const HOLE_CAPTURE_MAX_SPEED = 20;

export const GUIDE_RAILS: { from: [number, number]; to: [number, number] }[] =
  [
    { from: [44, 1052], to: [172, 1164] },
    { from: [663, 1052], to: [535, 1164] },
  ];

export const POSTS: { x: number; y: number; r: number; rubber?: boolean }[] = [
  { x: 116, y: 1046, r: 15, rubber: true },
  { x: 578, y: 1022, r: 15, rubber: true },
  { x: 58, y: 861, r: 12, rubber: true },
  { x: 179, y: 546, r: 12 },
  { x: 609, y: 451, r: 13 },
  { x: 619, y: 865, r: 13 },
];

function shoelace(pts: [number, number][]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    sum += x1 * y2 - x2 * y1;
  }
  return sum;
}

function pad4(pts: [number, number][]): [number, number][] {
  if (pts.length >= 4) return pts;
  const [a, b] = [pts[0]!, pts[1]!];
  return [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...pts.slice(1)];
}

function enclosure(pts: [number, number][]): Polyline {
  const p = pad4(pts);
  return { pts: shoelace(p) > 0 ? p : [...p].reverse(), loop: true };
}
function obstacle(pts: [number, number][]): Polyline {
  const p = pad4(pts);
  return { pts: shoelace(p) < 0 ? p : [...p].reverse(), loop: true };
}

function bandFrom(path: [number, number][], half = 6): Polyline {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i]!;
    const [px, py] = path[Math.max(0, i - 1)]!;
    const [nx, ny] = path[Math.min(path.length - 1, i + 1)]!;
    const dx = nx - px;
    const dy = ny - py;
    const len = Math.hypot(dx, dy) || 1;
    const ox = (-dy / len) * half;
    const oy = (dx / len) * half;
    left.push([x + ox, y + oy]);
    right.push([x - ox, y - oy]);
  }
  return obstacle([...left, ...right.reverse()]);
}

export function buildWalls(): Polyline[] {
  const outer = enclosure([
    [17, 1500],
    [17, 1292],
    [10, 1170],
    [-1, 1018],
    [-18, 861],
    [-38, 697],
    [-60, 524],
    [-89, 337],
    [-97, 180],
    [-70, 20],
    [-40, -20],
    [640, -20],
    [664, 157],
    [684, 256],
    [747, 307],
    [766, 357],
    [743, 524],
    [721, 697],
    [695, 901],
    [679, 1026],
    [653, 1296],
    [653, 1500],
  ]);

  const tube = bandFrom(
    [
      [113, -20],
      [82, 121],
      [73, 235],
      [77, 337],
      [78, 405],
      [48, 474],
      [-70, 510],
    ],
    6
  );

  const arc = bandFrom(
    [
      [747, 307],
      [609, 451],
      [682, 507],
      [711, 688],
      [690, 780],
      [619, 864],
    ],
    7
  );

  const legL = obstacle([
    [189, -20],
    [234, -20],
    [242, 143],
    [200, 143],
  ]);
  const legR = obstacle([
    [485, -20],
    [529, -20],
    [518, 143],
    [477, 143],
  ]);

  const seat = obstacle([
    [672, 1180],
    [676, PLUNGER.floorTopY],
    [722, PLUNGER.floorTopY],
    [726, 1180],
    [738, 1180],
    [738, 1310],
    [660, 1310],
    [660, 1180],
  ]);

  const guides = GUIDE_RAILS.map((r) => bandFrom([r.from, r.to], 5));

  const slings = SLINGS.map((s) => obstacle(s.pts));

  const bumperPads = BUMPERS.map((b) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r]);
    }
    return obstacle(pts);
  });

  const postPads = POSTS.map((p) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pts.push([p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r]);
    }
    return obstacle(pts);
  });

  outer.friction = 0.05;
  tube.friction = 0.03;
  tube.restitution = 0.15;
  arc.friction = 0.03;
  arc.restitution = 0.2;
  legL.restitution = 0.2;
  legR.restitution = 0.2;
  guides.forEach((g) => (g.friction = 0.05));
  slings.forEach((sl) => (sl.restitution = 0.3));
  postPads.forEach((pp, i) => (pp.restitution = POSTS[i]!.rubber ? 0.75 : 0.4));

  outer.role = 'outer';
  tube.role = 'tube';
  arc.role = 'arc';
  legL.role = 'legL';
  legR.role = 'legR';
  seat.role = 'seat';
  guides.forEach((g, i) => (g.role = `guide${i}`));
  slings.forEach((sl, i) => (sl.role = `sling${i}`));
  bumperPads.forEach((b, i) => (b.role = `bumperPad${i}`));
  postPads.forEach((p, i) => (p.role = `post${i}`));

  return [
    outer,
    tube,
    arc,
    legL,
    legR,
    seat,
    ...guides,
    ...slings,
    ...bumperPads,
    ...postPads,
  ];
}
