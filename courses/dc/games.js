/* Uptime · Datacenter physique — mini-jeux propres au métier :
   calculs de charge (W, VA, A), autonomie d'onduleur, équilibrage des phases d'un PDU, montage d'une baie,
   chasse au point chaud. Chaque jeu appelle solve() quand l'objectif pédagogique est atteint. */
(function (G) {
'use strict';
const K = G.GAMEKIT || {};
const esc = K.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c])));
const rounds = K.rounds;
const shuffle = K.shuffle || (a => a.slice());
const fr = (v, d) => Number(v).toLocaleString('fr-FR', { minimumFractionDigits: d || 0, maximumFractionDigits: d == null ? 1 : d });
const fb = (el, ok, html) => { const f = el.querySelector('.dcx-gfb'); if (f) { f.className = 'dcx-gfb ' + (ok ? 'ok' : 'no'); f.innerHTML = html; } };

function choose(b, a, w, done) {
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1;
    const j = +t.dataset.j;
    b.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (+x.dataset.j === a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); });
    done(j === a, w);
  });
}
const opt = (j, html) => '<button type="button" class="opt" data-j="' + j + '">' + html + '</button>';

/* ------------------------------------------------------------------ 1. Calculs de charge */
const LOAD = [
  { q: 'pve01 consomme <b>610 W</b> avec un facteur de puissance de <b>0,95</b>. Quelle intensité tire-t-il sur une prise 230 V ?', ans: 2.79, unit: 'A', tol: 0.04, w: 'S = 610 / 0,95 = 642 VA ; I = 642 / 230 ≈ <b>2,8 A</b>.' },
  { q: 'Puissance disponible d\'une arrivée <b>triphasée 400 V, 16 A</b>, utilisation maximale <b>80 %</b> ?', ans: 8868, unit: 'W', tol: 0.02, w: '400 × 16 × √3 × 0,8 ≈ <b>8 868 W</b> (soit 2 956 W par phase).' },
  { q: 'Puissance disponible d\'une arrivée <b>monophasée 230 V, 16 A</b> à <b>80 %</b> ?', ans: 2944, unit: 'W', tol: 0.02, w: '230 × 16 × 0,8 = <b>2 944 W</b>. C\'est la limite d\'une baie de la cage C12 en 2N.' },
  { q: 'Une phase porte <b>11,5 A</b> sur un disjoncteur de 16 A. Quel pourcentage du calibre ?', ans: 71.9, unit: '%', tol: 0.03, w: '11,5 / 16 ≈ <b>72 %</b> : sous les 80 %, mais si cette voie doit reprendre l\'autre, elle doublera.' },
  { q: 'Un ancien onduleur affiche <b>40 kVA</b> avec un facteur de puissance de sortie de <b>0,8</b>. Combien de kW peut-il délivrer ?', ans: 32, unit: 'kW', tol: 0.02, w: '40 × 0,8 = <b>32 kW</b>. Les modèles récents à facteur unitaire délivrent 40 kW pour 40 kVA.' },
];
G.GAMES.dcLoad = (el, o, solve) => rounds(el, (o && o.rounds) || LOAD, (b, r, done) => {
  b.innerHTML = '<div class="rcard dcx-gcard"><p>' + r.q + '</p><div class="dcx-gnum"><input type="text" inputmode="decimal" aria-label="Ta réponse" placeholder="ta réponse"><span>' + esc(r.unit) + '</span><button type="button" class="btn">Valider</button></div></div>';
  const inp = b.querySelector('input'), bt = b.querySelector('button');
  const go = () => {
    const v = parseFloat(String(inp.value).replace(/\s/g, '').replace(',', '.'));
    if (!Number.isFinite(v)) { inp.focus(); return; }
    inp.disabled = bt.disabled = true;
    const ok = Math.abs(v - r.ans) <= Math.abs(r.ans) * r.tol + 0.05;
    done(ok, (ok ? '' : 'Ta réponse : ' + fr(v, 2) + ' ' + esc(r.unit) + '. ') + r.w);
  };
  bt.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
}, solve, 'Calcule de tête ou sur papier : arrondir à 2 ou 3 % près suffit.');

/* ------------------------------------------------------------------ 2. Assez de minutes ? */
const runtime = (cap, load, health) => Math.round(Math.min(240, 10 * Math.pow(cap / Math.max(load, cap * 0.05), 1.15) * health));
const RUNT = [
  { t: 'Galaxy VS 40 kW, batteries neuves', cap: 40, load: 20, health: 1, need: 'Couvrir le démarrage du groupe (15 s) plus un second essai de démarrage, et laisser 5 min pour agir.', a: 0, w: 'À 50 % de charge, environ 22 min : très au-delà des quelques dizaines de secondes nécessaires au groupe.' },
  { t: 'Galaxy VS 40 kW, batteries de 2021 (capacité ≈ 45 %)', cap: 40, load: 35, health: 0.45, need: 'Tenir 10 min sans groupe pour arrêter proprement tous les serveurs.', a: 1, w: 'À 88 % de charge et 45 % de capacité, il reste environ 5 min : l\'arrêt ordonné n\'aura pas le temps de finir. Remplacement des batteries ou délestage.' },
  { t: 'Smart-UPS SRT 3000 du stade', cap: 2.7, load: 1.03, health: 1, need: 'Tenir 15 min : le stade n\'a pas de groupe, on veut couvrir les micro-coupures et une coupure courte.', a: 0, w: 'À 38 % de charge, l\'autonomie dépasse largement 15 min (apcaccess annonce TIMELEFT 21 min en réel) : l\'objectif est couvert.' },
  { t: 'Galaxy VS 40 kW, voie A seule après perte de la voie B', cap: 40, load: 39, health: 0.9, need: 'Rester sous 80 % de charge pour garder une marge, et tenir 8 min.', a: 1, w: 'Autonomie suffisante, mais 39 kW sur 40 kW (98 %) : l\'onduleur est au bord de la surcharge et du passage en by-pass. Le 2N n\'en était pas un.' },
];
G.GAMES.dcRunt = (el, o, solve) => rounds(el, (o && o.rounds) || RUNT, (b, r, done) => {
  const m = runtime(r.cap, r.load, r.health); const pct = Math.round(100 * r.load / r.cap);
  b.innerHTML = '<div class="rcard dcx-gcard"><p><b>' + esc(r.t) + '</b></p><div class="dcx-gups"><div><span>Charge</span><b>' + fr(r.load, 1) + ' kW · ' + pct + ' %</b><i style="width:' + Math.min(100, pct) + '%" class="' + (pct > 80 ? 'ko' : '') + '"></i></div><div><span>Santé batterie</span><b>' + Math.round(r.health * 100) + ' %</b><i style="width:' + Math.round(r.health * 100) + '%" class="' + (r.health < 0.6 ? 'ko' : '') + '"></i></div><div><span>Autonomie estimée</span><b>' + m + ' min</b></div></div><p class="dcx-gneed">Besoin : ' + esc(r.need) + '</p><div class="opts">' + opt(0, 'Oui, le besoin est couvert') + opt(1, 'Non, il faut agir') + '</div></div>';
  choose(b, r.a, r.w, done);
}, solve, 'L\'autonomie dépend de la charge et de la santé des batteries ; la charge, elle, doit aussi rester raisonnable.');

/* ------------------------------------------------------------------ 3. Équilibrer un PDU (interactif) */
const PH_DEVS = [['esx01', 750], ['esx02', 750], ['esx03', 750], ['backup01 (via ATS)', 270], ['srv-lab01', 520], ['sw-tor01', 350]];
G.GAMES.dcPhase = (el, o, solve) => {
  const devs = (o && o.devs) || PH_DEVS; const per = 2956;
  const st = devs.map(() => 'L1'); let solved = false;
  el.innerHTML = '<div class="game dcx-game"><p class="dcx-gi">Arrivée R03-A, triphasée 400 V 16 A : <b>2 956 W disponibles par phase</b> (règle des 80 % comprise). Les puissances indiquées sont <b>allouées</b> (chaque serveur doit pouvoir tenir sur cette seule voie). Objectif : aucune phase au-delà de 100 %, et un écart entre la plus chargée et la moins chargée inférieur à 20 % de la capacité d\'une phase.</p><div class="dcx-gph"><div class="dcx-gphl"></div><div class="dcx-gphb"></div></div><div class="dcx-gfb" aria-live="polite"></div></div>';
  const list = el.querySelector('.dcx-gphl'), bars = el.querySelector('.dcx-gphb');
  const draw = () => {
    list.innerHTML = devs.map(([n, w], i) => '<div class="dcx-gphr"><span><b>' + esc(n) + '</b> · ' + w + ' W</span><div role="radiogroup" aria-label="Phase de ' + esc(n) + '">' + ['L1', 'L2', 'L3'].map(l => '<button type="button" role="radio" aria-checked="' + (st[i] === l) + '" class="' + (st[i] === l ? 'on' : '') + '" data-i="' + i + '" data-l="' + l + '">' + l + '</button>').join('') + '</div></div>').join('');
    const sums = ['L1', 'L2', 'L3'].map(l => devs.reduce((s, [, w], i) => s + (st[i] === l ? w : 0), 0));
    bars.innerHTML = sums.map((s, k) => { const p = Math.round(100 * s / per); return '<div class="dcx-gbar"><span>L' + (k + 1) + '</span><div><i style="width:' + Math.min(100, p) + '%" class="' + (p > 100 ? 'ko' : p > 80 ? 'warn' : '') + '"></i></div><b>' + p + ' %</b></div>'; }).join('');
    const pct = sums.map(s => 100 * s / per); const imb = Math.max(...pct) - Math.min(...pct);
    if (pct.some(p => p > 100)) fb(el, false, 'Une phase dépasse 100 % : le disjoncteur serait au-delà de 80 % de son calibre si la voie B tombait.');
    else if (imb > 20) fb(el, false, 'Plus de surcharge, mais un écart de ' + Math.round(imb) + ' % entre phases : le neutre et l\'onduleur portent ce déséquilibre.');
    else { fb(el, true, '<b>Équilibré.</b> Écart de ' + Math.round(imb) + ' %, aucune phase au-delà de 100 %. Dans la DCIM, cela revient à brancher sur les prises 1–8, 9–16 et 17–24.'); if (!solved) { solved = true; solve(); } }
  };
  list.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; st[+b.dataset.i] = b.dataset.l; draw(); const n = list.querySelector('[data-i="' + b.dataset.i + '"][data-l="' + b.dataset.l + '"]'); if (n) n.focus(); });
  draw();
};

/* ------------------------------------------------------------------ 4. Monter une baie (interactif) */
const RACK_ITEMS = [
  { n: 'stor02', u: 2, kg: 36, t: 'Serveur de stockage 12 disques (R760xd2)', rule: 'heavy' },
  { n: 'pve05', u: 2, kg: 29, t: 'Hyperviseur dense (R760, 610 W)', rule: 'dense' },
  { n: 'tor-r06', u: 1, kg: 8, t: 'Commutateur de haut de baie', rule: 'top' },
  { n: 'pp-r06-02', u: 1, kg: 2, t: 'Panneau de brassage Cat 6A', rule: 'pp' },
  { n: 'ats-r06', u: 1, kg: 4, t: 'Rack ATS pour l\'équipement à alimentation unique', rule: 'any' },
];
G.GAMES.dcRack = (el, o, solve) => {
  const items = (o && o.items) || RACK_ITEMS; const H = 42; const pos = items.map(() => ''); let solved = false;
  el.innerHTML = '<div class="game dcx-game"><p class="dcx-gi">Baie R06 (42U, U42 occupé par <code>pp-r06-01</code>). Règles d\'Aurora : le stockage lourd sous U12 ; l\'hyperviseur dense pas au-dessus de U30 ; le commutateur de haut de baie entre U38 et U41 ; le panneau de brassage juste à côté du commutateur (adjacent) ; aucun chevauchement. La position est l\'U le plus bas.</p><div class="dcx-grk"><div class="dcx-grkf"></div><svg class="dcx-grks" viewBox="0 0 180 ' + (H * 9 + 10) + '" role="img" aria-label="Élévation de R06"></svg></div><button type="button" class="btn dcx-gchk">Vérifier le montage</button><div class="dcx-gfb" aria-live="polite"></div></div>';
  const form = el.querySelector('.dcx-grkf'), svg = el.querySelector('.dcx-grks');
  form.innerHTML = items.map((it, i) => '<label class="dcx-grkr"><span><b>' + esc(it.n) + '</b> ' + it.u + 'U · ' + it.kg + ' kg<br><small>' + esc(it.t) + '</small></span><select data-i="' + i + '" aria-label="Position de ' + esc(it.n) + '"><option value="">U…</option>' + Array.from({ length: H - it.u }, (_, k) => k + 1).map(u => '<option value="' + u + '">U' + u + (it.u > 1 ? '–' + (u + it.u - 1) : '') + '</option>').join('') + '</select></label>').join('');
  const draw = () => {
    let s = '<rect x="20" y="2" width="140" height="' + (H * 9 + 4) + '" rx="3" class="dcx-grkb"/>';
    for (let u = 1; u <= H; u += 5) s += '<text x="14" y="' + (4 + (H - u) * 9 + 8) + '" class="dcx-grku">' + u + '</text>';
    s += '<rect x="22" y="' + (4 + (H - 42) * 9) + '" width="136" height="8" class="dcx-grkd pp"/>';
    items.forEach((it, i) => { const p = +pos[i]; if (!p) return; const y = 4 + (H - (p + it.u - 1)) * 9; s += '<g class="dcx-grkd ' + it.rule + '"><rect x="22" y="' + y + '" width="136" height="' + (it.u * 9 - 1) + '"/><text x="90" y="' + (y + it.u * 4.5 + 3) + '">' + esc(it.n) + '</text></g>'; });
    svg.innerHTML = s;
  };
  form.addEventListener('change', e => { const s = e.target.closest('select'); if (!s) return; pos[+s.dataset.i] = s.value; draw(); });
  el.querySelector('.dcx-gchk').addEventListener('click', () => {
    const errs = []; const occ = { 42: 'pp-r06-01' };
    items.forEach((it, i) => { const p = +pos[i]; if (!p) { errs.push(it.n + ' n\'est pas placé.'); return; } for (let u = p; u < p + it.u; u++) { if (occ[u]) errs.push(it.n + ' chevauche ' + occ[u] + ' en U' + u + '.'); occ[u] = it.n; } });
    const P = n => +pos[items.findIndex(x => x.rule === n)];
    if (P('heavy') && P('heavy') + 1 > 12) errs.push('Le stockage lourd doit rester sous U12 : centre de gravité bas et manipulation sûre.');
    if (P('dense') && P('dense') + 1 > 30) errs.push('L\'hyperviseur dense est trop haut : l\'air d\'entrée y est plus chaud.');
    if (P('top') && (P('top') < 38 || P('top') > 41)) errs.push('Le commutateur de haut de baie se monte entre U38 et U41.');
    if (P('pp') && P('top') && Math.abs(P('pp') - P('top')) !== 1) errs.push('Le panneau de brassage doit être juste au-dessus ou au-dessous du commutateur : jarretières courtes.');
    if (errs.length) { fb(el, false, '<ul>' + [...new Set(errs)].map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>'); return; }
    fb(el, true, '<b>Montage conforme.</b> Pense ensuite aux obturateurs sur chaque U resté vide, et à reporter les positions dans la DCIM.');
    if (!solved) { solved = true; solve(); }
  });
  draw();
};

/* ------------------------------------------------------------------ 5. Chasser le point chaud (interactif) */
const AISLE_ACTS = [
  { id: 'blank', t: 'Poser des obturateurs sur les 19 U vides de R05', d: { r05: -3.6 }, good: true },
  { id: 'door', t: 'Refermer la porte de l\'allée froide laissée ouverte par le livreur', d: { all: -1.5 }, good: true },
  { id: 'esx', t: 'Arrêter proprement esx01 à esx03 (1,4 kW, vides depuis la migration)', d: { all: -1.6 }, good: true },
  { id: 'cold', t: 'Baisser la consigne de soufflage de CLIM-1 à 16 °C', d: { all: 0 }, good: false, why: 'Une machine déjà à pleine puissance ne fournit pas plus de froid parce qu\'on baisse sa consigne.' },
  { id: 'open', t: 'Ouvrir la porte de la salle sur le couloir', d: { all: 0.8 }, good: false, why: 'L\'air du couloir n\'est ni filtré ni dimensionné ; le mélange casse le confinement et réchauffe l\'allée froide.' },
  { id: 'fan', t: 'Poser un ventilateur sur pied face à R05', d: { r05: 0.4 }, good: false, why: 'Il brasse l\'air chaud de l\'allée chaude vers l\'avant : on aggrave la recirculation.' },
];
G.GAMES.dcAisle = (el, o, solve) => {
  const acts = (o && o.acts) || AISLE_ACTS; const on = new Set(); let solved = false;
  const base = { R01: 25.2, R02: 25.4, R03: 27.6, R04: 25.3, R05: 31.2 };
  el.innerHTML = '<div class="game dcx-game"><p class="dcx-gi">Juin, 37 °C dehors, CLIM-2 en défaut. Les entrées d\'air de la salle S1 sont ci-dessous. Choisis les actions qui ramènent <b>toutes les baies sous 27 °C</b> sans rien faire de contre-productif.</p><div class="dcx-gais"><div class="dcx-gaisa"></div><div class="dcx-gaisr"></div></div><div class="dcx-gfb" aria-live="polite"></div></div>';
  const A = el.querySelector('.dcx-gaisa'), R = el.querySelector('.dcx-gaisr');
  const draw = () => {
    A.innerHTML = acts.map(a => '<label class="dcx-gact"><input type="checkbox" data-id="' + a.id + '"' + (on.has(a.id) ? ' checked' : '') + '><span>' + esc(a.t) + '</span></label>').join('');
    const t = {}; for (const [k, v] of Object.entries(base)) { let x = v; for (const a of acts) if (on.has(a.id)) { x += a.d.all || 0; if (k === 'R05') x += a.d.r05 || 0; } t[k] = Math.round(x * 10) / 10; }
    R.innerHTML = Object.entries(t).map(([k, v]) => '<div class="dcx-grack ' + (v > 27 ? 'hot' : 'ok') + '"><b>' + k + '</b><span>' + fr(v, 1) + ' °C</span></div>').join('');
    const bad = acts.filter(a => on.has(a.id) && !a.good);
    if (bad.length) fb(el, false, bad.map(a => '<b>' + esc(a.t) + '</b> : ' + esc(a.why)).join('<br>'));
    else if (Object.values(t).some(v => v > 27)) fb(el, false, 'Encore ' + Object.values(t).filter(v => v > 27).length + ' baie(s) au-dessus de 27 °C.');
    else { fb(el, true, '<b>Salle revenue dans la plage recommandée.</b> Les obturateurs règlent la cause locale, la porte et le délestage règlent le bilan global.'); if (!solved) { solved = true; solve(); } }
  };
  A.addEventListener('change', e => { const c = e.target.closest('[data-id]'); if (!c) return; if (c.checked) on.add(c.dataset.id); else on.delete(c.dataset.id); draw(); const n = A.querySelector('[data-id="' + c.dataset.id + '"]'); if (n) n.focus(); });
  draw();
};

/* ------------------------------------------------------------------ 6. Volts, ampères, watts (curseur) */
const VOLT = [
  { q: 'La bouilloire de la salle de pause affiche <b>2 300 W</b>. Règle l\'intensité qu\'elle tire sur sa prise 230 V.', lo: 9.7, hi: 10.3, w: 'P = U × I, donc I = 2 300 / 230 = <b>10 A</b>. Plus l\'appareil est puissant, plus il tire d\'ampères à tension égale.' },
  { q: '<code>pve01</code> consomme environ <b>610 W</b> (on laisse de côté une petite correction vue juste après). Règle son intensité sur 230 V.', lo: 2.5, hi: 2.8, w: 'I = 610 / 230 ≈ <b>2,7 A</b>. Un serveur tire bien moins qu\'une bouilloire, mais il tire <em>en permanence</em>.' },
  { q: 'La prise est protégée par un <b>disjoncteur de 16 A</b> : au-delà, il coupe pour que les câbles ne chauffent pas. Pousse le curseur jusqu\'au calibre : quelle puissance passe au maximum ?', lo: 15.8, hi: 16.2, w: '230 × 16 = <b>3 680 W</b>. C\'est le plafond de la prise ; quelques écrans plus loin, tu verras pourquoi on ne l\'approche jamais en continu.' },
];
G.GAMES.dcVolt = (el, o, solve) => rounds(el, (o && o.rounds) || VOLT, (b, r, done) => {
  b.innerHTML = '<div class="rcard dcx-gcard"><p>' + r.q + '</p><label class="dcx-gvl"><span>Intensité</span><input type="range" min="0" max="20" step="0.1" value="1" aria-label="Intensité en ampères"><b class="dcx-gvi">1,0 A</b></label><div class="dcx-gvp"><span>Tension <b>230 V</b></span><span>Puissance P = U × I = <b class="dcx-gvw">230 W</b></span></div><div class="dcx-gbar dcx-gvb"><span>16 A</span><div><i style="width:6%"></i></div><b>6 %</b></div><button type="button" class="btn">Valider</button></div>';
  const inp = b.querySelector('input'), bt = b.querySelector('button.btn');
  const draw = () => {
    const i = +inp.value; const p = Math.round(230 * i); const pct = Math.round(100 * i / 16);
    b.querySelector('.dcx-gvi').textContent = fr(i, 1) + ' A';
    b.querySelector('.dcx-gvw').textContent = fr(p, 0) + ' W';
    const bar = b.querySelector('.dcx-gvb i'); bar.style.width = Math.min(100, pct) + '%'; bar.className = i > 16 ? 'ko' : i > 12.8 ? 'warn' : '';
    b.querySelector('.dcx-gvb b').textContent = i > 16 ? 'coupé' : pct + ' %';
  };
  inp.addEventListener('input', draw);
  bt.addEventListener('click', () => {
    const i = +inp.value; inp.disabled = bt.disabled = true;
    const ok = i >= r.lo - 1e-9 && i <= r.hi + 1e-9;
    done(ok, (ok ? '' : 'Ton curseur : ' + fr(i, 1) + ' A, soit ' + fr(Math.round(230 * i), 0) + ' W. ') + r.w);
  });
  draw();
}, solve, 'Fais glisser le curseur : la puissance se calcule en direct (P = U × I), et la jauge montre la part du disjoncteur de 16 A utilisée.');
})(typeof window !== 'undefined' ? window : globalThis);
