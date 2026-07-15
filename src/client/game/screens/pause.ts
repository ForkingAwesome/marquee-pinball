import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from '../core/constants';
import { missionSet, MAX_SET, type MissionKind } from '../../../shared/meta';
import { box, hit, label } from '../components/ui';
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';
import type { PauseData } from '../../types';

const MISSION_ICON: Record<MissionKind, string> = {
  bumpers_total: 'icon-bumper',
  slings_total: 'icon-sling',
  rollovers_total: 'icon-star',
  score_single: 'icon-trophy',
  games_played: 'icon-ball',
  mult_reached: 'icon-star',
  challenges_posted: 'icon-challenge',
};

const PANEL_W = 620;
const PANEL_H = 980;
const PX = (GAME_W - PANEL_W) / 2;
const PY = 120;

export const pauseScene = {
  key: 'Pause',

  create(this: Phaser.Scene, data: object): void {
    const opts = data as PauseData;

    this.add
      .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x2e2450, 0.55)
      .setInteractive();

    this.add
      .image(GAME_W / 2, PY + PANEL_H / 2, 'panel-bg')
      .setDisplaySize(PANEL_W + 40, PANEL_H + 40);

    label(this, GAME_W / 2, PY + 44, 'PAUSED', 40, {
      origin: 0.5,
      stroke: ['#2e2450', 8],
    });

    const toggles: {
      icon: string;
      x: number;
      isOff: () => boolean;
      flip: () => void;
    }[] = [
      {
        icon: 'icon-sound',
        x: PX + PANEL_W - 128,
        isOff: () => sfx.muted,
        flip: () => sfx.setMuted(!sfx.muted),
      },
      {
        icon: 'icon-music',
        x: PX + PANEL_W - 56,
        isOff: () => !music.enabled,
        flip: () => music.setEnabled(!music.enabled),
      },
    ];
    for (const t of toggles) {
      this.add.image(t.x, PY + 44, t.icon).setScale(0.16);
      const slash = this.add.graphics();
      slash.lineStyle(5, 0xe23b3b, 1);
      slash.lineBetween(t.x - 16, PY + 28, t.x + 16, PY + 60);
      slash.setVisible(t.isOff());
      hit(this, t.x, PY + 44, 56, 56, () => {
        t.flip();
        slash.setVisible(t.isOff());
      });
    }

    const coins = opts.meta?.coins ?? 0;
    const setNo = opts.meta?.setNo ?? 1;
    this.add.image(PX + 46, PY + 168, 'icon-coin').setScale(0.13);
    label(this, PX + 70, PY + 154, coins.toLocaleString('en-US'), 26, {
      color: '#2e2450',
    });
    label(this, PX + PANEL_W - 64, PY + 158, `SET ${setNo}/${MAX_SET}`, 20, {
      color: '#1670c9',
      origin: [1, 0],
    });

    const set = missionSet(setNo);
    label(
      this,
      GAME_W / 2,
      PY + 206,
      `Clear all three missions: +${set.rewardCoins} coins and a better coin rate`,
      16,
      { color: '#8a6d5c', origin: [0.5, 0] }
    );

    const progress = opts.meta?.progress ?? {};
    set.missions.forEach((def, i) => {
      const done = (progress[def.id] ?? 0) >= def.target;
      const y = PY + 268 + i * 168;
      const g = this.add.graphics();
      box(
        g,
        PX + 24,
        y,
        PANEL_W - 48,
        132,
        18,
        done ? 0xd8f5dc : 0xffffff,
        0.95,
        done ? 0x28a745 : 0x2e2450
      );

      this.add.image(PX + 74, y + 66, MISSION_ICON[def.kind]).setScale(0.19);
      label(this, PX + 122, y + 22, def.label, 24, { color: '#2e2450' });

      const val = Math.min(def.target, progress[def.id] ?? 0);
      const frac = def.target > 0 ? val / def.target : 0;
      const barX = PX + 122;
      const barW = PANEL_W - 122 - 64 - 24;
      g.fillStyle(0xefe9dc, 1);
      g.fillRoundedRect(barX, y + 68, barW, 30, 15);
      g.lineStyle(3, 0x2e2450, 0.8);
      g.strokeRoundedRect(barX, y + 68, barW, 30, 15);
      if (frac > 0.03) {
        g.fillStyle(done ? 0x3ed598 : 0xffd21f, 1);
        g.fillRoundedRect(
          barX + 4,
          y + 72,
          Math.max(14, (barW - 8) * frac),
          22,
          11
        );
      }
      label(
        this,
        barX + barW / 2,
        y + 83,
        done ? 'DONE!' : `${val} / ${def.target}`,
        17,
        {
          color: '#2e2450',
          origin: 0.5,
        }
      );
    });

    const by = PY + PANEL_H - 84;
    const qg = this.add.graphics();
    qg.lineStyle(4, 0xd63b3f, 1);
    qg.strokeRoundedRect(GAME_W / 2 - 268, by - 32, 168, 64, 18);
    label(this, GAME_W / 2 - 184, by, 'QUIT', 24, {
      color: '#d63b3f',
      origin: 0.5,
    });
    hit(this, GAME_W / 2 - 184, by, 168, 64, () => {
      this.scene.stop();
      opts.onQuit();
    });

    const rg = this.add.graphics();
    box(rg, GAME_W / 2 - 76, by - 36, 344, 78, 22, 0x1c7a44);
    box(rg, GAME_W / 2 - 76, by - 40, 344, 74, 22, 0x28a745);
    box(
      rg,
      GAME_W / 2 - 76,
      by - 40,
      344,
      30,
      { tl: 22, tr: 22, bl: 0, br: 0 },
      0xffffff,
      0.25
    );
    rg.lineStyle(4, 0x2e2450, 1);
    rg.strokeRoundedRect(GAME_W / 2 - 76, by - 40, 344, 78, 22);
    label(this, GAME_W / 2 + 96, by - 2, 'RESUME', 30, {
      origin: 0.5,
      stroke: ['#1c7a44', 6],
    });
    hit(this, GAME_W / 2 + 96, by - 2, 344, 78, () => {
      this.scene.stop();
      opts.onResume();
    });
  },
};
