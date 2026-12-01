import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { fmtJ, fmtNet } from "../games/lib/roulette_jetons.js";
import { LEN, TICK_MS, JUMPS, placeN, betWins, oddsOf } from "../games/courses.js";

export const scoreOf = (s, id) => fmtJ(s.bank[id] - (s.phase === "race" && !s.done ? s.net[id] : 0));
export const scoreLabel = (sc) => `${fmtJ(sc)} jetons`;

const AMOUNTS = [10, 25, 50, 100, 250];
const cote = (x) => String(x).replace(".", ",");
const EV_TXT = { depart: "rate son départ !", sprint: "accélère !", faux: "fait un faux pas…", chute: "chute à l'obstacle ! 💥" };

export function mount(root, ctx0) {
  const el = h("div", { class: "g-courses" });
  root.append(el);
  let ctx = ctx0, stage = [], amt = 1, sentRace = 0, phaseKey = "";
  let animRace = 0, revealed = 0, raf = 0, track = null;
  const s0 = () => ctx.state;
  const mineReady = () => s0().ready.includes(ctx.me);
  const stagedTotal = () => stage.reduce((a, b) => a + b[2], 0);

  function head() {
    const s = s0();
    return h("div", { class: "g-courses-head" },
      h("div", null, h("div", { class: "g-courses-title" }, `🏁 Course ${s.raceNo} / ${s.races}`),
        h("div", { class: "g-courses-sub" }, `${s.steeple ? "Steeple, 3 obstacles" : "Plat"} · ${s.n} partants · placé = ${placeN(s)} premiers`)),
      h("div", { class: "g-courses-bank" }, h("small", null, "Ton tapis"), h("b", null, "🪙 " + fmtJ(s.bank[ctx.me] - (s.phase === "bet" && !mineReady() ? stagedTotal() : 0) - (s.phase === "race" && revealed !== s.raceNo ? s.net[ctx.me] : 0)))));
  }
  const saddle = (s, i) => h("span", { class: "g-courses-saddle", style: { background: s.field[i].col } }, String(i + 1));

  function add(i, kind) {
    const s = s0();
    if (s.phase !== "bet" || mineReady() || sentRace === s.raceNo) return;
    const left = s.bank[ctx.me] - stagedTotal();
    if (left <= 0) { ctx.toast("Plus de jetons disponibles", "err"); ctx.sfx.bad(); return; }
    stage.push([i, kind, Math.min(AMOUNTS[amt], left)]);
    ctx.sfx.coin();
    draw();
  }
  function send() {
    const s = s0();
    if (mineReady() || sentRace === s.raceNo) return;
    sentRace = s.raceNo;
    const m = {};
    for (const [i, k, a] of stage) { const key = i + k; m[key] = m[key] ? [i, k, m[key][2] + a] : [i, k, a]; }
    ctx.sfx.tap();
    ctx.act({ type: "bets", bets: Object.values(m) }).then((ok) => { if (!ok) { sentRace = 0; draw(); } });
    draw();
  }

  function betZone() {
    const s = s0();
    const locked = mineReady() || sentRace === s.raceNo || s.bank[ctx.me] <= 0;
    const mine = locked ? s.bets[ctx.me] : stage;
    const sum = (i, k) => mine.filter((b) => b[0] === i && b[1] === k).reduce((a, b) => a + b[2], 0);
    const fav = Math.min(...s.field.map((f) => f.win));
    const list = h("div", { class: "g-courses-field" }, s.field.map((f, i) => h("div", { class: "g-courses-horse", style: { "--hc": f.col } },
      saddle(s, i),
      h("div", { class: "g-courses-hname" }, h("b", null, f.name, f.win === fav ? h("span", { class: "g-courses-fav" }, "favori") : null),
        h("small", null, "Forme ", f.form.split("-").map((x) => h("i", { class: x === "1" ? "w" : Number(x) <= 3 ? "p" : "" }, x)))),
      ...["g", "p"].map((k) => h("button", { class: "g-courses-odd " + k + (sum(i, k) ? " on" : ""), disabled: locked, onclick: () => add(i, k), "aria-label": `${k === "g" ? "Gagnant" : "Placé"} ${f.name}, cote ${cote(k === "g" ? f.win : f.place)}` },
        h("small", null, k === "g" ? "Gagnant" : "Placé"), h("b", null, cote(k === "g" ? f.win : f.place)),
        sum(i, k) ? h("span", { class: "g-courses-stake" }, "🪙" + fmtJ(sum(i, k))) : null)))));
    const kids = [h("div", { class: "g-courses-call" }, locked ? "" : "Choisis une mise puis touche une cote : Gagnant (1er) ou Placé."), list];
    if (s.bank[ctx.me] <= 0 && !s.bets[ctx.me].length) kids.push(h("div", { class: "turnmsg" }, "Plus de jetons : tu regardes les courses."));
    else if (locked) {
      const tot = s.bets[ctx.me].reduce((a, b) => a + b[2], 0);
      kids.push(h("div", { class: "turnmsg me" }, tot ? `Paris enregistrés : ${fmtJ(tot)} jetons. Les chevaux entrent dans les stalles…` : "Tu ne paries pas sur cette course."));
    } else {
      const tot = stagedTotal();
      kids.push(h("div", { class: "g-courses-ctrl" },
        h("div", { class: "seg g-courses-amts" }, AMOUNTS.map((v, i) => h("button", { class: i === amt ? "on" : "", onclick: () => { amt = i; ctx.sfx.tap(); draw(); } }, "🪙" + v))),
        h("div", { class: "row gap" },
          h("button", { class: "btn ghost small grow", disabled: !stage.length, onclick: () => { stage.pop(); ctx.sfx.tap(); draw(); } }, "↩ Annuler"),
          h("button", { class: "btn ghost small grow", disabled: !stage.length, onclick: () => { stage = []; ctx.sfx.tap(); draw(); } }, "🗑 Effacer")),
        h("button", { class: "btn block " + (tot ? "gold" : "ghost"), onclick: send }, tot ? `Valider mes paris · ${fmtJ(tot)}` : "Je ne parie pas")));
    }
    const ids = s.ids.filter((id) => id !== ctx.me);
    if (ids.length) kids.push(h("div", { class: "g-courses-others" }, ids.map((id) => h("span", { class: "g-courses-pl" + (s.ready.includes(id) ? " ok" : "") }, nameOf(ctx, id), s.ready.includes(id) ? " ✅" : " 💭"))));
    return kids;
  }

  // ---------------- la course
  function buildTrack() {
    const s = s0();
    const lanes = s.field.map((f, i) => {
      const horse = h("div", { class: "g-courses-runner" }, h("span", { class: "g-courses-emo" }, "🏇"), h("span", { class: "g-courses-num", style: { background: f.col } }, String(i + 1)));
      return { horse, lane: h("div", { class: "g-courses-lane" }, horse) };
    });
    const marks = s.steeple ? JUMPS.map((j) => h("div", { class: "g-courses-jump", style: { left: `calc((100% - 46px) * ${j / LEN} + 34px)` } })) : [];
    const say = h("div", { class: "g-courses-say" }, "Et c'est parti !");
    const box = h("div", { class: "g-courses-track" }, ...marks, h("div", { class: "g-courses-finish" }), ...lanes.map((l) => l.lane));
    return { el: h("div", { class: "g-courses-trackwrap" }, say, box), lanes, say, box };
  }
  function startAnim() {
    const s = s0();
    const no = s.raceNo, R = s.race, tr = track;
    if (!tr) return;
    animRace = no;
    cancelAnimationFrame(raf);
    const T = R.pos[0].length - 1;
    const late = R.at && Date.now() - R.at > R.ms + 5000;
    let lastTick = -1, leader = -1;
    const fellAt = {};
    R.ev.filter((e) => e[2] === "chute").forEach((e) => (fellAt[e[1]] = e[0]));
    const paint = (t) => {
      const w = tr.box.clientWidth - 46;
      const k = Math.min(T, t), i0 = Math.floor(k), f = k - i0;
      tr.lanes.forEach((l, i) => {
        const p = R.pos[i], a = p[Math.min(i0, T)], b = p[Math.min(i0 + 1, T)];
        const x = ((a + (b - a) * f) / LEN) * w;
        l.horse.style.transform = `translateX(${x.toFixed(1)}px)`;
        const down = fellAt[i] != null && k >= fellAt[i];
        l.horse.classList.toggle("down", down);
        l.horse.classList.toggle("run", !down && x < w - 0.5);
      });
      if (i0 !== lastTick) {
        lastTick = i0;
        const evs = R.ev.filter((e) => e[0] === i0);
        let lead = -1, best = -1;
        R.pos.forEach((p, i) => { if (p[Math.min(i0, T)] > best) { best = p[Math.min(i0, T)]; lead = i; } });
        if (evs.length) { const e = evs[evs.length - 1]; tr.say.textContent = `${s.field[e[1]].name} ${EV_TXT[e[2]]}`; if (e[2] === "chute") ctx.sfx.bad(); }
        else if (lead !== leader && i0 > 1) tr.say.textContent = `${s.field[lead].name} prend la tête !`;
        else if (i0 === T - 4) tr.say.textContent = "Dernière ligne droite !";
        leader = lead;
        if (i0 % 2 === 0) ctx.sfx.card();
      }
    };
    if (late) { paint(T); revealed = no; return; }
    const t0 = performance.now();
    ctx.sfx.roll();
    const loop = (now) => {
      if (animRace !== no || track !== tr) return;
      const t = (now - t0) / TICK_MS;
      paint(t);
      if (t < T) raf = requestAnimationFrame(loop);
      else {
        revealed = no;
        tr.say.textContent = R.order.length ? `🏆 ${s.field[R.order[0]].name} gagne !` : "Aucun cheval à l'arrivée !";
        const net = s0().net[ctx.me];
        if (s0().bets[ctx.me].length) (net > 0 ? ctx.sfx.win() : ctx.sfx.lose()); else ctx.sfx.ok();
        draw();
      }
    };
    raf = requestAnimationFrame(() => raf = requestAnimationFrame(loop));
  }
  function raceZone() {
    const s = s0();
    if (!track || track.no !== s.raceNo) { track = buildTrack(); track.no = s.raceNo; requestAnimationFrame(() => startAnim()); }
    const kids = [track.el];
    if (revealed !== s.raceNo) {
      const mine = s.bets[ctx.me];
      kids.push(h("div", { class: "g-courses-mybets" }, mine.length ? ["Tes paris : ", ...mine.map((b) => h("span", null, saddle(s, b[0]), ` ${b[1] === "g" ? "gagnant" : "placé"} 🪙${fmtJ(b[2])}`))] : "Tu n'as pas parié sur cette course."));
      return kids;
    }
    const R = s.race;
    kids.push(h("div", { class: "g-courses-podium" }, R.order.slice(0, Math.max(3, placeN(s))).map((i, k) => h("div", { class: "g-courses-prow" + (k < placeN(s) ? " placed" : "") },
      h("span", { class: "g-courses-rank" }, ["🥇", "🥈", "🥉"][k] || `${k + 1}e`), saddle(s, i), h("b", null, s.field[i].name),
      h("small", null, `G ${cote(s.field[i].win)} · P ${cote(s.field[i].place)}`))),
      R.fell.length ? h("div", { class: "small dim center" }, "Chute : ", R.fell.map((i) => s.field[i].name).join(", ")) : null));
    const net = s.net[ctx.me];
    const mine = s.bets[ctx.me];
    kids.push(h("div", { class: "g-courses-net " + (net > 0 ? "up" : net < 0 ? "down" : "") },
      !mine.length ? "Tu n'avais pas parié." : net > 0 ? `Gagné ! ${fmtNet(net)} jetons 🎉` : net < 0 ? `Perdu : ${fmtNet(net)} jetons` : "Ni gagné ni perdu.",
      mine.length ? h("div", { class: "g-courses-mybets" }, mine.map((b) => h("span", { class: betWins(s, b) ? "ok" : "ko" }, saddle(s, b[0]), ` ${b[1] === "g" ? "gagnant" : "placé"} ${betWins(s, b) ? "✅ +" + fmtJ(Math.floor(b[2] * oddsOf(s, b))) : "❌"}`))) : null));
    kids.push(h("div", { class: "g-courses-board" }, s.ids.slice().sort((a, b) => s.bank[b] - s.bank[a]).map((id) => h("div", { class: "g-courses-brow" + (id === ctx.me ? " me" : "") },
      h("span", { class: "nm" }, nameOf(ctx, id)), h("span", { class: s.net[id] > 0 ? "up" : s.net[id] < 0 ? "down" : "" }, s.bets[id].length ? fmtNet(s.net[id]) : "·"), h("b", null, "🪙 " + fmtJ(s.bank[id]))))));
    const done = s.ready.includes(ctx.me) || !(s.bank[ctx.me] > 0 || s.bets[ctx.me].length);
    kids.push(s.done ? h("div", { class: "turnmsg me" }, "Le meeting est terminé !") : done ? h("div", { class: "small dim center" }, "On attend les autres…")
      : h("button", { class: "btn green block", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "next" }); } }, s.raceNo >= s.races ? "Voir le classement" : "Course suivante"));
    return kids;
  }

  function draw() {
    const s = s0();
    const kids = [head()];
    if (s.phase === "race" && s.race) kids.push(...raceZone());
    else { track = null; kids.push(...betZone()); }
    el.replaceChildren(...kids);
  }
  function update(c) {
    ctx = c;
    const s = s0();
    const k = s.raceNo + s.phase;
    if (k !== phaseKey) { if (s.phase === "bet") { stage = []; if (phaseKey) ctx.sfx.card(); } phaseKey = k; }
    draw();
  }
  const iv = setInterval(() => {
    const s = s0();
    if (!s || s.result || s.phase !== "bet" || !stage.length || mineReady() || sentRace === s.raceNo) return;
    if (s._dl && Date.now() > s._dl - 1500) send();
  }, 400);
  update(ctx0);
  return { update, destroy() { cancelAnimationFrame(raf); animRace = -1; clearInterval(iv); } };
}
