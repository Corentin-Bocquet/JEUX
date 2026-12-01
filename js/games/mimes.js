import { fail, rankByScore } from "../engine.js";
import { MOTS } from "../data/mimes_mots.js";
import { optOf, levelOf, same, startClock, pushLog, findChance, lettersClue, firstClue, mask, safeClues } from "./lib/devinette.js";

export const meta = {
  id: "mimes", name: "Mimes", cat: "Soirée", min: 3, max: 8, turnTime: 60,
  color: "#BE123C", desc: "Mime le mot en vrai devant les autres (même pièce ou visio), ils tapent leurs réponses.",
  rules: ["À jouer ensemble, dans la même pièce ou en visio : celui qui mime doit être vu par les autres !",
    "Chacun son tour, un joueur reçoit un mot secret sur son écran et lance le chrono quand il est prêt.",
    "Il mime sans parler ni faire de bruit. Les autres tapent leurs réponses sur leur téléphone.",
    "Pas besoin d'accents, une petite faute est acceptée. Le mimeur peut aussi valider une réponse à la main.",
    "Le premier qui trouve gagne 2 points, le mimeur 1 point. Si personne ne trouve avant la fin du chrono, pas de point.",
    "Un robot qui mime écrit des indices de plus en plus précis."],
};

export const options = [
  { key: "rounds", label: "Tours", icon: "🔁", values: [[1, "1", "Un tour"], [2, "2", "Deux tours"], [3, "3", "Trois tours"]], def: 1 },
  { key: "chrono", label: "Chrono", icon: "⏱️", values: [[45, "45 s", "Nerveux"], [60, "60 s", "Standard"], [90, "90 s", "Tranquille"]], def: 60 },
  { key: "words", label: "Mots", icon: "🎭", values: [["facile", "Faciles", "Pour tous"], ["tout", "Tout", "Faciles et durs"], ["dur", "Difficiles", "Films, sports..."]], def: "tout" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎭", desc: "Un tour, 60 secondes, tous les mots.", set: { rounds: 1, chrono: 60, words: "tout" } },
  { id: "enfants", name: "En famille", emoji: "🧸", desc: "Mots faciles et 90 secondes pour mimer.", set: { rounds: 1, chrono: 90, words: "facile" } },
  { id: "express", name: "Express", emoji: "⚡", desc: "45 secondes seulement : mime vite !", set: { rounds: 1, chrono: 45, words: "tout" } },
  { id: "experts", name: "Experts", emoji: "🏆", desc: "Mots difficiles, deux tours complets.", set: { rounds: 2, chrono: 60, words: "dur" } },
];
const opt = (settings, key) => optOf(options, settings, key);

export function setup(players, settings, r) {
  const ids = players.map((p) => p.id);
  const w = opt(settings, "words");
  const pool = MOTS.map((m, i) => (w === "tout" || (w === "facile" ? m.lv === 1 : m.lv === 2) ? i : -1)).filter((i) => i >= 0);
  return {
    ids, turn: 0, rounds: opt(settings, "rounds"), chrono: opt(settings, "chrono"), level: levelOf(settings),
    deck: r.shuffle(pool), di: 0, swaps: 0, phase: "ready", endsAt: 0, hints: 0, tries: 0,
    scores: Object.fromEntries(ids.map((id) => [id, 0])), log: [], gn: 0, last: null, done: false,
  };
}

export const giverOf = (s) => s.ids[s.turn % s.ids.length];
export const current = (s) => s.deck[s.di % s.deck.length];
export const totalTurns = (s) => s.rounds * s.ids.length;
export const FIND = 2, GIVE = 1;

export function toAct(s) {
  if (s.done) return [];
  return s.phase === "ready" ? [giverOf(s)] : s.ids.slice();
}

function start(s, now) {
  s.phase = "play"; startClock(s, now, s.chrono);
  s.log = []; s.hints = 0; s.tries = 0;
}
function endTurn(s, by) {
  const w = current(s);
  if (by) { s.scores[by] += FIND; s.scores[giverOf(s)] += GIVE; }
  s.last = { giver: giverOf(s), w, by: by || null };
  s.di++; s.swaps = 0;
  s.turn++;
  s.phase = "ready"; s.endsAt = 0; s.log = []; s.hints = 0; s.tries = 0;
  if (s.turn >= totalTurns(s)) s.done = true;
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  const now = a.now || 0;
  if (a.type === "time") {
    if (s.phase === "ready") { if (a.auto) start(s, now); return s; }
    if (now >= s.endsAt || a.auto) endTurn(s, null);
    return s;
  }
  if (s.phase === "play" && now >= s.endsAt) { endTurn(s, null); return s; }
  if (!toAct(s).includes(pid)) fail("Attends ton tour");
  const giver = giverOf(s);
  if (a.type === "swap") {
    if (s.phase !== "ready" || pid !== giver) fail("Tu ne peux plus changer de mot");
    if (s.swaps >= 2) fail("Deux changements au maximum");
    s.swaps++; s.di++;
    return s;
  }
  if (a.type === "start") {
    if (s.phase !== "ready" || pid !== giver) fail("Ce n'est pas à toi de lancer le chrono");
    start(s, now);
    return s;
  }
  if (s.phase !== "play") fail("Le chrono n'est pas lancé");
  const m = MOTS[current(s)];
  if (a.type === "hint") { // indices écrits : réservés aux robots qui miment
    if (pid !== giver) fail("Ce n'est pas toi qui mimes");
    const list = botHints(s);
    if (s.hints >= list.length) fail("Plus d'indice");
    pushLog(s, { k: "c", t: list[s.hints] }, 12);
    s.hints++;
    return s;
  }
  if (a.type === "guess") {
    if (pid === giver) fail("Tu mimes : pas de réponse pour toi !");
    const t = String(a.text ?? "").trim().slice(0, 60);
    if (!t) fail("Tape un mot");
    if (same(t, m.word)) { endTurn(s, pid); return s; }
    s.tries++;
    pushLog(s, { k: "g", by: pid, t, n: ++s.gn }, 12);
    return s;
  }
  if (a.type === "accept") { // le mimeur valide une réponse proche à la main
    if (pid !== giver) fail("Seul le mimeur peut valider");
    const e = s.log.find((x) => x.k === "g" && x.n === +a.n);
    if (!e || e.k !== "g" || e.by === giver) fail("Réponse introuvable");
    endTurn(s, e.by);
    return s;
  }
  if (a.type === "giveup") {
    if (pid !== giver) fail("Seul le mimeur peut abandonner");
    endTurn(s, null);
    return s;
  }
  fail("Action inconnue");
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.scores[id] }))) };
}

// ------------------------------------------------ robots
export function botHints(s, c = current(s)) {
  const m = MOTS[c];
  return safeClues(["Catégorie : " + m.cat, m.hints[0], m.hints[1], lettersClue(m.word), firstClue(m.word), "Presque : " + mask(m.word, 3)], [m.word]);
}
export function bot(s, pid, r) {
  if (s.done || !toAct(s).includes(pid)) return null;
  const giver = giverOf(s);
  if (s.phase === "ready") return { type: "start" };
  const m = MOTS[current(s)];
  if (pid === giver) {
    if (s.hints < botHints(s).length) return { type: "hint" };
    return r.next() < 0.3 ? { type: "giveup" } : null;
  }
  // un robot qui devine : il « regarde » le mime (humain) ou lit les indices (robot)
  const clues = s.hints || 1;
  if (r.next() < findChance(s.level, clues - 1, s.tries) * 0.7) return { type: "guess", text: m.word };
  if (r.next() < 0.4) {
    const same = s.deck.filter((i) => MOTS[i].cat === m.cat && i !== current(s));
    return { type: "guess", text: MOTS[r.pick(same.length ? same : s.deck)].word };
  }
  return null;
}
export function auto(s, pid) { return pid === giverOf(s) ? { type: "time" } : null; }
export function botDelay(s, pid, r) {
  if (s.phase === "ready") return 1800 + r.next() * 1500;
  if (pid === giverOf(s)) return (s.hints ? 5500 : 2000) + r.next() * 2000;
  return 3000 + r.next() * 4000;
}
export { MOTS };
