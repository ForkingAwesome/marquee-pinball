import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from './constants';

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
    this.load.image('loading-bg', '/art/loading-bg.png');
    this.load.image('logo', '/art/logo.png');
    this.load.image('ui-icons', '/art/ui-icons.png');
    this.load.image('mission-icons', '/art/mission-icons.png');
    this.load.image('panel-bg', '/art/panel-bg.png');
    this.load.image('floor-tile', '/art/floor-tile.png');
    this.load.image('crate', '/art/crate.png');
  }

  create(): void {
    // Backdrop
    if (this.artOk.bg && this.textures.exists('loading-bg')) {
      const img = this.add.image(GAME_W / 2, GAME_H / 2, 'loading-bg');
      const scale = Math.max(GAME_W / img.width, GAME_H / img.height);
      img.setScale(scale);
    } else {
      const g = this.add.graphics();
      g.fillGradientStyle(0x1a1038, 0x1a1038, 0x0d0621, 0x0d0621, 1);
      g.fillRect(0, 0, GAME_W, GAME_H);
      g.fillStyle(0xff2e97, 0.06);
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
          color: '#ffd319',
        })
        .setOrigin(0.5)
        .setStroke('#3a1030', 12);
      this.add
        .text(GAME_W / 2, 290, 'PINBALL', {
          fontFamily: 'LilitaOne',
          fontSize: '58px',
          color: '#ff2e97',
        })
        .setOrigin(0.5)
        .setStroke('#3a1030', 10);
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
      .setStroke('#1a1038', 8);

    // Progress bar
    const bar = this.add.graphics();
    bar.fillStyle(0x1a1038, 0.9);
    bar.fillRoundedRect(GAME_W / 2 - 220, GAME_H - 130, 440, 40, 20);
    bar.lineStyle(3, 0x00e5ff, 0.9);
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
    this.barFill.fillStyle(0xffd319, 1);
    this.barFill.fillRoundedRect(
      GAME_W / 2 - 212,
      GAME_H - 122,
      424 * Math.max(0.04, v),
      24,
      12
    );
  }
}
