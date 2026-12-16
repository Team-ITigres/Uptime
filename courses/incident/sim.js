(function (G) {
    'use strict';
    const IR = (G.IRX = {});
    const scenarios = [
        {
            slug: 'prepare',
            name: 'Préparer la relève',
            brief: 'Karim te confie le téléphone d’astreinte avant la mise en vente des abonnements. Le dernier exercice a échoué dès la première minute, car le numéro du suppléant était dans la messagerie inaccessible.',
            phase: 'Préparation',
            steps: ['roster', 'channel', 'mandate', 'cert', 'policy', 'exercise'],
        },
        {
            slug: 'detect',
            name: 'Deux signaux à recouper',
            brief: 'Léa reçoit un appel de Thomas. Une extraction semble partie pendant une période de gel. Une alerte isolée sur mon01 brouille la lecture. Détermine le périmètre sans accuser un collègue.',
            phase: 'Qualification',
            steps: ['clock', 'source', 'scope', 'ioc', 'noise', 'declare'],
        },
        {
            slug: 'triage',
            name: 'Les ventes ouvrent dans une heure',
            brief: 'La direction veut connaître le coût d’une pause. Le flux T42 est encore actif et le lot contient des coordonnées de clients. Les guichets peuvent fonctionner sur une copie de contrôle.',
            phase: 'Pilotage',
            steps: ['impact', 'urgency', 'priority', 'roles', 'fallback', 'review'],
        },
        {
            slug: 'proof',
            name: 'Le cahier des scellés',
            brief: 'Le flux est suspendu en amont. L’équipe dispose d’un créneau de collecte autorisé sur web01. Les journaux du frontal vont tourner et la mémoire changera au redémarrage.',
            phase: 'Conservation',
            steps: ['warrant', 'volatile', 'logs', 'seal', 'handoff', 'workcopy'],
        },
        {
            slug: 'contain',
            name: 'Interrompre le transfert',
            brief: 'T42 reprend par une session encore valide. Le canal EDR de poste01 répond. Le frontal web01 supporte aussi le contrôle des billets. Agis sur les accès et mesure le résultat.',
            phase: 'Confinement',
            steps: ['isolate', 'segment', 'disable', 'revoke', 'observe', 'positive'],
        },
        {
            slug: 'notify',
            name: 'Trois horloges et une voix',
            brief: 'Pour cet exercice, le juridique confirme le périmètre NIS2 et un incident important connu à 08 h 15 UTC. À 08 h 40 UTC, le DPO confirme une violation à risque élevé pour les personnes. Aurora est responsable du traitement et la CNIL est compétente.',
            phase: 'Notifications',
            steps: ['board', 'early', 'privacy', 'people', 'detail', 'press'],
        },
        {
            slug: 'recover',
            name: 'Réouvrir par paliers',
            brief: 'Le diagnostic montre une autorisation trop large pour le lot et un secret exposé. Les preuves sont au coffre, les accès suspendus. Karim attend une recette avant de signer la reprise.',
            phase: 'Reconstruction',
            steps: ['root', 'rotate', 'image', 'restore', 'test', 'release'],
        },
        {
            slug: 'boss',
            name: 'Boss · La relève du soir',
            brief: 'Une seconde file de traitement apparaît sur poste01 pendant la relève. L’ancienne cellule a déjà notifié le CSIRT et la CNIL. Reprends le pilotage, protège les pièces et termine le dossier avec le métier.',
            phase: 'Clôture',
            steps: ['reopen', 'barrier', 'archive', 'clearance', 'final', 'retro'],
        },
    ];
    const rules = {
        roster: {
            title: 'Astreinte',
            owner: 'Léa',
            source: 'Annuaire de garde',
            fact: 'Quentin absent pendant le test, Léa a décroché au second appel.',
            requires: [],
            result: 'Relais joignable',
            decision: 'Léa après dix minutes par téléphone testé',
            checks: {
                target: 'Rappel téléphonique',
                control: '10 minutes',
            },
            reject: [
                {
                    value: 'Le groupe de messagerie sans accusé',
                    reason: 'Courriel collectif',
                },
                {
                    value: 'Le standard de la boutique le lendemain',
                    reason: '24 heures',
                },
            ],
            explanation:
                'Un tableau de noms ne garantit aucune réponse. La bascule doit être minutée et le suppléant doit pouvoir accepter explicitement la garde.',
        },
        channel: {
            title: 'Canal de secours',
            owner: 'Karim',
            source: 'Plan de continuité',
            fact: 'La connexion au salon ordinaire dépend du tenant Entra de production.',
            requires: [],
            result: 'Salon de repli ouvert',
            decision: 'Salon indépendant avec rappel des participants',
            checks: {
                target: 'Identité indépendante',
                control: 'Rappel individuel',
            },
            reject: [
                {
                    value: 'Salon habituel avec lien public',
                    reason: 'SSO habituel',
                },
                {
                    value: 'Même authentification dans un second navigateur',
                    reason: 'Invitation anonyme',
                },
            ],
            explanation:
                'Un second outil adossé au même fournisseur d’identité hérite de sa panne et peut accueillir un intrus. Vérifie les personnes par un autre moyen avant de parler.',
        },
        mandate: {
            title: 'Délégation',
            owner: 'Karim',
            source: 'Délégation DSI',
            fact: 'Karim signe une délégation limitée au lot d’export, revue à quinze minutes.',
            requires: [],
            result: 'Pouvoir de coupure borné',
            decision: 'Pilote délégué dans la limite écrite de quinze minutes',
            checks: {
                target: 'Lot d’export',
                control: '15 minutes',
            },
            reject: [
                {
                    value: 'Tout technicien sans prévenir le métier',
                    reason: 'Réseau complet',
                },
                {
                    value: 'Personne avant le comité mensuel',
                    reason: 'Durée indéfinie',
                },
            ],
            explanation:
                'Une délégation borne le dommage acceptable et impose une réévaluation. Sans elle, chacun attend ou coupe un service dont il ignore les dépendances.',
        },
        cert: {
            title: 'Appui national',
            owner: 'Sofiane',
            source: 'Annuaire institutionnel',
            fact: 'La fiche de contact institutionnelle a été vérifiée depuis un poste sain.',
            requires: [],
            result: 'Circuit CERT-FR vérifié',
            decision:
                'Fiche officielle CERT-FR et procédure de signalement vérifiées',
            checks: {
                target: 'cert.cyber.gouv.fr/contact/',
                control: 'Canal convenu',
            },
            reject: [
                {
                    value: 'Adresse reçue dans le message suspect',
                    reason: 'Lien du signalement entrant',
                },
                {
                    value: 'Liste publique de diffusion avec les pièces brutes',
                    reason: 'Pièces en clair',
                },
            ],
            explanation:
                'Le CERT-FR de l’ANSSI possède un périmètre et des modalités de contact. Vérifie le canal sur une source indépendante et conviens du transfert sécurisé des pièces.',
        },
        policy: {
            title: 'Assurance',
            owner: 'Karim',
            source: 'Police cyber Aurora',
            fact: 'La police Aurora impose un prestataire agréé pour les dépenses remboursables.',
            requires: [],
            result: 'Conditions de garantie relevées',
            decision: 'Vérifier garantie, délai et accord préalable du contrat',
            checks: {
                target: 'Prestataire agréé',
                control: 'Accord avant frais',
            },
            reject: [
                {
                    value: 'Signer immédiatement au nom de l’assureur',
                    reason: 'Prestataire imposé par un tiers inconnu',
                },
                {
                    value: 'Attendre le chiffrage définitif des pertes',
                    reason: 'Accord après paiement',
                },
            ],
            explanation:
                'Le contrat fictif exige une déclaration rapide et un accord pour les frais externes. Le courtier ne dirige pas le confinement et son accusé ne remplace aucune notification légale.',
        },
        exercise: {
            title: 'Exercice',
            owner: 'Hugo',
            source: 'Compte rendu de répétition',
            fact: 'Le dernier test a mesuré vingt-sept minutes avant le premier point fiable.',
            requires: ['roster', 'channel', 'mandate', 'cert', 'policy'],
            result: 'Exercice mesuré',
            decision: 'Simuler la perte du SSO et mesurer le premier point',
            checks: {
                target: 'Perte du SSO',
                control: 'Délai du premier point',
            },
            reject: [
                {
                    value: 'Faire relire la procédure par son auteur seul',
                    reason: 'Lecture silencieuse',
                },
                {
                    value: 'Envoyer le calendrier du prochain exercice',
                    reason: 'Nombre de pages',
                },
            ],
            explanation:
                'Un exercice sur table révèle les dépendances entre personnes. Une mesure et une action attribuée permettent de rejouer le scénario après correction.',
        },
        clock: {
            title: 'Horodatage',
            owner: 'Quentin',
            source: 'Horloge du frontal',
            fact: 'Le portail affiche 09 h 07 CET. Le capteur fournit 08:07:00Z.',
            requires: [],
            result: 'Décalage documenté',
            decision: 'Conserver les originaux et corréler à 08 h 07 UTC',
            checks: {
                target: 'UTC',
                control: 'Original conservé',
            },
            reject: [
                {
                    value: 'Ajouter deux heures en toute saison',
                    reason: 'Heure locale sans zone',
                },
                {
                    value: 'Réécrire les horloges avant la copie',
                    reason: 'Original réécrit',
                },
            ],
            explanation:
                'Paris est à UTC+1 en décembre. Confonds le fuseau et la dérive, et tu attribueras la mauvaise session à la requête. Note aussi le délai de remontée.',
        },
        source: {
            title: 'Fiabilité',
            owner: 'Sofiane',
            source: 'Collecteur central',
            fact: 'Le proxy et le service d’export ont chacun journalisé la transaction T42.',
            requires: ['clock'],
            result: 'Deux sources concordantes',
            decision: 'Événement applicatif et journal indépendant du frontal',
            checks: {
                target: 'Journal applicatif',
                control: 'Proxy',
            },
            reject: [
                {
                    value: 'Deux captures du même tableau',
                    reason: 'Copie écran',
                },
                {
                    value: 'Volume de messages sur la discussion interne',
                    reason: 'Copie de la même alerte',
                },
            ],
            explanation:
                'Deux copies d’une même alerte gardent les mêmes angles morts. Un frontal et une application apportent des perspectives distinctes si leurs horloges et identifiants concordent.',
        },
        scope: {
            title: 'Périmètre',
            owner: 'Quentin',
            source: 'Inventaire des agents',
            fact: 'La télémétrie de poste01 et le journal de web01 mentionnent T42.',
            requires: ['source'],
            result: 'Deux actifs sous examen',
            decision: 'poste01 et web01 reliés par T42',
            checks: {
                target: 'poste01',
                control: 'web01',
            },
            reject: [
                {
                    value: 'Tous les postes qui utilisent le même résolveur',
                    reason: 'mon01',
                },
                {
                    value: 'Uniquement mon01 qui a envoyé le courriel',
                    reason: 'SRV-AD01',
                },
            ],
            explanation:
                'Un identifiant de transaction donne un lien testable entre un poste et un service. L’émetteur d’une notification ou une infrastructure mutualisée ne sont pas forcément compromis.',
        },
        ioc: {
            title: 'Indicateur',
            owner: 'Quentin',
            source: 'Journal fw01',
            fact: 'Le proxy voit 192.0.2.44 pendant T42. La plage est fictive, réservée à la documentation.',
            requires: ['source'],
            result: 'IOC contextualisé',
            decision: 'Indice contextualisé par T42 et sa fenêtre horaire',
            checks: {
                target: '192.0.2.44',
                control: 'T42',
            },
            reject: [
                {
                    value: 'Attribution certaine à un groupe nommé',
                    reason: 'Adresse du résolveur',
                },
                {
                    value: 'Motif suffisant pour couper tout le fournisseur',
                    reason: 'Toutes les transactions',
                },
            ],
            explanation:
                'Un indicateur de compromission ou IOC peut être partagé ou réaffecté. Conserve sa source, sa période de pertinence et le niveau de confiance avant une diffusion.',
        },
        noise: {
            title: 'Contre-exemple',
            owner: 'Hugo',
            source: 'Calendrier de maintenance',
            fact: 'Le ticket de métrologie couvre mon01 de 08 h 00 à 08 h 10 UTC et son test a réussi.',
            requires: [],
            result: 'Alerte expliquée',
            decision: 'Documenter la concordance avec le test planifié et surveiller',
            checks: {
                target: 'mon01',
                control: 'Fenêtre du test',
            },
            reject: [
                {
                    value: 'Déclarer le serveur compromis par association',
                    reason: 'web01',
                },
                {
                    value: 'Supprimer toutes les alertes CPU à venir',
                    reason: 'Exclusion permanente',
                },
            ],
            explanation:
                'Une explication vérifiée réduit la priorité de ce signal précis. Une exclusion globale masquerait une récurrence hors fenêtre ou sur un autre système.',
        },
        declare: {
            title: 'Qualification',
            owner: 'Karim',
            source: 'Registre des mandats',
            fact: 'Le propriétaire confirme que le lot T42 n’a été ni demandé ni autorisé.',
            requires: ['scope', 'ioc', 'noise'],
            result: 'Incident confirmé',
            decision: 'Export réussi hors mandat, confirmé par le propriétaire',
            checks: {
                target: 'Export abouti',
                control: 'Absence de mandat',
            },
            reject: [
                {
                    value: 'Simple existence de la fonctionnalité d’export',
                    reason: 'Simple tentative',
                },
                {
                    value: 'Certitude sur l’identité physique de l’auteur',
                    reason: 'Identité civile déduite',
                },
            ],
            explanation:
                'La violation de la règle métier et un événement réussi justifient une réponse. Une identité technique indique le contexte d’exécution, sans identifier nécessairement une personne.',
        },
        impact: {
            title: 'Impact',
            owner: 'Karim',
            source: 'Cartographie des données',
            fact: 'La supervision indique 100 % de disponibilité mais des données clients sortent du périmètre.',
            requires: [],
            result: 'Impact fort',
            decision: 'Confidentialité des dossiers même si les ventes répondent',
            checks: {
                target: 'Confidentialité',
                control: 'Fort',
            },
            reject: [
                {
                    value: 'Uniquement le taux de disponibilité HTTP',
                    reason: 'Disponibilité seule',
                },
                {
                    value: 'Ancienneté du poste commercial',
                    reason: 'Faible',
                },
            ],
            explanation:
                'Une réponse HTTP correcte ne dit rien des destinataires des données. Distingue confidentialité, intégrité et disponibilité avant de calculer la priorité.',
        },
        urgency: {
            title: 'Urgence',
            owner: 'Quentin',
            source: 'Compteurs du frontal',
            fact: 'Le compteur de réponses du lot T42 augmente encore entre deux relevés.',
            requires: [],
            result: 'Urgence immédiate',
            decision: 'Transfert encore actif avec dommage croissant',
            checks: {
                target: 'Flux actif',
                control: 'Immédiate',
            },
            reject: [
                {
                    value: 'Couleur du bandeau de supervision',
                    reason: 'Alerte ancienne sans activité',
                },
                {
                    value: 'Taille de la boîte de réception de Karim',
                    reason: 'Prochaine maintenance',
                },
            ],
            explanation:
                'L’urgence dépend du temps restant pour limiter le dommage. Un événement terminé peut aussi être urgent si les preuves expirent ou si un accès reste possible.',
        },
        priority: {
            title: 'Priorité',
            owner: 'Karim',
            source: 'Matrice de criticité',
            fact: 'La matrice signée par Karim place la combinaison fort et immédiat en P1.',
            requires: ['impact', 'urgency'],
            result: 'Cellule P1 activée',
            decision: 'P1 avec activation de la cellule',
            checks: {
                target: 'P1',
                control: 'Mobilisation immédiate',
            },
            reject: [
                {
                    value: 'P3 à la prochaine revue quotidienne',
                    reason: 'P4',
                },
                {
                    value: 'P4 car aucun guichet ne se plaint',
                    reason: 'Traitement différé',
                },
            ],
            explanation:
                'La matrice interne déclenche des moyens et une cadence. Elle ne préjuge ni du seuil NIS2 ni de l’évaluation des risques pour les personnes.',
        },
        roles: {
            title: 'Cellule',
            owner: 'Léa',
            source: 'Feuille de présence',
            fact: 'Karim et Léa sont disponibles sur le canal de repli. Quentin est au bastion.',
            requires: ['priority'],
            result: 'Rôles distribués',
            decision: 'Karim arbitre, Quentin intervient, Léa tient le journal',
            checks: {
                target: 'Karim pilote',
                control: 'Léa secrétaire',
            },
            reject: [
                {
                    value: 'Quentin fait tout et communique de mémoire',
                    reason: 'Prestataire pilote seul',
                },
                {
                    value: 'Le prestataire décide seul de publier',
                    reason: 'Opérateur sans secrétaire',
                },
            ],
            explanation:
                'Séparer arbitrage, exécution et écriture réduit les oublis. Un pilote peut déléguer une action tout en restant responsable du risque métier.',
        },
        fallback: {
            title: 'Continuité',
            owner: 'Sofiane',
            source: 'Plan de contrôle des accès',
            fact: 'Sofiane dispose d’une liste signée et d’un journal local des passages.',
            requires: ['roles'],
            result: 'Repli disponible',
            decision: 'Copie validée en lecture seule et rapprochement ultérieur',
            checks: {
                target: 'Liste signée',
                control: 'Rapprochement des passages',
            },
            reject: [
                {
                    value: 'Ouvrir les portes sans contrôle ni comptage',
                    reason: 'Liste non datée',
                },
                {
                    value: 'Rebrancher le lot suspect pour chaque demande',
                    reason: 'Abandon du comptage',
                },
            ],
            explanation:
                'Un mode dégradé doit garder les invariants de sécurité physique et de comptabilité. Enregistre les exceptions pour détecter les doubles utilisations au retour.',
        },
        review: {
            title: 'Point de situation',
            owner: 'Karim',
            source: 'Tableau de relève',
            fact: 'Le responsable du stade peut mesurer la file et le réseau peut compter les flux refusés.',
            requires: ['fallback'],
            result: 'Revue planifiée',
            decision: 'Dans quinze minutes avec flux résiduel et files aux portes',
            checks: {
                target: '15 minutes',
                control: 'Flux et files',
            },
            reject: [
                {
                    value: 'À la fin de l’analyse complète',
                    reason: 'Fin de journée',
                },
                {
                    value: 'Lorsque la presse demande une déclaration',
                    reason: 'Volume de courriels',
                },
            ],
            explanation:
                'Un rendez-vous court borne la délégation. Un seuil de saturation ou une nouvelle destination peut également provoquer une revue anticipée.',
        },
        warrant: {
            title: 'Mandat de collecte',
            owner: 'Karim',
            source: 'Ordre de mission',
            fact: 'Le mandat signé couvre les états volatils et les traces T42 sur web01.',
            requires: [],
            result: 'Collecte autorisée',
            decision: 'Sources utiles de web01 dans la fenêtre validée',
            checks: {
                target: 'web01',
                control: 'Fenêtre T42',
            },
            reject: [
                {
                    value: 'Toutes les messageries personnelles des salariés',
                    reason: 'Parc complet',
                },
                {
                    value: 'Uniquement une capture sans contexte',
                    reason: 'Historique illimité',
                },
            ],
            explanation:
                'Un mandat précise finalité, personnes habilitées, machines et durée. La mémoire peut contenir des secrets de tiers. Restreins l’accès dès la première copie.',
        },
        volatile: {
            title: 'État volatil',
            owner: 'Quentin',
            source: 'Agent de réponse',
            fact: 'Le serveur fonctionne encore. Le capteur permet une collecte à distance sur le canal de gestion.',
            requires: ['warrant'],
            result: 'Mémoire et connexions acquises',
            decision: 'Connexions, processus et mémoire vive',
            checks: {
                target: 'Capture volatile',
                control: 'Horodatage UTC',
            },
            reject: [
                {
                    value: 'Archive mensuelle hors ligne',
                    reason: 'Redémarrage',
                },
                {
                    value: 'Facture du prestataire de sauvegarde',
                    reason: 'Heure approximative',
                },
            ],
            explanation:
                'La RFC 3227 propose un ordre indicatif de volatilité. L’acquisition elle-même modifie le système. Documente l’outil et adapte l’ordre au risque de perte immédiate.',
        },
        logs: {
            title: 'Journaux',
            owner: 'Quentin',
            source: 'Journal du service',
            fact: 'La rotation locale est proche. Le collecteur central garde une deuxième copie.',
            requires: ['volatile'],
            result: 'Export natif acquis',
            decision: 'Export natif avec bornes, fuseau et métadonnées',
            checks: {
                target: 'Journal brut',
                control: 'Métadonnées incluses',
            },
            reject: [
                {
                    value: 'Copie des trois lignes visibles dans un courriel',
                    reason: 'Capture d’écran',
                },
                {
                    value: 'Tri directement dans le fichier original',
                    reason: 'Champs visibles seuls',
                },
            ],
            explanation:
                'Un export natif garde des champs que l’affichage masque. Consigne les filtres et les lacunes pour permettre une nouvelle interprétation de la période.',
        },
        seal: {
            title: 'Intégrité',
            owner: 'Léa',
            source: 'Manifeste de transfert',
            fact: 'Le coffre reçoit deux objets de web01 et leurs empreintes de départ.',
            requires: ['logs'],
            result: 'Deux pièces conformes',
            decision: 'Recalculer SHA-256 et comparer au manifeste protégé',
            checks: {
                target: 'SHA-256',
                control: 'Relecture au coffre',
            },
            reject: [
                {
                    value: 'Comparer uniquement les noms de fichier',
                    reason: 'Taille seule',
                },
                {
                    value: 'Réutiliser le condensat du courriel sans relire la pièce',
                    reason: 'Confiance implicite',
                },
            ],
            explanation:
                'Un condensat identique établit une continuité binaire par rapport à la référence. Il ne prouve ni la véracité du contenu initial ni l’identité du producteur.',
        },
        handoff: {
            title: 'Chaîne de garde',
            owner: 'Léa',
            source: 'Bordereau de remise',
            fact: 'Léa remet le lot contrôlé au coffre restreint sous la responsabilité du RSSI.',
            requires: ['seal'],
            result: 'Garde transférée',
            decision: 'Identifiant, parties, heure, motif et contrôle d’intégrité',
            checks: {
                target: 'Coffre RSSI',
                control: 'Reçu horodaté',
            },
            reject: [
                {
                    value: 'Seulement la taille totale du dossier',
                    reason: 'Partage général',
                },
                {
                    value: 'Une promesse de documenter plus tard',
                    reason: 'Remise anonyme',
                },
            ],
            explanation:
                'La chaîne de garde, ou chain of custody, doit expliquer chaque changement de contrôle. Une période sans dépositaire identifiable fragilise la traçabilité même si les octets concordent.',
        },
        workcopy: {
            title: 'Analyse',
            owner: 'Quentin',
            source: 'Registre des accès',
            fact: 'Le coffre permet une duplication contrôlée avec comparaison au manifeste.',
            requires: ['handoff'],
            result: 'Copie vérifiée disponible',
            decision: 'Copie de travail vérifiée avec original protégé',
            checks: {
                target: 'Copie dédiée',
                control: 'Original protégé',
            },
            reject: [
                {
                    value: 'Original en écriture pour enrichir les métadonnées',
                    reason: 'Original modifiable',
                },
                {
                    value: 'Pièce jointe diffusée à toute la cellule',
                    reason: 'Partage ouvert',
                },
            ],
            explanation:
                'L’indexation peut écrire sur le support. Séparer copie d’analyse et original facilite une contre-expertise et permet de refaire le traitement avec un autre outil.',
        },
        isolate: {
            title: 'Isolement EDR',
            owner: 'Quentin',
            source: 'Console de réponse',
            fact: 'poste01 possède un agent sain avec accusé de quarantaine disponible.',
            requires: [],
            result: 'Quarantaine confirmée',
            decision: 'Isoler le trafic métier et conserver le canal EDR',
            checks: {
                target: 'poste01',
                control: 'Gestion EDR maintenue',
            },
            reject: [
                {
                    value: 'Formater immédiatement le disque',
                    reason: 'Serveur de supervision',
                },
                {
                    value: 'Fermer uniquement la fenêtre du navigateur',
                    reason: 'Mise hors tension',
                },
            ],
            explanation:
                'La quarantaine de ce produit simulé conserve sa gestion distante. Elle réduit les communications sans éteindre la machine. Contrôle les exceptions effectives et les autres interfaces.',
        },
        segment: {
            title: 'Filtrage réseau',
            owner: 'Sofiane',
            source: 'Politique fw01',
            fact: 'Les chemins de validation et d’export sont séparables sur fw01.',
            requires: [],
            result: 'Chemin d’export fermé',
            decision: 'Bloquer le flux d’export et maintenir la validation',
            checks: {
                target: 'web01',
                control: 'Export seul',
            },
            reject: [
                {
                    value: 'Couper tout le réseau du stade',
                    reason: 'Tous les serveurs',
                },
                {
                    value: 'Laisser le flux et masquer les alertes',
                    reason: 'Coupure générale',
                },
            ],
            explanation:
                'Une restriction ciblée limite les effets collatéraux. Les connexions déjà établies peuvent survivre à une règle selon le produit. Le modèle coupe aussi la session T42.',
        },
        disable: {
            title: 'Identité',
            owner: 'Quentin',
            source: 'Annuaire de service',
            fact: 'Le compte svc-export alimente uniquement les lots suspendus.',
            requires: [],
            result: 'Authentification suspendue',
            decision: 'Suspendre svc-export après identification de ses dépendances',
            checks: {
                target: 'svc-export',
                control: 'Nouveaux accès refusés',
            },
            reject: [
                {
                    value: 'Désactiver tous les administrateurs de secours',
                    reason: 'Compte de secours',
                },
                {
                    value: 'Changer le nom affiché du compte',
                    reason: 'Nom affiché modifié',
                },
            ],
            explanation:
                'Une suspension bloque les nouvelles authentifications selon le fournisseur. Les services qui utilisent ce compte peuvent échouer. Prépare leur continuité et conserve les journaux.',
        },
        revoke: {
            title: 'Sessions',
            owner: 'Quentin',
            source: 'Gestion des sessions',
            fact: 'Le service d’export conserve une session locale distincte de celle du fournisseur d’identité.',
            requires: ['disable'],
            result: 'Sessions invalidées',
            decision: 'Révoquer les sessions et contrôler les jetons encore acceptés',
            checks: {
                target: 'Fournisseur et application',
                control: 'Contrôle résiduel',
            },
            reject: [
                {
                    value: 'Supposer que chaque jeton expire sur-le-champ',
                    reason: 'Poste uniquement',
                },
                {
                    value: 'Effacer le profil local de Thomas',
                    reason: 'Expiration supposée',
                },
            ],
            explanation:
                'La révocation peut bloquer le renouvellement sans invalider instantanément tous les jetons d’accès. Contrôle l’application cible, ses cookies et la durée de validité résiduelle.',
        },
        observe: {
            title: 'Contrôle négatif',
            owner: 'Sofiane',
            source: 'Sonde d’export',
            fact: 'La sonde synthétique peut demander un lot vide depuis un environnement de test.',
            requires: ['isolate', 'segment', 'revoke'],
            result: 'Lot vide rejeté',
            decision: 'Rejet constaté sur le chemin T42 et absence de flux résiduel',
            checks: {
                target: 'Transaction vide',
                control: 'Refus observé',
            },
            reject: [
                {
                    value: 'Nombre de règles créées par le technicien',
                    reason: 'Lot client réel',
                },
                {
                    value: 'Absence de nouveau courriel pendant une minute',
                    reason: 'Règle enregistrée',
                },
            ],
            explanation:
                'Une intention de blocage peut rester en attente. Un test contrôlé sans données réelles et les compteurs d’application confirment l’effet sur le chemin connu.',
        },
        positive: {
            title: 'Contrôle positif',
            owner: 'Hugo',
            source: 'Guichet de recette',
            fact: 'Le guichet de recette possède un billet fictif à usage unique.',
            requires: ['segment'],
            result: 'Billet témoin accepté',
            decision: 'Faire valider un billet témoin et contrôler le journal',
            checks: {
                target: 'Billet synthétique',
                control: 'Passage journalisé',
            },
            reject: [
                {
                    value: 'Attendre la première plainte à l’entrée',
                    reason: 'Billet d’un client',
                },
                {
                    value: 'Vérifier uniquement la couleur de la règle',
                    reason: 'Ping réussi',
                },
            ],
            explanation:
                'Un service sain doit encore fonctionner. Un contrôle négatif seul réussirait aussi en cas de panne totale du réseau. Le métier confirme le résultat de bout en bout.',
        },
        board: {
            title: 'Direction',
            owner: 'Karim',
            source: 'Point de situation',
            fact: 'Les ventes restent ouvertes, les exports sont suspendus et les guichets fonctionnent.',
            requires: [],
            result: 'Arbitrage transmis',
            decision: 'Arbitrer la pause sur faits, incertitudes et coût du repli',
            checks: {
                target: 'Direction',
                control: 'Décision sur la pause',
            },
            reject: [
                {
                    value: 'Valider une attribution encore spéculative',
                    reason: 'Liste publique',
                },
                {
                    value: 'Lire l’intégralité des journaux bruts',
                    reason: 'Attribution technique',
                },
            ],
            explanation:
                'La direction a besoin d’options, de risques, d’un décideur et d’une prochaine échéance. Un point technique sans demande précise laisse la décision implicite.',
        },
        early: {
            title: 'Alerte précoce NIS2',
            owner: 'Karim',
            source: 'Qualification juridique',
            fact: 'Le service juridique confirme une entité assujettie hors exception des services de confiance.',
            requires: [],
            result: 'Alerte précoce déposée',
            decision:
                'Alerter sans retard injustifié avec soupçon et portée transfrontière éventuelle',
            checks: {
                target: 'CSIRT compétent',
                control: 'Soupçon et portée',
            },
            reject: [
                {
                    value: 'Attendre une attribution certaine',
                    reason: 'Presse',
                },
                {
                    value: 'Attendre la réponse de la CNIL',
                    reason: 'Conclusion définitive',
                },
            ],
            explanation:
                'La directive prévoit une alerte précoce au CSIRT ou à l’autorité compétente. Distingue ce qui est connu, suspecté ou encore impossible à apprécier.',
        },
        privacy: {
            title: 'Notification CNIL',
            owner: 'DPO',
            source: 'Registre des violations',
            fact: 'Le DPO estime à 320 les personnes touchées par une exposition de coordonnées et de références de commande.',
            requires: [],
            result: 'Dépôt CNIL enregistré',
            decision: 'Notifier avec estimations et compléter sans retard indu',
            checks: {
                target: 'CNIL',
                control: 'Volumes estimés et mesures',
            },
            reject: [
                {
                    value: 'Attendre le chiffre exact quel que soit le délai',
                    reason: 'Assureur seul',
                },
                {
                    value: 'Prévenir seulement l’assureur de la société',
                    reason: 'Chiffres définitifs exigés',
                },
            ],
            explanation:
                'L’article 33 du RGPD permet un apport progressif. Décris la nature, les catégories et volumes approximatifs, le contact, les conséquences probables et les mesures prises ou proposées.',
        },
        people: {
            title: 'Personnes concernées',
            owner: 'DPO',
            source: 'Évaluation des risques',
            fact: 'Le DPO valide une alerte individuelle contre les faux messages de remboursement.',
            requires: ['privacy'],
            result: 'Avis individuel transmis',
            decision:
                'Message direct clair avec risques, contact et gestes utiles sans délai indu',
            checks: {
                target: 'Personnes concernées',
                control: 'Conseils et contact',
            },
            reject: [
                {
                    value: 'Communiqué anonyme réservé aux investisseurs',
                    reason: 'Réseaux sociaux seuls',
                },
                {
                    value: 'Fichier des clients envoyé en copie visible',
                    reason: 'Détails techniques internes',
                },
            ],
            explanation:
                'L’article 34 vise à permettre aux personnes de se protéger. Adapte le canal, évite toute nouvelle divulgation et propose une assistance utilisable sans suivre un lien douteux.',
        },
        detail: {
            title: 'Notification NIS2',
            owner: 'Karim',
            source: 'Dossier de notification',
            fact: 'Le CSIRT attend une évaluation initiale de l’effet sur la billetterie et les indices disponibles.',
            requires: ['early'],
            result: 'Évaluation initiale déposée',
            decision: 'Première évaluation de gravité, impact et IOC disponibles',
            checks: {
                target: 'CSIRT compétent',
                control: 'Gravité et indices',
            },
            reject: [
                {
                    value: 'Budget annuel de la sécurité',
                    reason: 'Courtier',
                },
                {
                    value: 'Rapport définitif obligatoire avant tout envoi',
                    reason: 'Coût annuel',
                },
            ],
            explanation:
                'Le délai court depuis la connaissance de l’incident important. Le premier envoi ne le redémarre pas. Une mise à jour intermédiaire peut aussi être demandée.',
        },
        press: {
            title: 'Presse',
            owner: 'Karim',
            source: 'Validation de publication',
            fact: 'La rédaction demande si toutes les cartes bancaires sont compromises. Rien ne permet de l’affirmer.',
            requires: ['board'],
            result: 'Communiqué validé',
            decision:
                'Porte-parole mandaté avec faits validés et heure du prochain point',
            checks: {
                target: 'Porte-parole',
                control: 'Faits et prochain point',
            },
            reject: [
                {
                    value: 'Chaque analyste selon ses propres hypothèses',
                    reason: 'Analyste non mandaté',
                },
                {
                    value: 'Le premier témoin avec les noms des clients',
                    reason: 'Spéculation',
                },
            ],
            explanation:
                'Une parole coordonnée réduit les contradictions. Préserve l’enquête, la vie privée et les détails de sécurité. Corrige publiquement toute information devenue inexacte.',
        },
        root: {
            title: 'Cause',
            owner: 'Quentin',
            source: 'Revue des habilitations',
            fact: 'La recette reproduit le défaut de contrôle de périmètre avec des données synthétiques.',
            requires: [],
            result: 'Autorisation corrigée',
            decision:
                'Restreindre le rôle et imposer un contrôle d’autorisation par lot',
            checks: {
                target: 'Rôle minimal',
                control: 'Contrôle par lot',
            },
            reject: [
                {
                    value: 'Renommer le fichier du lot',
                    reason: 'Rôle global',
                },
                {
                    value: 'Réinstaller le poste en laissant le droit global',
                    reason: 'Renommage du lot',
                },
            ],
            explanation:
                'La cause identifiée réside dans une autorisation excessive. Une réinstallation seule transporte souvent le même paramétrage depuis la gestion de configuration.',
        },
        rotate: {
            title: 'Rotation',
            owner: 'Quentin',
            source: 'Gestionnaire de secrets',
            fact: 'Le poste d’administration de secours et le coffre indépendant sont validés.',
            requires: ['root'],
            result: 'Ancienne valeur retirée',
            decision:
                'Depuis un poste sain, mettre à jour le coffre et retirer l’ancienne version',
            checks: {
                target: 'Poste sain',
                control: 'Ancienne version invalidée',
            },
            reject: [
                {
                    value: 'Envoyer le secret dans la main courante',
                    reason: 'Poste douteux',
                },
                {
                    value: 'Réutiliser le secret dans la nouvelle image',
                    reason: 'Deux versions permanentes',
                },
            ],
            explanation:
                'Une rotation doit couvrir les consommateurs et rendre l’ancienne valeur inutilisable. Un secret saisi sur une machine douteuse peut être immédiatement réexposé.',
        },
        image: {
            title: 'Reconstruction',
            owner: 'Sofiane',
            source: 'Registre des images',
            fact: 'Le dépôt de référence fournit une image signée avec la correction validée.',
            requires: ['root', 'rotate'],
            result: 'Nouvelle instance isolée',
            decision: 'Image signée et corrigée dans une zone isolée',
            checks: {
                target: 'Image signée',
                control: 'Zone de recette',
            },
            reject: [
                {
                    value: 'Dernier instantané sans contrôle de provenance',
                    reason: 'Image non attestée',
                },
                {
                    value: 'Copie directe du disque suspect en production',
                    reason: 'Production directe',
                },
            ],
            explanation:
                'Un point récent peut déjà porter la cause. Vérifie la chaîne de construction, l’intégrité des dépendances et la présence de la journalisation avant de charger les données.',
        },
        restore: {
            title: 'Restauration',
            owner: 'Sofiane',
            source: 'Catalogue de sauvegarde',
            fact: 'La copie vérifiée précède l’arrêt de douze minutes, pour un RPO local de quinze minutes.',
            requires: ['image'],
            result: 'Passages rapprochés',
            decision: 'Restaurer le dernier lot vérifié puis rapprocher les écarts',
            checks: {
                target: 'Copie vérifiée',
                control: 'Journal de repli intégré',
            },
            reject: [
                {
                    value: 'Choisir le lot le plus récent même altéré',
                    reason: 'Copie la plus récente non vérifiée',
                },
                {
                    value: 'Ignorer les transactions du mode dégradé',
                    reason: 'Écarts ignorés',
                },
            ],
            explanation:
                'La perte admissible de données ou RPO guide le choix. Un écart impose une décision métier et un rapprochement. L’objectif de délai de reprise ou RTO mesure une autre dimension.',
        },
        test: {
            title: 'Recette',
            owner: 'Hugo',
            source: 'Cahier de recette',
            fact: 'Sofiane fournit deux passages du même billet témoin et un collecteur indépendant.',
            requires: ['restore'],
            result: 'Recette complète',
            decision: 'Billet valide accepté, doublon refusé et traces reçues',
            checks: {
                target: 'Doublon refusé',
                control: 'Événement reçu',
            },
            reject: [
                {
                    value: 'Réponse au ping seulement',
                    reason: 'Doublon accepté',
                },
                {
                    value: 'Capture de la page d’accueil sans transaction',
                    reason: 'Journal silencieux',
                },
            ],
            explanation:
                'Une recette combine fonction attendue, refus attendu et détectabilité. Vérifie aussi la cohérence des montants et la réception des événements hors du système reconstruit.',
        },
        release: {
            title: 'Bascule',
            owner: 'Karim',
            source: 'Procès-verbal de reprise',
            fact: 'Karim autorise un guichet pilote si toute double validation déclenche le retrait.',
            requires: ['test'],
            result: 'Pilote sous surveillance',
            decision:
                'Ouvrir un guichet pilote avec seuil de retrait et accord métier',
            checks: {
                target: 'Un guichet',
                control: 'Retrait sur double passage',
            },
            reject: [
                {
                    value: 'Basculer tous les sites en parallèle sans observation',
                    reason: 'Tous les sites',
                },
                {
                    value: 'Supprimer le repli dès le premier succès',
                    reason: 'Aucun seuil',
                },
            ],
            explanation:
                'Une reprise par paliers donne une fenêtre pour détecter les écarts. Le retour doit se faire vers le mode dégradé sûr, jamais vers la machine compromise.',
        },
        reopen: {
            title: 'Réévaluation',
            owner: 'Léa',
            source: 'Relève du soir',
            fact: 'Le même identifiant fonctionnel apparaît dans une file locale non inventoriée sur poste01.',
            requires: [],
            result: 'Périmètre réouvert',
            decision:
                'Réouvrir le périmètre et avertir le pilote de la récidive possible',
            checks: {
                target: 'Nouvelle file',
                control: 'Pilote informé',
            },
            reject: [
                {
                    value: 'Clore car un rapport est déjà préparé',
                    reason: 'Ancien périmètre figé',
                },
                {
                    value: 'Attribuer automatiquement la file au précédent auteur',
                    reason: 'Dossier clos',
                },
            ],
            explanation:
                'Un signal nouveau remet en jeu les hypothèses de confinement. Conserve le lien avec le dossier précédent et décide ensuite si les incidents doivent être séparés.',
        },
        barrier: {
            title: 'Mesure conservatoire',
            owner: 'Quentin',
            source: 'Tableau des agents',
            fact: 'Le réseau des guichets dispose déjà d’une voie de remplacement indépendante.',
            requires: ['reopen'],
            result: 'Poste secondaire isolé',
            decision: 'Isoler poste01 en gardant son canal de collecte',
            checks: {
                target: 'poste01',
                control: 'Canal EDR préservé',
            },
            reject: [
                {
                    value: 'Le remettre en vente pour observer les clients',
                    reason: 'Terminal de prêt',
                },
                {
                    value: 'Détruire le support avant qualification',
                    reason: 'Arrêt électrique',
                },
            ],
            explanation:
                'Le danger immédiat justifie de contenir avant une acquisition longue. Consigne les changements de connexions causés par l’isolement dans les limites de l’analyse.',
        },
        archive: {
            title: 'Dossier de preuve',
            owner: 'Léa',
            source: 'Bordereau complémentaire',
            fact: 'Le collecteur de poste01 est disponible via le canal maintenu de l’agent.',
            requires: ['barrier'],
            result: 'Lot secondaire au coffre',
            decision: 'État volatil puis journaux contrôlés et remis au coffre',
            checks: {
                target: 'Volatil puis journaux',
                control: 'Empreintes et remise',
            },
            reject: [
                {
                    value: 'Seulement une capture recadrée de la file',
                    reason: 'Journaux seuls',
                },
                {
                    value: 'Le poste éteint sans aucune note',
                    reason: 'Dépôt sans contrôle',
                },
            ],
            explanation:
                'Le second lot exige sa propre provenance. Une empreinte du premier dossier ne couvre pas les nouvelles pièces. Le gardien confirme la remise et son heure.',
        },
        clearance: {
            title: 'Acceptation métier',
            owner: 'Sofiane',
            source: 'Recette de relève',
            fact: 'La relève dispose d’un terminal de prêt validé et d’une file séparée en recette.',
            requires: ['archive'],
            result: 'Continuité acceptée',
            decision:
                'File neutralisée, billet témoin unique et contrôle des journaux',
            checks: {
                target: 'Terminal de prêt',
                control: 'Un seul passage',
            },
            reject: [
                {
                    value: 'Aucun appel client depuis cinq minutes',
                    reason: 'Poste suspect',
                },
                {
                    value: 'Retour du poste isolé sans reconstruction',
                    reason: 'Double passage toléré',
                },
            ],
            explanation:
                'Le métier peut accepter la continuité sur la voie saine tout en maintenant un poste en quarantaine. Le périmètre et la dette de reconstruction restent explicites.',
        },
        final: {
            title: 'Rapport final NIS2',
            owner: 'Karim',
            source: 'Accusé de notification',
            fact: 'L’autorité a reçu la notification détaillée le 8 décembre à 09 h 30 UTC. Le traitement technique se termine le 10 décembre.',
            requires: ['clearance'],
            result: 'Rapport final déposé',
            decision:
                'Gravité, effets, cause probable, mesures et portée transfrontière éventuelle',
            checks: {
                target: 'CSIRT compétent',
                control: 'Cause et atténuation',
            },
            reject: [
                {
                    value: 'Simple copie de l’alerte initiale',
                    reason: 'Presse seule',
                },
                {
                    value: 'Bilan des ventes sans analyse de cause',
                    reason: 'Alerte initiale inchangée',
                },
            ],
            explanation:
                'Le rapport final du cas général est attendu au plus tard un mois après la notification d’incident. Si le traitement continue alors, un rapport d’avancement précède le rapport final dans le mois suivant la fin du traitement.',
        },
        retro: {
            title: 'RETEX',
            owner: 'Léa',
            source: 'Plan d’amélioration',
            fact: 'La liste de préparation ignorait les files locales des postes de remplacement.',
            requires: ['final'],
            result: 'Contrôle programmé',
            decision:
                'Sofiane inventorie les files à J+7 et Léa rejoue le test à J+14',
            checks: {
                target: 'Sofiane à J+7',
                control: 'Léa à J+14',
            },
            reject: [
                {
                    value: 'Demander à tous d’être vigilants',
                    reason: 'Équipe non désignée',
                },
                {
                    value: 'Sanctionner le premier opérateur ayant donné l’alerte',
                    reason: 'Aucune contre-épreuve',
                },
            ],
            explanation:
                'Un retour d’expérience utile décrit les conditions de l’écart, nomme un responsable, fixe une date et prévoit une preuve d’efficacité. La clôture administrative ne ferme pas les actions de fond.',
        },
    };
    Object.assign(IR, { scenarios, rules });

    // L’horloge du scénario est indépendante de la machine de l’apprenant.
    const minute = 60000;
    const day = 1440;
    const origin = Date.UTC(2026, 11, 8, 8);
    const fmt = (t) =>
        new Date(origin + minute * t).toISOString().slice(0, 16).replace('T', ' ') +
        'Z';
    function plusMonth(t) {
        const d = new Date(origin + minute * t);
        const date = d.getUTCDate();
        d.setUTCDate(1);
        d.setUTCMonth(d.getUTCMonth() + 1);
        const last = new Date(
            Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
        ).getUTCDate();
        d.setUTCDate(Math.min(date, last));
        return (d.getTime() - origin) / minute;
    }
    function requireThat(condition, message) {
        if (!condition) throw new Error(message);
    }
    function clean(s, length = 3) {
        const v = String(s || '').trim();
        requireThat(
            v.length >= length && v.length <= 1600,
            'Saisis entre ' + length + ' et 1 600 caractères utiles.',
        );
        return v;
    }
    const clone = (x) => JSON.parse(JSON.stringify(x));
    function entry(L, type, subject, detail, author = 'Quentin', at = L.now) {
        const item = {
            id: 'J' + String(L.ev.length + 1).padStart(3, '0'),
            at,
            recorded: L.now,
            type,
            subject,
            detail,
            author,
        };
        L.ev.push(item);
        L.rev++;
        return item;
    }
    const people = ['Karim', 'Quentin', 'Léa', 'Hugo', 'Sofiane', 'DPO'];
    function note(L, type, subject, detail, author, at = L.now) {
        requireThat(
            [
                'Fait',
                'Hypothèse',
                'Correction',
                'Relève',
                'Décision',
                'Limite',
            ].includes(type),
            'Nature inconnue.',
        );
        requireThat(people.includes(author), 'Choisis un membre de la cellule.');
        requireThat(
            Number.isInteger(at) && at <= L.now && at >= -7 * day,
            'Vérifie la date de survenue.',
        );
        if (type === 'Correction')
            requireThat(
                L.ev.some((e) => e.id === subject),
                'Indique la référence de la ligne à corriger.',
            );
        return entry(L, type, clean(subject, 2), clean(detail, 8), author, at);
    }
    function schedule(L, owner, text, delay) {
        requireThat(people.includes(owner), 'Responsable inconnu.');
        requireThat(
            Number.isInteger(delay) && delay > 0 && delay <= 90 * day,
            'Délai attendu entre 1 minute et 90 jours.',
        );
        const task = {
            id: 'A' + (L.tasks.length + 1),
            owner,
            text: clean(text, 8),
            due: L.now + delay,
            created: L.now,
        };
        L.tasks.push(task);
        entry(L, 'Action', task.id, task.text + ' · ' + fmt(task.due), owner);
        return task;
    }
    function finish(L, id, proof) {
        const task = L.tasks.find((a) => a.id === id);
        requireThat(task && task.closed == null, 'Action absente ou déjà terminée.');
        task.proof = clean(proof, 8);
        task.closed = L.now;
        entry(L, 'Contrôle', id, task.proof, task.owner);
    }
    function advance(L, n) {
        requireThat(
            Number.isInteger(n) && n > 0 && n <= 60 * day,
            'Avance comprise entre une minute et soixante jours.',
        );
        const before = L.now;
        L.now += n;
        for (const a of L.tasks) {
            if (a.closed == null && a.due >= before && a.due < L.now)
                entry(L, 'Échéance', a.id, a.text, a.owner, a.due);
        }
        for (const d of deadlines(L)) {
            if (d.at == null && d.due != null && before <= d.due && L.now > d.due)
                entry(
                    L,
                    'Échéance',
                    d.label,
                    'Limite franchie. Documenter le retard et transmettre sans attendre.',
                    'Horloge',
                    d.due,
                );
        }
        entry(
            L,
            'Temps',
            'Horloge de simulation',
            fmt(before) + ' → ' + fmt(L.now),
            'Horloge',
        );
    }
    function deadlines(L) {
        if (L.n < 6) return [];
        const detail = L.sent.detail;
        return [
            ['early', 'Alerte NIS2', 15, 15 + day, 'CSIRT'],
            ['detail', 'Notification NIS2', 15, 15 + 3 * day, 'CSIRT'],
            ['privacy', 'Violation de données', 40, 40 + 3 * day, 'CNIL'],
            ['people', 'Information individuelle', 40, null, 'Clients'],
            [
                'final',
                'Rapport final',
                detail?.at,
                detail ? plusMonth(detail.at) : null,
                'CSIRT',
            ],
        ].map(([id, label, start, due, to]) => {
            const at = L.sent[id]?.at;
            const remaining = due == null ? null : due - (at ?? L.now);
            return {
                id,
                label,
                start,
                due,
                to,
                at,
                remaining,
                state:
                    at != null
                        ? remaining != null && remaining < 0
                            ? 'Déposé en retard'
                            : 'Transmis'
                        : start == null
                          ? 'En attente du dépôt détaillé'
                          : due == null
                            ? 'Sans retard indu'
                            : remaining < 0
                              ? 'Dépassé'
                              : remaining < 180
                                ? 'Urgent'
                                : 'À traiter',
            };
        });
    }
    function receipt(L, id, body, at = L.now) {
        const ref =
            'AR-' +
            id.toUpperCase() +
            '-' +
            String(1000 + Object.keys(L.sent).length);
        const d = deadlines(L).find((x) => x.id === id);
        L.sent[id] = {
            ref,
            at,
            body,
            recipient: d?.to || rules[id].title,
            deadline: d?.due ?? null,
        };
        entry(L, 'Transmission', ref, body, rules[id].owner, at);
    }
    function newAsset(host, ip, role, zone, owner, agent, events) {
        return {
            host,
            ip,
            role,
            zone,
            owner,
            agent,
            events,
            network: 'ouvert',
            power: true,
            generation: 1,
            health: 'Non évalué',
            evidence: [],
            test: {},
            lastSeen: 7,
        };
    }
    function inventory() {
        return {
            poste01: newAsset(
                'poste01',
                '10.20.4.17',
                'Poste commercial',
                'Siège',
                'Thomas',
                true,
                [
                    [6, 'session', 'Ouverture du bureau de vente'],
                    [7, 'client', 'T42 · requête de lot · svc-export'],
                    [7, 'agent', 'Transaction relayée à web01'],
                ],
            ),
            web01: newAsset(
                'web01',
                '10.20.30.11',
                'Frontal de billetterie',
                'DMZ',
                'Sofiane',
                true,
                [
                    [5, 'audit', 'Contrôle B17 accepté'],
                    [
                        8,
                        'application',
                        'T42 · svc-export · export terminé · 320 lignes',
                    ],
                    [7, 'proxy', 'T42 · 192.0.2.44 · réponse 200'],
                    [9, 'application', 'Contrôle B18 accepté'],
                ],
            ),
            mon01: newAsset(
                'mon01',
                '10.20.10.31',
                'Supervision',
                'Exploitation',
                'Hugo',
                true,
                [
                    [0, 'ordonnanceur', 'Début du test de métrologie M7'],
                    [7, 'centreon', 'Charge CPU 93 % · test M7'],
                    [10, 'ordonnanceur', 'Fin du test M7 · charge CPU 12 %'],
                ],
            ),
            fw01: newAsset(
                'fw01',
                '10.20.30.1',
                'Filtrage périmétrique',
                'Transit',
                'Sofiane',
                false,
                [
                    [7, 'traffic', 'web01 → 192.0.2.44 · 443/tcp · autorisé'],
                    [8, 'traffic', 'Contrôle des accès · 443/tcp · autorisé'],
                ],
            ),
            'adm-ql01': newAsset(
                'adm-ql01',
                '10.20.10.20',
                'Bastion de réponse',
                'Administration',
                'Quentin',
                true,
                [[2, 'audit', 'Session de réponse ouverte sur réseau indépendant']],
            ),
        };
    }
    function getHost(L, host) {
        requireThat(
            Object.hasOwn(L.assets, host),
            'Actif inconnu. Consulte le tableau des actifs.',
        );
        return L.assets[host];
    }
    function telemetry(L, host) {
        const h = getHost(L, host);
        const isolated = h.network === 'quarantaine';
        const sockets = [];
        if (h.agent) sockets.push(['tcp', '10.20.10.20:443', 'ESTAB', 'agent-ir']);
        if (!isolated && host === 'poste01')
            sockets.push(['tcp', '10.20.30.11:443', 'ESTAB', 'vente']);
        if (host === 'web01' && h.network === 'ouvert' && L.account.sessions)
            sockets.push(['tcp', '192.0.2.44:443', 'ESTAB', 'export']);
        if (host === 'web01')
            sockets.push(['tcp', '10.20.30.11:443', 'LISTEN', 'frontal']);
        const processes = [
            [1, 'root', 'init'],
            [32, 'root', 'journald'],
        ];
        if (h.agent) processes.push([217, 'root', 'agent-ir']);
        if (host === 'web01')
            processes.push([414, 'www-data', 'frontal'], [512, 'svc-export', 'lot']);
        if (host === 'poste01') processes.push([940, 'thomas', 'vente']);
        if (host === 'mon01') processes.push([310, 'centreon', 'collecteur']);
        return {
            sockets,
            processes,
            events: h.events.filter((row) => row[0] <= L.now),
            time: fmt(L.now),
            host,
            ip: h.ip,
            network: h.network,
            generation: h.generation,
        };
    }
    function classify(L, id, verdict, comment) {
        const indicator = L.iocs.find((x) => x.id === id);
        requireThat(indicator, 'Indicateur introuvable.');
        requireThat(
            ['À vérifier', 'Contextualisé', 'Expliqué', 'À surveiller'].includes(
                verdict,
            ),
            'État non reconnu.',
        );
        const detail = clean(comment, 8);
        indicator.status = verdict;
        indicator.comment = detail;
        indicator.reviewed = L.now;
        entry(L, 'Indicateur', id, verdict + ' · ' + detail);
    }
    function registerIOC(L, type, value, host, source) {
        getHost(L, host);
        requireThat(
            ['Adresse', 'Transaction', 'Compte', 'Événement'].includes(type),
            'Type inconnu.',
        );
        const v = clean(value, 2);
        if (type === 'Adresse')
            requireThat(
                /^\d{1,3}(\.\d{1,3}){3}$/.test(v) &&
                    v.split('.').every((part) => +part < 256),
                'Adresse IPv4 invalide.',
            );
        requireThat(
            !L.iocs.some((x) => x.value === v && x.host === host),
            'Indicateur déjà rattaché à cet actif.',
        );
        const item = {
            id: 'I' + (L.iocs.length + 1),
            type,
            value: v,
            host,
            source: clean(source),
            status: 'À vérifier',
            at: L.now,
        };
        L.iocs.push(item);
        entry(L, 'Indicateur', item.id, v + ' · ' + host + ' · ' + item.source);
        return item;
    }
    // SHA-256 synchrone sur les octets UTF-8 d’une pièce simulée, y compris en VM hors navigateur.
    function sha256(str) {
        const bytes = [];
        for (const c of String(str)) {
            let n = c.codePointAt(0);
            if (n >= 0xd800 && n <= 0xdfff) n = 0xfffd;
            if (n < 128) bytes.push(n);
            else if (n < 2048) bytes.push(192 | (n >> 6), 128 | (n & 63));
            else if (n < 65536)
                bytes.push(224 | (n >> 12), 128 | ((n >> 6) & 63), 128 | (n & 63));
            else
                bytes.push(
                    240 | (n >> 18),
                    128 | ((n >> 12) & 63),
                    128 | ((n >> 6) & 63),
                    128 | (n & 63),
                );
        }
        const length = bytes.length * 8;
        bytes.push(128);
        while (bytes.length % 64 !== 56) bytes.push(0);
        for (let i = 7; i >= 0; i--)
            bytes.push(Math.floor(length / 2 ** (8 * i)) & 255);
        const H = [],
            K = [];
        for (let p = 2; K.length < 64; p++) {
            let prime = true;
            for (let d = 2; d * d <= p; d++)
                if (p % d === 0) {
                    prime = false;
                    break;
                }
            if (!prime) continue;
            if (H.length < 8) H.push(Math.floor(Math.sqrt(p) * 4294967296) | 0);
            K.push(Math.floor(Math.cbrt(p) * 4294967296) | 0);
        }
        const rot = (x, r) => (x >>> r) | (x << (32 - r));
        for (let off = 0; off < bytes.length; off += 64) {
            const w = [];
            for (let i = 0; i < 16; i++) {
                const j = off + 4 * i;
                w[i] =
                    (bytes[j] << 24) |
                    (bytes[j + 1] << 16) |
                    (bytes[j + 2] << 8) |
                    bytes[j + 3];
            }
            for (let i = 16; i < 64; i++) {
                const x = w[i - 15],
                    y = w[i - 2];
                w[i] =
                    (w[i - 16] +
                        (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) +
                        w[i - 7] +
                        (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10))) |
                    0;
            }
            let [a, b, c, d, e, f, g, h] = H;
            for (let i = 0; i < 64; i++) {
                const u =
                    (h +
                        (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) +
                        ((e & f) ^ (~e & g)) +
                        K[i] +
                        w[i]) |
                    0;
                const v =
                    ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) +
                        ((a & b) ^ (a & c) ^ (b & c))) |
                    0;
                h = g;
                g = f;
                f = e;
                e = (d + u) | 0;
                d = c;
                c = b;
                b = a;
                a = (u + v) | 0;
            }
            [a, b, c, d, e, f, g, h].forEach((v, i) => (H[i] = (H[i] + v) | 0));
        }
        return H.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
    }
    function acquire(L, host, kind, artifact) {
        const h = getHost(L, host);
        requireThat(h.agent && h.power, 'Canal d’acquisition indisponible.');
        requireThat(
            (L.n === 4 && host === 'web01' && L.records.warrant) ||
                (L.n === 8 && host === 'poste01' && L.records.barrier),
            'Collecte hors mandat ou mesure conservatoire en attente.',
        );
        requireThat(['volatile', 'logs'].includes(kind), 'Choisis volatile ou logs.');
        requireThat(
            !h.evidence.some((x) => x.kind === kind),
            'Cette pièce est déjà enregistrée.',
        );
        if (kind === 'logs')
            requireThat(
                h.evidence.some((x) => x.kind === 'volatile'),
                'Ici, le mandat prévoit un relevé volatil en premier.',
            );
        const t = telemetry(L, host);
        const payload =
            kind === 'logs'
                ? { events: t.events, zone: 'UTC', start: fmt(0), end: t.time }
                : {
                      processes: t.processes,
                      sockets: t.sockets,
                      memory: { transaction: 'T42', mode: h.network },
                  };
        const id = 'P' + (L.pieces.length + 1);
        const raw = artifact?.raw ?? JSON.stringify(
            { id, host, kind, at: t.time, tool: 'Aurora Collect 2.1', payload },
            null,
            2,
        );
        const piece = {
            id,
            host,
            kind,
            at: L.now,
            raw,
            hash: sha256(raw),
            holder: 'Quentin',
            chain: [],
            ...(artifact ? { artifact: artifact.path } : {}),
        };
        piece.chain.push({
            at: L.now,
            from: host,
            to: 'Quentin',
            purpose: 'Acquisition ' + kind,
            hash: piece.hash,
        });
        if (artifact) {
            for (const [from, to, purpose] of [
                [artifact.source, artifact.source, 'SHA-256 avant copie'],
                [artifact.source, artifact.path, 'Copie sur support de preuve'],
                [artifact.path, artifact.path, 'SHA-256 après copie'],
            ]) piece.chain.push({ at: L.now, from, to, purpose, hash: piece.hash });
        }
        L.pieces.push(piece);
        h.evidence.push({ id, kind });
        entry(L, 'Acquisition', id, host + ' · ' + kind + ' · SHA-256 ' + piece.hash);
        return piece;
    }
    function batch(L, host) {
        const items = L.pieces.filter((p) => p.host === host);
        requireThat(
            items.length === 2,
            'Deux acquisitions attendues sur ' + host + '.',
        );
        requireThat(
            items.every((p) => p.hash === sha256(p.raw)),
            'Empreinte divergente. Suspendre la remise et avertir le gardien.',
        );
        return items;
    }
    function verify(L, host) {
        const items = batch(L, host);
        for (const p of items) {
            p.checked = L.now;
            p.chain.push({
                at: L.now,
                from: p.holder,
                to: p.holder,
                purpose: 'Relecture SHA-256',
                hash: p.hash,
            });
        }
        entry(
            L,
            'Intégrité',
            host,
            'Deux condensats recalculés conformes au manifeste.',
            'Léa',
        );
    }
    function transfer(L, host) {
        const items = batch(L, host);
        requireThat(
            items.every((p) => p.checked != null && p.holder === 'Quentin'),
            'Contrôle préalable requis ou garde déjà transférée.',
        );
        for (const p of items) {
            p.chain.push({
                at: L.now,
                from: p.holder,
                to: 'Coffre RSSI',
                purpose: 'Conservation restreinte',
                hash: p.hash,
            });
            p.holder = 'Coffre RSSI';
            p.locked = true;
        }
        entry(
            L,
            'Remise',
            host,
            'Originaux sous scellés · reçu du coffre RSSI',
            'Léa',
        );
    }
    function duplicate(L, host) {
        const items = batch(L, host);
        requireThat(
            items.every((p) => p.locked),
            'Dépose les originaux avant analyse.',
        );
        for (const p of items) {
            p.copy = {
                at: L.now,
                raw: p.raw,
                hash: sha256(p.raw),
                analyst: 'Quentin',
            };
            p.chain.push({
                at: L.now,
                from: p.holder,
                to: 'Quentin',
                purpose: 'Copie de travail seulement',
                hash: p.copy.hash,
            });
        }
        entry(L, 'Analyse', host, 'Copies vérifiées · originaux inchangés');
    }

    // API du modèle : chaque mission dispose d’un état indépendant.
    function create(n) {
        const scenario = scenarios[n - 1];
        requireThat(!!scenario, 'Mission inconnue.');
        return {
            n,
            now: 10,
            rev: 0,
            ev: [],
            tasks: [],
            sent: {},
            records: {},
            readiness: {},
            assessment: {},
            assets: inventory(),
            iocs: [],
            pieces: [],
            account: { sessions: true },
            ui: { route: '' },
            R: {},
            seen: {},
        };
    }
    const messages = {
        board: 'Le service de contrôle reste disponible. Un export hors mandat a abouti. Nous avons suspendu les lots. Merci de confirmer le maintien de la pause malgré le retard commercial. Prochain point dans quinze minutes.',
        early: 'Incident important connu le 8 décembre à 08 h 15 UTC. Un export hors mandat affecte la billetterie. Une action malveillante est soupçonnée. Les effets transfrontières restent à déterminer. Contact par le canal de crise convenu.',
        detail: 'Mise à jour de l’alerte initiale. Gravité forte pour la confidentialité, traitement des lots interrompu, validation disponible. Indices T42 et 192.0.2.44 dans le proxy de web01 à 08 h 07 UTC. Origine et effets hors de France en cours de vérification.',
        privacy:
            'Aurora, responsable du traitement. Contact du DPO via le canal déclaré. Le 8 décembre à 08 h 40 UTC, exposition confirmée de coordonnées et références de commande, environ 320 clients et 320 lignes. Risques de fraude et de messages ciblés. Exports suspendus, accès révoqués, alerte directe préparée. Complément après rapprochement.',
        people: 'Des personnes non autorisées ont pu obtenir vos coordonnées et la référence de votre commande. Nous avons suspendu les exports et retiré les accès concernés. Méfiez-vous des faux remboursements. Ne communiquez aucun code. Ouvrez directement votre espace habituel pour contacter notre délégué à la protection des données ou signaler un message suspect.',
        press: 'Aurora a suspendu certains traitements de billetterie après avoir constaté un export non autorisé. Le contrôle aux portes reste disponible. Nous informons les personnes concernées. Le périmètre exact reste à vérifier. Notre porte-parole fera un point à 12 h UTC sur le canal officiel.',
        final: 'La gravité est élevée du fait des coordonnées exposées. Le contrôle des billets a continué en mode dégradé. Cause probable, autorisation excessive et file locale oubliée. Accès retirés, contrôle par lot déployé, file isolée et terminal de prêt testé. Aucun effet transfrontière établi à la clôture. Suivi confié au pilote.',
    };
    function start(n) {
        const L = create(n);
        L.now = [0, 10, 10, 12, 14, 15, 45, 210, 3020][n];
        L.service = {
            validation: true,
            export: true,
            queue: n === 8 ? 'à examiner' : 'standard',
            mode: 'normal',
        };
        L.account.enabled = true;
        if (n === 4 || n >= 6) {
            L.assets.web01.network = 'export suspendu';
            L.service.export = false;
        }
        if (n >= 6) {
            L.account = { sessions: false, enabled: false };
            L.service.mode = 'repli';
            entry(
                L,
                'Qualification',
                'Incident important',
                'Le juridique confirme le périmètre de l’exercice.',
                'Karim',
                15,
            );
            entry(
                L,
                'Qualification',
                'Violation de données',
                'Risque élevé pour les personnes.',
                'DPO',
                40,
            );
        }
        if (n >= 7)
            for (const [id, t] of Object.entries({
                early: 25,
                privacy: 50,
                people: 55,
                detail: 90,
            }))
                receipt(L, id, messages[id], t);
        if (n === 8) {
            Object.assign(L.service, {
                mode: 'pilote',
                least: true,
                rotated: true,
                patched: true,
            });
            L.assets.web01.generation = 2;
        }
        entry(L, 'Relève', scenarios[n - 1].phase, scenarios[n - 1].brief, 'Léa');
        return L;
    }
    function status(L) {
        const web = L.assets.web01,
            post = L.assets.poste01;
        return {
            outgoing:
                web.network === 'ouvert' && L.account.sessions && L.service.export,
            management: post.agent && post.power,
            quarantine: post.network === 'quarantaine',
            gates: web.power && L.service.validation && web.network !== 'quarantaine',
            preserved:
                L.pieces.length === 2 &&
                L.pieces.every(
                    (p) =>
                        p.locked &&
                        p.checked != null &&
                        p.hash === sha256(p.raw) &&
                        p.holder === 'Coffre RSSI',
                ),
            restored: !!(
                L.service.least &&
                L.service.rotated &&
                L.service.patched &&
                L.service.reconciled &&
                web.test.unique &&
                web.test.audit
            ),
        };
    }
    function inspect(L, host, field) {
        const t = telemetry(L, host);
        requireThat(Object.hasOwn(t, field), 'Capteur absent.');
        L.seen[host + '/' + field] = L.now;
        L.rev++;
        return t[field];
    }
    function sample(L, host, source, value) {
        const h = getHost(L, host);
        h.events.push([L.now, source, value]);
        h.lastSeen = L.now;
        entry(L, 'Mesure', host, value, source);
    }
    function available(L, id) {
        requireThat(scenarios[L.n - 1].steps.includes(id), 'Décision hors mandat.');
        const rule = rules[id];
        const missing = rule.requires.filter((key) => !L.records[key]);
        requireThat(
            !missing.length,
            'Prérequis en attente · ' + missing.map((k) => rules[k].title).join(', '),
        );
        requireThat(
            !L.records[id],
            'Décision déjà exécutée. Ajoute une correction à la main courante.',
        );
    }
    function decide(L, id, decision, target, control, comment = '', artifacts) {
        available(L, id);
        const r = rules[id];
        requireThat(decision === r.decision, 'Mesure à revoir. ' + r.explanation);
        requireThat(
            target === r.checks.target,
            'Périmètre incompatible avec la source « ' + r.source + ' ». ' + r.fact,
        );
        requireThat(
            control === r.checks.control,
            'Contrôle insuffisant. ' + r.explanation,
        );
        const web = L.assets.web01,
            post = L.assets.poste01,
            s = L.service;
        const message = comment.trim() ? clean(comment, 8) : messages[id] || r.result;
        L.readiness ||= {};
        L.assessment ||= {};
        switch (id) {
            case 'roster':
                L.readiness.roster = { backup: 'Léa', channel: target, delay: 10 };
                break;
            case 'channel':
                L.readiness.channel = { identity: target, verification: control };
                break;
            case 'mandate':
                L.readiness.mandate = { service: target, review: 15 };
                break;
            case 'cert':
                L.readiness.cert = { reference: target, transfer: control };
                break;
            case 'policy':
                L.readiness.policy = { responder: target, approval: control };
                break;
            case 'exercise':
                L.readiness.exercise = { injection: target, metric: control, baseline: 27 };
                break;
            case 'clock':
                L.assessment.clock = { reference: target, keepOriginal: true };
                break;
            case 'source':
                L.assessment.sources = [target, control];
                break;
            case 'declare':
                L.assessment.incident = { confirmed: true, reason: target, authorization: false };
                break;
            case 'impact':
                L.assessment.impact = { dimension: target, level: control };
                break;
            case 'urgency':
                L.assessment.urgency = { signal: target, level: control };
                break;
            case 'warrant':
                L.assessment.warrant = { host: target, window: control };
                break;
            case 'scope':
                for (const h of ['poste01', 'web01']) inspect(L, h, 'events');
                break;
            case 'ioc': {
                let i = L.iocs.find(
                    (x) => x.host === 'web01' && x.value === '192.0.2.44',
                );
                if (!i) i = registerIOC(L, 'Adresse', target, 'web01', 'Proxy · T42');
                classify(
                    L,
                    i.id,
                    'Contextualisé',
                    'T42 · 08 h 07–08 h 08 UTC · proxy et application',
                );
                break;
            }
            case 'noise':
                inspect(L, 'mon01', 'events');
                break;
            case 'priority':
                L.priority = 'P1';
                break;
            case 'roles':
                L.roles = { pilot: 'Karim', scribe: 'Léa', ops: 'Quentin' };
                break;
            case 'fallback':
                s.mode = 'lecture seule';
                break;
            case 'review':
                schedule(
                    L,
                    'Karim',
                    'Comparer les flux résiduels et la file aux portes',
                    15,
                );
                break;
            case 'volatile':
            case 'logs':
                acquire(L, 'web01', id, artifacts?.[id]);
                break;
            case 'seal':
                verify(L, 'web01');
                break;
            case 'handoff':
                transfer(L, 'web01');
                break;
            case 'workcopy':
                duplicate(L, 'web01');
                break;
            case 'barrier':
            case 'isolate':
                post.network = 'quarantaine';
                sample(
                    L,
                    'poste01',
                    'agent-ir',
                    'Quarantaine confirmée · gestion seule',
                );
                break;
            case 'segment':
                web.network = 'export suspendu';
                s.export = false;
                sample(
                    L,
                    'fw01',
                    'filtrage',
                    'Sortie export refusée · validation maintenue',
                );
                break;
            case 'disable':
                L.account.enabled = false;
                break;
            case 'revoke':
                L.account.sessions = false;
                L.account.providerSessions = false;
                sample(L, 'web01', 'audit', 'Sessions svc-export invalidées');
                break;
            case 'observe':
                requireThat(
                    !status(L).outgoing && !L.account.sessions,
                    'Une session reste active.',
                );
                web.test.denied = true;
                sample(
                    L,
                    'web01',
                    'sonde',
                    'T42-TEST · lot vide refusé · aucun flux résiduel',
                );
                break;
            case 'positive':
                requireThat(status(L).gates, 'Validation indisponible.');
                web.test.ticket = true;
                sample(L, 'web01', 'guichet', 'Billet témoin validé et journalisé');
                break;
            case 'root':
                s.least = true;
                break;
            case 'rotate':
                s.rotated = true;
                L.account.version = 2;
                break;
            case 'image':
                web.generation++;
                web.health = 'Recette isolée';
                s.patched = true;
                break;
            case 'restore':
                s.reconciled = true;
                s.gap = 12;
                break;
            case 'test':
                web.test.unique = true;
                web.test.audit = true;
                sample(
                    L,
                    'web01',
                    'recette',
                    'Premier passage accepté · doublon refusé · reçu central',
                );
                break;
            case 'release':
                requireThat(status(L).restored, 'Recette incomplète.');
                s.mode = 'pilote';
                web.health = 'Surveillance renforcée';
                break;
            case 'reopen':
                s.mode = 'repli';
                L.priority = 'P1';
                break;
            case 'archive':
                for (const kind of ['volatile', 'logs'])
                    if (!post.evidence.some((x) => x.kind === kind))
                        acquire(L, 'poste01', kind, artifacts?.[kind]);
                verify(L, 'poste01');
                if (!status(L).preserved) transfer(L, 'poste01');
                break;
            case 'clearance':
                requireThat(status(L).preserved, 'Originaux à protéger.');
                s.queue = 'neutralisée';
                s.mode = 'prêt';
                web.test.unique = true;
                sample(
                    L,
                    'web01',
                    'recette',
                    'Terminal de prêt · un seul passage enregistré',
                );
                break;
            case 'retro':
                schedule(
                    L,
                    'Sofiane',
                    'Inventorier les files locales et les terminaux de prêt',
                    7 * day,
                );
                schedule(
                    L,
                    'Léa',
                    'Rejouer le test de double passage et vérifier la collecte',
                    14 * day,
                );
                break;
        }
        if (Object.hasOwn(messages, id)) {
            const d = deadlines(L).find((v) => v.id === id);
            if (d && d.due != null && L.now > d.due)
                requireThat(
                    comment.trim().length >= 15,
                    'Échéance dépassée. Ajoute une justification du retard.',
                );
            receipt(
                L,
                id,
                messages[id] + (comment ? '\nComplément · ' + comment : ''),
            );
        }
        L.records[id] = { at: L.now, decision, target, control, comment: message };
        entry(
            L,
            'Décision',
            r.title,
            decision + ' · ' + target + ' · ' + control + ' · ' + message,
            r.owner,
        );
        return r.result;
    }
    function execute(L, id, comment, artifacts) {
        available(L, id);
        const r = rules[id];
        return decide(L, id, r.decision, r.checks.target, r.checks.control, comment, artifacts);
    }
    Object.assign(IR, {
        create: start,
        decide,
        execute,
        note,
        schedule,
        finish,
        advance,
        deadlines,
        receipt,
        telemetry,
        classify,
        registerIOC,
        acquire,
        verify,
        transfer,
        duplicate,
        sha256,
        fmt,
        clone,
        inspect,
        status,
        messages,
        people,
    });
})(typeof window !== 'undefined' ? window : globalThis);
