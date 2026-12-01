import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/flechettes.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const defaults = () => Object.fromEntries(G.options.map((o) => [o.key, o.def]));
const P2 = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const at = (n, m) => { const [x, y] = G.targetPoint(n, m); return { type: "throw", x, y }; };
const miss = { type: "throw", x: 1.3, y: 1.3 };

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

test("cible : secteurs, doubles, triples, centre", () => {
  assert.equal(G.ORDER.length, 20);
  assert.equal(new Set(G.ORDER).size, 20);
  assert.deepEqual(G.scoreAt(0, 0), { n: 25, m: 2, pts: 50 });
  assert.deepEqual(G.scoreAt(0.06, 0), { n: 25, m: 1, pts: 25 });
  assert.equal(G.scoreAt(0, -0.8).n, 20);
  assert.equal(G.scoreAt(0.8, 0).n, 6);
  assert.equal(G.scoreAt(0, 0.8).n, 3);
  assert.equal(G.scoreAt(-0.8, 0).n, 11);
  assert.equal(G.scoreAt(0, -1.05).pts, 0);
  for (const n of G.ORDER) for (const m of [1, 2, 3]) {
    const [x, y] = G.targetPoint(n, m);
    assert.deepEqual(G.scoreAt(x, y), { n, m, pts: n * m }, `${n}x${m}`);
  }
  // voisins du 20 : 5 à gauche, 1 à droite
  assert.equal(G.scoreAt(-0.25, -0.8).n, 5);
  assert.equal(G.scoreAt(0.25, -0.8).n, 1);
});

test("501 : dépassement annulé, sortie double obligatoire", () => {
  let s = start(G, P2, { variante: "501", sortie: true }, 1, 0);
  s.pl.a.rest = 40;
  s = apply(G, s, "a", at(20, 1)); // 20
  assert.equal(s.pl.a.rest, 20);
  s = apply(G, s, "a", at(20, 1)); // 0 mais pas un double : dépassé
  assert.equal(s.pl.a.rest, 40);
  assert.equal(s.last.ev, "bust");
  assert.equal(G.toAct(s)[0], "b", "le tour passe après un dépassement");
  s = apply(G, s, "b", miss); s = apply(G, s, "b", miss); s = apply(G, s, "b", miss);
  assert.equal(s.pl.b.rest, 501);
  s = apply(G, s, "a", at(19, 1)); // 21 restant
  s = apply(G, s, "a", at(20, 1)); // 1 restant : interdit en sortie double
  assert.equal(s.pl.a.rest, 40);
  s = apply(G, s, "b", miss); s = apply(G, s, "b", miss); s = apply(G, s, "b", miss);
  s = apply(G, s, "a", at(20, 2));
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "a");
  assert.equal(s.result.ranking[0].score, 0);
  assert.throws(() => apply(G, s, "b", miss));
});

test("301 sortie libre : finir sur un simple", () => {
  let s = start(G, P2, { variante: "301", sortie: false }, 1, 0);
  s.pl.a.rest = 5;
  s = apply(G, s, "a", at(5, 1));
  assert.ok(s.result);
  assert.throws(() => apply(G, start(G, P2, {}, 1, 0), "b", miss), /tour/);
});

test("cricket : fermeture et points", () => {
  let s = start(G, P2, { variante: "cricket" }, 1, 0);
  s = apply(G, s, "a", at(20, 3));
  assert.equal(s.pl.a.marks[0], 3);
  assert.equal(s.last.ev, "close");
  s = apply(G, s, "a", at(20, 2));
  assert.equal(s.pl.a.pts, 40, "20 fermé, ouvert chez B : 40 points");
  s = apply(G, s, "a", at(25, 2));
  assert.equal(s.pl.a.marks[6], 2);
  s = apply(G, s, "b", at(20, 3));
  s = apply(G, s, "b", at(20, 1));
  assert.equal(s.pl.b.pts, 0, "20 fermé par tout le monde : plus de points");
  // victoire : tout fermé avec au moins autant de points
  s = apply(G, s, "b", miss);
  s.pl.a.marks = [3, 3, 3, 3, 3, 3, 2];
  s = apply(G, s, "a", at(25, 1));
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "a");
});

test("horloge : 1 à 20 puis le centre", () => {
  let s = start(G, [{ id: "a" }], { variante: "horloge" }, 1, 0);
  s = apply(G, s, "a", at(2, 1));
  assert.equal(s.pl.a.target, 1, "le 2 ne compte pas avant le 1");
  s = apply(G, s, "a", at(1, 3));
  assert.equal(s.pl.a.target, 2);
  s.pl.a.target = 21;
  s = apply(G, s, "a", at(25, 1));
  assert.ok(s.result);
});

test("limite de tours : le mieux placé gagne", () => {
  let s = start(G, P2, { variante: "501", tours: 10 }, 1, 0);
  for (let t = 0; t < 10; t++) {
    for (let k = 0; k < 3; k++) s = apply(G, s, "a", miss);
    for (let k = 0; k < 3; k++) s = apply(G, s, "b", k === 0 && t === 0 ? at(20, 3) : miss);
  }
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "b");
  assert.equal(s.result.ranking[1].score, 501);
});

test("finitions proposées valides", () => {
  for (let rest = 2; rest <= 40; rest += 2) {
    const t = G.checkoutTarget(rest, true, 1);
    assert.ok(t && t[1] === 2 && (t[0] === 25 ? 50 : t[0] * 2) === rest, String(rest));
  }
  assert.deepEqual(G.checkoutTarget(50, true, 1), [25, 2]);
});

test("parties complètes des robots, chaque mode, 1 et 6 joueurs", () => {
  for (const m of G.modes) for (const n of [1, 6]) for (const lvl of [1, 3]) {
    const { st } = playout(G, n, 11 + n + lvl, { settings: { ...m.set, level: lvl } });
    assert.ok(st.result.ranking.length === n);
  }
});

test("les robots forts finissent souvent un 501", () => {
  let wins = 0;
  for (let k = 0; k < 6; k++) { const { st } = playout(G, 1, 100 + k, { settings: { level: 3 } }); if (st.winner) wins++; }
  assert.ok(wins >= 3, `seulement ${wins} victoires`);
});

test("les délais seuls finissent la partie", () => {
  for (const m of G.modes) timeoutPlayout(G, 2, 5, { ...m.set, turnTime: 10 });
});
