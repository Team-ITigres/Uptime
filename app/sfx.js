/* Uptime — sons WebAudio synthétisés (aucun fichier). Coupables dans le profil. */
(function (G) {
'use strict';
const U = G.Uptime;
let AC = null, master = null;
const on = () => !U.store || U.store.P.set.snd !== false;
function ctx() {
  if (!AC) { AC = new (G.AudioContext || G.webkitAudioContext)(); master = AC.createGain(); master.gain.value = .9; master.connect(AC.destination); }
  if (AC.state === 'suspended') AC.resume();
  return AC;
}
// tone(fréquence, durée, décalage, forme, volume, glissement)
function tone(f, d, t = 0, type = 'sine', v = .05, slide = 0) {
  if (!on()) return;
  try {
    const A = ctx(), o = A.createOscillator(), g = A.createGain(), n = A.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f, n); if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, n + d);
    g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(v, n + .01); g.gain.exponentialRampToValueAtTime(.0001, n + d);
    o.connect(g).connect(master); o.start(n); o.stop(n + d + .05);
  } catch (e) { /* audio indisponible */ }
}
U.sfx = {
  tap: () => tone(1250, .04, 0, 'sine', .018),
  next: () => { tone(740, .07, 0, 'sine', .022); tone(988, .09, .04, 'sine', .018); },
  ok: () => { tone(660, .12, 0, 'triangle', .045); tone(990, .2, .07, 'triangle', .04); },
  no: () => { tone(220, .22, 0, 'triangle', .05, .8); },
  combo: n => { const b = 520 * Math.pow(1.06, Math.min(n, 12)); tone(b, .1, 0, 'triangle', .04); tone(b * 1.5, .14, .06, 'triangle', .035); },
  key: () => tone(2200 + Math.random() * 300, .015, 0, 'square', .006),
  obj: () => { tone(880, .1, 0, 'sine', .04); tone(1320, .16, .08, 'sine', .035); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, .38, i * .085, 'triangle', .045)),
  up: () => { [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .42, i * .07, 'sine', .045)); tone(196, .8, 0, 'triangle', .03); },
  flip: () => tone(500, .08, 0, 'sine', .02, 1.6),
  error: () => tone(160, .14, 0, 'square', .02),
};
})(window);
