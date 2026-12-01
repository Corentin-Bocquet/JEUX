import test from "node:test";
import assert from "node:assert/strict";
import * as G from "../js/games/pingpong.js";
import { start, apply, rng as mkRng } from "../js/engine.js";
import { playout, timeoutPlayout } from "./harness.mjs";

const P = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const fresh = (set = {}) => { const s = start(G, P, set, 1, 0); return s; };
const srv = (s) => s.order[s.server];

test("service puis échange : timing parfait, raté, filet, dehors", () => {
  let s = fresh();
  const a = srv(s), b = s.order.find((x) => x !== a);
  assert.throws(() => apply(G, s, b, { type: "serve", dir: 1, t: 0 }), /tour/);
  assert.throws(() => apply(G, s, a, { type: "hit", dir: 1, t: 0 }), /servir/);
  s = apply(G, s, a, { type: "serve", dir: 0, t: 0 });
  assert.equal(s.phase, "rally"); assert.equal(s.ball.lane, 0);
  assert.equal(G.toAct(s)[0], b);
  // frappe parfaite : la balle repart plus vite
  const s1 = apply(G, s, b, { type: "hit", dir: 2, t: 0 });
  assert.equal(s1.last.kind, "hit"); assert.ok(s1.ball.s > s.ball.s);
  assert.equal(s1.pos[s.order.indexOf(b)], 0, "la raquette reste où elle a frappé");
  // trop tard : raté, point pour le serveur
  const w = G.windowOf(s, s.ball);
  const s2 = apply(G, s, b, { type: "hit", dir: 1, t: w + 5 });
  assert.equal(s2.last.kind, "miss"); assert.equal(s2.pts[a], 1); assert.equal(s2.phase, "serve");
  // timing juste dans la marge : filet
  const s3 = apply(G, s, b, { type: "hit", dir: 1, t: -Math.floor(w * 0.95) });
  assert.equal(s3.last.kind, "net"); assert.equal(s3.pts[a], 1);
  // timing moyen vers un coin : dehors ; au centre : ça passe
  const s4 = apply(G, s, b, { type: "hit", dir: 0, t: Math.floor(w * 0.8) });
  assert.equal(s4.last.kind, "out");
  const s5 = apply(G, s, b, { type: "hit", dir: 1, t: Math.floor(w * 0.8) });
  assert.equal(s5.last.kind, "hit");
  // valeurs farfelues : rattrapées
  const s6 = apply(G, s, b, { type: "hit", dir: 9, t: "n'importe" });
  assert.equal(s6.last.kind, "miss");
});

test("placement : la marge se réduit si la raquette doit se déplacer", () => {
  const s = fresh();
  const b = { to: 1, lane: 2, s: 2 };
  s.pos = [1, 0];
  const far = G.windowOf(s, b);
  s.pos = [1, 2];
  const near = G.windowOf(s, b);
  assert.ok(far < near);
  const s2 = fresh({ place: false });
  s2.pos = [1, 0];
  assert.equal(G.windowOf(s2, b), near);
  // plus la balle va vite, plus la marge est petite
  assert.ok(G.windowOf(s, { to: 1, lane: 2, s: 3 }) < near);
  assert.ok(G.travel(3) < G.travel(1));
});

test("score, alternance du service, 2 points d'écart", () => {
  let s = fresh({ points: 5 });
  const first = s.server;
  const winPoint = () => {
    const sv = srv(s);
    s = apply(G, s, sv, { type: "serve", dir: 1, t: 0 });
    s = apply(G, s, G.toAct(s)[0], { type: "hit", dir: 1, t: 3000 });
  };
  winPoint(); assert.equal(s.server, first);
  winPoint(); assert.equal(s.server, 1 - first, "le service change tous les 2 points");
  // égalité 4-4 : il faut 2 points d'écart, service alterné à chaque point
  const pointFor = (id) => {
    const sv = srv(s);
    s = apply(G, s, sv, { type: "serve", dir: 1, t: 0 });
    if (sv !== id) s = apply(G, s, id, { type: "hit", dir: 1, t: 0 });
    s = apply(G, s, G.toAct(s)[0], { type: "hit", dir: 1, t: 3000 });
  };
  s.pts = { a: 4, b: 4 }; s.server = s.first;
  const servers = [];
  servers.push(srv(s)); pointFor("a"); assert.ok(!s.result, "5-4");
  servers.push(srv(s)); pointFor("b"); assert.ok(!s.result, "5-5");
  servers.push(srv(s)); pointFor("a"); assert.ok(!s.result, "6-5");
  assert.notEqual(servers[0], servers[1]); assert.notEqual(servers[1], servers[2]);
  pointFor("a");
  assert.ok(s.result);
  assert.equal(s.result.ranking[0].id, "a");
  assert.equal(s.result.ranking[0].score, 7);
});

test("parties complètes avec robots (chaque mode et niveau)", () => {
  for (const m of G.modes) for (let lvl = 1; lvl <= 3; lvl++) {
    const { st } = playout(G, 2, 3 + lvl, { settings: { ...m.set, level: lvl } });
    const best = Math.max(...Object.values(st.pts));
    assert.ok(best >= m.set.points, m.id);
  }
  timeoutPlayout(G, 2, 3, { turnTime: 10, points: 5 });
});

test("un robot fort bat un robot faible", () => {
  // niveau 3 contre niveau 1 : on rejoue la logique à la main
  const players = [{ id: "fort" }, { id: "faible" }];
  let won = 0;
  for (let seed = 1; seed <= 6; seed++) {
    let s = start(G, players, { points: 11 }, seed, 0);
    const r = mkRng(seed * 99);
    let k = 0;
    while (!s.result && k++ < 5000) {
      const pid = G.toAct(s)[0];
      s.level = pid === "fort" ? 3 : 1;
      s = apply(G, s, pid, { ...G.bot(s, pid, r), seed: k });
    }
    if (s.result.ranking[0].id === "fort") won++;
  }
  assert.ok(won >= 5, "le robot fort gagne " + won + "/6");
});

test("options et modes bien formés", () => {
  const keys = G.options.map((o) => o.key);
  assert.ok(G.options.length >= 2 && G.options.length <= 5);
  for (const o of G.options) {
    assert.ok(o.label.length <= 12);
    assert.ok(o.values.some((v) => v[0] === o.def));
    for (const v of o.values) { assert.ok(v[1].length <= 12, v[1]); if (v[2]) assert.ok(v[2].length <= 18, v[2]); }
  }
  assert.ok(!keys.includes("level") && !keys.includes("turnTime") && !keys.includes("mode"));
  assert.ok(G.modes.length >= 3 && G.modes.length <= 4);
  assert.equal(G.modes[0].name, "Classique");
  assert.deepEqual(G.modes[0].set, Object.fromEntries(G.options.map((o) => [o.key, o.def])));
  assert.equal(new Set(G.modes.map((m) => JSON.stringify(m.set))).size, G.modes.length);
  const s = start(G, P, { points: 8, speed: "turbo", place: "peut-être" }, 1, 0);
  assert.equal(s.target, 11); assert.equal(s.speed, "normale"); assert.equal(s.place, true);
  assert.ok(G.travel(2, "lente") > G.travel(2, "rapide"));
});
