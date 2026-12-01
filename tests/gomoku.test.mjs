import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/gomoku.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const N = G.N, at = (r, c) => r * N + c;
const fakeRng = { next: () => 0.5, int: () => 0, pick: (l) => l[0], shuffle: (l) => l.slice() };

test("premiers coups et coups interdits", () => {
  let s = start(G, P, {}, 1, 0);
  const [x, y] = s.order;
  assert.deepEqual(G.toAct(s), [x], "les noirs commencent");
  assert.throws(() => apply(G, s, y, { type: "play", i: 0 }), /tour/);
  assert.throws(() => apply(G, s, x, { type: "play", i: 225 }), /invalide/);
  assert.throws(() => apply(G, s, x, { type: "play", i: 2.5 }), /invalide/);
  s = apply(G, s, x, { type: "play", i: 112 });
  assert.equal(s.board[112], 1);
  assert.deepEqual(G.toAct(s), [y]);
  assert.throws(() => apply(G, s, y, { type: "play", i: 112 }), /prise/);
});

function playSeq(s, cells) {
  for (const i of cells) s = apply(G, s, G.toAct(s)[0], { type: "play", i });
  return s;
}

test("cinq en ligne, colonne et diagonale gagnent", () => {
  for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
    let s = start(G, P, {}, 2, 0);
    const seq = [];
    for (let k = 0; k < 5; k++) { seq.push(at(5 + dr * k, 6 + dc * k)); if (k < 4) seq.push(at(13, k * 2)); }
    s = playSeq(s, seq);
    assert.ok(s.done && s.result);
    assert.equal(s.win.cells.length, 5);
    assert.equal(s.result.ranking[0].id, s.order[0]);
  }
});

test("6 alignés : gagne en mode libre, pas en mode exact", () => {
  // noirs : 5,0 5,1 5,2 5,4 5,5 puis 5,3 fait six
  const blacks = [at(5, 0), at(5, 1), at(5, 2), at(5, 4), at(5, 5), at(5, 3)];
  const whites = [at(10, 0), at(10, 2), at(10, 4), at(10, 6), at(10, 8)];
  const seq = [];
  for (let k = 0; k < 6; k++) { seq.push(blacks[k]); if (k < 5) seq.push(whites[k]); }
  let s = playSeq(start(G, P, {}, 3, 0), seq);
  assert.ok(s.done);
  assert.equal(s.win.cells.length, 6);
  // blancs : 10,10 en mode exact pour éviter le cinq blanc
  const wEx = [at(10, 0), at(10, 2), at(10, 4), at(10, 6), at(12, 8)];
  const seq2 = [];
  for (let k = 0; k < 6; k++) { seq2.push(blacks[k]); if (k < 5) seq2.push(wEx[k]); }
  let t = playSeq(start(G, P, { line: "exact" }, 3, 0), seq2);
  assert.ok(!t.done, "une ligne de 6 ne gagne pas");
  assert.equal(G.winLine(t.board, at(5, 3), 1, true), null);
});

test("ouverture pro : centre puis hors du carré central", () => {
  let s = start(G, P, { open: "pro" }, 4, 0);
  const [x, y] = s.order;
  assert.throws(() => apply(G, s, x, { type: "play", i: 0 }), /centre/);
  s = apply(G, s, x, { type: "play", i: at(7, 7) });
  s = apply(G, s, y, { type: "play", i: at(7, 8) });
  assert.throws(() => apply(G, s, x, { type: "play", i: at(9, 9) }), /carré central/);
  s = apply(G, s, x, { type: "play", i: at(10, 7) });
  assert.equal(s.board[at(10, 7)], 1);
  // le robot respecte l'ouverture
  const t = start(G, P, { open: "pro", level: 3 }, 4, 0);
  assert.equal(G.bot(t, t.order[0], fakeRng).i, at(7, 7));
  let u = apply(G, t, t.order[0], { type: "play", i: at(7, 7) });
  u = apply(G, u, u.order[1], { type: "play", i: at(6, 7) });
  const a = G.bot(u, u.order[0], fakeRng);
  assert.ok(!G.inCenterZone(a.i));
});

test("grille pleine : manche nulle", () => {
  let s = start(G, P, {}, 5, 0);
  // motif sans cinq : paires de cases alternées, décalées d'une case toutes les 2 lignes
  const b = Array(N * N).fill(0).map((_, i) => { const r = Math.floor(i / N), c = i % N; return (Math.floor((c + Math.floor(r / 2)) / 2) % 2) + 1; });
  for (let i = 0; i < N * N; i++) assert.equal(G.winLine(b, i, b[i], false), null, "motif sans alignement");
  const last = b.findIndex((v) => v === 1);
  b[last] = 0;
  s.board = b; s.plies = N * N - 1; s.side = 0;
  s = apply(G, s, G.toAct(s)[0], { type: "play", i: last });
  assert.ok(s.done);
  assert.equal(s.roundWin, null);
  assert.equal(s.result.ranking[0].rank, s.result.ranking[1].rank);
});

test("robot : gagne quand il peut, bloque un quatre, bloque un trois ouvert", () => {
  const s = start(G, P, { level: 2 }, 6, 0);
  // noirs : quatre en 7,4..7,7 ; blancs : 3 pierres
  s.board[at(7, 4)] = 1; s.board[at(7, 5)] = 1; s.board[at(7, 6)] = 1; s.board[at(7, 7)] = 1;
  s.board[at(8, 4)] = 2; s.board[at(8, 5)] = 2; s.board[at(8, 6)] = 2; s.board[at(7, 3)] = 2;
  s.plies = 8; s.side = 0;
  assert.equal(G.bot(s, G.toAct(s)[0], fakeRng).i, at(7, 8), "les noirs gagnent");
  s.side = 1;
  assert.equal(G.bot(s, G.toAct(s)[0], fakeRng).i, at(7, 8), "les blancs bloquent");
  const t = start(G, P, { level: 3 }, 6, 0);
  t.board[at(7, 6)] = 1; t.board[at(7, 7)] = 1; t.board[at(7, 8)] = 1;
  t.board[at(3, 3)] = 2; t.board[at(12, 12)] = 2;
  t.plies = 5; t.side = 1;
  const a = G.bot(t, G.toAct(t)[0], fakeRng);
  assert.ok([at(7, 5), at(7, 9), at(7, 4), at(7, 10)].includes(a.i), "bloque le trois ouvert");
});

test("robot fort : rapide et plus fort que le facile", () => {
  let strong = 0, maxT = 0;
  for (let seed = 1; seed <= 4; seed++) {
    let s = start(G, P, {}, seed, 0);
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
    if (s.roundWin && lvl[s.roundWin] === 3) strong++;
  }
  assert.ok(strong >= 4, `le fort gagne ${strong} sur 4`);
  assert.ok(maxT < 400, `trop lent : ${maxT} ms`);
});

test("parties complètes robot contre robot (tous niveaux)", () => {
  for (let seed = 1; seed <= 6; seed++) playout(G, 2, seed, { settings: { level: (seed % 3) + 1 } });
  timeoutPlayout(G, 2, 9);
});

test("parties complètes pour chaque mode", () => {
  for (const m of G.modes) for (let seed = 1; seed <= 2; seed++) {
    const { st } = playout(G, 2, seed, { settings: { ...m.set, level: 1 + (seed % 3) } });
    assert.equal(st.line, m.set.line);
    if (m.set.wins > 1) assert.ok(st.game >= m.set.wins);
  }
  timeoutPlayout(G, 2, 5, { ...G.modes[2].set, turnTime: 10 });
});

test("match : alternance des couleurs", () => {
  let s = start(G, P, { wins: 2 }, 7, 0);
  const [x, y] = s.order;
  s = playSeq(s, [at(0, 0), at(5, 0), at(0, 1), at(5, 1), at(0, 2), at(5, 2), at(0, 3), at(5, 3), at(0, 4)]);
  assert.ok(s.done && !s.result);
  assert.equal(s.score[x], 1);
  assert.deepEqual(G.toAct(s), [y]);
  assert.throws(() => apply(G, s, y, { type: "play", i: 50 }), /suivante/);
  s = apply(G, s, y, { type: "next" });
  assert.equal(G.colorOf(s, y), 1, "les couleurs s'inversent");
  assert.deepEqual(G.toAct(s), [y]);
  assert.equal(s.board.filter((v) => v).length, 0);
});

test("options : valeurs invalides", () => {
  const f = (settings) => { const s = start(G, P, settings, 1, 0); return [s.line, s.open, s.wins]; };
  assert.deepEqual(f({}), ["plus", "libre", 1]);
  assert.deepEqual(f({ line: "exact", open: "pro", wins: 3 }), ["exact", "pro", 3]);
  assert.deepEqual(f({ line: "x", open: 3, wins: 10 }), ["plus", "libre", 1]);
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
  const { st } = playout(G, 3, 4, { settings: { level: 1 } });
  assert.equal(st.result.ranking.find((r) => r.id === "p2").rank, 3);
});
