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
  const ui = frame(el, 'Dimensionner une grappe', 'RAID', `<div class="sto-round"></div><div class="sto-raid"><div class="sto-lvls" role="group" aria-label="Niveau de RAID">${Object.keys(LEVELS).filter(k => o.z || !LEVELS[k].z).map(k => `<button type="button" data-l="${k}">${k}</button>`).join('')}</div><div class="sto-step"><button type="button" data-d="-1" aria-label="Un disque de moins">−</button><output class="sto-n" aria-live="polite"></output><button type="button" data-d="1" aria-label="Un disque de plus">+</button></div><div class="sto-bays" aria-hidden="true"></div><dl class="sto-kpi"></dl><button type="button" class="sto-primary" data-a="ok">Valider ce choix</button><button type="button" data-a="next" hidden>Cas suivant</button></div>`);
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
  { p: 'Les vidéos des matchs sont relues par blocs de <b>1 Mio</b>. Un disque dur en sert <b>180</b> par seconde. Quel débit obtient-on, en <b>Mio/s</b> ?', a: 180, tol: 0.02, unit: 'Mio/s', w: 'Débit = IOPS × taille de bloc = 180 × 1 Mio = <b>180 Mio/s</b>. Avec des blocs de 4 Kio, les mêmes 180 IOPS ne donneraient que 720 Kio/s : un disque dur est bon en séquentiel, médiocre en aléatoire.' },
];
W.stoIops = (el, o = {}, solve = () => {}) => K.rounds(el, o.rounds || (o.only ? o.only.map(k => IOPS_ROUNDS[k]) : IOPS_ROUNDS), (b, r, done) => {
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
  { id: 'snap', n: 'Instantané horaire', d: 'Sur le NAS lui-même, conservé 48 h, supprimable par un administrateur du NAS' },
  { id: 'rep', n: 'Réplica nocturne sur nas02', d: 'Copie envoyée chaque nuit à 1 h vers le NAS du stade, mêmes comptes d\'administration' },
  { id: 'off', n: 'Sauvegarde hors ligne', d: 'Bandes magnétiques (LTO) hebdomadaires, le dimanche, rangées chiffrées dans un coffre externe' },
];
const RESTORE_ROUNDS = [
  { p: 'Mardi 11 h 20 : Thomas a écrasé la grille tarifaire par une ancienne version à 11 h 05. Rien d\'autre n\'a bougé.', a: 'snap', w: 'L\'instantané de 11 h 00 contient la bonne version, à 20 minutes près : on copie <b>le seul fichier</b> depuis l\'instantané, sans toucher au reste.' },
  { p: 'Jeudi 9 h : un rançongiciel a chiffré les partages depuis 2 h du matin. L\'attaquant, administrateur du NAS, a détruit tous les instantanés et s\'est connecté à nas02 pour y faire de même à 4 h.', a: 'off', w: 'Instantanés et réplica partagent les mêmes comptes : ils sont tombés avec le reste. Seule la copie <b>hors ligne</b>, hors de portée des identifiants compromis, est saine. C\'est tout l\'intérêt du « 1 » hors ligne de la règle 3-2-1-1-0.' },
  { p: 'Samedi 15 h : incendie dans la salle technique du siège. nas01 est détruit.', a: 'rep', w: 'Le réplica de nas02, au stade, date de la nuit : on perd au plus une journée de données (le <b>RPO</b>, perte maximale admise) et on redémarre vite (le <b>RTO</b>, durée d\'interruption) en servant directement les données du stade. La bande de dimanche dernier serait bien plus ancienne.' },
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

// ---------------------------------------------------------------------------------- 6. bloc, fichier, objet : qui gère quoi
// L'apprenant ouvre les trois modes et voit où passe la frontière réseau : sous le système de fichiers, au-dessus, ou au niveau d'une API.
const MODES = {
  bloc: { n: 'Bloc', cli: ['Application', 'Système de fichiers'], srv: ['Disque (LUN)'], wire: '« lis le bloc n° 1 834 562 »', proto: 'iSCSI, Fibre Channel, NVMe/TCP (un SAN)',
    ana: 'Comme louer un <b>garage vide</b> : on te donne l\'espace, tu y installes tes propres étagères et ton rangement.', ex: 'Le disque de la base de données de <code>pg01</code> : PostgreSQL y range lui-même ses fichiers.' },
  fichier: { n: 'Fichier', cli: ['Application'], srv: ['Système de fichiers', 'Disques'], wire: '« ouvre Compta/2026/Bilan.xlsx »', proto: 'NFS (Linux), SMB (Windows) : un NAS',
    ana: 'Comme une <b>armoire partagée tenue par un archiviste</b> : tu demandes un dossier par son nom, lui gère le rangement et qui a le droit de l\'ouvrir.', ex: 'Les partages des services, ouverts depuis l\'Explorateur des postes d\'Aurora.' },
  objet: { n: 'Objet', cli: ['Application'], srv: ['Objets + métadonnées', 'Disques'], wire: '« GET matchs/2026-12-06.mp4 » (HTTP)', proto: 'API S3, en HTTPS',
    ana: 'Comme un <b>vestiaire</b> : tu déposes un sac entier, on te rend un ticket. Tu récupères le sac entier avec le ticket ; tu ne modifies pas une page à l\'intérieur.', ex: 'Les archives vidéo des matchs et les copies de sauvegarde : on dépose, on relit rarement.' },
};
W.stoModes = (el, o = {}, solve = () => {}) => {
  const seen = new Set(); let done = false;
  const ui = frame(el, 'Qui gère quoi ?', 'BLOC · FICHIER · OBJET', `<p>Ouvre les trois façons de servir des données et regarde <b>où passe le réseau</b> (le trait pointillé) : c'est toute la différence.</p><div class="sto-lvls" role="group" aria-label="Mode d'accès">${Object.keys(MODES).map(k => `<button type="button" data-m="${k}" aria-pressed="false">${MODES[k].n}</button>`).join('')}</div><div class="sto-modes" aria-live="polite"></div>`);
  const view = ui.q('.sto-modes');
  const col = (t, xs) => `<div class="sto-mcol"><b>${t}</b>${xs.map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
  const show = k => {
    const m = MODES[k]; seen.add(k);
    ui.root.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === k)));
    view.innerHTML = `<div class="sto-mstack">${col('Chez le client', m.cli)}<div class="sto-mwire"><span>réseau</span><code>${esc(m.wire)}</code></div>${col('Chez le serveur de stockage', m.srv)}</div><p>${m.ana}</p><p class="sto-note"><b>Chez Aurora :</b> ${m.ex} <b>Protocoles :</b> ${esc(m.proto)}.</p>`;
    if (seen.size === 3 && !done) { done = true; ui.fb('<b>Vu.</b> En <b>bloc</b>, le client gère son système de fichiers ; en <b>fichier</b>, c\'est le serveur ; en <b>objet</b>, il n\'y a plus de dossiers du tout, seulement des objets entiers derrière une API.', true); solve(); }
    else if (!done) ui.fb(`Encore ${3 - seen.size} mode${seen.size === 2 ? '' : 's'} à ouvrir.`, true);
  };
  ui.root.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) show(b.dataset.m); });
  ui.fb('Commence par le mode de ton choix.', true);
};

// ---------------------------------------------------------------------------------- 7. la loi de Little, au curseur
// latence = requêtes en file / IOPS. Trois manches : régler la file, choisir le stockage, constater qu'une file plus longue n'accélère rien.
const LT_DEV = [['Disque dur', 160], ['RAID 10 de 6 disques', 1000], ['SSD SATA', 4000], ['NVMe', 160000]];
const LT_ROUNDS = [
  { p: 'Un SSD SATA de stor01 sert <b>4 000 IOPS</b>. Règle la file d\'attente pour que chaque requête attende <b>8 ms</b>.', dev: 2, q: 1, lock: 'dev', ok: (q, i) => Math.abs(q / i * 1000 - 8) < 0.01, w: '32 requêtes / 4 000 par seconde = 0,008 s = <b>8 ms</b>. Chaque requête attend que les 31 autres devant elle soient servies.' },
  { p: 'La base de la billetterie garde <b>32 requêtes</b> en file. Choisis le stockage qui lui répond en <b>moins de 1 ms</b>.', dev: 0, q: 32, lock: 'q', ok: (q, i) => q / i * 1000 < 1, w: 'Il faut au moins 32 000 IOPS pour descendre sous 1 ms avec 32 requêtes en file : seul le <b>NVMe</b> y arrive (0,2 ms). Le SSD SATA donne 8 ms, le disque dur 200 ms.' },
  { p: 'Sur un disque dur (<b>160 IOPS</b>), Hugo veut « pousser » le disque en passant la file de 32 à <b>128 requêtes</b>. Fais-le et regarde la latence.', dev: 0, q: 32, lock: 'dev', ok: q => q === 128, w: 'Les IOPS ne bougent pas (le disque ne tourne pas plus vite), mais l\'attente passe de 200 ms à <b>800 ms</b>. Allonger la file n\'accélère rien : ça fait juste attendre plus longtemps.' },
];
W.stoLittle = (el, o = {}, solve = () => {}) => {
  const R = LT_ROUNDS; let i = 0, q, dev, score = 0;
  const ui = frame(el, 'La file d\'attente du stockage', 'LOI DE LITTLE', `<p class="sto-note">Comme à une caisse de supermarché : si la caisse sert 4 clients par minute et que 8 personnes attendent devant toi, tu attends 2 minutes. Pour un disque : <b>latence = requêtes en file / IOPS</b>.</p><div class="sto-round"></div><div class="sto-little"><label>Requêtes en file : <output class="sto-lq"></output><input type="range" min="1" max="128" step="1" aria-label="Requêtes en file d'attente"></label><div class="sto-lvls" role="group" aria-label="Stockage">${LT_DEV.map((d, k) => `<button type="button" data-d="${k}">${d[0]} · ${fmt(d[1], 0)} IOPS</button>`).join('')}</div><div class="sto-lqv" aria-hidden="true"></div><p class="sto-lres" aria-live="polite"></p></div><div class="sto-acts"><button type="button" class="sto-primary" data-a="ok">Valider</button><button type="button" data-a="next" hidden>Manche suivante</button></div>`);
  const rg = ui.q('input[type=range]');
  const draw = () => {
    const r = R[i], iops = LT_DEV[dev][1], ms = q / iops * 1000;
    ui.q('.sto-round').innerHTML = `<p class="sto-case"><b>Manche ${i + 1} / ${R.length}.</b> ${r.p}</p>`;
    rg.value = q; rg.disabled = r.lock === 'q'; ui.q('.sto-lq').textContent = q;
    ui.root.querySelectorAll('[data-d]').forEach(b => { b.setAttribute('aria-pressed', String(+b.dataset.d === dev)); b.disabled = r.lock === 'dev' && +b.dataset.d !== dev; });
    ui.q('.sto-lqv').innerHTML = Array.from({ length: Math.min(q, 64) }, () => '<i></i>').join('') + (q > 64 ? '<span>…</span>' : '');
    ui.q('.sto-lres').innerHTML = `latence = ${q} / ${fmt(iops, 0)} = <b>${ms < 1 ? fmt(ms, 2) : fmt(ms, 1)} ms</b>`;
  };
  const load = () => { const r = R[i]; q = r.q; dev = r.dev; draw(); };
  rg.addEventListener('input', () => { q = +rg.value; draw(); });
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.d && !b.disabled) { dev = +b.dataset.d; draw(); }
    if (b.dataset.a === 'ok') {
      const r = R[i]; if (!r.ok(q, LT_DEV[dev][1])) { ui.fb('Pas encore : ajuste et regarde la latence se recalculer.', false); return; }
      score++; ui.fb('<b>Juste.</b> ' + r.w, true); b.hidden = true;
      if (i < R.length - 1) { const nx = ui.q('[data-a=next]'); nx.hidden = false; nx.focus(); } else solve();
    }
    if (b.dataset.a === 'next') { i++; b.hidden = true; ui.q('[data-a=ok]').hidden = false; ui.fb('Ajuste puis valide.', true); load(); }
  });
  load(); ui.fb('Ajuste puis valide.', true);
};

// ---------------------------------------------------------------------------------- 8. la parité, à la main
// Étape 1 : calculer la colonne de parité (nombre de 1 pair sur chaque ligne). Étape 2 : D2 meurt, le reconstruire.
W.stoParity = (el, o = {}, solve = () => {}) => {
  const D = [[1, 0, 1, 1], [0, 1, 1, 0], [1, 1, 0, 0]], P = D[0].map((_, r) => D[0][r] ^ D[1][r] ^ D[2][r]);
  let step = 1, cur = [null, null, null, null];
  const ui = frame(el, 'Survivre à la perte d\'un disque', 'PARITÉ', `<p class="sto-pstep"></p><div class="sto-par" role="group" aria-label="Disques"></div><div class="sto-acts"><button type="button" class="sto-primary" data-a="ok">Vérifier</button></div>`);
  const draw = () => {
    const tgt = step === 1 ? 3 : 1;
    ui.q('.sto-pstep').innerHTML = step === 1
      ? '<b>Étape 1.</b> Le disque <b>P</b> stocke un bit de <b>parité</b> par ligne : celui qui rend le nombre de <b>1</b> de la ligne <b>pair</b>. Clique sur les cases de P pour le calculer.'
      : '<b>Étape 2.</b> Le disque <b>D2</b> vient de mourir. Grâce à P, retrouve ce qu\'il contenait : même règle, chaque ligne doit garder un nombre de 1 pair.';
    const cols = ['D1', 'D2', 'D3', 'P'];
    ui.q('.sto-par').innerHTML = cols.map((c, k) => `<div class="sto-pcol ${k === 3 ? 'p' : ''} ${step === 2 && k === 1 ? 'dead' : ''}"><b>${c}${step === 2 && k === 1 ? ' ✕' : ''}</b>${[0, 1, 2, 3].map(r => {
      if (k === tgt) return `<button type="button" data-r="${r}" aria-label="${c}, ligne ${r + 1} : ${cur[r] === null ? 'inconnu' : cur[r]}">${cur[r] === null ? '?' : cur[r]}</button>`;
      const v = k === 3 ? P[r] : D[k][r]; return `<span>${v}</span>`;
    }).join('')}</div>`).join('');
  };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.r) { const r = +b.dataset.r; cur[r] = cur[r] === 1 ? 0 : 1; draw(); ui.q(`[data-r="${r}"]`).focus(); }
    if (b.dataset.a === 'ok') {
      const want = step === 1 ? P : D[1];
      if (cur.some(x => x === null)) { ui.fb('Remplis les quatre cases avant de vérifier.', false); return; }
      const bad = want.map((v, r) => v !== cur[r] ? r + 1 : 0).filter(Boolean);
      if (bad.length) { ui.fb(`Ligne${bad.length > 1 ? 's' : ''} ${bad.join(', ')} : compte les 1 de la ligne, ta case compris. Le total doit être pair (0, 2 ou 4).`, false); return; }
      if (step === 1) { step = 2; cur = [null, null, null, null]; draw(); ui.fb('<b>Juste.</b> Cette opération s\'appelle le <b>OU exclusif</b> (XOR). Maintenant, un disque meurt…', true); return; }
      b.hidden = true;
      ui.fb('<b>Données retrouvées.</b> C\'est le principe du <b>RAID 5</b> : un disque de parité (en réalité répartie sur tous les disques) permet de recalculer n\'importe quel disque perdu. Mais pendant ce temps, plus aucune marge : un second disque mort et le calcul devient impossible. Le <b>RAID 6</b> ajoute une seconde parité, calculée autrement, pour survivre à deux pannes.', true);
      solve();
    }
  });
  draw(); ui.fb('Clique sur une case pour basculer entre 0 et 1.', true);
};

// ---------------------------------------------------------------------------------- 9. allocation épaisse ou fine
// Trois volumes promis 20 To chacun sur un réservoir de 40 To. En épais, le troisième est refusé ; en fin, tout passe, jusqu'au jour où le réservoir se remplit.
W.stoThin = (el, o = {}, solve = () => {}) => {
  const VOLS = ['Billetterie', 'Partages', 'VM de test'], PROM = 20, START = 18, GROW = 2.2, LEAD = 2;
  let mode = null, seenThick = false, m = 0, cap = 40, order = null, dead = false, won = false;
  let solved = false; const fin = () => { if (!solved) { solved = true; solve(); } };
  const ui = frame(el, 'Promettre plus qu\'on ne possède', 'ALLOCATION FINE', `<p>Le réservoir dispose de <b>40 To physiques</b>. Trois services demandent chacun un volume de <b>20 To</b>, qu'ils ne rempliront pas tout de suite. Essaie les deux modes.</p><div class="sto-lvls" role="group" aria-label="Mode d'allocation"><button type="button" data-mode="thick" aria-pressed="false">Allocation épaisse</button><button type="button" data-mode="thin" aria-pressed="false">Allocation fine</button></div><div class="sto-thin" aria-live="polite"></div>`);
  const view = ui.q('.sto-thin');
  const used = () => Math.min(START + GROW * m, cap);
  const draw = () => {
    if (mode === 'thick') {
      view.innerHTML = `<ul class="sto-vols">${VOLS.map((v, k) => `<li class="${k === 2 ? 'ko' : 'okv'}"><b>${v}</b><span>${k === 2 ? 'refusé : les 40 To sont déjà réservés' : '20 To réservés dès la création'}</span></li>`).join('')}</ul>`;
      ui.fb('En <b>épais</b>, chaque volume réserve toute sa taille le jour de sa création, même vide. Deux volumes de 20 To remplissent le réservoir : le troisième est refusé. Passe en allocation fine.', true);
      return;
    }
    const u = START + GROW * m, pct = Math.min(100, u / cap * 100), full = u >= cap;
    if (full && !dead) dead = true;
    const alert = pct >= 80;
    view.innerHTML = `<p class="sto-note">Promis : ${VOLS.length} × ${PROM} = <b>60 To</b> pour ${cap} To physiques (surallocation de ${fmt(60 / cap * 100, 0)} %). Croissance réelle : +${fmt(GROW)} To par mois. Délai de livraison de disques : ${LEAD} mois.</p>
      <div class="sto-gauge" role="img" aria-label="Réservoir rempli à ${fmt(pct, 0)} %"><i style="width:${pct}%" class="${dead ? 'bad' : alert ? 'warn' : ''}"></i><b style="left:80%"></b></div>
      <p><b>Mois ${m}</b> : ${fmt(Math.min(u, cap))} To écrits sur ${cap} To (${fmt(pct, 0)} %)${alert && !dead ? ' · <b class="sto-w">seuil d\'alerte de 80 % dépassé</b>' : ''}${order !== null && !won ? ` · disques commandés, livrés au mois ${order + LEAD}` : ''}</p>
      <ul class="sto-vols">${VOLS.map(v => `<li class="${dead ? 'ko' : 'okv'}"><b>${v}</b><span>${dead ? 'écritures en échec' : '20 To promis, en service'}</span></li>`).join('')}</ul>
      <div class="sto-acts">${dead || won ? '<button type="button" data-a="reset">Recommencer</button>' : `<button type="button" class="sto-primary" data-a="month">Mois suivant</button><button type="button" data-a="order" ${order !== null ? 'disabled' : ''}>Commander 20 To de disques</button>`}</div>`;
  };
  const step = () => {
    m++;
    if (order !== null && m >= order + LEAD && cap === 40) { cap = 60; won = true; draw(); ui.fb(`<b>Les disques arrivent au mois ${m}</b>, réservoir à ${fmt((START + GROW * m) / cap * 100, 0)} %. ${seenThick ? '' : '(Essaie aussi le mode épais pour comparer.) '}L'allocation fine marche tant qu'on <b>surveille le remplissage réel</b> et qu'on commande au seuil d'alerte, délai de livraison compris.`, true); if (seenThick) fin(); return; }
    draw();
    if (dead) ui.fb('<b>Réservoir plein.</b> Plus aucun bloc à allouer : les écritures échouent sur les <b>trois</b> volumes à la fois, alors que chacun se croyait loin de ses 20 To. Il fallait commander au seuil de 80 %, en tenant compte du délai de livraison. Recommence.', false);
    else if ((START + GROW * m) / cap >= 0.8) ui.fb('Alerte à 80 % : il reste peu de mois avant le plein, et la livraison prend du temps.', false);
    else ui.fb('Les volumes se remplissent doucement. Avance mois par mois.', true);
  };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.mode) { mode = b.dataset.mode; if (mode === 'thick') seenThick = true; ui.root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); draw(); if (mode === 'thin') ui.fb('En <b>fin</b>, un volume ne consomme que ce qui est vraiment écrit : les trois passent. Avance le temps.', true); if (won && seenThick) fin(); }
    if (b.dataset.a === 'month') step();
    if (b.dataset.a === 'order') { order = m; draw(); ui.fb(`Commande passée au mois ${m} : livraison au mois ${m + LEAD}.`, true); }
    if (b.dataset.a === 'reset') { m = 0; cap = 40; order = null; dead = false; won = false; draw(); ui.fb('Nouveau départ, même réservoir.', true); }
  });
  ui.fb('Choisis un mode.', true);
};

// ---------------------------------------------------------------------------------- 10. sommes de contrôle et auto-guérison
// Un bloc corrompu silencieusement sur l'un des deux disques d'un miroir : lecture par un miroir classique, puis par ZFS.
W.stoHeal = (el, o = {}, solve = () => {}) => {
  const GOOD = 'PRIX=49 €', BAD = 'PRIX=4? €', SUM = 'c3f1', BADSUM = '9a07';
  let mode = 'md', a = BAD, seen = new Set(), done = false;
  const ui = frame(el, 'Un bit a basculé sur le disque A', 'SOMMES DE CONTRÔLE', `<p>Le bloc 7 de <code>Tarifs-2027.xlsx</code> est stocké en miroir sur deux disques. Sur le disque A, un bit a changé tout seul (usure, rayon cosmique) et <b>le disque n'a signalé aucune erreur</b>. Lis le bloc avec les deux systèmes.</p><div class="sto-lvls" role="group" aria-label="Système"><button type="button" data-mode="md" aria-pressed="true">Miroir classique (md)</button><button type="button" data-mode="zfs" aria-pressed="false">Miroir ZFS</button></div><div class="sto-heal"></div><div class="sto-acts"><button type="button" class="sto-primary" data-a="read">Lire le bloc 7</button><button type="button" data-a="reset">Recorrompre le disque A</button></div><ol class="sto-hlog" aria-live="polite"></ol>`);
  const draw = () => {
    ui.q('.sto-heal').innerHTML = `<div class="sto-hdisk ${a === BAD ? 'bad' : ''}"><b>Disque A</b><code>${esc(a)}</code>${mode === 'zfs' ? `<small>somme stockée : ${SUM}</small>` : ''}</div><div class="sto-hdisk"><b>Disque B</b><code>${esc(GOOD)}</code>${mode === 'zfs' ? `<small>somme stockée : ${SUM}</small>` : ''}</div>`;
  };
  const log = xs => { ui.q('.sto-hlog').innerHTML = xs.map(x => `<li>${x}</li>`).join(''); };
  ui.root.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) { mode = b.dataset.mode; ui.root.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); log([]); draw(); }
    if (b.dataset.a === 'reset') { a = BAD; log([]); draw(); ui.fb('Le disque A est de nouveau corrompu.', true); }
    if (b.dataset.a === 'read') {
      seen.add(mode);
      if (mode === 'md') {
        log(['md lit le disque A (le miroir répartit les lectures entre ses disques).', 'Le disque répond sans erreur : pour lui, tout va bien.', `L'application reçoit <code>${esc(a)}</code>${a === BAD ? ' : <b>une donnée fausse, sans le moindre message</b>.' : '.'}`]);
        ui.fb(a === BAD ? 'Le miroir classique ne vérifie pas le contenu : il fait confiance au disque. La corruption passe inaperçue.' : 'Le bloc a été réparé auparavant par ZFS : recorromps le disque A pour revoir le cas.', a !== BAD);
      } else {
        const was = a;
        log([`ZFS lit le disque A et recalcule la <b>somme de contrôle</b> (une empreinte du contenu) : ${was === BAD ? `<code>${BADSUM}</code> ≠ <code>${SUM}</code> stockée` : `<code>${SUM}</code> = <code>${SUM}</code>, le bloc est juste`}.`].concat(was === BAD ? ['Bloc faux : ZFS lit la copie du disque B, dont la somme est juste.', `L'application reçoit <code>${esc(GOOD)}</code>.`, 'ZFS <b>réécrit</b> le bon bloc sur le disque A : c\'est l\'auto-guérison.'] : [`L'application reçoit <code>${esc(GOOD)}</code>.`]));
        a = GOOD; draw();
        ui.fb(was === BAD ? 'ZFS a détecté, corrigé et réparé, sans intervention. Le <b>scrub</b> fait la même chose sur tout le pool, en arrière-plan.' : 'Bloc déjà réparé : recorromps le disque A pour revoir la détection.', true);
      }
      if (seen.size === 2 && !done) { done = true; solve(); }
    }
  });
  draw(); ui.fb('Lis le bloc avec le miroir classique, puis avec ZFS.', true);
};
})(typeof window !== 'undefined' ? window : globalThis);
