/* Uptime · Dépanner (BTS SIO SISR) — console d'assistance, partie 3 : supervision, dépendances, journal de diagnostic, recette,
   comptes rendus et statistiques. Les sondes et les essais interrogent l'infrastructure simulée au moment où l'on regarde. */
(function (G) {
'use strict';
const X = G.BDP, M = X.G0, UI = X.con, { ACT, stat, mut, nl } = UI;
const { esc, ic, btn, lk, banner, opts, fld, badge, head, page, box, rows, inp, sel, area, val } = UI.c;
UI.nav('suivi', ['Supervision', 'sup', 'radar']); UI.nav('suivi', ['Dépendances', 'dep', 'link']); UI.nav('suivi', ['Statistiques', 'stats', 'chart']);
UI.nav('tools', ['Journal de diagnostic', 'jd', 'list']); UI.nav('tools', ['Recette', 'rec', 'ok']); UI.nav('tools', ['Comptes rendus', 'cr', 'send']);
const num = (v, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });

// ===================================================================== supervision
const ETAT = { ok: ['OK', 'ok'], warn: ['Avertissement', 'warn'], ko: ['Critique', 'ko'] };
// occupation du disque de srv-bdd01, nuit après nuit, d'après les sauvegardes présentes
function courbe(L) {
  const H = L.H['srv-bdd01'], m = H.mounts[0], s = X.disk.dfRow(H, m), tot = s.used + s.avail, d = X.S.SAUV, F = X._.kids(H, d).map(f => H.fs[d + '/' + f]).filter(f => f.t === 'f').sort((a, b) => a.mt - b.mt), seuil = L.seuil; let u = s.used - F.reduce((n, f) => n + X.fs.fsz(f), 0);
  const P = [[F.length ? F[0].mt - 864e5 : L.now - 864e5, u]]; for (const f of F) P.push([f.mt, u += X.fs.fsz(f)]); P.push([L.now, s.used]); const x0 = P[0][0], x1 = Math.max(P[P.length - 1][0], x0 + 1), sx = t => 46 + 540 * (t - x0) / (x1 - x0), sy = v => 150 - 128 * Math.min(1, v / tot);
  let p = `M${sx(P[0][0]).toFixed(1)} ${sy(P[0][1]).toFixed(1)}`; for (let i = 1; i < P.length; i++) p += `H${sx(P[i][0]).toFixed(1)}V${sy(P[i][1]).toFixed(1)}`; const j = t => { const q = M.fr(t); return q.slice(0, 5); };
  return `<svg class="bdpc-courbe" viewBox="0 0 620 178" role="img" aria-label="Occupation du disque de srv-bdd01, ${s.pct} % aujourd'hui">${[0, 50, 100].map(v => `<path d="M46 ${150 - 1.28 * v}H586" class="g"/><text x="40" y="${154 - 1.28 * v}" text-anchor="end">${v} %</text>`).join('')}${seuil ? `<path d="M46 ${150 - 1.28 * seuil}H586" class="s"/><text x="590" y="${154 - 1.28 * seuil}" class="s">${seuil} %</text>` : ''}<path d="${p}V150H46Z" class="a"/><path d="${p}" class="l"/><circle cx="${sx(L.now)}" cy="${sy(s.used)}" r="4" class="p"/><text x="46" y="170">${j(x0)}</text><text x="586" y="170" text-anchor="end">${j(L.now)}</text></svg>`;
}
UI.page('sup', { url: () => 'supervision.php', see: () => 'sup', v: V => {
  const L = V.L, S = X.sondes(L), k = s => S.filter(x => x.st === s).length, v = V.ui.q.seuil == null ? (L.seuil || '') : V.ui.q.seuil;
  return page(head('Supervision', 'radar', btn('Actualiser', 'supmaj', { i: 'undo' }), `Mesuré à ${M.hm(L.now)}, depuis le serveur de supervision`), `<div class="bdpc-tiles">${[['ok', 'OK', 'ok'], ['warn', 'Avertissement', 'warn'], ['ko', 'Critique', 'err']].map(([s, t, i]) => `<div class="bdpc-tile s-${s} ${k(s) && s !== 'ok' ? 'warn' : ''}">${ic(i)}<b>${k(s)}</b><span>${t}</span></div>`).join('')}</div>`,
    rows(['État', 'Machine', 'Service', 'Criticité', 'Détail'], S.map(s => [`<span class="bdpc-etat ${ETAT[s.st][1]}">${ETAT[s.st][0]}</span>`, `<span class="mono">${esc(s.h)}</span>`, esc(s.n), esc(s.crit), esc(s.txt)])),
    box('Espace disque de srv-bdd01', 'chart', courbe(L) + `<p class="bdpc-usage">Chaque marche est une sauvegarde de nuit. ${L.seuil ? `Une alerte part au-dessus de ${L.seuil} %.` : 'Aucun seuil d\'alerte n\'est réglé : la sonde ne passe au rouge qu\'à 97 %, quand il est trop tard.'}</p><div class="bdpc-inline"><label for="bdpc-seuil">Prévenir à partir de</label><input id="bdpc-seuil" type="text" inputmode="numeric" data-q="seuil" value="${esc(v)}" placeholder="80" aria-label="Seuil d'alerte en pour cent" autocomplete="off"><span>%</span>${btn('Enregistrer le seuil', 'seuil', { i: 'bell', pri: 1 })}</div>`));
} });
ACT.supmaj = V => { V.L.now += 30e3; V.paint(); V.ctx.changed && V.ctx.changed(); V.toast('Sondes relancées.'); };
ACT.seuil = V => { const r = V.act('seuil', { v: String(V.ui.q.seuil || '').replace(/\D/g, '') }, 'Seuil enregistré.'); if (r !== undefined) { V.ui.q.seuil = null; V.paint(); } };

// ===================================================================== dépendances
UI.page('dep', { url: () => 'impact.php', see: () => 'dep', v: V => {
  const e = V.ui.q.dep || '', T = e ? M.tombe(e) : [], n = T.reduce((a, s) => Math.max(a, s.n), 0);
  return page(head('Dépendances', 'link', '', 'Choisis un élément : l\'outil montre ce qui tombe avec lui.'), `<div class="bdpc-dep"><section><h3>Éléments</h3><div class="bdpc-depl">${Object.entries(M.ELEM).map(([k, t]) => `<button type="button" data-a="dep" data-x="${k}" class="${e === k ? 'on' : ''}" aria-pressed="${e === k}"><b>${esc(t)}</b><small>${esc(k)}</small></button>`).join('')}</div></section><section><h3>Services rendus</h3><div class="bdpc-deps">${M.SERV.map(s => { const c = T.includes(s); return `<article class="${e ? (c ? 'ko' : 'ok') : ''}">${ic(e ? (c ? 'err' : 'ok') : 'radar')}<div><b>${esc(s.t)}</b><p>${esc(s.qui)}</p><small>${s.d.length ? 'Utilise : ' + s.d.map(d => esc(M.ELEM[d])).join(', ') : 'N\'utilise rien de chez nous'}</small></div></article>`; }).join('')}</div>${e ? `<p class="bdpc-ban ${T.length ? 'warn' : 'ok'}">${ic(T.length ? 'warn' : 'ok')}<span>${T.length ? `Sans « ${esc(M.ELEM[e])} », ${T.length} service${T.length > 1 ? 's' : ''} s'arrête${T.length > 1 ? 'nt' : ''}. Au plus touché : ${n} personnes.` : 'Aucun service ne s\'arrête.'}</span></p>` : ''}</section></div>`);
} });
ACT.dep = (V, x) => { V.ui.q.dep = x; V.see('dep:' + x); V.paint(); };

// ===================================================================== journal de diagnostic : une ligne par hypothèse
const VD = { ecartee: ['Écartée', 'mut'], gardee: ['Encore possible', 'warn'], prouvee: ['Prouvée', 'ok'] };
UI.page('jd', { url: () => 'diagnostic.php', v: V => {
  const L = V.L, J = L.T.jd || [], k = 'jd';
  return page(head('Journal de diagnostic', 'list', '', 'Une hypothèse, un test, un résultat. Même les fausses pistes : elles évitent à un collègue de les refaire.'),
    rows(['Heure', 'Hypothèse', 'Test', 'Attendu si elle est vraie', 'Observé', 'Conclusion', ''], J.map((j, i) => [M.hm(j.t), esc(j.hyp), esc(j.test), esc(j.att) || mut('—'), esc(j.res), badge(...VD[j.v]), btn('', 'jddel', { x: i, i: 'trash', aria: 'Supprimer la ligne', cls: 'ghost' })]), 'Aucune hypothèse notée'),
    `<div class="bdpc-form solo" data-rec="${k}"><div class="bdpc-grid">${fld('Hypothèse', inp(V, k, null, 'hyp', { label: 'Hypothèse', ph: 'Le poste n\'a pas reçu d\'adresse' }), { req: 1, full: 1 })}${fld('Test', inp(V, k, null, 'test', { label: 'Test', ph: 'ipconfig sur GUICHET-02' }), { req: 1 })}${fld('Attendu si elle est vraie', inp(V, k, null, 'att', { label: 'Attendu', ph: 'une adresse en 169.254' }))}${fld('Observé', inp(V, k, null, 'res', { label: 'Observé', ph: 'ce que l\'écran a montré' }), { req: 1 })}${fld('Conclusion', sel(V, k, null, 'v', Object.entries(VD).map(([a, b]) => [a, b[0]]), { label: 'Conclusion' }), { req: 1 })}</div><div class="bdpc-savebar">${btn('Noter', 'jdadd', { i: 'plus', pri: 1 })}</div></div>`);
} });
ACT.jdadd = V => UI.save(V, 'jd', 'jd.add', d => d, 'Hypothèse notée.'); ACT.jddel = (V, x) => V.act('jd.del', { i: +x }, 'Ligne supprimée.');

// ===================================================================== recette : choisir les essais, écrire l'attendu, exécuter
UI.page('rec', { url: () => 'recette.php', v: V => {
  const L = V.L, R = L.T.rec, faits = R.filter(r => r.res).length, bons = R.filter(r => r.res && r.res.ok).length, gr = [...new Set(M.ESSAIS.map(e => e.g))], k = V.ui.q.recg || gr[0], att = V.ui.q.recatt || {};
  return page(head('Recette après correction', 'ok', btn('Lancer toute la recette', 'recrun', { x: '', i: 'play', pri: 1, dis: !R.length }), 'Le résultat attendu s\'écrit avant l\'essai. Les essais tournent vraiment sur l\'infrastructure.'),
    R.length ? `<div class="bdpc-ban ${faits < R.length ? 'info' : bons === R.length ? 'ok' : 'warn'}">${ic(faits < R.length ? 'info' : bons === R.length ? 'ok' : 'warn')}<div>${faits < R.length ? `${R.length} essai${R.length > 1 ? 's' : ''} prévu${R.length > 1 ? 's' : ''}, ${faits} exécuté${faits > 1 ? 's' : ''}.` : bons === R.length ? R.length > 1 ? `Les ${R.length} essais sont conformes à l'attendu.` : 'L\'essai est conforme à l\'attendu.' : `${R.length - bons} essai${R.length - bons > 1 ? 's' : ''} non conforme${R.length - bons > 1 ? 's' : ''} : la correction est incomplète, ou l'attendu est faux.`}</div></div>` : '',
    rows(['Essai', 'Attendu', 'Observé', 'Verdict', ''], R.map(r => { const e = M.essai(r.k); return [esc(e.t), esc(M.ATT[r.att]), r.res ? `${esc(r.res.txt)} ${mut(M.hm(r.res.t))}` : mut('pas encore exécuté'), r.res ? badge(r.res.ok ? 'Conforme' : 'Non conforme', r.res.ok ? 'ok' : 'ko') : mut('—'), `<span class="bdpc-rowb">${btn('Lancer', 'recrun', { x: r.k, i: 'play' })}${btn('', 'recdel', { x: r.k, i: 'x', aria: 'Retirer cet essai', cls: 'ghost' })}</span>`]; }), 'La recette est vide. Ajoute des essais ci-dessous.'),
    box('Ajouter un essai', 'plus', `<div class="bdpc-kinds" role="group" aria-label="Famille d'essais">${gr.map(g => `<button type="button" data-a="recg" data-x="${esc(g)}" class="${g === k ? 'on' : ''}" aria-pressed="${g === k}">${esc(g)}</button>`).join('')}</div><div class="bdpc-essais">${M.ESSAIS.filter(e => e.g === k).map(e => { const on = R.some(r => r.k === e.k); return `<div class="${on ? 'on' : ''}"><b>${esc(e.t)}</b><select data-q="ra.${e.k}" aria-label="Résultat attendu">${opts(Object.entries(M.ATT), V.ui.q['ra.' + e.k] || '', 'Résultat attendu…')}</select>${btn(on ? 'Remplacer' : 'Ajouter', 'recadd', { x: e.k, i: 'plus' })}</div>`; }).join('')}</div>`));
} });
ACT.recg = (V, x) => { V.ui.q.recg = x; V.paint(); }; ACT.recadd = (V, x) => V.act('rec.add', { k: x, att: V.ui.q['ra.' + x] }, 'Essai ajouté.'); ACT.recdel = (V, x) => V.act('rec.del', { k: x });
ACT.recrun = (V, x) => V.act('rec.run', { k: x || null }, () => { const R = V.L.T.rec.filter(r => !x || r.k === x), n = R.filter(r => !r.res.ok).length; return n ? `${n} essai${n > 1 ? 's' : ''} non conforme${n > 1 ? 's' : ''}.` : 'Résultat conforme à l\'attendu.'; });

// ===================================================================== comptes rendus : un incident, plusieurs lecteurs
UI.crLint = (to, text) => M.relire(to, text).map(z => `<p class="${z.k === 'info' ? 'mut' : z.k}">${ic(z.k === 'ok' ? 'ok' : z.k === 'ko' ? 'warn' : 'info', 'xs')}<span>${esc(z.m)}</span></p>`).join('');
const AMORCE = {
  direction: ['Ce qui s\'est passé pour le métier', 'De quand à quand', 'Ce qui est prévu, et la décision attendue'],
  technique: ['Machine et symptôme', 'Cause : …', 'Correction : …', 'Vérification : …', 'Reste à faire'],
  usagers: ['Ce qui marche, ce qui ne marche pas', 'Que faire maintenant', 'Heure du prochain message'],
};
// le compte rendu tel qu'il est reçu : en-tête, texte, et pour l'équipe technique les mesures relevées par les sondes à l'envoi
const apercu = (L, to, r) => `<article class="bdpc-paper bdpc-crp"><p class="bdpc-meta">De : toi, systèmes et réseaux · À : ${esc(M.DEST[to].t)} · Envoyé le ${M.fr(r.sent)}</p><h3>${to === 'usagers' ? 'Information' : 'Compte rendu d\'incident'}</h3><p>${nl(r.text)}</p>${to === 'technique' ? `<section class="bdpc-sec"><h4>État des services en ce moment</h4><ul>${X.sondes(L).map(s => `<li>${esc(s.h)}, ${esc(s.n.toLowerCase())} : ${esc(s.txt)}</li>`).join('')}</ul></section>` : ''}</article>`;
UI.page('cr', { crumb: (L, p) => p[1] && M.DEST[p[1]] ? M.DEST[p[1]].t : '', url: () => 'rapport.php', see: (L, p) => 'cr:' + (p[1] || ''), v: (V, p) => {
  const L = V.L, to = M.DEST[p[1]] ? p[1] : 'direction', D = M.DEST[to], k = 'cr:' + to, r = L.T.cr.find(x => x.to === to), d = V.ui.dr[k] || {}, text = d.text !== undefined ? d.text : r ? r.text : '';
  return page(head('Comptes rendus', 'send', '', L.T.crFor ? esc(L.T.crFor) : 'Un incident, plusieurs lecteurs, plusieurs textes.'), `<div class="bdpc-kinds" role="group" aria-label="Destinataire">${Object.entries(M.DEST).map(([a, b]) => { const s = L.T.cr.find(x => x.to === a && x.sent); return `<button type="button" data-go="cr/${a}" class="${a === to ? 'on' : ''}" aria-pressed="${a === to}">${ic(s ? 'ok' : 'user', 'sm')}<span>${esc(b.t)}</span></button>`; }).join('')}</div>`,
    `<div class="bdpc-tk"><div class="bdpc-thread"><div class="bdpc-reply" data-rec="${k}"><p class="bdpc-usage">${esc(D.d)}</p>${area(V, k, r || { text: '' }, 'text', { label: 'Texte du compte rendu', rows: 9, ph: 'Écris avec tes mots. La relecture se met à jour pendant la frappe.' })}<div class="bdpc-btnrow">${r && r.sent ? `<span class="bdpc-mut">Envoyé à ${M.hm(r.sent)}</span>` : ''}${btn(r && r.sent ? 'Envoyer une version corrigée' : 'Envoyer', 'crenv', { x: to, i: 'send', pri: 1 })}</div></div></div>
    <aside class="bdpc-notes">${box('Relecture', 'ok', `<div class="bdpc-lint" data-lint="${k}" aria-live="polite">${UI.crLint(to, text)}</div>`)}${box('Ce que ce lecteur cherche', 'user', `<ul class="bdpc-ul">${AMORCE[to].map(a => `<li>${ic('chevr', 'xs')}<span>${esc(a)}</span></li>`).join('')}</ul>`)}</aside></div>`, r && r.sent ? apercu(L, to, r) : '');
} });
ACT.crenv = (V, x) => { const r = L0(V, x); return UI.save(V, 'cr:' + x, 'cr.env', d => ({ to: x, text: d.text !== undefined ? d.text : r ? r.text : '' }), 'Compte rendu envoyé.'); }; const L0 = (V, x) => V.L.T.cr.find(r => r.to === x);

// ===================================================================== statistiques : compter les incidents, mesurer les arrêts
UI.page('stats', { url: () => 'stat.php', see: () => 'stats', v: V => {
  const L = V.L, h = L.T.hist, m = M.mesures(h); if (!h.length) return page(head('Statistiques', 'chart'), banner('info', 'Pas encore d\'historique dans cette mission.')); let c = 0; const mx = m.by[0][1].min, heures = 27 * 6 * 10, ob = 99.5;
  const par = m.by.map(([t, x]) => { c += x.min; return `<div><span>${esc(t)}</span><span class="bdpc-pbar"><i style="width:${Math.max(3, 100 * x.min / mx).toFixed(0)}%"></i></span><b>${M.duree(x.min)}</b><small>${x.n} fois, ${num(100 * c / m.tot)} % cumulés</small></div>`; }).join(''), dv = M.dispo(m.tot, heures);
  return page(head('Statistiques', 'chart', '', 'Incidents de la billetterie, du 1er octobre 2027 à aujourd\'hui, pendant les heures d\'ouverture'),
    `<div class="bdpc-tiles bdpc-kpi bdpc-k4"><div class="bdpc-tile">${ic('headset')}<b>${m.n}</b><span>incidents</span></div><div class="bdpc-tile">${ic('clock')}<b>${M.duree(m.tot)}</b><span>d'arrêt en tout</span></div><div class="bdpc-tile">${ic('hist')}<b>${M.duree(m.mttr)}</b><span>pour rétablir, en moyenne (MTTR)</span></div><div class="bdpc-tile ${dv < ob ? 'warn' : ''}">${ic('radar')}<b>${num(dv, 2)}&nbsp;%</b><span>de disponibilité, objectif ${num(ob, 1)} %</span></div></div>`,
    box('Temps d\'arrêt par cause, de la plus coûteuse à la moins coûteuse', 'chart', `<div class="bdpc-pareto">${par}</div>`), box('Le détail', 'list', rows(['Date', 'Cause', 'Durée', 'Ticket'], h.map(x => [esc(x.d), esc(x.cause), M.duree(x.min), x.tk ? (M.t(L, x.tk) ? lk(String(x.tk), 'ticket/' + x.tk) : String(x.tk)) : mut('—')]))));
} });
})(typeof window !== 'undefined' ? window : globalThis);
