// Aides communes à Dessine et devine et à Charades et énigmes : comparaison tolérante
// des réponses tapées (accents, articles, petite faute) et indices de lettres progressifs.
// Logique pure : aucun DOM, ni Math.random, ni Date.now.

export const fold = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/œ/g, "oe").replace(/æ/g, "ae");

// mots de tête ignorés : « c'est un chat », « la lune », « l'arbre »
const LEAD = new Set(["c", "cest", "est", "ce", "sont", "un", "une", "des", "du", "de", "la", "le", "les", "l", "d", "mon", "ma", "mes"]);

// forme réduite d'une réponse : sans accents, sans articles de tête, sans espaces ni ponctuation
export function squash(s) {
  const t = fold(s).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const all = t.join("");
  while (t.length > 1 && LEAD.has(t[0])) t.shift();
  return t.join("") || all;
}

// distance d'édition (deux lettres voisines inversées = une faute)
export function lev(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 3) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// fautes permises selon la longueur de la réponse
export const tolerance = (n) => (n >= 9 ? 2 : n >= 4 ? 1 : 0);

// 2 = bonne réponse, 1 = tout proche, 0 = raté.
// others : ensemble de formes réduites d'AUTRES réponses connues (« main » n'est pas « pain »).
export function judge(guess, answers, others) {
  const g = squash(guess);
  if (!g) return 0;
  const goods = answers.map(squash);
  if (goods.includes(g)) return 2;
  if (others && others.has(g)) return 0;
  let best = 99, len = 0;
  for (const a of goods) { const d = lev(g, a); if (d < best) { best = d; len = a.length; } }
  if (best <= tolerance(len)) return 2;
  if (len >= 4 && best <= tolerance(len) + 1) return 1;
  return 0;
}

// ---- indices de lettres
export const isLetter = (ch) => /[a-z0-9]/.test(fold(ch));
// positions des lettres (les espaces, tirets et apostrophes restent toujours visibles)
export const letterPos = (word) => [...word].map((ch, i) => (isLetter(ch) ? i : -1)).filter((i) => i >= 0);

// ordre de révélation : la première lettre d'abord, puis les autres au hasard
export function hintOrder(word, rng) {
  const pos = letterPos(word);
  if (!pos.length) return [];
  return [pos[0], ...rng.shuffle(pos.slice(1))];
}

// nombre de lettres révélées après la fraction frac (0 à 1) du temps.
// level 0 : aucune ; 1 : normal (jusqu'à un tiers) ; 2 : généreux (jusqu'à la moitié, plus tôt)
export function hintCount(nLetters, frac, level) {
  if (!level || nLetters < 2) return 0;
  const max = level >= 2 ? Math.max(1, Math.ceil(nLetters * 0.5)) : Math.max(1, Math.floor(nLetters * 0.34));
  const [from, span] = level >= 2 ? [0.2, 0.65] : [0.35, 0.55];
  const k = (frac - from) / span;
  if (k <= 0) return 0;
  return Math.min(max, 1 + Math.floor(k * max));
}

// mot masqué : [{ ch, show, gap }] (gap = séparateur toujours visible)
export function masked(word, order, count) {
  const shown = new Set(order.slice(0, count));
  return [...word].map((ch, i) => ({ ch, gap: !isLetter(ch), show: !isLetter(ch) || shown.has(i) }));
}

// longueurs des mots : « étoile de mer » -> "6 2 3"
export const lengths = (word) => word.split(/[\s'-]+/).filter(Boolean).map((w) => w.length).join(" ");
