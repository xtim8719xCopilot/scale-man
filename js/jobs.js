// Parts, customers, trouble calls, the lies, the truth, and the tools.
// A work order = one customer (truck or floor scale) + one kind of complaint.
import { mixUp } from './mixups.js';

export const PARTS = {
  lc_floor: { name: 'Floor scale load cell', icon: '🗜️', desc: 'Shear beam. For floor and livestock decks. Rated for one cow.' },
  lc_truck: { name: 'Truck scale load cell', icon: '🛢️', desc: 'Canister style, one cable each back to the J-box. For scales big enough to park on.' },
  indicator: { name: 'Weight indicator', icon: '📟', desc: 'The box with the numbers. Without it a scale is just a confident floor.' },
  remote: { name: 'Remote display', icon: '🚥', desc: 'Huge numbers for people who refuse to get out of the truck.' },
  cable: { name: 'Load cell cable', icon: '➰', desc: '40 feet of shielded wire. Now in raccoon-resistant-ish grey.' },
  jbox: { name: 'J-box', icon: '🧰', desc: 'Where all the load cell wires meet to argue.' },
  power: { name: 'Power supply', icon: '🔌', desc: 'Turns wall angry into scale angry.' },
  printer: { name: 'Ticket printer', icon: '🖨️', desc: 'Prints weight tickets. Jams on principle.' },
  box_floor: { name: 'NEW floor scale (boxed)', icon: '📦', desc: 'Washable deck. Not washable enough.' },
  washer: { name: 'Pressure washer', icon: '🚿', desc: '3000 PSI of customer satisfaction. Hose only reaches so far from the vehicle.' },
};

export const CUSTOMERS = {
  deli: {
    name: 'Mama Gouda', pitch: 300, look: { shirt: 0xef4444, pants: 0x4b5563, hair: 0xd1d5db, bun: true, apron: 0xfef3c7, belly: 1.35 },
    title: "Mama Gouda's Deli", kind: 'floor', need: 100, kit: '2 × 50 lb', junk: ['cheese', 'sandwich', 'pickle'],
    what: 'receiving floor scale',
    greet: "THERE you are. Do not ask what is on the scale. The lunch rush was enthusiastic.",
    nag: "Every minute you stand here, a pastrami goes unweighed.",
    done: "Look at that! It works! I'll have to raise my prices to make up for it.",
    bonk: "HEY! I have bunions older than you!",
  },
  vet: {
    name: 'Dr. Pawsworth', pitch: 270, look: { shirt: 0xf8fafc, pants: 0x0f766e, hair: 0x7c2d12, glasses: true, belly: 0.9 },
    title: 'Paws & Claws Vet', kind: 'floor', need: 100, kit: '2 × 50 lb', junk: ['bone'], cat: true,
    what: 'walk-on floor scale for big dogs',
    greet: "Our scale has seen things. Mostly Great Danes. Also watch out for Chairman Meow. He believes all scales are beds.",
    nag: "Chairman Meow goes in the crate. The blue one. He will disagree.",
    done: "Wonderful! And the Chairman only bit you twice. That's practically a marriage proposal.",
    bonk: "I'm a doctor! An animal doctor, but still!",
  },
  gym: {
    name: 'Chad', pitch: 140, look: { shirt: 0x111827, pants: 0xdb2777, skin: 0xd98b5f, hair: 0xfde047, belly: 1.25 },
    title: 'Iron Delusions Gym', kind: 'floor', need: 100, kit: '2 × 50 lb', junk: ['shaker', 'gum'], flatter: true,
    what: "'weigh-in Wednesday' floor scale",
    greet: "Bro. BRO. This scale is my whole personality. Fix it, bro.",
    nag: "I can't do leg day under these conditions. I can't do leg day under any conditions, but especially these.",
    done: "Sweet. Now what's it say for me? Be honest. But like, the good kind of honest.",
    bonk: "BRO. Right in the pecs. The one good pec!",
  },
  post: {
    name: 'Postmaster Neville', pitch: 190, look: { shirt: 0x60a5fa, pants: 0x1e293b, hat: 0x1e3a8a, glasses: true, mustache: true, belly: 0.85 },
    title: 'Post Office', kind: 'floor', need: 200, kit: '4 × 50 lb', junk: ['package'],
    what: 'freight floor scale',
    greet: "There is a package on the scale that has been quacking for six days. I am legally forbidden from being curious.",
    nag: "Neither rain nor snow nor duck shall delay this repair. Unless you do.",
    done: "Magnificent. I shall now weigh the package. ...Nine pounds. It was seven on Monday. It's GROWING.",
    bonk: "Assaulting a postal employee is a federal offense! Do it again and I'll mail you somewhere.",
  },
  farm: {
    name: 'Farmer Dot', pitch: 250, look: { shirt: 0xb91c1c, pants: 0x1d4ed8, hat: 0xd9a05b, hair: 0xa16207, belly: 1.1 },
    title: 'Butterball Acres', kind: 'livestock', need: 500, kit: '1 × 500 lb (Big Tammy\'s hoist) or 10 × 50 lb (your poor spine)', junk: ['mud', 'mud', 'boot'], cow: true,
    what: 'livestock floor scale (muddy road, bring the winch spirit)',
    greet: "Duchess has been standin' on that scale since Tuesday. Try offerin' her hay. There's a bale in your weight bay, ain't there?",
    nag: "She'll move for hay. Put it on the ground near her, not ON the scale, genius.",
    done: "Would you look at that. Turns out Duchess lost forty pounds. Don't tell her, she'll be unbearable.",
    bonk: "Mind your manners! That's how Duchess started.",
  },
  quarry: {
    name: 'Big Earl', pitch: 100, look: { shirt: 0xf97316, pants: 0x1e3a8a, hat: 0xfacc15, mustache: true, belly: 1.6 },
    title: "Big Earl's Gravel", kind: 'truck', need: 20000, scale: { sections: 3, len: 8 }, kit: 'weight cart (5,000) + 3 × 5,000 lb blocks, run across every section. Take the WEIGHT TRUCK.', junk: ['rock', 'rock', 'boot'],
    what: 'truck scale',
    greet: "Son, I got forty trucks and a mortgage.",
    nag: "Them weights in yer truck are heavy. Use that fancy trolley. Or yer face, I ain't yer mama.",
    done: "Hot dog! She's right as rain! I've been givin' away gravel since Easter.",
    bonk: "Boy, I been hit by bigger rocks than you got weights.",
  },
  grain: {
    name: 'Buzz Kernel', pitch: 210, look: { shirt: 0x16a34a, pants: 0x78350f, hat: 0x166534, hair: 0xfbbf24, mustache: true, belly: 1.2 },
    title: "Kernel's Grain Elevator", kind: 'truck', need: 20000, scale: { sections: 3, len: 7.2 }, kit: 'weight cart (5,000) + 3 × 5,000 lb blocks, run across every section. Take the WEIGHT TRUCK.', junk: ['rock', 'boot'],
    what: 'grain truck scale',
    greet: "Howdy! Harvest is on, the line's to the highway, and my scale picked TODAY.",
    nag: "Corn don't weigh itself. Well. It does. That's the whole problem.",
    done: "Look at that! I could kiss you. I won't. But I could.",
    bonk: "Ow! That's my good corn shoulder!",
  },
  mine: {
    name: 'Foreman Lorna Dusk', pitch: 170, look: { shirt: 0x374151, pants: 0x1c1917, hat: 0xfacc15, hair: 0x7c2d12, belly: 1.0 },
    title: 'Dusty Bottom Coal', kind: 'truck', need: 20000, scale: { sections: 4, len: 8.5 }, kit: 'weight cart (5,000) + 3 × 5,000 lb blocks, run across all four sections. Take the WEIGHT TRUCK.', junk: ['rock', 'rock', 'boot'],
    what: '110-foot coal truck scale',
    greet: "You're the scale person? Good. Every truck off this hill gets paid by the ton, and right now the tons are fiction.",
    nag: "Coal's leaving here unweighed. That's not mining. That's charity.",
    done: "Every section dead on. I could cry, but it would leave tracks in the dust.",
    bonk: "I have been hit by a mine cart. You are not impressive.",
  },
};

// Every fault: the lies the customer tells, what your test shows, and what really happened.
export const ISSUES = {
  no_power: {
    ticket: 'No power to scale',
    faults: [
      {
        part: 'power',
        lies: ['It just quit. Nobody was near it. We were all at church.', 'Lightning. Definitely lightning. Big one. Nobody else saw it.'],
        clue: '120 volts going in, zero coming out. Also there is a coffee ring on the lid and it smells like French roast.',
        truth: 'Somebody balanced a full coffee on the power supply. It is now a very small espresso machine.',
        confess: "...It was a SMALL coffee. Medium. It was a large.",
      },
      {
        part: null,
        lies: ["We ain't touched it. We didn't even LOOK at it. It died of natural causes.", "I checked the plug myself. Twice. It's plugged in real good."],
        clue: 'The outlet has a phone charger in it. The scale cord is lying next to it, sad and alone.',
        truth: 'Somebody unplugged the scale to charge a vape.',
        confess: "In my defense, the vape was at four percent.",
      },
    ],
    invoice: [['Power troubleshooting', 190]],
  },
  no_weight: {
    ticket: 'Powers up, no weight',
    faults: [
      {
        part: 'indicator',
        lies: ['It did this by itself. Software. It updated or something.', 'Never touched the box. I barely know where the box is.'],
        clue: 'No excitation voltage leaving the indicator. The keypad has a perfect round dent the size of a hammer.',
        truth: 'Someone "fixed" the indicator with a claw hammer. Several times. With feeling.',
        confess: "It was blinking at me. I don't care to be blinked at.",
      },
      {
        part: 'jbox',
        lies: ["Nobody's had that little box open. I don't even have a screwdriver.", 'It was like that when we bought the building.'],
        clue: 'Inside the J-box: three wires on the floor of it, one twisted together with a bread tie.',
        truth: '"Cousin Ricky" tidied the wiring. Ricky is not a scale technician. Ricky sells hot tubs.',
        confess: "Ricky said he watched a video. It was about pools.",
      },
      {
        part: 'cable',
        lies: ["Rats. It's always rats. Huge ones. You should see 'em.", 'Cable? What cable? We run it wireless. Probably.'],
        clue: 'The home-run cable is sliced clean. Rats do not usually bite in a perfectly straight line with a string trimmer.',
        truth: 'Weed whacker. The cable never stood a chance.',
        confess: "The weeds were disrespecting me. The cable was in with a bad crowd.",
      },
    ],
    invoice: [['No-weight troubleshooting', 260]],
  },
  inaccurate: {
    ticket: 'Scale inaccurate',
    faults: [
      {
        part: 'load_cell', corner: true,
        lies: ['Nothing heavy has ever hit it. Not once. It lives a gentle life.', "It's off a hair. I don't know why. Forklift? We don't even HAVE a forklift."],
        clue: 'One load cell signal is way out of family with the others. There is also a suspicious streak of yellow forklift paint.',
        truth: 'A forklift has been using one corner as a parking brake. For years.',
        confess: "Okay. We have a forklift. His name is Dennis and we don't discuss Dennis.",
      },
    ],
    invoice: [['Accuracy service', 250], ['Corner testing', 90]],
  },
  erratic: {
    ticket: 'Weight jumping around',
    faults: [
      {
        part: 'jbox',
        lies: ['Bone dry. That box has never seen water in its life.', "Sunspots. My nephew says it's sunspots."],
        clue: 'You open the J-box and a cup of water and one extremely relaxed frog come out.',
        truth: 'They pressure washed straight into the J-box with the lid off.',
        confess: "The lid was in the way of the washing.",
      },
      {
        part: 'cable',
        lies: ['It only does it when the wind blows east. Or Tuesdays.', 'Ghost. We had a priest out. He also could not read the scale.'],
        clue: 'The cable jacket is chewed to lace, and there is a half-eaten dog biscuit next to it.',
        truth: 'The company mascot, a beagle named Deputy, has been napping on and eating the cable.',
        confess: "You leave Deputy out of this. He is a good boy who makes choices.",
      },
    ],
    invoice: [['Intermittent fault hunting', 230], ['Wildlife mediation', 40]],
  },
  remote: {
    ticket: 'Remote display dead',
    faults: [
      {
        part: 'remote',
        lies: ['Power surge. Fried it. From inside. Nothing hit it.', 'It just faded away, real peaceful, in its sleep.'],
        clue: 'No life in the remote. There is a gravel-shaped hole in the face, and a gravel-shaped gravel inside.',
        truth: 'A driver threw a rock at the number because he did not like it.',
        confess: "It said he was overweight. He took it personal. The rock was also overweight.",
      },
    ],
    invoice: [['Remote display service', 210], ['Calming the drivers', 35]],
  },
  printer: {
    ticket: "Ticket printer won't print",
    faults: [
      {
        part: 'printer',
        lies: ['We only ever use the good paper. The approved stuff.', 'Nobody has opened it. I would have heard the screaming.'],
        clue: 'Jammed solid with what is unmistakably a roll of gas station receipt paper and a slice of baloney.',
        truth: 'They "saved money" on paper. Then someone ate lunch over it.',
        confess: "Approved paper is nine dollars. The baloney was free.",
      },
    ],
    invoice: [['Printer service', 170], ['Baloney removal', 25]],
  },
  lightning: {
    ticket: 'Lightning strike',
    all: [
      { part: 'jbox', clue: 'The J-box is charcoal. There is an arc mark on the deck right beside it, shaped like a welding rod.' },
      { part: 'indicator', clue: 'The indicator is fried too. The last thing on its screen was "WHY".' },
    ],
    lies: ['LIGHTNING. Biggest bolt you ever saw. Clear blue sky, too, that was the weird part.', 'Act of God. I have it in writing. I wrote it.'],
    truth: 'Somebody welded on the scale deck and clamped the ground wire on the far side. Every electron went through your J-box.',
    confess: "God was holding the welder very loosely in this one.",
    invoice: [['Electrical damage, emergency rate', 480], ['Explaining this to their insurance', 120]],
  },
  zero: {
    ticket: "Won't return to zero",
    debris: true,
    lies: ["Deck is spotless under there. I'd eat off it. I HAVE.", 'Nobody has dumped anything near it. We are very careful people.'],
    clue: 'You shine a light under the deck. There is enough rock packed in there to start a second quarry.',
    truth: 'The loader has been "overshooting a little" since spring.',
    confess: "It's only a little overshooting. Over and over. Forever.",
    invoice: [['Zero return service', 160], ['Excavation', 110]],
  },
  wash: {
    ticket: 'Pressure wash and clean',
    wash: true,
    say: "We hosed it off just yesterday. It's basically clean. Just a light dusting.",
    invoice: [['Pressure washing', 220], ['Things we found', 45]],
  },
  routine: {
    ticket: 'Routine service and calibration',
    tighten: true,
    say: "No problems at all. None. Please don't look at the J-box.",
    invoice: [['Scheduled service', 180], ['Calibration', 140]],
  },
  cert: {
    ticket: 'State certification',
    tighten: true, shift: true, inspector: true,
    say: "She's dead on. I'd swear to it. I would not swear to it in front of him.",
    invoice: [['Certification service', 320], ['State paperwork', 90], ['Smiling at Dimwald', 110]],
  },
  install: {
    ticket: 'New scale install',
    install: 'box_floor',
    say: "The old one retired. Peacefully. Nobody dropped a pallet of anvils on it.",
    invoice: [['New floor scale install', 390], ['Hauling off the corpse', 50]],
  },
};

// The suspect list you pick from when you write up the diagnosis.
export const SUSPECTS = [
  ['power', 'Bad power supply'], ['indicator', 'Bad indicator'], ['jbox', 'Bad J-box'], ['cable', 'Damaged cable'],
  ['load_cell', 'Bad load cell'], ['remote', 'Dead remote display'], ['printer', 'Jammed or dead printer'],
  ['unplugged', "It's just unplugged"], ['debris', 'Junk under the deck'],
];

// What each test point says when it is NOT the problem.
export const HEALTHY = {
  power: '120 VAC in, good clean DC out. The power supply is fine and slightly offended.',
  indicator: 'Excitation is right on the money. The indicator passes. It is smug about it.',
  jbox: 'J-box is dry, tight and boring. Somebody left a dead moth. Not load-bearing.',
  cable: 'You run your hand along the whole cable. No cuts, no bites. One sticky spot you choose not to think about.',
  load_cell: 'All the load cells meter out like siblings. Nothing wrong here.',
  remote: 'Remote display is getting signal and showing what it is told.',
  printer: 'Printer feeds fine. Paper is in the right way round, which is frankly a shock.',
  debris: 'Under the deck: a french fry, a penny, nothing that matters.',
};
export const CHECKS = {
  power: ['Meter the power supply', 'meter'], indicator: ['Meter the indicator', 'meter'], jbox: ['Open up the J-box', 'phillips'],
  cable: ['Trace the cable by hand', 'hands'], load_cell: ['Meter the load cells', 'meter'], remote: ['Meter the remote display', 'meter'],
  printer: ['Pop open the printer', 'flathead'], debris: ['Peek under the deck', 'flathead'],
};

export const TRUCK_SITES = Object.keys(CUSTOMERS).filter((k) => CUSTOMERS[k].kind === 'truck');

const TRUCK_ISSUES = ['no_power', 'no_weight', 'inaccurate', 'erratic', 'remote', 'printer', 'lightning', 'zero', 'wash', 'routine', 'cert'];
export const issuesFor = (site) => (CUSTOMERS[site].kind === 'truck' || CUSTOMERS[site].cow ? TRUCK_ISSUES : [...TRUCK_ISSUES, 'install']);

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

export function makeOrder(site, issueId, faultIndex, heard) {
  const c = CUSTOMERS[site];
  const issue = ISSUES[issueId];
  let faults = [], lie = issue.say, truth = issue.truth, confess = issue.confess;
  let unplugged = false;
  if (issue.all) {
    faults = issue.all.map((f) => ({ ...f }));
    lie = pickOne(issue.lies);
  } else if (issue.faults) {
    const f = issue.faults[faultIndex] ?? pickOne(issue.faults);
    lie = pickOne(f.lies);
    truth = f.truth;
    confess = f.confess;
    if (f.part === null) unplugged = f.clue;
    else faults = [{ ...f }];
  } else if (issue.lies) lie = pickOne(issue.lies);
  const lc = c.kind === 'truck' ? 'lc_truck' : 'lc_floor';
  for (const f of faults) if (f.part === 'load_cell') f.part = lc;
  // what Darlene wrote down, which may have little to do with any of the above
  const need = issue.install ? [issue.install] : issue.wash ? ['washer'] : faults.map((f) => (f.part === lc ? 'load_cell' : f.part));
  const key = issue.wash ? 'wash' : faults.length ? need[0] : unplugged ? 'power' : 'routine';
  const mix = mixUp(key, need, heard);
  const bring = mix.bring.map((id) => (id === 'load_cell' ? lc : id));
  const advice = bring.length ? bring.map((id) => PARTS[id].name).join(' + ') : 'nothing but the test weights';
  const ticket = mix.ticket ?? issue.ticket;
  return {
    site, issue: issueId,
    title: c.title, ticket, realTicket: issue.ticket, advice, mixed: mix.mixed, correction: mix.correction, blunder: mix.blunder,
    kind: c.kind, what: c.what,
    need: c.need, kit: c.kit, scale: c.scale, junk: [...c.junk], cat: c.cat, cow: c.cow, flatter: c.flatter && ['routine', 'cert', 'inaccurate'].includes(issueId),
    greet: c.greet, nag: c.nag, done: c.done, bonk: c.bonk,
    lie, truth, confess, clue: issue.clue,
    faults, unplugged,
    debris: issue.debris, wash: issue.wash, tighten: issue.tighten, shift: issue.shift, inspector: issue.inspector, install: issue.install,
    dispatch: `${c.title}, ${c.what}. ${mix.say}`,
    invoice: [['Travel (there was traffic: one cow)', 45], ...issue.invoice, ...(c.kind === 'truck' ? [['Heavy scale rate (200,000 lb)', 650]] : [])],
  };
}

export const DARLENE = {
  pitch: 360,
  dayStart: [
    "Morning, sunshine. Welcome to Tip-Top Scale Company. Our motto is 'We weigh so you don't have to.' Legal made us add the van.",
    "Morning, Scale Man. Coffee's burnt, printer's possessed, and you've got work orders. Living the dream.",
    "Rise and calibrate. I've got tickets, a stale donut, and zero patience. Two of those are for you.",
    "You're back! I had five bucks on you quitting. Thanks a lot.",
  ],
  firstDay: "Read your work orders (TAB or the clipboard). Grab your toolbag, load a few parts, haul test weights into Big Tammy. And hon: I write down what I hear, they say whatever they like, and the scale does what it wants. Test it first.",
  popup: ["Drop whatever you're weighing. ", "Surprise! And not the cake kind. ", "Got a hot one, hon. ", "Bad news has arrived, and it's billable. "],
  forgot: [
    "You're calling me from the customer's lot because you brought the wrong part? Open your work orders and ask nicely. I'll send Dwayne.",
    "Didn't load it, did you? The parts shelf misses you. I don't, but it does.",
    "A scale tech with no parts is just a guy with opinions. Go get it.",
  ],
  wrong: [
    "You blamed WHAT? Did you test it, or did you feel it in your heart?",
    "Nope. And now the customer thinks we're guessing. We ARE guessing, but they weren't supposed to know.",
    "Wrong. That guess just cost forty bucks and a little of my will to live.",
  ],
  loaded: ["Look at you, planning ahead. I'm framing this.", "Truck's loaded. If it rattles, that's normal. If it screams, that's a raccoon."],
  crash: ["I heard that from here.", "That van has a name and a family.", "Deducting that from your donut allowance.", "Was that a mailbox? Tell me it wasn't a mailbox."],
  flop: ["OSHA has entered the chat.", "Are you lying down on company time?", "Get up, the floor isn't billable."],
  bonk: ["Did you just throw something at a CUSTOMER? We've talked about this. In a seminar. With puppets.", "Assault is not on the price list, hon."],
  idle: [
    "Checking in. You alive? Blink twice into the radio.",
    "I had a customer describe our response time as 'geological'.",
    "Reminder: the certification sticker goes on the scale, not on your forehead. Again.",
    "Earl says you have nice calves. I don't know what to do with that information.",
    "Somebody left a fish in the break room microwave. If it was you, don't come back.",
    "A railroad called about a rail scale. I told them we'd get to it. I did not say which year.",
    "Accounting wants to know why we own eleven ladders and no truck scale manual.",
    "Rick just sold a lifetime calibration to a man who is ninety-four. Honestly, smart.",
  ],
  heavy: [
    "That is a test block, hon. You are not a crane. Use the hoist, the forklift, or your imagination.",
    "Put it DOWN. You can't even pick up your own dry cleaning.",
  ],
  leftWeights: "You drove off and left certified weights sitting in the customer's lot. Those cost more than you do.",
  fudge: [
    "I didn't hear that. I also didn't write it down. Much.",
    "Did that scale 'pass', or did it 'pass'? Don't answer. I'm eating.",
  ],
  inspector: [
    "State Inspector Dimwald just red-tagged the scale you 'persuaded' at {site}. That's a fine. A spicy one.",
    "Dimwald called. {site} weighs a feather as a ham. He's fining us and crying.",
  ],
  inspectorOk: "Dimwald just walked past {site}, looked at your sticker, and kept walking. You lucky, lucky fool.",
  lateness: "It's five o'clock. Finish up or drag yourself back and punch out at the time clock.",
  allDone: "That's the whole board! I... don't know how to feel. Come punch out before you ruin it.",
};

// ---------- the toolbag ----------
export const TOOLS = [
  { id: 'hands', name: 'Bare hands', icon: '✋', desc: 'For carrying, pointing and apologising.' },
  { id: 'tweeker', name: 'Tweeker', icon: '🪛', desc: 'Tiny screwdriver. Lives in your front pocket. Terminates wires. Has never once been lost. Today.' },
  { id: 'phillips', name: 'Phillips driver', icon: '➕', desc: 'For covers, lids and enclosures.', bag: true },
  { id: 'flathead', name: 'Flathead', icon: '➖', desc: 'Screwdriver, chisel, pry bar, paint opener.', bag: true },
  { id: 'wrench', name: 'Wrench', icon: '🔧', desc: 'Load cell bolts and leveling feet.', bag: true },
  { id: 'strippers', name: 'Strippers & crimpers', icon: '✂️', desc: 'For wire. ONLY for wire, Chad.', bag: true },
  { id: 'meter', name: 'Multimeter', icon: '📏', desc: 'Tells you what is wrong. The customer will not believe it.', bag: true },
  { id: 'cutter', name: 'Box cutter', icon: '🔪', desc: 'Opens new equipment and old wounds.', bag: true },
  { id: 'hammer', name: 'The Persuader', icon: '🔨', desc: 'For percussive maintenance. Officially it does not exist.', bag: true },
  { id: 'washer', name: 'Pressure washer wand', icon: '🚿', desc: 'Hold USE to blast. Needs the washer on a vehicle parked close by.', rig: true },
];
export const toolName = (id) => TOOLS.find((t) => t.id === id).name;

// which tool gets the dead one out, and what gets landed on the terminals afterwards
const LOADCELL_WIRES = [
  ['+EXC', 'Red', '#dc2626'], ['−EXC', 'Black', '#111827'], ['+SIG', 'Green', '#16a34a'],
  ['−SIG', 'White', '#f8fafc'], ['SHIELD', 'Bare', '#d4a017'],
];
const SERIAL_WIRES = [['TXD', 'Yellow', '#facc15'], ['RXD', 'Blue', '#2563eb'], ['GND', 'Black', '#111827']];
export const WIRES = {
  lc_floor: LOADCELL_WIRES, lc_truck: LOADCELL_WIRES, cable: LOADCELL_WIRES, jbox: LOADCELL_WIRES, indicator: LOADCELL_WIRES, install: LOADCELL_WIRES,
  remote: SERIAL_WIRES, printer: SERIAL_WIRES,
  power: [['LINE', 'Black', '#111827'], ['NEUTRAL', 'White', '#f8fafc'], ['GROUND', 'Green', '#16a34a']],
};
export const PART_TOOL = {
  lc_floor: 'wrench', lc_truck: 'wrench', indicator: 'phillips', remote: 'phillips',
  cable: 'strippers', jbox: 'phillips', power: 'phillips', printer: 'flathead',
};

export const TICKET_JOKES = [
  'GROSS 80,000 lb · TARE: YES · NET: MOSTLY',
  'WEIGHT: 4 lb · COMMENT: "THAT IS NOT A TRUCK"',
  'THANK YOU FOR WEIGHING. PLEASE DO NOT WEIGH YOUR FEELINGS.',
  'TICKET 000001 · OPERATOR: SOME GUY · NET: CONFIDENCE',
];
