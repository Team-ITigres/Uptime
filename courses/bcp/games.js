/* Uptime · Continuité d'activité — mini-jeux propres au métier : lecture d'une grille d'impact (DMIA),
   chaînage des délais de reprise, arbitrage budgétaire des stratégies, élection VRRP et expiration des caches DNS. */
(function (G) {
'use strict';
const K = G.GAMEKIT || {};
const esc = K.esc || (s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c])));
const rounds = K.rounds;
const shuffle = K.shuffle || (a => a.slice());

// choix unique dans une manche : verrouille, colore, explique
function choose(b, a, w, done) {
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; b.dataset.lock = 1;
    const j = +t.dataset.j;
    b.querySelectorAll('[data-j]').forEach(x => { x.disabled = true; if (+x.dataset.j === a) x.classList.add('right'); else if (x === t) x.classList.add('wrong'); });
    done(j === a, w);
  });
}
const opt = (j, html, cls = '') => `<button type="button" class="opt ${cls}" data-j="${j}">${html}</button>`;

/* ------------------------------------------------------------------ 1. Lire une grille d'impact */
const HZ = ['1 h', '4 h', '24 h', '72 h', '1 sem.'];
const IMPACT_ROUNDS = [
  { p: 'Billetterie en ligne (entretien de Thomas)', g: [['Financier', [2, 3, 4, 4, 4]], ['Image', [2, 3, 3, 4, 4]], ['Juridique', [0, 1, 2, 3, 3]], ['Opérationnel', [1, 2, 3, 3, 4]]], a: 1, w: 'À 4 h, le critère financier atteint 3 (« Grave ») : c’est le premier horizon inacceptable. DMIA = 4 h, donc RTO ≤ 2 h selon la politique d’Aurora.' },
  { p: 'Contrôle d’accès au stade', g: [['Financier', [2, 3, 3, 3, 3]], ['Image', [3, 4, 4, 4, 4]], ['Juridique', [3, 3, 4, 4, 4]], ['Sécurité des personnes', [4, 4, 4, 4, 4]]], a: 0, w: 'Dès la première heure, la sécurité des personnes est critique (4) : DMIA = 1 h. Aucun site de secours raisonnable ne reprend en 30 min : il faut un mode dégradé.' },
  { p: 'Paie et virements', g: [['Financier', [0, 0, 1, 2, 3]], ['Image', [0, 0, 1, 2, 3]], ['Juridique', [0, 1, 2, 3, 4]], ['Opérationnel', [0, 0, 1, 2, 3]]], a: 3, w: 'Le juridique passe à 3 à 72 h (retard de salaire au-delà de trois jours ouvrés). DMIA = 72 h. Attention : cette DMIA ne vaut que pendant la fenêtre de paie ; une BIA sérieuse note la saisonnalité.' },
  { p: 'Règlement des fournisseurs', g: [['Financier', [0, 0, 1, 1, 2]], ['Image', [0, 0, 0, 1, 2]], ['Juridique', [0, 0, 1, 2, 3]], ['Opérationnel', [0, 0, 0, 1, 2]]], a: 4, w: 'Rien n’atteint 3 avant une semaine (pénalités contractuelles) : DMIA = 1 semaine, criticité 4. Un site froid suffit.' },
];
G.GAMES.bcImpact = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || IMPACT_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="rcard bc-g-card"><div class="rtitle"><b>${esc(r.p)}</b><span>0 négligeable · 3 grave · 4 critique</span></div><div class="bc-scroll"><table class="bc-g-grid"><thead><tr><th scope="col">Critère</th>${HZ.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${r.g.map(([c, v]) => `<tr><th scope="row">${esc(c)}</th>${v.map(n => `<td class="bc-lv${n}">${n}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="bc-g-q">Quelle est la DMIA ?</p><div class="bc-g-opts">${HZ.map((h, j) => opt(j, h)).join('')}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Repère le premier horizon où un critère atteint le niveau 3 « Grave ».');

/* ------------------------------------------------------------------ 2. Chaîner les délais de reprise */
const CHAIN_ROUNDS = [
  { p: 'La billetterie (RTO visé 2 h) a besoin de : la base répliquée (prête en 20 min), le DNS public (TTL de 24 h !), l’application au secours (30 min).', o: ['30 minutes : la plus longue des étapes techniques', 'Jusqu’à 24 h : les clients gardent l’ancienne adresse en cache', '2 h : c’est l’objectif fixé'], a: 1, w: 'Un processus reprend quand sa dépendance la plus lente est rétablie. Avec un TTL de 86 400 s, certains clients résolvent encore l’ancienne adresse pendant 24 h : le TTL fait partie du RTO.' },
  { p: 'Le contrôle d’accès (DMIA 1 h) dépend de la billetterie, dont le RTO est de 2 h.', o: ['Rien à faire : la billetterie revient en 2 h', 'Il faut un mode dégradé indépendant de la billetterie', 'Il faut réduire la DMIA du stade'], a: 1, w: 'La dépendance est plus lente que la cible : sans mode dégradé (lecteurs autonomes avec liste blanche exportée), le stade dépasse sa DMIA. On ne « réduit » pas une DMIA : elle découle des impacts.' },
  { p: 'La paie (RTO 36 h) est en SaaS. L’éditeur garantit 24 h. Les virements passent par la banque, dont le portail de secours est disponible en 4 h.', o: ['24 h : le délai de l’éditeur, le plus long des deux', '28 h : 24 h + 4 h', '36 h : le RTO cible'], a: 0, w: 'Les deux dépendances reprennent en parallèle : le délai réel est celui de la plus lente, 24 h, sous la cible de 36 h. On n’additionne que des étapes séquentielles.' },
  { p: 'La boutique repart en caisse hors ligne en 15 min, mais les tickets doivent être réintégrés dans l’ERP, lui-même en site froid (72 h).', o: ['La boutique a un RTO de 72 h', 'La boutique fonctionne en 15 min, la régularisation comptable suit en 72 h', 'Il faut un site chaud pour l’ERP'], a: 1, w: 'Le mode dégradé rend le service au client ; la ressaisie est un travail de rattrapage, à dimensionner (et à ne pas oublier). Le RTO du processus est celui du service rendu.' },
];
G.GAMES.bcChain = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || CHAIN_ROUNDS, (b, r, done) => {
  const order = shuffle(r.o.map((t, j) => [t, j]));
  b.innerHTML = `<div class="rcard bc-g-card"><p class="bc-g-q">${esc(r.p)}</p><div class="bc-g-opts bc-g-col">${order.map(([t, j]) => opt(j, esc(t))).join('')}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Le délai réel d’un processus est fixé par sa dépendance la plus lente.');

/* ------------------------------------------------------------------ 3. Arbitrage budgétaire */
const PROCS = [
  { id: 'billet', l: 'Billetterie', rto: 120, rpo: 15 },
  { id: 'acces', l: 'Contrôle d’accès', rto: 30, rpo: 15 },
  { id: 'paie', l: 'Paie (SaaS)', rto: 2160, rpo: 1440 },
  { id: 'mail', l: 'Messagerie', rto: 720, rpo: 240 },
];
const OPTS = {
  chaud: { l: 'Site chaud', rto: 15, rpo: 1, c: 140, ok: ['billet', 'acces', 'mail'] },
  tiede: { l: 'Site tiède', rto: 120, rpo: 5, c: 46, ok: ['billet', 'acces'] },
  cloud: { l: 'Cloud à la demande', rto: 480, rpo: 240, c: 18, ok: ['billet'] },
  degrade: { l: 'Mode dégradé', rto: 15, rpo: 15, c: 4, ok: ['acces', 'mail', 'paie'] },
  fourn: { l: 'Fournisseur + attestation', rto: 1440, rpo: 1440, c: 0, ok: ['paie'] },
  ms: { l: 'Confiance au fournisseur', rto: null, rpo: 240, c: 0, ok: ['mail'] },
};
G.GAMES.bcBudget = (el, o = {}, solve = () => {}) => {
  const budget = o.budget || 120; const pick = {}; let done = false;
  el.innerHTML = `<div class="bc-game"><p class="bc-g-intro">${esc(o.intro || 'Choisis une option par processus. Chaque option doit tenir le RTO et le RPO, et le total rester sous l’enveloppe annuelle.')}</p><div class="bc-g-board"></div><div class="bc-g-fb" role="status" aria-live="polite"></div></div>`;
  const board = el.querySelector('.bc-g-board'), fb = el.querySelector('.bc-g-fb');
  const fits = (p, k) => { const x = OPTS[k]; return x.rto != null && x.rto <= p.rto && x.rpo <= p.rpo; };
  function draw() {
    const total = Object.values(pick).reduce((s, k) => s + OPTS[k].c, 0);
    board.innerHTML = `<div class="bc-g-budget"><span>Total</span><b class="${total > budget ? 'bc-g-over' : ''}">${total} k€ / ${budget} k€</b></div>` + PROCS.map(p => `<div class="bc-g-row"><div class="bc-g-pl"><b>${esc(p.l)}</b><small>RTO ${p.rto >= 60 ? p.rto / 60 + ' h' : p.rto + ' min'} · RPO ${p.rpo >= 60 ? p.rpo / 60 + ' h' : p.rpo + ' min'}</small></div><div class="bc-g-chips">${Object.entries(OPTS).filter(([, x]) => x.ok.includes(p.id)).map(([k, x]) => `<button type="button" class="bc-g-chip${pick[p.id] === k ? ' bc-g-on' : ''}" data-p="${p.id}" data-k="${k}" aria-pressed="${pick[p.id] === k}"${done ? ' disabled' : ''}>${esc(x.l)}<small>${x.rto == null ? 'RTO non garanti' : 'RTO ' + (x.rto >= 60 ? x.rto / 60 + ' h' : x.rto + ' min')} · ${x.c} k€</small></button>`).join('')}</div></div>`).join('') +
      `<div class="bc-g-actions"><button type="button" class="bc-g-btn" data-check="1"${done ? ' disabled' : ''}>Soumettre au comité</button></div>`;
  }
  board.addEventListener('click', e => {
    const c = e.target.closest('[data-k]');
    if (c && !done) { pick[c.dataset.p] = c.dataset.k; fb.textContent = ''; draw(); board.querySelector(`[data-p="${c.dataset.p}"][data-k="${c.dataset.k}"]`)?.focus(); return; }
    if (!e.target.closest('[data-check]') || done) return;
    const missing = PROCS.filter(p => !pick[p.id]);
    if (missing.length) { fb.innerHTML = `<b>Incomplet.</b> Aucune option pour : ${missing.map(p => esc(p.l)).join(', ')}.`; fb.className = 'bc-g-fb bc-g-no'; return; }
    const bad = PROCS.filter(p => !fits(p, pick[p.id]));
    const total = Object.values(pick).reduce((s, k) => s + OPTS[k].c, 0);
    if (bad.length) { fb.innerHTML = `<b>Refusé.</b> ${bad.map(p => `${esc(p.l)} : ${esc(OPTS[pick[p.id]].l)} ne tient pas ${OPTS[pick[p.id]].rto == null ? '(aucun RTO garanti)' : 'la cible'}`).join(' · ')}.`; fb.className = 'bc-g-fb bc-g-no'; return; }
    if (total > budget) { fb.innerHTML = `<b>Refusé.</b> ${total} k€ dépassent l’enveloppe de ${budget} k€ : le site chaud est-il vraiment nécessaire ?`; fb.className = 'bc-g-fb bc-g-no'; return; }
    done = true; draw();
    fb.innerHTML = `<b>Approuvé à ${total} k€.</b> Chaque option tient sa cible. Le site tiède suffit à la billetterie (2 h), le stade et la messagerie passent en mode dégradé chiffré, la paie s’appuie sur l’éditeur avec une attestation de test : un contrat sans preuve n’est pas une stratégie.`;
    fb.className = 'bc-g-fb bc-g-ok'; solve();
  });
  draw();
};

/* ------------------------------------------------------------------ 4. Qui porte la VIP ? */
const VRRP_ROUNDS = [
  { n: [['web-sec01', 51, 100, 'nginx OK'], ['web-sec02', 52, 100, 'nginx OK']], a: 2, w: 'VRID différents : deux routeurs virtuels distincts, chacun seul dans son groupe, donc chacun maître. La VIP est portée deux fois : conflit ARP, sessions coupées au hasard.' },
  { n: [['web-sec01', 51, 150, 'nginx OK'], ['web-sec02', 51, 100, 'nginx OK']], a: 0, w: 'Même VRID, priorité la plus haute : web-sec01 est maître.' },
  { n: [['web-sec01', 51, 150, 'nginx arrêté (chk_nginx en échec)'], ['web-sec02', 51, 100, 'nginx OK']], a: 1, w: 'Un script suivi sans poids (weight) fait passer l’instance en FAULT : web-sec01 libère la VIP, web-sec02 la prend après environ trois intervalles d’annonce.' },
  { n: [['web-sec01', 51, 100, 'nginx OK'], ['web-sec02', 51, 100, 'nginx OK']], a: 1, w: 'À priorité égale, VRRP départage par la plus haute adresse IP principale : 10.60.20.12 l’emporte sur 10.60.20.11. Mieux vaut des priorités explicites.' },
  { n: [['web-sec01', 51, 150, 'nginx OK, revient après panne'], ['web-sec02', 51, 100, 'maître actuel, nopreempt']], a: 1, w: 'Avec nopreempt (et state BACKUP), le maître en place le reste même si un nœud plus prioritaire revient : on évite une seconde coupure. Sans nopreempt, web-sec01 reprendrait la VIP.' },
];
G.GAMES.bcVrrp = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || VRRP_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="rcard bc-g-card"><div class="bc-g-nodes">${r.n.map(([h, vrid, prio, st]) => `<div class="bc-g-node"><b>${esc(h)}</b><code>virtual_router_id ${vrid}</code><code>priority ${prio}</code><small>${esc(st)}</small></div>`).join('')}</div><p class="bc-g-q">Qui porte la VIP 10.60.20.10 ?</p><div class="bc-g-opts">${opt(0, 'web-sec01')}${opt(1, 'web-sec02')}${opt(2, 'Les deux')}${opt(3, 'Aucun')}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Même VRID = même routeur virtuel. Ensuite : santé, priorité, adresse IP, préemption.');

/* ------------------------------------------------------------------ 5. Quand les clients voient-ils la nouvelle adresse ? */
const TTL_ROUNDS = [
  { p: 'TTL 86 400 s. Un résolveur a interrogé l’enregistrement à 21 h 50. Tu changes l’adresse à 22 h 00.', o: ['22 h 00', '22 h 05', 'Le lendemain vers 21 h 50'], a: 2, w: 'Le résolveur garde la réponse pendant tout son TTL : jusqu’à 21 h 50 le lendemain. Baisser le TTL le jour J ne sert à rien pour ce qui est déjà en cache.' },
  { p: 'Mardi 10 h, tu baisses le TTL de 86 400 à 300 s. Mercredi 22 h, tu changes l’adresse.', o: ['Mercredi 22 h 05 au plus tard', 'Jeudi 10 h', 'Mercredi 22 h pile'], a: 0, w: 'Plus de 24 h se sont écoulées : toutes les anciennes réponses ont expiré. Au pire, un résolveur a mis en cache la réponse à 21 h 59 avec 300 s : il la rafraîchit à 22 h 04.' },
  { p: 'Le résolveur affiche un TTL restant de 210 s pour l’ancienne adresse. Combien de temps attendre avant de vérifier par le nom ?', o: ['300 s', '210 s', 'Aucune attente avec dig @ns1'], a: 1, w: 'Il reste 210 s de cache sur ce résolveur. Interroger directement ns1 montre la zone à jour, mais pas ce que voient les clients : la vérification de bout en bout passe par le résolveur.' },
  { p: 'Tu passes le TTL à 300 s en ajoutant l’enregistrement sans supprimer l’ancien (update add uniquement, nouvelle adresse).', o: ['La nouvelle adresse remplace l’ancienne', 'L’enregistrement contient désormais les deux adresses', 'La mise à jour est refusée'], a: 1, w: 'update add ajoute un enregistrement à l’ensemble : les clients reçoivent les deux adresses et tombent une fois sur deux sur le site sinistré. D’où le couple update delete … A puis update add.' },
];
G.GAMES.bcTtl = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || TTL_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="rcard bc-g-card"><div class="bc-g-dns"><code>billetterie.aurora-sport.fr. IN A</code></div><p class="bc-g-q">${esc(r.p)}</p><div class="bc-g-opts bc-g-col">${r.o.map((t, j) => opt(j, esc(t))).join('')}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Un résolveur garde une réponse pendant le TTL reçu, ni plus, ni moins.');

/* ------------------------------------------------------------------ 6. Lire les LSN avant de promouvoir */
const LSN_ROUNDS = [
  { p: 'Primaire : pg_current_wal_lsn() = 2A/5C0271D0. Réplique : pg_last_wal_replay_lsn() = 2A/5C0271D0.', o: ['Aucune perte si on promeut maintenant', 'Il manque 0x271D0 octets', 'Impossible de conclure sans pg_controldata'], a: 0, w: 'Même position : la réplique a rejoué tout ce que le primaire a écrit. Si le primaire est gelé et arrêté proprement ensuite, le RPO est nul.' },
  { p: 'Primaire injoignable. Réplique : receive 2A/6D0012F8, replay 2A/6D000A10.', o: ['Promouvoir tout de suite perd ce qui est reçu mais pas rejoué', 'La promotion rejoue d’abord tout ce qui a été reçu', 'Il faut attendre le retour du primaire'], a: 1, w: 'Avant de quitter la récupération, PostgreSQL rejoue tout le WAL reçu. Ce qui est perdu, c’est ce que le primaire avait écrit et jamais envoyé : on le mesure côté métier (dernière vente, relevé du PSP).' },
  { p: 'pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) = 16777216 sur le primaire.', o: ['16 Mo de WAL pas encore rejoués par la réplique', '16 transactions perdues', '16 secondes de retard'], a: 0, w: 'pg_wal_lsn_diff renvoie un écart en octets : ici un segment de 16 Mo. Le retard en temps se lit avec replay_lag ou now() - pg_last_xact_replay_timestamp().' },
];
G.GAMES.bcLsn = (el, o = {}, solve = () => {}) => rounds(el, o.rounds || LSN_ROUNDS, (b, r, done) => {
  b.innerHTML = `<div class="rcard bc-g-card"><pre class="bc-g-pre">${esc(r.p)}</pre><div class="bc-g-opts bc-g-col">${r.o.map((t, j) => opt(j, esc(t))).join('')}</div></div>`;
  choose(b, r.a, r.w, done);
}, solve, 'Un LSN est une position en octets dans le journal (WAL).');
})(typeof window !== 'undefined' ? window : globalThis);
