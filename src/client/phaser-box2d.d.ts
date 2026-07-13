// phaser-box2d ships no TypeScript types and its package "main" is broken;
// we import the dist build directly. Shorthand ambient module: all exports are any.
declare module 'phaser-box2d/dist/PhaserBox2D.js';
declare module 'phaser-box2d/dist/PhaserBox2D-Debug.js';
