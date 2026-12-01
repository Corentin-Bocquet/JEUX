import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/billard.js";
import * as P2 from "../js/games/lib/physique2d.js";
import { start, apply, rng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const PL = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const OUT = [0, 0, 1];

// table avec seulement quelques billes : { n: [x, y] }
function table(s, place) {
  s.balls = s.balls.map(() => OUT.slice());
  for (const [n, p] of Object.entries(place)) s.balls[+n] = [p[0], p[1], 0];
  s.brk = false; s.inHand = false; s.kitchen = false;
  return s;
}
// tir de la blanche vers un point, à la vitesse v
const toward = (s, x, y, v) => { const dx = x - s.balls[0][0], dy = y - s.balls[0][1], d = Math.hypot(dx, dy); return { type: "shot", vx: dx / d * v, vy: dy / d * v }; };

test("réglages et modes bien formés", () => {
  for (const o of G.options) {
    assert.ok(o.label.length <= 12, o.label);
    assert.ok(o.values.some((v) => v[0] === o.def));
    for (const v of o.values) if (v[2]) assert.ok(v[2].length <= 18, v[2]);
    assert.ok(!["level", "turnTime", "mode"].includes(o.key));
  }
  assert.equal(G.modes[0].name, "Classique");
  for (const o of G.options) assert.equal(G.modes[0].set[o.key], o.def);
  const combos = new Set(G.modes.map((m) => JSON.stringify(m.set)));
  assert.equal(combos.size, G.modes.length);
  assert.equal(G.opt({ racks: 99 }, "racks"), 1);
});

test("moteur physique : déterministe, sans effet tunnel, chocs élastiques", () => {
  const s = start(G, PL, {}, 7, 0);
  const shot = { vx: 0.3, vy: -G.VMAX, cue: [0.5, 1.6] };
  const a = G.simulateShot(s, shot, true), b = G.simulateShot(s, shot, true), c = G.simulateShot(s, shot);
  assert.deepEqual(a.bodies, b.bodies);
  assert.deepEqual(a.frames, b.frames);
  assert.deepEqual(a.bodies, c.bodies, "enregistrer les images ne change rien");
  // aucune bille ne sort de la table sans tomber dans une poche
  for (const x of a.bodies) if (!x.out) assert.ok(x.x >= 0 && x.x <= 1 && x.y >= 0 && x.y <= 1.9);
  // choc frontal entre masses égales : la blanche s'arrête, l'autre repart
  const w = { w: 10, h: 10, e: 1, eb: 1, maxT: 1 };
  const r = P2.simulate(w, [{ x: 1, y: 5, vx: 2, vy: 0, r: 0.1, mu: 0 }, { x: 2, y: 5, vx: 0, vy: 0, r: 0.1, mu: 0 }]);
  assert.ok(Math.abs(r.bodies[0].x - 1.8) < 0.02, "la blanche s'arrête au contact");
  assert.ok(r.bodies[1].x > 2.5, "la bille touchée repart");
  assert.equal(r.ev.first, 1);
  // très vite contre une bande : la bille reste dans la table
  const t = P2.simulate({ w: 1, h: 1, e: 0.8, maxT: 1 }, [{ x: 0.5, y: 0.5, vx: 40, vy: 3, r: 0.02 }]);
  assert.ok(t.bodies[0].x <= 1 && t.bodies[0].x >= 0);
});

test("casse : la blanche se pose derrière la ligne", () => {
  let s = start(G, PL, {}, 3, 0);
  assert.throws(() => apply(G, s, "b", { type: "shot", vx: 0, vy: -4, x: 0.5, y: 1.6 }), /tour/);
  assert.throws(() => apply(G, s, "a", { type: "shot", vx: 0, vy: -4, x: 0.5, y: 1.0 }), /ligne/);
  s = apply(G, s, "a", { type: "shot", vx: 0, vy: -G.VMAX, x: 0.5, y: 1.6 });
  assert.equal(s.brk, false);
  assert.equal(s.groups.a, null, "la table reste ouverte après la casse");
});

test("empocher sa bille : attribution des familles et on rejoue", () => {
  let s = start(G, PL, {}, 4, 0);
  table(s, { 0: [0.5, 1.2], 3: [0.5, 0.4], 12: [0.8, 1.6], 8: [0.2, 1.5] });
  // bille 3 droit vers la poche du haut gauche ? non : on vise la poche du milieu en alignant
  s.balls[3] = [0.08, 0.95, 0];
  s.balls[0] = [0.5, 0.95, 0];
  s = apply(G, s, "a", toward(s, 0.08, 0.95, 2.6));
  assert.ok(s.last.potted.includes(3), "la 3 tombe dans la poche du milieu");
  assert.equal(s.groups.a, "pleines");
  assert.equal(s.groups.b, "rayees");
  assert.equal(G.toAct(s)[0], "a", "on rejoue");
});

test("fautes : blanche empochée, mauvaise bille en premier", () => {
  let s = start(G, PL, {}, 5, 0);
  table(s, { 0: [0.5, 0.95], 2: [0.5, 0.3], 10: [0.5, 1.6], 8: [0.8, 1.2] });
  s.groups = { a: "pleines", b: "rayees" };
  // la blanche part seule dans la poche du milieu
  s.balls[0] = [0.4, 0.95, 0];
  s = apply(G, s, "a", toward(s, -0.2, 0.95, 3));
  assert.equal(s.last.foul, "La blanche est tombée");
  assert.equal(G.toAct(s)[0], "b");
  assert.ok(s.inHand);
  // bille en main mal posée (sur une autre bille)
  assert.throws(() => apply(G, s, "b", { type: "shot", vx: 1, vy: 0, x: 0.5, y: 0.3 }), /place libre/);
  // b touche une pleine en premier : faute
  s = apply(G, s, "b", { type: "shot", vx: 0, vy: -3, x: 0.5, y: 0.7 });
  assert.match(s.last.foul, /adverse/);
  assert.equal(G.toAct(s)[0], "a");
});

test("la 8 : trop tôt = défaite, en dernier = victoire", () => {
  let s = start(G, PL, {}, 6, 0);
  table(s, { 0: [0.5, 0.95], 8: [0.08, 0.95], 1: [0.5, 0.3] });
  s.groups = { a: "pleines", b: "rayees" };
  let t = apply(G, structuredClone(s), "a", toward(s, 0.08, 0.95, 2.6));
  assert.equal(t.result.ranking[0].id, "b", "la 8 trop tôt fait perdre");
  s.balls[1] = OUT.slice();
  t = apply(G, structuredClone(s), "a", toward(s, 0.08, 0.95, 2.6));
  assert.equal(t.result.ranking[0].id, "a", "la 8 en dernier fait gagner");
  assert.equal(t.last.win, "a");
});

test("match en plusieurs manches : nouvelle casse", () => {
  let s = start(G, PL, { racks: 2 }, 6, 0);
  table(s, { 0: [0.5, 0.95], 8: [0.08, 0.95] });
  s.groups = { a: "pleines", b: "rayees" };
  s = apply(G, s, "a", toward(s, 0.08, 0.95, 2.6));
  assert.equal(s.wins.a, 1);
  assert.ok(!s.result);
  assert.ok(s.brk && s.inHand && s.kitchen);
  assert.equal(G.toAct(s)[0], "b", "l'autre casse");
  assert.equal(s.balls.filter((b) => !b[2]).length, 16);
});

test("parties complètes jouées par les robots (tous les modes)", () => {
  for (const m of G.modes) for (const level of [1, 3]) playout(G, 2, 11 + level, { settings: { ...m.set, level } });
});

test("les délais seuls finissent la partie", () => {
  timeoutPlayout(G, 2, 9);
});

test("le robot répond vite et joue des coups légaux", () => {
  const r = rng(5);
  let s = start(G, PL, { level: 3 }, 8, 0);
  for (let i = 0; i < 12 && !s.result; i++) {
    const pid = G.toAct(s)[0];
    const t0 = performance.now();
    const a = G.bot(s, pid, r);
    assert.ok(performance.now() - t0 < 300, "robot trop lent");
    s = apply(G, s, pid, { ...a, seed: i + 1 });
  }
  assert.ok(JSON.stringify(s).length < 30000);
});
