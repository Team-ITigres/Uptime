/* Uptime — cours EIGRP pour ENARSI : mini-jeux propres au cours. Quand une réponse se calcule, elle l'est avec le simulateur
   (métriques, clés valides, calcul diffusant) ; aucune vérification ne compare un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, X = G.NEI, { rounds, fb, esc } = K;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const fr = n => n.toLocaleString('fr-FR').replace(/ /g, ' ');
const lockAnd = (b, ok, why, done) => { b.dataset.lock = 1; $$(b, 'button,input').forEach(x => { x.disabled = true; }); done(ok, why); };

// ================================================================ 1. neTerm : un vrai terminal de mission, dans la leçon
// opts = { lab, on, solved?: true (solution déjà appliquée), pre?: [[routeur, commandes]], steps: [{ t, c(L, api, dernier) }], win? } ; dernier = { line, out }
W.neTerm = (el, o = {}, solve = () => {}) => {
  const spec = X.LABS.find(l => l.id === o.lab), L = X.createLab(spec), E = X.engine; let k = 0, last = { line: '', out: '' }, over = false;
  const sol = o.solved ? (spec.solOrder || Object.keys(spec.solution)).map(r => [r, spec.solution[r]]) : [];
  for (const [r, txt] of sol.concat(o.pre || [])) { const S = E.session(L, r); txt.split('\n').forEach(l => E.exec(S, l)); }
  for (const r of Object.values(L.R)) r.out.length = 0; L.ev.length = 0;
  el.innerHTML = `<div class="game ne-g ne-term"><ol class="ne-steps">${o.steps.map((s, i) => `<li data-i="${i}">${s.t}</li>`).join('')}</ol><div class="ne-mount"></div><div class="gfb"></div></div>`;
  const paint = () => $$(el, '.ne-steps li').forEach((li, i) => { li.classList.toggle('y', i < k); li.classList.toggle('now', i === k); if (i === k) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
  const check = () => {
    if (over) return; let moved = false;
    while (k < o.steps.length) { let v = false; try { v = !!o.steps[k].c(L, X.api, last); } catch (e) { v = false; } if (!v) break; k++; moved = true; last = { line: '', out: '' }; }
    if (!moved) return; paint();
    if (k === o.steps.length) { over = true; fb(el, true, `<b>C'est fait.</b> ${o.win || ''}`); solve(); } else fb(el, true, `Étape ${k} validée. Suivante : ${o.steps[k].t}`);
  };
  const mount = $(el, '.ne-mount'), T = G.Uptime && G.Uptime.term;
  if (T && T.create) {
    const t = T.create({ E, L, name: o.on, banner: `${o.on} : même simulateur que les missions. Tape « enable » pour commencer.`, onCommand: (line, res) => { last = { line: String(line).trim(), out: (res && res.out) || '' }; t.flush && t.flush(); check(); }, onActivity: () => {} });
    mount.appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  } else { // repli hors de l'application
    const S = E.session(L, o.on); mount.innerHTML = '<pre></pre><input aria-label="Commande">'; const inp = $(mount, 'input');
    inp.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const r = E.exec(S, inp.value); last = { line: inp.value.trim(), out: r.out || '' }; $(mount, 'pre').textContent += E.prompt(S) + inp.value + '\n' + last.out + '\n'; inp.value = ''; check(); });
  }
  paint(); fb(el, true, 'Les étapes se cochent toutes seules. « ? » et Tab fonctionnent comme sur un vrai routeur.');
};

// ================================================================ 2. neLine : trouver, dans une vraie sortie, la ligne qui trahit
// opts.rounds = [{ q, cmd, out: 'texte', a: n° de ligne (0…) ou [n°, …], w }]
W.neLine = (el, o = {}, solve = () => {}) => rounds(el, o.rounds, (b, r, done) => {
  const lines = r.out.split('\n'), good = [].concat(r.a);
  b.innerHTML = `<div class="ne-g"><p>${r.q}</p><div class="ne-out" role="group" aria-label="Sortie de commande"><div class="ne-cmd">${esc(r.cmd)}</div>${lines.map((l, i) => l.trim() ? `<button type="button" data-i="${i}">${esc(l)}</button>` : '<span>&nbsp;</span>').join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (!t || b.dataset.lock) return; const i = +t.dataset.i; $$(b, '[data-i]').forEach(x => { if (good.includes(+x.dataset.i)) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); }); lockAnd(b, good.includes(i), r.w, done); });
}, solve, 'Clique sur la ligne de la sortie qui répond à la question.');

// ================================================================ 3. nePair : deux configurations face à face, quelle trace ?
const TRACE = ['Voisins établis', 'Rien : aucun message', 'K-value mismatch', 'not on common subnet', 'holding time expired, en boucle'];
W.nePair = (el, o = {}, solve = () => {}) => rounds(el, [
  { f: [['Processus', 'router eigrp 100', 'router eigrp 10'], ['Adresse', '10.40.11.1/30', '10.40.11.2/30'], ['Valeurs K', '1 0 1 0 0', '1 0 1 0 0'], ['Hello / hold', '5 / 15', '5 / 15']], a: 1, w: 'Deux AS différents s\'ignorent poliment. Pas de message, pas de compteur : c\'est la panne la plus silencieuse d\'EIGRP. La preuve est dans <code>show ip protocols</code>, des deux côtés.' },
  { f: [['Processus', 'router eigrp 100', 'VALLON, AS 100'], ['Adresse', '10.40.15.1/30', '10.40.15.2/30'], ['Valeurs K', '1 0 1 0 0', '1 0 1 0 0'], ['Hello / hold', '5 / 15', '10 / 40']], a: 0, w: 'Classic face à named : même protocole. Des timers différents ne gênent pas, tant que le hold time annoncé (40) dépasse le Hello de celui qui l\'annonce (10).' },
  { f: [['Processus', 'router eigrp 100', 'router eigrp 100'], ['Adresse', '10.40.13.1/30', '10.40.13.6/30'], ['Valeurs K', '1 0 1 0 0', '1 0 1 0 0'], ['Hello / hold', '5 / 15', '5 / 15']], a: 3, w: '10.40.13.1/30 va de .0 à .3 ; .6 est dans le /30 suivant. Le Hello arrive bien (même câble), mais son adresse source n\'est pas du sous-réseau : EIGRP le journalise et bloque.' },
  { f: [['Processus', 'router eigrp 100', 'router eigrp 100'], ['Adresse', '10.40.52.1/30', '10.40.52.2/30'], ['Valeurs K', '1 0 1 0 0', '1 0 1 0 0'], ['Hello / hold', '20 / 15', '5 / 15']], a: 4, w: 'Le routeur de gauche parle toutes les 20 s mais demande qu\'on l\'oublie au bout de 15. Le voisin obéit, puis le redécouvre au Hello suivant. En EIGRP, changer le Hello ne change <b>pas</b> le hold time.' },
  { f: [['Processus', 'router eigrp 100', 'router eigrp 100'], ['Adresse', '10.40.12.1/30', '10.40.12.2/30'], ['Valeurs K', '1 0 1 0 0', '1 1 1 0 0'], ['Hello / hold', '5 / 15', '5 / 15']], a: 2, w: 'Les poids de la métrique voyagent dans chaque Hello. Un seul écart et le voisinage est refusé, avec un message explicite des deux côtés.' },
], (b, r, done) => {
  b.innerHTML = `<div class="ne-g"><div class="ne-tw"><table class="ne-t"><thead><tr><th scope="col"><span class="ne-sr">Réglage</span></th><th scope="col">Un côté</th><th scope="col">L'autre côté</th></tr></thead><tbody>${r.f.map(x => `<tr><th scope="row">${x[0]}</th><td><code>${x[1]}</code></td><td><code>${x[2]}</code></td></tr>`).join('')}</tbody></table></div><div class="ne-opts">${TRACE.map((t, j) => `<button type="button" class="opt" data-j="${j}">${t}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; const j = +t.dataset.j; $$(b, '[data-j]').forEach((x, i) => { if (i === r.a) x.classList.add('right'); else if (i === j) x.classList.add('wrong'); }); lockAnd(b, j === r.a, r.w, done); });
}, solve, 'Le câble est bon, l\'interface est active. Que trouveras-tu dans show logging ?');

// ================================================================ 4. neTree : ranger chaque commande à son étage du named mode
const FLOOR = [['g', '(config)#', 'global'], ['af', '(config-router-af)#', 'address-family'], ['ai', '(config-router-af-interface)#', 'af-interface'], ['tb', '(config-router-af-topology)#', 'topology base']];
const TREE = [['network 10.40.0.0 0.0.255.255', 'af'], ['passive-interface', 'ai'], ['variance 2', 'tb'], ['eigrp stub connected', 'af'], ['summary-address 10.41.0.0 255.255.0.0', 'ai'], ['key chain VALLON', 'g'], ['no split-horizon', 'ai'], ['maximum-paths 2', 'tb'], ['authentication key-chain VALLON', 'ai'], ['eigrp router-id 10.255.40.5', 'af'], ['redistribute static', 'tb'], ['metric rib-scale 128', 'af']];
W.neTree = (el, o = {}, solve = () => {}) => {
  const put = {}; let hand = null, won = false; el.innerHTML = '<div class="game ne-g ne-tree"><div class="ne-hand" role="group" aria-label="Commandes à ranger"></div><div class="ne-floors"></div><div class="gfb"></div></div>';
  const draw = () => {
    $(el, '.ne-hand').innerHTML = TREE.map(([c], i) => put[i] ? '' : `<button type="button" class="ne-chip${hand === i ? ' on' : ''}" data-c="${i}" aria-pressed="${hand === i}"><code>${esc(c)}</code></button>`).join('') || '<p>Tout est rangé.</p>';
    $(el, '.ne-floors').innerHTML = FLOOR.map(([k, p, n], j) => `<button type="button" class="ne-floor f${j}" data-f="${k}"><b>${n}</b><small>${p}</small><span>${TREE.map(([c], i) => put[i] === k ? `<code>${esc(c)}</code>` : '').join('')}</span></button>`).join('');
  };
  el.addEventListener('click', e => {
    const c = e.target.closest('[data-c]'), f = e.target.closest('[data-f]'); if (won) return;
    if (c) { hand = +c.dataset.c; draw(); fb(el, true, 'Maintenant, choisis l\'étage.'); return; } if (!f) return; if (hand == null) { fb(el, false, 'Prends d\'abord une commande, puis choisis son étage.'); return; }
    const [cmd, k] = TREE[hand]; if (f.dataset.f !== k) { fb(el, false, `<b>Pas là.</b> <code>${esc(cmd)}</code> ${{ g: 'ne dépend d\'aucun protocole : la chaîne de clés est partagée par tout le routeur.', af: 'décrit le comportement de toute la famille d\'adresses, pas d\'une interface ni du choix des chemins.', ai: 'règle ce qui se passe sur une interface : cela se tape dans af-interface.', tb: 'touche au calcul ou au contenu de la table de topologie : direction topology base.' }[k]}`); return; }
    put[hand] = k; hand = null; draw(); if (Object.keys(put).length === TREE.length) { won = true; fb(el, true, '<b>Rangé.</b> Interface : af-interface. Choix des chemins et routes injectées : topology base. Tout le reste : la famille d\'adresses. Et les clés vivent en dehors d\'EIGRP.'); solve(); } else fb(el, true, `Oui. Encore ${TREE.length - Object.keys(put).length}.`);
  });
  draw(); fb(el, true, 'Clique une commande, puis l\'étage où elle se tape. L\'invite de chaque étage est indiquée.');
};

// ================================================================ 5. neKeys : la frise des clés
const DAY = 864e5, T0 = Date.UTC(2026, 9, 1), dm = d => new Date(T0 + d * DAY).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
// clé : [numéro, texte, début, fin] en jours depuis le 1er octobre 2026 ; null = sans limite
const sends = (c, d) => c.filter(k => (k[2] == null || d >= k[2]) && (k[3] == null || d <= k[3])).sort((a, b) => a[0] - b[0])[0] || null;
const hears = (c, k, d) => !!k && c.some(z => z[0] === k[0] && z[1] === k[1] && (z[2] == null || d >= z[2]) && (z[3] == null || d <= z[3]));
W.neKeys = (el, o = {}, solve = () => {}) => rounds(el, [
  { A: [[1, 'Automne', null, 60], [2, 'Hiver', 31, null]], B: [[1, 'Automne', null, 60]], w: 'Jusqu\'au 30 novembre, les deux envoient la clé 1. Le lendemain, va-core passe à la clé 2, que l\'autre n\'a pas : fin du voisinage. Avoir préparé la relève d\'un seul côté ne sert à rien.' },
  { A: [[1, 'Automne', null, 61], [2, 'Hiver', 40, null]], B: [[1, 'Automne', null, 50], [2, 'Hiver', 55, null]], w: 'va-salle n\'a <b>aucune</b> clé valide entre l\'expiration de la 1 et le début de la 2. Quatre jours de trou suffisent : on fait toujours se <b>chevaucher</b> les durées de vie.' },
  { A: [[1, 'Automne', null, 45], [2, 'Hiver', 30, null]], B: [[1, 'Automne', null, 45], [2, 'hiver', 30, null]], w: 'Tant que la clé 1 est valide, elle seule est envoyée (le plus petit numéro valide) : l\'erreur de majuscule dans la clé 2 dort jusqu\'à la bascule. Une rotation se vérifie <b>avant</b> l\'échéance, avec <code>show key chain</code>.' },
], (b, r, done) => {
  const N = 92, ok = d => { const a = sends(r.A, d), z = sends(r.B, d); return !!a && !!z && hears(r.B, a, d) && hears(r.A, z, d); }; let first = 0; while (first < N && ok(first)) first++;
  const bar = k => `<div class="ne-kb"><span>clé ${k[0]} <code>« ${esc(k[1])} »</code></span><i><i style="left:${(k[2] ?? 0) / N * 100}%;width:${((k[3] ?? N) - (k[2] ?? 0)) / N * 100}%"></i><em></em></i></div>`;
  b.innerHTML = `<div class="ne-g"><div class="ne-keys"><div><b>va-core</b>${r.A.map(bar).join('')}</div><div><b>va-salle</b>${r.B.map(bar).join('')}</div></div><label class="ne-rng">Date <b class="ne-v"></b><input type="range" min="0" max="${N - 1}" value="0" aria-label="Date"></label><p class="ne-form" aria-live="polite"></p><button type="button" class="btn ne-ok">C'est ce jour-là que ça casse</button></div>`;
  const inp = $(b, 'input'), paint = () => { const d = +inp.value, a = sends(r.A, d), z = sends(r.B, d); $(b, '.ne-v').textContent = dm(d); $$(b, '.ne-kb em').forEach(x => { x.style.left = d / N * 100 + '%'; }); $(b, '.ne-form').innerHTML = `va-core envoie <b>${a ? 'la clé ' + a[0] : 'rien de valide'}</b> · va-salle envoie <b>${z ? 'la clé ' + z[0] : 'rien de valide'}</b>`; };
  inp.addEventListener('input', paint); paint(); $(b, '.ne-ok').addEventListener('click', () => { if (b.dataset.lock) return; const d = +inp.value; lockAnd(b, d === first, (d === first ? '' : `Premier jour de panne : le <b>${dm(first)}</b>. `) + r.w, done); });
}, solve, 'Chaque barre est la durée de vie d\'une clé, en émission et en réception. Avance la date jusqu\'au premier jour où le voisinage tombe.');

// ================================================================ 6. neWide : le banc des deux métriques
const SPD = [['100 Mb/s', 1e5, 100], ['1 Gb/s', 1e6, 10], ['10 Gb/s', 1e7, 10], ['25 Gb/s', 2.5e7, 10], ['40 Gb/s', 4e7, 10], ['100 Gb/s', 1e8, 10]];
const wideM = s => X.eMetric([1, 0, 1, 0, 0], { bw: s[1], dly: s[1] > 1e6 ? 1e13 / s[1] : s[2] * 1e6 }, true), clasM = s => X.eMetric([1, 0, 1, 0, 0], { bw: s[1], dly: s[2] * 1e6 }, false);
W.neWide = (el, o = {}, solve = () => {}) => {
  const seen = { same: false, diff: false }; let a = 1, b = 0; const seg = w => `<div class="ne-seg" role="group" aria-label="Lien ${w}">${SPD.map((s, i) => `<button type="button" data-w="${w}" data-i="${i}">${s[0]}</button>`).join('')}</div>`;
  el.innerHTML = `<div class="game ne-g"><div class="ne-wl"><b>Lien A</b>${seg('a')}<b>Lien B</b>${seg('b')}</div><div class="ne-tw"><table class="ne-t"><thead><tr><th scope="col">Une interface</th><th scope="col">Classic (32 bits)</th><th scope="col">Wide (topologie)</th><th scope="col">Wide ÷ 128 (table)</th></tr></thead><tbody></tbody></table></div><p class="ne-form" aria-live="polite"></p><ul class="ne-goals"><li data-g="same">Trouve deux liens de débits différents à qui la métrique classique donne exactement le même prix.</li><li data-g="diff">Trouve deux liens à 10 Gb/s ou plus où la métrique étendue respecte le rapport réel des débits : 10 fois plus rapide, 10 fois moins cher.</li></ul><div class="gfb"></div></div>`;
  const draw = () => {
    $$(el, '[data-w]').forEach(x => { const on = +x.dataset.i === (x.dataset.w === 'a' ? a : b); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); const row = (n, s) => `<tr><th scope="row">${n} · ${s[0]}</th><td><code>${fr(clasM(s))}</code></td><td><code>${fr(wideM(s))}</code></td><td><code>${fr(Math.floor(wideM(s) / 128))}</code></td></tr>`; $(el, 'tbody').innerHTML = row('A', SPD[a]) + row('B', SPD[b]);
    const gap = f => { const p = f(SPD[a]), q = f(SPD[b]); return Math.max(p, q) / Math.min(p, q); }, c = gap(clasM), w = gap(wideM); $(el, '.ne-form').innerHTML = a === b ? 'Deux liens identiques : choisis deux débits différents.' : `Rapport entre les deux liens : classic <b>× ${c.toFixed(2).replace('.', ',')}</b>, wide <b>× ${w.toFixed(2).replace('.', ',')}</b>`;
    if (a !== b && c === 1) seen.same = true; if (a !== b && Math.min(SPD[a][1], SPD[b][1]) >= 1e7 && w > 9.5) seen.diff = true; $$(el, '[data-g]').forEach(x => x.classList.toggle('y', seen[x.dataset.g])); if (seen.same && seen.diff) { fb(el, true, '<b>Vu.</b> En classic, le délai reste bloqué à 10 µs et la part du débit s\'arrondit à zéro : tout se ressemble. En wide, débit et délai continuent de baisser avec la vitesse.'); solve(); }
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-w]'); if (!t) return; if (t.dataset.w === 'a') a = +t.dataset.i; else b = +t.dataset.i; draw(); }); draw(); fb(el, true, 'Change les deux débits et observe les rapports.');
};

// ================================================================ 7. neSay : qui entend quoi ? split horizon et stub sur un hub
W.neSay = (el, o = {}, solve = () => {}) => rounds(el, [
  { t: 'HUB apprend 10.41.30.0/24 de PISCINE, par Gi0/0/0. Split horizon est actif (réglage d\'usine).', tag: 'split horizon : oui', a: ['core2'], w: 'Une route n\'est jamais ré-annoncée par l\'interface qui a servi à l\'apprendre. PATIN et TENNIS sont derrière cette même interface : ils n\'entendent rien. CORE2, sur Gi0/0/1, est servi.' },
  { t: 'Même route, mais tu as tapé <code>no ip split-horizon eigrp 100</code> sur Gi0/0/0.', tag: 'split horizon : non', a: ['patin', 'tennis', 'core2'], w: 'HUB ré-annonce maintenant par Gi0/0/0. PISCINE reçoit aussi sa propre route en écho, mais plus chère : la condition de faisabilité la refuse, pas de boucle.' },
  { t: 'HUB est <code>eigrp stub connected summary</code>. Split horizon est désactivé sur Gi0/0/0.', tag: 'HUB est stub', a: [], w: 'Un stub n\'annonce que ce qui lui appartient. La route de PISCINE est <b>apprise</b> : elle ne sort par aucune interface, split horizon ou pas. Un hub stub n\'est plus un hub.' },
  { t: 'HUB annonce son propre LAN, 10.41.10.0/24 (Gi0/0/3, connecté). Split horizon est actif partout.', tag: 'route connectée', a: ['piscine', 'patin', 'tennis', 'core2'], w: 'Le LAN est connecté sur une autre interface : tout le monde l\'entend. Split horizon ne regarde que l\'interface par laquelle le réseau est joint.' },
], (b, r, done) => {
  const P = { piscine: [90, 190, 'PISCINE'], patin: [230, 215, 'PATIN'], tennis: [370, 190, 'TENNIS'], core2: [560, 110, 'CORE2'] }, on = new Set();
  b.innerHTML = `<div class="ne-g"><p>${r.t}</p><div class="ne-fig ne-hub"><svg viewBox="0 0 640 250" role="group" aria-label="HUB et ses quatre voisins"><path class="ln" d="M230 60L230 120M230 120L90 175M230 120L230 200M230 120L370 175M270 55L520 100"/><rect class="bk" x="180" y="30" width="100" height="42" rx="10"/><text x="230" y="56">HUB</text><text x="244" y="100" class="mo" style="text-anchor:start">Gi0/0/0</text><text x="380" y="62" class="mo">Gi0/0/1</text><text x="96" y="52" class="sm">${esc(r.tag)}</text>${Object.entries(P).map(([k, [x, y, n]]) => `<g class="ne-n" data-k="${k}" tabindex="0" role="checkbox" aria-checked="false" aria-label="${n}"><rect x="${x - 54}" y="${y - 20}" width="108" height="42" rx="10"/><text x="${x}" y="${y + 6}">${n}</text></g>`).join('')}</svg></div><button type="button" class="btn ne-ok">Valider</button></div>`;
  const flip = g => { if (b.dataset.lock) return; const k = g.dataset.k, v = !on.has(k); if (v) on.add(k); else on.delete(k); g.classList.toggle('on', v); g.setAttribute('aria-checked', v); };
  b.addEventListener('click', e => { const g = e.target.closest('[data-k]'); if (g) flip(g); }); b.addEventListener('keydown', e => { const g = e.target.closest('[data-k]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flip(g); } });
  $(b, '.ne-ok').addEventListener('click', () => { if (b.dataset.lock) return; const ok = Object.keys(P).every(k => on.has(k) === r.a.includes(k) || (k === 'piscine' && r.a.length === 3)); $$(b, '[data-k]').forEach(g => g.classList.add(r.a.includes(g.dataset.k) ? 'right' : 'off')); lockAnd(b, ok, r.w, done); });
}, solve, 'Clique les voisins à qui HUB annonce cette route (aucun, si c\'est la réponse), puis valide.');

// ================================================================ 8. neQuery : borner la question
W.neQuery = (el, o = {}, solve = () => {}) => {
  const N = { arena: [70, 120, 'ARENA'], core: [200, 120, 'CORE'], ouest: [340, 120, 'OUEST'], est: [250, 225, 'EST'], refuge: [500, 45, 'REFUGE'], gite: [500, 125, 'GÎTE'], chalet: [500, 205, 'CHALET'] }, E = [['arena', 'core'], ['core', 'ouest'], ['core', 'est'], ['ouest', 'refuge'], ['ouest', 'gite'], ['ouest', 'chalet']];
  const LEAF = ['refuge', 'gite', 'chalet', 'est'], stub = new Set(); let sum = false, busy = false, runs = 0;
  el.innerHTML = `<div class="game ne-g"><div class="ne-fig"><svg viewBox="0 0 600 260" role="img" aria-label="Propagation des Query depuis ARENA"></svg></div><div class="ne-ctl"><span>eigrp stub sur :</span>${LEAF.map(k => `<button type="button" class="ne-chip" data-s="${k}" aria-pressed="false">${N[k][2]}</button>`).join('')}<button type="button" class="ne-chip" data-sum aria-pressed="false">résumé de CORE vers OUEST</button></div><p class="ne-form" aria-live="polite">Aucune coupure simulée.</p><button type="button" class="btn ne-cut">Couper le LAN d'ARENA</button><div class="gfb"></div></div>`;
  const spread = () => { const waves = [['arena']], got = new Set(['arena']); let edges = []; for (;;) { const nx = [], ed = []; for (const n of waves[waves.length - 1]) { if (n !== 'arena' && (n === 'ouest' && sum)) continue; for (const [p, q] of E) { const m = p === n ? q : q === n ? p : null; if (!m || got.has(m) || stub.has(m)) continue; got.add(m); nx.push(m); ed.push(p + q); } } if (!nx.length) break; waves.push(nx); edges.push(ed); } return { waves, edges, got }; };
  const draw = (st = {}, hot = new Set()) => { $(el, 'svg').innerHTML = E.map(([a, b]) => `<path class="ln${hot.has(a + b) ? ' hi' : ''}${b === 'refuge' ? ' wa' : ''}" d="M${N[a][0]} ${N[a][1]}L${N[b][0]} ${N[b][1]}"/>`).join('') + Object.entries(N).map(([k, [x, y, n]]) => `<g class="ne-node ${st[k] || ''}"><rect x="${x - 48}" y="${y - 19}" width="96" height="38" rx="10"/><text x="${x}" y="${y + 5}">${n}</text>${stub.has(k) ? `<text x="${x}" y="${y + 33}" class="sm">stub</text>` : ''}</g>`).join('') + `<text x="350" y="60" class="sm">radio qui perd les réponses</text>${sum ? '<text x="270" y="92" class="sm">résumé</text>' : ''}`; };
  const cut = () => {
    if (busy) return; busy = true; runs++; const { waves, edges, got } = spread(), st = {}, hot = new Set(); let i = 0;
    const end = () => { busy = false; const asked = got.size - 1, sia = got.has('refuge'); if (sia) { for (const k of ['refuge', 'ouest', 'core', 'arena']) st[k] = 'ko'; } else got.forEach(k => { st[k] = 'ok'; }); draw(st, hot); $(el, '.ne-form').innerHTML = `Routeurs interrogés : <b>${asked}</b> sur 6 · ${sia ? '<b>stuck in active</b> : la réponse de REFUGE n\'arrive pas' : 'toutes les réponses sont revenues'}`; if (sia) fb(el, false, 'ARENA attend CORE, qui attend OUEST, qui attend REFUGE. Au bout de trois minutes, OUEST réinitialise REFUGE. Que changer pour qu\'on ne lui pose plus la question ?'); else if (asked > 2) fb(el, true, `Plus de blocage, mais ${asked} routeurs travaillent encore pour un LAN qui ne les regarde pas. Vise 2 au plus.`); else { fb(el, true, '<b>Bien borné.</b> Les stubs ne reçoivent aucune Query. OUEST, qui ne connaît que le résumé, répond aussitôt « préfixe inconnu ».'); solve(); } };
    const step = () => { for (const k of waves[i]) st[k] = 'ask'; if (i) edges[i - 1].forEach(e => hot.add(e)); draw(st, hot); if (++i < waves.length) setTimeout(step, K.reduce() ? 30 : 480); else setTimeout(end, K.reduce() ? 30 : 600); }; step();
  };
  el.addEventListener('click', e => { const t = e.target.closest('button'); if (!t || busy) return; if (t.dataset.s) { const k = t.dataset.s; if (stub.has(k)) stub.delete(k); else stub.add(k); t.classList.toggle('on', stub.has(k)); t.setAttribute('aria-pressed', stub.has(k)); draw(); } else if (t.dataset.sum != null) { sum = !sum; t.classList.toggle('on', sum); t.setAttribute('aria-pressed', sum); draw(); } else if (t.classList.contains('ne-cut')) cut(); });
  draw(); fb(el, true, 'Coupe d\'abord le LAN sans rien changer, et regarde jusqu\'où va la question.');
};

// ================================================================ 9. neFeas : le verdict de DUAL, en métriques étendues
const ROLES = [['S', 'Successor'], ['F', 'Feasible successor'], ['N', 'Ni l\'un ni l\'autre']];
W.neFeas = (el, o = {}, solve = () => {}) => rounds(el, [
  { v: [['va-sud', 3604480, 1966080], ['va-nord', 2621440, 1966080], ['va-radio', 8519680, 1966080]], w: 'FD = 2 621 440, par va-nord. Les deux autres annoncent 1 966 080, plus petit : tous deux sont des secours prouvés sans boucle, même la radio, trois fois plus chère.' },
  { v: [['va-sud', 3604480, 1966080], ['va-nord', 134348800, 133693440], ['va-radio', 8519680, 1966080]], w: 'Un <code>delay</code> oublié chez va-nord gonfle ce qu\'il <b>annonce</b>. Résultat : il n\'est plus ni meilleur chemin, ni secours. Le défaut se répare chez lui, pas ici.' },
  { v: [['va-nord', 2621440, 1966080], ['va-sud', 15073280, 14417920], ['va-radio', 8519680, 2621440]], w: 'va-sud annonce 14 millions : refusé. va-radio annonce exactement la FD : la condition est <b>strictement</b> inférieur, refusé aussi. Aucun secours : si va-nord tombe, la route passe en Active.' },
], (b, r, done) => {
  const fd = Math.min(...r.v.map(x => x[1])), truth = r.v.map(([, m, rd]) => m === fd ? 'S' : rd < fd ? 'F' : 'N'), pick = r.v.map(() => null);
  b.innerHTML = `<div class="ne-g"><div class="ne-feas">${r.v.map(([n, m, rd], j) => `<div class="ne-fr"><div><b>${n}</b><code>(${m}/${rd})</code></div><div class="ne-seg" role="group" aria-label="Rôle de ${n}">${ROLES.map(([k, l]) => `<button type="button" data-j="${j}" data-k="${k}" aria-pressed="false">${l}</button>`).join('')}</div></div>`).join('')}</div><button type="button" class="btn ne-ok">Valider</button></div>`;
  b.addEventListener('click', e => {
    if (b.dataset.lock) return; const t = e.target.closest('button'); if (!t) return; if (t.dataset.k) { const j = +t.dataset.j; pick[j] = t.dataset.k; $$(b, `[data-j="${j}"]`).forEach(x => { x.classList.toggle('on', x === t); x.setAttribute('aria-pressed', x === t); }); return; }
    if (!t.classList.contains('ne-ok')) return; if (pick.includes(null)) { fb(el, false, 'Donne un rôle à chaque voisin avant de valider.'); return; } truth.forEach((k, j) => $(b, `[data-j="${j}"][data-k="${k}"]`).classList.add('right')); lockAnd(b, pick.every((p, j) => p === truth[j]), r.w, done);
  });
}, solve, 'Entre parenthèses : métrique totale / reported distance. Cherche la FD, puis applique la condition.');

// ================================================================ 10. neDual : la seconde qui suit la panne
// v = [voisin, métrique, RD] ; cut = voisin perdu, ou [voisin, nouvelle métrique, nouvelle RD] ; la réponse est calculée
const REACT = ['Bascule immédiate, sans rien demander', 'La route passe en Active, des Query partent', 'Rien ne change pour ce réseau'];
W.neDual = (el, o = {}, solve = () => {}) => rounds(el, [
  { v: [['va-nord', 2621440, 1966080], ['va-sud', 3604480, 1966080]], cut: 'va-nord', t: 'Une pelleteuse coupe la fibre de <b>va-nord</b>.', w: 'va-sud offre la plus petite métrique restante, et il était feasible successor : preuve déjà faite, chemin déjà connu. La bascule est locale, sans un paquet échangé pour décider.' },
  { v: [['va-nord', 2621440, 1966080], ['va-sud', 5242880, 2949120]], cut: 'va-nord', t: 'La même fibre tombe. Mais regarde ce que <b>va-sud</b> annonce.', w: 'RD 2949120, supérieure à la FD de 2621440 : va-sud n\'a jamais été un secours prouvé. Il est peut-être excellent, mais il faut le lui <b>demander</b>. Il répondra vite, et la route repassera en Passive.' },
  { v: [['va-nord', 2621440, 1966080], ['va-sud', 3604480, 1966080]], cut: 'va-sud', t: 'C\'est <b>va-sud</b>, le secours, qui tombe.', w: 'Le successor n\'a pas bougé : aucun calcul, aucune Query. Seule la ligne de secours disparaît de la topologie. C\'est aussi le moment où personne ne remarque qu\'il n\'y a plus de filet.' },
  { v: [['va-nord', 2621440, 1966080], ['va-sud', 3604480, 1966080], ['va-radio', 8519680, 1966080]], cut: ['va-nord', 134348800, 133693440], t: '<b>va-nord</b> reste là, mais annonce soudain un délai énorme : (134348800/133693440).', w: 'Le successor devient mauvais sans tomber. DUAL prend le moins cher des chemins, désormais va-sud, et vérifie que sa RD est inférieure à la FD : c\'est le cas, il l\'emporte. S\'il avait échoué, la route serait passée en Active, même avec va-radio faisable. va-nord, lui, échoue désormais à la condition.' },
], (b, r, done) => {
  const fd = Math.min(...r.v.map(x => x[1])), lost = Array.isArray(r.cut) ? r.cut[0] : r.cut, after = r.v.map(x => x[0] !== lost ? x : Array.isArray(r.cut) ? r.cut : null).filter(Boolean), was = r.v.find(x => x[1] === fd)[0];
  const a = was !== lost ? 2 : after.some(x => x[2] < fd && x[1] === Math.min(...after.map(y => y[1]))) ? 0 : 1, row = (x, dead) => `<tr${dead ? ' class="ne-dead"' : ''}><th scope="row">${x[0]}</th><td><code>${x[1]}</code></td><td><code>${x[2]}</code></td><td>${dead ? 'perdu' : x[1] === fd ? 'successor' : x[2] < fd ? 'feasible successor' : 'non faisable'}</td></tr>`;
  b.innerHTML = `<div class="ne-g"><div class="ne-tw"><table class="ne-t"><thead><tr><th scope="col">Voisin</th><th scope="col">Métrique</th><th scope="col">RD</th><th scope="col">Rôle</th></tr></thead><tbody>${r.v.map(x => row(x)).join('')}</tbody></table></div><p>${r.t} Que fait le routeur dans la seconde ?</p><div class="ne-opts">${REACT.map((t, j) => `<button type="button" class="opt" data-j="${j}">${t}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; const j = +t.dataset.j; $(b, 'tbody').innerHTML = r.v.map(x => x[0] === lost ? (Array.isArray(r.cut) ? row(r.cut) : row(x, true)) : row(x)).join(''); $$(b, '[data-j]').forEach((x, i) => { if (i === a) x.classList.add('right'); else if (i === j) x.classList.add('wrong'); }); lockAnd(b, j === a, r.w, done); });
}, solve, 'FD avant l\'événement : la plus petite métrique du tableau.');
})(typeof window !== 'undefined' ? window : globalThis);
