(function (G) {
  'use strict';
  const PW = (G.EDR = G.EDR || {});

  const adm = (L) => PW.machine(L, 'ADM-QL01');
  const host = (L, n) => PW.machine(L, n);

  G.LABS = [
    // =================================================================== Mission 1
    {
      id: 'edr-1',
      n: 1,
      title: 'Rétablir la télémétrie et purger les exclusions',
      level: 'Fondation',
      mins: 15,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 'c:edr',
      brief:
        '<p>Karim te confie la reprise en main du poste d’administration pilote <code>ADM-QL01</code>. Depuis 95 minutes, son capteur EDR ne remonte plus de pulsations, ses signatures antivirus ont 3 jours de retard, la protection anti-falsification (Tamper Protection) est inactive et deux exclusions héritées (<code>C:\\Users</code> et <code>C:\\Temp</code>) créent des angles morts majeurs.</p>' +
        '<ul>' +
        '<li>Rétablis d’abord le capteur EDR pour retrouver la visibilité sur le poste.</li>' +
        '<li>Mets à jour les renseignements de sécurité et active la protection anti-falsification.</li>' +
        '<li>Supprime les deux exclusions antivirus dangereuses.</li>' +
        '<li>Fige une première mesure de conformité (profil <b>Socle</b>) dans la console ou via PowerShell.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Capteur EDR rétabli et actif sur ADM-QL01',
          c: (L) => PW.observed(L, adm(L)),
        },
        {
          t: 'Renseignements de sécurité (signatures) à jour sur ADM-QL01',
          c: (L) => adm(L).settings.signatures === 'À jour',
        },
        {
          t: 'Protection anti-falsification (Tamper Protection) activée sur ADM-QL01',
          c: (L) => adm(L).settings.tamper === 'Actif',
        },
        {
          t: 'Exclusions dangereuses C:\\Users et C:\\Temp supprimées sur ADM-QL01',
          c: (L) => adm(L).exclusions.length === 0,
        },
        {
          t: 'Première mesure de conformité enregistrée sur ADM-QL01',
          c: (L) => L.reports.some((r) => r.host === 'ADM-QL01'),
        },
      ],
      hints: [
        'Ouvre la console <b>Vigie · postes</b> → <b>Postes</b> → <b>ADM-QL01</b>. Tant que le capteur est en retard, les autres contrôles apparaissent en statut <i>Inconnu</i>.',
        'Clique sur <b>Appliquer cible</b> sur la ligne <b>Capteur EDR</b> (ou en PowerShell : <code>Start-Service -Name Sense</code>).',
        'Applique ensuite <code>signatures</code> et <code>tamper</code>, puis bascule dans l’onglet <b>Exclusions</b> pour supprimer <code>C:\\Users</code> et <code>C:\\Temp</code> (ou <code>Remove-MpPreference -ExclusionPath C:\\Users</code>).',
        'Termine en cliquant sur <b>Mesurer Socle</b> en haut de la fiche d’ADM-QL01 (ou <code>edrctl audit -Profile Socle</code>).',
      ],
      solutionSteps: [
        'Dans Vigie → Postes → ADM-QL01, appliquer la cible sur le contrôle « Capteur EDR » (sensor).',
        'Appliquer la cible sur « Renseignements de sécurité » (signatures) et « Protection anti-falsification » (tamper).',
        'Dans l’onglet Exclusions d’ADM-QL01, supprimer C:\\Users et C:\\Temp.',
        'Cliquer sur « Mesurer Socle » pour figer le premier rapport de conformité.',
      ],
      solution: {
        'ADM-QL01': [
          'Get-Service -Name Sense',
          'Start-Service -Name Sense',
          'Get-MpComputerStatus | Select-Object IsTamperProtected,AntivirusSignatureAge',
          'Get-MpPreference | Select-Object ExclusionPath',
          'Update-MpSignature',
          'Set-MpPreference -DisableTamperProtection $false',
          'Remove-MpPreference -ExclusionPath C:\\Users',
          'Remove-MpPreference -ExclusionPath C:\\Temp',
          'Start-MpScan -ScanType QuickScan',
          'edrctl audit -Profile Socle',
        ].join('\n'),
      },
      solve(L) {
        const h = adm(L);
        PW.set(L, h, 'sensor', 'Actif');
        PW.set(L, h, 'signatures', 'À jour');
        PW.set(L, h, 'tamper', 'Actif');
        PW.removePath(L, h, 'C:\\Users');
        PW.removePath(L, h, 'C:\\Temp');
        PW.audit(L, h, 'Socle');
      },
    },

    // =================================================================== Mission 2
    {
      id: 'edr-2',
      n: 2,
      title: 'Activer Sysmon, l’audit 4688 et la collecte centrale',
      level: 'Fondation',
      mins: 15,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 't:ADM-QL01',
      brief:
        '<p>Sans télémétrie fine, un EDR ou un SIEM reste aveugle face aux attaques sans fichier (<i>Living off the Land</i>). Sur <code>ADM-QL01</code>, Sysmon tourne encore en profil <i>Minimal</i>, l’audit Windows 4688 (création de processus) est incomplet et les journaux restent uniquement en local.</p>' +
        '<ul>' +
        '<li>Rétablis le capteur EDR d’<code>ADM-QL01</code>.</li>' +
        '<li>Passe le profil Sysmon en mode <b>Ciblé</b> (événements 1, 3 et 13).</li>' +
        '<li>Active l’audit de création de processus (Security <b>4688</b>) en <b>Succès</b>.</li>' +
        '<li>Configure le transfert des journaux vers le collecteur <b>Central</b> (<code>mon01</code>).</li>' +
        '<li>Vérifie la remontée des événements de test dans la chronologie ou avec <code>Get-WinEvent</code>.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Capteur EDR actif sur ADM-QL01',
          c: (L) => PW.observed(L, adm(L)),
        },
        {
          t: 'Profil Sysmon configuré en Ciblé sur ADM-QL01',
          c: (L) => adm(L).settings.sysmon === 'Ciblé',
        },
        {
          t: 'Audit de création de processus (4688) activé en Succès',
          c: (L) => adm(L).settings.audit === 'Succès',
        },
        {
          t: 'Transfert des journaux configuré en Central (mon01)',
          c: (L) => adm(L).settings.forward === 'Central',
        },
        {
          t: 'Événements de test Sysmon (1, 3, 13) et Security (4688) générés sur ADM-QL01',
          c: (L) => {
            const evs = L.timeline.filter((x) => x.name === 'ADM-QL01' && x.test);
            return [1, 3, 13, 4688].every((code) => evs.some((x) => x.code === code));
          },
        },
      ],
      hints: [
        'Commence toujours par rétablir le capteur EDR : <code>Start-Service -Name Sense</code>.',
        'Configure Sysmon avec <code>sysmon64 -accepteula -i C:\\Sysmon\\sysmon-cible.xml</code>, l’audit 4688 avec <code>auditpol /set /subcategory:"Process Creation" /success:enable</code> et la ligne de commande via <code>reg add</code>.',
        'Active la collecte centrale avec <code>winrm quickconfig -q</code>, <code>wecutil qc /q</code> et <code>wecutil cs C:\\WEF\\aurora-central.xml</code>.',
        'Contrôle les journaux avec <code>Get-WinEvent -LogName Microsoft-Windows-Sysmon/Operational -MaxEvents 5</code>.',
      ],
      solutionSteps: [
        'Rétablir le capteur EDR sur ADM-QL01 (sensor → Actif).',
        'Appliquer la cible sur « Profil Sysmon » (Ciblé), « Création de processus » (Succès) et « Transfert des journaux » (Central).',
        'Vérifier dans l’onglet Chasse ou avec Get-WinEvent que les événements 1, 3, 13 et 4688 sont présents.',
      ],
      solution: {
        'ADM-QL01': [
          'Start-Service -Name Sense',
          'Get-Service -Name Sysmon64',
          'sysmon64 -c',
          'Set-Content -Path C:\\Sysmon\\sysmon-cible.xml -Value \'<Sysmon schemaversion="4.90"><EventFiltering><ProcessCreate onmatch="include"/><NetworkConnect onmatch="include"/><RegistryEvent onmatch="include"/></EventFiltering></Sysmon>\'',
          'sysmon64 -accepteula -i C:\\Sysmon\\sysmon-cible.xml',
          'auditpol /get /category:*',
          'auditpol /set /subcategory:"Process Creation" /success:enable',
          'reg add HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Audit /v ProcessCreationIncludeCmdLine_Enabled /t REG_DWORD /d 1 /f',
          'winrm quickconfig -q',
          'wecutil qc /q',
          'wecutil cs C:\\WEF\\aurora-central.xml',
          'wecutil gr aurora-central',
          'Get-WinEvent -LogName Microsoft-Windows-Sysmon/Operational -MaxEvents 5',
          'Get-WinEvent -FilterHashtable @{LogName="Security"; Id=4688} -MaxEvents 3',
        ].join('\n'),
      },
      solve(L) {
        const h = adm(L);
        PW.set(L, h, 'sensor', 'Actif');
        PW.set(L, h, 'sysmon', 'Ciblé');
        PW.set(L, h, 'audit', 'Succès');
        PW.set(L, h, 'forward', 'Central');
        PW.sample(L, h);
      },
    },

    // =================================================================== Mission 3
    {
      id: 'edr-3',
      n: 3,
      title: 'Triage d’alerte et arbre de processus (A17)',
      level: 'Fondation',
      mins: 20,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 'c:edr',
      brief:
        '<p>L’alerte haute <code>A17</code> vient de tomber sur le poste commercial <code>COM-TH01</code> (Thomas). Un document Word (<code>Invitation.docm</code>) a lancé un interpréteur PowerShell avec des arguments masqués, suivi d’une tentative de connexion sortante bloquée par le proxy.</p>' +
        '<ul>' +
        '<li>Attribue l’alerte <code>A17</code> à <b>Quentin</b>.</li>' +
        '<li>Inspecte l’arbre de processus de <code>COM-TH01</code> et épingle la création de <code>powershell.exe</code> (PID 4312) ainsi que sa connexion réseau vers <code>192.0.2.44:443</code>.</li>' +
        '<li>Qualifie l’alerte en <b>Incident</b> avec la technique MITRE ATT&amp;CK <code>T1059.001</code>.</li>' +
        '<li>Rédige une note d’enquête synthétique (au moins 12 caractères) pour le dossier <code>INC-417</code>.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte A17 attribuée à Quentin',
          c: (L) => L.alerts.A17.owner === 'Quentin',
        },
        {
          t: 'Preuve de création du processus powershell.exe (PID 4312) épinglée sur A17',
          c: (L) => PW.has(L, 'A17', 1, 4312),
        },
        {
          t: 'Preuve de connexion réseau (ID 3, PID 4312) vers 192.0.2.44 épinglée sur A17',
          c: (L) => PW.has(L, 'A17', 3, 4312),
        },
        {
          t: 'Alerte A17 qualifiée en Incident avec la technique MITRE T1059.001',
          c: (L) =>
            L.alerts.A17.classification === 'Incident' &&
            L.alerts.A17.mapping === 'T1059.001' &&
            (L.alerts.A17.status === 'Qualifiée' || L.alerts.A17.status === 'Clôturée'),
        },
        {
          t: 'Note d’enquête documentée sur l’alerte A17',
          c: (L) => L.alerts.A17.notes.length > 0,
        },
      ],
      hints: [
        'Va dans <b>Alertes</b> → <b>A17</b>. L’onglet <b>Arbre de processus</b> montre la chaîne <code>explorer.exe → WINWORD.EXE → powershell.exe (PID 4312)</code>.',
        'Clique sur <b>Épingler</b> sur le nœud <code>powershell.exe</code> (PID 4312) et sur son événement enfant <b>Réseau (3)</b> <code>192.0.2.44:443</code>.',
        'Passe dans l’onglet <b>Qualification &amp; Notes</b> : attribue l’alerte à <b>Quentin</b> avant de cliquer sur <b>Enregistrer la qualification</b>.',
        'Choisis le verdict <b>Incident</b>, la technique <code>T1059.001</code>, enregistre, puis ajoute une note d’enquête d’au moins 12 caractères.',
      ],
      solutionSteps: [
        'Ouvrir Vigie → Alertes → A17.',
        'Dans l’arbre de processus, épingler le processus powershell.exe (PID 4312) et son événement réseau (ID 3, 192.0.2.44:443).',
        'Dans l’onglet Qualification & Notes, attribuer A17 à Quentin.',
        'Qualifier A17 en « Incident » avec la technique MITRE « T1059.001 ».',
        'Ajouter une note d’enquête résumant le vecteur (Invitation.docm → PowerShell → 192.0.2.44).',
      ],
      solution: {
        'ADM-QL01': [
          'Get-Process',
          'Get-CimInstance -ClassName Win32_Process | Select-Object ProcessId,ParentProcessId,Name,CommandLine',
          'Get-NetTCPConnection -State Established -RemoteAddress 192.0.2.44',
          'Get-FileHash -Path C:\\Users\\thomas\\Downloads\\Invitation.docm -Algorithm SHA256',
          'edrctl alert pin A17 -ProcessId 4312 -EventId 1',
          'edrctl alert pin A17 -ProcessId 4312 -EventId 3',
          'edrctl alert set A17 -Owner Quentin -Classification Incident -Mapping T1059.001 -Note "Invitation.docm malveillante : WINWORD lance powershell.exe (PID 4312) vers 192.0.2.44:443."',
        ].join('\n'),
      },
      solve(L) {
        PW.assign(L, 'A17', 'Quentin');
        const rows = PW.trace(L, L.alerts.A17);
        const proc = rows.find((r) => r.pid === 4312 && r.code === 1);
        const net = rows.find((r) => r.pid === 4312 && r.code === 3);
        if (proc) PW.pin(L, 'A17', proc.uid);
        if (net) PW.pin(L, 'A17', net.uid);
        PW.classify(L, 'A17', 'Incident', 'T1059.001');
        PW.comment(
          L,
          'A17',
          'Pièce jointe Invitation.docm malveillante : WINWORD lance powershell.exe (PID 4312) vers 192.0.2.44:443.',
        );
      },
    },

    // =================================================================== Mission 4
    {
      id: 'edr-4',
      n: 4,
      title: 'Confinement, réponse en direct et clôture (COM-TH01)',
      level: 'Intermédiaire',
      mins: 20,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 'c:edr',
      brief:
        '<p>L’incident <code>INC-417</code> sur <code>COM-TH01</code> est avéré. Tu dois maintenant exécuter le cycle complet de confinement et de réponse en direct sans détruire les preuves : isoler le poste du réseau métier, ouvrir une session Live Response, collecter les traces, fermer la session, valider la remédiation, reconnecter le poste, puis clôturer <code>A17</code>.</p>' +
        '<ul>' +
        '<li>Assure-toi que <code>A17</code> est attribuée, étayée par au moins une preuve, qualifiée en <b>Incident</b> (<code>T1059.001</code>) et documentée par une note.</li>' +
        '<li>Dans l’onglet <b>Réponse en direct &amp; Isolement</b>, renseigne le mandat <code>INC-417</code> et déroule les 6 étapes dans l’ordre.</li>' +
        '<li>Clôture l’alerte <code>A17</code> une fois la remédiation validée.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte A17 qualifiée en Incident (T1059.001) avec preuve et note d’enquête',
          c: (L) =>
            L.alerts.A17.classification === 'Incident' &&
            L.alerts.A17.mapping === 'T1059.001' &&
            L.alerts.A17.evidence.length > 0 &&
            L.alerts.A17.notes.length > 0,
        },
        {
          t: 'Isolement réseau exécuté sur COM-TH01 sous le ticket INC-417',
          c: (L) => host(L, 'COM-TH01').response.some((r) => r.action === 'Isoler' && r.detail === 'INC-417'),
        },
        {
          t: 'Paquet de traces collecté en session de réponse en direct sur COM-TH01',
          c: (L) => !!host(L, 'COM-TH01').capture && host(L, 'COM-TH01').capture.ticket === 'INC-417',
        },
        {
          t: 'Session de réponse en direct refermée proprement',
          c: (L) =>
            !host(L, 'COM-TH01').session &&
            host(L, 'COM-TH01').response.some((r) => r.action === 'Fermer'),
        },
        {
          t: 'Remédiation validée par le SOC et poste COM-TH01 reconnecté au réseau',
          c: (L) => host(L, 'COM-TH01').cleared && !host(L, 'COM-TH01').isolated,
        },
        {
          t: 'Alerte A17 clôturée',
          c: (L) => L.alerts.A17.status === 'Clôturée',
        },
      ],
      hints: [
        'La validation SOC (étape 5) exige que l’alerte <code>A17</code> soit déjà qualifiée en <b>Incident</b> et comporte au moins une note d’enquête.',
        'Dans <b>Alertes → A17 → Réponse en direct &amp; Isolement</b>, vérifie que le champ ticket contient bien <code>INC-417</code>.',
        'Enchaîne les boutons de 1 à 6 : <b>Isoler</b> → <b>Ouvrir session Live</b> → <b>Collecter les traces</b> → <b>Fermer la session</b> → <b>Valider la remédiation</b> → <b>Reconnecter</b>.',
        'Retourne enfin dans l’onglet <b>Qualification &amp; Notes</b> et clique sur <b>Clôturer l’alerte</b>.',
      ],
      solutionSteps: [
        'Attribuer A17 à Quentin, épingler une preuve, qualifier en Incident (T1059.001) et ajouter une note.',
        'Dans l’onglet Réponse en direct & Isolement (ticket INC-417) : Isoler → Ouvrir → Collecter → Fermer → Valider → Reconnecter.',
        'Dans l’onglet Qualification & Notes : cliquer sur Clôturer l’alerte.',
      ],
      solution: {
        'ADM-QL01': [
          'Get-Process -Name explorer',
          'Get-NetTCPConnection -State Established',
          'Get-MpThreatDetection',
          'New-NetFirewallRule -DisplayName "Isolation-INC-417" -Direction Outbound -Action Block',
          'edrctl alert pin A17 -ProcessId 4312 -EventId 1',
          'edrctl alert set A17 -Owner Quentin -Classification Incident -Mapping T1059.001 -Note "Incident INC-417 confiné, traces collectées et remédiation validée."',
          'edrctl response COM-TH01 -Ticket INC-417 -Steps Isoler,Ouvrir,Collecter,Fermer,Valider,Reconnecter',
          'edrctl alert set A17 -Close',
        ].join('\n'),
      },
      solve(L) {
        PW.assign(L, 'A17', 'Quentin');
        const rows = PW.trace(L, L.alerts.A17);
        const proc = rows.find((r) => r.pid === 4312 && r.code === 1);
        if (proc) PW.pin(L, 'A17', proc.uid);
        PW.classify(L, 'A17', 'Incident', 'T1059.001');
        PW.comment(L, 'A17', 'Incident INC-417 confiné, traces collectées et remédiation validée.');
        const h = host(L, 'COM-TH01');
        PW.respond(L, h, 'Isoler', 'INC-417');
        PW.respond(L, h, 'Ouvrir', 'INC-417');
        PW.respond(L, h, 'Collecter', 'INC-417');
        PW.respond(L, h, 'Fermer', 'INC-417');
        PW.respond(L, h, 'Valider', 'INC-417');
        PW.respond(L, h, 'Reconnecter', 'INC-417');
        PW.close(L, 'A17');
      },
    },

    // =================================================================== Mission 5
    {
      id: 'edr-5',
      n: 5,
      title: 'Gérer un faux positif métier sans aveugler la détection (A21 / R17)',
      level: 'Intermédiaire',
      mins: 20,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 'c:edr',
      brief:
        '<p>La règle <code>R17</code> (Office → PowerShell) a aussi déclenché l’alerte <code>A21</code> sur <code>BIL-07</code>. Léa confirme que le classeur <code>Ventes.xlsm</code> est un export quotidien autorisé par le changement <code>CHG-221</code> et signé par <code>Aurora BI</code>. Plutôt que de désactiver <code>R17</code>, tu vas qualifier <code>A21</code> en activité autorisée, créer une exception strictement bornée (≤ 7 jours) puis rejouer et publier <code>R17</code>.</p>' +
        '<ul>' +
        '<li>Attribue <code>A21</code>, épingle le processus <code>powershell.exe</code> (PID 6312), qualifie-la en <b>Activité autorisée</b> (<code>T1059.001</code>), documente <code>CHG-221</code> et clôture <code>A21</code>.</li>' +
        '<li>Dans <b>Règles &amp; Exceptions</b>, crée l’exception ciblée sur <code>A21</code> avec la référence <code>CHG-221</code> (durée ≤ 7 jours).</li>' +
        '<li>Rejoue puis publie la règle <code>R17</code> en vérifiant que <code>BIL-07</code> passe en <i>Journal seul</i> tandis que <code>COM-TH01</code> et <code>BIL-08</code> restent en <i>Alerte</i>.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte A21 attribuée et preuve powershell.exe (PID 6312) épinglée',
          c: (L) => L.alerts.A21.owner !== 'Non attribuée' && PW.has(L, 'A21', 1, 6312),
        },
        {
          t: 'Alerte A21 qualifiée en Activité autorisée avec note CHG-221 et clôturée',
          c: (L) =>
            L.alerts.A21.classification === 'Activité autorisée' &&
            L.alerts.A21.notes.length > 0 &&
            L.alerts.A21.status === 'Clôturée',
        },
        {
          t: 'Exception ciblée active créée sur A21 / BIL-07 pour CHG-221 (≤ 7 jours)',
          c: (L) =>
            L.exceptions.some(
              (e) => e.alert === 'A21' && e.host === 'BIL-07' && e.ref === 'CHG-221' && e.expires > L.now,
            ),
        },
        {
          t: 'Règle R17 publiée après rejeu avec BIL-07 en Journal seul',
          c: (L) =>
            Array.isArray(L.rules.R17.result) &&
            L.rules.R17.result.some((h) => h.host === 'BIL-07' && h.decision === 'Journal seul'),
        },
        {
          t: 'Témoins positifs (COM-TH01 et BIL-08) conservés en Alerte sur R17',
          c: (L) =>
            Array.isArray(L.rules.R17.result) &&
            L.rules.R17.result.some((h) => h.host === 'COM-TH01' && h.decision === 'Alerte') &&
            L.rules.R17.result.some((h) => h.host === 'BIL-08' && h.decision === 'Alerte'),
        },
      ],
      hints: [
        'Ouvre <b>Alertes → A21</b> : vérifie dans l’arbre que <code>powershell.exe</code> (PID 6312) porte le badge <code>Script : Aurora BI</code> et épingle-le.',
        'Dans <b>Qualification &amp; Notes</b>, attribue <code>A21</code> à Quentin, qualifie en <b>Activité autorisée</b> (<code>T1059.001</code>), ajoute une note mentionnant <code>CHG-221</code> et clôture l’alerte.',
        'Va dans l’onglet <b>Règles</b> : dans le bloc <i>Exceptions de bruit</i>, renseigne <code>A21</code>, <code>CHG-221</code> et une durée de <code>7</code> jours (max autorisé).',
        'Sélectionne la règle <code>R17</code>, clique sur <b>Rejouer</b> pour contrôler les décisions, puis clique sur <b>Publier la règle</b>.',
      ],
      solutionSteps: [
        'Ouvrir A21, épingler le processus PID 6312, attribuer à Quentin, qualifier en Activité autorisée (T1059.001), ajouter une note CHG-221 et clôturer.',
        'Dans Règles, créer l’exception ciblée pour A21 / CHG-221 / 7 jours.',
        'Sélectionner R17, cliquer sur Rejouer puis sur Publier la règle.',
      ],
      solution: {
        'ADM-QL01': [
          'Get-Process',
          'Get-FileHash -Path C:\\Users\\lea\\Documents\\Ventes.xlsm -Algorithm SHA256',
          'edrctl alert pin A21 -ProcessId 6312 -EventId 1',
          'edrctl alert set A21 -Owner Quentin -Classification "Activité autorisée" -Mapping T1059.001 -Note "Export Ventes.xlsm signé Aurora BI autorisé sous CHG-221 sur BIL-07." -Close',
          'edrctl exception add A21 -Reference CHG-221 -Days 7',
          'edrctl rule publish R17 -Window 60',
        ].join('\n'),
      },
      solve(L) {
        PW.assign(L, 'A21', 'Quentin');
        const rows = PW.trace(L, L.alerts.A21);
        const proc = rows.find((r) => r.pid === 6312 && r.code === 1);
        if (proc) PW.pin(L, 'A21', proc.uid);
        PW.classify(L, 'A21', 'Activité autorisée', 'T1059.001');
        PW.comment(L, 'A21', 'Export Ventes.xlsm signé Aurora BI autorisé sous CHG-221 sur BIL-07.');
        PW.close(L, 'A21');
        PW.exception(L, 'A21', 7, 'CHG-221');
        PW.publish(L, 'R17', 60);
      },
    },

    // =================================================================== Mission 6
    {
      id: 'edr-6',
      n: 6,
      title: 'Durcir le Socle CIS d’ADM-QL01 (BitLocker, LSA, Pare-feu)',
      level: 'Intermédiaire',
      mins: 25,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 'c:edr',
      brief:
        '<p>Avant d’étendre le durcissement au reste du parc, <code>ADM-QL01</code> doit atteindre 100 % de conformité sur le profil <b>Socle</b> (référentiel CIS / ANSSI). Attention aux dépendances : BitLocker exige d’abord la vérification du séquestre externe, et certains réglages (Protection LSA, correctifs) ne prennent effet qu’après un redémarrage en fenêtre de maintenance.</p>' +
        '<ul>' +
        '<li>Rétablis la visibilité et la prévention (<code>sensor</code>, <code>signatures</code>, <code>tamper</code>, <code>sysmon</code>, <code>audit</code>, <code>forward</code>, purge des exclusions).</li>' +
        '<li>Vérifie le séquestre (<code>escrow</code>) puis reprends la protection <b>BitLocker</b> (<code>bitlocker</code>).</li>' +
        '<li>Active le <b>Pare-feu Windows</b> (<code>firewall</code>), le verrouillage à 10 min (<code>screen</code>), la <b>Protection LSA</b> (<code>lsa</code>) et les <b>Correctifs</b> (<code>updates</code>).</li>' +
        '<li>Redémarre <code>ADM-QL01</code>, vérifie l’événement <code>WinInit 12</code> et fige une mesure <b>Socle</b> à 100 %.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Visibilité et prévention conformes (capteur, signatures, anti-falsification, Sysmon, 4688, transfert, 0 exclusion)',
          c: (L) => {
            const h = adm(L);
            return (
              PW.observed(L, h) &&
              h.settings.signatures === 'À jour' &&
              h.settings.tamper === 'Actif' &&
              h.settings.sysmon === 'Ciblé' &&
              h.settings.audit === 'Succès' &&
              h.settings.forward === 'Central' &&
              h.exclusions.length === 0
            );
          },
        },
        {
          t: 'Séquestre externe vérifié et volume système BitLocker protégé',
          c: (L) => adm(L).settings.escrow === 'Vérifié' && adm(L).settings.bitlocker === 'Protégé',
        },
        {
          t: 'Pare-feu Windows actif sur tous les profils et verrouillage de session à 10 min',
          c: (L) => adm(L).settings.firewall === 'Actif' && adm(L).settings.screen === '10 min',
        },
        {
          t: 'Protection LSA et correctifs appliqués après redémarrage (aucun changement en attente)',
          c: (L) =>
            adm(L).settings.lsa === 'Actif' &&
            adm(L).settings.updates === 'Installés' &&
            adm(L).boot >= 1 &&
            Object.keys(adm(L).pending).length === 0,
        },
        {
          t: 'Événement WinInit 12 (démarrage protégé de LSASS) présent dans la chronologie',
          c: (L) => L.timeline.some((x) => x.name === 'ADM-QL01' && x.origin === 'WinInit' && x.code === 12),
        },
        {
          t: 'Mesure de conformité Socle validée à 100 % sur ADM-QL01',
          c: (L) => PW.measureValid(L, adm(L), 'Socle'),
        },
      ],
      hints: [
        'Filtre l’onglet <b>Contrôles CIS / ANSSI</b> d’<code>ADM-QL01</code> sur le profil <b>Socle</b> pour voir uniquement les contrôles requis.',
        'Applique <code>escrow</code> avant <code>bitlocker</code>, sinon la console refuse la reprise de BitLocker sans clé de récupération externe.',
        '<code>lsa</code> et <code>updates</code> passent en statut <i>En attente</i> : clique sur <b>Redémarrer</b> en haut de la fiche (ou <code>Restart-Computer -Force</code>).',
        'Après le redémarrage, clique sur <b>Mesurer Socle</b> (ou <code>edrctl audit -Profile Socle</code>) pour figer le score à 100 %.',
      ],
      solutionSteps: [
        'Sur ADM-QL01, appliquer sensor, signatures, tamper, sysmon, audit, forward et supprimer les 2 exclusions.',
        'Appliquer escrow puis bitlocker, firewall, screen, lsa et updates.',
        'Redémarrer ADM-QL01 pour activer lsa et updates (génère WinInit 12).',
        'Cliquer sur « Mesurer Socle » pour enregistrer le rapport à 100 %.',
      ],
      solution: {
        'ADM-QL01': [
          'Start-Service -Name Sense',
          'Update-MpSignature',
          'Set-MpPreference -DisableTamperProtection $false',
          'sysmon64 -c C:\\Sysmon\\sysmon-cible.xml',
          'auditpol /set /subcategory:"Process Creation" /success:enable',
          'reg add HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Audit /v ProcessCreationIncludeCmdLine_Enabled /t REG_DWORD /d 1 /f',
          'wecutil cs C:\\WEF\\aurora-central.xml',
          'Remove-MpPreference -ExclusionPath C:\\Users',
          'Remove-MpPreference -ExclusionPath C:\\Temp',
          'manage-bde -status C:',
          'Get-BitLockerVolume -MountPoint C:',
          'BackupToAAD-BitLockerKeyProtector -MountPoint C:',
          'Resume-BitLocker -MountPoint C:',
          'Get-NetFirewallProfile | Select-Object Name,Enabled',
          'Set-NetFirewallProfile -Profile Public -Enabled True',
          'reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Control Panel\\Desktop" /v ScreenSaveTimeOut /t REG_SZ /d 600 /f',
          'reg add HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa /v RunAsPPL /t REG_DWORD /d 1 /f',
          'Install-WindowsUpdate',
          'Restart-Computer -Force',
          'Get-WinEvent -FilterHashtable @{LogName="System"; Id=12} -MaxEvents 3',
          'edrctl audit -Profile Socle',
        ].join('\n'),
      },
      solve(L) {
        const h = adm(L);
        [
          'sensor',
          'signatures',
          'tamper',
          'sysmon',
          'audit',
          'forward',
          'escrow',
          'bitlocker',
          'firewall',
          'screen',
          'lsa',
          'updates',
        ].forEach((k) => PW.set(L, h, k, PW.policies[k].target));
        PW.removePath(L, h, 'C:\\Users');
        PW.removePath(L, h, 'C:\\Temp');
        PW.restart(L, h);
        PW.audit(L, h, 'Socle');
      },
    },

    // =================================================================== Mission 7
    {
      id: 'edr-7',
      n: 7,
      title: 'Déployer la règle ASR par anneaux (Pilote → Siège → Stade)',
      level: 'Avancé',
      mins: 25,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 'c:edr',
      brief:
        '<p>La règle ASR <b>Enfants Office</b> (<code>D4F940AB-401B-4EFC-AADC-AD5F3C50688A</code>) bloque les processus enfants lancés par Word ou Excel. Elle est actuellement en mode <b>Audit</b> sur les 6 postes. Un passage brutal en blocage casserait les exports métier : tu dois la déployer anneau par anneau (<b>Pilote</b> → <b>Siège</b> → <b>Stade</b>) en suivant le cycle <i>Tester → Corriger le conflit → Retester → Promouvoir</i>.</p>' +
        '<ul>' +
        '<li>Rétablis d’abord le capteur EDR sur <code>ADM-QL01</code> pour rendre l’anneau <b>Pilote</b> joignable.</li>' +
        '<li>Dans l’onglet <b>Anneaux</b>, teste l’anneau <b>Pilote</b> pour ASR : un conflit d’export Office remonte. Déploie la correction métier, relance le test puis promeus <b>Pilote</b> en <b>Blocage</b>.</li>' +
        '<li>Répète la démarche rigoureuse sur l’anneau <b>Siège</b>, puis sur l’anneau <b>Stade</b>.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Capteur EDR actif sur ADM-QL01 (anneau Pilote opérationnel)',
          c: (L) => PW.observed(L, adm(L)),
        },
        {
          t: 'Anneau Pilote (ADM-QL01) corrigé, retesté et promu en ASR Blocage',
          c: (L) => adm(L).settings.asr === 'Blocage' && !!adm(L).fixed.asr,
        },
        {
          t: 'Anneau Siège (COM-TH01, SD-LEA01) promu en ASR Blocage',
          c: (L) =>
            host(L, 'COM-TH01').settings.asr === 'Blocage' &&
            host(L, 'SD-LEA01').settings.asr === 'Blocage',
        },
        {
          t: 'Anneau Stade (BIL-07, BIL-08, CAISSE-02) promu en ASR Blocage',
          c: (L) =>
            ['BIL-07', 'BIL-08', 'CAISSE-02'].every((n) => host(L, n).settings.asr === 'Blocage'),
        },
        {
          t: '100 % du parc Aurora (6/6 postes) protégé par ASR en mode Blocage',
          c: (L) => PW.hosts.every((n) => host(L, n).settings.asr === 'Blocage'),
        },
      ],
      hints: [
        'Tant que le capteur d’<code>ADM-QL01</code> est en retard, l’anneau <b>Pilote</b> refuse le déploiement. Rétablis <code>sensor</code> d’abord.',
        'Dans <b>Anneaux</b>, sur la carte <b>ASR · enfants Office</b>, clique sur <b>Tester</b> sur l’anneau <b>Pilote</b> : un conflit apparaît.',
        'Clique sur <b>Corriger</b>, puis à nouveau sur <b>Tester</b> (la correction efface l’ancien résultat de test), puis sur <b>Promouvoir</b>.',
        'Applique exactement la même séquence (Tester → Corriger → Tester → Promouvoir) sur <b>Siège</b> puis sur <b>Stade</b>.',
      ],
      solutionSteps: [
        'Rétablir le capteur EDR sur ADM-QL01 (sensor → Actif).',
        'Dans Anneaux → ASR : sur Pilote, cliquer Tester → Corriger → Tester → Promouvoir.',
        'Sur Siège : cliquer Tester → Corriger → Tester → Promouvoir.',
        'Sur Stade : cliquer Tester → Corriger → Tester → Promouvoir.',
      ],
      solution: {
        'ADM-QL01': [
          'Start-Service -Name Sense',
          'Get-MpPreference | Select-Object AttackSurfaceReductionRules_Ids,AttackSurfaceReductionRules_Actions',
          'edrctl ring asr Pilote -Steps Tester,Corriger,Tester,Promouvoir',
          'edrctl ring asr Siège -Steps Tester,Corriger,Tester,Promouvoir',
          'edrctl ring asr Stade -Steps Tester,Corriger,Tester,Promouvoir',
        ].join('\n'),
      },
      solve(L) {
        PW.set(L, adm(L), 'sensor', 'Actif');
        for (const ring of PW.rings) {
          PW.rollout(L, 'asr', ring, 'Tester');
          PW.rollout(L, 'asr', ring, 'Corriger');
          PW.rollout(L, 'asr', ring, 'Tester');
          PW.rollout(L, 'asr', ring, 'Promouvoir');
        }
      },
    },

    // =================================================================== Mission 8 (Boss)
    {
      id: 'edr-8',
      n: 8,
      title: 'Boss : Crise critique BIL-08, profil Renforcé et WDAC global',
      level: 'Avancé',
      mins: 35,
      routers: { 'ADM-QL01': {} },
      consoles: ['edr'],
      firstWindow: 'c:edr',
      brief:
        '<p>Jour de match au stade Aurora. L’alerte critique <code>A31</code> éclate sur la billetterie <code>BIL-08</code> (Sofiane) : une invitation factice a lancé <code>powershell.exe</code> puis tenté de joindre <code>192.0.2.44:443</code> en moins de 10 secondes. Karim te demande de mener l’opération complète de bout en bout :</p>' +
        '<ul>' +
        '<li><b>Incident critique A31 (INC-431)</b> : trie, épingle les preuves (processus + réseau), qualifie en <b>Incident</b> (<code>T1059.001</code>), documente, confine <code>BIL-08</code> (Isoler → Ouvrir → Collecter → Fermer → Valider → Reconnecter) et clôture <code>A31</code>.</li>' +
        '<li><b>Détection</b> : publie la règle <code>R31</code> avec une fenêtre resserrée (≤ 30 s) après rejeu.</li>' +
        '<li><b>Durcissement Renforcé d’ADM-QL01</b> : atteins 100 % sur le profil <b>Renforcé</b> (incluant Credential Guard, signature SMB, exercice de restauration, ASR, AppLocker, WDAC et redémarrage) et fige la mesure.</li>' +
        '<li><b>Déploiement WDAC</b> : promeus <b>App Control for Business (WDAC)</b> en mode <b>Appliqué</b> sur les 3 anneaux (<b>Pilote</b> → <b>Siège</b> → <b>Stade</b>, en corrigeant le conflit de pilote d’impression sur <b>Stade</b>).</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte critique A31 (BIL-08) attribuée, preuves (PID 7312 proc + réseau) épinglées, qualifiée Incident (T1059.001)',
          c: (L) =>
            L.alerts.A31.owner !== 'Non attribuée' &&
            PW.has(L, 'A31', 1, 7312) &&
            PW.has(L, 'A31', 3, 7312) &&
            L.alerts.A31.classification === 'Incident' &&
            L.alerts.A31.mapping === 'T1059.001',
        },
        {
          t: 'Confinement complet de BIL-08 (collecte INC-431, validation SOC, reconnexion) et clôture d’A31',
          c: (L) =>
            !!host(L, 'BIL-08').capture &&
            host(L, 'BIL-08').cleared &&
            !host(L, 'BIL-08').isolated &&
            L.alerts.A31.status === 'Clôturée',
        },
        {
          t: 'Règle R31 publiée avec une fenêtre de corrélation ≤ 30 s après rejeu',
          c: (L) =>
            L.rules.R31.window <= 30 &&
            Array.isArray(L.rules.R31.result) &&
            L.rules.R31.result.some((h) => h.host === 'BIL-08' && h.decision === 'Alerte'),
        },
        {
          t: 'Profil Renforcé conforme à 100 % sur ADM-QL01 (dont Credential Guard, SMB, ASR, AppLocker, WDAC)',
          c: (L) =>
            PW.findings(L, adm(L), 'Renforcé').every((f) => f.status === 'Conforme'),
        },
        {
          t: 'Mesure de conformité Renforcé validée à 100 % sur ADM-QL01',
          c: (L) => PW.measureValid(L, adm(L), 'Renforcé'),
        },
        {
          t: 'App Control for Business (WDAC) déployé en mode Appliqué sur les 3 anneaux (6/6 postes)',
          c: (L) => PW.hosts.every((n) => host(L, n).settings.wdac === 'Appliqué'),
        },
      ],
      hints: [
        'Commence par l’urgence : <b>Alertes → A31</b>. Épingle PID 7312 (code 1 et code 3), attribue, qualifie en <b>Incident</b> (<code>T1059.001</code>), note, puis déroule les 6 actions de réponse avec <code>INC-431</code> et clôture.',
        'Dans <b>Règles → R31</b>, règle la fenêtre à <code>20</code> ou <code>30</code> secondes, clique sur <b>Rejouer</b> puis sur <b>Publier la règle</b>.',
        'Sur <b>ADM-QL01</b>, applique tous les contrôles Socle + Renforcé (<code>guard</code>, <code>smb</code>, <code>recovery</code>), fais la recette de <code>asr</code> (avec correction), <code>applocker</code> et <code>wdac</code>, redémarre le poste puis clique sur <b>Mesurer Renforcé</b>.',
        'Enfin, dans <b>Anneaux → WDAC</b>, promeus <b>Siège</b> (Tester → Promouvoir) puis <b>Stade</b> (Tester → Corriger le conflit de pilote d’impression → Tester → Promouvoir).',
      ],
      solutionSteps: [
        'Traiter A31 (BIL-08) : attribuer, épingler PID 7312 (proc + réseau), qualifier Incident T1059.001, ajouter une note, exécuter les 6 étapes Live Response (INC-431) et clôturer A31.',
        'Dans Règles → R31 : définir la fenêtre à 30 s, Rejouer puis Publier.',
        'Sur ADM-QL01 : activer sensor, tous les contrôles Socle + Renforcé (escrow avant bitlocker, guard, lsa, updates, smb, recovery), purger les exclusions, tester/corriger asr, tester applocker et wdac, les activer, redémarrer ADM-QL01 puis Mesurer Renforcé.',
        'Dans Anneaux → WDAC : Tester et Promouvoir Siège, puis Tester → Corriger → Tester → Promouvoir Stade.',
      ],
      solution: {
        'ADM-QL01': [
          'Get-NetTCPConnection -State Established -RemoteAddress 192.0.2.44',
          'edrctl alert pin A31 -ProcessId 7312 -EventId 1',
          'edrctl alert pin A31 -ProcessId 7312 -EventId 3',
          'edrctl alert set A31 -Owner Quentin -Classification Incident -Mapping T1059.001 -Note "Incident critique INC-431 sur BIL-08 confiné, traces collectées et remédiation validée."',
          'edrctl response BIL-08 -Ticket INC-431 -Steps Isoler,Ouvrir,Collecter,Fermer,Valider,Reconnecter',
          'edrctl alert set A31 -Close',
          'edrctl rule publish R31 -Window 30',
          'Start-Service -Name Sense',
          'Update-MpSignature',
          'Set-MpPreference -DisableTamperProtection $false',
          'sysmon64 -c C:\\Sysmon\\sysmon-cible.xml',
          'auditpol /set /subcategory:"Process Creation" /success:enable',
          'reg add HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Audit /v ProcessCreationIncludeCmdLine_Enabled /t REG_DWORD /d 1 /f',
          'wecutil cs C:\\WEF\\aurora-central.xml',
          'Remove-MpPreference -ExclusionPath C:\\Users',
          'Remove-MpPreference -ExclusionPath C:\\Temp',
          'BackupToAAD-BitLockerKeyProtector -MountPoint C:',
          'Resume-BitLocker -MountPoint C:',
          'Set-NetFirewallProfile -Profile Public -Enabled True',
          'Get-SmbClientConfiguration | Select-Object RequireSecuritySignature',
          'Set-SmbClientConfiguration -RequireSecuritySignature $true',
          'reg add "HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows\\Control Panel\\Desktop" /v ScreenSaveTimeOut /t REG_SZ /d 600 /f',
          'Get-CimInstance -Namespace root\\Microsoft\\Windows\\DeviceGuard -ClassName Win32_DeviceGuard',
          'reg add HKLM\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard /v EnableVirtualizationBasedSecurity /t REG_DWORD /d 1 /f',
          'reg add HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa /v RunAsPPL /t REG_DWORD /d 1 /f',
          'Install-WindowsUpdate',
          'edrctl recovery',
          'edrctl test asr',
          'edrctl repair asr',
          'edrctl test asr',
          'Add-MpPreference -AttackSurfaceReductionRules_Ids D4F940AB-401B-4EFC-AADC-AD5F3C50688A -AttackSurfaceReductionRules_Actions Enabled',
          'Get-AppLockerPolicy -Effective',
          'edrctl test applocker',
          'Set-AppLockerPolicy -EnforcementMode Enabled',
          'New-CIPolicy -Level Publisher -FilePath C:\\Policies\\Aurora-WDAC.xml -UserPEs',
          'Set-RuleOption -FilePath C:\\Policies\\Aurora-WDAC.xml -Option 3 -Delete',
          'edrctl test wdac',
          'ConvertFrom-CIPolicy -XmlFilePath C:\\Policies\\Aurora-WDAC.xml -BinaryFilePath C:\\Windows\\System32\\CodeIntegrity\\SIPolicy.p7b',
          'Restart-Computer -Force',
          'edrctl audit -Profile Renforcé',
          'edrctl ring wdac Siège -Steps Tester,Promouvoir',
          'edrctl ring wdac Stade -Steps Tester,Corriger,Tester,Promouvoir',
        ].join('\n'),
      },
      solve(L) {
        // 1. A31 + confinement BIL-08
        PW.assign(L, 'A31', 'Quentin');
        const rows = PW.trace(L, L.alerts.A31);
        const proc = rows.find((r) => r.pid === 7312 && r.code === 1);
        const net = rows.find((r) => r.pid === 7312 && r.code === 3);
        if (proc) PW.pin(L, 'A31', proc.uid);
        if (net) PW.pin(L, 'A31', net.uid);
        PW.classify(L, 'A31', 'Incident', 'T1059.001');
        PW.comment(L, 'A31', 'Incident critique INC-431 sur BIL-08 confiné, traces collectées et remédiation validée.');
        const b8 = host(L, 'BIL-08');
        PW.respond(L, b8, 'Isoler', 'INC-431');
        PW.respond(L, b8, 'Ouvrir', 'INC-431');
        PW.respond(L, b8, 'Collecter', 'INC-431');
        PW.respond(L, b8, 'Fermer', 'INC-431');
        PW.respond(L, b8, 'Valider', 'INC-431');
        PW.respond(L, b8, 'Reconnecter', 'INC-431');
        PW.close(L, 'A31');

        // 2. R31
        PW.publish(L, 'R31', 30);

        // 3. ADM-QL01 Renforcé 100 %
        const h = adm(L);
        [
          'sensor',
          'signatures',
          'tamper',
          'sysmon',
          'audit',
          'forward',
          'escrow',
          'bitlocker',
          'firewall',
          'smb',
          'screen',
          'guard',
          'lsa',
          'updates',
          'recovery',
        ].forEach((k) => PW.set(L, h, k, PW.policies[k].target));
        PW.removePath(L, h, 'C:\\Users');
        PW.removePath(L, h, 'C:\\Temp');
        PW.test(L, h, 'asr');
        PW.repair(L, h, 'asr');
        PW.test(L, h, 'asr');
        PW.set(L, h, 'asr', 'Blocage');
        PW.test(L, h, 'applocker');
        PW.set(L, h, 'applocker', 'Appliqué');
        PW.test(L, h, 'wdac');
        PW.set(L, h, 'wdac', 'Appliqué');
        PW.restart(L, h);
        PW.audit(L, h, 'Renforcé');

        // 4. WDAC sur Siège et Stade
        PW.rollout(L, 'wdac', 'Siège', 'Tester');
        PW.rollout(L, 'wdac', 'Siège', 'Promouvoir');
        PW.rollout(L, 'wdac', 'Stade', 'Tester');
        PW.rollout(L, 'wdac', 'Stade', 'Corriger');
        PW.rollout(L, 'wdac', 'Stade', 'Tester');
        PW.rollout(L, 'wdac', 'Stade', 'Promouvoir');
      },
    },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
