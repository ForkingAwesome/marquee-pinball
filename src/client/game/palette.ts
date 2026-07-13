// Six neon table palettes — picked per-day by DailyConfig.paletteIndex.
export type Palette = {
  name: string;
  bg: number;
  walls: number;
  wallsDim: number;
  flipper: number;
  bumper: number;
  bumperRing: number;
  sling: number;
  accent: number; // rollovers, highlights
  ball: number;
  text: string;
  subtext: string;
};

export const PALETTES: Palette[] = [
  {
    name: 'synthwave',
    bg: 0x0d0621,
    walls: 0xff2e97,
    wallsDim: 0x5a1140,
    flipper: 0x00e5ff,
    bumper: 0x2a1458,
    bumperRing: 0xff2e97,
    sling: 0x371a6e,
    accent: 0xffd319,
    ball: 0xe8e8f0,
    text: '#ffffff',
    subtext: '#b48fd9',
  },
  {
    name: 'ember',
    bg: 0x160a06,
    walls: 0xff6b35,
    wallsDim: 0x5c2410,
    flipper: 0xffd319,
    bumper: 0x421c0a,
    bumperRing: 0xff8c42,
    sling: 0x542410,
    accent: 0xffe66d,
    ball: 0xf0e6dc,
    text: '#fff4e0',
    subtext: '#cc8866',
  },
  {
    name: 'lagoon',
    bg: 0x041418,
    walls: 0x00c9a7,
    wallsDim: 0x0a4a42,
    flipper: 0x4dd0e1,
    bumper: 0x0a3d40,
    bumperRing: 0x00e5c0,
    sling: 0x0e4a50,
    accent: 0xffe66d,
    ball: 0xe0f0ee,
    text: '#e8fffb',
    subtext: '#66b2a8',
  },
  {
    name: 'ultraviolet',
    bg: 0x120724,
    walls: 0xa855f7,
    wallsDim: 0x3d1866,
    flipper: 0xf0abfc,
    bumper: 0x2e1152,
    bumperRing: 0xc084fc,
    sling: 0x3b1a66,
    accent: 0x67e8f9,
    ball: 0xece6f5,
    text: '#f5eaff',
    subtext: '#9d7bc8',
  },
  {
    name: 'acid',
    bg: 0x0a1408,
    walls: 0xa3e635,
    wallsDim: 0x365314,
    flipper: 0xfacc15,
    bumper: 0x1f3d14,
    bumperRing: 0xbef264,
    sling: 0x2a4a1a,
    accent: 0xfb923c,
    ball: 0xeef0e4,
    text: '#f4ffe0',
    subtext: '#84a866',
  },
  {
    name: 'arctic',
    bg: 0x081018,
    walls: 0x7dd3fc,
    wallsDim: 0x1e4258,
    flipper: 0xe0f2fe,
    bumper: 0x143246,
    bumperRing: 0x93c5fd,
    sling: 0x1a3d56,
    accent: 0xfda4af,
    ball: 0xf0f4f8,
    text: '#f0faff',
    subtext: '#7ba8c8',
  },
];

export function palette(index: number): Palette {
  return PALETTES[((index % PALETTES.length) + PALETTES.length) % PALETTES.length]!;
}
