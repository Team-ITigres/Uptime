/* Uptime · Le centre de services (BTS SIO SISR) — partie Assistance de la console : tableau de bord, liste et fiche des tickets, téléphone,
   approbations, base de connaissances, statistiques, niveaux de services et matrice de priorité.
   S'inscrit dans les registres de console.js. Le modèle est dans sim-tickets.js : ici, on affiche et on appelle V.act(op, args). */
(function (G) {
'use strict';
const X = G.CSU, Q = X.q, UI = X.ui, T = X.time, { ACT, MODALS } = UI; const { esc, norm, num } = X.util;
const { ic, btn, goBtn, lk, banner, opts, fld, ro, badge, head, page, box, missing, sheet, rows, inp, sel, area, val, saveBar, addBar, table, link, filter, hit } = UI.c;

UI.nav('assist', ['Tableau de bord', 'home', 'chart']); UI.nav('assist', ['Tickets', 'tickets', 'list']); UI.nav('assist', ['Créer un ticket', 'ticket/new', 'plus']); UI.nav('assist', ['Téléphone', 'phone', 'phone']); UI.nav('assist', ['Statistiques', 'stats', 'chart']);
UI.nav('tools', ['Base de connaissances', 'kb', 'folder']); UI.nav('conf', ['Niveaux de services', 'sla', 'clock']); UI.nav('conf', ['Matrice de priorité', 'matrix', 'apps']);

// ===================================================================== morceaux partagés
const TST = { Nouveau: 'info', 'En cours (Attribué)': 'ok', 'En cours (Planifié)': 'info', 'En attente': 'warn', Résolu: 'mut', Clos: 'mut' };
const tstat = s => `<span class="csu-st ${TST[s]}"><i></i>${esc(s)}</span>`;
const pri = n => `<span class="csu-pri p${n}">${X.PRI[n]}</span>`;
const mut = t => `<span class="csu-mut">${t}</span>`;
X.initials = n => String(n || '?').replace(/\(.*\)/, '').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const av = (L, login) => `<span class="csu-av2 ${login === L.me ? 'me' : ''}" aria-hidden="true">${esc(X.initials(X.userName(L, login)))}</span>`;
const nl = t => esc(t).replace(/\n/g, '<br>');
const techs = L => Object.values(X.GROUPS).flatMap(g => g[1]).map(l => [l, X.userName(L, l)]);
const groups = Object.entries(X.GROUPS).map(([k, g]) => [k, g[0]]);
const who = (L, t) => [X.userName(L, t.tech), X.groupName(t.group), X.supName(L, t.sup)].filter(Boolean).map(esc).join('<br>') || mut('personne');
const slaTxt = (L, t) => { const i = X.slaInfo(L, t); return t.solved ? (i.ttrOk ? 'Résolu dans le délai' : 'Résolu en retard') : i.paused ? 'Délai suspendu' : i.left < 0 ? `En retard de ${T.dur(-i.left)}` : `Reste ${T.dur(i.left)}`; };
const slaBar = (L, t) => { const i = X.slaInfo(L, t); return `<div class="csu-sla ${i.lvl}" title="À résoudre avant le ${T.fr(i.ttrDue)}"><span class="csu-bar ${i.lvl === 'ko' ? 'ko' : i.lvl === 'warn' ? 'warn' : ''}"><i style="width:${i.used}%"></i></span><small>${slaTxt(L, t)}</small></div>`; };
UI.ticketRows = (L, list) => rows(['ID', 'Titre', 'Statut', 'Priorité', 'Date d\'ouverture', 'Attribué à'], list.map(t => [String(t.id), lk(esc(t.title), 'ticket/' + t.id), tstat(t.status), pri(t.pri), T.fr(t.open), who(L, t)]), 'Aucun ticket');
// appel en cours ou qui sonne, rappelé dans la barre du haut
UI.topCall = V => { const L = V.L, live = X.live(L), r = Object.keys(L.calls).find(k => L.calls[k].st === 'ring'); return live || r ? `<button type="button" class="csu-tcall ${live ? 'live' : ''}" data-go="phone">${ic('phone', 'sm')}<span>${live ? 'Appel en cours' : 'Appel entrant'}</span></button>` : ''; };

// ===================================================================== tableau de bord
UI.page('home', {
  url: () => 'central.php',
  v: V => {
    const L = V.L, open = L.tickets.filter(X.OPEN), S = X.stats(L), late = open.filter(t => X.slaInfo(L, t).lvl === 'ko'), n = s => open.filter(t => s(t)).length;
    const tile = (k, t, i, f, c = '') => `<button type="button" class="csu-tile ${c}" data-a="tkfilter" data-x="${f}">${ic(i)}<b>${num(k)}</b><span>${esc(t)}</span></button>`;
    const todo = open.slice().sort((a, b) => X.slaInfo(L, a).left - X.slaInfo(L, b).left).slice(0, 7);
    return page(head('Tableau de bord', 'chart', goBtn('Créer un ticket', 'ticket/new', { i: 'plus', pri: 1 })),
      `<div class="csu-tiles">${tile(n(t => t.status === 'Nouveau'), 'Nouveaux', 'bell', 'new', n(t => t.status === 'Nouveau') ? 'warn' : '')}${tile(n(t => /cours/.test(t.status)), 'En cours', 'headset', 'cur')}${tile(n(t => t.status === 'En attente'), 'En attente', 'clock', 'wait')}${tile(late.length, 'Hors délai', 'warn', 'late', late.length ? 'warn' : '')}${tile(n(t => t.tech === L.me), 'À moi', 'user', 'me')}</div>`,
      `<div class="csu-dgrid"><section class="csu-card wide"><h2>À traiter en premier</h2>${rows(['ID', 'Titre', 'Priorité', 'Demandeur', 'Délai de résolution'], todo.map(t => [String(t.id), lk(esc(t.title), 'ticket/' + t.id), pri(t.pri), esc(X.userName(L, t.by)), slaBar(L, t)]), 'Aucun ticket ouvert. Profite-en pour relire la base de connaissances.')}</section>
      <section class="csu-card"><h2>Les tickets par catégorie</h2><div class="csu-hbars">${S.by.slice(0, 7).map(([c, k]) => `<div><span>${esc(c)}</span><i style="width:${Math.max(4, Math.round(100 * k / S.by[0][1]))}%"></i><b>${k}</b></div>`).join('')}</div></section>
      <section class="csu-card"><h2>Qualité du service</h2><div class="csu-qual"><b>${S.ttr} %</b><div><span class="csu-bar ${S.ttr < 90 ? 'warn' : ''}"><i style="width:${S.ttr}%"></i></span><p>des tickets résolus dans leur délai, pour un objectif de 90 %. ${lk('Voir les statistiques', 'stats')}</p></div></div></section></div>`);
  },
});
const FL = { new: ['Nouveaux', t => t.status === 'Nouveau'], cur: ['En cours', t => /cours/.test(t.status)], wait: ['En attente', t => t.status === 'En attente'], late: ['Hors délai', (t, L) => X.OPEN(t) && X.slaInfo(L, t).lvl === 'ko'], me: ['À moi', (t, L) => X.OPEN(t) && t.tech === L.me], open: ['Tous les tickets ouverts', X.OPEN], all: ['Tous, y compris clos', () => true] };
ACT.tkfilter = (V, x) => { V.ui.q.tkf = x; V.go('tickets'); };

// ===================================================================== liste des tickets
UI.page('tickets', {
  url: () => 'ticket.php',
  v: V => {
    const L = V.L, f = FL[V.ui.q.tkf] ? V.ui.q.tkf : 'open', list = L.tickets.filter(t => FL[f][1](t, L) && hit(V, 'tk', t.title, t.id, t.content, X.userName(L, t.by), t.cat));
    if (!V.ui.sort.tk) V.ui.sort.tk = { c: 0, d: true };
    return page(head('Tickets', 'headset', goBtn('Créer un ticket', 'ticket/new', { i: 'plus', pri: 1 })),
      `<div class="csu-filters">${filter(V, 'tk', 'Rechercher un titre, un nom, un mot')}<select data-q="tkf" aria-label="Vue">${opts(Object.entries(FL).map(([k, d]) => [k, d[0]]), f)}</select></div>`,
      table(V, list, [{ t: 'ID', s: t => t.id, v: t => t.id }, { t: 'Titre', s: t => t.title, v: t => lk(`<b>${esc(t.title)}</b>`, 'ticket/' + t.id), cls: 'w200' }, { t: 'Statut', s: t => X.TICKET_STATES.indexOf(t.status), v: t => tstat(t.status) }, { t: 'Priorité', s: t => t.pri, v: t => pri(t.pri) }, { t: 'Temps de résolution', s: t => X.slaInfo(L, t).left, v: t => slaBar(L, t) },
        { t: 'Demandeur', s: t => X.userName(L, t.by), v: t => esc(X.userName(L, t.by)) }, { t: 'Attribué à', s: t => X.userName(L, t.tech), v: t => who(L, t) }, { t: 'Catégorie', s: t => t.cat, v: t => esc(t.cat) || mut('à choisir'), cls: 'wrap' }, { t: 'Date d\'ouverture', s: t => t.open, v: t => T.fr(t.open) }], { key: 'tk', size: 15, empty: 'Aucun ticket dans cette vue' }));
  },
});

// ===================================================================== créer un ticket
const NEW = 'new:ticket';
const itemOptions = L => Q.alive(L).slice().sort((a, b) => a.name.localeCompare(b.name)).map(a => [a.it + '|' + a.id, `${a.name} (${X.kind(a.it)})`]);
const pickItem = (V, k, act, x) => `<div class="csu-inline"><select data-q="${k}" aria-label="Élément à associer">${opts(itemOptions(V.L), V.ui.q[k], '-----')}</select>${btn('Associer', act, { x, i: 'link' })}</div>`;
const urgOpts = [5, 4, 3, 2, 1].map(n => [n, X.URG[n]]), impOpts = [5, 4, 3, 2, 1].map(n => [n, X.IMP[n]]);
const userOpts = L => L.users.map(u => [u.login, u.name]);
const factsHTML = L => Object.keys(L.calls).filter(k => L.calls[k].said.length).map(k => { const D = X.CALLS[k], f = X.facts(L, k); return f.length ? box(`Mes notes : ${esc(D.who ? X.userName(L, D.who) : D.name)}`, 'phone', `<dl class="csu-dl">${f.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>`) : ''; }).join('');
const newTicket = V => {
  const L = V.L, items = V.ui.newItems || [], u = +val(V, NEW, null, 'urg') || 3, i = +val(V, NEW, null, 'imp') || 3, notes = factsHTML(L);
  return page(head('Créer un ticket', 'headset'), `<div class="${notes ? 'csu-tk' : ''}"><div class="csu-form solo" data-rec="${NEW}"><div class="csu-grid">
    ${fld('Demandeur', sel(V, NEW, null, 'by', userOpts(L), { label: 'Demandeur' }), { req: 1, help: 'La personne qui a le problème, pas toi' })}${fld('Source de la demande', sel(V, NEW, { src: 'Helpdesk' }, 'src', X.SOURCES, { label: 'Source', noempty: 1 }), { help: 'Comment la demande est arrivée' })}
    ${fld('Type', sel(V, NEW, { type: 'Incident' }, 'type', ['Incident', 'Demande'], { label: 'Type', noempty: 1 }))}${fld('Catégorie', sel(V, NEW, null, 'cat', X.TICKET_CATS, { label: 'Catégorie' }))}
    ${fld('Urgence', sel(V, NEW, { urg: 3 }, 'urg', urgOpts, { label: 'Urgence', noempty: 1 }))}${fld('Impact', sel(V, NEW, { imp: 3 }, 'imp', impOpts, { label: 'Impact', noempty: 1 }))}
    ${fld('Priorité', ro(pri(X.MATRIX[u][i])), { help: 'Calculée par la matrice' })}${fld('Attribué à', sel(V, NEW, null, 'tech', techs(L), { label: 'Attribué à' }))}
    ${fld('Titre', inp(V, NEW, null, 'title', { label: 'Titre', ph: 'Le symptôme et le lieu' }), { req: 1, full: 1 })}${fld('Description', area(V, NEW, null, 'content', { label: 'Description', rows: 5, ph: 'Des faits : quoi, où, depuis quand, qui est touché.' }), { req: 1, full: 1 })}
    ${fld('Éléments', `${items.length ? `<div class="csu-chips">${items.map((k, n) => `<span class="csu-chip">${link(L, k.t, k.id)}${btn('', 'newitemdel', { x: n, i: 'x', aria: 'Retirer cet élément', cls: 'ghost' })}</span>`).join('')}</div>` : ''}${pickItem(V, 'newitem', 'newitem', '')}`, { full: 1 })}
  </div>${addBar('ticketadd')}</div>${notes ? `<aside class="csu-notes">${notes}</aside>` : ''}</div>`);
};
ACT.ticketfor = (V, x) => { const [t, id] = x.split('|'); V.ui.newItems = [{ t, id: +id }]; V.go('ticket/new'); };
ACT.newitem = V => { const v = V.ui.q.newitem; if (!v) return V.toast('Choisis d\'abord un élément.', 'err'); const [t, id] = v.split('|'), l = V.ui.newItems = V.ui.newItems || []; if (!l.some(i => i.t === t && i.id === +id)) l.push({ t, id: +id }); V.ui.q.newitem = ''; V.paint(); };
ACT.newitemdel = (V, x) => { V.ui.newItems.splice(+x, 1); V.paint(); };
ACT.ticketadd = V => { const id = UI.save(V, NEW, 'ticket.add', d => { if (!d.by) X.util.err('Le demandeur est obligatoire : qui a le problème ?'); return Object.assign(d, { items: V.ui.newItems || [] }); }, n => `Votre ticket a bien été enregistré. (Ticket : ${n})`); if (id !== undefined) { V.ui.newItems = []; V.go('ticket/' + id); } };
const save0 = UI.save; UI.save = (V, ...a) => { try { return save0(V, ...a); } catch (e) { if (!e.gp) throw e; V.toast(esc(e.message), 'err'); return undefined; } };

// ===================================================================== fiche d'un ticket
const KIND = [['Suivi', 'Répondre', 'reply'], ['Tâche', 'Créer une tâche', 'list'], ['Solution', 'Ajouter une solution', 'ok']];
const lintHTML = (text, kind, priv) => { if (!String(text || '').trim()) return ''; const l = X.lint(text, { pub: !priv && kind !== 'Tâche' }), miss = kind === 'Solution' ? X.TPL.sol.filter(h => !X.filled(text, 'sol').includes(h)) : priv && /Constat\s*:/i.test(text) ? X.TPL.esc.filter(h => !X.filled(text, 'esc').includes(h)) : []; return l.map(z => `<p class="${z.k}">${ic('warn', 'xs')}<span>${esc(z.m)}</span></p>`).join('') + (miss.length ? `<p class="mut">${ic('info', 'xs')}<span>Reste à remplir : ${miss.join(', ')}.</span></p>` : '') || `<p class="ok">${ic('ok', 'xs')}<span>${kind === 'Solution' ? 'Les trois rubriques sont remplies.' : 'Rien à signaler à la relecture.'}</span></p>`; };
UI.live = (V, key, t) => { const n = V.root.querySelector(`[data-lint="${key}"]`); if (!n || t.dataset.f !== 'text' && t.dataset.f !== 'body') return; const d = V.ui.dr[key] || {}; n.innerHTML = key.startsWith('tr:') ? lintHTML(d.text, V.ui.q['k.' + key.slice(3)] || 'Suivi', d.priv) : kbLint(d.body); };
const msg = (V, t, f, first) => {
  const L = V.L, me = f.by === L.me, tech = Object.values(X.GROUPS).some(g => g[1].includes(f.by));
  return `<article class="csu-msg ${f.kind === 'Solution' ? 'sol' : ''} ${tech ? 'me' : ''} ${f.priv ? 'priv' : ''} ${f.ko ? 'ko' : ''}">${av(L, f.by)}<div><header><b>${esc(X.userName(L, f.by))}</b><span>${T.fr(f.t)}</span>${first ? badge('Description', 'info') : f.kind !== 'Suivi' ? badge(esc(f.kind), f.kind === 'Solution' ? 'ok' : 'info') : ''}${f.priv ? badge(ic('lock', 'xs') + 'Privé', 'warn') : ''}</header><p>${nl(f.text)}</p></div></article>`;
};
const TABS = {
  '': (V, t) => {
    const L = V.L, r = 'tr:' + t.id, k = V.ui.q['k.' + t.id] || 'Suivi', d = V.ui.dr[r] || {}, open = X.OPEN(t);
    const reply = open ? `<div class="csu-reply" data-rec="${r}"><div class="csu-kinds" role="group" aria-label="Type de réponse">${KIND.map(([v, txt, i]) => `<button type="button" data-a="rkind" data-x="${t.id}|${v}" class="${v === k ? 'on' : ''}" aria-pressed="${v === k}">${ic(i, 'sm')}<span>${txt}</span></button>`).join('')}</div>
      ${area(V, r, null, 'text', { label: 'Texte de la réponse', rows: k === 'Solution' ? 6 : 4, ph: k === 'Solution' ? 'Cause, ce qui a été fait, comment c\'est vérifié.' : k === 'Tâche' ? 'Ce qui reste à faire, et par qui.' : 'Un message clair pour le demandeur.' })}
      <div class="csu-lint" data-lint="${r}" aria-live="polite">${lintHTML(d.text, k, d.priv)}</div>
      <div class="csu-btnrow">${k === 'Solution' ? btn('Modèle de solution', 'tktpl', { x: t.id + '|sol', i: 'doc', cls: 'ghost' }) : `<label class="csu-chk1"><input type="checkbox" data-f="priv" ${d.priv ? 'checked' : ''}><span>Privé : visible des techniciens seulement</span></label>${btn('Modèle d\'escalade', 'tktpl', { x: t.id + '|esc', i: 'doc', cls: 'ghost' })}`}${btn('Ajouter', 'tkreply', { x: t.id + '|' + k, i: 'send', pri: 1 })}</div></div>`
      : `<div class="csu-reply closed">${ic(t.status === 'Clos' ? 'lock' : 'ok')}<p>${t.status === 'Clos' ? 'Ticket clos : le demandeur a accepté la solution.' : 'Ticket résolu. Il se fermera avec l\'accord du demandeur, ou après cinq jours ouvrés sans réponse.'}</p>${btn('Rouvrir', 'tkreopen', { x: t.id, i: 'undo' })}</div>`;
    return `<div class="csu-tk"><div class="csu-thread">${msg(V, t, { by: t.by, t: t.open, text: t.content }, 1)}${t.fu.map(f => msg(V, t, f)).join('')}${reply}</div>${sidePanel(V, t)}</div>`;
  },
  sla: (V, t) => {
    const L = V.L, i = X.slaInfo(L, t), line = (h, due, ok, end, left) => `<div class="csu-slab ${ok ? 'ok' : 'ko'}"><h4>${h}</h4><p><b>${end ? T.fr(end) : left >= 0 ? 'Il reste ' + T.dur(left) : 'Dépassé de ' + T.dur(-left)}</b></p><small>Échéance : ${T.fr(due)}</small></div>`;
    return box('Délais promis pour cette priorité', 'clock', `<p>Priorité ${pri(t.pri)} : prise en charge sous ${T.dur(i.tto)}, résolution sous ${T.dur(i.ttr)}, en heures d'ouverture (${X.HOURS.label}).</p><div class="csu-slas">${line('Temps de prise en charge', i.ttoDue, i.ttoOk, t.taken, i.leftO)}${line('Temps de résolution', i.ttrDue, i.ttrOk, t.solved, i.left)}</div>`)
      + box('Temps en attente', 'play', t.waits.length ? rows(['Du', 'Au'], t.waits.map(([a, b]) => [T.fr(a), b ? T.fr(b) : 'en cours'])) + `<p>Total suspendu : <b>${T.dur(i.wait)}</b>. L'échéance recule d'autant.</p>` : '<p class="csu-mut">Ce ticket n\'a jamais été mis en attente.</p>');
  },
  valid: (V, t) => {
    const L = V.L, v = t.valid, k = 'val:' + t.id;
    return (v ? rows(['Statut', 'Approbateur', 'Demande', 'Réponse'], [[badge(esc(v.st), v.st === 'Acceptée' ? 'ok' : v.st === 'Refusée' ? 'ko' : 'warn'), esc(X.userName(L, v.to)), esc(v.text), esc(v.note) || mut('pas encore de réponse')]]) : banner('info', 'Aucune approbation demandée. Elle sert quand la décision ne t\'appartient pas : un droit, un achat, une dérogation.'))
      + (X.OPEN(t) && (!v || v.st === 'Refusée') ? box('Envoyer une demande d\'approbation', 'send', `<div data-rec="${k}"><div class="csu-grid">${fld('Approbateur', sel(V, k, null, 'to', L.users.filter(u => /Responsable|Direct|DSI/.test(u.title)).map(u => [u.login, `${u.name} (${u.dept})`]), { label: 'Approbateur' }), { req: 1 })}${fld('Commentaires', area(V, k, null, 'text', { label: 'Commentaires', rows: 3, ph: 'Qui demande quoi, pour quel besoin, jusqu\'à quand.' }), { req: 1, full: 1 })}</div>${addBar('valsend', t.id)}</div>`) : '');
  },
  kb: (V, t) => {
    const L = V.L, q = V.ui.q['kbt.' + t.id] == null ? t.title : V.ui.q['kbt.' + t.id], res = X.kbSearch(L, q).slice(0, 6);
    return box('Articles liés au ticket', 'link', t.kb.length ? `<ul class="csu-ul">${t.kb.map(id => `<li>${ic('folder', 'sm')} ${lk(esc((Q.kb(L, id) || {}).title), 'kb/' + id)}</li>`).join('')}</ul>` : '<p class="csu-mut">Aucun article lié.</p>')
      + box('Chercher une solution déjà connue', 'search', `<div class="csu-fs">${ic('search')}<input type="search" data-q="kbt.${t.id}" data-rr value="${esc(q)}" aria-label="Chercher dans la base de connaissances" autocomplete="off"></div>` + rows(['Article', 'Mis à jour', ''], res.map(a => [lk(esc(a.title), 'kb/' + a.id), T.fr(a.upd).slice(0, 10), t.kb.includes(a.id) ? badge('lié', 'ok') : btn('Lier au ticket', 'kblink', { x: a.id + '|' + t.id, i: 'link' })]), 'Aucun article ne contient ces mots'))
      + `<div class="csu-btnrow">${btn('Écrire un article à partir de ce ticket', 'kbfrom', { x: t.id, i: 'plus' })}</div>`;
  },
  hist: (V, t) => rows(['Date', 'Auteur', 'Champ', 'Changement'], t.log.slice().reverse().map(h => [T.fr(h.t), esc(X.userName(V.L, h.by)), esc(h.f), `${h.o ? `<s>${esc(h.o)}</s> ${ic('chevr', 'xs')} ` : ''}${esc(h.n) || mut('vidé')}`])),
};
const sidePanel = (V, t) => {
  const L = V.L, k = 'tk:' + t.id, q = 'titem.' + t.id, lq = 'tlink.' + t.id, u = +val(V, k, t, 'urg'), i = +val(V, k, t, 'imp'), d = V.ui.dr[k] || {}, st = val(V, k, t, 'status'), p = 'pri' in d ? +d.pri : 'urg' in d || 'imp' in d ? X.MATRIX[u][i] : t.pri;
  const sec = (id, title, body) => { const o = V.ui.q['s.' + id] !== 'off'; return `<section class="csu-fold ${o ? 'open' : ''}"><h3><button type="button" data-a="acc" data-x="${id}" aria-expanded="${o}">${title}${ic('chev', 'sm ' + (o ? 'open' : ''))}</button></h3>${o ? `<div>${body}</div>` : ''}</section>`; };
  return `<aside class="csu-side acc" data-rec="${k}">
    ${sec('tk', 'Ticket', `${fld('Statut', sel(V, k, t, 'status', X.TICKET_STATES, { label: 'Statut', noempty: 1 }))}${st === 'En attente' ? fld('Raison', sel(V, k, t, 'why', X.WAITS, { label: 'Raison de l\'attente' }), { req: 1 }) : ''}${fld('Type', sel(V, k, t, 'type', ['Incident', 'Demande'], { label: 'Type', noempty: 1 }))}${fld('Catégorie', sel(V, k, t, 'cat', X.TICKET_CATS, { label: 'Catégorie' }))}${fld('Urgence', sel(V, k, t, 'urg', urgOpts, { label: 'Urgence', noempty: 1 }))}${fld('Impact', sel(V, k, t, 'imp', impOpts, { label: 'Impact', noempty: 1 }))}${fld('Priorité', `<select data-f="pri" aria-label="Priorité" class="p${p}">${opts([6, 5, 4, 3, 2, 1].map(n => [n, X.PRI[n]]), p)}</select>`, { help: p === X.MATRIX[u][i] ? 'Calculée par la matrice' : 'Choisie à la main' })}${fld('Source', ro(esc(t.src)))}`)}
    ${sec('act', 'Acteurs', `${fld('Demandeur', ro(lk(esc(X.userName(L, t.by)), 'user/' + t.by)))}${fld('Technicien', sel(V, k, t, 'tech', techs(L), { label: 'Technicien' }))}${fld('Groupe', sel(V, k, t, 'group', groups, { label: 'Groupe' }))}${fld('Fournisseur', sel(V, k, t, 'sup', L.suppliers.map(s => [s.id, s.name]), { label: 'Fournisseur' }))}`)}
    ${saveBar(V, k, 'tksave', t.id)}
    ${sec('sla', 'Niveaux de services', slaBar(L, t) + `<p class="csu-small">À résoudre avant le ${T.fr(X.slaInfo(L, t).ttrDue)}</p>`)}
    ${sec('it', 'Éléments', `<div class="csu-chips">${t.items.map(z => `<span class="csu-chip">${link(L, z.t, z.id)}</span>`).join('') || mut('aucun')}</div>${pickItem(V, q, 'tkitem', t.id)}${X.OPEN(t) && t.items.some(z => { const P = X.PCS[X.label(L, z.t, z.id)]; return P && P.on(L); }) ? btn('Prendre la main sur ce poste', 'tkremote', { x: t.id, i: 'screen' }) : ''}`)}
    ${sec('ln', 'Tickets liés', `${t.links.length ? `<ul class="csu-ul">${t.links.map(z => `<li>${esc(X.LINKS[z.k])} ${lk(z.id + ' · ' + esc((Q.ticket(L, z.id) || {}).title), 'ticket/' + z.id)}${btn('', 'tkunlink', { x: t.id + '|' + z.id, i: 'x', aria: 'Retirer ce lien', cls: 'ghost' })}</li>`).join('')}</ul>` : ''}<div class="csu-inline"><select data-q="${lq}.k" aria-label="Type de lien">${opts(Object.entries(X.LINKS), V.ui.q[lq + '.k'] || 'dup')}</select><select data-q="${lq}" aria-label="Ticket à lier">${opts(L.tickets.filter(z => z !== t && X.OPEN(z)).map(z => [z.id, z.id + ' · ' + z.title]), V.ui.q[lq], '-----')}</select>${btn('Lier', 'tklink', { x: t.id, i: 'link' })}</div>`)}</aside>`;
};
UI.page('ticket', {
  nav: (L, p) => p[1] === 'new' ? 'ticket/new' : 'tickets', crumb: (L, p) => p[1] === 'new' ? '' : 'Ticket ' + p[1], url: p => 'ticket.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'ticket:' + p[1],
  v: (V, p) => {
    if (p[1] === 'new') return newTicket(V);
    const L = V.L, t = Q.ticket(L, p[1]); if (!t) return missing('Ticket'); const tab = TABS[p[2] || ''] ? p[2] || '' : '';
    return page(head(esc(t.title), 'headset', tstat(t.status) + pri(t.pri), `Ticket ${t.id} · ${esc(t.type)} · ${esc(t.cat || 'sans catégorie')}`), sheet('ticket/' + t.id, tab, [['', 'Ticket', 1 + t.fu.length], ['sla', 'Délais'], ['valid', 'Approbations', t.valid ? 1 : 0], ['kb', 'Base de connaissances', t.kb.length], ['hist', 'Historique', t.log.length]], TABS[tab](V, t)));
  },
});
Object.assign(ACT, {
  acc: (V, x) => { V.ui.q['s.' + x] = V.ui.q['s.' + x] === 'off' ? '' : 'off'; V.paint(); },
  rkind: (V, x) => { const [id, k] = x.split('|'); V.ui.q['k.' + id] = k; V.paint(); const a = V.root.querySelector('.csu-reply textarea'); if (a) a.focus({ preventScroll: true }); },
  tktpl: (V, x) => { const [id, k] = x.split('|'), key = 'tr:' + id, d = V.ui.dr[key] = V.ui.dr[key] || {}; if (String(d.text || '').trim()) return V.toast('Le texte n\'est pas vide : efface-le avant d\'insérer un modèle.', 'err'); d.text = X.tplText(k); if (k === 'esc') d.priv = true; V.paint(); },
  tksave: (V, x) => UI.save(V, 'tk:' + x, 'ticket.set', patch => ({ id: +x, patch }), 'Ticket modifié.'),
  tkreply: (V, x) => { const [id, kind] = x.split('|'), r = UI.save(V, 'tr:' + id, 'ticket.reply', d => ({ id: +id, kind, text: d.text, priv: !!d.priv }), v => v === 'refus' ? 'Le demandeur refuse la solution : lis sa réponse.' : `${kind} ajouté${kind === 'Suivi' ? '' : 'e'}.`); if (r !== undefined) { V.ui.q['k.' + id] = 'Suivi'; V.paint(); const m = V.root.querySelector('.csu-thread .csu-msg:last-of-type'); if (m) m.scrollIntoView({ block: 'nearest' }); } },
  tkreopen: (V, x) => V.act('ticket.reopen', { id: +x }, 'Ticket rouvert.'),
  tkitem: (V, x) => { const k = 'titem.' + x, v = V.ui.q[k]; if (!v) return V.toast('Choisis d\'abord un élément.', 'err'); const [t, id] = v.split('|'); V.ui.q[k] = ''; V.act('ticket.items', { id: +x, add: [{ t, id: +id }] }, 'Élément associé.'); },
  tklink: (V, x) => { const k = 'tlink.' + x, to = V.ui.q[k]; if (!to) return V.toast('Choisis d\'abord le ticket à lier.', 'err'); V.ui.q[k] = ''; V.act('ticket.link', { id: +x, to: +to, kind: V.ui.q[k + '.k'] || 'dup' }, 'Tickets liés.'); },
  tkunlink: (V, x) => { const [id, to] = x.split('|'); V.act('ticket.unlink', { id: +id, to: +to }, 'Lien retiré.'); },
  tkremote: (V, x) => { V.L.ui.rtk = +x; V.toast('Ouvre l\'onglet « Prise en main » : le poste et le ticket y sont déjà choisis.'); V.ctx.changed && V.ctx.changed(); },
  valsend: (V, x) => UI.save(V, 'val:' + x, 'ticket.valid', d => ({ id: +x, to: d.to, text: d.text }), r => `Réponse reçue : ${r.toLowerCase()}.`),
  kblink: (V, x) => { const [id, tk] = x.split('|'); V.act('kb.link', { id: +id, tk: +tk }, 'Article lié au ticket.'); },
  kbfrom: (V, x) => { const t = Q.ticket(V.L, x); V.ui.dr['new:kb'] = { title: t.title, cat: t.cat, body: X.tplText('kb'), tk: t.id }; V.go('kb/new'); },
});

// ===================================================================== téléphone
UI.page('phone', {
  crumb: L => X.live(L) ? 'Appel en cours' : '', url: () => 'plugin.php?telephone=210',
  v: V => {
    const L = V.L, live = X.live(L), name = id => { const D = X.CALLS[id]; return D.who ? X.userName(L, D.who) : D.name; };
    const ringing = Object.keys(L.calls).filter(k => L.calls[k].st === 'ring').map(k => `<div class="csu-ring"><span class="csu-ringi">${ic('phone')}</span><div><b>${esc(name(k))}</b><small>Poste ${esc(X.CALLS[k].num)} t'appelle</small></div>${btn('Décrocher', 'callpick', { x: k, i: 'phone', pri: 1 })}</div>`).join('');
    const conv = (id, on) => { const D = X.CALLS[id], c = L.calls[id], said = c.said.map(s => D.qs.find(q => q.id === s)); return `<div class="csu-call"><header><b>${esc(name(id))}</b><span>${on ? 'en ligne' : 'terminé à ' + T.hm(c.end || c.at)}</span><span class="csu-mood" role="img" aria-label="Confiance : ${c.mood} sur 3">${[1, 2, 3].map(n => `<i class="${n <= c.mood ? 'on' : ''}"></i>`).join('')}</span></header><div class="csu-conv"><p class="them">${esc(D.open)}</p>${said.map(q => `<p class="us">${esc(q.t)}</p><p class="them">${esc(q.a)}</p>`).join('')}</div>${on ? `<div class="csu-say"><h4>Que dis-tu ?</h4>${X.callQs(L, id).map(q => `<button type="button" data-a="callsay" data-x="${id}|${q.id}">${esc(q.t)}</button>`).join('')}</div>` : ''}</div>`; };
    const dir = Object.entries(X.CALLS).filter(([, D]) => D.out && (!D.when || D.when(L))), done = Object.keys(L.calls).filter(k => L.calls[k].st === 'done');
    return page(head('Téléphone', 'phone', live ? '' : goBtn('Créer un ticket', 'ticket/new', { i: 'plus' }), 'Ton poste : 210'), ringing,
      `<div class="csu-tk"><div class="csu-thread">${live ? conv(live, true) : ''}${done.map(k => conv(k, false)).join('')}${!live && !done.length && !ringing ? `<div class="csu-none">${ic('phone')}<p>Aucun appel pour l'instant.</p></div>` : ''}</div><aside class="csu-notes">${factsHTML(L) || box('Mes notes', 'phone', '<p class="csu-mut">Chaque information utile entendue au téléphone s\'écrit ici. Tu la retrouveras à côté du formulaire de ticket.</p>')}${box('Appeler quelqu\'un', 'users', dir.length ? `<div class="csu-dir">${dir.map(([k, D]) => `<div><span><b>${esc(name(k))}</b><small>Poste ${D.num}</small></span>${btn('Appeler', 'calldial', { x: k, i: 'phone', dis: !!live })}</div>`).join('')}</div>` : '<p class="csu-mut">Personne à appeler pour l\'instant. L\'annuaire complet est dans Administration &gt; Utilisateurs.</p>')}</aside></div>`);
  },
});
ACT.callpick = (V, x) => V.act('call.pick', { id: x }); ACT.calldial = (V, x) => V.act('call.dial', { id: x });
ACT.callsay = (V, x) => { const [id, q] = x.split('|'); V.act('call.say', { id, q }); const c = V.root.querySelector('.csu-conv'); if (c) c.scrollTop = c.scrollHeight; };

// ===================================================================== base de connaissances
const kbLint = b => { if (!String(b || '').trim()) return ''; const miss = X.TPL.kb.filter(h => !X.filled(b, 'kb').includes(h)), bad = X.lint(b, { pub: false }).filter(z => z.k === 'ko'); return bad.map(z => `<p class="ko">${ic('warn', 'xs')}<span>${esc(z.m)}</span></p>`).join('') + (miss.length ? `<p class="mut">${ic('info', 'xs')}<span>Reste à remplir : ${miss.join(', ')}.</span></p>` : `<p class="ok">${ic('ok', 'xs')}<span>Les quatre rubriques sont remplies.</span></p>`); };
const kbForm = (V, k, a) => `<div class="csu-form solo" data-rec="${k}"><div class="csu-grid">${fld('Sujet', inp(V, k, a, 'title', { label: 'Sujet', ph: 'Le symptôme, avec les mots de l\'utilisateur' }), { req: 1, full: 1 })}${fld('Catégorie', sel(V, k, a, 'cat', X.TICKET_CATS, { label: 'Catégorie' }))}${fld('FAQ', `<label class="csu-chk1"><input type="checkbox" data-f="faq" ${val(V, k, a, 'faq') ? 'checked' : ''}><span>Visible par tous les utilisateurs</span></label>`)}${fld('Contenu', area(V, k, a, 'body', { label: 'Contenu', rows: 11 }) + `<div class="csu-lint" data-lint="${k}">${kbLint(val(V, k, a, 'body'))}</div>`, { req: 1, full: 1 })}</div>${a ? saveBar(V, k, 'kbsave', a.id) : addBar('kbadd')}</div>`;
UI.page('kb', {
  crumb: (L, p) => p[1] === 'new' ? 'Nouvel article' : p[1] ? (Q.kb(L, p[1]) || {}).title : '', url: p => p[1] ? 'knowbaseitem.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]) : 'knowbaseitem.php', see: (L, p) => 'kb:' + (p[1] || ''),
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') { if (!V.ui.dr['new:kb']) V.ui.dr['new:kb'] = { body: X.tplText('kb') }; return page(head('Nouvel article', 'folder'), kbForm(V, 'new:kb', null)); }
    if (p[1]) {
      const a = Q.kb(L, p[1]); if (!a) return missing('Article'); if (p[2] === 'edit') return page(head('Modifier l\'article', 'folder', goBtn('Voir l\'article', 'kb/' + a.id)), kbForm(V, 'kb:' + a.id, a));
      const old = L.t - a.upd > 365 * 1440, used = L.tickets.filter(t => t.kb.includes(a.id));
      return page(head(esc(a.title), 'folder', goBtn('Modifier', 'kb/' + a.id + '/edit', { i: 'doc' })), old ? banner('warn', `Cet article n'a pas été relu depuis plus d'un an (${T.fr(a.upd).slice(0, 10)}). Vérifie avant de l'appliquer, et corrige-le s'il est faux.`) : '',
        `<article class="csu-paper csu-kba"><div class="csu-meta">${esc(a.cat)} · écrit par ${esc(X.userName(L, a.by))} · mis à jour le ${T.fr(a.upd).slice(0, 10)} · lu ${a.views} fois${a.faq ? ' · ' + badge('FAQ', 'ok') : ''}</div>${a.body.split('\n').map(l => { const m = /^(Symptôme|Cause|Solution|Vérification)\s*:\s*(.*)$/.exec(l); return m ? `<h4>${m[1]}</h4><p>${esc(m[2])}</p>` : `<p>${esc(l)}</p>`; }).join('')}</article>`,
        used.length ? box('Tickets qui utilisent cet article', 'headset', UI.ticketRows(L, used)) : '');
    }
    const list = X.kbSearch(L, V.ui.q.kb || '');
    return page(head('Base de connaissances', 'folder', goBtn('Ajouter', 'kb/new', { i: 'plus', pri: 1 }), `${L.kb.length} articles`), `<div class="csu-kbs">${ic('search')}<input type="search" data-q="kb" data-rr value="${esc(V.ui.q.kb || '')}" placeholder="Décris la panne avec quelques mots : billet, imprimante, réseau…" aria-label="Rechercher dans la base" autocomplete="off"></div>`,
      `<div class="csu-kbl">${list.map(a => `<button type="button" data-go="kb/${a.id}"><b>${esc(a.title)}</b><span>${esc(a.body.split('\n')[0]).slice(0, 130)}…</span><small>${esc(a.cat)} · ${T.fr(a.upd).slice(0, 10)} · utilisé ${a.used} fois</small></button>`).join('') || '<div class="csu-none"><p>Aucun article ne contient ces mots. Essaie un autre mot, ou écris l\'article.</p></div>'}</div>`);
  },
});
ACT.kbadd = V => { const id = UI.save(V, 'new:kb', 'kb.add', d => d, 'Article publié.'); if (id !== undefined) V.go('kb/' + id); };
ACT.kbsave = (V, x) => { const r = UI.save(V, 'kb:' + x, 'kb.set', patch => ({ id: +x, patch }), 'Article mis à jour.'); if (r !== undefined) V.go('kb/' + x); };

// ===================================================================== statistiques, niveaux de services, matrice
UI.page('stats', {
  url: () => 'stat.php', see: () => 'stats',
  v: V => {
    const L = V.L, per = V.ui.q.per || 'dec', list = L.tickets.filter(t => per === 'all' || (per === 'dec' ? T.day(t.open) < '2027-01-01' : T.day(t.open) >= '2027-01-01')), S = X.stats(L, list), g = (t, v, help, bad) => `<div class="csu-kpi ${bad ? 'bad' : ''}"><span>${t}</span><b>${v}</b><small>${help}</small></div>`;
    return page(head('Statistiques', 'chart', '', 'Assistance, tous techniciens'), `<div class="csu-filters"><select data-q="per" aria-label="Période">${opts([['dec', 'Décembre 2026'], ['jan', 'Janvier 2027'], ['all', 'Toute la période']], per)}</select></div>`,
      `<div class="csu-kpis">${g('Tickets ouverts', S.n, `dont ${S.open} pas encore résolus`)}${g('Pris en charge à temps', S.tto + ' %', 'objectif : 90 %', S.tto < 90)}${g('Résolus à temps', S.ttr + ' %', 'objectif : 90 %', S.ttr < 90)}${g('Résolus au premier niveau', S.n1 + ' %', 'sans passer au N2')}${g('Rouverts', S.reop + ' %', 'la solution n\'avait pas tenu', S.reop > 10)}${g('Satisfaction', S.sat ? num(S.sat, 1) + ' / 5' : '—', `${S.satN} réponse(s)`)}</div>`,
      `<section class="csu-card"><h2>Par catégorie</h2><div class="csu-hbars">${S.by.map(([c, k]) => `<div><span>${esc(c)}</span><i style="width:${Math.max(4, Math.round(100 * k / S.by[0][1]))}%"></i><b>${k}</b></div>`).join('') || mut('Aucun ticket sur cette période.')}</div></section>`, `<section class="csu-card"><h2>Tickets de la période</h2>${rows(['ID', 'Titre', 'Priorité', 'Durée', 'Délai', 'Rouvert', 'Satisfaction'], list.map(t => [String(t.id), lk(esc(t.title), 'ticket/' + t.id), pri(t.pri), t.solved ? T.dur(X.bizDiff(t.open, t.solved)) : 'en cours', t.solved ? X.slaInfo(L, t).ttrOk ? badge('tenu', 'ok') : badge('dépassé', 'ko') : mut('en cours'), t.reop ? badge('oui', 'warn') : 'non', t.sat ? '★'.repeat(t.sat) + '☆'.repeat(5 - t.sat) : mut('—')]))}</section>`);
  },
});
UI.page('sla', { url: () => 'slm.form.php?id=1', see: () => 'sla', v: V => page(head('Niveaux de services', 'clock', '', 'Entente du centre de services, version 3'), banner('info', `Les délais se comptent ${X.HOURS.label}. Le temps passé « En attente » ne compte pas.`), rows(['Priorité', 'Temps de prise en charge', 'Temps de résolution'], [6, 5, 4, 3, 2, 1].map(n => [pri(n), T.dur(X.SLA[n][0]), T.dur(X.SLA[n][1])])), `<p>${lk('Lire le document signé', 'document/' + (V.L.docs[0] || {}).id)}</p>`) });
UI.page('matrix', { url: () => 'config.form.php', see: () => 'matrix', v: () => page(head('Matrice de priorité', 'apps', '', 'Priorité = urgence × impact'), `<div class="csu-tw"><table class="csu-t csu-mx"><thead><tr><th>Urgence</th>${[5, 4, 3, 2, 1].map(i => `<th>Impact ${X.IMP[i].toLowerCase()}</th>`).join('')}</tr></thead><tbody>${[5, 4, 3, 2, 1].map(u => `<tr><th>${X.URG[u]}</th>${[5, 4, 3, 2, 1].map(i => `<td>${pri(X.MATRIX[u][i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, banner('info', '« Majeure » n\'apparaît pas dans la grille : elle se choisit à la main, pour un incident qui arrête la vente au public.')) });
Object.assign(UI.c, { pri, tstat, nl, slaBar, lintHTML });
})(typeof window !== 'undefined' ? window : globalThis);
