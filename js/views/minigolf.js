import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { HOLES, DIFF, BALL, OMEGA, simulate, millAngle, toAct, holeOf, total } from "../games/minigolf.js";
import { fx } from "../games/lib/flechettes_sons.js";

export const scoreOf = (s, id) => total(s, id);
export const scoreLabel = (score) => `${score} coup${score > 1 ? "s" : ""}`;

const COLORS = ["#FF4B4B", "#1CB0F6", "#FFC800", "#B4F000", "#CE82FF", "#FF9600"];
const colorOf = (s, id) => COLORS[Math.max(0, s.order.indexOf(id)) % COLORS.length];
const MAXDRAG = 150;

function resultWord(n, par) {
  if (n === 1) return "Trou en un !";
  const d = n - par;
  return d <= -2 ? "Eagle !" : d === -1 ? "Birdie !" : d === 0 ? "Par !" : d === 1 ? "Bogey" : `+${d}`;
}

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-minigolf" });
  const info = h("div", { class: "turnmsg" });
  const head = h("div", { class: "g-minigolf-head" });
  const canvas = h("canvas", { class: "g-minigolf-canvas", "aria-label": "Parcours de mini-golf" });
  const big = h("div", { class: "g-minigolf-big" });
  const hint = h("div", { class: "g-minigolf-hint" });
  const stage = h("div", { class: "g-minigolf-stage" }, canvas, big, hint);
  const card = h("div", { class: "g-minigolf-card" });
  el.append(info, head, stage, card);
  root.append(el);
  const g = canvas.getContext("2d");
  let W = 300, H = 480, k = 3, ox = 0, oy = 0, dpr = 1, cache = null, cacheHole = -1;

  const resize = () => {
    const aw = Math.max(260, Math.min(root.clientWidth - 4, 440));
    const ah = Math.max(360, Math.min(aw * 1.45, (window.innerHeight || 800) - 390));
    W = Math.round(aw); H = Math.round(ah);
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + "px"; canvas.style.height = H + "px";
    cache = null;
  };
  resize();
  const ro = new ResizeObserver(() => { const old = W; resize(); if (old !== W) cache = null; });
  ro.observe(root);

  // ---------------- état d'affichage
  let hole = holeOf(ctx.state);          // trou dessiné
  let disp = {};                         // positions affichées
  let dispFin = {};
  let anim = null, queue = [], seenSeq = 0, raf = 0, drag = null, bigTimer = 0, alive = true;
  const sync = () => { const s = ctx.state; hole = holeOf(s); disp = JSON.parse(JSON.stringify(s.pos)); dispFin = { ...s.fin }; };
  sync();

  // ---------------- décor du trou (en cache)
  function buildCache() {
    const c = document.createElement("canvas");
    c.width = W * dpr; c.height = H * dpr;
    const x = c.getContext("2d");
    const Ho = HOLES[hole];
    // cadrage : le trou remplit le canevas
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [a, b] of Ho.poly) { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); }
    x0 -= 5; y0 -= 6; x1 += 5; y1 += 5;
    k = Math.min(W / (x1 - x0), H / (y1 - y0));
    ox = (W - (x1 - x0) * k) / 2 - x0 * k; oy = (H - (y1 - y0) * k) / 2 - y0 * k;
    // gazon hors piste
    const bg = x.createLinearGradient(0, 0, 0, H * dpr);
    bg.addColorStop(0, "#0E3B22"); bg.addColorStop(1, "#0A2D1A");
    x.fillStyle = bg; x.fillRect(0, 0, W * dpr, H * dpr);
    x.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    x.fillStyle = "rgba(255,255,255,.03)";
    for (let i = 0; i < 400; i++) { const px = (i * 37.7) % 160 - 30, py = (i * 61.3) % 200 - 20; x.fillRect(px, py, 0.6, 1.4); }
    // ombre portée de la piste
    const path = () => { x.beginPath(); Ho.poly.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
    x.save(); x.translate(1.2, 1.8); path(); x.fillStyle = "rgba(0,0,0,.45)"; x.fill(); x.restore();
    // green rayé
    x.save(); path(); x.clip();
    x.fillStyle = "#2FA24E"; x.fillRect(0, 0, 100, 160);
    x.fillStyle = "#38B158";
    for (let i = -20; i < 30; i++) { x.beginPath(); x.moveTo(i * 10, 0); x.lineTo(i * 10 + 5, 0); x.lineTo(i * 10 + 5 + 60, 160); x.lineTo(i * 10 + 60, 160); x.closePath(); x.fill(); }
    // pentes
    for (const sl of Ho.slopes) {
      x.fillStyle = "rgba(255,255,255,.10)"; x.fillRect(sl[0], sl[1], sl[2], sl[3]);
      const n = Math.hypot(sl[4], sl[5]) || 1, ux = sl[4] / n, uy = sl[5] / n;
      x.strokeStyle = "rgba(255,255,255,.45)"; x.lineWidth = 1.1; x.lineCap = "round"; x.lineJoin = "round";
      for (let a = sl[0] + 6; a < sl[0] + sl[2] - 2; a += 10) for (let b = sl[1] + 6; b < sl[1] + sl[3] - 2; b += 10) {
        x.beginPath(); x.moveTo(a - ux * 2 - uy * 2.5, b - uy * 2 + ux * 2.5); x.lineTo(a + ux * 1.5, b + uy * 1.5); x.lineTo(a - ux * 2 + uy * 2.5, b - uy * 2 - ux * 2.5); x.stroke();
      }
    }
    // bosses
    for (const hl of Ho.hills) {
      const gr = x.createRadialGradient(hl[0] - 3, hl[1] - 4, 1, hl[0], hl[1], hl[2]);
      gr.addColorStop(0, "rgba(255,255,220,.38)"); gr.addColorStop(0.7, "rgba(255,255,220,.08)"); gr.addColorStop(1, "rgba(0,0,0,.12)");
      x.fillStyle = gr; x.beginPath(); x.arc(hl[0], hl[1], hl[2], 0, 7); x.fill();
      x.strokeStyle = "rgba(255,255,255,.18)"; x.lineWidth = 0.5;
      for (let r = 6; r < hl[2]; r += 6) { x.beginPath(); x.arc(hl[0], hl[1], r, 0, 7); x.stroke(); }
    }
    // sable
    for (const sd of Ho.sand) {
      x.fillStyle = "#E9CF8E"; x.beginPath(); x.roundRect ? x.roundRect(sd[0], sd[1], sd[2], sd[3], 4) : x.rect(sd[0], sd[1], sd[2], sd[3]); x.fill();
      x.fillStyle = "rgba(150,110,40,.35)";
      for (let i = 0; i < sd[2] * sd[3] / 6; i++) x.fillRect(sd[0] + 1 + ((i * 7.3) % (sd[2] - 2)), sd[1] + 1 + ((i * 4.1) % (sd[3] - 2)), 0.5, 0.5);
    }
    // eau
    for (const w of Ho.water) {
      const gr = x.createLinearGradient(w[0], w[1], w[0], w[1] + w[3]);
      gr.addColorStop(0, "#3BA7F0"); gr.addColorStop(1, "#1565C0");
      x.fillStyle = gr; x.beginPath(); x.roundRect ? x.roundRect(w[0], w[1], w[2], w[3], 3) : x.rect(w[0], w[1], w[2], w[3]); x.fill();
      x.strokeStyle = "rgba(255,255,255,.4)"; x.lineWidth = 0.6;
      for (let yy = w[1] + 4; yy < w[1] + w[3] - 1; yy += 5) { x.beginPath(); for (let xx = w[0] + 2; xx < w[0] + w[2] - 2; xx += 1) x.lineTo(xx, yy + Math.sin(xx * 0.8 + yy) * 0.7); x.stroke(); }
    }
    // tapis de départ
    x.fillStyle = "rgba(0,60,20,.45)"; x.beginPath(); x.roundRect ? x.roundRect(Ho.tee[0] - 7, Ho.tee[1] - 4, 14, 8, 2) : x.rect(Ho.tee[0] - 7, Ho.tee[1] - 4, 14, 8); x.fill();
    // trou
    const cr = (DIFF[ctx.state.diff] || DIFF.normal).cup;
    x.fillStyle = "rgba(255,255,255,.75)"; x.beginPath(); x.arc(Ho.cup[0], Ho.cup[1], cr + 0.7, 0, 7); x.fill();
    const cg = x.createRadialGradient(Ho.cup[0], Ho.cup[1] - 0.8, 0.2, Ho.cup[0], Ho.cup[1], cr);
    cg.addColorStop(0, "#000"); cg.addColorStop(1, "#1A1A1A");
    x.fillStyle = cg; x.beginPath(); x.arc(Ho.cup[0], Ho.cup[1], cr, 0, 7); x.fill();
    x.restore();
    // murs
    const wall = (draw) => {
      x.lineCap = "round"; x.lineJoin = "round";
      x.strokeStyle = "rgba(0,0,0,.45)"; x.lineWidth = 3.4; x.save(); x.translate(0.5, 0.9); draw(); x.stroke(); x.restore();
      x.strokeStyle = "#8A5A2B"; x.lineWidth = 3; draw(); x.stroke();
      x.strokeStyle = "#C88A4A"; x.lineWidth = 1.3; draw(); x.stroke();
    };
    wall(path);
    for (const w of Ho.walls) wall(() => { x.beginPath(); x.moveTo(w[0], w[1]); x.lineTo(w[2], w[3]); });
    // bumpers
    for (const b of Ho.bumpers) {
      x.fillStyle = "rgba(0,0,0,.4)"; x.beginPath(); x.arc(b[0] + 0.6, b[1] + 1, b[2], 0, 7); x.fill();
      x.fillStyle = "#E5484D"; x.beginPath(); x.arc(b[0], b[1], b[2], 0, 7); x.fill();
      x.fillStyle = "#fff"; x.beginPath(); x.arc(b[0], b[1], b[2] * 0.55, 0, 7); x.fill();
      x.fillStyle = "#FFC800"; x.beginPath(); x.arc(b[0], b[1], b[2] * 0.3, 0, 7); x.fill();
    }
    return c;
  }

  function drawMill(m, ang) {
    g.save();
    g.translate(m.x, m.y);
    // ombre
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 2.6; g.lineCap = "round";
    for (let i = 0; i < 4; i++) { const a = ang + (i * Math.PI) / 2; g.beginPath(); g.moveTo(0.8, 1.2); g.lineTo(Math.cos(a) * m.len + 0.8, Math.sin(a) * m.len + 1.2); g.stroke(); }
    for (let i = 0; i < 4; i++) {
      const a = ang + (i * Math.PI) / 2;
      g.strokeStyle = "#6B3F1D"; g.lineWidth = 2.6; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * m.len, Math.sin(a) * m.len); g.stroke();
      g.strokeStyle = i % 2 ? "#F5F0E6" : "#E5484D"; g.lineWidth = 1.4; g.beginPath(); g.moveTo(Math.cos(a) * 3, Math.sin(a) * 3); g.lineTo(Math.cos(a) * (m.len - 0.8), Math.sin(a) * (m.len - 0.8)); g.stroke();
    }
    g.fillStyle = "#4A2A12"; g.beginPath(); g.arc(0, 0, 2.6, 0, 7); g.fill();
    g.fillStyle = "#FFC800"; g.beginPath(); g.arc(0, 0, 1.1, 0, 7); g.fill();
    g.restore();
  }

  function drawFlag(Ho, t) {
    const [fx0, fy0] = Ho.cup;
    g.strokeStyle = "rgba(0,0,0,.35)"; g.lineWidth = 0.7; g.beginPath(); g.moveTo(fx0, fy0); g.lineTo(fx0 + 6, fy0 + 3); g.stroke();
    g.strokeStyle = "#EEE"; g.lineWidth = 0.8; g.beginPath(); g.moveTo(fx0, fy0); g.lineTo(fx0, fy0 - 14); g.stroke();
    const wv = Math.sin(t * 3) * 0.8;
    g.fillStyle = "#FF3B3B"; g.beginPath(); g.moveTo(fx0, fy0 - 14); g.quadraticCurveTo(fx0 + 4, fy0 - 13 + wv, fx0 + 8, fy0 - 11.5 + wv); g.lineTo(fx0, fy0 - 9); g.closePath(); g.fill();
    g.fillStyle = "#fff"; g.font = "900 3.2px Nunito, sans-serif"; g.textAlign = "center";
    g.fillText(String(ctx.state.holes.indexOf(hole) + 1 || ""), fx0 + 3.2, fy0 - 10.6 + wv * 0.5);
  }

  function drawBall(x, y, col, opts = {}) {
    const r = BALL * (opts.scale || 1);
    g.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath(); g.ellipse(x + 0.6, y + 0.9, r, r * 0.85, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    gr.addColorStop(0, "#fff"); gr.addColorStop(1, "#C9CDD6");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.strokeStyle = col; g.lineWidth = 0.9; g.beginPath(); g.arc(x, y, r - 0.45, 0, 7); g.stroke();
    g.globalAlpha = 1;
  }

  // ---------------- image
  function frame(now) {
    if (!alive) return;
    const s = ctx.state;
    if (!cache || cacheHole !== hole) { cache = buildCache(); cacheHole = hole; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(cache, 0, 0);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * ox, dpr * oy);
    const Ho = HOLES[hole];
    const t = now / 1000;
    // animation en cours
    let ap = null;
    if (anim) {
      const fi = Math.min(anim.i, anim.sim.frames.length - 1);
      const f = anim.sim.frames[fi];
      ap = f;
      anim.time = fi * 3 / 200;
      // sons des chocs
      if (!anim.done) {
        while (anim.hit < anim.sim.hits.length && anim.sim.hits[anim.hit][0] <= anim.time * 1000) { fx.wall(anim.sim.hits[anim.hit][1] / 60); anim.hit++; }
        anim.i++;
        if (anim.i >= anim.sim.frames.length) landed();
      }
    }
    const millA = anim ? millAngle(anim.last.sh.ph, anim.time || 0) : (OMEGA * t) % (2 * Math.PI);
    // balles posées
    const cur = s.order[s.cur];
    const mine = !anim && !queue.length && toAct(s).includes(ctx.me);
    for (const id of s.order) {
      if (dispFin[id] || !disp[id]) continue;
      if (anim && id === anim.last.id) continue;
      const p = disp[id];
      if (!anim && id === cur && !s.done) {
        const pr = 4.2 + Math.sin(t * 5) * 0.8;
        g.strokeStyle = colorOf(s, id); g.globalAlpha = 0.7; g.lineWidth = 0.8; g.beginPath(); g.arc(p[0], p[1], pr, 0, 7); g.stroke(); g.globalAlpha = 1;
      }
      drawBall(p[0], p[1], colorOf(s, id), { alpha: id === cur || anim ? 1 : 0.8 });
    }
    // visée
    if (mine && drag && drag.p > 0.01) {
      const p = disp[ctx.me];
      const col = drag.p < 0.5 ? "#7CFF8E" : drag.p < 0.8 ? "#FFD84D" : "#FF6B6B";
      // élastique vers l'arrière
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 0.8; g.setLineDash([1.2, 1.2]);
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0] - drag.dx * drag.p * 22, p[1] - drag.dy * drag.p * 22); g.stroke(); g.setLineDash([]);
      // direction du tir
      const L = 10 + drag.p * 46;
      const ex = p[0] + drag.dx * L, ey = p[1] + drag.dy * L;
      g.strokeStyle = col; g.lineWidth = 1.4; g.lineCap = "round"; g.setLineDash([2.4, 2]);
      g.beginPath(); g.moveTo(p[0] + drag.dx * 3.5, p[1] + drag.dy * 3.5); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
      g.fillStyle = col; g.beginPath(); g.moveTo(ex + drag.dx * 3, ey + drag.dy * 3); g.lineTo(ex - drag.dy * 2.2, ey + drag.dx * 2.2); g.lineTo(ex + drag.dy * 2.2, ey - drag.dx * 2.2); g.closePath(); g.fill();
    }
    if (ap) {
      // traînée
      const fr = anim.sim.frames, i0 = Math.max(0, Math.min(anim.i, fr.length) - 8);
      g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1.6; g.lineCap = "round"; g.beginPath();
      for (let i = i0; i < Math.min(anim.i, fr.length); i++) (i === i0 ? g.moveTo(fr[i][0], fr[i][1]) : g.lineTo(fr[i][0], fr[i][1]));
      g.stroke();
      const inCup = anim.sim.sunk && anim.i >= fr.length - 1;
      if (!inCup) drawBall(ap[0], ap[1], colorOf(s, anim.last.id), { alpha: anim.sim.water && anim.i >= fr.length - 2 ? 0.3 : 1 });
    }
    if (Ho.mill) drawMill(Ho.mill, millA);
    drawFlag(Ho, t);
    // jauge de force
    if (mine && drag) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const bx = W - 22, by = 16, bh = Math.min(170, H * 0.36);
      g.fillStyle = "rgba(0,0,0,.5)"; g.beginPath(); g.roundRect ? g.roundRect(bx - 6, by - 6, 20, bh + 30, 10) : g.rect(bx - 6, by - 6, 20, bh + 30); g.fill();
      const gr = g.createLinearGradient(0, by + bh, 0, by);
      gr.addColorStop(0, "#58CC02"); gr.addColorStop(0.55, "#FFC800"); gr.addColorStop(1, "#FF4B4B");
      g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(bx, by, 8, bh);
      g.fillStyle = gr; g.fillRect(bx, by + bh * (1 - drag.p), 8, bh * drag.p);
      g.fillStyle = "#fff"; g.font = "900 11px Nunito, sans-serif"; g.textAlign = "center";
      g.fillText(Math.round(drag.p * 100) + "%", bx + 4, by + bh + 18);
    }
    raf = requestAnimationFrame(frame);
  }

  // ---------------- lecture d'un coup
  function play(last) {
    if (last.hi !== hole) { hole = last.hi; }
    const sim = simulate(last.hi, last.from, last.sh, ctx.state.diff, true);
    anim = { last, sim, i: 0, hit: 0, time: 0 };
    fx.putt();
    hint.textContent = "";
  }
  function landed() {
    const last = anim.last, sim = anim.sim, s = ctx.state;
    const Ho = HOLES[last.hi];
    let txt = "", cls = "";
    if (sim.sunk) { fx.cup(); txt = resultWord(last.n, Ho.par); cls = last.n <= Ho.par ? " gold" : ""; if (last.n === 1) { ctx.sfx.win(); ctx.buzz([30, 40, 30]); } else if (last.n <= Ho.par) ctx.sfx.ok(); }
    else if (sim.water) { fx.splash(); txt = "Plouf ! +1"; cls = " bad"; ctx.buzz(30); }
    if (last.ev && last.ev.endsWith("max")) { txt = "Limite atteinte"; cls = " bad"; ctx.sfx.bad(); }
    disp[last.id] = [last.res.x, last.res.y];
    if (sim.sunk || (last.ev && last.ev.endsWith("max"))) dispFin[last.id] = true;
    if (txt) { big.textContent = txt; big.className = "g-minigolf-big show" + cls; }
    clearTimeout(bigTimer);
    const wait = txt ? 1100 : 350;
    bigTimer = setTimeout(() => {
      big.className = "g-minigolf-big";
      if (last.endHole && !s.done && !queue.length) {
        big.textContent = `Trou ${s.h + 1} : ${HOLES[holeOf(s)].name}`;
        big.className = "g-minigolf-big show small";
        setTimeout(() => { big.className = "g-minigolf-big small"; }, 1300);
      }
      anim = null;
      if (queue.length) { play(queue.shift()); return; }
      sync(); ui();
    }, wait);
    anim.i = sim.frames.length - 1; // reste sur la dernière image
    anim.done = true;
  }

  // ---------------- tir au doigt (lance-pierre)
  const rel = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const canShoot = () => !anim && !queue.length && !ctx.state.done && toAct(ctx.state).includes(ctx.me);
  canvas.addEventListener("pointerdown", (e) => {
    if (!canShoot()) return;
    const [x, y] = rel(e);
    drag = { x0: x, y0: y, dx: 0, dy: -1, p: 0 };
    canvas.setPointerCapture(e.pointerId);
    hint.textContent = "";
  });
  let lastTick = 0;
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const [x, y] = rel(e);
    const vx = drag.x0 - x, vy = drag.y0 - y, n = Math.hypot(vx, vy);
    if (n > 3) { drag.dx = vx / n; drag.dy = vy / n; }
    drag.p = Math.min(1, n / MAXDRAG);
    const tk = Math.floor(drag.p * 10);
    if (tk !== lastTick) { lastTick = tk; fx.tick(); }
  });
  canvas.addEventListener("pointerup", () => {
    const d = drag; drag = null;
    if (!d || !canShoot()) return;
    if (d.p < 0.05) { ui(); return; }
    const ph = (((OMEGA * performance.now()) / 1000) / (2 * Math.PI)) % 1;
    ctx.act({ type: "shot", dx: Math.round(d.dx * 1e5) / 1e5, dy: Math.round(d.dy * 1e5) / 1e5, p: Math.round(d.p * 1e4) / 1e4, ph: Math.round(ph * 1e4) / 1e4 });
  });
  canvas.addEventListener("pointercancel", () => { drag = null; });

  // ---------------- textes et carte de score
  function ui() {
    const s = ctx.state;
    const mine = canShoot();
    const cur = s.order[s.cur];
    const Ho = HOLES[holeOf(s)];
    info.className = "turnmsg" + (mine ? " me" : "");
    info.textContent = s.done ? "Partie terminée" : mine ? `À toi ! Coup n°${s.cnt[cur] + 1}` : `${nameOf(ctx, cur)} joue (coup n°${s.cnt[cur] + 1})`;
    head.replaceChildren(
      h("span", { class: "g-minigolf-hole" }, `Trou ${Math.min(s.h + 1, s.holes.length)}/${s.holes.length}`),
      h("span", { class: "g-minigolf-name" }, Ho.name),
      h("span", { class: "g-minigolf-par" }, `Par ${Ho.par}`),
      h("span", { class: "g-minigolf-lim" }, `max ${s.lim}`));
    hint.textContent = mine ? "Tire vers l'arrière n'importe où sur le terrain, puis relâche." : "";
    drawCard();
  }
  function drawCard() {
    const s = ctx.state;
    const cur = s.order[s.cur];
    card.replaceChildren(h("div", { class: "g-minigolf-table" },
      h("div", { class: "g-minigolf-row head" }, h("span", { class: "g-minigolf-nm" }, "Par"),
        s.holes.map((hi, i) => h("span", { class: "g-minigolf-c" + (i === s.h && !s.done ? " cur" : "") }, HOLES[hi].par)),
        h("span", { class: "g-minigolf-tot" }, s.holes.reduce((a, hi) => a + HOLES[hi].par, 0))),
      s.order.map((id) => h("div", { class: "g-minigolf-row" + (id === cur && !s.done ? " cur" : ""), style: { "--c": colorOf(s, id) } },
        h("span", { class: "g-minigolf-nm" }, nameOf(ctx, id)),
        s.holes.map((hi, i) => {
          const v = s.sc[id][i];
          const live = i === s.h && v == null && !s.done && s.cnt[id] > 0;
          const d = v != null ? v - HOLES[hi].par : 0;
          return h("span", { class: "g-minigolf-c" + (v != null ? (d < 0 ? " under" : d > 0 ? " over" : " par") : "") + (live ? " live" : "") }, v != null ? v : live ? s.cnt[id] : "");
        }),
        h("span", { class: "g-minigolf-tot" }, total(s, id))))));
  }

  function update(c) {
    const prev = ctx.state;
    ctx = c;
    const s = c.state;
    if (s.last && s.last.seq !== seenSeq) {
      seenSeq = s.last.seq;
      if (!(prev && prev.last && prev.last.seq === s.last.seq)) {
        if (anim || queue.length) queue.push(s.last); else play(s.last);
      }
    }
    if (!anim && !queue.length) { sync(); ui(); } else drawCard();
  }
  seenSeq = ctx0.state.last ? ctx0.state.last.seq : 0;
  ui();
  raf = requestAnimationFrame(frame);
  return { update, destroy() { alive = false; cancelAnimationFrame(raf); clearTimeout(bigTimer); ro.disconnect(); } };
}
