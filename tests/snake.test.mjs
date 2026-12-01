import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/snake.js";
import { commonTests } from "./blocs_arcade_common.mjs";

commonTests(G);

const steps = (g, n) => { for (let i = 0; i < n; i++) G.step(g); };

test("mêmes pommes pour tous, jamais sur le serpent", () => {
  const a = G.newSnake(77), b = G.newSnake(77), c = G.newSnake(78);
  assert.deepEqual(a.apple, b.apple);
  for (let k = 0; k < 30; k++) assert.deepEqual(G.applePos(77, k, () => true), G.applePos(77, k, () => true));
  assert.ok([0, 1, 2, 3, 4].some((k) => JSON.stringify(G.applePos(77, k, () => true)) !== JSON.stringify(G.applePos(78, k, () => true))));
  const p = G.applePos(77, 0, (x, y) => !(x === a.apple[0] && y === a.apple[1]));
  assert.notDeepEqual(p, a.apple, "case prise : la pomme va ailleurs");
  assert.ok(c.apple);
});

test("virages : pas de demi-tour, deux virages en attente au plus", () => {
  const g = G.newSnake(1);
  assert.equal(g.dir, "up");
  assert.equal(G.turn(g, "down"), false);
  assert.equal(G.turn(g, "up"), false);
  assert.ok(G.turn(g, "left"));
  assert.equal(G.turn(g, "right"), false, "demi-tour par rapport au virage en attente");
  assert.ok(G.turn(g, "down"));
  assert.equal(G.turn(g, "left"), false, "file pleine");
  const [x, y] = g.body[0];
  steps(g, 2);
  assert.deepEqual(g.body[0], [x - 1, y + 1]);
});

test("manger fait grandir et accélérer", () => {
  const g = G.newSnake(5);
  const [x, y] = g.body[0];
  g.apple = [x, y - 2];
  const sp = g.speed, len = g.body.length;
  steps(g, 2);
  assert.equal(g.apples, 1);
  assert.ok(g.speed > sp);
  assert.ok(g.apple && !(g.apple[0] === x && g.apple[1] === y - 2));
  steps(g, 1);
  assert.equal(g.body.length, len + 1);
  assert.ok(g.ev.some((e) => e.t === "eat"));
  for (let i = 0; i < 200; i++) { g.speed = Math.min(G.SPEEDMAX[g.lvl], g.speed + G.SPEEDUP); }
  assert.equal(g.speed, G.SPEEDMAX[2]);
});

test("murs : on meurt ; passage : on ressort en face", () => {
  const g = G.newSnake(3, { lives: 1 });
  steps(g, G.ROWS);
  assert.ok(g.over);
  const w = G.newSnake(3, { wrap: true, lives: 1 });
  w.apple = [0, 0];
  const x = w.body[0][0];
  steps(w, w.body[0][1] + 1);
  assert.deepEqual(w.body[0], [x, G.ROWS - 1]);
  assert.ok(!w.over);
});

test("se mordre la queue ; vies : on repart au centre en gardant ses pommes", () => {
  const g = G.newSnake(3, { lives: 3 });
  g.body = [[5, 5], [5, 6], [6, 6], [6, 5], [6, 4], [5, 4]];
  g.apples = 4; g.apple = [0, 0];
  g.dir = "up"; G.turn(g, "right");
  G.step(g);
  assert.equal(g.lives, 2);
  assert.equal(g.apples, 4);
  assert.equal(g.body.length, 3);
  assert.ok(g.wait > 0, "petite pause avant de repartir");
  G.update(g, G.RESPAWN_MS - 1);
  assert.equal(g.body[0][1], Math.floor(G.ROWS / 2) + 2, "immobile pendant la pause");
  // on peut suivre sa queue de près sans se mordre
  const h = G.newSnake(3);
  h.body = [[5, 5], [5, 6], [6, 6], [6, 5]]; h.dir = "right"; h.apple = [0, 0];
  G.step(h);
  assert.deepEqual(h.body[0], [6, 5]);
  assert.equal(h.lives, 3);
});

test("borne : pas plus de 20 pommes par seconde", () => {
  assert.equal(G.maxScore({}, 0), 1);
  assert.equal(G.maxScore({}, 60000), 1201);
});
