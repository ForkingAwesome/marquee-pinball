// Score values — shared so the server can sanity-check submitted scores.

export const SCORE = {
  sling: 75,
  rollover: 500,
  allLitMultiplierCap: 5,
  ballsPerGame: 3,
};

// Server-side plausibility guards.
export const MAX_SCORE_PER_SECOND = 6000;
export const MAX_GAME_SCORE = 5_000_000;
export const MIN_GAME_DURATION_MS = 3_000;
