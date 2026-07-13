// Fake-3D: physics runs in flat 720×1280 table space; rendering pushes every
// point through a one-point perspective so the table recedes like a real
// cabinet seen from the player's eye. k is the depth scale at that point.

import { GAME_W } from './constants';

export type Projected = { x: number; y: number; k: number };

const CX = GAME_W / 2;
const S_TOP = 0.62; // width scale at the far (top) end
const TOP_Y = 168; // screen y of the table's far edge (below the backglass)
const BOTTOM_Y = 1262; // screen y of the near edge
const POW = 1.22; // >1 compresses far rows — perspective foreshortening

export function project(x: number, y: number): Projected {
  const t = y / 1280;
  const k = S_TOP + (1 - S_TOP) * Math.max(0, t);
  const ty = Math.sign(t) * Math.pow(Math.abs(t), POW);
  return {
    x: CX + (x - CX) * k,
    y: TOP_Y + ty * (BOTTOM_Y - TOP_Y),
    k,
  };
}

export function projectPts(pts: [number, number][]): Projected[] {
  return pts.map(([x, y]) => project(x, y));
}

// Sample a table-space circle into a projected polygon (ellipse-ish).
export function circlePts(cx: number, cy: number, r: number, n = 20): Projected[] {
  const out: Projected[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push(project(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92));
  }
  return out;
}
