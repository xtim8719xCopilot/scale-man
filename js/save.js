// Mid-day save: everything that has moved, broken or been fixed since clock-in.
import { G, itemState, itemFrom, removeItem, v3 } from './core.js';
import * as M from './models.js';
import { Vehicle } from './vehicles.js';
import { Station } from './station.js';
import { groundY } from './terrain.js';

const at = (p) => ({ x: p.x, y: p.y, z: p.z });

export function snapshot(game) {
  const P = G.player, c = P.control, [fork, cart] = G.machines;
  const hoist = c?.touch === 'crane' ? c : null;
  const stand = c ? P.besides(c) : null;
  const vehicles = G.vehicles.map((v) => {
    const p = v.body.translation(), q = v.body.rotation();
    return {
      p: at(p), q: { x: q.x, y: q.y, z: q.z, w: q.w }, cargo: v.cargo.filter((k) => k !== 'cart'),
      strapped: v.strapped, gear: v.gear, lights: v.headlights,
    };
  });
  // whatever is swinging over the box when the lights go out is counted as loaded
  let swung = null;
  if (hoist?.item?.key && hoist.overBed(v3().copy(hoist.item.body.translation()))) {
    swung = hoist.item;
    vehicles[G.vehicles.indexOf(hoist.truck)].cargo.push(swung.key);
  }
  const owned = new Set(game.jobs.flatMap((j) => j.station.loose));
  const items = [...G.items].filter((it) => it !== swung && !owned.has(it)).map(itemState).filter(Boolean);
  const loot = game.raccoon?.loot;
  if (loot?.recipe) items.push({ r: loot.recipe, p: [game.raccoon.pos.x, groundY(game.raccoon.pos.x, game.raccoon.pos.z) + 0.8, game.raccoon.pos.z], q: [0, 0, 0, 1] });
  const stowed = cart.stowed ? G.vehicles.indexOf(cart.stowed) : cart.lifted && hoist?.overBed(cart.pos) ? G.vehicles.indexOf(hoist.truck) : -1;
  const machine = (m) => ({ ...at(m.pos), yaw: m.yaw });
  return {
    v: 1,
    clock: game.clock, earned: game.earned, lines: game.lines, starList: game.starList, coffeeLeft: game.coffeeLeft,
    lateSaid: game.lateSaid, plan: game.plan, dayStartMoney: game.dayStartMoney, selected: game.selected?.id ?? null,
    leftWarned: [...game.leftWarned],
    inspections: game.pendingInspections.map((p) => ({ ...p, t: p.t - G.time })),
    jobs: game.jobs.map((j) => ({ id: j.id, urgent: j.urgent, bonus: j.bonus, order: j.station.job, state: j.station.saveState() })),
    items, vehicles,
    fork: machine(fork),
    cart: { ...machine(cart), cargo: cart.cargo, stowed },
    player: {
      x: stand ? stand.spot.x : P.pos.x, y: stand ? null : P.pos.y, z: stand ? stand.spot.z : P.pos.z,
      yaw: stand ? stand.yaw : P.yaw, pitch: P.pitch, bag: P.hasBag, tool: P.tool, coffee: P.coffee,
    },
  };
}

// expects a freshly started, empty day
export function restore(game, s) {
  if (s.v !== 1) throw new Error('unknown save');
  for (const it of [...G.items]) removeItem(it);
  Object.assign(game, {
    clock: s.clock, earned: s.earned, lines: s.lines, starList: s.starList, coffeeLeft: s.coffeeLeft,
    lateSaid: s.lateSaid, plan: s.plan, dayStartMoney: s.dayStartMoney, leftWarned: new Set(s.leftWarned),
    pendingInspections: s.inspections.map((p) => ({ ...p, t: G.time + p.t })),
  });
  for (const j of s.jobs) {
    const station = new Station(j.order, game.world.sites[j.id], game);
    game.jobs.push({ id: j.id, urgent: j.urgent, bonus: j.bonus, done: j.state.done, station });
    station.restoreState(j.state);
  }
  game.selected = game.jobs.find((j) => j.id === s.selected) ?? game.jobs.find((j) => !j.done) ?? null;
  for (const item of s.items) itemFrom(item, M.remake(item.r));

  const [fork, cart] = G.machines;
  if (cart.stowed) cart.detach();
  s.vehicles.forEach((saved, i) => {
    const v = G.vehicles[i];
    v.body.setTranslation(saved.p, true);
    v.body.setRotation(saved.q, true);
    v.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    // parked properly, whatever you were doing at the time
    Object.assign(v, { cargo: [...saved.cargo], strapped: saved.strapped, gear: saved.gear, headlights: saved.lights, handbrake: true, on: false });
    v.paintBed();
    if (v instanceof Vehicle) v.applyLoad();
  });
  const put = (m, p) => m.place(p.x, p.z, p.yaw, p.y - groundY(p.x, p.z) - m.lift);
  put(fork, s.fork);
  cart.cargo = [...s.cart.cargo];
  cart.paintDeck();
  if (s.cart.stowed >= 0) cart.stow(G.vehicles[s.cart.stowed], true);
  else put(cart, s.cart);

  const P = G.player, p = s.player;
  P.teleport(p.x, p.z, p.yaw);
  if (p.y !== null) {
    P.pos.y = p.y;
    P.body.setTranslation({ x: p.x, y: p.y + 0.91, z: p.z }, true);
    P.body.setNextKinematicTranslation({ x: p.x, y: p.y + 0.91, z: p.z });
  }
  P.pitch = p.pitch;
  P.hasBag = p.bag;
  game.bag.visible = !p.bag;
  P.coffee = p.coffee;
  if (p.tool !== 'hands') P.setTool(p.tool);
}
