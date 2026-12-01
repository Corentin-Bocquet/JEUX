import { fail, rankByScore } from "../engine.js";

// Cinq en ligne sur une grille 15 x 15. Plateau : 0 vide, 1 noir, 2 blanc.
export const N = 15;
const CENTER = 7 * N + 7;

export const meta = {
  id: "gomoku", name: "Cinq en ligne", cat: "Plateau", min: 2, max: 2, turnTime: 45,
  color: "#0F766E", desc: "Aligne cinq pierres de ta couleur avant ton adversaire.",
  rules: [
    "Les noirs commencent. À tour de rôle, pose une pierre sur une intersection libre de la grille 15 x 15.",
    "Le premier qui aligne 5 pierres de sa couleur (ligne, colonne ou diagonale) gagne la manche.",
    "Sur téléphone : touche une intersection pour viser, puis touche-la encore (ou « Poser ici ») pour jouer.",
    "Astuce : un « quatre » menace de gagner au coup suivant ; un « trois ouvert » (libre aux deux bouts) devient vite imparable.",
    "Option « Exactement 5 » : une ligne de 6 ou plus ne compte pas.",
    "Option ouverture « Pro » : la première pierre noire va au centre, et la deuxième pierre noire doit être posée hors du carré central de 5 x 5.",
    "Si la grille est pleine sans alignement, la manche est nulle. En match, on alterne qui a les noirs.",
  ],
};

export const options = [
  { key: "line", label: "Alignement", icon: "📏",
    values: [["plus", "5 ou plus", "Ligne libre"], ["exact", "Exactement 5", "6 ne compte pas"]], def: "plus" },
  { key: "open", label: "Ouverture", icon: "🎯",
    values: [["libre", "Libre", "Où tu veux"], ["pro", "Pro", "Noir freiné"]], def: "libre" },
  { key: "wins", label: "Manches", icon: "🏆",
    values: [[1, "1", "Partie simple"], [2, "2 gagnantes", "Match court"], [3, "3 gagnantes", "Match long"]], def: 1 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⚫", desc: "Aligne 5 pierres ou plus, ouverture libre, une manche.", set: { line: "plus", open: "libre", wins: 1 } },
  { id: "match", name: "Match", emoji: "🏆", desc: "Le premier à 3 manches gagnées, les couleurs alternent.", set: { line: "plus", open: "libre", wins: 3 } },
  { id: "pro", name: "Pro", emoji: "🎓", desc: "Exactement 5 et ouverture pro, pour freiner l'avantage des noirs.", set: { line: "exact", open: "pro", wins: 2 } },
  { id: "strict", name: "Strict", emoji: "📏", desc: "Exactement 5 : une ligne de 6 ne gagne pas.", set: { line: "exact", open: "libre", wins: 1 } },
];

const pick = (key, v) => {
  const o = options.find((x) => x.key === key);
  return o.values.some((x) => x[0] === v) ? v : o.def;
};

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

// cellules alignées si `v` est en i (ou null) ; exact : exactement 5
export function winLine(b, i, v, exact) {
  const r0 = Math.floor(i / N), c0 = i % N;
  for (const [dr, dc] of DIRS) {
    const cells = [i];
    for (const sg of [1, -1]) {
      let r = r0 + dr * sg, c = c0 + dc * sg;
      while (r >= 0 && r < N && c >= 0 && c < N && b[r * N + c] === v) { cells.push(r * N + c); r += dr * sg; c += dc * sg; }
    }
    if (exact ? cells.length === 5 : cells.length >= 5) return cells.sort((a, b2) => a - b2);
  }
  return null;
}

// interdit par l'ouverture pro ?
export function proBlocked(s, i) {
  if (s.open !== "pro") return null;
  if (s.plies === 0 && i !== CENTER) return "La première pierre noire se pose au centre";
  if (s.plies === 2) {
    const r = Math.floor(i / N), c = i % N;
    if (Math.abs(r - 7) <= 2 && Math.abs(c - 7) <= 2) return "Ta deuxième pierre doit sortir du carré central";
  }
  return null;
}
export const inCenterZone = (i) => Math.abs(Math.floor(i / N) - 7) <= 2 && Math.abs((i % N) - 7) <= 2;

export function setup(players, settings, rng) {
  const order = rng.shuffle(players.slice(0, 2).map((p) => p.id));
  const extra = players.slice(2).map((p) => p.id);
  const lv = [1, 2, 3].includes(settings.level) ? settings.level : 2;
  return {
    order, extra, line: pick("line", settings.line), open: pick("open", settings.open), wins: pick("wins", settings.wins),
    board: Array(N * N).fill(0), side: 0, first: 0, plies: 0, last: -1, win: null,
    done: false, game: 1, score: { [order[0]]: 0, [order[1]]: 0 }, roundWin: null, level: lv,
  };
}

function matchOver(s) {
  if (!s.done) return false;
  if (s.wins <= 1) return true;
  return s.order.some((id) => s.score[id] >= s.wins) || s.game >= s.wins * 3;
}
// couleur (1 noir, 2 blanc) d'un joueur dans la manche en cours
export const colorOf = (s, id) => { const k = s.order.indexOf(id); return k < 0 ? 0 : ((k - s.first + 2) % 2) + 1; };
export const idOfColor = (s, v) => s.order[(s.first + v - 1) % 2];

export function toAct(s) {
  if (s.done) return matchOver(s) ? [] : [s.order[(s.first + 1) % 2]];
  return [idOfColor(s, s.side + 1)];
}

export function reduce(s, pid, a) {
  if (!toAct(s).includes(pid)) fail("Ce n'est pas ton tour");
  if (s.done) {
    if (a.type !== "next") fail("Lance la manche suivante");
    s.first = (s.first + 1) % 2;
    s.game++;
    s.board = Array(N * N).fill(0);
    s.side = 0; s.plies = 0; s.last = -1; s.win = null; s.done = false; s.roundWin = null;
    return s;
  }
  if (a.type !== "play") fail("Action inconnue");
  const i = a.i;
  if (!Number.isInteger(i) || i < 0 || i >= N * N) fail("Case invalide");
  if (s.board[i]) fail("Case déjà prise");
  const pb = proBlocked(s, i);
  if (pb) fail(pb);
  const v = s.side + 1;
  s.board[i] = v;
  s.last = i; s.plies++;
  const w = winLine(s.board, i, v, s.line === "exact");
  if (w) {
    s.win = { cells: w, v };
    s.done = true;
    s.roundWin = idOfColor(s, v);
    s.score[s.roundWin]++;
  } else if (s.plies >= N * N) {
    s.done = true; s.roundWin = null;
  } else s.side = 1 - s.side;
  return s;
}

export function result(s) {
  if (!matchOver(s)) return null;
  const rk = rankByScore(s.order.map((id) => ({ id, score: s.score[id] })));
  return { ranking: rk.concat((s.extra || []).map((id) => ({ id, rank: 3, score: 0 }))) };
}

// ---------- robot : fenêtres de 5 (évaluation des menaces) + alpha-bêta sur les meilleurs coups
const WINS = [];           // fenêtres de 5 cases
const CELLW = Array.from({ length: N * N }, () => []); // fenêtres contenant chaque case
for (const [dr, dc] of DIRS) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const re = r + dr * 4, ce = c + dc * 4;
    if (re < 0 || re >= N || ce < 0 || ce >= N) continue;
    const w = [];
    for (let k = 0; k < 5; k++) w.push((r + dr * k) * N + c + dc * k);
    const id = WINS.length;
    WINS.push(w);
    for (const x of w) CELLW[x].push(id);
  }
}
const T = [0, 1, 12, 140, 1600, 0]; // valeur d'une fenêtre selon le nombre de pierres d'une seule couleur
const WIN = 1e7;

class Pos {
  constructor(board, exact) {
    this.b = board.slice();
    this.exact = exact;
    this.cnt = [new Int8Array(WINS.length), new Int8Array(WINS.length)];
    this.sc = [0, 0];
    this.n4 = [0, 0];
    this.stones = 0;
    for (let i = 0; i < this.b.length; i++) if (this.b[i]) { const v = this.b[i]; this.b[i] = 0; this.put(i, v); }
  }
  contrib(w) {
    const a = this.cnt[0][w], b = this.cnt[1][w];
    if (a && b) return;
    if (a) { this.sc[0] += this.sg * T[a]; if (a === 4) this.n4[0] += this.sg; }
    else if (b) { this.sc[1] += this.sg * T[b]; if (b === 4) this.n4[1] += this.sg; }
  }
  put(i, v) {
    const k = v - 1;
    for (const w of CELLW[i]) { this.sg = -1; this.contrib(w); this.cnt[k][w]++; this.sg = 1; this.contrib(w); }
    this.b[i] = v; this.stones++;
  }
  take(i) {
    const k = this.b[i] - 1;
    for (const w of CELLW[i]) { this.sg = -1; this.contrib(w); this.cnt[k][w]--; this.sg = 1; this.contrib(w); }
    this.b[i] = 0; this.stones--;
  }
  // cases où `v` gagne tout de suite
  winCells(v) {
    const k = v - 1, o = 1 - k, out = [];
    if (!this.n4[k]) return out;
    for (let w = 0; w < WINS.length; w++) {
      if (this.cnt[k][w] !== 4 || this.cnt[o][w]) continue;
      for (const x of WINS[w]) if (!this.b[x] && !out.includes(x) && winLine(this.b, x, v, this.exact)) out.push(x);
    }
    return out;
  }
  // intérêt d'un coup pour v : attaque + défense
  moveScore(i, v) {
    const k = v - 1, o = 1 - k;
    let att = 0, def = 0;
    for (const w of CELLW[i]) {
      const a = this.cnt[k][w], b = this.cnt[o][w];
      if (!b) att += T[a + 1] - T[a] + (a === 4 ? 50000 : 0);
      if (!a) def += T[b] + (b === 4 ? 20000 : 0) + (b === 3 ? 400 : 0);
    }
    return att + def * 0.85;
  }
  candidates(v, k) {
    const out = [];
    if (!this.stones) return [CENTER];
    for (let i = 0; i < N * N; i++) {
      if (this.b[i]) continue;
      const r = Math.floor(i / N), c = i % N;
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) for (let dc = -2; dc <= 2; dc++) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < N && cc >= 0 && cc < N && this.b[rr * N + cc]) { near = true; break; }
      }
      if (near) out.push({ i, v: this.moveScore(i, v) });
    }
    out.sort((a, b) => b.v - a.v);
    return out.slice(0, k).map((x) => x.i);
  }
  evalFor(v) { const k = v - 1; return this.sc[k] - this.sc[1 - k] * 1.15; }
}

function negamax(P, v, depth, alpha, beta, K, ctr) {
  ctr.n++;
  const o = 3 - v;
  if (P.winCells(v).length) return WIN + depth;
  const threats = P.winCells(o);
  if (threats.length >= 2) return -WIN - depth;
  if (depth <= 0 || ctr.n > ctr.max) return P.evalFor(v);
  const moves = threats.length ? threats : P.candidates(v, K);
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const m of moves) {
    P.put(m, v);
    const x = -negamax(P, o, depth - 1, -beta, -alpha, K, ctr);
    P.take(m);
    if (x > best) best = x;
    if (x > alpha) alpha = x;
    if (alpha >= beta) break;
  }
  return best;
}

function legalFilter(s, list) { return list.filter((i) => !s.board[i] && !proBlocked(s, i)); }

export function bot(s, pid, rng) {
  if (s.done) return { type: "next" };
  const v = s.side + 1, o = 3 - v;
  const level = s.level || 2;
  // ouverture pro : coups imposés
  if (s.open === "pro" && s.plies === 0) return { type: "play", i: CENTER };
  if (s.plies === 0) return { type: "play", i: CENTER + (level <= 1 ? rng.int(3) - 1 : 0) };
  const P = new Pos(s.board, s.line === "exact");
  const mine = legalFilter(s, P.winCells(v));
  if (mine.length) return { type: "play", i: mine[0] };
  const threats = legalFilter(s, P.winCells(o));
  let cands = legalFilter(s, P.candidates(v, 40));
  if (s.open === "pro" && s.plies === 2 && !cands.length) {
    cands = [];
    for (let i = 0; i < N * N; i++) if (!proBlocked(s, i) && !s.board[i] && Math.abs(Math.floor(i / N) - 7) <= 3 && Math.abs((i % N) - 7) <= 3) cands.push(i);
  }
  if (threats.length) {
    if (level <= 1 && rng.next() < 0.15 && cands.length) return { type: "play", i: rng.pick(cands.slice(0, 4)) };
    // bloque la menace la plus dangereuse
    let best = threats[0], bv = -Infinity;
    for (const t of threats) { const x = P.moveScore(t, v); if (x > bv) { bv = x; best = t; } }
    return { type: "play", i: best };
  }
  if (!cands.length) {
    for (let i = 0; i < N * N; i++) if (!s.board[i] && !proBlocked(s, i)) return { type: "play", i };
    return null;
  }
  if (level <= 1) {
    const top = cands.slice(0, 6);
    return { type: "play", i: rng.next() < 0.55 ? top[0] : rng.pick(top) };
  }
  const depth = level === 2 ? 2 : 4;
  const K = level === 2 ? 8 : 12;
  const root = cands.slice(0, level === 2 ? 10 : 14);
  const ctr = { n: 0, max: level === 2 ? 6000 : 60000 };
  let best = -Infinity, bestMoves = [];
  for (const m of root) {
    P.put(m, v);
    let x = -negamax(P, o, depth - 1, -Infinity, Infinity, K, ctr);
    P.take(m);
    if (level === 2) x += (rng.next() - 0.5) * 60;
    if (x > best) { best = x; bestMoves = [m]; } else if (x === best) bestMoves.push(m);
  }
  return { type: "play", i: bestMoves.length ? rng.pick(bestMoves) : root[0] };
}

// délai écoulé : le coup le plus intéressant sans calcul
export function auto(s, pid, rng) {
  if (s.done) return { type: "next" };
  const lv = s.level; s.level = 1;
  const P = new Pos(s.board, s.line === "exact");
  const v = s.side + 1;
  let a;
  const win = legalFilter(s, P.winCells(v)), thr = legalFilter(s, P.winCells(3 - v));
  if (win.length) a = { type: "play", i: win[0] };
  else if (thr.length) a = { type: "play", i: thr[0] };
  else { const c = legalFilter(s, P.candidates(v, 10)); a = c.length ? { type: "play", i: c[0] } : bot(s, pid, rng); }
  s.level = lv;
  return a;
}

export function botDelay(s, pid, rng) {
  if (s.done) return 1500;
  return 450 + rng.int(600);
}
