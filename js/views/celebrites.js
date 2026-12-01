import { h } from "../ui.js";
import { CELEBS, PALETTE } from "../data/celebrites_persos.js";
import { MANCHES, giverOf, guessersOf, current, checkClue, teamOf } from "../games/celebrites.js";
import { TEAM_NAMES, emojiCount, graphemes } from "../games/lib/devinette.js";
import { shell, clock, inputBar, field, feedView, avatarName, popper } from "../games/lib/devinette_view.js";

export const scoreOf = (s, id) => s.scores[teamOf(s.teams, id)];
export const scoreLabel = (sc) => `${sc} carte${sc > 1 ? "s" : ""}`;
const TEAM_CLS = ["red", "blue"];

export function mount(root, ctx0) {
  const ui = shell(root, "celebrites");
  const clk = clock();
  const bar = inputBar(ui.bar);
  const feed = feedView(ui.feed);
  const pop = popper(ui.main);
  let ctx = ctx0, lastLen = 0, lastFound = 0;

  function update(c) {
    ctx = c;
    const s = c.state;
    // sons : carte trouvée par mon équipe, mauvaise réponse
    const found = s.scores[0] + s.scores[1];
    if (found > lastFound && lastFound) c.sfx.ok();
    lastFound = found;
    lastLen = s.log.length;
    draw();
  }

  function draw() {
    const s = ctx.state, me = ctx.me;
    const myTeam = teamOf(s.teams, me);
    const giver = giverOf(s);
    const M = MANCHES[s.manche - 1];
    const playing = s.phase === "play";
    const role = !playing ? "wait" : me === giver ? "giver" : guessersOf(s).includes(me) ? "guesser" : "watch";

    // en-tête : scores des deux équipes, manche, chrono
    clk.set(ctx);
    ui.head.replaceChildren(
      h("div", { class: "g-celebrites-teams" }, [0, 1].map((t) => h("div", { class: `g-celebrites-team ${TEAM_CLS[t]}` + (s.team === t ? " on" : "") + (myTeam === t ? " mine" : "") },
        h("span", null, TEAM_NAMES[t] + (myTeam === t ? " (toi)" : "")), h("b", null, s.scores[t])))),
      h("div", { class: "g-dv-row" },
        h("span", { class: "chip" }, `${M.emoji} Manche ${s.manche}/${s.manches}`),
        h("span", { class: "chip" }, `🃏 ${s.pile.length} carte${s.pile.length > 1 ? "s" : ""}`),
        clk.el));

    // zone principale
    const tname = TEAM_NAMES[s.team];
    if (!playing) {
      const recap = s.last ? h("div", { class: "g-dv-recap" },
        h("div", null, `${avatarName(ctx, s.last.giver)} (${TEAM_NAMES[s.last.team]}) : `, h("b", null, `${s.last.found.length} trouvée${s.last.found.length > 1 ? "s" : ""}`)),
        s.last.found.length ? h("div", { class: "g-dv-tags" }, s.last.found.map((c) => h("span", null, CELEBS[c].name))) : null) : null;
      ui.main.replaceChildren(
        h("div", { class: "g-celebrites-manche" + (s.intro ? " intro" : "") },
          h("div", { class: "g-celebrites-memo" }, M.emoji),
          h("div", null, h("small", null, `Manche ${s.manche}`), h("b", null, M.name), h("p", null, M.rule))),
        recap,
        h("div", { class: `g-dv-turn ${TEAM_CLS[s.team]}` }, me === giver
          ? [h("div", { class: "g-dv-big" }, "À toi de faire deviner !"), h("p", null, `Ton équipe (${tname}) devine. Lance le chrono quand tu es prêt.`),
            h("button", { class: "btn green block g-dv-go", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "start" }); } }, `C'est parti ! (${s.chrono} s)`)]
          : [h("div", { class: "g-dv-big" }, `${avatarName(ctx, giver)} va faire deviner`),
            h("p", null, myTeam === s.team ? `C'est ton équipe (${tname}) : prépare-toi à taper !` : `Les ${tname} jouent. Toi, tu regardes.`)]));
    } else if (role === "giver") {
      const c = CELEBS[current(s)];
      ui.main.replaceChildren(h("div", { class: "g-dv-secret" },
        h("small", null, "🤫 Fais deviner"), h("div", { class: "g-dv-word" }, c.name),
        h("div", { class: "g-dv-rule" }, `${M.emoji} ${M.rule}`)));
    } else {
      ui.main.replaceChildren(h("div", { class: `g-dv-turn small ${TEAM_CLS[s.team]}` },
        h("div", { class: "g-dv-big" }, role === "guesser" ? "Devine la célébrité !" : `Les ${tname} jouent`),
        h("p", null, `${avatarName(ctx, giver)} fait deviner · ${M.emoji} ${M.rule.toLowerCase()}`)));
    }

    // barre de saisie
    pop([s.phase, role, s.manche, current(s), s.team].join("|"));
    const k = [role, s.manche, s.round].join("|");
    if (role === "giver") {
      bar.set(k, () => {
        const tools = h("div", { class: "g-dv-tools" },
          s.pass ? h("button", { class: "btn ghost small", onclick: () => { ctx.sfx.card(); ctx.act({ type: "pass" }); } }, "⏭️ Passer la carte") : null);
        if (s.manche === 3) return [emojiPad(), tools];
        return [field({ placeholder: s.manche === 2 ? "Un seul mot…" : "Décris sans écrire le nom…", label: "Envoyer", onSend: sendClue }), tools];
      });
    } else if (role === "guesser") {
      bar.set(k, () => field({ placeholder: "Ta réponse…", label: "Valider", cls: "", max: 60, onSend: (v) => { ctx.act({ type: "guess", text: v }); } }));
    } else bar.set(k, () => null);

    feed(ctx, s.log, { key: s.round + ":" + s.manche + ":" + s.team + ":" + s.giverIdx.join(), giver,
      empty: playing ? (role === "giver" ? "Tes indices apparaîtront ici." : "Les indices arrivent…") : null });
  }

  function sendClue(v) {
    const err = checkClue(ctx.state, v);
    if (err) { ctx.toast(err, "err"); ctx.sfx.bad(); return false; }
    ctx.sfx.tap();
    ctx.act({ type: "clue", text: v });
  }

  // manche 3 : composer avec une palette (ou le clavier émojis)
  function emojiPad() {
    const out = h("div", { class: "g-celebrites-out", "aria-label": "Tes émojis" });
    let pick = [];
    const show = () => { out.replaceChildren(...(pick.length ? pick.map((e) => h("span", null, e)) : [h("em", null, "Touche jusqu'à 5 émojis")])); };
    const send = () => {
      const t = pick.join(" ");
      const err = checkClue(ctx.state, t);
      if (err) { ctx.toast(err, "err"); return; }
      ctx.sfx.tap(); ctx.act({ type: "clue", text: t }); pick = []; show();
    };
    show();
    return h("div", { class: "g-celebrites-pad" },
      h("div", { class: "g-dv-form" }, out,
        h("button", { class: "btn ghost small", "aria-label": "Effacer", onclick: () => { pick.pop(); show(); } }, "⌫"),
        h("button", { class: "btn green", onclick: send }, "Envoyer")),
      h("div", { class: "g-celebrites-grid" }, PALETTE.map((e) => h("button", { onclick: () => {
        if (pick.length >= 5) { ctx.toast("5 émojis au maximum", "err"); return; }
        if (emojiCount(e) !== 1 || graphemes(e).length !== 1) return;
        ctx.sfx.tap(); pick.push(e); show();
      } }, e))));
  }

  update(ctx0);
  return { update, destroy() { clk.destroy(); } };
}
