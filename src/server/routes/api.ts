import { Hono, type Context } from 'hono';
import { context, realtime, reddit, redis } from '@devvit/web/server';
import type {
  ErrorResponse,
  InitResponse,
  ScoreRequest,
  ScoreResponse,
  SpotlightRequest,
  TickerMsg,
} from '../../shared/api';
import { getDailyConfig, utcDateKey } from '../../shared/daily';
import {
  MAX_GAME_SCORE,
  MAX_SCORE_PER_SECOND,
  MIN_GAME_DURATION_MS,
} from '../../shared/scoring';
import {
  applyGameToMeta,
  getBest,
  getMarquee,
  getMeta,
  getRank,
  recordBrag,
  recordScore,
  saveMeta,
  setMarquee,
  setSpotlight,
  topEntries,
} from '../core/state';
import { FREE_TABLES, SKINS } from '../../shared/meta';
import { MAPS } from '../../shared/maps';

export const api = new Hono();

async function readBody<T>(c: Context): Promise<T | null> {
  try {
    return (await c.req.json()) as T;
  } catch {
    return null;
  }
}

api.get('/init', async (c) => {
  const dateKey = utcDateKey(new Date());
  const { userId } = context;
  const username = await reddit.getCurrentUsername();

  const [marquee, top] = await Promise.all([
    getMarquee(dateKey),
    topEntries(dateKey, 10),
  ]);
  const myBest = userId ? await getBest(dateKey, userId) : null;
  const myRank = userId ? await getRank(dateKey, userId) : null;

  return c.json<InitResponse>({
    type: 'init',
    dateKey,
    username: username ?? null,
    loggedIn: Boolean(userId),
    marquee,
    top,
    myBest,
    myRank,
  });
});

api.post('/score', async (c) => {
  const dateKey = utcDateKey(new Date());
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in to post scores' },
      401
    );
  }

  const body = await readBody<ScoreRequest>(c);
  if (!body) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Bad request' },
      400
    );
  }

  const score = Math.floor(Number(body.score));
  const durationMs = Number(body.durationMs);
  const plausible =
    Number.isFinite(score) &&
    Number.isFinite(durationMs) &&
    score >= 0 &&
    score <= MAX_GAME_SCORE &&
    durationMs >= MIN_GAME_DURATION_MS &&
    score <= (durationMs / 1000) * MAX_SCORE_PER_SECOND;

  if (!plausible) {
    return c.json<ScoreResponse>({
      type: 'score',
      accepted: false,
      best: 0,
      rank: null,
      top: await topEntries(dateKey, 10),
      beatMarquee: false,
    });
  }

  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const isFree = body.mode === 'free';
  const { best } = isFree
    ? { best: score }
    : await recordScore(dateKey, userId, username, score);

  const durationS = durationMs / 1000;
  const cappedStats = {
    bumpers: Math.min(
      Math.floor(Number(body.stats?.bumpers ?? 0)),
      Math.ceil(durationS * 4)
    ),
    slings: Math.min(
      Math.floor(Number(body.stats?.slings ?? 0)),
      Math.ceil(durationS * 3)
    ),
    rollovers: Math.min(
      Math.floor(Number(body.stats?.rollovers ?? 0)),
      Math.ceil(durationS * 2)
    ),
  };
  const reachedMult = Math.min(
    5,
    Math.max(1, Math.floor(Number(body.reachedMult ?? 1)))
  );
  const metaBefore = await getMeta(userId);
  const outcome = applyGameToMeta(metaBefore, score, cappedStats, reachedMult);
  await saveMeta(userId, outcome.meta);
  const [rank, top, marquee] = await Promise.all([
    isFree ? Promise.resolve(null) : getRank(dateKey, userId),
    topEntries(dateKey, 10),
    getMarquee(dateKey),
  ]);

  if (!isFree) {
    try {
      const msg: TickerMsg = { t2: userId, username, score, rank };
      await realtime.send('scores', msg);
    } catch (e) {
      console.error('realtime send failed', e);
    }
  }

  return c.json<ScoreResponse>({
    type: 'score',
    accepted: true,
    best,
    rank,
    top,
    beatMarquee: !isFree && marquee !== null && score > marquee.score,
    meta: outcome.meta,
    coinsEarned: outcome.coinsEarned,
    missionsCompleted: outcome.missionsCompleted,
    setCompleted: outcome.setCompleted,
  });
});

api.get('/meta', async (c) => {
  const { userId } = context;
  if (!userId) return c.json({ meta: null });
  return c.json({ meta: await getMeta(userId) });
});

api.post('/unlock', async (c) => {
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in first' },
      401
    );
  }
  const body = await readBody<{ itemId?: string }>(c);
  if (!body) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Bad request' },
      400
    );
  }
  const item =
    SKINS.find((x) => x.id === body.itemId) ??
    MAPS.find((x) => x.id === body.itemId) ??
    FREE_TABLES.find((x) => x.id === body.itemId);
  if (!item) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Unknown item' },
      400
    );
  }
  const meta = await getMeta(userId);
  if (meta.unlocks.includes(item.id)) {
    return c.json({ meta });
  }
  if (meta.coins < item.price) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Not enough coins' },
      400
    );
  }
  meta.coins -= item.price;
  meta.unlocks.push(item.id);
  await saveMeta(userId, meta);
  return c.json({ meta });
});

api.post('/spotlight', async (c) => {
  const dateKey = utcDateKey(new Date());
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in first' },
      401
    );
  }

  const marquee = await getMarquee(dateKey);
  if (!marquee || marquee.userId !== userId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'Only the marquee holder can set the spotlight',
      },
      403
    );
  }

  const body = await readBody<SpotlightRequest>(c);
  if (!body) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Bad request' },
      400
    );
  }

  if (body.kind === 'none') {
    await setSpotlight(userId, { kind: 'none', value: '' });
    await setMarquee(dateKey, { ...marquee, spotlight: null });
    return c.json({ ok: true });
  }

  if (body.kind !== 'subreddit' || !/^[A-Za-z0-9_]{3,21}$/.test(body.value)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Invalid subreddit name' },
      400
    );
  }

  try {
    const info = await reddit.getSubredditInfoByName(body.value);
    if (!info) throw new Error('not found');
  } catch {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Subreddit not found' },
      400
    );
  }

  const spotlight = { kind: 'subreddit' as const, value: body.value };
  await setSpotlight(userId, spotlight);
  await setMarquee(dateKey, { ...marquee, spotlight });
  return c.json({ ok: true });
});

api.post('/brag', async (c) => {
  const dateKey = utcDateKey(new Date());
  const { userId, postId } = context;
  if (!userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Log in first' },
      401
    );
  }
  if (!postId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'No post context' },
      400
    );
  }

  const best = await getBest(dateKey, userId);
  if (!best || best <= 0) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Play a game first' },
      400
    );
  }

  const guardKey = `brag:${dateKey}:${userId}`;
  const already = await redis.get(guardKey);
  if (already) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Already posted today' },
      409
    );
  }

  const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
  const daily = getDailyConfig(dateKey);

  const isCommentId = (s: string): s is `t1_${string}` => s.startsWith('t1_');
  const threadKey = `chal:${dateKey}:${postId}`;
  let threadId = await redis.get(threadKey);
  if (!threadId || !isCommentId(threadId)) {
    const thread = await reddit.submitComment({
      id: postId,
      text: `🎯 **Challenge thread — Table #${daily.tableNo}.** Post your score from inside the game and defend it.`,
    });
    threadId = thread.id;
    await redis.set(threadKey, threadId);
    await redis.expire(threadKey, 3 * 86_400);
    try {
      await thread.distinguish(true);
    } catch (e) {
      console.error('sticky failed', e);
    }
  }

  if (!isCommentId(threadId)) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Thread unavailable' },
      500
    );
  }
  await reddit.submitComment({
    id: threadId,
    text: `🎯 u/${username} set **${best.toLocaleString('en-US')}** on Table #${daily.tableNo}. Beat it.`,
  });
  await redis.set(guardKey, '1');
  await redis.expire(guardKey, 2 * 86_400);

  const meta = recordBrag(await getMeta(userId));
  await saveMeta(userId, meta);

  return c.json({ ok: true });
});
