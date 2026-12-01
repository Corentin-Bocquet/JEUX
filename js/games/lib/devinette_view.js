// Briques d'affichage communes à Célébrités, Mots interdits et Mimes (styles : css/g/devinette.css).
import { h } from "../../ui.js";
import { nameOf } from "../../views/common.js";
import { mmss } from "./devinette.js";

// squelette : en-tête, zone principale, fil des messages, barre de saisie (jamais reconstruite)
export function shell(root, id) {
  const el = h("div", { class: `g-${id} g-dv` });
  const head = h("div", { class: "g-dv-head" });
  const main = h("div", { class: "g-dv-main" });
  const feed = h("div", { class: "g-dv-feed", "aria-live": "polite" });
  const bar = h("div", { class: "g-dv-bar" });
  el.append(head, main, bar, feed);
  root.append(el);
  return { el, head, main, feed, bar };
}

// chrono : pastille qui se vide, rouge dans les 10 dernières secondes ; envoie « time » quand c'est fini
export function clock() {
  const num = h("b", null, "");
  const fill = h("i");
  const el = h("div", { class: "g-dv-clock" }, h("span", { class: "g-dv-clock-bar" }, fill), num);
  let ctx = null, sent = 0, last = -1;
  const tick = () => {
    if (!ctx) return;
    const s = ctx.state;
    if (s.phase !== "play" || !s.endsAt || s.done) { el.style.visibility = "hidden"; return; }
    el.style.visibility = "visible";
    const left = s.endsAt - Date.now();
    const sec = Math.ceil(Math.max(0, left) / 1000);
    num.textContent = mmss(left);
    fill.style.width = Math.max(0, Math.min(100, (100 * left) / (s.chrono * 1000))) + "%";
    el.classList.toggle("hurry", left < 10000);
    if (sec !== last && sec <= 5 && sec > 0 && ctx.sfx.tick) ctx.sfx.tick();
    last = sec;
    if (left < -(ctx.isHost ? 1200 : 6000) && sent !== s.endsAt) { sent = s.endsAt; ctx.act({ type: "time" }); }
  };
  const t = setInterval(tick, 250);
  return { el, set(c) { ctx = c; tick(); }, destroy() { clearInterval(t); } };
}

// barre de saisie : un champ et un bouton, réutilisés tant que la clé ne change pas
export function inputBar(bar) {
  let key = "", input = null;
  return {
    get input() { return input; },
    set(k, build) {
      if (k === key) return;
      const had = input && document.activeElement === input;
      key = k; input = null;
      bar.replaceChildren(...[].concat(build() || []));
      input = bar.querySelector("input");
      if (had && input) input.focus();
    },
  };
}
export function field({ placeholder, onSend, label = "Envoyer", cls = "green", max = 140, mode }) {
  const input = h("input", { class: "input", placeholder, autocomplete: "off", autocorrect: "off", spellcheck: "false",
    autocapitalize: "off", enterkeyhint: "send", maxlength: String(max), "aria-label": placeholder, inputmode: mode || null,
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); send(); } } });
  const send = () => {
    const v = input.value.trim();
    if (!v) { input.focus(); return; }
    if (onSend(v) !== false) input.value = "";
    input.focus();
  };
  return h("div", { class: "g-dv-form" }, input, h("button", { class: "btn " + cls, onclick: send, "aria-label": label }, label));
}

// fil des messages : indices en bulles, réponses en pastilles ; seules les nouvelles lignes s'animent
export function feedView(feedEl) {
  let seen = new Set(), turnKey = "";
  return function draw(ctx, entries, { key, giver, onTap, empty }) {
    if (key !== turnKey) { seen = new Set(); turnKey = key; }
    const rows = entries.map((e, i) => {
      const k = i + ":" + e.k + ":" + (e.by || "") + ":" + e.t;
      const fresh = !seen.has(k) ? " new" : "";
      seen.add(k);
      if (e.k === "c") return h("div", { class: "g-dv-clue" + fresh }, h("span", { class: "g-dv-who" }, "💬 " + nameOf(ctx, giver)), h("div", null, e.t));
      if (e.k === "ok") return h("div", { class: "g-dv-ok" + fresh }, "✅ ", h("b", null, nameOf(ctx, e.by)), " a trouvé : ", h("b", null, e.t));
      if (e.k === "pass") return h("div", { class: "g-dv-pass" + fresh }, "⏭️ Carte passée", e.t && ctx.me === giver ? ` (${e.t})` : "");
      const tap = onTap && onTap(e);
      return h(tap ? "button" : "div", { class: "g-dv-guess" + (e.by === ctx.me ? " me" : "") + fresh + (tap ? " tap" : ""), onclick: tap || null },
        h("span", null, nameOf(ctx, e.by)), h("b", null, e.t), tap ? h("em", null, "Valider ✔") : null);
    });
    feedEl.replaceChildren(...(rows.length ? rows.reverse() : [empty ? h("div", { class: "g-dv-empty" }, empty) : null]));
  };
}

export const avatarName = (ctx, id) => (id === ctx.me ? "Toi" : nameOf(ctx, id));

// anime la zone principale seulement quand son contenu change vraiment (pas à chaque réponse)
export function popper(main) {
  let k = "";
  return (key) => { if (key !== k) { k = key; for (const c of main.children) { c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop"); } } };
}
