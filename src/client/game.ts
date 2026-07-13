import * as Phaser from 'phaser';
import { AUTO, Game } from 'phaser';
import { TableScene } from './game/TableScene';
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
  scene: [TableScene],
};

document.addEventListener('DOMContentLoaded', () => {
  new Game(config);
});
