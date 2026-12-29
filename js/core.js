// Shared game state, physics helpers, loose items and things you can press E on.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export { RAPIER };

export const G = {
  scene: null, camera: null, renderer: null, world: null,
  input: null, sfx: null, ui: null, player: null, van: null, game: null,
  items: new Set(),
  vehicles: [],
  machines: [], // forklift and weight cart
  interactables: new Set(),
  npcs: [],
  updaters: new Set(), // { update(dt), fixed(dt) }
  time: 0,
};

// MACH is the forklift and cart, BOX is Big Tammy (kept apart so her own hoist and forklift loads can get inside)
export const GRP = { STATIC: 1, ITEM: 2, PLAYER: 4, VAN: 8, NPC: 16, MACH: 32, BOX: 64 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
export const ALL = 0xffff;

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const yawQuat = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

export function addStaticBox(x, y, z, hx, hy, hz, yaw = 0) {
  const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
    .setTranslation(x, y, z)
    .setRotation(yawQuat(yaw))
    .setCollisionGroups(groups(GRP.STATIC, ALL));
  return G.world.createCollider(desc);
}

export function spawnItem(def, pos, extra = {}) {
  const body = G.world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation(yawQuat(extra.yaw ?? 0))
      .setLinearDamping(0.15)
      .setAngularDamping(0.6)
      .setCcdEnabled(true),
  );
  const [hx, hy, hz] = def.half;
  const collider = G.world.createCollider(
    RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setMass(def.mass)
      .setFriction(0.9)
      .setRestitution(0.15)
      .setCollisionGroups(groups(GRP.ITEM, ALL)),
    body,
  );
  const it = { ...def, ...extra, body, collider, held: false, lastSpeed: 0 };
  it.mesh.position.set(pos.x, pos.y, pos.z);
  G.scene.add(it.mesh);
  G.items.add(it);
  return it;
}

export function removeItem(it) {
  if (!G.items.has(it)) return;
  if (G.player?.held === it) G.player.held = null;
  G.items.delete(it);
  G.scene.remove(it.mesh);
  G.world.removeRigidBody(it.body);
}

const cm = (v) => Math.round(v * 1000) / 1000;

// where a loose item is, in a form that survives a reload
export function itemState(it) {
  if (!it.recipe) return null;
  const p = it.body.translation(), q = it.body.rotation();
  return { r: it.recipe, p: [cm(p.x), cm(p.y), cm(p.z)], q: [cm(q.x), cm(q.y), cm(q.z), cm(q.w)] };
}

export function itemFrom(state, def, extra) {
  const [x, y, z] = state.p, [qx, qy, qz, qw] = state.q;
  const it = spawnItem(def, { x, y, z }, extra);
  it.body.setRotation({ x: qx, y: qy, z: qz, w: qw }, true);
  return it;
}

export function addInteractable(o) {
  G.interactables.add(o);
  return o;
}

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export function syncItems(dt) {
  for (const it of G.items) {
    const p = it.body.translation();
    const q = it.body.rotation();
    it.mesh.position.set(p.x, p.y, p.z);
    it.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    if (it.mesh.userData.blades) it.mesh.userData.blades.rotation.z += dt * 14;
  }
}

// cartoon puffs: smoke, mud, sparks
const puffGeo = new THREE.SphereGeometry(0.12, 8, 6);
const puffs = [];
export function puff(pos, color = 0xffffff, n = 6, spread = 1.5, size = 1) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(puffGeo, new THREE.MeshBasicMaterial({ color, transparent: true }));
    m.position.copy(pos);
    m.scale.setScalar(size * rand(0.5, 1.3));
    G.scene.add(m);
    puffs.push({ m, v: v3(rand(-spread, spread), rand(0.4, spread + 0.8), rand(-spread, spread)), life: rand(0.5, 1) });
  }
}
export function updatePuffs(dt) {
  for (let i = puffs.length - 1; i >= 0; i--) {
    const p = puffs[i];
    p.life -= dt;
    p.m.position.addScaledVector(p.v, dt);
    p.v.multiplyScalar(1 - 2 * dt);
    p.m.scale.multiplyScalar(1 + dt * 0.8);
    p.m.material.opacity = clamp(p.life * 1.6, 0, 1);
    if (p.life <= 0) {
      G.scene.remove(p.m);
      p.m.material.dispose();
      puffs.splice(i, 1);
    }
  }
}

// Carried things stop bumping into whoever is carrying them.
export function setHeld(it, held, byPlayer = false, hits = GRP.STATIC) {
  it.held = held;
  const filter = !held ? ALL : byPlayer ? ALL & ~GRP.PLAYER : hits;
  it.collider.setCollisionGroups(groups(GRP.ITEM, filter));
  it.body.setGravityScale(held ? 0 : 1, true);
  if (!held) it.body.wakeUp();
}
