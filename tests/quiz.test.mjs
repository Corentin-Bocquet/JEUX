import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/quiz.js";
import { qStart } from "../js/games/lib/flash.js";
import { QUESTIONS, CATS } from "../js/data/questions.js";
import { pRight, botPick, makeQ } from "../js/games/lib/quiz_q.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P2 = [{ id: "a", name: "A" }, { id: "b", name: "B" }];

test("banque de questions : valide, sans doublon, bien répartie", () => {
  assert.ok(QUESTIONS.length >= 1000, "taille " + QUESTIONS.length);
  const seen = new Set();
  for (const q of QUESTIONS) {
    assert.ok(CATS.some((c) => c.id === q.cat));
    assert.ok([1, 2, 3].includes(q.d), q.q);
    assert.equal(q.a.length, 4, q.q);
    assert.equal(new Set(q.a.map((x) => x.toLowerCase())).size, 4, "réponses en double : " + q.q);
    for (const x of q.a) assert.ok(typeof x === "string" && x.trim().length > 0 && x.length <= 45, q.q);
    assert.ok(q.q.length > 8 && q.q.length <= 130, q.q);
    assert.ok(!seen.has(q.q), "doublon : " + q.q);
    seen.add(q.q);
    assert.ok(!/\u2014/.test(q.q + q.a.join("")));
    assert.ok(!/trivial|qui veut gagner/i.test(q.q + q.a.join("")));
  }
  for (const c of CATS) for (const d of [1, 2, 3]) {
    assert.ok(QUESTIONS.filter((q) => q.cat === c.id && q.d === d).length >= 25, c.id + " niveau " + d);
  }
});

test("mélange des réponses : la bonne est bien repérée", () => {
  const r = rng(4);
  for (const src of QUESTIONS.slice(0, 200)) {
    const q = makeQ(src, r);
    assert.equal(q.c[q.k], src.a[0]);
    assert.deepEqual(q.c.slice().sort(), src.a.slice().sort());
  }
});

test("réponses, rapidité, série et révélation", () => {
  let s = start(G, P2, { count: 10 }, 7, 1000);
  assert.equal(s.qs.length, 10);
  assert.equal(new Set(s.qs.map((q) => q.id)).size, 10);
  const t0 = qStart(s);
  const k = s.qs[0].k;
  assert.throws(() => apply(G, s, "a", { type: "answer", v: 7, now: t0 }), /inconnue/);
  s = apply(G, s, "a", { type: "answer", v: k, now: t0 });
  assert.equal(s.ans.a.p, 200);
  assert.throws(() => apply(G, s, "a", { type: "answer", v: k, now: t0 + 10 }), /déjà/);
  assert.deepEqual(G.toAct(s), ["b"]);
  s = apply(G, s, "b", { type: "answer", v: (k + 1) % 4, now: t0 + 4000 });
  assert.equal(s.qi, 1);
  assert.equal(s.scores.a, 200);
  assert.equal(s.scores.b, 0);
  assert.equal(s.last.ans.b.v, (k + 1) % 4);
  assert.equal(s.last.ans.b.ok, 0);
  assert.equal(s.qAt, t0 + 4000 + s.reveal);
  assert.equal(s.streak.a, 1);
  // deuxième bonne réponse d'affilée à mi-délai : 100 + 50 + 20 de série
  const k2 = s.qs[1].k;
  s = apply(G, s, "a", { type: "answer", v: k2, now: s.qAt + s.win / 2 });
  assert.equal(s.ans.a.p, 170);
  // pas de réponse (délai) : 0 point, série cassée
  s = apply(G, s, "b", { type: "answer", v: null, now: s.qAt + s.win * 2 });
  assert.equal(s.last.ans.b.p, 0);
  assert.equal(s.streak.a, 2);
  assert.equal(s.best.a, 2);
});

test("série plafonnée et sans bonus de rapidité", () => {
  const s = start(G, P2, { speed: false }, 3, 0);
  assert.equal(G.points(s, 9000, 0), 100);
  assert.equal(G.points(s, 0, 3), 160);
  assert.equal(G.points(s, 0, 12), 200);
});

test("catégorie et difficulté respectées", () => {
  for (const c of CATS) {
    const s = start(G, P2, { cat: c.id, count: 20 }, 11, 0);
    assert.equal(s.qs.length, 20);
    for (const q of s.qs) assert.equal(q.cat, c.id);
  }
  const f = start(G, P2, { diff: "facile", count: 20 }, 2, 0);
  assert.ok(f.qs.every((q) => q.d <= 2));
  const e = start(G, P2, { diff: "expert", count: 15 }, 2, 0);
  assert.ok(e.qs.every((q) => q.d >= 2));
  const m = start(G, P2, {}, 2, 0);
  assert.equal(m.qs[0].d, 1); assert.equal(m.qs[9].d, 3);
});

test("parties complètes avec robots, chaque mode, min et max joueurs", () => {
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) {
    for (const level of [1, 3]) playout(G, n, 3 + n + level, { settings: { ...m.set, level } });
  }
  timeoutPlayout(G, 2, 4, { turnTime: 10, count: 10 });
  timeoutPlayout(G, 1, 5, { turnTime: 10 });
});

test("robots : réussite selon le niveau et la difficulté, temps plausible", () => {
  assert.ok(pRight(1, 3) < pRight(2, 3) && pRight(2, 3) < pRight(3, 3));
  assert.ok(pRight(3, 1) > pRight(3, 3));
  const q = makeQ(QUESTIONS.find((x) => x.d === 2), rng(1));
  const rate = (lv) => { const r = rng(9); let ok = 0; for (let i = 0; i < 2000; i++) ok += botPick(q, lv, r) === q.k; return ok / 2000; };
  assert.ok(rate(1) < rate(3) && rate(3) > 0.75 && rate(1) > 0.3);
  const s = start(G, P2, { level: 2 }, 1, 0);
  const d = G.botDelay(s, "a", rng(3));
  assert.ok(d > 3000 && d < 3000 + s.win + 2001, String(d));
});

test("options et modes bien formés", () => {
  const keys = G.options.map((o) => o.key);
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) {
    assert.ok(o.values.some((v) => v[0] === o.def), o.key);
    assert.ok(o.label.length <= 12);
    for (const v of o.values) { assert.ok(v[1].length <= 12, v[1]); if (v[2]) assert.ok(v[2].length <= 18, v[2]); }
  }
  assert.ok(!keys.includes("level") && !keys.includes("turnTime") && !keys.includes("mode"));
  assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
  assert.equal(G.modes[0].name, "Classique");
  assert.deepEqual(G.modes[0].set, Object.fromEntries(G.options.map((o) => [o.key, o.def])));
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  const s = start(G, P2, { count: 7, cat: "zzz", diff: 4, speed: 3 }, 1, 0);
  assert.equal(s.qs.length, 10); assert.equal(s.cat, "all"); assert.equal(s.diff, "mix"); assert.equal(s.speed, true);
  assert.ok(JSON.stringify(start(G, Array.from({ length: 8 }, (_, i) => ({ id: "p" + i })), { count: 20 }, 1, 0)).length < 30000);
});
