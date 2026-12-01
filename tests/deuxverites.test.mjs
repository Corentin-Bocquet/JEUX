import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/deuxverites.js";
import { start, apply } from "../js/engine.js";
import { IDEAS, EXAMPLE } from "../js/data/deuxverites_data.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P3 = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C", bot: true }];
const ST = ["J'ai déjà vu un volcan", "Je sais jongler", "J'ai trois chats"];

test("données : profils de robots et idées", () => {
  assert.ok(G.PROFILES.length >= 30);
  const seen = new Set();
  for (const p of G.PROFILES) {
    assert.equal(p.st.length, 3);
    for (const x of p.st) { assert.ok(x.length >= G.MIN_LEN && x.length <= G.MAX_LEN, x); assert.ok(!seen.has(x), "doublon " + x); seen.add(x); }
    assert.ok(p.p.length > 3);
  }
  assert.ok(IDEAS.length >= 80);
  assert.equal(new Set(IDEAS).size, IDEAS.length);
  for (const x of IDEAS) assert.ok(x.length >= G.MIN_LEN && x.length <= G.MAX_LEN);
  assert.equal(EXAMPLE.st.length, 3);
  assert.ok(!/—/.test(JSON.stringify([G.PROFILES, IDEAS])));
});

test("options et modes", () => {
  for (const o of G.options) { assert.ok(o.label.length <= 12); assert.ok(o.values.some((v) => v[0] === o.def)); for (const v of o.values) assert.ok(!v[2] || v[2].length <= 18); }
  assert.equal(G.modes[0].name, "Classique");
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
});

test("écriture, votes, points et révélation", () => {
  let s = start(G, P3, {}, 4, 0);
  assert.ok(s.prof.c != null, "le robot a un profil");
  assert.deepEqual(G.toAct(s), ["a", "b", "c"]);
  assert.throws(() => apply(G, s, "a", { type: "write", st: ["court", "x", "y"], lie: 0, now: 10 }), /au moins/);
  assert.throws(() => apply(G, s, "a", { type: "write", st: [ST[0], ST[0], ST[1]], lie: 0, now: 10 }), /différentes/);
  assert.throws(() => apply(G, s, "a", { type: "write", st: ST, lie: 5, now: 10 }), /mensonge/);
  s = apply(G, s, "a", { type: "write", st: ST, lie: 2, seed: 77, now: 100 });
  assert.equal(s.w.a.st[s.w.a.lie], ST[2], "le mensonge suit le mélange");
  assert.throws(() => apply(G, s, "a", { type: "write", st: ST, lie: 1, now: 110 }), /déjà/);
  s = apply(G, s, "b", { type: "write", st: ["Je suis allé en Chine", "Je joue du piano", "Je n'aime pas le chocolat"], lie: 0, seed: 3, now: 200 });
  s = apply(G, s, "c", { ...G.bot(s, "c", { next: () => 0, pick: (x) => x[0], int: () => 0 }), seed: 5, now: 300 });
  assert.equal(s.ph, "vote");
  const au = G.author(s);
  assert.deepEqual(G.toAct(s).sort(), s.ids.filter((id) => id !== au).sort());
  assert.throws(() => apply(G, s, au, { type: "vote", i: 0, now: 400 }), /propres/);
  const [v1, v2] = G.voters(s);
  const lie = s.w[au].lie;
  s = apply(G, s, v1, { type: "vote", i: lie, now: 2000 });
  assert.throws(() => apply(G, s, v1, { type: "vote", i: lie, now: 2100 }), /déjà/);
  s = apply(G, s, v2, { type: "vote", i: (lie + 1) % 3, now: 3000 });
  assert.equal(s.scores[v1], 100);
  assert.equal(s.scores[au], 50);
  assert.equal(s.last.a, au);
  assert.equal(s.ai, 1);
  // délai de vote écoulé : on passe au suivant même si quelqu'un n'a pas voté
  s = apply(G, s, "a", { type: "time", now: s.vAt + 10 });
  assert.equal(s.ai, 1, "pas encore");
  s = apply(G, s, "a", { type: "time", now: G.voteEnd(s) + 1 });
  assert.equal(s.ai, 2);
});

test("mode Détective : pas de points pour le bluff", () => {
  let s = start(G, P3, { bluff: false }, 2, 0);
  for (const id of ["a", "b", "c"]) s = apply(G, s, id, { type: "write", st: ST.map((x) => x + " " + id), lie: 0, now: 10 });
  const au = G.author(s);
  for (const v of G.voters(s)) s = apply(G, s, v, { type: "vote", i: (s.w[au].lie + 1) % 3, now: 2000 });
  assert.equal(s.scores[au], 0);
  assert.equal(s.fooled[au], 2);
});

for (const m of G.modes) {
  test("parties de robots : " + m.name, () => {
    for (const n of [3, 8]) {
      const { st } = playout(G, n, 3 + n, { settings: { ...m.set, level: 2 } });
      assert.ok(JSON.stringify(st).length < 30000);
    }
  });
}
test("les délais seuls finissent la partie", () => { timeoutPlayout(G, 3, 7); });
