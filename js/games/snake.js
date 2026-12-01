// Snake : course de serpents. Les mêmes pommes pour tous (même graine) ; chacun joue dans sa vue,
// la logique ne reçoit que les scores et vérifie qu'ils sont plausibles.
// Le moteur du serpent est ici aussi, pur et testable sous Node.
import { rng as mkRng } from "../engine.js";
import { opt as optOf, raceSetup, raceReduce, toAct as raceToAct, result as raceResult, raceBot, raceAuto, raceDelay } from "./lib/blocs_arcade.js";

export const meta = {
  id: "snake", name: "Snake", cat: "Arcade", min: 1, max: 8, turnTime: 0, race: true,
  color: "#16A34A", desc: "Mange un max de pommes avant la fin du chrono, sans te mordre la queue.",
  rules: ["Tout le monde a le même terrain et les mêmes pommes, et joue en même temps de son côté.",
    "Glisse le doigt (ou utilise les flèches, ou les gros boutons) pour tourner. Le serpent avance tout seul.",
    "Chaque pomme te fait grandir et vaut 1 point. Le serpent accélère à chaque pomme.",
    "Tu perds si tu te mords la queue ou, avec l'option murs, si tu touches un bord. Avec le passage, tu ressors de l'autre côté.",
    "S'il te reste des vies, tu repars au centre en gardant tes pommes.",
    "Le plus de pommes à la fin du chrono gagne. Tu vois les scores des autres en direct."],
};

export const options = [
  { key: "dur", label: "Durée", icon: "⏱️", values: [[60, "1 min", "Sprint"], [120, "2 min", "Standard"], [180, "3 min", "Marathon"]], def: 120 },
  { key: "edge", label: "Bords", icon: "🧱", values: [["wall", "Murs", "On s'y cogne"], ["wrap", "Passage", "On ressort en face"]], def: "wall" },
  { key: "speed", label: "Vitesse", icon: "⚡", values: [[1, "Lente", "Pour débuter"], [2, "Normale"], [3, "Rapide", "Nerfs d'acier"]], def: 2 },
  { key: "lives", label: "Vies", icon: "❤️", values: [[1, "1", "Mort subite"], [3, "3", "On repart"]], def: 3 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🐍", desc: "2 minutes, murs, vitesse normale, 3 vies.", set: { dur: 120, edge: "wall", speed: 2, lives: 3 } },
  { id: "sprint", name: "Sprint", emoji: "⚡", desc: "1 minute, rapide, on traverse les bords.", set: { dur: 60, edge: "wrap", speed: 3, lives: 3 } },
  { id: "survie", name: "Survie", emoji: "💀", desc: "Une seule vie, murs, rapide : pas d'erreur.", set: { dur: 120, edge: "wall", speed: 3, lives: 1 } },
  { id: "balade", name: "Balade", emoji: "🌿", desc: "3 minutes tranquilles, on traverse les bords.", set: { dur: 180, edge: "wrap", speed: 1, lives: 3 } },
];
export const opt = (settings, key) => optOf(options, settings, key);

// ------------------------------------------------ le serpent
export const COLS = 15, ROWS = 17;
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const OPP = { up: "down", down: "up", left: "right", right: "left" };
export const SPEED0 = { 1: 5.5, 2: 7.5, 3: 10 }, SPEEDMAX = { 1: 12, 2: 15, 3: 19 }, SPEEDUP = 0.28;
export const RESPAWN_MS = 1200;

// position de la k-ième pomme : la même pour tous tant que la case est libre
export function applePos(seed, k, free) {
  const r = mkRng(((seed ^ 0x27d4eb2f) + Math.imul(k + 1, 0x9e3779b1)) >>> 0);
  for (let i = 0; i < 300; i++) {
    const c = r.int(COLS * ROWS);
    if (free(c % COLS, Math.floor(c / COLS))) return [c % COLS, Math.floor(c / COLS)];
  }
  for (let c = 0; c < COLS * ROWS; c++) if (free(c % COLS, Math.floor(c / COLS))) return [c % COLS, Math.floor(c / COLS)];
  return null;
}

function spawnBody() {
  const x = Math.floor(COLS / 2), y = Math.floor(ROWS / 2) + 2;
  return [[x, y], [x, y + 1], [x, y + 2]];
}
export function newSnake(seed, { wrap = false, speed = 2, lives = 3 } = {}) {
  const g = { seed, wrap, lvl: speed, speed: SPEED0[speed], lives, body: spawnBody(), dir: "up", queue: [],
    grow: 0, apples: 0, apple: null, acc: 0, wait: 0, over: false, ev: [] };
  placeApple(g);
  return g;
}
const occupied = (g, x, y) => g.body.some(([bx, by]) => bx === x && by === y);
function placeApple(g) {
  g.apple = applePos(g.seed, g.apples, (x, y) => !occupied(g, x, y));
  if (!g.apple) { g.over = true; g.ev.push({ t: "over" }); }
}
export const stepMs = (g) => 1000 / g.speed;

// demande de virage (2 en attente au plus, demi-tour interdit)
export function turn(g, d) {
  if (g.over || !DIRS[d]) return false;
  const last = g.queue.length ? g.queue[g.queue.length - 1] : g.dir;
  if (d === last || d === OPP[last] || g.queue.length >= 2) return false;
  g.queue.push(d);
  return true;
}

function die(g) {
  g.lives--;
  g.ev.push({ t: "die", lives: Math.max(0, g.lives), at: g.body[0] });
  if (g.lives <= 0) { g.lives = 0; g.over = true; g.ev.push({ t: "over" }); return; }
  g.body = spawnBody(); g.prev = null; g.dir = "up"; g.queue = []; g.grow = 0; g.wait = RESPAWN_MS; g.acc = 0;
  if (occupied(g, g.apple[0], g.apple[1])) placeApple(g);
}

export function step(g) {
  if (g.over) return;
  if (g.queue.length) g.dir = g.queue.shift();
  g.prev = g.body.map((c) => c.slice()); // pour l'animation fluide entre deux cases
  const [dx, dy] = DIRS[g.dir];
  let nx = g.body[0][0] + dx, ny = g.body[0][1] + dy;
  if (g.wrap) { nx = (nx + COLS) % COLS; ny = (ny + ROWS) % ROWS; }
  else if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) { die(g); return; }
  // la queue avance en même temps (sauf si on grandit) : on peut entrer dans la case qu'elle quitte
  const tailMoves = g.grow === 0;
  const hit = g.body.some(([bx, by], i) => bx === nx && by === ny && !(tailMoves && i === g.body.length - 1));
  if (hit) { die(g); return; }
  g.body.unshift([nx, ny]);
  if (g.grow > 0) g.grow--; else g.body.pop();
  if (g.apple && nx === g.apple[0] && ny === g.apple[1]) {
    g.apples++; g.grow += 1;
    g.speed = Math.min(SPEEDMAX[g.lvl], g.speed + SPEEDUP);
    g.ev.push({ t: "eat", at: [nx, ny], n: g.apples });
    placeApple(g);
  }
}
export function update(g, dt) {
  if (g.over) return;
  if (g.wait > 0) { g.wait = Math.max(0, g.wait - dt); return; }
  g.acc += dt;
  let n = 0;
  while (g.acc >= stepMs(g) && !g.over && g.wait === 0 && n++ < 4) { g.acc -= stepMs(g); step(g); }
  if (n >= 4) g.acc = 0;
}

// ------------------------------------------------ course
export function setup(players, settings, rng) {
  const lives = opt(settings, "lives"), edge = opt(settings, "edge"), speed = opt(settings, "speed");
  return raceSetup(players, settings, rng, opt(settings, "dur"), { edge, speed, lives },
    (r, level) => {
      const base = { 1: 30000, 2: 60000, 3: 120000 }[level] * (edge === "wrap" ? 1.6 : 1) * ({ 1: 1.3, 2: 1, 3: 0.75 }[speed]);
      let d = 0;
      for (let i = 0; i < lives; i++) d += base * (0.4 + r.next() * 1.2);
      return { f: Math.round((0.8 + r.next() * 0.4) * 100) / 100, d: Math.round(d) };
    });
}
export const toAct = raceToAct;
export const result = raceResult;
// borne large : jamais plus de 20 cases par seconde, une pomme coûte au moins une case
export const maxScore = (s, ms) => Math.floor((ms / 1000) * 20) + 1;
export const reduce = (s, pid, a) => raceReduce(s, pid, a, { maxScore });

const APM = { 1: 8, 2: 13, 3: 19 }, SPF = { 1: 0.8, 2: 1, 3: 1.2 };
export function botAt(s, pid, ms) {
  const b = s.bp[pid];
  const t = Math.min(ms, b.d);
  return { score: Math.floor((APM[s.level] * SPF[s.speed] * b.f * t) / 60000), done: ms >= b.d };
}
export function bot(s, pid) { return raceBot(s, pid, botAt); }
export const auto = raceAuto;
export const botDelay = raceDelay;
