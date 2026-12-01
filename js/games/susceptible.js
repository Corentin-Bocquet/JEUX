import { fail } from "../engine.js";
import * as A from "./lib/ambiance.js";
import { SU_LIST, SU_THEMES } from "../data/susceptible_questions.js";

export const meta = {
  id: "susceptible", name: "Qui est le plus…", cat: "Soirée", min: 3, max: 8, turnTime: 30,
  color: "#9333EA", desc: "Qui est le plus susceptible de… ? Votez en secret et pensez comme le groupe.",
  rules: [
    "Une question « Qui est le plus susceptible de… ? » s'affiche pour tout le monde.",
    "Vote en secret pour le joueur qui correspond le mieux.",
    "Révélation : on voit qui a voté pour qui.",
    "Mode Majorité : +1 point si tu as voté pour le joueur le plus choisi (au moins 2 voix).",
    "Mode Élu : chaque voix reçue rapporte 1 point, le plus « susceptible » gagne.",
    "À la fin, chacun reçoit un titre amusant selon ses votes.",
  ],
};

export const options = [
  { key: "rounds", label: "Questions", icon: "🔁", values: [[8, "8", "Rapide"], [12, "12", "Standard"], [20, "20", "Longue"]], def: 12 },
  { key: "theme", label: "Thème", icon: "📚", values: [["", "Tout", "Mélange"], ...SU_THEMES.map((c) => [c, c])], def: "" },
  { key: "self", label: "Vote soi", icon: "🪞", values: [[false, "Interdit", "Vote pour un autre"], [true, "Autorisé", "Assume-toi"]], def: false },
  { key: "score", label: "Points", icon: "🏆", values: [["maj", "Majorité", "Pense comme tous"], ["elu", "Élu", "Le plus voté gagne"]], def: "maj" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "👉", desc: "12 questions : vote comme la majorité pour marquer.", set: { rounds: 12, theme: "", self: false, score: "maj" } },
  { id: "express", name: "Express", emoji: "⚡", desc: "8 questions pour une partie éclair.", set: { rounds: 8, theme: "", self: false, score: "maj" } },
  { id: "elu", name: "Le plus élu", emoji: "👑", desc: "Chaque voix reçue compte : le plus désigné gagne.", set: { rounds: 12, theme: "", self: true, score: "elu" } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "20 questions et le droit de voter pour soi.", set: { rounds: 20, theme: "", self: true, score: "maj" } },
];
const opt = (s, k) => A.optValue(options, s, k);

export const item = (i) => SU_LIST[i];

export function setup(players, settings, rng) {
  const theme = opt(settings, "theme");
  const pool = A.poolOf(SU_LIST, (x) => !theme || x.c === theme);
  const n = Math.min(opt(settings, "rounds"), pool.length);
  const s = A.baseState(players, settings, n);
  s.theme = theme; s.self = opt(settings, "self"); s.score = opt(settings, "score");
  s.deck = A.draw(rng, pool, n);
  s.phase = "vote"; s.hist = [];
  // « réputation » de chacun par thème : les robots votent de façon cohérente
  s.tr = {}; for (const p of players) s.tr[p.id] = SU_THEMES.map(() => Math.round(rng.next() * 100) / 100);
  return s;
}
export const cardOf = (s) => s.deck[s.ri];

export function toAct(s) {
  if (s.done) return [];
  return s.phase === "vote" ? A.waiting(s) : A.notReady(s);
}

export function reduce(s, pid, a) {
  A.guard(s, pid);
  if (s.phase === "reveal") return A.readyUp(s, pid, a, (x) => { x.phase = "vote"; });
  if (!a || a.type !== "vote") fail("Vote pour un joueur");
  const t = a.t == null ? null : a.t;
  if (t !== null) {
    if (!s.ids.includes(t)) fail("Ce joueur n'existe pas");
    if (t === pid && !s.self) fail("Tu ne peux pas voter pour toi");
  }
  if (A.record(s, pid, t)) {
    const counts = A.tally(s.ids.map((id) => s.ans[id]));
    const { max, keys } = A.top(counts);
    const win = max >= 2 ? keys : [];
    const pts = {};
    for (const id of s.ids) pts[id] = 0;
    if (s.score === "elu") for (const id of s.ids) pts[id] = counts[id] || 0;
    else for (const id of s.ids) if (win.includes(s.ans[id])) pts[id] = 1;
    for (const id of s.ids) s.scores[id] += pts[id];
    s.hist.push({ c: cardOf(s), v: s.ans });
    s.last = { card: cardOf(s), ans: s.ans, counts, win, pts };
    s.ans = {};
    s.phase = "reveal";
  }
  return s;
}

export const result = A.finalResult;

export function bot(s, pid, rng) {
  if (s.phase === "reveal") return { type: "next" };
  const ti = SU_THEMES.indexOf(item(cardOf(s)).c);
  const cand = s.ids.filter((id) => s.self || id !== pid);
  // effet de groupe : ceux déjà souvent désignés reviennent plus facilement
  const got = {};
  for (const h of s.hist) for (const k in h.v) if (h.v[k]) got[h.v[k]] = (got[h.v[k]] || 0) + 1;
  const sharp = { 1: 1, 2: 2.5, 3: 4 }[s.level] || 2.5;
  const w = cand.map((id) => Math.pow(0.15 + s.tr[id][ti], sharp) * (1 + 0.15 * (got[id] || 0)) * (id === pid ? 0.5 : 1));
  return { type: "vote", t: cand[A.weighted(rng, w)] };
}
export const auto = (s, pid, rng) => (s.phase === "reveal" ? { type: "next" } : { type: "vote", t: null });
export const botDelay = (s, pid, rng) => (s.phase === "vote" ? A.think(s, rng, 2500, 6000) : A.think(s, rng, 2500, 4500));

// ---- titres de fin de partie : un par joueur, tirés de ses votes
export function titles(s) {
  const st = {};
  for (const id of s.ids) st[id] = { got: 0, maj: 0, self: 0, fan: {}, best: null, bestN: 0 };
  for (const h of s.hist) {
    const c = A.tally(Object.values(h.v));
    const { max, keys } = A.top(c);
    for (const id of s.ids) {
      const t = h.v[id];
      if (t) {
        if (max >= 2 && keys.includes(t)) st[id].maj++;
        if (t === id) st[id].self++;
        else st[id].fan[t] = (st[id].fan[t] || 0) + 1;
      }
      const n = c[id] || 0;
      st[id].got += n;
      if (n > st[id].bestN) { st[id].bestN = n; st[id].best = h.c; }
    }
  }
  const out = {};
  const free = () => s.ids.filter((id) => !out[id]);
  const give = (pick, f) => { const c = free(); if (!c.length) return; const id = pick(c); if (id) out[id] = f(id); };
  const most = (key, min = 1) => (c) => { const b = c.slice().sort((a, b) => key(b) - key(a))[0]; return key(b) >= min ? b : null; };
  const least = (key) => (c) => c.slice().sort((a, b) => key(a) - key(b))[0];
  give(most((id) => st[id].got, 1), (id) => ({ e: "👑", t: "La star du groupe", d: `${st[id].got} voix reçues` }));
  give(most((id) => st[id].maj, 1), (id) => ({ e: "🔮", t: "Le télépathe", d: `${st[id].maj} fois avec la majorité` }));
  give(most((id) => st[id].self, 2), (id) => ({ e: "🪞", t: "Le lucide", d: `a voté ${st[id].self} fois pour soi` }));
  give(most((id) => Math.max(0, ...Object.values(st[id].fan)), 3), (id) => {
    const f = Object.keys(st[id].fan).sort((a, b) => st[id].fan[b] - st[id].fan[a])[0];
    return { e: "💘", t: "Le fan n°1", d: `${st[id].fan[f]} votes pour le même joueur`, of: f };
  });
  give(least((id) => st[id].maj), (id) => ({ e: "🦄", t: "L'électron libre", d: "vote toujours à contre-courant" }));
  give(least((id) => st[id].got), (id) => ({ e: "🕵️", t: "L'insaisissable", d: "presque jamais désigné" }));
  const extra = [["🎭", "L'imprévisible"], ["🌟", "Le chouchou"], ["🧸", "Le doudou du groupe"], ["🎈", "L'esprit léger"], ["🍀", "Le porte-bonheur"], ["🌈", "L'arc-en-ciel"], ["🎯", "Le sniper"], ["🐢", "Le zen"]];
  for (const id of free()) { const [e, t] = extra[s.ids.indexOf(id) % extra.length]; out[id] = { e, t, d: "un joueur à part" }; }
  for (const id of s.ids) if (st[id].best != null) out[id].best = st[id].best;
  return out;
}
