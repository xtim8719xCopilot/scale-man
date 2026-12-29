// Cartoon rendering helpers: toon materials, chunky shapes, outlines, painted signs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const ramp = new THREE.DataTexture(new Uint8Array([110, 175, 235, 255]), 4, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

const mats = new Map();
export function mat(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color, gradientMap: ramp }));
  return mats.get(color);
}

export const inkMat = new THREE.MeshBasicMaterial({ color: 0x2a1a12, side: THREE.BackSide });

export function outline(mesh, t = 0.028) {
  const g = mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const size = g.boundingBox.getSize(new THREE.Vector3());
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  const o = new THREE.Mesh(g, inkMat);
  o.scale.set(1 + (2 * t) / Math.max(size.x, 0.05), 1 + (2 * t) / Math.max(size.y, 0.05), 1 + (2 * t) / Math.max(size.z, 0.05));
  o.position.set(c.x * (1 - o.scale.x), c.y * (1 - o.scale.y), c.z * (1 - o.scale.z));
  mesh.add(o);
  return mesh;
}

function place(parent, mesh, x, y, z, ink) {
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (ink) outline(mesh, ink === true ? 0.028 : ink);
  if (parent) parent.add(mesh);
  return mesh;
}

const geoCache = new Map();
function cached(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}

export function box(parent, w, h, d, color, x = 0, y = 0, z = 0, ink = true, round = 0.18) {
  const r = Math.min(w, h, d) * round;
  const g = cached(`b${w},${h},${d},${r}`, () => (r > 0.008 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d)));
  return place(parent, new THREE.Mesh(g, mat(color)), x, y, z, ink);
}

export function ball(parent, r, color, x = 0, y = 0, z = 0, ink = true) {
  const g = cached(`s${r}`, () => new THREE.SphereGeometry(r, 18, 14));
  return place(parent, new THREE.Mesh(g, mat(color)), x, y, z, ink);
}

export function cyl(parent, rt, rb, h, color, x = 0, y = 0, z = 0, ink = true, seg = 16) {
  const g = cached(`c${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
  return place(parent, new THREE.Mesh(g, mat(color)), x, y, z, ink);
}

export function capsule(parent, r, len, color, x = 0, y = 0, z = 0, ink = true) {
  const g = cached(`k${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 6, 14));
  return place(parent, new THREE.Mesh(g, mat(color)), x, y, z, ink);
}

export function group(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (parent) parent.add(g);
  return g;
}

// Big wobbly cartoon eye. Faces +Z.
export function eye(parent, x, y, z, r = 0.11) {
  const white = ball(parent, r, 0xffffff, x, y, z);
  const pupil = ball(white, r * 0.45, 0x1b1210, (Math.random() - 0.5) * r * 0.5, (Math.random() - 0.5) * r * 0.5, r * 0.75, false);
  return pupil;
}

// A canvas texture you can repaint: signs, scale readouts, logos.
export function painted(w, h, pxW, pxH, draw) {
  const cv = document.createElement('canvas');
  cv.width = pxW;
  cv.height = pxH;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  const repaint = (...args) => {
    ctx.clearRect(0, 0, pxW, pxH);
    draw(ctx, pxW, pxH, ...args);
    tex.needsUpdate = true;
  };
  repaint();
  return { mesh, repaint };
}

export function sign(parent, w, h, lines, bg, fg, x, y, z) {
  const p = painted(w, h, Math.round(w * 128), Math.round(h * 128), (ctx, W, H) => {
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#2a1a12';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(5, 5, W - 10, H - 10, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lh = (H - 24) / lines.length;
    lines.forEach((t, i) => {
      let size = Math.floor(lh * (i === 0 ? 0.8 : 0.6));
      do {
        ctx.font = `900 ${size}px "Trebuchet MS", "Comic Sans MS", sans-serif`;
        size -= 2;
      } while (ctx.measureText(t).width > W - 36 && size > 8);
      ctx.fillText(t, W / 2, 12 + lh * (i + 0.5));
    });
  });
  p.mesh.position.set(x, y, z);
  if (parent) parent.add(p.mesh);
  return p.mesh;
}
