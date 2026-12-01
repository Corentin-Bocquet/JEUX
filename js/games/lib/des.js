// Outils communs aux jeux de dés (421, Dés menteurs, Course à 100, Ferme la boîte) : tirages,
// comptes et probabilités. Logique pure, sans DOM.

// n dés à 6 faces
export const rollN = (r, n) => Array.from({ length: n }, () => 1 + r.int(6));

// relance les dés non gardés
export const reroll = (r, dice, held) => dice.map((d, i) => (held && held[i] ? d : 1 + r.int(6)));

// nombre de dés de chaque face (index 1 à 6)
export function counts(dice) {
  const c = [0, 0, 0, 0, 0, 0, 0];
  for (const d of dice) c[d]++;
  return c;
}

export const sum = (a) => a.reduce((t, x) => t + x, 0);

// niveau des robots : 1, 2 ou 3 (défaut 2)
export const levelOf = (settings) => ([1, 2, 3].includes(+(settings && settings.level)) ? +settings.level : 2);

// valeur d'un réglage avec repli sur le défaut
export function optOf(options, settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => String(x[0]) === String(v));
  return hit ? hit[0] : o.def;
}

// loi binomiale
function comb(n, k) {
  if (k < 0 || k > n) return 0;
  let c = 1;
  for (let i = 1; i <= k; i++) c = (c * (n - k + i)) / i;
  return c;
}
export const binomExact = (n, k, p) => (k < 0 || k > n ? 0 : comb(n, k) * p ** k * (1 - p) ** (n - k));
export function binomAtLeast(n, k, p) {
  if (k <= 0) return 1;
  let t = 0;
  for (let i = k; i <= n; i++) t += binomExact(n, i, p);
  return Math.min(1, t);
}

// toutes les issues de k dés (pour les calculs exacts des robots), k <= 3
export function outcomes(k) {
  let res = [[]];
  for (let i = 0; i < k; i++) res = res.flatMap((o) => [1, 2, 3, 4, 5, 6].map((v) => o.concat(v)));
  return res;
}

// probabilité de chaque total avec 1 ou 2 dés
export function sumProbs(nDice) {
  const p = {};
  for (const o of outcomes(nDice)) { const t = sum(o); p[t] = (p[t] || 0) + 1 / 6 ** nDice; }
  return p;
}
