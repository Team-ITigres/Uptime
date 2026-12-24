/* Uptime · Gérer le parc informatique (BTS SIO SISR) — partie Assistance de la console : liste des tickets, création, fiche avec suivis.
   Ce cours ne s'en sert que pour signaler. btssupport reprend ce fichier et l'enrichit : le modèle (sim.js, « tickets ») porte déjà
   l'urgence, l'impact, le technicien, les suivis et la solution ; il reste à ajouter la matrice de priorité, les délais et l'escalade. */
(function (G) {
'use strict';
const X = G.GP, Q = X.q, UI = X.ui, { ACT } = UI; const { esc } = X.util;
const { ic, btn, goBtn, lk, banner, opts, fld, ro, dfr, badge, head, page, box, missing, rows, inp, sel, area, saveBar, addBar, table, link } = UI.c;

UI.nav('assist', ['Tickets', 'tickets', 'list']); UI.nav('assist', ['Créer un ticket', 'ticket/new', 'plus']);

const TST = { Nouveau: 'info', 'En cours (Attribué)': 'warn', 'En attente': 'warn', Résolu: 'ok', Clos: 'mut' };
const tstat = s => `<span class="gp-st ${TST[s]}"><i></i>${esc(s)}</span>`;
const techs = L => L.users.filter(u => u.dept === 'Informatique' && u.login !== L.me).map(u => [u.login, u.name]);
const itemsHTML = (L, t) => t.items.map(i => `<span class="gp-chip">${link(L, i.t, i.id)}</span>`).join(' ') || '<span class="gp-mut">aucun</span>';
UI.ticketRows = (L, list) => rows(['ID', 'Titre', 'Statut', 'Catégorie', 'Date d\'ouverture', 'Attribué à'], list.map(t => [String(t.id), lk(esc(t.title), 'ticket/' + t.id), tstat(t.status), esc(t.cat), dfr(t.date), esc(X.userName(L, t.tech)) || '<span class="gp-mut">personne</span>']), 'Aucun ticket');

UI.page('tickets', {
  url: () => 'ticket.php',
  v: V => page(head('Tickets', 'headset', goBtn('Créer un ticket', 'ticket/new', { i: 'plus', pri: 1 })), table(V, V.L.tickets.slice().reverse(), [
    { t: 'ID', s: t => t.id, v: t => t.id }, { t: 'Titre', s: t => t.title, v: t => lk(`<b>${esc(t.title)}</b>`, 'ticket/' + t.id) }, { t: 'Type', s: t => t.type, v: t => esc(t.type) }, { t: 'Statut', s: t => t.status, v: t => tstat(t.status) }, { t: 'Catégorie', s: t => t.cat, v: t => esc(t.cat) },
    { t: 'Date d\'ouverture', s: t => t.date, v: t => dfr(t.date) }, { t: 'Demandeur', s: t => X.userName(V.L, t.by), v: t => esc(X.userName(V.L, t.by)) }, { t: 'Attribué à', s: t => X.userName(V.L, t.tech), v: t => esc(X.userName(V.L, t.tech)) || '<span class="gp-mut">personne</span>' }, { t: 'Éléments', v: t => itemsHTML(V.L, t), cls: 'wrap' }], { key: 'tk', empty: 'Aucun ticket' })),
});

const NEW = 'new:ticket';
const itemOptions = L => Q.alive(L).slice().sort((a, b) => a.name.localeCompare(b.name)).map(a => [a.it + '|' + a.id, `${a.name} (${X.kind(a.it)})`]).concat(L.unmanaged.filter(u => !u.to).map(u => ['Unmanaged|' + u.id, `${u.name} (Actif non géré)`]));
const pickItem = (V, k, act, x) => `<div class="gp-inline"><select data-q="${k}" aria-label="Élément à associer">${opts(itemOptions(V.L), V.ui.q[k], '-----')}</select>${btn('Associer', act, { x, i: 'link' })}</div>`;
const newTicket = V => {
  const L = V.L, items = V.ui.newItems || [];
  return page(head('Créer un ticket', 'headset'), `<div class="gp-form solo" data-rec="${NEW}"><div class="gp-grid">
    ${fld('Type', sel(V, NEW, { type: 'Incident' }, 'type', ['Incident', 'Demande'], { label: 'Type', noempty: 1 }), { help: 'Incident : quelque chose ne va pas. Demande : on a besoin de quelque chose' })}${fld('Catégorie', sel(V, NEW, null, 'cat', X.TICKET_CATS, { label: 'Catégorie' }))}
    ${fld('Titre', inp(V, NEW, null, 'title', { label: 'Titre' }), { req: 1, full: 1 })}${fld('Description', area(V, NEW, null, 'content', { label: 'Description', rows: 5, ph: 'Des faits : quoi, où, quand.' }), { req: 1, full: 1 })}
    ${fld('Attribué à', sel(V, NEW, null, 'tech', techs(L), { label: 'Attribué à' }))}${fld('Éléments', `${items.length ? `<div class="gp-chips">${items.map((i, n) => `<span class="gp-chip">${link(L, i.t, i.id)}${btn('', 'newitemdel', { x: n, i: 'x', aria: 'Retirer cet élément', cls: 'ghost' })}</span>`).join('')}</div>` : ''}${pickItem(V, 'newitem', 'newitem', '')}`, { full: 1 })}
  </div>${addBar('ticketadd')}</div>`);
};
UI.page('ticket', {
  nav: (L, p) => p[1] === 'new' ? 'ticket/new' : 'tickets', crumb: (L, p) => p[1] === 'new' ? '' : 'Ticket ' + p[1], url: p => 'ticket.form.php' + (p[1] === 'new' ? '' : '?id=' + p[1]), see: (L, p) => 'ticket:' + p[1],
  v: (V, p) => {
    if (p[1] === 'new') return newTicket(V);
    const L = V.L, t = Q.ticket(L, p[1]); if (!t) return missing('Ticket'); const k = 'tk:' + t.id, r = 'tr:' + t.id, q = 'titem.' + t.id;
    const msg = (by, d, kind, text, me) => `<article class="gp-msg ${kind === 'Solution' ? 'sol' : ''} ${me ? 'me' : ''}"><header><b>${esc(X.userName(L, by))}</b><span>${dfr(d)}</span>${kind ? badge(esc(kind), kind === 'Solution' ? 'ok' : 'info') : ''}</header><p>${esc(text).replace(/\n/g, '<br>')}</p></article>`;
    return page(head(esc(t.title), 'headset', '', `Ticket ${t.id} · ${esc(t.type)}`), `<div class="gp-tk"><div class="gp-thread">${msg(t.by, t.date, '', t.content)}${t.fu.map(f => msg(f.by, f.d, f.kind, f.text, true)).join('')}
      <div class="gp-reply" data-rec="${r}">${area(V, r, null, 'text', { label: 'Texte du suivi', rows: 3, ph: 'Ajouter un suivi…' })}<div class="gp-btnrow">${btn('Ajouter un suivi', 'tkreply', { x: t.id + '|Suivi', i: 'reply' })}${btn('Ajouter une solution', 'tkreply', { x: t.id + '|Solution', i: 'ok' })}</div></div></div>
      <aside class="gp-side" data-rec="${k}"><h3>Ticket</h3>${fld('Statut', sel(V, k, t, 'status', X.TICKET_STATES, { label: 'Statut', noempty: 1 }))}${fld('Catégorie', sel(V, k, t, 'cat', X.TICKET_CATS, { label: 'Catégorie' }))}${fld('Demandeur', ro(esc(X.userName(L, t.by))))}${fld('Attribué à', sel(V, k, t, 'tech', techs(L), { label: 'Attribué à' }))}${saveBar(V, k, 'tksave', t.id)}
      <h3>Éléments</h3><div class="gp-chips">${itemsHTML(L, t)}</div>${pickItem(V, q, 'tkitem', t.id)}</aside></div>`);
  },
});
ACT.ticketfor = (V, x) => { const [t, id] = x.split('|'); V.ui.newItems = [{ t, id: +id }]; V.go('ticket/new'); };
ACT.newitem = V => { const v = V.ui.q.newitem; if (!v) return V.toast('Choisis d\'abord un élément.', 'err'); const [t, id] = v.split('|'), l = V.ui.newItems = V.ui.newItems || []; if (!l.some(i => i.t === t && i.id === +id)) l.push({ t, id: +id }); V.ui.q.newitem = ''; V.paint(); };
ACT.newitemdel = (V, x) => { V.ui.newItems.splice(+x, 1); V.paint(); };
ACT.ticketadd = V => { const id = UI.save(V, NEW, 'ticket.add', d => Object.assign(d, { items: V.ui.newItems || [] }), n => `Votre ticket a bien été enregistré. (Ticket : ${n})`); if (id !== undefined) { V.ui.newItems = []; V.go('ticket/' + id); } };
ACT.tksave = (V, x) => UI.save(V, 'tk:' + x, 'ticket.set', patch => ({ id: +x, patch }), 'Ticket modifié.');
ACT.tkreply = (V, x) => { const [id, kind] = x.split('|'); UI.save(V, 'tr:' + id, 'ticket.reply', d => ({ id: +id, kind, text: d.text }), `${kind} ajouté${kind === 'Solution' ? 'e' : ''}.`); };
ACT.tkitem = (V, x) => { const k = 'titem.' + x, v = V.ui.q[k]; if (!v) return V.toast('Choisis d\'abord un élément.', 'err'); const [t, id] = v.split('|'); V.ui.q[k] = ''; V.act('ticket.items', { id: +x, add: [{ t, id: +id }] }, 'Élément associé.'); };
})(typeof window !== 'undefined' ? window : globalThis);
