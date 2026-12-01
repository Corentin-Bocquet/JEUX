import { h } from "../ui.js";
import { W, H, HID, CELLS, newWell, move, rotate, hardDrop, update as stepWell, ghostY, addGarbage, incoming, cellsOf, LINES_PER_LEVEL } from "../games/blocs.js";
import { arcadeKit, holdButton } from "../games/lib/blocs_arcade_view.js";

const fmt = (n) => n.toLocaleString("fr-FR");
export const scoreOf = (s, id) => fmt(s.p[id].sc);
export const scoreLabel = (score) => fmt(score) + " pts";

const COLORS = [null, "#22D3EE", "#FACC15", "#A855F7", "#22C55E", "#EF4444", "#3B82F6", "#F97316", "#6B7280"];
const NAMES = ["", "Simple", "Double !", "Triple !", "Quadruple !"];

// petit bloc en relief, dessiné une fois par couleur et par taille
const sprites = new Map();
function sprite(col, c, ghost = false) {
  const k = col + ":" + c + ":" + ghost;
  if (sprites.has(k)) return sprites.get(k);
  const cv = document.createElement("canvas");
  const d = Math.min(2, devicePixelRatio || 1);
  cv.width = cv.height = Math.ceil(c * d);
  const g = cv.getContext("2d");
  g.scale(d, d);
  const r = c * 0.2, m = 1;
  const rr = (x, y, w, hh, rad) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hh, rad) : g.rect(x, y, w, hh); };
  if (ghost) {
    rr(m + 1, m + 1, c - 2 * m - 2, c - 2 * m - 2, r);
    g.fillStyle = col + "2E"; g.fill();
    g.lineWidth = 2; g.strokeStyle = col + "AA"; g.stroke();
  } else {
    rr(m, m, c - 2 * m, c - 2 * m, r);
    const gr = g.createLinearGradient(0, 0, c, c);
    gr.addColorStop(0, shade(col, 0.35)); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col, -0.3));
    g.fillStyle = gr; g.fill();
    // reflet en haut
    rr(c * 0.2, c * 0.14, c * 0.6, c * 0.18, c * 0.09);
    g.fillStyle = "rgba(255,255,255,.38)"; g.fill();
    rr(m + 0.5, m + 0.5, c - 2 * m - 1, c - 2 * m - 1, r);
    g.lineWidth = 1; g.strokeStyle = "rgba(0,0,0,.25)"; g.stroke();
  }
  sprites.set(k, cv);
  return cv;
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("");
}

export function mount(root, ctx0) {
  const P = "g-blocs";
  const kit = arcadeKit(ctx0, P, { unit: (n) => fmt(n) + " pts" });
  const el = h("div", { class: P });
  const scoreEl = h("b", null, "0");
  const hud = h("div", { class: P + "-hud" }, kit.clock, h("div", { class: P + "-score" }, h("small", null, "Score"), scoreEl), kit.place);
  const canvas = h("canvas", { class: P + "-canvas", "aria-label": "Puits de jeu : touche pour tourner, glisse pour déplacer" });
  const pop = h("div", { class: P + "-pop" });
  const wrap = h("div", { class: P + "-well" }, canvas, pop, kit.count, kit.over);
  const nextCv = h("canvas", { class: P + "-next" });
  const linesEl = h("b"), levelEl = h("b"), livesEl = h("div", { class: P + "-lives" }), warnEl = h("div", { class: P + "-warn" });
  const side = h("div", { class: P + "-side" },
    h("div", { class: P + "-box" }, h("small", null, "Suivante"), nextCv),
    h("div", { class: P + "-box" }, h("small", null, "Lignes"), linesEl),
    h("div", { class: P + "-box" }, h("small", null, "Niveau"), levelEl),
    livesEl, warnEl);
  const main = h("div", { class: P + "-main" }, wrap, side);

  // ---------------- commandes
  let g = null;
  const can = () => g && !g.over && kit.phase() === "play" && !kit.ended;
  const doMove = (dx) => { if (can() && move(g, dx)) draw(); };
  const doRot = (dir) => { if (can() && rotate(g, dir)) { ctx().sfx.tap(); draw(); } };
  const doDrop = () => { if (can()) { hardDrop(g); afterEvents(); } };
  const pad = h("div", { class: P + "-pad" },
    holdButton({ class: P + "-btn", "aria-label": "Gauche" }, "◀", () => doMove(-1)),
    holdButton({ class: P + "-btn", "aria-label": "Droite" }, "▶", () => doMove(1)),
    holdButton({ class: P + "-btn rot", "aria-label": "Tourner" }, "⟳", () => doRot(1), { repeat: false }),
    holdButton({ class: P + "-btn", "aria-label": "Descendre" }, "▼", () => { if (can()) g.soft = true; }, { repeat: false, onUp: () => { if (g) g.soft = false; } }),
    holdButton({ class: P + "-btn drop", "aria-label": "Lâcher" }, "⤓", doDrop, { repeat: false }));
  el.append(hud, main, pad);
  root.append(el);

  // gestes sur le puits : toucher = tourner, glisser = déplacer, glisser vers le bas = descendre, coup sec = lâcher
  let touch = null;
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    touch = { x0: e.clientX, y0: e.clientY, ax: e.clientX, ay: e.clientY, t: performance.now(), mode: null };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!touch) return;
    const dx = e.clientX - touch.x0, dy = e.clientY - touch.y0, step = cell * 0.85;
    if (!touch.mode && Math.max(Math.abs(dx), Math.abs(dy)) > 12) touch.mode = Math.abs(dx) > Math.abs(dy) ? "h" : dy > 0 ? "v" : "u";
    if (touch.mode === "h") {
      while (e.clientX - touch.ax >= step) { doMove(1); touch.ax += step; }
      while (e.clientX - touch.ax <= -step) { doMove(-1); touch.ax -= step; }
    } else if (touch.mode === "v" && can()) g.soft = dy > cell * 0.6;
  });
  const up = (e) => {
    if (!touch) return;
    const dt = performance.now() - touch.t, dy = e.clientY - touch.y0, dx = e.clientX - touch.x0;
    if (g) g.soft = false;
    if (!touch.mode && dt < 400) doRot(1);
    else if (touch.mode === "u" && -dy > 30) doRot(1);
    else if (touch.mode === "v" && dy > 50 && dt < 260 && Math.abs(dx) < 40) doDrop();
    touch = null;
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", () => { touch = null; if (g) g.soft = false; });

  const onKey = (e) => {
    if (!g || e.metaKey || e.altKey || (e.ctrlKey && e.key !== "Control")) return;
    const k = e.key;
    if (["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " "].includes(k)) e.preventDefault();
    if (k === "ArrowLeft" || k === "q" || k === "a") doMove(-1);
    else if (k === "ArrowRight" || k === "d") doMove(1);
    else if (k === "ArrowUp" || k === "x" || k === "X" || k === "w") { if (!e.repeat) doRot(1); }
    else if (k === "z" || k === "Z" || k === "Control") { if (!e.repeat) doRot(-1); }
    else if (k === " ") { if (!e.repeat) doDrop(); }
    else if (k === "ArrowDown" || k === "s") { if (can()) g.soft = true; }
  };
  const onKeyUp = (e) => { if (g && (e.key === "ArrowDown" || e.key === "s")) g.soft = false; };
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKeyUp);

  // ---------------- taille
  const cx = canvas.getContext("2d"), nx = nextCv.getContext("2d");
  let cell = 26, dpr = 1;
  function resize() {
    const avW = Math.min(root.clientWidth, 560) - 24, avH = root.clientHeight - hud.offsetHeight - pad.offsetHeight - 40;
    const sideW = Math.max(78, Math.min(110, avW * 0.24));
    cell = Math.max(14, Math.min(38, Math.floor(Math.min((avW - sideW - 10) / W, avH / (H - HID)))));
    dpr = Math.min(2, devicePixelRatio || 1);
    const w = cell * W, hh = cell * (H - HID);
    canvas.width = w * dpr; canvas.height = hh * dpr; canvas.style.width = w + "px"; canvas.style.height = hh + "px";
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const nc = Math.floor(Math.min(sideW - 16, 96) / 4);
    nextCv.width = nc * 4 * dpr; nextCv.height = nc * 8 * dpr; nextCv.style.width = nc * 4 + "px"; nextCv.style.height = nc * 8 + "px";
    nx.setTransform(dpr, 0, 0, dpr, 0, 0);
    el.style.setProperty("--cell", cell + "px");
    side.style.width = sideW + "px";
    draw();
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(root);

  // ---------------- effets
  let flashes = [], parts = [], shake = 0, base = { sc: 0, ln: 0, atk: 0 }, applied = 0;
  function popText(txt, cls = "") {
    const n = h("div", { class: P + "-poptxt " + cls }, txt);
    pop.replaceChildren(n);
  }
  function afterEvents() {
    const c = ctx();
    for (const ev of g.ev) {
      if (ev.t === "lock") c.sfx.card();
      else if (ev.t === "drop") { if (ev.n > 2) shake = 1; }
      else if (ev.t === "clear") {
        const now = performance.now();
        for (const y of ev.rows) {
          flashes.push({ y, t: now });
          for (let i = 0; i < 9; i++) parts.push({ x: (i + Math.random()) * cell * 1.1, y: (y - HID + 0.5) * cell, vx: (Math.random() - 0.5) * 6, vy: -Math.random() * 5 - 1, c: COLORS[1 + ((i + y) % 7)], t: now });
        }
        popText(ev.n > 1 ? `${NAMES[ev.n]} +${fmt(ev.pts)}` : `+${fmt(ev.pts)}`, ev.n >= 4 ? "big" : "");
        ev.n >= 4 ? c.sfx.win() : c.sfx.ok();
        c.buzz(ev.n >= 4 ? 40 : 15);
        shake = ev.n >= 3 ? 2 : 1;
        if (g.atk && ev.n >= 2 && kit.ctx.state.atk) kit.report(base.sc + g.score, stats(), true);
      } else if (ev.t === "level") { popText(`Niveau ${ev.level} !`, "lvl"); c.sfx.coin(); }
      else if (ev.t === "garbage") { c.sfx.bad(); c.buzz(25); shake = 2; }
      else if (ev.t === "life") { popText(ev.lives > 1 ? `Raté ! Encore ${ev.lives} vies` : "Raté ! Dernière vie", "bad"); c.sfx.bad(); c.buzz(60); }
      else if (ev.t === "over") { popText("Puits plein !", "bad"); c.sfx.lose(); c.buzz(80); }
    }
    g.ev = [];
    draw();
  }
  const stats = () => ({ lines: base.ln + g.lines, atk: base.atk + g.atk });
  const ctx = () => kit.ctx;

  // ---------------- dessin
  function draw() {
    const w = cell * W, hh = cell * (H - HID);
    cx.clearRect(0, 0, w, hh);
    const bg = cx.createLinearGradient(0, 0, 0, hh);
    bg.addColorStop(0, "#0E0B26"); bg.addColorStop(1, "#1E1442");
    cx.fillStyle = bg; cx.fillRect(0, 0, w, hh);
    cx.strokeStyle = "rgba(255,255,255,.045)"; cx.lineWidth = 1;
    for (let x = 1; x < W; x++) { cx.beginPath(); cx.moveTo(x * cell + 0.5, 0); cx.lineTo(x * cell + 0.5, hh); cx.stroke(); }
    for (let y = 1; y < H - HID; y++) { cx.beginPath(); cx.moveTo(0, y * cell + 0.5); cx.lineTo(w, y * cell + 0.5); cx.stroke(); }
    if (!g) return;
    let danger = false;
    for (let y = HID; y < H; y++) for (let x = 0; x < W; x++) {
      const v = g.board[y * W + x];
      if (!v) continue;
      if (y < HID + 4) danger = true;
      cx.drawImage(sprite(COLORS[v], cell), x * cell, (y - HID) * cell, cell, cell);
    }
    wrap.classList.toggle("danger", danger && !g.over);
    if (g.cur && !g.over) {
      const gy = ghostY(g);
      const col = COLORS[g.cur.k + 1];
      for (const [x, y] of cellsOf({ ...g.cur, y: gy })) if (y >= HID) cx.drawImage(sprite(col, cell, true), x * cell, (y - HID) * cell, cell, cell);
      for (const [x, y] of cellsOf(g.cur)) if (y >= HID) cx.drawImage(sprite(col, cell), x * cell, (y - HID) * cell, cell, cell);
    }
    const now = performance.now();
    flashes = flashes.filter((f) => now - f.t < 320);
    for (const f of flashes) {
      const a = 1 - (now - f.t) / 320;
      cx.fillStyle = `rgba(255,255,255,${0.75 * a})`;
      cx.fillRect(0, (f.y - HID) * cell - cell * 0.5 * (1 - a), w, cell * (1 + (1 - a)));
    }
    parts = parts.filter((q) => now - q.t < 700);
    for (const q of parts) {
      const k = (now - q.t) / 16;
      cx.globalAlpha = Math.max(0, 1 - (now - q.t) / 700);
      cx.fillStyle = q.c;
      cx.fillRect(q.x + q.vx * k, q.y + q.vy * k + 0.08 * k * k, cell * 0.28, cell * 0.28);
    }
    cx.globalAlpha = 1;
    if (g.over) { cx.fillStyle = "rgba(10,8,30,.55)"; cx.fillRect(0, 0, w, hh); }
    // pièces suivantes
    const nc = nextCv.width / dpr / 4;
    nx.clearRect(0, 0, nc * 4, nc * 8);
    g.queue.forEach((k, i) => {
      const s = i === 0 ? nc : nc * 0.7, cells = CELLS[k][0];
      const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
      const bw = (Math.max(...xs) - Math.min(...xs) + 1) * s, bh = (Math.max(...ys) - Math.min(...ys) + 1) * s;
      const oy = i === 0 ? nc * 0.2 : nc * (2.9 + (i - 1) * 2.4);
      const slot = i === 0 ? nc * 2.4 : nc * 2;
      for (const [x, y] of cells) nx.drawImage(sprite(COLORS[k + 1], Math.round(s)), (nc * 4 - bw) / 2 + (x - Math.min(...xs)) * s, oy + (slot - bh) / 2 + (y - Math.min(...ys)) * s, s, s);
    });
  }

  // ---------------- partie
  function reset() {
    const s = kit.ctx.state, me = s.p[kit.ctx.me];
    base = { sc: me ? me.sc : 0, ln: (me && me.ln) || 0, atk: (me && me.atk) || 0 };
    // reprise après rechargement : on garde le niveau atteint
    g = me ? newWell(s.seed, { start: s.start + Math.floor(base.ln / LINES_PER_LEVEL), lives: s.lives }) : null;
    applied = incoming(s, kit.ctx.me);
    flashes = []; parts = []; pop.replaceChildren();
    draw();
  }
  let raf = 0, last = performance.now();
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(60, ts - last); last = ts;
    const s = kit.ctx.state;
    const ph = kit.phase();
    if (g && ph === "play" && !g.over && !kit.ended) {
      const inc = incoming(s, kit.ctx.me);
      if (inc > applied) { addGarbage(g, inc - applied); applied = inc; warnEl.classList.remove("hit"); void warnEl.offsetWidth; warnEl.classList.add("hit"); }
      stepWell(g, dt);
      if (g.ev.length) afterEvents(); else draw();
    } else if (flashes.length || parts.length) draw();
    if (g) {
      const score = base.sc + g.score;
      if (g.over || ph === "time") kit.end(score, stats());
      else if (ph === "play") kit.report(score, stats());
      scoreEl.textContent = fmt(score);
      linesEl.textContent = base.ln + g.lines;
      levelEl.textContent = g.level;
      livesEl.textContent = s.lives > 1 ? "❤️".repeat(g.lives) + "🖤".repeat(Math.max(0, s.lives - g.lives)) : "";
      warnEl.textContent = s.atk && g.pending ? `⚠️ ${g.pending} arrive${g.pending > 1 ? "nt" : ""}` : s.atk ? `⚔️ ${base.atk + g.atk} envoyée${base.atk + g.atk > 1 ? "s" : ""}` : "";
      warnEl.classList.toggle("on", !!(s.atk && g.pending));
      kit.paint(score);
    } else kit.paint(0);
    if (shake) { wrap.classList.remove("shake", "shake2"); void wrap.offsetWidth; wrap.classList.add(shake > 1 ? "shake2" : "shake"); shake = 0; }
  }

  function updateCtx(c) {
    if (kit.sync(c)) reset();
  }
  updateCtx(ctx0);
  resize();
  raf = requestAnimationFrame(frame);
  return {
    update: updateCtx,
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", onKeyUp); },
  };
}
