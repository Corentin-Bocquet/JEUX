// Le Million : 15 questions de difficulté croissante, des gains qui grimpent, des paliers,
// trois jokers et le droit de s'arrêter. À plusieurs, c'est une course : mêmes questions pour
// tous, chacun avance à son rythme, le plus gros gain gagne.
import { fail, rng as mkRng, rankByScore } from "../engine.js";
import { QUESTIONS, makeQ, pRight, thinkMs, optOf, levelOf } from "./lib/quiz_q.js";

export const meta = {
  id: "million", name: "Le Million", cat: "Quiz", min: 1, max: 8, turnTime: 60, race: true,
  color: "#CA8A04", desc: "15 questions, 3 jokers, un million au bout : jusqu'où iras-tu ?",
  rules: [
    "15 questions de plus en plus dures, 4 réponses possibles. Chaque bonne réponse fait grimper ton gain jusqu'à 1 000 000 €.",
    "Touche une réponse puis valide-la : c'est ta réponse finale. Une erreur et tu redescends au dernier palier atteint.",
    "Paliers classiques : 1 500 € (question 5) et 48 000 € (question 10), ils te restent acquis.",
    "Jokers : 50/50 enlève deux mauvaises réponses, le public vote, l'ami te donne son avis (il peut se tromper !).",
    "Tu peux t'arrêter à tout moment et repartir avec ton gain. À plusieurs, mêmes questions pour tous : le plus gros gain gagne.",
  ],
};

export const options = [
  { key: "jokers", label: "Jokers", icon: "🃏", values: [[3, "Les 3", "50/50, public, ami"], [1, "Un seul", "Un joker au choix"], [0, "Aucun", "Sans aide"]], def: 3 },
  { key: "filet", label: "Paliers", icon: "🛟", values: [[2, "Classiques", "Questions 5 et 10"], [4, "Prudents", "Q 3, 5, 10 et 13"], [0, "Sans filet", "Erreur = 0 €"]], def: 2 },
  { key: "diff", label: "Difficulté", icon: "📈", values: [["normal", "Normale", "Monte doucement"], ["dur", "Corsée", "Dur plus tôt"]], def: "normal" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "💰", desc: "3 jokers, paliers à 1 500 € et 48 000 €.", set: { jokers: 3, filet: 2, diff: "normal" } },
  { id: "prudent", name: "Prudent", emoji: "🛟", desc: "4 paliers pour moins de sueurs froides.", set: { jokers: 3, filet: 4, diff: "normal" } },
  { id: "sansfilet", name: "Sans filet", emoji: "🔥", desc: "Une erreur et tu repars avec 0 €.", set: { jokers: 3, filet: 0, diff: "normal" } },
  { id: "expert", name: "Expert", emoji: "🎓", desc: "Un seul joker et des questions corsées.", set: { jokers: 1, filet: 2, diff: "dur" } },
];
const opt = (s, k) => optOf(options, s, k);

export const GAINS = [200, 300, 500, 800, 1500, 3000, 6000, 12000, 24000, 48000, 72000, 100000, 150000, 300000, 1000000];
export const NQ = GAINS.length;
export const PALIERS = { 2: [4, 9], 4: [2, 4, 9, 12], 0: [] };
export const JOKERS = ["fifty", "public", "ami"];

// difficulté de chaque question
export function diffOf(i, diff) {
  if (diff === "dur") return i < 3 ? 1 : i < 8 ? 2 : 3;
  return i < 5 ? 1 : i < 10 ? 2 : 3;
}

export function setup(players, settings, r) {
  const diff = opt(settings, "diff");
  const used = new Set(), qs = [];
  for (let i = 0; i < NQ; i++) {
    const d = diffOf(i, diff);
    const prev = qs.length ? qs[qs.length - 1].cat : null;
    let pool = QUESTIONS.filter((q) => q.d === d && !used.has(q.id) && q.cat !== prev);
    if (!pool.length) pool = QUESTIONS.filter((q) => q.d === d && !used.has(q.id));
    const src = r.pick(pool);
    used.add(src.id);
    qs.push(makeQ(src, r));
  }
  const s = {
    ids: players.map((p) => p.id), qs, jokers: opt(settings, "jokers"), filet: opt(settings, "filet"), diff,
    level: levelOf(settings), bseed: r.int(2 ** 31), pl: {}, done: false,
  };
  for (const id of s.ids) s.pl[id] = { i: 0, st: "play", gain: 0, used: [], cut: [], pub: null, ami: null, last: null, at: 0 };
  return s;
}

export const paliers = (s) => PALIERS[s.filet] || [];
export const won = (i) => (i > 0 ? GAINS[i - 1] : 0); // gain assuré après i bonnes réponses
// somme garantie si l'on se trompe à la question i
export function safeAt(s, i) {
  let v = 0;
  for (const p of paliers(s)) if (p < i) v = GAINS[p];
  return v;
}
export const canJoker = (s, p, j) => JOKERS.includes(j) && !p.used.includes(j) && p.used.length < s.jokers;

export function toAct(s) {
  if (s.done) return [];
  return s.ids.filter((id) => s.pl[id].st === "play");
}

function finish(s) { if (!toAct(s).length) s.done = true; }
function clearHints(p) { p.cut = []; p.pub = null; p.ami = null; }

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  const p = s.pl[pid];
  if (!p) fail("Tu ne joues pas dans cette partie");
  if (p.st !== "play") fail("Ta partie est finie, regarde les autres !");
  const q = s.qs[p.i];
  const t = a && a.type;
  const now = a.now || 0;
  if (t === "stop") {
    p.st = "stop"; p.gain = won(p.i); p.last = { i: p.i, c: -1, ok: 0, stop: 1 }; p.at = now;
    clearHints(p);
    finish(s);
    return s;
  }
  if (t === "joker") {
    if (!JOKERS.includes(a.j)) fail("Joker inconnu");
    if (p.used.includes(a.j)) fail("Joker déjà utilisé");
    if (p.used.length >= s.jokers) fail(s.jokers ? "Tu n'as plus de joker" : "Pas de joker dans cette partie");
    const r = mkRng(a.seed || 1);
    p.used.push(a.j);
    const left = [0, 1, 2, 3].filter((c) => !p.cut.includes(c));
    if (a.j === "fifty") {
      const wrong = r.shuffle(left.filter((c) => c !== q.k));
      p.cut = p.cut.concat(wrong.slice(0, Math.max(0, left.length - 2)));
    } else if (a.j === "public") p.pub = publicVote(q, left, r);
    else p.ami = friend(q, left, r);
    return s;
  }
  if (t !== "answer") fail("Action inconnue");
  const c = Number(a.c);
  if (![0, 1, 2, 3].includes(c)) fail("Réponse inconnue");
  if (p.cut.includes(c)) fail("Cette réponse a été retirée par le 50/50");
  const ok = c === q.k;
  p.last = { i: p.i, c, ok: ok ? 1 : 0 };
  p.at = now;
  clearHints(p);
  if (!ok) { p.st = "lost"; p.gain = safeAt(s, p.i); }
  else {
    p.i++;
    p.gain = won(p.i);
    if (p.i >= NQ) p.st = "won";
  }
  finish(s);
  return s;
}

// vote du public : plus la question est facile, plus la bonne réponse domine
export function publicVote(q, left, r) {
  const w = [0, 0, 0, 0];
  const strong = { 1: [55, 85], 2: [38, 66], 3: [24, 50] }[q.d] || [38, 66];
  // aux questions dures, le public se trompe parfois franchement
  const fooled = q.d === 3 ? r.next() < 0.2 : q.d === 2 ? r.next() < 0.08 : false;
  const wrong = left.filter((c) => c !== q.k);
  const lead = fooled && wrong.length ? r.pick(wrong) : q.k;
  w[lead] = strong[0] + r.int(strong[1] - strong[0] + 1);
  let rest = 100 - w[lead];
  const others = r.shuffle(left.filter((c) => c !== lead));
  others.forEach((c, n) => {
    const v = n === others.length - 1 ? rest : Math.round(rest * (0.25 + r.next() * 0.5));
    w[c] = v; rest -= v;
  });
  return w;
}

// l'ami au téléphone : une réponse et son degré de certitude (0 hésite, 1 pense, 2 sûr)
export function friend(q, left, r) {
  const p = { 1: 0.9, 2: 0.7, 3: 0.5 }[q.d] || 0.7;
  const right = r.next() < p;
  const wrong = left.filter((c) => c !== q.k);
  const c = right || !wrong.length ? q.k : r.pick(wrong);
  const conf = right ? (r.next() < 0.6 ? 2 : 1) : (r.next() < 0.6 ? 0 : 1);
  return { c, conf };
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.pl[id].gain }))) };
}

// ---- robots : savent la réponse selon leur niveau, sinon jokers, puis prudence ou pari
const hashId = (id) => [...String(id)].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7);
export function botKnows(s, pid) {
  const p = s.pl[pid], q = s.qs[p.i];
  return mkRng((s.bseed ^ hashId(pid) ^ Math.imul(p.i + 1, 2654435761)) >>> 0).next() < (q.d === 1 ? Math.min(0.97, pRight(s.level, 1) + 0.12) : pRight(s.level, q.d));
}

export function bot(s, pid, r) {
  const p = s.pl[pid];
  if (!p || p.st !== "play") return null;
  const q = s.qs[p.i];
  if (botKnows(s, pid)) return { type: "answer", c: q.k };
  const free = JOKERS.filter((j) => canJoker(s, p, j));
  const usedHere = p.cut.length > 0 || !!p.pub || !!p.ami;
  if (free.length && p.i >= 1 && (!usedHere || p.i >= 9)) {
    // on garde les jokers pour plus tard tant que c'est facile
    if (!p.cut.length && free.includes("fifty")) return { type: "joker", j: "fifty" };
    if (!p.pub && free.includes("public")) return { type: "joker", j: "public" };
    if (!p.ami && free.includes("ami")) return { type: "joker", j: "ami" };
  }
  const left = [0, 1, 2, 3].filter((c) => !p.cut.includes(c));
  let pick = r.pick(left), conf = 1 / left.length;
  if (p.ami) { pick = p.ami.c; conf = [0.45, 0.65, 0.85][p.ami.conf]; }
  if (p.pub) {
    const top = left.reduce((b, c) => (p.pub[c] > p.pub[b] ? c : b), left[0]);
    const pc = p.pub[top] / 100;
    if (!p.ami || pc > conf) { pick = top; conf = Math.max(conf, pc); }
  }
  // pari ou arrêt : espérance du pari comparée au gain sûr, plus prudent au niveau fort
  const cur = won(p.i), safe = safeAt(s, p.i), next = GAINS[p.i];
  const prudence = { 1: 0.7, 2: 0.8, 3: 0.95 }[s.level] || 1;
  if (cur > 0 && conf * next + (1 - conf) * safe < cur * prudence) return { type: "stop" };
  return { type: "answer", c: pick };
}
export function auto() { return { type: "stop" }; }
export function botDelay(s, pid, r) {
  const p = s.pl[pid];
  if (!p || p.st !== "play") return 1000;
  const q = s.qs[p.i];
  // le temps de voir la révélation de la question précédente, puis de réfléchir
  return (p.last ? 2200 : 1500) + Math.min(14000, thinkMs(s.level, q.d, r));
}
