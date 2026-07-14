// Six candy-bright table palettes — sunny cartoon energy: saturated fills,
// thick dark ink outlines, warm bright decks. Picked per-day by paletteIndex.
export type Palette = {
  name: string;
  bg: number; // playfield deck (bright)
  walls: number; // primary saturated fill
  wallsDim: number; // dark ink outline / cabinet
  flipper: number;
  bumper: number; // bumper body
  bumperRing: number;
  sling: number;
  accent: number; // rollovers, highlights
  ball: number;
  text: string; // ink for text
  subtext: string;
};

export const PALETTES: Palette[] = [
  { name: 'sunny', bg: 0xffe3a3, walls: 0xff5a5f, wallsDim: 0x2e2450, flipper: 0xffd21f, bumper: 0xfff6e6, bumperRing: 0xff5a5f, sling: 0x27c4ff, accent: 0xff8a00, ball: 0xf2f2f6, text: '#2e2450', subtext: '#8a6d5c' },
  { name: 'mint', bg: 0xc4f5e0, walls: 0x00b894, wallsDim: 0x1e3d3a, flipper: 0xffd21f, bumper: 0xf3fffa, bumperRing: 0xff6f61, sling: 0x8f5bff, accent: 0xff9f1c, ball: 0xf2f2f6, text: '#1e3d3a', subtext: '#4f7a72' },
  { name: 'bubblegum', bg: 0xffd6ec, walls: 0xff4f9a, wallsDim: 0x46203c, flipper: 0x39d0ff, bumper: 0xfff0f8, bumperRing: 0xff4f9a, sling: 0x8f5bff, accent: 0xffd21f, ball: 0xf2f2f6, text: '#46203c', subtext: '#9c5f84' },
  { name: 'skyline', bg: 0xcfeaff, walls: 0x2f8dff, wallsDim: 0x203a5c, flipper: 0xffd21f, bumper: 0xf2f9ff, bumperRing: 0xff5a5f, sling: 0x00c9a7, accent: 0xff8a00, ball: 0xf2f2f6, text: '#203a5c', subtext: '#5c7ba3' },
  { name: 'mango', bg: 0xffe0b8, walls: 0xff9f1c, wallsDim: 0x4d2a1e, flipper: 0xff5a5f, bumper: 0xfff4e3, bumperRing: 0x00b894, sling: 0x2f8dff, accent: 0xff4f9a, ball: 0xf2f2f6, text: '#4d2a1e', subtext: '#96604a' },
  { name: 'grape', bg: 0xe9ddff, walls: 0x8f5bff, wallsDim: 0x33244d, flipper: 0x64e2a8, bumper: 0xf6f0ff, bumperRing: 0xff6f61, sling: 0xff9f1c, accent: 0xffd21f, ball: 0xf2f2f6, text: '#33244d', subtext: '#7a659c' },
];

export function palette(index: number): Palette {
  return PALETTES[((index % PALETTES.length) + PALETTES.length) % PALETTES.length]!;
}
