import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/footpichenette.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const PL = [{ id: "a", name: "A" }, { id: "b", name: "B" }];

test("réglages et modes bien formés", () => {
  for (const o of G.options) {
    assert.ok(o.label.length <= 12, o.label);
    assert.ok(o.values.some((v) => v[0] === o.def));
    for (const v of o.values) if (v[2]) assert.ok(v[2].length <= 18, v[2]);
  }
  assert.equal(G.modes[0].name, "Classique");
  for (const o of G.options) assert.equal(G.modes[0].set[o.key], o.def);
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  assert.equal(G.opt({ goals: "x" }, "goals"), 3);
});

test("mise en place symétrique et tour par tour", () => {
  let s = start(G, PL, {}, 1, 0);
  assert.equal(s.pos.length, 11);
  for (let k = 0; k < 5; k++) {
    const a = s.pos[G.bodyIdx(0, k)], b = s.pos[G.bodyIdx(1, k)];
    assert.ok(Math.abs(a[0] + b[0] - 1) < 1e-9 && Math.abs(a[1] + b[1] - G.FIELD.h) < 1e-9);
  }
  assert.throws(() => apply(G, s, "b", { type: "flick", k: 0, vx: 0, vy: -1 }), /tour/);
  assert.throws(() => apply(G, s, "a", { type: "flick", k: 7, vx: 0, vy: -1 }), /Palet/);
  assert.throws(() => apply(G, s, "a", { type: "flick", k: 1, vx: 0, vy: 0 }), /fort/);
  s = apply(G, s, "a", { type: "flick", k: 1, vx: 0.2, vy: -1 });
  assert.equal(G.toAct(s)[0], "b");
  assert.notDeepEqual(s.pos[G.bodyIdx(0, 1)], s.last.before[G.bodyIdx(0, 1)]);
});

test("but : point, remise en place, l'équipe qui encaisse relance", () => {
  let s = start(G, PL, {}, 2, 0);
  // on dégage la voie : ballon devant le but du haut, un attaquant juste derrière
  s.pos = G.kickoff();
  s.pos[0] = [0.5, 0.3];
  s.pos[G.bodyIdx(1, 0)] = [0.1, 0.1];
  s.pos[G.bodyIdx(1, 1)] = [0.9, 0.2]; s.pos[G.bodyIdx(1, 2)] = [0.1, 0.4];
  s.pos[G.bodyIdx(0, 3)] = [0.5, 0.45];
  s = apply(G, s, "a", { type: "flick", k: 3, vx: 0, vy: -3 });
  assert.equal(s.last.goal, 0);
  assert.equal(s.score.a, 1);
  assert.deepEqual(s.pos, G.kickoff());
  assert.equal(G.toAct(s)[0], "b");
  // déterminisme : la vue rejoue exactement la même chose
  const r1 = G.simulateShot({ pos: s.last.before, size: s.size }, 0, 3, 0, -3, true);
  assert.ok(r1.goal === 1 && r1.goalFrame >= 0);
});

test("contre son camp : le point va à l'adversaire", () => {
  let s = start(G, PL, {}, 3, 0);
  s.pos = G.kickoff();
  s.pos[0] = [0.5, G.FIELD.h - 0.25];
  s.pos[G.bodyIdx(0, 0)] = [0.1, G.FIELD.h - 0.1];
  s.pos[G.bodyIdx(0, 1)] = [0.5, G.FIELD.h - 0.42];
  s = apply(G, s, "a", { type: "flick", k: 1, vx: 0, vy: 3 });
  assert.equal(s.last.goal, 1);
  assert.ok(s.last.own);
  assert.equal(s.score.b, 1);
  assert.equal(G.toAct(s)[0], "a");
});

test("premier au nombre de buts visé", () => {
  let s = start(G, PL, { goals: 1 }, 4, 0);
  s.pos[0] = [0.5, 0.3];
  s.pos[G.bodyIdx(1, 0)] = [0.1, 0.1]; s.pos[G.bodyIdx(1, 1)] = [0.9, 0.2]; s.pos[G.bodyIdx(1, 2)] = [0.1, 0.4];
  s.pos[G.bodyIdx(0, 3)] = [0.5, 0.45];
  s = apply(G, s, "a", { type: "flick", k: 3, vx: 0, vy: -3 });
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "a");
  assert.equal(s.result.ranking[0].score, 1);
});

test("parties complètes jouées par les robots (tous les modes)", () => {
  for (const m of G.modes) for (const level of [1, 3]) playout(G, 2, 20 + level, { settings: { ...m.set, level } });
});

test("les délais seuls finissent la partie", () => { timeoutPlayout(G, 2, 5); });

test("robot rapide, état compact", () => {
  const r = rng(9);
  let s = start(G, PL, { level: 3 }, 9, 0);
  for (let i = 0; i < 10 && !s.result; i++) {
    const pid = G.toAct(s)[0];
    const t0 = performance.now();
    const a = G.bot(s, pid, r);
    assert.ok(performance.now() - t0 < 300);
    s = apply(G, s, pid, { ...a, seed: i + 1 });
  }
  assert.ok(JSON.stringify(s).length < 30000);
});
