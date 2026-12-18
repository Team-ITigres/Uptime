(function (G) {
  'use strict';

  const say = (t, b) => ({ k: 'say', t, b });
  const quiz = (q, o, a, e, extra = {}) => ({ k: 'quiz', q, o, a, e, ...extra });
  const game = (g, t, b, opts) => ({ k: 'game', g, t, b, opts });
  const explore = (lab, t, b, goal) => ({ k: 'explore', lab, console: 'vigie', t, b, goal });
  const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
  const recap = (pts) => ({ k: 'recap', pts });

  G.COURSE = {
    termBanner: 'Gestion des vulnérabilités et correctifs — Aurora Sport',
    ach: [
      ['vuln-inv', 'Carte du parc', 'Corriger l’inventaire CMDB et porter la couverture authentifiée au-delà de 50 %.'],
      ['vuln-fp', 'Œil de lynx', 'Prouver un rétroportage Linux par scan authentifié et automatiser la collecte.'],
      ['vuln-prio', 'Arbitre du risque', 'Prioriser par le risque réel (KEV, EPSS, exposition) et affecter les tickets SLA.'],
      ['vuln-lin', 'Chirurgien Linux', 'Corriger, activer en mémoire et automatiser les mises à jour de sécurité Linux.'],
      ['vuln-rings', 'Maître des anneaux', 'Déployer les correctifs Windows en vagues Pilote → Limité → Général.'],
      ['vuln-net', 'Flashage sans coupure', 'Mettre à jour un firmware réseau sous bascule HA avec sauvegarde et empreinte.'],
      ['vuln-zero', 'Cellule Zero-Day', 'Contenir un zero-day, encadrer une dérogation et corriger dès sortie éditeur.'],
      ['vuln-boss', 'Audit irréprochable', 'Boucler l’audit annuel Aurora avec rapports avant/après et revue indépendante.']
    ],
    missionAch: {
      'vuln-1': 'vuln-inv',
      'vuln-2': 'vuln-fp',
      'vuln-3': 'vuln-prio',
      'vuln-4': 'vuln-lin',
      'vuln-5': 'vuln-rings',
      'vuln-6': 'vuln-net',
      'vuln-7': 'vuln-zero',
      'vuln-8': 'vuln-boss'
    }
  };

  G.CHAPTERS = [
    {
      id: 'c0',
      name: 'Prologue',
      title: 'Scanner, prioriser, corriger, prouver',
      mins: 12,
      pitch: 'Pourquoi « tout patcher » échoue toujours, et comment transformer un flot d’alertes CVE en discipline opérationnelle.',
      learn: [
        'Comprendre les quatre temps du cycle de gestion des vulnérabilités',
        'Identifier les angles morts classiques d’un parc hybride',
        'Prendre en main la console Tenable Vulnerability Management d’Aurora'
      ],
      scenes: [
        say('Lundi 8 h 15 chez Aurora Sport', `<p>Karim pose une feuille imprimée sur ton bureau : l’export brut d’un scanner externe lancé par un prestataire. Trois cents lignes rouges, des notes de gravité à 9,8 sur 10 et un titre alarmant : <i>« Risque critique sur l’infrastructure Aurora »</i>.</p><p>En deux minutes, tu repères déjà un problème : une moitié des alertes concerne des serveurs Linux déjà corrigés (le scanner s’est fié à un numéro de version trompeur), tandis que <code>borne07</code> — une borne de billetterie au stade — n’apparaît même pas dans le rapport.</p><div class="tip">Gérer les vulnérabilités, ce n’est pas courir après la couleur rouge. C’est enchaîner quatre verbes : <b>scanner</b> avec fiabilité, <b>prioriser</b> par le risque réel, <b>corriger</b> sans casser la production, et <b>prouver</b> la remédiation.</div>`),
        say('Faille, exploit, correctif', `<p>Prends <code>web01</code>, le portail de billetterie. Si son logiciel contient une erreur qui laisse un inconnu lire les réservations, c’est une <b>vulnérabilité</b> (une faille) : une serrure défectueuse.</p><p>Le programme qui profite de cette erreur est un <b>exploit</b> : le passe-partout qui circule chez les cambrioleurs. La version réparée livrée par l’éditeur est le <b>correctif</b> (<i>patch</i>) : la serrure neuve.</p><div class="tip">Quand les cambrioleurs ont le passe-partout avant que la serrure neuve existe, on parle de <b>zero-day</b> : zéro jour pour se préparer.</div>`),
        game('match', 'La serrure de web01', 'Relie chaque mot à son rôle dans l’histoire de la serrure.', {
          pairs: [
            ['Vulnérabilité', 'La serrure défectueuse : une erreur dans le logiciel'],
            ['Exploit', 'Le passe-partout : le programme qui profite de l’erreur'],
            ['Correctif (patch)', 'La serrure neuve : la version réparée livrée par l’éditeur'],
            ['Zero-day', 'Le passe-partout circule alors qu’aucune serrure neuve n’existe']
          ]
        }),
        say('Trois signaux pour juger une faille', `<p>Chaque faille publiée reçoit un numéro unique, sa <b>CVE</b> (tu la décortiques au chapitre 2). Trois signaux aident ensuite à la juger :</p><div class="idgrid"><div><b>CVSS</b><span>Note de gravité de 0 à 10 : les dégâts possibles si quelqu’un l’exploite.</span></div><div><b>EPSS</b><span>Probabilité qu’elle soit exploitée dans les 30 prochains jours.</span></div><div><b>KEV</b><span>Catalogue de l’agence américaine CISA : les failles déjà exploitées pour de vrai.</span></div></div><p>Le chapitre 4 les détaille. Retiens pour l’instant : gravité, probabilité, attaque avérée.</p>`),
        quiz('Intuition : entre une faille notée CVSS 9,8 sur un serveur d’archives isolé, pour laquelle aucun exploit ne circule, et une faille notée CVSS 7,8 déjà exploitée par des attaquants sur le portail web ouvert sur Internet, laquelle traites-tu en premier ?', [
          'La faille CVSS 9,8 : le score de base le plus élevé fixe l’ordre de traitement',
          'Les deux dans la même fenêtre de maintenance mensuelle, pour regrouper les redémarrages',
          'La faille CVSS 7,8 : exposée sur Internet et exploitée activement, c’est la plus probable'
        ], 2, 'Le score de base CVSS mesure une gravité technique, pas la probabilité d’attaque ni l’exposition : trier par ce seul score est le piège classique. Regrouper les deux dans le cycle mensuel paraît efficace, mais laisse une faille exploitée ouverte des semaines sur Internet. L’exploitation active et l’exposition font passer la faille notée 7,8 devant.', { try: true }),
        say('Le cycle en quatre temps', `<p>Dans toute organisation mature, la gestion des vulnérabilités repose sur une boucle continue :</p><ol class="must"><li><b>Inventaire et collecte</b> : savoir exactement quels actifs existent, qui en est responsable et quelles versions tournent réellement en mémoire.</li><li><b>Qualification et priorisation</b> : écarter les <b>faux positifs</b> (les alertes à tort), croiser gravité (CVSS), probabilité (EPSS), attaque avérée (KEV) et importance de l’actif pour fixer un délai de correction réaliste.</li><li><b>Remédiation ou confinement</b> : déployer le correctif sans casser la production, ou poser une <b>mesure compensatoire</b> (une protection provisoire, comme filtrer l’accès) en attendant.</li><li><b>Preuve et pilotage</b> : relancer une analyse <b>authentifiée</b> (avec un compte qui lit l’intérieur de la machine), mesurer la couverture et le délai moyen de correction, figer des rapports comparables.</li></ol><p>En 2026, la directive européenne <b>NIS 2</b> et les guides de l’<b>ANSSI</b> (l’agence nationale de la sécurité des systèmes d’information) insistent sur le même point : il faut démontrer une <b>chaîne de traitement maîtrisée</b>, mesurée dans le temps et opposable lors d’un audit ou après un incident.</p>`),
        explore('vuln-1', 'Découvrir Tenable Vulnerability Management', 'Ouvre la console Tenable VM, repère sur la <b>Vue d’ensemble</b> la répartition par gravité, la couverture authentifiée et les vulnérabilités les plus prioritaires selon le <b>VPR</b> (<i>Vulnerability Priority Rating</i> : la note de priorité de 0 à 10 calculée par Tenable à partir des menaces observées), puis ouvre <b>Explorer › Actifs</b>.', {
          t: 'Ouvrir Explorer › Actifs dans Tenable VM',
          c: (L) => String(L.ui?.route || '').startsWith('assets')
        }),
        say('Console et terminal partagent la même vérité', `<p>Chez Aurora, tu ne travailles pas dans une vitrine déconnectée : la console <b>Tenable Vulnerability Management</b> d’Aurora et les terminaux Linux, Windows et réseau partagent exactement le même état. Si tu installes un paquet sur <code>web01</code> sans relancer le service, la fiche du résultat affiche aussitôt <i>« Activation requise »</i>. L’outil interne <code>vigie-cli</code> pilote la même console depuis le terminal (analyses, tickets, recette).</p><p>À l’inverse, si tu oublies de relancer une analyse authentifiée après un correctif, la preuve reste périmée et le dossier ne peut pas être clos.</p>`),
        game('match', 'Les quatre piliers du cycle', 'Associe chaque pilier de la gestion des vulnérabilités à son objectif concret.', {
          pairs: [
            ['Scanner', 'Mesurer la version réellement active via un contrôle authentifié'],
            ['Prioriser', 'Croiser exploitation réelle (KEV/EPSS) et exposition métier'],
            ['Corriger', 'Déployer par anneaux ou sous bascule HA avec recette'],
            ['Prouver', 'Rescanner, clore le dossier et figer un rapport opposable']
          ]
        }),
        say('Ton périmètre Aurora', `<p>Tout au long de ce cours, tu pilotes douze actifs représentatifs d’Aurora Sport : la billetterie (<code>web01</code>, <code>vente01</code>, <code>borne07</code>), la boutique (<code>caisse01</code>, <code>gw-boutique</code>, <code>sync01</code>), l’identité (<code>SRV-NPS01</code>, <code>bastion</code>), la supervision (<code>mon01</code>, <code>srv-web01</code>), les postes (<code>adm-ql01</code>) et les archives (<code>archive01</code>).</p>`),
        recap([
          'La gestion des vulnérabilités suit quatre temps : scanner, prioriser, corriger, prouver.',
          'Le score CVSS seul ne suffit jamais : exposition, criticité et exploitation réelle priment.',
          'Un correctif n’est terminé que lorsqu’il est actif en mémoire, recetté et prouvé par un scan authentifié.'
        ])
      ],
      cards: [
        ['Quels sont les quatre temps du cycle de gestion des vulnérabilités ?', 'Scanner (inventaire et collecte), prioriser (risque réel et SLA), corriger (déploiement maîtrisé ou confinement) et prouver (re-scan authentifié et reporting).'],
        ['Pourquoi le score CVSS seul est-il insuffisant pour prioriser ?', 'Parce qu’il mesure une gravité technique intrinsèque sans tenir compte de l’exposition réseau, de la criticité métier ni de l’exploitation active (KEV/EPSS).'],
        ['Qu’est-ce qu’un angle mort en gestion des vulnérabilités ?', 'Un actif absent de la CMDB, sans responsable identifié ou sans connecteur authentifié, qui échappe aux mesures de couverture.'],
        ['Quand un dossier de vulnérabilité peut-il être formellement clos ?', 'Uniquement lorsque la version corrigée est active en mémoire, la recette métier validée et qu’un scan authentifié frais confirme l’absence de faille.'],
        ['Pourquoi la console et le terminal doivent-ils partager le même état ?', 'Pour éviter les écarts entre ce qui est réellement déployé sur les machines et ce qui est déclaré dans les tableaux de bord de suivi.'],
        ['Quelle différence entre vulnérabilité, exploit et correctif ?', 'La vulnérabilité est l’erreur dans le logiciel, l’exploit le programme qui en profite, le correctif (patch) la version réparée publiée par l’éditeur. Sans correctif disponible, on parle de zero-day.']
      ]
    },
    {
      id: 'c1',
      name: 'Chapitre 1',
      title: 'Inventaire d’actifs, CMDB et CPE 2.3',
      mins: 28,
      pitch: 'Construire un inventaire fiable avec responsables métier, criticité et identifiants CPE 2.3 pour supprimer les angles morts.',
      learn: [
        'Distinguer inventaire CMDB et découverte par agent',
        'Rattacher chaque actif à un responsable, une criticité et une exposition',
        'Lire un identifiant CPE 2.3 et comprendre son rôle dans le matching CVE'
      ],
      scenes: [
        say('On ne protège pas ce qu’on ne connaît pas', `<p>Une attaque par vulnérabilité connue vise rarement le serveur le mieux surveillé : elle exploite la borne oubliée, le serveur de test branché sur le mauvais VLAN ou l’équipement sans propriétaire.</p><p>Un inventaire exploitable en sécurité ne se limite pas à une liste d’adresses IP. Pour chaque actif, quatre attributs gouvernent toutes les décisions suivantes :</p><div class="idgrid"><div><b>Responsable (Owner)</b><span>Qui autorise la fenêtre de maintenance et valide la recette métier.</span></div><div><b>Criticité (1 à 4)</b><span>Impact d’une indisponibilité ou d’une compromission sur l’activité d’Aurora.</span></div><div><b>Exposition</b><span>Internet, Interne ou Isolé : détermine l’accessibilité pour un attaquant.</span></div><div><b>Source (CMDB vs Agent)</b><span>Un agent voit la machine ; seule la CMDB la rattache au cycle de vie officiel.</span></div></div>`),
        say('Anatomie d’un identifiant CPE 2.3', `<p>Pour relier automatiquement un logiciel installé sur une machine à une base de vulnérabilités (la <b>NVD</b>, <i>National Vulnerability Database</i> américaine, ou les avis du <b>CERT-FR</b>, le centre d’alerte de l’ANSSI ; chaque faille y porte son numéro CVE), les scanners utilisent le standard <b>CPE 2.3</b> (<i>Common Platform Enumeration</i>) maintenu par le NIST :</p><pre class="cfgx"><span class="cm"># Format : cpe:2.3:&lt;part&gt;:&lt;vendor&gt;:&lt;product&gt;:&lt;version&gt;:&lt;update&gt;:...</span>
cpe:2.3:<span class="ok">a</span>:aurora_sport:<span class="ch">aurora-web</span>:<span class="ko">3.4.1-1</span>:*:*:*:*:*:*:*
cpe:2.3:<span class="ok">o</span>:microsoft:<span class="ch">windows_11</span>:<span class="ko">24h2</span>:*:*:*:*:*:*:*
cpe:2.3:<span class="ok">h</span>:aurora_net:<span class="ch">edge_3410</span>:<span class="ko">11.1.4</span>:*:*:*:*:*:*:*</pre><p>Le champ <code>part</code> distingue les applications (<code>a</code>), les systèmes d’exploitation (<code>o</code>) et le matériel/firmware (<code>h</code>). Une erreur sur la version ou l’éditeur fausse immédiatement la détection.</p>`),
        quiz('Dans l’identifiant cpe:2.3:o:microsoft:windows_11_24h2:…, que signifie la lettre « o » ?', [
          'Operating system : un système d’exploitation, y compris celui d’un équipement réseau',
          'Open source : un produit diffusé sous licence libre',
          'Obsolète : une version hors support signalée par le NIST'
        ], 0, 'Le champ « part » vaut a (application), o (système d’exploitation) ou h (matériel). La licence n’est pas codée dans un CPE, et la fin de support n’y figure pas non plus : elle se suit à part, dans le cycle de vie publié par l’éditeur.'),
        game('sort', 'Classifier les attributs d’inventaire', 'Range chaque information dans la bonne catégorie de gouvernance d’actifs.', {
          cats: ['Identification technique', 'Contexte métier & risque'],
          items: [
            ['cpe:2.3:a:aurora_sport:aurora-web:3.4.1-1', 0, 'Le CPE identifie précisément le composant logiciel et sa version.'],
            ['Criticité 4/4 (Billetterie stade)', 1, 'La criticité mesure l’impact métier en cas d’incident.'],
            ['Numéro de série AUR-9408 et adresse IP', 0, 'Identifiants techniques permettant de rapprocher agent et CMDB.'],
            ['Responsable habilité : Hugo', 1, 'Le responsable métier valide les fenêtres de maintenance et la recette.'],
            ['Exposition directe sur Internet', 1, 'L’exposition détermine la surface d’attaque réelle.']
          ]
        }),
        explore('vuln-1', 'Inspecter la vue CPE et avis CERT-FR', 'Dans Tenable VM, ouvre <b>Explorer › CPE et avis CERT-FR</b> pour observer comment chaque actif Aurora est traduit en identifiant CPE 2.3.', {
          t: 'Consulter Explorer › CPE et avis CERT-FR',
          c: (L) => String(L.ui?.route || '').startsWith('cpe')
        }),
        say('Depuis la rue ou avec la clé', `<p>Un scanner peut examiner <code>web01</code> de deux façons. <b>Sans identifiants</b>, il reste « dans la rue » : il frappe aux ports ouverts et lit ce que chaque service annonce de lui-même, sa <b>bannière</b> (ex. <code>OpenSSH_9.6</code>).</p><p>Avec des <b>identifiants d’analyse</b> (un compte en lecture seule), il « entre » : c’est l’<b>analyse authentifiée</b>, qui lit la liste exacte des paquets et correctifs installés. Chaque réussite laisse une <b>preuve authentifiée</b>, valable 7 jours chez Aurora. Le chapitre 3 creuse la différence.</p>`),
        game('sort', 'Ce que voit le scanner', 'Range chaque information selon ce qu’il faut au scanner pour la voir.', {
          cats: ['Visible sans identifiants', 'Visible seulement avec identifiants'],
          items: [
            ['Le port 443 ouvert sur web01', 0, 'Un simple essai de connexion depuis le réseau suffit.'],
            ['La bannière « OpenSSH_9.6 » du service SSH', 0, 'Le service l’annonce à quiconque se connecte.'],
            ['La révision exacte du paquet installé (3.4.1-1)', 1, 'Il faut lire la base des paquets sur la machine (dpkg), donc ouvrir une session.'],
            ['La liste des correctifs Windows (KB) installés', 1, 'Elle se lit dans le système (registre, Get-HotFix), pas depuis le réseau.'],
            ['Le certificat TLS présenté par le portail', 0, 'Le serveur l’envoie à tout client qui ouvre une connexion HTTPS.']
          ]
        }),
        say('La couverture : le dénominateur qui ne ment pas', `<p>Un piège fréquent consiste à calculer la couverture uniquement sur les machines qui ont répondu au scanner. Si un poste est hors ligne ou refuse le connecteur authentifié, il disparaît des graphiques et la couverture affiche faussement 100 %.</p><p>Chez Aurora, la <b>couverture authentifiée</b> (la part du parc qui a une preuve authentifiée de moins de 7 jours) se calcule toujours sur l’ensemble du parc déclaré : <code>actifs avec preuve authentifiée fraîche / total des actifs suivis</code>.</p><div class="tip">Réflexe d’auditeur : demande toujours <i>« Quel est le dénominateur ? »</i> avant d’applaudir un taux de conformité à 99 %. Un parc de 400 machines où 80 postes nomades ne sont jamais scannés n’est pas couvert à 99 %, mais à 79 %.</div>`),
        say('Réconcilier CMDB, EDR et scans réseau', `<p>Dans une infrastructure réelle de 400 utilisateurs comme Aurora Sport, aucune source unique n’est parfaite : l’Active Directory / Entra ID connaît les postes joints au domaine, la CMDB connaît les serveurs commandés et leurs propriétaires, l’<b>EDR</b> (<i>Endpoint Detection and Response</i>, l’agent de sécurité installé sur chaque machine) connaît les machines actives en temps réel, et le pare-feu voit les équipements réseau ou IoT sans agent.</p><p>Le rôle du responsable d’infrastructure consiste à <b>réconcilier ces sources</b> chaque semaine : tout équipement vu sur le réseau mais absent de la CMDB (comme <code>borne07</code> au stade) déclenche immédiatement une action d’affectation de responsable et de classification.</p>`),
        mission('vuln-1', 'Mission 1 — Inventaire CMDB et couverture authentifiée', 'Corrige la fiche de borne07, rétablis les connecteurs authentifiés et porte la couverture du parc à au moins 50 %.'),
        recap([
          'Chaque actif doit disposer d’un responsable CMDB, d’une criticité, d’une exposition et d’un connecteur authentifié.',
          'CPE 2.3 (a/o/h) normalise l’identification des logiciels, OS et firmwares pour le rapprochement CVE.',
          'La couverture authentifiée inclut toujours les machines hors ligne ou sans connecteur dans son dénominateur.'
        ])
      ],
      cards: [
        ['Que signifient les trois valeurs du champ « part » dans un CPE 2.3 ?', 'a = application, o = système d’exploitation (OS), h = matériel / firmware (hardware).'],
        ['Pourquoi un actif remonté uniquement par un agent sans entrée CMDB pose-t-il problème ?', 'L’agent indique que la machine existe, mais ne désigne ni le responsable métier habilité à autoriser une coupure, ni sa criticité réelle.'],
        ['Comment se calcule la couverture authentifiée d’un parc ?', 'Nombre d’actifs disposant d’un scan authentifié réussi dans la fenêtre de fraîcheur divisé par le nombre total d’actifs du parc.'],
        ['Quel est le piège des machines hors ligne dans un reporting de vulnérabilités ?', 'Les exclure du dénominateur gonfle artificiellement la couverture alors que leur dette réapparaîtra dès leur reconnexion.'],
        ['Quels sont les quatre attributs essentiels d’une fiche actif en gestion des vulnérabilités ?', 'Responsable métier, criticité (1 à 4), exposition réseau (Internet/Interne/Isolé) et source d’inventaire (CMDB).'],
        ['À quoi sert le rapprochement par numéro de série entre un agent et la CMDB ?', 'À relier un poste découvert automatiquement sur le réseau à son propriétaire légitime et à son service métier officiel.']
      ]
    },
    {
      id: 'c2',
      name: 'Chapitre 2',
      title: 'CVE, CWE et avis CERT-FR',
      mins: 24,
      pitch: 'Distinguer identifiant de faille (CVE), classe de faiblesse (CWE) et bulletins opérationnels (CERT-FR AVI/ALE).',
      learn: [
        'Lire un identifiant CVE et comprendre le rôle des CNA',
        'Différencier CVE (instance précise) et CWE (famille de défaut)',
        'Interpréter les avis (AVI) et alertes (ALE) du CERT-FR'
      ],
      scenes: [
        say('CVE : un numéro unique pour parler de la même faille', `<p>Avant le programme <b>CVE</b> (<i>Common Vulnerabilities and Exposures</i>), chaque éditeur et chaque scanner donnait son propre nom à une faille. Un identifiant comme <code>CVE-2021-44228</code> (Log4Shell, Apache Log4j 2) garantit que l’équipe système, le SOC, le CERT-FR et l’auditeur parlent exactement de la même vulnérabilité.</p><p>Les numéros CVE sont attribués par des <b>CNA</b> (<i>CVE Numbering Authorities</i> : grands éditeurs, CERT nationaux, fondations open source) coordonnés par MITRE.</p>`),
        quiz('Intuition : quelle est la différence entre CVE-2021-44228 (Log4Shell) et CWE-862 ?', [
          'La CVE désigne une faille précise d’un produit (Apache Log4j 2) ; le CWE nomme une famille de défaut (autorisation manquante)',
          'La CVE est un score de gravité ; le CWE est l’identifiant de la faille dans la base du NIST',
          'Le CWE est l’avis de l’éditeur qui corrige la CVE ; les deux désignent le même défaut'
        ], 0, 'Une CVE identifie une vulnérabilité précise dans un produit et ses versions ; un CWE classe la cause racine (CWE-862 : Missing Authorization). Le score vient de CVSS, pas de la CVE, et l’avis éditeur porte sa propre référence (USN, KB, bulletin). Log4Shell relève d’ailleurs d’autres CWE, notamment CWE-917 et CWE-502 : la question compare seulement les deux formats.', { try: true }),
        say('Pourquoi suivre aussi les CWE ?', `<p>Corriger une CVE résout un problème ponctuel. Suivre les <b>CWE</b> sur un trimestre révèle des causes structurelles : si trois applications internes accumulent des <code>CWE-862</code> (contrôle d’accès manquant) ou <code>CWE-89</code> (injection SQL), il ne suffit pas de patcher : il faut renforcer les revues de code et les bibliothèques communes.</p><div class="idgrid"><div><b>CWE-862</b><span>Contrôle d’accès manquant (ex. portail de réservation <code>web01</code>).</span></div><div><b>CWE-400</b><span>Consommation incontrôlée de ressources / DoS (ex. <code>aurora-agent</code>).</span></div><div><b>CWE-787</b><span>Écriture hors limites mémoire, fréquente dans les composants C/C++ et firmwares.</span></div><div><b>CWE-287</b><span>Authentification défaillante, cible privilégiée sur les équipements périmétriques.</span></div></div>`),
        game('match', 'Vocabulaire de la veille vulnérabilités', 'Relie chaque acronyme à son rôle exact.', {
          pairs: [
            ['CVE', 'Identifiant unique d’une vulnérabilité précise dans un produit'],
            ['CWE', 'Catégorie de faiblesse logicielle ou de cause racine'],
            ['CPE 2.3', 'Nom normalisé d’un produit, d’un OS ou d’un firmware'],
            ['CNA', 'Autorité habilitée à attribuer des identifiants CVE']
          ]
        }),
        say('Lire les bulletins du CERT-FR : AVI vs ALE', `<p>En France, le <b>CERT-FR</b> (ANSSI) publie deux types majeurs de bulletins que toute équipe d’infrastructure suit au quotidien :</p><div class="duo"><div><h4>CERTFR-2026-AVI-xxxx (Avis)</h4><p>Signale des vulnérabilités publiées par un éditeur avec les versions affectées et les correctifs disponibles. Alimente le flux normal de priorisation et de patch management.</p></div><div><h4>CERTFR-2026-ALE-xxx (Alerte)</h4><p>Réservée aux menaces graves ou exploitations actives avérées (souvent zero-day ou campagne massive). Déclenche une cellule de crise immédiate et des mesures de confinement.</p></div></div>`),
        quiz('Une alerte CERT-FR (référence de forme CERTFR-AAAA-ALE-NNN) tombe à 14 h sur un produit utilisé chez Aurora. Quelle réaction est attendue ?', [
          'L’inscrire au comité des correctifs du mois : alertes et avis suivent la même revue',
          'Attendre le score CVSS de la NVD pour décider si une qualification s’impose',
          'Qualifier tout de suite l’exposition du parc : une alerte (ALE) signale une menace urgente, souvent une exploitation active'
        ], 2, 'Le rythme mensuel convient aux avis (AVI), pas aux alertes (ALE). Le score de la NVD arrive parfois des jours plus tard et ne dit rien de l’exposition d’Aurora : l’attendre, c’est perdre le temps où l’attaque se joue. Une alerte impose de vérifier immédiatement la présence du produit et son exposition.'),
        say('SBOM et VEX : voir les dépendances cachées', `<p>Au-delà des paquets système, une application moderne embarque des dizaines de bibliothèques tierces. Un <b>SBOM</b> (<i>Software Bill of Materials</i>, aux formats <b>CycloneDX</b> ou <b>SPDX</b>) dresse l’inventaire exact de ces composants embarqués.</p><p>Son complément <b>VEX</b> (<i>Vulnerability Exploitability eXchange</i>) permet à l’éditeur de déclarer formellement si une CVE présente dans une dépendance est réellement exploitable dans son produit ou non — ce qui évite des centaines de faux positifs lors de crises comme Log4Shell ou OpenSSL.</p>`),
        quiz('À quoi sert un document VEX (Vulnerability Exploitability eXchange) en complément d’un SBOM ?', [
          'À lister les composants et bibliothèques embarqués avec leurs versions',
          'À déclarer si une CVE présente dans une dépendance est réellement exploitable dans le produit',
          'À porter l’acceptation du risque signée par le client pour chaque CVE'
        ], 1, 'Lister les composants est le rôle du SBOM lui-même (CycloneDX, SPDX). Le VEX, publié par le fournisseur, donne pour chaque CVE un statut : not_affected, affected, fixed ou under_investigation. Une acceptation du risque reste une décision interne du client, jamais un document fournisseur.'),
        game('pick', 'Triage de bulletins de veille', 'Choisis la bonne interprétation pour chaque bulletin reçu.', {
          rounds: [
            {
              p: 'Le bulletin mentionne <code>CWE-400</code> (Uncontrolled Resource Consumption) sur <code>aurora-agent</code>.',
              o: ['Cela signifie un risque de saturation / déni de service sur le collecteur', 'Cela signifie forcément une exécution de code à distance', 'Cela concerne uniquement un certificat TLS expiré'],
              a: 0,
              w: 'CWE-400 correspond à une consommation incontrôlée de ressources (CPU, mémoire, descripteurs), typiquement un risque de disponibilité.'
            },
            {
              p: 'Le CERT-FR publie un <code>CERTFR-2026-AVI</code> sur un composant absent de ton inventaire CMDB.',
              o: ['Tu lances un patch d’urgence sur tous les serveurs', 'Tu vérifies qu’aucun actif non recensé ne l’embarque, puis tu consignes « Non applicable »', 'Tu supprimes le bulletin sans trace'],
              a: 1,
              w: 'En audit, tracer « Non applicable » après vérification de l’inventaire prouve que la veille est effectivement traitée.'
            }
          ]
        }),
        recap([
          'CVE identifie une vulnérabilité précise ; CWE classe la famille de défaut sous-jacente.',
          'CPE 2.3 relie les composants de l’inventaire aux bulletins CVE.',
          'Le CERT-FR distingue les Avis (AVI, flux courant) des Alertes (ALE, urgence / exploitation active).'
        ])
      ],
      cards: [
        ['Quelle est la différence entre CVE et CWE ?', 'CVE identifie une vulnérabilité précise dans un produit donné ; CWE classe le type de faiblesse ou cause racine (ex. CWE-862).'],
        ['Qu’est-ce qu’un CNA dans l’écosystème CVE ?', 'Une CVE Numbering Authority : organisation habilitée (éditeur, CERT, fondation) à attribuer des numéros CVE.'],
        ['Quelle différence le CERT-FR fait-il entre un Avis (AVI) et une Alerte (ALE) ?', 'Un AVI informe d’une vulnérabilité et de son correctif ; une ALE signale une menace critique ou une exploitation active nécessitant une action immédiate.'],
        ['Pourquoi analyser la répartition des CWE sur plusieurs mois ?', 'Pour identifier les défauts récurrents (contrôle d’accès, gestion mémoire, configuration) et corriger les pratiques à la source.'],
        ['Que faut-il faire lorsqu’un avis CERT-FR concerne un produit absent de ton parc ?', 'Vérifier qu’aucun équipement hors inventaire ne l’embarque, puis consigner « Non applicable » afin de prouver le traitement de la veille.']
      ]
    },
    {
      id: 'c3',
      name: 'Chapitre 3',
      title: 'Scans externes, scans authentifiés et faux positifs',
      mins: 32,
      pitch: 'Comprendre pourquoi les bannières réseau mentent sur Linux, comment fiabiliser les scans authentifiés et qualifier un faux positif.',
      learn: [
        'Opposer scan externe (bannière) et scan authentifié (lecture locale)',
        'Expliquer le mécanisme de rétroportage (backporting) des distributions Linux',
        'Qualifier un faux positif avec une preuve opposable et planifier la collecte'
      ],
      scenes: [
        say('Deux façons très différentes de scanner une machine', `<p>Un scanner de vulnérabilités peut opérer selon deux modes complémentaires :</p><div class="duo"><div><h4>Scan externe (non authentifié)</h4><p>Interroge les ports ouverts depuis le réseau et lit les bannières (ex. <code>OpenSSH_9.6</code>, <code>aurora-agent/1.8</code>). Indispensable pour voir la surface d’attaque exposée, mais aveugle aux paquets internes et aux rétroportages.</p></div><div><h4>Scan authentifié (connecteur local)</h4><p>Se connecte avec un compte en lecture seule (SSH/dpkg/rpm sous Linux, WMI/registre sous Windows, API constructeur sur réseau). Lit la révision exacte des paquets installés et des processus actifs en mémoire.</p></div></div>`),
        say('Faux positif, faux négatif', `<p>Pense au détecteur de fumée de la cafétéria d’Aurora. Il sonne pour un toast brûlé : c’est un <b>faux positif</b>, une alerte à tort. Il reste muet pendant un vrai départ de feu : c’est un <b>faux négatif</b>, le plus dangereux, car personne ne réagit.</p><p>Un scanner fait pareil : il signale parfois une faille déjà corrigée (faux positif) et peut rater une faille réelle sur une machine qu’il ne voit pas (faux négatif).</p>`),
        game('sort', 'Vraie alerte ou fausse alerte ?', 'Classe chaque situation observée chez Aurora.', {
          cats: ['Vrai positif', 'Faux positif', 'Faux négatif'],
          items: [
            ['Le scanner signale aurora-web 3.4.1-1 vulnérable sur web01, et dpkg confirme 3.4.1-1', 0, 'L’alerte correspond à la réalité : c’est une vraie faille à corriger.'],
            ['Le scanner signale sur mon01 une faille que l’éditeur a déjà corrigée dans une révision du paquet installé', 1, 'L’alerte est à tort : la faille n’existe plus sur la machine.'],
            ['borne07, absente de l’inventaire, n’est jamais scannée alors qu’elle porte la faille', 2, 'La faille est là mais aucune alerte ne sort : c’est le pire cas.'],
            ['Les identifiants sont refusés sur un serveur vulnérable et le rapport ne montre rien', 2, 'Sans lecture locale, pas d’alerte : l’absence de résultat ne prouve rien.']
          ]
        }),
        say('Le piège du rétroportage Linux (backporting)', `<p>Sur Debian, Ubuntu LTS ou RHEL, les mainteneurs ne montent pas la version majeure d’un logiciel en cours de cycle pour ne pas casser la compatibilité. Ils <b>rétroportent</b> le correctif de sécurité dans une nouvelle révision du paquet :</p><pre class="cfgx"><span class="cm"># Bannière réseau vue par un scan externe :</span>
aurora-agent/<span class="ko">1.8</span>  <span class="cm">&lt;-- version amont inchangée → alerte faux positif !</span>

<span class="cm"># Relevé authentifié local (dpkg-query) :</span>
ii  aurora-agent  <span class="ok">1.8-5</span>  amd64  <span class="cm">&lt;-- révision -5 corrigée et active en mémoire</span></pre><p>Sans scan authentifié, l’équipe perd des heures sur de faux positifs… ou pire, prend l’habitude d’ignorer les alertes et rate une vraie faille.</p>`),
        quiz('Une analyse sans identifiants signale une faille sur mon01 car la bannière affiche aurora-agent 1.8. Comment prouver qu’il s’agit d’un faux positif ?', [
          'En obtenant de Sofiane une attestation écrite que le paquet a été mis à jour',
          'En relançant l’analyse sans identifiants après redémarrage du service, pour rafraîchir la bannière',
          'En lançant une analyse authentifiée qui lit la révision installée du paquet (1.8-5)'
        ], 2, 'Une attestation n’est pas une preuve technique opposable en audit. Relancer l’analyse sans identifiants relira la même bannière 1.8 : un rétroportage ne change pas la version amont affichée. Seule la lecture locale du paquet (plugin local, dpkg-query) montre la révision corrigée.'),
        game('backportCheck', 'Chasseur de faux positifs', 'Compare chaque bannière externe au relevé authentifié pour trancher : faux positif, activation requise ou vulnérable.', {}),
        explore('vuln-2', 'Comparer analyse sans identifiants et analyse authentifiée', 'Dans Tenable VM, ouvre <b>Analyses</b> : la colonne <b>Authentification</b> de l’historique distingue les analyses sans identifiants (plugin 19506) des audits authentifiés réussis (117887) ou en échec (21745).', {
          t: 'Ouvrir la vue Analyses dans Tenable VM',
          c: (L) => String(L.ui?.route || '').startsWith('scans')
        }),
        say('Fraîcheur des preuves et planification', `<p>Une preuve authentifiée n’est pas éternelle. Chez Aurora, une preuve expire après <b>168 heures (7 jours)</b> : au-delà, le système ne garantit plus que la configuration n’a pas dérivé. De plus, un échec de scan ne rajeunit jamais une ancienne preuve.</p><p>Pour maintenir une couverture stable, on crée des <b>planifications périodiques</b> (ex. toutes les 24 h sur les actifs critiques) et on surveille les refus d’authentification.</p><pre class="cfgx"><span class="cm"># Exemple de diagnostic CLI sur mon01</span>
quentin@mon01:~$ dpkg -l aurora-agent
ii  aurora-agent   <span class="ok">1.8-5</span>   amd64   Agent de collecte (active: 1.8-5)
quentin@mon01:~$ vigie-cli scan --auth mon01
<span class="ok">[OK] Scan Authentifié sur mon01 : preuve fraîche enregistrée.</span></pre>`),
        quiz('Si une analyse authentifiée échoue aujourd’hui sur un serveur dont la dernière analyse réussie date de 8 jours, quel est l’état de sa preuve ?', [
          'Périmée : l’échec ne rajeunit pas la preuve de 8 jours, qui dépasse la fraîcheur de 168 h',
          'Fraîche : la tentative du jour prouve que l’actif est bien suivi par le scanner',
          'Valable jusqu’à la prochaine analyse réussie, car le dernier succès reste la référence'
        ], 0, 'La fraîcheur se mesure depuis le dernier contrôle authentifié réussi, et 8 jours dépassent la limite de 168 h d’Aurora. Une tentative échouée (plugin 21745) prouve seulement qu’on n’a rien pu lire. Garder le dernier succès comme référence sans limite de durée revient à masquer un angle mort.'),
        say('Gérer les comptes de scan authentifié en sécurité', `<p>Déployer un scan authentifié sur l’ensemble du parc pose une question légitime de sécurité : <i>« Et si le compte du scanner est compromis ? »</i> Pour éviter qu’un scanner ne devienne un outil de mouvement latéral, Aurora applique quatre règles strictes : compte dédié en <b>lecture seule</b>, authentification par clé SSH ou jeton à rotation régulière, restriction par adresse IP source (uniquement depuis le collecteur de supervision) et journalisation complète des connexions dans le SIEM.</p>`),
        mission('vuln-2', 'Mission 2 — Scans authentifiés, rétroportage et faux positifs', 'Compare scan externe et authentifié sur mon01, prouve le rétroportage 1.8-5, classe R102 en faux positif et planifie la collecte.'),
        recap([
          'Le scan externe montre la surface exposée ; le scan authentifié fournit la preuve locale fiable.',
          'Le rétroportage Linux corrige une faille dans une révision de paquet sans modifier la version amont de la bannière.',
          'Un faux positif n’est recevable qu’avec une preuve authentifiée fraîche ; la planification évite l’expiration des preuves.'
        ])
      ],
      cards: [
        ['Quelle est la limite principale d’un scan de vulnérabilités non authentifié (externe) ?', 'Il repose sur les ports ouverts et les bannières réseau, ce qui génère des faux positifs sur les correctifs rétroportés Linux et ignore les composants internes.'],
        ['Qu’est-ce que le rétroportage (backporting) sur une distribution Linux LTS ?', 'L’intégration d’un correctif de sécurité dans une révision de paquet de la distribution (ex. 1.8-5) sans changer le numéro de version amont (1.8).'],
        ['Qu’est-ce qu’un faux négatif en gestion des vulnérabilités ?', 'Une vulnérabilité bien présente sur un actif mais non détectée (ex. connecteur refusé, port filtré, actif hors inventaire).'],
        ['Un échec de scan authentifié rafraîchit-il la date de dernière preuve ?', 'Non : seule une collecte authentifiée réussie prouve l’état réel de la machine et réinitialise l’âge de la preuve.'],
        ['Pourquoi privilégier un compte en lecture seule pour le connecteur de scan authentifié ?', 'Par principe de moindre privilège : le scanner doit lire les paquets et le registre sans pouvoir modifier le système ni devenir un vecteur d’élévation.'],
        ['Quelle est la durée maximale de fraîcheur d’une preuve authentifiée chez Aurora ?', '168 heures (7 jours) par défaut ; au-delà, le relevé est considéré périmé et ne compte plus dans la couverture.'],
        ['Qu’est-ce qu’un faux positif en gestion des vulnérabilités ?', 'Une alerte à tort : le scanner signale une faille absente ou déjà corrigée (ex. correctif rétroporté invisible dans la bannière).']
      ]
    },
    {
      id: 'c4',
      name: 'Chapitre 4',
      title: 'CVSS v4, EPSS, CISA KEV et priorisation par le risque',
      mins: 32,
      pitch: 'Passer du tri naïf par score CVSS à une priorisation défendable combinant CVSS v4, EPSS, CISA KEV et contexte métier.',
      learn: [
        'Comprendre les quatre groupes de métriques de CVSS v4.0',
        'Interpréter un score EPSS et le catalogue CISA KEV',
        'Arbitrer une priorité Aurora (P1 à P4) selon exposition et criticité'
      ],
      scenes: [
        say('Le score CVSS : une note sur 10', `<p>Le <b>CVSS</b> (<i>Common Vulnerability Scoring System</i>, publié par le <b>FIRST</b>, le forum mondial des équipes de réponse à incident) note la gravité d’une faille de 0 à 10. La note répond à deux questions : <b>est-ce facile à attaquer ?</b> (d’où, avec quel compte, faut-il une victime) et <b>quels dégâts ?</b> sur la confidentialité, l’intégrité et la disponibilité.</p><p>Les bandes : <b>Faible</b> 0,1–3,9 · <b>Moyenne</b> 4,0–6,9 · <b>Élevée</b> 7,0–8,9 · <b>Critique</b> 9,0–10.</p>`),
        game('cvssMetrics', 'Atelier vecteur CVSS', 'Règle chaque métrique pour qu’elle décrive le scénario, puis vérifie ton vecteur.', {}),
        say('CVSS v4.0 : ce qui change… et ce que le score ne dit pas', `<p><b>CVSS v4.0</b> (2023) garde ces métriques et ajoute les <b>prérequis d’attaque (AT)</b> : des conditions de déploiement que l’attaquant ne maîtrise pas. Il sépare aussi l’impact sur le <i>système vulnérable</i> (VC/VI/VA) de celui sur les <i>systèmes subséquents</i> (SC/SI/SA), atteints ensuite par rebond.</p><p>Un vecteur complet combine quatre groupes : <b>Base (B)</b>, <b>Threat (T)</b>, <b>Environmental (E)</b> et <b>Supplemental (S)</b>. En pratique, les bulletins publient presque toujours le seul score <b>CVSS-B</b> : une mesure figée qui ne dit pas si les attaquants exploitent vraiment la faille. Beaucoup de consoles, dont celle d’Aurora, affichent encore le v3.1 à côté.</p>`),
        quiz('Intuition : sur l’ensemble des CVE publiées chaque année, quelle proportion approximative est effectivement exploitée en conditions réelles ?', [
          'Environ un tiers, d’où l’intérêt de traiter d’abord les CVSS critiques',
          'Une petite minorité, de l’ordre de quelques pour cent',
          'La majorité, car un code d’exploitation finit presque toujours par circuler'
        ], 1, 'Les études fondées sur EPSS et sur les catalogues d’exploitation observent qu’une petite part des CVE publiées, de l’ordre de quelques pour cent, est exploitée en conditions réelles. Un tiers ou la majorité surestiment fortement le phénomène : un code public augmente la probabilité sans la rendre certaine. D’où l’intérêt de croiser CVSS, EPSS et KEV.', { try: true }),
        say('EPSS : la probabilité d’exploitation à 30 jours', `<p><b>EPSS</b> (<i>Exploit Prediction Scoring System</i>, FIRST) est un modèle probabiliste mis à jour quotidiennement. Il estime entre 0 % et 100 % la probabilité qu’une CVE soit exploitée dans la nature au cours des <b>30 prochains jours</b>.</p><p>Chez Aurora, un EPSS ≥ <b>10 %</b> constitue un signal fort qui relève la priorité même si le score CVSS-B n’est pas maximal.</p><p>À l’inverse, une vulnérabilité affichant un CVSS 9,1 mais un EPSS de 0,4 % et absente du catalogue KEV sur un serveur isolé ne doit pas interrompre la nuit d’astreinte d’un ingénieur au détriment d’une faille réellement exploitée sur Internet.</p>`),
        say('CISA KEV : l’exploitation active confirmée', `<p>Le catalogue <b>CISA KEV</b> (<i>Known Exploited Vulnerabilities</i>) recense les failles dont l’exploitation active est avérée. Une entrée KEV transforme immédiatement une vulnérabilité théorique en menace concrète : si l’actif est exposé ou critique, la priorité passe en <b>P1 (24 h)</b>.</p><div class="tip">Formule mentale Aurora : <b>CVSS v4</b> = gravité si exploité · <b>EPSS</b> = probabilité à 30 j · <b>KEV</b> = déjà exploité · <b>Contexte</b> = exposition × criticité métier.</div>`),
        explore('vuln-3', 'Tester le calculateur CVSS v3.1', 'Ouvre <b>Paramètres › Calculateur CVSS</b> dans Tenable VM : fais varier le vecteur, puis la présence au catalogue KEV et l’exposition, et observe que le score de base ne bouge pas alors que la priorité Aurora change.', {
          t: 'Ouvrir le calculateur CVSS dans Tenable VM',
          c: (L) => String(L.ui?.route || '').startsWith('cvss')
        }),
        say('La grille de priorité Aurora', `<p>Chez Aurora, chaque dossier reçoit une priorité qui fixe son délai de correction :</p><div class="idgrid"><div><b>P1 — 24 h</b><span>Au catalogue KEV ou zero-day, sur un actif exposé à Internet ou critique.</span></div><div><b>P2 — 7 jours</b><span>EPSS ≥ 10 % ou actif interne critique (4/4).</span></div><div><b>P3 — 30 jours</b><span>Actif interne ordinaire, signaux faibles.</span></div><div><b>P4 — 90 jours</b><span>Actif isolé ou peu critique, sans exploitation connue.</span></div></div><p>La colonne <b>VPR</b> de Tenable donne l’avis de l’éditeur : utile, mais c’est cette grille qui décide.</p>`),
        game('cvssTriage', 'Arbitre de priorisation Aurora', 'Classe chaque dossier en P1, P2, P3 ou P4 en croisant CVSS v4, EPSS, KEV, exposition et criticité.', {}),
        quiz('Un serveur d’archives isolé (criticité 1/4) présente une faille CVSS 9,1, hors KEV, avec un EPSS de 0,4 %. Quelle priorité est la plus cohérente ?', [
          'P1 (24 h) : un CVSS de 9,1 impose l’urgence quel que soit le contexte',
          'Faux positif : un serveur isolé ne peut pas être attaqué',
          'P4 (90 j), avec la justification d’isolement documentée dans le dossier'
        ], 2, 'Le score seul ne fixe pas l’urgence : l’isolement, la criticité 1/4, l’EPSS de 0,4 % et l’absence de KEV ramènent à P4. La faille reste réelle : la classer faux positif fausserait le registre et la ferait disparaître le jour où le réseau change. La justification écrite permet à l’auditeur de comprendre l’arbitrage.'),
        say('Aller plus loin : l’arbre de décision SSVC (CISA / CERT/CC)', `<p>Pour éviter de résumer une décision complexe à un seul chiffre, de nombreuses équipes complètent CVSS v4 + EPSS + KEV par l’arbre <b>SSVC</b> (<i>Stakeholder-Specific Vulnerability Categorization</i>). SSVC pose quatre questions concrètes : <i>Exploitation active ? Automatisable ? Impact technique ? Impact mission métier ?</i> et débouche directement sur quatre décisions claires : <b>Act</b> (immédiat), <b>Attend</b> (prioritaire), <b>Track*</b> (suivre de près) ou <b>Track</b> (cycle normal).</p>`),
        quiz('Dans l’arbre de décision SSVC, quelle décision correspond à une faille exploitée activement avec impact critique sur la mission métier ?', [
          'Act : remédier ou contenir immédiatement, en informant la direction',
          'Attend : surveiller de près et remédier plus vite que le cycle normal',
          'Track* : suivre dans le cycle normal avec une attention particulière'
        ], 0, 'Dans l’arbre SSVC de la CISA, une exploitation active avec un impact élevé sur la mission mène à « Act ». « Attend » vise des cas sérieux mais moins pressants, et « Track* » reste dans le cycle normal sous surveillance : les deux sous-estiment une faille exploitée sur un service critique.'),
        mission('vuln-3', 'Mission 3 — Priorisation par le risque, tickets et SLA', 'Qualifie les preuves, affecte les tickets P1/P2/P4, arbitre archive01 et configure une veille Billetterie.'),
        recap([
          'CVSS v4.0 évalue la gravité technique (système vulnérable + systèmes subséquents), mais pas la probabilité d’attaque.',
          'EPSS estime la probabilité d’exploitation à 30 jours ; CISA KEV confirme une exploitation active.',
          'La priorisation par le risque croise ces signaux avec l’exposition Internet et la criticité métier.'
        ])
      ],
      cards: [
        ['Que mesure le score EPSS ?', 'La probabilité (de 0 à 100 %) qu’une CVE soit exploitée en conditions réelles dans les 30 prochains jours.'],
        ['Que signifie la présence d’une CVE dans le catalogue CISA KEV ?', 'Que la vulnérabilité fait l’objet d’une exploitation active confirmée et doit être priorisée en urgence.'],
        ['Quelle nouveauté majeure CVSS v4.0 introduit-il sur l’impact ?', 'La séparation explicite entre l’impact sur le système vulnérable (VC/VI/VA) et l’impact sur les systèmes subséquents (SC/SI/SA).'],
        ['Une vulnérabilité sur un serveur isolé est-elle un faux positif ?', 'Non : elle reste une vraie vulnérabilité, mais son exposition réduite abaisse sa priorité de remédiation.'],
        ['Quels sont les quatre critères combinés dans une priorisation par le risque ?', 'Gravité technique (CVSS), menace active/probable (KEV/EPSS), exposition réseau et criticité métier de l’actif.'],
        ['Quelle proportion des CVE publiées chaque année est effectivement exploitée dans la nature ?', 'Moins de 10 % (souvent autour de 2 à 5 %), d’où l’importance cruciale d’EPSS et de CISA KEV.'],
        ['Que décrivent les métriques AV, PR et UI d’un vecteur CVSS ?', 'AV : d’où part l’attaque (réseau, segment voisin, local, physique) ; PR : le compte nécessaire ; UI : si une victime doit agir (clic, ouverture d’un fichier).']
      ]
    },
    {
      id: 'c5',
      name: 'Chapitre 5',
      title: 'SLA de remédiation, tickets et charge d’équipe',
      mins: 22,
      pitch: 'Fixer des délais de remédiation tenables, démarrer le chronomètre à la détection et piloter la charge sans fatigue d’alerte.',
      learn: [
        'Définir une grille SLA P1–P4 alignée avec la capacité d’exploitation',
        'Comprendre pourquoi le SLA court dès la première détection',
        'Simuler l’impact d’un changement de politique avant de l’appliquer'
      ],
      scenes: [
        say('Un SLA réaliste vaut mieux qu’une promesse impossible', `<p>Un piège classique des politiques de sécurité consiste à écrire <i>« Toutes les failles critiques corrigées en 24 heures »</i> sans tenir compte des fenêtres de maintenance ni de la taille de l’équipe. Résultat : 70 % des dossiers passent en retard dès la première semaine, et personne ne regarde plus les indicateurs.</p><p>Chez Aurora Sport, la grille SLA est calibrée pour rester exigeante et tenable :</p><div class="idgrid"><div><b>P1 — 24 heures</b><span>KEV, zero-day ou exposition Internet critique.</span></div><div><b>P2 — 7 jours (168 h)</b><span>EPSS élevé ou actif interne critique (4/4).</span></div><div><b>P3 — 30 jours (720 h)</b><span>Cycle mensuel standard sur actifs internes.</span></div><div><b>P4 — 90 jours (2 160 h)</b><span>Actifs isolés ou risque résiduel faible.</span></div></div>`),
        say('Le chronomètre démarre à la détection, jamais au ticket', `<p>En audit, certains tentent de « gagner du temps » en ouvrant le ticket de remédiation trois semaines après le scan. C’est une illusion dangereuse : l’attaquant ne vous attend pas le jour où Jira ou ServiceNow est ouvert.</p><p>Dans la console d’Aurora, l’échéance SLA est toujours calculée depuis la première détection (colonne « Échéance » des résultats). Si un changement de politique raccourcit les délais, il faut d’abord <b>simuler son impact</b> sur la file existante.</p>`),
        quiz('À quel moment démarre le compteur SLA d’une vulnérabilité ?', [
          'À la création du ticket : avant, aucune équipe ne peut agir',
          'À la première détection de la vulnérabilité sur l’actif',
          'À la publication du correctif par l’éditeur'
        ], 1, 'Le risque existe dès que la faille est présente et connue : le délai court depuis la première détection. Partir du ticket permet de « gagner » des jours artificiellement. Partir du correctif semble juste, mais un zero-day doit malgré tout être contenu dans le délai : c’est le rôle de la mesure compensatoire.'),
        game('order', 'Cycle de vie d’un ticket de remédiation', 'Remets dans l’ordre logique les étapes de traitement d’un dossier ouvert.', {
          items: [
            'Détection et qualification par scan authentifié',
            'Calcul de la priorité (P1–P4) et affectation du ticket à l’équipe',
            'Installation du correctif et activation en mémoire (service/reboot)',
            'Recette métier sur le parcours critique',
            'Re-scan authentifié frais et clôture formelle du dossier'
          ]
        }),
        say('Piloter la charge et éviter les goulets d’étranglement', `<p>Une file de remédiation bien tenue répartit la charge entre les propriétaires (Quentin, Sofiane, Léa, Hugo, Ondalis) et met en évidence les <b>étapes bloquantes</b> : manque de connecteur, attente de redémarrage, absence de recette ou suspension de vague.</p><p>Les <b>traitements groupés</b> (batch) permettent d’affecter ou de rescanner tout un service en une opération tracée dans le journal d’audit.</p>`),
        quiz('Avant de resserrer le SLA P2 de 168 h à 72 h dans la politique Aurora, quel réflexe adopter ?', [
          'L’appliquer tout de suite : un délai plus court réduit mécaniquement l’exposition',
          'Ne l’appliquer qu’aux nouveaux résultats, pour ne pas créer de retards',
          'Simuler l’impact (nouveaux retards, capacité des équipes) avant de l’appliquer'
        ], 2, 'Un délai plus court sans capacité d’exécution crée des retards en série et des acceptations de complaisance. Ne l’appliquer qu’aux nouveaux résultats crée deux régimes et fausse les indicateurs. « Simuler l’impact » mesure les retards induits avant de décider.'),
        say('Orchestrer les fenêtres de maintenance avec les métiers', `<p>Un bon programme de remédiation ne se bat pas contre les équipes métiers : il s’aligne sur leur calendrier. Chez Aurora Sport, on ne redémarre jamais la billetterie (<code>web01</code>, <code>vente01</code>, <code>borne07</code>) un soir de match ni les serveurs d’archives (<code>archive01</code>) pendant la clôture comptable. Les fenêtres récurrentes (ex. mardi 05 h 00 pour les serveurs internes, jeudi 06 h 00 pour la boutique) rendent les correctifs prévisibles et réduisent drastiquement le recours aux dérogations.</p>`),
        recap([
          'Une grille SLA (P1 24 h, P2 7 j, P3 30 j, P4 90 j) doit refléter le risque réel et la capacité opérationnelle.',
          'Le délai SLA court toujours depuis la première détection, jamais depuis la création du ticket.',
          'Toute révision de politique SLA doit être simulée avant application pour maîtriser la charge.'
        ])
      ],
      cards: [
        ['Quels sont les délais SLA de référence chez Aurora (P1 à P4) ?', 'P1 : 24 heures, P2 : 7 jours (168 h), P3 : 30 jours (720 h), P4 : 90 jours (2 160 h).'],
        ['Pourquoi le SLA ne doit-il pas démarrer à la création du ticket ?', 'Parce que l’exposition au risque commence dès la détection ; retarder l’ouverture du ticket masquerait le temps réel de remédiation.'],
        ['Quel est le risque d’une politique SLA irréaliste (ex. tout en 24 h) ?', 'La fatigue d’alerte, la multiplication des dérogations de complaisance et la perte de crédibilité des indicateurs.'],
        ['À quoi sert la simulation d’impact d’une politique SLA ?', 'À visualiser avant application combien de dossiers changeraient de priorité, passeraient en retard ou perdraient leur fraîcheur de preuve.'],
        ['Quel est l’intérêt des traitements groupés (batch) dans une console de vulnérabilités ?', 'Appliquer une même action (scan, affectation, note) sur un lot homogène tout en conservant une trace individuelle dans le journal d’audit.']
      ]
    },
    {
      id: 'c6',
      name: 'Chapitre 6',
      title: 'Correctifs Linux : APT, rétroportage et unattended-upgrades',
      mins: 32,
      pitch: 'Mettre à jour des serveurs Linux proprement, activer les révisions en mémoire et automatiser les correctifs de sécurité.',
      learn: [
        'Exécuter le cycle APT complet (update, install, vérification dpkg)',
        'Distinguer rechargement de service (systemctl) et redémarrage noyau (reboot)',
        'Activer unattended-upgrades pour le dépôt -security'
      ],
      scenes: [
        say('Installé sur disque ≠ actif en mémoire', `<p>C’est l’erreur la plus fréquente en administration Linux : exécuter <code>sudo apt-get install aurora-web</code>, voir <i>« Paramétrage de aurora-web (3.4.1-2) »</i> et fermer le terminal en pensant le serveur protégé.</p><p>Tant que le démon n’a pas été relancé (<code>systemctl restart</code>) — ou que le serveur n’a pas redémarré pour un noyau ou une bibliothèque cœur (<code>reboot</code>) — l’ancien binaire vulnérable continue de tourner en mémoire vive.</p><pre class="cfgx"><span class="cm"># Cycle complet de remédiation Linux sur web01</span>
sudo apt-get update
sudo apt-get install aurora-web
sudo systemctl restart aurora-web   <span class="ok"># charge 3.4.1-2 en mémoire</span>
dpkg -l aurora-web                  <span class="cm"># vérifie la révision</span></pre>`),
        say('Automatiser les correctifs de sécurité avec unattended-upgrades', `<p>Sur Ubuntu/Debian, le paquet <code>unattended-upgrades</code> installe automatiquement les mises à jour issues du dépôt <code>-security</code> (sans toucher aux montées de version fonctionnelles). Cela réduit drastiquement le MTTR sur les serveurs standards.</p><p>Attention toutefois : on configure généralement le redémarrage automatique avec précaution (fenêtre nocturne ou orchestration manuelle sur les serveurs critiques comme la billetterie).</p><p>On l’active avec <code>sudo dpkg-reconfigure -plow unattended-upgrades</code>, qui écrit ce fichier (à relire avec <code>cat</code>) :</p><pre class="cfgx"><span class="cm"># /etc/apt/apt.conf.d/20auto-upgrades</span>
APT::Periodic::Update-Package-Lists <span class="ok">"1"</span>;
APT::Periodic::Unattended-Upgrade   <span class="ok">"1"</span>;</pre>`),
        quiz('Après avoir exécuté apt-get install sur une bibliothèque système cœur (aurora-core / noyau), pourquoi le dossier reste-t-il en état « Activation requise » ?', [
          'L’ancienne version reste chargée en mémoire tant que le serveur n’a pas redémarré',
          'Le paquet ne sera configuré qu’au prochain apt-get upgrade',
          'Le scanner garde l’ancienne version en cache jusqu’à la mise à jour de ses plugins'
        ], 0, 'Pour une bibliothèque cœur, les processus déjà lancés conservent l’ancienne version en mémoire : seul un redémarrage complet les renouvelle, ce que signale needrestart. apt-get install installe et configure le paquet immédiatement. Le cache de plugins n’est pas en cause : c’est l’état réel de l’hôte qui compte.'),
        game('diff', 'Repérer l’étape manquante en remédiation Linux', 'Identifie la ligne qui explique pourquoi le serveur reste vulnérable.', {
          heads: ['Attendu', 'Observé sur le serveur'],
          rounds: [
            {
              p: 'web01 après mise à jour de <code>aurora-web</code> :',
              f: [
                ['Index APT', 'Actualisé', 'Actualisé'],
                ['Paquet installé', '3.4.1-2', '3.4.1-2'],
                ['Version active mémoire', '3.4.1-2', '3.4.1-1 (restart required)'],
                ['Connecteur auth.', 'Autorisé', 'Autorisé']
              ],
              a: 2,
              w: 'Le paquet est installé sur disque mais le service n’a pas été redémarré : la version vulnérable 3.4.1-1 répond toujours aux requêtes.'
            }
          ]
        }),
        say('Dépannage et gel sélectif : apt-mark hold et retour arrière', `<p>Lorsqu’un paquet précis provoque une régression connue en préproduction, l’administrateur Linux peut temporairement geler sa montée de version avec <code>sudo apt-mark hold &lt;paquet&gt;</code> tout en laissant les autres correctifs de sécurité s’appliquer. Ce gel doit impérativement être tracé dans la console (suspension de déploiement + note de suivi) et levé avec <code>apt-mark unhold</code> dès qu’une révision corrigée est disponible.</p>`),
        say('Recette métier et preuve post-correctif', `<p>Un correctif qui protège le serveur mais casse le tunnel de réservation de la billetterie est un échec d’exploitation. Après chaque activation, on exécute la <b>recette métier</b> (test d’une réservation sur <code>web01</code>, test de connexion sur <code>bastion</code>), puis on relance un <b>scan authentifié</b> pour prouver la nouvelle version active.</p>`),
        quiz('Quel dépôt cible-t-on en priorité avec unattended-upgrades sur un serveur de production Ubuntu/Debian ?', [
          'Tous les dépôts activés, -updates compris, pour être à jour au plus vite',
          'La seule poche -security, pour limiter le risque de régression fonctionnelle',
          'La poche -proposed, qui reçoit les correctifs plusieurs jours plus tôt'
        ], 1, 'La poche -security ne contient que des correctifs de sécurité rétroportés : c’est le réglage par défaut d’Ubuntu et le plus sûr en production. -updates apporte aussi des corrections fonctionnelles, à valider d’abord en préproduction. -proposed sert à tester des versions candidates et n’a rien à faire en production.'),
        say('Détecter les services à relancer : needrestart et livepatching', `<p>Sur un serveur Linux qui héberge vingt services, comment savoir lesquels chargent encore une ancienne bibliothèque partagée (ex. <code>libssl</code> ou <code>glibc</code>) après un <code>apt-get upgrade</code> ? L’outil <code>needrestart</code> inspecte <code>/proc/*/maps</code> et liste précisément les démons à redémarrer ainsi que l’état du noyau.</p><p>Sur les serveurs critiques ne tolérant aucun redémarrage hors fenêtre trimestrielle, le <b>kernel livepatching</b> (Canonical Livepatch, kpatch) permet d’appliquer certains correctifs noyau critiques à chaud — sans dispenser du redémarrage planifié sur le nouveau noyau complet.</p>`),
        quiz('Quel outil Debian/Ubuntu inspecte les processus en mémoire après un apt-get upgrade pour signaler quels services ou noyaux doivent être redémarrés ?', [
          'checkrestart (debian-goodies)',
          'systemctl daemon-reload',
          'needrestart'
        ], 2, 'needrestart, appelé automatiquement par apt sur Ubuntu, repère les processus qui utilisent encore une bibliothèque remplacée et le noyau en attente (-r l pour lister seulement). checkrestart faisait un travail voisin mais n’est plus maintenu et n’est pas appelé par apt. systemctl daemon-reload recharge seulement les fichiers d’unités : il ne redémarre aucun service.'),
        game('pick', 'Lire le terminal avant d’agir', 'Lis chaque sortie relevée sur web01 et bastion, puis choisis la bonne conclusion.', {
          intro: '<code>debsecan</code> liste les failles connues des paquets installés, <code>apt-cache policy</code> compare la version installée à celle des dépôts, <code>needrestart -r l</code> liste (sans rien relancer) ce qui tourne encore en ancienne version.',
          rounds: [
            {
              p: '<pre class="vu-gpre">quentin@web01:~$ debsecan\nLAB-2026-4101 aurora-web (fixed, remotely exploitable, high urgency)</pre>Que signifie le mot <code>fixed</code> ?',
              o: ['Une version corrigée existe dans les dépôts : il reste à l’installer', 'La faille est déjà corrigée sur ce serveur', 'La faille ne concerne pas ce serveur'],
              a: 0,
              w: 'debsecan ne liste que les failles encore présentes sur l’hôte ; « fixed » dit qu’un correctif est publié. Une fois tout corrigé, il répond « No known unpatched vulnerabilities found ».'
            },
            {
              p: '<pre class="vu-gpre">quentin@web01:~$ apt-cache policy aurora-web\naurora-web:\n  Installed: 3.4.1-1\n  Candidate: 3.4.1-2\n  Version table:\n     3.4.1-2 500\n        500 https://repo.aurora.local/ubuntu noble-security/main amd64 Packages\n *** 3.4.1-1 100\n        100 /var/lib/dpkg/status</pre>Que t’apprend cette sortie ?',
              o: ['La révision corrigée 3.4.1-2 est proposée par la poche -security, mais pas encore installée', 'La révision 3.4.1-2 est installée et active en mémoire', 'Le paquet est gelé par apt-mark hold'],
              a: 0,
              w: '« Installed » est la version présente (marquée ***), « Candidate » celle qu’installerait apt-get install. Un paquet gelé afficherait « (held) » sur sa ligne.'
            },
            {
              p: '<pre class="vu-gpre">quentin@web01:~$ sudo needrestart -r l\nRunning kernel seems to be up-to-date.\n\nServices to be restarted:\n systemctl restart aurora-web.service</pre>Le paquet vient d’être installé. Quelle est l’étape suivante ?',
              o: ['sudo systemctl restart aurora-web', 'sudo reboot', 'Aucune : le paquet est installé, le dossier peut être clos'],
              a: 0,
              w: 'Le noyau est à jour : seul le service garde l’ancien binaire en mémoire, le relancer suffit. Redémarrer tout le serveur couperait la billetterie pour rien, et clore maintenant laisserait la version vulnérable active.'
            },
            {
              p: '<pre class="vu-gpre">quentin@bastion:~$ sudo needrestart -r l\nRunning kernel/core seems to be up-to-date? NO — aurora-core 5.2-8 requires a full reboot.\n\nNo services need to be restarted.</pre>Et sur bastion ?',
              o: ['sudo systemctl restart aurora-core', 'sudo reboot', 'sudo apt-mark hold aurora-core'],
              a: 1,
              w: 'Un composant cœur ne se recharge pas service par service : seul un redémarrage complet le remplace en mémoire. Geler le paquet empêcherait la mise à jour au lieu de l’activer.'
            }
          ]
        }),
        mission('vuln-4', 'Mission 4 — Remédiation Linux, activation et unattended-upgrades', 'Corrige web01 et bastion depuis les terminaux Linux, active unattended-upgrades, valide les recettes et clos les dossiers.'),
        recap([
          'Un paquet installé sur disque ne protège pas tant que le service ou le noyau n’est pas activé en mémoire.',
          'unattended-upgrades automatise les correctifs de sécurité (-security) tout en préservant la stabilité.',
          'La clôture exige toujours : activation + recette métier + scan authentifié frais.'
        ])
      ],
      cards: [
        ['Pourquoi un paquet Linux installé par apt-get peut-il laisser la faille exploitable ?', 'Parce que le processus ou le noyau vulnérable reste chargé en mémoire jusqu’au redémarrage du service (systemctl restart) ou du serveur (reboot).'],
        ['Quel est le rôle d’unattended-upgrades sur Debian/Ubuntu ?', 'Installer automatiquement les mises à jour de sécurité du dépôt -security pour réduire le temps d’exposition (MTTR).'],
        ['Quelle commande permet de vérifier la révision exacte d’un paquet Debian/Ubuntu installé ?', 'dpkg -l <paquet> ou dpkg-query -W -f=\'${Package} ${Version}\\n\' <paquet>.'],
        ['Pourquoi exécuter une recette métier avant de clore un ticket de correctif ?', 'Pour vérifier que le correctif n’a pas introduit de régression sur le service rendu aux utilisateurs.'],
        ['Quelle différence existe-t-il entre apt-get update et apt-get install ?', 'apt-get update rafraîchit uniquement l’index local des dépôts ; apt-get install télécharge et installe effectivement la nouvelle révision du paquet.'],
        ['Que montrent les lignes Installed et Candidate de apt-cache policy ?', 'Installed : la version présente sur la machine ; Candidate : celle qu’apt-get install installerait depuis les dépôts. Si elles diffèrent, la mise à jour reste à faire.']
      ]
    },
    {
      id: 'c7',
      name: 'Chapitre 7',
      title: 'Correctifs Windows : WSUS, Intune, Autopatch et anneaux',
      mins: 32,
      pitch: 'Choisir le bon canal Windows (WSUS, Intune, Autopatch) et orchestrer des anneaux de déploiement avec fenêtre d’observation.',
      learn: [
        'Comparer WSUS, Intune (Windows Update for Business) et Windows Autopatch',
        'Structurer les anneaux Pilote, Limité et Général',
        'Gérer les délais d’observation et la suspension en cas de régression'
      ],
      scenes: [
        say('Les trois canaux Windows chez Aurora', `<p>En 2026, un parc Windows hybride combine rarement un seul outil :</p><div class="idgrid"><div><b>Intune / WUfB</b><span>Pilote les postes clients nomades et bureautiques directement depuis le cloud Microsoft via des anneaux de mise à jour.</span></div><div><b>Windows Autopatch</b><span>Service managé au-dessus d’Intune qui gère automatiquement les vagues (Test, First, Fast, Broad) et met en pause en cas d’anomalie.</span></div><div><b>WSUS</b><span>Reste utilisé sur les serveurs sur site (ex. <code>SRV-NPS01</code>) nécessitant une approbation explicite des KB et une isolation Internet.</span></div></div>`),
        say('Pourquoi déployer par anneaux ?', `<p>Déployer un Patch Tuesday simultanément sur 400 postes et toutes les caisses du stade est le meilleur moyen de paralyser l’entreprise si un pilote d’imprimante ou un module d’authentification régresse.</p><p>Les <b>anneaux de déploiement</b> créent des pare-feu progressifs : <b>Pilote</b> (postes IT comme <code>adm-ql01</code>) → observation validée → <b>Limité</b> (échantillon métier comme <code>caisse01</code>) → observation validée → <b>Général</b> (billetterie stade et serveurs critiques).</p>`),
        quiz('Quelle machine doit appartenir à l’anneau Pilote lors d’un déploiement de correctifs Windows ?', [
          'Des postes de l’équipe IT (adm-ql01), capables de diagnostiquer vite une régression',
          'Les caisses de la boutique, pour tester d’emblée les cas métier les plus sensibles',
          'Le serveur SRV-NPS01, pour valider d’abord l’impact sur l’authentification'
        ], 0, 'Le Pilote réunit des utilisateurs avertis dont une régression n’arrête pas la production. Les caisses sont précisément le métier à protéger : elles viennent dans l’anneau Limité, une fois le correctif éprouvé. Un serveur d’identité comme SRV-NPS01 bloque tout le monde en cas de régression : il passe dans l’anneau Général, en fenêtre de maintenance.'),
        game('ringPlanner', 'Chef d’orchestre des anneaux', 'Répartis les machines Windows d’Aurora dans les anneaux Pilote, Limité et Général.', {}),
        explore('vuln-5', 'Inspecter les anneaux Windows', 'Ouvre <b>Remédiation › Anneaux Windows</b> dans Tenable VM pour identifier les prérequis et les blocages de chaque vague Windows.', {
          t: 'Ouvrir Remédiation › Anneaux Windows',
          c: (L) => String(L.ui?.route || '').startsWith('rings')
        }),
        say('Observation, suspension et retour arrière', `<p>Entre chaque anneau, une <b>fenêtre d’observation</b> (2 heures dans notre laboratoire, 24 à 72 heures en production) vérifie qu’aucune dégradation n’apparaît après redémarrage et recette. Si une régression survient, on déclenche une <b>suspension (hold)</b> et une restauration sur l’anneau touché avant d’atteindre l’anneau Général.</p><pre class="cfgx"><span class="cm"># Vérification rapide en PowerShell sur adm-ql01</span>
PS C:\\Users\\quentin&gt; Get-HotFix -Id KB9900042
PS C:\\Users\\quentin&gt; Install-WindowsUpdate -KBArticleID KB9900042 -AcceptAll
PS C:\\Users\\quentin&gt; Restart-Computer
PS C:\\Users\\quentin&gt; vigie-cli test adm-ql01</pre>`),
        quiz('Qu’est-ce qui bloque le passage de l’anneau Limité à l’anneau Général chez Aurora ?', [
          'Une validation écrite de Karim (DSI) après la recette du Pilote',
          'Le nombre de résultats P1 encore ouverts ailleurs sur le parc',
          'Un poste Pilote ou Limité sans recette réussie, sans analyse authentifiée fraîche ou sans ses 2 heures d’observation'
        ], 2, 'Chez Aurora, chaque vague exige que les précédentes soient corrigées, recettées, prouvées par une analyse authentifiée et observées 2 heures sans incident. La recette est validée par l’équipe, pas signée par le DSI. Les P1 ouverts ailleurs ne bloquent pas un déploiement Windows : ils suivent leur propre file.'),
        say('Patch Tuesday vs correctifs hors-bande (Out-of-Band)', `<p>Microsoft publie ses mises à jour cumulatives le deuxième mardi de chaque mois (<b>Patch Tuesday</b>). Les anneaux Pilote → Limité → Général s’alignent naturellement sur ce rythme mensuel prévisible.</p><p>En revanche, lorsqu’une vulnérabilité critique est exploitée activement (<b>CISA KEV</b> ou <b>zero-day</b>), l’éditeur peut publier un correctif <b>hors-bande (Out-of-Band / OOB)</b>. Dans ce cas, Aurora compresse les délais d’observation entre anneaux sans jamais supprimer la recette sur le poste Pilote.</p>`),
        mission('vuln-5', 'Mission 5 — Anneaux de déploiement Windows', 'Orchestre le déploiement Windows en trois vagues (Pilote → Limité → Général) avec observation de 2 h et activation.'),
        recap([
          'Intune et Autopatch pilotent les postes clients ; WSUS reste pertinent pour les serveurs sur site à approbation stricte.',
          'Les anneaux (Pilote → Limité → Général) contiennent le rayon d’impact d’une régression.',
          'Une vague suivante ne s’ouvre qu’après activation, recette, preuve authentifiée et fenêtre d’observation.'
        ])
      ],
      cards: [
        ['Quelle est la différence principale entre WSUS et Windows Autopatch ?', 'WSUS héberge et approuve les KB sur site (idéal serveurs isolés) ; Autopatch orchestre automatiquement les anneaux cloud via Intune avec pause automatique en cas de régression.'],
        ['Quel est l’objectif d’un déploiement par anneaux (Pilote → Limité → Général) ?', 'Limiter le rayon d’impact d’une régression en validant le correctif sur un petit groupe IT puis métier avant le parc critique.'],
        ['Pourquoi imposer une fenêtre d’observation entre deux anneaux ?', 'Certaines régressions (fuites mémoire, périphériques métier, tâches planifiées) n’apparaissent qu’après plusieurs heures d’utilisation réelle.'],
        ['Que faire si une régression apparaît dans l’anneau Limité ?', 'Suspendre immédiatement la vague suivante (hold), restaurer l’état antérieur sur les postes touchés et analyser la cause avant toute reprise.'],
        ['Quelle commande PowerShell permet de lister les correctifs Windows installés sur une machine ?', 'Get-HotFix (souvent combiné avec Select-Object HotFixID, InstalledOn).']
      ]
    },
    {
      id: 'c8',
      name: 'Chapitre 8',
      title: 'Firmware réseau, haute disponibilité et retour arrière',
      mins: 28,
      pitch: 'Mettre à jour un pare-feu ou une passerelle exposée sur Internet sans coupure grâce à la bascule HA, la sauvegarde et la vérification d’empreinte.',
      learn: [
        'Appliquer les trois prérequis avant tout flashage firmware réseau',
        'Exploiter une paire haute disponibilité (HA) pour éviter la coupure',
        'Vérifier l’intégrité SHA-256 d’une image firmware et tester la connectivité'
      ],
      scenes: [
        say('Pourquoi un équipement réseau est une cible prioritaire', `<p>Les pare-feux, passerelles VPN et équipements périmétriques (comme <code>gw-boutique</code>) sont exposés directement sur Internet et concentrent les flux sensibles. En 2025–2026, ils figurent en tête des vulnérabilités exploitées par les groupes de rançongiciels et d’espionnage (CISA KEV).</p><p>Pourtant, ce sont aussi les équipements que les équipes hésitent le plus à patcher, par peur de couper le réseau du site.</p>`),
        say('Les trois verrous avant de flasher un firmware', `<p>Chez Aurora, aucun firmware réseau ne s’installe sans avoir coché trois prérequis stricts :</p><ol class="must"><li><b>Bascule sur le nœud de secours (HA)</b> : suspendre le nœud local pour que le trafic passe proprement sur le pair avant le redémarrage.</li><li><b>Sauvegarde horodatée de la configuration</b> : pouvoir restaurer l’équipement à l’identique en cas de corruption.</li><li><b>Vérification de l’empreinte SHA-256</b> : garantir que l’image téléchargée depuis le portail constructeur n’est ni corrompue ni altérée.</li></ol>`),
        quiz('Pourquoi vérifier l’empreinte SHA-256 d’une image firmware avant de l’installer sur gw-boutique ?', [
          'Pour accélérer l’installation, l’image étant décompressée plus vite',
          'Pour garantir que l’image n’est ni corrompue ni altérée avant de l’installer',
          'Pour prouver à l’auditeur que la licence de l’équipement est valide'
        ], 1, 'Une image corrompue peut rendre l’équipement inutilisable ; une image altérée compromettrait tout le périmètre. L’empreinte ne change rien à la vitesse d’installation, et la licence se contrôle ailleurs (informations système, portail du constructeur).'),
        game('order', 'Séquence de mise à jour firmware sans coupure', 'Ordonne les étapes d’une mise à jour firmware sur une passerelle en haute disponibilité.', {
          items: [
            'Basculer le trafic sur le nœud de secours (HA suspend)',
            'Sauvegarder la configuration active hors de l’équipement',
            'Vérifier l’empreinte SHA-256 de l’image constructeur',
            'Installer le firmware et redémarrer l’équipement',
            'Exécuter la recette réseau et relancer une analyse authentifiée'
          ]
        }),
        say('Préparer le plan de repli avant de toucher au clavier', `<p>Même avec une paire HA, un administrateur prévoyant note toujours la procédure de retour arrière : partition système précédente, fichier de configuration sauvegardé et contact d’astreinte sur site (Ondalis) au cas où un accès console série serait nécessaire.</p><pre class="cfgx"><span class="cm"># Séquence type sur gw-boutique (CLI réseau)</span>
quentin@gw-boutique&gt; request high-availability state suspend
quentin@gw-boutique&gt; save config to backup-gw-boutique.xml
quentin@gw-boutique&gt; request system software download version 7.1.5
quentin@gw-boutique&gt; request system software install version 7.1.5
quentin@gw-boutique&gt; request restart system</pre>`),
        quiz('Lors d’une mise à jour sur une paire HA Active-Passive, quel nœud met-on à jour en premier ?', [
          'Le membre qui ne porte pas le trafic (passif ou suspendu), pour valider son redémarrage sans coupure',
          'Le membre actif d’abord, pour que le trafic profite tout de suite de la version corrigée',
          'Les deux en parallèle, pour garder des versions identiques et éviter la désynchronisation'
        ], 0, 'Mettre à jour d’abord le membre sans trafic permet de vérifier qu’il redémarre sain avant de lui confier les flux. Commencer par l’actif provoque une coupure si l’installation échoue. Le parallèle supprime toute redondance pendant le redémarrage ; un écart de version temporaire entre membres est prévu par la procédure.'),
        say('Surveiller la fin de vie (EOL / EOS) des équipements réseau', `<p>Même la meilleure discipline de mise à jour échoue si un équipement atteint sa date de <b>fin de support de sécurité (EOS / EOL)</b> : l’éditeur ne publie plus aucun correctif firmware, même pour une faille CISA KEV. Intégrer les dates de fin de vie matériel dans l’inventaire CMDB permet d’anticiper le renouvellement budgétaire 12 à 18 mois à l’avance auprès de Karim.</p>`),
        quiz('Quel est le risque majeur d’un pare-feu ou d’une passerelle exposée sur Internet ayant dépassé sa date de fin de support de sécurité (EOS) ?', [
          'Aucun dans l’immédiat : les correctifs critiques restent publiés tant que l’équipement est en service',
          'Seules les signatures de menaces s’arrêtent ; le système reste corrigé par l’éditeur',
          'L’éditeur ne publie plus aucun correctif, même pour une faille exploitée activement'
        ], 2, 'La fin de support de sécurité arrête justement les correctifs du système, critiques compris : une faille au catalogue KEV ne sera jamais corrigée, d’où un remplacement à anticiper 12 à 18 mois avant. Croire que les correctifs critiques continuent, ou que seules les signatures s’arrêtent, laisse en production une passerelle impossible à corriger.'),
        mission('vuln-6', 'Mission 6 — Mise à jour firmware réseau sans coupure', 'Prépare les 3 prérequis sur gw-boutique, installe le firmware, redémarre, valide la recette réseau et clos R107.'),
        recap([
          'Les équipements périmétriques réseau sont des cibles privilégiées (KEV) et doivent être patchés rapidement.',
          'Trois prérequis sont non négociables : bascule HA secours, sauvegarde de configuration et vérification SHA-256.',
          'La recette réseau et le scan authentifié scellent la fin de l’intervention.'
        ])
      ],
      cards: [
        ['Quels sont les trois prérequis avant de flasher un firmware réseau ?', 'Bascule sur le nœud de secours HA, sauvegarde horodatée de la configuration et vérification de l’empreinte cryptographique (SHA-256) de l’image.'],
        ['Pourquoi les équipements périmétriques (pare-feux, VPN) sont-ils très ciblés ?', 'Ils sont exposés directement sur Internet, disposent rarement d’EDR classique et donnent accès au réseau interne.'],
        ['À quoi sert la commande de vérification d’empreinte SHA-256 sur un firmware ?', 'À s’assurer que l’image binaire n’a été ni corrompue pendant le transfert ni modifiée malicieusement.'],
        ['Quel avantage offre une paire HA Active-Passive lors d’une mise à jour ?', 'Elle permet de patcher et redémarrer un nœud pendant que l’autre continue d’écouler le trafic métier sans coupure.'],
        ['Pourquoi sauvegarder la configuration d’un équipement réseau hors de l’équipement avant flashage ?', 'Pour pouvoir reconstruire immédiatement l’équipement à l’identique si la mémoire flash ou la configuration est corrompue au redémarrage.']
      ]
    },
    {
      id: 'c9',
      name: 'Chapitre 9',
      title: 'Exceptions, mesures compensatoires et zero-day',
      mins: 32,
      pitch: 'Gérer proprement l’impossible : quand le correctif n’existe pas encore (zero-day) ou que le métier impose un gel temporaire.',
      learn: [
        'Concevoir et vérifier une mesure compensatoire efficace',
        'Encadrer une dérogation bornée dans le temps et approuvée',
        'Piloter une cellule de crise zero-day jusqu’à la sortie du correctif'
      ],
      scenes: [
        say('Quand on ne peut pas patcher tout de suite', `<p>Deux situations réelles empêchent parfois de déployer un correctif dans le délai SLA :</p><div class="duo"><div><h4>Contrainte métier légitime</h4><p>Clôture comptable sur <code>archive01</code>, soir de match sur la billetterie : un redémarrage immédiat causerait un préjudice métier majeur.</p></div><div><h4>Zero-day (correctif inexistant)</h4><p>La faille est publiée ou exploitée (ex. <code>sync01</code>) mais l’éditeur n’a pas encore livré de version corrigée.</p></div></div><p>Dans les deux cas, <b>ne rien faire n’est jamais une option</b> : on bascule sur les mesures compensatoires et les dérogations gouvernées.</p>`),
        say('La règle d’or des dérogations chez Aurora', `<p>Une dérogation (<i>waiver / exception</i>) n’efface pas la vulnérabilité : elle accepte un risque résiduel <b>temporaire</b> sous quatre conditions strictes :</p><ol class="must"><li>Une <b>mesure compensatoire</b> technique est appliquée (restriction d’accès, isolement VLAN, désactivation de fonction, bascule secours).</li><li>Son efficacité est <b>vérifiée</b> (test concret que l’exposition est réellement réduite).</li><li>La dérogation est <b>bornée dans le temps</b> (date d’expiration automatique : à l’échéance, le dossier redevient ouvert et son compteur SLA reprend).</li><li>Elle est <b>approuvée</b> par un décideur habilité (Karim, DSI).</li></ol>`),
        quiz('Une équipe demande une dérogation de 30 jours sur un serveur vulnérable sans mettre en place de mesure compensatoire. Que fais-tu ?', [
          'Refuser : une acceptation exige une mesure compensatoire appliquée et vérifiée, et une durée justifiée',
          'L’accepter pour 30 jours avec une relance automatique à l’échéance',
          'L’accepter en abaissant la priorité à P4 pendant la durée de la dérogation'
        ], 0, 'Sans mesure compensatoire vérifiée, la dérogation revient à ignorer le risque sans le réduire. Une relance à l’échéance ne protège rien pendant les 30 jours. Abaisser la priorité masque le risque dans les indicateurs sans le traiter : c’est une acceptation déguisée.'),
        game('waiverAudit', 'Commission des dérogations', 'Examine chaque demande de dérogation et décide si elle respecte la gouvernance Aurora.', {}),
        game('zeroDayClock', 'Chrono Zero-Day sur sync01', 'Enchaîne les bons réflexes défensifs de l’alerte CERT-FR jusqu’à la clôture après sortie du correctif.', {}),
        explore('vuln-7', 'Ouvrir la salle de crise Urgences', 'Dans Tenable VM, ouvre <b>Remédiation › Urgences</b> pour consulter le statut du zero-day sur sync01 et la liste des P1 ouverts.', {
          t: 'Ouvrir Remédiation › Urgences',
          c: (L) => String(L.ui?.route || '').startsWith('crisis')
        }),
        quiz('Que se passe-t-il automatiquement lorsqu’une dérogation ou une mesure compensatoire arrive à expiration ?', [
          'Le résultat est clos automatiquement, la règle ayant été approuvée',
          'Le résultat redevient actif et le compteur SLA reprend immédiatement',
          'La règle est prolongée d’office si la mesure compensatoire reste vérifiée'
        ], 1, 'Une acceptation est temporaire : à son échéance, le résultat réapparaît, comme avec une règle d’acceptation Tenable expirée, et le retard SLA court de nouveau. Clore automatiquement ferait disparaître une faille non corrigée. Une prolongation exige une nouvelle demande et une nouvelle approbation, jamais un renouvellement tacite.'),
        say('Communiquer pendant une crise zero-day', `<p>Lors d’une alerte <b>CERTFR-ALE</b> ou d’un zero-day exposé Internet, la technique ne suffit pas : la communication vers Karim (DSI) et les métiers doit rester factuelle, courte et horodatée :</p><ol class="must"><li><b>Périmètre exact</b> : quels actifs Aurora sont concernés (<code>sync01</code>) et lesquels sont hors périmètre.</li><li><b>Statut du confinement</b> : quelle mesure compensatoire est active et comment son efficacité a été vérifiée.</li><li><b>Impact métier</b> : quelles fonctionnalités sont temporairement restreintes et quel plan de secours est actif.</li><li><b>Prochain jalon</b> : heure du prochain point de situation et critère de levée de crise (correctif éditeur + recette + scan authentifié).</li></ol>`),
        say('Retour d’expérience (RETEX) après une crise zero-day', `<p>Une fois le correctif déployé, recetté, rescanné et le dossier clos, la crise se termine par un <b>RETEX</b> court (30 minutes) : combien de temps a-t-il fallu pour identifier les actifs exposés ? La mesure compensatoire était-elle documentée d’avance ? Les contacts d’astreinte étaient-ils à jour ? Chaque réponse améliore le runbook pour la prochaine alerte CERT-FR.</p>`),
        mission('vuln-7', 'Mission 7 — Zero-day, confinement et dérogations encadrées', 'Gère le zero-day sync01 (astreinte + confinement + correctif dès sortie) et encadre la dérogation sur archive01.'),
        recap([
          'Une dérogation exige une mesure compensatoire vérifiée, une durée bornée et une approbation formelle.',
          'Face à un zero-day : saisir l’astreinte, contenir immédiatement, vérifier le confinement, puis patcher dès sortie éditeur.',
          'À l’expiration d’une dérogation, le risque redevient pleinement visible dans les indicateurs.'
        ])
      ],
      cards: [
        ['Quelles sont les quatre conditions d’une dérogation (exception) valide ?', 'Mesure compensatoire appliquée, efficacité vérifiée, durée bornée avec expiration automatique et approbation par un décideur habilité.'],
        ['Donne trois exemples de mesures compensatoires techniques.', 'Restriction d’accès réseau (ACL/pare-feu), isolement du segment VLAN, désactivation de la fonctionnalité vulnérable ou bascule sur secours.'],
        ['Quelle est la conduite immédiate face à un zero-day exposé sur Internet ?', 'Déclarer l’incident à l’astreinte, appliquer et vérifier une mesure compensatoire de confinement, surveiller le bulletin éditeur/CERT-FR, puis corriger dès publication.'],
        ['Pourquoi une mesure compensatoire doit-elle être vérifiée après application ?', 'Parce qu’une règle mal placée ou incomplète peut laisser la surface vulnérable ouverte tout en donnant un faux sentiment de sécurité.'],
        ['Que se passe-t-il à l’expiration d’une dérogation temporaire ?', 'Le statut Dérogation prend fin automatiquement et le dossier redevient pleinement visible et comptabilisé en retard SLA.']
      ]
    },
    {
      id: 'c10',
      name: 'Chapitre 10',
      title: 'Preuve, couverture, MTTR et comité sécurité',
      mins: 24,
      pitch: 'Transformer le travail technique quotidien en indicateurs de direction fiables : couverture, MTTR, rapports figés et revue à quatre yeux.',
      learn: [
        'Définir et interpréter les KPI clés : couverture, MTTR, respect SLA',
        'Figer et comparer deux rapports dans le temps',
        'Appliquer le principe de revue indépendante (quatre yeux)'
      ],
      scenes: [
        say('Ce qui ne se prouve pas n’existe pas en audit', `<p>Tu peux avoir passé une semaine brillante à patcher des serveurs : si tu n’as ni rapport figé, ni scan authentifié frais, ni trace de recette, un auditeur ISO 27001 ou NIS 2 considérera le contrôle comme non démontré.</p><p>Quatre indicateurs parlent immédiatement à Karim et au comité de direction :</p><div class="idgrid"><div><b>Couverture authentifiée</b><span>% d’actifs avec preuve locale fraîche (cible ≥ 95 %).</span></div><div><b>MTTR</b><span>Temps moyen entre détection et clôture vérifiée.</span></div><div><b>Respect des SLA</b><span>% de dossiers traités dans le délai de leur priorité.</span></div><div><b>Dette de dérogation</b><span>Nombre d’exceptions actives et leurs dates d’échéance.</span></div></div>`),
        say('Rapports figés et revue indépendante (4 yeux)', `<p>Un tableau de bord vivant change toutes les heures. Pour démontrer une progression entre le début et la fin d’un mois (ou d’un audit), on <b>fige des rapports</b> sur un même périmètre et on les compare côte à côte.</p><p>Sur les dossiers critiques clos, Aurora applique enfin la <b>revue indépendante (quatre yeux)</b> : un second membre de l’équipe (différent du responsable du ticket) vérifie la chaîne de preuve complète et appose sa signature.</p>`),
        quiz('Que mesure exactement le MTTR (Mean Time To Remediate) en gestion des vulnérabilités ?', [
          'Le temps moyen entre la publication d’une CVE et sa détection sur le parc',
          'Le temps moyen entre la création du ticket et l’installation du correctif',
          'Le temps moyen entre la première détection et la clôture vérifiée'
        ], 2, 'De la publication à la détection, c’est le temps de détection, proche du MTTD. Du ticket à l’installation, on oublie le délai avant ticket et la vérification : l’indicateur est flatté. Le MTTR d’Aurora court de la détection à la clôture prouvée par une analyse authentifiée.'),
        game('sort', 'Indicateurs techniques vs indicateurs de pilotage', 'Classe chaque élément dans la bonne catégorie.', {
          cats: ['Preuve technique unitaire', 'Indicateur de pilotage (COMEX)'],
          items: [
            ['Sortie dpkg-query confirmant aurora-web 3.4.1-2', 0, 'Preuve technique locale sur un actif précis.'],
            ['MTTR global passé de 96 h à 18 h sur le trimestre', 1, 'Indicateur agrégé de performance opérationnelle.'],
            ['Journal de recette métier validée sur web01', 0, 'Preuve fonctionnelle unitaire avant clôture.'],
            ['Couverture authentifiée à 96 % sur le parc Aurora', 1, 'Indicateur de visibilité globale présenté en comité.']
          ]
        }),
        say('Sécuriser aussi les exports CSV', `<p>Un détail d’ingénieur qui fait la différence : lorsqu’on exporte un rapport en CSV pour un tableur, des champs libres commençant par <code>=</code>, <code>+</code>, <code>-</code> ou <code>@</code> peuvent être interprétés comme des formules (<i>CSV Injection</i>). L’export des rapports figés d’Aurora neutralise automatiquement ces préfixes.</p>`),
        quiz('Pourquoi la revue indépendante (4 yeux) interdit-elle au responsable du ticket de signer sa propre revue ?', [
          'Pour séparer les tâches : un relecteur neutre détecte une preuve manquante ou une erreur d’appréciation',
          'Parce que le responsable du ticket n’a pas les droits de signature dans la console',
          'Pour répartir la charge de travail entre les membres de l’équipe'
        ], 0, 'Le principe des quatre yeux sépare celui qui fait de celui qui contrôle : un regard neutre vérifie la chaîne de preuve (ticket, version active, recette, analyse fraîche). Ce n’est pas une question de droits techniques, que l’on pourrait accorder, ni de charge : la même personne peut relire beaucoup de dossiers, jamais les siens.'),
        say('MTTD vs MTTR : deux temps complémentaires', `<p>En comité sécurité, on distingue souvent deux délais : le <b>MTTD</b> (<i>Mean Time To Detect</i> — temps entre la publication d’une faille et sa détection sur ton parc, réduit par des scans authentifiés fréquents) et le <b>MTTR</b> (<i>Mean Time To Remediate</i> — temps entre la détection et la clôture vérifiée). Optimiser l’un sans l’autre laisse une fenêtre d’exposition ouverte.</p>`),
        quiz('Quelle est la différence entre MTTD et MTTR en gestion des vulnérabilités ?', [
          'Le MTTD mesure l’intervalle moyen entre deux analyses ; le MTTR la durée moyenne d’une intervention',
          'Le MTTD mesure le délai de détection ; le MTTR le délai de remédiation vérifiée après détection',
          'Le MTTD mesure le temps de déploiement d’un correctif ; le MTTR le temps de redémarrage'
        ], 1, 'Le MTTD dépend de la fréquence des analyses authentifiées et de la veille ; le MTTR de la vitesse de priorisation, de déploiement et de validation. L’intervalle entre analyses influence le MTTD sans le mesurer, et une durée d’intervention ignore l’attente avant le ticket. Déploiement et redémarrage ne sont que des étapes de la remédiation.'),
        say('Conformité NIS 2 et ISO 27001 : ce que vérifie un auditeur', `<p>En 2026, les audits <b>ISO/IEC 27001:2022</b> (mesure A.8.8 « Gestion des vulnérabilités techniques ») et les contrôles <b>NIS 2</b> ne se contentent plus d’une politique écrite sur un intranet. L’auditeur demande des échantillons concrets :</p><ol class="must"><li>La liste des actifs du périmètre et le taux de <b>couverture authentifiée</b> réel (machines hors ligne comprises).</li><li>Un dossier P1 tiré au hasard avec sa date de détection, son ticket, la preuve de recette, le scan authentifié post-correctif et la <b>revue indépendante</b>.</li><li>Le registre des <b>dérogations actives</b> avec leurs mesures compensatoires vérifiées et leurs dates d’expiration.</li><li>Deux <b>rapports figés</b> démontrant le suivi du <b>MTTR</b> dans le temps.</li></ol>`),
        game('pick', 'Lecture de comité sécurité', 'Interprète correctement chaque situation présentée en comité DSI.', {
          rounds: [
            {
              p: 'Le nombre de vulnérabilités détectées augmente de 30 % ce mois-ci alors que la couverture authentifiée passe de 55 % à 95 %.',
              o: ['La sécurité s’est dégradée de 30 %', 'C’est un effet normal de meilleure visibilité : on voit enfin les actifs auparavant aveugles', 'Il faut désactiver les scans authentifiés'],
              a: 1,
              w: 'Augmenter la couverture révèle la dette cachée. C’est un progrès de visibilité, pas une dégradation.'
            },
            {
              p: 'Pour comparer l’évolution entre lundi et vendredi, tu veux utiliser la fonction « Comparer deux bilans » de la page Rapports.',
              o: ['Il faut deux rapports figés sur le même périmètre (ex. Parc)', 'Un seul rapport suffit', 'Il faut supprimer les anciens tickets'],
              a: 0,
              w: 'Une comparaison fiable exige deux instantanés figés sur un périmètre identique.'
            }
          ]
        }),
        game('slaImpact', 'Pilote SLA & MTTR en comité', 'Interprète correctement les indicateurs de couverture, SLA et rapports figés.', {}),
        recap([
          'Quatre KPI pilotent le programme : couverture authentifiée, MTTR, respect des SLA et dette de dérogation.',
          'Figer deux rapports sur le même périmètre permet de prouver objectivement la réduction du risque.',
          'La revue indépendante (quatre yeux) scelle la chaîne de preuve sur les dossiers clos.'
        ])
      ],
      cards: [
        ['Que signifie MTTR en gestion des vulnérabilités ?', 'Mean Time To Remediate : délai moyen entre la première détection d’une vulnérabilité et sa clôture vérifiée par scan authentifié.'],
        ['Pourquoi une hausse temporaire des vulnérabilités détectées peut-elle être une bonne nouvelle ?', 'Lorsqu’elle résulte d’une hausse de la couverture authentifiée : elle signifie qu’on élimine des angles morts auparavant invisibles.'],
        ['En quoi consiste le principe des quatre yeux (revue indépendante) ?', 'Faire vérifier et signer la chaîne de preuve d’un dossier clos par un opérateur distinct de celui qui a réalisé la remédiation.'],
        ['Pourquoi neutraliser les caractères =, +, - ou @ en début de cellule lors d’un export CSV ?', 'Pour prévenir l’injection de formules (CSV Injection) lorsque le rapport est ouvert dans un tableur.'],
        ['Pourquoi comparer deux rapports figés sur le même périmètre ?', 'Pour mesurer objectivement la progression de la couverture, des dossiers ouverts et du MTTR sans biais de périmètre.']
      ]
    },
    {
      id: 'c11',
      name: 'Finale',
      title: 'Audit annuel Aurora : prouver la maîtrise',
      mins: 45,
      pitch: 'Mission Boss transversale : ligne de base, inventaire, faux positif, remédiations P1 Linux et réseau, rapport final et revue 4 yeux.',
      learn: [
        'Enchaîner de bout en bout inventaire, qualification, remédiation et preuve',
        'Démontrer la réduction du risque par comparaison de rapports figés',
        'Sceller un dossier critique par une revue indépendante'
      ],
      scenes: [
        say('Le jour de l’audit annuel', `<p>L’auditeur externe arrive demain matin chez Aurora Sport. Karim ne veut pas de discours : il veut une démonstration factuelle de toute la chaîne de gestion des vulnérabilités sur le parc réel.</p><p>Tu vas devoir combiner tout ce que tu as appris : figer une ligne de base avant d’agir, corriger l’angle mort CMDB de <code>borne07</code>, écarter proprement le faux positif rétroporté de <code>mon01</code>, corriger les deux urgences Internet (<code>web01</code> sous Linux et <code>gw-boutique</code> en firmware HA), puis figer le bilan final et obtenir la signature de Karim en revue indépendante.</p>`),
        say('Check-list mentale avant de démarrer', `<ol class="must"><li><b>Ligne de base</b> : fige le premier rapport <code>Parc</code> avant toute modification.</li><li><b>Inventaire & faux positif</b> : <code>borne07</code> (Hugo, CMDB, criticité 4, auth + scan) et <code>mon01</code> (auth + scan + faux positif <code>R102</code>).</li><li><b>Urgences P1</b> : <code>web01</code> (APT + restart + ticket + recette + scan + clôture <code>R101</code>) et <code>gw-boutique</code> (HA + backup + SHA-256 + install + reboot + ticket + recette + scan + clôture <code>R107</code>).</li><li><b>Preuve finale</b> : second rapport <code>Parc</code> + revue indépendante signée par Karim sur <code>R101</code>.</li></ol>`),
        quiz('Pourquoi figer le premier rapport AVANT de commencer les corrections de la mission Boss ?', [
          'Pour remettre à zéro les compteurs SLA avant les corrections',
          'Pour disposer d’une ligne de base et comparer objectivement l’avant et l’après sur le même périmètre',
          'Pour que les corrections soient rattachées automatiquement au rapport en cours'
        ], 1, 'Un rapport figé est un instantané : il établit la ligne de base, et le second rapport démontre le gain de couverture et de MTTR. Figer un rapport ne touche jamais aux compteurs SLA, et aucune correction ne s’y rattache après coup : c’est justement ce qui le rend opposable.'),
        game('cvssTriage', 'Échauffement final — Arbitrage express', 'Valide une dernière fois tes réflexes de priorisation avant l’audit annuel.', {}),
        say('Maturité d’un programme de gestion des vulnérabilités', `<p>On distingue généralement quatre niveaux de maturité en entreprise :</p><div class="idgrid"><div><b>Niveau 1 — Réactif</b><span>Scans externes ponctuels avant audit, tri par CVSS brut, pas de SLA ni de preuve de clôture.</span></div><div><b>Niveau 2 — Structuré</b><span>Inventaire CMDB tenu à jour, scans authentifiés planifiés, tickets affectés par équipe.</span></div><div><b>Niveau 3 — Piloté par le risque</b><span>Priorisation CVSS v4 + EPSS + CISA KEV + contexte, anneaux de déploiement, dérogations gouvernées.</span></div><div><b>Niveau 4 — Continu &amp; auditable</b><span>Couverture ≥ 95 %, MTTR suivi par service, SBOM/VEX, rapports figés comparés et revue 4 yeux systématique.</span></div></div><p>Avec les pratiques acquises dans ce cours, tu sais amener Aurora Sport au niveau 4.</p>`),
        say('À toi de jouer', `<p>Ouvre la mission finale. Prends le temps de vérifier chaque étape dans Tenable VM et dans les terminaux : chaque action laisse une trace horodatée commune.</p>`),
        mission('vuln-8', 'Mission 8 (Boss) — Audit annuel Aurora : preuve, MTTR et revue 4 yeux', 'Réalise l’audit complet : rapport initial, inventaire, faux positif, remédiations P1 Linux & réseau, rapport final et revue 4 yeux.'),
        recap([
          'Tu maîtrises le cycle complet : inventaire CMDB/CPE, scans authentifiés, priorisation CVSS v4/EPSS/KEV et SLA.',
          'Tu sais déployer proprement sur Linux (APT/unattended-upgrades), Windows (anneaux) et réseau (HA/backup/SHA-256).',
          'Tu sais contenir un zero-day, encadrer une dérogation et produire une chaîne de preuve opposable en audit.'
        ])
      ],
      cards: [
        ['Quels sont les éléments d’une chaîne de preuve opposable en audit ?', 'Responsable CMDB, ticket affecté, version corrigée active en mémoire, recette métier réussie, scan authentifié frais, clôture formelle et revue 4 yeux.'],
        ['Pourquoi figer un rapport avant et après une campagne de remédiation ?', 'Pour mesurer et prouver objectivement l’évolution de la couverture, du nombre de dossiers ouverts, des retards SLA et du MTTR.'],
        ['Quelle est la différence entre corriger une vulnérabilité et la contenir ?', 'Corriger élimine la faille (patch actif + preuve) ; contenir réduit temporairement l’exposition via une mesure compensatoire vérifiée en attendant le correctif.'],
        ['Quelle habitude distingue une gestion des vulnérabilités mature d’une gestion réactive ?', 'Une collecte authentifiée automatisée, une priorisation par le risque réel (KEV/EPSS/contexte), des anneaux de déploiement et un pilotage continu par indicateurs.'],
        ['Pourquoi la directive NIS 2 et la norme ISO 27001 exigent-elles des preuves horodatées ?', 'Parce qu’une conformité se démontre par des traces vérifiables (rapports figés, scans authentifiés, revues indépendantes) et non par des déclarations d’intention.'],
        ['À quoi sert l’arbre de décision SSVC (CISA / CERT/CC) ?', 'À traduire l’exploitation, l’automatisabilité et l’impact métier en quatre décisions opérationnelles claires : Act, Attend, Track* ou Track.'],
        ['Pourquoi un SBOM et un document VEX réduisent-ils les faux positifs applicatifs ?', 'Le SBOM liste les bibliothèques tierces embarquées et le VEX indique formellement si une CVE de dépendance est exploitable ou non dans le produit.']
      ]
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
