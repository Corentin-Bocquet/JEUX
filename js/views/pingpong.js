import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { toAct, reduce, travel, windowOf, TOSS, SERVE_WIN } from "../games/pingpong.js";

export const scoreOf = (s, id) => s.pts[id];
export const scoreLabel = (n) => `${n} point${n > 1 ? "s" : ""}`;

const LANE_U = [0.2, 0.5, 0.8];
const C_ME = "#22F3FF", C_OP = "#FF3DD8", C_BALL = "#FFF6A8";

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-pingpong" });
  const board = h("div", { class: "g-pingpong-board" });
  const info = h("div", { class: "g-pingpong-info" });
  const canvas = h("canvas", { class: "g-pingpong-cv", "aria-label": "Table de ping-pong" });
  el.append(board, info, canvas);
  root.append(el);
  const g = canvas.getContext("2d");
  let sizedAt = 0, W = 0, H = 520, dpr = 1;
  const resize = () => {
    const avail = el.clientWidth || root.clientWidth - 32;
    const nW = Math.max(260, Math.min(avail, 480));
    if (nW === W && canvas.width && sizedAt === innerHeight) return;
    sizedAt = innerHeight;
    W = nW;
    H = Math.round(Math.min(W * 1.5, Math.max(420, (innerHeight || 800) - 250)));
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + "px"; canvas.style.height = H + "px";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(root);

  const mySide = () => Math.max(0, ctx.state.order.indexOf(ctx.me));
  const playing = () => ctx.state.order.includes(ctx.me);
  const vu = (lane) => (mySide() === 0 ? LANE_U[lane] : LANE_U[2 - lane]);
  const vEnd = (side) => (side === mySide() ? 0 : 1);

  // ---------------- projection (u : gauche-droite, v : 0 chez moi, 1 chez l'adversaire)
  const TBL = () => ({ top: H * 0.13, bot: H * 0.8, wn: W * 0.6, wf: W * 0.44 });
  function P(u, v, z = 0) {
    const t = TBL();
    const y = t.bot - (t.bot - t.top) * v;
    const w = t.wn + (t.wf - t.wn) * v;
    return { x: W / 2 + (u - 0.5) * w, y: y - z * H * 0.18, k: w / t.wn };
  }

  // ---------------- animation
  let queue = [], cur = null, seenSeq = ctx0.state.last ? ctx0.state.last.seq : 0;
  let paddle = [1, 1], live = null, toss = null, flash = null, trail = [], press = -1, raf = 0, dead = false;
  let ballAt = null; // dernière position connue de la balle {u, v, z}
  const now = () => performance.now();

  function enqueue(ev) { queue.push(ev); if (!cur) next(); }
  function next() {
    cur = null;
    const ev = queue.shift();
    if (!ev) return;
    const fast = queue.length > 1 ? 0.35 : 1;
    const s = ctx.state;
    const t0 = now();
    if (ev.kind === "serve" || ev.kind === "hit") {
      const D = travel(ev.s, s.speed) * fast;
      cur = { ev, t0, D, from: { u: vu(ev.from), v: vEnd(ev.by) }, to: { u: vu(ev.to), v: vEnd(1 - ev.by) } };
      paddle[ev.by] = ev.from;
      if (ev.by === mySide() && playing()) ctx.sfx.tap(); else ctx.sfx.card();
      // la balle vient vers moi : c'est à moi de frapper au bon moment
      if (1 - ev.by === mySide() && playing() && !s.done && queue.length === 0 && toAct(s)[0] === ctx.me && s.ball && s.ball.lane === ev.to) {
        live = { ideal: t0 + D, w: windowOf(s, s.ball), seq: ev.seq, sent: false };
      }
    } else {
      // fin du point : raté, filet ou dehors
      cur = { ev, t0, D: 1100 * (fast < 1 ? 0.5 : 1), end: true, from: ballAt || { u: vu(ev.from), v: vEnd(ev.by), z: 0.2 } };
      const won = ev.point === mySide();
      setTimeout(() => (playing() ? (won ? ctx.sfx.ok() : ctx.sfx.bad()) : ctx.sfx.card()), 250);
      const who = ev.point === mySide() && playing() ? "Point pour toi !" : `Point pour ${nameOf(ctx, ctx.state.order[ev.point])}`;
      const why = ev.kind === "net" ? "Filet !" : ev.kind === "out" ? "Dehors !" : ev.late ? "Trop tard !" : "Raté !";
      flash = { t: t0 + 250, txt: why, sub: who, col: won ? "#5CFF8A" : "#FF5C7A" };
      if (ev.rally >= 8) flash.sub += ` (échange de ${ev.rally} coups)`;
    }
  }

  function ballPos(t) {
    if (!cur) return null;
    const p = (t - cur.t0) / cur.D;
    if (cur.end) {
      const ev = cur.ev, f = cur.from, q = Math.min(1, p);
      if (ev.kind === "net") return { u: f.u + (0.5 - f.u) * 0.3 * q, v: f.v + (0.5 - f.v) * Math.min(1, q * 1.6), z: Math.max(0, 0.5 * Math.sin(Math.PI * Math.min(1, q * 1.6) * 0.6) - q * 0.4) };
      if (ev.kind === "out") { const dir = ev.to === 0 ? -1 : 1; const du = (mySide() === 0 ? dir : -dir) * 0.9; return { u: f.u + du * q, v: f.v + (f.v < 0.5 ? 0.9 : -0.9) * q, z: 0.45 * Math.sin(Math.PI * q) }; }
      return { u: f.u, v: f.v + (f.v < 0.5 ? -0.35 : 0.35) * q, z: Math.max(0, (f.z || 0.2) - q * 0.2) };
    }
    const a = cur.from, b = cur.to;
    const pc = Math.min(p, 1.25);
    const vA = a.v === 0 ? -0.06 : 1.06, vB = b.v === 0 ? -0.06 : 1.06;
    const u = a.u + (b.u - a.u) * Math.min(pc, 1.1);
    const v = vA + (vB - vA) * pc;
    // un rebond sur la moitié du receveur
    const pb = 0.68;
    const z = pc < pb ? 0.55 * Math.sin((Math.PI * pc) / pb) * (cur.ev.kind === "serve" ? 0.7 : 1) + 0.08 * (1 - pc / pb)
      : 0.35 * Math.sin((Math.PI * (pc - pb)) / (1 - pb + 0.12));
    return { u, v, z: Math.max(0, z) };
  }

  // ---------------- frappe au doigt
  const zoneOf = (x) => (x < W / 3 ? 0 : x < (2 * W) / 3 ? 1 : 2);
  const absLane = (col) => (mySide() === 0 ? col : 2 - col);
  function hit(col) {
    const s = ctx.state;
    if (!playing() || s.done) return;
    const tnow = now();
    let action;
    if (s.phase === "serve" && toAct(s)[0] === ctx.me && !cur && !queue.length) {
      if (!toss) return;
      action = { type: "serve", dir: absLane(col), t: Math.round(tnow - (toss.t0 + TOSS)) };
      toss = null;
    } else if (live && !live.sent && toAct(s)[0] === ctx.me && s.phase === "rally") {
      const t = Math.round(tnow - live.ideal);
      if (t < -live.w - 250) return; // bien trop tôt : on ignore ce toucher
      action = { type: "hit", dir: absLane(col), t };
      live.sent = true;
    } else return;
    press = col; setTimeout(() => (press = -1), 160);
    send(action);
  }
  function send(action) {
    const s = ctx.state;
    // le résultat est déterministe : on l'anime tout de suite
    let pred = null;
    try { pred = reduce(JSON.parse(JSON.stringify(s)), ctx.me, action); } catch { pred = null; }
    if (pred && pred.last) {
      const ev = pred.last;
      if (ev.kind === "hit") {
        const q = ev.q;
        showFeel(q >= 0.85 ? "PARFAIT !" : q >= 0.55 ? "Bien !" : action.t < 0 ? "Un peu tôt" : "Un peu tard", q >= 0.85 ? "#5CFF8A" : q >= 0.55 ? "#22F3FF" : "#FFD25C");
        if (q >= 0.85) ctx.buzz(25);
      }
      seenSeq = ev.seq;
      cur = null; queue = [];
      ballAt = ballPos(now()) || ballAt;
      enqueue(ev);
    }
    live = null;
    ctx.act(action);
  }
  let feel = null;
  const showFeel = (txt, col) => (feel = { txt, col, t: now() });
  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    hit(zoneOf(e.clientX - r.left));
  });
  const onKey = (e) => { const k = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 1, " ": 1, ArrowRight: 2 }[e.key]; if (k != null) { e.preventDefault(); hit(k); } };
  addEventListener("keydown", onKey);

  // ---------------- dessin
  function glowLine(pts, col, w, blur) {
    g.save(); g.strokeStyle = col; g.lineWidth = w; g.shadowColor = col; g.shadowBlur = blur; g.lineJoin = "round"; g.lineCap = "round";
    g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.restore();
  }
  function drawTable() {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#0A0420"); bg.addColorStop(0.55, "#120A36"); bg.addColorStop(1, "#05020F");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // grille rétro
    g.save(); g.strokeStyle = "rgba(255,61,216,.13)"; g.lineWidth = 1;
    for (let i = 0; i <= 12; i++) { const y = H * 0.82 + (H * 0.18) * (i / 12) ** 1.6; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (let i = -8; i <= 8; i++) { g.beginPath(); g.moveTo(W / 2 + i * W * 0.05, H * 0.82); g.lineTo(W / 2 + i * W * 0.22, H); g.stroke(); }
    g.restore();
    const a = P(0, 0), b = P(1, 0), c = P(1, 1), d = P(0, 1);
    g.fillStyle = "rgba(20,40,120,.55)";
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.lineTo(d.x, d.y); g.closePath(); g.fill();
    glowLine([a, b, c, d, a], "#22F3FF", 2.5, 14);
    glowLine([P(0.5, 0), P(0.5, 1)], "rgba(34,243,255,.45)", 1.2, 6);
    // filet
    const n0 = P(-0.06, 0.5), n1 = P(1.06, 0.5);
    g.fillStyle = "rgba(255,61,216,.18)"; g.fillRect(n0.x, n0.y - H * 0.035, n1.x - n0.x, H * 0.035);
    glowLine([{ x: n0.x, y: n0.y - H * 0.035 }, { x: n1.x, y: n1.y - H * 0.035 }], "#FF3DD8", 3, 16);
    glowLine([n0, { x: n0.x, y: n0.y - H * 0.035 }], "#FF3DD8", 3, 8);
    glowLine([n1, { x: n1.x, y: n1.y - H * 0.035 }], "#FF3DD8", 3, 8);
  }
  function drawPaddle(side, u) {
    const v = vEnd(side) === 0 ? -0.075 : 1.075;
    const p = P(u, v);
    const col = side === mySide() && playing() ? C_ME : C_OP;
    const w = W * 0.15 * p.k, hh = 10 * p.k;
    g.save(); g.shadowColor = col; g.shadowBlur = 18; g.fillStyle = col;
    g.beginPath(); g.roundRect ? g.roundRect(p.x - w / 2, p.y - hh / 2, w, hh, hh / 2) : g.rect(p.x - w / 2, p.y - hh / 2, w, hh); g.fill();
    g.restore();
  }
  function drawBall(b) {
    const sh = P(b.u, b.v), p = P(b.u, b.v, b.z);
    const r = (6 + b.z * 4) * sh.k;
    g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.ellipse(sh.x, sh.y, r * 1.1, r * 0.45, 0, 0, 7); g.fill();
    trail.push({ x: p.x, y: p.y, r });
    if (trail.length > 9) trail.shift();
    trail.forEach((t, i) => { g.fillStyle = `rgba(255,246,168,${(i / trail.length) * 0.25})`; g.beginPath(); g.arc(t.x, t.y, t.r * (0.5 + i / trail.length / 2), 0, 7); g.fill(); });
    g.save(); g.shadowColor = "#FFE44D"; g.shadowBlur = 20; g.fillStyle = C_BALL; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); g.restore();
    g.fillStyle = "#fff"; g.beginPath(); g.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.35, 0, 7); g.fill();
  }
  function drawZones(active) {
    const y = H * 0.885, hh = H * 0.09;
    const lbl = ["◀ Gauche", "Centre", "Droite ▶"];
    for (let i = 0; i < 3; i++) {
      const x = (W / 3) * i + 6, w = W / 3 - 12;
      g.save();
      g.globalAlpha = active ? 1 : 0.35;
      g.fillStyle = press === i ? "rgba(34,243,255,.35)" : "rgba(34,243,255,.08)";
      g.strokeStyle = "#22F3FF"; g.lineWidth = 2; g.shadowColor = "#22F3FF"; g.shadowBlur = active ? 10 : 0;
      g.beginPath(); g.roundRect ? g.roundRect(x, y, w, hh, 14) : g.rect(x, y, w, hh); g.fill(); g.stroke();
      g.shadowBlur = 0; g.fillStyle = "#E8FDFF"; g.font = "800 15px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(lbl[i], x + w / 2, y + hh / 2);
      g.restore();
    }
  }
  function drawText(txt, sub, col, y, alpha = 1, size = 34) {
    g.save(); g.globalAlpha = alpha; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `900 ${size}px "Baloo 2", system-ui, sans-serif`; g.shadowColor = col; g.shadowBlur = 18; g.fillStyle = col;
    g.fillText(txt, W / 2, y);
    if (sub) { g.shadowBlur = 0; g.font = "800 15px system-ui, sans-serif"; g.fillStyle = "#fff"; g.fillText(sub, W / 2, y + size * 0.85); }
    g.restore();
  }

  function frame() {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const s = ctx.state, t = now();
    drawTable();
    // fin d'une animation
    if (cur && t > cur.t0 + cur.D) {
      if (cur.end) { ballAt = null; trail = []; next(); }
      else if (queue.length) { ballAt = ballPos(cur.t0 + cur.D); next(); }
    }
    // la balle continue après ma raquette : je n'ai pas frappé, c'est raté
    if (live && !live.sent && t > live.ideal + live.w + 60 && toAct(s)[0] === ctx.me && s.phase === "rally") {
      live.sent = true;
      send({ type: "hit", dir: 1, t: Math.round(t - live.ideal) });
    }
    // raquettes : elles glissent vers la balle
    const want = [paddle[0], paddle[1]];
    if (cur && !cur.end) want[1 - cur.ev.by] = cur.ev.to;
    for (let sd = 0; sd < 2; sd++) {
      const target = vu(want[sd]);
      paddle._u = paddle._u || [vu(paddle[0]), vu(paddle[1])];
      paddle._u[sd] += (target - paddle._u[sd]) * 0.16;
      drawPaddle(sd, paddle._u[sd]);
    }
    // balle
    let b = null;
    const myServe = s.phase === "serve" && !s.done && toAct(s)[0] === ctx.me && !cur && !queue.length;
    const opServe = s.phase === "serve" && !s.done && !cur && !queue.length && !myServe;
    if (cur) b = ballPos(Math.min(t, cur.end ? t : queue.length ? t : cur.t0 + cur.D * (live && !live.sent ? 1.3 : 1)));
    else if (myServe || opServe) {
      const side = s.server;
      if (myServe && !toss) toss = { t0: t };
      const tt = myServe ? (t - toss.t0) : ((t / 2) % (2 * TOSS));
      if (myServe && tt > 2 * TOSS + 200) toss = { t0: t };
      const ph = Math.min(1, tt / (2 * TOSS));
      const u = paddle._u ? paddle._u[side] : 0.5;
      b = { u, v: vEnd(side) === 0 ? -0.02 : 1.02, z: 0.05 + 0.4 * Math.sin(Math.PI * ph) };
    }
    if (b) { ballAt = b; drawBall(b); } else trail = [];
    // cercle de timing
    if (live && !live.sent && cur && !cur.end) {
      const dtm = live.ideal - t;
      const p = P(vu(cur.ev.to), -0.06, 0.08);
      const R = 14 + Math.max(0, dtm) * 0.12;
      const ok = Math.abs(dtm) <= live.w * 0.45;
      g.save(); g.strokeStyle = ok ? "#5CFF8A" : "#FFFFFF"; g.lineWidth = 3; g.shadowColor = g.strokeStyle; g.shadowBlur = 12; g.globalAlpha = 0.9;
      g.beginPath(); g.arc(p.x, p.y, R, 0, 7); g.stroke(); g.restore();
      g.save(); g.strokeStyle = "rgba(92,255,138,.5)"; g.setLineDash([4, 5]); g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 14, 0, 7); g.stroke(); g.restore();
    }
    if (myServe && toss) {
      const p = P(paddle._u ? paddle._u[s.server] : 0.5, -0.02, 0.45);
      const dtm = toss.t0 + TOSS - t;
      const R = 12 + Math.abs(dtm) * 0.08;
      g.save(); g.strokeStyle = Math.abs(dtm) < SERVE_WIN * 0.35 ? "#5CFF8A" : "rgba(255,255,255,.8)"; g.lineWidth = 3; g.globalAlpha = 0.85;
      g.beginPath(); g.arc(p.x, p.y, R, 0, 7); g.stroke(); g.restore();
    }
    drawZones(!!((live && !live.sent) || myServe));
    if (feel && t - feel.t < 700) drawText(feel.txt, null, feel.col, H * 0.62, 1 - (t - feel.t) / 700, 26);
    if (flash && t > flash.t && t - flash.t < 1300) drawText(flash.txt, flash.sub, flash.col, H * 0.4, Math.min(1, 2.2 - (t - flash.t) / 650));
  }

  function ui() {
    const s = ctx.state;
    const me = mySide();
    const opp = 1 - me;
    const box = (side, mine) => h("div", { class: "g-pingpong-sc" + (mine ? " me" : " op") + (s.phase === "serve" && s.server === side && !s.done ? " srv" : "") },
      h("span", { class: "g-pingpong-nm" }, side === me && playing() ? "Toi" : nameOf(ctx, s.order[side])),
      h("b", null, s.pts[s.order[side]]));
    board.replaceChildren(box(opp, false), h("span", { class: "g-pingpong-vs" }, `en ${s.target}`), box(me, true));
    const who = toAct(s)[0];
    let txt;
    if (s.done) txt = "Partie terminée";
    else if (s.phase === "serve") txt = who === ctx.me ? "Ton service : touche une zone quand la balle est tout en haut" : `${nameOf(ctx, who)} va servir…`;
    else txt = who === ctx.me ? "Frappe quand la balle entre dans le cercle !" : `${nameOf(ctx, who)} renvoie…`;
    info.textContent = txt;
    info.className = "g-pingpong-info" + (who === ctx.me && !s.done ? " me" : "");
  }

  function update(c) {
    ctx = c;
    const s = c.state;
    if (s.last && s.last.seq > seenSeq) {
      seenSeq = s.last.seq;
      live = null;
      enqueue(s.last);
    }
    ui();
  }
  ui();
  frame();
  return { update, destroy() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("keydown", onKey); } };
}
