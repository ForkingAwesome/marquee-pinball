import * as THREE from 'three';
import {
  buildWalls,
  RAIL_PATHS,
  BUMPERS,
  ROLLOVERS,
  HOLES,
  TARGETS,
  SLINGS,
  POSTS,
  SPINNER,
  FLIPPER,
  PLUNGER,
  GAME_W,
  GAME_H,
} from '../../src/client/game/core/constants';
import { project } from '../../src/client/game/render/projection';

const SS = 2;

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
});
renderer.setSize(GAME_W * SS, GAME_H * SS, true);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x191430);

const camera = new THREE.OrthographicCamera(0, GAME_W, 0, -GAME_H, 0.1, 4000);
camera.position.set(0, 0, 1200);

const amb = new THREE.AmbientLight(0xfff1dd, 0.75);
scene.add(amb);
const sun = new THREE.DirectionalLight(0xffffff, 1.9);
sun.position.set(160, -300, 760);
sun.target.position.set(400, -760, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -760;
sun.shadow.camera.right = 760;
sun.shadow.camera.top = 900;
sun.shadow.camera.bottom = -900;
sun.shadow.camera.near = 100;
sun.shadow.camera.far = 2600;
sun.shadow.radius = 5;
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0xbdd8ff, 0.35);
fill.position.set(-300, -900, 500);
scene.add(fill);

function warp(x: number, y: number, z = 0): THREE.Vector3 {
  const p = project(x, y);
  return new THREE.Vector3(p.x, -p.y, z);
}
function kAt(x: number, y: number): number {
  return project(x, y).k;
}
function avgK(pts: [number, number][]): number {
  return pts.reduce((s, p) => s + kAt(p[0], p[1]), 0) / pts.length;
}

const MAT = {
  railRed: new THREE.MeshPhysicalMaterial({
    color: 0xe04340,
    roughness: 0.38,
    clearcoat: 1,
    clearcoatRoughness: 0.28,
  }),
  skirt: new THREE.MeshStandardMaterial({ color: 0x241c48, roughness: 0.95 }),
  bulb: new THREE.MeshStandardMaterial({
    color: 0xffd21f,
    emissive: 0xffa41e,
    emissiveIntensity: 0.85,
    roughness: 0.25,
  }),
  purple: new THREE.MeshPhysicalMaterial({
    color: 0x8f5bff,
    roughness: 0.4,
    clearcoat: 0.9,
    clearcoatRoughness: 0.3,
  }),
  mint: new THREE.MeshPhysicalMaterial({
    color: 0x3ed598,
    roughness: 0.45,
    clearcoat: 0.7,
    clearcoatRoughness: 0.35,
  }),
  steel: new THREE.MeshStandardMaterial({
    color: 0xb9bfca,
    metalness: 0.65,
    roughness: 0.42,
  }),
  gold: new THREE.MeshStandardMaterial({
    color: 0xd8b25a,
    metalness: 0.8,
    roughness: 0.35,
  }),
  hole: new THREE.MeshBasicMaterial({ color: 0x14101f }),
  holeRim: new THREE.MeshStandardMaterial({ color: 0x3a2b20, roughness: 0.9 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xfff6e6, roughness: 0.6 }),
  navyFlat: new THREE.MeshStandardMaterial({ color: 0x2e2450, roughness: 0.9 }),
};

const texLoader = new THREE.TextureLoader();
const deckTex = texLoader.load('/art/sunny/deck-tile.jpg', render);
deckTex.wrapS = deckTex.wrapT = THREE.RepeatWrapping;
deckTex.colorSpace = THREE.SRGBColorSpace;

{
  const nx = 48;
  const ny = 90;
  const x0 = -30;
  const x1 = 750;
  const y0 = -60;
  const y1 = 1340;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const tx = x0 + ((x1 - x0) * i) / nx;
      const ty = y0 + ((y1 - y0) * j) / ny;
      const w = warp(tx, ty, 0);
      pos.push(w.x, w.y, 0);
      uv.push(tx / 96, ty / 96);
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const deck = new THREE.Mesh(
    g,
    new THREE.MeshStandardMaterial({
      map: deckTex,
      color: 0xe8b070,
      roughness: 0.85,
    })
  );
  deck.receiveShadow = true;
  scene.add(deck);
}

{
  const outer = buildWalls().find((w) => w.role === 'outer')!;
  const shape = new THREE.Shape();
  shape.moveTo(-40, 60);
  shape.lineTo(GAME_W + 40, 60);
  shape.lineTo(GAME_W + 40, -GAME_H - 60);
  shape.lineTo(-40, -GAME_H - 60);
  shape.closePath();
  const holePath = new THREE.Path();
  outer.pts.forEach(([x, y], i) => {
    const w = warp(x, y);
    if (i === 0) holePath.moveTo(w.x, w.y);
    else holePath.lineTo(w.x, w.y);
  });
  holePath.closePath();
  shape.holes.push(holePath);
  const mesh = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshStandardMaterial({ color: 0x232042, roughness: 0.92 })
  );
  mesh.position.z = 0.5;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

function tubeAlong(
  tablePts: [number, number][],
  radius: number,
  mat: THREE.Material,
  opts: { closed?: boolean; z?: number; skirt?: boolean; bulbs?: number } = {}
): void {
  const k = avgK(tablePts);
  const r = radius * k;
  const z = (opts.z ?? r + 3) * k;
  const pts3 = tablePts.map(([x, y]) => warp(x, y, z));
  const curve = new THREE.CatmullRomCurve3(
    pts3,
    opts.closed ?? false,
    'centripetal'
  );
  const segs = Math.max(32, tablePts.length * 8);
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, segs, r, 12, opts.closed),
    mat
  );
  tube.castShadow = true;
  scene.add(tube);

  if (opts.skirt !== false) {
    const skirtPts = tablePts.map(([x, y]) => warp(x, y, z * 0.35));
    const skirtCurve = new THREE.CatmullRomCurve3(
      skirtPts,
      opts.closed ?? false,
      'centripetal'
    );
    const skirt = new THREE.Mesh(
      new THREE.TubeGeometry(skirtCurve, segs, r * 1.35, 10, opts.closed),
      MAT.skirt
    );
    skirt.scale.z = 0.45;
    skirt.castShadow = true;
    scene.add(skirt);
  }

  if (opts.bulbs) {
    const n = Math.max(4, Math.round(curve.getLength() / opts.bulbs));
    const bulbGeo = new THREE.SphereGeometry(4.6 * k, 12, 12);
    for (let i = 0; i <= n; i++) {
      const p = curve.getPointAt(Math.min(1, i / n));
      const bulb = new THREE.Mesh(bulbGeo, MAT.bulb);
      bulb.position.set(p.x, p.y, p.z + r * 0.9);
      scene.add(bulb);
    }
  }
}

const walls = buildWalls();
const byRole = new Map(walls.map((w) => [w.role ?? '', w]));

tubeAlong(byRole.get('outer')!.pts, 9, MAT.railRed, {
  closed: true,
  bulbs: 54,
});
tubeAlong(byRole.get('guideL')!.pts, 8, MAT.railRed, { closed: true });
tubeAlong(byRole.get('guideR')!.pts, 8, MAT.railRed, { closed: true });
tubeAlong(RAIL_PATHS.shooter!.pts, 8, MAT.railRed, { bulbs: 56 });
tubeAlong(RAIL_PATHS.arch!.pts, 7, MAT.railRed, { bulbs: 48 });
tubeAlong(byRole.get('colU')!.pts, 6, MAT.railRed, {
  closed: true,
  skirt: false,
});

{
  const gate = byRole.get('gate')!;
  tubeAlong(gate.pts, 3, MAT.gold, { skirt: false, z: 14 });
  const hinge = warp(gate.pts[0]![0], gate.pts[0]![1], 15);
  const k = kAt(gate.pts[0]![0], gate.pts[0]![1]);
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(6 * k, 12, 12),
    MAT.gold
  );
  knob.position.copy(hinge);
  scene.add(knob);
}

for (const s of SLINGS) {
  const k = avgK(s.pts);
  const shape = new THREE.Shape();
  s.pts.forEach(([x, y], i) => {
    const w = warp(x, y);
    if (i === 0) shape.moveTo(w.x, w.y);
    else shape.lineTo(w.x, w.y);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 12 * k,
    bevelEnabled: false,
  });
  const mesh = new THREE.Mesh(geo, MAT.mint);
  mesh.castShadow = true;
  scene.add(mesh);
  tubeAlong([s.pts[0]!, s.pts[1]!], 5, MAT.railRed, { skirt: false, z: 13 });
}

function stripedTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.translate(128, 128);
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#e04340' : '#fff3dc';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 128, (i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#2e2450';
  ctx.beginPath();
  ctx.arc(0, 0, 128, 0, Math.PI * 2);
  ctx.lineWidth = 18;
  ctx.strokeStyle = '#2e2450';
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const stripeTex = stripedTexture();
for (const b of BUMPERS) {
  const k = kAt(b.x, b.y);
  const w = warp(b.x, b.y);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(b.r * k, (b.r + 4) * k, 5 * k, 32),
    MAT.navyFlat
  );
  base.rotation.x = Math.PI / 2;
  base.position.set(w.x, w.y, 3 * k);
  base.castShadow = true;
  scene.add(base);
  const top = new THREE.Mesh(
    new THREE.CircleGeometry(b.r * k, 32),
    new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.55 })
  );
  top.position.set(w.x, w.y, 5.6 * k);
  scene.add(top);
}

for (const h of HOLES) {
  const k = kAt(h.x, h.y);
  const w = warp(h.x, h.y);
  const rim = new THREE.Mesh(
    new THREE.RingGeometry(h.r * k, (h.r + 4) * k, 28),
    MAT.holeRim
  );
  rim.position.set(w.x, w.y, 0.8);
  scene.add(rim);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(h.r * k, 28), MAT.hole);
  hole.position.set(w.x, w.y, 0.9);
  hole.scale.y = 0.86;
  scene.add(hole);
}

for (const r of ROLLOVERS) {
  const k = kAt(r.x, r.y);
  const w = warp(r.x, r.y);
  const socket = new THREE.Mesh(
    new THREE.CircleGeometry(r.r * 0.62 * k, 24),
    MAT.cream
  );
  socket.position.set(w.x, w.y, 0.8);
  socket.scale.y = 0.85;
  scene.add(socket);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r.r * 0.62 * k, r.r * 0.78 * k, 24),
    MAT.navyFlat
  );
  ring.position.set(w.x, w.y, 0.85);
  ring.scale.y = 0.85;
  scene.add(ring);
}

for (const t of TARGETS.spots) {
  const k = kAt(t.x, t.y);
  const w = warp(t.x, t.y);
  const slot = new THREE.Mesh(
    new THREE.PlaneGeometry(TARGETS.wPx * k, TARGETS.hPx * k),
    new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 0.95 })
  );
  slot.position.set(w.x, w.y, 0.7);
  scene.add(slot);
}

for (const p of POSTS) {
  const k = kAt(p.x, p.y);
  const w = warp(p.x, p.y);
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(p.r * k, (p.r + 2) * k, 20 * k, 20),
    MAT.railRed
  );
  post.rotation.x = Math.PI / 2;
  post.position.set(w.x, w.y, 10 * k);
  post.castShadow = true;
  scene.add(post);
  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(p.r * 0.55 * k, 14, 14),
    MAT.bulb
  );
  cap.position.set(w.x, w.y, 21 * k);
  scene.add(cap);
}

{
  const k = kAt(SPINNER.x, SPINNER.y);
  const w = warp(SPINNER.x, SPINNER.y);
  const bar = new THREE.Mesh(
    new THREE.BoxGeometry(SPINNER.r * 2 * k, 7 * k, 2.5 * k),
    MAT.gold
  );
  bar.position.set(w.x, w.y, 11 * k);
  bar.castShadow = true;
  scene.add(bar);
}

for (const [pivot, dir] of [
  [FLIPPER.leftPivotPx, 1],
  [FLIPPER.rightPivotPx, -1],
] as const) {
  const a = FLIPPER.restAngle;
  const tip: [number, number] = [
    pivot.x + dir * FLIPPER.lengthPx * Math.cos(a),
    pivot.y + FLIPPER.lengthPx * Math.sin(a),
  ];
  tubeAlong([[pivot.x, pivot.y], tip], FLIPPER.radiusPx * 0.9, MAT.steel, {
    skirt: false,
    z: 4,
  });
}

{
  const k = kAt(PLUNGER.ballRestPx.x, PLUNGER.floorTopY);
  const w = warp(PLUNGER.ballRestPx.x, PLUNGER.floorTopY + 24);
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(42 * k, 10 * k, 6 * k),
    MAT.steel
  );
  plate.position.set(w.x, w.y, 3 * k);
  plate.castShadow = true;
  scene.add(plate);
  const pocket = new THREE.Mesh(
    new THREE.CircleGeometry(16 * k, 20),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.22,
    })
  );
  const pw = warp(PLUNGER.ballRestPx.x, PLUNGER.ballRestPx.y + 8);
  pocket.position.set(pw.x, pw.y, 0.6);
  pocket.scale.y = 0.7;
  scene.add(pocket);
}

function chevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.strokeStyle = '#ffd21f';
  ctx.lineWidth = 20;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 3; i++) {
    const y = 200 - i * 70;
    ctx.beginPath();
    ctx.moveTo(20, y + 28);
    ctx.lineTo(64, y - 14);
    ctx.lineTo(108, y + 28);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const chevTex = chevronTexture();
for (const [cx, cy] of [
  [719, 850],
  [360, 340],
  [360, 1200],
] as [number, number][]) {
  const k = kAt(cx, cy);
  const w = warp(cx, cy);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(44 * k, 88 * k),
    new THREE.MeshBasicMaterial({
      map: chevTex,
      transparent: true,
      opacity: 0.6,
    })
  );
  m.position.set(w.x, w.y, 0.4);
  scene.add(m);
}

async function addLettering(): Promise<void> {
  const face = new FontFace('LilitaOne', 'url(/fonts/lilitaone-regular.ttf)');
  await face.load();
  (document.fonts as FontFaceSet).add(face);
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.font = '150px LilitaOne';
  ctx.save();
  ctx.translate(512, 190);
  ctx.rotate(-0.045);
  ctx.lineWidth = 26;
  ctx.strokeStyle = '#8a4d12';
  ctx.strokeText('MARQUEE', 0, 0);
  const grad = ctx.createLinearGradient(0, -120, 0, 20);
  grad.addColorStop(0, '#ffd21f');
  grad.addColorStop(1, '#ff9d1f');
  ctx.fillStyle = grad;
  ctx.fillText('MARQUEE', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(512, 360);
  ctx.rotate(0.03);
  ctx.lineWidth = 26;
  ctx.strokeStyle = '#143b52';
  ctx.strokeText('PINBALL', 0, 0);
  const grad2 = ctx.createLinearGradient(0, -120, 0, 20);
  grad2.addColorStop(0, '#b48cff');
  grad2.addColorStop(1, '#8f5bff');
  ctx.fillStyle = grad2;
  ctx.fillText('PINBALL', 0, 0);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const k = kAt(350, 480);
  const w = warp(350, 480);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(320 * k, 160 * k),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.92 })
  );
  m.position.set(w.x, w.y, 0.5);
  scene.add(m);
  render();
}

function render(): void {
  renderer.render(scene, camera);
  document.title = 'BAKED';
  console.log('BAKE DONE');
}

void addLettering();
render();
