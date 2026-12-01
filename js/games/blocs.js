// Blocs : course de blocs qui tombent. La même suite de pièces pour tous (même graine) ; chacun joue
// dans sa vue, la logique ne reçoit que les scores et vérifie qu'ils sont plausibles.
// Le moteur du puits (pièces, rotation, lignes) est ici aussi, pur et testable sous Node.
import { rng as mkRng, fail } from "../engine.js";
import { opt as optOf, raceSetup, raceReduce, toAct as raceToAct, result as raceResult, raceBot, raceAuto, raceDelay } from "./lib/blocs_arcade.js";

export const meta = {
  id: "blocs", name: "Blocs", cat: "Arcade", min: 1, max: 8, turnTime: 0, race: true,
  color: "#7C3AED", desc: "Les mêmes pièces pour tous : fais le plus de lignes avant la fin du chrono.",
  rules: ["Tout le monde reçoit exactement la même suite de pièces et joue dans son propre puits, en même temps.",
    "Glisse le doigt à gauche ou à droite pour déplacer la pièce, touche le puits pour la tourner, glisse vers le bas pour la faire descendre, d'un coup sec pour la lâcher. Les gros boutons et le clavier marchent aussi (flèches, espace).",
    "Une ligne remplie disparaît : 100 points, 300 pour deux d'un coup, 500 pour trois, 800 pour quatre, multipliés par le niveau. Descendre une pièce rapporte aussi un peu.",
    "Toutes les 6 lignes, le niveau monte et les pièces tombent plus vite.",
    "Si les blocs atteignent le haut, ta partie s'arrête (ou ton puits est vidé s'il te reste des vies).",
    "Option attaque : quand tu fais 2 lignes ou plus d'un coup, tu envoies des lignes grises en bas du puits des autres.",
    "Le meilleur score à la fin du chrono gagne. Tu vois les scores des autres en direct."],
};

export const options = [
  { key: "dur", label: "Durée", icon: "⏱️", values: [[60, "1 min", "Sprint"], [120, "2 min", "Standard"], [180, "3 min", "Marathon"]], def: 120 },
  { key: "start", label: "Vitesse", icon: "⚡", values: [[1, "Douce", "Niveau 1"], [4, "Rapide", "Niveau 4"], [8, "Folle", "Niveau 8"]], def: 1 },
  { key: "atk", label: "Attaque", icon: "⚔️", values: [[0, "Non", "Chacun pour soi"], [1, "Oui", "Lignes envoyées"]], def: 0 },
  { key: "lives", label: "Vies", icon: "❤️", values: [[1, "1", "Une seule partie"], [3, "3", "Puits vidé"]], def: 1 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🧱", desc: "2 minutes, départ doux, chacun pour soi.", set: { dur: 120, start: 1, atk: 0, lives: 1 } },
  { id: "sprint", name: "Sprint", emoji: "⚡", desc: "1 minute qui démarre déjà vite.", set: { dur: 60, start: 4, atk: 0, lives: 1 } },
  { id: "bataille", name: "Bataille", emoji: "⚔️", desc: "Envoie des lignes grises aux autres, 3 vies.", set: { dur: 120, start: 1, atk: 1, lives: 3 } },
  { id: "marathon", name: "Marathon", emoji: "🏔️", desc: "3 minutes, 3 vies, ça finit très vite.", set: { dur: 180, start: 4, atk: 0, lives: 3 } },
];
export const opt = (settings, key) => optOf(options, settings, key);

// ------------------------------------------------ le puits
export const W = 10, H = 22, HID = 2; // 2 rangées cachées au-dessus des 20 visibles
export const KINDS = "IOTSZJL";
const BASE = {
  I: [4, [[0, 1], [1, 1], [2, 1], [3, 1]]],
  O: [2, [[0, 0], [1, 0], [0, 1], [1, 1]]],
  T: [3, [[1, 0], [0, 1], [1, 1], [2, 1]]],
  S: [3, [[1, 0], [2, 0], [0, 1], [1, 1]]],
  Z: [3, [[0, 0], [1, 0], [1, 1], [2, 1]]],
  J: [3, [[0, 0], [0, 1], [1, 1], [2, 1]]],
  L: [3, [[2, 0], [0, 1], [1, 1], [2, 1]]],
};
// CELLS[k][r] = cases de la pièce k (0..6) en rotation r (0..3), dans sa boîte
export const CELLS = [...KINDS].map((ch) => {
  const [n, c0] = BASE[ch];
  const rots = [c0];
  for (let r = 1; r < 4; r++) rots.push(rots[r - 1].map(([x, y]) => [n - 1 - y, x]));
  return rots;
});
const KICKS = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [2, 0]];
export const LINE_PTS = [0, 100, 300, 500, 800];
export const ATTACK = [0, 0, 1, 2, 4];
export const LINES_PER_LEVEL = 6;
export const fallMs = (level) => Math.max(45, Math.round(800 * Math.pow(0.85, level - 1)));
const LOCK_MS = 500, MAX_RESETS = 15;

// mélange équitable par sacs de 7 (même suite pour tous)
export function pieceStream(seed) {
  const r = mkRng(seed);
  let bag = [];
  return () => { if (!bag.length) bag = r.shuffle([0, 1, 2, 3, 4, 5, 6]); return bag.pop(); };
}
// colonne du trou de la n-ième ligne grise reçue
export const holeOf = (seed, n) => mkRng(((seed ^ 0x5bd1e995) + Math.imul(n + 1, 0x9e3779b1)) >>> 0).int(W);

export function newWell(seed, { start = 1, lives = 1 } = {}) {
  const next = pieceStream(seed);
  const g = { seed, next, queue: [next(), next(), next()], board: new Array(W * H).fill(0), cur: null,
    start, level: start, lines: 0, score: 0, atk: 0, lives, over: false, fall: 0, lock: 0, resets: 0,
    soft: false, pending: 0, got: 0, pieces: 0, ev: [] };
  spawn(g);
  return g;
}

export const cellsOf = (p) => CELLS[p.k][p.r].map(([x, y]) => [p.x + x, p.y + y]);
export function fits(g, p) {
  for (const [x, y] of cellsOf(p)) {
    if (x < 0 || x >= W || y >= H) return false;
    if (y >= 0 && g.board[y * W + x]) return false;
  }
  return true;
}

function spawn(g) {
  const k = g.queue.shift();
  g.queue.push(g.next());
  const p = { k, r: 0, x: k === 1 ? 4 : 3, y: 1 };
  g.fall = 0; g.lock = 0; g.resets = 0;
  if (!fits(g, p)) { topOut(g); if (g.over) return; spawnAgain(g, k); return; }
  g.cur = p;
}
function spawnAgain(g, k) {
  const p = { k, r: 0, x: k === 1 ? 4 : 3, y: 1 };
  g.cur = fits(g, p) ? p : null;
  if (!g.cur) { g.over = true; g.ev.push({ t: "over" }); }
}
function topOut(g) {
  g.lives--;
  if (g.lives <= 0) { g.lives = 0; g.over = true; g.cur = null; g.ev.push({ t: "over" }); return; }
  g.board.fill(0); g.pending = 0;
  g.ev.push({ t: "life", lives: g.lives });
}

const grounded = (g) => !fits(g, { ...g.cur, y: g.cur.y + 1 });
function touched(g) { if (grounded(g) && g.resets < MAX_RESETS) { g.lock = 0; g.resets++; } }

export function move(g, dx) {
  if (g.over || !g.cur) return false;
  const p = { ...g.cur, x: g.cur.x + dx };
  if (!fits(g, p)) return false;
  g.cur = p; touched(g);
  return true;
}
export function rotate(g, dir = 1) {
  if (g.over || !g.cur) return false;
  if (g.cur.k === 1) return true; // le carré ne tourne pas
  const r = (g.cur.r + (dir > 0 ? 1 : 3)) % 4;
  for (const [dx, dy] of KICKS) {
    const p = { ...g.cur, r, x: g.cur.x + dx, y: g.cur.y + dy };
    if (fits(g, p)) { g.cur = p; touched(g); return true; }
  }
  return false;
}
export function ghostY(g) {
  let y = g.cur.y;
  while (fits(g, { ...g.cur, y: y + 1 })) y++;
  return y;
}
export function hardDrop(g) {
  if (g.over || !g.cur) return 0;
  const y = ghostY(g), n = y - g.cur.y;
  g.cur.y = y; g.score += 2 * n;
  g.ev.push({ t: "drop", n });
  lockPiece(g);
  return n;
}
function stepDown(g, soft) {
  const p = { ...g.cur, y: g.cur.y + 1 };
  if (!fits(g, p)) return false;
  g.cur = p;
  if (soft) g.score += 1;
  return true;
}

export function addGarbage(g, n) { if (n > 0) g.pending += n; }

function lockPiece(g) {
  const cells = cellsOf(g.cur);
  for (const [x, y] of cells) if (y >= 0) g.board[y * W + x] = g.cur.k + 1;
  g.pieces++;
  g.ev.push({ t: "lock", cells, k: g.cur.k });
  g.cur = null;
  // lignes pleines
  const rows = [];
  for (let y = 0; y < H; y++) {
    let full = true;
    for (let x = 0; x < W; x++) if (!g.board[y * W + x]) { full = false; break; }
    if (full) rows.push(y);
  }
  if (rows.length) {
    const keep = [];
    for (let y = 0; y < H; y++) if (!rows.includes(y)) keep.push(g.board.slice(y * W, y * W + W));
    while (keep.length < H) keep.unshift(new Array(W).fill(0));
    g.board = keep.flat();
    const n = rows.length, lvl = g.level;
    g.score += LINE_PTS[n] * lvl;
    g.lines += n;
    g.atk += ATTACK[n];
    // une attaque annule d'abord les lignes grises qui arrivent
    g.pending = Math.max(0, g.pending - ATTACK[n]);
    g.level = g.start + Math.floor(g.lines / LINES_PER_LEVEL);
    g.ev.push({ t: "clear", rows, n, pts: LINE_PTS[n] * lvl });
    if (g.level > lvl) g.ev.push({ t: "level", level: g.level });
  } else if (g.pending > 0) {
    // lignes grises reçues (4 au plus à la fois), trou au même endroit pour un paquet
    const n = Math.min(4, g.pending);
    g.pending -= n;
    const hole = holeOf(g.seed, g.got);
    g.got += n;
    let spill = false;
    for (let x = 0; x < W * n; x++) if (g.board[x]) spill = true;
    const rowsG = [];
    for (let i = 0; i < n; i++) rowsG.push(...Array.from({ length: W }, (_, x) => (x === hole ? 0 : 8)));
    g.board = g.board.slice(W * n).concat(rowsG);
    g.ev.push({ t: "garbage", n });
    if (spill) { topOut(g); if (g.over) return; }
  }
  spawn(g);
}

// avance le temps de dt ms (gravité, chute douce, verrouillage)
export function update(g, dt) {
  if (g.over || !g.cur) return;
  const sp = g.soft ? Math.min(fallMs(g.level), 35) : fallMs(g.level);
  g.fall += dt;
  while (g.fall >= sp && g.cur) {
    g.fall -= sp;
    if (!stepDown(g, g.soft)) { g.fall = 0; break; }
    g.lock = 0;
  }
  if (g.cur && grounded(g)) {
    g.lock += dt;
    if (g.lock >= LOCK_MS) lockPiece(g);
  } else g.lock = 0;
}

// ------------------------------------------------ course
export function setup(players, settings, rng) {
  const lives = opt(settings, "lives"), start = opt(settings, "start");
  return raceSetup(players, settings, rng, opt(settings, "dur"), { start, atk: opt(settings, "atk"), lives },
    (r, level) => {
      // durée de survie du robot (somme de ses vies), plus courte quand ça va vite
      const base = { 1: 70000, 2: 140000, 3: 320000 }[level];
      let d = 0;
      for (let i = 0; i < lives; i++) d += base * (0.4 + r.next() * 1.2);
      return { f: Math.round((0.8 + r.next() * 0.4) * 100) / 100, d: Math.round(d / (1 + (start - 1) * 0.12)) };
    });
}
export const toAct = raceToAct;
export const result = raceResult;

// borne large de ce qu'un humain peut faire en ms (10 pièces par seconde)
export function maxOf(s, ms) {
  const pieces = ms / 100 + 5, L = pieces * 0.4, lvl = s.start + L / LINES_PER_LEVEL + 1;
  return { lines: Math.floor(L), score: Math.floor(L * 200 * lvl + pieces * 2 * H) };
}
// lignes grises reçues par pid : les attaques des autres, partagées quand on est nombreux
export function incoming(s, pid) {
  if (!s.atk) return 0;
  let sum = 0;
  for (const id of s.ids) if (id !== pid) sum += s.p[id].atk || 0;
  const n = s.ids.length;
  return Math.floor(sum * (n <= 3 ? 1 : 2 / (n - 1)));
}

const G = {
  maxScore: (s, ms) => maxOf(s, ms).score,
  extra(s, P, a, ms) {
    const ln = a.lines == null ? P.ln || 0 : a.lines, atk = a.atk == null ? P.atk || 0 : a.atk;
    if (!Number.isInteger(ln) || !Number.isInteger(atk) || ln < (P.ln || 0) || atk < (P.atk || 0)) fail("Lignes invalides");
    if (ln > maxOf(s, ms).lines || atk > ln) fail("Lignes impossibles");
    P.ln = ln; P.atk = atk;
  },
};
export const reduce = (s, pid, a) => raceReduce(s, pid, a, G);

// ------------------------------------------------ robots
const LPM = { 1: 6, 2: 11, 3: 18 }, PPL = { 1: 100, 2: 150, 3: 210 }, DROP = { 1: 3, 2: 6, 3: 10 }, ATK = { 1: 0.15, 2: 0.3, 3: 0.5 }, CAP = { 1: 6, 2: 9, 3: 13 };
export function botAt(s, pid, ms) {
  const b = s.bp[pid], L = s.level;
  const t = Math.min(ms, b.d);
  const lines = Math.floor((LPM[L] * b.f * t) / 60000);
  let score = Math.floor((DROP[L] * t) / 1000);
  for (let k = 0; k < lines; k++) score += PPL[L] * (s.start + Math.floor(k / LINES_PER_LEVEL));
  const atk = s.atk ? Math.floor(lines * ATK[L]) : 0;
  const crushed = s.atk && incoming(s, pid) - lines * 0.5 > CAP[L] * s.lives;
  return { score, lines, atk, done: ms >= b.d || crushed };
}
export function bot(s, pid) { return raceBot(s, pid, botAt); }
export const auto = raceAuto;
export const botDelay = raceDelay;
