import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/agents.js";
import { WORDS, GROUPS, ASSOC, THEME } from "../js/data/agents_mots.js";
import { start, apply } from "../js/engine.js";
import { tokens, bannedHit } from "../js/games/lib/devinette.js";
import { common } from "./devinette_common.mjs";

common(G, { teams: true });
const P = ["a", "b", "c", "d"].map((id) => ({ id, name: id }));

test("données : 400 mots sans doublon, associations valides", () => {
  assert.equal(WORDS.length, 400);
  assert.equal(new Set(WORDS).size, 400);
  assert.equal(GROUPS.length, 50);
  for (const a of ASSOC) {
    assert.equal(tokens(a.clue).length, 1, a.clue);
    for (const w of a.words) assert.ok(WORDS.includes(w), a.clue + " -> " + w);
  }
});

test("grille : 9 + 8 mots, assassin, chefs et équipes", () => {
  const s = start(G, P, { assassin: 1 }, 4, 0);
  assert.equal(s.words.length, 25);
  const n = (c) => s.key.filter((x) => x === c).length;
  assert.equal(n(s.starter), 9); assert.equal(n(1 - s.starter), 8); assert.equal(n(G.KILLER), 1); assert.equal(n(G.NEUTRAL), 7);
  assert.deepEqual(s.teams, [["a", "c"], ["b", "d"]]);
  assert.deepEqual(G.toAct(s), [G.chiefOf(s, s.team)]);
});

test("indices refusés, toucher, assassin", () => {
  let s = start(G, P, { assassin: 1, bonus: true }, 8, 0);
  const chief = G.chiefOf(s, s.team), agent = G.agentsOf(s, s.team)[0];
  assert.throws(() => apply(G, s, chief, { type: "clue", word: s.words[0], n: 1 }), /grille/);
  assert.throws(() => apply(G, s, chief, { type: "clue", word: "deux mots", n: 1 }), /seul mot/);
  assert.throws(() => apply(G, s, agent, { type: "clue", word: "zorglub", n: 1 }), /chef/);
  s = apply(G, s, chief, { type: "clue", word: "zorglub", n: 2 });
  assert.equal(s.phase, "guess"); assert.equal(s.left, 3);
  assert.throws(() => apply(G, s, agent, { type: "pass" }), /au moins/);
  const mine = s.key.findIndex((c) => c === s.team);
  const t = s.team;
  s = apply(G, s, agent, { type: "touch", i: mine });
  assert.equal(s.team, t); assert.equal(s.left, 2);
  assert.throws(() => apply(G, s, agent, { type: "touch", i: mine }), /découvert/);
  const kill = s.key.indexOf(G.KILLER);
  s = apply(G, s, agent, { type: "touch", i: kill, seed: 3 });
  assert.ok(s.result);
  assert.ok(s.result.ranking.find((x) => x.id === agent).rank > 1);
});

test("le chef robot donne toujours un indice permis", () => {
  for (let seed = 1; seed < 60; seed++) {
    const s = start(G, P, { themes: seed % 2 === 0, assassin: 3 }, seed, 0);
    for (const level of [1, 2, 3]) {
      const a = G.chiefClue(s, s.team, { next: () => 0.5 }, level);
      assert.equal(G.checkClue(s, a.word, a.n), null, a.word);
    }
  }
});
