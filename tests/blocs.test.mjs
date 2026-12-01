import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/blocs.js";
import { start, apply } from "../js/engine.js";
import { commonTests, T0, at } from "./blocs_arcade_common.mjs";

commonTests(G);

const rows = (g) => Array.from({ length: G.H }, (_, y) => g.board.slice(y * G.W, y * G.W + G.W).map((v) => (v ? "#" : ".")).join(""));

test("7 pièces, 4 rotations de 4 cases, sacs de 7 identiques pour tous", () => {
  assert.equal(G.CELLS.length, 7);
  for (const k of G.CELLS) for (const r of k) assert.equal(r.length, 4);
  const a = G.pieceStream(42), b = G.pieceStream(42), c = G.pieceStream(43);
  const sa = Array.from({ length: 70 }, a), sb = Array.from({ length: 70 }, b), sc = Array.from({ length: 70 }, c);
  assert.deepEqual(sa, sb);
  assert.notDeepEqual(sa, sc);
  for (let i = 0; i < 70; i += 7) assert.deepEqual(sa.slice(i, i + 7).sort(), [0, 1, 2, 3, 4, 5, 6]);
});

test("déplacements, rotation avec décalage contre le mur, chute forte", () => {
  const g = G.newWell(1);
  g.cur = { k: 0, r: 0, x: 3, y: 1 }; // barre couchée
  let n = 0;
  while (G.move(g, -1)) n++;
  assert.equal(n, 3);
  assert.equal(G.move(g, -1), false);
  assert.ok(G.rotate(g, 1));
  for (const [x] of G.cellsOf(g.cur)) assert.ok(x >= 0 && x < G.W);
  // debout contre le mur gauche, on la recouche : le décalage la remet dans le puits
  while (G.move(g, -1));
  assert.ok(G.rotate(g, 1));
  for (const [x] of G.cellsOf(g.cur)) assert.ok(x >= 0 && x < G.W);
  // le carré ne bouge pas en tournant
  g.cur = { k: 1, r: 0, x: 4, y: 1 };
  const before = JSON.stringify(G.cellsOf(g.cur));
  assert.ok(G.rotate(g, 1));
  assert.equal(JSON.stringify(G.cellsOf(g.cur)), before);
  const sc = g.score, y0 = g.cur.y, dropped = G.hardDrop(g);
  assert.equal(dropped, G.H - 2 - y0);
  assert.equal(g.score, sc + 2 * dropped);
  assert.equal(rows(g)[G.H - 1], "....##....");
});

test("lignes : points selon le niveau, niveau qui monte, attaque", () => {
  const g = G.newWell(7, { start: 2 });
  // 4 rangées pleines sauf la colonne 0, puis une barre debout dans le trou
  for (let y = G.H - 4; y < G.H; y++) for (let x = 1; x < G.W; x++) g.board[y * G.W + x] = 3;
  g.cur = { k: 0, r: 1, x: -2, y: 1 };
  assert.ok(G.fits(g, g.cur));
  g.score = 0;
  G.hardDrop(g);
  assert.equal(g.lines, 4);
  assert.equal(g.atk, 4);
  assert.equal(g.score - 2 * (G.H - 4 - 1), 800 * 2);
  assert.ok(g.board.every((v) => !v), "puits vide");
  assert.ok(g.ev.some((e) => e.t === "clear" && e.n === 4));
  g.lines = 5;
  for (let x = 1; x < G.W; x++) g.board[(G.H - 1) * G.W + x] = 3;
  g.cur = { k: 0, r: 1, x: -2, y: 1 };
  G.hardDrop(g);
  assert.equal(g.lines, 6);
  assert.equal(g.level, 3, "6 lignes : niveau suivant");
  assert.ok(G.fallMs(3) < G.fallMs(2));
});

test("gravité, verrouillage et chute douce", () => {
  const g = G.newWell(3);
  const y = g.cur.y;
  G.update(g, G.fallMs(1) + 1);
  assert.equal(g.cur.y, y + 1);
  g.soft = true;
  const sc = g.score;
  G.update(g, 200);
  assert.ok(g.cur.y > y + 2 && g.score > sc, "la chute douce rapporte");
  g.soft = false;
  for (let i = 0; i < 400 && g.pieces === 0; i++) G.update(g, 50);
  assert.equal(g.pieces, 1, "posée après le délai au sol");
});

test("lignes grises : trou, annulation et débordement", () => {
  const g = G.newWell(5);
  G.addGarbage(g, 2);
  G.hardDrop(g); // pas de ligne : les lignes grises montent
  const r = rows(g);
  assert.equal(r[G.H - 1].split("").filter((c) => c === ".").length, 1);
  assert.equal(r[G.H - 1], r[G.H - 2], "même trou pour un paquet");
  assert.equal(g.pending, 0);
  assert.equal(g.got, 2);
  assert.equal(g.board[(G.H - 1) * G.W + G.holeOf(5, 0)], 0);
  // trop de lignes grises : le puits déborde, fin (une vie)
  const h = G.newWell(5);
  for (let y = 0; y < G.H; y++) for (let x = 0; x < G.W - 1; x++) if (y > 3) h.board[y * G.W + x] = 8;
  G.addGarbage(h, 4);
  h.cur = { k: 1, r: 0, x: 8, y: 0 };
  G.hardDrop(h);
  assert.ok(h.over);
});

test("haut du puits atteint : fin ou puits vidé selon les vies", () => {
  const full = (g) => { for (let y = 2; y < G.H; y++) for (let x = 1; x < G.W; x++) g.board[y * G.W + x] = 3; };
  const g = G.newWell(9, { lives: 1 });
  full(g); g.cur = { k: 1, r: 0, x: 8, y: 0 };
  G.hardDrop(g);
  assert.ok(g.over);
  const h = G.newWell(9, { lives: 3 });
  full(h); h.score = 500; h.cur = { k: 1, r: 0, x: 8, y: 0 };
  G.hardDrop(h);
  assert.ok(!h.over);
  assert.equal(h.lives, 2);
  assert.ok(h.ev.some((e) => e.t === "life"));
  assert.ok(h.score >= 500, "on garde ses points");
  assert.ok(h.board.every((v) => !v));
});

test("course : lignes et attaques bornées, lignes grises reçues", () => {
  let s = start(G, [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], { atk: 1 }, 4, T0);
  const go = (pid, a, ms) => (s = apply(G, s, pid, { seed: 1, now: at(s, ms), ...a }));
  assert.throws(() => go("a", { type: "progress", score: 100, lines: 1, atk: 2 }, 10000), /impossibles/);
  assert.throws(() => go("a", { type: "progress", score: 100, lines: 9999, atk: 0 }, 10000), /impossibles/);
  go("a", { type: "progress", score: 900, lines: 6, atk: 5 }, 20000);
  assert.throws(() => go("a", { type: "progress", score: 1000, lines: 5, atk: 5 }, 22000), /invalides/);
  go("b", { type: "progress", score: 100, lines: 3, atk: 1 }, 20000);
  // 4 joueurs : les attaques des autres comptent pour 2/3
  assert.equal(G.incoming(s, "c"), Math.floor(6 * 2 / 3));
  assert.equal(G.incoming(s, "a"), 0);
  s.atk = 0;
  assert.equal(G.incoming(s, "c"), 0, "sans l'option, rien n'arrive");
});
