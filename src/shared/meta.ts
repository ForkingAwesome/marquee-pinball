// Meta progression: persistent mission chains, coins, unlockables.
// Shared so the server computes progress/rewards authoritatively and the
// client renders the same catalog.

export type MissionKind =
  | 'bumpers_total' // lifetime bumper hits
  | 'slings_total'
  | 'rollovers_total'
  | 'score_single' // score X in one game
  | 'games_played'
  | 'mult_reached' // reach in-game multiplier X once
  | 'challenges_posted';

export type MissionDef = {
  id: string;
  kind: MissionKind;
  target: number;
  label: string;
};

export type MissionSet = {
  setNo: number;
  missions: [MissionDef, MissionDef, MissionDef];
  rewardCoins: number;
};

function m(id: string, kind: MissionKind, target: number, label: string): MissionDef {
  return { id, kind, target, label };
}

// Escalating chains, Subway-Surfers style. Clearing a set pays coins and
// raises the permanent COIN multiplier (never leaderboard score — the daily
// board stays fair for new players).
export const MISSION_SETS: MissionSet[] = [
  {
    setNo: 1,
    rewardCoins: 150,
    missions: [
      m('s1-bump', 'bumpers_total', 25, 'Hit 25 bumpers'),
      m('s1-score', 'score_single', 8000, 'Score 8,000 in one game'),
      m('s1-games', 'games_played', 3, 'Play 3 games'),
    ],
  },
  {
    setNo: 2,
    rewardCoins: 200,
    missions: [
      m('s2-sling', 'slings_total', 20, 'Trigger 20 slingshots'),
      m('s2-roll', 'rollovers_total', 9, 'Light 9 rollover lanes'),
      m('s2-score', 'score_single', 20000, 'Score 20,000 in one game'),
    ],
  },
  {
    setNo: 3,
    rewardCoins: 250,
    missions: [
      m('s3-mult', 'mult_reached', 2, 'Reach a x2 multiplier'),
      m('s3-bump', 'bumpers_total', 120, 'Hit 120 bumpers'),
      m('s3-games', 'games_played', 12, 'Play 12 games'),
    ],
  },
  {
    setNo: 4,
    rewardCoins: 300,
    missions: [
      m('s4-brag', 'challenges_posted', 1, 'Post a challenge comment'),
      m('s4-score', 'score_single', 45000, 'Score 45,000 in one game'),
      m('s4-roll', 'rollovers_total', 30, 'Light 30 rollover lanes'),
    ],
  },
  {
    setNo: 5,
    rewardCoins: 350,
    missions: [
      m('s5-mult', 'mult_reached', 3, 'Reach a x3 multiplier'),
      m('s5-sling', 'slings_total', 120, 'Trigger 120 slingshots'),
      m('s5-games', 'games_played', 30, 'Play 30 games'),
    ],
  },
  {
    setNo: 6,
    rewardCoins: 400,
    missions: [
      m('s6-score', 'score_single', 90000, 'Score 90,000 in one game'),
      m('s6-bump', 'bumpers_total', 500, 'Hit 500 bumpers'),
      m('s6-brag', 'challenges_posted', 5, 'Post 5 challenge comments'),
    ],
  },
  {
    setNo: 7,
    rewardCoins: 500,
    missions: [
      m('s7-mult', 'mult_reached', 4, 'Reach a x4 multiplier'),
      m('s7-roll', 'rollovers_total', 120, 'Light 120 rollover lanes'),
      m('s7-games', 'games_played', 75, 'Play 75 games'),
    ],
  },
  {
    setNo: 8,
    rewardCoins: 750,
    missions: [
      m('s8-score', 'score_single', 150000, 'Score 150,000 in one game'),
      m('s8-mult', 'mult_reached', 5, 'Reach the max x5 multiplier'),
      m('s8-bump', 'bumpers_total', 1500, 'Hit 1,500 bumpers'),
    ],
  },
];

export function missionSet(setNo: number): MissionSet {
  const idx = Math.min(Math.max(1, setNo), MISSION_SETS.length) - 1;
  return MISSION_SETS[idx]!;
}

export const MAX_SET = MISSION_SETS.length;

// Coin earnings: base from score, scaled by the permanent coin multiplier.
export function coinMultiplier(setNo: number): number {
  return 1 + Math.min(setNo - 1, MAX_SET) * 0.25; // 1.0 → 2.75
}

export function coinsForGame(score: number, setNo: number): number {
  return Math.floor((score / 800) * coinMultiplier(setNo));
}

// ---- Unlockables ----

export type SkinDef = {
  id: string;
  name: string;
  price: number;
  kind: 'palette' | 'ball';
  paletteIndex?: number; // for palette skins: force this table palette
  ballTint?: number; // for ball skins: trail/tint color
};

export const SKINS: SkinDef[] = [
  { id: 'ball-ember', name: 'Ember Ball', price: 300, kind: 'ball', ballTint: 0xff6b35 },
  { id: 'ball-acid', name: 'Acid Ball', price: 300, kind: 'ball', ballTint: 0xa3e635 },
  { id: 'ball-gold', name: 'Gold Ball', price: 800, kind: 'ball', ballTint: 0xffd319 },
  { id: 'pal-synthwave', name: 'Synthwave Cab', price: 500, kind: 'palette', paletteIndex: 0 },
  { id: 'pal-lagoon', name: 'Lagoon Cab', price: 500, kind: 'palette', paletteIndex: 2 },
  { id: 'pal-arctic', name: 'Arctic Cab', price: 500, kind: 'palette', paletteIndex: 5 },
];

// Free-play tables: alternate layouts, no daily leaderboard, pure practice/fun.
export type FreeTableDef = {
  id: string;
  name: string;
  price: number;
  variant: 'classic' | 'twinlane' | 'chaos';
  blurb: string;
};

export const FREE_TABLES: FreeTableDef[] = [
  {
    id: 'ft-classic',
    name: 'The Original',
    price: 0,
    variant: 'classic',
    blurb: 'The house table, always open.',
  },
  {
    id: 'ft-twin',
    name: 'Twin Lanes',
    price: 1200,
    variant: 'twinlane',
    blurb: 'Double rollover rows. Multiplier heaven.',
  },
  {
    id: 'ft-chaos',
    name: 'Chaos Deck',
    price: 2500,
    variant: 'chaos',
    blurb: 'Five bumpers. No mercy.',
  },
];

export type MetaState = {
  coins: number;
  setNo: number; // current mission set (1-based)
  progress: Record<string, number>; // missionId → progress
  unlocks: string[]; // skin/table ids
  coinMult: number;
  totals: {
    bumpers: number;
    slings: number;
    rollovers: number;
    games: number;
    brags: number;
    bestMult: number;
  };
};

export const EMPTY_META: MetaState = {
  coins: 0,
  setNo: 1,
  progress: {},
  unlocks: ['ft-classic', 'map-boardwalk'],
  coinMult: 1,
  totals: { bumpers: 0, slings: 0, rollovers: 0, games: 0, brags: 0, bestMult: 1 },
};
