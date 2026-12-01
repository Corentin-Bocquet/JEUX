import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/courses.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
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
  assert.equal(new Set(G.NAMES).size, G.NAMES.length);
});

test("partants, formes et cotes cohérentes", () => {
  for (const n of [6, 8]) {
    const s = start(G, P, { chevaux: n }, 3, 0);
    assert.equal(s.field.length, n);
    assert.equal(new Set(s.field.map((f) => f.name)).size, n);
    for (const f of s.field) {
      assert.ok(f.win >= 1.1 && f.place >= 1.1 && f.place <= f.win, f.name);
      assert.match(f.form, /^\d(-\d){3}$/);
    }
    // le meilleur cheval a la plus petite cote (à peu près)
    const best = s.field.reduce((a, b) => (b.str > a.str ? b : a));
    assert.ok(best.win <= Math.min(...s.field.map((f) => f.win)) * 1.8);
    assert.ok(JSON.stringify(s).length < 30000);
  }
});

test("la course est déterminée par la graine et a des rebondissements", () => {
  const str = [0.2, 0.4, 0.6, 0.8, 0.5, 0.3];
  const a = G.simRace(str, true, rng(42)), b = G.simRace(str, true, rng(42));
  assert.deepEqual(a, b);
  let upsets = 0, falls = 0, evs = 0;
  for (let k = 0; k < 300; k++) {
    const r = G.simRace(str, true, rng(k + 1));
    if (r.order[0] !== 3) upsets++;
    falls += r.fell.length; evs += r.ev.length;
    assert.equal(r.order.length + r.fell.length, 6);
    for (const p of r.pos) for (let t = 1; t < p.length; t++) assert.ok(p[t] >= p[t - 1]);
  }
  assert.ok(upsets > 60 && upsets < 270, "le favori ne gagne pas toujours : " + upsets);
  assert.ok(falls > 0 && evs > 300);
  assert.equal(G.simRace(str, false, rng(1)).fell.length, 0, "pas de chute en plat");
});

test("paris : paiement gagnant et placé, refus", () => {
  let s = start(G, P, {}, 1, 0);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [[9, "g", 10]] }), /inconnu/);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [[1, "x", 10]] }), /Type/);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [[1, "g", 5000]] }), /Pas assez/);
  s = apply(G, s, "a", { type: "bets", bets: [[0, "g", 100], [0, "p", 100], [1, "g", 50]] });
  assert.equal(s.bank.a, 750);
  s = apply(G, s, "b", { type: "bets", bets: [], seed: 77, now: 1 });
  assert.equal(s.phase, "race");
  const o = s.race.order;
  let back = 0;
  if (o[0] === 0) back += Math.floor(100 * s.field[0].win);
  if (o.slice(0, 3).includes(0)) back += Math.floor(100 * s.field[0].place);
  if (o[0] === 1) back += Math.floor(50 * s.field[1].win);
  assert.equal(s.bank.a, 750 + back);
  assert.equal(s.net.a, back - 250);
  s = apply(G, s, "a", { type: "next" });
  assert.throws(() => apply(G, s, "a", { type: "next" }), /attend/);
  s = apply(G, s, "b", { type: "next", seed: 5 });
  assert.equal(s.raceNo, 2);
  assert.equal(s.phase, "bet");
});

test("parties complètes par les robots, chaque mode, 1 et 8 joueurs", () => {
  for (const m of G.modes) for (const n of [1, 8]) for (const level of [1, 3]) playout(G, n, 21 + n + level, { settings: { ...m.set, level } });
});

test("les délais seuls finissent la partie", () => {
  assert.ok(timeoutPlayout(G, 2, 4).result);
});
