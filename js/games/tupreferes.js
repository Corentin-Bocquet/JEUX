import { fail } from "../engine.js";
import * as A from "./lib/ambiance.js";
import { TP_LIST, TP_THEMES } from "../data/tupreferes_dilemmes.js";

export const meta = {
  id: "tupreferes", name: "Tu préfères", cat: "Soirée", min: 2, max: 8, turnTime: 30,
  color: "#16A34A", desc: "Un dilemme, deux choix : choisis ton camp et devine ce que préfère le groupe.",
  rules: [
    "Un dilemme « Tu préfères… A ou B ? » s'affiche pour tout le monde.",
    "Choisis ta réponse, puis devine ce que la majorité va choisir.",
    "Révélation : les pourcentages de chaque choix et qui a choisi quoi.",
    "Mode Devin : bonne prédiction de la majorité = +2 points. Égalité parfaite : +1 pour chaque prédiction.",
    "Mode Foule : pas de prédiction, +2 points si tu es dans le camp majoritaire.",
    "Après le dernier dilemme, le plus gros score gagne.",
  ],
};

export const options = [
  { key: "rounds", label: "Dilemmes", icon: "🔁", values: [[8, "8", "Rapide"], [12, "12", "Standard"], [20, "20", "Longue"]], def: 12 },
  { key: "theme", label: "Thème", icon: "📚", values: [["", "Tout", "Mélange"], ...TP_THEMES.map((c) => [c, c])], def: "" },
  { key: "score", label: "Points", icon: "🏆", values: [["devin", "Devin", "Prédis la majorité"], ["foule", "Foule", "Pense comme tous"]], def: "devin" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⚖️", desc: "12 dilemmes : choisis et devine la majorité.", set: { rounds: 12, theme: "", score: "devin" } },
  { id: "express", name: "Express", emoji: "⚡", desc: "8 dilemmes pour une partie éclair.", set: { rounds: 8, theme: "", score: "devin" } },
  { id: "foule", name: "Comme tout le monde", emoji: "🐑", desc: "Pas de pronostic : sois dans le camp majoritaire.", set: { rounds: 12, theme: "", score: "foule" } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "20 dilemmes pour les grands débatteurs.", set: { rounds: 20, theme: "", score: "devin" } },
];
const opt = (s, k) => A.optValue(options, s, k);

export const item = (i) => TP_LIST[i];

export function setup(players, settings, rng) {
  const theme = opt(settings, "theme");
  const pool = A.poolOf(TP_LIST, (x) => !theme || x.c === theme);
  const n = Math.min(opt(settings, "rounds"), pool.length);
  const s = A.baseState(players, settings, n);
  s.theme = theme; s.score = opt(settings, "score");
  s.deck = A.draw(rng, pool, n);
  s.phase = "ans";
  s.mood = {}; for (const p of players) s.mood[p.id] = Math.round((rng.next() - 0.5) * 30) / 100;
  return s;
}
export const cardOf = (s) => s.deck[s.ri];

export function toAct(s) {
  if (s.done) return [];
  return s.phase === "ans" ? A.waiting(s) : A.notReady(s);
}

export function reduce(s, pid, a) {
  A.guard(s, pid);
  if (s.phase === "reveal") return A.readyUp(s, pid, a, (x) => { x.phase = "ans"; });
  if (!a || a.type !== "answer") fail("Choisis A ou B");
  const none = a.v == null;
  if (!none && !["a", "b"].includes(a.v)) fail("Choisis A ou B");
  const devin = s.score === "devin";
  if (!none && devin && !["a", "b"].includes(a.p)) fail("Devine ce que choisira la majorité");
  if (A.record(s, pid, none ? { v: null, p: null } : { v: a.v, p: devin ? a.p : null })) {
    const ca = s.ids.filter((id) => s.ans[id].v === "a").length;
    const cb = s.ids.filter((id) => s.ans[id].v === "b").length;
    const maj = ca > cb ? "a" : cb > ca ? "b" : null;
    const pts = {};
    for (const id of s.ids) {
      const r = s.ans[id];
      let p = 0;
      if (r.v && ca + cb) {
        const pick = devin ? r.p : r.v;
        p = maj ? (pick === maj ? 2 : 0) : 1;
      }
      pts[id] = p; s.scores[id] += p;
    }
    s.last = { card: cardOf(s), ans: s.ans, ca, cb, maj, pts };
    s.ans = {};
    s.phase = "reveal";
  }
  return s;
}

export const result = A.finalResult;

export function bot(s, pid, rng) {
  if (s.phase === "reveal") return { type: "next" };
  const pa = item(cardOf(s)).p / 10;
  const v = rng.next() < A.clamp01(pa + (s.mood[pid] || 0)) ? "a" : "b";
  const likely = pa > 0.5 ? "a" : pa < 0.5 ? "b" : v;
  const right = { 1: 0.55, 2: 0.75, 3: 0.92 }[s.level] || 0.75;
  const p = rng.next() < right ? likely : likely === "a" ? "b" : "a";
  return { type: "answer", v, p };
}
export const auto = (s, pid, rng) => (s.phase === "reveal" ? { type: "next" } : { type: "answer", v: null });
export const botDelay = (s, pid, rng) => (s.phase === "ans" ? A.think(s, rng, 2500, 6000) : A.think(s, rng, 2500, 4500));
