import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/interdits.js";
import { CARDS } from "../js/data/interdits_cartes.js";
import { start, apply } from "../js/engine.js";
import { bannedHit, squash } from "../js/games/lib/devinette.js";
import { common } from "./devinette_common.mjs";

common(G);
const P = ["a", "b", "c"].map((id) => ({ id, name: id }));

test("données : 300 cartes, 5 interdits distincts, indice du robot permis", () => {
  assert.equal(CARDS.length, 300);
  const seen = new Set();
  for (const c of CARDS) {
    assert.ok(!seen.has(squash(c.word)), "doublon " + c.word); seen.add(squash(c.word));
    assert.equal(c.banned.length, 5, c.word);
    assert.equal(new Set(c.banned.map(squash)).size, 5, c.word);
    assert.equal(bannedHit(c.clue, [c.word, ...c.banned]), null, c.word + " : " + c.clue);
    assert.ok(!/\u2014/.test(c.word + c.banned.join("") + c.clue));
  }
});

test("le jeu bloque les mots interdits et leurs dérivés", () => {
  let s = start(G, P, {}, 2, 0);
  const g = G.giverOf(s);
  s = apply(G, s, g, { type: "start", now: 1000 });
  const c = CARDS[G.current(s)];
  assert.throws(() => apply(G, s, g, { type: "clue", text: "un " + c.word.toUpperCase(), now: 1100 }), /interdit/);
  assert.throws(() => apply(G, s, g, { type: "clue", text: c.banned[0] + "s", now: 1100 }), /interdit/);
  const chat = { word: "chat", banned: ["miauler", "souris", "félin", "moustaches", "ronronner"] };
  assert.ok(bannedHit("il miaule", [chat.word, ...chat.banned]));
  assert.ok(bannedHit("des chats", [chat.word]));
  assert.ok(bannedHit("Félins", chat.banned));
  assert.equal(bannedHit("petit animal de compagnie", [chat.word, ...chat.banned]), null);
});

test("points : trouveur et orateur, pénalité, tours", () => {
  let s = start(G, P, { penalty: true, tours: 1 }, 4, 0);
  const g = G.giverOf(s), x = s.ids.find((id) => id !== g);
  s = apply(G, s, g, { type: "start", now: 1000 });
  s = apply(G, s, g, { type: "clue", text: "indice", now: 1200 });
  assert.throws(() => apply(G, s, g, { type: "guess", text: "a", now: 1300 }), /laisse/);
  s = apply(G, s, x, { type: "guess", text: CARDS[G.current(s)].word, now: 1400 });
  assert.equal(s.scores[x], 1); assert.equal(s.scores[g], 1);
  s = apply(G, s, g, { type: "pass", now: 1500 });
  assert.equal(s.scores[g], 0);
  s = apply(G, s, x, { type: "time", now: 2000 });
  assert.equal(s.phase, "play", "pas encore fini");
  s = apply(G, s, x, { type: "time", now: 1000 + 60000 });
  assert.equal(s.phase, "ready"); assert.equal(s.turn, 1);
  assert.equal(G.giverOf(s), "b");
});
