import { fail, rankByScore } from "../engine.js";

export const meta = {
  id: "minigolf", name: "Mini-golf", cat: "Adresse", min: 1, max: 6, turnTime: 45,
  color: "#16A34A", desc: "9 trous pleins de pièges : vise, dose ta force, rentre la balle.",
  rules: [
    "Tire la balle en arrière avec ton doigt, comme un lance-pierre : la direction et la longueur du geste règlent le coup.",
    "Relâche pour taper. Les murs font rebondir, le sable freine, les pentes dévient la balle.",
    "Dans l'eau, la balle revient à sa place et tu prends un coup de pénalité.",
    "Le moulin tourne : choisis le bon moment pour passer entre ses pales.",
    "Chacun joue un coup à son tour. Une balle trop rapide saute par-dessus le trou : vise juste et doux.",
    "Au-delà de la limite de coups, tu marques la limite plus un. Le moins de coups au total gagne.",
  ],
};

// ------------------------------------------------ réglages
export const options = [
  { key: "trous", label: "Trous", icon: "⛳", values: [[3, "3", "Express"], [6, "6", "Moyen"], [9, "9", "Parcours complet"]], def: 9 },
  { key: "difficulte", label: "Difficulté", icon: "🎚️",
    values: [["facile", "Facile", "Grand trou"], ["normal", "Normale"], ["difficile", "Difficile", "Petit trou, rapide"]], def: "normal" },
  { key: "limite", label: "Coups max", icon: "🏌️", values: [[5, "5", "Exigeant"], [7, "7", "Standard"], [10, "10", "Détendu"]], def: 7 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⛳", desc: "Les 9 trous, 7 coups max par trou.", set: { trous: 9, difficulte: "normal", limite: 7 } },
  { id: "balade", name: "Balade", emoji: "🌳", desc: "6 trous faciles, 10 coups max.", set: { trous: 6, difficulte: "facile", limite: 10 } },
  { id: "express", name: "Express", emoji: "⚡", desc: "3 trous tirés au sort, ça va vite.", set: { trous: 3, difficulte: "normal", limite: 5 } },
  { id: "pro", name: "Pro", emoji: "🏆", desc: "9 trous difficiles, 5 coups max.", set: { trous: 9, difficulte: "difficile", limite: 5 } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}
export const DIFF = {
  facile: { cup: 4.8, sink: 80, mu: 34 },
  normal: { cup: 3.8, sink: 62, mu: 30 },
  difficile: { cup: 3.1, sink: 50, mu: 25 },
};

// ------------------------------------------------ parcours (unités : 100 de large, 160 de haut, y vers le bas)
// poly : contour ; walls : murs intérieurs [x1,y1,x2,y2] ; bumpers [x,y,r] ; slopes [x,y,w,h,ax,ay] ;
// hills [x,y,r,a] (a > 0 : bosse qui repousse) ; sand / water [x,y,w,h] ; mill { x, y, len }
export const HOLES = [
  { name: "Échauffement", par: 2, tee: [50, 136], cup: [50, 30],
    poly: [[28, 14], [72, 14], [72, 150], [28, 150]], bumpers: [[50, 84, 4.5]], walls: [], slopes: [], hills: [], sand: [], water: [] },
  { name: "Le coude", par: 3, tee: [30, 136], cup: [78, 30],
    poly: [[14, 150], [46, 150], [46, 46], [90, 46], [90, 14], [14, 14]], bumpers: [], walls: [], slopes: [], hills: [], sand: [[60, 16, 10, 12]], water: [] },
  { name: "Le moulin", par: 3, tee: [50, 140], cup: [50, 28],
    poly: [[24, 12], [76, 12], [76, 152], [24, 152]], walls: [[24, 82, 40, 82], [60, 82, 76, 82]], bumpers: [], slopes: [], hills: [], sand: [], water: [],
    mill: { x: 50, y: 82, len: 12 } },
  { name: "La pente", par: 3, tee: [50, 140], cup: [44, 28],
    poly: [[20, 12], [80, 12], [80, 152], [20, 152]], walls: [], bumpers: [],
    slopes: [[20, 58, 60, 44, 20, 0]], hills: [], sand: [[56, 18, 16, 16]], water: [] },
  { name: "Le pont", par: 3, tee: [50, 140], cup: [50, 28],
    poly: [[18, 12], [82, 12], [82, 152], [18, 152]], walls: [], bumpers: [[34, 46, 4], [66, 46, 4]], slopes: [], hills: [], sand: [],
    water: [[18, 70, 26, 22], [56, 70, 26, 22]] },
  { name: "Le zigzag", par: 3, tee: [26, 138], cup: [74, 28],
    poly: [[14, 12], [86, 12], [86, 152], [14, 152]], walls: [[14, 108, 62, 108], [38, 62, 86, 62]], bumpers: [], slopes: [], hills: [], sand: [], water: [] },
  { name: "Le flipper", par: 2, tee: [50, 140], cup: [50, 24],
    poly: [[22, 10], [78, 10], [78, 152], [22, 152]], walls: [[22, 112, 32, 122], [78, 112, 68, 122]],
    bumpers: [[38, 72, 5], [62, 72, 5], [50, 96, 5], [50, 50, 4]], slopes: [], hills: [], sand: [], water: [] },
  { name: "Le volcan", par: 3, tee: [50, 142], cup: [50, 44],
    poly: [[18, 12], [82, 12], [82, 154], [18, 154]], walls: [], bumpers: [], slopes: [], hills: [[50, 44, 24, 22]],
    sand: [[20, 92, 20, 14], [60, 92, 20, 14]], water: [] },
  { name: "Le grand final", par: 5, tee: [22, 138], cup: [72, 26],
    poly: [[10, 10], [90, 10], [90, 152], [10, 152]], walls: [[10, 104, 64, 104], [38, 58, 90, 58]], bumpers: [[52, 82, 4]],
    slopes: [[64, 108, 26, 40, -9, 0]], hills: [], sand: [], water: [[38, 120, 20, 16]], mill: { x: 24, y: 58, len: 9 } },
];
export const BALL = 2.4, VMAX = 155, VMIN = 14, OMEGA = 2.2;

// segments de collision d'un trou
const segCache = {};
export function segmentsOf(hi) {
  if (segCache[hi]) return segCache[hi];
  const H = HOLES[hi];
  const segs = [];
  H.poly.forEach((p, i) => { const q = H.poly[(i + 1) % H.poly.length]; segs.push([p[0], p[1], q[0], q[1]]); });
  for (const w of H.walls) segs.push(w.slice());
  return (segCache[hi] = segs);
}
const inRect = (x, y, r) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];
export function inPoly(x, y, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
// angle des pales du moulin au temps t (en secondes) pour une phase de départ ph (0 à 1)
export const millAngle = (ph, t) => ph * 2 * Math.PI + OMEGA * t;

export function clampShot(a) {
  let dx = +a.dx || 0, dy = +a.dy || 0;
  const n = Math.sqrt(dx * dx + dy * dy);
  if (!(n > 1e-6)) { dx = 0; dy = -1; } else { dx /= n; dy /= n; }
  const p = Math.max(0.03, Math.min(1, +a.p || 0));
  let ph = +a.ph || 0; ph = ph - Math.floor(ph);
  return { dx, dy, p, ph };
}
export const speedOf = (p) => VMIN + (VMAX - VMIN) * p;

// ------------------------------------------------ physique déterministe
// renvoie { x, y, sunk, water, t, frames?, hits? }
export function simulate(hi, from, shot, diff = "normal", record = false) {
  const H = HOLES[hi], D = DIFF[diff] || DIFF.normal;
  const sh = clampShot(shot);
  const segs = segmentsOf(hi);
  const dt = 1 / 200;
  let x = from[0], y = from[1];
  const v0 = speedOf(sh.p);
  let vx = sh.dx * v0, vy = sh.dy * v0;
  const frames = [], hits = [];
  let sunk = false, water = false, t = 0;
  const [cx, cy] = H.cup;
  const r = BALL;
  const collideSeg = (x1, y1, x2, y2, mvx = 0, mvy = 0, e = 0.74) => {
    const ex = x2 - x1, ey = y2 - y1, L2 = ex * ex + ey * ey;
    let k = L2 > 0 ? ((x - x1) * ex + (y - y1) * ey) / L2 : 0;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    const qx = x1 + ex * k, qy = y1 + ey * k;
    const dx = x - qx, dy = y - qy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return false;
    const d = Math.sqrt(d2) || 1e-6;
    const nx = d2 > 0 ? dx / d : -ey / Math.sqrt(L2), ny = d2 > 0 ? dy / d : ex / Math.sqrt(L2);
    x = qx + nx * r; y = qy + ny * r;
    const rvx = vx - mvx, rvy = vy - mvy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      vx -= (1 + e) * vn * nx; vy -= (1 + e) * vn * ny;
      if (record && -vn > 8) hits.push([Math.round(t * 1000), Math.round(-vn)]);
    }
    return true;
  };
  const maxSteps = 200 * 14;
  for (let step = 0; step < maxSteps; step++) {
    t = step * dt;
    let ax = 0, ay = 0, mu = D.mu;
    for (const s of H.slopes) if (inRect(x, y, s)) { ax += s[4]; ay += s[5]; }
    for (const hl of H.hills) {
      const dx = x - hl[0], dy = y - hl[1], d = Math.sqrt(dx * dx + dy * dy);
      if (d < hl[2] && d > 0.5) { ax += (dx / d) * hl[3]; ay += (dy / d) * hl[3]; }
    }
    for (const s of H.sand) if (inRect(x, y, s)) mu = D.mu * 4.5;
    // trou : attraction près du bord, la balle tombe si elle est assez lente
    const cdx = cx - x, cdy = cy - y, cd = Math.sqrt(cdx * cdx + cdy * cdy);
    const sp0 = Math.sqrt(vx * vx + vy * vy);
    if (cd < D.cup) {
      if (sp0 < D.sink) { sunk = true; x = cx; y = cy; vx = 0; vy = 0; }
      else if (cd > 0.01) { ax += (cdx / cd) * 260; ay += (cdy / cd) * 260; }
    }
    if (sunk) { if (record) frames.push([x, y]); break; }
    // frottement
    vx += ax * dt; vy += ay * dt;
    const sp = Math.sqrt(vx * vx + vy * vy);
    const acc = Math.sqrt(ax * ax + ay * ay);
    if (sp > 0) {
      const ns = Math.max(0, sp - (mu + sp * 0.25) * dt);
      vx *= ns / sp; vy *= ns / sp;
    }
    if (sp < 1.2 && acc < mu) { vx = 0; vy = 0; if (record) frames.push([x, y]); break; }
    x += vx * dt; y += vy * dt;
    for (const s of segs) collideSeg(s[0], s[1], s[2], s[3]);
    for (const b of H.bumpers) {
      const dx = x - b[0], dy = y - b[1], d2 = dx * dx + dy * dy, R = b[2] + r;
      if (d2 < R * R) {
        const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d;
        x = b[0] + nx * R; y = b[1] + ny * R;
        const vn = vx * nx + vy * ny;
        if (vn < 0) { vx -= 2.05 * vn * nx; vy -= 2.05 * vn * ny; if (record) hits.push([Math.round(t * 1000), Math.round(-vn) + 20]); }
      }
    }
    if (H.mill) {
      const m = H.mill;
      const th = millAngle(sh.ph, t);
      for (let k = 0; k < 4; k++) {
        const a = th + (k * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a);
        const ex = m.x + ca * m.len, ey = m.y + sa * m.len;
        // vitesse de la pale au point le plus proche
        const px = x - m.x, py = y - m.y;
        const along = Math.max(0, Math.min(m.len, px * ca + py * sa));
        collideSeg(m.x, m.y, ex, ey, -sa * OMEGA * along, ca * OMEGA * along, 0.6);
      }
      const dx = x - m.x, dy = y - m.y, d2 = dx * dx + dy * dy, R = 2.6 + r;
      if (d2 < R * R) { const d = Math.sqrt(d2) || 1e-6; x = m.x + (dx / d) * R; y = m.y + (dy / d) * R; const vn = vx * dx / d + vy * dy / d; if (vn < 0) { vx -= 1.6 * vn * dx / d; vy -= 1.6 * vn * dy / d; } }
    }
    for (const w of H.water) if (inRect(x, y, w)) { water = true; break; }
    if (water) { if (record) frames.push([x, y]); break; }
    if (record && step % 3 === 0) frames.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
  }
  // sortie de piste impossible en principe : on la traite comme l'eau
  if (!sunk && !water && !inPoly(x, y, H.poly)) water = true;
  const out = { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, sunk, water, t: Math.round(t * 1000) / 1000 };
  if (water) { out.x = from[0]; out.y = from[1]; }
  if (record) { out.frames = frames; out.hits = hits; out.ph = sh.ph; }
  return out;
}

// ------------------------------------------------ partie
export function setup(players, settings, rng) {
  const n = opt(settings, "trous");
  let holes = HOLES.map((_, i) => i);
  if (n < HOLES.length) {
    const pick = rng ? rng.shuffle(holes).slice(0, n) : holes.slice(0, n);
    holes = pick.sort((a, b) => a - b);
  }
  const s = { holes, h: 0, order: players.map((p) => p.id), cur: 0, lim: opt(settings, "limite"), diff: opt(settings, "difficulte"),
    pos: {}, sc: {}, cnt: {}, fin: {}, last: null, done: false, level: settings.level || 2 };
  players.forEach((p) => { s.sc[p.id] = []; });
  startHole(s);
  return s;
}
function startHole(s) {
  const H = HOLES[s.holes[s.h]];
  s.order.forEach((id) => { s.pos[id] = H.tee.slice(); s.cnt[id] = 0; s.fin[id] = false; });
  s.cur = s.h % s.order.length;
}
export const holeOf = (s) => s.holes[Math.min(s.h, s.holes.length - 1)];
export function toAct(s) { return s.done ? [] : [s.order[s.cur]]; }

export function reduce(s, pid, a) {
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  if (a.type !== "shot") fail("Action inconnue");
  const sh = clampShot(a);
  const hi = holeOf(s);
  const from = s.pos[pid].slice();
  const res = simulate(hi, from, sh, s.diff);
  s.cnt[pid] += 1 + (res.water ? 1 : 0);
  s.pos[pid] = [res.x, res.y];
  let ev = res.sunk ? "in" : res.water ? "water" : null;
  if (res.sunk) { s.fin[pid] = true; s.sc[pid].push(s.cnt[pid]); }
  else if (s.cnt[pid] >= s.lim) { s.fin[pid] = true; s.cnt[pid] = s.lim + 1; s.sc[pid].push(s.lim + 1); ev = ev ? ev + "-max" : "max"; }
  s.last = { id: pid, hi, from, sh, res: { x: res.x, y: res.y, sunk: res.sunk, water: res.water, t: res.t }, ev, n: s.cnt[pid], seq: (s.last ? s.last.seq : 0) + 1, endHole: false };
  // joueur suivant encore en jeu sur ce trou
  const n = s.order.length;
  for (let k = 1; k <= n; k++) {
    const j = (s.cur + k) % n;
    if (!s.fin[s.order[j]]) { s.cur = j; return s; }
  }
  // trou terminé
  s.last.endHole = true;
  s.h++;
  if (s.h >= s.holes.length) { s.done = true; return s; }
  startHole(s);
  return s;
}

export const total = (s, id) => s.sc[id].reduce((a, b) => a + b, 0);
export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.order.map((id) => ({ id, score: total(s, id) })), true) };
}

// ------------------------------------------------ robots : carte des distances (en contournant les murs)
const fieldCache = {};
const CELL = 2;
export function distField(hi) {
  if (fieldCache[hi]) return fieldCache[hi];
  const H = HOLES[hi], segs = segmentsOf(hi);
  const nx = 50, ny = 80;
  const free = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = i * CELL + 1, y = j * CELL + 1;
    let ok = inPoly(x, y, H.poly) && !H.water.some((w) => inRect(x, y, w));
    if (ok) for (const s of segs) {
      const ex = s[2] - s[0], ey = s[3] - s[1], L2 = ex * ex + ey * ey;
      let k = ((x - s[0]) * ex + (y - s[1]) * ey) / L2; k = k < 0 ? 0 : k > 1 ? 1 : k;
      const dx = x - s[0] - ex * k, dy = y - s[1] - ey * k;
      if (dx * dx + dy * dy < 1.6 * 1.6) { ok = false; break; }
    }
    if (ok) for (const b of H.bumpers) if ((x - b[0]) ** 2 + (y - b[1]) ** 2 < b[2] * b[2]) ok = false;
    free[j * nx + i] = ok ? 1 : 0;
  }
  const dist = new Float32Array(nx * ny).fill(1e9);
  const ci = Math.min(nx - 1, Math.floor(H.cup[0] / CELL)), cj = Math.min(ny - 1, Math.floor(H.cup[1] / CELL));
  dist[cj * nx + ci] = 0;
  const q = [cj * nx + ci];
  const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  // Dijkstra simplifié (file relâchée, la grille est petite)
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi], i = c % nx, j = (c - i) / nx;
    for (const [di, dj, w] of nb) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const k = b * nx + a;
      if (!free[k]) continue;
      const nd = dist[c] + w * CELL;
      if (nd < dist[k] - 1e-6) { dist[k] = nd; q.push(k); }
    }
  }
  return (fieldCache[hi] = { dist, nx, ny });
}
export function distTo(hi, x, y) {
  const f = distField(hi);
  const i = Math.max(0, Math.min(f.nx - 1, Math.floor(x / CELL))), j = Math.max(0, Math.min(f.ny - 1, Math.floor(y / CELL)));
  let best = f.dist[j * f.nx + i];
  if (best >= 1e9) for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const a = i + di, b = j + dj;
    if (a >= 0 && b >= 0 && a < f.nx && b < f.ny) best = Math.min(best, f.dist[b * f.nx + a] + 3);
  }
  return best >= 1e9 ? 400 : best;
}
function evalShot(s, hi, from, sh) {
  const r = simulate(hi, from, sh, s.diff);
  if (r.sunk) return -100;
  if (r.water) return 500;
  return distTo(hi, r.x, r.y);
}
export function bot(s, pid, rng) {
  const lvl = s.level || 2;
  const hi = holeOf(s), H = HOLES[hi], from = s.pos[pid];
  const tries = [26, 70, 150][lvl - 1] || 70;
  const ph = Math.floor(rng.next() * 1000) / 1000;
  const cand = [];
  const baseA = Math.atan2(H.cup[1] - from[1], H.cup[0] - from[0]);
  const d0 = Math.sqrt((H.cup[0] - from[0]) ** 2 + (H.cup[1] - from[1]) ** 2);
  for (let k = 0; k < tries; k++) {
    let a, p;
    if (k < tries / 3) { a = baseA + (rng.next() - 0.5) * 0.3; p = Math.min(1, Math.max(0.05, d0 / 330 + (rng.next() - 0.3) * 0.25)); }
    else { a = rng.next() * Math.PI * 2; p = 0.1 + rng.next() * 0.9; }
    const sh = { dx: Math.cos(a), dy: Math.sin(a), p, ph };
    cand.push({ a, p, v: evalShot(s, hi, from, sh) });
  }
  cand.sort((x, y) => x.v - y.v);
  // affinage autour des meilleurs
  const refine = [6, 20, 50][lvl - 1] || 20;
  for (let k = 0; k < refine; k++) {
    const b = cand[k % 3];
    const a = b.a + (rng.next() - 0.5) * 0.12, p = Math.max(0.03, Math.min(1, b.p * (1 + (rng.next() - 0.5) * 0.16)));
    cand.push({ a, p, v: evalShot(s, hi, from, { dx: Math.cos(a), dy: Math.sin(a), p, ph }) });
  }
  cand.sort((x, y) => x.v - y.v);
  const best = cand[0];
  const ea = [0.05, 0.022, 0.008][lvl - 1] || 0.02, ep = [0.09, 0.04, 0.015][lvl - 1] || 0.04;
  const a = best.a + (rng.next() - 0.5) * 2 * ea;
  const p = Math.max(0.03, Math.min(1, best.p * (1 + (rng.next() - 0.5) * 2 * ep)));
  return { type: "shot", dx: Math.round(Math.cos(a) * 1e5) / 1e5, dy: Math.round(Math.sin(a) * 1e5) / 1e5, p: Math.round(p * 1e4) / 1e4, ph };
}
// temps écoulé : petit coup vers le trou
export function auto(s, pid) {
  const H = HOLES[holeOf(s)], f = s.pos[pid];
  return { type: "shot", dx: H.cup[0] - f[0], dy: H.cup[1] - f[1], p: 0.3, ph: 0 };
}
export function botDelay(s) {
  const L = s.last;
  if (!L) return 900;
  return Math.min(9000, 700 + L.res.t * 1000 + (L.endHole ? 1800 : 0) + (L.res.sunk || L.res.water ? 600 : 0));
}
