import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { fmtJ } from "../games/lib/roulette_jetons.js";
import { PRIZES, drawnSet, rowsDone, missing, claimable, prizeValue, CARD_COST } from "../games/bingo.js";

export const scoreOf = (s, id) => fmtJ(s.bank[id]);
export const scoreLabel = (sc) => `${fmtJ(sc)} jetons`;

const CALL = ["QUINE !", "DOUBLE QUINE !", "CARTON PLEIN !"];
const ballHue = (n) => ["#EF4444", "#F97316", "#EAB308", "#22C55E", "#06B6D4", "#3B82F6", "#8B5CF6", "#EC4899", "#64748B"][Math.min(8, Math.floor(n / 10))];

export function mount(root, ctx0) {
  const el = h("div", { class: "g-bingo" });
  root.append(el);
  let ctx = ctx0, t0 = Date.now(), popUntil = 0, marks = {}, roundKey = "", seenDrawn = -1, seenWon = 0, sentK = -1, flash = null, flashT = 0;
  const s0 = () => ctx.state;

  const isMarked = (n) => (s0().auto ? drawnSet(s0()).has(n) : !!marks[n]);
  function tapCell(n) {
    const s = s0();
    if (s.auto || s.phase !== "play") return;
    if (marks[n]) return;
    if (!drawnSet(s).has(n)) { ctx.sfx.bad(); ctx.toast(`Le ${n} n'est pas encore sorti !`, "err"); return; }
    marks[n] = 1;
    ctx.sfx.tap();
    draw();
  }
  function announce() {
    const s = s0();
    const c = claimable(s, ctx.me);
    // le joueur doit avoir marqué ses numéros (sauf marquage automatique)
    const okMarks = c && (s.auto || rowsDone(s.cards[ctx.me][c.card], isMarked) >= c.prize + 1);
    if (!c || !okMarks) {
      const best = Math.min(...s.cards[ctx.me].map((card) => missing(card, s.prize, isMarked)));
      ctx.sfx.bad();
      ctx.toast(c && !okMarks ? "Marque d'abord tes numéros sortis !" : `Pas encore : il te manque ${best} numéro${best > 1 ? "s" : ""}.`, "err");
      return;
    }
    ctx.sfx.ok();
    ctx.act({ type: "claim", prize: c.prize, card: c.card });
  }

  function ballZone() {
    const s = s0();
    const seq = s.balls.slice(0, s.drawn);
    const cur = seq[seq.length - 1];
    return h("div", { class: "g-bingo-top" },
      h("div", { class: "g-bingo-cage" },
        cur ? h("div", { class: "g-bingo-ball big" + (Date.now() < popUntil ? " pop" : ""), style: { "--bc": ballHue(cur) } }, h("span", null, String(cur))) : h("div", { class: "g-bingo-ball big empty" }, h("span", null, "?"))),
      h("div", { class: "g-bingo-info" },
        h("div", { class: "g-bingo-count" }, `Boule ${s.drawn} / 90`, h("small", null, ` · partie ${s.roundNo}/${s.rounds}`)),
        h("div", { class: "g-bingo-prev" }, seq.slice(-6, -1).reverse().map((n) => h("span", { class: "g-bingo-ball", style: { "--bc": ballHue(n) } }, String(n)))),
        s.phase === "play" ? h("div", { class: "g-bingo-prize" }, "En jeu : ", h("b", null, PRIZES[s.prize]), ` · 🪙 ${fmtJ(prizeValue(s, s.prize))}`) : h("div", { class: "g-bingo-prize" }, "Partie terminée")));
  }

  function cardsZone() {
    const s = s0();
    const out = drawnSet(s);
    const cur = s.balls[s.drawn - 1];
    return h("div", { class: "g-bingo-cards" }, s.cards[ctx.me].map((card, ci) => {
      const done = rowsDone(card, isMarked);
      const miss = missing(card, Math.min(2, s.prize), isMarked);
      return h("div", { class: "g-bingo-card" + (s.won.some((w) => w.who.some((x) => x[0] === ctx.me && x[1] === ci)) ? " won" : "") },
        h("div", { class: "g-bingo-chead" }, h("span", null, `Carton ${ci + 1}`), h("span", null, done ? `${done} ligne${done > 1 ? "s" : ""} ✅ · ` : "", s.phase === "play" ? `il manque ${miss}` : "")),
        h("div", { class: "g-bingo-grid" }, card.map((n, i) => n
          ? h("button", { class: "g-bingo-cell" + (isMarked(n) ? " mk" : "") + (n === cur && !isMarked(n) ? " cur" : "") + (!s.auto && out.has(n) && !isMarked(n) && n !== cur ? " miss" : ""),
            "aria-label": `Numéro ${n}`, onclick: () => tapCell(n) }, String(n))
          : h("div", { class: "g-bingo-cell blank" + (i % 9 === 4 ? " logo" : "") }))));
    }));
  }

  function actionZone() {
    const s = s0();
    if (s.phase === "end") return endZone();
    const frozen = (s.frozen[ctx.me] || 0) > s.drawn;
    const c = claimable(s, ctx.me);
    const ready = c && (s.auto || rowsDone(s.cards[ctx.me][c.card], isMarked) >= c.prize + 1);
    const p = c ? c.prize : s.prize;
    return h("div", { class: "g-bingo-act" },
      h("button", { class: "g-bingo-call" + (ready ? " ready" : ""), disabled: frozen, onclick: announce },
        frozen ? `Fausse annonce ! Attends ${s.frozen[ctx.me] - s.drawn} boule${s.frozen[ctx.me] - s.drawn > 1 ? "s" : ""}` : `📣 ${CALL[p]}`),
      h("div", { class: "small dim center" }, s.auto ? "Marquage automatique : annonce dès que le bouton brille !" : "Touche les numéros sortis pour les marquer, puis annonce."),
      h("div", { class: "g-bingo-others" }, s.ids.filter((id) => id !== ctx.me).map((id) => {
        const m = Math.min(...s.cards[id].map((card) => missing(card, s.prize, (v) => drawnSet(s).has(v))));
        return h("span", { class: "g-bingo-pl" + (m <= 1 ? " hot" : "") }, nameOf(ctx, id), " ", m === 0 ? "📣" : m === 1 ? "🔥 attend 1" : `· ${m}`);
      })));
  }

  function endZone() {
    const s = s0();
    const rows = s.won.map((w) => h("div", { class: "g-bingo-wrow" }, h("b", null, PRIZES[w.p]), h("span", null, w.who.map(([id]) => nameOf(ctx, id)).join(" et ")),
      h("small", null, `boule ${w.k} · 🪙 ${fmtJ(Math.floor(prizeValue(s, w.p) / w.who.length))}${w.who.length > 1 ? " chacun" : ""}`)));
    const c = claimable(s, ctx.me);
    const ready = s.ready.includes(ctx.me);
    return h("div", { class: "g-bingo-act" },
      h("div", { class: "g-bingo-wins" }, rows),
      c ? h("button", { class: "g-bingo-call ready", onclick: announce }, "📣 CARTON PLEIN AUSSI !") : null,
      s.done ? h("div", { class: "turnmsg me" }, "C'est fini ! Place au classement.")
        : ready ? h("div", { class: "small dim center" }, "On attend les autres…")
          : h("button", { class: "btn green block", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "next" }); } },
            s.roundNo >= s.rounds ? "Voir le classement" : `Partie suivante (carton${s.ncards > 1 ? "s" : ""} : ${CARD_COST * s.ncards} jetons)`));
  }

  function draw() {
    const s = s0();
    const kids = [ballZone()];
    if (flash && Date.now() < flashT) kids.push(h("div", { class: "g-bingo-flash" + (flash.me ? " me" : "") }, flash.txt));
    kids.push(actionZone(), cardsZone());
    el.replaceChildren(...kids);
  }

  function update(c) {
    ctx = c;
    const s = s0();
    const rk = s.roundNo + ":" + s.balls[0];
    if (rk !== roundKey) { roundKey = rk; marks = {}; seenDrawn = s.drawn; seenWon = s.won.length; sentK = -1; t0 = Date.now(); }
    if (s.drawn !== seenDrawn) {
      seenDrawn = s.drawn;
      ctx.sfx.dice();
      popUntil = Date.now() + 700;
      const n = s.balls[s.drawn - 1];
      if (s.cards[ctx.me].some((card) => card.includes(n))) ctx.buzz(15);
    }
    if (s.won.length !== seenWon) {
      const w = s.won[s.won.length - 1];
      seenWon = s.won.length;
      const me = w.who.some((x) => x[0] === ctx.me);
      flash = { txt: `${me ? "Tu cries" : nameOf(ctx, w.who[0][0]) + " crie"} ${CALL[w.p]}`, me, n: w.who.length };
      flashT = Date.now() + 3500;
      me ? ctx.sfx.win() : ctx.sfx.coin();
      setTimeout(() => el.isConnected && draw(), 3600);
    }
    draw();
  }

  // le meneur fait sortir les boules à son rythme
  const iv = setInterval(() => {
    const s = s0();
    if (!s || s.result || s.phase !== "play" || s.caller !== ctx.me || s.drawn >= 90 || sentK === s.drawn) return;
    const last = s.won[s.won.length - 1];
    const wait = s.pace + (last && last.k === s.drawn ? 2500 : 0);
    if (s.drawn === 0 || !s.lastAt ? Date.now() - t0 < 1800 : Date.now() - s.lastAt < wait) return;
    sentK = s.drawn;
    ctx.act({ type: "draw", k: s.drawn }).then((ok) => { if (!ok) sentK = -1; });
  }, 250);
  update(ctx0);
  return { update, destroy() { clearInterval(iv); } };
}
