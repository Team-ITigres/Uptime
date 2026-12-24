/* Uptime · Comptes, groupes et droits — mini-jeux propres au cours. Contrat : G.GAMES.nom(el, opts, solve). Styles : .dr-g-* (course.css).
   Les réponses se comparent par index ou par état, jamais par le libellé affiché : la typographie de l'application le modifie. */
(function (G) {
'use strict';
const Y = G.GAMES, { fb, shuffle } = G.GAMEKIT, W = G.ADR, E = W.engine, { esc } = W, ICO = W.ICO;
const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
const frame = (el, html) => { el.innerHTML = `<div class="game dr-g">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const next = (t) => ` <button type="button" class="btn sm" data-next>${t || 'Suite'}</button>`;
const shake = (b) => { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); };
const count = (i, n) => `<b>${i + 1} / ${n}</b>`;

// ===================================================================== drterm : une vraie fenêtre PowerShell, une consigne à la fois
// opts = { tab, world?, setup?(L), tasks: [{ t, cmd? (à taper tel quel), sol? (montrée à la demande), c(L, lignes, sortie), ok }], win? }
// lignes : les commandes réussies depuis le début de la consigne ; sortie : ce que la dernière a affiché
Y.drterm = (el, o = {}, solve = () => {}) => {
  const tab = o.tab || 'PC-ADMIN', L = E.createLab({ world: o.world, setup: o.setup, routers: { [tab]: {} } }), T = o.tasks; let k = 0, seen = [], show = false;
  const g = frame(el, `<div class="dr-g-goal"><span class="d"></span><div><small></small><b></b><p></p></div></div><div class="dr-g-tm"></div>`), box = $(g, '.dr-g-goal');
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
  $(g, '.dr-g-tm').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  box.addEventListener('click', (e) => { if (e.target.closest('[data-show]')) { show = true; draw(); } });
  draw(); fb(g, true, 'Clique dans la fenêtre pour écrire. La touche Tab complète les noms, la flèche haut rappelle la commande précédente.'); el._dr = { L, t, T };
};

// ===================================================================== drcmd : démonter une commande, morceau par morceau
// opts.rounds = [{ what, parts: [['Get-ADUser', 'explication'], …], out? }]
Y.drcmd = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, k = -1, seen; const g = frame(el, '<div class="dr-g-top"></div><div class="dr-g-parts" role="group" aria-label="Morceaux de la commande"></div><div class="dr-g-exp" aria-live="polite"></div><pre class="cfgx" hidden></pre>');
  const draw = () => { const r = R[ri]; $(g, '.dr-g-top').innerHTML = count(ri, R.length) + ' ' + r.what; $(g, '.dr-g-parts').innerHTML = r.parts.map((p, i) => `<button type="button" data-i="${i}" class="${i === k ? 'on' : ''} ${seen.has(i) ? 'seen' : ''}"><code>${esc(p[0])}</code></button>`).join(''); $(g, '.dr-g-exp').innerHTML = k < 0 ? 'Clique sur chaque morceau pour savoir à quoi il sert.' : `<code>${esc(r.parts[k][0])}</code> : ${r.parts[k][1]}`; };
  const start = () => { seen = new Set(); k = -1; $(g, 'pre').hidden = true; draw(); fb(g, true, 'Une commande se lit de gauche à droite, comme une phrase.'); };
  g.addEventListener('click', (e) => {
    if (e.target.closest('[data-next]')) { ri++; start(); return; } const b = e.target.closest('[data-i]'); if (!b) return; k = +b.dataset.i; seen.add(k); draw(); const n = $(g, `[data-i="${k}"]`); if (n) n.focus({ preventScroll: true });
    if (seen.size === R[ri].parts.length) { const last = ri === R.length - 1, p = $(g, 'pre'); if (R[ri].out) { p.hidden = false; p.textContent = R[ri].out; } fb(g, true, `<b>Commande démontée.</b> ${R[ri].w || ''}${last ? '' : next('Commande suivante')}`); if (last) solve(); }
  }); start();
};

// ===================================================================== drbins : prendre un objet, le poser au bon endroit de l'annuaire
// opts = { bins: [[nom, icône], …], items: [[texte, icône, bac, 'explication'], …], intro? }
Y.drbins = (el, o = {}, solve = () => {}) => {
  const it = shuffle(o.items.map((x, i) => ({ t: x[0], ic: x[1], b: x[2], w: x[3], i }))); let sel = null; const put = new Map(); const g = frame(el, '<div class="dr-g-hand" role="group" aria-label="Objets à ranger"></div><div class="dr-g-bins" role="group" aria-label="Emplacements"></div>');
  const draw = () => { const left = it.filter((x) => !put.has(x.i)); $(g, '.dr-g-hand').innerHTML = left.map((x) => `<button type="button" data-i="${x.i}" aria-pressed="${sel === x.i}" class="${sel === x.i ? 'on' : ''}">${ICO[x.ic] || ''}<span>${x.t}</span></button>`).join(''); $(g, '.dr-g-bins').innerHTML = o.bins.map((b, k) => `<button type="button" data-b="${k}"><b>${ICO[b[1]] || ICO.ou}<span>${b[0]}</span></b>${it.filter((x) => put.get(x.i) === k).map((x) => `<span>${x.t}</span>`).join('')}</button>`).join(''); };
  g.addEventListener('click', (e) => {
    const a = e.target.closest('[data-i]'); if (a) { sel = +a.dataset.i; draw(); const n = $(g, `[data-i="${sel}"]`); n && n.focus({ preventScroll: true }); fb(g, true, 'Où le ranges-tu ? Clique sur l’emplacement.'); return; }
    const b = e.target.closest('[data-b]'); if (!b) return; if (sel == null) { fb(g, false, 'Choisis d’abord un objet, en haut.'); return; } const x = it.find((y) => y.i === sel), k = +b.dataset.b;
    if (x.b !== k) { shake(b); fb(g, false, `<b>Pas là.</b> ${x.w}`); return; } put.set(x.i, k); sel = null; draw(); if (put.size === it.length) { fb(g, true, `<b>Tout est rangé.</b> ${o.win || x.w}`); solve(); } else fb(g, true, `<b>Oui.</b> ${x.w}`);
  }); draw(); fb(g, true, o.intro || 'Clique sur un objet, puis sur l’emplacement qui lui convient.');
};

// ===================================================================== drtok : le jeton de session
// L'annuaire change, la session non : il faut la rouvrir. opts = { who, gg, dir }
Y.drtok = (el, o = {}, solve = () => {}) => {
  const who = o.who || 'Paul', gg = o.gg || 'GG-Boutique', dir = o.dir || 'Boutique'; let ad = [], tok = [], log = [], failed = false, done = false; const g = frame(el, '<div class="dr-g-tok"></div><div class="dr-g-act"></div>'), li = (l) => l.map((x) => `<li><code>${x}</code></li>`).join('') || '<li>aucun groupe de service</li>';
  const draw = () => { $(g, '.dr-g-tok').innerHTML = `<div><h5>Annuaire</h5><ul>${li(ad)}</ul></div><div><h5>Jeton de la session de ${who}</h5><ul>${li(tok)}</ul></div><div><h5>Essais sur le dossier ${dir}</h5><ul>${log.slice(-4).map((x) => `<li>${x}</li>`).join('') || '<li>aucun</li>'}</ul></div>`; $(g, '.dr-g-act').innerHTML = `<button type="button" class="btn sm" data-a="add"${ad.length ? ' disabled' : ''}>Ajouter ${who} à ${gg}</button><button type="button" class="btn sm" data-a="try">Ouvrir le dossier ${dir}</button><button type="button" class="btn sm ghost" data-a="re">Fermer puis rouvrir la session</button>`; };
  g.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a;
    if (a === 'add') { ad = [gg]; fb(g, true, `L’annuaire est à jour. Regarde le jeton de ${who} : a-t-il changé ?`); }
    if (a === 're') { tok = ad.slice(); fb(g, true, ad.length ? 'Nouvelle session, nouveau jeton : il contient maintenant le groupe.' : 'Nouvelle session, mais l’annuaire n’a pas changé : le jeton est le même.'); }
    if (a === 'try') { const ok = tok.includes(gg); log.push(ok ? 'réussi' : 'accès refusé'); if (ok && !done) { done = true; fb(g, true, `<b>Le dossier s’ouvre.</b> ${failed ? `Tu as vu le piège : ajouter au groupe ne suffit pas tant que la session de ${who} reste ouverte.` : `Bonne séquence. Si ${who} n’avait pas rouvert sa session, le dossier serait resté fermé.`}`); solve(); } else if (!ok) { failed = failed || !!ad.length; fb(g, false, ad.length ? `<b>Accès refusé.</b> ${who} est pourtant dans le groupe. Le serveur lit le jeton, pas l’annuaire.` : `<b>Accès refusé.</b> Le dossier n’accepte que ${gg}.`); } }
    draw(); const n = $(g, `[data-a="${a}"]`); if (n && !n.disabled) n.focus({ preventScroll: true });
  }); draw(); fb(g, true, `Le but : que ${who} ouvre le dossier. Essaie, observe les trois cadres.`);
};

// ===================================================================== drdoors : régler les deux portes, partage et dossier
// opts.rounds = [{ p, need: 0..3, fixS?: niveau, fixN?: niveau, noFull?: bool, w }] ; 0 rien, 1 lecture, 2 modification, 3 contrôle total
const LV = ['Rien', 'Lecture', 'Modification', 'Contrôle total'];
Y.drdoors = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, s, n, over; const g = frame(el, '<div class="dr-g-top"></div><div class="dr-g-doors"></div><div class="dr-g-res" aria-live="polite"></div>');
  const col = (t, key, v, fix, note) => `<div class="dr-g-door"><h5>${t}</h5><div class="dr-g-lev" role="radiogroup" aria-label="${t}">${LV.map((x, i) => `<button type="button" role="radio" aria-checked="${i === v}" data-k="${key}" data-i="${i}"${fix != null && fix !== i ? ' disabled style="opacity:.4"' : ''}>${x}</button>`).join('')}</div>${fix != null ? `<small>${note}</small>` : ''}</div>`;
  const draw = () => { const r = R[ri]; $(g, '.dr-g-top').innerHTML = count(ri, R.length) + ' ' + r.p; $(g, '.dr-g-doors').innerHTML = col('Porte 1 : le partage', 's', s, r.fixS, 'Tu n’as pas la main sur cette porte.') + col('Porte 2 : le dossier (NTFS)', 'n', n, r.fixN, 'Tu n’as pas la main sur cette porte.'); $(g, '.dr-g-res').innerHTML = `<span>Par le réseau, la personne obtient :</span><b>${LV[Math.min(s, n)]}</b><button type="button" class="btn sm w" data-ok${over ? ' disabled' : ''}>Vérifier</button>`; };
  const start = () => { const r = R[ri]; s = r.fixS != null ? r.fixS : 0; n = r.fixN != null ? r.fixN : 0; over = false; draw(); fb(g, true, 'Change une porte et regarde le résultat.'); };
  g.addEventListener('click', (e) => {
    if (e.target.closest('[data-next]')) { ri++; start(); return; } const b = e.target.closest('[data-k]'); if (b && !b.disabled && !over) { if (b.dataset.k === 's') s = +b.dataset.i; else n = +b.dataset.i; draw(); const q = $(g, `[data-k="${b.dataset.k}"][data-i="${b.dataset.i}"]`); q && q.focus({ preventScroll: true }); return; }
    if (!e.target.closest('[data-ok]') || over) return; const r = R[ri], got = Math.min(s, n); if (r.noFull && (n === 3 || s === 3)) { fb(g, false, '<b>Trop large.</b> Le contrôle total permet de changer les droits des autres. Personne ne l’a demandé.'); return; }
    if (got !== r.need) { fb(g, false, got < r.need ? `<b>Encore bloqué.</b> C’est la porte ${s < n ? 'du partage' : n < s ? 'du dossier' : 'du partage et celle du dossier'} qui limite.` : '<b>Trop ouvert.</b> La personne peut faire plus que demandé.'); return; }
    over = true; draw(); const last = ri === R.length - 1; fb(g, true, `<b>C’est bien réglé.</b> ${r.w}${last ? '' : next('Situation suivante')}`); if (last) solve();
  }); start();
};

// ===================================================================== drchain : relier personne → groupe métier → groupe d'accès → dossier
// opts = { cols: [[…], […], […], […]], tests: [[personne, dossier, attendu]], win } ; seules les liaisons entre colonnes voisines sont justes
Y.drchain = (el, o = {}, solve = () => {}) => {
  const C = o.cols, heads = ['Personnes', 'Groupes métier (GG)', 'Groupes d’accès (DL)', 'Dossiers et droits']; let from = null, links = [], done = false; const g = frame(el, '<div class="dr-g-chain"></div><ul class="dr-g-tests"></ul>'), box = $(g, '.dr-g-chain'); const id = (c, i) => c + ':' + i, kids = (x) => links.filter((l) => l[0] === x).map((l) => l[1]);
  const reach = (p, d) => { const q = [id(0, p)], seen = new Set(q); while (q.length) for (const k of kids(q.shift())) if (!seen.has(k)) { seen.add(k); q.push(k); } return seen.has(id(3, d)); };
  const wires = () => { const s = $(box, 'svg'); if (!s) return; const r = box.getBoundingClientRect(); s.innerHTML = links.map(([a, b]) => { const A = $(box, `[data-n="${a}"]`).getBoundingClientRect(), B = $(box, `[data-n="${b}"]`).getBoundingClientRect(), x1 = A.right - r.left, y1 = A.top + A.height / 2 - r.top, x2 = B.left - r.left, y2 = B.top + B.height / 2 - r.top, m = (x1 + x2) / 2; return `<path d="M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}"/>`; }).join(''); };
  const draw = () => { box.innerHTML = '<svg aria-hidden="true"></svg>' + C.map((c, k) => `<div class="dr-g-col"><h5>${heads[k]}</h5>${c.map((t, i) => `<button type="button" data-n="${id(k, i)}" class="${from === id(k, i) ? 'on' : ''}">${t}</button>`).join('')}</div>`).join(''); $(g, '.dr-g-tests').innerHTML = o.tests.map((t) => `<li class="${reach(t[0], t[1]) === t[2] ? 'y' : ''}">${C[0][t[0]]} ${t[2] ? 'atteint' : 'n’atteint pas'} « ${C[3][t[1]]} »</li>`).join(''); wires(); };
  g.addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]'); if (!b || done) return; const n = b.dataset.n; if (!from) { if (n[0] === '3') { fb(g, false, 'Pars de la gauche : une personne ou un groupe.'); return; } from = n; draw(); fb(g, true, 'Relie-le maintenant à quelque chose, dans la colonne de droite.'); return; } if (from === n) { from = null; draw(); return; }
    const a = from, d = +n[0] - +a[0]; from = null; const ex = links.findIndex((l) => l[0] === a && l[1] === n);
    if (ex >= 0) { links.splice(ex, 1); draw(); fb(g, true, 'Liaison retirée.'); return; } if (d <= 0) { draw(); fb(g, false, 'On avance toujours vers la droite : personne, groupe métier, groupe d’accès, dossier.'); return; }
    if (d > 1) { draw(); shake($(box, `[data-n="${n}"]`)); fb(g, false, a[0] === '0' && n[0] === '3' ? '<b>Raccourci dangereux.</b> Un droit donné à une personne s’oublie le jour où elle part.' : '<b>Tu sautes une étape.</b> Ça marcherait, mais plus personne ne saurait lire qui a accès à quoi.'); return; }
    links.push([a, n]); draw(); if (o.tests.every((t) => reach(t[0], t[1]) === t[2])) { done = true; fb(g, true, `<b>La chaîne est complète.</b> ${o.win || ''}`); solve(); } else fb(g, true, 'Relié. Regarde les vérifications en dessous.');
  }); draw(); fb(g, true, 'Clique sur un élément, puis sur celui auquel tu veux le relier. Un second passage défait la liaison.'); if (G.ResizeObserver) new ResizeObserver(() => box.isConnected && wires()).observe(box);
};

// ===================================================================== drmat : traduire des décisions en matrice d'habilitations
// opts = { rows, cols, say: ['phrase', …], sol: [[0,1,2], …], win } ; 0 rien, 1 lecture (L), 2 modification (M)
Y.drmat = (el, o = {}, solve = () => {}) => {
  const v = o.rows.map(() => o.cols.map(() => 0)), S = ['–', 'L', 'M'], N = ['rien', 'lecture', 'modification']; let mark = false, done = false; const g = frame(el, `<ul class="dr-g-say">${o.say.map((x) => `<li>${x}</li>`).join('')}</ul><div class="dr-g-mat"></div><div class="dr-g-act"><button type="button" class="btn sm" data-ok>Vérifier la matrice</button></div>`);
  const draw = () => { $(g, '.dr-g-mat').innerHTML = `<table><thead><tr><th>Groupe</th>${o.cols.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${o.rows.map((r, i) => `<tr><th scope="row">${r}</th>${o.cols.map((c, j) => `<td class="${mark ? (v[i][j] === o.sol[i][j] ? 'ok' : 'ko') : ''}"><button type="button" data-c="${i}:${j}" aria-label="${r}, ${c} : ${N[v[i][j]]}">${S[v[i][j]]}</button></td>`).join('')}</tr>`).join('')}</tbody></table>`; };
  g.addEventListener('click', (e) => {
    if (done) return; const c = e.target.closest('[data-c]'); if (c) { const [i, j] = c.dataset.c.split(':').map(Number); v[i][j] = (v[i][j] + 1) % 3; mark = false; draw(); $(g, `[data-c="${i}:${j}"]`).focus({ preventScroll: true }); return; } if (!e.target.closest('[data-ok]')) return;
    const bad = []; o.rows.forEach((r, i) => o.cols.forEach((x, j) => { if (v[i][j] !== o.sol[i][j]) bad.push([r, x, v[i][j] > o.sol[i][j]]); })); mark = true; draw(); if (!bad.length) { done = true; fb(g, true, `<b>Matrice exacte.</b> ${o.win || ''}`); solve(); } else fb(g, false, `<b>${bad.length} case${bad.length > 1 ? 's' : ''} à revoir.</b> Par exemple ${bad[0][0]} sur ${bad[0][1]} : ${bad[0][2] ? 'tu donnes plus que ce qui est écrit.' : 'il lui manque un accès.'}`);
  }); draw(); fb(g, true, 'Clique sur une case pour passer de rien à lecture, puis à modification.');
};

// ===================================================================== drintrus : trouver les lignes anormales d'un relevé
// opts = { rows: [[titre, détail, anormal 0|1, 'explication']], win }
Y.drintrus = (el, o = {}, solve = () => {}) => {
  const R = o.rows, nb = R.filter((r) => r[2]).length, out = new Set(); const g = frame(el, '<div class="dr-g-top"></div><div class="dr-g-rows"></div>');
  const draw = () => { $(g, '.dr-g-top').innerHTML = `<b>${out.size} / ${nb}</b> ligne${nb > 1 ? 's' : ''} anormale${nb > 1 ? 's' : ''} repérée${nb > 1 ? 's' : ''}`; $(g, '.dr-g-rows').innerHTML = R.map((r, i) => `<button type="button" data-i="${i}" class="${out.has(i) ? 'out' : ''}"${out.has(i) ? ' disabled' : ''}><span><b>${r[0]}</b></span><small>${r[1]}</small></button>`).join(''); };
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (!b || out.size === nb) return; const i = +b.dataset.i; if (!R[i][2]) { shake(b); fb(g, false, `<b>Cette ligne est normale.</b> ${R[i][3]}`); return; } out.add(i); draw(); if (out.size === nb) { fb(g, true, `<b>Relevé contrôlé.</b> ${R[i][3]} ${o.win || ''}`); solve(); } else fb(g, true, `<b>Bien vu.</b> ${R[i][3]}`); }); draw(); fb(g, true, o.intro || 'Lis chaque ligne, puis clique sur celles qui posent un problème.');
};

// ===================================================================== drcr : composer un compte rendu, une phrase par ligne
// opts.lines = [[étiquette, [phrases], bonne, 'explication']]
Y.drcr = (el, o = {}, solve = () => {}) => {
  const L = o.lines, ok = new Map(), ko = new Set(), ord = L.map((l) => shuffle(l[1].map((_, i) => i))); const g = frame(el, '<div class="dr-g-cr"></div>');
  const draw = () => { $(g, '.dr-g-cr').innerHTML = L.map((l, i) => `<fieldset><legend>${l[0]}</legend>${ord[i].map((j) => `<button type="button" data-l="${i}" data-j="${j}" class="${ok.get(i) === j ? 'ok' : ko.has(i + ':' + j) ? 'ko' : ''}">${l[1][j]}</button>`).join('')}</fieldset>`).join(''); };
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (!b) return; const i = +b.dataset.l, j = +b.dataset.j; if (ok.has(i)) return; if (j !== L[i][2]) { ko.add(i + ':' + j); draw(); fb(g, false, `<b>Pas celle-là.</b> ${L[i][3]}`); return; } ok.set(i, j); draw(); if (ok.size === L.length) { fb(g, true, `<b>Compte rendu utilisable.</b> ${o.win || ''}`); solve(); } else fb(g, true, `<b>Oui.</b> ${L[i][3]}`); }); draw(); fb(g, true, 'Choisis la phrase la plus utile pour chaque ligne.');
};
})(typeof window !== 'undefined' ? window : globalThis);
