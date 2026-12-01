import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { castRay } from "../games/lib/physique2d.js";
import { makeCanvas, playFrames, knocksAt, slingshot, powerColor } from "../games/lib/physique2d_vue.js";
import { toAct, worldOf, simulateShot, goalW, hasGuards, halfOf, GUARD_Y, RINK, PUCK_R, MALLET_R, VMAX } from "../games/airhockey.js";

const MX = 0.06, MY = 0.1;
const PULL_MAX = 0.32;
const CYAN = "#22D3EE", PINK = "#F472B6";

export const scoreOf = (s, id) => s.score[id];
export const scoreLabel = (score) => `${score} point${score > 1 ? "s" : ""}`;

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-airhockey" });
  const info = h("div", { class: "turnmsg" });
  const board = h("div", { class: "g-airhockey-board" });
  const canvas = h("canvas", { class: "g-airhockey-canvas", "aria-label": "Table d'air hockey" });
  const big = h("div", { class: "g-airhockey-big" });
  const stage = h("div", { class: "g-airhockey-stage" }, canvas, big);
  const hint = h("div", { class: "g-airhockey-hint" });
  el.append(info, board, stage, hint);
  root.append(el);
  const cv = makeCanvas(root, el, canvas, (RINK.h + 2 * MY) / (RINK.w + 2 * MX), { maxW: 440, reserve: 70 });
  const g = cv.g;
  const ro = new ResizeObserver(() => { cv.fit(); paint(); });
  ro.observe(root);

  const myTeam = () => { const i = ctx.state.order.indexOf(ctx.me); return i < 0 ? 0 : i; };
  const flip = () => myTeam() === 1;
  const k = () => cv.size.W / (RINK.w + 2 * MX);
  const X = (x) => ((flip() ? RINK.w - x : x) + MX) * k();
  const Y = (y) => ((flip() ? RINK.h - y : y) + MY) * k();
  const colOf = (team) => (team === myTeam() ? CYAN : PINK);

  let anim = null, queue = [], seen = 0, aimSt = null, view = null, popT = 0, dead = false;
  const mine = () => !ctx.state.done && toAct(ctx.state).includes(ctx.me) && !anim && !queue.length;

  function glowLine(fn, color, w) {
    g.save(); g.strokeStyle = color; g.shadowColor = color; g.shadowBlur = 14; g.lineWidth = w; fn(); g.stroke(); g.restore();
  }
  function drawRink() {
    const W = cv.size.W, H = cv.size.H, kk = k();
    g.fillStyle = "#050816"; g.fillRect(0, 0, W, H);
    const x0 = X(0), x1 = X(RINK.w), y0 = Math.min(Y(0), Y(RINK.h)), y1 = Math.max(Y(0), Y(RINK.h));
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1);
    const bg = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, H * 0.7);
    bg.addColorStop(0, "#14204A"); bg.addColorStop(1, "#0A1030");
    g.fillStyle = bg; g.fillRect(xa, y0, xb - xa, y1 - y0);
    // trous d'air
    g.fillStyle = "rgba(160,200,255,.09)";
    const step = 0.07 * kk;
    for (let x = xa + step / 2; x < xb; x += step) for (let y = y0 + step / 2; y < y1; y += step) g.fillRect(x - 1, y - 1, 2, 2);
    // moitiés teintées
    // ma moitié (toujours en bas de l'écran) légèrement teintée
    const mid = Y(RINK.h / 2);
    g.fillStyle = "rgba(34,211,238,.06)"; g.fillRect(xa, mid, xb - xa, y1 - mid);
    // lignes néon
    glowLine(() => { g.beginPath(); g.moveTo(xa, mid); g.lineTo(xb, mid); }, "rgba(244,114,182,.9)", 2.5);
    glowLine(() => { g.beginPath(); g.arc(W / 2, mid, 0.15 * kk, 0, 7); }, "rgba(244,114,182,.75)", 2);
    glowLine(() => { g.beginPath(); g.arc(W / 2, mid, 4, 0, 7); }, "rgba(244,114,182,.9)", 2);
    // zones de but
    for (const yy of [0, RINK.h]) glowLine(() => { g.beginPath(); g.arc(X(0.5), Y(yy), 0.24 * kk, yy === 0 ? (flip() ? Math.PI : 0) : (flip() ? 0 : Math.PI), yy === 0 ? (flip() ? 2 * Math.PI : Math.PI) : (flip() ? Math.PI : 2 * Math.PI)); }, "rgba(125,211,252,.55)", 2);
    // bordure
    glowLine(() => { g.beginPath(); g.rect(xa, y0, xb - xa, y1 - y0); }, "rgba(96,165,250,.95)", 3.5);
    // buts
    const gw = goalW(ctx.state), a = 0.5 - gw / 2, b = 0.5 + gw / 2;
    for (const yy of [0, RINK.h]) {
      const team = yy === 0 ? 1 : 0, c = colOf(team);
      const ya = Y(yy), yb = Y(yy + (yy === 0 ? -0.08 : 0.08));
      g.fillStyle = "#000"; g.fillRect(Math.min(X(a), X(b)), Math.min(ya, yb) - 1, Math.abs(X(b) - X(a)), Math.abs(yb - ya) + 2);
      glowLine(() => { g.beginPath(); g.moveTo(X(a), ya); g.lineTo(X(a), yb); g.lineTo(X(b), yb); g.lineTo(X(b), ya); }, c, 3);
    }
  }
  function drawMallet(x, y, color, alpha = 1, small = false) {
    const kk = k(), r = MALLET_R * kk * (small ? 1 : 1), cx = X(x), cy = Y(y);
    g.save(); g.globalAlpha = alpha;
    g.shadowColor = color; g.shadowBlur = 18;
    const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    gr.addColorStop(0, "#fff"); gr.addColorStop(0.25, color); gr.addColorStop(1, "rgba(0,0,0,.6)");
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.shadowBlur = 0;
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r * 0.55, 0, 7); g.stroke();
    g.fillStyle = color; g.beginPath(); g.arc(cx, cy, r * 0.32, 0, 7); g.fill();
    g.restore();
  }
  function drawPuck(x, y, trail) {
    const kk = k(), r = PUCK_R * kk;
    if (trail && trail.length) {
      trail.forEach((p, i) => { g.fillStyle = `rgba(253,224,71,${(i / trail.length) * 0.25})`; g.beginPath(); g.arc(X(p[0]), Y(p[1]), r * (0.5 + 0.5 * i / trail.length), 0, 7); g.fill(); });
    }
    const cx = X(x), cy = Y(y);
    g.save(); g.shadowColor = "#FDE047"; g.shadowBlur = 20;
    g.fillStyle = "#FDE047"; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.shadowBlur = 0; g.fillStyle = "#111827"; g.beginPath(); g.arc(cx, cy, r * 0.78, 0, 7); g.fill();
    g.strokeStyle = "#FDE047"; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r * 0.45, 0, 7); g.stroke();
    g.restore();
  }
  function drawAim() {
    if (!aimSt || aimSt.power < 0.05) return;
    const s = ctx.state, kk = k();
    const [ux, uy] = aimSt.dir;
    const [px, py] = s.puck;
    // trajectoire : jusqu'à deux rebonds
    const bodies = [{ x: px, y: py, r: PUCK_R, pass: true }];
    if (hasGuards(s)) for (const t of [0, 1]) bodies.push({ x: s.gk[t], y: GUARD_Y[t], r: MALLET_R });
    let dx = ux, dy = uy, b = bodies.map((q) => ({ ...q }));
    g.save(); g.setLineDash([6, 7]); g.lineWidth = 2;
    for (let seg = 0; seg < 3; seg++) {
      const hit = castRay(worldOf(s), b, 0, dx, dy, 3);
      g.strokeStyle = `rgba(253,224,71,${0.85 - seg * 0.25})`;
      g.beginPath(); g.moveTo(X(b[0].x), Y(b[0].y)); g.lineTo(X(hit.x), Y(hit.y)); g.stroke();
      if (hit.kind !== "wall" && hit.kind !== "post") { if (hit.kind === "body") { g.beginPath(); g.arc(X(hit.x), Y(hit.y), PUCK_R * kk, 0, 7); g.stroke(); } break; }
      const dn = dx * hit.nx + dy * hit.ny;
      dx -= 2 * dn * hit.nx; dy -= 2 * dn * hit.ny;
      b[0].x = hit.x; b[0].y = hit.y;
    }
    g.restore();
  }
  function paint() {
    const s = ctx.state;
    drawRink();
    const gk = view ? view.gk : s.gk || [0.5, 0.5];
    if (hasGuards(s)) for (const t of [0, 1]) drawMallet(gk[t], GUARD_Y[t], colOf(t), 0.95);
    const puck = view ? view.puck : s.puck;
    if (!s.done || view) drawPuck(puck[0], puck[1], view && view.trail);
    // maillet du tireur
    const me = mine();
    if (view && view.mallet) drawMallet(view.mallet.x, view.mallet.y, colOf(view.mallet.team), view.mallet.alpha);
    else if (me && !s.done) {
      const [ux, uy] = aimSt ? aimSt.dir : [0, flip() ? 1 : -1];
      const off = PUCK_R + MALLET_R + 0.01 + (aimSt ? aimSt.power * 0.2 : 0.02);
      drawAim();
      drawMallet(puck[0] - ux * off, puck[1] - uy * off, colOf(myTeam()), aimSt ? 1 : 0.6 + 0.3 * Math.sin(performance.now() / 250));
      if (aimSt && aimSt.power >= 0.05) {
        g.save(); g.strokeStyle = powerColor(aimSt.power); g.lineWidth = 5; g.lineCap = "round"; g.shadowColor = g.strokeStyle; g.shadowBlur = 12;
        g.beginPath(); g.arc(X(puck[0]), Y(puck[1]), PUCK_R * k() + 7, -Math.PI / 2, -Math.PI / 2 + aimSt.power * 2 * Math.PI); g.stroke(); g.restore();
      }
    }
  }

  // ---------------- animation
  function play(last) {
    const s = ctx.state;
    const st = { puck: last.before, gk: last.gk0 || [0.5, 0.5], size: s.size, guards: s.guards, glide: s.glide };
    const rec = simulateShot(st, last.shot.vx, last.shot.vy, true);
    const n = rec.frames.length;
    const guards = hasGuards(s);
    const sp = Math.sqrt(last.shot.vx ** 2 + last.shot.vy ** 2), ux = last.shot.vx / sp, uy = last.shot.vy / sp;
    const [bx, by] = last.before;
    const trail = [];
    anim = { last };
    const malletAt = (t) => {
      // le maillet recule puis frappe le palet
      const back = PUCK_R + MALLET_R + 0.01 + (t < 0.7 ? (t / 0.7) * 0.16 * (sp / VMAX) : 0.16 * (sp / VMAX) * (1 - (t - 0.7) / 0.3));
      return { x: bx - ux * back, y: by - uy * back, team: last.team, alpha: 1 };
    };
    view = { puck: last.before, gk: st.gk.slice(), mallet: malletAt(0), trail };
    let shown = false;
    anim.player = playFrames(n, (i) => {
      const f = rec.frames[i];
      view.puck = [f[0], f[1]];
      if (guards) view.gk = [f[2], f[4]];
      trail.push(view.puck); if (trail.length > 8) trail.shift();
      const ft = i / 60;
      view.mallet = ft < 0.35 ? { ...malletAt(1), x: bx - ux * (PUCK_R + MALLET_R + 0.01) + ux * ft * 0.25, y: by - uy * (PUCK_R + MALLET_R + 0.01) + uy * ft * 0.25, alpha: 1 - ft / 0.35 } : null;
      knocksAt(rec.ev.knocks, i, (kk) => (kk === "w" ? "w" : "puck"));
      if (!shown && rec.goalFrame >= 0 && i >= rec.goalFrame) { shown = true; goalPop(last); }
      paint();
    }, () => finish(last), { pre: 380, preDraw: (t) => { view.mallet = malletAt(t); paint(); } });
  }
  function goalPop(last) {
    const s = ctx.state;
    const scorerId = s.order[last.goal];
    const mineGoal = scorerId === ctx.me;
    big.innerHTML = "";
    big.append(h("b", null, last.note === "csc" ? "Contre son camp !" : "BUT !"), h("span", null, mineGoal ? "Point pour toi" : `Point pour ${nameOf(ctx, scorerId)}`));
    big.className = "g-airhockey-big show " + (mineGoal ? "cyan" : "pink");
    if (mineGoal) { ctx.sfx.win(); ctx.buzz([30, 40, 30]); } else ctx.sfx.bad();
  }
  function finish(last) {
    if (dead) return;
    const done = () => {
      big.className = "g-airhockey-big";
      anim = null; view = null; aimSt = null;
      if (queue.length) { play(queue.shift()); return; }
      ui(); paint();
    };
    let wait = 0;
    if (last.goal != null) wait = 1200;
    else if (last.note === "court" || last.note === "rejoue") {
      const who = last.by === ctx.me ? "toi" : nameOf(ctx, last.by);
      big.innerHTML = "";
      big.append(h("b", { class: "small" }, last.note === "court" ? "Trop court !" : "Rejoue !"),
        h("span", null, last.note === "court" ? "Le palet n'a pas passé le milieu" : `Le palet revient chez ${who}`));
      big.className = "g-airhockey-big show " + (last.note === "court" ? "pink" : "cyan");
      wait = 1000;
    }
    if (wait && !queue.length) { clearTimeout(popT); popT = setTimeout(done, wait); } else done();
  }

  // ---------------- geste : poser le doigt n'importe où, tirer vers l'arrière, relâcher
  slingshot(canvas, {
    start(p) {
      if (!mine()) return null;
      ctx.sfx.tap();
      return { anchor: { x: p.x, y: p.y } };
    },
    move(gb, pl) {
      let wx = pl.dx / k(), wy = pl.dy / k();
      if (flip()) { wx = -wx; wy = -wy; }
      const L = Math.sqrt(wx * wx + wy * wy);
      aimSt = { power: Math.min(1, L / PULL_MAX), dir: L > 1e-6 ? [-wx / L, -wy / L] : [0, flip() ? 1 : -1] };
      paint();
    },
    release() {
      const a = aimSt; aimSt = null;
      if (!a || a.power < 0.05 || !mine()) { paint(); return; }
      const speed = 0.35 + Math.pow(a.power, 1.1) * (VMAX - 0.35);
      ctx.act({ type: "hit", vx: a.dir[0] * speed, vy: a.dir[1] * speed });
    },
    cancel() { aimSt = null; paint(); },
  });

  function ui() {
    const s = ctx.state, me = mine(), t = myTeam();
    info.className = "turnmsg" + (me ? " me" : "");
    info.textContent = s.done ? "Partie terminée" : me ? "À toi de frapper !" : anim ? (anim.last.by === ctx.me ? "Tu frappes…" : `${nameOf(ctx, anim.last.by)} frappe…`) : `${nameOf(ctx, s.order[s.cur])} frappe…`;
    const side = (team) => {
      const id = s.order[team];
      return h("div", { class: "g-airhockey-team " + (team === t ? "cyan" : "pink") + (!s.done && s.cur === team ? " on" : "") },
        h("span", null, id === ctx.me ? "Toi" : nameOf(ctx, id)), h("b", null, s.score[id]));
    };
    board.replaceChildren(side(t), h("div", { class: "g-airhockey-mid" }, h("span", null, `Premier à ${s.target}`)), side(1 - t));
    hint.textContent = me ? "Pose ton doigt sur la table, tire vers l'arrière pour armer ton maillet, puis relâche." : "";
  }

  let pulseT = 0;
  const pulse = () => { if (mine() && !aimSt) paint(); pulseT = setTimeout(() => requestAnimationFrame(pulse), 60); };
  pulse();

  function update(c) {
    ctx = c;
    const s = c.state;
    if (s.last && s.last.seq !== seen) {
      seen = s.last.seq;
      queue.push(s.last);
      if (anim) { if (anim.player && !anim.player.ended) anim.player.skip(); }
      else { clearTimeout(popT); big.className = "g-airhockey-big"; play(queue.shift()); }
    }
    ui(); if (!anim) paint();
  }
  seen = ctx0.state.last ? ctx0.state.last.seq : 0;
  void halfOf;
  ui(); paint();
  return { update, destroy() { dead = true; ro.disconnect(); clearTimeout(popT); clearTimeout(pulseT); if (anim && anim.player) anim.player.skip(); } };
}
