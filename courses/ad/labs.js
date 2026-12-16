(function (G) {
'use strict';
const A=G.AurAD;
const chapters=[
['La liste de Karim',15,'Karim doit signer la revue trimestrielle. Le rapport imprimé ne donne que les membres directs du groupe Domain Admins. Léa reconnaît le nom de son équipe au milieu des comptes du coffre. Thomas change de métier et Ondalis a terminé sa prestation hier.','Conserve les deux accès de direction technique, le compte commercial de Thomas et la capacité de Léa et Hugo à traiter les demandes de la boutique. La fin de contrat impose de suspendre le compte externe en conservant son historique.','Compare Get-ADGroupMember "Domain Admins" avec sa variante -Recursive. Dans le graphe, suis aussi les lignes qui traversent Support.','Une appartenance retirée ne met pas fin aux sessions déjà établies. Préviens les responsables, consigne les retraits, puis renouvelle les sessions de test.'],
['Un poste pour chaque rôle',18,'Quentin a dépanné un lecteur de billets depuis PC-LEA avec son compte de domaine privilégié. Le poste isolé PAW-01 est prêt. Sofiane doit garder la gestion des serveurs métiers, mais son système de déploiement atteint aussi le serveur de synchronisation.','Ferme la session exposée, réserve les connexions privilégiées au poste isolé et valide la compatibilité AES avant de protéger le compte nominatif. Le secours reste hors du pilote et le serveur de synchronisation doit sortir du lot de Sofiane.','Distingue la session encore ouverte de la règle des futures connexions. Les deux apparaissent dans des vues différentes.','En production, déclenche aussi la procédure de réponse à incident pour le secret potentiellement exposé. Le changement de stratégie ne garantit aucune éviction.'],
['Le pilote de la boutique',21,'Léa teste le remplacement du secret local partagé sur PC-TEST. Le domaine fonctionne au niveau 2016, les contrôleurs et le client sont compatibles Windows LAPS et le compte local intégré est présent. La boutique reste hors du premier déploiement.','Prépare le schéma et les droits des machines, lie le profil au pilote et impose le chiffrement. Réserve la récupération aux techniciens Ops-T2 par la nouvelle politique et supprime la délégation héritée du groupe de lecture historique.','Le groupe Lecture-LAPS donne un accès historique via une règle distincte. Vérifie ses membres même si la nouvelle politique est correcte.','Une recette complète comprend une sauvegarde réussie, un refus de lecture hors équipe, une récupération autorisée et une nouvelle rotation après utilisation.'],
['Le dernier lecteur NTLM',23,'Le collecteur montre des validations NTLM pour la boutique. Hugo confirme que la caisse utilise un ancien client. Sur le pilote, une application appelle encore le serveur de vente par adresse IP. Le service possède déjà le nom principal associé au nom DNS canonique.','Rétablis le nom canonique, conserve une voie autorisée pour la caisse et limite le refus NTLM au pilote après audit. Active le profil de pare-feu métier et remplace le compte manuel du traitement nocturne par le compte géré déjà provisionné.','Dans Authentifications, filtre 4776 puis Boutique à tour de rôle. Les événements du contrôleur ne donnent pas à eux seuls le serveur de destination.','Organise un cycle qui inclut clôture de caisse et traitement de nuit. La simulation résume ce cycle dans la validation du pilote.'],
['Deux propriétaires de trop',25,'Le comité de changement relit les délégations. Support traite les mots de passe de la boutique mais peut aussi agir sur le groupe du plan de contrôle et modifier une GPO des contrôleurs. L’autorité interne publie un ancien modèle réservé en théorie à NPS.','Corrige les deux délégations sans perdre le service de proximité. Pour le modèle NPS, sépare la gestion, l’inscription, la provenance du nom et l’usage autorisé. Le certificat attendu sert uniquement à authentifier le serveur auprès des clients réseau.','Dans le graphe, regroupe les lignes par relation. Une même modification peut supprimer plusieurs chemins issus de membres différents.','Avant de clore le changement, contrôle les certificats déjà délivrés et le renouvellement NPS. Une nouvelle ACL ne raccourcit pas la validité des anciens certificats.'],
['Une trace sur chaque site',26,'À 18 h 04, une modification approuvée est visible sur SRV-AD02 mais le tableau central ne montre que SRV-AD01. Le responsable de permanence veut retrouver l’auteur, la cible et l’ordre des opérations même si la machine source devient indisponible.','Active les deux catégories du profil de collecte, cible les groupes avec une SACL, collecte les deux contrôleurs et isole les archives. Vérifie aussi la règle qui corrèle les événements sur une fenêtre bornée.','Contrôle d’abord la génération locale, ensuite le transport, puis la conservation. Une règle de détection ne peut pas fabriquer un événement absent.','Fais une modification témoin autorisée sur chaque source, puis compare identifiant de l’enregistrement, ordinateur, auteur et heure avec la copie centrale.'],
['Le pont de synchronisation',28,'Le pilote Cloud Sync concerne le personnel uniquement. Un ancien serveur Connect conserve un compte affecté à la bascule. Le propriétaire a validé la correspondance des identités et la reprise sur une infrastructure isolée, sans chevauchement des moteurs sur le même objet.','Isole les agents, utilise leur compte géré et conserve la correspondance des ancres. Limite le périmètre au personnel, approuve la prévisualisation contrôlée et suspends l’ancien compte une fois la reprise vérifiée.','Commence par la frontière d’administration. Les droits de l’agent et les objets exportés sont deux réglages indépendants.','En exploitation, garde un plan de retour testé. Une réduction de périmètre peut produire des suppressions dans le service cible. Vérifie les volumes avant tout export.'],
['Boss · Dernière entrée au stade',40,'Deux heures avant le match, une restauration de configuration a réintroduit plusieurs anciens droits. Le portail commercial est prêt à quitter LDAP. Le lecteur de la boutique doit rester disponible et Karim refuse tout retrait de contrôleur pendant la vente.','Restaure les protections précédentes, vérifie le graphe et les traces, puis migre le portail vers son fournisseur moderne. Laisse la caisse sous exception datée et prépare une reprise indépendante de la forêt.','Le nœud « Plan de changement Aurora » résume les contrôles par lot. Repère les écarts dans les anciens lots avant de traiter les applications.','Le comité attend les preuves de fonctionnement, la liste des exceptions et le résultat d’une restauration isolée. Zéro chemin connu ne constitue pas une attestation générale de sécurité.']
];
// Chaque fiche associe une décision à ses prérequis, au contrôle de recette et au retour arrière.
const data=`
1|1|da|Support dans Domain Admins|Present Absent||Retire le groupe Support des administrateurs du domaine.|Un groupe global imbriqué transmet ses droits à chaque membre effectif. La feuille de permanence contient deux techniciens et un commercial. Retirer seulement Thomas laisserait les deux techniciens administrateurs du domaine.|Vérifie que la liste récursive ne contient plus que adm-ql01 et Secours. Si un outil de support dépendait de ce privilège, donne-lui un rôle limité après validation du propriétaire.|Domain Admins/Support
1|1|commercial|Thomas dans Support|Present Absent||Sors Thomas de Support en gardant son compte actif.|Le changement de service ne ferme pas la relation de travail. Désactiver Thomas interromprait les ventes alors que seul son ancien rôle est caduc. Une appartenance héritée serait à traiter dans le groupe source.|Relis ses groupes après renouvellement de session. Fais confirmer par son manager qu’il ouvre le dossier Commerce et ne reçoit plus les tickets réservés au support.|Support/thomas
1|1|vendor|Compte Ondalis|Enabled Disabled||Suspends le compte ondalis sans le supprimer.|Une date de fin dans le contrat ne désactive pas automatiquement un compte AD. La suspension conserve l’identifiant de sécurité et permet de rapprocher les opérations passées du dossier de prestation.|Vérifie le refus d’une nouvelle ouverture de session et traite les sessions persistantes séparément. Toute réactivation demande une nouvelle échéance et un responsable interne.|@ondalis
1|1|reset|Support dans Reset-Boutique|Absent Present|commercial|Donne à l’équipe Support le rôle Reset-Boutique sans inclure Thomas.|Le groupe de rôle est déjà lié à une autorisation de réinitialisation sur les utilisateurs ordinaires de la boutique. Il ne couvre ni les comptes protégés ni la gestion des membres des groupes.|Utilise un compte témoin de la boutique et un compte hors périmètre. Si les deux tests réussissent, inspecte les droits hérités avant de rendre le service.|Reset-Boutique/Support
1|3|inherit|Périmètre du support|Domain Boutique|reset|Réduis la délégation du support à la boutique et conserve ses deux techniciens.|Une ancienne règle au niveau du domaine autorise la même opération ailleurs. Ajouter une autorisation plus précise ne supprime pas la première. Le profil Boutique retire la règle large tout en conservant le rôle ciblé.|Compare les droits effectifs sur un objet enfant et sur un utilisateur du siège. Conserve une copie de la liste de contrôle initiale pour rétablir une entrée bien identifiée en cas de régression.
2|1|session|Session de Quentin sur PC-LEA|Open Closed||Ferme la session de adm-ql01 sur PC-LEA.|Une session déconnectée peut conserver des éléments d’authentification. Le constat est issu de l’inventaire des sessions du poste. La console orchestre une fermeture après sauvegarde du travail avec l’accord de Quentin.|Vérifie sur PC-LEA que la session a disparu. Le graphe représente cette observation ponctuelle. En cas de doute sur le poste, garde les preuves et applique le plan d’incident.
2|2|logon|Connexion des comptes T0|Any PAW|session|Réserve les ouvertures de session administratives au PAW.|Le profil Aurora combine restrictions de connexion sur les postes ordinaires et canaux autorisés depuis l’environnement d’administration. Une GPO de refus appliquée au mauvais groupe pourrait aussi bloquer la reprise.|Depuis PAW-01, vérifie l’accès de gestion prévu. Sur un poste témoin ordinaire, contrôle un refus avec une identité de recette. Restaure le lien de stratégie précédent depuis l’accès de secours si nécessaire.
2|1|aes|Clés AES de adm-ql01|Unknown Verified||Valide la recette Kerberos AES de Quentin.|Le compte vient de changer de secret sur un contrôleur compatible. Le banc de recette examine un échange neuf et la disponibilité des clés. Il ne déduit pas la compatibilité du seul âge du domaine.|Conserve la preuve du succès AES et vérifie les services réellement utilisés. Si une dépendance exige NTLM, reporte la protection de ce compte et traite cette application avec son propriétaire.
2|1|protected|Quentin dans Protected Users|Absent Present|aes logon session|Protège adm-ql01 après la recette et garde Secours utilisable.|Les membres du groupe protégé subissent des restrictions de protocoles et de délégation. Un compte de service ou un accès de secours ajouté en masse pourrait rendre une application ou la reprise inutilisable.|Rouvre la session sur PAW-01 et teste les outils habituels avec un ticket neuf. En cas de blocage, utilise le chemin de secours validé et retire uniquement le compte du pilote.|Protected Users/adm-ql01
2|3|deploy|Déploiement de Sofiane|All Tier1||Exclus SRV-SYNC01 du système de déploiement de niveau 1.|Administrer l’outil qui pousse du code sur une machine confère une influence sur cette machine. SRV-SYNC01 dépend de l’équipe identité même si son système ressemble aux autres serveurs Windows.|Contrôle que le lot Tier1 couvre encore SRV-VENTE01. Le serveur de synchronisation doit recevoir ses correctifs depuis une chaîne d’administration distincte sous contrôle de l’équipe identité.
3|3|schema|Schéma Windows LAPS|Legacy Ready||Prépare les attributs Windows LAPS dans la forêt.|L’extension de schéma est préparée une fois pour la forêt. Le laboratoire condense sauvegarde, approbation, mise à jour et vérification de réplication. Elle ne s’annule pas par la suppression d’un lien GPO.|Contrôle les attributs sur les deux réplicas avant la suite. En production, suspends le déploiement si la réplication diverge. La remise à zéro du laboratoire reste une opération fictive.
3|3|write|Écriture par les ordinateurs pilotes|None Self|schema|Autorise chaque ordinateur pilote à sauvegarder son propre secret.|Le principal SELF désigne l’objet ordinateur concerné. La délégation de mise à jour sur l’OU pilote évite d’accorder un droit transversal à toutes les stations. Le lecteur et le rédacteur répondent à deux besoins distincts.|Examine la réussite de la sauvegarde pour PC-TEST et l’absence de droit sur un ordinateur voisin. Une rotation locale sans sauvegarde récupérable fragilise le dépannage.
3|2|laps|Lien Windows LAPS|Off Pilote Domain|schema write|Lie Windows LAPS à Pilote uniquement.|La stratégie ordinateur configure la sauvegarde dans AD DS. Le niveau du domaine est compatible avec le chiffrement. L’option Domain étendrait prématurément la recette aux caisses et serveurs du stade.|Lis le résultat de stratégie de PC-TEST puis celui de CAISSE-01. En cas de régression, retire le lien pilote et organise la récupération des secrets déjà renouvelés.
3|2|encrypt|Chiffrement du secret dans AD|Off On|laps|Chiffre les sauvegardes du pilote dans AD DS.|Une ACL contrôle la lecture de l’attribut. Le chiffrement impose aussi une condition de déchiffrement au principal autorisé. Le profil suppose un niveau fonctionnel de domaine au moins égal à 2016.|Examine les métadonnées de sauvegarde sans afficher la valeur. Renouvelle un secret de test après modification du principal de déchiffrement pour évaluer la nouvelle politique.
3|3|reader|Récupération Windows LAPS|Everyone Ops-T2|encrypt|Réserve lecture et déchiffrement au groupe Ops-T2.|Le profil restreint simultanément les droits de lecture sur le pilote et le principal de chiffrement des futures sauvegardes. Une autorisation de lecture seule ne suffit pas à déchiffrer une sauvegarde protégée.|Compare la récupération par une identité Ops-T2 avec le refus pour un utilisateur ordinaire. Vérifie les appartenances réelles avant de confier le groupe au responsable du support.
3|1|oldread|Support dans Lecture-LAPS|Present Absent|reader write schema laps encrypt|Supprime l’accès historique de Support et valide la rotation.|Le laboratoire conserve une délégation de lecture héritée pour la transition. Les techniciens autorisés restent membres de leur rôle nominatif Ops-T2. Le groupe historique n’a plus à transmettre de droits.|Observe une rotation complète et l’absence de lecture via l’ancien groupe. Ne joins aucune valeur de mot de passe au ticket de changement, même pour prouver le succès.|Lecture-LAPS/Support
4|7|dns|Adresse du service de vente|IP FQDN||Configure le client pilote avec le nom DNS canonique.|Le client de recette ne demande pas le bon service quand on lui fournit une adresse numérique. Le profil FQDN utilise srv-vente01.aurora.local, déjà déclaré pour la bonne identité de service.|Contrôle le nom réellement demandé et le ticket reçu. Si le service emploie un alias, valide séparément la résolution et l’unicité du SPN associé à cet alias.
4|2|observe|Audit des usages NTLM|Off Cycle||Observe un cycle de vente complet.|L’inventaire de la semaine est un échantillon de validations sur les contrôleurs. La recette Cycle le complète par les journaux opérationnels des clients et des serveurs sur une ouverture, une fermeture et une clôture.|Rapproche les demandes de la boutique des horaires métier. Documente la destination à partir des serveurs et vérifie que le pilote a cessé de recourir au protocole ancien.
4|2|ntlm|Restriction NTLM sortante|Allow Pilote BlockAll|observe dns|Refuse NTLM sur le pilote en maintenant CAISSE-01.|Le paramètre Pilote interdit le trafic NTLM sortant sur les seules machines de recette. BlockAll inclut les caisses et provoquerait un échec au paiement. Le scénario suppose le traitement des autres dépendances du pilote.|Rejoue le paiement et la clôture sur la caisse historique puis contrôle l’absence de repli sur PC-TEST. Rétablis le lien d’audit si un usage indispensable a été omis.
4|2|firewall|Pare-feu du serveur de vente|Off Metier DenyAll||Active le profil métier sans bloquer la vente.|Le profil Metier conserve les flux documentés vers le service de vente, ses dépendances et la gestion depuis les postes autorisés. Le refus total bloquerait aussi la supervision et la clôture à distance.|Contrôle le flux depuis la boutique et le refus depuis un poste visiteur. Si le profil est trop étroit, corrige une règle identifiée avec son propriétaire et sa date de révision.
4|7|service|Traitement nocturne|Manual gMSA|dns|Bascule la tâche vers le gMSA préparé.|Le compte géré est déjà autorisé sur le serveur de vente et sur son partage de sortie. Le profil modifie l’identité de la tâche, teste son exécution puis désactive svc-vente après validation.|Vérifie le propriétaire du nouveau fichier de clôture et son horodatage. Avant tout retrait définitif, rapproche les autres usages de l’ancien compte du registre des tâches.
5|3|acl|Droits de Support sur Ops-T0|Full None|inherit|Retire le contrôle de Support sur Ops-T0 et préserve la boutique.|Une erreur de copie a ajouté une entrée explicite sur un groupe du plan de contrôle. La délégation de réinitialisation de la boutique se trouve sur une autre cible. Retirer cette entrée précise suffit ici.|Vérifie la disparition de la relation dans le graphe et teste une réinitialisation autorisée avec un compte factice de la boutique. Conserve le propriétaire initial dans le dossier de changement.
5|2|link|Édition de GPO-DC par Support|Edit Read||Laisse uniquement la lecture de GPO-DC à Support.|La capacité à modifier le contenu d’une stratégie se distingue de celle de la lier. Ici, le lien existe déjà sur les contrôleurs. L’équipe de proximité a besoin de lire le rapport pour escalader un incident.|Contrôle les permissions de la stratégie et les délégations de l’OU. Vérifie que le contenu et l’ordre des liens restent inchangés après correction des permissions.
5|4|caedit|Gestion du modèle NPS|Support PKI||Réserve la modification du modèle à l’équipe PKI.|La gestion d’un modèle autorise des changements de règles pour les demandes futures. Elle relève du plan de contrôle lorsque l’infrastructure de certification est utilisée par les systèmes d’identité.|Réexamine propriétaire et permissions héritées du modèle, puis les rôles de l’autorité. Un groupe peut avoir perdu une entrée directe et conserver les mêmes droits par imbrication.
5|4|enroll|Inscription au modèle NPS|All NPS|caedit|Limite l’inscription aux ordinateurs NPS.|Le serveur qui demande un certificat doit conserver la lecture et le droit d’inscription. Le profil NPS restreint les demandeurs aux machines approuvées et laisse l’autorité lire le modèle publié.|Teste un renouvellement sur SRV-NPS01 et le refus d’un poste sans rôle réseau. Conserve les anciens certificats de service valides le temps de valider la relève.
5|4|subject|Origine du sujet du certificat|Request Directory|enroll|Construis le sujet depuis l’annuaire.|L’autorité peut construire les noms à partir des attributs de l’ordinateur. Ce choix réduit la liberté du demandeur. Il suppose aussi que les droits d’écriture sur les attributs de référence soient maîtrisés.|Compare les noms DNS attendus et les noms effectivement inscrits sur le certificat de recette. Un alias requis par les clients doit faire l’objet d’une décision explicite.
5|4|eku|Usage du certificat NPS|Mixed Server|subject enroll caedit|Conserve uniquement l’authentification serveur et valide le modèle.|Les clients vérifient le serveur pendant la négociation du tunnel sécurisé. Le modèle concerné n’a aucun besoin d’authentification client. Le profil Server limite l’usage étendu à cette fonction.|Vérifie la chaîne, le nom attendu, les usages et la validation depuis un poste pilote. Inventorie les émissions antérieures avant de décider avec l’équipe PKI des révocations nécessaires.
6|5|audit|Audit avancé des contrôleurs|Off Both Groups||Active la gestion des groupes de sécurité et les changements d’annuaire.|Le profil Both active l’audit des réussites pour les deux sous-catégories du laboratoire. La gestion des groupes rend compte des changements d’appartenance. Les changements d’annuaire documentent les attributs audités.|Inspecte la stratégie résultante sur les deux contrôleurs. Un paramètre de stratégie classique qui écrase une sous-catégorie peut expliquer des divergences entre la console et le journal.
6|5|sacl|SACL des objets sensibles|None Groups|audit|Audite les écritures sur les groupes sensibles.|Une SACL sélectionne les opérations à journaliser. La recette vise les écritures réussies de l’attribut member sur les groupes du périmètre. Une DACL sert à décider qui peut réaliser ces opérations.|Vérifie qu’une modification témoin produit une trace 5136 avec l’attribut attendu. Évite une règle globale sur tous les objets qui rendrait le signal coûteux à conserver.
6|5|forward|Sources du collecteur WEF|OneDC TwoDC|audit|Transfère les événements des deux contrôleurs.|Le contrôleur qui traite une écriture est important pour l’enquête. La réplication de l’objet ne garantit pas une copie identique du journal de sécurité sur le second contrôleur.|Contrôle le dernier événement reçu pour chaque ordinateur source et surveille le retard du collecteur. Une file silencieuse mérite un test de bout en bout.
6|5|store|Protection des archives|Local Append|forward|Isole les archives en écriture seule pour le collecteur.|Le profil Append autorise le dépôt de nouveaux lots et sépare la suppression des droits d’exploitation. La conservation et la consultation sont confiées à une équipe distincte avec une durée approuvée.|Vérifie la lecture d’un lot restauré et le refus de suppression par le compte de transport. Contrôle les données personnelles et limite la conservation aux besoins documentés.
6|5|correlate|Rapprochement des traces|Off Bounded|audit sacl forward store|Active la corrélation bornée avec les quatre contrôles précédents.|La règle rapproche, sur le même contrôleur, cible et auteur dans une fenêtre courte en tenant compte du type de groupe. Elle distingue une nouvelle valeur d’une suppression et conserve les événements non appariés.|Teste deux changements simultanés sur des groupes distincts. La règle doit produire deux dossiers et signaler un événement isolé pour examen sans l’éliminer.
7|6|agent|Administration de l’agent|Shared Isolated||Réserve la gestion de l’agent au plan de contrôle.|Le serveur et ses sauvegardes permettent d’influencer la synchronisation. L’environnement isolé comprend l’administration, les mises à jour et les outils capables de pousser une configuration sur ce serveur.|Teste l’accès par l’équipe identité et le refus par les opérateurs de serveurs ordinaires. Vérifie aussi les accès à la console de virtualisation et à la sauvegarde.
7|6|identity|Identité du nouvel agent|Pending Managed|agent|Valide le compte géré de l’agent.|Le profil Managed vérifie le gMSA préparé pour le service de provisionnement et les permissions nécessaires aux seules fonctionnalités retenues. Il n’accorde aucune appartenance permanente aux administrateurs du domaine.|Relance la vérification de santé de l’agent depuis son hôte approuvé et contrôle les lectures autorisées. Examine séparément les droits de réplication si la synchronisation des hachages est retenue.
7|6|anchor|Correspondance des ancres|Unknown Stable||Vérifie la continuité des ancres de la population pilote.|Le rapprochement doit retrouver le même objet cible pour chaque utilisateur déjà synchronisé. Un changement de nom ou de suffixe ne justifie pas la création automatique d’une nouvelle identité.|Compare le registre des correspondances avant et après le pilote. Mets en attente les doublons et les objets sans correspondance au lieu de choisir le premier nom ressemblant.
7|6|scope|Périmètre du pilote|All Staff|anchor|Sélectionne le personnel et exclus les comptes privilégiés.|La règle Staff représente le lot validé des utilisateurs ordinaires. Les comptes d’administration, de service et de secours restent dans des unités distinctes. Un filtre de portée ne remplace pas une ACL.|Compare les objets entrants et sortants au registre RH. Contrôle l’absence de chevauchement avec le moteur historique et examine les suppressions annoncées une par une.
7|6|preview|Revue des changements|Pending Approved|agent identity scope anchor|Approuve la simulation du lot après rapprochement.|Cette approbation interne rassemble les essais sur objets pilotes et le registre des écarts. Elle suppose une liste nominative de changements attendus et un accord sur les exclusions. Elle ne lance aucun export réel.|Vérifie la continuité d’identité de Thomas et la présence du compte de secours hors du flux. En cas d’écart, suspends le lot et reviens au périmètre validé.
7|1|retire|Ancien compte svc-sync|Enabled Disabled|preview agent identity scope anchor|Suspends svc-sync après la reprise validée.|Le moteur historique a cessé de traiter ce lot et aucune autre tâche ne dépend de ce compte dans le scénario. La suspension conserve une possibilité de retour encadré et retire un accès permanent inutile.|Contrôle un nouveau cycle et les alertes sur les tentatives de connexion de l’ancien compte. Une erreur résiduelle peut révéler une dépendance absente du registre.|@svc-sync
8|7|portal|Portail commercial|LDAP OIDC||Migre le portail vers OpenID Connect.|Le portail sait vérifier l’émetteur, l’audience, la signature et la durée de validité des jetons. Le profil OIDC coupe son ancien accès LDAP après une recette des rôles et du refus pour les comptes sortants.|Teste un commercial autorisé et un utilisateur sans rôle. Compare les traces métier et l’absence de requête LDAP du portail avant de retirer son ancienne identité technique.
8|7|legacy|Exception de caisse|Forever Dated Stop||Borne dans le temps la dépendance de la caisse.|Le lecteur demeure sous contrat jusqu’au remplacement. Dated conserve le service avec responsable Hugo, segmentation de la boutique, surveillance et revue le 15 janvier 2027. Stop interromprait les paiements.|Teste l’encaissement et la clôture pendant la fenêtre. La revue doit examiner les volumes NTLM, la disponibilité du nouveau lecteur et le plan de retour.
8|7|recovery|Reprise de la forêt|Online Isolated||Valide la reprise indépendante en environnement isolé.|Le profil Isolated représente une restauration attestée hors production, avec copie protégée, documentation indépendante, accès de secours et contrôle du DNS. Une sauvegarde jointe au domaine ne suffit pas à démontrer la reprise.|Conserve la durée mesurée, la date des données, les services vérifiés et les écarts. Fais signer la recette par une personne distincte de l’opérateur qui a réalisé la restauration.
`;
// Commande réelle équivalente, affichée dans les propriétés de chaque fiche.
const TPL="'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local'";
// Chemin équivalent dans les consoles réelles, cité par les étapes de solution.
const ADUC='Utilisateurs et ordinateurs Active Directory → aurora.local → ';
const GPO=(g,p)=>'Gestion de stratégie de groupe → Forêt : aurora.local → aurora.local → Objets de stratégie de groupe → '+g+' → Modifier… → '+p;
const TPLUI='Autorité de certification (Local) → Aurora-CA01 → Modèles de certificats → Aurora-NPS → ';
const uiPaths={
 da:ADUC+'Groupes → Domain Admins → Propriétés → Membres : sélectionne Support → Supprimer → OK.',
 commercial:ADUC+'Groupes → Support → Propriétés → Membres : sélectionne thomas → Supprimer → OK.',
 vendor:ADUC+'Prestataires → ondalis → volet Actions → Désactiver le compte.',
 reset:ADUC+'Groupes → Reset-Boutique → Propriétés → Membres → Ajouter… → Support → OK.',
 protected:ADUC+'Groupes → Protected Users → Propriétés → Membres → Ajouter… → adm-ql01 → OK (après la recette AES).',
 aes:ADUC+'Administration → adm-ql01 → Propriétés → Compte : coche les deux options Kerberos AES 128 et 256 bits → OK.',
 logon:GPO('Aurora-logon','Stratégies locales → Attribution des droits utilisateur : définis les trois droits « Interdire … » pour AURORA\\Ops-T0.'),
 observe:GPO('Aurora-observe','Options de sécurité → « Sécurité réseau : Restreindre NTLM : auditer le trafic NTLM entrant » → Activer l’audit pour tous les comptes.'),
 ntlm:GPO('Aurora-ntlm','Options de sécurité → « Sécurité réseau : Restreindre NTLM : trafic NTLM sortant vers des serveurs distants » → Refuser tout.'),
 firewall:GPO('Aurora-firewall','Pare-feu Windows Defender… : active les règles « Vente Aurora », puis Profil du domaine → Activé.'),
 audit:GPO('GPO-DC','Configuration avancée de la stratégie d’audit : Gestion des comptes et Accès DS → Succès pour les deux sous-catégories.'),
 link:'Gestion de stratégie de groupe → … → GPO-DC → onglet Délégation → AURORA\\Support → Propriétés… → Lecture → OK.',
 caedit:TPLUI+'Propriétés → Sécurité : décoche Écriture pour AURORA\\Support → OK.',
 enroll:TPLUI+'Propriétés → Sécurité : coche Inscrire pour SRV-NPS01$, décoche Domain Users et Domain Computers → OK.',
 subject:TPLUI+'Propriétés → Nom du sujet → Construire à partir de ces informations Active Directory → OK.',
 eku:TPLUI+'Propriétés → Extensions : garde seulement Authentification du serveur → OK.',
 oldread:ADUC+'Groupes → Lecture-LAPS → Propriétés → Membres : sélectionne Support → Supprimer → OK.',
 retire:ADUC+'Services → svc-sync → volet Actions → Désactiver le compte.',
};
const realCommands={
 inherit:"dsacls 'DC=aurora,DC=local' /R 'AURORA\\Support'",
 session:'logoff 3 /server:PC-LEA',
 logon:'Set-ADUser -Identity adm-ql01 -AuthenticationPolicySilo T0-PAW',
 aes:'Set-ADUser -Identity adm-ql01 -KerberosEncryptionType AES128,AES256',
 deploy:"Remove-CMDeviceCollectionDirectMembershipRule -CollectionName 'Serveurs Tier 1' -ResourceName SRV-SYNC01 -Force",
 schema:'Update-LapsADSchema',
 write:"Set-LapsADComputerSelfPermission -Identity 'OU=Pilote,DC=aurora,DC=local'",
 laps:"New-GPLink -Name Windows-LAPS -Target 'OU=Pilote,DC=aurora,DC=local'",
 encrypt:"Set-GPRegistryValue -Name Windows-LAPS -Key 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS' -ValueName ADPasswordEncryptionEnabled -Type DWord -Value 1",
 reader:"Set-LapsADReadPasswordPermission -Identity 'OU=Pilote,DC=aurora,DC=local' -AllowedPrincipals 'AURORA\\Ops-T2'",
 dns:"Invoke-Command -ComputerName PC-TEST -ScriptBlock { Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Aurora\\Vente' -Name Serveur -Value srv-vente01.aurora.local }",
 observe:"Set-GPRegistryValue -Name Aurora-observe -Key 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa\\MSV1_0' -ValueName AuditReceivingNTLMTraffic -Type DWord -Value 2",
 ntlm:"Set-GPRegistryValue -Name Aurora-ntlm -Key 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa\\MSV1_0' -ValueName RestrictSendingNTLMTraffic -Type DWord -Value 2",
 firewall:"Set-NetFirewallProfile -PolicyStore 'aurora.local\\Aurora-firewall' -Profile Domain -Enabled True -DefaultInboundAction Block",
 service:'Set-ScheduledTask -CimSession SRV-VENTE01 -TaskName Cloture-Vente -Principal $p',
 acl:"dsacls 'CN=Ops-T0,OU=Groupes,DC=aurora,DC=local' /R 'AURORA\\Support'",
 link:'Set-GPPermission -Name GPO-DC -TargetName Support -TargetType Group -PermissionLevel GpoRead -Replace',
 caedit:'dsacls '+TPL+" /R 'AURORA\\Support'",
 enroll:'dsacls '+TPL+" /R 'AURORA\\Domain Computers'",
 subject:'Set-ADObject -Identity '+TPL+" -Replace @{'msPKI-Certificate-Name-Flag'=402653184}",
 eku:'Set-ADObject -Identity '+TPL+" -Replace @{pKIExtendedKeyUsage='1.3.6.1.5.5.7.3.1'}",
 audit:'Invoke-Command -ComputerName SRV-AD01,SRV-AD02 -ScriptBlock { auditpol /set /subcategory:"Directory Service Changes" /success:enable }',
 forward:'wecutil ss DC-Securite /esa:SRV-AD02.aurora.local /ese:true',
 store:"icacls \\\\SRV-FICHIERS01\\Archives-WEF /grant:r 'AURORA\\svc-wef:(OI)(CI)(RD,AD,WD)'",
 agent:"Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Remove-LocalGroupMember -Group Administrateurs -Member 'AURORA\\Ops-T1' }",
 identity:'Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Test-ADServiceAccount -Identity provAgentgMSA }',
};
A.rules=data.trim().split('\n').map(line=>{
 const [n,view,key,label,list,deps,t,why,test,who='']=line.split('|');
 const options=list.split(' '),[start,goal]=options;
 const [group,user]=who.split('/');
 const account=group.startsWith('@')?group.slice(1):null;
 const command=account?'Disable-ADAccount -Identity '+account+' -Confirm:$false':user?(goal==='Absent'?'Remove':'Add')+'-ADGroupMember -Identity "'+group+'" -Members '+user+(goal==='Absent'?' -Confirm:$false':''):realCommands[key]||'Set-AuroraControl -Name '+key+' -Value '+goal;
 return {n:+n,view:+view,key,label,options,start,goal,needs:deps?deps.split(' '):[],t,why,test,group:user?group:null,user,account,command};
});
A.byKey=Object.fromEntries(A.rules.map(r=>[r.key,r]));
A.regressions=['da','session','oldread','link','caedit','forward','scope','preview'];
const handover=[
 'Remets à Karim les membres directs et effectifs, le nom du valideur métier et la date de fin de la prestation.',
 'Fais viser par Quentin la matrice des connexions autorisées et le test de l’accès de secours depuis un poste sain.',
 'Documente dans le dossier du pilote la date de sauvegarde et le résultat des deux tests de récupération sans recopier le secret.',
 'Joins le nombre de validations NTLM par site et les horaires couverts à la demande de dérogation de la boutique.',
 'Remets au responsable réseau le rapport de renouvellement NPS et les délégations restantes sur le modèle et la stratégie.',
 'Ajoute au dossier les heures de dernière réception par source et la durée de conservation validée avec la conformité.',
 'Fais signer au propriétaire de la synchronisation le décompte des créations, modifications et suppressions prévues.',
 'Présente au comité le registre des exceptions, la preuve de vente et la durée mesurée de reprise de la forêt.'
];
const final=[
 ['Rétablis les accès T0, ferme la session de PC-LEA et conserve le support.',h=>h.admin&&h.direction&&h.support&&h.delegation],
 ['Élimine les chemins connus vers T0, y compris les droits GPO et PKI.',h=>!h.paths&&h.issuance],
 ['Rétablis la rotation LAPS sans l’ancien groupe de lecture.',h=>h.rotation],
 ['Retrouve les deux sources de journalisation et les archives protégées.',h=>h.archive],
 ['Rétablis le périmètre approuvé du pont hybride.',(h,L)=>h.bridge&&!L.people['svc-sync'][2]],
 ['Valide portail, exception datée et reprise isolée sans interrompre les caisses.',(h,L)=>h.caisse&&['portal','legacy','recovery'].every(k=>A.good(L,k))]
];
const scripts=[
String.raw`Get-ADGroup -Filter {Name -like 'Domain*'} -Properties Members
Get-ADGroupMember 'Domain Admins'
Get-ADGroupMember 'Domain Admins' -Recursive | Select-Object Name,SamAccountName | Export-Csv -Path t0-avant.csv -NoTypeInformation
Get-ADPrincipalGroupMembership thomas
Get-ADUser -Filter {Enabled -eq $true} -SearchBase 'OU=Prestataires,DC=aurora,DC=local' -Properties LastLogonDate
Remove-ADGroupMember 'Domain Admins' -Members Support -Confirm:$false
Remove-ADGroupMember Support -Members thomas -Confirm:$false
Set-ADUser -Identity thomas -Description 'Commerce, mobilité validée'
Disable-ADAccount -Identity ondalis -Confirm:$false
Add-ADGroupMember Reset-Boutique -Members Support
dsacls 'DC=aurora,DC=local'
dsacls 'DC=aurora,DC=local' /R 'AURORA\Support'
Get-ADGroupMember 'Domain Admins' -Recursive | Select-Object Name,SamAccountName | Export-Csv -Path t0-apres.csv -NoTypeInformation
Search-ADAccount -AccountDisabled -UsersOnly -SearchBase 'OU=Prestataires,DC=aurora,DC=local'
Get-ADGroupMember Reset-Boutique -Recursive`,
String.raw`Get-ADComputer -Filter * -SearchBase 'OU=Administration,DC=aurora,DC=local' -Properties OperatingSystem
Get-ADUser -Identity adm-ql01 -Properties AccountNotDelegated
Get-GPO -Name Aurora-logon
quser /server:PC-LEA
logoff 3 /server:PC-LEA
New-ADAuthenticationPolicy -Name T0-PAW -UserTGTLifetimeMins 240 -UserAllowedToAuthenticateFrom 'O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == "T0-PAW"))' -Enforce
New-ADAuthenticationPolicySilo -Name T0-PAW -UserAuthenticationPolicy T0-PAW -ComputerAuthenticationPolicy T0-PAW -ServiceAuthenticationPolicy T0-PAW -Enforce
Grant-ADAuthenticationPolicySiloAccess -Identity T0-PAW -Account adm-ql01
Grant-ADAuthenticationPolicySiloAccess -Identity T0-PAW -Account 'PAW-01$'
Set-ADComputer -Identity PAW-01 -AuthenticationPolicySilo T0-PAW
Set-ADUser -Identity adm-ql01 -AuthenticationPolicySilo T0-PAW
Get-ADAuthenticationPolicySilo -Filter *
Set-ADUser -Identity adm-ql01 -KerberosEncryptionType AES128,AES256
Set-ADAccountControl -Identity adm-ql01 -AccountNotDelegated $true
Add-ADGroupMember 'Protected Users' -Members adm-ql01
Get-CMCollectionMember -CollectionName 'Serveurs Tier 1'
Remove-CMDeviceCollectionDirectMembershipRule -CollectionName 'Serveurs Tier 1' -ResourceName SRV-SYNC01 -Force
Get-ADGroupMember 'Protected Users'
Get-ADUser -Identity Secours -Properties Enabled
Get-GPResultantSetOfPolicy -Computer PC-LEA -ReportType Html -Path connexions.html`,
String.raw`Get-ADDomain | Select-Object DNSRoot,DomainMode
Get-ADComputer -Filter * -SearchBase 'OU=Pilote,DC=aurora,DC=local' -Properties OperatingSystem
Update-LapsADSchema
Get-ADReplicationPartnerMetadata -Target SRV-AD02 | Select-Object Partition,LastReplicationResult
Set-LapsADComputerSelfPermission -Identity 'OU=Pilote,DC=aurora,DC=local'
New-GPO -Name Windows-LAPS -Comment 'Sauvegarde AD DS du pilote boutique'
Set-GPRegistryValue -Name Windows-LAPS -Key 'HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\LAPS' -ValueName BackupDirectory -Type DWord -Value 2
Set-GPRegistryValue -Name Windows-LAPS -Key 'HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\LAPS' -ValueName ADPasswordEncryptionEnabled -Type DWord -Value 1
Set-GPRegistryValue -Name Windows-LAPS -Key 'HKLM\Software\Microsoft\Windows\CurrentVersion\Policies\LAPS' -ValueName ADPasswordEncryptionPrincipal -Type String -Value 'AURORA\Ops-T2'
Set-LapsADReadPasswordPermission -Identity 'OU=Pilote,DC=aurora,DC=local' -AllowedPrincipals 'AURORA\Ops-T2'
New-GPLink -Name Windows-LAPS -Target 'OU=Pilote,DC=aurora,DC=local'
Find-LapsADExtendedRights -Identity 'OU=Pilote,DC=aurora,DC=local'
Remove-ADGroupMember Lecture-LAPS -Members Support -Confirm:$false
Invoke-GPUpdate -Computer PC-TEST -RandomDelayInMinutes 0
Get-GPResultantSetOfPolicy -Computer PC-TEST -ReportType Html -Path laps-pilote.html
Get-GPResultantSetOfPolicy -Computer CAISSE-01 -ReportType Html -Path laps-hors-perimetre.html
Get-LapsADPassword -Identity PC-TEST | Select-Object ComputerName,PasswordUpdateTime,ExpirationTimestamp,AuthorizedDecryptor`,
String.raw`Get-DnsServerZone -Name aurora.local
Get-DnsServerResourceRecord -ZoneName aurora.local -Name srv-vente01 -RRType A
Resolve-DnsName -Name srv-vente01.aurora.local -Type A
Get-WinEvent -ComputerName SRV-AD01 -FilterHashtable @{LogName='Security'; Id=4776} -MaxEvents 40 | Select-Object Id,TimeCreated,MachineName,Message | Export-Csv -Path ntlm-avant.csv -NoTypeInformation
Invoke-Command -ComputerName PC-TEST -ScriptBlock { Get-ItemProperty -Path 'HKLM:\SOFTWARE\Aurora\Vente' }
Invoke-Command -ComputerName PC-TEST -ScriptBlock { Set-ItemProperty -Path 'HKLM:\SOFTWARE\Aurora\Vente' -Name Serveur -Value srv-vente01.aurora.local }
Set-GPRegistryValue -Name Aurora-observe -Key 'HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0' -ValueName AuditReceivingNTLMTraffic -Type DWord -Value 2
Set-GPRegistryValue -Name Aurora-ntlm -Key 'HKLM\SYSTEM\CurrentControlSet\Control\Lsa\MSV1_0' -ValueName RestrictSendingNTLMTraffic -Type DWord -Value 2
Get-NetFirewallRule -PolicyStore 'aurora.local\Aurora-firewall' -DisplayGroup 'Vente Aurora'
Enable-NetFirewallRule -PolicyStore 'aurora.local\Aurora-firewall' -DisplayGroup 'Vente Aurora'
Set-NetFirewallProfile -PolicyStore 'aurora.local\Aurora-firewall' -Profile Domain -Enabled True -DefaultInboundAction Block -DefaultOutboundAction Allow
Get-ADServiceAccount -Identity gmsa-vente -Properties PrincipalsAllowedToRetrieveManagedPassword
Invoke-Command -ComputerName SRV-VENTE01 -ScriptBlock { Test-ADServiceAccount -Identity gmsa-vente }
$p = New-ScheduledTaskPrincipal -UserId 'AURORA\gmsa-vente$' -LogonType Password
Set-ScheduledTask -CimSession SRV-VENTE01 -TaskName Cloture-Vente -Principal $p
Get-ScheduledTask -CimSession SRV-VENTE01 -TaskName Cloture-Vente
Get-ADComputer -Identity SRV-VENTE01 -Properties TrustedForDelegation
Set-ADComputer -Identity SRV-VENTE01 -TrustedForDelegation $false
Get-ADComputer -Filter {TrustedForDelegation -eq $true} -SearchBase 'OU=Serveurs,DC=aurora,DC=local' -Properties TrustedForDelegation
Get-GPResultantSetOfPolicy -Computer PC-TEST -ReportType Html -Path ntlm-pilote.html`,
String.raw`Get-ADGroup -Identity Ops-T0 -Properties Members
Get-GPPermission -Name GPO-DC -TargetName Support -TargetType Group
dsacls 'CN=Ops-T0,OU=Groupes,DC=aurora,DC=local'
dsacls 'CN=Ops-T0,OU=Groupes,DC=aurora,DC=local' /R 'AURORA\Support'
Set-GPPermission -Name GPO-DC -TargetName Support -TargetType Group -PermissionLevel GpoRead -Replace
dsacls 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local'
dsacls 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local' /R 'AURORA\Support'
dsacls 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local' /G 'AURORA\SRV-NPS01$:CA;Enroll'
dsacls 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local' /R 'AURORA\Domain Users'
dsacls 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local' /R 'AURORA\Domain Computers'
Set-ADObject -Identity 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local' -Replace @{'msPKI-Certificate-Name-Flag'=402653184}
Set-ADObject -Identity 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local' -Replace @{pKIExtendedKeyUsage='1.3.6.1.5.5.7.3.1';'msPKI-Certificate-Application-Policy'='1.3.6.1.5.5.7.3.1'}
Get-GPPermission -Name GPO-DC -All
Get-GPOReport -Name GPO-DC -ReportType Xml -Path controleurs.xml
Get-AuroraPath | Group-Object Source`,
String.raw`Get-ADDomainController -Filter * | Select-Object HostName,Site
Get-WinEvent -ComputerName SRV-AD01 -FilterHashtable @{LogName='Security'; Id=4728,4729,5136} -MaxEvents 40
Invoke-Command -ComputerName SRV-AD01,SRV-AD02 -ScriptBlock { auditpol /get /subcategory:"Security Group Management" }
Invoke-Command -ComputerName SRV-AD01,SRV-AD02 -ScriptBlock { auditpol /set /subcategory:"Security Group Management" /success:enable }
Invoke-Command -ComputerName SRV-AD01,SRV-AD02 -ScriptBlock { auditpol /set /subcategory:"Directory Service Changes" /success:enable }
Set-AuroraControl -Name sacl -Value Groups
wecutil gs DC-Securite
wecutil ss DC-Securite /esa:SRV-AD02.aurora.local /ese:true
wecutil gr DC-Securite
icacls \\SRV-FICHIERS01\Archives-WEF
icacls \\SRV-FICHIERS01\Archives-WEF /inheritance:r /grant:r 'AURORA\svc-wef:(OI)(CI)(RD,AD,WD)' 'AURORA\Ops-Archives:(OI)(CI)(RX)' 'BUILTIN\Administrateurs:(OI)(CI)(F)'
Set-AuroraControl -Name correlate -Value Bounded
Add-ADGroupMember Groupe-Recette -Members hugo -Server SRV-AD02
Remove-ADGroupMember Groupe-Recette -Members hugo -Server SRV-AD02 -Confirm:$false
Get-WinEvent -ComputerName SRV-AD02 -FilterHashtable @{LogName='Security'; Id=4728,4729,5136} -MaxEvents 40 | Select-Object TimeCreated,Id,MachineName,Message | Export-Csv -Path traces-ad02.csv -NoTypeInformation
Get-GPOReport -Name GPO-DC -ReportType Html -Path audit-controleurs.html`,
String.raw`Get-ADUser -Filter {Enabled -eq $true} -SearchBase 'OU=Personnel,DC=aurora,DC=local' -Properties Department | Select-Object SamAccountName,Department | Export-Csv -Path personnel.csv -NoTypeInformation
Get-ADComputer -Identity SRV-SYNC01 -Properties DNSHostName
Get-ADUser -Identity svc-sync -Properties Enabled
Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Get-LocalGroupMember -Group Administrateurs }
Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Remove-LocalGroupMember -Group Administrateurs -Member 'AURORA\Ops-T1' }
Get-ADServiceAccount -Identity provAgentgMSA -Properties PrincipalsAllowedToRetrieveManagedPassword
Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Test-ADServiceAccount -Identity provAgentgMSA }
Set-AuroraControl -Name anchor -Value Stable
Set-AuroraControl -Name scope -Value Staff
Set-AuroraControl -Name preview -Value Approved
Disable-ADAccount -Identity svc-sync -Confirm:$false
Get-ADUser -Identity svc-sync -Properties Enabled`,
String.raw`Get-GPPermission -Name GPO-DC -TargetName Support -TargetType Group
Get-ADGroupMember 'Domain Admins' -Recursive
Remove-ADGroupMember 'Domain Admins' -Members Support -Confirm:$false
quser /server:PC-LEA
logoff 3 /server:PC-LEA
Remove-ADGroupMember Lecture-LAPS -Members Support -Confirm:$false
Set-GPPermission -Name GPO-DC -TargetName Support -TargetType Group -PermissionLevel GpoRead -Replace
dsacls 'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local' /R 'AURORA\Support'
wecutil ss DC-Securite /esa:SRV-AD02.aurora.local /ese:true
Set-AuroraControl -Name scope -Value Staff
Set-AuroraControl -Name preview -Value Approved
Set-AuroraControl -Name portal -Value OIDC
Set-AuroraControl -Name legacy -Value Dated
Set-AuroraControl -Name recovery -Value Isolated
Get-GPOReport -Name GPO-DC -ReportType Xml -Path controleurs-final.xml
Get-ADComputer -Identity SRV-SYNC01 -Properties DNSHostName
Get-ADReplicationPartnerMetadata -Target SRV-AD02 | Select-Object Partition,LastReplicationResult`,
];
const terminalHints=[
 'Compare les membres directs et récursifs avant les retraits. Exporte la liste effective avec <code>Select-Object</code> et <code>Export-Csv</code>.',
 'Repère la session de Quentin avec <code>quser</code> et ferme-la avec <code>logoff</code>. Crée la stratégie et le silo T0-PAW (<code>New-ADAuthenticationPolicy</code>, <code>New-ADAuthenticationPolicySilo</code>), autorise adm-ql01 et PAW-01$, puis affecte le silo aux deux comptes. Active AES avec <code>-KerberosEncryptionType</code> avant Protected Users et retire SRV-SYNC01 de la collection ConfigMgr « Serveurs Tier 1 ».',
 'Prépare le schéma et les droits SELF, puis crée Windows-LAPS. Configure <code>BackupDirectory</code>, le chiffrement et son principal avant de lier la GPO à Pilote.',
 'Filtre le journal Security sur l’événement 4776 avec <code>Get-WinEvent -FilterHashtable</code>. Corrige la clé <code>HKLM:\\SOFTWARE\\Aurora\\Vente</code> de PC-TEST avec <code>Invoke-Command</code>, puis écris <code>AuditReceivingNTLMTraffic</code> et <code>RestrictSendingNTLMTraffic</code> (valeur 2) dans les GPO Aurora-observe et Aurora-ntlm. Active le groupe de règles « Vente Aurora » avant le profil Domain, puis passe la tâche Cloture-Vente sous gmsa-vente$.',
 'Utilise <code>Get-GPPermission</code> pour identifier le droit de Support et remplace-le par <code>GpoRead</code> avec <code>-Replace</code>. Sur le modèle Aurora-NPS, lis l’ACL avec <code>dsacls</code>, accorde Enroll à SRV-NPS01$ avant de retirer Domain Users et Domain Computers, puis corrige <code>msPKI-Certificate-Name-Flag</code> et <code>pKIExtendedKeyUsage</code> avec <code>Set-ADObject -Replace</code>.',
 'Active les deux sous-catégories avec <code>auditpol /set</code> sur les deux contrôleurs via <code>Invoke-Command</code>. Ajoute SRV-AD02 à l’abonnement avec <code>wecutil ss DC-Securite /esa:</code>, puis réécris l’ACL des archives avec <code>icacls /grant:r</code> sans droit de suppression pour svc-wef.',
 'Retire Ops-T1 des Administrateurs locaux de SRV-SYNC01 avec <code>Remove-LocalGroupMember</code> dans <code>Invoke-Command</code>, valide provAgentgMSA avec <code>Test-ADServiceAccount</code>, puis compare la population avec la prévisualisation avant de suspendre svc-sync.',
 'Contrôle les membres effectifs, les permissions GPO et les sources du collecteur avant de valider la reprise.',
];
A.labs=G.LABS=chapters.map(([title,mins,context,scope,hint,close],i)=>{
 const n=i+1,rules=A.rules.filter(r=>r.n===n||n===8&&A.regressions.includes(r.key));
 const safe={inherit:'delegation',acl:'delegation',da:'direction',commercial:'support',protected:'admin',oldread:'rotation',ntlm:'caisse',firewall:'caisse',eku:'issuance',correlate:'archive',retire:'bridge'};
 return {id:'ad-'+n,n,title,mins,level:n<3?'Fondation':n<6?'Intermédiaire':'Avancé',routers:{'adm-ql01':{}},consoles:['ad'],firstWindow:'c:ad',
 brief:'<p>'+context+'</p><p>'+scope+'</p><div class="tip">'+close+' '+handover[i]+'</div><p>La console Aurora-T0 réunit les vraies consoles (Utilisateurs et ordinateurs Active Directory, Gestion de stratégie de groupe, Autorité de certification, Observateur d’événements…). Le nœud « Plan de changement Aurora » suit les contrôles du lot '+n+'. Le terminal PowerShell partage le même état. Les rares commandes Aurora* couvrent des procédures internes sans équivalent en ligne de commande.</p>',
 objectives:n===8?final.map(([t,f])=>({t,c:L=>f(A.health(L),L)})):rules.map(r=>({t:r.t,c:L=>A.ready(L,r)&&(!safe[r.key]||A.health(L)[safe[r.key]])&&(r.key!=='oldread'||!!A.lapsStatus(L,'PC-TEST').version)})),
 hints:[hint,'Consoles concernées : '+[...new Set(rules.map(r=>A.views[r.view]))].join(', ')+'. Dans « Plan de changement Aurora », la colonne État signale les prérequis manquants de chaque contrôle.',terminalHints[i],n===3?'Après le retrait de Support, traite la stratégie sur PC-TEST avec <code>Invoke-GPUpdate</code> ou lance la rotation depuis sa fiche LAPS. Compare ensuite les deux rapports de stratégie.':'Relis la fiche et le journal après chaque changement. <code>Get-AuroraControl</code> affiche les dépendances des procédures internes.'],
 solutionSteps:rules.map(r=>(uiPaths[r.key]?uiPaths[r.key]+' Ou bien : ':'')+'Plan de changement Aurora → Lot '+n+' → '+r.label+' → <b>'+r.goal+'</b> → Appliquer. '+r.test).concat(n===3?['Windows LAPS → Ordinateurs → PC-TEST → Tester la rotation → Lancer la rotation. Vérifie la date de sauvegarde.']:[]),
 solution:{'adm-ql01':scripts[i]},
 solve(L){for(const r of rules)A.set(L,r.key,r.goal);if(n===3)A.lapsAction(L,'PC-TEST','rotate');}
 };
});
})(typeof window !== 'undefined' ? window : globalThis);
