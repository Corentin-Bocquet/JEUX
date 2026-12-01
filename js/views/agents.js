import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { chiefOf, isChief, agentsOf, remaining, checkClue, teamOf, RED, BLUE, NEUTRAL, KILLER } from "../games/agents.js";
import { TEAM_NAMES } from "../games/lib/devinette.js";

export const scoreOf = (s, id) => s.wins[teamOf(s.teams, id)];
export const scoreLabel = (sc) => `${sc} manche${sc > 1 ? "s" : ""}`;
const CLS = ["red", "blue", "neutral", "killer"];
const who = (ctx, id) => (id === ctx.me ? "Toi" : nameOf(ctx, id));

export function mount(root, ctx0) {
  const el = h("div", { class: "g-agents" });
  root.append(el);
  const head = h("div", { class: "g-agents-head" });
  const banner = h("div", { class: "g-agents-banner" });
  const grid = h("div", { class: "g-agents-grid" });
  const zone = h("div", { class: "g-agents-zone" });
  const logEl = h("div", { class: "g-agents-log" });
  el.append(head, banner, grid, zone, logEl);
  let ctx = ctx0, sel = -1, zoneKey = "", num = 1, input = null, lastOpen = "", prevOpen = null, clueKey = "", flip = new Set();

  function update(c) {
    ctx = c;
    const s = c.state;
    const op = s.open.join("") + s.manche;
    if (lastOpen && op !== lastOpen && s.log.length) {
      const e = s.log[s.log.length - 1];
      if (e.k === "touch") (e.c === e.t ? c.sfx.ok() : c.sfx.bad());
    }
    lastOpen = op;
    flip = new Set(prevOpen && prevOpen.length === s.open.length ? s.open.map((o, i) => (o && !prevOpen[i] ? i : -1)).filter((i) => i >= 0) : []);
    prevOpen = s.open.slice();
    if (sel >= 0 && (s.open[sel] || s.phase !== "guess")) sel = -1;
    draw();
  }

  function draw() {
    const s = ctx.state, me = ctx.me;
    const myTeam = teamOf(s.teams, me);
    const chief = isChief(s, me);
    const myTurn = !s.done && (s.phase === "clue" ? chiefOf(s, s.team) === me : agentsOf(s, s.team).includes(me));
    head.replaceChildren(
      [RED, BLUE].map((t) => h("div", { class: `g-agents-team ${CLS[t]}` + (s.team === t ? " on" : "") },
        h("span", null, TEAM_NAMES[t] + (myTeam === t ? " (toi)" : "")),
        h("b", null, remaining(s, t)), h("small", null, "à trouver"))),
      s.manches > 1 ? h("span", { class: "chip g-agents-manche" }, `Manche ${s.manche}/${s.manches} · ${s.wins[0]}-${s.wins[1]}`) : null);

    // bandeau : qui joue, quoi faire
    const tn = TEAM_NAMES[s.team];
    let msg, sub = null;
    if (s.phase === "clue") {
      msg = myTurn ? "À toi : donne un indice à ton équipe !" : `Le chef des ${tn}, ${who(ctx, chiefOf(s, s.team))}, réfléchit…`;
      sub = myTurn ? "Un mot qui relie plusieurs mots de ta couleur, et combien." : chief ? "Tu es chef : tu vois la carte secrète." : null;
    } else {
      msg = myTurn ? "À toi : touche les mots de ton équipe !" : `Les ${tn} cherchent…`;
    }
    const ck = s.clue ? s.manche + s.clue.w + s.log.length : "";
    const clue = s.clue ? h("div", { class: `g-agents-clue ${CLS[s.team]}` + (ck !== clueKey && s.phase === "guess" && s.touched === 0 ? " pop" : "") }, h("span", null, "Indice"), h("b", null, s.clue.w), h("i", null, "× " + s.clue.n),
      s.phase === "guess" ? h("small", null, `${s.left} essai${s.left > 1 ? "s" : ""}`) : null) : null;
    if (s.clue && s.touched === 0) clueKey = ck;
    banner.replaceChildren(h("div", { class: "turnmsg" + (myTurn ? " me" : "") }, msg), sub ? h("div", { class: "small dim center" }, sub) : null, clue);

    // grille
    grid.className = "g-agents-grid" + (chief ? " chief" : "");
    grid.replaceChildren(...s.words.map((w, i) => {
      const open = !!s.open[i];
      const color = open || chief ? CLS[s.key[i]] : "";
      const can = myTurn && s.phase === "guess" && !open;
      return h("button", { class: `g-agents-card ${color}` + (open ? " open" : "") + (flip.has(i) ? " flip" : "") + (i === sel ? " sel" : "") + (can ? " can" : ""),
        disabled: !can, "aria-label": w + (open ? " (découvert)" : ""),
        onclick: () => { if (!can) return; ctx.sfx.tap(); sel = sel === i ? -1 : i; draw(); } },
        h("span", null, w), open && s.key[i] === KILLER ? h("em", null, "💀") : null);
    }));

    // zone d'action
    let k = "none";
    if (myTurn && s.phase === "clue") k = "clue|" + s.manche + "|" + s.log.length;
    else if (myTurn && s.phase === "guess") k = "guess|" + sel + "|" + s.touched;
    if (k !== zoneKey) {
      const had = input && document.activeElement === input;
      zoneKey = k; input = null;
      zone.replaceChildren(...buildZone(k));
      if (had && input) input.focus();
    }

    // dernier mots touchés
    const last = s.log.slice(-4).reverse();
    logEl.replaceChildren(...last.map((e) => e.k === "clue" ? h("div", null, `💬 ${who(ctx, e.by)} : « ${e.w} » × ${e.n}`)
      : e.k === "pass" ? h("div", null, `⏭️ ${who(ctx, e.by)} passe`)
      : h("div", null, `${e.c === KILLER ? "💀" : e.c === e.t ? "✅" : e.c === NEUTRAL ? "⚪" : "❌"} ${who(ctx, e.by)} touche « ${s.words[e.i]} »`)),
      s.last && s.last.manche !== s.manche ? h("div", { class: "g-agents-prev" }, `Manche ${s.last.manche} gagnée par les ${TEAM_NAMES[s.last.winner]}${s.last.why === "assassin" ? " (assassin touché)" : ""}`) : null);
  }

  function buildZone(k) {
    const s = ctx.state;
    if (k.startsWith("clue")) {
      input = h("input", { class: "input", placeholder: "Ton indice (un seul mot)", autocomplete: "off", autocapitalize: "off", spellcheck: "false", maxlength: "24", enterkeyhint: "send",
        onkeydown: (e) => { if (e.key === "Enter") send(); } });
      const nums = h("div", { class: "g-agents-nums" }, [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => h("button", { class: n === num ? "on" : "", onclick: (e) => {
        num = n; ctx.sfx.tap(); nums.querySelectorAll("button").forEach((b) => b.classList.toggle("on", +b.textContent === n));
      } }, n)));
      const send = () => {
        const w = input.value.trim();
        const err = checkClue(s, w, num);
        if (err) { ctx.toast(err, "err"); ctx.sfx.bad(); return; }
        ctx.sfx.ok(); ctx.act({ type: "clue", word: w, n: num }); input.value = ""; num = 1;
      };
      return [h("div", { class: "g-agents-form" }, input, h("button", { class: "btn green", onclick: send }, "Donner")),
        h("div", { class: "small dim center" }, "Combien de mots de ta couleur ?"), nums];
    }
    if (k.startsWith("guess")) {
      const out = [];
      if (sel >= 0) out.push(h("button", { class: "btn gold block", onclick: () => { const i = sel; sel = -1; ctx.act({ type: "touch", i }); } }, `Toucher « ${s.words[sel]} »`));
      else out.push(h("div", { class: "small dim center" }, "Touche un mot de la grille pour le choisir."));
      if (s.touched) out.push(h("button", { class: "btn ghost block", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "pass" }); } }, "Fin du tour, on passe"));
      return out;
    }
    return [];
  }

  update(ctx0);
  return { update, destroy() {} };
}
