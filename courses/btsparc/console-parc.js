/* Uptime · Gérer le parc informatique (BTS SIO SISR) — pages Parc, Gestion, Administration et Configuration de la console.
   S'inscrit dans les registres de console.js (X.ui.nav, X.ui.page, X.ui.ACT, X.ui.MODALS). La partie Assistance est dans console-tickets.js. */
(function (G) {
'use strict';
const X = G.GP, Q = X.q, UI = X.ui, { ACT, MODALS } = UI; const { esc, norm, num, eur, DT } = X.util;
const { ic, btn, goBtn, lk, banner, opts, fld, ro, dfr, badge, cnt, head, page, box, missing, sheet, rows, inp, sel, area, val, saveBar, addBar, table, critHTML, applied } = UI.c;

// ===================================================================== menu
UI.nav('parc', ['Tableau de bord', 'home', 'chart']);
for (const [it, d] of Object.entries(X.ITEMTYPES)) UI.nav('parc', [d[0], 'list/' + it, d[2]]);
UI.NAV[0].items.splice(3, 0, ['Logiciels', 'software', 'apps']);
UI.nav('parc', ['Actifs non gérés', 'unmanaged', 'radar']);
UI.nav('gest', ['Licences', 'licenses', 'key']); UI.nav('gest', ['Fournisseurs', 'suppliers', 'truck']); UI.nav('gest', ['Contrats', 'contracts', 'sign']); UI.nav('gest', ['Documents', 'documents', 'doc']);
UI.nav('admin', ['Utilisateurs', 'users', 'users']); UI.nav('admin', ['Inventaire', 'inventory', 'radar']);
UI.nav('conf', ['Statuts des éléments', 'statuses', 'tag']);

// ===================================================================== morceaux partagés
const ST = { 'En service': 'ok', 'En stock': 'info', 'En réparation': 'warn', 'Retour fournisseur': 'warn', 'À localiser': 'ko', 'En attente d\'effacement': 'warn', 'Réformé': 'mut', 'Volé ou perdu': 'mut' };
const stat = s => s ? `<span class="gp-st ${ST[s] || 'none'}"><i></i>${esc(s)}</span>` : '<span class="gp-mut">—</span>';
const TI = it => X.ITEMTYPES[it][2];
const mono = v => v ? `<span class="mono">${esc(v)}</span>` : '<span class="gp-mut">—</span>';
const money = v => v === '' || v == null ? '' : eur(v);
const supOpts = L => L.suppliers.map(s => [s.id, s.name]);
const link = (L, t, id) => `${ic(X.isItem(t) ? TI(t) : ({ Contract: 'sign', License: 'key', Supplier: 'truck', Unmanaged: 'radar' })[t] || 'link', 'sm')}${lk(esc(X.label(L, t, id)), X.linkRoute(t, id))}`;
const due = i => `<span class="gp-due ${i.lvl}">${esc(i.state)}</span>`;
const filter = (V, k, ph) => `<div class="gp-fs">${ic('search')}<input type="search" data-q="${k}" value="${esc(V.ui.q[k] || '')}" placeholder="${ph}" aria-label="${ph}" autocomplete="off"></div>`;
const hit = (V, k, ...v) => { const q = norm(V.ui.q[k]); return !q || v.some(x => norm(x).includes(q)); };
Object.assign(UI.c, { stat, link, mono, filter, hit });

// onglet Documents, commun à toutes les fiches
const docsTab = (V, t, id) => {
  const L = V.L, mine = Q.docsOf(L, t, id), k = `adoc.${t}.${id}`;
  return box('Associer un document existant', 'link', `<div class="gp-inline"><select data-q="${k}" aria-label="Document">${opts(L.docs.filter(d => !mine.includes(d)).map(d => [d.id, `${d.name} (${d.cat || 'sans rubrique'})`]), V.ui.q[k], '-----')}</select>${btn('Ajouter', 'doclink', { x: `${t}|${id}`, i: 'plus', pri: 1 })}</div>`)
    + rows(['Nom', 'Rubrique', 'Date', ''], mine.map(d => [lk(esc(d.name), 'document/' + d.id), esc(d.cat), dfr(d.date), btn('', 'docunlink', { x: `${d.id}|${t}|${id}`, i: 'x', aria: 'Dissocier ce document', cls: 'ghost' })]), 'Aucun document associé');
};
ACT.doclink = (V, x) => { const [t, id] = x.split('|'), k = `adoc.${t}.${id}`; if (!V.ui.q[k]) return V.toast('Choisis d\'abord un document dans la liste.', 'err'); if (V.act('doc.link', { doc: +V.ui.q[k], links: [{ t, id: +id }] }, 'Document associé.') !== undefined) { V.ui.q[k] = ''; V.paint(); } };
ACT.docunlink = (V, x) => { const [doc, t, id] = x.split('|'); V.act('doc.unlink', { doc: +doc, t, id: +id }, 'Document dissocié.'); };

// ===================================================================== tableau de bord
UI.page('home', {
  url: () => 'central.php',
  v: V => {
    const L = V.L, d = X.dash(L), max = Math.max(1, ...Object.values(d.by));
    const tile = (n, t, i, go, k = '') => `<button type="button" class="gp-tile ${k}" data-go="${go}">${ic(i)}<b>${num(n)}</b><span>${esc(t)}</span></button>`;
    const al = (lvl, h, small) => `<li class="${lvl}">${ic(lvl === 'ok' ? 'ok' : 'warn', 'sm')}<div>${h}<small>${small}</small></div></li>`;
    const alerts = [
      L.inv.on ? al('ok', lk(`${d.auto} ordinateur(s) sur ${d.comp} inventoriés automatiquement`, 'inventory/agents'), 'Administration &gt; Inventaire') : al('warn', lk('L\'inventaire automatique est désactivé', 'inventory'), 'Aucun agent ne peut envoyer ses informations'),
      d.unmanaged ? al('warn', lk(`${d.unmanaged} actif(s) non géré(s)`, 'unmanaged'), 'Vus sur le réseau, sans fiche dans le parc') : '',
      ...d.contracts.map(([c, i]) => al(i.lvl === 'ko' ? 'ko' : 'warn', lk(esc(c.name), 'contract/' + c.id), esc(i.state))),
    ];
    return page(head('Tableau de bord', 'chart'),
      `<div class="gp-tiles">${tile(d.comp, 'Ordinateurs', 'pc', 'list/Computer')}${tile(d.count('Monitor'), 'Moniteurs', 'screen', 'list/Monitor')}${tile(d.count('Printer'), 'Imprimantes', 'printer', 'list/Printer')}${tile(d.count('NetworkEquipment'), 'Matériels réseau', 'net', 'list/NetworkEquipment')}${tile(d.sw, 'Logiciels', 'apps', 'software')}${tile(L.lics.length, 'Licences', 'key', 'licenses')}${tile(L.contracts.length, 'Contrats', 'sign', 'contracts')}${tile(d.tickets, 'Tickets en cours', 'headset', 'tickets', d.tickets ? 'warn' : '')}</div>`,
      `<div class="gp-dgrid"><section class="gp-card"><h2>Ordinateurs par statut</h2><div class="gp-hbars">${X.STATUSES.concat('(sans statut)').filter(s => d.by[s]).map(s => `<div><span>${esc(s)}</span><i class="${ST[s] || 'none'}" style="width:${Math.max(3, Math.round(100 * d.by[s] / max))}%"></i><b>${d.by[s]}</b></div>`).join('')}</div></section>
      <section class="gp-card"><h2>À surveiller</h2><ul class="gp-alerts">${alerts.join('')}</ul></section>
      <section class="gp-card wide"><h2>Qualité des fiches</h2><div class="gp-qual"><b>${d.quality} %</b><div><span class="gp-bar ${d.quality < 90 ? 'warn' : ''}"><i style="width:${d.quality}%"></i></span><p>${d.total - d.bad} fiche(s) sur ${d.total} respectent le référentiel : nom conforme, statut, lieu, numéro de série et numéro d'inventaire remplis. ${d.bad ? lk('Voir les fiches à compléter', 'quality') : ''}</p></div></div></section></div>`);
  },
});
UI.page('quality', {
  nav: 'home', crumb: () => 'Fiches à compléter', url: () => 'central.php?view=quality',
  v: V => {
    const bad = Q.alive(V.L).map(a => ({ a, g: X.gaps(a) })).filter(r => r.g.length);
    return page(head('Fiches à compléter', 'list', '', 'Écarts avec le référentiel de gestion du parc, version 4'), table(V, bad, [
      { t: 'Élément', s: r => r.a.name, v: r => link(V.L, r.a.it, r.a.id), cls: 'nm' }, { t: 'Type', s: r => X.kind(r.a.it), v: r => esc(X.kind(r.a.it)) }, { t: 'Statut', s: r => r.a.status, v: r => stat(r.a.status) },
      { t: 'Ce qui manque', s: r => r.g.length, v: r => r.g.map(g => badge(esc(g), 'warn')).join(' ') }], { key: 'quality', empty: 'Toutes les fiches respectent le référentiel.' }));
  },
});

// ===================================================================== listes du parc
const listPage = (V, it, trash) => {
  const L = V.L; if (!X.isItem(it)) it = 'Computer'; const key = 'a.' + it, crit = applied(V, it), list = X.search(L, it, crit, { trash });
  const cols = (X.COLS[it] || X.COLS['*']).map(k => { const f = X.field(k); return { t: f.t, s: a => f.get(a, L), cls: k === 'name' ? 'nm' : k === 'serial' ? 'mono' : '',
    v: a => k === 'name' ? lk(`<b>${esc(a.name)}</b>`, 'asset/' + a.id) : k === 'status' ? stat(a.status) : f.type === 'date' ? dfr(f.get(a, L)) || '<span class="gp-mut">—</span>' : esc(f.get(a, L)) || '<span class="gp-mut">—</span>' }; });
  const T = X.ITEMTYPES[it];
  return page(head(trash ? 'Corbeille : ' + T[0] : T[0], T[2], trash ? goBtn('Retour à la liste', 'list/' + it) : goBtn('Ajouter', 'asset/new/' + it, { i: 'plus', pri: 1 }) + goBtn('', 'trash/' + it, { i: 'trash', aria: 'Montrer la corbeille', title: 'Montrer la corbeille' })),
    trash ? banner('info', 'Une fiche à la corbeille ne compte plus dans le parc, mais rien n\'est perdu : sélectionne-la, puis Actions &gt; Restaurer.') : critHTML(V, it),
    table(V, list, cols, { key: trash ? key + '.t' : key, sel: true, id: a => a.id, mass: trash ? 'masstrash' : 'massasset', pager: true, empty: crit.length ? 'Aucun élément trouvé avec ces critères' : 'Aucun élément trouvé' }));
};
const listUrl = p => X.ITEMTYPES[X.isItem(p[1]) ? p[1] : 'Computer'][3] + '.php' + (p[0] === 'trash' ? '?is_deleted=1' : '');
UI.page('list', { nav: (L, p) => 'list/' + p[1], url: listUrl, v: (V, p) => listPage(V, p[1], false) });
UI.page('trash', { nav: (L, p) => 'list/' + p[1], crumb: () => 'Corbeille', url: listUrl, v: (V, p) => listPage(V, p[1], true) });

const selected = (V, key) => [...(V.ui.sel[key] || [])].map(Number);
const plural = n => `${n} élément${n > 1 ? 's' : ''}`;
MODALS.massasset = (V, m) => {
  const L = V.L, d = m.d, ids = selected(V, m.arg), it = m.arg.split('.')[1], f = X.field(d.field || ''); let more = '';
  if (d.action === 'edit') {
    const FS = X.FIELDS.filter(x => x.mass);
    more = fld('Champ', `<select data-m="field" aria-label="Champ">${opts(FS.map(x => [x.k, x.t]), d.field, '-----')}</select>`, { full: 1 });
    if (f) {
      const list = f.edit === 'status' ? X.STATUSES : f.edit === 'loc' ? L.locations : f.edit === 'supplier' ? supOpts(L) : null;
      more += fld('Nouvelle valeur', list ? `<select data-m="value" aria-label="Nouvelle valeur">${opts(list, d.value, '-----')}</select>` : `<input type="text" data-m="value" value="${esc(d.value || '')}" ${f.edit === 'user' ? 'list="gp-users"' : ''} placeholder="${f.edit === 'date' ? 'JJ/MM/AAAA' : ''}" aria-label="Nouvelle valeur" autocomplete="off">`, { full: 1 });
    }
  } else if (d.action === 'doc') more = fld('Document', `<select data-m="doc" aria-label="Document">${opts(L.docs.map(x => [x.id, x.name]), d.doc, '-----')}</select>`, { full: 1 });
  else if (d.action === 'contract') more = fld('Contrat', `<select data-m="contract" aria-label="Contrat">${opts(L.contracts.map(x => [x.id, x.name]), d.contract, '-----')}</select>`, { full: 1 });
  const ready = { edit: !!d.field, doc: !!d.doc, contract: !!d.contract, trash: true }[d.action];
  return { title: `Actions sur ${plural(ids.length)}`, ok: 'Envoyer', dis: !ready,
    body: `<div class="gp-grid">${fld('Action', `<select data-m="action" aria-label="Action">${opts([['edit', 'Modifier'], ['doc', 'Associer un document'], ['contract', 'Ajouter un contrat'], ['trash', 'Mettre à la corbeille']], d.action, '-----')}</select>`, { full: 1 })}${more}</div>`,
    run: () => {
      const done = d.action === 'edit' ? V.act('asset.mass', { ids, field: d.field, value: d.value || '' }, n => `Opération réussie : ${plural(n)} modifié(s).`)
        : d.action === 'doc' ? V.act('doc.link', { doc: +d.doc, links: ids.map(id => ({ t: it, id })) }, n => `Document associé à ${plural(n)}.`)
        : d.action === 'contract' ? V.act('contract.items', { id: +d.contract, add: ids }, n => `${plural(n)} ajouté(s) au contrat.`) : V.act('asset.trash', { ids }, n => `${plural(n)} mis à la corbeille.`);
      if (done !== undefined && d.action === 'trash') V.ui.sel[m.arg] = new Set();
    } };
};
MODALS.masstrash = (V, m) => { const ids = selected(V, m.arg); return { title: `Actions sur ${plural(ids.length)}`, body: '<p>Restaurer ces fiches ? Elles reviendront dans la liste, avec tout leur historique.</p>', ok: 'Restaurer', run: () => { V.act('asset.restore', { ids }, n => `${plural(n)} restauré(s).`); V.ui.sel[m.arg] = new Set(); } }; };

// ===================================================================== fiche d'un élément
UI.page('asset', {
  nav: (L, p) => 'list/' + (p[1] === 'new' ? p[2] : (Q.asset(L, p[1]) || { it: 'Computer' }).it),
  crumb: (L, p) => p[1] === 'new' ? 'Nouvel élément' : (Q.asset(L, p[1]) || { name: 'Introuvable' }).name,
  url: p => p[1] === 'new' ? X.ITEMTYPES[X.isItem(p[2]) ? p[2] : 'Computer'][3] + '.form.php' : 'item.form.php?id=' + p[1],
  see: (L, p) => 'asset:' + ((Q.asset(L, p[1]) || {}).name || p[1]) + (p[2] ? '/' + p[2] : ''),
  v: (V, p) => {
    if (p[1] === 'new') return newAsset(V, X.isItem(p[2]) ? p[2] : 'Computer');
    const L = V.L, a = Q.asset(L, p[1]); if (!a) return missing('Élément');
    const tab = p[2] || '', sw = X.swOf(a);
    const tabs = [['', X.kind(a.it)], ...(a.it === 'Computer' ? [['sw', 'Logiciels', sw.length]] : []), ['mgmt', 'Gestion'], ['contracts', 'Contrats', Q.contractsOf(L, a.id).length], ['docs', 'Documents', Q.docsOf(L, a.it, a.id).length], ['tickets', 'Tickets', Q.ticketsOf(L, a.it, a.id).length], ['hist', 'Historique', a.h.length]];
    const right = a.del ? btn('Restaurer', 'assetrestore', { x: a.id, i: 'undo', pri: 1 }) : btn('Mettre à la corbeille', 'assettrash', { x: a.id, i: 'trash', cls: 'danger' });
    return page(head(esc(a.name) + (a.del ? ' ' + badge('À la corbeille', 'ko') : ''), TI(a.it), right, `${esc(X.kind(a.it))} · ID ${a.id}`), sheet('asset/' + a.id, tab, tabs, (TAB[tab] || TAB[''])(V, a)));
  },
});
const lock = (a, k) => a.locks.includes(k) ? `<span class="gp-lock" title="Ce champ ne sera pas mis à jour depuis l'inventaire automatique">${ic('lock', 'xs')}Verrouillé : ne sera pas mis à jour depuis l'inventaire automatique</span>` : '';
const mainFields = (V, k, a, it) => `
  ${fld('Nom', inp(V, k, a, 'name', { label: 'Nom' }), { req: 1, help: a ? lock(a, 'name') : '' })}${fld('Statut', sel(V, k, a, 'status', X.STATUSES, { label: 'Statut' }))}
  ${fld('Lieu', sel(V, k, a, 'loc', V.L.locations, { label: 'Lieu' }))}${fld('Type', sel(V, k, a, 'type', X.ITEMTYPES[it][4], { label: 'Type' }))}
  ${fld('Fabricant', inp(V, k, a, 'mfr', { label: 'Fabricant' }))}${fld('Modèle', inp(V, k, a, 'model', { label: 'Modèle' }))}
  ${fld('Numéro de série', inp(V, k, a, 'serial', { label: 'Numéro de série' }), { help: a ? lock(a, 'serial') : '' })}${fld('Numéro d\'inventaire', inp(V, k, a, 'inv', { label: 'Numéro d\'inventaire' }))}
  ${fld('Utilisateur', inp(V, k, a, 'user', { label: 'Utilisateur', list: 'gp-users', ph: 'Identifiant, ex. prenom.nom' }), { help: a && a.user ? esc(X.userName(V.L, a.user)) : '' })}${fld('Groupe', inp(V, k, a, 'group', { label: 'Groupe' }))}
  ${fld('Commentaires', area(V, k, a, 'comment', { label: 'Commentaires', rows: 2 }), { full: 1 })}`;
const newAsset = (V, it) => { const k = 'new:' + it; return page(head('Nouvel élément : ' + X.kind(it), TI(it)), `<div class="gp-form solo" data-rec="${k}"><div class="gp-grid">${mainFields(V, k, null, it)}</div>${addBar('assetadd', it)}</div>`); };
const TAB = {
  '': (V, a) => {
    const k = 'asset:' + a.id;
    const inv = a.lastInv ? `<section class="gp-box gp-inv"><h3>${ic('radar', 'sm')}Informations d'inventaire</h3><div class="gp-grid">
      ${fld('Source', ro(esc(a.src)))}${fld('Dernière mise à jour de l\'inventaire', ro(`<b>${dfr(a.lastInv)}</b>`))}${fld('Système d\'exploitation', ro(esc(a.os)))}${fld('Processeur', ro(esc(a.cpu)))}
      ${fld('Mémoire', ro(a.ram ? num(a.ram) + ' Go' : ''))}${fld('Disque', ro(esc(a.disk)))}${fld('Usager', ro(esc(a.contact)), { help: 'Dernière session ouverte, vue par l\'agent' })}${fld('Agent', a.agent ? btn('Demander un inventaire', 'invreq', { x: a.id, i: 'undo' }) : ro('<span class="gp-mut">aucun agent installé</span>'))}</div></section>`
      : a.it === 'Computer' ? banner('warn', 'Aucun inventaire automatique reçu : le système, la mémoire et les logiciels de cet ordinateur sont inconnus.') : '';
    return `<div data-rec="${k}"><div class="gp-grid">${mainFields(V, k, a, a.it)}</div>${saveBar(V, k, 'assetsave', a.id)}</div>${inv}`;
  },
  sw: (V, a) => {
    const L = V.L, lics = Q.licsOf(L, a.id);
    return rows(['Logiciel', 'Éditeur', 'Version', 'Catégorie'], X.swOf(a).map(k => { const s = X.SOFT[k], c = L.swCat[k]; return [lk(esc(s[0]), 'software/' + k), esc(s[1]), mono(s[2]), c ? badge(esc(c), c === 'Non autorisé' ? 'ko' : 'ok') : '<span class="gp-mut">à classer</span>']; }), 'Aucun logiciel connu : cette liste est remplie par l\'inventaire automatique')
      + box('Licences affectées à cet ordinateur', 'key', lics.length ? `<ul class="gp-ul">${lics.map(l => `<li>${link(L, 'License', l.id)}</li>`).join('')}</ul>` : '<p class="gp-mut">Aucune.</p>');
  },
  mgmt: (V, a) => {
    const k = 'asset:' + a.id, L = V.L, we = X.wEnd(a.ic);
    return `<div data-rec="${k}">${box('Informations financières et administratives', 'euro', `<div class="gp-grid">
      ${fld('Fournisseur', sel(V, k, a, 'ic.supplier', supOpts(L), { label: 'Fournisseur' }))}${fld('Numéro de commande', inp(V, k, a, 'ic.order', { label: 'Numéro de commande' }))}
      ${fld('Bon de livraison', inp(V, k, a, 'ic.bl', { label: 'Bon de livraison' }))}${fld('Numéro de facture', inp(V, k, a, 'ic.invoice', { label: 'Numéro de facture' }))}
      ${fld('Date d\'achat', inp(V, k, a, 'ic.buy', { date: 1, label: 'Date d\'achat' }))}${fld('Date de mise en service', inp(V, k, a, 'ic.use', { date: 1, label: 'Date de mise en service' }))}
      ${fld('Valeur', inp(V, k, a, 'ic.value', { label: 'Valeur' }), { help: 'Prix d\'achat hors taxes, en euros' })}${fld('Date de réforme', inp(V, k, a, 'ic.decom', { date: 1, label: 'Date de réforme' }), { help: 'Jour où l\'élément sort du parc' })}</div>`)}
      ${box('Garantie', 'shield', `<div class="gp-grid">${fld('Date de début de garantie', inp(V, k, a, 'ic.wStart', { date: 1, label: 'Date de début de garantie' }))}${fld('Durée de garantie', inp(V, k, a, 'ic.wMonths', { label: 'Durée de garantie (mois)' }), { help: 'En mois' })}
      ${fld('Date d\'expiration de la garantie', ro(we ? `<b>${dfr(we)}</b> ${we < L.today ? badge('expirée', 'ko') : badge('valide', 'ok')}` : ''), { help: 'Calculée par l\'outil' })}</div>`)}${saveBar(V, k, 'assetsave', a.id)}</div>`;
  },
  contracts: (V, a) => {
    const L = V.L, mine = Q.contractsOf(L, a.id), k = 'actr.' + a.id;
    return box('Ajouter un contrat', 'plus', `<div class="gp-inline"><select data-q="${k}" aria-label="Contrat">${opts(L.contracts.filter(c => !mine.includes(c)).map(c => [c.id, c.name]), V.ui.q[k], '-----')}</select>${btn('Ajouter', 'assetctr', { x: a.id, i: 'plus', pri: 1 })}</div>`)
      + rows(['Nom', 'Type de contrat', 'Fournisseur', 'Échéance', ''], mine.map(c => [lk(esc(c.name), 'contract/' + c.id), esc(c.type), esc(X.supName(L, c.supplier)), due(X.contractInfo(L, c)), btn('', 'ctrdel', { x: c.id + '|' + a.id, i: 'x', aria: 'Retirer ce contrat', cls: 'ghost' })]), 'Aucun contrat');
  },
  docs: (V, a) => docsTab(V, a.it, a.id),
  tickets: (V, a) => `<div class="gp-btnrow">${btn('Nouveau ticket pour cet élément', 'ticketfor', { x: a.it + '|' + a.id, i: 'plus', pri: 1 })}</div>${UI.ticketRows(V.L, Q.ticketsOf(V.L, a.it, a.id))}`,
  hist: (V, a) => rows(['Date', 'Auteur', 'Champ', 'Changement'], a.h.slice().reverse().map(h => [dfr(h.d), esc(h.by), esc(h.f), `${h.o ? `<s>${esc(h.o)}</s> ${ic('chevr', 'xs')} ` : ''}${esc(h.n) || '<span class="gp-mut">vidé</span>'}`])),
};
ACT.assetsave = (V, x) => UI.save(V, 'asset:' + x, 'asset.set', patch => ({ id: +x, patch }), 'Élément modifié avec succès.');
ACT.assetadd = (V, it) => { const id = UI.save(V, 'new:' + it, 'asset.add', fields => ({ it, fields }), 'Élément ajouté avec succès.'); if (id !== undefined) V.go('asset/' + id); };
ACT.assettrash = (V, x) => { const a = Q.asset(V.L, x); UI.open(V, 'confirm', '', { title: 'Mettre à la corbeille', text: `La fiche <b>${esc(a.name)}</b> (n° de série ${esc(a.serial) || 'vide'}) ne comptera plus dans le parc. Tu pourras la restaurer depuis la corbeille.`, ok: 'Mettre à la corbeille', run: () => V.act('asset.trash', { ids: [+x] }, 'Élément mis à la corbeille') }); };
ACT.assetrestore = (V, x) => V.act('asset.restore', { ids: [+x] }, 'Élément restauré.');
ACT.assetctr = (V, x) => { const c = V.ui.q['actr.' + x]; if (!c) return V.toast('Choisis d\'abord un contrat.', 'err'); V.ui.q['actr.' + x] = ''; V.act('contract.items', { id: +c, add: [+x] }, 'Contrat ajouté.'); };
ACT.ctrdel = (V, x) => { const [c, a] = x.split('|'); V.act('contract.items', { id: +c, del: [+a] }, 'Élément retiré du contrat.'); };
ACT.invreq = (V, x) => V.act('inv.request', { id: +x }, 'Inventaire reçu : la fiche est à jour.');

// ===================================================================== actifs non gérés
UI.page('unmanaged', {
  v: V => page(head('Actifs non gérés', 'radar', '', 'Appareils vus sur le réseau, qui n\'ont pas de fiche dans le parc'), table(V, V.L.unmanaged, [
    { t: 'Nom', s: u => u.name, v: u => `<b>${esc(u.name)}</b>`, cls: 'nm' }, { t: 'Actions', v: u => u.to ? `${badge('Converti', 'ok')} ${lk('Voir la fiche', 'asset/' + u.to)}` : `<div class="gp-rowb">${btn('Convertir', 'umconvert', { x: u.id, i: 'chg', title: 'Créer la fiche de cet appareil dans le parc' })}${btn('Nouveau ticket', 'ticketfor', { x: 'Unmanaged|' + u.id, i: 'plus', cls: 'ghost' })}</div>` }, { t: 'Adresse IP', s: u => u.ip, v: u => mono(u.ip) }, { t: 'Adresse MAC', s: u => u.mac, v: u => mono(u.mac) }, { t: 'Fabricant', s: u => u.mfr, v: u => esc(u.mfr) },
    { t: 'Nature probable', v: u => esc(u.guess) }, { t: 'Dernier contact', s: u => u.seen, v: u => dfr(u.seen) }, { t: 'Tickets', v: u => { const n = Q.ticketsOf(V.L, 'Unmanaged', u.id).length; return n ? badge(num(n), 'info') : '<span class="gp-mut">0</span>'; } }], { key: 'unm' })),
});
MODALS.convert = (V, m) => { const u = Q.unmanaged(V.L, m.arg); return { title: `Convertir ${u.name}`, ok: 'Convertir', dis: !m.d.it, body: `<p>Convertir, c'est dire : « cet appareil appartient à Aurora ». Une fiche est créée dans la liste choisie, puis tu la complètes.</p><div class="gp-grid">${fld('Type d\'élément', `<select data-m="it" aria-label="Type d'élément">${opts(Object.entries(X.ITEMTYPES).map(([k, d]) => [k, d[1]]), m.d.it, '-----')}</select>`, { full: 1 })}</div>`, run: () => { const id = V.act('unmanaged.convert', { id: +m.arg, it: m.d.it }, 'Actif converti : complète maintenant sa fiche.'); if (id !== undefined) V.go('asset/' + id); } }; };
ACT.umconvert = (V, x) => UI.open(V, 'convert', x);

// ===================================================================== logiciels
UI.page('software', {
  crumb: (L, p) => p[1] && X.SOFT[p[1]] ? X.SOFT[p[1]][0] : '', url: p => p[1] ? 'software.form.php?id=' + p[1] : 'software.php', see: (L, p) => 'software' + (p[1] ? ':' + p[1] : ''),
  v: (V, p) => {
    const L = V.L, all = X.catalog(L);
    if (!p[1]) return page(head('Logiciels', 'apps', '', 'Liste remplie par l\'inventaire automatique'), `<div class="gp-filters">${filter(V, 'sw', 'Filtrer par nom ou éditeur')}</div>`, table(V, all.filter(s => hit(V, 'sw', s.name, s.publisher)), [
      { t: 'Nom', s: s => s.name, v: s => lk(`<b>${esc(s.name)}</b>`, 'software/' + s.key) }, { t: 'Éditeur', s: s => s.publisher, v: s => esc(s.publisher) }, { t: 'Installations', s: s => s.n, v: s => `<b>${s.n}</b>`, cls: 'num' },
      { t: 'Licences', s: s => s.lics.reduce((a, l) => a + l.qty, 0), v: s => s.lics.length ? num(s.lics.reduce((a, l) => a + l.qty, 0)) : '<span class="gp-mut">0</span>', cls: 'num' }, { t: 'Catégorie', s: s => s.cat, v: s => s.cat ? badge(esc(s.cat), s.cat === 'Non autorisé' ? 'ko' : 'ok') : '<span class="gp-mut">à classer</span>' }],
      { key: 'sw', pager: true, empty: L.inv.on ? 'Aucun logiciel trouvé' : 'Aucun logiciel : l\'inventaire automatique est désactivé' }));
    const s = X.SOFT[p[1]] && Object.assign({ cat: L.swCat[p[1]] || '', lics: L.lics.filter(l => l.sw === p[1]) }, { key: p[1], name: X.SOFT[p[1]][0], publisher: X.SOFT[p[1]][1], version: X.SOFT[p[1]][2] }); if (!s) return missing('Logiciel');
    const ins = X.installsOf(L, s.key), tab = p[2] || '', k = 'sw:' + s.key;
    const body = tab === 'inst' ? table(V, ins, [{ t: 'Élément', s: a => a.name, v: a => link(L, 'Computer', a.id), cls: 'nm' }, { t: 'Statut', s: a => a.status, v: a => stat(a.status) }, { t: 'Lieu', s: a => a.loc, v: a => esc(a.loc) }, { t: 'Utilisateur', s: a => X.userName(L, a.user), v: a => esc(X.userName(L, a.user) || a.group) }, { t: 'Licence affectée', v: a => s.lics.some(l => l.items.includes(a.id)) ? badge('oui', 'ok') : '<span class="gp-mut">non</span>' }], { key: 'inst.' + s.key })
      : tab === 'lics' ? `<div class="gp-btnrow">${btn('Ajouter une licence', 'licnew', { x: s.key, i: 'plus', pri: 1 })}</div>` + rows(['Nom', 'Type', 'Nombre', 'Éléments affectés', 'Expiration'], s.lics.map(l => [lk(esc(l.name), 'license/' + l.id), esc(l.type), num(l.qty), num(X.licUsed(l)), dfr(l.expire)]), 'Aucune licence enregistrée')
      : `<div data-rec="${k}"><div class="gp-grid">${fld('Nom', ro(`<b>${esc(s.name)}</b>`))}${fld('Éditeur', ro(esc(s.publisher)))}${fld('Version', ro(mono(s.version)))}${fld('Catégorie', sel(V, k, { cat: s.cat }, 'cat', X.SW_CATS, { label: 'Catégorie' }), { help: 'Décision d\'Aurora, d\'après le référentiel et la charte' })}</div>${saveBar(V, k, 'swsave', s.key)}</div>`;
    return page(head(esc(s.name), 'apps', '', esc(s.publisher)), sheet('software/' + s.key, tab, [['', 'Logiciel'], ['inst', 'Installations', ins.length], ['lics', 'Licences', s.lics.length]], body));
  },
});
ACT.swsave = (V, x) => UI.save(V, 'sw:' + x, 'sw.cat', d => ({ key: x, cat: d.cat }), 'Catégorie enregistrée.');
ACT.licnew = (V, x) => { V.ui.dr['new:lic'] = { sw: x }; V.go('license/new'); };

// ===================================================================== licences
const usage = l => { const n = X.licUsed(l), pct = l.qty ? Math.round(100 * n / l.qty) : 0; return `<div class="gp-seat"><b>${n} / ${l.qty}</b><span class="gp-bar ${n > l.qty ? 'ko' : pct >= 100 ? 'warn' : ''}"><i style="width:${Math.min(100, pct)}%"></i></span></div>`; };
UI.page('licenses', {
  url: () => 'softwarelicense.php',
  v: V => page(head('Licences', 'key', goBtn('Ajouter', 'license/new', { i: 'plus', pri: 1 }), 'Ce qu\'Aurora a le droit d\'utiliser, preuve à l\'appui'), table(V, V.L.lics, [
    { t: 'Nom', s: l => l.name, v: l => lk(`<b>${esc(l.name)}</b>`, 'license/' + l.id) }, { t: 'Logiciel', s: l => X.SOFT[l.sw][0], v: l => esc(X.SOFT[l.sw][0]) }, { t: 'Type', s: l => l.type, v: l => esc(l.type) }, { t: 'Affectées / nombre', s: l => X.licUsed(l) / (l.qty || 1), v: usage },
    { t: 'Installations', s: l => X.installsOf(V.L, l.sw).length, v: l => X.installsOf(V.L, l.sw).length, cls: 'num' }, { t: 'Expiration', s: l => l.expire, v: l => dfr(l.expire) || '<span class="gp-mut">sans fin</span>' }, { t: 'Fournisseur', s: l => X.supName(V.L, l.supplier), v: l => esc(X.supName(V.L, l.supplier)) }], { key: 'lics' })),
});
const licFields = (V, k, l) => `${fld('Nom', inp(V, k, l, 'name', { label: 'Nom' }), { req: 1 })}${fld('Logiciel', sel(V, k, l, 'sw', Object.entries(X.SOFT).filter(([z]) => z !== 'agent').map(([z, s]) => [z, s[0]]), { label: 'Logiciel' }), { req: 1 })}
  ${fld('Type', sel(V, k, l, 'type', X.LIC_TYPES, { label: 'Type' }), { help: 'Décide de ce que l\'on compte : des appareils ou des personnes' })}${fld('Nombre', inp(V, k, l, 'qty', { label: 'Nombre' }), { help: 'Quantité écrite sur la facture' })}
  ${fld('Expiration', inp(V, k, l, 'expire', { date: 1, label: 'Expiration' }), { help: 'Vide : licence sans fin' })}${fld('Fournisseur', sel(V, k, l, 'supplier', supOpts(V.L), { label: 'Fournisseur' }))}
  ${fld('Autoriser le dépassement de quota', `<label class="gp-chk"><input type="checkbox" data-f="over" ${val(V, k, l, 'over') ? 'checked' : ''}><span>Oui</span></label>`, { help: 'Laissé sur non : l\'outil refuse d\'affecter plus de licences qu\'achetées' })}`;
UI.page('license', {
  nav: 'licenses', crumb: (L, p) => p[1] === 'new' ? 'Nouvelle licence' : (Q.lic(L, p[1]) || {}).name, url: p => 'softwarelicense.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]),
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') return page(head('Nouvel élément : Licence', 'key'), `<div class="gp-form solo" data-rec="new:lic"><div class="gp-grid">${licFields(V, 'new:lic', null)}</div>${addBar('licadd')}</div>`);
    const l = Q.lic(L, p[1]); if (!l) return missing('Licence'); const tab = p[2] || '', k = 'lic:' + l.id, U = X.byUser(l); let body;
    if (tab === 'items') {
      const list = U ? l.users.map(z => Q.user(L, z)) : l.items.map(z => Q.asset(L, z));
      const cols = U ? [{ t: 'Utilisateur', s: u => u.name, v: u => lk(`<b>${esc(u.name)}</b>`, 'user/' + u.login) }, { t: 'Service', s: u => u.dept, v: u => esc(u.dept) }, { t: 'Présence', s: u => u.left, v: u => u.left ? badge('parti le ' + dfr(u.left), 'ko') : badge('présent', 'ok') }]
        : [{ t: 'Élément', s: a => a.name, v: a => link(L, 'Computer', a.id), cls: 'nm' }, { t: 'Statut', s: a => a.status, v: a => stat(a.status) }, { t: 'Lieu', s: a => a.loc, v: a => esc(a.loc) }, { t: 'Logiciel installé', v: a => X.swOf(a).includes(l.sw) ? badge('oui', 'ok') : badge('non', 'warn') }];
      body = `<div class="gp-usage">${usage(l)}</div>${table(V, list, cols, { key: 'li.' + l.id, sel: true, id: r => U ? r.login : r.id, mass: 'licdel', size: 15, extra: btn(U ? 'Affecter à des utilisateurs' : 'Affecter à des ordinateurs', 'licpick', { x: l.id, i: 'plus' }) })}`;
    } else if (tab === 'docs') body = docsTab(V, 'License', l.id);
    else body = `<div data-rec="${k}"><div class="gp-grid">${licFields(V, k, l)}</div>${saveBar(V, k, 'licsave', l.id)}</div>`;
    return page(head(esc(l.name), 'key', '', esc(l.type)), sheet('license/' + l.id, tab, [['', 'Licence'], ['items', 'Éléments affectés', X.licUsed(l)], ['docs', 'Documents', Q.docsOf(L, 'License', l.id).length]], body));
  },
});
MODALS.licpick = (V, m) => {
  const L = V.L, l = Q.lic(L, m.arg), U = X.byUser(l), d = m.d, q = norm(d.q), on = d.ids || [];
  const list = U ? L.users.filter(u => !l.users.includes(u.login)).map(u => [u.login, u.name, `${u.dept}${u.left ? ' · parti' : ''}`]) : Q.alive(L, 'Computer').filter(a => !l.items.includes(a.id)).map(a => [String(a.id), a.name, `${a.loc || 'lieu inconnu'} · ${X.swOf(a).includes(l.sw) ? 'logiciel installé' : 'logiciel absent'}`]);
  const show = list.filter(r => norm(r[1] + ' ' + r[2]).includes(q));
  return { title: `Affecter : ${l.name}`, wide: 1, ok: 'Ajouter', dis: !on.length, body: `<p>${X.licUsed(l)} affectée(s) sur ${l.qty}. ${on.length ? `<b>${on.length} cochée(s).</b>` : ''}</p><div class="gp-fs">${ic('search')}<input type="search" data-m="q" data-rr value="${esc(d.q || '')}" placeholder="Filtrer, par exemple AUR-BIL ou « installé »" aria-label="Filtrer" autocomplete="off"></div>
    <div class="gp-picks">${show.map(r => `<label class="gp-chk"><input type="checkbox" data-m="ids" value="${esc(r[0])}" ${on.includes(r[0]) ? 'checked' : ''}><span><b>${esc(r[1])}</b> <span class="gp-mut">${esc(r[2])}</span></span></label>`).join('') || '<p class="gp-mut">Aucun résultat.</p>'}</div>${show.length > 1 ? btn(`Cocher les ${show.length} lignes affichées`, 'pickall', { x: show.map(r => r[0]).join(','), cls: 'ghost' }) : ''}`,
    run: () => V.act('lic.assign', { id: l.id, add: on }, n => `${n} affectation(s) ajoutée(s).`) };
};
MODALS.licdel = (V, m) => { const ids = [...(V.ui.sel[m.arg] || [])], id = +m.arg.split('.')[1]; return { title: `Actions sur ${plural(ids.length)}`, body: '<p>Retirer ces affectations ? Les licences redeviennent disponibles. Le logiciel, lui, reste installé : l\'outil de parc ne désinstalle rien.</p>', ok: 'Retirer de la licence', run: () => { V.act('lic.assign', { id, del: ids }, 'Affectation retirée.'); V.ui.sel[m.arg] = new Set(); } }; };
ACT.pickall = (V, x) => { const d = V.ui.modal.d; d.ids = [...new Set((d.ids || []).concat(x.split(',')))]; V.paint(); };
ACT.licpick = (V, x) => UI.open(V, 'licpick', x);
ACT.licadd = V => { const id = UI.save(V, 'new:lic', 'lic.add', d => d, 'Licence ajoutée avec succès.'); if (id !== undefined) V.go('license/' + id); };
ACT.licsave = (V, x) => UI.save(V, 'lic:' + x, 'lic.set', patch => ({ id: +x, patch }), 'Licence modifiée.');

// ===================================================================== fournisseurs
UI.page('suppliers', {
  url: () => 'supplier.php',
  v: V => page(head('Fournisseurs', 'truck', goBtn('Ajouter', 'supplier/new', { i: 'plus', pri: 1 })), table(V, V.L.suppliers, [{ t: 'Nom', s: s => s.name, v: s => lk(`<b>${esc(s.name)}</b>`, 'supplier/' + s.id) }, { t: 'Type de tiers', s: s => s.type, v: s => esc(s.type) }, { t: 'Ville', s: s => s.town, v: s => esc(s.town) }, { t: 'Téléphone', v: s => esc(s.phone) }, { t: 'Contrats', s: s => V.L.contracts.filter(c => c.supplier === s.id).length, v: s => V.L.contracts.filter(c => c.supplier === s.id).length, cls: 'num' }], { key: 'sup' })),
});
const supFields = (V, k, s) => `${fld('Nom', inp(V, k, s, 'name', { label: 'Nom' }), { req: 1 })}${fld('Type de tiers', sel(V, k, s, 'type', X.SUP_TYPES, { label: 'Type de tiers' }))}${fld('Ville', inp(V, k, s, 'town', { label: 'Ville' }))}${fld('Téléphone', inp(V, k, s, 'phone', { label: 'Téléphone' }))}${fld('Adresse de messagerie', inp(V, k, s, 'mail', { label: 'Adresse de messagerie' }))}${fld('Commentaires', area(V, k, s, 'note', { label: 'Commentaires' }), { full: 1 })}`;
UI.page('supplier', {
  nav: 'suppliers', crumb: (L, p) => p[1] === 'new' ? 'Nouveau fournisseur' : (Q.supplier(L, p[1]) || {}).name, url: p => 'supplier.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'supplier:' + p[1],
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') return page(head('Nouvel élément : Fournisseur', 'truck'), `<div class="gp-form solo" data-rec="new:sup"><div class="gp-grid">${supFields(V, 'new:sup', null)}</div>${addBar('supadd')}</div>`);
    const s = Q.supplier(L, p[1]); if (!s) return missing('Fournisseur'); const k = 'sup:' + s.id, tab = p[2] || '', cs = L.contracts.filter(c => c.supplier === s.id), as = Q.alive(L).filter(a => a.ic.supplier === s.id);
    const body = tab === 'contracts' ? rows(['Nom', 'Type de contrat', 'Échéance'], cs.map(c => [lk(esc(c.name), 'contract/' + c.id), esc(c.type), due(X.contractInfo(L, c))]), 'Aucun contrat') : tab === 'items' ? rows(['Élément', 'Date d\'achat', 'Valeur'], as.map(a => [link(L, a.it, a.id), dfr(a.ic.buy), money(a.ic.value)]), 'Aucun élément acheté chez ce fournisseur')
      : `<div data-rec="${k}"><div class="gp-grid">${supFields(V, k, s)}</div>${saveBar(V, k, 'supsave', s.id)}</div>`;
    return page(head(esc(s.name), 'truck', '', esc(s.type)), sheet('supplier/' + s.id, tab, [['', 'Fournisseur'], ['contracts', 'Contrats', cs.length], ['items', 'Éléments', as.length]], body));
  },
});
ACT.supadd = V => { const id = UI.save(V, 'new:sup', 'supplier.add', d => d, 'Fournisseur ajouté avec succès.'); if (id !== undefined) V.go('supplier/' + id); };
ACT.supsave = (V, x) => UI.save(V, 'sup:' + x, 'supplier.set', patch => ({ id: +x, patch }), 'Fournisseur modifié.');

// ===================================================================== contrats
UI.page('contracts', {
  url: () => 'contract.php',
  v: V => page(head('Contrats', 'sign', goBtn('Ajouter', 'contract/new', { i: 'plus', pri: 1 }), 'Échéances calculées au ' + dfr(V.L.today)), table(V, V.L.contracts, [
    { t: 'Nom', s: c => c.name, v: c => lk(`<b>${esc(c.name)}</b>`, 'contract/' + c.id), cls: 'w200' }, { t: 'Numéro', s: c => c.num, v: c => mono(c.num) }, { t: 'Type de contrat', s: c => c.type, v: c => esc(c.type) }, { t: 'Fournisseur', s: c => X.supName(V.L, c.supplier), v: c => esc(X.supName(V.L, c.supplier)) },
    { t: 'Échéance', s: c => X.contractInfo(V.L, c).curEnd, v: c => due(X.contractInfo(V.L, c)), cls: 'wrap' }, { t: 'Alertes par mail', s: c => c.alert, v: c => c.alert === 'Aucune' ? badge('aucune', 'warn') : esc(c.alert) }], { key: 'ctr' })),
});
const ctrFields = (V, k, c) => `${fld('Nom', inp(V, k, c, 'name', { label: 'Nom' }), { req: 1 })}${fld('Numéro', inp(V, k, c, 'num', { label: 'Numéro' }))}${fld('Type de contrat', sel(V, k, c, 'type', X.CONTRACT_TYPES, { label: 'Type de contrat' }))}${fld('Fournisseur', sel(V, k, c, 'supplier', supOpts(V.L), { label: 'Fournisseur' }))}
  ${fld('Date de début', inp(V, k, c, 'begin', { date: 1, label: 'Date de début' }))}${fld('Durée initiale du contrat', inp(V, k, c, 'duration', { label: 'Durée initiale du contrat' }), { help: 'En mois' })}${fld('Préavis', inp(V, k, c, 'notice', { label: 'Préavis' }), { help: 'En mois ; 0 s\'il n\'y en a pas' })}${fld('Reconduction', sel(V, k, c || { renewal: 'Jamais' }, 'renewal', X.RENEWALS, { label: 'Reconduction', noempty: 1 }))}
  ${fld('Période de reconduction', inp(V, k, c, 'period', { label: 'Période de reconduction' }), { help: 'En mois' })}${fld('Coût annuel', inp(V, k, c, 'cost', { label: 'Coût annuel' }), { help: 'Hors taxes, en euros' })}${fld('Alertes par mail', sel(V, k, c || { alert: 'Aucune' }, 'alert', X.ALERTS, { label: 'Alertes par mail', noempty: 1 }), { help: '« Préavis » prévient avant la date limite pour dénoncer' })}${fld('Statut', sel(V, k, c || { status: 'En cours' }, 'status', X.CONTRACT_STATES, { label: 'Statut', noempty: 1 }))}
  ${fld('Commentaires', area(V, k, c, 'comment', { label: 'Commentaires', rows: 2 }), { full: 1 })}`;
const calc = (L, c) => { const i = X.contractInfo(L, c); return `<section class="gp-box gp-calc"><h3>${ic('clock', 'sm')}Échéances calculées par l'outil</h3>${i.missing ? banner('warn', 'Il manque la date de début ou la durée : l\'outil ne peut calculer aucune échéance, et aucune alerte ne partira.') : `<dl class="gp-dl"><dt>Fin de la durée initiale</dt><dd>${dfr(i.end)}</dd>${i.renewed ? `<dt>Reconductions déjà passées</dt><dd>${i.renewed}</dd>` : ''}<dt>Fin de la période en cours</dt><dd><b>${dfr(i.curEnd)}</b></dd>${i.deadline ? `<dt>Dernier jour pour dénoncer</dt><dd><b>${dfr(i.deadline)}</b></dd>` : ''}<dt>Situation</dt><dd>${due(i)}</dd></dl>`}</section>`; };
UI.page('contract', {
  nav: 'contracts', crumb: (L, p) => p[1] === 'new' ? 'Nouveau contrat' : (Q.contract(L, p[1]) || {}).name, url: p => 'contract.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'contract:' + p[1],
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') return page(head('Nouvel élément : Contrat', 'sign'), `<div class="gp-form solo" data-rec="new:ctr"><div class="gp-grid">${ctrFields(V, 'new:ctr', null)}</div>${addBar('ctradd')}</div>`);
    const c = Q.contract(L, p[1]); if (!c) return missing('Contrat'); const tab = p[2] || '', k = 'ctr:' + c.id, q = 'citem.' + c.id; let body;
    if (tab === 'items') body = box('Ajouter un élément', 'plus', `<div class="gp-inline"><select data-q="${q}" aria-label="Élément">${opts(Q.alive(L).filter(a => !c.items.includes(a.id)).sort((a, b) => a.name.localeCompare(b.name)).map(a => [a.id, `${a.name} (${X.kind(a.it)})`]), V.ui.q[q], '-----')}</select>${btn('Ajouter', 'ctritem', { x: c.id, i: 'plus', pri: 1 })}</div>`) + rows(['Élément', 'Type', 'Numéro de série', ''], c.items.map(i => Q.asset(L, i)).filter(Boolean).map(a => [link(L, a.it, a.id), esc(X.kind(a.it)), mono(a.serial), btn('', 'ctrdel', { x: c.id + '|' + a.id, i: 'x', aria: 'Retirer cet élément', cls: 'ghost' })]), 'Aucun élément couvert');
    else if (tab === 'docs') body = docsTab(V, 'Contract', c.id);
    else body = `<div data-rec="${k}"><div class="gp-grid">${ctrFields(V, k, c)}</div>${saveBar(V, k, 'ctrsave', c.id)}</div>${calc(L, c)}`;
    return page(head(esc(c.name), 'sign', '', `${esc(c.type)} · ${esc(X.supName(L, c.supplier) || 'fournisseur à compléter')}`), sheet('contract/' + c.id, tab, [['', 'Contrat'], ['items', 'Éléments', c.items.length], ['docs', 'Documents', Q.docsOf(L, 'Contract', c.id).length]], body));
  },
});
ACT.ctradd = V => { const id = UI.save(V, 'new:ctr', 'contract.add', d => d, 'Contrat ajouté avec succès.'); if (id !== undefined) V.go('contract/' + id); };
ACT.ctrsave = (V, x) => UI.save(V, 'ctr:' + x, 'contract.set', patch => ({ id: +x, patch }), 'Contrat modifié.');
ACT.ctritem = (V, x) => { const k = 'citem.' + x, a = V.ui.q[k]; if (!a) return V.toast('Choisis d\'abord un élément.', 'err'); V.ui.q[k] = ''; V.act('contract.items', { id: +x, add: [+a] }, 'Élément ajouté au contrat.'); };

// ===================================================================== documents
UI.page('documents', {
  url: () => 'document.php',
  v: V => page(head('Documents', 'doc', goBtn('Ajouter', 'document/new', { i: 'plus', pri: 1 })), `<div class="gp-filters">${filter(V, 'doc', 'Filtrer par nom')}<select data-q="doccat" aria-label="Rubrique">${opts(X.DOC_CATS, V.ui.q.doccat, 'Toutes les rubriques')}</select></div>`,
    table(V, V.L.docs.filter(d => hit(V, 'doc', d.name) && (!V.ui.q.doccat || d.cat === V.ui.q.doccat)), [{ t: 'Nom', s: d => d.name, v: d => lk(`${ic('doc', 'sm')}<b>${esc(d.name)}</b>`, 'document/' + d.id) }, { t: 'Rubrique', s: d => d.cat, v: d => esc(d.cat) }, { t: 'Date', s: d => d.date, v: d => dfr(d.date) }, { t: 'Éléments associés', s: d => d.links.length, v: d => d.links.length, cls: 'num' }], { key: 'docs' })),
});
const li = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const BODY = {
  text: b => b.text.map(t => `<p>${esc(t)}</p>`).join(''),
  ref: b => `<p><i>${esc(b.intro)}</i></p>${b.secs.map(([t, l]) => `<div class="gp-sec"><h4>${esc(t)}</h4>${li(l)}</div>`).join('')}`,
  table: b => `<div class="gp-tw"><table class="gp-t compact"><thead><tr>${b.heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => `<td class="${/série|inventaire/.test(b.heads[i]) ? 'mono' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>${esc(b.note)}</p>`,
  invoice: b => { const t = b.lines.reduce((s, l) => s + l[1] * l[2], 0); return `<div class="gp-tw"><table class="gp-t compact"><thead><tr><th>Désignation</th><th class="num">Quantité</th><th class="num">Prix unitaire HT</th><th class="num">Total HT</th></tr></thead><tbody>${b.lines.map(l => `<tr><td>${esc(l[0])}</td><td class="num">${l[1]}</td><td class="num">${eur(l[2])}</td><td class="num">${eur(l[1] * l[2])}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total HT</td><td class="num">${eur(t)}</td></tr><tr><td colspan="3">TVA 20 %</td><td class="num">${eur(t * .2)}</td></tr><tr><td colspan="3">Total TTC</td><td class="num">${eur(t * 1.2)}</td></tr></tfoot></table></div><p>${esc(b.note)}</p>`; },
  labels: b => `<div class="gp-labels">${b.labels.map(l => `<figure><figcaption>${esc(l.t)}</figcaption>${X.labelHTML(l)}</figure>`).join('')}</div><p>${esc(b.note)}</p>`,
};
// une étiquette de constructeur et la pastille d'inventaire d'Aurora (servent aussi au mini-jeu gpLabel)
X.barcode = s => { let x = 0, o = ''; for (const c of s) { const n = c.charCodeAt(0); for (const w of [1 + n % 3, 1 + (n >> 2) % 3]) { o += `<rect x="${x}" y="0" width="${w}" height="22"/>`; x += w + 1 + (n >> 4) % 2; } } return `<svg class="gp-bcode" viewBox="0 0 ${x} 22" preserveAspectRatio="none" aria-hidden="true">${o}</svg>`; };
X.labelHTML = (l, wrap = (h => h)) => `<div class="gp-label"><b>${esc(l.brand)}</b>${l.lines.map(([k, v], i) => wrap(`<span>${esc(k)}</span><code>${esc(v)}</code>${/^S/.test(k) ? X.barcode(v) : ''}`, i)).join('')}</div>${l.sticker ? `<div class="gp-sticker"><small>Propriété d'Aurora</small>${wrap(`<code>${esc(l.sticker)}</code>`, 'st')}${X.barcode(l.sticker)}</div>` : ''}`;
UI.page('document', {
  nav: 'documents', crumb: (L, p) => p[1] === 'new' ? 'Nouveau document' : (Q.doc(L, p[1]) || {}).name, url: p => 'document.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'doc:' + ((Q.doc(L, p[1]) || {}).cat || p[1]),
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') return page(head('Nouvel élément : Document', 'doc'), `<div class="gp-form solo" data-rec="new:doc"><div class="gp-grid">${fld('Nom', inp(V, 'new:doc', null, 'name', { label: 'Nom' }), { req: 1 })}${fld('Rubrique', sel(V, 'new:doc', null, 'cat', X.DOC_CATS, { label: 'Rubrique' }))}${fld('Texte du document', area(V, 'new:doc', null, 'text', { label: 'Texte du document', rows: 7 }), { full: 1, help: 'Dans le vrai outil, tu déposerais un fichier. Ici, tu écris directement son contenu.' })}</div>${addBar('docadd')}</div>`);
    const d = Q.doc(L, p[1]); if (!d) return missing('Document'); const tab = p[2] || '';
    const body = tab === 'items' ? rows(['Type', 'Élément', ''], d.links.map(k => [esc(X.kind(k.t)), link(L, k.t, k.id), btn('', 'docunlink', { x: `${d.id}|${k.t}|${k.id}`, i: 'x', aria: 'Dissocier', cls: 'ghost' })]), 'Aucun élément associé. Pour en associer un, ouvre sa fiche, onglet Documents.')
      : `<div class="gp-meta">${esc(d.cat)} · ${dfr(d.date)} · ajouté par ${esc(X.userName(L, d.by))} · <span class="mono">${esc(d.file)}</span></div><article class="gp-paper"><h3>${esc(d.name)}</h3>${BODY[d.body.kind](d.body)}</article>`;
    return page(head(esc(d.name), 'doc'), sheet('document/' + d.id, tab, [['', 'Document'], ['items', 'Éléments associés', d.links.length]], body));
  },
});
ACT.docadd = V => { const id = UI.save(V, 'new:doc', 'doc.add', d => d, 'Document ajouté avec succès.'); if (id !== undefined) V.go('document/' + id); };

// ===================================================================== utilisateurs
UI.page('users', {
  url: () => 'user.php',
  v: V => page(head('Utilisateurs', 'users'), `<div class="gp-filters">${filter(V, 'usr', 'Filtrer par nom ou service')}</div>`, table(V, V.L.users.filter(u => hit(V, 'usr', u.name, u.dept, u.login)), [{ t: 'Identifiant', s: u => u.login, v: u => lk(`<b>${esc(u.login)}</b>`, 'user/' + u.login) }, { t: 'Nom', s: u => u.name, v: u => esc(u.name) }, { t: 'Service', s: u => u.dept, v: u => esc(u.dept) }, { t: 'Fonction', s: u => u.title, v: u => esc(u.title) }, { t: 'Présence', s: u => u.left, v: u => u.left ? badge('parti le ' + dfr(u.left), 'ko') : badge('présent', 'ok') }], { key: 'usr', pager: true, size: 20 })),
});
UI.page('user', {
  nav: 'users', crumb: (L, p) => X.userName(L, p[1]), url: p => 'user.form.php?name=' + p[1], see: (L, p) => 'user:' + p[1],
  v: (V, p) => {
    const L = V.L, u = Q.user(L, p[1]); if (!u) return missing('Utilisateur'); const as = Q.alive(L).filter(a => a.user === u.login), ls = L.lics.filter(l => l.users.includes(u.login));
    return page(head(esc(u.name), 'user', '', `${esc(u.dept)} · ${esc(u.title)}`), u.left ? banner('warn', `Cette personne a quitté Aurora le ${dfr(u.left)}. Ce qui est encore à son nom doit être repris.`) : '',
      box('Matériel attribué', 'pc', rows(['Élément', 'Type', 'Statut'], as.map(a => [link(L, a.it, a.id), esc(X.kind(a.it)), stat(a.status)]), 'Aucun matériel')), box('Licences attribuées', 'key', rows(['Licence', 'Type'], ls.map(l => [link(L, 'License', l.id), esc(l.type)]), 'Aucune licence')));
  },
});

// ===================================================================== administration de l'inventaire
UI.page('inventory', {
  crumb: (L, p) => ({ file: 'Importer depuis un fichier', agents: 'Agents' })[p[1]] || 'Configuration', url: p => p[1] === 'agents' ? 'agent.php' : 'inventory.conf.php' + (p[1] === 'file' ? '?tab=import' : ''), see: (L, p) => 'inventory' + (p[1] ? '/' + p[1] : ''),
  v: (V, p) => {
    const L = V.L, tab = p[1] || '', k = 'inv:conf', on = val(V, k, L.inv, 'on'); let body;
    if (tab === 'file') body = (L.inv.on ? '' : banner('warn', 'L\'inventaire est désactivé, pensez à l\'activer si nécessaire.')) + box('Importer des fichiers d\'inventaire', 'file', `<p>L'agent d'une machine sans réseau peut écrire son inventaire dans un fichier, que l'on apporte ici sur une clé USB.</p><div class="gp-inline"><select data-q="invfile" aria-label="Fichier d'inventaire">${opts(L.inv.files.map(f => [f.name, f.name + (f.done ? ' (déjà importé)' : '')]), V.ui.q.invfile, 'Choisir un fichier…')}</select>${btn('Importer', 'invfile', { i: 'export', pri: 1 })}</div>`)
      + box('Résultats de l\'importation des fichiers d\'inventaire', 'list', rows(['Nom de fichier', 'Résultat', 'Élément'], L.inv.log.filter(z => z.src === 'Fichier').map(z => [esc(L.inv.files.find(f => f.probe.name === z.name).name), badge('Succès', 'ok'), link(L, 'Computer', z.id)]), 'Aucun fichier importé'));
    else if (tab === 'agents') body = rows(['Agent', 'Dernier contact', 'Version', 'Élément'], Q.alive(L, 'Computer').filter(a => a.agent).map(a => [`<b>${esc(a.name)}</b>`, dfr(a.lastInv), X.AGENT, link(L, 'Computer', a.id)]), L.inv.on ? 'Aucun agent' : 'Aucun agent n\'a pu envoyer d\'inventaire : la réception est désactivée');
    else body = `<div data-rec="${k}"><p>Quand l'inventaire est activé, cette console accepte les informations envoyées par les agents installés sur les ordinateurs.</p><div class="gp-grid">${fld('Inventaire activé', `<label class="gp-chk"><input type="checkbox" data-f="on" ${on ? 'checked' : ''}><span>${on ? 'Oui' : 'Non'}</span></label>`, { full: 1 })}${fld('Fréquence de l\'inventaire (en heures)', ro('24'), { full: 1 })}${fld('Adresse du serveur pour les agents', ro(mono(X.SERVER + '/')), { full: 1, help: 'À recopier telle quelle pendant l\'installation d\'un agent' })}</div>${saveBar(V, k, 'invconf')}</div>`;
    return page(head('Inventaire', 'radar'), sheet('inventory', tab, [['', 'Configuration'], ['file', 'Importer depuis un fichier'], ['agents', 'Agents', Q.alive(L, 'Computer').filter(a => a.agent).length]], body));
  },
});
ACT.invconf = V => UI.save(V, 'inv:conf', 'inv.conf', d => ({ on: !!d.on }), n => n ? `Configuration enregistrée. ${n} inventaire(s) en attente reçu(s).` : 'Configuration enregistrée.');
ACT.invfile = V => { if (V.act('inv.file', { file: V.ui.q.invfile || '' }, 'Le processus d\'import est terminé.') !== undefined) { V.ui.q.invfile = ''; V.paint(); } };

// ===================================================================== configuration
UI.page('statuses', { url: () => 'state.php', v: V => page(head('Statuts des éléments', 'tag', '', 'Liste fixée par le référentiel : on choisit dedans, on n\'en invente pas'), rows(['Statut', 'Quand l\'utiliser', 'Éléments'], X.STATUSES.map(s => [stat(s), esc(X.STATUS_HELP[s]), String(Q.alive(V.L).filter(a => a.status === s).length)]))) });
})(typeof window !== 'undefined' ? window : globalThis);
