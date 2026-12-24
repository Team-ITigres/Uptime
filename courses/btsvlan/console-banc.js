/* Uptime — cours btsvlan : pages de la console qui montrent le réseau. Schéma et câblage, façade des équipements et fiche
   d'un port, suivi d'une trame pas à pas, arbre du spanning tree, tables MAC. */
(function (G) {
'use strict';
const X = G.BVL, { esc, icon, note, head, field, select, btn, seg, kv, table, tag, vtag, dlg, nomVlan, hotes, switchs, actifs, TYPES, P, ACT } = X.ui;
const { PK, linkOf, logical, longIf, n2ip } = X;
const court = p => p.replace(/^Gi\d+\/\d+\//, '').replace(/^Gi/, ''), num = p => +p.split('/').pop();
const nomPort = (d, p) => d.kind === 'host' ? 'prise réseau' : d.kind === 'dumb' ? 'prise ' + p.slice(1) : p;

// ================================================================ état d'un port, en une phrase
const CAUSES = { bpduguard: 'un switch a été branché sur ce port, réservé à un poste (BPDU Guard)', 'channel-misconfig': 'l\'agrégat est réglé d\'un seul côté' };
function etatPort(L, dn, p) {
  const d = L.D[dn], i = d.ifs[p], P0 = L.c.P[PK(dn, p)], lk = linkOf(L, dn, p);
  if (i.err) return { k: 'err', t: `Coupé par l'équipement : ${CAUSES[i.err] || i.err}.` }; if (i.shut) return { k: 'shut', t: 'Éteint par réglage (shutdown).' }; if (!lk) return { k: 'vide', t: 'Allumé, rien n\'est branché.' }; if (!P0 || !P0.up) return { k: 'vide', t: `Allumé, mais l'autre bout du câble (${lk.peer.d}) ne répond pas : il est éteint ou coupé.` };
  if (d.kind === 'rt') return { k: 'up', t: 'En service.' }; if (P0.lacp === 's') return { k: 'att', t: 'Mis de côté : ses réglages diffèrent de ceux de l\'agrégat.' };
  const lp = logical(L, dn, p), x = L.c.V[PK(dn, lp)], o = L.c.O[PK(dn, lp)]; if (Object.values(L.c.storm).some(s => s.ports.some(([a, b]) => a === dn && b === lp))) return { k: 'err', t: 'Pris dans une boucle : les trames tournent sans fin.' };
  if (o && o.mode === 'trunk') { const b = x.vl.filter(v => !X.vfwd(L, dn, lp, v)); return b.length === x.vl.length && b.length ? { k: 'att', t: 'En attente : le spanning tree garde ce lien en secours.' } : { k: 'up', t: `En service, en trunk${b.length ? `. En attente pour ${b.length > 1 ? 'les VLAN' : 'le VLAN'} ${X.fmtVlans(b)}` : ''}.` }; }
  if (!X.vlanOk(d, i.acc)) return { k: 'att', t: `Le VLAN ${i.acc} n'existe pas sur ce switch : le port ne transporte rien.` }; if (!X.vfwd(L, dn, lp, i.acc)) return { k: 'att', t: 'En attente : le spanning tree bloque ce port.' }; return { k: 'up', t: `En service, dans le VLAN ${i.acc}.` };
}
// phrases qui décrivent le réglage, pour un débutant
function decrire(L, dn, p) {
  const d = L.D[dn], i = d.ifs[p], o = [];
  if (d.kind === 'rt') { const subs = Object.keys(d.ifs).filter(n => n.startsWith(p + '.')); if (i.ip != null) o.push(`Il porte l'adresse <code>${n2ip(i.ip)}/${X.lenOf(i.mask)}</code>.`); for (const s of subs) { const z = d.ifs[s]; o.push(z.encap ? `La sous-interface <code>${s}</code> lit les trames étiquetées ${z.encap.v}${z.ip != null ? ` et répond à l'adresse <code>${n2ip(z.ip)}</code>` : ', mais n\'a pas encore d\'adresse'}.` : `La sous-interface <code>${s}</code> existe, sans VLAN : elle ne reçoit rien.`); } if (!o.length) o.push('Aucune adresse : ce port ne sert encore à rien.'); return o; }
  if (i.mode === 'access') o.push(`<b>Port d'accès</b> : un seul VLAN, le ${i.acc}. Les trames y passent sans étiquette.`); else if (i.mode === 'trunk') o.push(`<b>Trunk</b> : plusieurs VLAN sur ce câble. Autorisés : ${i.allowed ? X.fmtVlans(i.allowed) : 'tous'}. Chaque trame porte une étiquette, sauf celles du VLAN natif (${i.native}).`); else o.push(`<b>Mode automatique</b> (réglage d'usine) : le port négocie avec l'autre bout. Seul, il se comporte comme un port d'accès du VLAN ${i.acc}.`);
  if (i.cg) o.push(`Il fait partie de l'agrégat <b>Po${i.cg.id}</b>, en mode ${i.cg.mode}.`); if (i.stp.pf === 'edge') o.push('PortFast : il est actif dès qu\'on branche un poste.'); if (i.stp.bg === 'enable') o.push('BPDU Guard : il se coupe si un switch s\'y branche.'); return o;
}

// ================================================================ 1. schéma et câblage
const listePorts = d => X.portsDe(d);
function caseCable(L, d, p, main) { const lk = linkOf(L, d.name, p); return `<button type="button" class="bvl-pt ${lk ? 'occ' : ''} ${main && main.d === d.name && main.p === p ? 'main' : ''}" data-do="cPort" data-v="${d.name}|${p}" title="${esc(nomPort(d, p))}${lk ? ' : ' + esc(lk.peer.d) : ''}" aria-label="${esc(d.name)}, ${esc(nomPort(d, p))}, ${lk ? 'relié à ' + esc(lk.peer.d) : 'libre'}">${d.kind === 'host' ? 'prise' : d.kind === 'dumb' ? p.slice(1) : court(p)}</button>`; }
P.banc = { nom: 'Schéma et câbles', ic: 'net', html(app) {
  const L = app.L, s = app.st.sel && L.D[app.st.sel] ? app.st.sel : actifs(L)[0].name, d = L.D[s], main = app.st.main; app.st.sel = s; const cab = L.links.filter(l => l.a.d === s || l.b.d === s);
  const fibre = d.kind === 'sw' ? listePorts(d).filter(p => X.isFiber(d, p)) : [], cu = listePorts(d).filter(p => !fibre.includes(p));
  return head('Le réseau sur le banc', main ? `Câble en main, un bout dans <b>${main.d}</b> (${nomPort(L.D[main.d], main.p)}). Choisis l'autre appareil, puis son port.` : 'Clique un appareil. Ses ports s\'affichent dessous : un port libre prend un câble, un port occupé le rend.', main ? btn('Reposer le câble', 'cAnnule', { ic: 'ko' }) : '') +
    `<div class="bvl-sch"><svg viewBox="${X.VB(L.pos)}" class="tsvg" role="group" aria-label="Schéma du réseau">${X.schema(L, { pos: L.pos, sel: s, attr: n => `data-do="cSel" data-v="${n}" tabindex="0" role="button" aria-label="${n}"` })}</svg><div class="tleg">${G.Uptime && X.engine ? X.engine.legend : ''}</div></div>
    <div class="bvl-2"><section class="bvl-card"><h3>${s}</h3><p class="bvl-mut">${d.kind === 'host' ? `${TYPES[d.type] || 'poste'}${d.pour ? ', ' + esc(d.pour) : ''}` : esc(d.model)}</p><div class="bvl-pts">${cu.map(p => caseCable(L, d, p, main)).join('')}</div>${fibre.length ? `<small>Emplacements pour la fibre (SFP), réservés aux liens entre switchs</small><div class="bvl-pts sfp">${fibre.map(p => caseCable(L, d, p, main)).join('')}</div>` : ''}</section>
    <section class="bvl-card"><h3>Câbles de ${s}</h3>${cab.length ? `<ul class="bvl-cab">${cab.map(l => { const [me, pr] = l.a.d === s ? [l.a, l.b] : [l.b, l.a]; return `<li><span><code>${esc(nomPort(d, me.p))}</code> vers <b>${pr.d}</b> <code>${esc(nomPort(L.D[pr.d], pr.p))}</code></span>${btn('Débrancher', 'cOte', { v: me.d + '|' + me.p })}</li>`; }).join('')}</ul>` : '<p class="bvl-mut">Aucun câble.</p>'}</section></div>`;
} };
Object.assign(ACT, {
  cSel(app, g) { app.st.sel = g.dataset.v; app.redraw(); }, cAnnule(app) { app.st.main = null; app.redraw(); },
  cOte(app, b) { const [d, p] = b.dataset.v.split('|'); app.say('info', `Câble retiré de ${d}. ${X.debrancher(app.L, d, p) || ''}`); app.redraw(); },
  cPort(app, b) {
    const L = app.L, [d, p] = b.dataset.v.split('|'), m = app.st.main, lk = linkOf(L, d, p); if (lk) { app.say('info', `Ce port est relié à <b>${lk.peer.d}</b>. Pour libérer le port, clique « Débrancher ».`); app.redraw(); return; }
    if (!m) { app.st.main = { d, p }; app.redraw(); return; } if (m.d === d && m.p === p) { app.st.main = null; app.redraw(); return; } const e = X.brancher(L, m.d, m.p, d, p); if (e) app.say('ko', e); else { app.st.main = null; app.say('ok', `<b>${m.d}</b> et <b>${d}</b> sont reliés.`); } app.redraw();
  },
});

// ================================================================ 2. façades, fiche d'un port, courant
function facade(app, d) {
  const L = app.L, vue = app.st.vue || 'vlan', ps = listePorts(d), cu = ps.filter(p => !X.isFiber(d, p) || d.kind === 'rt'), sfp = d.kind === 'sw' ? ps.filter(p => X.isFiber(d, p)) : [], sel = app.st.port;
  const un = p => { const e = etatPort(L, d.name, p), lp = d.kind === 'sw' ? logical(L, d.name, p) : p, o = d.kind === 'sw' && L.c.O[PK(d.name, lp)], i = d.ifs[p], tr = o && o.up ? o.mode === 'trunk' : i.mode === 'trunk', c = d.kind === 'rt' ? 'n' : tr ? 'trunk' : X.vlanOk(d, i.acc) ? X.coul(i.acc) : 'n'; return `<button type="button" class="bvl-rj ${e.k} ${vue === 'vlan' && e.k !== 'shut' ? c : ''} ${sel === d.name + '|' + p ? 'sel' : ''}" data-do="fPort" data-v="${d.name}|${p}" aria-label="${d.name} port ${p} : ${esc(e.t)}"><i></i><span>${d.kind === 'rt' ? p.slice(2) : num(p)}</span></button>`; };
  const haut = cu.filter((p, i) => i % 2 === 0), bas = cu.filter((p, i) => i % 2);
  return `<section class="bvl-rack k-${d.kind}"><header><b>${esc(d.host)}</b><small>${d.host !== d.name ? `étiquette ${d.name} · ` : ''}${esc(d.model)}</small>${tag(X.isSaved(L, d.name) ? 'configuration enregistrée' : 'non enregistrée', X.isSaved(L, d.name) ? 'ok' : 'warn')}${btn('Couper le courant', 'fCourant', { v: d.name, ic: 'power' })}</header><div class="bvl-face">${d.kind === 'sw' ? `<div class="bvl-rjs"><div>${haut.map(un).join('')}</div><div>${bas.map(un).join('')}</div></div><div class="bvl-rjs sfp"><div>${sfp.map(un).join('')}</div></div>` : `<div class="bvl-rjs k-rt"><div>${cu.map(un).join('')}</div></div>`}</div></section>`;
}
function fichePort(app) {
  const L = app.L, [dn, p] = app.st.port.split('|'), d = L.D[dn], e = etatPort(L, dn, p), lk = linkOf(L, dn, p), sw = d.kind === 'sw', lp = sw ? logical(L, dn, p) : p, macs = sw ? (L.c.mac[dn] || []).filter(m => m.port === lp) : [], o = sw && L.c.O[PK(dn, lp)];
  const roles = sw && o && o.up ? Object.keys(L.c.stp[dn]).map(k => [+k.slice(1), L.c.stp[dn][k].ports[lp]]).filter(x => x[1]) : [], RN = { Root: 'vers la racine', Desg: 'ouvert', Altn: 'en attente', Back: 'en attente' };
  return `<section class="bvl-card bvl-fp"><header><h3>${dn}, port ${p}</h3>${tag({ up: 'en service', att: 'en attente', err: 'coupé', shut: 'éteint', vide: 'libre' }[e.k], { up: 'ok', att: 'warn', err: 'ko', shut: '', vide: '' }[e.k])}</header><p>${e.t}</p>${kv([['Au bout du câble', lk ? `<b>${lk.peer.d}</b> <code>${esc(nomPort(L.D[lk.peer.d], lk.peer.p))}</code>` : 'rien'], d.ifs[p].desc ? ['Description', esc(d.ifs[p].desc)] : ['Description', '<span class="bvl-mut">aucune : on ne sait pas à quoi sert ce port</span>'], ['Réglage', decrire(L, dn, p).join(' ')], sw ? ['Machines vues par ce port', macs.length ? macs.slice(0, 6).map(m => `<code>${m.mac}</code> <small>VLAN ${m.v}</small>`).join('<br>') : 'aucune'] : null, roles.length ? ['Spanning tree', roles.map(([v, x]) => `VLAN ${v} : ${x.inc ? 'incohérent, bloqué' : RN[x.role]}`).join(', ')] : null])}
    <details class="bvl-det" ${app.st.cfg ? 'open' : ''}><summary>Sa configuration, telle que l'équipement l'écrit</summary><pre class="bvl-pre">${esc(X.runPort(d, p).join('\n'))}</pre><small>Au terminal : <code>show running-config interface ${p.toLowerCase()}</code></small></details></section>`;
}
P.facade = { nom: 'Façades', ic: 'sw', html(app) {
  const L = app.L, vue = app.st.vue || 'vlan', vs = [...new Set(switchs(L).flatMap(d => Object.keys(d.vlans).filter(v => !d.vlans[v].unsup).map(Number)))].sort((a, b) => a - b);
  return head('Façades', 'Ce que tu verrais debout devant l\'armoire. Clique un port pour lire sa fiche.', seg('Couleur des ports', 'fVue', vue, [['vlan', 'Par VLAN'], ['etat', 'Par état']])) + `<div class="bvl-racks">${actifs(L).map(d => facade(app, d)).join('')}</div><div class="bvl-leg">${vue === 'vlan' ? vs.map(v => vtag(v, nomVlan(L, v))).join('') + '<span class="bvl-tag trunk">trunk</span>' : '<span class="up">en service</span><span class="att">en attente</span><span class="err">coupé</span><span class="vide">libre</span><span class="shut">éteint</span>'}</div>` + (app.st.port ? fichePort(app) : note('info', 'Le petit voyant au-dessus d\'un port est vert quand un appareil allumé est au bout du câble.'));
}, modal(app) { const dn = app.st.modal, ok = X.isSaved(app.L, dn); return dlg(`Couper le courant de ${dn} ?`, `<p>L'équipement s'arrête, puis redémarre avec sa configuration enregistrée.</p>${ok ? note('ok', 'La configuration en cours est enregistrée : tu retrouveras tout.') : note('ko', 'La configuration en cours n\'est pas enregistrée. Ce qui a changé depuis le dernier <code>write memory</code> sera perdu.')}`, btn('Annuler', 'fermer') + btn('Couper puis rallumer', 'fCoupe', { v: dn, cls: 'bad' })); } };
Object.assign(ACT, {
  fVue(app, b) { app.st.vue = b.dataset.v; app.redraw(); }, fPort(app, b) { app.st.port = b.dataset.v; const [d, p] = b.dataset.v.split('|'); X.ev(app.L, 'fiche', { d, p }); app.redraw(); app.focus(`[data-do=fPort][data-v="${b.dataset.v}"]`); const f = app.el.querySelector('.bvl-fp'); if (f) f.scrollIntoView({ block: 'nearest' }); },
  fCourant(app, b) { app.st.modal = b.dataset.v; app.redraw(); }, fCoupe(app, b) { const dn = b.dataset.v, ok = X.isSaved(app.L, dn), vide = !app.L.D[dn].startup; X.reboot(app.L, dn, 'courant'); app.st.modal = null; app.say(ok ? 'ok' : 'ko', ok ? `${dn} a redémarré à l'identique.` : vide ? `${dn} a redémarré <b>avec ses réglages d'usine</b> : rien n'avait été enregistré.` : `${dn} a redémarré avec sa dernière configuration enregistrée. Les changements récents sont perdus.`); app.redraw(); },
});

// ================================================================ 3. suivre une trame
// Étapes affichables, avec l'enveloppe Ethernet telle qu'elle est sur le câble à ce moment
function film(L, h, vers) {
  const ip = X.cible(L, vers), me = X.epInfo(L, 'H:' + h); if (ip == null) return { ok: false, vues: [], why: `${vers} n'a pas d'adresse` }; const r = X.pingPoste(L, h, ip), vues = []; let ttl = 128, src = me.mac, dst = null, seg0 = 0; const S = r.steps;
  const macDe = (v, at) => { for (let k = at + 1; k < S.length; k++) { const s = S[k]; if (s.k === 'rt' || s.k === 'arr') { const p = s.k === 'arr' && L.D[s.d].kind === 'host' ? 'H:' + s.d : null; if (p) return L.D[s.d].mac; const x = X.l3ifs(L, s.d).find(z => z.v === s.v); return x ? X.ifMac(L.D[s.d], x.ifn) : null; } } return null; };
  S.forEach((s, k) => {
    if (s.k === 'dep') { dst = macDe(null, k); vues.push({ d: s.d, t: s.direct ? `<b>${h}</b> compare les adresses avec son masque : ${n2ip(ip)} est dans son réseau. Il envoie la trame directement.` : `<b>${h}</b> compare les adresses avec son masque : ${n2ip(ip)} est dans un autre réseau. Il confie la trame à sa passerelle${s.gw != null ? `, ${n2ip(s.gw)}` : ''}.`, tag: null, src, dst, ttl }); seg0 = k; return; }
    if (s.k === 'rt') { ttl--; const x = s.vers != null ? X.l3ifs(L, s.d).find(z => z.v === s.vers) : null; if (x) src = X.ifMac(L.D[s.d], x.ifn); dst = macDe(null, k); vues.push({ d: s.d, t: s.vers == null ? `<b>${s.d}</b> ouvre l'enveloppe, cherche ${n2ip(ip)} dans sa table de routage, et ne trouve rien.` : `<b>${s.d}</b> ouvre l'enveloppe du VLAN ${s.v}, lit l'adresse IP, et en ferme une neuve pour le VLAN ${s.vers}. Les adresses MAC changent, les adresses IP non.`, tag: null, src, dst, ttl, rt: 1 }); return; }
    if (s.k === 'arr') { vues.push({ d: s.d, t: `<b>${s.d}</b> reçoit la trame et reconnaît son adresse. ${r.ok ? 'Il répond : la réponse fait le chemin inverse.' : ''}`, tag: null, src, dst, ttl, fin: 1 }); return; }
    const lkIn = s.in, entre = lkIn ? `par <code>${lkIn}</code>${s.inTag != null ? `, avec l'étiquette ${s.inTag}` : ''}` : 'par son interface de VLAN', acc = lkIn && s.inTag == null && L.c.O[PK(s.d, lkIn)] && L.c.O[PK(s.d, lkIn)].mode === 'access';
    vues.push({ d: s.d, in: s.in, out: s.out, v: s.v, t: `<b>${s.d}</b> reçoit la trame ${entre}.${acc ? ` Le port est rangé dans le VLAN ${s.v} : la trame aussi.` : ''} ${s.out ? `Elle ressort par <code>${s.out}</code>${s.outTag != null ? `, <b>étiquetée ${s.outTag}</b> : l'autre bout saura de quel VLAN elle vient` : ', sans étiquette'}.` : 'Elle est arrivée au bon équipement.'}`, tag: s.outTag, src, dst, ttl });
  });
  return { ok: r.ok, vues, why: r.why, v: r.v, ip, me, retour: r.r === 'retour' };
}
P.trame = { nom: 'Suivre une trame', ic: 'env', html(app) {
  const L = app.L, H = hotes(L).map(d => d.name), t = L.ui.tr = L.ui.tr && L.D[L.ui.tr.de] ? L.ui.tr : { de: H[0], vers: H[1] || H[0], k: -1 }, cibles = [...H, ...actifs(L).flatMap(d => X.l3ifs(L, d.name).map(x => [n2ip(x.ip), `${n2ip(x.ip)} (${d.name})`]))]; const F = t.k >= 0 ? film(L, t.de, t.vers) : null, k = F ? Math.min(t.k, F.vues.length) : -1, fini = F && k >= F.vues.length - (F.ok ? 1 : 0), V = F && F.vues[Math.min(k, F.vues.length - 1)];
  let marque = new Set(); if (V) { marque.add(V.d); if (V.out && !(F && !F.ok && k >= F.vues.length)) { const d = L.D[V.d]; for (const p of V.out.startsWith('Po') ? X.physOf(L, V.d, V.out) : [V.out]) { const l = linkOf(L, d.name, p); if (l) marque.add([PK(l.me.d, l.me.p), PK(l.peer.d, l.peer.p)].sort().join('~')); } } if (V.d === t.de && !V.in) { const l = linkOf(L, V.d, 'eth0'); if (l) marque.add([PK(l.me.d, l.me.p), PK(l.peer.d, l.peer.p)].sort().join('~')); } }
  const mac = m => m ? X.macWin(m) : 'inconnue : personne n\'a répondu à ARP';
  return head('Suivre une trame', 'Choisis un départ et une arrivée. La trame avance d\'un appareil à chaque clic.') + `<form class="bvl-row" data-do="tLance">${select('t-de', 'De', t.de, H, { on: 'tDe' })}${select('t-vers', 'Vers', t.vers, cibles, { on: 'tVers' })}${btn(F ? 'Recommencer' : 'Envoyer', null, { submit: 1, cls: 'pri', ic: 'play' })}</form>` +
    (F ? `<div class="bvl-film"><div class="bvl-pas">${btn('Avant', 'tPas', { v: -1, ic: 'back', dis: k <= 0 })}<span>Étape ${Math.min(k + 1, F.vues.length + (F.ok ? 0 : 1))} sur ${F.vues.length + (F.ok ? 0 : 1)}</span>${btn('Étape suivante', 'tPas', { v: 1, ic: 'next', cls: 'pri', dis: fini })}</div>${k >= F.vues.length ? note('ko', `<b>La trame s'arrête ici.</b> ${F.why[0].toUpperCase() + F.why.slice(1)}.`) : `<p class="bvl-dit">${V.t}</p>`}${V && k < F.vues.length ? `<div class="bvl-env" aria-label="Contenu de la trame"><div class="mac"><small>Enveloppe Ethernet</small><span>vers ${mac(V.dst)}</span><span>de ${mac(V.src)}</span></div><div class="etq ${V.tag != null ? X.coul(V.tag) : 'non'}"><small>Étiquette 802.1Q</small><b>${V.tag != null ? 'VLAN ' + V.tag : 'aucune'}</b></div><div class="ip"><small>Paquet IP</small><span>de ${F.me.ip != null ? n2ip(F.me.ip) : '?'} vers ${n2ip(F.ip)}</span><span>TTL ${V.ttl}</span></div></div>` : ''}${fini && F.ok ? note('ok', `<b>${t.vers} a répondu.</b> Aller et retour réussis.`) : ''}</div>` : note('info', 'Une trame est l\'enveloppe qui circule sur un câble. Ici, tu vois aussi ce que les appareils y ajoutent.')) + `<div class="bvl-sch bas"><svg viewBox="${X.VB(L.pos)}" class="tsvg" role="img" aria-label="Schéma du réseau, chemin de la trame en surbrillance">${X.schema(L, { pos: L.pos, marque, attr: () => '' })}</svg></div>`;
} };
Object.assign(ACT, {
  tDe(app, el) { app.L.ui.tr.de = el.value; app.L.ui.tr.k = -1; app.redraw(); }, tVers(app, el) { app.L.ui.tr.vers = el.value; app.L.ui.tr.k = -1; app.redraw(); }, tLance(app) { app.L.ui.tr.k = 0; tFin(app); app.redraw(); },
  tPas(app, b) { const t = app.L.ui.tr; t.k = Math.max(0, t.k + +b.dataset.v); tFin(app); app.redraw(); app.focus(`[data-do=tPas][data-v="${b.dataset.v}"]`); },
});
function tFin(app) { const t = app.L.ui.tr, F = film(app.L, t.de, t.vers); if (t.k >= F.vues.length - (F.ok ? 1 : 0)) { t.k = F.vues.length - (F.ok ? 1 : 0); X.ev(app.L, 'trame', { de: t.de, vers: t.vers, ok: F.ok, tags: F.vues.map(v => v.tag).filter(x => x != null) }); } }

// ================================================================ 4. l'arbre du spanning tree
P.arbre = { nom: 'Boucles et secours', ic: 'tree', html(app) {
  const L = app.L, vs = [...new Set(switchs(L).flatMap(d => Object.keys(d.vlans).filter(v => X.vlanOk(d, +v)).map(Number)))].sort((a, b) => a - b), v = vs.includes(+app.st.v) ? +app.st.v : vs.includes(L.stpv) ? L.stpv : vs.find(x => x !== 1) || vs[0], S = switchs(L), st = L.c.storm[v];
  X.ev(L, 'arbre', { v }); const lignes = S.map(d => { const t = L.c.stp[d.name]['v' + v]; if (!t) return [`<b>${d.name}</b>`, d.stp.off.includes(v) ? tag('spanning tree arrêté', 'ko') : tag('VLAN absent'), '', '', '']; const r = t.root === t.bid, att = Object.entries(t.ports).filter(([, x]) => x.sts !== 'FWD').map(([p, x]) => p + (x.inc ? ' (incohérent)' : '')); return [`<b>${d.name}</b>`, r ? tag('racine', 'ok') : `par <code>${t.rp}</code>, coût ${t.cost}`, `${X.bidPrio(t.bid) - v}<small>+ ${v}, le numéro du VLAN</small>`, `<code>${d.mac}</code>`, att.length ? tag(att.join(', '), 'warn') : 'aucun']; });
  return head('Boucles et secours', 'Le spanning tree garde un seul chemin ouvert et met les autres en attente. Une carte par VLAN.', select('b-v', 'VLAN', v, vs.map(x => [x, `${x} ${nomVlan(L, x)}`]), { on: 'bV' })) + (st ? note('ko', `<b>Boucle dans le VLAN ${v}.</b> Les diffusions tournent sans fin entre ${[...new Set(st.ports.map(p => p[0]))].join(', ')}. Plus rien ne passe.`) : '') +
    `<div class="bvl-sch"><svg viewBox="${X.VB(L.pos)}" class="tsvg" role="img" aria-label="Arbre du VLAN ${v}">${X.schema(L, { pos: L.pos, stp: v, attr: () => '' })}</svg></div>` + table(['Switch', 'Chemin vers la racine', 'Priorité', 'Adresse MAC', 'Ports en attente'], lignes) + note('info', 'La racine est le switch au plus petit identifiant : la priorité d\'abord, puis l\'adresse MAC pour départager. Une priorité plus basse gagne.');
} };
ACT.bV = (app, el) => { app.st.v = el.value; app.redraw(); };

// ================================================================ 5. tables MAC
P.mac = { nom: 'Tables MAC', ic: 'book', html(app) {
  const L = app.L, S = switchs(L), dn = app.st.md && L.D[app.st.md] ? app.st.md : S[0].name, rows = L.c.mac[dn] || [], qui = {}; for (const d of Object.values(L.D)) { if (d.kind === 'host') qui[d.mac] = d.name; else if (d.ifs) for (const n of Object.keys(d.ifs)) qui[X.ifMac(d, n)] = d.name; } X.ev(L, 'vuemac', { d: dn });
  return head('Tables MAC', 'Ce que chaque switch a appris en regardant l\'adresse de départ des trames.', S.length > 1 ? seg('Switch', 'mD', dn, S.map(d => [d.name, d.name])) : '') + table(['VLAN', 'Adresse MAC', 'C\'est…', 'Joignable par'], rows.map(r => [vtag(r.v), `<code>${r.mac}</code>`, qui[r.mac] ? `<b>${qui[r.mac]}</b>` : '?', `<code>${r.port}</code>${L.c.O[PK(dn, r.port)] && L.c.O[PK(dn, r.port)].mode === 'trunk' ? '<small>derrière l\'autre bout du trunk</small>' : ''}`]), { vide: 'Table vide : aucune trame n\'est encore passée.' }) + note('info', 'La colonne « C\'est… » n\'existe pas sur le vrai switch : il ne connaît que l\'adresse MAC. C\'est à toi de la rapprocher de ton inventaire.');
} };
ACT.mD = (app, b) => { app.st.md = b.dataset.v; app.redraw(); };
Object.assign(X.ui, { etatPort, decrire, film, nomPort });
})(typeof window !== 'undefined' ? window : globalThis);
