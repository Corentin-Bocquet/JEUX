import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { toAct, top, cardsOf, isSpecial, shapeOf, colorOf, SP, keyOf, cardName } from "../games/totem.js";

export const scoreOf = (s, id) => cardsOf(s, id);
export const scoreLabel = (n) => (n === 0 ? "plus de carte !" : `${n} carte${n > 1 ? "s" : ""}`);

// ------------------------------------------------ dessins des cartes (SVG 100 x 100)
const HEX = ["#E5484D", "#2563EB", "#16A34A", "#E0A100"];
const star = (n, R, r) => {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2, rr = i % 2 ? r : R;
    d += (i ? "L" : "M") + (50 + rr * Math.cos(a)).toFixed(1) + " " + (50 + rr * Math.sin(a)).toFixed(1);
  }
  return d + "Z";
};
const SHAPE_SVG = [
  (c) => `<path d="${star(5, 42, 18)}" fill="${c}"/>`,
  (c) => `<path d="${star(6, 42, 22)}" fill="${c}"/>`,
  (c) => `<circle cx="50" cy="50" r="36" fill="${c}"/>`,
  (c) => `<circle cx="50" cy="50" r="30" fill="none" stroke="${c}" stroke-width="14"/>`,
  (c) => `<path d="M38 12h24v26h26v24H62v26H38V62H12V38h26z" fill="${c}"/>`,
  (c) => `<path d="M38 12h24v26h26v24H62v26H38V62H12V38h26z" fill="${c}" transform="rotate(45 50 50)"/>`,
  (c) => `<path d="M50 10L90 84H10z" fill="${c}"/>`,
  (c) => `<path d="M50 8L88 52H64v38H36V52H12z" fill="${c}"/>`,
  (c) => `<path d="M50 6L92 50L50 94L8 50z" fill="${c}"/>`,
  (c) => `<rect x="16" y="16" width="68" height="68" rx="6" fill="${c}"/>`,
  (c) => `<path d="M8 50q10.5-22 21 0t21 0t21 0t21 0" fill="none" stroke="${c}" stroke-width="14" stroke-linecap="round"/>`,
  (c) => `<path d="M58 6L18 56h26L34 94l48-54H54z" fill="${c}"/>`,
];
const ARROWS_OUT = `<g fill="#1C1C48"><path d="M50 4l14 18H56v14H44V22H36z"/><path d="M50 96l14-18H56V64H44v14H36z"/><path d="M4 50l18-14v8h14v12H22v8z"/><path d="M96 50l-18-14v8H64v12h14v8z"/></g>`;
const ARROWS_IN = `<g fill="#1C1C48"><path d="M50 42l14-18H56V8H44v16H36z"/><path d="M50 58l14 18H56v16H44V76H36z"/><path d="M42 50L24 36v8H8v12h16v8z"/><path d="M58 50l18-14v8h16v12H76v8z"/></g>`;
const QUAD = HEX.map((c, i) => `<path d="M50 50L${[50, 94, 50, 6][i]} ${[6, 50, 94, 50][i]}A44 44 0 0 1 ${[94, 50, 6, 50][i]} ${[50, 94, 50, 6][i]}z" fill="${c}"/>`).join("");
export function symbolSVG(c) {
  if (c === SP.ALL) return ARROWS_OUT;
  if (c === SP.RUSH) return ARROWS_IN;
  if (c === SP.COLOR) return QUAD;
  return SHAPE_SVG[shapeOf(c)](HEX[colorOf(c)]);
}
export function cardEl(c, cls = "") {
  if (c == null) return h("div", { class: "g-totem-card empty " + cls }, h("span", null, "vide"));
  return h("div", { class: "g-totem-card " + (isSpecial(c) ? "sp " : "") + cls, title: cardName(c), "aria-label": cardName(c),
    html: `<svg viewBox="0 0 100 100" aria-hidden="true">${symbolSVG(c)}</svg>` });
}
const TOTEM_SVG = `<svg viewBox="0 0 80 140" aria-hidden="true">
  <defs><linearGradient id="g-totem-wood" x1="0" x2="1"><stop offset="0" stop-color="#7A4A22"/><stop offset=".45" stop-color="#C98A4B"/><stop offset="1" stop-color="#6B3E1C"/></linearGradient></defs>
  <ellipse cx="40" cy="132" rx="30" ry="7" fill="rgba(0,0,0,.35)"/>
  <rect x="16" y="20" width="48" height="112" rx="14" fill="url(#g-totem-wood)"/>
  <rect x="10" y="8" width="60" height="26" rx="12" fill="url(#g-totem-wood)"/>
  <circle cx="30" cy="56" r="7" fill="#FFF3D6"/><circle cx="50" cy="56" r="7" fill="#FFF3D6"/>
  <circle cx="31" cy="57" r="3.4" fill="#2B1608"/><circle cx="51" cy="57" r="3.4" fill="#2B1608"/>
  <path d="M28 78q12 10 24 0" stroke="#2B1608" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M18 98h44M18 110h44" stroke="rgba(43,22,8,.35)" stroke-width="3"/>
  <path d="M22 14h36" stroke="rgba(255,255,255,.35)" stroke-width="3" stroke-linecap="round"/>
</svg>`;

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-totem" });
  const info = h("div", { class: "turnmsg" });
  const opps = h("div", { class: "g-totem-opps" });
  const totemBtn = h("button", { class: "g-totem-totem", "aria-label": "Attraper le totem", html: TOTEM_SVG });
  const pot = h("div", { class: "g-totem-pot" });
  const banner = h("div", { class: "g-totem-banner" });
  const center = h("div", { class: "g-totem-center" }, totemBtn, pot, banner);
  const mine = h("div", { class: "g-totem-me" });
  el.append(info, opps, center, mine);
  root.append(el);
  let seenSeq = ctx0.state.last ? ctx0.state.last.seq : 0;
  let fresh = {}, bannerT = 0, grabbedAt = -1;

  totemBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const s = ctx.state;
    if (s.done || !s.order.includes(ctx.me) || grabbedAt === s.ev) return;
    grabbedAt = s.ev;
    totemBtn.classList.remove("grab"); void totemBtn.offsetWidth; totemBtn.classList.add("grab");
    ctx.sfx.tap(); ctx.buzz(20);
    ctx.act({ type: "grab", ev: s.ev });
  });
  function flip() {
    const s = ctx.state;
    if (s.duel || s.order[s.cur] !== ctx.me || !s.hand[ctx.me].length) return;
    ctx.sfx.card();
    ctx.act({ type: "flip" });
  }

  function say(txt, kind) {
    clearTimeout(bannerT);
    banner.textContent = txt;
    banner.className = "g-totem-banner show " + (kind || "");
    bannerT = setTimeout(() => (banner.className = "g-totem-banner"), 1700);
  }

  function react(s) {
    const L = s.last;
    if (!L) return;
    fresh = {};
    if (L.kind === "flip") {
      fresh[L.by] = 1;
      (L.all || []).forEach(([id]) => (fresh[id] = 1));
      if (L.card === SP.ALL) say("Tous ensemble !", "sp");
      else if (L.card === SP.RUSH) say("Ruée sur le totem !", "sp");
      else if (L.card === SP.COLOR) say("Les couleurs comptent !", "sp");
      if (L.card === SP.RUSH || (s.duel && s.duel.ids.includes(ctx.me))) ctx.buzz(10);
    } else if (L.kind === "grab") {
      const who = L.by === ctx.me ? "Tu" : nameOf(ctx, L.by);
      if (!L.ok) {
        const n = (L.gain || {})[L.by] || 0;
        say(L.by === ctx.me ? `Raté ! Tu ramasses ${n} carte${n > 1 ? "s" : ""}` : `Fausse alerte de ${who} : +${n} carte${n > 1 ? "s" : ""}`, "bad");
        L.by === ctx.me ? (ctx.sfx.bad(), ctx.buzz([40, 40, 40])) : ctx.sfx.card();
      } else if (L.rush) {
        say(`${L.by === ctx.me ? "Tu gagnes la ruée" : who + " gagne la ruée"} : ${L.moved} carte${L.moved > 1 ? "s" : ""} sous le totem`, "ok");
        L.by === ctx.me ? ctx.sfx.coin() : ctx.sfx.card();
      } else {
        const lost = (L.losers || []).includes(ctx.me);
        const tot = Object.values(L.gain || {}).reduce((a, b) => a + b, 0);
        say(L.by === ctx.me ? `Totem ! Tu refiles ${tot} carte${tot > 1 ? "s" : ""}` : lost ? `${nameOf(ctx, L.by)} est plus rapide : tu ramasses ${(L.gain || {})[ctx.me]} cartes` : `${nameOf(ctx, L.by)} remporte le duel !`, L.by === ctx.me ? "ok" : lost ? "bad" : "");
        L.by === ctx.me ? ctx.sfx.ok() : lost ? ctx.sfx.bad() : ctx.sfx.card();
      }
    }
  }

  function seat(s, id, cls) {
    const c = top(s, id);
    const hl = s.help && s.duel && s.duel.kind === "match" && s.duel.ids.includes(id);
    const turn = !s.duel && !s.done && s.order[s.cur] === id;
    const left = s.hand[id].length;
    return h("div", { class: `g-totem-seat ${cls}${turn ? " turn" : ""}${cardsOf(s, id) === 0 ? " won" : ""}` },
      h("div", { class: "g-totem-name" }, id === ctx.me ? "Toi" : nameOf(ctx, id)),
      cardEl(c, (fresh[id] ? "fresh " : "") + (hl ? "hl" : "")),
      h("div", { class: "g-totem-count" }, h("i", { class: "g-totem-mini" }), `${left}`, h("span", { class: "dim" }, ` · ${s.up[id].length} vues`)));
  }

  function ui() {
    const s = ctx.state;
    const me = ctx.me;
    const playing = s.order.includes(me);
    const who = toAct(s);
    const myTurn = !s.duel && who[0] === me;
    // bandeau
    let txt, mineCls = false;
    if (s.done) txt = "Partie terminée";
    else if (s.duel && s.duel.kind === "rush") { txt = "RUÉE : attrape le totem !"; mineCls = playing; }
    else if (s.duel) {
      txt = s.help ? (s.duel.ids.includes(me) ? "Duel ! Attrape le totem, vite !" : "Duel entre " + s.duel.ids.map((x) => nameOf(ctx, x)).join(" et ")) : "Ouvre l'œil…";
      mineCls = s.help && s.duel.ids.includes(me);
    } else if (myTurn) { txt = "À toi : touche ta pioche pour retourner"; mineCls = true; }
    else txt = `${nameOf(ctx, who[0])} retourne une carte…`;
    info.className = "turnmsg" + (mineCls ? " me" : "");
    info.textContent = txt;
    // adversaires
    const others = s.order.filter((id) => id !== me || !playing);
    opps.className = "g-totem-opps n" + Math.min(others.length, 7);
    el.classList.toggle("many", others.length >= 4);
    opps.replaceChildren(others.map((id) => seat(s, id, "opp")));
    // centre
    pot.textContent = s.pot.length ? `${s.pot.length} sous le totem` : "";
    if (s.colorMode) pot.textContent = (pot.textContent ? pot.textContent + " · " : "") + "duels sur la couleur";
    totemBtn.disabled = s.done || !playing;
    totemBtn.classList.toggle("hot", !!(s.duel && (s.duel.kind === "rush" || (s.help && s.duel.ids.includes(me)))));
    // moi
    if (!playing) { mine.replaceChildren(); return; }
    const myTop = top(s, me);
    const hl = s.help && s.duel && s.duel.kind === "match" && s.duel.ids.includes(me);
    const pile = h("button", { class: "g-totem-pile" + (myTurn ? " go" : ""), disabled: !myTurn, onclick: flip, "aria-label": "Retourner une carte" },
      h("span", { class: "g-totem-back" }), h("span", { class: "g-totem-back" }), h("span", { class: "g-totem-back" },
        h("b", null, s.hand[me].length)));
    mine.replaceChildren(
      h("div", { class: "g-totem-mycol" }, pile, h("div", { class: "g-totem-lbl" }, myTurn ? "Retourne !" : "Ta pioche")),
      h("div", { class: "g-totem-mycol" }, cardEl(myTop, "big " + (fresh[me] ? "fresh " : "") + (hl ? "hl" : "")), h("div", { class: "g-totem-lbl" }, `Ton tas : ${s.up[me].length}`)));
  }

  function update(c) {
    ctx = c;
    const s = c.state;
    if (s.last && s.last.seq !== seenSeq) {
      seenSeq = s.last.seq;
      react(s);
    } else fresh = {};
    ui();
  }
  ui();
  return { update, destroy() { clearTimeout(bannerT); } };
}
