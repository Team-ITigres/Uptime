/* Uptime · Stockage — mini-jeux propres au cours (G.GAMES.sto*).
   stoTerm    : atelier terminal guidé sur un monde isolé (même interpréteur que les missions).
   stoRaid    : dimensionner une grappe (niveau, nombre de disques) sous contraintes de capacité, de pannes et d'IOPS.
   stoIops    : calculs de responsable : IOPS back-end, pénalité d'écriture, loi de Little, temps de reconstruction.
   stoRestore : choisir le bon point de restauration (instantané, réplica, sauvegarde hors ligne) selon l'incident.
   stoTco     : comparer des offres sur le coût complet par Tio utile et par an, contraintes comprises. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, esc = K.esc, fb = K.fb;
const reduce = () => { try { return K.reduce(); } catch (e) { return false; } };
const fmt = (n, d = 1) => Number(n).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
function frame(el, title, tag, body) {
  el.innerHTML = `<section class="sto-game"><header><b>${esc(title)}</b><span>${esc(tag)}</span></header>${body}<p class="sto-fb" aria-live="polite"></p></section>`;
  const root = el.firstElementChild;
  return { root, q: s => root.querySelector(s), fb: (h, ok) => { const f = root.querySelector('.sto-fb'); f.innerHTML = h; f.dataset.ok = ok ? '1' : '0'; } };
}

// ---------------------------------------------------------------------------------- 1. atelier terminal
// opts : { host, n, goal, tip, example, check(L, api) }
W.stoTerm = (el, o = {}, solve = () => {}) => {
  const E = G.STO && G.STO.engine, host = o.host || 'stor01';
  const ui = frame(el, o.goal || 'Atelier', host, `<pre class="sto-log" role="log" tabindex="0" aria-label="Sortie du terminal"></pre><form class="sto-in"><label><span class="sto-ps"></span><input aria-label="Commande" autocomplete="off" spellcheck="false" autocapitalize="off"></label></form><div class="sto-acts"><button type="button" data-a="tip">Un indice</button><button type="button" data-a="ex">Voir un exemple</button><button type="button" data-a="reset">Recommencer</button></div><pre class="sto-ex" hidden></pre>`);
  const log = ui.q('.sto-log'), input = ui.q('input'), ps = ui.q('.sto-ps');
  let L, S, hist = [], cur = 0, won = false;
  const add = (t, cls) => { const s = document.createElement('span'); s.textContent = t + '\n'; if (cls) s.className = 'sto-' + cls; log.appendChild(s); log.scrollTop = log.scrollHeight; };
  const reset = () => {
    L = E.createLab({ n: o.n || 0, routers: { [host]: {} } }); S = E.session(L, host); hist = []; cur = 0;
    log.textContent = ''; add(`${host} — environnement isolé de l'atelier (tes missions ne sont pas touchées)`, 'sys');
    ps.textContent = E.prompt(S); ui.fb('Tape la commande puis Entrée. Tab complète, ↑ ↓ parcourent tes essais.', true);
  };
  reset();
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    if (b.dataset.a === 'reset') { won = false; reset(); }
    if (b.dataset.a === 'tip') ui.fb(o.tip || 'Relis la consigne : une seule commande suffit souvent.', true);
    if (b.dataset.a === 'ex') { const x = ui.q('.sto-ex'); x.hidden = !x.hidden; x.textContent = o.example || ''; }
    input.focus();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); const c = E.complete(S, input.value); if (c) input.value = c; }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); cur = Math.max(0, Math.min(hist.length, cur + (e.key === 'ArrowUp' ? -1 : 1))); input.value = hist[cur] || ''; }
    else if (e.key === 'Escape') input.value = '';
  });
  ui.q('form').addEventListener('submit', e => {
    e.preventDefault();
    const line = input.value; input.value = '';
    if (line.trim()) { hist.push(line); cur = hist.length; }
    add(ps.textContent + line, 'cmd');
    const r = E.exec(S, line) || {};
    if (r.clear) log.textContent = '';
    else if (r.out) String(r.out).split('\n').forEach(l => add(l, E.classify(l) || ''));
    ps.textContent = r.ask || E.prompt(S);
    if (!won && typeof o.check === 'function') {
      let ok = false; try { ok = !!o.check(L, E.api); } catch (er) { ok = false; }
      if (ok) { won = true; ui.fb('<b>Objectif atteint.</b> ' + (o.win || 'Tu peux continuer.'), true); solve(); }
    }
  });
};

// ---------------------------------------------------------------------------------- 2. dimensionner une grappe
const LEVELS = {
  'RAID 1': { min: 2, max: 2, data: n => 1, tol: n => n - 1, pen: 2 },
  'RAID 5': { min: 3, max: 16, data: n => n - 1, tol: () => 1, pen: 4 },
  'RAID 6': { min: 4, max: 24, data: n => n - 2, tol: () => 2, pen: 6 },
  'RAID 10': { min: 4, max: 24, step: 2, data: n => n / 2, tol: () => 1, pen: 2, note: '1 garantie (jusqu\'à n/2 si les pannes tombent dans des miroirs différents)' },
  'RAIDZ2': { min: 4, max: 12, data: n => n - 2, tol: () => 2, pen: 6, z: true },
};
const RAID_ROUNDS = [
  { p: 'Archives vidéo de la Communication : <b>≥ 40 To utiles</b>, survivre à <b>deux pannes</b>, peu d\'écritures aléatoires. Disques de <b>12 To</b> à 7 200 tr/min (≈ 180 IOPS). Le moins de disques possible.', disk: 12, need: { cap: 40, tol: 2, wiops: 0 }, best: ['RAID 6', 6], why: 'RAID 6 (ou RAIDZ2) sur 6 disques : 4 × 12 = 48 To, deux pannes tolérées. RAID 5 tiendrait la capacité avec 5 disques mais ne survit qu\'à une panne : sur des disques de 12 To, une reconstruction dure plus d\'une journée et une erreur de lecture pendant ce temps suffit à perdre la grappe.' },
  { p: 'Base PostgreSQL d\'un ERP sur disques durs (le budget flash est refusé) : <b>≥ 4 To utiles</b>, <b>900 IOPS d\'écriture aléatoire</b> soutenues, une panne tolérée au minimum. Disques de <b>2,4 To</b> SAS 10 000 tr/min (≈ 280 IOPS). Le moins de disques possible.', disk: 2.4, iops: 280, need: { cap: 4, tol: 1, wiops: 900 }, best: ['RAID 10', 8], why: 'RAID 10 sur 8 disques : 8 × 280 / 2 = 1 120 IOPS d\'écriture et 9,6 To. Le RAID 6 aurait la capacité dès 4 disques, mais il lui faudrait 900 × 6 / 280 ≈ 20 disques pour tenir les écritures : la pénalité d\'écriture décide, pas la capacité.' },
  { p: 'Partages bureautiques du stade : <b>≥ 14 To utiles</b>, deux pannes tolérées, disques de <b>8 To</b>, baie de <b>4 emplacements seulement</b>.', disk: 8, need: { cap: 14, tol: 2, wiops: 0, maxN: 4 }, best: ['RAID 6', 4], why: 'Avec 4 baies, RAID 6 donne 2 × 8 = 16 To et survit à deux pannes. RAID 10 donnerait aussi 16 To mais une seule panne garantie : si les deux disques perdus forment un miroir, tout est perdu.' },
];
W.stoRaid = (el, o = {}, solve = () => {}) => {
  const R = o.rounds || RAID_ROUNDS; let i = 0, score = 0, lvl = 'RAID 5', n = 4;
  const ui = frame(el, 'Dimensionner une grappe', 'RAID', `<div class="sto-round"></div><div class="sto-raid"><div class="sto-lvls" role="group" aria-label="Niveau de RAID">${Object.keys(LEVELS).map(k => `<button type="button" data-l="${k}">${k}</button>`).join('')}</div><div class="sto-step"><button type="button" data-d="-1" aria-label="Un disque de moins">−</button><output class="sto-n" aria-live="polite"></output><button type="button" data-d="1" aria-label="Un disque de plus">+</button></div><div class="sto-bays" aria-hidden="true"></div><dl class="sto-kpi"></dl><button type="button" class="sto-primary" data-a="ok">Valider ce choix</button><button type="button" data-a="next" hidden>Cas suivant</button></div>`);
  const r = () => R[i];
  const calc = () => {
    const L = LEVELS[lvl], x = r(), iops = x.iops || 180;
    const cap = L.data(n) * x.disk * (L.z ? 0.94 : 1), tol = L.tol(n), w = n * iops / L.pen, rd = n * iops;
    const rebuild = x.disk * 1e12 / (160e6) / 3600;
    return { cap, tol, w, rd, rebuild, pen: L.pen };
  };
  const draw = () => {
    const L = LEVELS[lvl], c = calc(), x = r();
    ui.q('.sto-round').innerHTML = `<p class="sto-case"><b>Cas ${i + 1} / ${R.length}.</b> ${x.p}</p>`;
    ui.root.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === lvl)));
    ui.q('.sto-n').textContent = `${n} disques`;
    ui.q('.sto-bays').innerHTML = Array.from({ length: n }, (_, k) => `<span class="sto-bay ${k >= n - (n - L.data(n)) ? 'par' : ''}"></span>`).join('');
    ui.q('.sto-kpi').innerHTML = `<div><dt>Capacité utile</dt><dd>${fmt(c.cap)} To</dd></div><div><dt>Pannes tolérées</dt><dd>${c.tol}${L.note ? '*' : ''}</dd></div><div><dt>Pénalité d'écriture</dt><dd>× ${c.pen}</dd></div><div><dt>IOPS écriture aléatoire</dt><dd>≈ ${fmt(c.w, 0)}</dd></div><div><dt>IOPS lecture aléatoire</dt><dd>≈ ${fmt(c.rd, 0)}</dd></div><div><dt>Reconstruction (à vide)</dt><dd>≥ ${fmt(c.rebuild, 0)} h</dd></div>` + (L.note ? `<p class="sto-note">* ${L.note}</p>` : '');
  };
  const clampN = () => { const L = LEVELS[lvl]; n = Math.max(L.min, Math.min(L.max, n)); if (L.step && n % 2) n++; if (r().need.maxN) n = Math.min(n, r().need.maxN); };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.l) { lvl = b.dataset.l; clampN(); draw(); }
    if (b.dataset.d) { n += +b.dataset.d * (LEVELS[lvl].step || 1); clampN(); draw(); }
    if (b.dataset.a === 'ok') {
      const c = calc(), x = r(), nd = x.need;
      const fits = c.cap >= nd.cap && c.tol >= nd.tol && c.w >= nd.wiops && (!nd.maxN || n <= nd.maxN);
      const best = lvl === x.best[0] && n === x.best[1] || (x.best[0] === 'RAID 6' && lvl === 'RAIDZ2' && n === x.best[1]);
      if (fits && best) { score++; ui.fb('<b>Juste.</b> ' + x.why, true); }
      else if (fits) ui.fb('<b>Ça tient, mais ce n\'est pas le meilleur choix.</b> ' + x.why, false);
      else ui.fb('<b>Les contraintes ne sont pas tenues</b> (' + [c.cap < nd.cap && 'capacité', c.tol < nd.tol && 'tolérance aux pannes', c.w < nd.wiops && 'IOPS d\'écriture'].filter(Boolean).join(', ') + '). ' + x.why, false);
      b.hidden = true; const nx = ui.q('[data-a=next]');
      if (i < R.length - 1) { nx.hidden = false; nx.focus(); } else { ui.fb(ui.q('.sto-fb').innerHTML + `<br><b>Score : ${score} / ${R.length}.</b>`, score === R.length); solve(score / R.length); }
    }
    if (b.dataset.a === 'next') { i++; lvl = 'RAID 5'; n = 4; clampN(); b.hidden = true; ui.q('[data-a=ok]').hidden = false; ui.fb('Choisis un niveau et un nombre de disques, puis valide.', true); draw(); }
  });
  clampN(); draw(); ui.fb('Choisis un niveau et un nombre de disques, puis valide.', true);
};

// ---------------------------------------------------------------------------------- 3. calculs d'IOPS, de latence et de reconstruction
const IOPS_ROUNDS = [
  { p: 'La billetterie un soir de match : <b>3 000 IOPS</b> applicatives, dont <b>40 % d\'écritures</b>. Combien d\'IOPS les disques d\'un <b>RAID 6</b> doivent-ils encaisser au total (lectures + écritures × pénalité) ?', a: 9000, tol: 0.03, unit: 'IOPS', w: '1 800 lectures + 1 200 écritures × 6 = 1 800 + 7 200 = <b>9 000 IOPS</b> côté disques. En RAID 10 (pénalité 2), il n\'en faudrait que 4 200 : c\'est pour cela qu\'on ne met pas une base transactionnelle sur du RAID 6.' },
  { p: 'Loi de Little : un volume reçoit <b>32 requêtes en attente</b> en permanence et sert <b>4 000 IOPS</b>. Quelle est la latence moyenne vue par l\'application, en millisecondes ?', a: 8, tol: 0.05, unit: 'ms', w: 'Latence = file d\'attente / débit = 32 / 4 000 s = <b>8 ms</b>. Augmenter la profondeur de file sans augmenter les IOPS ne fait qu\'allonger l\'attente.' },
  { p: 'Un disque de <b>12 To</b> se reconstruit à <b>150 Mo/s</b> en moyenne (la grappe sert ses clients en même temps). Combien d\'heures dure la reconstruction, au minimum ?', a: 22.2, tol: 0.06, unit: 'h', w: '12 × 10¹² o / 150 × 10⁶ o/s = 80 000 s ≈ <b>22 h</b>. Pendant tout ce temps, un RAID 5 ne tolère plus aucune panne ni aucune erreur de lecture.' },
  { p: 'Un disque « 8 To » du commerce : combien de <b>Tio</b> affiche <code>lsblk</code> ? (1 To = 10¹² octets, 1 Tio = 2⁴⁰ octets)', a: 7.28, tol: 0.01, unit: 'Tio', w: '8 × 10¹² / 2⁴⁰ ≈ <b>7,28 Tio</b>, soit 9 % de moins que l\'étiquette. Dans un devis comme dans un tableau de capacité, précise toujours l\'unité.' },
];
W.stoIops = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || IOPS_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="sto-calc"><p>${r.p}</p><form><label>Ta réponse <input inputmode="decimal" aria-label="Réponse en ${esc(r.unit)}" autocomplete="off"></label><span class="sto-unit">${esc(r.unit)}</span><button type="submit" class="btn">Valider</button></form></div>`;
  const f = b.querySelector('form'), inp = b.querySelector('input');
  f.addEventListener('submit', e => {
    e.preventDefault(); if (b.dataset.lock) return;
    const v = parseFloat(String(inp.value).replace(/\s/g, '').replace(',', '.'));
    if (!isFinite(v)) { inp.focus(); return; }
    b.dataset.lock = 1; inp.disabled = true;
    done(Math.abs(v - r.a) <= Math.max(0.01, r.a * r.tol), r.w);
  });
  setTimeout(() => inp.focus({ preventScroll: true }), 0);
}, solve, o.intro || 'Calcule de tête ou sur papier, puis saisis le résultat (virgule ou point acceptés).');

// ---------------------------------------------------------------------------------- 4. choisir le bon point de restauration
const PROT = [
  { id: 'snap', n: 'Instantané ZFS horaire', d: 'Sur nas01, conservé 48 h, modifiable par un administrateur du NAS' },
  { id: 'rep', n: 'Réplica nocturne sur nas02', d: 'zfs send toutes les nuits à 1 h, au stade, mêmes comptes d\'administration' },
  { id: 'off', n: 'Sauvegarde hors ligne', d: 'Bandes LTO hebdomadaires (dimanche), coffre externe, chiffrées' },
];
const RESTORE_ROUNDS = [
  { p: 'Mardi 11 h 20 : Thomas a écrasé la grille tarifaire par une ancienne version à 11 h 05. Rien d\'autre n\'a bougé.', a: 'snap', w: 'L\'instantané de 11 h 00 contient la bonne version, à 20 minutes près : on copie <b>le fichier</b> depuis <code>.zfs/snapshot</code>, sans toucher au reste.' },
  { p: 'Jeudi 9 h : un rançongiciel a chiffré les partages depuis 2 h du matin. L\'attaquant, administrateur du NAS, a détruit tous les instantanés et s\'est connecté à nas02 pour y faire de même à 4 h.', a: 'off', w: 'Instantanés et réplica partagent les mêmes comptes : ils sont tombés avec le reste. Seule la copie <b>hors ligne</b>, hors de portée des identifiants compromis, est saine. C\'est tout l\'intérêt du « 1 » hors ligne de la règle 3-2-1-1-0.' },
  { p: 'Samedi 15 h : incendie dans la salle technique du siège. nas01 est détruit.', a: 'rep', w: 'Le réplica de nas02, au stade, date de la nuit : on perd au plus une journée (RPO), et on redémarre vite (RTO) en promouvant les jeux de données reçus. La bande de dimanche dernier serait bien plus ancienne.' },
  { p: 'Lundi : un audit révèle qu\'un script supprime silencieusement des fichiers du service RH depuis trois semaines.', a: 'off', w: 'Les instantanés (48 h) et le réplica (qui reproduit fidèlement les suppressions) ne remontent pas assez loin. Il faut une sauvegarde à <b>rétention longue</b>, donc les bandes hebdomadaires.' },
];
W.stoRestore = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || RESTORE_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="sto-inc"><p class="sto-case">${r.p}</p><div class="sto-prot">${PROT.map(x => `<button type="button" class="opt" data-p="${x.id}"><b>${esc(x.n)}</b><span>${esc(x.d)}</span></button>`).join('')}</div></div>`;
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-p]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1;
    b.querySelectorAll('[data-p]').forEach(x => { x.disabled = true; if (x.dataset.p === r.a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); });
    done(t.dataset.p === r.a, r.w);
  });
}, solve, o.intro || 'Pour chaque incident, choisis la source de restauration qui sauve le plus de données sans réintroduire le problème.');

// ---------------------------------------------------------------------------------- 5. coût complet par Tio utile
const TCO_ROUNDS = [
  { p: 'Stockage des vidéos de match (200 To utiles sur 5 ans, accès rare, immuabilité souhaitée).', offers: [
    { n: 'Baie SAN 100 % flash', capex: 310000, opex: 18000, tib: 200, ok: true },
    { n: 'NAS ZFS, disques 20 To, RAIDZ2', capex: 68000, opex: 9000, tib: 200, ok: true },
    { n: 'Stockage objet S3 en cloud (classe froide)', capex: 0, opex: 14400, tib: 200, ok: true, egress: 'sorties facturées à la lecture' },
  ], a: 2, w: 'Sur 5 ans : SAN flash 400 k€, NAS 113 k€, objet froid 72 k€. Pour des données rarement relues, l\'objet en classe froide gagne, avec le verrouillage d\'objets (Object Lock) pour l\'immuabilité. Surveille les frais de sortie si l\'on relit massivement.' },
  { p: 'Volumes des bases de données de production (12 To utiles, latence < 1 ms exigée).', offers: [
    { n: 'NAS ZFS, disques 20 To, RAIDZ2', capex: 18000, opex: 3000, tib: 12, ok: false, why: 'latence de disques durs' },
    { n: 'Baie SAN 100 % flash, deux contrôleurs', capex: 96000, opex: 9000, tib: 12, ok: true },
    { n: 'HCI 3 nœuds NVMe (licences par cœur)', capex: 150000, opex: 32000, tib: 12, ok: true },
  ], a: 1, w: 'Le NAS sur disques est le moins cher mais ne tient pas la latence : il est éliminé d\'emblée. Entre les deux offres conformes : SAN flash 141 k€ sur 5 ans contre 310 k€ pour l\'HCI, dont les licences par cœur pèsent lourd.' },
  { p: 'Partages bureautiques d\'un site de 40 personnes (6 To utiles, budget serré, pas d\'informaticien sur place).', offers: [
    { n: 'NAS deux baies, RAID 1, support constructeur 5 ans', capex: 3800, opex: 450, tib: 6, ok: true },
    { n: 'Extension de la baie SAN du siège + lien dédié', capex: 9000, opex: 4800, tib: 6, ok: true },
    { n: 'Serveur de fichiers dans le cloud (SMB managé)', capex: 0, opex: 2700, tib: 6, ok: true },
  ], a: 0, w: 'NAS : 6 050 € sur 5 ans, cloud : 13 500 €, extension SAN : 33 000 € (le lien coûte plus cher que le stockage). Un petit NAS simple, supervisé à distance et sauvegardé vers le siège, suffit.' },
];
W.stoTco = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || TCO_ROUNDS, (b, r, done) => {
  const yrs = 5, tot = x => x.capex + x.opex * yrs;
  b.innerHTML = `<div class="sto-tco"><p class="sto-case">${r.p}</p><table><caption>Offres reçues (coûts hors taxes, durée d'amortissement ${yrs} ans)</caption><thead><tr><th scope="col">Offre</th><th scope="col">Investissement</th><th scope="col">Exploitation / an</th><th scope="col">Choix</th></tr></thead><tbody>${r.offers.map((x, j) => `<tr><th scope="row">${esc(x.n)}${x.egress ? `<small>${esc(x.egress)}</small>` : ''}</th><td>${fmt(x.capex, 0)} €</td><td>${fmt(x.opex, 0)} €</td><td><button type="button" class="opt" data-j="${j}">Retenir</button></td></tr>`).join('')}</tbody></table><p class="sto-reveal" hidden></p></div>`;
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j;
    b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); });
    const rv = b.querySelector('.sto-reveal'); rv.hidden = false;
    rv.innerHTML = r.offers.map(x => `<span><b>${esc(x.n)}</b> : ${fmt(tot(x), 0)} € sur ${yrs} ans, soit ${fmt(tot(x) / x.tib / yrs, 0)} € par Tio utile et par an${x.ok ? '' : ` — <i>non conforme : ${esc(x.why)}</i>`}</span>`).join('');
    done(j === r.a, r.w);
  });
}, solve, o.intro || 'Retiens l\'offre conforme la moins chère en coût complet (investissement + 5 ans d\'exploitation).');
})(typeof window !== 'undefined' ? window : globalThis);
