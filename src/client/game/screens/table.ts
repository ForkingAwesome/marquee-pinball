import * as Phaser from 'phaser';
import {
  GAME_W,
  GAME_H,
  BALL,
  SCALE,
  BUMPERS,
  EXTRA_HOLE,
  FLIPPER,
  GUIDE_RAILS,
  HOLES,
  MINI_TARGETS,
  PLUNGER,
  ROLLOVERS,
  TUBE,
} from '../core/constants';
import { createGame } from '../core/rules';
import { mapById } from '../../../shared/maps';
import { getDailyConfig, utcDateKey } from '../../../shared/daily';
import {
  fetchInit,
  fetchMeta,
  postBrag,
  postScore,
  postSpotlight,
} from '../../net';
import {
  connectRealtime,
  context as devvitContext,
  showForm,
  showToast,
} from '@devvit/web/client';
import type {
  InitResponse,
  ScoreResponse,
  TickerMsg,
} from '../../../shared/api';
import { palette } from '../render/palette';
import { SKINS, type MetaState } from '../../../shared/meta';
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';
import { hit, label } from '../components/ui';
import { project, PAINT_CY, PAINT_H } from '../render/projection';
import type {
  Game,
  GameEvent,
  GameMode,
  Palette,
  PauseData,
} from '../../types';

let s: Phaser.Scene;
let gc: Game;
let pal: Palette;
let mode: GameMode;

let dynG: Phaser.GameObjects.Graphics;
let dynGlowG: Phaser.GameObjects.Graphics;
let scoreText: Phaser.GameObjects.Text;
let promptText: Phaser.GameObjects.Text;
let marqueeText: Phaser.GameObjects.Text;
let boardText: Phaser.GameObjects.Text;
let spotBtn: Phaser.GameObjects.Text;
let bragBtn: Phaser.GameObjects.Text;
let tickerText: Phaser.GameObjects.Text;
let homeBtn: Phaser.GameObjects.Text;

let ballSprite: Phaser.GameObjects.Image;
let plungerKnob: Phaser.GameObjects.Image;
let plungerSpring: Phaser.GameObjects.Image;
let flipperSprites: Phaser.GameObjects.Image[];
let ballLight: Phaser.GameObjects.Light;
let bumperLights: Phaser.GameObjects.Light[];

let serverInit: InitResponse | null;
let meta: MetaState | null;
let lastResult: ScoreResponse | null;
let bragged: boolean;
let celebrating: boolean;
let flipWasPressed: [boolean, boolean];
let bumperStreak: number;
let lastBumperAt: number;

export const tableScene = {
  key: 'Table',

  create(this: Phaser.Scene, data: object): void {
    s = this;
    const { mode: startMode = 'daily', mapId } = data as {
      mode?: GameMode;
      mapId?: string;
    };
    mode = startMode;

    serverInit = null;
    meta = null;
    lastResult = null;
    bragged = false;
    celebrating = false;
    flipperSprites = [];
    bumperLights = [];
    flipWasPressed = [false, false];
    bumperStreak = 0;
    lastBumperAt = 0;

    const daily = getDailyConfig(utcDateKey(new Date()));
    if (mode === 'free') {
      const map = mapById(mapId);
      pal = palette(map.paletteIndex);
      gc = createGame(daily, map.physics);
    } else {
      const skinPal = SKINS.find(
        (k) => k.id === localStorage.getItem('skin.cab') && k.kind === 'palette'
      );
      pal = palette(skinPal?.paletteIndex ?? daily.paletteIndex);
      gc = createGame(daily);
    }
    void loadInit();

    s.cameras.main.setBackgroundColor(0x3a2b20);

    s.lights.enable();
    s.lights.setAmbientColor(0xffffff);
    ballLight = s.lights.addLight(360, 900, 340, 0xffffff, 0.45);
    for (const b of BUMPERS) {
      const p = project(b.x, b.y);
      bumperLights.push(s.lights.addLight(p.x, p.y, 240, pal.bumperRing, 0));
    }
    const sl = project(180, 1000);
    const sr = project(540, 1000);
    s.lights.addLight(sl.x, sl.y, 320, 0xfff2cc, 0.3);
    s.lights.addLight(sr.x, sr.y, 320, 0xfff2cc, 0.3);

    s.add
      .image(GAME_W / 2, PAINT_CY, 'playfield')
      .setDisplaySize(GAME_W, PAINT_H);

    for (const r of GUIDE_RAILS) {
      const q0 = project(r.from[0], r.from[1]);
      const q1 = project(r.to[0], r.to[1]);
      const len = Math.hypot(q1.x - q0.x, q1.y - q0.y);
      s.add
        .image((q0.x + q1.x) / 2, (q0.y + q1.y) / 2, 'rail')
        .setRotation(Math.atan2(q1.y - q0.y, q1.x - q0.x))
        .setDisplaySize(len + 30 * q0.k, 30 * q0.k);
    }

    dynG = s.add.graphics().setLighting(true);

    for (const side of [0, 1] as const) {
      const img = s.add.image(-100, -100, 'flipper');
      img.setOrigin(FLIPPER.artOriginX, FLIPPER.artOriginY);
      if (side === 1) img.setFlipY(true);
      flipperSprites.push(img);
    }

    dynGlowG = s.add.graphics();
    plungerSpring = s.add.image(-100, -100, 'plunger-spring');
    plungerKnob = s.add.image(-100, -100, 'plunger-knob');
    const ballSkin = SKINS.find(
      (k) => k.id === localStorage.getItem('skin.ball') && k.kind === 'ball'
    );
    ballSprite = s.add
      .image(-100, -100, 'ball')
      .setDisplaySize(BALL.radiusPx * 2 + 2, BALL.radiusPx * 2 + 2)
      .setTint(ballSkin?.ballTint ?? 0xffffff);

    const paintTop = PAINT_CY - PAINT_H / 2;
    const sx = GAME_W / 941;
    const sy = PAINT_H / 1672;
    s.add
      .image(50 * sx, paintTop + 680 * sy, 'over-l')
      .setOrigin(0, 0)
      .setDisplaySize(260 * sx, 460 * sy);
    s.add
      .image(615 * sx, paintTop + 180 * sy, 'over-r')
      .setOrigin(0, 0)
      .setDisplaySize(185 * sx, 480 * sy);

    buildHud();
    setupInput();
    refreshHud();
    connectTicker();

    s.cameras.main.filters.internal.addVignette(0.5, 0.55, 1.1, 0.14);
  },

  update(this: Phaser.Scene, _time: number, deltaMs: number): void {
    handleEvents(gc.step(Math.min(deltaMs, 50)));
    drawDynamic(deltaMs);
  },
};

function buildHud(): void {
  const ink = Phaser.Display.Color.IntegerToColor(pal.wallsDim).rgba;

  scoreText = label(s, GAME_W / 2, 16, '0', 46, {
    origin: [0.5, 0],
    stroke: [ink, 9],
  });
  marqueeText = label(s, GAME_W / 2, 96, '', 18, {
    color: '#b8860b',
    origin: [0.5, 0],
  });
  marqueeText.enableFilters();
  marqueeText.filters?.internal.addGlow(0xffd700, 2, 0);
  tickerText = label(s, GAME_W / 2, 70, '', 16, {
    color: '#c2570f',
    origin: 0.5,
  }).setAlpha(0);

  homeBtn = label(s, GAME_W / 2, 1000, '', 22, {
    origin: 0.5,
    stroke: ['#2e2450', 7],
  })
    .setInteractive({ useHandCursor: true })
    .on('pointerup', () => {
      if (gc.phase === 'gameover') s.scene.start('Home');
    });
  bragBtn = label(s, GAME_W / 2, 940, '', 24, {
    origin: 0.5,
    stroke: ['#1c7a44', 8],
  })
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => void postChallenge());
  spotBtn = label(s, GAME_W / 2, 122, '', 15, {
    color: '#0d7a9c',
    origin: [0.5, 0],
  })
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => void pickSpotlight());

  promptText = label(s, GAME_W / 2, 840, '', 28, {
    origin: 0.5,
    stroke: [ink, 8],
  }).setAlign('center');
  boardText = s.add
    .text(GAME_W / 2, 520, '', {
      fontFamily: 'Courier New, monospace',
      fontSize: '20px',
      color: pal.subtext,
      align: 'center',
    })
    .setOrigin(0.5, 0);

  const chipY = 44;
  s.add.nineslice(52, chipY, 'navbar-pill', undefined, 72, 56, 36, 36);
  label(s, 52, chipY - 1, '←', 28, {
    origin: 0.5,
    stroke: ['#1a1433', 4],
  });
  hit(s, 52, chipY, 72, 56, () => {
    if (gc.phase === 'play') openPause();
    else s.scene.start('Home');
  });

  const gearX = GAME_W - 68;
  s.add.nineslice(gearX, chipY, 'navbar-pill', undefined, 72, 56, 36, 36);
  s.add.image(gearX, chipY, 'icon-gear').setScale(0.18);
  hit(s, gearX, chipY, 72, 56, openPause, 'pointerdown');
}

function isChamp(): boolean {
  return Boolean(
    serverInit?.marquee &&
    serverInit.username &&
    serverInit.marquee.username === serverInit.username
  );
}

async function pickSpotlight(): Promise<void> {
  if (!isChamp()) return;
  const res = await showForm({
    title: 'Marquee Spotlight',
    description:
      'You own the marquee today. Pick a community to shine the spotlight on.',
    acceptLabel: 'Shine',
    fields: [
      {
        type: 'string',
        name: 'subreddit',
        label: 'Subreddit (without r/)',
        required: true,
      },
    ],
  });
  if (res.action !== 'SUBMITTED') return;
  const name = String(res.values.subreddit ?? '')
    .replace(/^r\//i, '')
    .trim();
  if (await postSpotlight(name)) {
    showToast(`Spotlight set: r/${name}`);
    if (serverInit?.marquee)
      serverInit.marquee.spotlight = { kind: 'subreddit', value: name };
  } else {
    showToast('Could not set spotlight — check the subreddit name');
  }
  refreshHud();
}

async function loadInit(): Promise<void> {
  [serverInit, meta] = await Promise.all([fetchInit(), fetchMeta()]);
  refreshHud();
}

function connectTicker(): void {
  connectRealtime<TickerMsg>({
    channel: 'scores',
    onMessage: (msg) => {
      if (devvitContext.userId && msg.t2 === devvitContext.userId) return;
      const rank = msg.rank ? ` · #${msg.rank} today` : '';
      showTicker(
        `u/${msg.username} scored ${msg.score.toLocaleString('en-US')}${rank}`
      );
    },
  });
}

function showTicker(line: string): void {
  tickerText.setText(line).setAlpha(1);
  s.tweens.killTweensOf(tickerText);
  s.tweens.add({ targets: tickerText, alpha: 0, delay: 3200, duration: 700 });
}

async function postChallenge(): Promise<void> {
  if (bragged || !lastResult?.accepted) return;
  const res = await postBrag();
  if (res === 'ok') {
    bragged = true;
    showToast('Challenge posted.');
  } else if (res === 'already') {
    bragged = true;
    showToast('You already posted a challenge today');
  } else {
    showToast('Could not post challenge');
  }
  refreshHud();
}

async function submitFinalScore(): Promise<void> {
  lastResult = await postScore({
    score: gc.score,
    durationMs: gc.elapsedMs,
    stats: gc.stats,
    reachedMult: gc.maxMult,
    mode,
  });
  if (lastResult?.meta) meta = lastResult.meta;
  if (lastResult?.coinsEarned) {
    showTicker(
      `+${lastResult.coinsEarned} COINS${lastResult.setCompleted ? ' · SET CLEARED' : ''}`
    );
  }
  if (isNewBest()) {
    if (serverInit) serverInit.myBest = gc.score;
    celebrate();
  }
  refreshHud();
}

function isNewBest(): boolean {
  return (
    mode === 'daily' &&
    gc.score > 0 &&
    lastResult?.accepted === true &&
    gc.score > (serverInit?.myBest ?? 0)
  );
}

function celebrate(): void {
  celebrating = true;
  const c = s.add.container(0, 0).setDepth(1000).setAlpha(0);

  const bg = s.add.graphics();
  bg.fillGradientStyle(0xffc93c, 0xffc93c, 0xff9d1f, 0xff9d1f, 1);
  bg.fillRect(0, 0, GAME_W, GAME_H);
  c.add(bg);

  const rays = s.add.graphics().setPosition(GAME_W / 2, 560);
  for (let i = 0; i < 12; i++) {
    rays.fillStyle(0xffffff, 0.13);
    rays.slice(
      0,
      0,
      1700,
      (i / 12) * Math.PI * 2,
      (i / 12) * Math.PI * 2 + Math.PI / 12
    );
    rays.fillPath();
  }
  c.add(rays);
  s.tweens.add({ targets: rays, angle: 360, duration: 26000, repeat: -1 });

  c.add(
    label(s, GAME_W / 2, 300, 'NEW HIGH SCORE!', 44, {
      color: '#2e2450',
      origin: 0.5,
    })
  );
  const score = label(
    s,
    GAME_W / 2,
    400,
    gc.score.toLocaleString('en-US'),
    84,
    {
      origin: 0.5,
      stroke: ['#2e2450', 12],
    }
  ).setScale(0.2);
  c.add(score);
  s.tweens.add({
    targets: score,
    scale: 1,
    duration: 450,
    ease: 'Back.easeOut',
  });

  const sparks = s.add.particles(GAME_W / 2, 480, 'spark-particle', {
    speed: { min: 120, max: 420 },
    lifespan: { min: 500, max: 1100 },
    scale: { start: 0.125, end: 0 },
    tint: [0xffffff, 0xffd21f],
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  });
  c.add(sparks);
  sparks.explode(30);

  const cont = label(s, GAME_W / 2, GAME_H - 130, 'TAP TO CONTINUE', 30, {
    origin: 0.5,
    stroke: ['#2e2450', 8],
  });
  c.add(cont);
  s.tweens.add({
    targets: cont,
    alpha: 0.55,
    duration: 600,
    yoyo: true,
    repeat: -1,
  });

  s.tweens.add({ targets: c, alpha: 1, duration: 250 });
  sfx.multiplier();

  const zone = s.add
    .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0xffffff, 0.001)
    .setInteractive();
  c.add(zone);
  zone.once('pointerup', () => {
    celebrating = false;
    s.tweens.add({
      targets: c,
      alpha: 0,
      duration: 200,
      onComplete: () => c.destroy(),
    });
  });
}

function openPause(): void {
  if (s.scene.isPaused() || celebrating) return;
  gc.flip(0, false);
  gc.flip(1, false);
  const data: PauseData = {
    meta,
    onResume: () => s.scene.resume(),
    onQuit: () => {
      s.scene.resume();
      s.scene.start('Home');
    },
  };
  s.scene.pause();
  s.scene.launch('Pause', data);
}

function setupInput(): void {
  s.input.addPointer(2);

  s.input.on('pointerdown', () => {
    sfx.unlock();
    music.start();
    if (celebrating) return;
    if (gc.phase === 'gameover') restartGame();
    else if (gc.phase === 'launch') gc.beginCharge();
    else applyFlipPointers();
  });
  s.input.on('pointerup', () => {
    if (celebrating) return;
    if (gc.phase === 'launch') releasePlunger();
    else applyFlipPointers();
  });

  const kb = s.input.keyboard;
  if (kb) {
    kb.on('keydown-LEFT', () => {
      sfx.unlock();
      setFlip(0, true);
    });
    kb.on('keyup-LEFT', () => setFlip(0, false));
    kb.on('keydown-RIGHT', () => {
      sfx.unlock();
      setFlip(1, true);
    });
    kb.on('keyup-RIGHT', () => setFlip(1, false));
    kb.on('keydown-SPACE', () => {
      sfx.unlock();
      if (celebrating) return;
      if (gc.phase === 'gameover') restartGame();
      else gc.beginCharge();
    });
    kb.on('keyup-SPACE', releasePlunger);
    kb.on('keydown-P', openPause);
  }
}

function restartGame(): void {
  gc.restart();
  lastResult = null;
  bragged = false;
  refreshHud();
}

function releasePlunger(): void {
  const charge = gc.charge;
  const evts = gc.endCharge();
  if (evts.length) sfx.launch(charge);
  handleEvents(evts);
}

function setFlip(side: 0 | 1, pressed: boolean): void {
  if (pressed && !flipWasPressed[side]) sfx.flip();
  flipWasPressed[side] = pressed;
  gc.flip(side, pressed);
}

function applyFlipPointers(): void {
  let left = false;
  let right = false;
  for (const ptr of s.input.manager.pointers) {
    if (!ptr.isDown) continue;
    if (ptr.worldX < GAME_W / 2) left = true;
    else right = true;
  }
  setFlip(0, left);
  setFlip(1, right);
}

function popScore(tx: number, ty: number, value: number, color: string): void {
  const p = project(tx, ty);
  const t = label(s, p.x, p.y, `+${value}`, 24, {
    origin: 0.5,
    stroke: [color, 7],
  });
  s.tweens.add({
    targets: t,
    y: p.y - 56,
    alpha: 0,
    duration: 600,
    ease: 'Cubic.easeOut',
    onComplete: () => t.destroy(),
  });
}

function handleEvents(events: GameEvent[]): void {
  const now = gc.elapsedMs;
  for (const e of events) {
    switch (e.type) {
      case 'bumper': {
        if (now - lastBumperAt > 2000) bumperStreak = 0;
        lastBumperAt = now;
        bumperStreak++;
        const idx = BUMPERS.findIndex((b) => b.x === e.x && b.y === e.y);
        const light = bumperLights[idx];
        if (light) {
          light.intensity = 2.0;
          s.tweens.add({ targets: light, intensity: 0, duration: 340 });
        }
        popScore(e.x, e.y - 44, e.value, '#d63b3f');
        s.cameras.main.shake(60, 0.0035);
        sfx.bumper(bumperStreak);
        break;
      }
      case 'sling': {
        popScore(e.x, e.y - 36, e.value, '#1670c9');
        sfx.sling();
        break;
      }
      case 'lamp': {
        popScore(e.x, e.y + 40, e.value, '#c2570f');
        sfx.rollover();
        break;
      }
      case 'skill': {
        popScore(560, 140, e.value, '#e8a800');
        showTicker('SKILL SHOT!');
        sfx.multiplier();
        s.cameras.main.flash(140, 60, 45, 20);
        break;
      }
      case 'extraLit': {
        showTicker('EXTRA BALL LIT — SHOOT THE LEFT HOLE');
        sfx.multiplier();
        break;
      }
      case 'extraBall': {
        showTicker('EXTRA BALL!');
        sfx.multiplier();
        s.cameras.main.flash(160, 20, 90, 40);
        break;
      }
      case 'x2': {
        showTicker('DOUBLE SCORING — 20 SECONDS');
        sfx.multiplier();
        break;
      }
      case 'bonus': {
        popScore(e.x, e.y - 30, e.value, '#8a4ddb');
        sfx.sling();
        break;
      }
      case 'mystery': {
        if (e.value) popScore(e.x, e.y - 30, e.value, '#d63b3f');
        showTicker(`MYSTERY: ${e.label}`);
        sfx.multiplier();
        break;
      }
      case 'lockLit': {
        showTicker('LOCK LIT — SHOOT THE TUBE');
        sfx.multiplier();
        break;
      }
      case 'lockIn':
        if (e.lit) showTicker('BALL LOCKED!');
        sfx.drain();
        break;
      case 'lockOut': {
        popScore(TUBE.exit.x + 50, TUBE.exit.y, e.value, '#8a4ddb');
        sfx.launch(0.6);
        break;
      }
      case 'multiplier': {
        sfx.multiplier();
        s.cameras.main.flash(140, 40, 30, 90);
        s.tweens.add({
          targets: s.cameras.main,
          zoom: 1.035,
          duration: 90,
          yoyo: true,
          ease: 'Sine.easeInOut',
        });
        break;
      }
      case 'saucerIn':
        sfx.drain();
        break;
      case 'saucerOut': {
        popScore(e.x + 40, e.y, e.value, '#c2570f');
        sfx.launch(0.6);
        break;
      }
      case 'spin': {
        popScore(e.x + 44, e.y - 20, e.value, '#1670c9');
        showTicker(`SPINNER x${e.spins}`);
        sfx.rollover();
        break;
      }
      case 'drain':
        s.cameras.main.shake(150, 0.005);
        sfx.drain();
        break;
      case 'gameover':
        sfx.gameover();
        void submitFinalScore();
        break;
    }
  }
  if (events.length) refreshHud();
}

function refreshHud(): void {
  scoreText.setText(gc.score.toLocaleString('en-US'));

  if (gc.phase === 'launch') {
    promptText.setText('HOLD TO CHARGE\nRELEASE TO LAUNCH');
  } else if (gc.phase === 'gameover') {
    const lines = [`GAME OVER — ${gc.score.toLocaleString('en-US')}`];
    const r = lastResult;
    if (mode === 'free') {
      if (r?.coinsEarned) lines.push(`+${r.coinsEarned} COINS BANKED`);
    } else if (r?.accepted) {
      if (r.beatMarquee) lines.push('YOU BEAT THE MARQUEE SCORE');
      if (r.rank) lines.push(`TODAY'S RANK: #${r.rank}`);
    } else if (serverInit && !serverInit.loggedIn) {
      lines.push('LOG IN TO ENTER THE BOARD');
    }
    lines.push('TAP TO PLAY AGAIN');
    promptText.setText(lines.join('\n'));
  } else {
    promptText.setText('');
  }

  const m = serverInit?.marquee;
  if (m) {
    const spot =
      m.spotlight?.kind === 'subreddit' ? ` · shining on r/${m.spotlight.value}` : '';
    marqueeText.setText(
      `MARQUEE: u/${m.username} · ${m.score.toLocaleString('en-US')}${spot}`
    );
  } else if (serverInit) {
    marqueeText.setText('MARQUEE OPEN — TOP TODAY’S BOARD TO OWN IT');
  }
  spotBtn.setText(isChamp() ? '[ SET YOUR SPOTLIGHT ]' : '');

  bragBtn.setText(
    gc.phase === 'gameover' && lastResult?.accepted && !bragged
      ? '[ POST CHALLENGE ]'
      : ''
  );
  homeBtn.setText(gc.phase === 'gameover' ? '[ HOME ]' : '');

  if (gc.phase === 'gameover') {
    const top = lastResult?.top ?? serverInit?.top ?? [];
    const rows = top
      .slice(0, 5)
      .map(
        (e) => `#${e.rank}  u/${e.username}  ${e.score.toLocaleString('en-US')}`
      );
    boardText.setText(rows.length ? ['— TODAY —', ...rows].join('\n') : '');
  } else {
    boardText.setText('');
  }
}

function drawDynamic(deltaMs: number): void {
  const g = dynG;
  const gl = dynGlowG;
  g.clear();
  gl.clear();

  const pull = gc.phase === 'launch' ? 20 * gc.charge : 0;
  {
    const seat = project(PLUNGER.ballRestPx.x, PLUNGER.floorTopY + 6 + pull);
    const base = project(PLUNGER.ballRestPx.x, 1348);
    const springTop = seat.y + 6 * seat.k;
    plungerSpring
      .setPosition(seat.x, (springTop + base.y) / 2)
      .setDisplaySize(42 * seat.k, base.y - springTop);
    plungerKnob
      .setPosition(seat.x, seat.y)
      .setDisplaySize(38 * seat.k, 38 * seat.k);
  }

  if (gc.phase === 'launch') {
    const base = project(720, 1180);
    const h = 200 * gc.charge;
    gl.fillStyle(0xff5544, 0.95);
    gl.fillRect(base.x + 8, base.y - h, 14, h);
    gl.lineStyle(2, pal.walls, 0.8);
    gl.strokeRect(base.x + 8, base.y - 200, 14, 200);
  }

  for (const side of [0, 1] as const) {
    const f = gc.world.flippers[side];
    const angle = gc.world.flipperAngle(side);
    const reach = FLIPPER.lengthPx + FLIPPER.artTipPad;
    const tipX = f.pivotPx.x + f.dir * reach * Math.cos(angle);
    const tipY = f.pivotPx.y - f.dir * reach * Math.sin(angle);
    const q0 = project(f.pivotPx.x, f.pivotPx.y);
    const q1 = project(tipX, tipY);
    const spr = flipperSprites[side]!;
    const dist = Math.hypot(q1.x - q0.x, q1.y - q0.y);
    const buttS = FLIPPER.artButtR * q0.k;
    const scale = (dist + buttS) / 887;
    const shift = buttS - FLIPPER.artOriginX * 1024 * scale;
    const ux = (q1.x - q0.x) / dist;
    const uy = (q1.y - q0.y) / dist;
    spr.setPosition(q0.x - ux * shift, q0.y - uy * shift);
    spr.setRotation(Math.atan2(uy, ux));
    spr.setScale(scale, scale * FLIPPER.artScaleY);
  }

  const transit = gc.transit();
  const ball = gc.world.ball();
  const shown = transit ?? {
    x: ball.x,
    y: ball.y + pull,
    visible: !gc.ballUnderground(),
  };
  const bp = project(shown.x, shown.y);
  ballSprite.setVisible(shown.visible);

  if (!transit && gc.phase === 'play' && ball.speed > 7) {
    const dx = ball.vx;
    const dy = -ball.vy;
    const mag = Math.hypot(dx, dy) || 1;
    const ux = dx / mag;
    const uy = dy / mag;
    const len = Math.min(110, ball.speed * 3) * bp.k;
    const r = BALL.radiusPx * bp.k;
    const steps: [number, number, number][] = [
      [1.0, 0.9, 0.4],
      [0.62, 0.6, 0.24],
      [0.32, 0.34, 0.12],
    ];
    for (const [frac, wf, alpha] of steps) {
      gl.lineStyle(r * 2 * wf, 0xffd21f, alpha);
      gl.lineBetween(
        bp.x - ux * len * (1 - frac) * 0.4,
        bp.y - uy * len * (1 - frac) * 0.4,
        bp.x - ux * len * frac,
        bp.y - uy * len * frac
      );
    }
  }
  if (shown.visible) {
    g.fillStyle(0x000000, 0.4);
    g.fillEllipse(
      bp.x + 3,
      bp.y + 7,
      BALL.radiusPx * 2 * bp.k,
      BALL.radiusPx * 1.1 * bp.k
    );
  }
  ballSprite.setPosition(bp.x, bp.y);
  if (!transit)
    ballSprite.rotation +=
      (ball.vx / (BALL.radiusPx / SCALE)) * (deltaMs / 1000);
  const sinking = gc.activeHole >= 0;
  const sinkT = sinking
    ? Math.max(0.35, (gc.holeHoldUntil - gc.elapsedMs) / 650)
    : 1;
  const ballDia = (BALL.radiusPx * 2 + 2) * bp.k * sinkT;
  ballSprite.setDisplaySize(ballDia, ballDia);
  ballSprite.setAlpha(sinking ? 0.55 + 0.45 * sinkT : 1);
  ballLight.setPosition(bp.x, bp.y);

  const pulse = 0.6 + 0.4 * Math.sin(gc.elapsedMs / 220);
  for (let i = 0; i < ROLLOVERS.length; i++) {
    if (!gc.lit[i]) continue;
    const r = ROLLOVERS[i]!;
    const p = project(r.x, r.y);
    gl.fillStyle(0xffd21f, 0.4);
    gl.fillEllipse(p.x, p.y, 34 * p.k, 30 * p.k);
  }
  if (gc.extraLit) {
    const h = HOLES[EXTRA_HOLE]!;
    const p = project(h.x, h.y);
    gl.lineStyle(4, 0x2ec27e, 0.5 + 0.4 * pulse);
    gl.strokeEllipse(p.x, p.y, 78 * p.k, 70 * p.k);
  }
  if (gc.lockLit) {
    const p = project(TUBE.exit.x, TUBE.exit.y - 40);
    gl.lineStyle(4, 0xb26df2, 0.5 + 0.4 * pulse);
    gl.strokeEllipse(p.x, p.y, 70 * p.k, 62 * p.k);
  }
  if (gc.elapsedMs < gc.x2Until) {
    const m = MINI_TARGETS[1]!;
    const p = project(m.x, m.y);
    gl.lineStyle(3, 0x9ef01a, 0.4 + 0.5 * pulse);
    gl.strokeEllipse(p.x, p.y, 64 * p.k, 58 * p.k);
  }
}
