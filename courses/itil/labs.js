/* Uptime · ITIL concret — missions (window.LABS). Console : solutionSteps + solve(L, api). */
(function (G) {
'use strict';
const X = G.ITSM, Q = X.q, M = X.mk; const { at, atN, D } = X.util;
const act = (L, op, a) => X.act(L, op, a);
const inc = (L, f) => M.inc(L, Object.assign({ by: f.caller || 'lm', hist: [{ t: f.opened, f: 'state', v: f.state || 'Nouveau', by: f.caller || 'lm' }] }, f));
const I = (L, n) => Q.inc(L, n) || {};
const comments = (i, kind, by) => (i.notes || []).filter(n => n.kind === kind && (!by || n.by === by));
const holdSeen = (i, reason) => i.hist.some(h => h.f === 'hold' && h.v === reason);
const OPEN = i => Q.open(i);

// ---------------------------------------------------------------- scripts (événements conditionnels)
// Mission 2 : Claire répond quand on lui pose une question visible, puis confirme quand on lui donne la procédure.
X.SCRIPTS.m2 = (L) => {
  const i = Q.inc(L, 'INC0012001'); const s = L.sx.m2 = L.sx.m2 || {}; if (!i) return;
  const myComments = comments(i, 'comment', L.me);
  if (!s.q && myComments.length) { s.q = L.now; L.sched.push({ at: L.now + 20, kind: 'reply', inc: i.id, text: 'J\'ai fait une capture : après « Authentication failed », la fenêtre Microsoft affiche « Your password has expired ». Je suis chez moi, je n\'ai pas d\'autre message.' }); }
  const r1 = (i.notes.find(n => n.kind === 'comment' && n.by === 'cd' && /expired/.test(n.text)) || {}).t;
  if (r1 != null && !s.proc && i.kb.includes('KB0010042') && myComments.some(n => n.t >= r1)) { s.proc = L.now; L.sched.push({ at: L.now + 15, kind: 'reply', inc: i.id, text: 'C\'est bon : j\'ai changé mon mot de passe sur la page de réinitialisation et GlobalProtect se connecte. Merci beaucoup !' }); }
};
// Mission 3 : la panne Wi-Fi génère de nouveaux appels tant qu'elle dure.
const WIFI_LATE = [
  [18, 50, 'lr', 'Guichet 3 : les scanners de billets sont hors ligne', 'Sur place'],
  [19, 2, 'vb', 'Tourniquets porte B : aucun billet ne passe, file d\'attente qui grossit', 'Téléphone'],
  [19, 14, 'cp', 'Loges partenaires : plus de Wi-Fi, les invités se plaignent', 'Téléphone'],
];
X.SCRIPTS.m3 = (L) => {
  const s = L.sx.m3 = L.sx.m3 || { n: 0 };
  while (L.faults.vlan40 && s.n < WIFI_LATE.length) { const [h, m, caller, short, ch] = WIFI_LATE[s.n]; const t = at(12, h, m); if (L.now < t) break; const i = inc(L, { opened: t, caller, short, channel: ch, cat: 'Réseau', sub: 'Wi-Fi', svc: 'SVC-WIFI-STADE', ci: 'SVC-WIFI-STADE', impact: 2, urgency: 1 }); i.tag = 'wifi'; X.log(L, 'inc', `Nouvel incident ${i.num} : ${short}`, i.id); s.n++; }
};
X.FAULT_RESTORE.vlan40 = (L) => { X.raise(L, { host: 'WLC-01', service: 'Clients AURORA-STADE', state: 'OK', output: 'OK - 1 412 clients associés sur AURORA-STADE (VLAN 40), 162/162 AP', ci: 'WLC-01' }); L.events.filter(e => e.ci === 'WLC-01' && e.state !== 'OK').forEach(e => { e.cleared = L.now; }); };

// ---------------------------------------------------------------- mission 1
const M1 = {
  'INC0012002': { i: 3, u: 1, g: 'SD' }, 'INC0012005': { i: 2, u: 2, g: 'NET' }, 'INC0012006': { i: 2, u: 2, g: 'APP' },
  'INC0012007': { i: 2, u: 1, g: 'APP' }, 'INC0012008': { i: 3, u: 3, g: 'SYS' }, 'INC0012009': { i: 3, u: 2, g: 'IAM' },
};
const boutLinked = L => { const a = I(L, 'INC0012001'), b = I(L, 'INC0012003'); return (a.parent === b.id && !b.parent) || (b.parent === a.id && !a.parent); };
const boutParent = L => { const a = I(L, 'INC0012001'), b = I(L, 'INC0012003'); return a.parent === b.id ? b : a; };

// ---------------------------------------------------------------- mission 4
const DHCP_OPTS = [
  'Commutateur SW-ACC-ADM2 défectueux (ports qui tombent)',
  'Étendue DHCP du VLAN 20 saturée : /24 trop petit depuis l\'arrivée des téléphones IP et des invités, baux de 8 jours',
  'Mises à jour Windows qui réinitialisent la carte réseau',
  'Câblage du 2e étage endommagé',
];
const dhcpIncs = L => L.incs.filter(i => i.dhcp);
const prbDhcp = L => L.prbs.find(p => dhcpIncs(L).filter(i => i.problem === p.id).length >= 6);

// ---------------------------------------------------------------- mission 5 et 6
const fwChange = L => L.chgs.find(c => c.type === 'normal' && ['FW-HA', 'FW-PA-01', 'FW-PA-02'].includes(c.ci) && c.state !== 'Annulé' && !/^CHG00303/.test(c.num));
const coreChange = L => L.chgs.find(c => c.type === 'normal' && c.ci === 'SW-CORE-01' && c.state !== 'Annulé' && c.num !== 'CHG0030405');
const M6_EXPECTED = ['SVC-BILLET', 'SVC-BOUT', 'SVC-LAN', 'SVC-PAIE', 'SVC-TEL', 'SVC-VIDEO', 'SVC-WIFI-BUR', 'SVC-WIFI-STADE'];
const sameSet = (a, b) => a.length === b.length && a.slice().sort().join() === b.slice().sort().join();
const inFreeze = (L, c) => L.blackouts.some(b => c.start < b.end && c.end > b.start && b.scope === 'Tout le SI');

// ---------------------------------------------------------------- mission 8
const STORM = ['INC0012101', 'INC0012102', 'INC0012103', 'INC0012104', 'INC0012105', 'INC0012106'];
const stormOpenRoots = L => STORM.map(n => I(L, n)).filter(i => i.id && OPEN(i) && !i.parent && i.resCode !== 'Doublon');

G.LABS = [
// ======================================================================= 1
{ id: 'itil-1', n: 1, title: 'La file du lundi matin', level: 'Fondation', mins: 15, tag: 'Tri, priorités, affectation', routers: {},
  console: { start: 'list/inc/unassigned' },
  setup: (L) => {
    L.now = at(7, 8, 30);
    const T = [
      ['INC0012001', 'centreon', 'Supervision (Centreon)', 'SW-ACC-BOUT - Ping : CRITICAL', 'CRITICAL - 10.10.0.41 : rta nan, lost 100 %. Hôte injoignable depuis 07:39.', 'Réseau', 'Connectivité', 'SW-ACC-BOUT', '', 7, 41],
      ['INC0012002', 'pl', 'Téléphone', 'Mot de passe expiré : impossible d\'ouvrir ma session', 'Windows me demande de changer mon mot de passe mais refuse le nouveau. J\'ai une réunion avec un fournisseur à 9 h 30 sur ce PC.', 'Identité et accès', 'Mot de passe', '', '', 7, 55],
      ['INC0012003', 'sl', 'Téléphone', 'Les caisses de la boutique ne passent plus les paiements par carte', 'Les 4 caisses affichent « serveur de paiement injoignable ». La boutique ouvre à 10 h, il y a une vente de maillots ce matin.', 'Matériel', 'Terminal de paiement', 'SVC-BOUT', 'SVC-BOUT', 8, 2],
      ['INC0012004', 'ef', 'Portail libre-service', 'Je voudrais un deuxième écran', 'Bonjour, pour le montage des vidéos de match, un deuxième écran me ferait gagner beaucoup de temps. Merci !', 'Matériel', 'Poste de travail', '', '', 8, 6],
      ['INC0012005', 'jg', 'Téléphone', 'Wi-Fi très lent au 2e étage depuis ce matin', 'Toute l\'aile RH est concernée. On se rabat sur les câbles réseau mais il n\'y en a pas pour tout le monde.', 'Réseau', 'Wi-Fi', 'SVC-WIFI-BUR', 'SVC-WIFI-BUR', 8, 11],
      ['INC0012006', 'ar', 'E-mail', 'Billetterie : l\'impression des badges stadiers plante', 'Le logiciel de billetterie se ferme quand on lance l\'impression des badges. Les badges doivent partir chez l\'imprimeur avant 17 h aujourd\'hui pour le match de samedi.', 'Logiciel', 'Application métier', 'SVC-BILLET', 'APP-BILLET', 8, 14],
      ['INC0012007', 'ab', 'Téléphone', 'Logiciel de paie inaccessible pour tout le service RH', 'Erreur « connexion à la base impossible » pour les 6 gestionnaires. Le fichier de virements de la paie doit partir à la banque avant 10 h.', 'Logiciel', 'Application métier', 'SVC-PAIE', 'APP-PAIE', 8, 19],
      ['INC0012008', 'centreon', 'Supervision (Centreon)', 'SRV-BILLET01 - Disk C: : WARNING', 'WARNING - C:\\ 92 % utilisé (184 Go / 200 Go). Croissance constatée : environ 1 % par jour.', 'Matériel', 'Serveur', 'SVC-BILLET', 'SRV-BILLET01', 8, 22],
      ['INC0012009', 'gb', 'Téléphone', 'Mon iPhone ne reçoit plus les mails depuis hier soir', 'Outlook fonctionne sur mon PC, mais je suis en déplacement toute la journée chez un partenaire et je ne vois rien sur mon téléphone.', 'Messagerie', 'Mobile', 'SVC-MAIL', 'M365', 8, 25],
    ];
    for (const [num, caller, channel, short, desc, cat, sub, svc, ci, h, m] of T) { const i = inc(L, { num, caller, channel, short, desc, cat, sub, svc, ci, opened: at(7, h, m), impact: 3, urgency: 3 }); if (caller === 'gb') i.vip = 1; }
    L.seq.inc = 12010;
    X.raise(L, { t: at(7, 7, 39), host: 'SW-ACC-BOUT', service: 'Ping', state: 'CRITICAL', output: 'CRITICAL - 10.10.0.41 : rta nan, lost 100 %', ci: 'SW-ACC-BOUT', inc: 'INC0012001', ack: true });
    X.raise(L, { t: at(7, 8, 21), host: 'SRV-BILLET01', service: 'Disk C:', state: 'WARNING', output: 'WARNING - C:\\ 92 % utilisé', ci: 'SRV-BILLET01', inc: 'INC0012008', ack: true });
  },
  brief: `<p>Lundi 7 décembre, 8 h 30. Léa est en formation, Hugo arrive à 10 h : c'est toi qui fais le <b>tri</b> de la file. Neuf tickets attendent, tous à la priorité par défaut (impact 3, urgence 3 → <b>5 - Planification</b>).</p>
  <ul><li>Fixe l'<b>impact</b> et l'<b>urgence</b> de chacun selon le guide <b>KB0010001</b> : la priorité se calcule toute seule.</li><li>Choisis le bon <b>groupe d'affectation</b> (guide KB0010002). Pas besoin de nommer une personne.</li><li>Deux tickets parlent de la même panne : rattache l'un à l'autre (parent / enfant).</li><li>Ce qui n'est pas un incident ne reste pas un incident.</li></ul>`,
  objectives: [
    { t: 'Les deux tickets de la boutique sont rattachés (un parent, un enfant)', c: L => boutLinked(L) },
    { t: 'L\'incident parent de la boutique : priorité 2 - Haute, groupe Réseau et sécurité', c: L => boutLinked(L) && boutParent(L).priority === 2 && boutParent(L).group === 'NET' },
    { t: 'La demande d\'écran est convertie en demande de service', c: L => { const i = I(L, 'INC0012004'); return !!i.ritm && i.state === 'Annulé' && !!Q.ritm(L, i.ritm); } },
    { t: 'Les six autres tickets ont le bon groupe d\'affectation', c: L => Object.entries(M1).every(([n, e]) => I(L, n).group === e.g) },
    { t: 'Les six autres tickets ont le bon impact et la bonne urgence (donc la bonne priorité)', c: L => Object.entries(M1).every(([n, e]) => { const i = I(L, n); return i.impact === e.i && i.urgency === e.u; }) },
  ],
  hints: ['Ouvre <b>Connaissances</b> &gt; KB0010001 : impact = combien de personnes ou quel service ; urgence = combien de temps on peut attendre. Le statut VIP ne change pas la priorité.', 'Le ticket Centreon sur <b>SW-ACC-BOUT</b> et l\'appel de la boutique décrivent la même panne : ouvre l\'un, champ <b>Incident parent</b> = l\'autre, puis Enregistrer. Le parent porte la priorité et l\'affectation.', 'Le deuxième écran est une <b>demande</b> : sur le ticket, menu <b>⋯ &gt; Créer une demande</b>, article « Écran supplémentaire ».', 'Paie avant 10 h : service entier (impact 2) et échéance &lt; 2 h (urgence 1). Badges avant 17 h : urgence 2. Disque à 92 % qui grossit de 1 %/jour : alerte préventive, rien ne presse. iPhone du DG : une personne, gêné mais Outlook marche sur PC.'],
  solutionSteps: ['INC0012003 (boutique) : Incident parent = INC0012001. INC0012001 : impact 2, urgence 1 → P2, groupe Réseau et sécurité.', 'INC0012004 : ⋯ &gt; Créer une demande &gt; Écran supplémentaire.', 'INC0012002 : 3/1 → P3, Service Desk. INC0012005 : 2/2 → P3, Réseau et sécurité. INC0012006 : 2/2 → P3, Applications métier.', 'INC0012007 : 2/1 → P2, Applications métier. INC0012008 : 3/3 → P5, Systèmes et virtualisation. INC0012009 : 3/2 → P4, Identité et messagerie.'],
  solve: (L) => {
    act(L, 'inc.update', { id: 'INC0012003', patch: { parent: 'INC0012001', group: 'NET' } });
    act(L, 'inc.update', { id: 'INC0012001', patch: { impact: 2, urgency: 1, group: 'NET' } });
    act(L, 'inc.toRequest', { id: 'INC0012004', item: 'ecran' });
    for (const [n, e] of Object.entries(M1)) act(L, 'inc.update', { id: n, patch: { impact: e.i, urgency: e.u, group: e.g } });
  } },
// ======================================================================= 2
{ id: 'itil-2', n: 2, title: 'Un incident de bout en bout', level: 'Fondation', mins: 15, tag: 'Cycle de vie et SLA', routers: {},
  console: { start: 'inc/INC0012001' },
  setup: (L) => {
    L.now = at(7, 9, 12); L.scripts.push('m2');
    const i = inc(L, { num: 'INC0012001', caller: 'cd', channel: 'Téléphone', opened: at(7, 9, 5), short: 'GlobalProtect : « Authentication failed » en télétravail', desc: 'Appel pris par Léa. Mme Dubois est en télétravail : GlobalProtect refuse la connexion avec « Authentication failed » depuis ce matin. Elle doit valider les virements fournisseurs avant 12 h.', cat: 'Réseau', sub: 'Pare-feu / VPN', svc: 'SVC-VPN', ci: 'FW-HA', impact: 3, urgency: 1, group: 'NET', by: 'lm' });
    i.vip = 1; i.notes.push({ t: at(7, 9, 6), by: 'lm', kind: 'work', text: 'GlobalProtect = pare-feu, j\'affecte au réseau.' });
    L.seq.inc = 12002;
  },
  brief: `<p>Lundi 7 décembre, 9 h 12. Léa a affecté au réseau l'appel de <b>Claire Dubois</b>, directrice financière, en télétravail : GlobalProtect affiche « Authentication failed », et elle doit valider les virements avant midi.</p>
  <p>Mène cet incident <b>de bout en bout</b> en respectant les SLA : prise en charge, échange avec l'appelante, diagnostic, résolution. Le chronomètre tourne avec l'horloge simulée (bouton <b>Horloge</b> en haut).</p>
  <ul><li>Ce que tu écris à Claire va dans un <b>commentaire visible</b> ; ce que tu écris pour l'équipe va dans une <b>note de travail</b>.</li><li>Quand tu attends une réponse de sa part, le SLA de résolution peut être <b>suspendu</b>.</li></ul>`,
  objectives: [
    { t: 'Pris en charge par toi avant l\'échéance du SLA de prise en charge', c: L => { const i = I(L, 'INC0012001'); return i.assignee === 'ql' && X.sla(L, i).resp.state === 'Atteint'; } },
    { t: 'Question posée à Claire en commentaire visible, ticket mis « En attente - Attente de l\'appelant »', c: L => { const i = I(L, 'INC0012001'); return comments(i, 'comment', 'ql').length > 0 && holdSeen(i, 'Attente de l\'appelant'); } },
    { t: 'Diagnostic consigné en note de travail, article KB0010042 joint', c: L => { const i = I(L, 'INC0012001'); const r1 = (i.notes.find(n => n.by === 'cd') || {}).t; return r1 != null && i.notes.some(n => n.kind === 'work' && n.by === 'ql' && n.t >= r1 && !/^Article de connaissance/.test(n.text)) && i.kb.includes('KB0010042'); } },
    { t: 'Recatégorisé « Identité et accès » et réaffecté au groupe Identité et messagerie', c: L => { const i = I(L, 'INC0012001'); return i.cat === 'Identité et accès' && i.group === 'IAM'; } },
    { t: 'Résolu (définitivement) après la confirmation de Claire, avec des notes de résolution', c: L => { const i = I(L, 'INC0012001'); const ok = i.notes.find(n => n.by === 'cd' && /C'est bon/.test(n.text)); return ['Résolu', 'Clos'].includes(i.state) && /définitivement/.test(i.resCode) && !!ok && i.resolvedAt >= ok.t && String(i.resNotes).trim().length >= 15; } },
    { t: 'SLA de résolution respecté', c: L => { const i = I(L, 'INC0012001'); return i.resolvedAt != null && X.sla(L, i).res.state === 'Atteint'; } },
  ],
  hints: ['Sur le ticket : <b>Prendre en charge</b> (te l\'affecte et passe en En cours). Tu es membre de Réseau et sécurité ET d\'Identité et messagerie.', 'Coche <b>Commentaire visible par le client</b> au-dessus de la zone de saisie pour écrire à Claire, puis passe l\'état à <b>En attente</b>, raison <b>Attente de l\'appelant</b>, Enregistrer. Avance l\'horloge pour recevoir sa réponse.', '« Your password has expired » : ce n\'est pas le pare-feu. Cherche dans <b>Connaissances</b> (onglet du ticket « Connaissances » ou recherche « expiré »), joins KB0010042, écris ton diagnostic en note de travail.', 'Envoie la procédure à Claire en commentaire visible, recatégorise (Identité et accès / Mot de passe) et réaffecte à Identité et messagerie, avance l\'horloge, puis <b>Résoudre</b> : « Résolu à distance (définitivement) ».'],
  solutionSteps: ['Prendre en charge.', 'Commentaire visible : « Pouvez-vous me dire le message exact affiché ? » ; État En attente, raison Attente de l\'appelant ; Enregistrer ; avancer l\'horloge de 30 min.', 'Note de travail : « Mot de passe expiré : pas un problème VPN. » ; joindre KB0010042 ; catégorie Identité et accès / Mot de passe ; groupe Identité et messagerie, affecté à toi.', 'Commentaire visible avec la procédure aka.ms/sspr ; avancer l\'horloge de 30 min ; Résoudre : Résolu à distance (définitivement) + notes.'],
  solve: (L) => {
    act(L, 'inc.take', { id: 'INC0012001' });
    act(L, 'inc.note', { id: 'INC0012001', kind: 'comment', text: 'Bonjour Madame Dubois, pouvez-vous me donner le message exact affiché après « Authentication failed » ?' });
    act(L, 'inc.update', { id: 'INC0012001', patch: { state: 'En attente', hold: 'Attente de l\'appelant' } });
    act(L, 'clock.advance', { min: 30 });
    act(L, 'inc.note', { id: 'INC0012001', kind: 'work', text: 'Message « Your password has expired » : mot de passe expiré, pas un problème de pare-feu. Procédure SSPR.' });
    act(L, 'inc.kb', { id: 'INC0012001', kb: 'KB0010042' });
    act(L, 'inc.update', { id: 'INC0012001', patch: { cat: 'Identité et accès', sub: 'Mot de passe', group: 'IAM', assignee: 'ql', state: 'En cours' } });
    act(L, 'inc.note', { id: 'INC0012001', kind: 'comment', text: 'Votre mot de passe a expiré. Changez-le sur https://aka.ms/sspr puis reconnectez GlobalProtect avec le nouveau mot de passe.' });
    act(L, 'clock.advance', { min: 30 });
    act(L, 'inc.resolve', { id: 'INC0012001', code: 'Résolu à distance (définitivement)', notes: 'Mot de passe expiré en télétravail : changement via SSPR (KB0010042), connexion GlobalProtect confirmée par l\'utilisatrice.' });
  } },
// ======================================================================= 3
{ id: 'itil-3', n: 3, title: 'Le Wi-Fi tombe dans tout le stade', level: 'Intermédiaire', mins: 25, tag: 'Incident majeur', routers: {},
  console: { start: 'list/inc/open' },
  setup: (L) => {
    L.now = at(12, 18, 40); L.flags.actCost = 1; L.faults.vlan40 = true; L.scripts.push('m3');
    const c = M.chg(L, { num: 'CHG0030412', type: 'standard', tpl: 'tpl-vlan', state: 'Revue', short: 'Nettoyage des VLAN inutilisés sur le trunk SW-CORE-01 ↔ WLC-01', ci: 'SW-CORE-01', group: 'NET', assignee: 'sb', by: 'sb', opened: at(11, 15, 10), start: at(11, 17, 30), end: at(11, 17, 45), implAt: at(11, 17, 32), risk: 'Faible',
      plan: 'switchport trunk allowed vlan remove 40,41 sur Te1/1/2 (SW-CORE-01), VLAN sans client depuis 2 semaines.', back: 'switchport trunk allowed vlan add 40,41 sur SW-CORE-01 Te1/1/2 ; vérifier les clients sur WLC-01.', test: 'Ping de WLC-01, Wi-Fi bureaux OK.', approvals: [{ who: 'modèle', state: 'Pré-approuvé', why: 'Modèle « Affectation d\'un VLAN à un port d\'accès »' }] });
    c.fault = 'vlan40'; c.notes.push({ t: at(11, 17, 46), by: 'sb', kind: 'work', text: 'Fait. Wi-Fi bureaux testé OK.' });
    X.raise(L, { t: at(12, 18, 29), host: 'WLC-01', service: 'Clients AURORA-STADE', state: 'CRITICAL', output: 'CRITICAL - 0 client associé sur AURORA-STADE (VLAN 40) ; 162/162 AP joignables', ci: 'WLC-01' });
    X.raise(L, { t: at(12, 18, 29), host: 'WLC-01', service: 'Interface VLAN 40', state: 'CRITICAL', output: 'CRITICAL - Vlan40 : down (line protocol down)', ci: 'WLC-01' });
    const base = { cat: 'Réseau', sub: 'Wi-Fi', svc: 'SVC-WIFI-STADE', ci: 'SVC-WIFI-STADE' };
    const T = [
      ['INC0012201', 'centreon', 'Supervision (Centreon)', 'WLC-01 - Clients AURORA-STADE : CRITICAL', 'CRITICAL - 0 client associé sur AURORA-STADE (VLAN 40) ; 162/162 AP joignables', 18, 30, { ci: 'WLC-01', svc: 'SVC-WIFI-STADE', impact: 3, urgency: 2, group: 'NET' }],
      ['INC0012202', 'ic', 'Téléphone', 'Plus de Wi-Fi opérations dans tout le stade', 'Les tablettes des stadiers et les talkies IP ne se connectent plus nulle part. Ouverture des portes à 19 h 15.', 18, 33, { impact: 2, urgency: 1 }],
      ['INC0012203', 'ar', 'Téléphone', 'Les scanners des tourniquets ne valident plus les billets', 'Tous les scanners Wi-Fi des portes affichent « réseau indisponible ». 38 000 spectateurs attendus, coup d\'envoi 20 h 45.', 18, 35, { impact: 2, urgency: 1 }],
      ['INC0012204', 'mb', 'Téléphone', 'Tablettes de la sûreté hors ligne', 'Le PC sûreté ne reçoit plus les remontées des tablettes.', 18, 36, { impact: 2, urgency: 1 }],
      ['INC0012205', 'rd', 'E-mail', 'Tribune presse : plus de Wi-Fi pour les journalistes', '', 18, 38, { impact: 2, urgency: 2 }],
    ];
    for (const [num, caller, channel, short, desc, h, m, ex] of T) { const i = inc(L, Object.assign({ num, caller, channel, short, desc, opened: at(12, h, m) }, base, ex)); i.tag = 'wifi'; }
    L.events.forEach(e => { if (e.ci === 'WLC-01') { e.inc = 'INC0012201'; e.ack = true; } });
    inc(L, { num: 'INC0012206', caller: 'lr', channel: 'Téléphone', opened: at(12, 18, 39), short: 'Imprimante du guichet 2 : bourrage papier', cat: 'Matériel', sub: 'Imprimante', impact: 3, urgency: 2, svc: '', ci: '' });
    L.seq.inc = 12207;
  },
  brief: `<p>Samedi 12 décembre, <b>18 h 40</b>. Match Aurora – Lyon, coup d'envoi <b>20 h 45</b>, ouverture des portes à 19 h 15. Tu es d'astreinte et <b>gestionnaire des incidents majeurs</b>. Les appels tombent : plus de Wi-Fi dans le stade, les scanners des tourniquets sont hors ligne.</p>
  <ul><li>Déclare et pilote l'<b>incident majeur</b> : un parent, tous les appels rattachés, un <b>pont de crise</b> avec les bonnes équipes.</li><li><b>Communique</b> tôt (direction et utilisateurs) et tiens la <b>page de statut</b> à jour.</li><li>Trouve la cause, rétablis le service <b>avant le coup d'envoi</b>, clôture proprement et mène la <b>revue post-incident</b>.</li></ul>
  <p>Chaque action prend une minute : l'horloge avance toute seule.</p>`,
  objectives: [
    { t: 'Un incident Wi-Fi stade est accepté comme incident majeur (P1)', c: L => L.incs.some(i => i.tag === 'wifi' && i.major === 'accepted' && i.priority === 1) },
    { t: 'Tous les autres appels Wi-Fi stade lui sont rattachés (et pas l\'imprimante)', c: L => { const p = L.incs.find(i => i.tag === 'wifi' && i.major === 'accepted'); return !!p && L.incs.filter(i => i.tag === 'wifi' && i.id !== p.id).every(i => i.parent === p.id) && I(L, 'INC0012206').parent !== p.id; } },
    { t: 'Pont de crise : Réseau et sécurité, Prestataire Wi-Fi et Applications métier', c: L => { const p = L.incs.find(i => i.tag === 'wifi' && i.major === 'accepted'); return !!p && !!p.bridge && ['NET', 'WIFI', 'APP'].every(g => p.bridge.groups.includes(g)); } },
    { t: 'Dans les 15 min : communication initiale à la direction et aux utilisateurs, page de statut à jour', c: L => { const p = L.incs.find(i => i.tag === 'wifi' && i.major === 'accepted'); if (!p) return false; const c = p.comms.find(x => x.kind === 'Initiale' && x.aud.includes('Direction') && x.aud.includes('Utilisateurs concernés')); const st = (L.log.find(l => l.op === 'status' && l.ref === 'SVC-WIFI-STADE' && /Interruption|Dégradé/.test(l.msg)) || {}).t; return !!c && c.t - p.majorAt <= 15 && st != null && st - p.majorAt <= 15; } },
    { t: 'Cause trouvée : lié au changement CHG0030412, retour arrière exécuté avant 20 h 45', c: L => { const p = L.incs.find(i => i.tag === 'wifi' && i.major === 'accepted'); const c = Q.chg(L, 'CHG0030412'); const t = (c.hist.find(h => h.f === 'backout') || {}).t; return !!p && p.causedBy === 'CHG0030412' && c.backedOut && t <= at(12, 20, 45); } },
    { t: 'Incident majeur résolu avec ses enfants, communication de résolution, statut Opérationnel', c: L => { const p = L.incs.find(i => i.tag === 'wifi' && i.major === 'accepted'); return !!p && ['Résolu', 'Clos'].includes(p.state) && L.incs.filter(i => i.tag === 'wifi').every(i => !OPEN(i)) && p.comms.some(x => x.kind === 'Résolution') && (L.svcStatus['SVC-WIFI-STADE'] || {}).status === 'Opérationnel'; } },
    { t: 'Revue post-incident terminée (cause et actions d\'amélioration)', c: L => { const p = L.incs.find(i => i.tag === 'wifi' && i.major === 'accepted'); return !!p && !!p.pir && p.pir.done; } },
  ],
  hints: ['Ouvre l\'incident Centreon INC0012201 (ou un appel), menu <b>⋯ &gt; Proposer comme incident majeur</b>, puis <b>Accepter</b> dans l\'onglet Incident majeur. Rattache chaque appel Wi-Fi via <b>Incidents enfants &gt; Ajouter</b>.', 'Onglet <b>Incident majeur</b> : Ouvrir le pont (Réseau et sécurité, Prestataire Wi-Fi, Applications métier), puis Communication « Initiale » pour Direction + Utilisateurs concernés. Menu <b>Page de statut</b> : Wi-Fi Stade = Interruption.', '162 bornes joignables mais 0 client et l\'interface VLAN 40 down : regarde <b>CMDB &gt; WLC-01 &gt; Changements récents</b>. Quelqu\'un a « nettoyé » les VLAN du trunk hier.', 'Sur l\'incident : champ <b>Causé par le changement</b> = CHG0030412. Sur CHG0030412 : <b>Exécuter le retour arrière</b>. Puis Résoudre le parent (les enfants suivent), communication « Résolution », statut Opérationnel, et l\'onglet <b>Revue post-incident</b>.'],
  solutionSteps: ['INC0012201 : Proposer comme incident majeur, Accepter ; rattacher INC0012202 à 0205 (et ceux qui arrivent) comme enfants.', 'Pont : Réseau et sécurité, Prestataire Wi-Fi, Applications métier. Communication Initiale (Direction, Utilisateurs concernés, Équipes IT). Page de statut : Wi-Fi Stade = Interruption.', 'Causé par le changement : CHG0030412 ; sur le changement, Exécuter le retour arrière.', 'Résoudre INC0012201 (Résolu (définitivement)), Communication Résolution, statut Opérationnel, Revue post-incident (chronologie, cause, actions) terminée.'],
  solve: (L) => {
    act(L, 'inc.major.propose', { id: 'INC0012201', why: 'Wi-Fi stade indisponible, scanners hors ligne' }); act(L, 'inc.major.accept', { id: 'INC0012201' });
    act(L, 'inc.comm', { id: 'INC0012201', aud: ['Direction', 'Utilisateurs concernés', 'Équipes IT'], kind: 'Initiale', text: 'Wi-Fi du stade indisponible depuis 18 h 30, scanners des tourniquets hors ligne. Équipes mobilisées, prochain point à 19 h 10. Contrôle manuel des billets en secours.', next: 30 });
    act(L, 'svc.status', { ci: 'SVC-WIFI-STADE', status: 'Interruption', msg: 'Wi-Fi indisponible dans le stade, intervention en cours.' });
    act(L, 'inc.bridge', { id: 'INC0012201', groups: ['NET', 'WIFI', 'APP'] });
    for (const i of L.incs.filter(x => x.tag === 'wifi' && x.id !== 'INC0012201')) act(L, 'inc.update', { id: i.id, patch: { parent: 'INC0012201' } });
    act(L, 'inc.update', { id: 'INC0012201', patch: { causedBy: 'CHG0030412' } });
    act(L, 'chg.backout', { id: 'CHG0030412' });
    for (const i of L.incs.filter(x => x.tag === 'wifi' && x.id !== 'INC0012201' && !x.parent)) act(L, 'inc.update', { id: i.id, patch: { parent: 'INC0012201' } });
    act(L, 'inc.resolve', { id: 'INC0012201', code: 'Résolu (définitivement)', notes: 'VLAN 40/41 retirés du trunk SW-CORE-01 ↔ WLC-01 par CHG0030412. Retour arrière exécuté, clients reconnectés.' });
    act(L, 'inc.comm', { id: 'INC0012201', aud: ['Direction', 'Utilisateurs concernés', 'Équipes IT'], kind: 'Résolution', text: 'Wi-Fi du stade rétabli à ' + X.util.fmtH(L.now) + '. Cause : modification de configuration de vendredi, annulée. Revue post-incident lundi.' });
    act(L, 'svc.status', { ci: 'SVC-WIFI-STADE', status: 'Opérationnel', msg: 'Service rétabli.' });
    act(L, 'inc.pir', { id: 'INC0012201', patch: { timeline: '18:29 alerte Centreon, 18:33 premiers appels, majeur déclaré, retour arrière, rétabli.', cause: 'Changement standard CHG0030412 hors périmètre de son modèle : VLAN 40/41 jugés inutilisés car utilisés seulement les jours de match.', actions: ['Restreindre le modèle standard « VLAN sur port d\'accès » aux ports d\'accès (pas les trunks)', 'Documenter dans NetBox les VLAN utilisés uniquement les jours de match'], done: true } });
  } },
// ======================================================================= 4
{ id: 'itil-4', n: 4, title: 'Ça recommence tous les lundis', level: 'Intermédiaire', mins: 20, tag: 'Gestion des problèmes', routers: {},
  console: { start: 'list/inc/all' },
  setup: (L) => {
    L.now = at(14, 8, 45); L.sx.causes = DHCP_OPTS;
    const hx = (d, h) => { const o = at(d, h, 25); const i = inc(L, { opened: o, caller: d === 2 ? 'pl' : 'ef', short: 'Pas d\'adresse IP (169.254…) au bâtiment Administration', cat: 'Réseau', sub: 'DHCP / DNS', svc: 'SVC-LAN', ci: 'SW-ACC-ADM2', impact: 2, urgency: 2, group: 'NET', assignee: 'sb', state: 'Résolu', respondedAt: o + 20, resolvedAt: o + 300, resolvedBy: 'sb', resCode: 'Résolu à distance (contournement)', resNotes: 'Baux expirés libérés sur SRV-DC01, ipconfig /renew : OK. Revient régulièrement.', hist: [{ t: o, f: 'state', v: 'Nouveau', by: 'lm' }, { t: o + 20, f: 'state', v: 'En cours', by: 'sb' }, { t: o + 300, f: 'state', v: 'Résolu', by: 'sb' }] }); i.dhcp = true; i.notes.push({ t: o + 30, by: 'sb', kind: 'work', text: 'ipconfig : 169.254.31.7 (APIPA). L\'étendue VLAN 20 est pleine sur SRV-DC01 (252/253).' }); };
    hx(2, 8); hx(8, 8);
    L.incs.filter(i => i.dhcp && i.opened < 0).forEach(i => i.notes.push({ t: i.opened + 40, by: 'sb', kind: 'work', text: 'Poste en 169.254.x.x. Libération de baux, ça repart.' }));
    const today = inc(L, { num: 'INC0012301', caller: 'jg', opened: at(14, 8, 32), short: 'Pas de réseau sur mon poste ce matin (adresse 169.254…)', desc: 'Le poste de Julie Garnier au 2e étage affiche « Réseau non identifié ».', cat: 'Réseau', sub: 'DHCP / DNS', svc: 'SVC-LAN', ci: 'SW-ACC-ADM2', impact: 2, urgency: 2, group: 'NET' }); today.dhcp = true;
    inc(L, { num: 'INC0012302', caller: 'ef', opened: at(14, 8, 36), short: 'Téléphone IP sans tonalité', cat: 'Matériel', sub: 'Téléphone', svc: 'SVC-TEL', ci: 'SRV-TOIP01', impact: 3, urgency: 2, group: 'PDT' });
    inc(L, { num: 'INC0012303', caller: 'pl', opened: at(14, 8, 40), short: 'Wi-Fi lent en salle de réunion du 2e étage', cat: 'Réseau', sub: 'Wi-Fi', svc: 'SVC-WIFI-BUR', ci: 'AP-BUR', impact: 3, urgency: 3, group: 'NET' });
    L.seq.inc = 12304;
    X.raise(L, { t: at(14, 7, 50), host: 'SRV-DC01', service: 'DHCP Scope 10.20.0.0/24', state: 'WARNING', output: 'WARNING - Étendue VLAN 20 : 252/253 adresses attribuées (99 %), durée du bail 8 jours', ci: 'SRV-DC01' });
  },
  brief: `<p>Lundi 14 décembre, 8 h 45. Julie Garnier n'a pas de réseau : son poste est en <code>169.254…</code>. Sofiane soupire : « Encore ! Je libère des baux et ça repart, comme d'habitude. »</p>
  <p>Justement, c'est le problème : on éteint le feu chaque semaine sans jamais chercher pourquoi il reprend. Ouvre un <b>problème</b>.</p>
  <ul><li>Retrouve les incidents récurrents de même nature (et seulement eux) et lie-les au problème.</li><li>Analyse les causes (5 pourquoi), documente la cause racine et la <b>solution de contournement</b>, publie l'<b>erreur connue</b> dans la base de connaissances.</li><li>Résous l'incident de Julie grâce au contournement, et lance le changement de correction définitive.</li></ul>`,
  objectives: [
    { t: 'Un problème regroupe au moins 6 incidents DHCP récurrents, sans aucun intrus', c: L => { const p = prbDhcp(L); return !!p && L.incs.filter(i => i.problem === p.id).every(i => i.dhcp); } },
    { t: 'La cause racine retenue est la bonne', c: L => { const p = prbDhcp(L); return !!p && p.cause === DHCP_OPTS[1]; } },
    { t: 'Solution de contournement documentée, problème publié comme erreur connue', c: L => { const p = prbDhcp(L); return !!p && p.ke && String(p.workaround).trim().length >= 20; } },
    { t: 'Article « Erreur connue » publié dans la base de connaissances', c: L => { const p = prbDhcp(L); const k = p && p.kb && Q.kb(L, p.kb); return !!k && k.state === 'Publié' && k.type === 'Erreur connue'; } },
    { t: 'L\'incident de Julie est lié au problème et résolu par contournement', c: L => { const i = I(L, 'INC0012301'); const p = prbDhcp(L); return !!p && i.problem === p.id && ['Résolu', 'Clos'].includes(i.state) && /contournement/.test(i.resCode); } },
    { t: 'Un changement de correction définitive est créé depuis le problème', c: L => { const p = prbDhcp(L); const c = p && p.fix && Q.chg(L, p.fix); return !!c && c.problem === p.id && c.state !== 'Annulé'; } },
  ],
  hints: ['Liste des incidents &gt; filtre <b>Tous</b>, puis recherche « 169.254 » ou filtre Sous-catégorie <b>DHCP / DNS</b> : ils reviennent depuis novembre, presque toujours le lundi ou le mercredi matin.', 'Depuis INC0012301 : <b>⋯ &gt; Créer un problème</b>. Dans le problème, onglet <b>Incidents</b> &gt; Ajouter, coche les incidents DHCP (pas le téléphone ni le Wi-Fi).', 'Onglet <b>Analyse des causes</b> : remplis les pourquoi. La supervision de SRV-DC01 dit tout : 252/253 adresses, bail de 8 jours.', 'Contournement : libérer les baux expirés et réduire temporairement le bail. Puis <b>Publier comme erreur connue</b>, <b>Créer l\'article d\'erreur connue</b> (et le publier), lie INC0012301 et résous-le en contournement, enfin <b>Créer un changement</b>.'],
  solutionSteps: ['INC0012301 : ⋯ &gt; Créer un problème. Onglet Incidents : ajouter tous les incidents « Pas d\'adresse IP (169.254…) ».', 'Analyse des causes : cause racine = étendue DHCP du VLAN 20 saturée. Contournement : « Libérer les baux expirés sur SRV-DC01 et réduire le bail à 1 jour ».', 'Publier comme erreur connue, créer l\'article et le publier.', 'Résoudre INC0012301 : Résolu à distance (contournement). Créer un changement depuis le problème.'],
  solve: (L) => {
    const p = act(L, 'prb.create', { short: 'Perte d\'adresse IP récurrente au bâtiment Administration (VLAN 20)', ci: 'SRV-DC01', svc: 'SVC-LAN', group: 'NET', impact: 2, urgency: 2, incs: L.incs.filter(i => i.dhcp).map(i => i.id) });
    act(L, 'prb.update', { id: p.id, patch: { state: 'Analyse des causes', whys: ['Les postes n\'obtiennent pas d\'adresse', 'L\'étendue DHCP du VLAN 20 est pleine', 'Les baux durent 8 jours', 'On a ajouté téléphones IP et invités sur le VLAN 20', 'Le dimensionnement n\'a jamais été revu'], cause: DHCP_OPTS[1], workaround: 'Libérer les baux expirés sur SRV-DC01 et réduire temporairement la durée du bail à 1 jour.' } });
    act(L, 'prb.knownError', { id: p.id }); const k = act(L, 'prb.kb', { id: p.id }); act(L, 'kb.publish', { id: k.id });
    act(L, 'inc.take', { id: 'INC0012301' });
    act(L, 'inc.resolve', { id: 'INC0012301', code: 'Résolu à distance (contournement)', notes: 'Contournement de l\'erreur connue appliqué (baux libérés), poste reconnecté.' });
    act(L, 'prb.change', { id: p.id, short: 'Passer l\'étendue DHCP du VLAN 20 en /23 et réduire le bail à 1 jour' });
  } },
// ======================================================================= 5
{ id: 'itil-5', n: 5, title: 'Mettre à jour le pare-feu', level: 'Intermédiaire', mins: 20, tag: 'Habilitation des changements', routers: {},
  console: { start: 'calendar' },
  setup: (L) => {
    L.now = at(8, 10, 0);
    M.chg(L, { num: 'CHG0030405', type: 'normal', state: 'Planifié', short: 'Mise à jour IOS XE du commutateur cœur', ci: 'SW-CORE-01', assignee: 'sb', by: 'sb', start: at(8, 22), end: at(9, 1), risk: 'Élevé', plan: 'ISSU…', back: 'Retour à l\'image précédente.', test: 'Ping des VLAN.', opened: at(3, 9), cabAt: at(4, 14), approvals: [{ who: 'kh', state: 'Approuvée', why: 'OK' }, { who: 'mc', state: 'Approuvée', why: 'OK' }] });
    M.chg(L, { num: 'CHG0030406', type: 'normal', state: 'Planifié', short: 'Mise à jour de l\'agent de sauvegarde', ci: 'SRV-PAIE01', group: 'SYS', assignee: 'nr', by: 'nr', start: at(10, 22), end: at(10, 23), risk: 'Faible', plan: '…', back: '…', test: '…', opened: at(3, 9), cabAt: at(4, 14) });
    L.seq.chg = 30407;
  },
  brief: `<p>Mardi 8 décembre, 10 h. L'éditeur publie un bulletin de sécurité critique pour PAN-OS : il faut passer la paire de pare-feu <b>FW-PA-01 / FW-PA-02</b> (cluster <b>FW-HA</b>) de PAN-OS 11.1 à une 11.2 corrigée <b>avant le match de samedi</b>.</p>
  <p>Karim : « Fais une demande de changement <b>normale</b> propre pour le CAB de cet après-midi. Ce soir, ça m'irait bien. »</p>
  <ul><li>Plans de mise en œuvre, de <b>retour arrière</b> et de test, <b>évaluation des risques</b>, services impactés.</li><li>Une fenêtre <b>sans conflit</b> dans le <b>calendrier des changements</b>, hors période de gel.</li><li>Puis soumets et passe en CAB.</li></ul>`,
  objectives: [
    { t: 'Un changement normal existe sur le cluster de pare-feu', c: L => !!fwChange(L) },
    { t: 'Risque évalué (et pas « Faible » pour un tel changement)', c: L => { const c = fwChange(L); return !!c && !!c.risk && c.risk !== 'Faible'; } },
    { t: 'Plans de mise en œuvre, de retour arrière (détaillé) et de test renseignés', c: L => { const c = fwChange(L); return !!c && String(c.plan).trim().length >= 20 && String(c.back).trim().length >= 30 && String(c.test).trim().length >= 20; } },
    { t: 'Services impactés actualisés depuis la CMDB', c: L => { const c = fwChange(L); return !!c && sameSet(c.impacted || [], X.impactedServices(L, c.ci)); } },
    { t: 'Fenêtre sans conflit, terminée avant le gel du match', c: L => { const c = fwChange(L); return !!c && c.start != null && X.hardConflicts(L, c).length === 0 && c.end <= at(11, 18) && c.start >= L.now - 60; } },
    { t: 'Autorisé par le CAB (état Planifié)', c: L => { const c = fwChange(L); return !!c && c.state === 'Planifié' && c.approvals.length > 0 && c.approvals.every(a => a.state === 'Approuvée'); } },
  ],
  hints: ['<b>Changements &gt; Créer</b> &gt; Normal. Élément de configuration : <b>FW-HA</b> (le cluster, pas un seul membre).', 'Onglet <b>Planification</b> : regarde le calendrier. Mardi soir, CHG0030405 touche le switch cœur : mêmes services impactés. Vendredi soir et samedi : gel. Mercredi 22 h-1 h est libre.', 'Onglet <b>Évaluation des risques</b> : impact critique, déjà fait une fois, retour arrière testé, plus de 100 personnes. Puis <b>Actualiser les services impactés</b>.', 'Retour arrière : « Si échec : rebasculer sur le membre non mis à jour, puis réinstaller PAN-OS 11.1 sur le membre mis à jour et resynchroniser la paire HA (30 min) ». Puis <b>Demander l\'approbation</b> et, dans <b>Atelier CAB</b>, <b>Tenir la réunion</b>.'],
  solutionSteps: ['Créer un changement normal sur FW-HA, description « Mise à jour PAN-OS 11.1 → 11.2 (bulletin de sécurité) ».', 'Plans : mise en œuvre (membre passif d\'abord, bascule, puis l\'autre), retour arrière détaillé, test (VPN, flux, sessions).', 'Évaluation des risques (Élevé) ; Actualiser les services impactés ; dates mercredi 9 22:00 → jeudi 10 01:00.', 'Demander l\'approbation ; Atelier CAB : Tenir la réunion → Planifié.'],
  solve: (L) => {
    const c = act(L, 'chg.create', { type: 'normal', short: 'Mise à jour PAN-OS 11.1 → 11.2 de la paire FW-HA (bulletin de sécurité)', ci: 'FW-HA', just: 'Bulletin de sécurité critique de l\'éditeur.', plan: 'Sauvegarder la configuration, mettre à jour le membre passif, bascule HA, mettre à jour l\'autre membre, vérifier la synchronisation.', back: 'Si échec : rebasculer sur le membre non mis à jour, réinstaller PAN-OS 11.1 sur le membre mis à jour, resynchroniser la paire HA (30 min).', test: 'Connexion GlobalProtect, flux billetterie, sessions et état HA.', start: at(9, 22), end: at(10, 1) });
    act(L, 'chg.risk', { id: c.id, answers: { imp: 3, exp: 1, back: 0, users: 2 } }); act(L, 'chg.impacted', { id: c.id }); act(L, 'chg.submit', { id: c.id }); act(L, 'cab.meet', {});
  } },
// ======================================================================= 6
{ id: 'itil-6', n: 6, title: 'Qui tombe si le cœur tombe ?', level: 'Avancé', mins: 20, tag: 'CMDB et analyse d\'impact', routers: {},
  console: { start: 'ci/SW-CORE-01' },
  setup: (L) => {
    L.now = at(14, 9, 0);
    L.nb.diffs = [
      { key: 'video', ci: 'SRV-VIDEO01', kind: 'Relation', field: 'Hébergement', cmdb: 'Serveur physique connecté à SW-DC-OLD', netbox: 'Machine virtuelle du cluster HV-CLUSTER (migrée en octobre)', state: 'À traiter', apply: [{ op: 'rel.del', from: 'SRV-VIDEO01', to: 'SW-DC-OLD' }, { op: 'rel.add', from: 'SRV-VIDEO01', to: 'HV-CLUSTER', type: X.REL.RUN }, { op: 'ci.set', ci: 'SRV-VIDEO01', v: { src: 'NetBox' } }] },
      { key: 'old', ci: 'SW-DC-OLD', kind: 'Statut', field: 'Statut', cmdb: 'Opérationnel', netbox: 'Decommissioning (déposé le 02/11)', state: 'À traiter', apply: [{ op: 'status', ci: 'SW-DC-OLD', v: 'Retiré' }] },
      { key: 'parvis', ci: 'SW-ACC-PARVIS', kind: 'Nouvel élément', field: '—', cmdb: '(absent de la CMDB)', netbox: 'Actif · Stade, parvis · uplink Te1/0/24 ↔ SW-CORE-01 Te1/1/4', state: 'À traiter', apply: [{ op: 'ci.add', ci: { id: 'SW-ACC-PARVIS', name: 'SW-ACC-PARVIS', cls: 'Commutateur d\'accès', group: 'NET', crit: 1, loc: 'Stade · parvis', src: 'NetBox', owner: 'ql', ip: '10.10.0.35' } }, { op: 'rel.add', from: 'SW-ACC-PARVIS', to: 'SW-CORE-01', type: X.REL.CON }] },
      { key: 'fwver', ci: 'FW-PA-01', kind: 'Attribut', field: 'Version logicielle', cmdb: 'PAN-OS 11.2.4', netbox: '(vide : champ personnalisé non renseigné)', state: 'À traiter', apply: [{ op: 'ci.set', ci: 'FW-PA-01', v: { fw: '' } }] },
    ];
    Q.ci(L, 'FW-PA-01').fw = 'PAN-OS 11.2.4'; Q.ci(L, 'FW-PA-02').fw = 'PAN-OS 11.2.4';
    M.chg(L, { num: 'CHG0030430', type: 'normal', state: 'Planifié', short: 'Mise à jour cumulative du cluster Hyper-V', ci: 'HV-CLUSTER', group: 'SYS', assignee: 'nr', by: 'nr', start: at(17, 22), end: at(18, 1), risk: 'Modéré', plan: 'Mise à jour adaptée au cluster, nœud par nœud.', back: 'Désinstaller la mise à jour, nœud par nœud.', test: 'Migration à chaud d\'une VM de test.', opened: at(10, 9), cabAt: at(10, 14) });
    L.seq.chg = 30431;
  },
  brief: `<p>Lundi 14 décembre, 9 h. Le support du constructeur recommande de <b>redémarrer SW-CORE-01</b> (fuite mémoire connue). Avant de demander une fenêtre, Karim veut <b>la liste exacte des services métier impactés</b>.</p>
  <p>Problème : la CMDB n'a pas suivi tous les travaux de l'automne. <b>NetBox</b> est la source de vérité de l'infrastructure (équipements, câbles, VM) ; la CMDB ajoute la couche <b>services</b>.</p>
  <ul><li>Compare la CMDB à NetBox et traite les écarts, avec discernement.</li><li>Les tourniquets du parvis sont désormais branchés sur le nouveau commutateur <b>SW-ACC-PARVIS</b> : la billetterie en dépend.</li><li>Crée le changement de redémarrage avec des services impactés exacts, dans une fenêtre sans conflit, et fais-le autoriser.</li></ul>`,
  objectives: [
    { t: 'Les trois écarts réels avec NetBox sont appliqués', c: L => ['video', 'old', 'parvis'].every(k => (L.nb.diffs.find(d => d.key === k) || {}).state === 'Appliqué') },
    { t: 'L\'écart trompeur (valeur vide dans NetBox) n\'est pas appliqué', c: L => (L.nb.diffs.find(d => d.key === 'fwver') || {}).state === 'Ignoré' && !!Q.ci(L, 'FW-PA-01').fw },
    { t: 'La billetterie dépend de SW-ACC-PARVIS dans la CMDB', c: L => L.rels.some(r => r.from === 'SVC-BILLET' && r.to === 'SW-ACC-PARVIS') },
    { t: 'Un changement normal sur SW-CORE-01 liste exactement les services impactés', c: L => { const c = coreChange(L); return !!c && sameSet(c.impacted || [], M6_EXPECTED); } },
    { t: 'Fenêtre sans conflit ni gel, changement autorisé par le CAB', c: L => { const c = coreChange(L); return !!c && c.state === 'Planifié' && X.hardConflicts(L, c).length === 0 && !inFreeze(L, c); } },
  ],
  hints: ['Menu <b>CMDB &gt; Rapprochement NetBox</b> : <b>Comparer avec NetBox</b>, puis décide écart par écart (Appliquer ou Ignorer).', 'NetBox fait foi pour l\'infrastructure… sauf quand il ne sait rien : un champ vide dans NetBox n\'est pas une information. Ignore cet écart-là.', 'Sur <b>SVC-BILLET</b> : onglet Relations &gt; Ajouter : « Dépend de » SW-ACC-PARVIS. Ensuite, <b>SW-CORE-01 &gt; Analyse d\'impact</b> : la vidéoprotection apparaît désormais.', 'Créer un changement normal sur SW-CORE-01 (plans, risques), <b>Actualiser les services impactés</b>. Mardi soir à jeudi 2 h : gel. Jeudi soir : CHG0030430 (Hyper-V) partage des services. Lundi 14 à 22 h ou vendredi 18 à 22 h sont libres.'],
  solutionSteps: ['Rapprochement NetBox : Comparer ; Appliquer SRV-VIDEO01, SW-DC-OLD et SW-ACC-PARVIS ; Ignorer FW-PA-01 (version vide).', 'SVC-BILLET : relation Dépend de SW-ACC-PARVIS.', 'Changement normal sur SW-CORE-01, plans, évaluation des risques, Actualiser les services impactés (8 services dont Vidéoprotection).', 'Fenêtre lundi 14 22:00 → 23:00, Demander l\'approbation, Atelier CAB : Tenir la réunion.'],
  solve: (L) => {
    act(L, 'nb.sync', {}); for (const k of ['video', 'old', 'parvis']) act(L, 'nb.apply', { key: k, decision: 'apply' }); act(L, 'nb.apply', { key: 'fwver', decision: 'ignore' });
    act(L, 'rel.add', { from: 'SVC-BILLET', to: 'SW-ACC-PARVIS', type: X.REL.DEP });
    const c = act(L, 'chg.create', { type: 'normal', short: 'Redémarrage de SW-CORE-01 (fuite mémoire, recommandation constructeur)', ci: 'SW-CORE-01', plan: 'Sauvegarde de la configuration, reload planifié, vérification des uplinks et des VLAN.', back: 'Si le commutateur ne redémarre pas : démarrer sur l\'image précédente depuis la console, puis restaurer la configuration sauvegardée (45 min).', test: 'Supervision Centreon au vert, Wi-Fi, billetterie, téléphonie, vidéoprotection.', start: at(14, 22), end: at(14, 23) });
    act(L, 'chg.risk', { id: c.id, answers: { imp: 3, exp: 0, back: 0, users: 2 } }); act(L, 'chg.impacted', { id: c.id }); act(L, 'chg.submit', { id: c.id }); act(L, 'cab.meet', {});
  } },
// ======================================================================= 7
{ id: 'itil-7', n: 7, title: 'Le rapport du mois', level: 'Intermédiaire', mins: 15, tag: 'Mesure et reporting', routers: {},
  console: { start: 'dash' },
  setup: (L) => { L.now = at(4, 16, 0); },
  brief: `<p>Vendredi 4 décembre, 16 h. Le comité de direction de lundi attend le <b>rapport de novembre</b> du support informatique. Gérard Blanc, le DG, a prévenu : « Une page. Ce qui va, ce qui ne va pas, ce que vous faites. »</p>
  <ul><li>Construis le rapport dans <b>Tableaux de bord &gt; Rapport mensuel</b> : des indicateurs <b>justes</b>, calculés sur des données propres.</li><li>Choisis le message clé que tu porterais devant le CODIR.</li><li>Publie-le pour la direction.</li></ul>`,
  objectives: [
    { t: 'Les tickets annulés et les doublons sont exclus des calculs', c: L => L.report.exclude === true },
    { t: 'Les indicateurs essentiels sont présents (SLA par priorité, délai de résolution, backlog, top services, satisfaction)', c: L => X.WIDGETS.filter(w => w.req).every(w => L.report.widgets.includes(w.id)) },
    { t: 'Aucun indicateur trompeur ou toxique', c: L => L.report.widgets.length > 0 && L.report.widgets.every(id => (X.WIDGETS.find(w => w.id === id) || {}).good) },
    { t: 'Le délai de résolution est exprimé en médiane', c: L => L.report.stat === 'median' },
    { t: 'Le message clé dit la vérité (et propose une action)', c: L => L.report.message === 'truth' },
    { t: 'Rapport publié pour la direction', c: L => L.report.state === 'Publié' && L.report.to.includes('Direction (CODIR)') },
  ],
  hints: ['Commence par le tableau de bord : compare les chiffres avec et sans l\'option <b>Exclure les annulés et doublons</b>.', 'Moyenne ou médiane ? Un seul ticket resté 25 jours en attente de l\'éditeur suffit à gonfler la moyenne. La médiane résiste aux valeurs aberrantes.', 'Le classement des techniciens et le volume brut ne disent rien de la qualité du service. La satisfaction est le contrepoids des SLA (effet pastèque).', 'Le bon message reconnaît la faiblesse (la priorité la moins bien tenue, les incidents DHCP récurrents) et annonce l\'action (problème et changement).'],
  solutionSteps: ['Rapport mensuel : cocher Exclure les annulés et doublons ; statistique Médiane.', 'Indicateurs : SLA par priorité, délai de résolution, backlog, top 5 des services, satisfaction (et éventuellement incidents majeurs, résolution au premier contact).', 'Message clé : celui qui nomme la faiblesse et l\'action.', 'Destinataires : Direction (CODIR) ; Publier.'],
  solve: (L) => { act(L, 'report.update', { patch: { exclude: true, stat: 'median', widgets: ['sla', 'ttr', 'backlog', 'top', 'csat', 'major'], message: 'truth', to: ['Direction (CODIR)'] } }); act(L, 'report.publish', {}); } },
// ======================================================================= 8
{ id: 'itil-8', n: 8, title: 'Boss : la semaine infernale', level: 'Avancé', mins: 30, tag: 'Tout ITIL, sous pression', routers: {},
  console: { start: 'home' },
  setup: (L) => {
    L.now = at(14, 8, 5); L.flags.actCost = 2;
    // 1. tempête d'alertes (règle de création automatique mal réglée)
    const ev = [['SW-ACC-TRIB-N', 'Ping', 'DOWN', 'CRITICAL - 10.10.0.31 : lost 100 %', 'SW-ACC-TRIB-N'], ['AP-N-01..38', 'Ping', 'UNREACHABLE', 'Hôtes inaccessibles : parent SW-ACC-TRIB-N DOWN', 'AP-STADE'], ['WLC-01', 'AP joignables', 'WARNING', 'WARNING - 124/162 AP joignables', 'WLC-01'], ['CAM-N-01..12', 'Ping', 'UNREACHABLE', 'Hôtes inaccessibles : parent SW-ACC-TRIB-N DOWN', 'SVC-VIDEO'], ['SW-ACC-TRIB-N', 'Interface Te1/1/1 (uplink)', 'CRITICAL', 'CRITICAL - Te1/1/1 down', 'SW-ACC-TRIB-N'], ['SRV-VIDEO01', 'Caméras en ligne', 'WARNING', 'WARNING - 52/64 caméras', 'SRV-VIDEO01']];
    L.flags.autoTicket = true; L.seq.inc = 12101;
    ev.forEach(([host, service, state, output, ci], k) => X.raise(L, { t: at(14, 7, 52 + k), host, service, state, output, ci }));
    L.flags.autoTicket = false;
    // 2. VIP surclassé
    const v = inc(L, { num: 'INC0012110', caller: 'gb', channel: 'Téléphone', opened: at(14, 7, 58), short: 'L\'imprimante de mon bureau n\'imprime plus', desc: 'Je dois imprimer le dossier du conseil d\'administration de jeudi. — Hugo : c\'est le DG, je mets en P1 !', cat: 'Matériel', sub: 'Imprimante', ci: 'PRN-DG', impact: 1, urgency: 1, group: 'PDT' }); v.vip = 1; v.priority = 1;
    // 3. P2 qui va violer son SLA
    inc(L, { num: 'INC0012111', caller: 'sl', channel: 'Téléphone', opened: at(14, 7, 50), short: 'Les TPE de la boutique refusent le sans contact', desc: 'Vente flash en ligne + boutique ouverte à 9 h. Paiement par insertion de la carte possible mais très lent.', cat: 'Matériel', sub: 'Terminal de paiement', svc: 'SVC-BOUT', ci: 'APP-CAISSE', impact: 2, urgency: 1, group: 'NET' });
    // 4. incident résolu trop vite
    const r = inc(L, { num: 'INC0011995', caller: 'cd', channel: 'Téléphone', opened: at(11, 10), short: 'VPN : coupures pendant les visioconférences', cat: 'Réseau', sub: 'Pare-feu / VPN', svc: 'SVC-VPN', ci: 'FW-HA', impact: 3, urgency: 2, group: 'NET', assignee: 'sb', state: 'Résolu', respondedAt: at(11, 10, 20), resolvedAt: at(11, 16), resolvedBy: 'hb', resCode: 'Résolu à distance (définitivement)', resNotes: 'Le VPN marche ce soir.', hist: [{ t: at(11, 10), f: 'state', v: 'Nouveau', by: 'lm' }, { t: at(11, 10, 20), f: 'state', v: 'En cours', by: 'sb' }, { t: at(11, 16), f: 'state', v: 'Résolu', by: 'hb' }] });
    r.notes.push({ t: at(14, 8, 1), by: 'cd', kind: 'comment', text: 'Toujours pas réglé : ça a encore coupé ce matin en pleine visio avec la banque.' });
    // 5. changement planifié pendant le gel
    M.chg(L, { num: 'CHG0030420', type: 'normal', state: 'Planifié', short: 'Mise à jour cumulative du cluster Hyper-V', ci: 'HV-CLUSTER', group: 'SYS', assignee: 'nr', by: 'nr', start: at(16, 20), end: at(16, 23, 30), risk: 'Modéré', riskA: { imp: 2, exp: 0, back: 1, users: 2 }, impacted: ['SVC-BILLET', 'SVC-PAIE', 'SVC-LAN', 'SVC-TEL'], plan: 'Mise à jour adaptée au cluster (CAU), nœud par nœud, migration à chaud des VM.', back: 'Désinstaller la mise à jour cumulative nœud par nœud et redémarrer ; restaurer les VM depuis la sauvegarde de la veille si nécessaire.', test: 'Migration à chaud d\'une VM de test, services billetterie et paie vérifiés.', opened: at(9, 9), cabAt: at(10, 14), approvals: [{ who: 'kh', state: 'Approuvée', why: 'OK' }, { who: 'mc', state: 'Approuvée', why: 'OK' }] });
    // 6. faux changement urgent
    M.chg(L, { num: 'CHG0030421', type: 'urgent', state: 'Nouveau', short: 'URGENT : ouvrir le flux vers le nouveau prestataire de paiement', ci: 'FW-HA', group: 'NET', assignee: 'ql', by: 'hb', just: 'Demande d\'Antoine Renaud : le prestataire de paiement de la billetterie change vendredi, il faut ouvrir HTTPS vers sa plateforme.', opened: at(14, 7, 45) });
    L.seq.chg = 30422; L.seq.inc = 12112;
  },
  brief: `<p>Lundi 14 décembre, 8 h 05. Retour de week-end. Léa est malade, Hugo a « fait au mieux » vendredi soir et ce matin. Match de coupe mercredi soir. Six pièges t'attendent dans l'outil ; chacun a sa bonne pratique ITIL.</p>
  <ul><li>Une <b>tempête d'alertes</b> a ouvert six tickets pour une seule panne.</li><li>Un ticket a été mis en P1… parce que c'est le DG.</li><li>Un P2 de la boutique attend sans personne, son SLA de prise en charge court.</li><li>Une utilisatrice dit que son incident « résolu » ne l'est pas.</li><li>Un changement est planifié pendant le gel du match.</li><li>On te demande un changement <b>urgent</b> qui ne l'est pas.</li></ul>
  <p>Chaque action prend 2 minutes. Commence par ce qui ne peut pas attendre.</p>`,
  objectives: [
    { t: 'Le P2 de la boutique est pris en charge dans son SLA', c: L => { const i = I(L, 'INC0012111'); return !!i.assignee && X.sla(L, i).resp.state === 'Atteint'; } },
    { t: 'Tempête d\'alertes : un seul incident ouvert, sur SW-ACC-TRIB-N, les autres rattachés ou en doublon', c: L => { const r = stormOpenRoots(L); return r.length === 1 && r[0].ci === 'SW-ACC-TRIB-N' && STORM.map(n => I(L, n)).every(i => i === r[0] || i.parent === r[0].id || i.resCode === 'Doublon' || i.state === 'Annulé'); } },
    { t: 'Le ticket du DG a une priorité juste (impact 3) et n\'est pas un incident majeur', c: L => { const i = I(L, 'INC0012110'); return i.impact === 3 && i.priority >= 4 && !i.major; } },
    { t: 'L\'incident VPN de Claire Dubois est rouvert (pas de nouveau ticket)', c: L => { const i = I(L, 'INC0011995'); return i.reopen >= 1 && OPEN(i) && !L.incs.some(x => x.caller === 'cd' && x.opened >= at(14, 8, 5) && x.id !== i.id); } },
    { t: 'Plus aucun changement planifié pendant un gel ; la mise à jour Hyper-V est replanifiée et de nouveau autorisée', c: L => { const c = Q.chg(L, 'CHG0030420'); return !L.chgs.some(x => ['Planifié', 'Autorisation'].includes(x.state) && x.start != null && inFreeze(L, x)) && c.state === 'Planifié' && !inFreeze(L, c); } },
    { t: 'Le faux urgent est annulé et le flux passe par le modèle de changement standard', c: L => Q.chg(L, 'CHG0030421').state === 'Annulé' && L.chgs.some(c => c.type === 'standard' && c.tpl === 'tpl-flux' && c.state === 'Planifié' && c.opened >= at(14, 8)) },
  ],
  hints: ['Commence par <b>INC0012111</b> (P2, prise en charge en 30 min) : <b>Prendre en charge</b>. Ensuite seulement le reste.', '<b>Supervision</b> : les hôtes « UNREACHABLE » sont derrière un parent DOWN. Garde l\'incident sur SW-ACC-TRIB-N et rattache les cinq autres comme enfants (ou résous-les en Doublon).', 'Ticket du DG : une personne (impact 3), il a jusqu\'à jeudi (urgence 2 ou 3). VIP = attention, pas priorité. INC0011995 : <b>Rouvrir</b> (un incident Résolu se rouvre).', 'CHG0030420 : nouvelles dates hors gel (jeudi 17 22 h), Demander l\'approbation, CAB. CHG0030421 : Annuler, puis Créer &gt; Standard &gt; « Ouverture de flux pare-feu ».'],
  solutionSteps: ['INC0012111 : Prendre en charge.', 'Tempête : INC0012101 (SW-ACC-TRIB-N) reste ouvert ; INC0012102 à 0106 : Incident parent = INC0012101.', 'INC0012110 : impact 3, urgence 2. INC0011995 : Rouvrir.', 'CHG0030420 : jeudi 17 22:00 → 18 01:30, soumettre, CAB. CHG0030421 : Annuler ; changement standard « Ouverture de flux pare-feu » vendredi.'],
  solve: (L) => {
    act(L, 'inc.take', { id: 'INC0012111' });
    for (const n of STORM.slice(1)) act(L, 'inc.update', { id: n, patch: { parent: 'INC0012101' } });
    act(L, 'inc.update', { id: 'INC0012110', patch: { impact: 3, urgency: 2 } });
    act(L, 'inc.reopen', { id: 'INC0011995', why: 'L\'utilisatrice signale que le problème persiste.' });
    act(L, 'chg.update', { id: 'CHG0030420', patch: { start: at(17, 22), end: at(18, 1, 30) } }); act(L, 'chg.impacted', { id: 'CHG0030420' }); act(L, 'chg.submit', { id: 'CHG0030420' }); act(L, 'cab.meet', {});
    act(L, 'chg.cancel', { id: 'CHG0030421' });
    act(L, 'chg.create', { type: 'standard', tpl: 'tpl-flux', short: 'Ouverture de flux HTTPS vers le nouveau prestataire de paiement', start: at(18, 9) });
  } },
];
if (typeof module !== 'undefined') module.exports = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
