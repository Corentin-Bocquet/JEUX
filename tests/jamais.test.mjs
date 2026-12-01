import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/jamais.js";
import { apply } from "../js/engine.js";
import { JN_LIST, JN_THEMES } from "../js/data/jamais_phrases.js";
import { checkOptions, checkPlayouts, begin } from "./ambiance_common.mjs";

test("400 phrases valides, sans doublon", () => {
  assert.ok(JN_LIST.length >= 400);
  assert.equal(new Set(JN_LIST.map((x) => x.t)).size, JN_LIST.length);
  for (const x of JN_LIST) {
    assert.ok(x.p >= 1 && x.p <= 9 && JN_THEMES.includes(x.c), x.t);
    assert.ok(/^[a-zéèêàâîôûç]/.test(x.t) && !/[.?!]$/.test(x.t), x.t);
    assert.ok(!/\u2014|alcool|bière|\bivre\b|soûl/i.test(x.t), x.t);
  }
});

test("réponses simultanées, révélation et points", () => {
  let s = begin(G, 3);
  assert.deepEqual(G.toAct(s), ["p0", "p1", "p2"]);
  assert.throws(() => apply(G, s, "p0", { type: "answer", v: true, g: 4 }), /entre 0 et 3/);
  assert.throws(() => apply(G, s, "p0", { type: "answer", v: "oui", g: 1 }), /Moi si/);
  s = apply(G, s, "p0", { type: "answer", v: true, g: 2 });
  assert.throws(() => apply(G, s, "p0", { type: "answer", v: true, g: 2 }), /déjà/);
  s = apply(G, s, "p1", { type: "answer", v: true, g: 1 });
  s = apply(G, s, "p2", { type: "answer", v: false, g: 0 });
  assert.equal(s.phase, "reveal");
  assert.equal(s.last.count, 2);
  assert.deepEqual(s.last.pts, { p0: 3, p1: 1, p2: 0 });
  assert.throws(() => apply(G, s, "p0", { type: "answer", v: true, g: 1 }), /Suivant/);
  for (const p of ["p0", "p1", "p2"]) s = apply(G, s, p, { type: "next" });
  assert.equal(s.ri, 1); assert.equal(s.phase, "ans");
});

test("pari exact et absence de réponse", () => {
  let s = begin(G, 2, { bet: "exact" });
  s = apply(G, s, "p0", { type: "answer", v: true, g: 2 });
  s = apply(G, s, "p1", { type: "answer", v: null });
  assert.equal(s.last.count, 1);
  assert.deepEqual(s.last.pts, { p0: 0, p1: 0 });
});

test("thème, options et modes", () => {
  checkOptions(G);
  const s = begin(G, 4, { theme: "Cuisine", rounds: 20 });
  assert.equal(s.deck.length, 20);
  for (const i of s.deck) assert.equal(G.item(i).c, "Cuisine");
  const d = begin(G, 4, { theme: "??", rounds: 3, bet: 1, anon: "x" });
  assert.equal(d.theme, ""); assert.equal(d.n, 12); assert.equal(d.bet, "proche"); assert.equal(d.anon, false);
});

test("robots : les forts devinent mieux", () => {
  const avg = (level) => {
    let tot = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { st } = playoutLevel(level, seed);
      tot += Object.values(st.scores).reduce((a, b) => a + b, 0);
    }
    return tot;
  };
  assert.ok(avg(3) > avg(1));
});
import { playout } from "./harness.mjs";
const playoutLevel = (level, seed) => playout(G, 6, seed, { settings: { level } });

test("parties complètes avec robots et délais", () => checkPlayouts(G));
