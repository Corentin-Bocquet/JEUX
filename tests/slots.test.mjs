import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/slots.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const defaults = () => Object.fromEntries(G.options.map((o) => [o.key, o.def]));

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

test("retour théorique environ 95 % (jackpot compris)", () => {
  const t = G.theoreticalRTP();
  const rtp = t.base + G.JP_RATE;
  assert.ok(rtp > 0.93 && rtp < 0.97, String(rtp));
  assert.ok(t.jackpotChance > 1e-5);
  assert.equal(new Set(G.LINES.map(String)).size, 20);
  // un seul 💎 par fenêtre de 3
  for (const reel of G.REELS) reel.forEach((x, i) => { if (x === G.SCAT) assert.ok(reel[(i + 1) % reel.length] !== G.SCAT && reel[(i + 2) % reel.length] !== G.SCAT); });
});

test("retour simulé cohérent avec le calcul", () => {
  let paid = 0, staked = 0;
  let s = start(G, [{ id: "a" }], { rounds: 40, tapis: 5000 }, 1, 0);
  for (let i = 0; i < 4000; i++) {
    s.left.a = 10; s.bank.a = 100000;
    const before = s.bank.a;
    s = G.reduce(s, "a", { type: "spin", bet: 1, seed: i + 1 });
    staked += 10; paid += s.bank.a - before + 10;
  }
  const r = paid / staked;
  assert.ok(r > 0.6 && r < 1.3, String(r));
});

test("calcul des lignes : jokers et symboles", () => {
  const [C, L, , , , , SEVEN] = [0, 1, 2, 3, 4, 5, 6];
  assert.deepEqual(G.lineWin([C, C, C, L, L]), [C, 3, G.PAY[C][0]]);
  assert.deepEqual(G.lineWin([G.WILD, C, C, C, L]), [C, 4, G.PAY[C][1]]);
  assert.deepEqual(G.lineWin([G.WILD, G.WILD, G.WILD, SEVEN, L]), [SEVEN, 4, G.PAY[SEVEN][1]]);
  assert.deepEqual(G.lineWin([G.WILD, G.WILD, G.WILD, C, L]), [G.WILD, 3, G.PAY[G.WILD][0]]);
  assert.equal(G.lineWin([C, L, C, C, C]), null);
  assert.equal(G.lineWin([G.SCAT, G.SCAT, G.SCAT, C, C]), null);
});

test("un lancer : mise débitée, jackpot alimenté, refus", () => {
  let s = start(G, P, {}, 1, 0);
  assert.throws(() => apply(G, s, "a", { type: "spin", bet: 3 }), /Mise invalide/);
  const jp = s.jp;
  s = apply(G, s, "a", { type: "spin", bet: 5 });
  assert.equal(s.left.a, 19);
  assert.equal(s.bank.a, 1000 - 50 + s.last.a.win);
  assert.ok(Math.abs(s.jp - (jp + 1.5)) < 1e-9 || s.last.a.jp);
  s.bank.b = 5;
  assert.throws(() => apply(G, s, "b", { type: "spin", bet: 1 }), /jetons/);
  assert.ok(!G.toAct(s).includes("b"));
});

test("5 💎 : le jackpot est gagné puis remis au départ", () => {
  let s = start(G, P, {}, 1, 0);
  s.jp = 5000;
  // cherche une graine qui sort 5 💎
  let seed = 1;
  for (;; seed++) {
    const t = G.reduce(JSON.parse(JSON.stringify(s)), "a", { type: "spin", bet: 1, seed });
    if (t.last.a.jp) { s = t; break; }
    assert.ok(seed < 2e6);
  }
  assert.ok(s.last.a.jp >= 5000);
  assert.equal(s.jp, s.jpSeed);
});

test("parties complètes par les robots, chaque mode, 1 et 8 joueurs", () => {
  for (const m of G.modes) for (const n of [1, 8]) for (const level of [1, 3]) {
    const { st } = playout(G, n, 3 + n + level, { settings: { ...m.set, level } });
    for (const id of st.ids) assert.ok(st.bank[id] >= 0);
  }
});

test("les délais seuls finissent la partie", () => {
  assert.ok(timeoutPlayout(G, 2, 9).result);
});
