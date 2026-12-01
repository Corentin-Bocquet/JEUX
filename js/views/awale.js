import { h } from "../ui.js";
import { turnLine, nameOf } from "./common.js";
import { toAct, legalPits, sow, sowPath, sideOf, sideSum } from "../games/awale.js";

// score affiché dans la bande des joueurs : graines récoltées (ou manches gagnées en match)
export const scoreOf = (s, id) => {
  const k = s.order.indexOf(id);
  if (k < 0) return null;
  return s.wins > 1 ? s.score[id] : s.store[k];
};
export const scoreLabel = (v, s) => (s && s.wins > 1 ? `${v} manche${v > 1 ? "s" : ""}` : `${v} graine${v > 1 ? "s" : ""}`);

// position (en %) de la graine j dans une case : spirale tassée, toujours la même
const SEED_POS = Array.from({ length: 24 }, (_, j) => {
  const a = j * 2.39996 + 0.6, r = j === 0 ? 0 : Math.min(36, 11 * Math.sqrt(j + 0.2));
  return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r * 1.1, (j * 47) % 360];
});
const TINTS = ["t0", "t1", "t2", "t3"];

function seedsEl(n, newIdx) {
  const box = h("span", { class: "g-awale-seeds", "aria-hidden": "true" });
  const shown = Math.min(n, 24);
  for (let j = 0; j < shown; j++) {
    const [x, y, rot] = SEED_POS[j];
    box.append(h("i", { class: `g-awale-seed ${TINTS[(j * 7 + 3) % 4]}${j === newIdx ? " new" : ""}`,
      style: { left: `${x}%`, top: `${y}%`, "--rot": `${rot}deg` } }));
  }
  return box;
}

export function mount(root, ctx0) {
  const el = h("div", { class: "g-awale" });
  root.append(el);
  let ctx = ctx0, lastKey = null, timers = [];
  const stopAnim = () => { timers.forEach(clearTimeout); timers = []; };

  // dessine le plateau. view = { board, store, hl (cases à mettre en valeur), pop (case qui vient de recevoir), caps, from }
  function draw(view) {
    const s = ctx.state;
    const me = sideOf(s, ctx.me);
    const bottom = me >= 0 ? me : 0, top = 1 - bottom;
    const who = toAct(s);
    const myTurn = !view.anim && !s.done && who.includes(ctx.me);
    const legal = myTurn ? new Set(legalPits(s.board, s.turn)) : new Set();
    const showHints = s.hints !== false;

    const pitEl = (i, row) => {
      const n = view.board[i];
      const can = legal.has(i);
      const cls = ["g-awale-pit", row];
      if (can) cls.push("can");
      if (myTurn && Math.floor(i / 6) === s.turn && !can && n) cls.push("no");
      if (view.from === i) cls.push("from");
      if (view.pop === i) cls.push("pop");
      if (view.caps && view.caps.includes(i)) cls.push("cap");
      if (!view.anim && s.last && i === s.last.pit && !s.done) cls.push("last");
      let tag = null;
      if (can && showHints) {
        const r = sow(s.board, s.turn, i);
        if (r.gain) tag = h("b", { class: "g-awale-gain" }, `+${r.gain}`);
        else if (r.slam) tag = h("b", { class: "g-awale-gain slam" }, "0");
      }
      return h("button", { class: cls.join(" "), disabled: !can,
        "aria-label": `Case de ${n} graine${n > 1 ? "s" : ""}${can ? ", jouable" : ""}`,
        onclick: () => { ctx.sfx.tap(); ctx.act({ type: "play", pit: i }); } },
        seedsEl(n, view.pop === i ? Math.min(n, 24) - 1 : -1),
        h("span", { class: "g-awale-n" }, String(n)), tag);
    };
    const rowTop = h("div", { class: "g-awale-row top" });
    for (let c = 0; c < 6; c++) rowTop.append(pitEl(top * 6 + (5 - c), "top"));
    const rowBot = h("div", { class: "g-awale-row bot" });
    for (let c = 0; c < 6; c++) rowBot.append(pitEl(bottom * 6 + c, "bot"));

    const half = s.seeds * 6;
    const store = (side) => {
      const id = s.order[side];
      const v = view.store[side];
      const turn = !s.done && s.turn === side;
      return h("div", { class: `g-awale-store${turn ? " turn" : ""}${id === ctx.me ? " me" : ""}${view.gainSide === side ? " gain" : ""}` },
        h("span", { class: "g-awale-who" }, h("b", null, nameOf(ctx, id)),
          h("small", null, s.wins > 1 ? `${s.score[id]} manche${s.score[id] > 1 ? "s" : ""} · ${side === bottom ? "rangée du bas" : "rangée du haut"}` : side === bottom ? "rangée du bas" : "rangée du haut")),
        h("span", { class: "g-awale-bank" },
          h("span", { class: "g-awale-meter" }, h("i", { style: { width: `${Math.min(100, (v / (half + 1)) * 100)}%` } })),
          h("b", { class: "g-awale-score" }, String(v)), h("small", null, `/ ${half + 1}`)));
    };

    let head;
    if (s.done && !view.anim) {
      const [a, b] = s.store;
      const why = s.endWhy === "loop" ? "La partie tournait en rond : chacun garde son camp. "
        : s.endWhy === "starve" ? "Plus moyen de nourrir l'adversaire : chacun garde son camp. " : "";
      const msg = s.roundWin ? `${why}${nameOf(ctx, s.roundWin)} gagne ${Math.max(a, b)} à ${Math.min(a, b)} !` : `${why}Égalité ${a} partout.`;
      head = h("div", { class: "turnmsg" + (s.roundWin === ctx.me ? " me" : "") }, who.length ? `${msg} Manche ${s.game} terminée.` : msg);
    } else if (view.anim) {
      head = h("div", { class: "turnmsg" }, `${nameOf(ctx, s.order[s.last.side])} sème ${s.last.n} graine${s.last.n > 1 ? "s" : ""}…`);
    } else {
      const starving = sideSum(s.board, 1 - s.turn) === 0;
      const myTxt = starving ? "Ton adversaire n'a plus rien : nourris-le !" : "À toi : touche une de tes cases";
      head = turnLine(ctx, who, myTxt);
    }
    let note = null;
    if (!view.anim && !s.done && s.last) {
      const who2 = nameOf(ctx, s.order[s.last.side]);
      if (s.last.gain) note = h("div", { class: "g-awale-note good" }, `${who2} vient de prendre ${s.last.gain} graine${s.last.gain > 1 ? "s" : ""}.`);
      else if (s.last.slam) note = h("div", { class: "g-awale-note" }, `${who2} aurait tout pris : interdit d'affamer, aucune prise.`);
    }
    if (!view.anim && s.done && s.sweep && (s.sweep[0] || s.sweep[1])) {
      note = h("div", { class: "g-awale-note" }, `Graines ramassées en fin de partie : ${nameOf(ctx, s.order[0])} +${s.sweep[0]}, ${nameOf(ctx, s.order[1])} +${s.sweep[1]}.`);
    }
    const info = s.wins > 1 ? h("p", { class: "small dim center", style: { margin: "0 0 6px" } }, `Manche ${s.game} · ${s.wins} manches gagnantes pour le match`) : null;
    const next = s.done && !view.anim && who.length
      ? (who.includes(ctx.me)
        ? h("div", { class: "row center", style: { marginTop: "12px" } }, h("button", { class: "btn green", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "next" }); } }, "Manche suivante"))
        : h("p", { class: "small dim center", style: { marginTop: "10px" } }, `${nameOf(ctx, who[0])} lance la manche suivante…`))
      : null;
    const boardEl = h("div", { class: "g-awale-board" },
      h("span", { class: "g-awale-dir top", "aria-hidden": "true" }, "◀"),
      rowTop, h("div", { class: "g-awale-groove", "aria-hidden": "true" }), rowBot,
      h("span", { class: "g-awale-dir bot", "aria-hidden": "true" }, "▶"));
    const help = myTurn && !note ? h("p", { class: "g-awale-help small dim center" },
      "Les graines avancent vers la droite dans ta rangée, puis vers la gauche chez l'adversaire.",
      showHints ? " Le badge vert montre ce que tu prendrais." : "") : null;
    el.replaceChildren(head, info, store(top), boardEl, store(bottom), note, help, next);
  }

  // semis animé graine par graine, puis prises
  function animate(s) {
    const L = s.last;
    const b = L.before.slice();
    const st = s.store.slice();
    st[L.side] -= L.gain;
    if (s.sweep) { st[0] -= s.sweep[0]; st[1] -= s.sweep[1]; }
    const path = sowPath(L.pit, L.n);
    const step = Math.max(60, Math.min(170, 1500 / Math.max(1, L.n)));
    b[L.pit] = 0;
    draw({ board: b.slice(), store: st.slice(), from: L.pit, anim: true });
    let t = 220;
    path.forEach((p, k) => {
      timers.push(setTimeout(() => {
        b[p]++;
        draw({ board: b.slice(), store: st.slice(), from: L.pit, pop: p, anim: true });
        if (k % 2 === 0) ctx.sfx.tap();
      }, t));
      t += step;
    });
    if (L.caps.length) {
      timers.push(setTimeout(() => { draw({ board: b.slice(), store: st.slice(), caps: L.caps, anim: true }); ctx.sfx.coin(); }, t + 80));
      t += 560;
      timers.push(setTimeout(() => {
        for (const c of L.caps) b[c] = 0;
        st[L.side] += L.gain;
        draw({ board: b.slice(), store: st.slice(), gainSide: L.side, anim: true });
      }, t));
      t += 380;
    }
    timers.push(setTimeout(() => {
      timers = [];
      draw({ board: ctx.state.board, store: ctx.state.store });
      if (ctx.state.done) (ctx.state.roundWin === ctx.me ? ctx.sfx.win : ctx.sfx.ok)();
    }, t + 60));
  }

  function update(c) {
    ctx = c;
    const s = ctx.state;
    const key = s.game + ":" + s.plies;
    const fresh = lastKey !== null && key !== lastKey && s.last && s.plies > 0;
    lastKey = key;
    if (fresh) {
      stopAnim();
      if (matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) draw({ board: s.board, store: s.store });
      else animate(s);
      return;
    }
    if (timers.length) return; // une animation est en cours : elle finira sur l'état le plus récent
    draw({ board: s.board, store: s.store });
  }
  update(ctx0);
  return { update, destroy: stopAnim };
}
