import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from './constants';
import { getDailyConfig, utcDateKey } from '../../shared/daily';
import { MAPS, mapById } from '../../shared/maps';
import { SKINS, type MetaState } from '../../shared/meta';
import { fetchMeta, postUnlock } from '../net';
import { showToast } from '@devvit/web/client';

// Home screen: pick your board (map) and ball, then head into the Daily
// Challenge (standard board, leaderboard) or Free Play (your selected map).
export class HomeScene extends Phaser.Scene {
  private meta: MetaState | null = null;
  private coinText!: Phaser.GameObjects.Text;

  constructor() {
    super('Home');
  }

  create(): void {
    // Backdrop: loading art, dimmed for readability.
    if (this.textures.exists('loading-bg')) {
      const img = this.add.image(GAME_W / 2, GAME_H / 2, 'loading-bg');
      const scale = Math.max(GAME_W / img.width, GAME_H / img.height);
      img.setScale(scale);
      this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x2e2450, 0.45);
    } else {
      this.cameras.main.setBackgroundColor(0x4ec0f0);
    }

    if (this.textures.exists('logo')) {
      const logo = this.add.image(GAME_W / 2, 150, 'logo');
      logo.setScale(Math.min(0.62, (GAME_W - 240) / logo.width));
    }

    // Coins
    if (this.textures.exists('ui-icons')) {
      this.add.image(34, 40, 'ui-icons', 0).setScale(0.14);
    }
    this.coinText = this.add
      .text(56, 26, '…', { fontFamily: 'LilitaOne', fontSize: '24px', color: '#ffd21f' })
      .setStroke('#2e2450', 6);

    const daily = getDailyConfig(utcDateKey(new Date()));

    const kb = this.input.keyboard;
    if (kb) {
      kb.on('keydown-ENTER', () => this.scene.start('Table', { mode: 'daily' }));
      kb.on('keydown-F', () =>
        this.scene.start('Table', {
          mode: 'free',
          mapId: mapById(localStorage.getItem('map.selected')).id,
        })
      );
    }

    // Daily Challenge — the headline button.
    this.bigButton(
      GAME_W / 2,
      330,
      560,
      92,
      0xff5a5f,
      `DAILY CHALLENGE`,
      `Table #${daily.tableNo} · ${daily.gimmick.name} · Leaderboard`,
      () => this.scene.start('Table', { mode: 'daily' })
    );

    // Free Play with selected map.
    const selMap = mapById(localStorage.getItem('map.selected'));
    this.bigButton(
      GAME_W / 2,
      448,
      560,
      92,
      0x28a745,
      `FREE PLAY — ${selMap.name.toUpperCase()}`,
      selMap.blurb,
      () => this.scene.start('Table', { mode: 'free', mapId: selMap.id })
    );

    // Boards (maps) grid.
    this.add
      .text(GAME_W / 2, 560, 'BOARDS', { fontFamily: 'LilitaOne', fontSize: '24px', color: '#ffffff' })
      .setOrigin(0.5)
      .setStroke('#2e2450', 7);
    void this.loadMeta();
  }

  private async loadMeta(): Promise<void> {
    this.meta = await fetchMeta();
    this.coinText.setText((this.meta?.coins ?? 0).toLocaleString('en-US'));
    this.drawCatalog();
  }

  private drawCatalog(): void {
    const owned = new Set(this.meta?.unlocks ?? ['map-boardwalk']);
    const selMapId = mapById(localStorage.getItem('map.selected')).id;
    const selSkin = localStorage.getItem('skin.selected') ?? '';

    // Map cards: 2 columns.
    MAPS.forEach((m, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const w = 320;
      const x = GAME_W / 2 + (col === 0 ? -w / 2 - 10 : w / 2 + 10);
      const y = 640 + row * 110;
      const has = owned.has(m.id) || m.price === 0;
      const isSel = selMapId === m.id;
      const g = this.add.graphics();
      g.fillStyle(0x2e2450, 0.55);
      g.fillRoundedRect(x - w / 2 + 4, y - 44 + 5, w, 88, 16);
      g.fillStyle(has ? 0xfff6e6 : 0xd9d2e8, 1);
      g.fillRoundedRect(x - w / 2, y - 44, w, 88, 16);
      g.lineStyle(4, isSel ? 0xffd21f : 0x2e2450, 1);
      g.strokeRoundedRect(x - w / 2, y - 44, w, 88, 16);
      this.add
        .text(x, y - 22, m.name.toUpperCase(), {
          fontFamily: 'LilitaOne',
          fontSize: '21px',
          color: '#2e2450',
        })
        .setOrigin(0.5);
      this.add
        .text(x, y + 4, m.blurb, {
          fontFamily: 'LilitaOne',
          fontSize: '12px',
          color: '#6a5f85',
          align: 'center',
          wordWrap: { width: w - 30 },
        })
        .setOrigin(0.5, 0);
      this.add
        .text(x, y + 30, has ? (isSel ? '★ SELECTED' : 'TAP TO SELECT') : `🪙 ${m.price}`, {
          fontFamily: 'LilitaOne',
          fontSize: '13px',
          color: has ? (isSel ? '#e8a800' : '#1670c9') : '#e8a800',
        })
        .setOrigin(0.5);
      this.add
        .rectangle(x, y, w, 88, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => void this.tapItem(m.id, m.price, has, 'map'));
    });

    // Ball skins row.
    this.add
      .text(GAME_W / 2, 640 + Math.ceil(MAPS.length / 2) * 110 + 6, 'BALLS', {
        fontFamily: 'LilitaOne',
        fontSize: '24px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 7);
    const balls = SKINS.filter((k) => k.kind === 'ball');
    const yBalls = 640 + Math.ceil(MAPS.length / 2) * 110 + 70;
    balls.forEach((k, i) => {
      const w = 200;
      const x = GAME_W / 2 + (i - (balls.length - 1) / 2) * (w + 16);
      const has = owned.has(k.id);
      const isSel = selSkin === k.id;
      const g = this.add.graphics();
      g.fillStyle(has ? 0xfff6e6 : 0xd9d2e8, 1);
      g.fillRoundedRect(x - w / 2, yBalls - 38, w, 76, 14);
      g.lineStyle(4, isSel ? 0xffd21f : 0x2e2450, 1);
      g.strokeRoundedRect(x - w / 2, yBalls - 38, w, 76, 14);
      if (this.textures.exists('ball')) {
        this.add.image(x - w / 2 + 30, yBalls, 'ball').setDisplaySize(40, 40).setTint(k.ballTint ?? 0xffffff);
      }
      this.add
        .text(x + 12, yBalls - 16, k.name, {
          fontFamily: 'LilitaOne',
          fontSize: '15px',
          color: '#2e2450',
        })
        .setOrigin(0.5, 0);
      this.add
        .text(x + 12, yBalls + 6, has ? (isSel ? '★ ON' : 'SELECT') : `🪙 ${k.price}`, {
          fontFamily: 'LilitaOne',
          fontSize: '13px',
          color: has ? (isSel ? '#e8a800' : '#1670c9') : '#e8a800',
        })
        .setOrigin(0.5, 0);
      this.add
        .rectangle(x, yBalls, w, 76, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => void this.tapItem(k.id, k.price, has, 'skin'));
    });
  }

  private async tapItem(
    id: string,
    price: number,
    ownedAlready: boolean,
    kind: 'map' | 'skin'
  ): Promise<void> {
    const storeKey = kind === 'map' ? 'map.selected' : 'skin.selected';
    if (ownedAlready || price === 0) {
      const current = localStorage.getItem(storeKey);
      localStorage.setItem(storeKey, kind === 'skin' && current === id ? '' : id);
      this.scene.restart();
      return;
    }
    const meta = await postUnlock(id);
    if (meta) {
      this.meta = meta;
      localStorage.setItem(storeKey, id);
      showToast('Unlocked!');
      this.scene.restart();
    } else {
      showToast('Not enough coins yet — play to earn!');
    }
  }

  private bigButton(
    cx: number,
    cy: number,
    w: number,
    h: number,
    color: number,
    title: string,
    sub: string,
    onTap: () => void
  ): void {
    const g = this.add.graphics();
    g.fillStyle(0x2e2450, 0.55);
    g.fillRoundedRect(cx - w / 2 + 4, cy - h / 2 + 6, w, h, 22);
    g.fillStyle(color, 1);
    g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 22);
    g.fillStyle(0xffffff, 0.22);
    g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h * 0.42, { tl: 22, tr: 22, bl: 0, br: 0 });
    g.lineStyle(4, 0x2e2450, 1);
    g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 22);
    this.add
      .text(cx, cy - 14, title, { fontFamily: 'LilitaOne', fontSize: '30px', color: '#ffffff' })
      .setOrigin(0.5)
      .setStroke('#2e2450', 7);
    this.add
      .text(cx, cy + 20, sub, { fontFamily: 'LilitaOne', fontSize: '15px', color: '#fff6e6' })
      .setOrigin(0.5);
    this.add
      .rectangle(cx, cy, w, h, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onTap);
  }
}
