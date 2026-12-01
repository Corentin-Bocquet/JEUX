import { h, fmt } from "../ui.js";
import { dec, play, maxOf, canMove } from "../games/g2048.js";
import { courseHud, giveupButton, swipe } from "../games/lib/course_view.js";

export const scoreOf = (s, id) => fmt(s.p[id].sc);
export const scoreLabel = (v, s, id) => `${fmt(v)} pts · tuile ${2 ** maxOf(s.p[id].b)}`;

const SLIDE_MS = 110;

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-g2048" });
  root.append(el);
  const hud = courseHud(ctx, {
    prog: (s, id) => (s.goal === "2048" ? (maxOf(s.p[id].b) - 1) / 10 : s.p[id].sc / Math.max(1, ...s.ids.map((x) => s.p[x].sc))),
    label: (s, id) => `${fmt(s.p[id].sc)} pts · ${2 ** maxOf(s.p[id].b)}`,
    message: (s) => (s.goal === "2048" ? "Glisse pour fusionner : fabrique la tuile 2048 avant les autres !" : "Glisse pour fusionner : fais le plus gros score !"),
  });
  const scoreV = h("b", null, "0"), bestV = h("b", null, "2"), movesV = h("b", null, "0");
  const scoreBox = h("div", { class: "g-g2048-stat main" }, h("span", null, "Score"), scoreV);
  const stats = h("div", { class: "g-g2048-stats" }, scoreBox,
    h("div", { class: "g-g2048-stat" }, h("span", null, "Tuile max"), bestV),
    h("div", { class: "g-g2048-stat" }, h("span", null, "Coups"), movesV));
  const tilesBox = h("div", { class: "g-g2048-tiles" });
  const cellsBox = h("div", { class: "g-g2048-cells" });
  const veil = h("div", { class: "g-g2048-veil" });
  const board = h("div", { class: "g-g2048-board", role: "application", "aria-label": "Plateau de 2048 : glisse ou utilise les flèches" }, cellsBox, tilesBox, veil);
  const tools = h("div", { class: "g-course-tools" });
  const help = h("p", { class: "g-course-help" }, "Glisse ton doigt sur le plateau (ou flèches du clavier). Mêmes tuiles pour tous au même coup.");
  el.append(hud.el, stats, board, tools, help);

  // plateau local : on joue tout de suite, le serveur confirme ensuite (les tirages sont reproductibles)
  let L = null, n = 0, uid = 0;
  let cells = []; // id de tuile par case
  const tiles = new Map(); // id -> { el, e }
  let pending = null; // fin d'animation en attente

  function tileEl(e) {
    const t = h("div", { class: "g-g2048-tile" }, h("div", { class: "g-g2048-in" }));
    setVal(t, e);
    return t;
  }
  function setVal(t, e) {
    const v = 2 ** e, s = String(v);
    t.dataset.e = Math.min(e, 13);
    t.firstChild.textContent = s;
    t.firstChild.className = "g-g2048-in d" + s.length;
  }
  function place(t, i) {
    t.style.setProperty("--x", i % n);
    t.style.setProperty("--y", Math.floor(i / n));
  }
  function rebuild(bstr) {
    flush();
    tilesBox.replaceChildren(); tiles.clear();
    const b = dec(bstr);
    cells = Array(n * n).fill(0);
    b.forEach((e, i) => {
      if (!e) return;
      const id = ++uid, t = tileEl(e);
      place(t, i); tilesBox.append(t); tiles.set(id, { el: t, e }); cells[i] = id;
    });
  }
  function flush() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.run();
    pending = null;
  }
  function animate(r) {
    flush();
    const next = Array(n * n).fill(0), dying = [], grow = [];
    for (const [src, dst, merge] of r.paths) {
      const id = cells[src];
      const T = tiles.get(id);
      if (!T) continue;
      place(T.el, dst);
      if (merge) { dying.push(id); grow.push(next[dst]); T.el.style.zIndex = 1; } else next[dst] = id;
    }
    cells = next;
    let born = null;
    if (r.at >= 0) {
      const id = ++uid, t = tileEl(r.b[r.at]);
      t.classList.add("new"); place(t, r.at);
      cells[r.at] = id; born = { id, t, e: r.b[r.at] };
    }
    const run = () => {
      for (const id of dying) { const T = tiles.get(id); if (T) T.el.remove(); tiles.delete(id); }
      for (const id of grow) {
        const T = tiles.get(id);
        if (!T) continue;
        T.e++; setVal(T.el, T.e);
        T.el.classList.remove("pop"); void T.el.offsetWidth; T.el.classList.add("pop");
      }
      if (born) { tilesBox.append(born.t); tiles.set(born.id, { el: born.t, e: born.e }); }
    };
    pending = { run, timer: setTimeout(() => { pending = null; run(); }, SLIDE_MS) };
  }

  function popGain(g) {
    const p = h("span", { class: "g-g2048-gain" }, "+" + fmt(g));
    scoreBox.append(p);
    setTimeout(() => p.remove(), 700);
  }

  function move(d) {
    const s = ctx.state;
    const P = s.p[ctx.me];
    if (!P || P.st !== "play" || s.done || !L) return;
    const r = play(L, s.n, s.seed, d);
    if (!r) { board.classList.remove("nope"); void board.offsetWidth; board.classList.add("nope"); return; }
    L = { b: r.b.map((e) => e.toString(36)).join(""), sc: L.sc + r.gain, mv: L.mv + 1 };
    animate(r);
    if (r.gain) { popGain(r.gain); Math.max(...r.b) >= 11 && maxOf(P.b) < 11 ? ctx.sfx.win() : ctx.sfx.tap(); }
    drawStats();
    if (!canMove(r.b, s.n)) ctx.buzz(60);
    const sent = L.mv;
    Promise.resolve(ctx.act({ type: "move", d })).then((ok) => {
      if (ok === false && L && L.mv >= sent) { L = null; sync(); }
    });
  }
  const offSwipe = swipe(board, move);

  function drawStats() {
    const s = ctx.state, P = s.p[ctx.me];
    const src = L || P;
    if (!src) return;
    scoreV.textContent = fmt(src.sc);
    bestV.textContent = String(2 ** maxOf(src.b));
    movesV.textContent = String(src.mv);
  }

  function sync() {
    const s = ctx.state, P = s.p[ctx.me];
    if (!P) { if (!L) { n = s.n; L = { b: s.p[s.ids[0]].b, sc: 0, mv: 0 }; board.style.setProperty("--n", n); drawCells(); rebuild(L.b); } return; }
    if (n !== s.n) { n = s.n; board.style.setProperty("--n", n); drawCells(); L = null; }
    // le serveur est en retard sur moi : j'attends ; sinon je m'aligne sur lui
    if (L && P.mv < L.mv && P.st === "play" && !s.done) return;
    if (!L || P.b !== L.b || P.mv !== L.mv) { L = { b: P.b, sc: P.sc, mv: P.mv }; rebuild(P.b); }
    else L.sc = P.sc;
  }
  function drawCells() {
    cellsBox.replaceChildren(...Array.from({ length: n * n }, () => h("i")));
    board.classList.toggle("big", n >= 5);
  }

  function update(c) {
    ctx = c;
    const s = ctx.state, P = s.p[ctx.me];
    hud.update(ctx);
    sync();
    drawStats();
    let v = null;
    if (s.done) v = s.endBy === "time" ? "Temps écoulé !" : s.endBy === "goal" ? "2048 atteint !" : "Fin de la course";
    else if (P && P.st === "stuck") v = "Plus de coup possible";
    else if (P && P.st === "out") v = "Tu as abandonné";
    veil.replaceChildren(...(v ? [h("span", null, v, h("small", null, P ? `Score : ${fmt(P.sc)}` : ""))] : []));
    veil.classList.toggle("on", !!v);
    const live = P && P.st === "play" && !s.done;
    if (tools.dataset.live !== String(!!live)) {
      tools.dataset.live = String(!!live);
      tools.replaceChildren(...(live ? [giveupButton(() => ctx)] : []));
    }
  }

  update(ctx0);
  return { update, destroy() { hud.destroy(); offSwipe(); flush(); } };
}
