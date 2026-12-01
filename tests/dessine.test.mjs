import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/dessine.js";
import { start, apply } from "../js/engine.js";
import { WORDS } from "../js/data/dessine_mots.js";
import { PICTOS } from "../js/data/dessine_pictos.js";
import { judge, hintCount } from "../js/games/lib/dessine_txt.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P3 = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C", bot: true }];

test("données : mots uniques, pictogrammes valides et connus", () => {
  assert.ok(WORDS.length >= 400);
  const seen = new Set();
  for (const x of WORDS) { assert.ok(!seen.has(x.w), "doublon " + x.w); seen.add(x.w); }
  for (const [w, list] of Object.entries(PICTOS)) {
    assert.ok(seen.has(w), "picto sans mot : " + w);
    assert.ok(list.length > 0, "picto vide : " + w);
    const st = G.pictoStrokes(w);
    for (const s of st) { assert.ok(s.pts.length > 0); for (const [x, y] of s.pts) assert.ok(x >= 0 && x < G.W && y >= 0 && y < G.H); }
  }
  assert.ok(Object.keys(PICTOS).length >= 100);
});

test("options et modes bien formés", () => {
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) { assert.ok(o.label.length <= 12); assert.ok(o.values.some((v) => v[0] === o.def)); for (const v of o.values) assert.ok(!v[2] || v[2].length <= 18, v[2]); }
  assert.equal(G.modes[0].name, "Classique");
  const combos = new Set(G.modes.map((m) => JSON.stringify(m.set)));
  assert.equal(combos.size, G.modes.length);
});

test("comparaison tolérante", () => {
  assert.equal(judge("Étoile de mer", ["étoile de mer"]), 2);
  assert.equal(judge("c'est un chat", ["chat"]), 2);
  assert.equal(judge("parapluei", ["parapluie"]), 2);
  assert.equal(judge("chats", ["chat"]), 2);
  assert.equal(judge("main", ["pain"], new Set(["main", "pain"])), 0);
  assert.equal(judge("chien", ["chat"]), 0);
  assert.equal(judge("hippopotme", ["hippopotame"]), 2);
  assert.equal(judge("crocodle", ["crocodile"]), 2);
  assert.equal(hintCount(6, 0.1, 1), 0);
  assert.ok(hintCount(6, 0.95, 1) >= 1);
  assert.equal(hintCount(6, 0.95, 0), 0);
  assert.ok(hintCount(8, 0.9, 2) > hintCount(8, 0.9, 1));
});

test("tour complet : choix, paquets de traits, propositions, points", () => {
  let s = start(G, P3, { dur: 60 }, 11, 1000);
  assert.deepEqual(G.toAct(s), ["a"]);
  assert.ok(s.ch.some((i) => G.hasPicto(i)), "au moins un mot dessinable par un robot");
  assert.throws(() => apply(G, s, "b", { type: "choose", i: 0, now: 2000 }), /pas à toi/);
  s = apply(G, s, "a", { type: "choose", i: 1, now: 5000 });
  assert.equal(s.ph, "draw");
  const word = WORDS[s.w].w;
  assert.throws(() => apply(G, s, "b", { type: "draw", d: "00AAA", now: 5100 }), /pas toi/);
  assert.throws(() => apply(G, s, "a", { type: "draw", d: "z9AAA", now: 5100 }), /invalide/);
  s = apply(G, s, "a", { type: "draw", d: "52" + G.encPt(10, 10) + G.encPt(50, 60), now: 5500 });
  s = apply(G, s, "a", { type: "draw", d: "+" + G.encPt(80, 90) + "|a3" + G.encPt(300, 200), now: 6000 });
  assert.equal(s.d.length, 2);
  assert.deepEqual(G.decStroke(s.d[0]).pts, [10, 10, 50, 60, 80, 90]);
  assert.equal(G.decStroke(s.d[1]).c, 10);
  s = apply(G, s, "a", { type: "undo", now: 6100 });
  assert.equal(s.d.length, 1);
  assert.throws(() => apply(G, s, "a", { type: "guess", t: word, now: 6200 }), /dessines/);
  s = apply(G, s, "b", { type: "guess", t: "zzzz", now: 6300 });
  assert.equal(s.chat.length, 1);
  s = apply(G, s, "b", { type: "guess", t: word.toUpperCase(), now: s.t0 + 30000 });
  assert.equal(s.found.b, 30 + 35);
  assert.throws(() => apply(G, s, "b", { type: "guess", t: word, now: s.t0 + 31000 }), /déjà trouvé/);
  // temps pas encore écoulé : rien ne change
  const seq = s.turn;
  s = apply(G, s, "c", { type: "time", now: s.t0 + 1000 });
  assert.equal(s.turn, seq);
  s = apply(G, s, "c", { type: "time", now: s.end + 1 });
  assert.equal(s.turn, 1);
  assert.equal(s.scores.b, 65);
  assert.equal(s.scores.a, Math.round((0.75 * 65) / 2));
  assert.equal(s.ph, "choose");
  assert.equal(s.drawer, "b");
  assert.equal(s.last.w >= 0, true);
});

test("tout le monde trouve : le tour se termine aussitôt ; trop d'encre refusée", () => {
  let s = start(G, P3, {}, 5, 0);
  s = apply(G, s, "a", { type: "choose", i: 0, now: 3000 });
  const w = WORDS[s.w].w;
  const big = "00" + G.encPt(1, 1).repeat(1990);
  for (let i = 0; i < 6; i++) s = apply(G, s, "a", { type: "draw", d: big, now: 3100 + i });
  assert.throws(() => apply(G, s, "a", { type: "draw", d: big, now: 3200 }), /trop chargé/);
  assert.ok(JSON.stringify(s).length < 50000);
  s = apply(G, s, "a", { type: "clear", now: 3300 });
  assert.equal(s.d.length, 0);
  s = apply(G, s, "b", { type: "guess", t: w, now: 4000 });
  s = apply(G, s, "c", { type: "guess", t: w, now: 4000 });
  assert.equal(s.turn, 1);
});

test("robot dessinateur : trace son pictogramme jusqu'au bout", () => {
  let s = start(G, [{ id: "r", name: "R", bot: true }, { id: "h", name: "H" }], {}, 3, 0);
  s = apply(G, s, "r", { ...G.bot(s, "r", { pick: (a) => a[0], int: () => 0, next: () => 0 }), now: 3000 });
  const want = G.pictoStrokes(WORDS[s.w].w);
  let n = 0, a;
  while ((a = G.bot(s, "r", null)) && n < 500) { s = apply(G, s, "r", { ...a, now: 3000 + n }); n++; }
  assert.equal(s.d.length, want.length);
  s.d.forEach((x, i) => assert.equal(G.decStroke(x).pts.length / 2, want[i].pts.length));
  assert.ok(n >= 3, "tracé en plusieurs paquets");
});

for (const m of G.modes) {
  test("parties de robots : mode " + m.name, () => {
    for (const n of [2, 8]) {
      const { st } = playout(G, n, 7 + n, { settings: { ...m.set, level: 2 }, onStep: (x) => assert.ok(JSON.stringify(x).length < 50000) });
      assert.equal(st.ph, "end");
    }
  });
}
test("les délais seuls finissent la partie", () => { timeoutPlayout(G, 3, 9); });
