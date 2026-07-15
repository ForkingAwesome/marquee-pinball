<p align="center">
  <img src="icon.png" width="200" alt="Marquee Pinball" />
</p>

# Marquee Pinball

**One table a day. The high score owns the marquee.**

Marquee Pinball is a daily pinball game that runs inside a Reddit post. Every day
at midnight UTC a new numbered table goes live — same table for everyone, with a
daily house rule (Turbo Night, Feather Ball, Power Flips, Rubber City…). The
whole community plays it and fights for the top of that day's board.

The hook: **whoever tops today's board owns tomorrow's marquee.** Their username
— and a subreddit they choose to spotlight — is up in lights on the machine every
player opens. Arcade high-score fame, Reddit style.

Play it: [r/MarqueePinball](https://www.reddit.com/r/MarqueePinball/)

## How to play

1. Open the day's post and tap **INSERT COIN**.
2. **Hold to charge, release to launch.** A soft pull drops the ball out by the
   spin hole, a medium pull exits at the purple arrow, and a full send rides
   over the arch and falls from the top of the table. The skill shot lives near
   the top of the charge — not at full power.
3. **Tap the left or right half of the screen** to fire that flipper
   (desktop: arrow keys, SPACE for the plunger).
4. You get three balls. On the table:
   - Bumpers, slingshots, spinner and saucer holes score on contact.
   - Roll the three lamps below the bumpers to light **EXTRA BALL** at the left
     hole.
   - Hit **BONUS**, **X2** and **MYSTERY** to light the **LOCK**, then shoot the
     purple tube for a big bonus and a multiplier bump.
5. Your best score of the day enters the community board. Top it and tomorrow's
   marquee is yours — pick any subreddit to put in the spotlight.

## What's underneath

- **Phaser 4** renders the game: sprites and dynamic lights over a hand-painted
  table, with a custom 2.5D projection that keeps physics, art and lighting
  aligned in the painting's perspective.
- **Box2D v3** (phaser-box2d) runs the physics at a fixed 120 Hz timestep:
  motorized flipper joints, a bullet ball, chain walls traced onto the artwork.
- **Zero-asset audio** — every bumper ding and launch whoosh is a WebAudio synth.
- **Devvit Web** on the Reddit side: Redis leaderboards with anti-cheat caps,
  realtime score ticker, champion flair, challenge comment threads, scheduled
  daily posts.
- The table is verified headlessly: a 16-scenario physics suite, a 1,700-point
  ball-drop sweep for stuck spots, and 50-seed bot games run after any physics
  change.

## Development

```bash
npm install
npm run type-check   # tsc for client and server
npm run lint
npm run build        # vite → dist/client + dist/server
npx tsx tools/sim.ts # headless physics suite
npm run dev          # devvit playtest (needs a test subreddit you moderate)
```

## For moderators

Installing the app creates the daily post automatically (00:05 UTC). You can
also create today's post any time from the subreddit menu:
**Create today's pinball post**.

## Privacy & data

The app stores gameplay data only: best daily scores, games played and crown
count, keyed by Reddit user ID, expiring after 30 days. No personal information
is collected and nothing leaves Reddit — the app makes no external network
requests.
