/* Uptime · Piloter une équipe — missions (window.LABS). Cours de pilotage 100 % console : solutionSteps + solve(L, api).
   Chaque objectif relit l'état réel de l'Espace manager (planning, temps, compétences, contrats, indicateurs), jamais la frappe.
   Les missions s'enchaînent : la mission n rejoue les solutions des missions 1 à n-1 puis avance l'horloge simulée. */
(function (G) {
'use strict';
const D = G.LD, Q = D.q; const { near, DT, HM } = D.util;
const act = (L, op, a) => D.act(L, op, a);
const DATES = [['2026-12-21', '09:00'], ['2026-12-22', '09:00'], ['2027-02-01', '07:30'], ['2027-02-15', '09:00'], ['2027-03-01', '09:00'], ['2027-03-08', '09:00'], ['2027-04-02', '09:00'], ['2027-04-12', '08:30']];
const at = (L, n) => D.setDay(L, DATES[n - 1][0], DATES[n - 1][1]);

// ---------------------------------------------------------------- solutions (réutilisées comme état de départ des missions suivantes)
function S1(L) {
  at(L, 1);
  for (const k of ['K1', 'K3', 'K4', 'K8']) act(L, 'spof.flag', { kid: k, on: true });
  act(L, 'spof.mitig', { kid: 'K1', m: 'support' }); act(L, 'spof.mitig', { kid: 'K3', m: 'runbook' });
  act(L, 'spof.mitig', { kid: 'K4', m: 'vault' }); act(L, 'spof.mitig', { kid: 'K8', m: 'support' });
  act(L, 'training.add', { tid: 'EDU210', pid: 'sb', date: '2027-01-25' });
  act(L, 'training.add', { tid: 'PVE', pid: 'jp', date: '2027-02-01' });
  act(L, 'training.add', { tid: 'BKPBIN', pid: 'jp', date: '2027-01-11' });
  act(L, 'training.add', { tid: 'BIL', pid: 'hb', date: '2027-02-22' });
  act(L, 'training.send', {});
}
const ROT = { S02: 'ql', S03: 'sb', S04: 'nr', S05: 'jp', S06: 'sb', S07: 'ql', S08: 'nr', S09: 'jp' };
function S2(L) {
  at(L, 2);
  for (const [w, pid] of Object.entries(ROT)) act(L, 'oncall.assign', { w, pid });
  act(L, 'oncall.esc', { k: 'net', v: 'ql' }); act(L, 'oncall.esc', { k: 'sys', v: 'nr' }); act(L, 'oncall.esc', { k: 'id', v: 'jp' });
  act(L, 'oncall.esc', { k: 'wifi', v: 'ONDA' }); act(L, 'oncall.esc', { k: 'n3', v: 'kh' });
  act(L, 'oncall.comp', { patch: { forfait: '180', interv: 'tte', trajet: true } });
  act(L, 'oncall.publish', { q: 'T1' }); act(L, 'oncall.notify', { q: 'T1' });
}
function S3(L) {
  at(L, 3);
  for (const iv of L.time.interv) iv.segs.forEach((s, k) => { if (!s.tte) act(L, 'time.seg', { iv: iv.id, k, tte: true }); });
  act(L, 'time.idle', { v: 'repos' });
  act(L, 'time.day', { pid: 'nr', d: '2027-02-01', s: '10:15', e: '18:15', p: 60 });
  for (const v of D.violations(L).filter(x => x.past)) act(L, 'time.ack', { id: v.id, action: 'rh' });
  act(L, 'time.comp', { pid: 'sb', v: 'demi' }); act(L, 'time.comp', { pid: 'nr', v: 'hs' });
  for (const pid of ['ql', 'sb', 'nr']) act(L, 'time.recap', { pid, month: '2027-01' });
  act(L, 'time.rh', {});
}
function S4(L) {
  at(L, 4);
  act(L, 'review.obj.remove', { pid: 'sb', k: 0 });
  act(L, 'review.obj.add', { pid: 'sb', lib: 'fwbk', target: 5, due: '2027-06-30' });
  act(L, 'review.obj.add', { pid: 'sb', lib: 'wifi', target: 60, due: '2027-12-31' });
  act(L, 'review.obj.add', { pid: 'sb', lib: 'doc', target: 6, due: '2027-09-30' });
  for (const t of ['orga', 'vie', 'remu', 'deco']) act(L, 'review.theme', { pid: 'sb', t, on: true });
  act(L, 'review.hold', { pid: 'sb' }); act(L, 'review.share', { pid: 'sb' });
  act(L, 'review.obj.remove', { pid: 'lm', k: 0 });
  act(L, 'review.obj.add', { pid: 'lm', lib: 'fcr', target: 70, due: '2027-12-31' });
  act(L, 'review.obj.add', { pid: 'lm', lib: 'kb', target: 12, due: '2027-10-31' });
  act(L, 'review.obj.add', { pid: 'lm', lib: 'sysdev', target: 3, due: '2027-11-30' });
  act(L, 'review.hold', { pid: 'lm' }); act(L, 'review.share', { pid: 'lm' });
  act(L, 'pro.set', { pid: 'lm', patch: { project: 'sys', training: 'LINUX', info: ['vae', 'cpf', 'abond', 'cep'], eval: false } });
  act(L, 'pro.hold', { pid: 'lm' }); act(L, 'pro.copy', { pid: 'lm' });
  act(L, 'recad.set', { pid: 'hb', patch: { facts: ['f1', 'f2', 'f3', 'f4'], expect: ['e1', 'e2', 'e3'], follow: '2027-03-15', format: 'oral' } });
  act(L, 'recad.hold', { pid: 'hb' });
}
function S5(L) {
  at(L, 5);
  act(L, 'job.set', { patch: { statut: 'cadre', salMin: '42000', salMax: '48000', missions: ['m1', 'm2', 'm3', 'm4', 'm5'], trial: 4 } });
  act(L, 'job.validate', {});
  for (const id of ['s2', 's5']) act(L, 'ad.snip', { id, on: false });
  for (const id of ['s3', 's4', 's8', 's10']) act(L, 'ad.snip', { id, on: true });
  act(L, 'ad.publish', {});
  for (const [id, w] of Object.entries({ c1: 25, c2: 15, c3: 15, c4: 15, c5: 20, c8: 10, c6: 0, c7: 0 })) act(L, 'grid.set', { id, w });
  act(L, 'grid.lock', {}); act(L, 'hire.choose', { id: 'C2' }); act(L, 'hire.letters', {});
  act(L, 'onb.toggle', { id: 'ob9', on: false });
  for (const id of ['ob2', 'ob4', 'ob5', 'ob6', 'ob7', 'ob8']) act(L, 'onb.toggle', { id, on: true });
  act(L, 'onb.parrain', { pid: 'jp' }); act(L, 'onb.validate', {});
}
function S6(L) {
  at(L, 6);
  act(L, 'tk.qual', { id: 'ONDA-4552', prio: 'P1' }); act(L, 'tk.qual', { id: 'ONDA-4533', excl: false });
  act(L, 'report.contest', {});
  act(L, 'pen.notify', { amount: D.penalty(L).amount, via: 'LRAR' });
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p7']) act(L, 'pres.fix', { id });
  act(L, 'copil.set', { patch: { date: '2027-03-30', who: ['kh', 'me', 'ondam'], items: ['kpi', 'pen', 'plan', 'rev'] } });
  act(L, 'copil.send', {});
  act(L, 'rev.request', { items: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6'], test: '2027-10-15' });
}
function S7(L) {
  at(L, 7);
  act(L, 'tile.remove', { id: 'cpu' }); act(L, 'tile.remove', { id: 'perso' });
  act(L, 'tile.val', { id: 'avail', v: '99,86' });
  for (const [id, v] of [['mttr', '80'], ['major', '3'], ['debt', '2'], ['budget', '29,0'], ['risk', '3']]) { act(L, 'tile.add', { id }); act(L, 'tile.val', { id, v }); }
  for (const id of ['R1', 'R2', 'R4']) act(L, 'risk.top', { id, on: true });
  act(L, 'note.set', { patch: { h: 'h1', msgs: ['m1', 'm2', 'm3'], dec: 'd1', to: ['kh', 'gb2', 'cd'] } });
  act(L, 'note.send', {});
}
// avril : l'arrêt de Nathalie est saisi par RH, deux demandes de congés arrivent le même jour
function setupApril(L) {
  at(L, 8);
  L.leaves.push({ id: 'A20', pid: 'nr', from: '2027-04-12', to: '2027-04-30', type: 'Arrêt de travail', state: 'Validé', motif: '', alt: '' });
  L.leaves.push({ id: 'A21', pid: 'lm', from: '2027-04-19', to: '2027-04-23', type: 'Congés payés', state: 'Demandé', motif: '', alt: '' });
  L.leaves.push({ id: 'A22', pid: 'hb', from: '2027-04-19', to: '2027-04-23', type: 'Congés payés', state: 'Demandé', motif: '', alt: '' });
  D.log(L, 'leave', 'Arrêt de travail de Nathalie Roux saisi par RH (12 au 30 avril)');
}
function S8(L) {
  act(L, 'oncall.assign', { w: 'S16', pid: 'ql' }); act(L, 'oncall.notify', { q: 'T2' });
  act(L, 'pf.set', { id: 'P3', state: 'Arbitrage CODIR' }); act(L, 'pf.set', { id: 'P4', state: 'Arbitrage CODIR' }); act(L, 'pf.set', { id: 'P1', state: 'Rephasé' });
  act(L, 'alloc.set', { pid: 'jp', act: 'P1', v: 0 }); act(L, 'alloc.set', { pid: 'jp', act: 'bkp', v: 20 }); act(L, 'alloc.set', { pid: 'sb', act: 'run-sys', v: 30 });
  act(L, 'leave.decide', { id: 'A21', ok: true });
  act(L, 'leave.decide', { id: 'A22', ok: false, motif: 'Léa est absente la même semaine : le Service Desk ne serait plus couvert.', alt: '2027-05-03' });
  for (const id of ['ind-ql', 'ind-sb', 'trio', 'accord', 'suivi']) act(L, 'conflict.step', { id });
  for (const id of ['rh', 'mdt', 'duerp', 'retour']) act(L, 'health.act', { id });
  act(L, 'cnote.set', { patch: { items: ['abs', 'astr', 'pf', 'conf', 'ask'], to: 'kh' } });
  act(L, 'cnote.send', {});
}
const SOL = [S1, S2, S3, S4, S5, S6, S7, S8];
D.SOLVE = SOL;
const chain = n => L => { for (let k = 0; k < n - 1; k++) SOL[k](L); if (n === 8) setupApril(L); else at(L, n); };

// ---------------------------------------------------------------- aides de vérification
const T1 = L => L.oncall.weeks.filter(w => w.q === 'T1');
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const SPOF0 = ['K1', 'K3', 'K4', 'K8'];
const segsOk = L => L.time.interv.every(iv => iv.segs.every(s => s.tte));
const rev = (L, p) => L.reviews.annual[p];
const validObjs = (L, p) => rev(L, p).objs.filter(o => !D.objIssue(L, p, o));
const tq = (L, id) => D.tkQual(L, Q.ticket(id));
const tileOk = (L, id) => D.tileOk(L, id);
const BADT = D.TILES.filter(t => t[3] !== 'dir').map(t => t[0]);

// ---------------------------------------------------------------- missions
G.LABS = [
// ===================================================================== 1
{ id: 'lead-1', n: 1, title: 'Qui sait faire quoi ?', level: 'Fondation', mins: 25, tag: 'Matrice de compétences, dépendances humaines, plan de formation', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'skills' },
  setup: chain(1),
  brief: `<p>Lundi 21 décembre 2026. L'équipe infrastructure (six salariés et un alternant) te rattache désormais directement. Karim te demande, avant les congés, de répondre à une question simple : <b>que se passe-t-il si une personne de l'équipe s'absente trois semaines ?</b></p>
  <ul><li>La <b>matrice de compétences</b> (évaluations validées en novembre) est dans <b>Équipe › Compétences</b>. Une compétence critique doit être maîtrisée en autonomie (niveau 2 ou plus) par au moins deux salariés permanents.</li>
  <li>Inscris au <b>registre des dépendances humaines</b> chaque compétence critique qui repose sur une seule personne, avec une mesure transitoire crédible.</li>
  <li>Construis le <b>plan de formation 2027</b> pour qu'une deuxième personne soit autonome sur chacune avant le 30 juin, dans l'enveloppe de 8 000 € HT (ligne B20 du budget), en respectant les prérequis et les congés validés.</li></ul>
  <p>Transmets ensuite le plan à Laura Bonnet (RH), qui l'intègre au plan de développement des compétences.</p>`,
  objectives: [
    { t: 'Le registre recense exactement les compétences critiques détenues par une seule personne (pare-feu, virtualisation, sauvegardes, billetterie)', c: L => same(L.spof.flagged, SPOF0) },
    { t: 'Chaque dépendance inscrite a une mesure transitoire adaptée (pas « rester joignable en congés »)', c: L => L.spof.flagged.length > 0 && L.spof.flagged.every(k => D.mitigOk(k, L.spof.mitig[k])) },
    { t: 'Pare-feu fw01 : un deuxième salarié sera autonome avant le 30 juin 2027', c: L => D.covered(L, 'K1') || D.holders(L, 'K1').length >= 2 },
    { t: 'Virtualisation et sauvegardes : chacune aura un deuxième salarié autonome avant le 30 juin', c: L => (D.covered(L, 'K3') || D.holders(L, 'K3').length >= 2) && (D.covered(L, 'K4') || D.holders(L, 'K4').length >= 2) },
    { t: 'Billetterie et contrôle d\'accès : un deuxième salarié autonome avant le 30 juin', c: L => D.covered(L, 'K8') || D.holders(L, 'K8').length >= 2 },
    { t: 'Plan de formation transmis à RH, dans l\'enveloppe de 8 000 € HT', c: L => !!L.training.sent && L.training.sent.cost <= D.TRAIN_BUDGET },
  ],
  hints: [
    'Ouvre <b>Équipe › Compétences</b> : la colonne « Autonomes » compte les salariés permanents au niveau 2 ou 3. Une compétence critique à 1 est une dépendance. Tom, alternant, ne compte pas : il ne peut pas être le seul recours la nuit.',
    'Quatre compétences critiques sont concernées. Pour chacune, choisis une mesure qui fonctionne <b>sans</b> le référent : support éditeur, procédure testée par un autre, secrets au coffre-fort. « Rester joignable en congés » n\'est pas une mesure, c\'est un report du risque sur la vie privée.',
    'Pour la relève, prends quelqu\'un qui a déjà le niveau 1 (prérequis des formations) : Sofiane pour le pare-feu, Julien pour la virtualisation et les sauvegardes (le binômage interne ne coûte rien), Hugo pour la billetterie. Vérifie les congés : Julien est absent du 18 au 22 janvier.',
    'Planification qui tient : EDU-210 pour Sofiane le 25 janvier, Proxmox VE pour Julien le 1er février, binômage sauvegardes pour Julien le 11 janvier, contrôle d\'accès pour Hugo le 22 février. Total 6 650 € HT. Puis <b>Transmettre à RH</b>.',
  ],
  solutionSteps: [
    'Équipe › Compétences : repère les compétences critiques avec un seul salarié autonome : K1 (pare-feu), K3 (virtualisation), K4 (sauvegardes), K8 (billetterie).',
    'Inscris chacune au registre et choisis une mesure transitoire : support éditeur pour K1 et K8, procédure testée pour K3, coffre-fort pour K4.',
    'Plan de formation : EDU-210 pour Sofiane (session du 25 janvier), Proxmox VE pour Julien (1er février), binômage sauvegardes pour Julien (11 janvier), contrôle d\'accès pour Hugo (22 février).',
    'Vérifie la couverture projetée (toutes les lignes à 2) et le total : 6 650 € HT sur 8 000 €.',
    'Clique « Transmettre à RH ».',
  ],
  solve: L => S1(L) },

// ===================================================================== 2
{ id: 'lead-2', n: 2, title: 'Le planning d\'astreinte du premier trimestre', level: 'Fondation', mins: 25, tag: 'Rotation, prévenance, compensation, escalade', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'oncall' },
  setup: chain(2),
  brief: `<p>Mardi 22 décembre 2026. Karim avait commencé le planning d'astreinte des semaines 2 à 9 (11 janvier – 7 mars) « en remplissant les cases ». L'outil affiche des anomalies partout.</p>
  <ul><li>Règles de l'<b>accord d'astreinte d'Aurora</b> : salariés habilités uniquement, jamais deux semaines consécutives pour la même personne, deux semaines au plus par trimestre, personne d'absent pendant sa semaine.</li>
  <li>La <b>compensation</b> est obligatoire et les interventions sont du temps de travail effectif, trajets compris. La fiche de paramétrage a été laissée à moitié remplie.</li>
  <li>La <b>matrice d'escalade</b> doit permettre à la personne d'astreinte de joindre, la nuit, quelqu'un d'autonome sur chaque domaine, puis le décideur.</li>
  <li>La programmation individuelle doit parvenir à chacun <b>quinze jours avant</b> sa première semaine.</li></ul>`,
  objectives: [
    { t: 'Les huit semaines du T1 sont couvertes par des salariés habilités, présents toute leur semaine', c: L => T1(L).every(w => w.pid && D.weekIssues(L, w).every(i => /consécutives|trimestre/.test(i))) },
    { t: 'Ni l\'alternant ni le technicien d\'Ondalis ne figurent dans la rotation', c: L => T1(L).every(w => w.pid && !['tl', 'bg'].includes(w.pid)) },
    { t: 'Rotation équitable : jamais deux semaines consécutives, deux semaines au plus par personne', c: L => T1(L).every(w => w.pid && !D.weekIssues(L, w).some(i => /consécutives|trimestre/.test(i))) },
    { t: 'Compensation conforme : forfait d\'au moins 180 € brut par semaine, interventions en travail effectif, trajets compris', c: L => D.compIssues(L).length === 0 },
    { t: 'Escalade complète : un niveau 2 autonome par domaine, la hotline Ondalis pour le Wi-Fi, le DSI en niveau 3', c: L => D.escIssues(L).length === 0 },
    { t: 'Planning publié et programmation individuelle envoyée au moins 15 jours avant la première semaine', c: L => !!L.oncall.pub.T1 && DT.diff(L.oncall.pub.T1, '2027-01-11') >= D.NOTICE_DAYS && T1(L).every(w => L.oncall.notified[w.w] && DT.diff(L.oncall.notified[w.w], w.from) >= D.NOTICE_DAYS) },
  ],
  hints: [
    'Le panneau d\'anomalies à droite du planning explique chaque ligne rouge. Quatre salariés sont habilités : Quentin, Sofiane, Nathalie et Julien. Huit semaines : deux chacun.',
    'Croise avec les congés validés (onglet « Congés ») : Julien est absent semaine 3, Nathalie semaine 6, Quentin semaine 8. Tom est apprenti, Bastien est salarié d\'Ondalis : aucun des deux n\'entre dans la rotation.',
    'Compensation : 180 € brut par semaine au minimum (accord d\'entreprise), interventions « Temps de travail effectif », case « Trajet inclus » cochée. Escalade Wi-Fi : la hotline Ondalis, pas Bastien. Niveau 3 : Karim.',
    'Une rotation qui passe : S2 Quentin, S3 Sofiane, S4 Nathalie, S5 Julien, S6 Sofiane, S7 Quentin, S8 Nathalie, S9 Julien. Puis <b>Publier</b> et <b>Envoyer la programmation individuelle</b>.',
  ],
  solutionSteps: [
    'Astreintes › Planning T1 : affecte S2 Quentin, S3 Sofiane, S4 Nathalie, S5 Julien, S6 Sofiane, S7 Quentin, S8 Nathalie, S9 Julien.',
    'Onglet Escalade : réseau Quentin, systèmes Nathalie, identités Julien, Wi-Fi « Hotline Ondalis », niveau 3 Karim Haddad.',
    'Onglet Compensation : forfait 180 € brut par semaine, interventions en temps de travail effectif, trajet inclus.',
    'Publie le planning (20 jours avant la semaine 2) puis envoie la programmation individuelle.',
  ],
  solve: L => S2(L) },

// ===================================================================== 3
{ id: 'lead-3', n: 3, title: 'Les nuits de janvier', level: 'Intermédiaire', mins: 30, tag: 'Repos de 11 h, durées maximales, interventions, récapitulatif', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'time' },
  setup: chain(3),
  brief: `<p>Lundi 1<sup>er</sup> février 2027, 7 h 30. Nathalie a été appelée hier soir : datastore saturé sur esx02, intervention sur site jusqu'à 23 h 10. Elle est planifiée ce matin à 8 h 30 pour la réunion de lancement de la migration.</p>
  <ul><li>L'application d'astreinte a remonté les interventions de janvier, mais avec un paramétrage hérité : les <b>trajets</b> ne sont pas décomptés et les heures d'astreinte <b>sans intervention</b> sont comptées comme du travail.</li>
  <li>Corrige le paramétrage, puis traite ce que l'outil révèle : ce qui peut encore être évité aujourd'hui, et les écarts déjà commis, à consigner et à transmettre à RH.</li>
  <li>Fixe la compensation des interventions selon le statut de chacun, puis remets le <b>récapitulatif mensuel</b> de janvier à chaque salarié qui a été d'astreinte.</li></ul>`,
  objectives: [
    { t: 'Tous les trajets des interventions sont décomptés en temps de travail effectif', c: L => segsOk(L) },
    { t: 'Les heures d\'astreinte sans intervention sont traitées comme du repos, pas comme du travail', c: L => L.time.idle === 'repos' },
    { t: 'Nathalie ne reprend pas avant 11 h de repos après son intervention : aucune prise de poste à venir n\'enfreint le repos', c: L => { const d = L.time.days.nr['2027-02-01']; return segsOk(L) && HM.m(d.s) >= HM.m('10:10') && !D.violations(L).some(v => !v.past); } },
    { t: 'Les écarts passés de Nathalie (10 h dépassées le 28 janvier, repos non respecté le 29) sont consignés et transmis à RH', c: L => { const p = D.violations(L).filter(v => v.past); return segsOk(L) && p.length >= 2 && p.every(v => L.time.acks[v.id] && L.time.acks[v.id].action === 'rh') && !!L.time.rh; } },
    { t: 'Interventions compensées selon le statut : heures supplémentaires ou repos pour Nathalie, demi-journée de repos pour Sofiane (forfait jours)', c: L => D.compOk(L, 'nr') && D.compOk(L, 'sb') },
    { t: 'Récapitulatif mensuel de janvier remis à Quentin, Sofiane et Nathalie', c: L => ['ql', 'sb', 'nr'].every(p => L.time.recaps[p] && L.time.recaps[p].month === '2027-01') },
  ],
  hints: [
    'Commence par l\'onglet <b>Paramètres</b> : une heure d\'astreinte sans appel n\'est pas du travail effectif, elle compte dans le repos (art. L. 3121-10). Puis, dans <b>Interventions</b>, coche « Travail effectif » sur chaque trajet : le temps de déplacement pendant une astreinte fait partie de l\'intervention.',
    'Onglet <b>Écarts</b> : l\'outil sépare ce qui est passé (à consigner) de ce qui est à venir (à corriger). La fin d\'intervention de Nathalie, trajet compris, est à 23 h 10 : 11 h de repos mènent à 10 h 10.',
    'Dans <b>Journées</b>, décale le 1er février de Nathalie à 10 h 15 – 18 h 15 (7 h, pause d\'une heure). Pour les écarts passés, choisis l\'action « Signaler à RH… », puis <b>Transmettre à RH</b>.',
    'Compensation : Nathalie est à l\'horaire (heures supplémentaires majorées ou repos de remplacement), Sofiane au forfait jours (demi-journée de repos : pas d\'heures supplémentaires au forfait). Les récapitulatifs vont à toutes les personnes d\'astreinte en janvier, Quentin compris (semaine 2, sans appel).',
  ],
  solutionSteps: [
    'Temps et repos › Paramètres : heures d\'astreinte sans intervention = repos.',
    'Interventions : coche « Travail effectif » sur les trajets d\'IV-02, IV-04 et IV-05.',
    'Journées : Nathalie le 1er février, 10 h 15 – 18 h 15, pause 60 min.',
    'Écarts : consigne les deux écarts passés (28 et 29 janvier) avec « Signaler à RH », puis « Transmettre à RH ».',
    'Compensation : Nathalie « Heures supplémentaires majorées », Sofiane « Demi-journée de repos ».',
    'Récapitulatifs de janvier : Quentin, Sofiane, Nathalie.',
  ],
  solve: L => S3(L) },

// ===================================================================== 4
{ id: 'lead-4', n: 4, title: 'La campagne d\'entretiens', level: 'Intermédiaire', mins: 30, tag: 'Objectifs SMART, forfait jours, parcours professionnel, recadrage', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'reviews' },
  setup: chain(4),
  brief: `<p>Lundi 15 février 2027. La campagne d'entretiens annuels se termine fin février. Trois dossiers t'attendent :</p>
  <ul><li><b>Sofiane</b> (cadre au forfait jours) : son entretien annuel, avec des objectifs SMART dont un de développement, et les thèmes que la loi impose pour un forfait jours.</li>
  <li><b>Léa</b> : son entretien annuel, mais aussi son <b>entretien de parcours professionnel</b>, en retard : le dernier date de novembre 2022. Les deux ne se confondent pas.</li>
  <li><b>Hugo</b> : des clôtures de tickets sans contact et un message déplacé à Antoine Renaud. Laura Bonnet te conseille un <b>recadrage</b> : factuel, précis, suivi.</li></ul>
  <p>Les brouillons préremplis par l'outil contiennent des erreurs classiques. Chaque compte rendu est partagé avec la personne, qui le commente et le signe.</p>`,
  objectives: [
    { t: 'Sofiane : entretien signé, avec au moins trois objectifs SMART dont la relève sur le pare-feu', c: L => rev(L, 'sb').state === 'Signé' && validObjs(L, 'sb').length >= 3 && rev(L, 'sb').objs.some(o => o.lib === 'fwbk' && !D.objIssue(L, 'sb', o)) },
    { t: 'Forfait jours : charge de travail, organisation, articulation vie professionnelle et personnelle, rémunération abordées', c: L => D.FJ_REQUIRED.every(t => rev(L, 'sb').themes.includes(t)) && rev(L, 'sb').state === 'Signé' },
    { t: 'Léa : entretien annuel signé, sans objectif vague ni indicateur contre-productif', c: L => rev(L, 'lm').state === 'Signé' && rev(L, 'lm').objs.every(o => !D.objIssue(L, 'lm', o)) && validObjs(L, 'lm').length >= 3 },
    { t: 'Léa : entretien de parcours professionnel réalisé (projet, formation, informations obligatoires), copie remise', c: L => { const r = L.reviews.pro.lm; return r.state === 'Réalisé' && r.copy && !r.eval && !!r.project && !!r.training && D.PRO_INFO.every(i => r.info.includes(i[0])); } },
    { t: 'Hugo : recadrage fondé uniquement sur des faits datés, avec des attentes précises', c: L => { const r = L.reviews.recad.hb; return r.facts.length >= 3 && r.facts.every(f => (D.FACTS.find(x => x[0] === f) || [])[2] === 'fait') && r.expect.length >= 2 && r.expect.every(e => (D.EXPECT.find(x => x[0] === e) || [])[2] === 1); } },
    { t: 'Hugo : entretien en tête-à-tête réalisé, compte rendu remis et point de suivi dans le mois, sans sanction', c: L => { const r = L.reviews.recad.hb; return r.state === 'Réalisé' && r.format === 'oral' && DT.ok(r.follow) && DT.diff(r.at, r.follow) <= 31; } },
  ],
  hints: [
    'Un objectif SMART a un indicateur, une cible chiffrée réaliste et une échéance dans l\'année. « Être plus proactif » n\'a rien de tout cela ; « 100 tickets par semaine » est mesurable mais pousse à clôturer sans résoudre.',
    'Sofiane est au forfait jours : l\'entretien annuel doit aborder sa charge de travail, l\'organisation, l\'articulation avec sa vie personnelle et sa rémunération (art. L. 3121-64 et L. 3121-65). Ajoute aussi le droit à la déconnexion, utile vu l\'astreinte.',
    'L\'entretien de parcours professionnel de Léa ne porte pas sur sa performance : décoche l\'évaluation, note son projet (vers les systèmes), associe la formation Linux, coche les quatre informations obligatoires (VAE, CPF, abondements, CEP), puis remets la copie.',
    'Recadrage d\'Hugo : garde les quatre faits datés, retire les jugements, la spéculation sur sa vie privée et la comparaison avec Léa. Attentes : les trois comportements précis. Forme : tête-à-tête et compte rendu ; suivi au 15 mars. Un avertissement est une sanction : pas ici, pas seul.',
  ],
  solutionSteps: [
    'Entretiens › Annuels › Sofiane : supprime « Être plus proactif » ; ajoute relève pare-feu (5 changements, 30/06/2027), MTTR Wi-Fi (60 min, 31/12/2027), procédures (6, 30/09/2027). Coche les cinq thèmes. Mène l\'entretien, puis partage.',
    'Léa : supprime « 100 tickets par semaine » ; ajoute FCR 70 % (31/12/2027), 12 articles (31/10/2027), 3 modules systèmes (30/11/2027). Mène l\'entretien, puis partage.',
    'Parcours professionnel de Léa : projet « administratrice systèmes », formation Linux avancée, les quatre informations, sans évaluation. Mène l\'entretien, remets la copie.',
    'Recadrage d\'Hugo : faits f1 à f4, attentes e1 à e3, tête-à-tête, suivi le 15/03/2027. Mène l\'entretien.',
  ],
  solve: L => S4(L) },

// ===================================================================== 5
{ id: 'lead-5', n: 5, title: 'Recruter sans se tromper', level: 'Intermédiaire', mins: 30, tag: 'Fiche de poste, annonce, grille, intégration', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'hiring' },
  setup: chain(5),
  brief: `<p>Lundi 1<sup>er</sup> mars 2027. Le budget 2027 ouvre un poste d'<b>administrateur systèmes et cloud</b> pour soulager Nathalie et porter la migration. La recrue doit arriver le <b>3 mai</b>.</p>
  <ul><li>Finalise la <b>fiche de poste</b> avec Laura Bonnet : missions réelles (astreinte comprise), statut, fourchette dans la grille interne, période d'essai.</li>
  <li>Nettoie l'<b>annonce</b> rédigée en hâte par un collègue : elle contient des mentions illégales.</li>
  <li>Fixe la <b>grille d'entretien</b> avant de comparer les candidats : critères liés au poste uniquement, pondérés.</li>
  <li>Retiens le meilleur candidat selon cette grille, réponds aux autres et prépare un <b>plan d'intégration</b> sûr.</li></ul>
  <p>L'outil condense les étapes : dans la réalité, publication, entretiens et choix s'étalent sur trois semaines.</p>`,
  objectives: [
    { t: 'Fiche de poste validée : missions réelles dont l\'astreinte, statut cadre, fourchette dans la grille, essai de 4 mois', c: L => L.hiring.job.state === 'Validée' && D.jobIssues(L).length === 0 },
    { t: 'Annonce publiée sans aucune mention discriminatoire, avec H/F, rémunération et astreinte', c: L => L.hiring.ad.state === 'Publiée' && !D.SNIPS.some(s => s[2] === 'discr' && L.hiring.ad.on.includes(s[0])) && D.SNIPS.filter(s => s[2] === 'req').every(s => L.hiring.ad.on.includes(s[0])) },
    { t: 'Grille verrouillée : critères liés au poste, 100 %, technique d\'au moins 40 %', c: L => L.hiring.gridLocked && D.gridIssues(L).length === 0 },
    { t: 'Le candidat retenu est le premier de la grille (Amina Diallo) et les autres ont reçu une réponse', c: L => L.hiring.chosen === D.ranking(L)[0].c.id && L.hiring.chosen === 'C2' && L.hiring.letters },
    { t: 'Plan d\'intégration validé : parrain pair, jalons jusqu\'au bilan avant la fin de l\'essai', c: L => L.hiring.onb.state === 'Validé' && D.onbIssues(L).length === 0 },
    { t: 'Moindre privilège : compte standard à J-1, compte d\'administration séparé en semaine 2, jamais Admins du domaine à J1', c: L => { const o = L.hiring.onb.on; return o.includes('ob2') && o.includes('ob6') && !o.includes('ob9'); } },
  ],
  hints: [
    'Fiche de poste : les missions réelles (virtualisation, sauvegardes, cloud, astreinte, automatisation), pas le standard ni la paie. Statut cadre : grille 40 000 – 50 000 € et période d\'essai de 4 mois au plus (art. L. 1221-19).',
    'Annonce : l\'âge (« jeune », « moins de 35 ans »), la nationalité, l\'apparence physique et la situation de famille sont des critères discriminatoires (art. L. 1132-1, L. 5321-2). Gardez H/F, la rémunération et l\'astreinte : elles sont attendues.',
    'Grille : « feeling » et âge n\'ont pas de lien avec l\'emploi (art. L. 1221-6) : 0 %. Chaque compétence technique au moins 10 %, technique au moins 40 %, aucun critère secondaire au-delà de 25 %. Le classement se recalcule : retiens le premier.',
    'Intégration : J-7, J-1 compte standard, J1 accueil et parrain (Julien, par exemple), S1 charte, S2 compte adm- via le bastion, M1 rapport d\'étonnement, M3 bilan avant la fin de l\'essai. Retire « Admins du domaine à J1 » et « astreinte dès la première semaine ».',
  ],
  solutionSteps: [
    'Recrutement › Fiche de poste : statut Cadre, 42 000 – 48 000 € brut, missions m1 à m5, essai 4 mois. Valider.',
    'Annonce : décoche « Jeune et dynamique » et « Nationalité française exigée » ; coche rémunération, astreinte, ouverture handicap et soirs de match. Publier.',
    'Grille : virtualisation 25, Linux 15, cloud 15, communication 15, motivation 20, disponibilité 10, feeling 0, âge 0. Verrouiller.',
    'Candidats : retiens Amina Diallo (premier score), envoie les réponses aux autres.',
    'Intégration : retire ob9, ajoute ob2, ob4, ob5, ob6, ob7, ob8, parrain Julien Petit. Valider.',
  ],
  solve: L => S5(L) },

// ===================================================================== 6
{ id: 'lead-6', n: 6, title: 'Ondalis, partenaire ou salarié déguisé ?', level: 'Avancé', mins: 35, tag: 'Infogérance, indicateurs, pénalités, marchandage, réversibilité', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'vendor' },
  setup: chain(6),
  brief: `<p>Lundi 8 mars 2027. Le rapport mensuel d'Ondalis pour février affiche « GTR P1 respectée : 100 % ». Antoine Renaud se souvient pourtant de la porte 4 bloquée pendant l'entrée du public le 20 février.</p>
  <ul><li>Relis les tickets avec la <b>matrice de priorité</b> et la <b>clause d'exclusion</b> du contrat CT-ONDA-2024-02, recalcule les indicateurs et notifie les pénalités dues (2 % de la redevance par P1 hors délai, plafond 10 %).</li>
  <li>Marion Chevalier (RSSI) t'alerte : Bastien Guérin, technicien d'Ondalis présent quatre jours par semaine, travaille « comme un membre de l'équipe ». Corrige chaque <b>indice de subordination</b> avant qu'il ne devienne un délit de marchandage.</li>
  <li>Convoque le <b>comité de pilotage</b> trimestriel et exige enfin un <b>plan de réversibilité</b>.</li></ul>`,
  objectives: [
    { t: 'Tickets requalifiés selon le contrat (porte 4 en P1, panne matérielle non exclue, fibre opérateur exclue) et rapport contesté', c: L => tq(L, 'ONDA-4552').prio === 'P1' && !tq(L, 'ONDA-4533').excl && tq(L, 'ONDA-4563').excl && /^Contesté/.test(L.vendor.report) },
    { t: 'Pénalités de février notifiées en recommandé, au montant contractuel exact', c: L => !!L.vendor.penalty && near(L.vendor.penalty.amount, D.penaltyTruth(), 0.5) },
    { t: 'Plus de lien de subordination : demandes par le portail, hors organigramme, congés gérés par Ondalis, compte prestataire, hors entretiens annuels', c: L => ['p1', 'p2', 'p3', 'p5', 'p7'].every(p => L.vendor.pres[p]) },
    { t: 'Facturation au forfait par unités d\'œuvre, avec livrables, au lieu de la régie au temps passé', c: L => !!L.vendor.pres.p4 },
    { t: 'COPIL convoqué : bons participants, indicateurs, pénalités, plan d\'amélioration et réversibilité à l\'ordre du jour', c: L => L.vendor.copil.state === 'Convoqué' && D.copilIssues(L).length === 0 },
    { t: 'Plan de réversibilité demandé (configurations, documentation, inventaire, secrets, transfert) avec un exercice daté', c: L => !!L.vendor.rev.state && ['r1', 'r2', 'r3', 'r4', 'r5'].every(r => L.vendor.rev.items.includes(r)) && DT.ok(L.vendor.rev.test) },
  ],
  hints: [
    'Onglet <b>Rapport mensuel</b> : compare la priorité déclarée par Ondalis à la matrice du contrat. Des terminaux de contrôle d\'accès hors ligne pendant l\'entrée du public, c\'est la définition d\'un P1.',
    'Clause d\'exclusion : une fibre de l\'opérateur d\'Aurora coupée par des travaux est hors périmètre ; une alimentation de contrôleur absente du stock de pièces, non : c\'est l\'obligation de maintenance d\'Ondalis (art. 7.2).',
    'Deux P1 hors GTR de 4 h : 2 × 2 % × 6 200 € = 248 €, sous le plafond de 620 €. Notification en lettre recommandée avec accusé de réception, dans les 30 jours suivant le rapport.',
    'Onglet <b>Présence sur site</b> : corrige tous les indices sauf le badge prestataire, qui est normal. COPIL : Karim, toi, la directrice de compte Ondalis, avant fin mars, avec les quatre points utiles. Réversibilité : les six livrables et un exercice à l\'automne.',
  ],
  solutionSteps: [
    'Prestataires › Rapport mensuel : ONDA-4552 en P1 ; ONDA-4533 « Exclusion non fondée » ; laisse ONDA-4563 exclu. Contester le rapport.',
    'Pénalités : 248 € (deux P1 hors délai), notification par lettre recommandée avec accusé de réception.',
    'Présence sur site : corrige p1, p2, p3, p4 (avenant au forfait), p5 et p7 ; laisse p6.',
    'COPIL : 30 mars, Karim, toi, Mélanie Faure ; indicateurs, pénalités, plan d\'amélioration, réversibilité. Convoquer.',
    'Réversibilité : r1 à r6, exercice le 15 octobre 2027. Demander le plan.',
  ],
  solve: L => S6(L) },

// ===================================================================== 7
{ id: 'lead-7', n: 7, title: 'Le comité de direction du 6 avril', level: 'Avancé', mins: 35, tag: 'Indicateurs justes, risques, note de synthèse', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'report' },
  setup: chain(7),
  brief: `<p>Vendredi 2 avril 2027. Karim présente le bilan du premier trimestre au comité de direction mardi. Il te demande « une page et un tableau de bord que Gérard comprend en une minute ».</p>
  <ul><li>Le brouillon du tableau de bord mélange indicateurs techniques, un classement nominatif et une disponibilité fausse.</li>
  <li>Recalcule toi-même à partir du <b>journal des incidents</b> (maintenances planifiées exclues), de l'<b>inventaire</b> des serveurs et du <b>suivi budgétaire</b>.</li>
  <li>Sélectionne les trois risques les plus critiques du registre.</li>
  <li>Rédige la <b>note de synthèse</b> : un message principal, trois messages traduits en enjeux métier, une décision demandée.</li></ul>`,
  objectives: [
    { t: 'Disponibilité de la billetterie en ligne au T1 juste (maintenance planifiée exclue) : 99,86 %', c: L => tileOk(L, 'avail') },
    { t: 'MTTR juste sur les incidents non planifiés : 80 minutes', c: L => tileOk(L, 'mttr') },
    { t: 'Incidents majeurs (3) et risques critiques (3) justes', c: L => tileOk(L, 'major') && tileOk(L, 'risk') },
    { t: 'Dette technique (2 serveurs sans correctifs) et budget consommé (29,0 %) justes', c: L => tileOk(L, 'debt') && tileOk(L, 'budget') },
    { t: 'Tableau de bord de direction : ni indicateur technique ni classement nominatif', c: L => L.report.tiles.length >= 5 && !L.report.tiles.some(t => BADT.includes(t.id)) },
    { t: 'Les trois risques présentés sont les plus critiques du registre', c: L => same(L.report.top, D.RISKS.filter(r => r.s >= 12).map(r => r.id)) },
    { t: 'Note d\'une page envoyée au comité : message métier, trois messages traduits, une décision chiffrée', c: L => { const n = L.report.note; return n.state === 'Envoyée' && n.h === 'h1' && n.msgs.length === 3 && n.msgs.every(m => (D.MESSAGES.find(x => x[0] === m) || [])[2] === 1) && n.dec === 'd1' && ['kh', 'gb2', 'cd'].every(w => n.to.includes(w)); } },
  ],
  hints: [
    'Disponibilité : additionne les indisponibilités <b>non planifiées</b> de la billetterie (72 + 25 + 90 min), rapporte-les aux 90 jours du trimestre (129 600 min). La maintenance annoncée du 17 février ne compte pas.',
    'MTTR : moyenne des durées des huit incidents non planifiés, tous services. Majeurs : la colonne dédiée. Dette : serveurs dont la fin de support est passée au 31 mars, sans support étendu payé.',
    'Budget : 68 500 € consommés sur 236 084 € de fonctionnement. Retire la charge CPU et le classement nominatif ; ajoute MTTR, majeurs, dette, budget, risques. Les trois risques à 12 de criticité vont au comité.',
    'Note : le message principal en enjeux (h1), les trois messages sans jargon (m1, m2, m3), la décision d1 ; destinataires Karim, Gérard Blanc, Claire Dubois.',
  ],
  solutionSteps: [
    'Reporting › Tableau de bord : retire « Charge CPU » et « Tickets par technicien ».',
    'Saisis disponibilité 99,86 ; ajoute MTTR 80, incidents majeurs 3, serveurs sans correctifs 2, budget 29,0, risques critiques 3.',
    'Risques : coche R1, R2 et R4.',
    'Note de synthèse : h1, m1, m2, m3, décision d1, destinataires Karim, Gérard Blanc, Claire Dubois. Envoyer.',
  ],
  solve: L => S7(L) },

// ===================================================================== 8
{ id: 'lead-8', n: 8, title: 'La semaine où tout lâche', level: 'Avancé', mins: 45, tag: 'Boss : absence, charge, arbitrage, conflit, santé', routers: {}, consoles: ['mgr'], firstWindow: 'c:mgr', console: { start: 'home' },
  setup: chain(8),
  brief: `<p>Lundi 12 avril 2027, 8 h 30. Laura Bonnet t'informe que <b>Nathalie est en arrêt de travail jusqu'au 30 avril</b>. Elle était d'astreinte la semaine prochaine et portait la migration Proxmox, les sauvegardes et l'exploitation systèmes.</p>
  <p>Dans la nuit, Quentin a écrit dans le canal de l'équipe que Sofiane « bricole le pare-feu sans passer en CAB ». Sofiane a répondu. Huit personnes ont lu l'échange. Ce matin, Léa et Hugo demandent tous les deux la semaine du 19 avril, et la DRH relance pour le SIRH.</p>
  <ul><li>Remets l'astreinte du T2 en conformité et préviens la personne concernée.</li>
  <li>Réaffecte les activités de Nathalie sans dépasser 100 % de charge pour personne et arbitre le portefeuille du trimestre face à la capacité réelle.</li>
  <li>Traite les congés, le conflit et la santé au travail comme un manager, puis rends compte à Karim.</li></ul>`,
  objectives: [
    { t: 'Astreinte du T2 conforme et programmation individuelle renvoyée après la réaffectation', c: L => D.quarterIssues(L, 'T2').length === 0 && (Q.week(L, 'S16').pid !== 'nr') && !!L.oncall.notified.S16 && L.oncall.notified.S16 >= '2027-04-12' && !Q.week(L, 'S16').changed },
    { t: 'Charge : personne au-delà de 100 %, chaque activité d\'exploitation a un titulaire présent et autonome', c: L => ['ql', 'sb', 'jp'].every(p => D.load(L, p) <= 100) && ['run-net', 'run-sys', 'bkp', 'run-id'].every(a => D.actOwners(L, a).length > 0) },
    { t: 'Portefeuille dans la capacité réelle (85 j-h), projets de sécurité maintenus, SIRH soumis à l\'arbitrage du comité', c: L => D.pfLoad(L) <= D.capacity(L) && D.capacity(L) === 85 && L.pf.P5 === 'Retenu' && L.pf.P6 === 'Retenu' && L.pf.P3 === 'Arbitrage CODIR' },
    { t: 'Congés traités : Service Desk couvert chaque jour, refus motivé avec une autre période proposée', c: L => !L.leaves.some(a => a.state === 'Demandé') && D.sdCoverage(L, '2027-04-19', '2027-04-23').length === 0 && L.leaves.filter(a => a.state === 'Refusé').every(a => a.motif && DT.ok(a.alt)) },
    { t: 'Conflit Quentin – Sofiane : entretiens séparés, réunion à trois, accord écrit, suivi programmé', c: L => D.CONFLICT_STEPS.every(s => L.crisis.steps.includes(s[0])) },
    { t: 'Santé au travail : RH informée, document unique mis à jour, médecin du travail proposé, retour préparé', c: L => D.HEALTH.every(h => L.crisis.health.includes(h[0])) },
    { t: 'Note de situation envoyée à Karim : factuelle, sans détail médical ni mise en cause personnelle, avec la décision attendue', c: L => { const n = L.crisis.note; return n.state === 'Envoyée' && n.to === 'kh' && n.items.length >= 4 && n.items.every(i => (D.CRISIS_NOTE.find(x => x[0] === i) || [])[2] === 1) && n.items.includes('ask'); } },
  ],
  hints: [
    'Commence par l\'<b>astreinte</b> : semaine 16, Nathalie absente. Sofiane (S15) et Julien (S17) l\'encadrent : ni l\'un ni l\'autre. Amina arrive le 3 mai et n\'est pas habilitée. Reste Quentin. Préviens-le (moins de 15 jours : circonstance exceptionnelle, au moins un jour franc).',
    'Capacité : 100 j-h moins les 15 de Nathalie. Les projets de sécurité (P5, P6) ne se reportent pas sur une décision de charge. Le SIRH et les écrans de la boutique sont des demandes métier : c\'est au comité de direction de trancher, pas à toi. Rephase la migration Proxmox.',
    'Charge : les sauvegardes vont à Julien (autonome depuis le binômage de janvier) ; libère sa part sur la migration rephasée. L\'exploitation systèmes peut aller à Sofiane, libéré du SIRH. Congés : valide l\'un, refuse l\'autre avec motif et une autre période.',
    'Conflit : deux entretiens séparés, puis la réunion à trois, l\'accord écrit, le suivi. Santé : RH, document unique, médecin du travail, entretien de retour ; jamais de travail ni de question médicale pendant l\'arrêt. Note à Karim : faits, mesures, décision attendue.',
  ],
  solutionSteps: [
    'Astreintes › Planning T2 : S16 → Quentin Lemaire, puis « Envoyer la programmation individuelle ».',
    'Arbitrage : P1 « Rephasé », P3 et P4 « Arbitrage CODIR » ; P2, P5, P6 restent retenus (67 j-h sur 85).',
    'Charge : Julien sauvegardes 20 %, migration 0 % ; Sofiane exploitation systèmes 30 %.',
    'Congés : valide Léa, refuse Hugo (motif : couverture du Service Desk ; autre période à partir du 3 mai).',
    'Situations › Conflit : entretien Quentin, entretien Sofiane, réunion à trois, accord écrit, suivi.',
    'Situations › Santé : informer RH, médecin du travail, document unique, entretien de retour.',
    'Note de situation : absence, astreinte, portefeuille, conflit, décision attendue ; à Karim. Envoyer.',
  ],
  solve: L => S8(L) },
];
})(typeof window !== 'undefined' ? window : globalThis);
