// Boot, game loop, and the working day.
import * as THREE from 'three';
import { G, RAPIER, v3, rand, pick, clamp, spawnItem, removeItem, addInteractable, syncItems, updatePuffs, puff } from './core.js';
import { box, ball, sign } from './gfx.js';
import * as M from './models.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { UI } from './ui.js';
import { buildWorld, inMud, HQ } from './world.js';
import { Player } from './player.js';
import { Vehicle, Forklift, WeightCart, isWeightKey, gearName } from './vehicles.js';
import { Station } from './station.js';
import { Raccoon } from './npcs.js';
import { CUSTOMERS, DARLENE, TRUCK_SITES, makeOrder, issuesFor } from './jobs.js';
import { snapshot, restore } from './save.js';
import { TRAINING_SITE, TRAINING_INTRO, TRAINING_DONE, trainingOrder, coach } from './tutorial.js';

const SAVE = 'scaleman.save.v1';
const DAY_START = 8 * 60, DAY_END = 17 * 60;
const MIN_PER_SEC = 0.5;

const WEIGHT_BAY = [
  ['w0', 11.3, 0.9, -15.2], ['w0', 11.6, 0.9, -15.2], ['w0', 11.9, 0.9, -15.3], ['w0', 12.2, 0.9, -15.3],
  ['w5', 12.6, 0.95, -15.2], ['w5', 13.0, 0.95, -15.2], ['w5', 10.8, 0.2, -13.6], ['w5', 11.3, 0.2, -13.6],
  ['w25', 12.2, 0.3, -13.6], ['w25', 12.8, 0.3, -13.6], ['w25', 13.4, 0.3, -13.6], ['w25', 14.0, 0.3, -13.6],
  ...Array.from({ length: 10 }, (_, i) => ['w50', 11 + (i % 5) * 0.6, 0.3, -11.6 + Math.floor(i / 5) * 0.6]),
  ['hay', 10.4, 0.35, -7.6],
  ['w500', 15.2, 0.35, -13.8], ['w500', 16.3, 0.35, -13.8],
  ['w1000', 15.0, 0.45, -11.6], ['w1000', 16.3, 0.45, -11.6], ['w1000', 17.6, 0.45, -11.6],
  ['w5000', 14.8, 0.45, -8.8], ['w5000', 15.8, 0.45, -8.8], ['w5000', 16.8, 0.45, -8.8], ['w5000', 18.3, 0.45, -8.8],
];

const isTruck = (site) => CUSTOMERS[site].kind === 'truck';
const lostFee = (wt) => (wt >= 5000 ? 600 : wt >= 500 ? 300 : wt >= 50 ? 60 : 25);

class Game {
  constructor(world) {
    this.world = world;
    this.anchors = world.anchors;
    this.jobs = [];
    this.selected = null;
    this.started = false;
    const save = this.loadSave();
    this.day = save.day;
    this.money = save.money;
    this.recent = save.recent ?? [];
    this.trained = save.trained ?? save.day > 1;
    this.pending = save.today ?? null; // a day left half finished
    this.live = false; // is there a day worth saving right now
    this.saveT = 3;
    this.marker = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.6, 4), new THREE.MeshBasicMaterial({ color: 0xfacc15, fog: false }));
    cone.rotation.x = Math.PI;
    this.marker.add(cone);
    G.scene.add(this.marker);
    this.addShop();
  }

  loadSave() {
    try {
      const s = JSON.parse(localStorage.getItem(SAVE));
      if (s && Number.isFinite(s.day) && Number.isFinite(s.money)) return s;
    } catch { /* private browsing: start fresh */ }
    return { day: 1, money: 0 };
  }

  store() {
    try {
      // until a saved day has been picked back up, leave it exactly as it was
      const today = this.pending ?? (this.live ? snapshot(this) : null);
      localStorage.setItem(SAVE, JSON.stringify({ day: this.day, money: this.money, recent: this.recent, trained: this.trained, today }));
    } catch { /* not fatal */ }
  }

  // pick up where the last visit left off; if the paperwork no longer makes sense, start the day over
  resume() {
    const saved = this.pending;
    this.pending = null;
    if (!saved) return false;
    try {
      this.startDay(true);
      restore(this, saved);
      this.live = true;
      G.ui.clearRadio();
      return true;
    } catch (err) {
      console.warn('could not restore the day', err);
      this.startDay();
      return false;
    }
  }

  // wipe today and clock in again at eight
  restartDay() {
    this.money = this.dayStartMoney ?? this.money;
    this.pending = null;
    this.live = false;
    this.startDay();
  }

  newCareer() {
    Object.assign(this, { day: 1, money: 0, trained: false, recent: [], pending: null, live: false });
    this.startDay();
    this.store();
  }

  get training() { return this.jobs.find((j) => j.station.job.training && !j.done); }

  skipTraining() {
    const job = this.training;
    if (!job) return;
    if (G.player.control) G.player.exit();
    G.player.release();
    job.station.dispose();
    this.jobs = this.jobs.filter((j) => j !== job);
    this.selected = null;
    this.trained = true;
    this.dealDay();
    this.store();
    G.ui.toast('Training skipped. Darlene has noted your confidence.');
  }

  addShop() {
    const hx = HQ.x, hz = HQ.z;
    addInteractable({
      radius: 1.9,
      pos: () => v3(hx - 3.6, 1.3, hz - 3.4),
      label: () => {
        const h = G.player.held;
        if (h) return h.partId ? `Put the ${h.label} back on the shelf` : null;
        return 'Parts shelf: load your vehicle';
      },
      use: () => {
        if (G.player.held) {
          removeItem(G.player.held);
          G.sfx.thunk(0.5);
        } else G.ui.openShelf();
      },
    });
    this.bag = M.toolbag();
    this.bag.position.set(hx + 1.6, 0.96, hz - 3.5);
    G.scene.add(this.bag);
    addInteractable({
      radius: 0.7,
      pos: () => (G.player.hasBag ? v3(0, -99, 0) : v3(hx + 1.6, 1.2, hz - 3.5)),
      label: () => (G.player.hasBag || G.player.held ? null : 'Grab your toolbag'),
      use: () => {
        G.player.hasBag = true;
        this.bag.visible = false;
        G.sfx.good();
        G.ui.toast('Toolbag slung. Press T (or 🧰) to pick a tool. The Tweeker was already in your pocket.');
      },
    });
    addInteractable({
      radius: 0.8,
      pos: () => v3(hx + 4.9, 1.4, hz - 3.6),
      label: () => (G.player.held ? null : 'Drink shop coffee'),
      use: () => this.sipCoffee(true),
    });
    addInteractable({
      radius: 1.0,
      pos: () => v3(hx + 6.7, 1.5, hz - 0.6),
      label: () => (G.player.held ? null : 'Punch out for the day'),
      use: () => {
        const open = this.owed().length;
        const soon = this.plan.length;
        if (!open && !soon) return this.endDay();
        G.ui.open({
          title: 'Punch out?',
          build: (body) => {
            const p = document.createElement('p');
            p.textContent = `${open} work order${open === 1 ? '' : 's'} still open${soon ? ' and Darlene has more coming' : ''}. Each open one costs you $75 and some dignity.`;
            body.appendChild(p);
            G.ui.button(body, 'Punch out anyway', () => { G.ui.close(); this.endDay(); }, 'shady');
            G.ui.button(body, 'Keep working', () => G.ui.close(), 'primary');
          },
        });
      },
    });
  }

  // ---------- the day ----------
  // `empty` leaves the board and the radio alone, ready for a saved day to be poured in
  startDay(empty) {
    this.live = false;
    // let go of everything first: a hoist or a hand still holding something we delete locks up the physics
    const P = G.player;
    if (P.control) P.exit();
    P.release();
    for (const j of this.jobs) j.station.dispose();
    this.jobs = [];
    this.selected = null;
    this.raccoon?.dispose();
    this.raccoon = null;
    for (const it of [...G.items]) removeItem(it);
    G.ui.clearRadio();
    if (P.hook) P.hook = null;
    P.tool = 'tweeker';
    P.setTool('hands');
    P.hasBag = false;
    this.bag.visible = true;
    P.teleport(0, -9, 0);
    P.pitch = -0.05;
    for (const m of G.machines) {
      if (m.stowed) m.unstow();
      if (m.cargo) { m.cargo = []; m.paintDeck(); }
      m.item = null;
      m.speed = 0;
      m.place(m.home.x, m.home.z, m.home.yaw);
    }
    for (const v of G.vehicles) {
      v.respawn();
      v.cargo = [];
      v.paintBed();
      v.on = false;
      v.gear = 'D';
      v.cranks = 0;
    }
    // Big Tammy starts backed up to the weight bay with the cart already aboard
    G.machines.find((m) => m.touch === 'cart').stow(G.vehicles[1], true);
    for (const [key, x, y, z] of WEIGHT_BAY) spawnItem(key === 'hay' ? M.hayBale() : M.gear(key), v3(x, y, z));

    this.clock = DAY_START;
    this.coffeeLeft = 3;
    this.lines = [];
    this.earned = 0;
    this.starList = [];
    this.pendingInspections = [];
    this.lateSaid = false;
    this.idleT = rand(70, 110);
    this.raccoonT = rand(60, 100);
    this.leftWarned = new Set();

    this.plan = [];
    this.truckT = 6;
    this.dayStartMoney = this.money;
    G.ui.setMode('foot');
    if (empty) return;
    if (!this.trained) {
      this.addOrder(trainingOrder());
      this.selected = this.jobs[0];
    } else this.dealDay();
    G.ui.radio('Darlene', this.day === 1 ? DARLENE.dayStart[0] : pick(DARLENE.dayStart));
    if (this.training) G.ui.radio('Darlene', TRAINING_INTRO);
    else if (this.day === 1) G.ui.radio('Darlene', DARLENE.firstDay);
    this.live = true;
  }

  // every truck scale, plus one little floor job to keep you humble. What is wrong with each is anybody's guess.
  dealDay(skip) {
    const trucks = TRUCK_SITES.filter((s) => s !== skip).sort(() => Math.random() - 0.5);
    const small = pick(Object.keys(CUSTOMERS).filter((s) => !isTruck(s)));
    const sites = [trucks[0], trucks[1], small, ...trucks.slice(2)];
    const used = new Set();
    const orders = sites.map((site) => {
      const options = issuesFor(site);
      const unused = options.filter((i) => !used.has(i));
      const fresh = unused.filter((i) => !this.recent.includes(i));
      const issue = pick(fresh.length ? fresh : unused.length ? unused : options);
      used.add(issue);
      this.recent = [...this.recent, issue].slice(-7);
      return [site, issue];
    });
    this.plan = orders.slice(3).map((order, i) => ({ order, at: [10 * 60 + 15, 12 * 60 + 30, 14 * 60 + 15][i] }));
    for (const order of orders.slice(0, 3)) this.addJob(order);
    this.selected = this.jobs.find((j) => !j.done);
  }

  // jobs that count against you if you punch out (bonus truck tickets do not)
  owed() { return this.jobs.filter((j) => !j.done && !j.bonus); }

  // there is always a truck scale on the board
  keepTruckJob(dt) {
    if (this.jobs.some((j) => !j.done && j.station.kind === 'truck')) { this.truckT = 6; return; }
    this.truckT -= dt;
    if (this.truckT > 0) return;
    this.truckT = 3;
    // one Darlene was saving for later comes in early instead
    const i = this.plan.findIndex((p) => isTruck(p.order[0]));
    if (i >= 0) return this.addJob(this.plan.splice(i, 1)[0].order, true);
    // otherwise a fresh ticket, at a lot you are nowhere near (so it can be reset unseen)
    const far = TRUCK_SITES.filter((s) => G.player.pos.distanceTo(this.world.sites[s].spot) > 70);
    const unused = far.filter((s) => !this.jobs.some((j) => j.id === s));
    const sites = unused.length ? unused : far;
    if (!sites.length) return;
    const site = pick(sites);
    const old = this.jobs.findIndex((j) => j.id === site);
    if (old >= 0) {
      this.jobs[old].station.dispose();
      this.jobs.splice(old, 1);
      this.leftWarned.delete(site);
    }
    this.addJob([site, pick(issuesFor(site))], true, true);
  }

  // the truck scale waiting on calibration under this machine, if any
  calTarget(m) {
    return this.jobs.find((j) => !j.done && j.station.kind === 'truck' && j.station.step === 'cal' && j.station.onDeck(m.pos, 3));
  }

  addJob([site, issue, fault, heard], urgent, bonus) {
    this.addOrder(makeOrder(site, issue, fault, heard), urgent, bonus);
  }

  addOrder(def, urgent, bonus) {
    const site = def.site;
    const station = new Station(def, this.world.sites[site], this);
    const job = { id: site, station, done: false, urgent, bonus };
    this.jobs.push(job);
    if (!this.selected || this.selected.done) this.selected = job;
    if (urgent) {
      G.sfx.static();
      G.ui.radio('Darlene', (bonus ? 'Another truck scale. There is always another truck scale. Bonus ticket, no penalty. ' : pick(DARLENE.popup)) + def.dispatch);
      G.ui.toast(`🚨 New work order: ${def.title}`);
    }
  }

  say(customer, name, text) {
    customer.talk();
    const c = Object.values(CUSTOMERS).find((x) => x.name === name);
    G.ui.radio(name, text, c?.pitch);
  }

  hasPart(id) {
    return G.vehicles.some((v) => v.cargo.includes(id)) || [...G.items].some((it) => it.partId === id);
  }

  inMud(x, z) { return inMud(x, z); }

  completeJob(station) {
    const def = station.job;
    const job = this.jobs.find((j) => j.station === station);
    job.done = true;
    const lines = def.invoice.map((l) => [...l]);
    const extra = [];
    if (station.sprung) lines.push(['Repair discovered by washing', 240]);
    if (def.blunder) lines.push([...def.blunder.line]);
    if (station.couriers) lines.push([`Dwayne "express" delivery × ${station.couriers}`, -60 * station.couriers]);
    if (station.flatter) lines.push(['Tip from Chad ("you get me, bro")', 40]);
    if (station.bonks) lines.push([`Customer struck by equipment × ${station.bonks}`, -50 * station.bonks]);
    if (station.misses) lines.push([`Wrong diagnosis × ${station.misses}`, -40 * station.misses]);
    if (station.caughtCheating) lines.push(['State inspector fine (caught mid-tweak)', -220]);
    let stars = 5 - Math.min(2, station.misses) - station.bonks - (station.elapsed > 900 ? 1 : 0) - (station.caughtCheating ? 1 : 0);
    if (station.elapsed < 360) lines.push(['Suspiciously fast service bonus', 40]);
    stars = clamp(stars, 1, 5);
    const total = lines.reduce((s, l) => s + l[1], 0);
    this.money += total;
    this.earned += total;
    this.starList.push(stars);
    extra.push(`SERVICE REPORT. Office wrote down: ${def.ticket}. Actual job: ${def.realTicket}. ${def.mixed ? 'Close enough, per the office.' : 'They matched. Nobody can explain it.'}`);
    const found = [def.cause, def.muck && def.cause !== 'packed load cells' ? `load cells buried in ${def.muck.name}` : null, station.sprung ? `${def.surprise.name}, found after washing` : null].filter(Boolean);
    if (found.length) extra.push(`Found: ${found.join('; ')}.`);
    if (station.spec.sections) extra.push(`As found by section: ${station.asFoundSec.map((v, i) => `${i + 1}: ${v ?? '?'}`).join(' · ')} lb. As left: ${station.fudged ? '"within tolerance" (ahem)' : 'all within one division'}.`);
    else if (station.asFound !== null) extra.push(`As found: ${station.asFound} ${station.spec.unit}   As left: ${station.asLeft} ${station.spec.unit}${station.fudged ? '  (ahem)' : ''}`);
    extra.push('Do not forget your test weights. They are yours, they are expensive, and they do not walk.');
    if ((station.fudged && !def.inspector) || station.flatter) this.pendingInspections.push({ t: G.time + rand(50, 100), site: def.title, caught: Math.random() < (station.fudged ? 0.6 : 0.45) });
    G.sfx.cash();
    setTimeout(() => G.ui.invoice(`🧾 ${def.title}`, lines, total, stars, extra), 1400);
    if (def.training) {
      this.trained = true;
      G.ui.radio('Darlene', TRAINING_DONE);
      this.dealDay(TRAINING_SITE);
    }
    const next = this.owed()[0];
    this.selected = next ?? this.jobs.find((j) => !j.done) ?? null;
    if (!next && !this.plan.length) setTimeout(() => G.ui.radio('Darlene', DARLENE.allDone), 2500);
    this.store();
  }

  inspect(p) {
    if (p.caught) {
      this.money -= 220;
      this.earned -= 220;
      this.lines.push([`State inspector fine (${p.site})`, -220]);
      G.sfx.bad();
      G.ui.radio('Darlene', pick(DARLENE.inspector).replace('{site}', p.site));
    } else G.ui.radio('Darlene', DARLENE.inspectorOk.replace('{site}', p.site));
  }

  endDay() {
    const lines = [...this.lines];
    const open = this.owed().length + this.plan.length;
    for (const p of this.pendingInspections) if (p.caught) lines.push([`State inspector fine (${p.site})`, -220]);
    let lost = 0, n = 0;
    for (const it of G.items) {
      if (it.type !== 'weight') continue;
      const t = it.body.translation();
      if (Math.hypot(t.x - HQ.x, t.z - HQ.z) > 30) { lost += lostFee(it.wt); n++; }
    }
    if (n) lines.push([`Certified weights abandoned in the wild × ${n}`, -lost]);
    if (open) lines.push([`Unfinished work orders × ${open}`, -75 * open]);
    const late = this.pendingInspections.filter((p) => p.caught).length * 220;
    this.money -= lost + open * 75 + late;
    this.earned -= lost + open * 75 + late;
    this.pendingInspections = [];
    // a customer you never showed up for is a one-star review
    const reviews = [...this.starList, ...Array(open).fill(1)];
    const avg = reviews.length ? Math.round(reviews.reduce((a, b) => a + b, 0) / reviews.length) : 1;
    const review = avg >= 5 ? 'Darlene: "Adequate." (This is the highest praise ever recorded.)'
      : avg >= 4 ? 'Darlene: "Not bad. I only had to apologize for you twice."'
        : avg >= 3 ? 'Darlene: "You exist. The scales mostly exist. Fine."'
          : 'Darlene: "I am updating my résumé. And yours. Yours mostly."';
    const jobsLine = [[`Jobs completed: ${this.starList.length} (net of everything)`, this.earned - lines.reduce((s, l) => s + Math.min(0, l[1]), 0)]];
    this.day++;
    this.live = false;
    this.store();
    G.ui.open({
      title: '🕔 End of day',
      pause: true,
      locked: true,
      build: (body) => {
        const add = (tag, cls, text) => {
          const e = document.createElement(tag);
          e.className = cls;
          e.textContent = text;
          body.appendChild(e);
          return e;
        };
        for (const [what, amt] of [...jobsLine, ...lines]) add('div', 'item line', `${what}:  ${amt < 0 ? '−' : ''}$${Math.abs(amt)}`);
        add('div', 'item line total', `Today: ${this.earned < 0 ? '−' : ''}$${Math.abs(this.earned)}    Career: ${this.money < 0 ? '−' : ''}$${Math.abs(this.money)}`);
        add('div', 'stars', '★'.repeat(avg) + '☆'.repeat(5 - avg));
        add('p', 'kit', review);
        G.ui.button(body, `Clock in for day ${this.day}`, () => { G.ui.close(); this.startDay(); }, 'primary');
      },
    });
  }

  sipCoffee(atShop) {
    if (!atShop && !G.player.driving) return G.ui.toast('Your coffee is in the cup holder. Where you left it.');
    if (!atShop && this.coffeeLeft <= 0) return G.ui.toast('The thermos is empty. So are you.');
    if (!atShop) this.coffeeLeft--;
    G.player.coffee = 14;
    G.sfx.boing();
    G.ui.toast(pick(['COFFEE. You can hear colors and they are all beige.', 'That was not coffee. That was a solvent. SPEED UP.', 'Your heartbeat is now a polka.']));
  }

  crash(v, jolt) {
    if (G.time - (this.crashT ?? -20) < 6) return;
    this.crashT = G.time;
    G.ui.radio('Darlene', pick(DARLENE.crash));
    // strapped loads stay put; so does the chained-down cart
    const loose = v.cargo.filter((k) => k !== 'cart' && !(v.spec.heavy && v.strapped && isWeightKey(k)));
    if (jolt > 9 && loose.length) {
      const key = pick(loose);
      v.unload(key);
      const it = spawnItem(M.gear(key), v.point(0, 1.8, -v.spec.half[2] - 0.8));
      it.body.setLinvel({ x: rand(-3, 3), y: 5, z: rand(-3, 3) }, true);
      G.ui.toast(`Your ${gearName(key)} just left the vehicle without you.`);
    }
  }

  tow() {
    this.money -= 50;
    this.lines.push(['Tow truck (from a competitor, humiliating)', -50]);
    this.earned -= 50;
    if (G.player.control) G.player.exit();
    G.player.hook = null;
    for (const v of G.vehicles) v.respawn();
    G.player.teleport(0, -8, 0);
    G.ui.radio('Darlene', 'Towed. TOWED. I will be bringing this up at your retirement party.');
  }

  clockText() {
    const m = Math.floor(this.clock);
    const h = Math.floor(m / 60);
    return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  }

  update(dt) {
    this.saveT -= dt;
    if (this.saveT <= 0) {
      this.saveT = 3;
      this.store();
    }
    // the first job runs off the clock: no pop-ups, no raccoon, no nagging
    if (this.training) {
      for (const j of this.jobs) j.station.update(dt);
      return;
    }
    this.clock += dt * MIN_PER_SEC;
    while (this.plan.length && this.clock >= this.plan[0].at) this.addJob(this.plan.shift().order, true);
    this.keepTruckJob(dt);
    if (!this.lateSaid && this.clock >= DAY_END) {
      this.lateSaid = true;
      G.ui.radio('Darlene', DARLENE.lateness);
    }
    for (let i = this.pendingInspections.length - 1; i >= 0; i--) {
      if (G.time >= this.pendingInspections[i].t) this.inspect(this.pendingInspections.splice(i, 1)[0]);
    }
    this.idleT -= dt;
    if (this.idleT <= 0) {
      this.idleT = rand(80, 140);
      G.ui.radio('Darlene', pick(DARLENE.idle));
    }
    this.raccoonT -= dt;
    if (this.raccoon?.dead) this.raccoon = null;
    if (this.raccoonT <= 0 && !this.raccoon) {
      this.raccoonT = rand(80, 150);
      const P = G.player;
      const targets = [...G.items].filter((it) => !it.held && ((it.type === 'weight' && it.wt <= 25) || it.type === 'part') && it.mesh.position.distanceTo(P.pos) < 25 && it.mesh.position.distanceTo(P.pos) > 3);
      if (targets.length && !P.control) this.raccoon = new Raccoon(pick(targets));
      else this.raccoonT = 15;
    }
    this.raccoon?.update(dt);
    for (const j of this.jobs) {
      j.station.update(dt);
      if (j.done && !this.leftWarned.has(j.id) && G.player.pos.distanceTo(j.station.site.spot) > 45) {
        this.leftWarned.add(j.id);
        const spot = j.station.site.spot;
        if ([...G.items].some((it) => it.type === 'weight' && Math.hypot(it.mesh.position.x - spot.x, it.mesh.position.z - spot.z) < 10 + (j.station.spec.sections ? j.station.spec.hz : 0))) G.ui.radio('Darlene', DARLENE.leftWeights);
      }
    }
  }

  // objective card, GPS needle and live scale read-out
  hud() {
    const obj = document.getElementById('objective');
    const nav = document.getElementById('nav');
    const scale = document.getElementById('scaleHud');
    const P = G.player;
    const j = this.selected && !this.selected.done ? this.selected : this.owed()[0] ?? this.jobs.find((x) => !x.done);
    let text, target, label;
    const lesson = this.training;
    obj.classList.toggle('coach', !!lesson);
    if (lesson) {
      const c = coach(lesson);
      text = `🎓 TRAINING\n${c.text}`;
      target = c.target;
      label = 'Next step';
    } else if (j) {
      const def = j.station.job;
      text = `${j.bonus ? 'BONUS · ' : ''}${def.title} · ${j.station.headline()}\n${j.station.objective()}`;
      if (j.bonus && !this.owed().length && !this.plan.length) text += '\n(Board is clear: punch out at the shop whenever)';
      target = j.station.site.spot;
      label = def.title;
      if (!P.hasBag) text += '\n⚠ Toolbag is on the shop bench';
    } else {
      text = this.plan.length ? 'Board is clear. Darlene is inhaling. Wait for it.' : 'All done! Punch out at the shop time clock.';
      target = v3(HQ.x, 0, HQ.z);
      label = 'Shop';
    }
    if (obj.textContent !== text) obj.textContent = text;
    const dx = target.x - P.pos.x, dz = target.z - P.pos.z;
    const dist = Math.hypot(dx, dz);
    const fwd = v3(0, 0, -1).applyQuaternion(G.camera.quaternion);
    const angle = Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z);
    document.getElementById('needle').style.transform = `rotate(${angle}rad)`;
    document.getElementById('navText').textContent = `${label} · ${Math.round(dist)} m`;
    nav.style.display = dist < 7 ? 'none' : '';
    this.marker.visible = dist > 12;
    this.marker.position.set(target.x, target.y + 8 + Math.sin(G.time * 3) * 0.5, target.z);
    this.marker.rotation.y += 0.03;

    const near = this.jobs.find((x) => x.station.installed && x.station.site.spot.distanceTo(P.pos) < 9 + (x.station.spec.sections ? x.station.spec.hz : 0));
    if (near) {
      const r = near.station.reading();
      scale.textContent = `⚖ ${r.text || '(dark)'} ${near.station.spec.unit}${r.ld.section >= 0 ? ` · section ${r.ld.section + 1}` : ''}`;
      scale.classList.add('show');
    } else scale.classList.remove('show');
    G.ui.setStats(this.clockText(), this.day, this.money);
  }
}

async function boot() {
  await RAPIER.init();
  const canvas = document.getElementById('game');
  G.input = new Input(canvas);
  G.sfx = new Sfx();
  G.ui = new UI();
  G.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  G.renderer.setPixelRatio(Math.min(devicePixelRatio, G.input.touch ? 1.5 : 2));
  G.renderer.shadowMap.enabled = true;
  G.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  G.scene = new THREE.Scene();
  G.camera = new THREE.PerspectiveCamera(72, 1, 0.08, 900);
  G.scene.add(G.camera);
  G.world = new RAPIER.World({ x: 0, y: -12, z: 0 });
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    G.renderer.setSize(w, h, false);
    G.camera.aspect = w / h;
    // keep a usable sideways view when a phone is held upright
    G.camera.fov = w < h ? 88 : 72;
    G.camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  const world = buildWorld();
  G.player = new Player();
  G.vehicles.push(new Vehicle('van', 8.5, -3, 0), new Vehicle('truck', 15.8, -0.5, 0));
  G.van = G.vehicles[0];
  G.machines.push(new Forklift(21.5, -6, -Math.PI / 2), new WeightCart(-4.5, -4, 0));
  const game = (G.game = new Game(world));
  document.body.classList.toggle('touch', G.input.touch);
  // browsers only start audio from a real tap or key, and phones are picky about which event counts
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => G.sfx.unlock(), true);
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !G.input.touch) {
      G.input.touch = true;
      document.body.classList.add('touch');
    }
  });

  function step(dt) {
    dt = Math.min(dt, 0.05);
    const ui = G.ui, input = G.input;
    const paused = !game.started || ui.modal?.pause;
    if (!paused) {
      G.time += dt;
      const n = Math.max(1, Math.ceil(dt / (1 / 60) - 0.01));
      const h = dt / n;
      G.world.timestep = h;
      for (let i = 0; i < n; i++) {
        G.player.fixed(h);
        for (const v of G.vehicles) if (G.player.control !== v) v.fixed(h, false);
        for (const m of G.machines) if (G.player.control !== m) m.fixed(h, false);
        G.world.step();
      }
      for (const v of G.vehicles) v.sync(dt);
      for (const m of G.machines) m.sync();
      syncItems(dt);
      G.player.update(dt);
      if (!ui.blocking) {
        if (input.hit('jobs')) ui.openJobs();
        if (input.hit('pause')) ui.openPause();
      }
      game.update(dt);
      updatePuffs(dt);
      game.hud();
    }
    ui.update(dt);
    world.update(G.player.pos, dt);
    // whose motor we hear: the one being driven, else any vehicle left running
    const c = G.player.control;
    const idling = G.vehicles.find((v) => v.on);
    const motor = paused ? null : c ? c.motor() : idling ? { voice: idling.kind, far: true } : null;
    G.sfx.update(dt, { motor, near: !!c });
    input.endFrame();
  }

  // a saved day is rebuilt at clock-in; until then the title screen shows an empty morning
  game.startDay(!!game.pending);
  G.ui.clearRadio();
  const keep = () => { if (game.started) game.store(); };
  addEventListener('pagehide', keep);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keep(); });

  let last = performance.now();
  function frame(now) {
    const dt = Math.max(0.001, (now - last) / 1000);
    last = now;
    step(dt);
    G.renderer.render(G.scene, G.camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const title = document.getElementById('title');
  const start = document.getElementById('start');
  start.disabled = false;
  start.textContent = game.pending ? `CONTINUE · DAY ${game.day}` : game.day > 1 ? `CLOCK IN · DAY ${game.day}` : 'CLOCK IN';
  const begin = () => {
    G.sfx.unlock();
    G.sfx.good(); // if you can't hear this, something is wrong
    title.style.display = 'none';
    const resumed = game.resume();
    game.started = true;
    G.input.active = true;
    G.input.lock();
    if (resumed) G.ui.radio('Darlene', `Right where you left off, ${game.clockText()}. I remember everything. It is a curse.`);
    else if (!game.training) G.ui.radio('Darlene', pick(DARLENE.dayStart));
    else {
      G.ui.radio('Darlene', DARLENE.dayStart[0]);
      G.ui.radio('Darlene', TRAINING_INTRO);
    }
    G.ui.setMode('foot');
  };
  start.addEventListener('click', begin);
  const reset = document.getElementById('reset');
  reset.style.display = game.day > 1 || game.pending ? '' : 'none';
  reset.addEventListener('click', () => {
    game.newCareer();
    G.ui.clearRadio();
    reset.style.display = 'none';
    start.textContent = 'CLOCK IN';
  });
  document.getElementById('menuBtn').addEventListener('click', () => G.ui.openPause());
  document.getElementById('ordersBtn').addEventListener('click', () => G.ui.openJobs());
  G.input.onUnlock = () => { if (!G.ui.blocking) G.ui.openPause(); };

  // handles for poking at the game from the console
  window.__game = {
    G,
    begin,
    tick(seconds = 1) {
      for (let t = 0; t < seconds; t += 1 / 60) step(1 / 60);
      G.renderer.render(G.scene, G.camera);
    },
    resize,
  };
}

boot().catch((err) => {
  console.error(err);
  const s = document.getElementById('start');
  if (s) s.textContent = 'Could not load the game. Reload the page.';
});

export { box, ball, sign, puff, isWeightKey };
