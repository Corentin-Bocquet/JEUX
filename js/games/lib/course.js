// Course commune aux jeux solo devenus multijoueurs (2048, démineur, labyrinthe, puzzle) :
// même départ pour tous, chacun joue sa partie, chrono global, abandon, classement.
// Logique pure : aucun DOM, ni Math.random, ni Date.now (le temps vient de action.now).
import { fail } from "../../engine.js";

// valeur d'un réglage, ou le défaut si absente ou invalide
export function opt(options, settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}
export const levelOf = (settings) => ([1, 2, 3].includes(settings && settings.level) ? settings.level : 2);

// petite empreinte entière reproductible (graine dérivée)
export function mix(a, b) {
  let x = (Math.imul((a >>> 0) ^ 0x85ebca6b, 0x9e3779b1) + Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12;
  return x >>> 0;
}

// État commun : ids, p[id] = { st, t, ... }, limit (secondes, 0 = sans limite), t0 (début de la manche,
// sinon startedAt du moteur), done, endBy ("time" | "all" | "goal"), fin (nombre d'arrivés).
// st : "play" en jeu, "won" arrivé, "out" abandon, "dead" éliminé, "stuck" bloqué, "time" temps écoulé.
export function raceState(players, limit, perPlayer) {
  const p = {};
  for (const pl of players) p[pl.id] = { st: "play", t: 0, ...perPlayer(pl) };
  return { ids: players.map((x) => x.id), p, limit, t0: 0, done: false, endBy: null, fin: 0, last: null };
}

export const startOf = (s) => s.t0 || s.startedAt || 0;
export const deadline = (s) => (s.limit > 0 ? startOf(s) + s.limit * 1000 : Infinity);
export const elapsed = (s, now) => Math.max(0, (now || 0) - startOf(s));
export const racers = (s) => (s.done ? [] : s.ids.filter((id) => s.p[id].st === "play"));
export const isPlaying = (s, id) => !s.done && !!s.p[id] && s.p[id].st === "play";

// un joueur termine sa course (st = "won" : arrivé, avec sa place)
export function stopPlayer(s, pid, now, st, extraMs = 0) {
  const P = s.p[pid];
  P.st = st;
  P.t = elapsed(s, now) + extraMs;
  if (st === "won") P.pl = ++s.fin;
}

export function endRace(s, by) {
  s.done = true; s.endBy = by;
  for (const id of s.ids) if (s.p[id].st === "play" && by === "time") s.p[id].st = "time";
}

// fin de course quand plus personne ne joue
export function settle(s, now, onEnd = endRace) {
  if (!s.done && !s.ids.some((id) => s.p[id].st === "play")) onEnd(s, "all", now);
}

// Prélude commun de reduce. Renvoie true si l'action est entièrement traitée
// (temps écoulé, tic d'horloge, abandon), false si le jeu doit la traiter lui-même.
export function gate(s, pid, a, onEnd = endRace) {
  if (!s.ids.includes(pid)) fail("Tu ne joues pas");
  if (s.done) fail("La partie est terminée");
  const now = a.now || 0;
  if (now >= deadline(s)) { onEnd(s, "time", now); return true; }
  if (a.type === "tick") return true;
  const P = s.p[pid];
  if (P.st !== "play") fail("Tu as fini ta course");
  if (a.type === "giveup") {
    stopPlayer(s, pid, now, "out");
    s.last = { id: pid, t: "out" };
    settle(s, now, onEnd);
    return true;
  }
  return false;
}

// Classement : clés comparées dans l'ordre (plus petit = mieux) ; clés égales = même rang.
export function rankKeys(ids, keyOf, scoreOf) {
  const e = ids.map((id) => ({ id, k: keyOf(id), score: scoreOf(id) }));
  const cmp = (a, b) => { for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return a.k[i] - b.k[i]; return 0; };
  e.sort(cmp);
  let rank = 0;
  return e.map((x, i) => {
    if (i === 0 || cmp(x, e[i - 1]) !== 0) rank = i + 1;
    return { id: x.id, rank, score: x.score };
  });
}

// classement d'une course : les arrivés d'abord (selon wonKey), puis les autres selon leur progression
export function rankRace(s, { wonKey = (id) => [s.p[id].t], prog, score }) {
  return rankKeys(s.ids, (id) => (s.p[id].st === "won" ? [0, ...wonKey(id)] : [1, -prog(id)]), score);
}

// le robot / le délai dépassé : simple tic d'horloge
export const tick = () => ({ type: "tick" });

export const fmtTime = (ms) => {
  const t = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
