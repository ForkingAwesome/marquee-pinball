// Theme packs: each theme is a folder of art under public/art/<id>/ plus which
// table palettes it uses. Seasonal packs (winter, halloween…) drop in as new
// folders + one entry here — no code changes elsewhere.
export type ThemeDef = {
  id: string;
  name: string;
  paletteIndices: number[]; // which table palettes this theme rotates through
};

export const THEMES: ThemeDef[] = [
  { id: 'sunny', name: 'Boardwalk', paletteIndices: [0, 1, 2, 3, 4, 5] },
  // { id: 'winter', name: 'Winter Xtreme-style pack', paletteIndices: [3, 5] },
];

export const ACTIVE_THEME: ThemeDef = THEMES[0]!;

// Opaque backgrounds ship as compressed JPEG; transparent assets stay PNG.
export const ART_FILES = [
  { key: 'loading-bg', ext: 'jpg' },
  { key: 'logo', ext: 'png' },
  { key: 'deck-tile', ext: 'jpg' },
  { key: 'ui-icons', ext: 'png' },
  { key: 'mission-icons', ext: 'png' },
  { key: 'panel-bg', ext: 'png' },
  { key: 'crate', ext: 'png' },
  { key: 'splash-card', ext: 'jpg' },
] as const;

export function artUrl(file: (typeof ART_FILES)[number]): string {
  return `/art/${ACTIVE_THEME.id}/${file.key}.${file.ext}`;
}
