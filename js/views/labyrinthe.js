import { h, svgEl } from "../ui.js";
import { nameOf } from "./common.js";
import { mazeOf, walk, progOf } from "../games/labyrinthe.js";
import { courseHud, giveupButton, swipe, colorOf } from "../games/lib/course_view.js";
import { fmtTime } from "../games/lib/course.js";

export const scoreOf = (s, id) => s.p[id].pts + " pts";
export const scoreLabel = (v, s, id) => `${v} pts · ${fmtTime(s.p[id].tt)}`;

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-labyrinthe" });
  root.append(el);
  const hud = courseHud(ctx, {
    prog: (s, id) => progOf(s, id),
    label: (s, id) => `${s.p[id].pts} pts` + (s.p[id].st === "won" ? ` · ${s.p[id].pl === 1 ? "1er" : s.p[id].pl + "e"}` : ""),
    message: (s) => `Manche ${s.rd + 1}/${s.rounds} : glisse vers le drapeau 🏁`,
    endText: (s, c) => {
      const best = s.ids.slice().sort((a, b) => s.p[b].pts - s.p[a].pts || s.p[a].tt - s.p[b].tt)[0];
      return best === c.me ? "Bravo, tu remportes le labyrinthe !" : `${nameOf(c, best)} remporte le labyrinthe !`;
    },
  });
  const board = h("div", { class: "g-labyrinthe-board", role: "application", "aria-label": "Labyrinthe : glisse ou utilise les flèches" });
  const svgBox = h("div", { class: "g-labyrinthe-svg" });
  const fog = h("div", { class: "g-labyrinthe-fog" });
  const pawns = h("div", { class: "g-labyrinthe-pawns" });
  const exitMark = h("div", { class: "g-labyrinthe-exit" }, "🏁");
  const pop = h("div", { class: "g-course-pop" });
  board.append(svgBox, exitMark, fog, pawns, pop);
  const pad = h("div", { class: "g-labyrinthe-pad" }, [["l", "←", "Gauche"], ["u", "↑", "Haut"], ["d", "↓", "Bas"], ["r", "→", "Droite"]].map(([d, t, lb]) =>
    h("button", { class: "g-labyrinthe-key", "aria-label": lb, onclick: () => move(d) }, t)));
  const tools = h("div", { class: "g-course-tools" });
  el.append(hud.el, board, pad, tools);

  let mazeKey = "", pred = null, shownRd = -1, popKey = "";
  const shown = {}; // id -> { pos, mv, rd, el }

  function cellXY(s, i) { return { x: ((i % s.w) + 0.5) / s.w * 100, y: (Math.floor(i / s.w) + 0.5) / s.h * 100 }; }

  function drawMaze() {
    const s = ctx.state, M = mazeOf(s);
    const key = s.w + "x" + s.h + ":" + s.mz;
    if (key === mazeKey) return;
    mazeKey = key;
    const U = 10;
    let d = "";
    for (let i = 0; i < s.w * s.h; i++) {
      const r = Math.floor(i / s.w), c = i % s.w, x = c * U, y = r * U;
      if (!(M.m[i] & 1)) d += `M${x} ${y}h${U}`;
      if (!(M.m[i] & 8)) d += `M${x} ${y}v${U}`;
      if (c === s.w - 1 && !(M.m[i] & 2)) d += `M${x + U} ${y}v${U}`;
      if (r === s.h - 1 && !(M.m[i] & 4) && i !== M.exit) d += `M${x} ${y + U}h${U}`;
    }
    const W = s.w * U, H = s.h * U;
    svgBox.replaceChildren(svgEl(`<svg viewBox="-2 -2 ${W + 4} ${H + 4}" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="${W}" height="${H}" rx="3" class="g-labyrinthe-floor"/>
      <rect x="${W - U}" y="${H - U}" width="${U}" height="${U}" class="g-labyrinthe-goal"/>
      <rect x="0" y="0" width="${U}" height="${U}" class="g-labyrinthe-start"/>
      <path d="${d}" class="g-labyrinthe-wsh" transform="translate(.5 .9)"/>
      <path d="${d}" class="g-labyrinthe-wall"/>
      <path d="${d}" class="g-labyrinthe-whi"/></svg>`));
    board.style.setProperty("--w", s.w);
    board.style.setProperty("--h", s.h);
    const e = cellXY(s, M.exit);
    exitMark.style.left = e.x + "%"; exitMark.style.top = e.y + "%";
    // brouillard : rayon de vue d'environ 2,5 cases
    const ray = 2 * s.w; // rayon du dégradé, en cases (le brouillard fait 4 fois la largeur)
    fog.style.background = `radial-gradient(circle farthest-side, transparent ${(1.9 / ray) * 100}%, rgba(6, 22, 10, .55) ${(2.7 / ray) * 100}%, rgba(6, 22, 10, .97) ${(3.6 / ray) * 100}%)`;
  }

  function target(id) {
    const s = ctx.state, P = s.p[id];
    return id === ctx.me && pred && pred.rd === s.rd && pred.mv > P.mv ? pred : { ...P, rd: s.rd };
  }

  function drawPawns(animate) {
    const s = ctx.state;
    // pions qui partagent une case : on les écarte un peu
    const at = {};
    const order = s.ids.filter((id) => id !== ctx.me).concat(s.ids.includes(ctx.me) ? [ctx.me] : []);
    for (const id of order) { const T = target(id); (at[T.pos] = at[T.pos] || []).push(id); }
    for (const id of order) {
      const T = target(id), P = s.p[id];
      let S = shown[id];
      if (!S) {
        const pe = h("div", { class: "g-labyrinthe-pawn" + (id === ctx.me ? " me" : ""), style: { "--pc": colorOf(s, id) }, title: id === ctx.me ? "Toi" : nameOf(ctx, id) },
          h("span", null, (id === ctx.me ? "Moi" : nameOf(ctx, id)).slice(0, 1).toUpperCase()));
        S = shown[id] = { pos: T.pos, mv: T.mv, rd: T.rd, el: pe };
        pawns.append(pe);
        put(S.el, s, T.pos, id, at);
        continue;
      }
      S.el.classList.toggle("won", P.st === "won");
      S.el.classList.toggle("off", P.st === "out");
      if (S.rd !== T.rd || !animate) { put(S.el, s, T.pos, id, at); Object.assign(S, { pos: T.pos, mv: T.mv, rd: T.rd }); continue; }
      if (S.pos !== T.pos) {
        const lp = T.lp || [];
        const gap = lp.length ? Math.abs(lp[0] - S.pos) : 0;
        const near = gap === 1 || gap === s.w;
        const path = [S.pos, ...(near && lp[lp.length - 1] === T.pos ? lp : [T.pos])];
        const kf = path.map((i) => { const p = cellXY(s, i); return { left: p.x + "%", top: p.y + "%" }; });
        const dur = Math.min(90 * (path.length - 1), 650);
        try { S.el.animate(kf, { duration: dur, easing: "ease-out" }); if (id === ctx.me && s.fog) fog.animate(kf, { duration: dur, easing: "ease-out" }); } catch {}
      }
      put(S.el, s, T.pos, id, at);
      Object.assign(S, { pos: T.pos, mv: T.mv, rd: T.rd });
    }
  }
  function put(pe, s, pos, id, at) {
    const p = cellXY(s, pos);
    const group = at[pos] || [id], k = group.indexOf(id), n = group.length;
    const off = n > 1 ? (k - (n - 1) / 2) * Math.min(0.32, 0.9 / n) : 0;
    pe.style.left = p.x + (off * 100) / s.w + "%";
    pe.style.top = p.y + (n > 1 ? ((k % 2 ? 1 : -1) * 0.12 * 100) / s.h : 0) + "%";
    if (id === ctx.me) { fog.style.left = p.x + "%"; fog.style.top = p.y + "%"; }
  }

  function move(d) {
    const s = ctx.state, P = s.p[ctx.me];
    if (!P || P.st !== "play" || s.done) return;
    const T = target(ctx.me);
    const path = walk(mazeOf(s), T.pos, d);
    const me = shown[ctx.me];
    if (!path) {
      if (me) { me.el.classList.remove("bump"); void me.el.offsetWidth; me.el.classList.add("bump"); }
      ctx.buzz(15);
      return;
    }
    pred = { pos: path[path.length - 1], mv: T.mv + path.length, lp: path, rd: s.rd, st: "play" };
    ctx.sfx.tap();
    drawPawns(true);
    if (pred.pos === mazeOf(s).exit) { ctx.sfx.win(); ctx.buzz(40); }
    Promise.resolve(ctx.act({ type: "move", d })).then((ok) => { if (ok === false) { pred = null; drawPawns(true); } });
  }
  const offSwipe = swipe(board, move);

  function showPop(s) {
    if (!s.prev) return;
    const key = s.prev.rd + ":" + s.rd + ":" + s.done;
    if (key === popKey) return;
    popKey = key;
    const w = s.prev.order[0];
    const who = w ? (w === ctx.me ? "Tu gagnes la manche !" : `${nameOf(ctx, w)} gagne la manche`) : "Personne n'est sorti à temps";
    const big = s.done ? "Fin de la partie" : `Manche ${s.rd + 1}/${s.rounds}`;
    pop.replaceChildren(h("span", null, big, h("small", null, who)));
    if (w === ctx.me) ctx.sfx.ok();
    clearTimeout(showPop.t);
    showPop.t = setTimeout(() => pop.replaceChildren(), 2200);
  }

  function update(c) {
    ctx = c;
    const s = ctx.state, P = s.p[ctx.me];
    if (pred && P && (P.mv >= pred.mv || pred.rd !== s.rd || P.st !== "play" || s.done)) pred = null;
    hud.update(ctx);
    drawMaze();
    board.classList.toggle("fog", !!s.fog && !!P && !s.done);
    const newRound = shownRd !== -1 && shownRd !== s.rd;
    drawPawns(shownRd === s.rd);
    if (newRound || (s.done && s.prev && s.rounds > 1)) showPop(s);
    shownRd = s.rd;
    const live = P && P.st === "play" && !s.done;
    if (tools.dataset.live !== String(!!live)) {
      tools.dataset.live = String(!!live);
      tools.replaceChildren(...(live ? [giveupButton(() => ctx)] : []));
    }
    pad.classList.toggle("off", !live);
  }

  update(ctx0);
  return { update, destroy() { hud.destroy(); offSwipe(); clearTimeout(showPop.t); } };
}
