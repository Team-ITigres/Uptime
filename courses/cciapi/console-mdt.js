/* Uptime — cours CCIE « Piloter par API » : tableau de bord des mesures reçues par col01 (espace G.CAPI).
   Il montre ce qui est ARRIVÉ, jamais pourquoi le reste manque : le diagnostic se fait au terminal, sur l'équipement et sur le collecteur.
   Frise des événements on-change, courbe des mesures périodiques, coût comparé d'une veille par interrogation et d'une veille par abonnement. */
(function (G) {
'use strict';
const X = G.CAPI, { now, hms } = X, { esc, ic, btn, chip, note, card, field, sel, table, code, when, app } = X.ui;
const SPAN = [['300', '5 minutes'], ['900', '15 minutes'], ['3600', '1 heure']];
const short = p => p.replace(/^\//, '').replace(/^.*:/, '').replace(/^cpu-usage.*$/, 'cpu five-seconds').replace(/^cdp-neighbor-details.*$/, 'cdp-neighbor-detail');
const kind = p => /ios-events/.test(p) ? 'evt' : /cdp/.test(p) ? 'chg' : 'per', KN = { evt: 'notification', chg: 'état, on-change', per: 'périodique' };
const flows = L => { const M = new Map(); for (const r of L.col.rx) { const k = r.d + '|' + r.id; const f = M.get(k) || M.set(k, { d: r.d, id: r.id, p: r.p, R: [] }).get(k); f.R.push(r); } return [...M.values()].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.id - b.id); };
const says = r => { const v = r.v || {}; if (v.ospf_new_state) return `voisin OSPF ${v.neighbor} : ${/full/.test(v.ospf_new_state) ? 'FULL' : 'DOWN'}`; if (v.new_state) return `${v.if_name} : ${/up$/.test(v.new_state) ? 'up' : 'down'}`; if (v.device_name) return `${r.rows} voisin(s) CDP publié(s), dont ${v.device_name}`; return Object.entries(v).slice(0, 2).map(([k, z]) => `${k} = ${z}`).join(', '); };
const bad = r => /down/.test(JSON.stringify(r.v || {}));

// frise : une ligne par abonnement, un point par message, sur la durée choisie
function lane(L, F, sec) {
  const W = 720, x0 = 190, h = 26, H = F.length * h + 30, t0 = L.t - sec * 1000, x = t => x0 + (W - x0 - 14) * (t - t0) / (sec * 1000); const ax = [0, .25, .5, .75, 1].map(k => { const t = t0 + k * sec * 1000, d = new Date(+now(L) - L.t + t); return `<line x1="${x(t).toFixed(1)}" x2="${x(t).toFixed(1)}" y1="6" y2="${H - 20}" class="ax"/><text x="${x(t).toFixed(1)}" y="${H - 5}" text-anchor="middle">${hms(d).slice(0, sec > 900 ? 5 : 8)}</text>`; }).join('');
  return `<svg class="cap-lane" viewBox="0 0 ${W} ${H}" role="img" aria-label="Messages reçus par abonnement sur la période choisie">${ax}${F.map((f, i) => { const y = i * h + 20; return `<text x="4" y="${y + 4}">${esc(f.d)} · ${f.id}</text><line x1="${x0}" x2="${W - 14}" y1="${y}" y2="${y}" class="ln"/>${f.R.filter(r => r.t >= t0).map(r => `<circle cx="${x(r.t).toFixed(1)}" cy="${y}" r="${kind(f.p) === 'per' ? 2.6 : 5}" class="${kind(f.p)} ${bad(r) ? 'ko' : ''}"><title>${esc(when(L, r.t))} : ${esc(says(r))}</title></circle>`).join('')}`; }).join('')}</svg>`;
}
// courbe d'une mesure périodique
function curve(L, f, sec) {
  const k = Object.keys((f.R[f.R.length - 1] || {}).v || {})[0], P = f.R.filter(r => r.t >= L.t - sec * 1000 && typeof (r.v || {})[k] === 'number'); if (P.length < 2) return '<p class="cap-mut">Il faut au moins deux mesures pour tracer une courbe.</p>'; const W = 720, H = 150, v = P.map(r => r.v[k]), mx = Math.max(...v) * 1.15 || 1, t0 = P[0].t, t1 = P[P.length - 1].t, x = t => 46 + (W - 60) * (t - t0) / Math.max(1, t1 - t0), y = z => H - 22 - (H - 34) * z / mx;
  return `<svg class="cap-lane" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(k)} de ${esc(f.d)} : ${P.length} mesures">${[0, .5, 1].map(q => `<line x1="46" x2="${W - 14}" y1="${y(mx * q / 1.15)}" y2="${y(mx * q / 1.15)}" class="ax"/><text x="40" y="${y(mx * q / 1.15) + 4}" text-anchor="end">${Math.round(mx * q / 1.15)}</text>`).join('')}<path d="M${P.map(r => `${x(r.t).toFixed(1)},${y(r.v[k]).toFixed(1)}`).join('L')}" class="cv"/>${P.map(r => `<circle cx="${x(r.t).toFixed(1)}" cy="${y(r.v[k]).toFixed(1)}" r="2.6" class="per"/>`).join('')}<text x="46" y="${H - 5}">${hms(new Date(+now(L) - L.t + t0))}</text><text x="${W - 14}" y="${H - 5}" text-anchor="end">${hms(new Date(+now(L) - L.t + t1))}</text></svg><p class="cap-mut">${esc(k)}, ${P.length} mesures.</p>`;
}
/* coût d'une veille : requêtes par heure et délai de détection, pour N équipements interrogés toutes les s secondes.
   Un abonnement on-change n'envoie qu'un message par changement ; le délai retenu est celui mesuré dans ce simulateur (moins d'une seconde). */
const cost = (n, s, q) => ({ h: Math.round(n * q * 3600 / s), worst: s, avg: s / 2 });
const V = {
  home: (L, U) => {
    const sec = +(U.f.span || 900), F = flows(L), per = F.filter(f => kind(f.p) === 'per'), n = L.col.rx.length, last = L.col.rx[n - 1];
    return `<div class="cap-row"><h2>Mesures reçues</h2><span class="cap-sp"></span>${sel('span', String(sec), SPAN, 'class="cap-es" aria-label="Période"')}</div>${!F.length ? note(`Aucune mesure n'est jamais arrivée. Ce tableau ne sait pas pourquoi : remonte la chaîne, du collecteur jusqu'au processus qui publie.`, 'w') : `<div class="cap-tiles"><div class="cap-num"><b>${F.length}</b><span>abonnements vus</span></div><div class="cap-num"><b>${n}</b><span>messages gardés</span></div><div class="cap-num"><b>${last ? Math.max(0, Math.round((L.t - last.t) / 1000)) : '—'} s</b><span>depuis le dernier</span></div></div>`}
    ${F.length ? card('Frise des messages', lane(L, F, sec) + `<p class="cap-leg"><i class="evt"></i>notification<i class="evt ko"></i>perte<i class="chg"></i>état on-change<i class="per"></i>mesure périodique</p>`) : ''}
    ${F.length ? card('Abonnements', table(['Source', 'ID', 'Donnée', 'Nature', 'Messages', 'Dernier'], F.map(f => `<tr><td>${esc(f.d)}</td><td>${f.id}</td><td class="m">${esc(short(f.p))}</td><td>${chip(KN[kind(f.p)], { evt: 'o', chg: 'i', per: 'n' }[kind(f.p)])}</td><td>${L.col.n[f.d + '|' + f.id] || f.R.length}</td><td>${when(L, f.R[f.R.length - 1].t)}</td></tr>`))) : ''}
    ${per.map(f => card(`${esc(f.d)} · ${esc(short(f.p))}`, curve(L, f, sec))).join('')}
    ${F.length ? card('Derniers événements', table(['Heure', 'Source', 'Ce qui a changé'], L.col.rx.filter(r => kind(r.p) !== 'per').slice(-12).reverse().map(r => `<tr class="${bad(r) ? 'ko' : ''}"><td>${when(L, r.t)}</td><td>${esc(r.d)}</td><td>${esc(says(r))}</td></tr>`), { none: 'Aucun événement : rien n\'a changé, ou rien n\'est abonné. Le silence seul ne permet pas de choisir.' })) : ''}`;
  },
  brut: L => { const t = (L.col.fs[X.TOUT] || '').trimEnd(); return `<h2>Fichier brut</h2><p class="cap-mut"><code>${X.TOUT}</code>, format « line protocol » : nom de la mesure, étiquettes, champs, horodatage en nanosecondes.</p>${t ? code(t.split('\n').slice(-25).join('\n')) : note('Le fichier est vide ou absent.', 'w')}`; },
  cout: (L, U) => {
    const n = Math.max(1, Math.min(500, +(U.f.n || 40))), s = Math.max(5, Math.min(3600, +(U.f.s || 30))), q = Math.max(1, Math.min(20, +(U.f.q || 4))), c = cost(n, s, q), ch = Math.max(0, Math.min(500, +(U.f.ch || 3)));
    return `<h2>Ce que coûte une veille</h2>${card('Interroger', `<div class="cap-vars">${field('Équipements', `<input type="number" min="1" max="500" data-f="n" value="${n}">`)}${field('Intervalle (s)', `<input type="number" min="5" max="3600" data-f="s" value="${s}">`)}${field('Requêtes par équipement', `<input type="number" min="1" max="20" data-f="q" value="${q}">`)}${field('Changements réels par heure', `<input type="number" min="0" max="500" data-f="ch" value="${ch}">`)}</div>${table(['', 'Messages par heure', 'Délai moyen', 'Délai au pire'], [`<tr><td><b>Interrogation</b></td><td>${c.h.toLocaleString('fr-FR')}</td><td>${c.avg} s</td><td>${c.worst} s</td></tr>`, `<tr><td><b>Abonnement on-change</b></td><td>${ch}</td><td colspan="2">le temps de traiter l'événement et de traverser le réseau</td></tr>`])}<p>${c.h ? `Sur ${c.h.toLocaleString('fr-FR')} réponses par heure, ${Math.min(ch, c.h)} apprennent quelque chose.` : ''}</p>`)}${note('L\'abonnement a son prix : une coupure du chemin vers le collecteur perd l\'événement, et le silence ne prouve pas que tout va bien. On garde donc une mesure périodique lente, qui prouve que la chaîne vit.')}`;
  },
};
const MENU = [['home', 'mon', 'Tableau de bord'], ['brut', 'tpl', 'Fichier brut'], ['cout', 'conf', 'Coût d\'une veille']];
const mount = app({
  key: 'mdt', theme: 'mdt', base: 'https://col01.aurora.local:3000/d/', home: 'home', DO: { refresh: (v, A) => A.done() }, sig: L => String(L.col.rx.length) + '|' + Math.floor(L.t / 15000), change: (k, v, A) => { if (['span', 'n', 's', 'q', 'ch'].includes(k)) A.draw(true); }, view: (L, U, r) => (V[r] || V.home)(L, U),
  frame: (L, U, r, b) => `<header class="cap-top">${`<button type="button" class="cap-ib" data-do="menu" aria-label="Menu" aria-expanded="${!!U.menu}">${ic('menu')}</button>`}<button type="button" class="cap-brand" data-go="home">Telemetry col01</button><span class="cap-ws">Telegraf ${L.col.run ? 'actif' : 'arrêté'}</span><span class="cap-sp"></span>${btn(ic('ref') + 'Refresh', 'refresh', '', 'top')}</header><div class="cap-body"><nav class="cap-nav ${U.menu ? 'open' : ''}" aria-label="Menu du tableau de bord"><div><b>${ic('mon')}Dashboards</b>${MENU.map(([k, , n]) => `<button type="button" class="${r === k ? 'on' : ''}" data-go="${k}">${n}</button>`).join('')}</div></nav><main class="cap-main" data-sc="main">${b}</main></div>`,
});
X.CONSOLES.mdt = () => ({ id: 'mdt', label: 'Mesures', url: 'https://col01.aurora.local:3000/d/home', icon: '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 11h4l2-6 4 11 2-5h4"/></svg>', mount });
Object.assign(X, { mdtCost: cost });
})(typeof window !== 'undefined' ? window : globalThis);
