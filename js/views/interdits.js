import { h } from "../ui.js";
import { CARDS, giverOf, current, bannedOf, checkClue, totalTurns } from "../games/interdits.js";
import { shell, clock, inputBar, field, feedView, avatarName, popper } from "../games/lib/devinette_view.js";

export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (sc) => `${sc} point${Math.abs(sc) > 1 ? "s" : ""}`;

export function mount(root, ctx0) {
  const ui = shell(root, "interdits");
  const clk = clock();
  const bar = inputBar(ui.bar);
  const feed = feedView(ui.feed);
  const pop = popper(ui.main);
  let ctx = ctx0, lastMine = null;

  function update(c) {
    ctx = c;
    const mine = c.state.scores[c.me];
    if (lastMine != null && mine > lastMine) c.sfx.ok();
    lastMine = mine;
    draw();
  }

  function draw() {
    const s = ctx.state, me = ctx.me, giver = giverOf(s);
    const playing = s.phase === "play";
    const role = !playing ? "wait" : me === giver ? "giver" : "guesser";
    clk.set(ctx);
    ui.head.replaceChildren(h("div", { class: "g-dv-row" },
      h("span", { class: "chip" }, `🔁 Tour ${Math.min(s.turn + 1, totalTurns(s))}/${totalTurns(s)}`),
      h("span", { class: "chip" }, "⭐ ", h("b", null, s.scores[me] ?? 0)),
      playing ? h("span", { class: "chip" }, `✅ ${s.turnFound.length}`) : null,
      clk.el));

    if (!playing) {
      const L = s.last;
      const recap = L ? h("div", { class: "g-dv-recap" },
        h("div", null, `${avatarName(ctx, L.giver)} a fait deviner `, h("b", null, `${L.found.length} mot${L.found.length > 1 ? "s" : ""}`), L.passed ? ` (${L.passed} passé${L.passed > 1 ? "s" : ""})` : ""),
        h("div", { class: "g-dv-tags" }, L.found.map((c) => h("span", null, CARDS[c].word)), h("span", { class: "miss" }, "⏰ " + CARDS[L.missed].word))) : null;
      ui.main.replaceChildren(recap, h("div", { class: "g-dv-turn" + (me === giver ? " me" : "") }, me === giver
        ? [h("div", { class: "g-dv-big" }, "À toi de faire deviner !"),
          h("p", null, `Écris des indices, sans les mots interdits. Un max de mots en ${s.chrono} secondes !`),
          h("button", { class: "btn green block g-dv-go", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "start" }); } }, "C'est parti !")]
        : [h("div", { class: "g-dv-big" }, `${avatarName(ctx, giver)} va faire deviner`), h("p", null, "Prépare-toi à taper tes réponses, le premier qui trouve marque !")]));
    } else if (role === "giver") {
      const c = CARDS[current(s)];
      ui.main.replaceChildren(h("div", { class: "g-dv-secret" },
        h("small", null, "🤫 Fais deviner"), h("div", { class: "g-dv-word" }, c.word),
        h("div", { class: "g-interdits-ban" }, h("small", null, "🚫 Interdit d'écrire"), bannedOf(s).map((b) => h("s", null, b)))));
    } else {
      ui.main.replaceChildren(h("div", { class: "g-dv-turn small" },
        h("div", { class: "g-dv-big" }, "Devine le mot !"), h("p", null, `${avatarName(ctx, giver)} fait deviner. Le premier qui trouve marque un point.`)));
    }

    pop([s.phase, role, current(s), s.turn].join("|"));
    const k = role + "|" + s.round;
    if (role === "giver") bar.set(k, () => [
      field({ placeholder: "Ton indice…", onSend: sendClue }),
      h("div", { class: "g-dv-tools" }, h("button", { class: "btn ghost small", onclick: () => { ctx.sfx.card(); ctx.act({ type: "pass" }); } }, s.penalty ? "⏭️ Passer (-1 point)" : "⏭️ Passer ce mot"))]);
    else if (role === "guesser") bar.set(k, () => field({ placeholder: "Ta réponse…", label: "Valider", cls: "", max: 60, onSend: (v) => { ctx.act({ type: "guess", text: v }); } }));
    else bar.set(k, () => null);

    feed(ctx, s.log, { key: s.round + ":" + s.turn, giver, empty: playing ? (role === "giver" ? "Tes indices apparaîtront ici." : "Les indices arrivent…") : null });
  }

  function sendClue(v) {
    const err = checkClue(ctx.state, v);
    if (err) { ctx.toast(err, "err"); ctx.sfx.bad(); return false; }
    ctx.sfx.tap();
    ctx.act({ type: "clue", text: v });
  }

  update(ctx0);
  return { update, destroy() { clk.destroy(); } };
}
