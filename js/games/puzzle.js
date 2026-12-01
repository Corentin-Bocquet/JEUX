// Puzzle (taquin) en course : la même image et le même mélange pour tous,
// chacun fait glisser ses pièces jusqu'à reconstituer l'image. Logique pure.
import { fail } from "../engine.js";
import { opt as optOf, levelOf, raceState, gate, stopPlayer, settle, racers, rankRace, tick } from "./lib/course.js";

export const meta = {
  id: "puzzle", name: "Puzzle", cat: "Arcade", min: 1, max: 8, turnTime: 0, race: true,
  color: "#0EA5E9", desc: "La même image mélangée pour tous : remets les pièces en place avant les autres.",
  rules: ["Tout le monde reçoit la même image, découpée et mélangée exactement de la même façon.",
    "Il manque une pièce : touche une pièce de la même ligne ou de la même colonne que le trou pour la faire glisser.",
    "Remets toutes les pièces dans l'ordre : l'image doit être entière, le trou en bas à droite.",
    "Chaque pièce déplacée compte pour un coup. Le mélange est toujours faisable.",
    "Classement au temps (le plus rapide gagne) ou aux coups (le moins de coups gagne), selon l'option.",
    "Les numéros sur les pièces (option) aident à les reconnaître."],
};

export const options = [
  { key: "size", label: "Taille", icon: "🧩", values: [[3, "3 x 3", "8 pièces"], [4, "4 x 4", "15 pièces"], [5, "5 x 5", "24 pièces"]], def: 4 },
  { key: "rank", label: "Classement", icon: "🏆", values: [["time", "Temps", "Le plus rapide"], ["moves", "Coups", "Le moins de coups"]], def: "time" },
  { key: "num", label: "Numéros", icon: "🔢", values: [[1, "Oui", "Plus facile"], [0, "Non", "Image seule"]], def: 1 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🧩", desc: "4 x 4 avec numéros : le plus rapide gagne.", set: { size: 4, rank: "time", num: 1 } },
  { id: "decouverte", name: "Découverte", emoji: "🌱", desc: "Un petit 3 x 3 pour s'échauffer.", set: { size: 3, rank: "time", num: 1 } },
  { id: "econome", name: "Économe", emoji: "🧠", desc: "4 x 4 : le moins de coups gagne, pas la vitesse.", set: { size: 4, rank: "moves", num: 1 } },
  { id: "maitre", name: "Maître", emoji: "🖼️", desc: "5 x 5 sans numéros : juste l'image.", set: { size: 5, rank: "time", num: 0 } },
];
const opt = (settings, key) => optOf(options, settings, key);
export const LIMIT = { 3: 4, 4: 8, 5: 12 }; // minutes
export const SHUFFLE = { 3: 90, 4: 240, 5: 480 };
export const IMAGES = ["airhockey", "babyfoot", "backgammon", "billard", "bombe", "bonprix", "bowling", "courses", "dames", "echecs",
  "footpichenette", "geo", "loupgarou", "menteur", "mimes", "minigolf", "petanque", "roue", "snake", "totem", "labyrinthe", "petitschevaux", "serpents", "million", "emojifilm"];

// ------------------------------------------------ plateau
// plateau = chaîne : pour chaque case, la pièce qui s'y trouve (sa case d'origine en base 36) ;
// la pièce n*n-1 est le trou.
export const dec = (str) => [...str].map((c) => parseInt(c, 36));
export const enc = (b) => b.map((x) => x.toString(36)).join("");
export const solved = (b) => b.every((x, i) => x === i);
export const inPlace = (b) => b.reduce((k, x, i) => k + (x === i && x !== b.length - 1 ? 1 : 0), 0);
const adj = (n, i) => {
  const r = Math.floor(i / n), c = i % n, out = [];
  if (r > 0) out.push(i - n); if (c < n - 1) out.push(i + 1); if (r < n - 1) out.push(i + n); if (c > 0) out.push(i - 1);
  return out;
};

// glisse la pièce de la case i (même ligne ou colonne que le trou) : renvoie le nombre de pièces déplacées
export function slideAt(b, n, i) {
  const e = b.indexOf(n * n - 1);
  if (i === e || i < 0 || i >= n * n) return 0;
  const sameRow = Math.floor(i / n) === Math.floor(e / n), sameCol = i % n === e % n;
  if (!sameRow && !sameCol) return 0;
  const st = sameRow ? (i > e ? 1 : -1) : i > e ? n : -n;
  let k = 0;
  for (let j = e; j !== i; j += st) { b[j] = b[j + st]; k++; }
  b[i] = n * n - 1;
  return k;
}

export function shuffle(n, rand) {
  const b = [...Array(n * n).keys()];
  let e = n * n - 1, prev = -1;
  for (let k = 0; k < SHUFFLE[n] || solved(b) || inPlace(b) > (n * n) / 3; k++) {
    const opts = adj(n, e).filter((j) => j !== prev);
    const j = rand.pick(opts);
    b[e] = b[j]; b[j] = n * n - 1; prev = e; e = j;
  }
  return b;
}

export function setup(players, settings, rand) {
  const n = opt(settings, "size");
  const b = enc(shuffle(n, rand));
  const s = raceState(players, LIMIT[n] * 60, () => ({ b, mv: 0 }));
  return Object.assign(s, { n, img: rand.pick(IMAGES), rank: opt(settings, "rank"), num: opt(settings, "num"), level: levelOf(settings) });
}

export function toAct(s) { return racers(s); }

export function reduce(s, pid, a) {
  if (gate(s, pid, a)) return s;
  if (a.type !== "move") fail("Action inconnue");
  const P = s.p[pid];
  const b = dec(P.b);
  const k = slideAt(b, s.n, a.i | 0);
  if (!k) fail("Cette pièce ne peut pas glisser");
  P.b = enc(b); P.mv += k;
  s.last = { id: pid, t: "move" };
  if (solved(b)) {
    const now = a.now || 0;
    stopPlayer(s, pid, now, "won");
    s.last = { id: pid, t: "done" };
    settle(s, now);
  }
  return s;
}

export const progOf = (s, id) => (s.p[id].st === "won" ? 1 : inPlace(dec(s.p[id].b)) / (s.n * s.n - 1));
export function result(s) {
  if (!s.done) return null;
  return { ranking: rankRace(s, {
    wonKey: (id) => (s.rank === "moves" ? [s.p[id].mv, s.p[id].t] : [s.p[id].t, s.p[id].mv]),
    prog: (id) => progOf(s, id),
    score: (id) => Math.round(100 * progOf(s, id)) }) };
}

// ------------------------------------------------ robot
// méthode humaine : ligne par ligne (les deux dernières pièces d'une ligne ensemble), puis les deux
// dernières lignes colonne par colonne, puis le dernier carré. Chaque étape : plus court chemin
// (parcours en largeur sur les positions des pièces visées et du trou, les autres pièces étant libres).
const GROUPS = {};
export function groups(n) {
  if (GROUPS[n]) return GROUPS[n];
  const g = [];
  for (let r = 0; r < n - 2; r++) {
    for (let c = 0; c < n - 2; c++) g.push([r * n + c]);
    g.push([r * n + n - 2, r * n + n - 1]);
  }
  for (let c = 0; c < n - 2; c++) g.push([(n - 2) * n + c, (n - 1) * n + c]);
  g.push([(n - 2) * n + n - 2, (n - 2) * n + n - 1, (n - 1) * n + n - 2]);
  return (GROUPS[n] = g);
}

// prochain coup (case à faire glisser dans le trou) pour placer le groupe en cours
export function solveStep(b, n) {
  const N = n * n, G = groups(n);
  const locked = Array(N).fill(false);
  for (const grp of G) {
    if (grp.every((t) => b[t] === t)) { grp.forEach((t) => (locked[t] = true)); continue; }
    // état : positions des pièces du groupe puis du trou, codées en base N
    const pos = grp.map((t) => b.indexOf(t)), e0 = b.indexOf(N - 1);
    const code = (ps, e) => ps.reduce((acc, p) => acc * N + p, 0) * N + e;
    const start = code(pos, e0);
    const prev = new Map([[start, -1]]);
    const q = [[pos, e0]];
    for (let qi = 0; qi < q.length; qi++) {
      const [ps, e] = q[qi];
      if (ps.every((p, k) => p === grp[k])) {
        // on remonte jusqu'au premier coup
        let cur = code(ps, e);
        while (prev.get(cur) !== start) cur = prev.get(cur);
        return cur % N; // case où le trou va : la pièce à faire glisser
      }
      const from = code(ps, e);
      for (const j of adj(n, e)) {
        if (locked[j]) continue;
        const nps = ps.map((p) => (p === j ? e : p));
        const c = code(nps, j);
        if (prev.has(c)) continue;
        prev.set(c, from);
        q.push([nps, j]);
      }
    }
    return null;
  }
  return null;
}

export function bot(s, pid, rand) {
  if (s.done) return null;
  const P = s.p[pid];
  if (!P || P.st !== "play") return null;
  const b = dec(P.b), n = s.n;
  const noise = { 1: 0.22, 2: 0.06, 3: 0 }[s.level] || 0.06;
  const e = b.indexOf(n * n - 1);
  if (P.mv < SHUFFLE[n] * 2 && rand.next() < noise) return { type: "move", i: rand.pick(adj(n, e)) };
  const i = solveStep(b, n);
  return { type: "move", i: i == null ? rand.pick(adj(n, e)) : i };
}
export function botDelay(s, pid, rand) {
  return ({ 1: 760, 2: 520, 3: 380 }[s.level] || 520) * (0.7 + rand.next() * 0.6);
}
export const auto = tick;
