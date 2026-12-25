/* Uptime · La sécurité dans le cycle de développement — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .ecl-g-* dans course.css.
   Les comparaisons portent sur des index ou des identifiants, jamais sur un libellé affiché. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT, ECL = G.ECL; const { esc, shuffle } = K; const { num } = ECL.util;
const box = (el, html) => { el.innerHTML = `<div class="game ecl-gk">${html}<div class="gfb" aria-live="polite"></div></div>`; return el.firstElementChild; };
const PH = ECL.PH.map(p => p[1]);

// ===================================================================== 1. Le prix du retard : la dernière phase où corriger tient dans le temps
// opts.rounds = [{ t, p, born: index de phase, max: jours, w }]
W.eclCost = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, at = null;
  const b = box(el, '<div class="ecl-g-body"></div>'), body = b.querySelector('.ecl-g-body');
  const cost = k => 0.5 * Math.pow(2, k - R[i].born);
  const paint = () => { const r = R[i], top = cost(6); body.innerHTML = `<div class="ecl-g-say"><b>${esc(r.t)}</b>${r.p}</div><p class="ecl-g-lab">Il est né en phase ${PH[r.born]}. Tu as <b>${num(r.max)} jour${r.max >= 2 ? 's' : ''}</b> pour le corriger. Clique la <b>dernière</b> phase où ce temps suffit encore.</p><div class="ecl-g-phs" role="group" aria-label="Phase où l'on trouve le défaut">${PH.map((p, k) => { const c = cost(k), pc = k < r.born ? 0 : Math.max(4, c / top * 100); return `<button type="button" data-k="${k}" ${k < r.born ? 'disabled' : ''} class="${k >= r.born && at != null && k <= at ? 'in' : ''} ${k === at ? 'on' : ''}" aria-pressed="${k === at}"><span>${at != null && k >= r.born && k <= at ? num(c) + ' j' : ''}</span><i style="height:${at != null && k <= at ? pc : 3}px;--w:${at != null && k <= at ? pc : 3}%"></i><b>${p}</b></button>`; }).join('')}</div><button type="button" class="btn sm" data-ok ${at == null ? 'disabled' : ''}>Je l'arrête ici</button>`; };
  paint();
  b.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) { at = +k.dataset.k; paint(); return; } if (!e.target.closest('[data-ok]') || at == null) return; const r = R[i];
    if (cost(at) > r.max) { K.fb(el, false, `Trop tard. En phase ${PH[at]}, il demande ${num(cost(at))} jours. Remonte le canal.`); return; }
    if (at < 6 && cost(at + 1) <= r.max) { K.fb(el, false, `Le temps suffit, et il suffirait encore une phase plus loin. On cherche la dernière limite, pour savoir où placer la porte.`); return; }
    i++; if (i < R.length) { at = null; paint(); K.fb(el, true, r.w); } else { body.querySelectorAll('button').forEach(x => { x.disabled = true; }); K.fb(el, true, r.w); solve(); } });
  K.fb(el, true, o.intro || 'Règle d\'exercice : une demi-journée dans la phase de naissance, puis le double à chaque phase franchie.');
};

// ===================================================================== 2. Tenir la porte : retenir, noter, laisser filer
// opts.items = [{ t, d, a: 'stop'|'note'|'go', w }]
W.eclGate = (el, o = {}, solve = () => {}) => {
  const items = shuffle(o.items.slice()); let k = 0, wait = 0, leak = 0;
  const b = box(el, '<div class="ecl-g-body"></div>'), body = b.querySelector('.ecl-g-body'), L = { stop: 'Retenir la version', note: 'Laisser passer, noter et dater', go: 'Écarter l\'alerte' };
  const paint = () => { const x = items[k]; body.innerHTML = `<div class="ecl-g-gat"><div><b>${k} / ${items.length}</b><span>alertes traitées</span></div><div class="${wait ? 'ko' : ''}"><b>${wait}</b><span>retenue${wait > 1 ? 's' : ''} pour rien</span></div><div class="${leak ? 'ko' : ''}"><b>${leak}</b><span>danger${leak > 1 ? 's' : ''} oublié${leak > 1 ? 's' : ''}</span></div></div>${x ? `<div class="ecl-g-say"><b>${esc(x.t)}</b>${esc(x.d)}</div><div class="ecl-g-row">${Object.entries(L).map(([a, t]) => `<button type="button" class="ecl-g-opt" data-a="${a}">${t}</button>`).join('')}</div>` : ''}`; };
  paint();
  b.addEventListener('click', e => { const a = e.target.closest('[data-a]'), x = items[k]; if (!a || !x) return;
    if (a.dataset.a !== x.a) { if (a.dataset.a === 'stop') wait++; else if (x.a === 'stop' || a.dataset.a === 'go') leak++; items.push(items.splice(k, 1)[0]); paint(); K.fb(el, false, `${a.dataset.a === 'stop' ? 'La version attend, et l\'équipe s\'agace.' : a.dataset.a === 'go' ? 'L\'alerte disparaît, le défaut reste.' : x.a === 'stop' ? 'Le défaut part en production avec une jolie fiche.' : 'Une fiche de plus, pour quelque chose qui n\'existe pas.'} Cette alerte reviendra.`); return; }
    k++; paint(); if (k >= items.length) { K.fb(el, true, `${x.w} <b>Porte tenue.</b> ${wait + leak ? 'Quelques hésitations, toutes rattrapées.' : 'Sans une seule erreur.'}`); solve(); } else K.fb(el, true, x.w); });
  K.fb(el, true, o.intro || 'Une bonne porte retient le dangereux, note le reste, et ne crie pas pour rien.');
};

// ===================================================================== 3. L'escalier : poser chaque scène sur la bonne marche du CMM
// opts.items = [{ t, r: index 0 à 4, w }]
const STEP = [['Initial', 'Au cas par cas'], ['Repeatable', 'Chaque projet répète ce qui a marché'], ['Defined', 'Une façon commune, écrite pour tous'], ['Managed', 'Mesuré et tenu dans des limites'], ['Optimizing', 'S\'améliore à partir des mesures']];
W.eclStairs = (el, o = {}, solve = () => {}) => {
  const items = shuffle(o.items.slice()), put = [0, 0, 0, 0, 0]; let k = 0;
  const b = box(el, '<div class="ecl-g-say"></div><div class="ecl-g-str" role="group" aria-label="Les cinq niveaux"></div>'), say = b.querySelector('.ecl-g-say'), st = b.querySelector('.ecl-g-str');
  const paint = () => { const x = items[k]; say.innerHTML = x ? `<b>Scène ${k + 1} sur ${items.length}</b>${esc(x.t)}` : '<b>Chaque scène a trouvé sa marche.</b>'; st.innerHTML = STEP.map(([n, d], i) => `<button type="button" class="ecl-g-stp" data-r="${i}" style="margin-left:${i * 7}%"><em>${i + 1}</em><span><b lang="en">${n}</b><small>${d}</small></span>${put[i] ? `<u>${put[i]}</u>` : ''}</button>`).join(''); };
  paint();
  b.addEventListener('click', e => { const r = e.target.closest('[data-r]'), x = items[k]; if (!r || !x) return; const v = +r.dataset.r; if (v !== x.r) { K.fb(el, false, v > x.r ? 'Trop haut. Cherche ce qui manque dans cette scène pour monter jusque-là.' : 'Plus haut que cela. Relis ce que cette équipe fait déjà.'); return; } put[v]++; k++; paint(); K.fb(el, true, x.w); if (k >= items.length) solve(); });
  K.fb(el, true, o.intro || 'On ne saute pas de marche : chaque niveau s\'appuie sur le précédent.');
};

// ===================================================================== 4. Le maillon qui casse : trouver où la piste d'audit s'interrompt
// opts.rounds = [{ t, l: [[nom, texte]], a: index, w, no?: { index: texte } }]
W.eclChain = (el, o = {}, solve = () => {}) => {
  const R = o.rounds; let i = 0, lock = false;
  const b = box(el, '<div class="ecl-g-body"></div>'), body = b.querySelector('.ecl-g-body');
  const paint = () => { const r = R[i]; body.innerHTML = `<div class="ecl-g-say"><b>${esc(r.t)}</b>Clique le maillon où l'on ne peut plus suivre le changement.</div><div class="ecl-g-chn">${r.l.map(([n, t], k) => `<button type="button" data-k="${k}"><b>${esc(n)}</b><span>${t}</span></button>`).join('')}</div><button type="button" class="btn sm" data-next hidden>Dossier suivant</button>`; };
  paint();
  b.addEventListener('click', e => { const r = R[i]; if (e.target.closest('[data-next]')) { i++; lock = false; paint(); K.fb(el, true, 'Nouveau dossier.'); return; } const k = e.target.closest('[data-k]'); if (!k || lock) return; const v = +k.dataset.k; if (v !== r.a) { K.fb(el, false, (r.no && r.no[v]) || 'Ce maillon se tient. Compare-le à celui du dessus et à celui du dessous.'); return; } lock = true; k.classList.add('hit'); K.fb(el, true, r.w); if (i + 1 < R.length) body.querySelector('[data-next]').hidden = false; else solve(); });
  K.fb(el, true, o.intro || 'Demande, accord, fusion, empreinte, livraison : une seule rupture suffit.');
};

// ===================================================================== 5. Qui s'en occupe ? partager les couches selon le service
// opts.rounds = [{ k: 'iaas'|'paas'|'faas'|'saas', t, w }] ; attendu : ECL.SVC
W.eclLayers = (el, o = {}, solve = () => {}) => {
  const R = o.rounds, N = { n: 'Aurora', p: 'Les deux', f: 'Le fournisseur' }, next = { '': 'n', n: 'p', p: 'f', f: 'n' }; let i = 0, v = ['', '', '', '', ''];
  const b = box(el, '<div class="ecl-g-body"></div>'), body = b.querySelector('.ecl-g-body');
  const paint = () => { const r = R[i]; body.innerHTML = `<div class="ecl-g-say"><b>${ECL.SVC[r.k][0]}</b>${r.t}</div><p class="ecl-g-lab">Clique une couche pour changer qui s'en occupe.</p><div class="ecl-g-lay">${ECL.LAY.map(([t], k) => `<button type="button" class="${v[k]}" data-k="${k}">${t}<span>${N[v[k]] || 'À dire'}</span></button>`).join('')}</div><button type="button" class="btn sm" data-ok ${v.some(x => !x) ? 'disabled' : ''}>Vérifier le partage</button>`; };
  paint();
  b.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (k) { v[+k.dataset.k] = next[v[+k.dataset.k]]; paint(); return; } if (!e.target.closest('[data-ok]')) return; const r = R[i], want = ECL.SVC[r.k][2], bad = want.findIndex((x, j) => x !== v[j]);
    if (bad >= 0) { K.fb(el, false, `Regarde « ${ECL.LAY[bad][0]} ». ${want[bad] === 'n' ? 'Personne d\'autre que toi ne peut le faire.' : want[bad] === 'f' ? 'Tu n\'y as même pas accès.' : 'Chacun y apporte une partie : le fournisseur la plateforme, toi tes propres composants.'}`); return; }
    i++; v = ['', '', '', '', '']; if (i < R.length) { paint(); K.fb(el, true, r.w); } else { body.querySelectorAll('button').forEach(x => { x.disabled = true; }); K.fb(el, true, r.w); solve(); } });
  K.fb(el, true, o.intro || 'Vue simplifiée. Dans la vraie vie, le contrat tranche.');
};
// ===================================================================== 6. Les mauvais jours : choisir ses clauses avant de les connaître
// opts : { max, cl: [texte], days: [{ t, need: index de clause, ok, ko }] }
W.eclDays = (el, o = {}, solve = () => {}) => {
  let on = [], lived = null, done = false;
  const b = box(el, '<div class="ecl-g-body"></div>'), body = b.querySelector('.ecl-g-body');
  const paint = () => { body.innerHTML = `<p class="ecl-g-lab">Signe ${o.max} clauses, pas une de plus. Ensuite, le contrat vit.</p><div class="ecl-g-row" role="group" aria-label="Clauses">${o.cl.map((t, k) => `<button type="button" class="ecl-g-opt ${on.includes(k) ? 'on' : ''}" data-k="${k}" aria-pressed="${on.includes(k)}" ${done ? 'disabled' : ''}>${esc(t)}</button>`).join('')}</div><button type="button" class="btn sm" data-ok ${on.length === o.max && !done ? '' : 'disabled'}>Signer (${on.length} sur ${o.max})</button>${lived ? `<ul class="ecl-g-out">${lived.map(([ok, t, w]) => `<li class="${ok ? 'ok' : 'ko'}"><b>${esc(t)}</b><span>${esc(w)}</span></li>`).join('')}</ul>` : ''}`; };
  paint();
  b.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (done) return; if (k) { const v = +k.dataset.k; if (on.includes(v)) on = on.filter(x => x !== v); else if (on.length >= o.max) { K.fb(el, false, `L'éditeur n'en accepte que ${o.max}. Retires-en une d'abord.`); return; } else on.push(v); paint(); return; }
    if (!e.target.closest('[data-ok]') || on.length !== o.max) return; lived = o.days.map(d => [on.includes(d.need), d.t, on.includes(d.need) ? d.ok : d.ko]); const n = lived.filter(x => x[0]).length; done = n === lived.length; paint();
    if (done) { K.fb(el, true, o.end || 'Le contrat a tenu tous les mauvais jours.'); solve(); } else K.fb(el, false, `${n} mauvais jour${n > 1 ? 's' : ''} sur ${lived.length} bien passé${n > 1 ? 's' : ''}. Lis ce qui a manqué, puis change une clause.`); });
  K.fb(el, true, o.intro || 'Une clause sert un jour précis. Imagine ce jour avant de signer.');
};
if (typeof module !== 'undefined') module.exports = W;
})(typeof window !== 'undefined' ? window : globalThis);
