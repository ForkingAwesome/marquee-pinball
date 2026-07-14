export type Spotlight = {
  kind: 'subreddit' | 'none';
  value: string; // subreddit name without r/ prefix
};

export type MarqueeInfo = {
  userId: string;
  username: string;
  score: number;
  spotlight: Spotlight | null;
};

export type LeaderEntry = {
  username: string;
  score: number;
  rank: number;
};

export type GameStats = {
  bumpers: number;
  slings: number;
  rollovers: number;
};

export type InitResponse = {
  type: 'init';
  dateKey: string; // authoritative UTC date — client derives table config from it
  username: string | null;
  loggedIn: boolean;
  marquee: MarqueeInfo | null;
  top: LeaderEntry[];
  myBest: number | null;
  myRank: number | null; // 1-based
};

export type ScoreRequest = {
  score: number;
  durationMs: number;
  stats: GameStats;
  reachedMult?: number;
  mode?: 'daily' | 'free';
};

export type ScoreResponse = {
  type: 'score';
  accepted: boolean;
  best: number;
  rank: number | null;
  top: LeaderEntry[];
  beatMarquee: boolean;
  meta?: MetaState;
  coinsEarned?: number;
  missionsCompleted?: string[];
  setCompleted?: boolean;
};

import type { MetaState } from './meta';

export type SpotlightRequest = Spotlight;

export type ErrorResponse = {
  status: 'error';
  message: string;
};

export type TickerMsg = {
  t2: string;
  username: string;
  score: number;
  rank: number | null;
};
