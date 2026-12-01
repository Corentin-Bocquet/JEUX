// Vérifications communes aux courses (g2048, demineur, labyrinthe, puzzle)
import assert from "node:assert/strict";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

export const T0 = 1_000_000;
export const act = (G, s, pid, a, dt = 1000) => apply(G, s, pid, { seed: 1, now: T0 + dt, ...a });
export const begin = (G, n, settings = {}, seed = 3) => start(G, Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "J" + i })), settings, seed, T0);

export function checkOptions(G) {
  const keys = G.options.map((o) => o.key);
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) {
    assert.ok(o.values.some((v) => v[0] === o.def), o.key);
    assert.ok(o.label.length <= 12, o.label);
    for (const v of o.values) { assert.ok(v[1].length <= 12, v[1]); if (v[2]) assert.ok(v[2].length <= 18, v[2]); }
  }
  assert.ok(!keys.includes("level") && !keys.includes("turnTime") && !keys.includes("mode"));
  assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
  assert.equal(G.modes[0].name, "Classique");
  assert.deepEqual(G.modes[0].set, Object.fromEntries(G.options.map((o) => [o.key, o.def])));
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  for (const m of G.modes) assert.deepEqual(Object.keys(m.set).sort(), keys.slice().sort());
  assert.ok(!/\u2014/.test(JSON.stringify([G.meta, G.options, G.modes])));
  assert.equal(G.meta.race, true);
  // réglages absents ou invalides : défauts
  const bad = Object.fromEntries(keys.map((k) => [k, "n'importe quoi"]));
  const a = begin(G, 2, { ...bad, level: 9 }), b = begin(G, 2, {});
  assert.equal(JSON.stringify(a), JSON.stringify(b));
}

export function checkPlayouts(G) {
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) for (const level of [1, 3]) {
    const { st } = playout(G, n, 7 + n * 3 + level, { settings: { ...m.set, level } });
    assert.ok(JSON.stringify(st).length < 30000, "état trop gros " + JSON.stringify(st).length);
  }
  timeoutPlayout(G, G.meta.min, 4, { turnTime: 10 });
  timeoutPlayout(G, 3, 5, { turnTime: 20 });
}

// fin de course au temps limite, tic d'horloge et abandon
export function checkRace(G, settings = {}) {
  let s = begin(G, 3, settings);
  assert.deepEqual(G.toAct(s), ["p0", "p1", "p2"]);
  s = act(G, s, "p0", { type: "tick" });
  assert.ok(!s.result, "un tic avant la fin ne change rien");
  s = act(G, s, "p1", { type: "giveup" });
  assert.equal(s.p.p1.st, "out");
  assert.deepEqual(G.toAct(s), ["p0", "p2"]);
  assert.throws(() => act(G, s, "p1", { type: "giveup" }), /fini/);
  assert.throws(() => act(G, s, "zz", { type: "tick" }), /ne joues pas/);
  const lim = s.limit * 1000;
  s = act(G, s, "p0", { type: "tick" }, lim + 5);
  return s;
}
