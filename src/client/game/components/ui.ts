import * as Phaser from 'phaser';
import type { LabelOpts } from '../../types';

export function label(
  s: Phaser.Scene,
  x: number,
  y: number,
  str: string,
  size: number,
  o: LabelOpts = {}
): Phaser.GameObjects.Text {
  const [ox, oy] =
    typeof o.origin === 'number' ? [o.origin, o.origin] : (o.origin ?? [0, 0]);
  const [strokeColor, strokeW] = o.stroke ?? ['#000', 0];
  return s.add
    .text(x, y, str, {
      fontFamily: 'LilitaOne',
      fontSize: `${size}px`,
      color: o.color ?? '#ffffff',
    })
    .setOrigin(ox, oy)
    .setStroke(strokeColor, strokeW);
}

export function hit(
  s: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  onTap: () => void,
  event: 'pointerup' | 'pointerdown' = 'pointerup'
): Phaser.GameObjects.Rectangle {
  return s.add
    .rectangle(x, y, w, h, 0xffffff, 0.001)
    .setInteractive({ useHandCursor: true })
    .on(event, onTap);
}

export function box(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | Phaser.Types.GameObjects.Graphics.RoundedRectRadius,
  fill: number,
  alpha = 1,
  stroke?: number,
  strokeW = 4
): void {
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(x, y, w, h, r);
  if (stroke !== undefined) {
    g.lineStyle(strokeW, stroke, 1);
    g.strokeRoundedRect(x, y, w, h, r);
  }
}

export function pill(
  s: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number
): Phaser.GameObjects.Graphics {
  const g = s.add.graphics();
  g.fillStyle(0x1a1433, 0.78);
  g.fillRoundedRect(x, y, w, h, h / 2);
  g.lineStyle(3, 0xffffff, 0.35);
  g.strokeRoundedRect(x, y, w, h, h / 2);
  return g;
}
