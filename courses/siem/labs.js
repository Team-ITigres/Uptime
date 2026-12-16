/* Uptime · Journaux et SIEM — 8 missions progressives (Fondation -> Intermédiaire -> Avancé / Boss).
   Chaque mission vérifie l'état final du modèle L (et non la frappe) et fournit solutionSteps + solve(L, api).
   Les solutions terminal utilisent les vraies commandes : bash, rsyslog, chrony, Azure CLI (az monitor, az sentinel, az rest). */
(function (G) {
'use strict';
const SM = G.SM;

const ev = (L, type, pred) => (L.ev || []).some(e => e.type === type && (!pred || pred(e)));
// Espace de travail Log Analytics (customerId) et playbooks (Logic Apps) d'Aurora, cf. SM.AZ
const WS = '7f3c2b1e-5a64-4d0b-9e21-6c8a4f9d3b57';
const LA = n => `/subscriptions/3b9e6c41-2a7d-4f0e-9c58-81d4a7e2b6f0/resourceGroups/rg-aurora-soc/providers/Microsoft.Logic/workflows/${n}`;
const q = (kql, fmt = 'table') => `az monitor log-analytics query -w ${WS} --analytics-query "${kql}" -o ${fmt}`;
const GRAPH = 'https://graph.microsoft.com/v1.0/security/alerts_v2';

G.LABS = [
  // =================================================================== Mission 1
  {
    id: 'siem-1', n: 1, title: 'Premier triage KQL : démasquer un password spray', level: 'Fondation', mins: 15,
    routers: { log01: {} }, consoles: ['siem'], firstWindow: 'c:siem',
    init: { scenario: 'spray', seed: 20261118 },
    brief: `
      <p>Ce matin à 11 h 14, plusieurs collaborateurs d'Aurora signalent des alertes de verrouillage de compte. Dans <b>Microsoft Sentinel</b> (portail Microsoft Defender), l'alerte <code>Password Spray multi-comptes (AD)</code> vient de s'ouvrir.</p>
      <p>Ta mission : utiliser le <b>Repérage avancé</b> (ou <code>az monitor log-analytics query</code> depuis <code>log01</code>) pour confirmer l'IP source de l'attaque dans <code>SecurityEvent</code> (EventID 4625), vérifier dans <code>SigninLogs</code> quel compte externe a fini par céder sans MFA, puis rattacher l'alerte à un incident.</p>
      <p><b>Contexte Aurora :</b> en cas de password spraying, un attaquant teste un même mot de passe courant sur de nombreux comptes pour éviter le verrouillage individuel. L'agrégation <code>dcount(User)</code> par <code>SourceIP</code> révèle immédiatement l'anomalie.</p>
      <ul>
        <li>Exécute une requête KQL sur <code>SecurityEvent</code> filtrant <code>EventID == 4625</code> avec <code>summarize</code> par <code>SourceIP</code>.</li>
        <li>Exécute une requête KQL sur <code>SigninLogs</code> filtrant l'IP attaquante <code>185.220.101.47</code> ou <code>MFA == "none"</code>.</li>
        <li>Rattache l'alerte de la règle <code>R-001</code> (Password Spray) à un incident.</li>
        <li>Exécute le playbook d'enrichissement Threat Intel (<code>PB-01</code>, Logic App <code>pb-enrichissement-ti</code>) sur l'incident.</li>
      </ul>`,
    objectives: [
      { t: 'Exécuter une requête KQL sur SecurityEvent (EventID 4625 + summarize)',
        c: L => ev(L, 'kql', e => e.table === 'SecurityEvent' && /4625/.test(e.query) && /summarize/i.test(e.query)) },
      { t: 'Lister les comptes ciblés par 185.220.101.47 dans SecurityEvent',
        c: L => ev(L, 'kql', e => e.table === 'SecurityEvent' && /185\.220\.101\.47/.test(e.query)) },
      { t: 'Interroger SigninLogs pour repérer la connexion réussie sans MFA (185.220.101.47)',
        c: L => ev(L, 'kql', e => e.table === 'SigninLogs' && (/185\.220\.101\.47/.test(e.query) || /MFA/i.test(e.query))) },
      { t: 'Rattacher l\'alerte Password Spray (règle R-001) à un incident',
        c: L => L.incidents.some(i => i.alerts.some(aid => { const a = L.alerts.find(x => x.id === aid); return a && a.ruleId === 'R-001'; })) },
      { t: 'Exécuter le playbook d\'enrichissement Threat Intel (PB-01) sur l\'incident',
        c: L => L.incidents.some(i => i.playbookRun.includes('PB-01')) },
    ],
    hints: [
      'Dans Microsoft Defender, ouvre <b>Chasse &gt; Repérage avancé</b>. Au terminal <code>log01</code> : <code>az login --identity</code>, puis <code>az monitor log-analytics query -w 7f3c2b1e-5a64-4d0b-9e21-6c8a4f9d3b57 --analytics-query "…" -o table</code> (le GUID est le <code>customerId</code> de <code>law-aurora-soc</code>).',
      'Pour compter les échecs 4625 par IP source : <code>SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc</code>.',
      'Pour vérifier Entra ID : <code>SigninLogs | where SourceIP == "185.220.101.47" | project TimeGenerated, User, Country, MFA, ClientApp, Outcome</code>. Repère <code>prest-ondalis</code> en IMAP4 sans MFA.',
      'Dans <b>Incidents et alertes &gt; Alertes</b>, ouvre l\'alerte Password Spray, clique sur <b>Lier à un incident</b> puis <b>Créer un incident</b> ; dans l\'incident, <b>Exécuter le playbook</b> <code>pb-enrichissement-ti</code>. Au terminal : <code>az sentinel incident create</code>, <code>az sentinel incident relation create … --related-resource-id AL-001</code>, puis <code>az sentinel incident run-playbook</code>.',
    ],
    solutionSteps: [
      'Exécuter : SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc',
      'Lister les comptes ciblés : SecurityEvent | where SourceIP == "185.220.101.47" | project TimeGenerated, User, EventID',
      'Exécuter : SigninLogs | where SourceIP == "185.220.101.47" | project TimeGenerated, User, Country, MFA, Outcome',
      'Dans Alertes, ouvrir « Password Spray multi-comptes (AD) », cliquer sur « Lier à un incident », choisir « Créer un incident », puis dans l\'incident « Exécuter le playbook » pb-enrichissement-ti.',
    ],
    solution: {
      log01: [
        'az login --identity -o none',
        'az configure --defaults group=rg-aurora-soc',
        'az monitor log-analytics workspace show -n law-aurora-soc --query customerId -o tsv',
        q('SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc'),
        q("SecurityEvent | where SourceIP == '185.220.101.47' | project TimeGenerated, User, EventID"),
        q("SigninLogs | where SourceIP == '185.220.101.47' | project TimeGenerated, User, Country, MFA, ClientApp, Outcome"),
        `az rest --method get --url ${GRAPH} --query "value[].{Id:id,Titre:title,Etat:status}" -o table`,
        'az sentinel incident create -w law-aurora-soc -n INC-spray-1114 --title "Password spray et compromission prest-ondalis" --severity High --status Active -o none',
        'az sentinel incident relation create -w law-aurora-soc --incident-id INC-spray-1114 -n rel-spray --related-resource-id AL-001 -o none',
        'az logic workflow list --query "[].name" -o tsv',
        `az sentinel incident run-playbook -w law-aurora-soc --incident-identifier INC-spray-1114 --logic-apps-resource-id ${LA('pb-enrichissement-ti')}`,
        'az sentinel incident show -w law-aurora-soc -n INC-spray-1114 --query "{Titre:title,Etat:status,Alertes:additionalData.alertsCount}" -o table',
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | sort by tentatives desc' });
      api.act(L, 'kql', { query: 'SecurityEvent | where SourceIP == "185.220.101.47" | project TimeGenerated, User, EventID' });
      api.act(L, 'kql', { query: 'SigninLogs | where SourceIP == "185.220.101.47" | project TimeGenerated, User, Country, MFA, Outcome' });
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
      <p>Plus aucun journal Linux (<code>web01</code>, <code>bastion</code>, <code>mon01</code>) n'arrive dans Microsoft Sentinel depuis ce matin. La page <b>Connecteurs de données</b> affiche le connecteur Syslog de <code>log01</code> en erreur.</p>
      <p>Connecte-toi au terminal de <code>log01</code> pour diagnostiquer la panne avec <code>journalctl</code> et <code>systemctl</code>, passer le transfert <code>rsyslog</code> en <b>TCP + TLS sur le port 6514</b> avec le certificat CA <code>/etc/ssl/certs/aurora-siem-ca.crt</code>, valider la configuration puis vérifier la réception dans le SIEM.</p>
      <p><b>Rappel architecture :</b> le point de collecte SIEM refuse tout flux Syslog UDP 514 en clair. Le collecteur <code>log01</code> doit utiliser le driver <code>gtls</code> en TCP 6514 avec vérification du certificat CA interne Aurora.</p>
      <ul>
        <li>Consulte les erreurs de <code>rsyslog</code> via <code>journalctl -u rsyslog</code>.</li>
        <li>Corrige <code>/etc/rsyslog.d/10-tls-forward.conf</code> (driver <code>gtls</code>, <code>port="6514"</code>, <code>protocol="tcp"</code>, <code>aurora-siem-ca.crt</code>).</li>
        <li>Valide avec <code>rsyslogd -N1</code> et redémarre <code>systemctl restart rsyslog</code>.</li>
        <li>Envoie un événement de test avec <code>logger</code> et vérifie son arrivée dans la table <code>Syslog</code> (Repérage avancé ou <code>az monitor log-analytics query</code>).</li>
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
      'Teste l\'envoi avec <code>logger -t aurora-test "Test collecte TLS Aurora"</code>, puis <code>az login --identity</code> et <code>az monitor log-analytics query -w 7f3c2b1e-5a64-4d0b-9e21-6c8a4f9d3b57 --analytics-query "Syslog | take 10" -o table</code>.',
    ],
    solutionSteps: [
      'Sur log01 : journalctl -u rsyslog et cat /etc/rsyslog.d/10-tls-forward.conf',
      'Écrire la configuration TLS 6514 (gtls + CA /etc/ssl/certs/aurora-siem-ca.crt) dans /etc/rsyslog.d/10-tls-forward.conf',
      'Exécuter rsyslogd -N1, systemctl restart rsyslog, openssl s_client -connect siem.aurora-sport.fr:6514 et ss -tlnp',
      'Exécuter logger -t aurora-test "Test collecte TLS Aurora" puis interroger Syslog | take 10 (Repérage avancé ou az monitor log-analytics query).',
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
        'az login --identity -o none',
        q('Syslog | where Host == \'log01\' or Program == \'aurora-test\' | take 10'),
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
        <li>Déploie l'analyseur de normalisation ECS du pare-feu <code>fw01</code> : dans <b>Connecteurs de données</b> (connecteur CEF, section <b>Normalisation</b>) ou en créant la fonction de l'espace de travail avec <code>az monitor log-analytics workspace saved-search create … --func-alias</code>.</li>
        <li>Exécute une requête KQL sur la fonction unifiée <code>AllEvents</code> regroupant les événements par <code>event.dataset</code>.</li>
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
      'Console : <b>Microsoft Sentinel &gt; Configuration &gt; Connecteurs de données</b>, ouvre <b>Common Event Format (CEF) via AMA</b> et clique sur <b>Déployer l\'analyseur ECS</b>. Terminal : <code>az monitor log-analytics workspace saved-search create --workspace-name law-aurora-soc -n ecs-fw01 --category "Analyseurs ECS" --display-name "Normalisation ECS fw01" --func-alias EcsFirewall --saved-query "CommonSecurityLog | project TimeGenerated, [\'source.ip\'] = SourceIP, [\'destination.ip\'] = DestinationIP, [\'event.action\'] = Action"</code>.',
      'Dans <b>Repérage avancé</b> (ou <code>az monitor log-analytics query</code>), exécute : <code>AllEvents | summarize total = count() by event.dataset | sort by total desc</code>.',
    ],
    solutionSteps: [
      'Sur log01 : timedatectl, chronyc tracking, cat /etc/chrony/chrony.conf',
      'Décommenter server ntp1.aurora.local iburst dans /etc/chrony/chrony.conf, puis systemctl restart chronyd, chronyc makestep et chronyc sources',
      'Dans Connecteurs de données, ouvrir « Common Event Format (CEF) via AMA » et cliquer sur « Déployer l\'analyseur ECS ».',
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
        'az login --identity -o none',
        'az sentinel data-connector list -g rg-aurora-soc -w law-aurora-soc --query "[].{Connecteur:displayName,Table:dataTypes,Etat:state}" -o table',
        'az monitor log-analytics workspace saved-search create -g rg-aurora-soc --workspace-name law-aurora-soc -n ecs-fw01 --category "Analyseurs ECS" --display-name "Normalisation ECS fw01" --func-alias EcsFirewall --saved-query "CommonSecurityLog | project TimeGenerated, [\'source.ip\'] = SourceIP, [\'destination.ip\'] = DestinationIP, [\'event.action\'] = Action" -o none',
        q('AllEvents | summarize total = count() by event.dataset | sort by total desc'),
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
      <p>L'audit interne a identifié deux angles morts dans Microsoft Sentinel : aucune règle ne détecte les demandes de tickets TGS Kerberos chiffrées en <b>RC4-HMAC (0x17)</b> (Kerberoasting, EventID 4769), ni les exécutions <b>PowerShell encodées</b> dans Sysmon (EventID 1).</p>
      <p><b>Démarche Detection-as-Code :</b> valide toujours ta requête sur l'historique avant de déployer la règle d'analyse (traduite de Sigma en KQL), puis contrôle dans <b>Alertes</b> que les vrais positifs remontent correctement.</p>
      <ul>
        <li>Valide en <b>Repérage avancé</b> que des événements <code>4769</code> avec <code>TicketEncryption == "0x17"</code> existent dans <code>SecurityEvent</code>.</li>
        <li>Déploie une règle de requête planifiée (<b>Analytique &gt; Créer</b>, ou un modèle de règle, ou <code>az sentinel alert-rule create</code>) pour le Kerberoasting (<code>4769</code> + <code>0x17</code>).</li>
        <li>Déploie une seconde règle pour <code>Sysmon</code> EventID 1 contenant <code>EncodedCommand</code>.</li>
        <li>Vérifie dans <b>Alertes</b> que les deux nouvelles détections ont généré au moins une alerte et passe l'alerte Kerberoasting à l'état <b>En cours</b>.</li>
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
      { t: 'Prendre en charge (En cours) l\'alerte générée par la nouvelle règle Kerberoasting',
        c: L => L.alerts.some(a => { const r = L.rules.find(x => x.id === a.ruleId); return r && /4769/.test(r.kql) && (a.status === 'ack' || a.incidentId); }) },
    ],
    hints: [
      'Commence dans <b>Repérage avancé</b> (ou <code>az monitor log-analytics query</code>) avec : <code>SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17"</code> puis <code>Sysmon | where EventID == 1 and CommandLine contains "EncodedCommand"</code>.',
      'Dans <b>Analytique</b>, onglet <b>Modèles de règle</b>, choisis « Kerberoasting RC4 (4769) » puis <b>Créer une règle</b> ; ou <b>Créer</b> &gt; <b>Règle de requête planifiée</b> et colle la requête à l\'étape <b>Définir la logique de la règle</b>. Termine par <b>Vérifier et créer</b> puis <b>Enregistrer</b>.',
      'Terminal : <code>az sentinel alert-rule create -g rg-aurora-soc -w law-aurora-soc -n kerberoasting-rc4 --scheduled "{display-name:\'Kerberoasting RC4-HMAC (4769)\',query:\'SecurityEvent | where EventID == 4769 and TicketEncryption == \\"0x17\\"\',severity:High,enabled:true}"</code>. Même chose pour PowerShell EncodedCommand dans <code>Sysmon</code>.',
      'Ouvre <b>Alertes</b>, sélectionne l\'alerte Kerberoasting et passe-la à <b>En cours</b> via <b>Gérer l\'alerte</b> (terminal : <code>az rest --method patch --url https://graph.microsoft.com/v1.0/security/alerts_v2/AL-003 --body \'{"status":"inProgress"}\'</code>).',
    ],
    solutionSteps: [
      'Exécuter en KQL : SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17"',
      'Exécuter en KQL : Sysmon | where EventID == 1 and CommandLine contains "EncodedCommand"',
      'Dans Analytique > Modèles de règle, créer les deux règles (Kerberoasting RC4 4769 et PowerShell EncodedCommand Sysmon 1) jusqu\'à « Vérifier et créer » puis « Enregistrer ».',
      'Dans Alertes, ouvrir l\'alerte Kerberoasting, « Gérer l\'alerte » et passer l\'état à « En cours ».',
    ],
    solution: {
      log01: [
        'az login --identity -o none',
        'az sentinel alert-rule list -g rg-aurora-soc -w law-aurora-soc --query "[].{Regle:name,Nom:displayName,Active:enabled}" -o table',
        q('SecurityEvent | where EventID == 4769 and TicketEncryption == \'0x17\' | project TimeGenerated, Host, User, ServiceName'),
        q('Sysmon | where EventID == 1 and CommandLine contains \'EncodedCommand\' | project TimeGenerated, Host, User, ParentImage'),
        'az sentinel alert-rule create -g rg-aurora-soc -w law-aurora-soc -n kerberoasting-rc4 --scheduled "{display-name:\'Kerberoasting RC4-HMAC (4769)\',query:\'SecurityEvent | where EventID == 4769 and TicketEncryption == \\"0x17\\"\',severity:High,enabled:true,query-frequency:PT1H,query-period:PT1H,trigger-operator:GreaterThan,trigger-threshold:0,tactics:[CredentialAccess],techniques:[T1558]}" -o none',
        'az sentinel alert-rule create -g rg-aurora-soc -w law-aurora-soc -n powershell-encodedcommand --scheduled "{display-name:\'PowerShell EncodedCommand via Sysmon\',query:\'Sysmon | where EventID == 1 and CommandLine contains \\"EncodedCommand\\"\',severity:High,enabled:true,query-frequency:PT1H,query-period:PT1H,trigger-operator:GreaterThan,trigger-threshold:0,tactics:[Execution],techniques:[T1059]}" -o none',
        'az sentinel alert-rule show -g rg-aurora-soc -w law-aurora-soc -n kerberoasting-rc4 --query "{Nom:displayName,Gravite:severity,Active:enabled}" -o table',
        `az rest --method get --url ${GRAPH} --query "value[].{Id:id,Titre:title,Etat:status}" -o table`,
        `az rest --method patch --url ${GRAPH}/AL-003 --body '{"status":"inProgress"}'`,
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
        <li>Résous les deux alertes bruyantes avec la classification <b>Faux positif</b> et un commentaire qui documente le motif.</li>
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
      'Dans <b>Analytique</b>, sélectionne <code>R-002</code> puis <b>Modifier</b> ; à l\'étape <b>Définir la logique de la règle</b>, ajoute <code>| where User != "svc-backup"</code> à la fin de la requête, puis <b>Vérifier et créer</b> et <b>Enregistrer</b>. Terminal : <code>az sentinel alert-rule update -g rg-aurora-soc -w law-aurora-soc -n R-002 --scheduled "{query:\'…\'}"</code>.',
      'Fais de même sur <code>R-003</code> avec <code>| where User != "svc-centreon"</code> (ou l\'IP <code>10.10.20.12</code>).',
      'Dans <b>Alertes</b>, ouvre chaque alerte, <b>Gérer l\'alerte</b> : État <b>Résolu</b>, Classification <b>Faux positif</b>, et un commentaire. Terminal : <code>az rest --method patch --url https://graph.microsoft.com/v1.0/security/alerts_v2/AL-001 --body \'{"status":"resolved","classification":"falsePositive","determination":"other"}\'</code> puis un <code>POST</code> sur <code>…/AL-001/comments</code>.',
    ],
    solutionSteps: [
      'Inspecter en KQL : SecurityEvent | where User == "svc-backup" et SecurityEvent | where User == "svc-centreon".',
      'Dans Analytique, « Modifier » R-002 et ajouter | where User != "svc-backup" à la requête ; « Modifier » R-003 et ajouter | where User != "svc-centreon". Enregistrer chaque règle (elles restent activées).',
      'Dans Alertes, pour chacune des deux alertes : « Gérer l\'alerte », État « Résolu », Classification « Faux positif », commentaire documenté, « Enregistrer ».',
    ],
    solution: {
      log01: [
        'az login --identity -o none',
        'az sentinel alert-rule show -g rg-aurora-soc -w law-aurora-soc -n R-002 --query query -o tsv',
        'az sentinel alert-rule show -g rg-aurora-soc -w law-aurora-soc -n R-003 --query query -o tsv',
        q('SecurityEvent | where User == \'svc-backup\' | project TimeGenerated, Host, EventID, ProcessName | take 5'),
        q('SecurityEvent | where User == \'svc-centreon\' | summarize echecs = count() by SourceIP'),
        'az sentinel alert-rule update -g rg-aurora-soc -w law-aurora-soc -n R-002 --scheduled "{query:\'SecurityEvent | where EventID == 4688 and ProcessName contains \\"powershell\\" | where User != \\"svc-backup\\"\'}" -o none',
        'az sentinel alert-rule update -g rg-aurora-soc -w law-aurora-soc -n R-003 --scheduled "{query:\'SecurityEvent | where EventID == 4625 | summarize echecs = count() by User, SourceIP | where echecs >= 3 | where User != \\"svc-centreon\\"\'}" -o none',
        'az sentinel alert-rule list -g rg-aurora-soc -w law-aurora-soc --query "[].{Regle:name,Active:enabled}" -o table',
        `az rest --method patch --url ${GRAPH}/AL-001 --body '{"status":"resolved","classification":"falsePositive","determination":"other"}'`,
        `az rest --method post --url ${GRAPH}/AL-001/comments --body '{"comment":"Script de sauvegarde planifié svc-backup (tâche nocturne)"}' -o none`,
        `az rest --method patch --url ${GRAPH}/AL-002 --body '{"status":"resolved","classification":"falsePositive","determination":"other"}'`,
        `az rest --method post --url ${GRAPH}/AL-002/comments --body '{"comment":"Sonde Centreon mon01 (10.10.20.12)"}' -o none`,
        `az rest --method get --url ${GRAPH} --query "value[].{Id:id,Etat:status,Classification:classification}" -o table`,
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'SecurityEvent | where User == "svc-backup" | take 5' });
      api.act(L, 'rule.update', { id: 'R-002', kql: 'SecurityEvent | where EventID == 4688 and ProcessName contains "powershell" | where User != "svc-backup"' });
      api.act(L, 'rule.update', { id: 'R-003', kql: 'SecurityEvent | where EventID == 4625 | summarize echecs = count() by User, SourceIP | where echecs >= 3 | where User != "svc-centreon"' });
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
        <li>Ouvre un incident corrélé pour la compromission de <code>t.durand</code> et rattache-lui l'alerte de la règle <code>R-004</code>.</li>
        <li>Exécute les playbooks <code>PB-02</code> (<code>pb-revoquer-sessions-entra</code>) et <code>PB-03</code> (<code>pb-bloquer-ip-fw01</code>), puis pose l'étiquette <b>Contenu</b> sur l'incident.</li>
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
      { t: 'Marquer l\'incident t.durand comme Contenu (étiquette) après confinement',
        c: L => L.incidents.some(i => i.status === 'contained' || i.status === 'closed') },
    ],
    hints: [
      'Dans <b>Repérage avancé</b> (ou <code>az monitor log-analytics query</code>), exécute : <code>SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User</code>.',
      'Pour vérifier le mouvement latéral : <code>SecurityEvent | where EventID == 7045 | project TimeGenerated, Host, User, ServiceName, CommandLine</code>.',
      'Dans <b>Alertes</b>, ouvre l\'alerte « Installation de service Windows suspect (7045) » et <b>Lier à un incident</b> &gt; <b>Créer un incident</b>. Terminal : <code>az sentinel incident create</code> puis <code>az sentinel incident relation create … --related-resource-id AL-003</code>.',
      'Dans l\'incident, <b>Exécuter le playbook</b> <code>pb-revoquer-sessions-entra</code> et <code>pb-bloquer-ip-fw01</code>, puis <b>Gérer l\'incident</b> et ajoute l\'étiquette <b>Contenu</b> (terminal : <code>az sentinel incident update … --labels "[{label-name:Contenu}]"</code>).',
    ],
    solutionSteps: [
      'Exécuter en KQL : SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User',
      'Exécuter en KQL : SecurityEvent | where EventID == 7045',
      'Dans Alertes, lier l\'alerte de la règle R-004 à un nouvel incident (« Lier à un incident », « Créer un incident »).',
      'Dans l\'incident, « Exécuter le playbook » pb-revoquer-sessions-entra et pb-bloquer-ip-fw01, puis « Gérer l\'incident » et ajouter l\'étiquette Contenu.',
    ],
    solution: {
      log01: [
        'az login --identity -o none',
        `az rest --method get --url ${GRAPH} --query "value[].{Id:id,Titre:title,Entite:evidence[0].value}" -o table`,
        q('SigninLogs | where RiskLevel == \'high\' | join kind=inner (Proxy | where BytesOut > 10000000) on User | project User, Country, SourceIP, Domain, BytesOut'),
        q('SecurityEvent | where EventID == 7045 | project TimeGenerated, Host, User, ServiceName, CommandLine'),
        'az sentinel incident create -g rg-aurora-soc -w law-aurora-soc -n INC-tdurand --title "Compromission t.durand : exfiltration et service 7045" --severity High --status Active -o none',
        'az sentinel incident relation create -g rg-aurora-soc -w law-aurora-soc --incident-id INC-tdurand -n rel-7045 --related-resource-id AL-003 -o none',
        `az sentinel incident run-playbook -g rg-aurora-soc -w law-aurora-soc --incident-identifier INC-tdurand --logic-apps-resource-id ${LA('pb-revoquer-sessions-entra')}`,
        `az sentinel incident run-playbook -g rg-aurora-soc -w law-aurora-soc --incident-identifier INC-tdurand --logic-apps-resource-id ${LA('pb-bloquer-ip-fw01')}`,
        'az sentinel incident update -g rg-aurora-soc -w law-aurora-soc -n INC-tdurand --labels "[{label-name:Contenu}]" -o none',
        'az sentinel incident show -g rg-aurora-soc -w law-aurora-soc -n INC-tdurand --query "{Titre:title,Etat:status,Etiquette:labels[0].labelName}" -o table',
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
      <p>Karim (DSI) vient de recevoir la facture mensuelle de Microsoft Sentinel : elle dépasse largement le plafond de <b>3 200 € / mois</b> parce que toutes les tables sont conservées <b>180 jours en rétention interactive</b> (la plus chère) — et pourtant Aurora n'est même pas conforme <b>NIS2</b>, car la rétention totale s'arrête à 180 jours au lieu des <b>365 jours</b> exigés !</p>
      <p><b>Architecture cible :</b> conserver 30 à 60 jours en rétention <b>interactive</b> (l'équivalent du stockage Hot) pour les investigations rapides, porter la <b>rétention totale</b> (archive, l'équivalent du Cold) à 365 jours pour NIS2, et filtrer le bruit réseau (healthchecks, multicast, CDN) dès l'ingestion par une <b>transformation</b> dans les règles de collecte (DCR) de <code>fw01</code> et <code>proxy01</code>.</p>
      <ul>
        <li>Ouvre <b>Microsoft Sentinel &gt; Configuration &gt; Tables</b> (ou <code>az monitor log-analytics workspace table list</code>).</li>
        <li>Active le filtrage du bruit (-42 %) sur les deux sources les plus volumineuses, <code>fw01</code> (<code>dcr-fw01</code>) et <code>proxy01</code> (<code>dcr-proxy01</code>) : <b>Connecteurs de données</b>, section <b>Transformation</b>, ou <code>az monitor data-collection rule update … --data-flows</code>.</li>
        <li>Ramène la rétention <b>interactive</b> entre <code>30</code> et <code>60</code> jours tout en portant la <b>rétention totale</b> à <code>365</code> jours minimum sur <b>toutes</b> les tables.</li>
        <li>Atteins simultanément <b>Conformité NIS2 = Conforme</b> et un coût mensuel <b>&le; 3 200 €</b>.</li>
      </ul>`,
    objectives: [
      { t: 'Mesurer la volumétrie par source dans AllEvents / Firewall / Proxy en KQL',
        c: L => ev(L, 'kql', e => (e.table === 'Firewall' || e.table === 'Proxy' || e.table === 'AllEvents') && /summarize/i.test(e.query)) },
      { t: 'Activer le filtrage du bruit sur le Pare-feu (fw01)',
        c: L => !!(L.sources.find(s => s.id === 'src-fw') || {}).noisyFilter },
      { t: 'Activer le filtrage du bruit sur le Proxy (proxy01)',
        c: L => !!(L.sources.find(s => s.id === 'src-proxy') || {}).noisyFilter },
      { t: 'Atteindre 100 % de conformité NIS2 (interactive >= 30 j et totale >= 365 j sur toutes les tables)',
        c: (L, api) => api.retention(L).nis2Ok },
      { t: 'Ramener le coût mensuel estimé sous le budget de 3 200 € / mois',
        c: (L, api) => { const r = api.retention(L); return r.monthlyCost <= r.budgetMax; } },
    ],
    hints: [
      'Commence par mesurer la volumétrie avec <code>AllEvents | summarize events = count() by event.dataset</code> puis ouvre <b>Tables</b> (ou <code>az monitor log-analytics workspace table list -g rg-aurora-soc --workspace-name law-aurora-soc -o table</code>).',
      'Filtre le bruit : dans <b>Connecteurs de données</b>, ouvre le connecteur CEF puis Squid et active <b>Filtrer le bruit</b> dans la section Transformation. Terminal : <code>az monitor data-collection rule update -g rg-aurora-soc -n dcr-fw01 --data-flows "[{…,transform-kql:\'source | where …\'}]"</code>, idem pour <code>dcr-proxy01</code>.',
      'Dans <b>Tables</b>, ouvre chaque table, <b>Gérer la table</b> : rétention interactive <code>30</code> jours, rétention totale <code>365</code> jours. Terminal : <code>az monitor log-analytics workspace table update -g rg-aurora-soc --workspace-name law-aurora-soc -n SecurityEvent --retention-time 30 --total-retention-time 365</code> (7 tables).',
      'Vérifie que le bandeau de <b>Tables</b> affiche <b>NIS2 : Conforme</b> et un coût estimé inférieur ou égal à <b>3 200 €</b>.',
    ],
    solutionSteps: [
      'Mesurer la volumétrie : AllEvents | summarize total = count() by event.dataset | sort by total desc',
      'Dans Connecteurs de données, activer « Filtrer le bruit » (transformation DCR) sur le connecteur CEF (fw01) et sur Squid Proxy (proxy01).',
      'Dans Tables, régler chaque table sur rétention interactive 30 jours et rétention totale 365 jours (« Gérer la table », « Enregistrer »).',
      'Vérifier que NIS2 passe à Conforme et que le coût mensuel estimé passe sous 3 200 €.',
    ],
    solution: {
      log01: [
        'df -h',
        'az login --identity -o none',
        'az configure --defaults group=rg-aurora-soc',
        q('AllEvents | summarize total = count() by event.dataset | sort by total desc'),
        'az monitor log-analytics workspace table list --workspace-name law-aurora-soc --query "[].{Table:name,Interactive:retentionInDays,Totale:totalRetentionInDays}" -o table',
        'az monitor data-collection rule list --query "[].{Regle:name,Type:kind}" -o table',
        'az monitor data-collection rule update -n dcr-fw01 --data-flows "[{streams:[Microsoft-CommonSecurityLog],destinations:[law-aurora-soc],transform-kql:\'source | where DestinationPort != 5353 and Activity !has \\"healthcheck\\"\'}]" -o none',
        'az monitor data-collection rule update -n dcr-proxy01 --data-flows "[{streams:[Custom-SquidProxy_CL],destinations:[law-aurora-soc],transform-kql:\'source | where Url !has \\"/healthz\\" and Category != \\"cdn\\"\'}]" -o none',
        ...['SecurityEvent', 'Event', 'Syslog', 'CommonSecurityLog', 'SquidProxy_CL', 'SigninLogs', 'AWSCloudTrail'].map(t => `az monitor log-analytics workspace table update --workspace-name law-aurora-soc -n ${t} --retention-time 30 --total-retention-time 365 -o none`),
        'az monitor log-analytics workspace table list --workspace-name law-aurora-soc --query "[].{Table:name,Interactive:retentionInDays,Totale:totalRetentionInDays}" -o table',
      ].join('\n'),
    },
    solve(L, api) {
      api.act(L, 'kql', { query: 'AllEvents | summarize total = count() by event.dataset | sort by total desc' });
      api.act(L, 'source.update', { id: 'src-fw', noisyFilter: true });
      api.act(L, 'source.update', { id: 'src-proxy', noisyFilter: true });
      for (const s of L.sources) {
        api.act(L, 'source.update', { id: s.id, hotDays: 30, warmDays: 30, coldDays: 365 });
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
      <p><b>Consigne de crise :</b> travaille avec méthode entre le terminal <code>log01</code> et le portail <b>Microsoft Defender</b> (Microsoft Sentinel). Chaque correction sur le collecteur se répercute immédiatement dans le SIEM, et les playbooks SOAR te permettent de contenir l'attaque sans couper la production.</p>
      <p>Tu dois mener la réponse complète de bout en bout :</p>
      <ul>
        <li>Rétablir la collecte TLS 6514 et la synchronisation NTP sur <code>log01</code>.</li>
        <li>Déployer l'analyseur ECS de <code>fw01</code> et corréler <code>SigninLogs</code> + <code>Proxy</code> en KQL (<code>join</code>).</li>
        <li>Déployer une règle d'analyse Kerberoasting (<code>4769</code> + <code>0x17</code>) pour couvrir cet angle mort.</li>
        <li>Ouvrir un incident majeur, exécuter les playbooks de confinement (<code>PB-02</code> révocation Entra ID, <code>PB-03</code> blocage IP sur <code>fw01</code>, <code>PB-04</code> isolement EDR), puis marquer l'incident <b>Contenu</b> (étiquette) ou le <b>résoudre</b>.</li>
      </ul>`,
    objectives: [
      { t: 'Rétablir rsyslog TLS 6514 et la synchronisation NTP sur log01',
        c: L => L.collector.forwardingOk && L.collector.ntpSynced },
      { t: 'Valider la configuration rsyslog (rsyslogd -N1) et vérifier le flux chiffré TLS (tcpdump)',
        c: L => ev(L, 'cli.rsyslogd_check', e => e.ok) && ev(L, 'cli.tcpdump', e => e.tlsEnabled) },
      { t: 'Déployer l\'analyseur ECS de fw01',
        c: L => !!(L.sources.find(s => s.id === 'src-fw') || {}).ecs },
      { t: 'Corréler SigninLogs et Proxy en KQL avec join',
        c: L => ev(L, 'kql', e => /join/i.test(e.query) && /Proxy/i.test(e.query) && e.total > 0) },
      { t: 'Déployer et activer une règle Kerberoasting (4769 + 0x17)',
        c: L => L.rules.some(r => r.enabled && /4769/.test(r.kql) && /0x17/.test(r.kql) && r.hits > 0) },
      { t: 'Exécuter les 3 playbooks de confinement (PB-02, PB-03, PB-04) sur un incident',
        c: L => L.incidents.some(i => i.playbookRun.includes('PB-02') && i.playbookRun.includes('PB-03') && i.playbookRun.includes('PB-04')) },
      { t: 'Marquer l\'incident Contenu (étiquette) ou le résoudre',
        c: L => L.incidents.some(i => i.status === 'contained' || i.status === 'closed') },
    ],
    hints: [
      'Commence sur le terminal <code>log01</code> : corrige <code>/etc/rsyslog.d/10-tls-forward.conf</code> (TLS 6514 + CA) et <code>/etc/chrony/chrony.conf</code> (<code>server ntp1.aurora.local iburst</code>), valide avec <code>rsyslogd -N1</code>, redémarre <code>rsyslog</code> et <code>chronyd</code>, puis vérifie avec <code>tcpdump -i eth0 port 6514</code>.',
      'Déploie l\'analyseur ECS de <code>fw01</code> (<b>Connecteurs de données</b> ou <code>az monitor log-analytics workspace saved-search create … --func-alias</code>), puis lance le <code>join</code> entre <code>SigninLogs</code> et <code>Proxy</code>.',
      'Déploie la règle Kerberoasting RC4 (4769) via <b>Analytique &gt; Modèles de règle</b> ou <code>az sentinel alert-rule create</code>.',
      'Ouvre l\'incident, exécute <code>pb-revoquer-sessions-entra</code>, <code>pb-bloquer-ip-fw01</code> et <code>pb-isoler-poste-edr</code>, puis ajoute l\'étiquette <b>Contenu</b>.',
    ],
    solutionSteps: [
      'Sur log01 : rétablir /etc/rsyslog.d/10-tls-forward.conf en TLS 6514 + CA, valider rsyslogd -N1, décommenter ntp1.aurora.local dans /etc/chrony/chrony.conf, redémarrer rsyslog et chronyd, vérifier tcpdump.',
      'Dans Connecteurs de données, ouvrir « Common Event Format (CEF) via AMA » et cliquer sur « Déployer l\'analyseur ECS ».',
      'Exécuter SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User',
      'Dans Analytique > Modèles de règle, créer la règle « Kerberoasting RC4 (4769) » jusqu\'à « Enregistrer ».',
      'Dans Incidents, « Créer un incident », puis « Exécuter le playbook » pb-revoquer-sessions-entra, pb-bloquer-ip-fw01 et pb-isoler-poste-edr, et ajouter l\'étiquette Contenu via « Gérer l\'incident ».',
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
        'az login --identity -o none',
        'az configure --defaults group=rg-aurora-soc',
        'az monitor log-analytics workspace saved-search create --workspace-name law-aurora-soc -n ecs-fw01 --category "Analyseurs ECS" --display-name "Normalisation ECS fw01" --func-alias EcsFirewall --saved-query "CommonSecurityLog | project TimeGenerated, [\'source.ip\'] = SourceIP, [\'destination.ip\'] = DestinationIP, [\'event.action\'] = Action" -o none',
        q('SigninLogs | where RiskLevel == \'high\' | join kind=inner (Proxy | where BytesOut > 10000000) on User | project User, Country, Domain, BytesOut'),
        'az sentinel alert-rule create -w law-aurora-soc -n kerberoasting-rc4 --scheduled "{display-name:\'Kerberoasting RC4-HMAC (4769)\',query:\'SecurityEvent | where EventID == 4769 and TicketEncryption == \\"0x17\\"\',severity:High,enabled:true,tactics:[CredentialAccess],techniques:[T1558]}" -o none',
        'az sentinel incident create -w law-aurora-soc -n INC-2214 --title "Incident majeur 22h14 : compromission multi-sources Aurora" --severity High --status Active -o none',
        'az sentinel incident relation create -w law-aurora-soc --incident-id INC-2214 -n rel-spray --related-resource-id AL-001 -o none',
        'az sentinel incident relation create -w law-aurora-soc --incident-id INC-2214 -n rel-7045 --related-resource-id AL-004 -o none',
        `az sentinel incident run-playbook -w law-aurora-soc --incident-identifier INC-2214 --logic-apps-resource-id ${LA('pb-revoquer-sessions-entra')}`,
        `az sentinel incident run-playbook -w law-aurora-soc --incident-identifier INC-2214 --logic-apps-resource-id ${LA('pb-bloquer-ip-fw01')}`,
        `az sentinel incident run-playbook -w law-aurora-soc --incident-identifier INC-2214 --logic-apps-resource-id ${LA('pb-isoler-poste-edr')}`,
        'az sentinel incident update -w law-aurora-soc -n INC-2214 --labels "[{label-name:Contenu}]" -o none',
        'az sentinel incident show -w law-aurora-soc -n INC-2214 --query "{Titre:title,Etat:status,Alertes:additionalData.alertsCount}" -o table',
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
