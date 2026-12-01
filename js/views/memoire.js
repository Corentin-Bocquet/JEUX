import { h, prefs } from "../ui.js";
import { newRun, press, update as stepRun } from "../games/memoire.js";
import { arcadeKit } from "../games/lib/blocs_arcade_view.js";

const suite = (n) => (n ? "Suite de " + n : "Aucune suite");
export const scoreOf = (s, id) => "🎵 " + s.p[id].sc;
export const scoreLabel = (score) => suite(score);

const PAD = [
  { name: "Vert", cls: "green", f: 329.63 },
  { name: "Rouge", cls: "red", f: 440 },
  { name: "Jaune", cls: "yellow", f: 554.37 },
  { name: "Bleu", cls: "blue", f: 659.25 },
];

// notes (Web Audio) : une par touche, plus un son grave pour l'erreur
let ac = null;
function note(freq, ms, type = "triangle", vol = 0.16) {
  if (!prefs.sound) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === "suspended") ac.resume();
    const t = ac.currentTime, d = ms / 1000;
    const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    o2.type = "sine"; o2.frequency.value = freq * 2;
    const g2 = ac.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.setValueAtTime(vol, t + Math.max(0.02, d - 0.06));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.08);
    o.connect(g); o2.connect(g2).connect(g); g.connect(ac.destination);
    o.start(t); o2.start(t); o.stop(t + d + 0.1); o2.stop(t + d + 0.1);
  } catch {}
}

export function mount(root, ctx0) {
  const P = "g-memoire";
  const kit = arcadeKit(ctx0, P, { unit: suite });
  const el = h("div", { class: P });
  const scoreEl = h("b", null, "0");
  const hud = h("div", { class: P + "-hud" }, kit.clock, h("div", { class: P + "-score" }, h("small", null, "Record"), scoreEl), kit.place);
  const hubT = h("div", { class: P + "-hubt" }), hubN = h("div", { class: P + "-hubn" }), hubS = h("div", { class: P + "-hubs" });
  const hub = h("div", { class: P + "-hub" }, hubT, hubN, hubS);
  let g = null, flashT = {};
  const pads = PAD.map((p, i) => {
    const b = h("button", { type: "button", class: P + "-pad " + p.cls, "aria-label": p.name + " (touche " + (i + 1) + ")" });
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); tap(i); });
    b.addEventListener("contextmenu", (e) => e.preventDefault());
    return b;
  });
  const ring = h("div", { class: P + "-ring" }, ...pads, hub, kit.count, kit.over);
  const livesEl = h("div", { class: P + "-lives" });
  const help = h("div", { class: P + "-help" });
  el.append(hud, ring, livesEl, help);
  root.append(el);

  function light(i, ms) {
    pads[i].classList.add("lit");
    clearTimeout(flashT[i]);
    flashT[i] = setTimeout(() => pads[i].classList.remove("lit"), ms);
  }
  function tap(i) {
    if (!g || kit.ended || kit.phase() !== "play" || g.phase !== "input") return;
    const ok = press(g, i);
    if (ok === null) return;
    light(i, 200);
    if (ok) note(PAD[i].f, 220);
    afterEvents();
  }
  const onKey = (e) => {
    const i = { 1: 0, 2: 1, 3: 2, 4: 3 }[e.key];
    if (i == null || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); tap(i);
  };
  window.addEventListener("keydown", onKey);

  function afterEvents() {
    const c = kit.ctx;
    for (const ev of g.ev) {
      if (ev.t === "note") { light(ev.pad, ev.ms); note(PAD[ev.pad].f, ev.ms); }
      else if (ev.t === "yourturn") { c.buzz(10); }
      else if (ev.t === "good") { ring.classList.remove("good"); void ring.offsetWidth; ring.classList.add("good"); c.sfx.ok(); kit.report(ev.L, {}, true); }
      else if (ev.t === "bad") {
        note(110, 450, "sawtooth", 0.12); c.buzz(120);
        ring.classList.remove("bad"); void ring.offsetWidth; ring.classList.add("bad");
        if (ev.want >= 0) light(ev.want, 900); // montre la bonne couleur
      } else if (ev.t === "over") { if (!ev.won) c.sfx.lose(); }
    }
    g.ev = [];
  }

  function reset() {
    const s = kit.ctx.state, me = s.p[kit.ctx.me];
    // reprise après rechargement : on repart de la suite suivante
    g = me ? newRun(s.notes, { speed: s.speed, lives: s.lives, from: me.sc + 1 }) : null;
    pads.forEach((p) => p.classList.remove("lit"));
  }

  function paintHub() {
    const ph = kit.phase();
    let t = "", n = "", sub = "";
    if (!g) t = "Spectateur";
    else if (ph === "count") { t = ""; n = ""; sub = ""; }
    else if (g.over || kit.ended) { t = "Terminé"; n = g.score; sub = suite(g.score); }
    else if (g.phase === "show" || g.phase === "pause") { t = "Regarde"; n = g.L; sub = g.L > 1 ? g.L + " notes" : "1 note"; }
    else if (g.phase === "input") { t = "À toi !"; n = `${g.idx} / ${g.L}`; sub = "Rejoue la suite"; }
    else if (g.phase === "good") { t = "Bravo !"; n = "✓"; sub = "Une note de plus"; }
    else if (g.phase === "bad") { t = g.lives > 0 ? "Raté !" : "Perdu !"; n = "✗"; sub = g.lives > 0 ? "On recommence" : "Plus de vie"; }
    hubT.textContent = t; hubN.textContent = n; hubS.textContent = sub;
    hub.className = P + "-hub " + (g ? (g.phase === "input" && ph === "play" && !kit.ended ? "you" : g.phase) : "");
    ring.classList.toggle("wait", !!g && g.phase !== "input");
    el.dataset.phase = g && ph === "play" && !kit.ended ? g.phase : "";
    el.dataset.need = g && g.phase === "input" ? g.notes[g.idx] : "";
  }

  let raf = 0, last = performance.now();
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(80, ts - last); last = ts;
    const ph = kit.phase(), s = kit.ctx.state;
    if (g && ph === "play" && !g.over && !kit.ended) { stepRun(g, dt); if (g.ev.length) afterEvents(); }
    if (g) {
      const score = g.score;
      if (g.over || ph === "time") kit.end(score);
      else if (ph === "play") kit.report(score);
      scoreEl.textContent = score;
      livesEl.textContent = s.lives > 1 ? "❤️".repeat(g.lives) + "🖤".repeat(Math.max(0, s.lives - g.lives)) : "❤️ Une seule vie : pas d'erreur !";
      kit.paint(score);
    } else kit.paint(0);
    paintHub();
  }
  help.textContent = "Touches 1 à 4 au clavier";
  function updateCtx(c) { if (kit.sync(c)) reset(); }
  updateCtx(ctx0);
  raf = requestAnimationFrame(frame);
  return {
    update: updateCtx,
    destroy() { cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); Object.values(flashT).forEach(clearTimeout); },
  };
}
