// Mémoire des couleurs : la même suite de couleurs pour tous, qui s'allonge d'une note à chaque manche.
// Chacun la rejoue de son côté (course) ; la logique ne reçoit que la longueur atteinte et vérifie
// qu'elle est plausible. Le déroulé d'une partie (montrer, rejouer, erreurs) est ici aussi, pur et testé.
import { opt as optOf, raceSetup, raceReduce, toAct as raceToAct, result as raceResult, raceBot, raceAuto, raceDelay } from "./lib/blocs_arcade.js";

export const meta = {
  id: "memoire", name: "Mémoire des couleurs", cat: "Arcade", min: 1, max: 8, turnTime: 0, race: true,
  color: "#111827", desc: "Retiens la suite de couleurs qui s'allonge et rejoue-la sans faute.",
  rules: ["Les 4 touches s'allument une par une, chacune avec sa note. Regarde bien.",
    "Quand c'est à toi, touche les couleurs dans le même ordre.",
    "Suite réussie : une note de plus s'ajoute à la fin, et ça va un peu plus vite.",
    "Une erreur (ou plus de 5 secondes sans toucher) te coûte une vie. Sans vie, tu es éliminé.",
    "Tout le monde a exactement la même suite et joue en même temps, chacun à son rythme.",
    "Ton score est la plus longue suite réussie. Le meilleur à la fin gagne (ou quand tout le monde est éliminé)."],
};

export const options = [
  { key: "lives", label: "Vies", icon: "❤️", values: [[1, "1", "Erreur = éliminé"], [3, "3", "Trois essais"]], def: 1 },
  { key: "speed", label: "Vitesse", icon: "⚡", values: [[1, "Lente", "Notes longues"], [2, "Normale"], [3, "Rapide", "Notes éclair"]], def: 2 },
  { key: "dur", label: "Durée", icon: "⏱️", values: [[60, "1 min", "Sprint"], [120, "2 min", "Standard"], [180, "3 min", "Marathon"]], def: 120 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎵", desc: "Une erreur et c'est fini, vitesse normale.", set: { lives: 1, speed: 2, dur: 120 } },
  { id: "detente", name: "Détente", emoji: "🌱", desc: "3 vies, notes lentes, 3 minutes.", set: { lives: 3, speed: 1, dur: 180 } },
  { id: "eclair", name: "Éclair", emoji: "⚡", desc: "1 minute, notes rapides, 3 vies.", set: { lives: 3, speed: 3, dur: 60 } },
  { id: "expert", name: "Expert", emoji: "🧠", desc: "Notes rapides et une seule vie.", set: { lives: 1, speed: 3, dur: 120 } },
];
export const opt = (settings, key) => optOf(options, settings, key);

// ------------------------------------------------ la suite
export const PADS = 4, MAXLEN = 99;
export const IDLE_MS = 5000;
const BASE = { 1: 650, 2: 480, 3: 340 };
// durée d'une note allumée pour une suite de longueur L (et le blanc entre deux notes)
export const noteMs = (speed, L) => Math.max(180, Math.round((BASE[speed] || 480) * Math.pow(0.97, L - 1)));
export const gapMs = (speed, L) => Math.round(noteMs(speed, L) * 0.35);
export const PAUSE_MS = 750, GOOD_MS = 650, BAD_MS = 1300;

export function makeNotes(rng) {
  let out = "";
  for (let i = 0; i < MAXLEN; i++) {
    let n = rng.int(PADS);
    // jamais trois fois la même couleur de suite
    if (i >= 2 && out[i - 1] == n && out[i - 2] == n) n = (n + 1 + rng.int(PADS - 1)) % PADS;
    out += n;
  }
  return out;
}

// déroulé local : phases pause, show, input, good, bad, over
export function newRun(notes, { speed = 2, lives = 1, from = 1 } = {}) {
  return { notes, speed, lives, L: Math.max(1, from), score: Math.max(0, from - 1), phase: "pause", t: 0, idx: 0, lit: -1, idle: 0, over: false, ev: [] };
}
export function press(g, pad) {
  if (g.phase !== "input" || g.over) return null;
  const ok = Number(g.notes[g.idx]) === pad;
  g.ev.push({ t: "press", pad, ok });
  if (!ok) { fault(g, pad); return false; }
  g.idx++; g.idle = 0;
  if (g.idx >= g.L) {
    g.score = g.L;
    g.ev.push({ t: "good", L: g.L });
    if (g.L >= MAXLEN) { g.over = true; g.phase = "over"; g.ev.push({ t: "over", won: true }); return true; }
    g.L++; g.phase = "good"; g.t = 0;
  }
  return true;
}
function fault(g, pad) {
  g.lives--;
  g.ev.push({ t: "bad", pad, want: Number(g.notes[g.idx]), lives: Math.max(0, g.lives) });
  g.phase = "bad"; g.t = 0; g.lit = -1;
}
export function update(g, dt) {
  if (g.over) return;
  g.t += dt;
  if (g.phase === "pause" && g.t >= PAUSE_MS) { g.phase = "show"; g.t = 0; g.idx = -1; }
  if (g.phase === "show") {
    const on = noteMs(g.speed, g.L), off = gapMs(g.speed, g.L), per = on + off;
    const i = Math.floor(g.t / per);
    if (i >= g.L) { g.phase = "input"; g.idx = 0; g.idle = 0; g.lit = -1; g.t = 0; g.ev.push({ t: "yourturn" }); return; }
    const lit = g.t - i * per < on ? Number(g.notes[i]) : -1;
    if (i !== g.idx) { g.idx = i; g.ev.push({ t: "note", pad: Number(g.notes[i]), ms: on }); }
    g.lit = lit;
  } else if (g.phase === "input") {
    g.idle += dt;
    if (g.idle >= IDLE_MS) { g.ev.push({ t: "slow" }); fault(g, -1); }
  } else if (g.phase === "good" && g.t >= GOOD_MS) { g.phase = "show"; g.t = 0; g.idx = -1; }
  else if (g.phase === "bad" && g.t >= BAD_MS) {
    if (g.lives <= 0) { g.over = true; g.phase = "over"; g.ev.push({ t: "over" }); }
    else { g.phase = "show"; g.t = 0; g.idx = -1; }
  }
}

// ------------------------------------------------ course
export function setup(players, settings, rng) {
  const lives = opt(settings, "lives"), speed = opt(settings, "speed");
  const s = raceSetup(players, settings, rng, opt(settings, "dur"), { lives, speed, notes: makeNotes(rng) },
    (r, level) => {
      // longueur où le robot se trompe, pour chacune de ses vies
      const [a, w] = { 1: [4, 4], 2: [7, 5], 3: [11, 7] }[level];
      const fails = [];
      for (let i = 0; i < lives; i++) fails.push(Math.max(2, a + r.int(w) - (speed === 3 ? 1 : 0)));
      return { fails, tap: { 1: 700, 2: 560, 3: 430 }[level] + r.int(120) };
    });
  return s;
}
export const toAct = raceToAct;
export const result = raceResult;
// borne : réussir une suite de longueur k prend au moins k × 250 ms
export function maxScore(s, ms) {
  let L = 0, t = 0;
  while (L < MAXLEN && t + (L + 1) * 250 <= ms) { L++; t += L * 250; }
  return L;
}
export const reduce = (s, pid, a) => raceReduce(s, pid, a, { maxScore });

export const roundMs = (speed, L, tap) => PAUSE_MS + L * (noteMs(speed, L) + gapMs(speed, L)) + L * tap + GOOD_MS;
export function botAt(s, pid, ms) {
  const b = s.bp[pid];
  let t = 0, L = 1, score = 0, life = 0;
  while (true) {
    const dt = roundMs(s.speed, L, b.tap);
    if (t + dt > ms) return { score, done: false };
    t += dt;
    if (L >= b.fails[life]) { life++; if (life >= b.fails.length) return { score, done: true }; }
    else { score = L; L++; if (L > MAXLEN) return { score, done: true }; }
  }
}
export function bot(s, pid) { return raceBot(s, pid, botAt); }
export const auto = raceAuto;
export const botDelay = raceDelay;
