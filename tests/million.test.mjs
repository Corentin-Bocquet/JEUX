import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/million.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P2 = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const right = (s, id) => s.qs[s.pl[id].i].k;
const wrong = (s, id) => (right(s, id) + 1) % 4;
function climb(s, id, n) { for (let i = 0; i < n; i++) s = apply(G, s, id, { type: "answer", c: right(s, id), now: 1 }); return s; }

test("échelle des gains, paliers et difficulté croissante", () => {
  assert.equal(G.GAINS.length, 15);
  assert.equal(G.GAINS[14], 1000000);
  for (let i = 1; i < 15; i++) assert.ok(G.GAINS[i] > G.GAINS[i - 1]);
  const s = start(G, P2, {}, 1, 0);
  assert.equal(s.qs.length, 15);
  assert.equal(new Set(s.qs.map((q) => q.id)).size, 15);
  const ds = s.qs.map((q) => q.d);
  for (let i = 1; i < 15; i++) assert.ok(ds[i] >= ds[i - 1]);
  assert.equal(ds[0], 1); assert.equal(ds[14], 3);
  assert.equal(G.safeAt(s, 4), 0);
  assert.equal(G.safeAt(s, 5), 1500);
  assert.equal(G.safeAt(s, 12), 48000);
  const d = start(G, P2, { diff: "dur" }, 1, 0);
  assert.equal(d.qs[3].d, 2); assert.equal(d.qs[8].d, 3);
});

test("bonne réponse, erreur et retour au palier", () => {
  let s = start(G, P2, {}, 2, 0);
  s = climb(s, "a", 6);
  assert.equal(s.pl.a.i, 6); assert.equal(s.pl.a.gain, 3000);
  assert.deepEqual(G.toAct(s), ["a", "b"]);
  s = apply(G, s, "a", { type: "answer", c: wrong(s, "a"), now: 2 });
  assert.equal(s.pl.a.st, "lost"); assert.equal(s.pl.a.gain, 1500);
  assert.deepEqual(s.pl.a.last, { i: 6, c: s.pl.a.last.c, ok: 0 });
  assert.throws(() => apply(G, s, "a", { type: "answer", c: 0, now: 3 }), /finie/);
  assert.deepEqual(G.toAct(s), ["b"]);
  s = apply(G, s, "b", { type: "answer", c: wrong(s, "b"), now: 3 });
  assert.equal(s.pl.b.gain, 0);
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "a");
});

test("s'arrêter garde le gain ; sans filet, une erreur coûte tout ; le million", () => {
  let s = start(G, P2, {}, 2, 0);
  s = climb(s, "a", 8);
  s = apply(G, s, "a", { type: "stop", now: 5 });
  assert.equal(s.pl.a.st, "stop"); assert.equal(s.pl.a.gain, 12000);
  let z = start(G, P2, { filet: 0 }, 2, 0);
  z = climb(z, "a", 12);
  z = apply(G, z, "a", { type: "answer", c: wrong(z, "a"), now: 5 });
  assert.equal(z.pl.a.gain, 0);
  let p = start(G, P2, { filet: 4 }, 2, 0);
  p = climb(p, "a", 3);
  p = apply(G, p, "a", { type: "answer", c: wrong(p, "a"), now: 5 });
  assert.equal(p.pl.a.gain, 500);
  let w = start(G, P2, {}, 2, 0);
  w = climb(w, "a", 15);
  assert.equal(w.pl.a.st, "won"); assert.equal(w.pl.a.gain, 1000000);
});

test("jokers : 50/50, public, ami, une seule fois chacun", () => {
  let s = start(G, P2, {}, 4, 0);
  const k = right(s, "a");
  s = apply(G, s, "a", { type: "joker", j: "fifty", seed: 9, now: 1 });
  assert.equal(s.pl.a.cut.length, 2);
  assert.ok(!s.pl.a.cut.includes(k));
  assert.throws(() => apply(G, s, "a", { type: "joker", j: "fifty", now: 1 }), /déjà/);
  assert.throws(() => apply(G, s, "a", { type: "answer", c: s.pl.a.cut[0], now: 1 }), /retirée/);
  s = apply(G, s, "a", { type: "joker", j: "public", seed: 3, now: 1 });
  const pub = s.pl.a.pub;
  assert.equal(pub.reduce((x, y) => x + y, 0), 100);
  for (const c of s.pl.a.cut) assert.equal(pub[c], 0);
  s = apply(G, s, "a", { type: "joker", j: "ami", seed: 3, now: 1 });
  assert.ok(!s.pl.a.cut.includes(s.pl.a.ami.c));
  assert.ok([0, 1, 2].includes(s.pl.a.ami.conf));
  assert.throws(() => apply(G, s, "a", { type: "joker", j: "bof", now: 1 }), /inconnu/);
  s = apply(G, s, "a", { type: "answer", c: k, now: 2 });
  assert.deepEqual(s.pl.a.cut, []); assert.equal(s.pl.a.pub, null); assert.equal(s.pl.a.ami, null);
  // un seul joker au choix
  let o = start(G, P2, { jokers: 1 }, 4, 0);
  o = apply(G, o, "a", { type: "joker", j: "ami", seed: 1, now: 1 });
  assert.throws(() => apply(G, o, "a", { type: "joker", j: "public", now: 1 }), /plus de joker/);
  const n = start(G, P2, { jokers: 0 }, 4, 0);
  assert.throws(() => apply(G, n, "a", { type: "joker", j: "fifty", now: 1 }), /Pas de joker/);
});

test("public et ami : plus fiables sur les questions faciles", () => {
  const s = start(G, P2, {}, 4, 0);
  const rate = (q, f) => { const r = rng(5); let ok = 0; for (let i = 0; i < 1000; i++) ok += f(q, [0, 1, 2, 3], r) === q.k; return ok / 1000; };
  const top = (q, l, r) => { const w = G.publicVote(q, l, r); return w.indexOf(Math.max(...w)); };
  const easy = s.qs[0], hard = s.qs[14];
  assert.ok(rate(easy, top) > 0.95);
  assert.ok(rate(hard, top) < rate(easy, top));
  assert.ok(rate(easy, (q, l, r) => G.friend(q, l, r).c) > rate(hard, (q, l, r) => G.friend(q, l, r).c));
});

test("robots : plus forts au niveau 3, jokers et arrêts plausibles", () => {
  const avg = (level) => { let t = 0; for (let k = 0; k < 60; k++) t += Object.values(playout(G, 2, k, { settings: { level } }).st.pl).reduce((x, p) => x + p.i, 0); return t / 120; };
  assert.ok(avg(1) < avg(3));
  // un robot qui ne sait pas et a des jokers les utilise
  let s = start(G, P2, { level: 1 }, 3, 0);
  s = climb(s, "a", 5);
  let used = false;
  for (let i = 0; i < 4 && !used; i++) {
    if (!G.botKnows(s, "a")) used = G.bot(s, "a", rng(1)).type === "joker";
    else s = climb(s, "a", 1);
  }
  assert.ok(G.botDelay(s, "a", rng(2)) > 1000);
});

test("parties complètes avec robots, chaque mode, min et max joueurs", () => {
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) {
    for (const level of [1, 3]) playout(G, n, 3 + n + level, { settings: { ...m.set, level } });
  }
  const st = timeoutPlayout(G, 3, 4, { turnTime: 10 });
  assert.ok(Object.values(st.pl).every((p) => p.st === "stop"));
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
  const s = start(G, P2, { jokers: 2, filet: "x", diff: 0 }, 1, 0);
  assert.equal(s.jokers, 3); assert.equal(s.filet, 2); assert.equal(s.diff, "normal");
  assert.ok(JSON.stringify(start(G, Array.from({ length: 8 }, (_, i) => ({ id: "p" + i })), {}, 1, 0)).length < 30000);
});
