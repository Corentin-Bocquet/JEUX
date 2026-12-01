import { fail, rankByScore } from "../engine.js";
import { CARDS } from "../data/interdits_cartes.js";
import { optOf, levelOf, bannedHit, same, startClock, pushLog, findChance, lettersClue, firstClue, mask, safeClues } from "./lib/devinette.js";

export const meta = {
  id: "interdits", name: "Mots interdits", cat: "Soirée", min: 3, max: 8, turnTime: 60,
  color: "#DC2626", desc: "Fais deviner un mot sans écrire les mots interdits, avant la fin du chrono.",
  rules: ["Chacun son tour, un joueur fait deviner un maximum de mots aux autres, contre la montre.",
    "Il tape des indices, mais sans le mot lui-même ni les mots interdits de la carte (ni leurs dérivés) : le jeu les bloque.",
    "Les autres tapent leurs réponses : pas besoin d'accents, une petite faute est acceptée.",
    "Le premier qui trouve gagne 1 point, et celui qui fait deviner aussi.",
    "Une carte trop dure ? Passe-la (selon les réglages, ça peut coûter un point).",
    "Quand tout le monde a fait deviner le nombre de tours prévu, le plus haut score gagne."],
};

export const options = [
  { key: "tours", label: "Tours", icon: "🔁", values: [[1, "1", "Un tour"], [2, "2", "Deux tours"], [3, "3", "Trois tours"]], def: 1 },
  { key: "chrono", label: "Chrono", icon: "⏱️", values: [[45, "45 s", "Nerveux"], [60, "60 s", "Standard"], [90, "90 s", "Tranquille"]], def: 60 },
  { key: "ban", label: "Interdits", icon: "🚫", values: [[5, "5", "Classique"], [3, "3", "Plus facile"]], def: 5 },
  { key: "penalty", label: "Passer", icon: "⏭️", values: [[false, "Gratuit", "Sans pénalité"], [true, "-1 point", "Ça coûte"]], def: false },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🚫", desc: "Un tour, 60 secondes, 5 mots interdits.", set: { tours: 1, chrono: 60, ban: 5, penalty: false } },
  { id: "debutant", name: "Débutants", emoji: "🌱", desc: "3 interdits seulement et 90 secondes.", set: { tours: 1, chrono: 90, ban: 3, penalty: false } },
  { id: "express", name: "Express", emoji: "⚡", desc: "45 secondes, et passer coûte un point.", set: { tours: 1, chrono: 45, ban: 5, penalty: true } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "Deux tours complets pour départager.", set: { tours: 2, chrono: 60, ban: 5, penalty: false } },
];
const opt = (settings, key) => optOf(options, settings, key);

export function setup(players, settings, r) {
  const ids = players.map((p) => p.id);
  return {
    ids, turn: 0, rounds: opt(settings, "tours"), chrono: opt(settings, "chrono"), ban: opt(settings, "ban"),
    penalty: opt(settings, "penalty"), level: levelOf(settings),
    deck: r.shuffle(CARDS.map((_, i) => i)).slice(0, 120), di: 0, phase: "ready", endsAt: 0,
    scores: Object.fromEntries(ids.map((id) => [id, 0])), log: [], cardClues: 0, tries: 0, turnFound: [], turnPassed: 0,
    last: null, done: false,
  };
}

export const giverOf = (s) => s.ids[s.turn % s.ids.length];
export const current = (s) => s.deck[s.di % s.deck.length];
export const bannedOf = (s, c = current(s)) => CARDS[c].banned.slice(0, s.ban);
export const totalTurns = (s) => s.rounds * s.ids.length;

export function toAct(s) {
  if (s.done) return [];
  return s.phase === "ready" ? [giverOf(s)] : s.ids.slice();
}

export function checkClue(s, text) {
  const t = String(text ?? "").trim();
  if (!t) return "Écris un indice";
  if (t.length > 140) return "Trop long : 140 caractères au plus";
  const c = CARDS[current(s)];
  const hit = bannedHit(t, [c.word, ...bannedOf(s)]);
  if (hit) return `« ${hit} » est interdit !`;
  return null;
}

function nextCard(s) { s.di++; s.cardClues = 0; s.tries = 0; }
function start(s, now) {
  s.phase = "play";
  startClock(s, now, s.chrono);
  s.log = []; s.cardClues = 0; s.tries = 0; s.turnFound = []; s.turnPassed = 0;
}
function endTurn(s) {
  s.last = { giver: giverOf(s), found: s.turnFound, passed: s.turnPassed, missed: current(s) };
  nextCard(s); // la carte en cours est abandonnée
  s.turn++;
  s.phase = "ready"; s.endsAt = 0; s.log = []; s.turnFound = []; s.turnPassed = 0;
  if (s.turn >= totalTurns(s)) s.done = true;
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  const now = a.now || 0;
  if (a.type === "time") {
    if (s.phase === "ready") { if (a.auto) start(s, now); return s; }
    if (now >= s.endsAt || a.auto) endTurn(s);
    return s;
  }
  if (s.phase === "play" && now >= s.endsAt) { endTurn(s); return s; }
  if (!toAct(s).includes(pid)) fail("Attends ton tour");
  const giver = giverOf(s);
  if (a.type === "start") {
    if (s.phase !== "ready" || pid !== giver) fail("Ce n'est pas à toi de lancer le chrono");
    start(s, now);
    return s;
  }
  if (s.phase !== "play") fail("Le chrono n'est pas lancé");
  const c = current(s);
  if (a.type === "clue") {
    if (pid !== giver) fail("Ce n'est pas toi qui fais deviner");
    const err = checkClue(s, a.text);
    if (err) fail(err);
    s.cardClues++;
    pushLog(s, { k: "c", t: String(a.text).trim() }, 12);
    return s;
  }
  if (a.type === "guess") {
    if (pid === giver) fail("Tu fais deviner : laisse chercher les autres");
    const t = String(a.text ?? "").trim().slice(0, 60);
    if (!t) fail("Tape un mot");
    if (same(t, CARDS[c].word)) {
      s.scores[pid]++; s.scores[giver]++;
      s.turnFound.push(c);
      pushLog(s, { k: "ok", by: pid, t: CARDS[c].word }, 12);
      nextCard(s);
    } else {
      s.tries++;
      pushLog(s, { k: "g", by: pid, t }, 12);
    }
    return s;
  }
  if (a.type === "pass") {
    if (pid !== giver) fail("Seul celui qui fait deviner peut passer");
    if (s.penalty) s.scores[giver]--;
    s.turnPassed++;
    pushLog(s, { k: "pass", t: CARDS[c].word }, 12);
    nextCard(s);
    return s;
  }
  fail("Action inconnue");
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.scores[id] }))) };
}

// ------------------------------------------------ robots
export function botClues(s, c = current(s)) {
  const card = CARDS[c];
  const w = card.word;
  return safeClues([card.clue, lettersClue(w), firstClue(w), "Presque : " + mask(w, 2)], [w, ...bannedOf(s, c)]);
}
export function bot(s, pid, r) {
  if (s.done || !toAct(s).includes(pid)) return null;
  if (s.phase === "ready") return { type: "start" };
  const c = current(s);
  if (pid === giverOf(s)) {
    const list = botClues(s, c);
    if (s.cardClues < list.length) return { type: "clue", text: list[s.cardClues] };
    return r.next() < 0.6 ? { type: "pass" } : null;
  }
  if (!s.cardClues) return null;
  if (r.next() < findChance(s.level, s.cardClues, s.tries) / 1.6) return { type: "guess", text: CARDS[c].word };
  if (r.next() < 0.35) return { type: "guess", text: CARDS[r.pick(s.deck)].word };
  return null;
}
export function auto(s, pid) { return pid === giverOf(s) ? { type: "time" } : null; }
export function botDelay(s, pid, r) {
  if (s.phase === "ready") return 1800 + r.next() * 1500;
  if (pid === giverOf(s)) return (s.cardClues ? 6000 : 2500) + r.next() * 2000;
  return 2500 + r.next() * 3500;
}
export { CARDS };
