// Vérifications communes aux jeux de mots à deviner (agents, celebrites, interdits, mimes)
import test from "node:test";
import assert from "node:assert/strict";
import { playout, timeoutPlayout } from "./harness.mjs";

export function common(G, { teams = false } = {}) {
  const defaults = () => Object.fromEntries(G.options.map((o) => [o.key, o.def]));
  test(G.meta.id + " : options et modes bien formés", () => {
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
    const txt = JSON.stringify([G.meta, G.options, G.modes]);
    assert.ok(!/\u2014/.test(txt));
    assert.ok(!/codenames|time.?s up|tabou/i.test(txt), "aucun nom de marque");
  });
  test(G.meta.id + " : parties complètes par les robots, chaque mode, min et max joueurs", () => {
    for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) for (const level of [1, 3]) {
      const { st } = playout(G, n, 100 + n * 7 + level, { settings: { ...m.set, level } });
      assert.ok(JSON.stringify(st).length < 30000, "état compact");
      if (teams) {
        assert.equal(st.result.teams.length, 2);
        assert.equal(st.result.teams.flat().length, n);
        for (const t of st.result.teams) assert.equal(new Set(t.map((id) => st.result.ranking.find((x) => x.id === id).rank)).size, 1, "partenaires au même rang");
      }
    }
  });
  test(G.meta.id + " : les délais seuls finissent la partie", () => {
    timeoutPlayout(G, G.meta.min, 5);
    timeoutPlayout(G, G.meta.max, 9, { turnTime: 20 });
  });
  test(G.meta.id + " : réglages invalides = défauts", () => {
    const { st } = playout(G, G.meta.min, 3, { settings: Object.fromEntries(G.options.map((o) => [o.key, "n'importe quoi"])) });
    assert.ok(st.result);
  });
}
