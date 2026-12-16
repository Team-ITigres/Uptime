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
        '<li>Mets à jour les renseignements de sécurité et active la protection contre la falsification (elle se règle dans le portail Defender, pas en PowerShell).</li>' +
        '<li>Supprime les deux exclusions antivirus dangereuses.</li>' +
        '<li>Fige une première évaluation de conformité (profil <b>Aurora · Socle</b>) dans le portail ou avec HardeningKitty.</li>' +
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
          t: 'Protection contre la falsification (Tamper Protection) activée sur ADM-QL01',
          c: (L) => adm(L).settings.tamper === 'Actif',
        },
        {
          t: 'Exclusions dangereuses C:\\Users et C:\\Temp supprimées sur ADM-QL01',
          c: (L) => adm(L).exclusions.length === 0,
        },
        {
          t: 'Première évaluation de conformité enregistrée pour ADM-QL01',
          c: (L) => L.reports.some((r) => r.host === 'ADM-QL01'),
        },
      ],
      hints: [
        "Dans le portail <b>Microsoft Defender</b>, ouvre <b>Ressources → Appareils → ADM-QL01</b>. Le bandeau « Communication altérée » explique pourquoi la conformité affiche « Données manquantes » : tant que le capteur se tait, tu ne mesures rien.",
        "Rétablis le capteur avec <b>Resynchroniser le capteur</b> dans le bandeau, ou au terminal <code>Get-Service -Name Sense</code> puis <code>Start-Service -Name Sense</code>.",
        "Signatures : <code>Update-MpSignature</code> (ou <b>Corriger</b> dans l’onglet <b>Recommandations de sécurité</b>). Exclusions : onglet <b>Configuration de sécurité</b> → <b>Supprimer</b>, ou <code>Remove-MpPreference -ExclusionPath C:\\Users</code>. La protection contre la falsification n’a <b>pas</b> de paramètre <code>Set-MpPreference</code> : active-la avec <b>Corriger</b> ou dans <b>Paramètres → Fonctionnalités avancées</b>.",
        "Fige la mesure : onglet <b>Conformité aux bases de référence</b> → <b>Lancer l’évaluation</b>, ou <code>Invoke-HardeningKitty -Mode Audit -FileFindingList C:\\Tools\\HardeningKitty\\lists\\finding_list_aurora_socle.csv</code>.",
      ],
      solutionSteps: [
        "Appareils → ADM-QL01 : cliquer sur « Resynchroniser le capteur » dans le bandeau « Communication altérée ».",
        "Onglet Recommandations de sécurité : « Corriger » sur « Mettre à jour les renseignements de sécurité » et sur « Activer la protection contre la falsification ».",
        "Onglet Configuration de sécurité : supprimer les exclusions C:\\Users et C:\\Temp.",
        "Onglet Conformité aux bases de référence, profil Aurora · Socle : « Lancer l’évaluation ». (Au terminal, tout se fait sauf la protection contre la falsification, qui se règle dans le portail.)",
      ],
      solution: {
        'ADM-QL01': [
          "Get-Service -Name Sense",
          "Start-Service -Name Sense",
          "Get-MpComputerStatus | Select-Object AntivirusSignatureAge,IsTamperProtected,RealTimeProtectionEnabled",
          "Get-MpPreference | Select-Object ExclusionPath",
          "Update-MpSignature",
          "Remove-MpPreference -ExclusionPath C:\\Users",
          "Remove-MpPreference -ExclusionPath C:\\Temp",
          "Start-MpScan -ScanType QuickScan",
          "Invoke-HardeningKitty -Mode Audit -FileFindingList C:\\Tools\\HardeningKitty\\lists\\finding_list_aurora_socle.csv -Report",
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
        '<li>Vérifie la remontée des événements de test dans la chronologie de l’appareil ou avec <code>Get-WinEvent</code>.</li>' +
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
        "Appareils → ADM-QL01 : « Resynchroniser le capteur ».",
        "Recommandations de sécurité : « Corriger » sur « Déployer la configuration Sysmon ciblée », « Auditer la création de processus (4688) » et « Transférer les journaux vers le collecteur central ».",
        "Vérifier dans l’onglet Chronologie (ou avec Get-WinEvent) que les événements de test 1, 3, 13 et 4688 sont arrivés.",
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
        '<p>L’alerte de gravité élevée <code>A17</code> (incident 1417) vient de tomber sur le poste commercial <code>COM-TH01</code> (Thomas). Un document Word (<code>Invitation.docm</code>) a lancé un interpréteur PowerShell avec des arguments masqués, suivi d’une tentative de connexion sortante bloquée par le proxy.</p>' +
        '<ul>' +
        '<li>Affecte l’alerte <code>A17</code> à <b>Quentin</b> (<code>quentin@aurora-sport.fr</code>).</li>' +
        '<li>Inspecte l’histoire de l’alerte (arbre de processus) et marque comme preuves la création de <code>powershell.exe</code> (PID 4312) et sa connexion réseau vers <code>192.0.2.44:443</code>.</li>' +
        '<li>Classe l’alerte en <b>Vrai positif</b> avec la technique MITRE ATT&amp;CK <code>T1059.001</code>.</li>' +
        '<li>Rédige un commentaire d’enquête synthétique (au moins 12 caractères) pour le dossier <code>INC-417</code>.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte A17 affectée à Quentin',
          c: (L) => L.alerts.A17.owner === 'Quentin',
        },
        {
          t: 'Création du processus powershell.exe (PID 4312) marquée comme preuve sur A17',
          c: (L) => PW.has(L, 'A17', 1, 4312),
        },
        {
          t: 'Connexion réseau de PID 4312 vers 192.0.2.44 marquée comme preuve sur A17',
          c: (L) => PW.has(L, 'A17', 3, 4312),
        },
        {
          t: 'Alerte A17 classée Vrai positif avec la technique MITRE T1059.001',
          c: (L) =>
            L.alerts.A17.classification === 'Incident' &&
            L.alerts.A17.mapping === 'T1059.001' &&
            (L.alerts.A17.status === 'Qualifiée' || L.alerts.A17.status === 'Clôturée'),
        },
        {
          t: 'Commentaire d’enquête ajouté à l’alerte A17',
          c: (L) => L.alerts.A17.notes.length > 0,
        },
      ],
      hints: [
        "Ouvre <b>Incidents et alertes → Alertes</b> puis « Une application Office a lancé un processus PowerShell suspect » (A17). L’<b>histoire de l’alerte</b> montre <code>explorer.exe → WINWORD.EXE → powershell.exe (4312)</code>.",
        "Clique sur le drapeau <b>Marquer l’événement</b> du nœud <code>powershell.exe</code> (4312) et de son événement <b>Connexion réseau</b> vers <code>192.0.2.44:443</code>. Au terminal, une requête <code>Start-MgSecurityHuntingQuery</code> sur <code>DeviceProcessEvents</code> (<code>ProcessId == 4312</code>) puis <code>DeviceNetworkEvents</code> (<code>InitiatingProcessId == 4312</code>) rattache ces lignes à l’incident.",
        "<b>Gérer l’alerte</b> : affecte-la à <code>quentin@aurora-sport.fr</code>, classification <b>Vrai positif — Logiciel malveillant</b>, balise <code>T1059.001</code>. Au terminal : <code>Connect-MgGraph -Scopes SecurityAlert.ReadWrite.All,ThreatHunting.Read.All</code>, puis <code>Update-MgSecurityAlertV2 -AlertId A17 -AssignedTo quentin@aurora-sport.fr -Status inProgress</code> et <code>-Classification truePositive -Determination malware</code>.",
        "Ajoute un commentaire d’au moins 12 caractères dans le même volet, ou <code>Invoke-MgGraphRequest -Method POST -Uri 'v1.0/security/alerts_v2/A17/comments'</code>. La classification exige un responsable et au moins un événement marqué.",
      ],
      solutionSteps: [
        "Incidents et alertes → Alertes → A17 (« Une application Office a lancé un processus PowerShell suspect »).",
        "Dans l’histoire de l’alerte, « Marquer l’événement » sur powershell.exe (4312) et sur sa connexion réseau vers 192.0.2.44:443.",
        "Gérer l’alerte : affecter à quentin@aurora-sport.fr.",
        "Classification « Vrai positif — Logiciel malveillant », balise MITRE T1059.001.",
        "Commentaire : Invitation.docm → powershell.exe (4312) → 192.0.2.44:443, puis Enregistrer.",
      ],
      solution: {
        'ADM-QL01': [
          "Connect-MgGraph -Scopes SecurityAlert.ReadWrite.All,ThreatHunting.Read.All",
          "Get-MgSecurityAlertV2 -AlertId A17",
          "Update-MgSecurityAlertV2 -AlertId A17 -AssignedTo quentin@aurora-sport.fr -Status inProgress",
          "$q = 'DeviceProcessEvents | where DeviceName =~ \"com-th01.aurora.local\" and ProcessId == 4312'",
          "(Start-MgSecurityHuntingQuery -Query $q).Results | Format-Table Timestamp,FileName,ProcessId,InitiatingProcessFileName",
          "$q = 'DeviceNetworkEvents | where DeviceName =~ \"com-th01.aurora.local\" and InitiatingProcessId == 4312'",
          "(Start-MgSecurityHuntingQuery -Query $q).Results | Format-Table Timestamp,ActionType,RemoteIP,RemotePort",
          "Update-MgSecurityAlertV2 -AlertId A17 -Classification truePositive -Determination malware",
          "Invoke-MgGraphRequest -Method POST -Uri 'v1.0/security/alerts_v2/A17/comments' -Body @{ '@odata.type' = 'microsoft.graph.security.alertComment'; comment = 'Invitation.docm : WINWORD lance powershell.exe (PID 4312) vers 192.0.2.44:443, refusé par le proxy.' }",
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
        '<p>L’incident <code>INC-417</code> sur <code>COM-TH01</code> est avéré. Tu dois maintenant dérouler les actions de réponse de Defender for Endpoint sans détruire les preuves : isoler l’appareil, collecter le package d’examen (ou une session de réponse en direct), valider la correction par une analyse complète, libérer l’appareil, puis résoudre <code>A17</code>.</p>' +
        '<ul>' +
        '<li>Assure-toi que <code>A17</code> est affectée, étayée par au moins un événement marqué, classée <b>Vrai positif</b> (<code>T1059.001</code>) et commentée.</li>' +
        '<li>Depuis la page de l’appareil <code>COM-TH01</code> (ou l’API Defender for Endpoint), mentionne <code>INC-417</code> dans le commentaire de chaque action.</li>' +
        '<li>Passe l’alerte <code>A17</code> à l’état <b>Résolu</b> une fois la correction validée.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte A17 classée Vrai positif (T1059.001), avec preuve marquée et commentaire',
          c: (L) =>
            L.alerts.A17.classification === 'Incident' &&
            L.alerts.A17.mapping === 'T1059.001' &&
            L.alerts.A17.evidence.length > 0 &&
            L.alerts.A17.notes.length > 0,
        },
        {
          t: 'COM-TH01 isolé avec le ticket INC-417 en commentaire',
          c: (L) => host(L, 'COM-TH01').response.some((r) => r.action === 'Isoler' && r.detail === 'INC-417'),
        },
        {
          t: 'Package d’examen collecté sur COM-TH01 sous INC-417',
          c: (L) => !!host(L, 'COM-TH01').capture && host(L, 'COM-TH01').capture.ticket === 'INC-417',
        },
        {
          t: 'Canal de réponse refermé (aucune session de réponse en direct ouverte)',
          c: (L) =>
            !host(L, 'COM-TH01').session &&
            host(L, 'COM-TH01').response.some((r) => r.action === 'Fermer'),
        },
        {
          t: 'Correction validée par une analyse complète et COM-TH01 libéré de l’isolement',
          c: (L) => host(L, 'COM-TH01').cleared && !host(L, 'COM-TH01').isolated,
        },
        {
          t: 'Alerte A17 résolue',
          c: (L) => L.alerts.A17.status === 'Clôturée',
        },
      ],
      hints: [
        "La validation exige que A17 soit classée <b>Vrai positif</b>, avec au moins un événement marqué et un commentaire : fais-le d’abord dans <b>Gérer l’alerte</b> (ou avec <code>Update-MgSecurityAlertV2</code>).",
        "Page de l’appareil <b>COM-TH01</b> : <b>Isoler l’appareil</b> avec un commentaire qui contient <code>INC-417</code>, puis <b>Collecter le package d’examen</b> (ou une <b>session de réponse en direct</b> : <code>collect</code> puis <code>exit</code>).",
        "<b>Lancer une analyse antivirus</b> en <b>analyse complète</b> (commentaire <code>INC-417</code>) valide la correction ; ensuite seulement <b>Libérer de l’isolement</b>. Au terminal : <code>Connect-AzAccount</code>, <code>Get-AzAccessToken -ResourceUrl https://api.securitycenter.microsoft.com -AsSecureString</code>, puis <code>Invoke-RestMethod</code> sur <code>…/machines/{id}/isolate</code>, <code>collectInvestigationPackage</code>, <code>runAntiVirusScan</code> et <code>unisolate</code>.",
        "Termine par <b>Gérer l’alerte → État : Résolu</b>, ou <code>Update-MgSecurityAlertV2 -AlertId A17 -Status resolved</code>.",
      ],
      solutionSteps: [
        "A17 : « Marquer l’événement » sur powershell.exe (4312), puis Gérer l’alerte → affecter à quentin@aurora-sport.fr, Vrai positif, balise T1059.001, commentaire.",
        "Appareils → COM-TH01 : « Isoler l’appareil » (commentaire « INC-417 … »), puis « Collecter le package d’examen » (INC-417).",
        "« Lancer une analyse antivirus » → Analyse complète (INC-417), puis « Libérer de l’isolement » (INC-417).",
        "Gérer l’alerte A17 → État : Résolu.",
      ],
      solution: {
        'ADM-QL01': [
          "Connect-MgGraph -Scopes SecurityAlert.ReadWrite.All,ThreatHunting.Read.All",
          "Update-MgSecurityAlertV2 -AlertId A17 -AssignedTo quentin@aurora-sport.fr -Status inProgress",
          "$q = 'DeviceProcessEvents | where DeviceName =~ \"com-th01.aurora.local\" and ProcessId == 4312'",
          "(Start-MgSecurityHuntingQuery -Query $q).Results | Format-Table Timestamp,FileName,ProcessId,InitiatingProcessFileName",
          "Update-MgSecurityAlertV2 -AlertId A17 -Classification truePositive -Determination malware",
          "Invoke-MgGraphRequest -Method POST -Uri 'v1.0/security/alerts_v2/A17/comments' -Body @{ '@odata.type' = 'microsoft.graph.security.alertComment'; comment = 'INC-417 : poste isolé, package d’examen collecté, analyse complète sans menace active.' }",
          "Connect-AzAccount -Tenant aurora-sport.fr",
          "$tok = (Get-AzAccessToken -ResourceUrl https://api.securitycenter.microsoft.com -AsSecureString).Token",
          "$api = 'https://api.securitycenter.microsoft.com/api'",
          "$m = (Invoke-RestMethod -Uri \"$api/machines\" -Authentication Bearer -Token $tok).value | Where-Object computerDnsName -eq 'com-th01.aurora.local'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/isolate\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-417 isolement complet\",\"IsolationType\":\"Full\"}'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/collectInvestigationPackage\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-417 collecte du package d examen\"}'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/runAntiVirusScan\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-417 controle apres nettoyage\",\"ScanType\":\"Full\"}'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/unisolate\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-417 correction validee, fin d isolement\"}'",
          "(Invoke-RestMethod -Uri \"$api/machineactions\" -Authentication Bearer -Token $tok).value | Format-Table type,status,requestorComment",
          "Update-MgSecurityAlertV2 -AlertId A17 -Status resolved",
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
        '<p>La règle <code>R17</code> (Office → PowerShell) a aussi déclenché l’alerte <code>A21</code> sur <code>BIL-07</code>. Léa confirme que le classeur <code>Ventes.xlsm</code> est un export quotidien autorisé par le changement <code>CHG-221</code> et signé par <code>Aurora BI</code>. Plutôt que de désactiver <code>R17</code>, tu vas classer <code>A21</code> en activité attendue, créer une règle d’ajustement strictement bornée (révision ≤ 7 jours) puis réexécuter et enregistrer <code>R17</code>.</p>' +
        '<ul>' +
        '<li>Affecte <code>A21</code>, marque le processus <code>powershell.exe</code> (PID 6312), classe-la <b>Informatif, activité attendue</b> (<code>T1059.001</code>), commente avec <code>CHG-221</code> et résous <code>A21</code>.</li>' +
        '<li>Dans <b>Paramètres → Ajustement des alertes</b>, crée la règle ciblée sur <code>A21</code> avec la référence <code>CHG-221</code> (révision ≤ 7 jours).</li>' +
        '<li>Réexécute puis enregistre la règle personnalisée <code>R17</code> en vérifiant que <code>BIL-07</code> est supprimé par l’ajustement tandis que <code>COM-TH01</code> et <code>BIL-08</code> génèrent toujours une alerte.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte A21 affectée et powershell.exe (PID 6312) marqué comme preuve',
          c: (L) => L.alerts.A21.owner !== 'Non attribuée' && PW.has(L, 'A21', 1, 6312),
        },
        {
          t: 'Alerte A21 classée « Informatif, activité attendue », commentée (CHG-221) et résolue',
          c: (L) =>
            L.alerts.A21.classification === 'Activité autorisée' &&
            L.alerts.A21.notes.length > 0 &&
            L.alerts.A21.status === 'Clôturée',
        },
        {
          t: 'Règle d’ajustement active sur A21 / BIL-07 pour CHG-221 (révision ≤ 7 jours)',
          c: (L) =>
            L.exceptions.some(
              (e) => e.alert === 'A21' && e.host === 'BIL-07' && e.ref === 'CHG-221' && e.expires > L.now,
            ),
        },
        {
          t: 'Règle R17 enregistrée après exécution, BIL-07 supprimé par l’ajustement',
          c: (L) =>
            Array.isArray(L.rules.R17.result) &&
            L.rules.R17.result.some((h) => h.host === 'BIL-07' && h.decision === 'Journal seul'),
        },
        {
          t: 'Vrais positifs (COM-TH01 et BIL-08) toujours en alerte sur R17',
          c: (L) =>
            Array.isArray(L.rules.R17.result) &&
            L.rules.R17.result.some((h) => h.host === 'COM-TH01' && h.decision === 'Alerte') &&
            L.rules.R17.result.some((h) => h.host === 'BIL-08' && h.decision === 'Alerte'),
        },
      ],
      hints: [
        "Ouvre l’alerte A21 (BIL-07) : dans l’histoire de l’alerte, <code>powershell.exe</code> (6312) est lancé par <code>EXCEL.EXE</code> avec un script signé <code>Aurora BI</code>. Marque l’événement.",
        "<b>Gérer l’alerte</b> : affecte-la, classification <b>Informatif, activité attendue</b>, balise <code>T1059.001</code>, commentaire citant <code>CHG-221</code>, état <b>Résolu</b>. Au terminal : <code>-Classification informationalExpectedActivity -Determination lineOfBusinessApplication</code>.",
        "<b>Paramètres → Ajustement des alertes</b> : alerte <code>A21</code>, référence <code>CHG-221</code>, révision sous <code>7</code> jours. Au terminal : <code>edrctl exception add A21 -Reference CHG-221 -Days 7</code>.",
        "<b>Repérage → Règles de détection personnalisées → R17</b> : <b>Exécuter la requête</b> (BIL-07 doit apparaître « Supprimée par ajustement »), puis <b>Enregistrer</b>. Au terminal : <code>edrctl rule replay R17 -Window 60</code> puis <code>edrctl rule publish R17 -Window 60</code>.",
      ],
      solutionSteps: [
        "Alerte A21 : « Marquer l’événement » sur powershell.exe (6312), puis Gérer l’alerte → affecter, « Informatif, activité attendue », balise T1059.001, commentaire CHG-221, État : Résolu.",
        "Paramètres → Ajustement des alertes : A21, CHG-221, 7 jours → Enregistrer la règle.",
        "Règles de détection personnalisées → R17 : « Exécuter la requête » puis « Enregistrer ».",
      ],
      solution: {
        'ADM-QL01': [
          "Connect-MgGraph -Scopes SecurityAlert.ReadWrite.All,ThreatHunting.Read.All",
          "$q = 'DeviceProcessEvents | where DeviceName =~ \"bil-07.aurora.local\" and ProcessId == 6312'",
          "(Start-MgSecurityHuntingQuery -Query $q).Results | Format-Table Timestamp,FileName,ProcessId,InitiatingProcessFileName",
          "Update-MgSecurityAlertV2 -AlertId A21 -AssignedTo quentin@aurora-sport.fr -Status inProgress",
          "Update-MgSecurityAlertV2 -AlertId A21 -Classification informationalExpectedActivity -Determination lineOfBusinessApplication",
          "Invoke-MgGraphRequest -Method POST -Uri 'v1.0/security/alerts_v2/A21/comments' -Body @{ '@odata.type' = 'microsoft.graph.security.alertComment'; comment = 'Export Ventes.xlsm signé Aurora BI, autorisé par CHG-221 sur BIL-07 uniquement.' }",
          "Update-MgSecurityAlertV2 -AlertId A21 -Status resolved",
          "edrctl exception add A21 -Reference CHG-221 -Days 7",
          "edrctl rule replay R17 -Window 60",
          "edrctl rule publish R17 -Window 60",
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
        '<p>Avant d’étendre le durcissement au reste du parc, <code>ADM-QL01</code> doit atteindre 100 % de conformité sur le profil <b>Aurora · Socle</b> (CIS Level 1 + guide ANSSI). Attention aux dépendances : BitLocker exige d’abord la vérification du séquestre externe, et certains réglages (Protection LSA, correctifs) ne prennent effet qu’après un redémarrage en fenêtre de maintenance.</p>' +
        '<ul>' +
        '<li>Rétablis la visibilité et la prévention : capteur, renseignements de sécurité, protection contre la falsification, Sysmon, audit 4688, transfert des journaux, purge des exclusions.</li>' +
        '<li>Sauvegarde la clé de récupération dans Microsoft Entra ID puis reprends la protection <b>BitLocker</b>.</li>' +
        '<li>Active le <b>pare-feu Windows</b> sur le profil Public, le verrouillage après 10 min d’inactivité (<code>InactivityTimeoutSecs</code>), la <b>protection LSA</b> et les <b>mises à jour</b>.</li>' +
        '<li>Redémarre <code>ADM-QL01</code>, vérifie l’événement <code>Wininit 12</code> et fige une évaluation <b>Socle</b> à 100 %.</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Visibilité et prévention conformes (capteur, signatures, protection contre la falsification, Sysmon, 4688, transfert, 0 exclusion)',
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
          t: 'Clé de récupération sauvegardée et volume système BitLocker protégé',
          c: (L) => adm(L).settings.escrow === 'Vérifié' && adm(L).settings.bitlocker === 'Protégé',
        },
        {
          t: 'Pare-feu Windows actif sur tous les profils et verrouillage après 10 min d’inactivité',
          c: (L) => adm(L).settings.firewall === 'Actif' && adm(L).settings.screen === '10 min',
        },
        {
          t: 'Protection LSA et mises à jour appliquées après redémarrage (aucun changement en attente)',
          c: (L) =>
            adm(L).settings.lsa === 'Actif' &&
            adm(L).settings.updates === 'Installés' &&
            adm(L).boot >= 1 &&
            Object.keys(adm(L).pending).length === 0,
        },
        {
          t: 'Événement Wininit 12 (LSASS démarré en processus protégé) présent dans la chronologie',
          c: (L) => L.timeline.some((x) => x.name === 'ADM-QL01' && x.origin === 'WinInit' && x.code === 12),
        },
        {
          t: 'Évaluation Socle à 100 % enregistrée pour ADM-QL01',
          c: (L) => PW.measureValid(L, adm(L), 'Socle'),
        },
      ],
      hints: [
        "Onglet <b>Conformité aux bases de référence</b> d’ADM-QL01, profil <b>Aurora · Socle</b> : la liste des configurations non conformes est ta feuille de route (l’onglet <b>Recommandations de sécurité</b> propose <b>Corriger</b>).",
        "Sauvegarde la clé avant de reprendre BitLocker : <code>BackupToAAD-BitLockerKeyProtector</code> exige le <code>-KeyProtectorId</code> du protecteur <code>RecoveryPassword</code>, lu avec <code>Get-BitLockerVolume</code>.",
        "Protection LSA et mises à jour passent en <i>Redémarrage en attente</i> : bouton <b>Redémarrer</b> de la page de l’appareil, ou <code>Restart-Computer -Force</code>. La protection contre la falsification se règle dans le portail (<b>Corriger</b> ou <b>Paramètres → Fonctionnalités avancées</b>).",
        "Après le redémarrage, <b>Lancer l’évaluation</b> (profil Socle), ou <code>Invoke-HardeningKitty -Mode Audit -FileFindingList C:\\Tools\\HardeningKitty\\lists\\finding_list_aurora_socle.csv -Report</code>.",
      ],
      solutionSteps: [
        "Appareils → ADM-QL01 : « Resynchroniser le capteur », puis Recommandations de sécurité → « Corriger » : renseignements de sécurité, falsification, Sysmon, création de processus, transfert des journaux ; Configuration de sécurité : supprimer les 2 exclusions.",
        "« Corriger » dans cet ordre : sauvegarde de la clé BitLocker, BitLocker, pare-feu, verrouillage de session, protection LSA, mises à jour.",
        "Bouton « Redémarrer » de la page de l’appareil (l’événement Wininit 12 apparaît dans la chronologie).",
        "Conformité aux bases de référence → profil Aurora · Socle → « Lancer l’évaluation » (100 %).",
      ],
      solution: {
        'ADM-QL01': [
          "Start-Service -Name Sense",
          "Update-MpSignature",
          "sysmon64 -c C:\\Sysmon\\sysmon-cible.xml",
          "auditpol /set /subcategory:\"Process Creation\" /success:enable",
          "reg add HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Audit /v ProcessCreationIncludeCmdLine_Enabled /t REG_DWORD /d 1 /f",
          "wecutil cs C:\\WEF\\aurora-central.xml",
          "Remove-MpPreference -ExclusionPath C:\\Users",
          "Remove-MpPreference -ExclusionPath C:\\Temp",
          "manage-bde -status C:",
          "$kp = (Get-BitLockerVolume -MountPoint C:).KeyProtector | Where-Object KeyProtectorType -eq RecoveryPassword",
          "BackupToAAD-BitLockerKeyProtector -MountPoint C: -KeyProtectorId $kp.KeyProtectorId",
          "Resume-BitLocker -MountPoint C:",
          "Get-NetFirewallProfile | Select-Object Name,Enabled",
          "Set-NetFirewallProfile -Profile Public -Enabled True",
          "reg add HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System /v InactivityTimeoutSecs /t REG_DWORD /d 600 /f",
          "reg add HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa /v RunAsPPL /t REG_DWORD /d 1 /f",
          "Install-WindowsUpdate -AcceptAll -IgnoreReboot",
          "Restart-Computer -Force",
          "Get-WinEvent -FilterHashtable @{LogName=\"System\"; Id=12} -MaxEvents 3",
          "Invoke-HardeningKitty -Mode Audit -FileFindingList C:\\Tools\\HardeningKitty\\lists\\finding_list_aurora_socle.csv -Report",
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
        '<p>La règle ASR <b>Enfants Office</b> (<code>D4F940AB-401B-4EFC-AADC-AD5F3C50688A</code>) bloque les processus enfants lancés par Word ou Excel. Elle est actuellement en mode <b>Audit</b> sur les 6 postes. Un passage brutal en blocage casserait les exports métier : tu dois la déployer groupe d’appareils par groupe (<b>Pilote</b> → <b>Siège</b> → <b>Stade</b>) en suivant le cycle <i>Tester → Corriger le conflit → Retester → Promouvoir</i>.</p>' +
        '<ul>' +
        '<li>Rétablis d’abord le capteur EDR sur <code>ADM-QL01</code> pour rendre le groupe <b>Pilote</b> joignable.</li>' +
        '<li>Dans <b>Stratégies de sécurité des points de terminaison</b>, teste le groupe <b>Pilote</b> pour l’ASR : un conflit d’export Office remonte. Déploie la correction métier, relance le test puis promeus <b>Pilote</b> en blocage.</li>' +
        '<li>Répète la démarche sur le groupe <b>Siège</b>, puis sur le groupe <b>Stade</b>.</li>' +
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
        "Tant que le capteur d’<code>ADM-QL01</code> se tait, le groupe <b>Pilote</b> refuse tout déploiement : rétablis-le d’abord (<code>Start-Service -Name Sense</code>).",
        "Ouvre <b>Points de terminaison → Gestion de la configuration → Stratégies de sécurité des points de terminaison</b>. Sur la carte <b>Règles de réduction de la surface d’attaque</b>, clique sur <b>Tester</b> pour le groupe <b>Pilote</b> : un conflit apparaît. Au terminal, la lecture des audits <code>Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational'; Id=1122}</code> fait la même recette sur ADM-QL01.",
        "Clique sur <b>Corriger</b>, puis de nouveau sur <b>Tester</b> (la correction efface l’ancien résultat), puis sur <b>Promouvoir</b>.",
        "Même séquence pour <b>Siège</b> puis <b>Stade</b>. Au terminal : <code>edrctl ring asr Siège -Steps Tester,Corriger,Tester,Promouvoir</code>.",
      ],
      solutionSteps: [
        "Appareils → ADM-QL01 : « Resynchroniser le capteur ».",
        "Stratégies de sécurité des points de terminaison → Règles de réduction de la surface d’attaque → groupe Pilote : Tester → Corriger → Tester → Promouvoir.",
        "Groupe Siège : Tester → Corriger → Tester → Promouvoir.",
        "Groupe Stade : Tester → Corriger → Tester → Promouvoir.",
      ],
      solution: {
        'ADM-QL01': [
          "Start-Service -Name Sense",
          "Get-MpPreference | Select-Object AttackSurfaceReductionRules_Ids,AttackSurfaceReductionRules_Actions",
          "Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational'; Id=1122}",
          "edrctl ring asr Pilote -Steps Corriger,Tester,Promouvoir",
          "Get-MpPreference | Select-Object AttackSurfaceReductionRules_Actions",
          "edrctl ring asr Siège -Steps Tester,Corriger,Tester,Promouvoir",
          "edrctl ring asr Stade -Steps Tester,Corriger,Tester,Promouvoir",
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
        '<li><b>Incident 1431 · alerte A31 (INC-431)</b> : trie, marque les preuves (processus + réseau), classe en <b>Vrai positif</b> (<code>T1059.001</code>), commente, confine <code>BIL-08</code> (isoler → collecter le package d’examen → analyse complète → libérer) et résous <code>A31</code>.</li>' +
        '<li><b>Détection</b> : enregistre la règle personnalisée <code>R31</code> avec une fenêtre resserrée (≤ 30 s) après l’avoir exécutée.</li>' +
        '<li><b>Durcissement Renforcé d’ADM-QL01</b> : atteins 100 % sur le profil <b>Aurora · Renforcé</b> (Credential Guard, signature SMB, exercice de restauration, ASR, AppLocker, WDAC et redémarrage compris) et fige l’évaluation.</li>' +
        '<li><b>Déploiement WDAC</b> : promeus <b>App Control for Business</b> en mode <b>Appliqué</b> sur les 3 groupes (<b>Pilote</b> → <b>Siège</b> → <b>Stade</b>, en corrigeant le conflit de pilote d’impression sur <b>Stade</b>).</li>' +
        '</ul>',
      objectives: [
        {
          t: 'Alerte A31 (BIL-08) affectée, preuves PID 7312 (processus + réseau) marquées, classée Vrai positif (T1059.001)',
          c: (L) =>
            L.alerts.A31.owner !== 'Non attribuée' &&
            PW.has(L, 'A31', 1, 7312) &&
            PW.has(L, 'A31', 3, 7312) &&
            L.alerts.A31.classification === 'Incident' &&
            L.alerts.A31.mapping === 'T1059.001',
        },
        {
          t: 'Réponse complète sur BIL-08 (package d’examen INC-431, correction validée, libération) et A31 résolue',
          c: (L) =>
            !!host(L, 'BIL-08').capture &&
            host(L, 'BIL-08').cleared &&
            !host(L, 'BIL-08').isolated &&
            L.alerts.A31.status === 'Clôturée',
        },
        {
          t: 'Règle R31 enregistrée avec une fenêtre de corrélation ≤ 30 s',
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
          t: 'Évaluation Renforcé à 100 % enregistrée pour ADM-QL01',
          c: (L) => PW.measureValid(L, adm(L), 'Renforcé'),
        },
        {
          t: 'App Control for Business (WDAC) en mode Appliqué sur les 3 groupes (6/6 postes)',
          c: (L) => PW.hosts.every((n) => host(L, n).settings.wdac === 'Appliqué'),
        },
      ],
      hints: [
        "L’urgence d’abord : alerte <b>A31</b> (BIL-08). Marque <code>powershell.exe</code> (7312) et sa connexion réseau, affecte, classe <b>Vrai positif</b> (<code>T1059.001</code>), commente, puis sur l’appareil <b>BIL-08</b> : isoler, collecter le package d’examen, analyse complète, libérer (commentaire <code>INC-431</code>) et résous l’alerte.",
        "<b>Règles de détection personnalisées → R31</b> : fenêtre de <code>20</code> ou <code>30</code> secondes, <b>Exécuter la requête</b>, puis <b>Enregistrer</b> (ou <code>edrctl rule publish R31 -Window 30</code>).",
        "Sur <b>ADM-QL01</b>, profil <b>Aurora · Renforcé</b> : tous les contrôles Socle plus Credential Guard, signature SMB et exercice de restauration ; recette de l’ASR (avec correction), d’AppLocker et de WDAC dans l’onglet <b>Contrôle des applications</b> (ou <code>Get-WinEvent</code> sur 1122, 8003 et 3076), redémarrage, puis évaluation Renforcé.",
        "<b>Stratégies de sécurité des points de terminaison → App Control for Business</b> : promeus <b>Siège</b> (Tester → Promouvoir), puis <b>Stade</b> (Tester → Corriger le pilote d’impression → Tester → Promouvoir).",
      ],
      solutionSteps: [
        "A31 (BIL-08) : marquer powershell.exe (7312) et sa connexion réseau, Gérer l’alerte → affecter, Vrai positif, T1059.001, commentaire ; appareil BIL-08 : Isoler, Collecter le package d’examen, Analyse complète, Libérer (INC-431) ; A31 → Résolu.",
        "Règles de détection personnalisées → R31 : fenêtre 30 s, « Exécuter la requête » puis « Enregistrer ».",
        "ADM-QL01 : Resynchroniser le capteur, « Corriger » toutes les recommandations (clé BitLocker avant BitLocker), supprimer les exclusions, Contrôle des applications : ASR Tester → Corriger → Tester → Passer en mode bloc, AppLocker et WDAC Tester → Appliquer, Redémarrer, puis évaluation Renforcé.",
        "Stratégies de sécurité → App Control for Business : Siège Tester → Promouvoir, puis Stade Tester → Corriger → Tester → Promouvoir.",
      ],
      solution: {
        'ADM-QL01': [
          "Connect-MgGraph -Scopes SecurityAlert.ReadWrite.All,ThreatHunting.Read.All",
          "Update-MgSecurityAlertV2 -AlertId A31 -AssignedTo quentin@aurora-sport.fr -Status inProgress",
          "$q = 'DeviceProcessEvents | where DeviceName =~ \"bil-08.aurora.local\" and ProcessId == 7312'",
          "$r = Start-MgSecurityHuntingQuery -Query $q",
          "$q = 'DeviceNetworkEvents | where DeviceName =~ \"bil-08.aurora.local\" and InitiatingProcessId == 7312'",
          "$r = Start-MgSecurityHuntingQuery -Query $q",
          "Update-MgSecurityAlertV2 -AlertId A31 -Classification truePositive -Determination malware",
          "Invoke-MgGraphRequest -Method POST -Uri 'v1.0/security/alerts_v2/A31/comments' -Body @{ '@odata.type' = 'microsoft.graph.security.alertComment'; comment = 'INC-431 : invitation factice, powershell.exe (7312) vers 192.0.2.44:443 ; BIL-08 isolé, package collecté, analyse complète propre.' }",
          "Connect-AzAccount -Tenant aurora-sport.fr",
          "$tok = (Get-AzAccessToken -ResourceUrl https://api.securitycenter.microsoft.com -AsSecureString).Token",
          "$api = 'https://api.securitycenter.microsoft.com/api'",
          "$m = (Invoke-RestMethod -Uri \"$api/machines\" -Authentication Bearer -Token $tok).value | Where-Object computerDnsName -eq 'bil-08.aurora.local'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/isolate\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-431 isolement complet\",\"IsolationType\":\"Full\"}'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/collectInvestigationPackage\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-431 collecte du package d examen\"}'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/runAntiVirusScan\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-431 controle apres nettoyage\",\"ScanType\":\"Full\"}'",
          "Invoke-RestMethod -Method Post -Uri \"$api/machines/$($m.id)/unisolate\" -Authentication Bearer -Token $tok -ContentType application/json -Body '{\"Comment\":\"INC-431 correction validee, fin d isolement\"}'",
          "(Invoke-RestMethod -Uri \"$api/machineactions\" -Authentication Bearer -Token $tok).value | Format-Table type,status,requestorComment",
          "Update-MgSecurityAlertV2 -AlertId A31 -Status resolved",
          "edrctl rule replay R31 -Window 30",
          "edrctl rule publish R31 -Window 30",
          "Start-Service -Name Sense",
          "Update-MpSignature",
          "sysmon64 -c C:\\Sysmon\\sysmon-cible.xml",
          "auditpol /set /subcategory:\"Process Creation\" /success:enable",
          "reg add HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\Audit /v ProcessCreationIncludeCmdLine_Enabled /t REG_DWORD /d 1 /f",
          "wecutil cs C:\\WEF\\aurora-central.xml",
          "Remove-MpPreference -ExclusionPath C:\\Users",
          "Remove-MpPreference -ExclusionPath C:\\Temp",
          "manage-bde -status C:",
          "$kp = (Get-BitLockerVolume -MountPoint C:).KeyProtector | Where-Object KeyProtectorType -eq RecoveryPassword",
          "BackupToAAD-BitLockerKeyProtector -MountPoint C: -KeyProtectorId $kp.KeyProtectorId",
          "Resume-BitLocker -MountPoint C:",
          "Get-NetFirewallProfile | Select-Object Name,Enabled",
          "Set-NetFirewallProfile -Profile Public -Enabled True",
          "reg add HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System /v InactivityTimeoutSecs /t REG_DWORD /d 600 /f",
          "reg add HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa /v RunAsPPL /t REG_DWORD /d 1 /f",
          "Install-WindowsUpdate -AcceptAll -IgnoreReboot",
          "Get-SmbClientConfiguration | Select-Object RequireSecuritySignature",
          "Set-SmbClientConfiguration -RequireSecuritySignature $true -Force",
          "Get-CimInstance -Namespace root\\Microsoft\\Windows\\DeviceGuard -ClassName Win32_DeviceGuard",
          "reg add HKLM\\SYSTEM\\CurrentControlSet\\Control\\DeviceGuard /v EnableVirtualizationBasedSecurity /t REG_DWORD /d 1 /f",
          "edrctl recovery",
          "Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational'; Id=1122}",
          "edrctl repair asr",
          "Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-Windows Defender/Operational'; Id=1122}",
          "Set-MpPreference -AttackSurfaceReductionRules_Ids D4F940AB-401B-4EFC-AADC-AD5F3C50688A -AttackSurfaceReductionRules_Actions Enabled",
          "Get-AppLockerPolicy -Effective",
          "Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-AppLocker/EXE and DLL'; Id=8003}",
          "Set-AppLockerPolicy -XmlPolicy C:\\Policies\\AppLocker-Aurora-Enforce.xml",
          "New-CIPolicy -Level Publisher -FilePath C:\\Policies\\Aurora-WDAC.xml -UserPEs",
          "Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-CodeIntegrity/Operational'; Id=3076}",
          "Set-RuleOption -FilePath C:\\Policies\\Aurora-WDAC.xml -Option 3 -Delete",
          "ConvertFrom-CIPolicy -XmlFilePath C:\\Policies\\Aurora-WDAC.xml -BinaryFilePath C:\\Windows\\System32\\CodeIntegrity\\SIPolicy.p7b",
          "Restart-Computer -Force",
          "Invoke-HardeningKitty -Mode Audit -FileFindingList C:\\Tools\\HardeningKitty\\lists\\finding_list_aurora_renforce.csv -Report",
          "edrctl ring wdac Siège -Steps Tester,Promouvoir",
          "edrctl ring wdac Stade -Steps Tester,Corriger,Tester,Promouvoir",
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
