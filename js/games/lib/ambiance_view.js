// Affichage commun des jeux d'ambiance : en-tête, grande carte, avatars, attente,
// bouton « Suivant », barres de pourcentage animées, classement final.
// Chaque jeu passe son préfixe CSS P (= "g-<id>") ; les styles sont dans css/g/<id>.css.
import { h } from "../../ui.js";
import { avatarHTML } from "../../avatar.js";
import { notReady } from "./ambiance.js";

// espaces insécables du français (avant ? ! : ; », après «)
export const typo = (t) => String(t).replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

export const nm = (ctx, id) => (ctx.players[id] ? ctx.players[id].name : "?");

export function av(ctx, P, id, size = 40, extra = "") {
  const p = ctx.players[id] || {};
  return h("span", { class: `${P}-av ${extra}`, style: { width: size + "px", height: size + "px" }, html: avatarHTML(p, size), title: p.name || "" });
}
// avatar + prénom
export function who(ctx, P, id, size = 36, extra = "") {
  return h("span", { class: `${P}-who ${extra}${id === ctx.me ? " me" : ""}` }, av(ctx, P, id, size), h("span", { class: `${P}-whon` }, id === ctx.me ? "Toi" : nm(ctx, id)));
}

export function header(ctx, P, s, { label, tag }) {
  const tot = s.n, i = Math.min(s.ri + 1, tot);
  return h("div", { class: `${P}-head` },
    h("div", { class: `${P}-bar` },
      h("span", { class: `${P}-num` }, s.done ? "Partie terminée" : `${label} ${i} / ${tot}`),
      tag ? h("span", { class: `${P}-tag` }, tag) : null,
      h("span", { class: `${P}-me` }, h("b", null, s.scores[ctx.me] ?? 0), " pts")),
    h("div", { class: `${P}-prog` }, h("i", { style: { width: `${(Math.min(s.ri + (s.phase === "reveal" ? 1 : 0), tot) / tot) * 100}%` } })));
}

// grande carte colorée : cls = variante de couleur
export function bigCard(P, { cls = "", kicker, text, sub, emoji }) {
  return h("div", { class: `${P}-card ${cls}` },
    emoji ? h("div", { class: `${P}-card-emo` }, emoji) : null,
    kicker ? h("div", { class: `${P}-kick` }, kicker) : null,
    h("div", { class: `${P}-text` }, text),
    sub ? h("div", { class: `${P}-sub` }, sub) : null);
}

// rangée d'avatars : qui a déjà répondu (coché) et qui réfléchit encore
export function waitRow(ctx, P, ids, isDone, label) {
  const left = ids.filter((id) => !isDone(id)).length;
  return h("div", { class: `${P}-wait` },
    h("div", { class: `${P}-waitl` }, label || (left ? `En attente de ${left} joueur${left > 1 ? "s" : ""}…` : "Tout le monde a répondu !")),
    h("div", { class: `${P}-avs` }, ids.map((id) => h("span", { class: `${P}-chk${isDone(id) ? " done" : ""}` }, av(ctx, P, id, 34), h("i", null, isDone(id) ? "✓" : "…")))));
}

// bouton « Suivant » de la révélation, avec qui est prêt
export function readyZone(ctx, P, s, label = "Suivant") {
  const me = ctx.me;
  const mineDone = !!s.ready[me] || !s.ids.includes(me);
  const last = s.ri + 1 >= s.n;
  const btn = h("button", { class: `btn ${last ? "gold" : "green"} block ${P}-next`, disabled: mineDone, onclick: () => { ctx.sfx.tap(); btn.disabled = true; ctx.act({ type: "next" }); } },
    mineDone ? "Prêt ! On attend les autres…" : last ? "Voir le classement 🏆" : label + " ➜");
  return h("div", { class: `${P}-readyz` }, btn,
    waitRow(ctx, P, s.ids, (id) => !!s.ready[id], notReady(s).length ? `${s.ids.length - notReady(s).length} / ${s.ids.length} prêts` : "C'est reparti !"));
}

// barre de pourcentage animée (largeur 0 puis pct) avec nombre qui défile
export function pctBar(P, { label, pct, cls = "", win, kids }) {
  const fill = h("i", { style: { width: "0%" } });
  const num = h("b", { class: `${P}-pctn` }, "0 %");
  const el = h("div", { class: `${P}-pct ${cls}${win ? " win" : ""}` },
    h("div", { class: `${P}-pcttop` }, h("span", { class: `${P}-pctl` }, label), num),
    h("div", { class: `${P}-pctbar` }, fill), kids ? h("div", { class: `${P}-avs left` }, kids) : null);
  requestAnimationFrame(() => requestAnimationFrame(() => { fill.style.width = pct + "%"; }));
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / 900); num.textContent = Math.round(pct * (1 - (1 - k) ** 3)) + " %"; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  return el;
}

// points gagnés par chacun pendant la manche
export function gains(ctx, P, ids, pts, detail) {
  return h("div", { class: `${P}-gains` }, ids.slice().sort((a, b) => (pts[b] || 0) - (pts[a] || 0)).map((id) =>
    h("div", { class: `${P}-gain${id === ctx.me ? " me" : ""}${pts[id] ? " plus" : ""}` }, who(ctx, P, id, 30),
      detail ? h("span", { class: `${P}-gaind` }, detail(id)) : null,
      h("b", null, pts[id] ? `+${pts[id]}` : "0"))));
}

// classement final affiché derrière la fenêtre de résultats
export function finalBoard(ctx, P, s, extra) {
  const ids = s.ids.slice().sort((a, b) => s.scores[b] - s.scores[a]);
  const medal = ["🥇", "🥈", "🥉"];
  let rank = 0, prev = null;
  return h("div", { class: `${P}-final` },
    h("div", { class: `${P}-finalt` }, "🏁 Classement final"),
    ids.map((id, i) => {
      if (s.scores[id] !== prev) { rank = i; prev = s.scores[id]; }
      const x = extra ? extra(id) : null;
      return h("div", { class: `${P}-frow${id === ctx.me ? " me" : ""}`, style: { animationDelay: i * 70 + "ms" } },
        h("span", { class: `${P}-frk` }, medal[rank] || rank + 1 + "."), av(ctx, P, id, 40),
        h("div", { class: `${P}-fname` }, h("b", null, id === ctx.me ? "Toi" : nm(ctx, id)), x ? h("small", null, x) : null),
        h("span", { class: `${P}-fsc` }, s.scores[id], h("small", null, " pts")));
    }));
}

// pilote : reconstruit la zone principale seulement quand la clé change
// (les choix locaux non envoyés survivent aux mises à jour des autres joueurs)
export function driver(root, ctx0, P, color, spec) {
  const el = h("div", { class: P });
  el.style.setProperty("--acc", color);
  const top = h("div"), main = h("div", { class: `${P}-main` }), foot = h("div", { class: `${P}-foot` });
  el.append(top, main, foot);
  root.append(el);
  let key = null, phase = null;
  function update(ctx) {
    const s = ctx.state;
    top.replaceChildren(spec.header(ctx));
    const k = spec.key(ctx);
    if (k !== key) {
      key = k;
      main.replaceChildren(spec.main(ctx));
      if (s.phase !== phase) {
        if (s.phase === "reveal" && spec.sound) spec.sound(ctx);
        else if (s.phase !== "end") ctx.sfx.card();
        phase = s.phase;
      }
    }
    foot.replaceChildren(spec.foot ? spec.foot(ctx) : null);
  }
  update(ctx0);
  return { update, destroy() { el.remove(); } };
}
