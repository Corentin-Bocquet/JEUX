// Charades et énigmes : une charade ou une devinette pour tout le monde en même temps,
// chacun tape ses réponses (autant d'essais qu'il veut), des lettres se dévoilent peu à peu,
// et plus on trouve vite, plus on marque.
import { fail, rankByScore } from "../engine.js";
import { CHARADES_SRC, DEVINETTES_SRC } from "../data/charades_liste.js";
import { judge, hintOrder } from "./lib/dessine_txt.js";
import { rng as mkRng } from "../engine.js";

export const meta = {
  id: "charades", name: "Charades et énigmes", cat: "Soirée", min: 1, max: 8, turnTime: 0, race: true,
  color: "#92400E", desc: "Charades et devinettes : tout le monde cherche en même temps, le plus rapide marque le plus.",
  rules: [
    "Une charade ou une devinette s'affiche pour tout le monde en même temps.",
    "Charade : devine chaque morceau (mon premier, mon second...) puis assemble-les pour trouver le mot entier.",
    "Tape ta réponse autant de fois que tu veux. Les accents, les articles et une petite faute sont tolérés.",
    "Des lettres de la réponse se dévoilent peu à peu pour t'aider.",
    "Bonne réponse : de 100 points (tout de suite) à 40 points (à la dernière seconde). Le plus gros total gagne.",
  ],
};

export const options = [
  { key: "count", label: "Énigmes", icon: "🔢", values: [[10, "10", "Rapide"], [15, "15", "Standard"], [20, "20", "Longue partie"]], def: 15 },
  { key: "kind", label: "Contenu", icon: "📜", values: [["mix", "Mélange"], ["charades", "Charades"], ["devinettes", "Devinettes"]], def: "mix" },
  { key: "dur", label: "Chrono", icon: "⏱️", values: [[30, "30 s", "Nerveux"], [45, "45 s", "Standard"], [60, "60 s", "Tranquille"]], def: 45 },
  { key: "hints", label: "Indices", icon: "💡", values: [[0, "Aucun", "Pour les pros"], [1, "Normaux"], [2, "Généreux", "Plus facile"]], def: 1 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🧩", desc: "15 charades et devinettes mélangées, 45 secondes chacune.", set: { count: 15, kind: "mix", dur: 45, hints: 1 } },
  { id: "express", name: "Express", emoji: "⚡", desc: "10 énigmes, 30 secondes, indices généreux.", set: { count: 10, kind: "mix", dur: 30, hints: 2 } },
  { id: "charades", name: "Que des charades", emoji: "📜", desc: "Mon premier, mon second, mon tout : 15 charades, une minute chacune.", set: { count: 15, kind: "charades", dur: 60, hints: 1 } },
  { id: "devinettes", name: "Devinettes", emoji: "❓", desc: "« Qui suis-je ? » : 15 devinettes et pièges.", set: { count: 15, kind: "devinettes", dur: 45, hints: 1 } },
];

// ------------------------------------------------ contenus
const ORD = ["premier", "second"], ORD3 = ["premier", "deuxième", "troisième", "quatrième"];
function parse(src, charade) {
  const [q, a, alt] = src.split("§").map((x) => x.trim());
  const item = { t: charade ? "c" : "d", a, alt: alt ? alt.split("/").map((x) => x.trim()).filter(Boolean) : [] };
  if (charade) {
    const parts = q.split(" ; ").map((x) => x.trim());
    const whole = parts.pop();
    const names = parts.length === 2 ? ORD : ORD3;
    item.lines = [...parts.map((p, i) => `Mon ${names[i]} ${p}.`), `Mon tout ${whole}.`];
  } else item.lines = [q];
  return item;
}
export const ITEMS = [...CHARADES_SRC.map((s) => parse(s, true)), ...DEVINETTES_SRC.map((s) => parse(s, false))];
export const item = (i) => ITEMS[i];
// réponse sans article de tête, pour les lettres à dévoiler
export const core = (a) => a.replace(/^(un |une |le |la |les |l'|ton )/i, "");

export const START_MS = 3000;
export const REVEAL_MS = 4500;

function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}
const levelOf = (settings) => ([1, 2, 3].includes(Number(settings && settings.level)) ? Number(settings.level) : 2);

export function setup(players, settings, rng) {
  const kind = opt(settings, "kind");
  const pool = ITEMS.map((x, i) => i).filter((i) => kind === "mix" || (kind === "charades" ? ITEMS[i].t === "c" : ITEMS[i].t === "d"));
  const s = {
    ids: players.map((p) => p.id), qs: rng.shuffle(pool).slice(0, opt(settings, "count")),
    dur: opt(settings, "dur") * 1000, hints: opt(settings, "hints"), level: levelOf(settings),
    qi: 0, qAt: null, found: {}, miss: {}, scores: {}, good: {}, last: null, done: false, ho: [], ln: 0,
  };
  for (const p of players) { s.scores[p.id] = 0; s.good[p.id] = 0; }
  s.ho = hintOrder(core(ITEMS[s.qs[0]].a), rng);
  return s;
}
export const qStart = (s) => (s.qAt != null ? s.qAt : (s.startedAt || 0) + START_MS);
export const qEnd = (s) => qStart(s) + s.dur;
export const question = (s) => (s.done ? null : ITEMS[s.qs[s.qi]]);
export function pointsFor(s, ms) { return 40 + Math.round(60 * Math.max(0, Math.min(1, 1 - ms / s.dur))); }

export function toAct(s) {
  if (s.done) return [];
  return s.ids.filter((id) => !(id in s.found));
}

function close(s, now) {
  s.last = { qi: s.qi, q: s.qs[s.qi], f: s.found };
  for (const [id, r] of Object.entries(s.found)) { s.scores[id] += r.p; s.good[id]++; }
  s.found = {}; s.miss = {};
  s.qi++;
  if (s.qi >= s.qs.length) { s.done = true; return; }
  s.qAt = now + REVEAL_MS;
  s.ho = hintOrder(core(ITEMS[s.qs[s.qi]].a), mkRng(s.qi * 7919 + s.qs[s.qi]));
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  if (!s.ids.includes(pid)) fail("Tu ne joues pas dans cette partie");
  const now = a.now || 0;
  s.ln = Math.max(s.ln || 0, now);
  if (a.type === "time") {
    if (now >= qEnd(s)) close(s, now);
    return s;
  }
  if (a.type !== "guess") fail("Action inconnue");
  if (now < qStart(s)) fail("Patiente, l'énigme arrive !");
  if (pid in s.found) fail("Tu as déjà trouvé, bravo !");
  const txt = String(a.t || "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!txt) fail("Écris une réponse");
  const it = ITEMS[s.qs[s.qi]];
  const v = judge(txt, [it.a, ...it.alt]);
  if (v === 2) {
    const ms = Math.max(0, now - qStart(s));
    s.found[pid] = { p: pointsFor(s, ms), ms };
    delete s.miss[pid];
    if (!toAct(s).length) close(s, now);
  } else s.miss[pid] = [txt, v];
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.scores[id] }))) };
}

// ------------------------------------------------ robots
export function bot(s, pid, rng) {
  if (s.done || pid in s.found) return null;
  const ln = s.ln || 0;
  if (ln < qStart(s) || ln >= qEnd(s)) return { type: "time" }; // attend la question, ou signale la fin du chrono
  const it = ITEMS[s.qs[s.qi]];
  const f = Math.max(0, Math.min(1, (ln - qStart(s)) / s.dur));
  const lv = [0.5, 0.75, 1][s.level - 1] || 0.75;
  const p = lv * (0.16 + 0.55 * f + (s.hints ? 0.15 * f : 0));
  const x = rng.next();
  if (x < p) return { type: "guess", t: it.a };
  if (x < p + 0.25) {
    const other = ITEMS[rng.int(ITEMS.length)];
    return { type: "guess", t: core(other.a) };
  }
  return null;
}
export const auto = () => ({ type: "time" });
export function botDelay(s, pid, rng) {
  const wait = Math.max(0, qStart(s) - (s.ln || 0));
  const [lo, hi] = { 1: [4500, 8000], 2: [3500, 6500], 3: [2500, 5000] }[s.level] || [3500, 6500];
  return (s.ln ? wait : START_MS) + lo + rng.next() * (hi - lo);
}
