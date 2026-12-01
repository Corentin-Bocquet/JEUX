import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/mimes.js";
import { MOTS } from "../js/data/mimes_mots.js";
import { start, apply } from "../js/engine.js";
import { bannedHit, squash } from "../js/games/lib/devinette.js";
import { common } from "./devinette_common.mjs";

common(G);
const P = ["a", "b", "c"].map((id) => ({ id, name: id }));

test("données : mots uniques, indices sans le mot", () => {
  assert.ok(MOTS.length >= 150);
  const seen = new Set();
  for (const m of MOTS) {
    assert.ok(!seen.has(squash(m.word)), m.word); seen.add(squash(m.word));
    assert.ok([1, 2].includes(m.lv) && m.cat && m.hints.length === 2, m.word);
    for (const t of [m.cat, ...m.hints]) assert.equal(bannedHit(t, [m.word]), null, m.word + " : " + t);
  }
  assert.ok(MOTS.filter((m) => m.lv === 2).length >= 40);
});

test("tour : changer de mot, deviner, valider à la main, points", () => {
  let s = start(G, P, {}, 6, 0);
  const g = G.giverOf(s), x = "b", y = "c";
  const w0 = G.current(s);
  s = apply(G, s, g, { type: "swap", now: 10 });
  assert.notEqual(G.current(s), w0);
  s = apply(G, s, g, { type: "start", now: 1000 });
  assert.throws(() => apply(G, s, g, { type: "guess", text: "x", now: 1100 }), /mimes/);
  assert.throws(() => apply(G, s, x, { type: "swap", now: 1100 }), /plus/);
  s = apply(G, s, x, { type: "guess", text: "presque", now: 1200 });
  const n = s.log[0].n;
  assert.throws(() => apply(G, s, y, { type: "accept", n, now: 1300 }), /mimeur/);
  s = apply(G, s, g, { type: "accept", n, now: 1300 });
  assert.equal(s.scores[x], G.FIND); assert.equal(s.scores[g], G.GIVE);
  assert.equal(G.giverOf(s), "b"); assert.equal(s.phase, "ready");
  s = apply(G, s, "b", { type: "start", now: 2000 });
  s = apply(G, s, "c", { type: "guess", text: MOTS[G.current(s)].word.toUpperCase(), now: 2100 });
  assert.equal(s.scores.c, G.FIND);
});

test("robot mimeur : indices écrits progressifs, sans le mot", () => {
  for (let i = 0; i < MOTS.length; i++) {
    const s = start(G, P, {}, 1, 0);
    const list = G.botHints(s, i);
    assert.ok(list.length >= 4, MOTS[i].word);
    for (const t of list) assert.equal(bannedHit(t, [MOTS[i].word]), null, t);
  }
});
