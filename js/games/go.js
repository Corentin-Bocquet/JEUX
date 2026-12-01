import { fail, rankByScore, rng as mkRng } from "../engine.js";

// Go : goban 9, 13 ou 19 lignes. Plateau : 0 vide, 1 noir, 2 blanc.
// Décompte par aire (règles chinoises) : pierres vivantes + intersections vides entourées.

export const meta = {
  id: "go", name: "Go", cat: "Plateau", min: 2, max: 2, turnTime: 60,
  color: "#A16207", desc: "Entoure plus de territoire que ton adversaire sur le goban.",
  rules: [
    "Les noirs commencent. À tour de rôle, pose une pierre sur une intersection libre (touche pour viser, puis « Poser ici »).",
    "Une pierre ou un groupe de pierres collées perd toutes ses libertés (intersections vides voisines) : il est capturé et retiré.",
    "Suicide interdit : tu ne peux pas poser une pierre qui n'aurait aucune liberté, sauf si elle capture.",
    "Règle du ko : interdit de reprendre tout de suite une seule pierre qui vient d'en capturer une seule. Option superko : aucune position ne peut se répéter.",
    "Tu peux passer. Deux passes de suite terminent la partie.",
    "Décompte par aire : chaque pierre vivante et chaque intersection vide entourée par ta couleur rapporte 1 point. Les blancs reçoivent le komi (6,5 points par défaut).",
    "Pierres mortes : en mode automatique, l'appli estime les groupes perdus et les retire. En mode « À la main », chacun touche les groupes morts puis valide.",
  ],
};

export const options = [
  { key: "size", label: "Goban", icon: "🔲",
    values: [[9, "9 x 9", "Partie rapide"], [13, "13 x 13", "Intermédiaire"], [19, "19 x 19", "Grand goban"]], def: 9 },
  { key: "komi", label: "Komi", icon: "⚖️",
    values: [[6.5, "6,5", "Classique"], [7.5, "7,5", "Blancs aidés"], [0, "0", "Sans bonus"]], def: 6.5 },
  { key: "ko", label: "Ko", icon: "🔁",
    values: [["simple", "Ko simple", "Reprise interdite"], ["super", "Superko", "Aucune répétition"]], def: "simple" },
  { key: "dead", label: "Décompte", icon: "🧮",
    values: [["auto", "Automatique", "Estimé par l'appli"], ["mark", "À la main", "Chacun valide"]], def: "auto" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⚫", desc: "Goban 9 x 9, komi 6,5, décompte automatique.", set: { size: 9, komi: 6.5, ko: "simple", dead: "auto" } },
  { id: "moyen", name: "Goban 13", emoji: "🔲", desc: "Plus de place pour bâtir des territoires.", set: { size: 13, komi: 6.5, ko: "simple", dead: "auto" } },
  { id: "tournoi", name: "Tournoi", emoji: "🏯", desc: "Grand goban 19 x 19, komi 7,5, superko, pierres mortes à la main.", set: { size: 19, komi: 7.5, ko: "super", dead: "mark" } },
  { id: "amis", name: "Entre amis", emoji: "🤝", desc: "9 x 9 sans komi : chacun marque les pierres mortes.", set: { size: 9, komi: 0, ko: "simple", dead: "mark" } },
];

const pick = (key, v) => {
  const o = options.find((x) => x.key === key);
  return o.values.some((x) => x[0] === v) ? v : o.def;
};

// ---------- géométrie
const NBC = {};
export function nbrs(n) {
  if (NBC[n]) return NBC[n];
  const out = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, l = [];
    if (r > 0) l.push(i - n);
    if (r < n - 1) l.push(i + n);
    if (c > 0) l.push(i - 1);
    if (c < n - 1) l.push(i + 1);
    out.push(l);
  }
  return (NBC[n] = out);
}
const DGC = {};
function diags(n) {
  if (DGC[n]) return DGC[n];
  const out = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n, l = [];
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < n && cc >= 0 && cc < n) l.push(rr * n + cc);
    }
    out.push(l);
  }
  return (DGC[n] = out);
}

// hachage de position (superko) : deux tables de 26 bits
const ZT = [];
(function () {
  const a = mkRng(20240611), b = mkRng(97531);
  for (let i = 0; i < 361 * 2; i++) ZT.push([a.int(67108864), b.int(67108864)]);
})();
export function hashOf(board) {
  let x = 0, y = 0;
  for (let i = 0; i < board.length; i++) if (board[i]) { const z = ZT[i * 2 + board[i] - 1]; x ^= z[0]; y ^= z[1]; }
  return x * 67108864 + y;
}

// ---------- plateau rapide (règles, robots, simulations)
class Bd {
  constructor(n, cells) {
    this.n = n; this.N = n * n;
    this.b = Int8Array.from(cells);
    this.nb = nbrs(n);
    this.mk = new Int32Array(this.N); this.lm = new Int32Array(this.N); this.g = 1;
    this.st = new Int16Array(this.N);
    this.cap = new Int16Array(this.N); this.capN = 0;
    this.ko = -1;
  }
  copyFrom(o) { this.b.set(o.b); this.ko = o.ko; }
  // le groupe de i a-t-il une liberté (autre que `skip`) ?
  hasLib(i) {
    const b = this.b, c = b[i], mk = this.mk, st = this.st, g = ++this.g;
    let sp = 0; st[sp++] = i; mk[i] = g;
    while (sp) {
      const p = st[--sp];
      for (const q of this.nb[p]) {
        const v = b[q];
        if (!v) return true;
        if (v === c && mk[q] !== g) { mk[q] = g; st[sp++] = q; }
      }
    }
    return false;
  }
  // libertés (jusqu'à max) et taille du groupe de i
  info(i, max = 99) {
    const b = this.b, c = b[i], mk = this.mk, lm = this.lm, st = this.st, g = ++this.g;
    let sp = 0, libs = 0, size = 0, lib1 = -1;
    st[sp++] = i; mk[i] = g;
    while (sp) {
      const p = st[--sp]; size++;
      for (const q of this.nb[p]) {
        const v = b[q];
        if (!v) { if (lm[q] !== g) { lm[q] = g; libs++; lib1 = q; } }
        else if (v === c && mk[q] !== g) { mk[q] = g; st[sp++] = q; }
      }
      if (libs >= max) break;
    }
    return { libs, size, lib1 };
  }
  // pierres du groupe de i
  stones(i) {
    const b = this.b, c = b[i], mk = this.mk, st = this.st, g = ++this.g, out = [i];
    let sp = 0; st[sp++] = i; mk[i] = g;
    while (sp) {
      const p = st[--sp];
      for (const q of this.nb[p]) if (b[q] === c && mk[q] !== g) { mk[q] = g; st[sp++] = q; out.push(q); }
    }
    return out;
  }
  remove(i) {
    const b = this.b, c = b[i], st = this.st;
    let sp = 0; st[sp++] = i; b[i] = 0; this.cap[this.capN++] = i;
    while (sp) {
      const p = st[--sp];
      for (const q of this.nb[p]) if (b[q] === c) { b[q] = 0; this.cap[this.capN++] = q; st[sp++] = q; }
    }
  }
  // joue c en i : nombre de prises, ou -1 si illégal (occupé, ko, suicide)
  play(i, c) {
    const b = this.b;
    if (b[i] || i === this.ko) return -1;
    b[i] = c;
    this.capN = 0;
    const o = 3 - c;
    for (const q of this.nb[i]) if (b[q] === o && !this.hasLib(q)) this.remove(q);
    if (!this.capN && !this.hasLib(i)) { b[i] = 0; return -1; }
    this.ko = -1;
    if (this.capN === 1) {
      let alone = true, libs = 0;
      for (const q of this.nb[i]) { if (b[q] === c) alone = false; else if (!b[q]) libs++; }
      if (alone && libs === 1) this.ko = this.cap[0];
    }
    return this.capN;
  }
  // œil simple de c : voisins tous de couleur c, pas un faux œil
  isEye(i, c) {
    const b = this.b;
    if (b[i]) return false;
    for (const q of this.nb[i]) if (b[q] !== c) return false;
    const d = diags(this.n)[i];
    let bad = 0;
    for (const q of d) if (b[q] === 3 - c) bad++;
    return d.length < 4 ? bad === 0 : bad < 2;
  }
}

// ---------- décompte par aire
export function areaMap(board, n, dead = []) {
  const b = board.slice();
  for (const i of dead) b[i] = 0;
  const nb = nbrs(n), terr = Array(n * n).fill(0), seen = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) {
    if (b[i] || seen[i]) continue;
    const reg = [i]; seen[i] = 1;
    let touch = 0;
    for (let k = 0; k < reg.length; k++) {
      for (const q of nb[reg[k]]) {
        if (b[q]) touch |= b[q];
        else if (!seen[q]) { seen[q] = 1; reg.push(q); }
      }
    }
    if (touch === 1 || touch === 2) for (const p of reg) terr[p] = touch;
  }
  let bs = 0, ws = 0, bt = 0, wt = 0;
  for (let i = 0; i < n * n; i++) {
    if (b[i] === 1) bs++; else if (b[i] === 2) ws++;
    else if (terr[i] === 1) bt++; else if (terr[i] === 2) wt++;
  }
  return { terr, b: bs + bt, w: ws + wt, bs, ws, bt, wt };
}

// ---------- simulations : propriété estimée de chaque intersection (+1 noir, -1 blanc)
function playout(bd, c, r, emp, cnt) {
  const N = bd.N;
  let passes = 0, moves = 0;
  const maxMoves = N * 3;
  while (passes < 2 && moves < maxMoves) {
    let k = cnt, played = false;
    while (k > 0) {
      const idx = Math.floor(r.next() * k);
      const p = emp[idx];
      if (!bd.isEye(p, c) && bd.play(p, c) >= 0) {
        emp[idx] = emp[cnt - 1]; cnt--;
        for (let j = 0; j < bd.capN; j++) emp[cnt++] = bd.cap[j];
        played = true;
        break;
      }
      k--; const t = emp[idx]; emp[idx] = emp[k]; emp[k] = t;
    }
    if (played) passes = 0; else { passes++; bd.ko = -1; }
    c = 3 - c; moves++;
  }
}

export function ownership(board, n, toPlay, ko, count, r) {
  const N = n * n, own = new Float32Array(N);
  const base = new Bd(n, board); base.ko = ko;
  const bd = new Bd(n, board);
  const emp = new Int16Array(N * 2);
  let empN = 0;
  for (let i = 0; i < N; i++) if (!board[i]) emp[empN++] = i;
  const tmp = new Int16Array(N * 2);
  for (let k = 0; k < count; k++) {
    bd.copyFrom(base);
    tmp.set(emp.subarray(0, empN));
    playout(bd, toPlay, r, tmp, empN);
    const b = bd.b;
    for (let i = 0; i < N; i++) {
      let v = b[i];
      if (!v) {
        let t = 0;
        for (const q of bd.nb[i]) t |= b[q];
        v = t === 1 || t === 2 ? t : 0;
      }
      if (v === 1) own[i] += 1; else if (v === 2) own[i] -= 1;
    }
  }
  for (let i = 0; i < N; i++) own[i] /= count;
  return own;
}

const PLAYOUTS = { 9: 64, 13: 40, 19: 24 };
// pierres mortes estimées : groupes dont l'emplacement revient surtout à l'adversaire
export function estimateDead(board, n, toPlay, r, count = PLAYOUTS[n] || 24) {
  const own = ownership(board, n, toPlay, -1, count, r);
  const bd = new Bd(n, board), seen = new Uint8Array(n * n), dead = [];
  for (let i = 0; i < n * n; i++) {
    if (!board[i] || seen[i]) continue;
    const g = bd.stones(i);
    let m = 0;
    for (const p of g) { seen[p] = 1; m += own[p]; }
    m /= g.length;
    if (board[i] === 1 ? m < -0.3 : m > 0.3) dead.push(...g);
  }
  return dead.sort((a, b) => a - b);
}

// ---------- partie
export const colorOf = (s, id) => s.order.indexOf(id) + 1;
export const idOfColor = (s, c) => s.order[c - 1];

export function setup(players, settings, rng) {
  const order = rng.shuffle(players.slice(0, 2).map((p) => p.id));
  const n = pick("size", settings.size);
  const lv = [1, 2, 3].includes(settings.level) ? settings.level : 2;
  const s = {
    order, extra: players.slice(2).map((p) => p.id), n,
    komi: pick("komi", settings.komi), ko: pick("ko", settings.ko), dead: pick("dead", settings.dead), level: lv,
    board: Array(n * n).fill(0), side: 0, plies: 0, passes: 0, last: -1, koPt: -1, caps: [0, 0], lastCap: [],
    phase: "play", marks: [], est: [], ok: [false, false], final: null,
  };
  if (s.ko === "super") s.hist = [hashOf(s.board)];
  return s;
}

export function toAct(s) {
  if (s.phase === "play") return [s.order[s.side]];
  if (s.phase === "mark") return s.order.filter((id, k) => !s.ok[k]);
  return [];
}

// raison pour laquelle c ne peut pas jouer en i (null si légal)
export function whyIllegal(s, i) {
  if (!Number.isInteger(i) || i < 0 || i >= s.n * s.n) return "Intersection invalide";
  if (s.board[i]) return "Intersection déjà occupée";
  if (i === s.koPt) return "Ko : tu ne peux pas reprendre tout de suite, joue ailleurs d'abord";
  const bd = new Bd(s.n, s.board);
  const c = s.side + 1;
  if (bd.play(i, c) < 0) return "Suicide interdit : ta pierre n'aurait aucune liberté";
  if (s.hist && s.hist.includes(hashOf(bd.b))) return "Superko : cette position a déjà eu lieu";
  return null;
}

function endPlay(s, seed) {
  const r = mkRng(seed || 1);
  const est = estimateDead(s.board, s.n, s.side + 1, r);
  s.est = est;
  s.marks = est.slice();
  if (s.dead === "mark") { s.phase = "mark"; s.ok = [false, false]; }
  else finish(s);
}

function finish(s, resign) {
  const a = areaMap(s.board, s.n, resign ? [] : s.marks);
  const b = a.b, w = a.w + s.komi;
  let winner = b > w ? 1 : w > b ? 2 : 0;
  if (resign) winner = 3 - resign;
  s.final = { b, w, bs: a.bs, ws: a.ws, bt: a.bt, wt: a.wt, winner, resign: resign || 0 };
  s.phase = "done";
}

export function reduce(s, pid, a) {
  if (!toAct(s).includes(pid)) fail("Ce n'est pas ton tour");
  const k = s.order.indexOf(pid);
  if (s.phase === "mark") {
    if (a.type === "mark") {
      const i = a.i;
      if (!Number.isInteger(i) || i < 0 || i >= s.n * s.n || !s.board[i]) fail("Touche une pierre");
      const g = new Bd(s.n, s.board).stones(i);
      const set = new Set(s.marks);
      const isDead = set.has(i);
      for (const p of g) { if (isDead) set.delete(p); else set.add(p); }
      s.marks = [...set].sort((x, y) => x - y);
      s.ok = [false, false];
      return s;
    }
    if (a.type === "reset") { s.marks = s.est.slice(); s.ok = [false, false]; return s; }
    if (a.type === "ok") {
      s.ok[k] = true;
      if (s.ok[0] && s.ok[1]) finish(s);
      return s;
    }
    if (a.type === "resume") {
      s.phase = "play"; s.passes = 0; s.marks = []; s.ok = [false, false];
      s.side = 1 - k;
      return s;
    }
    fail("Action inconnue");
  }
  if (a.type === "resign") { s.lastCap = []; finish(s, k + 1); return s; }
  if (a.type === "pass") {
    s.passes++; s.plies++; s.last = -2; s.koPt = -1; s.lastCap = [];
    s.side = 1 - s.side;
    if (s.passes >= 2) endPlay(s, a.seed);
    return s;
  }
  if (a.type !== "play") fail("Action inconnue");
  const why = whyIllegal(s, a.i);
  if (why) fail(why);
  const bd = new Bd(s.n, s.board);
  const c = s.side + 1;
  const nc = bd.play(a.i, c);
  s.board = Array.from(bd.b);
  s.koPt = s.ko === "super" ? -1 : bd.ko;
  if (s.hist) s.hist.push(hashOf(s.board));
  s.caps[s.side] += nc;
  s.lastCap = Array.from(bd.cap.subarray(0, bd.capN));
  s.last = a.i; s.plies++; s.passes = 0;
  s.side = 1 - s.side;
  if (s.plies >= s.n * s.n * 3) endPlay(s, a.seed);
  return s;
}

export function result(s) {
  if (s.phase !== "done") return null;
  const f = s.final;
  let rk = rankByScore([{ id: s.order[0], score: f.b }, { id: s.order[1], score: f.w }]);
  if (f.resign) rk = rk.map((e) => ({ ...e, rank: s.order.indexOf(e.id) + 1 === f.winner ? 1 : 2 })).sort((x, y) => x.rank - y.rank);
  return { ranking: rk.concat((s.extra || []).map((id) => ({ id, rank: 3, score: 0 }))) };
}

// ---------- robot : simulations rapides pour sentir le territoire + tactique (prises, atari, connexions)
const BUDGET = [0, 2500, 7000, 16000]; // coups simulés par réflexion

export function bot(s, pid, r) {
  const k = s.order.indexOf(pid);
  if (s.phase === "mark") {
    const mine = (d) => { const a = areaMap(s.board, s.n, d); return k === 0 ? a.b - a.w : a.w - a.b; };
    if (mine(s.marks) >= mine(s.est)) return { type: "ok" };
    return { type: "reset" };
  }
  if (s.phase !== "play") return null;
  const n = s.n, N = n * n, c = s.side + 1, o = 3 - c, lv = s.level || 2;
  const sg = c === 1 ? 1 : -1;
  let empties = 0, stones = 0;
  for (let i = 0; i < N; i++) if (!s.board[i]) empties++; else stones++;
  const count = Math.max(lv === 1 ? 4 : 8, Math.min(80, Math.floor(BUDGET[lv] / (empties * 1.6 + 10))));
  const own = ownership(s.board, n, c, s.koPt, count, r);
  const base = new Bd(n, s.board);
  const bd = new Bd(n, s.board);
  const nb = bd.nb;
  // groupes en atari avant le coup
  const before = new Map();
  const ginfo = (i) => { let x = before.get(i); if (!x) { x = base.info(i); for (const p of base.stones(i)) before.set(p, x); } return x; };
  const opening = stones < N / 10;
  let best = -Infinity, bestI = -1;
  for (let i = 0; i < N; i++) {
    if (s.board[i] || i === s.koPt) continue;
    const mineHere = own[i] * sg;
    let savesAtari = false;
    for (const q of nb[i]) if (s.board[q] === c && ginfo(q).libs === 1) savesAtari = true;
    if (base.isEye(i, c) && !savesAtari) continue;
    bd.copyFrom(base); bd.ko = s.koPt;
    const caps = bd.play(i, c);
    if (caps < 0) continue;
    if (s.hist && s.hist.includes(hashOf(bd.b))) continue;
    let v = 0;
    // valeur positionnelle : intersection disputée
    let u = 1 - Math.abs(own[i]);
    for (const q of nb[i]) u += 0.5 * (1 - Math.abs(own[q]));
    v += u;
    // prises
    if (caps) {
      let w = 0;
      for (let j = 0; j < bd.capN; j++) w += 1 + 2 * (1 - Math.max(0, -own[bd.cap[j]] * sg) * 0.8);
      v += w + 1;
    }
    const me = bd.info(i);
    if (me.libs === 1) v -= caps ? 1 : me.size * 3 + 2;
    else if (me.libs === 2 && me.size >= 3 && !caps) v -= 0.6;
    // sauvetage
    const seenG = new Set();
    let ownGroups = 0, oppGroups = 0;
    for (const q of nb[i]) {
      if (s.board[q] === c) {
        const gi = ginfo(q);
        if (seenG.has(gi)) continue;
        seenG.add(gi); ownGroups++;
        if (gi.libs === 1 && me.libs >= 2) v += gi.size * (me.libs >= 3 ? 3 : 1.6) + 1;
        if (gi.libs === 2 && me.libs >= 3) v += 0.4 * gi.size;
      } else if (s.board[q] === o && bd.b[q] === o) {
        const gi = ginfo(q);
        if (seenG.has(gi)) continue;
        seenG.add(gi); oppGroups++;
        const now = bd.info(q, 3);
        if (now.libs === 1 && me.libs >= 2) {
          const alive = Math.max(0, own[q] * -sg); // déjà condamné ?
          v += gi.size * 1.2 * (1 - alive * 0.8) + 0.5;
        }
      }
    }
    if (ownGroups >= 2) v += 1;
    if (oppGroups >= 2) v += 0.7;
    // invasion sans espoir
    if (mineHere < -0.7 && me.libs <= 2 && !caps) v -= 1.5;
    if (opening) {
      const rr = Math.floor(i / n), cc = i % n;
      const line = Math.min(rr, cc, n - 1 - rr, n - 1 - cc);
      const good = n <= 9 ? [2, 3, 4] : [2, 3];
      if (line === 0) v -= 2; else if (line === 1) v -= 0.8; else if (good.includes(line)) v += 1.2;
      if (n <= 9 && stones === 0 && i === Math.floor(N / 2)) v += 1;
    }
    v += r.next() * [0, 2.2, 0.6, 0.15][lv];
    if (v > best) { best = v; bestI = i; }
  }
  // fin de partie : plus rien d'utile, ou l'adversaire a passé et on mène
  if (bestI < 0) return { type: "pass" };
  let lead = 0;
  for (let i = 0; i < N; i++) lead += own[i];
  lead = lead * sg - (c === 1 ? s.komi : -s.komi);
  if (best < 0.75) return { type: "pass" };
  if (s.passes > 0 && lead > 3 && best < 2) return { type: "pass" };
  return { type: "play", i: bestI };
}

export function auto(s, pid, r) {
  if (s.phase === "mark") return { type: "ok" };
  const lv = s.level; s.level = 1;
  const a = bot(s, pid, r);
  s.level = lv;
  return a;
}

export function botDelay(s, pid, rng) {
  if (s.phase === "mark") return 900;
  return 500 + rng.int(500);
}
