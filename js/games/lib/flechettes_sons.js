// Petits sons de synthèse pour les jeux d'adresse (fléchettes, mini-golf, pétanque).
// Respecte le réglage « son » de l'appli. Aucun fichier audio : tout est généré.
import { prefs } from "../../ui.js";

let ac = null;
function ctx() {
  if (!prefs.sound) return null;
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); return ac; } catch { return null; }
}
function tone(freq, dur, type = "sine", vol = 0.06, delay = 0, slide = 0) {
  const a = ctx(); if (!a) return;
  try {
    const t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}
// bruit filtré (souffle, impact, roulement)
function noise(dur, freq = 800, q = 1, vol = 0.08, delay = 0, type = "bandpass") {
  const a = ctx(); if (!a) return;
  try {
    const t = a.currentTime + delay;
    const n = Math.max(1, Math.floor(a.sampleRate * dur));
    const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(a.destination);
    src.start(t); src.stop(t + dur + 0.02);
  } catch {}
}

export const fx = {
  whoosh: () => noise(0.22, 1800, 0.8, 0.05),
  thud: () => { noise(0.08, 900, 2, 0.14); tone(180, 0.09, "triangle", 0.07, 0, -80); },
  miss: () => { noise(0.1, 400, 1, 0.1); tone(110, 0.16, "sine", 0.05); },
  putt: () => { tone(1500, 0.05, "triangle", 0.07); noise(0.05, 3000, 2, 0.05); },
  wall: (v = 1) => { tone(420, 0.05, "square", 0.025 * Math.min(1.5, v)); noise(0.04, 1200, 3, 0.05 * Math.min(1.5, v)); },
  cup: () => { tone(700, 0.08, "triangle", 0.07); tone(520, 0.1, "triangle", 0.07, 0.07); tone(380, 0.16, "triangle", 0.06, 0.15); },
  splash: () => { noise(0.4, 900, 0.6, 0.12); noise(0.3, 2500, 1, 0.05, 0.08); },
  clack: (v = 1) => { tone(2400, 0.05, "square", 0.03 * Math.min(1.6, v)); tone(3300, 0.04, "triangle", 0.05 * Math.min(1.6, v)); noise(0.03, 4000, 4, 0.08 * Math.min(1.6, v)); },
  land: () => { noise(0.14, 260, 0.9, 0.16); tone(90, 0.12, "sine", 0.06, 0, -30); },
  roll: (dur = 0.6) => noise(dur, 350, 0.7, 0.035),
  tick: () => tone(1200, 0.03, "square", 0.02),
};
