/* Uptime · Le centre de services (BTS SIO SISR) — pages Parc, Gestion, Administration et Configuration de la console.
   S'inscrit dans les registres de console.js (X.ui.nav, X.ui.page, X.ui.ACT, X.ui.MODALS). La partie Assistance est dans console-tickets.js. */
(function (G) {
'use strict';
const X = G.CSU, Q = X.q, UI = X.ui, { ACT, MODALS } = UI; const { esc, norm, num, eur, DT } = X.util;
const { ic, btn, goBtn, lk, banner, opts, fld, ro, dfr, badge, cnt, head, page, box, missing, sheet, rows, inp, sel, area, val, saveBar, addBar, table, critHTML, applied } = UI.c;

// ===================================================================== menu
for (const [it, d] of Object.entries(X.ITEMTYPES)) UI.nav('parc', [d[0], 'list/' + it, d[2]]);
UI.nav('gest', ['Fournisseurs', 'suppliers', 'truck']); UI.nav('gest', ['Contrats', 'contracts', 'sign']); UI.nav('gest', ['Documents', 'documents', 'doc']);
UI.nav('admin', ['Utilisateurs', 'users', 'users']);

// ===================================================================== morceaux partagés
const ST = { 'En service': 'ok', 'En stock': 'info', 'En réparation': 'warn', 'Retour fournisseur': 'warn', 'À localiser': 'ko', 'En attente d\'effacement': 'warn', 'Réformé': 'mut', 'Volé ou perdu': 'mut' };
const stat = s => s ? `<span class="csu-st ${ST[s] || 'none'}"><i></i>${esc(s)}</span>` : '<span class="csu-mut">—</span>';
const TI = it => X.ITEMTYPES[it][2];
const mono = v => v ? `<span class="mono">${esc(v)}</span>` : '<span class="csu-mut">—</span>';
const money = v => v === '' || v == null ? '' : eur(v);
const supOpts = L => L.suppliers.map(s => [s.id, s.name]);
const link = (L, t, id) => `${ic(X.isItem(t) ? TI(t) : ({ Contract: 'sign', Supplier: 'truck' })[t] || 'link', 'sm')}${lk(esc(X.label(L, t, id)), X.linkRoute(t, id))}`;
const due = i => `<span class="csu-due ${i.lvl}">${esc(i.state)}</span>`;
const filter = (V, k, ph) => `<div class="csu-fs">${ic('search')}<input type="search" data-q="${k}" value="${esc(V.ui.q[k] || '')}" placeholder="${ph}" aria-label="${ph}" autocomplete="off"></div>`;
const hit = (V, k, ...v) => { const q = norm(V.ui.q[k]); return !q || v.some(x => norm(x).includes(q)); };
Object.assign(UI.c, { stat, link, mono, filter, hit });

// onglet Documents, commun à toutes les fiches
const docsTab = (V, t, id) => {
  const L = V.L, mine = Q.docsOf(L, t, id), k = `adoc.${t}.${id}`;
  return box('Associer un document existant', 'link', `<div class="csu-inline"><select data-q="${k}" aria-label="Document">${opts(L.docs.filter(d => !mine.includes(d)).map(d => [d.id, `${d.name} (${d.cat || 'sans rubrique'})`]), V.ui.q[k], '-----')}</select>${btn('Ajouter', 'doclink', { x: `${t}|${id}`, i: 'plus', pri: 1 })}</div>`)
    + rows(['Nom', 'Rubrique', 'Date', ''], mine.map(d => [lk(esc(d.name), 'document/' + d.id), esc(d.cat), dfr(d.date), btn('', 'docunlink', { x: `${d.id}|${t}|${id}`, i: 'x', aria: 'Dissocier ce document', cls: 'ghost' })]), 'Aucun document associé');
};
ACT.doclink = (V, x) => { const [t, id] = x.split('|'), k = `adoc.${t}.${id}`; if (!V.ui.q[k]) return V.toast('Choisis d\'abord un document dans la liste.', 'err'); if (V.act('doc.link', { doc: +V.ui.q[k], links: [{ t, id: +id }] }, 'Document associé.') !== undefined) { V.ui.q[k] = ''; V.paint(); } };
ACT.docunlink = (V, x) => { const [doc, t, id] = x.split('|'); V.act('doc.unlink', { doc: +doc, t, id: +id }, 'Document dissocié.'); };

// ===================================================================== listes du parc
const listPage = (V, it, trash) => {
  const L = V.L; if (!X.isItem(it)) it = 'Computer'; const key = 'a.' + it, crit = applied(V, it), list = X.search(L, it, crit, { trash });
  const cols = (X.COLS[it] || X.COLS['*']).map(k => { const f = X.field(k); return { t: f.t, s: a => f.get(a, L), cls: k === 'name' ? 'nm' : k === 'serial' ? 'mono' : '',
    v: a => k === 'name' ? lk(`<b>${esc(a.name)}</b>`, 'asset/' + a.id) : k === 'status' ? stat(a.status) : f.type === 'date' ? dfr(f.get(a, L)) || '<span class="csu-mut">—</span>' : esc(f.get(a, L)) || '<span class="csu-mut">—</span>' }; });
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
      more += fld('Nouvelle valeur', list ? `<select data-m="value" aria-label="Nouvelle valeur">${opts(list, d.value, '-----')}</select>` : `<input type="text" data-m="value" value="${esc(d.value || '')}" ${f.edit === 'user' ? 'list="csu-users"' : ''} placeholder="${f.edit === 'date' ? 'JJ/MM/AAAA' : ''}" aria-label="Nouvelle valeur" autocomplete="off">`, { full: 1 });
    }
  } else if (d.action === 'doc') more = fld('Document', `<select data-m="doc" aria-label="Document">${opts(L.docs.map(x => [x.id, x.name]), d.doc, '-----')}</select>`, { full: 1 });
  else if (d.action === 'contract') more = fld('Contrat', `<select data-m="contract" aria-label="Contrat">${opts(L.contracts.map(x => [x.id, x.name]), d.contract, '-----')}</select>`, { full: 1 });
  const ready = { edit: !!d.field, doc: !!d.doc, contract: !!d.contract, trash: true }[d.action];
  return { title: `Actions sur ${plural(ids.length)}`, ok: 'Envoyer', dis: !ready,
    body: `<div class="csu-grid">${fld('Action', `<select data-m="action" aria-label="Action">${opts([['edit', 'Modifier'], ['doc', 'Associer un document'], ['contract', 'Ajouter un contrat'], ['trash', 'Mettre à la corbeille']], d.action, '-----')}</select>`, { full: 1 })}${more}</div>`,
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
    const tab = p[2] || '';
    const tabs = [['', X.kind(a.it)], ['mgmt', 'Gestion'], ['contracts', 'Contrats', Q.contractsOf(L, a.id).length], ['docs', 'Documents', Q.docsOf(L, a.it, a.id).length], ['tickets', 'Tickets', Q.ticketsOf(L, a.it, a.id).length], ['hist', 'Historique', a.h.length]];
    const right = a.del ? btn('Restaurer', 'assetrestore', { x: a.id, i: 'undo', pri: 1 }) : btn('Mettre à la corbeille', 'assettrash', { x: a.id, i: 'trash', cls: 'danger' });
    return page(head(esc(a.name) + (a.del ? ' ' + badge('À la corbeille', 'ko') : ''), TI(a.it), right, `${esc(X.kind(a.it))} · ID ${a.id}`), sheet('asset/' + a.id, tab, tabs, (TAB[tab] || TAB[''])(V, a)));
  },
});
const lock = (a, k) => a.locks.includes(k) ? `<span class="csu-lock" title="Ce champ ne sera pas mis à jour depuis l'inventaire automatique">${ic('lock', 'xs')}Verrouillé : ne sera pas mis à jour depuis l'inventaire automatique</span>` : '';
const mainFields = (V, k, a, it) => `
  ${fld('Nom', inp(V, k, a, 'name', { label: 'Nom' }), { req: 1, help: a ? lock(a, 'name') : '' })}${fld('Statut', sel(V, k, a, 'status', X.STATUSES, { label: 'Statut' }))}
  ${fld('Lieu', sel(V, k, a, 'loc', V.L.locations, { label: 'Lieu' }))}${fld('Type', sel(V, k, a, 'type', X.ITEMTYPES[it][4], { label: 'Type' }))}
  ${fld('Fabricant', inp(V, k, a, 'mfr', { label: 'Fabricant' }))}${fld('Modèle', inp(V, k, a, 'model', { label: 'Modèle' }))}
  ${fld('Numéro de série', inp(V, k, a, 'serial', { label: 'Numéro de série' }), { help: a ? lock(a, 'serial') : '' })}${fld('Numéro d\'inventaire', inp(V, k, a, 'inv', { label: 'Numéro d\'inventaire' }))}
  ${fld('Utilisateur', inp(V, k, a, 'user', { label: 'Utilisateur', list: 'csu-users', ph: 'Identifiant, ex. prenom.nom' }), { help: a && a.user ? esc(X.userName(V.L, a.user)) : '' })}${fld('Groupe', inp(V, k, a, 'group', { label: 'Groupe' }))}
  ${fld('Commentaires', area(V, k, a, 'comment', { label: 'Commentaires', rows: 2 }), { full: 1 })}`;
const newAsset = (V, it) => { const k = 'new:' + it; return page(head('Nouvel élément : ' + X.kind(it), TI(it)), `<div class="csu-form solo" data-rec="${k}"><div class="csu-grid">${mainFields(V, k, null, it)}</div>${addBar('assetadd', it)}</div>`); };
const TAB = {
  '': (V, a) => {
    const k = 'asset:' + a.id;
    const inv = a.lastInv ? `<section class="csu-box csu-inv"><h3>${ic('radar', 'sm')}Informations d'inventaire</h3><div class="csu-grid">
      ${fld('Source', ro(esc(a.src)))}${fld('Dernière mise à jour de l\'inventaire', ro(`<b>${dfr(a.lastInv)}</b>`))}${fld('Système d\'exploitation', ro(esc(a.os)))}${fld('Processeur', ro(esc(a.cpu)))}
      ${fld('Mémoire', ro(a.ram ? num(a.ram) + ' Go' : ''))}${fld('Disque', ro(esc(a.disk)))}${fld('Usager', ro(esc(a.contact)), { help: 'Dernière session ouverte, vue par l\'agent' })}${fld('Agent', ro(a.src === 'Agent' ? 'installé, un envoi par jour' : 'aucun agent installé'))}</div></section>`
      : a.it === 'Computer' ? banner('warn', 'Aucun inventaire automatique reçu : le système, la mémoire et les logiciels de cet ordinateur sont inconnus.') : '';
    return `<div data-rec="${k}"><div class="csu-grid">${mainFields(V, k, a, a.it)}</div>${saveBar(V, k, 'assetsave', a.id)}</div>${inv}`;
  },
  mgmt: (V, a) => {
    const k = 'asset:' + a.id, L = V.L, we = X.wEnd(a.ic);
    return `<div data-rec="${k}">${box('Informations financières et administratives', 'euro', `<div class="csu-grid">
      ${fld('Fournisseur', sel(V, k, a, 'ic.supplier', supOpts(L), { label: 'Fournisseur' }))}${fld('Numéro de commande', inp(V, k, a, 'ic.order', { label: 'Numéro de commande' }))}
      ${fld('Bon de livraison', inp(V, k, a, 'ic.bl', { label: 'Bon de livraison' }))}${fld('Numéro de facture', inp(V, k, a, 'ic.invoice', { label: 'Numéro de facture' }))}
      ${fld('Date d\'achat', inp(V, k, a, 'ic.buy', { date: 1, label: 'Date d\'achat' }))}${fld('Date de mise en service', inp(V, k, a, 'ic.use', { date: 1, label: 'Date de mise en service' }))}
      ${fld('Valeur', inp(V, k, a, 'ic.value', { label: 'Valeur' }), { help: 'Prix d\'achat hors taxes, en euros' })}${fld('Date de réforme', inp(V, k, a, 'ic.decom', { date: 1, label: 'Date de réforme' }), { help: 'Jour où l\'élément sort du parc' })}</div>`)}
      ${box('Garantie', 'shield', `<div class="csu-grid">${fld('Date de début de garantie', inp(V, k, a, 'ic.wStart', { date: 1, label: 'Date de début de garantie' }))}${fld('Durée de garantie', inp(V, k, a, 'ic.wMonths', { label: 'Durée de garantie (mois)' }), { help: 'En mois' })}
      ${fld('Date d\'expiration de la garantie', ro(we ? `<b>${dfr(we)}</b> ${we < L.today ? badge('expirée', 'ko') : badge('valide', 'ok')}` : ''), { help: 'Calculée par l\'outil' })}</div>`)}${saveBar(V, k, 'assetsave', a.id)}</div>`;
  },
  contracts: (V, a) => {
    const L = V.L, mine = Q.contractsOf(L, a.id), k = 'actr.' + a.id;
    return box('Ajouter un contrat', 'plus', `<div class="csu-inline"><select data-q="${k}" aria-label="Contrat">${opts(L.contracts.filter(c => !mine.includes(c)).map(c => [c.id, c.name]), V.ui.q[k], '-----')}</select>${btn('Ajouter', 'assetctr', { x: a.id, i: 'plus', pri: 1 })}</div>`)
      + rows(['Nom', 'Type de contrat', 'Fournisseur', 'Échéance', ''], mine.map(c => [lk(esc(c.name), 'contract/' + c.id), esc(c.type), esc(X.supName(L, c.supplier)), due(X.contractInfo(L, c)), btn('', 'ctrdel', { x: c.id + '|' + a.id, i: 'x', aria: 'Retirer ce contrat', cls: 'ghost' })]), 'Aucun contrat');
  },
  docs: (V, a) => docsTab(V, a.it, a.id),
  tickets: (V, a) => `<div class="csu-btnrow">${btn('Nouveau ticket pour cet élément', 'ticketfor', { x: a.it + '|' + a.id, i: 'plus', pri: 1 })}</div>${UI.ticketRows(V.L, Q.ticketsOf(V.L, a.it, a.id))}`,
  hist: (V, a) => rows(['Date', 'Auteur', 'Champ', 'Changement'], a.h.slice().reverse().map(h => [dfr(h.d), esc(h.by), esc(h.f), `${h.o ? `<s>${esc(h.o)}</s> ${ic('chevr', 'xs')} ` : ''}${esc(h.n) || '<span class="csu-mut">vidé</span>'}`])),
};
ACT.assetsave = (V, x) => UI.save(V, 'asset:' + x, 'asset.set', patch => ({ id: +x, patch }), 'Élément modifié avec succès.');
ACT.assetadd = (V, it) => { const id = UI.save(V, 'new:' + it, 'asset.add', fields => ({ it, fields }), 'Élément ajouté avec succès.'); if (id !== undefined) V.go('asset/' + id); };
ACT.assettrash = (V, x) => { const a = Q.asset(V.L, x); UI.open(V, 'confirm', '', { title: 'Mettre à la corbeille', text: `La fiche <b>${esc(a.name)}</b> (n° de série ${esc(a.serial) || 'vide'}) ne comptera plus dans le parc. Tu pourras la restaurer depuis la corbeille.`, ok: 'Mettre à la corbeille', run: () => V.act('asset.trash', { ids: [+x] }, 'Élément mis à la corbeille') }); };
ACT.assetrestore = (V, x) => V.act('asset.restore', { ids: [+x] }, 'Élément restauré.');
ACT.assetctr = (V, x) => { const c = V.ui.q['actr.' + x]; if (!c) return V.toast('Choisis d\'abord un contrat.', 'err'); V.ui.q['actr.' + x] = ''; V.act('contract.items', { id: +c, add: [+x] }, 'Contrat ajouté.'); };
ACT.ctrdel = (V, x) => { const [c, a] = x.split('|'); V.act('contract.items', { id: +c, del: [+a] }, 'Élément retiré du contrat.'); };

// ===================================================================== fournisseurs
UI.page('suppliers', {
  url: () => 'supplier.php',
  v: V => page(head('Fournisseurs', 'truck', goBtn('Ajouter', 'supplier/new', { i: 'plus', pri: 1 })), table(V, V.L.suppliers, [{ t: 'Nom', s: s => s.name, v: s => lk(`<b>${esc(s.name)}</b>`, 'supplier/' + s.id) }, { t: 'Type de tiers', s: s => s.type, v: s => esc(s.type) }, { t: 'Ville', s: s => s.town, v: s => esc(s.town) }, { t: 'Téléphone', v: s => esc(s.phone) }, { t: 'Contrats', s: s => V.L.contracts.filter(c => c.supplier === s.id).length, v: s => V.L.contracts.filter(c => c.supplier === s.id).length, cls: 'num' }], { key: 'sup' })),
});
const supFields = (V, k, s) => `${fld('Nom', inp(V, k, s, 'name', { label: 'Nom' }), { req: 1 })}${fld('Type de tiers', sel(V, k, s, 'type', X.SUP_TYPES, { label: 'Type de tiers' }))}${fld('Ville', inp(V, k, s, 'town', { label: 'Ville' }))}${fld('Téléphone', inp(V, k, s, 'phone', { label: 'Téléphone' }))}${fld('Adresse de messagerie', inp(V, k, s, 'mail', { label: 'Adresse de messagerie' }))}${fld('Commentaires', area(V, k, s, 'note', { label: 'Commentaires' }), { full: 1 })}`;
UI.page('supplier', {
  nav: 'suppliers', crumb: (L, p) => p[1] === 'new' ? 'Nouveau fournisseur' : (Q.supplier(L, p[1]) || {}).name, url: p => 'supplier.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'supplier:' + p[1],
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') return page(head('Nouvel élément : Fournisseur', 'truck'), `<div class="csu-form solo" data-rec="new:sup"><div class="csu-grid">${supFields(V, 'new:sup', null)}</div>${addBar('supadd')}</div>`);
    const s = Q.supplier(L, p[1]); if (!s) return missing('Fournisseur'); const k = 'sup:' + s.id, tab = p[2] || '', cs = L.contracts.filter(c => c.supplier === s.id), as = Q.alive(L).filter(a => a.ic.supplier === s.id);
    const body = tab === 'contracts' ? rows(['Nom', 'Type de contrat', 'Échéance'], cs.map(c => [lk(esc(c.name), 'contract/' + c.id), esc(c.type), due(X.contractInfo(L, c))]), 'Aucun contrat') : tab === 'items' ? rows(['Élément', 'Date d\'achat', 'Valeur'], as.map(a => [link(L, a.it, a.id), dfr(a.ic.buy), money(a.ic.value)]), 'Aucun élément acheté chez ce fournisseur')
      : `<div data-rec="${k}"><div class="csu-grid">${supFields(V, k, s)}</div>${saveBar(V, k, 'supsave', s.id)}</div>`;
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
const calc = (L, c) => { const i = X.contractInfo(L, c); return `<section class="csu-box csu-calc"><h3>${ic('clock', 'sm')}Échéances calculées par l'outil</h3>${i.missing ? banner('warn', 'Il manque la date de début ou la durée : l\'outil ne peut calculer aucune échéance, et aucune alerte ne partira.') : `<dl class="csu-dl"><dt>Fin de la durée initiale</dt><dd>${dfr(i.end)}</dd>${i.renewed ? `<dt>Reconductions déjà passées</dt><dd>${i.renewed}</dd>` : ''}<dt>Fin de la période en cours</dt><dd><b>${dfr(i.curEnd)}</b></dd>${i.deadline ? `<dt>Dernier jour pour dénoncer</dt><dd><b>${dfr(i.deadline)}</b></dd>` : ''}<dt>Situation</dt><dd>${due(i)}</dd></dl>`}</section>`; };
UI.page('contract', {
  nav: 'contracts', crumb: (L, p) => p[1] === 'new' ? 'Nouveau contrat' : (Q.contract(L, p[1]) || {}).name, url: p => 'contract.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'contract:' + p[1],
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') return page(head('Nouvel élément : Contrat', 'sign'), `<div class="csu-form solo" data-rec="new:ctr"><div class="csu-grid">${ctrFields(V, 'new:ctr', null)}</div>${addBar('ctradd')}</div>`);
    const c = Q.contract(L, p[1]); if (!c) return missing('Contrat'); const tab = p[2] || '', k = 'ctr:' + c.id, q = 'citem.' + c.id; let body;
    if (tab === 'items') body = box('Ajouter un élément', 'plus', `<div class="csu-inline"><select data-q="${q}" aria-label="Élément">${opts(Q.alive(L).filter(a => !c.items.includes(a.id)).sort((a, b) => a.name.localeCompare(b.name)).map(a => [a.id, `${a.name} (${X.kind(a.it)})`]), V.ui.q[q], '-----')}</select>${btn('Ajouter', 'ctritem', { x: c.id, i: 'plus', pri: 1 })}</div>`) + rows(['Élément', 'Type', 'Numéro de série', ''], c.items.map(i => Q.asset(L, i)).filter(Boolean).map(a => [link(L, a.it, a.id), esc(X.kind(a.it)), mono(a.serial), btn('', 'ctrdel', { x: c.id + '|' + a.id, i: 'x', aria: 'Retirer cet élément', cls: 'ghost' })]), 'Aucun élément couvert');
    else if (tab === 'docs') body = docsTab(V, 'Contract', c.id);
    else body = `<div data-rec="${k}"><div class="csu-grid">${ctrFields(V, k, c)}</div>${saveBar(V, k, 'ctrsave', c.id)}</div>${calc(L, c)}`;
    return page(head(esc(c.name), 'sign', '', `${esc(c.type)} · ${esc(X.supName(L, c.supplier) || 'fournisseur à compléter')}`), sheet('contract/' + c.id, tab, [['', 'Contrat'], ['items', 'Éléments', c.items.length], ['docs', 'Documents', Q.docsOf(L, 'Contract', c.id).length]], body));
  },
});
ACT.ctradd = V => { const id = UI.save(V, 'new:ctr', 'contract.add', d => d, 'Contrat ajouté avec succès.'); if (id !== undefined) V.go('contract/' + id); };
ACT.ctrsave = (V, x) => UI.save(V, 'ctr:' + x, 'contract.set', patch => ({ id: +x, patch }), 'Contrat modifié.');
ACT.ctritem = (V, x) => { const k = 'citem.' + x, a = V.ui.q[k]; if (!a) return V.toast('Choisis d\'abord un élément.', 'err'); V.ui.q[k] = ''; V.act('contract.items', { id: +x, add: [+a] }, 'Élément ajouté au contrat.'); };

// ===================================================================== documents
UI.page('documents', {
  url: () => 'document.php',
  v: V => page(head('Documents', 'doc', goBtn('Ajouter', 'document/new', { i: 'plus', pri: 1 })), `<div class="csu-filters">${filter(V, 'doc', 'Filtrer par nom')}<select data-q="doccat" aria-label="Rubrique">${opts(X.DOC_CATS, V.ui.q.doccat, 'Toutes les rubriques')}</select></div>`,
    table(V, V.L.docs.filter(d => hit(V, 'doc', d.name) && (!V.ui.q.doccat || d.cat === V.ui.q.doccat)), [{ t: 'Nom', s: d => d.name, v: d => lk(`${ic('doc', 'sm')}<b>${esc(d.name)}</b>`, 'document/' + d.id) }, { t: 'Rubrique', s: d => d.cat, v: d => esc(d.cat) }, { t: 'Date', s: d => d.date, v: d => dfr(d.date) }, { t: 'Éléments associés', s: d => d.links.length, v: d => d.links.length, cls: 'num' }], { key: 'docs' })),
});
const li = a => `<ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
const BODY = {
  text: b => b.text.map(t => `<p>${esc(t)}</p>`).join(''),
  ref: b => `<p><i>${esc(b.intro)}</i></p>${b.secs.map(([t, l]) => `<div class="csu-sec"><h4>${esc(t)}</h4>${li(l)}</div>`).join('')}`,
  table: b => `<div class="csu-tw"><table class="csu-t compact"><thead><tr>${b.heads.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map((c, i) => `<td class="${/série|inventaire/.test(b.heads[i]) ? 'mono' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>${esc(b.note)}</p>`,
  invoice: b => { const t = b.lines.reduce((s, l) => s + l[1] * l[2], 0); return `<div class="csu-tw"><table class="csu-t compact"><thead><tr><th>Désignation</th><th class="num">Quantité</th><th class="num">Prix unitaire HT</th><th class="num">Total HT</th></tr></thead><tbody>${b.lines.map(l => `<tr><td>${esc(l[0])}</td><td class="num">${l[1]}</td><td class="num">${eur(l[2])}</td><td class="num">${eur(l[1] * l[2])}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Total HT</td><td class="num">${eur(t)}</td></tr><tr><td colspan="3">TVA 20 %</td><td class="num">${eur(t * .2)}</td></tr><tr><td colspan="3">Total TTC</td><td class="num">${eur(t * 1.2)}</td></tr></tfoot></table></div><p>${esc(b.note)}</p>`; },
  labels: b => `<div class="csu-labels">${b.labels.map(l => `<figure><figcaption>${esc(l.t)}</figcaption>${X.labelHTML(l)}</figure>`).join('')}</div><p>${esc(b.note)}</p>`,
};
// une étiquette de constructeur et la pastille d'inventaire d'Aurora
X.barcode = s => { let x = 0, o = ''; for (const c of s) { const n = c.charCodeAt(0); for (const w of [1 + n % 3, 1 + (n >> 2) % 3]) { o += `<rect x="${x}" y="0" width="${w}" height="22"/>`; x += w + 1 + (n >> 4) % 2; } } return `<svg class="csu-bcode" viewBox="0 0 ${x} 22" preserveAspectRatio="none" aria-hidden="true">${o}</svg>`; };
X.labelHTML = (l, wrap = (h => h)) => `<div class="csu-label"><b>${esc(l.brand)}</b>${l.lines.map(([k, v], i) => wrap(`<span>${esc(k)}</span><code>${esc(v)}</code>${/^S/.test(k) ? X.barcode(v) : ''}`, i)).join('')}</div>${l.sticker ? `<div class="csu-sticker"><small>Propriété d'Aurora</small>${wrap(`<code>${esc(l.sticker)}</code>`, 'st')}${X.barcode(l.sticker)}</div>` : ''}`;
UI.page('document', {
  nav: 'documents', crumb: (L, p) => p[1] === 'new' ? 'Nouveau document' : (Q.doc(L, p[1]) || {}).name, url: p => 'document.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'doc:' + ((Q.doc(L, p[1]) || {}).cat || p[1]),
  v: (V, p) => {
    const L = V.L; if (p[1] === 'new') return page(head('Nouvel élément : Document', 'doc'), `<div class="csu-form solo" data-rec="new:doc"><div class="csu-grid">${fld('Nom', inp(V, 'new:doc', null, 'name', { label: 'Nom' }), { req: 1 })}${fld('Rubrique', sel(V, 'new:doc', null, 'cat', X.DOC_CATS, { label: 'Rubrique' }))}${fld('Texte du document', area(V, 'new:doc', null, 'text', { label: 'Texte du document', rows: 7 }), { full: 1, help: 'Dans le vrai outil, tu déposerais un fichier. Ici, tu écris directement son contenu.' })}</div>${addBar('docadd')}</div>`);
    const d = Q.doc(L, p[1]); if (!d) return missing('Document'); const tab = p[2] || '';
    const body = tab === 'items' ? rows(['Type', 'Élément', ''], d.links.map(k => [esc(X.kind(k.t)), link(L, k.t, k.id), btn('', 'docunlink', { x: `${d.id}|${k.t}|${k.id}`, i: 'x', aria: 'Dissocier', cls: 'ghost' })]), 'Aucun élément associé. Pour en associer un, ouvre sa fiche, onglet Documents.')
      : `<div class="csu-meta">${esc(d.cat)} · ${dfr(d.date)} · ajouté par ${esc(X.userName(L, d.by))} · <span class="mono">${esc(d.file)}</span></div><article class="csu-paper"><h3>${esc(d.name)}</h3>${BODY[d.body.kind](d.body)}</article>`;
    return page(head(esc(d.name), 'doc'), sheet('document/' + d.id, tab, [['', 'Document'], ['items', 'Éléments associés', d.links.length]], body));
  },
});
ACT.docadd = V => { const id = UI.save(V, 'new:doc', 'doc.add', d => d, 'Document ajouté avec succès.'); if (id !== undefined) V.go('document/' + id); };

// ===================================================================== utilisateurs
UI.page('users', {
  url: () => 'user.php',
  v: V => page(head('Utilisateurs', 'users'), `<div class="csu-filters">${filter(V, 'usr', 'Filtrer par nom ou service')}</div>`, table(V, V.L.users.filter(u => hit(V, 'usr', u.name, u.dept, u.login)), [{ t: 'Identifiant', s: u => u.login, v: u => lk(`<b>${esc(u.login)}</b>`, 'user/' + u.login) }, { t: 'Nom', s: u => u.name, v: u => esc(u.name) }, { t: 'Service', s: u => u.dept, v: u => esc(u.dept) }, { t: 'Fonction', s: u => u.title, v: u => esc(u.title) }, { t: 'Téléphone', s: u => u.tel, v: u => 'Poste ' + esc(u.tel) }], { key: 'usr', pager: true, size: 20 })),
});
UI.page('user', {
  nav: 'users', crumb: (L, p) => X.userName(L, p[1]), url: p => 'user.form.php?name=' + p[1], see: (L, p) => 'user:' + p[1],
  v: (V, p) => {
    const L = V.L, u = Q.user(L, p[1]); if (!u) return missing('Utilisateur'); const as = Q.alive(L).filter(a => a.user === u.login);
    return page(head(esc(u.name), 'user', '', `${esc(u.dept)} · ${esc(u.title)}`), `<div class="csu-form solo"><div class="csu-grid">${fld('Identifiant', ro(`<span class="mono">${esc(u.login)}</span>`))}${fld('Téléphone', ro(`Poste <b>${esc(u.tel)}</b>`), { help: 'Numéro de l\'annuaire : c\'est celui qu\'on rappelle' })}${fld('Service', ro(esc(u.dept)))}${fld('Fonction', ro(esc(u.title)))}</div></div>`,
      box('Matériel attribué', 'pc', rows(['Élément', 'Type', 'Statut'], as.map(a => [link(L, a.it, a.id), esc(X.kind(a.it)), stat(a.status)]), 'Aucun matériel')), box('Tickets ouverts par cette personne', 'headset', UI.ticketRows(L, L.tickets.filter(t => t.by === u.login).reverse())));
  },
});

})(typeof window !== 'undefined' ? window : globalThis);
