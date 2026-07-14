import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from './constants';
import { ART_FILES, artUrl } from './theme';

// Loading screen: full-bleed art (when the generated asset exists) with logo,
// rotating tip, and a chunky progress bar. Falls back to a drawn gradient so
// the game never blocks on missing art.
const TIPS = [
  'Flip late — mid-blade hits launch hardest',
  "Today's high score owns tomorrow's marquee",
  'Light all three top lanes to raise your multiplier',
  'Full plunger power orbits the whole table',
  'Post a challenge and make them beat it',
  'Mission sets raise your coin multiplier forever',
];

export class LoadingScene extends Phaser.Scene {
  private barFill!: Phaser.GameObjects.Graphics;
  private artOk = { bg: true, logo: true };

  constructor() {
    super('Loading');
  }

  preload(): void {
    this.load.on('loaderror', (file: Phaser.Loader.File) => {
      if (file.key === 'loading-bg') this.artOk.bg = false;
      if (file.key === 'logo') this.artOk.logo = false;
    });
    for (const f of ART_FILES) {
      const sheet = 'sheet' in f ? f.sheet : null;
      if (sheet) {
        this.load.spritesheet(f.key, artUrl(f), { frameWidth: sheet.fw, frameHeight: sheet.fh });
      } else {
        this.load.image(f.key, artUrl(f));
      }
    }
  }

  create(): void {
    // Backdrop
    if (this.artOk.bg && this.textures.exists('loading-bg')) {
      const img = this.add.image(GAME_W / 2, GAME_H / 2, 'loading-bg');
      const scale = Math.max(GAME_W / img.width, GAME_H / img.height);
      img.setScale(scale);
    } else {
      const g = this.add.graphics();
      g.fillGradientStyle(0x4ec0f0, 0x4ec0f0, 0xbfe9ff, 0xbfe9ff, 1);
      g.fillRect(0, 0, GAME_W, GAME_H);
      g.fillStyle(0xffffff, 0.8);
      g.fillEllipse(180, 220, 220, 90);
      g.fillEllipse(560, 340, 260, 100);
      g.fillStyle(0xffd21f, 0.25);
      g.fillEllipse(GAME_W / 2, GAME_H * 0.62, 620, 420);
    }

    // Logo
    if (this.artOk.logo && this.textures.exists('logo')) {
      const logo = this.add.image(GAME_W / 2, 250, 'logo');
      logo.setScale(Math.min(1, (GAME_W - 120) / logo.width));
    } else {
      this.add
        .text(GAME_W / 2, 210, 'MARQUEE', {
          fontFamily: 'LilitaOne',
          fontSize: '84px',
          color: '#ffd21f',
        })
        .setOrigin(0.5)
        .setStroke('#2e2450', 12);
      this.add
        .text(GAME_W / 2, 290, 'PINBALL', {
          fontFamily: 'LilitaOne',
          fontSize: '58px',
          color: '#ff5a5f',
        })
        .setOrigin(0.5)
        .setStroke('#2e2450', 10);
    }

    // Tip
    const tip = TIPS[Math.floor(Math.random() * TIPS.length)]!;
    this.add
      .text(GAME_W / 2, GAME_H - 190, `Tip:  ${tip}`, {
        fontFamily: 'LilitaOne',
        fontSize: '22px',
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: GAME_W - 100 },
      })
      .setOrigin(0.5)
      .setStroke('#2e2450', 8);

    // Progress bar
    const bar = this.add.graphics();
    bar.fillStyle(0x2e2450, 0.9);
    bar.fillRoundedRect(GAME_W / 2 - 220, GAME_H - 130, 440, 40, 20);
    bar.lineStyle(4, 0xffffff, 0.9);
    bar.strokeRoundedRect(GAME_W / 2 - 220, GAME_H - 130, 440, 40, 20);
    this.barFill = this.add.graphics();

    // Assets are local so loading is instant — animate a short fill so the
    // screen registers, then hand off to the table.
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 900,
      ease: 'Sine.easeInOut',
      onUpdate: (tw) => this.drawFill(tw.getValue() ?? 0),
      onComplete: () => this.scene.start('Table'),
    });
  }

  private drawFill(v: number): void {
    this.barFill.clear();
    if (v <= 0.02) return;
    this.barFill.fillStyle(0xffd21f, 1);
    this.barFill.fillRoundedRect(
      GAME_W / 2 - 212,
      GAME_H - 122,
      424 * Math.max(0.04, v),
      24,
      12
    );
  }
}
