import { fail } from "../engine.js";

export const meta = {
  id: "flechettes", name: "Fléchettes", cat: "Adresse", min: 1, max: 6, turnTime: 30,
  color: "#7C2D12", desc: "Vise, attends que ta main se calme et plante tes 3 fléchettes.",
  rules: [
    "Pose ton doigt sur la cible : le viseur apparaît au-dessus. Glisse pour viser, relâche pour lancer.",
    "Le viseur tremble : il se calme après un court instant, puis ta main fatigue si tu attends trop.",
    "Chaque secteur vaut son numéro. L'anneau extérieur double, l'anneau du milieu triple. Le centre vaut 50, l'anneau autour 25.",
    "3 fléchettes par tour, chacun son tour.",
    "501 et 301 : descends à zéro pile. Si tu dépasses, ton tour est annulé. Avec la sortie double, la dernière fléchette doit être un double (ou le 50).",
    "Cricket : ferme 15, 16, 17, 18, 19, 20 et le centre en les touchant 3 fois (double = 2, triple = 3). Une fois fermé, un numéro te rapporte des points tant qu'un adversaire ne l'a pas fermé.",
    "Tour de l'horloge : touche 1, puis 2, puis 3... jusqu'à 20, puis le centre. Le premier qui finit gagne.",
    "Si personne n'a fini au bout du nombre de tours choisi, le mieux placé gagne.",
  ],
};

// ------------------------------------------------ réglages
export const options = [
  { key: "variante", label: "Jeu", icon: "🎯",
    values: [["501", "501", "Descends à zéro"], ["301", "301", "Plus court"], ["cricket", "Cricket", "Ferme les numéros"], ["horloge", "Horloge", "De 1 à 20"]], def: "501" },
  { key: "sortie", label: "Sortie", icon: "✌️",
    values: [[true, "Double", "Dernier = double"], [false, "Libre", "Fin au choix"]], def: true },
  { key: "tours", label: "Tours max", icon: "🔁",
    values: [[10, "10", "Rapide"], [15, "15", "Standard"], [20, "20", "Long"]], def: 20 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎯", desc: "501, il faut finir sur un double.", set: { variante: "501", sortie: true, tours: 20 } },
  { id: "rapide", name: "301 express", emoji: "⚡", desc: "301 en sortie libre, 10 tours max.", set: { variante: "301", sortie: false, tours: 10 } },
  { id: "cricket", name: "Cricket", emoji: "🏏", desc: "Ferme les numéros de 15 à 20 et le centre.", set: { variante: "cricket", sortie: true, tours: 15 } },
  { id: "horloge", name: "Horloge", emoji: "🕐", desc: "Fais le tour de la cible de 1 à 20.", set: { variante: "horloge", sortie: false, tours: 15 } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ cible (rayon 1 = bord extérieur du double)
export const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
export const RING = { bull: 6.35 / 170, outer: 15.9 / 170, tIn: 99 / 170, tOut: 107 / 170, dIn: 162 / 170, dOut: 1 };
export const CRICKET = [20, 19, 18, 17, 16, 15, 25];

// angle (en radians, sens horaire depuis le haut) du centre du secteur n
export function sectorAngle(n) { return (ORDER.indexOf(n) * Math.PI) / 10; }
// point visé au centre d'une zone : mult 1 (gros simple extérieur), 2, 3 ; n = 25 pour le centre
export function targetPoint(n, mult) {
  if (n === 25) return [0, 0];
  const r = mult === 3 ? (RING.tIn + RING.tOut) / 2 : mult === 2 ? (RING.dIn + RING.dOut) / 2 : (RING.tOut + RING.dIn) / 2;
  const a = sectorAngle(n);
  return [Math.sin(a) * r, -Math.cos(a) * r];
}

// zone touchée au point (x, y) (y vers le bas). Retourne { n, m, pts } : n = numéro (25 centre, 0 raté)
export function scoreAt(x, y) {
  const r = Math.sqrt(x * x + y * y);
  if (r <= RING.bull) return { n: 25, m: 2, pts: 50 };
  if (r <= RING.outer) return { n: 25, m: 1, pts: 25 };
  if (r > RING.dOut) return { n: 0, m: 0, pts: 0 };
  let a = Math.atan2(x, -y); // 0 en haut, sens horaire
  if (a < 0) a += 2 * Math.PI;
  const idx = Math.floor((a + Math.PI / 20) / (Math.PI / 10)) % 20;
  const n = ORDER[idx];
  const m = r >= RING.dIn ? 2 : r >= RING.tIn && r <= RING.tOut ? 3 : 1;
  return { n, m, pts: n * m };
}
export const labelOf = (h) => (h.n === 0 ? "Raté" : h.n === 25 ? (h.m === 2 ? "Centre 50" : "25") : (h.m === 3 ? "T" : h.m === 2 ? "D" : "") + h.n);

// trajectoire d'une fléchette (pour l'animation) : départ en bas, arc léger vers le point
export function simulate(thr) {
  const x = clampAim(thr.x), y = clampAim(thr.y);
  const hit = scoreAt(x, y);
  const frames = [];
  const N = 22;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const e = 1 - (1 - t) * (1 - t);
    frames.push([x * e + (1 - e) * x * 0.3, 1.9 + (y - 1.9) * e - Math.sin(t * Math.PI) * 0.35, 1 + (1 - t) * 2.2]);
  }
  return { x, y, hit, frames };
}
const clampAim = (v) => Math.max(-1.35, Math.min(1.35, +v || 0));

// ------------------------------------------------ partie
export function setup(players, settings) {
  const v = opt(settings, "variante");
  const x01 = v === "501" ? 501 : v === "301" ? 301 : 0;
  const pl = {};
  players.forEach((p) => {
    pl[p.id] = x01 ? { rest: x01, start: x01, darts: 0 } : v === "cricket" ? { marks: [0, 0, 0, 0, 0, 0, 0], pts: 0, darts: 0 } : { target: 1, darts: 0 };
  });
  return { v, dbl: v === "cricket" || v === "horloge" ? false : opt(settings, "sortie"), max: opt(settings, "tours"),
    order: players.map((p) => p.id), cur: 0, tour: 0, turn: [], pl, winner: null, done: false, last: null, level: settings.level || 2 };
}
export const isX01 = (s) => s.v === "501" || s.v === "301";

export function toAct(s) { return s.done ? [] : [s.order[s.cur]]; }

function endTurn(s) {
  s.turn = [];
  s.cur++;
  if (s.cur >= s.order.length) { s.cur = 0; s.tour++; if (s.tour >= s.max) s.done = true; }
}
const allClosed = (p) => p.marks.every((m) => m >= 3);

export function reduce(s, pid, a) {
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  if (a.type !== "throw") fail("Action inconnue");
  if (!Number.isFinite(+a.x) || !Number.isFinite(+a.y)) fail("Lancer invalide");
  const sim = simulate(a);
  const hit = sim.hit;
  const p = s.pl[pid];
  p.darts++;
  const dart = { x: Math.round(sim.x * 10000) / 10000, y: Math.round(sim.y * 10000) / 10000, n: hit.n, m: hit.m, pts: hit.pts };
  let ev = null, gain = 0, turnOver = false;
  if (isX01(s)) {
    if (!s.turn.length) p.start = p.rest;
    const left = p.rest - hit.pts;
    const okEnd = !s.dbl || hit.m === 2;
    if (left < 0 || (s.dbl && left === 1) || (left === 0 && !okEnd)) {
      p.rest = p.start; ev = "bust"; turnOver = true;
    } else {
      p.rest = left; gain = hit.pts;
      if (left === 0) { ev = "win"; s.winner = pid; }
    }
  } else if (s.v === "cricket") {
    const k = CRICKET.indexOf(hit.n);
    if (k >= 0) {
      const before = p.marks[k];
      const add = hit.n === 25 ? hit.m : hit.m;
      const now = before + add;
      p.marks[k] = Math.min(3, now);
      const extra = Math.max(0, now - Math.max(3, before));
      const open = s.order.some((o) => o !== pid && s.pl[o].marks[k] < 3);
      if (extra && open) { gain = extra * hit.n; p.pts += gain; }
      if (before < 3 && now >= 3) ev = "close";
      dart.mk = p.marks[k] - before;
    }
    if (allClosed(p) && s.order.every((o) => o === pid || s.pl[o].pts <= p.pts)) { ev = "win"; s.winner = pid; }
  } else {
    if ((p.target <= 20 && hit.n === p.target) || (p.target === 21 && hit.n === 25)) {
      p.target++; gain = 1; ev = "next";
      if (p.target > 21) { ev = "win"; s.winner = pid; }
    }
  }
  dart.g = gain;
  s.turn.push(dart);
  const turnDarts = s.turn.slice();
  s.last = { id: pid, d: dart, ev, k: s.turn.length, seq: (s.last ? s.last.seq : 0) + 1, turn: turnDarts };
  if (ev === "win") { s.done = true; return s; }
  if (turnOver || s.turn.length >= 3) endTurn(s);
  return s;
}

// classement : plus proche de l'objectif d'abord
export function progressOf(s, id) {
  const p = s.pl[id];
  if (isX01(s)) return -p.rest;
  if (s.v === "cricket") return p.marks.reduce((a, b) => a + b, 0) * 1000 + p.pts;
  return p.target;
}
export function scoreOf(s, id) {
  const p = s.pl[id];
  if (isX01(s)) return p.rest;
  if (s.v === "cricket") return p.pts;
  return Math.min(21, p.target) - 1;
}
export function result(s) {
  if (!s.done) return null;
  const ids = s.order.slice().sort((a, b) => (a === s.winner ? -1 : b === s.winner ? 1 : progressOf(s, b) - progressOf(s, a)));
  let rank = 0, prev = null;
  return { ranking: ids.map((id, i) => {
    const key = id === s.winner ? "W" : progressOf(s, id);
    if (key !== prev) { rank = i + 1; prev = key; }
    return { id, rank, score: scoreOf(s, id) };
  }) };
}

// ------------------------------------------------ robots : choisissent une zone puis tremblent selon le niveau
const SIGMA = [0.13, 0.075, 0.042];
function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng.next();
  v = rng.next();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
// meilleure finition X01 en au plus `left` fléchettes : renvoie la cible [n, m] de la prochaine fléchette
export function checkoutTarget(rest, dbl, darts) {
  const singles = [];
  for (let n = 1; n <= 20; n++) singles.push([n, 1], [n, 2], [n, 3]);
  singles.push([25, 1], [25, 2]);
  const val = ([n, m]) => (n === 25 ? (m === 2 ? 50 : 25) : n * m);
  const finish = (t) => !dbl || t[1] === 2;
  // une fléchette
  const one = singles.find((t) => val(t) === rest && finish(t) && t[1] === 2) || singles.find((t) => val(t) === rest && finish(t));
  if (one) return one;
  if (darts >= 2) {
    // préparer un double : vise un simple qui laisse un double facile (40, 32, 16...)
    const goodLeft = dbl ? [40, 32, 36, 24, 16, 20, 8, 50] : [40, 32, 20, 50, 16];
    for (const L of goodLeft) {
      const need = rest - L;
      if (need <= 0) continue;
      const t = [[need, 1], [need / 3, 3], [need / 2, 2]].find(([n]) => Number.isInteger(n) && n >= 1 && n <= 20);
      if (t) return t;
      if (need === 25) return [25, 1];
      if (need === 50) return [25, 2];
    }
  }
  return null;
}
export function botTarget(s, pid) {
  const p = s.pl[pid];
  const dartsLeft = 3 - s.turn.length;
  if (isX01(s)) {
    if (p.rest > 60 + (s.dbl ? 0 : 20)) return p.rest - 60 >= 2 || !s.dbl ? [20, 3] : [20, 1];
    const t = checkoutTarget(p.rest, s.dbl, dartsLeft);
    if (t) return t;
    // sinon on se rapproche sans dépasser
    for (let n = 20; n >= 1; n--) if (p.rest - n >= (s.dbl ? 2 : 0)) return [n, 1];
    return [1, 1];
  }
  if (s.v === "cricket") {
    const lvl = s.level || 2;
    // ferme d'abord, puis marque là où les autres sont ouverts
    for (let k = 0; k < CRICKET.length; k++) {
      if (p.marks[k] < 3) return CRICKET[k] === 25 ? [25, 1] : [CRICKET[k], lvl >= 2 ? 3 : 1];
    }
    for (let k = 0; k < CRICKET.length; k++) {
      if (s.order.some((o) => o !== pid && s.pl[o].marks[k] < 3)) return CRICKET[k] === 25 ? [25, 1] : [CRICKET[k], 3];
    }
    return [20, 3];
  }
  return p.target > 20 ? [25, 1] : [p.target, 1];
}
export function bot(s, pid, rng) {
  const [n, m] = botTarget(s, pid);
  const [tx, ty] = targetPoint(n, m);
  const sg = SIGMA[(s.level || 2) - 1] || SIGMA[1];
  return { type: "throw", x: tx + gauss(rng) * sg, y: ty + gauss(rng) * sg };
}
// temps écoulé : lancer approximatif vers le 20
export function auto(s, pid, rng) {
  const [tx, ty] = targetPoint(20, 1);
  return { type: "throw", x: tx + gauss(rng) * 0.2, y: ty + gauss(rng) * 0.2 };
}
export function botDelay(s) { return s.last && s.last.k === 3 ? 1900 : 1100; }
