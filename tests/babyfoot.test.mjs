import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/babyfoot.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }];

test("terrain : 8 barres alternées, joueurs dans le terrain", () => {
  assert.equal(G.RODS.length, 8);
  assert.deepEqual(G.RODS.map((r) => r.side), [0, 0, 1, 0, 1, 0, 1, 1]);
  assert.deepEqual(G.RODS.map((r) => r.n), [1, 2, 3, 5, 5, 3, 2, 1]);
  for (const r of G.RODS) for (const off of [-r.tr, 0, r.tr]) for (const x of G.menX(r, off)) assert.ok(x > 0 && x < G.F.w, "joueur hors terrain");
  // l'alignement place bien un joueur sous la balle quand c'est possible
  const mid = G.RODS[3];
  const off = G.alignOff(mid, 0.3);
  assert.ok(G.menX(mid, off).some((x) => Math.abs(x - 0.3) < 1e-9));
});

test("simulation déterministe, tir droit bloqué, but possible", () => {
  const ball = { x: G.F.w / 2, y: G.placeY(3), rod: 3 };
  const a = G.simulate(ball, { a: 12, p: 0.8 }, {}, true);
  const b = G.simulate(ball, { a: 12, p: 0.8 }, {}, true);
  assert.deepEqual(a.end, b.end);
  assert.deepEqual(a.frames, b.frames);
  // tir droit et lent : le milieu adverse aligné récupère la balle
  const straight = G.simulate(ball, { a: 0, p: 0.2 }).end;
  assert.equal(straight.kind, "stop");
  assert.equal(G.RODS[straight.rod].side, 1);
  // depuis l'attaque, il existe des tirs gagnants
  const att = { x: 0.2, y: G.placeY(5), rod: 5 };
  let goals = 0;
  for (let k = 0; k <= 60; k++) for (const p of [0.6, 0.85, 1]) {
    const e = G.simulate(att, { a: -60 + k * 2, p }).end;
    if (e.kind === "goal" && e.scorer === 0) goals++;
  }
  assert.ok(goals > 0, "aucun but possible depuis l'attaque");
  // tir hors bornes : ramené dans les limites
  assert.deepEqual(G.clampShot({ a: 300, p: 9 }), { a: 75, p: 1 });
  assert.deepEqual(G.clampShot({ a: "x", p: -1 }), { a: 0, p: 0 });
});

test("tours, buts et remise au milieu", () => {
  let s = start(G, P, { goals: 3 }, 1, 0);
  const owner = G.ownerOf(s);
  const other = s.order.find((x) => x !== owner);
  assert.throws(() => apply(G, s, other, { type: "shot", a: 0, p: 0.5 }), /tour/);
  assert.throws(() => apply(G, s, owner, { type: "pass" }), /inconnue/);
  // on place la balle devant l'attaque du joueur 0 et on cherche un tir gagnant
  s.ball = { x: 0.2, y: G.placeY(5), rod: 5 };
  let shot = null;
  for (let k = 0; k <= 120 && !shot; k++) {
    const sh = { a: -60 + k, p: 0.9 };
    const e = G.simulate(s.ball, sh, G.envOf(s)).end;
    if (e.kind === "goal" && e.scorer === 0) shot = sh;
  }
  assert.ok(shot);
  s = apply(G, s, s.order[0], { type: "shot", ...shot });
  assert.equal(s.goals[s.order[0]], 1);
  assert.equal(s.last.scorer, s.order[0]);
  // l'équipe qui encaisse remet au milieu
  assert.equal(s.ball.rod, 4);
  assert.equal(G.ownerOf(s), s.order[1]);
  // victoire au nombre de buts
  s.goals[s.order[0]] = 2;
  s.ball = { x: 0.2, y: G.placeY(5), rod: 5 };
  s = apply(G, s, s.order[0], { type: "shot", ...shot });
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, s.order[0]);
  assert.equal(s.result.ranking[0].score, 3);
});

test("la balle arrêtée revient à la barre la plus proche", () => {
  const ball = { x: 0.34, y: G.placeY(0), rod: 0 };
  const e = G.simulate(ball, { a: 0, p: 0 }).end;
  assert.equal(e.kind, "stop");
  assert.ok(e.rod <= 2);
  assert.equal(e.y, G.placeY(e.rod));
});

test("parties complètes avec robots (chaque mode et niveau)", () => {
  for (const m of G.modes) for (let lvl = 1; lvl <= 3; lvl++) {
    const { st } = playout(G, 2, 7 + lvl, { settings: { ...m.set, level: lvl } });
    assert.ok(Math.max(...Object.values(st.goals)) === m.set.goals, m.id);
    assert.ok(JSON.stringify(st).length < 4000);
  }
  timeoutPlayout(G, 2, 3, { turnTime: 10, goals: 3 });
});

test("les robots forts marquent plus vite", () => {
  const shots = (lvl) => { let n = 0; for (let k = 1; k <= 4; k++) n += playout(G, 2, k, { settings: { level: lvl } }).st.shots; return n; };
  assert.ok(shots(3) < shots(1));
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
  const s = start(G, P, { goals: 7, defense: "x", walls: 3 }, 1, 0);
  assert.equal(s.target, 5); assert.equal(s.defense, "normale"); assert.equal(s.walls, "normales");
  // les options changent vraiment le jeu
  const ball = { x: 0.2, y: G.placeY(3), rod: 3 };
  const diff = (env) => { let d = 0; for (let k = 0; k < 40; k++) { const sh = { a: -50 + k * 2.5, p: 0.7 }; if (JSON.stringify(G.simulate(ball, sh, env).end) !== JSON.stringify(G.simulate(ball, sh, {}).end)) d++; } return d; };
  assert.ok(diff({ vR: G.DEF_SPEED.rapide }) > 0);
  assert.ok(diff({ wall: G.WALL.flipper }) > 0);
});
