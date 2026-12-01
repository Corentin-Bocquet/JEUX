// Outils d'affichage partagés par les vues billard, footpichenette et airhockey :
// toile qui s'adapte à l'écran, lecture des images d'une simulation, geste « lance-pierre », petits sons de choc.
import { prefs } from "../../ui.js";

// ---------------------------------------------------------------- toile
// ratio = hauteur / largeur du dessin ; reserve = place à laisser sous la toile (px)
export function makeCanvas(root, el, canvas, ratio, { maxW = 480, reserve = 150, minW = 240 } = {}) {
  const g = canvas.getContext("2d");
  const size = { W: 300, H: 300 * ratio, dpr: 1 };
  const fit = () => {
    const availW = Math.max(minW, Math.min(maxW, (root.clientWidth || 360) - 8));
    const top = canvas.getBoundingClientRect().top + (window.scrollY || 0);
    const availH = Math.max(320, (window.innerHeight || 800) - Math.max(0, Math.min(top, 260)) - reserve);
    let W = availW, H = Math.round(W * ratio);
    if (H > availH) { H = Math.round(availH); W = Math.round(H / ratio); }
    if (W < minW) { W = minW; H = Math.round(W * ratio); }
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    size.W = W; size.H = H; size.dpr = dpr;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px"; canvas.style.height = H + "px";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  fit();
  return { g, size, fit };
}

// ---------------------------------------------------------------- lecture d'une simulation
// frames : images à 60 i/s. draw(i, f) dessine l'image i. Renvoie { skip() } pour finir tout de suite.
export function playFrames(n, draw, done, { pre = 0, preDraw } = {}) {
  let raf = 0, t0 = 0, ended = false;
  const end = () => { if (ended) return; ended = true; cancelAnimationFrame(raf); draw(n - 1); done && done(); };
  const step = (t) => {
    if (ended) return;
    if (!t0) t0 = t;
    const el = t - t0;
    if (el < pre) { preDraw && preDraw(el / pre); raf = requestAnimationFrame(step); return; }
    const i = Math.floor(((el - pre) / 1000) * 60);
    if (i >= n - 1) { end(); return; }
    draw(i);
    raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return { skip: end, get ended() { return ended; } };
}

// ---------------------------------------------------------------- sons de choc (respectent le réglage du son)
let ac = null;
export function knockSound(kind, v) {
  if (!prefs.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const t = ac.currentTime;
    const vol = Math.min(0.16, 0.02 + v * 0.03);
    const o = ac.createOscillator(), gn = ac.createGain();
    const f = kind === "b" ? 1900 + Math.random() * 500 : kind === "w" ? 240 : kind === "puck" ? 1200 : 700;
    o.type = kind === "w" ? "sine" : "triangle";
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.05);
    gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "w" ? 0.09 : 0.05));
    o.connect(gn).connect(ac.destination);
    o.start(t); o.stop(t + 0.12);
  } catch {}
}
// joue les chocs d'une image (ev.knocks) en limitant le débit
export function knocksAt(knocks, frame, kindMap) {
  for (const k of knocks) if (k.f === frame) knockSound(kindMap ? kindMap(k.k) : k.k, k.v);
}

// ---------------------------------------------------------------- geste « lance-pierre »
// opts.start(p) -> objet saisi ou null ; opts.move(grab, pull) ; opts.release(grab, pull) ; opts.cancel()
// pull : { dx, dy } vecteur (px) de l'endroit où le doigt s'est posé vers sa position actuelle.
export function slingshot(canvas, opts) {
  let grab = null, p0 = null, id = null;
  const rel = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e) => {
    if (grab) return;
    const p = rel(e);
    const gb = opts.start(p);
    if (!gb) return;
    grab = gb; p0 = gb.anchor || p; id = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
    opts.move(grab, { dx: p.x - p0.x, dy: p.y - p0.y, x: p.x, y: p.y });
  };
  const move = (e) => {
    if (!grab || e.pointerId !== id) return;
    const p = rel(e);
    opts.move(grab, { dx: p.x - p0.x, dy: p.y - p0.y, x: p.x, y: p.y });
  };
  const up = (e) => {
    if (!grab || e.pointerId !== id) return;
    const p = rel(e);
    const gb = grab; grab = null;
    opts.release(gb, { dx: p.x - p0.x, dy: p.y - p0.y, x: p.x, y: p.y });
  };
  const cancel = () => { if (grab) { grab = null; opts.cancel && opts.cancel(); } };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel);
  return { cancel, get active() { return !!grab; } };
}

// couleur de puissance : vert -> jaune -> rouge
export function powerColor(p) {
  const h = 130 - Math.max(0, Math.min(1, p)) * 130;
  return `hsl(${h} 90% 55%)`;
}

// flèche épaisse
export function arrow(g, x0, y0, x1, y1, w, color) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy);
  if (L < 2) return;
  const ux = dx / L, uy = dy / L, hl = Math.min(L * 0.5, w * 2.6);
  g.save();
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = w; g.lineCap = "round";
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - ux * hl * 0.8, y1 - uy * hl * 0.8); g.stroke();
  g.beginPath(); g.moveTo(x1, y1);
  g.lineTo(x1 - ux * hl - uy * w * 1.5, y1 - uy * hl + ux * w * 1.5);
  g.lineTo(x1 - ux * hl + uy * w * 1.5, y1 - uy * hl - ux * w * 1.5);
  g.closePath(); g.fill();
  g.restore();
}

// rectangle arrondi
export function rr(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
}
