import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/hex.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const fakeRng = { next: () => 0.5, int: () => 0, pick: (l) => l[0], shuffle: (l) => l.slice() };

test("départ, coups et coups interdits", () => {
  let s = start(G, P, {}, 1, 0);
  const [x, y] = s.order;
  assert.equal(s.n, 11);
  assert.deepEqual(G.toAct(s), [x], "les rouges commencent");
  assert.throws(() => apply(G, s, y, { type: "play", i: 0 }), /tour/);
  assert.throws(() => apply(G, s, x, { type: "play", i: 121 }), /invalide/);
  assert.throws(() => apply(G, s, x, { type: "swap" }), /échange/i);
  s = apply(G, s, x, { type: "play", i: 60 });
  assert.equal(s.board[60], 1);
  assert.throws(() => apply(G, s, y, { type: "play", i: 60 }), /prise/);
});

test("voisins hexagonaux", () => {
  const NB = G.neighbors(5);
  assert.deepEqual(NB[0].slice().sort((a, b) => a - b), [1, 5]);
  assert.deepEqual(NB[12].slice().sort((a, b) => a - b), [7, 8, 11, 13, 16, 17]);
  assert.equal(NB[24].length, 2);
  assert.equal(NB[4].length, 3, "coin obtus : 3 voisins");
});

test("victoire : rouge relie haut et bas, bleu relie gauche et droite", () => {
  const n = 7;
  const b = Array(n * n).fill(0);
  for (let r = 0; r < n; r++) b[r * n + 3] = 1;
  assert.ok(G.winPath(b, n, 1));
  assert.equal(G.winPath(b, n, 2), null);
  const b2 = Array(n * n).fill(0);
  // une ligne complète
  for (let c = 0; c < n; c++) b2[3 * n + c] = 2;
  assert.ok(G.winPath(b2, n, 2));
  assert.equal(G.winPath(b2, n, 1), null);
  // diagonale (r, c) -> (r+1, c+1) n'est PAS reliée
  const b3 = Array(n * n).fill(0);
  for (let r = 0; r < n; r++) b3[r * n + r] = 1;
  assert.equal(G.winPath(b3, n, 1), null);
  // diagonale (r, c) -> (r+1, c-1) est reliée
  const b4 = Array(n * n).fill(0);
  for (let r = 0; r < n; r++) b4[r * n + (n - 1 - r)] = 1;
  assert.ok(G.winPath(b4, n, 1));
});

test("une partie gagnée se termine", () => {
  let s = start(G, P, { size: 7, swap: false }, 2, 0);
  const n = 7;
  for (let r = 0; r < n; r++) {
    s = apply(G, s, G.toAct(s)[0], { type: "play", i: r * n + 3 });
    if (r < n - 1) s = apply(G, s, G.toAct(s)[0], { type: "play", i: r * n + 0 });
  }
  assert.ok(s.done && s.result);
  assert.equal(s.result.ranking[0].id, s.order[0]);
  assert.equal(s.win.cells.length, 7);
});

test("règle du gâteau : le premier pion change de camp, en miroir", () => {
  let s = start(G, P, { size: 9 }, 3, 0);
  const [x, y] = s.order;
  s = apply(G, s, x, { type: "play", i: 1 * 9 + 6 });
  s = apply(G, s, y, { type: "swap" });
  assert.equal(s.board[1 * 9 + 6], 0);
  assert.equal(s.board[6 * 9 + 1], 2);
  assert.deepEqual(G.toAct(s), [x], "les rouges rejouent");
  assert.throws(() => apply(G, s, x, { type: "swap" }), /échange/i);
  const t = start(G, P, { size: 9, swap: false }, 3, 0);
  const t2 = apply(G, t, t.order[0], { type: "play", i: 40 });
  assert.throws(() => apply(G, t2, t2.order[1], { type: "swap" }), /échange/i);
  // le robot échange un premier coup central, pas un coup au bord
  const u = apply(G, start(G, P, { size: 9, level: 3 }, 3, 0), x, { type: "play", i: 40 });
  assert.equal(G.bot(u, y, fakeRng).type, "swap");
  const w = apply(G, start(G, P, { size: 9, level: 3 }, 3, 0), x, { type: "play", i: 1 });
  assert.equal(G.bot(w, y, fakeRng).type, "play");
});

test("robot : gagne en un coup et bloque la menace", () => {
  const n = 7;
  const s = start(G, P, { size: 7, swap: false, level: 3 }, 4, 0);
  for (let r = 0; r < n; r++) if (r !== 4) s.board[r * n + 2] = 1;
  s.board[0] = 2; s.board[1] = 2; s.board[7] = 2; s.board[14] = 2; s.board[21] = 2; s.board[49 - 1] = 2;
  s.plies = 12;
  s.side = 0;
  assert.equal(G.bot(s, G.toAct(s)[0], fakeRng).i, 4 * n + 2);
  s.side = 1;
  assert.equal(G.bot(s, G.toAct(s)[0], fakeRng).i, 4 * n + 2);
});

test("robot fort : rapide (< 400 ms) et plus fort que le facile", () => {
  let strong = 0, maxT = 0;
  for (let seed = 1; seed <= 4; seed++) {
    let s = start(G, P, { size: 11 }, seed, 0);
    const r = rng(seed);
    const lvl = { [s.order[0]]: seed % 2 ? 3 : 1, [s.order[1]]: seed % 2 ? 1 : 3 };
    while (!s.result) {
      const pid = G.toAct(s)[0];
      s.level = lvl[pid];
      const t0 = performance.now();
      const a = G.bot(s, pid, r);
      maxT = Math.max(maxT, performance.now() - t0);
      s = apply(G, s, pid, { ...a, seed: 1, now: 1 });
    }
    if (lvl[s.roundWin] === 3) strong++;
  }
  assert.ok(strong >= 4, `le fort gagne ${strong} sur 4`);
  assert.ok(maxT < 400, `trop lent : ${maxT} ms`);
});

test("parties complètes robot contre robot (tous niveaux)", () => {
  for (let seed = 1; seed <= 4; seed++) playout(G, 2, seed, { settings: { size: 9, level: (seed % 3) + 1 } });
  timeoutPlayout(G, 2, 9);
});

test("parties complètes pour chaque mode", () => {
  for (const m of G.modes) for (let seed = 1; seed <= 2; seed++) {
    const { st } = playout(G, 2, seed, { settings: { ...m.set, level: seed } });
    assert.equal(st.n, m.set.size);
    if (m.set.wins > 1) assert.ok(st.game >= m.set.wins);
  }
  timeoutPlayout(G, 2, 5, { ...G.modes[1].set, turnTime: 10 });
});

test("match : alternance des couleurs", () => {
  let s = start(G, P, { size: 7, swap: false, wins: 2 }, 7, 0);
  const [x, y] = s.order;
  for (let r = 0; r < 7; r++) {
    s = apply(G, s, G.toAct(s)[0], { type: "play", i: r * 7 + 3 });
    if (r < 6) s = apply(G, s, G.toAct(s)[0], { type: "play", i: r * 7 });
  }
  assert.ok(s.done && !s.result);
  assert.equal(s.score[x], 1);
  assert.deepEqual(G.toAct(s), [y]);
  s = apply(G, s, y, { type: "next" });
  assert.equal(G.colorOf(s, y), 1);
  assert.deepEqual(G.toAct(s), [y]);
});

test("options : valeurs invalides", () => {
  const f = (settings) => { const s = start(G, P, settings, 1, 0); return [s.n, s.board.length, s.swap, s.wins]; };
  assert.deepEqual(f({}), [11, 121, true, 1]);
  assert.deepEqual(f({ size: 9, swap: false, wins: 3 }), [9, 81, false, 3]);
  assert.deepEqual(f({ size: 10, swap: "x", wins: 0 }), [11, 121, true, 1]);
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
  const { st } = playout(G, 3, 4, { settings: { size: 7, level: 1 } });
  assert.equal(st.result.ranking.find((r) => r.id === "p2").rank, 3);
});
