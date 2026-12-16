/* Uptime · Journaux et SIEM — 8 missions progressives (Fondation -> Intermédiaire -> Avancé / Boss).
   Chaque mission vérifie l'état final du modèle L (et non la frappe) et fournit solutionSteps + solve(L, api). */
(function (G) {
'use strict';
const SM = G.SM;

const ev = (L, type, pred) => (L.ev || []).some(e => e.type === type && (!pred || pred(e)));

G.LABS = [
  // =================================================================== Mission 1
  {
    id: 'siem-1', n: 1, title: 'Premier triage KQL : démasquer un password spray', level: 'Fondation', mins: 15,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 'c:siem',
    init: { scenario: 'spray', seed: 20261118 },
    brief: `
      <p>Ce matin à 11 h 14, plusieurs collaborateurs d'Aurora signalent des alertes de verrouillage de compte. Dans <b>Sentinelle SIEM</b>, une alerte <code>Password Spray multi-comptes (AD)</code> vient de s'ouvrir.</p>
      <p>Ta mission : utiliser la <b>Recherche KQL</b> pour confirmer l'IP source de l'attaque dans <code>SecurityEvent</code> (EventID 4625), vérifier dans <code>SigninLogs</code> quel compte externe a fini par céder sans MFA, puis promouvoir l'alerte en incident.</p>
      <p><b>Contexte Aurora :</b> en cas de password spraying, un attaquant teste un même mot de passe courant sur de nombreux comptes pour éviter le verrouillage individuel. L'agrégation <code>dcount(User)</code> par <code>SourceIP</code> révèle immédiatement l'anomalie.</p>
      <ul>
        <li>Exécute une requête KQL sur <code>SecurityEvent</code> filtrant <code>EventID == 4625</code> avec <code>summarize</code> par <code>SourceIP</code>.</li>
        <li>Exécute une requête KQL sur <code>SigninLogs</code> filtrant l'IP attaquante <code>185.220.101.47</code> ou <code>MFA == "none"</code>.</li>
        <li>Acquitte ou promeus l'alerte <code>R-001</code> (Password Spray) en incident.</li>
        <li>Exécute le playbook d'enrichissement Threat Intel (<code>PB-01</code>) sur l'incident.</li>
      </ul>`,
    objectives: [
      { t: 'Exécuter une requête KQL sur SecurityEvent (EventID 4625 + summarize)',
        c: L => ev(L, 'kql', e => e.table === 'SecurityEvent' && /4625/.test(e.query) && /summarize/i.test(e.query)) },
      { t: 'Lister les comptes ciblés par 185.220.101.47 dans SecurityEvent',
        c: L => ev(L, 'kql', e => e.table === 'SecurityEvent' && /185\.220\.101\.47/.test(e.query)) },
      { t: 'Interroger SigninLogs pour repérer la connexion réussie sans MFA (185.220.101.47)',
        c: L => ev(L, 'kql', e => e.table === 'SigninLogs' && (/185\.220\.101\.47/.test(e.query) || /MFA/i.test(e.query))) },
      { t: 'Promouvoir l\'alerte Password Spray (R-001) en incident SOC',
        c: L => L.incidents.some(i => i.alerts.some(aid => { const a = L.alerts.find(x => x.id === aid); return a && a.ruleId === 'R-001'; })) },
      { t: 'Exécuter le playbook d\'enrichissement Threat Intel (PB-01) sur l\'incident',
        c: L => L.incidents.some(i => i.playbookRun.includes('PB-01')) },
    ],
    hints: [
      'Ouvre l\'onglet <b>Recherche KQL</b> dans Sentinelle SIEM (ou le terminal <code>log01</code> avec <code>siem query "..."</code>).',
      'Pour compter les échecs 4625 par IP source : <code>SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc</code>.',
      'Pour vérifier Entra ID : <code>SigninLogs | where SourceIP == "185.220.101.47" | project timestamp, User, Country, MFA, ClientApp, Outcome</code>. Repère <code>prest-ondalis</code> en IMAP4 sans MFA.',
      'Va dans <b>Alertes</b>, sélectionne l\'alerte Password Spray, clique sur <b>Promouvoir en incident</b>, puis lance le playbook <code>PB-01</code> (ou via CLI : <code>siem alert promote R-001 "..."</code> puis <code>siem playbook run PB-01 INC-001 185.220.101.47</code>).',
    ],
    solutionSteps: [
      'Exécuter : SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc',
      'Lister les comptes ciblés : SecurityEvent | where SourceIP == "185.220.101.47" | project timestamp, User, EventID',
      'Exécuter : SigninLogs | where SourceIP == "185.220.101.47" | project timestamp, User, Country, MFA, Outcome',
      'Promouvoir l\'alerte Password Spray (R-001) en incident puis lancer le playbook PB-01.',
    ],
    solution: {
      log01: [
        'siem status',
        'siem alerts',
        'siem query "SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc"',
        'siem query "SecurityEvent | where SourceIP == \'185.220.101.47\' | project timestamp, User, EventID"',
        'siem query "SigninLogs | where SourceIP == \'185.220.101.47\' | project timestamp, User, Country, MFA, Outcome"',
        'siem alert promote R-001 "Password Spray & compromission prest-ondalis"',
        'siem incidents',
        'siem playbooks',
        'siem playbook run PB-01 INC-001 185.220.101.47',
        'siem incidents',
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc' });
      api.act(L, 'kql', { query: 'SecurityEvent | where SourceIP == "185.220.101.47" | project timestamp, User, EventID' });
      api.act(L, 'kql', { query: 'SigninLogs | where SourceIP == "185.220.101.47" | project timestamp, User, Country, MFA, Outcome' });
      const al = L.alerts.find(a => a.ruleId === 'R-001');
      const inc = api.act(L, 'incident.create', { title: 'Password Spray & compromission prest-ondalis', severity: 'Élevée', alertIds: al ? [al.id] : [], entities: ['prest-ondalis', '185.220.101.47'] });
      api.act(L, 'playbook.run', { incidentId: inc.id, playbookId: 'PB-01', target: '185.220.101.47' });
    },
  },

  // =================================================================== Mission 2
  {
    id: 'siem-2', n: 2, title: 'Réparer le collecteur Linux (rsyslog TLS 6514)', level: 'Fondation', mins: 18,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 't:log01',
    init: { scenario: 'spray', seed: 20261119, brokenCollector: true },
    brief: `
      <p>Plus aucun journal Linux (<code>web01</code>, <code>bastion</code>, <code>mon01</code>) n'arrive dans Sentinelle SIEM depuis ce matin. Le tableau de bord affiche le collecteur <code>log01</code> en erreur.</p>
      <p>Connecte-toi au terminal de <code>log01</code> pour diagnostiquer la panne avec <code>journalctl</code> et <code>systemctl</code>, passer le transfert <code>rsyslog</code> en <b>TCP + TLS sur le port 6514</b> avec le certificat CA <code>/etc/ssl/certs/aurora-siem-ca.crt</code>, valider la configuration puis vérifier la réception dans le SIEM.</p>
      <p><b>Rappel architecture :</b> Sentinelle SIEM refuse tout flux Syslog UDP 514 en clair. Le collecteur <code>log01</code> doit utiliser le driver <code>gtls</code> en TCP 6514 avec vérification du certificat CA interne Aurora.</p>
      <ul>
        <li>Consulte les erreurs de <code>rsyslog</code> via <code>journalctl -u rsyslog</code>.</li>
        <li>Corrige <code>/etc/rsyslog.d/10-tls-forward.conf</code> (driver <code>gtls</code>, <code>port="6514"</code>, <code>protocol="tcp"</code>, <code>aurora-siem-ca.crt</code>).</li>
        <li>Valide avec <code>rsyslogd -N1</code> et redémarre <code>systemctl restart rsyslog</code>.</li>
        <li>Envoie un événement de test avec <code>logger</code> et vérifie dans Sentinelle SIEM (table <code>Syslog</code>).</li>
      </ul>`,
    objectives: [
      { t: 'Diagnostiquer la panne rsyslog avec journalctl -u rsyslog',
        c: L => ev(L, 'cli.journalctl', e => !e.unit || e.unit === 'rsyslog') },
      { t: 'Configurer /etc/rsyslog.d/10-tls-forward.conf en TLS 6514/TCP avec la CA Aurora',
        c: L => !!L.collector.tlsEnabled },
      { t: 'Valider la configuration (rsyslogd -N1) et redémarrer rsyslog (état active)',
        c: L => L.collector.services.rsyslog === 'active' && L.collector.forwardingOk },
      { t: 'Envoyer un message de test via logger et vérifier la table Syslog en KQL',
        c: L => ev(L, 'cli.logger', e => e.forwarded) && ev(L, 'kql', e => e.table === 'Syslog' && e.total > 0) },
      { t: 'Vérifier la chaîne TLS 6514 (openssl s_client) et la connexion établie (ss -tlnp)',
        c: L => ev(L, 'cli.openssl', e => e.tlsOk) && ev(L, 'cli.ss', e => e.forwardingOk) },
    ],
    hints: [
      'Lance <code>journalctl -u rsyslog</code> et <code>cat /etc/rsyslog.d/10-tls-forward.conf</code> sur <code>log01</code> : tu verras que le collecteur tente d\'envoyer en UDP 514 en clair, refusé par le SIEM.',
      'Tu peux réécrire le fichier avec <code>echo \'global(DefaultNetstreamDriver="gtls" DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt")\\n*.* action(type="omfwd" target="siem.aurora-sport.fr" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1")\' | tee /etc/rsyslog.d/10-tls-forward.conf</code>.',
      'Vérifie la syntaxe avec <code>rsyslogd -N1</code>, redémarre avec <code>systemctl restart rsyslog</code>, puis contrôle TLS avec <code>openssl s_client -connect siem.aurora-sport.fr:6514 -CAfile /etc/ssl/certs/aurora-siem-ca.crt</code> et <code>ss -tlnp</code>.',
      'Teste l\'envoi avec <code>logger -t aurora-test "Test collecte TLS Aurora"</code> puis exécute <code>siem query "Syslog | take 10"</code>.',
    ],
    solutionSteps: [
      'Sur log01 : journalctl -u rsyslog et cat /etc/rsyslog.d/10-tls-forward.conf',
      'Écrire la configuration TLS 6514 (gtls + CA /etc/ssl/certs/aurora-siem-ca.crt) dans /etc/rsyslog.d/10-tls-forward.conf',
      'Exécuter rsyslogd -N1, systemctl restart rsyslog, openssl s_client -connect siem.aurora-sport.fr:6514 et ss -tlnp',
      'Exécuter logger -t aurora-test "Test collecte TLS Aurora" puis interroger Syslog | take 10.',
    ],
    solution: {
      log01: [
        'systemctl status rsyslog',
        'journalctl -u rsyslog -n 10',
        'cat /etc/rsyslog.d/10-tls-forward.conf',
        'echo \'global(DefaultNetstreamDriver="gtls" DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt")\\n*.* action(type="omfwd" target="siem.aurora-sport.fr" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1")\' | tee /etc/rsyslog.d/10-tls-forward.conf',
        'rsyslogd -N1',
        'systemctl restart rsyslog',
        'openssl s_client -connect siem.aurora-sport.fr:6514 -CAfile /etc/ssl/certs/aurora-siem-ca.crt',
        'ss -tlnp',
        'logger -t aurora-test "Test collecte TLS Aurora"',
        'tail -n 5 /var/log/syslog',
        'siem query "Syslog | take 10"',
      ].join('\n'),
    },
    solve(L, api) {
      L.collector.files['/etc/rsyslog.d/10-tls-forward.conf'] = 'global(DefaultNetstreamDriver="gtls" DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt")\n*.* action(type="omfwd" target="siem.aurora-sport.fr" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1")\n';
      L.collector.services.rsyslog = 'active';
      SM.logEv(L, 'cli.journalctl', { unit: 'rsyslog' });
      SM.logEv(L, 'cli.rsyslogd_check', { ok: true });
      api.act(L, 'collector.sync');
      SM.logEv(L, 'cli.openssl', { target: 'siem.aurora-sport.fr:6514', tlsOk: true });
      SM.logEv(L, 'cli.ss', { forwardingOk: true, tlsEnabled: true });
      SM.logEv(L, 'cli.logger', { msg: 'Test collecte TLS Aurora', forwarded: true });
      api.act(L, 'kql', { query: 'Syslog | take 10' });
    },
  },

  // =================================================================== Mission 3
  {
    id: 'siem-3', n: 3, title: 'Synchronisation NTP et normalisation ECS', level: 'Fondation', mins: 18,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 't:log01',
    init: { scenario: 'spray', seed: 20261120, ntpDrift: true },
    brief: `
      <p>Lors de la dernière enquête, les événements Linux arrivaient avec <b>47 secondes d'avance</b> sur les journaux Active Directory, rendant la chronologie fausse. De plus, les journaux du pare-feu <code>fw01</code> ne sont plus normalisés en <b>ECS</b>.</p>
      <p><b>Impact SOC :</b> sans synchronisation NTP (&lt; 10 ms) et sans schéma commun ECS (<code>AllEvents</code>), les règles de corrélation à fenêtre temporelle échouent et la chasse transversale devient impossible.</p>
      <ul>
        <li>Diagnostique la dérive d'horloge sur <code>log01</code> avec <code>chronyc tracking</code> et <code>cat /etc/chrony/chrony.conf</code>.</li>
        <li>Décommente/ajoute <code>server ntp1.aurora.local iburst</code> dans <code>/etc/chrony/chrony.conf</code> et démarre <code>chronyd</code>.</li>
        <li>Dans Sentinelle SIEM (<b>Collecte &amp; ECS</b>), active le parseur ECS sur le pare-feu <code>fw01</code>.</li>
        <li>Exécute une requête KQL sur la vue unifiée <code>AllEvents</code> regroupant les événements par <code>event.dataset</code>.</li>
      </ul>`,
    objectives: [
      { t: 'Vérifier l\'état NTP sur log01 avec chronyc tracking',
        c: L => ev(L, 'cli.chronyc') },
      { t: 'Configurer ntp1.aurora.local dans /etc/chrony/chrony.conf et synchroniser chronyd (< 10 ms)',
        c: L => L.collector.ntpSynced && L.collector.services.chronyd === 'active' && L.collector.ntpOffsetMs < 10 },
      { t: 'Vérifier les sources NTP actives avec chronyc sources après resynchronisation',
        c: L => ev(L, 'cli.chronyc', e => e.sub === 'sources' && e.synced) },
      { t: 'Activer le parseur de normalisation ECS sur le pare-feu fw01',
        c: L => { const s = L.sources.find(x => x.id === 'src-fw'); return !!(s && s.ecs); } },
      { t: 'Interroger la vue normalisée AllEvents avec summarize by event.dataset',
        c: L => ev(L, 'kql', e => e.table === 'AllEvents' && /summarize/i.test(e.query)) },
    ],
    hints: [
      'Sur <code>log01</code>, lance <code>chronyc tracking</code> puis <code>cat /etc/chrony/chrony.conf</code> : la ligne <code>server ntp1.aurora.local iburst</code> est commentée.',
      'Tu peux la décommenter avec <code>sed -i "s/# server/server/" /etc/chrony/chrony.conf</code> puis lancer <code>systemctl restart chronyd</code>, <code>chronyc makestep</code> et <code>chronyc sources</code>.',
      'Dans Sentinelle SIEM, ouvre <b>Collecte &amp; ECS</b> et clique sur <b>Activer ECS</b> sur <code>fw01</code> (ou via CLI : <code>siem source ecs src-fw on</code>).',
      'Dans <b>Recherche KQL</b> (ou <code>siem query</code>), exécute : <code>AllEvents | summarize total = count() by event.dataset | sort by total desc</code>.',
    ],
    solutionSteps: [
      'Sur log01 : timedatectl, chronyc tracking, cat /etc/chrony/chrony.conf',
      'Décommenter server ntp1.aurora.local iburst dans /etc/chrony/chrony.conf, puis systemctl restart chronyd, chronyc makestep et chronyc sources',
      'Activer le parseur ECS sur fw01 (siem source ecs src-fw on ou via Collecte & ECS).',
      'Exécuter : AllEvents | summarize total = count() by event.dataset | sort by total desc',
    ],
    solution: {
      log01: [
        'timedatectl status',
        'chronyc tracking',
        'cat /etc/chrony/chrony.conf',
        'sed -i "s/# server/server/" /etc/chrony/chrony.conf',
        'systemctl restart chronyd',
        'chronyc makestep',
        'chronyc sources',
        'siem sources',
        'siem source ecs src-fw on',
        'siem query "AllEvents | summarize total = count() by event.dataset | sort by total desc"',
      ].join('\n'),
    },
    solve(L, api) {
      SM.logEv(L, 'cli.chronyc', { sub: 'tracking', synced: false });
      L.collector.files['/etc/chrony/chrony.conf'] = 'server ntp1.aurora.local iburst\nserver ntp2.aurora.local iburst\ndriftfile /var/lib/chrony/chrony.drift\n';
      L.collector.services.chronyd = 'active';
      L.collector.ntpSynced = true;
      L.collector.ntpOffsetMs = 1.1;
      SM.logEv(L, 'cli.chronyc', { sub: 'sources', synced: true });
      api.act(L, 'collector.sync');
      api.act(L, 'source.update', { id: 'src-fw', ecs: true });
      api.act(L, 'kql', { query: 'AllEvents | summarize total = count() by event.dataset | sort by total desc' });
    },
  },

  // =================================================================== Mission 4
  {
    id: 'siem-4', n: 4, title: 'Déployer une règle Sigma / KQL (Kerberoasting & PowerShell)', level: 'Intermédiaire', mins: 20,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 'c:siem',
    init: { scenario: 'detect', seed: 20261121 },
    brief: `
      <p>L'audit interne a identifié deux angles morts dans Sentinelle SIEM : aucune règle ne détecte les demandes de tickets TGS Kerberos chiffrées en <b>RC4-HMAC (0x17)</b> (Kerberoasting, EventID 4769), ni les exécutions <b>PowerShell encodées</b> dans Sysmon (EventID 1).</p>
      <p><b>Démarche Detection-as-Code :</b> valide toujours ta requête en recherche historique avant de déployer la règle Sigma/KQL, puis contrôle dans <b>Alertes</b> que les vrais positifs remontent correctement.</p>
      <ul>
        <li>Valide en <b>Recherche KQL</b> que des événements <code>4769</code> avec <code>TicketEncryption == "0x17"</code> existent dans <code>SecurityEvent</code>.</li>
        <li>Déploie une règle de détection (via <b>Importer Sigma YAML</b> ou <b>Nouvelle règle KQL</b>) pour le Kerberoasting (<code>4769</code> + <code>0x17</code>).</li>
        <li>Déploie une seconde règle pour <code>Sysmon</code> EventID 1 contenant <code>EncodedCommand</code>.</li>
        <li>Vérifie dans <b>Alertes</b> que les deux nouvelles détections ont généré au moins une alerte et acquitte l'alerte Kerberoasting.</li>
      </ul>`,
    objectives: [
      { t: 'Chasser en KQL les tickets Kerberos 4769 en chiffrement RC4 (0x17)',
        c: L => ev(L, 'kql', e => e.table === 'SecurityEvent' && /4769/.test(e.query) && /0x17/.test(e.query)) },
      { t: 'Valider en KQL les exécutions PowerShell EncodedCommand dans Sysmon',
        c: L => ev(L, 'kql', e => e.table === 'Sysmon' && /EncodedCommand/i.test(e.query) && e.total > 0) },
      { t: 'Créer et activer une règle de détection Kerberoasting (4769 + 0x17) avec hits > 0',
        c: L => L.rules.some(r => r.enabled && /4769/.test(r.kql) && /0x17/.test(r.kql) && r.hits > 0) },
      { t: 'Créer et activer une règle Sysmon PowerShell EncodedCommand avec hits > 0',
        c: L => L.rules.some(r => r.enabled && /Sysmon/i.test(r.kql) && /EncodedCommand/i.test(r.kql) && r.hits > 0) },
      { t: 'Acquitter l\'alerte générée par la nouvelle règle Kerberoasting',
        c: L => L.alerts.some(a => { const r = L.rules.find(x => x.id === a.ruleId); return r && /4769/.test(r.kql) && (a.status === 'ack' || a.incidentId); }) },
    ],
    hints: [
      'Commence dans <b>Recherche KQL</b> (ou <code>siem query</code>) avec : <code>SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17"</code> puis <code>Sysmon | where EventID == 1 and CommandLine contains "EncodedCommand"</code>.',
      'Dans <b>Règles &amp; Sigma</b>, clique sur <b>Importer Sigma YAML</b> (ou via CLI : <code>siem rule create "Kerberoasting RC4" "SecurityEvent | where EventID == 4769 and TicketEncryption == \'0x17\'"</code>).',
      'Répète l\'opération pour PowerShell EncodedCommand dans Sysmon.',
      'Ouvre ensuite <b>Alertes</b> et acquitte l\'alerte Kerberoasting (ou via CLI : <code>siem alert ack R-005</code>).',
    ],
    solutionSteps: [
      'Exécuter en KQL : SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17"',
      'Exécuter en KQL : Sysmon | where EventID == 1 and CommandLine contains "EncodedCommand"',
      'Déployer les deux règles (Kerberoasting RC4 4769 et PowerShell EncodedCommand Sysmon 1).',
      'Acquitter l\'alerte Kerberoasting.',
    ],
    solution: {
      log01: [
        'siem rules',
        'siem query "SecurityEvent | where EventID == 4769 and TicketEncryption == \'0x17\'"',
        'siem query "Sysmon | where EventID == 1 and CommandLine contains \'EncodedCommand\'"',
        'siem rule create "Kerberoasting RC4-HMAC (EventID 4769)" "SecurityEvent | where EventID == 4769 and TicketEncryption == \'0x17\'" --severity Élevée --technique T1558.003',
        'siem rule create "PowerShell EncodedCommand via Sysmon" "Sysmon | where EventID == 1 and CommandLine contains \'EncodedCommand\'" --severity Élevée --technique T1059.001',
        'siem rules',
        'siem alerts',
        'siem alert ack R-005',
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17"' });
      api.act(L, 'kql', { query: 'Sysmon | where EventID == 1 and CommandLine contains "EncodedCommand"' });
      const r1 = api.act(L, 'rule.create', { name: 'Kerberoasting RC4-HMAC (EventID 4769)', severity: 'Élevée', tactic: 'TA0006', technique: 'T1558.003', kql: 'SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17"' });
      api.act(L, 'rule.create', { name: 'PowerShell EncodedCommand via Sysmon', severity: 'Élevée', tactic: 'TA0002', technique: 'T1059.001', kql: 'Sysmon | where EventID == 1 and CommandLine contains "EncodedCommand"' });
      const al = L.alerts.find(a => a.ruleId === r1.id);
      if (al) api.act(L, 'alert.status', { id: al.id, status: 'ack' });
    },
  },

  // =================================================================== Mission 5
  {
    id: 'siem-5', n: 5, title: 'Maîtriser les faux positifs sans créer d\'angle mort', level: 'Intermédiaire', mins: 22,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 'c:siem',
    init: { scenario: 'fp', seed: 20261122 },
    brief: `
      <p>Les analystes du SOC se plaignent de fatigue d'alerte : les règles <code>R-002</code> (PowerShell générique, 78 % de faux positifs) et <code>R-003</code> (Échecs d'authentification répétés, 62 % de faux positifs) sonnent toute la journée à cause du script de sauvegarde <code>svc-backup</code> et de la sonde Centreon <code>svc-centreon</code> (<code>10.10.20.12</code>).</p>
      <p>Attention : <b>ne désactive pas ces règles</b> ! Affine-les avec des exclusions ciblées et documente les faux positifs dans la file d'alertes.</p>
      <ul>
        <li>Inspecte les événements déclencheurs en KQL pour identifier les deux comptes de service légitimes.</li>
        <li>Affine <code>R-002</code> en excluant <code>svc-backup</code> (tout en laissant <code>R-002</code> active).</li>
        <li>Affine <code>R-003</code> en excluant <code>svc-centreon</code> ou <code>10.10.20.12</code> (tout en laissant <code>R-003</code> active).</li>
        <li>Classe les deux alertes bruyantes en <b>Faux positif</b> avec un motif documenté.</li>
      </ul>`,
    objectives: [
      { t: 'Inspecter en KQL les événements déclencheurs de svc-backup ou svc-centreon',
        c: L => ev(L, 'kql', e => /svc-backup|svc-centreon|10\.10\.20\.12/i.test(e.query) && e.total > 0) },
      { t: 'Affiner la règle R-002 en excluant svc-backup (règle maintenue active)',
        c: L => { const r = L.rules.find(x => x.id === 'R-002'); return !!(r && r.enabled && /svc-backup/i.test(r.kql) && r.fpRate <= 20); } },
      { t: 'Affiner la règle R-003 en excluant svc-centreon ou 10.10.20.12 (règle maintenue active)',
        c: L => { const r = L.rules.find(x => x.id === 'R-003'); return !!(r && r.enabled && (/svc-centreon|10\.10\.20\.12/i.test(r.kql)) && r.fpRate <= 20); } },
      { t: 'Qualifier l\'alerte R-002 en Faux positif avec un motif documenté',
        c: L => L.alerts.some(a => a.ruleId === 'R-002' && a.status === 'fp' && a.fpReason.length >= 4) },
      { t: 'Qualifier l\'alerte R-003 en Faux positif avec un motif documenté',
        c: L => L.alerts.some(a => a.ruleId === 'R-003' && a.status === 'fp' && a.fpReason.length >= 4) },
    ],
    hints: [
      'Inspecte d\'abord les événements bruyants en KQL : <code>SecurityEvent | where User == "svc-backup"</code> et <code>SecurityEvent | where User == "svc-centreon"</code>.',
      'Dans <b>Règles &amp; Sigma</b>, clique sur <b>Affiner</b> sur <code>R-002</code> et exclus <code>svc-backup</code> (ou via CLI : <code>siem rule tune R-002 --exclude svc-backup</code>).',
      'Fais de même sur <code>R-003</code> avec <code>svc-centreon</code> (ou <code>10.10.20.12</code>).',
      'Dans <b>Alertes</b>, qualifie <code>R-002</code> et <code>R-003</code> en <b>Faux positif</b> avec une justification courte (ou via CLI : <code>siem alert fp R-002 "Script de sauvegarde"</code>).',
    ],
    solutionSteps: [
      'Inspecter en KQL : SecurityEvent | where User == "svc-backup" et SecurityEvent | where User == "svc-centreon".',
      'Affiner R-002 avec l\'exclusion svc-backup et R-003 avec l\'exclusion svc-centreon.',
      'Qualifier les alertes R-002 et R-003 en Faux positif avec un motif documenté.',
    ],
    solution: {
      log01: [
        'siem rules',
        'siem query "SecurityEvent | where User == \'svc-backup\' | take 5"',
        'siem query "SecurityEvent | where User == \'svc-centreon\' | take 5"',
        'siem rule tune R-002 --exclude svc-backup',
        'siem rule tune R-003 --exclude svc-centreon',
        'siem rule enable R-002',
        'siem rule enable R-003',
        'siem alert fp R-002 "Script de sauvegarde planifié svc-backup"',
        'siem alert fp R-003 "Sonde Centreon mon01 (10.10.20.12)"',
        'siem alerts',
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'SecurityEvent | where User == "svc-backup" | take 5' });
      api.act(L, 'rule.update', { id: 'R-002', exclusion: 'svc-backup' });
      api.act(L, 'rule.update', { id: 'R-003', exclusion: 'svc-centreon' });
      const a2 = L.alerts.find(a => a.ruleId === 'R-002');
      const a3 = L.alerts.find(a => a.ruleId === 'R-003');
      if (a2) api.act(L, 'alert.status', { id: a2.id, status: 'fp', fpReason: 'Script de sauvegarde planifié svc-backup' });
      if (a3) api.act(L, 'alert.status', { id: a3.id, status: 'fp', fpReason: 'Sonde Centreon mon01 (10.10.20.12)' });
    },
  },

  // =================================================================== Mission 6
  {
    id: 'siem-6', n: 6, title: 'Corrélation multi-sources (join) & UEBA', level: 'Intermédiaire', mins: 22,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 'c:siem',
    init: { scenario: 'correlate', seed: 20261123 },
    brief: `
      <p>Le module <b>UEBA</b> vient de faire grimper le score de risque de <code>t.durand</code> à <b>92 / 100</b> : connexion depuis la Roumanie 12 minutes après Paris, transfert de 48 Mo vers un domaine inconnu, et installation de service <code>7045</code> sur <code>SRV-FICHIERS01</code>.</p>
      <p><b>Objectif analytique :</b> prouver la chaîne d'attaque complète en croisant l'identité cloud (<code>SigninLogs</code>) avec le trafic sortant (<code>Proxy</code>) via <code>join</code>, vérifier la persistance Windows (<code>7045</code>), puis contenir immédiatement avec les playbooks SOAR.</p>
      <ul>
        <li>Exécute une requête KQL corrélant <code>SigninLogs</code> et <code>Proxy</code> avec l'opérateur <code>join</code> sur la colonne <code>User</code>.</li>
        <li>Vérifie en KQL le mouvement latéral / service <code>7045</code> sur <code>SRV-FICHIERS01</code> dans <code>SecurityEvent</code>.</li>
        <li>Ouvre un incident corrélé pour la compromission de <code>t.durand</code>.</li>
        <li>Exécute les playbooks SOAR <code>PB-02</code> (Révoquer les sessions Entra ID) et <code>PB-03</code> (Bloquer l'IP sur <code>fw01</code>).</li>
      </ul>`,
    objectives: [
      { t: 'Corréler SigninLogs et Proxy en KQL avec l\'opérateur join sur User',
        c: L => ev(L, 'kql', e => /join/i.test(e.query) && /Proxy/i.test(e.query) && e.total > 0) },
      { t: 'Vérifier l\'installation de service suspect (EventID 7045) dans SecurityEvent',
        c: L => ev(L, 'kql', e => e.table === 'SecurityEvent' && /7045/.test(e.query) && e.total > 0) },
      { t: 'Ouvrir un incident corrélé sur l\'affaire t.durand',
        c: L => L.incidents.length >= 1 },
      { t: 'Exécuter les playbooks PB-02 (Entra ID) et PB-03 (Blocage IP fw01) sur l\'incident',
        c: L => L.incidents.some(i => i.playbookRun.includes('PB-02') && i.playbookRun.includes('PB-03')) },
      { t: 'Passer l\'incident t.durand à l\'état Contenu après confinement',
        c: L => L.incidents.some(i => i.status === 'contained' || i.status === 'closed') },
    ],
    hints: [
      'Dans <b>Recherche KQL</b> (ou <code>siem query</code>), exécute : <code>SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User</code>.',
      'Pour vérifier le mouvement latéral : <code>SecurityEvent | where EventID == 7045 | project timestamp, Host, User, ServiceName, CommandLine</code>.',
      'Va dans <b>Alertes</b> (promeus <code>R-004</code>) ou via CLI : <code>siem incident create "Compromission t.durand" --alert R-004</code>.',
      'Exécute <code>PB-02</code> et <code>PB-03</code> puis marque l\'incident <b>Contenu</b> (<code>siem incident status INC-001 contained</code>).',
    ],
    solutionSteps: [
      'Exécuter en KQL : SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User',
      'Exécuter en KQL : SecurityEvent | where EventID == 7045',
      'Promouvoir l\'alerte R-004 (ou créer un incident) dans Incidents & SOAR.',
      'Exécuter les playbooks PB-02 et PB-03 puis passer l\'incident à l\'état Contenu.',
    ],
    solution: {
      log01: [
        'siem alerts',
        'siem query "SigninLogs | where RiskLevel == \'high\' | join kind=inner (Proxy | where BytesOut > 10000000) on User"',
        'siem query "SecurityEvent | where EventID == 7045 | project timestamp, Host, User, ServiceName, CommandLine"',
        'siem incident create "Compromission t.durand — Exfiltration & Service 7045" --alert R-004 --severity Élevée',
        'siem playbook run PB-02 INC-001 t.durand',
        'siem playbook run PB-03 INC-001 91.214.124.88',
        'siem incident status INC-001 contained "Sessions Entra révoquées et IP bloquée sur fw01"',
        'siem incidents',
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User' });
      api.act(L, 'kql', { query: 'SecurityEvent | where EventID == 7045' });
      const al = L.alerts.find(a => a.ruleId === 'R-004');
      const inc = api.act(L, 'incident.create', { title: 'Compromission t.durand — Exfiltration & Service 7045', severity: 'Élevée', alertIds: al ? [al.id] : [], entities: ['t.durand', 'PC-TDURAND', 'SRV-FICHIERS01'] });
      api.act(L, 'playbook.run', { incidentId: inc.id, playbookId: 'PB-02', target: 't.durand' });
      api.act(L, 'playbook.run', { incidentId: inc.id, playbookId: 'PB-03', target: '91.214.124.88' });
      api.act(L, 'incident.status', { id: inc.id, status: 'contained', note: 'Sessions révoquées et IP bloquée.' });
    },
  },

  // =================================================================== Mission 7
  {
    id: 'siem-7', n: 7, title: 'Rétention NIS2 et maîtrise du budget SIEM', level: 'Avancé', mins: 25,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 'c:siem',
    init: { scenario: 'all', seed: 20261124, costCrisis: true },
    brief: `
      <p>Karim (DSI) vient de recevoir la facture mensuelle du SIEM : elle dépasse largement le plafond de <b>3 200 € / mois</b> parce que toutes les sources sont conservées <b>180 jours en stockage Hot</b> — et pourtant Aurora n'est même pas conforme <b>NIS2</b>, car l'archive froide s'arrête à 180 jours au lieu des <b>365 jours</b> exigés !</p>
      <p><b>Architecture cible :</b> conserver 30 à 60 jours en stockage <b>Hot</b> pour les investigations rapides, basculer l'historique long en archive <b>Cold WORM</b> sur 365 jours pour NIS2, et activer le filtrage du bruit réseau (healthchecks, multicast, CDN) sur <code>fw01</code> et <code>proxy01</code>.</p>
      <ul>
        <li>Ouvre l'onglet <b>Rétention &amp; NIS2</b>.</li>
        <li>Active le <b>Filtre bruit (-42 %)</b> sur les deux sources les plus volumineuses : <code>Pare-feu PA-3410 (fw01)</code> et <code>Proxy HTTP/HTTPS (proxy01)</code>.</li>
        <li>Ramène la rétention <b>Hot</b> entre <code>30</code> et <code>60</code> jours sur les sources volumineuses tout en portant l'archive <b>Cold</b> à <code>365</code> jours minimum sur <b>toutes</b> les sources.</li>
        <li>Atteins simultanément <b>Conformité NIS2 = Conforme</b> et un coût mensuel <b>&le; 3 200 €</b>.</li>
      </ul>`,
    objectives: [
      { t: 'Mesurer la volumétrie par source dans AllEvents / Firewall / Proxy en KQL',
        c: L => ev(L, 'kql', e => (e.table === 'Firewall' || e.table === 'Proxy' || e.table === 'AllEvents') && /summarize/i.test(e.query)) },
      { t: 'Activer le filtrage du bruit sur le Pare-feu (fw01)',
        c: L => !!(L.sources.find(s => s.id === 'src-fw') || {}).noisyFilter },
      { t: 'Activer le filtrage du bruit sur le Proxy (proxy01)',
        c: L => !!(L.sources.find(s => s.id === 'src-proxy') || {}).noisyFilter },
      { t: 'Atteindre 100 % de conformité NIS2 (Hot >= 30 j et Cold >= 365 j sur toutes les sources)',
        c: (L, api) => api.retention(L).nis2Ok },
      { t: 'Ramener le coût mensuel estimé sous le budget de 3 200 € / mois',
        c: (L, api) => { const r = api.retention(L); return r.monthlyCost <= r.budgetMax; } },
    ],
    hints: [
      'Commence par mesurer la volumétrie avec <code>AllEvents | summarize events = count() by event.dataset</code> puis ouvre <b>Rétention &amp; NIS2</b> (ou <code>siem retention</code>).',
      'Active le filtre bruit (-42 %) sur <code>fw01</code> et <code>proxy01</code> (via la console ou <code>siem source filter src-fw on</code> et <code>siem source filter src-proxy on</code>).',
      'Passe la rétention à Hot = <code>30</code> j, Warm = <code>90</code> j, Cold = <code>365</code> j sur toutes les sources (ou <code>siem source retention all 30 90 365</code>).',
      'Vérifie que toutes les lignes affichent <b>NIS2 : OK</b> et que le coût total est inférieur ou égal à <b>3 200 €</b>.',
    ],
    solutionSteps: [
      'Mesurer la volumétrie : AllEvents | summarize total = count() by event.dataset | sort by total desc',
      'Activer le filtre de bruit (-42 %) sur fw01 et proxy01.',
      'Régler toutes les sources sur Hot = 30 j, Warm = 90 j, Cold = 365 j.',
      'Vérifier que Conformité NIS2 passe à Conforme et que le coût mensuel passe sous 3 200 €.',
    ],
    solution: {
      log01: [
        'df -h',
        'siem retention',
        'siem query "AllEvents | summarize total = count() by event.dataset | sort by total desc"',
        'siem source filter src-fw on',
        'siem source filter src-proxy on',
        'siem source retention all 30 90 365',
        'siem retention',
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'AllEvents | summarize total = count() by event.dataset | sort by total desc' });
      api.act(L, 'source.update', { id: 'src-fw', noisyFilter: true });
      api.act(L, 'source.update', { id: 'src-proxy', noisyFilter: true });
      for (const s of L.sources) {
        api.act(L, 'source.update', { id: s.id, hotDays: 30, warmDays: 90, coldDays: 365 });
      }
    },
  },

  // =================================================================== Mission 8 — BOSS
  {
    id: 'siem-8', n: 8, title: 'Boss — L\'alerte de 22 h 14 : collecte, chasse, Sigma & SOAR', level: 'Avancé', mins: 35,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 'c:siem',
    init: { scenario: 'boss', seed: 20261125, brokenCollector: true, ntpDrift: true },
    brief: `
      <p><b>22 h 14 — Astreinte SOC Aurora.</b> Plusieurs signaux convergent en même temps : le collecteur <code>log01</code> a perdu son lien TLS et dérive de 47 s, un password spray touche Entra ID, du Kerberoasting RC4 est en cours et le compte <code>t.durand</code> exfiltre des données tout en installant un service <code>7045</code> sur <code>SRV-FICHIERS01</code>.</p>
      <p><b>Consigne de crise :</b> travaille avec méthode entre le terminal <code>log01</code> et la console <b>Sentinelle SIEM</b>. Chaque correction sur le collecteur se répercute immédiatement dans le SIEM, et les playbooks SOAR te permettent de contenir l'attaque sans couper la production.</p>
      <p>Tu dois mener la réponse complète de bout en bout :</p>
      <ul>
        <li>Rétablir la collecte TLS 6514 et la synchronisation NTP sur <code>log01</code>.</li>
        <li>Activer la normalisation ECS sur <code>fw01</code> et corréler <code>SigninLogs</code> + <code>Proxy</code> en KQL (<code>join</code>).</li>
        <li>Déployer une règle de détection Kerberoasting (<code>4769</code> + <code>0x17</code>) pour couvrir cet angle mort.</li>
        <li>Ouvrir un incident majeur, exécuter les playbooks de confinement (<code>PB-02</code> révocation Entra ID + <code>PB-03</code> blocage IP <code>fw01</code> + <code>PB-04</code> escalade EDR), puis marquer l'incident <b>Contenu</b> ou <b>Clôturé</b>.</li>
      </ul>`,
    objectives: [
      { t: 'Rétablir rsyslog TLS 6514 et la synchronisation NTP sur log01',
        c: L => L.collector.forwardingOk && L.collector.ntpSynced },
      { t: 'Valider la configuration rsyslog (rsyslogd -N1) et vérifier le flux chiffré TLS (tcpdump)',
        c: L => ev(L, 'cli.rsyslogd_check', e => e.ok) && ev(L, 'cli.tcpdump', e => e.tlsEnabled) },
      { t: 'Activer le parseur ECS sur fw01',
        c: L => !!(L.sources.find(s => s.id === 'src-fw') || {}).ecs },
      { t: 'Corréler SigninLogs et Proxy en KQL avec join',
        c: L => ev(L, 'kql', e => /join/i.test(e.query) && /Proxy/i.test(e.query) && e.total > 0) },
      { t: 'Déployer et activer une règle Kerberoasting (4769 + 0x17)',
        c: L => L.rules.some(r => r.enabled && /4769/.test(r.kql) && /0x17/.test(r.kql) && r.hits > 0) },
      { t: 'Exécuter les 3 playbooks de confinement (PB-02, PB-03, PB-04) sur un incident',
        c: L => L.incidents.some(i => i.playbookRun.includes('PB-02') && i.playbookRun.includes('PB-03') && i.playbookRun.includes('PB-04')) },
      { t: 'Passer l\'incident à l\'état Contenu ou Clôturé',
        c: L => L.incidents.some(i => i.status === 'contained' || i.status === 'closed') },
    ],
    hints: [
      'Commence sur le terminal <code>log01</code> : corrige <code>/etc/rsyslog.d/10-tls-forward.conf</code> (TLS 6514 + CA) et <code>/etc/chrony/chrony.conf</code> (<code>server ntp1.aurora.local iburst</code>), valide avec <code>rsyslogd -N1</code>, redémarre <code>rsyslog</code> et <code>chronyd</code>, puis vérifie avec <code>tcpdump -i eth0 port 6514</code>.',
      'Active ECS sur <code>fw01</code> (<code>siem source ecs src-fw on</code>), puis lance le <code>join</code> entre <code>SigninLogs</code> et <code>Proxy</code>.',
      'Déploie la règle Kerberoasting RC4 (4769) via <b>Règles &amp; Sigma</b> ou <code>siem rule create</code>.',
      'Ouvre l\'incident, exécute <code>PB-02</code>, <code>PB-03</code> et <code>PB-04</code>, puis marque l\'incident <b>Contenu</b>.',
    ],
    solutionSteps: [
      'Sur log01 : rétablir /etc/rsyslog.d/10-tls-forward.conf en TLS 6514 + CA, valider rsyslogd -N1, décommenter ntp1.aurora.local dans /etc/chrony/chrony.conf, redémarrer rsyslog et chronyd, vérifier tcpdump.',
      'Activer ECS sur fw01.',
      'Exécuter SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User',
      'Déployer la règle Kerberoasting RC4 (4769).',
      'Ouvrir l\'incident, lancer PB-02, PB-03 et PB-04, puis passer l\'incident à Contenu.',
    ],
    solution: {
      log01: [
        'journalctl -u rsyslog -n 10',
        'echo \'global(DefaultNetstreamDriver="gtls" DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt")\\n*.* action(type="omfwd" target="siem.aurora-sport.fr" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1")\' | tee /etc/rsyslog.d/10-tls-forward.conf',
        'rsyslogd -N1',
        'systemctl restart rsyslog',
        'tcpdump -i eth0 port 6514',
        'sed -i "s/# server/server/" /etc/chrony/chrony.conf',
        'systemctl restart chronyd',
        'chronyc makestep',
        'auditctl -l',
        'siem source ecs src-fw on',
        'siem query "SigninLogs | where RiskLevel == \'high\' | join kind=inner (Proxy | where BytesOut > 10000000) on User"',
        'siem rule create "Kerberoasting RC4-HMAC (4769)" "SecurityEvent | where EventID == 4769 and TicketEncryption == \'0x17\'" --severity Élevée --technique T1558.003',
        'siem incident create "Incident majeur 22h14 — Compromission multi-sources Aurora" --severity Élevée',
        'siem playbook run PB-02 INC-001 t.durand',
        'siem playbook run PB-03 INC-001 91.214.124.88',
        'siem playbook run PB-04 INC-001 PC-TDURAND',
        'siem incident status INC-001 contained "Sessions révoquées, IP bloquée sur fw01, poste escaladé EDR."',
        'siem status',
      ].join('\n'),
    },
    solve(L, api) {
      L.collector.files['/etc/rsyslog.d/10-tls-forward.conf'] = 'global(DefaultNetstreamDriver="gtls" DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt")\n*.* action(type="omfwd" target="siem.aurora-sport.fr" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1")\n';
      L.collector.files['/etc/chrony/chrony.conf'] = 'server ntp1.aurora.local iburst\nserver ntp2.aurora.local iburst\n';
      L.collector.services.rsyslog = 'active';
      L.collector.services.chronyd = 'active';
      L.collector.ntpSynced = true;
      L.collector.ntpOffsetMs = 1.0;
      SM.logEv(L, 'cli.rsyslogd_check', { ok: true });
      SM.logEv(L, 'cli.tcpdump', { port: 6514, tlsEnabled: true });
      api.act(L, 'collector.sync');
      api.act(L, 'source.update', { id: 'src-fw', ecs: true });
      api.act(L, 'kql', { query: 'SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User' });
      api.act(L, 'rule.create', { name: 'Kerberoasting RC4-HMAC (4769)', severity: 'Élevée', tactic: 'TA0006', technique: 'T1558.003', kql: 'SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17"' });
      const inc = api.act(L, 'incident.create', { title: 'Incident majeur 22h14 — Compromission multi-sources Aurora', severity: 'Élevée', alertIds: L.alerts.slice(0, 2).map(a => a.id), entities: ['t.durand', 'prest-ondalis', 'SRV-FICHIERS01'] });
      api.act(L, 'playbook.run', { incidentId: inc.id, playbookId: 'PB-02', target: 't.durand' });
      api.act(L, 'playbook.run', { incidentId: inc.id, playbookId: 'PB-03', target: '91.214.124.88' });
      api.act(L, 'playbook.run', { incidentId: inc.id, playbookId: 'PB-04', target: 'PC-TDURAND' });
      api.act(L, 'incident.status', { id: inc.id, status: 'contained', note: 'Sessions révoquées, IP bloquée sur fw01, poste escaladé EDR.' });
    },
  },
];
})(typeof window !== 'undefined' ? window : globalThis);
