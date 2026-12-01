import { h } from "../ui.js";
import { turnLine, nameOf } from "./common.js";
import { N, toAct, colorOf, idOfColor, proBlocked, inCenterZone } from "../games/gomoku.js";

export const scoreOf = (s, id) => (s.order.includes(id) ? s.score[id] : null);
export const scoreLabel = (v) => `${v} manche${v > 1 ? "s" : ""}`;

const STAR = new Set([3 * N + 3, 3 * N + 11, 7 * N + 7, 11 * N + 3, 11 * N + 11]);
const COLS = "ABCDEFGHJKLMNOP";

export function mount(root, ctx0) {
  const el = h("div", { class: "g-gomoku" });
  root.append(el);
  let ctx = ctx0, sel = -1, lastKey = null;

  function play(i) {
    sel = -1;
    ctx.sfx.tap();
    ctx.act({ type: "play", i });
  }

  function update(c) {
    ctx = c;
    const s = ctx.state;
    const who = toAct(s);
    const mine = !s.done && who.includes(ctx.me);
    const myColor = colorOf(s, ctx.me);
    const key = s.game + ":" + s.plies;
    const fresh = lastKey !== null && key !== lastKey && s.last >= 0;
    if (key !== lastKey) sel = -1;
    if (fresh) ctx.sfx.card();
    if (fresh && s.done) (s.roundWin === ctx.me ? ctx.sfx.win : s.roundWin ? ctx.sfx.bad : ctx.sfx.tap)();
    lastKey = key;
    const v = s.side + 1;
    const proZone = s.open === "pro" && !s.done && s.plies === 2;
    const winSet = new Set(s.win ? s.win.cells : []);

    const board = h("div", { class: "g-gomoku-board", role: "grid", "aria-label": "Grille de Cinq en ligne" });
    for (let i = 0; i < N * N; i++) {
      const r = Math.floor(i / N), cc = i % N;
      const st = s.board[i];
      const legal = mine && !st && !proBlocked(s, i);
      const cls = ["g-gomoku-pt"];
      if (r === 0) cls.push("t"); if (r === N - 1) cls.push("b");
      if (cc === 0) cls.push("l"); if (cc === N - 1) cls.push("r");
      if (STAR.has(i)) cls.push("star");
      if (proZone && inCenterZone(i)) cls.push("zone");
      if (s.open === "pro" && !s.done && s.plies === 0 && i === 7 * N + 7) cls.push("must");
      if (legal) cls.push("can");
      let stone = null;
      if (st) {
        const sc = ["g-gomoku-stone", st === 1 ? "b" : "w"];
        if (i === s.last) sc.push("last");
        if (fresh && i === s.last) sc.push("drop");
        if (winSet.has(i)) sc.push("win");
        stone = h("i", { class: sc.join(" ") });
      } else if (i === sel && legal) stone = h("i", { class: `g-gomoku-stone ghost ${v === 1 ? "b" : "w"}` });
      board.append(h("button", { class: cls.join(" "), disabled: !legal,
        "aria-label": `${COLS[cc]}${N - r}${st ? (st === 1 ? " noir" : " blanc") : ""}`,
        onclick: () => {
          if (sel === i) return play(i);
          sel = i; ctx.sfx.tap(); update(ctx);
        } }, stone));
    }

    const chip = (col) => {
      const id = idOfColor(s, col);
      const turn = !s.done && s.side + 1 === col;
      return h("div", { class: `g-gomoku-chip${turn ? " turn" : ""}${id === ctx.me ? " me" : ""}` },
        h("i", { class: `g-gomoku-dot ${col === 1 ? "b" : "w"}` }),
        h("span", { class: "g-gomoku-name" }, nameOf(ctx, id), h("small", null, col === 1 ? "Noirs" : "Blancs")),
        s.wins > 1 ? h("b", { class: "g-gomoku-count" }, String(s.score[id])) : null);
    };

    let head;
    if (s.done) {
      const msg = s.roundWin ? `${nameOf(ctx, s.roundWin)} aligne ${s.win.cells.length} !` : "Grille pleine : manche nulle";
      head = h("div", { class: "turnmsg" + (s.roundWin === ctx.me ? " me" : "") }, who.length ? `${msg} Manche ${s.game} terminée.` : msg);
    } else {
      let t = "À toi : touche une intersection pour viser";
      if (s.open === "pro" && s.plies === 0) t = "À toi : la première pierre va au centre";
      else if (proZone) t = "À toi : pose hors du carré central";
      else if (sel >= 0) t = "Touche encore pour poser ta pierre";
      head = turnLine(ctx, who, myColor ? t : undefined);
    }
    const info = s.wins > 1 ? h("p", { class: "small dim center", style: { margin: "0 0 6px" } }, `Manche ${s.game} · ${s.wins} manches gagnantes pour le match`) : null;
    let foot = null;
    if (s.done && who.length) {
      foot = who.includes(ctx.me)
        ? h("div", { class: "row center", style: { marginTop: "12px" } }, h("button", { class: "btn green", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "next" }); } }, "Manche suivante"))
        : h("p", { class: "small dim center", style: { marginTop: "10px" } }, `${nameOf(ctx, who[0])} lance la manche suivante…`);
    } else if (mine) {
      foot = h("div", { class: "g-gomoku-act" },
        h("button", { class: "btn green block", disabled: sel < 0, onclick: () => sel >= 0 && play(sel) },
          sel >= 0 ? `Poser ici (${COLS[sel % N]}${N - Math.floor(sel / N)})` : "Choisis une intersection"));
    }
    const rule = h("p", { class: "g-gomoku-rule small dim center" },
      s.line === "exact" ? "Exactement 5 pierres alignées" : "5 pierres alignées (ou plus)", s.open === "pro" ? " · ouverture pro" : "");
    el.replaceChildren(head, info, h("div", { class: "g-gomoku-chips" }, chip(1), chip(2)),
      h("div", { class: "g-gomoku-frame" }, board), foot, rule);
  }
  update(ctx0);
  return { update };
}
