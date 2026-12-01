import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/awale.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const fakeRng = { next: () => 0.5, int: () => 0, pick: (l) => l[0], shuffle: (l) => l.slice() };

test("départ, semis simple et coups interdits", () => {
  let s = start(G, P, {}, 1, 0);
  const [x, y] = s.order;
  assert.deepEqual(s.board, Array(12).fill(4));
  assert.equal(s.target, 25);
  assert.deepEqual(G.toAct(s), [x]);
  assert.throws(() => apply(G, s, y, { type: "play", pit: 7 }), /tour/);
  assert.throws(() => apply(G, s, x, { type: "play", pit: 7 }), /ton camp/);
  assert.throws(() => apply(G, s, x, { type: "play", pit: 12 }), /invalide/);
  assert.throws(() => apply(G, s, x, { type: "play", pit: 1.5 }), /invalide/);
  s = apply(G, s, x, { type: "play", pit: 3 });
  assert.deepEqual(s.board, [4, 4, 4, 0, 5, 5, 5, 5, 4, 4, 4, 4]);
  assert.deepEqual(G.toAct(s), [y]);
  assert.throws(() => apply(G, s, y, { type: "play", pit: 3 }), /ton camp/);
  s.board[8] = 0;
  assert.throws(() => apply(G, s, y, { type: "play", pit: 8 }), /vide/);
});

test("semis de 12 graines ou plus : on saute la case de départ", () => {
  assert.deepEqual(G.sowPath(0, 4), [1, 2, 3, 4]);
  assert.deepEqual(G.sowPath(2, 12), [3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 3]);
  const b = Array(12).fill(1); b[2] = 12;
  const r = G.sow(b, 0, 2);
  assert.equal(r.board[2], 0, "la case de départ reste vide");
  assert.equal(r.board[3], 3);
});

test("prises de 2 ou 3 en remontant, jamais dans son propre camp", () => {
  const b = [0, 0, 0, 0, 3, 1, 1, 2, 4, 4, 4, 4];
  const r = G.sow(b, 0, 4); // 5, 6, 7 : 6 -> 2, 7 -> 3
  assert.deepEqual(r.caps, [7, 6]);
  assert.equal(r.gain, 5);
  assert.equal(r.board[6] + r.board[7], 0);
  assert.equal(r.board[5], 2, "la case 5 est à moi : pas de prise");
  // la chaîne s'arrête à la première case qui n'a pas 2 ou 3 graines
  const b2 = [0, 0, 0, 0, 0, 3, 1, 4, 1, 4, 4, 4];
  const r2 = G.sow(b2, 0, 5); // 6 -> 2, 7 -> 5, 8 -> 2
  assert.deepEqual(r2.caps, [8]);
  assert.equal(r2.gain, 2);
  // côté nord : semis qui fait le tour et prend chez le sud
  const b3 = [1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
  b3[3] = 5;
  const r3 = G.sow(b3, 1, 11); // 0 -> 2, 1 -> 3
  assert.deepEqual(r3.caps, [1, 0]);
  assert.equal(r3.gain, 5);
});

test("interdit d'affamer : le coup qui prendrait tout ne prend rien", () => {
  const b = [0, 0, 0, 0, 0, 2, 1, 1, 0, 0, 0, 0];
  const r = G.sow(b, 0, 5); // 6 -> 2, 7 -> 2 : ce serait tout le camp adverse
  assert.ok(r.slam);
  assert.equal(r.gain, 0);
  assert.equal(r.board[6], 2);
  assert.equal(r.board[7], 2);
});

test("obligation de nourrir et fin quand c'est impossible", () => {
  let s = start(G, P, {}, 3, 0);
  const [x, y] = s.order;
  s.board = [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0];
  s.store = [10, 12];
  assert.deepEqual(G.legalPits(s.board, 0), [], "1 graine en 0 ou en 4 n'atteint pas l'adversaire");
  s.board[4] = 2;
  assert.deepEqual(G.legalPits(s.board, 0), [4]);
  assert.throws(() => apply(G, s, x, { type: "play", pit: 0 }), /nourrir/);
  s = apply(G, s, x, { type: "play", pit: 4 });
  assert.deepEqual(s.board.slice(4, 7), [0, 1, 1]);
  assert.deepEqual(G.toAct(s), [y]);
  // personne ne peut plus nourrir : fin, chacun garde son camp
  let t = start(G, P, {}, 3, 0);
  t.board = [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1];
  t.store = [20, 20];
  t.turn = 1;
  t = apply(G, t, t.order[1], { type: "play", pit: 11 }); // 11 -> 0 : 0 a 4 graines, pas de prise
  // le sud a 4 graines en 0, le nord n'a plus rien : le sud doit nourrir, 4 graines depuis la case 0 n'y arrivent pas
  assert.ok(t.done);
  assert.deepEqual(t.sweep, [4, 0]);
  assert.deepEqual(t.store, [24, 20]);
  assert.ok(t.result);
  assert.equal(t.result.ranking[0].id, t.order[0]);
});

test("victoire à 25 graines et égalité à 24 partout", () => {
  let s = start(G, P, {}, 5, 0);
  const [x] = s.order;
  s.board = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 3, 0];
  s.store = [23, 20];
  s = apply(G, s, x, { type: "play", pit: 5 });
  assert.equal(s.store[0], 25);
  assert.ok(s.done && s.result);
  assert.equal(s.endWhy, "target");
  assert.equal(s.result.ranking.find((r) => r.id === x).score, 25);
  let t = start(G, P, {}, 5, 0);
  t.board = [0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 1];
  t.store = [22, 24];
  t = apply(G, t, t.order[0], { type: "play", pit: 4 });
  assert.ok(t.done);
  assert.equal(t.roundWin, null);
  assert.equal(t.result.ranking[0].rank, 1);
  assert.equal(t.result.ranking[1].rank, 1);
});

test("la partie qui tourne en rond s'arrête", () => {
  let s = start(G, P, {}, 9, 0);
  s.idle = G.IDLE_MAX - 1;
  s.board = [0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0];
  s.store = [20, 25 - 1 - 2];
  s = apply(G, s, s.order[0], { type: "play", pit: 4 });
  assert.ok(s.done);
  assert.equal(s.endWhy, "loop");
});

test("le robot fort prend les graines disponibles et évite les pièges simples", () => {
  const s = start(G, P, { level: 3 }, 2, 0);
  s.board = [0, 0, 0, 0, 3, 1, 1, 2, 4, 4, 4, 4];
  s.store = [10, 10];
  const a = G.bot(s, s.order[0], fakeRng);
  assert.equal(a.pit, 4);
});

test("robot fort : rapide (< 400 ms) même en milieu de partie", () => {
  const s = start(G, P, { level: 3, seeds: 5 }, 2, 0);
  const t0 = performance.now();
  G.bot(s, s.order[0], fakeRng);
  assert.ok(performance.now() - t0 < 400, `trop lent : ${performance.now() - t0} ms`);
  s.board = [9, 0, 7, 12, 1, 3, 2, 8, 0, 6, 4, 1];
  const t1 = performance.now();
  G.bot(s, s.order[0], fakeRng);
  assert.ok(performance.now() - t1 < 400, `trop lent : ${performance.now() - t1} ms`);
});

test("le robot fort bat le robot facile", () => {
  let strong = 0;
  for (let seed = 1; seed <= 4; seed++) {
    let s = start(G, P, { level: 3 }, seed, 0);
    const lvl = { [s.order[0]]: seed % 2 ? 3 : 1, [s.order[1]]: seed % 2 ? 1 : 3 };
    const r = { next: () => ((seed * 9301 + s.plies * 49297) % 233280) / 233280, int: (n) => (s.plies * 7 + seed) % n, pick: (l) => l[(s.plies + seed) % l.length], shuffle: (l) => l };
    while (!s.result) {
      const pid = G.toAct(s)[0];
      s.level = lvl[pid];
      const a = G.bot(s, pid, r);
      s = apply(G, s, pid, { ...a, seed: 1, now: 1 });
    }
    const winner = s.result.ranking.find((x) => x.rank === 1 && s.result.ranking.filter((y) => y.rank === 1).length === 1);
    if (winner && lvl[winner.id] === 3) strong++;
  }
  assert.ok(strong >= 3, `le robot fort ne gagne que ${strong} parties sur 4`);
});

test("parties complètes robot contre robot (tous niveaux)", () => {
  for (let seed = 1; seed <= 4; seed++) playout(G, 2, seed, { settings: { level: (seed % 3) + 1 } });
  timeoutPlayout(G, 2, 9);
});

test("parties complètes pour chaque mode", () => {
  for (const m of G.modes) for (let seed = 1; seed <= 2; seed++) {
    const { st } = playout(G, 2, seed, { settings: { ...m.set, level: seed } });
    assert.equal(st.seeds, m.set.seeds);
    if (m.set.wins > 1) assert.ok(st.game >= m.set.wins);
  }
  timeoutPlayout(G, 2, 5, { ...G.modes[1].set, turnTime: 10 });
});

test("conservation des graines à chaque coup", () => {
  playout(G, 2, 11, { settings: { level: 1 }, onStep: (st) => {
    const tot = st.board.reduce((a, b) => a + b, 0) + st.store[0] + st.store[1];
    assert.equal(tot, st.seeds * 12);
  } });
});

test("match : manches et alternance de celui qui commence", () => {
  let s = start(G, P, { wins: 2 }, 7, 0);
  const [x, y] = s.order;
  s.board = [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 3, 0];
  s.store = [23, 20];
  s = apply(G, s, x, { type: "play", pit: 5 });
  assert.ok(s.done && !s.result);
  assert.equal(s.score[x], 1);
  assert.deepEqual(G.toAct(s), [y]);
  assert.throws(() => apply(G, s, y, { type: "play", pit: 6 }), /suivante/);
  s = apply(G, s, y, { type: "next" });
  assert.equal(s.game, 2);
  assert.deepEqual(G.toAct(s), [y], "l'autre commence la manche 2");
  assert.deepEqual(s.store, [0, 0]);
});

test("options : graines, valeurs invalides", () => {
  const f = (settings) => { const s = start(G, P, settings, 1, 0); return [s.seeds, s.target, s.hints, s.wins]; };
  assert.deepEqual(f({}), [4, 25, true, 1]);
  assert.deepEqual(f({ seeds: 3, hints: false, wins: 3 }), [3, 19, false, 3]);
  assert.deepEqual(f({ seeds: 7, hints: "x", wins: 9 }), [4, 25, true, 1]);
});

const optOf = (k) => G.options.find((o) => o.key === k);
const defaults = () => Object.fromEntries(G.options.map((o) => [o.key, o.def]));

test("options et modes bien formés", () => {
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) {
    assert.ok(o.values.some((v) => v[0] === o.def), o.key);
    assert.ok(o.label.length <= 12, o.label);
    for (const v of o.values) { assert.ok(v[1].length <= 12, v[1]); if (v[2]) assert.ok(v[2].length <= 18, v[2]); }
    assert.ok(!["level", "turnTime", "mode"].includes(o.key));
  }
  assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
  assert.equal(G.modes[0].name, "Classique");
  assert.deepEqual(G.modes[0].set, defaults());
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  for (const m of G.modes) for (const [k, v] of Object.entries(m.set)) assert.ok(optOf(k).values.some((x) => x[0] === v), `${m.id}.${k}`);
  assert.ok(!JSON.stringify([G.meta, G.options, G.modes]).includes("—"));
});

test("joueur en trop : il regarde et finit classé", () => {
  const { st } = playout(G, 3, 4, { settings: { seeds: 3, level: 1 } });
  assert.equal(st.order.length, 2);
  assert.equal(st.result.ranking.find((r) => r.id === "p2").rank, 3);
});
