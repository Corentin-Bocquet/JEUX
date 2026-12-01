import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/tupreferes.js";
import { apply } from "../js/engine.js";
import { TP_LIST, TP_THEMES } from "../js/data/tupreferes_dilemmes.js";
import { checkOptions, checkPlayouts, begin } from "./ambiance_common.mjs";

test("400 dilemmes valides, sans doublon", () => {
  assert.ok(TP_LIST.length >= 400);
  assert.equal(new Set(TP_LIST.map((x) => x.a + "|" + x.b)).size, TP_LIST.length);
  for (const x of TP_LIST) {
    assert.ok(x.a && x.b && x.a !== x.b && x.p >= 1 && x.p <= 9 && TP_THEMES.includes(x.c), x.a);
    assert.ok(!/\u2014|alcool|bière|\bivre\b|soûl/i.test(x.a + x.b), x.a);
  }
});

test("choix + prédiction de la majorité", () => {
  let s = begin(G, 3);
  assert.throws(() => apply(G, s, "p0", { type: "answer", v: "c", p: "a" }), /A ou B/);
  assert.throws(() => apply(G, s, "p0", { type: "answer", v: "a" }), /majorité/);
  s = apply(G, s, "p0", { type: "answer", v: "a", p: "a" });
  s = apply(G, s, "p1", { type: "answer", v: "a", p: "b" });
  s = apply(G, s, "p2", { type: "answer", v: "b", p: "a" });
  assert.equal(s.last.maj, "a");
  assert.deepEqual(s.last.pts, { p0: 2, p1: 0, p2: 2 });
  for (const p of s.ids) s = apply(G, s, p, { type: "next" });
  assert.equal(s.phase, "ans");
});

test("égalité parfaite : 1 point par prédiction ; mode foule", () => {
  let s = begin(G, 2);
  s = apply(G, s, "p0", { type: "answer", v: "a", p: "a" });
  s = apply(G, s, "p1", { type: "answer", v: "b", p: "a" });
  assert.equal(s.last.maj, null);
  assert.deepEqual(s.last.pts, { p0: 1, p1: 1 });
  let f = begin(G, 3, { score: "foule" });
  f = apply(G, f, "p0", { type: "answer", v: "b" });
  f = apply(G, f, "p1", { type: "answer", v: "b" });
  f = apply(G, f, "p2", { type: "answer", v: null });
  assert.deepEqual(f.last.pts, { p0: 2, p1: 2, p2: 0 });
});

test("options et modes", () => {
  checkOptions(G);
  const s = begin(G, 2, { theme: "Bouffe", rounds: 8 });
  for (const i of s.deck) assert.equal(G.item(i).c, "Bouffe");
});
test("parties complètes avec robots et délais", () => checkPlayouts(G));
