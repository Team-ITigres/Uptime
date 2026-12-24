/* Uptime · Linux : premières commandes — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .blx-g-* dans course.css.
   Les réponses se comparent toujours par index, jamais par libellé (l'application retouche la typographie des textes affichés). */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const { fb, esc } = K;
const X = G.BLX;
const $ = (r, s) => r.querySelector(s);
const head = (i, n, h) => `<b>${i + 1} / ${n}.</b> ${h}`;

// ===================================================================== 1. blterm : un vrai terminal dans la leçon, avec une consigne
// opts = { host?: 'labo'|'srv-docs', user?, prep?, after?, goal: { t, c(L, api) }, steps?: ['commande'], tip?, win?, demo: [...] }
W.blterm = (el, o = {}, solve = () => {}) => {
  const L = X.createLab({ routers: { labo: { host: o.host || 'labo', user: o.user } }, prep: o.prep, after: o.after }); let done = false;
  el.innerHTML = `<div class="game blx-g blx-g-term"><div class="blx-g-goal"><span class="blx-g-dot" aria-hidden="true"></span><div><small>À toi</small><b>${o.goal.t}</b>${o.steps ? `<ol class="blx-g-steps">${o.steps.map(s => `<li><code>${esc(s)}</code><kbd>Entrée</kbd></li>`).join('')}</ol>` : ''}${o.tip ? `<p>${o.tip}</p>` : ''}</div></div><div class="blx-g-tmount"></div><div class="gfb" aria-live="polite"></div></div>`;
  const check = () => { if (done) return; let v = false; try { v = !!o.goal.c(L, X.api); } catch (e) { v = false; } if (v) { done = true; $(el, '.blx-g-goal').classList.add('y'); fb(el, true, `<b>Réussi.</b> ${o.win || 'Tu peux continuer à essayer des commandes ici, sans risque.'}`); solve(); } };
  const t = G.Uptime.term.create({ E: X.engine, L, name: 'labo', banner: o.banner || 'Terminal d\'entraînement. Tu ne peux rien casser : il repart à neuf à chaque visite.', onCommand: check, onActivity: () => {} });
  $(el, '.blx-g-tmount').appendChild(t.el); t.show(); if (matchMedia('(pointer:fine)').matches) setTimeout(() => t.focus(), 80);
  fb(el, true, 'La consigne se coche toute seule quand c\'est bon.');
  el._blx = { L, t };
};

// ===================================================================== 2. blanat : découper une commande en morceaux
// opts.rounds = [{ parts: [['ls', 0], ['-l', 1], ['/srv', 2]], w }] ; 0 commande, 1 option, 2 argument
const KIND = [['La commande', 'ce qu\'on fait'], ['Une option', 'comment'], ['Un argument', 'sur quoi']];
W.blanat = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, k = 0, done = false, wait = false;
  el.innerHTML = '<div class="game blx-g"><div class="blx-g-q"></div><div class="blx-g-cmdline"></div><div class="blx-g-kinds"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; $(el, '.blx-g-q').innerHTML = head(ri, R.length, wait || done ? 'Commande découpée.' : 'À quoi sert le morceau entouré ?');
    $(el, '.blx-g-cmdline').innerHTML = '<span class="blx-g-ps">$</span>' + r.parts.map(([t, c], i) => `<span class="blx-g-part ${i < k ? 'k' + c : i === k ? 'cur' : ''}"><code>${esc(t)}</code><small>${i < k ? KIND[c][0] : i === k ? 'et ça ?' : ''}</small></span>`).join('');
    $(el, '.blx-g-kinds').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Commande suivante</button>' : done ? '' : KIND.map(([a, b], i) => `<button type="button" class="blx-g-kind k${i}" data-k="${i}"><b>${a}</b><small>${b}</small></button>`).join(''); };
  el.addEventListener('click', e => {
    if (e.target.closest('[data-next]')) { ri++; k = 0; wait = false; draw(); fb(el, true, 'Un nouveau morceau à reconnaître.'); return; }
    const b = e.target.closest('[data-k]'); if (!b || done || wait) return; const r = R[ri], c = r.parts[k][1];
    if (+b.dataset.k !== c) { fb(el, false, ['Le premier mot de la ligne est toujours la commande : c\'est elle qui agit.', 'Un ou deux tirets devant : c\'est une option. Elle change la façon de faire.', 'Ce n\'est pas le premier mot, et il n\'y a pas de tiret : c\'est un argument, la cible de la commande.'][c]); return; }
    k++; if (k === r.parts.length) { if (ri < R.length - 1) wait = true; else done = true; fb(el, true, `<b>Bien découpé.</b> ${r.w}`); if (done) solve(); } else fb(el, true, 'Oui. Morceau suivant.'); draw();
  });
  draw(); fb(el, true, 'Clique le bon rôle pour chaque morceau, de gauche à droite.');
};

// ===================================================================== 3. bltree : marcher dans l'arborescence avec cd
// opts.rounds = [{ from, to, w }] ; opts.tree = chemins affichés
W.bltree = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, HOME = '/home/alternant', T = o.tree || ['/etc', '/home', '/home/alternant', '/home/alternant/tickets', '/srv', '/srv/support', '/srv/support/accueil', '/srv/support/guides', '/var', '/var/log']; let ri = 0, cur = R[0].from, path = [], done = false, wait = false;
  const up = p => p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/'; const kids = p => T.filter(x => up(x) === p); const nm = p => p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1); const depth = p => p === '/' ? 0 : p.split('/').length - 1; const sh = p => p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p;
  el.innerHTML = '<div class="game blx-g blx-g-walk"><div class="blx-g-q"></div><div class="blx-g-walkin"><ul class="blx-g-tree"></ul><div class="blx-g-walkside"><div class="blx-g-shell" aria-live="polite"></div><div class="blx-g-pool"></div></div></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; $(el, '.blx-g-q').innerHTML = head(ri, R.length, `Va dans <code>${r.to}</code>.`);
    const order = []; const walk = p => { order.push(p); kids(p).forEach(walk); }; walk('/');
    $(el, '.blx-g-tree').innerHTML = order.map(p => `<li style="--d:${depth(p)}" class="${p === cur ? 'here' : ''} ${p === r.to ? 'goal' : ''}"><span>${p === '/' ? '/' : nm(p) + '/'}</span>${p === cur ? '<em>tu es ici</em>' : p === r.to ? '<em>arrivée</em>' : ''}</li>`).join('');
    $(el, '.blx-g-shell').innerHTML = path.slice(-4).map(([a, c]) => `<div><i>${esc(sh(a))}$</i> ${esc(c)}</div>`).join('') + `<div><i>${esc(sh(cur))}$</i> <u></u></div>`;
    const c = [...(cur === '/' ? [] : [['cd ..', up(cur)]]), ...kids(cur).map(k => ['cd ' + nm(k), k]), ['cd /', '/'], ['cd', HOME]];
    $(el, '.blx-g-pool').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Trajet suivant</button>' : done ? '' : c.map(([t, d], i) => `<button type="button" class="chip blx-g-pc" data-go="${esc(d)}" data-c="${esc(t)}">${esc(t)}</button>`).join(''); };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; cur = R[ri].from; path = []; wait = false; draw(); fb(el, true, 'Nouveau départ.'); return; }
    const b = e.target.closest('[data-go]'); if (!b || done || wait) return; path.push([cur, b.dataset.c]); cur = b.dataset.go; const r = R[ri];
    if (cur === r.to) { if (ri < R.length - 1) wait = true; else done = true; fb(el, true, `<b>Arrivé en ${path.length} commande${path.length > 1 ? 's' : ''}.</b> ${r.w}`); if (done) solve(); }
    else fb(el, true, b.dataset.c === 'cd' ? '<code>cd</code> tout seul te ramène toujours dans ton dossier personnel.' : b.dataset.c === 'cd ..' ? '<code>..</code> est le dossier du dessus : tu es remonté d\'un étage.' : b.dataset.c === 'cd /' ? 'Tu es à la racine, tout en haut.' : 'Tu es descendu d\'un étage.'); draw(); });
  draw(); fb(el, true, 'Choisis une commande : ta position change dans l\'arbre et dans l\'invite.');
};

// ===================================================================== 4. bldrop : lire une ligne et cliquer le bon morceau
// opts = { line: ['-', 'rw-', …] (morceaux), gaps?: [...], rounds: [{ q, a: index, w }] }
W.blpart = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, done = false; const ok = new Set();
  el.innerHTML = '<div class="game blx-g"><div class="blx-g-q"></div><div class="blx-g-line" role="group" aria-label="Morceaux de la ligne"></div><div class="gfb" aria-live="polite"></div></div>';
  const line = () => R[ri].line || o.line;
  const draw = () => { $(el, '.blx-g-q').innerHTML = head(ri, R.length, R[ri].q); $(el, '.blx-g-line').innerHTML = line().map((t, i) => `<button type="button" data-i="${i}" class="${done && i === R[ri].a ? 'y' : ''}" aria-label="Morceau ${i + 1} : ${esc(t)}">${esc(t)}</button>`).join(''); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b || done) return; const r = R[ri]; if (+b.dataset.i !== r.a) { fb(el, false, (r.no && r.no[b.dataset.i]) || 'Pas ce morceau. Relis la ligne de gauche à droite.'); return; }
    ok.add(ri); if (ri < R.length - 1) { ri++; draw(); fb(el, true, `<b>Oui.</b> ${r.w}`); } else { done = true; draw(); fb(el, true, `<b>Tu sais lire cette ligne.</b> ${r.w}`); solve(); } });
  draw(); fb(el, true, 'Clique le morceau qui répond à la question.');
};

// ===================================================================== 5. blperm : la calculette des droits
// opts.rounds = [{ p, want: 0o640, start?, dir?, w }]
W.blperm = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, m = 0, done = false; const who = [['u', 'Propriétaire', 6], ['g', 'Groupe', 3], ['o', 'Autres', 0]], bits = [['r', 'lire', 4], ['w', 'modifier', 2], ['x', 'exécuter', 1]];
  el.innerHTML = '<div class="game blx-g blx-g-perm"><div class="blx-g-q"></div><div class="blx-g-pgrid" role="group" aria-label="Droits"></div><div class="blx-g-read"><div><small>Ce que ls -l affiche</small><code class="blx-g-ls"></code></div><div><small>La commande</small><code class="blx-g-oct"></code></div></div><div class="blx-g-act"><button type="button" class="btn sm" data-ok>Valider</button></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; $(el, '.blx-g-q').innerHTML = head(ri, R.length, r.p);
    $(el, '.blx-g-pgrid').innerHTML = `<span></span>${bits.map(b => `<span class="blx-g-h">${b[0]} = ${b[2]}<small>${b[2] === 1 && r.dir ? 'entrer' : b[1]}</small></span>`).join('')}<span class="blx-g-h">total</span>` + who.map(([, t, sh]) => `<span class="blx-g-w">${t}</span>` + bits.map(([bk, bn, v]) => { const on = !!(m & (v << sh)); return `<button type="button" class="blx-g-bit ${on ? 'on' : ''}" data-b="${v << sh}" aria-pressed="${on}" aria-label="${t}, ${v === 1 && r.dir ? 'entrer' : bn}">${on ? bk : '-'}</button>`; }).join('') + `<span class="blx-g-sum">${(m >> sh) & 7}</span>`).join('');
    $(el, '.blx-g-ls').textContent = X.modeStr({ t: r.dir ? 'd' : 'f', m }) + '  ' + (r.dir ? 'accueil' : r.name || 'fichier.txt'); $(el, '.blx-g-oct').textContent = `chmod ${(m & 0o777).toString(8).padStart(3, '0')} ${r.dir ? 'accueil' : r.name || 'fichier.txt'}`; };
  el.addEventListener('click', e => { if (done) return; const b = e.target.closest('[data-b]'); if (b) { m ^= +b.dataset.b; draw(); const n = el.querySelector(`[data-b="${b.dataset.b}"]`); if (n) n.focus(); return; } if (!e.target.closest('[data-ok]')) return;
    const r = R[ri]; if (m === r.want) { const t = `<b>Exact : ${r.want.toString(8).padStart(3, '0')}.</b> ${r.w || ''}`; if (ri < R.length - 1) { ri++; m = R[ri].start || 0; draw(); fb(el, true, t); } else { done = true; fb(el, true, t); solve(); } }
    else { const d = m ^ r.want; fb(el, false, `Pas encore. Regarde la ligne <b>${d & 0o700 ? 'Propriétaire' : d & 0o070 ? 'Groupe' : 'Autres'}</b> et relis la demande.`); } });
  m = R[0].start || 0; draw(); fb(el, true, 'Clique les cases pour donner ou retirer un droit. Le total de chaque ligne se calcule tout seul.');
};

// ===================================================================== 6. blbadge : le contrôle à l'entrée (propriétaire, groupe ou autres ?)
// opts.rounds = [{ ls: '-rw-r-----', u, g, name, who, groups: [], act, cat: 0|1|2, ok: bool, w }]
W.blbadge = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, step = 0, done = false; const CAT = ['Le propriétaire', 'Le groupe', 'Les autres'];
  el.innerHTML = '<div class="game blx-g"><div class="blx-g-q"></div><div class="blx-g-badge"></div><div class="blx-g-pool"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; const seg = (i, s) => `<span class="${step && i === r.cat ? 'on' : ''}">${s}</span>`;
    $(el, '.blx-g-q').innerHTML = head(ri, R.length, `<b>${r.who}</b> veut ${r.act}.`);
    $(el, '.blx-g-badge').innerHTML = `<div class="blx-g-card"><small>Badge</small><b>${r.who}</b><span>groupes : ${r.groups.join(', ')}</span></div><div class="blx-g-doc"><small>ls -l</small><code>${r.ls[0]}${seg(0, r.ls.slice(1, 4))}${seg(1, r.ls.slice(4, 7))}${seg(2, r.ls.slice(7))}  ${r.u}  ${r.g}  ${r.name}</code></div>`;
    $(el, '.blx-g-pool').innerHTML = done ? '' : step ? '<button type="button" class="chip" data-y="1">Oui, il peut</button><button type="button" class="chip" data-y="0">Non, accès refusé</button>'.replace('Oui, il peut', 'Oui, accès permis') : CAT.map((c, i) => `<button type="button" class="chip" data-c="${i}">${c}</button>`).join(''); };
  el.addEventListener('click', e => { if (done) return; const r = R[ri]; const c = e.target.closest('[data-c]'), y = e.target.closest('[data-y]');
    if (c) { if (+c.dataset.c === r.cat) { step = 1; draw(); fb(el, true, `Oui. On lit donc seulement <code>${r.ls.slice(1 + 3 * r.cat, 4 + 3 * r.cat)}</code>. L'accès est-il permis ?`); } else fb(el, false, `Compare dans l'ordre : ${r.who} est-il le nom écrit en propriétaire (${r.u}) ? Sinon, a-t-il le groupe ${r.g} sur son badge ? Sinon, ce sont « les autres ».`.replace('est-il le nom', 'est-ce le nom').replace('a-t-il le groupe', 'y a-t-il le groupe')); return; }
    if (y) { if (!!+y.dataset.y === r.ok) { if (ri < R.length - 1) { ri++; step = 0; draw(); fb(el, true, `<b>Bien vu.</b> ${r.w}`); } else { done = true; draw(); fb(el, true, `<b>Contrôle terminé.</b> ${r.w}`); solve(); } } else fb(el, false, `Relis les trois lettres surlignées : <code>r</code> lire, <code>w</code> modifier, <code>x</code> exécuter ou entrer. Un tiret veut dire non.`); } });
  draw(); fb(el, true, 'D\'abord : quelle partie des droits s\'applique à cette personne ?');
};

// ===================================================================== 7. blpipe : brancher des commandes avec |
// opts.rounds = [{ q, start, ref, pool: [], w }]
let pipeLab = null;
const pipeRun = cmd => { pipeLab = pipeLab || X.createLab({ routers: {} }); return X.runAs(pipeLab, 'labo', 'alternant', cmd, '/var/log/aurora').out; };
W.blpipe = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, ch = [], done = false, wait = false;
  el.innerHTML = '<div class="game blx-g"><div class="blx-g-q"></div><div class="blx-g-chain" aria-label="Ta ligne de commande"></div><div class="blx-g-pool"></div><div class="blx-g-res"><small>Ce qui s\'affiche</small><pre tabindex="0" aria-label="Sortie"></pre></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; $(el, '.blx-g-q').innerHTML = head(ri, R.length, r.q);
    $(el, '.blx-g-chain').innerHTML = `<code>${esc(r.start)}</code>` + ch.map((c, k) => `<span class="blx-g-bar">|</span><button type="button" data-k="${k}" aria-label="Retirer ${esc(r.pool[c])}">${esc(r.pool[c])} ×</button>`).join('');
    const out = pipeRun([r.start, ...ch.map(c => r.pool[c])].join(' | ')), n = out ? out.trimEnd().split('\n').length : 0; $(el, '.blx-g-res pre').textContent = n > 9 ? out.split('\n').slice(0, 8).join('\n') + `\n… (${n} lignes)` : out || '(rien)';
    const win = ch.length && out === pipeRun(r.ref); if (win) { if (ri < R.length - 1) wait = true; else done = true; }
    $(el, '.blx-g-pool').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Question suivante</button>' : done ? '' : r.pool.map((c, k) => `<button type="button" class="chip blx-g-pc" data-p="${k}">| ${esc(c)}</button>`).join('');
    if (win) { fb(el, true, `<b>C'est la réponse.</b> ${r.w}`); if (done) solve(); } else fb(el, true, ch.length ? 'Pas encore la réponse. Ajoute une étape, ou clique une étape pour la retirer.' : 'Clique une commande : elle se branche au bout de la ligne.'); };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; ch = []; wait = false; draw(); return; } if (done || wait) return; const p = e.target.closest('[data-p]'), k = e.target.closest('[data-k]'); if (p && ch.length < 4) { ch.push(+p.dataset.p); draw(); } else if (k) { ch.splice(+k.dataset.k, 1); draw(); } });
  draw();
};

// ===================================================================== 8. blman : trouver une option dans une vraie page d'aide
// opts.rounds = [{ cmd, q, find: 'début de la ligne d'option', w }]
let manLab = null;
W.blman = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, done = false; manLab = manLab || X.createLab({ routers: {} });
  el.innerHTML = '<div class="game blx-g"><div class="blx-g-q"></div><div class="blx-g-man" role="group" aria-label="Page d\'aide"></div><div class="gfb" aria-live="polite"></div></div>';
  const draw = () => { const r = R[ri]; const L2 = X.runAs(manLab, 'labo', 'alternant', r.cmd + ' --help').out.trimEnd().split('\n'); $(el, '.blx-g-q').innerHTML = head(ri, R.length, r.q);
    $(el, '.blx-g-man').innerHTML = `<div class="blx-g-manc">$ ${esc(r.cmd)} --help</div>` + L2.map(l => /^\s+-/.test(l) ? `<button type="button" data-h="${l.trim().startsWith(r.find) ? 1 : 0}">${esc(l)}</button>` : `<div>${esc(l) || '&nbsp;'}</div>`).join(''); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-h]'); if (!b || done) return; const r = R[ri]; if (b.dataset.h !== '1') { fb(el, false, r.no || 'Cette option fait autre chose. Cherche un mot anglais proche de la question.'); return; } if (ri < R.length - 1) { ri++; draw(); fb(el, true, `<b>Trouvé.</b> ${r.w}`); } else { b.classList.add('y'); done = true; fb(el, true, `<b>Tu sais chercher dans l'aide.</b> ${r.w}`); solve(); } });
  draw(); fb(el, true, 'Clique la ligne de l\'option qui répond à la question.');
};

// ===================================================================== 9. blsvc : « maintenant » et « au démarrage », deux interrupteurs différents
// opts.rounds = [{ q, on, boot, want: { on, boot } , w }]
W.blsvc = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let ri = 0, on, boot, log = [], done = false, wait = false; const load = () => { on = R[ri].on; boot = R[ri].boot; log = []; };
  const C = [['start', 'démarre maintenant'], ['stop', 'arrête maintenant'], ['enable', 'active au démarrage'], ['disable', 'désactive au démarrage'], ['reboot', 'redémarre la machine']];
  el.innerHTML = '<div class="game blx-g"><div class="blx-g-q"></div><div class="blx-g-sw"></div><div class="blx-g-shell"></div><div class="blx-g-pool"></div><div class="gfb" aria-live="polite"></div></div>';
  const lamp = (t, v, a, b) => `<div class="${v ? 'on' : ''}"><i aria-hidden="true"></i><b>${t}</b><span>${v ? a : b}</span></div>`;
  const draw = () => { $(el, '.blx-g-q').innerHTML = head(ri, R.length, R[ri].q); $(el, '.blx-g-sw').innerHTML = lamp('En ce moment', on, 'active (running)', 'inactive (dead)') + lamp('Au démarrage', boot, 'enabled', 'disabled'); $(el, '.blx-g-shell').innerHTML = log.slice(-4).map(l => `<div><i>$</i> ${l}</div>`).join('') || '<div><i>$</i> <u></u></div>';
    $(el, '.blx-g-pool').innerHTML = wait ? '<button type="button" class="btn sm" data-next>Cas suivant</button>' : done ? '' : C.map(([c, t], i) => `<button type="button" class="chip blx-g-sv" data-v="${i}"><code>${c === 'reboot' ? c : 'systemctl ' + c}</code><small>${t}</small></button>`).join(''); };
  el.addEventListener('click', e => { if (e.target.closest('[data-next]')) { ri++; wait = false; load(); draw(); fb(el, true, 'Nouveau cas.'); return; } const b = e.target.closest('[data-v]'); if (!b || done || wait) return; const v = +b.dataset.v; if (v === 0) on = true; if (v === 1) on = false; if (v === 2) boot = true; if (v === 3) boot = false; if (v === 4) on = boot; log.push('sudo ' + (v === 4 ? 'reboot' : `systemctl ${C[v][0]} cups`));
    const r = R[ri]; const did = !r.reboot || v === 4; if (on === r.want.on && boot === r.want.boot && did) { if (ri < R.length - 1) wait = true; else done = true; fb(el, true, `<b>Oui.</b> ${r.w}`); if (done) solve(); }
    else fb(el, true, v === 4 ? `La machine a redémarré. Le service était <code>${boot ? 'enabled' : 'disabled'}</code> : il ${boot ? 's\'est relancé tout seul' : 'est resté éteint'}.` : v < 2 ? 'Tu as changé « en ce moment ». « Au démarrage » n\'a pas bougé.' : 'Tu as changé « au démarrage ». « En ce moment » n\'a pas bougé.'); draw(); });
  load(); draw(); fb(el, true, 'Essaie les commandes et regarde quel voyant change.');
};

// ===================================================================== 10. bltrace : la trace pour le portfolio (gardée dans ce navigateur seulement)
// opts = { id: 'btslinux-1', codes: 'B1.2.b', ex: ['fait', 'pourquoi', 'vérifié'] }
W.bltrace = (el, o = {}, solve = () => {}) => {
  const key = 'uptime-trace-' + o.id; let v = ['', '', ''], done = false; try { v = JSON.parse(localStorage.getItem(key)) || v; } catch (e) { /* stockage indisponible : la trace reste à l'écran */ }
  const F = ['Ce que j\'ai fait', 'Pourquoi', 'Comment je l\'ai vérifié']; const uid = 'blt' + Math.random().toString(36).slice(2, 7);
  el.innerHTML = `<div class="game blx-g blx-g-trace"><p class="blx-g-tnote">Compétence travaillée : <b>${o.codes}</b>. Écris une phrase par case, comme si tu l'expliquais à un jury.</p>${F.map((f, i) => `<label for="${uid}${i}"><b>${f}</b><textarea id="${uid}${i}" data-i="${i}" rows="2" maxlength="400">${esc(v[i])}</textarea></label>`).join('')}<div class="blx-g-act"><button type="button" class="btn ghost sm" data-ex>Voir un exemple</button><button type="button" class="btn ghost sm" data-copy>Copier</button><button type="button" class="btn sm" data-save>Garder ma trace</button></div><div class="blx-g-ex" hidden>${o.ex.map((x, i) => `<p><b>${F[i]}.</b> ${x}</p>`).join('')}</div><div class="gfb" aria-live="polite"></div></div>`;
  const read = () => [...el.querySelectorAll('textarea')].map(t => t.value.trim());
  el.addEventListener('click', e => { if (e.target.closest('[data-ex]')) { const x = $(el, '.blx-g-ex'); x.hidden = !x.hidden; return; } const t = read(); if (e.target.closest('[data-copy]')) { const s = F.map((f, i) => `${f} : ${t[i]}`).join('\n'); const p = navigator.clipboard && navigator.clipboard.writeText(s); if (p) p.then(() => fb(el, true, 'Trace copiée. Colle-la dans ton portfolio.'), () => fb(el, false, 'La copie est bloquée par le navigateur. Sélectionne le texte à la main.')); return; }
    if (!e.target.closest('[data-save]')) return; const k = t.findIndex(x => x.length < 15); if (k >= 0) { fb(el, false, `Il manque une vraie phrase dans « ${F[k]} ». L'exemple peut t'aider, mais écris avec tes mots.`); el.querySelector(`[data-i="${k}"]`).focus(); return; }
    let ok = true; try { localStorage.setItem(key, JSON.stringify(t)); } catch (er) { ok = false; } fb(el, true, ok ? '<b>Trace gardée dans ce navigateur.</b> Copie-la aussi dans ton portfolio : vider le navigateur l\'effacerait.' : '<b>Trace prête.</b> Ce navigateur refuse de la garder : copie-la dans ton portfolio.'); if (!done) { done = true; solve(); } });
  fb(el, true, 'Trois phrases suffisent. Pas de mot de passe ni de donnée personnelle dans une trace.');
};
})(typeof window !== 'undefined' ? window : globalThis);
