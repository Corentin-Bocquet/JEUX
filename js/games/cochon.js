// Course à 100 : lance le dé autant que tu veux, un 1 fait tout perdre. Logique pure.
import { fail, rankByScore, rng as mkRng } from "../engine.js";
import { rollN, levelOf, optOf } from "./lib/des.js";

export const meta = {
  id: "cochon", name: "Course à 100", cat: "Casino", min: 2, max: 8, turnTime: 30,
  color: "#EC4899", desc: "Pousse ta chance au dé, mais gare au 1 qui efface tout ton tour.",
  rules: [
    "À ton tour, lance le dé autant de fois que tu veux : chaque lancer s'ajoute à ta cagnotte du tour.",
    "Si tu fais 1, tu perds la cagnotte du tour et la main passe.",
    "Appuie sur « Je garde » pour mettre ta cagnotte à l'abri dans ton score.",
    "Le premier à atteindre l'objectif (100 points en classique) gagne.",
    "Avec 2 dés : un seul 1 fait perdre le tour, un double 1 remet ton score total à zéro.",
    "Option « Tour complet » : quand quelqu'un atteint l'objectif, les autres jouent encore une fois pour tenter de le dépasser.",
  ],
};

export const options = [
  { key: "target", label: "Objectif", icon: "🏁", values: [[50, "50", "Rapide"], [100, "100", "Classique"], [150, "150", "Long"]], def: 100 },
  { key: "dice", label: "Dés", icon: "🎲", values: [[1, "1 dé", "Classique"], [2, "2 dés", "Double 1 = zéro"]], def: 1 },
  { key: "finish", label: "Fin", icon: "⏱️", values: [["direct", "Immédiate", "Premier arrivé"], ["tour", "Tour complet", "Dernière chance"]], def: "direct" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🐷", desc: "Un dé, premier à 100 points.", set: { target: 100, dice: 1, finish: "direct" } },
  { id: "express", name: "Express", emoji: "⚡", desc: "Un dé, premier à 50 : parfait pour une pause.", set: { target: 50, dice: 1, finish: "direct" } },
  { id: "deuxdes", name: "Deux dés", emoji: "🎲", desc: "Deux dés, ça monte vite, mais le double 1 remet tout à zéro.", set: { target: 100, dice: 2, finish: "direct" } },
  { id: "derniere", name: "Dernière chance", emoji: "🔥", desc: "Quand quelqu'un atteint 100, chacun a un dernier tour pour le battre.", set: { target: 100, dice: 1, finish: "tour" } },
];

export function setup(players, settings, rng) {
  const order = rng.shuffle(players.map((p) => p.id));
  return {
    order, cur: 0, scores: Object.fromEntries(order.map((id) => [id, 0])), pot: 0, nRolls: 0,
    dice: Array(optOf(options, settings, "dice")).fill(6), rollId: 0, bust: 0,
    target: optOf(options, settings, "target"), nd: optOf(options, settings, "dice"), finish: optOf(options, settings, "finish"),
    level: levelOf(settings), last: null, lastTurn: null, done: false, turns: 0,
  };
}

export const toAct = (s) => (s.done ? [] : [s.order[s.cur]]);

function nextTurn(s) {
  s.pot = 0;
  s.nRolls = 0;
  s.turns++;
  if (s.lastTurn) {
    s.lastTurn = s.lastTurn.filter((id) => id !== s.order[s.cur]);
    if (!s.lastTurn.length) { s.done = true; return; }
    s.cur = s.order.indexOf(s.lastTurn[0]);
    return;
  }
  s.cur = (s.cur + 1) % s.order.length;
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  if (a.type === "roll") {
    const r = mkRng(a.seed || 1);
    s.dice = rollN(r, s.nd);
    s.rollId++;
    s.nRolls++;
    const ones = s.dice.filter((d) => d === 1).length;
    if (ones === 0) {
      s.pot += s.dice.reduce((t, x) => t + x, 0);
      s.bust = 0;
      s.last = { id: pid, t: "roll" };
      return s;
    }
    if (ones >= 2) {
      s.last = { id: pid, t: "zero", lost: s.pot + s.scores[pid] };
      s.scores[pid] = 0;
      s.bust = 2;
    } else {
      s.last = { id: pid, t: "bust", lost: s.pot };
      s.bust = 1;
    }
    nextTurn(s);
    return s;
  }
  if (a.type === "hold") {
    if (s.pot <= 0) fail("Lance d'abord le dé");
    s.scores[pid] += s.pot;
    s.last = { id: pid, t: "hold", pts: s.pot, total: s.scores[pid] };
    s.bust = 0;
    if (s.scores[pid] >= s.target && !s.lastTurn) {
      if (s.finish === "tour") {
        const n = s.order.length;
        s.lastTurn = Array.from({ length: n - 1 }, (_, k) => s.order[(s.cur + 1 + k) % n]);
      } else { s.done = true; return s; }
    }
    nextTurn(s);
    return s;
  }
  fail("Action inconnue");
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.order.map((id) => ({ id, score: s.scores[id] }))) };
}

// ------------------------------------------------ robots
// Seuil de mise à l'abri : environ 20 points avec 1 dé (gain espéré positif tant que la cagnotte < 20),
// environ 18 avec 2 dés. Le robot fort s'adapte à l'écart et fonce quand un adversaire va gagner.
export function holdAt(s, pid, level) {
  const me = s.scores[pid];
  const need = s.target - me;
  const best = Math.max(...s.order.filter((id) => id !== pid).map((id) => s.scores[id]));
  let t = s.nd === 2 ? 18 : 20;
  if (s.nd === 2) t -= Math.min(6, Math.floor(me / 25)); // le double 1 menace aussi le score acquis
  if (level === 1) return Math.min(need, 12);
  if (level >= 3) {
    t += Math.max(-6, Math.min(8, Math.round((best - me) / 10)));
    if (best >= s.target - 12 && !s.lastTurn) t = Math.max(t, need); // l'adversaire va gagner : on fonce
  }
  if (s.lastTurn) return Math.max(1, best + 1 - me); // dernier tour : il faut dépasser le meneur
  return Math.max(1, Math.min(t, need));
}

export function bot(s, pid) {
  if (s.pot === 0) return { type: "roll" };
  if (s.lastTurn && s.scores[pid] + s.pot > Math.max(...s.order.filter((id) => id !== pid).map((id) => s.scores[id]))) return { type: "hold" };
  return s.pot >= holdAt(s, pid, s.level) ? { type: "hold" } : { type: "roll" };
}
export function auto(s) { return s.pot > 0 ? { type: "hold" } : { type: "roll" }; }
export function botDelay(s) { return s.pot === 0 && s.last && s.last.t !== "roll" ? 1300 : 700; }
