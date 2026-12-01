// Air hockey au tour par tour : frappe le palet depuis ta moitié, il glisse et rebondit.
import { fail, rankByScore } from "../engine.js";
import { simulate as sim2d, clampShot, round5, durMs } from "./lib/physique2d.js";

export const meta = {
  id: "airhockey", name: "Air hockey", cat: "Adresse", min: 2, max: 2, turnTime: 30,
  color: "#0284C7", desc: "Frappe le palet, joue les bandes et trouve le but adverse.",
  rules: [
    "Tu défends le but du bas. Quand le palet est dans ta moitié, c'est à toi de frapper.",
    "Pose ton doigt sur le palet, tire vers l'arrière pour armer ton maillet, puis relâche : plus tu tires loin, plus ça part fort.",
    "Le palet rebondit sur les bandes. Un but = un point, et celui qui encaisse relance depuis sa moitié.",
    "Le palet doit franchir la ligne du milieu, sinon ton adversaire le récupère. S'il revient s'arrêter chez toi, tu rejoues.",
    "Le premier au score visé gagne. Les gardiens (option) glissent devant chaque but pour suivre le palet : joue les bandes pour les feinter.",
  ],
};

export const options = [
  { key: "target", label: "Points", icon: "🏒", values: [[3, "3", "Rapide"], [5, "5", "Moyen"], [7, "7", "Classique"]], def: 7 },
  { key: "size", label: "Buts", icon: "🥅", values: [["normaux", "Normaux"], ["petits", "Petits", "Dur de marquer"], ["grands", "Grands", "Ça rentre"]], def: "normaux" },
  { key: "guards", label: "Gardiens", icon: "🛡️", values: [["normaux", "Normaux", "Suivent le palet"], ["rapides", "Rapides", "Très réactifs"], ["aucun", "Aucun", "But ouvert"]], def: "normaux" },
  { key: "glide", label: "Glisse", icon: "💨", values: [["normale", "Normale"], ["forte", "Forte", "Ça file loin"], ["faible", "Faible", "Ça freine"]], def: "normale" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🏒", desc: "Premier à 7, gardiens en place.", set: { target: 7, size: "normaux", guards: "normaux", glide: "normale" } },
  { id: "rapide", name: "Rapide", emoji: "⚡", desc: "Premier à 3, grands buts.", set: { target: 3, size: "grands", guards: "normaux", glide: "normale" } },
  { id: "pro", name: "Pro", emoji: "🧠", desc: "Petits buts, gardiens rapides : joue les bandes.", set: { target: 7, size: "petits", guards: "rapides", glide: "forte" } },
  { id: "arcade", name: "Arcade", emoji: "🕹️", desc: "Premier à 5, sans gardien, ça file vite.", set: { target: 5, size: "normaux", guards: "aucun", glide: "forte" } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ table (largeur 1, le joueur 0 défend le bas)
const W = 1, H = 1.8;
export const RINK = { w: W, h: H };
export const PUCK_R = 0.045, MALLET_R = 0.07, VMAX = 4.6, MAX_SHOTS = 220;
const GOALW = { normaux: 0.36, petits: 0.29, grands: 0.46 };
const GLIDE = { normale: [0.2, 0.42], forte: [0.12, 0.26], faible: [0.32, 0.65] };
export const goalW = (s) => GOALW[s.size] || GOALW.normaux;
export const GUARD_Y = [H - 0.12, 0.12];
const GUARD_V = { normaux: 0.5, rapides: 0.68 };
export const hasGuards = (s) => s.guards !== "aucun" && !!GUARD_V[s.guards];
export function worldOf(s) {
  const gw = goalW(s), a = 0.5 - gw / 2, b = 0.5 + gw / 2;
  const posts = [{ x: a, y: 0, r: 0.014 }, { x: b, y: 0, r: 0.014 }, { x: a, y: H, r: 0.014 }, { x: b, y: H, r: 0.014 }];
  return {
    w: W, h: H, e: 0.9, stop: 0.01, maxT: 9, midY: H / 2,
    gaps: [{ side: "T", a, b, pass: true }, { side: "B", a, b, pass: true }],
    goals: [{ side: "T", a, b, id: 1, depth: 0.08 }, { side: "B", a, b, id: 0, depth: 0.08 }],
    posts,
  };
}
export const serveSpot = (team) => [0.5, team === 0 ? round5(H * 0.75) : round5(H * 0.25)];
export const halfOf = (y) => (y > H / 2 ? 0 : 1);

export function setup(players, settings) {
  // jeu à deux : d'éventuels joueurs en trop regardent (classés derniers)
  const order = players.slice(0, 2).map((p) => p.id), extra = players.slice(2).map((p) => p.id);
  const score = {};
  order.forEach((id) => (score[id] = 0));
  return { order, extra, cur: 0, puck: serveSpot(0), gk: [0.5, 0.5], score, target: opt(settings, "target"), size: opt(settings, "size"),
    guards: opt(settings, "guards"), glide: opt(settings, "glide"), shots: 0, last: null, done: false,
    level: [1, 2, 3].includes(settings.level) ? settings.level : 2 };
}
export function toAct(s) { return s.done ? [] : [s.order[s.cur]]; }

export function simulateShot(s, vx, vy, record = false) {
  const [mu, damp] = GLIDE[s.glide] || GLIDE.normale;
  const bodies = [{ x: s.puck[0], y: s.puck[1], vx, vy, r: PUCK_R, m: 1, mu, damp, pass: true }];
  if (hasGuards(s)) {
    // gardiens : ils glissent devant leur but pour suivre le palet, sans pouvoir aller plus vite que vmax
    const gw = goalW(s), lo = 0.5 - gw / 2, hi = 0.5 + gw / 2;
    for (const t of [0, 1]) bodies.push({ x: (s.gk || [0.5, 0.5])[t], y: GUARD_Y[t], r: MALLET_R, m: 1, kin: { track: 0, lo, hi, vmax: GUARD_V[s.guards] } });
  }
  const res = sim2d(worldOf(s), bodies, record);
  const goal = res.ev.goals.length ? res.ev.goals[0].g : null;
  return { ...res, goal, goalFrame: res.ev.goals.length ? res.ev.goals[0].f : -1 };
}

export function reduce(s, pid, a) {
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  if (a.type !== "hit") fail("Action inconnue");
  const shot = clampShot(a.vx, a.vy, VMAX);
  if (shot.vx * shot.vx + shot.vy * shot.vy < 0.05 * 0.05) fail("Frappe un peu plus fort");
  const team = s.cur;
  const before = s.puck.slice();
  const gk0 = (s.gk || [0.5, 0.5]).slice();
  const res = simulateShot(s, shot.vx, shot.vy);
  s.shots++;
  let scorer = null, note = null;
  if (res.goal != null) scorer = res.goal === 1 ? 0 : 1;
  const end = res.bodies[0];
  if (hasGuards(s)) s.gk = [res.bodies[1].x, res.bodies[2].x];
  if (scorer != null) {
    const sid = s.order[scorer];
    s.score[sid]++;
    s.cur = 1 - scorer;              // celui qui encaisse relance
    s.puck = serveSpot(s.cur);
    s.gk = [0.5, 0.5];
    note = scorer === team ? "but" : "csc";
    if (s.score[sid] >= s.target) s.done = true;
  } else if (!res.ev.cross) {
    // le palet n'a pas franchi le milieu : l'adversaire le récupère
    s.cur = 1 - team;
    s.puck = serveSpot(s.cur);
    note = "court";
  } else {
    s.puck = [end.x, end.y];
    s.cur = halfOf(end.y);
    note = s.cur === team ? "rejoue" : null;
  }
  s.last = { seq: (s.last ? s.last.seq : 0) + 1, by: pid, team, shot, before, gk0, goal: scorer, note, dur: durMs(res.steps) };
  if (s.shots >= MAX_SHOTS) s.done = true;
  return s;
}

export function result(s) {
  if (!s.done) return null;
  const rk = rankByScore(s.order.map((id) => ({ id, score: s.score[id] })));
  return { ranking: [...rk, ...(s.extra || []).map((id) => ({ id, rank: 3, score: 0 }))] };
}

// ------------------------------------------------ robot
function value(s, team, res) {
  if (res.goal != null) return (res.goal === 1 ? 0 : 1) === team ? 10000 : -10000;
  if (!res.ev.cross) return -400;
  const p = res.bodies[0];
  if (halfOf(p.y) === team) return 70; // il revient chez nous : on rejoue
  const myY = team === 0 ? H : 0;
  const d = Math.sqrt((p.x - 0.5) ** 2 + (p.y - myY) ** 2);
  // loin de notre but et collé à une bande = tir difficile pour l'adversaire
  const edge = Math.min(p.x, W - p.x);
  return d * 40 - edge * 30;
}
export function bot(s, pid, r) {
  const team = s.order.indexOf(pid);
  const lvl = s.level || 2;
  const err = [0.06, 0.022, 0.007][lvl - 1] || 0.022;
  const n = [10, 20, 34][lvl - 1] || 20;
  const [px, py] = s.puck;
  const gy = team === 0 ? -0.06 : H + 0.06;
  const gw = goalW(s);
  const targets = [];
  for (const off of [-0.3, 0, 0.3]) {
    const gx = 0.5 + off * gw;
    targets.push([gx, gy], [-gx + 2 * PUCK_R, gy], [2 * W - gx - 2 * PUCK_R, gy]); // direct, bande gauche, bande droite
  }
  const cands = [];
  for (const [tx, ty] of targets) for (const sp of [2.6, 3.6, VMAX]) cands.push([tx - px, ty - py, sp]);
  let best = null;
  const tryShot = (dx, dy, sp) => {
    const dl = Math.sqrt(dx * dx + dy * dy) || 1;
    const vx = dx / dl * sp, vy = dy / dl * sp;
    const v = value(s, team, simulateShot(s, vx, vy)) + r.next() * 5;
    if (!best || v > best.v) best = { v, vx, vy };
  };
  for (const c of r.shuffle(cands).slice(0, Math.max(6, n - 8))) tryShot(...c);
  // quelques angles au hasard autour des meilleurs
  for (let k = 0; k < 8; k++) {
    if (best && best.v >= 10000) break;
    const a = r.next() * 6.283;
    tryShot(Math.cos(a), (team === 0 ? -1 : 1) * Math.abs(Math.sin(a)) + 0.0001, 2 + r.next() * (VMAX - 2));
  }
  const a = (r.next() + r.next() - 1) * err;
  const c = Math.cos(a), sn = Math.sin(a);
  return { type: "hit", vx: best.vx * c - best.vy * sn, vy: best.vx * sn + best.vy * c };
}
export function auto(s, pid, r) { return bot({ ...s, level: 1 }, pid, r); }
export function botDelay(s, pid, r) {
  const d = s.last ? Math.min(9000, s.last.dur + (s.last.goal != null ? 1300 : 0)) : 0;
  return d + 700 + r.next() * 600;
}
