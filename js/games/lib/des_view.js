// Dés animés communs aux jeux de dés (421, Dés menteurs, Course à 100, Ferme la boîte).
// Un plateau garde ses dés d'un affichage à l'autre : quand la clé de lancer change, les dés
// relancés tombent en roulant (faces qui défilent, rebonds), puis se posent avec un petit écrasement.
// Styles : css/g/des.css (importé par la feuille de chaque jeu).
import { h } from "../../ui.js";
import { dieHTML } from "../../views/common.js";

const HIDDEN = `<div class="die g-des-hid" aria-label="Dé caché"><span>?</span></div>`;
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// size : "lg" (64 px), "md" (54 px), "sm" (34 px), "xs" (24 px)
export function diceTray({ size = "md", cls = "" } = {}) {
  const el = h("div", { class: `g-des-row g-des-${size}${cls ? " " + cls : ""}` });
  let nodes = [], vals = [], until = [], lastKey = null, timer = null, cfgNow = {};

  function paint(i) {
    const n = nodes[i];
    const c = cfgNow;
    const hid = Array.isArray(c.hidden) ? c.hidden[i] : c.hidden;
    n.innerHTML = hid ? HIDDEN : dieHTML(vals[i], { held: c.held && c.held[i] });
    n.classList.toggle("hl", !!(c.hl && c.hl[i]));
    n.classList.toggle("dim", !!(c.dim && c.dim[i]));
    n.classList.toggle("can", !!c.can);
    n.disabled = !c.can;
    n.setAttribute("aria-pressed", c.held && c.held[i] ? "true" : "false");
  }

  function tick() {
    const now = Date.now();
    let live = false;
    nodes.forEach((n, i) => {
      if (!until[i]) return;
      if (now >= until[i]) {
        until[i] = 0;
        n.classList.remove("roll");
        n.classList.add("land");
        setTimeout(() => n.classList.remove("land"), 260);
        paint(i);
      } else {
        live = true;
        if (now > until[i] - (+n.dataset.dur || 700) + 80) n.innerHTML = dieHTML(1 + Math.floor(Math.random() * 6));
      }
    });
    if (!live) { clearInterval(timer); timer = null; }
  }

  // values : faces ; cfg : { key, mask, held, hidden, hl, dim, can, onTap(i), sfx }
  // renvoie la durée de l'animation en ms (0 si aucun dé ne roule)
  function render(values, cfg = {}) {
    cfgNow = cfg;
    vals = values.slice();
    if (nodes.length !== values.length) {
      el.replaceChildren();
      nodes = values.map((_, i) => {
        const b = h("button", { class: "g-des-d", type: "button", onclick: () => { if (cfgNow.can && cfgNow.onTap && !until[i]) cfgNow.onTap(i); } });
        el.append(b);
        return b;
      });
      until = values.map(() => 0);
    }
    let dur = 0;
    if (cfg.key != null && cfg.key !== lastKey) {
      const first = lastKey === null;
      lastKey = cfg.key;
      if (!first && !reduced()) {
        const now = Date.now();
        let k = 0;
        values.forEach((_, i) => {
          if (cfg.mask && !cfg.mask[i]) return;
          const n = nodes[i];
          const d = 620 + k * 90 + Math.floor(Math.random() * 120);
          k++;
          n.dataset.dur = d;
          n.style.setProperty("--dur", d + "ms");
          n.style.setProperty("--dx", (Math.random() * 70 - 35).toFixed(0) + "px");
          n.style.setProperty("--r0", (Math.random() < 0.5 ? -1 : 1) * (360 + Math.floor(Math.random() * 360)) + "deg");
          n.classList.remove("roll", "land");
          void n.offsetWidth;
          n.classList.add("roll");
          until[i] = now + d;
          dur = Math.max(dur, d);
        });
        if (dur) {
          if (cfg.sfx) cfg.sfx();
          if (!timer) timer = setInterval(tick, 70);
        }
      }
    }
    nodes.forEach((_, i) => { if (!until[i]) paint(i); else { nodes[i].disabled = true; } });
    return dur;
  }

  const busy = () => until.some((u) => u > Date.now());
  const destroy = () => { if (timer) clearInterval(timer); timer = null; };
  return { el, render, busy, destroy };
}

// petit dé statique (texte d'annonce, historique)
export const miniDie = (v, size = "xs") => h("span", { class: `g-des-inl g-des-${size}`, html: dieHTML(v) });
