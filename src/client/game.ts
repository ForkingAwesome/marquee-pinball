import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { TableScene } from './game/TableScene';
import { LoadingScene } from './game/LoadingScene';
import { HomeScene } from './game/HomeScene';
import { PauseScene } from './game/PauseScene';
import { GAME_W, GAME_H } from './game/constants';

const config: Phaser.Types.Core.GameConfig = {
  type: AUTO,
  parent: 'game-container',
  backgroundColor: '#0a0a14',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: GAME_W,
    height: GAME_H,
  },
  scene: [LoadingScene, HomeScene, TableScene, PauseScene],
};

document.addEventListener('DOMContentLoaded', () => {
  void (async () => {
    try {
      await document.fonts.load('16px LilitaOne');
      await document.fonts.ready;
    } catch {
      // font is cosmetic — never block the game on it
    }
    new Game(config);
  })();
});
