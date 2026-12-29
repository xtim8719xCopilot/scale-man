// Road vehicles (Bertha the van, Big Tammy the weight truck), the forklift,
// the remote-control weight cart, and the truck crane.
import * as THREE from 'three';
import { G, RAPIER, GRP, ALL, groups, spawnItem, removeItem, addInteractable, v3, pick, rand, clamp, puff, yawQuat, setHeld } from './core.js';
import * as M from './models.js';
import { PARTS } from './jobs.js';
import { groundY, slopeAlong, HALF } from './terrain.js';

const HEAVY = ['w500', 'w1000', 'w5000'];
export const isWeightKey = (k) => /^w\d+$/.test(k);
export const gearName = (k) => M.WEIGHT_NAMES[k] ?? PARTS[k]?.name ?? (k === 'cart' ? 'Weight cart' : k);
// what a piece of cargo does to the springs, in pounds
export const cargoLbs = (k) => (k === 'cart' ? theCart()?.lbs ?? CART_SELF : isWeightKey(k) ? +k.slice(1) || 1 : k === 'washer' ? 150 : k === 'box_floor' ? 120 : 25);


const CART_SELF = 5000, CART_RATING = 20000; // what the cart weighs, and what it can carry on top of that
const theCart = () => G.machines.find((m) => m.touch === 'cart');

// Is there something solid where a box of this size is about to be? The ground does not count.
function occupied(pos, yaw, half, self, skip) {
  return !!G.world.intersectionWithShape(
    pos, yawQuat(yaw), new RAPIER.Cuboid(...half), undefined,
    groups(GRP.MACH, GRP.STATIC | GRP.ITEM | GRP.VAN | GRP.BOX | GRP.NPC | GRP.MACH),
    self, undefined, (c) => c.handle !== G.terrain.handle && !(c.collisionGroups() >>> 16 & GRP.ITEM && c.mass() < 50) && !skip?.(c),
  );
}

const bodyQuat = (b) => {
  const q = b.rotation();
  return new THREE.Quaternion(q.x, q.y, q.z, q.w);
};

export const VEHICLE_SPECS = {
  van: {
    name: 'Bertha (service van)', short: 'Bertha', make: M.van,
    half: [1.15, 0.62, 2.4], mass: 1300, com: -0.55, lbs: 7240,
    wheelZ: [1.6, -1.55], wheelX: 1.08, wheelY: -0.3, radius: 0.48,
    engine: 2600, brake: 38, maxSpeed: 21, steer: 0.55,
    seat: [0.5, 0.94, 0.9], door: [1.5, 0, 1.15], rear: [0, 0, -2.9], nose: [0, -0.33, 2.7],
    heavy: false, partSlots: 4, weightSlots: 10,
    // pounds it takes to feel thoroughly overloaded, and how much of that reaches the physics
    loadCap: 650, loadMass: 0.6,
  },
  truck: {
    name: 'Big Tammy (weight truck)', short: 'Big Tammy', make: M.weightTruck,
    half: [1.3, 0.55, 3.6], mass: 3600, com: -0.6, lbs: 26000,
    wheelZ: [2.7, -2.2], wheelX: 1.15, wheelY: -0.3, radius: 0.58,
    engine: 5600, brake: 110, maxSpeed: 15, steer: 0.55,
    seat: [0.58, 1.02, 2.2], door: [1.65, 0, 2.4], rear: [0, 0, -4.1], nose: [0, -0.36, 4.3],
    cranePanel: [1.55, 0, -3.25],
    heavy: true, partSlots: 3, weightSlots: 14,
    loadCap: 26000, loadMass: 0.08,
  },
};

export class Vehicle {
  constructor(kind, x, z, yaw) {
    const s = (this.spec = VEHICLE_SPECS[kind]);
    this.kind = kind;
    this.name = s.short;
    this.lbs = s.lbs;
    this.model = s.make();
    G.scene.add(this.model.group);
    this.home = { x, z, yaw };
    const [hx, hy, hz] = s.half;
    const m = s.mass;
    this.body = G.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, groundY(x, z) + 1.4, z)
        .setRotation(yawQuat(yaw))
        .setCanSleep(false)
        .setAdditionalMassProperties(
          m,
          { x: 0, y: s.com, z: 0 },
          { x: (m * (hy * hy + hz * hz)) / 2.2, y: (m * (hx * hx + hz * hz)) / 2.4, z: (m * (hx * hx + hy * hy)) / 1.4 },
          { x: 0, y: 0, z: 0, w: 1 },
        ),
    );
    const member = s.heavy ? GRP.BOX : GRP.VAN;
    // a little bounce, so a crash looks like one
    const shell = (desc) => G.world.createCollider(
      desc.setDensity(0).setFriction(0.3).setRestitution(0.3).setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max).setCollisionGroups(groups(member, ALL)),
      this.body,
    );
    this.collider = shell(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(0, 0.15, 0));
    if (s.heavy) shell(RAPIER.ColliderDesc.cuboid(1.3, 0.85, 2.3).setTranslation(0, 1.55, -1.31));
    // the space around the wheels: only loose things, the cart and the forklift can feel it
    const belly = 0.15 - hy, low = -1.1;
    G.world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, (belly - low) / 2, hz).setTranslation(0, (belly + low) / 2, 0).setDensity(0).setCollisionGroups(groups(member, GRP.ITEM | GRP.MACH)),
      this.body,
    );
    this.vc = G.world.createVehicleController(this.body);
    let i = 0;
    for (const wz of s.wheelZ) for (const wx of [s.wheelX, -s.wheelX]) {
      this.vc.addWheel({ x: wx, y: s.wheelY, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.45, s.radius);
      this.vc.setWheelSuspensionStiffness(i, 26);
      this.vc.setWheelSuspensionCompression(i, 3.2);
      this.vc.setWheelSuspensionRelaxation(i, 4.2);
      this.vc.setWheelMaxSuspensionTravel(i, 0.32);
      this.vc.setWheelMaxSuspensionForce(i, m * 40);
      this.vc.setWheelFrictionSlip(i, 2.4);
      this.vc.setWheelSideFrictionStiffness(i, 1);
      i++;
    }
    this.on = false;
    this.gear = 'D';
    this.handbrake = true;
    this.headlights = false;
    this.steering = 0;
    this.speed = 0;
    this.gas = 0;
    this.cranks = 0;
    this.cargo = [];
    this.hook = 'stowed';
    this.anchor = null;
    this.reeling = false;
    this.flipT = 0;
    this.stuckT = 0;
    this.strapped = true;
    this.loadLbs = 0;
    this.extraMass = 0;
    this.slideT = 0;
    this.rollT = 0;
    this.lastVel = v3();
    this.lamp = null;
    this.addInteractions();
    this.sync(0);
  }

  // ---------- helpers ----------
  quat() { return bodyQuat(this.body); }
  point(x, y, z) {
    const p = this.body.translation();
    return v3(x, y, z).applyQuaternion(this.quat()).add(v3(p.x, p.y, p.z));
  }
  local(world) {
    const p = this.body.translation();
    return world.clone().sub(v3(p.x, p.y, p.z)).applyQuaternion(this.quat().invert());
  }
  flipped() { return v3(0, 1, 0).applyQuaternion(this.quat()).y < 0.45; }

  // ---------- cargo ----------
  count(key) { return this.cargo.filter((k) => k === key).length; }

  canLoad(key) {
    if (key === 'cart') return this.spec.heavy;
    if (HEAVY.includes(key) && !this.spec.heavy) return false;
    if (isWeightKey(key)) return this.cargo.filter(isWeightKey).length < this.spec.weightSlots;
    return this.cargo.filter((k) => !isWeightKey(k) && k !== 'cart').length < this.spec.partSlots;
  }

  load(key, quiet) {
    if (!this.canLoad(key)) {
      if (!quiet) G.ui.toast(HEAVY.includes(key) && !this.spec.heavy ? "Bertha's suspension has filed a formal complaint. Use Big Tammy." : `${this.name} is full.`);
      G.sfx.bad();
      return false;
    }
    this.cargo.push(key);
    this.paintBed();
    if (this.spec.heavy && isWeightKey(key)) this.strapped = false;
    if (!quiet) {
      G.sfx.thunk(HEAVY.includes(key) ? 1 : 0.6);
      G.ui.toast(this.spec.heavy && isWeightKey(key) ? `Loaded: ${gearName(key)}. Now latch the load locks (side door, passenger side).` : `Loaded: ${gearName(key)}`);
    }
    return true;
  }

  unload(key) {
    const i = this.cargo.indexOf(key);
    if (i < 0) return false;
    this.cargo.splice(i, 1);
    this.paintBed();
    return true;
  }

  weights() { return this.cargo.filter(isWeightKey); }

  // heavier truck: sits different, pulls slower, stops later, tips easier
  applyLoad() {
    const s = this.spec;
    const lbs = this.cargo.reduce((n, k) => n + cargoLbs(k), 0);
    if (lbs === this.loadLbs) return;
    this.loadLbs = lbs;
    this.extraMass = lbs * s.loadMass;
    const m = s.mass + this.extraMass;
    const [hx, hy, hz] = s.half;
    const com = s.com + 0.3 * clamp(lbs / s.loadCap, 0, 1);
    this.body.setAdditionalMassProperties(
      m,
      { x: 0, y: com, z: 0 },
      { x: (m * (hy * hy + hz * hz)) / 2.2, y: (m * (hx * hx + hz * hz)) / 2.4, z: (m * (hx * hx + hy * hy)) / 1.4 },
      { x: 0, y: 0, z: 0, w: 1 },
      true,
    );
    for (let i = 0; i < 4; i++) this.vc.setWheelMaxSuspensionForce(i, m * 40);
  }

  topSpeedNow() { return this.spec.maxSpeed * (1 - 0.45 * clamp(this.loadLbs / this.spec.loadCap, 0, 1)); }

  // ratchet straps, or the lack of them
  loseWeight() {
    const keys = this.weights();
    if (!keys.length) return;
    const key = pick(keys);
    this.unload(key);
    const at = this.point(rand(-0.7, 0.7), 0.7, -this.spec.half[2] - 0.9);
    at.y = Math.max(at.y, groundY(at.x, at.z) + 0.8);
    const it = spawnItem(M.gear(key), at);
    const v = this.body.linvel();
    it.body.setLinvel({ x: v.x * 0.6, y: 2, z: v.z * 0.6 }, true);
    G.sfx.thunk(1);
    G.ui.toast(`Your ${gearName(key)} slid out the back doors. The load locks were open.`);
    if (!this.toldStraps) {
      this.toldStraps = true;
      G.ui.radio('Darlene', 'Did something just fall out of my truck? LOAD LOCKS, sweetie. The little levers by the side door.');
    }
  }

  // weights ride in the front of the box, ahead of the cart, then stack
  bedSlot(i) {
    const n = i % 9;
    return [(n % 3 - 1) * 0.78, 0.06 + Math.floor(i / 9) * 0.62, 0.5 - Math.floor(n / 3) * 0.7];
  }

  paintBed() {
    const bed = this.model.bed;
    if (!bed) return;
    bed.clear();
    this.cargo.filter(isWeightKey).forEach((k, i) => {
      const d = M.gear(k);
      const [x, y, z] = this.bedSlot(i);
      d.mesh.position.set(x, y - 0.28 + d.half[1], z);
      bed.add(d.mesh);
    });
  }

  addInteractions() {
    const s = this.spec;
    const p = () => G.player;
    const free = () => !p().held && !p().hook;
    addInteractable({
      radius: 1.0,
      pos: () => this.point(...s.door),
      label: () => (p().held || p().hook || this.flipped() ? null : `Drive ${this.name}`),
      use: () => p().enter(this),
    });
    addInteractable({
      radius: 0.9,
      pos: () => this.point(-s.door[0], s.door[1], s.door[2]),
      label: () => (p().held || p().hook || this.flipped() ? null : `Drive ${this.name}`),
      use: () => p().enter(this),
    });
    addInteractable({
      radius: 1.3,
      pos: () => this.point(...s.rear),
      label: () => {
        if (p().hook) return null;
        const h = p().held;
        if (h) return h.key ? `Load into ${this.name}` : null;
        return `Unload from ${this.name} (${this.cargo.length})`;
      },
      use: () => {
        const h = p().held;
        if (h) {
          if (this.load(h.key)) removeItem(h);
        } else G.ui.openCargo(this);
      },
    });
    addInteractable({
      radius: 0.7,
      pos: () => this.point(...s.nose),
      label: () => (this.flipped() || p().held ? null : p().hook === this ? 'Stow winch hook' : this.hook === 'hooked' ? 'Unhook winch' : !p().hook ? 'Grab winch hook' : null),
      use: () => {
        G.sfx.ratchet();
        if (this.hook === 'stowed') { this.hook = 'carried'; p().hook = this; G.ui.toast('Walk the hook to a post or tree and press E.'); }
        else { this.hook = 'stowed'; this.anchor = null; p().hook = null; }
      },
    });
    addInteractable({
      radius: 2.2,
      pos: () => this.point(0, 0.3, 0),
      label: () => (this.flipped() && free() ? `Flip ${this.name} back over` : null),
      use: () => this.right(),
    });
    if (s.heavy) {
      addInteractable({
        radius: 0.9,
        pos: () => this.point(-1.55, 0, -1.6),
        label: () => (!free() || this.flipped() || !this.weights().length ? null : this.strapped ? 'Unlatch the load locks' : 'Latch the load locks (weights are LOOSE)'),
        use: () => {
          this.strapped = !this.strapped;
          G.sfx.ratchet();
          setTimeout(() => G.sfx.ratchet(), 220);
          G.ui.toast(this.strapped ? 'Latched. Given the official "that is not going anywhere" slap.' : 'Unlatched. Gravity has been notified.');
        },
      });
      addInteractable({
        radius: 0.8,
        pos: () => this.point(...s.cranePanel),
        label: () => (free() && !this.flipped() ? 'Run the trolley hoist' : null),
        use: () => p().setControl(new Hoist(this)),
      });
    }
  }

  right() {
    const p = this.body.translation();
    const f = v3(0, 0, 1).applyQuaternion(this.quat());
    this.body.setTranslation({ x: p.x, y: groundY(p.x, p.z) + 1.8, z: p.z }, true);
    this.body.setRotation(yawQuat(Math.atan2(f.x, f.z)), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    G.sfx.boing();
    G.ui.radio('Darlene', 'Did you just flip a company vehicle back over with your BARE HANDS? Do that on the clock and I want video.');
  }

  // ---------- driver controls ----------
  enter() {
    const t = G.input.touch;
    this.applyLoad();
    let msg = this.on ? (t ? 'Engine is running. Mind the parking brake.' : 'Engine is running. F shifts, SPACE is the parking brake.') : t ? 'Tap KEY to start the engine.' : 'Press R to start the engine.';
    if (this.loadLbs >= 300) msg += ` ${this.loadLbs.toLocaleString()} lb aboard${this.spec.heavy && !this.strapped && this.weights().length ? ', and NOT latched down' : ''}.`;
    G.ui.toast(msg);
  }

  startEngine() {
    if (this.on) {
      this.on = false;
      G.ui.toast('Engine off. Somewhere, a muffler sighs.');
      return;
    }
    G.sfx.crank(this.kind);
    this.cranks++;
    if (this.cranks < 2 || Math.random() < 0.25) {
      G.ui.toast(pick(['*whirr whirr cough* Try again.', 'She is thinking about it.', 'Compliment the engine and try again.', 'That was a noise, but not the good one.']));
      return;
    }
    setTimeout(() => {
      this.on = true;
      G.ui.toast(this.handbrake ? `VROOM! Now ${G.input.touch ? 'tap PARK BRAKE' : 'press SPACE'} to drop the parking brake.` : 'VROOM!');
    }, 700);
  }

  controls(input) {
    if (input.hit('engine')) this.startEngine();
    if (input.hit('gear')) {
      this.gear = this.gear === 'D' ? 'R' : 'D';
      G.sfx.ratchet();
      if (Math.abs(this.speed) > 4) G.ui.toast('GRRRRIND. The transmission will remember this.');
    }
    if (input.hit('jump')) {
      this.handbrake = !this.handbrake;
      if (this.spec.heavy) G.sfx.airBrake();
      else G.sfx.ratchet();
      G.ui.toast(this.handbrake ? 'Parking brake ON.' : 'Parking brake off.');
    }
    if (input.hit('horn')) G.sfx.horn(this.kind);
    if (input.hit('lights')) this.toggleLights();
    if (input.hit('radio')) {
      G.sfx.setMusic(!G.sfx.musicOn);
      G.ui.toast(G.sfx.musicOn ? 'Smooth 97.3: music to wait in a lobby by.' : 'Blessed silence. Somewhere, an elevator weeps.');
    }
    if (input.hit('use') || input.hit('throw')) {
      if (Math.abs(this.speed) > 2.5) G.player.bail();
      else {
        G.player.exit();
        if (!this.handbrake) G.ui.toast('You left the parking brake off. Bold.');
      }
    }
  }

  motor() {
    if (!this.on) return null;
    return { voice: this.kind, speed: Math.abs(this.speed), gas: this.gas, reverse: this.spec.heavy && this.gear === 'R' };
  }

  toggleLights() {
    this.headlights = !this.headlights;
    if (!this.lamp) {
      this.lamp = new THREE.SpotLight(0xfff2b0, 0, 40, 0.55, 0.4, 1);
      this.lamp.position.set(0, 0, this.spec.half[2]);
      this.lamp.target.position.set(0, -1, this.spec.half[2] + 10);
      this.model.group.add(this.lamp, this.lamp.target);
    }
    this.lamp.intensity = this.headlights ? 40 : 0;
  }

  hint() {
    const load = this.loadLbs >= 300 ? ` · LOAD ${this.loadLbs.toLocaleString()} lb${this.spec.heavy && !this.strapped && this.weights().length ? ' (LOOSE!)' : ''}` : '';
    return `W gas · S brake · A/D steer · R engine · F gear (${this.gear}${this.spec.heavy ? (this.gear === 'R' ? ', backup cam' : ', backup cam in R') : ''}) · SPACE brake(${this.handbrake ? 'ON' : 'off'}) · H horn · N music · G winch · E get out / bail${load}`;
  }

  camera(cam, yaw, pitch) {
    // backing up a box truck: you get a camera, because there is no other way
    if (this.spec.heavy && this.gear === 'R' && this.on) {
      cam.position.copy(this.point(0, 7.5, -10.5));
      cam.lookAt(this.point(0, 0, -4.5));
      return;
    }
    const q = this.quat();
    cam.position.copy(this.point(...this.spec.seat));
    cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, Math.PI + yaw, 0, 'YXZ')));
  }

  fixed(dt, driver) {
    const s = this.spec;
    this.applyLoad();
    const lv = this.body.linvel();
    const vel = v3(lv.x, lv.y, lv.z);
    const fwd = v3(0, 0, 1).applyQuaternion(this.quat());
    this.speed = vel.dot(fwd);
    const ax = driver ? G.input.axes() : { x: 0, y: 0 };
    const p = this.body.translation();
    const inMud = G.game.inMud(p.x, p.z);

    // with nobody holding it, the wheel wanders back slowly
    this.steering += (-ax.x * s.steer * (1 - clamp(Math.abs(this.speed) / 40, 0, 0.55)) - this.steering) * Math.min(1, dt * (driver ? 5 : 0.5));
    let force = 0, brake = 0;
    this.gas = Math.max(0, ax.y);
    if (ax.y > 0.05) {
      if (!this.on) { if (driver) this.nag(G.input.touch ? 'Engine is off. Tap KEY. Gently. She bites.' : 'Engine is off. R, as in "Really, start it".'); }
      else if (this.handbrake) this.nag(`Parking brake's still on, genius. ${G.input.touch ? 'PARK BRAKE.' : 'SPACE.'}`);
      else if (Math.abs(this.speed) < this.topSpeedNow()) force = ax.y * s.engine * (1 + (this.extraMass / s.mass) * 0.35) * (this.gear === 'D' ? 1 : -0.6);
    }
    if (ax.y < -0.05) brake = -ax.y * s.brake;
    // nobody aboard: just rolling resistance, so it coasts to a stop on the flat and runs away downhill
    if (!driver) brake = ((s.mass + this.extraMass) * 0.6 * dt) / 4;
    else if (force === 0 && brake === 0) brake = s.brake * 0.04;
    if (inMud) force *= 0.18;

    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      this.vc.setWheelSteering(i, front ? this.steering : 0);
      this.vc.setWheelEngineForce(i, force * (front ? 0.45 : 0.65));
      this.vc.setWheelBrake(i, this.handbrake && !front ? s.brake * 2 : brake);
      this.vc.setWheelFrictionSlip(i, inMud ? 0.5 : 2.4);
    }
    this.vc.updateVehicle(dt, undefined, groups(GRP.VAN, GRP.STATIC));

    // a set parking brake actually holds, even on Big Earl's mountain
    if (this.handbrake && Math.abs(this.speed) < 0.6 && !this.reeling && !this.flipped()) {
      const now = this.body.linvel();
      this.body.setLinvel({ x: 0, y: Math.min(now.y, 0.2), z: 0 }, true);
    }

    // runaway!
    if (!driver && Math.abs(this.speed) > 2.5) {
      this.rollT += dt;
      if (this.rollT > 2.5 && !this.warnedRoll) {
        this.warnedRoll = true;
        G.ui.radio('Darlene', pick([`Is that ${this.name} rolling away with NOBODY in it?`, `GPS says ${this.name} is moving. GPS says you are not.`, `Go catch ${this.name}. Run. I have never seen you run.`]));
      }
    } else if (Math.abs(this.speed) < 0.3) {
      this.rollT = 0;
      this.warnedRoll = false;
    }

    // unstrapped weights walk off in corners, over bumps and up hills
    if (s.heavy && !this.strapped && this.weights().length && Math.abs(this.speed) > 2) {
      const lateral = Math.abs(this.speed * this.body.angvel().y);
      const climb = slopeAlong(p.x, p.z, fwd.x, fwd.z);
      const trouble = (lateral > 3 ? lateral / 4 : 0) + (this.impact > 2.5 ? 6 : 0) + (this.gas > 0.5 && climb > 0.1 ? 0.45 : 0) + (Math.abs(this.speed) > 12 ? 0.25 : 0);
      this.slideT = Math.max(0, this.slideT + (trouble || -0.5) * dt);
      if (this.slideT > 1.8) {
        this.slideT = -1.5;
        this.loseWeight();
      }
    }

    if (inMud) {
      // drag only: keep whatever the springs just did, or she sinks to her belly
      const wet = this.body.linvel();
      this.body.setLinvel({ x: wet.x * 0.94, y: wet.y, z: wet.z * 0.94 }, true);
      if (driver && this.gas > 0.5) {
        this.stuckT += dt;
        if (this.stuckT > 0.25 && Math.random() < 0.12) puff(this.point(pick([-1, 1]) * s.wheelX, -0.8, s.wheelZ[1]), 0x6b4423, 3, 1.6, 1.2);
        if (this.stuckT > 3) {
          this.stuckT = -20;
          G.ui.radio('Darlene', 'Stuck in Dot\'s mud, huh? Grab the winch hook off your front bumper, hook a post, and hold G. Like a grown-up.');
        }
      }
    }

    // winch
    this.reeling = false;
    if (this.hook === 'hooked' && G.input.down('winch')) {
      const nose = this.point(...s.nose);
      const d = this.anchor.clone().sub(nose);
      if (d.length() > 2.2) {
        this.reeling = true;
        d.normalize();
        const pull = s.mass * (inMud ? 11 : 6) * dt;
        const speed = vel.dot(d);
        if (speed < 3) this.body.applyImpulse({ x: d.x * pull, y: Math.max(0, d.y) * pull, z: d.z * pull }, true);
        const turn = new THREE.Vector3().crossVectors(fwd, d).y;
        this.body.applyTorqueImpulse({ x: 0, y: turn * s.mass * 2.2 * dt, z: 0 }, true);
        if (Math.random() < dt * 9) G.sfx.ratchet();
      }
    }

    // crashes: sudden loss of speed
    const jolt = this.lastVel.distanceTo(vel);
    if (jolt > 6 && G.time > 4) {
      G.sfx.thunk(1);
      G.sfx.noise(0.4, 0.4, 1800);
      G.game.crash(this, jolt);
    }
    this.lastVel.copy(vel);
    this.impact = jolt;

    if (p.y < groundY(p.x, p.z) - 3 || Math.abs(p.x) > HALF || Math.abs(p.z) > HALF) this.respawn();
  }

  nag(msg) {
    if (G.time - (this.nagT ?? -9) < 3.5) return;
    this.nagT = G.time;
    G.ui.toast(msg);
  }

  respawn() {
    this.body.setTranslation({ x: this.home.x, y: groundY(this.home.x, this.home.z) + 1.5, z: this.home.z }, true);
    this.body.setRotation(yawQuat(this.home.yaw), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.handbrake = true;
    this.hook = 'stowed';
    this.anchor = null;
    this.strapped = true;
    this.slideT = 0;
    this.toldStraps = false;
  }

  // rear doors, folding rails and see-through walls
  dressBox(dt) {
    const k = Math.min(1, dt * 3);
    const open = this.hoisting || (Math.abs(this.speed) < 0.4 && G.player.control !== this);
    this.doorT = (this.doorT ?? 0) + ((open ? 1 : 0) - (this.doorT ?? 0)) * k;
    for (const d of this.model.doors) d.hinge.rotation.y = -d.s * 1.75 * this.doorT;
    this.railT = (this.railT ?? 0) + ((this.hoisting ? 1 : 0) - (this.railT ?? 0)) * k;
    const { ext, beam, trolley, cable, bar } = this.model.hoist;
    ext.visible = this.railT > 0.02;
    ext.scale.z = Math.max(0.01, this.railT);
    const see = 1 - 0.84 * this.railT;
    for (const m of this.model.shell) {
      const clear = m.userData.clear ?? (m.userData.clear = m.transparent);
      m.opacity = see;
      m.depthWrite = see > 0.95;
      if (m.transparent !== (clear || see < 0.99)) { m.transparent = clear || see < 0.99; m.needsUpdate = true; }
    }
    if (!this.hoisting) {
      beam.position.z = 0.6;
      trolley.position.x = 0;
      cable.visible = bar.visible = false;
    }
  }

  sync(dt) {
    if (this.model.shell) this.dressBox(dt);
    const p = this.body.translation();
    this.model.group.position.set(p.x, p.y, p.z);
    this.model.group.quaternion.copy(this.quat());
    this.model.wheels.forEach((w, i) => {
      const len = this.vc.wheelSuspensionLength(i) ?? 0.45;
      w.root.position.y = this.spec.wheelY - len;
      w.root.rotation.y = i < 2 ? this.steering : 0;
      w.spin.rotation.x += (this.speed * dt) / this.spec.radius;
    });
    this.model.steering.rotation.z = -this.steering * 3.2;
    if (this.model.bobbleHead) {
      this.model.bobbleHead.rotation.z = Math.sin(G.time * 13) * 0.04 * (1 + Math.abs(this.speed)) * 0.25;
      this.model.bobbleHead.rotation.x = Math.sin(G.time * 17) * 0.03 * (1 + Math.abs(this.speed)) * 0.25;
    }
    this.dashT = (this.dashT ?? 0) - dt;
    if (this.dashT <= 0) {
      this.dashT = 0.2;
      this.model.dash.repaint(Math.abs(this.speed) * 2.6, this.handbrake ? 'P' : this.gear, this.on);
    }
    // winch cable
    if (this.hook !== 'stowed') {
      const a = this.point(...this.spec.nose);
      const b = this.hook === 'hooked' ? this.anchor : G.player.handPos();
      if (!this.rope) {
        this.rope = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x111827 }));
        this.rope.frustumCulled = false;
        this.hookMesh = M.hook();
        G.scene.add(this.rope, this.hookMesh);
      }
      const mid = a.clone().lerp(b, 0.5);
      if (!this.reeling) mid.y -= Math.min(0.8, a.distanceTo(b) * 0.06);
      this.rope.geometry.setFromPoints(new THREE.QuadraticBezierCurve3(a, mid, b).getPoints(14));
      this.hookMesh.position.copy(b);
      this.rope.visible = this.hookMesh.visible = true;
      if (this.hook === 'carried' && a.distanceTo(b) > 30) {
        this.hook = 'stowed';
        G.player.hook = null;
        G.ui.toast('The winch cable is out. The hook snaps home.');
      }
    } else if (this.rope) this.rope.visible = this.hookMesh.visible = false;
  }
}

// ---------- the trolley hoist ----------
// Rails run the length of the box and unfold out the back. Everything the hook
// does is in truck coordinates, so the truck can be parked at any angle.
const REACH_BACK = -7.4, REACH_FRONT = 0.6, REACH_SIDE = 1.1, HOOK_TOP = 1.9;
const SLING = 1.0; // from the hook down to the middle of a slung cart
const CART_SPOT = [0, 0.08, -2.45]; // where the cart rides inside the box

// The weights and the cart in the box are solid to anything on the hook or the forks. Forgiving on
// purpose: a graze passes, and whatever can be lifted over an obstacle is lifted over it for you.
const GRAZE = 0.2, SKIM = 0.12; // sideways and downward overlap we pretend not to see
const halves = {};
const halfOf = (k) => (halves[k] ??= M.gear(k).half);

function contents(truck, carried) {
  const out = [];
  const add = (x, y, z, [hx, hy, hz]) => out.push({ x, z, hx, hz, top: y + hy - SKIM });
  truck.weights().forEach((k, i) => {
    const [x, y, z] = truck.bedSlot(i), h = halfOf(k);
    add(x, y - 0.28 + h[1], z, h);
  });
  const cart = theCart();
  if (cart?.stowed === truck && cart !== carried) {
    const [cx, cy, cz] = CART_SPOT, s = 0.85; // it rides at 85% size
    add(cx, cy, cz, cart.half.map((h) => h * s));
    cart.cargo.forEach((k, i) => {
      const [x, , z] = cart.slot(i), h = halfOf(k).map((v) => v * s);
      add(cx + x * s, cy + 0.32 * s + h[1], cz + z * s, h);
    });
  }
  return out;
}

// height (truck coordinates) of the highest thing under a footprint, or -Infinity
function floorUnder(boxes, x, z, hx, hz) {
  let top = -Infinity;
  for (const b of boxes) {
    if (Math.abs(x - b.x) < hx + b.hx - GRAZE && Math.abs(z - b.z) < hz + b.hz - GRAZE) top = Math.max(top, b.top);
  }
  return top;
}

export class Hoist {
  constructor(truck) {
    this.truck = truck;
    this.parts = truck.model.hoist;
    truck.hoisting = true;
    this.local = v3(0, 1.4, theCart()?.stowed === truck ? CART_SPOT[2] : -4.8);
    this.hook = truck.point(this.local.x, this.local.y, this.local.z);
    this.camFwd = v3(0, 0, 1).applyQuaternion(truck.quat());
    this.item = null;
    this.cart = null;
    this.line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x111827 }));
    this.line.frustumCulled = false;
    G.scene.add(this.line);
    this.touch = 'crane';
  }

  enter() { G.ui.toast(G.input.touch ? 'Trolley hoist: thumbstick drives the trolley, ▲▼ raise and lower, GRAB grabs or sets down.' : 'Trolley hoist: WASD drives the trolley, SPACE/C up and down, E grab or set down, Q when done.'); }
  hint() { return 'WASD move the trolley · SPACE up · C down · E grab / set down · Q finish'; }

  overBed(p) {
    const l = this.truck.local(p);
    return Math.abs(l.x) < 1.35 && l.z < 0.95 && l.z > -3.65;
  }

  cartUnder(p) {
    const cart = theCart();
    return cart && !cart.stowed && !cart.lifted && cart.near(p, 0.2) ? cart : null;
  }

  // sideways distance from the hook
  off(p) { return Math.hypot(p.x - this.hook.x, p.z - this.hook.z); }

  controls(input) {
    if (input.hit('use')) this.item || this.cart ? this.drop() : this.grab();
    if (input.hit('throw')) G.player.exit();
  }

  grab() {
    const t = this.truck, h = this.hook;
    if (this.overBed(h)) {
      // the nearest weight in the box (top of the stack first), or the cart itself
      let best = -1, bestD = 0.85;
      t.weights().forEach((k, i) => {
        const [x, , z] = t.bedSlot(i);
        const d = this.off(t.point(x, 0, z));
        if (d <= bestD + 0.01) { best = i; bestD = d; }
      });
      const cart = theCart();
      const cartD = cart?.stowed === t ? this.off(t.point(...CART_SPOT)) : Infinity;
      if (best >= 0 && bestD < cartD) {
        if (t.strapped) {
          G.ui.toast('The load locks are latched. Unlatch them first (side door, passenger side).');
          G.sfx.bad();
          return;
        }
        const key = t.weights()[best], [x, y, z] = t.bedSlot(best);
        t.unload(key);
        this.attach(spawnItem(M.gear(key), t.point(x, y + 0.4, z)));
        return;
      }
      if (cartD < 1.3) { this.liftCart(cart); return; }
    }
    const under = this.cartUnder(h);
    if (under?.cargo.length) {
      let slot = 0, near = Infinity;
      under.cargo.forEach((k, i) => {
        const d = this.off(under.deckPoint(i));
        if (d < near) { near = d; slot = i; }
      });
      const key = under.cargo[slot], at = under.deckPoint(slot, 1);
      under.unload(key);
      this.attach(spawnItem(M.gear(key), at));
      return;
    }
    let best = null, bestD = 1.1;
    for (const it of G.items) {
      const p = it.body.translation();
      const d = this.off(p);
      if (d < bestD && p.y < h.y + 0.6 && !it.held) { best = it; bestD = d; }
    }
    if (best) this.attach(best);
    else if (under) this.liftCart(under); // only an empty cart goes up
    else G.ui.toast('You hoisted a fine chunk of fresh air.');
  }

  attach(it) {
    this.item = it;
    // it swings into things now; only the truck it lives in is allowed to let it through
    setHeld(it, true, false, GRP.STATIC | GRP.ITEM | GRP.VAN | GRP.MACH | GRP.NPC | GRP.PLAYER);
    G.sfx.ratchet();
    G.sfx.grab();
  }

  liftCart(cart) {
    if (cart.stowed) cart.detach();
    const l = this.truck.local(cart.pos);
    this.local.set(clamp(l.x, -REACH_SIDE, REACH_SIDE), Math.min(HOOK_TOP, l.y + SLING), clamp(l.z, REACH_BACK, REACH_FRONT));
    this.hook = this.truck.point(this.local.x, this.local.y, this.local.z);
    cart.lift_(this.hook.clone().setY(this.hook.y - SLING));
    this.cart = cart;
    G.sfx.ratchet();
    G.sfx.hydraulic();
    G.ui.toast(`Cart on the hook: ${cart.lbs.toLocaleString()} lb of honesty, swinging.`);
  }

  drop(force) {
    if (this.cart) { this.dropCart(force); return; }
    const it = this.item;
    if (!it || !G.items.has(it)) { this.item = null; return; }
    const p = it.body.translation();
    const cart = this.cartUnder(p);
    if (!force && (cart || this.overBed(v3(p.x, p.y, p.z)))) {
      const v = it.body.linvel();
      if (Math.hypot(v.x, v.z) > 1.3) { G.ui.toast('Let it stop swinging first, cowboy.'); return; }
      const high = cart ? p.y - cart.pos.y > 1.5 : this.truck.local(v3(p.x, p.y, p.z)).y > 1.5;
      if (high) { G.ui.toast(`Lower it first${G.input.touch ? ' (▼)' : ' (C)'}. It is a test weight, not a water balloon.`); return; }
    }
    this.item = null;
    setHeld(it, false);
    const to = cart && isWeightKey(it.key) ? cart : this.overBed(v3(p.x, p.y, p.z)) ? this.truck : null;
    if (it.key && to && to.load(it.key)) removeItem(it);
    else G.sfx.thunk(0.7);
  }

  dropCart(force) {
    const cart = this.cart;
    const aboard = this.overBed(cart.pos);
    if (!force) {
      if (cart.pos.distanceTo(cart.hoistTo) > 0.45) { G.ui.toast('Let it stop swinging first. That is several tons of pendulum.'); return; }
      if (!aboard && cart.pos.y - groundY(cart.pos.x, cart.pos.z) - cart.lift > 0.7) { G.ui.toast(`Lower it first${G.input.touch ? ' (▼)' : ' (C)'}. Carts do not bounce. Well. Once.`); return; }
    }
    const l = this.truck.local(cart.pos);
    if (!force && !aboard && l.z > -4.9 && Math.abs(l.x) < 2.3) {
      G.ui.toast('Clear the bumper first. Run the trolley further out.');
      return;
    }
    // never set it down on top of something: physics takes that personally
    if (!force && !aboard && [...G.items].some((it) => !it.held && cart.near(it.body.translation(), 0.15))) {
      G.ui.toast('Something is under the cart. Move over before you make a catapult.');
      return;
    }
    this.cart = null;
    cart.release();
    if (aboard) cart.stow(this.truck);
    else G.sfx.thunk(0.9);
  }

  fixed(dt) {
    const i = G.input, a = i.axes(), t = this.truck, l = this.local;
    const up = (i.down('jump') ? 1 : 0) - (i.down('crouch') ? 1 : 0);
    this.moving = Math.abs(a.x) + Math.abs(a.y) > 0.05 || up !== 0;
    const wt = this.cart ? this.cart.lbs : this.item?.wt ?? 0;
    const speed = 1.8 * clamp(1 - wt / 14000, 0.5, 1);
    const before = l.clone();
    // it rides rails: each stick direction is one rail axis, whichever one the camera is facing
    const f = v3(this.camFwd.x, 0, this.camFwd.z).applyQuaternion(t.quat().invert());
    const [fx, fz] = Math.abs(f.x) > Math.abs(f.z) ? [Math.sign(f.x), 0] : [0, Math.sign(f.z) || 1];
    const move = v3(fx * a.y - fz * a.x, 0, fz * a.y + fx * a.x);
    l.x = clamp(l.x + move.x * speed * dt, -REACH_SIDE, REACH_SIDE);
    l.z = clamp(l.z + move.z * speed * dt, REACH_BACK, REACH_FRONT);
    l.y = Math.min(HOOK_TOP, l.y + up * 1.5 * dt);
    // never down through the floor of the box, or the ground behind it
    if (l.z > -3.65) l.y = Math.max(l.y, this.cart ? CART_SPOT[1] + SLING : 0.08);
    else {
      const w = t.point(l.x, l.y, l.z);
      const floor = groundY(w.x, w.z) + (this.cart ? this.cart.lift + SLING + 0.02 : 0.35);
      if (w.y < floor) l.y += floor - w.y;
    }
    const held = this.cart ?? (this.item && G.items.has(this.item) ? this.item : null);
    if (held) this.rideOver(held, before, dt);
    this.hook = t.point(l.x, l.y, l.z);
    if (this.cart) {
      const nose = v3(0, 0, 1).applyQuaternion(t.quat());
      this.cart.hoistTo.set(this.hook.x, this.hook.y - SLING, this.hook.z);
      this.cart.hoistYaw = Math.atan2(nose.x, nose.z);
      this.stopCartAtObstacles(before, t);
    }
    if (this.item) {
      if (!G.items.has(this.item)) this.item = null;
      else {
        const b = this.item.body, p = b.translation(), v = b.linvel();
        const tx = this.hook.x - p.x, ty = this.hook.y - 0.6 - p.y, tz = this.hook.z - p.z;
        // the heavier it is, the lazier the correction and the longer the swing
        const keep = wt >= 500 ? 0.965 : 0.9, pull = wt >= 500 ? 0.3 : 0.9;
        b.setLinvel({ x: v.x * keep + tx * pull, y: clamp(ty * 6, -4, 4), z: v.z * keep + tz * pull }, true);
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
  }

  // whatever is on the hook goes over the things in the box, or stops if there is no room to
  rideOver(held, before, dt) {
    const l = this.local, t = this.truck, [hx, hy, hz] = held.half;
    const hang = this.cart ? SLING : 0.6;
    const boxes = contents(t, this.cart);
    const need = (x, z) => floorUnder(boxes, x, z, hx, hz) + hy + hang;
    if (need(l.x, l.z) > HOOK_TOP && need(l.x, l.z) > need(before.x, before.z)) {
      // slide along whichever rail is still clear
      if (need(before.x, l.z) <= HOOK_TOP) l.x = before.x;
      else if (need(l.x, before.z) <= HOOK_TOP) l.z = before.z;
      else { l.x = before.x; l.z = before.z; }
      if (G.time - (this.bumpT ?? -9) > 2.5) { this.bumpT = G.time; G.sfx.thunk(0.4); G.ui.toast('That stack is too tall to clear. Go around it.'); }
    }
    // look a little way ahead in the direction of travel, so the load is up before it gets there
    const ahead = v3(l.x - before.x, 0, l.z - before.z).setLength(0.7);
    const y = Math.max(need(l.x, l.z), need(l.x + ahead.x, l.z + ahead.z));
    if (y > l.y) l.y = Math.min(HOOK_TOP, Math.min(y, l.y + 3 * dt));
    l.y = Math.max(l.y, Math.min(HOOK_TOP, need(l.x, l.z)));
    // the load itself lags behind the hook: keep it on top of things too
    const body = this.item?.body, p = body ? body.translation() : this.cart.pos;
    const at = t.local(v3(p.x, p.y, p.z));
    const short = floorUnder(boxes, at.x, at.z, hx, hz) + hy - at.y;
    if (short <= 0) return;
    const rise = Math.min(short, 4 * dt);
    if (body) body.setTranslation({ x: p.x, y: p.y + rise, z: p.z }, true);
    else this.cart.pos.y += rise;
  }

  // a cart on a hook is still a solid object: it stops against whatever is there
  stopCartAtObstacles(before, t) {
    const cart = this.cart, l = this.local;
    // inside the box there is only room to go straight
    if (l.z > -4.8) l.x = clamp(l.x, -0.3, 0.3);
    const half = [cart.half[0] - 0.05, cart.half[1] - 0.05, cart.half[2] - 0.05];
    const spot = (p) => { const w = t.point(p.x, p.y, p.z); w.y -= SLING; return w; };
    const mine = (c) => c.parent()?.handle === t.body.handle;
    const hit = (p) => occupied(spot(p), cart.hoistYaw, half, cart.collider, mine);
    if (hit(l) && !hit(before)) {
      l.copy(before);
      if (G.time - (this.bumpT ?? -9) > 0.8) { this.bumpT = G.time; G.sfx.thunk(0.8); G.ui.toast('CLONK. The cart found something. Go around or go higher.'); }
    }
    this.hook = t.point(l.x, l.y, l.z);
    cart.hoistTo.set(this.hook.x, this.hook.y - SLING, this.hook.z);
  }

  // behind and to the driver's side, looking into the box
  camera(cam, yaw, pitch) {
    const z = clamp(this.local.z, -5.5, -2);
    const a = 0.62 + yaw, tilt = clamp(0.36 - pitch * 0.9, 0.08, 1.2), d = 8.4;
    const look = this.truck.point(0, 0.5, z);
    cam.position.copy(this.truck.point(Math.sin(a) * d * Math.cos(tilt), 0.5 + d * Math.sin(tilt), z - Math.cos(a) * d * Math.cos(tilt)));
    cam.lookAt(look);
    this.camFwd = look.clone().sub(cam.position);
    this.draw();
  }

  draw() {
    const { beam, trolley, cable, bar } = this.parts, l = this.local;
    beam.position.z = l.z;
    trolley.position.x = l.x;
    cable.visible = bar.visible = true;
    bar.position.set(l.x, l.y + 0.3, l.z);
    const top = 2.0, len = Math.max(0.05, top - (l.y + 0.36));
    cable.position.set(l.x, top - len / 2, l.z);
    cable.scale.y = len;
    // slings down to whatever is hanging
    const load = this.cart ? this.cart.model.group.position : this.item && G.items.has(this.item) ? this.item.mesh.position : null;
    this.line.visible = !!load;
    if (load) this.line.geometry.setFromPoints([this.truck.point(l.x - 0.34, l.y + 0.16, l.z), load.clone().add(v3(0, 0.32, 0)), this.truck.point(l.x + 0.34, l.y + 0.16, l.z)]);
  }

  motor() { return { voice: this.truck.on ? 'truck' : null, hydraulic: this.moving ? 1 : 0 }; }

  leave() {
    this.drop(true);
    this.truck.hoisting = false;
    G.scene.remove(this.line);
  }
}

// ---------- forklift and weight cart: simple kinematic machines ----------
class Machine {
  constructor(x, z, yaw, half, lift) {
    this.pos = v3(x, lift, z);
    this.yaw = yaw;
    this.half = half;
    this.lift = lift;
    this.home = { x, z, yaw };
    this.speed = 0;
    this.vy = 0;
    this.stowed = null;
    this.body = G.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, lift, z).setRotation(yawQuat(yaw)));
    this.collider = G.world.createCollider(RAPIER.ColliderDesc.cuboid(...half).setCollisionGroups(groups(GRP.MACH, ALL)), this.body);
    this.cc = G.world.createCharacterController(0.03);
    this.cc.enableAutostep(0.3, 0.2, false);
    this.cc.enableSnapToGround(0.3);
    this.cc.setApplyImpulsesToDynamicBodies(true);
    this.cc.setCharacterMass(900);
  }

  move(dt, ax) {
    if (this.stowed) return;
    const climb = slopeAlong(this.pos.x, this.pos.z, Math.sin(this.yaw), Math.cos(this.yaw)) * (ax.y < 0 ? -1 : 1);
    const heft = this.heft();
    const top = this.topSpeed * clamp(1 - climb * 2.5 * (1 + heft * 2), 0.3, 1.25) * (1 - heft * 0.45);
    // loaded: slow to get going and slow to stop
    this.speed += (ax.y * top - this.speed) * Math.min(1, (dt * 4) / (1 + heft * 2.5));
    const oldYaw = this.yaw;
    this.yaw -= ax.x * dt * 1.7 * (this.speed < -0.2 ? -1 : 1);
    this.vy -= 14 * dt;
    // next to Big Tammy, bump and stop: shoving would skate the truck across the yard, brake and all
    this.cc.setApplyImpulsesToDynamicBodies(!G.vehicles.some((v) => v.spec.heavy && v.local(this.pos).length() < 7));
    const step = { x: Math.sin(this.yaw) * this.speed * dt, y: this.vy * dt, z: Math.cos(this.yaw) * this.speed * dt };
    this.cc.computeColliderMovement(this.collider, step, undefined, groups(GRP.MACH, GRP.STATIC | GRP.ITEM | GRP.VAN | GRP.BOX | GRP.NPC | GRP.MACH | GRP.PLAYER));
    const m = this.cc.computedMovement();
    if (this.cc.computedGrounded()) this.vy = -1;
    // whatever it is carrying is solid too
    if (this.loadBlocked?.(m, oldYaw)) {
      m.x = m.z = 0;
      this.yaw = oldYaw;
      this.bounce();
    } else if (Math.abs(this.speed) > 0.8 && Math.hypot(m.x, m.z) < Math.hypot(step.x, step.z) * 0.35 && this.hitSolid()) this.bounce();
    this.pos.x += m.x;
    this.pos.y = Math.max(groundY(this.pos.x, this.pos.z) + this.lift, this.pos.y + m.y);
    this.pos.z += m.z;
    this.body.setNextKinematicTranslation(this.pos);
    this.body.setNextKinematicRotation(yawQuat(this.yaw));
  }

  // did that movement stop on something heavier than a sandwich?
  hitSolid() {
    for (let i = 0; i < this.cc.numComputedCollisions(); i++) {
      const c = this.cc.computedCollision(i).collider;
      if (c && c.handle !== G.terrain.handle && !((c.collisionGroups() >>> 16) & GRP.ITEM && c.mass() < 50)) return true;
    }
    return false;
  }

  bounce() {
    this.speed *= -0.35;
    if (G.time - (this.bumpT ?? -9) < 0.5) return;
    this.bumpT = G.time;
    G.sfx.thunk(0.7);
    puff(this.forward(Math.sign(-this.speed) * this.half[2], 0.2), 0xfde047, 5, 1, 0.5);
  }

  // 0 = empty, 1 = as much as it can bear
  heft() { return this.item ? clamp(this.item.wt ?? 0, 0, 5000) / 6000 : 0; }

  place(x, z, yaw, above = 0) {
    this.pos.set(x, groundY(x, z) + this.lift + above, z);
    this.yaw = yaw;
    this.body.setTranslation(this.pos, true);
    this.body.setNextKinematicTranslation(this.pos);
  }

  // what is under each of the four wheels (dirt, ramp or scale deck), as a height and two angles
  surface() {
    const [hx, , hz] = this.half;
    const wx = hx * 0.9, wz = hz * 0.72;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const h = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = sx * wx, lz = sz * wz;
      const x = this.pos.x + lx * cos + lz * sin, z = this.pos.z - lx * sin + lz * cos;
      const floor = groundY(x, z);
      const hit = G.world.castRay(new RAPIER.Ray({ x, y: this.pos.y + 0.05, z }, { x: 0, y: -1, z: 0 }), 1.5, true, undefined, groups(GRP.VAN, GRP.STATIC));
      const y = hit ? this.pos.y + 0.05 - (hit.timeOfImpact ?? hit.toi) : floor;
      // anything taller than a kerb is a wall, not something we are parked on
      h.push(y > this.pos.y - this.lift + 0.45 ? floor : Math.max(floor, y));
    }
    const [backLeft, backRight, frontLeft, frontRight] = h;
    return {
      height: (backLeft + backRight + frontLeft + frontRight) / 4,
      pitch: Math.atan((frontLeft + frontRight - backLeft - backRight) / (4 * wz)),
      roll: Math.atan((backRight + frontRight - backLeft - frontLeft) / (4 * wx)),
    };
  }

  forward(d, y = 0) { return v3(this.pos.x + Math.sin(this.yaw) * d, this.pos.y + y, this.pos.z + Math.cos(this.yaw) * d); }

  chaseCam(cam, yaw, pitch, dist, height) {
    const a = this.yaw + Math.PI + yaw;
    const tilt = clamp(height - pitch * 0.8, 0.12, 1.2);
    cam.position.set(this.pos.x + Math.sin(a) * dist * Math.cos(tilt), this.pos.y + dist * Math.sin(tilt) + 0.6, this.pos.z + Math.cos(a) * dist * Math.cos(tilt));
    cam.lookAt(this.pos.x, this.pos.y + 0.8, this.pos.z);
  }

  sync() {
    this.model.group.visible = !this.stowed;
    this.model.group.position.copy(this.pos);
    // wheels on whatever is under them, even when the flat collision box is riding a corner
    const { height, pitch, roll } = this.surface();
    const rest = height + this.lift;
    if (Math.abs(this.pos.y - rest) < 0.5) this.model.group.position.y = rest;
    // lean with the hill, the ramp, or one wheel up on the deck
    this.pitch = (this.pitch ?? 0) + (pitch - (this.pitch ?? 0)) * 0.4;
    this.roll = (this.roll ?? 0) + (roll - (this.roll ?? 0)) * 0.4;
    this.model.group.rotation.set(-this.pitch, this.yaw, this.roll, 'YXZ');
  }
}

export class Forklift extends Machine {
  constructor(x, z, yaw) {
    super(x, z, yaw, [0.6, 0.45, 0.85], 0.47);
    this.model = M.forklift();
    G.scene.add(this.model.group);
    this.topSpeed = 4.5;
    this.lbs = 5200;
    this.certified = false;
    this.item = null;
    this.forkH = -0.35;
    this.clearance = 0; // extra lift to get the load over what is in the truck
    this.touch = 'fork';
    addInteractable({
      radius: 0.9,
      pos: () => v3(this.pos.x, this.pos.y + 0.6, this.pos.z),
      label: () => (!G.player.held && !G.player.hook ? 'Drive the forklift' : null),
      use: () => G.player.setControl(this),
    });
    this.sync();
  }

  enter() { G.ui.toast('Forklift! E picks up or sets down. Set a weight down at Big Tammy\'s back doors to load it.'); }
  hint() { return 'WASD drive · E pick up / set down (at the truck\'s back doors or beside the cart = load it) · Q get off'; }

  // would the thing on the forks end up inside something?
  loadBlocked(m, oldYaw) {
    const it = this.item;
    if (!it || (!m.x && !m.z && this.yaw === oldYaw)) return false;
    const { x, z } = this.pos, yaw = this.yaw;
    const test = () => {
      const truck = this.truckNear();
      const skip = (c) => truck && c.parent()?.handle === truck.body.handle; // in through the back doors
      return occupied(this.forward(1.35, this.forkH + 0.1 + it.half[1]), this.yaw, it.half.map((h) => h * 0.9), this.collider, skip);
    };
    this.pos.x += m.x; this.pos.z += m.z;
    const next = test();
    this.pos.x = x; this.pos.z = z; this.yaw = oldYaw;
    const now = test();
    this.yaw = yaw;
    return next && !now;
  }

  cartNear() {
    const cart = theCart();
    return cart && !cart.stowed && cart.near(this.forward(1.3), 0.35) ? cart : null;
  }

  truckNear() {
    const tip = this.forward(1.3);
    // it is a box now: in through the back doors or not at all
    return G.vehicles.find((v) => {
      if (!v.spec.heavy) return false;
      const l = v.local(tip), nose = v3(0, 0, 1).applyQuaternion(v.quat());
      const facingIn = Math.sin(this.yaw) * nose.x + Math.cos(this.yaw) * nose.z > 0.75;
      return facingIn && Math.abs(l.x) < 1.4 && l.z < -2.6 && l.z > -5.2;
    });
  }

  controls(input) {
    if (input.hit('use')) this.item ? this.drop() : this.grab();
    if (input.hit('throw')) G.player.exit();
  }

  grab() {
    const tip = this.forward(1.3);
    let best = null, bestD = 1.0;
    for (const it of G.items) {
      const p = it.body.translation();
      const d = Math.hypot(p.x - tip.x, p.z - tip.z);
      if (d < bestD && p.y < this.pos.y + 1.6 && !it.held) { best = it; bestD = d; }
    }
    const cart = this.cartNear();
    if (!best && cart?.cargo.length) {
      const key = [...cart.cargo].sort((a, b) => +b.slice(1) - +a.slice(1))[0];
      cart.unload(key);
      best = spawnItem(M.gear(key), this.forward(1.3, 0.8));
    }
    if (!best) {
      // off the truck bed
      const truck = this.truckNear();
      if (truck?.strapped && truck.weights().length) { G.ui.toast('The load locks are latched. Unlatch them first.'); G.sfx.bad(); return; }
      const keys = truck?.cargo.filter(isWeightKey) ?? [];
      if (keys.length) {
        const key = [...keys].sort((a, b) => +b.slice(1) - +a.slice(1))[0];
        truck.unload(key);
        best = spawnItem(M.gear(key), this.forward(1.3, 0.8));
      }
    }
    if (!best) { G.ui.toast('Nothing on the forks but dreams.'); return; }
    this.item = best;
    setHeld(best, true, false, GRP.STATIC | GRP.ITEM);
    G.sfx.ratchet();
  }

  drop() {
    const it = this.item;
    if (!it) return;
    this.item = null;
    setHeld(it, false);
    // the cart wins when the forks are over it, even with the truck close by
    const to = this.cartNear() && isWeightKey(it.key) ? this.cartNear() : this.truckNear();
    if (it.key && to && to.load(it.key)) removeItem(it);
    else G.sfx.thunk(0.6);
  }

  fixed(dt, driver) {
    this.move(dt, driver ? G.input.axes() : { x: 0, y: 0 });
    const forks = this.item ? 0.25 : -0.35;
    this.lifting = Math.abs(forks - this.forkH) > 0.04;
    this.forkH += (forks - this.forkH) * Math.min(1, dt * 3);
    if (this.item) {
      if (!G.items.has(this.item)) this.item = null;
      else {
        const t = this.forward(1.35, this.forkH + 0.1 + this.item.half[1]);
        this.clearance += (this.overContents(t, this.item.half) - this.clearance) * Math.min(1, dt * 8);
        t.y += this.clearance;
        this.item.body.setTranslation(t, true);
        this.item.body.setRotation(yawQuat(this.yaw), true);
        this.item.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      }
    }
  }

  // how much higher the forks need to be for the load to clear what is in the truck
  overContents(at, [hx, hy, hz]) {
    let extra = 0;
    for (const v of G.vehicles) {
      if (!v.spec.heavy) continue;
      const l = v.local(at);
      if (Math.abs(l.x) < 2 && l.z > -6 && l.z < 1.5) extra = Math.max(extra, floorUnder(contents(v), l.x, l.z, hx, hz) + hy - l.y);
    }
    return Math.min(extra, 1.6);
  }

  motor() {
    const speed = Math.abs(this.speed);
    return { voice: 'forklift', speed, gas: speed > 0.4 ? 1 : 0, hydraulic: this.lifting ? 1 : 0, reverse: this.speed < -0.2 };
  }

  camera(cam, yaw, pitch) { this.chaseCam(cam, yaw, pitch, 6, 0.45); }
  sync() { super.sync(); this.model.forks.position.y = this.forkH + (this.item ? this.clearance : 0); }
  leave() {}
}

export class WeightCart extends Machine {
  constructor(x, z, yaw) {
    super(x, z, yaw, [0.95, 0.36, 1.2], 0.38);
    this.cargo = [];
    this.model = M.weightCart();
    G.scene.add(this.model.group);
    this.topSpeed = 2.6;
    this.certified = true;
    this.touch = 'cart';
    addInteractable({
      radius: 1.2,
      pos: () => v3(this.pos.x, this.pos.y + 0.4, this.pos.z),
      label: () => {
        const P = G.player;
        if (this.stowed || this.lifted || P.hook) return null;
        if (P.held) return isWeightKey(P.held.key) ? `Set the ${P.held.label} on the cart` : null;
        return this.cargo.length ? `Weight cart, ${this.lbs.toLocaleString()} lb: drive or unload` : 'Grab the cart remote';
      },
      use: () => {
        const h = G.player.held;
        if (h) { if (this.load(h.key)) removeItem(h); }
        else if (this.cargo.length) G.ui.openCart(this);
        else G.player.setControl(this);
      },
    });
    this.sync();
  }

  // the 5,000 lb cart plus whatever is riding on it, all of it certified
  get lbs() { return CART_SELF + this.deckLbs(); }
  deckLbs() { return this.cargo.reduce((n, k) => n + +k.slice(1), 0); }
  heft() { return (this.deckLbs() / CART_RATING) * 0.8; }

  load(key) {
    const wt = +key.slice(1);
    if (!isWeightKey(key) || this.cargo.length >= 6 || this.deckLbs() + wt > CART_RATING) {
      G.ui.toast(isWeightKey(key) ? `The cart is rated for ${CART_RATING.toLocaleString()} lb, six weights. It has opinions about number seven.` : 'The cart hauls test weights. It is very particular.');
      G.sfx.bad();
      return false;
    }
    this.cargo.push(key);
    this.paintDeck();
    G.sfx.thunk(wt >= 500 ? 1 : 0.6);
    G.ui.toast(`${gearName(key)} on the cart. It now weighs ${this.lbs.toLocaleString()} lb.`);
    return true;
  }

  unload(key) {
    const i = this.cargo.lastIndexOf(key);
    if (i < 0) return false;
    this.cargo.splice(i, 1);
    this.paintDeck();
    return true;
  }

  slot(i) { return [i % 2 ? 0.4 : -0.4, 0, 0.7 - Math.floor(i / 2) * 0.7]; }

  paintDeck() {
    const bed = this.model.bed;
    bed.clear();
    this.cargo.forEach((k, i) => {
      const d = M.gear(k);
      const [x, , z] = this.slot(i);
      d.mesh.position.set(x, d.half[1], z);
      bed.add(d.mesh);
    });
  }

  // a spot on the deck, in the world
  deckPoint(i, up = 0.8) {
    const [x, , z] = this.slot(i), sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    return v3(this.pos.x + x * cos + z * sin, this.pos.y + up, this.pos.z - x * sin + z * cos);
  }

  near(p, margin = 0) {
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    return Math.abs(dx * cos - dz * sin) < this.half[0] + margin && Math.abs(dx * sin + dz * cos) < this.half[2] + margin;
  }

  truckNear() {
    return G.vehicles.find((v) => {
      if (!v.spec.heavy) return false;
      const l = v.local(this.pos);
      return Math.abs(l.x) < 2.6 && l.z < -3 && l.z > -7.4;
    });
  }

  stow(truck, quiet) {
    this.stowed = truck;
    truck.cargo.push('cart');
    this.body.setEnabled(false);
    this.model.group.position.set(...CART_SPOT);
    this.model.group.rotation.set(0, 0, 0);
    this.model.group.scale.setScalar(0.85);
    truck.model.group.add(this.model.group);
    if (quiet) return;
    G.sfx.hydraulic();
    G.sfx.ratchet();
    G.sfx.thunk();
    G.ui.toast('Weight cart aboard and chocked. Mostly chocked.');
  }

  // out of the truck and back into the world, wherever it was sitting
  detach() {
    const truck = this.stowed;
    truck.unload('cart');
    this.stowed = null;
    this.body.setEnabled(true);
    G.scene.add(this.model.group);
    this.model.group.scale.setScalar(1);
    const f = v3(0, 0, 1).applyQuaternion(truck.quat());
    this.yaw = Math.atan2(f.x, f.z);
    this.pos.copy(truck.point(...CART_SPOT));
    this.body.setTranslation(this.pos, true);
    this.body.setNextKinematicTranslation(this.pos);
  }

  // straight out to the ground behind the truck (day reset)
  unstow() {
    const truck = this.stowed;
    this.detach();
    const p = truck.point(0, 0, -5.9);
    this.place(p.x, p.z, this.yaw, 0.3);
  }

  // up on the hoist
  lift_(at) {
    this.lifted = true;
    this.speed = 0;
    this.hoistTo = at;
    this.hoistYaw = this.yaw;
    this.collider.setEnabled(false);
  }

  release() {
    this.lifted = false;
    this.vy = 0;
    this.collider.setEnabled(true);
  }

  enter() {
    if (this.truckNear()) G.ui.toast('Cart remote. To put it aboard: park it behind the doors, put the remote away, then lift it with the trolley hoist.');
    else G.ui.toast(`Cart remote: drive it onto the scale. It weighs exactly ${this.lbs.toLocaleString()} lb. It is the only honest one here.`);
  }
  hint() {
    if (G.game.calTarget(this)) return 'WASD drive the cart · E calibration (remote readout) · Q put remote away';
    return this.truckNear() ? 'WASD drive the cart · Q put remote away, then lift it aboard with the trolley hoist' : 'WASD drive the cart · Q put remote away';
  }

  controls(input) {
    if (input.hit('use')) {
      const job = G.game.calTarget(this);
      if (job) G.ui.openCal(job.station);
      else G.ui.toast(this.truckNear() ? 'Good spot. Press Q, then run the hoist controls at the back of the truck.' : 'The remote has one stick and no other talents. Big Tammy\'s hoist does the loading.');
    }
    if (input.hit('throw')) G.player.exit();
  }

  fixed(dt, driver) {
    if (this.stowed) { this.pos.copy(this.stowed.point(...CART_SPOT)); return; }
    if (this.lifted) {
      // lags behind the hook, the way several tons should
      this.pos.lerp(this.hoistTo, Math.min(1, dt * 3.5));
      const turn = this.hoistYaw - this.yaw;
      this.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 1.5);
      this.body.setNextKinematicTranslation(this.pos);
      this.body.setNextKinematicRotation(yawQuat(this.yaw));
      return;
    }
    this.move(dt, driver ? G.input.axes() : { x: 0, y: 0 });
  }

  sync() {
    if (this.stowed) return;
    if (this.lifted) {
      this.model.group.position.copy(this.pos);
      this.model.group.rotation.set(0, this.yaw, 0);
      return;
    }
    super.sync();
  }

  motor() {
    const speed = Math.abs(this.speed);
    return { voice: 'cart', speed, hydraulic: speed > 0.15 ? 0.6 : 0 };
  }

  camera(cam, yaw, pitch) { this.chaseCam(cam, yaw, pitch, 5.5, 0.55); }
  leave() {}
}

export { HEAVY };
