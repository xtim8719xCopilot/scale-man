// The lay of the land: hills, flat building lots, roads, and the ground mesh with its physics.
import * as THREE from 'three';
import { G, RAPIER, GRP, ALL, groups, clamp } from './core.js';
import { mat } from './gfx.js';

export const HALF = 300; // the world runs from -HALF to +HALF
const CELL = 3;
const N = (HALF * 2) / CELL;

// elev is how high each lot sits; lots are dead flat so scales stay level
export const SITES = {
  deli: { x: -75, z: 48, elev: 6, yaw: Math.PI, name: "Mama Gouda's Deli", wall: 0xfca5a5, roof: 0xb91c1c, board: ["MAMA GOUDA'S", 'Deli · Please stop weighing your hands'] },
  vet: { x: 95, z: 45, elev: 5, yaw: Math.PI, name: 'Paws & Claws', wall: 0x99f6e4, roof: 0x0f766e, board: ['PAWS & CLAWS', 'We neuter · We judge'] },
  quarry: { x: 20, z: 212, elev: 18, yaw: Math.PI, truck: true, name: "Big Earl's Gravel", outdoor: true, board: ["BIG EARL'S GRAVEL", 'Rocks. Big ones. Little ones.'] },
  farm: { x: -200, z: -120, elev: -6, yaw: 0, name: 'Butterball Acres', outdoor: true, board: ['BUTTERBALL ACRES', 'Honk at the cow at your own risk'] },
  gym: { x: 125, z: -30, elev: 0, yaw: 0, name: 'Iron Delusions', wall: 0x94a3b8, roof: 0x111827, board: ['IRON DELUSIONS', 'Never skip mirror day'] },
  post: { x: -95, z: -22, elev: 3, yaw: 0, name: 'Post Office', wall: 0xbfdbfe, roof: 0x1e3a8a, board: ['POST OFFICE', 'We lose it so you don\'t have to'] },
  grain: { x: 150, z: -190, elev: 14, yaw: -Math.PI / 2, truck: true, name: "Kernel's Grain", outdoor: true, board: ["KERNEL'S GRAIN", 'Ears to you'] },
  mine: { x: -165, z: 138, elev: 9, yaw: Math.PI, truck: true, name: 'Dusty Bottom Coal', outdoor: true, board: ['DUSTY BOTTOM COAL', 'We dig it. Literally.'] },
};

export const HQ = { x: 0, z: -15 };
export const MUD = { x: -200, z: -86, elev: -6, x0: -207, x1: -193, z0: -94, z1: -78 };
export const inMud = (x, z) => x > MUD.x0 && x < MUD.x1 && z > MUD.z0 && z < MUD.z1;

export const ROADS = [
  [[-190, 8], [125, 8]], // main street
  [[-75, 8], [-75, 38]], // deli
  [[95, 8], [95, 35]], // vet
  [[-95, 8], [-95, -14]], // post office
  [[125, 8], [125, -22]], // gym
  [[10, 8], [10, 70], [22, 110], [44, 140], [38, 170], [20, 197]], // up to the quarry
  [[28, 8], [28, -60], [40, -110], [70, -160], [105, -188], [137, -190]], // out to the grain elevator
  [[-190, 8], [-200, -6], [-200, -108]], // down to the farm, through the mud
  [[-130, 8], [-130, 45], [-146, 78], [-165, 98], [-165, 119]], // up to the coal mine
];
export const ROAD_WIDTH = 8;

export function roadDistance(x, z) {
  let best = Infinity;
  for (const road of ROADS) {
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, az] = road[i], [bx, bz] = road[i + 1];
      const dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
    }
  }
  return best;
}

// [x, z, height, radius]: a negative height is a valley
const HILLS = [
  [20, 215, 20, 98], // Big Earl's mountain
  [155, -195, 14, 80], // grain
  [100, 60, 6, 55],
  [-80, 62, 7, 50],
  [-200, -115, -8, 70], // the farm sits in a hole
  [150, -55, -3, 40],
  [-95, -25, 3, 40],
  [-145, 12, 9, 42], // two humps on main street
  [74, 6, 3, 30],
  [42, -112, 10, 48],
  [-70, -130, 15, 55],
  [190, 110, 20, 70],
  [-180, 150, 22, 75],
  [220, -70, 13, 50],
  [-40, 190, 16, 55],
  [-250, 40, 18, 60],
  [80, -255, 18, 60],
];

// [x, z, flat radius, blend radius, height]
const PADS = [
  [0, -12, 34, 70, 0], // the shop
  [MUD.x, MUD.z, 13, 30, MUD.elev],
  // truck scales are long, so their lots are too
  ...Object.values(SITES).map((s) => [s.x, s.z, s.truck ? 22 : 18, s.truck ? 52 : 46, s.elev]),
];

const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function designHeight(x, z) {
  let h = 0.5 * Math.sin(x / 23) * Math.cos(z / 31) + 0.35 * Math.sin((x + z) / 17 + 1);
  for (const [hx, hz, hh, r] of HILLS) h += hh * Math.exp(-((x - hx) ** 2 + (z - hz) ** 2) / (r * r));
  for (const [px, pz, r0, r1, elev] of PADS) h += (elev - h) * (1 - smooth(r0, r1, Math.hypot(x - px, z - pz)));
  // the edge of the world curls up, so nobody drives to Ohio
  const edge = Math.max(0, Math.max(Math.abs(x), Math.abs(z)) - 258);
  return h + edge * edge * 0.022;
}

const grid = new Float32Array((N + 1) * (N + 1));
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) grid[j * (N + 1) + i] = designHeight(-HALF + i * CELL, -HALF + j * CELL);

// height of the ground, matching the triangles you actually see and drive on
export function groundY(x, z) {
  const u = clamp((x + HALF) / CELL, 0, N - 0.001), v = clamp((z + HALF) / CELL, 0, N - 0.001);
  const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j;
  const k = j * (N + 1) + i;
  const a = grid[k], b = grid[k + 1], c = grid[k + N + 1], d = grid[k + N + 2];
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}

// rise per metre going in the direction (dx, dz), which should be a unit vector
export const slopeAlong = (x, z, dx, dz) => (groundY(x + dx, z + dz) - groundY(x - dx, z - dz)) / 2;

// one big painted picture of the countryside, draped over the hills
function paint() {
  const size = 2048, ppm = size / (HALF * 2);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const px = (x) => (x + HALF) * ppm;

  // grass shaded by height and slope, so the hills read from a distance
  const small = document.createElement('canvas');
  const cells = 300;
  small.width = small.height = cells;
  const sctx = small.getContext('2d');
  const img = sctx.createImageData(cells, cells);
  const low = new THREE.Color(0x5fa646), mid = new THREE.Color(0x7cc85a), high = new THREE.Color(0xb4d86a), rock = new THREE.Color(0xa8a29e), snow = new THREE.Color(0xf8fafc);
  const c = new THREE.Color();
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const x = -HALF + ((i + 0.5) / cells) * HALF * 2, z = -HALF + ((j + 0.5) / cells) * HALF * 2;
      const h = groundY(x, z);
      if (h < 0) c.copy(mid).lerp(low, clamp(-h / 7, 0, 1));
      else if (h < 24) c.copy(mid).lerp(high, clamp(h / 22, 0, 1));
      else c.copy(high).lerp(rock, clamp((h - 24) / 6, 0, 1)).lerp(snow, clamp((h - 36) / 5, 0, 1));
      const shade = clamp(1 - slopeAlong(x, z, 1, 0) * 0.9 - slopeAlong(x, z, 0, 1) * 0.6, 0.72, 1.22);
      const speck = 0.97 + Math.random() * 0.06;
      c.convertLinearToSRGB();
      const k = (j * cells + i) * 4;
      img.data[k] = Math.min(255, c.r * 255 * shade * speck);
      img.data[k + 1] = Math.min(255, c.g * 255 * shade * speck);
      img.data[k + 2] = Math.min(255, c.b * 255 * shade * speck);
      img.data[k + 3] = 255;
    }
  }
  sctx.putImageData(img, 0, 0);
  ctx.drawImage(small, 0, 0, size, size);

  const blob = (x, z, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px(x), px(z), r * ppm, 0, Math.PI * 2);
    ctx.fill();
  };
  const rect = (x0, z0, x1, z1, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(px(x0), px(z0), (x1 - x0) * ppm, (z1 - z0) * ppm);
  };
  for (const s of Object.values(SITES)) if (s.outdoor) blob(s.x, s.z, s.truck ? 19 : 9, s.x < -150 && s.truck ? '#57534e' : '#c2a878');
  rect(-22, -15, 22, 5, '#b9b2a6'); // shop yard

  const trace = (width, color, dash = []) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * ppm;
    ctx.setLineDash(dash.map((d) => d * ppm));
    ctx.lineJoin = ctx.lineCap = dash.length ? 'butt' : 'round';
    for (const road of ROADS) {
      ctx.beginPath();
      road.forEach(([x, z], i) => (i ? ctx.lineTo(px(x), px(z)) : ctx.moveTo(px(x), px(z))));
      ctx.stroke();
    }
  };
  trace(ROAD_WIDTH + 1.6, '#b8a67c'); // gravel shoulders
  trace(ROAD_WIDTH, '#6b6f76');
  trace(0.4, '#fde047', [2.4, 3.6]);

  rect(MUD.x0, MUD.z0, MUD.x1, MUD.z1, '#6b4423');
  for (let i = 0; i < 160; i++) blob(MUD.x0 + Math.random() * (MUD.x1 - MUD.x0), MUD.z0 + Math.random() * (MUD.z1 - MUD.z0), 0.4 + Math.random() * 1.4, Math.random() < 0.5 ? '#5c3a1e' : '#7a5230');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = G.renderer.capabilities.getMaxAnisotropy();
  return tex;
}

export function buildTerrain() {
  const pos = new Float32Array((N + 1) * (N + 1) * 3), uv = new Float32Array((N + 1) * (N + 1) * 2);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i;
      pos.set([-HALF + i * CELL, grid[k], -HALF + j * CELL], k * 3);
      uv.set([i / N, 1 - j / N], k * 2);
    }
  }
  const index = new Uint32Array(N * N * 6);
  let n = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
      index.set([a, c, b, b, c, d], n);
      n += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  const material = mat(0xffffff).clone();
  material.map = paint();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  G.scene.add(mesh);
  G.terrain = G.world.createCollider(RAPIER.ColliderDesc.trimesh(pos, index).setFriction(0.5).setCollisionGroups(groups(GRP.STATIC, ALL)));
  return mesh;
}
