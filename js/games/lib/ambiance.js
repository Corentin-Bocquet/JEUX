// Mécanique commune des jeux d'ambiance (actionverite, jamais, susceptible, tupreferes) :
// pioche de cartes, réponses simultanées, votes, révélation puis « Suivant » pour tous.
// Logique pure : aucun DOM, ni Math.random, ni Date.now.
import { fail, rankByScore } from "../../engine.js";

// réglage choisi, ou le défaut si absent ou invalide
export function optValue(options, settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}
export const levelOf = (settings) => ([1, 2, 3].includes(Number(settings && settings.level)) ? Number(settings.level) : 2);

// état de base : une carte par manche, réponses en cours dans s.ans, « prêts » dans s.ready
export function baseState(players, settings, n) {
  const s = { ids: players.map((p) => p.id), n, ri: 0, phase: "", card: null, ans: {}, ready: {}, last: null, done: false, scores: {}, level: levelOf(settings) };
  for (const p of players) s.scores[p.id] = 0;
  return s;
}

// pioche : indices de pool mélangés, au plus n
export const draw = (rng, pool, n) => rng.shuffle(pool).slice(0, n);
// indices 0..len-1 qui passent le filtre
export function poolOf(list, keep = () => true) {
  const out = [];
  list.forEach((x, i) => { if (keep(x, i)) out.push(i); });
  return out;
}

// ---- réponses simultanées
export const waiting = (s, ids = s.ids) => ids.filter((id) => !(id in s.ans));
export function guard(s, pid) {
  if (s.done) fail("La partie est terminée");
  if (!s.ids.includes(pid)) fail("Tu ne joues pas dans cette partie");
}
export function record(s, pid, value) {
  if (pid in s.ans) fail("Tu as déjà répondu, attends les autres");
  s.ans[pid] = value;
  return !waiting(s).length;
}

// ---- révélation : chacun appuie sur « Suivant » (ou le délai le fait pour lui)
export const notReady = (s) => s.ids.filter((id) => !s.ready[id]);
export function readyUp(s, pid, a, next) {
  if (s.phase !== "reveal") fail("Ce n'est pas le moment");
  if (!a || a.type !== "next") fail("Appuie sur Suivant");
  if (s.ready[pid]) fail("Tu es déjà prêt");
  s.ready[pid] = 1;
  if (!notReady(s).length) {
    s.ready = {};
    s.ri++;
    if (s.ri >= s.n) { s.done = true; s.phase = "end"; }
    else next(s);
  }
  return s;
}

// ---- votes
export function tally(values) {
  const c = {};
  for (const v of values) if (v != null) c[v] = (c[v] || 0) + 1;
  return c;
}
// choix en tête (plusieurs en cas d'égalité) et leur nombre de voix
export function top(counts) {
  let max = 0;
  for (const k in counts) max = Math.max(max, counts[k]);
  return { max, keys: max ? Object.keys(counts).filter((k) => counts[k] === max) : [] };
}

export function finalResult(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.scores[id] }))) };
}

// ---- robots
// tirage pondéré : weights = [w0, w1, ...] -> indice
export function weighted(rng, weights) {
  const tot = weights.reduce((a, b) => a + Math.max(0, b), 0);
  if (tot <= 0) return rng.int(weights.length);
  let x = rng.next() * tot;
  for (let i = 0; i < weights.length; i++) { x -= Math.max(0, weights[i]); if (x < 0) return i; }
  return weights.length - 1;
}
// délai de réflexion : [min, max] en ms, plus rapide pour les robots forts
export function think(s, rng, lo, hi) {
  const k = { 1: 1.25, 2: 1, 3: 0.8 }[s.level] || 1;
  return Math.round((lo + rng.next() * (hi - lo)) * k);
}
// probabilité (0..1) bruitée, bornée
export const clamp01 = (x) => Math.max(0.02, Math.min(0.98, x));
