/* Uptime · Journaux et SIEM — Narration, 12 chapitres (c0..c11), 8 missions, cartes Leitner et succès. */
(function (G) {
'use strict';

G.COURSE = {
  termBanner: 'Redirecteur de journaux log01.aurora.local — rsyslog, journalctl, chrony et Azure CLI (az)',
  ach: [
    ['siem-kql1', 'Premier triage KQL', 'Démasquer un password spray sur AD et Entra ID'],
    ['siem-tls', 'Collecte blindée', 'Rétablir le transfert rsyslog TLS 6514 sur log01'],
    ['siem-ntp', 'Horloge et schéma', 'Resynchroniser chrony et activer la normalisation ECS'],
    ['siem-sigma', 'Chasseur Sigma', 'Convertir et déployer des règles Kerberoasting et Sysmon'],
    ['siem-fp', 'Zéro fatigue SOC', 'Affiner deux règles bruyantes sans créer d\'angle mort'],
    ['siem-corr', 'Corrélateur multi-sources', 'Croiser Entra ID, Proxy et Windows avec join et UEBA'],
    ['siem-nis2', 'Gardien NIS2', 'Respecter la rétention 365 j tout en tenant le budget SIEM'],
    ['siem-boss', 'Veilleur d\'Aurora', 'Résoudre l\'incident complet de 22 h 14 de bout en bout'],
  ],
  missionAch: {
    'siem-1': 'siem-kql1', 'siem-2': 'siem-tls', 'siem-3': 'siem-ntp', 'siem-4': 'siem-sigma',
    'siem-5': 'siem-fp', 'siem-6': 'siem-corr', 'siem-7': 'siem-nis2', 'siem-8': 'siem-boss',
  },
};

const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, extra) => Object.assign({ k: 'quiz', q, o, a, e }, extra || {});
const game = (g, t, b, opts) => ({ k: 'game', g, t, b, opts: opts || {} });
const explore = (lab, consoleId, t, b, goal) => ({ k: 'explore', lab, console: consoleId, t, b, goal });
const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
const recap = pts => ({ k: 'recap', pts });

G.CHAPTERS = [
  // =================================================================== c0 — Prologue
  {
    id: 'c0', name: 'Prologue', title: 'La nuit où les journaux ont parlé', mins: 10,
    pitch: 'Pourquoi un SI sans SIEM navigue à l\'aveugle, et ce que la centralisation change dès la première minute d\'un incident.',
    learn: [
      'Comprendre la différence entre journalisation locale, centralisation et corrélation SIEM',
      'Situer le rôle du SIEM par rapport à l\'EDR (couvert dans le cours dédié) et au pare-feu',
      'Repérer les 4 briques d\'une chaîne SIEM : collecte, normalisation, détection et rétention',
    ],
    scenes: [
      say('Trois serveurs, zéro vision d\'ensemble', `
        <p>Mardi 18 novembre 2026, 8 h 42. Karim, le DSI d'Aurora, passe devant ton bureau avec une question simple : <em>« Un compte commercial a-t-il été utilisé depuis l'étranger cette nuit avant d'accéder au serveur de fichiers ? »</em></p>
        <p>Sans SIEM, cette question prend trois heures. Il faut ouvrir le portail Entra ID, fouiller le journal de sécurité de <code>SRV-AD01</code>, se connecter en SSH sur <code>proxy01</code>, puis interroger <code>fw01</code> — en espérant que personne n'ait effacé les journaux locaux entre-temps et que toutes les horloges soient à la même seconde.</p>
        <p>Avec un <b>SIEM</b> (<em>Security Information and Event Management</em>), toutes ces traces convergent en temps réel vers un puits unique, normalisé, corrélé et protégé contre l'effacement.</p>
        <div class="idgrid">
          <div><b>Avant le SIEM</b><span>Journaux dispersés sur 15 serveurs, horloges décalées, recherche manuelle en SSH/RDP, preuves effaçables localement (Event ID 1102).</span></div>
          <div><b>Avec Microsoft Sentinel</b><span>Chaque source envoie ses journaux en continu par un canal chiffré, leurs champs sont rangés dans un format commun, une seule requête interroge tout le SI et l'archive reste inaltérable un an (exigence de la directive européenne NIS2, détaillée au chapitre 9).</span></div>
        </div>
      `),
      quiz('À ton avis, quelle est la toute première raison pour laquelle un attaquant cherche à effacer le journal Windows local (Event ID 1102) ?',
        ["Faire repartir l'audit de zéro : un journal Security vierge désactive l'enregistrement des événements jusqu'au prochain redémarrage", "Déclencher une rotation du journal pour que l'outil de sauvegarde n'archive plus que les événements postérieurs à l'intrusion", "Supprimer ses traces avant qu'un administrateur ne les lise, ce qui échoue si les événements partent déjà en temps réel vers le SIEM"],
        2,
        "Un journal conservé uniquement sur la machine compromise est à la merci de l'attaquant : il l'efface pour faire disparaître ses traces. La centralisation en temps réel vers un collecteur externe préserve la preuve. L'effacement ne désactive pas l'audit : la stratégie reste active et l'effacement génère lui-même l'événement 1102, ce qui le rend très visible. La rotation n'est pas le but : l'attaquant ne cherche pas à piloter la sauvegarde, il veut que personne ne relise ce qui s'est passé.", { try: true }),
      say('SIEM vs EDR : deux métiers complémentaires', `
        <p>Chez Aurora, le cours <b>EDR</b> couvre la détection comportementale et l'isolement sur le poste de travail. Ici, nous restons centrés sur les <b>journaux et le SIEM</b> : l'orchestre qui réunit l'ensemble du système d'information.</p>
        <div class="duo">
          <div><h4>EDR (le microscope)</h4><p>Voit en profondeur chaque processus, DLL et appel mémoire sur les postes et serveurs Windows/Linux, et peut isoler un hôte.</p></div>
          <div><h4>SIEM (la tour de contrôle)</h4><p>Corrèle les identités (Entra ID, AD), le réseau (pare-feu, proxy, DNS), le cloud (AWS CloudTrail), les applications Linux et les alertes EDR sur une chronologie unique.</p></div>
        </div>
        <div class="tip">Un pare-feu seul voit un flux chiffré vers une IP ; Entra ID seul voit une connexion réussie ; le SIEM rapproche les deux sur la même seconde et le même utilisateur.</div>
      `),
      explore('siem-1', 'siem', 'Découvrir Microsoft Sentinel', 'Dans le portail <b>Microsoft Defender</b> d\'Aurora, ouvre <b>Chasse &gt; Repérage avancé</b> (si le menu de gauche est replié, le bouton ☰ en haut à gauche l\'affiche) et lance ta première requête avec <b>Exécuter la requête</b>. Une requête d\'exemple est déjà écrite : tu apprendras à lire et écrire ce langage, KQL, dès le chapitre 1.', {
        t: 'Ouvrir le Repérage avancé et exécuter une requête sur n\'importe quelle table',
        c: (L, api) => api.ev(L, 'kql'),
      }),
      say('Ce que tu vas piloter chez Aurora', `
        <p>Tout au long de ce cours, tu travailleras sur deux environnements synchronisés en temps réel :</p>
        <div class="duo">
          <div><h4>Microsoft Sentinel (portail Microsoft Defender)</h4><p>Repérage avancé en KQL, connecteurs de données et analyseurs ECS, règles d'analyse (traduites de Sigma), files d'alertes et d'incidents, playbooks, comportement des entités, MITRE ATT&amp;CK et rétention des tables.</p></div>
          <div><h4>Collecteur Linux (log01)</h4><p>Un vrai terminal d'administration (<code>rsyslogd</code>, <code>journalctl</code>, <code>systemctl</code>, <code>chronyc</code>, <code>siem-cli</code>) dont chaque changement se reflète immédiatement dans le SIEM.</p></div>
        </div>
      `),
      game('order', 'La chaîne de vie d\'un journal', 'Remets dans l\'ordre les 5 étapes traversées par un événement, de sa naissance sur un serveur jusqu\'au travail de l\'analyste du SOC (Security Operations Center, l\'équipe qui surveille les alertes). Le bon sens suffit : chaque étape a besoin de la précédente.', {
        items: [
          'Un événement naît sur une source : contrôleur de domaine, serveur Linux, pare-feu ou cloud',
          'Un collecteur le transporte, par un canal chiffré, jusqu\'au SIEM',
          'Le SIEM découpe la ligne en champs et les renomme dans un format commun (normalisation)',
          'L\'événement est stocké, et des règles de détection l\'examinent à intervalle régulier',
          'Une alerte naît, un analyste l\'instruit, puis l\'événement part en archive longue durée',
        ],
      }),
      quiz("Parmi ces affirmations sur le rôle du SIEM, laquelle est exacte ?",
        ["Il centralise, normalise et corrèle les journaux de tout le SI pour détecter des attaques qui traversent plusieurs sources", "Il bloque en ligne les flux malveillants dès qu'une règle de corrélation se déclenche, comme un IPS placé en coupure", "Il remplace l'EDR sur les postes en collectant les processus et en isolant lui-même les machines compromises"],
        0,
        "Le SIEM centralise, normalise et corrèle : c'est ce qui permet de relier un échec Entra ID, un ticket Kerberos et un envoi proxy. Il n'est pas en coupure du trafic : il travaille sur des journaux déjà émis, donc il alerte ou déclenche un playbook, mais ne bloque pas un paquet comme un IPS. Il ne remplace pas l'EDR : l'agent EDR observe finement le poste et l'isole ; le SIEM peut lui demander d'agir via un playbook, sans faire le travail à sa place."),
      recap([
        'Un SIEM centralise, normalise, corrèle et conserve les journaux de tout le SI hors de portée des machines compromises.',
        'Le SIEM complète l\'EDR : l\'EDR observe finement le poste, le SIEM relie identité, réseau, serveurs et cloud.',
        'Toute chaîne SIEM fiable repose sur 5 maillons : source, transport chiffré, normalisation, détection et rétention.',
      ]),
    ],
    cards: [
      ['Que signifie l\'acronyme SIEM ?', 'Security Information and Event Management : plateforme qui centralise, normalise, corrèle et archive les journaux de sécurité.'],
      ['Pourquoi la centralisation temps réel protège-t-elle contre l\'Event ID 1102 ?', 'Parce que les événements sont déjà copiés hors de la machine compromise avant que l\'attaquant ne puisse purger le journal local.'],
      ['Quelle est la complémentarité entre un EDR et un SIEM ?', 'L\'EDR offre une télémétrie fine et un confinement sur les postes/serveurs ; le SIEM corrèle toutes les sources (identité, réseau, cloud, OS).'],
      ['Quels sont les 5 maillons d\'un pipeline SIEM ?', 'Génération source → Collecte chiffrée → Normalisation (ECS/OCSF) → Détection/Corrélation → Triage/SOAR et rétention.'],
      ['Qu\'est-ce qu\'une journalisation « en écriture seule » (append-only) ?', 'Un envoi vers un collecteur externe où la machine source ne dispose d\'aucun droit de modification ou de suppression des journaux déjà transmis.'],
    ],
  },

  // =================================================================== c1 — Sources Windows : Event Log et Sysmon
  {
    id: 'c1', name: 'Chapitre 1', title: 'Sources Windows : Event Log et Sysmon', mins: 36,
    pitch: 'Maîtriser les Event ID Windows indispensables (AD, authentification, persistance) et l\'apport décisif de Sysmon.',
    learn: [
      'Identifier les Event ID Windows clés : 4624, 4625, 4672, 4688, 4720, 4728, 4768, 4769, 7045 et 1102',
      'Distinguer les types d\'ouverture de session (LogonType 2, 3, 7, 10) pour repérer le mouvement latéral',
      'Expliquer ce que Sysmon (ID 1, 3, 7, 10, 11, 13, 22) ajoute aux journaux Windows natifs',
    ],
    scenes: [
      say('Les journaux Windows natifs : où regarder en priorité', `
        <p>Un contrôleur de domaine comme <code>SRV-AD01</code> produit des milliers d'événements par minute. Les lire tous est inutile : un bon ingénieur SIEM connaît par cœur une douzaine d'<b>Event ID</b> qui racontent 90 % des attaques Active Directory.</p>
        <div class="idgrid">
          <div><b>4624 / 4625</b><span>Ouverture de session réussie / échouée. Regarder <code>LogonType</code> (3 = réseau SMB, 10 = RDP) et <code>SourceIP</code>.</span></div>
          <div><b>4672</b><span>Privilèges spéciaux attribués (SeDebugPrivilege…) : signale une session administrateur.</span></div>
          <div><b>4720 / 4728</b><span>Création de compte utilisateur / ajout à un groupe de sécurité global (ex. Admins du domaine).</span></div>
          <div><b>4768 / 4769</b><span>Tickets Kerberos TGT / TGS. Un 4769 en chiffrement <code>0x17</code> (RC4) trahit le Kerberoasting.</span></div>
          <div><b>7045 / 4698</b><span>Installation d'un nouveau service Windows (System) / création d'une tâche planifiée (persistance).</span></div>
          <div><b>1102</b><span>Journal d'audit Security effacé — alerte critique immédiate (<code>T1070.001</code>).</span></div>
        </div>
      `),
      say('Pourquoi activer Sysmon en complément des journaux Windows', `
        <p>Par défaut, le journal Security natif ne trace ni les connexions réseau par processus, ni les requêtes DNS, ni les hashs SHA-256 des binaires exécutés. <b>Sysmon</b> (Microsoft Sysinternals), piloté par une configuration XML filtrée (ex. SwiftOnSecurity ou Olaf Hartong), comble exactement ces angles morts.</p>
        <pre class="cfgx"><span class="cm"># Les 5 Event ID Sysmon les plus exploités en SIEM</span>
<span class="ok">ID 1  (ProcessCreate)</span>  : binaire, ligne de commande complète, processus parent, hash SHA-256
<span class="ok">ID 3  (NetworkConnect)</span> : quel processus exact a ouvert une connexion TCP/UDP sortante
<span class="ok">ID 10 (ProcessAccess)</span>  : accès mémoire vers lsass.exe (dump d'identifiants T1003.001)
<span class="ok">ID 11 / 13</span>             : création de fichier / modification de clé de registre (Run)
<span class="ok">ID 22 (DNSQuery)</span>       : résolution DNS associée au processus initiateur</pre>
        <div class="tip">Sans filtrage XML, Sysmon est très verbeux. On exclut toujours les processus bénins à fort volume (télémétrie, antivirus) directement dans la config Sysmon avant l'envoi au SIEM.</div>
        <pre class="cfgx"><span class="cm">&lt;!-- Extrait de politique Sysmon XML déployée par GPO sur Aurora --&gt;</span>
&lt;RuleGroup name="Aurora-ProcessCreate" groupRelation="or"&gt;
  &lt;ProcessCreate onmatch="exclude"&gt;
    &lt;Image condition="is"&gt;C:\Program Files\Windows Defender\MsMpEng.exe&lt;/Image&gt;
  &lt;/ProcessCreate&gt;
&lt;/RuleGroup&gt;</pre>
      `),
      quiz('Sur SRV-FICHIERS01, tu observes un Event ID 4624 avec LogonType = 3 pour le compte t.durand depuis 10.10.30.42. De quel type de connexion s\'agit-il ?',
        ["Une session Bureau à distance (RDP) ouverte depuis le poste de t.durand", "Une connexion réseau : accès à un partage SMB, à WinRM ou à WMI depuis 10.10.30.42", "Une session ouverte par une tâche planifiée ou un service exécuté sous son compte"],
        1,
        "LogonType 3 désigne une connexion réseau (partage SMB, WinRM, WMI, PsExec) : c'est le type attendu pour un accès au serveur de fichiers. Une session RDP apparaît avec le LogonType 10 (RemoteInteractive). Une tâche planifiée utilise le LogonType 4 (Batch) et un service le LogonType 5 : confondre ces types fausse toute l'analyse de mouvement latéral."),
      say('L\'importance du journal de la ligne de commande (4688 & PowerShell 4104)', `
        <p>Sur Windows, activer l'Event ID <code>4688</code> ne suffit pas : par défaut, la <b>ligne de commande</b> n'est pas incluse. Il faut activer la GPO <em>Include command line in process creation events</em> — et activer le <b>Script Block Logging</b> (Event ID <code>4104</code>) pour désobfusquer les scripts PowerShell exécutés en mémoire.</p>
        <pre class="cfgx"><span class="cm"># GPO Active Directory recommandées par l'ANSSI pour SRV-AD01 et les serveurs</span>
Audit Process Creation              : Success  (+ Include command line)
Audit Kerberos Service Ticket Ops   : Success, Failure  (Event ID 4769)
Audit Account Management            : Success, Failure  (Event IDs 4720, 4728, 4732)
PowerShell Script Block Logging     : Enabled  (Event ID 4104 dans Operational)</pre>
        <p>Sans ces quatre réglages GPO, un SIEM même parfaitement configuré reste aveugle aux techniques d'attaque Active Directory les plus courantes en 2026.</p>
      `),
      game('eventid', 'Reconnaître les Event ID Windows & Sysmon', 'Associe chaque extrait de journal Aurora à son Event ID exact.'),
      say('Force brute ou pulvérisation de mots de passe ?', `
        <p>Lundi, 11 h 14 : <code>SRV-AD01</code> enregistre une rafale de 4625. Deux scénarios très différents produisent ce même Event ID :</p>
        <div class="duo">
          <div><h4>Force brute</h4><p>Des centaines de mots de passe essayés sur <b>un seul compte</b>, par exemple <code>adm-quentin</code>. Le compte se verrouille vite : c'est bruyant.</p></div>
          <div><h4>Pulvérisation (password spray)</h4><p><b>Un seul</b> mot de passe courant (<code>Aurora2026!</code>) essayé sur <b>des dizaines de comptes</b>, une ou deux fois chacun : aucun compte ne se verrouille.</p></div>
        </div>
        <div class="tip">Dans un 4625, le champ <code>Status</code> dit pourquoi l'échec a eu lieu : <code>0xc000006a</code> = mot de passe incorrect, <code>0xc0000064</code> = compte inexistant. Beaucoup de comptes différents depuis une même IP : pulvérisation.</div>
      `),
      game('pick', 'Interpréter les LogonType et statuts AD', 'Choisis la bonne interprétation pour chaque cas terrain sur SRV-AD01.', {
        rounds: [
          { p: '<code>EventID 4624</code> · <code>LogonType: 10</code> · <code>User: adm-quentin</code> · <code>SourceIP: 10.10.20.5</code>', o: ['Connexion Bureau à distance (RDP) depuis le PAW d\'administration', 'Accès à un partage de fichiers SMB', 'Ouverture de session au clavier physique en salle serveur'], a: 0, w: '<code>LogonType 10</code> (RemoteInteractive) correspond au RDP. Depuis le PAW Tier 0 (<code>10.10.20.5</code>), c\'est un schéma normal.' },
          { p: '<code>EventID 4625</code> · <code>Status: 0xc000006a</code> répété sur 8 comptes différents depuis <code>185.220.101.47</code> en 4 min', o: ['Erreur de réplication AD', 'Password spraying (mot de passe incorrect testé sur plusieurs comptes)', 'Exécution d\'une tâche planifiée'], a: 1, w: '<code>0xc000006a</code> signifie « mot de passe incorrect ». Répété sur plusieurs comptes depuis une même IP, c\'est un password spray.' },
        ],
      }),
      say('Ta première requête KQL', `
        <p>Pour retrouver ces 4625 parmi des millions de lignes, Microsoft Sentinel parle <b>KQL</b> (<em>Kusto Query Language</em>). Les journaux sont rangés dans des <b>tables</b> : <code>SecurityEvent</code> pour les journaux Windows des serveurs, <code>SigninLogs</code> pour les connexions Entra ID.</p>
        <pre class="cfgx"><span class="ok">SecurityEvent</span>                 <span class="cm">// 1. on part d'une table</span>
| <span class="ch">where</span> EventID == 4625        <span class="cm">// 2. on ne garde que les échecs</span></pre>
        <p>Le symbole <code>|</code> (pipe) passe les lignes à l'étape suivante, comme sous Linux. <code>where</code> filtre ; <code>==</code> veut dire « égal à ».</p>
      `),
      explore('siem-1', 'siem', 'Filtrer les échecs de connexion', 'Dans <b>Chasse &gt; Repérage avancé</b>, efface la requête d\'exemple, tape <code>SecurityEvent | where EventID == 4625</code> (sur une ou deux lignes) puis clique sur <b>Exécuter la requête</b>. Regarde la colonne <code>SourceIP</code> : une adresse revient sans cesse.', {
        t: 'Exécuter une requête where sur les 4625 de SecurityEvent',
        c: (L, api) => api.ev(L, 'kql', e => e.table === 'SecurityEvent' && /where/i.test(e.query) && /4625/.test(e.query)),
      }),
      say('Compter avec summarize', `
        <p>Lire 112 lignes une à une est lent. <code>summarize</code> les regroupe et les compte :</p>
        <pre class="cfgx"><span class="ok">SecurityEvent</span>
| <span class="ch">where</span> EventID == 4625
| <span class="ch">summarize</span> tentatives = count(), comptes = dcount(User) <span class="ch">by</span> SourceIP
| <span class="ch">sort by</span> tentatives desc</pre>
        <p>Une ligne par <code>SourceIP</code> : <code>count()</code> compte les lignes, <code>dcount(User)</code> les comptes <b>distincts</b>. <code>sort by … desc</code> met le plus gros en tête. Pour n'afficher que quelques colonnes, on finit par <code>| project TimeGenerated, User, SourceIP</code>.</p>
      `),
      game('pick', 'Lire et choisir une requête KQL', 'Pour chaque question d\'enquête, choisis la requête ou la lecture du résultat qui convient.', {
        rounds: [
          { p: 'Combien de comptes <b>différents</b> chaque adresse IP a-t-elle visés avec des 4625 ?', o: ['<code>… | summarize count() by SourceIP</code>', '<code>… | summarize dcount(User) by SourceIP</code>', '<code>… | project SourceIP, User</code>'], a: 1, w: '<code>dcount(User)</code> compte les valeurs distinctes de <code>User</code> dans chaque groupe <code>SourceIP</code>. <code>count()</code> compterait les échecs, même s\'ils visent tous le même compte, et <code>project</code> ne fait que choisir des colonnes, sans rien compter.' },
          { p: 'Résultat de la requête : <code>10.10.30.42</code> → 60 tentatives, 1 compte · <code>185.220.101.47</code> → 112 tentatives, 38 comptes. Quelle IP fait une pulvérisation ?', o: ['<code>10.10.30.42</code>, car 60 essais sur un compte dépassent tout seuil raisonnable', '<code>185.220.101.47</code>, car elle vise 38 comptes différents depuis une seule adresse'], a: 1, w: '38 comptes distincts depuis une même IP : c\'est la signature de la pulvérisation. 60 essais sur un seul compte ressemblent plutôt à de la force brute, ou à un poste qui rejoue un ancien mot de passe enregistré.' },
          { p: 'Dans les connexions Entra ID, n\'afficher que l\'heure, le compte et le pays des connexions venues de <code>185.220.101.47</code>.', o: ['<code>SecurityEvent | where SourceIP == "185.220.101.47" | project TimeGenerated, User</code>', '<code>SigninLogs | summarize count() by Country</code>', '<code>SigninLogs | where SourceIP == "185.220.101.47" | project TimeGenerated, User, Country</code>'], a: 2, w: 'Les connexions Entra ID sont dans <code>SigninLogs</code> ; <code>where</code> garde l\'IP voulue et <code>project</code> ne garde que les trois colonnes. <code>SecurityEvent</code> contient les journaux Windows, pas Entra ID, et un <code>summarize</code> par pays perdrait le détail de chaque connexion.' },
        ],
      }),
      say('Alerte, incident, playbook', `
        <p>Pendant que tu chassais, une <b>règle d'analyse</b> (une requête KQL que le SIEM rejoue tout seul à intervalle régulier) a déjà sonné : l'<b>alerte</b> « Password Spray multi-comptes (AD) » attend dans <b>Incidents et alertes &gt; Alertes</b>, à l'état <b>Nouveau</b>.</p>
        <ul>
          <li>Une <b>alerte</b> est un signal. Le bouton <b>Gérer l'alerte</b> change son état (<b>Nouveau</b>, <b>En cours</b>, <b>Résolu</b>).</li>
          <li>Un <b>incident</b> est le dossier d'enquête qui regroupe les alertes d'une même attaque : <b>Lier à un incident</b> puis <b>Créer un incident</b>.</li>
          <li>Un <b>playbook</b> est une réponse automatisée lancée depuis l'incident par <b>Exécuter le playbook</b>. <code>PB-01</code> (<code>pb-enrichissement-ti</code>) va seulement chercher la réputation de l'IP : aucun risque.</li>
        </ul>
      `),
      game('order', 'Du signal au dossier d\'enquête', 'Remets dans l\'ordre la vie de l\'alerte que tu traiteras dans la mission 1 : chaque étape a besoin de la précédente.', {
        items: [
          'La règle d\'analyse rejoue sa requête et trouve 38 comptes visés',
          'L\'alerte apparaît dans Incidents et alertes > Alertes, à l\'état Nouveau',
          'Tu lies l\'alerte à un incident en créant l\'incident',
          'Tu exécutes le playbook PB-01 depuis l\'incident',
          'Tu lis dans l\'incident la réputation de l\'IP renvoyée par PB-01',
        ],
      }),
      mission('siem-1', 'Mission 1 — Premier triage KQL', 'Enquête dans Microsoft Sentinel sur le password spray en cours, identifie le compte compromis dans Entra ID et ouvre l\'incident.'),
      recap([
        '4624/4625 (LogonType 3 réseau, 10 RDP), 4769 (Kerberoasting RC4 0x17), 7045 (service) et 1102 (effacement) sont les piliers Windows.',
        'Sysmon complète Windows avec le processus parent + hash (ID 1), le réseau par processus (ID 3), l\'accès LSASS (ID 10) et le DNS (ID 22).',
        'En triage KQL, on agrège par IP source et comptes distincts (dcount) pour repérer immédiatement un password spray.',
      ]),
    ],
    cards: [
      ['Que journalisent les Event ID Windows 4624 et 4625 ?', '4624 : ouverture de session réussie ; 4625 : échec d\'ouverture de session.'],
      ['Que signifient LogonType 2, 3 et 10 dans un événement 4624 ?', '2 = interactif (clavier local), 3 = réseau (SMB, WMI, WinRM), 10 = Bureau à distance (RDP).'],
      ['Quel Event ID Windows signale un effacement du journal de sécurité ?', 'Event ID 1102 (journal Security) — associé à la technique MITRE T1070.001.'],
      ['Qu\'apporte Sysmon Event ID 1 par rapport à Windows Event ID 4688 ?', 'Il ajoute le hash cryptographique (SHA-256), le chemin complet du processus parent et un ProcessGuid unique pour corréler les événements fils.'],
      ['Quel Event ID Sysmon permet de savoir quel processus a effectué une requête DNS ?', 'Sysmon Event ID 22 (DNSQuery).'],
      ['Quel Event ID Windows (journal PowerShell Operational) capture les scripts désobfusqués exécutés en mémoire ?', 'Event ID 4104 (Script Block Logging), activé par GPO en complément de 4688 et Sysmon ID 1.'],
      ['Comment distinguer une force brute d\'une pulvérisation de mots de passe dans les 4625 ?', 'Force brute : beaucoup d\'échecs sur un seul compte. Pulvérisation : une même IP essaie un mot de passe courant sur beaucoup de comptes distincts (dcount(User) élevé).'],
      ['Quelle différence entre une alerte et un incident dans Microsoft Sentinel ?', 'L\'alerte est un signal émis par une règle d\'analyse ; l\'incident est le dossier d\'enquête qui regroupe les alertes d\'une même attaque et d\'où l\'on lance les playbooks.'],
    ],
  },

  // =================================================================== c2 — Sources Linux, réseau et cloud
  {
    id: 'c2', name: 'Chapitre 2', title: 'Sources Linux, réseau et cloud', mins: 32,
    pitch: 'Collecter et lire les journaux Linux (syslog/journald/auditd), pare-feu, proxy, Entra ID et AWS CloudTrail.',
    learn: [
      'Exploiter systemd-journald (journalctl) et rsyslog sur les serveurs Linux d\'Aurora',
      'Identifier les champs critiques des journaux pare-feu (PAN-OS), proxy HTTP et DNS',
      'Corréler les journaux d\'identité cloud (Entra ID SigninLogs) et d\'API (AWS CloudTrail)',
    ],
    scenes: [
      say('Linux : journald, rsyslog et auditd', `
        <p>Sur nos serveurs Linux (<code>web01</code>, <code>bastion</code>, <code>log01</code>, <code>mon01</code>), <b>systemd-journald</b> capture les journaux structurés du noyau et des services dans un journal binaire interrogeable avec <code>journalctl</code>. <b>rsyslog</b> relaie ensuite ces flux vers le SIEM via le protocole Syslog (RFC 5424).</p>
        <pre class="cfgx"><span class="cm"># Commandes indispensables sur un serveur ou collecteur Linux</span>
journalctl -u rsyslog -p err -n 30      <span class="cm"># 30 dernières erreurs du démon rsyslog</span>
journalctl --since "2 hours ago" -u ssh <span class="cm"># connexions SSH récentes</span>
rsyslogd -N1                            <span class="cm"># valide la syntaxe avant tout redémarrage</span></pre>
        <p>Pour la sécurité fine sur Linux (exécution de commandes <code>execve</code>, modification de <code>/etc/sudoers</code>), on complète avec <b>auditd</b>.</p>
        <div class="tip">Sur <code>log01</code>, la commande <code>auditctl -l</code> liste les règles kernel actives : toute modification de <code>/etc/rsyslog.d/</code> ou <code>/etc/sudoers</code> génère immédiatement un événement d'audit transmis au SIEM.</div>
      `),
      say('Anatomie d\'un message syslog', `
        <p>Voici ce que <code>bastion</code> envoie quand quelqu'un rate son mot de passe SSH :</p>
        <pre class="cfgx"><span class="ch">&lt;86&gt;</span>1 2026-11-18T11:14:02Z bastion sshd 812 - - Failed password for root from 185.220.101.47</pre>
        <p>Le nombre entre chevrons, la <b>priorité</b>, cache deux informations : <b>priorité = facilité × 8 + gravité</b>.</p>
        <div class="idgrid">
          <div><b>Facilité : qui parle</b><span><code>kern</code> 0, <code>user</code> 1, <code>mail</code> 2, <code>daemon</code> 3, <code>auth</code> 4, <code>authpriv</code> 10, <code>local0</code> à <code>local7</code> 16 à 23 (souvent les équipements réseau).</span></div>
          <div><b>Gravité : à quel point c'est grave</b><span>Les 8 niveaux vus dans le cours Linux : 0 <code>emerg</code> … 3 <code>err</code>, 4 <code>warning</code> … 6 <code>info</code>, 7 <code>debug</code>.</span></div>
        </div>
        <p>Ici, 86 = 10 × 8 + 6 : <code>authpriv.info</code>. rsyslog trie avec ce même couple : <code>authpriv.*</code> (toute l'authentification), <code>*.err</code> (err et plus grave), <code>*.*</code> (tout).</p>
      `),
      game('pick', 'Décoder la priorité syslog', 'Calcule ou lis la facilité et la gravité de chaque message reçu par log01.', {
        rounds: [
          { p: 'Le pare-feu <code>fw01</code> émet en <code>local0</code> (facilité 16). Un message arrive avec la priorité <code>&lt;131&gt;</code>. Quelle est sa gravité ?', o: ['3, <code>err</code> : 131 = 16 × 8 + 3', '6, <code>info</code> : comme presque tous les journaux de trafic', '1, <code>alert</code> : 131 se termine par 1'], a: 0, w: '16 × 8 = 128, et 131 − 128 = 3 : <code>local0.err</code>. On ne devine pas la gravité au type de journal, et le dernier chiffre de la priorité ne veut rien dire seul : il faut retirer facilité × 8.' },
          { p: 'Quels messages la règle rsyslog <code>authpriv.*</code> sélectionne-t-elle ?', o: ['Tous les messages, à condition qu\'ils soient de gravité <code>info</code> ou plus grave', 'Tous les messages de la facilité <code>authpriv</code>, quelle que soit leur gravité', 'Seulement les messages <code>authpriv</code> de gravité <code>emerg</code>'], a: 1, w: 'La partie avant le point choisit la facilité, la partie après la gravité ; <code>*</code> veut dire « toutes ». <code>authpriv.*</code> prend donc toute l\'authentification privée (sshd, sudo), du <code>debug</code> à <code>emerg</code>.' },
          { p: 'Sur <code>log01</code>, la ligne <code>*.warning</code> transfère quoi ?', o: ['Uniquement les messages de gravité exactement 4 (<code>warning</code>)', 'Les messages de gravité 4 à 7 (<code>warning</code> et moins grave)', 'Les messages de toutes les facilités de gravité 0 à 4 (<code>warning</code> et plus grave)'], a: 2, w: 'Comme <code>journalctl -p</code>, un sélecteur de gravité prend ce niveau et tout ce qui est plus grave (chiffre plus petit). Pour un niveau exact, rsyslog demande une syntaxe à part (<code>*.=warning</code>).' },
        ],
      }),
      say('Réseau (pare-feu, proxy) et Cloud (Entra ID, AWS)', `
        <p>Un SIEM moderne ne s'arrête pas aux serveurs internes : la moitié des compromissions 2026 démarrent sur le SaaS ou sortent par le proxy HTTPS.</p>
        <div class="idgrid">
          <div><b>Pare-feu (fw01)</b><span>Flux autorisés et bloqués, zones source/destination, application L7 (App-ID), octets envoyés/reçus (exfiltration).</span></div>
          <div><b>Proxy (proxy01)</b><span>URL complète, domaine, méthode HTTP (<code>POST</code> massif), User-Agent (<code>curl</code> inhabituel sur un poste commercial) et catégorie.</span></div>
          <div><b>Entra ID / M365</b><span><code>SigninLogs</code> (IP, pays, MFA, client IMAP4/Browser, niveau de risque) et <code>AuditLogs</code> (ajout de rôle, consentement OAuth).</span></div>
          <div><b>AWS CloudTrail</b><span>Chaque appel API (<code>eu-west-3</code>) : identité IAM, action (<code>GetBucketPolicy</code>, <code>CreateAccessKey</code>), IP et code d'erreur.</span></div>
        </div>
        <div class="tip"><b>Astuce d'enquête multi-sources :</b> sur Aurora, une attaque cloud commence souvent dans <code>SigninLogs</code>, se confirme dans <code>Proxy</code> (exfiltration HTTP POST vers un domaine récent), puis rebondit en interne dans <code>SecurityEvent</code> et <code>Sysmon</code>.</div>
      `),
      quiz('Pourquoi les journaux du proxy HTTP/HTTPS sont-ils indispensables en complément du pare-feu périmétrique ?',
        ["Parce que le pare-feu ne journalise que les flux refusés, jamais les connexions autorisées vers Internet", "Parce que le proxy déchiffre toujours TLS et conserve le contenu complet des fichiers envoyés", "Parce que le proxy apporte domaine, URL, méthode, User-Agent et utilisateur, là où le pare-feu ne voit qu'IP et port"],
        2,
        "Le pare-feu voit une IP et un port (443) ; le proxy ajoute la visibilité applicative : domaine nouvellement créé, méthode POST, User-Agent curl et compte authentifié. Un pare-feu bien configuré journalise aussi les flux autorisés : c'est un réglage, pas une limite. Le proxy ne déchiffre pas tout (exceptions santé, banque, épinglage de certificat) et ne stocke pas le contenu des fichiers, seulement des métadonnées."),
      say('Transporter syslog : UDP, TCP ou TLS', `
        <p>Un message syslog peut voyager de trois façons jusqu'au collecteur :</p>
        <div class="idgrid">
          <div><b>UDP 514</b><span>Le plus ancien. Aucun accusé de réception : en cas de pic, les messages se perdent sans bruit. Et tout passe en clair. Ancienne syntaxe rsyslog : <code>*.* @siem:514</code> (un seul <code>@</code>).</span></div>
          <div><b>TCP 514</b><span>Chaque segment est acquitté : plus de perte silencieuse, mais toujours en clair. Ancienne syntaxe : <code>*.* @@siem:514</code>.</span></div>
          <div><b>TCP 6514 + TLS</b><span>Le standard RFC 5425 : fiable, chiffré, et le collecteur vérifie le certificat du SIEM. Syntaxe moderne : <code>action(type="omfwd" … port="6514" protocol="tcp" StreamDriver="gtls")</code>.</span></div>
        </div>
      `),
      say('Structurer ses journaux Linux avec RFC 5424 et imjournal', `
        <p>Sous Ubuntu 24.04 et Debian 12, le module <code>imjournal</code> de rsyslog lit directement le journal structuré de systemd (avec conservation de la position via <code>StateFile</code>) pour éviter de perdre des lignes lors d'un redémarrage du collecteur.</p>
        <pre class="cfgx"><span class="cm"># Exemple de configuration TLS 6514 avec file tampon disque sur log01</span>
global(
  DefaultNetstreamDriver="gtls"
  DefaultNetstreamDriverCAFile="/etc/ssl/certs/aurora-siem-ca.crt"
)
*.* action(type="omfwd" target="siem.aurora-sport.fr" port="6514"
           protocol="tcp" StreamDriver="gtls" StreamDriverMode="1"
           queue.type="LinkedList" queue.filename="siem_fwd"
           action.resumeRetryCount="-1")</pre>
        <p>La combinaison <code>queue.type="LinkedList"</code> + <code>action.resumeRetryCount="-1"</code> garantit qu'en cas de maintenance ou de coupure réseau vers le point de collecte <code>siem.aurora-sport.fr</code>, <code>log01</code> met les événements en attente sur disque et les rejoue automatiquement sans en perdre un seul.</p>
      `),
      quiz('Avant de redémarrer rsyslog sur log01 après modification de /etc/rsyslog.d/10-tls-forward.conf, quelle commande évite de casser la collecte en production ?',
        ["rsyslogd -N1, qui valide la syntaxe et le chargement des modules sans toucher au service en cours", "systemctl reload rsyslog, qui relit la configuration et revient seul à l'ancienne en cas d'erreur", "journalctl -u rsyslog -f pendant le redémarrage, pour corriger l'erreur dès qu'elle apparaît"],
        0,
        "rsyslogd -N1 contrôle toute la configuration (niveau 1) sans arrêter le démon : on redémarre seulement quand elle est valide. systemctl reload ne fait aucun retour arrière automatique : une configuration invalide peut laisser rsyslog sans action de transfert. Suivre le journal pendant le redémarrage ne fait que constater la panne une fois la collecte coupée."),
      game('sort', 'Quelle source répond à quelle question ?', 'Classe chaque besoin d\'investigation dans la source de journaux la plus pertinente.', {
        cats: ['Linux (Syslog/journald)', 'Réseau (Pare-feu / Proxy)', 'Cloud (Entra ID / CloudTrail)'],
        items: [
          ['Détecter une connexion SSH en échec sur bastion', 0, 'sshd journalise dans authpriv / journald sur bastion.'],
          ['Repérer un upload POST de 48 Mo vers un domaine .xyz via curl', 1, 'Le proxy HTTP/HTTPS voit la méthode POST, le domaine, le User-Agent et le volume.'],
          ['Vérifier si un utilisateur s\'est connecté à Exchange Online sans MFA', 2, 'Entra ID SigninLogs enregistre le statut MFA, le pays et le client (IMAP4/Browser).'],
          ['Identifier qui a modifié une politique S3 en région eu-west-3', 2, 'AWS CloudTrail trace tous les appels API de contrôle IAM/S3.'],
          ['Diagnostiquer pourquoi le démon rsyslog refuse de démarrer sur log01', 0, 'journalctl -u rsyslog affiche la raison exacte de l\'échec du service.'],
          ['Repérer un flux sortant bloqué vers une IP C2 sur le port 443', 1, 'Le pare-feu fw01 journalise les sessions autorisées et bloquées avec octets et ports.'],
        ],
      }),
      game('diff', 'Repérer la directive rsyslog défaillante', 'Compare la configuration attendue par le point de collecte SIEM et celle déployée sur log01, puis clique sur la ligne qui bloque la collecte.', {
        heads: ['Attendu (Politique SIEM)', 'Actuel sur log01'],
        rounds: [
          {
            p: 'Fichier <code>/etc/rsyslog.d/10-tls-forward.conf</code>',
            f: [
              ['Driver TLS', 'DefaultNetstreamDriver="gtls"', 'DefaultNetstreamDriver="gtls"'],
              ['Certificat CA', 'aurora-siem-ca.crt', 'aurora-siem-ca.crt'],
              ['Protocole & port', 'protocol="tcp" port="6514"', 'UDP @siem.aurora-sport.fr:514'],
              ['File tampon', 'queue.type="LinkedList"', 'queue.type="LinkedList"'],
            ],
            a: 2,
            w: 'Le préfixe <code>@</code> et le port <code>514</code> envoient en UDP non chiffré, refusé par le point de collecte SIEM qui exige <code>TCP 6514 + gtls</code>.',
          },
        ],
      }),
      game('match', 'La trousse à outils du collecteur', 'Tu connais ces commandes depuis les cours Linux et PKI. Relie chacune au contrôle qu\'elle fait sur log01 pendant la mission 2.', {
        pairs: [
          ['journalctl -u rsyslog -n 10', 'Lire les 10 dernières lignes du journal du service rsyslog'],
          ['rsyslogd -N1', 'Valider la configuration sans arrêter le service'],
          ['logger -t aurora-test "Test"', 'Écrire un message de test dans le journal, comme le ferait un service'],
          ['openssl s_client -connect siem.aurora-sport.fr:6514', 'Mener une vraie poignée de main TLS et vérifier le certificat'],
          ['ss -tnp', 'Lister les connexions TCP et le processus qui les tient'],
        ],
      }),
      mission('siem-2', 'Mission 2 — Réparer le collecteur Linux (rsyslog TLS 6514)', 'Passe sur le terminal de log01 pour diagnostiquer rsyslog, activer le chiffrement TLS 6514/TCP et rétablir la collecte Linux.'),
      recap([
        'Sur Linux, journald stocke localement (journalctl) et rsyslog transfère vers le SIEM ; rsyslogd -N1 valide la config avant redémarrage.',
        'Le pare-feu donne les flux et volumes réseau, le proxy ajoute l\'URL, le User-Agent et l\'utilisateur.',
        'Entra ID (SigninLogs/AuditLogs) et AWS CloudTrail couvrent les identités SaaS et les appels API cloud.',
      ]),
    ],
    cards: [
      ['Quelle commande valide la syntaxe de rsyslog avant de redémarrer le service ?', 'rsyslogd -N1'],
      ['Quel port standard est utilisé pour Syslog chiffré en TLS (RFC 5425) ?', 'Le port TCP 6514 (à préférer au port UDP 514 en clair et sans garantie de livraison).'],
      ['Quelle table Entra ID permet de détecter une connexion sans MFA ou depuis un pays inhabituel ?', 'SigninLogs (complétée par AuditLogs pour les changements de configuration/rôles).'],
      ['Quel service AWS journalise tous les appels API de gestion (IAM, S3, EC2) ?', 'AWS CloudTrail.'],
      ['À quoi sert auditd sur un serveur Linux en complément de journald ?', 'À tracer les appels système sensibles (execve, modification de /etc/sudoers, accès fichiers critiques) pour la détection d\'intrusion.'],
      ['Comment se calcule la priorité d\'un message syslog ?', 'Priorité = facilité × 8 + gravité. Exemple : priorité 86 = authpriv (10) × 8 + info (6).'],
    ],
  },

  // =================================================================== c3 — Architecture de collecte et NTP
  {
    id: 'c3', name: 'Chapitre 3', title: 'Architecture de collecte et NTP', mins: 30,
    pitch: 'Choisir entre agents, WEF et syslog TLS, dimensionner les files tampon et garantir la synchronisation NTP.',
    learn: [
      'Comparer la collecte par agent dédié, Windows Event Forwarding (WEF) et Syslog TLS',
      'Mettre en place une file tampon (queue) sur les collecteurs pour ne pas perdre de journaux en cas de coupure',
      'Expliquer pourquoi une dérive NTP casse la corrélation SIEM et comment la corriger avec chrony',
    ],
    scenes: [
      say('Agents, WEF ou Syslog TLS : comment acheminer les journaux', `
        <p>Collecter 1 300 événements par seconde sans perte ni surcharge réseau impose une architecture adaptée à chaque famille de systèmes :</p>
        <ol class="must">
          <li><b>Windows Event Forwarding (WEF / WEC)</b> : natif Windows, sans agent tiers, basé sur WinRM/HTTPS et Kerberos. Les postes poussent leurs journaux vers un collecteur WEC selon des abonnements GPO.</li>
          <li><b>Agents dédiés</b> (Elastic Agent, Azure Monitor Agent, Splunk UF, Fluent Bit) : chiffrement TLS natif, filtrage local, mise en file tampon sur disque en cas de coupure réseau.</li>
          <li><b>Syslog TLS (TCP 6514)</b> : indispensable pour les équipements réseau (<code>fw01</code>), proxies et serveurs Linux. On bannit UDP 514 (paquets perdus silencieusement et données en clair).</li>
        </ol>
        <div class="idgrid">
          <div><b>TCP 6514 (Syslog TLS)</b><span>Flux chiffré RFC 5425 entre <code>log01</code>, <code>fw01</code>, <code>proxy01</code> et le point de collecte SIEM.</span></div>
          <div><b>TCP 5986 (WinRM HTTPS)</b><span>Transport authentifié Kerberos des abonnements WEF Windows (AD et Sysmon).</span></div>
          <div><b>UDP 123 (NTP)</b><span>Synchronisation horaire chrony/w32tm vers <code>ntp1.aurora.local</code> et <code>ntp2.aurora.local</code>.</span></div>
          <div><b>TCP 443 (API HTTPS)</b><span>Collecte cloud Entra ID (Graph / Event Hub) et AWS CloudTrail (S3 + SQS).</span></div>
        </div>
      `),
      quiz('Pourquoi une dérive d\'horloge de +47 secondes sur le collecteur log01 est-elle critique pour un SOC ?',
        ["Parce que la session TLS 6514 est refusée dès que les horloges des deux extrémités divergent de plus de 30 secondes", "Parce que la corrélation multi-sources et la chronologie d'incident deviennent fausses : un effet peut apparaître avant sa cause", "Parce que Kerberos rejette tous les journaux transférés par un serveur dont l'horloge a dérivé"],
        1,
        "Si log01 a 47 secondes d'avance sur SRV-AD01, une règle à fenêtre courte rate l'enchaînement et la frise d'enquête s'inverse. TLS ne compare pas les horloges à la seconde : il vérifie surtout les dates de validité du certificat, ce qu'une dérive de 47 s ne remet pas en cause. La tolérance Kerberos (5 minutes) concerne l'authentification des comptes, pas l'acceptation de journaux Syslog.", { try: true }),
      say('NTP et UTC : la discipline du temps en SIEM', `
        <p>Deux règles d'or régissent le temps dans tout SIEM professionnel :</p>
        <ul>
          <li><b>Toujours stocker en UTC</b> (ISO 8601, suffixe <code>Z</code>) : jamais d'ambiguïté lors du passage heure d'hiver / heure d'été ni sur des filiales à l'étranger. L'interface web convertit à l'affichage.</li>
          <li><b>Synchroniser chaque serveur et équipement réseau sur les mêmes serveurs NTP internes</b> (<code>ntp1.aurora.local</code>, <code>ntp2.aurora.local</code>) via <b>chrony</b> sur Linux et <code>w32tm</code> sur Active Directory.</li>
        </ul>
        <pre class="cfgx"><span class="cm"># Vérifier et corriger la dérive sur log01</span>
chronyc tracking      <span class="cm"># affiche l'écart (System time) et le stratum</span>
chronyc sources       <span class="cm"># liste les serveurs NTP actifs (^*)</span>
chronyc makestep      <span class="cm"># force le recalage immédiat si la dérive est importante</span></pre>
        <div class="duo">
          <div><h4>Hiérarchie Stratum NTP</h4><p>Stratum 1 (horloge atomique/GPS) &rarr; Stratum 2 (<code>ntp1.aurora.local</code>) &rarr; Stratum 3 (<code>log01</code>, <code>web01</code>, <code>SRV-AD01</code>). Un écart &lt; 10 ms garantit une corrélation fiable.</p></div>
          <div><h4>Active Directory (PDC Emulator)</h4><p>Sur Windows, tous les postes se synchronisent sur le domaine AD, et le contrôleur PDC Emulator (<code>SRV-AD01</code>) se synchronise sur la même source NTP que Linux.</p></div>
        </div>
      `),
      say('Architecture à étages : collecteurs de proximité et haute disponibilité', `
        <p>Au-delà de quelques centaines de serveurs, on ne fait pas pointer chaque machine directement vers le cœur SIEM : on place des <b>collecteurs intermédiaires</b> (comme <code>log01</code> et un pair <code>log02</code>) qui agrègent, chiffrent, tamponnent sur disque et soulagent le lien WAN.</p>
        <div class="idgrid">
          <div><b>Collecteur primaire (log01)</b><span>Reçoit Syslog interne, vérifie la synchro NTP et ouvre un tunnel TLS 6514 unique vers le point de collecte SIEM.</span></div>
          <div><b>Collecteur secondaire (log02)</b><span>Prend le relais automatiquement (VIP / DNS round-robin) si <code>log01</code> redémarre pour maintenance noyau.</span></div>
          <div><b>WEC Windows</b><span>Agrège les abonnements WEF (WinRM HTTPS 5986) de <code>SRV-AD01</code>, <code>SRV-FICHIERS01</code> et des postes.</span></div>
        </div>
      `),
      game('match', 'Choisir le bon mécanisme de collecte', 'Associe chaque besoin d\'architecture Aurora au mécanisme de collecte adapté.', {
        pairs: [
          ['Collecter 300 postes Windows sans installer d\'agent tiers', 'WEF (Windows Event Forwarding via WinRM)'],
          ['Transférer les journaux d\'un pare-feu PAN-OS de façon chiffrée et fiable', 'Syslog sur TCP 6514 avec TLS (RFC 5425)'],
          ['Ne perdre aucun événement lors d\'une coupure réseau vers le SIEM', 'File tampon disque (LinkedList / disk-assisted queue)'],
          ['Maintenir un écart d\'horloge < 5 ms sur log01', 'Démon chronyd pointant vers ntp1.aurora.local'],
        ],
      }),
      game('exchange', 'Cheminement d\'un événement Syslog TLS (RFC 5425)', 'Suis étape par étape l\'établissement de la session chiffrée entre log01 et le point de collecte SIEM.', {
        names: ['log01 (rsyslog)', 'siem.aurora-sport.fr (:6514)'],
        steps: [
          { from: 0, label: 'TCP SYN → :6514', detail: 'Connexion TCP fiable', text: 'Contrairement à UDP 514, TCP garantit l\'acquittement de chaque segment.' },
          { from: 1, label: 'ServerHello + Certificat SIEM', detail: 'TLS 1.3', text: 'Le SIEM présente son certificat signé par la CA interne Aurora.' },
          { from: 0, label: 'Vérification CA (x509/name)', detail: 'aurora-siem-ca.crt', text: 'rsyslog vérifie la chaîne de confiance avant d\'envoyer le moindre journal.' },
          { from: 0, label: 'Flux RFC 5424 chiffré', detail: 'File LinkedList active', text: 'Les événements partent chiffrés ; en cas de coupure, ils sont mis en file tampon sur disque.' },
        ],
      }),
      quiz('Depuis le terminal de log01, comment vérifier que la chaîne TLS 6514 vers le point de collecte SIEM est valide et que la session TCP est bien établie ?',
        ["ping siem.aurora-sport.fr, puis telnet sur le port 514 pour vérifier que le flux passe", "nc -zv siem.aurora-sport.fr 6514, qui prouve à la fois l'ouverture du port et la validité du certificat", "openssl s_client -connect siem.aurora-sport.fr:6514 -CAfile …, puis ss (ou tcpdump sur le port 6514)"],
        2,
        "openssl s_client mène la vraie poignée de main TLS et vérifie la chaîne de certification (Verify return code: 0), puis ss ou tcpdump confirment la session TCP 6514 établie. ping teste ICMP et le port 514 est justement celui qu'on abandonne. nc -zv prouve qu'un port TCP répond, mais il ne négocie pas TLS et ne valide aucun certificat."),
      say('Le connecteur de données : la porte d\'entrée', `
        <p>Arrivé dans Microsoft Sentinel, chaque flux passe par un <b>connecteur de données</b>, un par famille de sources. Le pare-feu <code>fw01</code> parle <b>CEF</b> (<em>Common Event Format</em>, un format texte <code>clé=valeur</code> très répandu chez les pare-feu) : il entre par le connecteur <b>Common Event Format (CEF) via AMA</b>, AMA étant l'Azure Monitor Agent installé sur <code>log01</code>.</p>
        <p>Tous sont listés dans <b>Microsoft Sentinel &gt; Configuration &gt; Connecteurs de données</b>, avec leur état : un connecteur en erreur signale une source devenue muette.</p>
      `),
      explore('siem-3', 'siem', 'Faire le tour des connecteurs', 'Ouvre <b>Microsoft Sentinel &gt; Configuration &gt; Connecteurs de données</b> et repère le connecteur <b>Common Event Format (CEF) via AMA</b> qui reçoit <code>fw01</code>.', {
        t: 'Ouvrir la page Connecteurs de données',
        c: L => L.ui && L.ui.route === 'sources',
      }),
      say('Analyser, puis normaliser', `
        <p>Le même attaquant s'appelle <code>src=185.220.101.47</code> chez <code>fw01</code> et <code>IpAddress</code> dans un 4625. Deux traitements rendent ces journaux comparables :</p>
        <ol class="must">
          <li><b>Analyse</b> (<em>parsing</em>) : découper la ligne brute en champs.</li>
          <li><b>Normalisation</b> : renommer ces champs dans un vocabulaire commun, ici <b>ECS</b> (<em>Elastic Common Schema</em>) : <code>src</code> et <code>IpAddress</code> deviennent tous deux <code>source.ip</code>.</li>
        </ol>
        <p>L'outil qui fait les deux s'appelle un <b>analyseur</b>. Chez Aurora, la fonction KQL <code>AllEvents</code> réunit toutes les sources normalisées ; le champ <code>event.dataset</code> rappelle la source d'origine. Le chapitre 4 approfondit.</p>
      `),
      game('match', 'Du flux brut au champ commun', 'Associe chaque notion à son rôle dans la chaîne de collecte d\'Aurora.', {
        pairs: [
          ['Connecteur de données', 'Fait entrer une famille de sources dans Microsoft Sentinel'],
          ['Analyse (parsing)', 'Découpe une ligne brute en champs'],
          ['Normalisation ECS', 'Renomme src ou IpAddress en source.ip'],
          ['AllEvents', 'Interroge d\'un coup toutes les sources normalisées'],
          ['event.dataset', 'Indique la source d\'origine d\'un événement normalisé'],
        ],
      }),
      mission('siem-3', 'Mission 3 — Synchronisation NTP et normalisation ECS', 'Corrige la dérive NTP sur log01 avec chrony, puis déploie l\'analyseur ECS du pare-feu fw01 dans Microsoft Sentinel.'),
      recap([
        'WEF (Windows natif), agents (buffer + filtrage) et Syslog TLS 6514 (réseau/Linux) couvrent l\'ensemble du parc.',
        'Éviter Syslog UDP 514 : ni chiffré, ni fiable en cas de pic de trafic.',
        'Tous les équipements doivent être synchronisés via NTP (chrony / w32tm) et journaliser en UTC.',
      ]),
    ],
    cards: [
      ['Pourquoi faut-il bannir Syslog UDP 514 au profit de TCP 6514 TLS ?', 'UDP 514 transmet en clair et perd silencieusement des paquets en cas de congestion ; TCP 6514 TLS garantit confidentialité, intégrité et acquittement.'],
      ['Qu\'est-ce que WEF (Windows Event Forwarding) ?', 'Un mécanisme natif Windows (WinRM/HTTPS) permettant aux postes d\'envoyer leurs journaux vers un collecteur WEC sans agent tiers.'],
      ['Dans quel fuseau horaire un SIEM doit-il stocker les horodatages ?', 'Toujours en UTC (format ISO 8601), afin d\'éviter toute ambiguïté lors des changements d\'heure ou entre sites internationaux.'],
      ['Quelle commande Linux vérifie la dérive d\'horloge gérée par chrony ?', 'chronyc tracking (et chronyc sources pour voir les serveurs NTP utilisés).'],
      ['À quoi sert une file tampon disque (disk-assisted queue) sur un collecteur rsyslog ?', 'À stocker temporairement les événements sur disque si le SIEM est injoignable, puis à les rejouer sans perte dès le retour du réseau.'],
      ['Quel protocole et quel port sécurisé utilise Windows Event Forwarding (WEF) ?', 'WinRM sur HTTPS (TCP 5986) avec authentification Kerberos dans le domaine Active Directory.'],
    ],
  },

  // =================================================================== c4 — Normalisation : ECS et OCSF
  {
    id: 'c4', name: 'Chapitre 4', title: 'Normalisation : ECS et OCSF', mins: 18,
    pitch: 'Unifier des champs hétérogènes grâce aux schémas ECS et OCSF pour écrire des règles portables.',
    learn: [
      'Expliquer pourquoi la normalisation est indispensable avant la corrélation multi-sources',
      'Connaître les champs clés d\'ECS (Elastic Common Schema) et la structure d\'OCSF',
      'Inspecter la transformation d\'un événement brut en événement normalisé dans Microsoft Sentinel',
    ],
    scenes: [
      say('La tour de Babel des journaux', `
        <p>Dans nos 7 sources Aurora, le même concept — l'adresse IP de l'utilisateur — porte 5 noms différents : <code>IpAddress</code> dans Windows, <code>src</code> dans PAN-OS, <code>c-ip</code> dans Squid, <code>IPAddress</code> dans Entra ID et <code>sourceIPAddress</code> dans AWS CloudTrail.</p>
        <p>Sans normalisation, chaque règle de détection et chaque requête de chasse doit être réécrite pour chaque constructeur. Tu l'as entrevu au chapitre 3 : la <b>normalisation</b> fait correspondre ces champs propriétaires à un vocabulaire commun dès l'ingestion. Voyons les standards et la mécanique.</p>
      `),
      say('ECS et OCSF : les deux grands standards de 2026', `
        <div class="duo">
          <div>
            <h4>ECS (Elastic Common Schema)</h4>
            <p>Nomenclature par points très répandue : <code>@timestamp</code>, <code>source.ip</code>, <code>user.name</code>, <code>host.name</code>, <code>event.outcome</code>, <code>process.command_line</code>, <code>url.domain</code>. Fusionné avec les conventions sémantiques OpenTelemetry.</p>
          </div>
          <div>
            <h4>OCSF (Open Cybersecurity Schema Framework)</h4>
            <p>Standard ouvert porté par AWS, Splunk, CrowdStrike et Palo Alto : classe les événements par <code>class_uid</code> (ex. <code>3002 Authentication</code>, <code>4001 Network Activity</code>) et objets imbriqués (<code>actor</code>, <code>src_endpoint</code>).</p>
          </div>
        </div>
        <div class="tip">Chez Aurora, la fonction d'espace de travail <code>AllEvents</code> expose tous les journaux normalisés en ECS. Microsoft Sentinel fournit son propre schéma commun, <b>ASIM</b> (fonctions <code>_Im_Authentication</code>, <code>_Im_NetworkSession</code>…) : même principe, autre nomenclature.</div>
        <pre class="cfgx"><span class="cm"># Exemple : une même requête KQL sur AllEvents couvre AD, Entra ID, fw01 et proxy01</span>
<span class="ok">AllEvents</span>
| where source.ip == "185.220.101.47" or user.name == "t.durand"
| project @timestamp, event.dataset, event.action, event.outcome, host.name</pre>
      `),
      game('ecsmap', 'Normaliser vers ECS', 'Associe chaque champ brut issu d\'une source Aurora au champ ECS correspondant.'),
      say('Parsing : Regex, Grok, JSON et CEF/LEEF', `
        <p>Comment le SIEM extrait-il les champs d'une ligne brute avant de la normaliser en ECS ou OCSF ? Selon le format de la source :</p>
        <ul>
          <li><b>JSON natif</b> (Entra ID, AWS CloudTrail, Fluent Bit) : idéal, zéro ambiguïté, coût CPU minimal.</li>
          <li><b>CEF / LEEF</b> (ArcSight / QRadar, utilisés par de nombreux pare-feu et proxies) : paires <code>clé=valeur</code> semi-structurées.</li>
          <li><b>Grok / Regex</b> (Syslog texte libre) : indispensable pour les vieux démons, mais fragile lors des mises à jour logicielles qui changent un espace ou un mot.</li>
        </ul>
        <pre class="cfgx"><span class="cm"># Même événement réseau vu en Syslog brut, CEF et JSON ECS</span>
Syslog : Nov 18 16:16:02 fw01 TRAFFIC allow 10.10.30.42 -&gt; 91.214.124.88:443 48240000B
CEF    : CEF:0|PaloAlto|PAN-OS|11.1|TRAFFIC|allow|src=10.10.30.42 dst=91.214.124.88 dpt=443 out=48240000
ECS    : {"@timestamp":"2026-11-18T16:16:02Z","source.ip":"10.10.30.42","destination.ip":"91.214.124.88","network.bytes":48240000}</pre>
      `),
      explore('siem-3', 'siem', 'Normaliser le pare-feu en ECS', 'Ouvre <b>Microsoft Sentinel &gt; Configuration &gt; Connecteurs de données</b>, sélectionne <b>Common Event Format (CEF) via AMA</b> et clique sur <b>Déployer l\'analyseur ECS</b>.', {
        t: 'Déployer l\'analyseur ECS du connecteur CEF (fw01)',
        c: L => !!(L.sources.find(s => s.id === 'src-fw') || {}).ecs,
      }),
      quiz('Quel est le principal bénéfice d\'une normalisation ECS/OCSF lors d\'un changement de pare-feu (ex. migration de constructeur) ?',
        ["Les règles, classeurs et requêtes écrits sur les champs normalisés continuent de fonctionner : seul l'analyseur change", "Le volume ingéré baisse fortement, car l'analyseur ne conserve que les champs prévus par le schéma commun", "Les journaux bruts du constructeur n'ont plus besoin d'être conservés pour les enquêtes et la conformité"],
        0,
        "La normalisation découple la détection du format du constructeur : lors d'une migration, on réécrit l'analyseur, pas les règles. Un analyseur de requête (comme AllEvents ou les fonctions ASIM) s'applique à la lecture : il ne réduit pas ce qui est ingéré et facturé. Les journaux bruts restent la preuve de référence : un analyseur peut perdre un champ utile, et l'enquête ou le juge demanderont l'original."),
      recap([
        'La normalisation traduit des champs propriétaires hétérogènes vers un vocabulaire unique dès l\'ingestion.',
        'ECS (champs plats à points : source.ip, user.name) et OCSF (classes typées : class_uid 3002) sont les deux références 2026.',
        'Une vue unifiée comme AllEvents permet de chasser une IP ou un utilisateur sur tout le SI en une seule requête.',
      ]),
    ],
    cards: [
      ['Quel problème résout la normalisation dans un SIEM ?', 'Elle unifie des noms de champs différents selon les éditeurs (IpAddress, src, sourceIPAddress → source.ip) pour permettre la corrélation transversale.'],
      ['Quels sont les deux grands schémas de normalisation de journaux en 2026 ?', 'ECS (Elastic Common Schema / OpenTelemetry) et OCSF (Open Cybersecurity Schema Framework).'],
      ['Comment s\'écrivent l\'IP source et l\'utilisateur en ECS ?', 'source.ip et user.name (avec @timestamp pour l\'horodatage UTC et event.outcome pour success/failure).'],
      ['Quelle est la particularité d\'OCSF par rapport à ECS ?', 'OCSF organise les événements en classes numériques typées (ex. class_uid 3002 pour Authentication) et objets structurés.'],
      ['Pourquoi préfère-t-on ingérer des journaux au format JSON natif plutôt qu\'en texte libre parsé par Regex ?', 'Le JSON évite les parseurs fragiles (Grok/Regex) qui cassent lors des mises à jour logicielles et consomme beaucoup moins de CPU à l\'ingestion.'],
    ],
  },

  // =================================================================== c5 — Interroger en KQL (et équivalents SPL/Lucene)
  {
    id: 'c5', name: 'Chapitre 5', title: 'Interroger en KQL (et équivalents SPL/Lucene)', mins: 26,
    pitch: 'Maîtriser la pensée pipeline (where, project, summarize, bin, join) et savoir transposer en Splunk SPL ou Lucene.',
    learn: [
      'Écrire des requêtes KQL efficaces : filtrer tôt (where), projeter (project), agréger (summarize) et trier (sort)',
      'Utiliser bin() pour les histogrammes temporels et join pour corréler deux tables',
      'Transposer une requête KQL vers Splunk SPL ou Elastic Lucene/ES|QL',
    ],
    scenes: [
      say('La logique pipeline de KQL', `
        <p><b>KQL</b> (<em>Kusto Query Language</em>, utilisé par Microsoft Sentinel et Defender) se lit de haut en bas comme un pipeline Unix : on part d'une table, puis chaque symbole <code>|</code> transforme le flux de lignes.</p>
        <pre class="cfgx"><span class="ok">SecurityEvent</span>
| <span class="ch">where</span> EventID == 4625                          <span class="cm">// 1. Filtrer le plus tôt possible</span>
| <span class="ch">summarize</span> essais = count(), cibles = dcount(User) by SourceIP
| <span class="ch">where</span> cibles >= 5                              <span class="cm">// 2. Filtrer après agrégation</span>
| <span class="ch">sort by</span> essais desc                            <span class="cm">// 3. Classer les suspects en tête</span></pre>
        <div class="tip">Toujours placer le filtre temporel et les clauses <code>where</code> sélectives en tout début de pipeline : cela évite de scanner des millions de lignes inutiles. Pour un simple aperçu d'une table, <code>| take 20</code> renvoie 20 lignes quelconques.</div>
      `),
      say('Fenêtres de temps : ago() et bin()', `
        <p>Une enquête porte toujours sur une période. Deux fonctions la découpent :</p>
        <pre class="cfgx"><span class="ok">SecurityEvent</span>
| <span class="ch">where</span> TimeGenerated > ago(24h)        <span class="cm">// seulement les dernières 24 h</span>
| <span class="ch">where</span> EventID == 4625
| <span class="ch">summarize</span> echecs = count() <span class="ch">by bin</span>(TimeGenerated, 1h)</pre>
        <p><code>ago(24h)</code> veut dire « il y a 24 heures ». <code>bin(TimeGenerated, 1h)</code> arrondit chaque horodatage à l'heure : on obtient une ligne par heure, prête à tracer une courbe. Le pic de 11 h saute aux yeux. Sur <code>AllEvents</code>, l'horodatage normalisé s'appelle <code>@timestamp</code>.</p>
      `),
      explore('siem-1', 'siem', 'Tracer un histogramme avec bin()', 'Dans <b>Repérage avancé</b>, lance une requête utilisant <code>bin(@timestamp, 1h)</code> sur <code>AllEvents</code>, puis ouvre l\'onglet <b>Graphique</b> des résultats.', {
        t: 'Exécuter une requête KQL contenant summarize et bin()',
        c: (L, api) => api.ev(L, 'kql', e => /summarize/i.test(e.query) && /bin\(/i.test(e.query)),
      }),
      say('Croiser deux tables avec join', `
        <p>Thomas Durand (<code>t.durand</code>) s'est connecté depuis la Roumanie dans <code>SigninLogs</code> ; le proxy a vu un envoi de 48 Mo dans <code>Proxy</code>. Pour les mettre côte à côte :</p>
        <pre class="cfgx"><span class="ok">SigninLogs</span>
| <span class="ch">where</span> RiskLevel == "high"
| <span class="ch">join kind=inner</span> (Proxy | <span class="ch">where</span> BytesOut > 10000000) <span class="ch">on</span> User</pre>
        <p><code>join … on User</code> colle à chaque connexion les lignes du proxy qui portent le même <code>User</code>. <code>kind=inner</code> ne garde que les utilisateurs présents des deux côtés : ceux qui cumulent connexion à risque et gros envoi.</p>
      `),
      game('kqlbuild', 'Construire un pipeline KQL', 'Assemble les opérateurs KQL dans le bon ordre pour répondre à chaque question d\'investigation.'),
      say('Équivalents KQL, Splunk SPL et Elastic (Lucene / ES|QL)', `
        <p>Les syntaxes changent d'un éditeur à l'autre, mais les 5 verbes fondamentaux sont identiques partout :</p>
        <div class="idgrid">
          <div><b>Filtrer</b><span>KQL : <code>where EventID == 4625</code> · SPL : <code>search EventID=4625</code> · Lucene : <code>event.code:4625</code></span></div>
          <div><b>Agréger</b><span>KQL : <code>summarize count() by SourceIP</code> · SPL : <code>stats count by src_ip</code></span></div>
          <div><b>Tranches de temps</b><span>KQL : <code>bin(TimeGenerated, 1h)</code> · SPL : <code>timechart span=1h count</code></span></div>
          <div><b>Corréler</b><span>KQL : <code>join kind=inner (...) on User</code> · SPL : <code>join User [...]</code></span></div>
          <div><b>Choisir des colonnes</b><span>KQL : <code>project TimeGenerated, User</code> · SPL : <code>table TimeGenerated, User</code></span></div>
          <div><b>Limiter le nombre de lignes</b><span>KQL : <code>take 20</code> · SPL : <code>head 20</code></span></div>
        </div>
      `),
      game('match', 'Traduire KQL vers Splunk SPL', 'Associe chaque opérateur KQL à son équivalent exact dans Splunk SPL.', {
        pairs: [
          ['where EventID == 4625', 'search EventID=4625'],
          ['summarize count() by SourceIP', 'stats count by SourceIP'],
          ['project TimeGenerated, User, Host', 'table TimeGenerated, User, Host'],
          ['take 20', 'head 20'],
        ],
      }),
      say('Pièges courants en KQL : casse, types et valeurs nulles', `
        <p>Trois erreurs reviennent souvent lors des premières chasses KQL : confondre <code>==</code> (sensible à la casse) et <code>=~</code> (insensible à la casse), oublier que <code>contains</code> est plus coûteux que <code>has</code> sur les mots entiers, et comparer une chaîne avec un entier sans conversion.</p>
        <pre class="cfgx"><span class="cm"># Bonnes pratiques de performance sur un grand volume de journaux</span>
<span class="ok">SecurityEvent</span>
| where TimeGenerated > ago(24h)                  <span class="cm">// 1. Borne temporelle en premier</span>
| where EventID in (4625, 4769, 7045, 1102)   <span class="cm">// 2. Filtre exact sur entier</span>
| where CommandLine has "EncodedCommand"      <span class="cm">// 3. has (indexé) avant contains</span>
| summarize total = count() by User, Host     <span class="cm">// 4. Agrégation en fin de pipeline</span></pre>
        <p>Sur un SIEM en production ingérant 150 Go par jour, placer le filtre temporel et les égalités exactes en tête divise le temps d'exécution d'une requête par dix.</p>
      `),
      quiz('En KQL, quelle est la différence entre count() et dcount(User) dans un summarize by SourceIP ?',
        ["count() compte les utilisateurs différents, dcount(User) le nombre total d'échecs enregistrés pour chaque IP", "count() compte toutes les lignes du groupe, dcount(User) le nombre de comptes distincts visés par chaque IP", "dcount(User) donne un résultat exact, alors que count() n'est qu'une estimation par échantillonnage"],
        1,
        "count() renvoie le volume brut (50 échecs peuvent viser un seul compte) ; dcount(User) révèle combien de comptes différents ont été ciblés, signature d'un password spray. Inverser les deux fonctions fait conclure à l'envers. Et c'est dcount() qui est une estimation (algorithme HyperLogLog, très précis mais approché) ; count() est exact."),
      quiz('Dans un pipeline KQL sur plusieurs millions d\'événements, quelle pratique évite d\'épuiser le moteur de requête ?',
        ["Faire d'abord le join entre toutes les tables concernées, puis filtrer le résultat une seule fois à la fin", "Remplacer les == et has par contains, plus tolérant aux variations de casse et donc plus rapide", "Placer le filtre de temps et les where les plus sélectifs au début, avant summarize et join"],
        2,
        "Filtrer tôt réduit le nombre de lignes transmises à summarize et join : c'est le premier réflexe de performance en KQL. Joindre avant de filtrer multiplie les lignes à traiter et provoque des dépassements de délai. contains cherche une sous-chaîne sans profiter de l'index de termes : has et == sont bien plus rapides ; la casse se gère avec =~ ou has, déjà insensible."),
      recap([
        'Un pipeline KQL suit l\'ordre optimal : Table → where (filtre tôt) → summarize / join → sort / project.',
        'dcount() compte les valeurs distinctes et bin() découpe le temps en intervalles réguliers.',
        'La logique pipeline se transpose directement en Splunk SPL (stats, timechart) et Elastic ES|QL.',
      ]),
    ],
    cards: [
      ['Quelle règle de performance s\'applique à tout pipeline KQL ou SPL ?', 'Filtrer le plus tôt possible (plage de temps + where sélectifs) avant d\'agréger (summarize) ou de joindre (join).'],
      ['À quoi sert la fonction dcount(colonne) dans summarize ?', 'Elle compte le nombre de valeurs distinctes d\'une colonne dans chaque groupe (ex. nombre d\'utilisateurs ciblés par une même IP).'],
      ['À quoi sert la fonction bin(TimeGenerated, 1h) en KQL ?', 'À arrondir chaque horodatage à la tranche d\'une heure pour agréger et tracer des courbes de volume temporelles.'],
      ['Quel est l\'équivalent Splunk SPL de l\'opérateur KQL summarize count() by SourceIP ?', 'stats count by SourceIP'],
      ['Quel opérateur KQL sélectionne uniquement les colonnes utiles à afficher ?', 'project (équivalent de table en Splunk SPL).'],
      ['Pourquoi préférer l\'opérateur KQL has à contains lors d\'une recherche sur un mot entier ?', 'Parce que has exploite l\'index de termes entiers et s\'exécute beaucoup plus vite que contains qui scanne chaque sous-chaîne.'],
    ],
  },

  // =================================================================== c6 — Détection, corrélation et règles Sigma
  {
    id: 'c6', name: 'Chapitre 6', title: 'Détection, corrélation et règles Sigma', mins: 32,
    pitch: 'Passer de la chasse ponctuelle à la détection continue grâce aux règles planifiées, à la corrélation et au format ouvert Sigma.',
    learn: [
      'Distinguer détection atomique (1 événement), détection par seuil (agrégation) et corrélation multi-étapes',
      'Lire et écrire une règle Sigma YAML (logsource, detection, selection, condition, level)',
      'Convertir une règle Sigma vers KQL et la tester avant mise en production',
    ],
    scenes: [
      say('Les trois niveaux de règles de détection', `
        <p>Une règle SIEM exécute automatiquement une requête à intervalle régulier (toutes les 5 ou 15 minutes) et ouvre une alerte dès que le résultat est non vide. On distingue trois familles :</p>
        <ol class="must">
          <li><b>Règle atomique</b> : un seul événement suffit (ex. <code>EventID == 1102</code> effacement de journal, ou <code>Sysmon ID 1</code> avec <code>-EncodedCommand</code>).</li>
          <li><b>Règle à seuil (agrégation)</b> : compte ou <code>dcount</code> sur une fenêtre glissante (ex. &ge; 5 comptes distincts en échec 4625 depuis une même IP en 15 min).</li>
          <li><b>Règle de corrélation</b> : enchaînement de plusieurs signaux (ex. échecs multiples suivis d'un succès sur le même compte, ou connexion Entra à risque suivie d'un gros upload proxy).</li>
        </ol>
      `),
      say('Sigma : écrire une règle une fois, la déployer partout', `
        <p><b>Sigma</b> est le format ouvert YAML (comme YARA pour les fichiers ou Suricata pour le réseau) qui décrit une détection de manière indépendante du SIEM. Un convertisseur (<code>sigma-cli</code> / <code>pySigma</code>) la traduit ensuite en KQL, Splunk SPL ou Elastic Lucene.</p>
        <pre class="cfgx"><span class="ok">title:</span> Kerberoasting RC4-HMAC (EventID 4769)
<span class="ok">logsource:</span>
  product: windows
  service: security
<span class="ok">detection:</span>
  selection:
    EventID: 4769
    TicketEncryption: 0x17
  filter_machine:
    ServiceName|endswith: '$'
  condition: selection and not filter_machine
<span class="ok">level:</span> high</pre>
        <p>Remarque le modificateur <code>|endswith</code> et la condition <code>selection and not filter_machine</code> : en deux lignes YAML, la règle exclut les comptes machines légitimes tout en restant 100 % portable entre Microsoft Sentinel, Splunk et Elastic.</p>
      `),
      quiz('Quel est l\'avantage majeur du format Sigma pour une équipe SOC ?',
        ["Écrire des détections indépendantes de l'éditeur, versionnées dans Git, puis les convertir en KQL, SPL ou Lucene", "Exécuter les détections directement sur les postes, sans passer par la collecte ni par le SIEM", "Remplacer KQL : Microsoft Sentinel exécute nativement le YAML Sigma, sans étape de conversion"],
        0,
        "Sigma est un format pivot : la règle se versionne dans Git, se relit en revue de code, puis se convertit (pySigma, sigma convert) vers le langage du SIEM. Sigma ne s'exécute pas sur les postes : c'est le rôle des règles EDR ou YARA. Microsoft Sentinel n'exécute que du KQL : la règle Sigma doit être convertie avant de devenir une règle d'analyse."),
      say('Cycle de vie d\'une règle : Detection-as-Code', `
        <p>Les équipes SOC matures gèrent leurs règles Sigma et KQL dans un dépôt <b>Git</b> : revue par les pairs (pull request), tests automatisés sur des jeux d'événements rejoués (comme nos événements Aurora), déploiement continu et suivi du taux de faux positifs.</p>
        <div class="idgrid">
          <div><b>Précision</b><span>Part de vrais positifs parmi toutes les alertes levées : <code>TP / (TP + FP)</code>. Une précision basse crée la fatigue d'alerte.</span></div>
          <div><b>Rappel (Recall)</b><span>Part d'attaques réelles effectivement détectées : <code>TP / (TP + FN)</code>. Un rappel bas signifie des angles morts.</span></div>
          <div><b>Score F1</b><span>Moyenne harmonique entre précision et rappel : permet de comparer objectivement deux versions d'une règle Sigma.</span></div>
        </div>
      `),
      game('match', 'Anatomie d\'une règle Sigma', 'Associe chaque section d\'une règle Sigma YAML à son rôle exact.', {
        pairs: [
          ['logsource (product / service)', 'Indique sur quelle source de journaux la règle s\'applique'],
          ['detection.selection', 'Définit les critères positifs à faire correspondre'],
          ['detection.filter', 'Exclut les cas légitimes connus (réduction des faux positifs)'],
          ['detection.condition', 'Combine selection et filter (ex. selection and not filter)'],
        ],
      }),
      say('Règle planifiée ou règle NRT ?', `
        <p>Dans Microsoft Sentinel, la version KQL d'une règle Sigma devient une <b>règle d'analyse</b>, créée dans <b>Configuration &gt; Analytique</b>, onglet <b>Modèles de règle</b> (règles prêtes à l'emploi) ou bouton <b>Créer</b>. Deux types :</p>
        <div class="duo">
          <div><h4>Règle de requête planifiée</h4><p>Sa requête tourne à intervalle régulier, par exemple toutes les 5 minutes. C'est le cas général : seuils, <code>dcount</code>, <code>join</code>.</p></div>
          <div><h4>Règle NRT (quasi temps réel)</h4><p>Exécutée chaque minute, pour les signaux atomiques urgents comme un 1102 sur <code>SRV-AD01</code>.</p></div>
        </div>
      `),
      explore('siem-4', 'siem', 'Ouvrir l\'assistant de règle', 'Ouvre <b>Microsoft Sentinel &gt; Configuration &gt; Analytique</b>, clique sur <b>Créer</b> puis <b>Règle de requête planifiée</b>. Parcours les étapes <b>Général</b> et <b>Définir la logique de la règle</b> sans enregistrer.', {
        t: 'Ouvrir l\'assistant de création de règle planifiée',
        c: L => !!(L.ui && /^rule\//.test(String(L.ui.route || ''))),
      }),
      say('Fréquence, période, seuil : les réglages d\'une règle', `
        <p>À l'étape <b>Définir la logique de la règle</b>, trois réglages fixent ce que la règle voit :</p>
        <ul>
          <li><b>Exécuter la requête toutes les</b> : la fréquence (5 minutes).</li>
          <li><b>Rechercher les données à partir des dernières</b> : la fenêtre de temps examinée à chaque passage (15 minutes). Fenêtre plus longue que la fréquence : un spray lent n'échappe pas au découpage.</li>
          <li><b>Seuil d'alerte</b> : l'alerte naît quand le nombre de résultats <b>est supérieur à</b> 0, puisque le comptage (<code>dcount(User) >= 5</code>) est déjà dans la requête.</li>
        </ul>
        <p>Plus loin, la <b>suppression</b> peut arrêter la règle quelques heures après une alerte : pratique contre les doublons, dangereux contre une vraie attaque.</p>
      `),
      game('pick', 'Régler la bonne règle', 'Choisis le réglage adapté à chaque détection d\'Aurora.', {
        rounds: [
          { p: 'Effacement du journal Security (1102) sur <code>SRV-AD01</code> : on veut l\'alerte le plus vite possible.', o: ['Règle planifiée toutes les 24 heures sur les dernières 24 heures', 'Règle NRT, exécutée chaque minute', 'Règle planifiée avec une suppression de 24 heures'], a: 1, w: 'Un signal atomique critique mérite une règle NRT. Une règle quotidienne laisse l\'attaquant agir un jour entier, et une suppression de 24 h masquerait un second effacement.' },
          { p: 'Pulvérisation : 5 comptes distincts ou plus en échec depuis une même IP. La règle tourne toutes les 5 minutes.', o: ['Période de recherche de 15 minutes, seuil : nombre de résultats supérieur à 0', 'Période de recherche de 1 minute, seuil : nombre de résultats supérieur à 5', 'Période de recherche de 5 minutes, seuil : nombre de résultats égal à 0'], a: 0, w: 'Avec 15 minutes, un spray étalé sur plusieurs passages reste dans la fenêtre ; le comptage <code>dcount(User) >= 5</code> est dans la requête, donc chaque ligne renvoyée est déjà suspecte (seuil > 0). Une fenêtre d\'une minute découpe le spray en miettes, et « égal à 0 » alerterait quand il ne se passe rien.' },
        ],
      }),
      mission('siem-4', 'Mission 4 — Déployer une règle Sigma / KQL', 'Chasse le Kerberoasting (4769 RC4) et PowerShell encodé (Sysmon 1), puis déploie les deux règles d\'analyse dans Microsoft Sentinel.'),
      quiz('Avant d\'activer une nouvelle règle Sigma en production, quelle étape évite de noyer le SOC d\'alertes ?',
        ["L'activer en gravité Informative pendant une semaine sans regarder les alertes, puis la passer en Élevée", "La rejouer sur l'historique (backtesting) pour mesurer son volume d'alertes et ses faux positifs", "La déployer avec une suppression de 24 heures pour limiter mécaniquement le nombre d'alertes"],
        1,
        "Le backtesting sur les journaux récents révèle tout de suite si un script ou un compte de service légitime déclenche la règle, avant qu'elle ne sonne en production. Une semaine en Informative sans lecture ne mesure rien : on découvre le bruit le jour du passage en Élevée. La suppression masque les alertes suivantes, y compris une vraie attaque dans la fenêtre : elle cache le bruit au lieu de le corriger."),
      recap([
        'On combine règles atomiques (signaux forts), règles à seuil (dcount sur fenêtre) et corrélations multi-sources.',
        'Sigma décrit une détection en YAML agnostique, convertible en KQL, SPL ou Lucene.',
        'Toute nouvelle règle se teste d\'abord en recherche historique pour mesurer son volume de hits avant activation.',
      ]),
    ],
    cards: [
      ['Qu\'est-ce que le format Sigma ?', 'Un standard ouvert YAML permettant d\'écrire des règles de détection indépendantes du SIEM, convertibles vers KQL, SPL ou Elastic.'],
      ['Quelle est la différence entre une règle atomique et une règle à seuil ?', 'Une règle atomique alerte sur un seul événement critique (ex. 1102) ; une règle à seuil agrège plusieurs événements sur une fenêtre temporelle (ex. dcount(User) >= 5).'],
      ['À quoi sert la section logsource dans une règle Sigma ?', 'Elle précise le produit et le service ciblés (ex. windows / security ou sysmon) afin que le convertisseur choisisse la bonne table SIEM.'],
      ['Pourquoi tester une règle en recherche historique avant de l\'activer en production ?', 'Pour vérifier qu\'elle détecte bien le comportement visé sans inonder le SOC de faux positifs.'],
      ['Quel outil open source convertit les règles Sigma YAML vers KQL, SPL ou Lucene ?', 'sigma-cli / pySigma (maintenu par la communauté SigmaHQ).'],
      ['À quoi sert un modificateur Sigma comme |contains ou |endswith ?', 'À préciser le mode de correspondance sur un champ (sous-chaîne, suffixe, base64, regex) tout en restant indépendant du langage cible du SIEM.'],
      ['Quelle différence entre une règle planifiée et une règle NRT dans Microsoft Sentinel ?', 'La règle planifiée tourne à la fréquence choisie sur une période de recherche ; la règle NRT (quasi temps réel) tourne chaque minute, pour les signaux urgents.'],
    ],
  },

  // =================================================================== c7 — MITRE ATT&CK et chasse aux faux positifs
  {
    id: 'c7', name: 'Chapitre 7', title: 'MITRE ATT&CK et chasse aux faux positifs', mins: 28,
    pitch: 'Cartographier sa couverture de détection sur MITRE ATT&CK et réduire la fatigue d\'alerte sans créer d\'angle mort.',
    learn: [
      'Utiliser MITRE ATT&CK (Tactiques TAxxxx et Techniques Txxxx) pour piloter la couverture du SIEM',
      'Distinguer vrai positif, faux positif, faux négatif et fatigue d\'alerte',
      'Appliquer la règle d\'exclusion minimale (tuning ciblé) plutôt que de désactiver une règle bruyante',
    ],
    scenes: [
      say('Piloter sa couverture avec MITRE ATT&CK', `
        <p>Un SIEM qui compte 200 règles peut quand même être aveugle si 180 d'entre elles couvrent uniquement le brute-force SSH. La matrice <b>MITRE ATT&CK</b> organise les comportements adverses en <b>tactiques</b> (le « pourquoi », ex. <code>TA0006 Credential Access</code>) et <b>techniques</b> (le « comment », ex. <code>T1558.003 Kerberoasting</code>).</p>
        <p>En étiquetant chaque règle SIEM avec sa technique ATT&CK, on visualise immédiatement les angles morts — comme l'absence de détection sur le mouvement latéral ou l'exfiltration.</p>
        <div class="idgrid">
          <div><b>TA0001 Initial Access</b><span>Phishing, comptes cloud sans MFA (<code>T1078.004</code>).</span></div>
          <div><b>TA0006 Credential Access</b><span>Password spray (<code>T1110.003</code>), Kerberoasting (<code>T1558.003</code>), dump LSASS (<code>T1003.001</code>).</span></div>
          <div><b>TA0003 Persistence</b><span>Service Windows 7045 (<code>T1543.003</code>), tâche planifiée 4698.</span></div>
          <div><b>TA0005 Defense Evasion</b><span>Effacement du journal Security 1102 (<code>T1070.001</code>).</span></div>
        </div>
      `),
      say('Faux positifs, faux négatifs et fatigue d\'alerte', `
        <p>Un SOC noyé sous 400 fausses alertes par jour finit par cliquer sur « Fermer » par réflexe — et rate la vraie attaque au milieu. C'est la <b>fatigue d'alerte</b>.</p>
        <div class="duo">
          <div><h4>Faux positif (bruit)</h4><p>La règle sonne sur une activité légitime (ex. script de sauvegarde <code>svc-backup</code> ou sonde Centreon <code>mon01</code>).</p></div>
          <div><h4>Faux négatif (angle mort)</h4><p>Une vraie attaque passe sans alerte — souvent parce qu'une règle a été désactivée ou exclue trop largement.</p></div>
        </div>
        <div class="tip"><b>Règle d'or du tuning :</b> exclure le couple le plus étroit possible (ex. <code>User == "svc-backup"</code> + hôte/script précis), documenter le motif et revoir les exclusions tous les trimestres.</div>
        <pre class="cfgx"><span class="cm"># Exemple d'exclusion propre (ne crée pas d'angle mort)</span>
<span class="ok">SecurityEvent</span>
| where EventID == 4688 and ProcessName contains "powershell"
| where not (User == "svc-backup" and CommandLine contains "aurora-backup-check.ps1")</pre>
      `),
      say('Prioriser les alertes : matrice sévérité × criticité de l\'actif', `
        <p>Une même alerte PowerShell n'a pas la même urgence sur un poste de test isolé que sur <code>SRV-AD01</code> (Tier 0). L'enrichissement avec l'inventaire des actifs (CMDB) permet au SIEM de remonter automatiquement la priorité quand un serveur critique est touché.</p>
      `),
      game('sigmatune', 'Affiner une règle Sigma sans aveugler le SOC', 'Choisis le meilleur ajustement pour chaque règle bruyante ou trop permissive.'),
      game('match', 'Relier chaque attaque à sa technique MITRE ATT&CK', 'Associe chaque comportement observé dans les journaux Aurora à son identifiant MITRE ATT&CK.', {
        pairs: [
          ['Password spray multi-comptes (4625)', 'T1110.003 — Password Spraying'],
          ['Demande TGS Kerberos en RC4 0x17 (4769)', 'T1558.003 — Kerberoasting'],
          ['Effacement du journal Security (1102)', 'T1070.001 — Clear Windows Event Logs'],
          ['Installation d\'un service suspect (7045)', 'T1543.003 — Windows Service'],
        ],
      }),
      quiz('Une règle PowerShell génère 300 faux positifs par jour à cause d\'un script planifié de sauvegarde. Quelle est la meilleure réaction ?',
        ["Désactiver la règle le temps que l'équipe sauvegarde corrige son script, puis la réactiver", "Passer la règle en gravité Faible pour qu'elle descende en bas de la file des analystes", "Exclure précisément le compte de service et le chemin du script légitime, en gardant la règle active"],
        2,
        "Une exclusion étroite (compte et chemin) supprime le bruit tout en gardant la détection si ce même compte lançait un script inhabituel. Désactiver la règle, même « temporairement », ouvre un angle mort qui dure souvent des mois. Baisser la gravité ne réduit pas le volume : les 300 alertes restent, et une vraie détection noyée en bas de file est ignorée."),
      say('Affiner une règle, classer une alerte', `
        <p>Dans la mission 5, tu feras deux gestes, dans cet ordre :</p>
        <ol class="must">
          <li><b>Affiner la règle</b> : <b>Analytique</b>, sélectionne <code>R-002</code>, <b>Modifier</b>, étape <b>Définir la logique de la règle</b>. Ajoute à la fin <code>| where User != "svc-backup"</code> (<code>!=</code> veut dire « différent de »), puis <b>Vérifier et créer</b> et <b>Enregistrer</b>. La règle reste activée.</li>
          <li><b>Classer l'alerte</b> : <b>Alertes</b>, <b>Gérer l'alerte</b>, État <b>Résolu</b>, une <b>Classification</b> et un commentaire qui explique pourquoi.</li>
        </ol>
      `),
      game('pick', 'Quelle classification ?', 'Dans <b>Gérer l\'alerte</b>, trois classifications sont proposées. Choisis la bonne pour chaque alerte résolue chez Aurora.', {
        rounds: [
          { p: 'La règle PowerShell sonne chaque nuit sur <code>svc-backup</code> qui lance <code>aurora-backup-check.ps1</code> : rien de malveillant, la règle est trop large.', o: ['Vrai positif', 'Informationnel, activité attendue', 'Faux positif'], a: 2, w: '<b>Faux positif</b> : la règle a sonné sur une activité bénigne parce que sa logique est trop large. Le commentaire documente le motif et l\'exclusion corrige la règle.' },
          { p: 'Karim a commandé un test d\'intrusion jeudi ; le prestataire a lancé un spray annoncé à l\'avance, et la règle <code>R-001</code> a sonné.', o: ['Informationnel, activité attendue', 'Faux positif', 'Vrai positif'], a: 0, w: 'La règle a vu juste, mais l\'activité était prévue et autorisée : <b>Informationnel, activité attendue</b>. La qualifier en faux positif ferait croire que la règle se trompe, alors qu\'elle marche.' },
          { p: '<code>185.220.101.47</code> a visé 38 comptes et <code>prest-ondalis</code> a cédé sans MFA.', o: ['Faux positif', 'Vrai positif', 'Informationnel, activité attendue'], a: 1, w: '<b>Vrai positif</b> : une vraie attaque, correctement détectée. L\'alerte rejoint un incident et la réponse continue.' },
        ],
      }),
      mission('siem-5', 'Mission 5 — Maîtriser les faux positifs', 'Affine les règles bruyantes R-002 et R-003 avec des exclusions ciblées et documente les faux positifs dans la file d\'alertes.'),
      recap([
        'MITRE ATT&CK permet de mesurer la couverture réelle du SIEM par tactique et technique, et d\'identifier les angles morts.',
        'La fatigue d\'alerte causée par les faux positifs mène directement aux faux négatifs.',
        'On affine une règle par exclusion étroite et documentée — jamais en la désactivant brutalement.',
      ]),
    ],
    cards: [
      ['Quelle est la différence entre une tactique et une technique dans MITRE ATT&CK ?', 'La tactique (TAxxxx) décrit l\'objectif de l\'attaquant (ex. Credential Access) ; la technique (Txxxx) décrit la méthode utilisée (ex. T1558.003 Kerberoasting).'],
      ['Qu\'est-ce que la fatigue d\'alerte dans un SOC ?', 'La saturation des analystes face à un volume excessif de faux positifs, qui dégrade le temps de réponse et fait manquer les vrais incidents.'],
      ['Quelle est la différence entre un faux positif et un faux négatif ?', 'Faux positif : alerte sur une activité bénigne. Faux négatif : attaque réelle non détectée.'],
      ['Pourquoi faut-il privilégier une exclusion étroite (compte + chemin) lors du tuning d\'une règle ?', 'Pour supprimer uniquement le bruit connu sans créer d\'angle mort si ce compte de service venait à être compromis.'],
      ['Pourquoi documenter le motif lorsqu\'on clôture une alerte en faux positif ?', 'Pour tracer la décision en audit et alimenter la boucle d\'amélioration continue des règles de détection.'],
      ['Comment la CMDB (Tier 0 / 1 / 2) aide-t-elle un SOC à prioriser ses alertes ?', 'En relevant automatiquement la criticité d\'une alerte lorsqu\'elle touche un actif Tier 0 (comme SRV-AD01 ou bastion) plutôt qu\'un poste standard.'],
    ],
  },

  // =================================================================== c8 — UEBA et corrélation multi-sources
  {
    id: 'c8', name: 'Chapitre 8', title: 'UEBA et corrélation multi-sources', mins: 30,
    pitch: 'Détecter les abus d\'identifiants légitimes par l\'analyse comportementale (UEBA) et le croisement de tables.',
    learn: [
      'Expliquer comment l\'UEBA complète les règles statiques en construisant une ligne de base par entité',
      'Repérer des signaux UEBA classiques : voyage impossible, volume inhabituel, horaire atypique',
      'Corréler identité cloud, proxy et journaux Windows avec l\'opérateur join en KQL',
    ],
    scenes: [
      say('Quand l\'attaquant utilise un vrai mot de passe : l\'apport de l\'UEBA', `
        <p>Une règle statique excelle sur les signatures connues (<code>-EncodedCommand</code>, <code>EventID 1102</code>). Mais que faire quand un attaquant se connecte avec les vrais identifiants volés de Thomas Durand (<code>t.durand</code>) ?</p>
        <p>C'est le rôle de l'<b>UEBA</b> (<em>User and Entity Behavior Analytics</em>) : le SIEM apprend pendant plusieurs semaines le comportement normal de chaque utilisateur et machine (pays habituels, horaires, volume de téléchargement, serveurs accédés), puis attribue un <b>score de risque cumulatif</b> dès que plusieurs écarts s'additionnent.</p>
      `),
      quiz('Avant même d\'écrire une requête, quel indice te ferait soupçonner une compromission sur le compte commercial t.durand ?',
        ["Une connexion réussie depuis la Roumanie 12 minutes après Paris, suivie d'un envoi de 48 Mo via curl", "Une dizaine d'échecs de mot de passe un lundi matin, suivis d'une connexion réussie depuis son poste", "Une connexion réussie à 23 h depuis son domicile en France, avec la MFA validée sur son téléphone"],
        0,
        "C'est l'accumulation d'écarts (voyage impossible, outil inhabituel curl, gros envoi) qui trahit l'abus d'un compte légitime. Des échecs suivis d'un succès sur le poste habituel ressemblent à un mot de passe expiré ou mal saisi après un week-end. Une connexion tardive depuis la France avec MFA validée est un horaire atypique, pas un indicateur de compromission à elle seule.", { try: true }),
      say('Le voyage impossible', `
        <p>9 h 02 : <code>t.durand</code> se connecte depuis Paris. 9 h 14 : nouvelle connexion réussie, depuis Bucarest. Environ 1 870 km en 12 minutes, soit plus de 9 000 km/h : aucun avion ne fait ça. Deux personnes utilisent le même compte.</p>
        <p>C'est le <b>voyage impossible</b> : deux connexions d'un même compte, depuis deux lieux trop éloignés pour le délai qui les sépare. Piège classique : un VPN ou un proxy cloud qui fait sortir l'utilisateur ailleurs. On vérifie toujours l'IP avant de conclure.</p>
      `),
      game('pick', 'Possible ou impossible ?', 'Pour chaque paire de connexions réussies, décide si le trajet est physiquement possible.', {
        rounds: [
          { p: '<code>a.martin</code> : Lyon à 8 h 10, puis Paris à 11 h 05 (environ 400 km).', o: ['Possible', 'Impossible'], a: 0, w: '400 km en presque 3 heures : un TGV suffit. Signaler ce trajet ferait une fausse alerte.' },
          { p: '<code>s.roux</code> : Nantes à 14 h 00, puis São Paulo à 14 h 40 (environ 9 000 km).', o: ['Possible', 'Impossible'], a: 1, w: '9 000 km en 40 minutes : plus de 13 000 km/h. Voyage impossible, à vérifier tout de suite (VPN connu ou compte volé ?).' },
          { p: '<code>k.benali</code> : Paris à 10 h 00, puis Amsterdam à 10 h 03, mais l\'IP d\'Amsterdam appartient au VPN d\'entreprise d\'Aurora.', o: ['Impossible, alerte immédiate', 'Explicable : c\'est la sortie du VPN'], a: 1, w: 'Le trajet est impossible pour un corps humain, pas pour un paquet : la sortie VPN d\'Aurora explique l\'écart. C\'est pourquoi on exclut les IP de sortie connues avant d\'alerter.' },
        ],
      }),
      say('Corréler 3 sources en une histoire cohérente', `
        <p>Pris isolément, un upload de 48 Mo ou une connexion depuis un autre pays peut sembler ambigu. Croisés sur le même utilisateur dans une fenêtre de 20 minutes, ils forment une preuve irréfutable :</p>
        <pre class="cfgx"><span class="ok">SigninLogs</span>
| <span class="ch">where</span> RiskLevel == "high"
| <span class="ch">join kind=inner</span> (Proxy | where BytesOut > 10000000) <span class="ch">on</span> User
| <span class="ch">project</span> User, Country, SourceIP, Domain, BytesOut</pre>
      `),
      game('pick', 'Choisir la bonne clé de corrélation', 'Pour chaque paire de sources, sélectionne le champ pivot le plus fiable pour un join KQL.', {
        rounds: [
          { p: 'Corréler <code>SigninLogs</code> (Entra ID) et <code>Proxy</code> (Squid authentifié)', o: ['User (identifiant utilisateur)', 'DestinationPort', 'BytesIn'], a: 0, w: 'L\'utilisateur authentifié (<code>User</code>) relie directement l\'identité cloud aux téléchargements proxy.' },
          { p: 'Corréler <code>Sysmon ID 3</code> (NetworkConnect) et <code>Firewall</code> (fw01)', o: ['ServiceName', 'DestinationIP (+ fenêtre temporelle)', 'Country'], a: 1, w: 'L\'IP de destination (et le port/horodatage) relie le processus Windows sur le poste au flux sortant vu par le pare-feu.' },
        ],
      }),
      say('Les limites de l\'UEBA : période d\'apprentissage et faux positifs métier', `
        <p>Un moteur UEBA a besoin de 2 à 4 semaines de trafic nominal pour établir une ligne de base fiable. Un changement métier légitime (nouveau déplacement commercial à l'étranger, migration de sauvegarde) peut faire grimper le score temporairement : d'où l'importance de toujours recouper en KQL.</p>
        <div class="duo">
          <div><h4>Signaux UEBA à forte valeur</h4><p>Voyage impossible, première connexion depuis un ASN résidentiel étranger, accès inhabituel à un serveur Tier 0, volume d'upload proxy &gt; 10x la moyenne personnelle.</p></div>
          <div><h4>Réflexe d'analyste</h4><p>Un score UEBA élevé n'est jamais une preuve isolée : il sert de <b>point de départ prioritaire</b> pour pivoter en KQL sur <code>SigninLogs</code>, <code>Proxy</code> et <code>SecurityEvent</code>.</p></div>
        </div>
      `),
      explore('siem-6', 'siem', 'Inspecter le score UEBA de t.durand', 'Ouvre <b>Microsoft Sentinel &gt; Comportement des entités</b> et identifie les 3 signaux qui portent le score de <code>t.durand</code> à 92/100.', {
        t: 'Consulter la page Comportement des entités',
        c: L => L.ui && L.ui.route === 'ueba',
      }),
      quiz('Pourquoi l\'UEBA additionne-t-il plusieurs signaux faibles en un score de risque plutôt que d\'alerter sur chaque petit écart ?',
        ["Parce qu'une anomalie isolée n'est jamais fiable et que seule une signature connue mérite une alerte", "Pour réduire le bruit : un écart isolé est souvent bénin, plusieurs écarts sur une même entité sont suspects", "Parce que le score remplace les règles d'analyse : une entité au-delà de 50 est bloquée automatiquement"],
        1,
        "Le score cumulé par entité fait émerger une compromission discrète sans noyer le SOC d'alertes isolées. Une anomalie seule peut compter (un ticket RC4 sur un compte à privilèges) : l'UEBA complète les signatures, il ne les remplace pas. Le score priorise l'enquête ; il ne bloque rien par lui-même, la réponse passe par l'incident et les playbooks."),
      say('Contenir avec les playbooks', `
        <p>Au chapitre 1, <code>PB-01</code> enrichissait sans rien toucher. Pour contenir, Aurora dispose de trois autres playbooks, lancés depuis l'incident par <b>Exécuter le playbook</b> :</p>
        <div class="idgrid">
          <div><b>PB-02 · pb-revoquer-sessions-entra</b><span>Révoque les sessions Entra ID du compte : l'attaquant doit se reconnecter.</span></div>
          <div><b>PB-03 · pb-bloquer-ip-fw01</b><span>Bloque l'IP de l'attaquant sur le pare-feu <code>fw01</code>.</span></div>
          <div><b>PB-04 · pb-isoler-poste-edr</b><span>Demande à l'EDR d'isoler le poste.</span></div>
        </div>
        <p>Une fois l'attaque contenue, <b>Gérer l'incident</b> : ajoute <code>Contenu</code> dans le champ <b>Balises</b> (l'étiquette d'Aurora), puis <b>Enregistrer</b>.</p>
      `),
      game('pick', 'Quel playbook lancer ?', 'Choisis le playbook qui répond à chaque situation de l\'incident t.durand.', {
        rounds: [
          { p: 'L\'attaquant reste connecté à la messagerie de <code>t.durand</code> depuis Bucarest.', o: ['PB-01 (enrichissement)', 'PB-02 (révoquer les sessions Entra ID)', 'PB-04 (isoler le poste)'], a: 1, w: 'Révoquer les sessions coupe l\'accès cloud en cours. L\'enrichissement ne coupe rien, et isoler le poste de Thomas ne déconnecte pas l\'attaquant qui agit depuis sa propre machine.' },
          { p: 'Les 48 Mo partent vers <code>91.214.124.88</code>, une IP externe contrôlée par l\'attaquant.', o: ['PB-03 (bloquer l\'IP sur fw01)', 'PB-02 (révoquer les sessions Entra ID)', 'PB-01 (enrichissement)'], a: 0, w: 'Bloquer l\'IP sur <code>fw01</code> coupe le canal d\'exfiltration. Révoquer les sessions n\'arrête pas un flux réseau déjà ouvert, et enrichir ne fait que documenter.' },
        ],
      }),
      mission('siem-6', 'Mission 6 — Corrélation multi-sources & UEBA', 'Croise SigninLogs et Proxy avec join, vérifie le service 7045 sur SRV-FICHIERS01, ouvre l\'incident t.durand et déclenche les playbooks de confinement.'),
      recap([
        'L\'UEBA établit une ligne de base comportementale par utilisateur et par hôte pour repérer l\'abus d\'identifiants légitimes.',
        'L\'opérateur KQL join relie des sources hétérogènes (Entra ID + Proxy + Windows) sur une clé pivot (User, SourceIP, Host).',
        'La corrélation transforme des signaux faibles isolés en un incident prioritaire à forte confiance.',
      ]),
    ],
    cards: [
      ['Que signifie UEBA et quel angle mort comble-t-il ?', 'User and Entity Behavior Analytics : détecte les comportements anormaux (voyage impossible, exfiltration) même lorsque l\'attaquant utilise des identifiants légitimes.'],
      ['Qu\'est-ce qu\'un « voyage impossible » (impossible travel) en UEBA ?', 'Deux connexions réussies d\'un même utilisateur depuis deux pays éloignés dans un délai physiquement impossible (ex. Paris puis Bucarest en 12 minutes).'],
      ['Quel opérateur KQL permet de croiser deux tables différentes sur un champ commun comme User ?', 'L\'opérateur join (ex. SigninLogs | join kind=inner (Proxy) on User).'],
      ['Pourquoi un score de risque cumulatif par entité est-il préférable à des alertes isolées sur signaux faibles ?', 'Il évite la fatigue d\'alerte tout en faisant remonter immédiatement les comptes qui cumulent plusieurs anomalies.'],
      ['Combien de temps faut-il généralement à un moteur UEBA pour établir une ligne de base fiable ?', '2 à 4 semaines d\'activité nominale afin d\'apprendre les horaires, pays, serveurs et volumes habituels de chaque entité.'],
      ['Pourquoi vérifier l\'IP avant de conclure à un voyage impossible ?', 'Parce qu\'un VPN ou un proxy cloud peut faire sortir un utilisateur légitime dans un autre pays.'],
    ],
  },

  // =================================================================== c9 — Rétention, coûts et conformité NIS2
  {
    id: 'c9', name: 'Chapitre 9', title: 'Rétention, coûts et conformité NIS2', mins: 25,
    pitch: 'Maîtriser la facture d\'ingestion et de stockage du SIEM tout en respectant les exigences réglementaires NIS2.',
    learn: [
      'Comprendre les modèles de facturation SIEM (Go/jour ingérés, EPS et paliers de stockage Hot/Warm/Cold)',
      'Appliquer les bonnes pratiques de rétention conformes NIS2 / ANSSI (Hot rapide + archive froide 12 mois)',
      'Réduire la facture en filtrant le bruit à la source sans perdre les preuves de sécurité',
    ],
    scenes: [
      say('Pourquoi la facture SIEM explose (et comment la maîtriser)', `
        <p>Dans la majorité des SIEM modernes (facturation au <b>Go/jour ingéré</b> ou à l'EPS, nombre d'événements par seconde, plus le stockage), deux sources représentent souvent 60 à 70 % du volume total : le <b>pare-feu</b> et le <b>proxy/DNS</b>. Conserver 100 % de ces journaux en stockage <b>Hot</b> (indexé SSD pour recherche instantanée) pendant 6 mois coûte une fortune.</p>
        <div class="idgrid">
          <div><b>Hot (30 à 90 j)</b><span>Indexé rapide (SSD) : alertes temps réel, chasse active et investigations courantes. Coût élevé.</span></div>
          <div><b>Warm (90 à 180 j)</b><span>Indexé moins rapide : enquêtes rétrospectives trimestrielles. Coût modéré.</span></div>
          <div><b>Cold / Archive (365 j+)</b><span>Stockage objet compressé (S3/Blob) : conformité réglementaire et réhydratation ponctuelle. Coût très faible.</span></div>
        </div>
        <div class="tip"><b>Dans Microsoft Sentinel</b>, le vocabulaire change mais le principe reste : le « Hot » s'appelle <b>rétention interactive</b> (plan Analytique) et l'archive va jusqu'à la <b>rétention totale</b> (rétention longue, interrogeable par un travail de recherche ou une restauration). On les règle table par table dans <b>Microsoft Sentinel &gt; Configuration &gt; Tables</b> (bouton <b>Gérer la table</b>), ou avec <code>az monitor log-analytics workspace table update --retention-time 30 --total-retention-time 365</code>. Le filtrage du bruit se fait à l'ingestion (dans le connecteur, section <b>Transformation</b>, case <b>Filtrer le bruit</b>), par une <b>transformation KQL</b> dans la règle de collecte de données (DCR, <em>Data Collection Rule</em>), la règle qui dit à l'agent quoi envoyer et où.</div>
      `),
      say('Exigences NIS2 et filtrage intelligent', `
        <p>En 2026, la directive européenne <b>NIS2</b> (et les recommandations ANSSI) impose aux entités essentielles et importantes une journalisation fiable, protégée contre l'altération et conservée suffisamment longtemps pour enquêter sur des intrusions lentes — typiquement <b>12 mois (365 jours)</b> d'historique disponible (dont au moins 30 à 90 jours en accès rapide).</p>
        <div class="tip">Le levier le plus rentable : <b>filtrer le bruit avant l'ingestion</b> (paquets multicast/broadcast, healthchecks de load-balancer, logs debug verbeux) tout en gardant 100 % des événements d'authentification, d'administration et de trafic suspect.</div>
        <pre class="cfgx"><span class="cm"># Exemple d'économie réelle sur Aurora (132 Go/j bruts -> 98 Go/j filtrés)</span>
Pare-feu fw01  : filtrage healthchecks &amp; multicast  (-42 % volume, 0 perte sécurité)
Proxy proxy01  : exclusion requêtes CDN/mises à jour (-42 % volume, 0 perte sécurité)
Paliers        : 30-60 j Hot + 90 j Warm + 365 j Cold WORM (100 % conforme NIS2)</pre>
      `),
      say('Intégrité des archives : scellement et accès en lecture seule', `
        <p>Pour qu'un journal archivé 365 jours en stockage Cold reste recevable en cas d'audit NIS2 ou de procédure judiciaire, on active le verrouillage d'objet (<b>WORM</b>, <em>Write Once Read Many</em> : écrit une fois, jamais modifiable ; <em>Object Lock</em> chez AWS) et le hachage périodique des archives afin de prouver qu'aucune ligne n'a été altérée.</p>
        <div class="duo">
          <div><h4>Chronologie de notification NIS2</h4><p>Alerte précoce à l'ANSSI sous <b>24 h</b>, notification d'incident enrichie sous <b>72 h</b>, rapport final sous <b>1 mois</b>. Sans journaux centralisés et intègres, impossible de tenir ces délais.</p></div>
          <div><h4>Réhydratation ciblée</h4><p>En cas d'enquête sur un incident vieux de 8 mois, on ne ré-indexe pas toute l'année : on réhydrate uniquement les 48 heures et les 2 tables nécessaires depuis le bucket Cold.</p></div>
        </div>
      `),
      game('retentioncalc', 'Simuler le budget SIEM & NIS2', 'Arbitre les curseurs Hot/Cold et le filtrage réseau pour rendre Aurora conforme NIS2 dans son budget.'),
      quiz('Quelle combinaison permet de respecter une conservation de 365 jours (NIS2) sans faire exploser le budget SIEM ?',
        ["Tout garder 365 jours en rétention interactive pour que les enquêtes restent rapides toute l'année", "Garder 30 jours seulement, puis exporter chaque mois des fichiers CSV sur un partage de fichiers", "Filtrer le bruit à l'ingestion, garder 30 à 90 jours en interactif et porter la rétention totale à 365 jours"],
        2,
        "Le filtrage à l'ingestion réduit ce qui est facturé, l'interactif court couvre les enquêtes courantes et la rétention longue conserve la preuve un an à moindre coût. Tout garder en interactif est le palier le plus cher : c'est exactement ce qui fait exploser la facture d'Aurora. Des exports CSV sur un partage perdent l'intégrité, la traçabilité et la recherche : ils ne valent pas une conservation probante."),
      quiz('Dans le cadre de la directive NIS2, quels sont les jalons de notification d\'un incident significatif auprès de l\'ANSSI ?',
        ["Alerte précoce sous 24 h, notification d'incident sous 72 h, rapport final sous un mois", "Une notification unique sous 72 h, comme pour une violation de données personnelles auprès de la CNIL", "Notification initiale sous 4 h, rapport intermédiaire sous 72 h et rapport final sous un mois"],
        0,
        "NIS2 impose une alerte précoce sous 24 h, une notification d'incident sous 72 h et un rapport final sous un mois. Le délai unique de 72 h est celui du RGPD (violation de données, auprès de la CNIL) : il s'ajoute à NIS2 sans le remplacer. Le premier délai de 4 h vient du règlement DORA, propre au secteur financier."),
      mission('siem-7', 'Mission 7 — Rétention NIS2 et maîtrise du budget SIEM', 'Optimise le filtrage à l\'ingestion et la rétention des tables de Microsoft Sentinel pour atteindre 100 % de conformité NIS2 sous 3 200 € / mois.'),
      recap([
        'Le coût d\'un SIEM dépend surtout du volume ingéré (Go/j) et de la durée en stockage Hot.',
        'L\'architecture en paliers (Hot 30–90 j, Warm, Cold 365 j+) concilie réactivité SOC et conformité NIS2.',
        'Filtrer le bruit technique (debug, healthchecks) sur le pare-feu et le proxy réduit la facture sans perdre de visibilité sécurité.',
      ]),
    ],
    cards: [
      ['Quelles sont les trois couches de stockage d\'un SIEM moderne ?', 'Hot (recherche rapide temps réel), Warm (enquêtes rétrospectives) et Cold/Archive (stockage objet peu coûteux pour la conformité).'],
      ['Quelle durée de conservation des journaux est typiquement visée pour la conformité NIS2 / ANSSI ?', 'Au moins 12 mois (365 jours) d\'historique disponible (ex. 30 à 90 jours en Hot + archive Cold jusqu\'à 365 jours).'],
      ['Quelles sources représentent généralement la plus grande part du volume (Go/j) d\'un SIEM ?', 'Les pare-feu, proxies HTTP/HTTPS et serveurs DNS — d\'où l\'importance d\'y filtrer le bruit technique.'],
      ['Qu\'est-ce que l\'EPS dans le dimensionnement d\'un SIEM ?', 'Events Per Second : le nombre moyen (et en pic) d\'événements reçus chaque seconde par la plateforme.'],
      ['Que signifie « réhydrater » des journaux Cold dans un SIEM ?', 'Ré-indexer temporairement une tranche d\'archives froides (stockage objet) pour mener une enquête rétrospective sur un incident ancien.'],
    ],
  },

  // =================================================================== c10 — Tableaux de bord, SOAR, SOC interne vs MSSP et MTTD
  {
    id: 'c10', name: 'Chapitre 10', title: 'Tableaux de bord, SOAR, SOC interne vs MSSP et MTTD', mins: 20,
    pitch: 'Piloter la performance du SOC par les indicateurs (MTTD, MTTR), automatiser la réponse avec le SOAR et choisir son modèle d\'exploitation.',
    learn: [
      'Définir et suivre les KPIs clés d\'un SOC : MTTD, MTTR, taux de faux positifs et santé des collecteurs',
      'Comprendre le rôle du SOAR (enrichissement automatique, playbooks de confinement avec validation humaine)',
      'Comparer SOC interne, MSSP (SOC externalisé) et modèle hybride pour une PME/ETI comme Aurora',
    ],
    scenes: [
      say('MTTD, MTTR et tableaux de bord utiles', `
        <p>Un bon tableau de bord SOC ne sert pas à impressionner les visiteurs avec une carte du monde clignotante : il répond en 5 secondes à quatre questions opérationnelles :</p>
        <div class="idgrid">
          <div><b>Santé collecte</b><span>Une source critique est-elle muette (0 EPS) ou en dérive NTP ?</span></div>
          <div><b>MTTD</b><span><em>Mean Time To Detect</em> : délai moyen entre le début d'une attaque et sa détection qualifiée.</span></div>
          <div><b>MTTR</b><span><em>Mean Time To Respond</em> : délai moyen entre la détection et le confinement effectif.</span></div>
          <div><b>Taux de FP</b><span>Pourcentage d'alertes clôturées en faux positif : mesure la qualité des règles.</span></div>
        </div>
        <div class="tip"><b>Piège classique :</b> un MTTD affiché à 5 minutes ne vaut rien si 30 % des serveurs n'envoient plus leurs journaux depuis la semaine dernière. Toujours monitorer la santé des collecteurs en premier.</div>
      `),
      say('SOAR : automatiser le répétitif, garder l\'humain sur le critique', `
        <p>Le <b>SOAR</b> (<em>Security Orchestration, Automation and Response</em>) exécute des <b>playbooks</b> déclenchés depuis le SIEM :</p>
        <ul>
          <li><b>100 % automatique (sans risque)</b> : enrichir une IP/hash via Threat Intel, récupérer les groupes AD d'un utilisateur, ouvrir un ticket ITSM.</li>
          <li><b>Semi-automatique (validation analyste)</b> : révoquer les sessions Entra ID (<code>PB-02</code>), bloquer une IP sur <code>fw01</code> (<code>PB-03</code>), demander l'isolement d'un poste à l'EDR (<code>PB-04</code>).</li>
        </ul>
        <div class="idgrid">
          <div><b>Niveau 1 (Triage &lt; 15 min)</b><span>Qualifie l'alerte (VP/FP), vérifie l'enrichissement SOAR <code>PB-01</code>, escalade si doute ou actif Tier 0.</span></div>
          <div><b>Niveau 2 (Investigation)</b><span>Chasse en KQL multi-sources (<code>join</code>), corrèle l'incident, déclenche les playbooks de confinement validés.</span></div>
          <div><b>Niveau 3 (Ingénierie &amp; Hunt)</b><span>Écrit les règles Sigma (Detection-as-Code), mène la chasse proactive (Hunting Notebooks) et pilote les post-mortems.</span></div>
        </div>
      `),
      say('SOC interne vs MSSP vs Hybride pour Aurora', `
        <p>Assurer une astreinte 24/7 en interne demande au minimum 5 à 7 analystes dédiés — irréaliste pour une entreprise de 400 personnes comme Aurora.</p>
        <div class="duo">
          <div><h4>SOC interne</h4><p>Connaissance parfaite du métier et des serveurs, souveraineté totale, mais coût humain 24/7 très élevé.</p></div>
          <div><h4>MSSP / Modèle hybride</h4><p>Le prestataire assure la veille 24/7 et le triage N1/N2 sur le SIEM ; l'équipe interne Aurora garde la propriété des journaux, le contexte métier et la décision de confinement.</p></div>
        </div>
        <div class="tip"><b>Clause contractuelle clé avec un MSSP :</b> exiger la propriété du tenant SIEM (ou une réversibilité complète des règles Sigma et archives Cold) et des SLA mesurés sur le MTTD par niveau de sévérité (P1 &le; 15 min).</div>
      `),
      explore('siem-8', 'siem', 'Explorer la file des incidents', 'Ouvre <b>Investigation et réponse &gt; Incidents et alertes &gt; Incidents</b> dans Microsoft Defender : c\'est depuis un incident qu\'on lance les playbooks de confinement.', {
        t: 'Ouvrir la file des incidents',
        c: L => L.ui && L.ui.route === 'incidents',
      }),
      game('sort', 'SOC interne, MSSP ou SOAR ?', 'Classe chaque responsabilité ou action dans la bonne catégorie opérationnelle.', {
        cats: ['Playbook SOAR automatique', 'Playbook SOAR avec validation humaine', 'Pilotage interne Aurora (même avec MSSP)'],
        items: [
          ['Enrichir une IP externe avec la réputation ASN / géolocalisation', 0, 'Action en lecture seule, sans impact production : idéale en 100 % automatique.'],
          ['Bloquer une adresse IP sur le pare-feu périmétrique fw01', 1, 'Action de confinement à impact réseau : requiert validation rapide d\'un analyste.'],
          ['Définir la liste des actifs critiques (Tier 0) et la politique de rétention NIS2', 2, 'La gouvernance, la criticité métier et la propriété des journaux restent internes.'],
          ['Révoquer les jetons de session Entra ID d\'un dirigeant', 1, 'Action à fort impact utilisateur : validation humaine recommandée.'],
          ['Joindre les 10 dernières connexions de l\'utilisateur au ticket d\'incident', 0, 'Enrichissement purement contextuel pour accélérer le triage (réduit le MTTD).'],
          ['Décider du redémarrage ou de la reconstruction d\'un serveur métier', 2, 'Décision de continuité d\'activité relevant du DSI et de l\'équipe infra interne.'],
        ],
      }),
      quiz('Que mesure précisément le MTTD (Mean Time To Detect) ?',
        ["Le délai moyen entre la création d'une alerte et sa prise en charge par un analyste", "Le délai moyen entre le début réel de l'activité malveillante et sa détection qualifiée par le SOC", "Le délai moyen entre la détection et le confinement complet de l'incident"],
        1,
        "Le MTTD mesure le temps pendant lequel l'attaquant agit sans être vu : réduire ce délai limite sa propagation. Le délai entre alerte et prise en charge est le temps de réaction (MTTA) : utile, mais il ignore le temps passé avant la première alerte. Le délai entre détection et confinement relève du MTTR (ou temps de confinement), l'étape suivante du cycle."),
      recap([
        'Les KPIs utiles d\'un SOC sont la santé des collecteurs, le MTTD, le MTTR et le taux de faux positifs.',
        'Le SOAR automatise l\'enrichissement en lecture seule et accélère le confinement sous contrôle humain.',
        'Pour une ETI comme Aurora, le modèle hybride (SIEM possédé en interne + veille 24/7 MSSP) offre le meilleur compromis.',
      ]),
    ],
    cards: [
      ['Que mesurent les indicateurs MTTD et MTTR ?', 'MTTD (Mean Time To Detect) : temps moyen de détection d\'une attaque. MTTR (Mean Time To Respond) : temps moyen de confinement/remédiation après détection.'],
      ['Quelle est la différence entre un playbook SOAR d\'enrichissement et un playbook de confinement ?', 'L\'enrichissement (Threat Intel, contexte AD) est sans risque et 100 % automatisable ; le confinement (blocage IP, révocation session) privilégie une validation humaine.'],
      ['Pourquoi un SOC 24/7 100 % interne est-il rarement viable pour une entreprise de 400 personnes ?', 'Maintenir une rotation 24/7 exige au moins 5 à 7 analystes dédiés, d\'où le recours fréquent à un MSSP ou un modèle hybride.'],
      ['Quelle règle d\'or s\'applique lorsqu\'on travaille avec un MSSP ?', 'Conserver la propriété des journaux, de la plateforme SIEM (ou de la réversibilité) et la connaissance des actifs critiques en interne.'],
      ['Quel KPI sur un tableau de bord SOC signale une règle de détection mal calibrée ?', 'Un taux de faux positifs (FP %) élevé ou une file d\'alertes ouvertes qui croît plus vite que la capacité de triage.'],
    ],
  },

  // =================================================================== c11 — Finale
  {
    id: 'c11', name: 'Finale', title: 'L\'alerte de 22 h 14', mins: 38,
    pitch: 'Synthèse opérationnelle et mission Boss : rétablir la collecte, corréler l\'attaque multi-sources, déployer la détection et contenir via SOAR.',
    learn: [
      'Conduire une investigation SIEM complète de bout en bout sous contrainte réaliste',
      'Combiner dépannage collecteur Linux (TLS + NTP), normalisation ECS, chasse KQL, Sigma et réponse SOAR',
      'Vérifier qu\'aucun angle mort ne subsiste après le confinement de l\'incident',
    ],
    scenes: [
      say('22 h 14 : tout converge en même temps', `
        <p>Tu as maintenant tous les outils d'un responsable SIEM : les sources Windows, Sysmon, Linux, réseau et cloud ; la collecte TLS et la discipline NTP ; la normalisation ECS/OCSF ; la chasse KQL ; les règles Sigma sans faux positifs ; l'UEBA, le SOAR et la conformité NIS2.</p>
        <p>Ce soir à 22 h 14, le téléphone d'astreinte sonne. Une panne du collecteur Linux <code>log01</code> coïncide avec une attaque active visant plusieurs comptes d'Aurora. À toi de tout remettre d'équerre, de prouver la chaîne d'attaque et de contenir l'incident.</p>
        <ol class="must">
          <li><b>Rétablir la visibilité</b> : réparer <code>rsyslog</code> (TLS 6514) et <code>chrony</code> (NTP) sur <code>log01</code>, puis activer ECS sur <code>fw01</code>.</li>
          <li><b>Prouver et détecter</b> : corréler <code>SigninLogs</code> + <code>Proxy</code> en KQL (<code>join</code>) et déployer la règle Sigma Kerberoasting (<code>4769</code> + <code>0x17</code>).</li>
          <li><b>Contenir via SOAR</b> : ouvrir l'incident majeur, exécuter <code>PB-02</code> (Entra ID), <code>PB-03</code> (fw01) et <code>PB-04</code> (escalade EDR), puis marquer l'incident contenu.</li>
        </ol>
      `),
      explore('siem-8', 'siem', 'Point de situation avant d\'agir', 'Ouvre <b>Microsoft Sentinel &gt; Configuration &gt; Connecteurs de données</b> pour repérer les connecteurs en erreur avant de chasser.', {
        t: 'Consulter l\'état des connecteurs de données',
        c: L => L.ui && L.ui.route === 'sources',
      }),
      quiz('Lors d\'un incident actif où un collecteur critique est en panne et une attaque est en cours, quel ordre d\'action est le plus rigoureux ?',
        ["Isoler tout de suite tous les serveurs, puis réparer la collecte une fois l'incident clos", "Réparer la collecte et l'horloge, puis attendre le rapport complet du MSSP avant toute action", "Rétablir collecte et NTP, corréler les preuves multi-sources, couvrir l'angle mort, puis contenir"],
        2,
        "Retrouver la visibilité (collecte et horloge), prouver le périmètre en KQL, fermer l'angle mort de détection puis contenir de façon ciblée donne une réponse propre et complète. Tout isoler à l'aveugle arrête la production et détruit le contexte nécessaire pour savoir ce qui a réellement été touché. Attendre le rapport du MSSP laisse l'attaquant exfiltrer : le pilotage de la réponse reste à Aurora."),
      say('Dernier briefing avant la mission Boss', `
        <p>N'oublie pas que le terminal <code>log01</code> et le portail <b>Microsoft Defender</b> partagent exactement le même état : dès que tu répares <code>rsyslog</code> et <code>chrony</code> sur <code>log01</code>, les voyants passent au vert dans la console web et les événements <code>Syslog</code> redeviennent interrogeables en KQL.</p>
        <div class="idgrid">
          <div><b>Étape 1 — Collecte &amp; Temps</b><span>Terminal <code>log01</code> : <code>rsyslog</code> en TLS 6514 + CA Aurora, <code>chrony</code> sur <code>ntp1.aurora.local</code>.</span></div>
          <div><b>Étape 2 — Normalisation &amp; Chasse</b><span>Console SIEM : activer ECS sur <code>fw01</code>, puis exécuter le <code>join</code> entre <code>SigninLogs</code> et <code>Proxy</code>.</span></div>
          <div><b>Étape 3 — Détection &amp; SOAR</b><span>Déployer la règle Sigma Kerberoasting (<code>4769</code> + <code>0x17</code>), ouvrir l'incident, lancer <code>PB-02</code>, <code>PB-03</code>, <code>PB-04</code> et contenir.</span></div>
        </div>
      `),
      say('Post-mortem et amélioration continue après un incident SIEM', `
        <p>Une fois l'incident contenu, le travail d'ingénierie SIEM ne s'arrête pas : chaque crise laisse un enseignement concret à pérenniser dans la plateforme d'Aurora :</p>
        <ol class="must">
          <li><b>Vérifier la collecte</b> : s'assurer qu'une alerte de santé (<em>heartbeat / 0 EPS</em>) sonne désormais en moins de 5 minutes si <code>log01</code> ou <code>fw01</code> cesse d'émettre.</li>
          <li><b>Capitaliser en Sigma</b> : ajouter la nouvelle règle de détection (ex. Kerberoasting 4769 RC4) dans le dépôt Git Detection-as-Code avec ses cas de test positifs et négatifs.</li>
          <li><b>Mesurer le MTTD réel</b> : comparer l'heure du premier événement malveillant dans les journaux avec l'heure d'ouverture de l'incident pour ajuster les seuils et playbooks SOAR.</li>
          <li><b>Archiver les preuves</b> : exporter la chronologie et les requêtes KQL dans le dossier d'incident (conservation Cold WORM 365 jours conforme NIS2).</li>
        </ol>
        <div class="tip"><b>Checklist de maturité SIEM Aurora :</b> collecte chiffrée TLS/WEF 100 %, dérive NTP &lt; 10 ms, normalisation ECS/OCSF active, couverture MITRE ATT&amp;CK suivie, taux de faux positifs &lt; 20 %, archive Cold WORM 365 j et playbooks SOAR testés chaque trimestre.</div>
      `),
      mission('siem-8', 'Mission 8 (Boss) — L\'alerte de 22 h 14', 'Rétablis log01 (TLS 6514 + NTP), active ECS sur fw01, corrèle Entra + Proxy en KQL, déploie la règle Kerberoasting, ouvre l\'incident et exécute les 3 playbooks de confinement.'),
      recap([
        'Tu maîtrises désormais toute la chaîne SIEM : de la collecte chiffrée (rsyslog TLS, WEF, chrony) jusqu\'au confinement SOAR.',
        'La normalisation (ECS/OCSF), KQL et Sigma te permettent de chasser et détecter vite, sans dépendre d\'un seul éditeur.',
        'Le pilotage par les métriques (MTTD, FP%, coûts/NIS2) transforme un puits de logs en véritable outil de défense pour Aurora.',
      ]),
    ],
    cards: [
      ['Quels sont les 4 réflexes immédiats devant un incident multi-sources dans un SIEM ?', '1) Vérifier la santé de la collecte et du NTP ; 2) Corréler identité + réseau + hôtes en KQL ; 3) Déployer/affiner la détection ; 4) Contenir via SOAR et documenter.'],
      ['Pourquoi faut-il vérifier le statut NTP lors d\'une enquête multi-sources ?', 'Une dérive d\'horloge fausse la chronologie d\'attaque et fait échouer les corrélations sur fenêtre temporelle.'],
      ['Comment prouver qu\'une compromission Entra ID a mené à une exfiltration réseau ?', 'En joignant (join on User) les connexions Entra ID à risque (SigninLogs) avec les gros transferts sortants du proxy (Proxy) ou du pare-feu.'],
      ['Quels trois playbooks SOAR complémentaires permettent de contenir un compte compromis avec exfiltration et mouvement latéral ?', 'Révocation des sessions Entra ID, blocage de l\'IP malveillante sur le pare-feu et escalade d\'isolement du poste vers l\'EDR.'],
      ['Pourquoi un post-mortem d\'incident SIEM doit-il toujours inclure la création ou l\'affinage d\'une règle Sigma ?', 'Pour capitaliser sur l\'incident et garantir que la même technique d\'attaque sera détectée automatiquement la prochaine fois.'],
      ['Qu\'est-ce que le Detection-as-Code ?', 'La gestion des règles SIEM/Sigma dans un dépôt Git avec revue de code, tests automatisés sur jeux d\'événements et déploiement continu.'],
      ['Qu\'est-ce que le verrouillage WORM (Object Lock) sur une archive SIEM Cold ?', 'Un mécanisme empêchant toute modification ou suppression des journaux archivés pendant la durée légale (ex. 365 jours NIS2).'],
    ],
  },
];
})(typeof window !== 'undefined' ? window : globalThis);
