// Totem rapide : chacun retourne à son tour une carte de sa pioche. Dès que deux cartes
// visibles ont le même symbole, c'est le duel : le premier qui attrape le totem gagne
// (première écriture acceptée), le perdant ramasse les cartes. Le premier sans carte gagne.
import { fail, rankByScore, rng as mkRng } from "../engine.js";

export const meta = {
  id: "totem", name: "Totem rapide", cat: "Cartes", min: 2, max: 8, turnTime: 12,
  color: "#65A30D", desc: "Deux symboles identiques ? Attrape le totem avant les autres !",
  rules: [
    "À ton tour, touche ta pioche pour retourner une carte sur ton tas.",
    "Dès que ta carte du dessus a la même FORME qu'une autre carte visible, c'est le duel : attrape le totem le premier !",
    "Les couleurs ne comptent pas, et certaines formes se ressemblent beaucoup : méfie-toi.",
    "Le gagnant du duel donne son tas au perdant, qui ramasse aussi le sien et les cartes sous le totem.",
    "Attraper à tort coûte cher : tu ramasses tous les tas visibles et les cartes sous le totem.",
    "Cartes spéciales (option) : « Tous ensemble » fait retourner tout le monde, « Ruée » lance une course au totem (le gagnant pose son tas dessous), « Couleurs » fait jouer les duels sur la couleur.",
    "Le premier qui n'a plus aucune carte gagne. Les autres sont classés selon leurs cartes restantes.",
  ],
};

export const options = [
  { key: "shapes", label: "Symboles", icon: "🔷", values: [[6, "6", "Duels fréquents"], [8, "8", "Équilibré"], [12, "12", "Duels rares"]], def: 8 },
  { key: "cards", label: "Cartes", icon: "🃏", values: [[8, "8", "Partie courte"], [12, "12", "Standard"], [16, "16", "Partie longue"]], def: 12 },
  { key: "specials", label: "Spéciales", icon: "✨", values: [[true, "Oui", "Cartes surprises"], [false, "Non", "Symboles seuls"]], def: true },
  { key: "help", label: "Aide", icon: "💡", values: [[false, "Non"], [true, "Oui", "Duels surlignés"]], def: false },
];
export const modes = [
  { id: "classique", name: "Classique", emoji: "🗿", desc: "8 symboles, 12 cartes, cartes spéciales.", set: { shapes: 8, cards: 12, specials: true, help: false } },
  { id: "debutant", name: "Débutant", emoji: "💡", desc: "Peu de symboles, duels surlignés, sans surprise.", set: { shapes: 6, cards: 8, specials: false, help: true } },
  { id: "eclair", name: "Éclair", emoji: "⚡", desc: "Duels à la chaîne, partie courte.", set: { shapes: 6, cards: 8, specials: true, help: false } },
  { id: "expert", name: "Expert", emoji: "🧠", desc: "12 symboles qui se ressemblent, 16 cartes.", set: { shapes: 12, cards: 16, specials: true, help: false } },
];
export function opt(settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// ------------------------------------------------ cartes : forme * 10 + couleur, spéciales 200+
// les formes vont par paires qui se ressemblent (0/1, 2/3, ...)
export const SHAPES = ["étoile", "fleur", "rond", "anneau", "croix", "croix penchée", "triangle", "flèche", "losange", "carré", "vague", "éclair"];
export const COLORS = ["rouge", "bleu", "vert", "jaune"];
export const SP = { ALL: 200, RUSH: 201, COLOR: 202 };
export const isSpecial = (c) => c >= 200;
export const shapeOf = (c) => Math.floor(c / 10);
export const colorOf = (c) => c % 10;
export function keyOf(c, colorMode) {
  if (c == null || isSpecial(c)) return null;
  return colorMode ? "c" + colorOf(c) : "s" + shapeOf(c);
}
export function cardName(c) {
  if (c === SP.ALL) return "Tous ensemble";
  if (c === SP.RUSH) return "Ruée";
  if (c === SP.COLOR) return "Couleurs";
  return SHAPES[shapeOf(c)] + " " + COLORS[colorOf(c)];
}

export function buildDeck(n, per, nShapes, specials, rng) {
  const total = n * per;
  const nSp = specials ? Math.max(2, n) : 0;
  const deck = [];
  for (let i = 0; i < total - nSp; i++) deck.push((i % nShapes) * 10 + (Math.floor(i / nShapes) % 4));
  const sp = [SP.ALL, SP.RUSH, SP.COLOR];
  for (let i = 0; i < nSp; i++) deck.push(sp[i % 3]);
  return rng.shuffle(deck);
}

// ------------------------------------------------ partie
export function setup(players, settings, rng) {
  const order = players.map((p) => p.id);
  const r = rng || mkRng(1);
  const per = opt(settings, "cards");
  const deck = buildDeck(order.length, per, opt(settings, "shapes"), opt(settings, "specials"), r);
  const hand = {}, up = {};
  order.forEach((id, i) => { hand[id] = deck.slice(i * per, (i + 1) * per); up[id] = []; });
  return { order, hand, up, pot: [], cur: r.int(order.length), duel: null, ev: 0, colorMode: false, flips: 0,
    help: opt(settings, "help"), shapes: opt(settings, "shapes"), last: null, done: false, level: settings.level || 2 };
}

export const top = (s, id) => { const u = s.up[id]; return u.length ? u[u.length - 1] : null; };
export const cardsOf = (s, id) => s.hand[id].length + s.up[id].length;

// premier groupe de joueurs dont les cartes du dessus se correspondent
export function findDuel(s) {
  const by = {};
  for (const id of s.order) {
    const k = keyOf(top(s, id), s.colorMode);
    if (k) (by[k] = by[k] || []).push(id);
  }
  for (const id of s.order) {
    const k = keyOf(top(s, id), s.colorMode);
    if (k && by[k].length >= 2) return { ids: by[k], kind: "match", key: k };
  }
  return null;
}

export function toAct(s) {
  if (s.done) return [];
  if (s.duel) return s.duel.ids.slice();
  return [s.order[s.cur]];
}

// passe au prochain joueur qui a encore une pioche (à partir de idx inclus)
function seat(s, idx, seed) {
  const n = s.order.length;
  for (let k = 0; k < n; k++) {
    const i = (idx + k) % n;
    if (s.hand[s.order[i]].length) { s.cur = i; return; }
  }
  // plus personne n'a de pioche : on mélange tous les tas et chacun reprend autant de cartes qu'il en avait
  const r = mkRng(seed || s.ev * 7919 + 1);
  let pool = [];
  for (const id of s.order) pool = pool.concat(s.up[id]);
  pool = r.shuffle(pool);
  for (const id of s.order) { const n = s.up[id].length; s.hand[id] = pool.splice(0, n); s.up[id] = []; }
  s.colorMode = false;
  s.recycled = (s.recycled || 0) + 1;
  for (let k = 0; k < n; k++) {
    const i = (idx + k) % n;
    if (s.hand[s.order[i]].length) { s.cur = i; return; }
  }
}
// ajoute des cartes sous la pioche (dans un ordre mélangé)
function give(s, id, cards, r) {
  if (!cards.length) return;
  s.hand[id] = r.shuffle(cards).concat(s.hand[id]);
}

const MAX_FLIPS = 500;
function checkEnd(s) {
  if (s.order.some((id) => cardsOf(s, id) === 0) || s.flips >= MAX_FLIPS) { s.done = true; s.duel = null; }
}

export function reduce(s, pid, a) {
  if (s.done) fail("La partie est terminée");
  if (!s.order.includes(pid)) fail("Tu ne joues pas");
  const seq = (s.last ? s.last.seq : 0) + 1;
  if (a.type === "flip") {
    if (s.duel) fail("Duel en cours : attrape le totem !");
    if (s.order[s.cur] !== pid) fail("Ce n'est pas ton tour");
    if (!s.hand[pid].length) fail("Ta pioche est vide");
    const card = s.hand[pid].pop();
    s.up[pid].push(card);
    s.flips++;
    const ev = { kind: "flip", by: pid, card, seq };
    if (card === SP.ALL) {
      // tout le monde retourne en même temps
      ev.all = [];
      for (const id of s.order) if (id !== pid && s.hand[id].length) { const c = s.hand[id].pop(); s.up[id].push(c); ev.all.push([id, c]); }
    }
    if (card === SP.COLOR) s.colorMode = true;
    s.duel = card === SP.RUSH ? { ids: s.order.slice(), kind: "rush" } : findDuel(s);
    s.ev++;
    s.last = ev;
    if (!s.duel) seat(s, s.cur + 1, a.seed);
    checkEnd(s);
    return s;
  }
  if (a.type !== "grab") fail("Action inconnue");
  if (a.ev != null && a.ev !== s.ev) fail("Trop tard !");
  const r = mkRng(a.seed || s.ev * 31 + 7);
  const duel = s.duel;
  const ev = { kind: "grab", by: pid, seq };
  if (duel && duel.ids.includes(pid)) {
    ev.ok = true;
    ev.duel = duel.ids;
    if (duel.kind === "rush") {
      ev.rush = true;
      ev.moved = s.up[pid].length;
      s.pot = s.pot.concat(s.up[pid]);
      s.up[pid] = [];
      s.duel = null;
      s.ev++;
      s.last = ev;
      seat(s, s.cur + 1, a.seed);
    } else {
      const losers = duel.ids.filter((x) => x !== pid);
      ev.losers = losers;
      const pool = s.up[pid].concat(s.pot);
      s.up[pid] = []; s.pot = [];
      const share = losers.map((id) => { const own = s.up[id]; s.up[id] = []; return own; });
      pool.forEach((c, i) => share[i % losers.length].push(c));
      ev.gain = {};
      losers.forEach((id, i) => { ev.gain[id] = share[i].length; give(s, id, share[i], r); });
      s.colorMode = false;
      s.duel = findDuel(s);
      s.ev++;
      s.last = ev;
      if (!s.duel) seat(s, s.order.indexOf(losers[0]), a.seed);
    }
  } else {
    // attrapé à tort : on ramasse tout ce qui est visible
    ev.ok = false;
    let all = s.pot; s.pot = [];
    for (const id of s.order) { all = all.concat(s.up[id]); s.up[id] = []; }
    ev.gain = { [pid]: all.length };
    give(s, pid, all, r);
    s.duel = null;
    s.ev++;
    s.last = ev;
    seat(s, s.order.indexOf(pid), a.seed);
  }
  checkEnd(s);
  return s;
}

export function result(s) {
  if (!s.done) return null;
  return { ranking: rankByScore(s.order.map((id) => ({ id, score: cardsOf(s, id) })), true) };
}

// ------------------------------------------------ robots
export function bot(s, pid) {
  if (s.duel) return s.duel.ids.includes(pid) ? { type: "grab", ev: s.ev } : null;
  if (s.order[s.cur] === pid && s.hand[pid].length) return { type: "flip" };
  return null;
}
export function auto(s, pid) { return bot(s, pid); }
// réflexes : 1 000 à 1 500 ms (facile), 750 à 1 150 (moyen), 500 à 850 (fort)
export function botDelay(s, pid, rng) {
  const r = rng && rng.next ? rng.next() : 0.5;
  if (s.duel) {
    const lvl = s.level || 2;
    const [a, b] = [[1000, 1500], [750, 1150], [500, 850]][lvl - 1] || [750, 1150];
    return Math.round(a + (b - a) * r);
  }
  // un temps pour voir l'animation du duel précédent avant de retourner
  const after = s.last && s.last.kind === "grab" ? 900 : 0;
  return Math.round(650 + 350 * r + after);
}
