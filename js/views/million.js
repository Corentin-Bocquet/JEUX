import { h, fmt, confetti, countUp } from "../ui.js";
import { nameOf } from "../views/common.js";
import { typo } from "../games/lib/flash.js";
import { LETTERS } from "../games/lib/quiz_q.js";
import { GAINS, NQ, paliers, safeAt, won, canJoker } from "../games/million.js";

const P = "g-million";
const eur = (n) => `${fmt(n)} €`;
export const scoreOf = (s, id) => eur(s.pl[id].gain);
export const scoreLabel = (sc) => eur(sc);

const JK = [
  { j: "fifty", ico: "50:50", name: "Moitié" },
  { j: "public", ico: "👥", name: "Public" },
  { j: "ami", ico: "📞", name: "Ami" },
];
const SURE = ["J'hésite vraiment… je dirais", "Je pense que c'est", "Aucun doute, c'est"];
const REVEAL_MS = 2600, SUSPENSE_MS = 900;

export function mount(root, ctx0) {
  let ctx = ctx0, animKey = "", dead = false, sel = null, selKey = "", rev = null, timers = [];
  const el = h("div", { class: P });
  root.append(el);
  const later = (fn, ms) => timers.push(setTimeout(() => !dead && fn(), ms));

  function update(c) {
    ctx = c;
    const s = ctx.state, p = s.pl[ctx.me];
    if (p) {
      // nouvelle réponse donnée : suspense puis révélation
      const k = p.last ? `${p.last.i}:${p.st}:${p.last.c}` : "";
      if (rev === null) rev = { key: k, until: 0 };
      else if (k && k !== rev.key) {
        rev = { key: k, until: Date.now() + REVEAL_MS, last: p.last, st: p.st };
        sel = null;
        if (p.last.c >= 0) {
          later(() => {
            if (p.last.ok) { ctx.sfx.ok(); if (paliers(s).includes(p.last.i)) later(() => ctx.sfx.coin(), 300); }
            else { ctx.sfx.bad(); ctx.buzz(60); }
            if (p.st === "won") { ctx.sfx.win(); confetti(160); }
          }, SUSPENSE_MS);
        } else ctx.sfx.coin();
        later(draw, REVEAL_MS + 30);
        later(draw, SUSPENSE_MS + 10);
      }
    }
    draw();
  }

  const main = h("div", { class: `${P}-main` });
  const oth = h("div", { class: `${P}-othbox` });
  el.append(h("div", { class: `${P}-stage` }, main, oth));
  let mainKey = "";

  function draw() {
    const s = ctx.state, p = s.pl[ctx.me];
    oth.replaceChildren(others(s) || "");
    if (!p) { if (mainKey !== "watch") { mainKey = "watch"; main.replaceChildren(ladder(s, -1)); } return; }
    const inRev = rev && Date.now() < rev.until;
    const sus = inRev && Date.now() < rev.until - REVEAL_MS + SUSPENSE_MS;
    const k = [inRev, sus, rev && rev.key, p.i, p.st, p.used.join(), sel, s.done].join("|");
    if (k === mainKey) return;
    mainKey = k;
    const parts = [];
    if (inRev && rev.last.c >= 0) parts.push(header(s, rev.last.i), ladder(s, rev.last.i), questionBlock(s, p, rev.last.i, rev.last));
    else if (p.st === "play") parts.push(header(s, p.i), ladder(s, p.i), jokers(s, p), hint(s, p), questionBlock(s, p, p.i, null), stopBtn(s, p));
    else parts.push(ladder(s, p.st === "won" ? NQ : p.i), finalCard(s, p));
    main.replaceChildren(...parts);
  }

  function header(s, i) {
    return h("div", { class: `${P}-head` },
      h("div", { class: `${P}-qn` }, `Question ${i + 1}`, h("span", null, ` / ${NQ}`)),
      h("div", { class: `${P}-for` }, "pour ", h("b", null, eur(GAINS[i]))),
      h("div", { class: `${P}-safe` }, s.filet ? `🛟 Assuré : ${eur(safeAt(s, i))}` : "🔥 Sans filet"));
  }

  // pyramide des gains : une marche par question, paliers en or
  function ladder(s, i) {
    const pal = paliers(s);
    return h("div", { class: `${P}-ladder` }, GAINS.map((g, k) => h("div", {
      class: `${P}-step${k < i ? " done" : ""}${k === i ? " cur" : ""}${pal.includes(k) ? " pal" : ""}${k === NQ - 1 ? " top" : ""}`,
      style: { height: `${26 + k * 4.2}%` }, title: eur(g),
    }, k === i ? h("span", { class: `${P}-stepv` }, g >= 1000000 ? "1 M" : g >= 1000 ? `${g / 1000}k` : g) : null)));
  }

  function jokers(s, p) {
    if (!s.jokers) return h("div", { class: `${P}-nojk` }, "Pas de joker dans cette partie");
    return h("div", { class: `${P}-jokers` },
      JK.map((x) => {
        const used = p.used.includes(x.j);
        const ok = canJoker(s, p, x.j);
        return h("button", { class: `${P}-jk${used ? " used" : ""}`, disabled: !ok, onclick: () => { ctx.sfx.card(); ctx.act({ type: "joker", j: x.j }); } },
          h("span", { class: `${P}-jki${x.j === "fifty" ? " txt" : ""}` }, x.ico), h("span", { class: `${P}-jkn` }, x.name));
      }),
      s.jokers === 1 ? h("div", { class: `${P}-jknote` }, p.used.length ? "Joker utilisé" : "1 joker au choix") : null);
  }

  function hint(s, p) {
    const q = s.qs[p.i];
    const out = [];
    if (p.pub) {
      out.push(h("div", { class: `${P}-pub` }, [0, 1, 2, 3].map((c) => h("div", { class: `${P}-bar${p.cut.includes(c) ? " cut" : ""}` },
        h("span", { class: `${P}-barp` }, `${p.pub[c]} %`),
        h("div", { class: `${P}-barv` }, h("i", { style: { height: `${p.pub[c]}%`, animationDelay: `${c * 90}ms` } })),
        h("span", { class: `${P}-barl` }, LETTERS[c])))));
    }
    if (p.ami) {
      out.push(h("div", { class: `${P}-ami` }, h("span", { class: `${P}-amii` }, "📞"),
        h("div", null, `« ${SURE[p.ami.conf]} `, h("b", null, `${LETTERS[p.ami.c]} : ${typo(q.c[p.ami.c])}`), p.ami.conf === 2 ? ". »" : "… »")));
    }
    return out.length ? h("div", { class: `${P}-hints` }, out) : null;
  }

  function questionBlock(s, p, i, last) {
    const q = s.qs[i];
    const playing = !last && p.st === "play";
    const key = `${i}`;
    if (selKey !== key) { sel = null; selKey = key; }
    const sus = last && Date.now() < rev.until - REVEAL_MS + SUSPENSE_MS;
    const ak = `${i}`, fresh = ak !== animKey;
    animKey = ak;
    return h("div", { class: `${P}-qb${fresh ? " fresh" : ""}` },
      h("div", { class: `${P}-q` }, h("div", { class: `${P}-qin` }, typo(q.q))),
      h("div", { class: `${P}-ans` }, q.c.map((t, c) => {
        const cut = playing && p.cut.includes(c);
        let cls = `${P}-a`;
        if (cut) cls += " cut";
        if (playing && sel === c) cls += " sel";
        if (last) {
          if (c === last.c) cls += sus ? " sel" : last.ok ? " good" : " bad";
          else if (!sus && c === q.k) cls += " good late";
        }
        return h("button", { class: cls, disabled: !playing || cut, style: { animationDelay: `${c * 80}ms` }, onclick: () => {
          if (!playing || cut) return;
          ctx.sfx.tap();
          sel = sel === c ? null : c;
          draw();
        } }, h("span", { class: `${P}-l` }, `${LETTERS[c]} :`), h("span", { class: `${P}-t` }, cut ? "" : typo(t)));
      })),
      playing && sel != null
        ? h("div", { class: `${P}-confirm` },
          h("button", { class: `btn gold block ${P}-final`, onclick: () => { const c = sel; sel = null; ctx.sfx.tap(); ctx.act({ type: "answer", c }); } }, `C'est ma réponse finale : ${LETTERS[sel]} !`))
        : playing ? h("div", { class: `${P}-tip` }, "Touche une réponse, puis valide-la.") : null,
      last && !sus ? h("div", { class: `${P}-verdict ${last.ok ? "ok" : "bad"}` }, last.ok ? `✓ Bonne réponse ! ${eur(GAINS[i])}` : `✗ Mauvaise réponse… c'était ${LETTERS[q.k]}`) : null);
  }

  function stopBtn(s, p) {
    if (p.i === 0) return null;
    return h("button", { class: `btn ghost block ${P}-stop`, onclick: () => { ctx.sfx.tap(); ctx.act({ type: "stop" }); } }, `✋ Je m'arrête et je garde ${eur(won(p.i))}`);
  }

  function finalCard(s, p) {
    const msg = p.st === "won" ? "🏆 MILLIONNAIRE !" : p.st === "stop" ? "✋ Tu t'arrêtes là" : "💥 Perdu !";
    const sub = p.st === "won" ? "Les 15 questions sans faute, chapeau !" : p.st === "stop" ? `Sage décision à la question ${p.i + 1}.` : p.gain ? "Heureusement, le palier te rattrape." : "Tu repars les mains vides.";
    const amount = h("div", { class: `${P}-amount` }, eur(p.gain));
    const waiting = s.ids.filter((id) => s.pl[id].st === "play").length;
    if (!rev.counted) { rev.counted = true; if (p.gain) { amount.textContent = "0 €"; requestAnimationFrame(() => countUp(amount, 0, p.gain, 1200)); setTimeout(() => { if (!dead) amount.textContent = eur(p.gain); }, 1300); } }
    return h("div", { class: `${P}-end ${p.st}` },
      h("div", { class: `${P}-endt` }, msg),
      h("div", { class: `${P}-ends` }, "Tu repars avec"),
      amount,
      h("div", { class: `${P}-ends` }, sub),
      !s.done && waiting ? h("div", { class: `${P}-endw` }, `On attend ${waiting > 1 ? "les autres candidats" : "le dernier candidat"}…`) : null);
  }

  function others(s) {
    if (s.ids.length < 2) return null;
    const rows = s.ids.slice().sort((a, b) => s.pl[b].gain - s.pl[a].gain || s.pl[b].i - s.pl[a].i).map((id) => {
      const x = s.pl[id];
      const st = x.st === "play" ? `Q${x.i + 1}` : x.st === "won" ? "🏆" : x.st === "stop" ? "✋" : "💥";
      return h("div", { class: `${P}-op${id === ctx.me ? " me" : ""} ${x.st}` },
        h("span", { class: `${P}-opn` }, id === ctx.me ? "Toi" : nameOf(ctx, id)),
        h("span", { class: `${P}-ops` }, st),
        h("div", { class: `${P}-opbar` }, h("i", { style: { width: `${((x.st === "won" ? NQ : x.i) / NQ) * 100}%` } })),
        h("b", { class: `${P}-opg` }, eur(x.gain)));
    });
    return h("div", { class: `${P}-others` }, h("div", { class: `${P}-oth` }, "Les candidats"), rows);
  }

  update(ctx0);
  return { update, destroy() { dead = true; timers.forEach(clearTimeout); } };
}
