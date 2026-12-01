// Labyrinthe en course : le même labyrinthe pour tous, chacun guide son pion jusqu'à la sortie.
// Un geste fait filer le pion dans le couloir jusqu'au prochain carrefour. Plusieurs manches.
// Logique pure : le labyrinthe se recalcule à partir de sa graine (état minuscule).
import { fail, rng } from "../engine.js";
import { opt as optOf, levelOf, mix, raceState, gate, stopPlayer, settle, endRace, racers, rankKeys, tick } from "./lib/course.js";

export const meta = {
  id: "labyrinthe", name: "Labyrinthe", cat: "Arcade", min: 1, max: 8, turnTime: 0, race: true,
  color: "#65A30D", desc: "Le même labyrinthe pour tous : le premier à la sortie gagne la manche.",
  rules: ["Tout le monde part du même coin, dans le même labyrinthe. La sortie (le drapeau) est dans le coin opposé.",
    "Glisse ton doigt (ou utilise les flèches) : ton pion file dans le couloir jusqu'au prochain carrefour.",
    "Tu vois les pions des autres avancer en direct.",
    "À chaque manche, le 1er arrivé marque autant de points qu'il y a de joueurs, le 2e un de moins, et ainsi de suite.",
    "Brouillard (option) : tu ne vois que les couloirs autour de ton pion.",
    "Le plus de points après la dernière manche gagne (à égalité : le temps total le plus court)."],
};

export const options = [
  { key: "size", label: "Taille", icon: "🧭", values: [[1, "Petit", "8 x 11"], [2, "Moyen", "11 x 15"], [3, "Grand", "14 x 19"]], def: 2 },
  { key: "rounds", label: "Manches", icon: "🔁", values: [[1, "1", "Une seule"], [3, "3", "Standard"], [5, "5", "Longue"]], def: 3 },
  { key: "fog", label: "Brouillard", icon: "🌫️", values: [[0, "Non", "Tout est visible"], [1, "Oui", "Vue réduite"]], def: 0 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🌿", desc: "Labyrinthe moyen, 3 manches, tout est visible.", set: { size: 2, rounds: 3, fog: 0 } },
  { id: "sprint", name: "Sprint", emoji: "⚡", desc: "5 petits labyrinthes à toute vitesse.", set: { size: 1, rounds: 5, fog: 0 } },
  { id: "brouillard", name: "Brouillard", emoji: "🌫️", desc: "3 manches dans la brume : tu ne vois que autour de toi.", set: { size: 2, rounds: 3, fog: 1 } },
  { id: "geant", name: "Géant", emoji: "🏔️", desc: "Un seul grand labyrinthe dans le brouillard.", set: { size: 3, rounds: 1, fog: 1 } },
];
const opt = (settings, key) => optOf(options, settings, key);
export const SIZES = { 1: { w: 8, h: 11, t: 90 }, 2: { w: 11, h: 15, t: 150 }, 3: { w: 14, h: 19, t: 240 } };

// ------------------------------------------------ labyrinthe
// case = masque des passages ouverts : 1 haut, 2 droite, 4 bas, 8 gauche
export const DIR = { u: { b: 1, dr: -1, dc: 0, o: 4 }, r: { b: 2, dr: 0, dc: 1, o: 8 }, d: { b: 4, dr: 1, dc: 0, o: 1 }, l: { b: 8, dr: 0, dc: -1, o: 2 } };
const DK = ["u", "r", "d", "l"];
const MAZES = {};
export function maze(w, hh, seed) {
  const key = w + "x" + hh + ":" + seed;
  if (MAZES[key]) return MAZES[key];
  const r = rng(seed);
  const m = Array(w * hh).fill(0), seen = Array(w * hh).fill(false);
  const stack = [0];
  seen[0] = true;
  while (stack.length) {
    const i = stack[stack.length - 1], row = Math.floor(i / w), col = i % w;
    const next = DK.filter((d) => {
      const rr = row + DIR[d].dr, cc = col + DIR[d].dc;
      return rr >= 0 && rr < hh && cc >= 0 && cc < w && !seen[rr * w + cc];
    });
    if (!next.length) { stack.pop(); continue; }
    const d = r.pick(next), j = (row + DIR[d].dr) * w + col + DIR[d].dc;
    m[i] |= DIR[d].b; m[j] |= DIR[d].o; seen[j] = true;
    stack.push(j);
  }
  // quelques murs en moins : plusieurs chemins possibles, plus de choix aux carrefours
  const extra = Math.round(w * hh * 0.04);
  for (let k = 0; k < extra; k++) {
    const i = r.int(w * hh), row = Math.floor(i / w), col = i % w;
    const d = r.pick(["r", "d"]), rr = row + DIR[d].dr, cc = col + DIR[d].dc;
    if (rr < hh && cc < w) { m[i] |= DIR[d].b; m[rr * w + cc] |= DIR[d].o; }
  }
  // distances jusqu'à la sortie (pour les robots et la progression)
  const exit = w * hh - 1, dist = Array(w * hh).fill(-1);
  dist[exit] = 0;
  const q = [exit];
  for (let qi = 0; qi < q.length; qi++) {
    const i = q[qi];
    for (const d of DK) if (m[i] & DIR[d].b) {
      const j = step(w, i, d);
      if (dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
    }
  }
  const keys = Object.keys(MAZES);
  if (keys.length > 12) delete MAZES[keys[0]];
  return (MAZES[key] = { w, h: hh, m, dist, exit });
}
const step = (w, i, d) => i + DIR[d].dr * w + DIR[d].dc;
const openings = (M, i) => DK.filter((d) => M.m[i] & DIR[d].b);
export const mazeOf = (s) => maze(s.w, s.h, s.mz);

// déplacement : le pion file dans le couloir jusqu'à un carrefour, un cul-de-sac ou la sortie
export function walk(M, pos, d) {
  if (!DIR[d] || !(M.m[pos] & DIR[d].b)) return null;
  const path = [];
  let cur = pos, dir = d;
  for (let guard = 0; guard < M.w * M.h; guard++) {
    cur = step(M.w, cur, dir);
    path.push(cur);
    if (cur === M.exit) break;
    const op = openings(M, cur).filter((x) => x !== DK[(DK.indexOf(dir) + 2) % 4]);
    if (op.length !== 1) break;
    dir = op[0];
  }
  return path;
}

function freshPlayer() { return { pos: 0, mv: 0, lp: [] }; }

export function setup(players, settings, rand) {
  const sz = SIZES[opt(settings, "size")];
  const s = raceState(players, sz.t, () => ({ ...freshPlayer(), pts: 0, tt: 0 }));
  return Object.assign(s, { w: sz.w, h: sz.h, mz: rand.int(4294967296), rd: 0, rounds: opt(settings, "rounds"), fog: opt(settings, "fog"),
    level: levelOf(settings), prev: null });
}

export function toAct(s) { return racers(s); }

// fin de manche : points, puis manche suivante ou fin de partie
export function endRound(s, by, now) {
  const n = s.ids.length;
  const order = s.ids.filter((id) => s.p[id].st === "won").sort((a, b) => s.p[a].pl - s.p[b].pl);
  for (const id of s.ids) {
    const P = s.p[id];
    if (P.st === "won") { P.pts += n - P.pl + 1; P.tt += P.t; } else P.tt += s.limit * 1000;
  }
  s.prev = { rd: s.rd, order, by };
  if (s.rd + 1 < s.rounds) {
    s.rd++;
    s.mz = mix(s.mz, s.rd);
    s.t0 = now || 1;
    s.fin = 0;
    for (const id of s.ids) { const P = s.p[id]; Object.assign(P, freshPlayer(), { st: "play", t: 0 }); delete P.pl; }
    return;
  }
  endRace(s, by);
}

export function reduce(s, pid, a) {
  if (gate(s, pid, a, endRound)) return s;
  if (a.type !== "move") fail("Action inconnue");
  const P = s.p[pid];
  const M = mazeOf(s);
  const path = walk(M, P.pos, a.d);
  if (!path) fail("Il y a un mur par là");
  P.pos = path[path.length - 1]; P.lp = path; P.mv += path.length;
  s.last = { id: pid, t: "move" };
  if (P.pos === M.exit) {
    const now = a.now || 0;
    stopPlayer(s, pid, now, "won");
    s.last = { id: pid, t: "exit", pl: P.pl };
    settle(s, now, endRound);
  }
  return s;
}

export const progOf = (s, id) => {
  const M = mazeOf(s), P = s.p[id];
  return P.st === "won" ? 1 : 1 - M.dist[P.pos] / Math.max(1, M.dist[0]);
};

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankKeys(s.ids, (id) => [-s.p[id].pts, s.p[id].tt], (id) => s.p[id].pts) };
}

// ------------------------------------------------ robot
// connaît le plus court chemin ; aux carrefours, les robots moins forts se trompent parfois de couloir
export function bot(s, pid, rand) {
  if (s.done) return null;
  const P = s.p[pid];
  if (!P || P.st !== "play") return null;
  const M = mazeOf(s);
  const op = openings(M, P.pos);
  const good = op.filter((d) => M.dist[step(M.w, P.pos, d)] === M.dist[P.pos] - 1);
  const err = { 1: 0.4, 2: 0.18, 3: 0.03 }[s.level] || 0.18;
  if (op.length > 1 && P.mv < M.dist[0] * 4 && rand.next() < err) {
    const bad = op.filter((d) => !good.includes(d));
    if (bad.length) return { type: "move", d: rand.pick(bad) };
  }
  return { type: "move", d: good.length ? rand.pick(good) : rand.pick(op) };
}
export function botDelay(s, pid, rand) {
  const P = s.p[pid];
  // temps de réflexion à chaque carrefour (plus long dans un grand labyrinthe), puis le temps du trajet
  const base = ({ 1: 1500, 2: 1100, 3: 800 }[s.level] || 1100) * (s.w / 11) * (0.7 + rand.next() * 0.6);
  // début de manche : le temps de découvrir le labyrinthe
  return base + (P && P.mv === 0 ? 1500 : 0) + (P && P.lp ? P.lp.length * 70 : 0);
}
export const auto = tick;
