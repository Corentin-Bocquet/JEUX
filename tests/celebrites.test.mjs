import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/celebrites.js";
import { CELEBS } from "../js/data/celebrites_persos.js";
import { start, apply } from "../js/engine.js";
import { bannedHit, norm, emojiCount } from "../js/games/lib/devinette.js";
import { common } from "./devinette_common.mjs";

common(G, { teams: true });
const P = ["a", "b", "c", "d"].map((id) => ({ id, name: id }));

test("données : 300 célébrités, indices sans le nom, un mot, émojis", () => {
  assert.ok(CELEBS.length >= 300);
  const seen = new Set();
  for (const c of CELEBS) {
    assert.ok(!seen.has(norm(c.name)), "doublon " + c.name); seen.add(norm(c.name));
    const names = [c.name, ...c.alias];
    assert.equal(bannedHit(c.desc, names), null, c.name + " : " + c.desc);
    assert.equal(bannedHit(c.word, names), null, c.name + " : " + c.word);
    assert.ok(!/\s/.test(c.word.trim()), c.name + " : un seul mot");
    assert.ok(emojiCount(c.emo.join(" ")) >= 2 && c.emo.length <= 5, c.name);
    assert.ok(!/\u2014/.test(c.name + c.desc + c.word));
  }
});

test("règles : manches, nom interdit, bonne réponse tolérante, passer", () => {
  let s = start(G, P, { cards: 20, chrono: 45, rounds: 3, pass: true }, 5, 0);
  const g = G.giverOf(s), mate = G.guessersOf(s)[0];
  const other = s.ids.find((id) => G.teamOf(s.teams, id) !== s.team);
  assert.throws(() => apply(G, s, mate, { type: "start", now: 10 }), /tour/);
  s = apply(G, s, g, { type: "start", now: 1000 });
  assert.equal(s.phase, "play");
  const c = CELEBS[G.current(s)];
  assert.throws(() => apply(G, s, g, { type: "clue", text: "C'est " + c.name, now: 2000 }), /Interdit/);
  assert.throws(() => apply(G, s, other, { type: "guess", text: "x", now: 2000 }), /autre équipe/);
  s = apply(G, s, g, { type: "clue", text: "Une personne très connue", now: 2000 });
  s = apply(G, s, mate, { type: "guess", text: "pas ça", now: 3000 });
  assert.equal(s.scores[s.team], 0);
  const typo = norm(c.name).length >= 5 ? norm(c.name).slice(0, -1) : c.name;
  s = apply(G, s, mate, { type: "guess", text: typo, now: 4000 });
  assert.equal(s.scores[s.team], 1);
  s = apply(G, s, g, { type: "pass", now: 5000 });
  // fin du chrono : l'autre équipe
  const t = s.team;
  s = apply(G, s, mate, { type: "time", now: 1000 + 45000 });
  assert.equal(s.phase, "ready"); assert.equal(s.team, 1 - t);
});

test("manches 2 et 3 : un mot, puis émojis seulement", () => {
  let s = start(G, P, { cards: 20, rounds: 3 }, 9, 0);
  s.manche = 2; s.phase = "play"; s.endsAt = 1e12;
  assert.match(G.checkClue(s, "deux mots"), /un seul mot/);
  assert.equal(G.checkClue(s, "Planète"), null);
  s.manche = 3;
  assert.match(G.checkClue(s, "abc"), /émojis/);
  assert.equal(G.checkClue(s, "🎸 🇬🇧"), null);
  assert.match(G.checkClue(s, "😀😀😀😀😀😀"), /5 émojis/);
});
