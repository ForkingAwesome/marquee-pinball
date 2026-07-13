import { Hono } from 'hono';
import { redis, reddit, context } from '@devvit/web/server';
import { utcDateKey } from '../../shared/daily';
import { crownYesterday, keys } from '../core/state';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

// Runs daily just after UTC midnight: crown yesterday's champion on today's
// marquee, then publish today's table post.
scheduler.post('/daily', async (c) => {
  const now = new Date();
  const todayKey = utcDateKey(now);
  const yesterdayKey = utcDateKey(new Date(now.getTime() - 86_400_000));

  const already = await redis.get(keys.postMade(todayKey));
  if (already) return c.json({ ok: true, skipped: true });

  const champ = await crownYesterday(yesterdayKey, todayKey);

  // Best-effort champion flair — never block the daily post on it.
  if (champ) {
    try {
      const { subredditName } = context;
      if (subredditName) {
        await reddit.setUserFlair({
          subredditName,
          username: champ.username,
          text: `👑 Marquee Champ · ${champ.score.toLocaleString('en-US')}`,
        });
      }
    } catch (e) {
      console.error('flair failed', e);
    }
  }

  await createDailyPost(now);
  await redis.set(keys.postMade(todayKey), '1');
  await redis.expire(keys.postMade(todayKey), 3 * 86_400);

  return c.json({ ok: true, champ: champ?.username ?? null });
});
