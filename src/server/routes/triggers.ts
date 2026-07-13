import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  await createDailyPost(new Date());
  return c.json({ status: 'ok' });
});
