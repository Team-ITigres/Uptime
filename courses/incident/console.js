(function(G){'use strict';
const IR=G.IRX;
IR.url='iris.aurora.local/case/17/';
const forms={
    "roster": {
        "question": "Qui décroche si le titulaire est déjà en intervention ?",
        "scopeLabel": "Voie de rappel",
        "validationLabel": "Délai avant bascule",
        "errors": {
            "scope": "Un envoi réussi ne prouve pas qu’une personne a pris le relais.",
            "control": "La permanence doit fonctionner avant la prochaine ouverture des bureaux."
        },
        "review": "Chronomètre l’accusé nominatif sur une garde de nuit et vérifie que le suppléant dispose des mêmes accès de secours."
    },
    "channel": {
        "question": "Peut-on encore se réunir si Entra devient indisponible ?",
        "scopeLabel": "Dépendance d’accès",
        "validationLabel": "Contrôle des invitations",
        "errors": {
            "scope": "Une seconde fenêtre hérite de la même panne du fournisseur d’identité.",
            "control": "Une invitation transmissible expose les arbitrages et les noms des intervenants."
        },
        "review": "Ferme les accès temporaires à la relève et compare les participants au registre des personnes autorisées."
    },
    "mandate": {
        "question": "Que peut suspendre le pilote en l’absence de Karim ?",
        "scopeLabel": "Service délégué",
        "validationLabel": "Durée avant réexamen",
        "errors": {
            "scope": "Couper un réseau entier dépasse la délégation et affecte le stade.",
            "control": "Un mandat sans révision laisse perdurer une indisponibilité évitable."
        },
        "review": "À expiration, sollicite une décision explicite de maintien ou de retrait selon le risque résiduel."
    },
    "cert": {
        "question": "Comment confirmer la destination d’un signalement sensible ?",
        "scopeLabel": "Référence officielle",
        "validationLabel": "Mode de remise",
        "errors": {
            "scope": "Une adresse contenue dans le message suspect peut renvoyer vers son auteur.",
            "control": "Les traces brutes exposent des tiers et nécessitent une voie validée avec le destinataire."
        },
        "review": "Contrôle la date de révision de la fiche hors ligne et la procédure de rappel en cas d’indisponibilité."
    },
    "policy": {
        "question": "Quels frais le contrat fictif permet-il d’engager ?",
        "scopeLabel": "Intervenant couvert",
        "validationLabel": "Validation des dépenses",
        "errors": {
            "scope": "Une recommandation reçue en pleine crise ne remplace pas le référencement contractuel.",
            "control": "Une facture déjà réglée peut sortir de la garantie si l’accord devait précéder la dépense."
        },
        "review": "Conserve la référence du sinistre, le nom du gestionnaire et la portée écrite de son accord."
    },
    "exercise": {
        "question": "Quel essai montre une amélioration par rapport aux vingt-sept minutes initiales ?",
        "scopeLabel": "Incident injecté",
        "validationLabel": "Indicateur chronométré",
        "errors": {
            "scope": "Lire le document ne révèle ni compte expiré ni numéro erroné.",
            "control": "Un document plus long peut rendre la décision encore plus lente."
        },
        "review": "Rejoue le même scénario après correction en changeant le titulaire de garde pour éviter un résultat lié à la mémoire."
    },
    "clock": {
        "question": "Comment comparer le portail parisien et le collecteur central en décembre ?",
        "scopeLabel": "Référence de travail",
        "validationLabel": "Traitement du brut",
        "errors": {
            "scope": "Une heure dépourvue de zone ne distingue pas deux occurrences lors du retour à l’heure d’hiver.",
            "control": "Écraser le champ source rend la conversion impossible à vérifier de façon indépendante."
        },
        "review": "Compare l’heure de collecte et celle de survenue, puis annote la dérive mesurée sur un événement commun."
    },
    "source": {
        "question": "Quelles observations distinguent une demande d’un résultat effectif ?",
        "scopeLabel": "Trace du service",
        "validationLabel": "Observation indépendante",
        "errors": {
            "scope": "L’image d’un tableau synthétique masque les champs et les erreurs de collecte.",
            "control": "Deux tableaux alimentés par le même capteur reproduisent son éventuelle erreur."
        },
        "review": "Examine le statut métier, le nombre de lignes et le code du proxy avant de conclure sur la réussite."
    },
    "scope": {
        "question": "Quels actifs faut-il inclure dans la première investigation ?",
        "scopeLabel": "Origine observée",
        "validationLabel": "Relais applicatif",
        "errors": {
            "scope": "Un pic de charge sur une autre machine ne relie pas cette machine au lot.",
            "control": "La présence d’un annuaire dans le réseau ne prouve aucune participation à cette transaction."
        },
        "review": "Recherche le même identifiant dans les traces des deux machines, puis précise les périodes sans visibilité."
    },
    "ioc": {
        "question": "Quel rapprochement donne une valeur opérationnelle à une adresse seule ?",
        "scopeLabel": "Adresse du proxy distant",
        "validationLabel": "Pivot de corrélation",
        "errors": {
            "scope": "Le résolveur est partagé par des dizaines de services légitimes.",
            "control": "Étendre la suspicion à tout le trafic efface la fenêtre qui rend cet échange inhabituel."
        },
        "review": "Associe l’adresse au journal, au sens du flux et à la date de dernière observation avant toute diffusion."
    },
    "noise": {
        "question": "Comment traiter la hausse de charge parallèle à l’export ?",
        "scopeLabel": "Capteur à vérifier",
        "validationLabel": "Borne de validité",
        "errors": {
            "scope": "Le frontal et le serveur de métrologie ont des rôles et des historiques distincts.",
            "control": "Une exclusion permanente masquerait le prochain incident sur le même serveur."
        },
        "review": "Vérifie le retour à la normale après la fin du test et rouvre si le symptôme persiste."
    },
    "declare": {
        "question": "Quand peut-on annoncer un incident sans désigner de responsable individuel ?",
        "scopeLabel": "Résultat observable",
        "validationLabel": "Confirmation du propriétaire",
        "errors": {
            "scope": "Une simple tentative ne décrit plus la situation dès que le lot a abouti.",
            "control": "Le nom du compte technique ne permet pas de reconnaître la personne derrière une session."
        },
        "review": "Demande au responsable métier de confirmer les exceptions au gel et conserve sa réponse datée."
    },
    "impact": {
        "question": "Pourquoi le tableau de disponibilité reste-t-il vert ?",
        "scopeLabel": "Dimension atteinte",
        "validationLabel": "Niveau de conséquence",
        "errors": {
            "scope": "Une billetterie peut répondre correctement tout en divulguant des informations.",
            "control": "La possibilité de fraude ciblée augmente le préjudice pour les personnes concernées."
        },
        "review": "Distingue personnes, lignes et commandes dans le bilan présenté au délégué à la protection des données."
    },
    "urgency": {
        "question": "Le prochain lot peut-il encore accroître le préjudice ?",
        "scopeLabel": "Signe d’activité",
        "validationLabel": "Vitesse de réponse",
        "errors": {
            "scope": "Un ancien événement sans progression demanderait un autre degré d’urgence.",
            "control": "Attendre une maintenance laisse le compteur augmenter pendant la période la plus utile pour intervenir."
        },
        "review": "Relève deux valeurs successives du même compteur, avec les horaires et les éventuelles remises à zéro."
    },
    "priority": {
        "question": "Quelle ligne de la matrice Aurora combine conséquence forte et urgence immédiate ?",
        "scopeLabel": "Classe locale",
        "validationLabel": "Mobilisation",
        "errors": {
            "scope": "La file ordinaire ne garantit aucune disponibilité rapide du décideur.",
            "control": "Un traitement différé laisse chaque équipe arbitrer seule un risque commun."
        },
        "review": "Réévalue la classe après confinement sur la base de l’exposition résiduelle et de la capacité de repli."
    },
    "roles": {
        "question": "Qui tranche et qui conserve la mémoire des arbitrages ?",
        "scopeLabel": "Responsable de décision",
        "validationLabel": "Tenue de la main courante",
        "errors": {
            "scope": "Ondalis apporte une expertise sans disposer du mandat de direction interne.",
            "control": "L’opérateur absorbé par les consoles risque de perdre l’heure et le motif d’une mesure."
        },
        "review": "Fais répéter les responsabilités à chaque relève et note l’identité de la personne qui accepte le relais."
    },
    "fallback": {
        "question": "Comment continuer sans perdre le compte des entrées ?",
        "scopeLabel": "Support autorisé",
        "validationLabel": "Réconciliation attendue",
        "errors": {
            "scope": "Une liste non datée peut réactiver un billet annulé ou ignorer une vente récente.",
            "control": "Sans journal local, deux guichets peuvent accepter le même titre sans contrôle ultérieur."
        },
        "review": "Vérifie la signature, l’heure de génération et le mode de stockage des passages pendant la coupure."
    },
    "review": {
        "question": "Quelles données justifient le maintien du repli au prochain point ?",
        "scopeLabel": "Cadence locale",
        "validationLabel": "Mesures demandées",
        "errors": {
            "scope": "Une journée entière dépasse la durée de délégation accordée par la direction.",
            "control": "Le volume de messages ne mesure ni la pression aux portes ni les sorties de données."
        },
        "review": "Prévois un rappel immédiat en cas de nouveau flux malgré la mesure ou de saturation du guichet."
    },
    "warrant": {
        "question": "Quelles données l’équipe de collecte peut-elle traiter ?",
        "scopeLabel": "Machine autorisée",
        "validationLabel": "Fenêtre de recherche",
        "errors": {
            "scope": "Un prélèvement massif inclurait des machines sans rapport avec le dossier.",
            "control": "L’historique complet expose davantage de données personnelles et ralentit la sauvegarde urgente."
        },
        "review": "Conserve la référence du mandat, ses limites et le nom de la personne qui peut autoriser une extension."
    },
    "volatile": {
        "question": "Quels indices disparaissent à la fermeture de la session ?",
        "scopeLabel": "Première acquisition",
        "validationLabel": "Repère de temps",
        "errors": {
            "scope": "Redémarrer supprime les processus en cours et modifie les connexions actives.",
            "control": "Une heure arrondie empêche de rapprocher la capture du changement de politique."
        },
        "review": "Documente la version du collecteur et les effets qu’il peut avoir sur la mémoire et le réseau."
    },
    "logs": {
        "question": "Comment éviter de perdre les colonnes utiles lors du prochain examen ?",
        "scopeLabel": "Format à préserver",
        "validationLabel": "Contexte joint",
        "errors": {
            "scope": "Une image de l’écran ne contient que les lignes affichées par la console.",
            "control": "Une sélection de colonnes omet souvent le fuseau, le détail du résultat et les identifiants de corrélation."
        },
        "review": "Consigne la requête, les bornes, le nombre de lignes, le format et les éventuels trous de rétention."
    },
    "seal": {
        "question": "Comment repérer une modification entre acquisition et remise ?",
        "scopeLabel": "Algorithme de contrôle",
        "validationLabel": "Point de comparaison",
        "errors": {
            "scope": "Deux objets de taille identique peuvent différer par un seul octet.",
            "control": "Un transfert sans relecture ne prouve pas que le destinataire possède les octets attendus."
        },
        "review": "En cas de divergence, garde les deux versions séparées et demande une nouvelle lecture supervisée."
    },
    "handoff": {
        "question": "Qui conserve désormais les originaux et sous quel identifiant ?",
        "scopeLabel": "Destination des originaux",
        "validationLabel": "Justificatif de remise",
        "errors": {
            "scope": "Un partage collectif ne permet pas de limiter les manipulations aux personnes habilitées.",
            "control": "Une remise sans identité laisse une rupture dans la chaîne de conservation."
        },
        "review": "Demande au destinataire de confirmer les identifiants reçus, la date et les résultats de contrôle."
    },
    "workcopy": {
        "question": "Sur quels octets ouvrir l’outil d’analyse ?",
        "scopeLabel": "Support d’examen",
        "validationLabel": "Protection maintenue",
        "errors": {
            "scope": "Un outil peut créer un index ou enregistrer une conversion lors de l’ouverture.",
            "control": "Une copie diffusée largement conserve la sensibilité de la source."
        },
        "review": "Compare la copie au manifeste avant examen et identifie séparément les résultats produits par l’analyste."
    },
    "isolate": {
        "question": "Quel équipement peut sortir du réseau métier sans interrompre la collecte ?",
        "scopeLabel": "Cible EDR",
        "validationLabel": "Accès à maintenir",
        "errors": {
            "scope": "La supervision est nécessaire pour observer les effets et ne porte pas la session suspecte.",
            "control": "Une coupure électrique rend les données volatiles indisponibles pour la suite de l’enquête."
        },
        "review": "Relis l’accusé de politique puis les connexions restantes, notamment le lien vers le bastion."
    },
    "segment": {
        "question": "Quel chemin bloquer quand le contrôle des billets partage le même frontal ?",
        "scopeLabel": "Frontal concerné",
        "validationLabel": "Portée du filtre",
        "errors": {
            "scope": "Une règle visant tout le parc provoquerait une indisponibilité sans améliorer la précision de la mesure.",
            "control": "La coupure du chemin de validation pousserait les guichets vers un mode moins fiable."
        },
        "review": "Demande au réseau la preuve du refus et au guichet une transaction de contrôle sur la voie préservée."
    },
    "disable": {
        "question": "Quel principal alimente les traitements mis en pause ?",
        "scopeLabel": "Identité technique",
        "validationLabel": "Effet immédiat",
        "errors": {
            "scope": "Désactiver le secours supprimerait une voie d’administration indispensable à la cellule.",
            "control": "Changer un libellé conserve le même identifiant et les mêmes droits."
        },
        "review": "Vérifie les tâches planifiées et les services dépendants avant de consigner le périmètre de suspension."
    },
    "revoke": {
        "question": "Où une session peut-elle subsister après suspension du compte ?",
        "scopeLabel": "Couche à traiter",
        "validationLabel": "Vérification complémentaire",
        "errors": {
            "scope": "Une fermeture locale laisse ouvertes les sessions conservées par les autres services.",
            "control": "La durée de vie effective dépend du jeton et des contrôles du service qui l’accepte."
        },
        "review": "Recense les applications conservant leur propre session et confirme le refus sur chaque ressource critique."
    },
    "observe": {
        "question": "Quelle expérience limite le risque de relancer une fuite ?",
        "scopeLabel": "Charge d’essai",
        "validationLabel": "Résultat observable",
        "errors": {
            "scope": "Un dossier de client ajouterait des données exposées si le filtre échouait.",
            "control": "Une politique enregistrée peut rester en attente de déploiement sur le chemin traversé."
        },
        "review": "Corrèle la tentative synthétique au refus et vérifie que le capteur fonctionne encore pendant la mesure."
    },
    "positive": {
        "question": "Comment savoir si les supporters peuvent toujours entrer ?",
        "scopeLabel": "Support d’essai",
        "validationLabel": "Critère de réussite",
        "errors": {
            "scope": "Un vrai titre utilisé pour tester le guichet serait ensuite refusé à son propriétaire.",
            "control": "Un écho réseau ne traverse ni la logique de validation ni la journalisation du passage."
        },
        "review": "Fais confirmer le passage par le métier et rapproche son identifiant de l’événement central."
    },
    "board": {
        "question": "Quel message permet à Karim de choisir entre deux risques ?",
        "scopeLabel": "Destinataire interne",
        "validationLabel": "Décision recherchée",
        "errors": {
            "scope": "Un canal ouvert diffuse des hypothèses avant leur validation par les responsables.",
            "control": "L’attribution est incertaine et ne change pas la décision immédiate sur le service."
        },
        "review": "Indique le coût connu de la pause, les conséquences possibles du maintien et la prochaine mesure disponible."
    },
    "early": {
        "question": "Que peut-on déjà transmettre au début d’un incident important ?",
        "scopeLabel": "Destinataire NIS2",
        "validationLabel": "Incertitudes à signaler",
        "errors": {
            "scope": "Un communiqué public ne produit aucune preuve de dépôt auprès de l’autorité compétente.",
            "control": "L’enquête complète arrivera souvent après le premier délai réglementaire."
        },
        "review": "Mentionne si possible le soupçon d’acte illicite ou malveillant et la dimension transfrontière éventuelle."
    },
    "privacy": {
        "question": "Que faire si le nombre exact de dossiers n’est pas encore stabilisé ?",
        "scopeLabel": "Autorité compétente ici",
        "validationLabel": "Informations disponibles",
        "errors": {
            "scope": "La déclaration au courtier relève d’un engagement contractuel distinct.",
            "control": "Attendre une certitude comptable risque de retarder une notification qui peut être complétée."
        },
        "review": "Ajoute les catégories, les estimations de personnes et d’enregistrements, le contact, les effets probables et les mesures."
    },
    "people": {
        "question": "Comment réduire le risque de fraude immédiatement après l’exposition ?",
        "scopeLabel": "Public à joindre",
        "validationLabel": "Contenu utile",
        "errors": {
            "scope": "Une publication générale peut ne jamais atteindre les personnes qui doivent agir.",
            "control": "Les détails du réseau gênent la compréhension et peuvent révéler des informations sensibles."
        },
        "review": "Fais relire le message par le support et vérifie que le canal de contact annoncé est réellement disponible."
    },
    "detail": {
        "question": "Que doit apporter la seconde transmission par rapport à la première ?",
        "scopeLabel": "Canal institutionnel",
        "validationLabel": "Mise à jour attendue",
        "errors": {
            "scope": "Le courtier ne centralise pas les notifications réglementaires du secteur.",
            "control": "Un coût annuel ne rend compte ni de la gravité immédiate ni des indices techniques exploitables."
        },
        "review": "Vérifie la référence de l’alerte, les effets sur le service et la présence des indicateurs disponibles."
    },
    "press": {
        "question": "Comment répondre à une question sur des données bancaires sans élément probant ?",
        "scopeLabel": "Voix publique",
        "validationLabel": "Engagement de suivi",
        "errors": {
            "scope": "L’analyste de garde ne dispose pas forcément du mandat de communication publique.",
            "control": "Une affirmation prématurée, même rassurante, pourrait être démentie par les investigations."
        },
        "review": "Relis le texte avec le juridique et compare la formulation au message reçu par les personnes concernées."
    },
    "root": {
        "question": "Pourquoi le défaut reviendrait-il avec un nouveau secret ?",
        "scopeLabel": "Droit permanent",
        "validationLabel": "Vérification à chaque demande",
        "errors": {
            "scope": "Un privilège global autorise encore des lots étrangers au périmètre métier.",
            "control": "Renommer le traitement laisse inchangée la logique qui accepte les opérations interdites."
        },
        "review": "En recette, présente un lot permis puis un lot hors périmètre avec des données entièrement fictives."
    },
    "rotate": {
        "question": "Comment éviter que l’ancienne valeur reste utilisable après la bascule ?",
        "scopeLabel": "Point d’administration",
        "validationLabel": "Fin de transition",
        "errors": {
            "scope": "Un appareil dont la confiance reste incertaine peut exposer le secret de remplacement.",
            "control": "Maintenir deux versions sans date de retrait conserve une capacité d’accès indésirable."
        },
        "review": "Vérifie les consommateurs, la version utilisée et le refus de l’ancienne valeur sans afficher aucun secret."
    },
    "image": {
        "question": "Comment vérifier le nouveau système avant toute exposition au public ?",
        "scopeLabel": "Provenance du système",
        "validationLabel": "Environnement initial",
        "errors": {
            "scope": "Une image sans origine vérifiée peut embarquer la même erreur de configuration.",
            "control": "Une mise en service immédiate fait subir aux clients le premier essai réel du correctif."
        },
        "review": "Contrôle la signature avec une référence indépendante, les versions corrigées et le retour des journaux."
    },
    "restore": {
        "question": "Quelles opérations séparent le point sain du moment de l’arrêt ?",
        "scopeLabel": "Point de départ",
        "validationLabel": "Source de rattrapage",
        "errors": {
            "scope": "La copie la plus récente peut déjà contenir des changements indésirables.",
            "control": "Douze minutes dans le budget de perte ne dispensent pas de rapprocher les entrées du stade."
        },
        "review": "Rapproche les identifiants uniques, mets les ambiguïtés en attente et fais valider les totaux par le métier."
    },
    "test": {
        "question": "Un premier billet accepté suffit-il pour rouvrir le guichet ?",
        "scopeLabel": "Seconde présentation",
        "validationLabel": "Preuve indépendante",
        "errors": {
            "scope": "Un double passage accepté fausse la capacité du stade et expose à une réutilisation de titres.",
            "control": "Une recette sans télémétrie rend la surveillance du pilote impossible."
        },
        "review": "Rapproche l’heure des deux présentations et les deux verdicts du journal reçu par le collecteur central."
    },
    "release": {
        "question": "Quelle bascule limite le coût d’une erreur de reconstruction ?",
        "scopeLabel": "Périmètre pilote",
        "validationLabel": "Condition de retrait",
        "errors": {
            "scope": "Ouvrir tous les sites simultanément rend difficile le retour à une situation maîtrisée.",
            "control": "Sans seuil explicite, l’équipe peut laisser s’accumuler les anomalies pendant les discussions."
        },
        "review": "Désigne la personne qui peut retirer le pilote, le canal de décision et le trajet de remplacement."
    },
    "reopen": {
        "question": "Quelle hypothèse la file locale vient-elle contredire ?",
        "scopeLabel": "Signal nouveau",
        "validationLabel": "Escalade à effectuer",
        "errors": {
            "scope": "L’inventaire initial ne couvrait pas les traitements différés des terminaux.",
            "control": "Une clôture prématurée empêcherait la relève de relier ce symptôme aux mesures précédentes."
        },
        "review": "Ouvre une ligne distincte avec la référence du premier dossier et précise ce qui reste à confirmer."
    },
    "barrier": {
        "question": "Quel actif doit rester accessible au collecteur indépendant ?",
        "scopeLabel": "Équipement suspect",
        "validationLabel": "Lien nécessaire",
        "errors": {
            "scope": "Isoler le terminal de remplacement couperait le repli sans contenir la source suspecte.",
            "control": "L’arrêt du poste détruirait une partie du contexte de la file en cours."
        },
        "review": "Vérifie l’accusé de quarantaine et le fonctionnement du trajet séparé avant la prochaine acquisition."
    },
    "archive": {
        "question": "Que doit contenir le dossier remis à la nouvelle équipe ?",
        "scopeLabel": "Séquence d’acquisition",
        "validationLabel": "Garantie de conservation",
        "errors": {
            "scope": "Les seuls journaux ne décrivent pas les connexions et les processus actifs au moment de la mesure.",
            "control": "Une remise sans comparaison ne permet pas de détecter une altération pendant la collecte."
        },
        "review": "Associe le nouvel actif et la nouvelle heure à des identifiants de pièces distincts du premier prélèvement."
    },
    "clearance": {
        "question": "Comment autoriser la continuité sans remettre le poste suspect en circulation ?",
        "scopeLabel": "Guichet à tester",
        "validationLabel": "Invariant métier",
        "errors": {
            "scope": "La machine sous examen doit rester à disposition de la cellule de collecte.",
            "control": "Un second passage accepté compromettrait le comptage malgré la disponibilité affichée."
        },
        "review": "Teste la liste de contrôle, le retour de journal et la neutralisation de la file en environnement de recette."
    },
    "final": {
        "question": "Que manque-t-il au dossier pour expliquer les effets et les corrections ?",
        "scopeLabel": "Destinataire du rapport",
        "validationLabel": "Analyse rétrospective",
        "errors": {
            "scope": "Un article de presse ne met pas à jour le dossier auprès du CSIRT.",
            "control": "L’alerte initiale ignorait encore la file secondaire et les résultats de la reconstruction."
        },
        "review": "Rattache le rapport au reçu détaillé et confirme la fin du traitement ou la nécessité d’un état d’avancement."
    },
    "retro": {
        "question": "Comment vérifier que les équipements de secours entreront dans le prochain exercice ?",
        "scopeLabel": "Inventaire et échéance",
        "validationLabel": "Contre-épreuve indépendante",
        "errors": {
            "scope": "Une action attribuée à un groupe sans titulaire reste difficile à suivre lors de la prochaine garde.",
            "control": "Une modification de procédure sans essai ne garantit aucune capacité supplémentaire."
        },
        "review": "Fixe pour chaque propriétaire un résultat observable et la référence de la preuve à joindre lors de la revue."
    }
};
const procedures={
    "roster": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Messagerie instantanée",
            "control": "Fin de vacation"
        },
        "checklist": [
            {
                "label": "Vérifier le numéro de garde hors ligne",
                "stage": "Préparer"
            },
            {
                "label": "Confirmer la disponibilité du suppléant",
                "stage": "Examiner"
            },
            {
                "label": "Tester une alerte sans réponse",
                "stage": "Confirmer"
            }
        ]
    },
    "channel": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Compte invité de production",
            "control": "Lien permanent"
        },
        "checklist": [
            {
                "label": "Recenser les dépendances du salon",
                "stage": "Préparer"
            },
            {
                "label": "Éprouver le moyen de rappel indépendant",
                "stage": "Examiner"
            },
            {
                "label": "Retirer un participant sortant",
                "stage": "Confirmer"
            }
        ]
    },
    "mandate": {
        "asset": "web01",
        "alternatives": {
            "scope": "Validation des entrées",
            "control": "Une semaine"
        },
        "checklist": [
            {
                "label": "Identifier le signataire de la délégation",
                "stage": "Préparer"
            },
            {
                "label": "Lire le périmètre des services concernés",
                "stage": "Examiner"
            },
            {
                "label": "Noter le moment du prochain arbitrage",
                "stage": "Confirmer"
            }
        ]
    },
    "cert": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Site indiqué par un tiers",
            "control": "Transfert grand public"
        },
        "checklist": [
            {
                "label": "Retrouver la fiche de contact institutionnelle",
                "stage": "Préparer"
            },
            {
                "label": "Distinguer assistance et déclaration réglementaire",
                "stage": "Examiner"
            },
            {
                "label": "Convenir du niveau de diffusion des pièces",
                "stage": "Confirmer"
            }
        ]
    },
    "policy": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Premier devis reçu",
            "control": "Après clôture du dossier"
        },
        "checklist": [
            {
                "label": "Localiser le contrat utilisable hors réseau",
                "stage": "Préparer"
            },
            {
                "label": "Relever les conditions de garantie",
                "stage": "Examiner"
            },
            {
                "label": "Conserver la référence de déclaration",
                "stage": "Confirmer"
            }
        ]
    },
    "exercise": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Indisponibilité d’une imprimante",
            "control": "Taille de la liste de garde"
        },
        "checklist": [
            {
                "label": "Définir un inject sans danger pour les ventes",
                "stage": "Préparer"
            },
            {
                "label": "Nommer un observateur indépendant",
                "stage": "Examiner"
            },
            {
                "label": "Comparer au précédent exercice",
                "stage": "Confirmer"
            }
        ]
    },
    "clock": {
        "asset": "web01",
        "alternatives": {
            "scope": "Heure du navigateur",
            "control": "Suppression des fuseaux"
        },
        "checklist": [
            {
                "label": "Relever la zone du portail",
                "stage": "Préparer"
            },
            {
                "label": "Identifier la convention du capteur",
                "stage": "Examiner"
            },
            {
                "label": "Conserver les deux horodatages",
                "stage": "Confirmer"
            }
        ]
    },
    "source": {
        "asset": "web01",
        "alternatives": {
            "scope": "Appel utilisateur seul",
            "control": "Tableau de la même console"
        },
        "checklist": [
            {
                "label": "Repérer la référence du lot",
                "stage": "Préparer"
            },
            {
                "label": "Contrôler le statut applicatif",
                "stage": "Examiner"
            },
            {
                "label": "Comparer au journal du proxy",
                "stage": "Confirmer"
            }
        ]
    },
    "scope": {
        "asset": "poste01",
        "alternatives": {
            "scope": "fw01",
            "control": "mon01"
        },
        "checklist": [
            {
                "label": "Relever le nom du poste commercial",
                "stage": "Préparer"
            },
            {
                "label": "Comparer les références de requête",
                "stage": "Examiner"
            },
            {
                "label": "Localiser le service qui produit le lot",
                "stage": "Confirmer"
            }
        ]
    },
    "ioc": {
        "asset": "web01",
        "alternatives": {
            "scope": "Adresse de gestion du bastion",
            "control": "M7"
        },
        "checklist": [
            {
                "label": "Identifier le sens de communication",
                "stage": "Préparer"
            },
            {
                "label": "Associer une fenêtre de recherche",
                "stage": "Examiner"
            },
            {
                "label": "Vérifier le rôle du compte",
                "stage": "Confirmer"
            }
        ]
    },
    "noise": {
        "asset": "mon01",
        "alternatives": {
            "scope": "poste01",
            "control": "Arrêt des notifications"
        },
        "checklist": [
            {
                "label": "Consulter le calendrier de métrologie",
                "stage": "Préparer"
            },
            {
                "label": "Vérifier la fin de la charge",
                "stage": "Examiner"
            },
            {
                "label": "Conserver le ticket de test",
                "stage": "Confirmer"
            }
        ]
    },
    "declare": {
        "asset": "web01",
        "alternatives": {
            "scope": "Message de supervision",
            "control": "Réputation de l’adresse"
        },
        "checklist": [
            {
                "label": "Retrouver le résultat de la demande",
                "stage": "Préparer"
            },
            {
                "label": "Recenser les autorisations exceptionnelles",
                "stage": "Examiner"
            },
            {
                "label": "Faire confirmer le gel des traitements",
                "stage": "Confirmer"
            }
        ]
    },
    "impact": {
        "asset": "web01",
        "alternatives": {
            "scope": "Performance du portail",
            "control": "Négligeable"
        },
        "checklist": [
            {
                "label": "Recenser les catégories de dossiers",
                "stage": "Préparer"
            },
            {
                "label": "Identifier les conséquences possibles",
                "stage": "Examiner"
            },
            {
                "label": "Distinguer service ouvert et données protégées",
                "stage": "Confirmer"
            }
        ]
    },
    "urgency": {
        "asset": "web01",
        "alternatives": {
            "scope": "Alerte acquittée",
            "control": "Sous trente jours"
        },
        "checklist": [
            {
                "label": "Comparer deux compteurs successifs",
                "stage": "Préparer"
            },
            {
                "label": "Vérifier la fraîcheur des observations",
                "stage": "Examiner"
            },
            {
                "label": "Évaluer le dommage encore évitable",
                "stage": "Confirmer"
            }
        ]
    },
    "priority": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "P3",
            "control": "Après la mise en vente"
        },
        "checklist": [
            {
                "label": "Consulter la matrice en vigueur",
                "stage": "Préparer"
            },
            {
                "label": "Croiser impact et urgence",
                "stage": "Examiner"
            },
            {
                "label": "Vérifier que le pilote a accepté la garde",
                "stage": "Confirmer"
            }
        ]
    },
    "roles": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Hugo décide des dépenses",
            "control": "Quentin seul"
        },
        "checklist": [
            {
                "label": "Vérifier l’autorité du responsable",
                "stage": "Préparer"
            },
            {
                "label": "Identifier le titulaire du journal",
                "stage": "Examiner"
            },
            {
                "label": "Réserver un opérateur pour les actions techniques",
                "stage": "Confirmer"
            }
        ]
    },
    "fallback": {
        "asset": "web01",
        "alternatives": {
            "scope": "Export en ligne",
            "control": "Aucun suivi local"
        },
        "checklist": [
            {
                "label": "Contrôler l’âge de la copie",
                "stage": "Préparer"
            },
            {
                "label": "Localiser le journal des passages",
                "stage": "Examiner"
            },
            {
                "label": "Préparer le rapprochement des ventes",
                "stage": "Confirmer"
            }
        ]
    },
    "review": {
        "asset": "fw01",
        "alternatives": {
            "scope": "Une semaine",
            "control": "Nombre d’alertes reçues"
        },
        "checklist": [
            {
                "label": "Fixer le moment du rappel",
                "stage": "Préparer"
            },
            {
                "label": "Demander un état des refus réseau",
                "stage": "Examiner"
            },
            {
                "label": "Obtenir une mesure des files de spectateurs",
                "stage": "Confirmer"
            }
        ]
    },
    "warrant": {
        "asset": "web01",
        "alternatives": {
            "scope": "SRV-AD01",
            "control": "Depuis la création du service"
        },
        "checklist": [
            {
                "label": "Identifier la source autorisée",
                "stage": "Préparer"
            },
            {
                "label": "Contrôler la période couverte",
                "stage": "Examiner"
            },
            {
                "label": "Confirmer l’espace du coffre",
                "stage": "Confirmer"
            }
        ]
    },
    "volatile": {
        "asset": "web01",
        "alternatives": {
            "scope": "Inventaire des disques",
            "control": "Heure de rédaction"
        },
        "checklist": [
            {
                "label": "Maintenir l’alimentation du frontal",
                "stage": "Préparer"
            },
            {
                "label": "Confirmer la disponibilité du canal de gestion",
                "stage": "Examiner"
            },
            {
                "label": "Identifier la version du collecteur",
                "stage": "Confirmer"
            }
        ]
    },
    "logs": {
        "asset": "web01",
        "alternatives": {
            "scope": "Synthèse orale",
            "control": "Résumé sans en-tête"
        },
        "checklist": [
            {
                "label": "Vérifier la rotation programmée",
                "stage": "Préparer"
            },
            {
                "label": "Garder le format natif",
                "stage": "Examiner"
            },
            {
                "label": "Documenter les bornes de requête",
                "stage": "Confirmer"
            }
        ]
    },
    "seal": {
        "asset": "web01",
        "alternatives": {
            "scope": "Nom du fichier",
            "control": "Contrôle visuel"
        },
        "checklist": [
            {
                "label": "Relever les deux identifiants de pièces",
                "stage": "Préparer"
            },
            {
                "label": "Retrouver le manifeste indépendant",
                "stage": "Examiner"
            },
            {
                "label": "Calculer les condensats sur les octets reçus",
                "stage": "Confirmer"
            }
        ]
    },
    "handoff": {
        "asset": "web01",
        "alternatives": {
            "scope": "Poste du support",
            "control": "Appel sans référence"
        },
        "checklist": [
            {
                "label": "Nommer le déposant et le destinataire",
                "stage": "Préparer"
            },
            {
                "label": "Horodater le changement de garde",
                "stage": "Examiner"
            },
            {
                "label": "Restreindre les droits de consultation",
                "stage": "Confirmer"
            }
        ]
    },
    "workcopy": {
        "asset": "web01",
        "alternatives": {
            "scope": "Capture publique",
            "control": "Original joint au ticket"
        },
        "checklist": [
            {
                "label": "Vérifier que la garde a changé",
                "stage": "Préparer"
            },
            {
                "label": "Comparer la copie et le manifeste",
                "stage": "Examiner"
            },
            {
                "label": "Séparer les résultats dérivés",
                "stage": "Confirmer"
            }
        ]
    },
    "isolate": {
        "asset": "poste01",
        "alternatives": {
            "scope": "Bastion de réponse",
            "control": "Réseau métier seul"
        },
        "checklist": [
            {
                "label": "Confirmer l’identité du poste",
                "stage": "Préparer"
            },
            {
                "label": "Conserver une voie de collecte",
                "stage": "Examiner"
            },
            {
                "label": "Comparer les connexions restantes",
                "stage": "Confirmer"
            }
        ]
    },
    "segment": {
        "asset": "fw01",
        "alternatives": {
            "scope": "mon01",
            "control": "Tout le trafic HTTPS"
        },
        "checklist": [
            {
                "label": "Distinguer validation et traitement de lot",
                "stage": "Préparer"
            },
            {
                "label": "Localiser la frontière réseau",
                "stage": "Examiner"
            },
            {
                "label": "Prévoir une sonde métier indépendante",
                "stage": "Confirmer"
            }
        ]
    },
    "disable": {
        "asset": "web01",
        "alternatives": {
            "scope": "Compte du secrétaire",
            "control": "Mot de passe inchangé et accès ouverts"
        },
        "checklist": [
            {
                "label": "Retrouver le compte dans la trace",
                "stage": "Préparer"
            },
            {
                "label": "Identifier les traitements dépendants",
                "stage": "Examiner"
            },
            {
                "label": "Confirmer le propriétaire de la suspension",
                "stage": "Confirmer"
            }
        ]
    },
    "revoke": {
        "asset": "web01",
        "alternatives": {
            "scope": "Navigateur du support",
            "control": "Attente passive"
        },
        "checklist": [
            {
                "label": "Inventorier les sessions du fournisseur",
                "stage": "Préparer"
            },
            {
                "label": "Repérer les sessions propres au service",
                "stage": "Examiner"
            },
            {
                "label": "Préparer une requête témoin",
                "stage": "Confirmer"
            }
        ]
    },
    "observe": {
        "asset": "fw01",
        "alternatives": {
            "scope": "Dossier de production",
            "control": "Compteur non consulté"
        },
        "checklist": [
            {
                "label": "Préparer un identifiant synthétique",
                "stage": "Préparer"
            },
            {
                "label": "Vérifier la réception des événements",
                "stage": "Examiner"
            },
            {
                "label": "Rechercher un refus explicite",
                "stage": "Confirmer"
            }
        ]
    },
    "positive": {
        "asset": "web01",
        "alternatives": {
            "scope": "Requête de disponibilité",
            "control": "Résolution DNS"
        },
        "checklist": [
            {
                "label": "Préparer un titre sans valeur marchande",
                "stage": "Préparer"
            },
            {
                "label": "Choisir un guichet de recette",
                "stage": "Examiner"
            },
            {
                "label": "Relier l’acceptation au journal",
                "stage": "Confirmer"
            }
        ]
    },
    "board": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Forum des supporters",
            "control": "Désignation d’un coupable"
        },
        "checklist": [
            {
                "label": "Résumer les services disponibles",
                "stage": "Préparer"
            },
            {
                "label": "Préciser le coût de la suspension",
                "stage": "Examiner"
            },
            {
                "label": "Formuler une demande à la direction",
                "stage": "Confirmer"
            }
        ]
    },
    "early": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Assureur",
            "control": "Bilan financier annuel"
        },
        "checklist": [
            {
                "label": "Confirmer le régime de notification",
                "stage": "Préparer"
            },
            {
                "label": "Noter l’heure de connaissance de l’incident important",
                "stage": "Examiner"
            },
            {
                "label": "Décrire les incertitudes restantes",
                "stage": "Confirmer"
            }
        ]
    },
    "privacy": {
        "asset": "web01",
        "alternatives": {
            "scope": "Service comptable",
            "control": "Liste nominative publique"
        },
        "checklist": [
            {
                "label": "Relever le moment de certitude raisonnable",
                "stage": "Préparer"
            },
            {
                "label": "Identifier les personnes potentiellement touchées",
                "stage": "Examiner"
            },
            {
                "label": "Prévoir une notification complémentaire",
                "stage": "Confirmer"
            }
        ]
    },
    "people": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Ensemble des fournisseurs",
            "control": "Détail des règles réseau"
        },
        "checklist": [
            {
                "label": "Valider la qualification du risque élevé",
                "stage": "Préparer"
            },
            {
                "label": "Choisir un moyen de contact adapté",
                "stage": "Examiner"
            },
            {
                "label": "Préparer le support à répondre",
                "stage": "Confirmer"
            }
        ]
    },
    "detail": {
        "asset": "web01",
        "alternatives": {
            "scope": "Service de presse",
            "control": "Historique des abonnements"
        },
        "checklist": [
            {
                "label": "Rattacher la première alerte",
                "stage": "Préparer"
            },
            {
                "label": "Décrire les conséquences opérationnelles",
                "stage": "Examiner"
            },
            {
                "label": "Joindre les indicateurs disponibles",
                "stage": "Confirmer"
            }
        ]
    },
    "press": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Toute personne disponible",
            "control": "Silence sans échéance"
        },
        "checklist": [
            {
                "label": "Confirmer le mandat du porte-parole",
                "stage": "Préparer"
            },
            {
                "label": "Comparer aux informations déjà transmises",
                "stage": "Examiner"
            },
            {
                "label": "Fixer un rendez-vous public",
                "stage": "Confirmer"
            }
        ]
    },
    "root": {
        "asset": "web01",
        "alternatives": {
            "scope": "Accès universel",
            "control": "Contrôle du nom seulement"
        },
        "checklist": [
            {
                "label": "Documenter l’écart d’autorisation",
                "stage": "Préparer"
            },
            {
                "label": "Tester la frontière avec un lot fictif",
                "stage": "Examiner"
            },
            {
                "label": "Valider les droits du traitement corrigé",
                "stage": "Confirmer"
            }
        ]
    },
    "rotate": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Terminal isolé suspect",
            "control": "Ancienne valeur en secours permanent"
        },
        "checklist": [
            {
                "label": "Contrôler le poste utilisé",
                "stage": "Préparer"
            },
            {
                "label": "Inventorier les consommateurs du secret",
                "stage": "Examiner"
            },
            {
                "label": "Prévoir le retrait de la valeur exposée",
                "stage": "Confirmer"
            }
        ]
    },
    "image": {
        "asset": "web01",
        "alternatives": {
            "scope": "Disque du poste suspect",
            "control": "Accès public immédiat"
        },
        "checklist": [
            {
                "label": "Retrouver la référence de signature",
                "stage": "Préparer"
            },
            {
                "label": "Confirmer la présence du correctif",
                "stage": "Examiner"
            },
            {
                "label": "Vérifier le cloisonnement de recette",
                "stage": "Confirmer"
            }
        ]
    },
    "restore": {
        "asset": "web01",
        "alternatives": {
            "scope": "État courant du disque",
            "control": "Abandon des ventes hors ligne"
        },
        "checklist": [
            {
                "label": "Repérer le dernier point propre",
                "stage": "Préparer"
            },
            {
                "label": "Comparer la perte au RPO local",
                "stage": "Examiner"
            },
            {
                "label": "Rapprocher le journal des guichets",
                "stage": "Confirmer"
            }
        ]
    },
    "test": {
        "asset": "web01",
        "alternatives": {
            "scope": "Double ouverture",
            "control": "Indicateur HTTP seul"
        },
        "checklist": [
            {
                "label": "Faire enregistrer le premier passage",
                "stage": "Préparer"
            },
            {
                "label": "Présenter à nouveau le titre",
                "stage": "Examiner"
            },
            {
                "label": "Lire les deux résultats sur le collecteur",
                "stage": "Confirmer"
            }
        ]
    },
    "release": {
        "asset": "web01",
        "alternatives": {
            "scope": "Parc complet",
            "control": "Attendre une plainte écrite"
        },
        "checklist": [
            {
                "label": "Obtenir l’accord du métier",
                "stage": "Préparer"
            },
            {
                "label": "Nommer le responsable du retrait",
                "stage": "Examiner"
            },
            {
                "label": "Vérifier que le moyen de repli demeure opérationnel",
                "stage": "Confirmer"
            }
        ]
    },
    "reopen": {
        "asset": "poste01",
        "alternatives": {
            "scope": "Ancienne capture déjà expliquée",
            "control": "Classement automatique"
        },
        "checklist": [
            {
                "label": "Conserver la référence du cas initial",
                "stage": "Préparer"
            },
            {
                "label": "Identifier la nouvelle source",
                "stage": "Examiner"
            },
            {
                "label": "Suspendre l’extension du pilote",
                "stage": "Confirmer"
            }
        ]
    },
    "barrier": {
        "asset": "poste01",
        "alternatives": {
            "scope": "Frontal reconstruit",
            "control": "Arrêt de l’agent"
        },
        "checklist": [
            {
                "label": "Localiser le poste qui détient la file",
                "stage": "Préparer"
            },
            {
                "label": "Confirmer le moyen de remplacement",
                "stage": "Examiner"
            },
            {
                "label": "Contrôler le canal du collecteur",
                "stage": "Confirmer"
            }
        ]
    },
    "archive": {
        "asset": "poste01",
        "alternatives": {
            "scope": "Capture du bureau seule",
            "control": "Partage local"
        },
        "checklist": [
            {
                "label": "Enregistrer le contexte encore actif",
                "stage": "Préparer"
            },
            {
                "label": "Exporter les événements avant rotation",
                "stage": "Examiner"
            },
            {
                "label": "Rapprocher les empreintes du manifeste",
                "stage": "Confirmer"
            }
        ]
    },
    "clearance": {
        "asset": "web01",
        "alternatives": {
            "scope": "Poste commercial en production",
            "control": "Aucune trace requise"
        },
        "checklist": [
            {
                "label": "Confirmer le retrait de la file",
                "stage": "Préparer"
            },
            {
                "label": "Valider le terminal de substitution",
                "stage": "Examiner"
            },
            {
                "label": "Comparer les passages au journal",
                "stage": "Confirmer"
            }
        ]
    },
    "final": {
        "asset": "adm-ql01",
        "alternatives": {
            "scope": "Support interne",
            "control": "Budget prévisionnel"
        },
        "checklist": [
            {
                "label": "Retrouver l’heure du dépôt détaillé",
                "stage": "Préparer"
            },
            {
                "label": "Vérifier si l’incident est encore en cours",
                "stage": "Examiner"
            },
            {
                "label": "Recenser les mesures terminées et en attente",
                "stage": "Confirmer"
            }
        ]
    },
    "retro": {
        "asset": "poste01",
        "alternatives": {
            "scope": "Fournisseur sans mandat",
            "control": "Clôture administrative"
        },
        "checklist": [
            {
                "label": "Nommer la personne qui corrige l’inventaire",
                "stage": "Préparer"
            },
            {
                "label": "Désigner une autre personne pour le test",
                "stage": "Examiner"
            },
            {
                "label": "Définir les preuves de réussite attendues",
                "stage": "Confirmer"
            }
        ]
    }
};

const pages={
 accueil:['Synthèse','Poste de commandement','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
 decisions:['Décisions','Registre des arbitrages','M5 6l2 2 4-5 M13 6h8 M5 16l2 2 4-5 M13 16h8'],
 journal:['Main courante','Journal de cellule','M5 3h14v18H5z M9 8h6 M9 12h6 M9 16h4'],
 temps:['Chronologie','Sources et heures de survenue','M12 3a9 9 0 1 0 .1 0 M12 7v5l4 2'],
 actions:['Actions','Suivi des engagements','M4 5h16v16H4z M8 3h8v4H8z M8 14l3 3 6-7'],
 actifs:['Actifs','Périmètre et capteurs','M3 4h18v13H3z M12 17v4 M7 21h10'],
 indices:['Indicateurs','Qualification des indices','M10 3a7 7 0 1 0 .1 0 M15 15l6 6'],
 coffre:['Scellés','Conservation des éléments de preuve','M4 10h16v11H4z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3'],
 avis:['Notifications','Transmissions simulées','M3 5h18v14H3z M3 5l9 8 9-8'],
 service:['Continuité','Recette et état des accès','M2 12h5l3-7 4 14 3-7h5'],
 releve:['Relève','Dossier de transmission','M4 3h12l4 4v14H4z M15 3v5h5 M8 12h8 M8 16h8'],
 guide:['Procédures','Bibliothèque de garde','M12 6Q7 3 2 5v15q5-2 10 0 5-2 10 0V5q-5-2-10 1v14']
};
const esc=x=>String(x??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[k]));
const icon=k=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+pages[k][2]+'"/></svg>';
const tag=(s,t='neutral')=>'<span class="ic-tag ic-'+t+'">'+esc(s)+'</span>';
const btn=(label,action,value='',style='')=>'<button type="button" class="ic-btn ic-'+(style||'plain')+'" data-do="'+action+'" data-value="'+esc(value)+'">'+esc(label)+'</button>';
const link=(text,path)=>btn(text,'go',path,'link');
const panel=(title,body,aside='')=>'<section class="ic-panel"><header><h3>'+esc(title)+'</h3>'+aside+'</header>'+body+'</section>';
const hint=(s,v='info')=>'<div class="ic-hint ic-'+v+'">'+esc(s)+'</div>';
const fact=(name,value)=>'<div class="ic-pair"><dt>'+esc(name)+'</dt><dd>'+esc(value)+'</dd></div>';
const facts=items=>'<dl class="ic-facts">'+items.map(x=>fact(...x)).join('')+'</dl>';
const input=(name,label,placeholder='',value='',type='text',extra='')=>'<label class="ic-field"><span>'+esc(label)+'</span><input type="'+type+'" name="'+name+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" '+extra+' required></label>';
const area=(name,label,value='',required=true)=>'<label class="ic-field ic-wide"><span>'+esc(label)+'</span><textarea rows="3" maxlength="1600" name="'+name+'" '+(required?'required minlength="8"':'')+'>'+esc(value)+'</textarea></label>';
const select=(name,label,values,current='',placeholder='')=>'<label class="ic-field"><span>'+esc(label)+'</span><select name="'+name+'" required>'+(placeholder?'<option value="">'+esc(placeholder)+'</option>':'')+values.map(x=>{let [value,title]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(value)+'" '+(current===value?'selected':'')+'>'+esc(title)+'</option>'}).join('')+'</select></label>';
const form=(name,body,submit,more='')=>'<form class="ic-form" data-form="'+name+'">'+body+'<div class="ic-footer ic-wide"><button type="submit" class="ic-btn ic-primary">'+esc(submit)+'</button>'+more+'</div></form>';
const mono=s=>'<code class="ic-code">'+esc(s)+'</code>';
const date=t=>t==null?'—':IR.fmt(t);
const duration=n=>n==null?'—':(n<0?'−':'')+Math.floor(Math.abs(n)/60)+' h '+String(Math.abs(n)%60).padStart(2,'0');
const empty=s=>'<p class="ic-empty">'+esc(s)+'</p>';
const bar=(n,max,label)=>'<progress aria-label="'+esc(label)+'" max="'+Math.max(1,max)+'" value="'+n+'"></progress>';
const group=(...items)=>'<div class="ic-grid">'+items.join('')+'</div>';
const actions=(...items)=>'<div class="ic-tools">'+items.join('')+'</div>';
const detail=(label,html)=>'<details class="ic-fold"><summary>'+esc(label)+'</summary>'+html+'</details>';
const strip=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const irTypes=['Fait','Hypothèse','Correction','Relève','Décision','Limite'];
const verdicts=['À vérifier','Contextualisé','Expliqué','À surveiller'];
const columns=(heads,rows)=>'<div class="ic-scroll" tabindex="0"><table><thead><tr>'+heads.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function mount(el,ctx){
 const L=ctx.L,scenario=IR.scenarios[L.n-1],steps=scenario.steps,assets=Object.keys(L.assets);
 const state=L.ui;
 state.drafts??={};state.checks??={};state.filters??={};state.sort??={};
 let route,section,key,revision=L.rev,modal,returnTo;
 const rule=id=>IR.rules[id],done=id=>!!L.records[id],accepted=()=>steps.filter(done);
 const ready=id=>!done(id)&&rule(id).requires.every(done);
 const status=id=>done(id)?tag('Validé','ok'):ready(id)?tag('À traiter','warn'):tag('En attente');
 const assetLink=h=>link(h,'actifs/'+h);
 const stepLink=id=>link(rule(id).title,'decisions/'+id);
 function table(id,heads,records,cells,none='Aucun résultat pour cette sélection.'){
  const search=state.filters[id]||'';
  const sort=state.sort[id]||{index:-1,sign:1};
  const items=records.map((record,i)=>({record,i,values:cells(record)}));
  const readable=v=>String(v).replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').trim();
  if(sort.index>=0)items.sort((a,b)=>sort.sign*readable(a.values[sort.index]).localeCompare(readable(b.values[sort.index]),'fr',{numeric:true})||a.i-b.i);
  const matching=items.filter(x=>strip(x.values.map(readable).join(' ')).includes(strip(search)));
  const header='<div class="ic-query"><input type="search" aria-label="Filtrer '+esc(heads.join(', '))+'" placeholder="Filtrer…" data-filter="'+id+'" value="'+esc(search)+'">'+tag(matching.length+' / '+items.length)+'</div>';
  if(!matching.length)return header+empty(none);
  return header+'<div class="ic-scroll" tabindex="0"><table><thead><tr>'+heads.map((h,i)=>'<th scope="col" aria-sort="'+(sort.index===i?sort.sign===1?'ascending':'descending':'none')+'">'+btn(h+(sort.index===i?sort.sign===1?' ↑':' ↓':''),'sort',id+'/'+i,'sort')+'</th>').join('')+'</tr></thead><tbody>'+matching.map(x=>'<tr>'+x.values.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
 }
 function metric(label,value,to,caption,kind=''){
  return '<button type="button" data-do="go" data-value="'+esc(to)+'" class="ic-metric ic-'+kind+'"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(caption)+'</small></button>'
 }
 function roadmap(){
  return '<ol class="ic-road">'+steps.map((id,i)=>'<li class="'+(done(id)?'ic-complete':ready(id)?'ic-open':'ic-blocked')+'"><span>'+String(i+1).padStart(2,'0')+'</span><div>'+stepLink(id)+'<small>'+esc(rule(id).owner)+' · '+esc(rule(id).source)+'</small></div>'+status(id)+'</li>').join('')+'</ol>'
 }
 function nowPanel(){
  const outstanding=L.tasks.filter(t=>t.closed==null),pending=IR.deadlines(L).filter(x=>x.at==null&&x.due!=null).sort((a,b)=>a.due-b.due);
  const next=steps.find(ready);
  return '<div class="ic-hero"><div><small>Dossier #17 · IR-1208/'+L.n+' · '+esc(scenario.phase)+'</small><h2>'+esc(scenario.name)+'</h2><p>'+esc(scenario.brief)+'</p>'+actions(next?btn('Examiner · '+rule(next).title,'go','decisions/'+next,'primary'):btn('Préparer la relève','go','releve','primary'),btn('Ajouter une note','go','journal'))+'</div><div class="ic-count"><strong>'+accepted().length+' / '+steps.length+'</strong>'+bar(accepted().length,steps.length,'Décisions validées')+'<span>Décisions validées</span></div></div>'+
  '<div class="ic-metrics">'+metric('Main courante',L.ev.length,'journal','Écritures horodatées')+metric('Actions',outstanding.length,'actions','À solder',outstanding.some(t=>t.due<L.now)?'warn':'')+metric('Preuves',L.pieces.length,'coffre',IR.status(L).preserved?'Garde transférée':'Objets collectés')+metric('Prochain délai',pending.length?duration(pending[0].remaining):'—','avis',pending[0]?.label||'Aucune limite active',pending[0]?.remaining<180?'warn':'')+'</div>'+
  group(panel('Plan de conduite',roadmap()),panel('Dernières écritures',stream([...L.ev].reverse().slice(0,4)),link('Tout voir','journal')))+
  panel('Périmètre technique',systems(),link('Ouvrir les capteurs','actifs'))
 }
 function systems(){
  return '<div class="ic-systems">'+Object.values(L.assets).map(h=>'<article>'+icon('actifs')+assetLink(h.host)+'<small>'+esc(h.role)+'</small>'+tag(h.network,h.network==='ouvert'?'neutral':'info')+'</article>').join('')+'</div>'
 }
 function stream(events){
  return '<ol class="ic-stream">'+events.map(e=>'<li><time>'+esc(date(e.at))+'</time><div>'+link(e.id+' · '+e.subject,'journal/'+e.id)+'<small>'+esc(e.author)+' · '+esc(e.type)+'</small><p>'+esc(e.detail)+'</p></div></li>').join('')+'</ol>'
 }
 function journal(){
  const item=L.ev.find(e=>e.id===key);
  const head=item?panel(item.id+' · '+item.subject,facts([['Nature',item.type],['Auteur',item.author],['Survenue',date(item.at)],['Saisie',date(item.recorded)]])+'<p>'+esc(item.detail)+'</p>'+stream(L.ev.filter(e=>e.type==='Correction'&&e.subject===item.id)),link('Toutes les lignes','journal')):'';
  const draft=state.note||{};
  return head+panel(item?'Ajouter un rectificatif':'Écrire dans le registre',
    form('note',select('type','Nature',irTypes,item?'Correction':draft.type||'Fait')+select('author','Signataire',IR.people,draft.author||'Quentin')+input('subject','Objet ou référence à corriger','Ex. T42, J001',item?.id||draft.subject)+input('age','Minutes depuis le fait','0',draft.age||0,'number','min="0" max="10080"')+area('detail','Observation, source et limites',draft.detail),'Consigner')+
    hint('Une ligne reste dans le registre. Pour la corriger, ouvre sa référence et ajoute une écriture liée.'))+
    panel('Ordre de saisie',table('journal',['Référence','Saisie UTC','Auteur','Nature','Objet','Contenu'],[...L.ev].reverse(),e=>[link(e.id,'journal/'+e.id),esc(date(e.recorded)),esc(e.author),esc(e.type),esc(e.subject),esc(e.detail)]),link('Ordre des faits','temps'))
 }
 function timeline(){
  const sensor=Object.values(L.assets).flatMap(h=>h.events.filter(x=>x[0]<=L.now).map(([at,source,detail])=>({at,source,detail,host:h.host})));
  const rows=L.ev.map(e=>({at:e.at,source:e.author,detail:e.subject+' · '+e.detail,id:e.id,type:e.type}));
  const combined=[...sensor,...rows].sort((a,b)=>a.at-b.at);
  const slice=state.range||{};
  const selected=combined.filter(e=>(!slice.host||(slice.host==='cell'?!!e.id:e.host===slice.host))&&(!slice.query||strip(e.detail+' '+e.source).includes(strip(slice.query)))&&(slice.after==null||e.at>=slice.after));
  return panel('Fenêtre d’analyse',form('range',select('host','Source',[['','Toutes les sources'],['cell','Cellule uniquement'],...assets],slice.host)+'<label class="ic-field"><span>Expression</span><input name="query" placeholder="T42, guichet…" value="'+esc(slice.query)+'"></label>'+select('minutes','Période',[['0','Depuis l’ouverture'],['15','15 dernières minutes'],['60','Dernière heure'],['1440','24 dernières heures']],slice.minutes),'Appliquer',btn('Réinitialiser','resetRange')))+
    panel('Événements par heure de survenue',tag(selected.length+' événements')+(selected.length?'<ol class="ic-stream">'+selected.map(e=>'<li><time>'+esc(date(e.at))+'</time><div>'+(e.id?link(e.id,'journal/'+e.id):assetLink(e.host))+' '+tag(e.source)+'<p>'+esc(e.detail)+'</p></div></li>').join('')+'</ol>':empty('Élargis la période ou retire un filtre.')),link('Voir les saisies','journal'))
 }
 function tasks(){
  const t=L.tasks.find(a=>a.id===key);
  const top=t?panel(t.id+' · '+t.owner,facts([['Création',date(t.created)],['Échéance',date(t.due)],['Clôture',date(t.closed)],['Résultat',t.proof||'En attente']])+'<p>'+esc(t.text)+'</p>'+(t.closed==null?form('finish',area('proof','Résultat observé et référence de contrôle'),'Clore cette action'):''),link('Liste','actions')):'';
  return top+panel('Nouvel engagement',form('schedule',select('owner','Titulaire',IR.people)+input('delay','Délai en minutes','15',15,'number','min="1" max="129600"')+area('text','Action et critère de réussite'),'Planifier'))+
  panel('Tableau de suivi',table('tasks',['Action','Titulaire','Travail demandé','Échéance UTC','État'],L.tasks,t=>[link(t.id,'actions/'+t.id),esc(t.owner),esc(t.text),esc(date(t.due)),t.closed!=null?tag('Soldée','ok'):t.due<L.now?tag('En retard','bad'):tag(duration(t.due-L.now),'info')],'Aucune action dans cette sélection.'))
 }
 function inventory(){
  const h=Object.hasOwn(L.assets,key)?L.assets[key]:null;
  const list=panel('Inventaire de la cellule',table('hosts',['Actif','Rôle','Zone','Adresse','Réseau','Agent'],Object.values(L.assets),a=>[assetLink(a.host),esc(a.role),esc(a.zone),mono(a.ip),tag(a.network),tag(a.agent?'Présent':'Externe')]));
  if(!h)return list+hint('Ouvre une machine pour comparer le journal, les processus, les connexions et les pièces associées.');
  const t=IR.telemetry(L,h.host);
  const local=steps.filter(id=>procedures[id].asset===h.host);
  const summary=panel(h.host+' · '+h.role,facts([['Propriétaire',h.owner],['Zone',h.zone],['Adresse',h.ip],['Génération',h.generation],['État réseau',h.network],['Alimentation',h.power?'Sous tension':'Arrêt'],['Dernier événement',date(t.events.at(-1)?.[0])],['État de recette',h.health]])+actions(...local.map(stepLink)),link('Inventaire','actifs'));
  return summary+panel('Journal du capteur',columns(['Heure UTC','Source','Observation'],t.events.map(([at,...v])=>[date(at),...v.map(esc)])),btn('Relever','inspect','events'))+
   (h.agent?group(panel('Processus',columns(['PID','Utilisateur','Commande'],t.processes.map(r=>r.map(esc))),btn('Relever','inspect','processes')),panel('Réseau',columns(['Type','Point de terminaison','État','Service'],t.sockets.map(r=>r.map(esc))),btn('Relever','inspect','sockets'))):hint('Journal externe fourni par le réseau. Aucun agent local de collecte.'))+
   panel('Dossier associé',actions(link('Ajouter un indicateur','indices/'+h.host),link('Consulter les scellés','coffre'))+facts([['Indicateurs',L.iocs.filter(i=>i.host===h.host).length],['Pièces',h.evidence.map(p=>p.id).join(', ')||'Aucune']]))+list
 }
 function indicators(){
  const item=L.iocs.find(i=>i.id===key);
  const editor=item?panel(item.id+' · '+item.value,facts([['Origine',item.source],['Machine',item.host],['Création',date(item.at)],['Revue',date(item.reviewed)]])+form('verdict',select('verdict','Qualification',verdicts,item.status)+area('comment','Contexte et décision de surveillance',item.comment),'Mettre à jour'),link('Nouveau','indices')):panel('Nouvel indicateur',form('ioc',select('type','Catégorie',['Adresse','Transaction','Compte','Événement'])+select('host','Actif',assets,key)+input('value','Valeur','Ex. 192.0.2.44')+input('source','Origine et fenêtre','Proxy, 08 h 07 UTC'),'Enregistrer'));
  return editor+panel('Registre des indicateurs',table('ioc',['Réf.','Type','Valeur','Actif','Source','Revue','Contexte'],L.iocs,i=>[link(i.id,'indices/'+i.id),esc(i.type),mono(i.value),assetLink(i.host),esc(i.source),tag(i.status),esc(i.comment||'—')],'Aucun indicateur pour ce filtre.'))+hint('Le registre est local à l’exercice. Une adresse documentée ne constitue pas à elle seule une décision de blocage.')
 }
 function vault(){
  const item=L.pieces.find(p=>p.id===key);
  const controls=steps.filter(id=>['warrant','volatile','logs','seal','handoff','workcopy','archive'].includes(id));
  const list=panel('Manifeste des acquisitions',table('vault',['Pièce','Heure','Source','Nature','Détenteur','Contrôle','Copie'],L.pieces,p=>[link(p.id,'coffre/'+p.id),esc(date(p.at)),assetLink(p.host),esc(p.kind),esc(p.holder),tag(p.checked==null?'À relire':p.hash===IR.sha256(p.raw)?'Conforme':'Écart',p.checked==null?'warn':p.hash===IR.sha256(p.raw)?'ok':'bad'),esc(p.copy?.analyst||'—')],'Aucune pièce dans le dossier courant ou le filtre actif.')+actions(...controls.map(stepLink)));
  if(!item)return list+hint('Seules les copies de travail sont consultables ici. La relecture des empreintes et le transfert suivent le mandat du scénario.');
  const p=item;
  return panel(p.id+' · '+p.host,facts([['Nature',p.kind],['Acquisition',date(p.at)],['Garde',p.holder],['Scellé',p.locked?'Oui':'Non']])+mono(p.hash)+hint('Empreinte SHA-256 du flux UTF-8 d’origine.'),link('Manifeste','coffre'))+
   panel('Chaîne de garde',columns(['Heure','Départ','Destinataire','Motif','Empreinte'],p.chain.map(c=>[esc(date(c.at)),esc(c.from),esc(c.to),esc(c.purpose),detail(c.hash.slice(0,12)+'…',mono(c.hash))])))+
   panel('Copie de travail',p.copy?facts([['Analyste',p.copy.analyst],['Date',date(p.copy.at)],['Relecture',IR.sha256(p.copy.raw)===p.hash?'Conforme':'Suspendre']])+'<pre>'+esc(p.copy.raw)+'</pre>':empty('Copie non délivrée. L’original reste hors de l’espace d’analyse.'))+list
 }

 function phaseLabel(d) {
  const tones = {
   'Déposé en retard': 'bad',
   'Transmis': 'ok',
   'Dépassé': 'bad',
   'Urgent': 'warn',
   'Sans retard indu': 'warn',
   'À traiter': 'info'
  };
  return tag(d.state, tones[d.state] || 'neutral');
 }
 function clockCard(d) {
  const transmission = L.sent[d.id];
  const percent = d.due == null || d.start == null ? null :
   Math.min(100, Math.max(0, ((d.at ?? L.now) - d.start) * 100 / (d.due - d.start)));
  const content = facts([
   ['Prise de connaissance ou dépôt', date(d.start)],
   ['Échéance', d.due == null ? 'Voir le régime applicable' : date(d.due)],
   ['Marge', d.remaining == null ? '—' : duration(d.remaining)],
   ['Destinataire', d.to]
  ]);
  return `<article class="ic-clockcard">
   <div class="ic-cardhead"><h4>${esc(d.label)}</h4>${phaseLabel(d)}</div>
   ${percent == null ? '' : bar(percent, 100, 'Part du délai écoulée')}
   ${content}
   <div class="ic-tools">${transmission ? link('Reçu ' + transmission.ref, 'avis/' + d.id) :
    steps.includes(d.id) ? link('Préparer la transmission', 'decisions/' + d.id) : ''}
   ${d.id === 'detail' && !transmission && L.sent.early ? link('Voir le dépôt initial', 'avis/early') : ''}
   </div>
  </article>`;
 }
 function notificationDetail(id) {
  const r = L.sent[id];
  const deadline = IR.deadlines(L).find(item => item.id === id);
  if (!r && !deadline) return '';
  const label = deadline?.label || rule(id).title;
  if (!r) {
   return panel(label,
    hint('Aucun reçu. Vérifie le périmètre et prépare la transmission depuis le registre des arbitrages.') +
    clockCard(deadline), link('Toutes les notifications', 'avis'));
  }
  return panel(label + ' · ' + r.ref,
   facts([
    ['Canal', r.recipient],
    ['Heure de simulation', date(r.at)],
    ['Limite applicable au dépôt', date(r.deadline)],
    ['Situation', deadline?.state || 'Transmis']
   ]) + '<blockquote class="ic-message">' + esc(r.body) + '</blockquote>' +
   hint('Accusé interne à la simulation. Le texte en lecture seule conserve la version déposée.'),
   link('Toutes les notifications', 'avis'));
 }
 function notices() {
  const deadlines = IR.deadlines(L);
  const due = deadlines.filter(d => d.at == null && d.due != null).sort((a, b) => a.due - b.due);
  const history = Object.entries(L.sent).sort((a, b) => b[1].at - a[1].at);
  const internal = ['board', 'press'].filter(id => steps.includes(id));
  const banner = !deadlines.length
   ? hint('Aucune horloge réglementaire initialisée dans ce dossier. Le pilote et le DPO qualifient les obligations applicables.')
   : panel('Repères de qualification', facts([
      ['Connaissance d’un incident important', date(15)],
      ['Connaissance de la violation', date(40)],
      ['Rapport final', 'Un mois calendaire après la notification détaillée'],
      ['Information des personnes à risque élevé', 'Sans retard indu']
     ]) + hint('Ces horloges sont propres au scénario. Dans un incident réel, le juridique confirme le régime et le destinataire compétent.'),
     due.length ? phaseLabel(due[0]) : '');
  return notificationDetail(key) + banner +
   (deadlines.length ? panel('Calendrier des transmissions',
    '<div class="ic-clocks">' + deadlines.map(clockCard).join('') + '</div>') : '') +
   (internal.length ? panel('Points direction et presse',
    '<div class="ic-contacts">' + internal.map(id => '<article><h4>' + esc(rule(id).title) +
     '</h4><p>' + esc(rule(id).fact) + '</p>' + actions(stepLink(id),
      L.sent[id] ? link('Lire la version déposée', 'avis/' + id) : '') + '</article>').join('') + '</div>') : '') +
   panel('Accusés de réception', table('receipts',
    ['Référence', 'Dépôt UTC', 'Destinataire', 'Échéance UTC'],
    history, ([id, r]) => [link(r.ref, 'avis/' + id), esc(date(r.at)), esc(r.recipient), esc(date(r.deadline))],
    'Aucune transmission déposée pour cette sélection.')) +
   panel('Horloge de l’exercice',
    facts([['Instant courant', date(L.now)]]) +
    form('advance', input('minutes', 'Avancer de combien de minutes ?', '15', 15, 'number',
     'min="1" max="86400"') + hint('Cette action fait évoluer toutes les échéances et ne peut pas être annulée.'),
    'Examiner le changement'));
 }
 const checksOf = id => state.checks[id] || {};
 function checklist(id, readOnly = false) {
  const steps = procedures[id].checklist;
  return '<ul class="ic-checklist">' + steps.map(({label, stage}, i) =>
   '<li><label><input type="checkbox" data-check="' + id + '/' + i + '" ' +
   (checksOf(id)[i] ? 'checked ' : '') + (readOnly ? 'disabled ' : '') + '>' +
   '<span><small>' + esc(stage) + '</small>' + esc(label) + '</span></label></li>'
  ).join('') + '</ul>';
 }
 function rotateOptions(values, id, offset) {
  const pivot = ([...id].reduce((n, c) => n + c.charCodeAt(0), offset)) % values.length;
  return values.slice(pivot).concat(values.slice(0, pivot));
 }
 function decisionForm(id) {
  const r = rule(id);
  const f = forms[id];
  const procedure = procedures[id];
  const stored = state.drafts[id] || {};
  const decisions = rotateOptions([r.decision, ...r.reject.map(x => x.value)], id, 0);
  const targets = rotateOptions([r.checks.target, procedure.alternatives.scope, 'Périmètre à confirmer'], id, 1);
  const controls = rotateOptions([r.checks.control, procedure.alternatives.control, 'Aucun contrôle prévu'], id, 2);
  const notification = Object.hasOwn(IR.messages, id);
  return form('decision',
   select('decision', f.question, decisions, stored.decision, 'Choisir une mesure') +
   select('target', f.scopeLabel, targets, stored.target, 'Choisir le périmètre') +
   select('control', f.validationLabel, controls, stored.control, 'Choisir le contrôle') +
   area('comment', notification ? 'Complément au message simulé et motif du retard, le cas échéant' :
    'Motif de la décision et limite à transmettre', stored.comment, false),
   notification ? 'Relire avant transmission' : 'Examiner la décision');
 }
 function decisionRecord(id) {
  const r = rule(id);
  const saved = L.records[id];
  const entry = L.ev.find(e => e.type === 'Décision' && e.subject === r.title);
  return panel('Arbitrage validé',
    facts([
     ['Heure', date(saved.at)],
     ['Responsable', r.owner],
     ['Mesure', saved.decision],
     ['Cible', saved.target],
     ['Vérification', saved.control]
    ]) + '<p class="ic-reason">' + esc(saved.comment) + '</p>' +
    '<p class="ic-outcome">' + esc(r.result) + '</p>' +
    hint(forms[id].review) +
    actions(entry ? link('Écriture ' + entry.id, 'journal/' + entry.id) : '',
     L.sent[id] ? link('Reçu ' + L.sent[id].ref, 'avis/' + id) : ''));
 }
 function decisionDetail(id) {
  const r = rule(id);
  const p = procedures[id];
  const pending = r.requires.filter(x => !done(x));
  const target = Object.hasOwn(L.assets, p.asset) ? assetLink(p.asset) : mono(p.asset);
  const source = panel('Éléments d’arbitrage',
   facts([['Responsable', r.owner], ['Source du constat', r.source]]) +
    '<blockquote class="ic-observation">' + esc(r.fact) + '</blockquote>' +
    actions(target, link('Examiner la chronologie', 'temps'), link('Fiche de procédure', 'guide/' + id)),
   status(id));
  const prerequisites = r.requires.length
   ? '<ul class="ic-deps">' + r.requires.map(x => '<li>' + stepLink(x) + status(x) + '</li>').join('') + '</ul>'
   : empty('Aucune décision préalable requise.');
  return '<div class="ic-detailhead"><div><p>' + esc(scenario.phase) + '</p><h2>' + esc(r.title) +
   '</h2></div>' + link('Tous les arbitrages', 'decisions') + '</div>' +
   group(source, panel('Prérequis', prerequisites)) +
   (done(id) ? decisionRecord(id) : pending.length ?
    hint('La mesure reste bloquée tant que les prérequis affichés sont ouverts.', 'warn') :
    panel('Proposer une mesure', decisionForm(id))) +
   panel('Liste de vérification personnelle', checklist(id) +
    hint('Ces cases servent de mémo. La mesure, son périmètre et le contrôle déterminent la validation.'));
 }
 function decisions() {
  if (steps.includes(key)) return decisionDetail(key);
  const rows = steps.map(id => ({ id, ...rule(id) }));
  return panel('Décisions du dossier', table('decisions',
    ['Arbitrage', 'Responsable', 'Source', 'Préconditions', 'État'],
    rows, r => [stepLink(r.id), esc(r.owner), esc(r.source),
     esc(r.requires.map(x => rule(x).title).join(', ') || '—'), status(r.id)]),
    tag(accepted().length + ' / ' + steps.length, 'info')) +
   panel('Enchaînement des décisions', roadmap());
 }
 function healthCard(label, ok, description) {
  return '<article class="ic-healthcard"><div class="ic-cardhead"><h4>' +
   esc(label) + '</h4>' + tag(ok ? 'Oui' : 'Non', ok ? 'ok' : 'warn') +
   '</div><p>' + esc(description) + '</p></article>';
 }
 function service() {
  const s = L.service;
  const web = L.assets.web01;
  const post = L.assets.poste01;
  const current = IR.status(L);
  const controls = [
   ['Validation aux portes', current.gates, 'Disponibilité du service de contrôle des billets.'],
   ['Sortie d’export', current.outgoing, 'Accès sortant possible par la session courante.'],
   ['Agent de gestion', current.management, 'Canal indépendant de l’accès utilisateur à poste01.'],
   ['Quarantaine de poste01', current.quarantine, 'Isolement logique de l’actif avec maintien de l’alimentation.'],
   ['Session d’export active', L.account.sessions, 'Les sessions existantes ont leur propre cycle de révocation.'],
   ['Recette complète', current.restored, 'Correction de la cause, restauration réconciliée et tests applicatifs.']
  ];
  return panel('Chaîne de service', facts([
   ['Mode courant', s.mode],
   ['File locale', s.queue],
   ['Génération web01', web.generation],
   ['Dernier état web01', web.health],
   ['Écart à réconcilier', s.gap == null ? 'Non évalué' : s.gap + ' transactions dans le scénario'],
   ['État de poste01', post.network]
  ]) + '<div class="ic-health">' + controls.map(row => healthCard(...row)).join('') + '</div>') +
   group(panel('Accès et reconstruction', facts([
    ['Compte svc-export', L.account.enabled ? 'Actif' : 'Suspendu'],
    ['Nouvelle version de secret', L.account.version ?? '—'],
    ['Autorisation corrigée', s.least ? 'Oui' : 'Non évaluée'],
    ['Image contrôlée', s.patched ? 'Oui' : 'Non évaluée']
   ]) + actions(assetLink('web01'), assetLink('poste01'))),
   panel('Recette métier', facts([
    ['Export témoin refusé', web.test.denied ? 'Observé' : 'À contrôler'],
    ['Billet témoin validé', web.test.ticket ? 'Observé' : 'À contrôler'],
    ['Double validation refusée', web.test.unique ? 'Observé' : 'À contrôler'],
    ['Journal central contrôlé', web.test.audit ? 'Observé' : 'À contrôler']
   ]) + actions(...steps.filter(id => ['observe', 'positive', 'test', 'release', 'clearance'].includes(id)).map(stepLink)))) +
   panel('Contrôles corrélés', stream(L.ev.filter(e => ['Mesure', 'Contrôle'].includes(e.type)).slice(-8).reverse()),
    link('Chronologie', 'temps'));
 }
 function handoverText() {
  const pending = steps.filter(id => !done(id));
  const tasks = L.tasks.filter(t => t.closed == null);
  const obligations = IR.deadlines(L).filter(d => d.at == null);
  const lines = [
   'AURORA · RELÈVE DE CELLULE',
   scenario.name + ' · ' + date(L.now),
   '',
   'SITUATION',
   scenario.brief,
   'Service : ' + L.service.mode + ' · file : ' + L.service.queue,
   '',
   'DÉCISIONS À REPRENDRE',
   ...pending.map(id => rule(id).title + ' · ' + rule(id).owner),
   ...(pending.length ? [] : ['Tous les arbitrages du scénario ont été instruits.']),
   '',
   'PROCHAINES ACTIONS',
   ...tasks.map(t => t.id + ' · ' + t.owner + ' · ' + date(t.due) + ' · ' + t.text),
   ...(tasks.length ? [] : ['Aucune action ouverte.']),
   '',
   'HORLOGES ACTIVES',
   ...obligations.map(d => d.label + ' · ' + d.state + ' · ' + date(d.due)),
   ...(obligations.length ? [] : ['Aucune horloge ouverte.']),
   '',
   'RÉFÉRENCES DE PREUVE',
   ...L.pieces.map(p => p.id + ' · ' + p.host + ' · ' + p.holder),
   ...(L.pieces.length ? [] : ['Aucune pièce référencée.'])
  ];
  return lines.join('\n');
 }
 function handover() {
  const latest = L.ev.filter(e => e.type === 'Relève').slice(-2).reverse();
  const openActions = L.tasks.filter(t => t.closed == null);
  return panel('Transmission de garde', '<pre class="ic-handover" tabindex="0">' +
   esc(handoverText()) + '</pre>', btn('Examiner une copie', 'previewHandover')) +
   group(panel('Signatures récentes', stream(latest), link('Main courante', 'journal')),
    panel('Actions conservées', openActions.length ? '<ul class="ic-handofflist">' +
     openActions.map(t => '<li>' + link(t.id + ' · ' + t.owner, 'actions/' + t.id) +
     '<p>' + esc(t.text) + '</p><time>' + esc(date(t.due)) + '</time></li>').join('') +
     '</ul>' : empty('Aucun engagement ouvert.'), link('Suivi des actions', 'actions')));
 }
 function guide() {
  if (steps.includes(key)) {
   const r = rule(key);
   const p = procedures[key];
   return panel(r.title,
    facts([['Mandat', scenario.phase], ['Pilote de l’action', r.owner], ['Source à examiner', r.source]]) +
     '<p>' + esc(forms[key].question) + '</p>' + checklist(key) +
     hint(done(key) ? forms[key].review : 'Vérifie les dépendances avant l’arbitrage et conserve une référence traçable.') +
     actions(stepLink(key), Object.hasOwn(L.assets, p.asset) ? assetLink(p.asset) : ''),
    link('Bibliothèque', 'guide'));
  }
  return panel('Fiches de garde', '<div class="ic-guides">' + steps.map(id =>
   '<article><div class="ic-cardhead"><h4>' + esc(rule(id).title) + '</h4>' + status(id) +
   '</div><p>' + esc(forms[id].question) + '</p>' + link('Ouvrir la fiche', 'guide/' + id) +
   '</article>').join('') + '</div>') +
   panel('Conventions du poste de commandement', facts([
    ['Fuseau des vues', 'UTC'],
    ['Référence d’écriture', 'J suivi d’un numéro'],
    ['Référence d’engagement', 'A suivi d’un numéro'],
    ['Référence de pièce', 'P suivi d’un numéro'],
    ['Reçu simulé', 'Préfixe AR']
   ]) + actions(link('Voir les sources', 'actifs'), link('Voir les horloges', 'avis')));
 }
 const views = {
  accueil: nowPanel,
  decisions,
  journal,
  temps: timeline,
  actions: tasks,
  actifs: inventory,
  indices: indicators,
  coffre: vault,
  avis: notices,
  service,
  releve: handover,
  guide
 };
 // Cadre inspiré de DFIR-IRIS : barre haute du dossier, navigation latérale groupée, fil d'Ariane.
 const caseNav = ['accueil', 'journal', 'actifs', 'indices', 'temps', 'actions', 'coffre'];
 const cellNav = ['decisions', 'avis', 'service', 'releve', 'guide'];
 const caseRef = '#17 · IR-1208/' + L.n;
 function counter(id) {
  const n = id === 'decisions' ? steps.filter(ready).length : id === 'actions' ? L.tasks.filter(t => t.closed == null).length :
   id === 'coffre' ? L.pieces.length : 0;
  return n ? '<span class="ic-count-badge" aria-label="' + n + ' en cours">' + n + '</span>' : '';
 }
 function navHTML() {
  const item = id => '<button type="button" class="ic-navitem" data-do="go" data-value="' + id + '"' +
   (section === id ? ' aria-current="page"' : '') + '>' + icon(id) +
   '<span>' + esc(pages[id][0]) + '</span>' + counter(id) + '</button>';
  return '<nav class="ic-nav" aria-label="Navigation du dossier">' +
   '<p class="ic-navgroup">Dossier ' + esc(caseRef) + '</p>' + caseNav.map(item).join('') +
   '<p class="ic-navgroup">Cellule de crise</p>' + cellNav.map(item).join('') + '</nav>';
 }
 function shell() {
  const next = IR.deadlines(L).filter(d => d.at == null && d.due != null).sort((a, b) => a.due - b.due)[0];
  const urgency = next?.remaining < 0 ? tag('Délai dépassé', 'bad') : next?.remaining < 180 ?
   tag('Dépôt urgent', 'warn') : '';
  const crumb = '<ol class="ic-crumbs" aria-label="Fil d’Ariane"><li>Dossiers</li><li>' + esc(caseRef) + '</li><li>' +
   (key ? link(pages[section][0], section) + '</li><li aria-current="page">' + esc(key) : '<span aria-current="page">' + esc(pages[section][0]) + '</span>') + '</li></ol>';
  return '<header class="ic-command">' +
   '<div class="ic-identity"><span class="ic-brand">IRIS</span><span class="ic-brandsub">Gestion des incidents</span></div>' +
   '<div class="ic-casepick"><small>Dossier ' + esc(caseRef) + '</small><strong>' + esc(scenario.name) + '</strong></div>' +
   '<div class="ic-commandmeta">' + urgency +
    '<time title="Heure du dossier (UTC)">' + esc(date(L.now)) + '</time>' +
    btn('Avancer l’horloge', 'go', 'avis', 'quiet') +
   '</div></header><div class="ic-body">' + navHTML() +
   '<main class="ic-main" aria-label="' + esc(pages[section][1]) + '">' +
    '<div class="ic-pagehead">' + crumb + '<div class="ic-titlerow"><h2 tabindex="-1" class="ic-pagetitle">' + esc(pages[section][1]) +
    '</h2><div class="ic-casetags">' + tag('Ouvert', 'info') + tag('Client : Aurora') + tag(scenario.phase) + '</div></div></div>' +
    '<div class="ic-result" role="status" aria-live="polite"></div>' +
    views[section]() + '</main></div>';
 }
 const root = document.createElement('div');
 root.className = 'ic-root';
 el.replaceChildren(root);
 function sayResult(text, tone = 'ok') {
  const result = root.querySelector('.ic-result');
  if (result) result.innerHTML = hint(text, tone);
 }
 function focusedField() {
  const active = document.activeElement;
  if (!active || !root.contains(active) || !active.matches('input[data-filter]')) return null;
  return { id: active.dataset.filter, start: active.selectionStart, end: active.selectionEnd };
 }
 function render(keepFilterFocus = false) {
  const focus = keepFilterFocus ? focusedField() : null;
  const viewport = root.querySelector('.ic-main');
  const top = viewport?.scrollTop || 0;
  revision = L.rev;
  root.innerHTML = shell();
  if (keepFilterFocus) root.querySelector('.ic-main').scrollTop = top;
  if (focus) {
   const field = [...root.querySelectorAll('input[data-filter]')].find(x => x.dataset.filter === focus.id);
   field?.focus({preventScroll: true});
   if (field && focus.start != null) field.setSelectionRange(focus.start, focus.end);
  }
 }
 function closeModal(restore = true) {
  if (!modal) return;
  modal.dialog.close();
  modal.dialog.remove();
  modal = null;
  if (restore && returnTo?.isConnected) returnTo.focus();
  returnTo = null;
 }
 function navigate(value, notify) {
  const normalized = String(value || 'accueil').split('/');
  section = Object.hasOwn(views, normalized[0]) ? normalized[0] : 'accueil';
  key = section === normalized[0] ? normalized[1] || '' : '';
  route = section + (key ? '/' + key : '');
  closeModal(false);
  state.route = route;
  ctx.setUrl(IR.url + route);
  render();
  if (notify) {
   root.querySelector('.ic-pagetitle')?.focus({preventScroll: true});
   ctx.changed();
  }
 }
 function dialog(title, body, accept, acceptLabel) {
  closeModal(false);
  returnTo = document.activeElement;
  const node = document.createElement('dialog');
  node.className = 'ic-dialog';
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-modal', 'true');
  node.setAttribute('aria-labelledby', 'ic-dialog-title');
  node.innerHTML = '<header class="ic-dialoghead"><h3 id="ic-dialog-title">' + esc(title) + '</h3>' +
   '<button type="button" class="ic-btn ic-quiet" data-do="dismiss" aria-label="Fermer">×</button></header>' +
   '<div class="ic-dialogbody">' + body + '<div class="ic-dialogerror" role="status" aria-live="polite"></div></div>' +
   '<footer class="ic-tools">' + btn(accept ? 'Revenir' : 'Fermer', 'dismiss') +
   (accept ? btn(acceptLabel, 'confirm', '', 'primary') : '') + '</footer>';
  root.appendChild(node);
  modal = { dialog: node, accept };
  node.addEventListener('cancel', event => { event.preventDefault(); closeModal(); });
  node.showModal();
 }
 function updated(message, repaint = true) {
  if (repaint) render(true);
  if (message) sayResult(message);
  ctx.changed();
 }
 function buttonAction(action, value) {
  switch (action) {
   case 'go':
    navigate(value, true);
    break;
   case 'sort': {
    const [id, index] = value.split('/');
    const previous = state.sort[id];
    state.sort[id] = { index: Number(index), sign: previous?.index === Number(index) ? -previous.sign : 1 };
    updated(null);
    [...root.querySelectorAll('button[data-do="sort"]')].find(b => b.dataset.value === value)?.focus();
    break;
   }
   case 'resetRange':
    delete state.range;
    updated('Sélection réinitialisée.');
    break;
   case 'inspect':
    IR.inspect(L, key, value);
    updated('Relevé inscrit au dossier.');
    break;
   case 'dismiss':
    closeModal();
    break;
   case 'confirm': {
    const message = modal?.accept?.();
    closeModal();
    updated(message);
    break;
   }
   case 'previewHandover':
    dialog('Dossier de relève', '<p>Sélectionne les références utiles pour la prochaine garde.</p><pre tabindex="0">' +
     esc(handoverText()) + '</pre>');
    break;
  }
 }
 function decisionPreview(fields) {
  const id = key;
  const r = rule(id);
  if (fields.decision !== r.decision) {
   const wrong = r.reject.find(x => x.value === fields.decision);
   throw Error('Mesure à revoir. ' + (wrong ? wrong.reason + '. ' : '') + r.explanation);
  }
  if (fields.target !== r.checks.target) throw Error(forms[id].errors.scope);
  if (fields.control !== r.checks.control) throw Error(forms[id].errors.control);
  const notification = IR.messages[id];
  const deadline = IR.deadlines(L).find(d => d.id === id);
  const body = facts([
   ['Mesure', fields.decision],
   ['Périmètre', fields.target],
   ['Contrôle', fields.control]
  ]) +
   (deadline ? facts([['Destinataire', deadline.to], ['Limite', date(deadline.due)]]) : '') +
   (notification ? '<blockquote class="ic-message">' + esc(notification) + '</blockquote>' : '') +
   (fields.comment ? '<p class="ic-reason">' + esc(fields.comment) + '</p>' : '') +
   (deadline?.remaining < 0 ? hint('Le dépôt est en retard. Un motif circonstancié doit figurer dans le complément.', 'warn') : '');
  dialog(notification ? 'Vérifier le dépôt simulé' : 'Confirmer l’arbitrage', body, () => {
   const result = IR.decide(L, id, fields.decision, fields.target, fields.control, fields.comment);
   delete state.drafts[id];
   return 'Décision enregistrée. ' + result;
  }, notification ? 'Enregistrer la transmission' : 'Valider la mesure');
 }
 function submitted(formName, fields) {
  switch (formName) {
   case 'note': {
    const e = IR.note(L, fields.type, fields.subject, fields.detail, fields.author, L.now - Number(fields.age));
    delete state.note;
    navigate('journal/' + e.id, true);
    sayResult('Écriture ' + e.id + ' consignée.');
    return;
   }
   case 'schedule': {
    const t = IR.schedule(L, fields.owner, fields.text, Number(fields.delay));
    navigate('actions/' + t.id, true);
    sayResult('Engagement ' + t.id + ' planifié.');
    return;
   }
   case 'finish':
    IR.finish(L, key, fields.proof);
    updated('Engagement soldé avec sa référence de contrôle.');
    return;
   case 'range':
    state.range = { ...fields, after: Number(fields.minutes) ? L.now - Number(fields.minutes) : null };
    updated('Fenêtre appliquée.');
    return;
   case 'ioc': {
    const i = IR.registerIOC(L, fields.type, fields.value, fields.host, fields.source);
    navigate('indices/' + i.id, true);
    sayResult('Indicateur ' + i.id + ' enregistré.');
    return;
   }
   case 'verdict':
    IR.classify(L, key, fields.verdict, fields.comment);
    updated('Qualification mise à jour.');
    return;
   case 'decision':
    decisionPreview(fields);
    return;
   case 'advance': {
    const minutes = Number(fields.minutes);
    dialog('Avancer l’horloge', facts([['Avant', date(L.now)], ['Après', date(L.now + minutes)]]) +
     hint('Les événements et délais du dossier évolueront avec l’horloge.'), () => {
      IR.advance(L, minutes);
      return 'Horloge avancée.';
     }, 'Avancer');
   }
  }
 }
 function errorMessage(error) {
  if (modal) modal.dialog.querySelector('.ic-dialogerror').innerHTML = hint(error.message, 'bad');
  else sayResult(error.message, 'bad');
 }
 function onClick(event) {
  const b = event.target.closest('button[data-do]');
  if (!b || !root.contains(b)) return;
  try { buttonAction(b.dataset.do, b.dataset.value); }
  catch (error) { errorMessage(error); }
 }
 function onSubmit(event) {
  const f = event.target;
  if (!f.dataset.form) return;
  event.preventDefault();
  try { submitted(f.dataset.form, Object.fromEntries(new FormData(f))); }
  catch (error) { errorMessage(error); }
 }
 function onInput(event) {
  const field = event.target;
  if (field.dataset.filter) {
   state.filters[field.dataset.filter] = field.value;
   updated(null);
   return;
  }
  if (field.dataset.check) {
   const [id, index] = field.dataset.check.split('/');
   (state.checks[id] ||= {})[index] = field.checked;
   ctx.changed();
   return;
  }
  if (field.form?.dataset.form === 'decision') {
   (state.drafts[key] ||= {})[field.name] = field.value;
   ctx.changed();
  } else if (field.form?.dataset.form === 'note') {
   (state.note ||= {})[field.name] = field.value;
   ctx.changed();
  }
 }
 root.addEventListener('click', onClick);
 root.addEventListener('submit', onSubmit);
 root.addEventListener('input', onInput);
 navigate(state.route, false);
 // Le poste Bastion écrit dans le même dossier. Un brouillon garde le focus
 // et le rafraîchissement reprend lorsqu’on quitte son champ.
 const refresh = G.setInterval(() => {
  if (L.rev !== revision && !modal && !root.matches(':focus-within')) render(true);
 }, 400);
 function onBlur(event) {
  if (L.rev !== revision && !modal && !root.contains(event.relatedTarget)) render(true);
 }
 root.addEventListener('focusout', onBlur);
 return {
  go(path) { navigate(path, false); },
  destroy() {
   G.clearInterval(refresh);
   closeModal(false);
   root.removeEventListener('click', onClick);
   root.removeEventListener('submit', onSubmit);
   root.removeEventListener('input', onInput);
   root.removeEventListener('focusout', onBlur);
   root.remove();
  }
 };
}
IR.mount=mount;
})(typeof window !== 'undefined' ? window : globalThis);
