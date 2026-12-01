// Affichage commun aux courses d'arcade (Blocs, Snake, Mémoire des couleurs) : chrono, place,
// compte à rebours, écran « terminé », envoi des scores (toutes les 2,5 s, puis à la fin).
// Les classes sont préfixées par celui du jeu (p = "g-snake" donne g-snake-hud...).
import { h } from "../../ui.js";
import { t0, deadline, GRACE, fmtClock } from "./blocs_arcade.js";

const PLACE = (n) => (n === 1 ? "1er" : n + "e");

export function arcadeKit(ctx0, p, { unit = (n) => String(n) } = {}) {
  let ctx = ctx0, key = "", sent = { sc: -1, at: 0, extra: "" }, ended = false, ticked = false, mine = 0;
  const clock = h("div", { class: p + "-clock" });
  const place = h("div", { class: p + "-place" });
  const count = h("div", { class: p + "-count" });
  const over = h("div", { class: p + "-over" });

  const st = () => ctx.state;
  const meP = () => st().p[ctx.me];
  const playing = () => !!meP() && meP().st === "play" && !st().done;

  const kit = {
    clock, place, count, over,
    get ctx() { return ctx; },
    // vrai quand une nouvelle manche commence (revanche) : la vue repart de zéro
    sync(c) {
      ctx = c;
      const k = (c.state.round || 0) + ":" + (c.state.startedAt || 0);
      if (k === key) return false;
      key = k; ended = false; ticked = false; sent = { sc: -1, at: 0, extra: "" }; mine = 0;
      return true;
    },
    // score déjà enregistré pour moi (reprise après rechargement)
    base: () => (meP() ? meP().sc : 0),
    playing,
    // "count" avant le départ, "play" pendant, "time" quand le chrono est fini
    phase(now = Date.now()) {
      const s = st();
      if (now < t0(s)) return "count";
      if (now >= deadline(s)) return "time";
      return "play";
    },
    left: (now = Date.now()) => deadline(st()) - now,
    // envoi du score : immédiat si force, sinon toutes les 2,5 s quand il a changé
    report(score, extra = {}, force = false) {
      mine = score;
      if (ended || !playing()) return;
      const now = Date.now(), ex = JSON.stringify(extra);
      if (score === sent.sc && ex === sent.extra) return;
      if (!force && now - sent.at < 2500) return;
      sent = { sc: score, at: now, extra: ex };
      ctx.act({ type: "progress", score, ...extra });
    },
    end(score, extra = {}) {
      mine = score;
      if (ended || !playing()) return;
      ended = true;
      ctx.act({ type: "end", score, ...extra });
    },
    get ended() { return ended || !playing(); },
    // à appeler régulièrement : chrono, place, compte à rebours, fin du temps pour tous
    paint(score = mine) {
      mine = score;
      const s = st(), now = Date.now(), ph = kit.phase(now);
      const left = kit.left(now);
      clock.textContent = "⏱️ " + (s.done ? "0:00" : ph === "count" ? fmtClock(s.dur * 1000) : fmtClock(left));
      clock.classList.toggle("hurry", ph === "play" && left < 10000);
      // place selon les scores (le mien en direct)
      const scores = s.ids.map((id) => (id === ctx.me ? Math.max(score, s.p[id].sc) : s.p[id].sc));
      const myS = scores[s.ids.indexOf(ctx.me)];
      const rank = 1 + scores.filter((x) => x > myS).length;
      place.textContent = s.ids.length > 1 ? `${PLACE(rank)} / ${s.ids.length}` : "Solo";
      place.classList.toggle("first", rank === 1 && s.ids.length > 1);
      // compte à rebours
      if (ph === "count") {
        const n = Math.ceil((t0(s) - now) / 1000);
        if (count.textContent !== String(n)) { count.textContent = String(n); count.className = p + "-count on"; void count.offsetWidth; count.classList.add("pop"); ctx.sfx.tap(); }
      } else if (count.classList.contains("on") && !count.classList.contains("go")) {
        count.textContent = "Partez !"; count.className = p + "-count on go"; ctx.sfx.ok();
        setTimeout(() => (count.className = p + "-count"), 700);
      }
      // après la fin du temps (+ marge), n'importe qui fait finir la partie (chacun son tour, pour ne pas se marcher dessus)
      if (!s.done && !ticked && now > deadline(s) + GRACE + 500 + Math.max(0, s.ids.indexOf(ctx.me)) * 1500) { ticked = true; ctx.act({ type: "tick" }); }
      // écran terminé
      const done = s.done || ended || (meP() && meP().st !== "play");
      over.classList.toggle("on", !!done);
      if (done) drawOver(myS);
    },
  };

  let overKey = "";
  function drawOver(myS) {
    const s = st();
    const rows = s.ids.map((id) => ({ id, sc: id === ctx.me ? myS : s.p[id].sc, st: s.p[id].st })).sort((a, b) => b.sc - a.sc);
    const k = JSON.stringify(rows) + s.done;
    if (k === overKey) return;
    overKey = k;
    const waiting = rows.filter((r) => r.st === "play").length;
    over.replaceChildren(h("div", { class: p + "-overbox" },
      h("div", { class: p + "-overt" }, s.done ? "Course terminée !" : meP().st === "time" ? "Temps écoulé !" : "Terminé !"),
      h("div", { class: p + "-overs" }, unit(myS)),
      h("div", { class: p + "-overw" }, s.done ? "Voici le classement." : waiting ? `On attend ${waiting} joueur${waiting > 1 ? "s" : ""}...` : "Calcul du classement..."),
      h("div", { class: p + "-overl" }, rows.map((r, i) => h("div", { class: p + "-overr" + (r.id === ctx.me ? " me" : "") },
        h("b", null, i + 1), h("span", null, (ctx.players[r.id] || { name: "?" }).name), h("em", null, r.st === "play" ? "en jeu" : ""), h("i", null, unit(r.sc)))))));
  }
  return kit;
}

// glissements de doigt : appelle fn("left" | "right" | "up" | "down") ; seuil en pixels
export function swipeDir(dx, dy, min = 24) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

// bouton qui se répète quand on le garde appuyé
export function holdButton(attrs, label, fn, { delay = 170, every = 55, repeat = true, onUp } = {}) {
  let t1 = 0, t2 = 0;
  const stop = () => { clearTimeout(t1); clearInterval(t2); b.classList.remove("on"); if (onUp) onUp(); };
  const b = h("button", { ...attrs, type: "button" }, label);
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    b.classList.add("on");
    fn();
    if (repeat) t1 = setTimeout(() => { t2 = setInterval(fn, every); }, delay);
  });
  b.addEventListener("pointerup", stop);
  b.addEventListener("pointerleave", stop);
  b.addEventListener("pointercancel", stop);
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  return b;
}
