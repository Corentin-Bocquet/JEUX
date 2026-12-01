import { h, sheet } from "../ui.js";
import { nameOf } from "./common.js";
import { fmtJ } from "../games/lib/roulette_jetons.js";
import { SYM, PAY, SCAT_PAY, BETS, LINES, REELS, gridOf, WILD, SCAT } from "../games/slots.js";

export const scoreOf = (s, id) => fmtJ(s.bank[id]);
export const scoreLabel = (sc) => `${fmtJ(sc)} jetons`;

const CELL = 60;
const STOP_MS = (k) => 650 + k * 320;

export function mount(root, ctx0) {
  const el = h("div", { class: "g-slots" });
  root.append(el);
  let ctx = ctx0, bet = null, seen = -1, busy = false, pending = false, timers = [];
  const s0 = () => ctx.state;

  // ---------------- la machine (construite une fois, puis animée)
  const jpEl = h("b", null, "");
  const jackpot = h("div", { class: "g-slots-jp" }, h("span", { class: "g-slots-bulbs" }), h("small", null, "JACKPOT COMMUN"), jpEl);
  const reels = [0, 1, 2, 3, 4].map(() => h("div", { class: "g-slots-strip" }));
  const cols = reels.map((st) => h("div", { class: "g-slots-reel" }, st));
  const window_ = h("div", { class: "g-slots-window" }, ...cols, h("div", { class: "g-slots-payline" }));
  const lcd = h("div", { class: "g-slots-lcd" });
  const machine = h("div", { class: "g-slots-machine" }, h("div", { class: "g-slots-top" }, "🎰 SUPER 7 🎰"), window_, lcd);
  const ctrl = h("div", { class: "g-slots-ctrl" });
  const others = h("div", { class: "g-slots-others" });
  el.append(jackpot, machine, ctrl, others);

  function setGrid(g, k = null) {
    reels.forEach((st, i) => {
      if (k != null && i !== k) return;
      st.style.transition = "none";
      st.style.transform = "translateY(0)";
      st.replaceChildren(...g[i].map((x) => cellEl(x)));
    });
  }
  const cellEl = (x) => h("div", { class: "g-slots-cell" + (x === SCAT ? " scat" : x === WILD ? " wild" : "") }, SYM[x]);

  function spinAnim(last) {
    const g = gridOf(last.stops);
    busy = true;
    timers.forEach(clearTimeout); timers = [];
    window_.querySelectorAll(".win").forEach((c) => c.classList.remove("win"));
    window_.classList.remove("big");
    lcd.className = "g-slots-lcd"; lcd.textContent = "Bonne chance !";
    ctx.sfx.roll();
    reels.forEach((st, k) => {
      const filler = Array.from({ length: 14 + k * 4 }, (_, i) => REELS[k][(last.stops[k] + 7 + i * 5) % REELS[k].length]);
      const cur = [...st.children].slice(0, 3).map((c) => SYM.indexOf(c.textContent));
      const seq = [...g[k], ...filler, ...cur.map((x) => (x < 0 ? 0 : x))];
      st.style.transition = "none";
      st.replaceChildren(...seq.map((x) => cellEl(x)));
      const off = (seq.length - 3) * CELL;
      st.style.transform = `translateY(${-off}px)`;
      st.classList.add("blur");
      void st.offsetHeight;
      st.style.transition = `transform ${STOP_MS(k)}ms cubic-bezier(.2,.75,.35,1.06)`;
      st.style.transform = "translateY(0)";
      timers.push(setTimeout(() => { st.classList.remove("blur"); setGrid(g, k); ctx.sfx.card(); }, STOP_MS(k) + 20));
    });
    timers.push(setTimeout(() => { busy = false; showWin(last, g); draw(); }, STOP_MS(4) + 80));
  }

  function showWin(last, g) {
    const cells = (k, r) => reels[k].children[r];
    for (const [l] of last.wins) LINES[l].forEach((r, k) => { const c = cells(k, r); if (c && (k < winLen(last, l))) c.classList.add("win"); });
    if (last.scat >= 3) g.forEach((col, k) => col.forEach((x, r) => { if (x === SCAT) cells(k, r).classList.add("win"); }));
    const net = last.win - last.cost;
    if (last.jp) { lcd.className = "g-slots-lcd jp"; lcd.textContent = `💎 JACKPOT ! +${fmtJ(last.win)} 💎`; window_.classList.add("big"); ctx.sfx.win(); ctx.buzz(200); }
    else if (last.win > 0) {
      lcd.className = "g-slots-lcd up" + (last.win >= last.cost * 10 ? " huge" : "");
      lcd.textContent = (last.win >= last.cost * 10 ? "MÉGA GAIN ! " : "Gagné ! ") + `+${fmtJ(last.win)}`;
      if (last.win >= last.cost * 10) window_.classList.add("big");
      last.win >= last.cost * 3 ? ctx.sfx.win() : ctx.sfx.coin();
      if (net > 0) ctx.buzz(30);
    } else { lcd.className = "g-slots-lcd"; lcd.textContent = "Pas de chance… relance !"; }
  }
  const winLen = (last, l) => (last.wins.find((w) => w[0] === l) || [0, 0, 5])[2];

  // ---------------- commandes
  function draw() {
    const s = s0();
    jpEl.textContent = "💰 " + fmtJ(Math.floor(s.jp));
    const left = s.left[ctx.me], bank = s.bank[ctx.me];
    if (bet == null) bet = s.bet[ctx.me];
    const afford = BETS.filter((b) => b * s.lines <= bank);
    if (!afford.includes(bet) && afford.length) bet = afford[afford.length - 1];
    const can = left > 0 && afford.length > 0;
    const idx = BETS.indexOf(bet);
    const change = (d) => { const j = idx + d; if (j < 0 || j >= BETS.length || !afford.includes(BETS[j])) return; bet = BETS[j]; ctx.sfx.tap(); draw(); };
    ctrl.replaceChildren(
      h("div", { class: "g-slots-stats" },
        h("div", null, h("small", null, "Tapis"), h("b", null, "🪙 " + fmtJ(busy && s.last[ctx.me] ? bank - s.last[ctx.me].win : bank))),
        h("div", null, h("small", null, "Lancers"), h("b", null, `${left} / ${s.spins}`)),
        h("div", null, h("small", null, "Lignes"), h("b", null, String(s.lines)))),
      can ? h("div", { class: "g-slots-betrow" },
        h("button", { class: "g-slots-pm", "aria-label": "Baisser la mise", disabled: idx <= 0 || busy, onclick: () => change(-1) }, "−"),
        h("div", { class: "g-slots-bet" }, h("small", null, "Mise par ligne"), h("b", null, String(bet)), h("small", null, `Total : ${fmtJ(bet * s.lines)}`)),
        h("button", { class: "g-slots-pm", "aria-label": "Monter la mise", disabled: idx >= BETS.length - 1 || !afford.includes(BETS[idx + 1]) || busy, onclick: () => change(1) }, "+"),
        h("button", { class: "g-slots-go" + (busy || pending ? " off" : ""), disabled: busy || pending, onclick: spin }, busy ? "…" : "LANCER"))
        : h("div", { class: "turnmsg" }, left > 0 ? "Plus assez de jetons pour lancer." : s.done ? "Partie terminée !" : "Tous tes lancers sont faits ! On attend les autres…"),
      h("button", { class: "btn ghost small block", onclick: paytable }, "📜 Table des gains"));
    others.replaceChildren(
      s.big.length ? h("div", { class: "g-slots-feed" }, s.big.slice().reverse().map(([id, w, jp]) => h("span", null, jp ? "💎 " : "🔥 ", nameOf(ctx, id), " +", fmtJ(w)))) : null,
      ...s.ids.filter((id) => id !== ctx.me).map((id) => {
        const l = s.last[id];
        return h("div", { class: "g-slots-orow" + (l && l.win > l.cost ? " hot" : "") },
          h("span", { class: "nm" }, nameOf(ctx, id)),
          h("span", { class: "g-slots-mini" }, l ? gridOf(l.stops).map((c) => SYM[c[1]]).join("") : "·····"),
          h("small", null, `${s.left[id]} lancer${s.left[id] > 1 ? "s" : ""}`),
          h("b", null, "🪙 " + fmtJ(s.bank[id])));
      }));
  }
  function spin() {
    const s = s0();
    if (busy || pending || !s.left[ctx.me]) return;
    pending = true;
    ctx.sfx.tap();
    ctx.act({ type: "spin", bet }).then(() => { pending = false; draw(); });
    draw();
  }
  function paytable() {
    const rows = PAY.map((p, i) => h("div", { class: "g-slots-prow" }, h("span", { class: "g-slots-psym" }, SYM[i].repeat(1)),
      ...p.map((v, j) => h("span", null, h("small", null, `×${j + 3}`), " ", String(v)))));
    const s = s0();
    sheet(h("div", { class: "g-slots-pay" },
      h("p", { class: "small dim" }, `Gains en fois ta mise par ligne, 3, 4 ou 5 symboles alignés depuis la gauche sur une des ${s.lines} lignes. ⭐ remplace tout sauf 💎.`),
      ...rows,
      h("div", { class: "g-slots-prow scat" }, h("span", { class: "g-slots-psym" }, "💎"), h("span", null, h("small", null, "×3"), ` ${SCAT_PAY[3]}× total`), h("span", null, h("small", null, "×4"), ` ${SCAT_PAY[4]}× total`), h("span", null, h("small", null, "×5"), " JACKPOT")),
      h("p", { class: "small dim" }, "💎 compte n'importe où sur les rouleaux. Retour moyen : environ 95 %, jackpot compris.")), { title: "Table des gains" });
  }

  function update(c) {
    ctx = c;
    const s = s0();
    const last = s.last[ctx.me];
    const n = last ? last.n : 0;
    if (seen === -1) { setGrid(last ? gridOf(last.stops) : gridOf([0, 8, 16, 24, 4])); seen = n; lcd.textContent = "Règle ta mise et lance !"; if (last) showWin(last, gridOf(last.stops)); }
    else if (n !== seen) { seen = n; spinAnim(last); }
    draw();
  }
  update(ctx0);
  return { update, destroy() { timers.forEach(clearTimeout); } };
}
