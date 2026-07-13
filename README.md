# Marquee Pinball

**One table a day. The high score owns the marquee.**

Marquee Pinball is a daily pinball game for Reddit. Every day at midnight UTC a new
numbered table goes live — same physics for everyone, with a daily "house rule"
twist (Turbo Night, Feather Ball, Power Flips, Rubber City…). Everyone in the
community plays the same table and fights for the top of that day's leaderboard.

The hook: **whoever tops today's board owns tomorrow's marquee.** Their username —
and a community they choose to spotlight — is displayed in lights on the machine
that every player stares at all day. Arcade high-score fame, Reddit style.

## How to play

1. Open a Marquee Pinball post and tap **INSERT COIN**.
2. **Hold and release** anywhere to charge the plunger and launch the ball.
3. **Tap the left / right half of the screen** to fire the flippers
   (on desktop: ← → arrow keys, SPACE for the plunger).
4. Score with bumpers and slingshots. Roll all three top lanes to raise your
   score multiplier. You get three balls.
5. Your best score of the day enters the community leaderboard. Top the board
   and tomorrow's marquee is yours — pick a subreddit to put in the spotlight.

## Features

- Real physics: flippers, slingshots, pop bumpers, one-way plunger gate,
  authentic center drain — built on Box2D v3 (Phaser Box2D) with continuous
  collision so the ball never tunnels.
- A new table configuration every day, derived deterministically from the date —
  daily post, numbered tables, fresh house rule.
- Daily community leaderboard (top score per player per day).
- Marquee crown: yesterday's champion is displayed on today's machine, with
  champion user flair and an optional community spotlight.

## Privacy & data

The app stores only gameplay data: your best daily scores, games played, and
crown count, keyed by your Reddit user ID. All user data automatically expires
after 30 days. No personal information is collected, and nothing leaves Reddit —
the app makes no external network requests.

## For moderators

Installing the app creates a daily post automatically (00:05 UTC). You can also
create today's post any time from the subreddit menu: **Create today's pinball post**.
