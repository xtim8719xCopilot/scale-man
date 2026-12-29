// All sound is synthesized: no files to load.
const VOLUME = 1.8;

// The elevator music: a very polite bossa nova that never gets anywhere.
const MUSIC_KEY = 'scaleman.music';
const STEP = 60 / 96 / 2; // one eighth note
// per bar: bass root, bass fifth, chord, eight melody notes (MIDI numbers, 0 = rest)
const BARS = [
  [48, 43, [52, 55, 59, 62], [76, 0, 0, 79, 0, 0, 83, 0]], // Cmaj7
  [45, 52, [55, 60, 64, 69], [81, 0, 0, 0, 76, 0, 0, 0]], // Am7
  [50, 45, [53, 57, 60, 64], [77, 0, 0, 81, 0, 0, 84, 0]], // Dm7
  [43, 50, [53, 57, 59, 64], [83, 0, 81, 0, 79, 0, 0, 0]], // G13
  [52, 47, [55, 59, 62, 66], [79, 0, 0, 83, 0, 0, 86, 0]], // Em9
  [45, 52, [55, 61, 64, 66], [85, 0, 0, 0, 81, 0, 0, 0]], // A13
  [50, 45, [53, 57, 60, 64], [84, 0, 81, 0, 77, 0, 0, 76]], // Dm7
  [43, 50, [53, 57, 59, 64], [74, 0, 0, 0, 0, 0, 0, 0]], // G13
];

// What each machine sounds like: two oscillators through a muffler, a wobble and some hiss.
const MOTORS = {
  // Bertha: a tired little gas engine that lopes and putters
  van: { waves: ['sawtooth', 'square'], ratio: 0.505, hz: 58, perSpeed: 5, rev: 18, muffler: 850, vol: 0.065, wobble: 'sine', chug: 9, chugUp: 0.9, depth: 0.8, hiss: 0.006, hissHz: 1800 },
  // Big Tammy: a deep diesel with injector clatter
  truck: { waves: ['sawtooth', 'sawtooth'], ratio: 1.03, hz: 36, perSpeed: 2.8, rev: 10, muffler: 560, vol: 0.13, wobble: 'sawtooth', chug: 7, chugUp: 0.6, depth: 1.1, hiss: 0.1, hissHz: 900 },
  // forklift: a tinny, over-caffeinated propane buzz
  forklift: { waves: ['square', 'square'], ratio: 1.51, hz: 92, perSpeed: 16, rev: 24, muffler: 1300, vol: 0.022, wobble: 'sine', chug: 26, chugUp: 4, depth: 0.5, hiss: 0.012, hissHz: 3000 },
  // weight cart: electric motor whine that climbs with speed
  cart: { waves: ['sine', 'triangle'], ratio: 2.01, hz: 210, perSpeed: 165, rev: 0, muffler: 4000, vol: 0.055, wobble: 'sine', chug: 30, chugUp: 14, depth: 0.25, hiss: 0.004, hissHz: 5000, idle: 0.3 },
  // the pump behind anything that lifts, swings or creeps: whine plus fluid rushing
  hydraulic: { waves: ['sawtooth', 'triangle'], ratio: 3.02, hz: 118, perSpeed: 14, rev: 0, muffler: 950, vol: 0.04, wobble: 'sine', chug: 44, chugUp: 0, depth: 0.3, hiss: 0.075, hissHz: 2400 },
};

export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicOn = true;
    try { this.musicOn = localStorage.getItem(MUSIC_KEY) !== 'off'; } catch { /* private browsing */ }
    this.musicT = 0;
    this.musicStep = 0;
    this.stale = false; // the audio engine has stopped working and wants replacing
    this.clock = 0;
    this.stuckFor = 0;
    // headphones in or out can leave the old engine playing to nobody
    navigator.mediaDevices?.addEventListener?.('devicechange', () => { this.stale = true; });
  }

  // throw the audio engine away; the next unlock() builds a fresh one
  restart() {
    const old = this.ctx;
    this.ctx = null;
    this.stale = false;
    this.stuckFor = this.musicT = this.clock = 0;
    old?.close().catch(() => {});
    this.unlock();
  }

  unlock() {
    // iPhones: without this the ring/silent switch mutes the whole game
    if (navigator.audioSession) try { navigator.audioSession.type = 'playback'; } catch { /* older Safari */ }
    if (this.ctx && (this.stale || this.ctx.state === 'closed')) { this.restart(); return; }
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      try {
        this.ctx = new C();
      } catch {
        return;
      }
      // the browser says this when the sound card gives up
      this.ctx.onerror = () => { this.stale = true; };
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : VOLUME;
      // squash the peaks so loud can't turn into crunchy
      const squash = this.ctx.createDynamicsCompressor();
      squash.threshold.value = -10;
      squash.ratio.value = 12;
      squash.attack.value = 0.003;
      this.master.connect(squash);
      squash.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.gain.value = 0;
      this.music.connect(this.master);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      this.rigs = {};
      for (const [name, def] of Object.entries(MOTORS)) this.rigs[name] = this.motorRig(def);
    }
    // 'suspended', or 'interrupted' on iOS after a call or app switch
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  motorRig(def) {
    const c = this.ctx;
    const gain = (v) => { const g = c.createGain(); g.gain.value = v; return g; };
    const filter = (type, hz) => { const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; return f; };
    const osc = def.waves.map((type) => { const o = c.createOscillator(); o.type = type; o.frequency.value = def.hz; return o; });
    const muffler = filter('lowpass', def.muffler);
    const voice = gain(def.vol);
    const chug = gain(1 - def.depth / 2);
    const lfo = c.createOscillator();
    lfo.type = def.wobble;
    lfo.frequency.value = def.chug;
    const amount = gain(def.depth / 2);
    lfo.connect(amount);
    amount.connect(chug.gain);
    const air = c.createBufferSource();
    air.buffer = this.noiseBuf;
    air.loop = true;
    const band = filter('bandpass', def.hissHz);
    const hiss = gain(def.hiss);
    const out = gain(0);
    for (const o of osc) o.connect(muffler);
    muffler.connect(voice);
    voice.connect(chug);
    air.connect(band);
    band.connect(hiss);
    hiss.connect(chug);
    chug.connect(out);
    out.connect(this.master);
    for (const n of [...osc, lfo, air]) n.start();
    return { def, osc, lfo, out };
  }

  // m: { voice, speed, gas, hydraulic, reverse, far } or null for quiet
  motors(dt, t, m) {
    for (const [name, rig] of Object.entries(this.rigs)) {
      const d = rig.def;
      const pump = name === 'hydraulic';
      const on = !this.muted && !!m && (pump ? m.hydraulic > 0 : m.voice === name);
      const speed = on && Number.isFinite(m.speed) ? m.speed : 0; // one bad number would mute everything
      let level = on ? (m.far ? 0.2 : 1) : 0;
      if (on && pump) level *= m.hydraulic;
      if (on && speed < 0.15) level *= d.idle ?? 1;
      rig.out.gain.setTargetAtTime(level, t, pump ? 0.05 : 0.1);
      // parked low while silent, so it spins up when it starts
      const hz = on ? d.hz + speed * d.perSpeed + (m.gas > 0.1 ? d.rev : 0) : d.hz * 0.7;
      rig.osc[0].frequency.setTargetAtTime(hz, t, 0.09);
      rig.osc[1].frequency.setTargetAtTime(hz * d.ratio, t, 0.09);
      rig.lfo.frequency.setTargetAtTime(d.chug + speed * d.chugUp, t, 0.1);
    }

    // back-up beeper
    if (m?.reverse && !m.far) {
      this.beepT = (this.beepT ?? 0) - dt;
      if (this.beepT <= 0) {
        this.beepT = 0.8;
        this.tone(1150, 0.35, 'square', 0.07);
      }
    } else this.beepT = 0;

    // hydraulics let out a sigh when they stop
    const pumping = !!m?.hydraulic;
    if (this.pumping && !pumping && m) this.noise(0.3, 0.14, 2100);
    this.pumping = pumping;
  }

  // one-off lift, for things that move by themselves
  hydraulic() { this.tone(118, 1, 'sawtooth', 0.12, 205); this.tone(356, 1, 'triangle', 0.08, 620); this.noise(1, 0.12, 2400); }
  airBrake() { this.noise(0.55, 0.35, 3600); this.noise(0.2, 0.2, 1200); }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.value = m ? 0 : VOLUME;
  }

  tone(freq, dur = 0.12, type = 'sine', vol = 0.3, slide = 0, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  noise(dur = 0.15, vol = 0.3, freq = 800, delay = 0, out = this.master) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 0.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(out);
    s.start(t, Math.random() * 0.5, dur + 0.02);
  }

  setMusic(on) {
    this.musicOn = on;
    try { localStorage.setItem(MUSIC_KEY, on ? 'on' : 'off'); } catch { /* not fatal */ }
  }

  note(midi, t, dur, type, vol, attack = 0.01) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(this.music);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  // one eighth note's worth of lobby
  muzak(step, t) {
    const beat = step % 8;
    const bar = Math.floor(step / 8) % BARS.length;
    const [root, fifth, chord, tune] = BARS[bar];
    if (beat === 0) this.note(root, t, STEP * 2.8, 'sine', 0.11);
    if (beat === 3) this.note(fifth, t, STEP * 0.9, 'sine', 0.06);
    if (beat === 4) this.note(fifth, t, STEP * 2.8, 'sine', 0.09);
    if (beat === 7) this.note(root, t, STEP * 0.9, 'sine', 0.05);
    // electric piano
    if ((bar % 2 ? [2, 5] : [0, 3, 6]).includes(beat)) {
      for (const m of chord) this.note(m, t, STEP * 1.9, 'triangle', 0.022, 0.02);
    }
    // the world's least excited shaker
    this.noise(0.04, beat % 2 ? 0.02 : 0.009, 7000, t - this.ctx.currentTime, this.music);
    const m = tune[beat];
    if (!m) return;
    // vibraphone first time round, then a sleepy flute
    if (Math.floor(step / 64) % 2 === 0) {
      this.note(m, t, STEP * 4, 'sine', 0.07);
      this.note(m + 12, t, STEP * 1.2, 'sine', 0.014);
    } else this.note(m - 12, t, STEP * 2.6, 'triangle', 0.055, 0.07);
  }

  // cartoon mumble, one syllable per few letters
  babble(text, pitch = 220) {
    const n = Math.min(22, Math.ceil(text.length / 5));
    for (let i = 0; i < n; i++) {
      const f = pitch * (0.8 + Math.random() * 0.55);
      this.tone(f, 0.07, 'square', 0.07, f * (0.8 + Math.random() * 0.4), i * 0.075);
    }
  }

  static() { this.noise(0.22, 0.14, 2400); this.tone(900, 0.06, 'square', 0.08, 0, 0.2); }
  thunk(v = 1) { this.tone(110, 0.14, 'sine', 0.45 * v, 45); this.noise(0.08, 0.22 * v, 300); }
  grab() { this.tone(340, 0.08, 'triangle', 0.22, 520); }
  whoosh() { this.noise(0.22, 0.25, 900); }
  beep(hi = false) { this.tone(hi ? 1320 : 880, 0.07, 'square', 0.1); }
  good() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.25, 0, i * 0.08)); }
  bad() { this.tone(220, 0.25, 'sawtooth', 0.18, 180); this.tone(175, 0.45, 'sawtooth', 0.18, 90, 0.24); }
  cash() { this.noise(0.1, 0.2, 5000); this.tone(1568, 0.3, 'triangle', 0.22, 0, 0.08); this.tone(2093, 0.4, 'triangle', 0.2, 0, 0.14); }
  boing() { this.tone(180, 0.35, 'sine', 0.35, 620); }
  bonk() { this.tone(520, 0.1, 'square', 0.25, 120); this.thunk(0.8); }
  splat() { this.noise(0.25, 0.3, 220); }
  moo() { this.tone(150, 0.3, 'sawtooth', 0.22, 190); this.tone(190, 0.8, 'sawtooth', 0.22, 105, 0.28); }
  meow() { this.tone(520, 0.18, 'sawtooth', 0.14, 900); this.tone(900, 0.35, 'sawtooth', 0.14, 380, 0.16); }
  quack() { this.tone(420, 0.1, 'sawtooth', 0.2, 260); this.tone(400, 0.14, 'sawtooth', 0.2, 230, 0.13); }
  chitter() { for (let i = 0; i < 7; i++) this.tone(900 + Math.random() * 700, 0.04, 'square', 0.1, 0, i * 0.05); }
  horn(kind) {
    if (kind === 'truck') for (const [f, v] of [[155, 0.28], [196, 0.22], [233, 0.16]]) this.tone(f, 0.95, 'sawtooth', v); // air horn
    else if (kind === 'van') { this.tone(587, 0.13, 'square', 0.16); this.tone(587, 0.22, 'square', 0.16, 0, 0.19); } // meep meep
    else { this.tone(330, 0.45, 'square', 0.2); this.tone(415, 0.45, 'square', 0.2); }
  }
  crank(kind) {
    const diesel = kind === 'truck';
    for (let i = 0; i < (diesel ? 5 : 6); i++) {
      const at = i * (diesel ? 0.17 : 0.11);
      this.tone(diesel ? 46 : 70, diesel ? 0.13 : 0.08, 'sawtooth', diesel ? 0.4 : 0.3, diesel ? 72 : 110, at);
      this.noise(diesel ? 0.09 : 0.05, 0.14, diesel ? 300 : 500, at);
    }
  }
  ratchet() { for (let i = 0; i < 3; i++) this.noise(0.03, 0.25, 3200, i * 0.05); }

  update(dt, engine) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // "running" with a clock that will not move is a dead engine
    this.stuckFor = this.ctx.state === 'running' && t === this.clock ? this.stuckFor + dt : 0;
    this.clock = t;
    if (this.stuckFor > 1.5) this.stale = true;
    this.motors(dt, t, engine.motor);

    // elevator music, booked a quarter second ahead so a slow frame can't make it stumble
    this.music.gain.setTargetAtTime(this.musicOn ? 0.45 : 0, t, 0.15);
    if (!this.musicOn || this.muted || this.ctx.state !== 'running') return;
    if (this.musicT < t) this.musicT = t + 0.05; // first note, or back from a hidden tab
    while (this.musicT < t + 0.25) {
      this.muzak(this.musicStep++, this.musicT);
      this.musicT += STEP;
    }
  }
}
