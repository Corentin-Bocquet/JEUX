// Deux vérités, un mensonge : chacun écrit trois affirmations sur lui dont une fausse,
// puis les autres votent pour celle qu'ils croient fausse. Trouver le mensonge rapporte,
// tromper les autres aussi.
import { fail, rankByScore, rng as mkRng } from "../engine.js";
import { PROFILES_SRC } from "../data/deuxverites_data.js";

export const meta = {
  id: "deuxverites", name: "Deux vérités, un mensonge", cat: "Soirée", min: 3, max: 8, turnTime: 0,
  color: "#4F46E5", desc: "Trois affirmations sur toi, une seule est fausse : les autres la trouveront-ils ?",
  rules: [
    "Chacun écrit trois affirmations sur lui : deux vraies et une fausse, et indique laquelle est le mensonge.",
    "Besoin d'inspiration ? Le bouton 🎲 propose des idées à adapter.",
    "Ensuite, on découvre les affirmations de chaque joueur à tour de rôle et les autres votent pour celle qu'ils pensent fausse.",
    "Bon vote : 100 points. Chaque joueur que tu trompes avec ton mensonge te rapporte 50 points (sauf en mode Détective).",
    "Les robots ont des profils imaginaires tout prêts. Le plus gros total gagne.",
  ],
};

export const options = [
  { key: "rounds", label: "Tours", icon: "🔁", values: [[1, "1", "Une série"], [2, "2", "Deux séries"]], def: 1 },
  { key: "vote", label: "Vote", icon: "⏱️", values: [[20, "20 s", "Nerveux"], [30, "30 s", "Standard"], [45, "45 s", "Pour discuter"]], def: 30 },
  { key: "bluff", label: "Bluff", icon: "🤥", values: [[true, "Récompensé", "+50 par dupe"], [false, "Non", "Le flair seulement"]], def: true },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🤥", desc: "Une série d'affirmations, 30 secondes pour voter, le bluff rapporte.", set: { rounds: 1, vote: 30, bluff: true } },
  { id: "double", name: "Deux séries", emoji: "🔁", desc: "Chacun écrit deux séries : on se connaît encore mieux.", set: { rounds: 2, vote: 30, bluff: true } },
  { id: "express", name: "Express", emoji: "⚡", desc: "20 secondes pour démasquer le mensonge.", set: { rounds: 1, vote: 20, bluff: true } },
  { id: "detective", name: "Détective", emoji: "🔎", desc: "Seuls les bons votes comptent : 45 secondes pour débattre.", set: { rounds: 1, vote: 45, bluff: false } },
];

export const PROFILES = PROFILES_SRC.map((x) => { const [p, a, b, c] = x.split("§").map((y) => y.trim()); return { p, st: [a, b, c], lie: 2 }; });
export const WRITE_MS = 240000;   // temps maximum pour écrire
export const INTRO_MS = 1500;
export const REVEAL_MS = 6500;
export const MIN_LEN = 6, MAX_LEN = 110;

function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}
const levelOf = (settings) => ([1, 2, 3].includes(Number(settings && settings.level)) ? Number(settings.level) : 2);

export function setup(players, settings, rng) {
  const s = {
    ids: players.map((p) => p.id), bots: players.filter((p) => p.bot).map((p) => p.id),
    rounds: opt(settings, "rounds"), voteMs: opt(settings, "vote") * 1000, bluff: opt(settings, "bluff"), level: levelOf(settings),
    rd: 0, ph: "write", wAt: null, w: {}, order: [], ai: 0, vAt: 0, votes: {}, last: null,
    scores: {}, good: {}, fooled: {}, prof: {}, used: [], ln: 0,
  };
  // profil imaginaire de chaque robot
  const pool = rng.shuffle(PROFILES.map((_, i) => i));
  s.bots.forEach((id, k) => { s.prof[id] = pool[k % pool.length]; });
  s.used = s.bots.map((id) => s.prof[id]);
  for (const p of players) { s.scores[p.id] = 0; s.good[p.id] = 0; s.fooled[p.id] = 0; }
  return s;
}
const wStart = (s) => (s.wAt != null ? s.wAt : (s.startedAt || 0));
export const writeEnd = (s) => wStart(s) + WRITE_MS;
export const voteEnd = (s) => s.vAt + s.voteMs;
export const author = (s) => (s.ph === "vote" ? s.order[s.ai] : null);
export const voters = (s) => s.ids.filter((id) => id !== author(s));
export const writeStart = wStart;

export function toAct(s) {
  if (s.ph === "write") return s.ids.filter((id) => !s.w[id]);
  if (s.ph === "vote") return voters(s).filter((id) => !(id in s.votes));
  return [];
}

function startVotes(s, now) {
  s.order = s.ids.filter((id) => s.w[id]);
  // l'ordre tourne d'un tour à l'autre
  const k = s.rd % Math.max(1, s.order.length);
  s.order = [...s.order.slice(k), ...s.order.slice(0, k)];
  s.ai = 0; s.votes = {};
  if (!s.order.length) { nextRound(s, now); return; }
  s.ph = "vote"; s.vAt = now + INTRO_MS;
}
function nextRound(s, now) {
  s.rd++;
  if (s.rd >= s.rounds) { s.ph = "end"; return; }
  s.ph = "write"; s.w = {}; s.wAt = now + REVEAL_MS; s.order = []; s.ai = 0;
}
function closeVote(s, now) {
  const a = author(s), w = s.w[a];
  let fooled = 0;
  for (const [id, i] of Object.entries(s.votes)) {
    if (i === w.lie) { s.scores[id] += 100; s.good[id]++; } else fooled++;
  }
  // ceux qui n'ont pas voté ne sont pas comptés comme dupes
  if (s.bluff) s.scores[a] += 50 * fooled;
  s.fooled[a] += fooled;
  s.last = { a, st: w.st, lie: w.lie, v: s.votes, f: fooled, r: s.rd };
  s.votes = {};
  s.ai++;
  if (s.ai < s.order.length) s.vAt = now + REVEAL_MS;
  else nextRound(s, now);
  if (s.ph === "write") s.wAt = now + REVEAL_MS;
}

export function reduce(s, pid, a) {
  if (s.ph === "end") fail("La partie est terminée");
  if (!s.ids.includes(pid)) fail("Tu ne joues pas dans cette partie");
  const now = a.now || 0;
  s.ln = Math.max(s.ln || 0, now);
  if (a.type === "time") {
    if (s.ph === "write" && now >= writeEnd(s)) startVotes(s, now);
    else if (s.ph === "vote" && now >= voteEnd(s)) closeVote(s, now);
    return s;
  }
  if (a.type === "write") {
    if (s.ph !== "write") fail("Ce n'est plus le moment d'écrire");
    if (s.w[pid]) fail("Tu as déjà envoyé tes affirmations");
    const st = Array.isArray(a.st) ? a.st.map((x) => String(x ?? "").replace(/\s+/g, " ").trim()) : [];
    if (st.length !== 3) fail("Écris trois affirmations");
    for (const x of st) {
      if (x.length < MIN_LEN) fail("Chaque affirmation doit faire au moins quelques mots");
      if (x.length > MAX_LEN) fail(`${MAX_LEN} caractères maximum par affirmation`);
    }
    if (new Set(st.map((x) => x.toLowerCase())).size < 3) fail("Tes trois affirmations doivent être différentes");
    const lie = Number(a.lie);
    if (![0, 1, 2].includes(lie)) fail("Indique laquelle est le mensonge");
    // mélange : le mensonge n'est pas toujours au même endroit
    const perm = mkRng(a.seed || 1).shuffle([0, 1, 2]);
    s.w[pid] = { st: perm.map((i) => st[i]), lie: perm.indexOf(lie) };
    const pi = Number(a.prof);
    if (s.bots.includes(pid) && Number.isInteger(pi) && PROFILES[pi]) { s.prof[pid] = pi; if (!s.used.includes(pi)) s.used.push(pi); }
    if (!toAct(s).length) startVotes(s, now);
    return s;
  }
  if (a.type === "vote") {
    if (s.ph !== "vote") fail("Ce n'est pas le moment de voter");
    if (pid === author(s)) fail("Tu ne votes pas sur tes propres affirmations");
    if (pid in s.votes) fail("Tu as déjà voté");
    const i = Number(a.i);
    if (![0, 1, 2].includes(i)) fail("Choisis une des trois affirmations");
    s.votes[pid] = i;
    if (!toAct(s).length) closeVote(s, now);
    return s;
  }
  fail("Action inconnue");
}

export function result(s) {
  if (s.ph !== "end") return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.scores[id] }))) };
}

// ------------------------------------------------ robots
function botWrite(s, pid, rng) {
  let pi = s.prof[pid];
  if (pi == null || s.rd > 0) {
    const free = PROFILES.map((_, i) => i).filter((i) => !s.used.includes(i));
    pi = free.length ? rng.pick(free) : rng.int(PROFILES.length);
  }
  const p = PROFILES[pi];
  return { type: "write", st: p.st.slice(), lie: p.lie, prof: pi };
}
export function bot(s, pid, rng) {
  if (s.ph === "write") {
    if (s.w[pid]) return (s.ln || 0) >= writeEnd(s) ? { type: "time" } : null;
    return botWrite(s, pid, rng);
  }
  if (s.ph === "vote") {
    if (pid === author(s) || pid in s.votes) return (s.ln || 0) >= voteEnd(s) ? { type: "time" } : null;
    const w = s.w[author(s)];
    const flair = [0.38, 0.5, 0.62][s.level - 1] || 0.5;
    if (rng.next() < flair) return { type: "vote", i: w.lie };
    const others = [0, 1, 2].filter((i) => i !== w.lie);
    return { type: "vote", i: rng.pick(others) };
  }
  return null;
}
export const auto = () => ({ type: "time" });
export function botDelay(s, pid, rng) {
  const r = rng.next();
  if (s.ph === "write") return Math.max(0, wStart(s) - (s.ln || wStart(s))) + 5000 + r * 9000;
  const wait = s.ln ? Math.max(0, s.vAt - s.ln) : INTRO_MS;
  return wait + 3500 + r * 7000;
}
// profil imaginaire d'un robot (affiché à côté de son nom)
export const profileOf = (s, id) => (s.prof[id] != null ? PROFILES[s.prof[id]].p : null);
