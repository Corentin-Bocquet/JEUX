import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/labyrinthe.js";
import { act, begin, checkOptions, checkPlayouts, checkRace } from "./course_common.mjs";

test("labyrinthe complet, cohérent et identique pour tous", () => {
  for (const size of [1, 2, 3]) for (let seed = 1; seed <= 6; seed++) {
    const s = begin(G, 8, { size }, seed);
    const M = G.mazeOf(s);
    assert.equal(M.m.length, s.w * s.h);
    assert.ok(M.dist.every((d) => d >= 0), "toutes les cases sont accessibles");
    for (let i = 0; i < M.m.length; i++) {
      const r = Math.floor(i / s.w), c = i % s.w;
      if (M.m[i] & 2) { assert.ok(c < s.w - 1); assert.ok(M.m[i + 1] & 8); }
      if (M.m[i] & 4) { assert.ok(r < s.h - 1); assert.ok(M.m[i + s.w] & 1); }
      if (r === 0) assert.ok(!(M.m[i] & 1));
      if (c === 0) assert.ok(!(M.m[i] & 8));
    }
    assert.ok(M.dist[0] >= s.w + s.h - 2);
    assert.deepEqual(G.maze(s.w, s.h, s.mz).m, M.m);
    assert.ok(s.ids.every((id) => s.p[id].pos === 0));
    assert.ok(JSON.stringify(s).length < 3000);
  }
});

test("le pion file jusqu'au carrefour ; les murs arrêtent", () => {
  let s = begin(G, 2);
  const M = G.mazeOf(s);
  const wall = Object.keys(G.DIR).find((d) => !(M.m[0] & G.DIR[d].b));
  assert.throws(() => act(G, s, "p0", { type: "move", d: wall }), /mur/);
  const d = Object.keys(G.DIR).find((x) => M.m[0] & G.DIR[x].b);
  const path = G.walk(M, 0, d);
  s = act(G, s, "p0", { type: "move", d });
  assert.equal(s.p.p0.pos, path[path.length - 1]);
  assert.equal(s.p.p0.mv, path.length);
  assert.equal(s.p.p1.pos, 0);
  // chaque case intermédiaire est un simple couloir
  for (const i of path.slice(0, -1)) assert.equal([1, 2, 4, 8].filter((b) => M.m[i] & b).length, 2);
  const end = path[path.length - 1];
  assert.ok(end === M.exit || [1, 2, 4, 8].filter((b) => M.m[end] & b).length !== 2);
});

// conduit un joueur jusqu'à la sortie par le plus court chemin
function run(s, pid, t) {
  for (let k = 0; k < 500 && s.p[pid].st === "play" && !s.done; k++) {
    const M = G.mazeOf(s), P = s.p[pid];
    const d = Object.keys(G.DIR).find((x) => (M.m[P.pos] & G.DIR[x].b) && M.dist[P.pos + G.DIR[x].dr * s.w + G.DIR[x].dc] === M.dist[P.pos] - 1);
    s = act(G, s, pid, { type: "move", d }, t);
  }
  return s;
}

test("manches, points et classement final", () => {
  let s = begin(G, 3, { rounds: 3 });
  const mz0 = s.mz;
  s = run(s, "p1", 5000);
  assert.equal(s.p.p1.st, "won"); assert.equal(s.p.p1.pl, 1);
  s = run(s, "p0", 8000);
  s = act(G, s, "p2", { type: "giveup" }, 9000);
  // manche 2
  assert.equal(s.rd, 1); assert.notEqual(s.mz, mz0);
  assert.deepEqual([s.p.p0.pts, s.p.p1.pts, s.p.p2.pts], [2, 3, 0]);
  assert.deepEqual(s.prev.order, ["p1", "p0"]);
  assert.ok(s.ids.every((id) => s.p[id].pos === 0 && s.p[id].st === "play"));
  assert.equal(s.t0, 1_000_000 + 9000);
  // manche 2 : personne ne sort, le temps s'écoule
  s = act(G, s, "p0", { type: "tick" }, 9000 + s.limit * 1000);
  assert.equal(s.rd, 2);
  assert.deepEqual([s.p.p0.pts, s.p.p1.pts, s.p.p2.pts], [2, 3, 0]);
  s = run(s, "p0", 9000 + s.limit * 1000 + 3000);
  s = run(s, "p2", 9000 + s.limit * 1000 + 4000);
  s = run(s, "p1", 9000 + s.limit * 1000 + 5000);
  assert.ok(s.result);
  assert.deepEqual([s.p.p0.pts, s.p.p1.pts, s.p.p2.pts], [5, 4, 2]);
  assert.deepEqual(s.result.ranking.map((x) => x.id), ["p0", "p1", "p2"]);
});

test("une seule manche : le premier sorti gagne", () => {
  let s = begin(G, 2, { rounds: 1, size: 1 });
  s = run(s, "p1", 3000);
  s = run(s, "p0", 4000);
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "p1");
});

test("chrono et abandon", () => {
  const s = checkRace(G, { rounds: 1 });
  assert.ok(s.result);
});
test("options et modes", () => checkOptions(G));
test("parties complètes (robots, délais)", () => checkPlayouts(G));
