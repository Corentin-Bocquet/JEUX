import { fail, rankByScore, rng as mkRng } from "../engine.js";
import { CELEBS } from "../data/celebrites_persos.js";
import { optOf, levelOf, makeTeams, teamOf, teamResult, bannedHit, matchAny, emojiCount, startClock, pushLog, findChance } from "./lib/devinette.js";

export const meta = {
  id: "celebrites", name: "Célébrités", cat: "Soirée", min: 4, max: 8, turnTime: 60,
  color: "#DB2777", desc: "Deux équipes, les mêmes célébrités en trois manches : décris, un mot, des émojis.",
  rules: ["Deux équipes, Rouges et Bleus. À chaque tour, un joueur fait deviner des célébrités à son équipe, contre la montre.",
    "Ses coéquipiers tapent leurs réponses : pas besoin d'accents, une petite faute est acceptée.",
    "Manche 1 : décris librement, sans écrire le nom. Manche 2 : un seul mot par célébrité. Manche 3 : des émojis seulement.",
    "Ce sont les mêmes cartes à chaque manche : retiens bien ce qui a été dit avant !",
    "Une carte trouvée rapporte un point à l'équipe. Tu peux passer une carte, elle retourne sous la pile.",
    "L'équipe qui a trouvé le plus de cartes après la dernière manche gagne."],
};

export const options = [
  { key: "cards", label: "Cartes", icon: "🃏", values: [[20, "20", "Partie courte"], [30, "30", "Standard"], [40, "40", "Longue"]], def: 30 },
  { key: "chrono", label: "Chrono", icon: "⏱️", values: [[30, "30 s", "Nerveux"], [45, "45 s", "Standard"], [60, "60 s", "Tranquille"]], def: 45 },
  { key: "rounds", label: "Manches", icon: "🔁", values: [[3, "3", "Les trois"], [2, "2", "Sans émojis"], [1, "1", "Description"]], def: 3 },
  { key: "pass", label: "Passer", icon: "⏭️", values: [[true, "Permis", "Carte remise"], [false, "Interdit", "Pas de joker"]], def: true },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⭐", desc: "30 cartes, 45 secondes, les trois manches.", set: { cards: 30, chrono: 45, rounds: 3, pass: true } },
  { id: "express", name: "Express", emoji: "⚡", desc: "20 cartes et 30 secondes par tour : ça va vite.", set: { cards: 20, chrono: 30, rounds: 3, pass: true } },
  { id: "decouverte", name: "Découverte", emoji: "🌱", desc: "Une seule manche de description, 60 secondes.", set: { cards: 20, chrono: 60, rounds: 1, pass: true } },
  { id: "marathon", name: "Marathon", emoji: "🏃", desc: "40 cartes, et interdit de passer !", set: { cards: 40, chrono: 45, rounds: 3, pass: false } },
];
const opt = (settings, key) => optOf(options, settings, key);

export const MANCHES = [
  { n: 1, name: "Description", emoji: "💬", rule: "Décris librement, sans écrire le nom" },
  { n: 2, name: "Un seul mot", emoji: "☝️", rule: "Un seul mot par célébrité" },
  { n: 3, name: "Émojis", emoji: "😎", rule: "Que des émojis, 5 au maximum" },
];
export const namesOf = (c) => [CELEBS[c].name, ...CELEBS[c].alias];

export function setup(players, settings, r) {
  const ids = players.map((p) => p.id);
  const n = opt(settings, "cards");
  const deck = r.shuffle(CELEBS.map((_, i) => i)).slice(0, n);
  return {
    ids, teams: makeTeams(ids), giverIdx: [0, 0], team: r.int(2), manche: 1, manches: opt(settings, "rounds"),
    chrono: opt(settings, "chrono"), pass: opt(settings, "pass"), level: levelOf(settings),
    deck, pile: r.shuffle(deck), phase: "ready", endsAt: 0, scores: [0, 0], byManche: [[0, 0]],
    log: [], cardClues: 0, tries: 0, turnClues: 0, turnFound: [], last: null, intro: true, done: false,
  };
}

export const giverOf = (s) => s.teams[s.team][s.giverIdx[s.team] % s.teams[s.team].length];
// équipe d'un seul joueur (partie à 3) : l'autre équipe devine pour lui
export const guessersOf = (s) => { const g = s.teams[s.team].filter((id) => id !== giverOf(s)); return g.length ? g : s.teams[1 - s.team].slice(); };
export const current = (s) => (s.pile.length ? s.pile[0] : -1);

export function toAct(s) {
  if (s.done) return [];
  return s.phase === "ready" ? [giverOf(s)] : [giverOf(s), ...guessersOf(s)];
}

// la ligne tapée par celui qui fait deviner est-elle permise ? (null si oui)
export function checkClue(s, text) {
  const t = String(text ?? "").trim();
  if (!t) return "Écris quelque chose";
  if (t.length > 140) return "Trop long : 140 caractères au plus";
  const c = current(s);
  if (s.manche === 3) {
    const k = emojiCount(t);
    if (!k) return "Manche 3 : que des émojis";
    if (k > 5) return "5 émojis au maximum";
    if (s.cardClues) return "Une seule série d'émojis par carte";
    return null;
  }
  if (s.manche === 2) {
    if (/\s/.test(t)) return "Manche 2 : un seul mot";
    if (s.cardClues) return "Un seul mot par carte : attends ou passe";
  }
  const hit = bannedHit(t, namesOf(c));
  if (hit) return "Interdit : tu as écrit une partie du nom";
  return null;
}

function endTurn(s, seed) {
  const lost = s.turnClues === 0 && s.pile.length ? s.pile.shift() : -1; // personne n'a fait deviner : carte écartée
  s.last = { team: s.team, giver: giverOf(s), found: s.turnFound, lost, manche: s.manche };
  s.giverIdx[s.team]++;
  s.team = 1 - s.team;
  s.phase = "ready"; s.endsAt = 0; s.log = []; s.cardClues = 0; s.tries = 0; s.turnClues = 0; s.turnFound = [];
  if (!s.pile.length) nextManche(s, seed);
}
function nextManche(s, seed) {
  if (s.manche >= s.manches) { s.done = true; return; }
  s.manche++;
  s.byManche.push([0, 0]);
  s.pile = mkRng(seed || 7).shuffle(s.deck);
  s.intro = true;
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  const now = a.now || 0;
  if (a.type === "time") { // fin du chrono (envoyée par un appareil) ou inactivité (moteur)
    if (s.phase === "ready") { if (a.auto) start(s, now); return s; }
    if (now >= s.endsAt || a.auto) endTurn(s, a.seed);
    return s;
  }
  if (s.phase === "play" && now >= s.endsAt) { endTurn(s, a.seed); return s; } // trop tard
  if (!toAct(s).includes(pid)) fail(s.phase === "ready" ? "Attends ton tour" : "C'est à l'autre équipe de jouer");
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
    s.cardClues++; s.turnClues++;
    pushLog(s, { k: "c", t: String(a.text).trim() }, 12);
    return s;
  }
  if (a.type === "guess") {
    if (pid === giver) fail("Tu fais deviner : laisse chercher ton équipe");
    const t = String(a.text ?? "").trim().slice(0, 60);
    if (!t) fail("Tape un nom");
    if (matchAny(t, namesOf(c))) {
      s.scores[s.team]++;
      s.byManche[s.manche - 1][s.team]++;
      s.turnFound.push(c);
      s.pile.shift();
      pushLog(s, { k: "ok", by: pid, t: CELEBS[c].name, c }, 12);
      s.cardClues = 0; s.tries = 0;
      if (!s.pile.length) endTurn(s, a.seed);
    } else {
      s.tries++;
      pushLog(s, { k: "g", by: pid, t }, 12);
    }
    return s;
  }
  if (a.type === "pass") {
    if (pid !== giver) fail("Seul celui qui fait deviner peut passer");
    if (!s.pass) fail("Interdit de passer dans cette partie");
    if (s.pile.length < 2) fail("C'est la dernière carte : pas de joker");
    s.pile.push(s.pile.shift());
    s.cardClues = 0; s.tries = 0;
    s.turnClues++; // passer compte comme jouer
    pushLog(s, { k: "pass" }, 12);
    return s;
  }
  fail("Action inconnue");
}
function start(s, now) {
  s.phase = "play"; s.intro = false;
  startClock(s, now, s.chrono);
  s.log = []; s.cardClues = 0; s.tries = 0; s.turnClues = 0; s.turnFound = [];
}

export function result(s) {
  if (!s.done) return null;
  return teamResult(s.teams, s.scores, rankByScore);
}

// ------------------------------------------------ robots
export function botClue(s) {
  const c = CELEBS[current(s)];
  if (s.manche === 3) return c.emo.slice(0, 5).join(" ");
  if (s.manche === 2) return c.word;
  return [c.desc, "Un mot : " + c.word, "En émojis : " + c.emo.join(" ")][s.cardClues] || null;
}
export function bot(s, pid, r) {
  if (s.done || !toAct(s).includes(pid)) return null;
  if (s.phase === "ready") return { type: "start" };
  const c = current(s);
  if (c < 0) return null;
  if (pid === giverOf(s)) {
    const max = s.manche === 1 ? 3 : 1;
    if (s.cardClues < max) {
      const t = botClue(s);
      if (t && !checkClue(s, t)) return { type: "clue", text: t };
    }
    if (s.pass && s.pile.length > 1 && r.next() < 0.5) return { type: "pass" };
    return null;
  }
  if (!s.cardClues) return null;
  // les robots se souviennent des manches précédentes : plus facile ensuite
  const chance = findChance(s.level, s.cardClues + (s.manche - 1) * 0.6, s.tries);
  if (r.next() < chance) return { type: "guess", text: CELEBS[c].name };
  if (r.next() < 0.45) {
    const others = s.deck.filter((x) => x !== c);
    return { type: "guess", text: CELEBS[r.pick(others)].name };
  }
  return null;
}
export function auto(s, pid) {
  return pid === giverOf(s) ? { type: "time" } : null;
}
export function botDelay(s, pid, r) {
  if (s.phase === "ready") return 1800 + r.next() * 1500;
  if (pid === giverOf(s)) return (s.cardClues ? 6500 : 2200) + r.next() * 2000;
  return 2600 + r.next() * 3000;
}
export { teamOf, CELEBS };
