import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/bingo.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }];
const defaults = () => Object.fromEntries(G.options.map((o) => [o.key, o.def]));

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

test("cartons français : 3 x 9, 15 numéros, 5 par ligne, dizaines par colonne, triés", () => {
  const r = rng(1);
  for (let k = 0; k < 2000; k++) {
    const c = G.makeCard(r);
    assert.equal(c.length, 27);
    const nums = c.filter(Boolean);
    assert.equal(nums.length, 15);
    assert.equal(new Set(nums).size, 15);
    for (let x = 0; x < 3; x++) assert.equal(c.slice(x * 9, x * 9 + 9).filter(Boolean).length, 5);
    for (let col = 0; col < 9; col++) {
      const v = [0, 1, 2].map((x) => c[x * 9 + col]).filter(Boolean);
      assert.ok(v.length >= 1 && v.length <= 3);
      const lo = col === 0 ? 1 : col * 10, hi = col === 8 ? 90 : col * 10 + 9;
      for (const n of v) assert.ok(n >= lo && n <= hi, `${n} col ${col}`);
      for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1]);
    }
  }
});

function drawUntil(s, pred) {
  while (!pred(s)) s = apply(G, s, s.caller, { type: "draw", k: s.drawn, now: 1 });
  return s;
}

test("quine, double quine, carton plein ; fausses annonces sanctionnées ; partage", () => {
  let s = start(G, P, { cartons: 1 }, 7, 0);
  assert.equal(s.bank.a, 950);
  assert.equal(s.pot, 150);
  assert.throws(() => apply(G, s, "b", { type: "draw", k: 0 }), /meneur/);
  assert.throws(() => apply(G, s, "a", { type: "draw", k: 3 }), /déjà/);
  // fausse annonce
  s = apply(G, s, "b", { type: "claim", prize: 0, card: 0 });
  assert.equal(s.frozen.b, 3);
  assert.throws(() => apply(G, s, "b", { type: "claim", prize: 0, card: 0 }), /Fausse/);
  assert.throws(() => apply(G, s, "a", { type: "claim", prize: 1, card: 0 }), /moment/);
  s = drawUntil(s, (t) => G.claimable(t, "a") || G.claimable(t, "b") || G.claimable(t, "c"));
  const who = ["a", "b", "c"].filter((id) => G.claimable(s, id));
  const c0 = G.claimable(s, who[0]);
  assert.equal(c0.prize, 0);
  s = apply(G, s, who[0], { type: "claim", ...c0 });
  assert.equal(s.prize, 1);
  for (const id of who.slice(1)) { s = apply(G, s, id, { type: "claim", ...G.claimable(s, id) }); }
  assert.equal(s.won[0].who.length, who.length, "partage sur la même boule");
  for (let p = 1; p < 3; p++) {
    s = drawUntil(s, (t) => ["a", "b", "c"].some((id) => G.claimable(t, id) && G.claimable(t, id).prize === p));
    const id = ["a", "b", "c"].find((x) => G.claimable(s, x));
    s = apply(G, s, id, { type: "claim", ...G.claimable(s, id) });
  }
  assert.equal(s.phase, "end");
  for (const id of s.ids) s = apply(G, s, id, { type: "next", seed: 3 });
  assert.equal(s.roundNo, 2);
  // aucun jeton ne se perd : tapis + cagnotte = mise de départ de tous
  assert.equal(s.ids.reduce((a, id) => a + s.bank[id], 0) + s.pot, 3000);
});

test("parties complètes par les robots, chaque mode, 2 et 8 joueurs", () => {
  for (const m of G.modes) for (const n of [2, 8]) for (const level of [1, 3]) {
    const { st } = playout(G, n, 31 + n + level, { settings: { ...m.set, level } });
    assert.ok(JSON.stringify(st).length < 30000);
  }
});

test("les délais seuls finissent la partie", () => {
  assert.ok(timeoutPlayout(G, 3, 2).result);
});
