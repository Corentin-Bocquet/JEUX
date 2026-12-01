import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/espion.js";
import { PLACES, QUESTIONS, BOT_QUESTIONS, VAGUE } from "../js/data/espion_lieux.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";
import { checkOptions } from "./roles_common.mjs";
import { norm } from "../js/games/lib/roles.js";

const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "Joueur" + i }));
let now = 1_000_000;
const act = (s, pid, a, at) => apply(G, s, pid, { ...a, seed: 5, now: at || (now += 1000) });
// p0 est l'espion, p1 interroge en premier, tout le monde prêt
function fixed(n = 4, settings = {}) {
  let s = start(G, mk(n), settings, 9, now);
  s.spies = ["p0"];
  s.asker = "p1";
  for (const id of s.ids) s = act(s, id, { type: "ready" });
  return s;
}
const other = (s) => s.list.find((i) => i !== s.place);

test("mise en place : espions, liste de lieux, rôles du lieu", () => {
  for (const [n, set, spies, size] of [[3, {}, 1, 40], [5, { espions: 2 }, 1, 40], [6, { espions: 2, lieux: 20 }, 2, 20], [8, { lieux: "x" }, 1, 40]]) {
    const s = start(G, mk(n), set, n, 0);
    assert.equal(s.spies.length, spies);
    assert.equal(s.list.length, size);
    assert.equal(new Set(s.list).size, size);
    assert.ok(s.list.includes(s.place));
    for (const id of s.ids) if (!G.isSpy(s, id)) assert.ok(PLACES[s.place].roles.includes(s.roles[id]));
    for (const id of s.spies) assert.equal(s.roles[id], undefined, "l'espion n'a pas de rôle du lieu");
  }
});

test("questions et réponses à tour de rôle", () => {
  let s = fixed();
  assert.equal(s.phase, "ask");
  assert.ok(s.endsAt > now);
  assert.deepEqual(G.toAct(s), ["p1"]);
  assert.throws(() => act(s, "p2", { type: "ask", target: "p3", text: "Salut ?" }), /agir/);
  assert.throws(() => act(s, "p1", { type: "ask", target: "p1", text: "Moi ?" }), /autre joueur/);
  assert.throws(() => act(s, "p1", { type: "ask", target: "p2", text: "  " }), /question/);
  s = act(s, "p1", { type: "ask", target: "p2", text: "Tu viens souvent ici ?" });
  assert.equal(s.phase, "answer");
  assert.deepEqual(G.toAct(s), ["p2"]);
  assert.throws(() => act(s, "p1", { type: "answer", text: "oui" }), /agir/);
  s = act(s, "p2", { type: "answer", text: "Tous les jours." });
  assert.equal(s.asker, "p2");
  assert.throws(() => act(s, "p2", { type: "ask", target: "p1", text: "Et toi ?" }), /vient de te questionner/);
  s = act(s, "p2", { type: "ask", target: "p3", text: "Et toi ?" });
  assert.equal(s.qn, 2);
});

test("seul l'espion devine le lieu : juste il gagne, faux il perd", () => {
  const s = fixed();
  assert.throws(() => act(s, "p1", { type: "guess", place: s.place }), /Seul l'espion/);
  assert.throws(() => act(s, "p0", { type: "guess", place: 999 }), /liste/);
  const win = act(s, "p0", { type: "guess", place: s.place });
  assert.equal(win.winner, "espion");
  assert.deepEqual(win.result.teams, [["p0"], ["p1", "p2", "p3"]]);
  const lose = act(s, "p0", { type: "guess", place: other(s) });
  assert.equal(lose.winner, "agents");
  assert.deepEqual(lose.result.teams[0], ["p1", "p2", "p3"]);
});

test("accusation : unanimité, une seule fois par joueur, innocent accusé = l'espion gagne", () => {
  let s = fixed();
  s = act(s, "p2", { type: "accuse", target: "p3" });
  assert.equal(s.phase, "accuse");
  assert.deepEqual(G.toAct(s).sort(), ["p0", "p1"], "l'accusé ne vote pas, l'accusateur a voté oui");
  assert.throws(() => act(s, "p3", { type: "vote", target: "oui" }), /agir/);
  s = act(s, "p0", { type: "vote", target: "non" });
  s = act(s, "p1", { type: "vote", target: "oui" });
  assert.equal(s.phase, "ask", "pas d'unanimité : on reprend");
  assert.equal(s.asker, "p1");
  assert.throws(() => act(s, "p2", { type: "accuse", target: "p0" }), /déjà accusé/);
  s = act(s, "p1", { type: "accuse", target: "p3" });
  s = act(s, "p0", { type: "vote", target: "oui" });
  s = act(s, "p2", { type: "vote", target: "oui" });
  assert.equal(s.winner, "espion");
});

test("espion démasqué : dernière chance de deviner, ou défaite en mode sans filet", () => {
  let s = fixed();
  s = act(s, "p1", { type: "accuse", target: "p0" });
  for (const id of ["p2", "p3"]) s = act(s, id, { type: "vote", target: "oui" });
  assert.equal(s.phase, "last");
  assert.deepEqual(G.toAct(s), ["p0"]);
  assert.throws(() => act(s, "p1", { type: "accuse", target: "p2" }), /agir/);
  assert.equal(act(s, "p0", { type: "guess", place: s.place }).winner, "espion");
  assert.equal(act(s, "p0", { type: "guess", place: other(s) }).winner, "agents");
  let t = fixed(4, { chance: false });
  t = act(t, "p1", { type: "accuse", target: "p0" });
  for (const id of ["p2", "p3"]) t = act(t, id, { type: "vote", target: "oui" });
  assert.equal(t.winner, "agents");
});

test("fin du temps : vote final, pas contre soi ; pas de majorité = l'espion s'en sort", () => {
  let s = fixed();
  assert.throws(() => act(s, "p3", { type: "timeup" }), /Pas encore/);
  s = act(s, "p3", { type: "timeup" }, s.endsAt + 1);
  assert.equal(s.phase, "final");
  assert.equal(G.toAct(s).length, 4);
  assert.throws(() => act(s, "p1", { type: "vote", target: "p1" }), /contre toi/);
  const tie = [["p0", "p1"], ["p1", "p0"], ["p2", "p1"], ["p3", "p0"]].reduce((st, [v, t]) => act(st, v, { type: "vote", target: t }), s);
  assert.equal(tie.winner, "espion");
  const caught = [["p0", "p1"], ["p1", "p0"], ["p2", "p0"], ["p3", "p0"]].reduce((st, [v, t]) => act(st, v, { type: "vote", target: t }), s);
  assert.equal(caught.phase, "last");
  assert.equal(act(caught, "p0", { type: "guess", place: other(caught) }).winner, "agents");
  // une réponse donnée après la fin du temps déclenche aussi le vote final
  let u = fixed();
  u = act(u, "p1", { type: "ask", target: "p2", text: "Ça va ?" });
  u = act(u, "p2", { type: "answer", text: "Oui." }, u.endsAt + 5);
  assert.equal(u.phase, "final");
});

test("deux espions : il faut les démasquer tous les deux", () => {
  let s = start(G, mk(6), { espions: 2, chance: false }, 4, now);
  s.spies = ["p0", "p5"]; s.asker = "p1";
  for (const id of s.ids) s = act(s, id, { type: "ready" });
  s = act(s, "p1", { type: "accuse", target: "p0" });
  for (const id of ["p2", "p3", "p4", "p5"]) s = act(s, id, { type: "vote", target: "oui" });
  assert.equal(s.winner, null);
  assert.deepEqual(s.out, ["p0"]);
  assert.throws(() => act(s, "p0", { type: "guess", place: s.place }), /Seul l.espion/);
  s = act(s, "p2", { type: "accuse", target: "p5" });
  for (const id of ["p1", "p3", "p4"]) s = act(s, id, { type: "vote", target: "oui" });
  assert.equal(s.winner, "agents");
  assert.deepEqual(s.result.teams[0], ["p1", "p2", "p3", "p4"]);
});

test("données : 40 lieux distincts, 7 rôles, réponses qui ne nomment pas le lieu", () => {
  assert.equal(PLACES.length, 40);
  assert.equal(new Set(PLACES.map((p) => norm(p.name))).size, 40);
  for (const p of PLACES) {
    assert.ok(p.emoji && p.name, p.name);
    assert.equal(p.roles.length, 7, p.name);
    assert.equal(new Set(p.roles).size, 7, p.name);
    assert.ok(p.answers.length >= 6, p.name);
    for (const a of p.answers) assert.ok(!(" " + norm(a) + " ").includes(" " + norm(p.name) + " "), `${p.name} : ${a}`);
  }
  for (const list of [QUESTIONS, BOT_QUESTIONS, VAGUE]) { assert.ok(list.length >= 10); assert.equal(new Set(list).size, list.length); }
  assert.ok(!/spyfall/i.test(JSON.stringify([G.meta, G.options, G.modes, PLACES])));
});

test("options et modes bien formés", () => checkOptions(G));

test("parties complètes pour chaque mode, avec 3 et 8 joueurs", () => {
  const wins = {};
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) for (let seed = 1; seed <= 6; seed++) {
    const { st } = playout(G, n, seed * 19 + n, { settings: { ...m.set, level: 1 + (seed % 3) } });
    wins[st.winner] = (wins[st.winner] || 0) + 1;
    assert.ok(JSON.stringify(st).length < 30000);
  }
  assert.ok(wins.agents > 0 && wins.espion > 0, JSON.stringify(wins));
});

test("les délais seuls finissent la partie (vote final compris)", () => {
  for (const n of [3, 8]) for (let seed = 1; seed <= 3; seed++) {
    const st = timeoutPlayout(G, n, seed);
    assert.ok(st.qn > 0);
  }
  timeoutPlayout(G, 6, 3, { ...G.modes[2].set, turnTime: 10 });
});
