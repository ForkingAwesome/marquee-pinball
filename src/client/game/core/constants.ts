import type { Bumper, Hole, Polyline, Rollover, Sling } from '../../types';

export const GAME_W = 720;
export const GAME_H = 1280;

export const SCALE = 40;

export const GRAVITY = 38;

export const BALL = {
  radiusPx: 13,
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
  lengthPx: 89,
  radiusPx: 13,
  density: 20,
  friction: 0.6,
  leftPivotPx: { x: 208, y: 1150 },
  rightPivotPx: { x: 533, y: 1150 },
  restAngle: 0.585,
  raisedAngle: 0.5,
  flipSpeed: 28,
  returnSpeed: 12,
  maxTorque: 220000,
  artButtR: 27,
  artTipPad: 32,
  artScaleY: 1,
  artOriginX: 160 / 1024,
  artOriginY: 0.5,
};

export const PLUNGER = {
  ballRestPx: { x: 678, y: 1117 },
  floorTopY: 1130,
  chargePerSec: 0.7,
  minSpeed: 46,
  maxSpeed: 56,
  zone: { x0: 645, y0: 1000 },
};

export const BUMPERS: Bumper[] = [
  { x: 160, y: 276, r: 52 },
  { x: 595, y: 264, r: 52 },
  { x: 358, y: 479, r: 52 },
];
export const BUMPER_KICK = 8;
export const ELEMENT_COOLDOWN_MS = 120;

export const SLINGS: Sling[] = [
  {
    pts: [
      [44, 827],
      [151, 939],
      [46, 916],
    ],
    kick: { x: 6.5, y: 9.5 },
  },
  {
    pts: [
      [624, 816],
      [521, 970],
      [642, 924],
      [656, 828],
    ],
    kick: { x: -6.5, y: 9.5 },
  },
];

export const ROLLOVERS: Rollover[] = [
  { x: 161, y: 121, r: 24 },
  { x: 342, y: 195, r: 24 },
  { x: 616, y: 121, r: 24 },
];

export const TARGETS = {
  spots: [
    { x: 286, y: 803 },
    { x: 348, y: 803 },
    { x: 411, y: 803 },
  ],
  wPx: 40,
  hPx: 16,
  hitR: 30,
  value: 400,
  bankBonus: 2500,
  resetMs: 900,
};

export const HOLES: Hole[] = [
  { x: 72, y: 88, r: 30, value: 1500, eject: { vx: 9, vy: -3 } },
  { x: 349, y: 970, r: 21, value: 1000, eject: { vx: 9, vy: 21 } },
  { x: 350, y: 1030, r: 21, value: 1500, eject: { vx: -9, vy: 22 } },
  { x: 350, y: 1094, r: 21, value: 2500, eject: { vx: 7, vy: 24 } },
];
export const HOLE_EXITS = [0];
export const HOLE_HOLD_MS = 520;
export const HOLE_TRAVEL_MS = 380;
export const HOLE_COOLDOWN_MS = 4000;
export const HOLE_CAPTURE_MAX_SPEED = 14;

export const SPINNER = {
  x: 359,
  y: 240,
  r: 34,
  valuePerSpin: 40,
};

export const ORBIT = {
  x: 620,
  y: 60,
  r: 45,
  minSpeed: 14,
  value: 750,
  cooldownMs: 900,
};

export const POSTS: { x: number; y: number; r: number }[] = [
  { x: 151, y: 939, r: 15 },
  { x: 521, y: 970, r: 15 },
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

function arcPts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  n: number
): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

function bandFrom(path: [number, number][], half = 6): Polyline {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < path.length; i++) {
    const [x, y] = path[i]!;
    const [px, py] = path[Math.max(0, i - 1)]!;
    const [nx2, ny2] = path[Math.min(path.length - 1, i + 1)]!;
    const dx = nx2 - px;
    const dy = ny2 - py;
    const len = Math.hypot(dx, dy) || 1;
    const ox = (-dy / len) * half;
    const oy = (dx / len) * half;
    left.push([x + ox, y + oy]);
    right.push([x - ox, y - oy]);
  }
  return obstacle([...left, ...right.reverse()]);
}

export const RAIL_PATHS: Record<
  string,
  { pts: [number, number][]; half: number }
> = {
  shooter: {
    half: 7,
    pts: [
      [742, 180],
      [732, 235],
      [705, 380],
      [685, 524],
      [650, 780],
      [636, 1018],
      [622, 1207],
    ],
  },
  arch: {
    half: 8,
    pts: arcPts(359, 30, 110, 122, Math.PI * 0.08, Math.PI * 0.92, 10),
  },
  colU: {
    half: 6,
    pts: [
      [314, 919],
      [314, 862],
      [338, 850],
      [380, 850],
      [402, 862],
      [402, 919],
    ],
  },
};

export function buildWalls(): Polyline[] {
  const outer = enclosure([
    [45, 1500],
    [45, 1244],
    [29, 1018],
    [-6, 697],
    [-40, 450],
    ...arcPts(115, 450, 155, 450, Math.PI, Math.PI * 1.5, 14),
    [640, 0],
    ...arcPts(640, 235, 165, 235, Math.PI * 1.5, Math.PI * 2, 14),
    [767, 612],
    [729, 940],
    [697, 1244],
    [700, 1500],
  ]);

  const leftGuide = obstacle([
    [29, 975],
    [200, 1135],
    [29, 1135],
  ]);
  const rightGuide = obstacle([
    [541, 1135],
    [640, PLUNGER.floorTopY],
    [697, PLUNGER.floorTopY],
    [697, 1290],
  ]);

  const shooterRail = bandFrom(
    RAIL_PATHS.shooter!.pts,
    RAIL_PATHS.shooter!.half
  );

  const colU = bandFrom(RAIL_PATHS.colU!.pts, RAIL_PATHS.colU!.half);
  const wiggle = obstacle([
    [-35, 530],
    [15, 564],
    [53, 603],
    [66, 637],
    [34, 680],
    [19, 714],
    [60, 747],
    [88, 776],
    [-12, 750],
  ]);

  const slings = SLINGS.map((s) => obstacle(s.pts));

  const bumperPads = BUMPERS.map((b) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push([b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r]);
    }
    return obstacle(pts);
  });

  const archBand = bandFrom(RAIL_PATHS.arch!.pts, RAIL_PATHS.arch!.half);
  const archLegL = obstacle([
    [228, 20],
    [244, 20],
    [244, 109],
    [228, 109],
  ]);
  const archLegR = obstacle([
    [474, 20],
    [491, 20],
    [491, 109],
    [474, 109],
  ]);

  const postPads = POSTS.map((p) => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pts.push([p.x + Math.cos(a) * p.r, p.y + Math.sin(a) * p.r]);
    }
    return obstacle(pts);
  });

  const gate: Polyline = {
    loop: false,
    oneSided: true,
    pts: [
      [789, 130],
      [770, 150],
      [752, 168],
      [742, 180],
    ],
  };

  outer.friction = 0.05;
  shooterRail.friction = 0.05;
  gate.friction = 0.05;
  slings.forEach((sl) => (sl.restitution = 0.3));
  postPads.forEach((pp) => (pp.restitution = 0.75));
  wiggle.restitution = 0.5;
  colU.restitution = 0.35;
  archBand.restitution = 0.2;
  archLegL.restitution = 0.2;
  archLegR.restitution = 0.2;

  outer.role = 'outer';
  leftGuide.role = 'guideL';
  rightGuide.role = 'guideR';
  shooterRail.role = 'shooter';
  slings.forEach((s, i) => (s.role = `sling${i}`));
  bumperPads.forEach((b, i) => (b.role = `bumperPad${i}`));
  archBand.role = 'arch';
  archLegL.role = 'archLegL';
  archLegR.role = 'archLegR';
  colU.role = 'colU';
  wiggle.role = 'wiggle';
  postPads.forEach((p, i) => (p.role = `post${i}`));
  gate.role = 'gate';

  return [
    outer,
    leftGuide,
    rightGuide,
    shooterRail,
    ...slings,
    ...bumperPads,
    archBand,
    archLegL,
    archLegR,
    colU,
    wiggle,
    ...postPads,
    gate,
  ];
}
