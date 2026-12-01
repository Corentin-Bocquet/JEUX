// Vérifications communes aux jeux d'ambiance (actionverite, jamais, susceptible, tupreferes)
import assert from "node:assert/strict";
import { start } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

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
  const id = G.meta.id;
  assert.ok(!/\u2014/.test(JSON.stringify([G.meta, G.options, G.modes])), id);
}

export function checkPlayouts(G) {
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) for (const level of [1, 3]) {
    const { st } = playout(G, n, 7 + n * 3 + level, { settings: { ...m.set, level } });
    assert.ok(JSON.stringify(st).length < 30000, "état trop gros " + JSON.stringify(st).length);
  }
  timeoutPlayout(G, G.meta.min, 4, { turnTime: 10 });
  timeoutPlayout(G, G.meta.max, 5, { turnTime: 10 });
}

export const players = (n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "J" + i }));
export const begin = (G, n, settings = {}, seed = 1) => start(G, players(n), settings, seed, 0);
