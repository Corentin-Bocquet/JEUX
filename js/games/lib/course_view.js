// Affichage commun des courses (2048, démineur, labyrinthe, puzzle) : bandeau des joueurs avec leur
// progression en direct, chrono qui déclenche la fin au temps limite, bouton d'abandon.
// Styles : css/g/course.css (importé par la feuille de chaque jeu).
import { h } from "../../ui.js";
import { nameOf } from "../../views/common.js";
import { deadline, fmtTime } from "./course.js";

export const STATUS = { play: "", won: "Arrivé", out: "Abandon", dead: "Éliminé", stuck: "Bloqué", time: "Temps écoulé" };
const MEDAL = ["", "🥇", "🥈", "🥉"];
export const COLORS = ["#22C55E", "#3B82F6", "#F97316", "#A855F7", "#EF4444", "#EAB308", "#14B8A6", "#EC4899"];
export const colorOf = (s, id) => COLORS[Math.max(0, s.ids.indexOf(id)) % COLORS.length];

// cfg : { prog(s, id) 0..1, label(s, id), message(s, ctx) texte quand je joue, endText(s, ctx) facultatif }
export function courseHud(ctx0, cfg) {
  let ctx = ctx0, ticked = 0;
  const msg = h("div", { class: "turnmsg g-course-msg" });
  const clock = h("div", { class: "g-course-clock", "aria-label": "Temps restant" });
  const strip = h("div", { class: "g-course-strip" });
  const el = h("div", { class: "g-course" }, h("div", { class: "g-course-head" }, msg, clock), strip);
  const timer = setInterval(() => drawClock(), 250);

  function drawClock() {
    const s = ctx.state;
    if (!s) return;
    const dl = deadline(s);
    if (!isFinite(dl)) { clock.style.display = "none"; return; }
    clock.style.display = "";
    const left = s.done ? 0 : dl - Date.now();
    if (!s.done && left <= 0 && ticked !== dl && s.ids.includes(ctx.me)) { ticked = dl; ctx.act({ type: "tick" }); }
    const txt = "⏱ " + fmtTime(Math.max(0, left));
    if (clock.textContent !== txt) clock.textContent = txt;
    clock.classList.toggle("hurry", !s.done && left < 30000);
  }

  function update(c) {
    ctx = c;
    const s = ctx.state;
    const P = s.p[ctx.me];
    let txt, mine = false;
    if (s.done) txt = cfg.endText ? cfg.endText(s, ctx) : endText(s, ctx);
    else if (!P) txt = "Tu regardes la course.";
    else if (P.st !== "play") txt = (P.st === "won" ? `Arrivé ${P.pl === 1 ? "premier" : P.pl + "e"} ! ` : STATUS[P.st] + " : ") + "les autres continuent…";
    else { txt = cfg.message(s, ctx); mine = true; }
    msg.textContent = txt;
    msg.classList.toggle("me", mine);
    const ids = s.ids.slice().sort((a, b) => (a === ctx.me ? -1 : b === ctx.me ? 1 : 0));
    const kids = ids.map((id) => {
      const Q = s.p[id], pc = Math.round(100 * Math.max(0, Math.min(1, cfg.prog(s, id))));
      return h("div", { class: "g-course-pl st-" + Q.st + (id === ctx.me ? " me" : ""), style: { "--pc": colorOf(s, id) } },
        h("div", { class: "g-course-nm" }, h("i", { class: "g-course-dot" }), id === ctx.me ? "Toi" : nameOf(ctx, id),
          Q.st === "won" && Q.pl <= 3 ? h("span", { class: "g-course-medal" }, MEDAL[Q.pl]) : null),
        h("div", { class: "g-course-bar" }, h("i", { style: { width: pc + "%" } })),
        h("div", { class: "g-course-lb" }, Q.st === "play" || Q.st === "won" ? cfg.label(s, id) : STATUS[Q.st] + " · " + cfg.label(s, id)));
    });
    // on réutilise les cartes existantes pour que les barres glissent en douceur
    if (strip.children.length === kids.length && [...strip.children].every((k, i) => k.dataset.id === ids[i])) {
      kids.forEach((k, i) => {
        const old = strip.children[i];
        old.className = k.className;
        old.querySelector(".g-course-nm").replaceWith(k.querySelector(".g-course-nm"));
        old.querySelector(".g-course-bar i").style.width = k.querySelector(".g-course-bar i").style.width;
        old.querySelector(".g-course-lb").textContent = k.querySelector(".g-course-lb").textContent;
      });
    } else {
      kids.forEach((k, i) => (k.dataset.id = ids[i]));
      strip.replaceChildren(...kids);
    }
    drawClock();
  }

  update(ctx0);
  return { el, update, destroy() { clearInterval(timer); } };
}

export function endText(s, ctx) {
  const w = s.ids.filter((id) => s.p[id].st === "won").sort((a, b) => s.p[a].pl - s.p[b].pl)[0];
  if (w) return w === ctx.me ? "Bravo, tu es arrivé en premier !" : `${nameOf(ctx, w)} est arrivé en premier !`;
  return s.endBy === "time" ? "Temps écoulé ! Fin de la course." : "Course terminée !";
}

// bouton d'abandon à double appui (évite les accidents)
export function giveupButton(ctx, cls = "") {
  let sure = false;
  const b = h("button", { class: "btn small ghost " + cls, onclick: () => {
    if (!sure) { sure = true; b.textContent = "Sûr ? Touche encore"; setTimeout(() => { sure = false; b.textContent = "Abandonner"; }, 2500); return; }
    ctx().act({ type: "giveup" });
  } }, "Abandonner");
  return b;
}

// glissement du doigt (et flèches du clavier) : appelle fn("u" | "r" | "d" | "l")
export function swipe(target, fn, { keys = true } = {}) {
  let x0 = 0, y0 = 0, on = false, id = null;
  const down = (e) => { on = true; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; };
  const up = (e) => {
    if (!on || e.pointerId !== id) return;
    on = false;
    const dx = e.clientX - x0, dy = e.clientY - y0;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    fn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "r" : "l") : dy > 0 ? "d" : "u");
  };
  const cancel = () => { on = false; };
  target.addEventListener("pointerdown", down);
  target.addEventListener("pointerup", up);
  target.addEventListener("pointercancel", cancel);
  target.style.touchAction = "none";
  const KEYS = { ArrowUp: "u", ArrowRight: "r", ArrowDown: "d", ArrowLeft: "l", z: "u", d: "r", s: "d", q: "l" };
  const key = (e) => {
    if (!target.isConnected || e.target.closest("input,textarea")) return;
    const k = KEYS[e.key];
    if (k) { e.preventDefault(); fn(k); }
  };
  if (keys) document.addEventListener("keydown", key);
  return () => document.removeEventListener("keydown", key);
}
