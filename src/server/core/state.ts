import { redis } from '@devvit/web/server';
import type { LeaderEntry, MarqueeInfo, Spotlight } from '../../shared/api';
import type { GameStats } from '../../shared/api';
import {
  EMPTY_META,
  MAX_SET,
  coinMultiplier,
  coinsForGame,
  missionSet,
  type MetaState,
} from '../../shared/meta';

const DAY_S = 86_400;
const USER_TTL_S = 30 * DAY_S; // deletion-compliance: user data self-expires
const BOARD_TTL_S = 45 * DAY_S;

export const keys = {
  board: (dateKey: string) => `lb:${dateKey}`,
  uname: (userId: string) => `uname:${userId}`,
  user: (userId: string) => `user:${userId}`,
  marquee: (dateKey: string) => `marquee:${dateKey}`,
  spotlight: (userId: string) => `spot:${userId}`,
  postMade: (dateKey: string) => `postmade:${dateKey}`,
};

export async function recordScore(
  dateKey: string,
  userId: string,
  username: string,
  score: number
): Promise<{ best: number }> {
  const boardKey = keys.board(dateKey);
  const prev = await redis.zScore(boardKey, userId);
  const best = Math.max(prev ?? 0, score);
  if (prev === undefined || score > prev) {
    await redis.zAdd(boardKey, { member: userId, score: best });
    await redis.expire(boardKey, BOARD_TTL_S);
  }
  await redis.set(keys.uname(userId), username);
  await redis.expire(keys.uname(userId), USER_TTL_S);
  const userKey = keys.user(userId);
  await redis.hIncrBy(userKey, 'games', 1);
  const allTimeBest = Number((await redis.hGet(userKey, 'best')) ?? '0');
  if (best > allTimeBest) await redis.hSet(userKey, { best: String(best) });
  await redis.expire(userKey, USER_TTL_S);
  return { best };
}

export async function getRank(dateKey: string, userId: string): Promise<number | null> {
  const rank = await redis.zRank(keys.board(dateKey), userId);
  if (rank === undefined) return null;
  const total = await redis.zCard(keys.board(dateKey));
  return total - rank; // zRank is ascending; convert to 1-based descending
}

export async function getBest(dateKey: string, userId: string): Promise<number | null> {
  const s = await redis.zScore(keys.board(dateKey), userId);
  return s ?? null;
}

export async function topEntries(dateKey: string, n: number): Promise<LeaderEntry[]> {
  const rows = await redis.zRange(keys.board(dateKey), 0, n - 1, {
    by: 'rank',
    reverse: true,
  });
  const out: LeaderEntry[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]!;
    const username = (await redis.get(keys.uname(row.member))) ?? 'anonymous';
    out.push({ username, score: row.score, rank: i + 1 });
  }
  return out;
}

export async function getMarquee(dateKey: string): Promise<MarqueeInfo | null> {
  const raw = await redis.get(keys.marquee(dateKey));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as MarqueeInfo;
  } catch {
    return null;
  }
}

export async function setMarquee(dateKey: string, info: MarqueeInfo): Promise<void> {
  await redis.set(keys.marquee(dateKey), JSON.stringify(info));
  await redis.expire(keys.marquee(dateKey), BOARD_TTL_S);
}

export async function getSpotlight(userId: string): Promise<Spotlight | null> {
  const raw = await redis.get(keys.spotlight(userId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Spotlight;
  } catch {
    return null;
  }
}

export async function setSpotlight(userId: string, s: Spotlight): Promise<void> {
  await redis.set(keys.spotlight(userId), JSON.stringify(s));
  await redis.expire(keys.spotlight(userId), BOARD_TTL_S);
}

// Compute yesterday's champion and install them on today's marquee.
export async function crownYesterday(
  yesterdayKey: string,
  todayKey: string
): Promise<MarqueeInfo | null> {
  const top = await redis.zRange(keys.board(yesterdayKey), 0, 0, {
    by: 'rank',
    reverse: true,
  });
  const winner = top[0];
  if (!winner) return null;
  const username = (await redis.get(keys.uname(winner.member))) ?? 'anonymous';
  const spotlight = await getSpotlight(winner.member);
  const info: MarqueeInfo = {
    userId: winner.member,
    username,
    score: winner.score,
    spotlight,
  };
  await setMarquee(todayKey, info);
  const userKey = keys.user(winner.member);
  await redis.hIncrBy(userKey, 'crowns', 1);
  await redis.expire(userKey, USER_TTL_S);
  return info;
}

const metaKey = (userId: string) => `meta:${userId}`;
const META_TTL_S = 30 * 86_400;

export async function getMeta(userId: string): Promise<MetaState> {
  const raw = await redis.get(metaKey(userId));
  if (!raw) return structuredClone(EMPTY_META);
  try {
    return { ...structuredClone(EMPTY_META), ...(JSON.parse(raw) as Partial<MetaState>) };
  } catch {
    return structuredClone(EMPTY_META);
  }
}

export async function saveMeta(userId: string, meta: MetaState): Promise<void> {
  await redis.set(metaKey(userId), JSON.stringify(meta));
  await redis.expire(metaKey(userId), META_TTL_S);
}

export type GameEndOutcome = {
  meta: MetaState;
  coinsEarned: number;
  missionsCompleted: string[];
  setCompleted: boolean;
};

// Server-authoritative mission progress from a validated game result.
export function applyGameToMeta(
  meta: MetaState,
  score: number,
  stats: GameStats,
  reachedMult: number
): GameEndOutcome {
  const t = meta.totals;
  t.bumpers += Math.max(0, Math.floor(stats.bumpers));
  t.slings += Math.max(0, Math.floor(stats.slings));
  t.rollovers += Math.max(0, Math.floor(stats.rollovers));
  t.games += 1;
  t.bestMult = Math.max(t.bestMult, Math.floor(reachedMult));

  const completed: string[] = [];
  let setCompleted = false;

  const set = missionSet(meta.setNo);
  for (const def of set.missions) {
    const current = (() => {
      switch (def.kind) {
        case 'bumpers_total':
          return t.bumpers;
        case 'slings_total':
          return t.slings;
        case 'rollovers_total':
          return t.rollovers;
        case 'games_played':
          return t.games;
        case 'score_single':
          return Math.max(meta.progress[def.id] ?? 0, score);
        case 'mult_reached':
          return t.bestMult;
        case 'challenges_posted':
          return t.brags;
      }
    })();
    const before = meta.progress[def.id] ?? 0;
    const now = Math.min(def.target, current);
    meta.progress[def.id] = now;
    if (before < def.target && now >= def.target) completed.push(def.id);
  }

  let coins = coinsForGame(score, meta.setNo);
  if (set.missions.every((d) => (meta.progress[d.id] ?? 0) >= d.target)) {
    coins += set.rewardCoins;
    setCompleted = true;
    if (meta.setNo < MAX_SET) meta.setNo += 1;
    meta.coinMult = coinMultiplier(meta.setNo);
  }
  meta.coins += coins;

  return { meta, coinsEarned: coins, missionsCompleted: completed, setCompleted };
}

export function recordBrag(meta: MetaState): MetaState {
  meta.totals.brags += 1;
  return meta;
}
