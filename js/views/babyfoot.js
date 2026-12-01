import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { F, RODS, LIM, menX, alignOff, simulate, envOf, toAct } from "../games/babyfoot.js";

export const scoreOf = (s, id) => s.goals[id];
export const scoreLabel = (n) => `${n} but${n > 1 ? "s" : ""}`;

const TEAM = [["#FF7A1A", "#B8420A"], ["#2F7BFF", "#1846A8"]];

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-babyfoot" });
  const board = h("div", { class: "g-babyfoot-board" });
  const info = h("div", { class: "turnmsg" });
  const canvas = h("canvas", { class: "g-babyfoot-cv", "aria-label": "Terrain de baby-foot" });
  const banner = h("div", { class: "g-babyfoot-banner" });
  const wrap = h("div", { class: "g-babyfoot-wrap" }, canvas, banner);
  el.append(board, info, wrap);
  root.append(el);
  const g = canvas.getContext("2d");
  let sizedAt = 0, W = 0, H = 600, dpr = 1, sc = 400, ox = 0, oy = 0;
  const resize = () => {
    const avail = el.clientWidth || root.clientWidth - 32;
    const nW = Math.max(260, Math.min(avail, 460));
    if (nW === W && canvas.width && sizedAt === innerHeight) return;
    sizedAt = innerHeight;
    W = nW;
    H = Math.round(Math.min(W * 1.85, Math.max(440, (innerHeight || 800) - 240)));
    sc = Math.min((W - 28) / F.w, (H - 28) / F.l);
    ox = (W - F.w * sc) / 2; oy = (H - F.l * sc) / 2;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + "px"; canvas.style.height = H + "px";
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  };

  const side = () => Math.max(0, ctx.state.order.indexOf(ctx.me));
  const playing = () => ctx.state.order.includes(ctx.me);
  // terrain -> écran (mon but en bas)
  const S = (x, y) => {
    const fx = side() === 0 ? x : F.w - x, fy = side() === 0 ? y : F.l - y;
    return { x: ox + fx * sc, y: oy + (F.l - fy) * sc };
  };

  // ---------------- animation
  let anim = null, queue = [], raf = 0, seenSeq = ctx0.state.last ? ctx0.state.last.seq : 0, drag = null, bannerT = 0;
  function play(last) {
    const sim = simulate(last.from, last.shot, envOf(ctx.state), true);
    anim = { last, sim, i: 0, t0: performance.now(), speed: queue.length ? 2.5 : 1, hitsDone: 0 };
    ctx.sfx.tap();
    const step = () => {
      const a = anim;
      if (!a) return;
      const fi = Math.floor(((performance.now() - a.t0) / 1000) * 60 * a.speed);
      a.i = Math.min(fi, a.sim.frames.length - 1);
      // petits bruits de contact
      paint();
      if (fi < a.sim.frames.length + 6) raf = requestAnimationFrame(step);
      else finish();
    };
    raf = requestAnimationFrame(step);
    function finish() {
      const L = last, me = playing() ? ctx.me : null;
      if (L.end.kind === "goal") {
        const mine = L.scorer === me;
        say(L.own ? "Contre son camp !" : "BUT !", L.own ? `Le but compte pour ${L.scorer === me ? "toi" : nameOf(ctx, L.scorer)}` : `${L.scorer === me ? "Bravo !" : nameOf(ctx, L.scorer) + " marque"}`, mine ? "ok" : "bad");
        mine ? (ctx.sfx.win(), ctx.buzz([40, 30, 60])) : ctx.sfx.bad();
      } else if (L.end.ctrl) { ctx.sfx.card(); }
      setTimeout(() => {
        anim = null;
        if (queue.length) play(queue.shift()); else { ui(); paint(); }
      }, L.end.kind === "goal" ? 1300 : 350);
    }
  }
  function say(t1, t2, cls) {
    clearTimeout(bannerT);
    banner.replaceChildren(h("b", null, t1), t2 ? h("span", null, t2) : null);
    banner.className = "g-babyfoot-banner show " + (cls || "");
    bannerT = setTimeout(() => (banner.className = "g-babyfoot-banner"), 1500);
  }

  // ---------------- dessin
  function field() {
    g.fillStyle = "#0E2A16"; g.fillRect(0, 0, W, H);
    const a = S(0, 0), b = S(F.w, F.l);
    const x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), fw = F.w * sc, fl = F.l * sc;
    // bois de la table
    g.fillStyle = "#5B3A1E"; g.beginPath(); g.roundRect ? g.roundRect(x0 - 12, y0 - 12, fw + 24, fl + 24, 16) : g.rect(x0 - 12, y0 - 12, fw + 24, fl + 24); g.fill();
    // pelouse rayée
    for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "#2E9E4E" : "#279045"; g.fillRect(x0, y0 + (fl * i) / 12, fw, fl / 12 + 1); }
    g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 2;
    g.strokeRect(x0 + 1, y0 + 1, fw - 2, fl - 2);
    g.beginPath(); g.moveTo(x0, y0 + fl / 2); g.lineTo(x0 + fw, y0 + fl / 2); g.stroke();
    g.beginPath(); g.arc(x0 + fw / 2, y0 + fl / 2, fw * 0.16, 0, 7); g.stroke();
    // surfaces
    const bw = fw * 0.5, bh = fl * 0.1;
    g.strokeRect(x0 + (fw - bw) / 2, y0, bw, bh); g.strokeRect(x0 + (fw - bw) / 2, y0 + fl - bh, bw, bh);
    // buts
    const gw = F.goal * 2 * sc;
    for (const [yy, col] of [[y0 - 10, side() === 0 ? TEAM[1][0] : TEAM[0][0]], [y0 + fl, side() === 0 ? TEAM[0][0] : TEAM[1][0]]]) {
      g.fillStyle = "#111"; g.fillRect(x0 + (fw - gw) / 2, yy, gw, 10);
      g.fillStyle = col; g.fillRect(x0 + (fw - gw) / 2 - 4, yy + (yy < y0 ? 0 : 7), 4, 3); g.fillRect(x0 + (fw + gw) / 2, yy + (yy < y0 ? 0 : 7), 4, 3);
    }
  }
  function rod(r, off, lifted, active) {
    const p = S(0, r.y);
    g.save();
    g.strokeStyle = active ? "#FFE680" : "rgba(220,226,236,.9)"; g.lineWidth = active ? 5 : 4;
    if (active) { g.shadowColor = "#FFE680"; g.shadowBlur = 12; }
    g.beginPath(); g.moveTo(ox - 14, p.y); g.lineTo(ox + F.w * sc + 14, p.y); g.stroke();
    g.restore();
    const [c1, c2] = TEAM[r.side];
    g.save(); g.globalAlpha = lifted ? 0.45 : 1;
    for (const mx of menX(r, off)) {
      const q = S(mx, r.y);
      const bw = F.mh * 2 * sc * 1.5, bl = 0.072 * sc;
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.ellipse(q.x + 2, q.y + 3, bw * 0.7, bl * 0.5, 0, 0, 7); g.fill();
      g.fillStyle = c2; g.beginPath(); g.roundRect ? g.roundRect(q.x - bw / 2, q.y - bl / 2, bw, bl, bw / 2) : g.rect(q.x - bw / 2, q.y - bl / 2, bw, bl); g.fill();
      g.fillStyle = c1; g.beginPath(); g.roundRect ? g.roundRect(q.x - bw / 2 + 1.5, q.y - bl / 2 + 1.5, bw - 3, bl - 3, bw / 2) : g.rect(q.x - bw / 2, q.y - bl / 2, bw, bl); g.fill();
      g.fillStyle = "#F5D0A9"; g.beginPath(); g.arc(q.x, q.y, bw * 0.36, 0, 7); g.fill();
      g.fillStyle = "#3B2A1A"; g.beginPath(); g.arc(q.x, q.y, bw * 0.36, Math.PI, 0); g.fill();
    }
    g.restore();
  }
  function ball(x, y) {
    const p = S(x, y), r = Math.max(5, F.br * sc * 1.15);
    g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.arc(p.x + 2, p.y + 3, r, 0, 7); g.fill();
    const gr = g.createRadialGradient(p.x - r * 0.4, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
    gr.addColorStop(0, "#fff"); gr.addColorStop(1, "#C9CCD6");
    g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
  }
  function idleOffsets(s) {
    const bs = RODS[s.ball.rod].side;
    return RODS.map((r) => (r.side !== bs || r.i === s.ball.rod ? alignOff(r, s.ball.x) : 0));
  }
  function paint() {
    const s = ctx.state;
    g.clearRect(0, 0, W, H);
    field();
    let bx, by, offs, shooterSide = null;
    if (anim) {
      const f = anim.sim.frames[anim.i];
      bx = f[0]; by = f[1]; offs = f.slice(2);
      shooterSide = RODS[anim.last.from.rod].side;
    } else { bx = s.ball.x; by = s.ball.y; offs = idleOffsets(s); }
    // la balle passe sous les barres : on la dessine avant celles-ci
    ball(bx, by);
    RODS.forEach((r) => rod(r, offs[r.i], shooterSide != null && r.side === shooterSide && r.i !== anim.last.from.rod, !anim && r.i === s.ball.rod && !s.done));
    if (!anim && drag && drag.p > 0.02) aim(s);
  }
  // flèche de visée et début de trajectoire
  function aim(s) {
    const shot = { a: drag.a, p: drag.p };
    const sim = simulate(s.ball, shot, envOf(s), true);
    let len = 0;
    g.save(); g.setLineDash([3, 7]); g.lineWidth = 3; g.lineCap = "round"; g.strokeStyle = "rgba(255,255,255,.9)";
    g.beginPath();
    const p0 = S(sim.frames[0][0], sim.frames[0][1]);
    g.moveTo(p0.x, p0.y);
    for (let i = 1; i < sim.frames.length && len < 0.24 + drag.p * 0.18; i++) {
      const [x1, y1] = sim.frames[i - 1], [x2, y2] = sim.frames[i];
      len += Math.hypot(x2 - x1, y2 - y1);
      const p = S(x2, y2); g.lineTo(p.x, p.y);
    }
    g.stroke(); g.restore();
    // jauge de puissance autour du doigt
    const col = drag.p > 0.8 ? "#FF5C5C" : drag.p > 0.5 ? "#FFC800" : "#5CFF8A";
    g.save(); g.strokeStyle = col; g.lineWidth = 6; g.lineCap = "round";
    g.beginPath(); g.arc(p0.x, p0.y, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * drag.p); g.stroke(); g.restore();
    g.save(); g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 2; g.beginPath(); g.moveTo(drag.x0, drag.y0); g.lineTo(drag.x, drag.y); g.stroke(); g.restore();
  }

  // ---------------- lance-pierre au doigt
  const rel = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const myTurn = () => !anim && !queue.length && toAct(ctx.state)[0] === ctx.me;
  canvas.addEventListener("pointerdown", (e) => {
    if (!myTurn()) return;
    e.preventDefault();
    const p = rel(e);
    drag = { x0: p.x, y0: p.y, x: p.x, y: p.y, a: 0, p: 0 };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const p = rel(e);
    drag.x = p.x; drag.y = p.y;
    const ax = drag.x0 - p.x, ay = drag.y0 - p.y;
    const len = Math.hypot(ax, ay);
    let ang = (Math.atan2(ax, -ay) * 180) / Math.PI;
    ang = Math.max(-LIM.a, Math.min(LIM.a, ang));
    drag.a = Math.round((side() === 0 ? ang : -ang) * 10) / 10;
    drag.p = Math.min(1, len / (W * 0.42));
    paint();
  });
  const release = () => {
    const d = drag; drag = null;
    if (!d || d.p < 0.06 || !myTurn()) { paint(); return; }
    ctx.act({ type: "shot", a: d.a, p: Math.round(d.p * 1000) / 1000 });
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", () => { drag = null; paint(); });

  function ui() {
    const s = ctx.state;
    const me = side();
    const box = (sd) => h("div", { class: "g-babyfoot-sc t" + sd + (sd === me ? " me" : "") },
      h("span", { class: "g-babyfoot-nm" }, sd === me && playing() ? "Toi" : nameOf(ctx, s.order[sd])),
      h("b", null, s.goals[s.order[sd]]));
    board.replaceChildren(box(1 - me), h("span", { class: "g-babyfoot-vs" }, `premier à ${s.target}`), box(me));
    const who = toAct(s)[0];
    const r = RODS[s.ball.rod];
    info.className = "turnmsg" + (who === ctx.me && !anim ? " me" : "");
    info.textContent = anim ? (anim.last.by === ctx.me ? "Ton tir part…" : `Tir de ${nameOf(ctx, anim.last.by)}…`) : s.done ? "Partie terminée" : who === ctx.me
      ? `À toi (${r.name}) : tire vers l'arrière, vise, lâche !`
      : `${nameOf(ctx, who)} prépare son tir (${r.name})…`;
  }

  function update(c) {
    ctx = c;
    const s = c.state;
    if (s.last && s.last.seq !== seenSeq) {
      seenSeq = s.last.seq;
      if (anim) queue.push(s.last); else play(s.last);
    }
    if (!anim) { ui(); paint(); } else ui();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(root);
  resize();
  ui(); paint();
  return { update, destroy() { cancelAnimationFrame(raf); clearTimeout(bannerT); ro.disconnect(); anim = null; } };
}
