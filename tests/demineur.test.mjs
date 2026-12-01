import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/demineur.js";
import { act, begin, checkOptions, checkPlayouts, checkRace } from "./course_common.mjs";

test("même grille pour tous, départ commun ouvert et sans mine", () => {
  for (const size of [1, 2, 3]) for (let seed = 1; seed <= 5; seed++) {
    const s = begin(G, 8, { size }, seed);
    const Z = G.SIZES[size];
    assert.equal(s.w, Z.w); assert.equal(s.h, Z.h); assert.equal(s.mines.length, Z.m);
    assert.equal(new Set(s.mines).size, Z.m);
    const { mine, num } = G.mapsOf(s);
    assert.ok(!mine[s.first]); assert.equal(num[s.first], 0);
    for (const j of G.neighbors(s.w, s.h, s.first)) assert.ok(!mine[j]);
    assert.equal(new Set(s.ids.map((id) => s.p[id].v)).size, 1);
    assert.equal(s.p.p0.v[s.first], "1");
    assert.ok(G.openedOf(s.p.p0.v) >= 9);
    assert.ok(JSON.stringify(s).length < 4000);
  }
});

const closedSafe = (s, pid) => { const { mine } = G.mapsOf(s); return [...s.p[pid].v].findIndex((x, i) => x === "0" && !mine[i]); };
const closedMine = (s, pid) => { const { mine } = G.mapsOf(s); return [...s.p[pid].v].findIndex((x, i) => x === "0" && mine[i]); };

test("drapeaux, ouverture et coups refusés", () => {
  let s = begin(G, 2);
  assert.throws(() => act(G, s, "p0", { type: "open", i: s.first }), /ouverte/);
  assert.throws(() => act(G, s, "p0", { type: "open", i: 999 }), /invalide/);
  const m = closedMine(s, "p0");
  s = act(G, s, "p0", { type: "flag", i: m });
  assert.equal(s.p.p0.v[m], "2"); assert.equal(s.p.p1.v[m], "0", "chacun sa grille");
  assert.throws(() => act(G, s, "p0", { type: "open", i: m }), /drapeau/);
  s = act(G, s, "p0", { type: "flag", i: m });
  assert.equal(s.p.p0.v[m], "0");
  const i = closedSafe(s, "p0");
  const before = G.openedOf(s.p.p0.v);
  s = act(G, s, "p0", { type: "open", i });
  assert.ok(G.openedOf(s.p.p0.v) > before);
  assert.throws(() => act(G, s, "p0", { type: "flag", i }), /ouverte/);
});

test("ouverture des voisines d'un chiffre entouré de ses drapeaux", () => {
  let s = begin(G, 1, {}, 4);
  const { mine, num } = G.mapsOf(s);
  // un chiffre ouvert dont on pose tous les drapeaux
  const v = s.p.p0.v;
  const c = [...v].findIndex((x, i) => x === "1" && num[i] > 0 && G.neighbors(s.w, s.h, i).some((j) => v[j] === "0" && !mine[j]));
  assert.ok(c >= 0);
  assert.throws(() => act(G, s, "p0", { type: "open", i: c }), /drapeaux/);
  for (const j of G.neighbors(s.w, s.h, c)) if (mine[j]) s = act(G, s, "p0", { type: "flag", i: j });
  s = act(G, s, "p0", { type: "open", i: c });
  for (const j of G.neighbors(s.w, s.h, c)) assert.equal(s.p.p0.v[j], mine[j] ? "2" : "1");
});

test("mine touchée : éliminé ou pénalité", () => {
  let s = begin(G, 2, { boom: "out" });
  s = act(G, s, "p0", { type: "open", i: closedMine(s, "p0") });
  assert.equal(s.p.p0.st, "dead");
  assert.deepEqual(G.toAct(s), ["p1"]);
  s = act(G, s, "p1", { type: "open", i: closedMine(s, "p1") });
  assert.ok(s.result, "tout le monde a sauté : fin");
  s = begin(G, 2, { boom: "pen" });
  const m = closedMine(s, "p0");
  s = act(G, s, "p0", { type: "open", i: m });
  assert.equal(s.p.p0.st, "play"); assert.equal(s.p.p0.v[m], "3"); assert.equal(s.p.p0.b, 1);
});

test("le premier qui ouvre tout gagne, pénalité comprise", () => {
  let s = begin(G, 3, { boom: "pen" });
  const { mine } = G.mapsOf(s);
  // p1 saute sur une mine (+20 s), puis p0 et p1 finissent
  s = act(G, s, "p1", { type: "open", i: closedMine(s, "p1") }, 1000);
  const finish = (s, pid, t) => {
    const safe = [...s.p[pid].v].map((x, i) => (x === "0" && !mine[i] ? i : -1)).filter((i) => i >= 0);
    const last = safe.pop();
    s.p[pid].v = [...s.p[pid].v].map((x, i) => (safe.includes(i) ? "1" : x)).join("");
    return act(G, s, pid, { type: "open", i: last }, t);
  };
  s = finish(s, "p1", 30000);
  assert.equal(s.p.p1.st, "won"); assert.equal(s.p.p1.t, 30000 + G.PENALTY);
  s = finish(s, "p0", 40000);
  assert.equal(s.p.p0.t, 40000);
  s = act(G, s, "p2", { type: "giveup" });
  assert.ok(s.result);
  assert.deepEqual(s.result.ranking.map((x) => x.id), ["p0", "p1", "p2"]);
  assert.equal(s.result.ranking[0].score, 100);
});

test("le robot déduit sans se tromper quand c'est sûr", () => {
  const s = begin(G, 1, { level: 3 }, 9);
  const { safe, mines } = G.deduce(s, [...s.p.p0.v], true);
  const { mine } = G.mapsOf(s);
  for (const i of safe) assert.ok(!mine[i]);
  for (const i of mines) assert.ok(mine[i]);
});

test("chrono et abandon", () => { const s = checkRace(G); assert.ok(s.result); });
test("options et modes", () => checkOptions(G));
test("parties complètes (robots, délais)", () => checkPlayouts(G));
