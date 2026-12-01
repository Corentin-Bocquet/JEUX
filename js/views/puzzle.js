import { h } from "../ui.js";
import { dec, enc, slideAt, inPlace, progOf, solved } from "../games/puzzle.js";
import { courseHud, giveupButton, swipe } from "../games/lib/course_view.js";
import { fmtTime } from "../games/lib/course.js";

export const scoreOf = (s, id) => (s.p[id].st === "won" ? fmtTime(s.p[id].t) : Math.round(100 * progOf(s, id)) + " %");
export const scoreLabel = (v, s, id) => (s.p[id].st === "won" ? `${fmtTime(s.p[id].t)} · ${s.p[id].mv} coups` : `${v} % en place · ${s.p[id].mv} coups`);

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-puzzle" });
  root.append(el);
  const hud = courseHud(ctx, {
    prog: (s, id) => progOf(s, id),
    label: (s, id) => (s.p[id].st === "won" ? `⏱ ${fmtTime(s.p[id].t)} · ${s.p[id].mv} c.` : `${Math.round(100 * progOf(s, id))} % · ${s.p[id].mv} c.`),
    message: (s) => (s.rank === "moves" ? "Reconstitue l'image en un minimum de coups." : "Reconstitue l'image plus vite que les autres !"),
  });
  const movesV = h("b", null, "0"), placeV = h("b", null, "0");
  const thumb = h("button", { class: "g-puzzle-thumb", "aria-label": "Voir le modèle (garde le doigt appuyé)" });
  const stats = h("div", { class: "g-puzzle-stats" },
    h("div", { class: "g-puzzle-stat" }, h("span", null, "Coups"), movesV),
    h("div", { class: "g-puzzle-stat" }, h("span", null, "En place"), placeV),
    h("div", { class: "g-puzzle-model" }, thumb, h("span", null, "Modèle", h("br"), h("small", null, "appuie"))));
  const tilesBox = h("div", { class: "g-puzzle-tiles" });
  const model = h("div", { class: "g-puzzle-full" });
  const board = h("div", { class: "g-puzzle-board", role: "application", "aria-label": "Taquin : touche une pièce à côté du trou" }, tilesBox, model);
  const tools = h("div", { class: "g-course-tools" });
  const help = h("p", { class: "g-course-help" }, "Touche une pièce sur la ligne ou la colonne du trou (ou glisse vers le trou).");
  el.append(hud.el, stats, board, tools, help);

  let L = null, n = 0, img = "", swipedAt = 0;
  const tiles = []; // élément par pièce (index = case d'origine)

  const showModel = (on) => { model.classList.toggle("on", on); };
  thumb.addEventListener("pointerdown", (e) => { e.preventDefault(); showModel(true); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) thumb.addEventListener(ev, () => showModel(false));

  function build(s) {
    n = s.n; img = s.img;
    const url = `url("assets/covers/${img}.webp")`;
    board.style.setProperty("--n", n);
    thumb.style.backgroundImage = url;
    model.style.backgroundImage = url;
    tiles.length = 0;
    tilesBox.replaceChildren();
    for (let t = 0; t < n * n - 1; t++) {
      const r = Math.floor(t / n), c = t % n;
      const te = h("button", { class: "g-puzzle-tile", "aria-label": `Pièce ${t + 1}`, style: {
        backgroundImage: url, backgroundSize: `${n * 100}% ${n * 100}%`, backgroundPosition: `${(c / (n - 1)) * 100}% ${(r / (n - 1)) * 100}%` } },
        s.num ? h("span", { class: "g-puzzle-num" }, String(t + 1)) : null);
      te.addEventListener("click", () => { if (performance.now() - swipedAt < 350) return; const at = L ? dec(L.b).indexOf(t) : -1; if (at >= 0) tapCell(at); });
      tiles.push(te);
      tilesBox.append(te);
    }
    L = null;
  }

  function place(bstr) {
    const b = dec(bstr);
    b.forEach((t, i) => {
      if (t === n * n - 1) return;
      const te = tiles[t];
      te.style.setProperty("--x", i % n);
      te.style.setProperty("--y", Math.floor(i / n));
      te.classList.toggle("ok", t === i);
    });
    movesV.textContent = String(L ? L.mv : 0);
    placeV.textContent = `${inPlace(b)}/${n * n - 1}`;
  }

  function tapCell(i) {
    const s = ctx.state, P = s.p[ctx.me];
    if (!P || P.st !== "play" || s.done || !L) return;
    const b = dec(L.b);
    const k = slideAt(b, n, i);
    if (!k) { ctx.sfx.bad(); ctx.buzz(20); const te = tiles[dec(L.b)[i]]; if (te) { te.classList.remove("nope"); void te.offsetWidth; te.classList.add("nope"); } return; }
    L = { b: enc(b), mv: L.mv + k };
    place(L.b);
    ctx.sfx.tap();
    if (solved(b)) { ctx.sfx.win(); board.classList.add("win"); }
    const sent = L.mv;
    Promise.resolve(ctx.act({ type: "move", i })).then((ok) => { if (ok === false && L && L.mv >= sent) { L = null; sync(); } });
  }
  // glisser vers le trou : la pièce voisine du trou dans la direction opposée vient le combler
  const offSwipe = swipe(board, (d) => {
    swipedAt = performance.now();
    if (!L) return;
    const e = dec(L.b).indexOf(n * n - 1), r = Math.floor(e / n), c = e % n;
    const from = { u: r < n - 1 ? e + n : -1, d: r > 0 ? e - n : -1, l: c < n - 1 ? e + 1 : -1, r: c > 0 ? e - 1 : -1 }[d];
    if (from >= 0) tapCell(from);
  });

  function sync() {
    const s = ctx.state, P = s.p[ctx.me] || s.p[s.ids[0]];
    if (s.n !== n || s.img !== img || !tiles.length) build(s);
    if (L && ctx.state.p[ctx.me] && P.mv < L.mv && P.st === "play" && !s.done) return;
    if (!L || P.b !== L.b || P.mv !== L.mv) { L = { b: P.b, mv: P.mv }; place(L.b); }
    board.classList.toggle("win", solved(dec(L.b)));
  }

  function update(c) {
    ctx = c;
    const s = ctx.state, P = s.p[ctx.me];
    hud.update(ctx);
    sync();
    const live = P && P.st === "play" && !s.done;
    board.classList.toggle("off", !live && !(P && P.st === "won"));
    if (tools.dataset.live !== String(!!live)) {
      tools.dataset.live = String(!!live);
      tools.replaceChildren(...(live ? [giveupButton(() => ctx)] : []));
    }
  }

  update(ctx0);
  return { update, destroy() { hud.destroy(); offSwipe(); } };
}
