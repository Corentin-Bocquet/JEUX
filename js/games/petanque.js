import { fail, rankByScore, rng as mkRng } from "../engine.js";

export const meta = {
  id: "petanque", name: "Pétanque", cat: "Adresse", min: 2, max: 6, turnTime: 40,
  color: "#A16207", desc: "Pointe au plus près du cochonnet ou tire les boules adverses.",
  rules: [
    "Chaque mène commence par le lancer du cochonnet, entre 6 et 10 mètres du cercle.",
    "Touche le terrain là où ta boule doit tomber, puis maintiens le bouton Lancer et relâche quand la jauge est dans le vert.",
    "Pointer : la boule tombe puis roule encore un peu. Tirer : la boule tombe pile sur ta cible pour chasser une boule adverse.",
    "C'est toujours à l'équipe qui ne tient pas le point de jouer, jusqu'à ce qu'elle le reprenne ou n'ait plus de boules.",
    "Quand toutes les boules sont jouées, l'équipe la plus proche marque un point par boule mieux placée que la meilleure boule adverse.",
    "Si le cochonnet sort du terrain, la mène est finie : seule une équipe qui a encore des boules marque, une par boule restante.",
    "Équipes : 1 contre 1 (3 boules), 3 joueurs chacun pour soi, 2 contre 2 (3 boules), 3 contre 2 et 3 contre 3 (2 boules par joueur en triplette).",
    "La première équipe qui atteint le score choisi gagne.",
  ],
};

// ------------------------------------------------ réglages
export const options = [
  { key: "points", label: "Partie en", icon: "🏁", values: [[13, "13", "Officiel"], [11, "11", "Moyen"], [7, "7", "Rapide"]], def: 13 },
  { key: "terrain", label: "Terrain", icon: "🟫",
    values: [["terre", "Terre", "Roule bien"], ["gravier", "Gravier", "Cailloux, dévie"], ["sable", "Sable", "Freine vite"]], def: "terre" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎯", desc: "Partie en 13 sur terre battue.", set: { points: 13, terrain: "terre" } },
  { id: "rapide", name: "Apéro", emoji: "⚡", desc: "Partie rapide en 7 points.", set: { points: 7, terrain: "terre" } },
  { id: "place", name: "Place du village", emoji: "🌳", desc: "En 11 sur gravier : les cailloux dévient les boules.", set: { points: 11, terrain: "gravier" } },
  { id: "plage", name: "Plage", emoji: "🏖️", desc: "En 11 sur le sable : tout freine.", set: { points: 11, terrain: "sable" } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ terrain (mètres) : x de -2 à 2 ; y de 0 (fond derrière le cercle) à 15
export const T = { xmax: 2, ymax: 15, circle: [0, 1], RB: 0.11, RC: 0.045, zone: [6, 10], zoneX: 1.0 };
export const MU = { terre: 1.6, gravier: 2.1, sable: 3.4 };
export const TEAM_NAMES = ["Bleus", "Rouges", "Jaunes"];
const COS = 0.9968017063026194, SIN = 0.0799146939691727; // rotation de 0,08 radian (cailloux)

// équipes selon le nombre de joueurs
export function teamsFor(ids) {
  const n = ids.length;
  if (n === 3) return [[ids[0]], [ids[1]], [ids[2]]];
  if (n <= 2) return ids.map((id) => [id]);
  const a = [], b = [];
  ids.forEach((id, i) => (i % 2 ? b : a).push(id));
  return [a, b];
}
export const boulesPer = (team) => (team.length >= 3 ? 2 : 3);

export function clampLanding(x, y, kind) {
  x = Math.max(-T.xmax + 0.05, Math.min(T.xmax - 0.05, +x || 0));
  if (kind === "coch") { x = Math.max(-T.zoneX, Math.min(T.zoneX, x)); y = Math.max(T.zone[0], Math.min(T.zone[1] - 0.4, +y || 8)); }
  else y = Math.max(2, Math.min(T.ymax - 0.1, +y || 6));
  return [x, y];
}

// ------------------------------------------------ physique déterministe
// objs : [{ x, y, r, m, k }] (k : "c" cochonnet, sinon index de boule) ; thr : { x, y, kind: "coch" | "point" | "tir" }
// env : { mu, pebbles }. Retourne { objs (positions finales, out), fly, frames?, events? }
export function simulate(objs0, thr, env, record = false) {
  const [lx, ly] = clampLanding(thr.x, thr.y, thr.kind === "coch" ? "coch" : "b");
  const [ox, oy] = T.circle;
  const dx0 = lx - ox, dy0 = ly - oy, d = Math.sqrt(dx0 * dx0 + dy0 * dy0) || 1;
  const ux = dx0 / d, uy = dy0 / d;
  const mu = env.mu || MU.terre;
  let v0;
  if (thr.kind === "coch") v0 = Math.sqrt(2 * mu * 0.3);
  else if (thr.kind === "tir") v0 = 4.2;
  else v0 = Math.sqrt(2 * MU.terre * (0.12 * d + 0.35));
  const objs = objs0.map((o) => ({ ...o, vx: 0, vy: 0, out: !!o.out, pb: [] }));
  const isC = thr.kind === "coch";
  const me = { x: lx, y: ly, r: isC ? T.RC : T.RB, m: isC ? 0.35 : 1, k: "t", vx: ux * v0, vy: uy * v0, out: false, pb: [] };
  // si la boule tombe sur une autre, elle la percute par l'arrière (carreau)
  for (let k = 0; k < 60 && objs.some((o) => !o.out && (o.x - me.x) ** 2 + (o.y - me.y) ** 2 < (o.r + me.r) ** 2); k++) { me.x -= ux * 0.01; me.y -= uy * 0.01; }
  objs.push(me);
  const flyT = thr.kind === "tir" ? 0.7 : isC ? 0.9 : 1.15;
  const frames = [], events = [];
  if (record) {
    // vol (aucune collision en l'air)
    const N = Math.round(flyT * 60);
    const apex = thr.kind === "tir" ? 1.3 : isC ? 1.6 : 2.4;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      frames.push({ f: [ox + dx0 * t, oy + dy0 * t, 4 * apex * t * (1 - t)] });
    }
  }
  const dt = 1 / 240;
  const pebbles = env.pebbles || [];
  for (let step = 0; step < 240 * 12; step++) {
    let moving = false;
    for (const o of objs) {
      if (o.out) continue;
      const sp = Math.sqrt(o.vx * o.vx + o.vy * o.vy);
      if (sp <= 0) continue;
      const dec = (o.k === "c" || (o.k === "t" && isC) ? mu * 1.15 : mu) + sp * 0.12;
      const ns = Math.max(0, sp - dec * dt);
      if (ns < 0.015) { o.vx = 0; o.vy = 0; continue; }
      o.vx *= ns / sp; o.vy *= ns / sp;
      o.x += o.vx * dt; o.y += o.vy * dt;
      moving = true;
      // cailloux : petite déviation au passage
      for (let i = 0; i < pebbles.length; i++) {
        const p = pebbles[i];
        const ddx = o.x - p[0], ddy = o.y - p[1];
        if (ddx * ddx + ddy * ddy < 0.05 * 0.05 && !o.pb.includes(i)) {
          o.pb.push(i);
          const side = (o.vx * ddy - o.vy * ddx) > 0 ? 1 : -1;
          const vx = o.vx * COS - side * o.vy * SIN, vy = side * o.vx * SIN + o.vy * COS;
          o.vx = vx * 0.93; o.vy = vy * 0.93;
        }
      }
      if (o.x < -T.xmax || o.x > T.xmax || o.y > T.ymax || o.y < 0) {
        o.out = true; o.vx = 0; o.vy = 0;
        if (record) events.push([frames.length, "out", o.k]);
      }
    }
    // chocs
    for (let a = 0; a < objs.length; a++) for (let b = a + 1; b < objs.length; b++) {
      const p = objs[a], q = objs[b];
      if (p.out || q.out) continue;
      const ddx = q.x - p.x, ddy = q.y - p.y, d2 = ddx * ddx + ddy * ddy, R = p.r + q.r;
      if (d2 >= R * R) continue;
      const dd = Math.sqrt(d2) || 1e-6, nx = ddx / dd, ny = ddy / dd;
      const rel = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny;
      if (rel > 0) {
        const j = (1.85 * rel) / (1 / p.m + 1 / q.m);
        p.vx -= (j / p.m) * nx; p.vy -= (j / p.m) * ny;
        q.vx += (j / q.m) * nx; q.vy += (j / q.m) * ny;
        if (record && rel > 0.08) events.push([frames.length, "hit", Math.round(rel * 100) / 100]);
      }
      const push = R - dd, tm = p.m + q.m;
      p.x -= nx * push * (q.m / tm); p.y -= ny * push * (q.m / tm);
      q.x += nx * push * (p.m / tm); q.y += ny * push * (p.m / tm);
    }
    if (record && step % 4 === 0) frames.push({ o: objs.map((o) => [Math.round(o.x * 1000) / 1000, Math.round(o.y * 1000) / 1000, o.out ? 1 : 0]) });
    if (!moving && step > 0) break;
  }
  const out = objs.map((o) => ({ x: Math.round(o.x * 10000) / 10000, y: Math.round(o.y * 10000) / 10000, out: o.out }));
  return record ? { objs: out, frames, events, flyN: Math.round(flyT * 60) + 1 } : { objs: out };
}

// ------------------------------------------------ partie
function pebblesFor(seed) {
  const r = mkRng(seed);
  const out = [];
  for (let i = 0; i < 70; i++) out.push([Math.round((r.next() * 2.8 - 1.4) * 1000) / 1000, Math.round((3 + r.next() * 9.5) * 1000) / 1000]);
  return out;
}
export function setup(players, settings, rng) {
  const ids = players.map((p) => p.id);
  const teams = teamsFor(ids);
  const tOf = {};
  teams.forEach((tm, i) => tm.forEach((id) => (tOf[id] = i)));
  const terrain = opt(settings, "terrain");
  const s = { order: ids, teams, tOf, target: opt(settings, "points"), terrain, sc: teams.map(() => 0),
    mene: 0, starter: rng ? rng.int(teams.length) : 0, left: {}, boules: [], coch: null, phase: "coch",
    pebbles: [], history: [], last: null, done: false, level: settings.level || 2 };
  newMene(s, rng ? rng.int(2 ** 31) : 7);
  return s;
}
function newMene(s, seed) {
  s.mene++;
  s.teams.forEach((tm) => tm.forEach((id) => (s.left[id] = boulesPer(tm))));
  s.boules = []; s.coch = null; s.phase = "coch";
  s.pebbles = s.terrain === "gravier" ? pebblesFor(seed) : [];
}
export const envOf = (s) => ({ mu: MU[s.terrain] || MU.terre, pebbles: s.pebbles });
const dist = (b, c) => Math.sqrt((b.x - c.x) ** 2 + (b.y - c.y) ** 2);
export const teamLeft = (s, t) => s.teams[t].reduce((a, id) => a + s.left[id], 0);

// équipe qui tient le point (null si aucune boule en jeu ou pas de cochonnet)
export function holder(s) {
  if (!s.coch || !s.boules.length) return null;
  let best = null, bd = Infinity;
  for (const b of s.boules) { const d = dist(b, s.coch); if (d < bd) { bd = d; best = b.t; } }
  return best;
}
export function bestOf(s, t) {
  let bd = Infinity;
  if (s.coch) for (const b of s.boules) if (b.t === t) bd = Math.min(bd, dist(b, s.coch));
  return bd;
}
// joueur qui doit lancer
export function thrower(s) {
  if (s.done) return null;
  const rot = (tm) => tm.map((_, i) => tm[(i + s.mene) % tm.length]);
  const pickIn = (t) => rot(s.teams[t]).reduce((a, id) => (a == null || s.left[id] > s.left[a] ? id : a), null);
  if (s.phase === "coch") return pickIn(s.starter);
  const thrown = s.teams.reduce((a, tm) => a + tm.reduce((b, id) => b + boulesPer(tm) - s.left[id], 0), 0);
  if (thrown === 0) return pickIn(s.starter);
  const hd = holder(s);
  const n = s.teams.length;
  let cand = [];
  for (let k = 0; k < n; k++) { const t = (s.starter + k) % n; if (t !== hd && teamLeft(s, t) > 0) cand.push(t); }
  if (!cand.length) { if (hd != null && teamLeft(s, hd) > 0) return pickIn(hd); return null; }
  // la plus mal placée joue (sans boule en jeu = la plus mal placée)
  cand.sort((a, b) => bestOf(s, b) - bestOf(s, a) || teamLeft(s, b) - teamLeft(s, a));
  return pickIn(cand[0]);
}
export function toAct(s) { const p = thrower(s); return p ? [p] : []; }

// points de la mène si elle s'arrêtait maintenant
export function menePoints(s) {
  if (!s.coch) {
    const withB = s.teams.map((_, t) => teamLeft(s, t)).map((n, t) => [t, n]).filter(([, n]) => n > 0);
    return withB.length === 1 ? { team: withB[0][0], pts: withB[0][1], coch: false } : { team: null, pts: 0, coch: false };
  }
  const hd = holder(s);
  if (hd == null) return { team: null, pts: 0, coch: true };
  let other = Infinity;
  s.teams.forEach((_, t) => { if (t !== hd) other = Math.min(other, bestOf(s, t)); });
  const pts = s.boules.filter((b) => b.t === hd && dist(b, s.coch) < other).length;
  return { team: hd, pts, coch: true };
}

export function reduce(s, pid, a) {
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  const env = envOf(s);
  if (s.phase === "coch") {
    if (a.type !== "coch") fail("Lance d'abord le cochonnet");
    const [x, y] = clampLanding(a.x, a.y, "coch");
    const r = simulate([], { x, y, kind: "coch" }, env);
    const c = r.objs[0];
    s.coch = { x: c.x, y: Math.max(T.zone[0], Math.min(T.zone[1], c.y)) };
    s.phase = "jeu";
    s.last = { id: pid, kind: "coch", thr: { x, y, kind: "coch" }, before: [], env, seq: (s.last ? s.last.seq : 0) + 1, mene: s.mene };
    return s;
  }
  if (a.type !== "boule") fail("Action inconnue");
  if (s.left[pid] <= 0) fail("Tu n'as plus de boule");
  const kind = a.tir ? "tir" : "point";
  const [x, y] = clampLanding(a.x, a.y, "b");
  const before = [{ x: s.coch.x, y: s.coch.y, r: T.RC, m: 0.35, k: "c" }].concat(s.boules.map((b, i) => ({ x: b.x, y: b.y, r: T.RB, m: 1, k: i, t: b.t })));
  const r = simulate(before, { x, y, kind }, env);
  const t = s.tOf[pid];
  const nb = [];
  r.objs.forEach((o, i) => {
    if (i === 0) { s.coch = o.out ? null : { x: o.x, y: o.y }; return; }
    if (o.out) return;
    const src = i < before.length ? s.boules[i - 1] : { t, p: pid };
    nb.push({ x: o.x, y: o.y, t: src.t, p: src.p });
  });
  s.boules = nb;
  s.left[pid]--;
  s.last = { id: pid, kind, thr: { x, y, kind }, before: before.map((o) => ({ x: o.x, y: o.y, k: o.k, t: o.t })), t, env,
    seq: (s.last ? s.last.seq : 0) + 1, mene: s.mene, end: null };
  const allThrown = s.order.every((id) => s.left[id] === 0);
  if (!s.coch || allThrown) {
    const mp = menePoints(s);
    s.last.end = { team: mp.team, pts: mp.pts, coch: mp.coch, boules: s.boules.slice(), cochPos: s.coch };
    if (mp.team != null) s.sc[mp.team] += mp.pts;
    s.history.push([mp.team == null ? -1 : mp.team, mp.pts]);
    if (s.sc.some((v) => v >= s.target) || s.mene >= 30) { s.done = true; return s; }
    if (mp.team != null) s.starter = mp.team;
    newMene(s, a.seed || s.mene * 7919);
  }
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.order.map((id) => ({ id, score: s.sc[s.tOf[id]] }))), teams: s.teams.map((tm) => tm.slice()) };
}

// ------------------------------------------------ robots
function gauss(r) { let u = 0; while (u === 0) u = r.next(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r.next()); }
function evaluate(s, t, r) {
  // r.objs : [cochonnet, boules..., lancée] ; note du point de vue de l'équipe t
  const c = r.objs[0];
  const teamsOf = [null].concat(s.boules.map((b) => b.t), [t]);
  if (c.out) {
    const mine = teamLeft(s, t) - 1, others = s.teams.some((_, k) => k !== t && teamLeft(s, k) > 0);
    return mine > 0 && !others ? 50 + mine : -50;
  }
  let my = Infinity, their = Infinity;
  r.objs.forEach((o, i) => {
    if (!i || o.out) return;
    const d = Math.sqrt((o.x - c.x) ** 2 + (o.y - c.y) ** 2);
    if (teamsOf[i] === t) my = Math.min(my, d); else their = Math.min(their, d);
  });
  if (my < their) {
    const n = r.objs.filter((o, i) => i && !o.out && teamsOf[i] === t && Math.sqrt((o.x - c.x) ** 2 + (o.y - c.y) ** 2) < their).length;
    return 10 + n * 3 - my;
  }
  return -(my - their) - (my === Infinity ? 5 : 0);
}
export function bot(s, pid, rng) {
  const lvl = s.level || 2;
  const env = envOf(s);
  if (s.phase === "coch") return { type: "coch", x: Math.round((rng.next() - 0.5) * 1.0 * 1000) / 1000, y: Math.round((6.6 + rng.next() * 2.8) * 1000) / 1000 };
  const t = s.tOf[pid];
  const before = [{ x: s.coch.x, y: s.coch.y, r: T.RC, m: 0.35, k: "c" }].concat(s.boules.map((b, i) => ({ x: b.x, y: b.y, r: T.RB, m: 1, k: i })));
  const tries = [6, 14, 30][lvl - 1] || 14;
  const [ox, oy] = T.circle;
  const c = s.coch;
  const d = Math.sqrt((c.x - ox) ** 2 + (c.y - oy) ** 2), ux = (c.x - ox) / d, uy = (c.y - oy) / d;
  const roll = (0.12 * d + 0.35) * (MU.terre / env.mu);
  const cands = [];
  for (let k = 0; k < tries; k++) {
    const along = roll * (0.75 + rng.next() * 0.45), lat = (rng.next() - 0.5) * 0.25;
    cands.push({ x: c.x - ux * along + uy * lat, y: c.y - uy * along - ux * lat, tir: false });
  }
  // tir sur la boule adverse qui tient le point
  const hd = holder(s);
  if (lvl >= 2 && hd != null && hd !== t) {
    const targets = s.boules.filter((b) => b.t !== t).sort((a, b) => dist(a, c) - dist(b, c)).slice(0, 2);
    for (const b of targets) for (let k = 0; k < Math.ceil(tries / 3); k++) cands.push({ x: b.x + (rng.next() - 0.5) * 0.08, y: b.y - 0.02 + (rng.next() - 0.5) * 0.08, tir: true });
  }
  // chaque idée est essayée avec la maladresse du robot (moyenne de quelques essais)
  const sig = (tir) => (tir ? [0.3, 0.13, 0.06][lvl - 1] : [0.38, 0.2, 0.09][lvl - 1]);
  const reps = lvl >= 3 ? 4 : 3;
  let best = cands[0], bv = -Infinity;
  for (const cd of cands) {
    let v = 0;
    const n = cd.tir ? reps + 2 : reps;
    for (let k = 0; k < n; k++) {
      const sg = k ? sig(cd.tir) : 0;
      const r = simulate(before, { x: cd.x + gauss(rng) * sg * 0.5, y: cd.y + gauss(rng) * sg, kind: cd.tir ? "tir" : "point" }, env);
      v += Math.max(-60, evaluate(s, t, r));
    }
    v = v / n - (cd.tir ? [6, 2.5, 1][lvl - 1] : 0);
    if (v > bv) { bv = v; best = cd; }
  }
  const sg = sig(best.tir);
  return { type: "boule", x: Math.round((best.x + gauss(rng) * sg * 0.5) * 1000) / 1000, y: Math.round((best.y + gauss(rng) * sg) * 1000) / 1000, tir: best.tir };
}
// temps écoulé : boule pointée vers le cochonnet (ou cochonnet au milieu)
export function auto(s) {
  if (s.phase === "coch") return { type: "coch", x: 0, y: 8 };
  return { type: "boule", x: s.coch.x, y: s.coch.y - 1.3, tir: false };
}
export function botDelay(s) {
  const L = s.last;
  if (!L) return 1000;
  return 1700 + (L.kind === "coch" ? 0 : 1300) + (L.end ? 2600 : 0);
}
