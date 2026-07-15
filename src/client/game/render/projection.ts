import { GAME_W } from '../core/constants';
import type { Projected } from '../../types';

const CX = GAME_W / 2;
const S_TOP = 0.62;
const TOP_Y = 150;
const BOTTOM_Y = 1215;

export const PAINT_SCALE_Y = (BOTTOM_Y - TOP_Y) / (1262 - 168);
export const PAINT_H = 1280 * PAINT_SCALE_Y;
export const PAINT_CY = TOP_Y + (640 - 168) * PAINT_SCALE_Y;
const POW = 1.22;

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

export function circlePts(
  cx: number,
  cy: number,
  r: number,
  n = 20
): Projected[] {
  const out: Projected[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    out.push(project(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92));
  }
  return out;
}
