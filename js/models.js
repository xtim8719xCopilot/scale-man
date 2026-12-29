// Every character, critter, prop and vehicle, built from chunky primitives.
import * as THREE from 'three';
import { box, ball, cyl, capsule, group, eye, sign, painted, outline, mat } from './gfx.js';

export function person({ shirt = 0x3b82f6, pants = 0x334155, skin = 0xf2b48c, hat = null, hair = 0x5b3a1e, belly = 1, bun = false, mustache = false, glasses = false, apron = null } = {}) {
  const g = new THREE.Group();
  const body = group(g);
  for (const s of [-1, 1]) {
    capsule(body, 0.13, 0.42, pants, s * 0.18, 0.36, 0);
    box(body, 0.24, 0.14, 0.36, 0x3f2a1c, s * 0.18, 0.08, 0.07);
  }
  const torso = capsule(body, 0.34, 0.32, shirt, 0, 0.98, 0);
  torso.scale.set(belly, 1, belly * 0.85);
  if (apron) box(body, 0.46 * belly, 0.6, 0.06, apron, 0, 0.86, 0.3 * belly, true, 0.3);
  const arms = [-1, 1].map((s) => {
    const arm = group(body, s * (0.34 * belly + 0.09), 1.2, 0);
    capsule(arm, 0.09, 0.36, shirt, s * 0.04, -0.24, 0);
    ball(arm, 0.11, skin, s * 0.06, -0.53, 0);
    arm.rotation.z = s * 0.18;
    return arm;
  });
  const head = group(body, 0, 1.68, 0);
  ball(head, 0.36, skin);
  ball(head, 0.1, skin, 0, -0.04, 0.37);
  eye(head, -0.13, 0.11, 0.3, 0.12);
  eye(head, 0.13, 0.11, 0.3, 0.12);
  const mouth = box(head, 0.18, 0.045, 0.04, 0x7a2e22, 0, -0.17, 0.33, false, 0.3);
  if (mustache) box(head, 0.32, 0.09, 0.08, hair, 0, -0.11, 0.35, true, 0.45);
  if (glasses) for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 20), mat(0x1f2937));
    rim.position.set(s * 0.13, 0.11, 0.42);
    head.add(rim);
  }
  if (hat) {
    cyl(head, 0.26, 0.34, 0.2, hat, 0, 0.3, 0);
    box(head, 0.42, 0.05, 0.3, hat, 0, 0.22, 0.34, true, 0.4);
  } else {
    const top = ball(head, 0.37, hair, 0, 0.08, -0.06);
    top.scale.set(1.02, 0.9, 1);
    if (bun) ball(head, 0.18, hair, 0, 0.45, -0.08);
  }
  g.userData = { body, head, arms, mouth };
  return g;
}

export function cow() {
  const g = new THREE.Group();
  const body = group(g);
  box(body, 1.1, 0.95, 1.9, 0xf8f4ec, 0, 1.15, 0, 0.04, 0.4);
  for (const [x, y, z, w, h, d] of [[0.53, 1.3, 0.3, 0.07, 0.45, 0.55], [-0.53, 1.1, -0.45, 0.07, 0.5, 0.6], [0.1, 1.61, -0.3, 0.6, 0.07, 0.5], [0.53, 0.95, -0.55, 0.07, 0.3, 0.35]]) {
    box(body, w, h, d, 0x2d2420, x, y, z, false, 0.45);
  }
  for (const x of [-0.36, 0.36]) for (const z of [-0.65, 0.65]) {
    cyl(body, 0.14, 0.12, 0.7, 0xf8f4ec, x, 0.42, z);
    cyl(body, 0.14, 0.15, 0.16, 0x3f2a1c, x, 0.08, z);
  }
  ball(body, 0.25, 0xf7a8b8, 0, 0.66, -0.4);
  const head = group(body, 0, 1.55, 1.15);
  box(head, 0.68, 0.62, 0.62, 0xf8f4ec, 0, 0, 0, 0.03, 0.4);
  box(head, 0.56, 0.3, 0.3, 0xf7a8b8, 0, -0.18, 0.36, true, 0.45);
  for (const s of [-1, 1]) {
    eye(head, s * 0.18, 0.13, 0.3, 0.14);
    ball(head, 0.045, 0x7a2e22, s * 0.13, -0.16, 0.52, false);
    const horn = cyl(head, 0.01, 0.08, 0.3, 0xf5deb3, s * 0.28, 0.4, 0);
    horn.rotation.z = -s * 0.5;
    box(head, 0.28, 0.14, 0.08, 0x2d2420, s * 0.46, 0.14, 0);
  }
  cyl(body, 0.035, 0.035, 0.7, 0xf8f4ec, 0, 1.1, -1.05).rotation.x = 0.35;
  ball(body, 0.11, 0x2d2420, 0, 0.74, -1.18);
  g.userData = { body, head };
  return g;
}

export function raccoon() {
  const g = new THREE.Group();
  const body = group(g);
  capsule(body, 0.22, 0.28, 0x6b7280, 0, 0.3, -0.05).rotation.x = Math.PI / 2;
  const head = group(body, 0, 0.45, 0.32);
  ball(head, 0.2, 0x9ca3af);
  box(head, 0.38, 0.12, 0.1, 0x1f2937, 0, 0.04, 0.13, false, 0.45);
  eye(head, -0.08, 0.05, 0.18, 0.06);
  eye(head, 0.08, 0.05, 0.18, 0.06);
  ball(head, 0.05, 0x111111, 0, -0.06, 0.21, false);
  for (const s of [-1, 1]) cyl(head, 0.005, 0.08, 0.14, 0x4b5563, s * 0.13, 0.2, 0);
  for (let i = 0; i < 5; i++) ball(body, 0.13 - i * 0.008, i % 2 ? 0x1f2937 : 0x9ca3af, 0, 0.36 + i * 0.07, -0.42 - i * 0.1);
  for (const x of [-0.13, 0.13]) for (const z of [-0.2, 0.15]) ball(body, 0.08, 0x1f2937, x, 0.08, z);
  return g;
}

// ---------- loose items: each returns mesh centred on its physics body ----------
const item = (mesh, hx, hy, hz, mass, wt, label, type, extra = {}) => ({ mesh, half: [hx, hy, hz], mass, wt, label, type, ...extra });

export function testWeight(wt, text) {
  const big = wt >= 500, mid = wt >= 20 && !big, block = wt >= 5000;
  const g = new THREE.Group();
  const s = block ? 0.36 : big ? 0.34 : mid ? 0.19 : wt >= 1 ? 0.12 : 0.075;
  const col = block ? 0x374151 : big ? 0x4b5563 : mid ? 0x374151 : wt >= 1 ? 0x6b7280 : 0xd4a017;
  if (big) {
    box(g, s * 2, s * 1.6, s * 2, col, 0, -s * 0.1, 0, true, 0.1);
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.045, 10, 20), mat(0x1f2937));
    t.position.y = s * 0.75;
    g.add(t);
  } else {
    cyl(g, s * 0.85, s, s * 1.5, col, 0, -s * 0.15, 0);
    cyl(g, s * 0.25, s * 0.25, s * 0.35, col, 0, s * 0.68, 0);
    ball(g, s * 0.36, col, 0, s * 0.9, 0);
  }
  const lbl = painted(s * 1.5, s * 0.8, 128, 68, (c, W, H) => {
    c.fillStyle = '#ffd84d';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#2a1a12';
    c.font = '900 40px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, W / 2, H / 2 + 2);
  });
  lbl.mesh.position.set(0, -s * 0.2, big ? s + 0.012 : s * 0.99);
  g.add(lbl.mesh);
  if (block) box(g, s * 2.05, 0.07, s * 2.05, 0xfacc15, 0, s * 0.42, 0, false);
  return item(g, s, s * (big ? 0.9 : 1.05), s, big ? 60 : mid ? 12 : wt >= 1 ? 3 : 0.6, wt, `${text} test weight`, 'weight');
}

function junkDef(kind) {
  const g = new THREE.Group();
  switch (kind) {
    case 'sandwich':
      box(g, 0.34, 0.06, 0.3, 0xd9a05b, 0, -0.07, 0);
      box(g, 0.37, 0.04, 0.33, 0x65c466, 0, -0.02, 0);
      box(g, 0.32, 0.05, 0.28, 0xd9534f, 0, 0.02, 0);
      box(g, 0.34, 0.06, 0.3, 0xd9a05b, 0, 0.08, 0);
      return item(g, 0.18, 0.11, 0.16, 1, 1.4, 'suspicious sandwich', 'junk');
    case 'pickle':
      capsule(g, 0.07, 0.2, 0x4d7c0f).rotation.z = Math.PI / 2;
      eye(g, 0.07, 0.04, 0.06, 0.035);
      eye(g, 0.14, 0.04, 0.05, 0.035);
      return item(g, 0.17, 0.07, 0.07, 0.8, 0.6, 'emotional support pickle', 'junk');
    case 'cheese':
      cyl(g, 0.16, 0.16, 0.13, 0xfacc15);
      for (let i = 0; i < 5; i++) ball(g, 0.03, 0xca8a04, Math.cos(i * 2) * 0.09, 0.065, Math.sin(i * 2) * 0.09, false);
      return item(g, 0.16, 0.07, 0.16, 1.5, 2.2, 'unclaimed cheese wheel', 'junk');
    case 'rock':
      ball(g, 0.2, 0x9ca3af).scale.set(1.2, 0.8, 1);
      return item(g, 0.23, 0.16, 0.2, 6, 34, 'rock (load-bearing)', 'junk');
    case 'boot':
      cyl(g, 0.11, 0.11, 0.32, 0x7c4a21, -0.05, 0.02, 0);
      box(g, 0.34, 0.13, 0.22, 0x7c4a21, 0.04, -0.12, 0);
      return item(g, 0.18, 0.19, 0.12, 2, 4, 'one (1) boot', 'junk');
    case 'mud':
      ball(g, 0.22, 0x6b4423).scale.set(1.3, 0.55, 1.1);
      ball(g, 0.11, 0x6b4423, 0.16, 0.05, 0.08);
      return item(g, 0.27, 0.12, 0.23, 4, 27, "clump of definitely mud", 'junk');
    case 'shaker':
      cyl(g, 0.09, 0.08, 0.3, 0x22d3ee);
      cyl(g, 0.095, 0.095, 0.06, 0x111827, 0, 0.18, 0);
      return item(g, 0.095, 0.19, 0.095, 0.9, 2, 'fermenting protein shaker', 'junk');
    case 'gum':
      ball(g, 0.1, 0xf472b6).scale.set(1.4, 0.6, 1.2);
      return item(g, 0.14, 0.06, 0.12, 0.6, 0.4, 'gum of unknown vintage', 'junk');
    case 'bone':
      cyl(g, 0.04, 0.04, 0.3, 0xfef3c7).rotation.z = Math.PI / 2;
      for (const x of [-0.16, 0.16]) for (const z of [-0.04, 0.04]) ball(g, 0.055, 0xfef3c7, x, 0, z);
      return item(g, 0.2, 0.06, 0.09, 0.8, 1.1, 'evidence (a bone)', 'junk');
    case 'package': {
      box(g, 0.5, 0.36, 0.42, 0xc8964f);
      box(g, 0.51, 0.08, 0.43, 0xd1495b, 0, 0.06, 0, false);
      sign(g, 0.34, 0.16, ['DO NOT ASK'], '#fff', '#b91c1c', 0, -0.07, 0.216);
      return item(g, 0.25, 0.18, 0.21, 3, 7, 'quacking package', 'junk', { sound: 'quack' });
    }
    case 'fan':
      cyl(g, 0.14, 0.17, 0.06, 0x64748b, 0, -0.22, 0);
      cyl(g, 0.025, 0.025, 0.3, 0x64748b, 0, -0.06, 0);
      {
        const head = group(g, 0, 0.14, 0);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 8, 24), mat(0xcbd5e1));
        head.add(ring);
        const blades = group(head);
        for (let i = 0; i < 3; i++) box(blades, 0.07, 0.3, 0.015, 0x38bdf8, 0, 0, 0, false).rotation.z = (i * Math.PI) / 3;
        g.userData.blades = blades;
      }
      return item(g, 0.19, 0.26, 0.17, 1.6, 0.9, 'very breezy desk fan', 'junk');
    default:
      ball(g, 0.12, 0xff00ff);
      return item(g, 0.12, 0.12, 0.12, 1, 1, 'mystery object', 'junk');
  }
}

function hayBaleDef() {
  const g = new THREE.Group();
  box(g, 0.8, 0.45, 0.5, 0xe9c46a, 0, 0, 0, true, 0.25);
  for (const x of [-0.2, 0.2]) box(g, 0.05, 0.47, 0.52, 0x9a6b1f, x, 0, 0, false);
  return item(g, 0.4, 0.23, 0.25, 7, 40, 'hay bale', 'hay');
}

export function loadCell(broken) {
  const g = new THREE.Group();
  box(g, 0.48, 0.16, 0.18, broken ? 0x8d6e63 : 0xd1d5db);
  for (const x of [-0.14, 0.14]) cyl(g, 0.045, 0.045, 0.18, 0x374151, x, 0, 0);
  cyl(g, 0.025, 0.025, 0.2, broken ? 0x3f2a1c : 0x1d4ed8, 0.33, 0, 0).rotation.z = Math.PI / 2;
  if (broken) for (const x of [-0.05, 0.08]) ball(g, 0.055, 0x3f2a1c, x, 0.08, 0.07, false);
  return item(g, 0.27, 0.1, 0.1, 3, 6, broken ? 'chewed-up load cell' : 'new load cell', broken ? 'junk' : 'loadcell');
}

export function scaleBox(name) {
  const g = new THREE.Group();
  box(g, 0.62, 0.3, 0.56, 0xd8a15e);
  box(g, 0.14, 0.31, 0.57, 0xc2410c, 0, 0, 0, false);
  sign(g, 0.5, 0.18, [name, 'FRAGILE-ISH'], '#fff', '#1d4ed8', 0, 0, 0.286);
  return item(g, 0.31, 0.15, 0.28, 7, 22, `boxed ${name}`, 'newscale');
}

function oldScaleDef() {
  const g = new THREE.Group();
  box(g, 0.56, 0.16, 0.48, 0x8d8475);
  box(g, 0.5, 0.04, 0.42, 0x8d6e63, 0, 0.1, 0);
  box(g, 0.3, 0.16, 0.08, 0x6b7280, 0, 0.05, -0.27);
  ball(g, 0.05, 0x3f2a1c, 0.15, 0.13, 0.1, false);
  return item(g, 0.28, 0.14, 0.3, 7, 19, 'deceased old scale', 'oldscale');
}

function plugDef() {
  const g = new THREE.Group();
  box(g, 0.14, 0.12, 0.18, 0x111827);
  for (const x of [-0.035, 0.035]) box(g, 0.02, 0.02, 0.08, 0xd4a017, x, 0, 0.12, false);
  return item(g, 0.08, 0.07, 0.11, 0.4, 0.1, 'power plug', 'plug');
}

function catDef() {
  const g = new THREE.Group();
  const b = ball(g, 0.24, 0xf59e0b, 0, -0.03, -0.04);
  b.scale.set(1.15, 0.95, 1.35);
  const head = group(g, 0, 0.14, 0.27);
  ball(head, 0.17, 0xf59e0b);
  eye(head, -0.065, 0.03, 0.14, 0.06);
  eye(head, 0.065, 0.03, 0.14, 0.06);
  ball(head, 0.028, 0xf472b6, 0, -0.04, 0.17, false);
  for (const s of [-1, 1]) {
    cyl(head, 0.004, 0.07, 0.13, 0xd97706, s * 0.1, 0.17, 0);
    box(head, 0.16, 0.008, 0.008, 0xffffff, s * 0.12, -0.05, 0.15, false);
  }
  const tail = capsule(g, 0.045, 0.32, 0xd97706, 0, 0.14, -0.4);
  tail.rotation.x = -0.6;
  for (const x of [-0.14, 0.14]) for (const z of [-0.16, 0.14]) ball(g, 0.07, 0xfde68a, x, -0.22, z);
  return item(g, 0.27, 0.27, 0.34, 5, 23, 'Chairman Meow', 'cat', { sound: 'meow' });
}

export function coffeeCup() {
  const g = new THREE.Group();
  cyl(g, 0.07, 0.05, 0.16, 0xf8fafc);
  cyl(g, 0.075, 0.075, 0.03, 0x7c2d12, 0, 0.09, 0);
  return g;
}

export function hook() {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 16, Math.PI * 1.6), mat(0xfacc15));
  g.add(t);
  return g;
}

// A replacement part (or the sad remains of the old one).
function partDef(id, broken = false) {
  if (id === 'box_floor') return { ...scaleBox('FLOOR SCALE'), partId: id };
  if (id === 'washer') return { ...item(pressureWasher(), 0.25, 0.25, 0.3, 10, 40, 'pressure washer', 'part'), partId: id };
  if (id.startsWith('lc_')) {
    const def = loadCell(broken);
    if (id === 'lc_truck') {
      def.mesh = new THREE.Group();
      cyl(def.mesh, 0.11, 0.11, 0.3, broken ? 0x8d6e63 : 0xd1d5db);
      for (const y of [-0.17, 0.17]) cyl(def.mesh, 0.14, 0.14, 0.05, 0x374151, 0, y, 0);
      if (broken) ball(def.mesh, 0.07, 0x3f2a1c, 0.09, 0, 0.07, false);
      def.half = [0.14, 0.2, 0.14];
      def.mass = 7;
    }
    def.label = broken ? 'dead load cell' : { lc_small: 'single-point load cell', lc_floor: 'shear beam load cell', lc_truck: 'truck load cell' }[id];
    def.type = broken ? 'junk' : 'part';
    def.partId = broken ? null : id;
    return def;
  }
  const g = new THREE.Group();
  const c = (good) => (broken ? 0x8d6e63 : good);
  let half = [0.2, 0.14, 0.1], mass = 3, label = id;
  if (id === 'indicator') {
    box(g, 0.36, 0.24, 0.14, c(0xe5e7eb));
    box(g, 0.28, 0.09, 0.02, broken ? 0x1f2937 : 0x064e3b, 0, 0.04, 0.075, false);
    for (let i = 0; i < 4; i++) box(g, 0.045, 0.035, 0.02, 0x1d4ed8, -0.1 + i * 0.067, -0.06, 0.075, false);
    half = [0.18, 0.12, 0.08];
    label = 'weight indicator';
  } else if (id === 'remote') {
    box(g, 0.62, 0.26, 0.12, c(0x111827));
    box(g, 0.52, 0.16, 0.02, broken ? 0x1f2937 : 0x7f1d1d, 0, 0, 0.065, false);
    half = [0.31, 0.13, 0.07];
    mass = 5;
    label = 'remote display';
  } else if (id === 'cable') {
    for (let i = 0; i < 3; i++) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.17 - i * 0.008, 0.025, 8, 20), mat(c(0x64748b)));
      t.rotation.x = Math.PI / 2;
      t.position.y = -0.04 + i * 0.04;
      g.add(t);
    }
    box(g, 0.09, 0.07, 0.09, c(0x1d4ed8), 0.17, 0, 0);
    half = [0.21, 0.08, 0.2];
    mass = 2;
    label = 'load cell cable';
  } else if (id === 'jbox') {
    box(g, 0.32, 0.26, 0.14, c(0x9ca3af));
    for (const x of [-0.09, -0.03, 0.03, 0.09]) cyl(g, 0.022, 0.022, 0.06, 0x111827, x, -0.15, 0, false);
    for (const x of [-0.12, 0.12]) for (const y of [-0.09, 0.09]) ball(g, 0.018, 0x374151, x, y, 0.075, false);
    half = [0.16, 0.17, 0.08];
    label = 'J-box';
  } else if (id === 'power') {
    box(g, 0.26, 0.13, 0.16, c(0x1f2937));
    cyl(g, 0.012, 0.012, 0.22, 0xef4444, 0.2, 0, 0, false).rotation.z = Math.PI / 2;
    box(g, 0.08, 0.02, 0.02, 0xfacc15, 0, 0.075, 0, false);
    half = [0.14, 0.07, 0.09];
    mass = 2;
    label = 'power supply';
  } else if (id === 'printer') {
    box(g, 0.34, 0.18, 0.24, c(0xd6d3d1));
    box(g, 0.2, 0.015, 0.1, 0x1f2937, 0, 0.095, 0.02, false);
    box(g, 0.16, 0.16, 0.01, broken ? 0x8d6e63 : 0xffffff, 0, 0.16, -0.02, false);
    half = [0.17, 0.1, 0.12];
    label = 'ticket printer';
  } else if (id === 'pivot') {
    for (const x of [-0.08, 0.08]) cyl(g, 0.005, 0.07, 0.12, c(0xcbd5e1), x, 0, 0, true, 4);
    box(g, 0.3, 0.04, 0.12, 0x92400e, 0, -0.08, 0);
    half = [0.15, 0.1, 0.07];
    mass = 2;
    label = 'knife-edge pivot set';
  } else if (id === 'poise') {
    cyl(g, 0.1, 0.1, 0.09, c(0x374151)).rotation.x = Math.PI / 2;
    box(g, 0.05, 0.1, 0.05, 0xfacc15, 0, 0.1, 0);
    half = [0.1, 0.13, 0.06];
    mass = 1.5;
    label = 'sliding poise';
  }
  return item(g, ...half, mass, mass * 2, broken ? `dead ${label}` : `new ${label}`, broken ? 'junk' : 'part', { partId: broken ? null : id });
}

// ---------- the service van ----------
export function van() {
  const g = new THREE.Group();
  const blue = 0x2563eb, white = 0xf8fafc, dark = 0x1f2937, yellow = 0xfacc15;
  // floor and cargo box
  box(g, 2.3, 0.22, 4.8, dark, 0, -0.55, 0);
  box(g, 2.3, 1.95, 2.75, white, 0, 0.5, -1.02, 0.035, 0.12);
  box(g, 2.33, 0.34, 2.78, blue, 0, -0.1, -1.02, false, 0.1);
  for (const s of [-1, 1]) {
    const logo = sign(g, 2.3, 0.95, ['TIP-TOP SCALE CO.', 'We weigh so you don\'t have to'], '#ffd84d', '#1e3a8a', s * 1.162, 0.66, -1.05);
    logo.rotation.y = (s * Math.PI) / 2;
  }
  const rear = sign(g, 1.7, 0.6, ['HOW\'S MY WEIGHING?', 'Call 1-800-NOT-LEVEL'], '#fff', '#b91c1c', 0, 0.55, -2.41);
  rear.rotation.y = Math.PI;
  for (const x of [-0.04, 0.04]) box(g, 0.05, 0.3, 0.06, dark, x, -0.05, -2.41, false);
  // cab: open sides so you can see and be seen
  for (const s of [-1, 1]) {
    box(g, 0.14, 0.62, 1.55, blue, s * 1.08, -0.17, 1.15);
    box(g, 0.1, 1.25, 0.1, blue, s * 1.08, 0.75, 1.86).rotation.x = -0.16;
    ball(g, 0.1, dark, s * 1.36, 0.4, 1.88);
    box(g, 0.2, 0.06, 0.06, dark, s * 1.2, 0.4, 1.88, false);
  }
  box(g, 2.3, 0.14, 1.6, blue, 0, 1.43, 1.0);
  // hood and face
  box(g, 2.3, 0.75, 0.62, blue, 0, -0.15, 2.1, 0.03, 0.3);
  const lights = [-1, 1].map((s) => ball(g, 0.17, 0xfef9c3, s * 0.72, -0.1, 2.4));
  for (const s of [-1, 1]) box(g, 0.5, 0.06, 0.04, dark, s * 0.72, 0.14, 2.42, false).rotation.z = -s * 0.18;
  box(g, 0.8, 0.16, 0.05, dark, 0, -0.3, 2.42, false);
  box(g, 2.45, 0.2, 0.25, 0x9ca3af, 0, -0.52, 2.48);
  box(g, 2.45, 0.2, 0.2, 0x9ca3af, 0, -0.52, -2.46);
  // winch drum on the nose
  cyl(g, 0.16, 0.16, 0.55, dark, 0, -0.33, 2.62).rotation.z = Math.PI / 2;
  cyl(g, 0.12, 0.12, 0.45, yellow, 0, -0.33, 2.62, false).rotation.z = Math.PI / 2;
  // dashboard, wheel, seats, coffee, bobblehead
  box(g, 2.1, 0.2, 0.42, 0x374151, 0, 0.16, 1.74);
  const wheelMount = group(g, 0.55, 0.25, 1.48);
  wheelMount.rotation.x = -0.4;
  const steering = group(wheelMount);
  steering.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 24), mat(dark)));
  box(steering, 0.45, 0.05, 0.03, dark, 0, 0, 0, false);
  box(steering, 0.05, 0.22, 0.03, dark, 0, -0.11, 0, false);
  for (const s of [-1, 1]) {
    box(g, 0.6, 0.18, 0.6, 0x92400e, s * 0.55, -0.32, 0.9);
    box(g, 0.6, 0.75, 0.16, 0x92400e, s * 0.55, 0.05, 0.55);
  }
  const cup = coffeeCup();
  cup.position.set(0.02, 0.32, 1.72);
  cup.scale.setScalar(0.65);
  g.add(cup);
  const bobble = group(g, -0.55, 0.28, 1.74);
  bobble.scale.setScalar(0.75);
  cyl(bobble, 0.08, 0.1, 0.05, yellow);
  const bobbleHead = group(bobble, 0, 0.16, 0);
  box(bobbleHead, 0.22, 0.14, 0.16, 0xe5e7eb);
  eye(bobbleHead, -0.05, 0.02, 0.08, 0.04);
  eye(bobbleHead, 0.05, 0.02, 0.08, 0.04);
  cyl(bobbleHead, 0.11, 0.11, 0.02, 0x9ca3af, 0, 0.1, 0);
  const dash = painted(0.46, 0.17, 256, 96, (c, W, H, speed = 0, gear = 'P', on = false) => {
    c.fillStyle = '#111827';
    c.fillRect(0, 0, W, H);
    c.fillStyle = on ? '#4ade80' : '#6b7280';
    c.font = '900 52px monospace';
    c.fillText(String(Math.round(speed)).padStart(2, '0'), 14, 62);
    c.font = '700 22px sans-serif';
    c.fillText('mph-ish', 80, 62);
    c.fillStyle = '#facc15';
    c.font = '900 52px monospace';
    c.fillText(gear, 205, 66);
  });
  dash.mesh.position.set(0.55, 0.19, 1.52);
  dash.mesh.rotation.set(-0.25, Math.PI, 0);
  g.add(dash.mesh);
  // the company mascot on the roof: a big scale with eyes
  const roof = group(g, 0, 1.75, -0.9);
  box(roof, 0.9, 0.35, 0.6, yellow);
  eye(roof, -0.18, 0.05, 0.32, 0.14);
  eye(roof, 0.18, 0.05, 0.32, 0.14);
  cyl(roof, 0.06, 0.06, 0.2, 0x9ca3af, 0, 0.26, 0);
  cyl(roof, 0.55, 0.55, 0.07, 0xd1d5db, 0, 0.4, 0);
  const amber = ball(g, 0.13, 0xf97316, 0, 1.6, 1.4);

  const wheels = [];
  for (const [x, z] of [[1.08, 1.6], [-1.08, 1.6], [1.08, -1.55], [-1.08, -1.55]]) {
    const w = group(g, x, -0.7, z);
    const spin = group(w);
    cyl(spin, 0.48, 0.48, 0.38, dark, 0, 0, 0, true, 20).rotation.z = Math.PI / 2;
    cyl(spin, 0.22, 0.22, 0.4, 0xe5e7eb, 0, 0, 0, false, 12).rotation.z = Math.PI / 2;
    box(spin, 0.41, 0.1, 0.38, 0x9ca3af, 0, 0, 0, false);
    wheels.push({ root: w, spin });
  }
  return { group: g, wheels, steering, bobbleHead, lights, dash, amber };
}

export { outline };

// ---------- gear by inventory key (what you can load into a vehicle) ----------
const WEIGHTS = { w0: [100 / 453.59, '100g'], w5: [5, '5 lb'], w25: [25, '25 lb'], w50: [50, '50 lb'], w500: [500, '500'], w1000: [1000, '1000'], w5000: [5000, '5,000'] };
export const WEIGHT_NAMES = { w0: '100 g weight', w5: '5 lb weight', w25: '25 lb weight', w50: '50 lb weight', w500: '500 lb weight', w1000: '1000 lb weight', w5000: '5,000 lb test block' };

function gearDef(key) {
  if (WEIGHTS[key]) {
    const d = testWeight(...WEIGHTS[key]);
    d.key = key;
    d.label = WEIGHT_NAMES[key];
    if (key === 'w50') d.mass = 22;
    if (key === 'w500') d.mass = 140;
    if (key === 'w1000') d.mass = 260;
    if (key === 'w5000') d.mass = 600;
    return d;
  }
  return { ...part(key), key };
}

// ---------- the weight truck: an enclosed heavy capacity test unit ----------
export function weightTruck() {
  const g = new THREE.Group();
  const red = 0xdc2626, dark = 0x1f2937, steel = 0x9ca3af, yellow = 0xfacc15, white = 0xf1f5f9, blue = 0x1e3a8a;
  box(g, 2.4, 0.3, 7.0, dark, 0, -0.55, 0);
  box(g, 2.6, 0.16, 4.62, 0x6b7280, 0, -0.3, -1.31); // floor of the box

  // everything in "shell" turns see-through while the hoist is working
  const shell = [];
  const ghost = (mesh) => {
    mesh.material = mesh.material.clone();
    shell.push(mesh.material);
    return mesh;
  };
  const paint = (parent, w, h, lines, x, y, z, yaw) => {
    const m = sign(parent, w, h, lines, '#ffffff', '#1e3a8a', x, y, z);
    m.rotation.y = yaw;
    shell.push(m.material);
  };
  for (const s of [-1, 1]) ghost(box(g, 0.08, 2.55, 4.6, white, s * 1.3, 1.055, -1.31, false));
  ghost(box(g, 2.6, 2.55, 0.08, white, 0, 1.055, 0.97, false));
  ghost(box(g, 2.68, 0.1, 4.66, white, 0, 2.4, -1.31, false));
  // aluminium frame stays solid so the shape still reads when the walls fade
  for (const x of [-1.31, 1.31]) {
    for (const z of [-3.6, 0.97]) box(g, 0.11, 2.62, 0.11, steel, x, 1.06, z);
    box(g, 0.11, 0.11, 4.6, steel, x, 2.37, -1.31);
  }
  for (const z of [-3.6, 0.97]) box(g, 2.6, 0.11, 0.11, steel, 0, 2.37, z);
  for (const s of [-1, 1]) {
    ghost(box(g, 0.02, 0.24, 4.5, red, s * 1.35, 0.2, -1.31, false));
    ghost(box(g, 0.02, 0.18, 4.5, blue, s * 1.35, -0.03, -1.31, false));
  }
  paint(g, 3.7, 1.35, ['TIP-TOP SCALE CO.', 'HEAVY CAPACITY TEST UNIT', 'Sales · Service · Excuses'], 1.36, 1.35, -1.3, Math.PI / 2);
  paint(g, 1.75, 1.0, ['TIP-TOP', 'HEAVY TEST UNIT', '1-800-NOT-LEVEL'], -1.36, 1.35, -0.1, -Math.PI / 2);
  // side access door, where the load locks live
  ghost(box(g, 0.02, 1.9, 0.92, 0xe2e8f0, -1.35, 0.72, -1.65, false));
  for (const z of [-2.13, -1.17]) box(g, 0.04, 1.95, 0.05, dark, -1.36, 0.72, z, false);
  box(g, 0.04, 0.05, 1.0, dark, -1.36, 1.69, -1.65, false);
  box(g, 0.07, 0.07, 0.24, dark, -1.39, 0.5, -1.32, false);
  // rear doors
  const doors = [-1, 1].map((s) => {
    const hinge = group(g, s * 1.31, 1.055, -3.65);
    ghost(box(hinge, 1.29, 2.52, 0.06, white, -s * 0.65, 0, 0, false));
    paint(hinge, 1.05, 0.62, s > 0 ? ['HEAVY', 'CAPACITY'] : ['TEST', 'UNIT'], -s * 0.65, 0.35, -0.04, Math.PI);
    box(hinge, 0.05, 2.35, 0.05, steel, -s * 1.12, 0, -0.05, false);
    return { hinge, s };
  });
  const rear = sign(g, 2.0, 0.34, ['CAUTION: ACTUAL POUNDS'], '#fff', '#b91c1c', 0, -0.52, -3.56);
  rear.rotation.y = Math.PI;
  for (const s of [-1, 1]) box(g, 0.34, 0.42, 1.0, steel, s * 1.14, -0.7, 0.3);

  // cab
  for (const s of [-1, 1]) {
    box(g, 0.16, 0.8, 1.6, red, s * 1.14, -0.05, 2.45);
    box(g, 0.12, 1.3, 0.12, red, s * 1.14, 1.0, 3.2);
    box(g, 0.12, 1.3, 0.12, red, s * 1.14, 1.0, 1.7);
    ball(g, 0.16, dark, s * 1.45, 0.75, 3.25);
  }
  box(g, 2.45, 0.16, 1.75, red, 0, 1.72, 2.45);
  box(g, 2.45, 0.8, 0.14, red, 0, -0.05, 1.65);
  box(g, 2.45, 1.0, 0.7, red, 0, -0.2, 3.55, 0.035, 0.3);
  const lights = [-1, 1].map((s) => ball(g, 0.19, 0xfef9c3, s * 0.8, -0.1, 3.9));
  box(g, 1.0, 0.3, 0.05, steel, 0, -0.2, 3.92);
  box(g, 2.6, 0.25, 0.3, steel, 0, -0.62, 3.98);
  cyl(g, 0.17, 0.17, 0.6, dark, 0, -0.36, 4.14).rotation.z = Math.PI / 2;
  cyl(g, 0.13, 0.13, 0.5, yellow, 0, -0.36, 4.14, false).rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) cyl(g, 0.09, 0.09, 1.6, steel, s * 0.9, 1.5, 1.45);
  // interior
  box(g, 2.2, 0.22, 0.45, 0x374151, 0, 0.3, 3.05);
  const wheelMount = group(g, 0.58, 0.45, 2.8);
  wheelMount.rotation.x = -0.45;
  const steering = group(wheelMount);
  steering.add(new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.04, 8, 24), mat(dark)));
  box(steering, 0.55, 0.05, 0.03, dark, 0, 0, 0, false);
  for (const s of [-1, 1]) {
    box(g, 0.65, 0.2, 0.65, 0x44403c, s * 0.58, -0.2, 2.15);
    box(g, 0.65, 0.8, 0.16, 0x44403c, s * 0.58, 0.2, 1.84);
  }
  const dash = painted(0.46, 0.17, 256, 96, (c, W, H, speed = 0, gear = 'P', on = false) => {
    c.fillStyle = '#111827';
    c.fillRect(0, 0, W, H);
    c.fillStyle = on ? '#4ade80' : '#6b7280';
    c.font = '900 52px monospace';
    c.fillText(String(Math.round(speed)).padStart(2, '0'), 14, 62);
    c.font = '700 22px sans-serif';
    c.fillText('mph-ish', 80, 62);
    c.fillStyle = '#facc15';
    c.font = '900 52px monospace';
    c.fillText(gear, 205, 66);
  });
  dash.mesh.position.set(0.58, 0.38, 2.8);
  dash.mesh.rotation.set(-0.25, Math.PI, 0);
  g.add(dash.mesh);

  // trolley hoist: two rails in the roof that unfold out the back, a beam riding
  // them, and a trolley riding the beam
  for (const s of [-1, 1]) box(g, 0.09, 0.12, 4.55, yellow, s * 1.17, 2.22, -1.31, false);
  const ext = group(g, 0, 2.22, -3.64);
  for (const s of [-1, 1]) {
    box(ext, 0.1, 0.13, 3.95, yellow, s * 1.17, 0, -1.975);
    box(ext, 0.09, 0.09, 2.72, yellow, s * 1.24, -0.8, -1.1).rotation.x = 0.629; // folding brace
  }
  box(ext, 2.45, 0.12, 0.11, yellow, 0, 0, -3.95);
  ext.visible = false;
  const beam = group(g, 0, 2.1, 0.6);
  box(beam, 2.42, 0.13, 0.18, blue, 0, 0, 0);
  const trolley = group(beam);
  box(trolley, 0.36, 0.2, 0.34, dark, 0, -0.1, 0);
  const cable = cyl(g, 0.025, 0.025, 1, dark, 0, 1.5, 0.6, false);
  const bar = group(g);
  box(bar, 0.85, 0.13, 0.14, yellow, 0, 0, 0);
  for (const s of [-1, 1]) cyl(bar, 0.025, 0.025, 0.18, dark, s * 0.34, -0.13, 0, false);
  ball(bar, 0.07, red, 0, 0.1, 0);
  cable.visible = bar.visible = false;
  box(g, 0.14, 0.45, 0.32, 0x16a34a, 1.41, -0.02, -3.25); // hoist controls
  const amber = ball(g, 0.14, 0xf97316, 0, 1.9, 2.45);
  const bed = group(g);

  const wheels = [];
  // the first four carry the truck; the middle pair is along for the look of the thing
  for (const [x, z] of [[1.15, 2.7], [-1.15, 2.7], [1.15, -2.2], [-1.15, -2.2], [1.15, -0.98], [-1.15, -0.98]]) {
    const w = group(g, x, -0.75, z);
    const spin = group(w);
    cyl(spin, 0.58, 0.58, 0.46, dark, 0, 0, 0, true, 20).rotation.z = Math.PI / 2;
    cyl(spin, 0.27, 0.27, 0.48, steel, 0, 0, 0, false, 12).rotation.z = Math.PI / 2;
    box(spin, 0.49, 0.12, 0.46, 0xe5e7eb, 0, 0, 0, false);
    wheels.push({ root: w, spin });
  }
  return { group: g, wheels, steering, lights, dash, amber, bed, shell, doors, hoist: { ext, beam, trolley, cable, bar }, bobbleHead: null };
}

export function forklift() {
  const g = new THREE.Group();
  const yellow = 0xfacc15, dark = 0x1f2937;
  box(g, 1.1, 0.55, 1.4, yellow, 0, 0.05, -0.1, 0.03, 0.25);
  box(g, 1.14, 0.5, 0.35, dark, 0, 0.05, -0.85);
  for (const x of [-0.5, 0.5]) for (const z of [-0.6, 0.35]) box(g, 0.07, 1.2, 0.07, dark, x, 0.9, z);
  box(g, 1.15, 0.07, 1.1, dark, 0, 1.52, -0.12);
  box(g, 0.45, 0.14, 0.45, 0x44403c, 0, 0.4, -0.4);
  eye(g, -0.25, 0.12, 0.62, 0.15);
  eye(g, 0.25, 0.12, 0.62, 0.15);
  for (const x of [-0.45, 0.45]) box(g, 0.1, 1.9, 0.1, dark, x, 0.55, 0.72);
  const forks = group(g, 0, -0.35, 0.8);
  box(forks, 1.0, 0.12, 0.08, dark, 0, 0.1, 0);
  for (const x of [-0.3, 0.3]) box(forks, 0.14, 0.06, 0.9, 0x9ca3af, x, 0.02, 0.45);
  for (const x of [-0.56, 0.56]) for (const z of [-0.6, 0.4]) cyl(g, 0.25, 0.25, 0.22, dark, x, -0.22, z).rotation.z = Math.PI / 2;
  return { group: g, forks };
}

export function weightCart() {
  const g = new THREE.Group();
  const orange = 0xf97316, dark = 0x1f2937, iron = 0x4b5563, steel = 0x9ca3af;
  // the body IS the certified 5,000 lb; the steel deck on top carries more
  box(g, 1.8, 0.42, 2.4, orange, 0, 0.05, 0);
  box(g, 1.7, 0.06, 2.25, steel, 0, 0.29, 0);
  for (const z of [-1.16, 1.16]) box(g, 1.7, 0.1, 0.08, iron, 0, 0.36, z);
  for (const s of [-1, 1]) {
    sign(g, 2.0, 0.38, ['CERTIFIED CART · 5,000 LB'], '#fff', '#c2410c', s * 0.91, 0.06, 0).rotation.y = (s * Math.PI) / 2;
    sign(g, 1.1, 0.38, ['+20,000 MAX'], '#ffd84d', '#2a1a12', 0, 0.06, s * 1.21).rotation.y = s > 0 ? 0 : Math.PI;
  }
  box(g, 0.1, 0.45, 0.1, dark, 0.8, 0.5, -1.1);
  ball(g, 0.08, 0xef4444, 0.8, 0.78, -1.1);
  for (const x of [-0.95, 0.95]) for (const z of [-0.85, 0.85]) cyl(g, 0.17, 0.17, 0.16, dark, x, -0.18, z).rotation.z = Math.PI / 2;
  const bed = new THREE.Group();
  bed.position.y = 0.32;
  g.add(bed);
  return { group: g, bed };
}

export function pressureWasher() {
  const g = new THREE.Group();
  box(g, 0.42, 0.3, 0.5, 0xdc2626, 0, 0, 0);
  box(g, 0.3, 0.14, 0.3, 0x1f2937, 0, 0.2, 0);
  for (const x of [-0.24, 0.24]) cyl(g, 0.12, 0.12, 0.08, 0x111827, x, -0.14, -0.14).rotation.z = Math.PI / 2;
  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 8, 20), mat(0xfacc15));
  hose.position.set(0, 0.06, 0.27);
  g.add(hose);
  return g;
}

// ---------- what is in your hand ----------
export function tool(id) {
  const g = new THREE.Group();
  const steel = 0xcbd5e1;
  const driver = (color, len, thick) => {
    cyl(g, thick * 1.9, thick * 1.9, len * 0.45, color, 0, -len * 0.22, 0);
    cyl(g, thick, thick, len * 0.55, steel, 0, len * 0.27, 0);
  };
  if (id === 'tweeker') {
    driver(0x22c55e, 0.22, 0.008);
    ball(g, 0.02, 0x166534, 0, -0.21, 0);
  } else if (id === 'phillips') {
    driver(0xef4444, 0.34, 0.016);
    ball(g, 0.028, steel, 0, 0.19, 0);
  } else if (id === 'flathead') {
    driver(0x2563eb, 0.34, 0.016);
    box(g, 0.06, 0.05, 0.018, steel, 0, 0.19, 0);
  } else if (id === 'wrench') {
    box(g, 0.055, 0.34, 0.03, steel, 0, -0.04, 0);
    const jaw = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.027, 8, 16, Math.PI * 1.5), mat(steel));
    jaw.position.y = 0.19;
    jaw.rotation.z = Math.PI * 0.75;
    g.add(jaw);
  } else if (id === 'strippers') {
    for (const s of [-1, 1]) {
      box(g, 0.038, 0.22, 0.035, 0xfacc15, s * 0.045, -0.08, 0).rotation.z = s * 0.25;
      box(g, 0.028, 0.14, 0.025, steel, -s * 0.018, 0.09, 0).rotation.z = s * 0.2;
    }
  } else if (id === 'meter') {
    box(g, 0.17, 0.27, 0.07, 0xfacc15);
    box(g, 0.13, 0.08, 0.02, 0x064e3b, 0, 0.06, 0.04, false);
    cyl(g, 0.038, 0.038, 0.03, 0x1f2937, 0, -0.05, 0.045).rotation.x = Math.PI / 2;
  } else if (id === 'cutter') {
    box(g, 0.055, 0.24, 0.035, 0xf97316, 0, -0.05, 0);
    box(g, 0.038, 0.11, 0.008, steel, 0.006, 0.12, 0).rotation.z = -0.15;
  } else if (id === 'washer') {
    box(g, 0.07, 0.16, 0.08, 0xdc2626, 0, -0.1, 0.02);
    cyl(g, 0.018, 0.018, 0.55, 0x1f2937, 0, 0.18, 0);
    cyl(g, 0.03, 0.018, 0.06, 0xfacc15, 0, 0.47, 0);
  } else if (id === 'hammer') {
    cyl(g, 0.022, 0.027, 0.36, 0x92400e, 0, -0.06, 0);
    box(g, 0.2, 0.09, 0.09, 0x6b7280, 0, 0.15, 0);
  }
  return g;
}

export function toolbag() {
  const g = new THREE.Group();
  box(g, 0.6, 0.3, 0.3, 0x92400e, 0, 0.15, 0, true, 0.35);
  box(g, 0.62, 0.06, 0.32, 0x57250c, 0, 0.3, 0);
  const t = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.028, 8, 20, Math.PI), mat(0x1f2937));
  t.position.y = 0.33;
  g.add(t);
  for (const [id, x] of [['wrench', -0.18], ['phillips', 0], ['hammer', 0.18]]) {
    const m = tool(id);
    m.position.set(x, 0.42, 0);
    g.add(m);
  }
  return g;
}

// every loose thing remembers how it was made, so a saved day can make it again
const tagged = (make, kind) => (...args) => Object.assign(make(...args), { recipe: [kind, ...args] });
export const junk = tagged(junkDef, 'junk');
export const hayBale = tagged(hayBaleDef, 'hayBale');
export const oldScale = tagged(oldScaleDef, 'oldScale');
export const plug = tagged(plugDef, 'plug');
export const cat = tagged(catDef, 'cat');
export const part = tagged(partDef, 'part');
export const gear = tagged(gearDef, 'gear');
export const remake = ([kind, ...args]) => ({ junk, hayBale, oldScale, plug, cat, part, gear })[kind](...args);
