import { h } from "../ui.js";
import { MOTS, giverOf, current, totalTurns, FIND, GIVE } from "../games/mimes.js";
import { shell, clock, inputBar, field, feedView, avatarName, popper } from "../games/lib/devinette_view.js";

export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (sc) => `${sc} point${sc > 1 ? "s" : ""}`;

export function mount(root, ctx0) {
  const ui = shell(root, "mimes");
  const clk = clock();
  const bar = inputBar(ui.bar);
  const feed = feedView(ui.feed);
  const pop = popper(ui.main);
  let ctx = ctx0, lastTurn = null;

  function update(c) {
    ctx = c;
    const s = c.state;
    if (lastTurn != null && s.turn !== lastTurn && s.last) (s.last.by ? c.sfx.ok() : c.sfx.bad());
    lastTurn = s.turn;
    draw();
  }

  function draw() {
    const s = ctx.state, me = ctx.me, giver = giverOf(s);
    const playing = s.phase === "play";
    const isBot = !!(ctx.players[giver] && ctx.players[giver].bot);
    const role = me === giver ? "giver" : playing ? "guesser" : "wait";
    clk.set(ctx);
    ui.head.replaceChildren(h("div", { class: "g-dv-row" },
      h("span", { class: "chip" }, `🔁 Tour ${Math.min(s.turn + 1, totalTurns(s))}/${totalTurns(s)}`),
      h("span", { class: "chip" }, "⭐ ", h("b", null, s.scores[me] ?? 0)),
      clk.el));

    const L = s.last;
    const recap = !playing && L ? h("div", { class: "g-dv-recap" },
      h("div", null, L.by ? [h("b", null, avatarName(ctx, L.by)), ` a trouvé le mime de ${avatarName(ctx, L.giver)} : `] : `Personne n'a trouvé le mime de ${avatarName(ctx, L.giver)} : `,
        h("b", null, MOTS[L.w].word)),
      L.by ? h("div", { class: "g-dv-tags" }, h("span", null, `+${FIND} ${avatarName(ctx, L.by)}`), h("span", null, `+${GIVE} ${avatarName(ctx, L.giver)}`)) : null) : null;

    if (role === "giver") {
      const m = MOTS[current(s)];
      ui.main.replaceChildren(recap, h("div", { class: "g-dv-secret" },
        h("small", null, playing ? "🤫 Mime sans parler !" : "🤫 Ton mot secret"),
        h("div", { class: "g-dv-word" }, m.word),
        h("div", { class: "g-dv-rule" }, "🎭 " + m.cat)),
        !playing ? h("div", { class: "g-dv-turn me" },
          h("p", null, "Mets-toi bien en vue des autres (ou de ta caméra), puis lance le chrono."),
          h("button", { class: "btn green block g-dv-go", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "start" }); } }, `C'est parti ! (${s.chrono} s)`),
          s.swaps < 2 ? h("button", { class: "btn ghost small g-mimes-swap", onclick: () => { ctx.sfx.card(); ctx.act({ type: "swap" }); } }, `🔄 Autre mot (${2 - s.swaps})`) : null) : null);
    } else if (!playing) {
      ui.main.replaceChildren(recap, h("div", { class: "g-dv-turn" },
        h("div", { class: "g-mimes-emo" }, isBot ? "🤖" : "🎭"),
        h("div", { class: "g-dv-big" }, `${avatarName(ctx, giver)} va mimer`),
        h("p", null, isBot ? "C'est un robot : il écrira des indices, de plus en plus précis." : "Regarde-le bien et tape ta réponse dès que tu as une idée !")));
    } else {
      ui.main.replaceChildren(h("div", { class: "g-dv-turn small" },
        h("div", { class: "g-dv-big" }, isBot ? "Lis les indices et devine !" : `Regarde ${avatarName(ctx, giver)} mimer !`),
        h("p", null, `Le premier qui trouve gagne ${FIND} points.`)));
    }

    pop([s.phase, role, current(s), s.turn].join("|"));
    const k = role + "|" + s.round + "|" + (playing ? 1 : 0);
    if (role === "giver" && playing) bar.set(k, () => h("div", { class: "g-dv-tools" },
      h("button", { class: "btn ghost small", onclick: () => { ctx.sfx.tap(); ctx.act({ type: "giveup" }); } }, "🏳️ Personne ne trouvera")));
    else if (role === "guesser") bar.set(k, () => field({ placeholder: "C'est… ?", label: "Valider", cls: "", max: 60, onSend: (v) => { ctx.act({ type: "guess", text: v }); } }));
    else bar.set(k, () => null);

    feed(ctx, playing ? s.log : [], { key: s.round + ":" + s.turn, giver,
      onTap: role === "giver" && playing ? (e) => () => { ctx.sfx.ok(); ctx.act({ type: "accept", n: e.n }); } : null,
      empty: playing ? (role === "giver" ? "Les réponses des autres s'affichent ici. Une réponse presque juste ? Touche-la pour la valider." : isBot ? "Le robot réfléchit à son premier indice…" : "Tape tout ce qui te passe par la tête !") : null });
  }

  update(ctx0);
  return { update, destroy() { clk.destroy(); } };
}
