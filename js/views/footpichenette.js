import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { castRay } from "../games/lib/physique2d.js";
import { makeCanvas, playFrames, knocksAt, slingshot, powerColor, arrow } from "../games/lib/physique2d_vue.js";
import { toAct, worldOf, simulateShot, kickoff, goalW, bodyIdx, FIELD, PR, BR, VMAX, MAX_SHOTS } from "../games/footpichenette.js";

const MX = 0.05, MY = 0.11;          // marges autour du terrain (unités)
const PULL_MAX = 0.3;                // longueur de tir pour la pleine puissance (unités)
const BLUE = ["#60A5FA", "#1D4ED8", "#172554"], RED = ["#FB7185", "#E11D48", "#4C0519"];

export const scoreOf = (s, id) => s.score[id];
export const scoreLabel = (score) => `${score} but${score > 1 ? "s" : ""}`;

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-footpichenette" });
  const info = h("div", { class: "turnmsg" });
  const board = h("div", { class: "g-footpichenette-board" });
  const canvas = h("canvas", { class: "g-footpichenette-canvas", "aria-label": "Terrain de foot" });
  const big = h("div", { class: "g-footpichenette-big" });
  const stage = h("div", { class: "g-footpichenette-stage" }, canvas, big);
  const hint = h("div", { class: "g-footpichenette-hint" });
  el.append(info, board, stage, hint);
  root.append(el);
  const cv = makeCanvas(root, el, canvas, (FIELD.h + 2 * MY) / (FIELD.w + 2 * MX), { maxW: 460, reserve: 70 });
  const g = cv.g;
  const ro = new ResizeObserver(() => { cv.fit(); paint(); });
  ro.observe(root);

  const myTeam = () => { const i = ctx.state.order.indexOf(ctx.me); return i < 0 ? 0 : i; };
  const flip = () => myTeam() === 1;
  const k = () => cv.size.W / (FIELD.w + 2 * MX);
  const X = (x, y) => ((flip() ? FIELD.w - x : x) + MX) * k();
  const Y = (x, y) => ((flip() ? FIELD.h - y : y) + MY) * k();
  const toWorld = (px, py) => { let x = px / k() - MX, y = py / k() - MY; if (flip()) { x = FIELD.w - x; y = FIELD.h - y; } return [x, y]; };
  const teamCol = (t) => (t === myTeam() ? BLUE : RED);

  let anim = null, queue = [], seen = 0, aimSt = null, view = null, popT = 0, dead = false, spin = 0;
  const mine = () => !ctx.state.done && toAct(ctx.state).includes(ctx.me) && !anim && !queue.length;

  // ---------------- dessin
  function drawField() {
    const W = cv.size.W, H = cv.size.H, kk = k();
    g.fillStyle = "#0B3D1E"; g.fillRect(0, 0, W, H);
    // bandes de pelouse
    const x0 = X(0, 0), x1 = X(FIELD.w, 0);
    const n = 12;
    for (let i = 0; i < n; i++) {
      const ya = Y(0, (i / n) * FIELD.h), yb = Y(0, ((i + 1) / n) * FIELD.h);
      g.fillStyle = i % 2 ? "#2E9E4F" : "#34AE58";
      g.fillRect(Math.min(x0, x1), Math.min(ya, yb), Math.abs(x1 - x0), Math.abs(yb - ya) + 0.5);
    }
    // filets
    const gw = goalW(ctx.state), a = 0.5 - gw / 2, b = 0.5 + gw / 2, dep = 0.075;
    for (const top of [true, false]) {
      const y0 = top ? -dep : FIELD.h, y1 = top ? 0 : FIELD.h + dep;
      const px0 = Math.min(X(a, y0), X(b, y0)), px1 = Math.max(X(a, y0), X(b, y0)), py0 = Math.min(Y(a, y0), Y(a, y1)), py1 = Math.max(Y(a, y0), Y(a, y1));
      g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(px0, py0, px1 - px0, py1 - py0);
      g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1;
      g.beginPath();
      for (let x = px0; x <= px1; x += 6) { g.moveTo(x, py0); g.lineTo(x, py1); }
      for (let y = py0; y <= py1; y += 6) { g.moveTo(px0, y); g.lineTo(px1, y); }
      g.stroke();
      g.strokeStyle = "#fff"; g.lineWidth = Math.max(2.5, kk * 0.012);
      g.strokeRect(px0, py0, px1 - px0, py1 - py0);
    }
    // lignes
    g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = Math.max(2, kk * 0.007);
    const L = (xa, ya, xb, yb) => { g.beginPath(); g.moveTo(X(xa, ya), Y(xa, ya)); g.lineTo(X(xb, yb), Y(xb, yb)); g.stroke(); };
    const R = (xa, ya, xb, yb) => { L(xa, ya, xb, ya); L(xb, ya, xb, yb); L(xb, yb, xa, yb); L(xa, yb, xa, ya); };
    R(0, 0, FIELD.w, FIELD.h);
    L(0, FIELD.h / 2, FIELD.w, FIELD.h / 2);
    g.beginPath(); g.arc(X(0.5, FIELD.h / 2), Y(0.5, FIELD.h / 2), 0.14 * kk, 0, 7); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(X(0.5, FIELD.h / 2), Y(0.5, FIELD.h / 2), 3, 0, 7); g.fill();
    R(0.2, 0, 0.8, 0.22); R(0.2, FIELD.h - 0.22, 0.8, FIELD.h);
    R(0.34, 0, 0.66, 0.08); R(0.34, FIELD.h - 0.08, 0.66, FIELD.h);
    g.beginPath(); g.arc(X(0.5, 0.22), Y(0.5, 0.22), 0.08 * kk, flip() ? Math.PI : 0, flip() ? 2 * Math.PI : Math.PI); g.stroke();
    g.beginPath(); g.arc(X(0.5, FIELD.h - 0.22), Y(0.5, FIELD.h - 0.22), 0.08 * kk, flip() ? 0 : Math.PI, flip() ? Math.PI : 2 * Math.PI); g.stroke();
    // poteaux
    g.fillStyle = "#fff";
    for (const [px, py] of [[a, 0], [b, 0], [a, FIELD.h], [b, FIELD.h]]) { g.beginPath(); g.arc(X(px, py), Y(px, py), Math.max(3, 0.012 * kk), 0, 7); g.fill(); }
  }

  function drawPalet(x, y, team, num, glow, sel) {
    const kk = k(), r = PR * kk, cx = X(x, y), cy = Y(x, y), [c1, c2, c3] = teamCol(team);
    g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(cx + r * 0.12, cy + r * 0.22, r, r * 0.95, 0, 0, 7); g.fill();
    if (glow) { g.strokeStyle = `rgba(255,236,120,${0.35 + glow * 0.5})`; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r + 4, 0, 7); g.stroke(); }
    if (sel) { g.fillStyle = "rgba(255,236,120,.35)"; g.beginPath(); g.arc(cx, cy, r + 8, 0, 7); g.fill(); }
    const gr = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    gr.addColorStop(0, c1); gr.addColorStop(0.7, c2); gr.addColorStop(1, c3);
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = Math.max(2, r * 0.13); g.beginPath(); g.arc(cx, cy, r * 0.72, 0, 7); g.stroke();
    g.fillStyle = "#fff"; g.font = `900 ${Math.round(r * 0.8)}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(num === 0 ? "G" : String(num + 1), cx, cy + r * 0.04);
  }

  function drawBall(x, y, rot = 0) {
    const kk = k(), r = BR * kk, cx = X(x, y), cy = Y(x, y);
    g.fillStyle = "rgba(0,0,0,.32)"; g.beginPath(); g.ellipse(cx + r * 0.2, cy + r * 0.3, r, r * 0.9, 0, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
    g.fillStyle = "#fff"; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    g.fillStyle = "#16181D";
    const pent = (px, py, s, a0) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = a0 + (i * 2 * Math.PI) / 5; g[i ? "lineTo" : "moveTo"](px + Math.cos(a) * s, py + Math.sin(a) * s); } g.closePath(); g.fill(); };
    pent(cx, cy, r * 0.36, rot);
    for (let i = 0; i < 5; i++) { const a = rot + (i * 2 * Math.PI) / 5 + Math.PI / 5; pent(cx + Math.cos(a) * r * 0.95, cy + Math.sin(a) * r * 0.95, r * 0.3, a); }
    const sh = g.createRadialGradient(cx - r * 0.4, cy - r * 0.4, r * 0.1, cx, cy, r);
    sh.addColorStop(0, "rgba(255,255,255,.5)"); sh.addColorStop(1, "rgba(0,0,0,.3)");
    g.fillStyle = sh; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    g.restore();
  }

  function drawAim() {
    if (!aimSt) return;
    const s = ctx.state, kk = k();
    const i = bodyIdx(myTeam(), aimSt.k);
    const [px, py] = s.pos[i];
    const cx = X(px, py), cy = Y(px, py);
    // élastique jusqu'au doigt
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 3; g.setLineDash([2, 5]);
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(aimSt.fx, aimSt.fy); g.stroke(); g.setLineDash([]);
    if (aimSt.power < 0.06) return;
    const [ux, uy] = aimSt.dir;
    if (s.aid) {
      const bodies = s.pos.map((p, j) => ({ x: p[0], y: p[1], r: j ? PR : BR, pass: !j }));
      const hit = castRay(worldOf(s), bodies, i, ux, uy, 3);
      g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 2; g.setLineDash([6, 6]);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(X(hit.x, hit.y), Y(hit.x, hit.y)); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(X(hit.x, hit.y), Y(hit.x, hit.y), PR * kk, 0, 7); g.stroke();
      if (hit.kind === "body" && hit.j === 0) {
        const o = bodies[0], nx = o.x - hit.x, ny = o.y - hit.y, nl = Math.sqrt(nx * nx + ny * ny) || 1;
        g.strokeStyle = "rgba(255,236,120,.95)"; g.lineWidth = 3;
        g.beginPath(); g.moveTo(X(o.x, o.y), Y(o.x, o.y)); g.lineTo(X(o.x + (nx / nl) * 0.3, o.y + (ny / nl) * 0.3), Y(o.x + (nx / nl) * 0.3, o.y + (ny / nl) * 0.3)); g.stroke();
      }
    }
    const L = (PR + 0.05 + aimSt.power * 0.28);
    arrow(g, X(px + ux * PR, py + uy * PR), Y(px + ux * PR, py + uy * PR), X(px + ux * L, py + uy * L), Y(px + ux * L, py + uy * L), Math.max(5, kk * 0.022), powerColor(aimSt.power));
  }

  function paint() {
    const s = ctx.state;
    drawField();
    const pos = view ? view.pos : s.pos;
    const me = mine();
    const t = performance.now() / 300;
    const ball = pos[0];
    for (let i = 1; i < 11; i++) {
      const team = i <= 5 ? 0 : 1, num = (i - 1) % 5;
      const isMine = me && team === myTeam();
      drawPalet(pos[i][0], pos[i][1], team, num, isMine && !aimSt ? (Math.sin(t + i) + 1) / 2 : 0, aimSt && isMine && aimSt.k === num);
    }
    drawBall(ball[0], ball[1], view ? view.rot : spin);
    if (view && view.arrow) {
      const a = view.arrow, kk = k();
      arrow(g, X(a.x, a.y), Y(a.x, a.y), X(a.x + a.ux * a.L, a.y + a.uy * a.L), Y(a.x + a.ux * a.L, a.y + a.uy * a.L), Math.max(5, kk * 0.022), powerColor(a.p));
    }
    if (me) drawAim();
  }

  // ---------------- animation d'un tir
  function play(last) {
    const s = ctx.state;
    const rec = simulateShot({ pos: last.before, size: s.size }, last.team, last.k, last.shot.vx, last.shot.vy, true);
    const n = rec.frames.length;
    const i0 = bodyIdx(last.team, last.k);
    const sp = Math.sqrt(last.shot.vx ** 2 + last.shot.vy ** 2);
    const ux = last.shot.vx / sp, uy = last.shot.vy / sp;
    const fr = (i) => { const f = rec.frames[i]; return last.before.map((_, j) => [f[2 * j], f[2 * j + 1]]); };
    anim = { last };
    let rot = 0, prev = fr(0)[0];
    const arrowOf = (p) => ({ x: last.before[i0][0] + ux * PR, y: last.before[i0][1] + uy * PR, ux, uy, L: 0.05 + (sp / VMAX) * 0.28 * p, p: sp / VMAX });
    view = { pos: fr(0), rot: spin, arrow: last.by === ctx.me ? null : arrowOf(1) };
    let goalShown = false;
    anim.player = playFrames(n, (i) => {
      view.pos = fr(i); view.arrow = null;
      const b = view.pos[0];
      rot += Math.sqrt((b[0] - prev[0]) ** 2 + (b[1] - prev[1]) ** 2) * 25; prev = b; view.rot = rot;
      knocksAt(rec.ev.knocks, i);
      if (!goalShown && rec.goalFrame >= 0 && i >= rec.goalFrame) { goalShown = true; goalPop(last); }
      paint();
    }, () => { spin = rot; finish(last, rec); }, {
      pre: last.by === ctx.me ? 0 : 450,
      preDraw: (t) => { view.arrow = arrowOf(1 - t * 0.6); paint(); },
    });
  }
  function goalPop(last) {
    const s = ctx.state;
    const scorerId = s.order[last.goal];
    const mineGoal = scorerId === ctx.me;
    big.innerHTML = "";
    big.append(h("b", null, last.own ? "Contre son camp !" : "BUT !"), h("span", null, mineGoal ? "Pour toi" : `Pour ${nameOf(ctx, scorerId)}`));
    big.className = "g-footpichenette-big show " + (mineGoal ? "gold" : "red");
    if (mineGoal) { ctx.sfx.win(); ctx.buzz([30, 40, 30]); } else ctx.sfx.bad();
  }
  function finish(last, rec) {
    if (dead) return;
    const done = () => {
      big.className = "g-footpichenette-big";
      anim = null; view = null; aimSt = null;
      if (queue.length) { play(queue.shift()); return; }
      ui(); paint();
    };
    if (last.goal != null && !queue.length) {
      // tout le monde revient en place
      const from = rec.frames[rec.frames.length - 1], to = kickoff();
      const fromPos = last.before.map((_, j) => [from[2 * j], from[2 * j + 1]]);
      fromPos[0] = to[0];
      clearTimeout(popT);
      popT = setTimeout(() => {
        const t0 = performance.now();
        const step = () => {
          if (dead) return;
          const t = Math.min(1, (performance.now() - t0) / 550), e = 1 - (1 - t) ** 3;
          view = { pos: fromPos.map((p, j) => [p[0] + (to[j][0] - p[0]) * e, p[1] + (to[j][1] - p[1]) * e]), rot: spin };
          paint();
          if (t < 1 && !queue.length) requestAnimationFrame(step); else done();
        };
        big.className = "g-footpichenette-big";
        requestAnimationFrame(step);
      }, 1200);
    } else done();
  }

  // ---------------- geste : poser le doigt sur un palet, tirer en arrière, relâcher
  slingshot(canvas, {
    start(p) {
      if (!mine()) return null;
      const [wx, wy] = toWorld(p.x, p.y);
      const s = ctx.state, t = myTeam();
      let best = -1, bd = 0.11 * 0.11;
      for (let q = 0; q < 5; q++) {
        const [x, y] = s.pos[bodyIdx(t, q)];
        const d = (x - wx) ** 2 + (y - wy) ** 2;
        if (d < bd) { bd = d; best = q; }
      }
      if (best < 0) { flashHint(); return null; }
      const [x, y] = s.pos[bodyIdx(t, best)];
      ctx.sfx.tap();
      return { k: best, anchor: { x: X(x, y), y: Y(x, y) } };
    },
    move(gb, pl) {
      let wx = pl.dx / k(), wy = pl.dy / k();
      if (flip()) { wx = -wx; wy = -wy; }
      const L = Math.sqrt(wx * wx + wy * wy);
      aimSt = { k: gb.k, fx: pl.x, fy: pl.y, power: Math.min(1, L / PULL_MAX), dir: L > 1e-6 ? [-wx / L, -wy / L] : [0, flip() ? 1 : -1] };
      paint();
    },
    release(gb) {
      const a = aimSt; aimSt = null;
      if (!a || a.power < 0.06 || !mine()) { paint(); return; }
      const speed = 0.3 + Math.pow(a.power, 1.15) * (VMAX - 0.3);
      ctx.act({ type: "flick", k: gb.k, vx: a.dir[0] * speed, vy: a.dir[1] * speed });
    },
    cancel() { aimSt = null; paint(); },
  });
  let hintT = 0;
  function flashHint() { hint.classList.add("flash"); clearTimeout(hintT); hintT = setTimeout(() => hint.classList.remove("flash"), 700); }

  // ---------------- textes
  function ui() {
    const s = ctx.state, me = mine(), t = myTeam();
    info.className = "turnmsg" + (me ? " me" : "");
    info.textContent = s.done ? "Coup de sifflet final !" : me ? "À toi : pichenette un de tes palets bleus !" : anim ? (anim.last.by === ctx.me ? "Ton tir…" : `${nameOf(ctx, anim.last.by)} tire…`) : `${nameOf(ctx, s.order[s.cur])} prépare son tir…`;
    const side = (team) => {
      const id = s.order[team];
      return h("div", { class: "g-footpichenette-team " + (team === t ? "blue" : "red") + (!s.done && s.cur === team ? " on" : "") },
        h("span", { class: "g-footpichenette-name" }, id === ctx.me ? "Toi" : nameOf(ctx, id)), h("b", null, s.score[id]));
    };
    board.replaceChildren(side(t), h("div", { class: "g-footpichenette-mid" }, h("span", null, `Premier à ${s.target}`), h("small", null, `Tir ${Math.min(s.shots + 1, MAX_SHOTS)}/${MAX_SHOTS}`)), side(1 - t));
    hint.textContent = me ? "Pose ton doigt sur un palet, tire vers l'arrière puis relâche. Plus tu tires loin, plus c'est fort." : "";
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
      if (anim) anim.player && !anim.player.ended ? anim.player.skip() : null;
      else { clearTimeout(popT); big.className = "g-footpichenette-big"; play(queue.shift()); }
    }
    ui(); if (!anim) paint();
  }
  seen = ctx0.state.last ? ctx0.state.last.seq : 0;
  ui(); paint();
  return { update, destroy() { dead = true; ro.disconnect(); clearTimeout(popT); clearTimeout(pulseT); if (anim && anim.player) anim.player.skip(); } };
}
