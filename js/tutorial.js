// The first job, walked through: a scripted truck scale with one drowned load cell buried in mud.
// coach() looks at how things actually stand and says the next thing to do, so it works after a reload too.
import { G, v3 } from './core.js';
import { makeOrder, CHECKS } from './jobs.js';
import { HQ } from './world.js';

export const TRAINING_SITE = 'grain';

export function trainingOrder() {
  const def = makeOrder(TRAINING_SITE, 'dead_section', 0, 'right');
  return Object.assign(def, {
    training: true, blunder: null, surprise: null, correction: null, mixed: false, flatter: false, cause: 'dead load cell',
    junk: ['boot'], muck: { name: 'mud', color: 0x6b4423, cells: [5] }, advice: 'Truck scale load cell + Pressure washer',
    lie: 'The one end is just shy.',
    truth: 'Water got past a cracked seal and the load cell drowned, quietly, over months. The mud helped hide it.',
    confess: 'We may have been rinsing it. With enthusiasm.',
    faults: [{ part: 'lc_truck', corner: true, mode: 'dead', cell: 5, clue: 'Meters stone dead, but its cable is perfect end to end. The cell is the problem.' }],
  });
}

export const TRAINING_INTRO = 'First day, so I am walking you through it, hon. The yellow card says what to do next and the red arrow says where. Done this before? Pause menu, skip training.';
export const TRAINING_DONE = 'Look at that. A whole job and nobody is bleeding. That was the easy one. Here is the rest of your day, and from now on I write things down however I please.';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const BLOCKS = 3;

export function coach(job) {
  const st = job.station, P = G.player, C = P.control, held = P.held;
  const [fork, cart] = G.machines, truck = G.vehicles[1];
  const touch = G.input.touch;
  const key = (desk, phone) => (touch ? phone : desk);
  const E = key('E', 'USE'), tools = key('T', 'TOOLS'), orders = key('TAB', '📋');
  const t = truck.body.translation(), truckAt = v3(t.x, t.y, t.z);
  const rear = () => truck.point(...truck.spec.rear);
  const hoistPanel = () => truck.point(...truck.spec.cranePanel);
  const locks = () => truck.point(-1.55, 0, -1.6);
  const cab = () => truck.point(...truck.spec.door);
  const say = (text, target) => ({ text, target });
  const have = (id) => truck.cargo.includes(id) || held?.partId === id || [...G.items].some((it) => it.partId === id);
  const inBed = truck.weights().filter((k) => k === 'w5000').length;
  const onCart = cart.cargo.filter((k) => k === 'w5000').length;
  const blocks = inBed + onCart;
  const hoisting = C?.touch === 'crane';
  const dirty = st.dirty;
  const needCell = st.parts.some((p) => !p.done);
  const nearestBlock = () => {
    let best = null, far = Infinity;
    for (const it of G.items) {
      if (it.key !== 'w5000' || it.held) continue;
      const d = flat(it.body.translation(), truckAt);
      if (d < far) { far = d; best = it; }
    }
    return best ? v3().copy(best.body.translation()) : v3(HQ.x + 16, 0, HQ.z);
  };

  // ---- loading up at the shop ----
  if (flat(truckAt, st.site.spot) > 45) {
    if (!P.hasBag) return say(`Grab your toolbag off the workbench in the shop (${E}).`, v3(HQ.x + 1.6, 1.2, HQ.z - 3.5));
    const shelf = v3(HQ.x - 3.6, 1.3, HQ.z - 3.4);
    if (needCell && !have('lc_truck')) return say(`At the parts shelf (${E}), put 1 Truck scale load cell in Big Tammy.`, shelf);
    if (dirty && !truck.cargo.includes('washer')) return say(`Back at the parts shelf, put the Pressure washer in Big Tammy too.`, shelf);
    if (blocks < BLOCKS) {
      const n = `(${blocks}/${BLOCKS} aboard)`;
      if (hoisting) {
        return C.item
          ? say(`Drive the trolley over the back of the truck, lower (${key('C', '▼')}), then set it down (${key('E', 'DROP')}). ${n}`, truck.point(0, 1.2, -1.5))
          : say(`Run the trolley over a 5,000 lb block (${key('WASD', 'stick')}) and grab it (${key('E', 'GRAB')}). ${n}`, nearestBlock());
      }
      return say(`Load 3 × 5,000 lb blocks: run the trolley hoist from the panel at the back of Big Tammy (${E}). ${n}`, hoistPanel());
    }
    if (hoisting) return say(`All 3 aboard. Put the hoist away (${key('Q', 'DONE')}).`, truck.point(0, 1.2, -1.5));
    if (!truck.strapped) return say(`Latch the load locks, passenger side of the box (${E}), or your blocks leave without you.`, locks());
    if (C !== truck) return say(`Climb into Big Tammy at the cab door (${E}).`, cab());
    if (!truck.on) return say(`Start her up (${key('R', 'KEY')}). She may need a couple of tries.`, st.site.spot);
    if (truck.handbrake) return say(`Drop the parking brake (${key('SPACE', 'PARK BRAKE')}).`, st.site.spot);
    return say(`Follow the red arrow to ${st.job.title}. Heavy truck: brake early.`, st.site.spot);
  }

  // ---- on site ----
  if (C === truck) return say(`Park beside the scale, not on it. Set the parking brake (${key('SPACE', 'PARK BRAKE')}) and get out (${key('E', 'GET OUT')}).`, st.site.spot);
  const spec = st.spec, fault = st.fault;
  const readout = () => st.world(...spec.readout.pos);
  const customer = () => st.customer.pos;
  const wrong = (tool) => P.tool !== tool;
  switch (st.step) {
    case 'talk': return say(`Talk to ${st.who.name} before you touch anything (${E}).`, customer());
    case 'clear': {
      const boot = st.junkItems.find((it) => G.items.has(it));
      return say(`Get the boot off the scale: pick it up (${E}) and throw it clear (${key('Q', 'hold THROW')}).`, boot ? v3().copy(boot.body.translation()) : st.site.spot);
    }
    case 'diagnose': {
      if (!st.notes.has(CHECKS.load_cell[0])) {
        return wrong('meter') ? say(`Test before you blame. Take out the multimeter (${tools}).`, st.testPos('load_cell')) : say(`At the marked load cell, press ${E}: meter the load cells.`, st.testPos('load_cell'));
      }
      if (!st.notes.has(CHECKS.buildup[0])) {
        return wrong('hands') ? say(`One cell reads dead. Now look for gunk: bare hands (${key('1', 'TOOLS')}).`, st.testPos('buildup')) : say(`Inspect the load cell pockets (${E}).`, st.testPos('buildup'));
      }
      return say(`Write it up at the indicator (${E}): tick Bad load cell AND Gunk packed around the load cells.`, readout());
    }
    case 'muck': {
      const muck = st.muck.find((m) => m.hp > 0);
      const where = muck ? muck.mesh.getWorldPosition(v3()) : st.site.spot;
      if (st.missing().includes('washer')) return say(`No washer here. Open work orders (${orders}) and call Darlene to send it.`, st.site.spot);
      if (wrong('washer')) return say(`Clean before you repair. Big Tammy's back doors: Unload, then "Grab the wand".`, rear());
      return say(`Aim at the mud and hold ${E} until it is gone. The hose reaches about 24 m from the truck.`, where);
    }
    case 'corners': return wrong('meter')
      ? say(`Take the multimeter out again (${tools}), then open the J-box.`, st.world(...spec.comps.jbox))
      : say(`Open the J-box (${E}) and condemn the one cell reading 0.00 mV.`, st.world(...spec.comps.jbox));
    case 'pull': return wrong('wrench')
      ? say(`Take out the wrench (${tools}).`, st.compPos(fault))
      : say(`Pull the dead load cell (${E}).`, st.compPos(fault));
    case 'fit': {
      if (held?.partId === 'lc_truck') return say(`Set the new load cell where the old one was (${E}).`, st.compPos(fault));
      if (st.missing().includes('lc_truck')) return say(`No load cell here. Open work orders (${orders}) and call Darlene to send one.`, st.site.spot);
      const loose = [...G.items].find((it) => it.partId === 'lc_truck');
      return loose
        ? say(`Pick up the new load cell (${E}) and carry it to the empty spot.`, v3().copy(loose.body.translation()))
        : say(`Get the new load cell: Big Tammy's back doors, Unload, then Take.`, rear());
    }
    case 'wire': return say(`Terminate it with the Tweeker (${key('key 2', 'TOOLS')}): tap a wire, then its terminal.`, st.compPos(fault));
    case 'cal': {
      const onDeck = !cart.stowed && st.onDeck(cart.pos, 0.4);
      const left = st.secOk.indexOf(false) + 1;
      if (!st.zeroOk) {
        return onDeck && !cart.lifted
          ? say('Zero needs an empty deck. Drive the cart off the scale first.', cart.pos)
          : say(`Calibrate. At the indicator (${E}), press ZERO with the deck empty.`, readout());
      }
      if (left === 0) return say(`Every section reads true. Open calibration (${E}) and SEAL IT.`, readout());
      if (cart.stowed) {
        if (hoisting) return say(`Bring the trolley over the weight cart and hook it (${key('E', 'GRAB')}).`, truck.point(0, 1.2, -1.6));
        return say(`Now the test weights. Run the hoist (panel at the back) and set the cart down behind the truck.`, hoistPanel());
      }
      if (cart.lifted) return say(`Run the cart out past the bumper, lower it (${key('C', '▼')}), then set it down (${key('E', 'DROP')}).`, truck.point(0, 0, -6));
      if (onCart < BLOCKS) {
        const n = `(${onCart}/${BLOCKS} on the cart)`;
        if (inBed > 0 && truck.strapped && !(hoisting && C.item)) {
          return say(`Unlatch the load locks, passenger side of the box (${hoisting ? `${key('Q', 'DONE')}, then ${E}` : E}). ${n}`, locks());
        }
        if (hoisting) {
          return C.item
            ? say(`Set the block on the cart: trolley over it, lower, ${key('E', 'DROP')}. ${n}`, cart.pos)
            : say(`Grab a block out of the truck (${key('E', 'GRAB')}). ${n}`, truck.point(0, 1.2, 0));
        }
        if (inBed === 0) return say(`Not enough blocks here. Go back to the shop and load ${BLOCKS - onCart} more. ${n}`, v3(HQ.x + 16, 0, HQ.z));
        return say(`Run the hoist and put the blocks on the cart. ${n}`, hoistPanel());
      }
      if (hoisting) return say(`Cart is loaded. Put the hoist away (${key('Q', 'DONE')}).`, cart.pos);
      if (C === cart) {
        const c = st.calState();
        if (!c.onIt) return say(`Drive up the ramp and get the whole cart onto section ${left}.`, st.world(0, spec.topY, -spec.hz + (left - 0.5) * spec.len));
        return say(`Press ${key('E', 'CAL SCALE')} and trim until it reads 20,000. ${st.secOk.filter(Boolean).length}/${spec.sections} sections done.`, cart.pos);
      }
      return say(`Grab the cart remote (${E} at the cart, then "Drive the cart") and run it across every section.`, cart.pos);
    }
    case 'sticker': return say(`Slap the certification sticker on at the indicator (${E}).`, readout());
    case 'sign': return say(`Get ${st.who.name} to sign (${E}). That is how we get paid.`, customer());
    default: return say(st.objective(), st.site.spot);
  }
}
