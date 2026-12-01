import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/actionverite.js";
import { apply } from "../js/engine.js";
import { AV_ACTIONS, AV_VERITES, AV_BOT } from "../js/data/actionverite_cartes.js";
import { checkOptions, checkPlayouts, begin } from "./ambiance_common.mjs";

test("cartes : 250 actions, 250 vérités, 3 niveaux, sans doublon", () => {
  assert.ok(AV_ACTIONS.length >= 250 && AV_VERITES.length >= 250);
  for (const l of [1, 2, 3]) {
    assert.ok(AV_ACTIONS.filter((x) => x.l === l).length >= 80);
    assert.ok(AV_VERITES.filter((x) => x.l === l).length >= 80);
  }
  const all = [...AV_ACTIONS, ...AV_VERITES].map((x) => x.t);
  assert.equal(new Set(all).size, all.length);
  for (const v of AV_VERITES) assert.ok(AV_BOT[v.k], v.t);
  for (const t of all) { assert.ok(t.length > 10 && t.length < 130, t); assert.ok(!/\u2014|alcool|bière|\bivre\b|soûl/i.test(t), t); }
});

test("tour complet : choix, vérité tapée, vote, points", () => {
  let s = begin(G, 3, { lvl: 2, jokers: 1 });
  assert.deepEqual(G.toAct(s), ["p0"]);
  assert.throws(() => apply(G, s, "p1", { type: "pick", k: "v" }), /pas ton tour/);
  assert.throws(() => apply(G, s, "p0", { type: "pick", k: "x" }), /Action ou Vérité/);
  s = apply(G, s, "p0", { type: "pick", k: "v" });
  assert.equal(s.phase, "do");
  assert.equal(G.card("v", s.card).l, 2);
  assert.throws(() => apply(G, s, "p0", { type: "done", text: "   " }), /réponse/);
  const c1 = s.card;
  s = apply(G, s, "p0", { type: "pass" });
  assert.notEqual(s.card, c1);
  assert.equal(s.jok.p0, 0);
  assert.throws(() => apply(G, s, "p0", { type: "pass" }), /Plus de joker/);
  s = apply(G, s, "p0", { type: "done", text: "  Des  pâtes  " });
  assert.equal(s.text, "Des pâtes");
  assert.deepEqual(G.toAct(s).sort(), ["p1", "p2"]);
  assert.throws(() => apply(G, s, "p0", { type: "vote", ok: true }), /autres/);
  s = apply(G, s, "p1", { type: "vote", ok: true });
  assert.throws(() => apply(G, s, "p1", { type: "vote", ok: true }), /déjà/);
  s = apply(G, s, "p2", { type: "vote", ok: false });
  // égalité = validé, vérité niveau 2 = 2 points
  assert.equal(s.phase, "reveal");
  assert.equal(s.last.ok, 1);
  assert.equal(s.scores.p0, 2);
  for (const p of ["p0", "p1", "p2"]) s = apply(G, s, p, { type: "next" });
  assert.equal(s.phase, "pick");
  assert.deepEqual(G.toAct(s), ["p1"]);
  // action refusée par la majorité : 0 point
  s = apply(G, s, "p1", { type: "pick", k: "a" });
  s = apply(G, s, "p1", { type: "done" });
  s = apply(G, s, "p0", { type: "vote", ok: false });
  s = apply(G, s, "p2", { type: "vote", ok: false });
  assert.equal(s.last.ok, 0);
  assert.equal(s.scores.p1, 0);
});

test("passer sans joker : pas de point, pas de vote", () => {
  let s = begin(G, 2, { jokers: 0, lvl: 3 });
  s = apply(G, s, "p0", { type: "pick", k: "a" });
  s = apply(G, s, "p0", { type: "skip" });
  assert.equal(s.phase, "reveal");
  assert.equal(s.last.skip, 1);
  assert.equal(s.scores.p0, 0);
  assert.equal(G.pointsFor("a", 3), 6);
  assert.equal(G.pointsFor("v", 1), 1);
});

test("niveau progressif et fin de partie", () => {
  let s = begin(G, 2, { rounds: 3, lvl: 0 });
  assert.equal(s.n, 6);
  const lv = [];
  while (!s.result) {
    lv.push(G.levelNow(s));
    const p = G.toAct(s)[0];
    s = apply(G, s, p, { type: "pick", k: "a" });
    s = apply(G, s, p, { type: "done" });
    s = apply(G, s, G.toAct(s)[0], { type: "vote", ok: true });
    for (const q of ["p0", "p1"]) s = apply(G, s, q, { type: "next" });
  }
  assert.deepEqual(lv, [1, 1, 2, 2, 3, 3]);
  assert.equal(s.scores.p0, 2 + 4 + 6);
  assert.equal(s.result.ranking[0].rank, 1);
});

test("options, modes, réglages invalides", () => {
  checkOptions(G);
  const s = begin(G, 3, { rounds: 99, lvl: "x", jokers: -1 });
  assert.equal(s.n, 9); assert.equal(s.lvl, 0); assert.equal(s.jok.p0, 2);
});

test("parties complètes avec robots et délais", () => checkPlayouts(G));
