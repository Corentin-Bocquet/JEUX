import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { ORDER, RING, CRICKET, simulate, toAct, isX01, labelOf, checkoutTarget, scoreOf as rawScore } from "../games/flechettes.js";
import { fx } from "../games/lib/flechettes_sons.js";

export const scoreOf = (s, id) => rawScore(s, id);
export const scoreLabel = (score, s) => (isX01(s) ? `reste ${score}` : s.v === "cricket" ? `${score} pts` : `${score}/21`);

const COLORS = ["#FF4B4B", "#1CB0F6", "#FFC800", "#58CC02", "#CE82FF", "#FF9600"];
const colorOf = (s, id) => COLORS[Math.max(0, s.order.indexOf(id)) % COLORS.length];
const OFFSET = 74; // le viseur est au-dessus du doigt pour rester visible

// tremblement de la main selon le temps passé à viser (en unités de cible)
function wobbleAmp(t) {
  if (t < 0.55) return 0.1 - (t / 0.55) * 0.072;
  if (t < 1.7) return 0.028;
  return Math.min(0.14, 0.028 + (t - 1.7) * 0.06);
}
function wobble(t, seed) {
  const a = wobbleAmp(t);
  const x = Math.sin(t * 5.3 + seed) * 0.6 + Math.sin(t * 8.9 + seed * 2.1) * 0.4;
  const y = Math.cos(t * 4.7 + seed * 1.3) * 0.6 + Math.sin(t * 9.7 + seed * 0.7) * 0.4;
  return [x * a, y * a];
}

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-flechettes" });
  const info = h("div", { class: "turnmsg" });
  const board = h("div", { class: "g-flechettes-board" });
  const canvas = h("canvas", { class: "g-flechettes-canvas", "aria-label": "Cible de fléchettes" });
  const big = h("div", { class: "g-flechettes-big" });
  const hint = h("div", { class: "g-flechettes-hint" });
  const stage = h("div", { class: "g-flechettes-stage" }, canvas, big, hint);
  const tip = h("div", { class: "g-flechettes-tip" });
  el.append(info, board, stage, tip);
  root.append(el);
  const g = canvas.getContext("2d");
  let W = 360, H = 360, R = 140, cx = 180, cy = 180, dpr = 1, cache = null;

  const resize = () => {
    W = Math.max(280, Math.min(root.clientWidth - 4, 480)); H = Math.round(W * 1.1);
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + "px"; canvas.style.height = H + "px";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    R = W * 0.37; cx = W / 2; cy = R * 1.3 + 4;
    cache = null;
  };
  resize();
  const ro = new ResizeObserver(() => { const w = root.clientWidth; if (Math.abs(w - 4 - W) > 2) { resize(); paint(); } });
  ro.observe(root);

  // ---------------- dessin de la cible (en cache)
  function buildCache() {
    const c = document.createElement("canvas");
    c.width = W * dpr; c.height = H * dpr;
    const x = c.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    // mur
    const wall = x.createRadialGradient(cx, cy, R * 0.4, cx, cy, W * 0.8);
    wall.addColorStop(0, "#3B2A1E"); wall.addColorStop(1, "#140D08");
    x.fillStyle = wall; x.fillRect(0, 0, W, H);
    // planches
    x.strokeStyle = "rgba(0,0,0,.25)"; x.lineWidth = 2;
    for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo((W * i) / 6, 0); x.lineTo((W * i) / 6, H); x.stroke(); }
    // ombre et cerclage
    x.fillStyle = "rgba(0,0,0,.55)"; x.beginPath(); x.arc(cx + 5, cy + 9, R * 1.27, 0, 7); x.fill();
    const rim = x.createLinearGradient(0, cy - R * 1.3, 0, cy + R * 1.3);
    rim.addColorStop(0, "#5A5A62"); rim.addColorStop(0.5, "#2A2A30"); rim.addColorStop(1, "#18181C");
    x.fillStyle = rim; x.beginPath(); x.arc(cx, cy, R * 1.26, 0, 7); x.fill();
    x.fillStyle = "#121214"; x.beginPath(); x.arc(cx, cy, R * 1.2, 0, 7); x.fill();
    const seg = (r0, r1, i, col) => {
      const a0 = -Math.PI / 2 + (i - 0.5) * (Math.PI / 10), a1 = a0 + Math.PI / 10;
      x.beginPath(); x.arc(cx, cy, R * r1, a0, a1); x.arc(cx, cy, R * r0, a1, a0, true); x.closePath();
      x.fillStyle = col; x.fill();
    };
    for (let i = 0; i < 20; i++) {
      const even = i % 2 === 0;
      seg(RING.outer, RING.tIn, i, even ? "#1B1B1B" : "#F1E3C4");
      seg(RING.tOut, RING.dIn, i, even ? "#1B1B1B" : "#F1E3C4");
      seg(RING.tIn, RING.tOut, i, even ? "#D42A2A" : "#1D8A4A");
      seg(RING.dIn, RING.dOut, i, even ? "#D42A2A" : "#1D8A4A");
    }
    x.fillStyle = "#1D8A4A"; x.beginPath(); x.arc(cx, cy, R * RING.outer, 0, 7); x.fill();
    x.fillStyle = "#D42A2A"; x.beginPath(); x.arc(cx, cy, R * RING.bull, 0, 7); x.fill();
    // fils métalliques
    x.strokeStyle = "rgba(220,220,230,.75)"; x.lineWidth = 1;
    [RING.outer, RING.tIn, RING.tOut, RING.dIn, RING.dOut, RING.bull].forEach((r) => { x.beginPath(); x.arc(cx, cy, R * r, 0, 7); x.stroke(); });
    for (let i = 0; i < 20; i++) {
      const a = -Math.PI / 2 + (i - 0.5) * (Math.PI / 10);
      x.beginPath(); x.moveTo(cx + Math.cos(a) * R * RING.outer, cy + Math.sin(a) * R * RING.outer);
      x.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); x.stroke();
    }
    // numéros
    x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
    x.font = `800 ${Math.round(R * 0.13)}px "Baloo 2", system-ui, sans-serif`;
    ORDER.forEach((n, i) => {
      const a = -Math.PI / 2 + i * (Math.PI / 10);
      x.fillText(String(n), cx + Math.cos(a) * R * 1.11, cy + Math.sin(a) * R * 1.11 + 1);
    });
    // reflet
    const gl = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    gl.addColorStop(0, "rgba(255,255,255,.10)"); gl.addColorStop(0.5, "rgba(255,255,255,0)");
    x.fillStyle = gl; x.beginPath(); x.arc(cx, cy, R * 1.2, 0, 7); x.fill();
    return c;
  }

  // ---------------- état d'affichage
  let aim = null;          // { fx, fy (doigt, px), t0, seed }
  let anim = null, queue = [], seenSeq = 0, raf = 0, shown = null, holdTimer = 0, loopOn = false;
  const toPx = (x, y) => [cx + x * R, cy + y * R];
  const toU = (px, py) => [(px - cx) / R, (py - cy) / R];

  function drawDart(x, y, col, scale = 1, alpha = 1) {
    const [px, py] = toPx(x, y);
    const s = (R / 140) * scale;
    g.save(); g.globalAlpha = alpha; g.translate(px, py);
    // ombre sur la cible
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(6 * s, 5 * s, 9 * s, 2.5 * s, 0.5, 0, 7); g.fill();
    g.rotate(-0.55);
    g.strokeStyle = "#C9CED6"; g.lineWidth = 1.6 * s; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -9 * s); g.stroke();
    g.fillStyle = "#2B2D33"; g.beginPath(); g.roundRect ? g.roundRect(-2.2 * s, -24 * s, 4.4 * s, 16 * s, 2 * s) : g.rect(-2.2 * s, -24 * s, 4.4 * s, 16 * s); g.fill();
    g.fillStyle = "#8A8F9A"; for (let k = 0; k < 4; k++) g.fillRect(-2.2 * s, (-22 + k * 3.6) * s, 4.4 * s, 1 * s);
    g.strokeStyle = "#555"; g.lineWidth = 1.2 * s; g.beginPath(); g.moveTo(0, -24 * s); g.lineTo(0, -34 * s); g.stroke();
    g.fillStyle = col;
    g.beginPath(); g.moveTo(0, -28 * s); g.lineTo(-7 * s, -40 * s); g.lineTo(-1 * s, -40 * s); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0, -28 * s); g.lineTo(7 * s, -40 * s); g.lineTo(1 * s, -40 * s); g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.moveTo(0, -28 * s); g.lineTo(-7 * s, -40 * s); g.lineTo(-4 * s, -40 * s); g.closePath(); g.fill();
    g.restore();
  }

  function aimPoint(now) {
    if (!aim) return null;
    const t = (now - aim.t0) / 1000;
    const [u, v] = toU(aim.fx, aim.fy - OFFSET);
    const [wx, wy] = wobble(t, aim.seed);
    return { x: u + wx, y: v + wy, t, amp: wobbleAmp(t) };
  }

  function highlightZones(s, id) {
    // zones utiles pour le joueur en cours (cricket, horloge, finition)
    const p = s.pl[id];
    const marks = [];
    if (s.v === "horloge") marks.push(p.target > 20 ? 25 : p.target);
    else if (s.v === "cricket") CRICKET.forEach((n, k) => { if (p.marks[k] < 3) marks.push(n); });
    if (!marks.length) return;
    g.save();
    g.strokeStyle = "rgba(255,214,0,.95)"; g.lineWidth = 3; g.shadowColor = "#FFD600"; g.shadowBlur = 10;
    for (const n of marks) {
      if (n === 25) { g.beginPath(); g.arc(cx, cy, R * RING.outer + 2, 0, 7); g.stroke(); continue; }
      const i = ORDER.indexOf(n);
      const a0 = -Math.PI / 2 + (i - 0.5) * (Math.PI / 10), a1 = a0 + Math.PI / 10;
      g.beginPath(); g.arc(cx, cy, R * 1.0 + 1.5, a0, a1); g.arc(cx, cy, R * RING.outer, a1, a0, true); g.closePath(); g.stroke();
    }
    g.restore();
  }

  function paint(now = performance.now()) {
    const s = ctx.state;
    if (!cache) cache = buildCache();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(cache, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cur = s.order[s.cur];
    if (!s.done && !anim) highlightZones(s, cur);
    // fléchettes plantées
    const darts = shown || s.turn;
    const owner = shown ? shownOwner : cur;
    darts.forEach((d, i) => { if (!(anim && i === darts.length - 1 && anim.i < anim.sim.frames.length)) drawDart(d.x, d.y, colorOf(s, owner)); });
    if (anim) {
      const f = anim.sim.frames[Math.min(anim.i, anim.sim.frames.length - 1)];
      if (anim.i < anim.sim.frames.length) drawDart(f[0], f[1], colorOf(s, anim.last.id), f[2]);
    }
    // viseur
    const ap = aimPoint(now);
    if (ap) {
      const [px, py] = toPx(ap.x, ap.y);
      const steady = ap.amp < 0.035;
      const col = steady ? "#5CFF7A" : ap.amp < 0.07 ? "#FFD84D" : "#FF6B6B";
      // ligne vers le doigt
      g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 2; g.setLineDash([3, 5]);
      g.beginPath(); g.moveTo(aim.fx, aim.fy); g.lineTo(px, py + 14); g.stroke(); g.setLineDash([]);
      // zone de tremblement
      g.fillStyle = steady ? "rgba(92,255,122,.14)" : "rgba(255,107,107,.12)";
      g.beginPath(); g.arc(px, py, Math.max(6, ap.amp * R), 0, 7); g.fill();
      g.strokeStyle = col; g.lineWidth = 2.5;
      g.beginPath(); g.arc(px, py, 11, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(px - 18, py); g.lineTo(px - 5, py); g.moveTo(px + 5, py); g.lineTo(px + 18, py);
      g.moveTo(px, py - 18); g.lineTo(px, py - 5); g.moveTo(px, py + 5); g.lineTo(px, py + 18); g.stroke();
      g.fillStyle = col; g.beginPath(); g.arc(px, py, 2, 0, 7); g.fill();
      drawLoupe(ap, col);
      // jauge de stabilité
      const st = Math.max(0, Math.min(1, 1 - (ap.amp - 0.028) / 0.1));
      const bw = 120, bx = W / 2 - bw / 2, by = H - 14;
      g.fillStyle = "rgba(0,0,0,.55)"; g.beginPath(); g.roundRect ? g.roundRect(bx - 6, by - 16, bw + 12, 28, 10) : g.rect(bx - 6, by - 16, bw + 12, 28); g.fill();
      g.fillStyle = "rgba(255,255,255,.2)"; g.fillRect(bx, by, bw, 6);
      g.fillStyle = col; g.fillRect(bx, by, bw * st, 6);
      g.fillStyle = "#fff"; g.font = "800 10.5px Nunito, system-ui, sans-serif"; g.textAlign = "center";
      g.fillText(steady ? "Stable : relâche !" : ap.t > 1.7 ? "Ta main fatigue…" : "Stabilise…", W / 2, by - 4);
    }
  }

  function drawLoupe(ap, col) {
    // loupe x2,6 dans le coin opposé au viseur
    const [px, py] = toPx(ap.x, ap.y);
    const lr = Math.min(62, W * 0.16), zoom = 2.6;
    const lx = px < W / 2 ? W - lr - 10 : lr + 10, ly = lr + 10;
    g.save();
    g.beginPath(); g.arc(lx, ly, lr, 0, 7); g.closePath();
    g.fillStyle = "#000"; g.fill(); g.clip();
    g.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (lx - px * zoom), dpr * (ly - py * zoom));
    g.drawImage(cache, 0, 0, W, H);
    const s = ctx.state;
    (shown || s.turn).forEach((d) => drawDart(d.x, d.y, colorOf(s, s.order[s.cur]), 0.8));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.restore();
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 3; g.beginPath(); g.arc(lx, ly, lr, 0, 7); g.stroke();
    g.strokeStyle = col; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(lx - 12, ly); g.lineTo(lx + 12, ly); g.moveTo(lx, ly - 12); g.lineTo(lx, ly + 12); g.stroke();
    const z = labelOf(simulate({ x: ap.x, y: ap.y }).hit);
    g.fillStyle = "rgba(0,0,0,.7)"; g.beginPath(); g.roundRect ? g.roundRect(lx - 34, ly + lr - 4, 68, 22, 11) : g.rect(lx - 34, ly + lr - 4, 68, 22); g.fill();
    g.fillStyle = "#fff"; g.font = "900 13px Nunito, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(z, lx, ly + lr + 7); g.textBaseline = "alphabetic"; g.textAlign = "left";
  }

  // boucle d'animation (viseur ou vol)
  function loop() {
    if (loopOn) return;
    loopOn = true;
    const step = (t) => {
      if (anim) {
        anim.i++;
        if (anim.i === anim.sim.frames.length) landed();
      }
      paint(t);
      if (aim || (anim && anim.i < anim.sim.frames.length + 1)) raf = requestAnimationFrame(step);
      else loopOn = false;
    };
    raf = requestAnimationFrame(step);
  }

  let shownOwner = null;
  function play(last) {
    const sim = simulate(last.d);
    anim = { last, sim, i: 0 };
    // on garde les fléchettes du tour affichées jusqu'à la fin de l'animation
    shown = last.turn; shownOwner = last.id;
    fx.whoosh();
    loop();
  }
  function landed() {
    const last = anim.last, d = last.d, s = ctx.state;
    if (d.n === 0) { fx.miss(); ctx.buzz(20); } else fx.thud();
    let txt = labelOf(d), cls = "";
    if (last.ev === "bust") { txt = "Dépassé !"; cls = " bad"; ctx.sfx.bad(); }
    else if (last.ev === "win") { txt = "Gagné !"; cls = " gold"; ctx.sfx.win(); }
    else if (last.ev === "close") { txt = `${d.n === 25 ? "Centre" : d.n} fermé !`; cls = " gold"; ctx.sfx.ok(); }
    else if (last.ev === "next") { txt = `${labelOf(d)} ✓`; cls = " good"; ctx.sfx.ok(); }
    else if (d.pts >= 50 || d.m === 3) { cls = " gold"; ctx.sfx.coin(); }
    if (isX01(s) && last.ev !== "bust" && d.pts) txt += `  +${d.pts}`;
    if (s.v === "cricket" && d.g) txt += `  +${d.g}`;
    big.textContent = txt;
    big.className = "g-flechettes-big show" + cls;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      big.className = "g-flechettes-big" + cls;
      anim = null;
      if (queue.length) { play(queue.shift()); return; }
      shown = null; shownOwner = null;
      ui(); paint();
    }, last.k === 3 || last.ev === "bust" ? 1300 : 750);
  }

  // ---------------- visée au doigt
  const rel = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const canAim = () => !anim && !queue.length && !ctx.state.done && toAct(ctx.state).includes(ctx.me);
  canvas.addEventListener("pointerdown", (e) => {
    if (!canAim()) return;
    const [x, y] = rel(e);
    aim = { fx: x, fy: y, t0: performance.now(), seed: (performance.now() % 1000) / 37 };
    canvas.setPointerCapture(e.pointerId);
    ctx.sfx.tap();
    hint.textContent = "";
    loop();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!aim) return;
    const [x, y] = rel(e);
    const d = Math.hypot(x - aim.fx, y - aim.fy);
    aim.fx = x; aim.fy = y;
    // un geste brusque fait trembler un peu plus
    if (d > 5) aim.t0 = Math.max(aim.t0, performance.now() - 350);
  });
  canvas.addEventListener("pointerup", () => {
    if (!aim) return;
    const ap = aimPoint(performance.now());
    aim = null;
    if (!canAim()) { paint(); return; }
    ctx.act({ type: "throw", x: Math.round(ap.x * 10000) / 10000, y: Math.round(ap.y * 10000) / 10000 });
  });
  canvas.addEventListener("pointercancel", () => { aim = null; paint(); });

  // ---------------- tableau des scores
  function drawBoard() {
    const s = ctx.state;
    const cur = s.order[s.cur];
    if (s.v === "cricket") {
      const mk = (m) => (m >= 3 ? "⊗" : m === 2 ? "✕" : m === 1 ? "╱" : "");
      board.replaceChildren(h("div", { class: "g-flechettes-cricket" },
        h("div", { class: "g-flechettes-crow head" }, h("span", { class: "g-flechettes-cn" }, ""),
          CRICKET.map((n) => h("span", { class: "g-flechettes-cc" }, n === 25 ? "◉" : n)), h("span", { class: "g-flechettes-cp" }, "Pts")),
        s.order.map((id) => h("div", { class: "g-flechettes-crow" + (id === cur && !s.done ? " cur" : ""), style: { "--c": colorOf(s, id) } },
          h("span", { class: "g-flechettes-cn" }, nameOf(ctx, id)),
          s.pl[id].marks.map((m) => h("span", { class: "g-flechettes-cc" + (m >= 3 ? " closed" : "") }, mk(m))),
          h("span", { class: "g-flechettes-cp" }, s.pl[id].pts)))));
    } else {
      board.replaceChildren(h("div", { class: "g-flechettes-chips" }, s.order.map((id) => {
        const p = s.pl[id];
        const val = isX01(s) ? p.rest : p.target > 20 ? "◉" : p.target;
        const sub = isX01(s) ? "restant" : p.target > 20 ? "le centre" : "cible";
        return h("div", { class: "g-flechettes-chip" + (id === cur && !s.done ? " cur" : ""), style: { "--c": colorOf(s, id) } },
          h("span", { class: "g-flechettes-dot" }),
          h("span", { class: "g-flechettes-nm" }, nameOf(ctx, id)),
          h("b", null, val), h("small", null, sub));
      })));
    }
    // fléchettes du tour en cours
    const darts = shown || s.turn;
    const total = darts.reduce((a, d) => a + (s.v === "cricket" ? d.g || 0 : s.v === "horloge" ? d.g || 0 : d.pts), 0);
    tip.replaceChildren(h("div", { class: "g-flechettes-slots" },
      [0, 1, 2].map((i) => {
        const d = darts[i];
        return h("span", { class: "g-flechettes-slot" + (d ? (d.n === 0 ? " miss" : d.m === 3 || d.n === 25 ? " hot" : "") : i === darts.length && !anim ? " next" : "") }, d ? labelOf(d) : "🎯");
      }),
      h("span", { class: "g-flechettes-tot" }, s.v === "horloge" ? `${total} ✓` : `= ${total}`)));
  }

  function ui() {
    const s = ctx.state;
    const mine = canAim();
    const cur = s.order[s.cur];
    info.className = "turnmsg" + (mine ? " me" : "");
    const k = s.turn.length + 1;
    info.textContent = s.done ? "Partie terminée" : mine ? `À toi ! Fléchette ${k} sur 3` : `${nameOf(ctx, cur)} lance… (fléchette ${Math.min(3, k)})`;
    let help = "";
    if (mine) {
      const p = s.pl[cur];
      if (isX01(s)) {
        const t = p.rest <= 170 ? checkoutTarget(p.rest, s.dbl, 3 - s.turn.length) : null;
        help = t && (!s.dbl || t[1] === 2) && t[0] * t[1] === p.rest ? `Il te reste ${p.rest} : vise ${t[0] === 25 ? "le centre" : (t[1] === 2 ? "le double " : t[1] === 3 ? "le triple " : "le ") + t[0]} pour finir !`
          : s.dbl && p.rest <= 40 && p.rest % 2 === 1 ? `Il te reste ${p.rest} : vise un simple impair pour tomber sur un double.` : "";
      } else if (s.v === "horloge") help = p.target > 20 ? "Dernière étape : touche le centre !" : `Touche le ${p.target} (zone en jaune).`;
      else help = "Touche les numéros en jaune : 3 fois chacun pour les fermer.";
      hint.textContent = "Pose ton doigt, vise, attends que le viseur soit vert, relâche.";
    } else hint.textContent = "";
    tip.dataset.help = help;
    drawBoard();
    if (help) tip.append(h("div", { class: "g-flechettes-help" }, help));
    paint();
  }

  function update(c) {
    const prev = ctx.state;
    ctx = c;
    const s = c.state;
    if (s.last && s.last.seq !== seenSeq) {
      seenSeq = s.last.seq;
      if (!(prev && prev.last && prev.last.seq === s.last.seq)) {
        if (anim) queue.push(s.last); else play(s.last);
      }
    }
    if (!anim) ui(); else { drawBoard(); }
  }
  seenSeq = ctx0.state.last ? ctx0.state.last.seq : 0;
  ui();
  return { update, destroy() { cancelAnimationFrame(raf); clearTimeout(holdTimer); ro.disconnect(); } };
}
