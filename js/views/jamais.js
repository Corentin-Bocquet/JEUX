import { h } from "../ui.js";
import * as V from "../games/lib/ambiance_view.js";
import { item, cardOf } from "../games/jamais.js";

const P = "g-jamais";
export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (sc) => `${sc} pts`;

const phrase = (i) => h("span", null, h("span", { class: `${P}-jn` }, "Je n'ai jamais "), V.typo(item(i).t), "…");

function ask(ctx) {
  const s = ctx.state, me = ctx.me, N = s.ids.length;
  const box = h("div", { class: `${P}-stage` }, V.bigCard(P, { cls: "main", emoji: "🙊", kicker: item(cardOf(s)).c, text: phrase(cardOf(s)) }));
  if (!s.ids.includes(me) || me in s.ans) {
    box.append(h("div", { class: `${P}-sent` }, "🤫 Réponse envoyée en secret !"));
    return box;
  }
  let v = null, g = null;
  const send = h("button", { class: "btn green block big", disabled: true, onclick: () => { send.disabled = true; ctx.sfx.ok(); ctx.buzz(15); ctx.act({ type: "answer", v, g }); } }, "Valider");
  const yes = h("button", { class: `${P}-yn yes`, onclick: () => setV(true) }, h("span", null, "🙋"), "Moi si !");
  const no = h("button", { class: `${P}-yn no`, onclick: () => setV(false) }, h("span", null, "🙅"), "Jamais");
  const chips = Array.from({ length: N + 1 }, (_, k) => h("button", { class: `${P}-nb`, onclick: () => setG(k) }, k));
  const step2 = h("div", { class: `${P}-step dim2` }, h("div", { class: `${P}-stept` }, h("b", null, "2"), " Combien l'ont déjà fait ? ", h("small", null, "(toi compris)")), h("div", { class: `${P}-nbs` }, chips));
  const refresh = () => {
    yes.classList.toggle("on", v === true); no.classList.toggle("on", v === false);
    yes.classList.toggle("off", v === false); no.classList.toggle("off", v === true);
    chips.forEach((c, k) => c.classList.toggle("on", k === g));
    step2.classList.toggle("dim2", v === null);
    send.disabled = v === null || g === null;
    send.textContent = v === null ? "Réponds d'abord" : g === null ? "Choisis un nombre" : `Valider : ${v ? "Moi si" : "Jamais"} · ${g} sur ${N}`;
  };
  function setV(x) { ctx.sfx.tap(); v = x; refresh(); }
  function setG(k) { ctx.sfx.tap(); g = k; refresh(); }
  refresh();
  box.append(h("div", { class: `${P}-step` }, h("div", { class: `${P}-stept` }, h("b", null, "1"), " Et toi ?"), h("div", { class: `${P}-two` }, yes, no)), step2, send);
  return box;
}

function reveal(ctx) {
  const s = ctx.state, L = s.last, N = s.ids.length;
  const did = s.ids.filter((id) => L.ans[id].v === true), not = s.ids.filter((id) => L.ans[id].v === false);
  const box = h("div", { class: `${P}-stage` },
    h("div", { class: `${P}-mini` }, phrase(L.card)),
    h("div", { class: `${P}-big` }, h("b", null, L.count), h("span", null, ` sur ${N} l'${L.count > 1 ? "ont" : "a"} déjà fait !`)));
  if (s.anon) box.append(h("div", { class: `${P}-anon` }, "🙈 Révélation anonyme : mystère sur qui…"));
  else box.append(h("div", { class: `${P}-cols` },
    h("div", { class: `${P}-col yes` }, h("div", { class: `${P}-colh` }, `🙋 Moi si (${did.length})`), h("div", { class: `${P}-avs` }, did.map((id) => V.who(ctx, P, id, 38, "pop")))),
    h("div", { class: `${P}-col no` }, h("div", { class: `${P}-colh` }, `🙅 Jamais (${not.length})`), h("div", { class: `${P}-avs` }, not.map((id) => V.who(ctx, P, id, 38, "pop"))))));
  box.append(V.gains(ctx, P, s.ids, L.pts, (id) => (L.ans[id].g == null ? "absent" : `🎯 ${L.ans[id].g}`)));
  return box;
}

export function mount(root, ctx) {
  return V.driver(root, ctx, P, "#EA580C", {
    header: (c) => V.header(c, P, c.state, { label: "Phrase", tag: c.state.theme || null }),
    key: (c) => { const s = c.state; return [s.phase, s.ri, s.ans[c.me] ? 1 : 0].join(":"); },
    main: (c) => (c.state.done ? V.finalBoard(c, P, c.state) : c.state.phase === "ans" ? ask(c) : reveal(c)),
    foot: (c) => {
      const s = c.state;
      if (s.done) return null;
      return s.phase === "reveal" ? V.readyZone(c, P, s) : V.waitRow(c, P, s.ids, (id) => id in s.ans);
    },
    sound: (c) => { const p = c.state.last.pts[c.me]; if (p) c.sfx.coin(); else c.sfx.card(); },
  });
}
