import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { T, MU, TEAM_NAMES, simulate, toAct, holder, envOf, boulesPer, clampLanding } from "../games/petanque.js";
import { fx } from "../games/lib/flechettes_sons.js";

export const scoreOf = (s, id) => s.sc[s.tOf[id]];
export const scoreLabel = (score) => `${score} pt${score > 1 ? "s" : ""}`;

const TCOL = ["#1CB0F6", "#FF4B4B", "#FFC800"];
const GROUND = {
  terre: ["#C49A62", "#B68A52", "rgba(90,60,25,.25)"],
  gravier: ["#B8AE9C", "#A79C88", "rgba(60,55,45,.35)"],
  sable: ["#EAD7A4", "#DFC88E", "rgba(150,120,60,.22)"],
};
const PERFECT = 0.8;

export function mount(root, ctx0) {
  let ctx = ctx0;
  const el = h("div", { class: "g-petanque" });
  const info = h("div", { class: "turnmsg" });
  const board = h("div", { class: "g-petanque-board" });
  const canvas = h("canvas", { class: "g-petanque-canvas", "aria-label": "Terrain de pétanque" });
  const big = h("div", { class: "g-petanque-big" });
  const hint = h("div", { class: "g-petanque-hint" });
  const stage = h("div", { class: "g-petanque-stage" }, canvas, big, hint);
  const gaugeFill = h("div", { class: "g-petanque-gfill" });
  const gauge = h("div", { class: "g-petanque-gauge" }, h("div", { class: "g-petanque-gzone" }), gaugeFill, h("div", { class: "g-petanque-gmark" }));
  const controls = h("div", { class: "g-petanque-ctrl" });
  el.append(info, board, stage, controls);
  root.append(el);
  const g = canvas.getContext("2d");
  let W = 360, H = 460, dpr = 1;
  const resize = () => {
    W = Math.max(280, Math.min(root.clientWidth - 4, 460));
    H = Math.round(Math.max(300, Math.min(W * 1.28, (window.innerHeight || 800) - 430)));
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = W + "px"; canvas.style.height = H + "px";
    bgCache = null;
  };
  let bgCache = null, bgKey = "";
  resize();
  const ro = new ResizeObserver(() => { const old = W; resize(); if (old !== W) bgCache = null; });
  ro.observe(root);

  // ---------------- état d'affichage
  let view = snapshot(ctx.state);      // ce qui est dessiné (positions, cochonnet)
  let anim = null, queue = [], seenSeq = 0, raf = 0, alive = true, measure = null;
  let marker = null, tir = false, charging = null, lastMarkerKey = "";
  const cam = { y0: 5, S: W / 4, ty0: 5, tS: W / 4 };

  function snapshot(s) {
    return { coch: s.coch ? { ...s.coch } : null, boules: s.boules.map((b) => ({ ...b })), phase: s.phase, terrain: s.terrain, pebbles: s.pebbles, mene: s.mene };
  }
  function camTarget() {
    if (!view.coch || view.phase === "coch") {
      const S = Math.min(W / 4, H / 5.8);
      return { S, y0: T.zone[0] - 0.5 - (H / S - 5.8) / 2 };
    }
    const S = W / 4;
    return { S, y0: view.coch.y - (H / S) * 0.68 };
  }
  const sx = (x) => W / 2 + x * cam.S;
  const sy = (y) => H - (y - cam.y0) * cam.S;
  const wx = (px) => (px - W / 2) / cam.S;
  const wy = (py) => cam.y0 + (H - py) / cam.S;

  // ---------------- sol (en cache, en coordonnées terrain)
  function groundCache() {
    // texture du sol sur toute la longueur du terrain, 60 pixels par mètre
    const PX = 60;
    const c = document.createElement("canvas");
    c.width = 4.6 * PX; c.height = T.ymax * PX;
    const x = c.getContext("2d");
    const [c1, c2, dot] = GROUND[view.terrain] || GROUND.terre;
    x.fillStyle = "#3E6B2F"; x.fillRect(0, 0, c.width, c.height);
    const gx = (m) => (m + 2.3) * PX, gy = (m) => (T.ymax - m) * PX;
    const grd = x.createLinearGradient(gx(-2), 0, gx(2), 0);
    grd.addColorStop(0, c2); grd.addColorStop(0.5, c1); grd.addColorStop(1, c2);
    x.fillStyle = grd; x.fillRect(gx(-2), 0, 4 * PX, c.height);
    // grain
    let sd = 12345;
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 4200; i++) {
      x.fillStyle = i % 3 ? dot : "rgba(255,255,255,.12)";
      const r = view.terrain === "gravier" ? 0.6 + rnd() * 1.8 : 0.4 + rnd() * 1.1;
      x.beginPath(); x.arc(gx(-2) + rnd() * 4 * PX, rnd() * c.height, r, 0, 7); x.fill();
    }
    if (view.terrain === "sable") {
      x.strokeStyle = "rgba(160,120,50,.18)"; x.lineWidth = 2;
      for (let yy = 0; yy < c.height; yy += 22) { x.beginPath(); for (let xx = gx(-2); xx < gx(2); xx += 6) x.lineTo(xx, yy + Math.sin(xx * 0.05 + yy) * 4); x.stroke(); }
    }
    // cailloux qui dévient (gravier)
    for (const p of view.pebbles || []) {
      x.fillStyle = "rgba(0,0,0,.3)"; x.beginPath(); x.ellipse(gx(p[0]) + 1, gy(p[1]) + 1.5, 4, 3, 0.4, 0, 7); x.fill();
      x.fillStyle = "#8D8576"; x.beginPath(); x.ellipse(gx(p[0]), gy(p[1]), 4, 3, 0.4, 0, 7); x.fill();
      x.fillStyle = "rgba(255,255,255,.35)"; x.beginPath(); x.arc(gx(p[0]) - 1, gy(p[1]) - 1, 1.2, 0, 7); x.fill();
    }
    // bordures en bois
    x.fillStyle = "#6B4423"; x.fillRect(gx(-2) - 8, 0, 8, c.height); x.fillRect(gx(2), 0, 8, c.height);
    x.fillStyle = "#8B5A2B"; x.fillRect(gx(-2) - 8, 0, 3, c.height); x.fillRect(gx(2), 0, 3, c.height);
    // cercle de lancer
    x.strokeStyle = "rgba(255,255,255,.85)"; x.lineWidth = 3; x.beginPath(); x.arc(gx(0), gy(1), 0.25 * PX, 0, 7); x.stroke();
    // distances
    x.fillStyle = "rgba(255,255,255,.5)"; x.font = "800 13px Nunito, sans-serif"; x.textAlign = "left";
    for (let m = 3; m <= 13; m++) { x.fillRect(gx(-2), gy(m + 1) - 1, 10, 2); x.fillText(`${m} m`, gx(-2) + 13, gy(m + 1) + 4); }
    c._px = PX;
    return c;
  }

  function drawBoule(x, y, team, opts = {}) {
    const r = T.RB * cam.S * (opts.scale || 1);
    const X = sx(x), Y = sy(y) - (opts.z || 0) * cam.S * 0.55;
    g.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    // ombre au sol
    const sh = 1 + (opts.z || 0) * 0.6;
    g.fillStyle = `rgba(0,0,0,${0.32 / sh})`; g.beginPath(); g.ellipse(sx(x) + r * 0.25 * sh, sy(y) + r * 0.3, r * sh, r * 0.8 * sh, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(X - r * 0.4, Y - r * 0.45, r * 0.1, X, Y, r);
    gr.addColorStop(0, "#FFFFFF"); gr.addColorStop(0.25, "#D8DCE3"); gr.addColorStop(0.75, "#8A909C"); gr.addColorStop(1, "#4D525C");
    g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill();
    // stries de l'équipe
    g.strokeStyle = TCOL[team] || "#fff"; g.lineWidth = Math.max(1.5, r * 0.22);
    g.beginPath(); g.ellipse(X, Y, r * 0.92, r * 0.42, -0.5, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(X, Y, r * 0.42, r * 0.92, -0.5, 0, 7); g.stroke();
    g.globalAlpha = 1;
  }
  function drawCoch(x, y, opts = {}) {
    const r = Math.max(4, T.RC * cam.S * 1.15) * (opts.scale || 1);
    const X = sx(x), Y = sy(y) - (opts.z || 0) * cam.S * 0.55;
    g.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
    g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.ellipse(sx(x) + 1.5, sy(y) + 1.5, r, r * 0.8, 0, 0, 7); g.fill();
    const gr = g.createRadialGradient(X - r * 0.4, Y - r * 0.4, 0.5, X, Y, r);
    gr.addColorStop(0, "#FFF3B0"); gr.addColorStop(0.4, "#FFB020"); gr.addColorStop(1, "#C25E00");
    g.fillStyle = gr; g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill();
    g.globalAlpha = 1;
  }

  function drawMinimap(objs) {
    const mh = Math.min(140, H * 0.32), mw = mh * (4 / T.ymax) + 8;
    const mx = W - mw - 8, my = 8, k = (mh - 8) / T.ymax;
    g.fillStyle = "rgba(20,15,10,.55)"; g.beginPath(); g.roundRect ? g.roundRect(mx, my, mw, mh, 8) : g.rect(mx, my, mw, mh); g.fill();
    const px = (x) => mx + 4 + (x + 2) * k, py = (y) => my + 4 + (T.ymax - y) * k;
    g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(px(-2), py(T.ymax), 4 * k, T.ymax * k);
    g.strokeStyle = "#fff"; g.lineWidth = 1; g.strokeRect(px(-2), py(cam.y0 + H / cam.S), 4 * k, (H / cam.S) * k);
    g.fillStyle = "#fff"; g.beginPath(); g.arc(px(0), py(1), 2, 0, 7); g.fill();
    for (const o of objs) {
      if (o.c) { g.fillStyle = "#FFB020"; g.beginPath(); g.arc(px(o.x), py(o.y), 2.2, 0, 7); g.fill(); }
      else { g.fillStyle = TCOL[o.t] || "#ddd"; g.beginPath(); g.arc(px(o.x), py(o.y), 2.4, 0, 7); g.fill(); }
    }
  }

  // ---------------- image
  function frame(now) {
    if (!alive) return;
    const s = ctx.state;
    const tg = camTarget();
    cam.S += (tg.S - cam.S) * 0.12; cam.y0 += (tg.y0 - cam.y0) * 0.12;
    const key = view.terrain + ":" + view.mene + ":" + (view.pebbles || []).length;
    if (!bgCache || bgKey !== key) { bgCache = groundCache(); bgKey = key; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sol
    const PX = bgCache._px, scl = cam.S / PX;
    g.fillStyle = "#3E6B2F"; g.fillRect(0, 0, W, H);
    g.drawImage(bgCache, sx(-2.3), sy(T.ymax), bgCache.width * scl, bgCache.height * scl);
    // zone du cochonnet
    if (view.phase === "coch" && !anim) {
      g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(sx(-T.zoneX), sy(T.zone[1]), 2 * T.zoneX * cam.S, (T.zone[1] - T.zone[0]) * cam.S);
      g.strokeStyle = "rgba(255,255,255,.7)"; g.setLineDash([6, 6]); g.lineWidth = 2;
      g.strokeRect(sx(-T.zoneX), sy(T.zone[1]), 2 * T.zoneX * cam.S, (T.zone[1] - T.zone[0]) * cam.S); g.setLineDash([]);
      g.fillStyle = "#fff"; g.font = "800 12px Nunito, sans-serif"; g.textAlign = "center";
      g.fillText("Zone du cochonnet (6 à 10 m)", W / 2, sy(T.zone[1]) - 8);
    }
    // objets
    const objs = [];
    if (anim) {
      const fr = anim.sim.frames[Math.min(anim.i, anim.sim.frames.length - 1)];
      const isC = anim.last.kind === "coch";
      const before = anim.last.before;
      if (fr.f) {
        before.forEach((o) => objs.push({ x: o.x, y: o.y, c: o.k === "c", t: o.t }));
        objs.push({ x: fr.f[0], y: fr.f[1], z: fr.f[2], c: isC, t: anim.last.t, fly: true });
      } else {
        fr.o.forEach((p, i) => {
          const src = i < before.length ? before[i] : { k: isC ? "c" : "t", t: anim.last.t };
          objs.push({ x: p[0], y: p[1], c: src.k === "c", t: src.t, out: p[2] });
        });
      }
      // sons
      if (!anim.done) {
        while (anim.ev < anim.sim.events.length && anim.sim.events[anim.ev][0] <= anim.i) {
          const e = anim.sim.events[anim.ev++];
          if (e[1] === "hit") fx.clack(e[2] * 1.5); else if (e[1] === "out") fx.miss();
        }
        if (anim.i === anim.sim.flyN) { fx.land(); if (!isC) fx.roll(0.5); }
        anim.i++;
        if (anim.i >= anim.sim.frames.length) landed();
      }
    } else {
      if (view.coch) objs.push({ x: view.coch.x, y: view.coch.y, c: true });
      view.boules.forEach((b) => objs.push({ x: b.x, y: b.y, t: b.t }));
    }
    // qui tient le point (hors animation)
    let pointIdx = -1;
    if (!anim && view.coch && view.boules.length) {
      let bd = Infinity;
      objs.forEach((o, i) => { if (!o.c) { const d = Math.hypot(o.x - view.coch.x, o.y - view.coch.y); if (d < bd) { bd = d; pointIdx = i; } } });
    }
    // dessin, du plus loin au plus près
    const order = objs.map((o, i) => i).sort((a, b) => objs[b].y - objs[a].y);
    for (const i of order) {
      const o = objs[i];
      if (o.fly) continue;
      const alpha = o.out ? 0.25 : 1;
      if (i === pointIdx && !measure) {
        const pr = T.RB * cam.S + 5 + Math.sin(now / 200) * 1.5;
        g.strokeStyle = "rgba(255,214,0,.9)"; g.lineWidth = 2.5; g.beginPath(); g.arc(sx(o.x), sy(o.y), pr, 0, 7); g.stroke();
      }
      if (o.c) drawCoch(o.x, o.y, { alpha }); else drawBoule(o.x, o.y, o.t, { alpha });
    }
    // mesure de fin de mène
    if (measure) drawMeasure(measure);
    // boule en vol par-dessus tout
    for (const o of objs) if (o.fly) { if (o.c) drawCoch(o.x, o.y, { z: o.z, scale: 1 + o.z * 0.3 }); else drawBoule(o.x, o.y, o.t, { z: o.z, scale: 1 + o.z * 0.3 }); }
    // repère de visée
    if (marker && canPlay() && !anim) drawMarker();
    drawMinimap(objs.filter((o) => !o.out));
    // jauge
    if (charging) {
      const v = gaugeValue(now);
      gaugeFill.style.width = (v * 100).toFixed(1) + "%";
      gaugeFill.style.background = Math.abs(v - PERFECT) < 0.08 ? "#58CC02" : Math.abs(v - PERFECT) < 0.18 ? "#FFC800" : "#FF4B4B";
    }
    raf = requestAnimationFrame(frame);
  }

  function drawMarker() {
    const s = ctx.state;
    const [mx, my] = marker;
    const X = sx(mx), Y = sy(my);
    const isC = s.phase === "coch";
    const col = isC ? "#FFB020" : tir ? "#FF5A5A" : "#FFFFFF";
    // trajectoire depuis le cercle
    g.strokeStyle = "rgba(255,255,255,.45)"; g.lineWidth = 2; g.setLineDash([4, 7]);
    g.beginPath(); g.moveTo(sx(T.circle[0]), sy(T.circle[1])); g.quadraticCurveTo((sx(T.circle[0]) + X) / 2, Math.min(sy(T.circle[1]), Y) - 60, X, Y); g.stroke(); g.setLineDash([]);
    // roulé estimé (pointer)
    if (!isC && !tir) {
      const [ox, oy] = T.circle, d = Math.hypot(mx - ox, my - oy), ux = (mx - ox) / d, uy = (my - oy) / d;
      const roll = (0.12 * d + 0.35) * (MU.terre / (MU[s.terrain] || MU.terre));
      g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = T.RB * cam.S * 2; g.lineCap = "round"; g.globalAlpha = 0.18;
      g.beginPath(); g.moveTo(X, Y); g.lineTo(sx(mx + ux * roll), sy(my + uy * roll)); g.stroke(); g.globalAlpha = 1;
    }
    const r = isC ? 12 : T.RB * cam.S + 4;
    g.strokeStyle = col; g.lineWidth = 2.5;
    g.beginPath(); g.arc(X, Y, r, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(X - r - 6, Y); g.lineTo(X - r + 4, Y); g.moveTo(X + r - 4, Y); g.lineTo(X + r + 6, Y);
    g.moveTo(X, Y - r - 6); g.lineTo(X, Y - r + 4); g.moveTo(X, Y + r - 4); g.lineTo(X, Y + r + 6); g.stroke();
    g.fillStyle = "rgba(0,0,0,.6)"; g.font = "900 11px Nunito, sans-serif"; g.textAlign = "center";
    const label = isC ? "Cochonnet" : tir ? "Tir ici" : "Chute ici";
    const tw = g.measureText(label).width + 12;
    g.beginPath(); g.roundRect ? g.roundRect(X - tw / 2, Y + r + 8, tw, 18, 9) : g.rect(X - tw / 2, Y + r + 8, tw, 18); g.fill();
    g.fillStyle = "#fff"; g.fillText(label, X, Y + r + 21);
  }

  function drawMeasure(m) {
    const c = m.coch;
    if (!c) return;
    const lines = m.lines;
    for (const L of lines) {
      g.strokeStyle = L.win ? "#FFD43B" : "rgba(255,255,255,.75)"; g.lineWidth = L.win ? 2.5 : 1.5; g.setLineDash(L.win ? [] : [4, 4]);
      g.beginPath(); g.moveTo(sx(c.x), sy(c.y)); g.lineTo(sx(L.x), sy(L.y)); g.stroke(); g.setLineDash([]);
      const mx = (sx(c.x) + sx(L.x)) / 2, my = (sy(c.y) + sy(L.y)) / 2;
      const txt = `${Math.round(L.d * 100)} cm`;
      g.font = "900 11px Nunito, sans-serif"; g.textAlign = "center";
      const tw = g.measureText(txt).width + 10;
      g.fillStyle = L.win ? "#FFD43B" : "rgba(0,0,0,.65)"; g.beginPath(); g.roundRect ? g.roundRect(mx - tw / 2, my - 9, tw, 17, 8) : g.rect(mx - tw / 2, my - 9, tw, 17); g.fill();
      g.fillStyle = L.win ? "#3B2500" : "#fff"; g.fillText(txt, mx, my + 4);
      if (L.win) { g.strokeStyle = "#FFD43B"; g.lineWidth = 3; g.beginPath(); g.arc(sx(L.x), sy(L.y), T.RB * cam.S + 4, 0, 7); g.stroke(); }
    }
  }

  // ---------------- lecture d'un lancer
  function play(last) {
    const s = ctx.state;
    const objs0 = last.kind === "coch" ? [] : last.before.map((o) => ({ x: o.x, y: o.y, r: o.k === "c" ? T.RC : T.RB, m: o.k === "c" ? 0.35 : 1, k: o.k }));
    const sim = simulate(objs0, last.thr, last.env || envOf(s), true);
    anim = { last, sim, i: 0, ev: 0, done: false };
    if (last.kind === "coch") { view.phase = "coch"; view.coch = null; view.boules = []; }
    fx.whoosh();
    hint.textContent = "";
    controls.replaceChildren();
  }
  let holdT = 0;
  function landed() {
    const last = anim.last, sim = anim.sim;
    anim.done = true; anim.i = sim.frames.length - 1;
    // l'état affiché suit la fin de la simulation
    if (last.kind === "coch") { const c = sim.objs[0]; view.coch = { x: c.x, y: Math.max(T.zone[0], Math.min(T.zone[1], c.y)) }; view.phase = "jeu"; }
    else {
      const nb = [];
      sim.objs.forEach((o, i) => {
        if (i === 0) { view.coch = o.out ? null : { x: o.x, y: o.y }; return; }
        if (o.out) return;
        const src = i < last.before.length ? last.before[i] : { t: last.t };
        nb.push({ x: o.x, y: o.y, t: src.t });
      });
      view.boules = nb;
    }
    let wait = 450;
    if (last.kind !== "coch") {
      const out = sim.objs[sim.objs.length - 1].out;
      if (out) say("Boule morte", " bad");
      else if (last.kind === "tir" && sim.events.some((e) => e[1] === "hit" && e[2] > 1.5)) { say("Tir réussi !", " gold"); ctx.sfx.coin(); }
    }
    if (last.end) {
      wait = 2900;
      const e = last.end;
      measure = buildMeasure(e);
      const s = ctx.state;
      const name = e.team == null ? null : teamLabel(s, e.team);
      if (!e.coch && e.team == null) say("Cochonnet sorti : mène nulle", " small");
      else if (e.team == null) say("Mène nulle", " small");
      else { say(`${name} +${e.pts}`, " gold", TCOL[e.team]); if (s.teams[e.team].includes(ctx.me)) ctx.sfx.win(); else ctx.sfx.ok(); }
    }
    clearTimeout(holdT);
    holdT = setTimeout(() => {
      big.className = "g-petanque-big";
      measure = null;
      anim = null;
      if (queue.length) { play(queue.shift()); return; }
      view = snapshot(ctx.state);
      ui();
    }, wait);
  }
  function buildMeasure(e) {
    const c = e.cochPos;
    if (!c) return { coch: null, lines: [] };
    const ds = e.boules.map((b) => ({ ...b, d: Math.hypot(b.x - c.x, b.y - c.y) })).sort((a, b) => a.d - b.d);
    const lines = [];
    if (e.team != null) {
      const other = ds.find((b) => b.t !== e.team);
      ds.forEach((b) => { if (b.t === e.team && (!other || b.d < other.d)) lines.push({ ...b, win: true }); });
      if (other) lines.push({ ...other, win: false });
    }
    return { coch: c, lines };
  }
  function say(txt, cls = "", color) {
    big.textContent = txt;
    big.style.color = color || "";
    big.className = "g-petanque-big show" + cls;
  }

  // ---------------- visée
  const rel = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const canPlay = () => !anim && !queue.length && !ctx.state.done && toAct(ctx.state).includes(ctx.me);
  let touching = false;
  const setMarker = (e) => {
    const [px, py] = rel(e);
    const isC = ctx.state.phase === "coch";
    marker = clampLanding(wx(px), wy(py - 36), isC ? "coch" : "b");
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (!canPlay()) return;
    touching = true; canvas.setPointerCapture(e.pointerId); setMarker(e); ctx.sfx.tap();
  });
  canvas.addEventListener("pointermove", (e) => { if (touching && canPlay()) setMarker(e); });
  canvas.addEventListener("pointerup", () => { touching = false; });
  canvas.addEventListener("pointercancel", () => { touching = false; });

  function defaultMarker() {
    const s = ctx.state;
    if (s.phase === "coch") return [0, 8];
    const c = s.coch;
    if (tir) {
      const t = s.tOf[ctx.me];
      const opp = s.boules.filter((b) => b.t !== t).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0];
      if (opp) return [opp.x, opp.y];
    }
    const [ox, oy] = T.circle, d = Math.hypot(c.x - ox, c.y - oy);
    const roll = (0.12 * d + 0.35) * (MU.terre / (MU[s.terrain] || MU.terre));
    return clampLanding(c.x - ((c.x - ox) / d) * roll, c.y - ((c.y - oy) / d) * roll, "b");
  }

  // jauge : monte puis redescend
  const gaugeValue = (now) => { const t = ((now - charging.t0) / 1000) / 0.85; const k = t % 2; return k < 1 ? k : 2 - k; };
  function throwNow(v) {
    const s = ctx.state;
    const [mx, my] = marker;
    if (s.phase === "coch") { ctx.act({ type: "coch", x: Math.round(mx * 1000) / 1000, y: Math.round(my * 1000) / 1000 }); return; }
    const [ox, oy] = T.circle, d = Math.hypot(mx - ox, my - oy), ux = (mx - ox) / d, uy = (my - oy) / d;
    const e = v - PERFECT;
    const along = e * (tir ? 2.2 : 2.6), lat = e * 0.3;
    ctx.act({ type: "boule", x: Math.round((mx + ux * along + uy * lat) * 1000) / 1000, y: Math.round((my + uy * along - ux * lat) * 1000) / 1000, tir });
  }

  // ---------------- interface
  function teamLabel(s, t) {
    const tm = s.teams[t];
    if (tm.length === 1) return nameOf(ctx, tm[0]);
    return TEAM_NAMES[t] || `Équipe ${t + 1}`;
  }
  function drawBoard() {
    const s = ctx.state;
    const hd = anim ? null : holder(s);
    const cur = toAct(s)[0];
    board.replaceChildren(h("div", { class: "g-petanque-teams" }, s.teams.map((tm, t) =>
      h("div", { class: "g-petanque-team" + (tm.includes(cur) && !s.done ? " cur" : ""), style: { "--c": TCOL[t] } },
        h("div", { class: "g-petanque-tname" }, h("span", { class: "g-petanque-dot" }), h("span", { class: "g-petanque-tn" }, teamLabel(s, t)), hd === t ? h("span", { class: "g-petanque-pt" }, "point") : ""),
        h("div", { class: "g-petanque-tsc" }, h("b", null, s.sc[t]), h("small", null, `/ ${s.target}`)),
        h("div", { class: "g-petanque-left" }, tm.map((id) => h("span", { class: "g-petanque-pl", title: nameOf(ctx, id) },
          tm.length > 1 ? h("i", null, nameOf(ctx, id).slice(0, 6)) : "",
          Array.from({ length: boulesPer(tm) }, (_, k) => h("span", { class: "g-petanque-b" + (k < s.left[id] ? "" : " used") }))))),
      ))));
  }
  function ui() {
    const s = ctx.state;
    const mine = canPlay();
    const cur = toAct(s)[0];
    info.className = "turnmsg" + (mine ? " me" : "");
    const hd = holder(s);
    if (s.done) info.textContent = "Partie terminée";
    else if (s.phase === "coch") info.textContent = mine ? `Mène ${s.mene} : à toi de lancer le cochonnet !` : `Mène ${s.mene} : ${nameOf(ctx, cur)} lance le cochonnet`;
    else info.textContent = mine ? (hd == null ? "À toi de jouer !" : `À toi : ${hd === s.tOf[ctx.me] ? "ton équipe tient le point, à toi de finir" : "reprends le point !"}`) : `${nameOf(ctx, cur)} joue`;
    drawBoard();
    if (mine) {
      const key = s.mene + ":" + s.phase + ":" + s.boules.length + ":" + (s.last ? s.last.seq : 0);
      if (key !== lastMarkerKey || !marker) { lastMarkerKey = key; tir = false; marker = defaultMarker(); }
      hint.textContent = s.phase === "coch" ? "Touche la zone pour placer le cochonnet." : tir ? "Tirer : touche la boule à chasser, ta boule tombera pile dessus." : "Touche le terrain là où ta boule doit tomber. Elle roulera encore un peu (bande claire).";
      const launch = h("button", { class: "btn green g-petanque-go" }, s.phase === "coch" ? "Lancer le cochonnet" : "Maintiens, relâche dans le vert");
      if (s.phase === "coch") launch.onclick = () => { ctx.sfx.tap(); throwNow(0); };
      else {
        launch.addEventListener("pointerdown", (e) => { if (!canPlay()) return; e.preventDefault(); launch.setPointerCapture(e.pointerId); charging = { t0: performance.now() }; gauge.classList.add("on"); });
        const release = () => {
          if (!charging) return;
          const v = gaugeValue(performance.now());
          charging = null; gauge.classList.remove("on");
          if (canPlay()) throwNow(v);
        };
        launch.addEventListener("pointerup", release);
        launch.addEventListener("pointercancel", () => { charging = null; gauge.classList.remove("on"); });
      }
      const seg = s.phase === "coch" ? "" : h("div", { class: "seg g-petanque-seg" },
        h("button", { class: tir ? "" : "on", onclick: () => { tir = false; marker = defaultMarker(); ctx.sfx.tap(); ui(); } }, "🎯 Pointer"),
        h("button", { class: tir ? "on" : "", onclick: () => { tir = true; marker = defaultMarker(); ctx.sfx.tap(); ui(); } }, "💥 Tirer"));
      controls.replaceChildren(s.phase === "coch" ? "" : gauge, h("div", { class: "g-petanque-row" }, seg, launch));
    } else {
      hint.textContent = "";
      controls.replaceChildren();
    }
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
    if (!anim && !queue.length) { view = snapshot(s); ui(); } else drawBoard();
  }
  seenSeq = ctx0.state.last ? ctx0.state.last.seq : 0;
  const t0 = camTarget(); cam.S = t0.S; cam.y0 = t0.y0;
  ui();
  raf = requestAnimationFrame(frame);
  return { update, destroy() { alive = false; cancelAnimationFrame(raf); clearTimeout(holdT); ro.disconnect(); } };
}
