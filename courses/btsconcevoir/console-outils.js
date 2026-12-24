/* Uptime · Concevoir une solution (BTS SIO SISR) — outils de l'atelier, utilisés par console-pages.js : carte de l'impact, calculette
   d'électricité, frise des sauvegardes, page « Traçabilité » et export du dossier. Tout est recalculé à partir de l'état. */
(function (G) {
'use strict';
const X = G.BCC; const { esc, eur, num, parse, long } = X.util; const { ic, btn, pill, card, fld, head } = X.ui; const { PAGES, LIVE, ACT } = X;
const T = X.tools = {};

// ===================================================================== impact : la carte de ce qui bouge autour de l'Académie
const SPOT = [[120, 46], [350, 32], [580, 46], [98, 130], [602, 130], [120, 214], [350, 228], [580, 214], [350, 292]];
T.impactMap = L => {
  const st = c => { const v = L.imp[c[0]]; return v.v == null ? '' : !v.v ? 'no' : v.a == null ? 'todo' : 'yes'; };
  const word = { '': 'à décider', no: 'non touché', todo: 'touché, action à choisir', yes: 'touché, action choisie' };
  const done = X.COMP.filter(c => ['no', 'yes'].includes(st(c))).length;
  return `<div class="bc-map"><svg viewBox="0 0 700 326" role="group" aria-label="Carte de l'impact : ${done} éléments sur ${X.COMP.length} décidés">${X.COMP.map((c, i) => { const [x, y] = SPOT[i]; return `<path class="${st(c)}" d="M350 130L${x} ${y}"/>`; }).join('')}<g class="hub"><rect x="282" y="108" width="136" height="44" rx="10"/><text x="350" y="135">Académie</text></g>${X.COMP.map((c, i) => { const [x, y] = SPOT[i], s = st(c); return `<g class="n ${s}" data-a="mapgo" data-x="${c[0]}" role="button" tabindex="0" aria-label="${esc(c[1])} : ${word[s]}"><rect x="${x - 92}" y="${y - 19}" width="184" height="38" rx="8"/><text x="${x}" y="${y + 5}">${esc(c[1])}</text></g>`; }).join('')}</svg><p><span class="yes">touché, action choisie</span><span class="todo">touché, action à choisir</span><span class="no">non touché</span></p></div>`;
};
// un clic sur la carte mène à la ligne du tableau
ACT.mapgo = (V, id) => { const b = V.root.querySelector(`.bc-t.imp [data-x^="${id}|"]`); if (b) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); } };

// ===================================================================== coût : des watts aux euros
const watt = f => { const w = parse(f.w), h = parse(f.h == null ? '24' : f.h), p = parse(f.p == null ? '0,25' : f.p); if (w == null || h == null || p == null || h > 24) return '<p class="bc-dim">Donne une puissance en watts, et 24 heures au plus par jour.</p>'; const k = w / 1000 * h * 365; return `<ol class="bc-num"><li>${num(w)} W ÷ 1 000 = <b>${String(w / 1000).replace('.', ',')} kW</b></li><li>× ${num(h)} h × 365 jours = <b>${num(k)} kWh par an</b></li><li>× ${num(p)} € = <b>${eur(k * p)} par an</b>, soit ${eur(k * p * X.YEARS)} en cinq ans</li></ol>`; };
T.wattCard = V => { const f = V.F('watt'); return card('Calculette d\'électricité', `<div class="bc-inl">${[['w', 'Puissance, en watts', ''], ['h', 'Heures par jour', '24'], ['p', 'Prix du kWh, en euros', '0,25']].map(([k, t, d]) => fld(t, `<input type="text" inputmode="decimal" class="n" id="bc-w-${k}" data-f="watt|${k}" data-live="watt" value="${esc(f[k] == null ? d : f[k])}">`)).join('')}</div><div class="bc-watt" aria-live="polite">${watt(f)}</div>`); };
LIVE.watt = V => { const n = V.root.querySelector('.bc-watt'); if (n) n.innerHTML = watt(V.F('watt')); };

// ===================================================================== sauvegardes : une journée, ses copies, et ce qu'on perdrait au pire
const EVERY = [4, 24, 168, null];
T.backupLine = L => {
  const x = h => 40 + h * 26; const rows = X.BACK.slice(0, 2).map(([id, n], k) => { const f = L.bk[id].f, e = f == null ? null : EVERY[f], y = 40 + k * 46; const at = e === 4 ? [0, 4, 8, 12, 16, 20, 24] : e === 24 ? [22] : []; const txt = f == null ? 'rythme à choisir' : e == null ? 'aucune heure fixe : la perte n\'est pas bornée' : e === 168 ? 'une copie par semaine : jusqu\'à 7 jours perdus' : `au pire, ${e} heures de saisie perdues`; return `<text class="t" x="40" y="${y - 9}">${esc(n)} : ${txt}</text><path d="M40 ${y}H664"/>${at.map(h => `<circle class="k${k}" cx="${x(h)}" cy="${y}" r="6"/>`).join('')}`; }).join('');
  return `<div class="bc-line"><svg viewBox="0 0 700 132" role="img" aria-label="Copies sur une journée"><rect x="${x(7)}" y="20" width="${14 * 26}" height="78" rx="4"/>${rows}${[0, 7, 12, 21, 24].map(h => `<text x="${x(h)}" y="118">${h} h</text>`).join('')}</svg><p>Zone teintée : les heures d'ouverture, de 7 h à 21 h. Chaque point est une copie.</p></div>`;
};

// ===================================================================== traçabilité : une exigence, ce qui y répond, ce qui la prouve
const HOW = { // exigences vérifiées autrement que par un test du plan : calcul, contrat ou maquette
  E1: L => X.go(L, 'accueil', 'internet') && X.go(L, 'educ', 'internet') && X.go(L, 'etude', 'internet') ? [1, 'Exemple de Léa, et chemins ouverts sur la maquette'] : [0, 'Un groupe de postes n\'ouvre pas Internet'],
  E9: L => { const c = X.fullCost(L); return [c <= X.MAX, `Calcul du dossier : ${eur(c)} sur ${eur(X.MAX)}`]; },
  E10: L => L.ct.c2.v === 'neg' && L.ct.c2.a === 1 ? [1, 'Date de fin et pénalité inscrites au contrat'] : [0, 'Le contrat ne donne pas de date'],
  E11: L => L.sp.s4.v === 0 ? [1, 'Contrôle de la garantie à la livraison'] : [0, 'La spécification du serveur reste à écrire'],
  E12: L => X.visitOk(L) ? [1, 'Chemins essayés sur la maquette : Internet seulement'] : [0, 'Le réseau des visiteurs n\'est pas prêt'],
};
const BY = { // réponses du dossier qui ne sont pas des spécifications ; vide tant que la page concernée n'est pas remplie
  E5: L => L.bk.b1.f === 0 ? 'Copie toutes les 4 heures sur le stockage' : '', E6: L => L.choice === 'A' ? 'Serveur sur place, planning dans le bâtiment' : '', E7: L => L.sp.s1.v === 1 ? 'Commutateurs à 1 Gbit/s' : '', E8: L => L.lg.j1 === 0 ? 'Droits par personne, journal des accès' : '',
  E9: L => L.choice ? 'Piste retenue et coût sur cinq ans' : '', E10: L => L.dcOk ? 'Contrat d\'Ondalis, clause « Délai »' : '', E11: L => L.sp.s4.v === 0 ? 'Serveur reconditionné' : '', E12: L => X.R(L, 'visit') ? 'Réseau à part sur la borne de l\'accueil' : '', E13: L => X.R(L, 'sw3') ? 'Commutateur de l\'atelier et son réseau' : '',
};
const traceRow = (L, id) => {
  const specs = X.SPEC.filter(([s]) => L.sp[s].e === id && L.sp[s].v != null).map(s => s[1]); const by = specs.concat((BY[id] && BY[id](L)) || []);
  const t = L.ts[id], p = HOW[id] ? HOW[id](L) : t ? ['a', 'd', 'r'].every(k => t[k] != null) ? [1, 'Test du plan, rempli'] : [0, 'Test à compléter'] : [0, 'Aucun test'];
  return { id, by, ok: !!p[0], how: p[1], page: t ? 'tests' : id === 'E9' ? 'choix/arg' : id === 'E10' ? 'choix/contrat' : id === 'E11' ? 'specs' : 'schema/maquette' };
};
PAGES.trace = V => {
  const L = V.L, only = !!V.ui.trOnly, all = X.reqs(L).map(([id]) => traceRow(L, id)); const holes = all.filter(r => !r.by.length || !r.ok), rows = only ? holes : all; const lone = X.SPEC.filter(([s]) => L.sp[s].v != null && !L.sp[s].e);
  return head('Traçabilité', 'Chaque exigence doit mener à un choix, puis à une preuve. Un trou dans une ligne est une mauvaise surprise en janvier.', pill(holes.length ? `${holes.length} trou${holes.length > 1 ? 's' : ''}` : 'Aucun trou', holes.length ? 'warn' : 'ok')) + `<div>${btn(only ? 'Voir toutes les exigences' : 'Voir seulement les trous', 'trOnly', { on: only })}</div>` +
    (rows.length ? `<div class="bc-tw"><table class="bc-t trc"><thead><tr><th scope="col">Exigence</th><th scope="col">Ce qui y répond</th><th scope="col">Ce qui la prouve</th><th scope="col"></th></tr></thead><tbody>${rows.map(r => `<tr><th scope="row"><b>${r.id}</b> ${esc(X.reqs(L).find(q => q[0] === r.id)[1])}</th><td>${r.by.length ? r.by.map(esc).join('<br>') : '<span class="neg">Rien pour l\'instant</span>'}</td><td class="${r.ok ? '' : 'neg'}">${esc(r.how)}</td><td><button type="button" class="bc-lk" data-go="${r.page}" aria-label="Ouvrir la preuve de ${r.id}">Ouvrir</button></td></tr>`).join('')}</tbody></table></div>` : `<p class="bc-okl">${ic('check')}Toutes les exigences ont une réponse et une preuve.</p>`) +
    (lone.length ? `<p class="bc-note">Sans exigence : ${lone.map(s => esc(s[1])).join(', ')}. À quoi servent-ils ?</p>` : '') + '<p class="bc-note">Cette page dit qu\'une preuve existe. Elle ne dit pas qu\'elle est bonne : relis tes tests.</p>';
};
ACT.trOnly = V => { V.ui.trOnly = !V.ui.trOnly; V.paint(); };

// ===================================================================== export : le dossier dans un fichier lisible partout
const SHEET = 'body{max-width:900px;margin:32px auto;padding:0 20px;font:16px/1.6 system-ui,sans-serif;color:#1a2533}h1{font-size:26px}h2{margin-top:34px;font-size:19px}table{width:100%;border-collapse:collapse;font-size:14px}th,td{padding:6px 9px;border-bottom:1px solid #d3dae3;text-align:left;vertical-align:top}.num{text-align:right}svg{width:100%;height:auto;font:13px system-ui,sans-serif}svg text{text-anchor:middle;fill:#123}.ln{stroke:#456;stroke-width:2.5}.hit,.hd{display:none}.lb,.bk{fill:#fff;stroke:#9ab}.gl{fill:none;stroke:#234;stroke-width:1.8}.zn rect{fill:#f3f6f8;stroke:#9ab;stroke-dasharray:6 4}.zn text{text-anchor:start}.ups circle{fill:#fd6}.bc-cost .tr{display:none}.bc-cost>div{display:flex;justify-content:space-between;max-width:320px}.bc-cost>p{display:none}';
ACT.saveDoc = V => {
  const a = V.root.querySelector('.bc-paper.full'); if (!a) return; const L = V.L;
  const h = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Dossier de conception, Académie Aurora</title><style>${SHEET}</style></head><body><h1>Équiper l'Académie : dossier de conception</h1><p>${esc(long(L.day))}. ${L.closed ? 'Dossier validé.' : 'Version de travail.'}</p>${a.innerHTML}</body></html>`;
  const u = URL.createObjectURL(new Blob([h], { type: 'text/html' })), k = document.createElement('a'); k.href = u; k.download = 'dossier-academie.html'; k.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); V.toast('Dossier enregistré : dossier-academie.html', 'ok');
};
T.saveBtn = () => btn('Enregistrer le dossier', 'saveDoc', { i: 'doc' });
})(typeof window !== 'undefined' ? window : globalThis);
