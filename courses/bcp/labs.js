/* Uptime · Continuité d'activité — 8 missions. Objectifs vérifiés sur l'état réel (L), jamais sur la frappe. */
(function (G) {
'use strict';
const B = G.BCP;
const o = (t, c) => ({ t, c });
const ev = (L, k, p) => B.ev(L, k, p);
const first = (L, k, p) => L.ev.find(e => e.k === k && (!p || p(e)));

/* ---------------------------------------------------------------------- solutions console réutilisées par les setups */
function solveBia(L) {
  const b = L.bia;
  b.billet.grid = B.clone(B.PROCS.billet.grid);
  Object.assign(b.billet, { pdma: 15, rto: 120, rpo: 15, tier: 1 });
  for (const a of ['DNS', 'RES']) if (!b.billet.apps.includes(a)) b.billet.apps.push(a);
  for (const s of ['PSP', 'OND']) if (!b.billet.sup.includes(s)) b.billet.sup.push(s);
  if (!b.acces.procs.includes('billet')) b.acces.procs.push('billet');
  Object.assign(b.acces, { rto: 30, rpo: 15, tier: 1 });
  Object.assign(b.paie, { rto: 1440, rpo: 1440, tier: 3 });
  b.fourn.tier = 4;
  B.signBia(L, 'billet'); B.signBia(L, 'acces');
  for (const id of ['boutique', 'paie', 'fourn', 'mail']) B.signBia(L, id);
}
function solveStrategy(L) {
  B.setStrategy(L, 'billet', 'tiede');
  B.setStrategy(L, 'acces', 'degrade'); B.setMbco(L, 'acces', 60);
  B.setStrategy(L, 'boutique', 'degrade'); B.setMbco(L, 'boutique', 70);
  B.setStrategy(L, 'paie', 'fournisseur'); B.requestAttest(L, 'paie');
  B.setStrategy(L, 'fourn', 'froid');
  B.setStrategy(L, 'mail', 'degrade'); B.setMbco(L, 'mail', 50);
  B.approveStrategy(L);
}
function solvePlans(L) {
  L.pra.steps = B.PRA_ORDER.slice();
  B.setReflex(L, 'siege', { trigger: 'seuil', owner: 'coord', plan: 'pra-bil' });
  L.reflex.siege.actions = ['convoquer', 'ondalis', 'main', 'stade'];
  B.setReflex(L, 'cyber', { trigger: 'seuil', owner: 'coord', noFailover: true });
  L.reflex.cyber.actions = ['convoquer', 'isoler', 'main', 'anssi'];
  B.setContact(L, 'decideur', { deputy: 'lea' });
  B.setContact(L, 'coord', { deputy: 'quentin' });
  B.setContact(L, 'porte', { deputy: 'thomas' });
  B.setContact(L, 'stade', { mobile: true });
  B.setContact(L, 'scribe', { who: 'hugo', deputy: 'lea', mobile: true });
  B.setContact(L, 'hebergeur', { deputy: 'ondalis_rc', mobile: true });
  B.exportContacts(L);
  B.setCellPlace(L, { repli: 'stade', bridge: 'pont' });
  B.setComm(L, 'clients', { channel: 'statut' }); B.validateComm(L, 'clients', 'ines');
  B.setComm(L, 'personnel', { channel: 'sms' }); B.validateComm(L, 'personnel', 'ines');
  B.addExercise(L, { type: 'table', goal: 'decision', date: '2027-02-10', scenario: 'Perte du siège un samedi de match' });
  B.addExercise(L, { type: 'technique', goal: 'restore', date: '2027-03-17', scenario: 'Restauration chronométrée de la billetterie' });
  B.addExercise(L, { type: 'reelle', goal: 'rto', date: '2027-05-19', scenario: 'Bascule réelle planifiée de la billetterie' });
  B.publishPca(L);
}
/* ---------------------------------------------------------------------- états techniques réutilisés */
function healthyReplication(L) {
  const p1 = L.h['sql-bil01'].pg, p2 = L.h['sql-bil02'].pg;
  p1.slots.secours_bil02 = { name: 'secours_bil02', active: true, restart: p1.lsn, lost: false };
  p1.auto.max_slot_wal_keep_size = '64GB'; p1.applied.max_slot_wal_keep_size = '64GB';
  Object.assign(p2, { lsn: p1.lsn, rows: p1.rows, lastTx: p1.lastTx, signal: true, slotName: 'secours_bil02', base: 'B-init', recvErr: '', streaming: false,
    conninfo: 'user=replicator passfile=/var/lib/postgresql/.pgpass channel_binding=prefer host=10.20.10.21 port=5432 application_name=sql_bil02 sslmode=prefer' });
  p2.log = []; p1.lastTx = -6;
  B.syncReplication(L);
}
function healthyVrrp(L) {
  for (const [n, prio] of [['web-sec01', 150], ['web-sec02', 100]]) {
    L.h[n].files['/etc/keepalived/keepalived.conf'].body = B.KA_CONF(n, 51, prio, true);
    L.h[n].svc.keepalived.enabled = true; L.h[n].log.keepalived = [];
    B.startKeepalived(L, n, true);
  }
  B.elect(L, true);
}
function lowTtl(L) {
  B.dnsUpdate(L, [{ op: 'delete', label: 'billetterie' }, { op: 'add', label: 'billetterie', ttl: 300, ip: B.PUBLIC.siege }, { op: 'delete', label: 'api' }, { op: 'add', label: 'api', ttl: 300, ip: B.PUBLIC.siege }]);
  L.dns.cache.resolver.billetterie = { ips: [B.PUBLIC.siege], exp: L.t + 240 };
  L.dns.cache.resolver.api = { ips: [B.PUBLIC.siege], exp: L.t + 170 };
}
const at = (L, y, mo, d, h, mi) => { L.epoch = Date.UTC(y, mo - 1, d, h - 1, mi); L.t = 0; };

/* ---------------------------------------------------------------------- prédicats */
const zoneOk = (L, label, ip, maxTtl) => ['ns1', 'ns2'].every(z => { const r = L.dns[z].rr[label]; return r && r.ttl <= maxTtl && r.ips.length === 1 && r.ips[0] === ip; });
const repl = (L, sb) => L.h[sb].pg.role === 'standby' && L.h[sb].pg.streaming;
const loadedKa = (L, n) => L.h[n].svc.keepalived.active && L.h[n].ka.running;
const firstGel = L => first(L, 'allowconn', e => e.host === 'sql-bil01' && !e.allow);

const LABS = [
/* ====================================================================== 1 */
{
  id: 'bcp-1', n: 1, title: 'Cartographier l’impact', level: 'Fondation', mins: 20,
  routers: {}, consoles: ['bcm'], firstWindow: 'c:bcm', route: 'bia',
  brief: `<p>Karim t’a confié le classeur de l’analyse d’impact (BIA) de 2023 : incomplet, et faux par endroits. Le comité de pilotage veut une BIA <b>validée par les responsables de processus</b> avant de parler de stratégie et de budget.</p>
<ul><li>Complète la <b>grille d’impact de la billetterie</b> à partir de l’entretien de Thomas (module <i>Analyse d’impact › Entretiens</i>).</li>
<li>Fixe pour chaque processus un <b>RTO</b> et un <b>RPO</b> conformes à la politique : RTO ≤ moitié de la DMIA, RPO ≤ PDMA.</li>
<li>Déclare les <b>dépendances</b> (applications, fournisseurs, autres processus) et la <b>criticité</b> issue de la DMIA.</li>
<li>Fais <b>valider</b> la BIA de la billetterie par Thomas et celle du contrôle d’accès par Sofiane.</li></ul>`,
  objectives: [
    o('Grille d’impact de la billetterie conforme à l’entretien de Thomas (DMIA calculée : 4 h)', L => B.gridMatches(L, 'billet') && B.dmia(L, 'billet') === 240),
    o('Billetterie : PDMA 15 min, RTO ≤ 2 h et RPO ≤ 15 min', L => { const b = L.bia.billet; return b.pdma === 15 && b.rto != null && b.rto <= 120 && b.rpo != null && b.rpo <= 15; }),
    o('Dépendances de la billetterie complètes (BIL, DNS, liens inter-sites, PSP, Ondalis) et contrôle d’accès rattaché à la billetterie', L => { const b = L.bia.billet; return ['BIL', 'DNS', 'RES'].every(a => b.apps.includes(a)) && ['PSP', 'OND'].every(s => b.sup.includes(s)) && L.bia.acces.procs.includes('billet'); }),
    o('Six processus : RTO ≤ moitié de la DMIA et RPO ≤ PDMA', L => B.PROC_IDS.every(id => { const b = L.bia[id], d = B.dmia(L, id); return d != null && b.rto != null && b.rto <= d / 2 && b.rpo != null && b.pdma != null && b.rpo <= b.pdma; })),
    o('Criticité de chaque processus cohérente avec sa DMIA', L => B.PROC_IDS.every(id => { const d = B.dmia(L, id); return d != null && L.bia[id].tier === B.tierFor(d); })),
    o('BIA validées par Thomas (billetterie) et Sofiane (contrôle d’accès)', L => L.bia.billet.signed?.by === 'Thomas' && L.bia.acces.signed?.by === 'Sofiane' && B.biaOk(L, 'billet') && B.biaOk(L, 'acces')),
  ],
  hints: [
    'Ouvre <i>Analyse d’impact › Entretiens</i> : chaque phrase de Thomas donne un niveau (0 à 4) pour un critère et un horizon. La DMIA est le premier horizon où un critère atteint 3 « Grave ».',
    'La politique (bandeau du tableau de bord) impose RTO ≤ DMIA / 2 : avec une DMIA de 4 h, le RTO de la billetterie vaut au plus 120 min. La PDMA vient de la dernière phrase de l’entretien.',
    'Le contrôle d’accès a une DMIA d’1 h (sécurité des personnes dès la première heure) : RTO 30 min au plus, criticité 1. Il dépend du processus billetterie. Le règlement des fournisseurs atteint « Grave » à 1 semaine : criticité 4.',
    'Fiche processus : onglet <i>Objectifs</i> (PDMA, RTO, RPO, criticité en minutes), onglet <i>Dépendances</i> (cases à cocher), puis bouton <i>Faire valider</i>. La validation est refusée tant qu’un contrôle reste rouge.',
  ],
  solutionSteps: [
    'Billetterie › Grille : saisir les niveaux de l’entretien (financier 2-3-4-4-4, image 2-3-3-4-4, juridique 0-1-2-3-3, opérationnel 1-2-3-3-4).',
    'Billetterie › Objectifs : PDMA 15, RTO 120, RPO 15, criticité 1. Dépendances : ajouter DNS, liens inter-sites, PSP et Ondalis.',
    'Contrôle d’accès : RTO 30, RPO 15, criticité 1, dépendance au processus billetterie. Paie : RTO 1440. Fournisseurs : criticité 4.',
    'Faire valider la billetterie (Thomas) et le contrôle d’accès (Sofiane), puis les autres processus.',
  ],
  solve: L => solveBia(L),
},
/* ====================================================================== 2 */
{
  id: 'bcp-2', n: 2, title: 'Choisir la stratégie et la payer', level: 'Fondation', mins: 20,
  routers: {}, consoles: ['bcm'], firstWindow: 'c:bcm', route: 'strategies',
  setup: L => { solveBia(L); },
  brief: `<p>La BIA est validée. Karim arrive avec une idée : « un site de secours chaud pour la billetterie, et pour la messagerie on fait confiance à Microsoft ». L’enveloppe votée est de <b>120 k€ par an</b>.</p>
<ul><li>Pour chaque processus, retiens une <b>option de continuité</b> dont le RTO et le RPO atteignables tiennent les cibles de la BIA.</li>
<li>Un <b>mode dégradé</b> n’est recevable qu’avec une <b>capacité minimale (MBCO)</b> chiffrée ; une continuité <b>fournisseur</b> qu’avec une attestation de test de moins de 12 mois.</li>
<li>Fais approuver l’arbitrage par Karim en comité, dans l’enveloppe.</li></ul>`,
  objectives: [
    o('Billetterie : site de secours tiède, qui tient RTO 2 h et RPO 15 min sans surdimensionner', L => L.strat.billet === 'tiede' && B.stratOk(L, 'billet')),
    o('Contrôle d’accès : mode dégradé manuel avec une MBCO entre 60 % et 70 %', L => L.strat.acces === 'degrade' && L.mbco.acces >= 60 && L.mbco.acces <= 70),
    o('Paie : continuité de l’éditeur appuyée par une attestation de test de moins de 12 mois', L => L.strat.paie === 'fournisseur' && B.attestFresh(L, 'paie')),
    o('Six processus couverts par une stratégie conforme à leurs RTO et RPO', L => B.PROC_IDS.every(id => B.stratOk(L, id))),
    o('Coût annuel total dans l’enveloppe de 120 k€', L => B.totalCost(L) <= B.POLICY.budget && B.PROC_IDS.every(id => L.strat[id])),
    o('Arbitrage approuvé par Karim en comité de pilotage, sur les choix en vigueur', L => L.decisions.some(d => d.type === 'strategie' && d.by === 'Karim' && JSON.stringify(d.choices) === JSON.stringify(L.strat))),
  ],
  hints: [
    'Ouvre <i>Stratégies › Arbitrage</i> : le tableau compare, pour chaque processus, le RTO/RPO cible et ce que l’option retenue permet réellement, avec le coût annuel.',
    'Le site chaud tient la billetterie mais coûte 140 k€ à lui seul : au-delà de l’enveloppe. Le tiède (RTO 2 h, RPO 5 min, 46 k€) suffit. Microsoft ne garantit aucun RTO : la messagerie a besoin d’un mode dégradé.',
    'Mode dégradé : saisis la MBCO dans la fiche (contrôle d’accès : 60 % exigés par Sofiane, 70 % possibles). Paie : retiens l’éditeur puis clique <i>Demander une attestation à jour</i> (celle de 2024 a plus de 12 mois).',
    'Quand chaque ligne est verte et le total ≤ 120 k€, clique <i>Soumettre au comité</i> : Karim approuve. Tout changement ultérieur annule l’approbation.',
  ],
  solutionSteps: [
    'Billetterie : site tiède. Contrôle d’accès : mode dégradé, MBCO 60 %. Boutique : mode dégradé, MBCO 70 %.',
    'Paie : continuité fournisseur, puis « Demander une attestation à jour ». Fournisseurs : site froid. Messagerie : mode dégradé, MBCO 50 %.',
    'Vérifier le total (67 k€) puis soumettre au comité : approbation de Karim.',
  ],
  solve: L => solveStrategy(L),
},
/* ====================================================================== 3 */
{
  id: 'bcp-3', n: 3, title: 'La réplication qu’on croyait avoir', level: 'Fondation', mins: 25,
  routers: { 'sql-bil02': {}, 'sql-bil01': {} }, consoles: ['bcm'], firstWindow: 't:sql-bil02', solOrder: ['sql-bil02', 'sql-bil01'],
  setup: L => { at(L, 2026, 12, 14, 9, 30); },
  brief: `<p>Lundi 14 décembre, 9 h 30. En préparant la bascule réelle de mercredi, tu découvres que la réplique de secours <code>sql-bil02</code> (Ondalis) est figée depuis <b>trois jours</b> : le RPO réel de la billetterie n’est pas 5 minutes, mais 76 heures.</p>
<ul><li>Diagnostique sur <code>sql-bil02</code> (journal PostgreSQL, état de récupération, retard).</li>
<li>Reconstruis la réplique avec <code>pg_basebackup</code> depuis <code>sql-bil01</code> (10.20.10.21), avec un <b>slot physique</b> <code>secours_bil02</code> et l’<code>application_name</code> <code>sql_bil02</code>.</li>
<li>Sur le primaire, borne la rétention des slots (<code>max_slot_wal_keep_size</code>), puis constate la réplication et mesure le retard.</li></ul>
<p>Rappel Debian : <code>sudo -u postgres psql</code>, service <code>postgresql@17-main</code>, binaires serveur dans <code>/usr/lib/postgresql/17/bin</code>.</p>`,
  objectives: [
    o('sql-bil02 reconstruit par pg_basebackup depuis sql-bil01, fichiers à postgres, redémarré en standby', L => { const p = L.h['sql-bil02'].pg; return !!p.base && p.owner === 'postgres' && p.running && p.role === 'standby' && B.primaryOf(L, 'sql-bil02') === 'sql-bil01'; }),
    o('Slot physique secours_bil02 créé sur sql-bil01, utilisé et actif', L => { const s = L.h['sql-bil01'].pg.slots.secours_bil02; return !!s && s.active && L.h['sql-bil02'].pg.slotName === 'secours_bil02'; }),
    o('Réplication en streaming constatée dans pg_stat_replication sur sql-bil01', L => repl(L, 'sql-bil02') && ev(L, 'statrepl', e => e.host === 'sql-bil01' && e.rows > 0)),
    o('La réplique s’annonce sous le nom sql_bil02 (application_name)', L => B.appName(L, 'sql-bil02') === 'sql_bil02' && repl(L, 'sql-bil02')),
    o('max_slot_wal_keep_size borné et appliqué sur sql-bil01', L => { const v = B.unitSize(L.h['sql-bil01'].pg.applied.max_slot_wal_keep_size); return v > 0 && v <= 200 * 1073741824; }),
    o('Retard de réplication mesuré une fois le flux rétabli', L => ev(L, 'lag', e => e.streaming && (e.host === 'sql-bil01' || e.host === 'sql-bil02') && e.t >= (first(L, 'basebackup')?.t ?? Infinity))),
  ],
  hints: [
    'Commence par <code>pg_lsclusters</code> puis <code>sudo tail -n 4 /var/log/postgresql/postgresql-17-main.log</code> : « requested WAL segment … has already been removed » signifie que le primaire a recyclé le WAL dont la réplique avait besoin. Elle ne rattrapera jamais seule.',
    'Il faut repartir d’une copie fraîche : arrête le service, supprime le répertoire de données (en tant que postgres), puis <code>pg_basebackup</code> en tant que postgres. Sans <code>-R</code>, pas de <code>standby.signal</code> ; sans slot, le même incident reviendra.',
    '<code>sudo -u postgres pg_basebackup -d "host=10.20.10.21 user=replicator application_name=sql_bil02" -D /var/lib/postgresql/17/main -X stream -C -S secours_bil02 -R -c fast -P -v</code>, puis <code>sudo systemctl start postgresql@17-main</code>.',
    'Sur sql-bil01 : <code>ALTER SYSTEM SET max_slot_wal_keep_size = \'64GB\';</code> puis <code>SELECT pg_reload_conf();</code>. Vérifie <code>pg_stat_replication</code> et <code>pg_replication_slots</code>, et mesure le retard avec <code>pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn)</code>.',
  ],
  solution: {
    'sql-bil02': [
      'pg_lsclusters',
      'sudo tail -n 4 /var/log/postgresql/postgresql-17-main.log',
      'sudo -u postgres psql -c "SELECT pg_is_in_recovery(), pg_last_wal_replay_lsn(), now() - pg_last_xact_replay_timestamp() AS retard;"',
      'sudo systemctl stop postgresql@17-main',
      'sudo -u postgres rm -rf /var/lib/postgresql/17/main',
      'sudo -u postgres pg_basebackup -d "host=10.20.10.21 user=replicator application_name=sql_bil02" -D /var/lib/postgresql/17/main -X stream -C -S secours_bil02 -R -c fast -P -v',
      'sudo -u postgres cat /var/lib/postgresql/17/main/postgresql.auto.conf',
      'sudo systemctl start postgresql@17-main',
      'pg_lsclusters',
      'sudo -u postgres psql -x -c "SELECT status, sender_host, slot_name FROM pg_stat_wal_receiver;"',
      'sudo -u postgres psql -c "SELECT pg_is_in_recovery(), now() - pg_last_xact_replay_timestamp() AS retard;"',
    ].join('\n'),
    'sql-bil01': [
      'sudo -u postgres psql -x -c "SELECT application_name, client_addr, state, sync_state, replay_lag FROM pg_stat_replication;"',
      'sudo -u postgres psql -c "SELECT slot_name, active, restart_lsn, wal_status FROM pg_replication_slots;"',
      'sudo -u postgres psql -c "SHOW max_slot_wal_keep_size;"',
      'sudo -u postgres psql -c "ALTER SYSTEM SET max_slot_wal_keep_size = \'64GB\';"',
      'sudo -u postgres psql -c "SELECT pg_reload_conf();"',
      'sudo -u postgres psql -c "SELECT slot_name, wal_status, safe_wal_size FROM pg_replication_slots;"',
      'sudo -u postgres psql -c "SELECT application_name, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS retard_octets FROM pg_stat_replication;"',
      'sudo grep replication /etc/postgresql/17/main/pg_hba.conf',
      'df -h /var/lib/postgresql',
    ].join('\n'),
  },
},
/* ====================================================================== 4 */
{
  id: 'bcp-4', n: 4, title: 'Une seule adresse, un seul maître', level: 'Intermédiaire', mins: 25,
  routers: { 'web-sec02': {}, 'web-sec01': {} }, consoles: ['bcm'], firstWindow: 't:web-sec01', solOrder: ['web-sec02', 'web-sec01'],
  setup: L => { at(L, 2026, 12, 14, 14, 0); },
  brief: `<p>Au site de secours, les deux frontaux <code>web-sec01</code> et <code>web-sec02</code> partagent l’adresse virtuelle <b>10.60.20.10</b> grâce à keepalived (VRRP, instance <code>VI_BIL</code>). Ce matin, la supervision d’Ondalis signale la VIP <b>sur les deux machines à la fois</b>.</p>
<ul><li>Trouve pourquoi les deux nœuds se croient maîtres, et corrige.</li>
<li><code>web-sec01</code> doit être le maître préféré ; <code>web-sec02</code> prend le relais si nginx tombe (script <code>chk_nginx</code> suivi sur les deux nœuds).</li>
<li>Valide la configuration avec <code>keepalived -t</code>, active le service au démarrage, puis <b>éprouve</b> la bascule : arrête nginx sur web-sec01, constate la VIP sur web-sec02, relance nginx.</li></ul>`,
  objectives: [
    o('Les deux nœuds annoncent le même virtual_router_id (51) dans la configuration chargée', L => loadedKa(L, 'web-sec01')?.vrid === 51 && loadedKa(L, 'web-sec02')?.vrid === 51),
    o('Un seul maître : la VIP 10.60.20.10 n’est portée que par un nœud', L => B.vipHolders(L).length === 1),
    o('web-sec01 prioritaire et maître de la VIP', L => { const a = loadedKa(L, 'web-sec01'), b = loadedKa(L, 'web-sec02'); return !!a && !!b && a.prio > b.prio && B.vipHolders(L).join() === 'web-sec01'; }),
    o('nginx suivi par chk_nginx sur les deux nœuds', L => !!loadedKa(L, 'web-sec01')?.track && !!loadedKa(L, 'web-sec02')?.track),
    o('Bascule éprouvée : VIP observée sur web-sec02 pendant l’arrêt de nginx sur web-sec01, nginx relancé ensuite', L => ev(L, 'vip', e => e.host === 'web-sec02' && e.has && !e.nginx1 && e.holders.length === 1) && L.h['web-sec01'].svc.nginx.active),
    o('keepalived activé au démarrage et configuration validée par keepalived -t sur les deux nœuds', L => ['web-sec01', 'web-sec02'].every(n => L.h[n].svc.keepalived.enabled && ev(L, 'katest', e => e.host === n && e.ok))),
  ],
  hints: [
    'Regarde <code>ip -br addr show ens18</code> sur les deux nœuds, puis <code>sudo journalctl -u keepalived -n 6 --no-pager</code>. Deux maîtres simultanés : soit ils ne s’entendent pas (multicast filtré), soit ils ne parlent pas du même routeur virtuel.',
    'Compare <code>grep -E "virtual_router_id|priority|track_script" /etc/keepalived/keepalived.conf</code> sur chaque nœud. Un VRID différent fait deux instances VRRP distinctes : chacune est seule, donc maître.',
    'Sur web-sec02, réécris la configuration complète (VRID 51, priorité 100, bloc <code>track_script { chk_nginx }</code>) avec <code>sudo tee /etc/keepalived/keepalived.conf &lt;&lt;\'EOF\'</code>. Sur web-sec01, <code>sudo sed -i \'s/priority 100/priority 150/\' …</code>. Puis <code>sudo keepalived -t</code> et <code>sudo systemctl restart keepalived</code>.',
    'Test : <code>sudo systemctl stop nginx</code> sur web-sec01, <code>sleep 5</code>, puis <code>ssh web-sec02 ip -br addr show ens18</code> ; relance nginx. N’oublie pas <code>sudo systemctl enable keepalived</code> sur web-sec02.',
  ],
  solution: {
    'web-sec02': [
      'ip -br addr show ens18',
      'sudo journalctl -u keepalived -n 6 --no-pager',
      'grep -E "virtual_router_id|priority|track_script" /etc/keepalived/keepalived.conf',
      "sudo tee /etc/keepalived/keepalived.conf > /dev/null <<'EOF'",
      '! Configuration File for keepalived — web-sec02',
      'global_defs {',
      '    router_id web-sec02',
      '    enable_script_security',
      '    script_user keepalived_script',
      '}',
      'vrrp_script chk_nginx {',
      '    script "/usr/bin/pgrep -x nginx"',
      '    interval 2',
      '    fall 2',
      '    rise 2',
      '}',
      'vrrp_instance VI_BIL {',
      '    state BACKUP',
      '    interface ens18',
      '    virtual_router_id 51',
      '    priority 100',
      '    advert_int 1',
      '    virtual_ipaddress {',
      '        10.60.20.10/24 dev ens18',
      '    }',
      '    track_script {',
      '        chk_nginx',
      '    }',
      '}',
      'EOF',
      'sudo keepalived -t',
      'sudo systemctl enable keepalived',
      'sudo systemctl restart keepalived',
      'systemctl is-active keepalived',
    ].join('\n'),
    'web-sec01': [
      'ip -br addr show ens18',
      'grep -E "virtual_router_id|priority" /etc/keepalived/keepalived.conf',
      "sudo sed -i 's/priority 100/priority 150/' /etc/keepalived/keepalived.conf",
      'sudo keepalived -t',
      'sudo systemctl restart keepalived',
      'sleep 5',
      'ip -br addr show ens18',
      'sudo journalctl -u keepalived -n 4 --no-pager',
      'sudo systemctl stop nginx',
      'sleep 5',
      'ip -br addr show ens18',
      'ssh web-sec02 ip -br addr show ens18',
      'sudo systemctl start nginx',
      'sleep 5',
      'ip -br addr show ens18',
      'systemctl is-enabled keepalived',
    ].join('\n'),
  },
},
/* ====================================================================== 5 */
{
  id: 'bcp-5', n: 5, title: 'Écrire le plan qu’on lira à 3 heures du matin', level: 'Intermédiaire', mins: 35,
  routers: {}, consoles: ['bcm'], firstWindow: 'c:bcm', route: 'plans',
  setup: L => { solveBia(L); solveStrategy(L); },
  brief: `<p>Stratégies approuvées. Reste à écrire ce que les gens feront <b>le jour J</b>, quand le siège est noir et que la moitié des outils manque. Le PCA 0.4 est un brouillon : il ne peut pas être publié en l’état.</p>
<ul><li><b>PRA billetterie</b> : les étapes techniques et leur ordre, sans étape dangereuse.</li>
<li><b>Fiches réflexes</b> « perte du siège » et « cyberattaque » : critère d’activation mesurable, responsable, premières actions.</li>
<li><b>Annuaire</b> et <b>cellule de crise</b> : titulaires, suppléants, moyens hors SI, lieu de repli.</li>
<li><b>Communication</b> : modèles clients et personnel validés par le porte-parole.</li>
<li><b>Programme d’exercices 2027</b>, puis publication du PCA 1.0 par la DG.</li></ul>`,
  objectives: [
    o('PRA billetterie : dix étapes dans un ordre qui respecte les dépendances, sans étape piège', L => !B.praIssues(L).length),
    o('Fiche « perte du siège » : critère mesurable, responsable, trois premières actions utiles, renvoi au PRA', L => !B.reflexIssues(L, 'siege').length),
    o('Fiche « cyberattaque » : critère mesurable et bascule interdite avant levée de doute', L => !B.reflexIssues(L, 'cyber').length),
    o('Annuaire de crise complet (suppléants distincts, numéros hors SI) exporté hors ligne après la dernière modification', L => !B.contactIssues(L).length && B.contactsExported(L)),
    o('Cellule de crise : DG décideur, DSI coordinateur, porte-parole unique, main courante, repli hors siège, pont audio', L => !B.cellIssues(L).length),
    o('Messages clients et personnel sur des canaux hors SI, validés par le porte-parole', L => ['clients', 'personnel'].every(k => !B.commIssues(L, k).length)),
    o('Programme 2027 : exercice sur table, test technique et bascule réelle, chacun avec un objectif mesurable', L => !B.programIssues(L).length),
    o('PCA 1.0 approuvé par la DG, diffusé avec copies hors ligne', L => L.pca.status === 'Publié' && L.pca.approvedBy === 'helene' && L.pca.offline),
  ],
  hints: [
    '<i>Plans › PRA billetterie</i> : ajoute les étapes depuis le catalogue et ordonne-les. Trois étapes du catalogue sont des pièges (restaurer la sauvegarde, resynchroniser avant de promouvoir, basculer le DNS dès l’alerte).',
    'Une fiche réflexe se déclenche sur un <b>seuil observable</b> (« plus de 30 min un jour de vente »), pas sur « toute alerte ». Pour la cyberattaque, coche « bascule interdite avant levée de doute » : la réplication recopie aussi la compromission.',
    'Annuaire : chaque rôle a un suppléant <b>différent</b> du titulaire et un numéro joignable sans le SI. Toute modification invalide l’export : exporte en dernier. Cellule : repli au stade, pont audio de l’opérateur, Hugo à la main courante.',
    'Communication : page de statut externe pour les clients, SMS pour le personnel, validation par Inès. Programme : trois exercices en 2027 avec un objectif chiffré. Puis <i>Publier le PCA</i> : la DG refuse tant qu’un élément est rouge.',
  ],
  solutionSteps: [
    'PRA : décision, gel, retard, isolement, promotion, réouverture, application, DNS, tests, ouverture.',
    'Fiches : siège (seuil 30 min, coordinateur, convoquer / Ondalis / main courante / stade, renvoi PRA) ; cyber (seuil, bascule interdite).',
    'Annuaire : suppléants Léa (décideur), Quentin (coordinateur), Thomas (porte-parole), Léa (main courante, tenue par Hugo), responsable de compte Ondalis ; mobile du stade ; export hors ligne.',
    'Cellule : repli au stade, pont audio. Communication : statut externe + SMS, validés par Inès. Exercices : table (10/02), technique (17/03), bascule réelle (19/05). Publier le PCA 1.0.',
  ],
  solve: L => solvePlans(L),
},
/* ====================================================================== 6 */
{
  id: 'bcp-6', n: 6, title: 'Préparer le DNS, prouver la restauration', level: 'Intermédiaire', mins: 30,
  routers: { 'adm-sec01': {} }, consoles: ['bcm'], firstWindow: 't:adm-sec01',
  setup: L => { at(L, 2026, 12, 15, 10, 0); healthyReplication(L); healthyVrrp(L); },
  brief: `<p>Mardi 15 décembre, 10 h. La bascule réelle est prévue <b>demain à 22 h</b>. Deux préalables depuis <code>adm-sec01</code> :</p>
<ul><li><b>DNS</b> : <code>billetterie.aurora-sport.fr</code> et <code>api.aurora-sport.fr</code> (adresse de notification du PSP) ont un TTL de <b>86 400 s</b>. Abaisse-le à 300 s <b>sans changer l’adresse</b>, par mise à jour dynamique signée sur le primaire caché (10.60.0.53), et vérifie la propagation sur ns1 et ns2.</li>
<li><b>Restauration</b> : restaure la sauvegarde de la nuit sur <code>sql-rec01</code> (10.60.10.31) dans <code>billetterie_rec</code>, <b>chronomètre</b>-la et compare le nombre de ventes au manifeste. Relève l’âge des données restaurées : c’est le RPO qu’offrirait la sauvegarde seule.</li></ul>`,
  objectives: [
    o('billetterie.aurora-sport.fr : TTL ≤ 300 s sur ns1 et ns2, toujours 203.0.113.10 seule', L => zoneOk(L, 'billetterie', B.PUBLIC.siege, 300)),
    o('api.aurora-sport.fr : TTL ≤ 300 s sur ns1 et ns2, toujours 203.0.113.10 seule', L => zoneOk(L, 'api', B.PUBLIC.siege, 300)),
    o('Numéro de série SOA incrémenté et vérifié avec dig sur ns1 et sur ns2', L => L.dns.master.serial > 2026121401 && ['ns1', 'ns2'].every(n => ev(L, 'dig', e => e.type === 'SOA' && e.server.startsWith(n) && e.serial === L.dns.master.serial))),
    o('Sauvegarde de la nuit restaurée dans billetterie_rec sur sql-rec01', L => !!L.h['sql-rec01'].pg.dbs.billetterie_rec?.restored),
    o('Restauration chronométrée avec time et comptage des ventes conforme au manifeste', L => ev(L, 'time', e => e.cmd === 'pg_restore' && e.ok) && ev(L, 'manifest') && ev(L, 'count', e => e.db === 'billetterie_rec' && e.value === B.MANIFEST.rows)),
    o('Date de la dernière vente restaurée relevée (âge réel de la sauvegarde)', L => ev(L, 'lastsale', e => e.db === 'billetterie_rec')),
  ],
  hints: [
    'Constate d’abord : <code>dig +noall +answer billetterie.aurora-sport.fr @ns1.aurora-sport.fr</code>. Un résolveur qui vient d’interroger garde la réponse jusqu’à 24 h : il faut baisser le TTL <b>au moins un ancien TTL avant</b> la bascule.',
    '<code>nsupdate -k /etc/nsupdate/ddns-aurora.key</code> lit ses commandes sur l’entrée standard (here-document <code>&lt;&lt;\'EOF\'</code>) : <code>server 10.60.0.53</code>, <code>zone aurora-sport.fr</code>, <code>update delete … A</code>, <code>update add … 300 A 203.0.113.10</code>, puis <code>send</code>.',
    'Vérifie <code>dig +short SOA aurora-sport.fr @ns1.aurora-sport.fr</code> et la même chose sur ns2 : même série que le primaire caché = transfert de zone fait.',
    'Restauration : <code>cat</code> du manifeste, <code>createdb -h 10.60.10.31 -U postgres billetterie_rec</code>, <code>time pg_restore -h 10.60.10.31 -U postgres -d billetterie_rec -j 4 --no-owner …dump</code>, puis <code>psql … -c "SELECT count(*) FROM ventes;"</code> et <code>max(vendu_le)</code>.',
  ],
  solution: {
    'adm-sec01': [
      'dig +noall +answer billetterie.aurora-sport.fr @ns1.aurora-sport.fr',
      'dig +noall +answer api.aurora-sport.fr @ns1.aurora-sport.fr',
      'dig +short SOA aurora-sport.fr @10.60.0.53',
      "nsupdate -k /etc/nsupdate/ddns-aurora.key <<'EOF'",
      'server 10.60.0.53',
      'zone aurora-sport.fr',
      'update delete billetterie.aurora-sport.fr A',
      'update add billetterie.aurora-sport.fr 300 A 203.0.113.10',
      'update delete api.aurora-sport.fr A',
      'update add api.aurora-sport.fr 300 A 203.0.113.10',
      'send',
      'EOF',
      'dig +short SOA aurora-sport.fr @ns1.aurora-sport.fr',
      'dig +short SOA aurora-sport.fr @ns2.aurora-sport.fr',
      'dig +noall +answer billetterie.aurora-sport.fr @ns2.aurora-sport.fr',
      'dig +noall +answer api.aurora-sport.fr @ns2.aurora-sport.fr',
      'dig +noall +answer billetterie.aurora-sport.fr',
      'ls -lh /srv/restore',
      'cat /srv/restore/billetterie-20261214.manifest',
      'sha256sum /srv/restore/billetterie-20261214.dump',
      'pg_restore -l /srv/restore/billetterie-20261214.dump | head -n 12',
      'pg_isready -h 10.60.10.31',
      'createdb -h 10.60.10.31 -U postgres billetterie_rec',
      'time pg_restore -h 10.60.10.31 -U postgres -d billetterie_rec -j 4 --no-owner /srv/restore/billetterie-20261214.dump',
      'psql -h 10.60.10.31 -U postgres -d billetterie_rec -c "SELECT count(*) FROM ventes;"',
      'psql -h 10.60.10.31 -U postgres -d billetterie_rec -At -c "SELECT max(vendu_le) FROM ventes;"',
    ].join('\n'),
  },
},
/* ====================================================================== 7 */
{
  id: 'bcp-7', n: 7, title: 'Mercredi, 22 h : la bascule réelle', level: 'Avancé', mins: 40,
  routers: { 'sql-bil01': {}, 'sql-bil02': {}, 'web-sec01': {}, 'adm-sec01': {} }, consoles: ['bcm'], firstWindow: 'topo',
  solOrder: ['sql-bil01', 'sql-bil02', 'web-sec01', 'adm-sec01'],
  setup: L => { solveBia(L); solveStrategy(L); solvePlans(L); at(L, 2026, 12, 16, 22, 0); healthyReplication(L); healthyVrrp(L); lowTtl(L); L.app.rate = 0.02; },
  brief: `<p>Mercredi 16 décembre, 22 h. Exercice de <b>bascule réelle planifiée</b> : la billetterie passe au site de secours, en production, puis l’ancien primaire rejoint le nouveau en réplique. Objectif du programme : <b>service rendu depuis le secours en moins de 2 h, aucune vente perdue</b>.</p>
<ul><li><b>sql-bil01</b> : gèle les ventes (connexions applicatives fermées), vérifie que la réplique a tout reçu, arrête proprement.</li>
<li><b>sql-bil02</b> : promeus, rouvre la base (la propriété de connexion est <i>répliquée</i>), et prépare le retour du flux vers le siège dans <code>pg_hba.conf</code>.</li>
<li><b>web-sec01</b> : démarre l’application derrière la VIP. <b>adm-sec01</b> : bascule <code>billetterie</code> et <code>api</code> vers 198.51.100.10, attends l’expiration des caches, vérifie par le nom public.</li>
<li>Enfin, réintègre <code>sql-bil01</code> comme réplique de <code>sql-bil02</code> avec <code>pg_rewind</code>.</li></ul>`,
  objectives: [
    o('Ventes gelées sur sql-bil01 avant la promotion (connexions refusées, sessions applicatives terminées)', L => L.metrics.promotedAt != null && L.metrics.frozen === true && !!firstGel(L) && firstGel(L).t <= L.metrics.promotedAt),
    o('Ancien primaire arrêté proprement avant la promotion : aucune transaction perdue', L => L.metrics.promotedAt != null && L.metrics.oldClean === true && L.metrics.lostTx === 0 && L.metrics.lostBytes === 0),
    o('sql-bil02 promu (timeline 2) et base billetterie rouverte aux connexions', L => { const p = L.h['sql-bil02'].pg; return p.role === 'primary' && p.running && p.tl === 2 && p.dbs.billetterie.allow; }),
    o('Application démarrée au secours : /api/health répond 200 via la VIP', L => B.http(L, B.VIP).code === 200),
    o('DNS public : billetterie et api pointent uniquement vers 198.51.100.10 (TTL ≤ 300 s) sur ns1 et ns2', L => zoneOk(L, 'billetterie', B.PUBLIC.secours, 300) && zoneOk(L, 'api', B.PUBLIC.secours, 300)),
    o('Service vérifié par le nom public via le résolveur, moins de 2 h après le gel', L => { const g = firstGel(L); const e = first(L, 'public', x => x.code === 200 && x.site === 'secours' && x.host.startsWith('billetterie')); return !!g && !!e && e.t - g.t <= 7200; }),
    o('sql-bil01 réintégré comme réplique de sql-bil02, en streaming sur la timeline 2', L => { const p = L.h['sql-bil01'].pg; return p.role === 'standby' && p.streaming && p.tl === 2 && B.primaryOf(L, 'sql-bil01') === 'sql-bil02'; }),
  ],
  hints: [
    'Gel : <code>ALTER DATABASE billetterie ALLOW_CONNECTIONS false;</code> (depuis la base postgres), puis <code>pg_terminate_backend(pid)</code> sur les sessions <code>bil_app</code>. Compare ensuite <code>pg_current_wal_lsn()</code> et le <code>replay_lsn</code> de <code>pg_stat_replication</code> avant d’arrêter le service.',
    'Un arrêt propre du primaire attend que la réplique ait reçu tout le WAL, checkpoint d’arrêt compris : c’est ce qui garantit un RPO nul. Promotion : <code>sudo -u postgres /usr/lib/postgresql/17/bin/pg_ctl promote -D /var/lib/postgresql/17/main</code>.',
    'Sur sql-bil02, <code>datallowconn</code> est faux (le gel a été répliqué) : rouvre-le. Ajoute à son <code>pg_hba.conf</code> les lignes <code>replication</code> et <code>postgres</code> pour <code>replicator</code> depuis 10.20.10.21 (avec <code>echo … | sudo tee -a</code>), puis recharge.',
    'adm-sec01 : <code>nsupdate</code> (delete + add 300 A 198.51.100.10 pour les deux noms), <code>sleep 300</code>, puis <code>curl</code> par le nom. Retour : <code>ssh sql-bil01</code>, <code>pg_rewind -D … --source-server="host=10.60.10.21 user=replicator dbname=postgres application_name=sql_bil01" -R -P</code>, démarrage du service.',
  ],
  solution: {
    'sql-bil01': [
      'sudo -u postgres psql -c "SELECT application_name, state, replay_lag FROM pg_stat_replication;"',
      'sudo -u postgres psql -c "ALTER DATABASE billetterie ALLOW_CONNECTIONS false;"',
      'sudo -u postgres psql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = \'bil_app\';"',
      'sudo -u postgres psql -c "SELECT count(*) FROM pg_stat_activity WHERE usename = \'bil_app\';"',
      'sudo -u postgres psql -c "CHECKPOINT;"',
      'sudo -u postgres psql -At -c "SELECT pg_current_wal_lsn();"',
      'sudo -u postgres psql -c "SELECT application_name, replay_lsn, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS retard FROM pg_stat_replication;"',
      'sudo systemctl stop postgresql@17-main',
      'pg_lsclusters',
    ].join('\n'),
    'sql-bil02': [
      'sudo -u postgres psql -c "SELECT pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn(), pg_is_in_recovery();"',
      'sudo -u postgres /usr/lib/postgresql/17/bin/pg_ctl promote -D /var/lib/postgresql/17/main',
      'sudo -u postgres psql -c "SELECT pg_is_in_recovery(), timeline_id FROM pg_control_checkpoint();"',
      'sudo -u postgres psql -c "SELECT datname, datallowconn FROM pg_database;"',
      'sudo -u postgres psql -c "ALTER DATABASE billetterie ALLOW_CONNECTIONS true;"',
      'echo "hostssl replication     replicator      10.20.10.21/32          scram-sha-256" | sudo tee -a /etc/postgresql/17/main/pg_hba.conf',
      'echo "hostssl postgres        replicator      10.20.10.21/32          scram-sha-256" | sudo tee -a /etc/postgresql/17/main/pg_hba.conf',
      'sudo systemctl reload postgresql@17-main',
    ].join('\n'),
    'web-sec01': [
      'systemctl status billetterie --no-pager',
      'ip -br addr show ens18',
      'sudo systemctl start billetterie',
      'curl -s http://127.0.0.1:8000/api/health',
      'curl -s -o /dev/null -w "%{http_code}\\n" http://10.60.20.10/api/health',
    ].join('\n'),
    'adm-sec01': [
      'curl -s --resolve billetterie.aurora-sport.fr:443:198.51.100.10 https://billetterie.aurora-sport.fr/api/health',
      "nsupdate -k /etc/nsupdate/ddns-aurora.key <<'EOF'",
      'server 10.60.0.53',
      'zone aurora-sport.fr',
      'update delete billetterie.aurora-sport.fr A',
      'update add billetterie.aurora-sport.fr 300 A 198.51.100.10',
      'update delete api.aurora-sport.fr A',
      'update add api.aurora-sport.fr 300 A 198.51.100.10',
      'send',
      'EOF',
      'dig +noall +answer billetterie.aurora-sport.fr @ns1.aurora-sport.fr',
      'dig +noall +answer api.aurora-sport.fr @ns2.aurora-sport.fr',
      'dig +noall +answer billetterie.aurora-sport.fr',
      'sleep 300',
      'dig +noall +answer billetterie.aurora-sport.fr',
      'curl -sS -o /dev/null -w "%{http_code} %{remote_ip}\\n" https://billetterie.aurora-sport.fr/api/health',
      'curl -sS -o /dev/null -w "%{http_code} %{remote_ip}\\n" https://api.aurora-sport.fr/psp/ping',
      'ssh sql-bil01',
      'sudo -u postgres /usr/lib/postgresql/17/bin/pg_rewind -D /var/lib/postgresql/17/main --source-server="host=10.60.10.21 user=replicator dbname=postgres application_name=sql_bil01" -R -P',
      'sudo systemctl start postgresql@17-main',
      'sudo -u postgres psql -c "SELECT status, sender_host, received_tli FROM pg_stat_wal_receiver;"',
      'exit',
      'psql -h 10.60.10.21 -U postgres -c "SELECT application_name, client_addr, state, sync_state FROM pg_stat_replication;"',
    ].join('\n'),
  },
},
/* ====================================================================== 8 */
{
  id: 'bcp-8', n: 8, title: 'Samedi, 14 h 10', level: 'Avancé', mins: 45,
  routers: { 'sql-bil02': {}, 'web-sec01': {}, 'adm-sec01': {} }, consoles: ['bcm'], firstWindow: 'c:bcm', route: 'crisis',
  solOrder: ['sql-bil02', 'web-sec01', 'adm-sec01'],
  setup: L => {
    solveBia(L); solveStrategy(L); solvePlans(L);
    at(L, 2026, 12, 19, 14, 10); healthyReplication(L); healthyVrrp(L); lowTtl(L); L.app.rate = 1.2;
    // incendie dans le local technique : le siège tombe d'un coup, la réplique asynchrone avait 2 s de retard
    const p1 = L.h['sql-bil01'].pg, p2 = L.h['sql-bil02'].pg;
    p1.rows = p2.rows + 3; p1.lastTx = -1; p2.lastTx = -3; p1.lsn = p2.lsn + 3 * 8192 + 4096;
    L.h['sql-bil01'].up = false; L.h.web01.up = false; L.app.siege = false;
    B.syncReplication(L); B.pgLog(L, 'sql-bil02', 'FATAL:  could not receive data from WAL stream: server closed the connection unexpectedly');
    L.dns.cache.resolver.billetterie = { ips: [B.PUBLIC.siege], exp: 140 };
    B.crisisStart(L, 0);
    B.journal(L, 'Supervision', 'Alerte : siège injoignable (sql-bil01, web01, ToIP), billetterie en erreur');
  },
  brief: `<p>Samedi 19 décembre, <b>14 h 10</b>. Match à 18 h, ouverture des portes à <b>15 h 30</b>. Un départ de feu dans le local technique du siège coupe tout : <code>sql-bil01</code>, <code>web01</code>, la téléphonie. Les pompiers interdisent l’accès au bâtiment.</p>
<ul><li>Dans la console <i>Crise</i> : déclare, qualifie au regard de la fiche réflexe, fais <b>activer le PCA par la décideuse</b>, convoque la cellule, obtiens d’Ondalis la <b>confirmation d’isolement</b> du siège <b>avant</b> toute promotion.</li>
<li>Au terminal : promeus <code>sql-bil02</code>, démarre l’application, bascule le DNS, vérifie par le nom public. Objectif : <b>RTO 2 h</b>.</li>
<li>Passe le contrôle d’accès en <b>mode dégradé avant 15 h 30</b>, publie les messages clients et personnel.</li>
<li>Rapproche les paiements avec le PSP, consigne le <b>RTO et le RPO réellement mesurés</b> et trois actions d’amélioration, puis fais décider le retour à la normale et clore la crise.</li></ul>`,
  objectives: [
    o('PCA activé par la décideuse désignée après qualification sur le critère écrit, cellule convoquée', L => { const c = L.crisis; return !!c?.activated && !!c.qualified && !!c.convened && ['helene', 'lea'].includes(c.activated.by) && c.qualified.t <= c.activated.t; }),
    o('Isolement du siège confirmé avant la promotion de sql-bil02', L => { const c = L.crisis, m = L.metrics; return !!c?.isolation && m.promotedAt != null && c.isolation.t <= m.promotedAt && L.h['sql-bil02'].pg.role === 'primary'; }),
    o('Billetterie servie au public depuis le secours, vérifiée par le nom, moins de 2 h après l’incident', L => { const r = B.measuredRto(L); return r != null && r <= 120; }),
    o('Contrôle d’accès en mode dégradé avant l’ouverture des portes (15 h 30)', L => !!L.crisis?.degrade && L.crisis.degrade.t <= L.crisis.at + 80 * 60),
    o('Clients et personnel informés par les canaux hors SI, messages validés par le porte-parole', L => !!L.crisis?.comms.clients && !!L.crisis.comms.personnel),
    o('Compte rendu : RTO et RPO réels consignés tels que mesurés, trois actions d’amélioration avec responsable et échéance', L => { const r = L.crisis?.retex; const mr = B.measuredRto(L), mp = B.measuredRpo(L); return !!r && mr != null && mp != null && Math.abs(r.rto - mr) <= 1 && Math.abs(r.rpo - mp) <= 1 && r.actions.length >= 3; }),
    o('Retour à la normale décidé après le rapprochement PSP (maintien sur le secours, retour planifié), crise close par la décideuse', L => { const c = L.crisis; return !!c?.psp && c.ret?.decision === 'maintien' && !!c.closed && ['helene', 'lea'].includes(c.closed.by); }),
  ],
  hints: [
    'Crise › Main courante : <i>Déclarer</i>, <i>Qualifier</i> (critère de la fiche « perte du siège »), <i>Activer le PCA</i> (Hélène), <i>Convoquer</i>, puis <i>Confirmer l’isolement</i> avec Ondalis. Sans isolement confirmé, promouvoir la réplique risque deux primaires si le siège revenait.',
    'sql-bil02 : mesure ce que tu as (<code>pg_last_wal_receive_lsn()</code>, <code>pg_last_xact_replay_timestamp()</code>), puis <code>pg_ctl promote</code>. web-sec01 : <code>sudo systemctl start billetterie</code>. adm-sec01 : <code>nsupdate</code> sur les deux noms, attente du TTL, <code>curl</code> par le nom.',
    'Mode dégradé du stade et messages sont dans <i>Crise › Actions</i>. Les heures comptent : l’horloge avance à chaque action et chaque commande.',
    'Rapprochement PSP, puis <i>Crise › Compte rendu</i> : reporte le RTO (minutes) et le RPO (secondes) affichés par le tableau de reprise, ajoute trois actions, décide « Maintien sur le secours » avec une date, et clos la crise.',
  ],
  solution: {
    'sql-bil02': [
      'pg_lsclusters',
      'sudo tail -n 3 /var/log/postgresql/postgresql-17-main.log',
      'sudo -u postgres psql -c "SELECT pg_last_wal_receive_lsn(), pg_last_wal_replay_lsn(), pg_last_xact_replay_timestamp();"',
      'sudo -u postgres /usr/lib/postgresql/17/bin/pg_ctl promote -D /var/lib/postgresql/17/main',
      'sudo -u postgres psql -c "SELECT pg_is_in_recovery(), count(*) FROM pg_stat_activity;"',
    ].join('\n'),
    'web-sec01': [
      'sudo systemctl start billetterie',
      'curl -s http://127.0.0.1:8000/api/health',
    ].join('\n'),
    'adm-sec01': [
      "nsupdate -k /etc/nsupdate/ddns-aurora.key <<'EOF'",
      'server 10.60.0.53',
      'update delete billetterie.aurora-sport.fr A',
      'update add billetterie.aurora-sport.fr 300 A 198.51.100.10',
      'update delete api.aurora-sport.fr A',
      'update add api.aurora-sport.fr 300 A 198.51.100.10',
      'send',
      'EOF',
      'sleep 150',
      'dig +noall +answer billetterie.aurora-sport.fr',
      'curl -sS -o /dev/null -w "%{http_code} %{remote_ip}\\n" https://billetterie.aurora-sport.fr/api/health',
    ].join('\n'),
  },
  solutionSteps: [
    'Crise : déclarer, qualifier (seuil de la fiche), activer le PCA (Hélène), convoquer la cellule, confirmer l’isolement avec Ondalis.',
    'Terminaux : promotion de sql-bil02, démarrage de billetterie.service sur web-sec01, mise à jour DNS des deux noms, attente du TTL, vérification par le nom public.',
    'Crise : mode dégradé du contrôle d’accès, publication des messages clients (page de statut) et personnel (SMS).',
    'Rapprochement PSP, compte rendu avec le RTO et le RPO mesurés, trois actions d’amélioration, décision « maintien sur le secours » et clôture par la DG.',
  ],
  solve: (L) => {
    const A = (a, f) => B.crisisAct(L, a, f);
    A('declare'); A('qualify', { criterion: 'seuil' }); A('activate', { by: 'helene' }); A('convene'); A('isolate');
    B.advance(L, 120); B.pgPromote(L, 'sql-bil02'); B.log(L, 'promote', { host: 'sql-bil02', via: 'pg_ctl' });
    L.h['web-sec01'].svc.billetterie.active = true; B.advance(L, 30);
    B.dnsUpdate(L, [{ op: 'delete', label: 'billetterie' }, { op: 'add', label: 'billetterie', ttl: 300, ip: B.PUBLIC.secours }, { op: 'delete', label: 'api' }, { op: 'add', label: 'api', ttl: 300, ip: B.PUBLIC.secours }]);
    B.advance(L, 300);
    const r = B.resolve(L, 'resolver', 'billetterie'); const h = B.http(L, r.ips[0]);
    B.log(L, 'public', { ip: r.ips[0], code: h.code, host: 'billetterie.aurora-sport.fr', site: h.site || null });
    A('degrade'); A('publish', { audience: 'clients' }); A('publish', { audience: 'personnel' }); A('psp');
    A('retex', { rto: B.measuredRto(L), rpo: B.measuredRpo(L) });
    A('action', { text: 'Passer la réplication de la billetterie en synchrone remote_write les jours de match', owner: 'quentin', due: '2027-02-15' });
    A('action', { text: 'Automatiser la confirmation d’isolement du siège avec Ondalis (coupure du lien inter-sites)', owner: 'karim', due: '2027-03-01' });
    A('action', { text: 'Exercice sur table avec le PSP sur le rapprochement des paiements orphelins', owner: 'thomas', due: '2027-03-20' });
    A('return', { decision: 'maintien', date: '2027-01-12' }); A('close');
  },
},
];
G.LABS = LABS;
B.labHelpers = { solveBia, solveStrategy, solvePlans, healthyReplication, healthyVrrp, lowTtl };
})(typeof window !== 'undefined' ? window : globalThis);
