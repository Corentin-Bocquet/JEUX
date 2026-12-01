import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/petanque.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const defaults = () => Object.fromEntries(G.options.map((o) => [o.key, o.def]));
const P2 = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const P4 = ["a", "b", "c", "d"].map((id) => ({ id, name: id }));

test("options et modes bien formés", () => {
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) {
    assert.ok(o.label.length <= 12 && o.values.some((v) => v[0] === o.def), o.key);
    for (const v of o.values) { assert.ok(v[1].length <= 12, v[1]); if (v[2]) assert.ok(v[2].length <= 18, v[2]); }
    assert.ok(!["level", "turnTime", "mode"].includes(o.key));
  }
  assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
  assert.equal(G.modes[0].name, "Classique");
  assert.deepEqual(G.modes[0].set, defaults());
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  for (const m of G.modes) for (const [k, v] of Object.entries(m.set)) assert.ok(G.options.find((o) => o.key === k).values.some((x) => x[0] === v), `${m.id}.${k}`);
});

test("équipes et nombre de boules", () => {
  const ids = (n) => Array.from({ length: n }, (_, i) => "p" + i);
  assert.deepEqual(G.teamsFor(ids(2)), [["p0"], ["p1"]]);
  assert.equal(G.teamsFor(ids(3)).length, 3);
  assert.deepEqual(G.teamsFor(ids(4)), [["p0", "p2"], ["p1", "p3"]]);
  assert.deepEqual(G.teamsFor(ids(5)), [["p0", "p2", "p4"], ["p1", "p3"]]);
  // 6 boules par équipe dès qu'on joue à plusieurs par équipe
  for (const n of [4, 5, 6]) for (const tm of G.teamsFor(ids(n))) if (n > 4) assert.equal(tm.length * G.boulesPer(tm), 6);
});

test("simulation déterministe, collisions et sorties", () => {
  const env = { mu: G.MU.terre, pebbles: [] };
  const a = G.simulate([], { x: 0.2, y: 7, kind: "point" }, env, true);
  const b = G.simulate([], { x: 0.2, y: 7, kind: "point" }, env, true);
  assert.deepEqual(a, b);
  // la boule pointée roule après sa chute, dans l'axe du lancer
  assert.ok(a.objs[0].y > 7.3 && a.objs[0].y < 9);
  // plus de roulé sur terre que sur sable
  const sand = G.simulate([], { x: 0.2, y: 7, kind: "point" }, { mu: G.MU.sable, pebbles: [] });
  assert.ok(sand.objs[0].y < a.objs[0].y);
  // un tir pile sur une boule la chasse, la boule tirée reste près (carreau)
  const tgt = [{ x: 0, y: 8, r: G.T.RC, m: 0.35, k: "c" }, { x: 0.6, y: 7.5, r: G.T.RB, m: 1, k: 0 }];
  const r = G.simulate(tgt, { x: 0.6, y: 7.5, kind: "tir" }, env);
  const moved = Math.hypot(r.objs[1].x - 0.6, r.objs[1].y - 7.5);
  assert.ok(moved > 1 || r.objs[1].out, "la boule visée est chassée");
  assert.ok(Math.hypot(r.objs[2].x - 0.6, r.objs[2].y - 7.5) < 0.8, "la boule du tireur reste près");
  // un tir raté file hors du terrain
  const miss = G.simulate([], { x: 0, y: 11.5, kind: "tir" }, env);
  assert.ok(miss.objs[0].out);
  // le gravier dévie
  const gv = G.simulate([], { x: 0, y: 6, kind: "point" }, { mu: G.MU.gravier, pebbles: [[0.02, 6.4]] });
  assert.notEqual(gv.objs[0].x, 0);
});

test("c'est à l'équipe qui ne tient pas le point de jouer", () => {
  let s = start(G, P2, {}, 3, 0);
  const st = s.order.indexOf(G.toAct(s)[0]);
  const first = s.order[st], second = s.order[1 - st];
  assert.throws(() => apply(G, s, second, { type: "coch", x: 0, y: 8 }), /tour/);
  s = apply(G, s, first, { type: "coch", x: 0, y: 8 });
  assert.equal(s.phase, "jeu");
  assert.equal(G.toAct(s)[0], first, "le lanceur du cochonnet joue la première boule");
  assert.throws(() => apply(G, s, first, { type: "coch", x: 0, y: 8 }));
  // on pose les boules à la main : first tient le point
  s.boules = [{ x: s.coch.x, y: s.coch.y - 0.3, t: s.tOf[first], p: first }];
  s.left[first] = 2;
  assert.equal(G.holder(s), s.tOf[first]);
  assert.equal(G.toAct(s)[0], second);
  // second prend le point : c'est de nouveau à first
  s.boules.push({ x: s.coch.x, y: s.coch.y - 0.15, t: s.tOf[second], p: second });
  s.left[second] = 2;
  assert.equal(G.toAct(s)[0], first);
  // first n'a plus de boules : second continue même en tenant le point
  s.left[first] = 0;
  assert.equal(G.toAct(s)[0], second);
});

test("compte des points de la mène", () => {
  let s = start(G, P2, {}, 1, 0);
  s.phase = "jeu"; s.coch = { x: 0, y: 8 };
  s.boules = [
    { x: 0, y: 7.8, t: 0, p: "a" }, { x: 0.25, y: 8, t: 0, p: "a" }, { x: 0, y: 7.4, t: 0, p: "a" },
    { x: -0.3, y: 8, t: 1, p: "b" }, { x: 1, y: 9, t: 1, p: "b" },
  ];
  assert.deepEqual(G.menePoints(s), { team: 0, pts: 2, coch: true });
  s.coch = null; s.left = { a: 0, b: 2 };
  assert.deepEqual(G.menePoints(s), { team: 1, pts: 2, coch: false });
  s.left = { a: 1, b: 2 };
  assert.equal(G.menePoints(s).pts, 0);
});

test("fin de mène et score, le gagnant relance le cochonnet", () => {
  let s = start(G, P2, { points: 7 }, 1, 0);
  let guard = 0;
  while (s.mene === 1 && guard++ < 20) {
    const p = G.toAct(s)[0];
    s = apply(G, s, p, s.phase === "coch" ? { type: "coch", x: 0, y: 8 } : { type: "boule", x: s.tOf[p] === 0 ? 0 : 1.2, y: 7.4, tir: false });
  }
  assert.equal(s.mene, 2);
  assert.equal(s.sc[0], 3, "trois boules au plus près");
  assert.equal(s.starter, 0);
  assert.equal(s.phase, "coch");
  assert.equal(s.teams[0].includes(G.toAct(s)[0]), true);
});

test("result donne les équipes et classe les partenaires ensemble", () => {
  const { st } = playout(G, 4, 9, { settings: { points: 7, level: 2 } });
  assert.deepEqual(st.result.teams, st.teams);
  const r = st.result.ranking;
  const win = st.sc[0] > st.sc[1] ? 0 : 1;
  for (const id of st.teams[win]) assert.equal(r.find((x) => x.id === id).rank, 1);
  assert.ok(Math.max(...st.sc) >= 7);
});

test("parties complètes des robots, chaque mode, 2 à 6 joueurs", () => {
  for (const m of G.modes) for (const n of [2, 6]) {
    const { st } = playout(G, n, 21 + n, { settings: { ...m.set, level: n === 2 ? 3 : 1 } });
    assert.equal(st.result.ranking.length, n);
  }
  for (const n of [3, 5]) playout(G, n, 5, { settings: { points: 7 } });
});

test("les délais seuls finissent la partie", () => {
  for (const m of G.modes) timeoutPlayout(G, 2, 5, { ...m.set, turnTime: 10 });
});
