import { h } from "../ui.js";
import { nameOf } from "./common.js";
import {
  W, H, COLORS, COLOR_KEYS, SIZES, MAX_CHARS, SHOW_MS, CHOOSE_MS,
  encPt, decPts, strokeHead, wordOf, nTurns, phaseStart, phaseEnd, guessers,
} from "../games/dessine.js";
import { hintCount, masked, letterPos, lengths } from "../games/lib/dessine_txt.js";

export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (n) => `${n} pt${n > 1 ? "s" : ""}`;
const P = "g-dessine";
const SCALE = 2;
const COLOR_NAMES = ["Noir", "Rouge", "Orange", "Jaune", "Vert", "Bleu", "Violet", "Rose", "Marron", "Gris"];

// ------------------------------------------------ peintre : rend une liste de traits encodés,
// d'un coup ou progressivement (les autres voient le dessin se construire)
class Painter {
  constructor(cv) {
    this.cv = cv; this.g = cv.getContext("2d");
    this.done = []; this.target = []; this.raf = 0; this.last = 0;
    this.wipe();
  }
  wipe() {
    const g = this.g;
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    g.fillStyle = "#FFFFFF"; g.fillRect(0, 0, W, H);
    g.lineCap = "round"; g.lineJoin = "round";
    this.done = [];
  }
  set(target, animate) {
    const ok = this.done.length <= target.length && this.done.every((d, i) => target[i].startsWith(d));
    if (!ok) this.wipe();
    this.target = target;
    if (!animate) { this.step(1e9); return; }
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t)); }
  }
  backlog() {
    let n = 0;
    for (let i = 0; i < this.target.length; i++) n += Math.max(0, (this.target[i].length - Math.max(2, (this.done[i] || "").length)) / 3);
    return n;
  }
  frame(t) {
    this.raf = 0;
    const dt = Math.min(100, t - this.last); this.last = t;
    const b = this.backlog();
    if (!b) return;
    this.step(Math.max(1, Math.ceil((b * dt) / 420)));
    if (this.backlog()) this.raf = requestAnimationFrame((x) => this.frame(x));
  }
  step(n) {
    const g = this.g;
    for (let i = 0; i < this.target.length && n > 0; i++) {
      const tg = this.target[i];
      let d = this.done[i] || tg.slice(0, 2);
      if (d.length >= tg.length) { this.done[i] = d; continue; }
      const ci = COLOR_KEYS.indexOf(tg[0]);
      g.strokeStyle = g.fillStyle = COLORS[ci] || COLORS[0];
      const sz = SIZES[Number(tg[1])] || SIZES[1];
      g.lineWidth = sz;
      let prev = d.length > 2 ? decPts(d.slice(-3), 0) : null;
      while (d.length < tg.length && n > 0) {
        const chunk = tg.slice(d.length, d.length + 3);
        const [x, y] = decPts(chunk, 0);
        g.beginPath();
        if (prev) { g.moveTo(prev[0], prev[1]); g.lineTo(x, y); g.stroke(); }
        else { g.arc(x, y, sz / 2, 0, Math.PI * 2); g.fill(); }
        prev = [x, y]; d += chunk; n--;
      }
      this.done[i] = d;
    }
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }
}

export function mount(root, ctx0) {
  let ctx = ctx0, dead = false;
  const el = h("div", { class: P });
  root.append(el);

  // ---- en-tête
  const turnEl = h("span", { class: `${P}-turn` });
  const whoEl = h("span", { class: `${P}-who` });
  const clockEl = h("span", { class: `${P}-clock` });
  const barI = h("i");
  const head = h("div", { class: `${P}-head` }, h("div", { class: `${P}-hrow` }, turnEl, whoEl, clockEl), h("div", { class: `${P}-bar` }, barI));
  const wordEl = h("div", { class: `${P}-word` });

  // ---- papier
  const cv = h("canvas", { class: `${P}-cv`, width: W * SCALE, height: H * SCALE, "aria-label": "Zone de dessin" });
  const over = h("div", { class: `${P}-over` });
  const paper = h("div", { class: `${P}-paper` }, cv, over);
  const painter = new Painter(cv);

  // ---- outils du dessinateur
  let color = 0, size = 1, eraser = false, clearArm = 0;
  const swatches = COLORS.slice(0, 10).map((c, i) => h("button", {
    class: `${P}-sw`, style: `--c:${c}`, "aria-label": COLOR_NAMES[i],
    onclick: () => { color = i; eraser = false; ctx.sfx.tap(); paintTools(); },
  }));
  const eraserBtn = h("button", { class: `${P}-tool ${P}-eraser`, "aria-label": "Gomme", onclick: () => { eraser = !eraser; ctx.sfx.tap(); paintTools(); } }, h("span", { class: `${P}-ico` }, "🧽"), h("small", null, "Gomme"));
  const sizeBtns = SIZES.map((px, i) => h("button", { class: `${P}-tool ${P}-size`, "aria-label": "Épaisseur " + (i + 1), onclick: () => { size = i; ctx.sfx.tap(); paintTools(); } },
    h("span", { class: `${P}-dot`, style: { width: Math.max(5, px * 1.15) + "px", height: Math.max(5, px * 1.15) + "px" } })));
  const undoBtn = h("button", { class: `${P}-tool`, "aria-label": "Annuler le dernier trait", onclick: undo }, h("span", { class: `${P}-ico` }, "↩️"), h("small", null, "Annuler"));
  const clearBtn = h("button", { class: `${P}-tool ${P}-clear`, "aria-label": "Tout effacer", onclick: clearAll }, h("span", { class: `${P}-ico` }, "🗑️"), h("small", null, "Effacer"));
  const tools = h("div", { class: `${P}-tools` },
    h("div", { class: `${P}-colors` }, swatches, eraserBtn),
    h("div", { class: `${P}-sizes` }, sizeBtns, undoBtn, clearBtn));

  // ---- propositions
  const input = h("input", { class: `${P}-in`, type: "text", maxlength: 40, autocomplete: "off", autocapitalize: "off", spellcheck: "false", enterkeyhint: "send", placeholder: "Ta proposition…", "aria-label": "Ta proposition" });
  const sendBtn = h("button", { class: `btn green ${P}-send`, type: "submit", "aria-label": "Envoyer" }, "➤");
  const form = h("form", { class: `${P}-form`, onsubmit: (e) => { e.preventDefault(); sendGuess(); } }, input, sendBtn);
  const foundEl = h("div", { class: `${P}-found` });
  const feed = h("div", { class: `${P}-feed` });
  const guessBox = h("div", { class: `${P}-guess` }, form, foundEl, feed);
  const results = h("div", { class: `${P}-results` });

  el.append(head, wordEl, paper, tools, guessBox, results);

  // ------------------------------------------------ état local du dessinateur
  let local = [], touched = false, sentStrokes = 0, sentChars = 0, drawing = false, turnKey = "", inkWarned = false;
  const s0 = () => ctx.state;
  const myDraw = () => s0().ph === "draw" && s0().drawer === ctx.me && Date.now() >= phaseStart(s0());
  const ink = () => local.reduce((n, x) => n + x.length, 0);

  function flush() {
    if (!touched) return;
    const segs = [];
    if (sentStrokes > 0 && local[sentStrokes - 1] && local[sentStrokes - 1].length > sentChars) segs.push("+" + local[sentStrokes - 1].slice(sentChars));
    for (let i = sentStrokes; i < local.length; i++) segs.push(local[i]);
    if (!segs.length) return;
    sentStrokes = local.length;
    sentChars = local.length ? local[local.length - 1].length : 0;
    // découpe les très gros paquets
    let pack = "";
    for (const sg of segs) {
      if (pack && pack.length + sg.length > 5000) { ctx.act({ type: "draw", d: pack }); pack = ""; }
      if (sg.length > 5000) {
        const head2 = sg[0] === "+" ? "+" : sg.slice(0, 2);
        let body = sg.slice(head2.length), first = true;
        while (body.length) { const part = body.slice(0, 4998 - (4998 % 3)); body = body.slice(part.length); ctx.act({ type: "draw", d: (first ? head2 : "+") + part }); first = false; }
      } else pack = pack ? pack + "|" + sg : sg;
    }
    if (pack) ctx.act({ type: "draw", d: pack });
  }
  const flushTimer = setInterval(() => { if (!dead && myDraw()) flush(); }, 500);

  function toXY(e) {
    const r = cv.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  }
  function addPoint(x, y) {
    const cur = local[local.length - 1];
    const lp = decPts(cur.slice(-3), 0);
    if (Math.hypot(x - lp[0], y - lp[1]) < 2) return;
    if (ink() > MAX_CHARS - 300) { if (!inkWarned) { inkWarned = true; ctx.toast("Plus d'encre : annule ou efface des traits", "err"); } return; }
    local[local.length - 1] = cur + encPt(x, y);
  }
  cv.addEventListener("pointerdown", (e) => {
    if (!myDraw()) return;
    e.preventDefault();
    if (ink() > MAX_CHARS - 300) { ctx.toast("Plus d'encre : annule ou efface des traits", "err"); return; }
    if (!touched) { touched = true; local = s0().d.slice(); sentStrokes = local.length; sentChars = local.length ? local[local.length - 1].length : 0; }
    try { cv.setPointerCapture(e.pointerId); } catch {}
    drawing = true; clearArm = 0; paintTools();
    const [x, y] = toXY(e);
    local.push(strokeHead(eraser ? 10 : color, eraser ? Math.max(2, size) : size) + encPt(x, y));
    painter.set(local.slice(), false);
  });
  cv.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of evs.length ? evs : [e]) { const [x, y] = toXY(ev); addPoint(x, y); }
    painter.set(local.slice(), false);
  });
  const up = () => { drawing = false; };
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("lostpointercapture", up);

  function undo() {
    if (!myDraw()) return;
    if (!touched) { touched = true; local = s0().d.slice(); sentStrokes = local.length; sentChars = local.length ? local[local.length - 1].length : 0; }
    if (!local.length) return;
    flush();
    local.pop();
    sentStrokes = local.length;
    sentChars = local.length ? local[local.length - 1].length : 0;
    inkWarned = false;
    ctx.sfx.tap();
    painter.set(local.slice(), false);
    ctx.act({ type: "undo" });
  }
  function clearAll() {
    if (!myDraw()) return;
    if (Date.now() > clearArm) { clearArm = Date.now() + 2500; paintTools(); setTimeout(() => !dead && paintTools(), 2600); return; }
    clearArm = 0;
    touched = true; local = []; sentStrokes = 0; sentChars = 0; inkWarned = false;
    ctx.sfx.bad();
    painter.set([], false);
    ctx.act({ type: "clear" });
    paintTools();
  }
  function paintTools() {
    swatches.forEach((b, i) => b.classList.toggle("on", !eraser && color === i));
    eraserBtn.classList.toggle("on", eraser);
    sizeBtns.forEach((b, i) => { b.classList.toggle("on", size === i); b.firstChild.style.background = eraser ? "var(--dim2)" : COLORS[color]; });
    const armed = Date.now() < clearArm;
    clearBtn.classList.toggle("armed", armed);
    clearBtn.lastChild.textContent = armed ? "Sûr ?" : "Effacer";
  }

  function sendGuess() {
    const s = s0();
    const v = input.value.trim();
    if (!v || s.ph !== "draw" || s.drawer === ctx.me || ctx.me in s.found || !s.ids.includes(ctx.me)) return;
    input.value = "";
    ctx.act({ type: "guess", t: v });
  }

  // ------------------------------------------------ affichage
  const view = (s) => {
    const now = Date.now();
    if (s.ph === "end" || s.ph === "fin") return "final";
    if (now < phaseStart(s) && s.last) return "reveal";
    if (s.ph === "choose") return "choose";
    return now < phaseStart(s) ? "choose" : "draw";
  };
  let lastView = "", lastChat = "", lastTurn = -1, timeKey = "", maskKey = "";

  function draw() {
    const s = s0();
    const v = view(s);
    const me = ctx.me;
    const now = Date.now();
    const isDrawer = s.drawer === me && (v === "draw" || v === "choose");
    const tk = s.turn + ":" + s.ph;

    // nouveau tour de dessin : on repart d'une feuille propre
    if (tk !== turnKey) {
      if (s.ph === "draw" && turnKey && !turnKey.endsWith(":draw")) { local = []; touched = false; sentStrokes = 0; sentChars = 0; inkWarned = false; }
      if (s.ph === "draw" && s.drawer === me && !turnKey) { local = s.d.slice(); sentStrokes = local.length; sentChars = local.length ? local[local.length - 1].length : 0; }
      turnKey = tk;
    }

    // en-tête
    const total = nTurns(s);
    const shownTurn = v === "reveal" || v === "final" ? (s.last ? s.last.n + 1 : total) : Math.min(s.turn + 1, total);
    turnEl.textContent = `Dessin ${shownTurn}/${total}`;
    const drawerId = v === "reveal" || v === "final" ? (s.last ? s.last.dr : s.drawer) : s.drawer;
    whoEl.replaceChildren(h("span", { class: `${P}-pen` }, "✏️"), drawerId === me ? "Toi" : nameOf(ctx, drawerId));
    clock(s, v);

    // mot
    if (v === "draw") {
      const w = wordOf(s.w).w;
      if (isDrawer) wordEl.replaceChildren(h("span", { class: `${P}-lab` }, "Dessine :"), h("b", { class: `${P}-big` }, w));
      else if (me in s.found) wordEl.replaceChildren(h("span", { class: `${P}-lab ok` }, "✓ Trouvé :"), h("b", { class: `${P}-big ok` }, w));
      else wordEl.replaceChildren(maskEl(s, now));
      maskKey = "";
    } else if (v === "choose") {
      wordEl.replaceChildren(h("span", { class: `${P}-lab` }, s.drawer === me ? "À toi de dessiner !" : `${nameOf(ctx, s.drawer)} choisit un mot…`));
    } else {
      const w = s.last ? wordOf(s.last.w).w : "";
      wordEl.replaceChildren(h("span", { class: `${P}-lab` }, "C'était :"), h("b", { class: `${P}-big` }, w));
    }

    // papier
    if (isDrawer && v === "draw" && touched) painter.set(local.slice(), false);
    else painter.set(s.d.slice(), v === "draw");
    cv.classList.toggle("live", isDrawer && v === "draw");
    if (v !== lastView || (v === "choose" && s.turn !== lastTurn)) {
      over.replaceChildren();
      over.className = `${P}-over`;
      if (v === "choose") {
        over.classList.add("show");
        if (s.drawer === me) {
          over.append(h("div", { class: `${P}-pick` },
            h("div", { class: `${P}-pick-t` }, "Choisis ton mot"),
            s.ch.map((wi, i) => h("button", { class: `${P}-choice`, onclick: () => { ctx.sfx.ok(); ctx.act({ type: "choose", i }); } },
              h("b", null, wordOf(wi).w), h("small", null, wordOf(wi).c))),
            h("div", { class: `${P}-cd` }, h("i", { style: { animationDuration: Math.max(0, phaseEnd(s) - Date.now()) + "ms" } }))));
          ctx.sfx.card(); ctx.buzz(20);
        } else {
          over.append(h("div", { class: `${P}-wait` }, h("div", { class: `${P}-pencil` }, "✏️"), h("div", null, `${nameOf(ctx, s.drawer)} choisit un mot`), h("div", { class: `${P}-dots` }, h("i"), h("i"), h("i"))));
        }
      }
    }
    lastTurn = s.turn;

    // zones du bas
    tools.style.display = isDrawer && v === "draw" ? "" : "none";
    const canGuess = v === "draw" && !isDrawer && s.ids.includes(me);
    guessBox.style.display = canGuess || (v === "draw" && isDrawer) ? "" : "none";
    form.style.display = canGuess && !(me in s.found) ? "" : "none";
    if (canGuess && me in s.found) foundEl.replaceChildren(h("div", { class: `${P}-yay` }, "🎉 Bien joué ! ", h("b", null, `+${s.found[me]} pts`), h("span", { class: "dim" }, " On attend les autres…")));
    else if (isDrawer && v === "draw") foundEl.replaceChildren(h("div", { class: `${P}-hint` }, "Dessine avec ton doigt. Ni lettres ni chiffres !"));
    else foundEl.replaceChildren();
    renderFeed(s);
    renderResults(s, v);
    if (isDrawer) paintTools();

    // sons
    const ck = s.turn + ":" + s.chat.length + ":" + Object.keys(s.found).length;
    if (lastChat && ck !== lastChat && s.chat.length) {
      const m = s.chat[s.chat.length - 1];
      if (m[2] === 1) { if (m[0] === me) { ctx.sfx.ok(); ctx.buzz(30); } else ctx.sfx.coin(); }
      else if (m[2] === 2 && m[0] === me) ctx.sfx.tap();
    }
    if (v !== lastView && (v === "reveal" || v === "final") && lastView) { if (s.last && (s.last.f[me] || (s.last.dr === me && s.last.dp))) ctx.sfx.win(); else ctx.sfx.card(); }
    lastChat = ck;
    lastView = v;
  }

  function maskEl(s, now) {
    const w = wordOf(s.w).w;
    const frac = (now - phaseStart(s)) / s.dur;
    const n = hintCount(letterPos(w).length, frac, s.hints);
    maskKey = s.turn + ":" + n;
    return h("div", { class: `${P}-mask${letterPos(w).length > 11 ? " long" : ""}` },
      h("div", { class: `${P}-letters` }, masked(w, s.ho, n).map((x) => (x.gap ? h("span", { class: `${P}-gap` }, x.ch === " " ? "" : x.ch) : h("span", { class: `${P}-l${x.show ? " on" : ""}` }, x.show ? x.ch.toUpperCase() : "")))),
      h("small", { class: `${P}-len` }, `${letterPos(w).length} lettres`, w.includes(" ") || w.includes("-") ? ` (${lengths(w)})` : ""));
  }

  function clock(s, v) {
    const now = Date.now();
    let left = 0, tot = 1;
    if (v === "draw") { left = s.end - now; tot = s.dur; }
    else if (v === "choose") { left = phaseEnd(s) - now; tot = CHOOSE_MS; }
    else if (v === "reveal") { left = phaseStart(s) - now; tot = SHOW_MS; }
    else if (s.ph === "fin") { left = s.end - now; tot = SHOW_MS; }
    const sec = Math.max(0, Math.ceil(left / 1000));
    clockEl.textContent = v === "reveal" || v === "final" ? "" : `⏱ ${sec}`;
    clockEl.classList.toggle("hot", v === "draw" && sec <= 10);
    clockEl.style.visibility = v === "reveal" || v === "final" ? "hidden" : "";
    barI.style.width = Math.max(0, Math.min(100, (100 * left) / tot)) + "%";
    barI.className = v === "draw" ? (sec <= 10 ? "hot" : "") : "soft";
  }

  function renderFeed(s) {
    const me = ctx.me;
    const items = s.chat.filter((m) => m[2] !== 2 || m[0] === me).slice(-6).reverse();
    const key = s.turn + ":" + JSON.stringify(items);
    if (feed.dataset.k === key) return;
    feed.dataset.k = key;
    const left = guessers(s).filter((id) => !(id in s.found)).length;
    feed.replaceChildren(
      items.map((m) => {
        const who = m[0] === me ? "Toi" : nameOf(ctx, m[0]);
        if (m[2] === 1) return h("div", { class: `${P}-msg ok` }, "✓ ", h("b", null, who), m[0] === me ? " as trouvé !" : " a trouvé !");
        if (m[2] === 2) return h("div", { class: `${P}-msg close` }, "🔥 Presque ! ", h("b", null, `« ${m[1]} »`), " est tout proche");
        return h("div", { class: `${P}-msg` }, h("b", null, who), " ", m[1]);
      }),
      !items.length ? h("div", { class: `${P}-msg dim` }, s.drawer === me ? "Les propositions des autres s'affichent ici." : "Tape ce que tu crois voir, autant de fois que tu veux.") : null,
      s.ph === "draw" && Object.keys(s.found).length ? h("div", { class: `${P}-count` }, `${Object.keys(s.found).length} ${Object.keys(s.found).length > 1 ? "ont" : "a"} trouvé · ${left} cherche${left > 1 ? "nt" : ""} encore`) : null);
  }

  function renderResults(s, v) {
    if (v !== "reveal" && v !== "final") { results.style.display = "none"; results.dataset.k = ""; return; }
    results.style.display = "";
    const L = s.last;
    const key = v + ":" + (L ? L.n : "x") + ":" + s.ph;
    if (results.dataset.k === key) return;
    results.dataset.k = key;
    if (!L) { results.replaceChildren(); return; }
    const rows = s.ids.filter((id) => id !== L.dr).sort((a, b) => (L.f[b] || 0) - (L.f[a] || 0)).map((id) => h("div", { class: `${P}-res${L.f[id] ? " ok" : ""}${id === ctx.me ? " me" : ""}` },
      h("span", null, L.f[id] ? "✓" : "✗"), h("b", null, id === ctx.me ? "Toi" : nameOf(ctx, id)), h("span", { class: `${P}-pts` }, L.f[id] ? `+${L.f[id]}` : "0")));
    const dr = h("div", { class: `${P}-res drawer${L.dr === ctx.me ? " me" : ""}` }, h("span", null, "✏️"), h("b", null, L.dr === ctx.me ? "Toi" : nameOf(ctx, L.dr)), h("span", { class: `${P}-pts` }, `+${L.dp}`));
    const nf = Object.keys(L.f).length;
    const next = v === "final"
      ? h("div", { class: `${P}-next end` }, "🏁 Fin de la partie !")
      : h("div", { class: `${P}-next` }, h("span", null, "Au tour de ", h("b", null, s.drawer === ctx.me ? "toi" : nameOf(ctx, s.drawer)), " de dessiner"),
        h("div", { class: `${P}-cd` }, h("i", { style: { animationDuration: Math.max(0, phaseStart(s) - Date.now()) + "ms" } })));
    results.replaceChildren(
      h("div", { class: `${P}-sum` }, nf ? `${nf} joueur${nf > 1 ? "s ont" : " a"} trouvé` : "Personne n'a trouvé…"),
      dr, rows, next);
  }

  // horloge locale : chrono, indices, passage à la phase suivante quand le temps est écoulé
  const tick = setInterval(() => {
    if (dead) return;
    const s = s0();
    const v = view(s);
    if (v !== lastView) { draw(); return; }
    clock(s, v);
    if (v === "draw" && s.drawer !== ctx.me && !(ctx.me in s.found)) {
      const w = wordOf(s.w).w;
      const n = hintCount(letterPos(w).length, (Date.now() - phaseStart(s)) / s.dur, s.hints);
      if (s.turn + ":" + n !== maskKey) { wordEl.replaceChildren(maskEl(s, Date.now())); if (maskKey && n) ctx.sfx.tap(); }
    }
    const end = phaseEnd(s);
    const k = s.turn + ":" + s.ph;
    if (s.ph !== "end" && end && Date.now() > end + (ctx.isHost ? 400 : 5000) && timeKey !== k) {
      timeKey = k;
      if (myDraw()) flush();
      ctx.act({ type: "time" });
    }
  }, 250);

  draw();
  return {
    update(c) { ctx = c; draw(); },
    destroy() { dead = true; clearInterval(tick); clearInterval(flushTimer); painter.stop(); },
  };
}
