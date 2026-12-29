// Customers, the cow, and the raccoon.
import * as THREE from 'three';
import { G, RAPIER, GRP, ALL, groups, spawnItem, removeItem, addInteractable, v3, rand, pick, puff, yawQuat } from './core.js';
import { person, cow as cowModel, raccoon as raccoonModel } from './models.js';
import { groundY, HALF } from './terrain.js';

const itemSpeed = (it) => {
  const v = it.body.linvel();
  return Math.hypot(v.x, v.y, v.z);
};

export class Customer {
  constructor(def, pos, yaw) {
    this.def = def;
    this.model = person(def.look);
    this.model.position.copy(pos);
    this.model.rotation.y = yaw;
    G.scene.add(this.model);
    this.body = G.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(pos.x, pos.y + 0.95, pos.z));
    G.world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.38).setCollisionGroups(groups(GRP.NPC, ALL)), this.body);
    this.pos = pos.clone();
    this.homeYaw = yaw;
    this.fallT = 0;
    this.talkT = 0;
    this.t = rand(0, 9);
    this.onBonk = null;
  }

  talk() { this.talkT = 2.2; }

  bonk() {
    if (this.fallT > 0) return;
    this.fallT = 3.2;
    G.sfx.bonk();
    puff(v3(this.pos.x, this.pos.y + 2.2, this.pos.z), 0xffe066, 8, 1.5, 0.7);
    this.onBonk?.();
  }

  update(dt) {
    this.t += dt;
    const u = this.model.userData;
    for (const it of G.items) {
      if (it.held || it.type === 'cat') continue;
      const p = it.body.translation();
      if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.85 && p.y < this.pos.y + 2.3 && itemSpeed(it) > 3.2) this.bonk();
    }
    for (const van of G.vehicles) {
      const vp = van.body.translation();
      if (Math.hypot(vp.x - this.pos.x, vp.z - this.pos.z) < 2.4 && Math.abs(van.speed) > 3) this.bonk();
    }

    if (this.fallT > 0) {
      this.fallT -= dt;
      const down = this.fallT > 0.6 ? 1 : Math.max(0, this.fallT / 0.6);
      this.model.rotation.x = -Math.PI / 2 * Math.min(1, (3.2 - this.fallT) * 5) * down;
      return;
    }
    this.model.rotation.x = 0;
    const pp = G.player.pos;
    const dx = pp.x - this.pos.x, dz = pp.z - this.pos.z;
    if (Math.hypot(dx, dz) < 7) {
      let d = Math.atan2(dx, dz) - this.model.rotation.y;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.model.rotation.y += d * Math.min(1, dt * 5);
    }
    u.body.position.y = Math.abs(Math.sin(this.t * 2.2)) * 0.03;
    this.talkT = Math.max(0, this.talkT - dt);
    u.mouth.scale.y = this.talkT > 0 ? 1 + Math.abs(Math.sin(this.t * 18)) * 3 : 1;
    u.arms[0].rotation.x = this.talkT > 0 ? Math.sin(this.t * 7) * 0.9 - 0.6 : Math.sin(this.t * 1.7) * 0.08;
    u.arms[1].rotation.x = this.talkT > 0 ? Math.cos(this.t * 6) * 0.7 - 0.5 : -Math.sin(this.t * 1.7) * 0.08;
  }

  dispose() {
    G.scene.remove(this.model);
    G.world.removeRigidBody(this.body);
  }
}

export class Cow {
  constructor(pos, yaw) {
    this.model = cowModel();
    this.pos = pos.clone();
    this.yaw = yaw;
    this.model.position.copy(pos);
    this.model.rotation.y = yaw;
    G.scene.add(this.model);
    this.body = G.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y + 1.1, pos.z));
    G.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.55, 0.55, 0.95).setCollisionGroups(groups(GRP.NPC, GRP.PLAYER | GRP.ITEM | GRP.VAN | GRP.BOX | GRP.MACH)),
      this.body,
    );
    this.weight = 1420;
    this.mooT = rand(3, 7);
    this.t = 0;
    this.hay = null;
    this.munching = false;
    this.inter = addInteractable({
      radius: 1.2,
      pos: () => v3(this.pos.x, this.pos.y + 1.2, this.pos.z),
      label: () => (G.player.held ? null : this.munching ? 'Pet the cow' : 'Politely ask the cow to move'),
      use: () => {
        G.sfx.moo();
        if (this.munching) G.ui.toast('She allows it.');
        else {
          G.ui.toast(pick(['Duchess considers your request. Denied.', 'You push. Duchess does not notice.', 'She looks at you like you are the one blocking a scale.']));
          if (Math.random() < 0.4) G.player.flop('Duchess hip-checked you into next week.');
        }
      },
    });
  }

  update(dt) {
    this.t += dt;
    this.mooT -= dt;
    const near = this.pos.distanceTo(G.player.pos) < 14;
    if (this.mooT <= 0) {
      this.mooT = rand(6, 13);
      if (near) G.sfx.moo();
    }
    const u = this.model.userData;
    if (this.hay && G.items.has(this.hay) && !this.hay.held) {
      const h = this.hay.body.translation();
      const dx = h.x - this.pos.x, dz = h.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      const want = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.yaw += diff * Math.min(1, dt * 2);
      if (d > 1.7) {
        this.pos.x += (dx / d) * dt * 1.1;
        this.pos.z += (dz / d) * dt * 1.1;
        u.body.position.y = Math.abs(Math.sin(this.t * 6)) * 0.07;
        u.head.rotation.x = 0;
        this.munching = false;
      } else {
        this.munching = true;
        u.head.rotation.x = 0.6 + Math.sin(this.t * 7) * 0.12;
      }
    } else {
      this.munching = false;
      u.body.position.y = 0;
      u.head.rotation.x = Math.sin(this.t) * 0.1;
    }
    this.model.position.copy(this.pos);
    this.model.rotation.y = this.yaw;
    this.body.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + 1.1, z: this.pos.z });
    this.body.setNextKinematicRotation(yawQuat(this.yaw));
  }

  dispose() {
    G.scene.remove(this.model);
    G.world.removeRigidBody(this.body);
    G.interactables.delete(this.inter);
  }
}

// Sneaks in, swipes a tool, runs. Chase it, shoo it, or hit it with something.
export class Raccoon {
  constructor(target) {
    this.target = target;
    this.model = raccoonModel();
    const p = target.body.translation();
    const a = rand(0, Math.PI * 2);
    this.pos = v3(p.x + Math.cos(a) * 14, 0, p.z + Math.sin(a) * 14);
    this.model.position.copy(this.pos);
    this.model.scale.setScalar(1.25);
    G.scene.add(this.model);
    this.state = 'sneak';
    this.t = 0;
    this.dir = v3(1, 0, 0);
    this.loot = null;
    this.dead = false;
    this.inter = addInteractable({
      radius: 1.0,
      pos: () => v3(this.pos.x, 0.5, this.pos.z),
      label: () => (this.state !== 'flee' && this.state !== 'sneak' ? null : 'SHOO the raccoon'),
      use: () => this.shoo(),
    });
  }

  shoo() {
    if (this.state === 'gone') return;
    G.sfx.chitter();
    this.drop();
    this.state = 'gone';
    this.t = 0;
    G.ui.toast(pick(['The raccoon flips you off with a tiny hand.', 'The raccoon leaves, but it will remember your face.', 'You win this round. The raccoon has a lawyer.']));
  }

  drop() {
    if (!this.loot) return;
    const def = this.loot;
    this.loot = null;
    G.scene.remove(def.mesh);
    spawnItem(def, v3(this.pos.x, groundY(this.pos.x, this.pos.z) + 0.8, this.pos.z), {});
  }

  update(dt) {
    this.t += dt;
    for (const it of G.items) {
      const p = it.body.translation();
      if (!it.held && itemSpeed(it) > 2.5 && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 0.7 && p.y < this.pos.y + 1) this.shoo();
    }
    let goal = null, speed = 0;
    if (this.state === 'sneak') {
      if (!G.items.has(this.target) || this.target.held) {
        this.state = 'gone';
        this.t = 0;
      } else {
        const p = this.target.body.translation();
        goal = v3(p.x, this.pos.y, p.z);
        speed = 3;
        if (this.pos.distanceTo(goal) < 0.6) {
          // strip the physics, keep the goods
          const { body, collider, held, lastSpeed, ...def } = this.target;
          removeItem(this.target);
          G.scene.add(def.mesh);
          this.loot = def;
          this.state = 'flee';
          this.t = 0;
          G.sfx.chitter();
          G.ui.radio('Darlene', `Is that a RACCOON with your ${def.label}? Get him!`);
        }
      }
    } else if (this.state === 'flee') {
      const away = this.pos.clone().sub(G.player.pos).setY(0).normalize();
      away.applyAxisAngle(v3(0, 1, 0), Math.sin(this.t * 2.5) * 1.1);
      this.dir.lerp(away, Math.min(1, dt * 4)).normalize();
      goal = this.pos.clone().addScaledVector(this.dir, 3);
      speed = this.pos.distanceTo(G.player.pos) < 8 ? 4.6 : 1.2;
      if (this.t > 20) {
        this.drop();
        this.state = 'gone';
        this.t = 0;
      }
    } else {
      goal = this.pos.clone().addScaledVector(this.dir, 5);
      speed = 6;
      if (this.t > 3) this.dispose();
    }
    if (goal) {
      const d = goal.sub(this.pos).setY(0);
      if (d.lengthSq() > 0.01) {
        d.normalize();
        this.dir.copy(d);
        this.pos.addScaledVector(d, speed * dt);
        this.model.rotation.y = Math.atan2(d.x, d.z);
      }
    }
    const edge = HALF - 20;
    this.pos.x = Math.max(-edge, Math.min(edge, this.pos.x));
    this.pos.z = Math.max(-edge, Math.min(edge, this.pos.z));
    this.pos.y = groundY(this.pos.x, this.pos.z);
    this.model.position.set(this.pos.x, this.pos.y + Math.abs(Math.sin(this.t * 11)) * 0.12, this.pos.z);
    if (this.loot) {
      this.loot.mesh.position.set(this.pos.x, this.pos.y + 0.95, this.pos.z);
      this.loot.mesh.rotation.set(Math.sin(this.t * 9) * 0.2, this.model.rotation.y, 0);
    }
  }

  dispose() {
    if (this.dead) return;
    this.drop();
    this.dead = true;
    G.scene.remove(this.model);
    G.interactables.delete(this.inter);
  }
}

export { THREE };
