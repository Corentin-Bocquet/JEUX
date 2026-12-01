import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { item, core, qStart, qEnd, question, REVEAL_MS, START_MS } from "../games/charades.js";
import { hintCount, masked, letterPos } from "../games/lib/dessine_txt.js";

export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (n, s, id) => `${n} pts · ${s.good[id] || 0} trouvée${(s.good[id] || 0) > 1 ? "s" : ""}`;
const P = "g-charades";
const sec = (ms) => (ms / 1000).toFixed(1).replace(".", ",") + " s";

export function mount(root, ctx0) {
  let ctx = ctx0, dead = false;
  const el = h("div", { class: P });
  root.append(el);
  const top = h("div", { class: `${P}-top` });
  const main = h("div", { class: `${P}-main` });
  el.append(top, main);

  // éléments gardés d'un affichage à l'autre (le champ garde le focus)
  const input = h("input", { class: `${P}-in`, type: "text", maxlength: 40, autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "send", placeholder: "Ta réponse…", "aria-label": "Ta réponse" });
  const form = h("form", { class: `${P}-form`, onsubmit: (e) => { e.preventDefault(); send(); } }, input, h("button", { class: `btn green ${P}-send`, type: "submit", "aria-label": "Envoyer" }, "➤"));
  const maskBox = h("div", { class: `${P}-mask` });
  const fb = h("div", { class: `${P}-fb` });
  const chips = h("div", { class: `${P}-chips` });
  const clock = h("span", { class: `${P}-clock` });
  const barI = h("i");

  let key = "", maskKey = "", lastMiss = "", timeKey = "", lastQi = -1;
  const ph = (s) => (s.done ? "end" : Date.now() < qStart(s) ? (s.last ? "reveal" : "intro") : "ask");

  function send() {
    const s = ctx.state, v = input.value.trim();
    if (!v || ph(s) !== "ask" || ctx.me in s.found || !s.ids.includes(ctx.me)) return;
    input.value = "";
    ctx.act({ type: "guess", t: v });
  }

  function draw() {
    const s = ctx.state, p = ph(s);
    const total = s.qs.length;
    const shown = p === "reveal" || p === "end" ? (s.last ? s.last.qi + 1 : total) : Math.min(s.qi + 1, total);
    const k = [p, s.qi, ctx.me in s.found ? 1 : 0].join(":");
    top.replaceChildren(
      h("div", { class: `${P}-bar` },
        h("span", { class: `${P}-num` }, p === "end" ? "Terminé" : `Énigme ${shown}/${total}`),
        p === "ask" ? h("span", { class: `${P}-tag ${question(s).t}` }, question(s).t === "c" ? "Charade" : "Devinette") : null,
        h("span", { class: `${P}-me` }, h("b", null, s.scores[ctx.me] ?? 0), " pts"),
        p === "ask" ? clock : null),
      h("div", { class: `${P}-prog` }, p === "ask" ? barI : h("i", { class: "soft", style: { width: `${(Math.min(s.qi, total) / total) * 100}%` } })));
    if (k !== key) {
      key = k; maskKey = "";
      if (p === "intro") main.replaceChildren(intro(s));
      else if (p === "ask") main.replaceChildren(ask(s));
      else main.replaceChildren(reveal(s, p));
    }
    if (p === "ask") { refreshMask(s); refreshFb(s); refreshChips(s); tickClock(s); }
    // sons
    if (s.last && s.last.qi !== lastQi && lastQi !== -1) { if (s.last.f[ctx.me]) ctx.sfx.ok(); else ctx.sfx.bad(); }
    lastQi = s.last ? s.last.qi : -2;
  }

  function intro(s) {
    return h("div", { class: `${P}-intro` },
      h("div", { class: `${P}-ready` }, "Prêt ?"),
      h("div", { class: "dim" }, `${s.qs.length} énigmes. Tout le monde cherche en même temps : tape ta réponse !`),
      h("div", { class: `${P}-cd` }, h("i", { style: { animationDuration: Math.max(0, qStart(s) - Date.now()) + "ms" } })));
  }

  function ask(s) {
    const it = question(s);
    const mine = s.found[ctx.me];
    const card = h("div", { class: `${P}-card ${it.t}` },
      h("div", { class: `${P}-lines` }, it.lines.map((l, i) => h("p", { class: it.t === "c" && i === it.lines.length - 1 ? "tout" : "" }, l))));
    input.value = "";
    const box = h("div", { class: `${P}-ask` }, card, maskBox,
      mine ? h("div", { class: `${P}-yay` }, "🎉 Trouvé : ", h("b", null, it.a), h("span", { class: `${P}-plus` }, `+${mine.p}`)) : form,
      fb, chips);
    if (!mine) setTimeout(() => { if (!dead && document.activeElement !== input && matchMedia("(pointer: fine)").matches) input.focus(); }, 50);
    return box;
  }

  function refreshMask(s) {
    const it = question(s);
    const word = core(it.a);
    const found = ctx.me in s.found;
    const n = found ? 999 : hintCount(letterPos(word).length, (Date.now() - qStart(s)) / s.dur, s.hints);
    const mk = s.qi + ":" + n;
    if (mk === maskKey) return;
    if (maskKey && !found && n) ctx.sfx.tap();
    maskKey = mk;
    maskBox.replaceChildren(h("div", { class: `${P}-letters${letterPos(word).length > 12 ? " long" : ""}` },
      masked(word, s.ho, n).map((x) => (x.gap ? h("span", { class: `${P}-gap` }, x.ch === " " ? "" : x.ch) : h("span", { class: `${P}-l${x.show ? " on" : ""}` }, x.show ? x.ch.toUpperCase() : "")))),
      h("small", { class: "dim" }, found ? "Bravo !" : `${letterPos(word).length} lettres${s.hints ? " · des lettres apparaissent avec le temps" : ""}`));
  }

  function refreshFb(s) {
    const m = s.miss[ctx.me];
    const mk = s.qi + ":" + JSON.stringify(m || null);
    if (mk === lastMiss) return;
    const isNew = lastMiss && m;
    lastMiss = mk;
    fb.className = `${P}-fb` + (m ? (m[1] === 1 ? " close" : " bad") : "");
    if (isNew) { if (m[1] === 1) ctx.sfx.tap(); else { ctx.sfx.bad(); ctx.buzz(25); } void fb.offsetWidth; fb.classList.add("shake"); }
    fb.replaceChildren(m ? (m[1] === 1 ? ["🔥 Presque ! ", h("b", null, `« ${m[0]} »`), " est tout proche"] : ["✗ ", h("b", null, `« ${m[0]} »`), " : non, essaie encore"]) : null);
  }

  function refreshChips(s) {
    const mk = s.qi + ":" + Object.keys(s.found).join(",");
    if (chips.dataset.k === mk) return;
    if (chips.dataset.k && chips.dataset.k.split(":")[0] === String(s.qi)) { const nw = Object.keys(s.found).filter((id) => id !== ctx.me); if (nw.length) ctx.sfx.coin(); }
    chips.dataset.k = mk;
    if (s.ids.length < 2) { chips.replaceChildren(); return; }
    chips.replaceChildren(s.ids.map((id) => h("span", { class: `${P}-chip${id in s.found ? " done" : ""}` }, id in s.found ? "✓ " : "… ", id === ctx.me ? "Toi" : nameOf(ctx, id))));
  }

  function tickClock(s) {
    const left = qEnd(s) - Date.now();
    const n = Math.max(0, Math.ceil(left / 1000));
    clock.textContent = `⏱ ${n}`;
    clock.classList.toggle("hot", n <= 10);
    barI.style.width = Math.max(0, Math.min(100, (100 * left) / s.dur)) + "%";
    barI.className = n <= 10 ? "hot" : "";
  }

  function reveal(s, p) {
    const L = s.last;
    if (!L) return h("div", { class: `${P}-intro` }, h("div", { class: `${P}-ready` }, "Partie terminée !"));
    const it = item(L.q);
    const mine = L.f[ctx.me];
    const rows = s.ids.slice().sort((a, b) => ((L.f[b] && L.f[b].p) || 0) - ((L.f[a] && L.f[a].p) || 0)).map((id) => {
      const r = L.f[id];
      return h("div", { class: `${P}-res${r ? " ok" : ""}${id === ctx.me ? " me" : ""}` },
        h("span", null, r ? "✓" : "✗"), h("b", null, id === ctx.me ? "Toi" : nameOf(ctx, id)),
        h("span", { class: "dim small" }, r ? sec(r.ms) : "pas trouvé"), h("span", { class: `${P}-pts` }, r ? `+${r.p}` : "0"));
    });
    return h("div", { class: `${P}-reveal` },
      h("div", { class: `${P}-banner ${mine ? "ok" : "bad"}` }, mine ? `✓ Bien joué ! +${mine.p}` : "✗ Pas trouvé cette fois"),
      h("div", { class: `${P}-card ${it.t} small` },
        h("div", { class: `${P}-lines` }, it.lines.map((l) => h("p", null, l))),
        h("div", { class: `${P}-answer` }, "Réponse : ", h("b", null, it.a))),
      rows.length > 1 ? h("div", { class: `${P}-results` }, rows) : null,
      p === "end" ? h("div", { class: `${P}-next end` }, "🏁 Partie terminée !")
        : h("div", { class: `${P}-next` }, h("span", null, "Énigme suivante…"), h("div", { class: `${P}-cd` }, h("i", { style: { animationDuration: Math.max(0, qStart(s) - Date.now()) + "ms" } }))));
  }

  const tick = setInterval(() => {
    if (dead) return;
    const s = ctx.state;
    const p = ph(s);
    if (!key.startsWith(p + ":")) { draw(); return; }
    if (p === "ask") { tickClock(s); refreshMask(s); }
    const k = String(s.qi);
    if (p === "ask" && Date.now() > qEnd(s) + (ctx.isHost ? 400 : 5000) && timeKey !== k) { timeKey = k; ctx.act({ type: "time" }); }
  }, 250);

  draw();
  return { update(c) { ctx = c; draw(); }, destroy() { dead = true; clearInterval(tick); } };
}
export { REVEAL_MS, START_MS };
