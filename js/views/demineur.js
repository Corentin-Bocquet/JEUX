import { h } from "../ui.js";
import { clone } from "../engine.js";
import { reduce, mapsOf, safeCount, openedOf, progOf, PENALTY } from "../games/demineur.js";
import { courseHud, giveupButton } from "../games/lib/course_view.js";
import { fmtTime } from "../games/lib/course.js";

export const scoreOf = (s, id) => (s.p[id].st === "won" ? fmtTime(s.p[id].t) : Math.round(100 * progOf(s, id)) + " %");
export const scoreLabel = (v, s, id) => (s.p[id].st === "won" ? `${fmtTime(s.p[id].t)}` + (s.p[id].b && s.boom === "pen" ? ` (dont ${s.p[id].b * 20} s de pénalité)` : "") : `${v} % ouvert`);

const LONG_MS = 380;

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-demineur" });
  root.append(el);
  let flagMode = false, pred = null, lastV = "", lastTap = -1, gridKey = "";
  const hud = courseHud(ctx, {
    prog: (s, id) => progOf(s, id),
    label: (s, id) => (s.p[id].st === "won" ? "⏱ " + fmtTime(s.p[id].t) : Math.round(100 * progOf(s, id)) + " %") + (s.p[id].b ? ` · 💥${s.p[id].b}` : ""),
    message: () => (flagMode ? "Mode drapeau : touche les cases minées." : "Ouvre toutes les cases sans mine. Appui long = drapeau."),
  });
  const left = h("div", { class: "g-demineur-left" });
  const modeBtn = h("button", { class: "g-demineur-mode", "aria-pressed": "false", onclick: () => { flagMode = !flagMode; ctx.sfx.tap(); drawBar(); hud.update(ctx); } });
  const bar = h("div", { class: "g-demineur-bar" }, left, modeBtn);
  const grid = h("div", { class: "g-demineur-grid", role: "grid", "aria-label": "Grille du démineur" });
  const wrap = h("div", { class: "g-demineur-wrap" }, grid);
  const tools = h("div", { class: "g-course-tools" });
  el.append(hud.el, bar, wrap, tools);
  let cells = [];

  function myView() {
    const s = ctx.state, P = s.p[ctx.me];
    if (!P) return null;
    return pred && pred.mv > P.mv ? pred : P;
  }

  function act(type, i) {
    const s = ctx.state, P = s.p[ctx.me];
    if (!P || P.st !== "play" || s.done) return;
    const a = { type, i };
    // on joue tout de suite sur une copie locale, le serveur confirmera
    let local;
    try { local = reduce(clone(s), ctx.me, { ...a, now: Date.now() }); }
    catch (e) { ctx.sfx.bad(); ctx.toast(e.message); return; }
    const Q = local.p[ctx.me];
    pred = { v: Q.v, mv: Q.mv, b: Q.b, st: Q.st };
    lastTap = i;
    if (local.last && local.last.t === "boom") { ctx.sfx.bad(); ctx.buzz(200); }
    else if (type === "flag") { ctx.sfx.tap(); ctx.buzz(25); }
    else if (Q.st === "won") ctx.sfx.win();
    else ctx.sfx.tap();
    drawGrid();
    Promise.resolve(ctx.act(a)).then((ok) => { if (ok === false) { pred = null; drawGrid(); } });
  }

  function buildGrid() {
    const s = ctx.state;
    grid.style.setProperty("--w", s.w);
    grid.classList.toggle("big", s.w >= 12);
    cells = Array.from({ length: s.w * s.h }, (_, i) => {
      const b = h("button", { class: "g-demineur-c", "aria-label": `Ligne ${Math.floor(i / s.w) + 1} colonne ${(i % s.w) + 1}` });
      let timer = null, longDone = false;
      b.addEventListener("pointerdown", (e) => {
        if (e.button > 0) return;
        longDone = false;
        clearTimeout(timer);
        timer = setTimeout(() => { longDone = true; b.classList.remove("press"); act("flag", i); }, LONG_MS);
        b.classList.add("press");
      });
      const cancel = () => { clearTimeout(timer); b.classList.remove("press"); };
      b.addEventListener("pointerleave", cancel);
      b.addEventListener("pointercancel", cancel);
      b.addEventListener("pointerup", (e) => {
        cancel();
        if (e.button > 0 || longDone) return;
        const V = myView();
        if (!V) return;
        if (V.v[i] === "1") act("open", i); // chiffre : ouverture des voisines
        else act(flagMode ? "flag" : "open", i);
      });
      b.addEventListener("contextmenu", (e) => { e.preventDefault(); if (!longDone) act("flag", i); longDone = true; });
      return b;
    });
    grid.replaceChildren(...cells);
    lastV = "";
  }

  function drawGrid() {
    const s = ctx.state;
    const key = s.w + "x" + s.h + ":" + s.mines.join(",");
    if (key !== gridKey) { gridKey = key; pred = null; buildGrid(); }
    const V = myView() || { v: s.p[s.ids[0]].v, st: "play" };
    const { mine, num } = mapsOf(s);
    const over = s.done || V.st !== "play";
    const fresh = lastV && V.v !== lastV;
    const r0 = Math.floor(lastTap / s.w), c0 = lastTap % s.w;
    for (let i = 0; i < cells.length; i++) {
      const ch = V.v[i], b = cells[i];
      let cls = "g-demineur-c", txt = "";
      if (ch === "1") {
        cls += " op";
        if (num[i] > 0) { txt = String(num[i]); cls += " n" + num[i]; }
        if (fresh && lastV[i] !== "1") {
          cls += " new";
          const d = lastTap >= 0 ? Math.max(Math.abs(Math.floor(i / s.w) - r0), Math.abs((i % s.w) - c0)) : 0;
          b.style.setProperty("--d", Math.min(d, 12) * 28 + "ms");
        }
      } else if (ch === "2") {
        cls += over && !mine[i] ? " bad" : " fl"; txt = over && !mine[i] ? "✖" : "🚩";
      } else if (ch === "3") { cls += " boom"; txt = "💥"; }
      else if (over && mine[i]) { cls += " mine"; txt = "💣"; }
      if (b.className.replace(" press", "") !== cls) b.className = cls;
      if (b.textContent !== txt) b.textContent = txt;
      b.disabled = over;
    }
    lastV = V.v;
    drawBar();
  }

  function drawBar() {
    const s = ctx.state, V = myView();
    const flags = V ? [...V.v].filter((x) => x === "2" || x === "3").length : 0;
    left.replaceChildren(h("span", { class: "g-demineur-pill" }, "💣 ", h("b", null, String(s.mines.length - flags))),
      h("span", { class: "g-demineur-pill" }, "✅ ", h("b", null, `${V ? openedOf(V.v) : 0}/${safeCount(s)}`)),
      V && V.b && s.boom === "pen" ? h("span", { class: "g-demineur-pill red" }, `+${V.b * PENALTY / 1000} s`) : null);
    modeBtn.replaceChildren(h("span", { class: "g-demineur-sw" + (flagMode ? " on" : "") }, h("i", null, "⛏️"), h("i", null, "🚩")),
      h("span", null, flagMode ? "Drapeau" : "Creuser"));
    modeBtn.setAttribute("aria-pressed", String(flagMode));
    modeBtn.classList.toggle("on", flagMode);
  }

  function update(c) {
    ctx = c;
    const s = ctx.state, P = s.p[ctx.me];
    if (pred && P && (P.mv >= pred.mv || P.st !== "play" || s.done)) pred = null;
    hud.update(ctx);
    drawGrid();
    const live = P && P.st === "play" && !s.done;
    if (tools.dataset.live !== String(!!live)) {
      tools.dataset.live = String(!!live);
      tools.replaceChildren(...(live ? [giveupButton(() => ctx)] : []));
    }
    wrap.classList.toggle("dead", !!P && P.st === "dead");
  }

  update(ctx0);
  return { update, destroy() { hud.destroy(); } };
}
