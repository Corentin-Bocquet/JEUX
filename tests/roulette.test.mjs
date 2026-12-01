import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/roulette.js";
import { start, apply } from "../js/engine.js";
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
});

test("roues : 37 et 38 cases, chaque numéro une fois, 18 rouges", () => {
  assert.equal(G.WHEEL_EU.length, 37);
  assert.equal(new Set(G.WHEEL_EU).size, 37);
  assert.equal(G.WHEEL_US.length, 38);
  assert.equal(new Set(G.WHEEL_US).size, 38);
  assert.equal(G.RED.length, 18);
  // les couleurs alternent sur la roue européenne
  for (let i = 1; i < 37; i++) assert.notEqual(G.colorOf(G.WHEEL_EU[i]), G.colorOf(G.WHEEL_EU[(i % 36) + 1]));
});

test("paiements exacts de chaque type de mise", () => {
  const pays = { "17": 35, "17-20": 17, "16-17": 17, "13-14-15": 11, "16-17-19-20": 8, "13-14-15-16-17-18": 5, c1: 2, d3: 2, rouge: 1, passe: 1, "0-1-2-3": 8, "0-1-2": 11 };
  for (const [k, p] of Object.entries(pays)) assert.equal(G.betInfo(k, false).pay, p, k);
  assert.equal(G.betInfo("0-1-2-3-37", true).pay, 6);
  assert.equal(G.betInfo("0-37", true).pay, 17);
  assert.equal(G.betInfo("37", false), null, "pas de double zéro en européenne");
  assert.equal(G.betInfo("17-21", false), null, "cheval impossible");
  assert.equal(G.betInfo("3-4", false), null, "3 et 4 ne se touchent pas");
  assert.equal(G.betInfo("15-16-18-19", false), null, "carré impossible");
  // espérance identique pour toutes les mises : -1/37 en européenne
  for (const k of G.allBetKeys(false)) {
    const b = G.betInfo(k, false);
    assert.ok(Math.abs((b.n.length * (b.pay + 1)) / 37 - 1 + 1 / 37) < 1e-9, k);
  }
  assert.equal(G.allBetKeys(false).filter((k) => G.betInfo(k, false).n.length === 2).length, 60);
  assert.equal(G.allBetKeys(false).filter((k) => G.betInfo(k, false).n.length === 4).length, 23);
});

function forceSpin(s, n) {
  // trouve une graine qui donne le numéro voulu
  for (let seed = 1; seed < 100000; seed++) {
    const t = apply(G, JSON.parse(JSON.stringify(s)), "b", { type: "bets", bets: [], seed, now: 5 });
    if (t.spin && t.spin.n === n) return t;
  }
  throw new Error("introuvable");
}

test("une manche : mises, gains, refus", () => {
  let s = start(G, P, {}, 1, 0);
  assert.equal(s.bank.a, 1000);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [["rouge", 2000]] }), /Pas assez/);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [["37", 10]] }), /inconnue/);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [["rouge", 0]] }), /Montant/);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [["rouge", 2.5]] }), /Montant/);
  s = apply(G, s, "a", { type: "bets", bets: [["17", 10], ["rouge", 50], ["17-20", 20], ["d2", 30]] });
  assert.equal(s.bank.a, 890);
  assert.throws(() => apply(G, s, "a", { type: "bets", bets: [] }), /déjà/);
  s = forceSpin(s, 17); // 17 noir, 2e douzaine
  assert.equal(s.phase, "spin");
  assert.equal(s.bank.a, 890 + 10 * 36 + 20 * 18 + 30 * 3);
  assert.equal(s.net.a, 360 + 360 + 90 - 110);
  assert.equal(s.net.b, 0);
  s = apply(G, s, "a", { type: "next" });
  s = apply(G, s, "b", { type: "next" });
  assert.equal(s.phase, "bet");
  assert.equal(s.roundNo, 2);
  assert.deepEqual(s.bets.a, []);
});

test("le zéro fait perdre les chances simples", () => {
  let s = start(G, P, {}, 1, 0);
  s = apply(G, s, "a", { type: "bets", bets: [["rouge", 100], ["noir", 100], ["0", 10]] });
  s = forceSpin(s, 0);
  assert.equal(s.bank.a, 800 - 10 + 360);
});

test("joueur ruiné : il ne mise plus, la partie continue", () => {
  let s = start(G, P, { tapis: 500 }, 1, 0);
  s = apply(G, s, "a", { type: "bets", bets: [["0", 500]] });
  s = forceSpin(s, 5);
  assert.equal(s.bank.a, 0);
  s = apply(G, s, "a", { type: "next" });
  s = apply(G, s, "b", { type: "next" });
  assert.deepEqual(G.toAct(s), ["b"]);
});

test("américaine : 0 et 00", () => {
  let s = start(G, P, { roue: "us" }, 1, 0);
  s = apply(G, s, "a", { type: "bets", bets: [["37", 10], ["0-1-2-3-37", 10]] });
  s = forceSpin(s, 37);
  assert.equal(s.bank.a, 980 + 360 + 70);
});

test("parties complètes par les robots, chaque mode, 1 et 8 joueurs", () => {
  for (const m of G.modes) for (const n of [1, 8]) for (const level of [1, 3]) {
    const { st } = playout(G, n, 11 + n + level, { settings: { ...m.set, level } });
    assert.equal(st.result.ranking.length, n);
    for (const id of st.ids) assert.ok(st.bank[id] >= 0);
  }
});

test("les délais seuls finissent la partie", () => {
  const st = timeoutPlayout(G, 3, 5);
  assert.ok(st.result);
  assert.equal(st.bank.p0, 1000, "personne n'a misé");
});

test("robot audacieux au dernier tour : il protège son avance", () => {
  let s = start(G, P, { level: 3, rounds: 5 }, 1, 0);
  s.roundNo = 5; s.bank.a = 3000; s.bank.b = 900;
  const a = G.bot(s, "a", { next: () => 0.5, int: () => 0, pick: (l) => l[0] });
  assert.ok(a.bets.reduce((x, y) => x + y[1], 0) <= 100);
  const b = G.bot(s, "b", { next: () => 0.5, int: () => 0, pick: (l) => l[0] });
  assert.equal(b.bets.reduce((x, y) => x + y[1], 0), 900, "il tente le tout pour le tout");
});
