import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import type {
  ErrorResponse,
  InitResponse,
  ScoreRequest,
  ScoreResponse,
  SpotlightRequest,
} from '../../shared/api';
import { utcDateKey } from '../../shared/daily';
import {
  MAX_GAME_SCORE,
  MAX_SCORE_PER_SECOND,
  MIN_GAME_DURATION_MS,
} from '../../shared/scoring';
import {
  getBest,
  getMarquee,
  getRank,
  recordScore,
  setMarquee,
  setSpotlight,
  topEntries,
} from '../core/state';

export const api = new Hono();

api.get('/init', async (c) => {
  const dateKey = utcDateKey(new Date());
  const { userId } = context;
  const username = await reddit.getCurrentUsername();

  const [marquee, top] = await Promise.all([getMarquee(dateKey), topEntries(dateKey, 10)]);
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
    return c.json<ErrorResponse>({ status: 'error', message: 'Log in to post scores' }, 401);
  }

  let body: ScoreRequest;
  try {
    body = (await c.req.json()) as ScoreRequest;
  } catch {
    return c.json<ErrorResponse>({ status: 'error', message: 'Bad request' }, 400);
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
  const { best } = await recordScore(dateKey, userId, username, score);
  const [rank, top, marquee] = await Promise.all([
    getRank(dateKey, userId),
    topEntries(dateKey, 10),
    getMarquee(dateKey),
  ]);

  return c.json<ScoreResponse>({
    type: 'score',
    accepted: true,
    best,
    rank,
    top,
    beatMarquee: marquee !== null && score > marquee.score,
  });
});

api.post('/spotlight', async (c) => {
  const dateKey = utcDateKey(new Date());
  const { userId } = context;
  if (!userId) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Log in first' }, 401);
  }

  const marquee = await getMarquee(dateKey);
  if (!marquee || marquee.userId !== userId) {
    return c.json<ErrorResponse>(
      { status: 'error', message: 'Only the marquee holder can set the spotlight' },
      403
    );
  }

  let body: SpotlightRequest;
  try {
    body = (await c.req.json()) as SpotlightRequest;
  } catch {
    return c.json<ErrorResponse>({ status: 'error', message: 'Bad request' }, 400);
  }

  if (body.kind === 'none') {
    await setSpotlight(userId, { kind: 'none', value: '' });
    await setMarquee(dateKey, { ...marquee, spotlight: null });
    return c.json({ ok: true });
  }

  if (body.kind !== 'subreddit' || !/^[A-Za-z0-9_]{3,21}$/.test(body.value)) {
    return c.json<ErrorResponse>({ status: 'error', message: 'Invalid subreddit name' }, 400);
  }

  try {
    const info = await reddit.getSubredditInfoByName(body.value);
    if (!info) throw new Error('not found');
  } catch {
    return c.json<ErrorResponse>({ status: 'error', message: 'Subreddit not found' }, 400);
  }

  const spotlight = { kind: 'subreddit' as const, value: body.value };
  await setSpotlight(userId, spotlight);
  await setMarquee(dateKey, { ...marquee, spotlight });
  return c.json({ ok: true });
});
