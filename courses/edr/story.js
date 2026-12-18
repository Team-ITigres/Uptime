(function (G) {
  'use strict';

  const say = (t, b) => ({ k: 'say', t, b });
  const quiz = (q, o, a, e, extra) => ({ k: 'quiz', q, o, a, e, ...(extra || {}) });
  const game = (g, t, b, opts) => ({ k: 'game', g, t, b, opts });
  const explore = (lab, consoleId, t, b, goal) => ({ k: 'explore', lab, console: consoleId, t, b, goal });
  const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
  const recap = (pts) => ({ k: 'recap', pts });

  G.COURSE = {
    termBanner:
      'PowerShell 7 simulé sur ADM-QL01 : Defender, BitLocker, Microsoft Graph, Az.Accounts et HardeningKitty. Get-Help <commande> -Examples, Tab pour compléter.',
    ach: [
      ['edr-capteur', 'Capteur rétabli', 'Rétablir la télémétrie EDR, la protection contre la falsification et purger les exclusions dangereuses.'],
      ['edr-sysmon', 'Télémétrie fine', 'Activer Sysmon ciblé, l’audit 4688 et le transfert centralisé vers mon01.'],
      ['edr-triage', 'Œil du SOC', 'Analyser un arbre de processus, marquer les preuves et classer A17 en vrai positif.'],
      ['edr-live', 'Confinement propre', 'Isoler COM-TH01, collecter les traces en réponse en direct et clôturer INC-417.'],
      ['edr-bruit', 'Zéro angle mort', 'Traiter l’activité attendue A21 par un ajustement borné et réenregistrer R17 après exécution.'],
      ['edr-socle', 'Socle CIS 100 %', 'Durcir BitLocker, pare-feu, LSA Protection et valider la mesure Socle sur ADM-QL01.'],
      ['edr-asr', 'Maître des anneaux', 'Déployer la règle ASR Enfants Office en blocage sur Pilote, Siège et Stade.'],
      ['edr-boss', 'Gardien d’Aurora', 'Contenir la crise critique BIL-08, valider le profil Renforcé et déployer WDAC.'],
    ],
    missionAch: {
      'edr-1': 'edr-capteur',
      'edr-2': 'edr-sysmon',
      'edr-3': 'edr-triage',
      'edr-4': 'edr-live',
      'edr-5': 'edr-bruit',
      'edr-6': 'edr-socle',
      'edr-7': 'edr-asr',
      'edr-8': 'edr-boss',
    },
  };

  G.CHAPTERS = [
    // =================================================================== c0 Prologue
    {
      id: 'c0',
      name: 'Prologue',
      title: 'Pourquoi l’antivirus ne suffit plus',
      mins: 15,
      pitch: 'Comprendre la différence entre AV, EDR et XDR, et découvrir le portail Microsoft Defender du parc Aurora.',
      learn: [
        'Distinguer antivirus traditionnel (AV), EDR et XDR par leurs sources de données et capacités',
        'Identifier les limites de la détection par signatures face aux techniques sans fichier',
        'Prendre en main le portail Microsoft Defender et son lien avec le parc Aurora',
      ],
      scenes: [
        say(
          'Mardi 15 décembre 2026, 9 h 30',
          '<p>Karim, le DSI d’Aurora, t’appelle devant le mur d’écrans : <i>« Notre antivirus est installé partout, mais ce matin un commercial a ouvert une pièce jointe Word qui a lancé PowerShell. Aucune alerte antivirus n’a bloqué le fichier. »</i></p>' +
            '<p>Bienvenue dans le monde réel de la défense des postes de travail. Un binaire légitime de Windows comme <code>powershell.exe</code> ou <code>mshta.exe</code> est signé par Microsoft : aucun antivirus par signature ne le classe comme virus. C’est exactement pour observer et stopper ces enchaînements anormaux que l’<b>EDR</b> (<i>Endpoint Detection and Response</i>) existe.</p>' +
            '<div class="tip">Ce cours adopte une posture strictement défensive : détecter, trier, contenir, puis durcir les postes selon les référentiels CIS Benchmarks et les guides de l’ANSSI.</div>',
        ),
        quiz(
          "À ton avis, pourquoi un antivirus classique laisse-t-il souvent passer un document Word qui exécute une commande PowerShell ?",
          [
            "Parce que la macro du document est chiffrée et qu’un antivirus ne peut pas lire le contenu d’un fichier .docm protégé",
            "Parce que WINWORD.EXE et powershell.exe sont des binaires légitimes signés par Microsoft : il n’y a rien à reconnaître comme malveillant",
            "Parce que l’analyse à l’accès ne porte que sur les exécutables téléchargés, pas sur les documents Office ouverts depuis Outlook",
          ],
          1,
          "C’est le principe du <i>Living off the Land</i> : l’attaquant détourne des outils présents et signés. Sans analyse comportementale de la relation parent → enfant, rien ne semble anormal. Le chiffrement de la macro n’est pas la raison : AMSI inspecte le code VBA au moment de son exécution. Et les documents sont bien analysés à l’ouverture ; c’est l’enchaînement de processus qui échappe à une signature.",
          { try: true },
        ),
        say(
          'Signature ou comportement : deux façons de repérer le danger',
          '<p>Un antivirus classique travaille comme un vigile avec un classeur de photos de voleurs connus. Chaque fichier a une <b>empreinte</b> (un <i>hash</i>, sa « photo » calculée à partir de son contenu) : si elle figure dans la liste des <b>signatures</b> malveillantes, le fichier est bloqué. Rapide et fiable… pour ce qui est déjà connu.</p>' +
            '<p>Ce matin, aucune photo ne correspondait : <code>WINWORD.EXE</code> et <code>powershell.exe</code> sont d’honnêtes outils Windows. Ce qui cloche, c’est leur <b>comportement</b> : Word n’a aucune raison de lancer un interpréteur caché qui appelle Internet. La <b>détection comportementale</b> regarde les actes, pas les visages.</p>',
        ),
        game(
          'sort',
          'Signature ou comportement ?',
          'Pour chaque cas vécu chez Aurora, quelle méthode le repère ?',
          {
            cats: ['Signature (empreinte connue)', 'Comportement (enchaînement anormal)'],
            items: [
              ['Un fichier facture.exe dont l’empreinte figure dans la liste des maliciels connus', 0, 'L’empreinte est déjà fichée : une simple comparaison suffit.'],
              ['Word lance powershell.exe en fenêtre cachée sur le poste de Thomas', 1, 'Deux binaires légitimes, aucune empreinte suspecte : seule la relation parent → enfant est anormale.'],
              ['Un ancien virus de clé USB recopié tel quel sur un poste du stade', 0, 'Un fichier connu et inchangé est reconnu par sa signature.'],
              ['Un compte de caisse se met à lire la mémoire du processus qui garde les mots de passe', 1, 'Aucun fichier nouveau : c’est l’action elle-même qui trahit l’attaque.'],
              ['Le même rançongiciel, recompilé hier : son empreinte est inédite, mais il chiffre 300 fichiers en 10 secondes', 1, 'Recompiler change l’empreinte, pas la méthode : le chiffrement en rafale se voit au comportement.'],
            ],
          },
        ),
        say(
          'AV vs EDR vs XDR : trois niveaux de visibilité',
          '<p>Dans les offres de sécurité, trois sigles reviennent sans cesse. Ils ne se remplacent pas : ils s’empilent.</p>' +
            '<div class="idgrid">' +
            '<div><b>AV / EPP (Antivirus)</b><span>Prévention locale à l’accès fichier : signatures, heuristiques et réputation cloud. Bloquant par défaut, mais peu de contexte d’enquête.</span></div>' +
            '<div><b>EDR (Poste de travail)</b><span>Enregistreur de vol continu : processus, réseau, registre, fichiers, arbre d’exécution, isolement réseau et réponse en direct (<i>Live Response</i>).</span></div>' +
            '<div><b>XDR (Corrélation étendue)</b><span>Corrèle l’EDR avec d’autres domaines : messagerie, identité (Entra ID / AD), pare-feu et cloud pour relier un courriel malveillant à une connexion poste.</span></div>' +
            '</div>' +
            '<p>Chez Aurora, le portail <b>Microsoft Defender</b> (<code>security.microsoft.com</code>) centralise la télémétrie de Defender for Endpoint, les incidents et la conformité aux bases de référence CIS de 6 postes représentatifs, répartis en trois groupes d’appareils : <code>ADM-QL01</code> (Pilote), <code>COM-TH01</code> et <code>SD-LEA01</code> (Siège), <code>BIL-07</code>, <code>BIL-08</code> et <code>CAISSE-02</code> (Stade).</p>',
        ),
        game(
          'match',
          'AV, EDR ou XDR ?',
          'Associe chaque capacité à la couche de sécurité qui la fournit.',
          {
            pairs: [
              ['Analyser un fichier à son écriture par signature et heuristique', 'Antivirus (AV / EPP)'],
              ['Reconstituer l’arbre parent → enfant d’un processus et isoler un poste', 'EDR (Endpoint Detection & Response)'],
              ['Corréler une alerte poste avec un courriel bloqué et une connexion Entra ID', 'XDR (Extended Detection & Response)'],
              ['Réduire durablement la surface d’attaque avant toute alerte', 'Durcissement (CIS / ANSSI / ASR / WDAC)'],
            ],
          },
        ),
        say(
          'Le capteur et sa télémétrie',
          '<p>Pour voir les comportements, l’EDR installe sur chaque poste un <b>capteur</b> : un agent discret qui note tout ce qui se passe. Chez Defender for Endpoint, c’est le service Windows <code>Sense</code>.</p>' +
            '<p>Ce qu’il envoie en continu au portail s’appelle la <b>télémétrie</b> : chaque processus créé (et qui l’a lancé), chaque connexion réseau, chaque fichier écrit, chaque clé de registre modifiée. Il émet aussi une <b>pulsation</b> régulière, un « je suis vivant ».</p>' +
            '<div class="tip">Un capteur qui se tait, c’est une caméra de surveillance débranchée : l’appareil figure toujours dans l’inventaire, mais le portail ne sait plus rien de lui. Va le constater sur <code>ADM-QL01</code>.</div>',
        ),
        explore(
          'edr-1',
          'edr',
          'Première visite du portail Microsoft Defender',
          'Ouvre <b>Ressources → Appareils → ADM-QL01</b> dans le portail pour constater l’état de son capteur et de sa configuration.',
          {
            t: 'Ouvrir la page de l’appareil ADM-QL01 dans le portail Defender',
            c: (L) => !!(L.seen && L.seen['posteADM-QL01']),
          },
        ),
        say(
          'Deux outils, un même état partagé',
          '<p>Dans ce cours, le portail <b>Microsoft Defender</b> et le terminal <b>PowerShell 7</b> sur <code>ADM-QL01</code> partagent exactement le même modèle d’état. Une exclusion retirée avec <code>Remove-MpPreference</code> disparaît aussitôt de la page de l’appareil, et une alerte résolue dans le portail l’est aussi pour <code>Get-MgSecurityAlertV2</code>.</p>' +
            '<p>Cela reflète le quotidien d’un responsable d’infrastructure : le portail sert à piloter le parc et mener les enquêtes, tandis que PowerShell permet d’auditer localement (<code>Get-MpComputerStatus</code>, <code>Get-BitLockerVolume</code>, <code>Get-WinEvent</code>) et d’automatiser par les API (Microsoft Graph, API Defender for Endpoint). Dans la réalité, le portail ne voit l’état d’un poste qu’à travers ce que son capteur lui transmet.</p>',
        ),
        quiz(
          "Tu modifies un réglage Microsoft Defender en PowerShell sur ADM-QL01. Comment la page de l’appareil dans le portail Defender en a-t-elle connaissance ?",
          [
            "Par la stratégie Intune affectée au poste : le portail affiche la valeur configurée, pas l’état réel de l’appareil",
            "Par une requête WMI que le portail lance à distance sur le poste chaque fois que tu ouvres la page de l’appareil",
            "Par la télémétrie du capteur (service Sense) : le portail reflète l’état effectif que le poste lui a transmis",
          ],
          2,
          "Le portail lit ce que le capteur remonte : si le service <code>Sense</code> se tait, la page affiche « Données manquantes ». Intune connaît la valeur <i>configurée</i> ; l’écart entre configuré et effectif est justement ce qu’on cherche en audit. Le portail n’interroge pas le poste en direct par WMI. Dans ce labo, terminal et console partagent le même état : le changement apparaît aussitôt.",
        ),
        recap([
          'L’antivirus (EPP) bloque les menaces connues à l’accès ; l’EDR enregistre le comportement continu et permet l’enquête et l’isolement.',
          'Le XDR corrèle l’EDR avec la messagerie, l’identité et le réseau pour reconstruire toute la chaîne d’attaque.',
          'La détection ne remplace pas le durcissement : réduire la surface d’attaque (CIS, ANSSI, ASR, WDAC) évite la majorité des intrusions.',
        ]),
      ],
      cards: [
        ['Quelle est la différence fondamentale entre un AV et un EDR ?', 'L’AV bloque des fichiers malveillants connus ou suspects ; l’EDR collecte en continu la télémétrie comportementale (processus, réseau, registre) et permet l’enquête, l’isolement et la réponse en direct.'],
        ['Qu’apporte le XDR par rapport à un EDR seul ?', 'Le XDR corrèle la télémétrie EDR avec d’autres couches (messagerie, identité, pare-feu, cloud) pour détecter des attaques multi-domaines.'],
        ['Que signifie « Living off the Land » (LotL) ?', 'Le détournement d’outils système légitimes déjà présents sur le poste (PowerShell, certutil, mshta) afin d’éviter de déposer un binaire malveillant détectable par signature.'],
        ['Pourquoi un poste inscrit dans l’inventaire EDR peut-il être aveugle ?', 'Parce que son capteur peut être en retard de transmission ou arrêté : il faut toujours recouper la dernière pulsation et la réception effective d’événements.'],
        ['Quels sont les trois anneaux du parc Aurora ?', 'Pilote (ADM-QL01), Siège (COM-TH01, SD-LEA01) et Stade (BIL-07, BIL-08, CAISSE-02).'],
      ],
    },

    // =================================================================== c1 Chapitre 1
    {
      id: 'c1',
      name: 'Chapitre 1',
      title: 'Capteur EDR, contre la falsification et exclusions dangereuses',
      mins: 25,
      pitch: 'Maintenir un capteur sain, verrouiller les réglages contre la désactivation et purger les exclusions qui aveuglent la protection.',
      learn: [
        'Vérifier la santé réelle d’un capteur EDR et du moteur antivirus en temps réel',
        'Expliquer le rôle de la protection contre la falsification (Tamper Protection)',
        'Identifier et supprimer les exclusions antivirus dangereuses',
      ],
      scenes: [
        say(
          'La première cible d’un attaquant : tes propres défenses',
          '<p>Avant de déployer un rançongiciel, les attaquants cherchent presque toujours à neutraliser la prévention locale : désactiver la protection temps réel, ajouter <code>C:\\</code> ou <code>C:\\Users</code> en exclusion antivirus, ou arrêter le service de collecte.</p>' +
            '<p>Deux contrôles sont donc non négociables dès le premier jour :</p>' +
            '<ol class="must"><li><b>La santé du capteur</b> : un poste qui ne transmet plus depuis 90 minutes passe en statut <i>Inconnu</i>. Aucune décision de conformité n’est fiable tant que la télémétrie n’est pas rétablie.</li>' +
            '<li><b>La protection contre la falsification (Tamper Protection)</b> : elle empêche toute modification locale (même administrateur) des paramètres critiques de Defender. La tentative est simplement ignorée, souvent sans aucun message : seule la relecture de l’état effectif le montre. Elle se règle depuis le portail Defender (fonctionnalités avancées) ou Intune, jamais par <code>Set-MpPreference</code>.</li></ol>',
        ),
        say(
          'Les exclusions : l’angle mort le plus fréquent en audit',
          '<p>Lors d’un incident de performance ou d’un vieux projet, un administrateur ajoute parfois une exclusion large : <code>C:\\Users</code>, <code>C:\\Temp</code> ou <code>*.ps1</code>. Cinq ans plus tard, personne ne s’en souvient — mais un attaquant qui exécute <code>Get-MpPreference</code> la découvre en deux secondes.</p>' +
            '<div class="duo"><div><h4>Exclusion dangereuse</h4><p>Chemin modifiable par un utilisateur standard (<code>C:\\Users</code>, <code>C:\\Temp</code>, <code>%APPDATA%</code>) ou extension générique (<code>*.exe</code>, <code>*.ps1</code>).</p></div>' +
            '<div><h4>Exclusion acceptable</h4><p>Fichier ou processus précis, dans un répertoire protégé par ACL administrateur, documenté par un ticket de changement et revu périodiquement.</p></div></div>',
        ),
        quiz(
          "Pourquoi une commande PowerShell locale qui tente de désactiver la protection en temps réel peut-elle se terminer sans erreur alors que la protection reste active ?",
          [
            "Parce que la protection contre la falsification annule silencieusement les modifications locales des paramètres protégés",
            "Parce que Set-MpPreference n’applique ses changements qu’au prochain redémarrage du service WinDefend",
            "Parce que la stratégie de groupe du domaine réécrit la valeur dans la seconde, avant que tu ne la relises",
          ],
          0,
          "Avec la protection contre la falsification, les changements locaux des paramètres protégés sont ignorés sans message d’erreur : il faut toujours relire l’état effectif avec <code>Get-MpComputerStatus</code>. <code>Set-MpPreference</code> s’applique immédiatement, sans redémarrage de service. Une GPO se réapplique toutes les 90 minutes environ, pas dans la seconde.",
        ),
        game(
          'edrExcl',
          'Audit des exclusions antivirus',
          'Évalue chaque exclusion relevée sur le parc Aurora : faut-il la purger ou la maintenir ?',
          {},
        ),
        say(
          'Protection fournie par le cloud (MAPS) et âge des signatures',
          '<p>Un moteur local seul ne suffit pas face aux variantes inédites (<i>polymorphisme</i> : le même maliciel qui change d’empreinte à chaque copie). La <b>protection fournie par le cloud</b> (service MAPS, <i>Microsoft Active Protection Service</i>, réglé par <code>MAPSReporting = 2</code>) interroge la réputation d’un fichier inconnu en temps réel.</p>' +
            '<p>Microsoft appelle ses fichiers de signatures les <b>renseignements de sécurité</b> (<i>security intelligence</i>) ; ils arrivent par Windows Update, WSUS ou un partage. <code>Get-MpComputerStatus</code> donne leur âge en jours (<code>AntivirusSignatureAge</code>) : chez Aurora, la cible est <b>24 heures au plus</b>, et <code>Update-MpSignature</code> force une mise à jour.</p>',
        ),
        quiz(
          "Sur ADM-QL01, Get-MpComputerStatus indique AntivirusSignatureAge = 3. Que dois-tu en conclure ?",
          [
            "Rien d’urgent : les renseignements restent valables sept jours et la protection cloud compense le retard",
            "Que la mise à jour automatique est désactivée : il faut d’abord redémarrer le service wuauserv du poste",
            "Que les renseignements de sécurité sont périmés au regard du seuil Aurora (24 h) : mets-les à jour puis cherche la cause",
          ],
          2,
          "Trois jours de retard exposent le poste aux campagnes récentes ; la cible Aurora est de moins de 24 heures. La protection cloud complète les signatures locales mais ne les remplace pas. Et l’âge ne prouve pas que <code>wuauserv</code> est en cause : les renseignements peuvent venir de WSUS, d’un partage ou du canal Microsoft. Ici, c’est l’appareil qui ne communiquait plus.",
        ),
        explore(
          'edr-1',
          'edr',
          'Visite guidée de la page d’un appareil',
          'Dans <b>Ressources → Appareils → ADM-QL01</b>, chaque onglet a son rôle : <b>Chronologie</b> (la télémétrie reçue), <b>Recommandations de sécurité</b> (chaque écart avec un bouton <b>Corriger</b>), <b>Conformité aux bases de référence</b> (le poste comparé à une liste de contrôles, le profil <b>Aurora · Socle</b> : tu la détailleras au chapitre 7 ; <b>Lancer l’évaluation</b> fige une mesure datée), <b>Configuration de sécurité</b> (les exclusions, avec <b>Supprimer</b>). La protection contre la falsification se trouve dans <b>Paramètres → Fonctionnalités avancées</b>. Commence par le plus urgent : redonne la parole au capteur.',
          {
            t: 'Cliquer sur « Resynchroniser le capteur » dans le bandeau de la page d’ADM-QL01',
            c: (L) => !!(L.hosts['ADM-QL01'] && L.hosts['ADM-QL01'].settings.sensor === 'Actif'),
          },
        ),
        say(
          'Les mêmes gestes au terminal',
          '<p>Tout ce que fait le portail se fait aussi en PowerShell sur <code>ADM-QL01</code> (sauf la protection contre la falsification) :</p>' +
            '<pre class="cfgx"><span class="cm"># Capteur : l’état du service puis son démarrage</span>\nGet-Service -Name Sense\nStart-Service -Name Sense\n<span class="cm"># Signatures, puis exclusions (lire, puis retirer une par une)</span>\nUpdate-MpSignature\nGet-MpPreference | Select-Object ExclusionPath\nRemove-MpPreference -ExclusionPath C:\\Temp\n<span class="cm"># Mesure : HardeningKitty (outil libre) compare</span>\n<span class="cm"># le poste à une liste CSV de contrôles</span>\nInvoke-HardeningKitty -Mode Audit -FileFindingList C:\\Tools\\HardeningKitty\\lists\\finding_list_aurora_socle.csv</pre>',
        ),
        mission(
          'edr-1',
          'Mission 1 — Rétablir ADM-QL01 et purger les exclusions',
          'Rétablis le capteur EDR d’ADM-QL01, mets à jour les signatures, active Tamper Protection, supprime les deux exclusions dangereuses et fige une première mesure Socle.',
        ),
        recap([
          'Un capteur en retard rend la conformité d’un poste « Inconnue » : rétablis la télémétrie avant toute autre action.',
          'La protection contre la falsification (Tamper Protection) bloque la désactivation locale des défenses, même par un compte administrateur.',
          'Toute exclusion sur un dossier accessible en écriture par un utilisateur standard (C:\\Users, C:\\Temp) doit être purgée.',
        ]),
      ],
      cards: [
        ['Quel est le rôle de la protection contre la falsification (Tamper Protection) ?', 'Empêcher la modification ou la désactivation locale (registre, PowerShell, GPO locale) des réglages critiques de l’antivirus et de l’EDR.'],
        ['Pourquoi exclure C:\\Users ou C:\\Temp de l’antivirus est-il critique ?', 'Parce que tout utilisateur standard peut y écrire et y exécuter des charges utiles sans déclencher l’analyse en temps réel.'],
        ['Quelle cmdlet PowerShell permet de vérifier l’état de Defender et de Tamper Protection ?', 'Get-MpComputerStatus (propriétés AntivirusEnabled, RealTimeProtectionEnabled, IsTamperProtected, AntivirusSignatureAge).'],
        ['Quelle cmdlet PowerShell liste les exclusions antivirus configurées ?', 'Get-MpPreference (propriété ExclusionPath) ; Remove-MpPreference -ExclusionPath permet d’en supprimer une.'],
        ['Pourquoi faut-il vérifier AntivirusSignatureAge en plus du service WinDefend ?', 'Un service actif avec des signatures périmées depuis plusieurs jours laisse passer les menaces récentes.'],
      ],
    },

    // =================================================================== c2 Chapitre 2
    {
      id: 'c2',
      name: 'Chapitre 2',
      title: 'Télémétrie poste, Sysmon et audit 4688',
      mins: 25,
      pitch: 'Collecter les bons événements (création de processus, réseau, registre) et les transférer vers un collecteur central.',
      learn: [
        'Différencier les événements Windows Security (4688) et Sysmon (1, 3, 11, 13, 22)',
        'Comprendre pourquoi le transfert centralisé (WEF / collecteur) est indispensable',
        'Interroger les journaux locaux avec Get-WinEvent',
      ],
      scenes: [
        say(
          'Les 5 événements qui racontent presque toute une intrusion',
          '<p>Sans journalisation structurée, une enquête post-incident ressemble à un puzzle sans pièces. Sur Windows, deux sources complémentaires fournissent le socle de télémétrie : le journal <b>Security</b> natif de Windows et <b>Sysmon</b> (<i>System Monitor</i>), un service gratuit de la suite Microsoft Sysinternals qui écrit des événements bien plus détaillés. Chaque type d’événement porte un numéro, l’<b>Event ID</b> :</p>' +
            '<div class="idgrid">' +
            '<div><b>Security 4688 &amp; Sysmon 1</b><span>Création de processus : image, PID, parent, compte utilisateur, et (avec Sysmon) empreinte de hachage et <code>ProcessGuid</code> unique.</span></div>' +
            '<div><b>Sysmon 3 &amp; Sysmon 22</b><span>Connexions réseau sortantes (IP, port, processus initiateur) et résolutions DNS associées.</span></div>' +
            '<div><b>Sysmon 11 &amp; Sysmon 13</b><span>Création de fichier sur disque et modification de valeur de registre (notamment les clés de persistance <code>Run</code>).</span></div>' +
            '</div>' +
            '<p>Attention au volume : activer Sysmon sans filtre sur un parc entier génère des gigaoctets de bruit. Chez Aurora, on déploie un <b>profil ciblé</b> qui collecte précisément les créations de processus, les connexions sélectionnées et les clés de registre sensibles.</p>',
        ),
        say(
          'Pourquoi transférer les journaux hors du poste ?',
          '<p>Les journaux locaux Windows sont stockés dans des tampons circulaires de taille limitée : en quelques heures d’activité intense, les événements anciens sont écrasés. Pire, un attaquant disposant de droits administrateur peut purger les journaux locaux (<code>wevtutil cl</code>).</p>' +
            '<p>Le transfert centralisé vers <code>mon01</code> (via Windows Event Forwarding ou agent EDR) garantit une seconde copie hors de portée du poste compromis et permet la corrélation multi-postes.</p>' +
            '<pre class="cfgx"><span class="cm"># Filtrer les événements Sysmon récents en PowerShell</span>\nGet-WinEvent -FilterHashtable @{LogName="Microsoft-Windows-Sysmon/Operational"; Id=1,3,13} -MaxEvents 10</pre>',
        ),
        game(
          'sort',
          'À quel Event ID correspond chaque indice ?',
          'Classe chaque observation dans la bonne catégorie d’événement.',
          {
            cats: ['Processus (1 / 4688)', 'Réseau & DNS (3 / 22)', 'Persistance & Fichier (11 / 13)'],
            items: [
              ['WINWORD.EXE lance powershell.exe avec PID 4312', 0, 'Sysmon ID 1 et Security 4688 enregistrent la création d’un processus et son parent.'],
              ['powershell.exe initie une connexion TCP vers 192.0.2.44:443', 1, 'Sysmon ID 3 journalise les connexions réseau associées au processus source.'],
              ['Résolution du domaine invitation.example par powershell.exe', 1, 'Sysmon ID 22 enregistre les requêtes DNS avec le processus demandeur.'],
              ['Ajout d’une valeur dans HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', 2, 'Sysmon ID 13 suit les écritures de valeurs de registre surveillées.'],
              ['Écriture d’un fichier temporaire dans AppData\\Local', 2, 'Sysmon ID 11 enregistre la création de fichiers sur disque.'],
            ],
          },
        ),
        quiz(
          "Quel avantage décisif apporte le champ ProcessGuid de Sysmon par rapport au simple PID Windows ?",
          [
            "Le ProcessGuid est identique sur tous les postes pour un même exécutable, ce qui permet de comparer le parc",
            "Le PID est recyclé par Windows après la fin d’un processus, alors que le ProcessGuid reste unique dans le temps",
            "Le ProcessGuid est dérivé du hachage SHA-256 du binaire, ce qui remplace la vérification de sa signature",
          ],
          1,
          "Windows réutilise vite les PID ; le <code>ProcessGuid</code> désigne une seule instance de processus et relie sans ambiguïté sa création (ID 1), ses connexions (ID 3) et ses écritures de registre (ID 13). Il change à chaque exécution et sur chaque poste : il ne sert pas à comparer un binaire entre machines. Ce n’est pas un hachage du fichier : pour cela, Sysmon a le champ <code>Hashes</code>.",
        ),
        explore(
          'edr-2',
          'edr',
          'Explorer la chronologie d’un appareil',
          'Ouvre un appareil (par exemple <code>COM-TH01</code>), onglet <b>Chronologie</b>, et clique sur un événement pour inspecter ses détails : son processus, et le processus parent qui l’a lancé. Au chapitre 3, tu interrogeras la même télémétrie par requêtes dans le <b>Repérage avancé</b>.',
          {
            t: 'Sélectionner un événement dans la chronologie d’un appareil',
            c: (L) => Object.keys(L.seen || {}).some((k) => k.startsWith('ligne')),
          },
        ),
        say(
          'Ligne de commande dans 4688 : visibilité vs confidentialité',
          '<p>L’activation de la sous-catégorie <i>Audit Process Creation</i> (4688) journalise le nom de l’exécutable, mais pas ses arguments par défaut. L’inclusion de la ligne de commande est indispensable pour repérer un PowerShell encodé, tout en imposant une restriction stricte des accès au collecteur car des arguments peuvent contenir des secrets saisis par erreur.</p>',
        ),
        quiz(
          "Pour chercher les événements Security 4688 en PowerShell sans saturer la mémoire du poste, quelle approche privilégier ?",
          [
            "Get-WinEvent -FilterHashtable @{LogName=\"Security\"; Id=4688}, qui filtre dans le moteur du journal des événements",
            "Get-WinEvent -LogName Security, puis Where-Object {$_.Id -eq 4688} pour garder la main sur le filtrage",
            "wevtutil epl Security pour exporter le journal, puis un filtre dans Excel afin de ne pas solliciter le poste",
          ],
          0,
          "<code>-FilterHashtable</code> pousse le filtre dans l’API Windows Event Log : seuls les 4688 sont lus. Le pipe vers <code>Where-Object</code> oblige à charger et désérialiser des dizaines de milliers d’événements inutiles. L’export complet du journal pour Excel est lent, volumineux et perd la structure XML des champs.",
        ),
        mission(
          'edr-2',
          'Mission 2 — Activer Sysmon, 4688 et la collecte centrale',
          'Configure la télémétrie complète d’ADM-QL01 (capteur, Sysmon ciblé, audit 4688, transfert central) et vérifie les événements de diagnostic.',
        ),
        recap([
          'Sysmon (1, 3, 11, 13, 22) et Security 4688 forment le socle d’observabilité sur les postes Windows.',
          'Un profil Sysmon ciblé évite de saturer le collecteur tout en gardant les signaux utiles à l’enquête.',
          'Le transfert centralisé (mon01) protège les traces contre la rotation locale et l’effacement malveillant.',
        ]),
      ],
      cards: [
        ['Que journalise l’événement Windows Security 4688 ?', 'La création d’un nouveau processus (avec son compte, son image, son parent, et la ligne de commande si la stratégie dédiée est activée).'],
        ['Quels sont les trois Event IDs Sysmon du profil ciblé Aurora ?', 'ID 1 (création de processus), ID 3 (connexion réseau) et ID 13 (modification de valeur de registre).'],
        ['Pourquoi le ProcessGuid est-il préférable au PID pour corréler des événements ?', 'Parce que Windows réutilise les PID après fermeture d’un processus, alors que le ProcessGuid identifie de façon unique une instance de processus.'],
        ['Pourquoi transférer les journaux vers un collecteur central comme mon01 ?', 'Pour éviter l’écrasement par la rotation du tampon local et conserver une copie intègre si le poste devient compromis ou inaccessible.'],
        ['Quelle cmdlet PowerShell permet de filtrer efficacement un journal Windows ?', 'Get-WinEvent -FilterHashtable @{LogName="…"; Id=…} -MaxEvents N.'],
      ],
    },

    // =================================================================== c3 Chapitre 3
    {
      id: 'c3',
      name: 'Chapitre 3',
      title: 'Règles de détection et matrice MITRE ATT&CK',
      mins: 30,
      pitch: 'Comprendre comment une règle comportementale corrèle des événements et s’ancre dans MITRE ATT&CK.',
      learn: [
        'Lire une technique MITRE ATT&CK (tactique, technique, sous-technique)',
        'Concevoir une règle de corrélation comportementale avec fenêtre temporelle',
        'Évaluer la qualité d’une règle (vrais positifs, faux positifs, couverture)',
        'Chasser un indicateur de compromission en KQL (where, project, summarize)',
      ],
      scenes: [
        say(
          'Parler un langage commun : MITRE ATT&CK',
          '<p>Quand deux analystes décrivent une attaque avec leurs propres mots, les alertes deviennent impossibles à comparer. La matrice <b>MITRE ATT&amp;CK</b> fournit une taxonomie partagée des comportements adverses, organisée en <b>tactiques</b> (le « pourquoi », ex. Exécution, Persistance) et en <b>techniques / sous-techniques</b> (le « comment »).</p>' +
            '<div class="idgrid">' +
            '<div><b>T1059.001 — PowerShell</b><span>Tactique : Exécution. Utilisation de PowerShell pour exécuter des scripts ou commandes, souvent en mémoire.</span></div>' +
            '<div><b>T1059.003 — Windows Command Shell</b><span>Tactique : Exécution. Détournement de <code>cmd.exe</code> pour lancer des commandes système.</span></div>' +
            '<div><b>T1547.001 — Clés Run / Dossier Démarrage</b><span>Tactique : Persistance. Ajout d’une entrée de registre pour relancer un programme à chaque ouverture de session.</span></div>' +
            '<div><b>T1003.001 — Mémoire de LSASS</b><span>Tactique : Accès aux identifiants. Lecture de la mémoire de <code>lsass.exe</code>, le processus Windows qui garde les secrets de connexion des utilisateurs (tu le protégeras au chapitre 8).</span></div>' +
            '</div>',
        ),
        quiz(
          "Une règle détecte « Office lance PowerShell » (R17) et une autre « Office lance PowerShell suivi d’une connexion réseau en moins de 60 s » (R31). Quelle différence attends-tu en production ?",
          [
            "R31 remonte davantage d’alertes que R17, car la condition réseau s’ajoute aux cas déjà couverts",
            "Aucune différence en pratique : la fenêtre de 60 s est si large que les deux règles se recouvrent",
            "R31 sonne moins souvent à tort car elle exige deux signaux, mais elle rate une exécution purement locale",
          ],
          2,
          "C’est le compromis de l’ingénierie de détection : ajouter une condition restreint la règle. Tout ce que voit R31 est aussi vu par R17, jamais l’inverse : elle ne peut pas remonter davantage. La fenêtre ne rend pas les règles équivalentes : un PowerShell lancé par Office sans aucune connexion réseau déclenche R17 mais pas R31.",
          { try: true },
        ),
        game(
          'match',
          'Relier chaque règle à sa technique MITRE',
          'Associe chaque comportement observé à l’identifiant MITRE ATT&CK correspondant.',
          {
            pairs: [
              ['WINWORD.EXE lance powershell.exe -Enc …', 'T1059.001 — PowerShell'],
              ['Modification de HKCU\\…\\CurrentVersion\\Run', 'T1547.001 — Clés Run / Démarrage'],
              ['w3wp.exe exécute cmd.exe /c whoami', 'T1059.003 — Windows Command Shell'],
              ['Extraction de secrets en mémoire de LSASS', 'T1003.001 — LSASS Memory'],
            ],
          },
        ),
        say(
          'Quatre verdicts possibles pour une règle',
          '<p>Une règle de détection, c’est un détecteur de fumée : il peut sonner ou se taire, et il peut avoir raison ou tort. Les analystes du <b>SOC</b> (<i>Security Operations Center</i>, l’équipe qui surveille les alertes) parlent ainsi :</p>' +
            '<div class="idgrid">' +
            '<div><b>Vrai positif</b><span>Ça sonne, et il y a bien le feu : <code>R17</code> alerte sur <code>Invitation.docm</code> chez Thomas.</span></div>' +
            '<div><b>Faux positif</b><span>Ça sonne pour un toast grillé : la règle se trompe sur une activité sans danger. Trop de faux positifs, et le SOC finit par ne plus écouter.</span></div>' +
            '<div><b>Faux négatif</b><span>Le feu prend en silence : l’attaque a lieu, aucune alerte. C’est le pire des quatre.</span></div>' +
            '<div><b>Vrai négatif</b><span>Rien ne se passe, rien ne sonne : le cas normal, invisible.</span></div>' +
            '</div>',
        ),
        game(
          'sort',
          'Rendre son verdict',
          'Classe chaque situation selon le verdict de la règle concernée.',
          {
            cats: ['Vrai positif', 'Faux positif', 'Faux négatif'],
            items: [
              ['Sur COM-TH01, Invitation.docm lance un PowerShell masqué et R17 lève une alerte', 0, 'Il y a bien une attaque et la règle l’a vue.'],
              ['Une règle « tout processus qui lance cmd.exe » alerte sur le script de connexion du siège, déployé par l’IT', 1, 'Rien de malveillant : la règle est trop large et sonne à tort.'],
              ['Sur BIL-08, PowerShell contacte 192.0.2.44 après 9 secondes, mais la règle n’attend que 5 secondes : aucune alerte', 2, 'L’attaque est réelle et la règle reste muette : c’est un faux négatif, le plus dangereux.'],
              ['Un webshell sur web01 lance cmd.exe /c whoami et la règle « serveur web → cmd.exe » sonne', 0, 'Le comportement est hostile et il est détecté.'],
              ['Une règle sur le nom « invoice*.exe » alerte sur le logiciel de facturation officiel installé par l’IT', 1, 'Un nom de fichier ne prouve rien : la règle se trompe sur un outil légitime.'],
            ],
          },
        ),
        say(
          'Indicateurs de compromission et pyramide de la douleur',
          '<p>Après l’incident de COM-TH01, tu disposes de traces concrètes : l’adresse <code>192.0.2.44</code>, le domaine <code>invitation.example</code>, l’empreinte du fichier <code>Invitation.docm</code>. Ce sont des <b>indicateurs de compromission</b> (<b>IoC</b>, <i>Indicators of Compromise</i>) : des éléments observables qui signalent qu’une machine a été touchée. On les cherche sur tout le parc pour trouver les autres victimes.</p>' +
            '<p>Mais un IoC se change facilement. La <b>pyramide de la douleur</b> classe ce que tu peux détecter selon ce qu’il en coûte à l’attaquant d’en changer : tout en bas l’empreinte (gratuit), tout en haut ses <b>TTP</b> (<i>Tactics, Techniques and Procedures</i>, sa méthode, décrite par MITRE ATT&amp;CK).</p>',
        ),
        game(
          'order',
          'Gravir la pyramide de la douleur',
          'Range ces indicateurs du plus facile à changer pour l’attaquant (en haut de la liste) au plus coûteux.',
          {
            items: [
              'Empreinte (hash) du fichier : une recompilation suffit à la changer',
              'Adresse IP du serveur : il en loue une autre en une minute',
              'Nom de domaine : un nouveau domaine s’achète en quelques minutes',
              'Outil d’attaque : il faut en écrire ou en acheter un autre',
              'Comportement (TTP) : toute la méthode d’intrusion est à réinventer',
            ],
          },
        ),
        say(
          'Chasser dans la télémétrie avec KQL',
          '<p>Chercher un IoC sur tout le parc, c’est la <b>chasse</b> (<i>threat hunting</i>) : on interroge soi-même la télémétrie au lieu d’attendre une alerte. Dans Defender, cela se fait dans <b>Repérage → Repérage avancé</b>, avec le langage <b>KQL</b> (<i>Kusto Query Language</i>). On part d’une table (<code>DeviceNetworkEvents</code> pour le réseau, <code>DeviceProcessEvents</code> pour les processus) et chaque <code>|</code> fait passer les lignes à l’opérateur suivant :</p>' +
            '<pre class="cfgx">DeviceNetworkEvents\n<span class="cm">// where : ne garde que les lignes qui vérifient la condition</span>\n| <span class="ch">where</span> RemoteIP == "192.0.2.44"\n<span class="cm">// project : ne garde que ces colonnes</span>\n| <span class="ch">project</span> Timestamp, DeviceName, RemotePort\n\nDeviceNetworkEvents\n| where RemoteIP == "192.0.2.44"\n<span class="cm">// summarize : compte les lignes par appareil</span>\n| <span class="ch">summarize</span> count() by DeviceName</pre>' +
            '<p>Pour les comparaisons : <code>==</code> (égal, sensible à la casse), <code>=~</code> (égal sans tenir compte des majuscules), <code>and</code> pour combiner deux conditions.</p>',
        ),
        explore(
          'edr-3',
          'edr',
          'Chasser l’IoC 192.0.2.44 sur tout le parc',
          'Ouvre <b>Repérage → Repérage avancé</b>, choisis la requête <b>Connexions vers 192.0.2.44</b>, puis remplace sa dernière ligne <code>| project …</code> par <code>| summarize count() by DeviceName</code> et clique sur <b>Exécuter la requête</b>. Combien d’appareils ont tenté de joindre l’adresse ?',
          {
            t: 'Exécuter une requête KQL qui utilise summarize',
            c: (L) => (L.ev || []).some((e) => e.k === 'chasse' && e.sum),
          },
        ),
        say(
          'Anatomie d’une règle EDR chez Aurora',
          '<p>Dans Defender, une <b>règle de détection personnalisée</b> est une requête KQL planifiée. Chez Aurora, chacune repose sur trois éléments :</p>' +
            '<ol class="must"><li><b>Le motif comportemental</b> : par exemple un parent Office (<code>WINWORD.EXE</code> ou <code>EXCEL.EXE</code>) créant un enfant <code>powershell.exe</code>.</li>' +
            '<li><b>La fenêtre de corrélation</b> : pour <code>R31</code>, le délai maximal (en secondes) entre la création du processus et sa connexion réseau sortante (ID 3) portant le même <code>ProcessGuid</code>.</li>' +
            '<li><b>Le rejeu historique (backtesting)</b> : avant de publier une modification de règle, on la rejoue sur la télémétrie passée pour vérifier qu’elle continue de déclencher sur les vrais incidents (témoins positifs) sans noyer le SOC.</li></ol>',
        ),
        game(
          'pick',
          'Choisir la bonne fenêtre de corrélation',
          'Analyse chaque scénario d’ingénierie de détection.',
          {
            rounds: [
              {
                p: 'Sur <code>BIL-08</code>, <code>powershell.exe</code> tente de joindre <code>192.0.2.44:443</code> <b>9 secondes</b> après son lancement. Si tu règles la fenêtre de <code>R31</code> à 5 secondes, que se passe-t-il ?',
                o: [
                  'La règle rate l’incident de BIL-08 (faux négatif)',
                  'La règle bloque automatiquement le poste',
                  'La règle capture plus de preuves',
                ],
                a: 0,
                w: 'Une fenêtre trop courte (5 s < 9 s) fait passer l’événement réseau hors corrélation et crée un faux négatif. Une fenêtre de 20 à 30 s capture l’incident tout en restant précise.',
              },
              {
                p: 'Avant de publier une règle modifiée en production, quelle vérification est indispensable ?',
                o: [
                  'Désactiver les autres règles pendant 24 heures',
                  'Exécuter la règle sur la télémétrie historique et vérifier qu’au moins un vrai positif reste en alerte',
                  'Redémarrer tous les postes du parc',
                ],
                a: 1,
                w: 'Le rejeu (backtesting) évite de publier une règle cassée ou trop restrictive qui deviendrait silencieuse face à une vraie attaque.',
              },
            ],
          },
        ),
        recap([
          'MITRE ATT&CK standardise la description des comportements adverses (Tactique → Technique → Sous-technique).',
          'Une règle de corrélation combine plusieurs signaux (ex. processus + réseau) dans une fenêtre temporelle mesurée.',
          'Tout réglage de règle doit être validé par rejeu historique avant publication pour préserver les témoins positifs.',
          'Un IoC (IP, domaine, empreinte) se chasse en KQL sur tout le parc, mais détecter les TTP coûte bien plus cher à l’attaquant.',
        ]),
      ],
      cards: [
        ['À quoi correspond la technique MITRE ATT&CK T1059.001 ?', 'Exécution via PowerShell (tactique Execution).'],
        ['À quoi correspond la technique MITRE ATT&CK T1547.001 ?', 'Persistance via les clés de registre Run ou le dossier Démarrage (tactique Persistence).'],
        ['Qu’est-ce que le rejeu (backtesting) d’une règle de détection ?', 'L’évaluation d’une règle sur la télémétrie historique avant sa publication pour mesurer son bruit et vérifier qu’elle détecte toujours les témoins positifs.'],
        ['Quel est le risque d’une fenêtre de corrélation trop courte ?', 'Manquer l’enchaînement entre le lancement d’un processus et son action suivante (faux négatif).'],
        ['Pourquoi ne faut-il pas se fier uniquement aux indicateurs statiques (hash, IP) ?', 'Parce qu’un attaquant change de hash ou d’IP en quelques secondes (pyramide de la douleur), alors que les comportements (TTP) sont beaucoup plus coûteux à modifier.'],
        ['Qu’est-ce qu’un indicateur de compromission (IoC) ?', 'Un élément observable qui signale qu’une machine a été touchée : adresse IP, nom de domaine, empreinte de fichier, clé de registre. On le chasse ensuite sur tout le parc.'],
        ['Que font les opérateurs KQL where, project et summarize ?', 'where filtre les lignes selon une condition, project ne garde que certaines colonnes, summarize agrège (ex. summarize count() by DeviceName compte les lignes par appareil).'],
      ],
    },

    // =================================================================== c4 Chapitre 4
    {
      id: 'c4',
      name: 'Chapitre 4',
      title: 'Triage d’alertes et arbre de processus',
      mins: 25,
      pitch: 'Lire un arbre de processus de bout en bout, marquer les preuves matérielles et classer rigoureusement une alerte.',
      learn: [
        'Reconstituer la chaîne de filiation complète d’un processus suspect',
        'Recouper signatures, contexte métier et chronologie réseau/registre',
        'Marquer des preuves et classer une alerte sans précipitation',
      ],
      scenes: [
        say(
          'Lire un arbre de processus comme un enquêteur',
          '<p>Une alerte EDR n’est jamais un verdict automatique : c’est un point d’entrée. Pour qualifier correctement une alerte, tu remontes toujours la <b>chaîne de filiation</b> (<i>parent chain</i>) :</p>' +
            '<pre class="cfgx">winlogon.exe (688) → userinit.exe (1100) → explorer.exe (1684)\n  └─ <span class="ch">WINWORD.EXE (3100)</span>  [Invitation.docm]\n       └─ <span class="ko">powershell.exe (4312)</span>  [Arguments masqués • pièce jointe]\n            ├─ DNS (22)     invitation.example\n            ├─ Réseau (3)   192.0.2.44:443 • refus du proxy\n            └─ Registre (13) Valeur de démarrage • identité non vérifiée</pre>' +
            '<p>Ce qui rend cet arbre critique n’est pas un seul événement isolé, mais la <b>convergence</b> : document externe + interpréteur masqué + tentative de sortie vers une IP inconnue + écriture de persistance.</p>',
        ),
        say(
          'Les 4 règles d’or du triage SOC',
          '<ol class="must"><li><b>Attribuer avant d’agir</b> : deux analystes ne doivent pas modifier la même alerte en parallèle.</li>' +
            '<li><b>Marquer les preuves</b> : une classification sans événements marqués (processus, réseau, registre) n’est pas auditable.</li>' +
            '<li><b>Recouper le métier</b> : un même couple <code>EXCEL.EXE → powershell.exe</code> peut être un incident sur un poste et un export signé autorisé sur un autre (<code>CHG-221</code> sur <code>BIL-07</code>).</li>' +
            '<li><b>Ne jamais forcer une clôture</b> : si une vérification est encore en cours (comme <code>A24</code> sur <code>SD-LEA01</code>), le statut reste <i>À vérifier</i>.</li></ol>',
        ),
        game(
          'edrTree',
          'Inspecteur d’arbre de processus',
          'Repère le nœud déterminant dans chaque arbre de processus du parc Aurora.',
          {},
        ),
        say(
          'Alerte, incident et verdict',
          '<p>Ce matin, la règle <code>R17</code> a levé l’<b>alerte</b> <code>A17</code> : une détection, sur un appareil, par une règle. Si la même attaque déclenche aussi une alerte réseau ou une alerte de messagerie, Defender les regroupe dans un <b>incident</b> (ici l’incident 1417, suivi chez Aurora sous le ticket <code>INC-417</code>) : le dossier complet de l’attaque.</p>' +
            '<p>Le volet <b>Gérer l’alerte</b> sert à l’affecter, à changer son <b>état</b> (Nouveau, En cours, Résolu) et à rendre une <b>classification</b> : <b>Vrai positif</b> (menace réelle), <b>Informatif, activité attendue</b> (la règle a vu juste, mais c’est une action autorisée), ou <b>Faux positif</b> (la règle s’est trompée). On y ajoute la technique MITRE et un commentaire.</p>',
        ),
        game(
          'match',
          'Quelle classification pour quelle alerte ?',
          'Associe chaque situation du parc Aurora à la classification ou à l’état qui lui convient.',
          {
            pairs: [
              ['A17 : Invitation.docm lance un PowerShell masqué vers 192.0.2.44', 'Vrai positif'],
              ['A21 : Ventes.xlsm signé Aurora BI lance PowerShell, changement CHG-221 confirmé', 'Informatif, activité attendue'],
              ['Une règle confond l’outil d’inventaire officiel avec un maliciel', 'Faux positif'],
              ['A24 : mise à jour signée, mais la confirmation de Hugo n’est pas encore arrivée', 'À vérifier (pas encore de classification)'],
            ],
          },
        ),
        quiz(
          "Sur BIL-07, EXCEL.EXE lance powershell.exe (alerte A21). Quel élément te permet de distinguer cette activité de l’incident A17 sur COM-TH01 ?",
          [
            "La gravité Moyenne d’A21 : la détection a déjà jugé cette activité moins dangereuse que celle d’A17",
            "La convergence des preuves : script signé Aurora BI, changement CHG-221 confirmé par Léa, destination limitée à l’intranet",
            "Le parent EXCEL.EXE : une macro Excel signée ne peut pas lancer de processus enfant sans déclencher un blocage",
          ],
          1,
          "C’est la convergence de preuves indépendantes qui permet de classer A21 en activité attendue. La gravité est fixée par la règle, pas par l’analyse du cas : ce n’est pas un verdict. Et Excel lance des processus enfants aussi facilement que Word ; les macros Excel sont un vecteur courant.",
        ),
        explore(
          'edr-3',
          'edr',
          'Ouvrir l’alerte A17 dans le portail',
          'Va dans <b>Incidents et alertes → Alertes</b> et ouvre A17 pour examiner l’histoire de l’alerte (arbre de processus) et le contexte métier de Thomas.',
          {
            t: 'Consulter l’alerte A17 dans le portail Defender',
            c: (L) => !!(L.seen && L.seen['alerteA17']),
          },
        ),
        say(
          'Signatures binaires vs signatures de scripts',
          '<p>Ne confonds jamais deux signatures différentes : <code>powershell.exe</code> est toujours signé par <b>Microsoft Windows</b>, même lorsqu’il exécute un script malveillant ! Ce qui distingue le classeur <code>Ventes.xlsm</code> de <code>BIL-07</code>, c’est la <b>signature du script interne</b> (<code>Aurora BI</code>) et la destination interne autorisée.</p>',
        ),
        mission(
          'edr-3',
          'Mission 3 — Triage et qualification de l’alerte A17',
          'Affecte A17 à Quentin, marque les preuves processus et réseau de PID 4312, classe-la en vrai positif (T1059.001) et commente ton analyse.',
        ),
        recap([
          'L’arbre de processus relie l’origine (document, navigateur, service) aux actions suivantes (script, réseau, registre).',
          'Un triage rigoureux suit toujours l’ordre : Affecter → Marquer les preuves → Classer (classification + MITRE) → Commenter.',
          'La gravité initiale d’une alerte ne suffit jamais : le contexte métier et les signatures font la différence entre incident et activité autorisée.',
        ]),
      ],
      cards: [
        ['Pourquoi attribuer une alerte avant de la qualifier ?', 'Pour éviter les actions concurrentes entre analystes et assurer la responsabilité de l’enquête.'],
        ['Que faut-il marquer comme preuve dans un dossier d’alerte EDR ?', 'Les événements matériels qui fondent le verdict : création du processus suspect, connexion réseau associée, modification de registre ou signature.'],
        ['Quelles classifications Defender propose-t-il pour une alerte ?', 'Vrai positif, Informatif, activité attendue, Faux positif (ou Non défini tant que l’enquête n’est pas conclue), complétées d’une détermination (logiciel malveillant, activité métier…).'],
        ['Pourquoi un processus parent légitime (WINWORD.EXE, w3wp.exe) peut-il être au cœur d’un incident ?', 'Parce qu’il peut lancer un enfant anormal (powershell.exe, cmd.exe) suite à une macro, une vulnérabilité ou un webshell.'],
        ['Pourquoi ne faut-il pas clôturer une alerte tant que le contexte métier n’est pas confirmé ?', 'Pour éviter de fermer un vrai incident déguisé en mise à jour ; on laisse l’alerte en statut « À vérifier » jusqu’à confirmation.'],
      ],
    },

    // =================================================================== c5 Chapitre 5
    {
      id: 'c5',
      name: 'Chapitre 5',
      title: 'Isolement réseau et réponse en direct (Live Response)',
      mins: 25,
      pitch: 'Contenir un poste compromis sans détruire les preuves volatiles, collecter les traces et valider la remise en réseau.',
      learn: [
        'Expliquer comment fonctionne l’isolement réseau EDR (canal de gestion préservé)',
        'Respecter la séquence de réponse : Isoler → Ouvrir la session → Collecter → Fermer → Valider → Libérer',
        'Éviter l’erreur classique du redémarrage prématuré avant collecte',
      ],
      scenes: [
        say(
          'Couper le réseau sans perdre la main',
          '<p>Quand un incident est avéré sur <code>COM-TH01</code>, le premier réflexe d’un administrateur non formé est souvent de débrancher le câble ou de redémarrer le poste. Deux pièges :</p>' +
            '<div class="duo"><div><h4>Redémarrer trop tôt</h4><p>Détruit la mémoire vive, les connexions actives et parfois la preuve de l’injection en cours, sans supprimer une persistance écrite au registre.</p></div>' +
            '<div><h4>Isoler via l’EDR</h4><p>Le pilote réseau de l’agent bloque tout trafic métier et latéral (SMB, RDP, Internet) mais <b>maintient le canal chiffré vers la console EDR</b>.</p></div></div>' +
            '<p>Dans Defender for Endpoint, tout se lance depuis la page de l’appareil : <b>Isoler l’appareil</b>, puis <b>Lancer une session de réponse en direct</b> (<i>Live Response</i>) ou <b>Collecter le package d’examen</b>, ensuite <b>Lancer une analyse antivirus</b> complète pour valider la correction, et enfin <b>Libérer de l’isolement</b>. Chez Aurora, chaque commentaire d’action cite le ticket (<code>INC-417</code>) ; tout est tracé dans le <b>Centre de notifications</b>.</p>',
        ),
        game(
          'order',
          'Ordonner le cycle de confinement EDR',
          'Remets dans l’ordre chronologique les 6 étapes d’une intervention de confinement sur un poste compromis.',
          {
            items: [
              '1. Isoler le poste du réseau métier (sous référence du ticket d’incident)',
              '2. Ouvrir une session de réponse en direct (Live Response) sur l’appareil isolé',
              '3. Collecter le paquet de traces et d’artefacts forensiques',
              '4. Fermer proprement la session de réponse en direct',
              '5. Valider la correction (analyse antivirus complète, alerte classée et commentée)',
              '6. Libérer l’appareil de l’isolement et résoudre l’alerte',
            ],
          },
        ),
        game(
          'edrTriage',
          'Décisions de triage et de confinement',
          'Choisis la bonne posture opérationnelle face à deux alertes du parc Aurora.',
          { only: [0, 2] },
        ),
        quiz(
          "Pourquoi Aurora exige-t-elle la référence du ticket (ex. INC-417) dans le commentaire de chaque action de réponse (isolement, réponse en direct) ?",
          [
            "Pour la traçabilité : chaque isolement ou accès distant est rattaché à un mandat d’incident, visible dans le Centre de notifications",
            "Parce que Defender for Endpoint refuse toute action dont le commentaire ne contient pas un numéro de ticket valide",
            "Pour que l’action soit annulée automatiquement quand le ticket est clôturé dans l’outil de gestion des incidents",
          ],
          0,
          "Une session de réponse en direct donne un accès privilégié au poste d’un collègue : le rattachement au ticket rend chaque action auditable. Defender exige un commentaire mais pas son format : la référence est une règle d’Aurora, que le simulateur applique. Aucune action n’est annulée par l’outil de tickets : il faut libérer l’appareil explicitement.",
        ),
        say(
          'Préserver la chaîne de preuve lors d’un incident',
          '<p>Le paquet de collecte Live Response fige les événements, le ticket <code>INC-417</code>, l’horodatage et l’opérateur. En cas de dépôt de plainte ou d’audit CNIL, cette traçabilité prouve ce qui a été observé sur le poste avant toute remise en réseau.</p>',
        ),
        mission(
          'edr-4',
          'Mission 4 — Confiner COM-TH01 et clôturer INC-417',
          'Exécute le cycle complet sur COM-TH01 : isolement, collecte du package d’examen, analyse complète, libération et résolution de l’alerte.',
        ),
        recap([
          'L’isolement EDR coupe les mouvements latéraux et l’exfiltration tout en conservant le canal de gestion EDR.',
          'Ne redémarre jamais un poste compromis avant d’avoir collecté les traces volatiles.',
          'Une intervention complète suit 6 étapes tracées sous ticket : Isoler → Ouvrir la session → Collecter → Fermer → Valider par analyse complète → Libérer.',
        ]),
      ],
      cards: [
        ['Que laisse passer l’isolement réseau EDR ?', 'Uniquement le canal chiffré entre l’agent EDR et la console de gestion ; tout autre trafic réseau est bloqué.'],
        ['Pourquoi ne faut-il pas redémarrer immédiatement un poste compromis ?', 'Parce que le redémarrage détruit les traces volatiles en mémoire et ne supprime pas les mécanismes de persistance sur disque ou dans le registre.'],
        ['Quel est le rôle d’une session Live Response (réponse en direct) ?', 'Permettre à l’analyste d’inspecter un poste isolé, de collecter des artefacts forensiques et d’exécuter des actions de remédiation tracées.'],
        ['Quelles conditions doivent être réunies avant de reconnecter un poste isolé ?', 'Package d’examen collecté, session de réponse en direct fermée, alerte classée et commentée, correction validée par une analyse antivirus complète.'],
        ['Pourquoi chaque action de réponse en direct doit-elle référencer un ticket d’incident ?', 'Pour garantir la traçabilité, le contrôle des habilitations et la conformité en cas d’audit ou de procédure judiciaire.'],
      ],
    },

    // =================================================================== c6 Chapitre 6
    {
      id: 'c6',
      name: 'Chapitre 6',
      title: 'Faux positifs, exceptions bornées et rejeu de règles',
      mins: 25,
      pitch: 'Réduire la fatigue d’alerte sans jamais créer d’angle mort global grâce aux exceptions ciblées et au rejeu.',
      learn: [
        'Distinguer une activité légitime autorisée d’un faux positif technique',
        'Construire une exception de détection strictement bornée (périmètre + expiration ≤ 7 jours)',
        'Valider l’impact d’une exception par rejeu historique avant publication',
      ],
      scenes: [
        say(
          'La fatigue d’alerte : l’ennemi silencieux du SOC',
          '<p>Un SOC noyé sous 200 alertes répétitives par jour finit par cliquer sur « Fermer » par réflexe — et rate le vrai incident caché au milieu. Pourtant, la pire réponse à un faux positif est de <b>désactiver la règle</b> ou d’exclure <code>powershell.exe</code> partout.</p>' +
            '<p>La bonne ingénierie de détection repose sur des <b>exceptions chirurgicales</b>, que Defender appelle des <b>règles d’ajustement des alertes</b> (<b>Paramètres → Ajustement des alertes</b>) :</p>' +
            '<ol class="must"><li><b>Périmètre minimal</b> : un poste précis (<code>BIL-07</code>), un parent précis (<code>EXCEL.EXE</code>), un document précis (<code>Ventes.xlsm</code>) et un signataire vérifié (<code>Aurora BI</code>).</li>' +
            '<li><b>Durée bornée</b> : une date d’expiration obligatoire (7 jours max chez Aurora) qui force une revue ou une correction définitive côté métier.</li>' +
            '<li><b>Journalisation maintenue</b> : l’alerte est supprimée par l’ajustement, mais l’événement reste dans la télémétrie (<i>Journal seul</i>) au lieu de disparaître.</li></ol>',
        ),
        game(
          'diff',
          'Comparer une exception sûre et une exception dangereuse',
          'Repère dans chaque manche le paramètre qui rend l’exception risquée.',
          {
            heads: ['Exception A (ciblée)', 'Exception B (à risque)'],
            rounds: [
              {
                p: 'Quelle ligne de l’exception B crée un angle mort sur tout le parc ?',
                f: [
                  ['Règle', 'R17 (Office → PowerShell)', 'R17 (Office → PowerShell)'],
                  ['Périmètre poste', 'BIL-07 uniquement', 'Tous les postes (*)'],
                  ['Parent → Enfant', 'EXCEL.EXE → powershell.exe', 'EXCEL.EXE → powershell.exe'],
                  ['Expiration', '7 jours (CHG-221)', '7 jours (CHG-221)'],
                ],
                a: 1,
                w: 'Étendre l’exception à tous les postes (<code>*</code>) permettrait à un attaquant d’exploiter le même motif sur n’importe quelle machine du siège ou du stade.',
              },
              {
                p: 'Quelle ligne de l’exception B oublie de vérifier l’authenticité du script ?',
                f: [
                  ['Poste', 'BIL-07', 'BIL-07'],
                  ['Document', 'Ventes.xlsm', 'Ventes.xlsm'],
                  ['Signataire script', 'Aurora BI (vérifié)', 'Aucun (tous les scripts)'],
                  ['Décision', 'Journal seul', 'Journal seul'],
                ],
                a: 2,
                w: 'Sans contrainte sur le signataire, n’importe quel fichier renommé <code>Ventes.xlsm</code> pourrait lancer PowerShell sans déclencher d’alerte.',
              },
            ],
          },
        ),
        quiz(
          "Après avoir créé la règle d’ajustement sur BIL-07 pour A21, tu réexécutes la règle R17. Quel résultat attends-tu ?",
          [
            "Plus aucun résultat sur les trois postes : l’ajustement neutralise la règle R17 pour tout le parc",
            "Les trois postes toujours en alerte : un ajustement ne s’applique qu’après 24 heures de propagation",
            "BIL-07 supprimé par l’ajustement, COM-TH01 et BIL-08 toujours en alerte",
          ],
          2,
          "L’exécution vérifie que l’ajustement ne vise que le cas autorisé (poste, parent, enfant, document signé) et laisse intacte la détection des vrais incidents. Si plus rien ne remonte, l’ajustement est trop large : c’est un angle mort, pas un succès. Aucun délai de propagation n’est attendu ici : le résultat se lit immédiatement.",
        ),
        explore(
          'edr-5',
          'edr',
          'Inspecter l’alerte A21 sur BIL-07',
          'Ouvre l’alerte <b>A21</b> dans le portail pour vérifier le signataire <code>Aurora BI</code> et le ticket <code>CHG-221</code>.',
          {
            t: 'Consulter l’alerte A21 dans le portail Defender',
            c: (L) => !!(L.seen && L.seen['alerteA21']),
          },
        ),
        say(
          'Quand une exception doit-elle être remplacée par une correction ?',
          '<p>Une exception de 7 jours est un répit opérationnel, pas une architecture pérenne. Dès que possible, on corrige la cause racine côté métier (déplacer l’export Excel dans un service dédié) afin de supprimer l’exception et d’activer ASR en blocage.</p>',
        ),
        quiz(
          "Face à un faux positif récurrent comme Ventes.xlsm sur BIL-07, pourquoi ne pas ajouter une exclusion antivirus sur C:\\Users ou désactiver la règle R17 ?",
          [
            "Parce que Windows interdit d’exclure C:\\Users et que Defender for Endpoint bloque la désactivation d’une règle",
            "Parce que cela aveugle tout le parc face aux vrais vecteurs Office → PowerShell, alors qu’un ajustement ciblé ne couvre que le cas autorisé",
            "Parce qu’une exclusion de dossier dégrade fortement les performances du poste à chaque ouverture de fichier",
          ],
          1,
          "Exclure <code>C:\\Users</code> ou couper R17 crée un angle mort global, exploitable par n’importe quelle pièce jointe. Rien n’empêche techniquement ces mauvais réglages : c’est justement le piège. Une exclusion allège plutôt l’analyse ; elle ne ralentit pas le poste, elle l’expose.",
        ),
        mission(
          'edr-5',
          'Mission 5 — Traiter A21, ajuster l’alerte (CHG-221) et réenregistrer R17',
          'Classe A21 en activité attendue, résous-la, crée la règle d’ajustement ciblée (≤ 7 j) puis exécute et enregistre R17.',
        ),
        recap([
          'Ne désactive jamais une règle critique pour faire taire un faux positif métier.',
          'Une exception sûre combine poste + parent + enfant + document + signataire + date d’expiration courte.',
          'Le rejeu avant publication prouve que les témoins positifs restent détectés.',
        ]),
      ],
      cards: [
        ['Pourquoi une exception de détection doit-elle avoir une date d’expiration ?', 'Pour éviter l’accumulation d’angles morts permanents et imposer une revue périodique ou une correction métier.'],
        ['Que signifie la décision « Journal seul » lors d’un rejeu de règle ?', 'L’événement reste enregistré dans la télémétrie pour les enquêtes futures mais ne déclenche plus d’alerte SOC.'],
        ['Quels critères rendent une exception sur R17 chirurgicale ?', 'Le poste cible, le processus parent, le processus enfant, le document précis, le signataire du script et la référence de changement.'],
        ['Quel est le risque principal de la fatigue d’alerte ?', 'Amener les analystes à fermer des alertes par automatisme et manquer un incident réel noyé dans le bruit.'],
        ['Que vérifie Aurora avant d’enregistrer une règle de détection modifiée ?', 'Qu’au moins un vrai positif génère toujours une alerte lors de l’exécution sur la télémétrie historique.'],
      ],
    },

    // =================================================================== c7 Chapitre 7
    {
      id: 'c7',
      name: 'Chapitre 7',
      title: 'Référentiels CIS Benchmarks et guides ANSSI',
      mins: 25,
      pitch: 'Structurer le durcissement des postes Windows autour d’un profil Socle puis Renforcé : BitLocker, séquestre, pare-feu et conformité.',
      learn: [
        'Comprendre la logique des niveaux CIS (L1 / L2) et des recommandations ANSSI (Socle / Renforcé)',
        'Vérifier les prérequis de BitLocker (séquestre externe avant protection)',
        'Contrôler le pare-feu Windows sur les 3 profils (Domain, Private, Public) et la signature SMB',
      ],
      scenes: [
        say(
          'Pourquoi s’appuyer sur CIS Benchmarks et les guides ANSSI ?',
          '<p>Durcir un poste Windows au hasard crée des pannes imprévisibles et laisse des brèches oubliées. Deux référentiels font foi : les <b>CIS Benchmarks</b>, publiés par le <i>Center for Internet Security</i> (une association américaine), en deux niveaux (Level 1 et Level 2), et les <b>guides de l’ANSSI</b> (<i>Agence nationale de la sécurité des systèmes d’information</i>, l’autorité française). Ils listent, réglage par réglage, quoi configurer et pourquoi, priorisés par rapport bénéfice/risque. Aurora en tire deux profils :</p>' +
            '<div class="duo"><div><h4>Profil Socle (≈ CIS Level 1)</h4><p>Hygiène indispensable sur 100 % du parc, faible impact métier : capteur EDR, Defender + Tamper, Sysmon/4688, BitLocker + séquestre, pare-feu 3 profils, LSA Protection, verrouillage 10 min, correctifs.</p></div>' +
            '<div><h4>Profil Renforcé (≈ CIS Level 2)</h4><p>Défense en profondeur pour postes sensibles et administration : Credential Guard, signature SMB requise, règles ASR en blocage, AppLocker, WDAC et exercice de restauration validé.</p></div></div>' +
            '<div class="tip">Protection LSA et Credential Guard (chapitre 8), ASR, AppLocker et WDAC (chapitre 9) arrivent bientôt : retiens seulement ici dans quel profil chacun tombe.</div>',
        ),
        say(
          'BitLocker, séquestre externe et pare-feu multi-profils',
          '<p>Trois erreurs classiques reviennent dans presque tous les audits de postes :</p>' +
            '<ol class="must"><li><b>Confondre volume chiffré et volume protégé</b> : un disque peut afficher <code>EncryptionPercentage: 100</code> tout en ayant <code>ProtectionStatus: Off</code> (protection suspendue : le temps d’une maintenance, la clé est laissée en clair sur le disque, et n’importe qui peut le lire). La confidentialité hors tension exige des protecteurs actifs (TPM + clé de récupération).</li>' +
            '<li><b>Activer BitLocker sans séquestre vérifié</b> : si la clé de récupération n’est pas vérifiée dans le coffre externe (AD / Entra ID / coffre Aurora), une mise à jour BIOS peut verrouiller définitivement le poste.</li>' +
            '<li><b>Oublier les profils Private et Public du pare-feu</b> : un portable commercial quitte le siège dès le lendemain ; seul un pare-feu actif sur les 3 profils le protège en déplacement.</li></ol>',
        ),
        game(
          'sort',
          'Profil Socle ou Profil Renforcé ?',
          'Classe chaque contrôle dans le profil Aurora correspondant.',
          {
            cats: ['Profil Socle (hygiène de base)', 'Profil Renforcé (défense avancée)'],
            items: [
              ['Protection contre la falsification (Tamper Protection) et purge des exclusions', 0, 'Indispensable sur chaque poste dès le profil Socle.'],
              ['BitLocker protégé avec séquestre de récupération vérifié', 0, 'Protège les données en cas de vol ou perte du poste (Socle).'],
              ['Pare-feu Windows actif sur Domain, Private et Public', 0, 'Empêche les mouvements latéraux et l’exposition sur réseaux publics (Socle).'],
              ['App Control for Business (WDAC) en mode Appliqué', 1, 'Contrôle d’intégrité strict exigeant recette par anneaux (Renforcé).'],
              ['Credential Guard (VBS) et signature SMB cliente requise', 1, 'Renforce l’identité et l’intégrité réseau après validation des dépendances (Renforcé).'],
            ],
          },
        ),
        game(
          'edrCis',
          'Prérequis et preuves de durcissement CIS',
          'Identifie le prérequis ou la vérification exacte pour chaque contrôle.',
          {
            rounds: [
              {
                title: 'Reprise de BitLocker sur ADM-QL01',
                prompt: 'Le volume C: est chiffré à 100 % mais sa protection est suspendue. Quel prérequis dois-tu vérifier AVANT de reprendre BitLocker ?',
                options: [
                  'Vérifier que la clé de récupération est bien séquestrée hors du poste (Coffre / Entra / AD)',
                  'Désactiver le pare-feu Windows pendant la reprise',
                  'Supprimer le compte administrateur local',
                ],
                answer: 0,
                explain: 'Sans séquestre externe vérifié, un changement matériel ou une mise à jour TPM/UEFI peut verrouiller définitivement le poste sans moyen de récupération.',
              },
              {
                title: 'Pare-feu du portable de Thomas',
                prompt: '<code>Get-NetFirewallProfile</code> affiche <code>Domain: True</code>, <code>Private: True</code>, <code>Public: False</code>. Thomas part demain en rendez-vous client. Que fais-tu ?',
                options: [
                  'Rien : le poste est joint au domaine, seul le profil Domain compte',
                  'Activer le profil Public (Set-NetFirewallProfile -Profile Public -Enabled True) : c’est lui qui s’applique sur le Wi-Fi d’un hôtel ou d’une gare',
                  'Désactiver le profil Private pour homogénéiser les trois profils',
                ],
                answer: 1,
                explain: 'Hors du siège, Windows applique le profil Public : c’est justement là que le poste est le plus exposé. Les trois profils doivent être actifs.',
              },
            ],
          },
        ),
        quiz(
          "Get-BitLockerVolume affiche VolumeStatus = FullyEncrypted, EncryptionPercentage = 100 et ProtectionStatus = Off. Le poste est-il protégé en cas de vol ?",
          [
            "Non : la protection est suspendue, la clé est stockée en clair sur le disque tant que les protecteurs ne sont pas repris",
            "Oui : le chiffrement complet suffit, ProtectionStatus indique seulement si la clé est sauvegardée dans Entra ID",
            "Oui, tant que le TPM est présent : il exige le code PIN au démarrage même quand la protection est suspendue",
          ],
          0,
          "Suspendre BitLocker laisse une clé en clair sur le volume pour une maintenance : un voleur lit le disque sans TPM ni clé de récupération. <code>ProtectionStatus</code> ne dit rien de la sauvegarde de la clé, qui se vérifie à part. Et quand la protection est suspendue, le TPM ne demande plus rien : c’est tout l’intérêt de la suspension.",
        ),
        say(
          'Mesurer et comparer dans le temps : la dérive de configuration',
          '<p>Un poste durci aujourd’hui peut dériver dans trois mois après une intervention de dépannage. C’est pourquoi on fige des <b>évaluations datées</b> (onglet <b>Conformité aux bases de référence</b> du portail, ou <code>Invoke-HardeningKitty -Mode Audit</code> au terminal) et on les compare dans l’<b>historique des évaluations</b> pour repérer immédiatement toute régression.</p>',
        ),
        say(
          'Signature SMB ou chiffrement SMB : le sceau et l’enveloppe',
          '<p>Quand <code>COM-TH01</code> ouvre un partage sur <code>srv-fic01</code>, les échanges passent par SMB. Deux protections différentes existent :</p>' +
            '<div class="duo"><div><h4>Signature (le sceau de cire)</h4><p>Chaque paquet porte une preuve de son expéditeur : toute modification en route se voit. Elle déjoue le <b>relais NTLM</b>, où un attaquant intercepte une authentification pour la rejouer vers un autre serveur. Réglage client : <code>RequireSecuritySignature</code>. Le contenu reste lisible.</p></div>' +
            '<div><h4>Chiffrement (l’enveloppe opaque)</h4><p>Le contenu devient illisible pour qui écoute le réseau : c’est la confidentialité. Il se règle à part, côté serveur (<code>EncryptData</code>).</p></div></div>',
        ),
        quiz(
          "Quelle est la différence entre la signature SMB cliente requise et le chiffrement SMB ?",
          [
            "Aucune différence pratique : exiger la signature active automatiquement le chiffrement SMB 3 sur la session",
            "La signature protège la confidentialité des fichiers échangés, le chiffrement garantit l’identité du serveur",
            "La signature garantit l’intégrité et l’authenticité des échanges (anti-relais NTLM), le chiffrement protège la confidentialité",
          ],
          2,
          "Exiger la signature (<code>RequireSecuritySignature</code>) bloque le relais NTLM et la falsification de paquets. Elle n’active pas le chiffrement, qui se règle à part (<code>EncryptData</code> côté serveur). Inverser les rôles est une erreur fréquente : la signature, c’est l’intégrité ; le chiffrement, c’est la confidentialité.",
        ),
        recap([
          'Le profil Socle (CIS L1) couvre l’hygiène de base sur tout le parc ; le profil Renforcé (CIS L2) ajoute les contrôles à forte exigence de recette.',
          'Ne reprends jamais BitLocker sans avoir vérifié la présence de la clé de récupération dans un séquestre externe.',
          'Le pare-feu Windows doit être vérifié sur ses trois profils (Domain, Private, Public).',
        ]),
      ],
      cards: [
        ['Quelle est la différence entre VolumeStatus = FullyEncrypted et ProtectionStatus = On dans BitLocker ?', 'FullyEncrypted indique que les données sont chiffrées, mais seul ProtectionStatus = On garantit que les protecteurs (TPM / clé) sont actifs et que la clé n’est pas suspendue en clair.'],
        ['Pourquoi vérifier le séquestre de récupération avant de protéger un volume BitLocker ?', 'Pour garantir qu’une personne habilitée pourra déverrouiller le poste en cas de panne TPM, de mise à jour micrologicielle ou d’incident.'],
        ['Que protège la signature SMB cliente requise (RequireSecuritySignature) ?', 'L’intégrité et l’authenticité des échanges SMB contre les attaques par relais (NTLM relay) ou altération en transit ; elle ne chiffre pas le contenu.'],
        ['Comment comparer deux mesures de conformité d’un poste ?', 'On fige une évaluation datée (portail ou Invoke-HardeningKitty -Mode Audit), puis on compare deux évaluations dans l’historique : chaque contrôle apparaît Corrigé, Stable ou en Régression.'],
        ['Pourquoi distinguer profil Socle et profil Renforcé dans un programme de durcissement ?', 'Pour déployer rapidement les mesures à faible risque sur 100 % du parc (Socle) tout en menant des recettes par anneaux pour les mesures plus contraignantes (Renforcé).'],
      ],
    },

    // =================================================================== c8 Chapitre 8
    {
      id: 'c8',
      name: 'Chapitre 8',
      title: 'Protection de l’identité : LSA Protection et Credential Guard',
      mins: 25,
      pitch: 'Verrouiller LSASS contre l’extraction d’identifiants en mémoire grâce à RunAsPPL, VBS et Credential Guard.',
      learn: [
        'Expliquer pourquoi le processus LSASS est une cible prioritaire post-intrusion',
        'Différencier Protection LSA (RunAsPPL) et Credential Guard (isolation VBS)',
        'Vérifier leur activation réelle après redémarrage (WinInit 12 et Win32_DeviceGuard)',
      ],
      scenes: [
        say(
          'Protéger les secrets en mémoire : LSASS sous haute garde',
          '<p>Une fois administrateur local sur un poste, un attaquant cherche à rebondir vers d’autres machines ou vers Active Directory. Sa cible historique : la mémoire du processus <code>lsass.exe</code> (<i>Local Security Authority Subsystem Service</i>), qui manipule les tickets Kerberos et les condensats NTLM.</p>' +
            '<div class="duo"><div><h4>Protection LSA (RunAsPPL)</h4><p>Exécute <code>lsass.exe</code> comme <i>Protected Process Light</i>. Empêche les processus non protégés d’ouvrir sa mémoire et bloque le chargement de DLL non signées. Preuve après redémarrage : événement <b>WinInit 12</b>.</p></div>' +
            '<div><h4>Credential Guard (VBS)</h4><p>Isole les secrets de domaine dans un conteneur virtualisé sécurisé par l’hyperviseur (VBS). Même un code noyau compromis ne peut plus lire directement les secrets NTLM/Kerberos. Preuve : <code>SecurityServicesRunning</code> contient <b>1</b> dans <code>Win32_DeviceGuard</code>.</p></div></div>',
        ),
        quiz(
          "Tu viens d’activer la protection LSA et Credential Guard sur ADM-QL01. Pourquoi le portail les affiche-t-il encore en « Redémarrage en attente » ?",
          [
            "Parce que la stratégie a échoué et sera retentée au prochain cycle d’application des stratégies de groupe",
            "Parce que LSASS et l’environnement VBS ne s’initialisent qu’au démarrage : un redémarrage en fenêtre de maintenance est requis",
            "Parce que le portail attend la sauvegarde de la clé BitLocker avant d’activer toute protection d’identité",
          ],
          1,
          "LSASS et la sécurité basée sur la virtualisation démarrent avec Windows : le réglage est enregistré, il ne devient effectif qu’après redémarrage (l’événement Wininit 12 le confirme). Un échec apparaîtrait comme « Non conforme », pas « en attente ». Et la clé BitLocker ne conditionne que la reprise de BitLocker, pas la protection LSA.",
          { try: true },
        ),
        game(
          'pick',
          'Vérifier la protection d’identité en PowerShell',
          'Choisis la bonne interprétation des sorties PowerShell.',
          {
            rounds: [
              {
                p: '<code>Get-CimInstance -Namespace root\\Microsoft\\Windows\\DeviceGuard -ClassName Win32_DeviceGuard</code> renvoie <code>SecurityServicesConfigured: {1, 2}</code> et <code>SecurityServicesRunning: {2}</code>. Quel est l’état réel de Credential Guard ?',
                o: [
                  'Configuré mais pas encore actif (un redémarrage ou un prérequis VBS manque)',
                  'Actif et fonctionnel',
                  'Désinstallé de Windows',
                ],
                a: 0,
                w: 'La valeur <code>1</code> désigne Credential Guard (et <code>2</code> HVCI). Tant que <code>1</code> n’apparaît pas dans <code>SecurityServicesRunning</code>, Credential Guard ne tourne pas encore.',
              },
              {
                p: 'Quel événement du journal System confirme que LSASS a démarré en mode protégé (RunAsPPL) ?',
                o: [
                  'Sysmon ID 3',
                  'WinInit ID 12 (démarrage protégé de LSASS)',
                  'Defender ID 1122',
                ],
                a: 1,
                w: 'L’événement <code>WinInit 12</code> dans le journal System atteste que LSASS a bien été lancé comme processus protégé au démarrage.',
              },
            ],
          },
        ),
        say(
          'Recenser les modules tiers avant d’activer RunAsPPL',
          '<p>Avant d’activer la Protection LSA sur un parc complet, recense les agents d’authentification tiers (filtres de mots de passe, SSO anciens, lecteurs de badges) : tout module non signé selon les exigences Microsoft sera refusé au chargement de LSASS.</p>',
        ),
        quiz(
          "Credential Guard est actif sur un poste. Protège-t-il un utilisateur qui saisit son mot de passe sur un site de hameçonnage ?",
          [
            "Non : Credential Guard isole en mémoire les secrets Windows (NTLM, Kerberos), pas ce que l’utilisateur tape dans un navigateur",
            "Oui : Credential Guard chiffre le mot de passe saisi, et le site ne reçoit qu’une empreinte inutilisable",
            "Oui, sur un poste joint à Entra ID : Credential Guard refuse d’envoyer le mot de passe à un domaine inconnu",
          ],
          0,
          "Credential Guard protège contre le vol de secrets en mémoire après compromission du poste. Un mot de passe saisi dans une page piégée part en clair vers l’attaquant. Ce qui résiste au hameçonnage, ce sont les méthodes liées à l’origine (clés FIDO2, passkeys) et la protection anti-hameçonnage de Windows, pas Credential Guard.",
        ),
        mission(
          'edr-6',
          'Mission 6 — Atteindre 100 % sur le Socle CIS d’ADM-QL01',
          'Durcis l’ensemble des contrôles Socle d’ADM-QL01 (BitLocker + séquestre, pare-feu, verrouillage, LSA Protection, correctifs), redémarre le poste et valide la mesure Socle à 100 %.',
        ),
        recap([
          'La Protection LSA (RunAsPPL) protège LSASS contre l’accès mémoire non autorisé ; sa preuve est l’événement WinInit 12 après redémarrage.',
          'Credential Guard isole les secrets de domaine via la virtualisation (VBS) ; sa preuve est la valeur 1 dans SecurityServicesRunning.',
          'Toute modification exigeant un redémarrage (LSA, Credential Guard, correctifs) doit être planifiée en fenêtre de maintenance puis re-vérifiée.',
        ]),
      ],
      cards: [
        ['À quoi sert la Protection LSA (RunAsPPL) ?', 'Exécuter lsass.exe en tant que Protected Process Light pour empêcher l’extraction de secrets mémoire par des processus non protégés et bloquer les plugins non signés.'],
        ['Comment vérifier que la Protection LSA est réellement active après redémarrage ?', 'En recherchant l’événement WinInit 12 dans le journal System.'],
        ['Comment fonctionne Credential Guard ?', 'Il utilise la sécurité basée sur la virtualisation (VBS) pour isoler les secrets de domaine (NTLM, tickets Kerberos) hors de portée du système d’exploitation classique.'],
        ['Quelle classe CIM vérifie l’état de Credential Guard ?', 'Win32_DeviceGuard dans l’espace de noms root\\Microsoft\\Windows\\DeviceGuard (vérifier que 1 figure dans SecurityServicesRunning).'],
        ['Credential Guard protège-t-il un mot de passe saisi par l’utilisateur sur un site web ?', 'Non : Credential Guard protège les secrets d’authentification Windows/domaine, pas les saisies clavier ou les cookies navigateur.'],
      ],
    },

    // =================================================================== c9 Chapitre 9
    {
      id: 'c9',
      name: 'Chapitre 9',
      title: 'Réduction de surface : règles ASR, AppLocker et WDAC',
      mins: 30,
      pitch: 'Bloquer proactivement les techniques d’exécution les plus utilisées (enfants Office, binaires et pilotes non approuvés).',
      learn: [
        'Comprendre le rôle des règles ASR (Attack Surface Reduction) et lire leurs Event IDs (1122 / 1121)',
        'Distinguer AppLocker (contrôle par groupe/utilisateur) et App Control for Business / WDAC (confiance appareil + noyau)',
        'Expliquer pourquoi le mode Audit est obligatoire avant tout passage en blocage',
      ],
      scenes: [
        quiz(
          "La caisse CAISSE-02 ne doit faire tourner que trois logiciels : le système, la caisse et l’impression des tickets. À ton avis, quelle approche la protège le mieux ?",
          [
            "Tenir à jour la liste de tous les programmes interdits et bloquer ceux qui y figurent",
            "N’autoriser que les trois logiciels prévus : tout le reste est refusé, même ce que personne n’a encore jamais vu",
            "Compter uniquement sur l’antivirus, qui reconnaîtra tôt ou tard les programmes dangereux",
          ],
          1,
          "C’est la logique de la liste d’autorisation : on décrit le peu qui est permis plutôt que l’infini de ce qui est interdit. Une liste d’interdits a toujours un train de retard, car un maliciel inédit n’y figure pas encore. L’antivirus, lui, ne reconnaît que ce qu’il connaît déjà : on l’a vu dès le prologue.",
          { try: true },
        ),
        say(
          'Contrôle des applications et réduction de la surface d’attaque',
          '<p>La <b>surface d’attaque</b>, ce sont toutes les portes qu’un attaquant peut essayer : chaque programme exécutable, chaque macro, chaque pilote. La réduire, c’est fermer les portes inutiles <i>avant</i> toute alerte.</p>' +
            '<p>Le <b>contrôle des applications</b> applique une <b>liste d’autorisation</b> : comme un videur avec la liste des invités, il laisse entrer ce qui est approuvé (par éditeur signataire, chemin ou empreinte) et refuse tout le reste. Plus besoin de reconnaître le maliciel : il n’est simplement pas sur la liste.</p>',
        ),
        say(
          'Trois verrous complémentaires sur l’exécution',
          '<p>Détecter <code>WINWORD.EXE → powershell.exe</code> après coup est utile ; l’empêcher d’exister est encore meilleur. Windows propose trois mécanismes complémentaires, chacun avec un mode <b>Audit</b> (il note ce qu’il <i>aurait</i> bloqué) et un mode <b>Blocage</b>, repérables à leur Event ID :</p>' +
            '<div class="idgrid">' +
            '<div><b>Règles ASR (<i>Attack Surface Reduction</i>, Defender)</b><span>Ciblent des comportements précis (ex. <code>D4F940AB-401B-4EFC-AADC-AD5F3C50688A</code> : bloquer les processus enfants Office). Audit : <b>1122</b> ; Blocage : <b>1121</b>.</span></div>' +
            '<div><b>AppLocker</b><span>Liste d’autorisation par utilisateur/groupe (exécutables, scripts, MSI) via le service <code>AppIDSvc</code>. Audit EXE : <b>8003</b> ; Blocage EXE : <b>8004</b>.</span></div>' +
            '<div><b>App Control for Business (WDAC)</b><span>Intégrité de code au niveau de l’appareil entier, incluant les <b>pilotes noyau</b>. Audit : <b>3076</b> ; Application : <b>3077</b>.</span></div>' +
            '</div>',
        ),
        game(
          'match',
          'Event IDs d’audit et de blocage',
          'Associe chaque mécanisme de contrôle d’exécution à ses Event IDs (Audit / Blocage).',
          {
            pairs: [
              ['Règles ASR (Defender Operational)', '1122 (Audit) / 1121 (Blocage)'],
              ['AppLocker — collection Exécutables', '8003 (Audit) / 8004 (Blocage)'],
              ['App Control for Business (WDAC — CodeIntegrity)', '3076 (Audit) / 3077 (Blocage)'],
              ['Protection LSA (System — WinInit)', '12 (Démarrage protégé de LSASS)'],
            ],
          },
        ),
        say(
          'Pourquoi commencer systématiquement en mode Audit ?',
          '<p>Activer ASR, AppLocker ou WDAC directement en blocage sur un parc de 400 postes est la recette garantie d’une crise métier : un vieil export Excel, un outil de caisse ou un pilote d’imprimante non signé s’arrête brutalement.</p>' +
            '<p>En mode <b>Audit</b>, le système laisse l’action s’exécuter mais journalise ce qu’il <i>aurait bloqué</i> (<code>1122</code> pour ASR, <code>8003</code> pour AppLocker, <code>3076</code> pour WDAC). On corrige alors la dépendance métier (ex. déplacer l’export dans un service dédié ou installer un pilote signé) avant de passer en blocage.</p>',
        ),
        quiz(
          "Quelle différence majeure distingue App Control for Business (WDAC) d’AppLocker ?",
          [
            "AppLocker contrôle aussi les pilotes noyau, alors que WDAC se limite aux applications installées par l’utilisateur",
            "WDAC s’applique à tout l’appareil, pilotes noyau compris, alors qu’AppLocker filtre en mode utilisateur, par utilisateur ou groupe",
            "WDAC fait partie de Defender for Endpoint et ne fonctionne qu’avec une licence Plan 2 active sur le poste",
          ],
          1,
          "WDAC repose sur l’intégrité du code de Windows et couvre aussi les pilotes : c’est pourquoi un pilote d’impression non signé crée un conflit en recette sur le groupe Stade. C’est AppLocker qui se limite au mode utilisateur. WDAC est intégré à Windows et ne dépend d’aucune licence Defender.",
        ),
        explore(
          'edr-7',
          'edr',
          'Consulter les configurations de la base de référence',
          'Ouvre <b>Gestion des vulnérabilités → Évaluation des bases de référence</b>, onglet <b>Configurations</b>, et clique sur <b>Lire</b> sur la ligne <code>asr</code> pour examiner sa justification, sa vérification et son impact.',
          {
            t: 'Consulter la fiche détaillée de la configuration ASR',
            c: (L) => !!(L.seen && L.seen['contrôleasr']),
          },
        ),
        say(
          'Dépendances techniques : Defender actif pour ASR, AppIDSvc pour AppLocker',
          '<p>Chaque verrou d’exécution a son propre prérequis système : les règles ASR exigent que le moteur Microsoft Defender soit actif en temps réel ; AppLocker exige le démarrage du service <code>AppIDSvc</code> ; WDAC exige un inventaire propre des politiques de base et des politiques supplémentaires.</p>',
        ),
        game(
          'match',
          'Lire le mode d’une règle ASR',
          'Dans <code>Get-MpPreference</code>, deux tableaux vont par paires : <code>AttackSurfaceReductionRules_Ids</code> (le GUID de chaque règle) et <code>AttackSurfaceReductionRules_Actions</code> (son mode, à la même position). Le mode est un code chiffré. Associe chaque code à son effet.',
          {
            pairs: [
              ['0', 'Désactivée : la règle ne fait rien'],
              ['1', 'Bloquer : l’action est empêchée (événement 1121)'],
              ['2', 'Audit : l’action passe, mais l’événement 1122 la note'],
              ['6', 'Avertir : l’utilisateur peut passer outre après un message'],
            ],
          },
        ),
        quiz(
          "Dans Get-MpPreference, AttackSurfaceReductionRules_Ids contient le GUID de la règle « enfants Office » et AttackSurfaceReductionRules_Actions la valeur 2. Quel est le mode actif ?",
          [
            "Bloquer : la règle bloque le processus enfant et journalise l’événement 1121",
            "Avertir : l’utilisateur peut débloquer l’action après un avertissement (événement 1129)",
            "Audit : la règle journalise l’événement 1122 sans bloquer",
          ],
          2,
          "Les deux tableaux sont parallèles : l’action d’indice <i>n</i> s’applique au GUID d’indice <i>n</i>. Codes : <code>0</code> désactivé, <code>1</code> bloquer (1121), <code>2</code> audit (1122), <code>6</code> avertir. Le mode bloquer correspond à 1, et le mode avertir à 6 : la valeur 2 ne laisse rien bloquer.",
        ),
        recap([
          'Les règles ASR bloquent des vecteurs d’attaque précis (ex. processus enfants Office) ; elles exigent Defender actif.',
          'AppLocker contrôle l’exécution par utilisateur/groupe (8003/8004), tandis que WDAC contrôle tout l’appareil et les pilotes (3076/3077).',
          'Le passage en mode Audit avec recette métier est obligatoire avant tout blocage en production.',
        ]),
      ],
      cards: [
        ['Que bloque la règle ASR D4F940AB-401B-4EFC-AADC-AD5F3C50688A ?', 'La création de processus enfants par les applications Microsoft Office (ex. WINWORD.EXE lançant powershell.exe).'],
        ['Quels sont les Event IDs Defender d’une règle ASR en mode Audit et en mode Blocage ?', '1122 en mode Audit (« aurait bloqué ») et 1121 en mode Blocage effectif.'],
        ['Quel service Windows est indispensable au fonctionnement d’AppLocker ?', 'Application Identity (AppIDSvc).'],
        ['Quels Event IDs CodeIntegrity signalent un audit ou un blocage WDAC ?', '3076 en mode Audit et 3077 en mode Appliqué (blocage).'],
        ['Pourquoi faut-il tester les pilotes de caisse/impression avant d’appliquer WDAC ?', 'Parce que WDAC contrôle aussi l’intégrité des pilotes noyau : un pilote non approuvé serait bloqué au chargement.'],
      ],
    },

    // =================================================================== c10 Chapitre 10
    {
      id: 'c10',
      name: 'Chapitre 10',
      title: 'Déploiement par anneaux et gestion des conflits métier',
      mins: 25,
      pitch: 'Industrialiser le durcissement sans jamais paralyser l’entreprise grâce aux anneaux Pilote → Siège → Stade.',
      learn: [
        'Structurer un déploiement progressif par anneaux (Pilote, Siège, Stade)',
        'Gérer un conflit remonté en recette Audit : corriger la dépendance puis retester avant promotion',
        'Vérifier les prérequis d’anneau (aucun poste isolé ou hors ligne, anneau précédent validé)',
      ],
      scenes: [
        say(
          'Pourquoi déployer par anneaux ?',
          '<p>Un durcissement réussi ne se mesure pas seulement au pourcentage de conformité : il se mesure à la <b>continuité de service</b>. Chez Aurora, bloquer la billetterie du stade un samedi soir serait catastrophique.</p>' +
            '<p>On découpe donc le parc en trois anneaux progressifs :</p>' +
            '<ol class="must"><li><b>Anneau 0 — Pilote</b> (<code>ADM-QL01</code>) : l’équipe IT essuie les plâtres en premier et valide la correction des conflits génériques.</li>' +
            '<li><b>Anneau 1 — Siège</b> (<code>COM-TH01</code>, <code>SD-LEA01</code>) : métiers bureautiques et support, représentatifs des usages quotidiens.</li>' +
            '<li><b>Anneau 2 — Stade</b> (<code>BIL-07</code>, <code>BIL-08</code>, <code>CAISSE-02</code>) : postes critiques avec périphériques dédiés (imprimantes de billets, caisses), promus uniquement quand Pilote et Siège sont stables.</li></ol>',
        ),
        game(
          'order',
          'Séquence de promotion d’un anneau',
          'Remets dans le bon ordre les étapes de déploiement d’une stratégie ASR ou WDAC sur un anneau.',
          {
            items: [
              '1. Vérifier que tous les postes de l’anneau ont un capteur actif et ne sont pas isolés',
              '2. Lancer la recette en mode Audit sur l’anneau',
              '3. Identifier et corriger le conflit métier éventuel (export Office ou pilote non signé)',
              '4. Relancer la recette en mode Audit pour confirmer la disparition du conflit',
              '5. Promouvoir l’anneau en mode Blocage / Appliqué',
            ],
          },
        ),
        game(
          'edrRing',
          'Gouvernance des anneaux face aux conflits',
          'Prends la bonne décision face aux conflits remontés sur Pilote et Stade.',
          {},
        ),
        quiz(
          "Pourquoi la procédure d’Aurora interdit-elle de promouvoir le groupe Siège en blocage ASR tant que le groupe Pilote est encore en audit ?",
          [
            "Pour respecter le déploiement progressif : chaque groupe valide le blocage avant d’exposer le suivant",
            "Parce que Defender for Endpoint limite une stratégie ASR en mode bloc à un seul groupe d’appareils",
            "Parce que les postes du Siège n’ont pas encore reçu les renseignements nécessaires au mode bloc",
          ],
          0,
          "L’ordre Pilote → Siège → Stade évite de propager une régression non détectée vers des postes métier critiques. Defender ne l’impose pas : c’est une discipline d’exploitation, appliquée ici par le simulateur. Une stratégie ASR peut viser autant de groupes qu’on veut, et le mode bloc ne dépend pas des renseignements de sécurité.",
        ),
        say(
          'Prévoir un plan de retour arrière avant chaque promotion',
          '<p>Même avec une recette en mode Audit, un cas limite peut apparaître après promotion. Un responsable d’infrastructure prépare toujours une voie de retour arrière rapide (retour en Audit sur l’anneau concerné) et coordonne le créneau avec les équipes métier (Léa au support, Sofiane au stade).</p>',
        ),
        mission(
          'edr-7',
          'Mission 7 — Déployer ASR Enfants Office sur les 3 anneaux',
          'Rétablis ADM-QL01 puis déploie la règle ASR en mode Blocage successivement sur Pilote, Siège et Stade en corrigeant chaque conflit en Audit.',
        ),
        recap([
          'Le déploiement par anneaux (Pilote → Siège → Stade) protège la production contre les régressions de durcissement.',
          'Un conflit en mode Audit se traite en corrigeant la dépendance métier puis en retestant avant promotion.',
          'Un anneau ne peut être promu si un poste est isolé, hors ligne ou si l’anneau précédent n’a pas validé la cible.',
        ]),
      ],
      cards: [
        ['Quel est l’objectif du déploiement par anneaux (rings) ?', 'Valider progressivement une stratégie de sécurité sur des populations de plus en plus critiques (Pilote → Siège → Stade) pour contenir tout impact métier.'],
        ['Que faire quand une recette en mode Audit remonte un conflit ?', 'Corriger la cause métier (ex. service dédié, pilote signé), relancer la recette en Audit pour confirmer le succès, puis seulement promouvoir en Blocage.'],
        ['Pourquoi un poste isolé bloque-t-il la promotion de son anneau ?', 'Parce que la stratégie ne peut pas être validée ni synchronisée proprement sur un poste en cours d’incident.'],
        ['Pourquoi les postes du Stade (BIL-07, BIL-08, CAISSE-02) forment-ils le dernier anneau ?', 'Parce qu’ils supportent la billetterie et la boutique (périphériques spécifiques et forte criticité les jours de match).'],
        ['Que faire si une promotion d’anneau provoque un incident métier imprévu ?', 'Revenir immédiatement en mode Audit sur l’anneau impacté, analyser les événements de blocage (1121/8004/3077), corriger la dépendance puis retester.'],
        ['Pourquoi faut-il relancer la recette après avoir corrigé un conflit ?', 'Pour prouver objectivement que la correction a éliminé le blocage avant de promouvoir l’anneau en mode Blocage/Appliqué.'],
      ],
    },

    // =================================================================== c11 Finale
    {
      id: 'c11',
      name: 'Finale',
      title: 'Crise au stade et conformité Renforcé',
      mins: 45,
      pitch: 'Mobiliser l’ensemble de la chaîne EDR et durcissement : contenir l’alerte critique A31, ajuster R31, valider le profil Renforcé et déployer WDAC.',
      learn: [
        'Conduire de bout en bout une réponse à incident critique (triage, confinement, collecte, clôture)',
        'Ajuster et réenregistrer une règle de corrélation temporelle (R31) après exécution sur l’historique',
        'Atteindre 100 % sur le profil Renforcé CIS/ANSSI et déployer WDAC sur tout le parc',
      ],
      scenes: [
        say(
          'Jour de match : tout se joue en même temps',
          '<p>14 h 10. Les portes du stade Aurora ouvrent dans deux heures. L’alerte critique <code>A31</code> éclate sur <code>BIL-08</code> (Sofiane) : une invitation factice a lancé <code>powershell.exe</code> puis tenté de contacter <code>192.0.2.44:443</code> en 9 secondes — la même destination que sur <code>COM-TH01</code> ce matin.</p>' +
            '<p>Un guichet de secours est prêt. Karim te donne carte blanche pour :</p>' +
            '<ol class="must"><li>Contenir et clôturer proprement l’incident critique <code>INC-431</code> sur <code>BIL-08</code>.</li>' +
            '<li>Resserrer et réenregistrer la règle personnalisée <code>R31</code> (≤ 30 s) après l’avoir exécutée sur l’historique.</li>' +
            '<li>Valider 100 % du profil <b>Renforcé</b> sur <code>ADM-QL01</code> (Credential Guard, SMB, ASR, AppLocker, WDAC, redémarrage et mesure).</li>' +
            '<li>Déployer <b>WDAC</b> en mode <b>Appliqué</b> sur les 3 anneaux (en réglant le conflit de pilote d’impression sur <code>Stade</code>).</li></ol>',
        ),
        quiz(
          "Pourquoi faut-il traiter l’alerte A31 et libérer BIL-08 de l’isolement AVANT de promouvoir WDAC sur le groupe Stade ?",
          [
            "Parce que l’application d’une stratégie WDAC efface les alertes encore ouvertes sur les appareils visés",
            "Parce qu’un groupe contenant un appareil isolé ne peut pas être promu, et qu’un incident actif passe avant un changement planifié",
            "Parce que BIL-08 appartient au groupe Pilote, qui doit toujours être promu en premier",
          ],
          1,
          "On contient d’abord l’incident, on valide la correction, on libère l’appareil, puis on reprend les changements planifiés. Appliquer WDAC n’efface aucune alerte : les deux mondes sont indépendants. BIL-08 est un poste de billetterie du groupe Stade, pas du groupe Pilote (ADM-QL01).",
        ),
        say(
          'Synthèse avant l’épreuve finale',
          '<p>Prends deux minutes pour planifier ton ordre d’exécution : traite d’abord l’alerte critique <code>A31</code> et reconnecte <code>BIL-08</code>, publie <code>R31</code>, puis durcis <code>ADM-QL01</code> à 100 % sur le profil <b>Renforcé</b> (avec redémarrage et mesure), et termine par la promotion <b>WDAC</b> sur <code>Siège</code> et <code>Stade</code>.</p>',
        ),
        game(
          'edrTriage',
          'Échauffement SOC : triage et confinement',
          'Valide tes réflexes de triage et de réponse en direct avant l’épreuve finale.',
          {},
        ),
        game(
          'edrCis',
          'Dernier échauffement avant la crise',
          'Vérifie tes réflexes sur les prérequis BitLocker, LSA et Credential Guard.',
          {},
        ),
        mission(
          'edr-8',
          'Mission 8 (Boss) — Crise BIL-08, profil Renforcé et WDAC global',
          'Mène l’opération complète : incident A31/INC-431, publication R31 ≤ 30 s, conformité Renforcé 100 % sur ADM-QL01 et déploiement WDAC sur Pilote, Siège et Stade.',
        ),
        say(
          'Bilan avec Karim',
          '<p>Le stade ouvre à l’heure. <code>BIL-08</code> est assaini et reconnecté, les traces <code>INC-431</code> sont archivées, <code>R31</code> corrèle en 30 secondes, <code>ADM-QL01</code> affiche 100 % en profil <b>Renforcé</b> et les 6 postes d’Aurora tournent sous <b>WDAC Appliqué</b>.</p>' +
            '<p>Tu maîtrises désormais les deux piliers indissociables de la sécurité des postes : <b>voir et contenir vite</b> (télémétrie, arbre de processus, isolement, Live Response, rejeu) et <b>réduire durablement la surface d’attaque</b> (CIS/ANSSI, BitLocker, LSA, Credential Guard, ASR, AppLocker, WDAC et anneaux).</p>',
        ),
        recap([
          'En crise, la priorité absolue va au confinement et à la collecte des traces avant tout changement de parc.',
          'La boucle complète EDR + durcissement relie chaque incident à une amélioration durable (règle affinée, exception bornée ou contrôle préventif promu par anneaux).',
          'Un poste véritablement durci combine visibilité (Sysmon/4688/collecteur), identité protégée (LSA + Credential Guard), données chiffrées (BitLocker + séquestre) et exécution maîtrisée (ASR + AppLocker + WDAC).',
        ]),
      ],
      cards: [
        ['Dans quel ordre gérer un incident actif et un déploiement de durcissement sur le même anneau ?', 'Toujours contenir, collecter, remédier et reconnecter le poste en incident avant de lancer la recette et la promotion de l’anneau.'],
        ['Quels sont les 4 piliers d’un poste Windows durci selon le profil Renforcé Aurora ?', 'Visibilité (EDR, Sysmon, 4688, collecteur), Prévention & Exécution (Defender, Tamper, ASR, AppLocker, WDAC), Identité (LSA Protection, Credential Guard) et Données/Réseau (BitLocker + séquestre, pare-feu, SMB signé).'],
        ['Pourquoi une évaluation de conformité datée est-elle nécessaire après le durcissement ?', 'Pour disposer d’une preuve horodatée opposable en audit et pouvoir calculer des deltas en cas de dérive ultérieure.'],
        ['Quel rôle joue le rejeu historique dans l’amélioration continue après un incident ?', 'Vérifier qu’une règle resserrée ou ajustée détecte bien l’incident passé tout en maintenant un bruit maîtrisé.'],
        ['Pourquoi l’exercice de restauration fait-il partie du profil Renforcé ?', 'Parce qu’une sauvegarde ou une image maître non testée n’offre aucune garantie de reprise ; le test valide aussi la remontée des journaux après reconstruction.'],
        ['Comment résumer la complémentarité entre EDR et durcissement ?', 'Le durcissement empêche la majorité des intrusions (prévention), tandis que l’EDR détecte, explique et contient rapidement ce qui passe malgré tout.'],
      ],
    },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
