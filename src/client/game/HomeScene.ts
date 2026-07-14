import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from './constants';
import { getDailyConfig, utcDateKey } from '../../shared/daily';
import { MAPS, mapById } from '../../shared/maps';
import { SKINS, type MetaState } from '../../shared/meta';
import { fetchInit, fetchMeta, postUnlock } from '../net';
import type { InitResponse } from '../../shared/api';
import { showToast } from '@devvit/web/client';

// Home: the art is the screen. Compact HUD chips on top, tap-anywhere to play
// the daily, chunky icon tiles along the bottom that open slide-up sheets.
export class HomeScene extends Phaser.Scene {
  private meta: MetaState | null = null;
  private init: InitResponse | null = null;
  private coinValue!: Phaser.GameObjects.Text;
  private bestValue!: Phaser.GameObjects.Text;
  private marqueeLine!: Phaser.GameObjects.Text;
  private sheet: Phaser.GameObjects.Container | null = null;
  private tapEnabled = true;

  constructor() {
    super('Home');
  }

  create(): void {
    // Full-bleed art. No wall of cards.
    if (this.textures.exists('loading-bg')) {
      const img = this.add.image(GAME_W / 2, GAME_H / 2, 'loading-bg');
      const scale = Math.max(GAME_W / img.width, GAME_H / img.height);
      img.setScale(scale);
    } else {
      this.cameras.main.setBackgroundColor(0x4ec0f0);
    }
    // Readability gradients only at the extremes.
    const grad = this.add.graphics();
    grad.fillGradientStyle(0x2e2450, 0x2e2450, 0x2e2450, 0x2e2450, 0.55, 0.55, 0, 0);
    grad.fillRect(0, 0, GAME_W, 130);
    grad.fillGradientStyle(0x2e2450, 0x2e2450, 0x2e2450, 0x2e2450, 0, 0, 0.65, 0.65);
    grad.fillRect(0, GAME_H - 240, GAME_W, 240);

    const daily = getDailyConfig(utcDateKey(new Date()));

    // ---- top navbar: chips ----
    this.chip(16, 18, 96, () => {
      showToast('Settings live in-game (pause ⏸)');
    }, 'gear');
    this.bestValue = this.chip(126, 18, 190, null, 'star', '—');
    this.coinValue = this.chip(GAME_W - 226, 18, 210, () => this.openSheet('boards'), 'coin', '…', true);

    // ---- logo + event ribbon ----
    if (this.textures.exists('logo')) {
      const logo = this.add.image(GAME_W / 2, 240, 'logo');
      logo.setScale(Math.min(0.78, (GAME_W - 160) / logo.width));
      this.tweens.add({
        targets: logo,
        y: 232,
        duration: 1600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    const ribbon = this.add.graphics();
    ribbon.fillStyle(0x2e2450, 0.72);
    ribbon.fillRoundedRect(GAME_W / 2 - 240, 408, 480, 54, 27);
    ribbon.lineStyle(3, 0xffd21f, 0.9);
    ribbon.strokeRoundedRect(GAME_W / 2 - 240, 408, 480, 54, 27);
    this.add
      .text(GAME_W / 2, 435, `TABLE #${daily.tableNo} · ${daily.gimmick.name.toUpperCase()}`, {
        fontFamily: 'LilitaOne',
        fontSize: '22px',
        color: '#ffd21f',
      })
      .setOrigin(0.5);
    this.marqueeLine = this.add
      .text(GAME_W / 2, 486, '', {
        fontFamily: 'LilitaOne',
        fontSize: '17px',
        color: '#fff6e6',
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 6);

    // ---- tap to play ----
    const tap = this.add
      .text(GAME_W / 2, 880, 'TAP TO PLAY', {
        fontFamily: 'LilitaOne',
        fontSize: '46px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 10);
    this.tweens.add({
      targets: tap,
      scale: 1.07,
      alpha: 0.85,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const playZone = this.add
      .rectangle(GAME_W / 2, 660, GAME_W, 620, 0xffffff, 0.001)
      .setInteractive();
    playZone.on('pointerup', () => {
      if (this.tapEnabled && !this.sheet) this.scene.start('Table', { mode: 'daily' });
    });

    // ---- bottom tiles ----
    const selMap = mapById(localStorage.getItem('map.selected'));
    this.tile(GAME_W / 2 - 240, GAME_H - 128, 'BOARDS', 'crate', () => this.openSheet('boards'));
    this.tile(GAME_W / 2, GAME_H - 128, 'BALLS', 'ball-icon', () => this.openSheet('balls'));
    this.tile(GAME_W / 2 + 240, GAME_H - 128, 'TOP', 'trophy', () => this.openSheet('top'));
    this.add
      .text(GAME_W / 2 - 240, GAME_H - 34, `FREE PLAY: ${selMap.name.toUpperCase()}`, {
        fontFamily: 'LilitaOne',
        fontSize: '13px',
        color: '#bfe9ff',
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 4);

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ENTER', () => this.scene.start('Table', { mode: 'daily' }));
      kb.on('keydown-F', () =>
        this.scene.start('Table', { mode: 'free', mapId: selMap.id })
      );
      kb.on('keydown-B', () => this.openSheet('boards'));
      kb.on('keydown-ESC', () => this.closeSheet());
    }

    void this.loadData();
  }

  private async loadData(): Promise<void> {
    const [meta, init] = await Promise.all([fetchMeta(), fetchInit()]);
    this.meta = meta;
    this.init = init;
    this.coinValue.setText((meta?.coins ?? 0).toLocaleString('en-US'));
    this.bestValue.setText(init?.myBest ? init.myBest.toLocaleString('en-US') : '0');
    if (init?.marquee) {
      const s = init.marquee.spotlight;
      const spot = s && s.kind === 'subreddit' ? ` · 🔦 r/${s.value}` : '';
      this.marqueeLine.setText(
        `👑 u/${init.marquee.username} · ${init.marquee.score.toLocaleString('en-US')}${spot}`
      );
    } else if (init) {
      this.marqueeLine.setText('👑 Marquee unclaimed — top the board to own it');
    }
  }

  // Compact navbar chip: dark pill + icon + value (+ optional gold plus).
  private chip(
    x: number,
    y: number,
    w: number,
    onTap: (() => void) | null,
    icon: 'coin' | 'gear' | 'star',
    value?: string,
    plus = false
  ): Phaser.GameObjects.Text {
    const g = this.add.graphics();
    g.fillStyle(0x1a1433, 0.78);
    g.fillRoundedRect(x, y, w, 56, 28);
    g.lineStyle(3, 0xffffff, 0.35);
    g.strokeRoundedRect(x, y, w, 56, 28);
    const frames: Record<string, { key: string; frame: number }> = {
      coin: { key: 'ui-icons', frame: 0 },
      gear: { key: 'ui-icons', frame: 3 },
      star: { key: 'ui-icons', frame: 2 },
    };
    const f = frames[icon]!;
    if (this.textures.exists(f.key)) {
      this.add.image(x + 30, y + 28, f.key, f.frame).setScale(0.12);
    }
    const t = this.add
      .text(x + 56, y + 15, value ?? '', {
        fontFamily: 'LilitaOne',
        fontSize: '23px',
        color: '#ffffff',
      })
      .setStroke('#1a1433', 4);
    if (plus) {
      const pg = this.add.graphics();
      pg.fillStyle(0xffd21f, 1);
      pg.fillCircle(x + w - 24, y + 28, 16);
      pg.lineStyle(3, 0x2e2450, 1);
      pg.strokeCircle(x + w - 24, y + 28, 16);
      this.add
        .text(x + w - 24, y + 27, '+', {
          fontFamily: 'LilitaOne',
          fontSize: '24px',
          color: '#2e2450',
        })
        .setOrigin(0.5);
    }
    if (onTap) {
      this.add
        .rectangle(x + w / 2, y + 28, w, 56, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true })
        .on('pointerup', onTap);
    }
    return t;
  }

  // Chunky bottom tile: glossy square + icon + bubble label.
  private tile(cx: number, cy: number, label: string, icon: string, onTap: () => void): void {
    const w = 170;
    const g = this.add.graphics();
    g.fillStyle(0x1a1433, 0.55);
    g.fillRoundedRect(cx - w / 2 + 4, cy - w / 2 + 7, w, w, 26);
    g.fillStyle(0x3a7bd5, 1);
    g.fillGradientStyle(0x4ec0f0, 0x4ec0f0, 0x2f6bc4, 0x2f6bc4, 1);
    g.fillRoundedRect(cx - w / 2, cy - w / 2, w, w, 26);
    g.fillStyle(0xffffff, 0.25);
    g.fillRoundedRect(cx - w / 2, cy - w / 2, w, w * 0.4, { tl: 26, tr: 26, bl: 0, br: 0 });
    g.lineStyle(5, 0x2e2450, 1);
    g.strokeRoundedRect(cx - w / 2, cy - w / 2, w, w, 26);

    if (icon === 'crate' && this.textures.exists('crate')) {
      this.add.image(cx, cy - 14, 'crate').setDisplaySize(96, 96);
    } else if (icon === 'ball-icon' && this.textures.exists('ui-icons')) {
      this.add.image(cx, cy - 14, 'ui-icons', 1).setScale(0.3);
    } else if (icon === 'trophy' && this.textures.exists('mission-icons')) {
      this.add.image(cx, cy - 14, 'mission-icons', 2).setScale(0.3);
    }
    this.add
      .text(cx, cy + 52, label, {
        fontFamily: 'LilitaOne',
        fontSize: '26px',
        color: '#ffd21f',
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 8);
    this.add
      .rectangle(cx, cy, w, w, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .on('pointerup', onTap);
  }

  // ---- slide-up sheets ----

  private closeSheet(): void {
    this.sheet?.destroy();
    this.sheet = null;
  }

  private openSheet(kind: 'boards' | 'balls' | 'top'): void {
    this.closeSheet();
    const c = this.add.container(0, 0);
    this.sheet = c;

    const scrim = this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x1a1433, 0.55)
      .setInteractive();
    scrim.on('pointerup', () => this.closeSheet());
    c.add(scrim);

    const PH = 900;
    const py = GAME_H - PH - 20;
    if (this.textures.exists('panel-bg')) {
      const p = this.add.image(GAME_W / 2, py + PH / 2, 'panel-bg');
      p.setDisplaySize(660, PH + 30);
      c.add(p);
    } else {
      const g = this.add.graphics();
      g.fillStyle(0xfff6e6, 1);
      g.fillRoundedRect(GAME_W / 2 - 320, py, 640, PH, 26);
      g.lineStyle(5, 0x2e2450, 1);
      g.strokeRoundedRect(GAME_W / 2 - 320, py, 640, PH, 26);
      c.add(g);
    }
    // Swallow taps inside the panel so the scrim doesn't close it.
    const inner = this.add
      .rectangle(GAME_W / 2, py + PH / 2, 620, PH - 20, 0xffffff, 0.001)
      .setInteractive();
    c.add(inner);

    const title = { boards: 'BOARDS', balls: 'BALLS', top: "TODAY'S TOP" }[kind];
    c.add(
      this.add
        .text(GAME_W / 2, py + 66, title, {
          fontFamily: 'LilitaOne',
          fontSize: '34px',
          color: '#ffffff',
        })
        .setOrigin(0.5)
        .setStroke('#2e2450', 8)
    );
    const closeBtn = this.add
      .text(GAME_W / 2 + 280, py + 66, '✕', {
        fontFamily: 'LilitaOne',
        fontSize: '30px',
        color: '#fff6e6',
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    closeBtn.on('pointerup', () => this.closeSheet());
    c.add(closeBtn);

    if (kind === 'boards') this.fillBoards(c, py);
    if (kind === 'balls') this.fillBalls(c, py);
    if (kind === 'top') this.fillTop(c, py);

    c.setPosition(0, 60).setAlpha(0);
    this.tweens.add({ targets: c, y: 0, alpha: 1, duration: 180, ease: 'Cubic.easeOut' });
  }

  private fillBoards(c: Phaser.GameObjects.Container, py: number): void {
    const owned = new Set(this.meta?.unlocks ?? ['map-boardwalk']);
    const selId = mapById(localStorage.getItem('map.selected')).id;
    MAPS.forEach((m, i) => {
      const y = py + 150 + i * 118;
      const has = owned.has(m.id) || m.price === 0;
      const isSel = selId === m.id;
      const g = this.add.graphics();
      g.fillStyle(has ? 0xffffff : 0xe6def5, 0.92);
      g.fillRoundedRect(GAME_W / 2 - 290, y - 48, 580, 100, 18);
      g.lineStyle(4, isSel ? 0xe8a800 : 0x2e2450, 1);
      g.strokeRoundedRect(GAME_W / 2 - 290, y - 48, 580, 100, 18);
      c.add(g);
      c.add(
        this.add.text(GAME_W / 2 - 264, y - 32, m.name.toUpperCase(), {
          fontFamily: 'LilitaOne',
          fontSize: '24px',
          color: '#2e2450',
        })
      );
      c.add(
        this.add.text(GAME_W / 2 - 264, y + 2, m.blurb, {
          fontFamily: 'LilitaOne',
          fontSize: '14px',
          color: '#6a5f85',
        })
      );
      c.add(
        this.add
          .text(GAME_W / 2 + 264, y - 18, has ? (isSel ? '★ SELECTED' : 'SELECT') : `🪙 ${m.price}`, {
            fontFamily: 'LilitaOne',
            fontSize: '18px',
            color: has ? (isSel ? '#e8a800' : '#1670c9') : '#e8a800',
          })
          .setOrigin(1, 0)
      );
      const hit = this.add
        .rectangle(GAME_W / 2, y + 2, 580, 100, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => void this.tapItem(m.id, m.price, has, 'map'));
      c.add(hit);
    });

    const sel = mapById(localStorage.getItem('map.selected'));
    const btn = this.add.graphics();
    const by = py + 150 + MAPS.length * 118 + 8;
    btn.fillStyle(0x28a745, 1);
    btn.fillRoundedRect(GAME_W / 2 - 220, by - 34, 440, 74, 20);
    btn.fillStyle(0xffffff, 0.22);
    btn.fillRoundedRect(GAME_W / 2 - 220, by - 34, 440, 30, { tl: 20, tr: 20, bl: 0, br: 0 });
    btn.lineStyle(4, 0x2e2450, 1);
    btn.strokeRoundedRect(GAME_W / 2 - 220, by - 34, 440, 74, 20);
    c.add(btn);
    c.add(
      this.add
        .text(GAME_W / 2, by + 3, `PLAY ${sel.name.toUpperCase()}`, {
          fontFamily: 'LilitaOne',
          fontSize: '26px',
          color: '#ffffff',
        })
        .setOrigin(0.5)
        .setStroke('#2e2450', 6)
    );
    const playHit = this.add
      .rectangle(GAME_W / 2, by + 3, 440, 74, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    playHit.on('pointerup', () =>
      this.scene.start('Table', { mode: 'free', mapId: sel.id })
    );
    c.add(playHit);
  }

  private fillBalls(c: Phaser.GameObjects.Container, py: number): void {
    const owned = new Set(this.meta?.unlocks ?? []);
    const selSkin = localStorage.getItem('skin.selected') ?? '';
    const balls = SKINS.filter((k) => k.kind === 'ball');
    const items = [
      { id: '', name: 'Chrome Classic', price: 0, ballTint: 0xffffff },
      ...balls,
    ];
    items.forEach((k, i) => {
      const y = py + 170 + i * 130;
      const has = k.price === 0 || owned.has(k.id);
      const isSel = selSkin === k.id;
      const g = this.add.graphics();
      g.fillStyle(has ? 0xffffff : 0xe6def5, 0.92);
      g.fillRoundedRect(GAME_W / 2 - 270, y - 52, 540, 108, 18);
      g.lineStyle(4, isSel ? 0xe8a800 : 0x2e2450, 1);
      g.strokeRoundedRect(GAME_W / 2 - 270, y - 52, 540, 108, 18);
      c.add(g);
      if (this.textures.exists('ball')) {
        const img = this.add.image(GAME_W / 2 - 210, y + 2, 'ball').setDisplaySize(64, 64);
        if (k.ballTint && k.ballTint !== 0xffffff) img.setTint(k.ballTint);
        c.add(img);
      }
      c.add(
        this.add.text(GAME_W / 2 - 150, y - 26, k.name, {
          fontFamily: 'LilitaOne',
          fontSize: '24px',
          color: '#2e2450',
        })
      );
      c.add(
        this.add
          .text(GAME_W / 2 + 244, y - 10, has ? (isSel ? '★ ON' : 'EQUIP') : `🪙 ${k.price}`, {
            fontFamily: 'LilitaOne',
            fontSize: '19px',
            color: has ? (isSel ? '#e8a800' : '#1670c9') : '#e8a800',
          })
          .setOrigin(1, 0)
      );
      const hit = this.add
        .rectangle(GAME_W / 2, y + 2, 540, 108, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerup', () => void this.tapItem(k.id, k.price, has, 'skin'));
      c.add(hit);
    });
  }

  private fillTop(c: Phaser.GameObjects.Container, py: number): void {
    const rows = this.init?.top ?? [];
    if (!rows.length) {
      c.add(
        this.add
          .text(GAME_W / 2, py + 320, 'No scores yet today.\nBe the first on the board!', {
            fontFamily: 'LilitaOne',
            fontSize: '24px',
            color: '#fff6e6',
            align: 'center',
          })
          .setOrigin(0.5)
          .setStroke('#2e2450', 6)
      );
      return;
    }
    rows.slice(0, 10).forEach((e, i) => {
      const y = py + 150 + i * 66;
      c.add(
        this.add.text(GAME_W / 2 - 270, y, `#${e.rank}`, {
          fontFamily: 'LilitaOne',
          fontSize: '22px',
          color: '#e8a800',
        })
      );
      c.add(
        this.add.text(GAME_W / 2 - 195, y, `u/${e.username}`, {
          fontFamily: 'LilitaOne',
          fontSize: '22px',
          color: '#2e2450',
        })
      );
      c.add(
        this.add
          .text(GAME_W / 2 + 264, y, e.score.toLocaleString('en-US'), {
            fontFamily: 'LilitaOne',
            fontSize: '22px',
            color: '#2e2450',
          })
          .setOrigin(1, 0)
      );
    });
  }

  private async tapItem(
    id: string,
    price: number,
    ownedAlready: boolean,
    kind: 'map' | 'skin'
  ): Promise<void> {
    const storeKey = kind === 'map' ? 'map.selected' : 'skin.selected';
    const reopen = kind === 'map' ? 'boards' : 'balls';
    if (ownedAlready || price === 0) {
      localStorage.setItem(storeKey, id);
      this.openSheet(reopen as 'boards' | 'balls');
      return;
    }
    const meta = await postUnlock(id);
    if (meta) {
      this.meta = meta;
      localStorage.setItem(storeKey, id);
      this.coinValue.setText(meta.coins.toLocaleString('en-US'));
      showToast('Unlocked!');
      this.openSheet(reopen as 'boards' | 'balls');
    } else {
      showToast('Not enough coins yet — play to earn!');
    }
  }
}
