// HUD, radio chatter and every pop-up panel (all of them work with a thumb).
import { G, pick, rand, clamp } from './core.js';
import { PARTS, TOOLS, DARLENE } from './jobs.js';
import { gear, WEIGHT_NAMES } from './models.js';
import { spawnItem } from './core.js';
import { isWeightKey, gearName } from './vehicles.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export class UI {
  constructor() {
    this.modal = null;
    this.queue = [];
    this.radioT = 0;
    this.toastT = 0;
    this.promptText = null;
    this.mode = 'foot';
    addEventListener('keydown', (e) => this.key(e));
    $('modalClose').addEventListener('click', () => this.close());
  }

  get blocking() { return !!this.modal; }

  // ---------- heads-up display ----------
  toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('show');
    this.toastT = clamp(text.length * 0.06, 2.4, 6);
  }

  radio(who, text, pitch) {
    if (this.queue.length > 6) this.queue.splice(1, 1);
    this.queue.push({ who, text, pitch: pitch ?? DARLENE.pitch });
  }

  clearRadio() {
    this.queue = [];
    this.radioT = 0;
    $('radio').classList.remove('show');
  }

  setPrompt(text, actionable) {
    const key = `${text}|${actionable}`;
    if (key === this.promptText) return;
    this.promptText = key;
    const p = $('prompt');
    p.textContent = text ? (actionable && !G.input.touch ? `[E]  ${text}` : text) : '';
    p.classList.toggle('show', !!text);
    $('crosshair').classList.toggle('hot', !!actionable);
  }

  setMode(mode) {
    this.mode = mode;
    document.body.dataset.mode = mode;
    const big = document.querySelector('#btnMachine .big');
    if (big) big.innerHTML = mode === 'cart' ? 'CAL<br>SCALE' : 'LIFT<br>LOAD';
    $('crosshair').style.display = mode === 'foot' ? '' : 'none';
    this.hintT = 14;
  }

  setTool(id) {
    const t = TOOLS.find((x) => x.id === id);
    $('toolTag').textContent = `${t.icon} ${t.name}`;
  }

  setStats(clock, day, money) {
    $('clock').textContent = clock;
    $('day').textContent = `Day ${day}`;
    $('money').textContent = `${money < 0 ? '−' : ''}$${Math.abs(money)}`;
  }

  update(dt) {
    this.toastT -= dt;
    if (this.toastT <= 0) $('toast').classList.remove('show');
    this.radioT -= dt;
    if (this.radioT <= 0) {
      const next = this.queue.shift();
      if (next) {
        $('radioWho').textContent = next.who === 'Darlene' ? '📻 Darlene (dispatch)' : `💬 ${next.who}`;
        $('radioText').textContent = next.text;
        $('radio').classList.add('show');
        this.radioT = clamp(next.text.length * 0.052, 3.2, 9);
        if (next.who === 'Darlene') G.sfx.static();
        G.sfx.babble(next.text, next.pitch);
      } else $('radio').classList.remove('show');
    }
    if (this.hintT > 0) this.hintT -= dt;
    const c = G.player.control;
    const hint = $('hint');
    let text = '';
    if (!G.input.touch) {
      if (c) text = c.hint();
      else if (this.hintT > 0) text = 'WASD move · SHIFT run · SPACE jump · E grab/use · Q throw · T toolbag · 1 hands · 2 Tweeker · TAB orders';
    }
    if (hint.textContent !== text) hint.textContent = text;
    if (this.modal?.live) this.modal.live();
  }

  // ---------- modal plumbing ----------
  open({ title, build, cls = '', onClose, pause = false, locked = false, keys, live }) {
    this.close(true);
    G.input.unlock();
    this.modal = { build, onClose, pause, locked, keys, live, title };
    $('modal').className = `show ${cls}`;
    $('modalTitle').textContent = title;
    $('modalClose').style.display = locked ? 'none' : '';
    G.input.codes.clear();
    G.input.held.clear();
    G.input.stick.x = G.input.stick.y = 0;
    this.refresh();
  }

  refresh() {
    if (!this.modal) return;
    const body = $('modalBody');
    const top = body.scrollTop;
    body.textContent = '';
    this.modal.build(body);
    this.modal.live?.();
    body.scrollTop = top;
  }

  close(replacing) {
    const m = this.modal;
    if (!m) return;
    this.modal = null;
    $('modal').className = '';
    m.onClose?.();
    if (!replacing) G.input.lock();
  }

  key(e) {
    const m = this.modal;
    if (!m) return;
    if (m.keys?.[e.code]) {
      e.preventDefault();
      m.keys[e.code]();
      return;
    }
    if (!m.locked && !e.repeat && ['Escape', 'KeyE', 'Tab'].includes(e.code)) {
      e.preventDefault();
      // swallow the key so it does not immediately reopen what it closed
      e.stopImmediatePropagation();
      this.close();
    }
  }

  button(parent, label, fn, cls = '', disabled = false) {
    const b = el('button', cls, label);
    b.type = 'button';
    b.disabled = disabled;
    b.addEventListener('click', () => { G.sfx.beep(); fn(); });
    parent.appendChild(b);
    return b;
  }

  // ---------- panels ----------
  note(title, text, button = 'Got it') {
    this.open({
      title,
      build: (body) => {
        for (const line of text.split('\n')) body.appendChild(el('p', '', line));
        this.button(body, button, () => this.close(), 'primary');
      },
    });
  }

  choice(title, text, options) {
    this.open({
      title,
      locked: true,
      build: (body) => {
        body.appendChild(el('p', '', text));
        for (const [label, fn] of options) this.button(body, label, () => { this.close(); fn(); }, 'primary');
      },
    });
  }

  openJobs() {
    const game = G.game;
    this.open({
      title: '📋 Work orders',
      cls: 'wide',
      build: (body) => {
        if (!game.jobs.length) body.appendChild(el('p', '', 'Nothing yet. Enjoy it. It will not last.'));
        for (const j of game.jobs) {
          const def = j.station.job;
          const card = el('div', `card ${j.done ? 'done' : ''} ${game.selected === j ? 'sel' : ''}`);
          const s = j.station;
          card.appendChild(el('h3', '', `${j.done ? '✅ ' : j.urgent ? '🚨 ' : ''}${def.title} · ${s.headline()}${j.bonus ? ' · BONUS' : ''}`));
          card.appendChild(el('p', '', `${def.what[0].toUpperCase()}${def.what.slice(1)}.`));
          card.appendChild(el('p', 'kit', `📻 Darlene wrote: "${def.ticket}". Bring: ${def.advice}.`));
          card.appendChild(el('p', 'sym', s.talked ? `🗣 Customer says: "${def.lie}"` : '🗣 Customer: not asked yet. Do not assume the office got it right.'));
          if (s.talked && def.correction) card.appendChild(el('p', 'sym', `🗣 ${def.correction}`));
          if (s.known) {
            const needs = [...s.parts.filter((p) => !p.hidden).map((p) => PARTS[p.id].name), ...(s.muck.length || def.wash ? [PARTS.washer.name] : [])];
            card.appendChild(el('p', 'kit', `✅ Actually: ${def.realTicket}${needs.length ? `. Needs: ${needs.join(' + ')}` : ''}`));
          }
          for (const [label, text] of j.station.notes) card.appendChild(el('p', 'kit', `🔍 ${label}: ${text}`));
          card.appendChild(el('p', 'kit', `Test load: ${def.kit}`));
          if (!j.done) {
            card.appendChild(el('p', 'next', `Next: ${j.station.objective()}`));
            for (const id of s.missing()) {
              this.button(card, s.courier ? '🚚 Dwayne is on the way' : `📞 Call Darlene: send a ${PARTS[id].name.toLowerCase()} ($60)`, () => { s.callDwayne(id); this.refresh(); }, 'shady', !!s.courier);
            }
            this.button(card, game.selected === j ? 'Following' : 'Set GPS', () => { game.selected = j; this.close(); }, 'primary');
          }
          body.appendChild(card);
        }
        body.appendChild(el('p', 'kit', 'Parts come off the shelf inside the shop, and there is not room for all of them. Weights live in the weight bay next door. Toolbag is on the bench.'));
      },
    });
  }

  openShelf() {
    const near = () => G.vehicles.filter((v) => { const p = v.body.translation(); return Math.hypot(p.x, p.z + 8) < 34; });
    let which = 0;
    this.open({
      title: '🔩 Parts shelf',
      cls: 'wide',
      build: (body) => {
        const list = near();
        if (!list.length) {
          body.appendChild(el('p', '', 'Neither truck is parked at the shop. You cannot load parts into a vehicle that is somewhere else. Science.'));
          return;
        }
        which = Math.min(which, list.length - 1);
        const v = list[which];
        const tabs = el('div', 'row');
        list.forEach((x, i) => this.button(tabs, `${x.name} (${x.cargo.filter((k) => !isWeightKey(k) && k !== 'cart').length}/${x.spec.partSlots})`, () => { which = i; this.refresh(); }, i === which ? 'primary' : ''));
        body.appendChild(tabs);
        body.appendChild(el('p', 'kit', v.spec.heavy ? `Room for ${v.spec.partSlots} parts. The rest of the cab belongs to Dwayne's fishing gear.` : `Room for ${v.spec.partSlots} parts. Choose like you trust Darlene. (Do not.)`));
        const orders = el('div', 'card');
        for (const j of G.game.jobs.filter((x) => !x.done)) {
          const d = j.station.job;
          orders.appendChild(el('p', 'sym', `${d.title}: Darlene says bring ${d.advice}.${j.station.talked ? ` Customer says "${d.lie}"` : ''}`));
        }
        if (orders.childElementCount) body.appendChild(orders);
        for (const [id, p] of Object.entries(PARTS)) {
          const row = el('div', 'item');
          const info = el('div');
          info.appendChild(el('b', '', `${p.icon} ${p.name}`));
          info.appendChild(el('small', '', p.desc));
          row.appendChild(info);
          const n = v.count(id);
          this.button(row, '−', () => { v.unload(id); this.refresh(); }, '', !n);
          row.appendChild(el('span', 'count', String(n)));
          this.button(row, '+', () => {
            if (v.load(id, true)) {
              G.sfx.thunk(0.5);
              if (Math.random() < 0.15) this.radio('Darlene', pick(DARLENE.loaded));
            }
            this.refresh();
          }, 'primary');
          body.appendChild(row);
        }
      },
    });
  }

  openCargo(v) {
    this.open({
      title: `📦 ${v.name}`,
      build: (body) => {
        const counts = {};
        for (const k of v.cargo) counts[k] = (counts[k] || 0) + 1;
        if (!Object.keys(counts).length) body.appendChild(el('p', '', 'Empty. A rolling monument to poor planning.'));
        for (const [k, n] of Object.entries(counts)) {
          const row = el('div', 'item');
          row.appendChild(el('b', '', `${gearName(k)} × ${n}`));
          if (k === 'cart') row.appendChild(el('small', '', 'Lower it with the trolley hoist (controls at the back, driver side).'));
          else if (isWeightKey(k) && +k.slice(1) >= 500) row.appendChild(el('small', '', 'Too heavy for hands. Use the trolley hoist or a forklift.'));
          else if (k === 'washer') this.button(row, 'Grab the wand', () => { this.close(); G.player.setTool('washer'); }, 'primary');
          else if (v.spec.heavy && v.strapped && isWeightKey(k)) row.appendChild(el('small', '', 'Locked in. Unlatch the load locks first (side door, passenger side).'));
          else this.button(row, 'Take', () => {
            if (!v.unload(k)) return;
            this.close();
            G.player.setTool('hands');
            const at = G.player.handPos();
            const it = spawnItem(gear(k), at);
            G.player.grab(it);
          }, 'primary');
          body.appendChild(row);
        }
      },
    });
  }

  // loaded cart: drive it, or take weights back off
  openCart(cart) {
    this.open({
      title: '🛒 Weight cart',
      build: (body) => {
        body.appendChild(el('p', '', `${cart.lbs.toLocaleString()} lb all in: 5,000 lb of cart plus ${(cart.lbs - 5000).toLocaleString()} lb riding on it (rated for 20,000).`));
        this.button(body, '🎮 Drive the cart', () => { this.close(); G.player.setControl(cart); }, 'primary');
        const counts = {};
        for (const k of cart.cargo) counts[k] = (counts[k] || 0) + 1;
        for (const [k, n] of Object.entries(counts)) {
          const row = el('div', 'item');
          row.appendChild(el('b', '', `${gearName(k)} × ${n}`));
          if (isWeightKey(k) && +k.slice(1) >= 500) row.appendChild(el('small', '', 'Too heavy for hands. Use the trolley hoist or a forklift.'));
          else this.button(row, 'Take', () => {
            if (!cart.unload(k)) return;
            this.close();
            G.player.setTool('hands');
            G.player.grab(spawnItem(gear(k), G.player.handPos()));
          });
          body.appendChild(row);
        }
      },
    });
  }

  openTools(want) {
    this.open({
      title: '🧰 Toolbag',
      build: (body) => {
        if (!G.player.hasBag) body.appendChild(el('p', 'sym', 'Your toolbag is on the bench at the shop. All you have is what is in your pocket.'));
        TOOLS.forEach((t, i) => {
          if (t.bag && !G.player.hasBag) return;
          if (t.rig && !G.player.rigNear()) return;
          const row = el('div', `item ${t.id === want ? 'want' : ''}`);
          const info = el('div');
          info.appendChild(el('b', '', i < 9 ? `${t.icon} ${i + 1}. ${t.name}` : `${t.icon} ${t.name}`));
          info.appendChild(el('small', '', t.desc));
          row.appendChild(info);
          this.button(row, G.player.tool === t.id ? 'In hand' : 'Grab', () => { this.close(); G.player.setTool(t.id); }, t.id === want ? 'primary' : '');
          body.appendChild(row);
        });
      },
      keys: Object.fromEntries(TOOLS.map((t, i) => [`Digit${i + 1}`, () => { this.close(); G.player.setTool(t.id); }])),
    });
  }

  openLevel(station) {
    let bubble, won = false;
    const nudge = (dx, dy) => {
      if (won) return;
      station.tilt.x = clamp(station.tilt.x + dx * 0.16 + rand(-0.025, 0.025), -1, 1);
      station.tilt.y = clamp(station.tilt.y + dy * 0.16 + rand(-0.025, 0.025), -1, 1);
      G.sfx.ratchet();
      if (Math.hypot(station.tilt.x, station.tilt.y) < 0.15) {
        won = true;
        setTimeout(() => {
          if (this.modal?.title !== '🫧 Level it') return;
          this.close();
          station.advance();
          this.toast('Bubble centered. Frame this moment.');
        }, 500);
      }
    };
    this.open({
      title: '🫧 Level it',
      build: (body) => {
        body.appendChild(el('p', '', 'Turn the feet until the bubble sits in the circle.'));
        const vial = el('div', 'vial');
        vial.appendChild(el('div', 'target'));
        bubble = el('div', 'bubble');
        vial.appendChild(bubble);
        body.appendChild(vial);
        const pad = el('div', 'pad');
        this.button(pad, '▲', () => nudge(0, -1), 'up');
        this.button(pad, '◀', () => nudge(-1, 0), 'left');
        this.button(pad, '▶', () => nudge(1, 0), 'right');
        this.button(pad, '▼', () => nudge(0, 1), 'down');
        body.appendChild(pad);
      },
      live: () => { if (bubble) bubble.style.transform = `translate(${station.tilt.x * 80}px, ${station.tilt.y * 80}px)`; },
      keys: {
        ArrowUp: () => nudge(0, -1), ArrowDown: () => nudge(0, 1), ArrowLeft: () => nudge(-1, 0), ArrowRight: () => nudge(1, 0),
        KeyW: () => nudge(0, -1), KeyS: () => nudge(0, 1), KeyA: () => nudge(-1, 0), KeyD: () => nudge(1, 0),
      },
    });
  }

  openCal(station) {
    const unit = station.spec.unit, need = station.job.need, sections = station.spec.sections;
    let readout, checks, seal, fudge, eyes, spanLabel;
    const act = (fn) => () => { fn(); this.modal?.live?.(); };
    this.open({
      title: '⚖️ Calibration',
      build: (body) => {
        readout = el('div', 'lcd');
        body.appendChild(readout);
        checks = el('div', 'checks');
        body.appendChild(checks);
        if (station.inspector) {
          eyes = el('div', 'sym');
          body.appendChild(eyes);
        }
        const top = el('div', 'row');
        this.button(top, 'ZERO', act(() => station.zero()), 'primary');
        body.appendChild(top);
        const span = el('div', 'row');
        spanLabel = el('span', '', 'SPAN');
        span.appendChild(spanLabel);
        this.button(span, '−−', act(() => station.adjustSpan(-10)));
        this.button(span, '−', act(() => station.adjustSpan(-1)));
        this.button(span, '+', act(() => station.adjustSpan(1)));
        this.button(span, '++', act(() => station.adjustSpan(10)));
        body.appendChild(span);
        const end = el('div', 'row');
        seal = this.button(end, '✅ SEAL IT', () => { if (station.lockCal()) this.close(); }, 'primary');
        this.button(end, '🔨 Thump it', act(() => {
          if (G.player.hasBag) station.thump();
          else this.toast('The Persuader is in your toolbag. Use your forehead at your own risk.');
        }));
        fudge = this.button(end, '🤫 Tweak it till it "passes"', () => { if (station.lockCal(true)) this.close(); }, 'shady');
        body.appendChild(end);
        body.appendChild(el('p', 'kit', sections
          ? `Run ${need.toLocaleString()} lb of test load across all ${sections} sections and trim each one until it reads true. ${station.job.kit} You can also open this panel from the cart remote.`
          : `Need ${need} ${unit} of certified weight on the deck: ${station.job.kit}. Close this panel to go move weights.`));
      },
      live: () => {
        if (!readout) return;
        const c = station.calState();
        readout.textContent = `${c.r.text || ' '} ${unit}`;
        const at = c.r.ld.section;
        const rows = sections
          ? [
            [station.zeroOk, 'Zeroed with an empty deck'],
            [c.onIt, `Test load on one section: ${Math.round(c.weights)} / ${need} ${unit}`],
            ...station.secOk.map((ok, i) => [ok, `Section ${i + 1} ${ok ? 'passes' : 'not proven'}${station.asFoundSec[i] !== null ? ` (as found ${station.asFoundSec[i]})` : ''}${at === i ? '  ◀ load is here' : ''}`]),
          ]
          : [
            [station.zeroOk, 'Zeroed with an empty deck'],
            [c.onIt, `Test load on deck: ${Math.round(c.weights)} / ${need} ${unit}`],
            [c.spot, `Reads ${need} ${unit} (within one division)`],
          ];
        const html = rows.map(([ok, t]) => `<div class="${ok ? 'ok' : 'no'}">${ok ? '✔' : '✖'} ${t}</div>`).join('') + (!sections && station.asFound !== null ? `<div>As found: ${station.asFound} ${unit}</div>` : '');
        if (sections) spanLabel.textContent = at >= 0 ? `SECTION ${at + 1} TRIM` : 'TRIM (no load on a section)';
        if (checks.dataset.h !== html) { checks.innerHTML = html; checks.dataset.h = html; }
        seal.disabled = !c.ok;
        if (eyes) {
          const t = station.watching ? '👀 Inspector Dimwald is watching your every move.' : '🥪 Dimwald is absorbed in his sandwich.';
          if (eyes.textContent !== t) eyes.textContent = t;
        }
        fudge.disabled = sections
          ? !(station.zeroOk && station.asFoundSec.every((v) => v !== null)) || c.ok
          : !(c.onIt && station.zeroOk) || c.spot;
      },
      keys: {
        KeyZ: act(() => station.zero()),
        ArrowLeft: act(() => station.adjustSpan(-1)), ArrowRight: act(() => station.adjustSpan(1)),
        ArrowDown: act(() => station.adjustSpan(-10)), ArrowUp: act(() => station.adjustSpan(10)),
        Enter: () => { if (station.lockCal()) this.close(); },
      },
    });
  }

  // your notes against their story: tick what is really wrong
  openDiagnosis(station, suspects) {
    const chosen = new Set();
    this.open({
      title: '🕵️ What is REALLY wrong?',
      cls: 'wide',
      build: (body) => {
        body.appendChild(el('p', 'kit', `Office says: "${station.job.ticket}"`));
        body.appendChild(el('p', 'sym', `They say: "${station.story.lie}"`));
        const notes = el('div', 'card');
        notes.appendChild(el('h3', '', 'Your notes'));
        if (!station.notes.size) notes.appendChild(el('p', 'kit', 'You have not tested anything. Bold. Close this and go poke the J-box, indicator, power supply, cable, load cells and their pockets, check rods, printer, remote, or look under the deck.'));
        for (const [label, text] of station.notes) notes.appendChild(el('p', 'kit', `${label}: ${text}`));
        body.appendChild(notes);
        const grid = el('div', 'row');
        for (const [id, label] of suspects) {
          this.button(grid, `${chosen.has(id) ? '☑' : '☐'} ${label}`, () => {
            if (!chosen.delete(id)) chosen.add(id);
            this.refresh();
          }, chosen.has(id) ? 'primary' : '');
        }
        body.appendChild(grid);
        body.appendChild(el('p', 'kit', 'More than one thing can be broken. A wrong call costs $40.'));
        this.button(body, 'That is my diagnosis', () => {
          this.close();
          station.diagnose(chosen);
        }, 'primary', !chosen.size);
      },
    });
  }

  // the load cells, one by one, on the meter
  openCells(station, condemn) {
    const cells = station.cellReadings();
    this.open({
      title: '📏 J-box: signal from each load cell',
      cls: 'wide',
      build: (body) => {
        body.appendChild(el('p', 'kit', 'Millivolts, empty deck. End rows sit near 6, inside rows near 9 because they carry two sections. Look for the odd one out.'));
        for (let i = 0; i < cells.length; i += 2) {
          const row = el('div', 'row');
          for (const n of [i, i + 1]) {
            const text = `${cells[n].name}: ${cells[n].text} mV`;
            if (condemn) this.button(row, `${text}  ✂`, () => { this.close(); station.condemn(n); });
            else {
              const cell = el('div', 'lcd', text);
              cell.style.cssText = 'font-size:16px;min-height:0;padding:5px 10px;text-align:center';
              row.appendChild(cell);
            }
          }
          body.appendChild(row);
        }
        body.appendChild(el('p', 'kit', condemn ? 'Tap the cell you want to condemn. They cost real money, so be right.' : station.cellNote()));
        this.button(body, 'Close the lid', () => this.close(), 'primary');
      },
    });
  }

  // Tap a loose wire, then the terminal it belongs on.
  openWiring(station, wires, done) {
    const terminals = wires.map((w) => ({ label: w[0], color: w[1], hex: w[2], landed: false }));
    const loose = [...terminals].sort(() => Math.random() - 0.5);
    let sel = null, peek = false, mistakes = 0, msg = 'Pick up a wire, then tap its terminal.';
    this.open({
      title: '🪛 Termination (Tweeker work)',
      build: (body) => {
        body.appendChild(el('p', '', msg));
        const board = el('div', 'wiring');
        const left = el('div'), right = el('div');
        for (const t of terminals) {
          const b = this.button(left, t.landed ? `${t.label}  ✔` : t.label, () => {
            if (!sel) { msg = 'Grab a wire first. The Tweeker cannot terminate vibes.'; }
            else if (sel === t) {
              t.landed = true;
              sel = null;
              G.sfx.ratchet();
              msg = pick(['Snug.', 'Torqued to "yep".', 'Tweeker precision.']);
              if (terminals.every((x) => x.landed)) {
                this.close();
                done();
                return;
              }
            } else {
              mistakes++;
              sel = null;
              G.sfx.bad();
              G.sfx.splat();
              msg = pick(['*FZZT* Something smells expensive.', 'The indicator screams briefly.', 'That is not where that goes. Your eyebrows are gone.']);
              if (mistakes === 3) this.radio('Darlene', 'I can smell burnt electronics from HERE. Peek at the color code, genius.');
            }
            this.refresh();
          }, 'terminal', t.landed);
          b.style.borderLeftColor = t.landed ? t.hex : '#64748b';
        }
        for (const w of loose) {
          if (w.landed) continue;
          const b = this.button(right, `${w.color} wire`, () => { sel = w; msg = `Holding the ${w.color.toLowerCase()} wire.`; this.refresh(); }, `wire ${sel === w ? 'sel' : ''}`);
          b.style.borderRightColor = w.hex;
        }
        board.append(left, right);
        body.appendChild(board);
        this.button(body, peek ? 'Hide the color code' : 'Peek at the color code inside the lid', () => { peek = !peek; this.refresh(); });
        if (peek) body.appendChild(el('p', 'kit', terminals.map((t) => `${t.label} = ${t.color}`).join('   ·   ')));
      },
    });
  }

  openPause() {
    this.open({
      title: '⏸ On break',
      pause: true,
      build: (body) => {
        this.button(body, 'Back to work', () => this.close(), 'primary');
        this.button(body, G.sfx.muted ? '🔇 Sound is off' : '🔊 Sound is on', () => { G.sfx.setMuted(!G.sfx.muted); G.sfx.good(); this.refresh(); });
        this.button(body, G.sfx.musicOn ? '🎵 Elevator music: on' : '🎵 Elevator music: off', () => { G.sfx.setMusic(!G.sfx.musicOn); this.refresh(); });
        this.button(body, '🔔 Restart + test sound', () => {
          G.sfx.restart();
          G.sfx.good();
          G.sfx.horn();
          const state = G.sfx.ctx?.state ?? 'not supported';
          this.toast(G.sfx.muted ? 'Sound is switched off, genius.' : `Honk? If not, check the volume, silent switch and tab mute. (audio: ${state})`);
        });
        const sure = (title, text, yes, fn) => () => {
          this.close();
          this.choice(title, text, [[yes, fn], ['Never mind', () => {}]]);
        };
        if (G.game.training) this.button(body, '🎓 Skip the training job', () => { this.close(); G.game.skipTraining(); });
        this.button(body, '🔁 Restart today from 8:00', sure('Restart today?', 'Everything done since clock-in is undone, including the money.', 'Restart the day', () => G.game.restartDay()));
        this.button(body, '🆕 New career, with training', sure('Start over?', 'Day 1, $0, training job and all. Your current career is gone for good.', 'Start over', () => G.game.newCareer()));
        this.button(body, '🚐 Tow both vehicles back to the shop ($50)', () => { this.close(); G.game.tow(); });
        this.button(body, '🧍 I am stuck: walk me back to the shop', () => { this.close(); G.player.exit(); G.player.teleport(0, -8, 0); });
        body.appendChild(el('p', 'kit', 'The game saves itself every few seconds. Close it whenever you like.'));
        body.appendChild(el('h3', '', 'Controls'));
        const lines = G.input.touch
          ? ['Left thumb: move / drive', 'Right side: drag to look', 'Buttons: grab, throw, jump, tools, orders', 'GET OUT while rolling = bail out. Park brake on hills. Latch Big Tammy\'s load locks.']
          : ['WASD move · Mouse look · SHIFT run · SPACE jump · C crouch', 'E grab / use · Q throw (hold) · Scroll rotates what you hold', 'T toolbag · 1-9 pick tool · TAB work orders · V coffee', 'Driving: R engine · F gear · SPACE parking brake · H horn · L lights · N music · G reel winch · E get out', 'E while rolling = bail out · set the park brake on hills · latch Big Tammy\'s load locks (side door)'];
        for (const l of lines) body.appendChild(el('p', '', l));
      },
    });
  }

  invoice(title, lines, total, stars, extra) {
    this.open({
      title,
      build: (body) => {
        for (const [what, amt] of lines) {
          const row = el('div', 'item line');
          row.appendChild(el('span', '', what));
          row.appendChild(el('b', amt < 0 ? 'neg' : '', `${amt < 0 ? '−' : ''}$${Math.abs(amt)}`));
          body.appendChild(row);
        }
        const t = el('div', 'item line total');
        t.appendChild(el('span', '', 'TOTAL'));
        t.appendChild(el('b', '', `$${total}`));
        body.appendChild(t);
        if (stars) body.appendChild(el('div', 'stars', '★'.repeat(stars) + '☆'.repeat(5 - stars)));
        for (const x of extra) body.appendChild(el('p', 'kit', x));
        this.button(body, 'Bill it', () => this.close(), 'primary');
      },
    });
  }
}

export { WEIGHT_NAMES };
