export type MapPhysics = {
  gravityScale: number;
  flipSpeedScale: number;
  wallBounceBonus: number;
  frictionScale: number;
  ballDamping: number;
};

export type MapDef = {
  id: string;
  name: string;
  price: number;
  blurb: string;
  paletteIndex: number;
  physics: MapPhysics;
};

export const MAPS: MapDef[] = [
  {
    id: 'map-boardwalk',
    name: 'Boardwalk',
    price: 0,
    blurb: 'The classic. Sun, wood, physics as intended.',
    paletteIndex: 0,
    physics: {
      gravityScale: 1,
      flipSpeedScale: 1,
      wallBounceBonus: 0,
      frictionScale: 1,
      ballDamping: 0,
    },
  },
  {
    id: 'map-moon',
    name: 'Moon Base',
    price: 800,
    blurb: 'Low gravity. Long, floaty shots. Aim carefully.',
    paletteIndex: 5,
    physics: {
      gravityScale: 0.42,
      flipSpeedScale: 0.9,
      wallBounceBonus: 0.1,
      frictionScale: 0.8,
      ballDamping: 0,
    },
  },
  {
    id: 'map-volcano',
    name: 'Volcano',
    price: 1500,
    blurb: 'Heavy gravity, rubber walls. Everything is violent.',
    paletteIndex: 4,
    physics: {
      gravityScale: 1.28,
      flipSpeedScale: 1.08,
      wallBounceBonus: 0.3,
      frictionScale: 1,
      ballDamping: 0,
    },
  },
  {
    id: 'map-glacier',
    name: 'Glacier',
    price: 2200,
    blurb: 'Zero grip. The ball skates and never slows.',
    paletteIndex: 3,
    physics: {
      gravityScale: 0.95,
      flipSpeedScale: 1,
      wallBounceBonus: 0.05,
      frictionScale: 0.15,
      ballDamping: 0,
    },
  },
  {
    id: 'map-lagoon',
    name: 'Deep Lagoon',
    price: 3000,
    blurb: 'Underwater drag. Slow motion chaos.',
    paletteIndex: 1,
    physics: {
      gravityScale: 0.75,
      flipSpeedScale: 1.1,
      wallBounceBonus: 0,
      frictionScale: 1,
      ballDamping: 0.9,
    },
  },
];

export function mapById(id: string | null | undefined): MapDef {
  return MAPS.find((m) => m.id === id) ?? MAPS[0]!;
}
