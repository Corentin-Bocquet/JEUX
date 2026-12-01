import { fail } from "../engine.js";
import * as A from "./lib/ambiance.js";
import { JN_LIST, JN_THEMES } from "../data/jamais_phrases.js";

export const meta = {
  id: "jamais", name: "Je n'ai jamais", cat: "Soirée", min: 2, max: 8, turnTime: 30,
  color: "#EA580C", desc: "« Je n'ai jamais… » : avoue en même temps que les autres et devine combien l'ont déjà fait.",
  rules: [
    "Une phrase « Je n'ai jamais… » s'affiche pour tout le monde.",
    "Réponds en secret : « Moi si ! » si tu l'as déjà fait, « Jamais » sinon.",
    "Devine aussi combien de joueurs (toi compris) l'ont déjà fait.",
    "Révélation : on voit qui l'a fait. Nombre exact : +3 points, à un près : +1 (sauf en pari exact).",
    "Après la dernière phrase, le meilleur devin gagne.",
  ],
};

export const options = [
  { key: "rounds", label: "Phrases", icon: "🔁", values: [[8, "8", "Rapide"], [12, "12", "Standard"], [20, "20", "Longue"]], def: 12 },
  { key: "theme", label: "Thème", icon: "📚", values: [["", "Tout", "Mélange"], ...JN_THEMES.map((c) => [c, c])], def: "" },
  { key: "bet", label: "Pari", icon: "🎯", values: [["proche", "Proche", "3 ou 1 point"], ["exact", "Exact", "Tout ou rien"]], def: "proche" },
  { key: "anon", label: "Révélation", icon: "🙈", values: [[false, "Visages", "On voit qui"], [true, "Anonyme", "Juste le nombre"]], def: false },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🙋", desc: "12 phrases de tous les thèmes, on voit qui l'a fait.", set: { rounds: 12, theme: "", bet: "proche", anon: false } },
  { id: "express", name: "Express", emoji: "⚡", desc: "8 phrases pour une partie éclair.", set: { rounds: 8, theme: "", bet: "proche", anon: false } },
  { id: "discret", name: "Discret", emoji: "🙈", desc: "Révélation anonyme : seul le nombre s'affiche.", set: { rounds: 12, theme: "", bet: "proche", anon: true } },
  { id: "expert", name: "Devin expert", emoji: "🔮", desc: "20 phrases, seul le nombre exact rapporte.", set: { rounds: 20, theme: "", bet: "exact", anon: false } },
];
const opt = (s, k) => A.optValue(options, s, k);

export const item = (i) => JN_LIST[i];

export function setup(players, settings, rng) {
  const theme = opt(settings, "theme");
  const pool = A.poolOf(JN_LIST, (x) => !theme || x.c === theme);
  const n = Math.min(opt(settings, "rounds"), pool.length);
  const s = A.baseState(players, settings, n);
  s.theme = theme; s.bet = opt(settings, "bet"); s.anon = opt(settings, "anon");
  s.deck = A.draw(rng, pool, n);
  s.phase = "ans";
  // tempérament des robots : un peu plus ou un peu moins aventurier
  s.mood = {}; for (const p of players) s.mood[p.id] = Math.round((rng.next() - 0.5) * 30) / 100;
  return s;
}
export const cardOf = (s) => s.deck[s.ri];

export function pointsFor(s, guess, count) {
  if (guess == null) return 0;
  const d = Math.abs(guess - count);
  return d === 0 ? 3 : d === 1 && s.bet === "proche" ? 1 : 0;
}

export function toAct(s) {
  if (s.done) return [];
  return s.phase === "ans" ? A.waiting(s) : A.notReady(s);
}

export function reduce(s, pid, a) {
  A.guard(s, pid);
  if (s.phase === "reveal") return A.readyUp(s, pid, a, (x) => { x.phase = "ans"; });
  if (!a || a.type !== "answer") fail("Réponds Moi si ou Jamais");
  const none = a.v == null;
  if (!none && typeof a.v !== "boolean") fail("Réponds Moi si ou Jamais");
  const N = s.ids.length;
  const g = none ? null : Number(a.g);
  if (!none && !(Number.isInteger(g) && g >= 0 && g <= N)) fail(`Devine un nombre entre 0 et ${N}`);
  if (A.record(s, pid, none ? { v: null, g: null } : { v: a.v, g })) {
    const count = s.ids.filter((id) => s.ans[id].v === true).length;
    const pts = {};
    for (const id of s.ids) { pts[id] = pointsFor(s, s.ans[id].g, count); s.scores[id] += pts[id]; }
    s.last = { card: cardOf(s), ans: s.ans, count, pts };
    s.ans = {};
    s.phase = "reveal";
  }
  return s;
}

export const result = A.finalResult;

export function bot(s, pid, rng) {
  if (s.phase === "reveal") return { type: "next" };
  const it = item(cardOf(s));
  const p = (id) => A.clamp01(it.p / 10 + (s.mood[id] || 0));
  const v = rng.next() < p(pid);
  // estimation : sa propre réponse + ce que feraient les autres en moyenne
  let est = (v ? 1 : 0) + s.ids.filter((id) => id !== pid).reduce((t, id) => t + p(id), 0);
  const noise = { 1: 1.6, 2: 0.8, 3: 0.3 }[s.level] || 0.8;
  est += (rng.next() * 2 - 1) * noise;
  const g = Math.max(0, Math.min(s.ids.length, Math.round(est)));
  return { type: "answer", v, g };
}
export const auto = (s, pid, rng) => (s.phase === "reveal" ? { type: "next" } : { type: "answer", v: null });
export const botDelay = (s, pid, rng) => (s.phase === "ans" ? A.think(s, rng, 2500, 6000) : A.think(s, rng, 2500, 4500));
