import { h } from "../ui.js";
import * as V from "../games/lib/ambiance_view.js";
import { card, curId, levelNow, pointsFor } from "../games/actionverite.js";

const P = "g-actionverite";
const LV = { 1: ["Soft", "🌱"], 2: ["Fun", "🌶️"], 3: ["Audacieux", "🔥"] };
export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (sc) => `${sc} pts`;

const kindName = (k) => (k === "a" ? "Action" : "Vérité");
const lvlPill = (l) => h("span", { class: `${P}-lvl l${l}` }, LV[l][1], " ", LV[l][0]);

function cardFor(s, k, i, lvl) {
  const c = card(k, i);
  return V.bigCard(P, { cls: k === "a" ? "act" : "ver", emoji: k === "a" ? "🔥" : "💬", kicker: h("span", null, kindName(k), " · ", lvlPill(lvl), " · +", pointsFor(k, lvl), " pts"), text: V.typo(c.t) });
}

function pick(ctx) {
  const s = ctx.state, me = ctx.me, cur = curId(s), l = levelNow(s);
  if (cur !== me) {
    return h("div", { class: `${P}-stage` },
      h("div", { class: `${P}-spot` }, V.av(ctx, P, cur, 96, "pulse"), h("div", { class: `${P}-spotn` }, V.nm(ctx, cur)), h("div", { class: `${P}-spots` }, "choisit Action ou Vérité…")),
      h("div", { class: `${P}-hint` }, "Prépare-toi à voter !"));
  }
  const choose = (k) => { ctx.sfx.tap(); ctx.buzz(15); ctx.act({ type: "pick", k }); };
  return h("div", { class: `${P}-stage` },
    h("div", { class: `${P}-title` }, "À toi ! Tu choisis quoi ?"),
    h("div", { class: `${P}-two` },
      h("button", { class: `${P}-pick act`, onclick: () => choose("a") }, h("span", { class: `${P}-pe` }, "🔥"), h("b", null, "Action"), h("small", null, `+${pointsFor("a", l)} pts`)),
      h("button", { class: `${P}-pick ver`, onclick: () => choose("v") }, h("span", { class: `${P}-pe` }, "💬"), h("b", null, "Vérité"), h("small", null, `+${pointsFor("v", l)} pts`))),
    h("div", { class: `${P}-hint` }, "Niveau ", lvlPill(l), ` · 🃏 ${s.jok[me]} joker${s.jok[me] > 1 ? "s" : ""}`));
}

function doing(ctx) {
  const s = ctx.state, me = ctx.me, cur = curId(s), l = levelNow(s);
  const box = h("div", { class: `${P}-stage` }, cardFor(s, s.k, s.card, l));
  if (cur !== me) {
    box.append(h("div", { class: `${P}-doing` }, V.av(ctx, P, cur, 40, "pulse"), h("span", null, s.k === "v" ? `${V.nm(ctx, cur)} écrit sa réponse…` : `${V.nm(ctx, cur)} relève le défi…`)));
    return box;
  }
  const passBtn = s.jok[me] > 0
    ? h("button", { class: `btn ghost ${P}-pass`, onclick: () => { ctx.sfx.card(); ctx.act({ type: "pass" }); } }, `🃏 Changer de carte (${s.jok[me]})`)
    : h("button", { class: `btn ghost ${P}-pass`, onclick: () => { ctx.sfx.tap(); ctx.act({ type: "skip" }); } }, "Passer sans point");
  if (s.k === "v") {
    const ta = h("textarea", { class: `input ${P}-ta`, maxlength: 200, rows: 3, placeholder: "Ta réponse, en toute honnêteté…" });
    const send = h("button", { class: "btn green block", disabled: true, onclick: () => { const t = ta.value.trim(); if (!t) return; send.disabled = true; ctx.sfx.ok(); ctx.act({ type: "done", text: t }); } }, "Envoyer ma réponse");
    ta.addEventListener("input", () => { send.disabled = !ta.value.trim(); });
    box.append(ta, send, passBtn);
  } else {
    box.append(h("div", { class: `${P}-hint` }, "Fais-le pour de vrai (sur place ou face caméra), puis :"),
      h("button", { class: "btn green block big", onclick: (e) => { e.currentTarget.disabled = true; ctx.sfx.ok(); ctx.act({ type: "done" }); } }, "✅ C'est fait !"), passBtn);
  }
  return box;
}

function voting(ctx) {
  const s = ctx.state, me = ctx.me, cur = curId(s), l = levelNow(s);
  const voters = s.ids.filter((id) => id !== cur);
  const box = h("div", { class: `${P}-stage` }, cardFor(s, s.k, s.card, l));
  if (s.k === "v") box.append(h("div", { class: `${P}-bubble` }, V.av(ctx, P, cur, 36), h("div", null, h("small", null, `${cur === me ? "Ta réponse" : V.nm(ctx, cur)} :`), h("q", null, s.text))));
  else box.append(h("div", { class: `${P}-bubble` }, V.av(ctx, P, cur, 36), h("div", null, h("b", null, cur === me ? "Tu dis l'avoir fait !" : `${V.nm(ctx, cur)} dit l'avoir fait !`))));
  if (voters.includes(me) && !(me in s.ans)) {
    const vote = (ok) => { ctx.sfx.tap(); ctx.buzz(15); ctx.act({ type: "vote", ok }); };
    box.append(h("div", { class: `${P}-title small` }, s.k === "v" ? "Tu y crois ?" : "Défi relevé ?"),
      h("div", { class: `${P}-two` },
        h("button", { class: `${P}-vote yes`, onclick: () => vote(true) }, h("span", null, "👍"), "Validé"),
        h("button", { class: `${P}-vote no`, onclick: () => vote(false) }, h("span", null, "👎"), "Pas convaincu")));
  } else box.append(h("div", { class: `${P}-hint` }, cur === me ? "Les autres votent pour toi…" : "Vote envoyé !"));
  return box;
}

function reveal(ctx) {
  const s = ctx.state, L = s.last, me = ctx.me;
  const mine = L.who === me;
  const yes = Object.keys(L.votes).filter((id) => L.votes[id]), no = Object.keys(L.votes).filter((id) => !L.votes[id]);
  const head = L.skip
    ? h("div", { class: `${P}-verdict skip` }, "🙈 ", mine ? "Tu as passé ton tour" : `${V.nm(ctx, L.who)} a passé son tour`, h("small", null, "0 point"))
    : L.ok ? h("div", { class: `${P}-verdict ok` }, "🎉 ", mine ? "Validé pour toi !" : `Validé pour ${V.nm(ctx, L.who)} !`, h("small", null, `+${L.pts} pts`))
      : h("div", { class: `${P}-verdict bad` }, "😬 ", "Pas convaincus…", h("small", null, "0 point"));
  return h("div", { class: `${P}-stage` }, head,
    h("div", { class: `${P}-mini ${L.k === "a" ? "act" : "ver"}` }, h("b", null, `${L.k === "a" ? "🔥 Action" : "💬 Vérité"} · ${LV[L.lvl][0]}`), h("div", null, V.typo(card(L.k, L.card).t)), L.text ? h("q", null, L.text) : null),
    L.skip ? null : h("div", { class: `${P}-cols` },
      h("div", { class: `${P}-col yes` }, h("div", { class: `${P}-colh` }, `👍 Validé (${yes.length})`), h("div", { class: `${P}-avs` }, yes.map((id) => V.who(ctx, P, id, 34)))),
      h("div", { class: `${P}-col no` }, h("div", { class: `${P}-colh` }, `👎 Pas convaincu (${no.length})`), h("div", { class: `${P}-avs` }, no.map((id) => V.who(ctx, P, id, 34))))));
}

export function mount(root, ctx) {
  return V.driver(root, ctx, P, "#E11D48", {
    header: (c) => V.header(c, P, c.state, { label: "Tour", tag: c.state.done ? null : h("span", null, "Niveau ", lvlPill(c.state.phase === "reveal" ? c.state.last.lvl : levelNow(c.state))) }),
    key: (c) => { const s = c.state; return [s.phase, s.ri, s.card, s.ans[c.me] != null ? 1 : 0, s.phase === "reveal" ? 0 : s.jok[c.me]].join(":"); },
    main: (c) => {
      const s = c.state;
      if (s.done) return V.finalBoard(c, P, s);
      return s.phase === "pick" ? pick(c) : s.phase === "do" ? doing(c) : s.phase === "vote" ? voting(c) : reveal(c);
    },
    foot: (c) => {
      const s = c.state;
      if (s.done) return null;
      if (s.phase === "reveal") return V.readyZone(c, P, s);
      if (s.phase === "vote") return V.waitRow(c, P, s.ids.filter((id) => id !== curId(s)), (id) => id in s.ans);
      return null;
    },
    sound: (c) => { const L = c.state.last; if (L.ok) c.sfx.coin(); else c.sfx.bad(); },
  });
}
