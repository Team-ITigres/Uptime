/* Uptime — cours « Le réseau, de zéro » : deux vues de la console « Plan ».
   Catalogue : câbles et connecteurs à examiner, avec un calculateur « quel câble pour cette liaison ? ».
   Périmètres : les zones du siège d'Aurora, les passages ouverts ou fermés entre elles, et un essai pour vérifier. */
(function (G) {
'use strict';
const X = G.RZ, esc = X.esc;

// ================================================================ catalogue des câbles et connecteurs
const DESSIN = {
  rj45: '<path d="M10 22h34v26H10zM18 22v-8h18v8M22 48v12h10V48"/><path class="or" d="M14 24v8M18 24v8M22 24v8M26 24v8M30 24v8M34 24v8M38 24v8M42 24v8"/>',
  rj11: '<path d="M15 24h24v22H15zM21 24v-7h12v7M24 46v13h6V46"/><path class="or" d="M21 26v7M25 26v7M29 26v7M33 26v7"/>',
  lc: '<path d="M12 18h12v30H12zM30 18h12v30H30zM15 48v12M36 48v12"/><path class="or" d="M18 8v10M36 8v10"/>',
  sc: '<path d="M14 18h26v28H14zM22 46v14h10V46"/><path class="or" d="M27 6v12"/>',
  sfp: '<path d="M8 20h40v22H8zM8 26H2M8 36H2"/><path class="or" d="M36 24h8v6h-8zM36 33h8v6h-8z"/>',
  usb: '<path d="M12 14h30v24H12zM18 38h18v18H18z"/><path class="or" d="M18 20h6v6h-6zM30 20h6v6h-6z"/>',
};
const PIECES = [
  { id: 'rj45', nom: 'Connecteur RJ45', ou: 'Au bout d\'un câble réseau en cuivre', voir: 'Huit contacts dorés et une languette en plastique', dit: 'C\'est lui qui se branche dans un PC, une prise murale ou un switch. Il doit faire « clic ».' },
  { id: 'rj11', nom: 'Connecteur RJ11', ou: 'Au bout d\'un fil de téléphone', voir: 'Plus étroit, quatre contacts', dit: 'Il entre dans une prise RJ45, mais ne fait pas passer le réseau. C\'est un piège classique dans les tiroirs.' },
  { id: 'sc', nom: 'Connecteur SC', ou: 'Au bout d\'une fibre, côté box ou prise optique', voir: 'Carré, il se pousse et se tire. Vert, il est taillé en biais', dit: 'La fibre d\'un opérateur arrive souvent sur ce connecteur. Ne regarde jamais dedans : la lumière est invisible et dangereuse pour l\'œil.' },
  { id: 'lc', nom: 'Connecteur LC double', ou: 'Au bout d\'une fibre, dans une salle informatique', voir: 'Deux petits carrés côte à côte', dit: 'Un brin pour envoyer, un brin pour recevoir. Si rien ne s\'allume, les deux brins sont peut-être croisés.' },
  { id: 'sfp', nom: 'Module SFP', ou: 'Dans la cage métallique d\'un switch', voir: 'Un petit bloc de métal avec deux trous', dit: 'Il transforme le signal électrique en lumière. On le choisit selon la fibre et la distance.' },
];
const SUPPORTS = [
  { id: 'cat6', nom: 'Cuivre, catégorie 6', max: 100, debit: 1, proche: 55, parasite: false, dehors: false, prix: 1, pourquoi: 'simple, bon marché, 1 Gbit/s jusqu\'à 100 mètres et 10 Gbit/s jusqu\'à 55 mètres environ' },
  { id: 'cat6a', nom: 'Cuivre, catégorie 6A', max: 100, debit: 10, parasite: false, dehors: false, prix: 2, pourquoi: '10 Gbit/s sur 100 mètres, là où la catégorie 6 s\'arrête vers 55 mètres' },
  { id: 'om4', nom: 'Fibre multimode OM4', max: 400, debit: 10, parasite: true, dehors: true, prix: 3, pourquoi: 'insensible aux parasites, 10 Gbit/s jusqu\'à environ 400 mètres, avec des modules peu coûteux' },
  { id: 'os2', nom: 'Fibre monomode OS2', max: 10000, debit: 10, parasite: true, dehors: true, prix: 4, pourquoi: 'la lumière va droit : des kilomètres sans perte gênante' },
];
X.SUPPORTS = SUPPORTS;
// Le support le plus simple qui remplit toutes les conditions, et la raison du refus des autres
X.choisirSupport = b => {
  const R = SUPPORTS.map(s => ({ s, non: b.dist > s.max ? `${s.max >= 1000 ? s.max / 1000 + ' km' : s.max + ' m'} au plus` : b.debit > (s.proche && b.dist <= s.proche ? 10 : s.debit) ? `trop lent : ${s.debit} Gbit/s sur cette distance` : b.parasite && !s.parasite ? 'le cuivre capte les parasites électriques' : b.batiments && !s.dehors ? 'entre deux bâtiments, le cuivre conduit la foudre et les écarts de tension' : '' })); return { liste: R, choix: (R.filter(x => !x.non).sort((a, b2) => a.s.prix - b2.s.prix)[0] || {}).s || null };
};
X.vueCatalogue = L => {
  const u = L.ui.cat ||= { p: 'rj45', b: { dist: 40, debit: 1, parasite: false, batiments: false } }; const p = PIECES.find(x => x.id === u.p), r = X.choisirSupport(u.b), d = u.b.dist;
  return `<div class="rep"><section><h3>Reconnaître un connecteur</h3><div class="pieces">${PIECES.map(x => `<button type="button" data-piece="${x.id}" class="${x.id === u.p ? 'on' : ''}"><svg viewBox="0 0 54 64" aria-hidden="true">${DESSIN[x.id]}</svg>${x.nom}</button>`).join('')}</div><div class="fiche"><h4>${p.nom}</h4><dl><dt>Où ?</dt><dd>${p.ou}</dd><dt>À quoi le reconnaître</dt><dd>${p.voir}</dd></dl><p>${p.dit}</p></div></section>
  <section><h3>Quel câble pour cette liaison ?</h3><div class="regl"><label>Longueur : <b>${d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : d + ' m'}</b><input type="range" min="0" max="100" step="1" value="${Math.round(Math.log(d / 5) / Math.log(1000) * 100)}" data-lia="dist"></label><label>Débit voulu <select data-lia="debit"><option value="1" ${u.b.debit === 1 ? 'selected' : ''}>1 Gbit/s</option><option value="10" ${u.b.debit === 10 ? 'selected' : ''}>10 Gbit/s</option></select></label><label class="case"><input type="checkbox" data-lia="parasite" ${u.b.parasite ? 'checked' : ''}>Passe près de gros moteurs</label><label class="case"><input type="checkbox" data-lia="batiments" ${u.b.batiments ? 'checked' : ''}>Relie deux bâtiments</label></div>
  <ul class="supports">${r.liste.map(x => `<li class="${r.choix === x.s ? 'choix' : x.non ? 'non' : ''}"><b>${x.s.nom}</b><span>${x.non ? 'Non : ' + x.non : r.choix === x.s ? 'Le bon choix : ' + x.s.pourquoi : 'Possible, mais plus cher que nécessaire'}</span></li>`).join('')}</ul></section></div>`;
};

// ================================================================ périmètres : des zones, et des passages entre elles
const Z = { internet: ['Internet', 150, 74], invites: ['Wi-Fi invités', 150, 256], dmz: ['Zone publique (DMZ)', 610, 74], interne: ['Réseau interne', 610, 256] };
const DANS = { internet: 'tout le monde, clients et pirates', invites: 'les téléphones des visiteurs', dmz: 'WEB01, le site d\'Aurora', interne: 'les postes et les serveurs de fichiers' };
const PASSAGES = [
  ['internet', 'dmz', 'Les clients ouvrent le site', true, 'Le site public est fait pour être visité : ce passage doit rester ouvert, pour le web seulement.'], ['internet', 'interne', 'Un inconnu atteint un poste', false, 'Personne ne doit entrer directement depuis Internet dans le réseau interne.'],
  ['invites', 'internet', 'Un visiteur navigue', true, 'C\'est le service rendu aux visiteurs.'], ['invites', 'interne', 'Un visiteur atteint l\'imprimante ou les fichiers', false, 'Le téléphone d\'un visiteur n\'est pas contrôlé par Aurora : il ne doit rien voir du réseau interne.'],
  ['dmz', 'interne', 'Le site web atteint les postes', false, 'Un site public est la machine la plus attaquée. S\'il est piraté, l\'attaquant ne doit pas pouvoir continuer vers l\'intérieur.'], ['interne', 'internet', 'Un salarié navigue', true, 'Les salariés travaillent avec des sites extérieurs.'],
];
X.PASSAGES = PASSAGES;
const etatZ = L => (L.ui.zones ||= { o: { 'internet>dmz': true, 'internet>interne': false, 'invites>internet': true, 'invites>interne': true, 'dmz>interne': true, 'interne>internet': true }, t: null });
X.zonesSures = L => PASSAGES.every(p => etatZ(L).o[p[0] + '>' + p[1]] === p[3]);
X.vuePerimetres = L => {
  const u = etatZ(L), t = u.t && PASSAGES.find(p => p[0] + '>' + p[1] === u.t), F = [380, 165]; let s = '';
  for (const [k, [n, x, y]] of Object.entries(Z)) s += `<g class="zone z-${k} ${t && (t[0] === k || t[1] === k) ? 'on' : ''}"><rect x="${x - 130}" y="${y - 52}" width="260" height="104" rx="14"/><text x="${x}" y="${y - 6}">${n}</text><text x="${x}" y="${y + 18}" class="pt">${DANS[k]}</text></g>`;
  for (const [k, [, x, y]] of Object.entries(Z)) { const c = x < 380 ? 130 : -130; s = `<path class="lia ${t && (t[0] === k || (t[1] === k && u.o[u.t])) ? 'on' : t && t[1] === k ? 'stop' : ''}" d="M${x + c} ${y} L${F[0]} ${F[1]}"/>` + s; }
  s += `<g class="mur ${t ? (u.o[u.t] ? 'oui' : 'non') : ''}"><rect x="342" y="128" width="76" height="74" rx="8"/><path d="M342 152h76M342 177h76M367 128v24M393 152v25M367 177v25"/><text x="380" y="222">Pare-feu</text></g>`;
  return `<div class="rep zones"><section><svg viewBox="0 0 760 330" role="img" aria-label="Les zones du réseau d'Aurora">${s}</svg><p class="verdict ${t ? (u.o[u.t] === t[3] ? 'ok' : 'ko') : ''}" role="status">${t ? `<b>${esc(t[2])} : ${u.o[u.t] ? 'le pare-feu laisse passer.' : 'le pare-feu bloque.'}</b> ${esc(t[4])}` : 'Essaie un passage : le trajet s\'allume sur le schéma.'}</p></section><section><h3>Passages entre les zones</h3><p class="mu">Un périmètre, c'est une zone et la liste de ce qui a le droit d'y entrer.</p><ul class="passages">${PASSAGES.map(p => { const k = p[0] + '>' + p[1]; return `<li><span><b>${Z[p[0]][0]} → ${Z[p[1]][0]}</b><small>${p[2]}</small></span><button type="button" class="b" data-essai="${k}">Essayer</button><label class="bascule"><input type="checkbox" data-passage="${k}" ${u.o[k] ? 'checked' : ''} aria-label="${Z[p[0]][0]} vers ${Z[p[1]][0]}"><i></i>${u.o[k] ? 'Ouvert' : 'Fermé'}</label></li>`; }).join('')}</ul></section></div>`;
};
// Gestes communs aux deux vues ; renvoie true si l'état a changé
X.geste = (L, e) => {
  const t = e.target.closest('[data-piece],[data-essai],[data-passage],[data-lia]'); if (!t) return false; const d = t.dataset;
  if (e.type === 'click') { if (d.piece) { L.ui.cat.p = d.piece; X.ev(L, 'piece', { p: d.piece }); return true; } if (d.essai) { etatZ(L).t = d.essai; X.ev(L, 'essai-zone', { p: d.essai, ok: etatZ(L).o[d.essai] }); return true; } return false; }
  if (d.passage) { etatZ(L).o[d.passage] = t.checked; etatZ(L).t = d.passage; X.ev(L, 'passage', { p: d.passage, ouvert: t.checked }); return true; }
  if (d.lia) { const b = L.ui.cat.b; if (d.lia === 'dist') { const v = 5 * 1000 ** (+t.value / 100); b.dist = v < 100 ? Math.round(v / 5) * 5 : v < 1000 ? Math.round(v / 10) * 10 : Math.round(v / 100) * 100; } else if (d.lia === 'debit') b.debit = +t.value; else b[d.lia] = t.checked; const c = X.choisirSupport(b).choix; X.ev(L, 'liaison', Object.assign({ choix: c && c.id }, b)); return true; } return false;
};
})(typeof window !== 'undefined' ? window : globalThis);
