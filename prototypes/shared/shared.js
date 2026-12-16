// Throwaway prototype helpers. Not product code.
import * as THREE from 'three';

export const HEX = { ink: '#0b0b10', orange: '#ff5a1f', lime: '#c8ff2e', blue: '#2f5bff', paper: '#f2ebdd' };
export const C = Object.fromEntries(Object.entries(HEX).map(([k, v]) => [k, new THREE.Color(v)]));
export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

const params = new URLSearchParams(location.search);
export const FREEZE = params.has('freeze') ? Number(params.get('freeze')) : null; // hold the warp at this progress
export const AUTO = params.has('auto'); // dive into a star by itself after a beat

export const ROOT = 'Moon';
const BATCHES = [
  ['Tides', 'Far side of the Moon', 'Apollo 11', 'Lunar calendar', 'Selenography', 'Tidal locking'],
  ['Spring tide', 'Bay of Fundy', 'Tidal power', 'Amphidromic point', 'King tide', 'Rance Tidal Power Station'],
  ['Ocean current', 'Gulf Stream', 'Thermohaline circulation', 'Ekman spiral', 'Rogue wave', 'Kuroshio Current'],
  ['Moon illusion', 'Lunar phase', 'Supermoon', 'Earthshine', 'Blue moon', 'Harvest moon'],
];
let batch = 1;
export const firstSix = () => BATCHES[0];
export const nextSix = () => BATCHES[batch++ % BATCHES.length];

export const ease = {
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutQuint: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2),
};
export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const span = (t, a, b) => clamp01((t - a) / (b - a)); // where t sits between a and b

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

function grainURL(size = 192) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random();
    const light = v > 0.5;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = light ? 242 : 0;
    img.data[i + 3] = Math.floor(Math.abs(v - 0.5) * 2 * 120);
  }
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

export function mountChrome({ letter, name, idea }) {
  const grain = document.createElement('div');
  grain.className = 'grain';
  grain.style.backgroundImage = `url(${grainURL()})`;
  if (REDUCED) grain.style.animation = 'none';
  const tl = document.createElement('div');
  tl.className = 'hud hud--tl';
  tl.innerHTML = `Prototype <b>${letter}</b><span class="name">${name}</span>`;
  const tr = document.createElement('div');
  tr.className = 'hud hud--tr';
  tr.innerHTML = `${idea}<br><span data-fps>— fps</span>`;
  const bl = document.createElement('div');
  bl.className = 'hud hud--bl';
  bl.textContent = 'Click a star to dive · drag to orbit · scroll to zoom';
  document.body.append(grain, tl, tr, bl);
  startFps(tr.querySelector('[data-fps]'));
}

function startFps(out) {
  const deltas = [];
  let last = performance.now();
  let shown = 0;
  function frame(now) {
    deltas.push(now - last);
    if (deltas.length > 240) deltas.shift();
    last = now;
    if (now - shown > 500) {
      shown = now;
      const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      out.textContent = `${Math.round(1000 / avg)} fps`;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  window.__fps = () => {
    const sorted = [...deltas].sort((a, b) => b - a);
    const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
    return { frames: deltas.length, avgFps: +(1000 / avg).toFixed(1), worstMs: +sorted[0].toFixed(1), p95Ms: +sorted[Math.floor(sorted.length * 0.05)].toFixed(1) };
  };
  window.__fpsReset = () => (deltas.length = 0);
}

/** HTML labels that track stars. Each is a real button, so it is clickable and focusable. */
export function labelLayer(onPick) {
  const root = document.createElement('div');
  root.className = 'labels';
  document.body.append(root);
  const els = new Map();
  const v = new THREE.Vector3();
  return {
    set(id, text, current = false) {
      let el = els.get(id);
      if (!el) {
        el = document.createElement('button');
        el.className = 'lbl';
        el.addEventListener('click', () => onPick(id));
        root.append(el);
        els.set(id, el);
      }
      el.textContent = text;
      el.classList.toggle('lbl--current', current);
    },
    clear() {
      els.forEach((el) => el.remove());
      els.clear();
    },
    /** items: [{ id, pos: Vector3, alpha }] */
    update(camera, items) {
      const w = innerWidth, h = innerHeight;
      for (const it of items) {
        const el = els.get(it.id);
        if (!el) continue;
        v.copy(it.pos).project(camera);
        const behind = v.z > 1;
        const x = (v.x * 0.5 + 0.5) * w + 6;
        const y = (-v.y * 0.5 + 0.5) * h - 13;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        el.style.opacity = behind ? 0 : it.alpha.toFixed(2);
        el.style.visibility = behind || it.alpha < 0.05 ? 'hidden' : 'visible';
      }
    },
  };
}

/** The title slam. Resolves when it has left the screen. */
export function slam(text, { hold = 720, onImpact } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'slam';
  const stack = document.createElement('div');
  stack.className = 'slam__stack';
  const layers = ['blue', 'lime', 'top'].map((k) => {
    const l = document.createElement('div');
    l.className = `slam__layer slam__layer--${k}`;
    l.textContent = text;
    stack.append(l);
    return l;
  });
  wrap.append(stack);
  document.body.append(wrap);

  if (REDUCED) {
    const a = stack.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: 'both' });
    return a.finished
      .then(() => wait(hold))
      .then(() => stack.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, fill: 'both' }).finished)
      .then(() => wrap.remove());
  }

  const hit = stack.animate(
    [
      { transform: 'scale(3.1)', opacity: 0 },
      { transform: 'scale(1)', opacity: 1 },
    ],
    { duration: 230, easing: 'cubic-bezier(.7,0,1,.5)', fill: 'both' },
  );
  return hit.finished
    .then(() => {
      onImpact?.();
      wrap.animate(
        [
          { transform: 'translate(0,0)' }, { transform: 'translate(-7px,4px)' }, { transform: 'translate(6px,-5px)' },
          { transform: 'translate(-4px,-2px)' }, { transform: 'translate(2px,3px)' }, { transform: 'translate(0,0)' },
        ],
        { duration: 240, easing: 'linear' },
      );
      layers[0].animate([{ transform: 'translate(16px,10px)' }, { transform: 'translate(4px,3px)' }], { duration: 460, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' });
      layers[1].animate([{ transform: 'translate(-14px,-8px)' }, { transform: 'translate(-3px,-2px)' }], { duration: 460, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both' });
      return wait(FREEZE !== null ? 1e9 : hold);
    })
    .then(() => stack.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.92)' }], { duration: 380, easing: 'cubic-bezier(.4,0,1,1)', fill: 'both' }).finished)
    .then(() => wrap.remove());
}

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Picks the nearest star to a pointer, in screen space. */
export function pickNearest(camera, points, x, y, maxPx = 26) {
  const v = new THREE.Vector3();
  let best = null, bestD = maxPx;
  for (const p of points) {
    v.copy(p.pos).project(camera);
    if (v.z > 1) continue;
    const sx = (v.x * 0.5 + 0.5) * innerWidth, sy = (-v.y * 0.5 + 0.5) * innerHeight;
    const d = Math.hypot(sx - x, sy - y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/** Click that was not a drag. */
export function onTap(el, fn) {
  let sx = 0, sy = 0, t = 0;
  el.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; t = performance.now(); });
  el.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - sx, e.clientY - sy) < 6 && performance.now() - t < 500) fn(e.clientX, e.clientY);
  });
}

export function makeRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(C.ink, 1);
  renderer.domElement.className = 'gl';
  document.body.prepend(renderer.domElement);
  return renderer;
}
