/* Uptime · Cloud 101 — mini-jeux propres au cours (contrat (el, opts, solve)). Styles : .cl-g-* dans course.css. */
(function (G) {
'use strict';
const W = G.GAMES, K = G.GAMEKIT; const CL = G.CL;
const { fb, esc } = K;
const $ = (r, s) => r.querySelector(s);
const eur = (n, d) => CL.util.eur(n, d == null ? 0 : d);

// ===================================================================== 1. Qui gère quoi ? (responsabilité partagée)
const LAYERS = ['Données et identités', 'Applications', 'Exécution (runtime, middleware)', 'Système d\'exploitation', 'Virtualisation', 'Réseau et stockage physiques', 'Bâtiment, énergie, matériel'];
const SHARE = { sur_site: [1, 1, 1, 1, 1, 1, 1], iaas: [1, 1, 1, 1, 0, 0, 0], paas: [1, 1, 0, 0, 0, 0, 0], saas: [1, 0, 0, 0, 0, 0, 0] };
W.clShared = (el, o = {}, solve = () => {}) => {
  const R = (o.models || ['iaas', 'paas', 'saas']).map(k => ({ k, name: { sur_site: 'Datacentre Aurora (sur site)', iaas: 'IaaS : une machine virtuelle', paas: 'PaaS : une plateforme applicative managée', saas: 'SaaS : une messagerie en ligne' }[k], resp: SHARE[k], w: { sur_site: 'Tout est à vous, du bâtiment à l\'application.', iaas: 'En IaaS, le fournisseur livre la virtualisation et en dessous. Le système d\'exploitation, ses correctifs, le pare-feu hôte, l\'application et les données restent chez Aurora.', paas: 'En PaaS, le fournisseur gère aussi l\'OS et le runtime : Aurora ne garde que son code, sa configuration et ses données.', saas: 'En SaaS, il ne reste que les <b>données</b> et les <b>identités et accès</b> (qui se connecte, avec quels droits, quelle MFA). C\'est le périmètre qu\'aucun fournisseur ne gère à votre place.' }[k] }));
  K.rounds(el, R, (b, r, done) => {
    const st = r.resp.map(() => -1);
    b.innerHTML = `<div class="cl-g"><p class="cl-g-q">Modèle : <b>${esc(r.name)}</b>. Pour chaque couche, qui est responsable ?</p><div class="cl-g-lay">${LAYERS.map((l, i) => `<div class="cl-g-row" data-i="${i}"><span>${esc(l)}</span><div role="group" aria-label="Responsable : ${esc(l)}"><button type="button" class="cl-g-tg" data-v="1">Aurora</button><button type="button" class="cl-g-tg" data-v="0">Fournisseur</button></div></div>`).join('')}</div><div class="cl-g-go"><button type="button" class="btn" data-ok disabled>Valider</button></div></div>`;
    const ok = $(b, '[data-ok]');
    b.addEventListener('click', e => {
      const t = e.target.closest('.cl-g-tg'); if (t && !b.dataset.lock) { const row = t.closest('.cl-g-row'); const i = +row.dataset.i; st[i] = +t.dataset.v; row.querySelectorAll('.cl-g-tg').forEach(x => x.classList.toggle('on', x === t)); ok.disabled = st.some(x => x < 0); return; }
      if (e.target === ok && !b.dataset.lock) { b.dataset.lock = 1; ok.disabled = true; let good = 0; b.querySelectorAll('.cl-g-row').forEach((row, i) => { const right = st[i] === r.resp[i]; if (right) good++; row.classList.add(right ? 'right' : 'wrong'); if (!right) row.querySelector(`[data-v="${r.resp[i]}"]`).classList.add('hint'); }); done(good === r.resp.length, `<div class="cl-g-why">${good}/${r.resp.length} couches justes. ${r.w}</div>`); }
    });
  }, solve, o.intro || 'Pour chaque couche, indique si elle reste à votre charge ou si elle passe au fournisseur. Les données et les identités ne passent jamais.');
};

// ===================================================================== 2. Le détecteur de coûts cachés
W.clBill = (el, o = {}, solve = () => {}) => {
  const L = o.lines || [
    ['Heures-instance gp.xlarge × 4 — web', 626, 0, 'Ligne attendue : le calcul de la boutique.'],
    ['Transfert sortant vers Internet — aurora-media, 14 000 Go', 1190, 1, 'Egress : ni dans le devis ni dans le tableau de bord de l\'application, mais bien facturé au Go sortant.'],
    ['Ingestion de journaux — niveau debug, 1 400 Go', 770, 1, 'Les journaux de debug en production : ingestion et stockage, jamais budgétés.'],
    ['Instance db.m.xlarge Multi-AZ', 554, 0, 'Prévue : une base managée avec réplica.'],
    ['Adresse IPv4 publique inutilisée × 8', 29, 1, 'Facturée depuis 2024, utilisée ou non.'],
    ['Volumes non attachés × 9', 261, 1, 'Orphelins de tests : le disque coûte même si plus personne ne s\'en sert.'],
    ['Passerelle NAT — données traitées, 6 000 Go', 270, 1, 'Chaque Go qui traverse la NAT est facturé en plus des heures de passerelle.'],
    ['Savings Plan 2,00 €/h', 1460, 0, 'Engagement acheté sciemment : visible, pas caché.'],
    ['Instantanés de plus de 180 jours', 94, 1, 'Une sauvegarde qu\'on ne restaure plus n\'est plus une sauvegarde, c\'est une dépense.'],
  ];
  const sel = new Set(); let done = false;
  el.innerHTML = `<div class="game cl-g"><p class="cl-g-q">${esc(o.intro || 'Voici un extrait de la facture de novembre. Sélectionne les lignes qui sont des coûts cachés : ceux que personne n\'a budgétés et que les équipes ne voient pas.')}</p><div class="cl-g-bill">${L.map((l, i) => `<button type="button" class="cl-g-line" data-i="${i}" aria-pressed="false"><span>${esc(l[0])}</span><b>${eur(l[1])}</b></button>`).join('')}</div><div class="cl-g-go"><button type="button" class="btn" data-ok>Vérifier ma sélection</button></div><div class="gfb" aria-live="polite"></div></div>`;
  el.addEventListener('click', e => {
    const t = e.target.closest('.cl-g-line'); if (t && !done) { const i = +t.dataset.i; if (sel.has(i)) sel.delete(i); else sel.add(i); t.classList.toggle('on', sel.has(i)); t.setAttribute('aria-pressed', sel.has(i)); return; }
    if (e.target.matches('[data-ok]') && !done) {
      const miss = L.map((l, i) => l[2] && !sel.has(i) ? i : -1).filter(i => i >= 0), wrong = [...sel].filter(i => !L[i][2]);
      el.querySelectorAll('.cl-g-line').forEach((x, i) => { x.classList.remove('on'); if (L[i][2] && sel.has(i)) x.classList.add('right'); else if (!L[i][2] && sel.has(i)) x.classList.add('wrong'); else if (L[i][2]) x.classList.add('miss'); });
      if (!miss.length && !wrong.length) { done = true; fb(el, true, `<b>Tous les coûts cachés sont repérés</b> : ${eur(L.filter(l => l[2]).reduce((a, l) => a + l[1], 0))} par mois que personne n'avait vus. ${L.filter(l => l[2]).map(l => esc(l[3])).join(' ')}`); solve(); }
      else fb(el, false, `${wrong.length ? `<b>${wrong.length} ligne(s) attendue(s) ne sont pas cachées</b> (${wrong.map(i => esc(L[i][3])).join(' ')}). ` : ''}${miss.length ? `Il en reste ${miss.length} à trouver (surlignées). ` : ''}Corrige et revérifie.`);
    }
  });
};

// ===================================================================== 3. Dimensionne l'engagement
W.clCommit = (el, o = {}, solve = () => {}) => {
  const disc = o.disc || 0.34; const R = CL.util.rng(o.seed || 42); const days = Array.from({ length: 30 }, (_, i) => Math.round((o.base || 4) + (i % 7 > 4 ? -0.4 : 0.2) + R() * 1.2 + (i > 22 ? (o.peak || 5) * R() : 0)) * 1);
  const price = o.price || 0.2144; const hrs = 730; const max = Math.max(...days) + 1;
  const ev = c => { const n = days.length; const odTotal = days.reduce((a, u) => a + u * price * hrs / n * 1, 0) ; let used = 0; for (const u of days) used += Math.min(u, c); const cost = c * price * (1 - disc) * hrs / 1 + days.reduce((a, u) => a + Math.max(0, u - c) * price * hrs / n, 0) - 0; return { cost: cost, od: odTotal, saving: odTotal - cost, util: c ? used / (c * n) : 1 }; };
  let best = 0, bc = 0; for (let c = 0; c <= max; c++) { const e = ev(c); if (e.saving > best) { best = e.saving; bc = c; } }
  let cur = Math.round(max / 2); let won = false;
  const draw = () => { const e = ev(cur); el.querySelector('.cl-g-cm').innerHTML = `<div class="cl-g-bars" role="img" aria-label="Instances utilisées par jour sur 30 jours">${days.map((u, i) => `<i style="height:${u / max * 100}%" class="${u >= cur ? 'cov' : ''}" title="jour ${i + 1} : ${u} instances"></i>`).join('')}<span class="cl-g-line" style="bottom:${cur / max * 100}%"></span></div><div class="cl-g-kp"><div><small>Engagement</small><b>${cur} instances</b></div><div><small>Utilisation</small><b class="${e.util < 0.95 ? 'warn' : 'ok'}">${CL.util.pct(e.util, 0)}</b></div><div><small>Économie / mois</small><b>${eur(e.saving)}</b></div><div><small>Facture / mois</small><b>${eur(e.cost)}</b></div></div>`; };
  el.innerHTML = `<div class="game cl-g"><p class="cl-g-q">${esc(o.intro || `Voici le nombre d'instances utilisées chaque jour (30 jours). Une réservation coûte ${Math.round((1 - disc) * 100)} % du tarif à la demande, mais se paie <b>tous les jours</b>. Règle l'engagement pour maximiser l'économie.`)}</p><div class="cl-g-cm"></div><label class="cl-g-sl">Engagement (instances)<input type="range" min="0" max="${max}" value="${cur}" aria-label="Nombre d'instances engagées"></label><div class="cl-g-go"><button type="button" class="btn" data-ok>Valider mon engagement</button></div><div class="gfb" aria-live="polite"></div></div>`;
  draw();
  el.querySelector('input').addEventListener('input', e => { cur = +e.target.value; draw(); });
  el.addEventListener('click', e => { if (!e.target.matches('[data-ok]') || won) return; const e1 = ev(cur); if (e1.saving >= best * 0.97 && e1.util >= 0.95) { won = true; fb(el, true, `<b>Bien dimensionné</b> : ${eur(e1.saving)} d'économie par mois, utilisation ${CL.util.pct(e1.util, 0)}. L'optimum est à ${bc} instances : on couvre le socle qu'on utilise <b>tous</b> les jours, pas le pic.`); solve(); } else if (e1.util < 0.95) fb(el, false, `Utilisation de ${CL.util.pct(e1.util, 0)} : tu paies de la capacité vide les jours creux. Baisse l'engagement.`); else fb(el, false, `Économie de ${eur(e1.saving)} : tu laisses de l'argent sur la table. Le socle utilisé chaque jour est plus haut.`); });
};

// ===================================================================== 4. Contrôleur de tags
const REQ = ['env', 'owner', 'service', 'cost-center'];
const KIND = ['Conforme', 'Clé absente', 'Casse de la clé', 'Valeur invalide'];
function tagKind(t) {
  for (const k of REQ) { if (t[k] == null || t[k] === '') { const alt = Object.keys(t).find(x => x.toLowerCase() === k.toLowerCase() && x !== k); return alt ? 2 : 1; } if (CL.TAGVAL[k] && !CL.TAGVAL[k](t[k])) return 3; }
  return 0;
}
W.clTags = (el, o = {}, solve = () => {}) => {
  const items = o.items || [
    ['web-01', { env: 'prod', owner: 'sofiane.benali', service: 'boutique', 'cost-center': 'CC-100' }], ['etl-02', { Env: 'prod', owner: 'hugo.petit', service: 'data', 'cost-center': 'CC-400' }],
    ['tick-web-07', { env: 'prod', owner: 'lea.martin', service: 'billetterie', 'cost-center': 'CC200' }], ['dev-app-05', { env: 'dev', service: 'boutique', 'cost-center': 'CC-100' }],
    ['tick-worker-02', { env: 'production', owner: 'lea.martin', service: 'billetterie', 'cost-center': 'CC-200' }], ['sbx-bench', {}], ['db-billetterie', { env: 'prod', owner: 'lea.martin', service: 'billetterie', 'cost-center': 'CC-200' }],
  ];
  K.rounds(el, items.map(([n, t]) => ({ n, t, a: tagKind(t) })), (b, r, done) => {
    b.innerHTML = `<div class="cl-g"><p class="cl-g-q"><b>${esc(r.n)}</b> — politique : <code>${REQ.join('</code>, <code>')}</code> (clés en minuscules, valeurs valides).</p><div class="cl-g-tags">${Object.keys(r.t).length ? Object.keys(r.t).map(k => `<span class="cl-g-chip"><code>${esc(k)}</code>=${esc(r.t[k])}</span>`).join('') : '<span class="cl-g-chip none">aucun tag</span>'}</div><div class="cl-g-opts">${KIND.map((k, i) => `<button type="button" class="opt" data-j="${i}">${k}</button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === r.a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === r.a, `<div class="cl-g-why">${['Les quatre clés sont présentes et valides : rien à corriger.', 'Au moins une clé obligatoire est absente : la ressource n\'a pas de propriétaire ou de centre de coûts, son coût est non attribuable.', 'Les clés sont sensibles à la casse : « Env » n\'est pas « env ». L\'outil de refacturation ne verra pas ce tag.', 'La clé existe mais la valeur ne respecte pas le format (« CC200 » au lieu de « CC-200 », « production » au lieu de « prod »).'][r.a]}</div>`); });
  }, solve, o.intro || 'Pour chaque ressource, classe le problème de balisage.');
};

// ===================================================================== 5. Le chemin du Go
W.clEgress = (el, o = {}, solve = () => {}) => {
  const T = CL.TRANSFER; const R = o.rounds || [
    { q: 'Servir 6 To par mois de visuels de la boutique à des visiteurs sur Internet, avec beaucoup de redites.', gb: 6000, p: [5, 4, 6], a: 4, w: 'Un CDN met en cache : tarif plus bas et la 2ᵉ lecture ne ressort pas du cloud.' },
    { q: 'Répliquer chaque nuit 2 To de sauvegarde de Paris vers Francfort.', gb: 2000, p: [2, 3, 5], a: 3, w: 'Entre deux régions : 0,02 €/Go. Le passage par Internet serait quatre fois plus cher et moins sûr.' },
    { q: 'Deux serveurs de l\'application dans la même zone échangent 40 To par mois.', gb: 40000, p: [1, 2, 5], a: 1, w: 'Même zone, IP privée : gratuit. Une application bavarde se place dans la même zone ou ne parle pas en public.' },
    { q: 'Application répartie sur deux zones : 40 To par mois entre ses couches.', gb: 40000, p: [1, 2, 3], a: 2, w: 'Entre zones : 0,01 €/Go par sens. Ici 400 € par mois : à mesurer avant de répartir « par principe ».' },
    { q: 'Rapatrier 1 To de données depuis Internet vers un compartiment.', gb: 1000, p: [0, 5, 3], a: 0, w: 'L\'entrée est gratuite. Le piège est la sortie : qui entre peut coûter cher à ressortir.' },
  ];
  K.rounds(el, R, (b, r, done) => {
    b.innerHTML = `<div class="cl-g"><p class="cl-g-q">${esc(r.q)}</p><p class="cl-g-n">Volume : <b>${CL.util.num(r.gb)} Go</b> par mois. Quel chemin est le moins cher ?</p><div class="cl-g-opts">${r.p.map((p, j) => `<button type="button" class="opt" data-j="${j}"><span>${esc(T[p][0])}</span></button>`).join('')}</div></div>`;
    b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1; const j = +t.dataset.j; const win = r.p.indexOf(r.a); b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; x.insertAdjacentHTML('beforeend', `<b>${eur(CL.egressCost(r.gb, r.p[k]))}</b>`); if (k === win) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); done(j === win, `<div class="cl-g-why">${r.w}</div>`); });
  }, solve, o.intro || 'Le trafic entrant est gratuit, le trafic sortant ne l\'est pas. Choisis le chemin le moins cher pour chaque situation.');
};
})(typeof window !== 'undefined' ? window : globalThis);
