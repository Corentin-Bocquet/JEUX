import { fail } from "../engine.js";
import * as A from "./lib/ambiance.js";
import { AV_ACTIONS, AV_VERITES, AV_BOT } from "../data/actionverite_cartes.js";

export const meta = {
  id: "actionverite", name: "Action ou vérité", cat: "Soirée", min: 2, max: 8, turnTime: 60,
  color: "#E11D48", desc: "Choisis Action ou Vérité, relève le défi et convaincs les autres de le valider.",
  rules: [
    "Chacun son tour, tu choisis Action ou Vérité, puis une carte s'affiche.",
    "Vérité : tape ta réponse. Action : fais-la (sur place ou face caméra), puis appuie sur « C'est fait ».",
    "Les autres votent : validé ou pas convaincu. À égalité, c'est validé.",
    "Validé : +1 point par niveau pour une vérité, +2 par niveau pour une action (Soft 1, Fun 2, Audacieux 3).",
    "Un joker « Passer » change la carte. Sans joker, tu peux toujours passer, mais sans point.",
    "Après le dernier tour, le plus gros score gagne.",
  ],
};

export const options = [
  { key: "rounds", label: "Tours", icon: "🔁", values: [[1, "1", "Express"], [2, "2"], [3, "3", "Standard"], [5, "5", "Longue"]], def: 3 },
  { key: "lvl", label: "Niveau", icon: "🌶️", values: [[0, "Progressif", "Ça monte doucement"], [1, "Soft", "Tout en douceur"], [2, "Fun", "Ça pique un peu"], [3, "Audacieux", "Mais correct"]], def: 0 },
  { key: "jokers", label: "Jokers", icon: "🃏", values: [[0, "Aucun"], [1, "1"], [2, "2", "Standard"], [3, "3", "Tranquille"]], def: 2 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎲", desc: "3 tours chacun, du soft à l'audacieux, 2 jokers.", set: { rounds: 3, lvl: 0, jokers: 2 } },
  { id: "douceur", name: "Tout doux", emoji: "🧸", desc: "Cartes soft et 3 jokers : idéal pour se lancer.", set: { rounds: 2, lvl: 1, jokers: 3 } },
  { id: "audace", name: "Audacieux", emoji: "🔥", desc: "Que des cartes audacieuses (mais correctes), 1 seul joker.", set: { rounds: 3, lvl: 3, jokers: 1 } },
  { id: "express", name: "Express", emoji: "⚡", desc: "Un tour chacun en mode fun.", set: { rounds: 1, lvl: 2, jokers: 1 } },
];
const opt = (s, k) => A.optValue(options, s, k);

export const card = (k, i) => (k === "a" ? AV_ACTIONS[i] : AV_VERITES[i]);
export const pointsFor = (k, lvl) => (k === "a" ? 2 : 1) * lvl;

export function setup(players, settings, rng) {
  const s = A.baseState(players, settings, opt(settings, "rounds") * players.length);
  s.lvl = opt(settings, "lvl");
  s.cur = 0; s.k = null; s.text = ""; s.phase = "pick";
  s.jok = {}; for (const p of players) s.jok[p.id] = opt(settings, "jokers");
  s.dk = {}; s.dp = {};
  for (const k of ["a", "v"]) for (const l of [1, 2, 3]) {
    s.dk[k + l] = rng.shuffle(A.poolOf(k === "a" ? AV_ACTIONS : AV_VERITES, (x) => x.l === l));
    s.dp[k + l] = 0;
  }
  return s;
}

// niveau du tour en cours (progressif : soft, puis fun, puis audacieux)
export const levelNow = (s) => s.lvl || Math.min(3, 1 + Math.floor((3 * s.ri) / s.n));
export const curId = (s) => s.ids[s.cur];

function drawCard(s) {
  const key = s.k + levelNow(s);
  const d = s.dk[key];
  s.card = d[s.dp[key] % d.length];
  s.dp[key]++;
}

function close(s, ok, extra) {
  const lvl = levelNow(s);
  const pts = ok ? pointsFor(s.k, lvl) : 0;
  s.scores[curId(s)] += pts;
  s.last = { who: curId(s), k: s.k, card: s.card, lvl, text: s.text, votes: s.ans, ok: ok ? 1 : 0, pts, ...extra };
  s.ans = {};
  s.phase = "reveal";
}

function nextTurn(s) {
  s.cur = (s.cur + 1) % s.ids.length;
  s.k = null; s.card = null; s.text = ""; s.phase = "pick";
}

export function toAct(s) {
  if (s.done) return [];
  if (s.phase === "pick" || s.phase === "do") return [curId(s)];
  if (s.phase === "vote") return A.waiting(s, s.ids.filter((id) => id !== curId(s)));
  if (s.phase === "reveal") return A.notReady(s);
  return [];
}

export function reduce(s, pid, a) {
  A.guard(s, pid);
  if (!a || typeof a.type !== "string") fail("Action inconnue");
  if (s.phase === "reveal") return A.readyUp(s, pid, a, nextTurn);
  if (s.phase === "pick" || s.phase === "do") {
    if (pid !== curId(s)) fail("Ce n'est pas ton tour");
    if (s.phase === "pick") {
      if (a.type !== "pick" || !["a", "v"].includes(a.k)) fail("Choisis Action ou Vérité");
      s.k = a.k; drawCard(s); s.phase = "do";
      return s;
    }
    if (a.type === "pass") {
      if (!(s.jok[pid] > 0)) fail("Plus de joker : tu peux passer sans point");
      s.jok[pid]--; drawCard(s);
      return s;
    }
    if (a.type === "skip") { close(s, false, { skip: 1 }); return s; }
    if (a.type !== "done") fail("Action inconnue");
    if (s.k === "v") {
      const t = typeof a.text === "string" ? a.text.replace(/\s+/g, " ").trim() : "";
      if (!t) fail("Écris ta réponse avant de valider");
      s.text = t.slice(0, 200);
    }
    if (s.ids.length < 2) { close(s, true); return s; }
    s.phase = "vote"; s.ans = {};
    return s;
  }
  if (s.phase === "vote") {
    if (pid === curId(s)) fail("Les autres votent pour toi");
    if (a.type !== "vote" || typeof a.ok !== "boolean") fail("Vote validé ou pas convaincu");
    A.record(s, pid, a.ok);
    if (!toAct(s).length) {
      const v = Object.values(s.ans);
      const yes = v.filter((x) => x).length;
      close(s, yes >= v.length - yes);
    }
    return s;
  }
  fail("Ce n'est pas le moment");
}

export const result = A.finalResult;

export function bot(s, pid, rng) {
  if (s.phase === "reveal") return { type: "next" };
  if (s.phase === "pick") return { type: "pick", k: A.weighted(rng, [55, 45]) === 0 ? "a" : "v" };
  if (s.phase === "do") {
    if (s.jok[pid] > 0 && rng.next() < 0.08) return { type: "pass" };
    if (s.k === "v") return { type: "done", text: rng.pick(AV_BOT[card("v", s.card).k]) };
    return { type: "done" };
  }
  if (s.phase === "vote") {
    // vote crédible : une vérité trop courte convainc moins
    const short = s.k === "v" && s.text.length < 8;
    return { type: "vote", ok: rng.next() < (short ? 0.55 : 0.85) };
  }
  return null;
}

// temps écoulé : tirage au hasard, défi non relevé, vote bienveillant
export function auto(s, pid, rng) {
  if (s.phase === "do") return { type: "skip" };
  if (s.phase === "vote") return { type: "vote", ok: true };
  return bot(s, pid, rng);
}

export function botDelay(s, pid, rng) {
  if (s.phase === "pick") return A.think(s, rng, 1200, 2400);
  if (s.phase === "do") return A.think(s, rng, s.k === "v" ? 3500 : 3000, 6000);
  if (s.phase === "vote") return A.think(s, rng, 1300, 3200);
  return A.think(s, rng, 2200, 4200);
}
