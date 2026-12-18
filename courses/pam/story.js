(function (G) {
'use strict';
const P = G.PAM;
const LABS = G.LABS;
const lab = n => LABS[n - 1];

G.COURSE = {
  termBanner: G.ENGINE.termBanner,
  ach: [
    ['pam-cles', 'Trousseau compté', 'Ramener les groupes protégés d’aurora.local à trois titulaires et effacer les orphelins d’AdminSDHolder.'],
    ['pam-laps', 'Un secret par machine', 'Déployer Windows LAPS chiffré sur les serveurs et le mot de passe DSRM des contrôleurs.'],
    ['pam-coffre', 'Double clé', 'Mettre un compte de base de données sous double contrôle et mot de passe à usage unique.'],
    ['pam-silo', 'Tier 0 cloisonné', 'Confiner les administrateurs du domaine aux PAW et aux contrôleurs grâce à un silo d’authentification.'],
    ['pam-gmsa', 'Service sans mot de passe', 'Remplacer un compte de service kerberoastable par un gMSA sans interrompre la billetterie.'],
    ['pam-pim', 'Juste à temps', 'Supprimer l’accès permanent au rôle Administrateur général et l’encadrer par PIM et une revue d’accès.'],
    ['pam-ssh', 'Root à la carte', 'Remplacer un sudo sans limite par une règle stricte et des certificats SSH de huit heures.'],
    ['pam-boss', 'Nuit tenue', 'Couper un prestataire compromis sur six plans à la fois et resceller l’accès d’urgence.'],
  ],
  missionAch: { 'pam-1': 'pam-cles', 'pam-2': 'pam-laps', 'pam-3': 'pam-coffre', 'pam-4': 'pam-silo', 'pam-5': 'pam-gmsa', 'pam-6': 'pam-pim', 'pam-7': 'pam-ssh', 'pam-8': 'pam-boss' },
};

const say = (t, b) => ({ k: 'say', t, b: b.split('\n').map(s => (s.startsWith('<') ? s : '<p>' + s + '</p>')).join('') });
const q = (qq, o, a, e, guess) => ({ k: 'quiz', q: qq, o, a, e, try: !!guess });
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const mission = n => ({ k: 'mission', lab: lab(n).id, t: 'Mission ' + n + ' · ' + lab(n).title, b: lab(n).hints[0] });
const explore = (n, console, t, b, goal, c) => ({ k: 'explore', lab: 'pam-' + n, console, t, b, goal: { t: goal, c } });
const recap = pts => ({ k: 'recap', pts });
const chapters = G.CHAPTERS = [];
function chapter(title, mins, pitch, learn, scenes, cards) {
  const i = chapters.length;
  chapters.push({ id: 'c' + i, name: i === 0 ? 'Prologue' : i === 11 ? 'Finale' : 'Chapitre ' + i, title, mins, pitch, learn, scenes, cards });
}

/* ===================================================================== PROLOGUE */
chapter('Les clés du stade', 10, 'Un rapport d’audit de trois pages, et 31 comptes qui peuvent tout faire chez Aurora.',
  ['Définir un compte à privilèges', 'Repérer les quatre familles de comptes à risque', 'Situer les briques d’une démarche PAM'], [
  say('Lundi 14 décembre, 10 h 10', `Le derby est demain soir. Karim pose sur ton bureau le rapport du cabinet d’audit mandaté par l’assureur cyber d’Aurora. Trois pages, une seule phrase soulignée : « 31 comptes disposent de privilèges permettant de prendre le contrôle du système d’information, dont 22 de façon permanente. »
Dans la liste, tu reconnais ton propre compte d’administration, celui de Sofiane, mais aussi le compte quotidien de Karim, un ancien administrateur parti en mai, le prestataire d’infogérance Ondalis, un compte de copieur et le mot de passe d’administrateur local commun à tous les serveurs depuis 2021.
« L’assureur veut un plan avant le renouvellement de janvier, dit Karim. Et moi, je veux dormir le soir du match. » Ce cours suit les semaines où tu as repris ces comptes un par un, jusqu’à la nuit où l’un d’eux a été volé.`),
  q('Selon toi, lequel de ces comptes pèse le plus lourd dans le risque relevé par l’auditeur ?', [
    'Le compte d’administration du domaine de Quentin, utilisé chaque jour pour les tâches courantes',
    'Le mot de passe d’administrateur local identique sur tous les serveurs depuis 2021',
    'Le compte de service du copieur de l’accueil, membre depuis 2019 d’un groupe d’opérateurs du domaine',
  ], 1, 'Le mot de passe local partagé est le pire : volé sur un seul serveur, il ouvre tous les autres sans laisser de trace d’authentification de domaine, c’est le mouvement latéral décrit par MITRE ATT&amp;CK T1078.003. Le compte de Quentin est très privilégié mais nominatif et surveillé. Le copieur est un vrai problème, mais il ne donne pas d’emblée tous les serveurs. Tout le chapitre LAPS part de là.', true),
  say('Qu’est-ce qu’un compte à privilèges ?', `<p>Un compte est <b>à privilèges</b> dès qu’il peut modifier la sécurité d’autres comptes, de systèmes ou de données au-delà de son propre périmètre. Ce n’est pas une question d’intitulé : <code>svc-scan</code>, membre du groupe <i>Account Operators</i>, en est un.</p>
<div class="idgrid"><div><b>Comptes humains d’administration</b><span>adm-ql01, adm-sb01 : nominatifs, séparés du compte quotidien.</span></div><div><b>Comptes partagés</b><span>Administrateur local, root, admin du pare-feu, sa SQL : plusieurs personnes, un seul secret.</span></div><div><b>Comptes de service</b><span>svc-billet, svc-backup : utilisés par des programmes, rarement surveillés, mots de passe éternels.</span></div><div><b>Comptes cloud</b><span>Rôles Entra ID, comptes d’urgence, identités d’applications.</span></div></div>
<p>Le Verizon DBIR 2025 classe encore l’abus d’identifiants parmi les premiers vecteurs d’accès initial. Un attaquant n’exploite pas une faille quand un mot de passe d’administrateur suffit.</p>`),
  game('sort', 'Privilégié ou pas ?', 'Classe chaque compte d’Aurora selon le pouvoir qu’il donne réellement.', {
    cats: ['À privilèges', 'Standard'],
    items: [
      ['adm-ql01, membre de Domain Admins', 0, 'Il contrôle tout le domaine.'],
      ['svc-scan, membre d’Account Operators', 0, 'Account Operators crée et modifie des comptes du domaine : privilège élevé, sans en avoir l’air.'],
      ['thomas, commercial, membre de Commerce', 1, 'Aucun droit d’administration… tant qu’on ne l’imbrique pas dans un groupe d’administration.'],
      ['Administrator local de SRV-VENTE01', 0, 'Contrôle total de la machine, et de toutes celles qui partagent son mot de passe.'],
      ['urgence01@aurorasport.onmicrosoft.com', 0, 'Compte d’accès d’urgence, administrateur général du locataire.'],
      ['lea.fontaine, compte de messagerie de Léa', 1, 'Compte quotidien : il ne doit porter aucun rôle d’administration.'],
      ['root sur web01', 0, 'Super-utilisateur Linux.'],
    ],
  }),
  say('Une démarche en quatre temps', `<ol class="must"><li><b>Inventorier</b> : qui détient quoi, réellement, en suivant les imbrications et les droits indirects.</li><li><b>Réduire</b> : retirer, désactiver, remplacer un compte de service par un gMSA, un mot de passe local par LAPS.</li><li><b>Encadrer l’usage</b> : privilège juste à temps (PIM), emprunt sous double contrôle (coffre), postes d’administration dédiés, silos.</li><li><b>Tracer et réviser</b> : sessions enregistrées, revues d’accès, procédure de bris de glace testée.</li></ol>
<div class="tip">Le PAM (<i>Privileged Access Management</i>) n’est pas un produit : c’est l’ensemble de ces contrôles. Le coffre-fort n’en est qu’une brique, et pas la première.</div>`),
  say('La boîte à outils, en une ligne chacun', `<p>LAPS et les gMSA (cours AD), PIM (cours Entra) : tu les connais. Trois outils sont nouveaux.</p>
<div class="idgrid"><div><b>Coffre-fort PAM</b><span>Garde les mots de passe partagés et les change lui-même après usage : la rotation. Un secret vu hier ne vaut plus rien.</span></div><div><b>Bastion</b><span>Serveur de passage obligé vers les équipements sensibles. Il ouvre la session sans te montrer le secret et l’enregistre, comme une caméra.</span></div><div><b>Certificat SSH</b><span>Clé SSH signée par l’autorité d’Aurora, valable huit heures. À l’échéance, elle n’ouvre plus rien.</span></div></div>`),
  game('match', 'À chaque problème son outil', 'Associe chaque situation d’Aurora à la mesure qui la traite à la racine.', {
    pairs: [
      ['Même mot de passe d’administrateur local partout', 'Windows LAPS'],
      ['Administrateur général permanent dans Entra', 'PIM : attribution éligible'],
      ['Mot de passe admin du pare-feu connu de trois équipes', 'Coffre-fort avec rotation'],
      ['Compte de service avec SPN et mot de passe de 2020', 'Compte gMSA'],
      ['Clé SSH d’un prestataire jamais révoquée', 'Certificats SSH de courte durée'],
    ],
  }),
  say('Ce que tu vas faire', `Huit missions jalonnent le cours. Tu travailleras surtout au terminal : PowerShell sur <b>PAW-QL01</b>, ton poste d’administration Tier 0, et bash sur le <b>bastion</b> et <b>web01</b>. Deux consoles complètent l’atelier : le coffre-fort PAM d’Aurora et le portail Privileged Identity Management du centre d’administration Microsoft Entra.
Chaque mission vérifie l’état réel du système. Une commande qui affiche « OK » sans rien changer ne coche rien, et une erreur de syntaxe dans sudoers t’enferme dehors comme sur un vrai serveur.`),
  recap(['Un compte est à privilèges par ce qu’il peut faire, pas par son nom.', 'Quatre familles : humains d’administration, comptes partagés, comptes de service, rôles cloud.', 'PAM = inventorier, réduire, encadrer l’usage, tracer et réviser.']),
], [
  ['Qu’est-ce qu’un compte à privilèges ?', 'Un compte qui peut modifier la sécurité d’autres comptes, de systèmes ou de données au-delà de son propre périmètre.'],
  ['Pourquoi un mot de passe d’administrateur local partagé est-il dangereux ?', 'Volé sur une machine, il ouvre toutes les autres (mouvement latéral, T1078.003).'],
  ['Quelles sont les quatre familles de comptes à privilèges ?', 'Comptes humains d’administration, comptes partagés, comptes de service, rôles et comptes cloud.'],
  ['Le PAM est-il un produit ?', 'Non : c’est un ensemble de contrôles (inventaire, réduction, encadrement, traçabilité) dont le coffre-fort n’est qu’une brique.'],
  ['Account Operators est-il un groupe sensible ?', 'Oui : il crée et modifie des comptes du domaine. Il doit rester vide.'],
  ['Qu’est-ce qu’un bastion ?', 'Un serveur de passage obligé vers les systèmes sensibles, qui ouvre la session sans révéler le secret et l’enregistre.'],
]);

/* ===================================================================== CHAPITRE 1 */
chapter('L’inventaire des groupes protégés', 38, 'Domain Admins n’est que la partie visible : imbrications, AdminSDHolder et orphelins.',
  ['Mesurer l’appartenance récursive aux groupes protégés', 'Comprendre AdminSDHolder, SDProp et adminCount', 'Nettoyer les orphelins sans toucher au compte de secours'], [
  say('Les groupes qui comptent', `<p>Active Directory désigne une liste de <b>groupes protégés</b> dont les membres contrôlent le domaine : <code>Administrators</code>, <code>Domain Admins</code>, <code>Enterprise Admins</code>, <code>Schema Admins</code>, les groupes d’opérateurs (<code>Account Operators</code>, <code>Server Operators</code>, <code>Backup Operators</code>, <code>Print Operators</code>), <code>Domain Controllers</code>, <code>Key Admins</code>, <code>Enterprise Key Admins</code>, <code>Read-only Domain Controllers</code>, <code>Replicator</code>, ainsi que les comptes <code>Administrator</code> et <code>krbtgt</code>.</p>
<p>Un membre <b>indirect</b> compte autant qu’un membre direct. Thomas n’apparaît pas dans Domain Admins, mais il est dans <code>Support-N2</code>, lui-même imbriqué dans <code>Administrators</code> depuis 2019.</p>
<pre class="cfgx">Get-ADGroupMember -Identity "Domain Admins" -Recursive
Get-ADGroupMember -Identity Administrators</pre>`),
  say('AdminSDHolder et SDProp', `<p>Pour éviter qu’une délégation d’OU ne donne la main sur un administrateur, AD protège ces comptes. Toutes les 60 minutes, le processus <b>SDProp</b> du contrôleur détenteur du rôle PDC copie le descripteur de sécurité de l’objet <code>CN=AdminSDHolder,CN=System</code> sur chaque membre des groupes protégés. Il pose <code>adminCount = 1</code> et <b>coupe l’héritage</b> des permissions.</p>
<p>Le piège : quand le compte sort du groupe, SDProp ne défait rien. <code>adminCount</code> reste à 1, l’héritage reste coupé. Ces <b>orphelins</b> échappent aux délégations normales (le Service Desk ne peut plus réinitialiser le mot de passe de Thomas) et brouillent l’inventaire : un <code>adminCount = 1</code> ne prouve pas un privilège actuel.</p>
<pre class="cfgx">Get-ADUser -Filter 'adminCount -eq 1' -Properties adminCount,LastLogonDate
Set-ADUser -Identity thomas -Clear adminCount
dsacls "CN=Thomas Morel,OU=Commerce,OU=Personnel,DC=aurora,DC=local" /P:N</pre>`),
  q('Tu retires Léa du groupe Support-N2 imbriqué dans Administrators. Que vaut son attribut adminCount une heure plus tard ?', [
    'Toujours 1, et l’héritage de son compte reste coupé',
    '0, car SDProp recalcule et efface la marque',
    'Vide, car l’attribut est supprimé avec l’appartenance',
  ], 0, 'SDProp pose la marque mais ne la retire jamais : c’est à l’administrateur d’effacer <code>adminCount</code> et de réactiver l’héritage (<code>dsacls … /P:N</code>). Croire que SDProp « nettoie » est l’erreur la plus fréquente ; l’attribut n’est pas non plus lié à l’appartenance, rien ne le supprime automatiquement.'),
  game('pmPath', 'Couper les chemins vers le Tier 0', 'Repère les relations qui ne servent qu’à l’attaquant.'),
  say('Dormants, partis, secours', `<p>Un compte d’administration sans connexion depuis 90 jours n’a souvent plus de titulaire : <code>adm-ff01</code> appartient à François, parti en mai. Il se repère ainsi :</p>
<pre class="cfgx">Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly |
  Where-Object { $_.SamAccountName -like 'adm-*' }</pre>
<p>Exception assumée : le compte intégré <code>Administrator</code> (RID 500) sert de <b>compte de secours</b>. Son mot de passe long est sous enveloppe scellée ; il ne s’est pas connecté depuis 162 jours, et c’est exactement ce qu’on attend. Le désactiver « parce qu’il dort » supprimerait la seule porte de sortie si Kerberos ou un silo se bloquait.</p>
<div class="tip">Enterprise Admins et Schema Admins doivent être <b>vides</b> en temps normal : on y ajoute un compte le temps d’une opération de forêt, puis on le retire.</div>`),
  q('Pendant le ménage, que faire du compte Administrator, inactif depuis 162 jours et membre de Domain Admins ?', [
    'Le laisser actif et membre : c’est le compte de secours sous enveloppe',
    'Le désactiver, puisque personne ne s’en sert au quotidien depuis plus de cinq mois',
    'Le retirer de Domain Admins et lui donner un rôle délégué',
  ], 0, 'Un compte de secours dort par conception : on surveille ses connexions, on teste l’enveloppe, mais on ne le désactive pas. Le désactiver ou le dépouiller de ses droits supprime la seule issue si l’authentification des comptes nominatifs se bloque (silo mal réglé, panne de PKI). Un rôle délégué n’a aucun sens pour un compte de dernier recours.'),
  game('order', 'Le ménage, dans l’ordre', 'Remets les étapes dans un ordre qui ne casse rien.', {
    items: [
      'Mesurer l’appartenance récursive de chaque groupe protégé',
      'Retirer les imbrications et les membres sans titulaire',
      'Désactiver les comptes d’administration orphelins',
      'Effacer adminCount et réactiver l’héritage des anciens membres',
      'Exporter le rapport des comptes encore marqués',
    ],
  }),
  say('Avant de lancer la mission', `Tu as tout ce qu’il faut : <code>Get-ADGroupMember -Recursive</code> pour voir, <code>Remove-ADGroupMember -Confirm:$false</code> et <code>Disable-ADAccount</code> pour réduire, <code>Set-ADUser -Clear adminCount</code> et <code>dsacls /P:N</code> pour réparer, <code>Export-Csv</code> pour prouver.
Un pipeline évite de répéter dix fois la même ligne : <code>"thomas","lea" | ForEach-Object { Set-ADUser -Identity $_ -Clear adminCount }</code>.`),
  mission(1),
  recap(['Les groupes protégés se mesurent en récursif : une imbrication vaut une appartenance.', 'SDProp pose adminCount=1 et coupe l’héritage toutes les 60 min, sans jamais nettoyer.', 'Enterprise Admins et Schema Admins restent vides ; le compte de secours reste actif et dormant.']),
], [
  ['Toutes les combien SDProp s’exécute-t-il par défaut ?', 'Toutes les 60 minutes, sur le contrôleur détenteur du rôle PDC.'],
  ['Que fait SDProp sur un membre de groupe protégé ?', 'Il applique le descripteur d’AdminSDHolder, pose adminCount=1 et désactive l’héritage.'],
  ['Comment réactiver l’héritage d’un ancien membre protégé ?', 'dsacls "<DN>" /P:N, après Set-ADUser -Clear adminCount.'],
  ['Quelle commande liste les membres directs et indirects de Domain Admins ?', 'Get-ADGroupMember -Identity "Domain Admins" -Recursive'],
  ['Que doivent contenir Enterprise Admins et Schema Admins en temps normal ?', 'Personne : on les remplit le temps d’une opération de forêt.'],
  ['Comment trouver les comptes sans connexion depuis 90 jours ?', 'Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly'],
]);

/* ===================================================================== CHAPITRE 2 */
chapter('Moins de privilège, moins longtemps', 28, 'Le privilège permanent est une dette : chaque heure compte.',
  ['Distinguer accès permanent, juste à temps et zéro privilège permanent', 'Relier tiering, PAW et modèle d’accès d’entreprise', 'Mesurer l’exposition en heures-privilège'], [
  say('Trois façons de détenir un droit', `<div class="duo"><div><h4>Permanent</h4><p>Le droit est actif en continu. Un jeton volé un dimanche à 3 h fonctionne aussitôt. C’est l’état de 22 comptes chez Aurora.</p></div><div><h4>Juste à temps (JIT)</h4><p>L’administrateur est <b>éligible</b> : il active le droit pour une durée bornée, avec MFA, justification, parfois approbation. Entre deux activations, voler son compte ne donne rien.</p></div></div>
<p>Le stade ultime s’appelle <b>zéro privilège permanent</b> (<i>Zero Standing Privileges</i>) : aucun humain ne détient de droit d’administration au repos, hormis les comptes d’urgence. Tout passe par une élévation tracée.</p>`),
  q('Un administrateur éligible au rôle Administrateur général se fait voler son mot de passe et son jeton de session un soir où il n’a rien activé. Que peut faire l’attaquant ?', [
    'Tout ce que permet le rôle, puisque l’éligibilité vaut attribution',
    'Demander une activation, qui exigera MFA et, si réglée, une approbation',
    'Rien du tout, un compte éligible ne peut même plus se connecter',
  ], 1, 'L’éligibilité n’accorde rien tant qu’on n’active pas : l’attaquant doit passer l’activation, avec MFA et éventuellement approbation, ce qui laisse une chance de le bloquer et une trace. Il garde pourtant les droits ordinaires du compte, qui peut se connecter : « rien du tout » est faux, et l’éligibilité n’est pas une attribution active.', true),
  say('Tiers, PAW et modèle d’accès', `<p>Le cours AD a posé le <b>modèle en tiers</b> : Tier 0 (ce qui contrôle l’identité : contrôleurs, PKI, Entra Connect), Tier 1 (serveurs et applications), Tier 2 (postes). Microsoft l’a fait évoluer en <b>modèle d’accès d’entreprise</b> (plan de contrôle, plan de gestion, plan de données), et l’ANSSI le décline dans ses recommandations sur l’administration sécurisée des SI.</p>
<p>Un principe ne change pas : un compte d’un niveau ne s’authentifie jamais sur un système d’un niveau inférieur, et on administre depuis un <b>poste d’administration dédié</b> (PAW). C’est pour cela que ta console PowerShell tourne sur <code>PAW-QL01</code> et non sur ton portable de bureau.</p>`),
  game('pmJit', 'Heures-privilège', 'Choisis la forme d’attribution de chaque titulaire.'),
  say('Juste assez, pas seulement juste à temps', `<p>Le JIT borne la <b>durée</b>. Il faut aussi borner l’<b>étendue</b> : c’est le principe du <b>moindre privilège</b>, chacun reçoit le minimum de droits qu’exige sa tâche. Concrètement :</p><ul><li>un rôle Entra précis plutôt qu’Administrateur général (Administrateur du support technique pour réinitialiser des mots de passe) ;</li><li>une délégation sur une OU plutôt que Domain Admins ;</li><li>sous Windows, <b>JEA</b> (<i>Just Enough Administration</i>) publie un point de terminaison PowerShell qui n’expose que quelques cmdlets, exécutées sous un compte virtuel ;</li><li>sous Linux, une règle sudo limitée à des commandes exactes.</li></ul>
<div class="tip">JIT + étendue minimale : c’est la combinaison qui ramène un vol d’identifiants à un incident gérable.</div>`),
  q('Hugo doit seulement réinitialiser des mots de passe d’utilisateurs dans Entra ID. Quelle attribution choisir ?', [
    'Administrateur d’utilisateurs, actif en permanence pour ne pas le ralentir',
    'Administrateur général éligible, activable deux heures avec MFA',
    'Administrateur du support technique, éligible et activable avec MFA',
  ], 2, 'Le rôle Administrateur du support technique suffit pour réinitialiser les mots de passe des non-administrateurs, et l’éligibilité limite la durée. Administrateur général éligible borne la durée mais pas l’étendue : deux heures de contrôle total. Administrateur d’utilisateurs en permanence donne plus que nécessaire et sans limite de temps.'),
  game('pick', 'Juste assez ?', 'Pour chaque besoin, retiens la mesure qui borne à la fois la durée et l’étendue.', {
    rounds: [
      { p: 'Sofiane doit redémarrer le service d’impression de SRV-FICHIERS01 deux fois par mois.', o: ['Membre de Server Operators', 'Point de terminaison JEA exposant Restart-Service sur ce service', 'Administrateur local permanent du serveur'], a: 1, w: 'JEA n’expose que la cmdlet nécessaire. Server Operators est un groupe protégé du domaine, et l’administration locale permanente ouvre bien plus que le spouleur.' },
      { p: 'Ondalis intervient sur fw01 deux nuits par mois.', o: ['Session ouverte par le bastion du coffre, sans voir le mot de passe, valable 8 h et enregistrée', 'Compte nominatif permanent sur fw01', 'Mot de passe admin transmis par courriel avant chaque intervention'], a: 0, w: 'Le coffre ouvre la session sans révéler le secret, pour une durée bornée et avec enregistrement. Les deux autres laissent un secret permanent entre les mains d’un tiers.' },
      { p: 'Karim, DSI, veut « pouvoir tout voir » dans Entra pour ses comités.', o: ['Administrateur général éligible', 'Lecteur général sur son compte quotidien', 'Lecteur général sur un compte dédié, éligible'], a: 2, w: 'Lecteur général voit tout sans rien modifier ; sur un compte dédié et éligible, il ne traîne pas dans la messagerie. Administrateur général est disproportionné, et un rôle sur le compte quotidien reste exposé à l’hameçonnage.' },
    ],
  }),
  recap(['Permanent, juste à temps, zéro privilège permanent : trois niveaux de maturité.', 'Borner la durée (JIT) et l’étendue (rôle minimal, JEA, sudo précis).', 'On administre depuis une PAW, et un compte ne descend jamais d’un tier.']),
], [
  ['Que signifie « éligible » dans PIM ?', 'Le droit n’est pas actif : l’utilisateur peut l’activer pour une durée bornée, sous conditions.'],
  ['Qu’est-ce que le zéro privilège permanent ?', 'Aucun humain ne détient de droit d’administration au repos ; tout passe par une élévation tracée, hors comptes d’urgence.'],
  ['Qu’est-ce que JEA ?', 'Just Enough Administration : un point de terminaison PowerShell qui n’expose que certaines cmdlets, exécutées sous un compte virtuel.'],
  ['Une attribution permanente vaut combien d’heures-privilège par mois ?', 'Environ 730 heures, quel que soit l’usage réel.'],
  ['Depuis quel poste administre-t-on le Tier 0 ?', 'Depuis un poste d’administration dédié (PAW) du Tier 0.'],
]);

/* ===================================================================== CHAPITRE 3 */
chapter('Windows LAPS en profondeur', 42, 'Un mot de passe unique par machine, chiffré, renouvelé après chaque usage.',
  ['Configurer Windows LAPS par stratégie de groupe', 'Chiffrer les sauvegardes et protéger le DSRM', 'Régler les actions post-authentification'], [
  say('LAPS est dans Windows', `<p>Depuis la mise à jour d’avril 2023, <b>Windows LAPS</b> est intégré à Windows 10, Windows 11 et Windows Server 2019 et ultérieurs : plus d’extension MSI à déployer. L’ancien <i>Microsoft LAPS</i> est déprécié et ne s’installe plus sur Windows 11 23H2 et versions suivantes.</p>
<p>Chaque machine génère son propre mot de passe d’administrateur local, le change selon la stratégie et le sauvegarde dans <b>Active Directory</b> ou dans <b>Microsoft Entra ID</b>. Les postes d’Aurora l’utilisent depuis l’été ; les serveurs, pas encore.</p>
<pre class="cfgx">Set-LapsADComputerSelfPermission -Identity "OU=Serveurs,DC=aurora,DC=local"
Set-LapsADReadPasswordPermission  -Identity "OU=Serveurs,DC=aurora,DC=local" -AllowedPrincipals "AURORA\\LAPS-Serveurs-Lecture"</pre>
<p>La première commande laisse chaque ordinateur écrire <b>son propre</b> mot de passe ; la seconde délègue la lecture.</p>`),
  say('Les réglages de la stratégie', `<p>La GPO écrit sous <code>HKLM\\Software\\Microsoft\\Policies\\LAPS</code>. Les valeurs essentielles :</p>
<div class="idgrid"><div><b>BackupDirectory</b><span>0 désactivé, 1 Entra ID, 2 Active Directory.</span></div><div><b>PasswordLength / PasswordComplexity</b><span>Longueur de 8 à 64 ; complexité 4 = majuscules, minuscules, chiffres et caractères spéciaux. Windows 11 24H2 et Server 2025 ajoutent des phrases de passe (6 à 8).</span></div><div><b>PasswordAgeDays</b><span>Durée de vie, 30 jours par défaut.</span></div><div><b>AdministratorAccountName</b><span>Compte géré s’il ne s’agit pas de l’Administrateur intégré.</span></div></div>
<pre class="cfgx">Set-GPRegistryValue -Name LAPS-Serveurs -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" \`
  -ValueName PasswordLength -Type DWord -Value 20</pre>`),
  q('Tu as lié LAPS-Serveurs à l’OU Serveurs, mais SRV-VENTE01 journalise l’événement 10017 « Access is denied ». Quelle étape manque ?', [
    'La lecture n’a pas été déléguée au groupe LAPS-Serveurs-Lecture sur l’OU',
    'L’OU n’a pas reçu Set-LapsADComputerSelfPermission',
    'Le schéma n’a pas été étendu par Update-LapsADSchema',
  ], 1, 'L’échec d’écriture vient du droit d’auto-écriture de l’ordinateur, accordé par <code>Set-LapsADComputerSelfPermission</code> sur l’OU. La délégation de lecture concerne les humains, pas le client LAPS. Un schéma non étendu produirait une erreur différente sur les attributs <code>msLAPS-*</code> absents ; ici, le schéma est prêt depuis le cours précédent.'),
  say('Chiffrement, historique et DSRM', `<p>Avec un niveau fonctionnel de domaine <b>Windows Server 2016</b> au moins, <code>ADPasswordEncryptionEnabled=1</code> chiffre la sauvegarde. <code>ADPasswordEncryptionPrincipal</code> désigne qui peut la <b>déchiffrer</b> (Domain Admins par défaut ; pour ses serveurs Tier 1, Aurora désigne <code>LAPS-Serveurs-Lecture</code>). Lire l’attribut ne suffit plus : sans être déchiffreur autorisé, <code>Get-LapsADPassword</code> renvoie <code>DecryptionStatus : Unauthorized</code>.</p>
<p><code>ADEncryptedPasswordHistorySize</code> (jusqu’à 12) garde les anciens mots de passe chiffrés : précieux pour restaurer une sauvegarde de serveur antérieure à une rotation.</p>
<p>Sur un contrôleur de domaine, il n’y a pas de compte local… sauf le compte de <b>mode de restauration des services d’annuaire</b> (DSRM). <code>ADBackupDSRMPassword=1</code> le fait gérer par LAPS ; le chiffrement est alors obligatoire.</p>`),
  say('Après chaque usage', `<p>Un mot de passe LAPS lu par un technicien est un mot de passe <b>vu</b>. Les actions post-authentification règlent ce qui se passe quand quelqu’un s’est connecté avec le compte géré :</p>
<ul><li><code>PostAuthenticationResetDelay</code> : délai en heures (0 à 24, 24 par défaut) avant l’action ;</li><li><code>PostAuthenticationActions</code> : 1 = changer le mot de passe, 3 = changer et fermer les sessions du compte, 5 = changer et redémarrer, 11 = changer, fermer les sessions et terminer les processus restants (Windows 11 24H2, Server 2025).</li></ul>
<p>Pour forcer une rotation immédiate, deux voies : <code>Set-LapsADPasswordExpirationTime</code> depuis la PAW (la machine change au prochain cycle) ou <code>Reset-LapsPassword</code> <b>sur la machine elle-même</b>, par exemple via <code>Invoke-Command</code>.</p>`),
  game('match', 'Lire une stratégie LAPS', 'Associe chaque valeur de registre à son effet.', {
    pairs: [
      ['BackupDirectory = 2', 'Sauvegarde dans Active Directory'],
      ['ADPasswordEncryptionPrincipal', 'Qui peut déchiffrer le mot de passe'],
      ['ADBackupDSRMPassword = 1', 'Gestion du mot de passe DSRM des contrôleurs'],
      ['PostAuthenticationResetDelay = 8', 'Rotation 8 h après l’usage du compte'],
      ['ADEncryptedPasswordHistorySize = 6', 'Six anciens mots de passe conservés chiffrés'],
    ],
  }),
  q('Quentin, Tier 0, lance Get-LapsADPassword sur SRV-VENTE01 et obtient DecryptionStatus : Unauthorized. Faut-il corriger ?', [
    'Oui : un administrateur du domaine doit pouvoir déchiffrer tous les mots de passe',
    'Oui : le chiffrement a échoué côté client, il faut relancer Invoke-GPUpdate sur le serveur',
    'Non : les serveurs sont Tier 1, seul LAPS-Serveurs-Lecture déchiffre',
  ], 2, 'C’est le cloisonnement voulu : les comptes Tier 0 n’ont pas à manipuler des secrets Tier 1, et le statut prouve justement que le chiffrement fonctionne. Un Domain Admin pourrait s’ajouter au groupe, mais ce serait tracé ; ce n’est pas un droit implicite. Relancer la stratégie ne changerait rien au déchiffreur désigné.'),
  mission(2),
  recap(['Windows LAPS est intégré : auto-écriture de l’ordinateur, délégation de lecture, GPO.', 'Chiffrement (DFL 2016+) : seul le déchiffreur désigné lit le secret ; DSRM géré sur les DC.', 'Actions post-authentification : un mot de passe vu est renouvelé quelques heures plus tard.']),
], [
  ['Depuis quand Windows LAPS est-il intégré à Windows ?', 'Depuis la mise à jour cumulative d’avril 2023.'],
  ['Quelle clé de registre porte la stratégie Windows LAPS ?', 'HKLM\\Software\\Microsoft\\Policies\\LAPS'],
  ['Quel niveau fonctionnel faut-il pour chiffrer les sauvegardes dans AD ?', 'Windows Server 2016 ou supérieur.'],
  ['Que fait PostAuthenticationActions = 3 ?', 'Change le mot de passe et ferme les sessions du compte géré après le délai.'],
  ['Comment forcer une rotation depuis la PAW ?', 'Set-LapsADPasswordExpirationTime -Identity <machine>, puis traitement de la stratégie.'],
  ['Où s’exécute Reset-LapsPassword ?', 'Sur la machine gérée elle-même (par exemple via Invoke-Command).'],
]);

/* ===================================================================== CHAPITRE 4 */
chapter('Le coffre-fort : coffres et plateformes', 30, 'Ce qui reste partagé passe par un coffre qui fait tourner les secrets.',
  ['Organiser des coffres par sensibilité', 'Attribuer des droits minimaux dans un coffre', 'Régler une plateforme : rotation, vérification, usage unique'], [
  say('Ce que le coffre doit gérer', `<p>Après LAPS et avant les gMSA, il reste des secrets <b>partagés par nature</b> : l’administrateur local du pare-feu, le compte <code>sa</code> de SQL Server, l’administrateur SSO de vCenter, root sur les serveurs Linux. Le coffre-fort PAM les stocke chiffrés, décide qui peut les utiliser et les <b>change lui-même</b>.</p>
<p>Ce qu’il ne doit pas faire : gérer un administrateur local déjà sous LAPS (deux gestionnaires se contrediraient), ni héberger les comptes de service qu’un gMSA remplace. Un coffre rempli d’un vieux classeur Excel, comme le coffre <code>Partage-DSI</code> d’Aurora, donne une fausse sécurité.</p>`),
  say('Coffres et droits', `<p>Un <b>coffre</b> regroupe des comptes de même sensibilité et porte les droits. Ceux du coffre d’Aurora :</p>
<div class="idgrid"><div><b>Lister</b><span>Voir que le compte existe.</span></div><div><b>Utiliser</b><span>Ouvrir une session via le bastion sans voir le secret.</span></div><div><b>Afficher le secret</b><span>Emprunter et lire le mot de passe.</span></div><div><b>Gérer les comptes</b><span>Intégrer, modifier, changer le secret.</span></div><div><b>Approuver</b><span>Valider les demandes en double contrôle.</span></div><div><b>Gérer le coffre</b><span>Modifier membres et paramètres.</span></div></div>
<p>Le <b>double contrôle</b> exige une demande approuvée par une autre personne avant tout emprunt.</p>`),
  explore(3, 'vault', 'Créer le coffre T1-Bases', 'Dans Coffres, crée le coffre qui accueillera les comptes des bases de données Tier 1, avec double contrôle et Sofiane comme approbatrice.', 'Crée le coffre T1-Bases avec double contrôle.', L => { const s = P.vSafe(L, 'T1-Bases'); return !!s && s.approval; }),
  q('Ondalis intervient sur fw01 à travers le bastion du coffre. Quel droit lui donner sur le coffre Reseau ?', [
    'Utiliser, pour ouvrir des sessions enregistrées sans voir le mot de passe',
    'Afficher le secret, pour qu’il saisisse le mot de passe lui-même',
    'Gérer les comptes, pour qu’il change le mot de passe après intervention',
  ], 0, '« Utiliser » ouvre la session sans jamais exposer le secret : rien ne sort chez le prestataire. Afficher le secret le lui laisse en mémoire ou dans un presse-papiers. Gérer les comptes lui donnerait le pouvoir de changer, donc de connaître, le secret : c’est un droit d’administrateur du coffre, pas d’intervenant.'),
  say('Plateformes : comment un secret vit', `<p>Une <b>plateforme</b> décrit le cycle de vie d’un type de compte :</p>
<ul><li><b>Rotation</b> : le coffre change le secret tous les N jours ;</li><li><b>Vérification</b> : il contrôle régulièrement que le secret stocké ouvre encore la cible ;</li><li><b>Réconciliation</b> : si quelqu’un a changé le mot de passe à la main, un compte de réconciliation impose un nouveau secret ;</li><li><b>Usage unique</b> : le secret change à chaque restitution ;</li><li><b>Emprunt exclusif</b> : un seul emprunteur à la fois.</li></ul>
<div class="tip">Usage unique sans exclusivité est incohérent : le second emprunteur garderait un secret que la restitution du premier invalide.</div>`),
  explore(3, 'vault', 'Durcir la plateforme mssql', 'Ouvre Plateformes › mssql et règle la politique pour que chaque emprunt du compte sa reste un événement unique et exclusif.', 'Active l’usage unique et l’emprunt exclusif sur mssql.', L => L.vault.platforms.mssql.oneTime && L.vault.platforms.mssql.exclusive),
  game('sort', 'Où vit ce secret ?', 'Pour chaque compte, choisis le mécanisme qui doit le gérer.', {
    cats: ['Coffre-fort', 'Windows LAPS', 'gMSA', 'Certificat SSH'],
    items: [
      ['admin@fw01 (pare-feu PAN-OS)', 0, 'Compte local d’un équipement : le coffre le fait tourner et ouvre les sessions.'],
      ['Administrator de SRV-VENTE01', 1, 'Administrateur local Windows : LAPS génère un mot de passe propre à la machine.'],
      ['Compte du service BilletSync', 2, 'Service Windows de domaine : un gMSA, dont le domaine gère le mot de passe.'],
      ['Accès de Quentin à web01', 3, 'Accès humain SSH : certificat de courte durée signé par l’AC d’Aurora.'],
      ['sa de SRV-SQL01', 0, 'Connexion SQL partagée : coffre avec double contrôle.'],
      ['Mot de passe DSRM de SRV-AD01', 1, 'LAPS gère le DSRM des contrôleurs avec ADBackupDSRMPassword.'],
    ],
  }),
  recap(['Le coffre gère ce qui reste partagé ; LAPS, gMSA et certificats traitent le reste à la racine.', 'Droits minimaux : « Utiliser » plutôt qu’« Afficher le secret » dès qu’une session suffit.', 'Une plateforme règle rotation, vérification, réconciliation, usage unique et exclusivité.']),
], [
  ['Qu’est-ce qu’un coffre dans un PAM ?', 'Un conteneur de comptes de même sensibilité qui porte les droits d’accès.'],
  ['Différence entre « Utiliser » et « Afficher le secret » ?', 'Utiliser ouvre une session sans révéler le secret ; Afficher permet de lire le mot de passe.'],
  ['Qu’est-ce que la réconciliation ?', 'L’imposition d’un nouveau secret par un compte dédié quand celui du coffre ne fonctionne plus.'],
  ['Pourquoi ne pas intégrer un administrateur local géré par LAPS au coffre ?', 'Deux gestionnaires du même secret se contrediraient.'],
  ['Que fait le double contrôle ?', 'Il exige une demande approuvée par une autre personne avant tout emprunt.'],
]);

/* ===================================================================== CHAPITRE 5 */
chapter('Emprunter, se connecter, restituer', 34, 'Une demande, une approbation, une session enregistrée, un secret qui change.',
  ['Dérouler un emprunt sous double contrôle', 'Utiliser l’isolation et l’enregistrement de session', 'Encadrer l’accès d’un prestataire'], [
  say('Le cycle d’un emprunt', `<ol class="must"><li><b>Demande</b> : Hugo indique un motif et un ticket (<code>CHG-20431</code>) pour le compte <code>sa</code>.</li><li><b>Approbation</b> : Sofiane, approbatrice du coffre, valide avec un commentaire. Elle ne peut pas approuver ses propres demandes.</li><li><b>Emprunt</b> : dans la fenêtre accordée, Hugo emprunte ; personne d’autre ne peut emprunter en parallèle (exclusivité).</li><li><b>Restitution</b> : à la fin, le coffre change le secret (usage unique). Ce que Hugo a vu ne vaut plus rien.</li></ol>
<p>Le coffre expose aussi ce cycle en ligne de commande pour les scripts d’exploitation : sur le bastion, <code>pamctl request</code>, <code>pamctl checkout</code>, <code>pamctl checkin</code>.</p>`),
  q('Sofiane approuve la demande de Hugo à 10 h 05 pour deux heures. Hugo emprunte à 10 h 07 et restitue à 10 h 32. Que vaut le secret qu’il a lu ?', [
    'Il reste valable jusqu’à 12 h 05, fin de la fenêtre approuvée',
    'Plus rien : la restitution a déclenché la rotation à usage unique',
    'Il reste valable jusqu’à la prochaine rotation planifiée à 30 jours',
  ], 1, 'Avec l’usage unique, la restitution change le secret immédiatement : la fenêtre d’approbation borne l’emprunt, pas la validité du mot de passe. Sans usage unique, le secret vivrait jusqu’à la rotation planifiée, ce qui est précisément ce qu’on cherche à éviter pour un compte sensible.'),
  say('Se connecter sans voir', `<p>Mieux qu’emprunter : <b>se connecter</b>. Le coffre ouvre lui-même la session (RDP, SSH, interface web) depuis un serveur d’isolation et injecte le secret. L’utilisateur ne le voit jamais ; la session est <b>enregistrée</b> (vidéo et frappe clavier) et peut être <b>coupée</b> en direct.</p>
<p>L’enregistrement n’a de valeur que s’il est relu : contrôle par échantillonnage, alerte sur les commandes sensibles (<code>commit</code> sur un pare-feu, <code>net user</code>, ajout de règle), relecture systématique des sessions de prestataires.</p>`),
  explore(8, 'vault', 'Relire une session', 'Ondalis a ouvert une session sur fw01 il y a vingt-six minutes. Ouvre son enregistrement depuis Sessions et repère les commandes à examiner.', 'Ouvre la relecture de la session d’Ondalis sur fw01.', L => !!L.seen.replay),
  game('pick', 'Emprunter ou se connecter ?', 'Choisis le mode d’accès le plus sûr qui permet le travail.', {
    rounds: [
      { p: 'Hugo doit lancer une mise à jour de schéma avec SQL Server Management Studio sur SRV-SQL01.', o: ['Se connecter via le coffre (session RDP isolée et enregistrée)', 'Emprunter le secret de sa et le saisir depuis son poste', 'Demander à Sofiane de lui dicter le mot de passe'], a: 0, w: 'La session isolée injecte le secret et enregistre l’intervention. Saisir le secret depuis un poste Tier 2 l’expose ; le dicter contourne toute traçabilité.' },
      { p: 'Un script de sauvegarde nocturne doit s’authentifier sur le NAS.', o: ['Une connexion interactive enregistrée chaque nuit', 'Le mot de passe en clair dans le script', 'Une récupération du secret par l’API du coffre au lancement, avec identité de machine'], a: 2, w: 'Un programme récupère le secret à l’exécution sous une identité de machine dédiée, sans le stocker. Le mot de passe en clair dans un script est la fuite classique ; une session interactive n’a pas de sens pour un traitement automatique.' },
      { p: 'Le pare-feu doit être reconfiguré en urgence alors que le serveur d’isolation est en panne.', o: ['Désactiver le double contrôle du coffre Reseau', 'Emprunter le secret avec approbation, puis restituer pour rotation', 'Créer un compte local permanent sur fw01'], a: 1, w: 'L’emprunt avec approbation reste tracé et la restitution renouvelle le secret. Désactiver le double contrôle ou créer un compte permanent laisse une porte ouverte après l’urgence.' },
    ],
  }),
  say('Les prestataires', `<p>Un tiers n’a jamais d’accès permanent. Chez Aurora, la règle devient :</p><ul><li>droit <b>Utiliser</b> seulement, jamais Afficher le secret ;</li><li>expiration courte (4 ou 8 h) adossée au ticket d’intervention ;</li><li>enregistrement obligatoire et relecture à la clôture ;</li><li>à la fin du contrat, retrait des droits et rotation de tout ce qu’il a pu voir.</li></ul>
<div class="tip">Le contrat d’infogérance doit prévoir ces règles : un prestataire qui refuse l’enregistrement de ses sessions n’intervient pas sur le Tier 0.</div>`),
  q('À quel moment relire les sessions d’un prestataire pour qu’elles servent vraiment ?', [
    'Une fois par an, au moment de l’audit des comptes à privilèges',
    'Seulement quand un incident est signalé sur l’équipement concerné',
    'À la clôture de chaque intervention, avec alerte sur commandes sensibles',
  ], 2, 'Une relecture à la clôture, aidée par des alertes sur les commandes sensibles, détecte un abus tant qu’il est encore réparable. Attendre l’audit annuel ou un incident revient à découvrir une règle « allow any » des semaines plus tard, comme celle qu’Ondalis vient de publier sur fw01.'),
  mission(3),
  recap(['Demande, approbation, emprunt exclusif, restitution avec rotation : le secret vu meurt aussitôt.', 'Se connecter via le coffre vaut mieux qu’emprunter : secret injecté, session enregistrée et coupable.', 'Prestataires : Utiliser seulement, accès borné, enregistrement relu à la clôture.']),
], [
  ['Qui peut approuver une demande en double contrôle ?', 'Un approbateur du coffre autre que le demandeur.'],
  ['Que se passe-t-il à la restitution avec un mot de passe à usage unique ?', 'Le coffre change immédiatement le secret.'],
  ['Quel est l’avantage d’une session isolée ?', 'Le secret est injecté sans être vu, la session est enregistrée et peut être coupée.'],
  ['Quels droits donner à un prestataire sur un coffre ?', 'Utiliser seulement, avec expiration courte et enregistrement.'],
  ['Quand relire une session de prestataire ?', 'À la clôture de chaque intervention, aidé d’alertes sur les commandes sensibles.'],
]);

/* ===================================================================== CHAPITRE 6 */
chapter('Isoler le Tier 0', 40, 'Protected Users, stratégies et silos : le KDC refuse ce que l’habitude autorise.',
  ['Appliquer Protected Users aux comptes d’administration', 'Construire une stratégie et un silo d’authentification', 'Activer les revendications et le blindage Kerberos'], [
  say('Pourquoi isoler', `<p>Quand <code>adm-ql01</code> ouvre une session sur <code>PC-LEA</code>, son ticket Kerberos et, selon le protocole, son empreinte NTLM restent dans la mémoire du poste. Quiconque obtient les droits d’administration de ce poste Tier 2 peut les extraire (MITRE ATT&amp;CK T1003) et devenir administrateur du domaine.</p>
<p>La règle « un compte T0 ne se connecte que sur du T0 » ne tient pas par la discipline : un soir d’astreinte, on dépanne avec ce qu’on a. Il faut que le <b>contrôleur de domaine refuse</b>.</p>`),
  q('Que retire l’appartenance au groupe Protected Users à un compte d’administration humain ?', [
    'L’authentification NTLM, la délégation Kerberos et les chiffrements DES et RC4',
    'Le droit d’ouvrir une session interactive sur les serveurs membres',
    'La possibilité d’utiliser une carte à puce ou une clé FIDO2 pour se connecter',
  ], 0, 'Protected Users interdit NTLM, la délégation (contrainte ou non), DES et RC4 dans la pré-authentification, et limite le TGT à 4 heures sans renouvellement. Il n’interdit pas les connexions interactives, rôle des silos, et n’empêche aucune méthode forte comme la carte à puce.', true),
  say('Stratégies et silos d’authentification', `<p>Depuis le niveau fonctionnel Windows Server 2012 R2, deux objets s’ajoutent :</p>
<div class="duo"><div><h4>Stratégie d’authentification</h4><p>Règles appliquées par le KDC : durée du TGT (<code>UserTGTLifetimeMins</code>), conditions sur l’appareil depuis lequel le compte s’authentifie (<code>UserAllowedToAuthenticateFrom</code>).</p></div><div><h4>Silo</h4><p>Un ensemble de comptes utilisateurs, ordinateurs et services qui partagent des stratégies. Un compte en fait partie s’il est <b>accordé</b> et <b>assigné</b>.</p></div></div>
<pre class="cfgx">New-ADAuthenticationPolicy -Name T0-Admins -UserTGTLifetimeMins 240 -Enforce
New-ADAuthenticationPolicySilo -Name T0-Silo -UserAuthenticationPolicy T0-Admins \`
  -ComputerAuthenticationPolicy T0-Admins -ServiceAuthenticationPolicy T0-Admins -Enforce
Grant-ADAuthenticationPolicySiloAccess -Identity T0-Silo -Account adm-ql01
Set-ADAccountAuthenticationPolicySilo -Identity adm-ql01 -AuthenticationPolicySilo T0-Silo -AuthenticationPolicy T0-Admins</pre>`),
  say('La condition sur l’appareil', `<p>La restriction s’exprime en SDDL conditionnel : « l’appareil doit appartenir au silo T0-Silo ».</p>
<pre class="cfgx">Set-ADAuthenticationPolicy -Identity T0-Admins -UserAllowedToAuthenticateFrom \`
  'O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == "T0-Silo"))'</pre>
<p>Pour évaluer cette condition, le KDC doit savoir <b>depuis quel appareil</b> la demande arrive. Une demande Kerberos ordinaire ne le dit pas : il faut un échange un peu différent, que tu vas dérouler.</p>`),
  game('exchange', 'La requête blindée', 'adm-ql01 ouvre sa session sur PAW-QL01, membre du silo. Avance message par message.', {
    names: ['PAW-QL01', 'SRV-AD01 · KDC'],
    intro: 'Le silo est appliqué. Clique sur « Message suivant ».',
    steps: [
      { from: 0, label: 'TGT de l’ordinateur', detail: 'PAW-QL01$ s’authentifie, comme chaque machine du domaine', text: 'Au démarrage, la PAW obtient son propre TGT avec le compte ordinateur <code>PAW-QL01$</code>. Ce ticket prouve que la demande vient bien de cette machine.' },
      { from: 0, label: 'Demande blindée de adm-ql01', detail: 'enveloppée dans le TGT de la PAW (FAST)', text: 'La demande de TGT d’adm-ql01 voyage <b>à l’intérieur</b> d’un tunnel chiffré avec le ticket de la PAW : c’est le <b>blindage Kerberos</b> (<i>armoring</i>, ou FAST). Elle porte les <b>revendications</b> de l’appareil : des attributs certifiés par le domaine, dont « je suis dans T0-Silo ».' },
      { from: 1, label: 'TGT de 240 minutes', detail: 'revendication AuthenticationSilo == T0-Silo : condition remplie', text: 'Le KDC lit les revendications, évalue la condition de T0-Admins et délivre un TGT de quatre heures. Depuis <code>PC-LEA</code>, hors silo, ou depuis une PAW sans blindage, la revendication manque : TGT refusé, événement <b>4820</b> sur le contrôleur.' },
    ],
  }),
  say('Activer le blindage des deux côtés', `<p>Revendications et blindage s’activent par deux paramètres de stratégie de groupe, réglés via <code>EnableCbacAndArmor</code> :</p><ul><li>côté contrôleurs : « Prise en charge des revendications, de l’authentification composée et du blindage Kerberos par le KDC » ;</li><li>côté clients (PAW <b>et</b> contrôleurs) : « Prise en charge des revendications, de l’authentification composée et du blindage Kerberos par le client Kerberos ».</li></ul>
<p>Un client oublié n’envoie pas de demande blindée : le KDC refuse et journalise l’événement <b>4820</b>, même depuis une PAW du silo.</p>`),
  q('Après avoir appliqué le silo, adm-ql01 ne peut plus se connecter à PAW-QL01, pourtant membre du silo. Quelle est la cause la plus probable ?', [
    'Le client Kerberos de la PAW ne fournit pas de requête blindée',
    'Protected Users interdit les connexions sur les postes Windows 11',
    'Le TGT de 240 minutes est trop court pour ouvrir une session',
  ], 0, 'Sans blindage côté client, le KDC ne reçoit pas les revendications de l’appareil et ne peut pas prouver qu’il est dans le silo : il refuse (4820). Protected Users n’empêche pas les connexions sur Windows 11, et une durée de TGT de 240 minutes n’empêche pas l’ouverture de session.'),
  say('Garder une porte', `<p>Un silo mal réglé bloque les administrateurs du domaine : précisément ceux qui pourraient le corriger. D’où trois précautions :</p><ol class="must"><li>commencer <b>sans</b> <code>-Enforce</code> : le KDC journalise ce qu’il aurait refusé sans bloquer ;</li><li>garder <code>Administrator</code> hors de Protected Users et hors du silo, sous enveloppe ;</li><li>tester depuis chaque PAW et chaque contrôleur avant de déclarer le chantier terminé.</li></ol>`),
  game('order', 'Déployer un silo sans s’enfermer dehors', 'Remets les étapes dans un ordre prudent.', {
    items: [
      'Vérifier que le compte de secours Administrator reste hors du silo',
      'Activer les revendications et le blindage sur les DC puis sur les PAW',
      'Créer stratégie et silo en mode audit, sans -Enforce',
      'Accorder et assigner comptes, PAW et contrôleurs',
      'Lire les événements d’audit puis appliquer stratégie et silo',
    ],
  }),
  mission(4),
  recap(['Protected Users : ni NTLM, ni délégation, ni RC4, TGT de 4 h.', 'Stratégie + silo : le KDC refuse un TGT demandé depuis un appareil hors du silo (4820).', 'Revendications et blindage sur DC et clients ; mode audit d’abord ; compte de secours hors du silo.']),
], [
  ['Quelle durée de TGT pour un membre de Protected Users ?', 'Quatre heures, sans renouvellement.'],
  ['Quel niveau fonctionnel pour les silos d’authentification ?', 'Windows Server 2012 R2 ou supérieur.'],
  ['Quand un compte appartient-il à un silo ?', 'Quand il est à la fois accordé (Grant-ADAuthenticationPolicySiloAccess) et assigné (Set-ADAccountAuthenticationPolicySilo).'],
  ['Quel événement signale un TGT refusé par une restriction d’appareil ?', 'L’événement 4820 sur le contrôleur de domaine.'],
  ['Pourquoi activer le blindage Kerberos côté client ?', 'Pour transmettre les revendications de l’appareil au KDC.'],
  ['Comment tester un silo sans bloquer ?', 'Créer stratégie et silo sans -Enforce : le KDC journalise sans refuser.'],
]);

/* ===================================================================== CHAPITRE 7 */
chapter('Comptes de service', 34, 'Un compte de service n’a pas besoin d’un mot de passe que quelqu’un connaît.',
  ['Mesurer le risque de Kerberoasting', 'Créer et déployer un gMSA', 'Connaître les dMSA et leurs risques'], [
  say('Le Kerberoasting', `<p>Tout utilisateur du domaine peut demander un ticket de service pour n’importe quel <b>SPN</b>. Ce ticket est chiffré avec une clé dérivée du mot de passe du compte qui porte le SPN. Si ce compte est un compte utilisateur au mot de passe humain, l’attaquant emporte le ticket et le casse hors ligne, sans bruit (MITRE ATT&amp;CK T1558.003).</p>
<p><code>svc-billet</code> coche toutes les cases : deux SPN, mot de passe de 2020 qui n’expire jamais, chiffrement RC4 seulement. Le risque n’est pas théorique : c’est l’un des premiers chemins testés dans un domaine.</p>
<pre class="cfgx">Get-ADUser -Filter 'ServicePrincipalName -like "*"' -Properties ServicePrincipalName,PasswordLastSet</pre>`),
  q('Pourquoi un gMSA résiste-t-il au Kerberoasting alors qu’il porte lui aussi un SPN ?', [
    'Son SPN est masqué et n’apparaît pas dans les requêtes des utilisateurs',
    'Seuls les administrateurs du domaine peuvent demander un ticket pour lui',
    'Son mot de passe aléatoire de 240 octets change automatiquement',
  ], 2, 'On peut toujours demander un ticket pour un gMSA, mais son mot de passe est long, aléatoire et renouvelé par le domaine : le casser hors ligne est irréaliste. Le SPN n’est pas masqué, et n’importe quel utilisateur authentifié peut demander un ticket de service.', true),
  say('Comment fonctionne un gMSA', `<p>Un <b>compte de service administré de groupe</b> (Windows Server 2012 et ultérieur) a un mot de passe calculé par les contrôleurs à partir d’une <b>clé racine KDS</b>. Les machines autorisées (<code>PrincipalsAllowedToRetrieveManagedPassword</code>) le récupèrent ; personne d’autre ne le connaît. Il change tous les 30 jours par défaut, valeur fixée à la création.</p>
<pre class="cfgx">Get-KdsRootKey
New-ADServiceAccount -Name gmsa-billet -DNSHostName gmsa-billet.aurora.local \`
  -PrincipalsAllowedToRetrieveManagedPassword gMSA-Billet-Hotes -KerberosEncryptionType AES256</pre>
<p>La clé KDS n’est utilisable que 10 heures après sa date d’effet, le temps de la réplication. En laboratoire, on la date dans le passé ; en production, on attend.</p>`),
  say('Deux pièges de terrain', `<p><b>Le jeton de l’ordinateur.</b> Ajouter <code>SRV-BILLET01$</code> au groupe ne suffit pas : le serveur garde le jeton obtenu au démarrage. Sans redémarrage, <code>klist purge -li 0x3e7</code> vide les tickets du compte système et force un nouveau jeton ; <code>Test-ADServiceAccount</code> renvoie alors <code>True</code>.</p>
<p><b>sc contre sc.exe.</b> Dans PowerShell, <code>sc</code> est un alias de <code>Set-Content</code> : <code>sc qc BilletSync</code> écrit un fichier nommé « qc ». Il faut taper <code>sc.exe</code>. Pour un gMSA, le mot de passe est vide : <code>sc.exe config BilletSync obj= 'AURORA\\gmsa-billet$' password= ''</code>.</p>`),
  game('order', 'Basculer un service sur un gMSA', 'Remets la bascule de BilletSync dans l’ordre.', {
    items: [
      'Ajouter SRV-BILLET01$ au groupe autorisé à récupérer le secret',
      'Créer le gMSA en AES256 uniquement',
      'Retirer les SPN de svc-billet puis les poser sur le gMSA',
      'Purger les tickets de l’ordinateur (klist purge -li 0x3e7) et tester le compte',
      'Configurer le service avec AURORA\\gmsa-billet$ puis le redémarrer',
      'Désactiver svc-billet après vérification',
    ],
  }),
  say('Et les dMSA ?', `<p>Windows Server 2025 introduit les <b>comptes de service administrés délégués</b> (dMSA) : ils permettent de migrer un compte de service classique en héritant de ses droits, puis de le désactiver.</p>
<p>En mai 2025, des chercheurs d’Akamai ont montré qu’un utilisateur capable de créer un objet dans une OU pouvait abuser de ce mécanisme de migration pour hériter des privilèges de n’importe quel compte, y compris un administrateur du domaine (« BadSuccessor »). Microsoft l’a corrigé en août 2025 (CVE-2025-53779). Leçon PAM : surveiller qui peut <b>créer</b> des objets dans les OU, pas seulement qui est membre des groupes protégés.</p>`),
  q('Tu as ajouté SRV-BILLET01$ au groupe autorisé, mais Test-ADServiceAccount renvoie False sur ce serveur. Que fais-tu en premier ?', [
    'Recréer le gMSA avec -RestrictToSingleComputer pour ce serveur',
    'Purger les tickets du compte système avec klist purge -li 0x3e7',
    'Relancer Install-ADServiceAccount, qui réessaie de lire le mot de passe',
  ], 1, 'Le jeton de l’ordinateur date d’avant l’ajout au groupe : la purge force un nouveau jeton avec la bonne appartenance, sans redémarrer. Recréer le compte n’y changerait rien, et <code>-RestrictToSingleComputer</code> crée un MSA autonome. Relancer <code>Install-ADServiceAccount</code> échouerait pour la même raison : le serveur présente toujours son ancien jeton, sans le groupe.'),
  mission(5),
  recap(['Un SPN sur un compte utilisateur au mot de passe humain = Kerberoasting.', 'gMSA : secret calculé depuis la clé KDS, récupéré par les seules machines autorisées.', 'Purger le jeton de l’ordinateur, utiliser sc.exe, surveiller les droits de création (dMSA).']),
], [
  ['Qu’est-ce que le Kerberoasting ?', 'Demander un ticket de service pour un SPN et casser hors ligne le mot de passe du compte qui le porte (T1558.003).'],
  ['Combien de temps après sa date d’effet une clé KDS est-elle utilisable ?', 'Dix heures, le temps de la réplication.'],
  ['Comment rafraîchir le jeton d’un serveur sans le redémarrer ?', 'klist purge -li 0x3e7'],
  ['Pourquoi taper sc.exe et non sc dans PowerShell ?', 'sc est un alias de Set-Content.'],
  ['Quelle commande vérifie qu’un serveur peut utiliser un gMSA ?', 'Test-ADServiceAccount -Identity <gMSA>, exécutée sur le serveur.'],
  ['Qu’a révélé BadSuccessor en 2025 ?', 'Un abus des dMSA de Windows Server 2025 permettant d’hériter des privilèges d’un autre compte, corrigé en août 2025.'],
]);

/* ===================================================================== CHAPITRE 8 */
chapter('Entra PIM : éligible et juste à temps', 34, 'Le rôle le plus puissant du locataire, activé quatre heures, sous approbation.',
  ['Distinguer attribution éligible et active dans PIM', 'Régler les conditions d’activation d’un rôle', 'Traiter une demande d’approbation'], [
  say('Privileged Identity Management', `<p>PIM est la fonction d’Entra ID qui gère les attributions de rôles dans le temps. Elle exige une licence <b>Microsoft Entra ID P2</b> ou <b>Microsoft Entra ID Governance</b> pour les utilisateurs concernés.</p>
<div class="duo"><div><h4>Attribution éligible</h4><p>L’utilisateur peut activer le rôle depuis « Mes rôles », pour une durée bornée, en remplissant les conditions.</p></div><div><h4>Attribution active</h4><p>Le rôle est utilisable tout de suite, de façon permanente ou jusqu’à une date. À réserver aux comptes d’urgence et aux identités techniques qui ne peuvent pas activer.</p></div></div>
<p>Microsoft recommande moins de cinq administrateurs généraux, dont deux comptes d’urgence. Chez Aurora, ils sont six, tous permanents.</p>`),
  say('Les conditions d’activation', `<p>Pour chaque rôle, les <b>paramètres</b> fixent :</p><ul><li>la durée maximale d’activation (de 30 minutes à 24 heures, 8 heures par défaut) ;</li><li>l’exigence d’authentification multifacteur, ou d’un contexte d’authentification d’accès conditionnel ;</li><li>la justification et les informations de ticket ;</li><li>l’<b>approbation</b>, avec la liste des approbateurs ;</li><li>la durée maximale des attributions éligibles et actives, et les notifications.</li></ul>
<div class="tip">Un approbateur n’a pas besoin du rôle qu’il approuve : Karim, DSI, approuve les activations Administrateur général sans en être titulaire.</div>`),
  explore(6, 'pim', 'Exiger une approbation', 'Dans Paramètres, ouvre le rôle Administrateur général, clique sur Modifier et exige une approbation par Karim pour toute activation.', 'Exige l’approbation de Karim pour activer Administrateur général.', L => { const s = L.entra.settings[P.GA]; return s.approval && s.approvers.includes(P.ID.k); }),
  q('Quentin est éligible au rôle Administrateur général, avec approbation exigée. Il active à 22 h 10 pour une panne. Quand dispose-t-il du rôle ?', [
    'À 22 h 10, l’approbation étant contrôlée a posteriori',
    'Dès que sa clé FIDO2 a validé la vérification MFA',
    'Quand un approbateur a validé la demande dans PIM',
  ], 2, 'Avec approbation, la demande reste « en attente » jusqu’à la décision d’un approbateur ; seule l’approbation crée l’attribution active. La MFA est une condition préalable, pas une validation. Il n’y a pas de contrôle a posteriori : c’est pourquoi l’astreinte doit connaître ses approbateurs, et pourquoi les comptes d’urgence existent.'),
  say('Approuver, c’est vérifier', `<p>L’approbateur reçoit la demande avec la justification, le ticket et la durée. Approuver « parce que c’est Quentin » n’apporte rien : il faut rapprocher la demande d’un incident ou d’un changement réel, et refuser ce qui ne colle pas.</p>
<p>Une demande frauduleuse ressemble à une vraie : « Intervention urgente billetterie », un ticket plausible, un vendredi soir. Le refus doit être motivé, il reste dans l’historique des ressources.</p>`),
  game('pick', 'Approuver ou refuser ?', 'Tu es Karim, approbateur. Décide.', {
    rounds: [
      { p: 'adm-sb01 demande Administrateur général pour 2 h, ticket CHG-20518 « bascule MX », planifié au CAB de mardi. Il est 21 h, mardi.', o: ['Refuser : jamais d’Administrateur général le soir', 'Approuver : le changement est planifié et le rôle est nécessaire', 'Approuver pour 8 h, par sécurité'], a: 1, w: 'La demande correspond à un changement validé, pour une durée raisonnable. Refuser par principe bloquerait l’exploitation, et approuver plus long que demandé n’a aucun sens (et dépasse le maximum réglé).' },
      { p: 'adm-ondalis demande le rôle pour 4 h, ticket INC-48213 « intervention urgente billetterie ». Aucun incident ouvert sous ce numéro ; Ondalis n’a jamais eu ce rôle.', o: ['Approuver : le prestataire connaît la billetterie', 'Approuver pour une heure seulement', 'Refuser et prévenir l’astreinte sécurité'], a: 2, w: 'Ticket inexistant, rôle jamais détenu : c’est le scénario d’un compte compromis. On refuse, on motive, on alerte. Une heure d’Administrateur général suffit à un attaquant pour créer une porte dérobée.' },
      { p: 'Léa demande Administrateur du support technique pour 1 h, ticket RITM-7731 « réinitialisation MDP Hugo ». Le rôle ne requiert pas d’approbation.', o: ['Rien à faire : l’activation est automatique', 'Refuser : Léa devrait passer par Hugo', 'Approuver manuellement pour garder la main'], a: 0, w: 'Sans approbation configurée, l’activation ne passe pas par toi : la MFA et la justification suffisent, et c’est voulu pour un rôle de faible portée. Tu n’as ni à refuser ni à approuver.' },
    ],
  }),
  q('Les deux comptes d’urgence doivent-ils être éligibles plutôt qu’actifs au rôle Administrateur général ?', [
    'Oui : le juste à temps s’applique à tous les comptes privilégiés, sans aucune exception',
    'Oui, avec une approbation de Karim pour éviter tout abus',
    'Non : ils restent actifs, car ils servent quand PIM ou la MFA est indisponible',
  ], 2, 'Un compte d’urgence sert précisément quand l’activation est impossible (panne MFA, approbateur injoignable, stratégie d’accès conditionnel cassée) : il doit être actif en permanence, protégé par une clé FIDO2 et surveillé. Le rendre éligible, a fortiori avec approbation, le rend inutile le jour où on en a besoin.'),
  recap(['Éligible : activation bornée, MFA, justification, ticket, approbation éventuelle.', 'Actif permanent : réservé aux comptes d’urgence, protégés et surveillés.', 'Approuver, c’est rapprocher la demande d’un incident ou d’un changement réel.']),
], [
  ['Quelle licence exige PIM ?', 'Microsoft Entra ID P2 ou Microsoft Entra ID Governance.'],
  ['Durée maximale d’activation par défaut d’un rôle dans PIM ?', 'Huit heures (réglable de 30 minutes à 24 heures).'],
  ['Combien d’administrateurs généraux Microsoft recommande-t-il au maximum ?', 'Moins de cinq, dont deux comptes d’urgence.'],
  ['Un approbateur doit-il détenir le rôle qu’il approuve ?', 'Non.'],
  ['Pourquoi les comptes d’urgence restent-ils actifs ?', 'Parce qu’ils servent quand l’activation via PIM ou la MFA est impossible.'],
]);

/* ===================================================================== CHAPITRE 9 */
chapter('PIM au Microsoft Graph et revues d’accès', 40, 'Industrialiser PIM : requêtes de planification, règles de stratégie, revues trimestrielles.',
  ['Créer et retirer des attributions avec Microsoft Graph PowerShell', 'Modifier les règles de stratégie d’un rôle', 'Planifier une revue d’accès d’un rôle privilégié'], [
  say('Les objets de l’API', `<p>Microsoft Graph expose PIM sous <code>/roleManagement/directory</code>. On ne crée pas une attribution directement : on dépose une <b>requête de planification</b>.</p>
<div class="idgrid"><div><b>roleEligibilityScheduleRequest</b><span>Créer, prolonger ou retirer une éligibilité (adminAssign, adminRemove…).</span></div><div><b>roleAssignmentScheduleRequest</b><span>Attribution active, ou activation par l’utilisateur (selfActivate).</span></div><div><b>roleAssignment</b><span>Attribution active « directe » ; se supprime par son identifiant.</span></div><div><b>unifiedRoleManagementPolicy</b><span>Paramètres du rôle, sous forme de règles.</span></div></div>
<pre class="cfgx">Connect-MgGraph -Scopes "RoleManagement.ReadWrite.Directory","RoleManagementPolicy.ReadWrite.Directory"
New-MgRoleManagementDirectoryRoleEligibilityScheduleRequest -BodyParameter @{
  Action = 'adminAssign'; PrincipalId = $q; RoleDefinitionId = $ga; DirectoryScopeId = '/'
  Justification = 'Revue PAM'
  ScheduleInfo = @{ StartDateTime = '2026-12-14T09:30:00Z'; Expiration = @{ Type = 'afterDuration'; Duration = 'P180D' } } }</pre>`),
  say('Les règles de stratégie', `<p>Les paramètres d’un rôle sont une liste de règles identifiées :</p><ul><li><code>Expiration_EndUser_Assignment</code> : durée maximale d’activation (<code>MaximumDuration = 'PT4H'</code>) ;</li><li><code>Enablement_EndUser_Assignment</code> : <code>MultiFactorAuthentication</code>, <code>Justification</code>, <code>Ticketing</code> ;</li><li><code>Approval_EndUser_Assignment</code> : approbation et approbateurs ;</li><li><code>Expiration_Admin_Eligibility</code> et <code>Expiration_Admin_Assignment</code> : durée des attributions.</li></ul>
<p>On retrouve d’abord la stratégie du rôle, puis on met à jour une règle avec son type <code>@odata.type</code> exact :</p>
<pre class="cfgx">$pol = Get-MgPolicyRoleManagementPolicyAssignment -Filter "scopeId eq '/' and scopeType eq 'DirectoryRole' and roleDefinitionId eq '$ga'"
Update-MgPolicyRoleManagementPolicyRule -UnifiedRoleManagementPolicyId $pol.PolicyId \`
  -UnifiedRoleManagementPolicyRuleId 'Expiration_EndUser_Assignment' -BodyParameter $rule</pre>`),
  q('Ton Update-MgPolicyRoleManagementPolicyRule renvoie 403 Authorization_RequestDenied alors que tu es Administrateur de rôle privilégié. Que manque-t-il ?', [
    'La portée RoleManagementPolicy.ReadWrite.Directory dans Connect-MgGraph',
    'Une activation PIM du rôle Administrateur général pour huit heures',
    'Le paramètre -Force sur Update-MgPolicyRoleManagementPolicyRule',
  ], 0, 'En délégué, une opération exige à la fois le rôle de l’utilisateur et la portée (scope) du jeton : sans <code>RoleManagementPolicy.ReadWrite.Directory</code>, Graph refuse, quel que soit le rôle. Administrateur de rôle privilégié suffit pour modifier ces règles ; activer Administrateur général n’apporterait pas la portée manquante. La cmdlet n’a pas de paramètre -Force.'),
  say('Les revues d’accès', `<p>Une attribution juste à temps peut rester éligible des années après le départ de son titulaire. La <b>revue d’accès</b> demande périodiquement à un relecteur de confirmer chaque attribution du rôle. Bien réglée, elle :</p><ul><li>revient chaque trimestre pour les rôles critiques ;</li><li>applique automatiquement les résultats ;</li><li>retire l’accès quand le relecteur ne répond pas (refus par défaut) ;</li><li>exige une justification pour chaque approbation.</li></ul>
<p>Au Graph, la portée d’une revue de rôle combine <code>/users</code> et <code>/roleManagement/directory/roleDefinitions/{id}</code> dans un <code>principalResourceMembershipsScope</code>.</p>`),
  explore(6, 'pim', 'Lancer une revue d’accès', 'Dans Revues d’accès, crée une revue trimestrielle du rôle Administrateur général relue par Karim, avec application automatique.', 'Démarre une revue d’accès du rôle Administrateur général.', L => L.entra.reviews.some(r => r.roleId === P.GA)),
  game('diff', 'Deux paramétrages, une faille', 'Repère la ligne qui rend le paramétrage B dangereux.', {
    heads: ['Paramétrage A', 'Paramétrage B'],
    rounds: [
      { p: 'Rôle Administrateur général', f: [['Durée max d’activation', 'PT4H', 'PT4H'], ['MFA à l’activation', 'Oui', 'Oui'], ['Approbation', 'Karim', 'adm-ql01'], ['Éligible permanent', 'Non (180 j)', 'Non (180 j)']], a: 2, w: 'Dans B, l’approbateur est lui-même éligible au rôle : un attaquant qui vole adm-ql01 peut faire valider ses demandes par un second titulaire compromis, et l’approbation perd son indépendance.' },
      { p: 'Revue d’accès trimestrielle', f: [['Relecteur', 'Karim', 'Karim'], ['Sans réponse', 'Supprimer l’accès', 'Aucune modification'], ['Application auto', 'Oui', 'Oui'], ['Fréquence', 'Trimestrielle', 'Trimestrielle']], a: 1, w: '« Aucune modification » transforme l’oubli du relecteur en approbation tacite : les attributions survivent indéfiniment.' },
      { p: 'Attribution du prestataire', f: [['Rôle', 'Lecteur général', 'Lecteur général'], ['Type', 'Éligible', 'Active'], ['Fin', '31/12/2026', 'Permanente'], ['Justification', 'Contrat 2026', 'Contrat 2026']], a: 2, w: 'Une attribution permanente pour un tiers survit à la fin du contrat. Le type actif est discutable, mais c’est l’absence de date de fin qui crée la dette.' },
    ],
  }),
  mission(6),
  recap(['Graph : requêtes de planification pour éligibilités et attributions, suppression des attributions directes par Id.', 'Paramètres = règles identifiées (Expiration, Enablement, Approval) mises à jour avec leur @odata.type.', 'Revue d’accès trimestrielle, refus par défaut, application automatique.']),
], [
  ['Quel objet Graph crée une attribution éligible ?', 'unifiedRoleEligibilityScheduleRequest, action adminAssign.'],
  ['Quelle règle porte la durée maximale d’activation ?', 'Expiration_EndUser_Assignment (MaximumDuration).'],
  ['Quelle portée Graph pour modifier les paramètres d’un rôle ?', 'RoleManagementPolicy.ReadWrite.Directory.'],
  ['Comment retrouver la stratégie d’un rôle ?', 'Get-MgPolicyRoleManagementPolicyAssignment avec un filtre scopeId, scopeType et roleDefinitionId.'],
  ['Pourquoi un refus par défaut dans une revue d’accès ?', 'Pour qu’un relecteur qui ne répond pas ne prolonge pas tacitement les accès.'],
  ['Identifiant du modèle du rôle Administrateur général ?', '62e90394-69f5-4237-9190-012177145e10'],
]);

/* ===================================================================== CHAPITRE 10 */
chapter('Linux : sudo et certificats SSH', 42, 'Des commandes exactes pour sudo, des certificats de huit heures pour SSH.',
  ['Écrire et valider une règle sudo sans évasion', 'Créer une autorité de certification SSH et signer une clé', 'Configurer sshd : AC de confiance, principaux, révocation'], [
  say('Lire une règle sudo', `<p>Sur web01, Hugo tape <code>sudo systemctl reload nginx</code>. sudo cherche alors, dans <code>/etc/sudoers</code>, une règle qui l’autorise. Une règle se lit comme une phrase : <b>qui</b>, <b>sur quelle machine</b>, <b>en tant que qui</b>, <b>quelle commande</b>.</p>
<pre class="cfgx">%web-ops  ALL=(root)  /usr/bin/systemctl reload nginx</pre>
<p>Le <code>%</code> désigne un groupe. Pour voir ce qu’un compte a le droit de faire : <code>sudo -l -U hugo</code>.</p>`),
  game('match', 'Décortiquer la règle', 'Associe chaque morceau d’une règle sudo à son sens.', {
    pairs: [
      ['%web-ops', 'Qui : les membres du groupe web-ops'],
      ['ALL (avant le signe =)', 'Sur quelles machines la règle vaut'],
      ['(root)', 'Sous quelle identité la commande s’exécute'],
      ['/usr/bin/systemctl reload nginx', 'La commande exacte, chemin complet et arguments'],
      ['NOPASSWD:', 'Sans redemander le mot de passe de l’utilisateur'],
    ],
  }),
  say('sudo, le privilège Linux', `<p><code>sudo</code> lit <code>/etc/sudoers</code> puis les fichiers de <code>/etc/sudoers.d</code> inclus par <code>@includedir</code>. Quelques règles à connaître par cœur :</p><ul><li>pour une même commande, <b>la dernière règle qui correspond l’emporte</b> ;</li><li>les fichiers dont le nom contient un <b>point</b> ou se termine par <b>~</b> sont ignorés : <code>10-web-ops.conf</code> ne sera jamais lu ;</li><li>un éditeur, un pager ou un interpréteur lancé en root donne un shell root (<code>vim</code> puis <code>:!/bin/sh</code>, <code>less</code> puis <code>!sh</code>) ;</li><li>un joker dans les arguments ouvre plus qu’on ne croit : <code>/usr/bin/systemctl * nginx</code> autorise <code>systemctl edit nginx</code>.</li></ul>
<p>Pour éditer un fichier, <code>sudoedit</code> fait travailler l’éditeur sur une copie avec les droits de l’utilisateur, puis recopie le résultat.</p>`),
  game('pmSudo', 'La règle de web-ops', 'Compose une règle sudo qui couvre les besoins sans ouvrir de shell.'),
  say('Valider avant de fermer', `<p>Une erreur de syntaxe dans un fichier inclus rend <b>tout</b> sudoers invalide : plus personne n’utilise sudo, y compris toi. Sur un serveur sans mot de passe root, la seule issue est la console ou, chez Aurora, l’emprunt du compte root dans le coffre.</p>
<pre class="cfgx">sudo tee /etc/sudoers.d/10-web-ops &lt;&lt;'EOF'
Defaults log_output
Cmnd_Alias WEB_SVC = /usr/bin/systemctl reload nginx, /usr/bin/systemctl status nginx, /usr/sbin/nginx -t
%web-ops ALL=(root) WEB_SVC, sudoedit /etc/nginx/sites-available/*
EOF
sudo chmod 0440 /etc/sudoers.d/10-web-ops
sudo visudo -c</pre>
<p><code>Cmnd_Alias</code> donne un nom à une liste de commandes, réutilisé dans la règle. <code>Defaults log_output</code> enregistre la sortie des commandes sudo (journal d’entrées/sorties). Garde toujours une seconde session root ouverte pendant la modification. Côté versions, garde sudo à jour : la CVE-2025-32463, corrigée dans sudo 1.9.17p1 en juin 2025, permettait une élévation locale via l’option <code>--chroot</code>.</p>`),
  q('Tu écris ta règle dans /etc/sudoers.d/10-web-ops.conf. visudo -c répond « parsed OK » et pourtant Hugo n’a aucun droit. Pourquoi ?', [
    'Les fichiers de sudoers.d doivent porter l’extension .sudoers pour être lus',
    'Un nom de fichier contenant un point est ignoré par @includedir',
    'Le fichier a été créé en 0644 au lieu de 0440 et sudo refuse de le charger',
  ], 1, '<code>@includedir</code> ignore les fichiers dont le nom contient un point ou se termine par un tilde : le fichier n’est simplement pas lu, et visudo -c ne le liste pas. Il n’existe pas d’extension .sudoers. Un mode 0644 provoque un avertissement de visudo mais n’explique pas l’absence de règle.'),
  say('Les certificats SSH', `<p>Une clé publique posée dans <code>authorized_keys</code> vaut pour toujours, sur un serveur précis, et personne ne sait qui la détient vraiment. Un <b>certificat SSH</b> est une clé publique signée par une <b>autorité de certification</b> (AC) que les serveurs reconnaissent. Il porte :</p><ul><li>un identifiant (<code>-I</code>) et un numéro de série (<code>-z</code>), journalisés à chaque connexion ;</li><li>des <b>principaux</b> (<code>-n web-ops</code>) qui décident des comptes accessibles ;</li><li>une période de validité (<code>-V +8h</code>) : à expiration, plus rien à révoquer.</li></ul>
<pre class="cfgx">sudo ssh-keygen -t ed25519 -f /etc/ssh/ca/user_ca -C "Aurora user CA 2026"
sudo ssh-keygen -s /etc/ssh/ca/user_ca -I quentin-web-ops -n web-ops -V +8h -z 1001 ~/.ssh/id_ed25519.pub
ssh-keygen -L -f ~/.ssh/id_ed25519-cert.pub</pre>
<p>Tu connais l’AC depuis le cours PKI : ici, c’est une simple paire de clés gardée sur le bastion.</p>`),
  say('Côté serveur : trois directives', `<p>Sur web01, sshd ne connaît aucun certificat à l’avance. Il lui faut :</p>
<div class="idgrid"><div><b>TrustedUserCAKeys</b><span>La clé publique de l’AC : tout certificat signé par elle est examiné.</span></div><div><b>AuthorizedPrincipalsFile</b><span>Ici <code>/etc/ssh/auth_principals/%u</code> : pour chaque compte (<code>%u</code>), la liste des principaux admis : <code>quentin</code> contient <code>web-ops</code>.</span></div><div><b>RevokedKeys</b><span>La liste de révocation (KRL) : les numéros de série refusés avant expiration.</span></div></div>
<pre class="cfgx">echo 'serial: 2002' &gt; /tmp/krl.spec
sudo ssh-keygen -k -f /etc/ssh/revoked_keys -s /etc/ssh/user_ca.pub /tmp/krl.spec</pre>`),
  game('pmCert', 'Le videur SSH', 'Rends le verdict de sshd pour chaque certificat.'),
  q('Tu ajoutes « RevokedKeys /etc/ssh/revoked_keys » dans un fichier de sshd_config.d et recharges sshd, mais le fichier KRL n’existe pas encore. Que se passe-t-il ?', [
    'sshd ignore la directive tant que le fichier n’a pas été créé',
    'sshd refuse de se recharger et garde l’ancienne configuration',
    'Toute authentification par clé publique échoue sur le serveur',
  ], 2, 'Si le fichier désigné par RevokedKeys est absent ou illisible, sshd refuse toutes les authentifications par clé : c’est une protection, mais elle t’enferme dehors. <code>sshd -t</code> ne vérifie pas l’existence de ce fichier, donc le rechargement passe ; la directive n’est pas ignorée. Crée toujours la KRL avant de la référencer.', true),
  mission(7),
  recap(['sudo : dernière règle gagnante, fichiers à point ignorés, pas d’éditeur ni de pager en root, sudoedit.', 'visudo -c avant de fermer, fichiers en 0440, log_output pour la traçabilité.', 'Certificats SSH : AC, principaux, validité courte ; TrustedUserCAKeys, AuthorizedPrincipalsFile, RevokedKeys.']),
], [
  ['Quelle règle sudo l’emporte quand plusieurs correspondent ?', 'La dernière.'],
  ['Quels fichiers de /etc/sudoers.d sont ignorés ?', 'Ceux dont le nom contient un point ou se termine par ~.'],
  ['Pourquoi utiliser sudoedit plutôt que vim en root ?', 'L’éditeur tourne avec les droits de l’utilisateur sur une copie : pas d’évasion vers un shell root.'],
  ['Quelle option de ssh-keygen fixe les principaux d’un certificat ?', '-n (par exemple -n web-ops).'],
  ['Que contient TrustedUserCAKeys ?', 'La ou les clés publiques des AC dont sshd accepte les certificats utilisateur.'],
  ['Que se passe-t-il si le fichier RevokedKeys est absent ?', 'sshd refuse toute authentification par clé publique.'],
]);

/* ===================================================================== FINALE */
chapter('Bris de glace et nuit de crise', 50, 'Un prestataire compromis, une enveloppe ouverte, six plans à couper sans casser la billetterie.',
  ['Concevoir et tester les comptes d’accès d’urgence', 'Ordonner la réponse à une compromission de compte à privilèges', 'Remettre l’accès d’urgence en état après usage'], [
  say('Les comptes d’accès d’urgence', `<p>Deux comptes cloud <code>urgence01</code> et <code>urgence02</code> existent pour le jour où rien d’autre ne marche : panne MFA, stratégie d’accès conditionnel qui bloque tout le monde, fédération tombée. Leurs règles :</p><ul><li>comptes <b>cloud uniquement</b>, sur le domaine <code>.onmicrosoft.com</code>, indépendants de l’AD et du DNS public ;</li><li>administrateurs généraux <b>actifs</b> en permanence, exclus des stratégies d’accès conditionnel qui pourraient les bloquer ;</li><li>protégés par une méthode résistante à l’hameçonnage (clés FIDO2 conservées dans deux lieux distincts) ;</li><li>chaque connexion déclenche une alerte ; un test trimestriel vérifie qu’ils fonctionnent.</li></ul>
<p>Côté AD, le compte <code>Administrator</code> joue ce rôle, sous enveloppe scellée.</p>`),
  game('pmBreak', 'Dérouler un bris de glace', 'Clique les actions dans un ordre défendable.'),
  q('Karim a ouvert l’enveloppe urgence02 pendant la panne MFA de ce matin. Une fois la panne réglée, que faut-il faire en premier ?', [
    'Resceller aussitôt l’enveloppe d’origine pour être prêt la prochaine fois',
    'Renouveler le secret, puis rapport et rescellement par deux dépositaires',
    'Désactiver urgence02 jusqu’au prochain test trimestriel',
  ], 1, 'Le secret a été vu : on le renouvelle d’abord, on écrit le rapport, puis deux dépositaires scellent la nouvelle enveloppe. Resceller l’ancienne laisserait un secret connu en circulation. Désactiver le compte supprimerait un des deux recours au moment précis où on vient d’en avoir besoin.'),
  explore(8, 'vault', 'L’enveloppe ouverte', 'Dans Bris de glace, ouvre la fiche de l’enveloppe urgence02 pour voir qui l’a ouverte, quand et pourquoi.', 'Ouvre la fiche de l’enveloppe urgence02.', L => !!L.seen['bg:urgence02']),
  say('Répondre à la compromission d’un compte à privilèges', `<p>Quand un compte à privilèges est volé, l’ordre compte. Chez Aurora, la consigne de l’astreinte :</p><ol class="must"><li><b>Couper ce qui agit maintenant</b> : sessions en cours, demandes d’élévation en attente.</li><li><b>Révoquer les moyens d’accès</b> : certificats (KRL), clés, attributions éligibles, appartenances de groupes, comptes.</li><li><b>Renouveler ce qui a été vu</b> : secrets du coffre, mots de passe LAPS des machines touchées.</li><li><b>Vérifier qu’on n’a rien cassé</b> : la billetterie tourne, tes propres accès fonctionnent.</li><li><b>Tracer</b> : rapport, relecture des sessions, remise en état de l’accès d’urgence.</li></ol>
<div class="tip">La règle « allow-ext-rdp » publiée sur fw01 doit aussi être retirée : c’est l’équipe réseau qui s’en charge, à partir de l’enregistrement de session.</div>`),
  q('Par quoi commencer quand on découvre qu’un prestataire compromis a une session ouverte sur le pare-feu et une demande d’élévation en attente ?', [
    'Couper la session et refuser la demande, puis révoquer ses accès',
    'Désactiver son compte AD, puis analyser les journaux de la semaine',
    'Changer tous les mots de passe du coffre, puis couper la session',
  ], 0, 'On arrête d’abord ce qui agit en ce moment : une session ouverte continue à fonctionner après la désactivation du compte AD, et une demande en attente peut être approuvée par erreur. Changer tous les secrets du coffre avant de couper la session laisse l’attaquant travailler pendant ce temps ; l’analyse vient après le confinement.'),
  mission(8),
  recap(['Comptes d’urgence : cloud, actifs, FIDO2, exclus des blocages, alertés, testés chaque trimestre.', 'Après usage : renouveler le secret, rapport, double rescellement.', 'Réponse : couper ce qui agit, révoquer les accès, renouveler les secrets vus, vérifier, tracer.']),
], [
  ['Combien de comptes d’urgence cloud prévoir au minimum ?', 'Deux.'],
  ['Sur quel domaine créer les comptes d’urgence ?', 'Le domaine initial .onmicrosoft.com, indépendant de l’AD et du DNS public.'],
  ['Quelle protection pour un compte d’urgence ?', 'Une méthode résistante à l’hameçonnage, typiquement des clés FIDO2 conservées en deux lieux.'],
  ['Que faire après l’ouverture d’une enveloppe de bris de glace ?', 'Renouveler le secret, rédiger le rapport, faire sceller par deux dépositaires.'],
  ['Première action face à un compte à privilèges compromis ?', 'Couper ce qui agit maintenant : sessions en cours et demandes d’élévation en attente.'],
  ['Pourquoi désactiver le compte AD ne suffit-il pas ?', 'Une session déjà ouverte et un certificat SSH valide continuent de fonctionner.'],
]);
})(typeof window !== 'undefined' ? window : globalThis);
