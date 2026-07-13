import { requestExpandedMode } from '@devvit/web/client';
import { getDailyConfig, utcDateKey } from '../shared/daily';
import type { InitResponse } from '../shared/api';

const startButton = document.getElementById('start-button') as HTMLButtonElement;
const tableLine = document.getElementById('table-line') as HTMLDivElement;
const champLine = document.getElementById('champ') as HTMLDivElement;

startButton.addEventListener('click', (e) => {
  requestExpandedMode(e, 'game');
});

// Paint instantly from local date; hydrate the champ line in the background.
const daily = getDailyConfig(utcDateKey(new Date()));
tableLine.textContent = `TABLE #${daily.tableNo} · ${daily.gimmick.name.toUpperCase()}`;

void (async () => {
  try {
    const r = await fetch('/api/init');
    if (!r.ok) return;
    const init = (await r.json()) as InitResponse;
    if (init.marquee) {
      const s = init.marquee.spotlight;
      const spot = s && s.kind === 'subreddit' ? ` · r/${s.value}` : '';
      champLine.textContent = `👑 u/${init.marquee.username} · ${init.marquee.score.toLocaleString('en-US')}${spot}`;
    } else {
      champLine.textContent = '👑 marquee unclaimed — take it today';
    }
  } catch {
    // standalone/dev — leave default copy
  }
})();
