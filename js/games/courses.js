import { fail, rankByScore, rng } from "../engine.js";
import { optOf, levelOf, gauss, rankIn, roundStake } from "./lib/roulette_jetons.js";

export const meta = {
  id: "courses", name: "Course de chevaux", cat: "Casino", min: 1, max: 8, turnTime: 30, race: true,
  color: "#15803D", desc: "Étudie la forme, parie sur ton cheval et vibre jusqu'au poteau.",
  rules: [
    "Jetons fictifs, rien que pour cette partie : tout le monde démarre avec le même tapis. Après la dernière course, le plus gros tapis gagne.",
    "Avant chaque course, tout le monde parie en même temps. Chaque cheval a une forme (ses dernières places) et une cote.",
    "Pari gagnant : ton cheval doit finir 1er. Pari placé : il doit finir dans les 3 premiers (dans les 2 premiers s'il y a moins de 8 partants).",
    "Un pari gagnant rapporte ta mise multipliée par la cote. Un favori rapporte peu, un outsider beaucoup.",
    "La course est imprévisible : départs ratés, accélérations, faux pas… et en steeple, des chutes aux obstacles.",
  ],
};

export const options = [
  { key: "rounds", label: "Courses", icon: "🏁", values: [[3, "3", "Rapide"], [5, "5", "Standard"], [8, "8", "Grand meeting"]], def: 5 },
  { key: "chevaux", label: "Partants", icon: "🐎", values: [[6, "6", "Lisible"], [8, "8", "Plus de cotes"]], def: 8 },
  { key: "piste", label: "Piste", icon: "🌿", values: [["plat", "Plat", "Vitesse pure"], ["steeple", "Steeple", "Obstacles, chutes"]], def: "plat" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🏇", desc: "5 courses de plat, 8 partants.", set: { rounds: 5, chevaux: 8, piste: "plat" } },
  { id: "express", name: "Express", emoji: "⚡", desc: "3 courses, 6 partants, vite joué.", set: { rounds: 3, chevaux: 6, piste: "plat" } },
  { id: "steeple", name: "Steeple", emoji: "🪵", desc: "Des obstacles et des chutes : tout peut arriver.", set: { rounds: 5, chevaux: 8, piste: "steeple" } },
  { id: "meeting", name: "Grand meeting", emoji: "🏆", desc: "8 courses en alternant les surprises.", set: { rounds: 8, chevaux: 8, piste: "steeple" } },
];

export const START = 1000, LEN = 1000, TICK_MS = 420, JUMPS = [260, 520, 780];
export const NAMES = ["Éclair", "Tonnerre", "Bourrasque", "Comète", "Pépite", "Sirocco", "Galopin", "Mistral", "Étoile", "Fripon", "Brindille", "Tempête",
  "Caramel", "Ouragan", "Plume", "Rubis", "Zéphyr", "Hirondelle", "Flèche", "Cannelle", "Volcan", "Mirabelle", "Tornade", "Domino"];
export const COLORS = ["#DC2626", "#2563EB", "#F59E0B", "#16A34A", "#9333EA", "#EC4899", "#0891B2", "#F97316"];

const placeCount = (n) => (n >= 8 ? 3 : 2);
const MARGIN = 0.85;

// une course complète : positions à chaque instant, arrivée, incidents
export function simRace(str, steeple, r, full = true) {
  const n = str.length;
  const day = str.map(() => gauss(r) * 3.5);
  const kick = str.map(() => gauss(r) * 5);
  const pos = str.map(() => [0]);
  const cur = str.map(() => 0), fin = str.map(() => null), fell = str.map(() => false);
  const boost = str.map(() => 0), boostT = str.map(() => 0);
  const ev = [];
  for (let t = 1; t < 60 && fin.some((f, i) => f == null && !fell[i]); t++) {
    for (let i = 0; i < n; i++) {
      if (fin[i] != null || fell[i]) continue;
      let v = 50 + 7 * str[i] + day[i] + gauss(r) * 6;
      if (t === 1 && r.next() < 0.08) { v -= 22; full && ev.push([t, i, "depart"]); }
      if (!boostT[i] && r.next() < 0.035) { boost[i] = r.next() < 0.62 ? 13 : -16; boostT[i] = boost[i] > 0 ? 4 : 2; full && ev.push([t, i, boost[i] > 0 ? "sprint" : "faux"]); }
      if (boostT[i]) { v += boost[i]; boostT[i]--; }
      if (cur[i] > LEN * 0.68) v += kick[i];
      v = Math.max(8, v);
      const prev = cur[i];
      cur[i] = prev + v;
      if (steeple) for (const j of JUMPS) if (prev < j && cur[i] >= j && r.next() < 0.055 - 0.025 * str[i]) { fell[i] = true; cur[i] = j; full && ev.push([t, i, "chute"]); }
      if (!fell[i] && cur[i] >= LEN) fin[i] = t - 1 + (LEN - prev) / v;
    }
    if (full) for (let i = 0; i < n; i++) pos[i].push(Math.round(Math.min(LEN, cur[i])));
  }
  const order = str.map((_, i) => i).filter((i) => fin[i] != null).sort((a, b) => fin[a] - fin[b]);
  return { order, fell: fell.map((f, i) => (f ? i : -1)).filter((x) => x >= 0), pos: full ? pos : null, ev, fin: fin.map((f) => (f == null ? null : Math.round(f * 100) / 100)) };
}

function newField(s, r) {
  const names = r.shuffle(NAMES).slice(0, s.n);
  const str = names.map(() => Math.round(r.next() * 100) / 100);
  // cotes estimées par simulation
  const win = str.map(() => 0), plc = str.map(() => 0), K = 600, pc = placeCount(s.n);
  for (let k = 0; k < K; k++) {
    const o = simRace(str, s.steeple, r, false).order;
    if (o.length) win[o[0]]++;
    o.slice(0, pc).forEach((i) => plc[i]++);
  }
  const odd = (c) => Math.min(99, Math.max(1.1, Math.round((MARGIN * K * 10) / Math.max(1, c)) / 10));
  s.field = names.map((name, i) => {
    const form = Array.from({ length: 4 }, () => Math.max(1, Math.min(s.n, Math.round(1 + (1 - str[i]) * (s.n - 1) + gauss(r) * 1.7)))).join("-");
    return { name, col: COLORS[i], str: str[i], form, win: odd(win[i]), place: odd(plc[i]) };
  });
  s.race = null;
  s.phase = "bet";
  s.ready = [];
  for (const id of s.ids) { s.bets[id] = []; s.net[id] = 0; }
}

export function setup(players, settings, r) {
  const s = {
    ids: players.map((p) => p.id), races: optOf(options, settings, "rounds"), raceNo: 1, n: optOf(options, settings, "chevaux"),
    steeple: optOf(options, settings, "piste") === "steeple", level: levelOf(settings), start: START,
    bank: {}, bets: {}, net: {}, ready: [], phase: "bet", field: [], race: null, done: false,
  };
  for (const id of s.ids) s.bank[id] = START;
  newField(s, r);
  return s;
}

const staked = (s, id) => s.bets[id].reduce((a, b) => a + b[2], 0);
export const alive = (s) => s.ids.filter((id) => s.bank[id] > 0 || staked(s, id) > 0);
export function toAct(s) {
  if (s.done) return [];
  return alive(s).filter((id) => !s.ready.includes(id));
}
export const placeN = (s) => placeCount(s.n);
export function betWins(s, b) {
  const o = s.race.order;
  return b[1] === "g" ? o[0] === b[0] : o.slice(0, placeCount(s.n)).includes(b[0]);
}
export const oddsOf = (s, b) => (b[1] === "g" ? s.field[b[0]].win : s.field[b[0]].place);

function run(s, seed, now) {
  const r = rng(seed);
  const race = simRace(s.field.map((f) => f.str), s.steeple, r);
  s.race = { ...race, at: now || 0, ms: (race.pos[0].length - 1) * TICK_MS };
  for (const id of s.ids) {
    let back = 0;
    for (const b of s.bets[id]) if (betWins(s, b)) back += Math.floor(b[2] * oddsOf(s, b));
    s.bank[id] += back;
    s.net[id] = back - staked(s, id);
  }
  s.phase = "race";
  s.ready = [];
}

export function reduce(s, pid, a) {
  if (!s.ids.includes(pid)) fail("Tu n'es pas inscrit");
  if (!toAct(s).includes(pid)) fail(s.phase === "bet" ? "Tes paris sont déjà enregistrés" : "On attend les autres");
  if (s.phase === "race") {
    if (a.type !== "next") fail("Passe à la course suivante");
    s.ready.push(pid);
    if (!toAct(s).length) {
      if (s.raceNo >= s.races) s.done = true;
      else {
        s.raceNo++;
        newField(s, rng(a.seed || 7));
        if (!alive(s).length) s.done = true;
      }
    }
    return s;
  }
  if (a.type !== "bets") fail("Place tes paris");
  const list = Array.isArray(a.bets) ? a.bets : [];
  if (list.length > 2 * s.n) fail("Trop de paris");
  const merged = {};
  let total = 0;
  for (const b of list) {
    if (!Array.isArray(b) || b.length !== 3) fail("Pari invalide");
    const [hh, kind, amt] = b;
    if (!Number.isInteger(hh) || hh < 0 || hh >= s.n) fail("Cheval inconnu");
    if (kind !== "g" && kind !== "p") fail("Type de pari inconnu");
    if (!Number.isInteger(amt) || amt < 1) fail("Montant invalide");
    const k = hh + kind;
    merged[k] = merged[k] ? [hh, kind, merged[k][2] + amt] : [hh, kind, amt];
    total += amt;
  }
  if (total > s.bank[pid]) fail("Pas assez de jetons");
  s.bets[pid] = Object.values(merged);
  s.bank[pid] -= total;
  s.ready.push(pid);
  if (!toAct(s).length) run(s, a.seed || 1, a.now);
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.bank[id] }))) };
}

// ------------------------------------------------ robots
// 1 : prudent (placé sur les favoris), 2 : équilibré, 3 : audacieux (outsiders, rattrapage au dernier tour)
export function bot(s, pid, r) {
  if (s.phase === "race") return { type: "next" };
  const bank = s.bank[pid];
  if (bank <= 0) return { type: "bets", bets: [] };
  const byFav = s.field.map((f, i) => i).sort((a, b) => s.field[a].win - s.field[b].win);
  const lvl = s.level;
  if (lvl === 3 && s.raceNo === s.races && s.ids.length > 1) {
    const lead = Math.max(...s.ids.filter((id) => id !== pid).map((id) => s.bank[id]));
    if (bank > lead) return { type: "bets", bets: [[byFav[0], "p", Math.min(bank, roundStake(bank * 0.05))]] };
    const need = lead - bank + 10;
    const h = byFav.find((i) => s.field[i].win - 1 >= need / bank) ?? byFav[byFav.length - 1];
    return { type: "bets", bets: [[h, "g", bank]] };
  }
  if (lvl === 1 && r.next() < 0.1) return { type: "bets", bets: [] };
  const share = lvl === 1 ? 0.05 + r.next() * 0.05 : lvl === 2 ? 0.08 + r.next() * 0.08 : 0.12 + r.next() * 0.13;
  const budget = Math.min(bank, roundStake(bank * share));
  if (lvl === 1) return { type: "bets", bets: [[byFav[r.int(2)], "p", budget]] };
  if (lvl === 2) {
    const h = byFav[r.int(Math.min(4, s.n))];
    return { type: "bets", bets: r.next() < 0.5 ? [[h, "g", budget]] : [[h, "p", Math.max(1, roundStake(budget / 2))], [byFav[0], "g", Math.max(1, roundStake(budget / 2))]].filter((b, i, l) => l.reduce((x, y) => x + y[2], 0) <= bank || i === 0) };
  }
  const h = byFav[2 + r.int(s.n - 2)];
  return { type: "bets", bets: [[h, "g", budget]] };
}
export function auto(s) { return s.phase === "race" ? { type: "next" } : { type: "bets", bets: [] }; }
export function botDelay(s, pid, r) {
  if (s.phase === "race") return (s.race ? s.race.ms : 9000) + 2500 + r.next() * 2000;
  return 2500 + r.next() * 5000;
}
