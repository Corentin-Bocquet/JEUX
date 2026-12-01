// Ping-pong en timing : la balle arrive, tu frappes au bon moment en choisissant
// gauche, centre ou droite. L'écart de timing (en ms, mesuré par l'appareil du joueur)
// décide tout : raté, filet, dehors ou retour plus ou moins rapide.
import { fail, rankByScore } from "../engine.js";

export const meta = {
  id: "pingpong", name: "Ping-pong", cat: "Adresse", min: 2, max: 2, turnTime: 8,
  color: "#1D4ED8", desc: "Échanges néon au millimètre : frappe pile au bon moment.",
  rules: [
    "La balle arrive vers toi : touche gauche, centre ou droite au moment où elle entre dans le cercle.",
    "La zone touchée choisit la direction du retour. Plus ton timing est parfait, plus la balle repart vite.",
    "Trop tôt ou trop tard : tu rates et l'adversaire marque. Un timing moyen vers un coin peut sortir de la table.",
    "Ta raquette reste là où tu as frappé : envoie la balle loin de celle de l'adversaire, il aura moins de marge.",
    "Au service, frappe quand la balle lancée est tout en haut. Le service change tous les 2 points (5 en 21 points).",
    "Il faut 2 points d'écart pour gagner la manche.",
  ],
};

export const options = [
  { key: "points", label: "Points", icon: "🏓", values: [[5, "5", "Express"], [11, "11", "Officiel"], [21, "21", "À l'ancienne"]], def: 11 },
  { key: "speed", label: "Vitesse", icon: "⚡", values: [["lente", "Lente", "Grande marge"], ["normale", "Normale"], ["rapide", "Rapide", "Réflexes"]], def: "normale" },
  { key: "place", label: "Placement", icon: "🎯", values: [[true, "Oui", "Coins piégeux"], [false, "Non", "Timing seul"]], def: true },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🏓", desc: "11 points, vitesse normale, placement.", set: { points: 11, speed: "normale", place: true } },
  { id: "express", name: "Express", emoji: "⚡", desc: "5 points à toute vitesse.", set: { points: 5, speed: "rapide", place: true } },
  { id: "detente", name: "Détente", emoji: "😎", desc: "Balle lente, timing seul : idéal pour débuter.", set: { points: 11, speed: "lente", place: false } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "21 points comme à l'ancienne.", set: { points: 21, speed: "normale", place: true } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ timing
export const SPEED = { lente: { d: 1.3, w: 1.25 }, normale: { d: 1, w: 1 }, rapide: { d: 0.8, w: 0.85 } };
export const SMAX = 3.4;
export const TOSS = 760;        // durée du lancer de service jusqu'au sommet (ms)
export const SERVE_WIN = 320;  // marge du service
// durée du trajet d'une balle de vitesse s (ms)
export function travel(s, speed = "normale") { return Math.round((1150 / s) * (SPEED[speed] || SPEED.normale).d); }
// demi-fenêtre de frappe (ms) : se réduit avec la vitesse et la distance à parcourir
export function windowOf(st, ball) {
  const sp = SPEED[st.speed] || SPEED.normale;
  const side = ball.to;
  const dist = st.place ? Math.abs(ball.lane - st.pos[side]) : 0;
  return Math.round((40 + 160 / ball.s) * sp.w * (1 - 0.22 * dist));
}
// qualité 0..1 d'une frappe (négatif = raté)
export const quality = (t, w) => 1 - Math.abs(t) / w;

// ------------------------------------------------ partie
export function setup(players, settings, rng) {
  const order = players.slice(0, 2).map((p) => p.id); // 2 joueurs (les suivants regardent)
  const pts = {};
  order.forEach((id) => (pts[id] = 0));
  const first = rng ? rng.int(2) : 0;
  return { order, pts, target: opt(settings, "points"), speed: opt(settings, "speed"), place: opt(settings, "place"),
    first, server: first, phase: "serve", ball: null, pos: [1, 1], rally: 0, longest: 0, last: null, done: false, level: settings.level || 2 };
}
const per = (s) => (s.target >= 21 ? 5 : 2);
function serverOf(s) {
  const a = s.pts[s.order[0]], b = s.pts[s.order[1]], n = a + b;
  if (a >= s.target - 1 && b >= s.target - 1) return (s.first + Math.floor((2 * (s.target - 1)) / per(s)) + (n - 2 * (s.target - 1))) % 2;
  return (s.first + Math.floor(n / per(s))) % 2;
}
export function toAct(s) {
  if (s.done) return [];
  return [s.order[s.phase === "serve" ? s.server : s.ball.to]];
}

function point(s, winSide, kind, ev) {
  const w = s.order[winSide];
  s.pts[w]++;
  s.longest = Math.max(s.longest, s.rally);
  s.last = { ...ev, kind, point: winSide, rally: s.rally, seq: (s.last ? s.last.seq : 0) + 1 };
  s.rally = 0;
  s.ball = null;
  s.phase = "serve";
  s.pos = [1, 1];
  const a = s.pts[s.order[0]], b = s.pts[s.order[1]];
  const hi = Math.max(a, b), lead = Math.abs(a - b);
  if ((hi >= s.target && lead >= 2) || (a >= s.target + 5 && b >= s.target + 5 && lead >= 1)) s.done = true;
  else s.server = serverOf(s);
}

const lane = (v) => { const n = Math.round(+v); return n === 0 || n === 2 ? n : 1; };
const ms = (v) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(-3000, Math.min(3000, n)) : 3000; };

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  const side = s.order.indexOf(pid);
  const dir = lane(a.dir), t = ms(a.t);
  const seq = (s.last ? s.last.seq : 0) + 1;
  if (a.type === "serve") {
    if (s.phase !== "serve") fail("Ce n'est pas le moment de servir");
    const q = Math.max(0, quality(t, SERVE_WIN));
    const sp = Math.round((1.05 + 0.75 * q) * 100) / 100;
    s.ball = { to: 1 - side, lane: dir, s: sp, from: 1 };
    s.pos[side] = 1;
    s.phase = "rally";
    s.rally = 1;
    s.last = { kind: "serve", by: side, from: 1, to: dir, s: sp, q: Math.round(q * 100) / 100, seq };
    return s;
  }
  if (a.type !== "hit") fail("Action inconnue");
  if (s.phase !== "rally") fail("Il faut d'abord servir");
  const ball = s.ball;
  const w = windowOf(s, ball);
  const q = quality(t, w);
  const ev = { by: side, from: ball.lane, to: dir, s: ball.s, t, w };
  if (q < 0) return point(s, 1 - side, "miss", { ...ev, late: t > 0 }), s;
  if (q < 0.12) return point(s, 1 - side, "net", { ...ev, q: Math.round(q * 100) / 100 }), s;
  if (dir !== 1 && q < 0.3) return point(s, 1 - side, "out", { ...ev, q: Math.round(q * 100) / 100 }), s;
  const out = Math.round(Math.min(SMAX, 0.8 + 0.45 * ball.s + 1.0 * q + (dir !== 1 ? 0.1 : 0)) * 100) / 100;
  s.pos[side] = ball.lane;
  s.ball = { to: 1 - side, lane: dir, s: out, from: ball.lane };
  s.rally++;
  s.last = { kind: "hit", by: side, from: ball.lane, to: dir, s: out, q: Math.round(q * 100) / 100, t, seq };
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.order.map((id) => ({ id, score: s.pts[id] }))) };
}

// ------------------------------------------------ robot
function gauss(rng) { return (rng.next() + rng.next() + rng.next() - 1.5) * 1.41; }
export function bot(s, pid, rng) {
  const side = s.order.indexOf(pid);
  const lvl = s.level || 2;
  const opp = 1 - side;
  const away = (s.pos[opp] === 0 ? 2 : s.pos[opp] === 2 ? 0 : rng.next() < 0.5 ? 0 : 2);
  if (s.phase === "serve") {
    const t = Math.round(gauss(rng) * [140, 90, 50][lvl - 1]);
    return { type: "serve", dir: lvl === 1 ? rng.int(3) : rng.next() < 0.6 ? away : 1, t };
  }
  const sig = [70, 52, 40][lvl - 1] * (0.6 + 0.25 * s.ball.s);
  const t = Math.round(gauss(rng) * sig);
  const q = quality(t, windowOf(s, s.ball));
  let dir;
  if (lvl === 1) dir = rng.int(3);
  else if (q > (lvl === 3 ? 0.38 : 0.5)) dir = rng.next() < (lvl === 3 ? 0.85 : 0.6) ? away : 1;
  else dir = 1;
  return { type: "hit", dir, t };
}
export function auto(s) {
  return s.phase === "serve" ? { type: "serve", dir: 1, t: 0 } : { type: "hit", dir: 1, t: 3000 };
}
// le robot frappe quand la balle arrive (le service après une courte pause)
export function botDelay(s) {
  if (s.phase === "serve") return 1900;
  return Math.max(150, travel(s.ball.s, s.speed) - 150);
}
