import type { ThemeDef } from '../../types';

export const THEMES: ThemeDef[] = [
  { id: 'sunny', name: 'Boardwalk', paletteIndices: [0, 1, 2, 3, 4, 5] },
];

export const ACTIVE_THEME: ThemeDef = THEMES[0]!;

export const ART_FILES = [
  { key: 'loading-bg', ext: 'jpg' },
  { key: 'logo', ext: 'png' },
  { key: 'panel-bg', ext: 'png' },
  { key: 'splash-card', ext: 'jpg' },
  { key: 'ball', ext: 'png' },
  { key: 'flipper', ext: 'png' },
  { key: 'scoreboard', ext: 'png' },
  { key: 'spark-particle', ext: 'png' },
  { key: 'playfield', ext: 'png' },
  { key: 'mascot', ext: 'png', sheet: { fw: 74, fh: 74 } },
  { key: 'nav-tiles', ext: 'png', sheet: { fw: 384, fh: 384 } },
  { key: 'navbar-pill', ext: 'png' },
] as const;

export const ICONS = [
  'coin',
  'ball',
  'star',
  'gear',
  'bumper',
  'sling',
  'trophy',
  'challenge',
  'music',
  'sound',
  'chat',
] as const;

export function artUrl(file: (typeof ART_FILES)[number]): string {
  return `/art/${ACTIVE_THEME.id}/${file.key}.${file.ext}`;
}
