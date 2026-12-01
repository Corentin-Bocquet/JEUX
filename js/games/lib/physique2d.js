// Moteur physique 2D DÉTERMINISTE partagé par billard, footpichenette et airhockey.
// Des disques sur une table rectangulaire : collisions élastiques, frottement, bandes,
// ouvertures (poches, buts), poteaux fixes. Pas de temps fixe et uniquement + - * / et racine :
// la même entrée donne exactement la même sortie sur tous les appareils.
// Aucun DOM ici : la vue rejoue simulate() avec record pour animer exactement ce que la logique a calculé.

export const DT = 1 / 240;     // pas de base (s)
export const REC = 4;          // une image enregistrée tous les 4 pas = 60 images/s

const R5 = (v) => Math.round(v * 1e5) / 1e5;
export const round5 = R5;

// world : {
//   w, h            dimensions de la table (origine en haut à gauche)
//   e               restitution des bandes (0..1)
//   gaps            ouvertures dans les bandes : [{ side: "T"|"B"|"L"|"R", a, b, pass }]
//                   pass = true : seuls les corps « pass » la franchissent (but) ; sinon tous (poche)
//   pockets         poches : [{ x, y, r }] (un centre qui y entre est empoché)
//   goals           buts : [{ side, a, b, id, depth }] (un corps « pass » qui y entre entièrement marque)
//   posts           poteaux fixes : [{ x, y, r, e? }]
//   stop            vitesse sous laquelle un corps s'arrête (défaut 0.004)
//   maxT            durée maximale simulée (s)
//   midY            si présent : ev.cross passe à vrai quand le corps 0 franchit cette ligne
// }
// bodies : [{ x, y, vx, vy, r, m, mu (freinage, unités/s²), damp (amortissement /s), pass, out, kin }]
//   kin : corps piloté (gardien) { track, lo, hi, vmax } : il glisse sur l'axe x (y fixe) vers le x du corps
//         `track`, sans dépasser vmax ; masse infinie dans les chocs. Il ne compte pas pour l'arrêt.
// Retour : { bodies, ev, frames?, steps }
//   ev.first      premier corps touché par le corps 0 (-1 sinon)
//   ev.railAfter  une bande touchée par n'importe quel corps après ce premier contact
//   ev.pots       [{ i, p, f }] corps empochés (indice de poche, image)
//   ev.goals      [{ i, g, f }] buts marqués (id du but, image)
//   ev.knocks     [{ f, v, k }] chocs pour les sons (k: "b" corps, "w" bande, "p" poteau)
export function simulate(world, bodies0, record = false) {
  const B = bodies0.map((b) => ({ x: +b.x, y: +b.y, vx: +b.vx || 0, vy: +b.vy || 0, r: b.r, m: b.m || 1,
    mu: b.mu == null ? 0.3 : b.mu, damp: b.damp || 0, pass: !!b.pass, out: b.out ? 1 : 0, net: 0, kin: b.kin || null }));
  if (B.some((b) => b.kin)) for (const b of B) if (b.kin) { b.vx = 0; b.vy = 0; }
  const n = B.length;
  const W = world.w, H = world.h, E = world.e == null ? 0.8 : world.e;
  const gaps = world.gaps || [], pockets = world.pockets || [], goals = world.goals || [], posts = world.posts || [];
  const STOP = world.stop || 0.004;
  const maxSteps = Math.ceil((world.maxT || 12) / DT);
  let minR = 1;
  for (const b of B) if (b.r < minR) minR = b.r;
  const ev = { first: -1, railAfter: false, pots: [], goals: [], knocks: [], cross: false };
  const midY = world.midY, side0 = midY != null && n ? B[0].y > midY : false;
  const frames = [];
  let frame = 0;
  const knock = (v, k) => {
    if (!record || v < 0.05) return;
    const last = ev.knocks[ev.knocks.length - 1];
    if (last && last.f === frame) { if (v > last.v) { last.v = R5(v); last.k = k; } return; }
    if (ev.knocks.length < 400) ev.knocks.push({ f: frame, v: R5(v), k });
  };
  const inGap = (side, t, b) => {
    for (const g of gaps) if (g.side === side && t > g.a && t < g.b && (!g.pass || b.pass)) return true;
    return false;
  };
  const snap = () => {
    const f = new Array(n * 2);
    for (let i = 0; i < n; i++) { f[2 * i] = Math.round(B[i].x * 1e4) / 1e4; f[2 * i + 1] = Math.round(B[i].y * 1e4) / 1e4; }
    frames.push(f);
  };
  if (record) snap();
  let step = 0;
  for (; step < maxSteps; step++) {
    // sous-pas : jamais plus de 35 % du plus petit rayon par sous-pas (pas d'effet tunnel)
    let maxV = 0;
    for (const b of B) {
      if (b.out) continue;
      const v2 = b.vx * b.vx + b.vy * b.vy;
      if (v2 > maxV) maxV = v2;
    }
    maxV = Math.sqrt(maxV);
    let sub = Math.ceil((maxV * DT) / (0.35 * minR));
    if (sub < 1) sub = 1; if (sub > 12) sub = 12;
    const dt = DT / sub;
    for (let s = 0; s < sub; s++) {
      // déplacement + frottement
      for (const b of B) {
        if (b.out === 1) continue;
        if (b.kin) {
          const t = B[b.kin.track];
          let tx = t.out ? b.x : t.x;
          if (tx < b.kin.lo) tx = b.kin.lo; else if (tx > b.kin.hi) tx = b.kin.hi;
          let d = tx - b.x;
          const lim = b.kin.vmax * dt;
          if (d > lim) d = lim; else if (d < -lim) d = -lim;
          b.x += d; b.vx = d / dt; b.vy = 0;
          continue;
        }
        if (b.net) {
          // au fond du but : le corps ralentit vite et reste dans le filet
          b.x += b.vx * dt; b.y += b.vy * dt;
          const k = 1 - 9 * dt; b.vx *= k; b.vy *= k;
          const g = b.net;
          const lo = g.a + b.r, hi = g.b - b.r;
          if (g.side === "T" || g.side === "B") {
            if (b.x < lo) { b.x = lo; b.vx = -b.vx * 0.3; } else if (b.x > hi) { b.x = hi; b.vx = -b.vx * 0.3; }
            if (g.side === "T" && b.y < -g.depth + b.r) { b.y = -g.depth + b.r; b.vy = -b.vy * 0.3; }
            if (g.side === "B" && b.y > H + g.depth - b.r) { b.y = H + g.depth - b.r; b.vy = -b.vy * 0.3; }
          } else {
            if (b.y < lo) { b.y = lo; b.vy = -b.vy * 0.3; } else if (b.y > hi) { b.y = hi; b.vy = -b.vy * 0.3; }
            if (g.side === "L" && b.x < -g.depth + b.r) { b.x = -g.depth + b.r; b.vx = -b.vx * 0.3; }
            if (g.side === "R" && b.x > W + g.depth - b.r) { b.x = W + g.depth - b.r; b.vx = -b.vx * 0.3; }
          }
          continue;
        }
        if (b.vx === 0 && b.vy === 0) continue;
        b.x += b.vx * dt; b.y += b.vy * dt;
        const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        let ns = (sp - b.mu * dt) * (1 - b.damp * dt);
        if (ns < STOP * 0.5 || ns <= 0) ns = 0;
        if (ns === 0) { b.vx = 0; b.vy = 0; } else { b.vx *= ns / sp; b.vy *= ns / sp; }
      }
      if (midY != null && !ev.cross && (B[0].y > midY) !== side0) ev.cross = true;
      // bandes, poches, buts
      for (let i = 0; i < n; i++) {
        const b = B[i];
        if (b.out || b.net || b.kin) continue;
        let hitWall = 0;
        if (b.x < b.r) {
          if (!inGap("L", b.y, b)) { b.x = b.r; if (b.vx < 0) { hitWall = -b.vx; b.vx = -b.vx * E; } }
        } else if (b.x > W - b.r) {
          if (!inGap("R", b.y, b)) { b.x = W - b.r; if (b.vx > 0) { hitWall = b.vx; b.vx = -b.vx * E; } }
        }
        if (b.y < b.r) {
          if (!inGap("T", b.x, b)) { b.y = b.r; if (b.vy < 0) { hitWall = Math.max(hitWall, -b.vy); b.vy = -b.vy * E; } }
        } else if (b.y > H - b.r) {
          if (!inGap("B", b.x, b)) { b.y = H - b.r; if (b.vy > 0) { hitWall = Math.max(hitWall, b.vy); b.vy = -b.vy * E; } }
        }
        if (hitWall) { if (ev.first >= 0) ev.railAfter = true; knock(hitWall, "w"); }
        // poches
        for (let p = 0; p < pockets.length; p++) {
          const q = pockets[p], dx = b.x - q.x, dy = b.y - q.y;
          if (dx * dx + dy * dy < q.r * q.r) { b.out = 1; b.vx = 0; b.vy = 0; b.x = q.x; b.y = q.y; ev.pots.push({ i, p, f: frame }); break; }
        }
        if (b.out) continue;
        // buts : le corps a entièrement franchi la ligne
        for (const g of goals) {
          if (!b.pass) break;
          const t = g.side === "T" || g.side === "B" ? b.x : b.y;
          if (t <= g.a || t >= g.b) continue;
          const over = g.side === "T" ? -b.y : g.side === "B" ? b.y - H : g.side === "L" ? -b.x : b.x - W;
          if (over > b.r) { b.net = g; ev.goals.push({ i, g: g.id, f: frame }); break; }
        }
        if (b.net) continue;
        // sorti de la table par une ouverture sans tomber dans une poche : on l'empoche dans la plus proche
        if (pockets.length && (b.x < -b.r * 2 || b.x > W + b.r * 2 || b.y < -b.r * 2 || b.y > H + b.r * 2)) {
          let best = 0, bd = 1e9;
          pockets.forEach((q, p) => { const d = (b.x - q.x) * (b.x - q.x) + (b.y - q.y) * (b.y - q.y); if (d < bd) { bd = d; best = p; } });
          b.out = 1; b.vx = 0; b.vy = 0; b.x = pockets[best].x; b.y = pockets[best].y; ev.pots.push({ i, p: best, f: frame });
        }
      }
      // poteaux (mâchoires des poches, montants des buts, maillets fixes)
      for (const b of B) {
        if (b.out || b.net || b.kin) continue;
        for (const q of posts) {
          const dx = b.x - q.x, dy = b.y - q.y, R = b.r + q.r, d2 = dx * dx + dy * dy;
          if (d2 >= R * R || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          b.x = q.x + nx * R; b.y = q.y + ny * R;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const e = q.e == null ? E : q.e;
            b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
            if (ev.first >= 0) ev.railAfter = true;
            knock(-vn, "p");
          }
        }
      }
      // corps entre eux
      for (let i = 0; i < n; i++) {
        const a = B[i];
        if (a.out || a.net) continue;
        for (let j = i + 1; j < n; j++) {
          const c = B[j];
          if (c.out || c.net) continue;
          if (a.vx === 0 && a.vy === 0 && c.vx === 0 && c.vy === 0) continue;
          const dx = c.x - a.x, dy = c.y - a.y, R = a.r + c.r, d2 = dx * dx + dy * dy;
          if (d2 >= R * R || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
          if (a.kin && c.kin) continue;
          const ia = a.kin ? 0 : 1 / a.m, ic = c.kin ? 0 : 1 / c.m;
          const rel = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
          if (rel > 0) {
            const e = world.eb == null ? 0.95 : world.eb;
            const J = ((1 + e) * rel) / (ia + ic);
            a.vx -= J * ia * nx; a.vy -= J * ia * ny;
            c.vx += J * ic * nx; c.vy += J * ic * ny;
            if (i === 0 && ev.first < 0) ev.first = j;
            knock(rel, "b");
          }
          const push = (R - d) / (ia + ic);
          a.x -= nx * push * ia; a.y -= ny * push * ia;
          c.x += nx * push * ic; c.y += ny * push * ic;
        }
      }
    }
    if (record && (step + 1) % REC === 0) { frame++; snap(); }
    let moving = false;
    for (const b of B) if (!b.out && !b.kin && (b.net ? (b.vx * b.vx + b.vy * b.vy) > 1e-4 : (b.vx !== 0 || b.vy !== 0))) { moving = true; break; }
    if (!moving) { step++; break; }
  }
  for (const b of B) if (!b.net) { b.vx = 0; b.vy = 0; }
  // (les gardiens gardent leur position finale)
  if (record) { frame++; snap(); }
  const out = B.map((b) => ({ x: R5(b.x), y: R5(b.y), out: b.out || (b.net ? 2 : 0) }));
  return record ? { bodies: out, ev, frames, steps: step } : { bodies: out, ev, steps: step };
}

// Durée (ms) de l'animation d'une simulation de `steps` pas.
export const durMs = (steps) => Math.round(steps * DT * 1000);

// Lancer de rayon pour les aides de visée : le disque i part dans la direction (dx, dy) (normalisée).
// Retourne le premier obstacle : { t, x, y, kind: "body"|"wall"|"post"|"gap", j, nx, ny }
// (x, y) est la position du centre du disque au contact ; (nx, ny) la normale au contact.
export function castRay(world, bodies, i, dx, dy, maxT = 10) {
  const b = bodies[i];
  const r = b.r;
  let best = { t: maxT, x: b.x + dx * maxT, y: b.y + dy * maxT, kind: "none", j: -1, nx: 0, ny: 0 };
  const circ = (cx, cy, R, kind, j) => {
    const fx = b.x - cx, fy = b.y - cy;
    const bb = fx * dx + fy * dy, cc = fx * fx + fy * fy - R * R;
    if (cc < 0) return;
    const disc = bb * bb - cc;
    if (disc < 0) return;
    const t = -bb - Math.sqrt(disc);
    if (t > 1e-6 && t < best.t) {
      const x = b.x + dx * t, y = b.y + dy * t, d = R || 1;
      best = { t, x, y, kind, j, nx: (x - cx) / d, ny: (y - cy) / d };
    }
  };
  bodies.forEach((o, j) => { if (j !== i && !o.out) circ(o.x, o.y, o.r + r, "body", j); });
  (world.posts || []).forEach((q, j) => circ(q.x, q.y, q.r + r, "post", j));
  const wall = (t, nx, ny, side, along) => {
    if (t <= 1e-6 || t >= best.t) return;
    const x = b.x + dx * t, y = b.y + dy * t;
    const tt = along === "x" ? x : y;
    const open = (world.gaps || []).some((g) => g.side === side && tt > g.a && tt < g.b && (!g.pass || b.pass));
    best = { t, x, y, kind: open ? "gap" : "wall", j: -1, nx, ny };
  };
  if (dx < 0) wall((r - b.x) / dx, 1, 0, "L", "y");
  if (dx > 0) wall((world.w - r - b.x) / dx, -1, 0, "R", "y");
  if (dy < 0) wall((r - b.y) / dy, 0, 1, "T", "x");
  if (dy > 0) wall((world.h - r - b.y) / dy, 0, -1, "B", "x");
  return best;
}

// Ramène un tir (vx, vy) à une vitesse entre 0 et vmax, arrondi pour un état compact.
export function clampShot(vx, vy, vmax) {
  vx = +vx || 0; vy = +vy || 0;
  const s = Math.sqrt(vx * vx + vy * vy);
  if (s > vmax) { vx *= vmax / s; vy *= vmax / s; }
  return { vx: R5(vx), vy: R5(vy) };
}

// Vecteur unitaire depuis un angle (pour les robots et les vues seulement, jamais dans simulate).
export const unit = (a) => [Math.cos(a), Math.sin(a)];
