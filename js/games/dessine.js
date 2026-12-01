// Dessine et devine : chacun son tour, un joueur dessine un mot choisi parmi trois,
// les autres le devinent en tapant leurs propositions. Plus on trouve vite, plus on marque.
// Le dessin est stocké en traits compacts (3 caractères par point) et envoyé par paquets.
import { fail, rankByScore, rng as mkRng } from "../engine.js";
import { WORDS } from "../data/dessine_mots.js";
import { PICTOS } from "../data/dessine_pictos.js";
import { judge, hintOrder, squash } from "./lib/dessine_txt.js";

export const meta = {
  id: "dessine", name: "Dessine et devine", cat: "Soirée", min: 2, max: 8, turnTime: 0, race: true,
  color: "#2563EB", desc: "Un joueur dessine, les autres devinent le mot le plus vite possible.",
  rules: [
    "À ton tour, choisis un mot parmi trois et dessine-le avec ton doigt. Interdit d'écrire des lettres ou des chiffres !",
    "Les autres voient le dessin se construire et tapent leurs propositions. Les accents et une petite faute sont tolérés.",
    "Des lettres du mot se dévoilent peu à peu pour aider.",
    "Plus tu trouves vite, plus tu gagnes de points (de 100 à 30). Le dessinateur gagne des points selon le nombre de joueurs qui trouvent.",
    "Chacun dessine une fois par tour. Le plus gros total gagne.",
  ],
};

export const options = [
  { key: "rounds", label: "Tours", icon: "🔁", values: [[1, "1", "Rapide"], [2, "2", "Standard"], [3, "3", "Longue partie"]], def: 2 },
  { key: "dur", label: "Chrono", icon: "⏱️", values: [[60, "60 s", "Nerveux"], [80, "80 s", "Standard"], [120, "120 s", "Tranquille"]], def: 80 },
  { key: "hints", label: "Indices", icon: "💡", values: [[0, "Aucun", "Pour les pros"], [1, "Normaux"], [2, "Généreux", "Plus facile"]], def: 1 },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🎨", desc: "Deux tours de dessin, 80 secondes, quelques lettres en indice.", set: { rounds: 2, dur: 80, hints: 1 } },
  { id: "express", name: "Express", emoji: "⚡", desc: "Un seul tour, 60 secondes, indices généreux.", set: { rounds: 1, dur: 60, hints: 2 } },
  { id: "expert", name: "Expert", emoji: "🧠", desc: "Aucune lettre en indice : seul le dessin compte.", set: { rounds: 2, dur: 80, hints: 0 } },
  { id: "artiste", name: "Grand artiste", emoji: "🖼️", desc: "Trois tours et deux minutes pour soigner chaque dessin.", set: { rounds: 3, dur: 120, hints: 1 } },
];

// ------------------------------------------------ toile et traits
export const W = 400, H = 300;
// 0 noir, 1 rouge, 2 orange, 3 jaune, 4 vert, 5 bleu, 6 violet, 7 rose, 8 marron, 9 gris, a gomme (blanc)
export const COLORS = ["#1F2937", "#EF4444", "#F97316", "#FACC15", "#22C55E", "#3B82F6", "#8B5CF6", "#EC4899", "#92400E", "#9CA3AF", "#FFFFFF"];
export const COLOR_KEYS = "0123456789a";
export const SIZES = [3, 7, 13, 22];
const ALPH = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
export const MAX_CHARS = 36000;   // environ 12 000 points : l'état reste sous 50 Ko
export const MAX_STROKES = 600;
export const SHOW_MS = 5500;      // affichage du mot entre deux dessins
export const CHOOSE_MS = 15000;   // temps pour choisir un mot

export function encPt(x, y) {
  const cx = Math.max(0, Math.min(W - 1, Math.round(x))), cy = Math.max(0, Math.min(H - 1, Math.round(y)));
  const v = cx * H + cy;
  return ALPH[v >> 12] + ALPH[(v >> 6) & 63] + ALPH[v & 63];
}
export function decPts(str, from = 0) {
  const out = [];
  for (let i = from; i + 2 < str.length; i += 3) {
    const v = (ALPH.indexOf(str[i]) << 12) | (ALPH.indexOf(str[i + 1]) << 6) | ALPH.indexOf(str[i + 2]);
    out.push(Math.floor(v / H), v % H);
  }
  return out;
}
// un trait : "<couleur><taille><points>"
export const strokeHead = (c, s) => COLOR_KEYS[c] + String(s);
export function decStroke(str) {
  return { c: COLOR_KEYS.indexOf(str[0]), s: Number(str[1]), pts: decPts(str, 2) };
}
const SEG = /^(\+|[0-9a][0-3])[A-Za-z0-9_-]*$/;
function validPts(p) {
  if (p.length % 3) return false;
  for (let i = 0; i < p.length; i += 3) {
    const v = (ALPH.indexOf(p[i]) << 12) | (ALPH.indexOf(p[i + 1]) << 6) | ALPH.indexOf(p[i + 2]);
    if (v >= W * H) return false;
  }
  return true;
}
export const inkUsed = (s) => s.d.reduce((n, x) => n + x.length, 0);

// ------------------------------------------------ pictogrammes des robots -> lignes brisées
const rad = (d) => (d * Math.PI) / 180;
function ring(cx, cy, rx, ry, a0, a1, step = 9) {
  const n = Math.max(6, Math.ceil((Math.abs(rad(a1 - a0)) * Math.max(rx, ry)) / step));
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = rad(a0 + ((a1 - a0) * i) / n); pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  return pts;
}
export function pictoStrokes(word) {
  const list = PICTOS[word];
  if (!list || !list.length) return null;
  return list.map((line) => {
    const t = line.trim().split(/\s+/);
    const c = Number(t[0]), s = Number(t[1]), f = t[2], a = t.slice(3).map(Number);
    let pts = [];
    if (f === "c") pts = ring(a[0], a[1], a[2], a[2], 0, 360);
    else if (f === "e") pts = ring(a[0], a[1], a[2], a[3], 0, 360);
    else if (f === "a") pts = ring(a[0], a[1], a[2], a[2], a[3], a[4]);
    else if (f === "l" || f === "p") {
      for (let i = 0; i + 1 < a.length; i += 2) pts.push([a[i], a[i + 1]]);
      if (f === "p" && pts.length) pts.push(pts[0]);
      // points intermédiaires pour un tracé progressif
      const fine = [];
      pts.forEach((p, i) => {
        if (i) { const q = pts[i - 1], n = Math.max(1, Math.round(Math.hypot(p[0] - q[0], p[1] - q[1]) / 14)); for (let k = 1; k < n; k++) fine.push([q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n]); }
        fine.push(p);
      });
      pts = fine;
    } else if (f === "h") {
      for (let i = 0; i <= 40; i++) {
        const u = (Math.PI * 2 * i) / 40;
        const x = 16 * Math.sin(u) ** 3, y = -(13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u));
        pts.push([a[0] + x * a[2], a[1] + (y - 2.5) * a[2]]);
      }
    } else if (f === "s") {
      const n = Math.round(a[3] * 28), tot = a[3] * Math.PI * 2;
      for (let i = 0; i <= n; i++) { const u = (tot * i) / n, r = (a[2] * i) / n; pts.push([a[0] + r * Math.cos(u), a[1] + r * Math.sin(u)]); }
    } else if (f === "w") {
      const n = Math.max(8, Math.round((a[2] - a[0]) / 6));
      for (let i = 0; i <= n; i++) { const x = a[0] + ((a[2] - a[0]) * i) / n; pts.push([x, a[1] + a[3] * Math.sin((Math.PI * 2 * a[4] * i) / n)]); }
    }
    return { c, s: Math.max(0, Math.min(3, s)), pts: pts.map(([x, y]) => [Math.max(0, Math.min(W - 1, Math.round(x))), Math.max(0, Math.min(H - 1, Math.round(y)))]) };
  });
}
const PICTO_TOTAL = {};
function pictoTotal(word) {
  if (!(word in PICTO_TOTAL)) { const p = pictoStrokes(word); PICTO_TOTAL[word] = p ? p.reduce((n, x) => n + x.pts.length, 0) : 0; }
  return PICTO_TOTAL[word];
}

// ------------------------------------------------ mots
export const wordOf = (i) => WORDS[i];
const PICTO_IDX = WORDS.map((x, i) => (PICTOS[x.w] && PICTOS[x.w].length ? i : -1)).filter((i) => i >= 0);
export const hasPicto = (i) => !!(WORDS[i] && PICTOS[WORDS[i].w] && PICTOS[WORDS[i].w].length);
const ALL_FORMS = new Set(WORDS.map((x) => squash(x.w)));

// ------------------------------------------------ réglages
function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}
const levelOf = (settings) => ([1, 2, 3].includes(Number(settings && settings.level)) ? Number(settings.level) : 2);

export function setup(players, settings, rng) {
  const s = {
    ids: players.map((p) => p.id), bots: players.filter((p) => p.bot).map((p) => p.id),
    rounds: opt(settings, "rounds"), dur: opt(settings, "dur") * 1000, hints: opt(settings, "hints"), level: levelOf(settings),
    turn: 0, ph: "choose", drawer: players[0].id, ch: [], w: -1, t0: 0, end: 0, ho: [],
    d: [], found: {}, chat: [], scores: {}, last: null, used: [], ln: 0,
  };
  for (const p of players) s.scores[p.id] = 0;
  s.ch = pickChoices(s, rng);
  return s;
}
export const nTurns = (s) => s.rounds * s.ids.length;
const t0Of = (s) => (s.t0 || (s.startedAt || 0) + 1500);
export const phaseStart = t0Of;
export const phaseEnd = (s) => (s.ph === "choose" && !s.t0 ? t0Of(s) + CHOOSE_MS : s.end);

function pickChoices(s, rng) {
  const used = new Set(s.used);
  const free = (l) => l.filter((i) => !used.has(i));
  const pic = free(PICTO_IDX).length >= 3 ? free(PICTO_IDX) : PICTO_IDX;
  const all = free(WORDS.map((_, i) => i));
  const out = [];
  const add = (l) => { for (let k = 0; k < 40 && l.length; k++) { const i = rng.pick(l); if (!out.includes(i)) { out.push(i); return; } } };
  // robot dessinateur : trois mots qu'il sait dessiner ; humain : au moins un
  add(pic);
  if (s.bots.includes(s.drawer)) { add(pic); add(pic); } else { add(all); add(all); }
  while (out.length < 3) add(WORDS.map((_, i) => i));
  return rng.shuffle(out);
}

// ------------------------------------------------ tours
export function toAct(s) {
  if (s.ph === "end") return [];
  if (s.ph === "fin") return s.ids.slice();
  if (s.ph === "choose") return [s.drawer];
  return [s.drawer, ...s.ids.filter((id) => id !== s.drawer && !(id in s.found))];
}
export const guessers = (s) => s.ids.filter((id) => id !== s.drawer);
// points d'un devineur selon le temps écoulé
export function guessPoints(s, now) {
  const f = Math.max(0, Math.min(1, (now - s.t0) / s.dur));
  return 30 + Math.round(70 * (1 - f));
}

function startDraw(s, i, now, seed) {
  s.w = s.ch[i];
  s.used = [...s.used, s.w].slice(-60);
  s.ph = "draw";
  s.t0 = Math.max(now, t0Of(s));
  s.end = s.t0 + s.dur;
  s.ho = hintOrder(WORDS[s.w].w, mkRng(seed || 1));
  s.d = []; s.found = {}; s.chat = []; s.ch = [];
}

function closeTurn(s, now, seed) {
  const g = guessers(s);
  const sum = Object.values(s.found).reduce((a, b) => a + b, 0);
  const dp = g.length ? Math.round((0.75 * sum) / g.length) : 0;
  for (const [id, p] of Object.entries(s.found)) s.scores[id] += p;
  s.scores[s.drawer] += dp;
  s.last = { w: s.w, dr: s.drawer, f: s.found, dp, n: s.turn };
  s.turn++;
  if (s.turn >= nTurns(s)) {
    s.ph = "fin"; s.t0 = now; s.end = now + SHOW_MS;
  } else {
    s.ph = "choose";
    s.drawer = s.ids[s.turn % s.ids.length];
    s.ch = pickChoices(s, mkRng(seed || 7));
    s.t0 = now + SHOW_MS;
    s.end = s.t0 + CHOOSE_MS;
  }
  s.found = {}; s.chat = [];
}

export function reduce(s, pid, a) {
  const now = a.now || 0;
  if (!s.ids.includes(pid)) fail("Tu ne joues pas dans cette partie");
  if (s.ph === "end") fail("La partie est terminée");
  s.ln = Math.max(s.ln || 0, now);
  const t = a && a.type;
  if (t === "time") {
    if (now < phaseEnd(s)) return s; // pas encore : rien à faire
    if (s.ph === "choose") startDraw(s, botChoice(s, mkRng(a.seed || 3)), now, a.seed);
    else if (s.ph === "draw") closeTurn(s, now, a.seed);
    else if (s.ph === "fin") s.ph = "end";
    return s;
  }
  if (t === "choose") {
    if (s.ph !== "choose") fail("Ce n'est pas le moment de choisir");
    if (pid !== s.drawer) fail("Ce n'est pas à toi de choisir");
    const i = Number(a.i);
    if (![0, 1, 2].includes(i) || s.ch[i] == null) fail("Choisis un des trois mots");
    startDraw(s, i, now, a.seed);
    return s;
  }
  if (t === "draw" || t === "undo" || t === "clear") {
    if (s.ph !== "draw") fail("Le dessin est terminé");
    if (pid !== s.drawer) fail("Ce n'est pas toi qui dessines");
    if (t === "undo") { s.d.pop(); return s; }
    if (t === "clear") { s.d = []; return s; }
    const raw = String(a.d || "");
    if (!raw || raw.length > 6000) fail("Paquet de dessin invalide");
    const segs = raw.split("|");
    const next = s.d.slice();
    for (const seg of segs) {
      if (!SEG.test(seg)) fail("Paquet de dessin invalide");
      const cont = seg[0] === "+";
      const pts = seg.slice(cont ? 1 : 2);
      if (!validPts(pts)) fail("Paquet de dessin invalide");
      if (cont) { if (next.length) next[next.length - 1] += pts; }
      else next.push(seg);
    }
    if (next.length > MAX_STROKES || next.reduce((n, x) => n + x.length, 0) > MAX_CHARS) fail("Ton dessin est trop chargé : efface un peu ou annule des traits");
    s.d = next;
    return s;
  }
  if (t === "guess") {
    if (s.ph !== "draw") fail("Attends le prochain dessin");
    if (pid === s.drawer) fail("C'est toi qui dessines : pas de proposition !");
    if (pid in s.found) fail("Tu as déjà trouvé, bravo !");
    const txt = String(a.t || "").replace(/\s+/g, " ").trim().slice(0, 40);
    if (!txt) fail("Écris une proposition");
    const v = judge(txt, [WORDS[s.w].w], ALL_FORMS);
    if (v === 2) {
      s.found[pid] = guessPoints(s, now);
      s.chat.push([pid, "", 1]);
    } else s.chat.push([pid, txt, v === 1 ? 2 : 0]);
    if (s.chat.length > 12) s.chat = s.chat.slice(-12);
    if (guessers(s).every((id) => id in s.found)) closeTurn(s, now, a.seed);
    return s;
  }
  fail("Action inconnue");
}

export function result(s) {
  if (s.ph !== "end") return null;
  return { ranking: rankByScore(s.ids.map((id) => ({ id, score: s.scores[id] }))) };
}

// ------------------------------------------------ robots
function botChoice(s, rng) {
  const pic = s.ch.map((w, i) => (hasPicto(w) ? i : -1)).filter((i) => i >= 0);
  return pic.length ? rng.pick(pic) : rng.int(s.ch.length || 1);
}
// prochain paquet du pictogramme (environ 8 points), ou null si le dessin est fini
export function botPacket(s) {
  const strokes = pictoStrokes(WORDS[s.w].w);
  if (!strokes) return null;
  let si = s.d.length - 1;
  let done = si >= 0 ? decPts(s.d[si], 2).length / 2 : 0;
  if (si < 0) { si = 0; done = -1; }
  if (si >= strokes.length) return null;
  if (done >= strokes[si].pts.length) { si++; done = -1; }
  if (si >= strokes.length) return null;
  let budget = 8;
  const segs = [];
  while (budget > 0 && si < strokes.length) {
    const st = strokes[si];
    const from = done < 0 ? 0 : done;
    const take = st.pts.slice(from, from + budget);
    const pts = take.map(([x, y]) => encPt(x, y)).join("");
    segs.push(done < 0 ? strokeHead(st.c, st.s) + pts : "+" + pts);
    budget -= take.length;
    if (from + take.length >= st.pts.length) { si++; done = -1; } else done = from + take.length;
  }
  return segs.length ? segs.join("|") : null;
}
const drawnPts = (s) => s.d.reduce((n, x) => n + (x.length - 2) / 3, 0);
// avancement du dessin, de 0 à 1
export function progress(s) {
  const tot = pictoTotal(WORDS[s.w].w);
  const n = drawnPts(s);
  return Math.min(1, tot && s.bots.includes(s.drawer) ? n / tot : n / 160);
}

export function bot(s, pid, rng) {
  if (s.ph === "fin") return { type: "time" };
  if (s.ph === "choose") return pid === s.drawer ? { type: "choose", i: botChoice(s, rng) } : null;
  if (s.ph !== "draw") return null;
  if (pid === s.drawer) {
    const d = botPacket(s);
    return d ? { type: "draw", d } : null;
  }
  if (pid in s.found) return null;
  if ((s.ln || 0) >= s.end) return { type: "time" };
  const f = Math.max(0, Math.min(1, ((s.ln || 0) - s.t0) / s.dur));
  const g = progress(s);
  const lv = [0.45, 0.75, 1.05][s.level - 1] || 0.75;
  const robot = s.bots.includes(s.drawer);
  const p = robot ? lv * (0.01 + 0.45 * g * g * g + 0.5 * f) : lv * (0.02 + 0.12 * g + 0.6 * f * f);
  const x = rng.next();
  if (x < p) return { type: "guess", t: WORDS[s.w].w };
  if (x < p + 0.3) {
    const cat = WORDS[s.w].c;
    const near = WORDS.filter((y, i) => y.c === cat && i !== s.w);
    return { type: "guess", t: rng.pick(near).w };
  }
  return null;
}
// le temps écoulé : choix d'office pour le dessinateur, puis on attend la fin du chrono
export function auto(s, pid, rng) {
  if (s.ph === "choose" && pid === s.drawer) return { type: "choose", i: botChoice(s, rng) };
  return { type: "time" };
}
export function botDelay(s, pid, rng) {
  const r = rng.next();
  if (s.ph === "fin") return SHOW_MS + 300;
  if (s.ph === "choose") return (s.ln ? Math.max(0, t0Of(s) - s.ln) : 1200) + 1500 + r * 1800;
  if (pid === s.drawer) return 420 + r * 180;
  const [lo, hi] = { 1: [3500, 6500], 2: [2600, 5000], 3: [1800, 3600] }[s.level] || [2600, 5000];
  return lo + r * (hi - lo);
}
