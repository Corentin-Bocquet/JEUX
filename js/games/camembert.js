// Quiz camembert : plateau circulaire de 18 cases et 6 thèmes. À ton tour, lance le dé,
// avance dans le sens de ton choix et réponds à une question du thème de la case.
// Les grandes cases donnent une part du camembert ; toutes les parts + la question finale = victoire.
import { fail, rng as mkRng, rankByScore } from "../engine.js";
import { CATS, drawQ, botPick, thinkMs, optOf, levelOf } from "./lib/quiz_q.js";

export const meta = {
  id: "camembert", name: "Quiz camembert", cat: "Quiz", min: 2, max: 6, turnTime: 30,
  color: "#0D9488", desc: "Lance le dé, réponds juste et remplis ton camembert de 6 parts.",
  rules: [
    "À ton tour, lance le dé puis choisis où aller : dans un sens ou dans l'autre du plateau.",
    "Réponds à la question du thème de la case. Bonne réponse : tu rejoues. Mauvaise : la main passe.",
    "Les grandes cases (une par thème) font gagner la part de leur couleur si tu réponds juste.",
    "Avec toutes tes parts, ton adversaire suivant choisit le thème de la question finale : trouve-la et tu gagnes !",
    "Si le nombre de tours est atteint, le joueur qui a le plus de parts gagne (puis le plus de bonnes réponses).",
  ],
};

export const options = [
  { key: "parts", label: "Parts", icon: "🧀", values: [[6, "6", "Camembert complet"], [4, "4"], [3, "3", "Partie courte"]], def: 6 },
  { key: "diff", label: "Difficulté", icon: "📈", values: [["mix", "Mélange", "Du facile au dur"], ["facile", "Facile", "Pour tous"], ["expert", "Expert", "Questions dures"]], def: "mix" },
  { key: "final", label: "Finale", icon: "🎯", values: [[true, "Oui", "Question finale"], [false, "Non", "Sans finale"]], def: true },
  { key: "tours", label: "Tours max", icon: "⏳", values: [[30, "30", "Standard"], [15, "15", "Express"], [50, "50", "Longue"]], def: 30 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🧀", desc: "6 parts à gagner puis la question finale.", set: { parts: 6, diff: "mix", final: true, tours: 30 } },
  { id: "courte", name: "Partie courte", emoji: "⏱️", desc: "3 parts suffisent, 15 tours maximum.", set: { parts: 3, diff: "mix", final: true, tours: 15 } },
  { id: "famille", name: "En famille", emoji: "👨‍👩‍👧", desc: "4 parts, questions faciles, sans finale.", set: { parts: 4, diff: "facile", final: false, tours: 30 } },
  { id: "expert", name: "Expert", emoji: "🎓", desc: "6 parts, que des questions dures.", set: { parts: 6, diff: "expert", final: true, tours: 50 } },
];
const opt = (s, k) => optOf(options, s, k);

// ---- plateau : 18 cases, une grande case par thème toutes les 3 cases
export const N = 18;
export const CAT_IDS = CATS.map((c) => c.id);
export function square(i) {
  i = ((i % N) + N) % N;
  const j = Math.floor(i / 3), m = i % 3;
  if (m === 0) return { i, cat: CAT_IDS[j], big: true };
  return { i, cat: CAT_IDS[(j + (m === 1 ? 2 : 4)) % 6], big: false };
}
export const BOARD = Array.from({ length: N }, (_, i) => square(i));

// cases atteignables avec le dé, dans les deux sens
export function dests(pos, d) {
  const a = (pos + d) % N, b = (pos - d + N) % N;
  return a === b ? [a] : [a, b];
}

const DIFFS = {
  mix: { big: [2, 3], small: [1, 2], fin: [3] },
  facile: { big: [1, 2], small: [1], fin: [2] },
  expert: { big: [3], small: [2, 3], fin: [3] },
};

export function setup(players, settings, r) {
  const ids = players.map((p) => p.id);
  const s = {
    ids, need: opt(settings, "parts"), diff: opt(settings, "diff"), final: opt(settings, "final"), maxTurns: opt(settings, "tours") * ids.length,
    level: levelOf(settings), cur: 0, turns: 0, phase: "roll", die: 0, rolls: 0, opts: [],
    pos: {}, parts: {}, good: {}, q: null, qAt: 0, qBig: false, fin: false, picker: null, used: [], last: null, winner: null, done: false,
  };
  // chacun part d'une case différente, à égale distance des grandes cases
  ids.forEach((id, k) => { s.pos[id] = (1 + 3 * k) % N; s.parts[id] = []; s.good[id] = 0; });
  s.cur = r.int(ids.length);
  startTurn(s);
  return s;
}

export const curId = (s) => s.ids[s.cur];
export const hasAll = (s, id) => s.parts[id].length >= s.need;
const nextIdx = (s, k = 1) => (s.cur + k) % s.ids.length;

function startTurn(s) {
  const id = curId(s);
  if (s.final && hasAll(s, id)) { s.phase = "pick"; s.picker = s.ids[nextIdx(s)]; }
  else { s.phase = "roll"; s.picker = null; }
}

function endTurn(s) {
  s.turns++;
  if (s.turns >= s.maxTurns) { s.done = true; s.phase = "end"; return; }
  s.cur = nextIdx(s);
  startTurn(s);
}

function ask(s, cat, ds, seed, now) {
  const r = mkRng(seed);
  s.q = drawQ(r, { cat, ds, used: s.used });
  s.used.push(s.q.id);
  if (s.used.length > 300) s.used = s.used.slice(-300);
  s.qAt = now;
  s.phase = "q";
}

export function toAct(s) {
  if (s.done) return [];
  if (s.phase === "pick") return [s.picker];
  return [curId(s)];
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  if (!s.ids.includes(pid)) fail("Tu ne joues pas dans cette partie");
  if (!toAct(s).includes(pid)) fail(s.phase === "pick" ? "C'est l'adversaire qui choisit le thème" : "Ce n'est pas ton tour");
  const t = a && a.type;
  const now = a.now || 0;
  if (s.phase === "roll") {
    if (t !== "roll") fail("Lance le dé");
    s.die = 1 + mkRng(a.seed || 1).int(6);
    s.rolls++;
    s.opts = dests(s.pos[pid], s.die);
    s.phase = "move";
    s.last = null;
    return s;
  }
  if (s.phase === "move") {
    if (t !== "move") fail("Choisis une case");
    const to = Number(a.to);
    if (!s.opts.includes(to)) fail("Cette case n'est pas à la bonne distance");
    s.pos[pid] = to;
    const sq = square(to);
    s.qBig = sq.big;
    s.fin = false;
    ask(s, sq.cat, sq.big ? DIFFS[s.diff].big : DIFFS[s.diff].small, a.seed || 1, now);
    return s;
  }
  if (s.phase === "pick") {
    if (t !== "pick") fail("Choisis un thème");
    if (!CAT_IDS.includes(a.cat)) fail("Thème inconnu");
    s.fin = true;
    s.qBig = false;
    ask(s, a.cat, DIFFS[s.diff].fin, a.seed || 1, now);
    s.pickedBy = pid;
    return s;
  }
  // question
  if (t !== "answer") fail("Réponds à la question");
  const none = a.c == null || a.c === -1;
  const c = none ? -1 : Number(a.c);
  if (!none && ![0, 1, 2, 3].includes(c)) fail("Réponse inconnue");
  const q = s.q, ok = c === q.k;
  let gain = null;
  if (ok) {
    s.good[pid]++;
    if (s.qBig && !s.parts[pid].includes(q.cat) && !hasAll(s, pid)) { s.parts[pid].push(q.cat); gain = q.cat; }
  }
  s.last = { pid, q, c, ok: ok ? 1 : 0, gain, fin: s.fin ? 1 : 0, big: s.qBig ? 1 : 0 };
  s.q = null;
  if (ok && (s.fin || (!s.final && hasAll(s, pid)))) { s.winner = pid; s.done = true; s.phase = "end"; return s; }
  if (ok) {
    // bonne réponse : on rejoue (ou finale si toutes les parts sont là)
    if (s.rolls >= s.maxTurns * 4) { s.done = true; s.phase = "end"; return s; }
    startTurn(s);
    return s;
  }
  endTurn(s);
  return s;
}

export function finalScore(s, id) {
  return (s.winner === id ? 100000 : 0) + s.parts[id].length * 1000 + s.good[id];
}
export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: finalScore(s, id) }))) };
}

// ---- robots
export function bot(s, pid, r) {
  if (!toAct(s).includes(pid)) return null;
  if (s.phase === "roll") return { type: "roll" };
  if (s.phase === "move") return { type: "move", to: bestMove(s, pid, r) };
  if (s.phase === "pick") return { type: "pick", cat: r.pick(CAT_IDS) };
  return { type: "answer", c: botPick(s.q, s.level, r) };
}
export function bestMove(s, pid, r) {
  const want = (to) => { const sq = square(to); return sq.big && !s.parts[pid].includes(sq.cat) && !hasAll(s, pid); };
  const good = s.opts.filter(want);
  return good.length ? good[0] : r.pick(s.opts);
}
export function auto(s, pid, r) {
  if (s.phase === "q") return { type: "answer", c: -1 };
  return bot(s, pid, r);
}
export function botDelay(s, pid, r) {
  if (s.phase === "q") return 1200 + thinkMs(s.level, s.q.d, r) * 0.8;
  if (s.phase === "roll") return (s.last ? 2600 : 900) + r.int(600);
  if (s.phase === "pick") return 2200 + r.int(1200);
  return 1100 + r.int(700);
}
