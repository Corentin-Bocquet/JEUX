import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/airhockey.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const PL = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const H = G.RINK.h;

test("réglages et modes bien formés", () => {
  for (const o of G.options) {
    assert.ok(o.label.length <= 12, o.label);
    assert.ok(o.values.some((v) => v[0] === o.def));
    for (const v of o.values) if (v[2]) assert.ok(v[2].length <= 18, v[2]);
  }
  assert.equal(G.modes[0].name, "Classique");
  for (const o of G.options) assert.equal(G.modes[0].set[o.key], o.def);
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  assert.equal(G.opt({ guards: 12 }, "guards"), "normaux");
});

test("but sans gardien : point et remise au perdant", () => {
  let s = start(G, PL, { guards: "aucun" }, 1, 0);
  assert.throws(() => apply(G, s, "b", { type: "hit", vx: 0, vy: -3 }), /tour/);
  assert.throws(() => apply(G, s, "a", { type: "hit", vx: 0, vy: 0 }), /fort/);
  s = apply(G, s, "a", { type: "hit", vx: 0, vy: -4 });
  assert.equal(s.last.goal, 0);
  assert.equal(s.score.a, 1);
  assert.equal(G.toAct(s)[0], "b");
  assert.deepEqual(s.puck, G.serveSpot(1));
});

test("le gardien bloque un tir droit au centre", () => {
  let s = start(G, PL, {}, 2, 0);
  s = apply(G, s, "a", { type: "hit", vx: 0, vy: -4 });
  assert.equal(s.last.goal, null);
  assert.notEqual(s.score.a, 1);
});

test("trop court : l'adversaire récupère ; retour dans sa moitié : on rejoue", () => {
  let s = start(G, PL, {}, 3, 0);
  s = apply(G, s, "a", { type: "hit", vx: 0, vy: -0.3 });
  assert.equal(s.last.note, "court");
  assert.equal(G.toAct(s)[0], "b");
  assert.deepEqual(s.puck, G.serveSpot(1));
  // b frappe fort vers le bas en biais : selon la trajectoire, la moitié d'arrêt décide qui joue
  s = apply(G, s, "b", { type: "hit", vx: 1.2, vy: 1.5 });
  const half = G.halfOf(s.puck[1]);
  if (s.last.goal == null) assert.equal(G.toAct(s)[0], s.order[half]);
});

test("déterminisme de la simulation", () => {
  const s = start(G, PL, { glide: "forte" }, 4, 0);
  const a = G.simulateShot(s, 2.2, -3.1, true), b = G.simulateShot(s, 2.2, -3.1);
  assert.deepEqual(a.bodies, b.bodies);
  assert.equal(a.goal, b.goal);
});

test("premier au score visé", () => {
  let s = start(G, PL, { target: 3, guards: "aucun" }, 5, 0);
  for (let i = 0; i < 3; i++) {
    s.cur = 0; s.puck = G.serveSpot(0);
    s = apply(G, s, "a", { type: "hit", vx: 0, vy: -4 });
  }
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "a");
  assert.equal(s.result.ranking[0].score, 3);
});

test("parties complètes jouées par les robots (tous les modes)", () => {
  for (const m of G.modes) for (const level of [1, 3]) playout(G, 2, 30 + level, { settings: { ...m.set, level } });
});

test("les délais seuls finissent la partie", () => { timeoutPlayout(G, 2, 6); });

test("robot rapide", () => {
  const r = rng(3);
  let s = start(G, PL, { level: 3 }, 9, 0);
  for (let i = 0; i < 10 && !s.result; i++) {
    const pid = G.toAct(s)[0];
    const t0 = performance.now();
    const a = G.bot(s, pid, r);
    assert.ok(performance.now() - t0 < 300);
    s = apply(G, s, pid, { ...a, seed: i + 1 });
  }
  void H;
});
