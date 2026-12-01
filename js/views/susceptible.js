import { h } from "../ui.js";
import * as V from "../games/lib/ambiance_view.js";
import { item, cardOf, titles } from "../games/susceptible.js";

const P = "g-susceptible";
export const scoreOf = (s, id) => s.scores[id];
export function scoreLabel(sc, s, id) {
  const t = s && s.hist ? titles(s)[id] : null;
  return t ? `${sc} pts · ${t.e} ${t.t}` : `${sc} pts`;
}

const question = (i) => h("span", null, h("span", { class: `${P}-qn` }, "Qui est le plus susceptible de "), V.typo(item(i).t), "\u00a0?");

function vote(ctx) {
  const s = ctx.state, me = ctx.me;
  const box = h("div", { class: `${P}-stage` }, V.bigCard(P, { cls: "main", emoji: "👉", kicker: item(cardOf(s)).c, text: question(cardOf(s)) }));
  if (!s.ids.includes(me) || me in s.ans) {
    box.append(h("div", { class: `${P}-sent` }, "🤫 Vote envoyé en secret !"));
    return box;
  }
  let t = null;
  const send = h("button", { class: "btn green block big", disabled: true, onclick: () => { send.disabled = true; ctx.sfx.ok(); ctx.buzz(15); ctx.act({ type: "vote", t }); } }, "Choisis un joueur");
  const tiles = s.ids.map((id) => {
    const self = id === me;
    const b = h("button", { class: `${P}-pl${self && !s.self ? " off" : ""}`, disabled: self && !s.self, onclick: () => { ctx.sfx.tap(); t = id; refresh(); } },
      V.av(ctx, P, id, 54), h("span", null, self ? "Moi" : V.nm(ctx, id)));
    b.dataset.id = id;
    return b;
  });
  const refresh = () => {
    tiles.forEach((b) => b.classList.toggle("on", b.dataset.id === t));
    send.disabled = !t;
    send.textContent = t ? `Voter pour ${t === me ? "moi" : V.nm(ctx, t)}` : "Choisis un joueur";
  };
  box.append(h("div", { class: `${P}-grid n${Math.min(s.ids.length, 8)}` }, tiles), send);
  return box;
}

function reveal(ctx) {
  const s = ctx.state, L = s.last;
  const tot = Math.max(1, Object.values(L.counts).reduce((a, b) => a + b, 0));
  const ranked = s.ids.filter((id) => L.counts[id]).sort((a, b) => L.counts[b] - L.counts[a]);
  const nobody = s.ids.filter((id) => L.ans[id] == null);
  const box = h("div", { class: `${P}-stage` }, h("div", { class: `${P}-mini` }, question(L.card)));
  const top = L.win.length ? L.win : ranked.slice(0, 1);
  if (top.length) box.append(h("div", { class: `${P}-crown` }, top.map((id) => h("span", { class: `${P}-cw` }, h("i", null, "👑"), V.av(ctx, P, id, 54, "pop"), h("b", null, id === ctx.me ? "Toi !" : V.nm(ctx, id))))));
  box.append(h("div", { class: `${P}-res` }, ranked.map((id) => V.pctBar(P, {
    label: h("span", { class: `${P}-rl` }, V.av(ctx, P, id, 28), id === ctx.me ? "Toi" : V.nm(ctx, id), h("small", null, ` · ${L.counts[id]} voix`)),
    pct: Math.round((100 * L.counts[id]) / tot), win: L.win.includes(id),
    kids: s.ids.filter((v) => L.ans[v] === id).map((v) => V.av(ctx, P, v, 24)),
  }))));
  if (nobody.length) box.append(h("div", { class: `${P}-hint` }, `Pas de vote : ${nobody.map((id) => V.nm(ctx, id)).join(", ")}`));
  if (s.score === "maj" && !L.win.length) box.append(h("div", { class: `${P}-hint` }, "Aucune majorité (2 voix minimum) : pas de point cette fois."));
  box.append(V.gains(ctx, P, s.ids, L.pts));
  return box;
}

function end(ctx) {
  const s = ctx.state, T = titles(s);
  return h("div", { class: `${P}-stage` },
    h("div", { class: `${P}-titles` }, h("div", { class: `${P}-finalt` }, "🏅 Les titres de la soirée"),
      s.ids.map((id, i) => h("div", { class: `${P}-ttl`, style: { animationDelay: i * 90 + "ms" } }, h("span", { class: `${P}-tte` }, T[id].e), V.av(ctx, P, id, 44),
        h("div", { class: `${P}-ttx` }, h("b", null, `${id === ctx.me ? "Toi" : V.nm(ctx, id)} : ${T[id].t}`),
          h("small", null, T[id].of ? `${T[id].d} (${V.nm(ctx, T[id].of)})` : T[id].d),
          T[id].best != null ? h("small", { class: `${P}-ttb` }, `Élu pour : ${V.typo(item(T[id].best).t)}`) : null)))),
    V.finalBoard(ctx, P, s));
}

export function mount(root, ctx) {
  return V.driver(root, ctx, P, "#9333EA", {
    header: (c) => V.header(c, P, c.state, { label: "Question", tag: c.state.score === "elu" ? "👑 Mode élu" : "🧠 Majorité" }),
    key: (c) => { const s = c.state; return [s.phase, s.ri, c.me in s.ans ? 1 : 0].join(":"); },
    main: (c) => (c.state.done ? end(c) : c.state.phase === "vote" ? vote(c) : reveal(c)),
    foot: (c) => {
      const s = c.state;
      if (s.done) return null;
      return s.phase === "reveal" ? V.readyZone(c, P, s) : V.waitRow(c, P, s.ids, (id) => id in s.ans);
    },
    sound: (c) => { if (c.state.last.pts[c.me]) c.sfx.coin(); else c.sfx.card(); },
  });
}
