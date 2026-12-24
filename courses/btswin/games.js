/* Uptime · Windows pour débuter — mini-jeux propres au cours. Contrat : G.GAMES.nom(el, opts, solve). Styles : .wn-g-* dans course.css.
   Les vérifications comparent des index ou des états, jamais un libellé affiché (la typographie de l'application le modifie). */
(function (G) {
'use strict';
const W = G.GAMES, { fb, shuffle, reduce } = G.GAMEKIT, WP = G.WINPC, E = WP.engine, esc = WP.esc, ICO = WP.ICO || {};
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const frame = (el, cls, html) => { el.innerHTML = `<div class="game wn-g wn-g-${cls}">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const nextBtn = t => ` <button type="button" class="btn sm wn-g-next">${t || 'Suite'}</button>`;

// ===================================================================== wnterm : une vraie invite de commandes avec une consigne
// opts = { goal: { t, c(L, api) }, tip?, win?, setup?(L), world?, admin? }
W.wnterm = (el, o = {}, solve = () => {}) => {
  const name = o.admin ? 'Invite (administrateur)' : 'Invite'; const L = E.createLab({ world: o.world, routers: { [name]: { el: !!o.admin, cwd: o.cwd } }, setup: o.setup }); let done = false;
  const g = frame(el, 'term', `<div class="wn-g-goal"><span class="wn-g-dot"></span><div><small>Consigne</small><b>${o.goal.t}</b>${o.tip ? `<p>${o.tip}</p>` : ''}</div></div><div class="wn-g-tm"></div>`);
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, WP); } catch (e) { v = false; } if (v) { done = true; $(g, '.wn-g-goal').classList.add('y'); fb(g, true, `<b>Consigne remplie.</b> ${o.win || ''}`); solve(); } };
  const t = G.Uptime.term.create({ E, L, name, banner: `Windows 11, invite de commandes simulée. Tu ne peux rien casser.`, onCommand: check, onActivity: () => {} });
  $(g, '.wn-g-tm').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  fb(g, true, 'Clique dans la zone noire, tape la commande, puis appuie sur Entrée.'); el._wn = { L, t };
};

// ===================================================================== wncmd : démonter une commande, morceau par morceau
// opts.rounds = [{ what: 'ce qu'elle fait', parts: [['copy', 'explication'], …], out: 'ce qui s'affiche' }]
W.wncmd = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, seen, k = -1; const g = frame(el, 'cmd', '<div class="wn-g-top"></div><div class="wn-g-parts" role="group" aria-label="Morceaux de la commande"></div><div class="wn-g-exp"></div><pre class="cfgx wn-g-out" hidden></pre>');
  const draw = () => { const r = R[ri]; $(g, '.wn-g-top').innerHTML = `<b>${ri + 1} / ${R.length}</b> ${r.what}`; $(g, '.wn-g-parts').innerHTML = r.parts.map((p, i) => `<button type="button" data-i="${i}" class="${i === k ? 'on' : ''} ${seen.has(i) ? 'seen' : ''}"><code>${esc(p[0])}</code></button>`).join(''); $(g, '.wn-g-exp').innerHTML = k < 0 ? 'Clique sur chaque morceau pour savoir à quoi il sert.' : `<code>${esc(r.parts[k][0])}</code> ${r.parts[k][1]}`; };
  const start = () => { seen = new Set(); k = -1; $(g, '.wn-g-out').hidden = true; draw(); fb(g, true, 'Une commande se lit de gauche à droite, comme une phrase.'); };
  g.addEventListener('click', e => { if (e.target.closest('.wn-g-next')) { ri++; start(); return; } const b = e.target.closest('[data-i]'); if (!b) return; k = +b.dataset.i; seen.add(k); draw(); const nb = $(g, `[data-i="${k}"]`); if (nb) nb.focus({ preventScroll: true }); if (seen.size === R[ri].parts.length) { const p = $(g, '.wn-g-out'); p.hidden = false; p.textContent = R[ri].out; const last = ri === R.length - 1; fb(g, true, `<b>Commande démontée.</b> Voici ce qui s'affiche quand on la lance.${last ? '' : nextBtn('Commande suivante')}`); if (last) solve(); } }); start();
};

// ===================================================================== wntree : suivre un chemin, dossier par dossier
// opts = { tree: { nom: { … } | 1 }, rounds: [{ path: 'C:\\…', p: 'énoncé', w }] }
W.wntree = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, at = [], over = false; const g = frame(el, 'tree', '<div class="wn-g-top"></div><div class="wn-g-crumb"></div><div class="wn-g-shelf"></div>'); const want = () => R[ri].path.split('\\');
  const here = () => at.reduce((n, x) => n[x], o.tree);
  const draw = () => { $(g, '.wn-g-top').innerHTML = `<b>${ri + 1} / ${R.length}</b> ${R[ri].p}<code class="wn-g-target">${want().map((x, i) => `<span class="${at[i] === x ? 'ok' : ''}">${esc(x)}</span>`).join('<i>\\</i>')}</code>`; $(g, '.wn-g-crumb').innerHTML = `<button type="button" class="btn ghost sm" data-up ${at.length ? '' : 'disabled'}>Remonter d'un dossier</button><span>Tu es ici : <code>${at.length ? esc(at.join('\\')) : 'Ce PC'}</code></span>`; const n = here(); $(g, '.wn-g-shelf').innerHTML = Object.keys(n).map(k => `<button type="button" data-k="${esc(k)}">${n[k] === 1 ? ICO.text : at.length ? ICO.folder : ICO.disk}<span>${esc(k)}</span></button>`).join('') || '<p>Ce dossier est vide.</p>'; };
  g.addEventListener('click', e => {
    if (e.target.closest('.wn-g-next')) { ri++; at = []; over = false; draw(); fb(g, true, 'Pars toujours du lecteur, tout à gauche du chemin.'); return; } if (over) return; if (e.target.closest('[data-up]')) { at.pop(); draw(); fb(g, true, 'Tu es remonté d\'un niveau : c\'est ce que fera la commande <code>cd ..</code>.'); return; }
    const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k, i = at.length, w = want();
    if (here()[k] === 1) { if (i === w.length - 1 && k === w[i]) { over = true; at.push(k); $(g, '.wn-g-target').innerHTML = w.map(x => `<span class="ok">${esc(x)}</span>`).join('<i>\\</i>'); const last = ri === R.length - 1; fb(g, true, `<b>Trouvé.</b> ${R[ri].w}${last ? '' : nextBtn('Chemin suivant')}`); if (last) solve(); } else fb(g, false, 'Ce n\'est pas ce fichier. Relis le dernier morceau du chemin.'); return; }
    at.push(k); draw(); fb(g, k === w[i], k === w[i] ? `Oui, « ${esc(k)} » est bien le morceau ${i + 1} du chemin.` : 'Ce dossier n\'est pas sur le chemin. Remonte, puis compare avec le chemin demandé.');
  }); draw(); fb(g, true, 'Ouvre les dossiers dans l\'ordre du chemin, de gauche à droite.');
};

// ===================================================================== wnext : affiche les extensions, puis mets les fichiers piégés à l'écart
// opts = { files: [['nom.ext', icône, piégé (0|1), 'explication']] }
W.wnext = (el, o = {}, solve = () => {}) => {
  const F = shuffle(o.files.map((f, i) => ({ n: f[0], ic: f[1], bad: f[2], w: f[3], i }))); let on = false; const out = new Set(); let done = false; const g = frame(el, 'ext', `<div class="wn-g-top"><button type="button" class="wn-g-sw" role="switch" aria-checked="false"><i></i><span>Extensions de noms de fichiers</span></button><span class="wn-g-n"></span></div><div class="wn-g-files"></div>`); const nb = F.filter(f => f.bad).length;
  const draw = () => { $(g, '.wn-g-sw').setAttribute('aria-checked', on); $(g, '.wn-g-n').textContent = `${out.size} / ${nb} mis à l'écart`; $(g, '.wn-g-files').innerHTML = F.map(f => { const i = f.n.lastIndexOf('.'); return `<button type="button" data-i="${f.i}" ${out.has(f.i) ? 'disabled' : ''} class="${out.has(f.i) ? 'out' : ''}">${ICO[f.ic] || ICO.file}<span>${esc(f.n.slice(0, i))}${on ? `<b>${esc(f.n.slice(i))}</b>` : ''}</span></button>`; }).join(''); };
  g.addEventListener('click', e => { if (e.target.closest('.wn-g-sw')) { on = !on; draw(); fb(g, true, on ? 'Tu vois maintenant le nom complet. Clique sur les fichiers qui se font passer pour ce qu\'ils ne sont pas.' : 'Les extensions sont de nouveau cachées, comme sur un Windows neuf.'); return; } const b = e.target.closest('[data-i]'); if (!b || done) return; const f = F.find(x => x.i === +b.dataset.i); if (!on) { fb(g, false, 'À l\'aveugle, tu paries. Active d\'abord l\'affichage des extensions, en haut.'); return; } if (f.bad) { out.add(f.i); draw(); if (out.size === nb) { done = true; fb(g, true, `<b>Tous les pièges sont écartés.</b> ${f.w}`); solve(); } else fb(g, true, `<b>Démasqué.</b> ${f.w}`); } else fb(g, false, `<b>Celui-ci est sain.</b> ${f.w}`); });
  draw(); fb(g, true, `Voici le dossier Téléchargements d'Inès. ${nb} fichiers sont piégés : lesquels ?`);
};

// ===================================================================== wnuac : Oui ou Non devant la fenêtre qui assombrit l'écran
// opts.rounds = [{ ctx: 'situation', app, pub | null, file, a: true (Oui) | false (Non), w }]
W.wnuac = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, lock = false; const g = frame(el, 'uac', '<div class="wn-g-top"></div><div class="wn-g-scr"></div>');
  const draw = () => { const r = R[ri]; $(g, '.wn-g-top').innerHTML = `<b>${ri + 1} / ${R.length}</b> ${r.ctx}`; $(g, '.wn-g-scr').innerHTML = `<div class="wn-g-dlg ${r.pub ? '' : 'unk'}"><header>Contrôle de compte d'utilisateur</header><p class="q">Voulez-vous autoriser cette application ${r.pub ? '' : 'provenant d\'un éditeur inconnu '}à apporter des modifications à votre appareil ?</p><p class="a">${ICO.shield}<b>${esc(r.app)}</b></p><p>${r.pub ? `Éditeur vérifié : ${esc(r.pub)}` : 'Éditeur : Inconnu'}<br>Origine du fichier : ${esc(r.file)}</p><div><button type="button" data-y="1">Oui</button><button type="button" data-y="0">Non</button></div></div>`; };
  g.addEventListener('click', e => { if (e.target.closest('.wn-g-next')) { ri++; lock = false; draw(); fb(g, true, 'Lis la situation, puis l\'éditeur, puis l\'origine.'); return; } const b = e.target.closest('[data-y]'); if (!b || lock) return; const r = R[ri], ok = !!+b.dataset.y === r.a; if (!ok) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); fb(g, false, `<b>Regarde mieux.</b> ${r.hint || 'Est-ce toi qui as lancé cette action, et l\'éditeur est-il celui attendu ?'}`); return; } lock = true; $$(g, '[data-y]').forEach(x => { x.disabled = true; }); b.classList.add('right'); const last = ri === R.length - 1; fb(g, true, `<b>${r.a ? 'Oui, en connaissance de cause.' : 'Non, et tu fermes.'}</b> ${r.w}${last ? '' : nextBtn('Situation suivante')}`); if (last) solve(); }); draw(); fb(g, true, 'Lis la situation, puis l\'éditeur, puis l\'origine.');
};

// ===================================================================== wnacl : régler les droits d'un dossier pour que chacun fasse son travail
// opts.rounds = [{ dir, p, who: ['Boutique', …], need: [2, 1, 0], tests: [['Marie (Boutique) lit le tarif', 0, 1, true]], w }] ; niveaux 0 aucun, 1 lecture, 2 modification, 3 contrôle total
const LEV = ['Aucun', 'Lecture', 'Modification', 'Contrôle total'];
W.wnacl = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, v, done = false; const g = frame(el, 'acl', '<div class="wn-g-top"></div><div class="wn-g-aclb"><div class="wn-g-door"></div><ul class="wn-g-tests" aria-label="Vérifications"></ul></div>');
  const draw = () => { const r = R[ri]; $(g, '.wn-g-top').innerHTML = `<b>${ri + 1} / ${R.length}</b> ${r.p}`; $(g, '.wn-g-door').innerHTML = `<p>${ICO.folder}<code>${esc(r.dir)}</code></p>${r.who.map((w, i) => `<fieldset><legend>${esc(w)}</legend>${LEV.map((t, k) => `<button type="button" data-w="${i}" data-l="${k}" aria-pressed="${v[i] === k}">${t}</button>`).join('')}</fieldset>`).join('')}`; $(g, '.wn-g-tests').innerHTML = r.tests.map(([t, i, need, want]) => { const can = v[i] >= need, ok = can === want; return `<li class="${ok ? 'y' : 'n'}">${ok ? ICO.check : ICO.x}<span>${t} <small>${can ? 'possible' : 'refusé'}, attendu : ${want ? 'possible' : 'refusé'}</small></span></li>`; }).join(''); if (done) return; if (r.tests.every(([, i, need, want]) => (v[i] >= need) === want)) { done = true; const last = ri === R.length - 1; fb(g, true, `<b>Tout le monde peut travailler, et rien de plus.</b> ${r.w}${last ? '' : nextBtn('Dossier suivant')}`); if (last) solve(); } else fb(g, true, 'Règle le droit de chaque groupe : les vérifications se mettent à jour en direct.'); };
  const start = () => { v = R[ri].start ? R[ri].start.slice() : R[ri].who.map(() => 0); done = false; draw(); }; g.addEventListener('click', e => { if (e.target.closest('.wn-g-next')) { ri++; start(); return; } const b = e.target.closest('[data-l]'); if (!b || done) return; v[+b.dataset.w] = +b.dataset.l; const key = `[data-w="${b.dataset.w}"][data-l="${b.dataset.l}"]`; draw(); const n = $(g, key); if (n) n.focus({ preventScroll: true }); }); start();
};

// ===================================================================== wnslow : trouver la ressource saturée, puis le programme responsable
// opts.rounds = [{ p, load: [cpu, mem, disk], procs: [[nom, cpu, memMo, disque]], r: ressource 0..2, a: index du programme, w }]
W.wnslow = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, RES = ['Processeur', 'Mémoire', 'Disque']; let ri = 0, st = 0, T = 0; const g = frame(el, 'slow', '<div class="wn-g-top"></div><div class="wn-g-gauges"></div><div class="wn-g-ptab"></div>'); const jit = v => reduce() ? v : Math.max(0, Math.min(100, Math.round(v + (Math.random() - .5) * Math.min(6, v * .2))));
  const gauges = () => { const r = R[ri]; $$(g, '.wn-g-gauges button').forEach((b, i) => { const x = jit(r.load[i]); $(b, 'b').textContent = x + ' %'; $(b, 'i i').style.width = x + '%'; }); };
  const draw = () => { const r = R[ri]; $(g, '.wn-g-top').innerHTML = `<b>${ri + 1} / ${R.length}</b> ${r.p}`; $(g, '.wn-g-gauges').innerHTML = RES.map((t, i) => `<button type="button" data-r="${i}" ${st ? 'disabled' : ''} class="${st && i === r.r ? 'on' : ''}"><span>${t}</span><b></b><i><i></i></i></button>`).join(''); gauges(); $(g, '.wn-g-ptab').innerHTML = st ? `<table><thead><tr><th>Nom</th><th>Processeur</th><th>Mémoire</th><th>Disque</th></tr></thead><tbody>${r.procs.map((p, i) => `<tr><td><button type="button" data-p="${i}">${esc(p[0])}</button></td><td>${p[1]} %</td><td>${p[2]} Mo</td><td>${p[3]} %</td></tr>`).join('')}</tbody></table>` : ''; };
  g.addEventListener('click', e => { if (e.target.closest('.wn-g-next')) { ri++; st = 0; draw(); fb(g, true, 'Commence par les trois jauges : laquelle est au plafond ?'); return; } const r = R[ri], b = e.target.closest('[data-r]'); if (b && !st) { if (+b.dataset.r === r.r) { st = 1; draw(); fb(g, true, `Oui, ${['le processeur', 'la mémoire', 'le disque'][r.r]} est saturé. Quel programme en est responsable ? Regarde la bonne colonne.`); } else fb(g, false, 'Cette jauge a encore de la marge. Cherche celle qui touche presque 100 %.'); return; } const p = e.target.closest('[data-p]'); if (p && st === 1) { if (+p.dataset.p === r.a) { st = 2; const last = ri === R.length - 1; p.classList.add('hit'); fb(g, true, `<b>C'est lui.</b> ${r.w}${last ? '' : nextBtn('PC suivant')}`); if (last) solve(); } else fb(g, false, r.procs[+p.dataset.p][4] || 'Ce programme consomme peu de la ressource qui manque.'); } });
  draw(); fb(g, true, 'Commence par les trois jauges : laquelle est au plafond ?'); T = setInterval(() => { if (!el.isConnected) { clearInterval(T); return; } gauges(); }, 1200);
};

// ===================================================================== wnlog : l'enquête dans le journal
// opts.rounds = [{ p, rows: [[niveau, heure, source, id, message]], a, w, no: { index: 'pourquoi pas' } }]
W.wnlog = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, IC = { Erreur: 'err', Avertissement: 'warn', Information: 'info', Critique: 'err' }; let ri = 0, over = false; const g = frame(el, 'log', '<div class="wn-g-top"></div><div class="wn-g-rows"></div>');
  const draw = () => { const r = R[ri]; $(g, '.wn-g-top').innerHTML = `<b>${ri + 1} / ${R.length}</b> ${r.p}`; $(g, '.wn-g-rows').innerHTML = r.rows.map((x, i) => `<button type="button" data-i="${i}">${ICO[IC[x[0]]]}<span><b>${x[0]}</b> <time>${x[1]}</time> <em>${esc(x[2])}</em> <code>${x[3]}</code></span><small>${esc(x[4])}</small></button>`).join(''); };
  g.addEventListener('click', e => { if (e.target.closest('.wn-g-next')) { ri++; over = false; draw(); fb(g, true, 'Compare l\'heure de la panne, la source et le message.'); return; } const b = e.target.closest('[data-i]'); if (!b || over) return; const r = R[ri], i = +b.dataset.i; if (i === r.a) { over = true; b.classList.add('right'); const last = ri === R.length - 1; fb(g, true, `<b>Bonne ligne.</b> ${r.w}${last ? '' : nextBtn('Enquête suivante')}`); if (last) solve(); } else { b.classList.add('no'); fb(g, false, (r.no || {})[i] || 'L\'heure ou la source ne correspond pas à la panne décrite.'); } }); draw(); fb(g, true, 'Compare l\'heure de la panne, la source et le message.');
};

// ===================================================================== wncr : composer un compte rendu utile
// opts.rounds = [{ p, slots: [{ k: 'Fait', o: ['…', '…', '…'], a, no: { index: 'pourquoi' } }], w }]
W.wncr = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, si = 0; const g = frame(el, 'cr', '<div class="wn-g-top"></div><div class="wn-g-crb"><div class="wn-g-paper"></div><div class="wn-g-pick"></div></div>'); let ord = [];
  const draw = () => { const r = R[ri]; $(g, '.wn-g-top').innerHTML = `<b>${ri + 1} / ${R.length}</b> ${r.p}`; $(g, '.wn-g-paper').innerHTML = `<h5>Compte-rendu.txt</h5>${r.slots.map((s, i) => `<p class="${i < si ? 'on' : i === si ? 'cur' : ''}"><b>${s.k} :</b> ${i < si ? s.o[s.a] : i === si ? 'à choisir' : ''}</p>`).join('')}`; const s = r.slots[si]; if (s) ord = shuffle(s.o.map((_, i) => i)); $(g, '.wn-g-pick').innerHTML = s ? ord.map(i => `<button type="button" class="opt" data-i="${i}">${s.o[i]}</button>`).join('') : ''; };
  g.addEventListener('click', e => { if (e.target.closest('.wn-g-next')) { ri++; si = 0; draw(); fb(g, true, 'Quelle phrase sera encore utile dans six mois, à quelqu\'un qui n\'était pas là ?'); return; } const b = e.target.closest('[data-i]'); if (!b) return; const r = R[ri], s = r.slots[si], i = +b.dataset.i; if (i !== s.a) { b.disabled = true; b.classList.add('wrong'); fb(g, false, s.no[i]); return; } si++; draw(); if (si === r.slots.length) { const last = ri === R.length - 1; fb(g, true, `<b>Compte rendu complet.</b> ${r.w}${last ? '' : nextBtn('Autre intervention')}`); if (last) solve(); } else fb(g, true, 'Oui : précis, court, vérifiable. Ligne suivante.'); }); draw(); fb(g, true, 'Quelle phrase sera encore utile dans six mois, à quelqu\'un qui n\'était pas là ?');
};
})(typeof window !== 'undefined' ? window : globalThis);
