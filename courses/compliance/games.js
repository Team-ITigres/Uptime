/* Uptime · Conformité — mini-jeux propres au métier : grille de qualification NIS2, horloges de notification,
   revue des exclusions de la DdA, carte des risques et contrôle d'intégrité des preuves. */
(function (G) {
'use strict';
const K = G.GAMEKIT || {};
const esc = K.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c])));
const shuffle = K.shuffle || (a => a.slice());

// cadre commun : plateau + zone de verdict annoncée aux lecteurs d'écran
function frame(el, intro, solve) {
  el.innerHTML = `<div class="cp-game">${intro ? `<p class="cp-g-intro">${intro}</p>` : ''}<div class="cp-g-board"></div><div class="cp-g-fb" role="status" aria-live="polite"></div></div>`;
  const board = el.querySelector('.cp-g-board'), fb = el.querySelector('.cp-g-fb'); let done = false;
  return {
    board,
    say(html, ok) { fb.className = 'cp-g-fb ' + (ok ? 'cp-g-ok' : 'cp-g-no'); fb.innerHTML = html; if (ok && !done) { done = true; solve(); } },
    clear() { fb.className = 'cp-g-fb'; fb.innerHTML = ''; },
  };
}

// ------------------------------------------------------------------ 1. Grille de qualification NIS2 (art. 3)
const ST = ['?', 'Essentielle', 'Importante', 'Hors champ'];
G.GAMES.cpGrid = (el, opts = {}, solve = () => {}) => {
  const rows = [['I', 'Annexe I (énergie, santé, banque, infrastructure numérique…)'], ['II', 'Annexe II (poste, déchets, chimie, fabrication, fournisseurs numériques…)'], ['-', 'Aucune activité des annexes']];
  const cols = [['petite', 'Micro ou petite'], ['moyenne', 'Moyenne'], ['grande', 'Grande']];
  const truth = (r, c) => r === '-' || c === 'petite' ? 3 : r === 'I' && c === 'grande' ? 1 : 2;
  const cur = {}; rows.forEach(([r]) => cols.forEach(([c]) => { cur[r + c] = 0; }));
  const ui = frame(el, opts.intro || 'Règle générale de l\'article 3 de la directive NIS2. Clique sur chaque case pour faire défiler le statut, puis vérifie. Les cas particuliers (DNS, registres, prestataires de confiance qualifiés, désignation par l\'État) sont hors de cette grille.', solve);
  const draw = () => {
    ui.board.innerHTML = `<table class="cp-g-grid"><thead><tr><th scope="col">Secteur \\ taille</th>${cols.map(([, l]) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${rows.map(([r, rl]) => `<tr><th scope="row">${rl}</th>${cols.map(([c, cl]) => `<td><button type="button" class="cp-g-cell cp-g-s${cur[r + c]}" data-k="${r + c}" aria-label="${esc(rl)} — ${esc(cl)} : ${ST[cur[r + c]]}">${ST[cur[r + c]]}</button></td>`).join('')}</tr>`).join('')}</tbody></table><div class="cp-g-actions"><button type="button" class="cp-g-btn" data-act="check">Vérifier la grille</button></div>`;
  };
  ui.board.addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (b) { cur[b.dataset.k] = cur[b.dataset.k] % 3 + 1; draw(); ui.clear(); const n = ui.board.querySelector(`[data-k="${b.dataset.k}"]`); if (n) n.focus(); return; }
    if (e.target.closest('[data-act="check"]')) {
      const wrong = []; rows.forEach(([r, rl]) => cols.forEach(([c, cl]) => { if (cur[r + c] !== truth(r, c)) wrong.push(`${rl.split(' (')[0]} × ${cl.toLowerCase()}`); }));
      if (!wrong.length) ui.say('Exact. Seule la combinaison <b>annexe I × grande entreprise</b> donne une entité essentielle par défaut ; annexe II, ou annexe I en taille moyenne, donnent une entité importante ; les micro et petites entreprises sont hors champ, sauf cas particuliers. C\'est la place de marché Aurora Revente (annexe II) qui fait entrer Aurora dans la directive.', true);
      else ui.say(`${wrong.length} case(s) à revoir : ${wrong.map(esc).join(' ; ')}. Rappel : la taille seule ne fait pas d'une entité une entité essentielle, il faut aussi un secteur de l'annexe I.`, false);
    }
  });
  draw();
};

// ------------------------------------------------------------------ 2. Les horloges de notification
G.GAMES.cpClocks = (el, opts = {}, solve = () => {}) => {
  // la prise de connaissance a lieu le mercredi 16/12 à 10 h ; l'apprenant choisit l'échéance de chaque obligation
  const aware = 'mercredi 16/12 à 10 h 00';
  const items = opts.items || [
    ['CNIL — notification de la violation (art. 33.1 RGPD)', 'sam. 19/12 10 h 00', 'Dans les meilleurs délais et, si possible, 72 h au plus tard après la prise de connaissance.'],
    ['CSIRT — alerte précoce (art. 23.4.a NIS2)', 'jeu. 17/12 10 h 00', 'Sans retard injustifié et au plus tard 24 h après avoir eu connaissance de l\'incident important.'],
    ['CSIRT — notification d\'incident (art. 23.4.b NIS2)', 'sam. 19/12 10 h 00', '72 h au plus tard, avec une première évaluation de la gravité, de l\'impact et des indicateurs de compromission.'],
    ['CSIRT — rapport final (art. 23.4.d NIS2)', 'un mois après la notification', 'Au plus tard un mois après la notification d\'incident (rapport d\'avancement si l\'incident est en cours).'],
    ['Personnes concernées (art. 34 RGPD)', 'dans les meilleurs délais', 'Aucun délai chiffré : « dans les meilleurs délais » dès lors que le risque est élevé.'],
  ];
  const choices = ['jeu. 17/12 10 h 00', 'ven. 18/12 10 h 00', 'sam. 19/12 10 h 00', 'un mois après la notification', 'un mois après la prise de connaissance', 'dans les meilleurs délais'];
  const pick = {};
  const ui = frame(el, opts.intro || `La prise de connaissance est horodatée le <b>${aware}</b>. Attribue à chaque obligation son échéance.`, solve);
  const draw = () => { ui.board.innerHTML = `<ol class="cp-g-list">${items.map(([t], i) => `<li><span>${esc(t)}</span><label class="cp-g-sel"><span class="cp-g-sr">Échéance</span><select data-i="${i}"><option value="">— échéance —</option>${choices.map(c => `<option${pick[i] === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></label></li>`).join('')}</ol><div class="cp-g-actions"><button type="button" class="cp-g-btn" data-act="check">Vérifier</button></div>`; };
  ui.board.addEventListener('change', e => { const s = e.target.closest('select[data-i]'); if (s) pick[s.dataset.i] = s.value; });
  ui.board.addEventListener('click', e => {
    if (!e.target.closest('[data-act="check"]')) return;
    const bad = items.map(([t, ok, why], i) => pick[i] === ok ? null : `<li><b>${esc(t)}</b> : ${esc(why)}</li>`).filter(Boolean);
    if (!bad.length) ui.say('Tout est juste. Les deux régimes coexistent : une même fuite peut déclencher la CNIL (données personnelles) et le CSIRT (incident important), chacun avec son point de départ et son contenu.', true);
    else ui.say(`<ul>${bad.join('')}</ul>`, false);
  });
  draw();
};

// ------------------------------------------------------------------ 3. Revue des exclusions de la DdA
G.GAMES.cpExclusions = (el, opts = {}, solve = () => {}) => {
  const lines = opts.lines || [
    ['5.23 Services en nuage', 'Aurora n\'utilise pas de services en nuage.', 'bad', 'Microsoft 365 (Entra ID, Exchange Online) et AWS eu-west-3 pour la revente : l\'exclusion est contredite par l\'inventaire des actifs.'],
    ['8.30 Développement externalisé', 'Pas de développement à Aurora.', 'bad', 'Aurora ne code pas, mais Ondalis développe Aurora Revente pour elle : c\'est précisément l\'objet de 8.30.'],
    ['7.6 Travail dans les zones sécurisées', 'Exclue : Aurora n\'a pas de zone sécurisée au sens de la mesure, la salle serveurs est couverte par 7.1 à 7.3.', 'ok', 'Justification défendable si l\'analyse de risques ne fait pas apparaître de zone à procédure spécifique.'],
    ['8.4 Accès aux codes source', '(vide)', 'bad', 'Une exclusion sans justification est une non-conformité à 6.1.3 d), quelle que soit la mesure.'],
    ['8.33 Informations de test', 'Exclue : aucun environnement de test n\'utilise de données réelles.', 'bad', 'Affirmation à vérifier : Ondalis teste la revente avec une copie de la base membres. Une exclusion doit être vraie.'],
    ['7.10 Supports de stockage', 'Exclue : ports USB bloqués par Intune sur tous les postes, aucun support amovible autorisé.', 'ok', 'Défendable si la configuration Intune est prouvée — garde la preuve, l\'auditeur la demandera.'],
  ];
  const order = shuffle(lines.map((x, i) => i)); const ans = {};
  const ui = frame(el, opts.intro || 'Revue à blanc avant l\'audit. Pour chaque exclusion de la déclaration d\'applicabilité, décide si elle tient face aux faits connus d\'Aurora.', solve);
  const draw = () => { ui.board.innerHTML = `<div class="cp-g-cards">${order.map(i => { const [m, j] = lines[i]; return `<div class="cp-g-card"><b>${esc(m)}</b><p>« ${esc(j)} »</p><div class="cp-g-seg" role="group" aria-label="Verdict pour ${esc(m)}"><button type="button" class="cp-g-opt${ans[i] === 'ok' ? ' on' : ''}" data-i="${i}" data-v="ok" aria-pressed="${ans[i] === 'ok'}">Tient</button><button type="button" class="cp-g-opt${ans[i] === 'bad' ? ' on' : ''}" data-i="${i}" data-v="bad" aria-pressed="${ans[i] === 'bad'}">À corriger</button></div></div>`; }).join('')}</div><div class="cp-g-actions"><button type="button" class="cp-g-btn" data-act="check">Vérifier</button></div>`; };
  ui.board.addEventListener('click', e => {
    const o = e.target.closest('[data-v]'); if (o) { ans[o.dataset.i] = o.dataset.v; draw(); const n = ui.board.querySelector(`[data-i="${o.dataset.i}"][data-v="${o.dataset.v}"]`); if (n) n.focus(); ui.clear(); return; }
    if (!e.target.closest('[data-act="check"]')) return;
    const miss = lines.map((l, i) => ans[i] === l[2] ? null : i).filter(x => x != null);
    if (!miss.length) ui.say('Bonne revue. Une exclusion se juge sur trois questions : est-elle vraie, est-elle cohérente avec l\'analyse de risques, et peux-tu le prouver ?', true);
    else ui.say(`<ul>${miss.map(i => `<li><b>${esc(lines[i][0])}</b> : ${esc(lines[i][3])}</li>`).join('')}</ul>`, false);
  });
  draw();
};

// ------------------------------------------------------------------ 4. Carte des risques : placer, puis décider
G.GAMES.cpHeat = (el, opts = {}, solve = () => {}) => {
  const risks = opts.risks || [
    ['Rançongiciel sur l\'AD', 'Attaques fréquentes dans le secteur, comptes à privilèges exposés (V3) ; arrêt total du SI (I4).', 3, 4],
    ['Vol d\'un portable non chiffré', 'Déjà arrivé deux fois en 2025 (V3) ; données commerciales et courriels exposés (I3).', 3, 3],
    ['Incendie de la salle serveurs', 'Détection et extinction en place, aucun antécédent (V1) ; perte du site unique (I4).', 1, 4],
    ['Panne d\'un écran d\'affichage du stade', 'Fréquente (V3) ; gêne mineure, contournement immédiat (I1).', 3, 1],
  ];
  const thr = opts.threshold || 6; const pos = {}; let sel = 0; let phase = 'place'; const dec = {};
  const ui = frame(el, opts.intro || `Méthode Aurora : vraisemblance (V) × impact (I), de 1 à 4, seuil d'acceptation ${thr}. Place chaque risque brut sur la carte, puis décide de son traitement.`, solve);
  const draw = () => {
    const cell = (v, i) => `<td><button type="button" class="cp-g-hc cp-g-h${v * i >= 12 ? 4 : v * i >= 8 ? 3 : v * i >= 4 ? 2 : 1}${v * i > thr ? ' cp-g-over' : ''}" data-v="${v}" data-im="${i}" aria-label="Vraisemblance ${v}, impact ${i}">${risks.map((r, k) => pos[k] && pos[k][0] === v && pos[k][1] === i ? `<span class="cp-g-tag">${k + 1}</span>` : '').join('')}</button></td>`;
    ui.board.innerHTML = `<div class="cp-g-heatwrap"><table class="cp-g-heat"><tbody>${[4, 3, 2, 1].map(i => `<tr><th scope="row">I${i}</th>${[1, 2, 3, 4].map(v => cell(v, i)).join('')}</tr>`).join('')}<tr><td></td>${[1, 2, 3, 4].map(v => `<th scope="col">V${v}</th>`).join('')}</tr></tbody></table>
    <ol class="cp-g-rl">${risks.map((r, k) => `<li class="${phase === 'place' && sel === k ? 'on' : ''}"><button type="button" class="cp-g-pick" data-sel="${k}" aria-pressed="${sel === k}"><b>${k + 1}. ${esc(r[0])}</b><small>${esc(r[1])}</small></button>${phase === 'decide' ? `<label class="cp-g-sel"><span class="cp-g-sr">Décision</span><select data-d="${k}"><option value="">— décision —</option><option${dec[k] === 'Réduire' ? ' selected' : ''}>Réduire</option><option${dec[k] === 'Accepter' ? ' selected' : ''}>Accepter</option><option${dec[k] === 'Transférer' ? ' selected' : ''}>Transférer</option></select></label>` : ''}</li>`).join('')}</ol></div>
    <div class="cp-g-actions"><button type="button" class="cp-g-btn" data-act="check">${phase === 'place' ? 'Vérifier le placement' : 'Vérifier les décisions'}</button></div>`;
  };
  ui.board.addEventListener('click', e => {
    const p = e.target.closest('[data-sel]'); if (p && phase === 'place') { sel = +p.dataset.sel; draw(); return; }
    const c = e.target.closest('[data-v]'); if (c && phase === 'place') { pos[sel] = [+c.dataset.v, +c.dataset.im]; sel = Math.min(sel + 1, risks.length - 1); ui.clear(); draw(); return; }
    if (!e.target.closest('[data-act="check"]')) return;
    if (phase === 'place') {
      const bad = risks.map((r, k) => !pos[k] || pos[k][0] !== r[2] || pos[k][1] !== r[3] ? k + 1 : null).filter(Boolean);
      if (bad.length) { ui.say(`Placement à revoir pour le(s) risque(s) ${bad.join(', ')} : relis les indices V et I dans chaque description.`, false); return; }
      phase = 'decide'; draw(); ui.say('Placement correct. Décide maintenant : au-dessus du seuil, on ne peut pas simplement accepter.', false); return;
    }
    const want = risks.map(r => r[2] * r[3] > thr ? (r[2] === 1 ? ['Transférer', 'Réduire'] : ['Réduire']) : ['Accepter', 'Réduire']);
    const bad = risks.map((r, k) => want[k].includes(dec[k]) ? null : `${k + 1}. ${r[0]}`).filter(Boolean);
    if (!bad.length) ui.say('Juste. Au-dessus du seuil : réduire (ou transférer l\'impact financier d\'un sinistre rare par l\'assurance, sans oublier la continuité). En dessous : le propriétaire du risque peut l\'accepter formellement, ce qui n\'empêche pas de le réduire s\'il le juge utile.', true);
    else ui.say(`À revoir : ${bad.map(esc).join(' ; ')}. Un risque à ${thr + 1} ou plus ne s'accepte pas avant traitement.`, false);
  });
  ui.board.addEventListener('change', e => { const s = e.target.closest('[data-d]'); if (s) dec[s.dataset.d] = s.value; });
  draw();
};

// ------------------------------------------------------------------ 5. Intégrité des preuves : comparer les empreintes
G.GAMES.cpHash = (el, opts = {}, solve = () => {}) => {
  const items = opts.items || [
    ['EV-0011', 'arf-apres.xml', '828601f49feab615bd6a80a5df71c730f165f07004707d3b9aa891b6cd2973e4', '828601f49feab615bd6a80a5df71c730f165f07004707d3b9aa891b6cd2973e4', 'ok', 'Empreintes identiques : le fichier est celui qui a été déposé.'],
    ['EV-0012', 'regles-audit-srv-web01.txt', '61501e69a61dbbc1a41605ea15c34807e6b1d3992bee195dde36a7ebdd95dd87', '61501e69a61dbbc1a41605ea15c34807e6b1d3992bee195dde36a7ebdd95dd87', 'ok', 'Empreintes identiques.'],
    ['EV-0013', 'auditpol-SRV-AD01.csv', 'bed7b60c9fb3b00b2435b56a20ea4c9dc42dfeeda9cad80e692c35e8957a6125', 'bed7b60c9fb3b00b2435b56a20ea4c9dc42dfeeda9cad80e692c35e8957a6125', 'ok', 'Identiques, malgré un affichage en majuscules dans Get-FileHash : la casse de l\'hexadécimal ne compte pas.'],
    ['EV-0014', 'admins-du-domaine.csv', '3f9a0c27d1b84e56a2c7f0b9e41d8a6c5b2e7f10d9c3a84b6e5f21c0d7a9b8e4', '3f9a0c27d1b84e56a2c7f0b9e41d8a6c5b2e7f10d9c3a84b6e5f21c0d7a9b8e5', 'bad', 'Le dernier caractère diffère : le fichier a été modifié après le dépôt. Une seule différence suffit, c\'est tout l\'intérêt d\'une fonction de hachage.'],
  ];
  const ans = {};
  const ui = frame(el, opts.intro || 'L\'auditrice tire quatre preuves au hasard et recalcule leur SHA-256 sur les serveurs. Compare avec l\'empreinte enregistrée au dépôt : la preuve est-elle intègre ?', solve);
  const show = (a, b) => { let o = ''; for (let i = 0; i < b.length; i++) o += a[i] === b[i] ? b[i] : `<mark>${b[i]}</mark>`; return o; };
  let reveal = false;
  const draw = () => { ui.board.innerHTML = `<div class="cp-g-cards">${items.map(([id, n, rec, now], i) => `<div class="cp-g-card"><b>${id} · ${esc(n)}</b><p class="cp-g-hash"><span>Déposée</span><code>${rec}</code></p><p class="cp-g-hash"><span>Recalculée</span><code>${reveal ? show(rec, now) : (i === 2 ? now.toUpperCase() : now)}</code></p><div class="cp-g-seg" role="group" aria-label="Verdict ${id}"><button type="button" class="cp-g-opt${ans[i] === 'ok' ? ' on' : ''}" data-i="${i}" data-v="ok" aria-pressed="${ans[i] === 'ok'}">Intègre</button><button type="button" class="cp-g-opt${ans[i] === 'bad' ? ' on' : ''}" data-i="${i}" data-v="bad" aria-pressed="${ans[i] === 'bad'}">Altérée</button></div></div>`).join('')}</div><div class="cp-g-actions"><button type="button" class="cp-g-btn" data-act="check">Rendre le verdict</button></div>`; };
  ui.board.addEventListener('click', e => {
    const o = e.target.closest('[data-v]'); if (o) { ans[o.dataset.i] = o.dataset.v; draw(); ui.clear(); return; }
    if (!e.target.closest('[data-act="check"]')) return;
    const bad = items.map((x, i) => ans[i] === x[4] ? null : i).filter(x => x != null);
    if (!bad.length) { reveal = true; draw(); ui.say('Verdict juste. Une preuve altérée ne prouve plus rien : on la redépose à partir de la source, on documente l\'écart, et l\'on se demande qui pouvait écrire dans le dossier de preuves.', true); }
    else ui.say(`<ul>${bad.map(i => `<li><b>${items[i][0]}</b> : ${esc(items[i][5])}</li>`).join('')}</ul>`, false);
  });
  draw();
};
})(typeof window !== 'undefined' ? window : globalThis);
