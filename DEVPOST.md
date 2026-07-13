# Devpost submission draft — Marquee Pinball

**Tagline:** One table a day. The high score owns the marquee.

## Inspiration

Arcade pinball already solved retention in 1980: put the champion's initials on the
machine and everyone else feeds it quarters to knock them off. We rebuilt that
social contract for Reddit — except instead of three initials, the daily champion
gets the marquee itself: their username in lights, plus a **community spotlight**
they aim at any subreddit they love. Play well, and your favorite community gets
free advertising on the machine everyone's playing. Visibility is the prize.

## What it does

- A **new numbered table every day** (00:05 UTC cron): same physics seed for
  everyone, plus a daily house rule — Turbo Night, Feather Ball, Power Flips,
  Rubber City — and one of six neon palettes, all derived deterministically from
  the date. Every player fights the same table.
- **Real pinball**: plunger skill shot, one-way lane gate, pop bumpers,
  slingshots, rollover lanes that build a score multiplier, an authentic center
  drain, three balls.
- **Daily leaderboard** (best score per player), rendered in-game.
- **The Marquee**: yesterday's #1 is crowned on today's machine — username,
  score, champion user flair, and their chosen subreddit spotlight glowing at
  the top of the table all day. Defend the crown or take it.

## How we built it (Phaser story)

- **Phaser 4.2** on Reddit's official Devvit Web template.
- **Phaser Box2D** (Phaser Studio's Box2D v3 port) for physics: revolute-joint
  motor flippers tuned to sweep their full arc in ~50 ms, chain-shape table
  geometry, and a **bullet (CCD) ball** so it never tunnels at 40 m/s. The
  one-way plunger gate exploits chain shapes' one-sided collision — the ball
  exits the lane upward but can't fall back in.
- **Phaser 4 Filters**: camera Vignette for table mood; Glow on the marquee sign.
- **Particles + generated textures**: every texture in the game (ball, sparks) is
  generated at runtime from Graphics — the game ships zero image assets. All
  sound is **synthesized WebAudio** — zero audio assets too.
- **Headless physics CI**: the entire world simulates in Node (same code as the
  browser), with 8 automated scenarios — gravity, flipper launch power, gate
  one-way behavior, a full 3-ball game with chaotic input, tunneling stress
  tests. Flipper feel was tuned against these numbers.
- Serverless backend: Hono + Redis sorted sets (daily boards), scheduler cron
  (crown + daily post), plausibility validation on submitted scores.

## Challenges

- Pinball geometry is unforgiving: we found and fixed dead pockets (ball wedging
  between slingshots and inlanes) by simulating thousands of frames headlessly
  and tracing stall positions.
- Chain-shape subtleties: ghost vertices on open chains, winding-order-dependent
  one-sided collision — solved with a shoelace-normalizer so geometry can't be
  wound wrong.

## What's next

Weekly subreddit-vs-subreddit crew totals, more table layouts, tournament posts.

---
### Submission fields
- **App listing:** https://developers.reddit.com/apps/marquee-pinball
- **Demo post:** (add after subreddit setup)
- **Category:** Best Use of Phaser + overall
