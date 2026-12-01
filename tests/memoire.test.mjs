import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/memoire.js";
import { start } from "../js/engine.js";
import { rng } from "../js/engine.js";
import { commonTests, T0 } from "./blocs_arcade_common.mjs";

commonTests(G);

test("même suite pour tous, 4 couleurs, jamais trois fois la même de suite", () => {
  const s = start(G, [{ id: "a" }, { id: "b" }], {}, 12, T0);
  assert.equal(s.notes.length, G.MAXLEN);
  assert.match(s.notes, /^[0-3]+$/);
  assert.ok(!/(.)\1\1/.test(s.notes));
  assert.equal(G.makeNotes(rng(5)), G.makeNotes(rng(5)));
  for (let k = 0; k < 4; k++) assert.ok(s.notes.includes(String(k)));
});

// fait tourner le déroulé jusqu'à la phase voulue
const until = (g, ph, max = 60000) => { for (let t = 0; t < max && g.phase !== ph && !g.over; t += 20) G.update(g, 20); return g.phase; };

test("montrer, rejouer, s'allonger", () => {
  const notes = "0123012301230123";
  const g = G.newRun(notes, { speed: 2 });
  assert.equal(G.press(g, 0), null, "pas de touche pendant qu'on montre");
  assert.equal(until(g, "input"), "input");
  assert.ok(g.ev.some((e) => e.t === "note" && e.pad === 0));
  assert.equal(G.press(g, 0), true);
  assert.equal(g.score, 1); assert.equal(g.L, 2); assert.equal(g.phase, "good");
  g.ev = [];
  until(g, "input");
  assert.deepEqual(g.ev.filter((e) => e.t === "note").map((e) => e.pad), [0, 1]);
  G.press(g, 0); G.press(g, 1);
  assert.equal(g.score, 2);
  assert.ok(G.noteMs(2, 10) < G.noteMs(2, 1), "ça accélère");
  assert.ok(G.noteMs(3, 1) < G.noteMs(1, 1));
});

test("erreur : une vie de moins et on recommence la même suite ; sans vie, fini", () => {
  const g = G.newRun("0000111122223333", { lives: 2 });
  until(g, "input");
  assert.equal(G.press(g, 3), false);
  assert.equal(g.lives, 1); assert.equal(g.phase, "bad");
  assert.ok(g.ev.some((e) => e.t === "bad" && e.want === 0));
  until(g, "input");
  assert.equal(g.L, 1);
  G.press(g, 0);
  until(g, "input");
  // trop lent
  G.update(g, G.IDLE_MS + 10);
  assert.equal(g.lives, 0);
  assert.ok(g.ev.some((e) => e.t === "slow"));
  until(g, "over");
  assert.ok(g.over);
  assert.equal(g.score, 1);
});

test("reprise : on repart de la suite suivante", () => {
  const g = G.newRun("0123012301230123", { from: 5 });
  assert.equal(g.L, 5); assert.equal(g.score, 4);
});

test("borne : une suite de k notes prend au moins k fois 250 ms", () => {
  assert.equal(G.maxScore({}, 0), 0);
  assert.equal(G.maxScore({}, 250), 1);
  assert.equal(G.maxScore({}, 750), 2);
  // même un joueur très rapide reste sous la borne
  let t = 0;
  for (let L = 1; L <= 40; L++) { t += G.PAUSE_MS + L * (G.noteMs(3, L) + G.gapMs(3, L)) + L * 120; assert.ok(G.maxScore({}, t) >= L); }
});
