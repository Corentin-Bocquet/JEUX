import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { fmtJ, fmtNet } from "../games/lib/roulette_jetons.js";
import { WHEEL_EU, WHEEL_US, DZ, SPIN_MS, OUTSIDE, numLabel, colorOf, betInfo, keyOf } from "../games/roulette.js";

// pendant que la bille tourne, le bandeau garde le tapis d'avant (pas de révélation anticipée)
export const scoreOf = (s, id) => fmtJ(s.bank[id] - (s.phase === "spin" && !s.done ? s.net[id] : 0));
export const scoreLabel = (sc) => `${fmtJ(sc)} jetons`;

// ------------------------------------------------ roue en SVG
const SVGNS = "http://www.w3.org/2000/svg";
function wheelSVG(us, size, cls = "") {
  const order = us ? WHEEL_US : WHEEL_EU;
  const N = order.length, step = 360 / N, C = 150;
  const pt = (r, a) => { const t = ((a - 90) * Math.PI) / 180; return [C + r * Math.cos(t), C + r * Math.sin(t)]; };
  let pockets = "";
  order.forEach((n, i) => {
    const a0 = i * step - step / 2, a1 = i * step + step / 2;
    const [x0, y0] = pt(136, a0), [x1, y1] = pt(136, a1), [x2, y2] = pt(98, a1), [x3, y3] = pt(98, a0);
    const col = colorOf(n) === "rouge" ? "#C81E1E" : colorOf(n) === "noir" ? "#15151C" : "#0E9F4E";
    pockets += `<path d="M${x0.toFixed(2)} ${y0.toFixed(2)}A136 136 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}A98 98 0 0 0 ${x3.toFixed(2)} ${y3.toFixed(2)}Z" fill="${col}" stroke="#D4AF37" stroke-width=".8"/>`;
    pockets += `<text x="${C}" y="${C - 121}" transform="rotate(${i * step} ${C} ${C})" text-anchor="middle" dominant-baseline="middle" font-size="${N > 37 ? 10 : 11}" font-weight="800" fill="#fff" font-family="Nunito,system-ui,sans-serif">${numLabel(n)}</text>`;
  });
  let frets = "";
  for (let i = 0; i < 8; i++) { const [x, y] = pt(70, i * 45 + 22.5); frets += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="#E9C46A"/>`; }
  const svg = `<svg class="g-roulette-wheel ${cls}" viewBox="0 0 300 300" width="${size}" height="${size}" aria-hidden="true">
    <defs><radialGradient id="g-roulette-cone" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="#9A5B2E"/><stop offset=".7" stop-color="#5A2E12"/><stop offset="1" stop-color="#3B1D0B"/></radialGradient>
    <radialGradient id="g-roulette-rim" cx="50%" cy="40%" r="60%"><stop offset=".8" stop-color="#7A4320"/><stop offset="1" stop-color="#3A1A08"/></radialGradient></defs>
    <circle cx="${C}" cy="${C}" r="149" fill="url(#g-roulette-rim)"/>
    <circle cx="${C}" cy="${C}" r="140" fill="#2A1508" stroke="#D4AF37" stroke-width="2"/>
    <g class="g-roulette-rot">${pockets}
      <circle cx="${C}" cy="${C}" r="98" fill="url(#g-roulette-cone)" stroke="#D4AF37" stroke-width="2"/>
      <circle cx="${C}" cy="${C}" r="74" fill="none" stroke="rgba(233,196,106,.35)" stroke-width="1.5"/>${frets}
      <path d="M${C} ${C - 40}L${C + 9} ${C}L${C} ${C + 40}L${C - 9} ${C}Z M${C - 40} ${C}L${C} ${C - 9}L${C + 40} ${C}L${C} ${C + 9}Z" fill="#E9C46A" stroke="#8D6B14" stroke-width="1"/>
      <circle cx="${C}" cy="${C}" r="11" fill="#F6E7B0" stroke="#8D6B14" stroke-width="2"/></g>
    <circle class="g-roulette-ball" cx="${C}" cy="${C - 142}" r="6.5" fill="#fff" stroke="#bbb" stroke-width="1"/>
  </svg>`;
  const t = document.createElement("template");
  t.innerHTML = svg.trim();
  return t.content.firstChild;
}

// position de la bille et de la roue à l'instant t (0 à 1) pour un résultat donné
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
function frame(t, idx, N, w0) {
  const step = 360 / N;
  const W = (k) => w0 + 900 * easeOut(Math.min(1, k));
  const settle = 0.82;
  let ball, r;
  if (t < settle) {
    const P = W(settle) + idx * step;
    ball = P + 1800 * (1 - easeOut(t / settle));
    const d = Math.max(0, (t - 0.5) / (settle - 0.5));
    r = 142 - 24 * easeOut(d) + (d > 0 && d < 1 ? Math.abs(Math.sin(d * Math.PI * 3)) * 6 * (1 - d) : 0);
  } else { ball = W(t) + idx * step; r = 118; }
  return { wheel: W(t), ball, r };
}

// ------------------------------------------------ géométrie du tapis (x en %, y en px)
const X0 = 27, CW = (100 - X0) / 3, ZH = 36, RH = 30, NR = 12;
const colX = (c) => X0 + CW * c + CW / 2;
const rowY = (r) => ZH + RH * r + RH / 2;
const TABLE_H = ZH + RH * NR + 32;

// pastilles des mises à plusieurs numéros, selon le type choisi
function spots(type, us) {
  const out = [];
  const add = (nums, x, y) => out.push({ key: keyOf(nums), x, y });
  if (type === "cheval") {
    for (let n = 1; n <= 36; n++) {
      const r = Math.floor((n - 1) / 3), c = (n - 1) % 3;
      if (c < 2) add([n, n + 1], X0 + CW * (c + 1), rowY(r));
      if (r < 11) add([n, n + 3], colX(c), ZH + RH * (r + 1));
    }
    if (us) { add([0, 1], colX(0), ZH); add([0, 2], X0 + CW * 1.25, ZH); add([DZ, 2], X0 + CW * 1.75, ZH); add([DZ, 3], colX(2), ZH); add([0, DZ], X0 + CW * 1.5, ZH / 2); }
    else { add([0, 1], colX(0), ZH); add([0, 2], colX(1), ZH); add([0, 3], colX(2), ZH); }
  } else if (type === "carre") {
    for (let n = 1; n <= 32; n++) if (n % 3 !== 0) { const r = Math.floor((n - 1) / 3), c = (n - 1) % 3; add([n, n + 1, n + 3, n + 4], X0 + CW * (c + 1), ZH + RH * (r + 1)); }
    add(us ? [0, DZ, 1, 2, 3] : [0, 1, 2, 3], X0, ZH);
  } else if (type === "transv") {
    for (let r = 0; r < 12; r++) add([3 * r + 1, 3 * r + 2, 3 * r + 3], X0, rowY(r));
    if (us) { add([0, 1, 2], X0 + CW, ZH); add([0, DZ, 2], colX(1), ZH); add([DZ, 2, 3], X0 + CW * 2, ZH); }
    else { add([0, 1, 2], X0 + CW, ZH); add([0, 2, 3], X0 + CW * 2, ZH); }
  } else if (type === "sixain") {
    for (let r = 0; r < 11; r++) add([3 * r + 1, 3 * r + 2, 3 * r + 3, 3 * r + 4, 3 * r + 5, 3 * r + 6], X0, ZH + RH * (r + 1));
  }
  return out;
}
// emplacement d'un jeton sur le tapis pour une clé de mise
function spotOf(key, us) {
  const o = OUTSIDE[key];
  if (o) {
    const k = key;
    if (k[0] === "c") return { x: colX(Number(k[1]) - 1), y: ZH + RH * NR + 16 };
    if (k[0] === "d") return { x: (14 + X0) / 2, y: ZH + RH * 4 * (Number(k[1]) - 1) + RH * 2 };
    const i = ["manque", "pair", "rouge", "noir", "impair", "passe"].indexOf(k);
    return { x: 7, y: ZH + RH * 2 * i + RH };
  }
  const n = key.split("-").map(Number);
  if (n.length === 1) {
    if (n[0] === 0) return { x: us ? X0 + CW * 0.75 : colX(1), y: ZH / 2 };
    if (n[0] === DZ) return { x: X0 + CW * 2.25, y: ZH / 2 };
    return { x: colX((n[0] - 1) % 3), y: rowY(Math.floor((n[0] - 1) / 3)) };
  }
  for (const t of ["cheval", "carre", "transv", "sixain"]) { const s = spots(t, us).find((p) => p.key === key); if (s) return s; }
  return { x: 50, y: 10 };
}

const TYPES = [["plein", "Plein", "1 n°"], ["cheval", "Cheval", "2 n°"], ["transv", "Transv.", "3 n°"], ["carre", "Carré", "4 n°"], ["sixain", "Sixain", "6 n°"]];
const CHIP_COLORS = ["#F4F4F5", "#DC2626", "#16A34A", "#1F2937", "#7C3AED"];
const chipSets = (start) => (start <= 500 ? [5, 10, 25, 50, 100] : start <= 1000 ? [5, 10, 25, 100, 250] : [25, 100, 250, 500, 1000]);
const short = (n) => (n >= 10000 ? Math.round(n / 1000) + "k" : n >= 1000 ? (n / 1000).toFixed(1).replace(".0", "").replace(".", ",") + "k" : String(n));

export function mount(root, ctx0) {
  const el = h("div", { class: "g-roulette" });
  root.append(el);
  let ctx = ctx0;
  let stage = [], lastBets = [], type = "plein", chipIdx = 1, sentRound = 0;
  let animRound = 0, revealed = 0, raf = 0, sound = 0;
  let wheelEl = null, wheelKey = "";

  const s0 = () => ctx.state;
  const chips = () => chipSets(s0().start);
  const stagedTotal = () => stage.reduce((a, b) => a + b[1], 0);
  const mineReady = () => s0().ready.includes(ctx.me);

  function place(key) {
    const s = s0();
    if (s.phase !== "bet" || mineReady() || s.bank[ctx.me] <= 0) return;
    const amt = chips()[chipIdx];
    const left = s.bank[ctx.me] - stagedTotal();
    if (left <= 0) { ctx.toast("Plus de jetons disponibles", "err"); ctx.sfx.bad(); return; }
    stage.push([key, Math.min(amt, left)]);
    ctx.sfx.coin();
    draw();
  }
  function send() {
    const s = s0();
    if (s.phase !== "bet" || mineReady() || sentRound === s.roundNo) return;
    sentRound = s.roundNo;
    const merged = {};
    for (const [k, a] of stage) merged[k] = (merged[k] || 0) + a;
    ctx.sfx.tap();
    ctx.act({ type: "bets", bets: Object.entries(merged) }).then((ok) => { if (!ok) { sentRound = 0; draw(); } });
    draw();
  }

  // ---------------- en-tête : tour, tapis, derniers numéros
  function head() {
    const s = s0();
    const mini = wheelSVG(s.us, 52, "mini");
    return h("div", { class: "g-roulette-head" },
      h("div", { class: "g-roulette-mini" }, mini),
      h("div", { class: "g-roulette-hinfo" },
        h("div", { class: "g-roulette-round" }, `Tour ${s.roundNo} / ${s.rounds}`, s.us ? h("span", { class: "g-roulette-tag" }, "0 et 00") : null),
        h("div", { class: "g-roulette-hist" }, s.hist.length ? s.hist.slice(-8).reverse().map((n, i) => h("span", { class: "g-roulette-pill " + colorOf(n) + (i === 0 && s.phase === "spin" && revealed !== s.roundNo ? " hide" : "") }, numLabel(n))) : h("span", { class: "dim small" }, "Pas encore de numéro"))),
      h("div", { class: "g-roulette-bank" }, h("small", null, "Ton tapis"), h("b", null, "🪙 ", fmtJ(s.bank[ctx.me] - (s.phase === "bet" && !mineReady() ? stagedTotal() : 0) - (s.phase === "spin" && revealed !== s.roundNo ? s.net[ctx.me] : 0)))));
  }

  // ---------------- le tapis de mise
  function table(locked) {
    const s = s0();
    const us = s.us;
    const t = h("div", { class: "g-roulette-table" + (locked ? " locked" : ""), style: { height: TABLE_H + "px" } });
    const cell = (cls, style, label, key, aria) => h("button", { class: "g-roulette-cell " + cls, style, "aria-label": aria || label,
      onclick: key ? () => (type === "plein" || !/^\d/.test(key) ? place(key) : hint()) : null }, h("span", null, label));
    const box = (x0, x1, y0, y1) => ({ left: x0 + "%", width: x1 - x0 + "%", top: y0 + "px", height: y1 - y0 + "px" });
    // zéros
    if (us) {
      t.append(cell("vert", box(X0, X0 + CW * 1.5, 0, ZH), "0", "0", "Plein 0"));
      t.append(cell("vert", box(X0 + CW * 1.5, 100, 0, ZH), "00", String(DZ), "Plein 00"));
    } else t.append(cell("vert", box(X0, 100, 0, ZH), "0", "0", "Plein 0"));
    for (let n = 1; n <= 36; n++) {
      const r = Math.floor((n - 1) / 3), c = (n - 1) % 3;
      t.append(cell("num " + colorOf(n), box(X0 + CW * c, X0 + CW * (c + 1), ZH + RH * r, ZH + RH * (r + 1)), String(n), String(n), "Plein " + n));
    }
    // douzaines et chances simples
    ["d1", "d2", "d3"].forEach((k, i) => t.append(cell("out dz", box(14, X0, ZH + RH * 4 * i, ZH + RH * 4 * (i + 1)), ["1-12", "13-24", "25-36"][i], k, OUTSIDE[k].label)));
    const simples = [["manque", "1-18"], ["pair", "Pair"], ["rouge", "♦"], ["noir", "♦"], ["impair", "Imp."], ["passe", "19-36"]];
    simples.forEach(([k, lab], i) => t.append(cell("out simple " + k, box(0, 14, ZH + RH * 2 * i, ZH + RH * 2 * (i + 1)), lab, k, OUTSIDE[k].label)));
    ["c1", "c2", "c3"].forEach((k, i) => t.append(cell("out col", box(X0 + CW * i, X0 + CW * (i + 1), ZH + RH * NR, TABLE_H), "2 à 1", k, OUTSIDE[k].label)));
    t.append(h("div", { class: "g-roulette-corner", style: box(0, X0, 0, ZH) }, s.us ? "🇺🇸" : "🇪🇺"));
    // numéro sorti
    if (s.phase === "spin" && revealed === s.roundNo) {
      const p = spotOf(String(s.spin.n), us);
      t.append(h("div", { class: "g-roulette-hit", style: { left: p.x + "%", top: p.y + "px" } }));
    }
    // pastilles du type de mise choisi
    if (!locked && type !== "plein") for (const sp of spots(type, us)) {
      t.append(h("button", { class: "g-roulette-spot", style: { left: sp.x + "%", top: sp.y + "px" }, "aria-label": betInfo(sp.key, us).label, onclick: () => place(sp.key) }));
    }
    // jetons posés
    const mine = s.phase === "bet" && !mineReady() ? stage : s.bets[ctx.me];
    const sum = {};
    for (const [k, a] of mine) sum[k] = (sum[k] || 0) + a;
    const win = s.phase === "spin" && revealed === s.roundNo ? s.spin.n : null;
    for (const [k, a] of Object.entries(sum)) {
      const p = spotOf(k, us);
      const ci = Math.max(0, chips().filter((v) => v <= a).length - 1);
      const won = win != null && betInfo(k, us).n.includes(win);
      t.append(h("div", { class: "g-roulette-chip on" + (won ? " won" : win != null ? " lost" : ""), style: { left: p.x + "%", top: p.y + "px", "--cc": CHIP_COLORS[ci] } }, short(a)));
    }
    return t;
  }
  function hint() { ctx.toast(`Touche une pastille blanche pour miser ${type === "cheval" ? "à cheval" : type === "carre" ? "en carré" : type === "transv" ? "en transversale" : "en sixain"}`); }

  // ---------------- commandes de mise
  function controls() {
    const s = s0();
    if (s.bank[ctx.me] <= 0 && !s.bets[ctx.me].length) return h("div", { class: "turnmsg" }, "Plus de jetons : tu regardes la fin de la partie.");
    if (mineReady() || sentRound === s.roundNo) {
      const tot = s.bets[ctx.me].reduce((a, b) => a + b[1], 0);
      return h("div", { class: "g-roulette-ctrl" },
        h("div", { class: "turnmsg me" }, tot ? `Mises posées : ${fmtJ(tot)} jetons. Les jeux sont faits pour toi !` : "Tu passes ce tour."),
        others());
    }
    const total = stagedTotal();
    return h("div", { class: "g-roulette-ctrl" },
      h("div", { class: "g-roulette-chips" }, chips().map((v, i) => h("button", { class: "g-roulette-chip pick" + (i === chipIdx ? " sel" : ""), style: { "--cc": CHIP_COLORS[i] }, "aria-label": `Jeton de ${v}`, disabled: v > s.bank[ctx.me] && i > 0,
        onclick: () => { chipIdx = i; ctx.sfx.tap(); draw(); } }, short(v)))),
      h("div", { class: "seg g-roulette-types" }, TYPES.map(([id, lab, sub]) => h("button", { class: type === id ? "on" : "", onclick: () => { type = id; ctx.sfx.tap(); draw(); } }, h("b", null, lab), h("small", null, sub)))),
      h("div", { class: "g-roulette-acts" },
        h("button", { class: "btn ghost small", disabled: !stage.length, onclick: () => { stage.pop(); ctx.sfx.tap(); draw(); } }, "↩ Annuler"),
        h("button", { class: "btn ghost small", disabled: !stage.length, onclick: () => { stage = []; ctx.sfx.tap(); draw(); } }, "🗑 Effacer"),
        h("button", { class: "btn ghost small", disabled: !lastBets.length || lastBets.reduce((a, b) => a + b[1], 0) > s.bank[ctx.me], onclick: () => { stage = lastBets.map((x) => x.slice()); ctx.sfx.coin(); draw(); } }, "🔁 Rejouer")),
      h("button", { class: "btn block " + (total ? "gold" : "ghost"), onclick: send }, total ? `Valider mes mises · ${fmtJ(total)}` : "Je ne mise pas ce tour"),
      others());
  }
  function others() {
    const s = s0();
    const ids = s.ids.filter((id) => id !== ctx.me);
    if (!ids.length) return null;
    return h("div", { class: "g-roulette-others" }, ids.map((id) => {
      const st = s.bank[id] <= 0 && !s.bets[id].length ? "out" : s.ready.includes(id) ? "ok" : "wait";
      return h("span", { class: "g-roulette-pl " + st }, nameOf(ctx, id), " ", st === "ok" ? "✅" : st === "out" ? "💸" : "💭");
    }));
  }

  // ---------------- la roue qui tourne
  function spinZone() {
    const s = s0();
    const key = s.roundNo + ":" + s.us;
    if (wheelKey !== key || !wheelEl) {
      wheelKey = key;
      wheelEl = h("div", { class: "g-roulette-big" }, wheelSVG(s.us, 300, "big"), h("div", { class: "g-roulette-say" }, "Rien ne va plus !"));
      startAnim();
    }
    const done = revealed === s.roundNo;
    const n = s.spin.n;
    const parts = [wheelEl];
    if (done) {
      const net = s.net[ctx.me];
      const bet = s.bets[ctx.me].length;
      parts.push(h("div", { class: "g-roulette-res" },
        h("div", { class: "g-roulette-ball-big " + colorOf(n) }, numLabel(n)),
        h("div", null,
          h("div", { class: "g-roulette-rtitle" }, n === 0 || n === DZ ? "Zéro !" : `${n} ${colorOf(n)}, ${n % 2 ? "impair" : "pair"}, ${n <= 18 ? "manque" : "passe"}`),
          h("div", { class: "g-roulette-net " + (net > 0 ? "up" : net < 0 ? "down" : "") }, !bet ? "Tu n'avais rien misé." : net > 0 ? `Gagné ! ${fmtNet(net)} jetons` : net < 0 ? `Perdu : ${fmtNet(net)} jetons` : "Ni gagné ni perdu."))));
      parts.push(h("div", { class: "g-roulette-board" }, s.ids.slice().sort((a, b) => s.bank[b] - s.bank[a]).map((id) => h("div", { class: "g-roulette-brow" + (id === ctx.me ? " me" : "") },
        h("span", { class: "nm" }, nameOf(ctx, id)),
        h("span", { class: "g-roulette-bnet " + (s.net[id] > 0 ? "up" : s.net[id] < 0 ? "down" : "") }, s.bets[id].length ? fmtNet(s.net[id]) : "·"),
        h("b", null, "🪙 ", fmtJ(s.bank[id]))))));
      const me = s.ready.includes(ctx.me) || !(s.bank[ctx.me] > 0 || s.bets[ctx.me].length);
      parts.push(s.done ? h("div", { class: "turnmsg me" }, "Partie terminée !") : me ? h("div", { class: "small dim center" }, "On attend les autres…")
        : h("button", { class: "btn green block", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "next" }); } }, s.roundNo >= s.rounds ? "Voir le classement" : "Tour suivant"));
    } else parts.push(h("div", { class: "g-roulette-wait small dim center" }, "La bille tourne…"));
    return parts;
  }
  function startAnim() {
    const s = s0();
    const round = s.roundNo;
    cancelAnimationFrame(raf);
    const order = s.us ? WHEEL_US : WHEEL_EU;
    const idx = order.indexOf(s.spin.n);
    const late = s.spin.at && Date.now() - s.spin.at > SPIN_MS + 4000;
    const dur = SPIN_MS - 1000;
    const t0 = performance.now();
    const w0 = (round * 97) % 360;
    animRound = round;
    const svg = wheelEl.querySelector("svg");
    const rot = svg.querySelector(".g-roulette-rot"), ball = svg.querySelector(".g-roulette-ball");
    const paint = (t) => {
      const f = frame(t, idx, order.length, w0);
      rot.setAttribute("transform", `rotate(${f.wheel.toFixed(2)} 150 150)`);
      const a = ((f.ball - 90) * Math.PI) / 180;
      ball.setAttribute("cx", (150 + f.r * Math.cos(a)).toFixed(2));
      ball.setAttribute("cy", (150 + f.r * Math.sin(a)).toFixed(2));
    };
    if (late) { paint(1); revealed = round; return; }
    ctx.sfx.roll(); sound = 0;
    const loop = (now) => {
      if (animRound !== round) return;
      const t = Math.min(1, (now - t0) / dur);
      paint(t);
      if (t > 0.5 && sound < Math.floor(t * 14)) { sound = Math.floor(t * 14); ctx.sfx.card(); }
      if (t < 1) raf = requestAnimationFrame(loop);
      else {
        revealed = round;
        const net = s0().net[ctx.me];
        if (s0().bets[ctx.me].length) (net > 0 ? ctx.sfx.win() : ctx.sfx.lose()); else ctx.sfx.ok();
        if (net > 0) ctx.buzz(40);
        draw();
      }
    };
    raf = requestAnimationFrame(loop);
  }

  function draw() {
    const s = s0();
    const kids = [head()];
    if (s.phase === "spin" && s.spin) {
      kids.push(...spinZone());
      if (revealed === s.roundNo) kids.push(table(true));
    } else {
      wheelKey = ""; wheelEl = null;
      const locked = mineReady() || sentRound === s.roundNo || s.bank[ctx.me] <= 0;
      kids.push(h("div", { class: "g-roulette-call" }, locked ? "Faites vos jeux…" : "Faites vos jeux ! Choisis un jeton puis touche le tapis."));
      kids.push(table(locked));
      kids.push(controls());
    }
    el.replaceChildren(...kids);
  }

  let phaseKey = "";
  function update(c) {
    ctx = c;
    const s = s0();
    const k = s.roundNo + s.phase;
    if (k !== phaseKey) {
      if (s.phase === "bet") {
        if (phaseKey) ctx.sfx.card();
        stage = [];
      } else if (s.bets[ctx.me].length) lastBets = s.bets[ctx.me].map((x) => x.slice());
      phaseKey = k;
    }
    draw();
  }

  // mises préparées mais pas validées : envoyées juste avant la fin du temps
  const iv = setInterval(() => {
    const s = s0();
    if (!s || s.result || s.phase !== "bet" || !stage.length || mineReady() || sentRound === s.roundNo) return;
    if (s._dl && Date.now() > s._dl - 1500) send();
  }, 400);

  update(ctx0);
  return { update, destroy() { cancelAnimationFrame(raf); animRound = -1; clearInterval(iv); } };
}
