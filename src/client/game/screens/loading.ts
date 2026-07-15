import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from '../core/constants';
import { ART_FILES, ICONS, artUrl } from '../render/theme';
import { label } from '../components/ui';

const TIPS = [
  'Flip late. Mid-blade hits fly hardest',
  "Today's high score owns tomorrow's marquee",
  'Roll all three lamps and the extra ball hole lights up',
  'The skill shot lives near the top of the plunger, not at full power',
  'Hit all three targets to light the lock',
  'Post a challenge and make them beat it',
  'Clear mission sets to bank more coins per game',
];

export const loadingScene = {
  key: 'Loading',

  preload(this: Phaser.Scene): void {
    for (const f of ART_FILES) {
      const sheet = 'sheet' in f ? f.sheet : null;
      if (sheet) {
        this.load.spritesheet(f.key, artUrl(f), {
          frameWidth: sheet.fw,
          frameHeight: sheet.fh,
        });
      } else {
        this.load.image(f.key, artUrl(f));
      }
    }
    for (const icon of ICONS)
      this.load.image(`icon-${icon}`, `/icons/${icon}.png`);
  },

  create(this: Phaser.Scene): void {
    const img = this.add.image(GAME_W / 2, GAME_H / 2, 'loading-bg');
    img.setScale(Math.max(GAME_W / img.width, GAME_H / img.height));

    const logo = this.add.image(GAME_W / 2, 250, 'logo');
    logo.setScale(Math.min(1, (GAME_W - 120) / logo.width));

    const tip = TIPS[Math.floor(Math.random() * TIPS.length)]!;
    label(this, GAME_W / 2, GAME_H - 190, `Tip:  ${tip}`, 22, {
      origin: 0.5,
      stroke: ['#2e2450', 8],
    })
      .setAlign('center')
      .setWordWrapWidth(GAME_W - 100);

    const bar = this.add.graphics();
    bar.fillStyle(0x2e2450, 0.9);
    bar.fillRoundedRect(GAME_W / 2 - 220, GAME_H - 130, 440, 40, 20);
    bar.lineStyle(4, 0xffffff, 0.9);
    bar.strokeRoundedRect(GAME_W / 2 - 220, GAME_H - 130, 440, 40, 20);
    const fill = this.add.graphics();

    const drawFill = (v: number) => {
      fill.clear();
      if (v <= 0.02) return;
      fill.fillStyle(0xffd21f, 1);
      fill.fillRoundedRect(
        GAME_W / 2 - 212,
        GAME_H - 122,
        424 * Math.max(0.04, v),
        24,
        12
      );
    };

    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 900,
      ease: 'Sine.easeInOut',
      onUpdate: (tw) => drawFill(tw.getValue() ?? 0),
      onComplete: () => this.scene.start('Home'),
    });
  },
};
