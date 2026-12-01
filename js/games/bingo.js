import { fail, rankByScore, rng } from "../engine.js";
import { optOf, levelOf } from "./lib/roulette_jetons.js";

export const meta = {
  id: "bingo", name: "Loto", cat: "Casino", min: 2, max: 8, turnTime: 20, race: true,
  color: "#DB2777", desc: "Le loto à la française : quine, double quine, carton plein !",
  rules: [
    "Jetons fictifs, rien que pour cette partie. Chaque carton coûte 50 jetons, versés dans la cagnotte de la partie. À la fin, le plus gros tapis gagne.",
    "Chaque carton a 3 lignes de 5 numéros (de 1 à 90, les dizaines rangées par colonne).",
    "Les boules sortent une à une. Touche un numéro de ton carton quand il sort pour le marquer (ou laisse le marquage automatique s'il est activé).",
    "Une ligne complète : annonce QUINE ! Puis deux lignes sur le même carton : DOUBLE QUINE ! Puis le carton entier : CARTON PLEIN !",
    "Le premier qui annonce correctement gagne le lot : 20 % de la cagnotte pour la quine, 30 % pour la double quine, 50 % pour le carton plein. Ceux qui annoncent sur la même boule partagent.",
    "Le joueur en tête de liste fait tourner la sphère : les boules sortent toutes seules à son rythme.",
  ],
};

export const options = [
  { key: "cartons", label: "Cartons", icon: "🎫", values: [[1, "1", "Tranquille"], [2, "2", "Standard"], [3, "3", "Expert"]], def: 2 },
  { key: "rounds", label: "Parties", icon: "🔁", values: [[1, "1", "Une seule"], [3, "3", "Standard"], [5, "5", "Longue soirée"]], def: 3 },
  { key: "marquage", label: "Marquage", icon: "✍️", values: [["manuel", "À la main", "Tu marques"], ["auto", "Auto", "Tout seul"]], def: "manuel" },
  { key: "rythme", label: "Rythme", icon: "⏱️", values: [[5000, "Lent", "5 s par boule"], [3500, "Normal", "3,5 s"], [2200, "Rapide", "2,2 s"]], def: 3500 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎱", desc: "2 cartons, 3 parties, tu marques toi-même.", set: { cartons: 2, rounds: 3, marquage: "manuel", rythme: 3500 } },
  { id: "detente", name: "Détente", emoji: "☕", desc: "Marquage automatique, boules lentes.", set: { cartons: 2, rounds: 3, marquage: "auto", rythme: 5000 } },
  { id: "express", name: "Express", emoji: "⚡", desc: "1 partie, 1 carton, ça va vite.", set: { cartons: 1, rounds: 1, marquage: "manuel", rythme: 2200 } },
  { id: "expert", name: "Expert", emoji: "🧠", desc: "3 cartons à surveiller, 5 parties.", set: { cartons: 3, rounds: 5, marquage: "manuel", rythme: 3500 } },
];

export const CARD_COST = 50, START = 1000, SHARES = [0.2, 0.3, 0.5];
export const PRIZES = ["Quine", "Double quine", "Carton plein"];

// carton 3 x 9 (rangée par rangée), 0 = case vide ; 5 numéros par ligne, 1 à 3 par colonne
export function makeCard(r) {
  for (;;) {
    const cnt = Array(9).fill(1);
    let left = 6;
    while (left > 0) { const c = r.int(9); if (cnt[c] < 3) { cnt[c]++; left--; } }
    const rows = [5, 5, 5];
    const grid = Array(27).fill(0);
    const order = [0, 1, 2, 3, 4, 5, 6, 7, 8].sort((a, b) => cnt[b] - cnt[a] || r.next() - 0.5);
    let ok = true;
    for (const c of order) {
      const pick = [0, 1, 2].sort((a, b) => rows[b] - rows[a] || r.next() - 0.5).slice(0, cnt[c]);
      if (pick.some((x) => rows[x] <= 0)) { ok = false; break; }
      for (const x of pick) { rows[x]--; grid[x * 9 + c] = 1; }
    }
    if (!ok || rows.some((x) => x !== 0)) continue;
    for (let c = 0; c < 9; c++) {
      const lo = c === 0 ? 1 : c * 10, hi = c === 8 ? 90 : c * 10 + 9;
      const pool = r.shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i)).slice(0, cnt[c]).sort((a, b) => a - b);
      let k = 0;
      for (let x = 0; x < 3; x++) if (grid[x * 9 + c]) grid[x * 9 + c] = pool[k++];
    }
    return grid;
  }
}

export const rowsDone = (card, isOut) => [0, 1, 2].filter((x) => card.slice(x * 9, x * 9 + 9).every((v) => !v || isOut(v))).length;
export const drawnSet = (s) => new Set(s.balls.slice(0, s.drawn));
// numéros manquants pour un lot sur un carton
export function missing(card, prize, isOut) {
  const per = [0, 1, 2].map((x) => card.slice(x * 9, x * 9 + 9).filter((v) => v && !isOut(v)).length).sort((a, b) => a - b);
  return per.slice(0, prize + 1).reduce((a, b) => a + b, 0);
}

function deal(s, r) {
  s.balls = r.shuffle(Array.from({ length: 90 }, (_, i) => i + 1));
  s.drawn = 0;
  s.lastAt = 0;
  s.prize = 0;
  s.won = [];
  s.frozen = {};
  s.phase = "play";
  s.ready = [];
  s.paid = {};
  s.pot = s.carry;
  for (const id of s.ids) {
    s.cards[id] = Array.from({ length: s.ncards }, () => makeCard(r));
    s.bank[id] -= CARD_COST * s.ncards;
    s.pot += CARD_COST * s.ncards;
    s.paid[id] = 0;
  }
  s.carry = 0;
}

export function setup(players, settings, r) {
  const s = {
    ids: players.map((p) => p.id), caller: players[0].id, rounds: optOf(options, settings, "rounds"), roundNo: 1,
    ncards: optOf(options, settings, "cartons"), auto: optOf(options, settings, "marquage") === "auto", pace: optOf(options, settings, "rythme"),
    level: levelOf(settings), bank: {}, cards: {}, carry: 0, done: false,
  };
  for (const id of s.ids) s.bank[id] = START;
  deal(s, r);
  return s;
}

export function toAct(s) {
  if (s.done) return [];
  if (s.phase === "end") return s.ids.filter((id) => !s.ready.includes(id));
  return s.ids.slice();
}

// lot que ce joueur peut réclamer maintenant (lot en cours, ou partage du lot gagné sur cette même boule)
export function claimable(s, pid) {
  if ((s.frozen[pid] || 0) > s.drawn) return null;
  const out = drawnSet(s);
  const isOut = (v) => out.has(v);
  const tries = [];
  if (s.phase === "play" && s.prize < 3) tries.push(s.prize);
  const last = s.won[s.won.length - 1];
  if (last && last.k === s.drawn && !s.ready.length && !last.who.some((w) => w[0] === pid)) tries.push(last.p);
  for (const p of tries) {
    const ci = s.cards[pid].findIndex((c) => rowsDone(c, isOut) >= p + 1);
    if (ci >= 0) return { prize: p, card: ci };
  }
  return null;
}

function finishRound(s) {
  s.phase = "end";
  s.ready = [];
}
function payRound(s) {
  for (const w of s.won) {
    const amt = Math.floor(s.pot * SHARES[w.p]);
    const each = Math.floor(amt / w.who.length);
    for (const [id] of w.who) { s.bank[id] += each; s.paid[id] += each; }
    s.carry += amt - each * w.who.length;
  }
  s.carry += s.pot - s.won.reduce((a, w) => a + Math.floor(s.pot * SHARES[w.p]), 0);
}

export function reduce(s, pid, a) {
  if (!s.ids.includes(pid)) fail("Tu n'as pas de carton");
  if (a.type === "claim") {
    if (s.phase === "end" && !s.won.length) fail("La partie est finie");
    const p = a.prize, ci = a.card;
    if (![0, 1, 2].includes(p) || !Number.isInteger(ci) || ci < 0 || ci >= s.cards[pid].length) fail("Annonce invalide");
    if ((s.frozen[pid] || 0) > s.drawn) fail(`Fausse annonce : attends encore ${s.frozen[pid] - s.drawn} boule${s.frozen[pid] - s.drawn > 1 ? "s" : ""}`);
    const last = s.won[s.won.length - 1];
    const share = last && last.p === p && last.k === s.drawn;
    if (share && last.who.some((w) => w[0] === pid)) fail("Tu as déjà annoncé");
    if (share && s.ready.length) fail("Trop tard, les lots sont distribués");
    if (!share && (s.phase !== "play" || p !== s.prize)) fail(`Ce n'est pas le moment : on joue la ${PRIZES[s.prize] ? PRIZES[s.prize].toLowerCase() : "fin"}`);
    const out = drawnSet(s);
    if (rowsDone(s.cards[pid][ci], (v) => out.has(v)) < p + 1) {
      s.frozen[pid] = s.drawn + 3;
      s.bad = [pid, s.drawn];
      return s;
    }
    if (share) last.who.push([pid, ci]);
    else {
      s.won.push({ p, k: s.drawn, who: [[pid, ci]] });
      s.prize = p + 1;
      if (s.prize >= 3) finishRound(s);
    }
    return s;
  }
  if (a.type === "draw") {
    if (s.phase !== "play") fail("La partie est finie");
    if (pid !== s.caller) fail("C'est le meneur qui tire les boules");
    if (a.k !== s.drawn) fail("Boule déjà tirée");
    if (s.drawn >= 90) fail("Toutes les boules sont sorties");
    s.drawn++;
    s.lastAt = a.now || 0;
    return s;
  }
  if (a.type === "next") {
    if (s.phase !== "end") fail("La partie continue");
    if (s.ready.includes(pid)) fail("On attend les autres");
    if (!s.ready.length) payRound(s);
    s.ready.push(pid);
    if (s.ready.length >= s.ids.length) {
      if (s.roundNo >= s.rounds || s.ids.some((id) => s.bank[id] < CARD_COST * s.ncards)) s.done = true;
      else { s.roundNo++; deal(s, rngFrom(a.seed)); }
    }
    return s;
  }
  fail("Action inconnue");
}
const rngFrom = (seed) => rng(seed || 3);

// gains de la partie en cours (affichage avant paiement)
export function prizeValue(s, p) { return Math.floor(s.pot * SHARES[p]); }

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.bank[id] }))) };
}

// ------------------------------------------------ robots : réactifs selon le niveau
export function bot(s, pid, r) {
  if (s.phase === "end") {
    const c = claimable(s, pid);
    return c ? { type: "claim", prize: c.prize, card: c.card } : { type: "next" };
  }
  const c = claimable(s, pid);
  if (c && !(s.level === 1 && r.next() < 0.3)) return { type: "claim", prize: c.prize, card: c.card };
  if (pid === s.caller && s.drawn < 90) return { type: "draw", k: s.drawn };
  return null;
}
export function auto(s, pid) {
  const c = claimable(s, pid);
  if (c) return { type: "claim", prize: c.prize, card: c.card };
  if (s.phase === "end") return { type: "next" };
  if (pid === s.caller && s.drawn < 90) return { type: "draw", k: s.drawn };
  return null;
}
export function botDelay(s, pid, r) {
  if (s.phase === "end") return claimable(s, pid) ? 600 + r.next() * 800 : 2500 + r.next() * 2500;
  if (claimable(s, pid)) return ({ 1: 2400, 2: 1200, 3: 550 }[s.level] || 1200) * (1 + r.next() * 1.2);
  if (pid === s.caller) {
    const last = s.won[s.won.length - 1];
    return s.pace + (last && last.k === s.drawn ? 2500 : 0);
  }
  return 450;
}
