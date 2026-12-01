import { fail, rankByScore, rng } from "../engine.js";
import { optOf, levelOf, rankIn, roundStake } from "./lib/roulette_jetons.js";

export const meta = {
  id: "roulette", name: "Roulette", cat: "Casino", min: 1, max: 8, turnTime: 30, race: true,
  color: "#991B1B", desc: "Mise tes jetons sur le tapis et regarde la bille tourner.",
  rules: [
    "Jetons fictifs, rien que pour cette partie : tout le monde démarre avec le même tapis. À la fin, le plus gros tapis gagne.",
    "À chaque tour, tout le monde mise en même temps : touche un jeton puis une case du tapis. Valide tes mises avant la fin du temps.",
    "Plein (1 numéro) paie 35 fois la mise, cheval (2) 17 fois, transversale (3) 11 fois, carré (4) 8 fois, sixain (6) 5 fois.",
    "Colonne ou douzaine (12 numéros) paie 2 fois. Rouge, noir, pair, impair, manque (1 à 18) et passe (19 à 36) paient 1 fois.",
    "Le zéro (et le double zéro en roulette américaine) fait perdre toutes les mises extérieures.",
    "Pour miser à cheval, en carré, en transversale ou en sixain, choisis le type de mise : des pastilles apparaissent aux bons endroits.",
  ],
};

export const options = [
  { key: "rounds", label: "Tours", icon: "🔁", values: [[5, "5", "Rapide"], [8, "8", "Standard"], [12, "12", "Longue soirée"]], def: 8 },
  { key: "roue", label: "Roulette", icon: "🎡", values: [["eu", "Européenne", "Un seul zéro"], ["us", "Américaine", "0 et 00"]], def: "eu" },
  { key: "tapis", label: "Tapis", icon: "🪙", values: [[500, "500", "Petites mises"], [1000, "1 000", "Standard"], [5000, "5 000", "Gros joueurs"]], def: 1000 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎡", desc: "Roulette européenne, 8 tours, 1 000 jetons.", set: { rounds: 8, roue: "eu", tapis: 1000 } },
  { id: "express", name: "Express", emoji: "⚡", desc: "5 tours et un petit tapis pour une partie éclair.", set: { rounds: 5, roue: "eu", tapis: 500 } },
  { id: "vegas", name: "Las Vegas", emoji: "🌵", desc: "Roulette américaine avec le double zéro.", set: { rounds: 8, roue: "us", tapis: 1000 } },
  { id: "highroller", name: "Gros joueurs", emoji: "💎", desc: "12 tours et 5 000 jetons pour les audacieux.", set: { rounds: 12, roue: "eu", tapis: 5000 } },
];

export const SPIN_MS = 6500;
export const DZ = 37; // le double zéro
export const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
export const WHEEL_EU = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const WHEEL_US = [0, 28, 9, 26, 30, 11, 7, 20, 32, 17, 5, 22, 34, 15, 3, 24, 36, 13, 1, DZ, 27, 10, 25, 29, 12, 8, 19, 31, 18, 6, 21, 33, 16, 4, 23, 35, 14, 2];
export const numLabel = (n) => (n === DZ ? "00" : String(n));
export const colorOf = (n) => (n === 0 || n === DZ ? "vert" : RED.includes(n) ? "rouge" : "noir");

const PAY_BY_COUNT = { 1: 35, 2: 17, 3: 11, 4: 8, 5: 6, 6: 5 };
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const OUTSIDE = {
  c1: { n: range(1, 36).filter((x) => x % 3 === 1), pay: 2, label: "1re colonne" },
  c2: { n: range(1, 36).filter((x) => x % 3 === 2), pay: 2, label: "2e colonne" },
  c3: { n: range(1, 36).filter((x) => x % 3 === 0), pay: 2, label: "3e colonne" },
  d1: { n: range(1, 12), pay: 2, label: "1re douzaine" },
  d2: { n: range(13, 24), pay: 2, label: "2e douzaine" },
  d3: { n: range(25, 36), pay: 2, label: "3e douzaine" },
  rouge: { n: RED.slice(), pay: 1, label: "Rouge" },
  noir: { n: range(1, 36).filter((x) => !RED.includes(x)), pay: 1, label: "Noir" },
  pair: { n: range(1, 36).filter((x) => x % 2 === 0), pay: 1, label: "Pair" },
  impair: { n: range(1, 36).filter((x) => x % 2 === 1), pay: 1, label: "Impair" },
  manque: { n: range(1, 18), pay: 1, label: "Manque" },
  passe: { n: range(19, 36), pay: 1, label: "Passe" },
};
const KIND_BY_COUNT = { 1: "Plein", 2: "Cheval", 3: "Transversale", 4: "Carré", 5: "Ligne du haut", 6: "Sixain" };

// toutes les mises intérieures possibles : clé "a-b-c" (numéros triés, 00 = 37)
const keyOf = (nums) => nums.slice().sort((a, b) => a - b).join("-");
function insideBets(us) {
  const out = new Set();
  const add = (nums) => out.add(keyOf(nums));
  const zeros = us ? [0, DZ] : [0];
  for (const z of zeros) add([z]);
  for (let n = 1; n <= 36; n++) {
    add([n]);
    if (n <= 33) add([n, n + 3]);                       // cheval entre deux lignes
    if (n % 3 !== 0) add([n, n + 1]);                   // cheval dans la ligne
    if (n % 3 !== 0 && n <= 32) add([n, n + 1, n + 3, n + 4]); // carré
  }
  for (let k = 0; k < 12; k++) add([3 * k + 1, 3 * k + 2, 3 * k + 3]); // transversales
  for (let k = 0; k < 11; k++) add(range(3 * k + 1, 3 * k + 6));       // sixains
  if (us) {
    add([0, 1]); add([0, 2]); add([DZ, 2]); add([DZ, 3]); add([0, DZ]);
    add([0, 1, 2]); add([0, DZ, 2]); add([DZ, 2, 3]);
    add([0, DZ, 1, 2, 3]);
  } else {
    add([0, 1]); add([0, 2]); add([0, 3]);
    add([0, 1, 2]); add([0, 2, 3]);
    add([0, 1, 2, 3]);
  }
  return out;
}
const INSIDE = { eu: insideBets(false), us: insideBets(true) };
export const allBetKeys = (us) => [...INSIDE[us ? "us" : "eu"], ...Object.keys(OUTSIDE)];

// description d'une mise : numéros couverts, gain (fois la mise), libellé
export function betInfo(key, us) {
  if (OUTSIDE[key]) return { n: OUTSIDE[key].n, pay: OUTSIDE[key].pay, label: OUTSIDE[key].label, kind: OUTSIDE[key].label };
  if (typeof key !== "string" || !INSIDE[us ? "us" : "eu"].has(key)) return null;
  const n = key.split("-").map(Number);
  const kind = KIND_BY_COUNT[n.length];
  const nums = n.map(numLabel).join(n.length === 2 ? " / " : ", ");
  return { n, pay: PAY_BY_COUNT[n.length], kind, label: n.length === 1 ? "Plein " + nums : kind + " " + nums };
}
export { keyOf };

export function setup(players, settings, r) {
  const tapis = optOf(options, settings, "tapis");
  const s = {
    ids: players.map((p) => p.id), rounds: optOf(options, settings, "rounds"), roundNo: 1,
    us: optOf(options, settings, "roue") === "us", start: tapis, level: levelOf(settings),
    bank: {}, bets: {}, net: {}, ready: [], phase: "bet", spin: null, hist: [], done: false,
  };
  for (const id of s.ids) { s.bank[id] = tapis; s.bets[id] = []; s.net[id] = 0; }
  return s;
}

const staked = (s, id) => s.bets[id].reduce((a, b) => a + b[1], 0);
// joueurs encore en jeu : il leur reste des jetons, ou des mises sur le tapis
export const alive = (s) => s.ids.filter((id) => s.bank[id] > 0 || staked(s, id) > 0);

export function toAct(s) {
  if (s.done) return [];
  return alive(s).filter((id) => !s.ready.includes(id));
}

function spin(s, seed) {
  const n = rng(seed).int(s.us ? 38 : 37);
  s.spin = { n, at: 0 };
  s.hist = [...s.hist, n].slice(-14);
  for (const id of s.ids) {
    let back = 0;
    for (const [key, amt] of s.bets[id]) {
      const b = betInfo(key, s.us);
      if (b.n.includes(n)) back += amt * (b.pay + 1);
    }
    s.bank[id] += back;
    s.net[id] = back - staked(s, id);
  }
  s.phase = "spin";
  s.ready = [];
}

function nextRound(s) {
  if (s.roundNo >= s.rounds) { s.done = true; return; }
  s.roundNo++;
  s.phase = "bet";
  s.ready = [];
  s.spin = null;
  for (const id of s.ids) { s.bets[id] = []; s.net[id] = 0; }
  if (!alive(s).length) s.done = true;
}

export function reduce(s, pid, a) {
  if (!s.ids.includes(pid)) fail("Tu ne joues pas à cette table");
  if (!toAct(s).includes(pid)) fail(s.phase === "bet" ? "Tes mises sont déjà posées" : "On attend les autres");
  if (s.phase === "spin") {
    if (a.type !== "next") fail("Passe au tour suivant");
    s.ready.push(pid);
    if (!toAct(s).length) nextRound(s);
    return s;
  }
  if (a.type !== "bets") fail("Pose tes mises");
  const list = Array.isArray(a.bets) ? a.bets : [];
  if (list.length > 60) fail("Trop de mises");
  const merged = {};
  let total = 0;
  for (const it of list) {
    if (!Array.isArray(it) || it.length !== 2) fail("Mise invalide");
    const [key, amt] = it;
    if (!betInfo(key, s.us)) fail("Case inconnue sur ce tapis");
    if (!Number.isInteger(amt) || amt < 1) fail("Montant invalide");
    merged[key] = (merged[key] || 0) + amt;
    total += amt;
  }
  if (total > s.bank[pid]) fail("Pas assez de jetons");
  s.bets[pid] = Object.entries(merged);
  s.bank[pid] -= total;
  s.ready.push(pid);
  if (!toAct(s).length) {
    spin(s, a.seed || 1);
    s.spin.at = a.now || 0;
    if (!toAct(s).length) nextRound(s);
  }
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.bank[id] }))) };
}

// ------------------------------------------------ robots
// niveau 1 : prudent (petites mises sur les chances simples)
// niveau 2 : équilibré (un peu de tout)
// niveau 3 : audacieux et malin (vise les pleins, rattrape son retard au dernier tour, protège son avance)
const SIMPLE = ["rouge", "noir", "pair", "impair", "manque", "passe"];
export function bot(s, pid, r) {
  if (s.phase === "spin") return { type: "next" };
  const bank = s.bank[pid];
  if (bank <= 0) return { type: "bets", bets: [] };
  const lvl = s.level;
  const last = s.roundNo === s.rounds;
  const lead = Math.max(...s.ids.filter((id) => id !== pid).map((id) => s.bank[id]), 0);
  const inside = [...INSIDE[s.us ? "us" : "eu"]];
  const pickInside = (size) => { const l = inside.filter((k) => k.split("-").length === size); return l[r.int(l.length)]; };
  const bets = [];
  const put = (key, amt) => { amt = Math.min(amt, bank - bets.reduce((x, y) => x + y[1], 0)); if (amt >= 1) bets.push([key, amt]); };
  if (lvl === 3 && last && s.ids.length > 1) {
    if (bank > lead) { put(r.pick(SIMPLE), Math.min(bank, roundStake(bank * 0.03))); return { type: "bets", bets }; }
    const gap = lead - bank + 5;
    if (gap < bank) put(r.pick(SIMPLE), roundStake(gap));
    else put(pickInside(r.next() < 0.5 ? 1 : 2), bank);
    return { type: "bets", bets };
  }
  if (lvl === 1 && r.next() < 0.15) return { type: "bets", bets: [] };
  const share = lvl === 1 ? 0.03 + r.next() * 0.04 : lvl === 2 ? 0.05 + r.next() * 0.07 : 0.08 + r.next() * 0.1;
  const budget = Math.max(5, Math.min(bank, roundStake(bank * share)));
  const n = lvl === 1 ? 1 + r.int(2) : 1 + r.int(3) + (lvl === 3 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const amt = Math.max(1, roundStake(budget / n));
    const x = r.next();
    let key;
    if (lvl === 1) key = x < 0.75 ? r.pick(SIMPLE) : r.pick(["d1", "d2", "d3", "c1", "c2", "c3"]);
    else if (lvl === 2) key = x < 0.45 ? r.pick(SIMPLE) : x < 0.7 ? r.pick(["d1", "d2", "d3", "c1", "c2", "c3"]) : pickInside(r.pick([1, 2, 4, 6]));
    else key = x < 0.25 ? r.pick(SIMPLE) : x < 0.4 ? r.pick(["d1", "d2", "d3"]) : pickInside(r.pick([1, 1, 2, 2, 3, 4]));
    put(key, amt);
  }
  return { type: "bets", bets };
}
export function auto(s) { return s.phase === "spin" ? { type: "next" } : { type: "bets", bets: [] }; }
export function botDelay(s, pid, r) {
  if (s.phase === "spin") return SPIN_MS + 1800 + r.next() * 2500;
  return 2500 + r.next() * (s.level === 1 ? 6000 : 4500);
}
