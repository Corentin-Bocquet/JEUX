import { h } from "../ui.js";
import { dieHTML, nameOf } from "../views/common.js";
import { typo } from "../games/lib/flash.js";
import { LETTERS } from "../games/lib/quiz_q.js";
import { CATS, catOf } from "../data/questions.js";
import { N, BOARD, curId, hasAll, square } from "../games/camembert.js";

const P = "g-camembert";
const PCOL = ["#FFFFFF", "#FF6FB5", "#5EE1FF", "#FFD23F", "#B388FF", "#7CFC9A"];

export const scoreOf = (s, id) => `🧀 ${s.parts[id].length}/${s.need}`;
export const scoreLabel = (sc, s, id) => (s.winner === id ? "🏆 Camembert complet" : `${s.parts[id].length} part${s.parts[id].length > 1 ? "s" : ""}, ${s.good[id]} bonnes réponses`);

// mini camembert : une part colorée par thème gagné
export function wheel(parts, size = 34, need = 6) {
  const stops = CATS.map((c, i) => {
    const on = parts.includes(c.id);
    const col = on ? c.color : "rgba(255,255,255,.10)";
    return `${col} ${i * 60}deg ${(i + 1) * 60}deg`;
  }).join(",");
  return h("span", { class: `${P}-wheel${parts.length >= need ? " full" : ""}`, style: { width: size + "px", height: size + "px", background: `conic-gradient(${stops})` } });
}

const sqXY = (i) => {
  const a = (i / N) * Math.PI * 2 - Math.PI / 2;
  return [50 + 41 * Math.cos(a), 50 + 41 * Math.sin(a)];
};

export function mount(root, ctx0) {
  let ctx = ctx0, dead = false, revealUntil = 0, revealTimer = null, lastKey = null, rollSeen = null;
  const el = h("div", { class: P });
  root.append(el);
  const tokens = h("div", { class: `${P}-tokens` });
  const banner = h("div", { class: `${P}-banner` });
  const stage = h("div", { class: `${P}-stage` });
  const panel = h("div", { class: `${P}-panel` });
  el.append(tokens, banner, stage, panel);

  // plateau construit une fois
  const board = h("div", { class: `${P}-board` });
  const sqEls = BOARD.map((sq) => {
    const c = catOf(sq.cat);
    const [x, y] = sqXY(sq.i);
    const e = h("button", { class: `${P}-sq${sq.big ? " big" : ""}`, style: `left:${x}%;top:${y}%;--c:${c.color}`, "aria-label": c.name, onclick: () => tapSquare(sq.i) },
      h("span", { class: `${P}-sqe` }, sq.big ? c.emoji : ""));
    board.append(e);
    return e;
  });
  const center = h("div", { class: `${P}-center` });
  const pawnLayer = h("div", { class: `${P}-pawns` });
  board.append(center, pawnLayer);
  const pawns = {};

  function tapSquare(i) {
    const s = ctx.state;
    if (s.phase !== "move" || curId(s) !== ctx.me || !s.opts.includes(i)) return;
    ctx.sfx.tap();
    ctx.act({ type: "move", to: i });
  }

  function update(c) {
    ctx = c;
    const s = ctx.state;
    // révélation d'une réponse : on garde la question affichée un instant
    const key = s.last ? `${s.last.pid}:${s.last.q.id}:${s.used.length}` : null;
    if (key && key !== lastKey && lastKey !== null) {
      revealUntil = Date.now() + 2000;
      clearTimeout(revealTimer);
      revealTimer = setTimeout(() => !dead && draw(), 2050);
      const mine = s.last.pid === ctx.me;
      if (s.last.ok) { ctx.sfx.ok(); if (s.last.gain) setTimeout(() => !dead && ctx.sfx.coin(), 350); }
      else { ctx.sfx.bad(); if (mine) ctx.buzz(40); }
      if (s.done) setTimeout(() => !dead && ctx.sfx.win(), 700);
    }
    lastKey = key || "";
    draw();
  }

  function draw() {
    const s = ctx.state;
    drawTokens(s);
    const showReveal = s.last && Date.now() < revealUntil;
    drawBanner(s, showReveal);
    if (s.phase === "q") stage.replaceChildren(questionCard(s, s.q, null));
    else if (showReveal) stage.replaceChildren(questionCard(s, s.last.q, s.last));
    else { drawBoard(s); if (stage.firstChild !== board) stage.replaceChildren(board); }
    drawPanel(s, showReveal);
  }

  function drawTokens(s) {
    tokens.replaceChildren(...s.ids.map((id, k) => h("div", { class: `${P}-tok${!s.done && curId(s) === id ? " cur" : ""}${s.winner === id ? " win" : ""}` },
      h("div", { class: `${P}-tokw`, style: `--pc:${PCOL[k % PCOL.length]}` }, wheel(s.parts[id], 36, s.need)),
      h("div", { class: `${P}-tokn` }, id === ctx.me ? "Toi" : nameOf(ctx, id)),
      h("div", { class: `${P}-tokp` }, `${s.parts[id].length}/${s.need}`))));
  }

  function drawBanner(s, showReveal) {
    const id = curId(s);
    const me = id === ctx.me;
    const who = me ? "Toi" : nameOf(ctx, id);
    let txt, cls = "";
    if (s.done) {
      txt = s.winner ? (s.winner === ctx.me ? "🏆 Tu as gagné la partie !" : `🏆 ${nameOf(ctx, s.winner)} gagne la partie !`) : "⏳ Nombre de tours atteint : fin de la partie";
      cls = "end";
    } else if (showReveal) {
      const l = s.last;
      const n = l.pid === ctx.me ? "Tu" : nameOf(ctx, l.pid);
      if (l.ok) txt = l.gain ? `🧀 ${n} ${l.pid === ctx.me ? "gagnes" : "gagne"} la part ${catOf(l.gain).name} !` : `✓ Bonne réponse : ${l.pid === ctx.me ? "tu rejoues" : n + " rejoue"} !`;
      else txt = l.c < 0 ? `⏱ Temps écoulé : la main passe` : `✗ Raté : la main passe`;
      cls = l.ok ? "ok" : "bad";
    } else if (s.phase === "pick") {
      txt = s.picker === ctx.me ? `🎯 Choisis le thème de la question finale de ${me ? "toi" : who}` : `🎯 ${nameOf(ctx, s.picker)} choisit le thème de la question finale de ${me ? "toi" : who}…`;
      cls = s.picker === ctx.me ? "me" : "";
    } else if (s.phase === "roll") { txt = me ? "🎲 À toi : lance le dé !" : `🎲 ${who} lance le dé…`; cls = me ? "me" : ""; }
    else if (s.phase === "move") { txt = me ? `Tu as fait ${s.die} : choisis ta case` : `${who} a fait ${s.die} et choisit sa case…`; cls = me ? "me" : ""; }
    else { txt = me ? (s.fin ? "🎯 Question finale : à toi de répondre !" : "À toi de répondre !") : `${who} réfléchit…`; cls = me ? "me" : ""; }
    banner.className = `${P}-banner ${cls}`;
    banner.textContent = txt;
  }

  function drawBoard(s) {
    const mine = curId(s) === ctx.me;
    sqEls.forEach((e, i) => {
      const on = s.phase === "move" && s.opts.includes(i);
      e.classList.toggle("opt", on);
      e.classList.toggle("mine", on && mine);
      const sq = square(i);
      const owned = sq.big && s.parts[ctx.me] && s.parts[ctx.me].includes(sq.cat);
      e.classList.toggle("owned", !!owned);
    });
    // pions : plusieurs sur une case = petit décalage
    const at = {};
    s.ids.forEach((id, k) => {
      const pos = s.pos[id];
      const n = (at[pos] = (at[pos] || 0) + 1) - 1;
      const [x, y] = sqXY(pos);
      const dx = (n % 3 - 1) * 3.2 * (n ? 1 : 0), dy = (n >= 3 ? 3.2 : 0) - (n ? 1.6 : 0);
      let p = pawns[id];
      if (!p) {
        p = h("span", { class: `${P}-pawn`, style: `--pc:${PCOL[k % PCOL.length]}` }, (nameOf(ctx, id) || "?").slice(0, 1).toUpperCase());
        pawns[id] = p;
        pawnLayer.append(p);
      }
      p.style.left = x + dx + "%";
      p.style.top = y + dy + "%";
      p.classList.toggle("cur", !s.done && curId(s) === id);
    });
    // centre : dé et camembert du joueur dont c'est le tour
    const id = curId(s);
    const rolled = s.phase === "move";
    const fresh = rolled && rollSeen !== s.rolls;
    if (rolled) rollSeen = s.rolls;
    center.replaceChildren(
      h("div", { class: `${P}-cw` }, wheel(s.parts[id], 74, s.need)),
      rolled ? h("div", { class: `${P}-die`, html: dieHTML(s.die, { rolling: fresh }) }) : h("div", { class: `${P}-cname` }, id === ctx.me ? "Ton tour" : nameOf(ctx, id)));
    if (fresh) ctx.sfx.dice();
  }

  function questionCard(s, q, last) {
    const c = catOf(q.cat);
    const id = last ? last.pid : curId(s);
    const me = id === ctx.me && !last && s.phase === "q";
    const fin = last ? last.fin : s.fin;
    const big = last ? last.big : s.qBig;
    const send = (i) => { if (!me) return; ctx.sfx.tap(); ctx.act({ type: "answer", c: i }); };
    const left = s._dl && !last ? Math.max(0, s._dl - Date.now()) : 0;
    return h("div", { class: `${P}-qcard${last ? " rev" : ""}`, style: `--c:${c.color}` },
      h("div", { class: `${P}-qhead` },
        h("span", { class: `${P}-qcat` }, `${c.emoji} ${c.name}`),
        fin ? h("span", { class: `${P}-qtag fin` }, "🎯 Question finale") : big ? h("span", { class: `${P}-qtag` }, "🧀 Part en jeu") : null),
      left ? h("div", { class: `${P}-timer` }, h("i", { style: { animationDuration: left + "ms" } })) : null,
      h("div", { class: `${P}-qtext` }, typo(q.q)),
      h("div", { class: `${P}-ans` }, q.c.map((t, i) => {
        let cls = `${P}-a a${i}`;
        if (last) { if (i === q.k) cls += " good"; else if (i === last.c) cls += " bad"; else cls += " off"; }
        return h("button", { class: cls, disabled: !me, style: { animationDelay: `${i * 60}ms` }, onclick: () => send(i) },
          h("span", { class: `${P}-l` }, last && i === q.k ? "✓" : last && i === last.c ? "✗" : LETTERS[i]), h("span", null, typo(t)));
      })),
      !me && !last ? h("div", { class: `${P}-wait` }, `${nameOf(ctx, id)} répond… Et toi, tu sais ?`) : null);
  }

  function drawPanel(s, showReveal) {
    const id = curId(s);
    const me = id === ctx.me;
    if (s.done || showReveal || s.phase === "q") { panel.replaceChildren(s.done ? null : lastLine(s)); return; }
    if (s.phase === "roll") {
      panel.replaceChildren(
        me ? h("button", { class: `btn green block ${P}-roll`, onclick: () => { ctx.sfx.tap(); ctx.act({ type: "roll" }); } }, "🎲 Lancer le dé") : null,
        lastLine(s));
      return;
    }
    if (s.phase === "move") {
      if (!me) { panel.replaceChildren(lastLine(s)); return; }
      panel.replaceChildren(h("div", { class: `${P}-moves` }, s.opts.map((to) => {
        const sq = square(to), c = catOf(sq.cat);
        const cw = (to - s.pos[id] + N) % N === s.die;
        const gain = sq.big && !s.parts[id].includes(sq.cat) && !hasAll(s, id);
        return h("button", { class: `${P}-mv${gain ? " gain" : ""}`, style: `--c:${c.color}`, onclick: () => tapSquare(to) },
          h("span", { class: `${P}-mvd` }, cw ? "↻" : "↺"),
          h("span", { class: `${P}-mvt` }, `${c.emoji} ${c.name}`),
          gain ? h("span", { class: `${P}-mvg` }, "Part !") : sq.big ? h("span", { class: `${P}-mvs` }, "grande case") : null);
      })));
      return;
    }
    if (s.phase === "pick") {
      if (s.picker !== ctx.me) { panel.replaceChildren(lastLine(s)); return; }
      panel.replaceChildren(h("div", { class: `${P}-picks` }, CATS.map((c) => h("button", { class: `${P}-pk`, style: `--c:${c.color}`, onclick: () => { ctx.sfx.tap(); ctx.act({ type: "pick", cat: c.id }); } }, h("b", null, c.emoji), c.name))));
    }
  }

  function lastLine(s) {
    const l = s.last;
    if (!l) return null;
    const n = l.pid === ctx.me ? "Toi" : nameOf(ctx, l.pid);
    return h("div", { class: `${P}-last ${l.ok ? "ok" : "bad"}` },
      h("span", null, `${n} : ${l.ok ? "✓" : "✗"} `),
      h("span", { class: "dim" }, typo(l.q.q), " "),
      h("b", null, typo(l.q.c[l.q.k])));
  }

  update(ctx0);
  return { update, destroy() { dead = true; clearTimeout(revealTimer); } };
}
