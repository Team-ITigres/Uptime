/* Uptime · CISSP domaine 2 (Asset Security) — mini-jeux propres au cours, contrat (el, opts, solve). Styles : .pi-g-* dans course.css.
   Toutes les vérifications comparent des index ou des nombres, jamais un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, { fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const box = (el, cls, html) => { el.innerHTML = `<div class="game rounds pi-g ${cls}">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstChild; };

// ===================================================================== 1. Le puzzle : des informations anodines qui, réunies, ne le sont plus
const PIECES = [['Le quai C est fermé au public les soirs de match', 'q'], ['Le menu de la buvette nord', ''], ['L\'agent du quai C prend sa pause à 20 h 15', 'p'], ['Le nombre de sièges par tribune', ''], ['La caméra 7 ne voit pas le bas de l\'escalier', 'v'], ['La couleur du nouveau tapis du hall', '']];
W.piPuzzle = (el, o = {}, solve = () => {}) => {
  const on = new Set(); let won = false;
  const g = box(el, 'pi-g-puz', `<div class="pi-g-pieces">${PIECES.map((p, i) => `<button type="button" class="opt" data-i="${i}" aria-pressed="false"><span>${esc(p[0])}</span><b>Interne</b></button>`).join('')}</div><div class="pi-g-sum"><span>Ce que sait celui qui a tout lu</span><svg viewBox="0 0 320 130" aria-hidden="true"><path class="w" d="M10 10h300v110H10zM110 10v60M210 50v70"/><path class="door" d="M210 80v26"/><g class="q"><text x="222" y="100">quai C</text></g><g class="p"><circle cx="232" cy="72" r="8"/><text x="246" y="77">20 h 15</text></g><g class="v"><path d="M120 24l70 34v-50z"/><text x="22" y="112">angle mort</text></g><path class="route" d="M300 112H220M205 95l-50 5-60-20"/></svg><strong></strong></div>`);
  const draw = () => {
    const k = new Set([...on].map(i => PIECES[i][1]).filter(Boolean)), S = $(g, '.pi-g-sum'); ['q', 'p', 'v'].forEach(c => S.classList.toggle('h' + c, k.has(c))); S.classList.toggle('all', k.size === 3);
    g.querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-pressed', String(on.has(+b.dataset.i))));
    $(g, 'strong').textContent = k.size === 3 ? 'Restreint' : k.size === 2 ? 'Confidentiel' : 'Interne';
    if (k.size === 3 && on.size === 3) { fb(g, true, '<b>Trois phrases banales, un plan d\'intrusion.</b> C\'est l\'agrégation (<i lang="en">aggregation</i>) : l\'ensemble vaut plus que ses parties. Une base, un dossier ou un tableau de bord se classe donc pour ce qu\'il permet de comprendre une fois réuni.'); if (!won) { won = true; solve(); } }
    else if (k.size === 3) fb(g, false, 'Le plan est là, mais tu as gardé une phrase inutile. Retire ce qui n\'aide pas un intrus.');
    else fb(g, true, on.size ? `${on.size} phrase${on.size > 1 ? 's' : ''} réunie${on.size > 1 ? 's' : ''}. Que manque-t-il pour entrer sans être vu ?` : 'Chaque phrase, seule, est au niveau Interne. Réunis-en trois pour faire basculer le niveau.');
  };
  g.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; const i = +b.dataset.i; if (on.has(i)) on.delete(i); else on.add(i); draw(); });
  draw();
};

// ===================================================================== 2. Trop de rouge : la surclassification use l'attention (modèle volontairement simplifié)
W.piTrop = (el, o = {}, solve = () => {}) => {
  let seenHi = false, won = false; const N = 120, REAL = 12;
  const g = box(el, 'pi-g-trop', `<label class="wl"><span class="pi-g-val"></span><input type="range" min="0" max="100" step="5" value="10"></label><div class="pi-g-docs" aria-hidden="true"></div><div class="pi-g-bars"><div><span>Vrais secrets bien étiquetés</span><i><i class="a"></i></i><b class="na"></b></div><div><span>Attention portée à une étiquette rouge</span><i><i class="b"></i></i><b class="nb"></b></div><div><span>Vrais secrets réellement protégés</span><i><i class="c"></i></i><b class="nc"></b></div></div>`), R = $(g, 'input');
  const draw = () => {
    const v = +R.value, red = Math.round(N * v / 100), good = Math.min(REAL, Math.round(REAL * Math.min(1, v / 10))), att = red ? Math.max(.08, Math.min(1, REAL / Math.max(red, REAL))) : 1, prot = Math.round(good / REAL * att * 100);
    $(g, '.pi-g-val').innerHTML = `Documents marqués « Restreint » : <b>${v} %</b>`; $(g, '.pi-g-docs').innerHTML = Array.from({ length: N }, (_, i) => { const real = i % 10 === 4; const k = (i * 47) % N; return `<i class="${real ? 's' : ''} ${real ? (good > Math.floor(i / 10) ? 'r' : '') : k < (red - good) * 1.11 ? 'r' : ''}"></i>`; }).join('');
    [['a', good / REAL * 100, `${good} / ${REAL}`], ['b', att * 100, Math.round(att * 100) + ' %'], ['c', prot, prot + ' %']].forEach(([c, w, t]) => { $(g, '.' + c).style.width = w + '%'; $(g, '.n' + c).textContent = t; });
    if (v >= 60) seenHi = true;
    if (seenHi && v === 10) { fb(g, true, '<b>Dix pour cent, pas plus.</b> Ce modèle est simplifié, mais l\'effet est réel : quand tout est rouge, plus rien ne l\'est. Surclasser coûte aussi cher que sous-classer, simplement plus lentement.'); if (!won) { won = true; solve(); } }
    else if (v < 10) fb(g, false, 'Des secrets circulent sans étiquette. Personne ne sait qu\'il faut s\'en méfier.');
    else fb(g, !seenHi, seenHi ? 'Tous les secrets sont marqués, et noyés. Reviens vers le réglage qui protège le mieux.' : 'Les points cerclés sont les vrais secrets. Pousse le curseur au-delà de 60 %, comme un service trop prudent.');
  };
  R.addEventListener('input', draw); draw();
};

// ===================================================================== 3. Le compteur : même durée, trois points de départ
// opts.cases = [{ t, starts: [[libellé, décalage en mois]], n: [min, max], good, max, need, risk, w }] ; besoin et risque comptés depuis le bon départ
W.piCompteur = (el, o = {}, solve = () => {}) => {
  const C = o.cases || []; let i = 0, s = 0;
  const g = box(el, 'pi-g-cpt', '<div class="rhead"><span class="rn"></span></div><b class="pi-g-t"></b><div class="pi-seg pi-g-st" role="group" aria-label="Point de départ"></div><label class="wl"><span class="pi-g-val"></span><input type="range" min="0" step="1"></label><svg class="pi-g-line" viewBox="0 0 640 96" aria-hidden="true"></svg><div class="pi-g-row"><button type="button" class="btn pi-g-ok">Valider cette règle</button><button type="button" class="btn pi-g-nx" hidden>Suivant</button></div>'), R = $(g, 'input');
  const lab = m => m < 24 ? `${m} mois` : `${Math.floor(m / 12)} ans${m % 12 ? ` et ${m % 12} mois` : ''}`;
  const draw = () => { const c = C[i], x = m => 20 + Math.max(0, Math.min(600, (m + c.pad) / (c.max + c.pad) * 600)), v = +R.value, d = c.starts[s][1];
    $(g, '.pi-g-val').innerHTML = `Durée : <b>${lab(v)}</b>`; $(g, '.pi-g-st').innerHTML = c.starts.map((q, k) => `<button type="button" data-s="${k}" class="${k === s ? 'on' : ''}" aria-pressed="${k === s}">${esc(q[0])}</button>`).join('');
    $(g, '.pi-g-line').innerHTML = `<path class="ax" d="M20 58h600"/><rect class="keep" x="${x(d)}" y="44" width="${Math.max(2, x(d + v) - x(d))}" height="28" rx="6"/><path class="need" d="M${x(c.need)} 30v46"/><text x="${x(c.need)}" y="20" text-anchor="middle">${esc(c.needT)}</text><path class="risk" d="M${x(c.risk)} 40v36"/><text class="r" x="${x(c.risk)}" y="92" text-anchor="middle">${esc(c.riskT)}</text>`; };
  const show = () => { const c = C[i]; s = c.first || 0; R.max = c.max; R.value = c.from; R.disabled = false; $(g, '.rn').textContent = `Dossier ${i + 1} / ${C.length}`; $(g, '.pi-g-t').textContent = c.t; $(g, '.pi-g-ok').hidden = false; $(g, '.pi-g-nx').hidden = true; draw(); fb(g, true, 'La barre doit couvrir le besoin, et s\'arrêter avant le risque.'); };
  R.addEventListener('input', draw);
  g.addEventListener('click', e => {
    const b = e.target.closest('[data-s]'); if (b && !R.disabled) { s = +b.dataset.s; draw(); const n = $(g, `[data-s="${s}"]`); if (n) n.focus({ preventScroll: true }); return; }
    if (e.target.closest('.pi-g-ok')) { const c = C[i], end = c.starts[s][1] + +R.value; if (c.starts[s][2]) return fb(g, false, c.starts[s][2]); if (end < c.need) return fb(g, false, 'La donnée disparaît avant le jour où l\'on en a besoin.'); if (end >= c.risk) return fb(g, false, 'La donnée est encore là le jour où elle ne sert plus qu\'à nuire.'); R.disabled = true; $(g, '.pi-g-ok').hidden = true; fb(g, true, `<b>La règle tient.</b> ${c.w}`); if (i < C.length - 1) { $(g, '.pi-g-nx').hidden = false; $(g, '.pi-g-nx').focus({ preventScroll: true }); } else solve(); }
    if (e.target.closest('.pi-g-nx')) { i++; show(); }
  });
  show();
};

// ===================================================================== 4. Ce qui reste : supprimer, formater, réécrire, purger, sur deux supports
const RACT = [['del', 'Supprimer, vider la corbeille'], ['fmt', 'Formater'], ['ow', 'Réécrire tout l\'espace visible'], ['san', 'Commande sanitize']];
W.piReste = (el, o = {}, solve = () => {}) => {
  const D = { hdd: { n: 'Disque mécanique', h: 2, a: '' }, ssd: { n: 'SSD', h: 10, a: '' } }; let cur = 'hdd', tried = new Set(), won = false;
  const g = box(el, 'pi-g-rem', '<div class="pi-seg pi-g-md" role="group" aria-label="Support"></div><div class="pi-g-two"><div class="pi-g-blk"></div><div class="pi-g-legend"><p><i class="d"></i> donnée encore présente</p><p><i class="z"></i> bloc effacé</p><p><i class="f"></i> oublié par le système, mais présent</p></div></div><div class="pi-g-acts"></div>');
  const cells = m => { const a = D[m].a, V = 60, H = D[m].h; const st = (k, hid) => !a ? 'd' : a === 'del' || a === 'fmt' ? 'f' : a === 'ow' ? (hid ? 'f' : 'z') : 'z'; return Array.from({ length: V }, (_, k) => `<i class="${st(k, false)}"></i>`).join('') + `<span>zone de réserve, invisible du système</span>` + Array.from({ length: H }, (_, k) => `<i class="${st(k, true)}"></i>`).join(''); };
  const left = m => { const a = D[m].a; return !a || a === 'del' || a === 'fmt' ? 60 + D[m].h : a === 'ow' ? D[m].h : 0; };
  const draw = () => {
    $(g, '.pi-g-md').innerHTML = Object.keys(D).map(m => `<button type="button" data-m="${m}" class="${m === cur ? 'on' : ''}" aria-pressed="${m === cur}">${D[m].n}${left(m) === 0 ? ' ✓' : ''}</button>`).join(''); $(g, '.pi-g-blk').innerHTML = cells(cur); $(g, '.pi-g-acts').innerHTML = RACT.map(([k, l]) => `<button type="button" class="opt" data-k="${k}"><span>${l}</span></button>`).join('');
    const a = D[cur].a, n = left(cur);
    if (!left('hdd') && !left('ssd') && tried.has('ow')) { fb(g, true, '<b>Rien ne reste, sur aucun des deux.</b> Supprimer n\'efface que l\'index. Réécrire traite ce que le système voit. Purger demande au support lui-même de tout effacer, réserve comprise.'); if (!won) { won = true; solve(); } }
    else if (!a) fb(g, true, 'Ce support contient des fiches sanitaires. Essaie les actions, de la plus douce à la plus forte, sur les deux supports.');
    else if (a === 'del' || a === 'fmt') fb(g, false, `<b>${n} blocs sur ${60 + D[cur].h} sont encore là.</b> Seule la table des matières a disparu. Le livre est intact.`);
    else if (a === 'ow') fb(g, false, cur === 'ssd' ? `<b>${n} blocs restent dans la réserve.</b> Un SSD déplace sans cesse ses données pour s'user également. Le système ne peut pas désigner ces blocs, donc il ne peut pas les réécrire.` : `<b>${n} secteurs mis de côté par le disque restent.</b> Souvent acceptable pour un réemploi interne, insuffisant pour une sortie.`);
    else fb(g, true, tried.has('ow') ? '<b>Ce support est purgé.</b> Passe à l\'autre.' : '<b>Ce support est purgé.</b> Essaie aussi la réécriture, pour voir la différence.');
  };
  g.addEventListener('click', e => { const m = e.target.closest('[data-m]'); if (m) { cur = m.dataset.m; draw(); return; } const k = e.target.closest('[data-k]'); if (k) { const a = k.dataset.k; tried.add(a); const rank = ['', 'del', 'fmt', 'ow', 'san']; if (rank.indexOf(a) >= rank.indexOf(D[cur].a)) D[cur].a = a; draw(); const n = $(g, `[data-k="${a}"]`); if (n) n.focus({ preventScroll: true }); } });
  draw();
};

// ===================================================================== 5. La clé et le coffre : quand l'effacement cryptographique vaut-il une purge ?
W.piCle = (el, o = {}, solve = () => {}) => {
  let on = 30, copy = true, bits = 0, done = false; const FIRST = 12;
  const g = box(el, 'pi-g-cle', `<svg viewBox="0 0 640 110" aria-hidden="true"></svg><label class="wl"><span class="pi-g-val"></span><input type="range" min="0" max="48" value="30"></label><label class="pi-g-c"><input type="checkbox" checked><span>Une copie de la clé dort dans l'annuaire de l'entreprise</span></label><div class="pi-seg pi-g-al" role="group" aria-label="Force du chiffrement"></div><div class="pi-g-row"><button type="button" class="btn pi-g-kill">Détruire la clé</button></div>`), R = $(g, 'input[type=range]'), C = $(g, 'input[type=checkbox]');
  const AL = ['Algorithme maison', 'AES, 128 bits ou plus'];
  const draw = m => { const x = v => 30 + v * 12; $(g, 'svg').innerHTML = `<path class="ax" d="M30 60h580"/><rect class="clr" x="${x(FIRST)}" y="46" width="${Math.max(0, x(on) - x(FIRST))}" height="28" rx="4"/><rect class="enc" x="${Math.max(x(FIRST), x(on))}" y="46" width="${x(48) - Math.max(x(FIRST), x(on))}" height="28" rx="4"/><path class="k" d="M${x(on)} 34v50"/><text x="${x(on)}" y="26" text-anchor="middle">chiffrement activé</text><path class="f" d="M${x(FIRST)} 40v40"/><text x="${x(FIRST)}" y="100" text-anchor="middle">première donnée sensible</text>`;
    $(g, '.pi-g-val').innerHTML = `Le chiffrement est activé ${on < FIRST ? `<b>${FIRST - on} jours avant</b> la première donnée` : on === FIRST ? '<b>le même jour</b> que la première donnée' : `<b>${on - FIRST} jours après</b> la première donnée`}`; $(g, '.pi-g-al').innerHTML = AL.map((t, k) => `<button type="button" data-b="${k}" class="${k === bits ? 'on' : ''}" aria-pressed="${k === bits}">${t}</button>`).join(''); if (m !== 0) fb(g, true, 'Règle les trois conditions, puis détruis la clé. Que pourra-t-on encore lire ?'); };
  R.addEventListener('input', () => { on = +R.value; draw(); }); C.addEventListener('change', () => { copy = C.checked; draw(); });
  g.addEventListener('click', e => { const b = e.target.closest('[data-b]'); if (b) { bits = +b.dataset.b; draw(); return; }
    if (e.target.closest('.pi-g-kill')) { if (on >= FIRST) return fb(g, false, '<b>Des pages en clair remontent.</b> Elles ont été écrites avant le chiffrement et dorment dans la réserve du support. Détruire la clé n\'y change rien.'); if (copy) return fb(g, false, '<b>La clé est revenue.</b> Quelqu\'un l\'a retrouvée dans l\'annuaire. Une clé détruite l\'est partout, copies de secours comprises.'); if (!bits) return fb(g, false, '<b>Le code a cédé en une nuit.</b> Tout repose désormais sur la solidité du chiffrement. Le guide demande au moins 128 bits de sécurité.'); fb(g, true, '<b>Il ne reste que du bruit.</b> Rien n\'a été écrit en clair, la clé n\'existe plus nulle part, et le chiffrement est solide. Trois conditions, et une purge en une seconde.'); if (!done) { done = true; solve(); } } });
  draw();
};

// ===================================================================== 6. Le filtre : régler une règle DLP entre fuites et blocages inutiles
const MAILS = [['Contrat Brasserie du Lac', 1, 'E'], ['« Le menu n\'a rien de confidentiel ! »', 0, 'M'], ['Bulletin de paie de Marc', 1, 'EP'], ['Horaires du gymnase', 0, ''], ['Budget 2028, renommé « recette de gâteau »', 1, 'E'], ['RIB du club, pour une facture', 0, 'P'], ['Fiches sanitaires', 1, 'EMP'], ['Appel d\'offres : « document non confidentiel »', 0, 'M'], ['Plan des rondes', 1, 'EM'], ['Affiche du match', 0, '']];
W.piFiltre = (el, o = {}, solve = () => {}) => {
  let c = 'M', won = false; const tried = new Set(['M']);
  const g = box(el, 'pi-g-fil', '<div class="pi-seg pi-g-cr" role="group" aria-label="Critère de reconnaissance"></div><ul class="pi-g-mails"></ul><div class="pi-g-bars"><div><span>Fuites</span><b class="nl"></b></div><div><span>Blocages inutiles</span><b class="nb"></b></div></div>');
  const CR = [['M', 'Mot « confidentiel »'], ['P', 'Motif : IBAN, sécurité sociale'], ['E', 'Étiquette Confidentiel ou plus']];
  const draw = () => { let l = 0, b = 0; $(g, '.pi-g-cr').innerHTML = CR.map(([k, t]) => `<button type="button" data-c="${k}" class="${k === c ? 'on' : ''}" aria-pressed="${k === c}">${t}</button>`).join('');
    $(g, '.pi-g-mails').innerHTML = MAILS.map(([t, s, m]) => { const hit = m.includes(c); if (s && !hit) l++; if (!s && hit) b++; return `<li class="${s === (hit ? 1 : 0) ? 'ok' : s ? 'leak' : 'over'}"><span>${esc(t)}</span><b>${hit ? (s ? 'arrêté' : 'arrêté à tort') : s ? 'parti' : 'envoyé'}</b></li>`; }).join(''); $(g, '.nl').textContent = l; $(g, '.nb').textContent = b;
    if (tried.size === 3 && c === 'E') { fb(g, true, '<b>Aucune fuite, aucun blocage inutile.</b> L\'étiquette porte la décision du propriétaire, alors que le mot et le motif la devinent. Une DLP vaut donc ce que vaut la classification derrière elle.'); if (!won) { won = true; solve(); } } else fb(g, false, `${l} fuite${l > 1 ? 's' : ''}, ${b} blocage${b > 1 ? 's' : ''} inutile${b > 1 ? 's' : ''}. ${c === 'M' ? 'Le mot est absent des vrais secrets, et présent dans un menu.' : c === 'P' ? 'Le motif voit les numéros. Un contrat ou un plan n\'en contient pas.' : 'Bon résultat. Essaie les autres critères pour comparer.'}`); };
  g.addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; c = b.dataset.c; tried.add(c); draw(); const n = $(g, `[data-c="${c}"]`); if (n) n.focus({ preventScroll: true }); });
  draw();
};

// ===================================================================== 7. Le dossier du décideur : des pièces toujours visibles, puis des décisions liées
// opts.docs = [{ k, t, lines }] ; opts.rounds = [{ q, o, a, w }]
W.piDossier = (el, o = {}, solve = () => {}) => {
  el.innerHTML = `<div class="pi-g pi-g-dos"><div class="pi-g-docs4">${(o.docs || []).map(d => `<article><small>${esc(d.k)}</small><h4>${esc(d.t)}</h4>${d.lines.map((l, i) => `<p><b>${i + 1}.</b> ${l}</p>`).join('')}</article>`).join('')}</div><div class="pi-g-q"></div></div>`;
  K.rounds($(el, '.pi-g-q'), o.rounds || [], (b, r, done) => {
    b.innerHTML = `<div class="pickq">${r.q}</div><div class="pickopts">${r.o.map((x, j) => `<button type="button" class="opt" data-j="${j}">${x}</button>`).join('')}</div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, r.w); });
  }, solve, o.intro || 'Relis les pièces avant chaque décision.');
};
})(typeof window !== 'undefined' ? window : globalThis);
