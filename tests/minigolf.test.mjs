import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/minigolf.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const defaults = () => Object.fromEntries(G.options.map((o) => [o.key, o.def]));
const P2 = [{ id: "a", name: "A" }, { id: "b", name: "B" }];

test("options et modes bien formés", () => {
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) {
    assert.ok(o.label.length <= 12 && o.values.some((v) => v[0] === o.def), o.key);
    for (const v of o.values) { assert.ok(v[1].length <= 12, v[1]); if (v[2]) assert.ok(v[2].length <= 18, v[2]); }
    assert.ok(!["level", "turnTime", "mode"].includes(o.key));
  }
  assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
  assert.equal(G.modes[0].name, "Classique");
  assert.deepEqual(G.modes[0].set, defaults());
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  for (const m of G.modes) for (const [k, v] of Object.entries(m.set)) assert.ok(G.options.find((o) => o.key === k).values.some((x) => x[0] === v), `${m.id}.${k}`);
});

test("9 trous cohérents : départ et trou sur la piste, hors de l'eau, trou atteignable", () => {
  assert.equal(G.HOLES.length, 9);
  G.HOLES.forEach((H, i) => {
    assert.ok(G.inPoly(H.tee[0], H.tee[1], H.poly), `départ ${i}`);
    assert.ok(G.inPoly(H.cup[0], H.cup[1], H.poly), `trou ${i}`);
    assert.ok(G.distTo(i, H.tee[0], H.tee[1]) < 400, `chemin ${i}`);
    assert.ok(H.par >= 2 && H.par <= 5);
  });
  assert.ok(G.HOLES.some((H) => H.mill), "un moulin");
  assert.ok(G.HOLES.some((H) => H.water.length) && G.HOLES.some((H) => H.slopes.length) && G.HOLES.some((H) => H.sand.length));
});

test("physique déterministe, la balle reste sur la piste", () => {
  const shot = { dx: 0.3, dy: -1, p: 0.8, ph: 0.25 };
  for (let hi = 0; hi < 9; hi++) {
    const a = G.simulate(hi, G.HOLES[hi].tee, shot, "normal", true);
    const b = G.simulate(hi, G.HOLES[hi].tee, shot, "normal", true);
    assert.deepEqual(a, b);
    assert.ok(a.water || G.inPoly(a.x, a.y, G.HOLES[hi].poly), `trou ${hi}`);
    for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * Math.PI * 2;
      const r = G.simulate(hi, G.HOLES[hi].tee, { dx: Math.cos(ang), dy: Math.sin(ang), p: 1, ph: k / 24 });
      assert.ok(r.water || r.sunk || G.inPoly(r.x, r.y, G.HOLES[hi].poly), `trou ${hi} angle ${k}`);
    }
  }
  // tout droit et doux : dans le trou au premier trou
  const H0 = G.HOLES[0];
  let ok = false;
  for (let p = 0.2; p <= 0.7; p += 0.02) {
    const r = G.simulate(0, [36, 136], { dx: G.HOLES[0].cup[0] - 36, dy: H0.cup[1] - 136, p }, "facile");
    if (r.sunk) ok = true;
  }
  assert.ok(ok, "il existe un coup gagnant");
  // trop fort : la balle saute par-dessus le trou
  const hard = G.simulate(0, [50, 60], { dx: 0, dy: -1, p: 1 }, "normal", true);
  assert.ok(hard.frames.some(([x, y]) => y < H0.cup[1] - 6), "passe au-dessus du trou");
});

test("l'eau coûte un coup et ramène la balle", () => {
  let s = start(G, P2, { trous: 9 }, 1, 0);
  s.h = 4; // le pont
  s.pos.a = [30, 100];
  s = apply(G, s, "a", { type: "shot", dx: 0, dy: -1, p: 0.2, ph: 0 });
  assert.equal(s.last.ev, "water");
  assert.deepEqual(s.pos.a, [30, 100]);
  assert.equal(s.cnt.a, 2);
  assert.equal(G.toAct(s)[0], "b");
  assert.throws(() => apply(G, s, "a", { type: "shot", dx: 0, dy: -1, p: 0.2 }), /tour/);
});

test("limite de coups et trou suivant", () => {
  let s = start(G, P2, { trous: 3, limite: 5 }, 1, 0);
  const h0 = s.h;
  const tiny = { type: "shot", dx: 1, dy: 0, p: 0.03, ph: 0 };
  for (let i = 0; i < 5; i++) { s = apply(G, s, "a", tiny); s = apply(G, s, "b", tiny); }
  assert.equal(s.sc.a[0], 6, "limite + 1");
  assert.equal(s.sc.b[0], 6);
  assert.equal(s.h, h0 + 1);
  assert.equal(s.holes.length, 3);
  assert.deepEqual(s.pos.a, G.HOLES[s.holes[1]].tee);
});

test("parties complètes des robots, chaque mode, 1 et 6 joueurs", () => {
  for (const m of G.modes) for (const n of [1, 6]) {
    const { st } = playout(G, n, 3 + n, { settings: { ...m.set, level: n === 1 ? 3 : 1 } });
    assert.equal(st.result.ranking.length, n);
    for (const id of st.order) assert.equal(st.sc[id].length, m.set.trous);
  }
});

test("les robots forts jouent mieux que les faibles", () => {
  const avg = (lvl) => { let t = 0; for (let k = 0; k < 3; k++) { const { st } = playout(G, 1, 40 + k, { settings: { level: lvl, trous: 9 } }); t += G.total(st, "p0"); } return t / 3; };
  assert.ok(avg(3) < avg(1));
});

test("les délais seuls finissent la partie", () => {
  for (const m of G.modes) timeoutPlayout(G, 2, 5, { ...m.set, turnTime: 10 });
});
