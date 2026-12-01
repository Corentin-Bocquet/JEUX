import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { castRay } from "../games/lib/physique2d.js";
import { makeCanvas, playFrames, knocksAt, powerColor, rr } from "../games/lib/physique2d_vue.js";
import {
  toAct, worldOf, simulateShot, legalTargets, placeOk, ownPotted, remaining, groupOfBall,
  BALL_R, VMAX, HEAD, FOOT, POCKETS, JAWS, CORNER, SIDE, TABLE,
} from "../games/billard.js";

const M = 0.075; // largeur des bandes en bois (unités de table)
const COL = { 1: "#F6C21B", 2: "#1F4FD8", 3: "#E02424", 4: "#7A3FE0", 5: "#F97316", 6: "#14843F", 7: "#8C1C24", 8: "#111318" };
const colOf = (n) => COL[n > 8 ? n - 8 : n];
const GNAME = { pleines: "Pleines", rayees: "Rayées" };

export const scoreOf = (s, id) => (s.target > 1 ? s.wins[id] : ownPotted(s, id));
export const scoreLabel = (score, s, id) => {
  if (s.target > 1) return `${score} manche${score > 1 ? "s" : ""}`;
  const n = ownPotted(s, id);
  return `${n} bille${n > 1 ? "s" : ""} empochée${n > 1 ? "s" : ""}`;
};

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-billard" });
  const info = h("div", { class: "turnmsg" });
  const hud = h("div", { class: "g-billard-hud" });
  const canvas = h("canvas", { class: "g-billard-canvas", "aria-label": "Table de billard" });
  const fill = h("div", { class: "g-billard-fill" });
  const butt = h("div", { class: "g-billard-butt" });
  const power = h("div", { class: "g-billard-power", "aria-label": "Puissance : tire vers le bas puis lâche" },
    h("div", { class: "g-billard-plabel" }, "Tire", h("b", null, "↓")), h("div", { class: "g-billard-track" }, fill, butt));
  const big = h("div", { class: "g-billard-big" });
  const stage = h("div", { class: "g-billard-stage" }, h("div", { class: "g-billard-tablewrap" }, canvas, big), power);
  const left = h("button", { class: "g-billard-fine", "aria-label": "Viser un peu à gauche" }, "⟲");
  const right = h("button", { class: "g-billard-fine", "aria-label": "Viser un peu à droite" }, "⟳");
  const hint = h("div", { class: "g-billard-hint" });
  const ctrl = h("div", { class: "g-billard-ctrl" }, left, hint, right);
  el.append(info, hud, stage, ctrl);
  root.append(el);
  const cv = makeCanvas(root, el, canvas, (TABLE.h + 2 * M) / (TABLE.w + 2 * M), { maxW: 430, reserve: 66 });
  const g = cv.g;
  const ro = new ResizeObserver(() => { cv.fit(); power.style.height = cv.size.H + "px"; paint(); });
  ro.observe(root);
  power.style.height = cv.size.H + "px";

  // ---------------- repère : table -> pixels
  const k = () => cv.size.W / (TABLE.w + 2 * M);
  const X = (x) => (x + M) * k();
  const Y = (y) => (y + M) * k();
  const toWorld = (px, py) => [px / k() - M, py / k() - M];

  // ---------------- état d'affichage
  let aim = -Math.PI / 2, pull = 0, place = null, placing = false, anim = null, queue = [], seen = 0, popT = 0, lastTurnKey = "";
  let view = null, dead = false; // { pos: [[x,y,vis,scale]], cue: {dir, off} }

  const mine = () => !ctx.state.done && toAct(ctx.state).includes(ctx.me) && !anim && !queue.length;
  const cuePos = () => {
    const s = ctx.state;
    if (s.inHand) return place || defaultPlace();
    return [s.balls[0][0], s.balls[0][1]];
  };
  function defaultPlace() {
    const s = ctx.state;
    const tries = [[s.balls[0][0], s.balls[0][1]], [0.5, TABLE.h * 0.82], [0.3, TABLE.h * 0.82], [0.7, TABLE.h * 0.82], [0.5, TABLE.h * 0.9]];
    for (const [x, y] of tries) if (placeOk(s, x, y)) return [x, y];
    for (let i = 0; i < 200; i++) { const x = 0.08 + (i % 10) * 0.093, y = TABLE.h - 0.08 - Math.floor(i / 10) * 0.08; if (placeOk(s, x, y)) return [x, y]; }
    return [0.5, TABLE.h * 0.82];
  }
  function aimAtBest() {
    // vise par défaut la bille légale la plus proche
    const s = ctx.state, me = ctx.me;
    const [cx, cy] = cuePos();
    let best = null, bd = 1e9;
    for (const n of legalTargets(s, me)) {
      const [x, y] = s.balls[n];
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) aim = Math.atan2(best[1] - cy, best[0] - cx);
  }

  // ---------------- dessin
  function drawTable() {
    const W = cv.size.W, H = cv.size.H, kk = k();
    g.clearRect(0, 0, W, H);
    // cadre en bois
    const wood = g.createLinearGradient(0, 0, W, H);
    wood.addColorStop(0, "#6B3A1A"); wood.addColorStop(0.5, "#8A4F24"); wood.addColorStop(1, "#5A2F14");
    g.fillStyle = wood; rr(g, 0, 0, W, H, kk * 0.06); g.fill();
    g.strokeStyle = "rgba(255,220,170,.25)"; g.lineWidth = 2; rr(g, 3, 3, W - 6, H - 6, kk * 0.05); g.stroke();
    // tapis
    const fx0 = X(-0.03), fy0 = Y(-0.03), fw = (TABLE.w + 0.06) * kk, fh = (TABLE.h + 0.06) * kk;
    g.fillStyle = "#0C4D2A"; g.fillRect(fx0, fy0, fw, fh);
    const felt = g.createRadialGradient(X(0.5), Y(TABLE.h / 2), kk * 0.1, X(0.5), Y(TABLE.h / 2), kk * 1.2);
    felt.addColorStop(0, "#1E9A55"); felt.addColorStop(1, "#11683A");
    g.fillStyle = felt; g.fillRect(X(0), Y(0), TABLE.w * kk, TABLE.h * kk);
    // bandes (coussins) : bords foncés avec ouvertures aux poches
    g.fillStyle = "#0E5A31";
    const cw = 0.03 * kk;
    const segH = (y, a, b, up) => { g.beginPath(); g.moveTo(X(a), Y(y)); g.lineTo(X(b), Y(y)); g.lineTo(X(b) - cw * 0.6, Y(y) + (up ? -cw : cw)); g.lineTo(X(a) + cw * 0.6, Y(y) + (up ? -cw : cw)); g.closePath(); g.fill(); };
    const segV = (x, a, b, lf) => { g.beginPath(); g.moveTo(X(x), Y(a)); g.lineTo(X(x), Y(b)); g.lineTo(X(x) + (lf ? -cw : cw), Y(b) - cw * 0.6); g.lineTo(X(x) + (lf ? -cw : cw), Y(a) + cw * 0.6); g.closePath(); g.fill(); };
    segH(0, CORNER, TABLE.w - CORNER, true); segH(TABLE.h, CORNER, TABLE.w - CORNER, false);
    segV(0, CORNER, TABLE.h / 2 - SIDE, true); segV(0, TABLE.h / 2 + SIDE, TABLE.h - CORNER, true);
    segV(TABLE.w, CORNER, TABLE.h / 2 - SIDE, false); segV(TABLE.w, TABLE.h / 2 + SIDE, TABLE.h - CORNER, false);
    // poches
    POCKETS.forEach((p, i) => {
      const r = (i === 2 || i === 3 ? 0.056 : 0.062) * kk;
      const gr = g.createRadialGradient(X(p.x), Y(p.y), r * 0.2, X(p.x), Y(p.y), r);
      gr.addColorStop(0, "#000"); gr.addColorStop(1, "#1A1A1A");
      g.fillStyle = gr; g.beginPath(); g.arc(X(p.x), Y(p.y), r, 0, 7); g.fill();
      g.strokeStyle = "rgba(200,170,90,.55)"; g.lineWidth = Math.max(1.5, kk * 0.008); g.stroke();
    });
    g.fillStyle = "#C9A45C";
    JAWS.forEach(([x, y]) => { g.beginPath(); g.arc(X(x), Y(y), 0.012 * kk, 0, 7); g.fill(); });
    // mouches (losanges nacrés) sur le bois
    g.fillStyle = "rgba(255,245,220,.85)";
    const dia = (x, y) => { const s = kk * 0.011; g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x, y + s); g.lineTo(x - s, y); g.closePath(); g.fill(); };
    for (const t of [0.25, 0.5, 0.75]) { dia(X(t), Y(-M * 0.55)); dia(X(t), Y(TABLE.h + M * 0.55)); }
    for (const t of [1, 2, 3, 5, 6, 7]) { dia(X(-M * 0.55), Y((t / 8) * TABLE.h)); dia(X(TABLE.w + M * 0.55), Y((t / 8) * TABLE.h)); }
    // ligne de tête et point du triangle
    const s = ctx.state;
    g.strokeStyle = s.kitchen ? "rgba(255,255,255,.45)" : "rgba(255,255,255,.12)"; g.lineWidth = 1.5; g.setLineDash([5, 6]);
    g.beginPath(); g.moveTo(X(0), Y(HEAD)); g.lineTo(X(TABLE.w), Y(HEAD)); g.stroke(); g.setLineDash([]);
    g.fillStyle = "rgba(255,255,255,.25)"; g.beginPath(); g.arc(X(FOOT[0]), Y(FOOT[1]), 2.5, 0, 7); g.fill();
  }

  function drawBall(n, x, y, scale = 1, glow = 0) {
    const kk = k(), r = BALL_R * kk * scale, cx = X(x), cy = Y(y);
    if (r < 0.5) return;
    g.fillStyle = "rgba(0,0,0,.32)"; g.beginPath(); g.ellipse(cx + r * 0.22, cy + r * 0.3, r, r * 0.92, 0, 0, 7); g.fill();
    if (glow) { g.strokeStyle = `rgba(255,236,120,${0.5 + 0.4 * glow})`; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, r + 3.5, 0, 7); g.stroke(); }
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
    if (n === 0) { g.fillStyle = "#F7F5EE"; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
    else if (n > 8) {
      g.fillStyle = "#F7F5EE"; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
      g.fillStyle = colOf(n); g.fillRect(cx - r, cy - r * 0.56, 2 * r, r * 1.12);
    } else { g.fillStyle = colOf(n); g.fillRect(cx - r, cy - r, 2 * r, 2 * r); }
    if (n > 0 && r >= 5) {
      g.fillStyle = "#FBFAF5"; g.beginPath(); g.arc(cx, cy, r * 0.5, 0, 7); g.fill();
      g.fillStyle = "#1A1A1A"; g.font = `800 ${Math.round(r * 0.72)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(String(n), cx, cy + r * 0.04);
    }
    const sh = g.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.05, cx, cy, r * 1.05);
    sh.addColorStop(0, "rgba(255,255,255,.75)"); sh.addColorStop(0.25, "rgba(255,255,255,.08)"); sh.addColorStop(0.75, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.38)");
    g.fillStyle = sh; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    g.restore();
  }

  function drawCue(cx, cy, dir, off, alpha = 1) {
    // queue : pointe bleue, virole blanche, fût clair puis talon foncé
    const kk = k(), ux = Math.cos(dir), uy = Math.sin(dir);
    const d0 = (BALL_R + 0.012 + off) * kk, L = 1.15 * kk;
    const ax = X(cx) - ux * d0, ay = Y(cy) - uy * d0, bx = ax - ux * L, by = ay - uy * L;
    const px = -uy, py = ux, w0 = 0.0065 * kk, w1 = 0.014 * kk;
    g.save(); g.globalAlpha = alpha;
    g.fillStyle = "rgba(0,0,0,.3)";
    g.beginPath(); g.moveTo(ax + px * w0 + 4, ay + py * w0 + 6); g.lineTo(bx + px * w1 + 4, by + py * w1 + 6); g.lineTo(bx - px * w1 + 4, by - py * w1 + 6); g.lineTo(ax - px * w0 + 4, ay - py * w0 + 6); g.fill();
    const gr = g.createLinearGradient(ax, ay, bx, by);
    gr.addColorStop(0, "#3B82F6"); gr.addColorStop(0.012, "#3B82F6"); gr.addColorStop(0.013, "#F5F1E6"); gr.addColorStop(0.03, "#F5F1E6");
    gr.addColorStop(0.031, "#E9C88E"); gr.addColorStop(0.55, "#D6A866"); gr.addColorStop(0.56, "#1B1B1F"); gr.addColorStop(0.6, "#1B1B1F");
    gr.addColorStop(0.61, "#5B2A12"); gr.addColorStop(1, "#2E140A");
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(ax + px * w0, ay + py * w0); g.lineTo(bx + px * w1, by + py * w1); g.lineTo(bx - px * w1, by - py * w1); g.lineTo(ax - px * w0, ay - py * w0); g.closePath(); g.fill();
    g.strokeStyle = "rgba(255,255,255,.25)"; g.lineWidth = 1; g.beginPath(); g.moveTo(ax + px * w0 * 0.4, ay + py * w0 * 0.4); g.lineTo(bx + px * w1 * 0.4, by + py * w1 * 0.4); g.stroke();
    g.restore();
  }

  function drawAim(cx, cy) {
    const s = ctx.state;
    const ux = Math.cos(aim), uy = Math.sin(aim), kk = k();
    const bodies = s.balls.map((b, i) => ({ x: i === 0 ? cx : b[0], y: i === 0 ? cy : b[1], r: BALL_R, out: i === 0 ? 0 : b[2] }));
    const world = worldOf(s);
    if (s.aid === "aucune") {
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2; g.setLineDash([4, 6]);
      g.beginPath(); g.moveTo(X(cx + ux * BALL_R * 1.5), Y(cy + uy * BALL_R * 1.5)); g.lineTo(X(cx + ux * 0.16), Y(cy + uy * 0.16)); g.stroke(); g.setLineDash([]);
      return;
    }
    const hit = castRay(world, bodies, 0, ux, uy, 4);
    const legal = legalTargets(s, ctx.me);
    const bad = hit.kind === "body" && !legal.includes(hit.j);
    g.lineCap = "round";
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X(cx), Y(cy)); g.lineTo(X(hit.x), Y(hit.y)); g.stroke();
    // bille fantôme
    g.strokeStyle = bad ? "rgba(255,80,80,.95)" : "rgba(255,255,255,.9)"; g.lineWidth = 2;
    g.beginPath(); g.arc(X(hit.x), Y(hit.y), BALL_R * kk, 0, 7); g.stroke();
    if (bad) {
      const r = BALL_R * kk * 0.55;
      g.beginPath(); g.moveTo(X(hit.x) - r, Y(hit.y) - r); g.lineTo(X(hit.x) + r, Y(hit.y) + r); g.moveTo(X(hit.x) + r, Y(hit.y) - r); g.lineTo(X(hit.x) - r, Y(hit.y) + r); g.stroke();
    }
    if (s.aid !== "longue") return;
    if (hit.kind === "body") {
      const o = bodies[hit.j];
      const nx = o.x - hit.x, ny = o.y - hit.y, nl = Math.sqrt(nx * nx + ny * ny) || 1;
      const ex = nx / nl, ey = ny / nl, cos = ux * ex + uy * ey;
      // direction de la bille visée
      g.strokeStyle = bad ? "rgba(255,80,80,.7)" : "rgba(255,236,120,.95)"; g.lineWidth = 2.5;
      const L1 = 0.12 + 0.45 * cos;
      g.beginPath(); g.moveTo(X(o.x), Y(o.y)); g.lineTo(X(o.x + ex * L1), Y(o.y + ey * L1)); g.stroke();
      // déviation de la blanche
      const tx = ux - cos * ex, ty = uy - cos * ey;
      g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 1.5; g.setLineDash([3, 5]);
      const L2 = 0.3 * Math.sqrt(tx * tx + ty * ty);
      g.beginPath(); g.moveTo(X(hit.x), Y(hit.y)); g.lineTo(X(hit.x + tx * L2 * 1.0), Y(hit.y + ty * L2 * 1.0)); g.stroke(); g.setLineDash([]);
    } else if (hit.kind === "wall" || hit.kind === "post") {
      // premier rebond sur la bande
      const dn = ux * hit.nx + uy * hit.ny;
      const rx = ux - 2 * dn * hit.nx, ry = uy - 2 * dn * hit.ny;
      const b2 = bodies.map((b) => ({ ...b }));
      b2[0].x = hit.x; b2[0].y = hit.y;
      const hit2 = castRay(world, b2, 0, rx, ry, 4);
      g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 1.5; g.setLineDash([5, 5]);
      g.beginPath(); g.moveTo(X(hit.x), Y(hit.y)); g.lineTo(X(hit2.x), Y(hit2.y)); g.stroke(); g.setLineDash([]);
      if (hit2.kind === "body") { g.beginPath(); g.arc(X(hit2.x), Y(hit2.y), BALL_R * kk, 0, 7); g.stroke(); }
    }
  }

  function paint() {
    const s = ctx.state;
    drawTable();
    const kk = k();
    if (anim && view) {
      view.pos.forEach((p, n) => { if (p[2]) drawBall(n, p[0], p[1], p[3]); });
      if (view.cue) drawCue(view.cue.x, view.cue.y, view.cue.dir, view.cue.off, view.cue.alpha);
      return;
    }
    const me = mine();
    const legal = me ? legalTargets(s, ctx.me) : [];
    const t = performance.now() / 400;
    for (let n = 1; n < 16; n++) {
      const b = s.balls[n];
      if (!b[2]) drawBall(n, b[0], b[1], 1, me && legal.includes(n) && legal.length <= 7 ? (Math.sin(t) + 1) / 2 : 0);
    }
    if (s.done) { if (!s.balls[0][2]) drawBall(0, s.balls[0][0], s.balls[0][1]); return; }
    const [cx, cy] = cuePos();
    const showCue = !s.balls[0][2] || s.inHand;
    if (!showCue) return;
    if (s.inHand && me) {
      const ok = placeOk(s, cx, cy);
      g.strokeStyle = ok ? "rgba(120,255,170,.9)" : "rgba(255,90,90,.95)"; g.lineWidth = 2.5; g.setLineDash([4, 4]);
      g.beginPath(); g.arc(X(cx), Y(cy), BALL_R * kk + 7 + Math.sin(t * 1.5) * 1.5, 0, 7); g.stroke(); g.setLineDash([]);
    }
    if (me && !placing) drawAim(cx, cy);
    drawBall(0, cx, cy);
    if (me && !placing) drawCue(cx, cy, aim, pull * 0.22);
  }

  // ---------------- animation d'un coup
  function play(last) {
    const s = ctx.state;
    const st = { balls: last.before, cloth: s.cloth };
    const rec = simulateShot(st, { vx: last.shot.vx, vy: last.shot.vy }, true);
    const n = rec.frames.length;
    const potAt = {};
    rec.ev.pots.forEach((p) => (potAt[p.i] = p));
    const dir = Math.atan2(last.shot.vy, last.shot.vx);
    const sp = Math.sqrt(last.shot.vx ** 2 + last.shot.vy ** 2) / VMAX;
    const [cx, cy] = last.before[0];
    const posAt = (i) => {
      const f = rec.frames[i];
      return last.before.map((b, k2) => {
        if (b[2]) return [0, 0, 0, 0];
        const p = potAt[k2];
        if (p && i >= p.f) {
          // la bille plonge dans la poche
          const q = POCKETS[p.p], tt = Math.min(1, (i - p.f) / 10);
          return [f[2 * k2] + (q.x - f[2 * k2]) * tt, f[2 * k2 + 1] + (q.y - f[2 * k2 + 1]) * tt, tt < 1 ? 1 : 0, 1 - tt * 0.45];
        }
        return [f[2 * k2], f[2 * k2 + 1], 1, 1];
      });
    };
    anim = { last };
    view = { pos: posAt(0), cue: { x: cx, y: cy, dir, off: 0.03, alpha: 1 } };
    let potSfx = 0;
    anim.player = playFrames(n, (i) => {
      view.pos = posAt(i);
      const ft = i / 60;
      view.cue = ft < 0.25 ? { x: cx, y: cy, dir, off: Math.max(-0.008, -0.02 + ft * 0.2), alpha: 1 - ft * 4 } : null;
      knocksAt(rec.ev.knocks, i);
      for (const p of rec.ev.pots) if (p.f === i && potSfx < 4) { potSfx++; ctx.sfx.card(); }
      paint();
    }, () => finish(last), {
      pre: 420,
      preDraw: (t) => { view.cue = { x: cx, y: cy, dir, off: t < 0.75 ? 0.03 + 0.16 * sp * (t / 0.75) : (0.03 + 0.16 * sp) * (1 - (t - 0.75) / 0.25), alpha: 1 }; paint(); },
    });
  }
  function finish(last) {
    if (dead) return;
    const who = last.by === ctx.me ? "Tu" : nameOf(ctx, last.by);
    let msg = "", cls = "";
    if (last.win) {
      const w = last.win === ctx.me ? "Tu gagnes" : `${nameOf(ctx, last.win)} gagne`;
      msg = last.win === last.by ? `${w} la manche !` : `La 8 tombe trop tôt : ${w.toLowerCase()} la manche`;
      cls = last.win === ctx.me ? " gold" : " red";
      if (last.win === ctx.me) ctx.sfx.win(); else ctx.sfx.bad();
    } else if (last.foul) { msg = "Faute ! " + last.foul; cls = " red"; ctx.sfx.bad(); }
    else if (last.assign) { msg = `${who === "Tu" ? "Tu as" : who + " a"} les ${GNAME[last.assign].toLowerCase()} !`; cls = " gold"; ctx.sfx.ok(); }
    else if (last.outcome === "continue") { msg = who === "Tu" ? "Bien joué, rejoue !" : `${who} rejoue`; ctx.sfx.coin(); }
    else if (last.potted.includes(8) && last.brk) { msg = "La 8 revient sur son point"; }
    const next = () => {
      anim = null; view = null;
      if (queue.length) { play(queue.shift()); return; }
      if (mine()) { pull = 0; place = null; aimAtBest(); }
      ui(); paint();
    };
    if (msg && !queue.length) {
      big.textContent = msg; big.className = "g-billard-big show" + cls;
      clearTimeout(popT);
      popT = setTimeout(() => { big.className = "g-billard-big"; next(); }, last.win ? 1800 : 1200);
    } else next();
  }

  // ---------------- gestes sur la table : viser, poser la blanche
  let drag = null;
  const rel = (e) => { const r = canvas.getBoundingClientRect(); return toWorld(e.clientX - r.left, e.clientY - r.top); };
  canvas.addEventListener("pointerdown", (e) => {
    if (!mine()) return;
    const [x, y] = rel(e);
    const s = ctx.state;
    const [cx, cy] = cuePos();
    drag = { id: e.pointerId };
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    if (s.inHand && (x - cx) ** 2 + (y - cy) ** 2 < 0.1 * 0.1) { placing = true; drag.place = true; drag.off = [cx - x, cy - y]; }
    else aim = Math.atan2(y - cy, x - cx);
    paint();
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = rel(e);
    if (drag.place) {
      const nx = Math.max(BALL_R, Math.min(TABLE.w - BALL_R, x + drag.off[0]));
      const ny = Math.max(ctx.state.kitchen ? HEAD : BALL_R, Math.min(TABLE.h - BALL_R, y + drag.off[1]));
      place = [Math.round(nx * 1e4) / 1e4, Math.round(ny * 1e4) / 1e4];
    } else {
      const [cx, cy] = cuePos();
      if ((x - cx) ** 2 + (y - cy) ** 2 > 0.0004) aim = Math.atan2(y - cy, x - cx);
    }
    paint();
  });
  const endDrag = () => { if (!drag) return; drag = null; placing = false; if (mine() && ctx.state.inHand) aimAtBest(); ui(); paint(); };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // réglage fin de la visée (appui long = répété)
  const fine = (btn, d) => {
    let t = 0, n = 0;
    const stop = () => { clearInterval(t); t = 0; };
    btn.addEventListener("pointerdown", (e) => {
      if (!mine()) return;
      e.preventDefault(); n = 0;
      aim += d; paint();
      t = setInterval(() => { n++; aim += d * (n > 12 ? 4 : 1); paint(); }, 70);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => btn.addEventListener(ev, stop));
  };
  fine(left, -0.0022); fine(right, 0.0022);

  // ---------------- jauge de puissance : tirer vers le bas puis lâcher
  let pdrag = null;
  power.addEventListener("pointerdown", (e) => {
    if (!mine()) return;
    const s = ctx.state;
    if (s.inHand && !placeOk(s, ...cuePos())) { ctx.toast("Pose d'abord la blanche sur une place libre"); return; }
    pdrag = { id: e.pointerId, y0: e.clientY };
    try { power.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });
  power.addEventListener("pointermove", (e) => {
    if (!pdrag || e.pointerId !== pdrag.id) return;
    const span = Math.max(120, power.clientHeight * 0.75);
    pull = Math.max(0, Math.min(1, (e.clientY - pdrag.y0) / span));
    setPower(); paint();
  });
  const release = (e, cancel) => {
    if (!pdrag) return;
    pdrag = null;
    const p = pull;
    if (cancel || p < 0.03 || !mine()) { pull = 0; setPower(); paint(); return; }
    const speed = 0.12 + Math.pow(p, 1.2) * (VMAX - 0.12);
    const a = { type: "shot", vx: Math.cos(aim) * speed, vy: Math.sin(aim) * speed };
    if (ctx.state.inHand) { const [x, y] = cuePos(); a.x = x; a.y = y; }
    pull = 0; setPower();
    ctx.act(a);
  };
  power.addEventListener("pointerup", (e) => release(e, false));
  power.addEventListener("pointercancel", (e) => release(e, true));
  function setPower() {
    fill.style.height = Math.round(pull * 100) + "%";
    fill.style.background = powerColor(pull);
    butt.style.transform = `translateY(${Math.round(pull * (power.clientHeight * 0.62))}px)`;
  }

  // ---------------- textes
  function chip(id) {
    const s = ctx.state;
    const grp = s.groups[id];
    const balls = grp ? (grp === "pleines" ? [1, 2, 3, 4, 5, 6, 7] : [9, 10, 11, 12, 13, 14, 15]) : [];
    const turn = !s.done && s.order[s.cur] === id;
    const left = grp ? remaining(s, grp) : 7;
    return h("div", { class: "g-billard-chip" + (turn ? " on" : "") + (id === ctx.me ? " me" : "") },
      h("div", { class: "g-billard-who" }, h("b", null, id === ctx.me ? "Toi" : nameOf(ctx, id)),
        h("span", { class: "g-billard-grp" }, grp ? (left ? GNAME[grp] : "La 8 !") : "Ouverte"),
        s.target > 1 ? h("span", { class: "g-billard-wins" }, "●".repeat(s.wins[id]) + "○".repeat(Math.max(0, s.target - s.wins[id]))) : null),
      h("div", { class: "g-billard-mini" }, grp
        ? (left ? balls.map((n) => h("i", { class: s.balls[n][2] ? "gone" : n > 8 ? "st" : "", style: { "--c": colOf(n) } })) : [h("i", { style: { "--c": "#111318" }, class: "eight" })])
        : [h("i", { style: { "--c": colOf(1) } }), h("span", null, "ou"), h("i", { class: "st", style: { "--c": colOf(11) } })]));
  }
  function ui() {
    const s = ctx.state;
    const me = mine();
    const cur = s.order[s.cur];
    info.className = "turnmsg" + (me ? " me" : "");
    if (s.done) info.textContent = "Partie terminée";
    else if (me) {
      const lg = legalTargets(s, ctx.me);
      info.textContent = s.brk ? "À toi de casser !" : s.inHand ? "Bille en main : à toi !" : lg.length === 1 && lg[0] === 8 ? "À toi : empoche la 8 !" : `À toi : touche d'abord ${s.groups[ctx.me] ? "tes " + GNAME[s.groups[ctx.me]].toLowerCase() : "une bille (pas la 8)"}`;
    } else info.textContent = anim ? (anim.last.by === ctx.me ? "Ton coup…" : `${nameOf(ctx, anim.last.by)} joue…`) : `${nameOf(ctx, cur)} ${s.brk ? "va casser…" : "vise…"}`;
    if (s.target > 1 && !s.done) info.textContent += ` · Manche ${s.rackNo}`;
    hud.replaceChildren(...s.order.map(chip));
    hint.textContent = me
      ? (s.inHand ? (s.kitchen ? "Glisse la blanche derrière la ligne, vise, puis tire la jauge." : "Glisse la blanche où tu veux, vise, puis tire la jauge.") : "Touche la table pour viser, puis tire la jauge vers le bas et lâche.")
      : "";
    el.classList.toggle("my-turn", me);
  }

  // petite pulsation des billes à toucher
  let pulseRaf = 0;
  const pulse = () => { if (mine() && !drag && !pdrag) paint(); pulseRaf = setTimeout(() => requestAnimationFrame(pulse), 60); };
  pulse();

  function update(c) {
    ctx = c;
    const s = c.state;
    if (s.last && s.last.seq !== seen) {
      seen = s.last.seq;
      queue.push(s.last);
      if (anim) { anim.player && anim.player.skip(); }
      else { clearTimeout(popT); big.className = "g-billard-big"; play(queue.shift()); }
    }
    const key = s.seq + ":" + s.cur;
    if (key !== lastTurnKey) { lastTurnKey = key; if (mine()) { place = null; pull = 0; aimAtBest(); } }
    ui(); if (!anim) paint();
  }
  seen = ctx0.state.last ? ctx0.state.last.seq : 0;
  if (mine()) aimAtBest();
  ui(); paint();
  return { update, destroy() { dead = true; ro.disconnect(); clearTimeout(popT); clearTimeout(pulseRaf); if (anim && anim.player) { anim.player.skip(); } } };
}
