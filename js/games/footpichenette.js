// Foot pichenette : 5 palets par équipe, vus de dessus. À ton tour, tu pichenettes UN palet.
import { fail, rankByScore } from "../engine.js";
import { simulate as sim2d, clampShot, round5, durMs } from "./lib/physique2d.js";

export const meta = {
  id: "footpichenette", name: "Foot pichenette", cat: "Adresse", min: 2, max: 2, turnTime: 40,
  color: "#15803D", desc: "Pichenette tes palets pour envoyer le ballon au fond des filets.",
  rules: [
    "Chaque équipe a 5 palets. À ton tour, tu en pichenettes UN seul.",
    "Pose ton doigt sur un de tes palets, tire vers l'arrière comme un lance-pierre, puis relâche : plus tu tires loin, plus ça part fort.",
    "Pousse le ballon dans le but adverse (en haut pour toi). Les palets rebondissent sur les bords et entre eux.",
    "Après un but, tout le monde reprend sa place et l'équipe qui a encaissé joue.",
    "Le premier à atteindre le nombre de buts gagne. Au bout de 80 tirs, le meilleur score l'emporte.",
  ],
};

export const options = [
  { key: "goals", label: "Buts", icon: "⚽", values: [[1, "1", "But en or"], [3, "3", "Standard"], [5, "5", "Long match"]], def: 3 },
  { key: "size", label: "Cages", icon: "🥅", values: [["normales", "Normales"], ["petites", "Petites", "Dur de marquer"], ["grandes", "Grandes", "Ça rentre"]], def: "normales" },
  { key: "aid", label: "Aide visée", icon: "🎯", values: [[true, "Oui", "Ligne de tir"], [false, "Non", "À l'instinct"]], def: true },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⚽", desc: "Premier à 3 buts, avec la ligne de tir.", set: { goals: 3, size: "normales", aid: true } },
  { id: "eclair", name: "But en or", emoji: "⚡", desc: "Le premier but gagne, grandes cages.", set: { goals: 1, size: "grandes", aid: true } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "Premier à 5, petites cages.", set: { goals: 5, size: "petites", aid: true } },
  { id: "pro", name: "Pro", emoji: "🧠", desc: "Premier à 3, sans ligne de tir.", set: { goals: 3, size: "normales", aid: false } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ terrain (largeur 1, l'équipe 0 défend le bas)
const W = 1, H = 1.5;
export const FIELD = { w: W, h: H };
export const PR = 0.052, BR = 0.032, VMAX = 3.8, MAX_SHOTS = 80;
const GOALW = { normales: 0.3, petites: 0.24, grandes: 0.38 };
export const goalW = (s) => GOALW[s.size] || GOALW.normales;
export function worldOf(s) {
  const gw = goalW(s), a = 0.5 - gw / 2, b = 0.5 + gw / 2;
  return {
    w: W, h: H, e: 0.72, eb: 0.9, stop: 0.012, maxT: 10,
    gaps: [{ side: "T", a, b, pass: true }, { side: "B", a, b, pass: true }],
    goals: [{ side: "T", a, b, id: 1, depth: 0.075 }, { side: "B", a, b, id: 0, depth: 0.075 }],
    posts: [{ x: a, y: 0, r: 0.012 }, { x: b, y: 0, r: 0.012 }, { x: a, y: H, r: 0.012 }, { x: b, y: H, r: 0.012 }],
  };
}
// formation de l'équipe du bas ; l'équipe du haut est le symétrique
const FORM = [[0.5, H - 0.075], [0.26, H - 0.3], [0.74, H - 0.3], [0.33, H - 0.53], [0.67, H - 0.53]];
export function kickoff() {
  const ball = [0.5, H / 2];
  const t0 = FORM.map(([x, y]) => [x, y]);
  const t1 = FORM.map(([x, y]) => [round5(W - x), round5(H - y)]);
  return [ball, ...t0, ...t1];
}
// index des corps : 0 ballon, 1..5 équipe 0, 6..10 équipe 1
export const bodyIdx = (team, k) => 1 + team * 5 + k;

export function setup(players, settings) {
  // jeu à deux : d'éventuels joueurs en trop regardent (classés derniers)
  const order = players.slice(0, 2).map((p) => p.id), extra = players.slice(2).map((p) => p.id);
  const score = {};
  order.forEach((id) => (score[id] = 0));
  return { order, extra, cur: 0, pos: kickoff(), score, target: opt(settings, "goals"), size: opt(settings, "size"), aid: opt(settings, "aid"),
    shots: 0, last: null, done: false, level: [1, 2, 3].includes(settings.level) ? settings.level : 2 };
}
export function toAct(s) { return s.done ? [] : [s.order[s.cur]]; }

export function bodiesOf(s) {
  return s.pos.map((p, i) => i === 0
    ? { x: p[0], y: p[1], vx: 0, vy: 0, r: BR, m: 0.45, mu: 0.42, damp: 0.55, pass: true }
    : { x: p[0], y: p[1], vx: 0, vy: 0, r: PR, m: 1, mu: 0.85, damp: 0.7 });
}
export function simulateShot(s, team, k, vx, vy, record = false) {
  const b = bodiesOf(s);
  const i = bodyIdx(team, k);
  // le palet tiré passe en premier (corps 0 pour le moteur) : on permute
  [b[0], b[i]] = [b[i], b[0]];
  b[0].vx = vx; b[0].vy = vy;
  const res = sim2d(worldOf(s), b, record);
  // on remet l'ordre d'origine
  const sw = (arr) => { [arr[0], arr[i]] = [arr[i], arr[0]]; };
  sw(res.bodies);
  const goal = res.ev.goals.length ? res.ev.goals[0].g : null; // id 1 = but du haut, 0 = but du bas
  if (res.frames) res.frames = res.frames.map((f) => { const g = f.slice(); g[0] = f[2 * i]; g[1] = f[2 * i + 1]; g[2 * i] = f[0]; g[2 * i + 1] = f[1]; return g; });
  return { ...res, goal, goalFrame: res.ev.goals.length ? res.ev.goals[0].f : -1 };
}

export function reduce(s, pid, a) {
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  if (a.type !== "flick") fail("Action inconnue");
  const k = a.k | 0;
  if (k < 0 || k > 4) fail("Palet inconnu");
  const shot = clampShot(a.vx, a.vy, VMAX);
  if (shot.vx * shot.vx + shot.vy * shot.vy < 0.05 * 0.05) fail("Tire un peu plus fort");
  const team = s.cur;
  const before = s.pos.map((p) => p.slice());
  const res = simulateShot(s, team, k, shot.vx, shot.vy);
  s.shots++;
  // but du haut (id 1) : marqué par l'équipe 0 ; but du bas (id 0) : marqué par l'équipe 1
  let scorer = null;
  if (res.goal != null) scorer = res.goal === 1 ? 0 : 1;
  s.last = { seq: (s.last ? s.last.seq : 0) + 1, by: pid, team, k, shot, before, goal: scorer, own: scorer != null && scorer !== team, dur: durMs(res.steps) };
  if (scorer != null) {
    const sid = s.order[scorer];
    s.score[sid]++;
    s.pos = kickoff();
    if (s.score[sid] >= s.target) { s.done = true; return s; }
    s.cur = 1 - scorer; // l'équipe qui encaisse relance
  } else {
    s.pos = res.bodies.map((b) => [b.x, b.y]);
    s.cur = 1 - s.cur;
  }
  if (s.shots >= MAX_SHOTS) s.done = true;
  return s;
}

export function result(s) {
  if (!s.done) return null;
  const rk = rankByScore(s.order.map((id) => ({ id, score: s.score[id] })));
  return { ranking: [...rk, ...(s.extra || []).map((id) => ({ id, rank: 3, score: 0 }))] };
}

// ------------------------------------------------ robot : simule des tirs candidats, garde le meilleur
function value(s, team, res) {
  if (res.goal != null) return (res.goal === 1 ? 0 : 1) === team ? 10000 : -10000;
  const [bx, by] = [res.bodies[0].x, res.bodies[0].y];
  const oppY = team === 0 ? 0 : H, myY = team === 0 ? H : 0;
  const dOpp = Math.sqrt((bx - 0.5) ** 2 + (by - oppY) ** 2), dMy = Math.sqrt((bx - 0.5) ** 2 + (by - myY) ** 2);
  let v = (dMy - dOpp) * 60;
  // danger : le ballon traîne devant notre but
  if (dMy < 0.45) v -= (0.45 - dMy) * 200;
  // un palet à nous entre le ballon et notre but, c'est rassurant
  const mine = [1, 2, 3, 4, 5].map((k) => res.bodies[k + team * 5]);
  if (mine.some((p) => (team === 0 ? p.y > by : p.y < by) && Math.abs(p.x - bx) < 0.2)) v += 15;
  return v;
}
export function bot(s, pid, r) {
  const team = s.order.indexOf(pid);
  const lvl = s.level || 2;
  const n = [8, 16, 28][lvl - 1] || 16;
  const err = [0.1, 0.055, 0.028][lvl - 1] || 0.055;
  const gw = goalW(s);
  const [bx, by] = s.pos[0];
  const gy = team === 0 ? -0.05 : H + 0.05;
  const cands = [];
  for (let k = 0; k < 5; k++) {
    const [px, py] = s.pos[bodyIdx(team, k)];
    for (const off of [0, -0.3, 0.3]) {
      const tx = 0.5 + off * gw, ux0 = tx - bx, uy0 = gy - by, ul = Math.sqrt(ux0 * ux0 + uy0 * uy0);
      const ux = ux0 / ul, uy = uy0 / ul;
      const gx = bx - ux * (PR + BR), gyy = by - uy * (PR + BR);
      let dx = gx - px, dy = gyy - py;
      const dl = Math.sqrt(dx * dx + dy * dy);
      if (dl < 1e-6) continue;
      dx /= dl; dy /= dl;
      const cos = dx * ux + dy * uy;
      if (cos < 0.25) continue;
      cands.push({ k, dx, dy, q: cos - dl * 0.5, sp: Math.min(VMAX, 1.4 + dl * 1.6 + ul * 1.3) });
    }
  }
  cands.sort((a, b) => b.q - a.q);
  let best = null;
  const tryShot = (k, vx, vy) => {
    const res = simulateShot(s, team, k, vx, vy);
    const v = value(s, team, res) + r.next() * 4;
    if (!best || v > best.v) best = { v, k, vx, vy };
  };
  for (const c of cands.slice(0, Math.ceil(n / 2))) for (const m of [0.8, 1.15]) tryShot(c.k, c.dx * c.sp * m, c.dy * c.sp * m);
  // quelques tirs au hasard vers le ballon (déblayage, défense)
  for (let t = 0; t < Math.ceil(n / 3); t++) {
    const k = r.int(5);
    const [px, py] = s.pos[bodyIdx(team, k)];
    let dx = bx - px + (r.next() - 0.5) * 0.08, dy = by - py + (r.next() - 0.5) * 0.08;
    const dl = Math.sqrt(dx * dx + dy * dy) || 1;
    const sp = 1.2 + r.next() * (VMAX - 1.2);
    tryShot(k, dx / dl * sp, dy / dl * sp);
  }
  const a = (r.next() + r.next() - 1) * err;
  const c = Math.cos(a), sn = Math.sin(a);
  return { type: "flick", k: best.k, vx: best.vx * c - best.vy * sn, vy: best.vx * sn + best.vy * c };
}
export function auto(s, pid, r) { return bot({ ...s, level: 1 }, pid, r); }
export function botDelay(s, pid, r) {
  const d = s.last ? Math.min(8000, s.last.dur + (s.last.goal != null ? 1500 : 0)) : 0;
  return d + 800 + r.next() * 700;
}
