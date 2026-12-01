import { h } from "../ui.js";
import { COLS, ROWS, newSnake, turn, update as stepSnake, stepMs, SPEED0 } from "../games/snake.js";
import { arcadeKit, holdButton, swipeDir } from "../games/lib/blocs_arcade_view.js";

const plural = (n) => n + (n > 1 ? " pommes" : " pomme");
export const scoreOf = (s, id) => "🍎 " + s.p[id].sc;
export const scoreLabel = (score) => plural(score);

export function mount(root, ctx0) {
  const P = "g-snake";
  const kit = arcadeKit(ctx0, P, { unit: plural });
  const el = h("div", { class: P });
  const scoreEl = h("b", null, "0");
  const hud = h("div", { class: P + "-hud" }, kit.clock, h("div", { class: P + "-score" }, h("small", null, "Pommes"), scoreEl), kit.place);
  const canvas = h("canvas", { class: P + "-canvas", "aria-label": "Terrain : glisse le doigt pour tourner" });
  const pop = h("div", { class: P + "-pop" });
  const board = h("div", { class: P + "-board" }, canvas, pop, kit.count, kit.over);
  const livesEl = h("span"), speedEl = h("span"), edgeEl = h("span");
  const info = h("div", { class: P + "-info" }, livesEl, edgeEl, speedEl);
  let g = null;
  const can = () => g && !g.over && kit.phase() === "play" && !kit.ended;
  const go = (d) => { if (can() && turn(g, d)) kit.ctx.sfx.tap(); };
  const btn = (d, label, aria) => holdButton({ class: P + "-btn " + d, "aria-label": aria }, label, () => go(d), { repeat: false });
  const pad = h("div", { class: P + "-pad" },
    h("span"), btn("up", "▲", "Haut"), h("span"),
    btn("left", "◀", "Gauche"), btn("down", "▼", "Bas"), btn("right", "▶", "Droite"));
  el.append(hud, board, info, pad);
  root.append(el);

  // glisser n'importe où sur le terrain (on peut enchaîner sans lever le doigt)
  let sw = null;
  board.addEventListener("pointerdown", (e) => { e.preventDefault(); board.setPointerCapture(e.pointerId); sw = { x: e.clientX, y: e.clientY }; });
  board.addEventListener("pointermove", (e) => {
    if (!sw) return;
    const d = swipeDir(e.clientX - sw.x, e.clientY - sw.y, 22);
    if (d) { go(d); sw = { x: e.clientX, y: e.clientY }; }
  });
  const endSw = () => (sw = null);
  board.addEventListener("pointerup", endSw);
  board.addEventListener("pointercancel", endSw);
  const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", z: "up", w: "up", s: "down", q: "left", a: "left", d: "right" };
  const onKey = (e) => {
    const d = KEYS[e.key] || KEYS[e.key.toLowerCase && e.key.toLowerCase()];
    if (!d || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    if (!e.repeat) go(d);
  };
  window.addEventListener("keydown", onKey);

  // ---------------- taille
  const cx = canvas.getContext("2d");
  let cell = 24, dpr = 1;
  function resize() {
    const avW = Math.min(root.clientWidth, 560) - 24, avH = root.clientHeight - hud.offsetHeight - pad.offsetHeight - info.offsetHeight - 46;
    cell = Math.max(14, Math.min(40, Math.floor(Math.min(avW / COLS, avH / ROWS))));
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = cell * COLS * dpr; canvas.height = cell * ROWS * dpr;
    canvas.style.width = cell * COLS + "px"; canvas.style.height = cell * ROWS + "px";
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(root);

  // ---------------- dessin
  let parts = [], flash = 0, base = 0;
  function popText(txt, cls = "") { pop.replaceChildren(h("div", { class: P + "-poptxt " + cls }, txt)); }
  function seg(i, f) {
    const b = g.body[i];
    const pv = g.prev && (g.prev[i] || g.prev[g.prev.length - 1]);
    if (!pv || g.wait > 0) return [b[0], b[1]];
    if (Math.abs(pv[0] - b[0]) + Math.abs(pv[1] - b[1]) > 1) return [b[0], b[1]]; // passage d'un bord à l'autre
    return [pv[0] + (b[0] - pv[0]) * f, pv[1] + (b[1] - pv[1]) * f];
  }
  function draw() {
    const w = cell * COLS, hh = cell * ROWS, now = performance.now();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      cx.fillStyle = (x + y) % 2 ? "#14532D" : "#166534";
      cx.fillRect(x * cell, y * cell, cell, cell);
    }
    if (!g) return;
    // pomme
    if (g.apple) {
      const [ax, ay] = g.apple, k = 1 + Math.sin(now / 160) * 0.06, r = cell * 0.36 * k;
      const X = (ax + 0.5) * cell, Y = (ay + 0.55) * cell;
      cx.fillStyle = "rgba(0,0,0,.25)"; cx.beginPath(); cx.ellipse(X, Y + r * 0.85, r * 0.8, r * 0.3, 0, 0, 7); cx.fill();
      const gr = cx.createRadialGradient(X - r * 0.35, Y - r * 0.35, r * 0.1, X, Y, r);
      gr.addColorStop(0, "#FCA5A5"); gr.addColorStop(0.45, "#EF4444"); gr.addColorStop(1, "#991B1B");
      cx.fillStyle = gr; cx.beginPath(); cx.arc(X, Y, r, 0, 7); cx.fill();
      cx.strokeStyle = "#78350F"; cx.lineWidth = Math.max(1.5, cell * 0.07); cx.beginPath(); cx.moveTo(X, Y - r * 0.8); cx.lineTo(X + r * 0.15, Y - r * 1.25); cx.stroke();
      cx.fillStyle = "#4ADE80"; cx.beginPath(); cx.ellipse(X + r * 0.42, Y - r * 1.05, r * 0.38, r * 0.17, -0.5, 0, 7); cx.fill();
    }
    // serpent
    const f = g.wait > 0 || g.over ? 1 : Math.min(1, g.acc / stepMs(g));
    const pts = g.body.map((_, i) => seg(i, f));
    const n = pts.length, lw = cell * 0.78;
    cx.lineCap = "round"; cx.lineJoin = "round";
    const blink = g.wait > 0 && Math.floor(now / 120) % 2;
    if (!blink) {
      for (let i = n - 1; i > 0; i--) {
        const a = pts[i], b = pts[i - 1];
        if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 1.5) continue;
        const t = i / Math.max(1, n - 1);
        cx.strokeStyle = `hsl(${88 - t * 30}, 85%, ${58 - t * 18}%)`;
        cx.lineWidth = lw * (1 - t * 0.25);
        cx.beginPath(); cx.moveTo((a[0] + 0.5) * cell, (a[1] + 0.5) * cell); cx.lineTo((b[0] + 0.5) * cell, (b[1] + 0.5) * cell); cx.stroke();
      }
      // tête et yeux
      const [hx, hy] = pts[0], X = (hx + 0.5) * cell, Y = (hy + 0.5) * cell;
      cx.fillStyle = "#A3E635"; cx.beginPath(); cx.arc(X, Y, lw * 0.56, 0, 7); cx.fill();
      const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[g.dir];
      for (const s of [-1, 1]) {
        const ex = X + d[0] * cell * 0.12 + d[1] * s * cell * 0.2, ey = Y + d[1] * cell * 0.12 - d[0] * s * cell * 0.2;
        cx.fillStyle = "#fff"; cx.beginPath(); cx.arc(ex, ey, cell * 0.15, 0, 7); cx.fill();
        cx.fillStyle = "#111"; cx.beginPath(); cx.arc(ex + d[0] * cell * 0.05, ey + d[1] * cell * 0.05, cell * 0.075, 0, 7); cx.fill();
      }
      if (g.over) { cx.fillStyle = "rgba(0,0,0,.35)"; cx.fillRect(0, 0, w, hh); }
    }
    parts = parts.filter((q) => now - q.t < 600);
    for (const q of parts) {
      const k = (now - q.t) / 16;
      cx.globalAlpha = Math.max(0, 1 - (now - q.t) / 600);
      cx.fillStyle = q.c; cx.beginPath(); cx.arc(q.x + q.vx * k, q.y + q.vy * k + 0.06 * k * k, cell * 0.1, 0, 7); cx.fill();
    }
    cx.globalAlpha = 1;
    if (flash) {
      const a = 1 - (now - flash) / 400;
      if (a > 0) { cx.fillStyle = `rgba(239,68,68,${0.45 * a})`; cx.fillRect(0, 0, w, hh); } else flash = 0;
    }
  }

  function afterEvents() {
    const c = kit.ctx;
    for (const ev of g.ev) {
      if (ev.t === "eat") {
        const X = (ev.at[0] + 0.5) * cell, Y = (ev.at[1] + 0.5) * cell, now = performance.now();
        for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; parts.push({ x: X, y: Y, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 2.6, c: i % 2 ? "#FCA5A5" : "#FDE047", t: now }); }
        c.sfx.coin(); c.buzz(8);
        if (ev.n % 5 === 0) popText(`${ev.n + base} pommes !`);
      } else if (ev.t === "die") {
        flash = performance.now(); c.sfx.bad(); c.buzz(70);
        if (ev.lives > 0) popText(ev.lives > 1 ? `Aïe ! Encore ${ev.lives} vies` : "Aïe ! Dernière vie", "bad");
      } else if (ev.t === "over") { popText("Fini !", "bad"); c.sfx.lose(); }
    }
    g.ev = [];
  }

  // ---------------- partie
  function reset() {
    const s = kit.ctx.state, me = s.p[kit.ctx.me];
    base = me ? me.sc : 0;
    g = me ? newSnake(s.seed, { wrap: s.edge === "wrap", speed: s.speed, lives: s.lives }) : null;
    parts = []; flash = 0; pop.replaceChildren();
    edgeEl.textContent = s.edge === "wrap" ? "🌀 Passage" : "🧱 Murs";
    draw();
  }
  let raf = 0, last = performance.now();
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(60, ts - last); last = ts;
    const ph = kit.phase(), s = kit.ctx.state;
    if (g && ph === "play" && !g.over && !kit.ended) { stepSnake(g, dt); if (g.ev.length) afterEvents(); }
    draw();
    if (g) {
      const score = base + g.apples;
      if (g.over || ph === "time") kit.end(score);
      else if (ph === "play") kit.report(score);
      scoreEl.textContent = score;
      livesEl.textContent = s.lives > 1 ? "❤️".repeat(g.lives) + "🖤".repeat(Math.max(0, s.lives - g.lives)) : "❤️ Une vie";
      speedEl.textContent = "⚡ ×" + (g.speed / SPEED0[s.speed]).toFixed(1).replace(".", ",");
      kit.paint(score);
    } else kit.paint(0);
  }
  function updateCtx(c) { if (kit.sync(c)) reset(); }
  updateCtx(ctx0);
  resize();
  raf = requestAnimationFrame(frame);
  return {
    update: updateCtx,
    destroy() { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener("keydown", onKey); },
  };
}
