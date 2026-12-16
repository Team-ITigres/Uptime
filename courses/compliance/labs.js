/* Uptime · Conformité — les 8 missions. Les objectifs vérifient l'état réel (GRC, srv-web01, SRV-AD01),
   jamais la frappe ; les missions 2, 3, 4 et 6 se font entièrement au terminal. */
(function (G) {
'use strict';
const CPL = G.CPL, U = CPL.util, A = CPL.api;
const W = 'srv-web01', AD = 'SRV-AD01';
const S = (...l) => l.join('\n');
const len = (s, n) => String(s || '').trim().length >= n;
const fileHas = (L, e, re) => { const h = L.h[e.host]; const f = h && h.fs[e.path]; return !!f && re.test(f.c); };
const evOk = (L, ctl, pred) => A.evFor(L, ctl, e => A.evMatches(L, e) && (!pred || pred(e)));
const rule = (L, short) => CPL.RULES.find(r => r.short === short).chk(L);
const shadow = (L, u) => CPL.shadowField(L, W, u) || [];
const PROFILE = 'xccdf_org.ssgproject.content_profile_anssi_bp28_intermediary';

// ------------------------------------------------------------------ données de départ des missions
function seedBreach(L) {
  const h = L.h[W];
  if (!h.dirs.includes('/var/log/revente')) h.dirs.push('/var/log/revente');
  const R = U.rng(77); const out = []; const st = (m, s) => `2026-12-14T${U.pad(Math.floor(m / 60))}:${U.pad(m % 60)}:${U.pad(s)}+01:00`;
  for (let i = 0; i < 6; i++) out.push(`${st(5 * 60 + 10 + i * 6, Math.floor(R() * 60))} client=partner-ticketplus ip=51.91.44.20 endpoint=/api/v2/listings page=${i + 1} rows=200 fields=annonce,match,prix status=200`);
  for (let p = 1; p <= 38; p++) { const t = 5 * 3600 + 51 * 60 + p * 23; out.push(`${st(Math.floor(t / 60), t % 60)} client=partner-ticketplus ip=185.243.115.62 endpoint=/api/v2/members/export page=${p} rows=${p < 37 ? 500 : p === 37 ? 412 : 0} fields=nom,prenom,date_naissance,email,telephone,adresse status=200`); }
  for (let s = 0; s < 6; s++) out.push(`${st(6 * 60 + 7, 10 + s * 7)} client=partner-ticketplus ip=185.243.115.62 endpoint=/api/v2/sellers/payout-accounts page=${s + 1} rows=${s < 5 ? 400 : 140} fields=nom,prenom,iban,bic status=200`);
  out.push(`${st(6 * 60 + 10, 2)} client=partner-ticketplus ip=185.243.115.62 endpoint=/api/v2/members/export page=1 rows=0 fields=- status=401 reason=key_revoked_quota_exceeded`);
  h.fs['/var/log/revente/api-partenaires.log'] = { c: out.sort().join('\n') + '\n', m: '640', o: 'www-data', g: 'adm' };
  L.breaches.push({ id: 'VIO-2026-01', title: 'Extraction des données des membres par la clé d\'API du partenaire TicketPlus', summary: 'Aurora Revente : la clé d\'API du partenaire TicketPlus a été utilisée depuis une adresse inconnue du partenaire pour exporter la base des membres puis les comptes de versement des vendeurs. La clé a été révoquée automatiquement à 6 h 10 (quota dépassé).', alert: 'Le SOC Ondalis signale un volume d\'export anormal sur l\'API partenaire et une adresse IP jamais vue', alertAt: U.at(16, 8, 55), start: U.at(14, 5, 51), end: U.at(14, 6, 10), aware: null, nature: [], count: 0, cats: [], risk: '', persons: '', cnil: null, comm: null, nis2: null });
}
const NC = {
  '01': { id: 'NC-2026-01', grade: 'Majeure', clause: 'ISO/IEC 27001:2022, 9.3 Revue de direction', title: 'Aucune revue de direction du SMSI', finding: 'Aucune revue de direction n\'a été tenue depuis le lancement du SMSI en janvier 2026. Les décisions sur la sécurité sont prises au fil de l\'eau en comité de direction, sans examen des éléments d\'entrée requis ni décisions tracées.', req: '9.3.1 à 9.3.3 : revue à intervalles planifiés, éléments d\'entrée a) à g), résultats conservés comme information documentée', due: '2027-01-15', by: 'Mme Duval, auditrice principale (organisme certificateur)' },
  '02': { id: 'NC-2026-02', grade: 'Mineure', clause: 'Annexe A, 8.8 Gestion des vulnérabilités techniques', title: 'Correctifs de sécurité non appliqués sur le serveur exposé srv-web01', finding: 'Le 14/12, apt et Lynis (PKGS-7392) signalent sur srv-web01 des mises à jour de sécurité OpenSSH et OpenSSL disponibles depuis plus de 30 jours. La politique de correctifs d\'Aurora fixe 15 jours pour les serveurs exposés à Internet.', req: 'A.8.8 et politique de gestion des correctifs PSSI-07 (15 jours pour les systèmes exposés)', due: '2027-01-15', by: 'Mme Duval, auditrice principale (organisme certificateur)' },
  '03': { id: 'NC-2026-03', grade: 'Mineure', clause: 'Annexe A, 5.18 Droits d\'accès', title: 'Comptes de prestataire actifs après la fin de mission', finding: 'Le compte s.martin (Ondalis, fin de mission le 31/08/2026) reste actif dans l\'AD et membre du groupe sudo sur srv-web01 ; le compte adm-ondalis est membre des Admins du domaine sans justification.', req: 'A.5.18 : retrait des droits à la fin de la relation ; revue périodique des accès privilégiés (A.8.2)', due: '2027-01-15', by: 'Mme Duval, auditrice principale (organisme certificateur)' },
};
const seedNC = (L, k) => { if (!L.ncs.some(n => n.id === NC[k].id)) L.ncs.push(Object.assign({ status: 'Ouverte', cause: '', correction: '', action: '', owner: '', ev: [] }, U.clone(NC[k]))); };

// ------------------------------------------------------------------ scripts de solution (commandes réelles)
const SOL2 = S(
  'oscap info /usr/share/xml/scap/ssg/content/ssg-debian12-ds.xml | grep -A1 -i anssi',
  'mkdir -p /srv/preuves/2026-12',
  'sudo oscap xccdf eval --profile anssi_bp28_intermediary --results-arf /srv/preuves/2026-12/arf-avant.xml --report /srv/preuves/2026-12/rapport-avant.html /usr/share/xml/scap/ssg/content/ssg-debian12-ds.xml | grep -c fail',
  'sudo sshd -T | grep -E \'permitrootlogin|maxauthtries|x11forwarding\'',
  'grep -v \'^#\' /etc/ssh/sshd_config.d/10-ondalis.conf',
  'sudo mv /etc/ssh/sshd_config.d/10-ondalis.conf /root/10-ondalis.conf.desactive',
  'sudo tee /etc/ssh/sshd_config.d/00-durcissement.conf <<\'EOF\'',
  '# Durcissement ANSSI-BP-028 (mesure A.8.9) - ticket CHG-2026-118',
  'PermitRootLogin no',
  'MaxAuthTries 4',
  'X11Forwarding no',
  'EOF',
  'sudo sshd -t && sudo systemctl reload ssh',
  'sudo sshd -T | grep -E \'permitrootlogin|maxauthtries\'',
  'printf \'kernel.dmesg_restrict = 1\\nkernel.kptr_restrict = 2\\n\' | sudo tee /etc/sysctl.d/60-anssi.conf',
  'sudo sysctl --system | grep -E \'dmesg|kptr\'',
  'stat -c \'%a %U:%G\' /etc/shadow',
  'sudo chmod 640 /etc/shadow',
  'dpkg -l telnet inetutils-telnet',
  'sudo apt-get purge -y telnet inetutils-telnet',
  'sudo oscap xccdf eval --profile anssi_bp28_intermediary --results-arf /srv/preuves/2026-12/arf-apres.xml --report /srv/preuves/2026-12/rapport-apres.html /usr/share/xml/scap/ssg/content/ssg-debian12-ds.xml > /dev/null',
  'grep -o \'<score[^>]*>[0-9.]*\' /srv/preuves/2026-12/arf-avant.xml /srv/preuves/2026-12/arf-apres.xml',
  'sha256sum /srv/preuves/2026-12/arf-apres.xml',
  'curl -sS -H "Authorization: Bearer $GRC_TOKEN" -F "file=@/srv/preuves/2026-12/arf-apres.xml" -F "controls=8.9" https://grc.aurora.local/api/v1/evidences');
const SOL3 = S(
  'mkdir -p /srv/preuves/2026-12',
  'sudo auditctl -l',
  'sudo tee /etc/audit/rules.d/50-conformite.rules <<\'EOF\'',
  '## Mesures A.8.15 et A.8.16 - traçabilité des identités et des actions privilégiées',
  '-w /etc/passwd -p wa -k identite',
  '-w /etc/shadow -p wa -k identite',
  '-w /etc/group -p wa -k identite',
  '-w /etc/sudoers -p wa -k actions_admin',
  '-w /etc/sudoers.d/ -p wa -k actions_admin',
  '-a always,exit -F arch=b64 -S execve -F euid=0 -F auid>=1000 -F auid!=unset -k commandes_root',
  'EOF',
  'sudo augenrules --check',
  'sudo augenrules --load',
  'sudo auditctl -l | wc -l',
  'sudo chage -M 365 quentin',
  'sudo ausearch -k identite -i | grep -E \'type=(PATH|SYSCALL)\'',
  'sudo aureport -k --summary',
  'journalctl --disk-usage',
  'sudo mkdir -p /etc/systemd/journald.conf.d',
  'printf \'[Journal]\\nStorage=persistent\\nMaxRetentionSec=1year\\nSystemMaxUse=4G\\n\' | sudo tee /etc/systemd/journald.conf.d/00-conformite.conf',
  'sudo systemctl restart systemd-journald',
  'journalctl -u systemd-journald -n 1',
  'chronyc tracking | grep -i leap',
  'echo \'server ntp.aurora.local iburst\' | sudo tee /etc/chrony/sources.d/aurora.sources',
  'sudo chronyc reload sources',
  'chronyc sources',
  'timedatectl | grep synchronized',
  'sudo auditctl -l > /srv/preuves/2026-12/regles-audit-srv-web01.txt',
  'curl -sS -H "Authorization: Bearer $GRC_TOKEN" -F "file=@/srv/preuves/2026-12/regles-audit-srv-web01.txt" -F "controls=8.15,8.16" https://grc.aurora.local/api/v1/evidences');
const SOL4 = S(
  'Get-ADDefaultDomainPasswordPolicy',
  'Set-ADDefaultDomainPasswordPolicy -Identity aurora.local -MinPasswordLength 12 -LockoutThreshold 10 -LockoutDuration 00:15:00 -LockoutObservationWindow 00:15:00',
  'Get-ADDefaultDomainPasswordPolicy | Out-File -FilePath C:\\Preuves\\politique-mdp.txt -Encoding utf8',
  'Invoke-Command -ComputerName LAP-THOMAS-02 -ScriptBlock { Get-BitLockerVolume -MountPoint C: }',
  'Invoke-Command -ComputerName LAP-THOMAS-02 -ScriptBlock { Enable-BitLocker -MountPoint C: -EncryptionMethod XtsAes256 -UsedSpaceOnly -TpmProtector -SkipHardwareTest }',
  'Invoke-Command -ComputerName LAP-THOMAS-02 -ScriptBlock { Add-BitLockerKeyProtector -MountPoint C: -RecoveryPasswordProtector }',
  'Invoke-Command -ComputerName LAP-THOMAS-02 -ScriptBlock { (Get-BitLockerVolume -MountPoint C:).KeyProtector }',
  'Invoke-Command -ComputerName LAP-THOMAS-02 -ScriptBlock { Backup-BitLockerKeyProtector -MountPoint C: -KeyProtectorId "{24841313-6568-456B-ADCA-25EFDE4AA66C}" }',
  'auditpol /get /category:*',
  'auditpol /set /subcategory:"Credential Validation" /success:enable /failure:enable',
  'auditpol /set /subcategory:"Kerberos Authentication Service" /success:enable /failure:enable',
  'auditpol /set /subcategory:"Kerberos Service Ticket Operations" /success:enable /failure:enable',
  'auditpol /set /subcategory:"User Account Management" /success:enable /failure:enable',
  'auditpol /set /subcategory:"Directory Service Changes" /success:enable',
  'auditpol /set /subcategory:"Process Creation" /success:enable',
  'wevtutil gl Security',
  'wevtutil sl Security /ms:1073741824',
  'auditpol /get /category:* /r > C:\\Preuves\\auditpol-SRV-AD01.csv',
  'Get-FileHash C:\\Preuves\\auditpol-SRV-AD01.csv',
  'curl.exe -sS -H "Authorization: Bearer $env:GRC_TOKEN" -F "file=@C:\\Preuves\\politique-mdp.txt" -F "controls=5.17,8.5" https://grc.aurora.local/api/v1/evidences',
  'curl.exe -sS -H "Authorization: Bearer $env:GRC_TOKEN" -F "file=@C:\\Preuves\\auditpol-SRV-AD01.csv" -F "controls=8.15" https://grc.aurora.local/api/v1/evidences');
const SOL6W = S(
  'getent group sudo',
  'sudo lastlog -u s.martin',
  'sudo chage -l s.martin',
  'sudo usermod -L s.martin',
  'sudo chage -E 0 s.martin',
  'sudo gpasswd -d s.martin sudo',
  'id s.martin',
  'sudo passwd -S s.martin');
const SOL6A = S(
  'Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly | Select-Object SamAccountName,LastLogonDate,Enabled',
  'Get-ADUser -Identity s.martin -Properties LastLogonDate,MemberOf',
  'Disable-ADAccount -Identity s.martin',
  'Get-ADGroupMember -Identity "Admins du domaine" | Select-Object SamAccountName',
  'Remove-ADGroupMember -Identity "Admins du domaine" -Members adm-ondalis -Confirm:$false',
  'Get-ADGroupMember -Identity "Admins du domaine" | Select-Object SamAccountName,distinguishedName | Export-Csv -Path C:\\Preuves\\admins-du-domaine.csv -NoTypeInformation -Encoding UTF8',
  'Get-Content C:\\Preuves\\admins-du-domaine.csv',
  'curl.exe -sS -H "Authorization: Bearer $env:GRC_TOKEN" -F "file=@C:\\Preuves\\admins-du-domaine.csv" -F "controls=5.18,8.2" -F "nc=NC-2026-03" https://grc.aurora.local/api/v1/evidences');
const SOL7 = S(
  'sudo ls -l /var/log/revente/',
  'grep -c partner-ticketplus /var/log/revente/api-partenaires.log',
  'grep -v \'ip=51.91.44.20\' /var/log/revente/api-partenaires.log | head -n 3',
  'grep members/export /var/log/revente/api-partenaires.log | grep -o \'rows=[0-9]*\' | cut -d= -f2 | awk \'{s+=$1} END {print s}\'',
  'grep payout-accounts /var/log/revente/api-partenaires.log | grep -o \'rows=[0-9]*\' | cut -d= -f2 | awk \'{s+=$1} END {print s}\'',
  'grep -o \'fields=[a-z_,]*\' /var/log/revente/api-partenaires.log | sort | uniq -c',
  'grep -c \'185.243.115.62\' /var/log/nginx/access.log',
  'mkdir -p /srv/preuves/2026-12',
  'grep 185.243.115.62 /var/log/revente/api-partenaires.log > /srv/preuves/2026-12/VIO-2026-01-extraction.log',
  'sha256sum /srv/preuves/2026-12/VIO-2026-01-extraction.log',
  'curl -sS -H "Authorization: Bearer $GRC_TOKEN" -F "file=@/srv/preuves/2026-12/VIO-2026-01-extraction.log" -F "controls=5.28,5.26" https://grc.aurora.local/api/v1/evidences');
const SOL8 = S(
  'apt list --upgradable',
  'sudo apt-get install --only-upgrade -y openssh-server openssh-client libssl3 openssl',
  'sudo sshd -T | grep permitrootlogin',
  'echo \'Accès réservé aux personnes autorisées par Aurora Sport. Toute connexion est journalisée.\' | sudo tee /etc/issue /etc/issue.net',
  'echo \'* hard core 0\' | sudo tee -a /etc/security/limits.conf',
  'echo \'fs.suid_dumpable = 0\' | sudo tee /etc/sysctl.d/61-coredump.conf',
  'sudo sysctl --system > /dev/null',
  'sudo lynis audit system | grep -E \'Hardening index|Warnings|Great\'',
  'sudo cp /var/log/lynis-report.dat /srv/preuves/2026-12/lynis-report-apres.dat',
  'sudo chmod 644 /srv/preuves/2026-12/lynis-report-apres.dat',
  'grep -E \'hardening_index|vulnerable_packages\' /srv/preuves/2026-12/lynis-report-apres.dat',
  'curl -sS -H "Authorization: Bearer $GRC_TOKEN" -F "file=@/srv/preuves/2026-12/lynis-report-apres.dat" -F "controls=8.8" -F "nc=NC-2026-02" https://grc.aurora.local/api/v1/evidences');

// ------------------------------------------------------------------ solutions console (mêmes opérations que l'interface)
function solve1(L) {
  CPL.act(L, 'nis2.qualify', { sector: 'fourn-num', size: 'grande' });
  CPL.act(L, 'nis2.register', { contact: 'Quentin L., responsable infrastructure — securite@aurora-sport.fr — 01 00 00 00 00', ranges: '203.0.113.0/26 (siège), 198.51.100.64/27 (stade), 192.0.2.32/28 (DMZ revente)', states: 'France' });
  [['siege', true, 'SI central, socle de tous les services'], ['stade', true, 'Billetterie, contrôle d\'accès et vidéoprotection'], ['boutique', true, 'Vente en ligne et caisses'], ['revente', true, 'Place de marché en ligne, activité NIS2'], ['resto', false, 'Exploité par Saveurs & Tribunes sur son propre réseau et ses caisses ; interface : lien internet du stade (VLAN isolé)']].forEach(([id, i, j]) => CPL.act(L, 'scope.site', { id, in: i, just: j }));
  CPL.act(L, 'scope.statement', { text: 'Le SMSI d\'Aurora Sport SAS couvre le SI du siège, la billetterie et le contrôle d\'accès du stade, la boutique et la plateforme Aurora Revente (AWS eu-west-3). Le restaurant du stade, exploité par Saveurs & Tribunes sur son propre réseau, est exclu ; son interface est le lien internet du stade.' });
  CPL.act(L, 'scope.approve', { by: 'Direction générale' });
  [['A-01', 'Direction commerciale', 3, 4, 4, 4], ['A-02', 'Direction billetterie', 4, 4, 3, 3], ['A-09', 'DSI (Karim)', 3, 4, 3, 3], ['A-11', 'Direction commerciale', 2, 3, 4, 3]].forEach(([id, owner, D, I, C, P]) => CPL.act(L, 'asset.update', { id, owner, D, I, C, P }));
}
function solve5(L) {
  CPL.act(L, 'soa.set', { id: '5.23', app: true, just: 'Retenue : Microsoft 365 (Entra ID, Exchange Online) et AWS eu-west-3 pour Aurora Revente.', status: 'Partielle' });
  CPL.act(L, 'soa.set', { id: '8.30', app: true, just: 'Retenue : Aurora Revente est développée et maintenue par Ondalis (développement externalisé).', status: 'Partielle' });
  CPL.act(L, 'soa.set', { id: '8.4', app: true, just: 'Retenue : le code source d\'Aurora Revente appartient à Aurora et est hébergé sur le dépôt d\'Ondalis.', status: 'Planifiée' });
  CPL.act(L, 'plan.add', { title: 'Second facteur et délai de 72 h avant tout changement d\'IBAN vendeur, avec notification', risk: 'R-07', ctl: '8.5', owner: 'Direction commerciale', due: '2027-02-28', status: 'À lancer' });
  CPL.act(L, 'risk.accept', { id: 'R-01', by: 'DSI (Karim)', note: 'Sauvegardes hors ligne testées, comptes à privilèges cloisonnés' });
  CPL.act(L, 'risk.accept', { id: 'R-05', by: 'Responsable infrastructure', note: 'Journaux centralisés sur log01' });
  CPL.act(L, 'risk.accept', { id: 'R-06', by: 'Responsable infrastructure', note: 'Durcissement mesuré trimestriellement' });
  CPL.act(L, 'ropa.update', { id: 'T-03', transfer: CPL.TRANSFERS[1] });
  CPL.act(L, 'ropa.update', { id: 'T-06', dur: '12 mois' });
  const id = CPL.act(L, 'dpia.create', { ropa: 'T-05', crit: ['sens', 'large', 'vuln', 'innov', 'surv'] });
  CPL.act(L, 'dpia.update', { id, nec: 'Objectif : fluidifier l\'entrée des abonnés. Une alternative sans biométrie existe (carte d\'abonné NFC, QR code nominatif) et atteint le même but : la reconnaissance faciale n\'est pas nécessaire.', risks: [{ k: 'acces', g: 'Maximale', v: 'Importante' }, { k: 'modif', g: 'Importante', v: 'Limitée' }, { k: 'dispa', g: 'Limitée', v: 'Limitée' }], measures: 'Gabarits sur support détenu par l\'abonné, consentement explicite séparé, alternative sans biométrie, chiffrement, effacement en fin d\'abonnement.', dpo: 'Avis défavorable en l\'état : mineurs concernés, risque résiduel élevé sur l\'accès illégitime aux gabarits, alternative moins intrusive disponible.', decision: CPL.DPIA_DECISIONS[3] });
}
function solve7(L) {
  CPL.replay(L, W, SOL7);
  const b = L.breaches[0];
  CPL.act(L, 'breach.update', { id: b.id, aware: L.now });
  CPL.act(L, 'breach.update', { id: b.id, nature: ['conf'], count: 18412, cats: ['id', 'coord', 'iban'], risk: 'Risque élevé', persons: 'Hameçonnage ciblé des membres ; fraude au virement et usurpation pour les 2 140 vendeurs dont l\'IBAN a fuité.' });
  CPL.act(L, 'breach.nis2', { id: b.id, step: 'early' });
  CPL.act(L, 'breach.cnil', { id: b.id, content: { nature: 'Accès non autorisé par une clé d\'API partenaire : 18 412 membres (identité, coordonnées, date de naissance) dont 2 140 vendeurs (IBAN).', dpo: 'DPO d\'Aurora Sport — dpo@aurora-sport.fr', csq: 'Hameçonnage ciblé, fraude au virement, usurpation d\'identité.', mes: 'Clé révoquée, API restreinte, rotation des secrets partenaires, information des personnes, surveillance renforcée des changements d\'IBAN.' } });
  CPL.act(L, 'breach.persons', { id: b.id, target: 'Les 18 412 membres concernés (dont les 2 140 vendeurs)', channel: 'Courriel individuel et message dans l\'espace membre' });
  CPL.act(L, 'breach.nis2', { id: b.id, step: 'notif' });
}
const RD_DEC = 'Budget 2027 : correctifs sous 15 jours et scans mensuels ; revue des accès prestataires chaque trimestre ; prochaine revue de direction en juin 2027 ; objectifs SMSI 2027 validés.';
function solve8(L) {
  CPL.replay(L, W, SOL8);
  CPL.act(L, 'nc.update', { id: 'NC-2026-02', cause: 'Aucun processus ne déclenchait les correctifs des serveurs exposés : les mises à jour dépendaient d\'une action manuelle non planifiée.', correction: 'OpenSSH et OpenSSL mis à jour le 16/12, durcissement vérifié (sshd -T).', action: 'Mises à jour de sécurité hebdomadaires planifiées, alerte sur apt list --upgradable dans la supervision, indicateur mensuel suivi en revue.', owner: 'Responsable infrastructure', due: '2027-01-31' });
  CPL.act(L, 'nc.update', { id: 'NC-2026-02', status: 'Soumise à l\'auditeur' });
  const rd = CPL.act(L, 'review.record', { inputs: ['a', 'b', 'c', 'd', 'e', 'f', 'g'], decisions: RD_DEC, by: 'Direction générale' });
  const e = CPL.evidenceAdd(L, { name: `CR-${rd}.pdf`, host: 'GED', path: `GED/Direction/CR-${rd}.pdf`, sha256: U.sha256(rd + RD_DEC), controls: ['5.4', '5.35'], size: 154211 });
  CPL.act(L, 'nc.link', { id: 'NC-2026-01', ev: e.id });
  CPL.act(L, 'nc.update', { id: 'NC-2026-01', cause: 'La revue de direction n\'était inscrite dans aucun calendrier et aucun rôle n\'était chargé de préparer ses éléments d\'entrée.', correction: 'Revue de direction tenue le 16/12 avec les sept éléments d\'entrée et des décisions tracées.', action: 'Revue semestrielle inscrite au calendrier du comité de direction, dossier préparé par le RSSI selon un modèle couvrant 9.3.2 a) à g).', owner: 'Direction générale', due: '2027-06-30' });
  CPL.act(L, 'nc.update', { id: 'NC-2026-01', status: 'Soumise à l\'auditeur' });
  ['d', 'f'].forEach(k => { if (L.nis2.measures[k] === 'À lancer') CPL.act(L, 'nis2.measure', { id: k, status: 'Partielle' }); });
  CPL.act(L, 'nis2.approve', { by: 'Direction générale' });
  CPL.act(L, 'nis2.training', { date: '2027-01-20' });
}
const RD_ALL = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

// ------------------------------------------------------------------ définition des missions
const lab = (n, o) => Object.assign({ id: 'compliance-' + n, n, consoles: ['grc'] }, o);
G.LABS = [
lab(1, {
  title: 'Qualifier Aurora et cadrer le SMSI', level: 'Fondation', mins: 25, routers: {}, firstWindow: 'c:grc', route: 'nis2',
  brief: '<p>Karim lance le chantier de conformité. Avant toute mesure technique, deux questions : <b>Aurora est-elle concernée par NIS2, et à quel titre ?</b> et <b>sur quoi porte le SMSI ?</b></p><ul><li>Qualifie Aurora au regard de l\'article 3 de la directive (secteur × taille) et enregistre-la.</li><li>Fixe le domaine d\'application : quatre périmètres à inclure, un à exclure avec justification et interface.</li><li>Fais approuver l\'énoncé par la direction.</li><li>Désigne un propriétaire et cote les besoins DICP des quatre « joyaux » sans propriétaire.</li></ul><p class="cp-help">Indices : effectif 412, chiffre d\'affaires 61,4 M€. La billetterie d\'un club n\'est pas un secteur NIS2 ; une place de marché en ligne, si.</p>',
  objectives: [
    { t: 'NIS2 : Aurora qualifiée « entité importante » (fournisseur numérique de l\'annexe II, grande entreprise)', c: L => L.nis2.sector === 'fourn-num' && L.nis2.size === 'grande' && L.nis2.status === 'Entité importante' },
    { t: 'Enregistrement transmis avec point de contact et plages d\'adresses IP (art. 3.4)', c: L => L.nis2.registered && len(L.nis2.contact, 10) && /\d+\.\d+\.\d+\.\d+/.test(L.nis2.ranges) },
    { t: 'Périmètre : siège, stade, boutique et revente inclus ; restaurant exclu avec justification', c: L => ['siege', 'stade', 'boutique', 'revente'].every(id => L.scope.sites.find(s => s.id === id).in === true) && (s => s.in === false && len(s.just, 20))(L.scope.sites.find(s => s.id === 'resto')) },
    { t: 'Énoncé du domaine d\'application rédigé et approuvé par la direction (4.3)', c: L => L.scope.approved && len(L.scope.statement, 60) },
    { t: 'Joyaux A-01, A-02, A-09 et A-11 : propriétaire désigné et besoins D, I, C, P cotés', c: L => ['A-01', 'A-02', 'A-09', 'A-11'].every(id => { const a = A.asset(L, id); return a.owner && a.D && a.I && a.C && a.P; }) },
  ],
  hints: ['Commence par <b>NIS2 › Qualification</b> : relis les activités d\'Aurora. Laquelle figure dans les annexes de la directive ?', 'Aurora Revente est une <b>place de marché en ligne</b> : annexe II, « fournisseurs numériques ». 412 salariés : grande entreprise. Annexe II + grande = entité importante (l\'annexe I serait nécessaire pour « essentielle »).', 'Dans <b>Domaine d\'application</b>, le restaurant est exploité par Saveurs & Tribunes sur son propre réseau : exclu, avec une justification qui nomme l\'interface (lien internet du stade). Rédige ensuite l\'énoncé (au moins une phrase complète) et soumets-le.', 'Dans <b>Actifs</b>, A-01, A-02, A-09 et A-11 n\'ont pas de propriétaire : désigne une fonction (Direction commerciale, Direction billetterie, DSI) et cote chaque besoin de 1 à 4.'],
  solutionSteps: ['NIS2 › Qualification : secteur « Fournisseurs numériques — places de marché en ligne… » (annexe II), catégorie « Grande entreprise », Évaluer → Entité importante.', 'NIS2 › Enregistrement : point de contact, plages IP publiques (siège, stade, DMZ), États membres « France », Transmettre.', 'Domaine d\'application : inclure siège, stade, boutique, revente ; exclure le restaurant avec sa justification et son interface ; enregistrer.', 'Rédiger l\'énoncé (activités, sites, exclusion et interface), puis le soumettre à l\'approbation de la direction.', 'Actifs : A-01 et A-11 → Direction commerciale, A-02 → Direction billetterie, A-09 → DSI (Karim) ; coter D, I, C, P de 1 à 4.'],
  solve: L => solve1(L),
}),
lab(2, {
  title: 'Mesurer et prouver le durcissement de srv-web01', level: 'Fondation', mins: 30, routers: { [W]: {} }, firstWindow: 't:' + W,
  brief: '<p>L\'action PT-03 du plan de traitement attend une <b>mesure</b> du durcissement du serveur exposé de la revente, pas une déclaration. Le référentiel retenu : le guide <b>ANSSI-BP-028</b>, profil <code>intermediary</code>, tel que codé dans le contenu SCAP de Debian 12.</p><ul><li>Fais un premier scan OpenSCAP <b>avant</b> toute correction : c\'est ton point de référence.</li><li>Corrige ce qui est en échec sur SSH, le noyau, <code>/etc/shadow</code> et les paquets inutiles — attention, un fragment Ondalis impose <code>PermitRootLogin yes</code>.</li><li>Rescanne, compare les scores, puis dépose le rapport ARF du second scan dans la GRC, lié à la mesure 8.9.</li></ul>',
  objectives: [
    { t: 'Scan de référence ANSSI-BP-028 (intermediary) réalisé avant correction, résultats ARF conservés', c: L => { const s = L.h[W].scans[0]; return !!s && s.profile === PROFILE && !!s.arf && A.ruleRes(s, 'sshd_disable_root_login') === 'fail'; } },
    { t: 'Démon SSH rechargé : connexion root interdite, 4 tentatives maximum, X11 désactivé', c: L => { const e = A.eff(L, W) || {}; return e.permitrootlogin === 'no' && +e.maxauthtries <= 4 && e.x11forwarding === 'no'; } },
    { t: 'Noyau : dmesg_restrict et kptr_restrict actifs et persistants', c: L => rule(L, 'sysctl_kernel_dmesg_restrict') === 'pass' && rule(L, 'sysctl_kernel_kptr_restrict') === 'pass' },
    { t: '/etc/shadow en 640 root:shadow et clients telnet supprimés', c: L => rule(L, 'file_permissions_etc_shadow') === 'pass' && rule(L, 'package_telnet_removed') === 'pass' },
    { t: 'Nouveau scan : les six règles ciblées passent et le score progresse', c: L => { const sc = L.h[W].scans.filter(s => s.profile === PROFILE); const last = sc[sc.length - 1]; return sc.length >= 2 && CPL.M2_TARGETS.every(id => last.res.find(r => r.id === id).result === 'pass') && last.score > sc[0].score; } },
    { t: 'Rapport ARF du dernier scan déposé dans la GRC, intègre et lié à la mesure 8.9', c: L => { const last = A.scan(L, W, 'anssi_bp28_intermediary'); return !!last && !!last.arf && evOk(L, '8.9', e => e.host === W && e.path === last.arf).length > 0; } },
  ],
  hints: ['<code>oscap info /usr/share/xml/scap/ssg/content/ssg-debian12-ds.xml</code> liste les profils. Le scan se lance avec <code>oscap xccdf eval --profile …</code> ; garde les résultats avec <code>--results-arf</code> et <code>--report</code> dans <code>/srv/preuves/2026-12/</code>.', 'Pour SSH, regarde ce que le démon applique vraiment : <code>sudo sshd -T</code>. La directive <code>Include</code> est en tête de <code>sshd_config</code> et <b>la première valeur lue l\'emporte</b> : le fragment <code>10-ondalis.conf</code> gagne contre toute ligne du fichier principal.', 'Neutralise le fragment Ondalis (déplace-le hors de <code>sshd_config.d</code>), crée <code>00-durcissement.conf</code> avec <code>sudo tee</code>, vérifie avec <code>sudo sshd -t</code> puis <code>sudo systemctl reload ssh</code>. Pour le noyau : un fichier dans <code>/etc/sysctl.d/</code> puis <code>sudo sysctl --system</code>.', '<code>sudo chmod 640 /etc/shadow</code>, <code>sudo apt-get purge -y telnet inetutils-telnet</code>, second scan avec un autre nom de fichier ARF, puis : <code>curl -sS -H "Authorization: Bearer $GRC_TOKEN" -F "file=@/srv/preuves/2026-12/arf-apres.xml" -F "controls=8.9" https://grc.aurora.local/api/v1/evidences</code>.'],
  solution: { [W]: SOL2 },
}),
lab(3, {
  title: 'Traçabilité : journaux d\'audit, rétention et horloge', level: 'Intermédiaire', mins: 30, routers: { [W]: {} }, firstWindow: 't:' + W,
  brief: '<p>Le risque R-05 (« altération des journaux empêchant l\'enquête ») et les mesures 8.15, 8.16 et 8.17 exigent que srv-web01 sache dire <b>qui a modifié quoi, et quand</b>. Aujourd\'hui : auditd tourne sans aucune règle, le journal systemd est volatil (perdu au redémarrage) et l\'horloge n\'est pas synchronisée — le pare-feu bloque le NTP public.</p><ul><li>Règles d\'audit <b>persistantes</b> (fichier dans <code>rules.d</code>, chargé) sur les identités, sudoers et les commandes exécutées en root.</li><li>Prouve qu\'une modification d\'identité laisse une trace retrouvable.</li><li>Journal systemd persistant, conservé un an. Horloge synchronisée sur <code>ntp.aurora.local</code>.</li><li>Dépose l\'export des règles actives dans la GRC.</li></ul>',
  objectives: [
    { t: 'Règles persistantes et chargées : /etc/passwd, /etc/shadow et /etc/sudoers surveillés en écriture', c: L => ['/etc/passwd', '/etc/shadow', '/etc/sudoers'].every(p => CPL.auditHasWatch(L, W, p, 'wa') && CPL.auditPersistent(L, W, r => r.type === 'watch' && r.path === p && /w/.test(r.perm))) },
    { t: 'Commandes exécutées en root par un utilisateur tracées (execve, euid=0, persistant)', c: L => CPL.auditHasExecRoot(L, W) && CPL.auditPersistent(L, W, r => r.type === 'syscall' && r.sc.includes('execve') && r.fields.includes('euid=0')) },
    { t: 'Trace vérifiée : une modification de /etc/shadow retrouvée avec ausearch par sa clé', c: L => { const ks = L.h[W].auditEvents.filter(e => e.path === '/etc/shadow').map(e => e.key); return L.ev.some(e => e.k === 'ausearch' && e.n > 0 && ks.includes(e.key)); } },
    { t: 'Journal systemd persistant, rétention d\'un an au moins (service redémarré)', c: L => { const j = L.h[W].journald; return j.storage === 'persistent' && CPL.parseRetention(j.maxRet) >= 365; } },
    { t: 'Horloge synchronisée sur ntp.aurora.local', c: L => L.h[W].chronyRun.synced && L.h[W].chronyRun.src === 'ntp.aurora.local' },
    { t: 'Export des règles d\'audit actives déposé dans la GRC, intègre et lié à 8.15', c: L => evOk(L, '8.15', e => e.host === W && fileHas(L, e, /-w \/etc\/shadow/)).length > 0 },
  ],
  hints: ['État des lieux : <code>sudo auditctl -l</code>, <code>journalctl --disk-usage</code>, <code>chronyc tracking</code>. Note que <code>systemctl restart auditd</code> est refusé : auditd se pilote par <code>augenrules</code>.', 'Écris tes règles dans <code>/etc/audit/rules.d/50-conformite.rules</code> (heredoc avec <code>sudo tee</code>), au format <code>-w /etc/shadow -p wa -k identite</code> ; pour les commandes root : <code>-a always,exit -F arch=b64 -S execve -F euid=0 -F auid>=1000 -F auid!=unset -k commandes_root</code>. Charge avec <code>sudo augenrules --load</code>.', 'Provoque une modification légitime (par exemple <code>sudo chage -M 365 quentin</code>), puis <code>sudo ausearch -k identite -i</code>. Pour journald : un fichier dans <code>/etc/systemd/journald.conf.d/</code> avec <code>Storage=persistent</code> et <code>MaxRetentionSec=1year</code>, puis redémarre <code>systemd-journald</code>.', 'Chrony lit <code>/etc/chrony/sources.d/*.sources</code> : <code>echo \'server ntp.aurora.local iburst\' | sudo tee /etc/chrony/sources.d/aurora.sources</code> puis <code>sudo chronyc reload sources</code>. Enfin <code>sudo auditctl -l > /srv/preuves/2026-12/regles-audit.txt</code> et dépôt avec curl (<code>controls=8.15</code>).'],
  solution: { [W]: SOL3 },
}),
lab(4, {
  title: 'Preuves Windows : mots de passe, BitLocker, stratégie d\'audit', level: 'Intermédiaire', mins: 30, routers: { [AD]: {} }, firstWindow: 't:' + AD,
  brief: '<p>L\'auditeur veut des <b>faits</b> sur le domaine <code>aurora.local</code>, collectés depuis <code>SRV-AD01</code> en PowerShell 5.1 :</p><ul><li>Politique de mots de passe du domaine : 8 caractères et aucun verrouillage. Cible : 12 caractères minimum, verrouillage après 10 échecs (référence de sécurité Microsoft), fenêtre de 15 minutes.</li><li>Le portable de Thomas, <code>LAP-THOMAS-02</code>, n\'est pas chiffré (risque R-04) : BitLocker XTS-AES 256 avec TPM et mot de passe de récupération, <b>sauvegardé dans l\'AD</b>.</li><li>Stratégie d\'audit avancée du contrôleur conforme au référentiel Aurora, journal Sécurité porté à 1 Gio.</li><li>Dépose les exports (politique, <code>auditpol /r</code>) dans la GRC.</li></ul>',
  objectives: [
    { t: 'Domaine : 12 caractères minimum et verrouillage activé (10 échecs au plus)', c: L => { const d = L.h[AD].domain; return d.MinPasswordLength >= 12 && d.LockoutThreshold >= 1 && d.LockoutThreshold <= 10; } },
    { t: 'LAP-THOMAS-02 chiffré en XTS-AES 256, protecteurs TPM et mot de passe de récupération', c: L => { const b = L.h[AD].computers['LAP-THOMAS-02'].bl; if (b.encAt != null && L.now - b.encAt >= 1) { b.status = 'FullyEncrypted'; b.pct = 100; b.prot = 'On'; b.encAt = null; } return b.status === 'FullyEncrypted' && b.prot === 'On' && /XtsAes256/i.test(b.method) && b.kp.includes('Tpm') && b.kp.includes('RecoveryPassword'); } },
    { t: 'Clé de récupération de LAP-THOMAS-02 sauvegardée dans l\'Active Directory', c: L => !!L.h[AD].escrow['LAP-THOMAS-02'] },
    { t: 'Stratégie d\'audit du contrôleur conforme au référentiel (10 sous-catégories)', c: L => Object.entries(CPL.AUDIT_BASELINE).every(([n, v]) => (L.h[AD].auditpol[n] & v) === v) },
    { t: 'Journal Sécurité de SRV-AD01 porté à 1 Gio au moins', c: L => L.h[AD].evtlog.Security.maxSize >= 1073741824 },
    { t: 'Preuves déposées : politique de mots de passe (5.17) et auditpol en CSV (8.15), intègres', c: L => evOk(L, '5.17', e => e.host === AD && fileHas(L, e, /MinPasswordLength\s*:\s*(1[2-9]|[2-9]\d)/)).length > 0 && evOk(L, '8.15', e => e.host === AD && fileHas(L, e, /Credential Validation,\{[^}]+\},Success and Failure/)).length > 0 },
  ],
  hints: ['<code>Get-ADDefaultDomainPasswordPolicy</code> montre l\'existant ; <code>Set-ADDefaultDomainPasswordPolicy -Identity aurora.local</code> accepte <code>-MinPasswordLength</code>, <code>-LockoutThreshold</code>, <code>-LockoutDuration</code> et <code>-LockoutObservationWindow</code> (la fenêtre ne peut pas dépasser la durée).', 'BitLocker se pilote à distance : <code>Invoke-Command -ComputerName LAP-THOMAS-02 -ScriptBlock { Get-BitLockerVolume -MountPoint C: }</code>. <code>Enable-BitLocker</code> prend un seul protecteur : active avec <code>-TpmProtector -SkipHardwareTest -UsedSpaceOnly -EncryptionMethod XtsAes256</code>, puis ajoute <code>Add-BitLockerKeyProtector -RecoveryPasswordProtector</code>.', 'La sauvegarde AD se fait par identifiant de protecteur : lis-le avec <code>(Get-BitLockerVolume -MountPoint C:).KeyProtector</code>, puis <code>Backup-BitLockerKeyProtector -MountPoint C: -KeyProtectorId "{…}"</code>. Ce n\'est pas le protecteur TPM qu\'on sauvegarde.', '<code>auditpol /get /category:*</code> puis <code>auditpol /set /subcategory:"Credential Validation" /success:enable /failure:enable</code> pour chaque écart ; <code>wevtutil sl Security /ms:1073741824</code>. Exports : <code>… | Out-File</code> et <code>auditpol /get /category:* /r > C:\\Preuves\\auditpol.csv</code>. Dépôt avec <b>curl.exe</b> (pas <code>curl</code>, alias d\'Invoke-WebRequest).'],
  solution: { [AD]: SOL4 },
}),
lab(5, {
  title: 'Déclaration d\'applicabilité, risques et registre RGPD', level: 'Intermédiaire', mins: 35, routers: {}, firstWindow: 'c:grc', route: 'soa',
  brief: '<p>Revue à blanc avant l\'audit d\'étape 2. L\'auditrice a annoncé qu\'elle confronterait <b>chaque exclusion de la DdA au contexte réel</b>, vérifierait que les risques au-dessus du seuil ont un traitement et que ceux en dessous sont acceptés par leur propriétaire. Côté RGPD, la DPO a signalé trois sujets.</p><ul><li>DdA : deux exclusions sont contredites par les faits (Aurora utilise Microsoft 365 et AWS ; Ondalis développe la revente) et une n\'a aucune justification.</li><li>R-07 (fraude au changement d\'IBAN) est à 12 pour un seuil de 6 : il lui faut une action.</li><li>R-01, R-05 et R-06 sont sous le seuil mais non acceptés.</li><li>Registre : transfert vers Mailrise non encadré (T-03), journaux conservés sans limite (T-06), projet de reconnaissance faciale (T-05) sans AIPD.</li></ul>',
  objectives: [
    { t: 'DdA : 5.23 (services en nuage) et 8.30 (développement externalisé) déclarées applicables', c: L => ['5.23', '8.30'].every(id => A.soa(L, id).app && A.soa(L, id).status !== 'Exclue') },
    { t: 'DdA : plus aucune exclusion sans justification', c: L => Object.values(L.soa).every(c => c.app || len(c.just, 20)) },
    { t: 'R-07 : action au plan de traitement avec mesure, responsable et échéance', c: L => L.plan.some(p => p.risk === 'R-07' && CPL.ctl(p.ctl) && p.owner && p.due) },
    { t: 'Risques résiduels sous le seuil acceptés par leur propriétaire (R-01, R-05, R-06)', c: L => ['R-01', 'R-05', 'R-06'].every(id => { const r = A.risk(L, id); return r.acc && r.acc.by === r.owner; }) },
    { t: 'Registre : transfert Mailrise encadré (T-03) et journaux de sécurité conservés 1 an au plus (T-06)', c: L => /Data Privacy|Clauses contractuelles/.test(A.ropa(L, 'T-03').transfer) && ['30 jours', '90 jours', '6 mois', '12 mois'].includes(A.ropa(L, 'T-06').dur) },
    { t: 'AIPD de T-05 : au moins deux critères du CEPD, nécessité argumentée, trois risques évalués', c: L => { const d = L.dpias.find(x => x.ropa === 'T-05'); return !!d && d.crit.length >= 2 && d.crit.includes('sens') && len(d.nec, 40) && (d.risks || []).filter(r => r.g && r.v).length === 3; } },
    { t: 'Avis du DPO recueilli et décision tirant les conséquences d\'un risque élevé', c: L => { const d = L.dpias.find(x => x.ropa === 'T-05'); return !!d && len(d.dpo, 20) && [CPL.DPIA_DECISIONS[2], CPL.DPIA_DECISIONS[3]].includes(d.decision); } },
  ],
  hints: ['Dans la <b>Déclaration d\'applicabilité</b>, coche « Exclusions seulement » : trois lignes. Pour 5.23 et 8.30, le contexte (Microsoft 365, AWS, Ondalis) contredit la justification : passe-les en applicable avec une vraie justification.', 'Ouvre <b>R-07</b> dans le registre des risques : ajoute une action au plan (mesure 8.5, responsable, échéance). Pour R-01, R-05 et R-06, l\'acceptation n\'est valable que si elle est faite par le <b>propriétaire du risque</b> indiqué sur la fiche.', 'Registre RGPD : Mailrise a transmis sa certification au Data Privacy Framework ; la CNIL recommande 6 mois à 1 an pour des journaux de sécurité. Sur T-05, ouvre l\'AIPD depuis la fiche du traitement.', 'Dans l\'AIPD : données biométriques, grande échelle, mineurs, technologie innovante, surveillance : au moins deux critères. Évalue les trois risques ; si l\'accès illégitime reste important ou maximal, la décision est la consultation préalable de la CNIL ou l\'abandon au profit d\'une alternative — après l\'avis du DPO.'],
  solutionSteps: ['DdA › 5.23 : applicable, justification « Microsoft 365 et AWS eu-west-3 », statut Partielle. 8.30 : applicable (Ondalis développe Aurora Revente). 8.4 : applicable ou exclusion justifiée.', 'Risques › R-07 : ajouter au plan « second facteur et délai avant changement d\'IBAN », mesure 8.5, Direction commerciale, échéance.', 'R-01 : accepté par DSI (Karim) ; R-05 et R-06 : acceptés par Responsable infrastructure.', 'Registre › T-03 : transfert « Data Privacy Framework » ; T-06 : conservation « 12 mois ».', 'T-05 › Ouvrir une AIPD : cocher les critères, argumenter la nécessité, évaluer les trois risques, mesures, avis du DPO, décision « Abandon au profit d\'une alternative sans biométrie ».'],
  solve: L => solve5(L),
}),
lab(6, {
  title: 'Revue des accès des prestataires', level: 'Intermédiaire', mins: 25, routers: { [W]: {}, [AD]: {} }, solOrder: [W, AD], firstWindow: 't:' + W,
  setup: L => seedNC(L, '03'),
  brief: '<p>Non-conformité <b>NC-2026-03</b> (mesure 5.18) : Sacha Martin, consultant Ondalis, a quitté sa mission le 31 août ; ses comptes sont toujours actifs, et le compte <code>adm-ondalis</code> est membre des Admins du domaine « au cas où ».</p><ul><li>Sur <code>srv-web01</code> : verrouille et expire <code>s.martin</code>, retire-le du groupe <code>sudo</code>. On ne supprime pas : la traçabilité doit survivre au départ.</li><li>Sur <code>SRV-AD01</code> : recherche les comptes inactifs depuis 90 jours, désactive <code>s.martin</code>, retire <code>adm-ondalis</code> des Admins du domaine.</li><li>Exporte la liste des Admins du domaine <b>après</b> correction et dépose-la, liée à la NC.</li></ul>',
  objectives: [
    { t: 'srv-web01 : s.martin verrouillé et compte expiré', c: L => { const p = shadow(L, 's.martin'); return String(p[1] || '').startsWith('!') && p[7] !== '' && p[7] != null && +p[7] <= CPL.shadowToday(L); } },
    { t: 'srv-web01 : s.martin retiré du groupe sudo', c: L => { const g = (L.h[W].fs['/etc/group'].c.split('\n').find(l => l.startsWith('sudo:')) || '').split(':')[3] || ''; return !g.split(',').includes('s.martin') && g.split(',').includes('quentin'); } },
    { t: 'AD : s.martin désactivé et adm-ondalis retiré des Admins du domaine', c: L => { const d = L.h[AD]; return !d.users.find(u => u.sam === 's.martin').enabled && !d.groups['Admins du domaine'].includes('adm-ondalis'); } },
    { t: 'Comptes inactifs depuis 90 jours recherchés dans l\'AD', c: L => L.ev.some(e => e.k === 'inactive' && e.days >= 90) },
    { t: 'Liste des Admins du domaine après correction déposée, intègre, liée à 5.18 et à NC-2026-03', c: L => { const n = A.nc(L, 'NC-2026-03'); return evOk(L, '5.18', e => e.host === AD && fileHas(L, e, /adm-ql01/) && !fileHas(L, e, /adm-ondalis/) && (n.ev || []).includes(e.id)).length > 0; } },
  ],
  hints: ['Sur srv-web01 : <code>getent group sudo</code>, <code>sudo lastlog -u s.martin</code> et <code>sudo chage -l s.martin</code> pour constater. Le verrouillage (<code>usermod -L</code>) n\'empêche pas une connexion par clé SSH : l\'expiration du compte (<code>chage -E 0</code>), si.', '<code>sudo gpasswd -d s.martin sudo</code> retire l\'appartenance au groupe. Vérifie avec <code>id s.martin</code>.', 'Sur SRV-AD01 : <code>Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly</code>, puis <code>Disable-ADAccount</code> et <code>Remove-ADGroupMember -Identity "Admins du domaine" -Members adm-ondalis</code> (ajoute <code>-Confirm:$false</code> ou réponds Y).', 'Export : <code>Get-ADGroupMember -Identity "Admins du domaine" | Select-Object SamAccountName,distinguishedName | Export-Csv -Path C:\\Preuves\\admins-du-domaine.csv -NoTypeInformation -Encoding UTF8</code>, puis <code>curl.exe</code> avec <code>-F "controls=5.18,8.2" -F "nc=NC-2026-03"</code>.'],
  solution: { [W]: SOL6W, [AD]: SOL6A },
}),
lab(7, {
  title: 'Violation de données : 72 heures', level: 'Avancé', mins: 40, routers: { [W]: {} }, firstWindow: 'c:grc', route: 'breach/VIO-2026-01',
  setup: L => seedBreach(L),
  brief: '<p>16 décembre, 8 h 55. Le SOC d\'Ondalis signale un volume d\'export anormal sur l\'API partenaire d\'<b>Aurora Revente</b>, depuis une adresse jamais vue. Aurora est responsable de traitement (RGPD) et entité importante (NIS2) : deux horloges vont démarrer.</p><ul><li>Établis les faits dans les journaux de srv-web01 : volume exact de personnes, catégories de données, preuve conservée avec son empreinte.</li><li>Horodate la prise de connaissance au bon moment, qualifie la violation et le niveau de risque.</li><li>Notifie la CNIL (art. 33), informe les personnes si le risque est élevé (art. 34), et transmets au CSIRT l\'alerte précoce (24 h) puis la notification (72 h) au titre de NIS2.</li></ul>',
  objectives: [
    { t: 'Prise de connaissance horodatée après l\'alerte du SOC, une fois les faits établis', c: L => { const b = A.breach(L); return !!b && b.aware != null && b.aware >= b.alertAt; } },
    { t: 'Qualification établie par les journaux : 18 412 personnes ; identité, coordonnées et IBAN ; perte de confidentialité', c: L => { const b = A.breach(L); return !!b && b.count === 18412 && ['id', 'coord', 'iban'].every(k => b.cats.includes(k)) && !b.cats.includes('mdp') && b.nature.includes('conf'); } },
    { t: 'Extrait des journaux conservé comme preuve (5.28), intègre', c: L => evOk(L, '5.28', e => e.host === W && fileHas(L, e, /partner-ticketplus/)).length > 0 },
    { t: 'Notification à la CNIL complète, transmise dans les 72 heures', c: L => { const b = A.breach(L); return !!b && !!b.cnil && b.cnil.at <= b.aware + 4320; } },
    { t: 'Risque élevé retenu et personnes concernées informées, vendeurs compris (art. 34)', c: L => { const b = A.breach(L); return !!b && b.risk === 'Risque élevé' && !!b.comm && /vendeurs/.test(b.comm.target); } },
    { t: 'NIS2 : alerte précoce sous 24 h, puis notification d\'incident sous 72 h', c: L => { const b = A.breach(L); const n = (b && b.nis2) || {}; return !!b && n.earlyAt != null && n.earlyAt <= b.aware + 1440 && n.notifAt != null && n.notifAt <= b.aware + 4320; } },
  ],
  hints: ['Commence par le terminal : <code>sudo ls -l /var/log/revente/</code>. Le journal de l\'API partenaire indique, pour chaque appel, l\'adresse, l\'endpoint, le nombre de lignes (<code>rows=</code>) et les champs exportés (<code>fields=</code>).', 'Additionne les lignes exportées : <code>grep members/export … | grep -o \'rows=[0-9]*\' | cut -d= -f2 | awk \'{s+=$1} END {print s}\'</code>. Même chose pour <code>payout-accounts</code>. Les champs disent quelles catégories ont fuité (les IBAN sont dans l\'export des vendeurs).', 'Conserve l\'extrait (<code>grep 185.243.115.62 … > /srv/preuves/2026-12/VIO-2026-01-extraction.log</code>), dépose-le avec curl et <code>controls=5.28</code>. Ensuite, dans la fiche violation, horodate la prise de connaissance : c\'est maintenant que tu as une certitude raisonnable, pas le 14 au matin.', 'IBAN + identité + coordonnées : risque élevé (hameçonnage, fraude au virement), donc communication aux personnes. Remplis les quatre rubriques de l\'article 33.3, puis transmets l\'alerte précoce et la notification NIS2 depuis l\'onglet Incidents.'],
  solution: { [W]: SOL7 },
  solutionSteps: ['Terminal : mesurer l\'extraction dans /var/log/revente/api-partenaires.log (18 412 membres, 2 140 comptes de versement, champs exportés), conserver l\'extrait et le déposer (5.28).', 'Fiche VIO-2026-01 : confirmer la violation (horodatage de la prise de connaissance).', 'Qualification : perte de confidentialité, 18 412 personnes, identité + coordonnées + IBAN, risque élevé, conséquences.', 'NIS2 › Incidents : alerte précoce.', 'Notification CNIL : nature, contact DPO, conséquences, mesures. Communication aux personnes : les 18 412 membres (dont les vendeurs).', 'NIS2 › Incidents : notification d\'incident (72 h).'],
  solve: L => solve7(L),
}),
lab(8, {
  title: 'Audit d\'étape 2 : lever les non-conformités', level: 'Avancé', mins: 45, routers: { [W]: {} }, firstWindow: 'c:grc', route: 'ncs',
  setup: L => { seedNC(L, '01'); seedNC(L, '02'); seedNC(L, '03'); CPL.replay(L, W, SOL2); CPL.replay(L, W, SOL3); CPL.replay(L, AD, SOL4); CPL.replay(L, W, SOL6W); CPL.replay(L, AD, SOL6A); L.ncs.find(n => n.id === 'NC-2026-03').status = 'Soumise à l\'auditeur'; },
  brief: '<p>Fin de l\'audit de certification, étape 2. Le durcissement, la journalisation, BitLocker et les accès prestataires sont réglés. Restent deux non-conformités et une remarque de l\'auditrice sur la gouvernance NIS2 — la décision de certification attend tes réponses.</p><ul><li><b>NC-2026-02</b> (mineure, 8.8) : correctifs OpenSSH/OpenSSL en retard sur srv-web01. Corrige sans casser le durcissement, remonte l\'indice Lynis à 64 au moins (bannières légales, vidages mémoire), dépose le rapport Lynis lié à la NC, puis soumets une vraie analyse de cause.</li><li><b>NC-2026-01</b> (majeure, 9.3) : aucune revue de direction. Tiens-la avec les sept éléments d\'entrée, lie son compte rendu à la NC et soumets-la.</li><li><b>NIS2 art. 20</b> : faire approuver les mesures par la direction et planifier la formation des dirigeants.</li></ul>',
  objectives: [
    { t: 'srv-web01 : correctifs OpenSSH et OpenSSL appliqués, connexion root toujours interdite', c: L => { const h = L.h[W]; return !['openssh-server', 'openssh-client', 'libssl3', 'openssl'].some(p => h.upg[p]) && (h.sshdRun || {}).permitrootlogin === 'no'; } },
    { t: 'Lynis lancé en root après correction : aucune alerte et indice de durcissement ≥ 64', c: L => { const r = L.h[W].lynis.filter(x => x.root); const last = r[r.length - 1]; return !!last && last.idx >= 64 && last.ok.every(([, v]) => v); } },
    { t: 'Rapport Lynis déposé, intègre, lié à 8.8 et à NC-2026-02', c: L => { const n = A.nc(L, 'NC-2026-02'); return !!n && evOk(L, '8.8', e => e.host === W && fileHas(L, e, /vulnerable_packages_found=0/) && (n.ev || []).includes(e.id)).length > 0; } },
    { t: 'NC-2026-02 soumise avec cause racine et action corrective', c: L => { const n = A.nc(L, 'NC-2026-02'); return !!n && n.status === 'Soumise à l\'auditeur' && len(n.cause, 30) && len(n.action, 30); } },
    { t: 'Revue de direction tenue (sept éléments d\'entrée, décisions) et NC-2026-01 soumise avec son compte rendu', c: L => { const n = A.nc(L, 'NC-2026-01'); const rv = L.reviews.find(r => RD_ALL.every(k => r.inputs.includes(k)) && len(r.decisions, 40)); return !!rv && !!n && n.status === 'Soumise à l\'auditeur' && (n.ev || []).some(id => (L.evidence.find(e => e.id === id) || {}).name === `CR-${rv.id}.pdf`) && len(n.cause, 30) && len(n.action, 30); } },
    { t: 'NIS2 art. 20 : mesures approuvées par la direction et formation des dirigeants planifiée', c: L => L.nis2.approval && L.nis2.training },
  ],
  hints: ['Terminal : <code>apt list --upgradable</code>, puis <code>sudo apt-get install --only-upgrade -y</code> sur les quatre paquets. Vérifie ensuite avec <code>sudo sshd -T</code> que la mise à jour n\'a pas ramené <code>PermitRootLogin</code>.', '<code>sudo lynis audit system</code> te donne l\'indice et les suggestions : BANN-7126 et BANN-7130 (texte légal dans <code>/etc/issue</code> et <code>/etc/issue.net</code>), KRNL-5820 (<code>* hard core 0</code> dans <code>limits.conf</code> et <code>fs.suid_dumpable = 0</code> persistant).', 'Le rapport <code>/var/log/lynis-report.dat</code> n\'est lisible que par root : copie-le dans <code>/srv/preuves/2026-12/</code> avec des droits de lecture, puis dépose-le avec <code>-F "controls=8.8" -F "nc=NC-2026-02"</code>.', 'Console : une cause racine dit quel <b>processus</b> a manqué. Pour la NC majeure, enregistre la revue (les sept éléments a à g et des décisions), lie le compte rendu déposé à NC-2026-01 et soumets. NIS2 › Gouvernance : donne un statut aux mesures 21.2.d et f avant l\'approbation, puis planifie la formation.'],
  solution: { [W]: SOL8 },
  solutionSteps: ['Terminal srv-web01 : mises à jour de sécurité, vérification de sshd, bannières légales, limits.conf et fs.suid_dumpable, Lynis en root, copie et dépôt du rapport lié à NC-2026-02.', 'NC-2026-02 : cause racine, correction, action corrective, responsable, échéance, puis soumettre.', 'Revue de direction : cocher 9.3.2 a) à g), consigner les décisions, enregistrer ; lier le compte rendu à NC-2026-01, renseigner cause et action, soumettre.', 'NIS2 › Mesures : passer 21.2.d et 21.2.f en « Partielle » ; Gouvernance : approbation de la direction, puis formation des dirigeants.'],
  solve: L => solve8(L),
}),
];
})(typeof window !== 'undefined' ? window : globalThis);
