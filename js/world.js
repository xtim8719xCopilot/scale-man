// The town: roads, customer sites, the shop, and far too many trees.
import * as THREE from 'three';
import { G, RAPIER, GRP, ALL, groups, addStaticBox, v3, rand, pick } from './core.js';
import { box, ball, cyl, group, sign, mat, eye } from './gfx.js';
import { cow, person } from './models.js';
import { SITES, HQ, MUD, HALF, ROADS, inMud, groundY, roadDistance, buildTerrain } from './terrain.js';

export { SITES, HQ, inMud };

export function buildWorld() {
  const scene = G.scene;
  const anchors = [];

  // sky and light
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 24, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color(0x3b9ae8) }, low: { value: new THREE.Color(0xd7f1ff) } },
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 low; varying vec3 p; void main(){ float h = clamp(normalize(p).y * 1.8, 0.0, 1.0); gl_FragColor = vec4(mix(low, top, h), 1.0); }',
    }),
  );
  scene.add(sky);
  scene.fog = new THREE.Fog(0xcfeaff, 120, 430);
  scene.add(new THREE.HemisphereLight(0xfff7e6, 0x5b8c3a, 1.25));
  const sun = new THREE.DirectionalLight(0xfff0cf, 1.7);
  sun.castShadow = true;
  const mapSize = G.input.touch ? 1024 : 2048;
  sun.shadow.mapSize.set(mapSize, mapSize);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, near: 1, far: 140 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  buildTerrain();
  const flat = (x, z, w, d, color, y = 0.012) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  // speed bumps, because suspension is comedy
  for (const [x, z, w, d] of [[-22, 8, 0.5, 8], [10, 40, 8, 0.5]]) {
    box(scene, w, 0.14, d, 0xfacc15, x, 0.03, z);
    addStaticBox(x, 0.04, z, w / 2, 0.06, d / 2);
  }

  // the mud
  for (let i = 0; i < 46; i++) {
    const x = rand(MUD.x0 + 1, MUD.x1 - 1), z = rand(MUD.z0 + 1, MUD.z1 - 1);
    const m = ball(scene, rand(0.2, 0.7), pick([0x5c3a1e, 0x7a5230]), x, groundY(x, z) - 0.05, z, false);
    m.scale.y = 0.18;
  }
  const post = (x, z) => {
    const y = groundY(x, z);
    cyl(scene, 0.2, 0.24, 1.3, 0x78350f, x, y + 0.65, z);
    cyl(scene, 0.22, 0.22, 0.2, 0xfacc15, x, y + 1.2, z);
    G.world.createCollider(RAPIER.ColliderDesc.cylinder(0.65, 0.22).setTranslation(x, y + 0.65, z).setCollisionGroups(groups(GRP.STATIC, ALL)));
    anchors.push(v3(x, y + 0.8, z));
  };
  for (const [x, z] of [[5, -13], [-5, -13], [4, -18], [5, 14], [-5, 14]]) post(MUD.x + x, MUD.z + z);
  const fenceRun = (x, z0, z1) => {
    const y = MUD.elev;
    for (let z = z0; z <= z1; z += 3) box(scene, 0.18, 1.1, 0.18, 0x9a6b3f, x, y + 0.55, z);
    for (const h of [0.55, 0.95]) box(scene, 0.08, 0.1, z1 - z0, 0x9a6b3f, x, y + h, (z0 + z1) / 2);
    addStaticBox(x, y + 0.6, (z0 + z1) / 2, 0.12, 0.6, (z1 - z0) / 2);
  };
  fenceRun(MUD.x - 8, MUD.z - 9, MUD.z + 9);
  fenceRun(MUD.x + 8, MUD.z - 9, MUD.z + 9);
  sign(scene, 3.4, 1.1, ['MUD AHEAD', 'Winch posts provided. Dignity not.'], '#fde047', '#3f2a1c', MUD.x + 6, groundY(MUD.x + 6, MUD.z + 17) + 2, MUD.z + 17);
  cyl(scene, 0.08, 0.08, 1.6, 0x6b4423, MUD.x + 6, groundY(MUD.x + 6, MUD.z + 17) + 0.8, MUD.z + 16.95);

  // ---------- shop ----------
  const hq = group(scene, HQ.x, 0, HQ.z);
  flat(HQ.x, HQ.z, 14, 9, 0x94a3b8, 0.025);
  box(hq, 14, 3.8, 0.3, 0xfde68a, 0, 1.9, -4.5);
  addStaticBox(HQ.x, 1.9, HQ.z - 4.5, 7, 1.9, 0.15);
  for (const s of [-1, 1]) {
    box(hq, 0.3, 3.8, 9, 0xfcd34d, s * 7, 1.9, 0);
    addStaticBox(HQ.x + s * 7, 1.9, HQ.z, 0.15, 1.9, 4.5);
  }
  box(hq, 14.8, 0.3, 6.5, 0x1e40af, 0, 3.95, -1.6);
  sign(hq, 10, 1.8, ['TIP-TOP SCALE CO.', 'We weigh so you don\'t have to'], '#ffd84d', '#1e3a8a', 0, 5.05, 1.6);
  // parts shelf
  for (const y of [0.5, 1.25, 2]) box(hq, 4.4, 0.08, 0.8, 0x6b7280, -3.6, y, -3.8);
  for (const x of [-5.8, -1.4]) box(hq, 0.1, 2.2, 0.8, 0x374151, x, 1.1, -3.8);
  addStaticBox(HQ.x - 3.6, 1.1, HQ.z - 3.8, 2.2, 1.1, 0.4);
  const colors = [0xd1d5db, 0x9ca3af, 0x1f2937, 0xd8a15e, 0x60a5fa, 0xf87171];
  for (const y of [0.72, 1.47, 2.22]) for (let x = -5.3; x < -1.7; x += 0.72) box(hq, rand(0.3, 0.55), rand(0.22, 0.4), 0.45, pick(colors), x, y, -3.8);
  sign(hq, 3.2, 0.6, ['PARTS SHELF'], '#fff', '#b91c1c', -3.6, 2.85, -3.9);
  // work bench, coffee, time clock
  box(hq, 2.4, 0.12, 1, 0x9a6b3f, 1.9, 0.9, -3.6);
  for (const x of [0.8, 3]) box(hq, 0.12, 0.9, 0.9, 0x6b4423, x, 0.45, -3.6);
  addStaticBox(HQ.x + 1.9, 0.48, HQ.z - 3.6, 1.2, 0.48, 0.5);
  box(hq, 0.8, 1.0, 0.7, 0x7c2d12, 4.9, 0.5, -3.9);
  box(hq, 0.55, 0.6, 0.45, 0x111827, 4.9, 1.3, -3.9);
  sign(hq, 1.3, 0.5, ['COFFEE', 'Since 1987'], '#fff', '#7c2d12', 4.9, 2.1, -4.3);
  addStaticBox(HQ.x + 4.9, 0.8, HQ.z - 3.9, 0.4, 0.8, 0.35);
  box(hq, 0.16, 0.6, 0.5, 0x111827, 6.78, 1.5, -0.6);
  sign(hq, 1.2, 0.45, ['TIME CLOCK'], '#fff', '#111827', 6.8, 2.15, -0.6).rotation.y = -Math.PI / 2;
  // weight bay
  flat(14.5, -12, 9, 10, 0x9ca3af, 0.028);
  sign(scene, 5, 1, ['WEIGHT BAY', 'Lift with your legs, cry with your eyes'], '#fff', '#111827', 14.5, 2.2, -17);
  for (const x of [12.2, 16.8]) { cyl(scene, 0.08, 0.08, 1.8, 0x374151, x, 0.9, -17.05); addStaticBox(x, 0.9, -17.05, 0.1, 0.9, 0.1); }
  box(scene, 2.2, 0.1, 0.9, 0x9a6b3f, 12, 0.75, -15.2);
  for (const x of [11, 13]) box(scene, 0.1, 0.75, 0.8, 0x6b4423, x, 0.37, -15.2);
  addStaticBox(12, 0.4, -15.2, 1.1, 0.4, 0.45);

  // ---------- customer sites ----------
  const sites = {};
  for (const [id, s] of Object.entries(SITES)) {
    const g = group(scene, s.x, s.elev, s.z);
    g.rotation.y = s.yaw;
    g.updateMatrixWorld(true);
    const at = (x, y, z) => g.localToWorld(v3(x, y, z));
    const solid = (x, y, z, hx, hy, hz) => {
      const p = at(x, y, z);
      addStaticBox(p.x, p.y, p.z, hx, hy, hz, s.yaw);
    };
    const site = { id, ...s, group: g };
    if (!s.outdoor) {
      const f = at(0, 0, -0.6);
      const pad = flat(f.x, f.z, 10, 8, 0xd6d3d1, s.elev + 0.026);
      pad.rotation.z = s.yaw;
      box(g, 10, 3.4, 0.3, s.wall, 0, 1.7, -4.4);
      solid(0, 1.7, -4.4, 5, 1.7, 0.15);
      for (const k of [-1, 1]) {
        box(g, 0.3, 3.4, 5.4, s.wall, k * 5, 1.7, -1.85);
        solid(k * 5, 1.7, -1.85, 0.15, 1.7, 2.7);
        box(g, 0.22, 3.4, 0.22, 0xf8fafc, k * 5, 1.7, 3);
        solid(k * 5, 1.7, 3, 0.11, 1.7, 0.11);
      }
      box(g, 10.8, 0.28, 4.4, s.roof, 0, 3.55, -2.6);
      sign(g, 7, 1.4, s.board, '#fffbeb', '#1f2937', 0, 4.4, -0.4);
      for (const x of [-3, 3]) {
        box(g, 1.4, 1.1, 0.1, 0x7dd3fc, x, 2, -4.22);
        box(g, 1.55, 0.1, 0.14, 0xf8fafc, x, 2, -4.2, false);
      }
      site.spot = at(0, 0, -1.5);
      site.customerPos = at(2.7, 0, 0.4);
    } else if (id === 'grain') {
      site.spot = at(0, 0, 0);
      site.customerPos = at(5.2, 0, 2.6);
      sign(g, 7, 1.6, s.board, '#fde047', '#14532d', -8, 3.2, 2);
      for (const x of [-10.8, -5.2]) { cyl(g, 0.12, 0.12, 2.6, 0x6b4423, x, 1.3, 1.95); solid(x, 1.3, 1.95, 0.14, 1.3, 0.14); }
      for (const [x, z, h] of [[-8, -8, 11], [-8, 9, 9], [9, -7, 12]]) {
        cyl(g, 2.4, 2.4, h, 0xd1d5db, x, h / 2, z);
        cyl(g, 0.3, 2.6, 1.6, 0x9ca3af, x, h + 0.8, z);
        eye(g, x - 0.6, h * 0.7, z + 2.45, 0.5);
        eye(g, x + 0.6, h * 0.7, z + 2.45, 0.5);
        solid(x, 2, z, 1.9, 2, 1.9);
      }
      box(g, 3.4, 2.8, 3.4, 0xb91c1c, 9, 1.4, -0.5);
      box(g, 3.9, 0.3, 3.9, 0x44403c, 9, 2.95, -0.5);
      solid(9, 1.4, -0.5, 1.7, 1.4, 1.7);
    } else if (id === 'quarry') {
      site.spot = at(0, 0, 0);
      site.customerPos = at(5.2, 0, 2.6);
      sign(g, 7, 1.6, s.board, '#fde047', '#3f2a1c', -8, 3.2, 2);
      for (const x of [-10.8, -5.2]) { cyl(g, 0.12, 0.12, 2.6, 0x6b4423, x, 1.3, 1.95); solid(x, 1.3, 1.95, 0.14, 1.3, 0.14); }
      box(g, 4, 3, 4, 0xd6a76c, 9, 1.5, -2);
      box(g, 4.5, 0.3, 4.5, 0x7c2d12, 9, 3.15, -2);
      box(g, 1, 2, 0.1, 0x6b4423, 9, 1, 0.05);
      solid(9, 1.5, -2, 2, 1.5, 2);
      for (const [x, z, r] of [[-10, -9, 4], [-8, -16, 3], [10, -12, 5], [-13, 9, 3]]) {
        const pile = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.9, 9), mat(0x9ca3af));
        pile.position.set(x, r * 0.45, z);
        pile.castShadow = true;
        g.add(pile);
        solid(x, r * 0.2, z, r * 0.55, r * 0.3, r * 0.55);
      }
    } else if (id === 'mine') {
      site.spot = at(0, 0, 0);
      site.customerPos = at(5.2, 0, 2.6);
      sign(g, 7, 1.6, s.board, '#fde047', '#111827', -9, 3.2, 3);
      for (const x of [-11.8, -6.2]) { cyl(g, 0.12, 0.12, 2.6, 0x6b4423, x, 1.3, 2.95); solid(x, 1.3, 2.95, 0.14, 1.3, 0.14); }
      // the headframe, with its big wheel
      for (const x of [-13, -9]) for (const k of [-1, 1]) {
        box(g, 0.28, 10, 0.28, 0x7f1d1d, x, 4.9, -8 + k * 1.3).rotation.x = -k * 0.24;
        solid(x, 1.5, -8 + k * 2.3, 0.3, 1.5, 0.3);
      }
      box(g, 4.6, 0.3, 0.7, 0x374151, -11, 9.7, -8);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.16, 8, 24), mat(0x1f2937));
      wheel.position.set(-11, 10.9, -8);
      g.add(wheel);
      for (const a of [0, 1.05, 2.1]) box(g, 2.7, 0.08, 0.08, 0x1f2937, -11, 10.9, -8, false).rotation.z = a;
      for (const [x, z, r] of [[10, -13, 5], [13, 8, 4], [-12, 11, 3.5]]) {
        const pile = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.9, 9), mat(0x1c1917));
        pile.position.set(x, r * 0.45, z);
        pile.castShadow = true;
        g.add(pile);
        solid(x, r * 0.2, z, r * 0.55, r * 0.3, r * 0.55);
      }
      box(g, 3.6, 2.6, 4, 0x64748b, 9, 1.3, -3);
      box(g, 4, 0.25, 4.4, 0x1f2937, 9, 2.72, -3);
      box(g, 0.1, 1.9, 0.9, 0xfacc15, 7.18, 0.95, -3);
      solid(9, 1.3, -3, 1.8, 1.3, 2);
      // a mine cart that has given up
      box(g, 1.5, 0.8, 1.1, 0x57534e, -7, 0.75, 8);
      ball(g, 0.65, 0x1c1917, -7, 1.15, 8).scale.y = 0.55;
      for (const x of [-7.5, -6.5]) for (const z of [7.45, 8.55]) cyl(g, 0.22, 0.22, 0.1, 0x111827, x, 0.24, z).rotation.x = Math.PI / 2;
      solid(-7, 0.7, 8, 0.75, 0.7, 0.55);
    } else {
      site.spot = at(0, 0, 0);
      site.customerPos = at(-3.4, 0, 1.9);
      sign(g, 6, 1.5, s.board, '#fef3c7', '#7f1d1d', 7, 3, 3);
      for (const x of [4.6, 9.4]) { cyl(g, 0.1, 0.1, 2.4, 0x6b4423, x, 1.2, 2.95); solid(x, 1.2, 2.95, 0.12, 1.2, 0.12); }
      box(g, 9, 4.5, 5, 0xb91c1c, 0, 2.25, -9);
      for (const k of [-1, 1]) box(g, 5, 0.3, 5.6, 0x44403c, k * 2.3, 5.3, -9).rotation.z = -k * 0.45;
      box(g, 2.6, 3, 0.1, 0x7f1d1d, 0, 1.5, -6.45);
      for (const a of [0.85, -0.85]) box(g, 0.14, 3.8, 0.05, 0xf8fafc, 0, 1.5, -6.38, false).rotation.z = a;
      solid(0, 2.25, -9, 4.5, 2.25, 2.5);
      const pal = cow();
      pal.position.set(8, 0, -4);
      pal.rotation.y = -0.8;
      g.add(pal);
      solid(8, 0.8, -4, 0.8, 0.8, 0.8);
    }
    sites[id] = site;
  }

  // ---------- roadside nonsense ----------
  const billboard = (x, z, yaw, lines, bg, fg) => {
    const y = groundY(x, z);
    const g = group(scene, x, y, z);
    g.rotation.y = yaw;
    for (const px of [-2.6, 2.6]) cyl(g, 0.14, 0.14, 3, 0x6b4423, px, 1.5, -0.08);
    sign(g, 7, 2.4, lines, bg, fg, 0, 3.8, 0);
    addStaticBox(x, y + 1.5, z, Math.abs(Math.cos(yaw)) * 2.7 + 0.2, 1.5, Math.abs(Math.sin(yaw)) * 2.7 + 0.2);
  };
  billboard(-20, 17, Math.PI, ["WORLD'S LARGEST SCALE", '(out of order since 2009)'], '#f97316', '#fff');
  billboard(-30, 0, 0, ['IS YOUR WEIGHT WRONG?', 'Call Tip-Top. Do not call your doctor.'], '#38bdf8', '#082f49');
  billboard(-62, 1, 0, ['HONK IF YOU\'RE LEVEL'], '#a3e635', '#1a2e05');
  billboard(19, 56, -Math.PI / 2, ['BIG EARL SAYS', '"Buy rocks."'], '#fde047', '#3f2a1c');
  billboard(2, 66, Math.PI, ['STEEP HILL AHEAD', 'Latch your load. Set your brake.'], '#facc15', '#111827');
  billboard(19, 15, Math.PI, ['BIG EARL\'S ↑', 'Up. Way up.'], '#fff', '#3f2a1c');
  billboard(-120, 15, Math.PI, ['DUSTY BOTTOM COAL ↗', 'Canaries welcome'], '#1c1917', '#fde047');
  billboard(37, 0, 0, ['KERNEL\'S GRAIN →', 'Over the ridge'], '#fff', '#14532d');
  billboard(-182, 15, Math.PI, ['BUTTERBALL ACRES ↓', 'Downhill, then mud'], '#fff', '#7f1d1d');

  // water tower with opinions
  const towerY = groundY(-20, -60);
  const tower = group(scene, -20, towerY, -60);
  for (const x of [-2, 2]) for (const z of [-2, 2]) cyl(tower, 0.2, 0.25, 9, 0x6b7280, x, 4.5, z);
  ball(tower, 3.6, 0x60a5fa, 0, 11, 0).scale.y = 0.8;
  eye(tower, -1.2, 11.6, 3.2, 0.9);
  eye(tower, 1.2, 11.6, 3.2, 0.9);
  box(tower, 2, 0.35, 0.2, 0x1e3a8a, 0, 9.9, 3.4);
  for (const x of [-22, -18]) for (const z of [-62, -58]) {
    addStaticBox(x, towerY + 2, z, 0.25, 2, 0.25);
    anchors.push(v3(x, towerY + 1, z));
  }

  buildScenery(anchors);

  return {
    sites,
    anchors,
    update(center, dt) {
      sun.position.set(center.x + 28, 52, center.z + 18);
      sun.target.position.copy(center);
      sky.position.set(center.x, center.y, center.z);
      for (const c of clouds) {
        c.position.x += dt * 0.7;
        if (c.position.x > 360) c.position.x = -360;
      }
    },
  };
}

const clouds = [];

function buildScenery(anchors) {
  const scene = G.scene;
  const blocked = (x, z, pad) => {
    if (roadDistance(x, z) < 5 + pad) return true;
    for (const s of Object.values(SITES)) if (Math.hypot(x - s.x, z - s.z) < (s.truck ? 25 : 19) + pad) return true;
    if (Math.abs(x) < 26 + pad && z > -30 - pad && z < 14) return true;
    if (Math.abs(x - MUD.x) < 10 + pad && Math.abs(z - MUD.z) < 22 + pad) return true;
    if (Math.hypot(x + 20, z + 60) < 8) return true;
    return false;
  };
  const spots = [];
  let tries = 0;
  while (spots.length < 650 && tries++ < 9000) {
    const x = rand(-270, 270), z = rand(-270, 270);
    if (blocked(x, z, 3) || spots.some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue;
    spots.push({ x, z, y: groundY(x, z) - 0.1, s: rand(0.8, 1.5) });
  }

  const inst = (geo, color, count) => {
    const m = new THREE.InstancedMesh(geo, mat(color), count);
    m.castShadow = true;
    scene.add(m);
    return m;
  };
  const n = spots.length;
  const trunks = inst(new THREE.CylinderGeometry(0.22, 0.34, 2.2, 8), 0x8b5a2b, n);
  const greens = [0x4caf50, 0x2e9e4a, 0x8bc34a].map((c) => inst(new THREE.IcosahedronGeometry(1.5, 1), c, n * 2));
  const counts = [0, 0, 0];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  spots.forEach((p, i) => {
    m4.compose(v3(p.x, p.y + 1.1 * p.s, p.z), q, v3(p.s, p.s, p.s));
    trunks.setMatrixAt(i, m4);
    const k = i % 3;
    m4.compose(v3(p.x, p.y + 2.9 * p.s, p.z), q, v3(p.s, p.s, p.s));
    greens[k].setMatrixAt(counts[k]++, m4);
    m4.compose(v3(p.x + 0.5 * p.s, p.y + 3.9 * p.s, p.z + 0.3), q, v3(p.s * 0.65, p.s * 0.65, p.s * 0.65));
    greens[k].setMatrixAt(counts[k]++, m4);
    G.world.createCollider(RAPIER.ColliderDesc.cylinder(1.1 * p.s, 0.3 * p.s).setTranslation(p.x, p.y + 1.1 * p.s, p.z).setCollisionGroups(groups(GRP.STATIC, ALL)));
    anchors.push(v3(p.x, p.y + 1, p.z));
  });
  greens.forEach((g, k) => { g.count = counts[k]; });

  const tufts = inst(new THREE.ConeGeometry(0.16, 0.4, 5), 0x57a63c, 2400);
  tufts.castShadow = false;
  const flowers = [0xfde047, 0xf472b6, 0xffffff].map((c) => inst(new THREE.SphereGeometry(0.09, 6, 4), c, 300));
  for (let i = 0; i < 2400; i++) {
    let x, z;
    // thickest around town, where you are on foot to see them
    do { x = rand(-220, 180); z = rand(-220, 230); } while (blocked(x, z, 0.5));
    m4.compose(v3(x, groundY(x, z) + 0.18, z), q, v3(1, rand(0.6, 1.4), 1));
    tufts.setMatrixAt(i, m4);
    if (i < 900) {
      const fx = x + rand(-1, 1), fz = z + rand(-1, 1);
      m4.compose(v3(fx, groundY(fx, fz) + 0.2, fz), q, v3(1, 1, 1));
      flowers[i % 3].setMatrixAt(Math.floor(i / 3), m4);
    }
  }

  // mountains on the horizon
  for (let i = 0; i < 52; i++) {
    const a = (i / 52) * Math.PI * 2;
    const r = 390 + rand(-12, 24);
    const h = new THREE.Mesh(new THREE.SphereGeometry(rand(40, 70), 14, 10), mat(pick([0x5fae4a, 0x4e9c44, 0x6dbb55])));
    h.position.set(Math.cos(a) * r, -4, Math.sin(a) * r);
    h.scale.y = rand(0.6, 1.3);
    scene.add(h);
  }
  const wall = HALF - 8;
  for (const [x, z, hx, hz] of [[0, -wall, wall, 2], [0, wall, wall, 2], [-wall, 0, 2, wall], [wall, 0, 2, wall]]) addStaticBox(x, 30, z, hx, 40, hz);

  for (let i = 0; i < 40; i++) {
    const c = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puffMesh = new THREE.Mesh(new THREE.SphereGeometry(rand(3, 6), 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
      puffMesh.position.set(j * 4.5 - 7, rand(-1, 1.5), rand(-2, 2));
      puffMesh.scale.y = 0.65;
      c.add(puffMesh);
    }
    c.position.set(rand(-360, 360), rand(65, 100), rand(-360, 360));
    scene.add(c);
    clouds.push(c);
  }
}

export { person };
