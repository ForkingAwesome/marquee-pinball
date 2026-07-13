# Marquee Pinball — Build Plan

Daily pinball table where the high score owns the marquee. See ../RESEARCH.md for strategy.

## Architecture
- Client: Phaser 4.2 + phaser-box2d (Box2D v3, CCD bullet ball). Portrait 720×1280, Scale.FIT.
  - Import note: `phaser-box2d` package `main` is broken — import `phaser-box2d/dist/PhaserBox2D.js` directly.
  - Coordinates: Box2D meters y-up, 40 px/m. Convert: `b2 = (px/40, -py/40)`.
  - No external assets: procedural textures (Graphics → generateTexture), WebAudio-synthesized SFX.
- Server: Hono. `/api/init`, `/api/score`, `/api/spotlight`. Redis: daily zset leaderboard,
  user hash, marquee key, weekly subreddit-crew zset. Scheduler: daily crown + post cron.

## Milestones (deadline July 15 6:00 PM PDT = July 16 6:30 IST)
1. **Physics spike (GATE)** — walls/flippers/ball feel right. Tuning lives in `src/client/game/constants.ts`.
2. Full table: slingshots, bumpers, lanes, ramp, plunger, 3-ball game, scoring + daily seeded modifiers.
3. Juice: setLighting, bloom/glow filters, GPU particles, camera FX, palette-per-day, synth audio.
4. Server wiring + scheduler + flair.
5. Splash (inline, <1s, tap-only) + mobile polish + README + compliance (validated endpoints, delete triggers).
6. Ship: subreddit, upload, **publish early (review backlog)**, Devpost writeup naming Phaser 4 features + Phaser Box2D.

## Local dev
`npx vite --config vite.local.ts` — serves the Phaser client standalone (no Devvit) for physics iteration.
`npm run dev` — devvit playtest (requires `npm run login` first).
