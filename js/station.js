// A truck or floor scale at a customer site, plus the service order being worked on it.
import * as THREE from 'three';
import { G, spawnItem, removeItem, itemState, itemFrom, addStaticBox, addInteractable, v3, rand, pick, clamp, puff } from './core.js';
import { box, ball, cyl, group, painted, sign, mat } from './gfx.js';
import * as M from './models.js';
import { Customer, Cow } from './npcs.js';
import { CUSTOMERS, PARTS, DARLENE, TOOLS, WIRES, PART_TOOL, TICKET_JOKES, CHECKS, HEALTHY, SUSPECTS, toolName } from './jobs.js';
import { REACTIONS, DWAYNE } from './mixups.js';
import { cellName } from './faults.js';

const corners = (x, y, z) => [[-x, y, -z], [x, y, -z], [-x, y, z], [x, y, z]];

const KINDS = {
  floor: {
    topY: 0.14, hx: 0.95, hz: 0.95, d: 0.2,
    comps: {
      lc_floor: corners(1.04, 0.09, 1.02),
      jbox: [-1.18, 0.18, -0.35],
      cable: [1.2, 0.09, -0.55],
      indicator: [1.5, 1.05, 0.2],
      power: [1.5, 0.22, 0.2],
      printer: [1.5, 0.68, 0.55],
      remote: [-1.5, 2.0, -1.35],
    },
    readout: { pos: [1.5, 1.45, 0.2], w: 0.85, h: 0.34 },
    remoteSize: [1.1, 0.44],
    under: [-0.6, 0.12, 1.1],
  },
  livestock: {
    topY: 0.16, hx: 1.4, hz: 0.95, d: 0.5,
    comps: {
      lc_floor: corners(1.52, 0.11, 1.03),
      jbox: [-1.72, 0.3, -0.2],
      cable: [1.72, 0.1, -0.45],
      indicator: [2.1, 1.15, 0.9],
      power: [2.1, 0.25, 0.9],
      printer: [2.1, 0.75, 1.25],
      remote: [-2.3, 2.2, -1.2],
    },
    readout: { pos: [2.1, 1.65, 0.9], w: 1.1, h: 0.44 },
    remoteSize: [1.4, 0.56],
    under: [-0.7, 0.12, 1.1],
  },
};

const TRUCK_CAPACITY = 200000;

// everything about a job in progress that is not rebuilt from the order itself
const SAVED = ['talked', 'stepI', 'steps', 'story', 'sprung', 'span', 'gain', 'zeroOff', 'zeroOk', 'secOk', 'asFoundSec', 'asFound', 'asLeft',
  'hadLoad', 'fudged', 'caughtCheating', 'stubborn', 'stickered', 'done', 'bonks', 'misses', 'elapsed', 'couriers', 'installed', 'plugged', 'tilt', 'mv', 'flatter', 'crated'];

// A truck scale is a row of deck sections. There is a pair of load cells at both ends and at every joint.
function truckSpec({ sections, len }) {
  const hz = (sections * len) / 2;
  const rows = Array.from({ length: sections + 1 }, (_, i) => clamp(-hz + i * len, -hz + 0.5, hz - 0.5));
  return {
    topY: 0.34, hx: 2.1, hz, d: 20, sections, len, rows,
    comps: {
      lc_truck: rows.flatMap((z) => [[-2.34, 0.22, z], [2.34, 0.22, z]]),
      jbox: [-3.15, 0.3, 0],
      cable: [2.35, 0.1, -0.9],
      indicator: [3.4, 1.15, 1.6],
      power: [3.4, 0.25, 1.6],
      printer: [3.4, 0.75, 2.05],
      remote: [3.4, 3.0, -2.2],
    },
    readout: { pos: [3.4, 1.75, 1.6], w: 1.4, h: 0.55 },
    remoteSize: [2.0, 0.8],
    under: [-2.35, 0.14, 1.6],
  };
}

const decimals = (d) => (d < 0.06 ? 2 : d < 1 ? 1 : 0);
const suspectOf = (partId) => (partId.startsWith('lc_') ? 'load_cell' : partId);

export class Station {
  constructor(job, site, game) {
    this.job = job;
    this.jobId = job.site;
    this.kind = job.kind;
    this.spec = { ...(this.kind === 'truck' ? truckSpec(job.scale) : KINDS[this.kind]), unit: 'lb' };
    this.site = site;
    this.game = game;
    this.group = new THREE.Group();
    this.group.position.copy(site.spot);
    this.group.rotation.y = site.yaw;
    G.scene.add(this.group);
    this.group.updateMatrixWorld(true);
    this.statics = [];
    this.inters = [];
    this.loose = []; // items this station spawned
    this.extras = []; // meshes added straight to the scene
    this.installed = !job.install;
    this.parts = [];
    for (const f of job.faults) this.addPart(f);
    this.binding = job.binding ? { done: false } : null;
    this.muck = [];
    this.story = { lie: job.lie, truth: job.truth, confess: job.confess };
    this.sprung = false; // has washing turned up something new
    this.plugged = !job.unplugged;
    this.cornerSeen = new Set();
    this.flags = [];
    this.tilt = { x: (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 0.8), y: (Math.random() < 0.5 ? -1 : 1) * rand(0.35, 0.8) };
    this.span = 1 + (Math.random() < 0.5 ? -1 : 1) * 0.002 * Math.round(rand(20, 55));
    this.zeroOff = (Math.random() < 0.5 ? -1 : 1) * job.need * rand(0.05, 0.14);
    this.zeroOk = false;
    // every section of a truck scale is off by its own amount
    const n = this.spec.sections ?? 0;
    this.gain = Array.from({ length: n }, () => 1 + (Math.random() < 0.5 ? -1 : 1) * 0.001 * Math.round(rand(3, 14)));
    this.secOk = Array(n).fill(false);
    this.asFoundSec = Array(n).fill(null);
    this.asFound = null;
    this.asLeft = null;
    this.hadLoad = false;
    this.fudged = false;
    this.caughtCheating = false;
    this.stubborn = !(G.game?.day === 1 && job.site === 'deli') && Math.random() < 0.3 ? (Math.random() < 0.5 ? -1 : 1) : 0;
    this.stickered = false;
    this.done = false;
    this.bonks = 0;
    this.misses = 0;
    this.notes = new Map(); // what your testing has shown so far
    this.elapsed = 0;
    this.stepI = 0;
    this.noiseT = 0;
    this.noise = 0;
    this.flatter = null;
    this.talked = false;
    this.courier = null; // Dwayne, inbound
    this.couriers = 0;
    this.crated = false;
    if (job.training) this.stubborn = 0;

    this.build();
    const who = CUSTOMERS[job.site];
    this.who = who;
    this.customer = new Customer(who, site.customerPos, site.yaw);
    this.customer.onBonk = () => {
      this.bonks++;
      this.game.say(this.customer, who.name, job.bonk);
      setTimeout(() => G.ui.radio('Darlene', pick(DARLENE.bonk)), 4200);
    };
    if (job.inspector) this.spawnInspector();
    this.spawnProps();
    this.makeSteps();
    this.addInteractions();
  }

  // ---------- construction ----------
  world(x, y, z) { return this.group.localToWorld(v3(x, y, z)); }

  solid(x, y, z, hx, hy, hz) {
    const p = this.world(x, y, z);
    const c = addStaticBox(p.x, p.y, p.z, hx, hy, hz, this.site.yaw);
    this.statics.push(c);
    return c;
  }

  build() {
    const s = this.spec, g = this.group, k = this.kind;
    this.deck = group(g);
    const deckColor = k === 'truck' ? 0x8b95a1 : 0xa8b0ba;
    box(this.deck, s.hx * 2, k === 'truck' ? s.topY : 0.13, s.hz * 2, deckColor, 0, k === 'truck' ? s.topY / 2 : s.topY - 0.07, 0, true, 0.04);
    const gap = k === 'floor' ? 0.34 : k === 'truck' ? 1.2 : 0.8;
    for (let z = -s.hz + gap / 2 + 0.05; z < s.hz; z += gap) box(this.deck, s.hx * 2 - 0.2, 0.012, k === 'floor' ? 0.04 : 0.09, 0x64748b, 0, s.topY + 0.002, z, false);
    for (const x of [-s.hx - 0.07, s.hx + 0.07]) box(this.deck, 0.14, k === 'truck' ? s.topY + 0.04 : 0.14, s.hz * 2, 0xfacc15, x, k === 'truck' ? (s.topY + 0.04) / 2 : 0.07, 0);
    this.deckSolid = [0, s.topY / 2, 0, s.hx, s.topY / 2, s.hz];

    if (k === 'livestock') {
      const z = -s.hz - 0.02;
      for (let x = -s.hx; x <= s.hx + 0.01; x += s.hx / 2) box(g, 0.1, 1.1, 0.1, 0x9a6b3f, x, 0.55, z);
      for (const y of [0.65, 1.02]) box(g, s.hx * 2, 0.09, 0.07, 0x9a6b3f, 0, y, z);
      this.solid(0, 0.55, z, s.hx, 0.55, 0.06);
    }
    if (k === 'truck') {
      // the joints between sections, and a number on each so you know where you are
      for (let i = 1; i < s.sections; i++) {
        box(this.deck, s.hx * 2, 0.03, 0.34, 0x111827, 0, s.topY + 0.008, -s.hz + i * s.len, false);
        for (const x of [-s.hx - 0.07, s.hx + 0.07]) box(this.deck, 0.18, s.topY + 0.08, 0.34, 0x111827, x, (s.topY + 0.08) / 2, -s.hz + i * s.len, false);
      }
      for (let i = 0; i < s.sections; i++) {
        const n = painted(1.9, 1.9, 128, 128, (ctx, W, H) => {
          ctx.font = '900 100px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#1f2937';
          ctx.fillText(String(i + 1), W / 2, H / 2 + 6);
        });
        n.mesh.rotation.x = -Math.PI / 2;
        n.mesh.position.set(0.9, s.topY + 0.022, -s.hz + (i + 0.5) * s.len);
        n.mesh.material.transparent = true;
        this.deck.add(n.mesh);
      }
      // every load cell has its own cable running home to the J-box
      this.cables = group(g);
      s.comps.lc_truck.forEach(([x, , z], i) => {
        const side = Math.sign(x), lane = 2.52 + Math.floor(i / 2) * 0.055;
        box(this.cables, 0.03, 0.03, Math.abs(z) + 0.02, 0x111827, side * lane, 0.035, z / 2, false);
        box(this.cables, lane - 2.3, 0.03, 0.03, 0x111827, side * (lane + 2.3) / 2, 0.035, z, false);
      });
      // and under the deck to the box on the far side
      box(this.cables, 6.2, 0.03, 0.03, 0x111827, -0.1, 0.035, 0, false);
      cyl(g, 0.05, 0.05, 1.2, 0x64748b, 3.4, 0.6, -4.2);
      this.capSign = sign(g, 1.9, 0.6, [`CAPACITY ${TRUCK_CAPACITY.toLocaleString('en-US')} LB`, `${Math.round(s.hz * 2 * 3.281)} FT · d = ${s.d} lb`], '#fff', '#111827', 3.4, 1.4, -4.2);
      this.solid(3.4, 0.85, -4.2, 0.12, 0.85, 0.12);
      // ramps, so a vehicle can drive on for a very expensive reading. Longer than the cart's wheelbase,
      // so it sits at the ramp's angle on the way up.
      const run = 3, tilt = Math.atan(s.topY / run), long = Math.hypot(run, s.topY);
      for (const dir of [-1, 1]) {
        const ramp = box(g, s.hx * 2, 0.08, long, 0x6b7280, 0, s.topY / 2 - 0.04, dir * (s.hz + run / 2));
        ramp.rotation.x = dir * tilt;
        ramp.updateMatrixWorld(true);
        const p = ramp.getWorldPosition(v3());
        const q = ramp.getWorldQuaternion(new THREE.Quaternion());
        const c = addStaticBox(p.x, p.y, p.z, s.hx, 0.04, long / 2);
        c.setRotation(q);
        this.statics.push(c);
      }
    }
    if (this.installed) this.showDeck();
    else this.deck.visible = false;

    // readout(s)
    const screen = (ctx, W, H, text = '', color = '#4ade80') => {
      ctx.fillStyle = '#0b1f16';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.roundRect(6, 6, W - 12, H - 12, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = `900 ${Math.floor(H * 0.55)}px monospace`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, W - 62, H / 2 + 4);
      ctx.font = '700 26px sans-serif';
      ctx.fillText('lb', W - 20, H / 2 + 14);
    };
    this.screens = [];
    const addScreen = (pos, w, h, id) => {
      const p = painted(w, h, 384, 150, screen);
      p.mesh.position.set(...pos);
      p.mesh.material.side = THREE.DoubleSide;
      g.add(p.mesh);
      const post = cyl(g, 0.03, 0.03, pos[1] - h / 2, 0x64748b, pos[0], (pos[1] - h / 2) / 2, pos[2] - 0.06);
      this.screens.push({ ...p, id, post, last: null });
    };
    const r = s.readout;
    addScreen(r.pos, r.w, r.h, 'indicator');
    addScreen(s.comps.remote, s.remoteSize[0], s.remoteSize[1], 'remote');

    // every part of the system sits where you would find it
    this.compMeshes = {};
    for (const [id, at] of Object.entries(s.comps)) {
      const many = Array.isArray(at[0]);
      this.compMeshes[id] = (many ? at : [at]).map((p, i) => {
        const make = (bad) => {
          const m = M.part(id, bad).mesh;
          m.position.set(p[0], id === 'remote' ? p[1] - 0.6 : p[1], p[2]);
          m.scale.setScalar(k === 'floor' ? 0.75 : 1.15);
          g.add(m);
          return m;
        };
        return make(false);
      });
    }
    for (const p of this.parts) this.mountFault(p); // the damage is hidden until diagnosed
    if (!this.installed) {
      for (const list of Object.values(this.compMeshes)) for (const m of list) m.visible = false;
      for (const sc of this.screens) sc.mesh.visible = sc.post.visible = false;
    } else this.solidPosts();

    this.sticker = painted(0.3, 0.2, 128, 90, (ctx, W, H) => {
      ctx.fillStyle = this.job.inspector ? '#60a5fa' : '#4ade80';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#052e16';
      ctx.font = '900 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.job.inspector ? 'STATE SEAL' : 'CERTIFIED', W / 2, 36);
      ctx.fillText(this.job.inspector ? '(grudgingly)' : '(probably)', W / 2, 66);
    });
    this.sticker.mesh.position.set(r.pos[0], r.pos[1] - r.h / 2 - 0.16, r.pos[2] + 0.02);
    this.sticker.mesh.visible = false;
    g.add(this.sticker.mesh);
  }

  addPart(f) {
    const p = { ...f, id: f.part, done: false };
    this.parts.push(p);
    return p;
  }

  // the broken version of a part, hidden under the good-looking one
  mountFault(p) {
    const at = this.spec.comps[p.id];
    const make = (bad, pos) => {
      const m = M.part(p.id, bad).mesh;
      m.position.set(pos[0], p.id === 'remote' ? pos[1] - 0.6 : pos[1], pos[2]);
      m.scale.setScalar(this.kind === 'floor' ? 0.75 : 1.15);
      this.group.add(m);
      return m;
    };
    if (Array.isArray(at[0])) {
      p.pos = at[p.cell];
      p.cover = this.compMeshes[p.id][p.cell];
    } else if (p.cell !== undefined) {
      // one load cell's own cable: the damage is partway along its run
      const [x, , z] = this.spec.comps.lc_truck[p.cell];
      p.pos = [Math.sign(x) * 2.68, 0.1, Math.abs(z) < 1.6 ? 1.2 : z * 0.6];
      p.cover = make(false, p.pos);
    } else {
      p.pos = at;
      p.cover = this.compMeshes[p.id][0];
    }
    p.badMesh = make(true, p.pos);
    p.badMesh.visible = false;
  }

  // you cannot walk (or drive) through the indicator stand any more
  solidPosts() {
    for (const sc of this.screens) {
      const { x, y, z } = sc.post.position;
      this.solid(x, y, z, 0.07, y, 0.07);
    }
  }

  showDeck() {
    this.deck.visible = true;
    if (!this.deckCollider) this.deckCollider = this.solid(...this.deckSolid);
  }

  showAll() {
    this.installed = true;
    this.showDeck();
    for (const list of Object.values(this.compMeshes)) for (const m of list) m.visible = true;
    for (const sc of this.screens) sc.mesh.visible = sc.post.visible = true;
    this.solidPosts();
    this.plugged = false;
  }

  spawn(def, lx, ly, lz, extra = {}) {
    const it = spawnItem(def, this.world(lx, ly, lz), { yaw: this.site.yaw + rand(-0.6, 0.6), station: this, ...extra });
    this.loose.push(it);
    return it;
  }

  spawnInspector() {
    const look = { shirt: 0xd6d3d1, pants: 0x3f3f46, hair: 0x44403c, glasses: true, mustache: true, belly: 1.05 };
    const at = this.kind === 'truck' ? this.world(4.6, 0, -1) : this.world(-2.9, 0, 1.3);
    this.inspector = new Customer({ look }, at, this.site.yaw);
    box(this.inspector.model.userData.arms[0], 0.28, 0.36, 0.04, 0x92400e, 0, -0.55, 0.14);
    this.inspector.onBonk = () => {
      this.bonks++;
      G.ui.radio('Inspector Dimwald', 'You have struck an agent of the state. I am writing this down. In red.', 120);
    };
    this.watching = true;
    this.watchT = 5;
    this.icon = painted(0.7, 0.7, 128, 128, (ctx, W, H, t = '👀') => {
      ctx.font = '90px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t, W / 2, H / 2 + 6);
    });
    this.icon.mesh.material.depthWrite = false;
    this.icon.mesh.position.set(at.x, at.y + 2.6, at.z);
    G.scene.add(this.icon.mesh);
    this.extras.push(this.icon.mesh);
  }

  spawnProps() {
    const s = this.spec, j = this.job;
    this.junkItems = [];
    let surface = s.topY;
    if (!this.installed) {
      this.oldItem = this.spawn(M.oldScale(), 0, 0.2, 0, { yaw: this.site.yaw });
      surface = 0.32;
    }
    j.junk.forEach((kind, i) => {
      if (j.wash && i > 0) return;
      const def = M.junk(kind);
      const n = j.junk.length;
      let x = (i - (n - 1) / 2) * Math.min(s.hx * 0.75, 0.9);
      let z = (i % 2 ? 1 : -1) * s.hz * 0.3;
      if (kind === 'package') { x = 0; z = 0; }
      this.junkItems.push(this.spawn(def, x, surface + def.half[1] + 0.05, z));
    });
    if (j.cat) {
      this.cat = this.spawn(M.cat(), 2.2, 0.4, 1.4);
      this.catT = 6;
      this.crate = group(this.group, -2.4, 0, 0.9);
      box(this.crate, 1.0, 0.1, 0.9, 0x1d4ed8, 0, 0.05, 0);
      for (const [x, z, w, d] of [[-0.5, 0, 0.08, 0.9], [0.5, 0, 0.08, 0.9], [0, -0.45, 1.0, 0.08]]) box(this.crate, w, 0.55, d, 0x3b82f6, x, 0.33, z);
      sign(this.crate, 0.7, 0.22, ['CHAIRMAN'], '#fff', '#1d4ed8', 0, 0.35, 0.46);
    }
    if (j.cow) this.cow = new Cow(this.world(0, s.topY, 0), this.site.yaw + Math.PI / 2);
    if (j.install || j.unplugged) {
      this.outletPos = this.world(-1.75, 0.45, 0.35);
      box(this.group, 0.12, 1.0, 0.12, 0x9a6b3f, -1.75, 0.5, 0.2);
      box(this.group, 0.26, 0.34, 0.08, 0xf8fafc, -1.75, 0.5, 0.29);
      for (const x of [-0.05, 0.05]) box(this.group, 0.03, 0.08, 0.02, 0x111827, -1.75 + x, 0.52, 0.34, false);
      if (j.unplugged) this.plugItem = this.spawn(M.plug(), -2.0, 0.15, 1.0);
    }
    for (const cell of j.muck?.cells ?? []) {
      const [x, , z] = s.comps[this.kind === 'truck' ? 'lc_truck' : 'lc_floor'][cell];
      const small = this.kind === 'truck' ? 1 : 0.6;
      const m = group(this.group, x, 0.08, z);
      for (let i = 0; i < 6; i++) {
        const b = ball(m, rand(0.14, 0.3) * small, j.muck.color, rand(-0.22, 0.22) * small, rand(0, 0.12), rand(-0.45, 0.45) * small);
        b.scale.y = 0.6;
      }
      this.muck.push({ mesh: m, cell, hp: 1 });
    }
    if (this.binding) {
      // a check rod, cranked tight, near one end
      const at = this.rodPos = [-(s.hx + 0.2), 0.3, s.hz - 1.4];
      box(this.group, 0.5, 0.07, 0.07, 0x475569, at[0], at[1], at[2]);
      this.rodNut = box(this.group, 0.16, 0.16, 0.16, 0xdc2626, at[0] - 0.22, at[1], at[2]);
    }
    if (j.debris) {
      this.debris = corners(s.hx + 0.28, 0.14, s.hz * 0.6).slice(0, 3).map(([x, y, z]) => {
        const m = group(this.group, x, y, z);
        ball(m, 0.19, 0x8d8475).scale.set(1.2, 0.8, 1);
        ball(m, 0.11, 0x6b4423, 0.14, -0.04, 0.1);
        return { mesh: m, out: false };
      });
    }
    if (j.wash) {
      this.grime = [];
      const count = this.kind === 'truck' ? 26 : 12;
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(rand(0.18, this.kind === 'truck' ? 0.55 : 0.3), 10, 6), mat(pick([0x5c3a1e, 0x7a5230, 0x3f5f2a])));
        m.scale.y = 0.14;
        m.position.set(rand(-s.hx * 0.85, s.hx * 0.85), s.topY + 0.02, rand(-s.hz * 0.85, s.hz * 0.85));
        this.group.add(m);
        this.grime.push({ mesh: m, hp: 1 });
      }
    }
  }

  makeSteps() {
    const j = this.job;
    const S = [];
    const add = (id, text, part) => S.push({ id, text, part });
    add('talk', `Talk to ${this.who.name} (get their version)`);
    if (j.cow) add('lure', 'Lure the cow off with hay (bale is in the weight bay)');
    if (this.junkItems.length) add('clear', 'Clear the junk off the scale');
    if (j.install) {
      add('haul', 'Haul the dead scale off the floor');
      add('place', `Set the ${PARTS[j.install].name} down where it goes`);
      add('unbox', 'Cut the box open (box cutter)');
      add('wire', 'Terminate the load cell leads (Tweeker)');
      add('plug', 'Plug it into the outlet');
      if (j.cat) add('cat', 'Put Chairman Meow in his crate');
    }
    if (this.parts.length || j.unplugged || j.symptom) add('diagnose', 'Find the real problem: test things, then write it up at the indicator');
    if (j.unplugged) add('plug', 'Plug. It. In.');
    // clean first, then repair
    if (this.muck.length && !j.wash) add('muck', `Blast the ${j.muck.name} off the load cells (pressure washer)`);
    if (j.debris) add('debris', 'Pry the debris out from under the deck (flathead)');
    if (this.binding) add('binding', 'Back off the check rod that is jammed tight (wrench)');
    if (j.wash) add('wash', 'Pressure wash the deck and the load cell pockets (hold USE with the wand)');
    this.parts.forEach((p, i) => S.push(...this.partSteps(i)));
    if (this.parts.some((p) => p.id === 'printer')) add('print', 'Print a test ticket');
    if (j.tighten) add('tighten', 'Snug up the J-box terminals (Tweeker)');
    if (this.kind !== 'truck' && (j.install || j.shift || j.tighten || this.parts.some((p) => p.corner))) add('level', 'Level the scale (wrench)');
    if (j.shift) add('shift', this.kind === 'truck' ? 'Shift test for Dimwald: test load on every section' : 'Shift test for Dimwald: test weight on all four corners');
    add('cal', 'Calibrate');
    add('sticker', j.inspector ? 'Seal it for the state' : 'Slap on the certification sticker');
    add('sign', `Get ${this.who.name} to sign`);
    this.steps = S;
  }

  partSteps(i) {
    const p = this.parts[i], name = PARTS[p.id].name.toLowerCase();
    const where = p.cell === undefined ? '' : ` at ${cellName(p.cell, this.kind === 'truck')}`;
    const S = [];
    const add = (id, text) => S.push({ id, text, part: i });
    if (p.corner) add('corners', this.kind === 'truck' ? 'Find the bad cell: meter them at the J-box (multimeter), or drive the test load over each row' : 'Corner test: set a test weight on each corner');
    add('pull', `Pull the dead ${name}${p.corner ? '' : where} (${toolName(PART_TOOL[p.id])})`);
    add('fit', `Carry a new ${name} over and set it in`);
    add('wire', 'Terminate the wires (Tweeker)');
    return S;
  }

  get step() { return this.done ? null : this.steps[this.stepI].id; }

  // the part the current step is about
  get fault() { return this.parts[this.steps[this.stepI].part] ?? null; }

  objective() {
    if (this.done) return 'Done!';
    if (this.step === 'cal') return this.calHint();
    if (this.step === 'talk') return `${this.steps[this.stepI].text}\n📻 Darlene says bring: ${this.job.advice}`;
    if (this.courier) return `${this.steps[this.stepI].text}\n🚚 Dwayne is on his way. Allegedly.`;
    const short = this.missing();
    if (short.length) return `${this.steps[this.stepI].text}\n📞 No ${PARTS[short[0]].name.toLowerCase()} here: open work orders to call it in`;
    return this.steps[this.stepI].text;
  }

  // have you worked out what the job really is?
  get known() {
    const i = this.steps.findIndex((s) => s.id === 'diagnose');
    return this.talked && (i < 0 || this.stepI > i);
  }

  headline() {
    if (this.known) return this.job.realTicket;
    if (!this.talked) return `Darlene says: ${this.job.ticket}`;
    return this.job.mixed ? 'Stories differ. Test it' : `${this.job.ticket}, allegedly`;
  }

  // parts and gear this job still needs that are nowhere near it
  missing() {
    if (this.done || !this.known) return [];
    const need = this.parts.filter((p) => !p.done && !p.hidden && this.steps.findIndex((s, i) => i >= this.stepI && s.id === 'fit' && this.parts[s.part] === p) >= 0).map((p) => p.id);
    if (this.job.install && (this.step === 'haul' || this.step === 'place')) need.push(this.job.install);
    if (this.dirty) need.push('washer');
    const near = (p) => Math.hypot(p.x - this.site.spot.x, p.z - this.site.spot.z) < 60;
    return need.filter((id) => !(
      G.player.held?.partId === id
      || [...G.items].some((it) => it.partId === id && near(it.body.translation()))
      || G.vehicles.some((v) => v.cargo.includes(id) && near(v.body.translation()))
    ));
  }

  // anything left that only water will shift
  get dirty() {
    return this.muck.some((m) => m.hp > 0) || !!this.grime?.some((g) => g.hp > 0);
  }

  callDwayne(id) {
    if (this.courier) return;
    this.courier = { id, t: G.time + rand(15, 25) };
    G.ui.radio('Darlene', pick(DWAYNE.going));
  }

  // he gets it wrong sometimes, but never twice on the same job
  deliver() {
    const { id } = this.courier;
    this.courier = null;
    this.couriers++;
    if (id === 'washer') {
      const v = G.vehicles.find((x) => x.point(0, 0, 0).distanceTo(this.site.spot) < 60);
      if (!v) { G.ui.radio('Dwayne', 'I have your washer and nowhere to plug it in. Bring a truck over here.', 190); return; }
      v.cargo.push('washer');
      v.paintBed();
      G.ui.radio('Dwayne', 'Washer is in your truck. You are welcome. I did not ask where the hose goes.', 190);
      return;
    }
    const wrong = !this.job.training && this.couriers === 1 && Math.random() < 0.35;
    const give = wrong ? pick(['remote', 'printer', 'power', 'indicator', 'cable', 'jbox'].filter((x) => x !== id)) : id;
    this.spawn(M.part(give), 4.4, 1.6, this.kind === 'truck' ? 4.2 : 2.2);
    puff(this.world(4.4, 0.4, this.kind === 'truck' ? 4.2 : 2.2), 0xd6b37a, 12, 1.4, 0.8);
    G.sfx.thunk();
    G.ui.radio('Dwayne', pick(wrong ? DWAYNE.wrong : DWAYNE.here), 190);
    G.ui.toast(`📦 Dwayne delivered: ${PARTS[give].name}`);
  }

  // ---------- the J-box, on a multimeter ----------
  cellReadings() {
    const s = this.spec;
    this.mv ??= s.comps.lc_truck.map((_, i) => {
      const end = i < 2 || i >= s.comps.lc_truck.length - 2;
      return (end ? 6 : 9) + rand(-0.2, 0.2);
    });
    const broken = (id) => this.parts.some((p) => p.id === id && !p.done);
    const dead = broken('power') || broken('indicator') || !this.plugged;
    const soup = broken('jbox');
    const muddy = new Set(this.muck.filter((m) => m.hp > 0).map((m) => m.cell));
    return this.mv.map((mv, i) => {
      // a cell with muck jammed around it sits there already carrying something
      let text = (mv + (muddy.has(i) ? 1.9 : 0)).toFixed(2);
      const f = this.parts.find((p) => !p.done && p.cell === i);
      if (f) {
        if (f.mode === 'dead') text = '0.00';
        else if (f.id === 'cable') text = (mv + (Math.random() < 0.5 ? -1 : 1) * rand(3, 9)).toFixed(2);
        else text = ['31.74', '-2.10'][i % 2];
      }
      if (soup) text = rand(-9, 30).toFixed(2);
      if (dead) text = '0.00';
      return { name: `Row ${Math.floor(i / 2) + 1} ${i % 2 ? 'right' : 'left'}`, text };
    });
  }

  cellNote() {
    const cells = this.cellReadings();
    if (cells.every((c) => c.text === '0.00')) return 'Every cell reads 0.00 mV. No excitation: look upstream (indicator, power, plug).';
    if (this.parts.some((p) => p.id === 'jbox' && !p.done)) return 'Every reading wanders all over. Suspect the box they land in, not the cells.';
    const odd = cells.filter((c, i) => Math.abs(c.text - this.mv[i]) > 1);
    if (odd.length) return `Out of family: ${odd.map((c) => `${c.name} at ${c.text} mV`).join(', ')}. A bad cell, a bad cable or something jamming it all look odd here. Go look.`;
    return 'All cells read like siblings: end rows near 6 mV, inside rows near 9 (they carry more deck). Nothing wrong here.';
  }

  condemn(i) {
    if (this.step !== 'corners') return;
    if (i !== this.fault.cell) {
      this.misses++;
      G.sfx.bad();
      G.ui.toast('That cell was fine. It will remember this.');
      return;
    }
    this.expose(this.fault);
    G.sfx.good();
    G.ui.toast('Condemned. The right one, for once.');
    this.advance(true);
  }

  advance(silent) {
    this.stepI = Math.min(this.stepI + 1, this.steps.length - 1);
    if (this.step === 'corners' || this.step === 'shift') this.cornerSeen.clear();
    if (!silent) G.sfx.good();
  }

  // ---------- tools ----------
  needs(label, tool) {
    return G.player.tool === tool ? label : `${label}  —  needs: ${toolName(tool)}`;
  }

  has(tool) {
    if (G.player.tool === tool) return true;
    if (tool === 'hands') {
      G.player.setTool('hands');
      return true;
    }
    const t = TOOLS.find((x) => x.id === tool);
    G.sfx.bad();
    if (t.bag && !G.player.hasBag) {
      G.ui.toast(`Your ${t.name.toLowerCase()} is in your toolbag. Your toolbag is on the bench. At the shop.`);
      return false;
    }
    G.ui.toast(pick([
      `You attack it with ${G.player.tool === 'hands' ? 'your fingernails' : 'the ' + toolName(G.player.tool).toLowerCase()}. It laughs.`,
      'Wrong tool. Somewhere, your trade school instructor feels a chill.',
      'That is not going to work, and the customer is watching.',
    ]));
    G.ui.openTools(tool);
    return false;
  }

  // ---------- detective work ----------
  testPos(id) {
    const s = this.spec;
    if (id === 'debris') return this.world(...s.under);
    if (id === 'buildup') {
      // beside the first buried cell, not on top of it (the meter has its own spot)
      const [x, y, z] = s.comps[this.kind === 'truck' ? 'lc_truck' : 'lc_floor'][this.muck[0]?.cell ?? 1];
      return this.world(x, y, z + (z > 0 ? -0.9 : 0.9) * (this.kind === 'truck' ? 1 : 0.4));
    }
    if (id === 'binding') return this.world(...(this.rodPos ?? [-(s.hx + 0.2), 0.3, s.hz - 1.4]));
    if (id === 'load_cell') return this.world(...(this.kind === 'truck' ? s.comps.lc_truck[2 * Math.floor(s.sections / 2) + 1] : s.comps.lc_floor[3]));
    const p = s.comps[id];
    return this.world(p[0], id === 'remote' ? p[1] - 0.6 : p[1], p[2]);
  }

  // what a test point actually shows
  evidence(id) {
    const truck = this.kind === 'truck';
    if (id === 'buildup') {
      const left = this.muck.filter((m) => m.hp > 0);
      return left.length ? `Packed with ${this.job.muck.name} at ${left.map((m) => cellName(m.cell, truck)).join(', ')}. The load cells are wearing it like a sweater.` : HEALTHY.buildup;
    }
    if (id === 'binding') return this.binding && !this.binding.done ? this.job.clue : HEALTHY.binding;
    const bad = this.parts.find((p) => !p.done && suspectOf(p.id) === id);
    if (bad) return id === 'cable' && bad.cell !== undefined ? `The ${cellName(bad.cell, truck)} cable: ${bad.clue}` : bad.clue;
    if (id === 'debris' && this.debris?.some((x) => !x.out)) return this.job.clue;
    if (id === 'power' && this.job.unplugged && !this.plugged) return `Power supply meters dead... because nothing is coming in. ${this.job.unplugged}`;
    return HEALTHY[id];
  }

  test(id) {
    const [label, tool] = CHECKS[id];
    if (!this.has(tool)) return;
    G.sfx.ratchet();
    if (id === 'load_cell' && this.kind === 'truck') {
      this.notes.set(label, this.cellNote());
      G.ui.openCells(this, false);
      return;
    }
    const text = this.evidence(id);
    this.notes.set(label, text);
    G.ui.note(`🔍 ${label}`, text, 'Hmm.');
  }

  diagnose(chosen) {
    const need = new Set(this.parts.filter((p) => !p.done).map((p) => suspectOf(p.id)));
    if (this.job.unplugged && !this.plugged) need.add('unplugged');
    // [suspect, was ever wrong, still wrong]. Cleaned something before writing it up? Naming it is optional.
    const fixed = [];
    for (const [id, had, still] of [
      ['debris', !!this.debris, !!this.debris?.some((x) => !x.out)],
      ['buildup', this.muck.length > 0, this.muck.some((m) => m.hp > 0)],
      ['binding', !!this.binding, !!this.binding && !this.binding.done],
    ]) {
      if (still) need.add(id);
      else if (had) fixed.push(id);
    }
    const picked = [...chosen].filter((x) => !fixed.includes(x));
    const right = picked.length === need.size && picked.every((x) => need.has(x));
    if (!right) {
      this.misses++;
      G.sfx.bad();
      const partly = picked.some((x) => need.has(x));
      G.ui.toast(partly ? 'Partly right. There is more (or less) wrong than that.' : 'Nope. You would have replaced a perfectly good part.');
      this.game.say(this.customer, this.who.name, pick(['See? Told you it was mysterious.', 'You sure? You said that with a question mark.', 'My nephew guessed that too. For free.']));
      setTimeout(() => G.ui.radio('Darlene', pick(DARLENE.wrong)), 2000);
      return false;
    }
    G.sfx.good();
    const open = this.parts.filter((p) => !p.done);
    const lines = [`THEY SAID: "${this.story.lie}"`, `WHAT REALLY HAPPENED: ${this.story.truth}`];
    if (open.length) lines.push(`You need: ${open.map((p) => `${PARTS[p.id].icon} ${PARTS[p.id].name}`).join(' + ')}`);
    if (this.muck.some((m) => m.hp > 0)) lines.push('Clean it first: 🚿 Pressure washer');
    for (const p of open) {
      p.hidden = false;
      if (!p.corner) this.expose(p);
    }
    this.advance(true);
    G.ui.note('🕵️ The truth comes out', lines.join('\n'), 'I KNEW IT');
    const { confess } = this.story;
    setTimeout(() => this.game.say(this.customer, this.who.name, confess), 1500);
    if (open.some((p) => !this.game.hasPart(p.id))) setTimeout(() => G.ui.radio('Darlene', pick(DARLENE.forgot)), 7000);
    return true;
  }

  // washing does not break things. it finds them.
  springSurprise() {
    const x = this.job.surprise;
    this.sprung = true;
    const p = this.addPart(x.fault);
    p.hidden = true;
    this.mountFault(p);
    this.story = { lie: x.lie, truth: x.truth, confess: x.confess };
    this.notes.clear();
    this.zeroOk = false;
    this.secOk.fill(false);
    this.asFoundSec.fill(null);
    this.steps.splice(this.stepI, 0,
      { id: 'diagnose', text: 'It was weighing until it got washed. Find what died, then write it up' },
      ...this.partSteps(this.parts.length - 1));
    G.sfx.bad();
    G.ui.toast('...and now it does not weigh right. The water found something.');
    this.game.say(this.customer, this.who.name, x.line);
    setTimeout(() => G.ui.radio('Darlene', x.darlene), 3000);
  }

  cleaned() {
    this.advance();
    G.ui.toast('You can see steel. Nobody has seen that steel in years.');
    const more = this.steps.some((s, i) => i >= this.stepI && (s.id === 'muck' || s.id === 'wash'));
    if (this.job.surprise && !this.sprung && !more) this.springSurprise();
  }

  // ---------- interactions ----------
  compPos(part) {
    const [x, y, z] = part.pos;
    return this.world(x, part.id === 'remote' ? y - 0.6 : y, z);
  }

  scaleLabel() {
    if (G.player.held) return null;
    switch (this.step) {
      case 'diagnose': return 'Write up your diagnosis';
      case 'unbox': return this.needs('Cut the box open', 'cutter');
      case 'level': return this.needs('Adjust leveling feet', 'wrench');
      case 'cal': return 'Open calibration';
      case 'sticker': return this.job.inspector ? 'Ask Dimwald to apply the state seal' : 'Apply certification sticker';
      case 'print': return 'Print a test ticket';
      case 'wire': return this.fault ? null : this.needs('Terminate the wires', 'tweeker');
      default: return null;
    }
  }

  addInteractions() {
    const s = this.spec, k = this.kind;
    const add = (o) => this.inters.push(addInteractable(o));
    const away = v3(0, -99, 0);
    add({
      radius: 0.75,
      pos: () => v3(this.customer.pos.x, this.customer.pos.y + 1.4, this.customer.pos.z),
      label: () => (G.player.held || this.customer.fallT > 0 ? null : this.step === 'sign' ? 'Get signature' : `Talk to ${this.who.name}`),
      use: () => this.talk(),
    });
    // the scale itself
    add({
      radius: k === 'truck' ? 1.5 : 0.7,
      pos: () => (k === 'truck' ? this.world(2.2, 0.6, 1.6) : this.world(0, s.topY + 0.15, 0)),
      label: () => this.scaleLabel(),
      use: () => this.useScale(),
    });
    // the indicator works too
    add({
      radius: 0.45,
      pos: () => this.world(...s.readout.pos),
      label: () => this.scaleLabel(),
      use: () => this.useScale(),
    });
    // test points for the detective work
    for (const id of Object.keys(CHECKS)) {
      const [label, tool] = CHECKS[id];
      add({
        radius: 0.4,
        pos: () => (this.step === 'diagnose' && !(id === 'binding' && k !== 'truck') ? this.testPos(id) : away),
        label: () => (this.step === 'diagnose' && !(id === 'binding' && k !== 'truck') && !G.player.held ? (tool === 'hands' ? label : this.needs(label, tool)) : null),
        use: () => this.test(id),
      });
    }
    // whichever part is being worked on
    add({
      radius: 0.55,
      pos: () => (this.fault ? this.compPos(this.fault) : away),
      label: () => {
        const f = this.fault;
        if (!f) return null;
        if (this.step === 'pull' && !G.player.held) return this.needs(`Remove dead ${PARTS[f.id].name.toLowerCase()}`, PART_TOOL[f.id]);
        if (this.step === 'wire' && !G.player.held) return this.needs('Terminate the wires', 'tweeker');
        if (this.step === 'fit') {
          if (G.player.held?.partId === f.id) return `Install ${PARTS[f.id].name.toLowerCase()}`;
          if (!G.player.held) return `Needs: ${PARTS[f.id].name}`;
        }
        return null;
      },
      use: () => {
        const f = this.fault;
        if (this.step === 'pull') { if (this.has(PART_TOOL[f.id])) this.pull(); }
        else if (this.step === 'wire') this.terminate();
        else if (this.step === 'fit' && G.player.held?.partId === f.id) this.fit(G.player.held);
        else {
          G.ui.toast(`Get a ${PARTS[f.id].name} out of your vehicle (or go load one at the shop).`);
          if (!this.game.hasPart(f.id)) G.ui.radio('Darlene', pick(DARLENE.forgot));
        }
      },
    });
    if (k === 'truck') add({
      radius: 0.6,
      pos: () => (this.step === 'corners' ? this.world(...s.comps.jbox) : away),
      label: () => (this.step === 'corners' && !G.player.held ? this.needs('Meter each cell at the J-box', 'meter') : null),
      use: () => { if (this.has('meter')) G.ui.openCells(this, true); },
    });
    add({
      radius: 0.45,
      pos: () => (this.step === 'tighten' ? this.world(...s.comps.jbox) : away),
      label: () => (this.step === 'tighten' && !G.player.held ? this.needs('Snug up the J-box terminals', 'tweeker') : null),
      use: () => {
        if (!this.has('tweeker')) return;
        G.sfx.ratchet();
        G.ui.toast(pick(['Quarter turn on every terminal. Art.', 'The J-box was held shut with electrical tape and hope.', 'Snug. You whisper "good boy" to the J-box.']));
        this.advance();
      },
    });
    if (this.binding) add({
      radius: 0.45,
      pos: () => (this.step === 'binding' ? this.world(...this.rodPos) : away),
      label: () => (this.step === 'binding' && !G.player.held ? this.needs('Back off the check rod', 'wrench') : null),
      use: () => {
        if (!this.has('wrench')) return;
        this.binding.done = true;
        this.rodNut.material = mat(0x22c55e);
        this.rodNut.rotation.x += 0.8;
        G.sfx.ratchet();
        G.sfx.thunk();
        G.ui.toast('The deck drops a quarter inch and sighs. It has been holding that in for months.');
        this.advance();
      },
    });
    for (const d of this.debris || []) {
      add({
        radius: 0.45,
        pos: () => (this.step === 'debris' ? d.mesh.getWorldPosition(v3()) : away),
        label: () => (this.step === 'debris' && !d.out && !G.player.held ? this.needs('Pry out the debris', 'flathead') : null),
        use: () => {
          if (!this.has('flathead')) return;
          d.out = true;
          d.mesh.visible = false;
          puff(d.mesh.getWorldPosition(v3()), 0x8d8475, 10, 1.4, 0.8);
          G.sfx.thunk();
          G.ui.toast(pick(['Out pops a rock the size of a ham.', 'You extract a hubcap. It has been there since the 90s.', 'A fossilized french fry. The deck breathes again.']));
          if (this.debris.every((x) => x.out)) this.advance();
        },
      });
    }
  }

  talk() {
    this.customer.talk();
    if (this.step === 'talk') {
      const { greet, lie, correction, blunder, mixed } = this.job;
      this.game.say(this.customer, this.who.name, `${greet} Now listen: "${lie}"`);
      if (correction) this.game.say(this.customer, this.who.name, correction);
      if (blunder) this.game.say(this.customer, this.who.name, blunder.say);
      if (mixed) G.ui.radio('Darlene', pick(REACTIONS));
      if (blunder) G.ui.radio('Darlene', blunder.darlene);
      this.talked = true;
      this.advance();
    } else if (this.step === 'sign') this.sign();
    else if (this.step === 'diagnose') this.game.say(this.customer, this.who.name, `I'm telling you: ${this.story.lie}`);
    else this.game.say(this.customer, this.who.name, this.job.nag);
  }

  useScale() {
    switch (this.step) {
      case 'diagnose': G.ui.openDiagnosis(this, SUSPECTS.filter(([id]) => id !== 'binding' || this.kind === 'truck')); break;
      case 'unbox':
        if (!this.has('cutter')) return;
        G.scene.remove(this.boxMesh);
        this.showAll();
        this.plugItem = this.spawn(M.plug(), -1.5, 0.2, 1.1);
        G.sfx.whoosh();
        puff(this.world(0, this.spec.topY, 0), 0xfde68a, 14, 1.2, 0.8);
        this.advance();
        break;
      case 'wire': this.terminate(); break;
      case 'level': if (this.has('wrench')) G.ui.openLevel(this); break;
      case 'cal': G.ui.openCal(this); break;
      case 'print':
        G.sfx.ratchet();
        G.ui.note('🧾 Test ticket', pick(TICKET_JOKES), 'Frame it');
        this.advance();
        break;
      case 'sticker':
        this.sticker.mesh.visible = true;
        this.stickered = true;
        G.sfx.thunk();
        G.ui.toast(this.job.inspector ? 'Dimwald seals it, visibly disappointed to find nothing wrong.' : 'Sticker applied. Only slightly crooked.');
        this.advance();
        break;
    }
  }

  expose(p) {
    if (!p?.badMesh || p.badMesh.visible) return;
    p.cover.visible = false;
    p.badMesh.visible = true;
    puff(this.compPos(p), 0x555555, 10, 0.8, 0.8);
  }

  pull() {
    const p = this.fault;
    this.expose(p);
    p.badMesh.visible = false;
    const at = this.compPos(p);
    const out = this.spawn(M.part(p.id, true), 0, 0, 0);
    // toss it away from the middle of the deck
    const local = this.group.worldToLocal(at.clone());
    const away = v3(Math.sign(local.x) || 1, 0, 0).applyAxisAngle(v3(0, 1, 0), this.site.yaw);
    const spot = at.clone().addScaledVector(away, 0.6).add(v3(0, 0.35, 0));
    out.body.setTranslation(spot, true);
    out.body.setLinvel({ x: away.x, y: 2.5, z: away.z }, true);
    G.sfx.ratchet();
    G.sfx.thunk(0.6);
    this.advance();
  }

  fit(item) {
    const p = this.fault;
    removeItem(item);
    p.cover.visible = true;
    this.zeroOk = false;
    this.secOk.fill(false);
    this.asFoundSec.fill(null);
    puff(this.compPos(p), 0x4ade80, 10, 0.9, 0.6);
    G.sfx.ratchet();
    this.advance();
    G.ui.toast(`${PARTS[p.id].name} installed. No leftover screws. Suspicious.`);
  }

  terminate() {
    if (!this.has('tweeker')) return;
    const at = this.stepI;
    G.ui.openWiring(this, WIRES[this.fault?.id ?? 'install'], () => {
      if (this.stepI !== at) return;
      const p = this.fault;
      if (p) p.done = true;
      puff(this.world(0, this.spec.topY, 0), 0x4ade80, 8, 0.8, 0.5);
      this.advance();
      G.ui.toast('Terminated. The Tweeker returns to its pocket a hero.');
    });
  }

  sign() {
    const finish = () => {
      this.done = true;
      this.game.say(this.customer, this.who.name, this.job.done);
      this.game.completeJob(this);
    };
    if (this.job.flatter) {
      G.ui.choice('Chad wants to know what HE weighs', 'The scale is now perfect. It says 263. Chad is making big eyes.', [
        ['Tell him the truth: 263', () => { this.flatter = false; G.ui.toast('Chad cries, but in a very muscular way. Integrity +1.'); finish(); }],
        ['"Says 180, bro."', () => { this.flatter = true; G.ui.toast('Chad tips $40. The state inspector feels a disturbance.'); finish(); }],
      ]);
    } else finish();
  }

  // the pressure washer is aimed at the deck: knock the muck off
  spray(point) {
    let hit = false;
    const blast = (o, rate, reach, flat) => {
      if (o.hp <= 0) return;
      const p = o.mesh.getWorldPosition(v3());
      if (Math.hypot(p.x - point.x, p.z - point.z) >= reach) return;
      o.hp -= rate;
      hit = true;
      const k = Math.max(0.2, o.hp);
      o.mesh.scale.set(k, flat * k, k);
      if (o.hp <= 0) {
        o.mesh.visible = false;
        puff(p, 0x7a5230, 5, 1.2, 0.6);
        G.sfx.splat();
      }
    };
    for (const g of this.grime || []) blast(g, 0.08, 0.7, 0.14);
    for (const m of this.muck) blast(m, 0.05, 0.9, 1);
    return hit;
  }

  // ---------- measuring ----------
  // What is physically sitting on the deck, in pounds.
  // section: the one section holding all the test load (-1 if none or straddling a joint)
  // row: which row of load cells the test load is on top of
  load() {
    const s = this.spec;
    const out = { lb: 0, scaled: 0, weights: 0, player: false, corner: -1, section: -1, row: -1, moving: false, bySection: [] };
    if (!this.installed) return out;
    out.bySection = Array(s.sections ?? 0).fill(0);
    const inside = (p, m = 0) => {
      const l = this.group.worldToLocal(v3(p.x, p.y, p.z));
      return Math.abs(l.x) < s.hx + m && Math.abs(l.z) < s.hz + m ? l : null;
    };
    const truck = this.kind === 'truck';
    const secOf = (z) => clamp(Math.floor((z + s.hz) / s.len), 0, s.sections - 1);
    const add = (l, lb) => {
      out.lb += lb;
      if (truck) {
        out.scaled += lb * this.gain[secOf(l.z)];
        out.bySection[secOf(l.z)] += lb;
      }
    };
    let sec = null;
    // certified weight: note which corner, section or cell row it landed on
    const test = (l, lb, margin) => {
      out.weights += lb;
      if (truck) {
        const i = secOf(l.z);
        const on = Math.abs(l.z - (-s.hz + (i + 0.5) * s.len)) <= s.len / 2 - margin ? i : -2;
        sec = sec === null || sec === on ? on : -2;
        if (lb >= 500) {
          const row = s.rows.findIndex((z) => Math.abs(l.z - z) < 1.7);
          if (row >= 0) out.row = row;
        }
      } else if (Math.abs(l.x) >= s.hx * 0.22 && Math.abs(l.z) >= s.hz * 0.22) {
        out.corner = (l.z > 0 ? 2 : 0) + (l.x > 0 ? 1 : 0);
      }
    };
    for (const it of G.items) {
      if (it.held) continue;
      const l = inside(it.body.translation(), 0.06);
      if (!l || l.y < s.topY - 0.05 || l.y > s.topY + 1.8) continue;
      const v = it.body.linvel();
      if (Math.hypot(v.x, v.y, v.z) > 1.2) continue;
      add(l, it.wt);
      if (it.type === 'weight') test(l, it.wt, 0.3);
    }
    // weight cart, forklift and road vehicles all weigh something too
    for (const m of G.machines) {
      if (m.stowed || m.lifted) continue;
      const l = inside(m.pos, 0);
      if (!l || l.y < -0.4 || l.y > s.topY + 1.2) continue;
      add(l, m.lbs);
      if (m.certified) {
        test(l, m.lbs, 0.9);
        if (Math.abs(m.speed) > 0.3) out.moving = true;
      }
    }
    const cow = this.cow && inside(this.cow.pos, 0.2);
    if (cow) add(cow, this.cow.weight);
    const pl = G.player;
    if (!pl.control) {
      const l = inside(pl.pos, 0);
      if (l && l.y > s.topY - 0.15 && l.y < s.topY + 0.5) { add(l, 187); out.player = true; }
    }
    if (truck) for (const v of G.vehicles) { const l = inside(v.body.translation(), 0); if (l) add(l, v.lbs); }
    out.section = sec ?? -1;
    if (out.section < 0) out.section = -1;
    return out;
  }

  reading() {
    const ld = this.load();
    const need = this.job.need;
    const raw = ld.lb;
    const { d, sections } = this.spec;
    if (!this.plugged) return { text: '', val: NaN, ld };
    let val = (sections ? ld.scaled : raw * this.span) + this.zeroOff;
    // test load sitting on the sections that lean on a given load cell
    const near = (cell) => {
      const r = Math.floor(cell / 2);
      return (ld.bySection[r - 1] ?? 0) + (ld.bySection[r] ?? 0);
    };
    for (const p of this.parts) {
      if (p.done) continue;
      if (p.id === 'power') return { text: '', val: NaN, ld };
      if (p.id === 'indicator') return { text: this.noise > 0 ? '8888' : 'HELP', val: NaN, ld };
      if (p.cell !== undefined) {
        if (!sections) {
          if (ld.corner === p.cell) return { text: ['41337', '-12', '6', '88'][p.cell], val: NaN, ld };
        } else if (p.mode === 'dead') val -= near(p.cell) + need * 0.07; // that end simply does not register
        else val += near(p.cell) * p.bias + need * 0.025 + (p.id === 'cable' ? this.noise * need * 0.05 : 0);
      } else if (p.id === 'jbox' || p.id === 'cable') {
        if (!p.mode || p.mode === 'dead') return { text: '----', val: NaN, ld };
        val += this.noise * need * 0.4;
      }
    }
    for (const m of this.muck) {
      if (m.hp > 0) val += (sections ? need * 0.012 + near(m.cell) * 0.025 : need * 0.03) * Math.min(1, m.hp);
    }
    // the deck is hanging on the check rod, so the cells only get the leftovers
    if (this.binding && !this.binding.done) val += need * 0.02 - raw * 0.06;
    if (this.debris?.some((x) => !x.out)) val += need * 0.06;
    if (this.stubborn && raw > 0 && !this.parts.some((p) => !p.done)) val += this.stubborn * d * 2.6;
    if (sections && raw > TRUCK_CAPACITY) return { text: 'OVER', val: NaN, ld };
    const q = Math.round(val / d) * d;
    return { text: q.toFixed(decimals(d)).replace(/^-(0\.?0*)$/, '$1'), val: q, ld };
  }

  zero() {
    const ld = this.load();
    this.zeroOff = -(this.spec.sections ? ld.scaled : ld.lb * this.span);
    this.zeroOk = ld.lb < this.spec.d * 3;
    G.sfx.beep(true);
    if (!this.zeroOk) G.ui.toast(ld.player ? 'You just zeroed the scale with YOURSELF on it.' : 'You zeroed it with stuff still on the deck. Bold.');
    else if (this.hadLoad && this.stubborn) {
      this.stubborn = 0;
      G.ui.toast('Unloaded, re-zeroed, reseated. Whatever was binding is unbound.');
    }
  }

  // floor scales have one span; a truck scale is trimmed one section at a time
  adjustSpan(n) {
    if (this.spec.sections) {
      const at = this.load().section;
      if (at < 0) {
        G.sfx.bad();
        G.ui.toast('Get the test load fully onto one section first. Then trim that section.');
        return;
      }
      this.gain[at] = clamp(Math.round((this.gain[at] + n * 0.001) * 1000) / 1000, 0.95, 1.05);
      this.secOk[at] = false;
    } else this.span = clamp(Math.round((this.span + n * 0.002) * 1000) / 1000, 0.7, 1.3);
    G.sfx.beep(n > 0);
  }

  thump() {
    G.sfx.thunk();
    if (this.stubborn && Math.random() < 0.4) {
      this.stubborn = 0;
      G.ui.toast('PERCUSSIVE MAINTENANCE SUCCESSFUL.');
    } else G.ui.toast(pick(['You thump it. It thumps you back, spiritually.', 'Nothing. Your hand hurts.', 'The customer saw that.']));
  }

  calState() {
    const r = this.reading();
    const need = this.job.need;
    const sections = this.spec.sections;
    const tol = sections ? 80 : need * 0.01;
    const onIt = Math.abs(r.ld.weights - need) < tol && Math.abs(r.ld.lb - need) < tol;
    const spot = Math.abs(r.val - need) <= this.spec.d * 1.01;
    const ok = sections ? this.zeroOk && this.secOk.every(Boolean) : this.zeroOk && onIt && spot;
    return { r, onIt, spot, weights: r.ld.weights, ok };
  }

  // remember what it read before anyone touched the span, and tick off sections that pass
  watchCal() {
    if (this.step !== 'cal') return;
    if (this.spec.sections && !this.zeroOk) this.secOk.fill(false);
    const c = this.calState();
    if (!c.onIt) return;
    this.hadLoad = true;
    if (!this.zeroOk) return;
    if (!this.spec.sections) {
      if (this.asFound === null) {
        this.asFound = c.r.text;
        G.ui.toast(`As-found recorded: ${c.r.text} lb. Now make it right.`);
      }
      return;
    }
    const at = c.r.ld.section;
    if (at < 0 || c.r.ld.moving || Number.isNaN(c.r.val)) return;
    if (this.asFoundSec[at] === null) {
      this.asFoundSec[at] = c.r.text;
      this.asFound ??= c.r.text;
      G.ui.toast(`Section ${at + 1} as found: ${c.r.text} lb.`);
    }
    if (c.spot && !this.secOk[at]) {
      this.secOk[at] = true;
      G.sfx.good();
      const left = this.secOk.filter((x) => !x).length;
      G.ui.toast(left ? `Section ${at + 1} passes. ${left} to go.` : 'Every section passes. Open calibration and seal it.');
    }
  }

  calHint() {
    if (!this.zeroOk) return 'Calibrate: empty the deck, open calibration, press ZERO';
    const c = this.calState();
    const need = this.job.need.toLocaleString('en-US');
    if (this.spec.sections) {
      const n = this.spec.sections, got = this.secOk.filter(Boolean).length, at = c.r.ld.section;
      const tally = `Sections ${got}/${n}`;
      if (got === n) return 'Calibrate: every section reads true. Open calibration and SEAL IT';
      if (!c.onIt) return `${tally} · get ${need} lb of test load onto one section (${this.job.kit.split(', run')[0]})${c.r.ld.player ? ' · get off the deck' : ''}`;
      if (at < 0) return `${tally} · straddling a joint: get the load fully onto one section`;
      if (this.secOk[at]) return `${tally} · section ${at + 1} passes, drive on to section ${this.secOk.indexOf(false) + 1}`;
      return `${tally} · trim section ${at + 1} until it reads ${need} (now ${c.r.text})`;
    }
    if (!c.onIt) return `Calibrate: put ${this.job.need} lb of test weight on the deck (${this.job.kit})`;
    if (!c.spot) return this.stubborn ? `Calibrate: adjust SPAN to ${this.job.need}. Won't land? Unload and re-ZERO, thump it, or... "tweak" it` : `Calibrate: adjust SPAN until it reads ${this.job.need}`;
    return 'Calibrate: it is dead on. Open calibration and SEAL IT';
  }

  lockCal(fudge = false) {
    const c = this.calState();
    if (!fudge && !c.ok) return false;
    // you can cheat a truck scale too, but only after looking at every section
    if (fudge && !(this.zeroOk && (this.spec.sections ? this.asFoundSec.every((v) => v !== null) : c.onIt))) return false;
    if (fudge && this.inspector && this.watching) {
      this.caughtCheating = true;
      G.sfx.bad();
      G.ui.radio('Inspector Dimwald', 'I SAW that. I saw the little screwdriver. Do it properly, and that is a fine.', 120);
      return false;
    }
    this.fudged = fudge && !(this.spec.sections ? c.ok : c.spot);
    this.asLeft = c.r.text;
    G.ui.toast(this.fudged ? '"Within tolerance." You did the little air quotes and everything.' : 'Dead on. You magnificent weigh-wizard.');
    if (this.fudged) setTimeout(() => G.ui.radio('Darlene', pick(DARLENE.fudge)), 3500);
    this.advance();
    return true;
  }

  // corner, cell and shift tests: move the test load around the deck
  testCorners() {
    const step = this.step;
    if (step !== 'corners' && step !== 'shift') return;
    const s = this.spec, ld = this.load(), big = this.kind === 'truck';
    const byRow = big && step === 'corners';
    const c = !big ? ld.corner : byRow ? ld.row : ld.section;
    if (c < 0 || this.cornerSeen.has(c)) return;
    this.cornerSeen.add(c);
    const cell = step === 'corners' ? this.fault.cell : -1;
    const bad = step === 'corners' && c === (byRow ? Math.floor(cell / 2) : cell);
    const flag = (x, z, red) => {
      const at = this.world(x, 0.5, z);
      this.flags.push(ball(G.scene, big ? 0.2 : 0.12, red ? 0xef4444 : 0x22c55e, at.x, at.y, at.z));
    };
    if (byRow) for (const side of [-1, 1]) flag(side * (s.hx + 0.75), s.rows[c], bad && side === (cell % 2 ? 1 : -1));
    else if (big) flag(s.hx + 0.75, -s.hz + (c + 0.5) * s.len, false);
    else flag((c % 2 ? 1 : -1) * (s.hx + 0.35), (c > 1 ? 1 : -1) * (s.hz + 0.2), bad);
    if (bad) {
      G.sfx.bad();
      this.expose(this.fault);
      G.ui.toast(byRow ? `FOUND IT. Cell row ${c + 1} just read complete nonsense.` : 'FOUND IT. That corner just read complete nonsense.');
      this.advance(true);
      return;
    }
    G.sfx.beep(true);
    const n = this.cornerSeen.size;
    const total = byRow ? s.rows.length : big ? s.sections : 4;
    const word = byRow ? 'Cell row' : big ? 'Section' : 'Corner';
    if (step === 'shift' && n === total) {
      this.advance();
      G.ui.toast(`All ${total} ${word.toLowerCase()}s agree. Dimwald looks personally offended.`);
    } else G.ui.toast(`${word} ${n} of ${total} reads fine. Move the load to another one.`);
  }

  // ---------- per frame ----------
  update(dt) {
    if (!this.done && !this.job.training) this.elapsed += dt;
    this.customer.update(dt);
    this.inspector?.update(dt);
    this.cow?.update(dt);

    this.noiseT -= dt;
    if (this.noiseT <= 0) {
      this.noiseT = 0.35;
      this.noise = rand(-1, 1);
    }
    if (this.inspector) {
      this.watchT -= dt;
      if (this.watchT <= 0) {
        this.watching = !this.watching;
        this.watchT = this.watching ? rand(4, 8) : rand(3, 5);
        this.icon.repaint(this.watching ? '👀' : '🥪');
      }
      this.icon.mesh.quaternion.copy(G.camera.quaternion);
    }

    if (G.player.pos.distanceTo(this.site.spot) < 45 && this.installed) {
      const r = this.reading();
      const remoteDead = this.parts.some((p) => p.id === 'remote' && !p.done);
      for (const sc of this.screens) {
        const text = sc.id === 'remote' && remoteDead ? '' : r.text;
        if (text !== sc.last) {
          sc.repaint(text, sc.id === 'remote' ? '#f87171' : '#4ade80');
          sc.last = text;
        }
      }
    }

    if (this.courier && G.time >= this.courier.t) this.deliver();
    this.updateCat(dt);
    this.updateCord();
    this.testCorners();
    this.watchCal();
    this.checkAuto();
  }

  updateCat(dt) {
    const cat = this.cat;
    if (!cat || !G.items.has(cat) || cat.held) return;
    this.catT -= dt;
    if (this.catT > 0 || !this.installed || this.done || this.step === 'sign') return;
    this.catT = rand(5, 11);
    const p = cat.body.translation();
    const t = this.world(0, this.spec.topY, 0);
    const dx = t.x - p.x, dz = t.z - p.z;
    if (Math.hypot(dx, dz) < 0.8) return; // already loafing
    const flight = 0.75;
    cat.body.setLinvel({ x: clamp(dx / flight, -3.5, 3.5), y: 3.2, z: clamp(dz / flight, -3.5, 3.5) }, true);
    const a = Math.atan2(dx, dz) / 2;
    cat.body.setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }, true);
    G.sfx.meow();
  }

  updateCord() {
    if (!this.outletPos || !this.installed) return;
    const a = this.world(1.5, 0.15, 0.2);
    let b = this.outletPos;
    if (this.plugItem && G.items.has(this.plugItem)) {
      const p = this.plugItem.body.translation();
      b = v3(p.x, p.y, p.z);
      // the cord has a length: no sprinting off with the plug
      const d = v3(p.x - a.x, p.y - a.y, p.z - a.z);
      if (d.length() > 5.5) {
        if (G.player.held === this.plugItem) G.player.release();
        d.setLength(5.3).add(a);
        this.plugItem.body.setTranslation(d, true);
        this.plugItem.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
    const mid = a.clone().lerp(b, 0.5);
    mid.y = a.y - 0.11;
    const pts = new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(16);
    if (!this.cord) {
      this.cord = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x111827 }));
      this.cord.frustumCulled = false;
      G.scene.add(this.cord);
      this.extras.push(this.cord);
    }
    this.cord.geometry.setFromPoints(pts);
  }

  checkAuto() {
    const s = this.spec;
    const localOf = (it) => {
      const p = it.body.translation();
      return this.group.worldToLocal(v3(p.x, p.y, p.z));
    };
    const off = (it, m = 0.08) => {
      if (!G.items.has(it)) return true;
      if (it.held) return false;
      const l = localOf(it);
      return Math.abs(l.x) > s.hx + m || Math.abs(l.z) > s.hz + m;
    };
    switch (this.step) {
      case 'muck':
      case 'wash':
        if (!this.dirty) this.cleaned();
        break;
      case 'lure':
        if (!this.cow.hay) {
          for (const it of G.items) {
            if (it.type === 'hay' && !it.held && off(it, 0.8) && this.cow.pos.distanceTo(it.mesh.position) < 14) this.cow.hay = it;
          }
        } else {
          const l = this.group.worldToLocal(this.cow.pos.clone());
          if (!G.items.has(this.cow.hay)) this.cow.hay = null;
          else if (Math.abs(l.x) > s.hx + 0.3 || Math.abs(l.z) > s.hz + 0.3) {
            G.sfx.moo();
            this.advance();
          }
        }
        break;
      case 'clear':
        if (this.junkItems.every((it) => off(it))) this.advance();
        break;
      case 'haul':
        if (off(this.oldItem, 0.3)) this.advance();
        break;
      case 'place':
        for (const it of G.items) {
          if (it.partId !== this.job.install || it.held) continue;
          const l = localOf(it);
          if (Math.abs(l.x) < s.hx + 0.35 && Math.abs(l.z) < s.hz + 0.25 && l.y < 1) {
            removeItem(it);
            this.showBox();
            G.sfx.thunk();
            this.advance();
            break;
          }
        }
        break;
      case 'plug':
        if (this.plugItem && G.items.has(this.plugItem)) {
          const p = this.plugItem.body.translation();
          if (this.outletPos.distanceTo(v3(p.x, p.y, p.z)) < 0.55) {
            removeItem(this.plugItem);
            this.plugItem = null;
            this.plugged = true;
            puff(this.outletPos, 0xfacc15, 8, 1, 0.4);
            G.sfx.beep(true);
            this.advance();
          }
        }
        break;
      case 'cat':
        if (G.items.has(this.cat) && !this.cat.held) {
          const l = localOf(this.cat);
          if (Math.hypot(l.x - this.crate.position.x, l.z - this.crate.position.z) < 0.75 && l.y < 1) {
            removeItem(this.cat);
            this.crateCat();
            G.sfx.meow();
            G.ui.toast('The Chairman has been detained. He is drafting a complaint.');
            this.advance();
          }
        }
        break;
      case 'fit': {
        const f = this.fault;
        for (const it of G.items) {
          if (it.partId !== f.id || it.held) continue;
          const p = it.body.translation();
          if (this.compPos(f).distanceTo(v3(p.x, p.y, p.z)) < 0.55) {
            this.fit(it);
            break;
          }
        }
        break;
      }
    }
  }

  showBox() {
    this.boxMesh = M.gear(this.job.install).mesh;
    this.boxMesh.position.copy(this.world(0, 0.2, 0));
    this.boxMesh.rotation.y = this.site.yaw;
    this.boxMesh.scale.setScalar(1.8);
    G.scene.add(this.boxMesh);
    this.extras.push(this.boxMesh);
  }

  crateCat() {
    this.crated = true;
    const m = M.cat().mesh;
    m.position.set(this.crate.position.x, 0.38, this.crate.position.z);
    this.group.add(m);
  }

  // ---------- saving a job in progress ----------
  saveState() {
    const state = {};
    for (const k of SAVED) state[k] = this[k];
    const role = (it) => (this.junkItems.includes(it) ? 'junk' : it === this.cat ? 'cat' : it === this.plugItem ? 'plug' : it === this.oldItem ? 'old' : null);
    return {
      ...state,
      parts: this.parts.map(({ cover, badMesh, pos, ...p }) => ({ ...p, look: [cover.visible, badMesh.visible] })),
      notes: [...this.notes],
      courier: this.courier && { id: this.courier.id, left: this.courier.t - G.time },
      muck: this.muck.map((m) => m.hp),
      grime: this.grime?.map((g) => [g.mesh.position.x, g.mesh.position.z, g.hp]),
      debris: this.debris?.map((d) => d.out),
      rodDone: !!this.binding?.done,
      sticker: this.sticker.mesh.visible,
      cowAt: this.cow && [this.cow.pos.x, this.cow.pos.y, this.cow.pos.z],
      items: this.loose.filter((it) => G.items.has(it)).map((it) => ({ ...itemState(it), role: role(it) })).filter((x) => x.r),
    };
  }

  restoreState(state) {
    if (state.installed && !this.installed) this.showAll();
    for (const k of SAVED) this[k] = state[k];
    state.parts.forEach(({ look, ...p }, i) => {
      let mine = this.parts[i];
      if (!mine) {
        mine = this.addPart(p);
        this.mountFault(mine);
      }
      Object.assign(mine, p);
      [mine.cover.visible, mine.badMesh.visible] = look;
    });
    this.notes = new Map(state.notes);
    this.courier = state.courier ? { id: state.courier.id, t: G.time + state.courier.left } : null;
    const shrink = (o, hp, flat) => {
      o.hp = hp;
      const k = Math.max(0.2, hp);
      o.mesh.scale.set(k, flat * k, k);
      o.mesh.visible = hp > 0;
    };
    this.muck.forEach((m, i) => shrink(m, state.muck[i] ?? 0, 1));
    this.grime?.forEach((g, i) => {
      const [x, z, hp] = state.grime[i];
      g.mesh.position.x = x;
      g.mesh.position.z = z;
      shrink(g, hp, 0.14);
    });
    this.debris?.forEach((d, i) => {
      d.out = state.debris[i];
      d.mesh.visible = !d.out;
    });
    if (this.binding && state.rodDone) {
      this.binding.done = true;
      this.rodNut.material = mat(0x22c55e);
    }
    this.sticker.mesh.visible = state.sticker;
    if (this.cow && state.cowAt) this.cow.pos.set(...state.cowAt);
    if (state.crated) this.crateCat();
    if (this.step === 'unbox') this.showBox();
    // put the loose things back where they were left
    for (const it of this.loose) removeItem(it);
    this.loose = [];
    this.junkItems = [];
    this.cat = this.plugItem = this.oldItem = null;
    for (const saved of state.items) {
      const it = itemFrom(saved, M.remake(saved.r), { station: this });
      this.loose.push(it);
      if (saved.role === 'junk') this.junkItems.push(it);
      else if (saved.role === 'cat') this.cat = it;
      else if (saved.role === 'plug') this.plugItem = it;
      else if (saved.role === 'old') this.oldItem = it;
    }
  }

  // is this spot on (or just beside) the deck?
  onDeck(p, margin = 0) {
    const l = this.group.worldToLocal(v3(p.x, p.y, p.z));
    return Math.abs(l.x) < this.spec.hx + margin && Math.abs(l.z) < this.spec.hz + margin;
  }

  dispose() {
    for (const it of this.loose) removeItem(it);
    for (const i of this.inters) G.interactables.delete(i);
    for (const c of this.statics) G.world.removeCollider(c, true);
    this.customer.dispose();
    this.inspector?.dispose();
    this.cow?.dispose();
    for (const m of [...this.extras, ...this.flags]) G.scene.remove(m);
    G.scene.remove(this.group);
  }
}
