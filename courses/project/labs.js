/* Uptime · Mener un projet d'infra — missions (window.LABS).
   Missions 1, 2 et 5 : console « Projets IT » (solutionSteps + solve). Missions 3, 4, 6 et 7 : entièrement au terminal
   du bastion (solution rejouée par ENGINE.exec). Mission 8 : nuit de bascule complète, terminal + console (solve).
   Chaque objectif relit l'état réel : zone DNS, services, sessions PostgreSQL, exports, médias, instantanés, outil projet. */
(function (G) {
'use strict';
const PJ = G.PJ; const { eq } = PJ.util;
const act = (L, op, a) => PJ.act(L, op, a);
const H = (L, h) => L.w.h[h];
const db = (L, h) => (H(L, h).pg.dbs.billetterie || null);
const evs = (L, k, f) => PJ.evs(L, k, f);
const dnsIs = (L, ip, ttl) => PJ.api.dnsIs(L, ip, ttl);
const units = (L, h, on) => PJ.APP_UNITS.every(u => PJ.svcA(L, h, u) === on);
const enabled = (L, h, on) => PJ.APP_UNITS.every(u => PJ.svcE(L, h, u) === on);
const KEY = PJ.KEYFILE;
const NS = ['server ns1.aurora-sport.fr', 'zone aurora-sport.fr'];
const nsu = (name, ip) => [`nsupdate -k ${KEY}`].concat(NS, [`update delete ${name}. A`, `update add ${name}. 300 A ${ip}`, 'send', 'quit']);
const authSeen = (L, ip, ttl) => [PJ.IP.ns1, PJ.IP.ns2].every(s => evs(L, 'dig', e => e.auth && e.server === s && e.name === PJ.FQDN + '.' && e.a.length === 1 && e.a[0] === ip && (ttl == null || e.ttl === ttl)).length);
// médias : la cible a reçu exactement l'état figé de la source (créations ET suppressions), propriétaires préservés, sans dossier imbriqué
const mediaSynced = L => { const S = H(L, 'bil-app01').media, T = H(L, 'bil-app11').media; return !!T.s && T.s.base === S.base && T.s.add === S.add && T.s.del === S.del && !T.extra && !T.nested && T.ownOk; };
// base : la cible est restaurée, sans erreur, depuis un export pris pendant la mission, base source figée, et rien n'a été écrit depuis
const migrated = L => {
  const d = db(L, 'bil-db11'); if (!d || !d.from || d.err || !d.ownOk) return false; const x = L.w.dumps[d.from];
  return !!x && x.host === 'bil-db01' && x.start >= L.w.t0 && x.ro && x.writers === 0 && eq(x.n, PJ.counts(L, 'bil-db01'));
};
const snapsAfterFreeze = L => { const f = L.w.mark['ro_bil-db01']; return !!f && f >= L.w.t0 && [121, 122].every(v => L.w.vms['pve-stade'][v].snaps.some(s => s.t >= f)); };
const firstEv = (L, k, f) => (evs(L, k, f)[0] || {}).t;
const dnsSwitchAt = (L, ip) => firstEv(L, 'nsupdate', e => e.ops.some(o => o.op === 'add' && o.name === PJ.FQDN && o.a === ip));

// ---------------------------------------------------------------- solutions console (réutilisées pour enchaîner les missions)
function S1(L) {
  for (const [id, , ok] of PJ.OBJ) act(L, 'cad.obj', { id, on: ok });
  for (const [id, , v] of PJ.SCOPE) act(L, 'cad.scope', { id, v });
  act(L, 'cad.cons', { k: 'deadline', v: '2027-01-31' }); act(L, 'cad.cons', { k: 'maxDown', v: '4' }); act(L, 'cad.cons', { k: 'budget', v: '38000' });
  for (const p of PJ.SH_POOL.filter(x => x[3])) { act(L, 'sh.add', { id: p[0] }); act(L, 'sh.set', { id: p[0], patch: { inf: p[4], int: p[5], strat: PJ.mendelow(p[4], p[5]) } }); }
  act(L, 'raci.set', { act: 'A3', who: 'moi', v: 'A' }); act(L, 'raci.set', { act: 'A3', who: 'ondalis', v: 'R' });
  act(L, 'raci.set', { act: 'A4', who: 'sofiane', v: 'R' }); act(L, 'raci.set', { act: 'A5', who: 'thomas', v: 'A' }); act(L, 'raci.set', { act: 'A6', who: 'moi', v: 'C' });
  act(L, 'cad.submit', {});
}
function S2(L) {
  act(L, 'plan.delDep', { id: 'T6', dep: 'T7' }); act(L, 'plan.addDep', { id: 'T10', dep: 'T7' });
  act(L, 'plan.delDep', { id: 'T5', dep: 'T4' }); act(L, 'plan.addDep', { id: 'T5', dep: 'T3' });
  act(L, 'plan.fallback', { date: '2027-01-16' }); act(L, 'plan.base', {});
  act(L, 'risk.set', { id: 'R2', patch: { strat: 'Réduire', parade: 'Répétition générale chronométrée, restauration parallèle, heure limite de décision', owner: 'sofiane' } });
  act(L, 'risk.set', { id: 'R6', patch: { parade: 'Créneaux de bascule verrouillés hors veille de match' } });
  act(L, 'risk.set', { id: 'R7', patch: { parade: 'TTL abaissé à 300 s au moins une journée avant la bascule', owner: 'quentin' } });
}
function S5(L) {
  act(L, 'rb.set', { id: 'S3', patch: { owner: 'quentin' } }); act(L, 'rb.set', { id: 'S5', patch: { owner: 'quentin' } });
  act(L, 'rb.set', { id: 'S7', patch: { dur: 15 } }); act(L, 'rb.set', { id: 'S9', patch: { dur: 15 } });
  act(L, 'rb.set', { id: 'S10', patch: { crit: 'Comptages des 7 tables identiques sur bil-db01 et bil-db11' } });
  act(L, 'rb.set', { id: 'S13', patch: { crit: 'Parcours critiques OK : achat payé, billet reçu, billet reconnu au tourniquet' } });
  act(L, 'rb.pnr', { id: 'S15' });
  for (const id of ['T1', 'T2', 'T3']) act(L, 'back.trig', { id, on: true }); act(L, 'back.trig', { id: 'T4', on: false });
  L.pj.back.order = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6']; act(L, 'back.test', {});
  for (const [id, , aud, canal, when] of PJ.COMM) { act(L, 'comm.set', { id, patch: { aud: aud[0], canal: canal[0], when: when[0] } }); act(L, 'comm.plan', { id }); }
  for (const [id] of PJ.LOTS) act(L, 'bud.raf', { lot: id, v: PJ.EXPECTED_RAF[id] });
  act(L, 'bud.arb', { opt: 'prov' }); act(L, 'bud.weather', { axis: 'cout', v: 'orange' });
  act(L, 'go.team', { n: 'n1', on: true }); for (const c of PJ.goCrits(L, 'n1')) act(L, 'go.crit', { n: 'n1', id: c, v: 'ok' });
  act(L, 'go.decide', { n: 'n1', dec: 'GO', by: 'karim', note: 'Répétition conforme, retour arrière testé, heure limite de décision 02 h 20.' });
}

// ---------------------------------------------------------------- scripts terminal
const M3 = [
  `dig +noall +answer billetterie.aurora-sport.fr @ns1.aurora-sport.fr`,
  ...nsu('billetterie.aurora-sport.fr', PJ.IP.old).slice(0, 5), 'show', 'send', 'quit',
  `dig +noall +answer billetterie.aurora-sport.fr @ns1.aurora-sport.fr`,
  `dig +noall +answer billetterie.aurora-sport.fr @ns2.aurora-sport.fr`,
  `ssh bil-app01`,
  `sudo du -sh /srv/billetterie/media`,
  `sudo rsync -aHAX --stats --rsync-path="sudo rsync" /srv/billetterie/media/ bil-app11:/srv/billetterie/media/`,
  `exit`,
  `ssh bil-db11`,
  `pg_lsclusters`,
  `sudo -u postgres createuser --pwprompt billetterie`,
  PJ.PGPASS, PJ.PGPASS,
  `sudo -u postgres createdb -O billetterie billetterie`,
  `echo "hostssl billetterie     billetterie     10.30.20.11/32          scram-sha-256" | sudo tee -a /etc/postgresql/16/main/pg_hba.conf`,
  `sudo systemctl reload postgresql`,
  `exit`,
  `ssh bil-app11`,
  `psql -h bil-db11 -U billetterie -d billetterie -c "SELECT current_user, inet_server_addr()"`,
  PJ.PGPASS,
  `curl -sS -o /dev/null -w '%{http_code}\\n' https://api.monetis.eu/v2/health`,
  `exit`,
].join('\n');
const M4 = [
  `ssh bil-db01`,
  `sudo -u postgres psql -d billetterie -Atc "SELECT count(*) FROM commande"`,
  `time sudo -u postgres pg_dump -Fc -f /srv/migration/repetition.dump billetterie`,
  `ls -lh /srv/migration`,
  `sha256sum /srv/migration/repetition.dump`,
  `rsync -av /srv/migration/repetition.dump bil-db11:/srv/migration/`,
  `exit`,
  `ssh bil-db11`,
  `sha256sum /srv/migration/repetition.dump`,
  `pg_restore -l /srv/migration/repetition.dump | head -n 20`,
  `time sudo -u postgres pg_restore -d billetterie -j 4 /srv/migration/repetition.dump`,
  `sudo -u postgres vacuumdb --analyze-in-stages -d billetterie`,
  `sudo -u postgres psql -d billetterie -Atc "SELECT count(*) FROM commande"`,
  `exit`,
  ...nsu('bascule-test.aurora-sport.fr', PJ.IP.neu),
  `dig +short bascule-test.aurora-sport.fr @ns2.aurora-sport.fr`,
  ...nsu('bascule-test.aurora-sport.fr', PJ.IP.old),
  `dig +short bascule-test.aurora-sport.fr @ns2.aurora-sport.fr`,
].join('\n');
const night = (snap, file) => [
  `ssh bil-app01`,
  `sudo touch /srv/billetterie/maintenance.on`,
  `sudo systemctl stop billetterie billetterie-worker billetterie-export.timer`,
  `systemctl is-active billetterie billetterie-worker billetterie-export.timer`,
  `exit`,
  `ssh bil-db01`,
  `sudo -u postgres psql -c "ALTER DATABASE billetterie SET default_transaction_read_only = on"`,
  `sudo -u postgres psql -c "SELECT pid, application_name, client_addr, state FROM pg_stat_activity WHERE datname = 'billetterie'"`,
  `exit`,
  `ssh pve-stade`,
  `sudo qm snapshot 121 ${snap} --description "Gel de la billetterie avant bascule"`,
  `sudo qm snapshot 122 ${snap} --description "Gel de la billetterie avant bascule"`,
  `sudo qm listsnapshot 122`,
  `exit`,
  `ssh bil-app01`,
  `sudo rsync -aHAX --delete --stats --rsync-path="sudo rsync" /srv/billetterie/media/ bil-app11:/srv/billetterie/media/`,
  `exit`,
  `ssh bil-db01`,
  `sudo -u postgres psql -d billetterie -Atc "SELECT count(*) FROM commande"`,
  `sudo -u postgres pg_dump -Fc -f /srv/migration/${file} billetterie`,
  `sha256sum /srv/migration/${file}`,
  `rsync -av /srv/migration/${file} bil-db11:/srv/migration/`,
  `exit`,
  `ssh bil-db11`,
  `sha256sum /srv/migration/${file}`,
  `sudo -u postgres pg_restore -d billetterie --clean --if-exists -j 4 /srv/migration/${file}`,
  `sudo -u postgres vacuumdb --analyze-in-stages -d billetterie`,
  `sudo -u postgres psql -d billetterie -Atc "SELECT count(*) FROM commande"`,
  `exit`,
  `ssh bil-app11`,
  `sudo systemctl enable --now billetterie billetterie-worker billetterie-export.timer`,
  `systemctl is-active billetterie billetterie-worker billetterie-export.timer`,
  `exit`,
  `curl -sS --resolve billetterie.aurora-sport.fr:443:198.51.100.20 https://billetterie.aurora-sport.fr/healthz`,
  ...nsu('billetterie.aurora-sport.fr', PJ.IP.neu),
  `dig +short billetterie.aurora-sport.fr @ns1.aurora-sport.fr`,
  `dig +short billetterie.aurora-sport.fr @ns2.aurora-sport.fr`,
  `sleep 300`,
  `dig +noall +answer billetterie.aurora-sport.fr`,
  `curl -sS -X POST -H 'Content-Type: application/json' -d '{"evenement":"AUR-TEST","quantite":1}' https://billetterie.aurora-sport.fr/api/v1/commandes`,
];
const M6 = night('avant_bascule', 'billetterie-final.dump').join('\n');
const M7 = [
  `ssh bil-app11`,
  `sudo journalctl -u billetterie --since "2027-01-09 23:00" --no-pager | grep -i monetis`,
  `sudo journalctl -u billetterie --since "2027-01-09 23:00" --no-pager > /srv/migration/incident-nuit1.log`,
  `sudo systemctl disable --now billetterie billetterie-worker billetterie-export.timer`,
  `exit`,
  ...nsu('billetterie.aurora-sport.fr', PJ.IP.old),
  `dig +short billetterie.aurora-sport.fr @ns1.aurora-sport.fr`,
  `dig +short billetterie.aurora-sport.fr @ns2.aurora-sport.fr`,
  `ssh bil-db01`,
  `sudo -u postgres psql -c "ALTER DATABASE billetterie SET default_transaction_read_only = off"`,
  `exit`,
  `ssh bil-app01`,
  `sudo systemctl start billetterie billetterie-worker billetterie-export.timer`,
  `sudo rm /srv/billetterie/maintenance.on`,
  `exit`,
  `sleep 300`,
  `dig +noall +answer billetterie.aurora-sport.fr`,
  `curl -sSI https://billetterie.aurora-sport.fr/`,
  `curl -sS -X POST -H 'Content-Type: application/json' -d '{"evenement":"AUR-TEST","quantite":1}' https://billetterie.aurora-sport.fr/api/v1/commandes`,
].join('\n');
const M8_PING = `ssh bil-app11\ncurl -sS -H "Authorization: Bearer $(sudo cat /etc/billetterie/psp.token)" https://api.monetis.eu/v2/merchants/AUR001/ping\nexit`;
const M8_NIGHT = night('avant_bascule2', 'billetterie-final2.dump').concat([
  `ssh bil-app11`, `sudo rm /srv/billetterie/maintenance.on`, `exit`,
  `ssh bil-app01`, `sudo systemctl disable billetterie billetterie-worker billetterie-export.timer`, `exit`,
  `curl -sSI https://billetterie.aurora-sport.fr/`,
]).join('\n');

G.LABS = PJ.LABS = [
// ===================================================================== 1
{ id: 'project-1', n: 1, title: 'Une note de cadrage qui tient debout', level: 'Fondation', mins: 25, routers: {}, consoles: ['pj'], firstWindow: 'c:pj', route: 'cadrage',
  brief: `<p>Lundi 7 décembre 2026. Karim veut valider le cadrage du projet <b>BIL-DC</b> (transfert de la billetterie du stade vers le datacenter Ondalis) avant le comité de mercredi. Le brouillon a été rempli à la hâte.</p>
<ul><li>Garde les objectifs <b>mesurables</b> et eux seuls ; classe chaque élément dans ou hors du périmètre.</li><li>Renseigne les contraintes : salle technique hors tension le 1<sup>er</sup> février, 4 heures d'interruption au plus, 38 000 € HT.</li><li>Complète le registre des parties prenantes et aligne chaque stratégie sur la grille influence/intérêt.</li><li>Corrige le RACI, puis soumets la note au sponsor.</li></ul>`,
  objectives: [
    { t: 'Les trois objectifs mesurables retenus, et eux seuls', c: L => PJ.OBJ.every(([id, , ok]) => !!L.pj.cad.obj[id] === ok) },
    { t: 'Les neuf éléments classés dans ou hors du périmètre', c: L => PJ.SCOPE.every(([id, , v]) => L.pj.cad.scope[id] === v) },
    { t: 'Contraintes renseignées : 31 janvier 2027, 4 heures, 38 000 € HT', c: L => !PJ.cadIssues(L).some(x => x.s === 'cons') },
    { t: 'Parties prenantes complètes, stratégie cohérente avec influence et intérêt', c: L => !PJ.shIssues(L).length },
    { t: 'RACI : une seule « A » et au moins un « R » par activité, autorité gardée chez Aurora', c: L => !PJ.raciIssues(L).length },
    { t: 'Note de cadrage soumise et validée par le sponsor', c: L => L.pj.cad.state === 'Validée' },
  ],
  hints: [
    'Un objectif sert à dire un jour « c\'est atteint » : il lui faut un résultat observable et une échéance ou un seuil. « Moderniser » ne se mesure pas ; « passer à PostgreSQL 17 en même temps » ajoute un second changement dans la même nuit.',
    'Le périmètre inclut tout ce qui casserait si on l\'oubliait : flux vers le contrôle d\'accès, déclaration au prestataire de paiement, repointage de Metabase. La refonte du site, la messagerie et le démontage de la salle n\'en font pas partie.',
    'Grille de Mendelow : influence forte et intérêt fort → « Gérer étroitement » ; forte/faible → « Satisfaire » ; faible/fort → « Informer » ; faible/faible → « Surveiller ». Monetis peut bloquer les paiements mais se soucie peu du projet ; les clients subissent la coupure sans pouvoir la décider.',
    'RACI : A3 « Installer l\'infrastructure cible » → A = Toi, Ondalis passe en R ; A4 → Sofiane en R ; A5 → Thomas en A (le métier prononce la recette) ; A6 → une seule A (Karim), toi en C. Puis « Soumettre au sponsor ».',
  ],
  solutionSteps: [
    'Cadrage → Objectifs : coche O1, O2, O3, décoche O4 (ni O5 ni O6).',
    'Cadrage → Périmètre : P1 à P5 « Dans le périmètre », P6 à P9 « Hors périmètre ».',
    'Cadrage → Contraintes : date butoir 2027-01-31, interruption maximale 4 h, budget 38000.',
    'Parties prenantes → Ajouter Monetis (forte/faible, Satisfaire), Accès Stade (forte/fort, Gérer étroitement), Clients et abonnés (faible/fort, Informer), Claire (forte/faible, Satisfaire).',
    'RACI : A3 Toi = A et Ondalis = R ; A4 Sofiane = R ; A5 Thomas = A ; A6 Toi = C.',
    'Cadrage → « Soumettre au sponsor ».',
  ],
  solve: (L) => S1(L),
},
// ===================================================================== 2
{ id: 'project-2', n: 2, title: 'Un planning qui arrive à l\'heure', level: 'Intermédiaire', mins: 30, routers: {}, consoles: ['pj'], firstWindow: 'c:pj', route: 'planning',
  brief: `<p>Mercredi 9 décembre. Le cadrage est validé. Le planning importé du tableur ne se calcule même pas, et le registre des risques a été rempli « pour la forme ».</p>
<ul><li>Rends le planning calculable, puis fais-le dire la vérité : le comité GO/NO-GO ne peut pas précéder la répétition générale.</li><li>Le comité doit se tenir au plus tard le jeudi 7 janvier 2027. Les durées sont des estimations de l'équipe et le délai d'Ondalis est contractuel : on joue sur la logique, pas sur les chiffres.</li><li>Réserve une nuit de repli et enregistre le planning de référence.</li><li>Traite chaque risque élevé ou critique : stratégie, parade efficace, propriétaire.</li></ul>`,
  objectives: [
    { t: 'Planning calculable : dépendance circulaire supprimée', c: L => !PJ.plan(L).cycle },
    { t: 'Le comité GO/NO-GO (T10) attend la répétition générale (T7)', c: L => L.pj.plan.tasks.find(t => t.id === 'T10').deps.includes('T7') },
    { t: 'Comité GO/NO-GO au plus tard le 7 janvier 2027, sans couper une dépendance réelle', c: L => { const p = PJ.plan(L); if (p.cycle) return false; const by = Object.fromEntries(L.pj.plan.tasks.map(t => [t.id, t])); const need = { T4: ['T3'], T5: ['T3'], T6: ['T4', 'T5'], T7: ['T6'], T10: ['T7', 'T8', 'T9'], T11: ['T10'] }; return Object.entries(need).every(([k, v]) => v.every(d => by[k].deps.includes(d))) && PJ.TASKS.every(t => by[t[0]].d === t[3]) && p.r.T10.end <= '2027-01-07'; } },
    { t: 'Nuit de repli réservée : samedi sans match à domicile, avant le 31 janvier', c: L => L.pj.plan.fallback === '2027-01-16' },
    { t: 'Planning de référence enregistré après correction', c: L => { const p = PJ.plan(L); return !p.cycle && !!L.pj.plan.base && Object.entries(p.r).every(([k, v]) => L.pj.plan.base[k] === v.end) && p.r.T10.end <= '2027-01-07'; } },
    { t: 'Risques élevés et critiques traités : stratégie, parade efficace, propriétaire', c: L => !PJ.riskIssues(L).length },
  ],
  hints: [
    'Le bandeau rouge du planning nomme le cycle. Une pré-synchronisation des médias ne peut pas attendre la répétition générale : c\'est l\'inverse.',
    'Ajoute T7 aux prédécesseurs de T10. Le comité recule alors au 11 janvier : regarde le chemin critique, il passe par T4 puis T5.',
    'Les flux réseau (T5) n\'ont pas besoin que le socle logiciel soit installé : il suffit que les VM existent. Remplace la dépendance T4 → T5 par T3 → T5. Le comité revient au 6 janvier.',
    'Repli : les 23 et 30 janvier sont des soirs de match. Risques : R2 en « Réduire » avec la répétition chronométrée (Sofiane), R6 avec les créneaux verrouillés, R7 avec le TTL abaissé à l\'avance (Quentin). Enfin « Enregistrer la référence ».',
  ],
  solutionSteps: [
    'Planning → T6 : retirer le prédécesseur T7 (le cycle T6 ↔ T7 disparaît).',
    'Planning → T10 : ajouter le prédécesseur T7.',
    'Planning → T5 : retirer T4, ajouter T3 (les flux ne dépendent que des VM livrées). Le comité GO/NO-GO tombe le 6 janvier.',
    'Planning → Nuit de repli : 16 janvier 2027. Puis « Enregistrer la référence ».',
    'Risques → R2 : Réduire, parade « Répétition générale chronométrée, restauration parallèle, heure limite de décision », propriétaire Sofiane.',
    'Risques → R6 : parade « Créneaux de bascule verrouillés hors veille de match ». R7 : parade « TTL abaissé à 300 s au moins une journée avant la bascule », propriétaire Quentin.',
  ],
  solve: (L) => S2(L),
},
// ===================================================================== 3
{ id: 'project-3', n: 3, title: 'Préparer le terrain', level: 'Intermédiaire', mins: 30, routers: { bastion: {} }, consoles: ['pj'], firstWindow: 't:bastion',
  brief: `<p>Mardi 5 janvier 2027, 10 h. Les VM Ondalis sont livrées et le socle est installé. Quatre jours avant la nuit de bascule, tout ce qui peut être fait à l'avance doit l'être, depuis le bastion.</p>
<ul><li>Abaisse à 300 s le TTL de <code>billetterie.aurora-sport.fr</code> (sans changer l'adresse) avec <code>nsupdate</code> et la clé TSIG, puis vérifie sur <b>ns1 et ns2</b>.</li><li>Pré-synchronise les médias de <code>bil-app01</code> vers <code>bil-app11</code> en préservant les propriétaires.</li><li>Sur <code>bil-db11</code> : crée le rôle <code>billetterie</code> avec le mot de passe du coffre (<code>${PJ.PGPASS}</code>), sa base vide, et autorise <code>bil-app11</code> dans <code>pg_hba.conf</code>.</li><li>Depuis <code>bil-app11</code>, teste la connexion à la base et le flux vers le prestataire de paiement.</li></ul>`,
  objectives: [
    { t: 'TTL abaissé à 300 s, adresse inchangée (203.0.113.20), vérifié sur ns1 et ns2', c: L => dnsIs(L, PJ.IP.old, 300) && authSeen(L, PJ.IP.old, 300) },
    { t: 'Médias pré-synchronisés sur bil-app11, propriétaires préservés', c: L => { const T = H(L, 'bil-app11').media; return !!T.s && T.ownOk && !T.nested && PJ.mediaFiles(L, 'bil-app11') >= 0.99 * PJ.mediaN(H(L, 'bil-app01').media); } },
    { t: 'Rôle billetterie (mot de passe du coffre) et base billetterie vide lui appartenant, sur bil-db11', c: L => { const p = H(L, 'bil-db11').pg; return !!p.roles.billetterie && p.roles.billetterie.pw === PJ.PGPASS && !!p.dbs.billetterie && p.dbs.billetterie.owner === 'billetterie'; } },
    { t: 'pg_hba.conf de bil-db11 : bil-app11 autorisé en hostssl et scram-sha-256, configuration rechargée', c: L => PJ.hbaAllows(L, 'bil-db11', '10.30.20.11', 'billetterie', 'billetterie') === 'scram-sha-256' && H(L, 'bil-db11').pg.hbaOn.some(l => /^hostssl\s+billetterie\s+billetterie\s+10\.30\.20\.11\/32/.test(l.trim())) },
    { t: 'Connexion de bil-app11 vers bil-db11 réussie avec le rôle billetterie', c: L => evs(L, 'psqlRemote', e => e.from === 'bil-app11' && e.to === 'bil-db11' && e.user === 'billetterie').length > 0 },
    { t: 'Flux sortant vers le prestataire de paiement testé depuis bil-app11', c: L => evs(L, 'pspHealth', e => e.from === 'bil-app11').length + evs(L, 'pspping', e => e.from === 'bil-app11').length > 0 },
  ],
  hints: [
    'Un changement de TTL est un remplacement de l\'enregistrement : <code>nsupdate -k /etc/nsupdate/maj-aurora.key</code>, puis <code>server</code>, <code>zone</code>, <code>update delete …</code>, <code>update add … 300 A 203.0.113.20</code>, <code>send</code>, <code>quit</code>. Un simple <code>update add</code> laisserait deux adresses ou garderait l\'ancienne.',
    'Vérifie sur les serveurs faisant autorité : <code>dig +noall +answer billetterie.aurora-sport.fr @ns1.aurora-sport.fr</code> puis <code>@ns2</code>. Le résolveur interne, lui, garde l\'ancienne réponse jusqu\'à expiration de son cache.',
    'Les médias appartiennent à <code>billetterie</code> : la lecture exige <code>sudo</code> côté source et l\'écriture des propriétaires <code>--rsync-path="sudo rsync"</code> côté cible. Attention à la barre oblique finale de la source : <code>/srv/billetterie/media/</code>.',
    'Sur bil-db11 : <code>sudo -u postgres createuser --pwprompt billetterie</code>, <code>sudo -u postgres createdb -O billetterie billetterie</code>, <code>echo "hostssl billetterie billetterie 10.30.20.11/32 scram-sha-256" | sudo tee -a /etc/postgresql/16/main/pg_hba.conf</code>, <code>sudo systemctl reload postgresql</code>. Puis depuis bil-app11 : <code>psql -h bil-db11 -U billetterie -d billetterie -c "SELECT 1"</code> et <code>curl -sS https://api.monetis.eu/v2/health</code>.',
  ],
  solution: { bastion: M3 },
},
// ===================================================================== 4
{ id: 'project-4', n: 4, title: 'La répétition générale', level: 'Intermédiaire', mins: 35, routers: { bastion: {} }, consoles: ['pj'], firstWindow: 't:bastion',
  brief: `<p>Mercredi 6 janvier, 20 h. On répète la partie la plus longue de la nuit, chronomètre en main, pour que le runbook repose sur des mesures et non sur des souhaits. La source reste en production : la répétition ne doit rien lui faire.</p>
<ul><li>Exporte la base de <code>bil-db01</code> au format personnalisé dans <code>/srv/migration</code>, en mesurant la durée (<code>time</code>).</li><li>Copie l'export sur <code>bil-db11</code> et compare les empreintes SHA-256 des deux côtés.</li><li>Restaure en parallèle, recalcule les statistiques, et compare le nombre de commandes à celui de l'export.</li><li>Répète aussi la bascule DNS, aller et retour, sur l'enregistrement témoin <code>bascule-test.aurora-sport.fr</code> : c'est le test du retour arrière.</li></ul>`,
  objectives: [
    { t: 'Export de répétition de bil-db01 au format personnalisé (-Fc) dans /srv/migration', c: L => Object.values(L.w.fs['bil-db01']).some(f => f.dump && L.w.dumps[f.dump] && L.w.dumps[f.dump].start >= L.w.t0 && L.w.dumps[f.dump].fmt === 'c') },
    { t: 'Export copié sur bil-db11, empreintes SHA-256 relevées des deux côtés', c: L => Object.values(L.w.fs['bil-db11']).some(f => f.dump && L.w.dumps[f.dump] && L.w.dumps[f.dump].start >= L.w.t0 && ['bil-db01', 'bil-db11'].every(h => evs(L, 'sha', e => e.host === h && e.dump === f.dump).length)) },
    { t: 'Restauration parallèle (-j 2 ou plus) sans erreur sur bil-db11', c: L => { const d = db(L, 'bil-db11'); return !!d && !!d.from && L.w.dumps[d.from].start >= L.w.t0 && d.j >= 2 && !d.err && d.ownOk; } },
    { t: 'Nombre de commandes relevé sur bil-db11, égal à celui de l\'export', c: L => { const d = db(L, 'bil-db11'); if (!d || !d.from) return false; const x = L.w.dumps[d.from]; return x.start >= L.w.t0 && evs(L, 'count', e => e.host === 'bil-db11' && e.table === 'commande' && e.v === x.n.commande).length > 0; } },
    { t: 'Statistiques de l\'optimiseur recalculées sur bil-db11 après restauration', c: L => { const d = db(L, 'bil-db11'); return !!d && !!d.from && d.an && L.w.dumps[d.from].start >= L.w.t0; } },
    { t: 'Aller-retour DNS répété sur bascule-test (198.51.100.20 puis 203.0.113.20) et vérifié au dig', c: L => !!L.w.meas.dnsRound && L.w.meas.dnsRound >= L.w.t0 && (L.w.dns.rr['bascule-test'] || []).map(x => x.a).join() === PJ.IP.old && [PJ.IP.neu, PJ.IP.old].every(ip => evs(L, 'dig', e => /^bascule-test\./.test(e.name) && e.a.includes(ip)).length) },
  ],
  hints: [
    '<code>time sudo -u postgres pg_dump -Fc -f /srv/migration/repetition.dump billetterie</code> sur bil-db01 : le format personnalisé est compressé et permet la restauration parallèle. Note la durée « real » : elle ira dans le runbook.',
    '<code>sha256sum /srv/migration/repetition.dump</code> avant et après <code>rsync -av … bil-db11:/srv/migration/</code> : une empreinte identique prouve que le fichier n\'a pas été altéré en route.',
    'Sur bil-db11 : <code>time sudo -u postgres pg_restore -d billetterie -j 4 /srv/migration/repetition.dump</code>, puis <code>sudo -u postgres vacuumdb --analyze-in-stages -d billetterie</code> et <code>sudo -u postgres psql -d billetterie -Atc "SELECT count(*) FROM commande"</code>.',
    'DNS : deux sessions <code>nsupdate</code> (aller vers 198.51.100.20, retour vers 203.0.113.20) sur <code>bascule-test.aurora-sport.fr.</code>, chacune suivie de <code>dig +short bascule-test.aurora-sport.fr @ns2.aurora-sport.fr</code>.',
  ],
  solution: { bastion: M4 },
},
// ===================================================================== 5
{ id: 'project-5', n: 5, title: 'Le comité GO/NO-GO', level: 'Avancé', mins: 35, routers: {}, consoles: ['pj'], firstWindow: 'c:pj', route: 'bascule',
  brief: `<p>Jeudi 7 janvier, 10 h. Comité de pilotage à 14 h : Karim décidera du GO pour la nuit du 9 au 10 janvier. Tu présentes un runbook minuté, un plan de retour arrière <b>testé</b>, une communication prête et un budget à jour.</p>
<ul><li>Runbook : reporte les durées mesurées pendant la répétition, donne un responsable et un critère de succès vérifiable à chaque étape, place le point de non-retour.</li><li>Retour arrière : déclencheurs pertinents, étapes dans un ordre sûr, preuve de test.</li><li>Communication : cinq messages, chacun au bon public, par le bon canal, au bon moment.</li><li>Budget : mets à jour le reste à faire, arbitre le dépassement, ajuste la météo.</li><li>Fais consigner la décision par la bonne personne.</li></ul>`,
  objectives: [
    { t: 'Runbook : durées mesurées reportées, un responsable et un critère de succès par étape', c: L => !PJ.rbIssues(L).some(x => ['own', 'crit', 'dur'].includes(x.k)) },
    { t: 'Point de non-retour sur la réouverture, après le GO/NO-GO n°2, à 03 h 00 au plus tard ; fin avant 06 h 00', c: L => !PJ.rbIssues(L).some(x => ['order', 'pnr', 'time'].includes(x.k)) },
    { t: 'Retour arrière : déclencheurs pertinents, ordre sûr, plan marqué testé avec preuve', c: L => PJ.TRIGS.every(([id, , ok]) => !!L.pj.back.trig[id] === ok) && PJ.backOrderOk(L.pj.back.order) && L.pj.back.tested },
    { t: 'Communication : cinq messages planifiés, bon public, bon canal, bon moment', c: L => !PJ.commIssues(L).length && L.pj.comm.every(m => m.st === 'Planifié') },
    { t: 'Budget : reste à faire mis à jour sur les quatre lots', c: L => PJ.LOTS.every(([id]) => +L.pj.bud.raf[id] === PJ.EXPECTED_RAF[id]) },
    { t: 'Dépassement couvert par la provision pour risques, météo « coût » passée à l\'orange', c: L => !!L.pj.bud.arb && L.pj.bud.arb.opt === 'prov' && L.pj.bud.arb.amount === PJ.budget(L).gap && L.pj.bud.weather.cout === 'orange' },
    { t: 'GO de la nuit du 9 au 10 janvier consigné par le sponsor, tous critères démontrés', c: L => { const g = L.pj.go.n1; return g.dec === 'GO' && g.by === 'karim' && PJ.goCrits(L, 'n1').every(c => g.crit[c] === 'ok'); } },
  ],
  hints: [
    'La répétition a mesuré environ 14 minutes pour <code>pg_dump</code> et 10 pour <code>pg_restore -j 4</code> (colonne « Mesuré »). S3 et S5 n\'ont pas de responsable ; S10 et S13 n\'ont pas de critère vérifiable.',
    'Le point de non-retour n\'est pas la bascule DNS : tant que la cible n\'a reçu aucune écriture du public, revenir coûte peu. Il se place sur S15, la réouverture des ventes, juste après le GO/NO-GO n°2.',
    'Retour arrière : d\'abord arrêter la cible (plus aucun écrivain), rouvrir la base source avant ses services, les services avant de lever la maintenance, vérifier en dernier. La preuve de test est l\'aller-retour DNS de la répétition.',
    'Reste à faire : L3 = 6 j × 780 € = 4 680 € ; L4 = 4 500 + 1 560 + 2 840 = 8 900 €. Dépassement 2 980 €, couvert par la provision de 3 800 € : météo orange. Puis Comités → GO/NO-GO : équipe confirmée, chaque critère « Satisfait », décision GO par Karim.',
  ],
  solutionSteps: [
    'Bascule (runbook) : S3 et S5 → responsable Quentin ; S7 et S9 → 15 min ; critères pour S10 (comptages identiques des 7 tables) et S13 (parcours critiques OK) ; point de non-retour sur S15.',
    'Retour arrière : cocher les déclencheurs T1, T2, T3 (pas T4 ni T5) ; ordre B1, B2, B3, B4, B5, B6 ; « Marquer comme testé ».',
    'Communication : m1 Clients / Bandeau + e-mail / J-7 ; m2 Service Desk / Briefing + fiche réflexe / J-1 ; m3 Comité / Pont + messagerie / Pendant la nuit ; m4 Partenaires / E-mail + ticket / J-5 ; m5 Clients / Réseaux sociaux / À la réouverture ; « Planifier » chacun.',
    'Budget : reste à faire L3 = 4 680, L4 = 8 900 ; arbitrage « Mobiliser la provision pour risques » ; météo coût = orange.',
    'Comités → GO/NO-GO nuit 1 : cocher « Équipe confirmée », passer C1 à C6 à « Satisfait », décision GO, décideur Karim.',
  ],
  solve: (L) => S5(L),
},
// ===================================================================== 6
{ id: 'project-6', n: 6, title: 'La nuit du 9 au 10 janvier', level: 'Avancé', mins: 45, routers: { bastion: {} }, consoles: ['pj'], firstWindow: 't:bastion',
  brief: `<p>Samedi 9 janvier, 22 h 55. GO à 22 h 30. Le runbook est ouvert dans la console, l'horloge tourne : chaque commande prend du temps, et la billetterie vend encore pendant que tu prépares le gel.</p>
<ul><li><b>Gel</b> : page de maintenance sur la source, arrêt de billetterie, du worker et du timer d'export, base source en lecture seule <b>sans aucune session en écriture</b>.</li><li>Instantanés des VM 121 et 122 <b>après</b> le gel.</li><li>Synchronisation finale des médias (créations et suppressions), export, transfert contrôlé, restauration sur la cible.</li><li>Démarrage de la cible, test <code>/healthz</code> par <code>curl --resolve</code> <b>avant</b> la bascule DNS, bascule DNS, puis achat de recette par le nom public.</li></ul>`,
  objectives: [
    { t: 'Gel de la source : maintenance active, billetterie, worker et timer d\'export arrêtés', c: L => H(L, 'bil-app01').maint && units(L, 'bil-app01', false) },
    { t: 'Base source en lecture seule, aucune session applicative en écriture', c: L => db(L, 'bil-db01').ro && PJ.writers(L, 'bil-db01').length === 0 },
    { t: 'Instantanés des VM 121 et 122 pris après le gel', c: L => snapsAfterFreeze(L) },
    { t: 'Médias identiques sur bil-app11 (créations et suppressions propagées)', c: L => mediaSynced(L) },
    { t: 'Base migrée : export pris après le gel, restauré sans erreur, comptages égaux à la source figée', c: L => migrated(L) },
    { t: 'Cible démarrée et activée, /healthz à 200 sur bil-app11 vérifié avant la bascule DNS', c: L => { const h = firstEv(L, 'http', e => e.site === 'bil-app11' && e.path === '/healthz' && e.code === 200); const s = dnsSwitchAt(L, PJ.IP.neu); return units(L, 'bil-app11', true) && enabled(L, 'bil-app11', true) && h != null && s != null && h <= s; } },
    { t: 'DNS basculé (198.51.100.20, TTL 300, ns1 et ns2) et achat de recette joué par le nom public sur bil-app11', c: L => dnsIs(L, PJ.IP.neu, 300) && authSeen(L, PJ.IP.neu) && evs(L, 'achat', e => e.site === 'bil-app11' && e.from === 'bastion').length > 0 },
  ],
  hints: [
    'Ordre du gel : maintenance (<code>sudo touch /srv/billetterie/maintenance.on</code>), puis <code>sudo systemctl stop billetterie billetterie-worker billetterie-export.timer</code>, puis seulement <code>ALTER DATABASE billetterie SET default_transaction_read_only = on</code>. Ce réglage ne touche que les <b>nouvelles</b> sessions : vérifie <code>pg_stat_activity</code>.',
    'Sur pve-stade : <code>sudo qm snapshot 121 avant_bascule</code> et <code>122</code> (pas de tiret dans un nom d\'instantané Proxmox). Médias : la même commande rsync que mardi, avec <code>--delete</code> : 37 visuels ont été purgés depuis.',
    'La base de répétition occupe déjà bil-db11 : <code>pg_restore --clean --if-exists -j 4</code> (ou <code>dropdb</code> puis <code>createdb -O billetterie</code>). Compare <code>SELECT count(*) FROM commande</code> des deux côtés.',
    'Cible : <code>sudo systemctl enable --now billetterie billetterie-worker billetterie-export.timer</code> sur bil-app11 ; depuis le bastion <code>curl -sS --resolve billetterie.aurora-sport.fr:443:198.51.100.20 https://billetterie.aurora-sport.fr/healthz</code> ; <code>nsupdate</code> vers 198.51.100.20 ; <code>sleep 300</code> pour laisser expirer le cache du résolveur ; enfin l\'achat : <code>curl -sS -X POST -H \'Content-Type: application/json\' -d \'{"evenement":"AUR-TEST","quantite":1}\' https://billetterie.aurora-sport.fr/api/v1/commandes</code>.',
  ],
  solution: { bastion: M6 },
},
// ===================================================================== 7
{ id: 'project-7', n: 7, title: 'Revenir en arrière, proprement', level: 'Avancé', mins: 35, routers: { bastion: {} }, consoles: ['pj'], firstWindow: 't:bastion',
  brief: `<p>Dimanche 10 janvier, 1 h 35. L'achat de recette a échoué : Léa reçoit <code>psp_rejected</code>. Monetis refuse l'adresse de sortie de la cible, et seule leur équipe peut l'autoriser, pas avant lundi. Le critère « paiement fonctionnel » du GO/NO-GO n°2 ne sera pas rempli. Karim décide le <b>NO-GO</b> : retour arrière, avant le point de non-retour de 3 h 00.</p>
<ul><li>Conserve la preuve : le journal de billetterie de <code>bil-app11</code> dans <code>/srv/migration/incident-nuit1.log</code>.</li><li>Arrête et désactive la cible : plus aucun écrivain ne doit subsister de ce côté.</li><li>Remets le DNS sur 203.0.113.20, rouvre la base source en écriture, redémarre ses services, lève la maintenance.</li><li>Vérifie par le nom public, comme un client : page servie par <code>bil-app01</code> et achat de recette accepté.</li></ul>`,
  objectives: [
    { t: 'Preuve conservée : journal de billetterie de bil-app11 dans /srv/migration/incident-nuit1.log', c: L => { const f = L.w.fs['bil-app11']['/srv/migration/incident-nuit1.log']; return !!f && /source_ip_not_allowed/.test(f.body); } },
    { t: 'Cible arrêtée et désactivée : billetterie, worker et export inactifs sur bil-app11', c: L => units(L, 'bil-app11', false) && enabled(L, 'bil-app11', false) },
    { t: 'DNS revenu sur 203.0.113.20 (TTL 300), vérifié sur ns1 et ns2', c: L => dnsIs(L, PJ.IP.old, 300) && authSeen(L, PJ.IP.old) },
    { t: 'Base source rouverte en écriture, sessions applicatives en lecture-écriture', c: L => !db(L, 'bil-db01').ro && PJ.writers(L, 'bil-db01').length >= 2 },
    { t: 'Source rouverte au public : services actifs, page de maintenance levée', c: L => units(L, 'bil-app01', true) && !H(L, 'bil-app01').maint },
    { t: 'Retour vérifié par le nom public : page 200 et achat 201 servis par bil-app01', c: L => evs(L, 'http', e => e.site === 'bil-app01' && e.code === 200 && e.from === 'bastion').length > 0 && evs(L, 'achat', e => e.site === 'bil-app01' && e.code === 201).length > 0 },
    { t: 'Retour arrière achevé avant le point de non-retour (3 h 00)', c: L => !!L.w.mark.rb && L.w.mark.rb <= PJ.PNR1 },
  ],
  hints: [
    'La preuve d\'abord, elle disparaît avec les redémarrages : <code>sudo journalctl -u billetterie --since "2027-01-09 23:00" --no-pager > /srv/migration/incident-nuit1.log</code> sur bil-app11 (la redirection est faite par ton shell, dans un dossier où tu peux écrire).',
    'Arrêter la cible <b>avant</b> de rouvrir la source : <code>sudo systemctl disable --now billetterie billetterie-worker billetterie-export.timer</code>. Deux sites qui écrivent en même temps, c\'est deux bases à réconcilier.',
    'DNS : <code>nsupdate</code> avec delete puis <code>update add billetterie.aurora-sport.fr. 300 A 203.0.113.20</code>. Base : <code>ALTER DATABASE billetterie SET default_transaction_read_only = off</code> <b>avant</b> <code>systemctl start</code>, sinon les nouvelles sessions naîtraient en lecture seule.',
    'Puis <code>sudo rm /srv/billetterie/maintenance.on</code> sur bil-app01, <code>sleep 300</code> pour que le résolveur oublie la cible, et vérifie avec <code>curl -sSI https://billetterie.aurora-sport.fr/</code> (en-tête x-served-by) et l\'achat de recette.',
  ],
  solution: { bastion: M7 },
},
// ===================================================================== 8
{ id: 'project-8', n: 8, title: 'Boss : la seconde nuit', level: 'Avancé', mins: 45, routers: { bastion: {} }, consoles: ['pj'], firstWindow: 'c:pj', route: 'copil',
  brief: `<p>Samedi 16 janvier, 22 h 40. Monetis a autorisé 198.51.100.21 (ticket MON-48213). Une semaine de ventes s'est accumulée sur la source, la cible contient encore la base de la première nuit. Ce soir, tu mènes la bascule de bout en bout, et tu la refermes.</p>
<ul><li><b>Console</b> : ajoute au GO/NO-GO le critère issu de la nuit 1, démontre-le, fais consigner le GO.</li><li><b>Terminal</b> : gel, instantanés, médias, export, restauration, démarrage de la cible, bascule DNS, achat de recette réussi, puis réouverture avant 3 h 00. La source reste figée et désactivée, ses instantanés conservés.</li><li><b>Console</b> : recette jouée et PV signé par le métier, message de réouverture, bilan à chaud sans blâme, projet en hypercare.</li></ul>`,
  objectives: [
    { t: 'GO/NO-GO du 16 janvier : critère « appel authentifié au PSP depuis bil-app11 » ajouté, démontré, GO consigné par le sponsor', c: L => { const g = L.pj.go.n2; return !!g && g.extra.includes('C7') && g.dec === 'GO' && g.by === 'karim' && PJ.goCrits(L, 'n2').every(c => g.crit[c] === 'ok'); } },
    { t: 'Gel de la source et base migrée : export après le gel, restauré sans erreur, comptages égaux', c: L => H(L, 'bil-app01').maint && units(L, 'bil-app01', false) && db(L, 'bil-db01').ro && migrated(L) },
    { t: 'Médias de la semaine synchronisés (créations et suppressions), instantanés de la nuit pris après le gel', c: L => mediaSynced(L) && snapsAfterFreeze(L) },
    { t: 'Bascule : DNS sur 198.51.100.20 (TTL 300) ; cible active et activée ; source arrêtée et désactivée', c: L => dnsIs(L, PJ.IP.neu, 300) && units(L, 'bil-app11', true) && enabled(L, 'bil-app11', true) && units(L, 'bil-app01', false) && enabled(L, 'bil-app01', false) },
    { t: 'Réouverture avant 3 h 00, après un achat de recette réussi (201) sur bil-app11', c: L => { const o = L.w.mark.open; return !!o && o <= PJ.PNR2 && evs(L, 'achat', e => e.site === 'bil-app11' && e.code === 201 && e.t <= o).length > 0; } },
    { t: 'PV de recette signé par le métier avec la réserve Metabase suivie, message de réouverture envoyé', c: L => { const pv = L.pj.rec.pv; return !!pv && pv.by === 'thomas' && pv.reserves.includes('RC7') && L.pj.comm.find(m => m.id === 'm5').st === 'Envoyé'; } },
    { t: 'Bilan à chaud publié : enseignements sans blâme, actions attribuées, projet en hypercare', c: L => L.pj.bilan.status === 'Hypercare' },
  ],
  hints: [
    'Le critère manquant de la nuit 1 se démontre depuis la cible, avec le vrai jeton : sur bil-app11, <code>curl -sS -H "Authorization: Bearer $(sudo cat /etc/billetterie/psp.token)" https://api.monetis.eu/v2/merchants/AUR001/ping</code> doit répondre <code>"allowlisted":true</code>. Puis Comités → GO/NO-GO nuit 2 → « Ajouter le critère C7 ».',
    'La nuit se déroule comme le 9 janvier : gel complet (maintenance, 3 unités, lecture seule, sessions), instantanés <code>avant_bascule2</code>, <code>rsync --delete</code>, <code>pg_dump</code> frais (l\'ancien export a une semaine de retard), <code>pg_restore --clean --if-exists -j 4</code>.',
    'Après le /healthz par <code>--resolve</code>, la bascule DNS et <code>sleep 300</code>, l\'achat de recette doit renvoyer 201 : alors seulement <code>sudo rm /srv/billetterie/maintenance.on</code> sur bil-app11. Côté source : <code>sudo systemctl disable billetterie billetterie-worker billetterie-export.timer</code>, sans supprimer les instantanés.',
    'Recette : chaque cas reçoit le résultat constaté ; RC7 (Metabase encore pointé sur l\'ancienne base) en « Réserve » avec responsable et échéance ; PV signé par Thomas. Communication : envoyer m5. Bilan : E1 à E5, un responsable par action, jamais E6 ni E7, puis « Publier ».',
  ],
  solutionSteps: [
    'Terminal : <code>ssh bil-app11</code>, <code>curl -sS -H "Authorization: Bearer $(sudo cat /etc/billetterie/psp.token)" https://api.monetis.eu/v2/merchants/AUR001/ping</code>, <code>exit</code>.',
    'Console → Comités : GO/NO-GO nuit 2, « Ajouter le critère C7 », passer C1 à C7 à « Satisfait », décision GO par Karim.',
    'Terminal : même déroulé que la nuit 1 (gel, lecture seule, <code>qm snapshot 121/122 avant_bascule2</code>, <code>rsync --delete</code>, <code>pg_dump</code> vers billetterie-final2.dump, transfert, <code>pg_restore --clean --if-exists -j 4</code>, analyse, <code>enable --now</code> sur la cible, <code>curl --resolve …/healthz</code>, <code>nsupdate</code> vers 198.51.100.20, <code>sleep 300</code>, achat de recette 201).',
    'Terminal : <code>sudo rm /srv/billetterie/maintenance.on</code> sur bil-app11 ; <code>sudo systemctl disable billetterie billetterie-worker billetterie-export.timer</code> sur bil-app01.',
    'Console → Recette : RC1 à RC6 « OK », RC7 « Réserve » (Sofiane, 22 janvier) ; signer le PV avec Thomas. Communication : envoyer m5.',
    'Console → Bilan : cocher E1 à E5, attribuer chaque action, « Publier le bilan à chaud ».',
  ],
  solve: (L, api) => {
    api.sh(L, M8_PING);
    act(L, 'go.addCrit', { n: 'n2', id: 'C7' }); for (const c of PJ.goCrits(L, 'n2')) act(L, 'go.crit', { n: 'n2', id: c, v: 'ok' });
    act(L, 'go.decide', { n: 'n2', dec: 'GO', by: 'karim', note: 'Monetis a autorisé 198.51.100.21, appel authentifié vérifié depuis bil-app11.' });
    api.sh(L, M8_NIGHT);
    for (const [id] of PJ.CASES) act(L, 'rec.set', id === 'RC7' ? { id, v: 'Réserve', own: 'sofiane', due: '2027-01-22' } : { id, v: 'OK' });
    act(L, 'rec.sign', { by: 'thomas' }); act(L, 'comm.send', { id: 'm5' });
    for (const [id, , ok] of PJ.LESSONS) if (ok) { act(L, 'bilan.les', { id, on: true }); act(L, 'bilan.act', { id, owner: { E1: 'quentin', E2: 'sofiane', E3: 'moi', E4: 'moi', E5: 'quentin' }[id] }); }
    act(L, 'bilan.publish', {});
  },
},
];
})(typeof window !== 'undefined' ? window : globalThis);
