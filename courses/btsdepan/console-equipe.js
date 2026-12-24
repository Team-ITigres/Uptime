/* Uptime · Dépanner (BTS SIO SISR) — console d'assistance, partie 5 : interroger les personnes, et le calendrier d'avril 2028
   (changements, maintenances, matchs). « Qu'est-ce qui a changé ? » trouve souvent sa réponse ici. */
(function (G) {
'use strict';
const X = G.BDP, M = X.G0, UI = X.con, { ACT, mut, av } = UI; const { esc, ic, btn, banner, badge, head, page, box, rows } = UI.c;
UI.nav('assist', ['Interroger', 'ask', 'phone']); UI.nav('suivi', ['Calendrier', 'cal', 'clock']);

// ===================================================================== interroger : une question, une réponse, notée à droite
UI.page('ask', { url: () => 'plugin.php?telephone=210', see: () => 'ask', v: V => {
  const L = V.L, A = L.T.ap || [], fait = L.T.dit = L.T.dit || [], P = [...new Set(A.map(a => a.p))], p = P.includes(V.ui.q.askp) ? V.ui.q.askp : P[0];
  if (!P.length) return page(head('Interroger', 'phone'), banner('info', 'Personne à appeler dans cette mission : tout ce qu\'il te faut est dans les machines.')); const l = A.map((a, i) => Object.assign({ i }, a)).filter(a => a.p === p), dit = l.filter(a => fait.includes(a.i)), reste = l.filter(a => !fait.includes(a.i));
  return page(head('Interroger', 'phone', '', 'Quoi, où, depuis quand, qui d\'autre, et ce qui a changé.'), `<div class="bdpc-kinds" role="group" aria-label="Personne">${P.map(x => `<button type="button" data-a="askp" data-x="${x}" class="${x === p ? 'on' : ''}" aria-pressed="${x === p}">${ic('phone', 'sm')}<span>${esc(M.nom(x))}</span></button>`).join('')}</div>`,
    `<div class="bdpc-tk"><div class="bdpc-thread">${dit.map(a => `<article class="bdpc-msg me">${av('moi')}<div><p>${esc(a.q)}</p></div></article><article class="bdpc-msg">${av(p)}<div><header><b>${esc(M.nom(p))}</b></header><p>${esc(a.a)}</p></div></article>`).join('') || `<div class="bdpc-none">${ic('phone')}<p>${esc(M.nom(p))} est en ligne, ${esc((M.PERS[p] || ['', ''])[1].toLowerCase())}. Que demandes-tu ?</p></div>`}<div class="bdpc-say"><h4>${reste.length ? 'Tes questions' : 'Tu as tout demandé.'}</h4>${reste.map(a => `<button type="button" data-a="ask" data-x="${a.i}">${esc(a.q)}</button>`).join('')}</div></div>
    <aside class="bdpc-notes">${box('Faits recueillis', 'list', fait.length ? `<ul class="bdpc-ul">${fait.map(i => A[i]).filter(a => a.f).map(a => `<li>${ic('ok', 'xs')}<span>${esc(a.f)} ${mut('(' + esc(M.nom(a.p)) + ')')}</span></li>`).join('') || `<li>${mut('Rien de vérifiable pour l\'instant.')}</li>`}</ul>` : '<p class="bdpc-mut">Les faits utiles s\'inscrivent ici.</p>')}</aside></div>`);
} });
ACT.askp = (V, x) => { V.ui.q.askp = x; V.paint(); }; ACT.ask = (V, x) => { const T = V.L.T; T.dit = T.dit || []; if (!T.dit.includes(+x)) T.dit.push(+x); V.L.now += 30e3; V.paint(); V.ctx.changed && V.ctx.changed(); };

// ===================================================================== calendrier : avril 2028, du lundi au dimanche
const COMMUN = [[1, 'match', 'Match, 17 h'], [15, 'match', 'Match, 17 h'], [22, 'match', 'Match, 20 h'], [28, 'fin', 'Clôture mensuelle de la comptabilité']];
const KT = { match: ['Match', 'warn'], maint: ['Maintenance', 'info'], chg: ['Changement', 'ok'], fin: ['Échéance', ''] };
UI.page('cal', { url: () => 'planning.php', see: () => 'cal', v: V => {
  const L = V.L, E = [...COMMUN, ...(L.T.cal || [])], j0 = 1, dec = 5, auj = X._.loc(L.now).getUTCDate(), sel = +(V.ui.q.jour || auj), de = d => E.filter(e => e[0] === d), cases = []; for (let k = 0; k < dec; k++) cases.push('<span class="vide"></span>');
  for (let d = j0; d <= 30; d++) { const l = de(d); cases.push(`<button type="button" data-a="jour" data-x="${d}" class="${d === auj ? 'auj' : ''} ${d === sel ? 'on' : ''}" aria-pressed="${d === sel}" aria-label="${d} avril, ${l.length} événement${l.length > 1 ? 's' : ''}"><b>${d}</b>${l.map(e => `<i class="${e[1]}"></i>`).join('')}</button>`); }
  const l = de(sel); return page(head('Calendrier', 'clock', '', 'Avril 2028'), `<div class="bdpc-calw"><div class="bdpc-cal"><div class="bdpc-calh">${['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'].map(x => `<span>${x}</span>`).join('')}</div><div class="bdpc-calg">${cases.join('')}</div><p class="bdpc-leg">${Object.entries(KT).map(([k, t]) => `<span><i class="${k}"></i>${t[0]}</span>`).join('')}</p></div><section class="bdpc-box"><h3>${ic('list', 'sm')}${sel} avril 2028</h3>${l.length ? `<ul class="bdpc-ul">${l.map(e => `<li>${badge(...KT[e[1]])}<span>${esc(e[2])}</span></li>`).join('')}</ul>` : '<p class="bdpc-mut">Rien de noté ce jour-là.</p>'}</section></div>`,
    box('Tous les changements notés ce mois-ci', 'chg', rows(['Jour', 'Événement'], E.filter(e => e[1] === 'chg' || e[1] === 'maint').sort((a, b) => a[0] - b[0]).map(e => [`${e[0]} avril`, esc(e[2])]))));
} });
ACT.jour = (V, x) => { V.ui.q.jour = x; V.paint(); };
})(typeof window !== 'undefined' ? window : globalThis);
