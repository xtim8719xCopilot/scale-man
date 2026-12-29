// What actually goes wrong with scales. A ticket names a symptom; the cause behind it is rolled fresh every time.
// Based on the usual real-world offenders: water in cells, cables and J-boxes, chewed or clipped cables,
// packed mud and fines, rocks wedged under the deck, check rods cranked tight, surges and shock loads.

const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const chance = (p) => Math.random() < p;

// do not tell the same story twice in a row
const recent = [];
export function pickFresh(list) {
  const fresh = list.filter((x) => !recent.includes(x));
  const got = pickOne(fresh.length ? fresh : list);
  recent.push(got);
  if (recent.length > 5) recent.shift();
  return got;
}

export const cellName = (i, truck) => (truck ? `row ${Math.floor(i / 2) + 1} ${i % 2 ? 'right' : 'left'}` : ['back left', 'back right', 'front left', 'front right'][i]);

// what each customer's scale gets buried in
const MUCK = {
  quarry: [['rock fines paste', 0x8d8475], ['packed gravel', 0xa3a8ad]],
  grain: [['fermented corn mash', 0xd9a441], ['mud', 0x6b4423]],
  mine: [['coal sludge', 0x1c1c1f], ['packed coal fines', 0x33333a]],
  deli: [['a cheese-based sediment', 0xf2c14e]],
  vet: [['a felted mat of dog hair', 0x8b6b4a]],
  gym: [['congealed protein powder', 0xc4a1e0]],
  post: [['a drift of packing peanuts', 0xf1efe4]],
  farm: [['"mud" (it is not mud)', 0x5c4a1e]],
};

export function makeMuck(site, cells, first) {
  const [name, color] = pickOne(MUCK[site]);
  const set = new Set(first === undefined ? [] : [first]);
  const want = first === undefined ? 2 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 2);
  while (set.size < Math.min(want, cells)) set.add(Math.floor(Math.random() * cells));
  return { name, color, cells: [...set] };
}

// `clean` is the chance the failed part is buried and has to be washed out first
const CAUSES = {
  cell_dead: {
    part: 'load_cell', mode: 'dead', clean: 0.55, name: 'dead load cell',
    clues: [
      'Meters stone dead, but its cable is perfect end to end. The cell is the problem.',
      'The cell housing is split and weeping rust, as if it has feelings.',
      'No signal at all, and the cell has a tide line on it. It has been swimming.',
    ],
    stories: [
      ['Water got past a cracked seal and the load cell drowned. Quietly, over months.', 'We may have been rinsing it. With enthusiasm.'],
      ['A loader dropped a full bucket on one end of the deck. The cell did not survive the conversation.', 'He was aiming for a truck. The truck was elsewhere.'],
      ['A surge came down the line and cooked the strain gauges.', 'We did weld a tailgate nearby. Nearby as in on it.'],
    ],
  },
  cell_wrong: {
    part: 'load_cell', mode: 'wrong', clean: 0.55, name: 'damaged load cell',
    clues: [
      'Signal is way out of family with the others. Its cable is fine.',
      'The cell is leaning like it has had a long week. The reading leans with it.',
      'It returns to a different number every time. A load cell should not have moods.',
    ],
    stories: [
      ['Drivers have been slamming their brakes on the deck for years. The cell got shock-loaded and never recovered its shape.', 'They like to stop on the number. With authority.'],
      ['Moisture got inside the cell. It now weighs according to humidity and mood.', 'It reads great in August.'],
      ['Somebody drove a track hoe across a scale rated for road trucks.', 'It was only the once. Each way.'],
    ],
  },
  cable_cut: {
    part: 'cable', mode: 'dead', clean: 0.4, name: 'broken load cell cable',
    clues: [
      'Chewed clean through. Something with whiskers had a very good week.',
      'Sliced flat where the loader bucket clipped it. Twice. Once on the way back.',
      'The conduit is peeled open like a banana and the conductors are parted. A plow was involved.',
      'Cut in a perfectly straight line. Rats do not own string trimmers.',
    ],
    stories: [
      ['Rats. Actual rats. For once in history it really was rats.', 'Nobody is more surprised than me.'],
      ['Somebody drove equipment through the cable run and did not mention it.', 'I mentioned it. To myself. Quietly.'],
      ['Weed whacker. The cable never stood a chance.', 'The weeds were disrespecting me. The cable was in with a bad crowd.'],
    ],
  },
  cable_wet: {
    part: 'cable', mode: 'wrong', clean: 0.4, name: 'water-logged cable',
    clues: [
      'The jacket is nicked and there is green crust inside. The signal wanders when you wiggle it.',
      'Squeeze the cable and water comes out. Cables are not supposed to have juice.',
      'It was zip-tied tight to the deck, and every truck has been stretching it since.',
    ],
    stories: [
      ['A nick in the jacket has been wicking water up the cable like a paper towel.', 'The nick was already there when I nicked it.'],
      ['The cable was strapped to a deck that moves. The cable objected, slowly.', 'It looked very tidy.'],
    ],
  },
  jbox_wet: {
    part: 'jbox', mode: 'wet', name: 'water in the J-box',
    clues: [
      'You open the J-box and a cup of water and one extremely relaxed frog come out.',
      'Condensation all over the board. The desiccant pack expired during a previous administration.',
    ],
    stories: [
      ['They pressure washed straight into the J-box with the lid off.', 'The lid was in the way of the washing.'],
      ['The lid seal is a memory and the box has been breathing fog all winter.', 'We thought the green stuff was supposed to be in there.'],
    ],
  },
  jbox_dead: {
    part: 'jbox', name: 'butchered J-box',
    clues: ['Three wires on the floor of the J-box, one twisted together with a bread tie.'],
    stories: [['"Cousin Ricky" tidied the wiring. Ricky is not a scale technician. Ricky sells hot tubs.', 'Ricky said he watched a video. It was about pools.']],
  },
  home_cable: {
    part: 'cable', mode: 'dead', home: true, name: 'cut home-run cable',
    clues: ['The home-run cable to the indicator is sliced clean. A post hole has appeared right on top of it.'],
    stories: [['Somebody set a new fence post straight through the home-run cable.', 'It was a really good spot for a post.']],
  },
  indicator: {
    part: 'indicator', name: 'dead indicator',
    clues: ['No excitation voltage leaving the indicator. The keypad has a perfect round dent the size of a hammer.'],
    stories: [['Someone "fixed" the indicator with a claw hammer. Several times. With feeling.', "It was blinking at me. I don't care to be blinked at."]],
  },
  buildup: {
    muck: true, name: 'packed load cells',
    clues: ['The load cells are buried. They cannot move, and neither could you.'],
    stories: [
      ['{muck} packed solid around the load cells, holding the deck up all by itself.', 'We were going to clean it in the spring. Which spring was not specified.'],
      ['Nobody has washed out the load cell pockets since installation. {muck} has been promoted to load-bearing.', 'If you do not look under there, it is clean.'],
    ],
    invoice: [['Excavating the load cells', 140]],
  },
  binding: {
    binding: true, name: 'bound check rod',
    clues: ['One check rod is cranked down guitar-string tight. The deck is leaning on it instead of the load cells.'],
    stories: [
      ['A check rod is run down tight, so the deck hangs on it and the load cells only get the leftovers.', 'Cousin Ricky said it wiggled, so he tightened it until it stopped.'],
      ['A bumper bolt is jammed hard against the foundation. The scale cannot settle.', 'It was making a noise. Now it makes a different, quieter problem.'],
    ],
    invoice: [['Check rod adjustment', 95]],
  },
  debris: {
    debris: true, name: 'rock wedged under the deck',
    clues: ['You shine a light under the deck. There is enough rock packed in there to start a second quarry.'],
    stories: [['A loader has been "overshooting a little" since spring.', "It's only a little overshooting. Over and over. Forever."]],
    invoice: [['Excavation', 110]],
  },
};

// Turn a cause id into an actual broken thing on this particular scale.
function build(id, site, truck, cells) {
  const c = CAUSES[id];
  const cell = Math.floor(Math.random() * cells);
  const out = { id, name: c.name, faults: [], muck: null, binding: !!c.binding, debris: !!c.debris, clue: pickOne(c.clues), invoice: c.invoice ?? [] };
  let [truth, confess] = pickOne(c.stories);
  if (c.part) {
    const f = { part: c.part, mode: c.mode, clue: out.clue };
    if (c.part === 'load_cell') { f.corner = true; f.cell = cell; }
    else if (c.part === 'cable' && truck && !c.home) f.cell = cell;
    if (f.cell !== undefined) f.bias = (chance(0.5) ? 1 : -1) * rnd(0.22, 0.4);
    out.faults.push(f);
    if (c.clean && chance(c.clean)) out.muck = makeMuck(site, cells, f.cell);
  }
  if (c.muck) {
    out.muck = makeMuck(site, cells);
    truth = truth.replace('{muck}', out.muck.name);
    truth = truth[0].toUpperCase() + truth.slice(1);
  }
  out.truth = truth;
  out.confess = confess;
  return out;
}

// which causes a floor scale cannot have
const TRUCK_ONLY = ['binding'];

export function rollCause(site, truck, cells, ids, index) {
  const list = truck ? ids : ids.filter((x) => !TRUCK_ONLY.includes(x));
  return build(list[index] ?? pickFresh(list), site, truck, cells);
}

// you washed it. it was fine until you washed it.
const SURPRISE_LINES = [
  'Uh. It was weighing before you washed it.',
  "What's that smell? Why's the number doing that? What did your water DO?",
  'Well now it reads different. I am not paying for different.',
];
const SURPRISE_DARLENE = [
  'You washed it and it quit? Good news, hon: that was already broken. Bad news: it is YOUR broken now.',
  'Water finds every crack. Then it finds my phone. Go test it.',
  'Rick wants to know if we can bill washing and repairing separately. Yes. Obviously yes.',
];
export function rollSurprise(site, truck, cells) {
  const b = build(pickOne(['cell_dead', 'cell_wrong', 'cable_wet', 'cable_cut', 'jbox_wet']), site, truck, cells);
  return {
    fault: b.faults[0], name: b.name, lie: pickOne(SURPRISE_LINES), line: pickOne(SURPRISE_LINES), darlene: pickOne(SURPRISE_DARLENE),
    truth: `The washing did not break it, it just found it. ${b.truth}`, confess: b.confess,
  };
}
