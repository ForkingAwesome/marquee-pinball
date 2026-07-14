import * as Phaser from 'phaser';
import {
  GAME_W,
  BALL,
  BUMPERS,
  FLIPPER,
  LANE,
  ROLLOVERS,
  SLINGS,
  buildWalls,
} from './constants';
import { GameController, type GameEvent, type GameMode } from './GameController';
import { mapById } from '../../shared/maps';
import { getDailyConfig, utcDateKey } from '../../shared/daily';
import { fetchInit, fetchMeta, postBrag, postScore, postSpotlight } from '../net';
import { connectRealtime, context as devvitContext, showForm, showToast } from '@devvit/web/client';
import type { InitResponse, ScoreResponse, TickerMsg } from '../../shared/api';
import { palette, type Palette } from './palette';
import { SKINS, type MetaState } from '../../shared/meta';
import type { PauseData } from './PauseScene';
import { Sfx } from './audio';
import { project, projectPts, circlePts, type Projected } from './projection';

type BumperPulse = { t: number };

function lighten(color: number, f: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * f));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * f));
  const b = Math.min(255, Math.round((color & 0xff) * f));
  return (r << 16) | (g << 8) | b;
}

const DMD_H = 176; // backglass panel height (screen space)

export class TableScene extends Phaser.Scene {
  private gc!: GameController;
  private pal!: Palette;
  private sfx = new Sfx();

  private cabinetG!: Phaser.GameObjects.Graphics;
  private fieldG!: Phaser.GameObjects.Graphics;
  private fieldGlowG!: Phaser.GameObjects.Graphics;
  private dynG!: Phaser.GameObjects.Graphics;
  private dynGlowG!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private infoText!: Phaser.GameObjects.Text;
  private promptText!: Phaser.GameObjects.Text;
  private marqueeText!: Phaser.GameObjects.Text;
  private boardText!: Phaser.GameObjects.Text;
  private muteBtn!: Phaser.GameObjects.Text;
  private spotBtn!: Phaser.GameObjects.Text;
  private bragBtn!: Phaser.GameObjects.Text;
  private tickerText!: Phaser.GameObjects.Text;
  private bragged = false;

  private ballSprite!: Phaser.GameObjects.Image;
  private deckArt: Phaser.GameObjects.TileSprite | null = null;
  private bumperSprites: Phaser.GameObjects.Image[] = [];
  private rolloverSprites: Phaser.GameObjects.Image[] = [];
  private flipperSprites: Phaser.GameObjects.Image[] = [];
  private useArt = { ball: false, bumper: false, flipper: false, sling: false, rollover: false };
  private ballGlow!: Phaser.GameObjects.Image;
  private burst!: Phaser.GameObjects.Particles.ParticleEmitter;
  private trail!: Phaser.GameObjects.Particles.ParticleEmitter;

  private ballLight!: Phaser.GameObjects.Light;
  private bumperLights: Phaser.GameObjects.Light[] = [];

  private init: InitResponse | null = null;
  private lastResult: ScoreResponse | null = null;
  private meta: MetaState | null = null;
  private coinText!: Phaser.GameObjects.Text;
  private pauseBtn!: Phaser.GameObjects.Text;
  private homeBtn!: Phaser.GameObjects.Text;
  private pulses = new Map<number, BumperPulse>();
  private flipWasPressed = [false, false];
  private bumperStreak = 0;
  private lastBumperAt = 0;

  private mode: GameMode = 'daily';
  private mapId: string | null = null;
  private deckTint = 0xffffff;

  constructor() {
    super('Table');
  }

  create(data?: { mode?: GameMode; mapId?: string }): void {
    this.mode = data?.mode ?? 'daily';
    this.mapId = data?.mapId ?? null;
    const daily = getDailyConfig(utcDateKey(new Date()));
    const skinPal = SKINS.find(
      (k) => k.id === localStorage.getItem('skin.selected') && k.kind === 'palette'
    );
    if (this.mode === 'free') {
      const map = mapById(this.mapId);
      this.pal = palette(map.paletteIndex);
      this.deckTint = map.deckTint;
      this.gc = new GameController(daily, { mode: 'free', tuning: map.physics });
    } else {
      this.pal = palette(skinPal?.paletteIndex ?? daily.paletteIndex);
      this.gc = new GameController(daily);
    }
    void this.loadInit();

    this.cameras.main.setBackgroundColor(this.pal.wallsDim);
    this.makeTextures();

    // Light2D: dim ambient room, pools of light on the playfield.
    this.lights.enable();
    this.lights.setAmbientColor(0xffffff);
    this.ballLight = this.lights.addLight(360, 900, 340, 0xffffff, 0.45);
    for (const b of BUMPERS) {
      const p = project(b.x, b.y);
      this.bumperLights.push(this.lights.addLight(p.x, p.y, 240, this.pal.bumperRing, 0));
    }
    const sl = project(180, 1000);
    const sr = project(540, 1000);
    this.lights.addLight(sl.x, sl.y, 320, 0xfff2cc, 0.3);
    this.lights.addLight(sr.x, sr.y, 320, 0xfff2cc, 0.3);

    this.cabinetG = this.add.graphics();
    // Wooden boardwalk deck (art asset) under the field art, masked to the
    // projected playfield shape and lit by the lamp pools.
    if (this.textures.exists('deck-tile')) {
      const deckPts = projectPts([
        [12, -20],
        [708, -20],
        [708, 1310],
        [12, 1310],
      ]);
      const ts = this.add
        .tileSprite(GAME_W / 2, 715, GAME_W, 1150, 'deck-tile')
        .setTileScale(0.4)
        .setTint(this.deckTint)
        .setLighting(true);
      const maskG = this.make.graphics({ x: 0, y: 0 }, false);
      maskG.fillStyle(0xffffff, 1);
      maskG.beginPath();
      maskG.moveTo(deckPts[0]!.x, deckPts[0]!.y);
      for (let i = 1; i < deckPts.length; i++) maskG.lineTo(deckPts[i]!.x, deckPts[i]!.y);
      maskG.closePath();
      maskG.fillPath();
      ts.setMask(maskG.createGeometryMask());
      this.deckArt = ts;
    }
    this.fieldG = this.add.graphics().setLighting(true);
    this.fieldGlowG = this.add.graphics(); // emissive: neon cores, lamps, paint
    this.drawCabinet();
    this.drawField();

    const sparkKey = this.textures.exists('spark-art') ? 'spark-art' : 'spark';
    this.trail = this.add.particles(0, 0, sparkKey, {
      speed: 8,
      lifespan: 240,
      scale: { start: 0.4, end: 0 },
      alpha: { start: 0.45, end: 0 },
      frequency: 24,
      blendMode: Phaser.BlendModes.ADD,
      tint: this.pal.walls,
      emitting: false,
    });
    this.burst = this.add.particles(0, 0, sparkKey, {
      speed: { min: 50, max: 300 },
      lifespan: { min: 180, max: 460 },
      scale: { start: 0.8, end: 0 },
      blendMode: Phaser.BlendModes.ADD,
      emitting: false,
    });

    this.dynG = this.add.graphics().setLighting(true);

    // Art-sprite elements (created once; positions are static under projection).
    if (this.useArt.bumper) {
      for (const b of BUMPERS) {
        const c = project(b.x, b.y);
        const img = this.add.image(c.x, c.y - 6 * c.k, 'bumper', 0);
        img.setDisplaySize(b.r * 2.6 * c.k, b.r * 2.6 * c.k);
        this.bumperSprites.push(img);
      }
    }
    if (this.useArt.sling) {
      for (let i = 0; i < SLINGS.length; i++) {
        const sl = SLINGS[i]!;
        const xs = sl.pts.map((q) => q[0]);
        const ys = sl.pts.map((q) => q[1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
        const c = project(cx, cy);
        const wPx = (Math.max(...xs) - Math.min(...xs)) * 1.15 * c.k;
        const hPx = (Math.max(...ys) - Math.min(...ys)) * 1.1 * c.k;
        const img = this.add.image(c.x, c.y, 'sling');
        img.setDisplaySize(wPx, hPx);
        if (i === 0) img.setFlipX(true);
      }
    }
    if (this.useArt.rollover) {
      for (const r of ROLLOVERS) {
        const c = project(r.x, r.y);
        const img = this.add.image(c.x, c.y, 'rollover', 0);
        img.setDisplaySize(r.r * 2.7 * c.k, r.r * 2.7 * c.k);
        this.rolloverSprites.push(img);
      }
    }
    if (this.textures.exists('launcher')) {
      const c = project(664, 1055);
      this.add.image(c.x, c.y, 'launcher').setDisplaySize(52 * c.k, 104 * c.k);
    }
    if (this.useArt.flipper) {
      for (const side of [0, 1] as const) {
        const img = this.add.image(-100, -100, 'flipper');
        img.setOrigin(160 / 1024, 0.5);
        if (side === 1) img.setFlipY(true);
        this.flipperSprites.push(img);
      }
    }

    this.dynGlowG = this.add.graphics(); // emissive dynamic layer
    for (const lamp of [sl, sr]) {
      this.add
        .image(lamp.x, lamp.y, 'spark')
        .setScale(10)
        .setAlpha(0.05)
        .setTint(0xffe9b0)
        .setBlendMode(Phaser.BlendModes.ADD);
    }
    this.ballGlow = this.add
      .image(-100, -100, 'spark')
      .setScale(6)
      .setAlpha(0.08)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.ballSprite = this.add.image(-100, -100, this.useArt.ball ? 'ball' : 'orb');
    if (this.useArt.ball) this.ballSprite.setDisplaySize(BALL.radiusPx * 2 + 2, BALL.radiusPx * 2 + 2);

    this.buildHud(daily.tableNo);
    this.setupInput();
    this.refreshHud();
    this.connectTicker();

    this.cameras.main.filters.internal.addVignette(0.5, 0.55, 1.1, 0.14);
  }

  private makeTextures(): void {
    this.useArt = {
      ball: this.textures.exists('ball'),
      bumper: this.textures.exists('bumper'),
      flipper: this.textures.exists('flipper'),
      sling: this.textures.exists('sling'),
      rollover: this.textures.exists('rollover'),
    };
    const spark = this.make.graphics({ x: 0, y: 0 }, false);
    for (let i = 8; i >= 1; i--) {
      spark.fillStyle(0xffffff, i / 24);
      spark.fillCircle(16, 16, (i / 8) * 15);
    }
    spark.fillStyle(0xffffff, 1);
    spark.fillCircle(16, 16, 4);
    spark.generateTexture('spark', 32, 32);
    spark.destroy();

    const r = BALL.radiusPx;
    const orb = this.make.graphics({ x: 0, y: 0 }, false);
    orb.fillStyle(this.pal.ball, 1);
    orb.fillCircle(r + 1, r + 1, r);
    orb.fillStyle(0xffffff, 0.9);
    orb.fillCircle(r + 1 - r * 0.35, r + 1 - r * 0.4, r * 0.28);
    orb.fillStyle(0xffffff, 0.25);
    orb.fillCircle(r + 1 - r * 0.1, r + 1 - r * 0.15, r * 0.55);
    orb.fillStyle(0x000000, 0.22);
    orb.fillCircle(r + 1 + r * 0.32, r + 1 + r * 0.38, r * 0.4);
    orb.generateTexture('orb', r * 2 + 2, r * 2 + 2);
    orb.destroy();
  }

  // ---------- static rendering ----------

  private strokeProjected(g: Phaser.GameObjects.Graphics, pts: Projected[], close: boolean): void {
    g.beginPath();
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x, pts[i]!.y);
    if (close) g.closePath();
    g.strokePath();
  }

  private fillProjected(g: Phaser.GameObjects.Graphics, pts: Projected[]): void {
    g.beginPath();
    g.moveTo(pts[0]!.x, pts[0]!.y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i]!.x, pts[i]!.y);
    g.closePath();
    g.fillPath();
  }

  private drawCabinet(): void {
    const g = this.cabinetG;
    g.clear();

    // Room behind everything is the camera bg. Cabinet body: trapezoid around
    // the playfield with side rails.
    const tl = project(-30, -40);
    const tr = project(750, -40);
    const bl = project(-30, 1340);
    const br = project(750, 1340);

    g.fillStyle(lighten(this.pal.wallsDim, 1.5), 1);
    g.beginPath();
    g.moveTo(tl.x - 26, tl.y - 14);
    g.lineTo(tr.x + 26, tr.y - 14);
    g.lineTo(br.x + 34, br.y + 18);
    g.lineTo(bl.x - 34, bl.y + 18);
    g.closePath();
    g.fillPath();

    // Rail highlights down the sides.
    g.lineStyle(5, lighten(this.pal.wallsDim, 2.2), 1);
    g.lineBetween(tl.x - 12, tl.y - 8, bl.x - 20, bl.y + 10);
    g.lineBetween(tr.x + 12, tr.y - 8, br.x + 20, br.y + 10);

    if (this.textures.exists('scoreboard')) {
      this.add
        .image(GAME_W / 2, DMD_H / 2 + 2, 'scoreboard')
        .setDisplaySize(GAME_W - 24, DMD_H - 14);
      return;
    }
    // Scoreboard card: bright rounded panel with chunky ink outline.
    g.fillStyle(0x000000, 0.25);
    g.fillRoundedRect(18, 14, GAME_W - 36, DMD_H - 18, 18);
    g.fillStyle(0xfff6e6, 1);
    g.fillRoundedRect(14, 8, GAME_W - 28, DMD_H - 20, 18);
    g.lineStyle(5, this.pal.wallsDim, 1);
    g.strokeRoundedRect(14, 8, GAME_W - 28, DMD_H - 20, 18);
    g.fillStyle(this.pal.walls, 0.18);
    g.fillRoundedRect(14, 8, GAME_W - 28, 26, { tl: 18, tr: 18, bl: 0, br: 0 });
  }

  private drawField(): void {
    const g = this.fieldG;
    g.clear();

    // Playfield deck.
    const deck = projectPts([
      [12, -20],
      [708, -20],
      [708, 1310],
      [12, 1310],
    ]);
    if (!this.deckArt) {
      g.fillStyle(this.pal.bg, 1);
      this.fillProjected(g, deck);
    }
    // Depth shading: darker far field, brighter apron.
    g.fillStyle(0x000000, 0.07);
    this.fillProjected(g, projectPts([[12, -20], [708, -20], [708, 380], [12, 380]]));
    g.fillStyle(0xffffff, 0.12);
    this.fillProjected(g, projectPts([[12, 900], [708, 900], [708, 1310], [12, 1310]]));

    const glow = this.fieldGlowG;
    glow.clear();

    // Painted art (emissive ink).
    glow.lineStyle(2, this.pal.accent, 0.4);
    for (const b of BUMPERS) this.strokeProjected(glow, circlePts(b.x, b.y, b.r + 26), true);
    glow.lineStyle(2, this.pal.walls, 0.3);
    this.strokeProjected(glow, circlePts(360, 560, 190), true);
    for (const r of ROLLOVERS) {
      const lane = projectPts([
        [r.x, r.y - 66],
        [r.x, r.y + 66],
      ]);
      glow.lineStyle(2, this.pal.accent, 0.42);
      this.strokeProjected(glow, lane, false);
    }
    glow.lineStyle(2, this.pal.walls, 0.35);
    this.strokeProjected(glow, projectPts([[330, 1200], [360, 1240], [390, 1200]]), false);

    // Walls: lit body passes (shadow + face)...
    const walls = buildWalls();
    for (const pass of [
      { dx: 0, dy: 7, width: 10, color: 0x000000, alpha: 0.5 },
      { dx: 0, dy: 0, width: 9, color: this.pal.wallsDim, alpha: 1 },
    ]) {
      for (const line of walls) {
        if (line.oneSided) continue;
        const pts = projectPts(line.pts).map((p) => ({ ...p, x: p.x + pass.dx, y: p.y + pass.dy }));
        g.lineStyle(pass.width * (pts[0]!.k + pts[pts.length - 1]!.k) * 0.5, pass.color, pass.alpha);
        this.strokeProjected(g, pts, line.loop);
      }
    }
    // ...then the emissive neon core on the glow layer.
    for (const line of walls) {
      if (line.oneSided) continue;
      const pts = projectPts(line.pts).map((p) => ({ ...p, y: p.y - 2 }));
      glow.lineStyle(3 * (pts[0]!.k + pts[pts.length - 1]!.k) * 0.5, this.pal.walls, 1);
      this.strokeProjected(glow, pts, line.loop);
    }

    // One-way gate: emissive strip.
    for (const line of walls) {
      if (!line.oneSided) continue;
      glow.lineStyle(3, this.pal.accent, 0.55);
      this.strokeProjected(glow, projectPts(line.pts), false);
    }

    // Slingshots: shadow, body, rubber edge.
    for (const s of SLINGS) {
      if (this.useArt.sling) break;
      const pts = projectPts(s.pts);
      g.fillStyle(0x000000, 0.45);
      this.fillProjected(g, pts.map((p) => ({ ...p, y: p.y + 6 })));
      g.fillStyle(this.pal.sling, 1);
      this.fillProjected(g, pts);
      glow.lineStyle(5, this.pal.wallsDim, 1);
      this.strokeProjected(glow, pts, true);
    }

    // Plunger lane bed: subtle brighter strip.
    const lane = projectPts([
      [LANE.innerWallX + 6, 560],
      [700, 560],
      [700, 1105],
      [LANE.innerWallX + 6, 1105],
    ]);
    g.fillStyle(0xffffff, 0.04);
    this.fillProjected(g, lane);
  }

  // ---------- HUD ----------

  private buildHud(tableNo: number): void {
    // DMD-style red score readout in the backglass.
    this.scoreText = this.add
      .text(GAME_W / 2, 24, '0', {
        fontFamily: 'LilitaOne',
        fontSize: '52px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0)
      .setStroke(Phaser.Display.Color.IntegerToColor(this.pal.wallsDim).rgba, 10);

    this.infoText = this.add
      .text(GAME_W / 2, 84, `TABLE #${tableNo}`, {
        fontFamily: 'LilitaOne',
        fontSize: '19px',
        color: this.pal.text,
      })
      .setOrigin(0.5, 0);

    this.marqueeText = this.add
      .text(GAME_W / 2, 110, '', {
        fontFamily: 'LilitaOne',
        fontSize: '19px',
        color: '#b8860b',
      })
      .setOrigin(0.5, 0);
    this.marqueeText.enableFilters();
    this.marqueeText.filters?.internal.addGlow(0xffd700, 2, 0);

    this.tickerText = this.add
      .text(GAME_W / 2, DMD_H - 26, '', {
        fontFamily: 'LilitaOne',
        fontSize: '16px',
        color: '#c2570f',
      })
      .setOrigin(0.5, 0.5)
      .setAlpha(0);

    this.homeBtn = this.add
      .text(GAME_W / 2, 1000, '', {
        fontFamily: 'LilitaOne',
        fontSize: '22px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5)
      .setStroke('#2e2450', 7)
      .setInteractive({ useHandCursor: true });
    this.homeBtn.on('pointerup', () => {
      if (this.gc.phase === 'gameover') this.scene.start('Home');
    });

    this.bragBtn = this.add
      .text(GAME_W / 2, 940, '', {
        fontFamily: 'LilitaOne',
        fontSize: '24px',
        color: '#ffffff',
      })
      .setStroke('#1c7a44', 8)
      .setOrigin(0.5, 0.5)
      .setInteractive({ useHandCursor: true });
    this.bragBtn.on('pointerdown', () => void this.postChallenge());

    this.spotBtn = this.add
      .text(GAME_W / 2, 134, '', {
        fontFamily: 'LilitaOne',
        fontSize: '15px',
        color: '#0d7a9c',
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true });
    this.spotBtn.on('pointerdown', () => void this.pickSpotlight());

    this.promptText = this.add
      .text(GAME_W / 2, 840, '', {
        fontFamily: 'LilitaOne',
        fontSize: '28px',
        color: '#ffffff',
        align: 'center',
      })
      .setOrigin(0.5, 0.5)
      .setStroke(Phaser.Display.Color.IntegerToColor(this.pal.wallsDim).rgba, 8);
    this.boardText = this.add
      .text(GAME_W / 2, 520, '', {
        fontFamily: 'Courier New, monospace',
        fontSize: '20px',
        color: this.pal.subtext,
        align: 'center',
      })
      .setOrigin(0.5, 0);
    const backG = this.add.graphics();
    backG.fillStyle(0x1a1433, 0.78);
    backG.fillRoundedRect(14, DMD_H + 2, 54, 44, 22);
    backG.lineStyle(3, 0xffffff, 0.35);
    backG.strokeRoundedRect(14, DMD_H + 2, 54, 44, 22);
    this.add
      .text(41, DMD_H + 23, '←', { fontFamily: 'LilitaOne', fontSize: '28px', color: '#ffffff' })
      .setOrigin(0.5);
    this.add
      .rectangle(41, DMD_H + 24, 54, 44, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .on('pointerup', () => {
        // Mid-run back = pause sheet (protects the run); otherwise straight home.
        if (this.gc.phase === 'play') this.openPause();
        else this.scene.start('Home');
      });

    if (this.textures.exists('ui-icons')) {
      this.add.image(96, DMD_H + 24, 'ui-icons', 0).setDisplaySize(34, 90).setScale(0.13);
    }
    this.coinText = this.add
      .text(116, DMD_H + 10, '', {
        fontFamily: 'LilitaOne',
        fontSize: '22px',
        color: '#e8a800',
      })
      .setStroke('#ffffff', 5);

    this.pauseBtn = this.add
      .text(GAME_W - 60, DMD_H + 6, '⏸', { fontSize: '26px' })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    this.pauseBtn.on('pointerdown', () => this.openPause());

    this.muteBtn = this.add
      .text(GAME_W - 20, DMD_H + 6, '🔊', { fontSize: '24px' })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true });
    this.muteBtn.on('pointerdown', () => {
      const muted = this.sfx.toggleMute();
      this.muteBtn.setText(muted ? '🔇' : '🔊');
    });
  }

  private async pickSpotlight(): Promise<void> {
    if (!this.isChamp()) return;
    const res = await showForm({
      title: 'Marquee Spotlight',
      description: 'You own the marquee today. Pick a community to shine the spotlight on.',
      acceptLabel: 'Shine',
      fields: [
        { type: 'string', name: 'subreddit', label: 'Subreddit (without r/)', required: true },
      ],
    });
    if (res.action !== 'SUBMITTED') return;
    const name = String(res.values.subreddit ?? '')
      .replace(/^r\//i, '')
      .trim();
    const ok = await postSpotlight(name);
    if (ok) {
      showToast(`Spotlight set: r/${name}`);
      if (this.init?.marquee) this.init.marquee.spotlight = { kind: 'subreddit', value: name };
    } else {
      showToast('Could not set spotlight — check the subreddit name');
    }
    this.refreshHud();
  }

  private isChamp(): boolean {
    return Boolean(
      this.init?.marquee && this.init.username && this.init.marquee.username === this.init.username
    );
  }

  private async loadInit(): Promise<void> {
    const [init, meta] = await Promise.all([fetchInit(), fetchMeta()]);
    this.init = init;
    this.meta = meta;
    this.refreshHud();
  }

  // Live ticker: other players' scores land on the DMD in real time.
  private connectTicker(): void {
    try {
      connectRealtime<TickerMsg>({
        channel: 'scores',
        onMessage: (msg) => {
          if (devvitContext.userId && msg.t2 === devvitContext.userId) return;
          const rank = msg.rank ? ` · #${msg.rank} today` : '';
          this.showTicker(`u/${msg.username} just scored ${msg.score.toLocaleString('en-US')}${rank}`);
        },
      });
    } catch {
      // standalone/dev — no realtime
    }
  }

  private showTicker(line: string): void {
    this.tickerText.setText(line).setAlpha(1);
    this.tweens.killTweensOf(this.tickerText);
    this.tweens.add({ targets: this.tickerText, alpha: 0, delay: 3200, duration: 700 });
  }

  private async postChallenge(): Promise<void> {
    if (this.bragged || !this.lastResult?.accepted) return;
    const res = await postBrag();
    if (res === 'ok') {
      this.bragged = true;
      showToast('Challenge posted to the thread 🎯');
    } else if (res === 'already') {
      this.bragged = true;
      showToast('You already posted a challenge today');
    } else {
      showToast('Could not post challenge');
    }
    this.refreshHud();
  }

  private async submitFinalScore(): Promise<void> {
    this.lastResult = await postScore({
      score: this.gc.score,
      durationMs: this.gc.elapsedMs,
      stats: this.gc.stats,
      reachedMult: this.gc.maxMult,
      mode: this.mode,
    });
    if (this.lastResult?.meta) this.meta = this.lastResult.meta;
    if (this.lastResult?.coinsEarned) {
      this.showTicker(`+${this.lastResult.coinsEarned} 🪙${this.lastResult.setCompleted ? ' · MISSION SET CLEARED!' : ''}`);
    }
    this.refreshHud();
  }

  private openPause(): void {
    if (this.scene.isPaused()) return;
    this.gc.flip(0, false);
    this.gc.flip(1, false);
    const data: PauseData = {
      meta: this.meta,
      onResume: () => this.scene.resume(),
      onQuit: () => {
        this.scene.resume();
        this.scene.start('Home');
      },
      onSkinChange: () => {
        this.scene.restart();
      },
    };
    this.scene.pause();
    this.scene.launch('Pause', data);
  }

  // ---------- input ----------

  private setupInput(): void {
    this.input.addPointer(2);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.sfx.unlock();
      if (this.gc.phase === 'gameover') {
        this.gc.restart();
        this.lastResult = null;
        this.bragged = false;
        this.refreshHud();
        return;
      }
      if (this.gc.phase === 'launch') {
        this.gc.beginCharge();
        return;
      }
      this.applyFlipPointers(p);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.gc.phase === 'launch') {
        const charge = this.gc.charge;
        const evts = this.gc.endCharge();
        if (evts.length) this.sfx.launch(charge);
        this.handleEvents(evts);
        return;
      }
      this.applyFlipPointers(p);
    });

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-LEFT', () => {
        this.sfx.unlock();
        this.setFlip(0, true);
      });
      kb.on('keyup-LEFT', () => this.setFlip(0, false));
      kb.on('keydown-RIGHT', () => {
        this.sfx.unlock();
        this.setFlip(1, true);
      });
      kb.on('keyup-RIGHT', () => this.setFlip(1, false));
      kb.on('keydown-SPACE', () => {
        this.sfx.unlock();
        if (this.gc.phase === 'gameover') {
          this.gc.restart();
          this.lastResult = null;
          this.refreshHud();
        } else {
          this.gc.beginCharge();
        }
      });
      kb.on('keyup-SPACE', () => {
        const charge = this.gc.charge;
        const evts = this.gc.endCharge();
        if (evts.length) this.sfx.launch(charge);
        this.handleEvents(evts);
      });
      kb.on('keydown-P', () => this.openPause());
    }
  }

  private setFlip(side: 0 | 1, pressed: boolean): void {
    if (pressed && !this.flipWasPressed[side]) this.sfx.flip();
    this.flipWasPressed[side] = pressed;
    this.gc.flip(side, pressed);
  }

  private applyFlipPointers(_p: Phaser.Input.Pointer): void {
    let left = false;
    let right = false;
    for (const ptr of this.input.manager.pointers) {
      if (!ptr.isDown) continue;
      if (ptr.worldX < GAME_W / 2) left = true;
      else right = true;
    }
    this.setFlip(0, left);
    this.setFlip(1, right);
  }

  // ---------- per-frame ----------

  override update(_time: number, deltaMs: number): void {
    const events = this.gc.step(Math.min(deltaMs, 50));
    this.handleEvents(events);
    this.drawDynamic(deltaMs);
  }

  private popScore(tx: number, ty: number, value: number, color: string): void {
    const p = project(tx, ty);
    const t = this.add
      .text(p.x, p.y, `+${value}`, {
        fontFamily: 'LilitaOne',
        fontSize: '24px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0.5)
      .setStroke(color, 7);
    this.tweens.add({
      targets: t,
      y: p.y - 56,
      alpha: 0,
      duration: 600,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  private handleEvents(events: GameEvent[]): void {
    const now = this.gc.elapsedMs;
    for (const e of events) {
      switch (e.type) {
        case 'bumper': {
          if (now - this.lastBumperAt > 2000) this.bumperStreak = 0;
          this.lastBumperAt = now;
          this.bumperStreak++;
          const idx = BUMPERS.findIndex((b) => b.x === e.x && b.y === e.y);
          this.pulses.set(idx, { t: 1 });
          const light = this.bumperLights[idx];
          if (light) {
            light.intensity = 2.0;
            this.tweens.add({ targets: light, intensity: 0, duration: 340 });
          }
          const p = project(e.x, e.y);
          this.burst.setParticleTint(this.pal.bumperRing);
          this.burst.explode(14, p.x, p.y);
          this.popScore(e.x, e.y - 44, e.value, '#d63b3f');
          this.cameras.main.shake(60, 0.0035);
          this.sfx.bumper(this.bumperStreak);
          break;
        }
        case 'sling': {
          const p = project(e.x, e.y);
          this.burst.setParticleTint(this.pal.walls);
          this.burst.explode(10, p.x, p.y);
          this.popScore(e.x, e.y - 36, e.value, '#1670c9');
          this.sfx.sling();
          break;
        }
        case 'rollover': {
          const p = project(e.x, e.y);
          this.burst.setParticleTint(this.pal.accent);
          this.burst.explode(12, p.x, p.y);
          this.popScore(e.x, e.y + 40, e.value, '#c2570f');
          this.sfx.rollover();
          break;
        }
        case 'multiplier': {
          this.sfx.multiplier();
          this.cameras.main.flash(140, 40, 30, 90);
          this.tweens.add({
            targets: this.cameras.main,
            zoom: 1.035,
            duration: 90,
            yoyo: true,
            ease: 'Sine.easeInOut',
          });
          break;
        }
        case 'drain':
          this.cameras.main.shake(150, 0.005);
          this.sfx.drain();
          break;
        case 'gameover':
          this.sfx.gameover();
          void this.submitFinalScore();
          break;
        default:
          break;
      }
    }
    if (events.length) this.refreshHud();
  }

  private refreshHud(): void {
    this.scoreText.setText(this.gc.score.toLocaleString('en-US'));
    const d = this.gc.daily;
    const gimmick = d ? d.gimmick.name.toUpperCase() : '';
    const balls = '●'.repeat(this.gc.ballsLeft) + '○'.repeat(Math.max(0, 3 - this.gc.ballsLeft));
    this.infoText.setText(
      this.mode === 'free'
        ? `FREE PLAY · ${mapById(this.mapId).name.toUpperCase()} · ${balls} · x${this.gc.multiplier}`
        : `${d ? `TABLE #${d.tableNo}` : ''} · ${gimmick} · ${balls} · x${this.gc.multiplier}`
    );

    if (this.gc.phase === 'launch') {
      this.promptText.setText('HOLD & RELEASE\nTO LAUNCH');
    } else if (this.gc.phase === 'gameover') {
      const lines = [`GAME OVER — ${this.gc.score.toLocaleString('en-US')}`];
      const r = this.lastResult;
      if (this.mode === 'free') {
        if (r?.coinsEarned) lines.push(`+${r.coinsEarned} COINS BANKED`);
      } else if (r?.accepted) {
        if (r.beatMarquee) lines.push('🔥 YOU BEAT THE MARQUEE SCORE!');
        if (r.rank) lines.push(`TODAY'S RANK: #${r.rank}`);
      } else if (this.init && !this.init.loggedIn) {
        lines.push('LOG IN TO ENTER THE BOARD');
      }
      lines.push('TAP TO PLAY AGAIN');
      this.promptText.setText(lines.join('\n'));
    } else {
      this.promptText.setText('');
    }

    const m = this.init?.marquee;
    if (m) {
      const spot =
        m.spotlight && m.spotlight.kind === 'subreddit' ? ` · 🔦 r/${m.spotlight.value}` : '';
      this.marqueeText.setText(`👑 u/${m.username} · ${m.score.toLocaleString('en-US')}${spot}`);
    } else if (this.init) {
      this.marqueeText.setText('👑 MARQUEE UNCLAIMED — TOP THE BOARD TO OWN IT');
    }
    this.spotBtn.setText(this.isChamp() ? '[ 🔦 SET YOUR SPOTLIGHT ]' : '');
    this.coinText.setText(this.meta ? this.meta.coins.toLocaleString('en-US') : '');

    this.bragBtn.setText(
      this.gc.phase === 'gameover' && this.lastResult?.accepted && !this.bragged
        ? '[ 🎯 POST CHALLENGE ]'
        : ''
    );
    this.homeBtn.setText(this.gc.phase === 'gameover' ? '[ ⌂  HOME ]' : '');

    if (this.gc.phase === 'gameover') {
      const top = this.lastResult?.top ?? this.init?.top ?? [];
      const rows = top
        .slice(0, 5)
        .map((e) => `#${e.rank}  u/${e.username}  ${e.score.toLocaleString('en-US')}`);
      this.boardText.setText(rows.length ? ['— TODAY —', ...rows].join('\n') : '');
    } else {
      this.boardText.setText('');
    }
  }

  private drawDynamic(deltaMs: number): void {
    const g = this.dynG;
    const gl = this.dynGlowG;
    g.clear();
    gl.clear();

    // Bumpers: skirt shadow, body, dome, cap — all projected ellipses.
    for (let i = 0; i < BUMPERS.length; i++) {
      if (this.useArt.bumper) {
        const b0 = BUMPERS[i]!;
        const c0 = project(b0.x, b0.y);
        const pulse0 = this.pulses.get(i);
        const k0 = pulse0 ? Math.max(0, pulse0.t) : 0;
        const spr = this.bumperSprites[i];
        if (spr) {
          spr.setFrame(k0 > 0.15 ? 1 : 0);
          const sz = b0.r * 2.6 * c0.k * (1 + 0.12 * k0);
          spr.setDisplaySize(sz, sz);
        }
        if (pulse0) {
          pulse0.t -= deltaMs / 260;
          if (pulse0.t <= 0) this.pulses.delete(i);
        }
        continue;
      }
      const b = BUMPERS[i]!;
      const pulse = this.pulses.get(i);
      const k = pulse ? Math.max(0, pulse.t) : 0;
      const c = project(b.x, b.y);
      const rx = b.r * c.k;
      const ry = rx * 0.82;
      g.fillStyle(0x000000, 0.45);
      g.fillEllipse(c.x + 2, c.y + 7, rx * 2.1, ry * 1.9);
      g.fillStyle(this.pal.bumper, 1);
      g.fillEllipse(c.x, c.y, rx * 2, ry * 2);
      gl.lineStyle(5, this.pal.wallsDim, 1);
      gl.strokeEllipse(c.x, c.y, rx * 2, ry * 2);
      gl.lineStyle(4 + 4 * k, this.pal.bumperRing, 1);
      gl.strokeEllipse(c.x, c.y, rx * 2 + 8 + 6 * k, ry * 2 + 7 + 5 * k);
      gl.fillStyle(this.pal.bumperRing, 0.55 + 0.45 * k);
      gl.fillEllipse(c.x, c.y - ry * 0.25, rx * 0.9, ry * 0.8);
      gl.fillStyle(0xffffff, 0.35 + 0.4 * k);
      gl.fillEllipse(c.x - rx * 0.2, c.y - ry * 0.45, rx * 0.4, ry * 0.3);
      if (pulse) {
        pulse.t -= deltaMs / 260;
        if (pulse.t <= 0) this.pulses.delete(i);
      }
    }

    // Rollover lights.
    for (let i = 0; i < ROLLOVERS.length; i++) {
      if (this.useArt.rollover) {
        this.rolloverSprites[i]?.setFrame(this.gc.lit[i] ? 1 : 0);
        continue;
      }
      const r = ROLLOVERS[i]!;
      const lit = this.gc.lit[i] === true;
      const c = project(r.x, r.y);
      const rr = r.r * 0.55 * c.k;
      gl.fillStyle(lit ? this.pal.accent : 0xffffff, lit ? 1 : 0.85);
      gl.fillEllipse(c.x, c.y, rr * 2, rr * 1.7);
      gl.lineStyle(4, this.pal.wallsDim, 1);
      gl.strokeEllipse(c.x, c.y, rr * 2, rr * 1.7);
    }

    // Plunger charge meter on the right rail.
    if (this.gc.phase === 'launch') {
      const base = project(720, 1180);
      const h = 200 * this.gc.charge;
      gl.fillStyle(0xff5544, 0.95);
      gl.fillRect(base.x + 8, base.y - h, 14, h);
      gl.lineStyle(2, this.pal.walls, 0.8);
      gl.strokeRect(base.x + 8, base.y - 200, 14, 200);
    }

    // Flippers: projected capsules with shadow.
    for (const side of [0, 1] as const) {
      if (this.useArt.flipper) {
        const f0 = this.gc.world.flippers[side];
        const a0 = this.gc.world.flipperAngle(side);
        const tipTx0 = f0.pivotPx.x + f0.dir * FLIPPER.lengthPx * Math.cos(a0);
        const tipTy0 = f0.pivotPx.y - f0.dir * FLIPPER.lengthPx * Math.sin(a0);
        const q0 = project(f0.pivotPx.x, f0.pivotPx.y);
        const q1 = project(tipTx0, tipTy0);
        const spr = this.flipperSprites[side];
        if (spr) {
          const reach = Math.hypot(q1.x - q0.x, q1.y - q0.y) + FLIPPER.radiusPx * q1.k;
          const scale = reach / (1024 - 160);
          spr.setPosition(q0.x, q0.y);
          spr.setRotation(Math.atan2(q1.y - q0.y, q1.x - q0.x));
          spr.setScale(scale, scale * 0.95);
        }
        continue;
      }
      const f = this.gc.world.flippers[side];
      const angle = this.gc.world.flipperAngle(side);
      const tipTx = f.pivotPx.x + f.dir * FLIPPER.lengthPx * Math.cos(angle);
      const tipTy = f.pivotPx.y - f.dir * FLIPPER.lengthPx * Math.sin(angle);
      const p0 = project(f.pivotPx.x, f.pivotPx.y);
      const p1 = project(tipTx, tipTy);
      const w = FLIPPER.radiusPx * (p0.k + p1.k); // avg * 2
      g.lineStyle(w + 6, 0x000000, 0.4);
      g.lineBetween(p0.x + 2, p0.y + 6, p1.x + 2, p1.y + 6);
      g.lineStyle(w + 6, this.pal.wallsDim, 0.85);
      g.lineBetween(p0.x, p0.y, p1.x, p1.y);
      gl.fillStyle(this.pal.flipper, 1);
      gl.fillCircle(p0.x, p0.y, w / 2);
      gl.fillCircle(p1.x, p1.y, w / 2);
      gl.lineStyle(w, this.pal.flipper, 1);
      gl.lineBetween(p0.x, p0.y, p1.x, p1.y);
      gl.lineStyle(Math.max(2, w * 0.25), 0xffffff, 0.35);
      gl.lineBetween(p0.x, p0.y - w * 0.22, p1.x, p1.y - w * 0.22);
    }

    // Ball: shadow, sprite scaled by depth, light follows.
    const ball = this.gc.world.ball();
    const bp = project(ball.x, ball.y);
    g.fillStyle(0x000000, 0.4);
    g.fillEllipse(bp.x + 3, bp.y + 7, BALL.radiusPx * 2 * bp.k, BALL.radiusPx * 1.1 * bp.k);
    this.ballSprite.setPosition(bp.x, bp.y);
    const ballDia = (BALL.radiusPx * 2 + 2) * bp.k;
    this.ballSprite.setDisplaySize(ballDia, ballDia);
    const ballSkin = SKINS.find(
      (k) => k.id === localStorage.getItem('skin.selected') && k.kind === 'ball'
    );
    const trailTint = ballSkin?.ballTint ?? this.pal.walls;
    this.trail.setParticleTint(trailTint);
    this.ballGlow.setPosition(bp.x, bp.y).setTint(trailTint);
    this.ballLight.setPosition(bp.x, bp.y);
    this.trail.setPosition(bp.x, bp.y);
    const moving = this.gc.phase === 'play' && ball.speed > 4;
    if (moving && !this.trail.emitting) this.trail.start();
    if (!moving && this.trail.emitting) this.trail.stop();

    if (this.gc.phase === 'launch') {
      gl.lineStyle(2, this.pal.accent, 0.7);
      gl.strokeEllipse(bp.x, bp.y, (BALL.radiusPx + 7) * 2 * bp.k, (BALL.radiusPx + 7) * 1.8 * bp.k);
    }
  }
}
