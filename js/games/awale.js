import { fail, rankByScore } from "../engine.js";

// Awalé, règles abapa. Cases 0 à 5 : camp du joueur order[0] (de gauche à droite),
// cases 6 à 11 : camp de order[1]. Le semis tourne dans le sens des indices (antihoraire).
export const meta = {
  id: "awale", name: "Awalé", cat: "Plateau", min: 2, max: 2, turnTime: 40,
  color: "#B45309", desc: "Sème les graines et récolte celles de l'adversaire : le premier à 25 graines gagne.",
  rules: [
    "Chaque joueur a une rangée de 6 cases, avec 4 graines par case au départ. Ta rangée est celle du bas.",
    "À ton tour, prends toutes les graines d'une de tes cases et sème-les une par une dans les cases suivantes, vers la droite puis dans le camp adverse (sens inverse des aiguilles d'une montre). Avec 12 graines ou plus, on saute la case de départ.",
    "Si ta dernière graine tombe chez l'adversaire et que la case contient alors 2 ou 3 graines, tu les prends. Tu prends aussi les cases précédentes chez lui tant qu'elles ont 2 ou 3 graines.",
    "Interdit d'affamer : un coup qui prendrait toutes les graines de l'adversaire se joue, mais ne prend rien.",
    "Obligation de nourrir : si l'adversaire n'a plus de graines, tu dois jouer un coup qui lui en donne. Si c'est impossible, la partie s'arrête et tu gardes les graines de ton camp.",
    "Le premier à 25 graines gagne (24 partout : égalité). Si la partie tourne en rond (50 coups chacun sans prise), chacun garde les graines de son camp.",
    "Options : 3 ou 5 graines par case, aide qui montre les prises, match en plusieurs manches.",
  ],
};

export const options = [
  { key: "seeds", label: "Graines", icon: "🌰",
    values: [[4, "4 par case", "Classique"], [3, "3 par case", "Partie courte"], [5, "5 par case", "Partie longue"]], def: 4 },
  { key: "hints", label: "Aide", icon: "💡",
    values: [[true, "Oui", "Prises montrées"], [false, "Non", "À toi de compter"]], def: true },
  { key: "wins", label: "Manches", icon: "🏆",
    values: [[1, "1", "Partie simple"], [2, "2 gagnantes", "Match court"], [3, "3 gagnantes", "Match long"]], def: 1 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🌰", desc: "4 graines par case, prises montrées, une partie.", set: { seeds: 4, hints: true, wins: 1 } },
  { id: "rapide", name: "Rapide", emoji: "⚡", desc: "3 graines par case, match en 2 manches gagnantes.", set: { seeds: 3, hints: true, wins: 2 } },
  { id: "expert", name: "Expert", emoji: "🧠", desc: "Sans aide : compte toi-même tes semis. Match en 2 manches.", set: { seeds: 4, hints: false, wins: 2 } },
  { id: "abondance", name: "Abondance", emoji: "🌾", desc: "5 graines par case pour une longue partie stratégique.", set: { seeds: 5, hints: true, wins: 1 } },
];

const pick = (key, v) => {
  const o = options.find((x) => x.key === key);
  return o.values.some((x) => x[0] === v) ? v : o.def;
};

export const IDLE_MAX = 100; // demi-coups sans prise avant de déclarer que la partie tourne en rond

const sideSum = (b, side) => { let t = 0; for (let i = side * 6; i < side * 6 + 6; i++) t += b[i]; return t; };
export { sideSum };
const isOpp = (side, i) => (side === 0 ? i >= 6 : i < 6);

// cases traversées par un semis de n graines depuis la case `from` (la case de départ est sautée)
export function sowPath(from, n) {
  const out = [];
  let p = from;
  while (out.length < n) { p = (p + 1) % 12; if (p !== from) out.push(p); }
  return out;
}

// joue la case `pit` pour `side` sur une copie : { board, gain, caps, slam, n }
export function sow(board, side, pit) {
  const b = board.slice();
  const n = b[pit];
  b[pit] = 0;
  const path = sowPath(pit, n);
  for (const p of path) b[p]++;
  let caps = [], gain = 0, slam = false;
  let p = path[path.length - 1];
  while (isOpp(side, p) && (b[p] === 2 || b[p] === 3)) {
    caps.push(p); gain += b[p];
    p = (p + 11) % 12;
  }
  if (caps.length && gain === sideSum(b, 1 - side)) { slam = true; caps = []; gain = 0; } // interdit d'affamer
  for (const c of caps) b[c] = 0;
  return { board: b, gain, caps, slam, n };
}

// cases jouables pour `side` (obligation de nourrir si l'adversaire est à sec)
export function legalPits(board, side) {
  const out = [];
  const starving = sideSum(board, 1 - side) === 0;
  for (let k = 0; k < 6; k++) {
    const i = side * 6 + k;
    if (!board[i]) continue;
    if (starving && board[i] <= 5 - k) continue; // ne nourrit pas l'adversaire
    out.push(i);
  }
  return out;
}

export function setup(players, settings, rng) {
  const order = rng.shuffle(players.slice(0, 2).map((p) => p.id));
  const extra = players.slice(2).map((p) => p.id);
  const seeds = pick("seeds", settings.seeds);
  const lv = [1, 2, 3].includes(settings.level) ? settings.level : 2;
  return {
    order, extra, seeds, target: seeds * 6 + 1, hints: pick("hints", settings.hints), wins: pick("wins", settings.wins),
    board: Array(12).fill(seeds), store: [0, 0], turn: 0, first: 0, plies: 0, idle: 0, last: null, sweep: null,
    done: false, endWhy: null, game: 1, score: { [order[0]]: 0, [order[1]]: 0 }, roundWin: null, level: lv,
  };
}

export const sideOf = (s, id) => s.order.indexOf(id);

function matchOver(s) {
  if (!s.done) return false;
  if (s.wins <= 1) return true;
  return s.order.some((id) => s.score[id] >= s.wins) || s.game >= s.wins * 3;
}

export function toAct(s) {
  if (s.done) return matchOver(s) ? [] : [s.order[(s.first + 1) % 2]];
  return [s.order[s.turn]];
}

function endRound(s, why) {
  s.done = true;
  s.endWhy = why;
  const [a, b] = s.store;
  s.roundWin = a === b ? null : s.order[a > b ? 0 : 1];
  if (s.roundWin) s.score[s.roundWin]++;
}

// chaque joueur ramasse les graines de son camp
function sweep(s) {
  const got = [sideSum(s.board, 0), sideSum(s.board, 1)];
  s.store[0] += got[0]; s.store[1] += got[1];
  s.board = Array(12).fill(0);
  return got;
}

// après un coup : la partie continue-t-elle ?
function checkEnd(s) {
  const half = s.seeds * 6;
  if (s.store[0] > half || s.store[1] > half) return endRound(s, "target");
  if (s.store[0] === half && s.store[1] === half) return endRound(s, "target");
  if (s.idle >= IDLE_MAX) { s.sweep = sweep(s); return endRound(s, "loop"); }
  if (!legalPits(s.board, s.turn).length) {
    // le joueur au trait ne peut pas nourrir l'adversaire (ou n'a plus rien) : il garde son camp
    s.sweep = sweep(s);
    return endRound(s, "starve");
  }
}

export function reduce(s, pid, a) {
  if (!toAct(s).includes(pid)) fail("Ce n'est pas ton tour");
  if (s.done) {
    if (a.type !== "next") fail("Lance la manche suivante");
    s.first = (s.first + 1) % 2;
    s.game++;
    s.board = Array(12).fill(s.seeds);
    s.store = [0, 0]; s.turn = s.first; s.plies = 0; s.idle = 0; s.last = null;
    s.done = false; s.endWhy = null; s.roundWin = null; s.sweep = null;
    return s;
  }
  if (a.type !== "play") fail("Action inconnue");
  const pit = a.pit;
  if (!Number.isInteger(pit) || pit < 0 || pit > 11) fail("Case invalide");
  const side = s.turn;
  if (Math.floor(pit / 6) !== side) fail("Joue une case de ton camp");
  if (!s.board[pit]) fail("Cette case est vide");
  if (!legalPits(s.board, side).includes(pit)) fail("Tu dois nourrir ton adversaire");
  const before = s.board.slice();
  const r = sow(s.board, side, pit);
  s.board = r.board;
  s.store[side] += r.gain;
  s.last = { side, pit, n: r.n, caps: r.caps, gain: r.gain, slam: r.slam, before };
  s.plies++;
  s.idle = r.gain ? 0 : s.idle + 1;
  s.sweep = null;
  s.turn = 1 - side;
  checkEnd(s);
  return s;
}

export function result(s) {
  if (!matchOver(s)) return null;
  const rk = s.wins <= 1
    ? rankByScore(s.order.map((id, k) => ({ id, score: s.store[k] })))
    : rankByScore(s.order.map((id) => ({ id, score: s.score[id] })));
  return { ranking: rk.concat((s.extra || []).map((id) => ({ id, rank: 3, score: 0 }))) };
}

// ---------- robot : négamax alpha-bêta, approfondissement progressif avec budget de nœuds
const WIN = 10000;

function evalPos(b, st, side) {
  // graines déjà prises, plus un petit bonus pour les réserves de son camp (mobilité, menaces de semis)
  const me = st[side], op = st[1 - side];
  let v = (me - op) * 10;
  for (let k = 0; k < 6; k++) {
    const x = b[side * 6 + k], y = b[(1 - side) * 6 + k];
    v += Math.min(x, 12) * 0.4 - Math.min(y, 12) * 0.4;
    // cases adverses à 1 ou 2 graines : cibles faciles ; les miennes aussi
    if (y === 1 || y === 2) v += 0.8;
    if (x === 1 || x === 2) v -= 0.8;
  }
  return v;
}

function makeSearcher(half, budget) {
  let nodes = 0, stop = false;
  function neg(b, st, side, depth, alpha, beta) {
    if (++nodes > budget) { stop = true; return 0; }
    if (st[side] > half) return WIN + depth;
    if (st[1 - side] > half) return -WIN - depth;
    const moves = legalPits(b, side);
    if (!moves.length) {
      // fin : le joueur au trait garde son camp, l'adversaire le sien
      const me = st[side] + sideSum(b, side), op = st[1 - side] + sideSum(b, 1 - side);
      return me > op ? WIN + depth : me < op ? -WIN - depth : 0;
    }
    if (depth <= 0) return evalPos(b, st, side);
    // prises d'abord
    const ch = moves.map((m) => { const r = sow(b, side, m); return { m, r }; });
    ch.sort((x, y) => y.r.gain - x.r.gain);
    let best = -Infinity;
    for (const { r } of ch) {
      const st2 = side === 0 ? [st[0] + r.gain, st[1]] : [st[0], st[1] + r.gain];
      const v = -neg(r.board, st2, 1 - side, depth - 1, -beta, -alpha);
      if (stop) return 0;
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  return { neg, get stop() { return stop; }, get nodes() { return nodes; } };
}

// valeur de chaque coup à une profondeur donnée (null si le budget est dépassé)
function rootValues(s, depth, budget) {
  const side = s.turn, half = s.seeds * 6;
  const S = makeSearcher(half, budget);
  const out = [];
  for (const m of legalPits(s.board, side)) {
    const r = sow(s.board, side, m);
    const st2 = side === 0 ? [s.store[0] + r.gain, s.store[1]] : [s.store[0], s.store[1] + r.gain];
    const v = -S.neg(r.board, st2, 1 - side, depth - 1, -Infinity, Infinity);
    if (S.stop) return null;
    out.push({ m, v });
  }
  return out;
}

export function bot(s, pid, rng) {
  if (s.done) return { type: "next" };
  const side = s.turn;
  const moves = legalPits(s.board, side);
  if (!moves.length) return null;
  const level = s.level || 2;
  if (level <= 1) {
    if (rng.next() < 0.4) return { type: "play", pit: rng.pick(moves) };
    const vals = rootValues(s, 2, 1e5) || moves.map((m) => ({ m, v: sow(s.board, side, m).gain }));
    return { type: "play", pit: bestOf(vals, rng, 6) };
  }
  if (level === 2) {
    const vals = rootValues(s, 4, 2e5) || moves.map((m) => ({ m, v: sow(s.board, side, m).gain }));
    return { type: "play", pit: bestOf(vals, rng, 3) };
  }
  // fort : approfondissement progressif tant que le budget tient
  let vals = rootValues(s, 2, 1e5);
  for (let d = 4; d <= 20; d += 2) {
    const v = rootValues(s, d, 1e5);
    if (!v) break;
    vals = v;
    if (vals.some((x) => Math.abs(x.v) >= WIN)) break;
  }
  return { type: "play", pit: bestOf(vals, rng, 0) };
}

// meilleur coup, avec une tolérance (robots plus faibles = moins précis)
function bestOf(vals, rng, slack) {
  const noisy = vals.map((x) => ({ m: x.m, v: x.v + (slack ? (rng.next() - 0.5) * slack * 2 : 0) }));
  let best = -Infinity, cands = [];
  for (const x of noisy) {
    if (x.v > best + 1e-9) { best = x.v; cands = [x.m]; } else if (Math.abs(x.v - best) <= 1e-9) cands.push(x.m);
  }
  return rng.pick(cands);
}

// délai écoulé : la meilleure prise immédiate
export function auto(s, pid, rng) {
  if (s.done) return { type: "next" };
  const moves = legalPits(s.board, s.turn);
  if (!moves.length) return null;
  return { type: "play", pit: bestOf(moves.map((m) => ({ m, v: sow(s.board, s.turn, m).gain })), rng, 0) };
}

export function botDelay(s, pid, rng) {
  if (s.done) return 1600;
  // laisse le temps à l'animation du semis précédent
  const n = s.last ? s.last.n : 0;
  return 700 + Math.min(n, 14) * 110 + rng.int(500);
}
