/* Uptime · Journaux et SIEM — modèle de simulation pur (sans DOM).
   Univers Aurora : événements générés de façon déterministe (graine fixe) sur 7 sources
   (SecurityEvent, Sysmon, Syslog, Firewall, Proxy, SigninLogs, CloudAudit),
   interpréteur KQL complet (where, project, extend, summarize, bin, sort, top, take, distinct, join),
   normalisation ECS, collecteur Linux (rsyslog, journald, chrony), règles Sigma/KQL,
   alertes, incidents, UEBA, playbooks SOAR, rétention/coûts NIS2, snapshot/restore. */
(function (G) {
'use strict';

// ===================================================================== Utilitaires & PRNG déterministe
const MIN = 60e3, H = 3600e3, D = 86400e3;
const BASE_T = Date.UTC(2026, 10, 18, 8, 0, 0); // 18 nov. 2026 08:00:00 UTC
const pad = (n, w = 2) => String(n).padStart(w, '0');
const fmtISO = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
const fmtHM = t => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const fmtHMS = t => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const fmtDT = t => { const d = new Date(t); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const fmtDay = t => { const d = new Date(t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
const fmtSyslogT = t => {
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = new Date(t);
  return `${M[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, ' ')} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
};
const deepClone = o => JSON.parse(JSON.stringify(o));

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const rint = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));

// ===================================================================== Référentiels Aurora & Sécurité
const HOSTS = {
  'SRV-AD01': { fqdn: 'SRV-AD01.aurora.local', ip: '10.10.10.10', os: 'Windows Server 2022', role: 'Contrôleur de domaine', tier: 0 },
  'SRV-FICHIERS01': { fqdn: 'SRV-FICHIERS01.aurora.local', ip: '10.10.10.22', os: 'Windows Server 2022', role: 'Serveur de fichiers', tier: 1 },
  'SRV-NPS01': { fqdn: 'SRV-NPS01.aurora.local', ip: '10.10.10.15', os: 'Windows Server 2022', role: 'RADIUS / NPS', tier: 1 },
  'PAW-QUENTIN': { fqdn: 'PAW-QUENTIN.aurora.local', ip: '10.10.20.5', os: 'Windows 11 Enterprise', role: 'Poste d\'administration', tier: 0 },
  'PC-TDURAND': { fqdn: 'PC-TDURAND.aurora.local', ip: '10.10.30.42', os: 'Windows 11 Pro', role: 'Poste commercial', tier: 2 },
  'PC-LBERNARD': { fqdn: 'PC-LBERNARD.aurora.local', ip: '10.10.30.18', os: 'Windows 11 Pro', role: 'Service Desk', tier: 2 },
  'PC-SMOREL': { fqdn: 'PC-SMOREL.aurora.local', ip: '10.10.30.25', os: 'Windows 11 Pro', role: 'Service Desk', tier: 2 },
  'web01': { fqdn: 'web01.aurora-sport.fr', ip: '10.10.40.11', os: 'Ubuntu 24.04 LTS', role: 'Billetterie / Web', tier: 1 },
  'bastion': { fqdn: 'bastion.aurora.local', ip: '10.10.20.2', os: 'Debian 12', role: 'Bastion SSH', tier: 0 },
  'log01': { fqdn: 'log01.aurora.local', ip: '10.10.20.14', os: 'Ubuntu 24.04 LTS', role: 'Collecteur SIEM / rsyslog', tier: 1 },
  'mon01': { fqdn: 'mon01.aurora.local', ip: '10.10.20.12', os: 'Debian 12', role: 'Supervision Centreon', tier: 1 },
  'fw01': { fqdn: 'fw01.aurora.local', ip: '10.10.0.1', os: 'PAN-OS 11.1', role: 'Pare-feu périmétrique PA-3410', tier: 0 },
  'proxy01': { fqdn: 'proxy01.aurora.local', ip: '10.10.40.5', os: 'Squid 6.6', role: 'Proxy HTTP/HTTPS sortant', tier: 1 },
};

const USERS = {
  'adm-quentin': { display: 'Quentin (Admin)', dept: 'Infrastructure', role: 'Admin Tier 0', upn: 'adm-quentin@aurora-sport.fr', riskBase: 8 },
  'k.benali': { display: 'Karim Benali', dept: 'Direction SI', role: 'DSI', upn: 'k.benali@aurora-sport.fr', riskBase: 10 },
  't.durand': { display: 'Thomas Durand', dept: 'Commercial', role: 'Ingénieur commercial', upn: 't.durand@aurora-sport.fr', riskBase: 14 },
  'l.bernard': { display: 'Léa Bernard', dept: 'Service Desk', role: 'Technicienne N2', upn: 'l.bernard@aurora-sport.fr', riskBase: 9 },
  's.morel': { display: 'Sofiane Morel', dept: 'Service Desk', role: 'Technicien N2', upn: 's.morel@aurora-sport.fr', riskBase: 9 },
  'h.petit': { display: 'Hugo Petit', dept: 'Service Desk', role: 'Technicien N1', upn: 'h.petit@aurora-sport.fr', riskBase: 11 },
  'm.laurent': { display: 'Marie Laurent', dept: 'DAF', role: 'Contrôleuse de gestion', upn: 'm.laurent@aurora-sport.fr', riskBase: 12 },
  'svc-backup': { display: 'Service Sauvegarde', dept: 'Infrastructure', role: 'Compte de service', upn: 'svc-backup@aurora.local', riskBase: 6 },
  'svc-centreon': { display: 'Service Supervision', dept: 'Infrastructure', role: 'Compte de service', upn: 'svc-centreon@aurora.local', riskBase: 5 },
  'svc-sql': { display: 'Service SQL', dept: 'Infrastructure', role: 'Compte de service (SPN)', upn: 'svc-sql@aurora.local', riskBase: 7 },
  'prest-ondalis': { display: 'Ondalis (Prestataire)', dept: 'Externe', role: 'Support applicatif', upn: 'prest-ondalis@aurora-sport.fr', riskBase: 18 },
};

const MITRE = {
  'TA0001': { name: 'Initial Access', fr: 'Accès initial' },
  'TA0002': { name: 'Execution', fr: 'Exécution' },
  'TA0003': { name: 'Persistence', fr: 'Persistance' },
  'TA0004': { name: 'Privilege Escalation', fr: 'Élévation de privilèges' },
  'TA0005': { name: 'Defense Evasion', fr: 'Évasion de défense' },
  'TA0006': { name: 'Credential Access', fr: 'Accès aux identifiants' },
  'TA0007': { name: 'Discovery', fr: 'Découverte' },
  'TA0008': { name: 'Lateral Movement', fr: 'Mouvement latéral' },
  'TA0010': { name: 'Exfiltration', fr: 'Exfiltration' },
  'TA0011': { name: 'Command and Control', fr: 'Commande et contrôle' },
};

const TECHNIQUES = {
  'T1110.003': { tactic: 'TA0006', name: 'Password Spraying' },
  'T1558.003': { tactic: 'TA0006', name: 'Kerberoasting' },
  'T1059.001': { tactic: 'TA0002', name: 'PowerShell' },
  'T1078.004': { tactic: 'TA0001', name: 'Cloud Accounts' },
  'T1021.002': { tactic: 'TA0008', name: 'SMB/Windows Admin Shares' },
  'T1070.001': { tactic: 'TA0005', name: 'Clear Windows Event Logs' },
  'T1543.003': { tactic: 'TA0003', name: 'Windows Service' },
  'T1048.002': { tactic: 'TA0010', name: 'Exfiltration Over Asymmetric Encrypted Non-C2 Protocol' },
  'T1003.001': { tactic: 'TA0006', name: 'LSASS Memory' },
  'T1562.002': { tactic: 'TA0005', name: 'Disable Windows Event Logging' },
};

// ===================================================================== Générateur procédural d'événements Aurora (graine fixe)
function generateEvents(scenario, seed) {
  const rng = mulberry32(seed || 20261118);
  const evs = [];
  let seq = 1;
  const add = (table, ts, fields) => {
    evs.push(Object.assign({ id: `ev-${pad(seq++, 5)}`, _table: table, timestamp: fmtISO(ts), _ts: ts }, fields));
  };

  const normalUsers = ['l.bernard', 's.morel', 'h.petit', 'm.laurent', 'k.benali', 't.durand'];
  const winHosts = ['SRV-AD01', 'SRV-FICHIERS01', 'PC-LBERNARD', 'PC-SMOREL', 'PC-TDURAND'];
  const linuxHosts = ['web01', 'bastion', 'mon01', 'log01'];
  const goodDomains = ['office.com', 'login.microsoftonline.com', 'aurora-sport.fr', 'cdn.aurora-sport.fr', 'packages.ubuntu.com', 'api.github.com'];

  // 1. Bruit de fond légitime sur 12 heures (déterministe, ~160 événements variés)
  for (let i = 0; i < 42; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 50 * MIN);
    const u = pick(rng, normalUsers);
    const h = pick(rng, winHosts);
    add('SecurityEvent', ts, {
      EventID: 4624, Host: h, User: u, LogonType: pick(rng, [2, 3, 10]),
      SourceIP: HOSTS[h].ip, AuthPackage: 'Kerberos', Status: '0x0', Outcome: 'success',
      Message: `Ouverture de session réussie pour ${u} sur ${h}`,
    });
  }
  for (let i = 0; i < 18; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 45 * MIN);
    const proc = pick(rng, ['svchost.exe', 'chrome.exe', 'outlook.exe', 'teams.exe', 'msiexec.exe', 'gpupdate.exe']);
    const h = pick(rng, winHosts);
    add('Sysmon', ts, {
      EventID: 1, Host: h, User: pick(rng, normalUsers), Image: `C:\\Windows\\System32\\${proc}`,
      ParentImage: 'C:\\Windows\\explorer.exe', CommandLine: `${proc} --normal`,
      DestinationIP: '', DestinationPort: 0, Outcome: 'success',
    });
  }
  for (let i = 0; i < 24; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 45 * MIN);
    const h = pick(rng, linuxHosts);
    const prog = pick(rng, ['sshd', 'systemd', 'cron', 'nginx']);
    add('Syslog', ts, {
      Host: h, Facility: prog === 'sshd' ? 'authpriv' : 'daemon', Severity: 'info',
      Program: prog, User: prog === 'sshd' ? 'adm-quentin' : 'root',
      SourceIP: '10.10.20.5', Outcome: 'success',
      Message: prog === 'sshd' ? 'Accepted publickey for adm-quentin from 10.10.20.5 port 52412 ssh2'
        : prog === 'cron' ? '(root) CMD (/usr/local/bin/aurora-health.sh)'
        : prog === 'nginx' ? 'GET /billetterie/matches 200 1842B'
        : 'Started Aurora metrics heartbeat',
    });
  }
  for (let i = 0; i < 26; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 45 * MIN);
    const h = pick(rng, ['PC-LBERNARD', 'PC-SMOREL', 'PC-TDURAND', 'web01']);
    add('Firewall', ts, {
      Host: 'fw01', Action: 'allow', App: pick(rng, ['ssl', 'web-browsing', 'dns', 'ms-office365']),
      SourceIP: HOSTS[h].ip, DestinationIP: pick(rng, ['52.96.165.130', '13.107.42.14', '185.125.190.36', '104.18.32.7']),
      DestinationPort: pick(rng, [443, 443, 443, 53]), ZoneSrc: 'trust', ZoneDst: 'untrust',
      BytesOut: rint(rng, 1200, 48000), BytesIn: rint(rng, 4000, 220000), Outcome: 'success',
    });
  }
  for (let i = 0; i < 22; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 45 * MIN);
    const u = pick(rng, normalUsers);
    const dom = pick(rng, goodDomains);
    add('Proxy', ts, {
      Host: 'proxy01', User: u, SourceIP: '10.10.30.' + rint(rng, 15, 60),
      Method: 'GET', Domain: dom, Url: `https://${dom}/api/v1/status`,
      Status: 200, Category: 'business', BytesOut: rint(rng, 400, 12000),
      UserAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/130.0', Outcome: 'success',
    });
  }
  for (let i = 0; i < 20; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 45 * MIN);
    const u = pick(rng, normalUsers);
    add('SigninLogs', ts, {
      Host: 'EntraID', User: u, App: pick(rng, ['Microsoft 365', 'Exchange Online', 'SharePoint Online', 'Teams']),
      SourceIP: '193.51.24.18', Country: 'FR', ResultCode: '0', MFA: 'passed',
      ClientApp: 'Browser', RiskLevel: 'none', Outcome: 'success',
    });
  }
  for (let i = 0; i < 14; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 45 * MIN);
    add('CloudAudit', ts, {
      Host: 'aws-eu-west-3', User: pick(rng, ['adm-quentin', 'svc-backup']),
      Service: pick(rng, ['s3', 'ec2', 'iam', 'kms']),
      EventName: pick(rng, ['DescribeInstances', 'ListBuckets', 'GetObject', 'PutObject']),
      SourceIP: '193.51.24.18', Region: 'eu-west-3', ErrorCode: '', Resource: 'arn:aws:s3:::aurora-backups-paris', Outcome: 'success',
    });
  }
  // Enrichissement réaliste : événements Sysmon DNS (ID 22) et Linux sudo/auditd légitimes
  for (let i = 0; i < 10; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 40 * MIN);
    const h = pick(rng, ['PC-LBERNARD', 'PC-SMOREL', 'PAW-QUENTIN']);
    const dom = pick(rng, goodDomains);
    add('Sysmon', ts, {
      EventID: 22, Host: h, User: pick(rng, normalUsers),
      Image: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      ParentImage: 'C:\\Windows\\explorer.exe', CommandLine: `DNSQuery ${dom}`,
      DestinationIP: '', DestinationPort: 53, Domain: dom, Outcome: 'success',
    });
  }
  for (let i = 0; i < 8; i++) {
    const ts = BASE_T + rint(rng, 0, 11 * H + 40 * MIN);
    const h = pick(rng, ['web01', 'bastion', 'log01']);
    add('Syslog', ts, {
      Host: h, Facility: 'authpriv', Severity: 'notice',
      Program: 'sudo', User: 'adm-quentin', SourceIP: '10.10.20.5', Outcome: 'success',
      Message: 'adm-quentin : TTY=pts/0 ; PWD=/home/quentin ; USER=root ; COMMAND=/usr/bin/systemctl status nginx',
    });
  }

  // Bruit récurrent du scanner interne mon01 & svc-backup (utile pour faux positifs)
  for (let i = 0; i < 8; i++) {
    const ts = BASE_T + (2 + i) * H + 12 * MIN;
    add('SecurityEvent', ts, {
      EventID: 4625, Host: 'SRV-AD01', User: 'svc-centreon', LogonType: 3,
      SourceIP: '10.10.20.12', AuthPackage: 'NTLM', Status: '0xc000006d', Outcome: 'failure',
      Message: 'Échec sonde Centreon (mot de passe expiré sur check_ad)',
    });
    add('SecurityEvent', ts + 30e3, {
      EventID: 4688, Host: 'SRV-FICHIERS01', User: 'svc-backup', LogonType: 5,
      SourceIP: '10.10.10.22', AuthPackage: 'Kerberos', Status: '0x0', Outcome: 'success',
      ProcessName: 'powershell.exe', CommandLine: 'powershell.exe -NoProfile -File C:\\Scripts\\aurora-backup-check.ps1',
      Message: 'Script planifié de sauvegarde Aurora',
    });
  }

  // 2. Scénarios d'attaque / incidents injectés selon la mission
  const injectSpray = () => {
    const sprayIP = '185.220.101.47';
    const targets = ['t.durand', 'm.laurent', 'l.bernard', 's.morel', 'h.petit', 'k.benali', 'prest-ondalis'];
    for (let i = 0; i < targets.length; i++) {
      const ts = BASE_T + 3 * H + 14 * MIN + i * 28e3;
      add('SecurityEvent', ts, {
        EventID: 4625, Host: 'SRV-AD01', User: targets[i], LogonType: 3,
        SourceIP: sprayIP, AuthPackage: 'NTLM', Status: '0xc000006a', Outcome: 'failure',
        Message: `Échec d'ouverture de session (mot de passe incorrect) depuis ${sprayIP}`,
      });
      add('SigninLogs', ts + 5e3, {
        Host: 'EntraID', User: targets[i], App: 'Microsoft 365',
        SourceIP: sprayIP, Country: 'NL', ResultCode: '50126', MFA: 'none',
        ClientApp: 'IMAP4', RiskLevel: 'medium', Outcome: 'failure',
      });
    }
    // Un succès après le spray sur prest-ondalis
    add('SigninLogs', BASE_T + 3 * H + 19 * MIN, {
      Host: 'EntraID', User: 'prest-ondalis', App: 'Exchange Online',
      SourceIP: sprayIP, Country: 'NL', ResultCode: '0', MFA: 'none',
      ClientApp: 'IMAP4', RiskLevel: 'high', Outcome: 'success',
    });
  };

  const injectKerberoastAndPS = () => {
    const base = BASE_T + 6 * H + 20 * MIN;
    // Kerberoasting (4769 RC4 0x17) sur svc-sql depuis PC-TDURAND
    for (let i = 0; i < 4; i++) {
      add('SecurityEvent', base + i * 18e3, {
        EventID: 4769, Host: 'SRV-AD01', User: 't.durand', LogonType: 3,
        SourceIP: '10.10.30.42', AuthPackage: 'Kerberos', TicketEncryption: '0x17',
        ServiceName: i < 2 ? 'MSSQLSvc/srv-sql01.aurora.local:1433' : 'HTTP/erp.aurora.local',
        Status: '0x0', Outcome: 'success',
        Message: 'Demande TGS Kerberos avec chiffrement RC4-HMAC (0x17)',
      });
    }
    // PowerShell encodé dans Sysmon EventID 1
    add('Sysmon', base + 2 * MIN, {
      EventID: 1, Host: 'PC-TDURAND', User: 't.durand',
      Image: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      ParentImage: 'C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE',
      CommandLine: 'powershell.exe -NoP -W Hidden -EncodedCommand SQBFAFgAIAAoAE4AZQB3AC0ATwBiAGoAZQBjAHQA',
      DestinationIP: '', DestinationPort: 0, Outcome: 'success',
    });
    add('Sysmon', base + 2 * MIN + 12e3, {
      EventID: 3, Host: 'PC-TDURAND', User: 't.durand',
      Image: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      ParentImage: 'C:\\Windows\\explorer.exe', CommandLine: '',
      DestinationIP: '91.214.124.88', DestinationPort: 443, Outcome: 'success',
    });
  };

  const injectMultiSourceChain = () => {
    const base = BASE_T + 8 * H + 10 * MIN;
    // 1. Voyage impossible Entra ID pour t.durand (Paris -> Bucarest en 12 min)
    add('SigninLogs', base - 12 * MIN, {
      Host: 'EntraID', User: 't.durand', App: 'Microsoft 365',
      SourceIP: '193.51.24.18', Country: 'FR', ResultCode: '0', MFA: 'passed',
      ClientApp: 'Browser', RiskLevel: 'none', Outcome: 'success',
    });
    add('SigninLogs', base, {
      Host: 'EntraID', User: 't.durand', App: 'SharePoint Online',
      SourceIP: '45.142.212.61', Country: 'RO', ResultCode: '0', MFA: 'passed',
      ClientApp: 'Browser', RiskLevel: 'high', Outcome: 'success',
    });
    // 2. Exfiltration vers domaine suspect sur Proxy + Firewall
    add('Proxy', base + 6 * MIN, {
      Host: 'proxy01', User: 't.durand', SourceIP: '10.10.30.42',
      Method: 'POST', Domain: 'drop-sync-eu.xyz', Url: 'https://drop-sync-eu.xyz/upload/aurora-clients.7z',
      Status: 200, Category: 'newly-registered', BytesOut: 48200000,
      UserAgent: 'curl/8.4.0', Outcome: 'success',
    });
    add('Firewall', base + 6 * MIN + 2e3, {
      Host: 'fw01', Action: 'allow', App: 'ssl',
      SourceIP: '10.10.30.42', DestinationIP: '91.214.124.88', DestinationPort: 443,
      ZoneSrc: 'trust', ZoneDst: 'untrust', BytesOut: 48240000, BytesIn: 14200, Outcome: 'success',
    });
    // 3. Mouvement latéral vers SRV-FICHIERS01
    add('SecurityEvent', base + 14 * MIN, {
      EventID: 4624, Host: 'SRV-FICHIERS01', User: 't.durand', LogonType: 3,
      SourceIP: '10.10.30.42', AuthPackage: 'NTLM', Status: '0x0', Outcome: 'success',
      Message: 'Connexion réseau SMB depuis PC-TDURAND',
    });
    add('SecurityEvent', base + 15 * MIN, {
      EventID: 7045, Host: 'SRV-FICHIERS01', User: 't.durand', LogonType: 3,
      SourceIP: '10.10.30.42', AuthPackage: 'NTLM', Status: '0x0', Outcome: 'success',
      ServiceName: 'AuroraSyncSvc', CommandLine: 'cmd.exe /c powershell -enc JABjAD0ATgBlAHcA',
      Message: 'Installation d\'un service suspect AuroraSyncSvc',
    });
    // 4. Tentative d'accès CloudTrail suspecte
    add('CloudAudit', base + 18 * MIN, {
      Host: 'aws-eu-west-3', User: 't.durand', Service: 's3',
      EventName: 'GetBucketPolicy', SourceIP: '45.142.212.61', Region: 'eu-west-3',
      ErrorCode: 'AccessDenied', Resource: 'arn:aws:s3:::aurora-backups-paris', Outcome: 'failure',
    });
  };

  if (scenario === 'spray' || scenario === 'all' || scenario === 'boss') injectSpray();
  if (scenario === 'detect' || scenario === 'fp' || scenario === 'all' || scenario === 'boss') injectKerberoastAndPS();
  if (scenario === 'correlate' || scenario === 'all' || scenario === 'boss') injectMultiSourceChain();

  evs.sort((a, b) => a._ts - b._ts);
  return evs;
}

// ===================================================================== Normalisation ECS (fonction AllEvents)
function normalizeECS(ev) {
  const catMap = {
    SecurityEvent: ev.EventID === 4624 || ev.EventID === 4625 || ev.EventID === 4769 ? 'authentication' : 'process',
    Sysmon: ev.EventID === 3 ? 'network' : 'process',
    Syslog: ev.Program === 'sshd' ? 'authentication' : 'host',
    Firewall: 'network',
    Proxy: 'web',
    SigninLogs: 'authentication',
    CloudAudit: 'iam',
  };
  const action = ev._table === 'SecurityEvent' ? `windows.event.${ev.EventID}`
    : ev._table === 'Sysmon' ? `sysmon.event.${ev.EventID}`
    : ev._table === 'Syslog' ? `syslog.${ev.Program || 'daemon'}`
    : ev._table === 'Firewall' ? `firewall.${ev.Action || 'allow'}`
    : ev._table === 'Proxy' ? `http.${(ev.Method || 'GET').toLowerCase()}`
    : ev._table === 'SigninLogs' ? `entra.signin.${ev.ResultCode === '0' ? 'ok' : 'fail'}`
    : `aws.${ev.EventName || 'api'}`;
  return {
    '@timestamp': ev.timestamp,
    'event.id': ev.id,
    'event.dataset': ev._table,
    'event.category': catMap[ev._table] || 'host',
    'event.action': action,
    'event.outcome': ev.Outcome || 'unknown',
    'host.name': ev.Host || '',
    'user.name': ev.User || '',
    'source.ip': ev.SourceIP || '',
    'destination.ip': ev.DestinationIP || '',
    'destination.port': ev.DestinationPort || 0,
    'process.command_line': ev.CommandLine || '',
    'url.domain': ev.Domain || '',
    'network.bytes': (ev.BytesOut || 0) + (ev.BytesIn || 0),
    'message': ev.Message || ev.Url || ev.CommandLine || ev.EventName || action,
  };
}

// ===================================================================== Interpréteur KQL complet
function splitTopLevel(str, sep) {
  const out = [];
  let cur = '', q = null, depth = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (q) { cur += c; if (c === q && str[i - 1] !== '\\') q = null; continue; }
    if (c === '"' || c === '\'') { q = c; cur += c; continue; }
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (!depth && str.slice(i, i + sep.length) === sep) {
      out.push(cur.trim()); cur = ''; i += sep.length - 1; continue;
    }
    cur += c;
  }
  if (cur.trim() || out.length) out.push(cur.trim());
  return out;
}

function parseDurationMs(tok) {
  const m = /^(\d+)\s*(s|m|h|d)$/i.exec(tok.trim());
  if (!m) return null;
  const n = Number(m[1]), u = m[2].toLowerCase();
  return n * (u === 's' ? 1000 : u === 'm' ? MIN : u === 'h' ? H : D);
}

const unq = n => { const m = /^\[\s*(['"])(.+)\1\s*\]$/.exec(String(n).trim()); return m ? m[2] : String(n).trim(); };
function evalAtom(row, raw, nowTs) {
  const s = unq(raw);
  if (!s) return undefined;
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith('\'') && s.endsWith('\''))) return s.slice(1, -1);
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  if (/^true$/i.test(s)) return true;
  if (/^false$/i.test(s)) return false;
  const agoM = /^ago\(\s*([^)]+)\s*\)$/i.exec(s);
  if (agoM) { const ms = parseDurationMs(agoM[1]); return ms != null ? (nowTs - ms) : nowTs; }
  const binM = /^bin\(\s*([^,]+)\s*,\s*([^)]+)\s*\)$/i.exec(s);
  if (binM) {
    const v = evalAtom(row, binM[1], nowTs);
    const step = parseDurationMs(binM[2]);
    if (step) {
      const ts = typeof v === 'number' ? v : Date.parse(v);
      if (!Number.isNaN(ts)) return fmtISO(Math.floor(ts / step) * step);
    }
    const nstep = Number(binM[2]);
    if (!Number.isNaN(nstep) && nstep > 0) return Math.floor(Number(v) / nstep) * nstep;
    return v;
  }
  const lowM = /^tolower\(\s*([^)]+)\s*\)$/i.exec(s);
  if (lowM) return String(evalAtom(row, lowM[1], nowTs) ?? '').toLowerCase();
  const upM = /^toupper\(\s*([^)]+)\s*\)$/i.exec(s);
  if (upM) return String(evalAtom(row, upM[1], nowTs) ?? '').toUpperCase();
  // Lookup insensible à la casse dans row (« timestamp » reste accepté comme alias de TimeGenerated)
  if (Object.prototype.hasOwnProperty.call(row, s)) return row[s];
  if (/^timestamp$/i.test(s) && Object.prototype.hasOwnProperty.call(row, 'TimeGenerated')) return row.TimeGenerated;
  const low = s.toLowerCase();
  for (const k of Object.keys(row)) if (k.toLowerCase() === low) return row[k];
  return undefined;
}

function evalCondition(row, expr, nowTs) {
  const s = expr.trim();
  if (!s) return true;
  // Parenthèses englobantes
  if (s.startsWith('(') && s.endsWith(')')) {
    let d = 0, wraps = true, q = null;
    for (let i = 0; i < s.length - 1; i++) {
      const c = s[i];
      if (q) { if (c === q) q = null; continue; }
      if (c === '"' || c === '\'') { q = c; continue; }
      if (c === '(') d++; else if (c === ')') { d--; if (d === 0) { wraps = false; break; } }
    }
    if (wraps) return evalCondition(row, s.slice(1, -1), nowTs);
  }
  // OR au niveau 0
  const orParts = splitByKeyword(s, 'or');
  if (orParts.length > 1) return orParts.some(p => evalCondition(row, p, nowTs));
  // AND au niveau 0
  const andParts = splitByKeyword(s, 'and');
  if (andParts.length > 1) return andParts.every(p => evalCondition(row, p, nowTs));
  // NOT préfixe
  if (/^not\s+/i.test(s)) return !evalCondition(row, s.replace(/^not\s+/i, ''), nowTs);

  // Opérateur `in (...)` ou `!in (...)`
  const inM = /^(.+?)\s+(!?in~?)\s*\((.+)\)$/i.exec(s);
  if (inM) {
    const lv = evalAtom(row, inM[1], nowTs);
    const items = splitTopLevel(inM[3], ',').map(x => evalAtom(row, x, nowTs));
    const neg = inM[2].startsWith('!');
    const ci = inM[2].endsWith('~');
    const hit = items.some(it => ci ? String(lv ?? '').toLowerCase() === String(it ?? '').toLowerCase() : String(lv ?? '') === String(it ?? ''));
    return neg ? !hit : hit;
  }

  // Opérateurs binaires
  const ops = ['!contains', 'contains', 'startswith', 'endswith', '!has', 'has', '==', '!=', '=~', '>=', '<=', '>', '<'];
  for (const op of ops) {
    const idx = findOp(s, op);
    if (idx > 0) {
      const lhs = evalAtom(row, s.slice(0, idx), nowTs);
      const rhs = evalAtom(row, s.slice(idx + op.length), nowTs);
      const ls = String(lhs ?? ''), rs = String(rhs ?? '');
      const lsl = ls.toLowerCase(), rsl = rs.toLowerCase();
      if (op === '==') return ls === rs || (Number(lhs) === Number(rhs) && !Number.isNaN(Number(lhs)) && !Number.isNaN(Number(rhs)) && ls !== '' && rs !== '');
      if (op === '!=') return !(ls === rs);
      if (op === '=~') return lsl === rsl;
      if (op === 'contains') return lsl.includes(rsl);
      if (op === '!contains') return !lsl.includes(rsl);
      if (op === 'startswith') return lsl.startsWith(rsl);
      if (op === 'endswith') return lsl.endsWith(rsl);
      if (op === 'has') return lsl.includes(rsl);
      if (op === '!has') return !lsl.includes(rsl);
      const ln = typeof lhs === 'number' ? lhs : (Date.parse(ls) || Number(ls));
      const rn = typeof rhs === 'number' ? rhs : (Date.parse(rs) || Number(rs));
      if (op === '>') return ln > rn;
      if (op === '<') return ln < rn;
      if (op === '>=') return ln >= rn;
      if (op === '<=') return ln <= rn;
    }
  }
  return !!evalAtom(row, s, nowTs);
}

function splitByKeyword(str, kw) {
  const out = [];
  let cur = '', q = null, depth = 0;
  const re = new RegExp(`^\\s+${kw}\\s+`, 'i');
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === '\'') { q = c; cur += c; continue; }
    if (c === '(') depth++; else if (c === ')') depth--;
    if (!depth) {
      const m = re.exec(str.slice(i));
      if (m) { out.push(cur.trim()); cur = ''; i += m[0].length - 1; continue; }
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function findOp(str, op) {
  let q = null, depth = 0;
  const isWord = /^[!a-z]/i.test(op);
  for (let i = 0; i <= str.length - op.length; i++) {
    const c = str[i];
    if (q) { if (c === q) q = null; continue; }
    if (c === '"' || c === '\'') { q = c; continue; }
    if (c === '(') depth++; else if (c === ')') depth--;
    if (depth) continue;
    const slice = str.slice(i, i + op.length);
    if (slice.toLowerCase() === op) {
      if (isWord) {
        const before = i > 0 ? str[i - 1] : ' ';
        const after = str[i + op.length] || ' ';
        if (/\s/.test(before) && /\s/.test(after)) return i;
      } else {
        // Évite de matcher '>' dans '>=' ou '=' dans '=='
        if ((op === '>' || op === '<') && str[i + 1] === '=') continue;
        return i;
      }
    }
  }
  return -1;
}

function runKQL(L, rawQuery) {
  const t0 = Date.now();
  const clean = String(rawQuery || '').split('\n').map(l => l.replace(/\/\/.*$/, '').trim()).filter(Boolean).join('\n');
  if (!clean) throw new Error('Requête KQL vide. Indiquez une table (ex. SecurityEvent | take 20).');
  const stages = splitTopLevel(clean, '|').filter(Boolean);
  const tableName = stages[0].trim();
  const nowTs = L.now || (BASE_T + 12 * H);

  const validTables = ['SecurityEvent', 'Sysmon', 'Syslog', 'Firewall', 'Proxy', 'SigninLogs', 'CloudAudit', 'AllEvents'];
  // Tables Log Analytics réelles derrière les fonctions d'analyse (parseurs) de l'espace de travail
  const REAL = { commonsecuritylog: 'Firewall', squidproxy_cl: 'Proxy', event: 'Sysmon', awscloudtrail: 'CloudAudit' };
  const matchedTable = validTables.find(t => t.toLowerCase() === tableName.toLowerCase()) || REAL[tableName.toLowerCase()];
  if (!matchedTable) {
    throw new Error(`'${tableName}' : nom de table ou de fonction introuvable (SEM0100). Tables et fonctions de l'espace de travail : SecurityEvent, Syslog, SigninLogs, CommonSecurityLog, SquidProxy_CL, Event, AWSCloudTrail ; fonctions Sysmon, Firewall, Proxy, CloudAudit, AllEvents.`);
  }

  // Filtrage des événements visibles selon l'état du collecteur Linux (ex: si rsyslog est en panne ou non TLS en lab 2)
  let rows = L.events.filter(e => {
    if (e._table === 'Syslog' && L.collector && !L.collector.forwardingOk) return false;
    return matchedTable === 'AllEvents' || e._table === matchedTable;
  }).map(e => {
    if (matchedTable === 'AllEvents') return normalizeECS(e);
    const r = { TimeGenerated: e.timestamp };
    for (const k of Object.keys(e)) if (k !== 'timestamp' && k !== 'id') r[k] = e[k];
    r._id = e.id;
    return r;
  });

  for (let si = 1; si < stages.length; si++) {
    const st = stages[si].trim();
    const headM = /^([a-zA-Z_-]+)\s*([\s\S]*)$/.exec(st);
    if (!headM) throw new Error(`Opérateur KQL invalide : « ${st} »`);
    const op = headM[1].toLowerCase();
    const rest = headM[2].trim();

    if (op === 'where') {
      rows = rows.filter(r => evalCondition(r, rest, nowTs));
    } else if (op === 'take' || op === 'limit') {
      const n = parseInt(rest, 10);
      if (Number.isNaN(n) || n < 0) throw new Error(`take/limit attend un entier positif (reçu : ${rest}).`);
      rows = rows.slice(0, n);
    } else if (op === 'sort' || op === 'order') {
      const m = /^by\s+([^\s,]+)(?:\s+(asc|desc))?/i.exec(rest);
      if (!m) throw new Error(`Syntaxe attendue : sort by <colonne> [asc|desc]`);
      const col = m[1], dir = (m[2] || 'desc').toLowerCase() === 'asc' ? 1 : -1;
      rows = rows.slice().sort((a, b) => {
        const va = evalAtom(a, col, nowTs), vb = evalAtom(b, col, nowTs);
        if (va === vb) return 0;
        if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
        return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
      });
    } else if (op === 'top') {
      const m = /^(\d+)\s+by\s+([^\s,]+)(?:\s+(asc|desc))?/i.exec(rest);
      if (!m) throw new Error(`Syntaxe attendue : top <N> by <colonne> [asc|desc]`);
      const n = parseInt(m[1], 10), col = m[2], dir = (m[3] || 'desc').toLowerCase() === 'asc' ? 1 : -1;
      rows = rows.slice().sort((a, b) => {
        const va = evalAtom(a, col, nowTs), vb = evalAtom(b, col, nowTs);
        return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va ?? '').localeCompare(String(vb ?? ''))) * dir;
      }).slice(0, n);
    } else if (op === 'project') {
      const specs = splitTopLevel(rest, ',').filter(Boolean);
      rows = rows.map(r => {
        const out = {};
        for (const sp of specs) {
          const eq = sp.indexOf('=');
          if (eq > 0 && !sp.includes('==')) {
            const alias = unq(sp.slice(0, eq)), expr = sp.slice(eq + 1).trim();
            out[alias] = evalAtom(r, expr, nowTs);
          } else {
            out[unq(sp)] = evalAtom(r, sp.trim(), nowTs);
          }
        }
        return out;
      });
    } else if (op === 'extend') {
      const specs = splitTopLevel(rest, ',').filter(Boolean);
      rows = rows.map(r => {
        const out = Object.assign({}, r);
        for (const sp of specs) {
          const eq = sp.indexOf('=');
          if (eq <= 0) throw new Error(`extend attend « alias = expression » (reçu : ${sp})`);
          out[unq(sp.slice(0, eq))] = evalAtom(r, sp.slice(eq + 1).trim(), nowTs);
        }
        return out;
      });
    } else if (op === 'distinct') {
      const cols = splitTopLevel(rest, ',').map(x => x.trim()).filter(Boolean);
      const seen = new Set();
      const out = [];
      for (const r of rows) {
        const obj = {};
        for (const c of cols) obj[c] = evalAtom(r, c, nowTs);
        const key = JSON.stringify(obj);
        if (!seen.has(key)) { seen.add(key); out.push(obj); }
      }
      rows = out;
    } else if (op === 'summarize') {
      const bySplit = splitByKeyword(rest, 'by');
      const aggSpecs = splitTopLevel(bySplit[0] || '', ',').filter(Boolean);
      const bySpecs = bySplit[1] ? splitTopLevel(bySplit[1], ',').filter(Boolean) : [];
      const groups = new Map();
      for (const r of rows) {
        const gObj = {};
        for (const bs of bySpecs) {
          const eq = bs.indexOf('=');
          if (eq > 0) gObj[bs.slice(0, eq).trim()] = evalAtom(r, bs.slice(eq + 1).trim(), nowTs);
          else gObj[bs.trim()] = evalAtom(r, bs.trim(), nowTs);
        }
        const gKey = JSON.stringify(gObj);
        if (!groups.has(gKey)) groups.set(gKey, { key: gObj, items: [] });
        groups.get(gKey).items.push(r);
      }
      const out = [];
      for (const { key, items } of groups.values()) {
        const rowOut = Object.assign({}, key);
        for (const as of aggSpecs) {
          const eq = as.indexOf('=');
          const alias = eq > 0 ? as.slice(0, eq).trim() : as.trim().replace(/[^a-zA-Z0-9_]/g, '_').replace(/_+$/, '');
          const fnStr = (eq > 0 ? as.slice(eq + 1) : as).trim();
          const fm = /^([a-zA-Z_]+)\(\s*([^)]*)\s*\)$/i.exec(fnStr);
          if (!fm) throw new Error(`Agrégat non reconnu dans summarize : « ${fnStr} »`);
          const fn = fm[1].toLowerCase(), arg = fm[2].trim();
          if (fn === 'count') rowOut[alias || 'count_'] = items.length;
          else if (fn === 'dcount') rowOut[alias] = new Set(items.map(x => evalAtom(x, arg, nowTs))).size;
          else if (fn === 'sum') rowOut[alias] = items.reduce((a, x) => a + (Number(evalAtom(x, arg, nowTs)) || 0), 0);
          else if (fn === 'avg') rowOut[alias] = Math.round(items.reduce((a, x) => a + (Number(evalAtom(x, arg, nowTs)) || 0), 0) / Math.max(1, items.length) * 10) / 10;
          else if (fn === 'min') rowOut[alias] = items.reduce((m, x) => { const v = evalAtom(x, arg, nowTs); return m == null || v < m ? v : m; }, null);
          else if (fn === 'max') rowOut[alias] = items.reduce((m, x) => { const v = evalAtom(x, arg, nowTs); return m == null || v > m ? v : m; }, null);
          else if (fn === 'make_set') rowOut[alias] = Array.from(new Set(items.map(x => evalAtom(x, arg, nowTs)).filter(v => v != null && v !== ''))).join(', ');
          else throw new Error(`Fonction summarize non supportée : ${fn}()`);
        }
        out.push(rowOut);
      }
      rows = out;
    } else if (op === 'join') {
      const jm = /^(?:kind\s*=\s*(inner|leftouter)\s+)?\(\s*([\s\S]+?)\s*\)\s+on\s+([^\s]+)$/i.exec(rest);
      if (!jm) throw new Error(`Syntaxe join attendue : join [kind=inner|leftouter] (SousRequete) on Colonne`);
      const kind = (jm[1] || 'inner').toLowerCase();
      const subRes = runKQL(L, jm[2]);
      const col = jm[3].trim();
      const rightIdx = new Map();
      for (const rr of subRes.rows) {
        const k = String(evalAtom(rr, col, nowTs) ?? '');
        if (!rightIdx.has(k)) rightIdx.set(k, []);
        rightIdx.get(k).push(rr);
      }
      const joined = [];
      for (const lr of rows) {
        const k = String(evalAtom(lr, col, nowTs) ?? '');
        const matches = rightIdx.get(k) || [];
        if (matches.length) {
          for (const mr of matches) {
            const merged = Object.assign({}, lr);
            for (const [mk, mv] of Object.entries(mr)) {
              if (mk.startsWith('_')) continue;
              merged[Object.prototype.hasOwnProperty.call(merged, mk) ? `${mk}_1` : mk] = mv;
            }
            joined.push(merged);
          }
        } else if (kind === 'leftouter') {
          joined.push(Object.assign({}, lr));
        }
      }
      rows = joined;
    } else {
      throw new Error(`Opérateur KQL inconnu : « ${op} ». Opérateurs supportés : where, project, extend, summarize, sort, top, take, distinct, join.`);
    }
  }

  const cols = rows.length ? Object.keys(rows[0]).filter(k => !k.startsWith('_')) : [];
  return {
    table: matchedTable,
    cols,
    rows: rows.map(r => { const o = {}; for (const c of cols) o[c] = r[c]; return o; }),
    total: rows.length,
    elapsedMs: Math.max(4, Date.now() - t0 + 11),
    query: rawQuery,
  };
}

// ===================================================================== État initial du monde SIEM Aurora
function defaultRules() {
  return [
    {
      id: 'R-001', name: 'Password Spray multi-comptes (AD)', enabled: true, severity: 'Élevée',
      tactic: 'TA0006', technique: 'T1110.003', threshold: 5, windowMin: 15,
      kql: 'SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | where comptes >= 5',
      sigma: 'title: Password Spraying Active Directory\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 4625\n  condition: selection | count(User) by SourceIP >= 5\nlevel: high',
      exclusions: [], fpRate: 4, hits: 0,
    },
    {
      id: 'R-002', name: 'Exécution PowerShell (bruit élevé)', enabled: true, severity: 'Moyenne',
      tactic: 'TA0002', technique: 'T1059.001', threshold: 1, windowMin: 60,
      kql: 'SecurityEvent | where EventID == 4688 and ProcessName contains "powershell"',
      sigma: 'title: Execution PowerShell generique\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 4688\n    ProcessName|contains: powershell\n  condition: selection\nlevel: medium',
      exclusions: [], fpRate: 78, hits: 0,
    },
    {
      id: 'R-003', name: 'Échecs d\'authentification répétés (bruit sonde)', enabled: true, severity: 'Faible',
      tactic: 'TA0006', technique: 'T1110.003', threshold: 3, windowMin: 60,
      kql: 'SecurityEvent | where EventID == 4625 | summarize echecs = count() by User, SourceIP | where echecs >= 3',
      sigma: 'title: Echecs logon repetes\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 4625\n  condition: selection | count() >= 3\nlevel: low',
      exclusions: [], fpRate: 62, hits: 0,
    },
    {
      id: 'R-004', name: 'Installation de service Windows suspect (7045)', enabled: true, severity: 'Élevée',
      tactic: 'TA0003', technique: 'T1543.003', threshold: 1, windowMin: 60,
      kql: 'SecurityEvent | where EventID == 7045 and CommandLine contains "powershell"',
      sigma: 'title: Service Windows avec PowerShell\nlogsource:\n  product: windows\n  service: security\ndetection:\n  selection:\n    EventID: 7045\n    CommandLine|contains: powershell\n  condition: selection\nlevel: high',
      exclusions: [], fpRate: 2, hits: 0,
    },
  ];
}

function defaultSources() {
  return [
    { id: 'src-ad', name: 'Windows Event Log (WEF)', table: 'SecurityEvent', protocol: 'WEC / WinRM HTTPS', status: 'ok', eps: 145, gbDay: 18.4, normalized: true, ecs: true, noisyFilter: false, hotDays: 90, warmDays: 180, coldDays: 365 },
    { id: 'src-sysmon', name: 'Sysmon (Postes & Serveurs)', table: 'Sysmon', protocol: 'WEF / Agent', status: 'ok', eps: 210, gbDay: 24.2, normalized: true, ecs: true, noisyFilter: false, hotDays: 90, warmDays: 180, coldDays: 365 },
    { id: 'src-linux', name: 'Collecteur Linux (log01)', table: 'Syslog', protocol: 'Syslog TLS (6514/TCP)', status: 'ok', eps: 85, gbDay: 9.6, normalized: true, ecs: true, noisyFilter: false, hotDays: 90, warmDays: 180, coldDays: 365 },
    { id: 'src-fw', name: 'Pare-feu PA-3410 (fw01)', table: 'Firewall', protocol: 'Syslog TLS (6514/TCP)', status: 'ok', eps: 420, gbDay: 38.0, normalized: true, ecs: true, noisyFilter: false, hotDays: 90, warmDays: 180, coldDays: 365 },
    { id: 'src-proxy', name: 'Proxy HTTP/HTTPS (proxy01)', table: 'Proxy', protocol: 'Syslog TLS (6514/TCP)', status: 'ok', eps: 360, gbDay: 31.5, normalized: true, ecs: true, noisyFilter: false, hotDays: 90, warmDays: 180, coldDays: 365 },
    { id: 'src-entra', name: 'Entra ID / Microsoft 365', table: 'SigninLogs', protocol: 'API Graph / Event Hub', status: 'ok', eps: 65, gbDay: 6.8, normalized: true, ecs: true, noisyFilter: false, hotDays: 90, warmDays: 180, coldDays: 365 },
    { id: 'src-aws', name: 'AWS CloudTrail (eu-west-3)', table: 'CloudAudit', protocol: 'S3 + SQS', status: 'ok', eps: 35, gbDay: 4.1, normalized: true, ecs: true, noisyFilter: false, hotDays: 90, warmDays: 180, coldDays: 365 },
  ];
}

function defaultCollector() {
  return {
    host: 'log01',
    fqdn: 'log01.aurora.local',
    forwardingOk: true,
    tlsEnabled: true,
    targetPort: 6514,
    ntpSynced: true,
    ntpOffsetMs: 1.4,
    services: {
      rsyslog: 'active',
      chronyd: 'active',
      'systemd-journald': 'active',
    },
    files: {
      '/etc/rsyslog.conf': '# /etc/rsyslog.conf — Collecteur SIEM Aurora (log01)\nmodule(load="imuxsock")\nmodule(load="imjournal" StateFile="imjournal.state")\n$IncludeConfig /etc/rsyslog.d/*.conf\n',
      '/etc/rsyslog.d/10-tls-forward.conf': '# Transfert chiffré vers Sentinelle SIEM\nglobal(\n  DefaultNetstreamDriver="gtls"\n  DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt"\n)\n*.* action(type="omfwd" target="siem.aurora-sport.fr" port="6514" protocol="tcp" StreamDriver="gtls" StreamDriverMode="1" StreamDriverAuthMode="x509/name" queue.type="LinkedList" queue.filename="siem_fwd" action.resumeRetryCount="-1")\n',
      '/etc/chrony/chrony.conf': '# Serveurs NTP internes Aurora\nserver ntp1.aurora.local iburst\nserver ntp2.aurora.local iburst\ndriftfile /var/lib/chrony/chrony.drift\nmakestep 1.0 3\nrtcsync\n',
      '/etc/systemd/journald.conf': '[Journal]\nStorage=persistent\nCompress=yes\nSystemMaxUse=4G\nMaxRetentionSec=30day\nForwardToSyslog=yes\n',
      '/etc/ssl/certs/aurora-siem-ca.crt': '-----BEGIN CERTIFICATE-----\nMIIEpDCCAowCCQCauroraSIEMCA2026RootCertFingerprint99A1B2C3...\n-----END CERTIFICATE-----\n',
    },
    journal: [
      { ts: BASE_T + 1 * H, unit: 'systemd-journald', prio: 'info', msg: 'Runtime Journal (/run/log/journal) is currently using 64.0M.' },
      { ts: BASE_T + 1 * H + 5e3, unit: 'chronyd', prio: 'info', msg: 'Selected source 10.10.10.10 (ntp1.aurora.local)' },
      { ts: BASE_T + 1 * H + 12e3, unit: 'rsyslog', prio: 'info', msg: 'rsyslogd 8.2402.0 started — TLS forwarding active to siem.aurora-sport.fr:6514' },
    ],
  };
}

function defaultPlaybooks() {
  return [
    { id: 'PB-01', name: 'Enrichissement Threat Intel (IP / Domaine)', target: 'alert', desc: 'Interroge les bases de réputation et ajoute le contexte ASN/pays à l\'incident.', auto: true },
    { id: 'PB-02', name: 'Révoquer les sessions Entra ID', target: 'user', desc: 'Invalide tous les jetons de rafraîchissement de l\'utilisateur compromis.', auto: false },
    { id: 'PB-03', name: 'Bloquer l\'IP sur fw01 (PA-3410)', target: 'ip', desc: 'Ajoute l\'IP malveillante au groupe dynamique EDL-Blocklist sur le pare-feu.', auto: false },
    { id: 'PB-04', name: 'Escalader vers EDR (isolement poste)', target: 'host', desc: 'Transmet une demande d\'isolement réseau à l\'agent EDR du poste concerné.', auto: false },
  ];
}

function defaultUEBA(scenario) {
  const base = [
    { entity: 't.durand', kind: 'user', dept: 'Commercial', score: scenario === 'correlate' || scenario === 'boss' ? 92 : 18, signals: scenario === 'correlate' || scenario === 'boss' ? ['Voyage impossible (FR → RO en 12 min)', 'Upload 48 Mo vers domaine nouvellement créé', 'Installation de service 7045 sur SRV-FICHIERS01'] : ['Activité nominale'] },
    { entity: 'prest-ondalis', kind: 'user', dept: 'Externe', score: scenario === 'spray' || scenario === 'boss' ? 78 : 15, signals: scenario === 'spray' || scenario === 'boss' ? ['Connexion IMAP4 sans MFA depuis NL (185.220.101.47)', 'Succès juste après password spray'] : ['Activité nominale'] },
    { entity: 'svc-centreon', kind: 'user', dept: 'Infrastructure', score: 24, signals: ['Échecs 4625 répétés depuis mon01 (sonde connue)'] },
    { entity: 'adm-quentin', kind: 'user', dept: 'Infrastructure', score: 9, signals: ['Connexions SSH bastion et PAW conformes'] },
    { entity: 'PC-TDURAND', kind: 'host', dept: 'Commercial', score: scenario === 'detect' || scenario === 'correlate' || scenario === 'boss' ? 86 : 12, signals: scenario === 'detect' || scenario === 'correlate' || scenario === 'boss' ? ['PowerShell encodé lancé par WINWORD.EXE', 'Connexion sortante vers 91.214.124.88:443'] : ['Comportement nominal'] },
  ];
  return base;
}

// ===================================================================== Évaluation des règles et génération d'alertes
function evaluateRules(L) {
  const existingByRule = new Map(L.alerts.map(a => [a.ruleId, a]));
  let nextNum = L.alerts.length + 1;
  for (const r of L.rules) {
    if (!r.enabled) { r.hits = 0; continue; }
    try {
      const res = runKQL(L, r.kql);
      r.hits = res.total;
      if (res.total > 0 && !existingByRule.has(r.id)) {
        const first = res.rows[0] || {};
        const entity = first.User || first.SourceIP || first.Host || 'Aurora';
        const al = {
          id: `AL-${pad(nextNum++, 3)}`,
          ruleId: r.id,
          title: r.name,
          severity: r.severity,
          status: 'open',
          tactic: r.tactic,
          technique: r.technique,
          entity: String(entity),
          host: String(first.Host || 'SRV-AD01'),
          count: res.total,
          created: fmtISO(L.now - 18 * MIN),
          notes: '',
          fpReason: '',
          incidentId: null,
        };
        L.alerts.push(al);
        existingByRule.set(r.id, al);
      } else if (existingByRule.has(r.id)) {
        existingByRule.get(r.id).count = res.total;
      }
    } catch (e) {
      r.hits = 0;
    }
  }
}

// Calcul des coûts (ingestion + rétention) et conformité NIS2
// Modèle Aurora (tarif négocié, € HT) : ingestion analytique 0,60 €/Go, rétention interactive 0,10 €/Go/mois,
// rétention longue (archive / data lake) 0,018 €/Go/mois. Le filtrage par transformation DCR réduit le volume ingéré.
const PRICE = { ingest: 0.6, interactive: 0.1, archive: 0.018 };
function calcRetentionStats(L) {
  let totalGbDay = 0, monthlyCost = 0, nis2Ok = true;
  const details = L.sources.map(s => {
    const effGbDay = s.noisyFilter ? Math.round(s.gbDay * 0.58 * 10) / 10 : s.gbDay;
    const ingest = effGbDay * 30 * PRICE.ingest;
    const hot = effGbDay * s.hotDays * PRICE.interactive;
    const arch = effGbDay * Math.max(0, s.coldDays - s.hotDays) * PRICE.archive;
    const cost = Math.round((ingest + hot + arch) * 10) / 10;
    const compliant = s.hotDays >= 30 && s.coldDays >= 365;
    if (!compliant) nis2Ok = false;
    totalGbDay += effGbDay;
    monthlyCost += cost;
    return { id: s.id, name: s.name, effGbDay, cost, ingest: Math.round(ingest), retention: Math.round(hot + arch), compliant };
  });
  return {
    totalGbDay: Math.round(totalGbDay * 10) / 10,
    monthlyCost: Math.round(monthlyCost),
    budgetMax: L.budgetMax || 4500,
    nis2Ok,
    details,
    price: PRICE,
  };
}

// ===================================================================== Fabrique d'état de mission (createLab)
function createState(labSpec) {
  const cfg = (labSpec && labSpec.init) || {};
  const scenario = cfg.scenario || 'all';
  const L = {
    labId: labSpec ? labSpec.id : 'explore',
    now: BASE_T + 12 * H,
    scenario,
    events: generateEvents(scenario, cfg.seed || 20261118),
    rules: defaultRules(),
    alerts: [],
    incidents: [],
    sources: defaultSources(),
    collector: defaultCollector(),
    playbooks: defaultPlaybooks(),
    playbookLog: [],
    ueba: defaultUEBA(scenario),
    budgetMax: cfg.budgetMax || 4500,
    mttdTargetMin: cfg.mttdTargetMin || 25,
    kqlHistory: [],
    ev: [], // journal d'actions utilisateur pour prédicats d'observation
    ui: { route: 'home' },
    ops: [],
    R: {},
  };

  // Personnalisations par scénario de mission
  if (cfg.brokenCollector) {
    L.collector.forwardingOk = false;
    L.collector.tlsEnabled = false;
    L.collector.targetPort = 514;
    L.collector.services.rsyslog = 'failed';
    L.collector.files['/etc/rsyslog.d/10-tls-forward.conf'] = '# ERREUR : transfert UDP 514 en clair et directive invalide\n*.* @siem.aurora-sport.fr:514\n';
    L.collector.journal.push({ ts: BASE_T + 9 * H, unit: 'rsyslog', prio: 'err', msg: 'omfwd: connection to siem.aurora-sport.fr:514 refused (TLS 6514 required by SIEM policy)' });
    const srcL = L.sources.find(s => s.id === 'src-linux');
    if (srcL) { srcL.status = 'error'; srcL.protocol = 'Syslog UDP (514) — bloqué'; srcL.eps = 0; }
  }
  if (cfg.ntpDrift) {
    L.collector.ntpSynced = false;
    L.collector.ntpOffsetMs = 47200;
    L.collector.services.chronyd = 'stopped';
    L.collector.files['/etc/chrony/chrony.conf'] = '# ERREUR : aucun serveur NTP interne configuré\n# server ntp1.aurora.local iburst\ndriftfile /var/lib/chrony/chrony.drift\n';
    L.collector.journal.push({ ts: BASE_T + 10 * H, unit: 'chronyd', prio: 'warning', msg: 'System clock skew detected: +47.200s — correlation unreliable' });
    const srcFw = L.sources.find(s => s.id === 'src-fw');
    if (srcFw) { srcFw.normalized = false; srcFw.ecs = false; }
  }
  if (cfg.costCrisis) {
    for (const s of L.sources) {
      s.hotDays = 180; s.warmDays = 180; s.coldDays = 180; // Trop cher en hot et non conforme NIS2 (180j < 365j)
    }
    L.budgetMax = 3200;
  }

  evaluateRules(L);
  return L;
}

// ===================================================================== Actions mutables (partagées console + CLI + solve)
function logEv(L, type, data) {
  L.ev.push(Object.assign({ t: L.now, type }, data || {}));
  L.ops.push({ t: L.now, type });
}

function act(L, op, a = {}) {
  if (op === 'kql') {
    const res = runKQL(L, a.query);
    L.kqlHistory.unshift({ query: a.query, total: res.total, table: res.table, at: fmtHMS(L.now) });
    if (L.kqlHistory.length > 20) L.kqlHistory.pop();
    logEv(L, 'kql', { query: a.query, table: res.table, total: res.total });
    return res;
  }
  if (op === 'rule.create') {
    if (!a.name || !a.kql) throw new Error('Nom et requête KQL obligatoires.');
    const test = runKQL(L, a.kql); // valide la syntaxe KQL
    const id = `R-${pad(L.rules.length + 1, 3)}`;
    const rule = {
      id, name: a.name.trim(), enabled: a.enabled !== false,
      severity: a.severity || 'Élevée',
      tactic: a.tactic || 'TA0006', technique: a.technique || 'T1558.003',
      threshold: Number(a.threshold) || 1, windowMin: Number(a.windowMin) || 60,
      kql: a.kql.trim(), sigma: a.sigma || '', exclusions: [], fpRate: 3, hits: test.total,
    };
    L.rules.push(rule);
    evaluateRules(L);
    logEv(L, 'rule.create', { id, name: rule.name, hits: rule.hits });
    return rule;
  }
  if (op === 'rule.update') {
    const r = L.rules.find(x => x.id === a.id);
    if (!r) throw new Error(`Règle introuvable : ${a.id}`);
    if (a.kql != null) {
      const before = r.enabled ? runKQL(L, r.kql).total : r.hits;
      const after = runKQL(L, a.kql).total;
      const nk = a.kql.trim();
      // Une exclusion ajoutée à la requête (!=, !in, !has, !contains, not(...)) qui réduit les résultats fait baisser le bruit
      const added = [...nk.matchAll(/(?:!=|!in~?|!has|!contains|!~)\s*\(?\s*["']([^"']+)["']/g)].map(m => m[1]).filter(x => !r.kql.includes(x));
      if (added.length && after < before) {
        for (const x of added) if (!r.exclusions.includes(x)) r.exclusions.push(x);
        r.fpRate = Math.max(2, Math.round(r.fpRate * 0.15));
      }
      r.kql = nk;
    }
    if (a.name) r.name = String(a.name).trim();
    if (a.tactic) r.tactic = a.tactic;
    if (a.technique) r.technique = a.technique;
    if (a.enabled != null) r.enabled = !!a.enabled;
    if (a.severity) r.severity = a.severity;
    if (a.exclusion) {
      if (!r.exclusions.includes(a.exclusion)) r.exclusions.push(a.exclusion);
      if (!r.kql.toLowerCase().includes(a.exclusion.toLowerCase())) {
        r.kql = `${r.kql} | where User != "${a.exclusion}" and SourceIP != "${a.exclusion}"`;
      }
      r.fpRate = Math.max(2, Math.round(r.fpRate * 0.15));
    }
    evaluateRules(L);
    logEv(L, 'rule.update', { id: r.id, fpRate: r.fpRate, enabled: r.enabled });
    return r;
  }
  if (op === 'alert.status') {
    const al = L.alerts.find(x => x.id === a.id);
    if (!al) throw new Error(`Alerte introuvable : ${a.id}`);
    al.status = a.status;
    if (a.fpReason) al.fpReason = a.fpReason;
    if (a.status === 'fp' && !al.fpReason && al.notes) al.fpReason = al.notes;
    if (a.notes) al.notes = a.notes;
    logEv(L, 'alert.status', { id: al.id, status: al.status });
    return al;
  }
  if (op === 'incident.create') {
    if (!a.title) throw new Error('Titre d\'incident requis.');
    const id = `INC-${pad(L.incidents.length + 1, 3)}`;
    const alertIds = Array.isArray(a.alertIds) ? a.alertIds : (a.alertId ? [a.alertId] : []);
    const inc = {
      id, title: a.title.trim(), severity: a.severity || 'Élevée',
      status: 'investigating', assignee: a.assignee || 'adm-quentin',
      alerts: alertIds, entities: a.entities || [],
      mttdMin: a.mttdMin || 14, created: fmtISO(L.now),
      timeline: [{ at: fmtHMS(L.now), text: `Incident ouvert par adm-quentin (${alertIds.length} alerte(s) corrélée(s)).` }],
      playbookRun: [], tags: Array.isArray(a.tags) ? a.tags.slice() : [], classification: '', armName: a.armName || '', desc: a.desc || '',
    };
    L.incidents.push(inc);
    for (const aid of alertIds) {
      const al = L.alerts.find(x => x.id === aid);
      if (al) { al.incidentId = id; if (al.status === 'open') al.status = 'ack'; }
    }
    logEv(L, 'incident.create', { id, title: inc.title, alerts: alertIds });
    return inc;
  }
  if (op === 'incident.link') {
    const inc = L.incidents.find(x => x.id === a.id);
    const al = L.alerts.find(x => x.id === a.alertId);
    if (!inc) throw new Error(`Incident introuvable : ${a.id}`);
    if (!al) throw new Error(`Alerte introuvable : ${a.alertId}`);
    if (!inc.alerts.includes(al.id)) inc.alerts.push(al.id);
    if (al.entity && !inc.entities.includes(al.entity)) inc.entities.push(al.entity);
    al.incidentId = inc.id; if (al.status === 'open') al.status = 'ack';
    inc.timeline.push({ at: fmtHMS(L.now), text: `Alerte ${al.id} (${al.title}) liée à l'incident.` });
    logEv(L, 'incident.link', { id: inc.id, alertId: al.id });
    return inc;
  }
  if (op === 'incident.update') {
    const inc = L.incidents.find(x => x.id === a.id);
    if (!inc) throw new Error(`Incident introuvable : ${a.id}`);
    if (a.assignee) inc.assignee = a.assignee;
    if (a.severity) inc.severity = a.severity;
    if (a.title) inc.title = String(a.title).trim();
    if (Array.isArray(a.tags)) inc.tags = a.tags.slice();
    if (a.classification != null) inc.classification = a.classification;
    logEv(L, 'incident.update', { id: inc.id });
    return inc;
  }
  if (op === 'incident.status') {
    const inc = L.incidents.find(x => x.id === a.id);
    if (!inc) throw new Error(`Incident introuvable : ${a.id}`);
    if (!['new', 'investigating', 'contained', 'closed'].includes(a.status)) throw new Error(`État d'incident invalide : ${a.status}`);
    inc.status = a.status;
    inc.tags = inc.tags || [];
    if (a.status === 'contained' && !inc.tags.includes('Contenu')) inc.tags.push('Contenu');
    if (a.classification != null) inc.classification = a.classification;
    inc.timeline.push({ at: fmtHMS(L.now), text: `Statut passé à « ${a.status} »${a.note ? ' — ' + a.note : ''}.` });
    logEv(L, 'incident.status', { id: inc.id, status: inc.status });
    return inc;
  }
  if (op === 'playbook.run') {
    const pb = L.playbooks.find(p => p.id === a.playbookId);
    const inc = L.incidents.find(i => i.id === a.incidentId);
    if (!pb) throw new Error(`Playbook inconnu : ${a.playbookId}`);
    const entry = { at: fmtHMS(L.now), playbookId: pb.id, name: pb.name, target: a.target || (inc ? inc.title : 'Aurora'), incidentId: inc ? inc.id : null, result: 'success' };
    L.playbookLog.unshift(entry);
    if (inc) {
      inc.playbookRun.push(pb.id);
      inc.timeline.push({ at: fmtHMS(L.now), text: `Playbook SOAR exécuté : ${pb.name} (${entry.target}) — OK.` });
    }
    logEv(L, 'playbook.run', { playbookId: pb.id, incidentId: inc ? inc.id : null, target: entry.target });
    return entry;
  }
  if (op === 'source.update') {
    const s = L.sources.find(x => x.id === a.id);
    if (!s) throw new Error(`Source introuvable : ${a.id}`);
    if (a.ecs != null) { s.ecs = !!a.ecs; s.normalized = !!a.ecs; }
    if (a.noisyFilter != null) s.noisyFilter = !!a.noisyFilter;
    if (a.hotDays != null) s.hotDays = Math.max(7, Math.min(365, Number(a.hotDays)));
    if (a.warmDays != null) s.warmDays = Math.max(s.hotDays, Math.min(730, Number(a.warmDays)));
    if (a.coldDays != null) s.coldDays = Math.max(s.warmDays, Math.min(1825, Number(a.coldDays)));
    logEv(L, 'source.update', { id: s.id, ecs: s.ecs, noisyFilter: s.noisyFilter, hotDays: s.hotDays, coldDays: s.coldDays });
    return s;
  }
  if (op === 'collector.sync') {
    // Recalcule l'état du collecteur à partir des fichiers de config Linux
    const rconf = L.collector.files['/etc/rsyslog.d/10-tls-forward.conf'] || '';
    const hasTls = /port="6514"/i.test(rconf) && /gtls/i.test(rconf) && /protocol="tcp"/i.test(rconf) && /aurora-siem-ca\.crt/i.test(rconf);
    L.collector.tlsEnabled = hasTls;
    L.collector.targetPort = hasTls ? 6514 : 514;
    L.collector.forwardingOk = hasTls && L.collector.services.rsyslog === 'active';
    const srcL = L.sources.find(s => s.id === 'src-linux');
    if (srcL) {
      srcL.status = L.collector.forwardingOk ? 'ok' : 'error';
      srcL.protocol = hasTls ? 'Syslog TLS (6514/TCP)' : 'Syslog UDP (514) — bloqué';
      srcL.eps = L.collector.forwardingOk ? 85 : 0;
    }
    const cconf = L.collector.files['/etc/chrony/chrony.conf'] || '';
    const hasNtp = /^\s*server\s+ntp[12]\.aurora\.local/m.test(cconf);
    if (hasNtp && L.collector.services.chronyd === 'active') {
      L.collector.ntpSynced = true;
      L.collector.ntpOffsetMs = 1.2;
    }
    evaluateRules(L);
    logEv(L, 'collector.sync', { forwardingOk: L.collector.forwardingOk, ntpSynced: L.collector.ntpSynced });
    return L.collector;
  }
  throw new Error(`Action SIEM inconnue : ${op}`);
}


function socMetrics(L) {
  const open = L.alerts.filter(a => a.status === 'open');
  const ack = L.alerts.filter(a => a.status === 'ack');
  const fp = L.alerts.filter(a => a.status === 'fp');
  const closedInc = L.incidents.filter(i => i.status === 'contained' || i.status === 'closed');
  const totalEps = L.sources.reduce((a, s) => a + s.eps, 0);
  const healthySources = L.sources.filter(s => s.status === 'ok').length;
  const ecsSources = L.sources.filter(s => s.ecs).length;
  const activeRules = L.rules.filter(r => r.enabled);
  const avgFp = Math.round(activeRules.reduce((a, r) => a + r.fpRate, 0) / Math.max(1, activeRules.length));
  const mttd = L.incidents.length ? Math.round(L.incidents.reduce((a, i) => a + i.mttdMin, 0) / L.incidents.length) : 18;
  const coveredTechs = Array.from(new Set(activeRules.map(r => r.technique)));
  const ret = calcRetentionStats(L);
  return {
    totalEps, healthySources, totalSources: L.sources.length, ecsSources,
    openCount: open.length, ackCount: ack.length, fpCount: fp.length,
    incidentCount: L.incidents.length, closedIncCount: closedInc.length,
    avgFp, mttd, coveredTechs, ret,
    nis2Checks: [
      { label: 'Collecteur Linux chiffré en TLS 6514', ok: !!(L.collector && L.collector.forwardingOk && L.collector.tlsEnabled) },
      { label: 'Synchronisation horaire NTP (< 10 ms)', ok: !!(L.collector && L.collector.ntpSynced && L.collector.ntpOffsetMs < 10) },
      { label: 'Normalisation ECS active sur toutes les sources', ok: ecsSources === L.sources.length },
      { label: 'Rétention Hot >= 30 j et Cold >= 365 j (NIS2)', ok: ret.nis2Ok },
      { label: 'Budget mensuel maîtrisé', ok: ret.monthlyCost <= ret.budgetMax },
    ],
  };
}

// ===================================================================== Suite de tests Detection-as-Code (Précision / Rappel / F1)
function runSigmaSuite(L) {
  return (L.rules || []).map(r => {
    let hits = 0, okSyntax = true, err = '';
    try { hits = runKQL(L, r.kql).total; } catch (e) { okSyntax = false; err = e.message; }
    const fpRatio = Math.min(0.95, Math.max(0.01, (r.fpRate || 5) / 100));
    const tp = Math.max(0, Math.round(hits * (1 - fpRatio)));
    const fp = Math.max(0, hits - tp);
    const fn = r.enabled ? 0 : Math.max(1, tp);
    const precision = tp + fp > 0 ? Math.round((tp / (tp + fp)) * 100) : (r.enabled ? 100 : 0);
    const recall = tp + fn > 0 ? Math.round((tp / (tp + fn)) * 100) : 100;
    const f1 = precision + recall > 0 ? Math.round((2 * precision * recall) / (precision + recall)) : 0;
    return {
      id: r.id, name: r.name, enabled: r.enabled, technique: r.technique,
      okSyntax, err, hits, tp, fp, fn, precision, recall, f1,
      verdict: !okSyntax ? 'error' : !r.enabled ? 'disabled' : r.fpRate > 30 ? 'noisy' : 'pass',
    };
  });
}

// ===================================================================== Diagnostics détaillés du collecteur Linux & Pipeline
function collectorDiagnostics(L) {
  const c = L.collector || defaultCollector();
  return {
    host: c.fqdn,
    tls: {
      enabled: !!c.tlsEnabled,
      port: c.targetPort || 6514,
      cipher: c.tlsEnabled ? 'TLSv1.3 / TLS_AES_256_GCM_SHA384' : 'AUCUN (trafic en clair)',
      caFile: '/etc/ssl/certs/aurora-siem-ca.crt',
      certDaysLeft: 312,
    },
    queue: {
      type: 'LinkedList (disk-assisted)',
      queuedEvents: c.forwardingOk ? 0 : 14820,
      maxDiskMb: 2048,
      usedDiskMb: c.forwardingOk ? 4 : 612,
    },
    ntp: {
      synced: !!c.ntpSynced,
      offsetMs: c.ntpOffsetMs,
      stratum: c.ntpSynced ? 3 : 0,
      server: c.ntpSynced ? 'ntp1.aurora.local (10.10.10.10)' : 'non synchronisé',
    },
    services: c.services,
  };
}

// ===================================================================== Threat Intelligence (IOC Aurora) & Spécifications Playbooks SOAR
const THREAT_INTEL = {
  '185.220.101.47': { kind: 'ip', score: 94, country: 'NL', asn: 'AS205100 (Exit Node / Proxy)', tags: ['password-spray', 'tor-exit', 'credential-stuffing'], firstSeen: '2026-10-02', summary: 'IP associée à des campagnes de password spraying IMAP4/NTLM contre des tenants Microsoft 365 européens.' },
  '45.142.212.61': { kind: 'ip', score: 91, country: 'RO', asn: 'AS49870 (Bulletproof VPS)', tags: ['impossible-travel', 'session-hijack', 'cloud-abuse'], firstSeen: '2026-11-11', summary: 'Serveur VPS observé dans des connexions Entra ID post-phishing et des tentatives d\'énumération AWS S3.' },
  '91.214.124.88': { kind: 'ip', score: 97, country: 'DE', asn: 'AS209854 (Hosting)', tags: ['c2-https', 'exfiltration', 'powershell'], firstSeen: '2026-11-14', summary: 'Infrastructure de collecte HTTPS (port 443) liée à l\'exfiltration d\'archives 7z et aux balises PowerShell.' },
  'drop-sync-eu.xyz': { kind: 'domain', score: 95, country: 'DE', asn: 'Enregistré il y a 4 jours', tags: ['newly-registered', 'exfiltration', 'curl-upload'], firstSeen: '2026-11-14', summary: 'Domaine nouvellement créé (.xyz) utilisé comme point de dépôt HTTP POST pour l\'exfiltration de données.' },
};

const PLAYBOOK_SPECS = {
  'PB-01': { mode: 'Automatique (lecture seule)', slaSec: 15, steps: ['Extraire IP / domaines / utilisateurs de l\'incident', 'Interroger les flux Threat Intel internes & ASN', 'Enrichir la chronologie de l\'incident avec le score de réputation'] },
  'PB-02': { mode: 'Validation analyste requise', slaSec: 45, steps: ['Appeler Microsoft Graph revokeSignInSessions', 'Invalider les jetons de rafraîchissement Entra ID', 'Forcer la ré-authentification MFA sur la prochaine session'] },
  'PB-03': { mode: 'Validation analyste requise', slaSec: 30, steps: ['Vérifier que l\'IP n\'appartient pas à la liste blanche Aurora', 'Pousser l\'IP dans l\'EDL-Blocklist du pare-feu fw01 (PA-3410)', 'Confirmer le commit dynamique et journaliser la règle'] },
  'PB-04': { mode: 'Validation analyste requise', slaSec: 60, steps: ['Transmettre l\'identifiant de l\'hôte à l\'API EDR', 'Demander l\'isolement réseau (conservation du canal d\'administration)', 'Notifier le Service Desk et l\'équipe infra Aurora'] },
};

// ===================================================================== Cahiers de chasse SOC (Hunting Notebooks)
const HUNT_NOTEBOOKS = [
  {
    id: 'NB-01', title: 'Chasse Password Spraying (AD + Entra ID)', tactic: 'TA0006', technique: 'T1110.003',
    summary: 'Identifier une IP externe testant un même mot de passe sur plusieurs comptes puis vérifier si un compte a cédé sans MFA.',
    steps: [
      { title: '1. Repérer les IP avec >= 5 comptes distincts en échec 4625', kql: 'SecurityEvent | where EventID == 4625 | summarize tentatives = count(), comptes = dcount(User) by SourceIP | where comptes >= 5' },
      { title: '2. Vérifier les tentatives parallèles dans Entra ID', kql: 'SigninLogs | where Outcome == "failure" | summarize echecs = count(), comptes = dcount(User) by SourceIP, Country' },
      { title: '3. Contrôler si un compte a fini par réussir sans MFA', kql: 'SigninLogs | where MFA == "none" and Outcome == "success" | project TimeGenerated, User, SourceIP, Country, ClientApp' },
    ],
  },
  {
    id: 'NB-02', title: 'Chasse Kerberoasting & PowerShell obfusqué', tactic: 'TA0006', technique: 'T1558.003',
    summary: 'Détecter les demandes TGS Kerberos chiffrées en RC4-HMAC (0x17) et les lancements PowerShell encodés depuis Office.',
    steps: [
      { title: '1. Lister les tickets 4769 en RC4 (0x17)', kql: 'SecurityEvent | where EventID == 4769 and TicketEncryption == "0x17" | project TimeGenerated, Host, User, SourceIP, ServiceName' },
      { title: '2. Repérer PowerShell EncodedCommand dans Sysmon ID 1', kql: 'Sysmon | where EventID == 1 and CommandLine contains "EncodedCommand" | project TimeGenerated, Host, User, ParentImage, CommandLine' },
      { title: '3. Vérifier les connexions sortantes associées (Sysmon ID 3)', kql: 'Sysmon | where EventID == 3 and Image contains "powershell" | project TimeGenerated, Host, User, DestinationIP, DestinationPort' },
    ],
  },
  {
    id: 'NB-03', title: 'Chasse Exfiltration & Mouvement latéral', tactic: 'TA0010', technique: 'T1048.002',
    summary: 'Croiser les connexions Entra ID à haut risque avec les uploads proxy > 10 Mo et les installations de services 7045.',
    steps: [
      { title: '1. Corréler SigninLogs à haut risque et Proxy (> 10 Mo)', kql: 'SigninLogs | where RiskLevel == "high" | join kind=inner (Proxy | where BytesOut > 10000000) on User | project User, Country, Domain, BytesOut' },
      { title: '2. Vérifier les volumes sortants sur le pare-feu fw01', kql: 'Firewall | where BytesOut > 10000000 | project TimeGenerated, SourceIP, DestinationIP, DestinationPort, BytesOut' },
      { title: '3. Contrôler la persistance par service Windows (7045)', kql: 'SecurityEvent | where EventID == 7045 | project TimeGenerated, Host, User, ServiceName, CommandLine' },
    ],
  },
  {
    id: 'NB-04', title: 'Audit d\'hygiène & Vue unifiée ECS', tactic: 'TA0005', technique: 'T1562.002',
    summary: 'Vérifier la distribution des sources normalisées dans AllEvents et s\'assurer qu\'aucune source n\'est muette.',
    steps: [
      { title: '1. Compter les événements par source (event.dataset)', kql: 'AllEvents | summarize total = count() by event.dataset | sort by total desc' },
      { title: '2. Tracer l\'histogramme horaire global', kql: 'AllEvents | summarize total = count() by bin(@timestamp, 1h) | sort by @timestamp asc' },
      { title: '3. Isoler les échecs sur l\'ensemble du SI', kql: 'AllEvents | where event.outcome == "failure" | summarize total = count() by event.dataset, user.name | sort by total desc' },
    ],
  },
];

// ===================================================================== Ressources Azure de l'espace de travail Microsoft Sentinel d'Aurora
const AZ = {
  tenant: 'aurora-sport.fr', tenantId: 'c4a8e9f2-61b7-4d3e-8a05-9f2d7c1e4b38',
  sub: 'Aurora-Securite', subId: '3b9e6c41-2a7d-4f0e-9c58-81d4a7e2b6f0',
  rg: 'rg-aurora-soc', ws: 'law-aurora-soc', wsId: '7f3c2b1e-5a64-4d0b-9e21-6c8a4f9d3b57', region: 'francecentral',
};
// Source Aurora -> table Log Analytics réelle, fonction d'analyse et règle de collecte (DCR)
const SRC_META = {
  'src-ad': { table: 'SecurityEvent', fn: '', dcr: 'dcr-windows-wef', connector: 'Événements de sécurité Windows via AMA', vendor: 'Microsoft' },
  'src-sysmon': { table: 'Event', fn: 'Sysmon', dcr: 'dcr-windows-wef', connector: 'Événements Windows (Sysmon) via AMA', vendor: 'Microsoft' },
  'src-linux': { table: 'Syslog', fn: '', dcr: 'dcr-syslog-log01', connector: 'Syslog via AMA', vendor: 'Microsoft' },
  'src-fw': { table: 'CommonSecurityLog', fn: 'Firewall', dcr: 'dcr-fw01', connector: 'Common Event Format (CEF) via AMA', vendor: 'Palo Alto Networks' },
  'src-proxy': { table: 'SquidProxy_CL', fn: 'Proxy', dcr: 'dcr-proxy01', connector: 'Squid Proxy', vendor: 'Squid' },
  'src-entra': { table: 'SigninLogs', fn: '', dcr: '', connector: 'Microsoft Entra ID', vendor: 'Microsoft' },
  'src-aws': { table: 'AWSCloudTrail', fn: 'CloudAudit', dcr: '', connector: 'Amazon Web Services', vendor: 'Amazon' },
};

// ===================================================================== Export namespace unique G.SM
G.SM = {
  util: { MIN, H, D, BASE_T, pad, fmtISO, fmtHM, fmtHMS, fmtDT, fmtDay, fmtSyslogT, deepClone },
  HOSTS, USERS, MITRE, TECHNIQUES, THREAT_INTEL, PLAYBOOK_SPECS, HUNT_NOTEBOOKS,
  generateEvents, normalizeECS,
  kql: runKQL, evaluateRules, calcRetentionStats, socMetrics,
  runSigmaSuite, collectorDiagnostics,
  createState, act, logEv, AZ, SRC_META,
};
})(typeof window !== 'undefined' ? window : globalThis);
