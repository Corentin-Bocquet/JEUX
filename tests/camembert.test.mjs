import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/camembert.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P2 = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const P3 = [...P2, { id: "c", name: "C" }];

// joue jusqu'à la question de pid sur une case donnée
function toQuestion(s, to, seed = 5) {
  const pid = G.curId(s);
  s = apply(G, s, pid, { type: "roll", seed, now: 10 });
  s.opts = [to]; // on force la destination pour le test
  return apply(G, s, pid, { type: "move", to, seed, now: 20 });
}

test("plateau : 18 cases, une grande case par thème, chaque thème présent 3 fois", () => {
  assert.equal(G.BOARD.length, 18);
  assert.equal(G.BOARD.filter((x) => x.big).length, 6);
  for (const c of G.CAT_IDS) {
    assert.equal(G.BOARD.filter((x) => x.cat === c).length, 3, c);
    assert.equal(G.BOARD.filter((x) => x.cat === c && x.big).length, 1, c);
  }
  // deux cases voisines n'ont jamais le même thème
  for (let i = 0; i < 18; i++) assert.notEqual(G.square(i).cat, G.square(i + 1).cat);
  assert.deepEqual(G.dests(16, 4), [2, 12]);
  assert.deepEqual(G.dests(0, 9), [9]);
});

test("tour : dé, déplacement légal, question du thème de la case", () => {
  let s = start(G, P2, {}, 3, 0);
  const pid = G.curId(s), other = pid === "a" ? "b" : "a";
  assert.deepEqual(G.toAct(s), [pid]);
  assert.throws(() => apply(G, s, other, { type: "roll", now: 1 }), /pas ton tour/);
  assert.throws(() => apply(G, s, pid, { type: "move", to: 3, now: 1 }), /dé/);
  s = apply(G, s, pid, { type: "roll", seed: 77, now: 1 });
  assert.ok(s.die >= 1 && s.die <= 6);
  assert.deepEqual(s.opts, G.dests(s.pos[pid], s.die));
  const bad = [...Array(18).keys()].find((i) => !s.opts.includes(i));
  assert.throws(() => apply(G, s, pid, { type: "move", to: bad, now: 2 }), /distance/);
  s = apply(G, s, pid, { type: "move", to: s.opts[0], now: 2 });
  assert.equal(s.phase, "q");
  assert.equal(s.q.cat, G.square(s.pos[pid]).cat);
  assert.ok(s.used.includes(s.q.id));
});

test("bonne réponse sur une grande case : part gagnée et on rejoue ; mauvaise : la main passe", () => {
  let s = start(G, P2, {}, 3, 0);
  const pid = G.curId(s), other = pid === "a" ? "b" : "a";
  s = toQuestion(s, 6); // grande case du 3e thème
  assert.equal(s.qBig, true);
  assert.ok([2, 3].includes(s.q.d));
  s = apply(G, s, pid, { type: "answer", c: s.q.k, now: 30 });
  assert.deepEqual(s.parts[pid], [G.CAT_IDS[2]]);
  assert.equal(s.last.gain, G.CAT_IDS[2]);
  assert.equal(G.curId(s), pid);
  assert.equal(s.phase, "roll");
  // même part une 2e fois : rien de plus
  s = toQuestion(s, 6);
  s = apply(G, s, pid, { type: "answer", c: s.q.k, now: 40 });
  assert.equal(s.parts[pid].length, 1);
  // petite case ratée : la main passe
  s = toQuestion(s, 7);
  assert.equal(s.qBig, false);
  s = apply(G, s, pid, { type: "answer", c: (s.q.k + 1) % 4, now: 50 });
  assert.equal(s.last.ok, 0);
  assert.equal(G.curId(s), other);
  assert.equal(s.turns, 1);
});

test("toutes les parts puis question finale choisie par l'adversaire suivant", () => {
  let s = start(G, P3, { parts: 3 }, 3, 0);
  const pid = G.curId(s);
  const nxt = s.ids[(s.ids.indexOf(pid) + 1) % 3];
  for (const to of [0, 3, 6]) { s = toQuestion(s, to); s = apply(G, s, pid, { type: "answer", c: s.q.k, now: 5 }); }
  assert.equal(s.parts[pid].length, 3);
  assert.equal(s.phase, "pick");
  assert.deepEqual(G.toAct(s), [nxt]);
  assert.throws(() => apply(G, s, pid, { type: "pick", cat: "geo", now: 6 }), /adversaire/);
  assert.throws(() => apply(G, s, nxt, { type: "pick", cat: "xyz", now: 6 }), /inconnu/);
  s = apply(G, s, nxt, { type: "pick", cat: "spo", seed: 2, now: 6 });
  assert.equal(s.q.cat, "spo"); assert.equal(s.q.d, 3); assert.equal(s.fin, true);
  assert.deepEqual(G.toAct(s), [pid]);
  // ratée : la main passe, et au prochain tour, nouvelle finale
  const s2 = apply(G, s, pid, { type: "answer", c: (s.q.k + 1) % 4, now: 7 });
  assert.equal(s2.done, false); assert.equal(G.curId(s2), nxt); assert.equal(s2.phase, "roll");
  s = apply(G, s, pid, { type: "answer", c: s.q.k, now: 7 });
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, pid);
  assert.equal(s.result.ranking[0].rank, 1);
});

test("sans finale : la dernière part fait gagner", () => {
  let s = start(G, P2, { parts: 3, final: false }, 9, 0);
  const pid = G.curId(s);
  for (const to of [9, 12, 15]) { s = toQuestion(s, to); s = apply(G, s, pid, { type: "answer", c: s.q.k, now: 5 }); }
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, pid);
});

test("limite de tours : le plus de parts gagne", () => {
  let s = start(G, P2, { tours: 15 }, 1, 0);
  assert.equal(s.maxTurns, 30);
  const pid = G.curId(s);
  s = toQuestion(s, 0); s = apply(G, s, pid, { type: "answer", c: s.q.k, now: 1 });
  let n = 0;
  while (!s.result && n++ < 200) {
    const who = G.curId(s);
    s = apply(G, s, who, { type: "roll", seed: n, now: 2 });
    s = apply(G, s, who, { type: "move", to: s.opts[0], seed: n, now: 3 });
    s = apply(G, s, who, { type: "answer", c: (s.q.k + 1) % 4, now: 4 });
  }
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, pid);
});

test("robots : visent les parts manquantes", () => {
  let s = start(G, P2, {}, 3, 0);
  const pid = G.curId(s);
  s = apply(G, s, pid, { type: "roll", seed: 1, now: 1 });
  s.pos[pid] = 1; s.opts = [3, 17];
  assert.equal(G.bestMove(s, pid, rng(1)), 3);
  s.parts[pid] = ["div"];
  assert.equal(G.bestMove(s, pid, rng(1)) in { 3: 1, 17: 1 }, true);
  assert.ok(G.botDelay(s, pid, rng(2)) > 500);
});

test("parties complètes avec robots, chaque mode, min et max joueurs", () => {
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) {
    for (const level of [1, 3]) playout(G, n, 3 + n + level, { settings: { ...m.set, level } });
  }
  timeoutPlayout(G, 2, 4, { turnTime: 10 });
  timeoutPlayout(G, 3, 5, { turnTime: 10, parts: 3, tours: 15 });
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
  const s = start(G, P2, { parts: 5, diff: "x", final: "x", tours: 2 }, 1, 0);
  assert.equal(s.need, 6); assert.equal(s.diff, "mix"); assert.equal(s.final, true); assert.equal(s.maxTurns, 60);
});

test("état compact en fin de longue partie", () => {
  const { st } = playout(G, 6, 42, { settings: { tours: 50, level: 1 } });
  assert.ok(JSON.stringify(st).length < 30000, String(JSON.stringify(st).length));
});
