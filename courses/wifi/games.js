/* Wi-Fi entreprise — mini-jeux du métier : budget de liaison, plan de canaux 2,4 GHz, coût des beacons,
   composition de la sécurité d'un WLAN et étude de site prédictive. */
(function (G) {
'use strict';
const K = G.GAMEKIT, esc = K.esc, fb = K.fb;
const PL1 = { 24: 40.05, 5: 46.4, 6: 47.9 }, NOISE = { 24: -92, 5: -95, 6: -96 };
const SNR_MCS = [5, 8, 11, 14, 18, 21, 23, 25, 29, 31, 34, 37];
const HE20 = [8.6, 17.2, 25.8, 34.4, 51.6, 68.8, 77.4, 86.0, 103.2, 114.7, 129.0, 143.4];
const rssiOf = (b, p, d, n) => p - (PL1[b] + 10 * n * Math.log10(Math.max(1, d)));
const mcsOf = snr => { let m = -1; SNR_MCS.forEach((s, i) => { if (snr >= s) m = i; }); return m; };
const shell = (el, inner) => { el.innerHTML = '<div class="game wf-game">' + inner + '<div class="gfb" role="status" aria-live="polite"></div></div>'; return el.querySelector('.wf-game'); };

// ------------------------------------------------------------------ 1. budget de liaison : puissance, distance, bande -> RSSI, SNR, MCS
G.GAMES.wfLink = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [
    { b: '5', p: 14, n: 3, goal: 'mcs', v: 7, txt: 'Smartphone en 5 GHz, AP à 14 dBm, coursive en béton (n = 3). Jusqu\'à quelle distance garde-t-on au moins le <b>MCS 7</b> (86 Mb/s par flux) ?' },
    { b: '24', p: 20, n: 3.3, goal: 'rssi', v: -67, txt: 'AP 2,4 GHz à 20 dBm dans les bureaux du siège (n = 3,3). À quelle distance le signal passe-t-il sous <b>-67 dBm</b>, le seuil des applications vocales ?' },
    { b: '6', p: 12, n: 3, goal: 'rssi', v: -67, txt: 'AP 6 GHz à 12 dBm (LPI), même coursive. Quelle distance pour rester au-dessus de <b>-67 dBm</b> ? Compare avec le 5 GHz.' },
  ];
  let i = 0, ok = 0;
  const root = shell(el, '<p class="wf-gintro"></p><div class="wf-gctl"><label>Distance <input type="range" min="1" max="80" value="10" aria-label="Distance en mètres"><output></output></label></div><div class="wf-gread" aria-live="polite"></div><div class="wf-gact"><button type="button" class="btn sm" data-g="ok">Valider cette distance</button></div>');
  const rng = root.querySelector('input'), out = root.querySelector('output'), read = root.querySelector('.wf-gread'), intro = root.querySelector('.wf-gintro');
  const answer = r => { for (let d = 80; d >= 1; d -= 0.5) { const rs = rssiOf(r.b, r.p, d, r.n); if (r.goal === 'rssi' ? rs >= r.v : mcsOf(rs - NOISE[r.b]) >= r.v) return d; } return 1; };
  function paint() {
    const r = R[i], d = +rng.value, rs = rssiOf(r.b, r.p, d, r.n), snr = rs - NOISE[r.b], m = mcsOf(snr);
    intro.innerHTML = '<b>Manche ' + (i + 1) + ' / ' + R.length + '</b> · ' + r.txt;
    out.textContent = d + ' m';
    read.innerHTML = '<span>RSSI <b>' + rs.toFixed(1) + ' dBm</b></span><span>Bruit <b>' + NOISE[r.b] + ' dBm</b></span><span>SNR <b>' + snr.toFixed(1) + ' dB</b></span><span>' + (m < 0 ? 'Débit : <b>hors cellule</b>' : 'MCS <b>' + m + '</b> · <b>' + HE20[m] + ' Mb/s</b> par flux (20 MHz)') + '</span><i class="wf-gbar" style="--v:' + Math.max(0, Math.min(100, (rs + 95) * 2)) + '%"></i>';
  }
  rng.addEventListener('input', paint);
  root.addEventListener('click', e => {
    if (!e.target.closest('[data-g="ok"]')) return;
    const r = R[i], d = +rng.value, a = answer(r), good = Math.abs(d - a) <= Math.max(2, a * 0.12);
    if (good) ok++;
    fb(el, good, (good ? '<b>Juste.</b> ' : '<b>Pas tout à fait.</b> ') + 'La limite tombe vers <b>' + a.toFixed(0) + ' m</b>. ' + (r.b === '6' ? 'Le 6 GHz perd ~1,5 dB de plus que le 5 GHz à distance égale et la puissance LPI est plafonnée : les cellules 6 GHz sont plus petites, il faut une densité d\'AP pensée pour lui.' : r.b === '24' ? 'Le 2,4 GHz porte loin, c\'est justement son problème en entreprise : ses cellules se recouvrent et il n\'a que trois canaux sans recouvrement.' : 'Chaque 3 dB de SNR perdu fait descendre d\'un cran de modulation : la distance coûte d\'abord du débit, bien avant de couper la liaison.'));
    if (i < R.length - 1) { i++; rng.value = 10; setTimeout(paint, 0); } else { root.querySelector('[data-g="ok"]').disabled = true; if (ok >= 2) solve(ok / R.length); else fb(el, false, '<b>' + ok + ' / ' + R.length + '.</b> Recommence en observant comment le SNR évolue de 10·n·log10(d).'); }
  });
  paint();
};

// ------------------------------------------------------------------ 2. plan de canaux 2,4 GHz : 1 / 6 / 11 sans voisin sur le même canal
G.GAMES.wfChannels = (el, o = {}, solve = () => {}) => {
  const N = o.nodes || [[90, 60], [230, 60], [370, 60], [160, 150], [300, 150], [440, 150], [90, 240], [230, 240], [370, 240]];
  const E = o.edges || [[0, 1], [1, 2], [0, 3], [1, 3], [1, 4], [2, 4], [2, 5], [4, 5], [3, 4], [3, 6], [3, 7], [4, 7], [4, 8], [5, 8], [6, 7], [7, 8]];
  const CH = [1, 6, 11], col = { 1: '#3b82f6', 6: '#16a34a', 11: '#ea580c' };
  const st = N.map(() => 1);
  let won = false;
  const root = shell(el, '<p class="wf-gintro">Neuf AP d\'un étage. Un trait relie deux AP qui s\'entendent au-dessus de -82 dBm. Clique (ou Entrée) sur un AP pour faire tourner son canal 1 → 6 → 11. Objectif : <b>aucun trait entre deux AP du même canal</b>.</p><svg class="wf-gsvg" viewBox="0 0 530 300" role="group" aria-label="Plan de canaux"></svg><p class="wf-gcount"></p>');
  const svg = root.querySelector('svg'), cnt = root.querySelector('.wf-gcount');
  function paint() {
    const bad = E.filter(([a, b]) => st[a] === st[b]);
    svg.innerHTML = E.map(([a, b]) => '<line x1="' + N[a][0] + '" y1="' + N[a][1] + '" x2="' + N[b][0] + '" y2="' + N[b][1] + '" class="wf-gl' + (st[a] === st[b] ? ' bad' : '') + '"/>').join('') +
      N.map(([x, y], k) => '<g class="wf-gn" data-k="' + k + '" tabindex="0" role="button" aria-label="AP ' + (k + 1) + ', canal ' + st[k] + '"><circle cx="' + x + '" cy="' + y + '" r="24" style="fill:' + col[st[k]] + '"/><text x="' + x + '" y="' + (y + 5) + '">' + st[k] + '</text><text x="' + x + '" y="' + (y + 40) + '" class="wf-gsub">AP ' + (k + 1) + '</text></g>').join('');
    cnt.textContent = bad.length ? bad.length + ' paire(s) en interférence co-canal' : 'Aucune interférence co-canal';
    if (!bad.length && !won) { won = true; fb(el, true, '<b>Plan valide.</b> Trois canaux suffisent seulement parce que chaque AP n\'entend que quelques voisins. Au stade, avec des AP qui s\'entendent tous, il faut d\'abord <b>réduire la puissance ou couper des radios 2,4 GHz</b> : aucun « coloriage » ne peut tenir avec trois couleurs.'); solve(); }
  }
  const turn = g => { if (!g) return; const k = +g.dataset.k; st[k] = CH[(CH.indexOf(st[k]) + 1) % 3]; paint(); const n = svg.querySelector('[data-k="' + k + '"]'); if (n) n.focus(); };
  svg.addEventListener('click', e => turn(e.target.closest('.wf-gn')));
  svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); turn(e.target.closest('.wf-gn')); } });
  paint(); fb(el, false, 'Tous les AP démarrent sur le canal 1 : c\'est la configuration usine de bien des bornes grand public.');
};

// ------------------------------------------------------------------ 3. coût des beacons : SSID × débit de base × AP co-canal
G.GAMES.wfAirtime = (el, o = {}, solve = () => {}) => {
  const st = { ssid: 6, rate: 1, aps: 3 };
  let won = false;
  const root = shell(el, '<p class="wf-gintro">Chaque SSID émet un beacon environ 10 fois par seconde, <b>au plus bas débit obligatoire</b>. Au stade, trois AP 2,4 GHz s\'entendent sur le même canal. Il te faut au moins Aurora-Interne, Aurora-Public et Aurora-Billet. Ramène la part de temps d\'antenne consommée par les beacons <b>sous 5 %</b>.</p><div class="wf-gctl"></div><div class="wf-gread"></div>');
  const ctl = root.querySelector('.wf-gctl'), read = root.querySelector('.wf-gread');
  const cost = () => { const air = (2800 / (st.rate * 1e6) + 0.000192) * 9.77; return Math.min(100, air * 100 * st.ssid * st.aps); };
  function paint() {
    ctl.innerHTML = '<label>SSID diffusés <select data-k="ssid" aria-label="Nombre de SSID">' + [1, 2, 3, 4, 5, 6, 8].map(n => '<option' + (n === st.ssid ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' +
      '<label>Plus bas débit obligatoire <select data-k="rate" aria-label="Débit de base">' + [1, 2, 6, 12, 24].map(n => '<option value="' + n + '"' + (n === st.rate ? ' selected' : '') + '>' + n + ' Mb/s</option>').join('') + '</select></label>' +
      '<label>AP sur le même canal <select data-k="aps" aria-label="AP co-canal">' + [1, 2, 3, 4, 6].map(n => '<option' + (n === st.aps ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
    const c = cost();
    read.innerHTML = '<span>Beacons : <b>' + c.toFixed(1) + ' %</b> du temps d\'antenne</span><i class="wf-gbar ' + (c > 20 ? 'hot' : '') + '" style="--v:' + c + '%"></i><span>Il reste ' + (100 - c).toFixed(0) + ' % pour les données de ' + (st.aps * 120) + ' spectateurs.</span>';
    if (!won && c < 5 && st.ssid >= 3) { won = true; fb(el, true, '<b>Bien vu.</b> Le levier le plus puissant est le débit de base : passer de 1 à 12 Mb/s divise le coût d\'un beacon par près de 9. Couper 802.11b n\'exclut aucun terminal moderne, et chaque SSID superflu supprimé rapporte autant. Règle de terrain : 3 ou 4 SSID au maximum.'); solve(); }
    else if (!won) fb(el, false, st.ssid < 3 ? 'Il faut au moins les trois SSID métier.' : 'Encore trop : joue sur le débit de base et le nombre de SSID.');
  }
  ctl.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { st[k] = +e.target.value; paint(); const n = ctl.querySelector('[data-k="' + k + '"]'); if (n) n.focus(); } });
  paint();
};

// ------------------------------------------------------------------ 4. composer la sécurité d'un WLAN
G.GAMES.wfSecure = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || [
    { p: '<b>Aurora-Billet</b> : scanners récents, 5 et 6 GHz, une phrase secrète partagée gérée par le MDM.', ok: s => s.wpa3 && !s.wpa2 && s.sae && !s.psk && !s.x && !s.x256 && !s.owe && s.pmf === 'req', w: 'WPA3 seul + SAE + PMF obligatoire : seule combinaison « Personal » admise en 6 GHz. Laisser PSK ouvrirait le WLAN aux attaques par dictionnaire hors ligne.' },
    { p: '<b>Aurora-Caisse</b> : deux TPE anciens (WPA2-PSK, sans PMF) et une tablette récente, pendant six mois de migration.', ok: s => s.wpa2 && s.wpa3 && s.psk && s.sae && !s.x && !s.x256 && s.pmf === 'opt', w: 'Mode transition : WPA2 + WPA3, PSK + SAE, PMF <i>optionnel</i> (le rendre obligatoire bloquerait les TPE). À retirer dès le remplacement des terminaux.' },
    { p: '<b>Aurora-Interne</b> : postes gérés en EAP-TLS, WPA3-Enterprise, itinérance rapide pour la voix.', ok: s => s.wpa3 && !s.wpa2 && s.x256 && s.ft && !s.x && !s.psk && !s.sae && s.pmf === 'req', w: 'WPA3-Enterprise : AKM 802.1X-SHA256 (et FT-802.1X pour 802.11r), PMF obligatoire. L\'AKM 802.1X « classique » n\'est accepté qu\'avec WPA2.' },
    { p: '<b>Aurora-Public en 6 GHz</b> : réseau sans mot de passe, mais chiffré entre le smartphone et l\'AP.', ok: s => s.wpa3 && s.owe && !s.psk && !s.sae && !s.x && !s.x256 && s.pmf === 'req', w: 'OWE (Enhanced Open) chiffre chaque session sans secret partagé. Un SSID totalement ouvert est interdit en 6 GHz. OWE ne remplace pas le portail : il protège la confidentialité, pas l\'identité.' },
  ];
  let i = 0, score = 0;
  const T = [['wpa2', 'WPA2'], ['wpa3', 'WPA3'], ['x', '802.1X'], ['x256', '802.1X-SHA256'], ['psk', 'PSK'], ['sae', 'SAE'], ['owe', 'OWE'], ['ft', 'Fast Transition (802.11r)']];
  const root = shell(el, '<p class="wf-gintro"></p><div class="wf-gsec"></div><div class="wf-gact"><button type="button" class="btn sm" data-g="ok">Appliquer au WLAN</button></div>');
  const intro = root.querySelector('.wf-gintro'), box = root.querySelector('.wf-gsec');
  let s;
  function reset() { s = { wpa2: true, wpa3: false, x: true, x256: false, psk: false, sae: false, owe: false, ft: false, pmf: 'dis' }; }
  function paint() {
    intro.innerHTML = '<b>WLAN ' + (i + 1) + ' / ' + R.length + '</b> · ' + R[i].p;
    box.innerHTML = T.map(([k, t]) => '<button type="button" class="wf-gtog" aria-pressed="' + !!s[k] + '" data-k="' + k + '">' + esc(t) + '</button>').join('') + '<label class="wf-gpmf">PMF <select aria-label="PMF">' + [['dis', 'Disabled'], ['opt', 'Optional'], ['req', 'Required']].map(([v, t]) => '<option value="' + v + '"' + (s.pmf === v ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label>';
  }
  box.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; s[b.dataset.k] = !s[b.dataset.k]; paint(); box.querySelector('[data-k="' + b.dataset.k + '"]').focus(); });
  box.addEventListener('change', e => { if (e.target.tagName === 'SELECT') s.pmf = e.target.value; });
  root.addEventListener('click', e => {
    if (!e.target.closest('[data-g="ok"]')) return;
    const good = R[i].ok(s); if (good) score++;
    fb(el, good, (good ? '<b>Accepté par le contrôleur.</b> ' : '<b>Configuration incorrecte.</b> ') + R[i].w);
    if (i < R.length - 1) { i++; reset(); paint(); } else { root.querySelector('[data-g="ok"]').disabled = true; if (score >= 3) solve(score / R.length); }
  });
  reset(); paint();
};

// ------------------------------------------------------------------ 5. étude de site prédictive : placer trois AP pour couvrir les zones utiles
G.GAMES.wfSurvey = (el, o = {}, solve = () => {}) => {
  const Wm = 48, Hm = 22, cell = 2, P = 14, n = 3.2, need = o.aps || 3;
  const zones = o.zones || [[0, 0, 18, 12, 'Open space'], [18, 0, 14, 12, 'Salle du conseil'], [32, 0, 16, 22, 'Accueil et attente'], [0, 12, 18, 10, 'Bureaux']];
  const aps = [];
  let won = false;
  const sc = 11, X = x => 10 + x * sc, Y = y => 10 + y * sc;
  const root = shell(el, '<p class="wf-gintro">Plan du nouvel étage de la billetterie (48 × 22 m, cloisons plâtre, n = 3,2). AP en 5 GHz à 14 dBm. Place <b>' + need + ' AP</b> (clic sur le plan, clic sur un AP pour le retirer) pour couvrir au moins <b>90 % de la surface à -67 dBm</b>.</p><svg class="wf-gsvg wf-gplan" viewBox="0 0 ' + (20 + Wm * sc) + ' ' + (20 + Hm * sc) + '" role="application" aria-label="Plan de l\'étage, clique pour placer un AP"></svg><p class="wf-gcount"></p><div class="wf-gact"><button type="button" class="btn sm" data-g="reset">Effacer</button></div>');
  const svg = root.querySelector('svg'), cnt = root.querySelector('.wf-gcount');
  const rssi = (x, y) => aps.reduce((m, a) => Math.max(m, P - (PL1[5] + 10 * n * Math.log10(Math.max(1, Math.hypot(a[0] - x, a[1] - y))))), -120);
  function paint() {
    let s = '', ok = 0, tot = 0;
    for (let x = 0; x < Wm; x += cell) for (let y = 0; y < Hm; y += cell) {
      const r = rssi(x + 1, y + 1); tot++; if (r >= -67) ok++;
      const c = !aps.length ? 'none' : r >= -60 ? 'a' : r >= -67 ? 'b' : r >= -75 ? 'c' : 'd';
      s += '<rect x="' + X(x) + '" y="' + Y(y) + '" width="' + cell * sc + '" height="' + cell * sc + '" class="wf-hm ' + c + '"/>';
    }
    zones.forEach(([x, y, w, h, t]) => { s += '<rect x="' + X(x) + '" y="' + Y(y) + '" width="' + w * sc + '" height="' + h * sc + '" class="wf-gz"/><text x="' + (X(x) + 6) + '" y="' + (Y(y) + 16) + '" class="wf-gzl">' + esc(t) + '</text>'; });
    aps.forEach(([x, y], k) => { s += '<g class="wf-gap" data-k="' + k + '"><rect x="' + (X(x) - 9) + '" y="' + (Y(y) - 9) + '" width="18" height="18" rx="5"/><text x="' + X(x) + '" y="' + (Y(y) + 4) + '">' + (k + 1) + '</text></g>'; });
    svg.innerHTML = s;
    const pc = Math.round(100 * ok / tot);
    cnt.innerHTML = aps.length + ' / ' + need + ' AP · couverture à -67 dBm : <b>' + pc + ' %</b>';
    if (!won && aps.length === need && pc >= 90) { won = true; fb(el, true, '<b>Couverture validée.</b> Une étude prédictive ne suffit pourtant pas : le chantier se termine par une mesure sur site (passive puis active, avec les vrais terminaux) pour vérifier atténuations, réflexions et interférences voisines.'); solve(); }
    else if (!won && aps.length === need) fb(el, false, 'Couverture insuffisante (' + pc + ' %) : écarte les AP des murs extérieurs, place-les au centre des zones à desservir.');
  }
  svg.addEventListener('click', e => {
    if (won) return;
    const g = e.target.closest('.wf-gap'); if (g) { aps.splice(+g.dataset.k, 1); return paint(); }
    if (aps.length >= need) return fb(el, false, 'Déjà ' + need + ' AP : retire-en un pour le déplacer.');
    const pt = svg.createSVGPoint ? svg.createSVGPoint() : null; if (!pt) return;
    pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM(); if (!m) return; const p = pt.matrixTransform(m.inverse());
    const x = Math.max(0, Math.min(Wm, (p.x - 10) / sc)), y = Math.max(0, Math.min(Hm, (p.y - 10) / sc));
    aps.push([Math.round(x * 2) / 2, Math.round(y * 2) / 2]); paint();
  });
  root.addEventListener('click', e => { if (e.target.closest('[data-g="reset"]')) { aps.length = 0; won = false; paint(); } });
  root.addEventListener('keydown', e => { if (e.target === svg && (e.key === 'Enter' || e.key === ' ') && aps.length < need && !won) { e.preventDefault(); const pre = [[7, 11], [22, 11], [38, 11], [24, 4]]; aps.push(pre[aps.length]); paint(); } });
  svg.setAttribute('tabindex', '0');
  paint(); fb(el, false, 'Au clavier : Entrée place un AP à une position proposée.');
};
})(typeof window !== 'undefined' ? window : globalThis);
