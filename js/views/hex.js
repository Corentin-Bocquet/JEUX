import { h, svgEl } from "../ui.js";
import { turnLine, nameOf } from "./common.js";
import { toAct, colorOf, idOfColor, canSwap } from "../games/hex.js";

export const scoreOf = (s, id) => (s.order.includes(id) && s.wins > 1 ? s.score[id] : null);
export const scoreLabel = (v) => `${v} manche${v > 1 ? "s" : ""}`;

const COLN = ["", "Rouge", "Bleu"];
const S3 = Math.sqrt(3);
const R = 1 / S3; // rayon d'un hexagone (centres espacés de 1)

// centre d'une case : grille hexagonale tournée de 60° pour former un losange debout
function center(r, c) {
  const x0 = c + r / 2, y0 = (r * S3) / 2;
  return [x0 * 0.5 - y0 * (S3 / 2), x0 * (S3 / 2) + y0 * 0.5];
}
const HEXPTS = Array.from({ length: 6 }, (_, k) => {
  const a = ((-90 + 60 * k) * Math.PI) / 180;
  return [Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97];
});
const f = (x) => x.toFixed(3);

export function mount(root, ctx0) {
  const el = h("div", { class: "g-hex" });
  root.append(el);
  let ctx = ctx0, sel = -1, lastKey = null;

  function play(i) { sel = -1; ctx.sfx.tap(); ctx.act({ type: "play", i }); }

  function boardSvg(s, mine, fresh) {
    const n = s.n;
    const cs = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cs.push(center(r, c));
    const T = cs[0], Rt = cs[n - 1], Lf = cs[(n - 1) * n], B = cs[n * n - 1];
    const C = [(T[0] + B[0]) / 2, (T[1] + B[1]) / 2];
    const out = (p, m) => { const dx = p[0] - C[0], dy = p[1] - C[1], d = Math.hypot(dx, dy); return [p[0] + (dx / d) * m, p[1] + (dy / d) * m]; };
    const T2 = out(T, 1.25), R2 = out(Rt, 0.9), L2 = out(Lf, 0.9), B2 = out(B, 1.25);
    const tri = (a, b, cls) => `<polygon class="${cls}" points="${f(C[0])},${f(C[1])} ${f(a[0])},${f(a[1])} ${f(b[0])},${f(b[1])}"/>`;
    const minX = L2[0] - 0.2, maxX = R2[0] + 0.2, minY = T2[1] - 0.2, maxY = B2[1] + 0.2;
    const win = new Set(s.win ? s.win.cells : []);
    const v = s.side + 1;
    let cells = "", stones = "";
    for (let i = 0; i < n * n; i++) {
      const [x, y] = cs[i];
      const st = s.board[i];
      const can = mine && !st;
      const pts = HEXPTS.map(([dx, dy]) => `${f(x + dx)},${f(y + dy)}`).join(" ");
      cells += `<polygon class="g-hex-cell${can ? " can" : ""}${i === sel && can ? " sel" : ""}" data-i="${i}" points="${pts}"/>`;
      if (st) {
        const cls = `g-hex-stone c${st}${i === s.last ? " last" : ""}${fresh && i === s.last ? " drop" : ""}${win.has(i) ? " win" : ""}`;
        stones += `<g class="${cls}" style="transform-origin:${f(x)}px ${f(y)}px"><circle cx="${f(x)}" cy="${f(y)}" r="0.4"/>${i === s.last ? `<circle class="dot" cx="${f(x)}" cy="${f(y)}" r="0.11"/>` : ""}</g>`;
      } else if (i === sel && can) {
        stones += `<circle class="g-hex-ghost c${v}" cx="${f(x)}" cy="${f(y)}" r="0.36"/>`;
      }
    }
    const svg = svgEl(`<svg class="g-hex-svg n${n}" viewBox="${f(minX)} ${f(minY)} ${f(maxX - minX)} ${f(maxY - minY)}" role="img" aria-label="Plateau de Hex">
      <defs>
        <radialGradient id="ghexr" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#FF8A80"/><stop offset=".55" stop-color="#E53935"/><stop offset="1" stop-color="#8E1414"/></radialGradient>
        <radialGradient id="ghexb" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#90CAF9"/><stop offset=".55" stop-color="#1E7BE0"/><stop offset="1" stop-color="#0D3F86"/></radialGradient>
      </defs>
      ${tri(T2, R2, "g-hex-edge r")}${tri(L2, B2, "g-hex-edge r")}${tri(T2, L2, "g-hex-edge b")}${tri(R2, B2, "g-hex-edge b")}
      ${cells}${stones}</svg>`);
    svg.addEventListener("click", (e) => {
      const t = e.target.closest && e.target.closest("[data-i]");
      if (!t || !t.classList.contains("can")) return;
      const i = +t.dataset.i;
      if (sel === i) return play(i);
      sel = i; ctx.sfx.tap(); update(ctx);
    });
    return svg;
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
    if (fresh && s.done) (s.roundWin === ctx.me ? ctx.sfx.win : ctx.sfx.bad)();
    lastKey = key;

    const chip = (col) => {
      const id = idOfColor(s, col);
      const turn = !s.done && s.side + 1 === col;
      return h("div", { class: `g-hex-chip c${col}${turn ? " turn" : ""}` },
        h("i", { class: `g-hex-dot c${col}` }),
        h("span", { class: "g-hex-name" }, nameOf(ctx, id), h("small", null, col === 1 ? "Rouge · bords rouges" : "Bleu · bords bleus")),
        s.wins > 1 ? h("b", { class: "g-hex-count" }, String(s.score[id])) : null);
    };
    let head;
    if (s.done) {
      const msg = `${nameOf(ctx, s.roundWin)} relie ses deux bords !`;
      head = h("div", { class: "turnmsg" + (s.roundWin === ctx.me ? " me" : "") }, who.length ? `${msg} Manche ${s.game} terminée.` : msg);
    } else {
      const col = COLN[myColor] ? COLN[myColor].toLowerCase() : "";
      const t = sel >= 0 ? "Touche encore pour poser ton pion" : `À toi : relie tes bords ${col === "rouge" ? "rouges" : "bleus"}`;
      head = turnLine(ctx, who, myColor ? t : undefined);
    }
    const info = s.wins > 1 ? h("p", { class: "small dim center", style: { margin: "0 0 6px" } }, `Manche ${s.game} · ${s.wins} manches gagnantes pour le match`) : null;
    let swapBox = null;
    if (canSwap(s) && mine) {
      swapBox = h("div", { class: "g-hex-swap" },
        h("p", null, h("b", null, "🍰 Gâteau : "), "prends ce pion rouge à ton compte, ou joue ailleurs."),
        h("button", { class: "btn gold small", onclick: () => { ctx.sfx.coin(); ctx.act({ type: "swap" }); } }, "Échanger"));
    } else if (s.swapped && s.plies === 2 && !s.done) {
      swapBox = h("div", { class: "g-hex-swap info" }, `${nameOf(ctx, idOfColor(s, 2))} a échangé le premier pion.`);
    }
    let foot = null;
    if (s.done && who.length) {
      foot = who.includes(ctx.me)
        ? h("div", { class: "row center", style: { marginTop: "12px" } }, h("button", { class: "btn green", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "next" }); } }, "Manche suivante"))
        : h("p", { class: "small dim center", style: { marginTop: "10px" } }, `${nameOf(ctx, who[0])} lance la manche suivante…`);
    } else if (mine) {
      foot = h("div", { class: "g-hex-act" }, h("button", { class: `btn block ${s.side === 0 ? "red" : ""}`, disabled: sel < 0, onclick: () => sel >= 0 && play(sel) },
        sel >= 0 ? "Poser ici" : "Choisis une case"));
    }
    el.replaceChildren(head, info, h("div", { class: "g-hex-chips" }, chip(1), chip(2)), swapBox,
      h("div", { class: `g-hex-frame${swapBox ? " tight" : ""}` }, boardSvg(s, mine, fresh)), foot);
  }
  update(ctx0);
  return { update };
}
