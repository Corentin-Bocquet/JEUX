import { h } from "../ui.js";
import { avatarHTML } from "../avatar.js";
import { mountFlash, scoreOf, scoreLabel } from "../games/lib/flash_view.js";
import { typo } from "../games/lib/flash.js";
import { LETTERS } from "../games/lib/quiz_q.js";
import { catOf } from "../data/questions.js";

export { scoreOf, scoreLabel };
const P = "g-quiz";
const STARS = { 1: "facile", 2: "moyen", 3: "difficile" };

export function mount(root, ctx) {
  return mountFlash(root, ctx, {
    id: "quiz",
    tag: (q) => `${catOf(q.cat).emoji} ${catOf(q.cat).name} · ${STARS[q.d] || ""}`,
    prompt: (c, q) => {
      const st = c.state.streak[c.me] || 0;
      return h("div", { class: `${P}-qwrap` },
        st >= 2 ? h("div", { class: `${P}-streak` }, `🔥 Série de ${st} : +${Math.min(100, st * 20)} pts si tu trouves`) : null,
        h("div", { class: `${P}-q` }, typo(q.q)));
    },
    answers: (c, q, send, mine) => h("div", { class: `${P}-grid` },
      q.c.map((txt, i) => h("button", {
        class: `${P}-a a${i}${mine && mine.v === i ? " picked" : ""}${mine && mine.v !== i ? " off" : ""}`,
        style: { animationDelay: `${i * 70}ms` },
        disabled: !!mine, onclick: () => send(i),
      }, h("span", { class: `${P}-l` }, LETTERS[i]), h("span", { class: `${P}-t` }, typo(txt))))),
    reveal: (c, last) => {
      const q = last.q;
      return h("div", { class: `${P}-rev` },
        h("div", { class: `${P}-q small` }, typo(q.q)),
        h("div", { class: `${P}-list` }, q.c.map((txt, i) => {
          const who = c.state.ids.filter((id) => last.ans[id] && last.ans[id].v === i);
          const good = i === q.k;
          const mine = last.ans[c.me] && last.ans[c.me].v === i;
          return h("div", { class: `${P}-row${good ? " good" : who.length ? " bad" : ""}${mine ? " mine" : ""}`, style: { animationDelay: `${i * 80}ms` } },
            h("span", { class: `${P}-l` }, good ? "✓" : LETTERS[i]),
            h("span", { class: `${P}-t` }, typo(txt)),
            h("span", { class: `${P}-who` }, who.map((id) => h("span", { class: `${P}-av`, title: c.players[id] ? c.players[id].name : "", html: avatarHTML(c.players[id], 24) }))));
        })));
    },
    label: (s, q, v) => `${LETTERS[v]}. ${q.c[v]}`,
  });
}
