// The Scale Man himself: walking, carrying, tool use, and falling over.
import * as THREE from 'three';
import { G, RAPIER, GRP, groups, v3, clamp, pick, puff, setHeld } from './core.js';
import { tool as toolModel, person } from './models.js';
import { groundY, slopeAlong } from './terrain.js';
import { TOOLS, DARLENE } from './jobs.js';
import { inkMat } from './gfx.js';
import { Vehicle } from './vehicles.js';

const REACH = 3.3;

// pounds in your arms (test weights only; everything else is just awkward)
const lbsOf = (it) => (it?.type === 'weight' ? it.wt : 0);

const BAIL_LINES = [
  'Did you just get out of a MOVING truck? We have a safety meeting about that. It is just me, yelling.',
  'I felt that from here. Is the truck okay? Oh, and you.',
  'Stop, drop and roll is for FIRE, sweetie.',
  'OSHA called. They saw. Everyone saw.',
  'Nine point five for the dismount. Zero for judgement.',
];

export class Player {
  constructor() {
    this.pos = v3(0, 0, -9); // feet
    this.yaw = 0; // looking -z, into the shop
    this.pitch = -0.05;
    this.vy = 0;
    this.held = null;
    this.holdYaw = 0;
    this.charge = 0;
    this.charging = false;
    this.hook = null;
    this.control = null;
    this.tool = 'hands';
    this.hasBag = false;
    this.flopT = 0;
    this.grip = 1;
    this.tumble = null;
    this.coffee = 0;
    this.bob = 0;
    this.eye = 1.62;
    this.target = null;
    this.body = G.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.92, -9));
    this.collider = G.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.55, 0.34).setCollisionGroups(groups(GRP.PLAYER, GRP.STATIC | GRP.ITEM | GRP.VAN | GRP.BOX | GRP.MACH | GRP.NPC)),
      this.body,
    );
    this.cc = G.world.createCharacterController(0.02);
    this.cc.enableAutostep(0.38, 0.15, false);
    this.cc.enableSnapToGround(0.25);
    this.cc.setApplyImpulsesToDynamicBodies(true);
    this.cc.setCharacterMass(85);
    this.viewmodel = new THREE.Group();
    this.viewmodel.position.set(0.3, -0.25, -0.62);
    G.camera.add(this.viewmodel);
    this.swing = 0;
  }

  get driving() { return this.control instanceof Vehicle; }

  teleport(x, z, yaw) {
    this.endTumble();
    const y = groundY(x, z) + 0.05;
    this.pos.set(x, y, z);
    if (yaw !== undefined) this.yaw = yaw;
    this.vy = 0;
    this.body.setTranslation({ x, y: y + 0.91, z }, true);
    this.body.setNextKinematicTranslation({ x, y: y + 0.91, z });
  }

  forwardVec() {
    const c = Math.cos(this.pitch);
    return v3(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c);
  }

  handPos() {
    if (this.control) return this.pos.clone().add(v3(0, 1, 0));
    const f = this.forwardVec();
    return v3(this.pos.x, this.pos.y + 1.15, this.pos.z).addScaledVector(f, 0.55);
  }

  setTool(id) {
    const t = TOOLS.find((x) => x.id === id);
    if (!t) return;
    if (t.bag && !this.hasBag) {
      G.ui.toast(`The ${t.name.toLowerCase()} is in your toolbag. The toolbag is on the bench at the shop.`);
      return;
    }
    if (t.rig && !this.rigNear()) {
      G.ui.toast('No pressure washer within hose reach. Load it at the parts shelf and park close.');
      return;
    }
    if (this.tool === id) return;
    this.release();
    this.tool = id;
    this.viewmodel.clear();
    if (id !== 'hands') {
      const m = toolModel(id);
      m.rotation.set(-0.5, -0.4, 0.35);
      this.viewmodel.add(m);
      // close to the camera the cartoon ink looks huge, so thin it
      this.viewmodel.traverse((o) => {
        o.castShadow = false;
        if (o.material === inkMat) {
          o.scale.set(1 + (o.scale.x - 1) * 0.2, 1 + (o.scale.y - 1) * 0.2, 1 + (o.scale.z - 1) * 0.2);
          o.position.multiplyScalar(0.2);
        }
      });
      this.swing = 1;
      G.sfx.grab();
      G.ui.toast(id === 'tweeker' ? 'You draw the Tweeker from your front pocket. The crowd goes mild.' : t.name);
    }
    G.ui.setTool(id);
  }

  rigNear() {
    return G.vehicles.some((v) => v.cargo.includes('washer') && v.point(0, 0, 0).distanceTo(this.pos) < 24);
  }

  // hold USE with the wand: water goes where you look
  wash(dt) {
    if (!this.rigNear()) {
      this.setTool('hands');
      G.ui.toast('The hose ran out. The wand leaps out of your hands and goes home.');
      return;
    }
    const dir = this.forwardVec();
    const from = G.camera.position.clone().addScaledVector(dir, 0.8).add(v3(0, -0.2, 0));
    // where the stream meets roughly deck height
    const reach = dir.y < -0.08 ? Math.min(6, (from.y - (this.pos.y + 0.16)) / -dir.y) : 4;
    const hit = G.camera.position.clone().addScaledVector(dir, reach + 0.8);
    this.sprayT = (this.sprayT ?? 0) - dt;
    if (this.sprayT <= 0) {
      this.sprayT = 0.06;
      puff(from, 0x9bd8ff, 1, 0.3, 0.45);
      puff(hit, 0xcdeeff, 2, 1.1, 0.6);
      G.sfx.noise(0.09, 0.16, 2600);
    }
    for (const j of G.game.jobs) if (!j.done) j.station.spray(hit);
  }

  grab(it) {
    if (it.wt >= 500) {
      G.ui.toast('You pull. The weight does not notice. Your back writes a letter.');
      if (Math.random() < 0.5) G.ui.radio('Darlene', pick(DARLENE.heavy));
      G.sfx.bad();
      return;
    }
    if (lbsOf(it) >= 25 && this.grip < 0.2) {
      G.ui.toast('Your arms are still noodles. Give them a second.');
      return;
    }
    this.setTool('hands');
    this.held = it;
    this.holdYaw = 0;
    setHeld(it, true, true);
    G.sfx.grab();
    if (it.sound) G.sfx[it.sound]();
    if (lbsOf(it) >= 50) G.ui.toast(pick(['Lift with your legs! You have about ten seconds.', 'HNNNNGH. Walk. Do not chat.', 'Somewhere, a chiropractor buys a boat.']));
    else if (lbsOf(it) >= 25) G.ui.toast('25 lb. Fine for a bit. Watch your grip.');
  }

  release(throwSpeed = 0) {
    const it = this.held;
    if (!it) return;
    this.held = null;
    this.charging = false;
    this.charge = 0;
    if (!G.items.has(it)) return;
    setHeld(it, false);
    if (throwSpeed > 0) {
      const f = this.forwardVec();
      const s = throwSpeed * clamp(1.6 - it.mass / 18, 0.25, 1.3);
      it.body.setLinvel({ x: f.x * s, y: f.y * s + 1.5, z: f.z * s }, true);
      it.body.setAngvel({ x: Math.random() * 6 - 3, y: Math.random() * 6 - 3, z: Math.random() * 6 - 3 }, true);
      it.thrownAt = G.time;
      G.sfx.whoosh();
      if (it.sound) G.sfx[it.sound]();
    }
  }

  setControl(c) {
    this.release();
    this.control = c;
    this.collider.setEnabled(false);
    this.viewmodel.visible = false;
    this.lookYaw = 0;
    this.lookPitch = c instanceof Vehicle ? -0.16 : 0;
    if (c.touch === 'crane') this.lookPitch = 0;
    c.enter();
    G.ui.setMode(c instanceof Vehicle ? 'drive' : c.touch);
    G.sfx.thunk(0.5);
  }

  enter(vehicle) { this.setControl(vehicle); }

  exit() {
    const c = this.control;
    if (!c) return;
    c.leave?.();
    this.control = null;
    this.collider.setEnabled(true);
    this.viewmodel.visible = true;
    const { spot, yaw } = this.besides(c);
    this.teleport(spot.x, spot.z, yaw);
    this.pitch = -0.1;
    G.ui.setMode('foot');
    G.sfx.thunk(0.4);
  }

  // where you end up standing when you climb out of (or put away) something
  besides(c) {
    let spot, yaw = this.yaw;
    if (c instanceof Vehicle) {
      spot = c.point(c.spec.door[0] + 0.45, 0, c.spec.door[2]);
      const f = v3(0, 0, 1).applyQuaternion(c.quat());
      yaw = Math.atan2(-f.x, -f.z);
    } else if (c.touch === 'crane') {
      spot = c.truck.point(c.truck.spec.cranePanel[0] + 0.8, 0, c.truck.spec.cranePanel[2]);
      const face = c.truck.point(0, 0, c.truck.spec.cranePanel[2]);
      yaw = Math.atan2(spot.x - face.x, spot.z - face.z);
    } else {
      spot = v3(c.pos.x + Math.cos(c.yaw) * 1.6, 0, c.pos.z - Math.sin(c.yaw) * 1.6);
    }
    return { spot, yaw };
  }

  // out of a moving vehicle, the hard way
  bail() {
    const c = this.control;
    const v = c.body.linvel();
    const speed = Math.hypot(v.x, v.z);
    const away = v3(Math.sign(c.spec.door[0]), 0, 0).applyQuaternion(c.quat()).setY(0).normalize();
    this.exit();
    const rolls = speed < 5 ? 0 : speed < 10 ? 2 : Math.min(6, Math.round(speed / 3));
    const dude = new THREE.Group();
    const body = person({ shirt: 0x1d4ed8, pants: 0x3f3f46, hat: 0xf97316 });
    body.position.y = -0.9;
    dude.add(body);
    G.scene.add(dude);
    this.tumble = {
      t: 0, speed, rolls, dude, body,
      roll: rolls ? 0.55 + rolls * 0.42 : 0.6,
      vx: v.x * 0.75 + away.x * 2.5,
      vz: v.z * 0.75 + away.z * 2.5,
      heading: speed > 0.5 ? Math.atan2(v.x, v.z) : this.yaw,
      turned: -1,
      truck: c,
    };
    this.tumble.total = this.tumble.roll + (rolls ? 1.1 : 0.1);
    this.vy = rolls ? 4 : 2.5;
    G.sfx.whoosh();
    G.sfx.boing();
    G.ui.toast(rolls > 3 ? `You left at ${Math.round(speed * 2.6)} mph. Physics would like a word.` : rolls ? 'Tuck and roll! (You forgot the tuck.)' : 'A graceful little hop. Almost.');
    if (rolls) setTimeout(() => G.ui.radio('Darlene', pick(BAIL_LINES)), 1200);
  }

  tumbleStep(dt) {
    const k = this.tumble;
    const want = { x: k.vx * dt, y: this.vy * dt, z: k.vz * dt };
    this.vy = Math.max(-25, this.vy - 18 * dt);
    this.cc.computeColliderMovement(this.collider, want, undefined, groups(GRP.PLAYER, GRP.STATIC | GRP.ITEM | GRP.VAN | GRP.BOX | GRP.MACH | GRP.NPC));
    const m = this.cc.computedMovement();
    const grounded = this.cc.computedGrounded();
    // ran into something solid at speed
    const meant = Math.hypot(want.x, want.z);
    if (meant > 0.02 && Math.hypot(m.x, m.z) < meant * 0.4) {
      G.sfx.bonk();
      puff(v3(this.pos.x, this.pos.y + 0.8, this.pos.z), 0xffe066, 10, 1.6, 0.7);
      k.vx = k.vz = 0;
    }
    if (grounded) {
      this.vy = -0.5;
      // friction, and hills keep you going
      const drag = Math.exp(-1.5 * dt);
      const sx = slopeAlong(this.pos.x, this.pos.z, 1, 0), sz = slopeAlong(this.pos.x, this.pos.z, 0, 1);
      k.vx = k.vx * drag - (k.t < k.roll ? sx * 9 * dt : 0);
      k.vz = k.vz * drag - (k.t < k.roll ? sz * 9 * dt : 0);
      if (k.t >= k.roll) k.vx = k.vz = 0;
    }
    const t = this.body.translation();
    const next = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z };
    this.body.setNextKinematicTranslation(next);
    this.pos.set(next.x, next.y - 0.91, next.z);
    for (const j of G.game.jobs) {
      const who = j.station.customer;
      if (Math.hypot(k.vx, k.vz) > 2 && who.pos.distanceTo(this.pos) < 1.3) who.bonk();
    }
  }

  // the third-person replay nobody asked for
  tumbleDraw(dt) {
    const k = this.tumble;
    k.t += dt;
    const { dude, body } = k;
    let angle = 0, height = 0.9, squash = 1;
    if (k.rolls && k.t < k.roll) {
      const f = k.t / k.roll;
      angle = (1 - (1 - f) ** 1.7) * k.rolls * Math.PI * 2;
      height = 0.55 + Math.abs(Math.sin(angle)) * 0.35;
      squash = 0.8;
      const half = Math.floor(angle / Math.PI);
      if (half > k.turned) {
        k.turned = half;
        G.sfx.thunk(0.55);
        puff(v3(this.pos.x, this.pos.y + 0.15, this.pos.z), 0xc2a878, 5, 1.4, 0.9);
      }
    } else if (k.rolls) {
      // flat on his back, reconsidering, then up
      const up = clamp((k.t - k.roll - 0.6) / 0.45, 0, 1);
      angle = -Math.PI / 2 * (1 - up);
      height = 0.35 + up * 0.55;
    } else angle = Math.sin(clamp(k.t / k.roll, 0, 1) * Math.PI) * 0.5;
    dude.position.set(this.pos.x, this.pos.y + height, this.pos.z);
    dude.rotation.set(angle, k.heading, 0, 'YXZ');
    body.scale.set(1, squash, 1);
    body.position.y = -0.9 * squash;
    const arms = body.userData.arms;
    arms?.forEach((a, i) => { a.rotation.x = k.t < k.roll ? Math.sin(k.t * 14 + i * 2) * 2.2 : -2.6; });

    const back = 5.5;
    const cx = this.pos.x - Math.sin(k.heading + 0.7) * back, cz = this.pos.z - Math.cos(k.heading + 0.7) * back;
    G.camera.position.set(cx, Math.max(this.pos.y + 2.6, groundY(cx, cz) + 1.2), cz);
    G.camera.lookAt(this.pos.x, this.pos.y + 0.6, this.pos.z);
    if (k.t >= k.total) {
      // get up and watch it go
      const at = k.truck.body.translation();
      this.yaw = Math.atan2(-(at.x - this.pos.x), -(at.z - this.pos.z));
      this.pitch = -0.08;
      this.endTumble();
    }
  }

  endTumble() {
    if (!this.tumble) return;
    G.scene.remove(this.tumble.dude);
    this.tumble = null;
  }

  flop(msg) {
    if (this.flopT > 0 || this.tumble) return;
    this.release();
    this.flopT = 2.4;
    G.sfx.bonk();
    G.sfx.boing();
    if (msg) G.ui.toast(msg);
    if (Math.random() < 0.6) setTimeout(() => G.ui.radio('Darlene', pick(DARLENE.flop)), 900);
  }

  // ---------- fixed step ----------
  fixed(dt) {
    if (this.control) {
      this.control.fixed(dt, true);
      const c = this.control;
      const at = c instanceof Vehicle ? c.body.translation() : c.touch === 'crane' ? c.truck.body.translation() : c.pos;
      this.pos.set(at.x, at.y - (c instanceof Vehicle ? 1 : 0), at.z);
      return;
    }
    if (this.tumble) {
      this.tumbleStep(dt);
      return;
    }
    const input = G.input;
    const a = this.flopT > 0 || G.ui.blocking ? { x: 0, y: 0 } : input.axes();
    const crouch = input.down('crouch');
    const lbs = lbsOf(this.held);
    // no jogging with anything that would break a toe
    const running = lbs < 25 && (input.down('sprint') || Math.hypot(input.stick.x, input.stick.y) > 0.95);
    let speed = crouch ? 2 : running ? 6.6 : 4.2;
    if (lbs) speed *= clamp(1 - lbs / 85, 0.4, 1);
    else if (this.held) speed *= clamp(1.08 - this.held.mass / 55, 0.5, 1);
    if (this.coffee > 0) speed *= 1.45;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    // hills: slower going up, worse with your arms full
    const len = Math.hypot(a.x, a.y);
    if (len > 0.05) {
      const climb = slopeAlong(this.pos.x, this.pos.z, (-sin * a.y + cos * a.x) / len, (-cos * a.y - sin * a.x) / len);
      speed *= clamp(1 - climb * (1 + lbs / 25), 0.45, 1.15);
    }
    const mx = (-sin * a.y + cos * a.x) * speed * dt;
    const mz = (-cos * a.y - sin * a.x) * speed * dt;
    this.vy = Math.max(-25, this.vy - 18 * dt);
    this.cc.computeColliderMovement(this.collider, { x: mx, y: this.vy * dt, z: mz }, undefined, groups(GRP.PLAYER, GRP.STATIC | GRP.ITEM | GRP.VAN | GRP.BOX | GRP.MACH | GRP.NPC));
    const m = this.cc.computedMovement();
    if (this.cc.computedGrounded()) {
      this.vy = -0.5;
      if (input.hit('jump') && !G.ui.blocking && this.flopT <= 0) {
        this.vy = lbs >= 25 ? 2 : 6;
        if (lbs >= 50 && Math.random() < 0.5) this.flop('You jumped with 50 pounds. Your spine filed a claim.');
        input.pressed.delete('jump');
      }
    }
    const t = this.body.translation();
    const next = { x: t.x + m.x, y: t.y + m.y, z: t.z + m.z };
    this.body.setNextKinematicTranslation(next);
    this.pos.set(next.x, next.y - 0.91, next.z);
    this.bob += Math.hypot(m.x, m.z) * 2.4;
    if (this.pos.y < groundY(this.pos.x, this.pos.z) - 4) this.teleport(this.pos.x, this.pos.z);

    // grip: heavy things will not stay in your hands forever
    if (lbs >= 25) {
      this.grip -= dt / (lbs >= 50 ? 12 : 32);
      if (this.grip <= 0) {
        this.grip = 0;
        const name = this.held.label;
        this.release();
        G.sfx.thunk(0.8);
        G.ui.toast(`Your fingers resign. The ${name} hits the ground. Your toes were close.`);
      }
    } else this.grip = Math.min(1, this.grip + dt / 5);

    this.hold(dt);

    // hit by things
    for (const v of G.vehicles) {
      if (Math.abs(v.speed) < 3) continue;
      const l = v.local(this.pos);
      if (Math.abs(l.x) < v.spec.half[0] + 0.45 && Math.abs(l.z) < v.spec.half[2] + 0.5) this.flop(`You were run over by ${v.name}. She didn't even slow down.`);
    }
    for (const it of G.items) {
      if (it.held || G.time - (it.thrownAt ?? -9) < 1.2) continue;
      const p = it.body.translation(), lv = it.body.linvel();
      if (Math.hypot(lv.x, lv.y, lv.z) > 5 && it.mass > 1 && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.7 && p.y > this.pos.y && p.y < this.pos.y + 1.8) this.flop(`A flying ${it.label} took you out.`);
    }
  }

  hold() {
    const it = this.held;
    if (!it) return;
    if (!G.items.has(it)) { this.held = null; return; }
    const f = this.forwardVec();
    const dist = 1.0 + Math.max(...it.half);
    const eye = v3(this.pos.x, this.pos.y + this.eye - 0.15, this.pos.z);
    const target = eye.addScaledVector(f, dist);
    target.y = Math.max(this.pos.y + 0.15, target.y - 0.12 - Math.min(0.4, it.mass * 0.012));
    const p = it.body.translation();
    const d = v3(target.x - p.x, target.y - p.y, target.z - p.z);
    if (d.length() > 2.8) {
      this.release();
      G.ui.toast('It slipped out of your hands.');
      return;
    }
    const k = clamp(17 - it.mass * 0.45, 6, 17);
    d.multiplyScalar(k).clampLength(0, 12);
    it.body.setLinvel({ x: d.x, y: d.y, z: d.z }, true);
    // keep it upright-ish, but floppy
    const q = it.body.rotation();
    const cur = new THREE.Quaternion(q.x, q.y, q.z, q.w);
    const want = new THREE.Quaternion().setFromAxisAngle(v3(0, 1, 0), this.yaw + Math.PI + this.holdYaw);
    const diff = want.multiply(cur.invert());
    if (diff.w < 0) diff.set(-diff.x, -diff.y, -diff.z, -diff.w);
    it.body.setAngvel({ x: diff.x * 14, y: diff.y * 14, z: diff.z * 14 }, true);
  }

  // ---------- what am I looking at ----------
  findTarget() {
    const cam = G.camera.position;
    const dir = v3(0, 0, -1).applyQuaternion(G.camera.quaternion);
    let best = null, bestScore = Infinity;
    const consider = (p, radius, data) => {
      const to = v3(p.x - cam.x, p.y - cam.y, p.z - cam.z);
      const along = to.dot(dir);
      if (along < 0 || along > REACH + radius) return;
      const off = Math.sqrt(Math.max(0, to.lengthSq() - along * along));
      // phones get a fatter finger
      const r = radius * (G.input.touch ? 1.35 : 1);
      if (off > r) return;
      const score = off / r + along * 0.18 + (data.bias ?? 0);
      if (score < bestScore) { bestScore = score; best = data; }
    };
    for (const o of G.interactables) {
      const label = o.label();
      if (label) consider(o.pos(), o.radius, { label, use: o.use });
    }
    if (!this.held && !this.hook) {
      for (const it of G.items) {
        if (it.held) continue;
        const r = Math.max(...it.half) + 0.12;
        consider(it.body.translation(), r, { label: it.wt >= 500 ? `Try to lift ${it.label} (${it.wt} lb)` : `Pick up ${it.label}`, item: it, bias: -0.15 });
      }
    }
    if (this.hook && this.hook.hook === 'carried') {
      for (const a of G.game.anchors) {
        if (a.distanceTo(this.pos) > 5) continue;
        consider(a, 0.9, {
          label: 'Hook the winch here',
          bias: -0.3,
          use: () => {
            const v = this.hook;
            v.hook = 'hooked';
            v.anchor = a.clone();
            this.hook = null;
            G.sfx.ratchet();
            G.ui.toast('Hooked. Hold G (or WINCH) to reel in.');
          },
        });
      }
    }
    return best;
  }

  // ---------- per frame ----------
  update(dt) {
    const input = G.input;
    if (this.coffee > 0) this.coffee -= dt;
    if (this.tumble) {
      this.target = null;
      G.ui.setPrompt(null);
      this.tumbleDraw(dt);
      return;
    }
    const sens = input.touch ? 0.0026 : 0.0022;
    const blocked = G.ui.blocking;
    if (!blocked) {
      if (this.control) {
        this.lookYaw -= input.lookX * sens;
        this.lookPitch = clamp(this.lookPitch - input.lookY * sens, -1.1, 0.9);
        if (this.control instanceof Vehicle) this.lookYaw = clamp(this.lookYaw, -2.6, 2.6);
      } else if (this.flopT <= 0) {
        this.yaw -= input.lookX * sens;
        this.pitch = clamp(this.pitch - input.lookY * sens, -1.45, 1.35);
      }
    }

    if (this.control) {
      const c = this.control;
      if (!blocked) {
        c.controls(input);
      }
      if (this.control) {
        c.camera(G.camera, this.lookYaw, this.lookPitch);
      }
      this.target = null;
      G.ui.setPrompt(null);
    } else {
      this.flopT = Math.max(0, this.flopT - dt);
      // camera
      const crouch = input.down('crouch');
      this.eye += ((crouch ? 1.0 : 1.62) - this.eye) * Math.min(1, dt * 10);
      let eyeH = this.eye, roll = 0, pitch = this.pitch;
      if (this.flopT > 0) {
        const k = Math.min(1, (2.4 - this.flopT) * 4) * Math.min(1, this.flopT * 1.6);
        eyeH -= k * 1.25;
        roll = k * 1.25;
        pitch += k * 0.4;
      }
      const jitter = this.coffee > 0 ? (Math.random() - 0.5) * 0.008 : 0;
      G.camera.position.set(this.pos.x, this.pos.y + eyeH + Math.sin(this.bob) * 0.035, this.pos.z);
      G.camera.rotation.set(pitch + jitter, this.yaw + jitter, roll, 'YXZ');

      this.target = blocked || this.flopT > 0 ? null : this.findTarget();
      if (!blocked && this.flopT <= 0) this.actions(dt);
      this.showPrompt();
      this.swing = Math.max(0, this.swing - dt * 3);
      this.viewmodel.rotation.x = -this.swing * 0.9;
      this.viewmodel.position.y = -0.25 + Math.sin(this.bob) * 0.012 - this.swing * 0.05;
    }

    for (const code of input.codeHits) {
      const m = /^Digit([1-9])$/.exec(code);
      if (m && !blocked && !this.control) this.setTool(TOOLS[+m[1] - 1]?.id);
    }
    if (!blocked && input.hit('tools') && !this.control) G.ui.openTools();
    if (!blocked && input.hit('coffee')) G.game.sipCoffee();
  }

  actions(dt) {
    const input = G.input;
    const t = this.target;
    if (input.hit('use')) {
      this.swing = 1;
      if (this.held) {
        if (t?.use) t.use();
        else this.release();
      } else if (t?.item) this.grab(t.item);
      else t?.use?.();
    }
    if (this.held) {
      if (input.hit('throw')) { this.charging = true; this.charge = 0; }
      if (this.charging) {
        this.charge = Math.min(1, this.charge + dt * 1.4);
        if (!input.down('throw')) this.release(3 + this.charge * 11);
      }
      this.holdYaw += input.scroll * 0.35;
    }
    if (this.tool === 'washer' && !this.held && input.down('use')) this.wash(dt);
    if (input.hit('winch') && this.hook) G.ui.toast('Hook it to a post or tree first, chief.');
  }

  showPrompt() {
    if (this.charging) return G.ui.setPrompt(`Winding up… ${'▮'.repeat(Math.ceil(this.charge * 8))}`);
    if (this.target) {
      const tired = lbsOf(this.held) >= 25 ? `  ·  GRIP ${'▮'.repeat(Math.ceil(this.grip * 6))}` : '';
      return G.ui.setPrompt(this.target.label + tired, true);
    }
    if (this.held) {
      const bars = Math.ceil(this.grip * 6);
      const grip = lbsOf(this.held) >= 25 ? `  ·  GRIP ${'▮'.repeat(bars)}${'▯'.repeat(6 - bars)}` : '';
      return G.ui.setPrompt(`Carrying ${this.held.label}${grip}${G.input.touch ? '' : '  ·  E set down  ·  hold Q to throw'}`);
    }
    if (this.hook) return G.ui.setPrompt('Carrying the winch hook: walk to a post or tree');
    G.ui.setPrompt(null);
  }
}

export { puff };
