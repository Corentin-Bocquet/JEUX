// Quiz culture générale : tout le monde répond en même temps à la même question.
// Déroulé « flash » : question, chacun répond une fois, révélation automatique, question suivante.
import { fail } from "../engine.js";
import { qStart, question, flashToAct, flashResult, START_MS } from "./lib/flash.js";
import { CATS, QUESTIONS, makeQ, botPick, thinkMs, optOf, levelOf } from "./lib/quiz_q.js";

export const meta = {
  id: "quiz", name: "Quiz culture générale", cat: "Quiz", min: 1, max: 8, turnTime: 25, race: true,
  color: "#7C3AED", desc: "Même question pour tous : réponds juste et vite.",
  rules: [
    "Tout le monde reçoit la même question en même temps, avec 4 réponses possibles : touche la bonne.",
    "Bonne réponse : 100 points, plus jusqu'à 100 points de bonus si tu réponds vite. Mauvaise réponse : 0.",
    "Série : chaque bonne réponse d'affilée rapporte 20 points de plus à la suivante (jusqu'à +100).",
    "Après chaque question, on dévoile la bonne réponse et ce que chacun a choisi.",
    "Options : nombre de questions, catégorie, difficulté et bonus de rapidité. Le meilleur total gagne.",
  ],
};

const CAT_LABEL = { geo: "Géographie", div: "Ciné-musique", his: "Histoire", art: "Arts", sci: "Sciences", spo: "Sport" };
export const options = [
  { key: "count", label: "Questions", icon: "❓", values: [[10, "10", "Standard"], [15, "15"], [20, "20", "Marathon"]], def: 10 },
  { key: "cat", label: "Catégorie", icon: "🗂️", values: [["all", "Tout", "Les 6 thèmes"], ...CATS.map((c) => [c.id, CAT_LABEL[c.id], c.name.length <= 18 ? c.name : "Arts, littérature"])], def: "all" },
  { key: "diff", label: "Difficulté", icon: "📈", values: [["mix", "Mélange", "Du facile au dur"], ["facile", "Facile", "Pour tous"], ["expert", "Expert", "Questions dures"]], def: "mix" },
  { key: "speed", label: "Rapidité", icon: "⚡", values: [[true, "Bonus", "Vite = plus"], [false, "Aucun", "Seul le juste"]], def: true },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🧠", desc: "10 questions de tous les thèmes, bonus de rapidité.", set: { count: 10, cat: "all", diff: "mix", speed: true } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "20 questions pour départager les vrais cracks.", set: { count: 20, cat: "all", diff: "mix", speed: true } },
  { id: "tranquille", name: "Tranquille", emoji: "🍵", desc: "Questions faciles, pas de course contre la montre.", set: { count: 10, cat: "all", diff: "facile", speed: false } },
  { id: "expert", name: "Expert", emoji: "🎓", desc: "15 questions difficiles, rapidité récompensée.", set: { count: 15, cat: "all", diff: "expert", speed: true } },
];
export const opt = (settings, key) => optOf(options, settings, key);

export const BASE = 100, MAX_SPEED = 100, WIN_MS = 15000, REVEAL_MS = 6000;
export const STREAK_STEP = 20, STREAK_MAX = 100;

// difficultés visées pour chaque question (de plus en plus dur)
export function diffPlan(n, diff) {
  return Array.from({ length: n }, (_, i) => {
    const f = i / n;
    if (diff === "facile") return f < 0.6 ? [1] : [1, 2];
    if (diff === "expert") return f < 0.4 ? [2, 3] : [3];
    return f < 0.35 ? [1] : f < 0.75 ? [2] : [3];
  });
}

export function setup(players, settings, r) {
  const n = opt(settings, "count"), cat = opt(settings, "cat"), diff = opt(settings, "diff");
  const used = new Set(), qs = [];
  for (const ds of diffPlan(n, diff)) {
    const ok = (q) => (cat === "all" || q.cat === cat) && !used.has(q.id);
    // en « tout », on évite d'enchaîner deux fois le même thème
    const prev = qs.length ? qs[qs.length - 1].cat : null;
    let pool = QUESTIONS.filter((q) => ok(q) && ds.includes(q.d) && (cat !== "all" || q.cat !== prev));
    if (!pool.length) pool = QUESTIONS.filter((q) => ok(q) && ds.includes(q.d));
    if (!pool.length) pool = QUESTIONS.filter(ok);
    const src = r.pick(pool);
    used.add(src.id);
    qs.push(makeQ(src, r));
  }
  const s = {
    ids: players.map((p) => p.id), qs, qi: 0, qAt: null, ans: {}, last: null, done: false,
    scores: {}, good: {}, alive: {}, out: {}, streak: {}, best: {},
    cat, diff, sudden: false, speed: opt(settings, "speed"), reveal: REVEAL_MS, win: WIN_MS, level: levelOf(settings),
  };
  for (const id of s.ids) { s.scores[id] = 0; s.good[id] = 0; s.alive[id] = true; s.streak[id] = 0; s.best[id] = 0; }
  return s;
}

export const curQ = question;
export const toAct = flashToAct;

// points d'une bonne réponse donnée après ms millisecondes, avec la série en cours
export function points(s, ms, streakBefore) {
  const speed = s.speed ? Math.round(MAX_SPEED * Math.max(0, Math.min(1, 1 - ms / s.win))) : 0;
  return BASE + speed + Math.min(STREAK_MAX, STREAK_STEP * (streakBefore || 0));
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  if (!s.ids.includes(pid)) fail("Tu ne joues pas dans cette partie");
  if (pid in s.ans) fail("Tu as déjà répondu, attends les autres");
  if (!a || a.type !== "answer") fail("Action inconnue");
  const none = a.v == null || a.v === -1;
  const v = none ? null : Number(a.v);
  if (!none && ![0, 1, 2, 3].includes(v)) fail("Réponse inconnue");
  const q = question(s);
  const ok = !none && v === q.k;
  const ms = Math.max(0, Math.round((a.now || 0) - qStart(s)));
  s.ans[pid] = { v, ok: ok ? 1 : 0, p: ok ? points(s, ms, s.streak[pid]) : 0, ms };
  if (!toAct(s).length) close(s, a.now || 0);
  return s;
}

function close(s, now) {
  for (const id of s.ids) {
    const r = s.ans[id];
    if (!r) continue;
    s.scores[id] += r.p;
    s.good[id] += r.ok;
    s.streak[id] = r.ok ? s.streak[id] + 1 : 0;
    s.best[id] = Math.max(s.best[id], s.streak[id]);
  }
  s.last = { qi: s.qi, q: s.qs[s.qi], ans: s.ans, elim: [] };
  s.ans = {};
  s.qi++;
  s.qAt = now + s.reveal;
  if (s.qi >= s.qs.length) s.done = true;
}

export const result = flashResult;

export function bot(s, pid, r) {
  if (!toAct(s).includes(pid)) return null;
  return { type: "answer", v: botPick(question(s), s.level, r) };
}
export function auto() { return { type: "answer", v: null }; }
export function botDelay(s, pid, r) {
  // la question s'affiche après le compte à rebours (début) ou la révélation (ensuite)
  const wait = s.qi === 0 && s.qAt == null ? START_MS : s.reveal;
  return wait + Math.min(thinkMs(s.level, question(s).d, r), s.win + 2000);
}
