import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/imposteur.js";
import { PAIRS, ASSOC } from "../js/data/imposteur_mots.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";
import { checkOptions } from "./roles_common.mjs";
import { norm } from "../js/games/lib/roles.js";

const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "Joueur" + i }));
let now = 1_000_000;
const act = (s, pid, a) => apply(G, s, pid, { ...a, seed: 11, now: (now += 1000) });
// partie aux rôles et mots imposés, tout le monde prêt
function fixed(roles, settings = {}) {
  let s = start(G, mk(roles.length), settings, 3, now);
  roles.forEach((r, i) => (s.roles["p" + i] = r));
  s.words = ["plage", "piscine"];
  s.start = 0;
  for (const id of s.ids) s = act(s, id, { type: "ready" });
  return s;
}
const clueRound = (s, words) => { for (const w of words) s = act(s, s.order[s.turn], w ? { type: "clue", word: w } : { type: "clue", pass: true }); return s; };

test("rôles distribués selon les options et le nombre", () => {
  const roles = (n, set) => Object.values(start(G, mk(n), set, 5, 0).roles).sort().join(",");
  assert.equal(roles(3, {}), "civil,civil,imposteur");
  assert.equal(roles(3, { blanc: true }), "civil,civil,imposteur", "pas de Mister blanc à 3");
  assert.equal(roles(4, { blanc: true }), "blanc,civil,civil,imposteur");
  assert.equal(roles(5, { imp: 2 }), "civil,civil,civil,civil,imposteur", "2 imposteurs dès 6 seulement");
  assert.equal(roles(6, { imp: 2, blanc: true }), "blanc,civil,civil,civil,imposteur,imposteur");
  const s = start(G, mk(4), { blanc: true }, 5, 0);
  const pair = PAIRS.find((p) => p.includes(s.words[0]));
  assert.ok(pair && pair.includes(s.words[1]) && s.words[0] !== s.words[1]);
  for (const id of s.ids) assert.equal(G.wordOf(s, id), s.roles[id] === "civil" ? s.words[0] : s.roles[id] === "imposteur" ? s.words[1] : "");
});

test("indices : à tour de rôle, un mot, ni son mot ni un doublon", () => {
  let s = fixed(["civil", "imposteur", "civil", "civil"]);
  assert.equal(s.phase, "clue");
  assert.deepEqual(G.toAct(s), ["p0"]);
  assert.throws(() => act(s, "p1", { type: "clue", word: "eau" }), /agir|tour/);
  assert.throws(() => act(s, "p0", { type: "clue", word: "deux mots" }), /seul mot/);
  assert.throws(() => act(s, "p0", { type: "clue", word: "plages" }), /contenir/);
  assert.throws(() => act(s, "p0", { type: "clue", word: "" }), /indice/);
  s = act(s, "p0", { type: "clue", word: "sable" });
  assert.throws(() => act(s, "p1", { type: "clue", word: "Sablé" }), /déjà/);
  assert.equal(G.clueError(s, "p1", "a"), null, "un mot très court qui n'est pas le mot est permis");
  s = act(s, "p1", { type: "clue", word: "chlore" });
  s = act(s, "p2", { type: "clue", pass: true });
  s = act(s, "p3", { type: "clue", word: "vagues" });
  assert.equal(s.phase, "vote");
  assert.deepEqual(s.clues.map((c) => c.w), ["sable", "chlore", "", "vagues"]);
});

test("deux tours d'indices avant le vote en mode bavard", () => {
  let s = fixed(["civil", "imposteur", "civil"], { tours: 2 });
  s = clueRound(s, ["sable", "chlore", "vagues"]);
  assert.equal(s.phase, "clue");
  assert.equal(s.lap, 2);
  s = clueRound(s, ["soleil", "bassin", "serviette"]);
  assert.equal(s.phase, "vote");
});

test("vote : pas contre soi, l'imposteur éliminé fait gagner les civils", () => {
  let s = fixed(["civil", "imposteur", "civil", "civil"]);
  s = clueRound(s, ["sable", "chlore", "vagues", "serviette"]);
  assert.throws(() => act(s, "p0", { type: "vote", target: "p0" }), /contre toi/);
  for (const [v, t] of [["p0", "p1"], ["p1", "p0"], ["p2", "p1"], ["p3", "p1"]]) s = act(s, v, { type: "vote", target: t });
  assert.equal(s.winner, "civils");
  assert.deepEqual(s.result.teams, [["p0", "p2", "p3"], ["p1"]]);
  assert.match(s.news.join(" "), /piscine/);
});

test("égalité : nouveau tour, puis le sort tranche ; l'imposteur gagne à deux", () => {
  let s = fixed(["civil", "imposteur", "civil"]);
  s = clueRound(s, ["sable", "chlore", "vagues"]);
  for (const [v, t] of [["p0", "p1"], ["p1", "p2"], ["p2", "p0"]]) s = act(s, v, { type: "vote", target: t });
  assert.equal(s.phase, "clue");
  assert.equal(s.cycle, 2);
  assert.deepEqual(s.dead, []);
  s = clueRound(s, ["soleil", "bassin", "serviette"]);
  for (const [v, t] of [["p0", "p1"], ["p1", "p2"], ["p2", "p0"]]) s = act(s, v, { type: "vote", target: t });
  assert.equal(s.dead.length, 1, "le sort désigne quelqu'un");
  assert.ok(s.winner);
  if (s.dead[0] === "p1") assert.equal(s.winner, "civils");
  else { assert.equal(s.winner, "intrus"); assert.deepEqual(G.winners(s), ["p1"]); }
});

test("Mister blanc éliminé devine le mot des civils", () => {
  let s = fixed(["civil", "blanc", "civil", "imposteur"], { blanc: true });
  assert.notEqual(s.order[0], "p1", "Mister blanc ne commence jamais");
  s = clueRound(s, ["sable", "eau", "vagues", "chlore"]);
  for (const [v, t] of [["p0", "p1"], ["p1", "p0"], ["p2", "p1"], ["p3", "p1"]]) s = act(s, v, { type: "vote", target: t });
  assert.equal(s.phase, "guess");
  assert.deepEqual(G.toAct(s), ["p1"]);
  assert.throws(() => act(s, "p0", { type: "guess", word: "plage" }), /agir/);
  const ok = act(s, "p1", { type: "guess", word: "PLAGE" });
  assert.equal(ok.winner, "blanc");
  assert.deepEqual(ok.result.teams[0], ["p1"]);
  const ko = act(s, "p1", { type: "guess", word: "piscine" });
  assert.equal(ko.winner, null);
  assert.equal(ko.phase, "clue", "raté : la partie continue contre l'imposteur");
});

test("les éliminés ne parlent plus, 3 messages par tour", () => {
  let s = fixed(["civil", "imposteur", "civil", "civil"]);
  for (let i = 0; i < 3; i++) s = act(s, "p2", { type: "say", text: "hmm" });
  assert.throws(() => act(s, "p2", { type: "say", text: "hmm" }), /assez/);
  s = clueRound(s, ["sable", "chlore", "vagues", "serviette"]);
  for (const [v, t] of [["p0", "p2"], ["p1", "p2"], ["p2", "p1"], ["p3", "p2"]]) s = act(s, v, { type: "vote", target: t });
  assert.deepEqual(s.dead, ["p2"]);
  assert.throws(() => act(s, "p2", { type: "say", text: "injuste" }), /éliminés/);
});

test("données : paires distinctes, associations valables", () => {
  assert.ok(PAIRS.length >= 150);
  const seen = new Set();
  for (const [a, b] of PAIRS) {
    assert.notEqual(norm(a), norm(b));
    for (const w of [a, b]) {
      assert.ok(!seen.has(w.toLowerCase()), "mot en double : " + w);
      seen.add(w.toLowerCase());
      assert.ok(ASSOC[w].length >= 4, w);
      assert.equal(new Set(ASSOC[w].map(norm)).size, ASSOC[w].length, "association en double : " + w);
      // au moins 3 indices permis pour ce mot
      const s = { clues: [], roles: { x: "civil" }, words: [w, w] };
      assert.ok(ASSOC[w].filter((c) => !G.clueError(s, "x", c)).length >= 4, w);
    }
  }
  assert.ok(!/undercover/i.test(JSON.stringify([G.meta, G.options, G.modes])));
});

test("options et modes bien formés", () => checkOptions(G));

test("parties complètes pour chaque mode, avec 3 et 8 joueurs", () => {
  const wins = {};
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) for (let seed = 1; seed <= 6; seed++) {
    const { st } = playout(G, n, seed * 17 + n, { settings: { ...m.set, level: 1 + (seed % 3) } });
    wins[st.winner] = (wins[st.winner] || 0) + 1;
    assert.ok(JSON.stringify(st).length < 30000);
    for (const c of st.clues) if (c.w) assert.ok(/^[\p{L}][\p{L}'’-]*$/u.test(c.w), c.w);
  }
  assert.ok(wins.civils > 0 && wins.intrus > 0, JSON.stringify(wins));
});

test("les délais seuls finissent la partie", () => {
  for (const n of [3, 8]) for (let seed = 1; seed <= 3; seed++) timeoutPlayout(G, n, seed);
  timeoutPlayout(G, 6, 4, { ...G.modes[3].set, turnTime: 10 });
});
