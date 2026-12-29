// Tip-Top Scale Company: how a phone call becomes the wrong part.
// Every job has three stories: what Darlene wrote down, what the customer says, and what is actually broken.

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

// what Darlene can believe the job is, and what she tells you to bring
export const HEARD = {
  power: { ticket: 'No power to scale', bring: ['power'], say: 'No power. Take a power supply.' },
  indicator: { ticket: 'Indicator is dead', bring: ['indicator'], say: "Indicator's toast. Bring an indicator." },
  load_cell: { ticket: 'Bad load cell', bring: ['load_cell'], say: 'Sounds like a load cell. Take one. Do not drop it, it costs more than your car.' },
  cable: { ticket: 'Cut cable', bring: ['cable'], say: 'Something about a cable. Could be the cable bill. Take a cable.' },
  jbox: { ticket: 'Water in the J-box', bring: ['jbox'], say: "Something's wet. J-box, I assume. Or a lunch box. Take a J-box." },
  remote: { ticket: 'Remote display dead', bring: ['remote'], say: 'Remote display is out. Grab a remote.' },
  printer: { ticket: "Printer won't print", bring: ['printer'], say: 'Printer trouble. Take a printer.' },
  routine: { ticket: 'Routine calibration', bring: [], say: 'Just a routine cal. Easy money. Bring nothing but weights.' },
  wash: { ticket: 'Pressure wash', bring: ['washer'], say: 'They want it washed. Bring the pressure washer.' },
};

const EXCUSES = [
  'The line was bad.',
  'They called from a loader with the window down.',
  'I wrote it on a napkin and then I used the napkin.',
  'Rick from sales took the message, so salt it heavily.',
  'I had them on speaker with the microwave running.',
  'It came in by fax. Half of it, anyway.',
  'Dwayne took the call while eating sunflower seeds.',
];

const CORRECTIONS = [
  (h) => `"${h}"? Who told you that? I never said that.`,
  (h) => `"${h}"? I told your office lady twice. She said "bless your heart" and hung up.`,
  (h) => `"${h}"? That was LAST year. We got over that. Mostly.`,
  (h) => `"${h}"? Your fella on the phone said "uh-huh" to everything. Did he write ANY of it down?`,
  (h) => `"${h}"? That's the feed store's problem. We are not the feed store.`,
];

export const REACTIONS = [
  'Huh. That is not what is on my napkin.',
  "Well SOMEBODY is wrong, and statistically it's all of us.",
  "I'm standing by my ticket until you prove otherwise. Loudly.",
  "If you brought the wrong part, that's a you problem that I caused.",
  'Did they say that to you, or did they SAY that to you?',
];

// the company's other departments, also at work. `line` ends up on the invoice.
const BLUNDERS = [
  { say: 'Also, your sales fella Rick said this visit is free.', darlene: 'Rick says a lot of things. Rick also says he played semi-pro.', line: ['Rick promised "a little something off"', -90] },
  { say: 'And your other guy, Dwayne, was here Tuesday. He left with our coffee pot.', darlene: "So THAT's where the new coffee pot came from.", line: ['Replacing their coffee pot (Dwayne)', -35] },
  { say: "Also your accounting billed us for a rail scale. We don't have a railroad.", darlene: "Don't give it back. We might do rail scales someday. Call it a deposit.", line: ['They paid for the rail scale anyway', 75] },
  { say: 'You were supposed to be here last Thursday.', darlene: 'Thursday was on the calendar. The calendar was in my car.', line: ['Discount for being a week late', -45] },
  { say: 'Your paperwork has us down as a nail salon.', darlene: 'That explains the acetone invoice.', line: ['Apology donuts', -20] },
];

export const DWAYNE = {
  going: [
    'Sending Dwayne. He knows the way. He has been shown the way.',
    "Dwayne's on it. Dwayne is also on his lunch, so.",
    "Fine. Dwayne is bringing one. I wrote it on his hand.",
  ],
  here: [
    "Delivery! I set it by the indicator. By 'set' I mean it is near the indicator.",
    'Delivery! Only dropped it the once.',
    'Got your thing. I also ate your emergency crackers.',
  ],
  wrong: [
    'Delivery! My hand got sweaty and this is what it said by the time I got to the shelf.',
    'Delivery! You wanted one of these, right? They all look the same to me.',
    'Delivery! Darlene said it, I heard something, here is that something.',
  ],
};

// `need` is the list of part ids the job really needs; `key` is the story that would match the truth
export function mixUp(key, need, heard) {
  const right = heard ? heard === 'right' : Math.random() < 0.25;
  const wrongKeys = Object.keys(HEARD).filter((k) => k !== key);
  const told = right ? key : HEARD[heard] && heard !== key ? heard : pickOne(wrongKeys);
  const story = HEARD[told];
  return {
    mixed: !right,
    ticket: right ? null : story.ticket, // null: she got the real ticket down
    bring: right ? need : story.bring,
    say: right ? 'For once I got the whole message. Frame this.' : `${story.say} ${pickOne(EXCUSES)}`,
    correction: right ? null : pickOne(CORRECTIONS)(story.ticket),
    blunder: Math.random() < 0.6 ? pickOne(BLUNDERS) : null,
  };
}
