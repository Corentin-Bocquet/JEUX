import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/g2048.js";
import { rankKeys } from "../js/games/lib/course.js";
import { rng } from "../js/engine.js";
import { T0, act, begin, checkOptions, checkPlayouts, checkRace } from "./course_common.mjs";

test("glissement et fusions", () => {
  const row = (arr, d = "l") => G.slide(arr.concat(Array(12).fill(0)), 4, d);
  let r = row([1, 1, 1, 1]);
  assert.deepEqual(r.b.slice(0, 4), [2, 2, 0, 0]); assert.equal(r.gain, 8); assert.ok(r.moved);
  r = row([1, 1, 2, 0]);
  assert.deepEqual(r.b.slice(0, 4), [2, 2, 0, 0], "pas de double fusion"); assert.equal(r.gain, 4);
  r = row([0, 0, 0, 3]);
  assert.deepEqual(r.b.slice(0, 4), [3, 0, 0, 0]); assert.equal(r.gain, 0);
  r = row([1, 2, 3, 4]);
  assert.equal(r.moved, false);
  r = row([1, 1, 0, 2], "r");
  assert.deepEqual(r.b.slice(0, 4), [0, 0, 2, 2]);
  // colonne vers le bas
  const b = Array(16).fill(0); b[0] = 1; b[4] = 1; b[8] = 2;
  r = G.slide(b, 4, "d");
  assert.equal(r.b[12], 2); assert.equal(r.b[8], 2); assert.equal(r.b[0], 0);
  assert.equal(G.canMove([1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1], 4), false);
});

test("même départ et mêmes tuiles pour tous à coups identiques", () => {
  let s = begin(G, 8);
  assert.equal(new Set(s.ids.map((id) => s.p[id].b)).size, 1);
  assert.equal(G.dec(s.p.p0.b).filter(Boolean).length, 2);
  const d = ["l", "u", "r", "d"].find((x) => G.slide(G.dec(s.p.p0.b), 4, x).moved);
  s = act(G, s, "p0", { type: "move", d });
  s = act(G, s, "p3", { type: "move", d, seed: 99 });
  assert.equal(s.p.p0.b, s.p.p3.b, "la graine de l'action n'influe pas");
  assert.equal(s.p.p0.mv, 1);
  assert.ok(JSON.stringify(s).length < 3000);
});

test("coups refusés, blocage et score", () => {
  let s = begin(G, 2);
  s.p.p0.b = G.enc([1, 2, 3, 4, ...Array(12).fill(0)]);
  assert.throws(() => act(G, s, "p0", { type: "move", d: "l" }), /Rien ne bouge/);
  assert.throws(() => act(G, s, "p0", { type: "move", d: "x" }), /Direction/);
  assert.throws(() => act(G, s, "p0", { type: "jump" }), /inconnue/);
  s.p.p0.b = G.enc([1, 1, 3, 3, ...Array(12).fill(0)]);
  s = act(G, s, "p0", { type: "move", d: "l" });
  assert.equal(s.p.p0.sc, 4 + 16);
  // plateau presque plein : le coup qui bloque arrête la course du joueur
  s = begin(G, 2);
  s.p.p0.b = G.enc([1, 1, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2, 2, 3, 4, 5]);
  s.seed = 1;
  s = act(G, s, "p0", { type: "move", d: "l" });
  if (!G.canMove(G.dec(s.p.p0.b), 4)) assert.equal(s.p.p0.st, "stuck");
});

test("objectif 2048 : le premier gagne", () => {
  let s = begin(G, 3, { goal: "2048" });
  s.p.p2.b = G.enc([10, 10, ...Array(14).fill(0)]);
  s.p.p0.sc = 99999;
  s = act(G, s, "p2", { type: "move", d: "l" }, 5000);
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "p2");
  assert.equal(s.endBy, "goal");
  assert.equal(s.p.p2.t, 5000);
  // objectif score : 2048 ne termine rien
  s = begin(G, 2, { goal: "score" });
  s.p.p0.b = G.enc([10, 10, ...Array(14).fill(0)]);
  s = act(G, s, "p0", { type: "move", d: "l" });
  assert.ok(!s.result);
});

test("chrono : fin au temps limite, classement au score", () => {
  for (const limit of [3, 5, 10]) {
    let s = begin(G, 2, { limit });
    assert.equal(s.limit, limit * 60);
    s.p.p1.sc = 50;
    s = act(G, s, "p0", { type: "tick" }, limit * 60000 - 1);
    assert.ok(!s.result);
    s = act(G, s, "p0", { type: "tick" }, limit * 60000);
    assert.ok(s.result);
    assert.equal(s.result.ranking[0].id, "p1");
    assert.equal(s.p.p0.st, "time");
  }
  const s = checkRace(G);
  assert.ok(s.result);
  assert.equal(T0 > 0, true);
});

test("taille 5 x 5", () => {
  const s = begin(G, 2, { size: 5 });
  assert.equal(s.p.p0.b.length, 25);
});

test("le robot fort fait mieux que le faible", () => {
  const play = (level) => {
    let tot = 0;
    for (const seed of [11, 12, 13]) {
      let s = begin(G, 1, { level, limit: 10 }, seed);
      const r = rng(seed);
      for (let k = 0; k < 400 && !s.result; k++) { const a = G.bot(s, "p0", r); if (!a) break; s = act(G, s, "p0", a, 10 + k); }
      tot += s.p.p0.sc;
    }
    return tot;
  };
  assert.ok(play(3) > play(1));
  assert.deepEqual(rankKeys(["a", "b"], (id) => [id === "a" ? 1 : 0], () => 0).map((x) => x.id), ["b", "a"]);
});

test("options et modes", () => checkOptions(G));
test("parties complètes (robots, délais)", () => checkPlayouts(G));
