import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from './constants';
import { missionSet, coinMultiplier, SKINS, type MetaState, type MissionKind } from '../../shared/meta';

const MISSION_ICON_FRAME: Record<MissionKind, number> = {
  bumpers_total: 0,
  slings_total: 1,
  rollovers_total: 1,
  score_single: 2,
  games_played: 2,
  mult_reached: 3,
  challenges_posted: 3,
};
import { postUnlock } from '../net';
import { showToast } from '@devvit/web/client';

// Pause overlay: missions with progress bars, coin balance, skins strip,
// Resume / Quit. Launched over a paused Table scene.
export type PauseData = {
  meta: MetaState | null;
  onResume: () => void;
  onQuit: () => void;
  onSkinChange: () => void;
};

const PANEL_W = 620;
const PANEL_H = 980;
const PX = (GAME_W - PANEL_W) / 2;
const PY = 120;

export class PauseScene extends Phaser.Scene {
  private data_!: PauseData;
  private meta: MetaState | null = null;

  constructor() {
    super('Pause');
  }

  init(data: PauseData): void {
    this.data_ = data;
    this.meta = data.meta;
  }

  create(): void {
    // Scrim — also swallows input to the table below.
    const scrim = this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x2e2450, 0.55)
      .setInteractive();
    void scrim;

    // Panel
    if (this.textures.exists('panel-bg')) {
      const p = this.add.image(GAME_W / 2, PY + PANEL_H / 2, 'panel-bg');
      p.setDisplaySize(PANEL_W + 40, PANEL_H + 40);
    } else {
      const g = this.add.graphics();
      g.fillStyle(0x2e2450, 0.45);
      g.fillRoundedRect(PX + 6, PY + 10, PANEL_W, PANEL_H, 26);
      g.fillStyle(0xfff6e6, 1);
      g.fillRoundedRect(PX, PY, PANEL_W, PANEL_H, 26);
      g.lineStyle(5, 0x2e2450, 1);
      g.strokeRoundedRect(PX, PY, PANEL_W, PANEL_H, 26);
      g.fillStyle(0x4ec0f0, 1);
      g.fillRoundedRect(PX, PY, PANEL_W, 88, { tl: 26, tr: 26, bl: 0, br: 0 });
    }

    this.add
      .text(GAME_W / 2, PY + 44, 'PAUSED', {
        fontFamily: 'LilitaOne',
        fontSize: '40px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 8);

    // Coins + coin multiplier
    const coins = this.meta?.coins ?? 0;
    const setNo = this.meta?.setNo ?? 1;
    if (this.textures.exists('ui-icons')) {
      this.add.image(PX + 44, PY + 166, 'ui-icons', 0).setScale(0.14);
    }
    this.add
      .text(PX + 66, PY + 150, `${coins.toLocaleString('en-US')}`, {
        fontFamily: 'LilitaOne',
        fontSize: '28px',
        color: '#e8a800',
      })
      .setStroke('#ffffff', 5);
    this.add
      .text(PX + PANEL_W - 48, PY + 156, `x${coinMultiplier(setNo).toFixed(2)} COINS`, {
        fontFamily: 'LilitaOne',
        fontSize: '20px',
        color: '#1670c9',
      })
      .setOrigin(1, 0);

    // Mission set
    this.add
      .text(GAME_W / 2, PY + 196, `MISSION SET ${setNo} — CLEAR TO RAISE COIN MULT`, {
        fontFamily: 'LilitaOne',
        fontSize: '18px',
        color: '#8a6d5c',
      })
      .setOrigin(0.5, 0);

    const set = missionSet(setNo);
    const progress = this.meta?.progress ?? {};
    for (let i = 0; i < set.missions.length; i++) {
      const def = set.missions[i]!;
      const done = (progress[def.id] ?? 0) >= def.target;
      const y = PY + 232 + i * 120;
      const g = this.add.graphics();
      g.fillStyle(done ? 0xd8f5dc : 0xe4ddf7, 1);
      g.fillRoundedRect(PX + 24, y, PANEL_W - 48, 104, 16);
      g.lineStyle(3, done ? 0x28a745 : 0x2e2450, 1);
      g.strokeRoundedRect(PX + 24, y, PANEL_W - 48, 104, 16);

      if (this.textures.exists('mission-icons')) {
        this.add
          .image(PX + 58, y + 54, 'mission-icons', MISSION_ICON_FRAME[def.kind])
          .setScale(0.22);
      }
      this.add
        .text(PX + 96, y + 18, def.label, {
          fontFamily: 'LilitaOne',
          fontSize: '24px',
          color: '#2e2450',
        })
        .setStroke('#ffffff', 4);

      const val = Math.min(def.target, progress[def.id] ?? 0);
      const frac = def.target > 0 ? val / def.target : 0;
      g.fillStyle(0x2e2450, 1);
      g.fillRoundedRect(PX + 44, y + 62, PANEL_W - 200, 28, 14);
      if (frac > 0.02) {
        g.fillStyle(done ? 0x3ed598 : 0xffd21f, 1);
        g.fillRoundedRect(PX + 48, y + 66, (PANEL_W - 208) * frac, 20, 10);
      }
      this.add
        .text(PX + PANEL_W - 44, y + 76, done ? 'DONE!' : `${val}/${def.target}`, {
          fontFamily: 'LilitaOne',
          fontSize: '20px',
          color: done ? '#28a745' : '#2e2450',
        })
        .setOrigin(1, 0.5);
    }

    // Skins strip
    this.add
      .text(PX + 30, PY + 604, 'BALL & CABINET SKINS', {
        fontFamily: 'LilitaOne',
        fontSize: '18px',
        color: '#8a6d5c',
      });
    const owned = new Set(this.meta?.unlocks ?? []);
    const selected = localStorage.getItem('skin.selected') ?? '';
    SKINS.forEach((skin, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const x = PX + 30 + col * ((PANEL_W - 60) / 3);
      const y = PY + 636 + row * 84;
      const w = (PANEL_W - 60) / 3 - 12;
      const has = owned.has(skin.id);
      const isSel = selected === skin.id;
      const g = this.add.graphics();
      g.fillStyle(has ? 0xd8ecfa : 0xefe9f9, 1);
      g.fillRoundedRect(x, y, w, 72, 12);
      g.lineStyle(3, isSel ? 0xe8a800 : has ? 0x1670c9 : 0x2e2450, 1);
      g.strokeRoundedRect(x, y, w, 72, 12);
      this.add
        .text(x + w / 2, y + 20, skin.name, {
          fontFamily: 'LilitaOne',
          fontSize: '15px',
          color: '#2e2450',
        })
        .setOrigin(0.5);
      this.add
        .text(x + w / 2, y + 48, has ? (isSel ? 'EQUIPPED' : 'TAP TO EQUIP') : `🪙 ${skin.price}`, {
          fontFamily: 'LilitaOne',
          fontSize: '14px',
          color: has ? (isSel ? '#e8a800' : '#1670c9') : '#e8a800',
        })
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(x + w / 2, y + 36, w, 72, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on('pointerdown', () => void this.tapSkin(skin.id, has));
    });

    // Buttons
    this.drawButton(GAME_W / 2 - 150, PY + PANEL_H - 80, 'QUIT', 0xd63b3f, () => {
      this.scene.stop();
      this.data_.onQuit();
    });
    this.drawButton(GAME_W / 2 + 150, PY + PANEL_H - 80, 'RESUME', 0x28a745, () => {
      this.scene.stop();
      this.data_.onResume();
    });
  }

  private async tapSkin(id: string, ownedAlready: boolean): Promise<void> {
    if (ownedAlready) {
      const current = localStorage.getItem('skin.selected');
      localStorage.setItem('skin.selected', current === id ? '' : id);
      this.data_.onSkinChange();
      this.scene.restart({ ...this.data_, meta: this.meta });
      return;
    }
    const meta = await postUnlock(id);
    if (meta) {
      this.meta = meta;
      localStorage.setItem('skin.selected', id);
      showToast('Unlocked!');
      this.data_.onSkinChange();
      this.scene.restart({ ...this.data_, meta });
    } else {
      showToast('Not enough coins yet');
    }
  }

  private drawButton(
    cx: number,
    cy: number,
    label: string,
    color: number,
    onTap: () => void
  ): void {
    const g = this.add.graphics();
    g.fillStyle(0x2e2450, 0.5);
    g.fillRoundedRect(cx - 120, cy - 34 + 5, 240, 68, 20);
    g.fillStyle(color, 1);
    g.fillRoundedRect(cx - 120, cy - 34, 240, 68, 20);
    g.fillStyle(0xffffff, 0.22);
    g.fillRoundedRect(cx - 120, cy - 34, 240, 28, { tl: 20, tr: 20, bl: 0, br: 0 });
    this.add
      .text(cx, cy, label, {
        fontFamily: 'LilitaOne',
        fontSize: '30px',
        color: '#ffffff',
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 6);
    this.add
      .rectangle(cx, cy, 240, 68, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onTap);
  }
}
