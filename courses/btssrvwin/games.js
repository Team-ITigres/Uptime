/* Uptime · Windows Server au quotidien — mini-jeux propres au cours. Contrat : G.GAMES.nom(el, opts, solve). Styles : .wsq-g-* (course.css).
   Les réponses se comparent par index ou par état, jamais par le libellé affiché : la typographie de l'application le modifie. */
(function (G) {
'use strict';
const Y = G.GAMES, { fb, shuffle } = G.GAMEKIT, W = G.SWX, E = W.engine, { esc } = W, ICO = W.ICO;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const frame = (el, html) => { el.innerHTML = `<div class="game wsq-g">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const next = (t) => ` <button type="button" class="btn sm" data-next>${t || 'Suite'}</button>`;
const shake = (b) => { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); };
const count = (i, n) => `<b class="n">${i + 1} / ${n}</b>`;

// ===================================================================== swterm : une vraie fenêtre PowerShell, une consigne à la fois
// opts = { tab, world?, setup?(L), tasks: [{ t, cmd? (à taper tel quel), sol? (montrée à la demande), c(L, lignes, sortie), ok }], win? }
// lignes : les commandes réussies depuis le début de la consigne ; sortie : ce que la dernière a affiché
Y.swterm = (el, o = {}, solve = () => {}) => {
  const tab = o.tab || 'PC-ADMIN', L = E.createLab({ world: o.world, setup: o.setup, routers: { [tab]: {} } }), T = o.tasks; let k = 0, seen = [], show = false;
  const g = frame(el, `<div class="wsq-g-goal"><span class="d"></span><div><small></small><b></b><p></p></div></div><div class="wsq-g-tm"></div>`), box = $(g, '.wsq-g-goal');
  const draw = () => {
    const end = k >= T.length, t = T[Math.min(k, T.length - 1)]; box.classList.toggle('y', end); $(box, 'small').textContent = end ? 'Terminé' : T.length > 1 ? `Consigne ${k + 1} sur ${T.length}` : 'Consigne'; $(box, 'b').innerHTML = end ? 'Toutes les consignes sont remplies.' : t.t;
    $(box, 'p').innerHTML = end ? 'Tu peux continuer à essayer des commandes ici.' : t.cmd ? `Tape ceci, puis Entrée :<code class="l">${esc(t.cmd)}</code>` : show ? `Une réponse possible :<code class="l">${esc(t.sol)}</code>` : `<button type="button" class="btn sm ghost" data-show>Voir une réponse</button>`;
    if (!end && !t.cmd && !t.sol) $(box, 'p').innerHTML = '';
  };
  const check = (line, res, x) => {
    if (k >= T.length) return; res = res || {}; if (!res.err && !(x && x.secret)) seen.push(String(line)); let v = false; try { v = !res.ask && !!T[k].c(L, seen, res.out || ''); } catch (e) { v = false; } if (!v) return;
    const t = T[k++]; seen = []; show = false; draw(); fb(g, true, (t.ok || '<b>Réussi.</b>') + (k >= T.length && o.win ? ' ' + o.win : '')); if (k >= T.length) solve();
  };
  const t = G.Uptime.term.create({ E, L, name: tab, banner: `${tab} : Windows PowerShell, simulé. Rien de réel ne peut casser.`, onCommand: check, onActivity: () => {} });
  $(g, '.wsq-g-tm').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  box.addEventListener('click', (e) => { if (e.target.closest('[data-show]')) { show = true; draw(); } });
  draw(); fb(g, true, 'Clique dans la fenêtre pour écrire. La touche Tab complète les noms, la flèche haut rappelle la commande précédente.'); el._sw = { L, t, T };
};

// ===================================================================== swcmd : démonter une commande, morceau par morceau
// opts.rounds = [{ what, parts: [['Get-ADUser', 'explication'], …], out? }]
Y.swcmd = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, k = -1, seen; const g = frame(el, '<div class="wsq-g-top"></div><div class="wsq-g-parts" role="group" aria-label="Morceaux de la commande"></div><div class="wsq-g-exp" aria-live="polite"></div><pre class="cfgx" hidden></pre>');
  const draw = () => { const r = R[ri]; $(g, '.wsq-g-top').innerHTML = count(ri, R.length) + ' ' + r.what; $(g, '.wsq-g-parts').innerHTML = r.parts.map((p, i) => `<button type="button" data-i="${i}" class="${i === k ? 'on' : ''} ${seen.has(i) ? 'seen' : ''}"><code>${esc(p[0])}</code></button>`).join(''); $(g, '.wsq-g-exp').innerHTML = k < 0 ? 'Clique sur chaque morceau pour savoir à quoi il sert.' : `<code>${esc(r.parts[k][0])}</code> : ${r.parts[k][1]}`; };
  const start = () => { seen = new Set(); k = -1; $(g, 'pre').hidden = true; draw(); fb(g, true, 'Une commande se lit de gauche à droite, comme une phrase.'); };
  g.addEventListener('click', (e) => {
    if (e.target.closest('[data-next]')) { ri++; start(); return; } const b = e.target.closest('[data-i]'); if (!b) return; k = +b.dataset.i; seen.add(k); draw(); const n = $(g, `[data-i="${k}"]`); if (n) n.focus({ preventScroll: true });
    if (seen.size === R[ri].parts.length) { const last = ri === R.length - 1, p = $(g, 'pre'); if (R[ri].out) { p.hidden = false; p.textContent = R[ri].out; } fb(g, true, `<b>Commande démontée.</b> ${R[ri].w || ''}${last ? '' : next('Commande suivante')}`); if (last) solve(); }
  }); start();
};

// ===================================================================== swbins : prendre un objet, le poser au bon endroit
// opts = { bins: [[nom, icône], …], items: [[texte, icône, bac, 'explication'], …], intro? }
Y.swbins = (el, o = {}, solve = () => {}) => {
  const it = shuffle(o.items.map((x, i) => ({ t: x[0], ic: x[1], b: x[2], w: x[3], i }))); let sel = null; const put = new Map(); const g = frame(el, '<div class="wsq-g-hand" role="group" aria-label="Objets à ranger"></div><div class="wsq-g-bins" role="group" aria-label="Emplacements"></div>');
  const draw = () => { const left = it.filter((x) => !put.has(x.i)); $(g, '.wsq-g-hand').innerHTML = left.map((x) => `<button type="button" data-i="${x.i}" aria-pressed="${sel === x.i}" class="${sel === x.i ? 'on' : ''}">${ICO[x.ic] || ''}<span>${x.t}</span></button>`).join(''); $(g, '.wsq-g-bins').innerHTML = o.bins.map((b, k) => `<button type="button" data-b="${k}"><b>${ICO[b[1]] || ICO.ou}<span>${b[0]}</span></b>${it.filter((x) => put.get(x.i) === k).map((x) => `<span>${x.t}</span>`).join('')}</button>`).join(''); };
  g.addEventListener('click', (e) => {
    const a = e.target.closest('[data-i]'); if (a) { sel = +a.dataset.i; draw(); const n = $(g, `[data-i="${sel}"]`); n && n.focus({ preventScroll: true }); fb(g, true, 'Où le ranges-tu ? Clique sur l’emplacement.'); return; }
    const b = e.target.closest('[data-b]'); if (!b) return; if (sel == null) { fb(g, false, 'Choisis d’abord un objet, en haut.'); return; } const x = it.find((y) => y.i === sel), k = +b.dataset.b;
    if (x.b !== k) { shake(b); fb(g, false, `<b>Pas là.</b> ${x.w}`); return; } put.set(x.i, k); sel = null; draw(); if (put.size === it.length) { fb(g, true, `<b>Tout est rangé.</b> ${o.win || x.w}`); solve(); } else fb(g, true, `<b>Oui.</b> ${x.w}`);
  }); draw(); fb(g, true, o.intro || 'Clique sur un objet, puis sur l’emplacement qui lui convient.');
};

// ===================================================================== swintrus : trouver les lignes anormales d'un relevé
// opts = { rows: [[titre, détail, anormal 0|1, 'explication']], win }
Y.swintrus = (el, o = {}, solve = () => {}) => {
  const R = o.rows, nb = R.filter((r) => r[2]).length, out = new Set(); const g = frame(el, '<div class="wsq-g-top"></div><div class="wsq-g-rows"></div>');
  const draw = () => { $(g, '.wsq-g-top').innerHTML = `<b class="n">${out.size} / ${nb}</b> ligne${nb > 1 ? 's' : ''} anormale${nb > 1 ? 's' : ''} repérée${nb > 1 ? 's' : ''}`; $(g, '.wsq-g-rows').innerHTML = R.map((r, i) => `<button type="button" data-i="${i}" class="${out.has(i) ? 'out' : ''}"${out.has(i) ? ' disabled' : ''}><span><b>${r[0]}</b></span><small>${r[1]}</small></button>`).join(''); };
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b || out.size === nb) return; const i = +b.dataset.i; if (!R[i][2]) { shake(b); fb(g, false, `<b>Cette ligne est normale.</b> ${R[i][3]}`); return; } out.add(i); draw(); if (out.size === nb) { fb(g, true, `<b>Relevé contrôlé.</b> ${R[i][3]} ${o.win || ''}`); solve(); } else fb(g, true, `<b>Bien vu.</b> ${R[i][3]}`); }); draw(); fb(g, true, o.intro || 'Lis chaque ligne, puis clique sur celles qui posent un problème.');
};

// ===================================================================== swcr : composer un compte rendu, une phrase par ligne
// opts.lines = [[étiquette, [phrases], bonne, 'explication']]
Y.swcr = (el, o = {}, solve = () => {}) => {
  const L = o.lines, ok = new Map(), ko = new Set(), ord = L.map((l) => shuffle(l[1].map((_, i) => i))); const g = frame(el, '<div class="wsq-g-cr"></div>');
  const draw = () => { $(g, '.wsq-g-cr').innerHTML = L.map((l, i) => `<fieldset><legend>${l[0]}</legend>${ord[i].map((j) => `<button type="button" data-l="${i}" data-j="${j}" class="${ok.get(i) === j ? 'ok' : ko.has(i + ':' + j) ? 'ko' : ''}">${l[1][j]}</button>`).join('')}</fieldset>`).join(''); };
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (!b) return; const i = +b.dataset.l, j = +b.dataset.j; if (ok.has(i)) return; if (j !== L[i][2]) { ko.add(i + ':' + j); draw(); fb(g, false, `<b>Pas celle-là.</b> ${L[i][3]}`); return; } ok.set(i, j); draw(); if (ok.size === L.length) { fb(g, true, `<b>Compte rendu utilisable.</b> ${o.win || ''}`); solve(); } else fb(g, true, `<b>Oui.</b> ${L[i][3]}`); }); draw(); fb(g, true, 'Choisis la phrase la plus utile pour chaque ligne.');
};
// ===================================================================== swprio : qui a le dernier mot ?
// Une pile de conteneurs, du domaine au poste. Chacun porte une GPO qui règle le même délai. On agit sur les liens et l'héritage.
// opts.rounds = [{ p, lv: [{ n, gpo, v, on?, enf?, blk? }], can: ['on','enf','blk'], goal, w }] ; v en minutes
Y.swprio = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, lv, over, moves; const g = frame(el, '<div class="wsq-g-top"></div><div class="wsq-g-ous"></div><div class="wsq-g-pc" aria-live="polite"></div>');
  // Le dernier qui parle gagne ; un blocage efface ce qui vient d'en haut ; un lien « Appliqué » passe outre, et le plus haut l'emporte
  const win = () => { let w = null, f = null; for (const x of lv) { if (x.blk) w = null; if (x.gpo && x.on) { if (x.enf) f = f || x; else w = x; } } return f || w; };
  const draw = () => {
    const r = R[ri], w = win(), can = (k) => r.can.includes(k) && !over; $(g, '.wsq-g-top').innerHTML = count(ri, R.length) + ' ' + r.p;
    $(g, '.wsq-g-ous').innerHTML = lv.map((x, i) => `<div class="wsq-g-lv ${x.blk ? 'cut' : ''}"><b>${x.n}</b><div>${x.gpo ? `<button type="button" class="${w === x ? 'on' : ''} ${x.on ? '' : 'off'}" data-a="on" data-i="${i}"${can('on') ? '' : ' disabled'}>${x.gpo} : ${x.v} min</button><button type="button" class="${x.enf ? 'on' : ''}" data-a="enf" data-i="${i}" aria-pressed="${!!x.enf}"${can('enf') ? '' : ' disabled'}>${x.enf ? '✓ ' : ''}Appliqué</button>` : '<span>aucune GPO</span>'}${i ? `<button type="button" class="${x.blk ? 'on' : ''}" data-a="blk" data-i="${i}" aria-pressed="${!!x.blk}"${can('blk') ? '' : ' disabled'}>${x.blk ? '✓ ' : ''}Bloquer l’héritage</button>` : ''}</div></div>`).join('');
    $(g, '.wsq-g-pc').innerHTML = `<span>Le poste se verrouille :</span><b>${w ? 'après ' + w.v + ' min' : 'jamais'}</b><span>${w ? 'dernier mot à ' + w.gpo : 'aucune GPO n’arrive jusqu’à lui'}</span>`;
  };
  const start = () => { lv = R[ri].lv.map((x) => Object.assign({ on: true, enf: false, blk: false }, x)); over = false; moves = 0; draw(); fb(g, true, 'Objectif : ' + (R[ri].goal ? 'un verrouillage après ' + R[ri].goal + ' minutes.' : 'aucun verrouillage.') + ' Clique sur un réglage et regarde le poste.'); };
  g.addEventListener('click', (e) => {
    if (e.target.closest('[data-next]')) { ri++; start(); return; } const b = e.target.closest('[data-a]'); if (!b || b.disabled || over) return; const x = lv[+b.dataset.i], k = b.dataset.a; x[k] = !x[k]; moves++; const w = win(), v = w ? w.v : 0;
    if (v === (R[ri].goal || 0)) { over = true; draw(); const last = ri === R.length - 1; fb(g, true, `<b>C’est réglé.</b> ${R[ri].w}${last ? '' : next('Situation suivante')}`); if (last) solve(); return; }
    draw(); const n = $(g, `[data-a="${k}"][data-i="${b.dataset.i}"]`); if (n) n.focus({ preventScroll: true }); fb(g, true, w ? `Maintenant, ${w.gpo} a le dernier mot : ${w.v} minutes.` : 'Plus aucune GPO n’atteint le poste.');
  }); start();
};

// ===================================================================== swwave : essayer sur peu de postes, ou sur tous
// Une mise à jour contient un défaut caché. L'apprenant choisit la taille de la première vague et regarde les dégâts.
Y.swwave = (el, o = {}, solve = () => {}) => {
  const total = o.total || 40, need = o.need || 3, seen = new Set(); let log = []; const g = frame(el, '<div class="wsq-g-top"></div><div class="wsq-g-map"></div><div class="wsq-g-acts"></div><ul class="wsq-g-log"></ul>'); let res = null;
  const draw = () => {
    $(g, '.wsq-g-top').innerHTML = `Imagine une entreprise de <b>${total} postes</b>. Une mise à jour arrive. Tu ne le sais pas encore : elle bloque l’imprimante. Combien de postes la reçoivent en premier ?`;
    $(g, '.wsq-g-map').innerHTML = res ? `<div class="${res.bad > need ? 'dn' : 'gd'}"><h5>Le lendemain matin</h5><p><b>${res.bad}</b> poste${res.bad > 1 ? 's' : ''} sans imprimante</p><p>${total - res.bad} postes travaillent</p></div><div class="${res.known ? 'gd' : 'dn'}"><h5>Ce que tu sais</h5><p>${res.known ? 'Le défaut est repéré. Tu refuses la mise à jour pour les autres.' : 'Rien. Le défaut attend toujours.'}</p></div>` : '';
    $(g, '.wsq-g-acts').innerHTML = [0, 2, 10, total].map((n) => `<button type="button" class="btn sm" data-n="${n}">${n === 0 ? 'Aucun : on n’installe pas' : n === total ? 'Les ' + n + ' d’un coup' : n + ' postes'}</button>`).join(''); $(g, '.wsq-g-log').innerHTML = log.map((x) => `<li>${x}</li>`).join('');
  };
  g.addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]'); if (!b) return; const n = +b.dataset.n; res = { bad: n, known: n > 0 }; if (!seen.has(n)) log.push(n === 0 ? 'Aucun poste : pas de panne, mais les failles de sécurité restent ouvertes.' : n === total ? `${n} postes : toute l’entreprise sans imprimante.` : `${n} postes : ${n} personnes gênées, défaut repéré.`); seen.add(n); draw();
    if (seen.has(2) && seen.size > 1) { fb(g, true, '<b>Tu as comparé.</b> Deux postes suffisent souvent à voir un défaut. C’est le rôle du pilote : une petite gêne, choisie, au lieu d’une grande panne subie.'); solve(); } else fb(g, n > 0 && n <= need, n === total ? '<b>Repéré, mais trop tard.</b> Essaie une vague plus petite.' : n === 0 ? '<b>Aucun dégât aujourd’hui.</b> Mais sans correctif, une faille connue reste ouverte. Essaie autrement.' : n > need ? '<b>Repéré.</b> Dix personnes bloquées, c’est encore beaucoup. Compare avec moins.' : '<b>Bien joué.</b> Compare maintenant avec un autre choix.');
  }); draw(); fb(g, true, 'Choisis une première vague, puis compare avec une autre.');
};

// ===================================================================== swdfs : un nom, deux serveurs
// L'apprenant éteint des serveurs et des liaisons, et regarde qui répond à chaque poste. opts.goals = [{ t, c(state) }]
Y.swdfs = (el, o = {}, solve = () => {}) => {
  const st = { f1: true, f2: true, line: true }, done = new Set(), g = frame(el, '<div class="wsq-g-map"></div><div class="wsq-g-acts"></div><ul class="wsq-g-log"></ul>');
  const who = (site) => { const near = site === 'b' ? st.f2 : st.f1, far = (site === 'b' ? st.f1 : st.f2) && st.line; return near ? (site === 'b' ? 'SRV-FICHIERS02' : 'SRV-FICHIERS01') : far ? (site === 'b' ? 'SRV-FICHIERS01' : 'SRV-FICHIERS02') : null; };
  const GOALS = [['Chaque poste est servi par le serveur de son site', () => st.f1 && st.f2], ['La boutique est servie par le siège', () => who('b') === 'SRV-FICHIERS01'], ['La liaison est coupée, et la boutique travaille quand même', () => !st.line && who('b') === 'SRV-FICHIERS02'], ['La boutique n’a plus rien', () => !who('b')]];
  const draw = () => {
    const card = (t, site, srv, up) => { const w = who(site); return `<div class="${w ? 'gd' : 'dn'}"><h5>${t}</h5><p>${srv} : ${up ? 'en marche' : 'arrêté'}</p><p>Le poste ouvre <code>\\\\aurora.local\\Partages</code></p><p><b>${w ? 'Réponse de ' + w : 'Aucune réponse'}</b></p></div>`; };
    $(g, '.wsq-g-map').innerHTML = card('Siège', 's', 'SRV-FICHIERS01', st.f1) + `<div class="${st.line ? '' : 'dn'}"><h5>Liaison entre les sites</h5><p><b>${st.line ? 'établie' : 'coupée'}</b></p><p>${st.line && st.f1 && st.f2 ? 'Les copies restent identiques.' : 'Les copies se mettront à jour au retour.'}</p></div>` + card('Boutique', 'b', 'SRV-FICHIERS02', st.f2);
    $(g, '.wsq-g-acts').innerHTML = [['f1', 'SRV-FICHIERS01'], ['f2', 'SRV-FICHIERS02'], ['line', 'la liaison']].map(([k, t]) => `<button type="button" class="btn sm" data-k="${k}">${st[k] ? 'Couper' : 'Rétablir'} ${t}</button>`).join(''); $(g, '.wsq-g-log').innerHTML = GOALS.map((x, i) => `<li>${done.has(i) ? '✓' : '○'} ${x[0]}</li>`).join('');
  };
  const check = () => GOALS.forEach((x, i) => { if (x[1]()) done.add(i); });
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k, n = done.size; st[k] = !st[k]; check(); draw(); $(g, `[data-k="${k}"]`).focus({ preventScroll: true }); if (done.size === GOALS.length) { fb(g, true, `<b>Les quatre situations sont obtenues.</b> ${o.win || 'Le chemin n’a jamais changé. Seul le serveur qui répond a changé.'}`); solve(); } else fb(g, true, done.size > n ? '<b>Une situation de plus.</b> Regarde qui répond à la boutique.' : 'Regarde les deux postes : qui leur répond ?'); });
  check(); draw(); fb(g, true, 'Obtiens les quatre situations de la liste, en coupant et en rétablissant.');
};

// ===================================================================== swdisk : faire de la place sans rien casser
// opts = { files: [[nom, Go, propriétaire, accord 0|1]], limit, win } ; on ne supprime que ce qui a un accord écrit
Y.swdisk = (el, o = {}, solve = () => {}) => {
  const F = o.files.map((x, i) => ({ n: x[0], g: x[1], by: x[2], ok: x[3], i })), out = new Set(), size = o.size || 60; let lim = size, done = false; const g = frame(el, '<div class="wsq-g-top"></div><div class="wsq-g-disk" role="img"></div><label class="wsq-g-pc"><span>Limite du quota strict</span><input type="range" min="5" step="5"><b></b></label><div class="wsq-g-rows"></div>'), rg = $(g, 'input'); rg.max = size; rg.value = size;
  const used = () => F.filter((f) => !out.has(f.i)).reduce((a, f) => a + f.g, 0);
  const draw = () => { const u = used(); $(g, '.wsq-g-top').innerHTML = `Dossier Commun : <b>${u} Go</b> utilisés. Objectif : ${o.limit} Go au plus, avec un quota strict de <b>${o.limit} Go</b>.`; const d = $(g, '.wsq-g-disk'); d.setAttribute('aria-label', `${u} Go utilisés, limite ${lim} Go`); d.innerHTML = F.filter((f) => !out.has(f.i)).map((f) => `<i style="width:${f.g * 100 / size}%;--c:${(f.i * 67) % 360}">${f.n}</i>`).join('') + `<span class="lim" style="left:calc(${lim * 100 / size}% - 3px)"></span>`; $(g, '.wsq-g-pc b').textContent = lim + ' Go'; $(g, '.wsq-g-rows').innerHTML = F.map((f) => `<button type="button" data-i="${f.i}" class="${out.has(f.i) ? 'out' : ''}"${out.has(f.i) || done ? ' disabled' : ''}><span><b>${f.n}</b>, ${f.g} Go</span><small>${out.has(f.i) ? 'supprimé' : f.by}</small></button>`).join(''); };
  const check = () => { if (done || used() > o.limit || lim !== o.limit) return false; done = true; rg.disabled = true; draw(); fb(g, true, `<b>Réglé, sans surprise pour personne.</b> ${o.win || ''}`); solve(); return true; };
  rg.addEventListener('input', () => { lim = +rg.value; draw(); if (!check()) fb(g, lim >= used(), lim < used() ? `<b>Trop tôt.</b> Avec ${lim} Go de limite et ${used()} Go déjà là, plus personne ne pourrait enregistrer.` : lim === o.limit ? 'La limite est bonne.' : 'La limite tient. Descends jusqu’à la valeur demandée quand il y aura la place.'); });
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b || b.disabled) return; const f = F[+b.dataset.i]; if (!f.ok) { shake(b); fb(g, false, `<b>On n’y touche pas.</b> ${f.by}. Un fichier sans accord écrit ne se supprime pas, même gros, même vieux.`); return; } out.add(f.i); draw(); if (!check()) fb(g, true, `<b>${f.n} supprimé.</b> Il reste ${used()} Go.`); });
  draw(); fb(g, true, 'Supprime seulement ce qui a un accord, puis règle la limite.');
};
})(typeof window !== 'undefined' ? window : globalThis);
