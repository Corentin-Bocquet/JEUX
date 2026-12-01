import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/totem.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P3 = [{ id: "a" }, { id: "b" }, { id: "c" }];
const total = (s) => s.order.reduce((n, id) => n + G.cardsOf(s, id), 0) + s.pot.length;
// état contrôlé : pioches imposées
function rig(hands, set = {}) {
  const s = start(G, hands.map((_, i) => ({ id: "abcdefgh"[i] })), set, 1, 0);
  s.order.forEach((id, i) => { s.hand[id] = hands[i].slice(); s.up[id] = []; });
  s.cur = 0; s.duel = null; s.pot = [];
  return s;
}

test("paquet : bonnes tailles, cartes valides, spéciales en option", () => {
  for (const n of [2, 5, 8]) for (const per of [8, 12, 16]) {
    const s = start(G, Array.from({ length: n }, (_, i) => ({ id: "p" + i })), { cards: per }, n * per, 0);
    for (const id of s.order) assert.equal(s.hand[id].length, per);
    const all = s.order.flatMap((id) => s.hand[id]);
    assert.equal(all.filter(G.isSpecial).length, Math.max(2, n));
    for (const c of all) if (!G.isSpecial(c)) { assert.ok(G.shapeOf(c) < 8); assert.ok(G.colorOf(c) < 4); }
  }
  const s = start(G, P3, { specials: false, shapes: 6 }, 3, 0);
  const all = s.order.flatMap((id) => s.hand[id]);
  assert.equal(all.filter(G.isSpecial).length, 0);
  assert.ok(all.every((c) => G.shapeOf(c) < 6));
  assert.equal(G.SHAPES.length, 12);
  assert.equal(new Set(G.SHAPES).size, 12);
});

test("retourner à son tour, duel sur la forme, le premier gagne", () => {
  // a : étoile rouge puis ... ; b : étoile bleue (même forme)
  let s = rig([[52, 0], [33, 1], [44, 22]]);
  assert.throws(() => apply(G, s, "b", { type: "flip" }), /tour/);
  s = apply(G, s, "a", { type: "flip" });
  assert.equal(G.top(s, "a"), 0);
  assert.deepEqual(G.toAct(s), ["b"]);
  s = apply(G, s, "b", { type: "flip" });
  assert.ok(s.duel, "deux étoiles : duel");
  assert.deepEqual(s.duel.ids.sort(), ["a", "b"]);
  assert.deepEqual(G.toAct(s).sort(), ["a", "b"]);
  assert.throws(() => apply(G, s, "c", { type: "flip" }), /Duel/);
  const before = total(s);
  const ev = s.ev;
  s = apply(G, s, "b", { type: "grab", ev });
  assert.equal(s.last.ok, true);
  // b donne son tas à a, a reprend aussi le sien
  assert.equal(s.up.b.length, 0); assert.equal(s.up.a.length, 0);
  assert.equal(s.hand.a.length, 3); assert.equal(s.hand.b.length, 1);
  assert.equal(total(s), before);
  // la deuxième écriture arrive trop tard
  assert.throws(() => apply(G, s, "a", { type: "grab", ev }), /Trop tard/);
  // le perdant retourne ensuite
  assert.deepEqual(G.toAct(s), ["a"]);
});

test("les couleurs ne comptent pas, attraper à tort coûte cher", () => {
  let s = rig([[0], [11], [22, 12]]);
  s = apply(G, s, "a", { type: "flip" });
  s = apply(G, s, "b", { type: "flip" });
  assert.equal(s.duel, null, "même couleur, formes différentes : pas de duel");
  const before = total(s);
  s = apply(G, s, "c", { type: "grab", ev: s.ev });
  assert.equal(s.last.ok, false);
  assert.equal(s.hand.c.length, 4);
  assert.equal(s.up.a.length + s.up.b.length, 0);
  assert.equal(total(s), before);
  // a et b n'ont plus aucune carte : ils gagnent ensemble
  assert.ok(s.result);
  const rk = Object.fromEntries(s.result.ranking.map((r) => [r.id, r]));
  assert.equal(rk.a.rank, 1); assert.equal(rk.b.rank, 1); assert.equal(rk.c.rank, 3); assert.equal(rk.c.score, 4);
});

test("cartes spéciales : tous ensemble, ruée, couleurs", () => {
  // tous ensemble : b et c retournent aussi
  let s = rig([[1, G.SP.ALL], [5, 30], [6, 31]]);
  s = apply(G, s, "a", { type: "flip" });
  assert.equal(G.top(s, "b"), 30); assert.equal(G.top(s, "c"), 31);
  assert.ok(s.duel && s.duel.ids.includes("b") && s.duel.ids.includes("c"));
  // ruée : tout le monde peut attraper, le gagnant pose son tas sous le totem
  s = rig([[1, G.SP.RUSH], [5, 30], [6, 41]]);
  s.up.b = [2, 3];
  s = apply(G, s, "a", { type: "flip" });
  assert.deepEqual(G.toAct(s).sort(), ["a", "b", "c"]);
  s = apply(G, s, "b", { type: "grab", ev: s.ev });
  assert.equal(s.pot.length, 2); assert.equal(s.up.b.length, 0);
  // couleurs : les duels se jouent sur la couleur jusqu'au prochain duel
  s = rig([[1, G.SP.COLOR], [5, 11], [6, 41]]);
  s = apply(G, s, "a", { type: "flip" });
  assert.equal(s.colorMode, true);
  s = apply(G, s, "b", { type: "flip" });
  assert.equal(s.duel, null);
  s = apply(G, s, "c", { type: "flip" });
  assert.ok(s.duel, "41 et 11 : même couleur");
  s = apply(G, s, "c", { type: "grab", ev: s.ev });
  assert.equal(s.colorMode, false);
});

test("pioches vides : on passe, puis on remélange", () => {
  let s = rig([[0], [], [22]]);
  s.up.b = [45];
  s = apply(G, s, "a", { type: "flip" });
  assert.deepEqual(G.toAct(s), ["c"], "b n'a plus de pioche : il est sauté");
  s = apply(G, s, "c", { type: "flip" });
  // personne n'a plus de pioche : les tas sont remélangés, chacun garde son nombre de cartes
  assert.equal(s.hand.a.length + s.hand.b.length + s.hand.c.length, 3);
  assert.equal(s.hand.b.length, 1);
});

test("parties complètes avec robots, chaque mode, 2 et 8 joueurs", () => {
  for (const m of G.modes) for (const n of [2, 8]) {
    const { st } = playout(G, n, 5 + n, { settings: m.set });
    assert.ok(st.order.some((id) => G.cardsOf(st, id) === 0) || st.flips >= 500);
    assert.ok(JSON.stringify(st).length < 30000);
  }
  for (let seed = 1; seed <= 10; seed++) playout(G, 2 + (seed % 7), seed, { settings: { level: 1 + (seed % 3) } });
  timeoutPlayout(G, 3, 3, { turnTime: 10, cards: 8 });
});

test("réflexes des robots selon le niveau", () => {
  const s = rig([[0], [1], [2]]);
  s.duel = { ids: ["a", "b"], kind: "match" };
  const r = { next: () => 0.5 };
  const d = (lvl) => { s.level = lvl; return G.botDelay(s, "a", r); };
  assert.ok(d(1) > d(2) && d(2) > d(3));
  s.level = 1; assert.ok(G.botDelay(s, "a", { next: () => 1 }) <= 1500);
  s.level = 3; assert.ok(G.botDelay(s, "a", { next: () => 0 }) >= 500);
  assert.deepEqual(G.bot(s, "a"), { type: "grab", ev: s.ev });
  assert.equal(G.bot(s, "c"), null);
});

test("options et modes bien formés", () => {
  const keys = G.options.map((o) => o.key);
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) {
    assert.ok(o.label.length <= 12);
    assert.ok(o.values.some((v) => v[0] === o.def));
    for (const v of o.values) { assert.ok(v[1].length <= 12, v[1]); if (v[2]) assert.ok(v[2].length <= 18, v[2]); }
  }
  assert.ok(!keys.includes("level") && !keys.includes("turnTime") && !keys.includes("mode"));
  assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
  assert.equal(G.modes[0].name, "Classique");
  assert.deepEqual(G.modes[0].set, Object.fromEntries(G.options.map((o) => [o.key, o.def])));
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  const s = start(G, P3, { shapes: 7, cards: 99, specials: "x", help: "y" }, 1, 0);
  assert.equal(s.shapes, 8); assert.equal(s.hand.a.length, 12); assert.equal(s.help, false);
});
