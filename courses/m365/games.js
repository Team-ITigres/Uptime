/* Uptime · Microsoft 365 et collaboration — mini-jeux propres au cours (G.GAMES) :
   m3lic (la bonne licence pour chaque profil, budget en direct), m3deleg (matrice de délégation de boîte aux lettres),
   m3share (échelle de partage externe : organisation, puis sites), m3ret (principes de rétention sur une frise). */
(function (G) {
'use strict';
const KIT = G.GAMEKIT || {}; const esc = KIT.esc || (s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]));
const fb = (el, ok, html) => { const n = el.querySelector('.m3g-fb'); if (n) { n.innerHTML = html; n.style.color = ok ? 'var(--g-ok)' : 'var(--g-err)'; } };

// ===================================================================== m3lic : quelle licence pour quel profil ?
const LIC = { none: ['Aucune licence', 0], f3: ['Microsoft 365 F3', 7.5], e3: ['Microsoft 365 E3', 33.75], e3pbi: ['E3 + Power BI Pro', 47.35] };
const PROFILES = [
  ['Vendeuse de la boutique de Lyon', 'Pas de poste attitré : planning, Teams et e-mail sur un téléphone partagé, documents en lecture.', 'f3', 'F3 est fait pour les travailleurs de première ligne : boîte de 2 Go, applications web et mobiles. Une E3 coûterait 4,5 fois plus pour des usages qu\'elle n\'aura pas.'],
  ['Contrôleur de gestion', 'Office de bureau, gros classeurs, tableaux de bord Power BI publiés pour la Direction.', 'e3pbi', 'Publier et partager des rapports Power BI exige Power BI Pro (ou Premium par utilisateur), qui ne fait pas partie de Microsoft 365 E3.'],
  ['ADM Quentin Lemaire (compte d\'administration)', 'Sert uniquement à administrer le locataire, jamais à lire ses mails.', 'none', 'Un compte d\'administration n\'a pas besoin de licence : pas de boîte, pas d\'Office. Moins de surface d\'attaque, et une licence économisée.'],
  ['Boîte partagée « factures@ » (62 Go)', 'Boîte de la comptabilité, sans connexion directe.', 'e3', 'Au-delà de 50 Go (ou avec archive ou conservation pour litige), une boîte partagée doit être licenciée (Exchange Online Plan 2, inclus dans E3).'],
  ['Boîte partagée « accueil@ » (3 Go)', 'Boîte de l\'accueil du siège, consultée par trois personnes.', 'none', 'Une boîte partagée de moins de 50 Go, sans archive ni conservation pour litige, ne demande aucune licence. Ce sont les personnes qui y accèdent qui sont licenciées.'],
  ['Commercial grands comptes', 'Nomade, Office de bureau, réunions Teams avec les clients, OneDrive synchronisé.', 'e3', 'Le profil type d\'E3 : applications de bureau sur 5 PC ou Mac, boîte de 100 Go et archive, Intune et Entra ID P1 inclus.'],
];
G.GAMES.m3lic = (el, opts = {}, solve = () => {}) => {
  const pick = {}; let done = false;
  const draw = (check) => {
    const cost = Object.values(pick).reduce((a, k) => a + LIC[k][1], 0); const ideal = PROFILES.reduce((a, p) => a + LIC[p[2]][1], 0);
    el.innerHTML = `<div class="m3g"><p class="m3g-intro">${opts.intro || 'Le budget mensuel hors taxes se met à jour à chaque choix ; vérifie quand les six profils sont attribués.'}</p><div class="m3g-grid">${PROFILES.map(([t, d, good, why], i) => { const v = pick[i]; const st = check && v ? (v === good ? 'ok' : 'ko') : ''; return `<div class="m3g-card ${st}"><h4>${esc(t)}</h4><p>${esc(d)}</p><div class="m3g-opts" role="radiogroup" aria-label="${esc(t)}">${Object.entries(LIC).map(([k, [n]]) => `<button type="button" class="m3g-opt ${v === k ? 'on' : ''}" role="radio" aria-checked="${v === k}" data-i="${i}" data-k="${k}">${esc(n)}</button>`).join('')}</div>${st ? `<p class="m3g-why">${st === 'ok' ? '✔ ' : '✘ '}${esc(why)}</p>` : ''}</div>`; }).join('')}</div>
      <div class="m3g-bar"><span class="m3g-score">Budget mensuel HT : <b>${cost.toFixed(2).replace('.', ',')} €</b></span></div><div class="m3g-meter ${cost > ideal + 0.01 ? 'over' : ''}"><span style="width:${Math.min(100, Math.round(100 * cost / (ideal * 2)))}%"></span></div>
      <div class="m3g-bar"><button type="button" class="m3g-btn" data-a="check" ${Object.keys(pick).length < PROFILES.length ? 'disabled' : ''}>Vérifier</button><span class="m3g-fb" aria-live="polite"></span></div></div>`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || done) return;
    if (b.dataset.k) { pick[b.dataset.i] = b.dataset.k; draw(false); return; }
    if (b.dataset.a === 'check') { draw(true); const bad = PROFILES.filter((p, i) => pick[i] !== p[2]).length; if (!bad) { done = true; fb(el, true, 'Parfait : chaque profil a sa licence, sans gaspillage.'); solve(); } else fb(el, false, `${bad} profil${bad > 1 ? 's' : ''} à revoir : lis l'explication sous chaque carte.`); }
  });
  draw(false);
};

// ===================================================================== m3deleg : délégation de boîte aux lettres
const DELEG = [
  ['Nadia traite les demandes de serviceclient@ et répond pour que le client voie seulement « Service client Aurora ».', [1, 1, 0], 'Lire la boîte demande l\'accès total ; répondre sous l\'identité de la boîte, sans son nom à elle, c\'est « Envoyer en tant que ».'],
  ['L\'assistante de direction envoie des messages pour Karim ; le destinataire doit voir qu\'elle agit pour lui.', [0, 0, 1], '« Envoyer de la part de » affiche « Assistante de la part de Karim Haddad » : la traçabilité est visible du destinataire.'],
  ['Isabelle consulte les échanges fournisseurs de Paul, parti, sans jamais écrire en son nom.', [1, 0, 0], 'Consulter suffit : l\'accès total, sans droit d\'envoi. Écrire au nom d\'un ancien salarié serait trompeur pour les fournisseurs.'],
  ['L\'application de billetterie envoie les confirmations depuis noreply@ avec son propre compte de service.', [0, 1, 0], 'Le compte de service n\'a pas à lire la boîte : « Envoyer en tant que » sur noreply@ suffit (moindre privilège).'],
  ['Julien doit dépanner un paramètre d\'Outlook de Sarah, une fois.', [0, 0, 0], 'Aucune délégation : un dépannage se fait en session assistée ou avec un rôle d\'administration, jamais en ouvrant durablement la boîte d\'un collègue.'],
];
G.GAMES.m3deleg = (el, opts = {}, solve = () => {}) => {
  const st = DELEG.map(() => [0, 0, 0]); let checked = false, done = false;
  const draw = () => {
    el.innerHTML = `<div class="m3g"><p class="m3g-intro">${opts.intro || 'Une case = une autorisation : clique pour l\'accorder ou la retirer, puis vérifie.'}</p><div style="overflow-x:auto"><table class="m3g-matrix"><thead><tr><th>Situation</th><th>Accès total</th><th>Envoyer en tant que</th><th>Envoyer de la part de</th></tr></thead><tbody>${DELEG.map(([t, want, why], i) => { const ok = checked ? want.every((w, j) => w === st[i][j]) : null; return `<tr class="${ok === true ? 'ok' : ok === false ? 'ko' : ''}"><td>${esc(t)}${checked ? `<br><small>${ok ? '✔' : '✘'} ${esc(why)}</small>` : ''}</td>${[0, 1, 2].map(j => `<td class="c"><button type="button" class="m3g-cell ${st[i][j] ? 'on' : ''}" data-i="${i}" data-j="${j}" aria-pressed="${!!st[i][j]}" aria-label="${['Accès total', 'Envoyer en tant que', 'Envoyer de la part de'][j]}">${st[i][j] ? '✓' : ''}</button></td>`).join('')}</tr>`; }).join('')}</tbody></table></div><div class="m3g-bar"><button type="button" class="m3g-btn" data-a="check">Vérifier</button><span class="m3g-fb" aria-live="polite"></span></div></div>`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || done) return;
    if (b.dataset.j != null) { st[b.dataset.i][b.dataset.j] ^= 1; checked = false; draw(); return; }
    if (b.dataset.a === 'check') { checked = true; draw(); const bad = DELEG.filter((d, i) => !d[1].every((w, j) => w === st[i][j])).length; if (!bad) { done = true; fb(el, true, 'Moindre privilège respecté sur les cinq boîtes.'); solve(); } else fb(el, false, `${bad} ligne${bad > 1 ? 's' : ''} à corriger.`); }
  });
  draw();
};

// ===================================================================== m3share : l'échelle du partage externe
const LV = ['Tout le monde', 'Invités nouveaux et existants', 'Invités existants', 'Seules les personnes de votre organisation'];
const SHARE_ROUNDS = [
  { need: 'Aucun lien anonyme nulle part. Le site Campagne 2027 doit pouvoir inviter le Studio Kairos, qui n\'a encore jamais eu d\'accès. Le site RH ne sort jamais de l\'entreprise.', sites: ['Campagne 2027', 'Ressources humaines'], want: [1, 1, 3], why: 'L\'organisation se règle au niveau le plus ouvert dont un site a réellement besoin : « Invités nouveaux et existants ». Campagne 2027 l\'utilise ; RH descend au plus fermé.' },
  { need: 'Ondalis a déjà ses comptes invités. Le site Informatique ne doit accueillir que ces invités existants ; la Direction reste interne. Aucun nouveau partenaire ce trimestre.', sites: ['Informatique', 'Direction'], want: [2, 2, 3], why: 'Sans nouveau partenaire, l\'organisation peut se limiter aux invités existants : c\'est le plafond de tous les sites.' },
  { need: 'Le service communication publie un kit presse téléchargeable par n\'importe quel journaliste, sans compte. Les autres sites n\'en ont pas besoin.', sites: ['Kit presse', 'Ventes'], want: [0, 0, 1], why: 'Un lien « Tout le monde » impose ce niveau à l\'organisation, mais on le cantonne au seul site qui en a besoin, avec une expiration des liens anonymes. Ventes reste en invités nouveaux et existants.' },
];
G.GAMES.m3share = (el, opts = {}, solve = () => {}) => {
  const R = KIT.rounds;
  const round = (box, r, next) => {
    const v = [null, null, null]; let fin = false;
    const draw = () => {
      const cap = v[0];
      box.innerHTML = `<div class="m3g"><div class="m3g-card"><h4>Besoin</h4><p>${esc(r.need)}</p></div><div class="m3g-grid">${['Organisation (plafond)'].concat(r.sites.map(s => 'Site ' + s)).map((t, k) => `<div class="m3g-card"><h4>${esc(t)}</h4><div class="m3g-ladder">${LV.map((n, i) => { const blocked = k > 0 && cap != null && i < cap; return `<button type="button" class="m3g-opt ${v[k] === i ? 'on' : ''}" data-k="${k}" data-i="${i}" ${blocked || fin ? 'disabled' : ''} title="${blocked ? 'Plus ouvert que l\'organisation : impossible' : ''}">${esc(n)}</button>`; }).join('')}</div></div>`).join('')}</div><div class="m3g-bar"><button type="button" class="m3g-btn" data-a="ok" ${v.some(x => x == null) || fin ? 'disabled' : ''}>Valider</button><span class="m3g-fb" aria-live="polite"></span></div></div>`;
    };
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b || fin) return;
      if (b.dataset.k != null) { const k = +b.dataset.k, i = +b.dataset.i; v[k] = i; if (k === 0) for (let j = 1; j < 3; j++) if (v[j] != null && v[j] < i) v[j] = null; draw(); return; }
      if (b.dataset.a === 'ok') { const ok = r.want.every((w, i) => w === v[i]); if (ok) { fin = true; draw(); next(true, esc(r.why)); } else fb(box, false, 'Pas tout à fait : vise le niveau le plus fermé qui couvre le besoin, site par site. ' + esc(r.why)); }
    };
    draw();
  };
  if (R) return R(el, SHARE_ROUNDS, round, solve, opts.intro || 'Règle d\'abord le plafond de l\'organisation, puis chaque site : un site ne peut jamais être plus ouvert que l\'organisation.');
  let i = 0; const nx = () => { if (++i >= SHARE_ROUNDS.length) solve(); else round(el, SHARE_ROUNDS[i], nx); }; round(el, SHARE_ROUNDS[0], nx);
};

// ===================================================================== m3ret : principes de la rétention
const RET_ROUNDS = [
  { cfg: [['k', 0, 5, 'Stratégie « Messagerie » : conserver 5 ans puis supprimer'], ['d', 1, 1, 'Stratégie « Ménage » : supprimer après 1 an']], o: ['Supprimé au bout d\'1 an', 'Conservé 5 ans, puis supprimé', 'Conservé indéfiniment'], a: 1, end: 5, w: 'La conservation l\'emporte toujours sur la suppression : l\'élément ne peut pas disparaître avant 5 ans. Ensuite, une action de suppression s\'applique.' },
  { cfg: [['k', 0, 3, 'Stratégie : conserver 3 ans puis supprimer'], ['k', 0, 7, 'Stratégie : conserver 7 ans (sans suppression)']], o: ['Supprimé au bout de 3 ans', 'Conservé 7 ans, puis supprimé', 'Conservé 7 ans, puis gardé indéfiniment'], a: 1, end: 7, w: 'La période de conservation la plus longue l\'emporte (7 ans) ; à son terme, l\'action de suppression de la première stratégie, déjà échue, s\'applique.' },
  { cfg: [['k', 0, 10, 'Étiquette « Contrat client - 10 ans » : conserver 10 ans'], ['d', 2, 2, 'Stratégie : supprimer après 2 ans']], o: ['Conservé 10 ans, puis supprimé', 'Supprimé au bout de 2 ans', 'Conservé 10 ans, puis gardé indéfiniment'], a: 0, end: 10, w: 'L\'étiquette protège le contrat 10 ans ; la suppression de la stratégie ne peut intervenir qu\'après. C\'est pourquoi on étiquette les documents qui ont une durée légale propre.' },
  { cfg: [['d', 1, 1, 'Stratégie : conserver 1 an puis supprimer'], ['h', 0, 12, 'Conservation eDiscovery « Litige Vertiflex » (sans date de fin)']], o: ['Supprimé au bout d\'1 an', 'Conservé tant que la conservation eDiscovery existe', 'Conservé 1 an puis déplacé dans l\'archive'], a: 1, end: 12, w: 'Une conservation eDiscovery (ou pour litige) bloque toute suppression définitive tant qu\'elle est active : l\'élément reste dans le dossier Éléments récupérables, même si l\'utilisateur le supprime.' },
];
G.GAMES.m3ret = (el, opts = {}, solve = () => {}) => {
  const R = KIT.rounds; const Y = 12;
  const round = (box, r, next) => {
    let fin = false;
    const tl = `<div class="m3g-tl" aria-hidden="true">${r.cfg.map(([k, from, to]) => `<div class="${k === 'd' ? 'd' : 'k'}" style="left:${100 * from / Y}%;width:${Math.max(1.5, 100 * (k === 'd' ? 0.25 : to - from) / Y)}%;${k === 'h' ? 'opacity:.4' : ''}"></div>`).join('')}</div><div class="m3g-legend"><span>Période de conservation</span><span class="d">Échéance de suppression</span><span>Axe : ${Y} ans</span></div>`;
    box.innerHTML = `<div class="m3g"><div class="m3g-card"><h4>Un même message ou document est soumis à :</h4>${r.cfg.map(c => `<p>• ${esc(c[3])}</p>`).join('')}${tl}</div><div class="m3g-opts">${r.o.map((t, i) => `<button type="button" class="m3g-opt" data-i="${i}">${esc(t)}</button>`).join('')}</div><span class="m3g-fb" aria-live="polite"></span></div>`;
    box.onclick = e => { const b = e.target.closest('button[data-i]'); if (!b || fin) return; const ok = +b.dataset.i === r.a; b.classList.add('on'); if (ok) { fin = true; box.querySelectorAll('button[data-i]').forEach(x => { x.disabled = true; }); next(true, esc(r.w)); } else { fb(box, false, 'Non. ' + esc(r.w)); } };
  };
  if (R) return R(el, RET_ROUNDS, round, solve, opts.intro || 'Plusieurs règles visent le même élément : applique les principes de la rétention pour prédire son sort.');
  let i = 0; const nx = () => { if (++i >= RET_ROUNDS.length) solve(); else round(el, RET_ROUNDS[i], nx); }; round(el, RET_ROUNDS[0], nx);
};
})(typeof window !== 'undefined' ? window : globalThis);
