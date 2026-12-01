// Aides communes aux jeux de casino (roulette, machine à sous, courses, loto) :
// réglages, jetons fictifs, petites lois de hasard. Aucun DOM ici.

// valeur d'un réglage, ou son défaut si elle est absente ou invalide
export function optOf(options, settings, key) {
  const o = options.find((x) => x.key === key);
  const v = settings ? settings[key] : undefined;
  const hit = o.values.find((x) => x[0] === v || (v != null && String(x[0]) === String(v)));
  return hit ? hit[0] : o.def;
}

// 1250 -> "1 250"
export const fmtJ = (n) => {
  const s = String(Math.abs(Math.round(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return (n < 0 ? "-" : "") + s;
};
// +350 / -50 / 0
export const fmtNet = (n) => (n > 0 ? "+" : "") + fmtJ(n);

// loi normale centrée réduite
export function gauss(r) { return Math.sqrt(-2 * Math.log(1 - r.next())) * Math.cos(2 * Math.PI * r.next()); }

// niveau des robots (1 prudent, 2 équilibré, 3 audacieux et malin)
export const levelOf = (settings) => ([1, 2, 3].includes(Number(settings && settings.level)) ? Number(settings.level) : 2);

// rang d'un joueur selon son tapis (1 = en tête)
export function rankIn(bank, ids, pid) {
  return 1 + ids.filter((id) => bank[id] > bank[pid]).length;
}

// arrondi d'une mise de robot aux jetons de la table (5, 10, 25, 100...)
export function roundStake(x, min = 5) {
  if (x <= min) return min;
  const step = x >= 500 ? 100 : x >= 100 ? 25 : x >= 30 ? 10 : 5;
  return Math.max(min, Math.round(x / step) * step);
}
