// Démineur en course : la même grille pour tous, la même première case ouverte,
// chacun déblaie sa copie. Le plus rapide à tout ouvrir gagne. Logique pure.
import { fail } from "../engine.js";
import { opt as optOf, levelOf, raceState, gate, stopPlayer, settle, racers, rankRace, tick } from "./lib/course.js";

export const meta = {
  id: "demineur", name: "Démineur", cat: "Arcade", min: 1, max: 8, turnTime: 0, race: true,
  color: "#475569", desc: "La même grille pour tous : ouvre toutes les cases sans mine avant les autres.",
  rules: ["Tout le monde reçoit exactement la même grille, avec la même zone de départ déjà ouverte.",
    "Touche une case pour l'ouvrir. Un chiffre indique combien de mines touchent cette case (diagonales comprises).",
    "Pose un drapeau sur une mine : appui long sur la case, ou active le mode drapeau.",
    "Touche un chiffre déjà entouré du bon nombre de drapeaux pour ouvrir d'un coup toutes ses voisines.",
    "Mine touchée : selon l'option, tu es éliminé ou tu prends 20 secondes de pénalité et tu continues.",
    "Le premier à ouvrir toutes les cases sans mine gagne. Les autres sont classés par cases ouvertes."],
};

export const options = [
  { key: "size", label: "Grille", icon: "🔲", values: [[1, "Petite", "8 x 8, 10 mines"], [2, "Moyenne", "10 x 13, 22 mines"], [3, "Grande", "12 x 16, 38 mines"]], def: 2 },
  { key: "boom", label: "Mine", icon: "💥", values: [["out", "Éliminé", "Une seule chance"], ["pen", "Pénalité", "+20 secondes"]], def: "out" },
  { key: "limit", label: "Chrono", icon: "⏱️", values: [[3, "3 min"], [5, "5 min"], [10, "10 min"]], def: 5 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "💣", desc: "Grille moyenne, une mine et c'est fini, 5 minutes.", set: { size: 2, boom: "out", limit: 5 } },
  { id: "debutant", name: "Débutant", emoji: "🌱", desc: "Petite grille, une mine coûte 20 secondes, 3 minutes.", set: { size: 1, boom: "pen", limit: 3 } },
  { id: "expert", name: "Expert", emoji: "🧠", desc: "Grande grille piégée, élimination, 10 minutes.", set: { size: 3, boom: "out", limit: 10 } },
  { id: "survie", name: "Increvable", emoji: "🛡️", desc: "Grande grille mais chaque mine ne coûte que 20 secondes.", set: { size: 3, boom: "pen", limit: 10 } },
];
const opt = (settings, key) => optOf(options, settings, key);
export const SIZES = { 1: { w: 8, h: 8, m: 10 }, 2: { w: 10, h: 13, m: 22 }, 3: { w: 12, h: 16, m: 38 } };
export const PENALTY = 20000;

// ------------------------------------------------ grille
// vue d'un joueur : chaîne, un caractère par case : "0" fermée, "1" ouverte, "2" drapeau, "3" mine explosée
export function neighbors(w, hh, i) {
  const r = Math.floor(i / w), c = i % w, out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < hh && cc >= 0 && cc < w) out.push(rr * w + cc);
  }
  return out;
}
const NB = {};
export const nbOf = (s, i) => {
  const k = s.w + "x" + s.h;
  if (!NB[k]) NB[k] = Array.from({ length: s.w * s.h }, (_, j) => neighbors(s.w, s.h, j));
  return NB[k][i];
};
// carte des mines (true/false) et des chiffres, recalculées depuis la liste compacte s.mines
const MAPS = {};
export function mapsOf(s) {
  const k = s.w + "x" + s.h + ":" + s.mines.join(",");
  if (MAPS[k]) return MAPS[k];
  const mine = Array(s.w * s.h).fill(false);
  for (const i of s.mines) mine[i] = true;
  const num = mine.map((m, i) => (m ? -1 : nbOf(s, i).filter((j) => mine[j]).length));
  const keys = Object.keys(MAPS);
  if (keys.length > 20) delete MAPS[keys[0]];
  return (MAPS[k] = { mine, num });
}

// ouvre une case (et la zone vide autour) dans le tableau v ; renvoie le nombre de cases ouvertes
export function open(s, v, i) {
  const { num } = mapsOf(s);
  let n = 0;
  const stack = [i];
  while (stack.length) {
    const j = stack.pop();
    if (v[j] !== "0") continue;
    v[j] = "1"; n++;
    if (num[j] === 0) for (const k of nbOf(s, j)) if (v[k] === "0") stack.push(k);
  }
  return n;
}
export const safeCount = (s) => s.w * s.h - s.mines.length;
export const openedOf = (str) => { let n = 0; for (const ch of str) if (ch === "1") n++; return n; };

export function setup(players, settings, rand) {
  const { w, h: hh, m } = SIZES[opt(settings, "size")];
  // case de départ loin des bords, sans mine autour : elle s'ouvre sur une belle zone
  const r0 = 2 + rand.int(hh - 4), c0 = 2 + rand.int(w - 4), first = r0 * w + c0;
  const ban = new Set([first, ...neighbors(w, hh, first)]);
  const mines = rand.shuffle([...Array(w * hh).keys()].filter((i) => !ban.has(i))).slice(0, m).sort((a, b) => a - b);
  const base = { w, h: hh, mines };
  const v = Array(w * hh).fill("0");
  open(base, v, first);
  const s = raceState(players, opt(settings, "limit") * 60, () => ({ v: v.join(""), b: 0, mv: 0 }));
  return Object.assign(s, base, { first, boom: opt(settings, "boom"), level: levelOf(settings) });
}

export function toAct(s) { return racers(s); }

function checkWin(s, pid, now) {
  const P = s.p[pid];
  if (openedOf(P.v) === safeCount(s)) {
    stopPlayer(s, pid, now, "won", P.b * (s.boom === "pen" ? PENALTY : 0));
    s.last = { id: pid, t: "win" };
  }
}

export function reduce(s, pid, a) {
  if (gate(s, pid, a)) return s;
  const now = a.now || 0;
  const P = s.p[pid];
  const N = s.w * s.h;
  const i = a.i | 0;
  if (i < 0 || i >= N) fail("Case invalide");
  const v = [...P.v];
  const { mine, num } = mapsOf(s);
  if (a.type === "flag") {
    if (v[i] === "1" || v[i] === "3") fail("Case déjà ouverte");
    v[i] = v[i] === "2" ? "0" : "2";
    P.v = v.join(""); P.mv++;
    s.last = { id: pid, t: "flag" };
    return s;
  }
  if (a.type !== "open") fail("Action inconnue");
  // cases à ouvrir : la case elle-même, ou ses voisines si c'est un chiffre entouré de ses drapeaux
  let targets;
  if (v[i] === "1") {
    const nb = nbOf(s, i);
    const flags = nb.filter((j) => v[j] === "2" || v[j] === "3").length;
    if (num[i] <= 0) fail("Case déjà ouverte");
    if (flags !== num[i]) fail("Pose d'abord tous les drapeaux autour de ce chiffre");
    targets = nb.filter((j) => v[j] === "0");
    if (!targets.length) fail("Rien à ouvrir autour");
  } else if (v[i] === "2") fail("Enlève d'abord le drapeau");
  else if (v[i] === "3") fail("Case déjà ouverte");
  else targets = [i];
  P.mv++;
  const hit = targets.filter((j) => mine[j]);
  if (hit.length) {
    if (s.boom === "out") {
      v[hit[0]] = "3"; P.v = v.join(""); P.b++;
      stopPlayer(s, pid, now, "dead");
      s.last = { id: pid, t: "boom", i: hit[0] };
      settle(s, now);
      return s;
    }
    for (const j of hit) v[j] = "3";
    P.b += hit.length;
    s.last = { id: pid, t: "boom", i: hit[0] };
  } else s.last = { id: pid, t: "open" };
  for (const j of targets) if (!mine[j]) open(s, v, j);
  P.v = v.join("");
  checkWin(s, pid, now);
  settle(s, now);
  return s;
}

export const progOf = (s, id) => openedOf(s.p[id].v) / safeCount(s);
export const scoreOfP = (s, id) => Math.round(100 * progOf(s, id));
export function result(s) {
  if (!s.done) return null;
  return { ranking: rankRace(s, { prog: (id) => progOf(s, id), score: (id) => scoreOfP(s, id) }) };
}

// ------------------------------------------------ robot
// déductions : chiffre satisfait (voisines sûres), chiffre saturé (voisines minées),
// et au niveau fort la comparaison de deux chiffres voisins (inclusion).
export function deduce(s, v, deep) {
  const { num } = mapsOf(s);
  const safe = new Set(), mines = new Set();
  const cons = [];
  for (let i = 0; i < v.length; i++) {
    if (v[i] !== "1" || num[i] <= 0) continue;
    const nb = nbOf(s, i);
    const U = nb.filter((j) => v[j] === "0");
    if (!U.length) continue;
    const need = num[i] - nb.filter((j) => v[j] === "2" || v[j] === "3").length;
    cons.push({ i, U, need });
    if (need === 0) U.forEach((j) => safe.add(j));
    else if (need === U.length) U.forEach((j) => mines.add(j));
  }
  if (deep && !safe.size && !mines.size) {
    for (const A of cons) for (const B of cons) {
      if (A === B || A.U.length >= B.U.length || !A.U.every((j) => B.U.includes(j))) continue;
      const diff = B.U.filter((j) => !A.U.includes(j)), dn = B.need - A.need;
      if (dn === 0) diff.forEach((j) => safe.add(j));
      else if (dn === diff.length) diff.forEach((j) => mines.add(j));
    }
  }
  return { safe: [...safe], mines: [...mines], cons };
}

export function bot(s, pid, rand) {
  if (s.done) return null;
  const P = s.p[pid];
  if (!P || P.st !== "play") return null;
  const v = [...P.v];
  const lvl = s.level || 2;
  const { mine } = mapsOf(s);
  // drapeau mal posé (robot facile) : il finit par s'en rendre compte
  const wrong = v.findIndex((x, i) => x === "2" && !mine[i]);
  const { safe, mines, cons } = deduce(s, v, lvl >= 2);
  if (wrong >= 0 && !safe.length && rand.next() < 0.5) return { type: "flag", i: wrong };
  // le robot facile se trompe de temps en temps
  if (lvl === 1 && rand.next() < 0.03) {
    const closed = v.map((x, i) => (x === "0" ? i : -1)).filter((i) => i >= 0);
    if (closed.length) return { type: rand.next() < 0.5 ? "flag" : "open", i: rand.pick(closed) };
  }
  if (safe.length) return { type: "open", i: rand.pick(safe) };
  if (mines.length) return { type: "flag", i: rand.pick(mines) };
  // aucune certitude : il faut tenter sa chance
  const closed = [];
  for (let i = 0; i < v.length; i++) if (v[i] === "0") closed.push(i);
  if (!closed.length) return null;
  if (lvl === 1) return { type: "open", i: rand.pick(closed) };
  // estimation du risque de chaque case fermée
  const flagged = v.filter((x) => x === "2" || x === "3").length;
  const density = Math.max(0, s.mines.length - flagged) / closed.length;
  const risk = {};
  for (const c of cons) for (const j of c.U) risk[j] = Math.max(risk[j] || 0, c.need / c.U.length);
  let best = [], bv = 2;
  for (const i of closed) {
    let r = risk[i] != null ? risk[i] : density;
    if (lvl === 3 && risk[i] == null) r -= 0.02 * (8 - nbOf(s, i).length); // les coins s'ouvrent plus souvent
    if (r < bv - 1e-9) { bv = r; best = [i]; } else if (Math.abs(r - bv) < 1e-9) best.push(i);
  }
  let pick = rand.pick(best);
  // le robot fort a du flair : sur une case piégée, il hésite et change parfois d'avis
  if (lvl === 3 && mine[pick] && rand.next() < 0.5) pick = rand.pick(closed);
  return { type: "open", i: pick };
}
export function botDelay(s, pid, rand) {
  return ({ 1: 1700, 2: 1150, 3: 800 }[s.level] || 1150) * (0.6 + rand.next() * 0.8);
}
export const auto = tick;
