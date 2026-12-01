import { h } from "../ui.js";
import { nameOf } from "./common.js";
import { writeStart, writeEnd, voteEnd, author, voters, profileOf, MIN_LEN, MAX_LEN, REVEAL_MS } from "../games/deuxverites.js";
import { IDEAS, EXAMPLE } from "../data/deuxverites_data.js";

export const scoreOf = (s, id) => s.scores[id];
export const scoreLabel = (n, s, id) => `${n} pts · ${s.good[id] || 0} mensonge${(s.good[id] || 0) > 1 ? "s" : ""} trouvé${(s.good[id] || 0) > 1 ? "s" : ""}`;
const P = "g-deuxverites";
const L3 = ["A", "B", "C"];

export function mount(root, ctx0) {
  let ctx = ctx0, dead = false;
  const el = h("div", { class: P });
  root.append(el);
  const top = h("div", { class: `${P}-top` });
  const main = h("div", { class: `${P}-main` });
  el.append(top, main);

  let key = "", timeKey = "", form = null, lastLast = "";
  const me = () => ctx.me;
  const who = (id) => (id === me() ? "Toi" : nameOf(ctx, id));

  function view(s) {
    const now = Date.now();
    if (s.ph === "end") return "end";
    if (s.ph === "write") return now < writeStart(s) && s.last ? "reveal" : "write";
    if (now < s.vAt) return s.ai > 0 && s.last ? "reveal" : "intro";
    return "vote";
  }

  // ---------------------------------------- écriture
  function buildForm() {
    let lie = -1;
    const fields = [0, 1, 2].map((i) => {
      const ta = h("textarea", { class: `${P}-ta`, rows: 2, maxlength: MAX_LEN, placeholder: ["Une chose vraie (ou pas) sur toi…", "Une autre…", "Et une dernière…"][i], "aria-label": "Affirmation " + (i + 1) });
      const lieBtn = h("button", { type: "button", class: `${P}-lie`, onclick: () => { lie = i; ctx.sfx.tap(); paint(); } }, "🤥 Mensonge");
      const dice = h("button", { type: "button", class: `${P}-dice`, "aria-label": "Une idée au hasard", onclick: () => {
        const used = new Set(fields.map((f) => f.ta.value));
        const free = IDEAS.filter((x) => !used.has(x));
        ta.value = free[Math.floor(Math.random() * free.length)];
        ctx.sfx.tap(); paint();
      } }, "🎲 Idée");
      ta.addEventListener("input", () => paint());
      const box = h("div", { class: `${P}-field` }, h("div", { class: `${P}-fh` }, h("span", { class: `${P}-badge` }, L3[i]), ta), h("div", { class: `${P}-frow` }, dice, lieBtn));
      return { ta, lieBtn, box };
    });
    const hint = h("div", { class: `${P}-need` });
    const submit = h("button", { class: `btn green block ${P}-submit`, onclick: () => {
      const st = fields.map((f) => f.ta.value.trim());
      if (problem(st)) return;
      ctx.sfx.ok();
      ctx.act({ type: "write", st, lie });
    } }, "Envoyer mes affirmations");
    const exBox = h("div", { class: `${P}-ex`, style: { display: "none" } },
      EXAMPLE.st.map((x, i) => h("div", { class: `${P}-exl${i === EXAMPLE.lie ? " lie" : ""}` }, i === EXAMPLE.lie ? "🤥 " : "✓ ", x)),
      h("div", { class: "dim small" }, "Astuce : un mensonge crédible et une vérité surprenante, c'est imparable !"));
    const exBtn = h("button", { type: "button", class: `${P}-exbtn`, onclick: () => { exBox.style.display = exBox.style.display === "none" ? "" : "none"; } }, "💡 Voir un exemple");
    function problem(st) {
      if (st.some((x) => x.length < MIN_LEN)) return "Remplis les trois affirmations (ou lance le dé 🎲)";
      if (new Set(st.map((x) => x.toLowerCase())).size < 3) return "Les trois affirmations doivent être différentes";
      if (lie < 0) return "Touche « Mensonge » sous celle qui est fausse";
      return "";
    }
    function paint() {
      fields.forEach((f, i) => { f.lieBtn.classList.toggle("on", lie === i); f.box.classList.toggle("lie", lie === i); f.lieBtn.textContent = lie === i ? "🤥 C'est le mensonge" : "🤥 Mensonge ?"; });
      const pb = problem(fields.map((f) => f.ta.value.trim()));
      hint.textContent = pb || "Tout est prêt !";
      hint.classList.toggle("ok", !pb);
      submit.disabled = !!pb;
    }
    paint();
    const node = h("div", { class: `${P}-write` },
      h("div", { class: `${P}-intro-t` }, h("b", null, "Écris 2 vérités et 1 mensonge sur toi"), h("span", { class: "dim" }, "Les autres devront trouver lequel est faux."), exBtn),
      exBox, fields.map((f) => f.box), hint, submit);
    return node;
  }

  function waitWrite(s) {
    const mine = s.w[me()];
    const left = s.ids.filter((id) => !s.w[id]);
    return h("div", { class: `${P}-wait` },
      h("div", { class: `${P}-big` }, "✍️"),
      h("div", { class: `${P}-wt` }, mine ? "C'est envoyé ! On attend les autres…" : "Les autres écrivent…"),
      h("div", { class: `${P}-chips` }, s.ids.map((id) => h("span", { class: `${P}-chip${s.w[id] ? " done" : ""}` }, s.w[id] ? "✓ " : "✍️ ", who(id)))),
      mine ? h("div", { class: `${P}-mine` }, h("div", { class: "dim small" }, "Tes affirmations (dans l'ordre où les autres les verront) :"),
        mine.st.map((x, i) => h("div", { class: `${P}-exl${i === mine.lie ? " lie" : ""}` }, i === mine.lie ? "🤥 " : "✓ ", x))) : null,
      left.length ? null : h("div", { class: "dim" }, "C'est parti !"));
  }

  // ---------------------------------------- votes
  function voteView(s) {
    const a = author(s), w = s.w[a];
    const mine = s.votes[me()];
    const isAuthor = a === me();
    const prof = profileOf(s, a);
    const head = h("div", { class: `${P}-who` },
      h("div", { class: `${P}-wn` }, isAuthor ? "Tes affirmations" : `Les affirmations de ${nameOf(ctx, a)}`),
      prof && !isAuthor ? h("div", { class: `${P}-prof` }, `🤖 Profil imaginaire : ${prof}`) : null,
      h("div", { class: `${P}-q` }, isAuthor ? "Les autres cherchent ton mensonge…" : mine != null ? "Vote enregistré, on attend les autres…" : "Laquelle est le mensonge ?"));
    const cards = w.st.map((x, i) => h("button", {
      class: `${P}-opt${mine === i ? " picked" : ""}${mine != null && mine !== i ? " off" : ""}${isAuthor && i === w.lie ? " mylie" : ""}`,
      disabled: isAuthor || mine != null,
      onclick: () => { ctx.sfx.tap(); ctx.act({ type: "vote", i }); },
    }, h("span", { class: `${P}-badge` }, L3[i]), h("span", { class: `${P}-ot` }, x), isAuthor && i === w.lie ? h("span", { class: `${P}-tagl` }, "ton mensonge") : null));
    const vs = voters(s);
    return h("div", { class: `${P}-vote` }, head, h("div", { class: `${P}-opts` }, cards),
      h("div", { class: `${P}-chips` }, vs.map((id) => h("span", { class: `${P}-chip${id in s.votes ? " done" : ""}` }, id in s.votes ? "✓ " : "🤔 ", who(id)))));
  }

  function reveal(s, end) {
    const L = s.last;
    if (!L) return h("div", { class: `${P}-wait` }, h("div", { class: `${P}-big` }, "🏁"), h("div", { class: `${P}-wt` }, "Partie terminée !"));
    const nv = Object.keys(L.v).length;
    const found = Object.entries(L.v).filter(([, i]) => i === L.lie).map(([id]) => id);
    const myV = L.v[me()];
    let banner;
    if (L.a === me()) banner = L.f ? `😈 Tu as trompé ${L.f} joueur${L.f > 1 ? "s" : ""} !${s.bluff ? ` +${50 * L.f}` : ""}` : "😅 Personne ne s'est fait avoir…";
    else if (myV == null) banner = "⏱ Tu n'as pas voté";
    else banner = myV === L.lie ? "🔎 Bien vu ! +100" : `😵 ${nameOf(ctx, L.a)} t'a eu !`;
    const good = (L.a === me() && L.f) || (myV != null && myV === L.lie);
    const lines = L.st.map((x, i) => h("div", { class: `${P}-rv ${i === L.lie ? "lie" : "true"}` },
      h("div", { class: `${P}-rvh` }, h("span", { class: `${P}-badge` }, L3[i]), h("span", { class: `${P}-stamp` }, i === L.lie ? "MENSONGE" : "VRAI")),
      h("div", { class: `${P}-ot` }, x),
      h("div", { class: `${P}-vn` }, Object.entries(L.v).filter(([, v]) => v === i).map(([id]) => h("span", { class: `${P}-chip small` }, who(id))))));
    return h("div", { class: `${P}-reveal` },
      h("div", { class: `${P}-banner ${good ? "ok" : "bad"}` }, banner),
      h("div", { class: `${P}-wn` }, `Le mensonge de ${L.a === me() ? "toi" : nameOf(ctx, L.a)}`),
      lines,
      h("div", { class: "dim small center" }, nv ? `${found.length} sur ${nv} ont trouvé le mensonge` : "Personne n'a voté"),
      end ? h("div", { class: `${P}-next end` }, "🏁 Partie terminée !")
        : h("div", { class: `${P}-next` }, h("span", null, s.ph === "write" ? "Nouvelle série d'affirmations…" : "Joueur suivant…"),
          h("div", { class: `${P}-cd` }, h("i", { style: { animationDuration: Math.max(0, (s.ph === "write" ? writeStart(s) : s.vAt) - Date.now()) + "ms" } }))));
  }

  // ---------------------------------------- en-tête et rendu
  const clock = h("span", { class: `${P}-clock` });
  const barI = h("i");
  function tickClock(s, v) {
    let left = 0, tot = 1;
    if (v === "write") { left = writeEnd(s) - Date.now(); tot = writeEnd(s) - writeStart(s); }
    else if (v === "vote") { left = voteEnd(s) - Date.now(); tot = s.voteMs; }
    const n = Math.max(0, Math.ceil(left / 1000));
    clock.textContent = v === "write" ? `⏱ ${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}` : `⏱ ${n}`;
    clock.classList.toggle("hot", n <= 10);
    barI.style.width = Math.max(0, Math.min(100, (100 * left) / tot)) + "%";
    barI.className = n <= 10 ? "hot" : "";
  }

  function draw() {
    const s = ctx.state, v = view(s);
    const k = [v, s.rd, s.ai, v === "write" ? (s.w[me()] ? "w" + Object.keys(s.w).length : "f") : "", v === "vote" ? Object.keys(s.votes).join(",") : ""].join(":");
    const ser = s.rounds > 1 ? `Série ${Math.min(s.rd + 1, s.rounds)}/${s.rounds}` : "";
    const step = v === "write" ? "Écriture" : v === "end" ? "Terminé" : `Joueur ${Math.min(s.ai + (v === "reveal" ? 0 : 1), s.order.length)}/${s.order.length}`;
    top.replaceChildren(h("div", { class: `${P}-bar` }, h("span", { class: `${P}-num` }, step), ser ? h("span", { class: `${P}-tag` }, ser) : null,
      h("span", { class: `${P}-me` }, h("b", null, s.scores[me()] ?? 0), " pts"), v === "write" || v === "vote" ? clock : null),
      v === "write" || v === "vote" ? h("div", { class: `${P}-prog` }, barI) : null);
    if (v === "write" || v === "vote") tickClock(s, v);
    if (k === key) return;
    key = k;
    if (v === "write") {
      if (!s.w[me()] && s.ids.includes(me())) {
        if (!form || form.dataset.rd !== String(s.rd)) { form = buildForm(); form.dataset.rd = String(s.rd); }
        if (form.parentNode !== main || main.childNodes.length !== 1) main.replaceChildren(form);
      } else main.replaceChildren(waitWrite(s));
    } else if (v === "vote") main.replaceChildren(voteView(s));
    else if (v === "intro") main.replaceChildren(h("div", { class: `${P}-wait` }, h("div", { class: `${P}-big pop` }, "🗳️"), h("div", { class: `${P}-wt` }, "Place aux votes !"), h("div", { class: "dim" }, "Trouve le mensonge de chacun.")));
    else main.replaceChildren(reveal(s, v === "end"));
    // sons
    const lk = s.last ? s.last.a + ":" + s.last.r : "";
    if (lastLast && lk !== lastLast && s.last) {
      const L = s.last;
      if ((L.a === me() && L.f) || L.v[me()] === L.lie) ctx.sfx.coin(); else ctx.sfx.bad();
    }
    lastLast = lk || "x";
    if (v === "vote" && author(s) !== me() && !(me() in s.votes)) ctx.buzz(15);
  }

  const tick = setInterval(() => {
    if (dead) return;
    const s = ctx.state, v = view(s);
    if (!key.startsWith(v + ":")) { draw(); return; }
    if (v === "write" || v === "vote") tickClock(s, v);
    const end = s.ph === "write" ? writeEnd(s) : s.ph === "vote" ? voteEnd(s) : 0;
    const k = s.ph + ":" + s.rd + ":" + s.ai;
    if (end && Date.now() > end + (ctx.isHost ? 400 : 5000) && timeKey !== k) { timeKey = k; ctx.act({ type: "time" }); }
  }, 250);

  draw();
  return { update(c) { ctx = c; draw(); }, destroy() { dead = true; clearInterval(tick); } };
}
export { REVEAL_MS };
