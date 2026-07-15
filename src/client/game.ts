import * as Phaser from 'phaser';
import { tableScene } from './game/screens/table';
import { loadingScene } from './game/screens/loading';
import { homeScene } from './game/screens/home';
import { pauseScene } from './game/screens/pause';
import { GAME_W, GAME_H } from './game/core/constants';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  backgroundColor: '#0a0a14',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_W,
    height: GAME_H,
  },
  scene: [loadingScene, homeScene, tableScene, pauseScene],
};

document.addEventListener('DOMContentLoaded', () => {
  void (async () => {
    await document.fonts.load('16px LilitaOne');
    await document.fonts.ready;
    new Phaser.Game(config);
  })();
});
