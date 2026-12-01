import { fail, rankByScore } from "../engine.js";

// Hex sur un losange n x n. Plateau : 0 vide, 1 rouge (relie la ligne 0 à la ligne n-1),
// 2 bleu (relie la colonne 0 à la colonne n-1). Les rouges commencent.
export const meta = {
  id: "hex", name: "Hex", cat: "Plateau", min: 2, max: 2, turnTime: 45,
  color: "#DC2626", desc: "Relie tes deux bords du losange par une chaîne de pions avant ton adversaire.",
  rules: [
    "Le plateau est un losange d'hexagones. Les rouges doivent relier leurs deux bords rouges, les bleus leurs deux bords bleus.",
    "À tour de rôle, pose un pion sur une case libre. Les pions ne bougent plus jamais.",
    "Le premier qui relie ses deux bords par une chaîne continue de pions gagne. Il n'y a jamais d'égalité.",
    "Sur téléphone : touche une case pour viser, puis touche-la encore (ou « Poser ici ») pour jouer.",
    "Astuce : deux pions séparés par deux cases libres (un « pont ») sont presque reliés, car l'adversaire ne peut pas boucher les deux trous.",
    "Règle du gâteau (option) : après le premier coup rouge, le joueur bleu peut l'échanger et le prendre à son compte (le pion devient bleu, placé en miroir). Le premier joueur a donc intérêt à ne pas jouer trop fort.",
    "En match, on alterne qui a les rouges.",
  ],
};

export const options = [
  { key: "size", label: "Plateau", icon: "⬢",
    values: [[11, "11 x 11", "Classique"], [9, "9 x 9", "Partie rapide"], [7, "7 x 7", "Pour débuter"]], def: 11 },
  { key: "swap", label: "Gâteau", icon: "🍰",
    values: [[true, "Oui", "Échange possible"], [false, "Non", "Sans échange"]], def: true },
  { key: "wins", label: "Manches", icon: "🏆",
    values: [[1, "1", "Partie simple"], [2, "2 gagnantes", "Match court"], [3, "3 gagnantes", "Match long"]], def: 1 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⬢", desc: "Plateau 11 x 11 avec la règle du gâteau, une partie.", set: { size: 11, swap: true, wins: 1 } },
  { id: "rapide", name: "Rapide 9 x 9", emoji: "⚡", desc: "Plus petit plateau, match en 2 manches gagnantes.", set: { size: 9, swap: true, wins: 2 } },
  { id: "decouverte", name: "Découverte", emoji: "🌱", desc: "Petit plateau 7 x 7 sans échange pour apprendre.", set: { size: 7, swap: false, wins: 1 } },
  { id: "match", name: "Grand match", emoji: "🏆", desc: "Plateau 11 x 11, le premier à 3 manches gagnées.", set: { size: 11, swap: true, wins: 3 } },
];

const pick = (key, v) => {
  const o = options.find((x) => x.key === key);
  return o.values.some((x) => x[0] === v) ? v : o.def;
};

// voisins d'une case (6 au plus)
const NBC = {};
export function neighbors(n) {
  if (NBC[n]) return NBC[n];
  const out = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const l = [];
    for (const [dr, dc] of [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]]) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) l.push(rr * n + cc);
    }
    out.push(l);
  }
  return (NBC[n] = out);
}
// la case est-elle sur le bord e (0 départ, 1 arrivée) du joueur v ?
const onEdge = (n, i, v, e) => {
  const k = v === 1 ? Math.floor(i / n) : i % n;
  return e === 0 ? k === 0 : k === n - 1;
};

// chaîne gagnante de v (cases du plus court chemin) ou null
export function winPath(b, n, v) {
  const NB = neighbors(n);
  const par = new Int32Array(n * n).fill(-2);
  const q = [];
  for (let i = 0; i < n * n; i++) if (b[i] === v && onEdge(n, i, v, 0)) { par[i] = -1; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const x = q[h];
    if (onEdge(n, x, v, 1)) {
      const path = [];
      for (let y = x; y !== -1; y = par[y]) path.push(y);
      return path;
    }
    for (const y of NB[x]) if (b[y] === v && par[y] === -2) { par[y] = x; q.push(y); }
  }
  return null;
}

export function setup(players, settings, rng) {
  const order = rng.shuffle(players.slice(0, 2).map((p) => p.id));
  const extra = players.slice(2).map((p) => p.id);
  const n = pick("size", settings.size);
  const lv = [1, 2, 3].includes(settings.level) ? settings.level : 2;
  return {
    order, extra, n, swap: pick("swap", settings.swap), wins: pick("wins", settings.wins),
    board: Array(n * n).fill(0), side: 0, first: 0, plies: 0, last: -1, swapped: false, win: null,
    done: false, game: 1, score: { [order[0]]: 0, [order[1]]: 0 }, roundWin: null, level: lv,
  };
}

function matchOver(s) {
  if (!s.done) return false;
  if (s.wins <= 1) return true;
  return s.order.some((id) => s.score[id] >= s.wins) || s.game >= s.wins * 3;
}
export const colorOf = (s, id) => { const k = s.order.indexOf(id); return k < 0 ? 0 : ((k - s.first + 2) % 2) + 1; };
export const idOfColor = (s, v) => s.order[(s.first + v - 1) % 2];
export const canSwap = (s) => !s.done && s.swap && s.plies === 1 && !s.swapped;

export function toAct(s) {
  if (s.done) return matchOver(s) ? [] : [s.order[(s.first + 1) % 2]];
  return [idOfColor(s, s.side + 1)];
}

export function reduce(s, pid, a) {
  if (!toAct(s).includes(pid)) fail("Ce n'est pas ton tour");
  const n = s.n;
  if (s.done) {
    if (a.type !== "next") fail("Lance la manche suivante");
    s.first = (s.first + 1) % 2;
    s.game++;
    s.board = Array(n * n).fill(0);
    s.side = 0; s.plies = 0; s.last = -1; s.swapped = false; s.win = null; s.done = false; s.roundWin = null;
    return s;
  }
  if (a.type === "swap") {
    if (!canSwap(s)) fail("L'échange n'est possible qu'au premier coup bleu");
    const i = s.board.indexOf(1);
    const r = Math.floor(i / n), c = i % n;
    s.board[i] = 0;
    s.board[c * n + r] = 2; // le pion change de camp, placé en miroir
    s.last = c * n + r; s.plies++; s.swapped = true; s.side = 0;
    return s;
  }
  if (a.type !== "play") fail("Action inconnue");
  const i = a.i;
  if (!Number.isInteger(i) || i < 0 || i >= n * n) fail("Case invalide");
  if (s.board[i]) fail("Case déjà prise");
  const v = s.side + 1;
  s.board[i] = v;
  s.last = i; s.plies++;
  const w = winPath(s.board, n, v);
  if (w) {
    s.win = { cells: w, v };
    s.done = true;
    s.roundWin = idOfColor(s, v);
    s.score[s.roundWin]++;
  } else s.side = 1 - s.side;
  return s;
}

export function result(s) {
  if (!matchOver(s)) return null;
  const rk = rankByScore(s.order.map((id) => ({ id, score: s.score[id] })));
  return { ranking: rk.concat((s.extra || []).map((id) => ({ id, rank: 3, score: 0 }))) };
}

// ---------- robot : évaluation par « deux distances » (Queenbee) + alpha-bêta sur les meilleurs coups
const INF = 99;

// deux-distance de chaque case vide au bord e de v ; Int8Array (INF = inatteignable)
function twoDist(b, n, v, e) {
  const NB = neighbors(n), N2 = n * n;
  // groupes de pions de v : libertés et contact du bord
  const grp = new Int32Array(N2).fill(-1);
  const libs = [], touch = [];
  for (let i = 0; i < N2; i++) {
    if (b[i] !== v || grp[i] >= 0) continue;
    const g = libs.length, L = new Set();
    let t = false;
    const st = [i]; grp[i] = g;
    while (st.length) {
      const x = st.pop();
      if (onEdge(n, x, v, e)) t = true;
      for (const y of NB[x]) {
        if (b[y] === v) { if (grp[y] < 0) { grp[y] = g; st.push(y); } } else if (!b[y]) L.add(y);
      }
    }
    libs.push([...L]); touch.push(t);
  }
  const val = new Uint8Array(N2).fill(INF), cnt = new Uint8Array(N2), m1 = new Uint8Array(N2).fill(INF);
  const done = new Uint8Array(N2), seen = new Int32Array(N2).fill(-1);
  const buckets = [[]];
  // voisins « virtuels » d'une case vide : cases vides adjacentes ou reliées par un groupe ami
  const vn = new Array(N2);
  for (let i = 0; i < N2; i++) {
    if (b[i]) continue;
    const l = [];
    let edge = onEdge(n, i, v, e);
    for (const y of NB[i]) {
      if (!b[y]) l.push(y);
      else if (b[y] === v) { const g = grp[y]; if (touch[g]) edge = true; for (const z of libs[g]) if (z !== i) l.push(z); }
    }
    vn[i] = l;
    if (edge) { val[i] = 1; (buckets[1] = buckets[1] || []).push(i); }
  }
  for (let d = 1; d < buckets.length; d++) {
    const B = buckets[d];
    if (!B) continue;
    for (const u of B) {
      if (done[u]) continue;
      done[u] = 1;
      for (const x of vn[u]) {
        if (done[x] || seen[x] === u || val[x] <= d + 1) continue;
        seen[x] = u;
        if (m1[x] === INF) { m1[x] = d; cnt[x] = 1; continue; }
        if (cnt[x] === 1 && m1[x] !== INF) {
          cnt[x] = 2;
          if (d + 1 < val[x]) { val[x] = d + 1; (buckets[d + 1] = buckets[d + 1] || []).push(x); }
        }
      }
    }
  }
  // une seule voie : valeur pénalisée (sans propagation)
  for (let i = 0; i < N2; i++) if (!b[i] && val[i] === INF && m1[i] !== INF) val[i] = Math.min(INF - 1, m1[i] + 4);
  return val;
}

function analyse(b, n, v) {
  const a = twoDist(b, n, v, 0), z = twoDist(b, n, v, 1);
  const pot = new Uint8Array(n * n).fill(2 * INF);
  let best = 2 * INF, mob = 0;
  for (let i = 0; i < n * n; i++) {
    if (b[i]) continue;
    const p = Math.min(2 * INF, a[i] + z[i]);
    pot[i] = p;
    if (p < best) { best = p; mob = 1; } else if (p === best) mob++;
  }
  return { pot, best, mob };
}

const WIN = 1e6;
function evalFor(A, B) { // A : joueur au trait, B : l'autre
  return (B.best - A.best) * 100 + (A.mob - B.mob) * 3;
}

// coups candidats triés : cases clés pour l'un ou l'autre
function candidates(b, n, A, B, k) {
  const out = [];
  for (let i = 0; i < n * n; i++) {
    if (b[i]) continue;
    const s = Math.min(A.pot[i] - A.best, B.pot[i] - B.best) * 10 + (A.pot[i] + B.pot[i]) * 0.5;
    out.push({ i, s });
  }
  out.sort((x, y) => x.s - y.s);
  return out.slice(0, k).map((x) => x.i);
}

function negamax(b, n, v, depth, alpha, beta, Ks, ctr) {
  ctr.n++;
  const A = analyse(b, n, v), B = analyse(b, n, 3 - v);
  if (A.best <= 2) return WIN + depth;           // je relie au prochain coup
  if (depth <= 0 || ctr.n > ctr.max) return evalFor(A, B);
  const moves = candidates(b, n, A, B, Ks[Ks.length - depth] || 6);
  let best = -Infinity;
  for (const m of moves) {
    b[m] = v;
    const x = winPath(b, n, v) ? WIN + depth : -negamax(b, n, 3 - v, depth - 1, -beta, -alpha, Ks, ctr);
    b[m] = 0;
    if (x > best) best = x;
    if (x > alpha) alpha = x;
    if (alpha >= beta) break;
  }
  return best;
}

// pont menacé : l'adversaire vient de jouer dans un des deux trous d'un de mes ponts
function bridgeSave(b, n, v, last) {
  if (last < 0 || b[last] !== 3 - v) return -1;
  const NB = neighbors(n);
  const mine = NB[last].filter((y) => b[y] === v);
  for (let p = 0; p < mine.length; p++) for (let q = p + 1; q < mine.length; q++) {
    const x = mine[p], y = mine[q];
    if (NB[x].includes(y)) continue;
    const common = NB[x].filter((z) => NB[y].includes(z) && z !== last);
    if (common.length === 1 && !b[common[0]]) return common[0];
  }
  return -1;
}

function oneMoveWins(b, n, v) {
  const out = [];
  for (let i = 0; i < n * n; i++) { if (b[i]) continue; b[i] = v; if (winPath(b, n, v)) out.push(i); b[i] = 0; }
  return out;
}

export function bot(s, pid, rng) {
  if (s.done) return { type: "next" };
  const n = s.n, v = s.side + 1, o = 3 - v, level = s.level || 2;
  const b = s.board.slice();
  const mid = (n - 1) / 2;
  // premier coup : avec le gâteau, un coup moyen (près d'un bord) ; sinon le centre
  if (s.plies === 0) {
    if (!s.swap) return { type: "play", i: level <= 1 ? (Math.floor(mid) + rng.int(3) - 1) * n + Math.floor(mid) + rng.int(3) - 1 : Math.floor(mid) * n + Math.floor(mid) };
    const opts = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if ((r === 1 || r === n - 2) && c > 0 && c < n - 1 && Math.abs(c - mid) >= 1) opts.push(r * n + c);
    return { type: "play", i: rng.pick(opts) };
  }
  if (canSwap(s)) {
    const i = s.board.indexOf(1), r = Math.floor(i / n), c = i % n;
    const ring = Math.min(r, c, n - 1 - r, n - 1 - c);
    if (ring >= 2 && (level >= 2 || rng.next() < 0.5)) return { type: "swap" };
  }
  const win = oneMoveWins(b, n, v);
  if (win.length) return { type: "play", i: win[0] };
  const threats = oneMoveWins(b, n, o);
  if (threats.length && (level >= 2 || rng.next() < 0.75)) return { type: "play", i: threats[0] };
  const A = analyse(b, n, v), B = analyse(b, n, o);
  if (level <= 1) {
    const c = candidates(b, n, A, B, 8);
    return { type: "play", i: rng.next() < 0.5 ? c[0] : rng.pick(c) };
  }
  const save = bridgeSave(b, n, v, s.last);
  let root = candidates(b, n, A, B, level === 2 ? 14 : 18);
  if (save >= 0 && !root.includes(save)) root.push(save);
  const Ks = level === 2 ? [] : n <= 7 ? [12, 10] : [10, 8];
  const depth = level === 2 ? 0 : 2;
  const ctr = { n: 0, max: level === 2 ? 400 : n >= 11 ? 1200 : 2000 };
  let best = -Infinity, cands = [];
  for (const m of root) {
    b[m] = v;
    let x;
    if (depth === 0) { const A2 = analyse(b, n, v), B2 = analyse(b, n, o); x = -evalFor(B2, A2); }
    else x = -negamax(b, n, o, depth, -Infinity, Infinity, Ks, ctr);
    b[m] = 0;
    if (m === save) x += 40;
    if (level === 2) x += (rng.next() - 0.5) * 40;
    if (x > best) { best = x; cands = [m]; } else if (x === best) cands.push(m);
  }
  return { type: "play", i: rng.pick(cands) };
}

// délai écoulé : coup rapide (gagnant, blocage, ou meilleure case clé)
export function auto(s, pid, rng) {
  if (s.done) return { type: "next" };
  const n = s.n, v = s.side + 1, b = s.board.slice();
  const win = oneMoveWins(b, n, v);
  if (win.length) return { type: "play", i: win[0] };
  const thr = oneMoveWins(b, n, 3 - v);
  if (thr.length) return { type: "play", i: thr[0] };
  const c = candidates(b, n, analyse(b, n, v), analyse(b, n, 3 - v), 1);
  return { type: "play", i: c[0] };
}

export function botDelay(s, pid, rng) {
  if (s.done) return 1500;
  return 450 + rng.int(600);
}
