// Baby-foot au tour par tour : le joueur qui a la balle devant une de ses barres tire
// (angle + force), une simulation pure calcule la trajectoire, les barres adverses qui
// suivent la balle, les rebonds et les buts. La balle s'arrête devant une barre :
// son propriétaire tire au coup suivant.
import { fail, rankByScore, rng as mkRng } from "../engine.js";

export const meta = {
  id: "babyfoot", name: "Baby-foot", cat: "Adresse", min: 2, max: 2, turnTime: 25,
  color: "#EA580C", desc: "Tire, passe, fais trembler les filets !",
  rules: [
    "La balle est devant une de tes barres : tire-la vers l'arrière comme un lance-pierre, puis lâche.",
    "Plus tu tires loin, plus le tir est fort. Les barres adverses suivent la balle : vise en biais et joue avec les bords.",
    "Si la balle s'arrête devant une de tes barres, tu rejoues. Si un joueur adverse la bloque, c'est à lui.",
    "Attention au rebond : un tir trop fort peut revenir dans ton propre but !",
    "Après un but, l'équipe qui l'a encaissé remet la balle au milieu. Le premier au nombre de buts gagne.",
  ],
};

export const options = [
  { key: "goals", label: "Buts", icon: "⚽", values: [[3, "3", "Rapide"], [5, "5", "Standard"], [10, "10", "Longue"]], def: 5 },
  { key: "defense", label: "Défense", icon: "🧱", values: [["lente", "Lente", "Barres lentes"], ["normale", "Normale"], ["rapide", "Rapide", "Barres vives"]], def: "normale" },
  { key: "walls", label: "Bandes", icon: "🔁", values: [["normales", "Normales"], ["flipper", "Flipper", "Gros rebonds"]], def: "normales" },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "⚽", desc: "Premier à 5 buts, défense normale.", set: { goals: 5, defense: "normale", walls: "normales" } },
  { id: "eclair", name: "Éclair", emoji: "⚡", desc: "Premier à 3, défense lente : ça marque vite.", set: { goals: 3, defense: "lente", walls: "normales" } },
  { id: "muraille", name: "Muraille", emoji: "🧱", desc: "Barres très vives : il faut ruser avec les bandes.", set: { goals: 5, defense: "rapide", walls: "normales" } },
  { id: "flipper", name: "Flipper", emoji: "🎰", desc: "Bandes rebondissantes, la balle file partout.", set: { goals: 5, defense: "normale", walls: "flipper" } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ terrain (unités : largeur 0.68, longueur 1.2)
export const F = { w: 0.68, l: 1.2, goal: 0.1, br: 0.017, mh: 0.022 };
const KIND = {
  g: { n: 1, sp: 0, tr: 0.17, name: "gardien" },
  d: { n: 2, sp: 0.24, tr: 0.12, name: "défense" },
  m: { n: 5, sp: 0.12, tr: 0.06, name: "milieu" },
  a: { n: 3, sp: 0.2, tr: 0.1, name: "attaque" },
};
// de bas en haut : gardien A, défense A, attaque B, milieu A, milieu B, attaque A, défense B, gardien B
export const RODS = [["g", 0], ["d", 0], ["a", 1], ["m", 0], ["m", 1], ["a", 0], ["d", 1], ["g", 1]]
  .map(([k, side], i) => ({ i, k, side, y: Math.round(F.l * ((i + 0.5) / 8) * 1000) / 1000, ...KIND[k] }));
export const MID_ROD = [3, 4]; // milieu de chaque camp
export const DEF_SPEED = { lente: 0.42, normale: 0.68, rapide: 1.0 };
export const WALL = { normales: { e: 0.72, fr: 1 }, flipper: { e: 0.95, fr: 0.7 } };
export const dirOf = (side) => (side === 0 ? 1 : -1);
export const LIM = { a: 75, pMin: 0.5, pMax: 3.2 };

// positions des joueurs d'une barre selon son décalage
export function menX(rod, off) {
  const c = F.w / 2 + off;
  return Array.from({ length: rod.n }, (_, j) => c + (j - (rod.n - 1) / 2) * rod.sp);
}
// décalage qui place le joueur le plus proche sous la balle
export function alignOff(rod, x) {
  let best = 0, bd = 9;
  for (let j = 0; j < rod.n; j++) {
    const base = F.w / 2 + (j - (rod.n - 1) / 2) * rod.sp;
    const off = Math.max(-rod.tr, Math.min(rod.tr, x - base));
    const d = Math.abs(base + off - x);
    if (d < bd - 1e-9) { bd = d; best = off; }
  }
  return best;
}
const r3 = (v) => Math.round(v * 1000) / 1000;

export function clampShot(a) {
  const ang = Math.max(-LIM.a, Math.min(LIM.a, +a.a || 0));
  const p = Math.max(0, Math.min(1, a.p == null ? 0.5 : +a.p || 0));
  return { a: Math.round(ang * 10) / 10, p: Math.round(p * 1000) / 1000 };
}

// Simulation pure. ball : {x, y, rod}. Retourne { end: {...}, frames? }
// end.kind : "goal" (scorer = côté qui marque), "stop" (rod = barre qui récupère)
export function simulate(ball, shot, env = {}, record = false) {
  const t = clampShot(shot);
  const rodIdx = ball.rod;
  const side = RODS[rodIdx].side;
  const vR = env.vR || DEF_SPEED.normale;
  const wall = env.wall || WALL.normales;
  const v0 = LIM.pMin + (LIM.pMax - LIM.pMin) * t.p;
  const rad = (t.a * Math.PI) / 180;
  let x = ball.x, y = ball.y;
  let vx = v0 * Math.sin(rad), vy = dirOf(side) * v0 * Math.cos(rad);
  // barres : adverses alignées sur la balle, les miennes levées (la balle passe dessous)
  const off = RODS.map((r) => (r.side === side ? (r.i === rodIdx ? alignOff(r, x) : 0) : alignOff(r, x)));
  const dt = 1 / 240;
  const frames = [];
  const hits = [];
  let end = null, step = 0;
  const pushF = () => frames.push([r3(x), r3(y), ...off.map(r3)]);
  if (record) pushF();
  for (step = 0; step < 240 * 8 && !end; step++) {
    // barres adverses : suivent la balle (vitesse limitée, petite réaction)
    if (step > 14) for (const r of RODS) {
      if (r.side === side) continue;
      const tg = alignOff(r, x);
      const d = tg - off[r.i], mx = vR * dt;
      off[r.i] += Math.abs(d) <= mx ? d : Math.sign(d) * mx;
    }
    const px = x, py = y;
    x += vx * dt; y += vy * dt;
    // bandes latérales
    if (x < F.br) { x = 2 * F.br - x; vx = Math.abs(vx) * wall.e; }
    else if (x > F.w - F.br) { x = 2 * (F.w - F.br) - x; vx = -Math.abs(vx) * wall.e; }
    // fonds : but ou rebond
    if (y < F.br || y > F.l - F.br) {
      const top = y > F.l / 2;
      if (Math.abs(x - F.w / 2) < F.goal - F.br * 0.3) {
        end = { kind: "goal", scorer: top ? 0 : 1, x: r3(x), y: top ? F.l : 0 };
        y = top ? F.l + 0.03 : -0.03;
        break;
      }
      if (top) { y = 2 * (F.l - F.br) - y; vy = -Math.abs(vy) * wall.e * 0.85; }
      else { y = 2 * F.br - y; vy = Math.abs(vy) * wall.e * 0.85; }
    }
    // passage d'une barre adverse
    for (const r of RODS) {
      if (r.side === side) continue;
      if ((py - r.y) * (y - r.y) > 0 || py === r.y) continue;
      const k = (r.y - py) / (y - py);
      const xc = px + (x - px) * k;
      const mx = menX(r, off[r.i]);
      let hitM = -1;
      for (let j = 0; j < mx.length; j++) if (Math.abs(xc - mx[j]) < F.mh + F.br) { hitM = j; break; }
      if (hitM < 0) continue;
      const sp = Math.sqrt(vx * vx + vy * vy);
      const rel = (xc - mx[hitM]) / (F.mh + F.br);
      hits.push([r.i, r3(xc), sp > 1.15 ? 1 : 0]);
      if (sp <= 1.15) {
        // contrôle : le joueur adverse garde la balle
        end = { kind: "stop", rod: r.i, x: r3(Math.max(F.br, Math.min(F.w - F.br, xc))), ctrl: 1 };
        x = xc; y = r.y;
        break;
      }
      // rebond sur le pied du joueur
      const back = Math.sign(py - r.y) || 1;
      vy = back * Math.abs(vy) * 0.45;
      vx = vx * 0.55 + rel * sp * 0.55;
      x = xc; y = r.y + back * 0.002;
      break;
    }
    if (end) break;
    // frottement
    const sp = Math.sqrt(vx * vx + vy * vy);
    const ns = sp - (0.75 + 0.3 * sp) * wall.fr * dt;
    if (ns <= 0.05) {
      // arrêt : la barre la plus proche récupère
      let best = RODS[0], bd = 9;
      for (const r of RODS) { const d = Math.abs(r.y - y); if (d < bd) { bd = d; best = r; } }
      end = { kind: "stop", rod: best.i, x: r3(Math.max(F.br, Math.min(F.w - F.br, x))) };
      break;
    }
    vx *= ns / sp; vy *= ns / sp;
    if (record && step % 4 === 0) pushF();
  }
  if (!end) {
    let best = RODS[0], bd = 9;
    for (const r of RODS) { const d = Math.abs(r.y - y); if (d < bd) { bd = d; best = r; } }
    end = { kind: "stop", rod: best.i, x: r3(Math.max(F.br, Math.min(F.w - F.br, x))) };
  }
  if (end.kind === "stop") end.y = placeY(end.rod);
  if (record) { pushF(); return { end, frames, hits, shot: t }; }
  return { end, hits };
}
// la balle se pose juste devant la barre, côté attaque de son propriétaire
export const placeY = (rodI) => r3(RODS[rodI].y + dirOf(RODS[rodI].side) * 0.036);

// ------------------------------------------------ partie
export const envOf = (s) => ({ vR: DEF_SPEED[s.defense] || DEF_SPEED.normale, wall: WALL[s.walls] || WALL.normales });
const kickoff = (side, x = F.w / 2) => ({ x, y: placeY(MID_ROD[side]), rod: MID_ROD[side] });

export function setup(players, settings, rng) {
  const order = players.slice(0, 2).map((p) => p.id); // 2 joueurs (les suivants regardent)
  const goals = {};
  order.forEach((id) => (goals[id] = 0));
  const first = rng ? rng.int(2) : 0;
  return { order, goals, target: opt(settings, "goals"), defense: opt(settings, "defense"), walls: opt(settings, "walls"),
    ball: kickoff(first), shots: 0, last: null, done: false, level: settings.level || 2 };
}
export const ownerOf = (s) => s.order[RODS[s.ball.rod].side];
export const sideOf = (s, id) => s.order.indexOf(id);
export function toAct(s) { return s.done ? [] : [ownerOf(s)]; }

const MAX_SHOTS = 400;
export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  if (a.type !== "shot") fail("Action inconnue");
  if (ownerOf(s) !== pid) fail("Ce n'est pas ton tour");
  const shot = clampShot(a);
  const from = { ...s.ball };
  const { end, hits } = simulate(from, shot, envOf(s));
  s.shots++;
  const last = { by: pid, from, shot, end, hits: hits.length, seq: (s.last ? s.last.seq : 0) + 1 };
  if (end.kind === "goal") {
    const scorer = s.order[end.scorer];
    s.goals[scorer]++;
    last.scorer = scorer;
    last.own = scorer !== pid;
    // l'équipe qui encaisse remet au milieu
    s.ball = kickoff(1 - end.scorer);
    if (s.goals[scorer] >= s.target) s.done = true;
  } else {
    s.ball = { x: end.x, y: end.y, rod: end.rod };
    last.keep = RODS[end.rod].side === sideOf(s, pid);
  }
  s.last = last;
  if (s.shots >= MAX_SHOTS) s.done = true;
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.order.map((id) => ({ id, score: s.goals[id] }))) };
}

// ------------------------------------------------ robot : essaie des tirs et garde le meilleur
export function evalEnd(end, side) {
  if (end.kind === "goal") return end.scorer === side ? 1000 : -1000;
  const r = RODS[end.rod];
  // progression vers le but adverse (0 = mon but, 1 = but adverse)
  const prog = side === 0 ? end.y / F.l : 1 - end.y / F.l;
  if (r.side === side) return 60 + prog * 160;
  return -60 - (1 - prog) * 260;
}
export function bot(s, pid, rng) {
  const side = sideOf(s, pid);
  const lvl = s.level || 2;
  const tries = [8, 22, 48][lvl - 1] || 22;
  const env = envOf(s);
  let best = null, bv = -1e9;
  for (let k = 0; k < tries; k++) {
    const shot = { a: (rng.next() * 2 - 1) * 70, p: 0.15 + rng.next() * 0.85 };
    const v = evalEnd(simulate(s.ball, shot, env).end, side) + rng.next() * 5;
    if (v > bv) { bv = v; best = shot; }
  }
  const ea = [7, 3, 1][lvl - 1] || 3, ep = [0.08, 0.04, 0.012][lvl - 1] || 0.04;
  return { type: "shot", a: best.a + (rng.next() * 2 - 1) * ea, p: Math.max(0, Math.min(1, best.p + (rng.next() * 2 - 1) * ep)) };
}
export function auto(s, pid, r) {
  const rr = r || mkRng(s.shots + 1);
  return { type: "shot", a: (rr.next() * 2 - 1) * 55, p: 0.35 + rr.next() * 0.6 };
}
export function botDelay(s) {
  return 900 + ((s.shots * 37) % 5) * 120;
}
