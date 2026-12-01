import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import * as G from "../js/games/puzzle.js";
import { rng } from "../js/engine.js";
import { act, begin, checkOptions, checkPlayouts, checkRace } from "./course_common.mjs";

// parité : un taquin est faisable si (inversions + ligne du trou depuis le bas) a la bonne parité
function solvable(b, n) {
  const t = b.filter((x) => x !== n * n - 1);
  let inv = 0;
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) if (t[i] > t[j]) inv++;
  if (n % 2) return inv % 2 === 0;
  const rowFromBottom = n - Math.floor(b.indexOf(n * n - 1) / n);
  return (inv + rowFromBottom) % 2 === 1;
}

test("même mélange pour tous, toujours faisable, image existante", () => {
  for (const size of [3, 4, 5]) for (let seed = 1; seed <= 8; seed++) {
    const s = begin(G, 8, { size }, seed);
    const b = G.dec(s.p.p0.b);
    assert.equal(b.length, size * size);
    assert.equal(new Set(b).size, size * size);
    assert.ok(!G.solved(b));
    assert.ok(solvable(b, size));
    assert.ok(G.inPlace(b) <= (size * size) / 3);
    assert.equal(new Set(s.ids.map((id) => s.p[id].b)).size, 1);
    assert.ok(existsSync(new URL(`../assets/covers/${s.img}.webp`, import.meta.url)));
    assert.ok(JSON.stringify(s).length < 2000);
  }
  for (const img of G.IMAGES) assert.ok(existsSync(new URL(`../assets/covers/${img}.webp`, import.meta.url)), img);
});

test("glissement d'une ou plusieurs pièces, coups refusés", () => {
  const b = [0, 1, 2, 3, 4, 5, 6, 7, 8]; // trou en bas à droite
  assert.equal(G.slideAt(b, 3, 6), 2);
  assert.deepEqual(b, [0, 1, 2, 3, 4, 5, 8, 6, 7]);
  assert.equal(G.slideAt(b, 3, 4), 0, "pas sur la ligne ni la colonne du trou");
  assert.equal(G.slideAt(b, 3, 0), 2);
  assert.deepEqual(b, [8, 1, 2, 0, 4, 5, 3, 6, 7]);
  let s = begin(G, 2, { size: 3 });
  const B = G.dec(s.p.p0.b), e = B.indexOf(8);
  const diag = [0, 1, 2, 3, 4, 5, 6, 7, 8].find((i) => Math.floor(i / 3) !== Math.floor(e / 3) && i % 3 !== e % 3);
  assert.throws(() => act(G, s, "p0", { type: "move", i: diag }), /glisser/);
  assert.throws(() => act(G, s, "p0", { type: "move", i: e }), /glisser/);
  const k = (e % 3) ? e - 1 : e + 1;
  s = act(G, s, "p0", { type: "move", i: k });
  assert.equal(s.p.p0.mv, 1);
  assert.equal(s.p.p1.mv, 0);
});

function solve(s, pid, t) {
  for (let k = 0; k < 3000 && s.p[pid].st === "play" && !s.done; k++) s = act(G, s, pid, { type: "move", i: G.solveStep(G.dec(s.p[pid].b), s.n) }, t);
  return s;
}

test("le solveur du robot termine toujours", () => {
  for (const n of [3, 4, 5]) for (let seed = 1; seed <= 6; seed++) {
    let b = G.shuffle(n, rng(seed * 7 + n));
    let k = 0;
    while (!G.solved(b) && k++ < 2000) { const i = G.solveStep(b, n); assert.notEqual(i, null); G.slideAt(b, n, i); }
    assert.ok(G.solved(b), `taquin ${n} non résolu`);
  }
});

test("classement au temps ou aux coups", () => {
  for (const rank of ["time", "moves"]) {
    let s = begin(G, 3, { size: 3, rank });
    // p1 tâtonne (plus de coups) mais finit plus vite
    const e = G.dec(s.p.p1.b).indexOf(8), nb = (e % 3) ? e - 1 : e + 1;
    s = act(G, s, "p1", { type: "move", i: nb }, 100);
    s = act(G, s, "p1", { type: "move", i: e }, 200);
    s = solve(s, "p1", 5000);
    s = solve(s, "p0", 9000);
    assert.equal(s.p.p0.st, "won"); assert.equal(s.p.p1.st, "won");
    assert.ok(s.p.p1.mv > s.p.p0.mv);
    s = act(G, s, "p2", { type: "giveup" }, 9500);
    assert.ok(s.result);
    assert.deepEqual(s.result.ranking.map((x) => x.id), rank === "time" ? ["p1", "p0", "p2"] : ["p0", "p1", "p2"]);
  }
});

test("chrono et abandon", () => { const s = checkRace(G); assert.ok(s.result); });
test("options et modes", () => checkOptions(G));
test("parties complètes (robots, délais)", () => checkPlayouts(G));
