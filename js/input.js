// Keyboard + mouse on desktop, thumbstick + buttons on phones.
const KEYS = {
  KeyE: 'use', KeyQ: 'throw', Space: 'jump', ShiftLeft: 'sprint', ShiftRight: 'sprint',
  KeyC: 'crouch', ControlLeft: 'crouch', KeyR: 'engine', KeyF: 'gear', KeyH: 'horn',
  KeyL: 'lights', KeyG: 'winch', Tab: 'jobs', KeyJ: 'jobs', KeyN: 'radio',
  KeyP: 'pause', Escape: 'pause', KeyT: 'tools', KeyV: 'coffee',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.codes = new Set();
    this.codeHits = [];
    this.lookX = 0;
    this.lookY = 0;
    this.scroll = 0;
    this.stick = { x: 0, y: 0 };
    this.touch = window.matchMedia('(pointer: coarse)').matches;
    this.active = false; // true while the player is actually playing
    this.locked = false;
    this.drag = null;
    this.lockFailed = false;
    this.wantLock = false; // the browser grants capture late, so remember what we last asked for

    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.codes.add(e.code);
      this.codeHits.push(e.code);
      const a = KEYS[e.code];
      if (a) this.set(a, true);
    });
    addEventListener('keyup', (e) => {
      this.codes.delete(e.code);
      const a = KEYS[e.code];
      if (a) this.set(a, false);
    });
    addEventListener('blur', () => { this.codes.clear(); this.held.clear(); });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      // granted after a popup had already asked for the mouse back: give it straight back
      if (this.locked && !this.wantLock) { document.exitPointerLock(); return; }
      if (!this.locked && this.active && this.wasLocked) this.onUnlock?.();
      this.wasLocked = this.locked;
    });

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' || !this.active) return;
      if (this.locked) {
        this.set(e.button === 2 ? 'horn' : 'use', true);
      } else {
        this.lock();
        this.drag = { x: e.clientX, y: e.clientY, moved: 0 };
      }
    });
    addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch') return;
      if (this.drag && !this.locked && this.drag.moved < 6) { this.set('use', true); this.set('use', false); }
      this.drag = null;
      this.held.delete('use');
      this.held.delete('horn');
    });
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch' || !this.active) return;
      if (this.locked) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
      } else if (this.drag) {
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        this.drag.x = e.clientX;
        this.drag.y = e.clientY;
        this.drag.moved += Math.abs(dx) + Math.abs(dy);
        this.lookX += dx * 1.8;
        this.lookY += dy * 1.8;
      }
    });
    addEventListener('wheel', (e) => { if (this.active) this.scroll += Math.sign(e.deltaY); }, { passive: true });

    this.setupTouch();
  }

  lock() {
    this.wantLock = true;
    if (this.touch || this.lockFailed || !this.canvas.requestPointerLock) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p?.catch) p.catch(() => {});
    } catch {
      this.lockFailed = true;
    }
  }

  unlock() {
    this.wantLock = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  set(action, down) {
    if (down) {
      if (!this.held.has(action)) this.pressed.add(action);
      this.held.add(action);
    } else {
      if (this.held.has(action)) this.released.add(action);
      this.held.delete(action);
    }
  }

  setupTouch() {
    const stickZone = document.getElementById('stickZone');
    const lookZone = document.getElementById('lookZone');
    const base = document.getElementById('stickBase');
    const knob = document.getElementById('stickKnob');
    let stickId = null, origin = null, lookId = null, last = null;

    const moveStick = (e) => {
      let dx = e.clientX - origin.x, dy = e.clientY - origin.y;
      const len = Math.hypot(dx, dy), max = 55;
      if (len > max) { dx *= max / len; dy *= max / len; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.stick.x = dx / max;
      this.stick.y = -dy / max;
    };
    const endStick = (e) => {
      if (e.pointerId !== stickId) return;
      stickId = null;
      this.stick.x = this.stick.y = 0;
      knob.style.transform = '';
      base.style.left = '';
      base.style.top = '';
    };
    stickZone.addEventListener('pointerdown', (e) => {
      if (stickId !== null) return;
      stickId = e.pointerId;
      stickZone.setPointerCapture(e.pointerId);
      origin = { x: e.clientX, y: e.clientY };
      const r = stickZone.getBoundingClientRect();
      base.style.left = `${e.clientX - r.left - 65}px`;
      base.style.top = `${e.clientY - r.top - 65}px`;
      moveStick(e);
    });
    stickZone.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
    stickZone.addEventListener('pointerup', endStick);
    stickZone.addEventListener('pointercancel', endStick);

    lookZone.addEventListener('pointerdown', (e) => {
      if (lookId !== null) return;
      lookId = e.pointerId;
      lookZone.setPointerCapture(e.pointerId);
      last = { x: e.clientX, y: e.clientY };
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== lookId) return;
      this.lookX += (e.clientX - last.x) * 2.4;
      this.lookY += (e.clientY - last.y) * 2.4;
      last = { x: e.clientX, y: e.clientY };
    });
    const endLook = (e) => { if (e.pointerId === lookId) lookId = null; };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);

    for (const b of document.querySelectorAll('[data-act]')) {
      const a = b.dataset.act;
      const up = () => { this.set(a, false); b.classList.remove('down'); };
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        b.classList.add('down');
        this.set(a, true);
      });
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
    }
  }

  // movement axes: x = strafe/steer (right +), y = forward/gas
  axes() {
    let x = this.stick.x, y = this.stick.y;
    const c = this.codes;
    if (c.has('KeyW') || c.has('ArrowUp')) y += 1;
    if (c.has('KeyS') || c.has('ArrowDown')) y -= 1;
    if (c.has('KeyD') || c.has('ArrowRight')) x += 1;
    if (c.has('KeyA') || c.has('ArrowLeft')) x -= 1;
    const len = Math.max(1, Math.hypot(x, y));
    return { x: x / len, y: y / len };
  }

  hit(a) { return this.pressed.has(a); }
  down(a) { return this.held.has(a); }

  endFrame() {
    this.pressed.clear();
    this.released.clear();
    this.codeHits.length = 0;
    this.lookX = this.lookY = 0;
    this.scroll = 0;
  }
}
