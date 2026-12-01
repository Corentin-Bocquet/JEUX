import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/charades.js";
import { start, apply } from "../js/engine.js";
import { CHARADES_SRC, DEVINETTES_SRC } from "../js/data/charades_liste.js";
import { judge, squash } from "../js/games/lib/dessine_txt.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P2 = [{ id: "a", name: "A" }, { id: "b", name: "B" }];

test("contenu : 250 énigmes valides, sans doublon", () => {
  assert.ok(G.ITEMS.length >= 250, "taille " + G.ITEMS.length);
  assert.ok(CHARADES_SRC.length >= 150 && DEVINETTES_SRC.length >= 60);
  const seenQ = new Set(), seenA = new Set();
  for (const it of G.ITEMS) {
    const q = it.lines.join(" ");
    assert.ok(!seenQ.has(q), "doublon " + q); seenQ.add(q);
    assert.ok(it.a && squash(it.a).length >= 1, q);
    assert.equal(judge(it.a, [it.a, ...it.alt]), 2);
    for (const x of it.alt) assert.equal(judge(x, [it.a, ...it.alt]), 2, x);
    assert.ok(!/—/.test(q + it.a));
    if (it.t === "c") {
      assert.ok(it.lines.length >= 3 && it.lines.length <= 5, q);
      assert.ok(/^Mon tout /.test(it.lines[it.lines.length - 1]));
      assert.ok(!seenA.has(squash(it.a)), "charade en double : " + it.a); seenA.add(squash(it.a));
      for (const l of it.lines) assert.ok(l.length > 12 && !/\.\.$/.test(l.replace("...", "")), l);
    } else assert.ok(/\?/.test(q), q);
  }
});

test("options et modes", () => {
  for (const o of G.options) { assert.ok(o.label.length <= 12); assert.ok(o.values.some((v) => v[0] === o.def)); for (const v of o.values) assert.ok(!v[2] || v[2].length <= 18); }
  assert.equal(G.modes[0].name, "Classique");
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  const s = start(G, P2, { kind: "devinettes", count: 10 }, 3, 0);
  assert.equal(s.qs.length, 10);
  assert.ok(s.qs.every((i) => G.item(i).t === "d"));
  const c = start(G, P2, { kind: "charades", count: 20 }, 3, 0);
  assert.ok(c.qs.every((i) => G.item(i).t === "c"));
});

test("réponses tapées, essais multiples, points selon la vitesse", () => {
  let s = start(G, P2, { dur: 45 }, 9, 1000);
  const t0 = G.qStart(s);
  const it = G.item(s.qs[0]);
  assert.throws(() => apply(G, s, "a", { type: "guess", t: it.a, now: t0 - 100 }), /arrive/);
  s = apply(G, s, "a", { type: "guess", t: "zzzzzz", now: t0 + 1000 });
  assert.equal(s.miss.a[1], 0);
  s = apply(G, s, "a", { type: "guess", t: it.a.toUpperCase(), now: t0 });
  assert.equal(s.found.a.p, 100);
  assert.throws(() => apply(G, s, "a", { type: "guess", t: it.a, now: t0 + 10 }), /déjà/);
  s = apply(G, s, "b", { type: "time", now: t0 + 2000 });
  assert.equal(s.qi, 0, "pas encore la fin");
  s = apply(G, s, "b", { type: "time", now: t0 + 45000 });
  assert.equal(s.qi, 1);
  assert.equal(s.scores.a, 100);
  assert.equal(s.scores.b, 0);
  const it2 = G.item(s.qs[1]);
  s = apply(G, s, "a", { type: "guess", t: it2.a, now: s.qAt + 22500 });
  assert.equal(s.found.a.p, 70);
  s = apply(G, s, "b", { type: "guess", t: it2.a, now: s.qAt + 45000 });
  assert.equal(s.qi, 2, "tout le monde a trouvé : énigme suivante");
  assert.equal(s.last.f.b.p, 40);
});

test("tolérance des réponses", () => {
  assert.equal(judge("chapo", ["chapeau"]), 0);
  assert.equal(judge("chapau", ["chapeau"]), 2);
  assert.equal(judge("Une montre", ["une montre", "horloge"]), 2);
  assert.equal(judge("l'horloge", ["une montre", "horloge"]), 2);
  assert.equal(judge("6", ["six", "6"]), 2);
});

for (const m of G.modes) {
  test("parties de robots : " + m.name, () => {
    for (const n of [1, 8]) playout(G, n, 4 + n, { settings: { ...m.set, level: 2 }, onStep: (x) => assert.ok(JSON.stringify(x).length < 30000) });
  });
}
test("les délais seuls finissent la partie", () => { timeoutPlayout(G, 2, 5, { turnTime: 10, count: 10 }); });
