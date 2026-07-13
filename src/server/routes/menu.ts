import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  const post = await createDailyPost(new Date());
  return c.json({
    navigateTo: `https://reddit.com${post.permalink}`,
  });
});
