// Billard américain (8-ball) à deux : physique déterministe partagée (lib/physique2d.js).
import { fail, rng as mkRng } from "../engine.js";
import { simulate as sim2d, clampShot, round5, durMs } from "./lib/physique2d.js";

export const meta = {
  id: "billard", name: "Billard", cat: "Adresse", min: 2, max: 2, turnTime: 60,
  color: "#166534", desc: "Billard américain à la 8 : empoche ta famille puis la noire.",
  rules: [
    "Vise en faisant glisser ton doigt sur la table, puis tire la queue vers le bas avec la jauge et relâche pour frapper.",
    "Après la casse, la première bille empochée te donne ta famille : les pleines (1 à 7) ou les rayées (9 à 15).",
    "Tu dois toucher une bille de ta famille en premier. Tant que tu empoches une de tes billes, tu rejoues.",
    "Faute (blanche empochée, aucune bille touchée, mauvaise bille touchée en premier, aucune bande après le contact) : ton adversaire a la bille en main et la pose où il veut.",
    "Quand ta famille est finie, empoche la 8 pour gagner. La 8 empochée trop tôt ou avec une faute : tu perds la manche.",
  ],
};

export const options = [
  { key: "aid", label: "Aide visée", icon: "🎯",
    values: [["longue", "Longue", "Trajectoires"], ["courte", "Courte", "Jusqu'au contact"], ["aucune", "Aucune", "Pour les pros"]], def: "longue" },
  { key: "racks", label: "Manches", icon: "🎱",
    values: [[1, "1", "Une manche"], [2, "2 gagnantes", "Au meilleur des 3"], [3, "3 gagnantes", "Au meilleur des 5"]], def: 1 },
  { key: "cloth", label: "Tapis", icon: "🟩",
    values: [["normal", "Normal"], ["rapide", "Rapide", "Ça roule loin"], ["lent", "Lent", "Ça freine vite"]], def: "normal" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎱", desc: "Une manche, aide complète.", set: { aid: "longue", racks: 1, cloth: "normal" } },
  { id: "match", name: "Match", emoji: "🏆", desc: "Au meilleur des 3 manches.", set: { aid: "longue", racks: 2, cloth: "normal" } },
  { id: "pro", name: "Pro", emoji: "🧠", desc: "Aide courte, tapis rapide, au meilleur des 3.", set: { aid: "courte", racks: 2, cloth: "rapide" } },
  { id: "expert", name: "Sans aide", emoji: "🕶️", desc: "Aucune ligne de visée : à l'instinct.", set: { aid: "aucune", racks: 1, cloth: "normal" } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ table (unités : largeur de la table = 1)
const W = 1, H = 1.9;
export const BALL_R = 0.03;
export const VMAX = 5.2;
export const HEAD = H * 0.75;          // ligne de tête : la blanche se pose derrière pour la casse
export const FOOT = [0.5, H * 0.27];   // point de la pointe du triangle
const CM = 0.098;                      // ouverture des poches de coin le long des bandes
const SM = 0.062;                      // demi ouverture des poches du milieu
export const POCKETS = [
  { x: -0.014, y: -0.014, r: 0.066 }, { x: W + 0.014, y: -0.014, r: 0.066 },
  { x: -0.04, y: H / 2, r: 0.06 }, { x: W + 0.04, y: H / 2, r: 0.06 },
  { x: -0.014, y: H + 0.014, r: 0.066 }, { x: W + 0.014, y: H + 0.014, r: 0.066 },
];
// points visés par les robots (entrée de chaque poche)
export const POCKET_AIM = [[0.02, 0.02], [W - 0.02, 0.02], [-0.012, H / 2], [W + 0.012, H / 2], [0.02, H - 0.02], [W - 0.02, H - 0.02]];
// mâchoires des poches (poteaux arrondis au bout des bandes)
export const JAWS = [
  [-0.014, CM + 0.004], [CM + 0.004, -0.014], [W + 0.014, CM + 0.004], [W - CM - 0.004, -0.014],
  [-0.014, H - CM - 0.004], [CM + 0.004, H + 0.014], [W + 0.014, H - CM - 0.004], [W - CM - 0.004, H + 0.014],
  [-0.013, H / 2 - SM - 0.006], [-0.013, H / 2 + SM + 0.006], [W + 0.013, H / 2 - SM - 0.006], [W + 0.013, H / 2 + SM + 0.006],
];
export const CORNER = CM, SIDE = SM;
const CLOTH = { normal: [0.26, 0.32], rapide: [0.17, 0.22], lent: [0.36, 0.5] };
export function worldOf(s) {
  return {
    w: W, h: H, e: 0.78, eb: 0.95, stop: 0.01, maxT: 16,
    gaps: [
      { side: "L", a: -1, b: CM }, { side: "L", a: H - CM, b: H + 1 }, { side: "L", a: H / 2 - SM, b: H / 2 + SM },
      { side: "R", a: -1, b: CM }, { side: "R", a: H - CM, b: H + 1 }, { side: "R", a: H / 2 - SM, b: H / 2 + SM },
      { side: "T", a: -1, b: CM }, { side: "T", a: W - CM, b: W + 1 },
      { side: "B", a: -1, b: CM }, { side: "B", a: W - CM, b: W + 1 },
    ],
    pockets: POCKETS,
    posts: [
      ...JAWS.map(([x, y]) => ({ x, y, r: 0.012 })),
    ],
    cloth: s && s.cloth,
  };
}
export const TABLE = { w: W, h: H };
const clothOf = (s) => CLOTH[(s && s.cloth) || "normal"] || CLOTH.normal;

export const isSolid = (n) => n >= 1 && n <= 7;
export const isStripe = (n) => n >= 9 && n <= 15;
export const groupOfBall = (n) => (isSolid(n) ? "pleines" : isStripe(n) ? "rayees" : null);
const GROUP_BALLS = { pleines: [1, 2, 3, 4, 5, 6, 7], rayees: [9, 10, 11, 12, 13, 14, 15] };

export function rack(r) {
  // triangle pointe vers le bas (vers le casseur), la 8 au centre, une pleine et une rayée dans les coins du fond
  const balls = Array.from({ length: 16 }, () => [0, 0, 1]);
  const others = r.shuffle([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]);
  const s = others.find(isSolid), t = others.find(isStripe);
  const rest = others.filter((n) => n !== s && n !== t);
  const corners = r.next() < 0.5 ? [s, t] : [t, s];
  const d = 2 * BALL_R + 0.0006;
  let k = 0;
  for (let row = 0; row < 5; row++) {
    for (let j = 0; j <= row; j++) {
      let num;
      if (row === 2 && j === 1) num = 8;
      else if (row === 4 && j === 0) num = corners[0];
      else if (row === 4 && j === 4) num = corners[1];
      else num = rest[k++];
      balls[num] = [round5(FOOT[0] + (j - row / 2) * d), round5(FOOT[1] - row * d * 0.8661), 0];
    }
  }
  balls[0] = [0.5, round5(H * 0.82), 0];
  return balls;
}

// ------------------------------------------------ partie
export function setup(players, settings, r) {
  // jeu à deux : d'éventuels joueurs en trop regardent (classés derniers)
  const order = players.slice(0, 2).map((p) => p.id), extra = players.slice(2).map((p) => p.id);
  const wins = {}, groups = {};
  order.forEach((id) => { wins[id] = 0; groups[id] = null; });
  return {
    order, extra, cur: 0, balls: rack(r), groups, wins, target: opt(settings, "racks"), rackNo: 1, breaker: 0,
    brk: true, inHand: true, kitchen: true, shots: 0, last: null, done: false,
    aid: opt(settings, "aid"), cloth: opt(settings, "cloth"), level: [1, 2, 3].includes(settings.level) ? settings.level : 2,
  };
}
export function toAct(s) { return s.done ? [] : [s.order[s.cur]]; }

export function remaining(s, group) {
  return GROUP_BALLS[group].filter((n) => !s.balls[n][2]).length;
}
// billes que pid a le droit de toucher en premier
export function legalTargets(s, pid) {
  const g = s.groups[pid];
  if (!g) return [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15].filter((n) => !s.balls[n][2]);
  const left = GROUP_BALLS[g].filter((n) => !s.balls[n][2]);
  return left.length ? left : [8];
}
export function bodiesOf(s, cue) {
  const [mu, damp] = clothOf(s);
  return s.balls.map((b, i) => ({ x: i === 0 && cue ? cue[0] : b[0], y: i === 0 && cue ? cue[1] : b[1], vx: 0, vy: 0, r: BALL_R, m: 1, mu, damp, out: i === 0 && cue ? 0 : b[2] }));
}
// place de la blanche valide ?
export function placeOk(s, x, y) {
  if (!(x >= BALL_R && x <= W - BALL_R && y >= BALL_R && y <= H - BALL_R)) return false;
  if (s.kitchen && y < HEAD) return false;
  for (let i = 1; i < 16; i++) {
    const b = s.balls[i];
    if (b[2]) continue;
    const dx = b[0] - x, dy = b[1] - y;
    if (dx * dx + dy * dy < (2 * BALL_R + 0.001) ** 2) return false;
  }
  return true;
}
export function simulateShot(s, shot, record = false) {
  const bodies = bodiesOf(s, shot.cue);
  bodies[0].vx = shot.vx; bodies[0].vy = shot.vy;
  return sim2d(worldOf(s), bodies, record);
}

function respot8(balls) {
  // remet la 8 sur le point du triangle (ou juste au-dessus si la place est prise)
  let y = FOOT[1];
  for (let k = 0; k < 40; k++, y -= 0.01) {
    const ok = balls.every((b, i) => i === 8 || b[2] || (b[0] - FOOT[0]) ** 2 + (b[1] - y) ** 2 >= (2 * BALL_R + 0.001) ** 2);
    if (ok) break;
  }
  balls[8] = [FOOT[0], round5(y), 0];
}

export function reduce(s, pid, a) {
  if (toAct(s)[0] !== pid) fail("Ce n'est pas ton tour");
  if (a.type !== "shot") fail("Action inconnue");
  const shot = clampShot(a.vx, a.vy, VMAX);
  if (shot.vx * shot.vx + shot.vy * shot.vy < 0.04 * 0.04) fail("Tire un peu plus fort");
  let cue = null;
  if (s.inHand) {
    const x = round5(+a.x), y = round5(+a.y);
    if (!placeOk(s, x, y)) fail(s.kitchen ? "Pose la blanche derrière la ligne, sur une place libre" : "Pose la blanche sur une place libre");
    cue = [x, y];
  }
  const before = s.balls.map((b) => b.slice());
  if (cue) before[0] = [cue[0], cue[1], 0];
  const legal = legalTargets(s, pid);
  const wasOpen = !s.groups[pid];
  const res = simulateShot(s, { ...shot, cue });
  const ev = res.ev;
  const potted = ev.pots.map((p) => p.i);
  const cueIn = potted.includes(0);
  const pot8 = potted.includes(8);
  const objPots = potted.filter((n) => n !== 0 && n !== 8);
  let foul = null;
  if (cueIn) foul = "La blanche est tombée";
  else if (ev.first < 0) foul = "Aucune bille touchée";
  else if (!legal.includes(ev.first)) foul = ev.first === 8 ? "Tu as touché la 8 en premier" : "Tu as touché une bille adverse en premier";
  else if (!s.brk && !potted.length && !ev.railAfter) foul = "Aucune bande après le contact";
  s.balls = res.bodies.map((b) => [b.x, b.y, b.out ? 1 : 0]);
  s.shots++;
  const opp = s.order[1 - s.cur];
  let assign = null, outcome = "pass", rackWinner = null;
  if (pot8) {
    if (s.brk) { respot8(s.balls); }
    else if (legal.includes(8) && !foul) rackWinner = pid;
    else rackWinner = opp;
  }
  if (!rackWinner) {
    if (!foul && s.brk) { if (objPots.length) outcome = "continue"; }
    else if (!foul && wasOpen && objPots.length) {
      const g = groupOfBall(objPots[0]);
      s.groups[pid] = g; s.groups[opp] = g === "pleines" ? "rayees" : "pleines";
      assign = g; outcome = "continue";
    } else if (!foul && !wasOpen && objPots.some((n) => groupOfBall(n) === s.groups[pid])) outcome = "continue";
  }
  s.last = { seq: (s.last ? s.last.seq : 0) + 1, by: pid, shot, before, potted, foul, assign, outcome, brk: s.brk,
    win: rackWinner, dur: durMs(res.steps) };
  s.brk = false; s.kitchen = false; s.inHand = false;
  if (rackWinner) {
    s.wins[rackWinner]++;
    s.last.rack = s.rackNo;
    if (s.wins[rackWinner] >= s.target) { s.done = true; s.winner = rackWinner; return s; }
    // manche suivante : on alterne le casseur
    s.rackNo++;
    s.breaker = 1 - s.breaker; s.cur = s.breaker;
    s.balls = rack(mkRng(a.seed || s.shots * 7919));
    s.order.forEach((id) => (s.groups[id] = null));
    s.brk = true; s.inHand = true; s.kitchen = true;
    return s;
  }
  if (foul) { s.cur = 1 - s.cur; s.inHand = true; s.balls[0][2] = 1; }
  else if (outcome !== "continue") s.cur = 1 - s.cur;
  // garde-fou : une partie sans fin s'arrête (le plus avancé gagne)
  if (s.shots >= 400) {
    const sc = (id) => (s.groups[id] ? 7 - remaining(s, s.groups[id]) : 0);
    const w = sc(s.order[0]) >= sc(s.order[1]) ? s.order[0] : s.order[1];
    s.wins[w] = s.target; s.done = true; s.winner = w;
  }
  return s;
}

export const ownPotted = (s, id) => (s.groups[id] ? 7 - remaining(s, s.groups[id]) : 0);

export function result(s) {
  if (!s.done) return null;
  const w = s.winner || s.order[0];
  const l = s.order.find((id) => id !== w);
  const sc = (id) => (s.target > 1 ? s.wins[id] : (id === w ? 1 : 0));
  return { ranking: [{ id: w, rank: 1, score: sc(w) }, { id: l, rank: 2, score: sc(l) }, ...(s.extra || []).map((id) => ({ id, rank: 3, score: 0 }))] };
}

// ------------------------------------------------ robot
function segClear(s, ax, ay, bx, by, skip, rad) {
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
  for (let i = 0; i < 16; i++) {
    if (skip.includes(i) || s.balls[i][2]) continue;
    const [x, y] = s.balls[i];
    let t = ((x - ax) * dx + (y - ay) * dy) / L2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const px = ax + dx * t - x, py = ay + dy * t - y;
    if (px * px + py * py < rad * rad) return false;
  }
  return true;
}
function evaluate(s, pid, res, legal) {
  const ev = res.ev;
  const potted = ev.pots.map((p) => p.i);
  const g = s.groups[pid];
  let v = 0;
  const foul = potted.includes(0) || ev.first < 0 || !legal.includes(ev.first) || (!s.brk && !potted.length && !ev.railAfter);
  if (potted.includes(8) && !s.brk) return legal.includes(8) && !foul ? 10000 : -10000;
  if (foul) v -= 300;
  for (const n of potted) {
    if (n === 0 || n === 8) continue;
    const gg = groupOfBall(n);
    if (!g || gg === g) v += 100; else v -= 25;
  }
  // position de la blanche : rester au milieu de la table plutôt que collée aux bandes
  const c = res.bodies[0];
  if (!c.out) v -= (Math.abs(c.x - 0.5) + Math.abs(c.y - H / 2) * 0.5) * 6;
  return v;
}
function rotate(vx, vy, a) {
  const c = Math.cos(a), sn = Math.sin(a);
  return [vx * c - vy * sn, vx * sn + vy * c];
}
export function bot(s, pid, r) {
  const lvl = s.level || 2;
  const legal = legalTargets(s, pid);
  const err = [0.05, 0.016, 0.005][lvl - 1] || 0.016;
  let best = null;
  const consider = (cue, vx, vy) => {
    const shot = { vx, vy, cue };
    const res = simulateShot(s, shot);
    const v = evaluate(s, pid, res, legal) + r.next() * 3;
    if (!best || v > best.v) best = { v, cue, vx, vy };
  };
  if (s.brk) {
    const cue = [round5(0.5 + (r.next() - 0.5) * 0.3), round5(H * 0.82)];
    const apex = s.balls.reduce((m, b, i) => (i && !b[2] && b[1] > m[1] ? b : m), [0.5, 0]);
    const dx = apex[0] - cue[0] + (r.next() - 0.5) * 0.02, dy = apex[1] - cue[1], d = Math.sqrt(dx * dx + dy * dy);
    const sp = VMAX * (0.82 + r.next() * 0.18);
    return { type: "shot", x: cue[0], y: cue[1], vx: dx / d * sp, vy: dy / d * sp };
  }
  // tirs candidats : bille légale vers une poche (méthode de la bille fantôme)
  const cands = [];
  for (const t of legal) {
    const [tx, ty] = s.balls[t];
    POCKET_AIM.forEach(([px, py]) => {
      let ux = px - tx, uy = py - ty;
      const ul = Math.sqrt(ux * ux + uy * uy); ux /= ul; uy /= ul;
      const gx = tx - ux * 2 * BALL_R, gy = ty - uy * 2 * BALL_R;
      const cues = [];
      if (s.inHand) {
        for (const back of [0.18, 0.32, 0.5]) {
          const cx = gx - ux * back, cy = gy - uy * back;
          if (placeOk(s, cx, cy)) { cues.push([round5(cx), round5(cy)]); break; }
        }
        if (!cues.length) return;
      } else cues.push(null);
      for (const cue of cues) {
        const cx = cue ? cue[0] : s.balls[0][0], cy = cue ? cue[1] : s.balls[0][1];
        let vx = gx - cx, vy = gy - cy;
        const vl = Math.sqrt(vx * vx + vy * vy);
        if (vl < 1e-6) continue;
        vx /= vl; vy /= vl;
        const cos = vx * ux + vy * uy;
        if (cos < 0.3) continue;
        if (!segClear(s, cx, cy, gx, gy, [0, t], 2 * BALL_R - 0.002)) continue;
        if (!segClear(s, tx, ty, px, py, [0, t], 2 * BALL_R - 0.004)) continue;
        cands.push({ cue, vx, vy, q: cos * 2 - (vl + ul) * 0.6, need: (vl + ul / (cos * cos)) });
      }
    });
  }
  cands.sort((a, b) => b.q - a.q);
  const nTry = [3, 6, 10][lvl - 1] || 6;
  for (const c of cands.slice(0, nTry)) {
    for (const k of [1.0, 1.6]) {
      const sp = Math.min(VMAX, 0.9 + c.need * 1.25 * k);
      consider(c.cue, c.vx * sp, c.vy * sp);
    }
  }
  if (!best || best.v < 50) {
    // pas de bonne poche : on vise une bille légale franchement, avec une bande
    let cue = null;
    if (s.inHand) {
      for (let k = 0; k < 30 && !cue; k++) {
        const x = 0.1 + r.next() * 0.8, y = 0.1 + r.next() * (H - 0.2);
        if (placeOk(s, x, y)) cue = [round5(x), round5(y)];
      }
      if (!cue) cue = [0.5, round5(H * 0.82)];
    }
    const cx = cue ? cue[0] : s.balls[0][0], cy = cue ? cue[1] : s.balls[0][1];
    const tries = [6, 10, 16][lvl - 1] || 10;
    for (let k = 0; k < tries; k++) {
      const t = r.pick(legal);
      const [tx, ty] = s.balls[t];
      const off = (r.next() - 0.5) * 2 * BALL_R * 1.6;
      let dx = tx - cx, dy = ty - cy;
      const dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx = dx / dl; dy = dy / dl;
      const ax = tx - dy * off - cx, ay = ty + dx * off - cy, al = Math.sqrt(ax * ax + ay * ay) || 1;
      const sp = 1.4 + r.next() * 2.6;
      consider(cue, ax / al * sp, ay / al * sp);
    }
  }
  const a = (r.next() + r.next() + r.next() - 1.5) * err * 1.4;
  const [vx, vy] = rotate(best.vx, best.vy, a);
  const pk = 1 + (r.next() - 0.5) * err * 4;
  const out = { type: "shot", vx: vx * pk, vy: vy * pk };
  if (s.inHand) { out.x = best.cue ? best.cue[0] : s.balls[0][0]; out.y = best.cue ? best.cue[1] : s.balls[0][1]; }
  return out;
}
export function auto(s, pid, r) { return bot({ ...s, level: 1 }, pid, r); }
export function botDelay(s, pid, r) {
  const d = s.last ? Math.min(9000, s.last.dur) : 0;
  return d + 900 + r.next() * 800;
}
