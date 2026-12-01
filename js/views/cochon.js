import { h } from "../ui.js";
import { turnLine, nameOf } from "./common.js";
import { toAct } from "../games/cochon.js";
import { diceTray } from "../games/lib/des_view.js";

export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (v) => `${v} point${v > 1 ? "s" : ""}`;

const COLORS = ["#EC4899", "#3B82F6", "#22C55E", "#F59E0B", "#A855F7", "#EF4444", "#14B8A6", "#F97316"];

export function mount(root, ctx0) {
  const el = h("div", { class: "g-cochon" });
  root.append(el);
  const tray = diceTray({ size: "lg", cls: "g-cochon-dice" });
  let shown = null, holdT = null, ctxNow = ctx0, sig = null, flash = false;

  function update(ctx) {
    ctxNow = ctx;
    const s = ctx.state;
    const dur = tray.render(s.dice, { key: s.rollId, sfx: ctx.sfx.dice });
    const nsig = s.turns + ":" + s.rollId;
    if (dur) {
      clearTimeout(holdT);
      holdT = setTimeout(() => {
        holdT = null;
        shown = ctxNow.state;
        const L = shown.last;
        if (L && (L.t === "bust" || L.t === "zero")) { ctx.sfx.bad(); flash = true; if (L.t === "zero" && ctx.buzz) ctx.buzz(); }
        draw();
      }, dur);
    } else if (!holdT) {
      if (sig !== null && nsig !== sig && s.last && s.last.t === "hold") ctx.sfx.coin();
      shown = s;
    }
    sig = nsig;
    draw();
  }

  function draw() {
    const ctx = ctxNow;
    const s = ctx.state;
    const v = shown || s; // ce qu'on montre pendant que les dés roulent
    const who = toAct(s);
    const cur = s.order[s.cur];
    const mine = who.includes(ctx.me) && !holdT;
    const L = v.last;

    // ---- piste de course
    const lanes = h("div", { class: "g-cochon-track" }, s.order.map((id, k) => {
      const sc = v.scores[id];
      const isCur = !s.done && v.order[v.cur] === id;
      const pot = isCur ? v.pot : 0;
      const pc = Math.min(100, (sc / s.target) * 100);
      const pc2 = Math.min(100, ((sc + pot) / s.target) * 100);
      return h("div", { class: "g-cochon-lane" + (isCur ? " cur" : "") + (id === ctx.me ? " me" : ""), style: { "--c": COLORS[k % COLORS.length] } },
        h("div", { class: "g-cochon-name" }, id === ctx.me ? "Toi" : nameOf(ctx, id)),
        h("div", { class: "g-cochon-bar" },
          h("i", { class: "pot", style: { width: pc2 + "%" } }),
          h("i", { class: "got", style: { width: pc + "%" } }),
          h("span", { class: "g-cochon-pig", style: { left: `calc(${pc2}% - ${pc2 / 100 * 26}px)` } }, "🐷")),
        h("b", { class: "g-cochon-sc" }, sc, pot ? h("small", null, "+" + pot) : null));
    }), h("div", { class: "g-cochon-flag" }, `🏁 ${s.target}`));

    // ---- message de la table
    let msg;
    if (L && L.t === "bust") msg = h("div", { class: "g-cochon-msg bad" }, `💥 Un 1 ! ${L.id === ctx.me ? "Tu perds" : nameOf(ctx, L.id) + " perd"} ${L.lost} point${L.lost > 1 ? "s" : ""}`);
    else if (L && L.t === "zero") msg = h("div", { class: "g-cochon-msg bad big" }, `😱 Double 1 ! ${L.id === ctx.me ? "Ton score retombe" : "Le score de " + nameOf(ctx, L.id) + " retombe"} à zéro`);
    else if (L && L.t === "hold" && v.pot === 0) msg = h("div", { class: "g-cochon-msg good" }, `🔒 ${L.id === ctx.me ? "Tu mets" : nameOf(ctx, L.id) + " met"} ${L.pts} point${L.pts > 1 ? "s" : ""} à l'abri`);
    else msg = h("div", { class: "g-cochon-msg" }, v.nRolls ? `${v.nRolls} lancer${v.nRolls > 1 ? "s" : ""} sans 1` : (cur === ctx.me ? "Lance le dé pour commencer ton tour" : `${nameOf(ctx, cur)} va lancer`));

    const pot = h("div", { class: "g-cochon-pot" + (v.pot ? " on" : "") },
      h("span", null, "Cagnotte du tour"), h("b", { class: "g-cochon-potn" }, v.pot));

    const felt = h("div", { class: "g-cochon-felt" + (flash ? " ouch" : "") },
      h("div", { class: "g-cochon-who" }, s.done ? "Partie terminée" : cur === ctx.me ? "Ton tour" : `Tour de ${nameOf(ctx, cur)}`,
        s.lastTurn ? h("span", { class: "g-cochon-last" }, "Dernière chance !") : null),
      tray.el, pot, msg);
    flash = false;

    // ---- boutons
    const myScore = s.scores[ctx.me];
    let actions = null;
    if (mine) {
      actions = h("div", { class: "g-cochon-acts" },
        h("button", { class: "btn green g-cochon-roll", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "roll" }); } },
          h("span", { class: "g-cochon-ico" }, "🎲"), s.pot ? "Relancer" : "Lancer"),
        h("button", { class: "btn gold g-cochon-hold", disabled: !s.pot, onclick: () => ctx.act({ type: "hold" }) },
          h("span", { class: "g-cochon-ico" }, "✋"), s.pot ? `Je garde +${s.pot}` : "Je garde"));
    }
    const hint = mine && s.pot
      ? h("div", { class: "g-cochon-hint" }, `Si tu gardes : ${myScore} → `, h("b", null, myScore + s.pot), myScore + s.pot >= s.target ? " 🏆" : "")
      : mine ? h("div", { class: "g-cochon-hint" }, s.nd === 2 ? "Un 1 : tour perdu. Double 1 : score à zéro !" : "Un 1 et tu perds la cagnotte du tour")
        : null;

    el.replaceChildren(
      turnLine(ctx, who, s.pot ? "Relance ou mets tes points à l'abri" : "À toi : lance le dé !"),
      lanes, felt, actions, hint);
  }

  update(ctx0);
  return { update, destroy() { clearTimeout(holdT); tray.destroy(); } };
}
