import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/susceptible.js";
import { apply } from "../js/engine.js";
import { SU_LIST, SU_THEMES } from "../js/data/susceptible_questions.js";
import { checkOptions, checkPlayouts, begin } from "./ambiance_common.mjs";
import { playout } from "./harness.mjs";

test("400 questions valides, sans doublon", () => {
  assert.ok(SU_LIST.length >= 400);
  assert.equal(new Set(SU_LIST.map((x) => x.t)).size, SU_LIST.length);
  for (const x of SU_LIST) {
    assert.ok(SU_THEMES.includes(x.c) && x.t.length > 4 && !/[.?!]$/.test(x.t), x.t);
    assert.ok(!/\u2014|alcool|bière|\bivre\b|soûl/i.test(x.t), x.t);
  }
});

test("votes, majorité, vote pour soi interdit", () => {
  let s = begin(G, 4);
  assert.throws(() => apply(G, s, "p0", { type: "vote", t: "p0" }), /pour toi/);
  assert.throws(() => apply(G, s, "p0", { type: "vote", t: "zz" }), /existe/);
  s = apply(G, s, "p0", { type: "vote", t: "p1" });
  s = apply(G, s, "p1", { type: "vote", t: "p2" });
  s = apply(G, s, "p2", { type: "vote", t: "p1" });
  s = apply(G, s, "p3", { type: "vote", t: "p2" });
  // égalité p1 / p2 à 2 voix : tous ceux qui ont voté pour l'un d'eux marquent
  assert.deepEqual(s.last.win.sort(), ["p1", "p2"]);
  assert.deepEqual(s.last.pts, { p0: 1, p1: 1, p2: 1, p3: 1 });
  for (const p of s.ids) s = apply(G, s, p, { type: "next" });
  s = apply(G, s, "p0", { type: "vote", t: "p1" });
  s = apply(G, s, "p1", { type: "vote", t: "p2" });
  s = apply(G, s, "p2", { type: "vote", t: "p3" });
  s = apply(G, s, "p3", { type: "vote", t: "p0" });
  assert.deepEqual(s.last.win, []);
  assert.equal(s.scores.p0, 1);
});

test("mode élu : une voix reçue = un point, vote pour soi permis", () => {
  let s = begin(G, 3, { score: "elu", self: true });
  s = apply(G, s, "p0", { type: "vote", t: "p0" });
  s = apply(G, s, "p1", { type: "vote", t: "p0" });
  s = apply(G, s, "p2", { type: "vote", t: null });
  assert.deepEqual(s.last.pts, { p0: 2, p1: 0, p2: 0 });
});

test("titres de fin : un par joueur", () => {
  const { st } = playout(G, 6, 3, { settings: { rounds: 12 } });
  const t = G.titles(st);
  assert.deepEqual(Object.keys(t).sort(), st.ids.slice().sort());
  for (const id of st.ids) assert.ok(t[id].t && t[id].e);
  assert.equal(new Set(Object.values(t).map((x) => x.t)).size, 6);
});

test("robots : votes cohérents (une majorité se dégage souvent)", () => {
  let maj = 0, tot = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const { st } = playout(G, 6, seed, { settings: { level: 3 } });
    for (const h of st.hist) { tot++; if (Math.max(...Object.values(Object.values(h.v).reduce((c, v) => ((c[v] = (c[v] || 0) + 1), c), {}))) >= 3) maj++; }
  }
  assert.ok(maj / tot > 0.4, maj / tot);
});

test("options et modes", () => checkOptions(G));
test("parties complètes avec robots et délais", () => checkPlayouts(G));
