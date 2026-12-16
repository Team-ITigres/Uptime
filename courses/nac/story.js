(function (G) {
  'use strict';
  const say = (t,b) => ({k:'say',t,b});
  const quiz = (q,o,a,e,attempt=false) => ({k:'quiz',q,o,a,e, ...(attempt?{try:true}:{})});
  const game = (g,t,b,opts={}) => ({k:'game',g,t,b,opts});
  const mission = (n,t,b) => ({k:'mission',lab:'nac-'+n,t,b});
  const explore = (n,t,b,route,label) => ({k:'explore',lab:'nac-'+n,console:'radius',t,b,
    goal:{t:label,c:L=>L.ui.route===route}});
  const recap = (...pts) => ({k:'recap',pts});
  const cfg = body => '<pre class="cfgx">'+body+'</pre>';
  const chapter = (n,title,mins,pitch,learn,scenes,cards) => ({
    id:'c'+n,name:n===0?'Prologue':n===11?'Finale':'Chapitre '+n,title,mins,pitch,learn,scenes,cards
  });
  const prizes = [
    ['source','Interface de gestion','Client RADIUS et traces comptables rétablis.'],
    ['trust','Deux contextes TLS','Preuves machine et utilisateur contrôlées.'],
    ['desk','Guichet en service','Dérogations MAB limitées et domaine voix validé.'],
    ['stripe','Segment monétique','Caisse joignable et droits d’administration refusés.'],
    ['change','Autorisation dynamique','CoA ciblé et suivi rapproché.'],
    ['radio','Deux preuves et radio','WPA3-Enterprise et chaînage TEAP vérifiés.'],
    ['wave','Fermeture maîtrisée','Vagues déployées avec retour préparé.'],
    ['gates','Ouverture validée','Recette des services critiques et des refus terminée.']
  ];
  G.COURSE = {
    title:'802.1X et NAC',sub:'RADIUS, EAP-TLS, MAB et segmentation dynamique.',dom:'reseau',phase:'p1',
    termBanner:'Commutateur d’accès Aurora · IOS simulé',
    ach:prizes.map(([id,t,d])=>['nac-'+id,t,d]),
    missionAch:Object.fromEntries(prizes.map(([id],i)=>['nac-'+(i+1),'nac-'+id]))
  };
  G.CHAPTERS = [
    chapter(0,'La prise du guichet',9,
      'À la billetterie, la même rangée de prises accueille un téléphone, une imprimante, une caisse et un poste de travail.',
      ['Délimiter l’admission réseau','Identifier les témoins métier','Lire une première session'],
      [
        say('Une rangée de prises',`<p>Le guichet pilote vient d’être recâblé. À gauche, Hugo étiquette le câble de l’imprimante de billets. Au milieu, Léa branche son poste derrière le téléphone IP. À droite, l’équipe boutique lance un test sur la caisse. Les trois cordons se ressemblent. Mais une décision portant sur la rangée entière pourrait couper, d’un seul geste, les appels et les ventes.</p><p>Karim te fixe deux résultats. L’imprimante doit continuer à imprimer et la caisse doit atteindre la passerelle monétique. Un appareil sans dossier doit échouer à ouvrir le bastion. Le dossier de mise en service contiendra les flux observés et leurs identifiants de session.</p>`),
        quiz('Sur une prise déjà ouverte, un poste charge la page CRM. Quelle information aimerais-tu avoir avant de déclarer 802.1X opérationnel ?',
          ['La couleur du câble','La session du NAS et son verdict d’authentification','L’âge du commutateur'],1,
          'Le CRM peut déjà fonctionner sur le VLAN initial. La session du NAS indique la méthode utilisée et le résultat. La couleur et l’âge du matériel ne disent rien sur l’échange de preuve.',true),
        say('Une décision à l’entrée',`<p>Le contrôle d’accès réseau, ou <b>NAC</b>, associe une décision à un équipement, à une identité ou aux deux, puis choisit les services auxquels ils peuvent accéder. Le commutateur d’accès ou le contrôleur radio applique la décision pour le lien. Les passerelles et pare-feu continuent à contrôler le trafic entre réseaux, notamment vers les services métier.</p><p>802.1X fournit un contrôle d’admission sur le port, avec un mécanisme d’échange entre le terminal, le point d’accès et le moteur de preuve. Chez Aurora, on utilise RADIUS entre ce moteur et les équipements réseau. Les politiques d’autorisation traduisent ensuite le contexte en VLAN, filtres ou groupes.</p>`),
        say('Comment la réussite devient observable',`<p>Une recette d’accès lie quatre informations. D’abord l’équipement et sa prise, afin de savoir qui subit le changement. Ensuite une preuve et sa réponse, afin de distinguer un silence d’un refus. Puis la décision appliquée au trafic, pour vérifier les attributs de sortie. Enfin un test métier daté, positif et négatif, pour contrôler que l’accès correspond au besoin du dossier.</p><div class="duo"><div><h4>Test positif</h4><p>POS-06 obtient Paiement dans la fenêtre et dans le segment attendus.</p></div><div><h4>Test négatif</h4><p>Le même POS-06 échoue vers Admin et la prise inconnue ne touche aucun service métier.</p></div></div>`),
        explore(1,'Ouvre les sessions du pilote','Tu arrives sur la relation de confiance entre NAS et serveur. Ouvre la vue Sessions pour localiser la prise et lire l’état courant.','sessions','Ouvre Sessions'),
        game('match','Une preuve par question','Associe chaque observation à la question à laquelle elle répond.',{
          pairs:[['Prise et étiquette du cordon','Où est relié l’équipement ?'],['Méthode et verdict Radius','Quelle preuve a été traitée ?'],['VLAN de session','Quelle segmentation le NAS applique-t-il ?'],['Sonde métier positive','L’application est-elle accessible ?'],['Sonde métier négative','Le privilège extérieur au rôle est-il bloqué ?']]
        }),
        say('Deux façons de voir le même atelier',`<p>Le terminal du commutateur montre la CLI inspirée d’IOS. La console Accès réseau regroupe les réglages de plusieurs composants d’Aurora et les traces qui leur appartiennent. C’est une interface pédagogique. NPS s’administre normalement avec les outils Windows Server, tandis que le contrôleur radio et le commutateur ont leurs propres consoles.</p><p>Édite sur une surface et consulte l’autre. Changer une règle modifie la prochaine décision. La session en place continue jusqu’à renouvellement, déconnexion ou traitement d’un changement dynamique. Cette distinction permet de relire une projection avant de toucher la caisse.</p>`),
        recap('Le NAC décide à l’entrée et s’appuie sur la segmentation du réseau.', 'La recette combine décision, session et trafic effectivement observé.', 'La CLI et la console représentent le même état du laboratoire.')
      ],
      [
        ['Quel problème traite le NAC ?', 'L’admission d’identités et de matériels sur le réseau, avec des droits associés à chaque rôle.'],
        ['Quel composant applique d’abord le droit sur le lien ?', 'Le commutateur d’accès au filaire ou le point d’accès et son contrôleur au Wi-Fi, selon l’architecture.'],
        ['Pourquoi sonder un service interdit ?', 'Pour détecter une permission excessive alors même que la destination métier est accessible.'],
        ['Quel identifiant relie une sonde à une admission dans l’atelier ?', 'L’identifiant de session actif au moment de la sonde.'],
        ['Quand une modification de stratégie peut-elle se traduire en nouveaux droits ?', 'Au traitement d’une nouvelle admission ou d’une mise à jour dynamique prise en charge.']
      ]),
    chapter(1,'Un échange, trois rôles',13,
      'Suis une identité depuis le port contrôlé jusqu’au serveur, puis du verdict jusqu’à la session.',
      ['Tracer EAPOL et RADIUS','Distinguer preuve et décision','Relire la configuration AAA'],
      [
        say('Le supplicant et le port contrôlé',`<p>Le <b>supplicant</b> est le composant 802.1X du poste. L’<b>authenticator</b> est sur le lien, typiquement le commutateur ou l’architecture borne-contrôleur. Le serveur d’authentification exécute la méthode EAP et tranche selon la politique. Au filaire, le supplicant parle EAP sur le lien local via <b>EAPOL</b>. Pour joindre le serveur, le NAS relaie EAP dans RADIUS sur son réseau de gestion.</p><p>Le port contrôlé régule les communications ordinaires. Le chemin non contrôlé permet les échanges nécessaires au démarrage de 802.1X. En mode fermé, un service IP ordinaire comme DHCP attend l’ouverture du chemin correspondant, sauf mécanisme préalable explicitement prévu par l’implémentation.</p>`),
        say('Le rôle du relais',`<p>Le NAS demande une identité, reçoit une réponse et transporte EAP dans <code>EAP-Message</code>. Le dialogue de la méthode peut imposer plusieurs allers-retours. Un <code>Access-Challenge</code> prolonge l’échange. Lorsqu’il fournit <code>State</code>, le NAS renvoie cette valeur opaque dans la demande suivante. Une simple identité initiale peut servir à l’orientation et ne prouve pas encore la possession d’une clé.</p><p>Le serveur finit par envoyer un accord ou un refus. Le NAS relaie le résultat EAP quand il s’agit d’un échange EAP. L’accord porte éventuellement des attributs de politique. Le NAS doit ensuite être capable de les appliquer. <a href="https://datatracker.ietf.org/doc/html/rfc3579">RFC 3579</a></p>`),
        game('nacRelay','Relaye les messages','Route chaque message vers le bon participant avec EAPOL ou RADIUS.'),
        quiz('Qui ouvre une session RADIUS vers SRV-NPS01 pour un poste filaire ?', ['Le poste','Le commutateur','La passerelle CRM'],1,
          'Le commutateur agit comme NAS et client RADIUS. Le poste parle EAPOL sur la prise. La passerelle CRM intervient plus tard, une fois que le poste émet du trafic applicatif.'),
        say('Les trois décisions AAA',`<p><b>Authentication</b> évalue la preuve. <b>Authorization</b> décide quels droits découlent du contexte. <b>Accounting</b> rend compte du démarrage, du suivi et de la fin de la session. Ces étapes utilisent souvent la même infrastructure, mais on peut recevoir des accords sans obtenir de comptabilité si le port UDP correspondant est filtré.</p><p>Dans le laboratoire, le terminal montre ces étages dans les listes AAA. Les droits dynamiques du serveur ne s’installent que si le NAS sait traiter l’autorisation. Sur une plateforme réelle, les commandes dépendent du logiciel, de son mode de stratégie et du modèle de matériel. Sécurise d’abord l’accès administratif hors bande avant une modification globale de AAA.</p>`),
        say('Prendre les quatre mesures au commutateur',`<p>Commence dans le mode privilégié. Vérifie la source et le service RADIUS, puis relève les interfaces et la session témoin. Une session locale avec <code>Unauthorized</code> et un flux qui passe en mode observation incite à lire les journaux côté serveur. Un accord installé doit aussi annoncer les bons VLAN et domaines.</p>${cfg('show aaa servers\nshow aaa method-lists\nshow radius statistics\nshow authentication sessions interface Gi1/0/2 details')}<p>Dans le détail, repère la méthode, les compteurs et l’identifiant. Si tu as besoin de traces supplémentaires, limite le temps de débogage. Ce commutateur simule <code>debug radius authentication</code>, <code>debug dot1x all</code> et <code>undebug all</code>.</p>`),
        explore(1,'Vérifie la source du commutateur','L’adresse cliente est déclarée dans la console. Ouvre la fiche sw-acces et compare source attendue et source réelle.','client/sw-acces','Ouvre le client sw-acces'),
        recap('Le poste parle EAPOL au NAS. Le NAS parle RADIUS au serveur.', 'Le Challenge prolonge la méthode. L’accord peut transporter une autorisation.', 'Les compteurs et la session locale donnent deux observations complémentaires.')
      ],
      [
        ['Qu’est-ce qu’un supplicant ?', 'Le composant du terminal qui participe à 802.1X et exécute la méthode EAP.'],
        ['Que transporte EAPOL ?', 'Des échanges du protocole EAP sur le lien local, entre supplicant et authenticator.'],
        ['Que signifie Access-Challenge ?', 'Le serveur demande de poursuivre la transaction avec une réponse supplémentaire.'],
        ['Quel est le rôle de State dans un Challenge RADIUS ?', 'Le NAS renvoie la valeur opaque dans la demande suivante pour permettre au serveur de rattacher la continuation à la transaction.'],
        ['Quels mots forment AAA ?', 'Authentication, Authorization et Accounting.']
      ]),
    chapter(2,'Le dossier RADIUS',16,
      'Corrèle IP source, identité, stratégie et comptabilité avant de renouveler un poste.',
      ['Déclarer un client RADIUS','Interpréter les attributs','Localiser un silence'],
      [
        say('Le client est le NAS',`<p>Sur le serveur, déclare le client par son adresse source réelle et un secret propre à la relation. Synchronise le côté NAS. L’adresse IP du paquet doit coïncider avec la déclaration. L’attribut <code>NAS-IP-Address</code> peut servir au rapport ou à la politique, mais une valeur déclarée dans le paquet ne remplace pas l’identification du client transport. Dans le laboratoire, la source filaire de référence est 10.20.0.11 sur Vlan20.</p><p>Le trajet classique utilise UDP 1812 pour l’accès et UDP 1813 pour la comptabilité. Un administrateur doit autoriser les trafics nécessaires dans les deux sens et vérifier les ports des deux côtés. L’existence d’une réponse IP à <code>ping</code> démontre une joignabilité partielle. Elle ne confirme ni l’écoute UDP ni le secret.</p>`),
        quiz('Les postes radio sont admis, le NAS filaire ne reçoit aucune réponse. La console montre une adresse source différente de la déclaration. Quel réglage faut-il recouper ?',
          ['L’adresse de l’interface source choisie par le NAS','Le groupe d’utilisateurs du CRM','La dACL de l’imprimante'],0,
          'Le serveur rattache chaque datagramme au client déclaré. Le groupe et la dACL ne sont examinés qu’après les contrôles du transport et de la requête.'),
        say('Lire une demande et sa réponse',`<p><code>User-Name</code> annonce une identité. <code>Calling-Station-Id</code> identifie généralement la station avec un format propre au NAS. <code>Called-Station-Id</code> peut décrire le point d’accès et le SSID. <code>NAS-Port-Id</code> apporte un repère de prise. Utilise ces champs avec l’adresse source, l’heure et le NAS pour distinguer des tentatives concurrentes.</p><p>Le trio <code>Tunnel-Type = VLAN</code>, <code>Tunnel-Medium-Type = IEEE-802</code> et <code>Tunnel-Private-Group-ID</code> porte le VLAN dans les scénarios compatibles. RADIUS fournit aussi <code>Session-Timeout</code> et des attributs spécifiques aux fournisseurs. La combinaison exacte et l’action à expiration dépendent du NAS. <a href="https://www.rfc-editor.org/rfc/rfc3580">RFC 3580</a></p>`),
        say('Authenticité des messages et transport',`<p>Les paquets RADIUS classiques sur UDP utilisent un secret partagé et des mécanismes d’authentification et d’intégrité du protocole. Avec <code>EAP-Message</code>, <code>Message-Authenticator</code> fait partie des vérifications imposées. Maintiens les correctifs et les politiques d’intégrité sur les deux côtés de la relation, puis confirme la compatibilité des vieux NAS avant la mise en service.</p><p>Isole le trafic de gestion et limite les pairs autorisés. Pour une nouvelle architecture, compare les protections supplémentaires d’un transport sous TLS lorsqu’il est pris en charge de bout en bout. Le TLS entre NAS et serveur RADIUS répond à un besoin de transport distinct du TLS de la méthode EAP. <a href="https://www.rfc-editor.org/rfc/rfc9765">RFC 9765</a></p>`),
        game('exchange','Du NAS à la politique','Déroule une admission EAP résumée.',{
          names:['NAS','Serveur RADIUS'],steps:[
            {from:0,label:'Access-Request',detail:'NAS-Port-Id et EAP-Message',text:'L’adresse source identifie le client RADIUS. L’attribut de port situe la tentative.'},
            {from:1,label:'Access-Challenge',detail:'EAP-Message et State',text:'Le serveur attend la suite du dialogue et donne une valeur opaque de corrélation.'},
            {from:0,label:'Access-Request',detail:'Réponse EAP et State',text:'Le NAS rend le contenu reçu du poste et réutilise la valeur de corrélation.'},
            {from:1,label:'Access-Accept',detail:'Attributs de VLAN',text:'Le serveur traduit les conditions du rôle en autorisation que le NAS doit appliquer.'},
            {from:0,label:'Accounting-Request',detail:'Start et Acct-Session-Id',text:'La session du NAS est créée et son identifiant sert au rapprochement du suivi.'}
          ]
        }),
        say('Réparer la source avant de changer la preuve',`<p>En mode configuration de l’atelier, <code>ip radius source-interface Vlan20</code> choisit l’interface source. <code>aaa authentication dot1x default group radius</code> fournit le chemin AAA pour 802.1X. L’autorisation réseau et le suivi dot1x s’activent séparément. N’ajuste la clé que si la relation l’exige, en coordonnant les deux côtés.</p>${cfg('configure terminal\nip radius source-interface Vlan20\naaa accounting dot1x default start-stop group radius\nend\nshow aaa servers\nshow radius statistics')}<p>Pour ne toucher qu’au témoin, renouvelle la prise via <code>dot1x re-authenticate interface Gi1/0/2</code> ou la fiche du terminal. Après une reprise, note le nouvel identifiant avant de lancer les sondes.</p>`),
        quiz('La sonde AAA du commutateur reçoit Access-Reject pour le compte fictif. Que peux-tu valider ?',
          ['La preuve EAP-TLS du poste','Le trajet RADIUS d’accès pour cette requête','La livraison des enregistrements Start'],1,
          'Le serveur a répondu au NAS sur le trajet d’accès. La sonde part du commutateur sans EAP-TLS du poste. Un Start suit une admission et utilise son propre trajet de comptabilité.',true),
        say('Distinguer le silence du refus',`<p><code>test aaa group radius sonde-inconnue factice new-code</code> envoie une demande de test du NAS. Le compte est volontairement absent du serveur simulé. Après correction, <code>Access-Reject</code> confirme la réponse d’accès attendue. Une absence de réponse conduit à vérifier la source, le transport et la relation de confiance. Pour valider EAP-TLS, renouvelle ensuite une prise témoin et inspecte sa session.</p><p>Active <code>debug radius authentication</code> le temps du test, puis termine avec <code>undebug all</code>. La <a href="https://spg.xgslb-v3.cisco.com/c/en/us/td/docs/ios-xml/ios/security/s1/sec-s1-cr-book/sec-cr-t1.html">référence des commandes Cisco IOS</a> décrit la syntaxe de <code>test aaa group</code>.</p>`),
        mission(1,'Le client au mauvais endroit','Depuis sw-acces, isole le silence RADIUS, rétablis la source de gestion et vérifie les Start des deux témoins.'),
        recap('Le NAS est le client RADIUS. Sa source réelle doit correspondre à la déclaration.', 'UDP accès et UDP comptabilité se vérifient séparément.', 'Les attributs situent la demande et décrivent la décision à appliquer.')
      ],
      [
        ['Quels ports UDP usuels servent à RADIUS accès et comptabilité ?', '1812 pour les accès, 1813 pour la comptabilité.'],
        ['Quel champ localiserait une prise dans une demande RADIUS ?', 'NAS-Port-Id, interprété avec l’identité du NAS.'],
        ['Quel attribut transporte EAP au sein de RADIUS ?', 'EAP-Message.'],
        ['Quel attribut porte l’identifiant du VLAN dans le triplet tunnel ?', 'Tunnel-Private-Group-ID, utilisé avec Tunnel-Type VLAN et Tunnel-Medium-Type IEEE-802.'],
        ['Quel outil confirme qu’un paquet atteint réellement le service RADIUS ?', 'Une trace côté NAS et côté serveur corrélée avec les compteurs et journaux. Un ping teste seulement un autre type de trafic.']
      ]),
    chapter(3,'Certificats et contexte EAP',17,
      'Reconnais où TLS s’arrête et quelle identité le réseau attend au démarrage ou à l’ouverture de session.',
      ['Séparer preuve machine et utilisateur','Interpréter un abandon TLS','Contrôler la liaison à l’identité'],
      [
        quiz('Avant ouverture de session, où chercherais-tu la clé d’un poste qui doit rejoindre le réseau pour appliquer ses réglages de domaine ?',
          ['Dans le magasin de l’utilisateur seul','Dans le contexte ordinateur accessible au service','Dans la mémoire du commutateur'],1,
          'Le service peut agir dans le contexte ordinateur avant que le magasin utilisateur soit utilisable. Le commutateur relaie le dialogue EAP. Il ne détient pas la clé du supplicant.',true),
        say('EAP-TLS, preuve dans les deux sens',`<p>Dans EAP-TLS, le serveur présente un certificat et prouve la possession de sa clé. Le client valide la chaîne, l’usage serveur et le nom autorisé par le profil. Le client présente ensuite son certificat et démontre qu’il possède la clé correspondante. Le serveur applique ses règles de confiance, de validité, d’usage et de liaison entre l’identité certifiée et son objet d’annuaire.</p><p>Compare la feuille réellement présentée plutôt que celle qui devrait être utilisée. Une chaîne correcte dans le magasin de l’administrateur ne garantit pas que le service 802.1X possède la même ancre. L’accès à l’information de révocation dépend de la méthode, de la version et de la politique. Vérifie quels points doivent être joignables avant admission. <a href="https://www.rfc-editor.org/rfc/rfc9190">RFC 9190</a></p>`),
        say('Profil ordinateur, profil utilisateur',`<p>Un accès machine permet l’arrivée sur le réseau dès le démarrage, avant la connexion de Thomas. Le certificat se trouve alors dans le magasin ordinateur et le service doit pouvoir utiliser la clé. Un accès utilisateur tire son droit de l’identité de Léa. Il peut être établi après ouverture de session et employer un autre magasin, un autre principal et une autre stratégie.</p><p>Documente le changement de contexte pour les équipes poste. Un succès machine puis un rejet utilisateur peut entraîner une modification de droits et couper l’application. Une recette doit inclure démarrage sans session interactive, ouverture de session, verrouillage et reconnexion. La rotation de certificat et la révocation se traitent dans le cours PKI et certificats.</p>`),
        game('diff','Deux contextes, une erreur','Identifie la ligne qui explique l’échec.',{
          rounds:[
            {p:'Le poste ne se connecte jamais avant ouverture de session.',
              f:[['Profil','Ordinateur','Ordinateur'],['Magasin de l’unique feuille conforme','Ordinateur','Utilisateur'],['Usage client','Client Authentication','Client Authentication']],a:1,
              w:'Le service ne dispose pas de la feuille utilisateur au démarrage. Changer le type de VLAN ou émettre un autre certificat serveur ne rendrait pas cette clé accessible.'},
            {p:'Un seul terminal abandonne TLS. La chaîne est valide ailleurs.',
              f:[['Autorité','Aurora','Aurora'],['Nom attendu','srv-nps01.aurora.local','wifi.aurora.local'],['Date','Valide','Valide']],a:1,
              w:'Le nom attendu dans le profil est incompatible avec le certificat réellement présenté. Corrige le profil géré, sans desserrer la validation.'}
          ]
        }),
        quiz('Le certificat est dans le magasin correct avec le bon EKU, mais le service ne peut pas signer. Quelle piste est prioritaire ?',
          ['La clé et son fournisseur sont utilisables dans ce contexte','Le VLAN est étiqueté sur le trunk','La stratégie est classée en dernier'],0,
          'Le certificat public ne permet pas de produire la signature du dialogue. Le VLAN et l’ordre des stratégies peuvent poser d’autres problèmes après la réussite de la preuve.'),
        say('Un diagnostic TLS à trois traces',`<p>Sur le poste filaire Windows, relève le journal opérationnel du service Wired AutoConfig. Pour le Wi-Fi, consulte WLAN AutoConfig. Si le doute porte sur chaîne ou révocation, la trace CAPI2 peut aider à préciser le certificat et la vérification concernés. Sur NPS, corrèle le certificat configuré dans la méthode avec le journal de sécurité. Sur le NAS, repère le dernier échange EAP et l’heure de tentative.</p><p>Si le poste abandonne la négociation dès la présentation du serveur, la fin peut être visible au poste sans rejet explicite du serveur. Si le serveur reçoit la preuve client puis la refuse, examine usages, échéance, révocation, accès à l’annuaire et liaison forte avec le compte. <a href="https://learn.microsoft.com/en-us/troubleshoot/windows-client/networking/802-1x-authentication-issues-troubleshooting">Dépannage 802.1X Windows</a></p>`),
        mission(2,'Deux magasins, deux identités','Rétablis le poste avant connexion et la tablette dans son contexte utilisateur.'),
        recap('Le profil fixe le magasin, le nom attendu et la politique de validation.', 'La possession de la clé et la liaison au compte sont des vérifications distinctes.', 'Un abandon TLS du poste et un refus serveur s’investiguent sur des traces différentes.')
      ],
      [
        ['Qui valide le certificat serveur au cours d’EAP-TLS ?', 'Le supplicant, selon le profil qui fixe notamment les ancres et les noms attendus.'],
        ['Quel usage étendu attend-on du certificat client EAP-TLS ?', 'Client Authentication, selon les exigences du profil et de la plateforme.'],
        ['Quel magasin est nécessaire pour le démarrage machine dans l’atelier ?', 'Le magasin ordinateur, avec une clé utilisable par le service.'],
        ['Pourquoi la clé privée est-elle indispensable ?', 'Le supplicant doit prouver sa possession en produisant l’opération cryptographique attendue par TLS.'],
        ['Qu’assure la liaison forte au compte ?', 'Que la preuve par certificat est associée à l’objet d’identité autorisé dans l’annuaire.']
      ]),
    chapter(4,'Les matériels sans supplicant',15,
      'Réserve MAB aux dossiers connus et préserve le téléphone comme le poste raccordé derrière lui.',
      ['Évaluer une dérogation MAC','Associer le profilage à l’inventaire','Isoler voix et données'],
      [
        say('À quel moment MAB entre en jeu',`<p>MAC Authentication Bypass fait intervenir le NAS quand le terminal ne propose pas de méthode 802.1X utilisable. Le commutateur émet une requête RADIUS en construisant l’identité à partir de la MAC selon la convention de son implémentation. Garde 802.1X en tête de la politique pour les postes gérés. La transition sur silence dépend de la plateforme et des temporisations. Ne transforme pas automatiquement un rejet TLS explicite en autorisation par adresse.</p><p>Une adresse MAC donne un repère de liaison et se recoupe avec l’inventaire. Elle n’apporte pas la même garantie cryptographique que le certificat d’un poste. Limite la dérogation à la prise, au rôle et à la durée approuvés.</p>`),
        say('Profilage et approbation du propriétaire',`<p>Les annonces LLDP, les attributs DHCP, l’identifiant du constructeur et les informations de parc peuvent conforter un dossier. Chacun a ses limites. Un micrologiciel neuf peut modifier l’empreinte DHCP. Un téléphone absent peut laisser seulement l’annonce du poste derrière lui. Documente la combinaison d’indices qui prépare la décision, puis demande une confirmation physique pour une nouvelle dérogation ou un déplacement.</p><p>Chez Aurora, l’imprimante et le téléphone reçoivent chacun leur propre stratégie. Leurs filtres autorisent uniquement les dépendances utiles au rôle. Un propriétaire est responsable de renouveler la dérogation avant son échéance et de retirer l’entrée quand le matériel part en stock.</p>`),
        game('nacRegistry','Ouvre le registre du guichet','Attribue une méthode et une durée de dérogation à chaque dossier de la vague.'),
        quiz('Une nouvelle adresse arrive avec une empreinte DHCP compatible Imprimante. Quel droit peux-tu en déduire immédiatement ?',
          ['L’accès à tout le VLAN de données','Le profil constitue une piste à vérifier avant approbation','Le droit Voix si LLDP est absent'],1,
          'Le profilage aide à orienter l’inventaire. Le propriétaire et la prise doivent être recoupés. Une empreinte seule ne justifie aucun domaine ni droit métier.'),
        say('Deux identités sur la prise du téléphone',`<p>Sur le port 4, le téléphone porte son service et relaie le poste en aval sur le lien de données. Le mode <code>multi-domain</code> représente une identité voix et une identité données. Le VLAN voix est configuré et annoncé selon les mécanismes supportés par le matériel, par exemple LLDP-MED. Le NAS applique aussi des règles permettant d’identifier le domaine voix, qui dépendent de la plateforme et des attributs de politique.</p>${cfg('interface Gi1/0/4\n switchport voice vlan 50\n authentication host-mode multi-domain\n authentication order dot1x mab\n dot1x pae authenticator\n mab')}<p>Vérifie deux lignes dans le détail de session et deux sondes positives. N’ajuste pas le mode d’hôtes de toutes les prises pour traiter ce seul câblage.</p>`),
        say('Le budget de silence',`<p>Le délai d’arrivée d’un matériel silencieux peut peser sur le démarrage du téléphone et l’impression du premier ticket. Dans l’atelier, le budget de silence se calcule à partir de la période d’émission EAPOL et du nombre de relances. Le délai RADIUS s’ajoute selon le nombre de tentatives et leur attente. Mesure les démarrages réels avant de transposer une estimation à une plateforme.</p><p>Les commandes de lecture <code>show lldp neighbors detail</code> et <code>show mac address-table interface Gi1/0/4</code> apportent des indices complémentaires. Depuis la fiche du port, vérifie le budget proposé et compare le code de décision du registre avec les symptômes de délai.</p>`),
        quiz('Sur la prise 4, Voix fonctionne et CRM reste indisponible sur le PC aval. Quel relevé compares-tu en premier ?',
          ['Les sessions VOICE et DATA de la prise','La seule annonce LLDP du téléphone','La durée de la dérogation de l’imprimante'],0,
          'Les sessions indiquent la méthode et les droits de chacune des deux identités. LLDP décrit le voisin voix et ne renseigne pas sur la preuve du poste. L’échéance de l’imprimante concerne la prise 3.'),
        mission(3,'Les exceptions du guichet','Configure 802.1X et MAB sur les prises du guichet, puis compare les sessions voix et données de la prise 4.'),
        recap('MAB utilise une identité de liaison et s’encadre par une dérogation.', 'Le profilage assiste le rapprochement avec le parc.', 'Un port multi-domain porte des décisions voix et données séparées.')
      ],
      [
        ['Que signifie MAB ?', 'MAC Authentication Bypass, une admission où le NAS utilise une identité dérivée de l’adresse MAC du matériel.'],
        ['Quel événement déclenche typiquement MAB après dot1x ?', 'Le silence d’un matériel dépourvu de supplicant utilisable, selon la politique du NAS.'],
        ['Que recouper avant d’approuver une exception MAB ?', 'Responsable, équipement physique, prise, profil observé, portée des flux et date de fin.'],
        ['Pourquoi conserver deux sessions au port du téléphone ?', 'Le service voix et le poste aval portent des identités et des droits distincts.'],
        ['Quelle commande révèle les annonces LLDP du matériel dans le simulateur ?', 'show lldp neighbors detail.']
      ]),
    chapter(5,'Les droits effectivement installés',17,
      'Un accord peut être suivi d’une absence de VLAN, d’une dACL inexploitable ou d’un trafic bloqué par la distribution.',
      ['Tracer la segmentation de bout en bout','Relier VLAN, dACL et groupes','Vérifier des flux positifs et négatifs'],
      [
        say('Le VLAN demandé et le VLAN transporté',`<p>NPS ou un autre moteur renvoie l’identifiant du VLAN dans le triplet tunnel. Au moment d’ouvrir l’accès, le commutateur doit disposer de ce VLAN. Le trunk vers le niveau supérieur et le routage doivent aussi le porter. Une session Authorized peut donc être correcte localement alors que les paquets n’atteignent jamais le relais DHCP.</p><p>Sur une prise dynamique, l’équipement peut recevoir un VLAN différent de son VLAN initial. Mesure la réacquisition du bail et l’accès à la passerelle dans le segment attendu. L’étiquette de la prise et le réseau obtenu avant authentification ne permettent pas de conclure sur l’accès final.</p>`),
        say('Filtre téléchargé et groupe de sécurité',`<p>Une <b>dACL</b> est une liste dynamique que le NAS sait installer pour une session. Elle représente un ensemble de flux autorisés ou interdits sur le point d’accès au réseau. Dans une intégration compatible, elle peut être renvoyée par des attributs propres au fournisseur ou référencée pour récupération. Vérifie la syntaxe, les capacités et la priorité par rapport aux filtres locaux.</p><p>Un <b>SGT</b> associe un groupe de sécurité à la session. Le réseau utilise ce contexte avec un contexte de destination pour décider. La valeur de l’étiquette n’est pas à elle seule une règle. Il faut une façon de transporter ou de retrouver le groupe et un composant d’application configuré. L’atelier représente ces couches par des listes de services superposées.</p>`),
        game('nacCircuit','Rétablis le circuit monétique','Corrige les ruptures dans l’ordre où elles empêchent le service, puis vérifie le refus d’administration.'),
        quiz('Le journal indique Access-Accept, la session est Authorized sur 60 et le trunk ne transporte pas 60. Que modifies-tu ?',
          ['Le mot de passe utilisateur','Le transport du VLAN sur le chemin prévu','La durée du certificat serveur'],1,
          'Le NAS a déjà accepté la preuve et appliqué le VLAN local. Le transport manquant explique la rupture après la prise. Changer les preuves affecterait les admissions futures en laissant le trunk inchangé.'),
        say('Trois contrôles sur POS-06',`<p>La dACL POS doit limiter le terminal à la préparation et à la monétique. Le segment de routage 60 doit conduire à la passerelle métier attendue. La matrice doit laisser le groupe 60 atteindre Paiement. Si l’un des trois contrôles masque une permission trop large ailleurs, une simple sonde négative n’identifie pas la dérive. Relève aussi l’état de chacune des couches.</p>${cfg('show authentication sessions interface Gi1/0/6 details\nshow vlan id 60\nshow interfaces trunk\nshow ip access-lists POS\nshow cts role-based sgt-map all')}<p>Les commandes <code>lab probe POS-06 Paiement</code> et <code>lab probe POS-06 Admin</code> représentent une recette de flux synthétique. Le premier résultat doit réussir et le second échouer sur la même session.</p>`),
        explore(4,'Lis les trois familles de règles','Ouvre Segmentation. Repère les filtres locaux, le routage par VLAN et la matrice des groupes avant de modifier le témoin.','filters','Ouvre Segmentation'),
        quiz('Le trunk doit reprendre le VLAN 60 en conservant tous les VLAN déjà transportés. Quel geste choisis-tu ?',
          ['Remplacer la liste autorisée par le seul VLAN 60','Ajouter 60 à la liste autorisée du trunk','Forcer le VLAN d’accès de la caisse à 60'],1,
          'L’ajout conserve les VLAN présents et rétablit le transport de 60. Une liste remplacée par 60 coupe les autres services. Changer le VLAN d’accès ne modifie pas la liste du trunk et la session est déjà sur 60.',true),
        mission(4,'Accord reçu, caisse isolée','Identifie le VLAN attribué et ajoute-le au trunk. Vérifie le paiement et le refus Admin depuis la caisse.'),
        recap('Le VLAN doit être installé localement et transporté jusqu’à destination.', 'dACL et SGT utilisent des capacités propres à la plateforme.', 'La recette combine contrôle des politiques et sondes des flux.')
      ],
      [
        ['Qu’indique un VLAN dynamique renvoyé par RADIUS ?', 'Le segment à appliquer à la session, à condition que l’équipement sache l’installer et que le chemin le transporte.'],
        ['Quel symptôme suggère un trunk incomplet après Accept ?', 'Le NAS affiche un VLAN effectif, mais le terminal ne rejoint pas les dépendances de ce segment.'],
        ['Quel rôle joue une dACL ?', 'Elle applique un filtre de trafic associé à une session sur un NAS compatible.'],
        ['Quel rôle joue un SGT ?', 'Il porte un groupe de sécurité que la matrice utilise dans sa décision de trafic.'],
        ['Pourquoi vérifier le filtre même après un test négatif réussi ?', 'Le blocage peut venir d’une autre couche et masquer une permission excessive dans le filtre.']
      ]),
    chapter(6,'L’autorisation après l’admission',16,
      'Rapproche CoA, Start, mise à jour et Stop sans confondre changement et trafic métier.',
      ['Distinguer CoA et Disconnect','Rapprocher les événements comptables','Appliquer un changement ciblé'],
      [
        say('L’autorisation change de sens',`<p>Le NAS ouvre normalement l’authentification vers RADIUS. Lors d’une requête de changement dynamique, une source autorisée envoie une demande au NAS qui détient la session. Le port UDP usuel du service de changement dynamique est <b>3799</b>. Accorde le trajet et la relation de confiance sur chaque NAS. Le périmètre des attributs et des actions reçus doit être vérifié par implémentation.</p><p>Un <code>CoA-Request</code> demande une modification. Certains NAS disposent d’une action particulière de réauthentification. Un <code>Disconnect-Request</code> demande de fermer une session. Les retours possibles incluent ACK et NAK. Le code d’erreur 503 indique qu’un contexte de session n’a pas été trouvé. <a href="https://datatracker.ietf.org/doc/html/rfc5176">RFC 5176</a></p>`),
        say('Prouver que le bon membre a changé',`<p>Rapproche identité, NAS et identifiant de session. Sur les prises partagées, une relance d’interface peut concerner à la fois téléphone et poste aval. Sur un contrôleur radio, vérifie quel équipement détient réellement la session. Un acquittement donne le résultat de la demande dynamique. Vérifie ensuite la nouvelle décision, la session appliquée et l’application métier.</p><p>Dans le simulateur, le CoA réauthentifie le terminal désigné. Cette action est une convention de l’atelier représentant une capacité d’équipement. Avant un déploiement, valide l’action exacte renvoyée par le moteur et le comportement de la version de NAS à la réception.</p>`),
        game('order','Du droit enregistré au droit actif','Remets la séquence de changement ciblé dans l’ordre.',{
          items:['Enregistrer la nouvelle politique pour la preuve suivante','Relever le NAS et l’identifiant de la session en place','Demander le changement ciblé au NAS','Lire la réponse et vérifier la session installée','Sonder les destinations sur la nouvelle session']
        }),
        quiz('Le NAS répond ACK au CoA. Quelle observation démontre l’accès attendu après l’action ?',
          ['L’ACK seul','Le résultat de la nouvelle session et une sonde liée à son identifiant','Le Start d’un ancien poste sur le même VLAN'],1,
          'ACK concerne la requête dynamique. Le NAS et la sonde montrent les droits en place et le trafic qui en résulte. Un ancien Start décrit une autre session.'),
        say('Les trois temps de la comptabilité',`<p>Le NAS envoie <code>Acct-Status-Type = Start</code> quand le service démarre. Selon configuration, il envoie des <code>Interim-Update</code> entre le début et la fin. <code>Stop</code> documente la clôture et peut fournir une cause. Rapproche <code>Acct-Session-Id</code> dans le contexte du NAS et des horodatages. Après une coupure, un Stop peut manquer. Une ligne en cours dans le journal n’est donc pas une preuve suffisante de présence.</p><p>Dans le laboratoire, le temps ne progresse que si tu l’avances explicitement. Les intervalles sont regroupés lors d’un saut. Observe <code>lab accounting</code>, puis <code>lab wait 300</code> une fois l’intervalle réglé à cinq minutes. <a href="https://www.rfc-editor.org/rfc/rfc2866">RFC 2866</a></p>`),
        say('Revoir la priorité avant le CoA',`<p>Dans le moteur d’Aurora, on parcourt les stratégies par ordre jusqu’à la première dont les conditions correspondent. Une contrainte de méthode sur cette stratégie peut terminer la demande. Déplacer une règle change l’issue de toutes les identités qui tombent dans son périmètre. La vue Couverture aide à repérer une règle masquée avant de déplacer le droit existant.</p><p>Dans la mission suivante, les deux témoins commerciaux doivent obtenir une durée courte. Change d’abord la configuration, puis utilise CoA. Si le transport d’accès marche et que CoA reste muet, contrôle le chemin inverse avant de modifier le secret commun de transport d’accès.</p>`),
        mission(5,'Un changement en sens inverse','Applique la nouvelle stratégie aux deux postes commerciaux et observe la reprise du suivi.'),
        recap('CoA et Disconnect ciblent le NAS qui détient la session.', 'ACK doit être suivi d’une lecture du droit effectif et d’une sonde.', 'Start, Interim-Update et Stop se rapprochent par session et NAS.')
      ],
      [
        ['Quel port UDP est couramment utilisé pour CoA et Disconnect ?', '3799 sur le destinataire dynamique, sous réserve de configuration.'],
        ['Quelle différence sépare CoA et Disconnect ?', 'CoA demande un changement d’autorisation, Disconnect demande de terminer la session.'],
        ['Que signifie le code d’erreur CoA 503 ?', 'Le NAS ne trouve pas le contexte de session demandé.'],
        ['Quel attribut rapproche Start et Stop ?', 'Acct-Session-Id dans le contexte du même NAS.'],
        ['Pourquoi une session comptable sans Stop doit-elle être recoupée ?', 'Une coupure ou une perte du trajet peut avoir empêché sa clôture d’être enregistrée.']
      ]),
    chapter(7,'Du socle NPS au moteur NAC',15,
      'Choisis une méthode et une plateforme sur la base de preuves, de critères et de fonctions réellement prises en charge.',
      ['Comparer TLS, PEAP et TEAP','Lire les règles de NPS','Évaluer une alternative RADIUS et NAC'],
      [
        say('PEAP et sa méthode interne',`<p>PEAP établit un tunnel TLS authentifiant le serveur, puis traite une méthode interne. Un déploiement courant sous Windows utilise EAP-MSCHAP v2 à l’intérieur. La vérification du serveur reste indispensable, en particulier le nom autorisé et l’ancre distribuée par la gestion de parc. Une exception PEAP doit être documentée, limitée à un groupe et assortie d’une date de retrait.</p><p>PEAP et EAP-TLS répondent à des besoins différents. Dans un parc géré auquel on sait distribuer certificats et profils, privilégie la preuve par certificat. Pour toute migration, mesure les appareils réellement capables de l’utiliser avant de retirer le dernier chemin autorisé.</p>`),
        say('TEAP et liaison des preuves',`<p>TEAP permet d’exécuter des méthodes internes dans un tunnel TLS. Dans le scénario Aurora, une preuve ordinateur et une preuve utilisateur du groupe Ventes sont traitées dans une seule transaction. Le chaînage rattache les résultats au même échange. Deux admissions EAP successives, l’une machine et l’autre utilisateur, n’apportent pas automatiquement cette propriété.</p><p>TEAP exige des capacités compatibles des deux côtés et un réglage cohérent des méthodes internes. Microsoft documente le support de TEAP côté supplicant Windows et l’absence de prise en charge côté NPS. Aurora sépare donc le moteur NPS de base du profil NAC enrichi de l’atelier. <a href="https://learn.microsoft.com/en-us/windows-server/networking/technologies/extensible-authentication-protocol/network-access">Méthodes EAP sous Windows</a></p>`),
        game('sort','Sélectionne le mécanisme de preuve','Classe les cas selon le mécanisme qui répond au besoin.',{
          cats:['EAP-TLS','PEAP de migration','TEAP','MAB ciblé'],
          items:[
            ['Preuve machine par certificat au démarrage',0,'Le service machine doit accéder à la clé utilisable avant ouverture de session.'],
            ['Tunnel serveur et mot de passe interne sur un poste ancien',1,'L’exception est limitée et la vérification du serveur reste requise.'],
            ['Deux preuves internes liées dans la même transaction',2,'Le supplicant et le moteur doivent tous deux prendre en charge le chaînage.'],
            ['Imprimante à dérogation physique validée',3,'Le rôle Impression limite le droit associé à l’adresse de liaison.']
          ]
        }),
        quiz('Le cahier des charges exige machine et utilisateur liés dans une seule transaction. Quelle combinaison répond au besoin ?',
          ['TEAP sur les deux extrémités, avec méthodes internes adéquates','Deux profils EAP non liés avec un changement de magasin','Une règle MAB après la connexion'],0,
          'TEAP fournit le cadre de chaînage. Deux admissions successives n’ont pas la même liaison et MAB ne vérifie pas ces deux preuves.'),
        say('Ce que NPS administre',`<p>NPS peut traiter les demandes comme serveur RADIUS ou les orienter comme proxy. Les stratégies de demande de connexion définissent où traiter la demande. Les stratégies réseau évaluent les conditions, les contraintes et les paramètres d’autorisation. Examine la première stratégie applicable, la façon dont les propriétés du compte sont traitées, la méthode EAP permise et le jeu d’attributs renvoyé.</p><p>Sur Windows Server, ouvre la console NPS pour les clients et stratégies. Configure séparément la journalisation de sécurité et la comptabilité selon les besoins d’exploitation. L’interface de l’atelier rassemble ces concepts et ajoute les fonctions de parc, de changement dynamique et de segmentation du moteur compatible.</p>`),
        say('Comparer une alternative sur un témoin',`<p>Un serveur RADIUS extensible peut convenir si l’équipe veut maintenir elle-même ses politiques et ses intégrations. Une plateforme NAC intégrée fournit souvent registre de périphériques, profilage, orchestration et intégration des NAS. Demande une démonstration portant sur tes versions de pilotes, téléphones, commutateurs et contrôleurs. Vérifie aussi les chemins d’exploitation des certificats et la mise à jour des déclarations NAS.</p><p>Formalise les fonctions minimales. Aurora compare EAP-TLS machine et utilisateur, choix des certificats, règles de priorité, comptabilité exploitable, rôle hors ligne en panne, et capacité à révoquer ou réauthentifier une session précise. La compatibilité des VSA et des profils doit être prouvée avant de considérer les politiques comme portables.</p>`),
        explore(6,'Repère le moteur de décision','Ouvre Service RADIUS et localise les réglages de méthodes. Le cours utilise un moteur enrichi pour TEAP.','server','Ouvre Service RADIUS'),
        recap('PEAP sécurise une méthode interne par un tunnel dont le serveur doit être validé.', 'TEAP peut lier des preuves machine et utilisateur avec un moteur compatible.', 'NPS et les autres moteurs se comparent avec des témoins et des fonctions vérifiées.')
      ],
      [
        ['Quelle preuve serveur exige PEAP avant la méthode interne ?', 'Un certificat de serveur valide dont la chaîne et le nom correspondent au profil géré.'],
        ['Que permet le chaînage TEAP ?', 'La liaison de plusieurs preuves, par exemple machine et utilisateur, dans une même transaction.'],
        ['NPS termine-t-il TEAP selon la documentation Microsoft ?', 'Non. La documentation distingue le supplicant Windows compatible du serveur NPS qui ne termine pas TEAP.'],
        ['Quelle différence sépare les stratégies de demande de connexion et réseau dans NPS ?', 'Les premières choisissent le traitement local ou distant. Les secondes décident des droits et contraintes du traitement local.'],
        ['Que vérifier avant de changer de moteur RADIUS ?', 'Les versions et fonctions du NAS, les méthodes EAP, les attributs, le suivi, le secours, la gestion du parc et l’interopérabilité réelle.']
      ]),
    chapter(8,'Sur la radio du stade',16,
      'Distingue association radio, échange EAP, installation des clés et admission dynamique.',
      ['Diagnostiquer WPA3-Enterprise','Vérifier PMF et contexte utilisateur','Distinguer association et accès métier'],
      [
        say('De la cellule radio au service de preuve',`<p>Sur le SSID Aurora-Interne, la tablette annonce ses capacités lors de la découverte et de l’association. Le réseau WPA3-Enterprise strict requiert la protection des trames de gestion robustes, appelée PMF, en plus de la suite d’authentification entreprise correspondante. Un problème de pilote ou de profil peut empêcher l’association avant tout événement RADIUS.</p><p>Le mode WPA3-Enterprise 192 bits est un profil distinct avec des contraintes cryptographiques supplémentaires. Il faut vérifier la compatibilité des terminaux, des réglages du WLAN et du service d’authentification avant de l’imposer. L’atelier représente le mode entreprise standard, en distinguant PMF et choix de méthode EAP. <a href="https://www.cisco.com/c/dam/en_us/training-events/events/engage-tech-days/2026/nyc/the-wifi-buffet-a-high-level-guide-to-wifi.pdf">Modes de sécurité Wi-Fi, Cisco</a></p>`),
        say('Quatre états à corréler',`<p>Le terminal doit être associé, terminer EAP, installer les clés radio de la session, puis utiliser le réseau qui lui est attribué. Sur un contrôleur, retrouve le terminal, le point d’accès, le SSID et la décision AAA. Sur le serveur, retrouve la demande RADIUS du contrôleur ou de la borne selon l’architecture. Dans l’atelier, le client RADIUS de la radio est <b>wlc01</b>.</p><p>Après EAP, l’autorisation dynamique du contrôleur permet d’appliquer le VLAN de réponse. Si le VLAN métier manque sur le transport, le client peut afficher le SSID comme connecté tout en restant sans service. Vérifie aussi le renouvellement du bail et la découverte DNS avant d’ouvrir un incident applicatif.</p>`),
        game('pick','Quel journal en premier ?','Place chaque incident sur le bon étage radio.',{
          rounds:[
            {p:'Le contrôleur indique que la tablette ne satisfait pas PMF et RADIUS ne voit rien.',o:['Association du terminal','Comptabilité RADIUS','Routage Tickets'],a:0,
              w:'Le problème arrive lors de l’association. Une politique RADIUS ou métier n’est pas encore invoquée.'},
            {p:'Léa apparaît connectée. Le contrôleur a un accord et le service Tickets est injoignable.',o:['Capacité PMF','VLAN, bail et routage','Mot de passe PEAP'],a:1,
              w:'L’admission existe. Vérifie le VLAN réellement installé, le bail et la passerelle avant de modifier la méthode.'}
          ]
        }),
        quiz('Sur quoi doit porter le nom de serveur demandé par le profil EAP-TLS ?', ['Le SSID Aurora-Interne','Le nom DNS autorisé dans le certificat du service EAP','Le nom d’une prise de commutateur'],1,
          'Le SSID sélectionne le réseau. La validation TLS vérifie le serveur EAP selon le nom configuré et présenté. La prise aide à tracer le NAS filaire.'),
        say('Préparer le parc au profil strict',`<p>Déploie le SSID et les paramètres de validation avant de couper l’ancien accès. Vérifie un témoin neuf sans cache de certificat ni configuration antérieure. Rejoue l’association après veille, le retour dans la cellule et le passage entre bornes. Rapproche les sessions et les transitions, car une reprise radio n’est pas nécessairement une preuve complète renouvelée.</p><p>Pour un terminal hors périmètre, conserve un dossier de migration séparé avec durée, propriétaire et droits de secours limités. Le profil de production doit rester explicite sur le mode de sécurité et sur l’ancre. Dans la mission, Léa conserve EAP-TLS utilisateur et LT-Double utilise TEAP sur son port filaire.</p>`),
        say('Les deux NAS dans la recette',`<p>Prépare deux témoins. Sur la tablette, compare l’état du profil radio, le nom EAP et le rôle Assistance mobile. Sur LT-Double, la vue Décision indique les deux résultats de preuve via l’étape Chaînage. Les enregistrements Start doivent provenir du contrôleur et du commutateur respectivement. Un succès sur le deuxième atteste que le moteur et la méthode du premier ne sont pas la cause du défaut d’association.</p><p>Les sondes Tickets et CRM attestent que chaque rôle atteint sa destination. Répète une sonde Admin pour confirmer que ni l’accès sans fil ni le rôle commercial ne suggèrent des privilèges de gestion.</p>`),
        mission(6,'Deux preuves et une cellule radio','Rétablis le réseau strict et vérifie une admission TEAP séparée.'),
        recap('Association et PMF précèdent RADIUS.', 'WPA3-Enterprise standard et 192 bits ont des exigences de compatibilité différentes.', 'Le NAS qui tient la session doit porter l’autorisation et la comptabilité.')
      ],
      [
        ['Que signifie PMF ?', 'Protected Management Frames, la protection de certaines trames de gestion robustes.'],
        ['Une erreur PMF peut-elle produire aucun journal RADIUS ?', 'Oui, si elle empêche le terminal de terminer l’association et donc de lancer EAP.'],
        ['Quel NAS représente la radio dans le laboratoire ?', 'wlc01, le contrôleur associé au SSID Aurora-Interne.'],
        ['Le mode WPA3-Enterprise 192 bits est-il le profil standard ?', 'C’est un profil distinct avec des exigences cryptographiques supplémentaires.'],
        ['Quel contrôle vient après l’accord sur le Wi-Fi ?', 'Vérifier l’état radio, les clés installées, le VLAN effectif, le bail et le service métier.']
      ]),
    chapter(9,'Trouver la première rupture',16,
      'Lis le bon journal pour le bon événement et corrèle le temps, le NAS, la prise et la session.',
      ['Corréler les journaux NPS et les traces du NAS','Interpréter événements et raisons','Vérifier un correctif ciblé'],
      [
        say('Commence par le défaut observable',`<p>Un accès absent peut commencer au lien, à l’association radio, au supplicant, au transport RADIUS, à la preuve, à l’autorisation du NAS ou au flux lui-même. Note la première étape manquante et fais une tentative datée avec un seul témoin. Enregistre l’heure en UTC, le port, l’identité présentée, le NAS et, s’il existe, l’identifiant de session.</p><p>Dans le journal de sécurité Windows, <code>6272</code> correspond à un accès accordé et <code>6273</code> à un accès refusé. Un événement peut porter un code de raison plus précis, par exemple 16 pour un échec lié aux informations d’identification et 48 lorsqu’aucune stratégie réseau n’a été trouvée pour la demande. Lis aussi le texte du motif, la stratégie réseau et la méthode. <a href="https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/troubleshoot-network-policy-server">Diagnostics NPS</a></p>`),
        say('Le silence et le refus',`<p>En cas de silence, vérifie d’abord si le NAS a émis. Un mauvais port UDP, un client non déclaré ou une intégrité invalide peuvent empêcher de recevoir une réponse exploitable. Côté NPS, des événements de service comme 13 pour un client inconnu et 18 pour un authentificateur invalide peuvent orienter l’investigation. Un rejet explicite se lit dans la méthode ou la stratégie plutôt que comme une panne générale.</p><p>Une tentative TLS peut aussi s’interrompre à l’initiative du terminal. Dans ce cas, le journal du supplicant et la trace des certificats complètent le dernier Challenge. Les étiquettes CA, NAME et DATE dans l’exercice correspondent à des étapes du modèle. En production, consulte les codes et messages effectifs du fournisseur. <a href="https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/troubleshoot-network-policy-server">Événements de service NPS</a></p>`),
        game('match','Associe le symptôme à la première source','Pour chaque panne, choisis le contrôle prioritaire.',{
          pairs:[['Aucune demande côté serveur et zéro tentative NAS','Lien ou supplicant'],['NAS en émission et client inconnu','Source et relation de confiance'],['Dernier Challenge suivi d’un abandon du poste','Journal du supplicant et validation TLS'],['Sonde métier bloquée après accord installé','VLAN, filtre ou dépendance'],['Aucun Start malgré des droits valides','Transport ou configuration de suivi']]
        }),
        quiz('Que représente « 6273, raison 48 », dans le cas enseigné ?', ['Un Accord suivi d’un défaut DHCP','Un refus avec absence de stratégie réseau applicable','Une mise à jour comptable'],1,
          '6273 identifie le refus, 48 précise l’absence de règle applicable. Le DHCP se vérifie après admission et le suivi est un trajet séparé.'),
        say('Doser le débogage',`<p>En atelier, active les traces du commutateur, relance une prise témoin, puis coupe le débogage. Sur un appareil réel, évalue le volume, les limites de filtrage et les conséquences de la commande sur le matériel avant d’activer des traces. Réduis le périmètre aux observations nécessaires et applique la politique de rétention des identifiants.</p>${cfg('show authentication sessions interface Gi1/0/4 details\nshow radius statistics\ndebug radius authentication\ndot1x re-authenticate interface Gi1/0/4\nundebug all\nshow logging')}<p>Le port 4 entraîne les deux domaines. Si tu veux seulement rejouer l’échange d’un équipement, utilise sa fiche dans le simulateur et recoupe les identifiants du journal.</p>`),
        say('Éliminer les conclusions trop rapides',`<p>Une modification du filtre local peut interrompre des flux même sans nouvelle authentification. Une modification de stratégie de serveur peut rester invisible à la session jusqu’au prochain contrôle. Le simulateur montre ces deux effets dans la projection. Utilise-la pour expliquer pourquoi un poste continue à joindre CRM pendant une panne de service RADIUS ou pourquoi il le perd juste après un renouvellement.</p><p>Une fois le premier défaut corrigé, provoque une admission complète et repars du début de la trace. Après correction de l’adresse source, une dérogation expirée peut être le nouveau premier échec. Corriger le plus tôt dans la chaîne évite de réécrire des règles qui n’ont pas encore été évaluées.</p>`),
        game('order','Réparer et prouver','Ordonne une intervention sur un témoin en production.',{
          items:['Identifier prise, terminal et NAS de la tentative','Comparer l’émission NAS et la décision du serveur','Corriger la première rupture confirmée','Relancer uniquement le témoin concerné','Comparer la nouvelle session et les sondes au résultat attendu']
        }),
        recap('Lis séparément silence, refus, accord local et résultat applicatif.', 'Un événement NPS et son code de raison sont deux informations distinctes.', 'Un test ciblé et horodaté rend la correction vérifiable.')
      ],
      [
        ['À quoi correspond l’événement NPS 6272 ?', 'Une décision d’accès accordé, si l’audit correspondant est activé.'],
        ['À quoi correspond l’événement NPS 6273 ?', 'Une décision d’accès refusé, avec un motif à lire dans les champs associés.'],
        ['Que peut indiquer la raison 48 dans le scénario NPS ?', 'Aucune stratégie réseau applicable à la demande.'],
        ['Quand consulter CAPI2 pour 802.1X ?', 'Quand le diagnostic porte sur la construction de chaîne, le choix ou la validation d’un certificat sur Windows.'],
        ['Comment limiter le débogage lors d’un défaut sur une prise ?', 'Préparer un témoin et un horodatage, limiter la portée selon les commandes du NAS, reproduire une fois et couper les traces.']
      ]),
    chapter(10,'Passer de l’observation à la fermeture',17,
      'Découpe le pilote en vagues et adapte le secours à la cause de la rupture.',
      ['Comparer monitor, low impact et closed','Préparer un retour arrière','Garder les services critiques disponibles'],
      [
        say('Observation, impact limité, fermeture',`<p>En observation, la méthode AAA est testée et ses échecs restent visibles, tandis que le trafic peut continuer sur le réseau initial. En impact limité, un filtre préalable permet les flux indispensables à la mise en service. En fermé, les flux ordinaires attendent l’autorisation, avec les exceptions explicitement prévues par la configuration.</p><p>Les mécanismes réels et leur syntaxe varient. Dans ce commutateur simulé, <code>authentication open</code> avec une ACL d’entrée préalable illustre l’impact limité. <code>no authentication open</code> sélectionne la fermeture. Vérifie toujours le comportement et les modes de compatibilité sur la version réellement déployée.</p>`),
        say('Définir les flux préalables',`<p>Le profil BOOT de l’exercice couvre DHCP, DNS, temps et PKI. En production, détermine quelles communications sont réellement nécessaires avant admission et à quels serveurs. Modélise pour chaque flux l’adresse, le protocole, la direction et la dépendance. Par exemple, une racine d’entreprise peut déjà être déployée, tandis que l’obtention d’un bail ou la synchronisation de l’heure demeure nécessaire pour certains scénarios de préparation.</p><p>La perte du serveur AAA et le refus d’une identité sont deux causes avec des réponses distinctes. Lors d’une indisponibilité, un VLAN critique limité peut préserver la préparation sur des prises choisies. Un rejet explicite doit respecter l’autorisation prévue. Vérifie indépendamment ce qu’il advient des sessions déjà actives.</p>`),
        game('nacWindow','La fenêtre de déploiement','Prépare le retour, sélectionne le mode de chaque vague et exige une sonde avant validation.'),
        quiz('Une caisse autorisée perd son service lorsque le VLAN attribué ne fournit plus de bail. Quel contrôle ouvre la bonne piste ?', ['La distribution DHCP et le VLAN après admission','Le remplacement de tous les secrets RADIUS','Le passage immédiat de toutes les prises en mode fermé'],0,
          'Le symptôme survient après l’autorisation et la sélection du VLAN. Vérifie le bail, le relais et le transport. Modifier les secrets ou fermer le reste du site ajoute des variables sans réparer ce trajet.'),
        say('La fenêtre a un critère d’arrêt',`<p>Prépare un point de retour daté, une liste de prises, un correspondant métier et les conditions d’arrêt. Pour la billetterie, un appel de test entrant et sortant complète l’état voix. Pour la caisse, le test synthétique de paiement est rapproché du bail et de la session. Si un test critique échoue, interromps l’élargissement du lot, conserve la preuve puis applique le retour convenu à la portée nécessaire.</p><p>Dans Sauvegardes, nomme la référence avant modification. Dans Déploiement, sélectionne la vague et compare les droits projetés dans la fenêtre. La validation enregistre les modes. Les sessions peuvent être renouvelées ensuite de manière contrôlée. La page Perte du serveur teste une copie et conserve le service actif.</p>`),
        say('Vagues et prise partagée',`<p>Un lot de quelques prises connues facilite le rapprochement. N’extrapole pas la réussite d’un portable à un téléphone qui dépend de son VLAN voix, à une imprimante qui attend MAB ou à une caisse qui doit renouveler son bail. Sur une prise partagée, annonce le renouvellement des deux sessions. Contrôle les flux positifs et négatifs avec les propriétaires disponibles pendant la fenêtre.</p><p>En fermant progressivement, suis les taux de refus et les causes, la durée de reprise des services et l’état de la comptabilité. Date les exceptions et établis à quel moment le secours est autorisé. Une validation globale accumulée avant changement ne couvre pas les nouvelles sessions de la vague suivante.</p>`),
        quiz('Le poste inconnu reçoit un refus explicite alors que RADIUS répond. Quel sort lui réserver en mode fermé ?',
          ['L’ouvrir temporairement sur le VLAN initial','L’autoriser sur le VLAN critique','Le garder bloqué et examiner le motif du rejet'],2,
          'Le rejet est une décision reçue et la prise fermée bloque le trafic ordinaire. Le VLAN critique répond à une indisponibilité du serveur. L’ouverture sur le VLAN initial contournerait le refus.'),
        quiz('Après avoir remplacé la session de la caisse, quelle sonde valide la nouvelle recette ?',
          ['Le succès Paiement lié à la nouvelle session','La sonde Paiement de la session précédente','Une réponse au ping de gestion vers RADIUS'],0,
          'Le même identifiant lie la sonde à l’autorisation active. L’ancienne sonde décrit une session qui a pris fin. Le ping du NAS vérifie une partie du trajet de gestion, sans emprunter le chemin métier de la caisse.'),
        mission(7,'Fermer par vagues','Sauvegarde l’état initial, configure l’impact limité sur la caisse et ferme les prises du guichet et du témoin inconnu.'),
        recap('Chaque étape de déploiement a une politique préalable différente.', 'Le secours sur indisponibilité doit rester borné et distinct du refus.', 'Une vague combine point de retour, témoins, mesure et décision de poursuite.')
      ],
      [
        ['Quel est le but du mode monitor ?', 'Observer les méthodes et échecs sans fermer globalement l’accès initial.'],
        ['Que fait le mode low impact ?', 'Il limite les flux précédant l’admission avec un filtre prévu pour la préparation.'],
        ['Que contrôle le mode closed ?', 'Il ferme le trafic ordinaire tant qu’aucune autorisation applicable ne l’ouvre.'],
        ['Quel cas justifie un VLAN critique dans l’atelier ?', 'L’indisponibilité RADIUS pour une prise explicitement configurée, avec des flux de préparation bornés.'],
        ['Quels éléments préparer avant une vague ?', 'Périmètre, référence de retour, témoins, propriétaire métier, résultats attendus et critère d’arrêt.']
      ]),
    chapter(11,'Ouverture des portes',19,
      'Investiguer plusieurs défauts à la fois, puis apporter la preuve de rétablissement de chaque service du site.',
      ['Prioriser les corrections par dépendance','Valider le retour à l’état nominal','Rendre les preuves réutilisables par l’exploitation'],
      [
        say('Les minutes avant l’ouverture',`<p>Karim annonce l’ouverture du stade. La caisse doit pouvoir tester le trajet monétique sans effectuer de transaction réelle. La billetterie a besoin de son imprimante et du téléphone. Un cas de test sur la prise inconnue reste en place pour confirmer que le retour en service n’a pas élargi les accès.</p><p>Pose les rétablissements dans l’ordre de leurs dépendances. Une panne de relation RADIUS filaire explique plusieurs défauts sur les prises câblées. Elle n’explique pas l’abandon d’une tablette qui s’associe déjà et reçoit le premier Challenge. Attribue à chaque témoin un chemin de preuve et un verdict avant de modifier le lot suivant.</p>`),
        say('Reconstituer l’état de référence',`<p>Capture le paramétrage initial pour rendre le retour possible et conserver le contexte de l’incident. Vérifie les dépendances communes, client RADIUS, trajet de gestion, méthode, annuaire et comptabilité. Sur chaque NAS, compare ensuite la décision calculée et le droit installé. Corrige les rôles MAB sans réutiliser une dérogation de matériel absent.</p><p>Quand le premier défaut disparaît, refais un relevé de session. La nouvelle ligne peut révéler un problème plus loin, comme un bon accord local avec un VLAN absent du trunk. Utilise les sondes pour situer et vérifier chaque correction.</p>`),
        game('pick','Décide quelle preuve rend la prise disponible','Réponds aux questions pendant la réunion de recette.',{
          rounds:[
            {p:'La caisse a reçu Access-Accept, mais sa sonde Paiement échoue sur le trunk.',o:['Déclarer la caisse opérationnelle','Rétablir le transport puis revoir la session et la sonde','Présumer que le mot de passe a expiré'],a:1,w:'L’accord ne couvre pas le trajet de données. Le VLAN et la sonde établissent si la caisse atteint sa cible.'},
            {p:'La prise 4 a Voix accessible, mais le PC ne rejoint pas CRM.',o:['Valider seulement le téléphone','Examiner le domaine DATA et sa preuve séparément','Donner un rôle voisin au téléphone'],a:1,w:'Le téléphone et le poste sont indépendants dans la décision. Le succès voix ne valide pas les droits de données.'},
            {p:'La sonde négative date d’avant le dernier renouvellement.',o:['La réutiliser telle quelle','Changer le certificat','Refaire le test avec l’identifiant courant'],a:2,w:'Un test valide historiquement ne démontre pas les droits de la nouvelle session.'}
          ]
        }),
        quiz('La tablette et la caisse passent leurs services, mais aucune comptabilité n’arrive. Où concentrer la recherche ?', ['Flux UDP de comptabilité et configuration du suivi sur chaque NAS','Liste des noms approuvés dans TLS','VLAN dynamique de toutes les prises'],0,
          'La recette applicative indique que les admissions et leurs droits sont déjà en place. La comptabilité dispose de ses propres paramètres et d’un trajet à contrôler.'),
        say('La fiche de remise en service',`<p>Pour chaque témoin, consigne la prise et le domaine, la méthode, la stratégie, le VLAN et l’identifiant de session. Ajoute l’horodatage de la sonde positive, celui du refus attendu et le Start associé. Pour une exception, ajoute le propriétaire, l’échéance et la raison technique. Vérifie que le Service Desk sait retrouver la première trace à l’ouverture d’un prochain ticket.</p><p>Termine avec les points de retour encore valides et les écarts connus. Si la procédure de changement a modifié un réseau partagé, indique quels autres témoins restent à confirmer et qui est responsable. La preuve du service et la capacité de restaurer un état connu sont des livrables d’exploitation.</p>`),
        say('Se préparer au passage de relais',`<p>L’application suivante doit pouvoir reprendre la procédure sans deviner le résultat. Dans notre cas, l’équipe de garde a besoin du nom exact du serveur approuvé par le profil EAP, des adresses des deux NAS, du modèle de décision pour les appareils sans supplicant et de la délimitation des réseaux de secours. Les secrets ne font pas partie des copies de journaux remises à l’équipe métier.</p><p>Une chaîne de décision claire réduit le temps de diagnostic. Lance la mission et garde un ordre reproductible pour le contrôle initial, la réparation, le renouvellement et la recette. Le succès ici exige que les preuves restent liées aux sessions et aux sources après la résolution.</p>`),
        mission(8,'Ouverture des portes','Rétablis la billetterie, la radio et la caisse, puis démontre le cloisonnement auprès de Karim.'),
        recap('Une correction commune peut révéler des incidents locaux indépendants.', 'Le service rétabli et le privilège refusé se prouvent sur la session courante.', 'Le dossier d’exploitation conserve les traces, les propriétaires et le retour disponible.')
      ],
      [
        ['Quel ordre utiliser pour corriger plusieurs défauts ?', 'Commencer par les dépendances communes, puis suivre chaque preuve, autorisation locale et trajet métier.'],
        ['Quand une sonde doit-elle être répétée ?', 'Après tout changement de droit ou renouvellement susceptible de remplacer sa session de référence.'],
        ['Quels témoins valident une prise téléphone et poste ?', 'La session et le service Voix du téléphone, puis la session et le service métier du domaine DATA.'],
        ['Quel test de caisse réalise Aurora pendant la recette ?', 'Une sonde synthétique de Paiement depuis POS-06 et un refus attendu vers Admin.'],
        ['Que conserver dans le dossier transmis à l’exploitation ?', 'Prises, identités, sessions, verdicts, résultats de sondes, dérogations, responsables et points de retour.']
      ])
  ];
})(typeof window !== 'undefined' ? window : globalThis);
