// Course d'arcade commune à Blocs, Snake et Mémoire des couleurs.
// La partie tourne localement dans la vue (même graine pour tous) ; l'état partagé ne garde que
// le score de chacun, envoyé par petites actions { type: "progress" | "end", score } et vérifié ici
// (entier, jamais en baisse, borné par le temps écoulé). Fin quand tout le monde a fini ou au temps limite.
// Logique pure : aucun DOM, ni Math.random, ni Date.now (le temps vient de action.now).
import { fail, rankByScore } from "../../engine.js";

export const COUNTDOWN = 3000; // 3, 2, 1, partez !
export const GRACE = 4000;     // délai laissé après la fin du temps pour envoyer son dernier score
export const SLACK = 30000;    // tolérance d'horloge entre appareils dans la borne de plausibilité

export function opt(options, settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}
export const levelOf = (settings) => ([1, 2, 3].includes(settings && settings.level) ? settings.level : 2);

// état commun ; extra = champs propres au jeu ; plan(rng) = profil d'un robot
export function raceSetup(players, settings, rng, dur, extra, plan) {
  const p = {}, bp = {};
  const level = levelOf(settings);
  for (const pl of players) {
    p[pl.id] = { sc: 0, st: "play" };
    if (pl.bot) bp[pl.id] = plan(rng, level);
  }
  return { ids: players.map((x) => x.id), p, bp, level, dur, seed: rng.int(4294967296), clock: 0, done: false, ...extra };
}

export const t0 = (s) => (s.startedAt || 0) + COUNTDOWN;
export const deadline = (s) => t0(s) + s.dur * 1000;
// temps de jeu écoulé (ms), borné à la durée de la course
export const played = (s, now) => Math.max(0, Math.min(now || 0, deadline(s)) - t0(s));
export const toAct = (s) => (s.done ? [] : s.ids.filter((id) => s.p[id].st === "play"));

function finish(s) {
  s.done = true;
  for (const id of s.ids) if (s.p[id].st === "play") s.p[id].st = "time";
}

// G : { maxScore(s, ms), extra(s, P, a, ms) } ; extra vérifie et range les champs en plus (lignes...)
export function raceReduce(s, pid, a, G) {
  if (!s.ids.includes(pid)) fail("Tu ne joues pas");
  const now = a.now || 0;
  if (now > s.clock) s.clock = now;
  const P = s.p[pid];
  if (a.type === "progress" || a.type === "end") {
    if (P.st !== "play") fail("Tu as déjà fini");
    const sc = a.score;
    if (!Number.isInteger(sc) || sc < 0) fail("Score invalide");
    if (sc < P.sc) fail("Le score ne peut pas baisser");
    const ms = Math.min(Math.max(0, now - t0(s)), s.dur * 1000) + SLACK;
    if (sc > G.maxScore(s, ms)) fail("Score impossible");
    if (G.extra) G.extra(s, P, a, ms);
    P.sc = sc;
    if (a.type === "end") { P.st = "end"; P.t = played(s, now); }
  } else if (a.type !== "tick") fail("Action inconnue");
  if (!toAct(s).length || (s.startedAt && now >= deadline(s) + GRACE)) finish(s);
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.p[id].sc }))) };
}

// robot : botAt(s, pid, ms) = { score, done, ...champs en plus } selon son profil et le temps écoulé.
// Le temps vient de la dernière action vue (s.clock) : chaque coup des robots fait avancer l'horloge.
// Un joueur parti (pas un robot) termine avec son score actuel.
export function raceBot(s, pid, botAt) {
  const P = s.p[pid];
  if (s.done || P.st !== "play") return null;
  if (!s.bp[pid]) return { type: "end", score: P.sc };
  const ms = played(s, s.clock);
  const b = botAt(s, pid, ms);
  const over = s.startedAt && s.clock >= deadline(s);
  const { score, done, ...more } = b;
  return { type: done || over ? "end" : "progress", score: Math.max(P.sc, score), ...more };
}
export const raceAuto = () => ({ type: "tick" });
export function raceDelay(s, pid, rng) {
  return ({ 1: 3000, 2: 2500, 3: 2000 }[s.level] || 2500) * (0.8 + rng.next() * 0.4);
}

export const fmtClock = (ms) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
};
