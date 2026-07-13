import { reddit } from '@devvit/web/server';
import { getDailyConfig, utcDateKey } from '../../shared/daily';
import { getMarquee } from './state';

export const createDailyPost = async (now: Date) => {
  const dateKey = utcDateKey(now);
  const daily = getDailyConfig(dateKey);
  const marquee = await getMarquee(dateKey);

  const champLine = marquee
    ? `u/${marquee.username} holds the marquee at ${marquee.score.toLocaleString('en-US')}.`
    : 'The marquee is unclaimed.';

  return await reddit.submitCustomPost({
    title: `🕹️ Table #${daily.tableNo} — ${daily.gimmick.name}. ${champLine}`,
    entry: 'default',
    postData: { dateKey },
    textFallback: {
      text: `Marquee Pinball — Table #${daily.tableNo} (${daily.gimmick.name}). Today's high score owns tomorrow's marquee. Play on the Reddit app or new reddit.`,
    },
  });
};
