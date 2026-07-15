import { requestExpandedMode } from '@devvit/web/client';
import { getDailyConfig, utcDateKey } from '../shared/daily';
import type { InitResponse } from '../shared/api';

const startButton = document.getElementById(
  'start-button'
) as HTMLButtonElement;
const tableLine = document.getElementById('table-line') as HTMLDivElement;
const champLine = document.getElementById('champ') as HTMLDivElement;

startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

const daily = getDailyConfig(utcDateKey(new Date()));
tableLine.textContent = daily.gimmick.name.toUpperCase();

void (async () => {
  const init = (await (await fetch('/api/init')).json()) as InitResponse;
  if (init.marquee) {
    const s = init.marquee.spotlight;
    const spot = s && s.kind === 'subreddit' ? ` · r/${s.value}` : '';
    champLine.textContent = `u/${init.marquee.username} holds it · ${init.marquee.score.toLocaleString('en-US')}${spot}`;
  } else {
    champLine.textContent = 'marquee unclaimed — take it today';
  }
})();
