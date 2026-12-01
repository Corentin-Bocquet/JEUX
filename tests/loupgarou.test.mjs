import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/loupgarou.js";
import { start, apply } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";
import { checkOptions } from "./roles_common.mjs";

const mk = (n) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "Joueur" + i }));
let now = 1_000_000;
const act = (s, pid, a) => apply(G, s, pid, { ...a, seed: 7, now: (now += 1000) });
// partie de 5 avec rôles imposés : p0 loup, p1 voyante, p2 sorcière, p3 chasseur, p4 villageois
function fixed(roles = ["loup", "voyante", "sorciere", "chasseur", "villageois"], settings = {}) {
  let s = start(G, mk(roles.length), settings, 1, now);
  roles.forEach((r, i) => (s.roles["p" + i] = r));
  for (const id of s.ids) s = act(s, id, { type: "ready" });
  return s;
}

test("distribution des rôles selon le nombre et les options", () => {
  const count = (arr) => arr.reduce((o, r) => ((o[r] = (o[r] || 0) + 1), o), {});
  assert.deepEqual(count(G.dealRoles(5, {})), { loup: 1, voyante: 1, sorciere: 1, chasseur: 1, villageois: 1 });
  assert.deepEqual(count(G.dealRoles(7, {})), { loup: 2, voyante: 1, sorciere: 1, chasseur: 1, villageois: 2 });
  assert.deepEqual(count(G.dealRoles(5, { wolves: 2, cupidon: true })), { loup: 2, voyante: 1, sorciere: 1, cupidon: 1 });
  assert.deepEqual(count(G.dealRoles(8, { chasseur: false, cupidon: true })), { loup: 2, voyante: 1, sorciere: 1, cupidon: 1, villageois: 3 });
  assert.deepEqual(count(G.dealRoles(6, { wolves: "x", chasseur: "?" })), count(G.dealRoles(6, {})));
});

test("des robots complètent un village trop petit, seuls les vrais joueurs sont classés", () => {
  const { st } = playout(G, 3, 4);
  assert.equal(st.ids.length, 5);
  assert.equal(st.npc.length, 2);
  assert.equal(st.result.ranking.length, 3);
  assert.ok(G.toAct(st).every((id) => !st.npc.includes(id)));
});

test("nuit : seuls les loups votent, la voyante voit, la sorcière sauve", () => {
  let s = fixed();
  assert.equal(s.phase, "night");
  assert.deepEqual(G.toAct(s).sort(), ["p0", "p1"]);
  assert.throws(() => act(s, "p4", { type: "vote", target: "p1" }), /agir|loups/);
  assert.throws(() => act(s, "p0", { type: "vote", target: "p0" }), /impossible/);
  assert.throws(() => act(s, "p1", { type: "see", target: "p1" }), /vivant/);
  s = act(s, "p1", { type: "see", target: "p0" });
  assert.deepEqual(s.seen, [["p0", "loup"]]);
  s = act(s, "p0", { type: "vote", target: "p4" });
  assert.equal(s.phase, "witch");
  assert.equal(s.victim, "p4");
  assert.throws(() => act(s, "p2", { type: "witch", save: true, kill: "p4" }), /même/);
  assert.throws(() => act(s, "p2", { type: "witch", kill: "p2" }), /impossible/);
  s = act(s, "p2", { type: "witch", save: true, kill: "" });
  assert.equal(s.phase, "day");
  assert.deepEqual(s.dead, []);
  assert.equal(s.potions.life, false);
  assert.match(s.news.join(" "), /personne n'est mort/);
});

test("les morts se taisent, la meute parle en secret la nuit, 4 messages par phase", () => {
  let s = fixed();
  assert.throws(() => act(s, "p4", { type: "say", text: "coucou" }), /jour/);
  s = act(s, "p0", { type: "say", text: "on mange Joueur4 ?" });
  assert.equal(s.chat[s.chat.length - 1].k, "w");
  s = act(s, "p1", { type: "see", target: "p4" });
  s = act(s, "p0", { type: "vote", target: "p4" });
  s = act(s, "p2", { type: "witch", save: false, kill: "" });
  assert.deepEqual(s.dead, ["p4"]);
  assert.match(s.news.join(" "), /Joueur4.*Villageois/);
  assert.throws(() => act(s, "p4", { type: "say", text: "je suis mort" }), /morts/);
  for (let i = 0; i < 4; i++) s = act(s, "p1", { type: "say", text: "Je soupçonne Joueur0" });
  assert.equal(s.intent.p1, "p0");
  assert.throws(() => act(s, "p1", { type: "say", text: "encore" }), /assez/);
});

test("vote du village : pas contre soi, égalité = personne, élimination du loup = victoire", () => {
  let s = fixed();
  s = act(s, "p1", { type: "see", target: "p0" });
  s = act(s, "p0", { type: "vote", target: "p4" });
  s = act(s, "p2", { type: "witch", save: true, kill: "" });
  for (const id of G.alive(s)) s = act(s, id, { type: "ready" });
  assert.equal(s.phase, "vote");
  assert.throws(() => act(s, "p1", { type: "vote", target: "p1" }), /contre toi/);
  // égalité 2-2 (+ une abstention)
  const ballots = { p0: "p1", p1: "p0", p2: "p0", p3: "p1", p4: "" };
  for (const [v, t] of Object.entries(ballots)) s = act(s, v, { type: "vote", target: t });
  assert.deepEqual(s.dead, []);
  assert.equal(s.phase, "night");
  assert.equal(s.night, 2);
  s = act(s, "p1", { type: "see", target: "p3" });
  s = act(s, "p0", { type: "vote", target: "p3" });
  s = act(s, "p2", { type: "witch", save: false, kill: "" });
  // le chasseur meurt et tire
  assert.equal(s.phase, "hunter");
  assert.deepEqual(G.toAct(s), ["p3"]);
  assert.throws(() => act(s, "p3", { type: "shoot", target: "p3" }), /vivant/);
  s = act(s, "p3", { type: "shoot", target: "p0" });
  assert.ok(s.result, "le loup abattu : fin");
  assert.equal(s.winner, "village");
  assert.deepEqual(s.result.teams, [["p1", "p2", "p3", "p4"], ["p0"]]);
  assert.ok(s.result.ranking.find((r) => r.id === "p0").rank > 1);
  assert.throws(() => act(s, "p1", { type: "say", text: "gg" }), /terminée/);
});

test("les loups gagnent quand ils égalent le reste du village", () => {
  let s = fixed(["loup", "loup", "voyante", "villageois", "villageois"], { chasseur: false });
  assert.equal(s.phase, "night");
  s = act(s, "p2", { type: "see", target: "p0" });
  s = act(s, "p0", { type: "vote", target: "p3" });
  s = act(s, "p1", { type: "vote", target: "p3" });
  // pas de sorcière : 2 loups contre 2 villageois dès l'aube, les loups gagnent
  assert.equal(s.winner, "loups");
  assert.deepEqual(s.result.teams[0], ["p0", "p1"]);
});

test("Cupidon lie deux amoureux qui meurent ensemble", () => {
  let s = fixed(["loup", "voyante", "sorciere", "cupidon", "villageois"], { cupidon: true, chasseur: false });
  assert.equal(s.phase, "cupid");
  assert.deepEqual(G.toAct(s), ["p3"]);
  assert.throws(() => act(s, "p3", { type: "cupid", a: "p4", b: "p4" }), /différents/);
  s = act(s, "p3", { type: "cupid", a: "p4", b: "p2" });
  assert.equal(s.phase, "night");
  s = act(s, "p1", { type: "see", target: "p3" });
  s = act(s, "p0", { type: "vote", target: "p4" });
  s = act(s, "p2", { type: "witch", save: false, kill: "" });
  assert.deepEqual(s.dead.sort(), ["p2", "p4"]);
  assert.match(s.news.join(" "), /chagrin/);
});

test("rôles cachés à la mort en mode brouillard", () => {
  let s = fixed(["loup", "voyante", "sorciere", "villageois", "villageois"], { reveal: false, chasseur: false });
  s = act(s, "p1", { type: "see", target: "p0" });
  s = act(s, "p0", { type: "vote", target: "p3" });
  s = act(s, "p2", { type: "witch", save: false, kill: "" });
  assert.doesNotMatch(s.news.join(" "), /Villageois/);
});

test("le robot loup ne vise jamais un loup", () => {
  for (let seed = 1; seed <= 30; seed++) playout(G, 8, seed, {
    settings: { level: 3 },
    onStep: (st, pid, a) => { if (a.type === "vote" && st.roles[pid] === "loup" && st.phase !== "vote" && a.target) assert.notEqual(st.roles[a.target], "loup"); },
  });
});

test("options et modes bien formés", () => checkOptions(G));

test("parties complètes pour chaque mode, avec 5 et 8 joueurs", () => {
  const wins = {};
  for (const m of G.modes) for (const n of [G.meta.min, G.meta.max]) for (let seed = 1; seed <= 6; seed++) {
    const { st } = playout(G, n, seed * 13 + n, { settings: { ...m.set, level: 1 + (seed % 3) } });
    wins[st.winner] = (wins[st.winner] || 0) + 1;
    assert.ok(st.result.teams.length >= 1);
    assert.ok(JSON.stringify(st).length < 30000);
    const w = G.winners(st);
    for (const r of st.result.ranking) assert.equal(r.rank === 1, w.includes(r.id));
  }
  assert.ok(wins.village > 0 && wins.loups > 0, JSON.stringify(wins));
});

test("les délais seuls finissent la partie", () => {
  for (const n of [5, 8]) for (let seed = 1; seed <= 3; seed++) timeoutPlayout(G, n, seed);
  timeoutPlayout(G, 6, 2, { ...G.modes[1].set, turnTime: 10 });
});
