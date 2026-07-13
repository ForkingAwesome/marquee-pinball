// All physics-feel tuning lives here. Values validated by tools/sim.ts.

export const GAME_W = 720;
export const GAME_H = 1280;

// Box2D works in meters, y-up. Screen px are y-down. b2 = (px / SCALE, -py / SCALE).
export const SCALE = 40;

export const GRAVITY = 38; // m/s² downward. Big-world scale → amplified gravity for snap.

export const BALL = {
  radiusPx: 13,
  density: 1.0,
  friction: 0.12,
  restitution: 0.32,
  drainYPx: 1345, // below this we consider the ball drained
  maxSpeed: 42, // m/s hard cap — keeps play controllable and CCD honest
};

export const WALLS = {
  restitution: 0.25,
  friction: 0.25,
};

export const FLIPPER = {
  lengthPx: 88, // pivot to far cap center
  radiusPx: 13,
  density: 20,
  friction: 0.6,
  leftPivotPx: { x: 252, y: 1116 },
  rightPivotPx: { x: 468, y: 1116 },
  restAngle: 0.5,   // rad below horizontal at rest (tip toward drain)
  raisedAngle: 0.56, // rad above horizontal when flipped
  flipSpeed: 28,     // rad/s motor speed on press
  returnSpeed: 12,   // rad/s motor speed on release
  maxTorque: 120000,
};

// Plunger lane runs along the right edge: x 644..696, gated at the top.
export const PLUNGER = {
  ballRestPx: { x: 664, y: 1020 },
  chargePerSec: 1.1, // 0→1 in ~0.9s
  minSpeed: 36, // m/s — always clears the gate comfortably; charge adds orbit power
  maxSpeed: 40,
};

export const LANE = {
  innerWallX: 640, // playfield right edge below the arc
  wallHalf: 4,
  topY: 600,
  bottomY: 1052, // embeds into the guide slope — seals the corner pocket
};

export type Bumper = { x: number; y: number; r: number };
export const BUMPERS: Bumper[] = [
  { x: 240, y: 540, r: 30 },
  { x: 400, y: 470, r: 30 },
  { x: 320, y: 660, r: 30 },
];
export const BUMPER_KICK = 8; // m/s added radially
export const ELEMENT_COOLDOWN_MS = 120;

// Slingshots: solid triangles above the inlanes; kick zone at the face middle.
export type Sling = {
  pts: [number, number][];
  zone: { x: number; y: number; r: number };
  kick: { x: number; y: number }; // world m/s (y-up)
};
// Slings float above the guides leaving a >ball-width inlane channel beneath,
// so balls shed under them to the flipper roots instead of wedging.
export const SLINGS: Sling[] = [
  {
    pts: [
      [140, 950],
      [220, 1060],
      [140, 1030],
    ],
    zone: { x: 180, y: 1005, r: 28 },
    kick: { x: 7.3, y: 5.3 },
  },
  {
    pts: [
      [580, 950],
      [500, 1060],
      [580, 1030],
    ],
    zone: { x: 540, y: 1005, r: 28 },
    kick: { x: -7.3, y: 5.3 },
  },
];

// Rollover lanes at the top: pure sensors (no physics body).
export type Rollover = { x: number; y: number; r: number };
export const ROLLOVERS: Rollover[] = [
  { x: 285, y: 235, r: 24 },
  { x: 360, y: 215, r: 24 },
  { x: 435, y: 235, r: 24 },
];

export type Polyline = { pts: [number, number][]; loop: boolean; oneSided?: boolean };

function shoelace(pts: [number, number][]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i]!;
    const [x2, y2] = pts[(i + 1) % pts.length]!;
    sum += x1 * y2 - x2 * y1;
  }
  return sum;
}

// b2ChainDef requires at least 4 points — pad triangles with an edge midpoint.
function pad4(pts: [number, number][]): [number, number][] {
  if (pts.length >= 4) return pts;
  const [a, b] = [pts[0]!, pts[1]!];
  return [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...pts.slice(1)];
}

// The enclosing outer loop must wind one way (normals inward), solid obstacles
// the other (normals outward). Normalize mechanically so winding bugs can't recur.
function enclosure(pts: [number, number][]): Polyline {
  const p = pad4(pts);
  return { pts: shoelace(p) > 0 ? p : [...p].reverse(), loop: true };
}
function obstacle(pts: [number, number][]): Polyline {
  const p = pad4(pts);
  return { pts: shoelace(p) < 0 ? p : [...p].reverse(), loop: true };
}

function topArc(cx: number, cy: number, r: number, segments: number): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const a = Math.PI + (i / segments) * Math.PI; // 180° → 360°, left to right over the top
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

export function buildWalls(): Polyline[] {
  const outer = enclosure([
    [24, 1500], // deep below the drain so lost balls are contained
    [24, 420],
    ...topArc(360, 420, 336, 14),
    [696, 420],
    [696, 1500],
  ]);

  // Shallow inlane slopes (~19°) feeding the flipper roots flush — steep
  // funnels launch the ball across the flipper gap too fast to play.
  const leftGuide = obstacle([
    [24, 1030],
    [24, 1105],
    [246, 1105],
  ]);
  const rightGuide = obstacle([
    [474, 1105],
    [696, 1105],
    [696, 1030],
  ]);

  // Plunger lane inner wall (thin solid strip).
  const laneWall = obstacle([
    [LANE.innerWallX - LANE.wallHalf, LANE.topY],
    [LANE.innerWallX + LANE.wallHalf, LANE.topY],
    [LANE.innerWallX + LANE.wallHalf, LANE.bottomY],
    [LANE.innerWallX - LANE.wallHalf, LANE.bottomY],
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

  // One-way gate across the lane mouth: chain segments collide one-sided, so
  // the ball passes upward out of the lane but can't fall back in from above.
  // Open chain: first/last points are ghost vertices.
  const gate: Polyline = {
    loop: false,
    oneSided: true,
    pts: [
      [706, 568],
      [696, 575],
      [644, 592],
      [634, 595],
    ],
  };

  return [outer, leftGuide, rightGuide, laneWall, ...slings, ...bumperPads, gate];
}
