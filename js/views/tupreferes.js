import { h } from "../ui.js";
import * as V from "../games/lib/ambiance_view.js";
import { item, cardOf } from "../games/tupreferes.js";

const P = "g-tupreferes";
const cap = (t) => V.typo(t.charAt(0).toUpperCase() + t.slice(1));
export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (sc) => `${sc} pts`;

function ask(ctx) {
  const s = ctx.state, me = ctx.me, it = item(cardOf(s)), devin = s.score === "devin";
  const box = h("div", { class: `${P}-stage` }, h("div", { class: `${P}-title` }, "Tu préfères…"));
  const done = !s.ids.includes(me) || me in s.ans;
  let v = null, p = null;
  const opt = (k) => h("button", { class: `${P}-opt ${k}`, disabled: done, onclick: () => { ctx.sfx.tap(); v = k; refresh(); } },
    h("span", { class: `${P}-ol` }, k.toUpperCase()), h("span", { class: `${P}-ot` }, cap(it[k])));
  const A = opt("a"), B = opt("b");
  box.append(h("div", { class: `${P}-duel` }, A, h("div", { class: `${P}-ou` }, "OU"), B));
  if (done) { box.append(h("div", { class: `${P}-sent` }, "🤫 Choix envoyé en secret !")); return box; }
  const pa = h("button", { class: `${P}-pr`, onclick: () => { ctx.sfx.tap(); p = "a"; refresh(); } }, "A");
  const pb = h("button", { class: `${P}-pr`, onclick: () => { ctx.sfx.tap(); p = "b"; refresh(); } }, "B");
  const pred = h("div", { class: `${P}-predict` }, h("span", null, "🔮 Et la majorité, elle choisit ?"), h("div", { class: `${P}-prs` }, pa, pb));
  const send = h("button", { class: "btn green block big", disabled: true, onclick: () => { send.disabled = true; ctx.sfx.ok(); ctx.buzz(15); ctx.act({ type: "answer", v, p: devin ? p : undefined }); } });
  function refresh() {
    A.classList.toggle("on", v === "a"); B.classList.toggle("on", v === "b");
    A.classList.toggle("off", v === "b"); B.classList.toggle("off", v === "a");
    pa.classList.toggle("on", p === "a"); pb.classList.toggle("on", p === "b");
    pred.classList.toggle("dim2", v === null);
    const ready = v && (!devin || p);
    send.disabled = !ready;
    send.textContent = !v ? "Choisis A ou B" : !ready ? "Devine la majorité" : devin ? `Valider : ${v.toUpperCase()}, majorité ${p.toUpperCase()}` : `Valider : ${v.toUpperCase()}`;
  }
  refresh();
  if (devin) box.append(pred);
  box.append(send);
  return box;
}

function reveal(ctx) {
  const s = ctx.state, L = s.last, it = item(L.card), tot = Math.max(1, L.ca + L.cb);
  const side = (k) => V.pctBar(P, {
    label: h("span", { class: `${P}-rl` }, h("b", { class: `${P}-ol sm ${k}` }, k.toUpperCase()), cap(it[k])),
    pct: Math.round((100 * (k === "a" ? L.ca : L.cb)) / tot), cls: k, win: L.maj === k,
    kids: s.ids.filter((id) => L.ans[id].v === k).map((id) => V.who(ctx, P, id, 30, "pop")),
  });
  const mine = L.ans[ctx.me];
  const verdict = L.maj ? `La majorité préfère ${L.maj.toUpperCase()} !` : "Égalité parfaite !";
  return h("div", { class: `${P}-stage` },
    h("div", { class: `${P}-big` }, L.maj ? "🏆 " : "⚖️ ", verdict),
    h("div", { class: `${P}-res` }, side("a"), side("b")),
    mine && mine.v && s.score === "devin" ? h("div", { class: `${P}-hint` }, `Tu avais choisi ${mine.v.toUpperCase()} et prédit ${mine.p.toUpperCase()}.`) : null,
    V.gains(ctx, P, s.ids, L.pts, s.score === "devin" ? (id) => (L.ans[id].p ? `🔮 ${L.ans[id].p.toUpperCase()}` : "pas de réponse") : null));
}

export function mount(root, ctx) {
  return V.driver(root, ctx, P, "#16A34A", {
    header: (c) => V.header(c, P, c.state, { label: "Dilemme", tag: c.state.theme || (c.state.score === "foule" ? "🐑 Foule" : "🔮 Devin") }),
    key: (c) => { const s = c.state; return [s.phase, s.ri, c.me in s.ans ? 1 : 0].join(":"); },
    main: (c) => (c.state.done ? V.finalBoard(c, P, c.state) : c.state.phase === "ans" ? ask(c) : reveal(c)),
    foot: (c) => {
      const s = c.state;
      if (s.done) return null;
      return s.phase === "reveal" ? V.readyZone(c, P, s) : V.waitRow(c, P, s.ids, (id) => id in s.ans);
    },
    sound: (c) => { if (c.state.last.pts[c.me]) c.sfx.coin(); else c.sfx.card(); },
  });
}
