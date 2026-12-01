// Vérifications communes aux courses d'arcade (Blocs, Snake, Mémoire des couleurs)
import test from "node:test";
import assert from "node:assert/strict";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";
import { COUNTDOWN, GRACE, deadline } from "../js/games/lib/blocs_arcade.js";

export const T0 = 1_000_000;
export const at = (s, ms) => s.startedAt + COUNTDOWN + ms; // instant (ms de jeu écoulées)

export function commonTests(G, { extra = () => ({}) } = {}) {
  const id = G.meta.id;
  test(`${id} : options et modes bien formés`, () => {
    assert.equal(G.meta.race, true);
    assert.ok(G.options.length >= 2 && G.options.length <= 5);
    for (const o of G.options) {
      assert.ok(o.label.length <= 12, o.label);
      assert.ok(!["level", "turnTime", "mode"].includes(o.key));
      assert.ok(o.values.some((v) => v[0] === o.def));
      for (const v of o.values) assert.ok(!v[2] || v[2].length <= 18, v[2]);
    }
    assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
    assert.equal(G.modes[0].name, "Classique");
    for (const o of G.options) assert.equal(G.modes[0].set[o.key], o.def, "Classique = défauts");
    const combos = G.modes.map((m) => JSON.stringify(G.options.map((o) => m.set[o.key])));
    assert.equal(new Set(combos).size, combos.length, "modes distincts");
    // valeurs invalides : retour au défaut
    for (const o of G.options) assert.equal(G.opt({ [o.key]: "n'importe quoi" }, o.key), o.def);
    const txt = JSON.stringify([G.meta, G.options, G.modes]);
    assert.ok(!txt.includes("\u2014"), "pas de tiret cadratin");
  });

  test(`${id} : parties complètes des robots, chaque mode, 1 et 8 joueurs`, () => {
    for (const m of G.modes) for (const n of [1, 2, 8]) for (const level of [1, 2, 3]) {
      const { st } = playout(G, n, 11 + n * 7 + level, { settings: { ...m.set, level } });
      assert.ok(JSON.stringify(st).length < 30000, "état compact");
      for (const x of st.result.ranking) assert.ok(Number.isInteger(x.score) && x.score >= 0);
    }
  });

  test(`${id} : les délais seuls finissent la partie`, () => {
    for (const tt of [20, 60]) {
      const st = timeoutPlayout(G, 3, 5, { turnTime: tt });
      assert.ok(st.result);
    }
  });

  test(`${id} : scores contrôlés (entier, jamais en baisse, plausibles)`, () => {
    let s = start(G, [{ id: "a" }, { id: "b" }], {}, 3, T0);
    assert.deepEqual(G.toAct(s), ["a", "b"]);
    const go = (pid, a, ms) => (s = apply(G, s, pid, { seed: 1, now: at(s, ms), ...extra(a), ...a }));
    assert.throws(() => go("a", { type: "progress", score: -1 }, 5000), /Score invalide/);
    assert.throws(() => go("a", { type: "progress", score: 1.5 }, 5000), /Score invalide/);
    assert.throws(() => go("a", { type: "progress", score: "3" }, 5000), /Score invalide/);
    assert.throws(() => go("a", { type: "progress", score: 1e9 }, 5000), /impossible/);
    assert.throws(() => go("a", { type: "voler" }, 5000), /inconnue/);
    assert.throws(() => go("z", { type: "tick" }, 5000), /ne joues pas/);
    go("a", { type: "progress", score: 2 }, 20000);
    assert.equal(s.p.a.sc, 2);
    assert.equal(G.result(s), null);
    assert.throws(() => go("a", { type: "progress", score: 1 }, 21000), /baisser/);
    go("a", { type: "end", score: 3 }, 22000);
    assert.equal(s.p.a.st, "end");
    assert.deepEqual(G.toAct(s), ["b"]);
    assert.throws(() => go("a", { type: "progress", score: 4 }, 23000), /déjà fini/);
    go("b", { type: "end", score: 1 }, 24000);
    assert.ok(s.result, "tout le monde a fini");
    assert.deepEqual(s.result.ranking.map((x) => [x.id, x.rank, x.score]), [["a", 1, 3], ["b", 2, 1]]);
  });

  test(`${id} : fin au temps limite, après la petite marge`, () => {
    let s = start(G, [{ id: "a" }, { id: "b" }], { dur: 60 }, 3, T0);
    const dl = deadline(s);
    assert.equal(dl, T0 + COUNTDOWN + 60000);
    s = apply(G, s, "a", { type: "progress", score: 1, seed: 1, now: at(s, 30000), ...extra({}) });
    s = apply(G, s, "b", { type: "tick", seed: 1, now: dl + 10 });
    assert.equal(s.result, undefined, "marge pour envoyer les derniers scores");
    s = apply(G, s, "b", { type: "end", score: 2, seed: 1, now: dl + 1000, ...extra({}) });
    assert.equal(s.result, undefined);
    s = apply(G, s, "b", { type: "tick", seed: 1, now: dl + GRACE + 1 });
    assert.ok(s.result);
    assert.equal(s.p.a.st, "time");
    assert.deepEqual(s.result.ranking.map((x) => x.id), ["b", "a"]);
  });

  test(`${id} : robots plausibles, réguliers, et le joueur parti s'arrête`, () => {
    for (const m of G.modes) for (const level of [1, 2, 3]) {
      const players = Array.from({ length: 8 }, (_, i) => ({ id: "p" + i, bot: true }));
      const s = start(G, players, { ...m.set, level }, 99 + level, T0);
      for (const pid of s.ids) {
        let prev = -1;
        for (let ms = 0; ms <= s.dur * 1000; ms += 1000) {
          const b = G.botAt(s, pid, ms);
          assert.ok(b.score >= prev, "jamais en baisse"); prev = b.score;
          assert.ok(b.score <= (G.maxScore ? G.maxScore(s, ms) : G.maxOf(s, ms).score), `${m.id} niveau ${level} : ${b.score} à ${ms} ms`);
        }
      }
      const d = G.botDelay(s, "p0", { next: () => 0.5 });
      assert.ok(d >= 1500 && d <= 4000);
    }
    const s = start(G, [{ id: "a", bot: true }, { id: "h" }], {}, 3, T0);
    s.p.h.sc = 4;
    assert.deepEqual(G.bot(s, "h"), { type: "end", score: 4 });
    assert.deepEqual(G.auto(s, "h"), { type: "tick" });
  });

  test(`${id} : robots plus forts selon le niveau`, () => {
    const avg = (level) => {
      let t = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const s = start(G, [{ id: "r", bot: true }], { level, ...G.modes[0].set }, seed, T0);
        t += G.botAt(s, "r", s.dur * 1000).score;
      }
      return t / 30;
    };
    const [a, b, c] = [avg(1), avg(2), avg(3)];
    assert.ok(a < b && b < c, `${a} < ${b} < ${c}`);
  });
}
