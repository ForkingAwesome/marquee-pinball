// Daily table config — shared by client and server so both derive the exact
// same table from the same UTC date key. No Math.random anywhere.

export type Gimmick = {
  id: 'classic' | 'turbo' | 'feather' | 'power' | 'bouncy';
  name: string;
  blurb: string;
  gravityScale: number;
  flipSpeedScale: number;
  wallBounceBonus: number;
};

const GIMMICKS: Gimmick[] = [
  {
    id: 'classic',
    name: 'House Rules',
    blurb: 'The table, as the maker intended.',
    gravityScale: 1,
    flipSpeedScale: 1,
    wallBounceBonus: 0,
  },
  {
    id: 'turbo',
    name: 'Turbo Night',
    blurb: 'Heavier ball. Faster drops. Hold on.',
    gravityScale: 1.15,
    flipSpeedScale: 1,
    wallBounceBonus: 0,
  },
  {
    id: 'feather',
    name: 'Feather Ball',
    blurb: 'Floaty gravity — line up the perfect shot.',
    gravityScale: 0.85,
    flipSpeedScale: 1,
    wallBounceBonus: 0,
  },
  {
    id: 'power',
    name: 'Power Flips',
    blurb: 'Overdriven flipper coils. Send it.',
    gravityScale: 1,
    flipSpeedScale: 1.12,
    wallBounceBonus: 0,
  },
  {
    id: 'bouncy',
    name: 'Rubber City',
    blurb: 'Everything bounces. Everything.',
    gravityScale: 1,
    flipSpeedScale: 1,
    wallBounceBonus: 0.2,
  },
];

export type DailyConfig = {
  key: string; // UTC YYYY-MM-DD
  tableNo: number; // numbered daily table
  gimmick: Gimmick;
  bumperValue: number;
  paletteIndex: number;
};

export function utcDateKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

// FNV-1a — stable tiny string hash.
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EPOCH_UTC = Date.UTC(2026, 5, 17); // hackathon kickoff = Table #1

export function getDailyConfig(key: string): DailyConfig {
  const rnd = mulberry32(hashSeed(`marquee:${key}`));
  const dayMs = Date.UTC(
    Number(key.slice(0, 4)),
    Number(key.slice(5, 7)) - 1,
    Number(key.slice(8, 10))
  );
  const tableNo = Math.max(1, Math.round((dayMs - EPOCH_UTC) / 86_400_000) + 1);
  const gimmick = GIMMICKS[Math.floor(rnd() * GIMMICKS.length)]!;
  const bumperValue = 100 + Math.floor(rnd() * 4) * 25; // 100..175
  const paletteIndex = Math.floor(rnd() * 6);
  return { key, tableNo, gimmick, bumperValue, paletteIndex };
}
