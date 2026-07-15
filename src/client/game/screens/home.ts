import * as Phaser from 'phaser';
import { GAME_W, GAME_H } from '../core/constants';
import { MAPS, mapById } from '../../../shared/maps';
import { SKINS, type MetaState } from '../../../shared/meta';
import { fetchInit, fetchMeta, postUnlock } from '../../net';
import type { InitResponse } from '../../../shared/api';
import { navigateTo, showToast } from '@devvit/web/client';
import { sfx } from '../audio/sfx';
import { music } from '../audio/music';
import { box, hit, label } from '../components/ui';

const CARD = { x: 84, w: 552 };
const INK = '#2e2450';

let s: Phaser.Scene;
let meta: MetaState | null = null;
let init: InitResponse | null = null;
let coinValue: Phaser.GameObjects.Text;
let bestValue: Phaser.GameObjects.Text;
let marqueeLine: Phaser.GameObjects.Text;
let sheet: Phaser.GameObjects.Container | null = null;
let settingsBox: Phaser.GameObjects.Container | null = null;

export const homeScene = {
  key: 'Home',

  create(this: Phaser.Scene): void {
    s = this;
    sheet = null;
    settingsBox = null;

    const img = s.add.image(GAME_W / 2, GAME_H / 2, 'loading-bg');
    img.setScale(Math.max(GAME_W / img.width, GAME_H / img.height));
    const grad = s.add.graphics();
    grad.fillGradientStyle(
      0x2e2450,
      0x2e2450,
      0x2e2450,
      0x2e2450,
      0.55,
      0.55,
      0,
      0
    );
    grad.fillRect(0, 0, GAME_W, 130);
    grad.fillGradientStyle(
      0x2e2450,
      0x2e2450,
      0x2e2450,
      0x2e2450,
      0,
      0,
      0.65,
      0.65
    );
    grad.fillRect(0, GAME_H - 240, GAME_W, 240);

    s.input.on('pointerdown', () => music.start());

    chip(16, 18, 76, openSettings, 'gear');
    bestValue = chip(108, 18, 170, null, 'star', '—');
    coinValue = chip(
      GAME_W - 216,
      18,
      200,
      () => openSheet('boards'),
      'coin',
      '…',
      true
    );

    const logo = s.add.image(GAME_W / 2, 240, 'logo');
    logo.setScale(Math.min(0.78, (GAME_W - 160) / logo.width));
    s.tweens.add({
      targets: logo,
      y: 232,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    marqueeLine = label(s, GAME_W / 2, 440, '', 17, {
      color: '#fff6e6',
      origin: 0.5,
      stroke: [INK, 6],
    });

    const tap = label(s, GAME_W / 2, 880, 'TAP TO PLAY', 46, {
      origin: 0.5,
      stroke: [INK, 10],
    });
    s.tweens.add({
      targets: tap,
      scale: 1.07,
      alpha: 0.85,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const playZone = s.add
      .rectangle(GAME_W / 2, 660, GAME_W, 620, 0xffffff, 0.001)
      .setInteractive();
    playZone.on('pointerup', () => {
      if (!sheet && !settingsBox) s.scene.start('Table', { mode: 'daily' });
    });

    tile(GAME_W / 2 - 240, GAME_H - 128, 'BOARDS', 0, () =>
      openSheet('boards')
    );
    tile(GAME_W / 2, GAME_H - 128, 'BALLS', 1, () => openSheet('balls'));
    tile(GAME_W / 2 + 240, GAME_H - 128, 'TOP', 2, () => openSheet('top'));

    const kb = s.input.keyboard;
    if (kb) {
      kb.on('keydown-ENTER', () => s.scene.start('Table', { mode: 'daily' }));
      kb.on('keydown-F', () =>
        s.scene.start('Table', {
          mode: 'free',
          mapId: mapById(localStorage.getItem('map.selected')).id,
        })
      );
      kb.on('keydown-B', () => openSheet('boards'));
      kb.on('keydown-S', () => openSettings());
      kb.on('keydown-ESC', () => {
        closeSheet();
        closeSettings();
      });
      kb.on('keydown', () => music.start());
    }

    void loadData();
  },
};

async function loadData(): Promise<void> {
  [meta, init] = await Promise.all([fetchMeta(), fetchInit()]);
  coinValue.setText((meta?.coins ?? 0).toLocaleString('en-US'));
  bestValue.setText(init?.myBest ? init.myBest.toLocaleString('en-US') : '0');
  if (init?.marquee) {
    const spot =
      init.marquee.spotlight?.kind === 'subreddit'
        ? ` · shining on r/${init.marquee.spotlight.value}`
        : '';
    marqueeLine.setText(
      `Marquee: u/${init.marquee.username} · ${init.marquee.score.toLocaleString('en-US')}${spot}`
    );
  } else if (init) {
    marqueeLine.setText('Marquee unclaimed — top the board to own it');
  }
}

function chip(
  x: number,
  y: number,
  w: number,
  onTap: (() => void) | null,
  icon: 'coin' | 'gear' | 'star',
  value?: string,
  plus = false
): Phaser.GameObjects.Text {
  s.add.nineslice(x + w / 2, y + 28, 'navbar-pill', undefined, w, 56, 36, 36);
  const iconX = value === undefined ? x + w / 2 : x + 32;
  s.add.image(iconX, y + 28, `icon-${icon}`).setScale(0.2);
  const t = label(
    s,
    x + 44 + (w - 44 - (plus ? 46 : 10)) / 2,
    y + 28,
    value ?? '',
    23,
    {
      origin: 0.5,
      stroke: ['#1a1433', 4],
    }
  );
  if (plus) {
    const pg = s.add.graphics();
    pg.fillStyle(0xffd21f, 1);
    pg.fillCircle(x + w - 24, y + 28, 16);
    pg.lineStyle(3, 0x2e2450, 1);
    pg.strokeCircle(x + w - 24, y + 28, 16);
    label(s, x + w - 24, y + 27, '+', 24, { color: INK, origin: 0.5 });
  }
  if (onTap) hit(s, x + w / 2, y + 28, w, 56, onTap);
  return t;
}

function tile(
  cx: number,
  cy: number,
  text: string,
  frame: number,
  onTap: () => void
): void {
  s.add.image(cx, cy + 16, 'nav-tiles', frame).setDisplaySize(400, 400);
  label(s, cx, cy + 72, text, 26, {
    color: '#ffd21f',
    origin: 0.5,
    stroke: [INK, 8],
  });
  hit(s, cx, cy, 170, 230, onTap);
}

function closeSettings(): void {
  settingsBox?.destroy();
  settingsBox = null;
}

function modalCard(
  title: string,
  titleSize: number,
  y: number,
  h: number,
  innerH: number
): Phaser.GameObjects.Container {
  closeSheet();
  closeSettings();
  const c = s.add.container(0, 0);
  settingsBox = c;

  const scrim = s.add
    .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x1a1433, 0.6)
    .setInteractive();
  scrim.on('pointerup', closeSettings);
  c.add(scrim);

  const { x, w } = CARD;
  const g = s.add.graphics();
  box(g, x + 8, y + 10, w, h, 36, 0x1a1433, 0.35);
  g.fillGradientStyle(0xaedcf5, 0xaedcf5, 0x8ec6ea, 0x8ec6ea, 1);
  g.fillRoundedRect(x, y, w, h, 36);
  g.lineStyle(5, 0x2e2450, 1);
  g.strokeRoundedRect(x, y, w, h, 36);
  box(g, x + 24, y + 92, w - 48, innerH, 24, 0xddf1fc, 0.95);
  c.add(g);
  c.add(
    s.add
      .rectangle(x + w / 2, y + h / 2, w, h, 0xffffff, 0.001)
      .setInteractive()
  );
  c.add(
    label(s, GAME_W / 2, y + 48, title, titleSize, {
      origin: 0.5,
      stroke: [INK, 10],
    })
  );
  return c;
}

function openSettings(): void {
  const top = 300;
  const h = 592;
  const c = modalCard('Settings', 44, top, h, h - 130);

  const dash = (y: number) => {
    const dg = s.add.graphics();
    dg.fillStyle(0x8fa6d8, 0.9);
    for (let x = CARD.x + 44; x < CARD.x + CARD.w - 56; x += 30) {
      dg.fillRoundedRect(x, y, 18, 4, 2);
    }
    c.add(dg);
  };
  dash(top + 118);
  dash(top + h - 88);

  const row = (
    cy: number,
    kind: 'music' | 'sfx' | 'chat',
    title: string,
    sub: () => string,
    onTap: () => void,
    isOff?: () => boolean
  ) => {
    const ix = CARD.x + 76;
    c.add(
      s.add
        .image(ix, cy, `icon-${kind === 'sfx' ? 'sound' : kind}`)
        .setDisplaySize(76, 76)
    );
    const slash = s.add.graphics();
    slash.lineStyle(7, 0xe23b3b, 1);
    slash.lineBetween(ix - 34, cy - 34, ix + 34, cy + 34);
    slash.setVisible(isOff ? isOff() : false);
    c.add(slash);

    c.add(label(s, CARD.x + 138, cy - 26, title, 29, { color: '#3f51a8' }));
    const subT = label(s, CARD.x + 138, cy + 8, sub(), 18, {
      color: '#7a8fd0',
    });
    c.add(subT);
    c.add(
      hit(s, CARD.x + CARD.w / 2, cy, CARD.w - 60, 96, () => {
        onTap();
        subT.setText(sub());
        if (isOff) slash.setVisible(isOff());
      })
    );
  };

  const rowY = top + 186;
  row(
    rowY,
    'music',
    'Music',
    () => (music.enabled ? 'On' : 'Off'),
    () => {
      music.setEnabled(!music.enabled);
      if (music.enabled) music.start();
    },
    () => !music.enabled
  );
  row(
    rowY + 108,
    'sfx',
    'Sound FX',
    () => (sfx.muted ? 'Off' : 'On'),
    () => {
      sfx.unlock();
      sfx.setMuted(!sfx.muted);
    },
    () => sfx.muted
  );
  row(
    rowY + 216,
    'chat',
    'Community',
    () => 'Feedback & bug reports',
    () => navigateTo('https://www.reddit.com/r/MarqueePinball/')
  );

  c.add(
    label(s, CARD.x + CARD.w - 40, top + h - 52, 'v1.0 · Marquee Pinball', 16, {
      color: '#6f86c8',
      origin: [1, 0.5],
    })
  );

  const bx = CARD.x + CARD.w - 22;
  const by = top + 10;
  const xg = s.add.graphics();
  xg.fillStyle(0x2e2450, 1);
  xg.fillCircle(bx + 3, by + 5, 32);
  xg.fillStyle(0xffffff, 1);
  xg.fillCircle(bx, by, 30);
  xg.fillStyle(0xe23b3b, 1);
  xg.fillCircle(bx, by, 24);
  c.add(xg);
  c.add(label(s, bx, by - 1, '✕', 30, { origin: 0.5 }));
  c.add(
    s.add
      .circle(bx, by, 34, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .on('pointerup', closeSettings)
  );
}

function closeSheet(): void {
  sheet?.destroy();
  sheet = null;
}

function openSheet(kind: 'boards' | 'balls' | 'top'): void {
  closeSheet();
  const c = s.add.container(0, 0);
  sheet = c;

  const scrim = s.add
    .rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x1a1433, 0.55)
    .setInteractive();
  scrim.on('pointerup', closeSheet);
  c.add(scrim);

  const PH = 900;
  const py = GAME_H - PH - 20;
  const p = s.add.image(GAME_W / 2, py + PH / 2, 'panel-bg');
  p.setDisplaySize(660, PH + 30);
  c.add(p);
  c.add(
    s.add
      .rectangle(GAME_W / 2, py + PH / 2, 620, PH - 20, 0xffffff, 0.001)
      .setInteractive()
  );

  const title = { boards: 'BOARDS', balls: 'BALLS', top: "TODAY'S TOP" }[kind];
  c.add(
    label(s, GAME_W / 2, py + 66, title, 34, { origin: 0.5, stroke: [INK, 8] })
  );
  const closeBtn = label(s, GAME_W / 2 + 280, py + 66, '✕', 30, {
    color: '#fff6e6',
    origin: 0.5,
  }).setInteractive({ useHandCursor: true });
  closeBtn.on('pointerup', closeSheet);
  c.add(closeBtn);

  if (kind === 'boards') fillBoards(c, py);
  if (kind === 'balls') fillBalls(c, py);
  if (kind === 'top') fillTop(c, py);

  c.setPosition(0, 60).setAlpha(0);
  s.tweens.add({
    targets: c,
    y: 0,
    alpha: 1,
    duration: 180,
    ease: 'Cubic.easeOut',
  });
}

function fillBoards(c: Phaser.GameObjects.Container, py: number): void {
  const owned = new Set(meta?.unlocks ?? ['map-boardwalk']);
  const sel = mapById(localStorage.getItem('map.selected'));
  MAPS.forEach((m, i) => {
    const y = py + 150 + i * 118;
    const has = owned.has(m.id) || m.price === 0;
    const isSel = sel.id === m.id;
    const g = s.add.graphics();
    box(
      g,
      GAME_W / 2 - 290,
      y - 48,
      580,
      100,
      18,
      has ? 0xffffff : 0xe6def5,
      0.92,
      isSel ? 0xe8a800 : 0x2e2450
    );
    c.add(g);
    c.add(
      label(s, GAME_W / 2 - 264, y - 32, m.name.toUpperCase(), 24, {
        color: INK,
      })
    );
    c.add(label(s, GAME_W / 2 - 264, y + 2, m.blurb, 14, { color: '#6a5f85' }));
    c.add(
      label(
        s,
        GAME_W / 2 + 264,
        y - 18,
        has ? (isSel ? '★ SELECTED' : 'SELECT') : `${m.price} COINS`,
        18,
        {
          color: has && !isSel ? '#1670c9' : '#e8a800',
          origin: [1, 0],
        }
      )
    );
    c.add(
      hit(
        s,
        GAME_W / 2,
        y + 2,
        580,
        100,
        () => void tapItem(m.id, m.price, has, 'map')
      )
    );
  });

  const btn = s.add.graphics();
  const by = py + 150 + MAPS.length * 118 + 8;
  box(btn, GAME_W / 2 - 220, by - 34, 440, 74, 20, 0x28a745);
  box(
    btn,
    GAME_W / 2 - 220,
    by - 34,
    440,
    30,
    { tl: 20, tr: 20, bl: 0, br: 0 },
    0xffffff,
    0.22
  );
  btn.lineStyle(4, 0x2e2450, 1);
  btn.strokeRoundedRect(GAME_W / 2 - 220, by - 34, 440, 74, 20);
  c.add(btn);
  c.add(
    label(s, GAME_W / 2, by + 3, `PLAY ${sel.name.toUpperCase()}`, 26, {
      origin: 0.5,
      stroke: [INK, 6],
    })
  );
  c.add(
    hit(s, GAME_W / 2, by + 3, 440, 74, () =>
      s.scene.start('Table', { mode: 'free', mapId: sel.id })
    )
  );
}

function fillBalls(c: Phaser.GameObjects.Container, py: number): void {
  const owned = new Set(meta?.unlocks ?? []);
  const selBall = localStorage.getItem('skin.ball') ?? '';
  const selCab = localStorage.getItem('skin.cab') ?? '';
  const balls = [
    { id: '', name: 'Chrome Classic', price: 0, ballTint: 0xffffff },
    ...SKINS.filter((k) => k.kind === 'ball'),
  ];
  const cabs = SKINS.filter((k) => k.kind === 'palette');

  let y = py + 140;
  const row = (
    item: { id: string; name: string; price: number; ballTint?: number },
    isSel: boolean,
    kind: 'ball' | 'cab'
  ) => {
    const has = item.price === 0 || owned.has(item.id);
    const g = s.add.graphics();
    box(
      g,
      GAME_W / 2 - 280,
      y - 40,
      560,
      84,
      16,
      has ? 0xffffff : 0xe6def5,
      0.92,
      isSel ? 0xe8a800 : 0x2e2450
    );
    c.add(g);
    if (kind === 'ball') {
      const img = s.add
        .image(GAME_W / 2 - 232, y + 2, 'ball')
        .setDisplaySize(52, 52);
      if (item.ballTint && item.ballTint !== 0xffffff)
        img.setTint(item.ballTint);
      c.add(img);
    }
    c.add(
      label(
        s,
        GAME_W / 2 - (kind === 'ball' ? 190 : 254),
        y + 2,
        item.name,
        22,
        {
          color: INK,
          origin: [0, 0.5],
        }
      )
    );
    if (has) {
      c.add(
        label(s, GAME_W / 2 + 254, y + 2, isSel ? '★ ON' : 'EQUIP', 19, {
          color: isSel ? '#e8a800' : '#1670c9',
          origin: [1, 0.5],
        })
      );
    } else {
      c.add(s.add.image(GAME_W / 2 + 176, y + 2, 'icon-coin').setScale(0.1));
      c.add(
        label(
          s,
          GAME_W / 2 + 254,
          y + 2,
          item.price.toLocaleString('en-US'),
          19,
          {
            color: '#e8a800',
            origin: [1, 0.5],
          }
        )
      );
    }
    c.add(
      hit(
        s,
        GAME_W / 2,
        y + 2,
        560,
        84,
        () => void tapItem(item.id, item.price, has, kind)
      )
    );
    y += 96;
  };

  for (const b of balls) row(b, selBall === b.id, 'ball');

  c.add(
    label(s, GAME_W / 2, y - 6, '— CABINETS —', 18, {
      color: '#fff6e6',
      origin: 0.5,
      stroke: [INK, 5],
    })
  );
  y += 34;
  for (const k of cabs) row(k, selCab === k.id, 'cab');
}

function fillTop(c: Phaser.GameObjects.Container, py: number): void {
  const rows = init?.top ?? [];
  if (!rows.length) {
    c.add(
      label(
        s,
        GAME_W / 2,
        py + 320,
        'No scores yet today.\nBe the first on the board!',
        24,
        {
          color: '#fff6e6',
          origin: 0.5,
          stroke: [INK, 6],
        }
      ).setAlign('center')
    );
    return;
  }
  rows.slice(0, 10).forEach((e, i) => {
    const y = py + 150 + i * 66;
    c.add(
      label(s, GAME_W / 2 - 270, y, `#${e.rank}`, 22, { color: '#e8a800' })
    );
    c.add(label(s, GAME_W / 2 - 195, y, `u/${e.username}`, 22, { color: INK }));
    c.add(
      label(s, GAME_W / 2 + 264, y, e.score.toLocaleString('en-US'), 22, {
        color: INK,
        origin: [1, 0],
      })
    );
  });
}

async function tapItem(
  id: string,
  price: number,
  ownedAlready: boolean,
  kind: 'map' | 'ball' | 'cab'
): Promise<void> {
  const storeKey =
    kind === 'map'
      ? 'map.selected'
      : kind === 'ball'
        ? 'skin.ball'
        : 'skin.cab';
  const reopen: 'boards' | 'balls' = kind === 'map' ? 'boards' : 'balls';
  if (ownedAlready || price === 0) {
    localStorage.setItem(storeKey, id);
    openSheet(reopen);
    return;
  }
  const next = await postUnlock(id);
  if (!next) {
    showToast('Not enough coins yet — play to earn!');
    return;
  }
  meta = next;
  localStorage.setItem(storeKey, id);
  coinValue.setText(next.coins.toLocaleString('en-US'));
  showToast('Unlocked!');
  openSheet(reopen);
}
