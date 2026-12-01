// 2048 en course : même graine pour tous, chacun fait glisser ses tuiles sur son plateau.
// Les tuiles qui apparaissent dépendent de la graine et du numéro du coup : à coups identiques,
// tout le monde reçoit les mêmes tuiles. Logique pure, testable sous Node.
import { fail, rng } from "../engine.js";
import { opt as optOf, levelOf, mix, raceState, gate, stopPlayer, settle, endRace, racers, rankKeys, tick } from "./lib/course.js";

export const meta = {
  id: "g2048", name: "2048", cat: "Arcade", min: 1, max: 8, turnTime: 0, race: true,
  color: "#EA580C", desc: "Même plateau, mêmes tuiles pour tous : fais le plus gros score avant la fin du chrono.",
  rules: ["Tout le monde part du même plateau et reçoit les mêmes nouvelles tuiles au même numéro de coup.",
    "Glisse ton doigt (ou utilise les flèches) : toutes les tuiles filent dans ce sens.",
    "Deux tuiles identiques qui se touchent fusionnent : 2 + 2 = 4, 4 + 4 = 8… et tu marques la valeur obtenue.",
    "Après chaque coup, une nouvelle tuile (2 ou 4) apparaît. Plus de coup possible : ta course s'arrête.",
    "Objectif Score : le plus gros score à la fin du chrono gagne. Objectif 2048 : le premier qui fabrique la tuile 2048 gagne.",
    "Tu vois en direct le score et la plus grosse tuile des autres."],
};

export const options = [
  { key: "size", label: "Plateau", icon: "🔲", values: [[4, "4 x 4", "Classique"], [5, "5 x 5", "Plus d'espace"]], def: 4 },
  { key: "limit", label: "Chrono", icon: "⏱️", values: [[3, "3 min", "Éclair"], [5, "5 min", "Standard"], [10, "10 min", "Marathon"]], def: 3 },
  { key: "goal", label: "Objectif", icon: "🎯", values: [["score", "Score", "Le plus gros"], ["2048", "2048", "Le premier"]], def: "score" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🔥", desc: "4 x 4, 3 minutes : le plus gros score gagne.", set: { size: 4, limit: 3, goal: "score" } },
  { id: "course", name: "Course au 2048", emoji: "🏁", desc: "Le premier à fabriquer la tuile 2048 gagne (10 minutes max).", set: { size: 4, limit: 10, goal: "2048" } },
  { id: "grand", name: "Grand plateau", emoji: "🧱", desc: "5 x 5 pendant 5 minutes : des scores énormes.", set: { size: 5, limit: 5, goal: "score" } },
];
const opt = (settings, key) => optOf(options, settings, key);

// ------------------------------------------------ plateau
// plateau = chaîne, un caractère par case : exposant en base 36 ("0" vide, "1" = 2, "b" = 2048)
export const dec = (str) => [...str].map((c) => parseInt(c, 36));
export const enc = (b) => b.map((e) => e.toString(36)).join("");
export const GOAL = 11; // 2^11 = 2048
const DIRS = ["u", "r", "d", "l"];

// lignes à faire glisser vers leur début, selon la direction
function lines(n, d) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const l = [];
    for (let j = 0; j < n; j++) {
      if (d === "l") l.push(k * n + j);
      else if (d === "r") l.push(k * n + (n - 1 - j));
      else if (d === "u") l.push(j * n + k);
      else l.push((n - 1 - j) * n + k);
    }
    out.push(l);
  }
  return out;
}
const LINES = {};
const linesOf = (n, d) => (LINES[n + d] = LINES[n + d] || lines(n, d));

// glissement : nouveau plateau, points gagnés, trajets des tuiles [départ, arrivée, fusion?]
export function slide(b, n, d) {
  const nb = Array(n * n).fill(0);
  const paths = [];
  let gain = 0, moved = false;
  for (const l of linesOf(n, d)) {
    let w = 0, open = -1; // open : position (dans la ligne) d'une tuile encore fusionnable
    for (let j = 0; j < n; j++) {
      const e = b[l[j]];
      if (!e) continue;
      if (open >= 0 && nb[l[open]] === e) {
        nb[l[open]] = e + 1; gain += 2 ** (e + 1);
        paths.push([l[j], l[open], 1]);
        moved = true; open = -1;
      } else {
        nb[l[w]] = e;
        paths.push([l[j], l[w], 0]);
        if (w !== j) moved = true;
        open = w; w++;
      }
    }
  }
  return { b: nb, gain, moved, paths };
}
export const canMove = (b, n) => DIRS.some((d) => slide(b, n, d).moved);

// nouvelle tuile : position et valeur tirées de la graine et du numéro de tirage k
export function spawn(b, seed, k) {
  const empty = [];
  b.forEach((e, i) => { if (!e) empty.push(i); });
  if (!empty.length) return -1;
  const r = rng(mix(seed, k));
  const at = empty[r.int(empty.length)];
  b[at] = r.next() < 0.9 ? 1 : 2;
  return at;
}

// un coup complet (utilisé par reduce et par la vue pour jouer sans attendre le serveur)
export function play(P, n, seed, d) {
  const b = dec(P.b);
  const r = slide(b, n, d);
  if (!r.moved) return null;
  const at = spawn(r.b, seed, P.mv + 2);
  return { b: r.b, gain: r.gain, at, paths: r.paths };
}
export const maxOf = (str) => Math.max(...dec(str));

export function setup(players, settings, rand) {
  const n = opt(settings, "size");
  const seed = rand.int(4294967296);
  const b = Array(n * n).fill(0);
  spawn(b, seed, 0); spawn(b, seed, 1);
  const s = raceState(players, opt(settings, "limit") * 60, () => ({ b: enc(b), sc: 0, mv: 0 }));
  return Object.assign(s, { n, seed, goal: opt(settings, "goal"), level: levelOf(settings) });
}

export function toAct(s) { return racers(s); }

export function reduce(s, pid, a) {
  if (gate(s, pid, a)) return s;
  if (a.type !== "move") fail("Action inconnue");
  if (!DIRS.includes(a.d)) fail("Direction inconnue");
  const P = s.p[pid];
  const r = play(P, s.n, s.seed, a.d);
  if (!r) fail("Rien ne bouge dans ce sens");
  P.b = enc(r.b); P.sc += r.gain; P.mv++;
  const now = a.now || 0;
  s.last = { id: pid, mv: P.mv, g: r.gain };
  if (s.goal === "2048" && Math.max(...r.b) >= GOAL) {
    stopPlayer(s, pid, now, "won");
    endRace(s, "goal");
    return s;
  }
  if (!canMove(r.b, s.n)) { stopPlayer(s, pid, now, "stuck"); settle(s, now); }
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankKeys(s.ids, (id) => [s.p[id].st === "won" ? 0 : 1, -s.p[id].sc], (id) => s.p[id].sc) };
}

// ------------------------------------------------ robot
// évaluation : tuiles rangées en serpent depuis un coin, cases libres, voisins fusionnables
const WEIGHTS = {};
function weights(n) {
  if (WEIGHTS[n]) return WEIGHTS[n];
  const w = Array(n * n).fill(0);
  let k = n * n;
  for (let r = n - 1; r >= 0; r--) {
    const row = (n - 1 - r) % 2 === 0 ? [...Array(n).keys()] : [...Array(n).keys()].reverse();
    for (const c of row) w[r * n + c] = 1.9 ** (k-- * 0.9);
  }
  return (WEIGHTS[n] = w);
}
export function evalBoard(b, n) {
  const w = weights(n);
  let v = 0, empty = 0, pairs = 0;
  for (let i = 0; i < b.length; i++) {
    if (!b[i]) { empty++; continue; }
    v += w[i] * 2 ** b[i];
    if (i % n < n - 1 && b[i + 1] === b[i]) pairs++;
    if (i + n < b.length && b[i + n] === b[i]) pairs++;
  }
  const top = 2 ** Math.max(...b);
  return v / w[n * (n - 1)] + top * (empty * 0.9 + pairs * 0.4);
}
function search(b, n, seed, mv, depth) {
  let best = -Infinity;
  for (const d of DIRS) {
    const r = slide(b, n, d);
    if (!r.moved) continue;
    spawn(r.b, seed, mv + 2);
    const v = depth > 1 && canMove(r.b, n) ? search(r.b, n, seed, mv + 1, depth - 1) : evalBoard(r.b, n) - (canMove(r.b, n) ? 0 : 1e12);
    if (v > best) best = v;
  }
  return best === -Infinity ? -1e12 : best;
}
export function bot(s, pid, rand) {
  if (s.done) return null;
  const P = s.p[pid];
  if (!P || P.st !== "play") return null;
  const b = dec(P.b);
  const ok = DIRS.filter((d) => slide(b, s.n, d).moved);
  if (!ok.length) return null;
  const lvl = s.level || 2;
  // le robot facile joue souvent au hasard, le moyen parfois
  if (rand.next() < ({ 1: 0.35, 2: 0.08, 3: 0 }[lvl] || 0)) return { type: "move", d: rand.pick(ok) };
  const depth = lvl === 3 ? 3 : lvl === 2 ? 2 : 1;
  let best = null, bv = -Infinity;
  for (const d of ok) {
    const r = slide(b, s.n, d);
    spawn(r.b, s.seed, P.mv + 2);
    const v = depth > 1 && canMove(r.b, s.n) ? search(r.b, s.n, s.seed, P.mv + 1, depth - 1) : evalBoard(r.b, s.n);
    if (v > bv) { bv = v; best = d; }
  }
  return { type: "move", d: best };
}
export function botDelay(s, pid, rand) {
  return ({ 1: 950, 2: 650, 3: 450 }[s.level] || 650) * (0.7 + rand.next() * 0.6);
}
export const auto = tick;
