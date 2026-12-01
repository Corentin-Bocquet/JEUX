import { fail, rankByScore, rng } from "../engine.js";
import { optOf, levelOf, rankIn } from "./lib/roulette_jetons.js";

export const meta = {
  id: "slots", name: "Machine à sous", cat: "Casino", min: 1, max: 8, turnTime: 20, race: true,
  color: "#7E22CE", desc: "Chacun sa machine, un jackpot commun : le plus gros tapis gagne.",
  rules: [
    "Jetons fictifs, rien que pour cette partie. Chacun a sa machine et le même nombre de lancers. À la fin, le plus gros tapis gagne.",
    "Règle ta mise par ligne puis touche LANCER : les 5 rouleaux s'arrêtent un par un.",
    "Une ligne gagne avec 3, 4 ou 5 symboles identiques en partant du rouleau de gauche. La table des gains indique combien de fois ta mise par ligne tu touches.",
    "⭐ remplace n'importe quel symbole (sauf 💎) et paie aussi tout seul.",
    "💎 compte n'importe où : 3 💎 paient 2 fois ta mise totale, 4 💎 paient 20 fois. 5 💎 : tu remportes le JACKPOT commun !",
    "Chaque lancer de chaque joueur alimente le jackpot. La machine rend environ 95 % des mises en moyenne, jackpot compris.",
  ],
};

export const options = [
  { key: "rounds", label: "Lancers", icon: "🎰", values: [[10, "10", "Rapide"], [20, "20", "Standard"], [40, "40", "Marathon"]], def: 20 },
  { key: "lignes", label: "Lignes", icon: "〰️", values: [[5, "5", "Simple"], [10, "10", "Standard"], [20, "20", "Plein écran"]], def: 10 },
  { key: "tapis", label: "Tapis", icon: "🪙", values: [[500, "500", "Petit"], [1000, "1 000", "Standard"], [5000, "5 000", "Gros joueurs"]], def: 1000 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎰", desc: "10 lignes, 20 lancers, 1 000 jetons.", set: { rounds: 20, lignes: 10, tapis: 1000 } },
  { id: "express", name: "Express", emoji: "⚡", desc: "10 lancers seulement, chaque mise compte.", set: { rounds: 10, lignes: 10, tapis: 500 } },
  { id: "megaways", name: "20 lignes", emoji: "🌈", desc: "20 lignes de gain : plus de combinaisons.", set: { rounds: 20, lignes: 20, tapis: 1000 } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "40 lancers et 5 000 jetons.", set: { rounds: 40, lignes: 10, tapis: 5000 } },
];

export const SYM = ["🍒", "🍋", "🍊", "🍇", "🔔", "🍀", "7️⃣", "⭐", "💎"];
export const WILD = 7, SCAT = 8;
// gains par ligne (fois la mise par ligne) pour 3, 4, 5 symboles
export const PAY = [[7, 20, 60], [7, 20, 60], [13, 30, 100], [15, 50, 150], [25, 80, 250], [30, 120, 500], [60, 250, 1000], [100, 400, 2000]];
export const SCAT_PAY = { 3: 2, 4: 20 };   // fois la mise totale ; 5 = jackpot
// nombre de chaque symbole sur chaque rouleau (32 cases)
const COUNTS = [7, 7, 5, 4, 3, 2, 1, 1, 2];
export const JP_RATE = 0.03;  // 3 % de chaque mise va au jackpot commun
export const BETS = [1, 2, 5, 10, 25];

// rouleaux : mélange fixe, deux 💎 jamais à moins de 3 cases (un seul par fenêtre)
function buildReel(k) {
  const r = rng(1000 + k * 7919);
  for (;;) {
    const strip = r.shuffle(COUNTS.flatMap((c, i) => Array(c).fill(i)));
    const L = strip.length;
    const ok = strip.every((x, i) => x !== SCAT || (strip[(i + 1) % L] !== SCAT && strip[(i + 2) % L] !== SCAT));
    if (ok) return strip;
  }
}
export const REELS = [0, 1, 2, 3, 4].map(buildReel);
export const LINES = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1],
  [1, 2, 1, 0, 1], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2], [0, 1, 1, 1, 0], [2, 1, 1, 1, 2],
  [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 2, 0, 2, 0], [2, 0, 2, 0, 2], [0, 2, 2, 2, 0],
];

// grille visible [rouleau][rangée] pour des positions d'arrêt
export const gridOf = (stops) => stops.map((p, k) => [0, 1, 2].map((r) => REELS[k][(p + r) % REELS[k].length]));

// gain d'une ligne (symboles des 5 rouleaux) : [symbole, nombre, multiplicateur]
export function lineWin(syms) {
  if (syms[0] === SCAT) return null;
  let wildRun = 0;
  while (wildRun < 5 && syms[wildRun] === WILD) wildRun++;
  let best = null;
  if (wildRun >= 3) best = [WILD, wildRun, PAY[WILD][wildRun - 3]];
  const target = syms.find((x) => x !== WILD);
  if (target != null && target !== SCAT) {
    let n = 0;
    while (n < 5 && (syms[n] === target || syms[n] === WILD)) n++;
    if (n >= 3 && (!best || PAY[target][n - 3] > best[2])) best = [target, n, PAY[target][n - 3]];
  }
  return best;
}

// évaluation d'un lancer
export function evaluate(stops, lines, bet) {
  const g = gridOf(stops);
  const wins = [];
  let pay = 0;
  for (let l = 0; l < lines; l++) {
    const w = lineWin(LINES[l].map((r, k) => g[k][r]));
    if (w) { wins.push([l, w[0], w[1], w[2] * bet]); pay += w[2] * bet; }
  }
  const scat = g.reduce((a, col) => a + (col.includes(SCAT) ? 1 : 0), 0);
  let scatPay = 0;
  if (SCAT_PAY[scat]) scatPay = SCAT_PAY[scat] * bet * lines;
  return { wins, pay: pay + scatPay, scat, scatPay, jackpot: scat === 5 };
}

// retour théorique par ligne (exact) : fréquences des symboles par rouleau
export function theoreticalRTP() {
  const freq = REELS.map((reel) => { const f = Array(SYM.length).fill(0); reel.forEach((x) => (f[x] += 1 / reel.length)); return f; });
  let line = 0;
  const rec = (k, syms, p) => {
    if (k === 5) { const w = lineWin(syms); if (w) line += p * w[2]; return; }
    for (let i = 0; i < SYM.length; i++) if (freq[k][i]) rec(k + 1, [...syms, i], p * freq[k][i]);
  };
  rec(0, [], 1);
  // 💎 : probabilité qu'un rouleau montre un 💎 dans sa fenêtre de 3
  const q = REELS.map((reel) => reel.filter((x) => x === SCAT).length * 3 / reel.length);
  let p = [1];
  for (const x of q) { const n = Array(p.length + 1).fill(0); p.forEach((v, i) => { n[i] += v * (1 - x); n[i + 1] += v * x; }); p = n; }
  const scat = p[3] * SCAT_PAY[3] + p[4] * SCAT_PAY[4];   // par unité de mise totale
  return { line, scat, base: line + scat, jackpotChance: p[5] };
}

export function setup(players, settings) {
  const tapis = optOf(options, settings, "tapis");
  const s = {
    ids: players.map((p) => p.id), spins: optOf(options, settings, "rounds"), lines: optOf(options, settings, "lignes"),
    start: tapis, level: levelOf(settings), jp: tapis * 2, jpSeed: tapis * 2,
    bank: {}, left: {}, bet: {}, last: {}, big: [], done: false,
  };
  for (const id of s.ids) { s.bank[id] = tapis; s.left[id] = s.spins; s.bet[id] = BETS[1]; s.last[id] = null; }
  return s;
}

const minCost = (s) => BETS[0] * s.lines;
const canPlay = (s, id) => s.left[id] > 0 && s.bank[id] >= minCost(s);

export function toAct(s) {
  if (s.done) return [];
  return s.ids.filter((id) => canPlay(s, id));
}

export function reduce(s, pid, a) {
  if (!s.ids.includes(pid)) fail("Pas de machine à ton nom");
  if (!canPlay(s, pid)) fail(s.left[pid] > 0 ? "Plus assez de jetons" : "Tu as fait tous tes lancers");
  if (a.type !== "spin") fail("Action inconnue");
  const bet = a.bet == null ? s.bet[pid] : a.bet;
  if (!BETS.includes(bet)) fail("Mise invalide");
  const cost = bet * s.lines;
  if (cost > s.bank[pid]) fail("Pas assez de jetons pour cette mise");
  const r = rng(a.seed || 1);
  const stops = REELS.map((reel) => r.int(reel.length));
  const ev = evaluate(stops, s.lines, bet);
  s.bank[pid] -= cost;
  s.jp += Math.round(cost * JP_RATE * 100) / 100;
  let jp = 0;
  if (ev.jackpot) { jp = Math.floor(s.jp); s.jp = s.jpSeed; }
  const win = ev.pay + jp;
  s.bank[pid] += win;
  s.bet[pid] = bet;
  s.left[pid]--;
  const n = (s.last[pid] ? s.last[pid].n : 0) + 1;
  s.last[pid] = { n, stops, win, cost, wins: ev.wins, scat: ev.scat, scatPay: ev.scatPay, jp };
  if (jp || win >= cost * 15) s.big = [...s.big, [pid, win, jp ? 1 : 0]].slice(-4);
  if (!s.ids.some((id) => canPlay(s, id))) s.done = true;
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.bank[id] }))) };
}

// ------------------------------------------------ robots
// 1 : prudent (mise mini), 2 : équilibré, 3 : malin (mise forte s'il est derrière, mini s'il mène)
export function bot(s, pid, r) {
  if (!canPlay(s, pid)) return null;
  const afford = BETS.filter((b) => b * s.lines <= s.bank[pid]);
  let bet;
  if (s.level === 1) bet = afford[Math.min(afford.length - 1, r.next() < 0.8 ? 0 : 1)];
  else if (s.level === 2) bet = afford[Math.min(afford.length - 1, r.int(3))];
  else {
    const behind = s.ids.length > 1 && rankIn(s.bank, s.ids, pid) > 1;
    const late = s.left[pid] <= Math.ceil(s.spins / 3);
    bet = !behind ? afford[0] : afford[Math.min(afford.length - 1, late ? 4 : 2 + r.int(2))];
  }
  return { type: "spin", bet };
}
export function auto(s, pid) { return canPlay(s, pid) ? { type: "spin", bet: BETS.filter((b) => b * s.lines <= s.bank[pid] && b <= s.bet[pid]).pop() || BETS[0] } : null; }
export function botDelay(s, pid, r) { return 2600 + r.next() * 2200; }
