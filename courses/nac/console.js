(function(G){'use strict';const N=G.NAC;const schema={
  server: {
    title: "Service RADIUS",
    fields: {
    up: {"label": "Service démarré", "description": "La panne du moteur concerne les deux NAS. Surveille les nouvelles demandes pendant la bascule.", "type": "boolean"},
    ip: {"label": "Adresse d’écoute", "description": "L’adresse attendue par le commutateur et le contrôleur doit rester joignable depuis le réseau de gestion.", "type": "ip"},
    auth: {"label": "Port des accès", "description": "Le laboratoire utilise RADIUS sur UDP. Compare la destination avec le port configuré sur chaque NAS.", "type": "integer", "minimum": 1, "maximum": 65535},
    acct: {"label": "Port de comptabilité", "description": "Un changement isolé interrompt les enregistrements sans empêcher un accord d’accès.", "type": "integer", "minimum": 1, "maximum": 65535},
    account: {"label": "Collecter la comptabilité", "description": "Corrèle Start et Stop par identifiant de session avant de calculer une durée.", "type": "boolean"},
    dynamic: {"label": "Émettre des CoA", "description": "L’extension NAC envoie des demandes au NAS. Vérifie le chemin inverse et les droits du client.", "type": "boolean"},
    platform: {"label": "Moteur de décision", "description": "NPS modélise ici le socle Microsoft avec VLAN standard. NAC ajoute le registre MAC, TEAP, CoA, les filtres et les étiquettes.", "type": "enum", "options": ["NAC", "NPS"]},
    integrity: {"label": "Exiger Message-Authenticator", "description": "Maintiens la vérification d’intégrité et mets à niveau les clients incompatibles.", "type": "boolean"},
    ad: {"label": "Lecture de l’annuaire", "description": "Le compte de service doit résoudre le principal et ses groupes sur SRV-AD01.", "type": "boolean"},
    cert: {"label": "Certificat serveur et clé", "description": "Vérifie la feuille effectivement sélectionnée par la méthode EAP sur chaque nœud.", "type": "boolean"},
    days: {"label": "Fin de validité serveur à J+", "description": "L’origine des échéances du simulateur est le 15 décembre à 07 h 30 UTC. Une nouvelle valeur représente une réémission.", "type": "integer", "minimum": 0, "maximum": 3650},
    eku: {"label": "Usage Server Authentication", "description": "Une feuille valide pour un client peut être impropre au service TLS.", "type": "boolean"},
    name: {"label": "Nom DNS présenté", "description": "Le profil géré compare le nom attendu à cette entrée du SAN après vérification de la chaîne.", "type": "dns"},
    issuer: {"label": "Chaîne intermédiaire disponible", "description": "Teste avec un poste neuf pour éviter qu’un cache ne masque un intermédiaire absent.", "type": "boolean"},
    crl: {"label": "Validation de révocation opérationnelle", "description": "La politique Aurora requiert une information fraîche. Contrôle les points de distribution.", "type": "boolean"},
    tls: {"label": "Accepter EAP-TLS", "description": "Les profils ordinateur et utilisateur de ce moteur exigent tous deux une preuve de possession.", "type": "boolean"},
    peap: {"label": "Accepter PEAP", "description": "Exception de migration avec preuve interne par mot de passe. Limite son périmètre et prépare son retrait.", "type": "boolean"},
    teap: {"label": "Activer le chaînage TEAP", "description": "Le scénario Double exige une seconde preuve utilisateur du groupe Ventes sur le serveur compatible.", "type": "boolean"},
    mab: {"label": "Consulter le registre MAB", "description": "Une adresse seule ne suffit pas. Le moteur vérifie aussi la prise, l’échéance et les indices.", "type": "boolean"},
    strict: {"label": "Exiger un profil géré conforme", "description": "Ce contrôle Aurora s’appuie sur l’inventaire de gestion. EAP ne transmet pas directement ce paramètre du poste.", "type": "boolean"}
    }
  },
  clients: {
    title: "Clients RADIUS",
    fields: {
    enabled: {"label": "Déclaration active", "description": "Seuls les équipements de confiance doivent transmettre les demandes de leurs terminaux.", "type": "boolean"},
    ip: {"label": "Adresse source autorisée", "description": "Renseigne la source observée sur le serveur après routage. Le champ NAS-IP-Address est distinct.", "type": "ip"},
    key: {"label": "Secret du client", "description": "Coordonne la rotation avec le NAS. Saisis uniquement un secret fictif de cet atelier.", "type": "secret"},
    coa: {"label": "Autoriser les changements dynamiques", "description": "Vérifie quelle adresse est autorisée à demander un changement sur chaque équipement.", "type": "boolean"},
    integrity: {"label": "NAS compatible avec le contrôle d’intégrité", "description": "Cette capacité représente le résultat du contrôle de compatibilité du client après mise à jour.", "type": "boolean"},
    account: {"label": "Accepter les enregistrements", "description": "Le refus de comptabilité ne retire pas automatiquement une session admise.", "type": "boolean"}
    }
  },
  switch: {
    title: "Commutateur",
    fields: {
    address: {"label": "Adresse de gestion", "description": "La source effective dépend aussi de l’interface choisie. Vlan20 porte cette adresse.", "type": "ip"},
    source: {"label": "Interface source", "description": "Vlan10 utilise ici 10.10.0.11. Le client déclaré sur le serveur doit correspondre à la source réelle.", "type": "enum", "options": ["Vlan20", "Vlan10"]},
    radius: {"label": "Serveur primaire", "description": "Vérifie l’adresse du service et la route aller-retour avant de modifier les secrets.", "type": "ip"},
    key: {"label": "Secret RADIUS", "description": "Utilise la même valeur de laboratoire dans la déclaration du client filaire.", "type": "secret"},
    auth: {"label": "Destination des demandes", "description": "Le port d’accès configuré sur le NAS et celui du service doivent coïncider.", "type": "integer", "minimum": 1, "maximum": 65535},
    acct: {"label": "Destination des enregistrements", "description": "Compare le port de comptabilité avec l’écoute et les règles de filtrage.", "type": "integer", "minimum": 1, "maximum": 65535},
    aaa: {"label": "AAA new-model", "description": "Le laboratoire isole AAA réseau. En production, sécurise aussi l’accès administratif hors bande avant une modification globale.", "type": "boolean"},
    system: {"label": "Contrôle 802.1X global", "description": "Les interfaces automatiques dépendent de ce commutateur global. Un lien ouvert peut masquer son absence.", "type": "boolean"},
    login: {"label": "Liste AAA dot1x", "description": "Cette liste sélectionne le groupe RADIUS utilisé pour l’authentification réseau.", "type": "boolean"},
    authorize: {"label": "Autorisation réseau", "description": "Cette étape permet de traiter les attributs renvoyés après la preuve.", "type": "boolean"},
    account: {"label": "Envoyer Start et Stop", "description": "Une session antérieure à l’activation peut manquer de début. Renouvelle un témoin pour vérifier.", "type": "boolean"},
    update: {"label": "Intervalle de suivi en minutes", "description": "Zéro coupe les mises à jour intermédiaires. L’horloge groupe les échéances franchies en une seule observation.", "type": "integer", "minimum": 0, "maximum": 1440},
    coa: {"label": "Récepteur dynamique", "description": "Accepte les requêtes de changement du service déclaré si la clé correspond.", "type": "boolean"},
    coaKey: {"label": "Clé du récepteur CoA", "description": "Le trajet inverse dispose de sa propre configuration de confiance sur le commutateur.", "type": "secret"},
    timeout: {"label": "Attente en secondes", "description": "Calcule le budget par tentative avant de conclure à un défaut du supplicant.", "type": "integer", "minimum": 1, "maximum": 60},
    retransmit: {"label": "Renvois supplémentaires", "description": "Un nombre élevé rallonge le délai avant le recours à un accès de secours.", "type": "integer", "minimum": 0, "maximum": 10},
    vlans: {"label": "VLAN locaux", "description": "Saisis des numéros séparés par des virgules. Une attribution dynamique ne crée aucun VLAN.", "type": "vlans"},
    trunk: {"label": "VLAN transportés", "description": "Vérifie le chemin jusqu’à la distribution même lorsque la session locale affiche Authorized.", "type": "vlans"},
    dacl: {"label": "Prise en charge des dACL", "description": "Le moteur refuse localement une autorisation exigeant un filtre impossible à installer.", "type": "boolean"},
    sgt: {"label": "Prise en charge des SGT", "description": "Une étiquette n’a d’effet que si la chaîne de traitement sait appliquer la matrice.", "type": "boolean"}
    }
  },
  ports: {
    title: "Interfaces",
    fields: {
    description: {"label": "Repère de brassage", "description": "Indique le site et la prise physique pour simplifier le rapprochement avec l’inventaire.", "type": "text"},
    up: {"label": "Interface active", "description": "Une coupure touche aussi le poste derrière un téléphone. Préfère une opération ciblée.", "type": "boolean"},
    auto: {"label": "Contrôle automatique", "description": "La désactivation simule un port forcé ouvert et supprime la décision par terminal.", "type": "boolean"},
    pae: {"label": "Rôle authenticator", "description": "Le commutateur relaie les réponses du supplicant par RADIUS.", "type": "boolean"},
    mab: {"label": "Secours par adresse MAC", "description": "Réserve cette possibilité aux matériels inventoriés sans supplicant utilisable.", "type": "boolean"},
    order: {"label": "Ordre des méthodes", "description": "Le moteur représente la première méthode disponible. Commence par dot1x pour préserver la preuve forte.", "type": "enum", "options": ["dot1x mab", "mab dot1x"]},
    mode: {"label": "Étape du déploiement", "description": "monitor laisse les données circuler sur échec. low applique le filtre préalable. closed bloque hors secours explicite.", "type": "enum", "options": ["monitor", "low", "closed"]},
    vlan: {"label": "VLAN de données initial", "description": "Ce réseau reçoit les équipements avant attribution dans les modes ouverts.", "type": "integer", "minimum": 1, "maximum": 4094},
    voice: {"label": "VLAN voix", "description": "Zéro supprime le domaine voix. Le résultat de la stratégie Téléphonie doit correspondre au VLAN annoncé.", "type": "integer", "minimum": 0, "maximum": 4094},
    domain: {"label": "Capacité du port", "description": "multi-domain sépare une identité voix et une identité données sur la prise du téléphone.", "type": "enum", "options": ["single-host", "multi-domain", "multi-auth"]},
    periodic: {"label": "Réauthentification locale", "description": "Le laboratoire retient la première échéance entre le minuteur local actif et la durée serveur.", "type": "boolean"},
    interval: {"label": "Période locale en secondes", "description": "Évite de synchroniser les renouvellements de tout le parc pendant une vente.", "type": "integer", "minimum": 1, "maximum": 86400},
    tx: {"label": "Période EAPOL en secondes", "description": "Un terminal silencieux peut retarder le recours à MAB. Mesure son temps de démarrage réel.", "type": "integer", "minimum": 1, "maximum": 65535},
    retries: {"label": "Relances d’identité", "description": "Estime le délai de silence à partir de la période et du nombre de relances.", "type": "integer", "minimum": 1, "maximum": 10},
    critical: {"label": "VLAN critique", "description": "Zéro désactive le secours. Le modèle applique BOOT sur indisponibilité RADIUS et jamais sur refus explicite.", "type": "integer", "minimum": 0, "maximum": 4094},
    pre: {"label": "Filtre avant admission", "description": "Choisis un filtre limité aux services nécessaires à la préparation du poste.", "type": "acl"}
    }
  },
  devices: {
    title: "Terminaux",
    fields: {
    online: {"label": "Équipement présent", "description": "Le test de présence précède toute demande d’authentification.", "type": "boolean"},
    owner: {"label": "Responsable du dossier", "description": "Identifie la personne qui peut attester le besoin et renouveler une exception.", "type": "text"},
    group: {"label": "Groupe résolu", "description": "Cette valeur simule le résultat de la consultation d’annuaire ou du registre des périphériques.", "type": "group"},
    method: {"label": "Profil de connexion", "description": "TLS désigne ici EAP-TLS machine. Utilisateur sélectionne EAP-TLS utilisateur. Aucun représente un équipement silencieux.", "type": "enum", "options": ["TLS", "Utilisateur", "TEAP", "PEAP", "Aucun"]},
    identity: {"label": "Principal présenté", "description": "Vérifie la forme du compte et sa correspondance avec le certificat choisi avant de changer la stratégie.", "type": "text"},
    profile: {"label": "Catégorie déclarée", "description": "Le type déclaré doit être cohérent avec les indices remontés pour un dossier MAC.", "type": "profile"},
    dhcp: {"label": "Empreinte DHCP observée", "description": "Le profilage donne un indice à confronter à l’étiquette physique. Il peut évoluer avec le micrologiciel.", "type": "profile"},
    lldp: {"label": "Annonce LLDP", "description": "Le laboratoire exige une annonce de téléphone pour le domaine voix en complément du dossier approuvé.", "type": "enum", "options": ["Station", "Telephone"]},
    registered: {"label": "Exception MAB approuvée", "description": "Active uniquement après vérification physique et validation du propriétaire.", "type": "boolean"},
    expires: {"label": "Fin de dérogation à J+", "description": "Cette date se mesure depuis le début de l’exercice. Une session déjà établie subsiste jusqu’au nouveau contrôle.", "type": "integer", "minimum": 0, "maximum": 365},
    approvedPort: {"label": "Prise autorisée", "description": "Un déplacement impose une nouvelle vérification du brassage avant modification du dossier.", "type": "port"},
    enabled: {"label": "Objet d’annuaire actif", "description": "Une feuille encore valide ne suffit pas à réactiver un compte suspendu.", "type": "boolean"},
    supplicant: {"label": "Service 802.1X actif", "description": "Vérifie le service filaire ou radio et le déploiement du profil dans le bon contexte.", "type": "boolean"},
    trust: {"label": "Autorité du service approuvée", "description": "Le magasin utilisé au démarrage doit déjà contenir la racine attendue.", "type": "boolean"},
    expected: {"label": "Nom du serveur autorisé", "description": "Compare au SAN DNS du serveur. Le SSID et le domaine de connexion ne remplacent pas ce nom.", "type": "dns"},
    validate: {"label": "Vérification du serveur", "description": "Impose le contrôle de la chaîne et du nom sans validation interactive improvisée.", "type": "boolean"},
    cert: {"label": "Feuille client disponible", "description": "Vérifie le magasin utilisé et la présence d’un candidat conforme au profil.", "type": "boolean"},
    key: {"label": "Clé privée utilisable", "description": "Le fournisseur de clés doit pouvoir signer pour le contexte courant.", "type": "boolean"},
    eku: {"label": "Usage Client Authentication", "description": "La sélection filtre les candidats selon leur usage étendu.", "type": "boolean"},
    days: {"label": "Échéance client à J+", "description": "Modélise une nouvelle émission après traitement par la PKI. Une date nulle indique une feuille expirée.", "type": "integer", "minimum": 0, "maximum": 3650},
    revoked: {"label": "Feuille révoquée", "description": "Une levée dans le laboratoire représente le remplacement de la feuille après traitement de l’incident.", "type": "boolean"},
    mapped: {"label": "Liaison forte au compte", "description": "Vérifie la liaison au bon objet d’annuaire avec l’équipe PKI.", "type": "boolean"},
    password: {"label": "Preuve interne PEAP correcte", "description": "Évite les essais répétés si le compte risque un verrouillage.", "type": "boolean"},
    userCert: {"label": "Seconde preuve TEAP valide", "description": "La preuve utilisateur complète la preuve machine et doit être liée au même échange.", "type": "boolean"},
    userGroup: {"label": "Groupe de la seconde identité", "description": "Le rôle commercial du scénario exige Ventes pour la seconde identité.", "type": "group"},
    pmf: {"label": "Pilote compatible PMF", "description": "Le réseau WPA3 strict impose la protection des trames de gestion robustes.", "type": "boolean"},
    wpa3: {"label": "Capacité WPA3-Enterprise", "description": "Valide le pilote et le profil avant de rechercher une erreur RADIUS.", "type": "boolean"},
    ssid: {"label": "Réseau enregistré", "description": "La casse et les caractères doivent correspondre à l’annonce du contrôleur.", "type": "text"},
    scope: {"label": "Magasin actif", "description": "Ordinateur avant connexion ou utilisateur après ouverture de session selon le profil.", "type": "enum", "options": ["Machine", "Utilisateur"]},
    lease: {"label": "Bail IP obtenu", "description": "Après un changement de VLAN, vérifie le renouvellement et la passerelle reçue.", "type": "boolean"}
    }
  },
  wifi: {
    title: "Contrôleur radio",
    fields: {
    address: {"label": "Source du contrôleur", "description": "Selon l’architecture, le contrôleur ou la borne peut émettre les demandes. Ici le contrôleur est le NAS.", "type": "ip"},
    key: {"label": "Secret radio", "description": "Utilise la déclaration wlc01 et une valeur propre au couple radio.", "type": "secret"},
    radius: {"label": "Service destiné au WLAN", "description": "Vérifie la route de gestion depuis le contrôleur jusqu’au serveur d’authentification.", "type": "ip"},
    ssid: {"label": "Nom annoncé", "description": "Le profil déployé doit correspondre au réseau prévu pour les employés.", "type": "text"},
    enabled: {"label": "Réseau diffusé", "description": "Un réseau désactivé empêche toute demande de la tablette.", "type": "boolean"},
    pmf: {"label": "PMF obligatoire", "description": "Le profil WPA3 strict exige cette protection des trames de gestion robustes.", "type": "boolean"},
    enterprise: {"label": "WPA3-Enterprise strict", "description": "Ce laboratoire représente la variante entreprise standard avec 802.1X.", "type": "boolean"},
    override: {"label": "Autorisation dynamique", "description": "Le contrôleur applique le VLAN proposé si cette option est active.", "type": "boolean"},
    coa: {"label": "Réception des CoA radio", "description": "Un changement dynamique doit atteindre le NAS qui détient réellement la session.", "type": "boolean"},
    account: {"label": "Comptabilité radio", "description": "Vérifie la présence de wlc01 dans les enregistrements associés à la tablette.", "type": "boolean"}
    }
  },
  policies: {
    title: "Stratégies",
    fields: {
    name: {"label": "Nom de la stratégie", "description": "Utilise un nom stable qui identifie le besoin métier dans les journaux.", "type": "text"},
    enabled: {"label": "Stratégie active", "description": "Une règle désactivée laisse les conditions suivantes être examinées.", "type": "boolean"},
    group: {"label": "Groupe attendu", "description": "Restreins la portée aux seuls objets autorisés pour ce rôle.", "type": "group"},
    media: {"label": "Support de connexion", "description": "LAN représente les prises câblées et WLAN les demandes du contrôleur.", "type": "enum", "options": ["LAN", "WLAN", "*"]},
    nas: {"label": "Client d’origine", "description": "Restreins la portée à un NAS précis lorsque le site le justifie.", "type": "enum", "options": ["sw-acces", "wlc01", "*"]},
    profile: {"label": "Profil requis", "description": "Le moteur enrichi peut exploiter un profil. Ne traite jamais cet indice seul comme une preuve forte.", "type": "profile"},
    start: {"label": "Début UTC inclus", "description": "Le moteur utilise une plage dans la journée UTC. Sépare les plages franchissant minuit.", "type": "integer", "minimum": 0, "maximum": 23},
    end: {"label": "Fin UTC exclue", "description": "À l’heure de fin la règle cesse de correspondre pour les nouvelles demandes.", "type": "integer", "minimum": 1, "maximum": 24},
    action: {"label": "Décision", "description": "Un refus explicite termine le traitement lorsque toutes les conditions sont réunies.", "type": "enum", "options": ["Accept", "Reject"]},
    method: {"label": "Contrainte de méthode", "description": "Un échec de contrainte sur la première règle applicable termine le traitement.", "type": "enum", "options": ["TLS", "Utilisateur", "PEAP", "TEAP", "MAB", "*"]},
    vlan: {"label": "VLAN demandé", "description": "Le serveur transmet un identifiant. Le NAS et la distribution doivent déjà connaître ce réseau.", "type": "integer", "minimum": 1, "maximum": 4094},
    acl: {"label": "Filtre dynamique", "description": "NONE représente l’absence de filtre téléchargeable dans le profil standard.", "type": "acl"},
    tag: {"label": "Groupe de sécurité", "description": "La valeur zéro supprime le marquage. Contrôle la matrice appliquée à destination.", "type": "tag"},
    timeout: {"label": "Session-Timeout en secondes", "description": "Le modèle relance la preuve à l’échéance. Vérifie le comportement du NAS réel et Termination-Action.", "type": "integer", "minimum": 1, "maximum": 86400}
    }
  },
  network: {
    title: "Dépendances",
    fields: {
    auth: {"label": "RADIUS accès", "description": "Trajet du NAS au port d’authentification puis retour de la réponse.", "type": "boolean"},
    account: {"label": "RADIUS comptabilité", "description": "Chemin indépendant de celui des demandes d’admission.", "type": "boolean"},
    coa: {"label": "Autorisation dynamique", "description": "Le serveur initie ce flux vers le NAS. Vérifie la règle dans ce sens.", "type": "boolean"},
    route: {"label": "Routage de gestion", "description": "Les deux NAS utilisent ici le même chemin vers le serveur.", "type": "boolean"},
    dns: {"label": "Résolution interne", "description": "Les recherches d’annuaire et les applications dépendent du DNS du site.", "type": "boolean"},
    dhcp: {"label": "Attribution d’adresse", "description": "Le modèle suppose qu’un nouveau bail est nécessaire après admission.", "type": "boolean"},
    ntp: {"label": "Horloges cohérentes", "description": "Désactiver ce paramètre simule une dérive déjà suffisante pour rompre TLS.", "type": "boolean"},
    ad: {"label": "Accès à SRV-AD01", "description": "Le serveur doit joindre l’annuaire même si son certificat reste valide.", "type": "boolean"},
    crl: {"label": "Publication de révocation", "description": "Le serveur doit récupérer une information valide depuis le réseau de gestion.", "type": "boolean"},
    payment: {"label": "Passerelle monétique", "description": "Le test de paiement est synthétique et ne génère aucune transaction bancaire.", "type": "boolean"},
    voice: {"label": "Service téléphonique", "description": "Le trajet voix est traité séparément des données du poste raccordé.", "type": "boolean"},
    print: {"label": "Serveur d’impression", "description": "Le test représente le trafic autorisé entre la file et le périphérique.", "type": "boolean"},
    crm: {"label": "Application commerciale", "description": "Compare le résultat de Thomas avec celui du poste derrière le téléphone.", "type": "boolean"},
    tickets: {"label": "Gestion des tickets", "description": "Le service de Léa permet de valider la séparation du WLAN.", "type": "boolean"},
    admin: {"label": "Bastion de gestion", "description": "La prise inconnue doit échouer à ce test même si le serveur ne répond plus.", "type": "boolean"}
    }
  }
};

const nav={
 'Tableau de bord':{home:'Vue d’ensemble',matrix:'Droits effectifs'},
 'Visibilité contextuelle':{sessions:'Sessions',inventory:'Inventaire',devices:'Terminaux',audit:'Conformité'},
 'Opérations':{logs:'Journaux',account:'Comptabilité',counters:'Compteurs',trace:'Décision',packets:'Messages',flow:'Test de flux',history:'Historique'},
 'Stratégie':{policies:'Stratégies',coverage:'Couverture',filters:'Segmentation',exceptions:'Dérogations MAB'},
 'Administration':{server:'Service RADIUS',clients:'Clients RADIUS',switch:'Commutateur',ports:'Interfaces',wifi:'Contrôleur Wi-Fi',network:'Dépendances',backup:'Sauvegardes'},
 'Centres de travail':{rollout:'Déploiement',outage:'Perte du serveur',dependencies:'Sensibilité',forecast:'Projection',calendar:'Échéances',notes:'Main courante'},
 'Atelier':{faults:'Incidents',commands:'Guide CLI',guide:'Procédures',dictionary:'Paramètres'}
}
const titles=Object.assign({},...Object.values(nav),{device:'Dossier du terminal',event:'Détail de l’événement',policy:'Stratégie réseau',port:'Interface',client:'Client RADIUS',fault:'Fiche de panne',compare:'Comparaison',resource:'Profil de trafic',case:'Procédure',activity:'Chronologie',tests:'Recette',settings:'Configuration active'})
const esc=s=>String(s??'—').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[x]))
const button=(label,action,value='',kind='')=>'<button type="button" class="nc-button '+(kind?'nc-'+kind:'')+'" data-command="'+esc(action)+'" data-value="'+esc(value)+'">'+esc(label)+'</button>'
const link=(text,path)=>button(text,'go',path,'link')
const badge=(label,state)=>'<span class="nc-badge nc-'+(state===undefined?'neutral':state?'ok':'bad')+'">'+esc(label)+'</span>'
const verdict=(state,yes='Conforme',no='À vérifier')=>badge(state?yes:no,state)
const heading=(label,description='')=>'<header class="nc-heading"><h3>'+esc(label)+'</h3>'+(description?'<p>'+esc(description)+'</p>':'')+'</header>'
const panel=(label,content,description='')=>'<section class="nc-panel">'+heading(label,description)+content+'</section>'
const notice=(msg,kind='info')=>'<aside class="nc-notice nc-'+kind+'">'+esc(msg)+'</aside>'
const toolbar=(...items)=>'<div class="nc-toolbar">'+items.join('')+'</div>'
const cards=items=>'<div class="nc-cards">'+items.map(([label,value,description,path])=>'<article class="nc-card"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong><small>'+esc(description)+'</small>'+(path?link('Examiner',path):'')+'</article>').join('')+'</div>'
const fields=data=>'<dl class="nc-values">'+Object.entries(data).map(([name,value])=>'<div><dt>'+esc(name)+'</dt><dd>'+esc(Array.isArray(value)?value.join(', '):typeof value==='boolean'?value?'Oui':'Non':value)+'</dd></div>').join('')+'</dl>'
const code=text=>'<pre class="nc-code">'+esc(text)+'</pre>'
const deviceLink=d=>link(d.name,'device/'+d.id)
const summary=(label,body,open=false)=>'<details class="nc-details" '+(open?'open':'')+'><summary>'+esc(label)+'</summary>'+body+'</details>'
const textCell=(value)=>'<span class="nc-cell">'+esc(value)+'</span>'
const humanTime=seconds=>{
 if(seconds==null)return 'Sans échéance'
 const t=Math.abs(seconds),values=[[86400,'j'],[3600,'h'],[60,'min'],[1,'s']]
 const [scale,unit]=values.find(([limit])=>t>=limit)||values.at(-1)
 return (seconds<0?'−':'')+Math.floor(t/scale)+' '+unit
}
function table(headers,rows,options={}){
 const cols=headers.split('|')
 if(!rows.length)return '<p class="nc-empty">'+esc(options.empty||'Aucune entrée pour ce périmètre.')+'</p>'
 const filter=options.search??rows.length>4
 return '<div class="nc-dataset">'+(filter?'<div class="nc-search"><label><span>Filtrer</span><input type="search" placeholder="Nom, adresse, état…" autocomplete="off"></label><output aria-live="polite">'+rows.length+' lignes</output></div>':'')+'<div class="nc-scroll" tabindex="0" role="region" aria-label="'+esc(options.caption||cols.join(', '))+'"><table><thead><tr>'+cols.map((name,i)=>'<th scope="col" aria-sort="none">'+button(name,'sort',i,'sort')+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+(typeof value==='string'&&/^<(?:button|span|div|strong|code|small)/.test(value)?value:esc(value))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></div>'
}
function options(values,value){
 return values.map(item=>{const [key,label]=Array.isArray(item)?item:[item,item];return '<option value="'+esc(key)+'" '+(String(key)===String(value)?'selected':'')+'>'+esc(label)+'</option>'}).join('')
}
function select(label,name,values,value){
 return '<label class="nc-select">'+esc(label)+'<select name="'+esc(name)+'">'+options(values,value)+'</select></label>'
}
const deviceSelect=(L,id)=>select('Terminal','device',N.list(L).map(d=>[d.id,d.name+' · '+N.port(L,d).name]),id)
const submit=label=>'<button type="submit" class="nc-button nc-primary">'+esc(label)+'</button>'
const form=(action,body,extra='')=>'<form class="nc-form" data-form="'+esc(action)+'" '+extra+'>'+body+'<div class="nc-error" role="alert"></div></form>'
const ref=(L,type,id)=>type==='policies'?L.policies.find(r=>r.id===Number(id)):id!==undefined?L[type][id]:L[type]
function valuesFor(L,scope,field){
 const lists={acl:Object.keys(L.acls),tag:Object.keys(L.tags),port:Object.keys(L.ports).filter(x=>x!=='0'),profile:['Poste','Imprimante','Téléphone','Caisse','Tablette','Inconnu','Ancien'],group:['Infra','Ventes','Parc','Boutique','Externe','Support','Héritage','Double']}
 if(scope==='policies'){lists.profile.unshift('*');lists.group.unshift('*')}
 return field.options||lists[field.type]
}
function fieldInput(L,type,key,value,field){
 const attrs=' name="'+esc(key)+'" ',values=valuesFor(L,type,field)
 let input
 if(field.type==='boolean')input='<input type="checkbox" '+attrs+(value?' checked':'')+'>'
 else if(values)input='<select '+attrs+'>'+options(values,value)+'</select>'
 else if(field.type==='secret')input='<input type="password" '+attrs+' autocomplete="new-password" placeholder="Inchangé" maxlength="80">'
 else if(field.type==='integer')input='<input type="number" '+attrs+' required min="'+field.minimum+'" max="'+field.maximum+'" value="'+esc(value)+'">'
 else input='<input type="text" '+attrs+' required maxlength="'+(field.type==='vlans'?20480:160)+'" value="'+esc(value)+'" autocomplete="off">'
 return '<label class="nc-field nc-type-'+field.type+'"><span>'+esc(field.label)+'</span>'+input+'<small>'+esc(field.description)+'</small></label>'
}
function editor(L,type,id,keys){
 const target=ref(L,type,id),section=schema[type]
 if(!target)return notice('Ce dossier n’existe plus. Recharge la liste.','warning')
 const groups=Object.entries(section.fields).filter(([key])=>!keys||keys.includes(key))
 return form('edit','<div class="nc-grid">'+groups.map(([key,f])=>fieldInput(L,type,key,target[key],f)).join('')+'</div>'+toolbar(submit('Examiner les changements'),button('Annuler les saisies','reset')),'data-type="'+type+'" '+(id===undefined?'':'data-id="'+esc(id)+'"'))
}
function readEditor(L,formEl){
 const {type,id}=formEl.dataset,target=ref(L,type,id),data={}
 for(const [key,f] of Object.entries(schema[type].fields)){
 const control=formEl.elements.namedItem(key)
 if(!control)continue
 let value=control.value.trim()
 const invalid=message=>{control.focus();throw new Error(f.label+' — '+message)}
 if(f.type==='boolean')value=control.checked
 else if(f.type==='secret'){
 if(!value)continue
 if(value.length<4||value.length>80)invalid('Choisis une valeur fictive de 4 à 80 caractères.')
 }else if(!value)invalid('Champ obligatoire.')
 else if(f.type==='integer'){
 value=Number(value)
 if(!Number.isInteger(value)||value<f.minimum||value>f.maximum)invalid('Valeur entière attendue entre '+f.minimum+' et '+f.maximum+'.')
 }else if(f.type==='ip'){
 const parts=value.split('.')
 if(parts.length!==4||!parts.every(x=>/^(0|[1-9]\d{0,2})$/.test(x)&&+x<=255)||+parts[0]===0||+parts[0]>=224||+parts[0]===127)invalid('Adresse IPv4 unicast attendue.')
 }else if(f.type==='dns'){
 if(value.length>253||!value.includes('.')||!value.split('.').every(x=>/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(x)))invalid('Nom DNS complet attendu sans protocole ni port.')
 value=value.toLowerCase()
 }else if(f.type==='vlans'){
 const entries=value.split(',').map(x=>x.trim())
 if(entries.some(x=>!/^\d+$/.test(x)||+x<1||+x>4094))invalid('Liste de VLAN entre 1 et 4094 séparés par des virgules.')
 value=[...new Set(entries.map(Number))].sort((a,b)=>a-b)
 }else if(f.type==='port'||f.type==='tag')value=Number(value)
 else if(/[<>]/.test(value))invalid('Les chevrons sont réservés.')
 if(JSON.stringify(target[key])!==JSON.stringify(value))data[key]=value
 }
 const next={...target,...data}
 if(type==='policies'){
 if(next.start>=next.end)throw new Error('La fin UTC doit suivre le début. Utilise deux stratégies pour franchir minuit.')
 if(L.policies.some(r=>r.id!==next.id&&r.name.toLowerCase()===next.name.toLowerCase()))throw new Error('Ce nom de stratégie existe déjà.')
 }
 if(type==='clients'&&Object.values(L.clients).some(c=>c!==target&&c.ip===next.ip))throw new Error('Cette adresse appartient déjà à un client RADIUS.')
 if(!Object.keys(data).length)throw new Error('Aucun changement à enregistrer.')
 return world=>Object.assign(ref(world,type,id),data)
}
function differences(delta){
 return table('Chemin|Avant|Après',delta.map(x=>[textCell(x.path),textCell(x.before),textCell(x.after)]),{empty:'Configurations identiques.'})
}
function preview(L,report){
 const names=items=>items.map(x=>x.service).join(', ')||'—'
 return notice('Avant validation, compare les services interrompus immédiatement et les droits prévus à la prochaine admission. Les sessions restent en place après enregistrement.')+differences(report.delta)+
 cards([['Changements',report.delta.length,'Propriétés différentes'],['Effet immédiat',report.immediate.length,'Terminaux perdant un flux'],['Écarts après reprise',report.risks.length,'Y compris les écarts préexistants']])+
 table('Terminal|Décision future|Perte immédiate|Métier manquant|Droit excessif|Rétabli',report.observations.map(x=>[textCell(L.devices[x.device].name),badge(x.after.reason,x.after.authorized),names(x.interrupted),names(x.critical),names(x.exposed),names(x.restored)]))
}
function shortcuts(d){
 return toolbar(deviceLink(d),link('Décision','trace/'+d.id),link('Messages','packets/'+d.id),link('Flux','flow/'+d.id),link('Historique','history/'+d.id),link('Audit','audit/'+d.id),button('Réauthentifier','retry',d.id,'primary'),button('CoA','coa',d.id),button('Déconnecter','disconnect',d.id,'danger'))
}
function overview(L){
 const all=N.inventory(L),authorized=all.filter(x=>x.session?.authorized),excess=all.filter(x=>x.excess.length),missing=all.filter(x=>x.missing.length)
 const changed=all.filter(x=>x.change.length)
 const priority=all.filter(x=>!x.compliant)
 return cards([['Autorisés',authorized.length+' / '+all.length,'Sessions installées','sessions'],['Accès manquants',missing.length,'Services attendus injoignables','matrix'],['Droits excessifs',excess.length,'Terminaux à restreindre','audit'],['Dérive',changed.length,'Sessions à rapprocher','inventory']])+
 panel('Prises du pilote','<div class="nc-rack">'+Object.values(L.ports).map(p=>{
 const group=all.filter(x=>x.port===p.name)
 return '<button type="button" class="nc-jack nc-'+(group.every(x=>x.compliant)?'healthy':'attention')+'" data-command="go" data-value="'+(p.number?'port/'+p.number:'wifi')+'"><strong>'+esc(p.number||'Wi-Fi')+'</strong><span>'+esc(p.mode)+'</span><small>'+group.length+' identité'+(group.length>1?'s':'')+'</small></button>'
 }).join('')+'</div>','Sélectionne une prise pour lire sa configuration. Le port 4 dessert deux équipements.')+
 panel('Points à examiner',table('Équipement|Session|Écart|Diagnostic',priority.map(x=>[deviceLink(L.devices[x.device]),x.session?.reason||'Absente',textCell([...x.excess.map(y=>'Excès '+y),...x.missing.map(y=>'Manque '+y),...x.change.map(y=>y.path)].join(', ')||'Admission à contrôler'),link('Analyser','trace/'+x.device)]),{empty:'Les accès métier correspondent au périmètre attendu pour les dix dossiers.'}))+
 panel('Accès rapides',toolbar(link('Clients RADIUS','clients'),link('Stratégies réseau','policies'),link('Journaux','logs'),link('Planifier une vague','rollout'),link('Guide de prise en main','guide')))+
 notice('Console pédagogique unifiée. Les pages de gestion du parc, de commutation et les extensions NAC dépassent le périmètre de la console NPS native. Les secrets sont fictifs.')
}
function sessionsPage(L){
 return toolbar(button('Relancer tout le pilote','all','','danger'),link('Comptabilité','account'),link('Échéances','calendar'))+
 table('Terminal|Port|Domaine|État local|Méthode|VLAN|Filtre|SGT|Session|Opération',N.list(L).map(d=>{
 const r=L.sessions[d.id]
 return [deviceLink(d),N.port(L,d).name,d.voice?'VOICE':'DATA',r?verdict(r.authorized,'Autorisé',r.reason):badge('Absente'),r?.method,r?.vlan||'—',r?.acl,r?.tag,link(r?.sid||'Historique','history/'+d.id),toolbar(button('Relancer','retry',d.id),button('CoA','coa',d.id))]
 }))+
 notice('Le VLAN affiché est celui des données effectivement accessibles dans le modèle. En observation, un terminal refusé peut conserver un VLAN local.')
}
function inventoryPage(L){
 return table('Terminal|Responsable|Session active|Prochaine preuve|Écarts|Prochain contrôle',N.inventory(L).map(x=>[deviceLink(L.devices[x.device]),textCell(x.owner),x.session?.reason||'Aucune',x.planned.reason,link(x.change.length+' différence(s)','trace/'+x.device),humanTime(x.renewal)]))+
 panel('Comparaison par terminal',N.inventory(L).filter(x=>x.change.length).map(x=>summary(x.name,differences(x.change)+shortcuts(L.devices[x.device]))).join('')||notice('Aucune divergence entre les paramètres calculés et les sessions courantes.'))
}
function auditPage(L,id){
 if(id&&L.devices[id]){
 const d=L.devices[id],checks=N.audit(L,d)
 return shortcuts(d)+panel('Contrôles de '+d.name,table('Contrôle|État|Interprétation|Accès',checks.map(x=>[x.name,verdict(x.ok),textCell(x.details),link('Ouvrir',x.route)])))
 }
 return panel('Contrôles par identité',table('Terminal|Contrôles réussis|À examiner|Fiche',N.list(L).map(d=>{
 const checks=N.audit(L,d),fails=checks.filter(x=>!x.ok)
 return [deviceLink(d),verdict(!fails.length,'Tous réussis',(checks.length-fails.length)+' / '+checks.length),textCell(fails.map(x=>x.name).join(' · ')||'Aucune anomalie'),link('Détail','audit/'+d.id)]
 })))+notice('La conformité couvre la politique future, les droits courants et la comptabilité. Un témoin inconnu refusé est attendu sur la prise 7.')
}
function matrixPage(L){
 const services=Object.keys(N.services)
 return panel('Services accessibles',table(['Équipement',...services].join('|'),N.list(L).map(d=>[deviceLink(d),...services.map(name=>{
 const flow=N.flow(L,d,name),base=services.indexOf(name)<4,expected=d.id!==7&&d.service===name
 return '<span class="nc-matrix" title="'+esc(flow.blocker)+'">'+badge(flow.ok?'Oui':'Non',base?undefined:flow.ok===expected)+'</span>'
 })])),'Les quatre premières colonnes décrivent la préparation. Les autres sont comparées au besoin du dossier.')+
 panel('Recette du pilote',toolbar(button('Tester tous les services métier','testAll'),link('Revoir les résultats','tests')), 'Chaque sonde produit une observation datée associée à la session courante.')
}
function devicePage(L,d){
 const r=L.sessions[d.id],p=N.port(L,d)
 const groups={
 'Identité et parc':['online','owner','group','identity','enabled','lease'],
 'Profil 802.1X':['method','supplicant','validate','trust','expected','scope'],
 'Certificat et preuves':['cert','key','eku','days','revoked','mapped','password','userCert','userGroup'],
 'Dérogation MAB':['registered','expires','approvedPort','profile','dhcp','lldp']
 }
 if(d.wifi)groups['Association radio']=['pmf','wpa3','ssid']
 return shortcuts(d)+cards([['Adresse',d.mac,d.kind],['Prise',p.name,d.voice?'Voix':'Données',d.wifi?'wifi':'port/'+p.number],['Session',r?.sid||'Absente',r?.reason||'Aucune tentative'],['Besoin',d.service,d.owner,'flow/'+d.id]])+
 notice('Chaque volet s’enregistre séparément. Après validation, relance uniquement la session concernée pour observer la nouvelle décision.')+
 Object.entries(groups).map(([name,keys],i)=>summary(name,editor(L,'devices',d.id,keys),i===0)).join('')
}
function clientsPage(L){
 return panel('Relations de confiance',table('Nom|Source déclarée|Source attendue|État|Intégrité|CoA|Comptabilité',Object.values(L.clients).map(c=>{
 const radio=c.name===N.radio,source=radio?L.wifi.address:L.switch.source==='Vlan20'?L.switch.address:'10.10.0.11'
 return [link(c.name,'client/'+c.name),c.ip,source,verdict(c.enabled&&c.ip===source,'Reconnu','Incohérent'),verdict(c.integrity),verdict(c.coa,'Oui','Non'),verdict(c.account,'Oui','Non')]
 })),'La source du paquet détermine la déclaration utilisée. Les postes de travail ne sont pas les clients RADIUS de cette architecture.')+
 panel('Comparer les deux côtés',toolbar(link('Commutateur','switch'),link('Contrôleur','wifi'),link('Compteurs','counters'),link('Journaux','logs')))
}
function clientPage(L,id){
 const c=L.clients[id],a=id===N.host?L.switch:L.wifi
 return panel(c.name,fields({'Serveur visé':a.radius,'Service attendu':L.server.ip,'Secret concordant':c.key===a.key,'Clé dynamique concordante':c.key===(a.coaKey||a.key),'Requêtes enregistrées':N.radiusCounters(L,id).requests})+toolbar(link('Configuration du NAS',id===N.host?'switch':'wifi'),link('Événements','logs')))+panel('Modifier la déclaration',editor(L,'clients',id))
}
function policiesPage(L){
 const inspection=N.inspectRules(L)
 return toolbar(button('Nouvelle stratégie','newPolicy','','primary'),link('Détecter les conflits','coverage'),link('Filtres et groupes','filters'))+
 table('Ordre|Stratégie|Portée|Méthode|Décision|VLAN|dACL|SGT|Alertes|Priorité',L.policies.map((r,i)=>[i+1,link(r.name,'policy/'+r.id),textCell([r.group,r.media,r.profile].join(' · ')),r.method,r.enabled?badge(r.action,r.action==='Accept'):badge('Inactive'),r.vlan,r.acl,r.tag,inspection[i].issues.length,toolbar(button('Monter','up',r.id),button('Descendre','down',r.id))]))+
 notice('Le serveur retient la première règle dont toutes les conditions sont vraies. Une contrainte de méthode incompatible termine alors la demande. Les commandes de priorité portent sur l’ordre enregistré même si tu tries le tableau.')
}
function policyPage(L,id){
 const row=N.inspectRules(L).find(x=>x.id===+id)
 if(!row)return notice('Stratégie supprimée.')
 const r=row.rule
 return toolbar(link('Retour à la liste','policies'),button('Dupliquer','clone',id),button('Supprimer','remove',id,'danger'))+
 row.issues.map(x=>notice(x.label+' · '+x.details,'warning')).join('')+
 panel(r.name,editor(L,'policies',r.id))+
 panel('Attributs projetés',fields({'Tunnel-Type':'VLAN (13)','Tunnel-Medium-Type':'IEEE-802 (6)','Tunnel-Private-Group-ID':String(r.vlan),'Session-Timeout':r.timeout,'Extension filtre':r.acl,'Extension groupe':r.tag}),'Ces valeurs ne sont transmises que sur accord. Les deux extensions exigent un équipement compatible.')
}
function coveragePage(L){
 return panel('Sélection théorique',table('Stratégie|Candidats|Retenus|Masquage par une autre règle|Contraintes en échec',N.coverage(L).map(x=>[link(x.rule.name,'policy/'+x.rule.id),textCell(x.eligible.join(', ')),textCell(x.wins.join(', ')),textCell(x.shadow.map(y=>y.name+' → '+y.by).join(', ')),textCell(x.conflicts.join(', '))])),'Le calcul examine les conditions même pour une identité dont la preuve échouerait plus tôt.')+
 panel('Analyse de configuration',table('Stratégie|Contrôle|Diagnostic',N.inspectRules(L).flatMap(x=>x.issues.map(y=>[link(x.rule.name,'policy/'+x.id),y.label,textCell(y.details)])),{empty:'Aucun conflit connu sur cette configuration.'}))
}
function filtersPage(L){
 return [['acls','Filtres de services','Le profil NONE laisse tout passer à ce niveau. Le filtre BOOT doit rester limité à la préparation.'],['segments','Routage par VLAN','Les services de préparation sont traités séparément du routage métier.'],['tags','Matrice des groupes','Le groupe 0 modélise une session sans étiquette.']].map(([key,title,desc])=>panel(title,table('Identifiant|Services|Stratégies associées',Object.entries(L[key]).map(([id,services])=>[link(id,'resource/'+key+'/'+id),textCell(services.join(', ')||'Aucun'),textCell(L.policies.filter(r=>String(r[{acls:'acl',segments:'vlan',tags:'tag'}[key]])===id).map(r=>r.name).join(', '))])),desc)).join('')
}
function resourcePage(L,key,id){
 const current=L[key][id],names=Object.keys(N.services)
 return panel('Profil '+id,form('resource','<div class="nc-checks">'+['*',...(key==='acls'?names:names.slice(4))].map(x=>'<label><input type="checkbox" name="services" value="'+esc(x)+'" '+(current.includes(x)?'checked':'')+'>'+esc(x==='*'?'Tous les services':x)+'</label>').join('')+'</div>'+submit('Examiner la modification'),'data-key="'+esc(key)+'" data-id="'+esc(id)+'"'),'Une sélection vide bloque tout à cette étape. Un changement de matrice ou de filtre local peut affecter les sessions présentes immédiatement.')
}
function portsPage(L){
 return table('Interface|Description|Lien|Mode|PAE|MAB|VLAN|Voix|Hôtes|Identités',Object.values(L.ports).filter(p=>p.number).map(p=>[link(p.name,'port/'+p.number),textCell(p.description),verdict(p.up,'Actif','Coupé'),p.mode,verdict(p.pae,'Actif','Inactif'),badge(p.mab?'Oui':'Non'),p.vlan,p.voice||'—',p.domain,toolbar(...N.list(L).filter(d=>d.port===p.number).map(deviceLink))]))+toolbar(link('Planifier les vagues','rollout'),link('Contrôle global','switch'))
}
function portPage(L,id){
 const p=L.ports[id],devices=N.list(L).filter(d=>d.port===p.number)
 return toolbar(...devices.map(deviceLink),button('Relancer cette prise','port',p.number))+
 summary('Configuration CLI',code(N.cli.interfaceConfig(p)))+
 panel('Délais estimés',table('Équipement|Silence EAPOL|Budget UDP|Total indicatif',devices.map(d=>{
 const b=N.transportBudget(L,d);return [d.name,humanTime(b.silence),humanTime(b.udp),humanTime(b.worst)]
 })),'Estimation simplifiée hors temporisations propres au client et délais de traitement.')+
 panel(p.name,editor(L,'ports',p.number))
}
function exceptionsPage(L){
 return table('Dossier|Propriétaire|Profil déclaré|Indices|Prise validée|Reste|Éligibilité',N.list(L).filter(d=>d.registered||d.method==='Aucun'||N.port(L,d).mab).map(d=>[deviceLink(d),textCell(d.owner),d.profile,d.dhcp+' · '+d.lldp,d.approvedPort,humanTime(d.expires*86400-L.time),verdict(N.registered(L,d),'Validé','Non validé')]))+
 notice('La disponibilité de MAB sur une prise ne vaut pas inscription du terminal. Vérifie le dossier, la durée de dérogation et les services accordés au prochain contrôle.')
}

function serverPage(L){
 return cards([
 ['Moteur',L.server.platform,'Profil de capacité','dictionary/server'],
 ['Accès','UDP '+L.server.auth,'Du NAS au serveur','clients'],
 ['Comptabilité','UDP '+L.server.acct,'Transport indépendant','account'],
 ['Certificat',L.server.name,'Nom réellement présenté','calendar']
 ])+panel('Service et annuaire',editor(L,'server',undefined,['up','ip','auth','acct','account','dynamic','platform','integrity','ad']))+
 panel('Preuves et validation',editor(L,'server',undefined,['cert','days','eku','name','issuer','crl','tls','peap','teap','mab','strict']))
}
function switchPage(L){
 return toolbar(link('Interfaces','ports'),link('Clients RADIUS','clients'),link('Guide CLI','commands'))+
 summary('Configuration active du commutateur', code(N.cli.config(L)),true)+
 panel('AAA et transport',editor(L,'switch',undefined,['address','source','radius','key','auth','acct','aaa','system','login','authorize','account','update','timeout','retransmit']))+
 panel('Autorisation dynamique et distribution',editor(L,'switch',undefined,['coa','coaKey','vlans','trunk','dacl','sgt']))
}
function wifiPage(L){
 return panel('Association et autorisation',editor(L,'wifi'),'L’association et la négociation radio précèdent RADIUS. Une erreur de PMF peut ne produire aucune demande sur le serveur.')+
 panel('Terminaux de la cellule',toolbar(...N.list(L).filter(d=>d.wifi).map(deviceLink),link('Déclaration du contrôleur','client/'+N.radio)))
}
function devicesPage(L){
 return table('Terminal|Adresse|Propriétaire|Contexte|Preuve attendue|Segment effectif',N.list(L).map(d=>[
 deviceLink(d),d.mac,textCell(d.owner),d.scope,d.method,L.sessions[d.id]?.vlan||'—'
 ]))
}
function networkPage(L){
 return panel('Trajets et services',editor(L,'network'),'Ces interrupteurs représentent la santé des dépendances du laboratoire. Ils permettent de distinguer transport RADIUS, validation et connectivité applicative.')+
 toolbar(link('Sensibilité aux pannes','dependencies'),link('Tester un flux','flow'))
}
const dateLabel=e=>e.date+' UTC'
const replyBadge=v=>/^(Access-Accept|CoA-ACK|Disconnect-ACK)$/.test(v)?badge(v,true):/^(Access-Reject|Timeout|CoA-NAK|Disconnect-NAK)$/.test(v)?badge(v,false):v
const eventLink=e=>link('#'+e.id,'event/'+e.id)
const logTypes=['Admission','Accounting','CoA','Sonde','Fin','CLI','Configuration','Sauvegarde','Restauration','Note','Horloge']
function logsPage(L,kind){
 const events=L.ev.slice().reverse().filter(e=>!kind||e.type===kind)
 return toolbar(link('Tous','logs'),...logTypes.map(type=>link(type,'logs/'+type)))+
 panel('Journal du pilote',table('N°|Date|Type|Terminal|Réponse|Motif|Session',events.map(e=>[
 eventLink(e),dateLabel(e),e.type,e.device?deviceLink(L.devices[e.device]):'—',replyBadge(e.reply||e.code||e.status),
 e.reason||e.blocker||e.cause||e.name||'—',e.sid||e.session
 ])), 'Les événements sont en UTC. Les codes du simulateur figurent dans Motif et les correspondances NPS dans la fiche d’admission.')
}
function eventPage(L,e){
 const d=L.devices[e.device]
 return toolbar(link('Retour au journal','logs'),...(d?[deviceLink(d),link('Historique','history/'+d.id)]:[]))+
 panel('Événement '+e.id,fields({
 Horodatage:dateLabel(e),Catégorie:e.type,Terminal:d?.name,Session:e.session||e.sid,
 Résultat:e.reply||e.code||e.status||e.reason
 }))+
 (e.type==='Admission'?panel('Décision RADIUS',decisionFields(e),N.reason(e))+traceSteps(e):panel('Données consignées',fields(Object.fromEntries(Object.entries(e).filter(([k,v])=>!['date','id','type','time'].includes(k)&&typeof v!=='object')))))
}
function accountPage(L,id){
 const rows=N.accountingReport(L).filter(row=>!id||String(row.device)===id)
 const device=L.devices[id]
 const report=device?N.accountingTransport(L,device):null
 return toolbar(link('Tous les terminaux','account'),link('Enregistrements bruts','logs/Accounting'),link('Paramètres des NAS','switch'))+
 panel('Sessions comptabilisées',table('Identifiant|Terminal|NAS|Start|Interim|Stop|Durée|État',rows.map(row=>[
 link(row.session,'history/'+row.device),link(L.devices[row.device].name,'account/'+row.device),row.nas,
 row.start??'—',row.updates,row.stop??'—',humanTime(row.duration),
 row.orphan?badge('Incomplète',false):badge(row.live?'En cours':'Terminée',true)
 ])),'La table exprime Start et Stop en secondes depuis l’origine du laboratoire. Le lien d’identifiant ouvre l’historique, avec les dates UTC et les causes de clôture.')+
 panel('Diagnostic du suivi',table('Terminal|NAS|Session|Start enregistré|Mises à jour|Premier défaut actuel',N.list(L).map(d=>{
 const r=N.accountingTransport(L,d)
 return [link(d.name,'account/'+d.id),N.nas(L,d).name,r.session?.sid,
 r.session?.authorized?verdict(r.started,'Oui','Absent'):badge('Sans admission'),
 r.updates,textCell(r.firstBreak||'Trajet disponible')]
 })),'Le trajet est réévalué avec les réglages actuels. Un trajet redevenu disponible ne recrée pas le Start d’une ancienne session.')+
 (report?panel('Transport comptable · '+device.name,table('Contrôle|État|Interprétation',report.path.map(x=>[
 x.label,verdict(x.ok,'Disponible','À corriger'),textCell(x.detail)
 ]),{search:false})+toolbar(deviceLink(device),link('Historique','history/'+device.id))):'')
}
const counterLabels={attempts:'Tentatives',requests:'Demandes',local:'Avant RADIUS',accept:'Accords',reject:'Refus',timeout:'Sans réponse',abandon:'Abandons TLS',installed:'Installées',accounting:'Comptabilité',starts:'Start',stops:'Stop',updates:'Interim-Update'}
function countersPage(L){
 return toolbar(link('Journaux','logs'),link('Interfaces','ports'))+
 Object.values(L.clients).map(c=>panel(c.name,fields(Object.fromEntries(Object.entries(N.radiusCounters(L,c.name)).map(([k,v])=>[counterLabels[k],v]))),'Compteurs dérivés de la fenêtre conservée dans le journal du simulateur.')).join('')
}
function decisionFields(r){
 return fields({
  NAS:r.nas,Source:r.src,Interface:r.port,Identité:r.identity,Méthode:r.method,
  Politique:r.rule,Réponse:r.reply,Motif:r.reason,Autorisé:r.authorized,
  'VLAN demandé':r.assigned?.vlan,'VLAN effectif':r.vlan||'Aucun',dACL:r.acl,
  SGT:r.tag,'Durée annoncée':humanTime(r.timeout),Comptabilisé:r.account
 })
}
const traceSteps=r=>panel('Chaîne de décision',table('Étape|Sortie|Code sur échec',r.steps.map(x=>[x.stage,verdict(x.ok,'Franchie','Arrêt'),x.ok?'—':x.code]),{search:false}))
function tracePage(L,d){
 const current=L.sessions[d.id],planned=N.evaluate(L,d)
 const strategy=N.matchRules(L,d)
 return shortcuts(d)+panel('Décision calculée',decisionFields(planned),N.reason(planned))+
 (current?summary('Session installée '+current.sid,decisionFields(current)+traceSteps(current)):'')+
 traceSteps(planned)+panel('Ordre des stratégies',table('Stratégie|Conditions manquantes|Sélection|Contrainte',strategy.map(s=>[
 link(s.rule.name,'policy/'+s.rule.id),textCell(Object.keys(s.conditions).filter(k=>!s.conditions[k]).join(', ')||'—'),
 verdict(s.winner,'Retenue','Écartée'),verdict(s.methodOK,'Compatible','Incompatible')
 ])))
}
function packetsPage(L,d){
 const r=L.sessions[d.id]||N.evaluate(L,d)
 const packets=N.packets(L,r)
 return shortcuts(d)+panel('Échange résumé',packets.map((m,i)=>summary((i+1)+' · '+m.from+' → '+m.to+' · '+m.label,fields(m.attributes),i===0)).join('')||notice('Aucune demande émise pour cette tentative.'),'Reconstruction pédagogique de l’échange. Elle masque les valeurs d’intégrité et ne représente ni les retransmissions ni la fragmentation TLS.')
}
function flowPage(L,d,service){
 const target=Object.hasOwn(N.services,service)?service:d.service
 const result=N.flow(L,d,target)
 return shortcuts(d)+panel('Sonde liée à la session',form('probe',
 select('Service','service',Object.keys(N.services),target)+submit('Tester la destination'),
 'data-id="'+d.id+'"'),'Le modèle vérifie la session, le filtre, le transport VLAN, la matrice SGT et les dépendances applicatives.')+
 panel('Trajet vers '+target,fields({Session:L.sessions[d.id]?.sid,Résultat:result.ok?'Accessible':'Bloqué',Rupture:result.blocker})+
 table('Étape|Valeur examinée|Verdict',result.path.map(step=>[
 step.name,textCell(step.value),verdict(step.pass,'Franchie','Bloquée')
 ]),{search:false}),'L’analyse s’arrête à la première rupture. Relance le test après correction pour atteindre les étapes suivantes.')+
 table('Destination|État|Origine du verdict',Object.keys(N.services).map(service=>{
 const r=N.flow(L,d,service)
 return [link(service,'flow/'+d.id+'/'+service),verdict(r.ok,'Accessible','Bloquée'),textCell(r.blocker||'Trajet disponible')]
 }))+
 panel('Observations enregistrées',table('Événement|Session|Destination|Résultat|Motif',L.ev.filter(e=>e.type==='Sonde'&&e.device===d.id).reverse().map(e=>[eventLink(e),e.session,e.service,verdict(e.success,'Réussie','Bloquée'),e.blocker])))
}
function historyPage(L,d){
 return shortcuts(d)+panel('Tentatives et cycle de vie',N.evidence(L,d).map(x=>{
 const r=x.admission
 return summary(r.sid+' · '+r.reason+' · '+dateLabel(r),decisionFields(r)+
 table('Événement|Type|Détail|Temps UTC',[...x.accounting,...x.changes,...x.probes,...(x.end?[x.end]:[])].sort((a,b)=>a.id-b.id).map(e=>[eventLink(e),e.type,e.status||e.code||e.service||e.cause,dateLabel(e)]))+
 toolbar(eventLink(r),link('Comptabilité','account')),x.current)
 }).join('')||notice('Aucun historique pour ce terminal.'))
}
function testsPage(L){
 return toolbar(button('Lancer la recette','testAll','','primary'),link('Matrice actuelle','matrix'))+
 panel('Sondes consignées',table('Événement|Terminal|Session|Flux|Verdict|Session encore active',L.ev.filter(e=>e.type==='Sonde').reverse().map(e=>[
 eventLink(e),deviceLink(L.devices[e.device]),e.session,e.service,verdict(e.success,'Accessible','Bloqué'),
 verdict(L.sessions[e.device]?.sid===e.session,'Oui','Non')
 ])),'Une sonde sur une ancienne session reste une preuve historique. Relance le test si l’identifiant a changé.')
}
const portChecks=(L,name)=>Object.values(L.ports).filter(p=>p.number).map(p=>'<label><input type="checkbox" name="'+esc(name)+'" value="'+p.number+'">'+esc(p.name)+' · '+esc(p.mode)+'</label>').join('')
function rolloutPage(L){
 return panel('Préparer une vague',form('stage','<fieldset><legend>Prises du lot</legend><div class="nc-checks">'+portChecks(L,'port')+'</div></fieldset>'+
 select('Mode cible','mode',[['monitor','Observation'],['low','Impact limité'],['closed','Fermé']],'low')+submit('Simuler la vague')),
 'La projection inclut les périphériques derrière un téléphone. La validation enregistre le mode, puis tu choisis quand réauthentifier les témoins.')+
 panel('Ordre de travail', '<ol class="nc-checklist"><li>Relève les accès et dépendances actuels.</li><li>Sauvegarde les réglages de la vague.</li><li>Compare le renouvellement des témoins.</li><li>Relance les prises convenues et teste les services.</li></ol>')+
 toolbar(link('Sauvegardes','backup'),link('Matrice','matrix'),link('Main courante','notes'))
}
function outagePage(L){
 return panel('Nouvelles admissions si RADIUS devient indisponible',table('Terminal|Motif|VLAN|Secours|Préparation|Services métier',N.outage(L).map(x=>[
 deviceLink(L.devices[x.device]),x.result.reason,x.result.vlan||'—',x.result.acl,
 textCell(x.preparation.join(', ')||'Aucun'),textCell(x.business.join(', ')||'Aucun')
 ])),'Projection sur une copie de l’état. Une session déjà installée peut persister jusqu’à une nouvelle admission. Le traitement d’un rejet explicite reste distinct.')+
 toolbar(link('Réseaux de préparation','filters'),link('Prises','ports'))
}
function dependenciesPage(L,id){
 const report=N.dependencyReport(L)
 const names=rows=>rows.map(x=>L.devices[x.device].name).join(', ')||'—'
 const selected=report.find(r=>r.key===id)
 return panel('Périmètre d’une panne projetée',table('Dépendance|Admission perdue|Service métier perdu|Suivi perdu|Exposition',report.map(row=>[
 link(schema.network.fields[row.key].label,'dependencies/'+row.key),
 textCell(names(row.admission)),textCell(names(row.service)),textCell(names(row.account)),
 row.exposure?badge('Oui',false):badge('Aucune')
 ])),'Chaque dépendance est retirée séparément sur une copie. Les résultats décrivent une nouvelle décision et le trafic qui en découle.')+
 (selected?panel(schema.network.fields[id].label,table('Terminal|Réponse projetée|Motif|Admission perdue|Service perdu|Suivi perdu',selected.rows.map(row=>[
 deviceLink(L.devices[row.device]),row.after.reply,row.after.reason,
 row.admissionLost?'Oui':'—',row.serviceLost?'Oui':'—',row.trackingLost?'Oui':'—'
 ]))):'')+
 toolbar(link('Trajets configurés','network'),link('Perte de RADIUS','outage'))
}
function forecastPage(L){
 const horizon=L.ui.horizon||3600
 const result=N.forecast(L,horizon)
 return panel('Horizon',form('horizon','<label class="nc-select">Secondes à projeter<input type="number" name="seconds" value="'+horizon+'" min="1" max="86400" required></label>'+submit('Projeter')))+
 panel('Nouvelle admission à cette échéance',table('Terminal|Décision actuelle|Décision projetée|VLAN projeté|Échéance de preuve|Changement',result.map(row=>[
 deviceLink(L.devices[row.device]),row.before.reason,row.after.reason,row.after.vlan||'—',
 humanTime(row.expires),row.changed?badge('Oui',false):badge('Stable',true)
 ])),'Cette projection calcule une prochaine décision à l’horizon demandé. L’horloge active et les sessions restent en place.')+
 panel('Horloge de l’atelier',form('advance','<label class="nc-select">Secondes à avancer<input type="number" name="seconds" min="1" max="86400" value="600" required></label>'+submit('Avancer l’horloge')),
 'Les échéances de réauthentification et de comptabilité peuvent se déclencher pendant le saut.')+
 toolbar(link('Échéances','calendar'),link('Journaux','logs'))
}
function calendarPage(L){
 const days=L.ui.days||30
 return panel('Échéances de préparation',form('calendar','<label class="nc-select">Nombre de jours<input type="number" name="days" min="1" max="365" value="'+days+'" required></label>'+submit('Afficher'))+
 table('Terminal ou service|Échéance|Date UTC|Temps restant|Source',N.timeline(L,days).map(row=>[
 row.device?deviceLink(L.devices[row.device]):link('SRV-NPS01','server'),row.kind,row.date,
 row.past?badge('Déjà franchie',false):humanTime(row.remaining),textCell(row.source)
 ])))+
 toolbar(link('Certificat du serveur','server'),link('Dérogations','exceptions'),link('Projeter une reprise','forecast'))
}
function backupPage(L){
 return panel('Enregistrer une référence',form('backup','<label class="nc-select">Nom du point de retour<input name="name" maxlength="80" required placeholder="Avant la vague boutique"></label>'+submit('Enregistrer')),
 'La sauvegarde contient la configuration de l’exercice. La restauration relance les sessions et peut interrompre les témoins.')+
 panel('Points de retour',table('Nom|Horodatage|Comparaison|Restauration',L.backups.map(b=>[
 textCell(b.name),b.date,link('Comparer','compare/'+b.id),button('Restaurer','restore',b.id,'danger')
 ])))+toolbar(link('Écart avec l’ouverture','compare/baseline'))
}
function comparePage(L,id){
 const b=id==='baseline'?{data:L.baseline,name:'État à l’ouverture'}:L.backups.find(x=>x.id===+id)
 return toolbar(link('Sauvegardes','backup'))+panel(b.name,differences(N.diff(b.data,N.configuration(L))))
}
function notesPage(L){
 return panel('Nouvelle observation',form('note','<label class="nc-select">Observation<textarea name="note" maxlength="1200" required rows="5"></textarea></label>'+submit('Consigner')),
 'Indique la prise, le témoin, le résultat, l’heure et le prochain contrôle. Utilise uniquement des renseignements fictifs.')+
 panel('Main courante',table('Horodatage|Observation',L.notes.slice().reverse().map(row=>[row.date,textCell(row.note)])))
}
function faultsPage(L){
 return panel('Bibliothèque de pannes isolées',table('Code|Responsabilité|Symptôme|Fiche',Object.values(N.faults).map(f=>[f.code,f.category,f.title,link('Analyser','fault/'+f.code)])),
 'Chaque fiche explique la rupture et propose un exercice isolé. Le scénario de mission actif est conservé.')
}
function faultPage(L,id){
 const f=N.faults[id], sample=N.incident(id), test=N.exercise(L,id)
 return toolbar(link('Tous les incidents','faults'),link('Journaux actifs','logs'))+
 panel(f.title,fields({Code:id,Catégorie:f.category,Témoin:sample.d.name,Réponse:sample.result.reply,Motif:sample.result.reason}),f.analysis)+
 traceSteps(sample.result)+panel('Plan de traitement','<ol class="nc-checklist"><li>'+esc(f.fix)+'</li><li>'+esc(f.test)+'</li></ol>')+
 panel('Injection sur une copie de ton scénario',fields({'Avant':test.before?.reason,'Après':test.after?.reason,'Motif reproduit':test.reproduced}),
 'Cette injection sert à raisonner sur la première rupture. La configuration active et ses sessions restent intactes.')
}
function dictionaryPage(type){
 if(type){
 const spec=schema[type]
 return toolbar(link('Index des paramètres','dictionary'))+panel(spec.title,table('Champ|Type|Usage',Object.entries(spec.fields).map(([key,f])=>[
 textCell(key),f.type,textCell(f.label+' · '+f.description)
 ])))
 }
 return panel('Index des paramètres',table('Famille|Nombre de champs',Object.entries(schema).map(([key,s])=>[link(s.title,'dictionary/'+key),Object.keys(s.fields).length])))
}
function commandsPage(){
 return panel('Aide-mémoire du commutateur',table('Mode|Commande|Description',N.cli.commands.map(c=>[
 c.mode,'<code>'+esc(c.syntax)+'</code>',textCell(c.desc||c.help||c.action)
 ])), 'La syntaxe du terminal s’inspire d’IOS. Les commandes lab sont des outils d’observation propres à l’exercice.')
}

const sections = {
 home:overview,sessions:sessionsPage,inventory:inventoryPage,audit:auditPage,matrix:matrixPage,
 server:serverPage,clients:clientsPage,policies:policiesPage,coverage:coveragePage,filters:filtersPage,
 switch:switchPage,ports:portsPage,wifi:wifiPage,devices:devicesPage,exceptions:exceptionsPage,network:networkPage,
 logs:logsPage,account:accountPage,counters:countersPage,rollout:rolloutPage,outage:outagePage,
 dependencies:dependenciesPage,forecast:forecastPage,calendar:calendarPage,backup:backupPage,notes:notesPage,
 faults:faultsPage,commands:commandsPage,dictionary:dictionaryPage,tests:testsPage
}
const endpointPages={device:devicePage,trace:tracePage,packets:packetsPage,flow:flowPage,history:historyPage}
const family={device:'devices',event:'logs',policy:'policies',port:'ports',client:'clients',fault:'faults',compare:'backup',resource:'filters',case:'guide',activity:'history',tests:'matrix',settings:'backup'}
function endpointPicker(L,key){
 return panel('Choisir un terminal',form('endpoint',deviceSelect(L,1)+submit('Afficher'),'data-id="'+key+'"'))+
 table('Terminal|Emplacement|Dernière décision',N.list(L).map(d=>[
 link(d.name,key+'/'+d.id),N.port(L,d).name,L.sessions[d.id]?.reason
 ]))
}
function routeContents(L,route){
 const [key,id,resource]=route.split('/')
 if(endpointPages[key])return id&&L.devices[id]?endpointPages[key](L,L.devices[id],resource):endpointPicker(L,key)
 if(key==='event'){
 const e=L.ev.find(x=>x.id===+id)
 return e?eventPage(L,e):notice('Cet événement a quitté la fenêtre du journal.')
 }
 if(key==='client')return Object.hasOwn(L.clients,id)?clientPage(L,id):clientsPage(L)
 if(key==='port')return L.ports[id]&&id!=='0'?portPage(L,id):portsPage(L)
 if(key==='policy')return policyPage(L,id)
 if(key==='resource')return ['acls','segments','tags'].includes(id)&&Object.hasOwn(L[id],resource)?resourcePage(L,id,resource):filtersPage(L)
 if(key==='compare')return id==='baseline'||L.backups.some(x=>x.id===+id)?comparePage(L,id):backupPage(L)
 if(key==='fault')return Object.hasOwn(N.faults,id)?faultPage(L,id):faultsPage(L)
 if(key==='guide')return guidePage(L)
 if(key==='case')return Object.hasOwn(runbooks,id)?runbookPage(L,id):guidePage(L)
 if(key==='dictionary')return dictionaryPage(Object.hasOwn(schema,id)?id:undefined)
 return Object.hasOwn(sections,key)?sections[key](L,id):overview(L)
}
function navMarkup(route){
 const key=route.split('/')[0],active=family[key]||key
 return Object.entries(nav).map(([group,items])=>'<details class="nc-navgroup" '+(active in items?'open':'')+'><summary>'+esc(group)+'</summary>'+
 Object.entries(items).map(([path,label])=>'<button type="button" class="nc-navlink" data-command="go" data-value="'+path+'" '+(active===path?'aria-current="page"':'')+'>'+esc(label)+'</button>').join('')+'</details>').join('')
}
function updateDataset(dataset){
 const input=dataset.querySelector('input[type=search]'), output=dataset.querySelector('output')
 const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
 const terms=normalize(input?.value||'').trim().split(/\s+/)
 const rows=Array.from(dataset.querySelectorAll('tbody tr'))
 for(const row of rows)row.hidden=!terms.every(term=>normalize(row.textContent).includes(term))
 if(output)output.textContent=rows.filter(row=>!row.hidden).length+' / '+rows.length+' lignes'
}
function sortDataset(buttonEl,column){
 const th=buttonEl.closest('th'),dataset=th.closest('.nc-dataset')
 const descending=th.getAttribute('aria-sort')==='ascending'
 dataset.querySelectorAll('th').forEach(x=>x.setAttribute('aria-sort','none'))
 th.setAttribute('aria-sort',descending?'descending':'ascending')
 const body=dataset.querySelector('tbody')
 const collator=new Intl.Collator('fr',{numeric:true,sensitivity:'base'})
 const value=row=>row.cells[column].textContent.trim()
 Array.from(body.rows).sort((a,b)=>(descending?-1:1)*collator.compare(value(a),value(b))).forEach(row=>body.append(row))
}
function markup(L){
 const route=L.ui.route,key=route.split('/')[0]
 const active=family[key]||key,group=Object.keys(nav).find(g=>active in nav[g])||'Tableau de bord'
 const glyph=(d,label)=>'<span class="nc-tool" title="'+label+'" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5">'+d+'</svg></span>'
 return '<header class="nc-appbar"><a class="nc-skip" href="#nc-view">Aller au contenu</a><div class="nc-brand"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 5.5h14M3 10h14M3 14.5h14"/></svg><strong>Contrôle d’accès réseau</strong><span class="nc-crumb">'+esc(group)+' · '+esc(titles[key]||'Vue d’ensemble')+'</span></div>'+
 '<div class="nc-appstatus">'+badge(L.server.platform)+badge(L.server.up?'En service':'Arrêté',L.server.up)+'<time>'+esc(N.clock(L))+' UTC</time>'+
 glyph('<circle cx="8.5" cy="8.5" r="5"/><path d="M12.3 12.3l4.4 4.4"/>','Rechercher')+glyph('<circle cx="10" cy="10" r="7.3"/><path d="M7.8 7.8a2.3 2.3 0 0 1 4.4.8c0 1.6-2.2 1.9-2.2 3.4M10 14.4v.2"/>','Aide')+glyph('<path d="M5.2 13.8V9a4.8 4.8 0 0 1 9.6 0v4.8l1.4 1.6H3.8z"/><path d="M8.2 16.8a1.9 1.9 0 0 0 3.6 0"/>','Notifications')+
 '<span class="nc-user" aria-label="Connecté : admin sur SRV-NPS01"><span aria-hidden="true">AD</span>admin · SRV-NPS01</span></div></header>'+
 '<div class="nc-shell"><nav class="nc-nav" aria-label="Vues de l’atelier">'+navMarkup(route)+'</nav>'+
 '<main class="nc-view" id="nc-view" tabindex="-1"><div class="nc-pagehead"><h2 tabindex="-1">'+esc(titles[key]||'Vue d’ensemble')+'</h2>'+button('Actualiser','refresh','','subtle')+'</div>'+
 routeContents(L,route)+'</main></div><output class="nc-status" role="status" aria-live="polite"></output><div class="nc-dialog-slot"></div>'
}
function secureRuleName(L,name){
 const base=name.slice(0,104)
 let candidate=base,k=2
 while(L.policies.some(r=>r.name.toLowerCase()===candidate.toLowerCase()))candidate=base+' '+k++
 return candidate
}
function validateInteger(formData,key,min,max){
 const raw=String(formData.get(key)||'')
 const n=Number(raw)
 if(!/^\d+$/.test(raw)||!Number.isInteger(n)||n<min||n>max)throw new Error('Choisis un entier entre '+min+' et '+max+'.')
 return n
}
function markConfig(L,delta,description){
 L.version++
 N.record(L,'Configuration',{name:description,paths:delta.map(d=>d.path)})
}
function sessionRecette(L){
 for(const d of N.list(L)){
 if(d.id!==7)N.businessTest(L,d,d.service)
 const negative=d.service==='Admin'&&d.id!==7?'CRM':'Admin'
 N.businessTest(L,d,negative)
 }
}
function mount(el,ctx){
 const L=ctx.L
 const root=el.ownerDocument.createElement('div')
 root.className='nc-root'
 el.append(root)
 let paintVersion=-1,dialog=null,previousFocus=null,liveMessage='',disposed=false
 function render({focus=false}={}){
 const view=root.querySelector('.nc-view')
 const oldTop=view?.scrollTop||0
 const oldNavigation=Array.from(root.querySelectorAll('.nc-navgroup')).map(d=>[d.querySelector('summary').textContent,d.open])
 root.innerHTML=markup(L)
 if(!focus){
 const navState=new Map(oldNavigation)
 for(const entry of root.querySelectorAll('.nc-navgroup')){
 const name=entry.querySelector('summary').textContent
 if(navState.has(name))entry.open=navState.get(name)
 }
 root.querySelector('.nc-view').scrollTop=oldTop
 }
 root.querySelector('.nc-status').textContent=liveMessage
 if(focus)root.querySelector('.nc-pagehead h2').focus({preventScroll:true})
 paintVersion=L.version
 }
 function announce(message){
 liveMessage=message
 root.querySelector('.nc-status').textContent=message
 if(ctx.toast)ctx.toast(esc(message))
 }
 function go(path,notify=false,focus=false){
 if(typeof path!=='string')path='home'
 const [key]=path.split('/')
 if(!Object.hasOwn(titles,key))path='home'
 close(false)
 L.ui.route=path
 ctx.setUrl('https://srv-nps01.aurora.local/'+path.split('/').map(encodeURIComponent).join('/'))
 render({focus})
 if(notify)ctx.changed()
 }
 function settled(message,route){
 if(route)go(route)
 else render()
 ctx.changed()
 announce(message)
 }
 function close(restoreFocus=true){
 if(!dialog)return
 dialog.element.close()
 dialog.element.remove()
 dialog=null
 if(restoreFocus&&previousFocus?.isConnected)previousFocus.focus()
 previousFocus=null
 }
 function confirm(title,content,commit,verb='Appliquer'){
 close(false)
 previousFocus=el.ownerDocument.activeElement
 const slot=root.querySelector('.nc-dialog-slot'),element=el.ownerDocument.createElement('dialog')
 element.className='nc-dialog'
 element.setAttribute('role','dialog')
 element.setAttribute('aria-modal','true')
 element.setAttribute('aria-label',title)
 element.innerHTML=heading(title)+'<div class="nc-dialog-body">'+content+'<p class="nc-dialog-error" role="alert"></p></div><footer class="nc-dialog-actions">'+
 button('Annuler','cancel')+button(verb,'commit','','primary')+'</footer>'
 slot.append(element)
 dialog={element,commit,version:L.version}
 element.addEventListener('cancel',e=>{e.preventDefault();close()})
 element.showModal()
 element.querySelector('[data-command=cancel]').focus()
 }
 function review(description,patch,route){
 const report=N.comparison(L,patch)
 const delta=report.delta
 if(!delta.length)throw new Error('Aucun changement à enregistrer.')
 confirm(description,preview(L,report),()=>{
 patch(L)
 markConfig(L,delta,description)
 settled('Configuration enregistrée. Vérifie la session lors de son renouvellement.',typeof route==='function'?route():route)
 },'Enregistrer')
 }
 function applyProbe(id,service){
 const result=N.businessTest(L,L.devices[id],service)
 if(!result)throw new Error('Destination inconnue.')
 settled((result.success?'Accessible':'Bloquée')+' · '+service+' · '+result.session,'flow/'+id+'/'+service)
 }
 function showSessionAction(action,id){
 const d=L.devices[id],r=L.sessions[id]
 if(!d)throw new Error('Ce terminal a disparu.')
 const verbs={retry:'Réauthentifier',coa:'Envoyer un CoA',disconnect:'Mettre fin à la session'}
 confirm(verbs[action]+' · '+d.name,
 fields({Équipement:d.name,Session:r?.sid,NAS:r?.nas||N.nas(L,d).name,Port:N.port(L,d).name,Destination:d.service})+
 notice(action==='coa'?'L’atelier modélise un CoA suivi d’une réauthentification propre au NAS. Vérifie ensuite que les nouveaux droits ont été installés.':'L’action touche le terminal sélectionné et peut interrompre son accès.'),
 ()=>{
 if(action==='retry'){
 const result=N.auth(L,d,'Console')
 return settled(result.reply+' · '+result.reason+' · '+result.sid)
 }
 const code=N.coa(L,d,action==='disconnect'?'disconnect':'reauth')
 L.version++
 settled((action==='disconnect'?'Disconnect':'CoA')+' · '+code)
 },verbs[action])
 }
 const commandActions={
 go:(_,value)=>go(value,true,true),
 refresh:()=>{render();announce('Vue recalculée sur l’état courant.')},
 sort:(el,value)=>sortDataset(el,+value),
 reset:el=>{el.closest('form').reset();el.closest('form').querySelector('.nc-error').textContent=''},
 cancel:()=>close(),
 commit:()=>{
 if(!dialog)return
 if(dialog.version!==L.version)throw new Error('L’état a changé depuis la projection. Ferme cette fenêtre et examine à nouveau le changement.')
 const {commit}=dialog
 commit()
 close()
 },
 retry:(_,id)=>showSessionAction('retry',id),
 coa:(_,id)=>showSessionAction('coa',id),
 disconnect:(_,id)=>showSessionAction('disconnect',id),
 all:()=>confirm('Relancer le pilote',notice('Toutes les admissions seront rejouées. Utilise cette action dans une fenêtre de changement convenue.'),()=>{
 N.retry(L)
 settled('Pilotage relancé. Consulte les journaux et la matrice.')
 },'Relancer'),
 port:(_,id)=>confirm('Renouveler la prise '+L.ports[id].name,
 notice('Tous les équipements de cette prise seront réauthentifiés, y compris le téléphone et le poste aval s’ils sont présents.'),()=>{
 N.retry(L,+id)
 settled('Prise renouvelée. Vérifie les deux domaines.')
 },'Réauthentifier'),
 testAll:()=>{
 sessionRecette(L)
 settled('Sondes métier et refus attendus enregistrés.','tests')
 },
 newPolicy:()=>{
 const id=L.next+1
 const name=secureRuleName(L,'Nouvelle stratégie')
 review('Créer une stratégie',world=>{
 world.next=Math.max(world.next,id)
 world.policies.push({...N.policy(id,name,'Infra','TLS',20,'NONE',0),enabled:false,action:'Reject'})
 },'policy/'+id)
 },
 clone:(_,id)=>{
 const source=ref(L,'policies',id),newId=L.next+1
 const name=secureRuleName(L,source.name+' · copie')
 review('Dupliquer la stratégie',world=>{
 world.next=Math.max(world.next,newId)
 world.policies.push({...N.clone(source),id:newId,name,enabled:false})
 },'policy/'+newId)
 },
 remove:(_,id)=>review('Supprimer la stratégie',world=>{
 world.policies=world.policies.filter(r=>r.id!==+id)
 },'policies'),
 up:(_,id)=>review('Monter la stratégie',world=>N.moveRule(world,+id,-1)),
 down:(_,id)=>review('Descendre la stratégie',world=>N.moveRule(world,+id,1)),
 restore:(_,id)=>{
 const b=L.backups.find(x=>x.id===+id)
 if(!b)throw new Error('Sauvegarde introuvable.')
 const report=N.comparison(L,world=>Object.assign(world,N.clone(b.data)))
 confirm('Restaurer '+b.name,notice('La restauration rejoue toutes les admissions et clôt les sessions présentes. Préviens les responsables avant de poursuivre.','warning')+preview(L,report),()=>{
 if(!N.revert(L,+id))throw new Error('Sauvegarde introuvable.')
 settled('Point de retour restauré. Relis les droits effectifs.','sessions')
 },'Restaurer')
 }
 }
 const formActions={
 edit:formEl=>review('Examiner la configuration',readEditor(L,formEl)),
 resource:(formEl,data)=>{
 const {key,id}=formEl.dataset
 const services=data.getAll('services').map(String)
 if(!['acls','segments','tags'].includes(key)||!Object.hasOwn(L[key],id))throw new Error('Profil inconnu.')
 if(services.some(x=>x!=='*'&&!Object.hasOwn(N.services,x)))throw new Error('Service inconnu.')
 review('Modifier '+id,world=>{world[key][id]=services.includes('*')?['*']:services})
 },
 probe:(formEl,data)=>applyProbe(formEl.dataset.id,data.get('service')),
 endpoint:(formEl,data)=>go(formEl.dataset.id+'/'+data.get('device'),true,true),
 stage:(formEl,data)=>{
 const selected=data.getAll('port').map(Number),mode=data.get('mode')
 if(!selected.length||selected.some(x=>!x||!L.ports[x]))throw new Error('Sélectionne au moins une prise filaire.')
 if(!['monitor','low','closed'].includes(mode))throw new Error('Mode non reconnu.')
 review('Enregistrer la vague '+mode,world=>selected.forEach(n=>{world.ports[n].mode=mode}))
 },
 horizon:(formEl,data)=>{L.ui.horizon=validateInteger(data,'seconds',1,86400);settled('Projection mise à jour.')},
 calendar:(formEl,data)=>{L.ui.days=validateInteger(data,'days',1,365);settled('Fenêtre d’échéances mise à jour.')},
 advance:(formEl,data)=>{
 const seconds=validateInteger(data,'seconds',1,86400)
 confirm('Avancer de '+humanTime(seconds),notice('Ce saut fait progresser l’exercice et déclenche les échéances franchies.'),()=>{
 N.advance(L,seconds)
 settled('Horloge avancée. Consulte les admissions et la comptabilité.')
 },'Avancer')
 },
 backup:(formEl,data)=>{
 const name=String(data.get('name')||'').trim()
 if(!name||name.length>80)throw new Error('Renseigne un nom de 1 à 80 caractères.')
 N.backup(L,name)
 settled('Point de retour enregistré.')
 },
 note:(formEl,data)=>{
 const note=String(data.get('note')||'').trim()
 if(!note||note.length>1200)throw new Error('Renseigne une observation de 1 à 1 200 caractères.')
 const entry=N.record(L,'Note',{note})
 L.notes.push({date:entry.date,note})
 settled('Observation consignée.')
 }
 }
 function onClick(event){
 const btn=event.target.closest('button[data-command]')
 if(!btn||!root.contains(btn))return
 const command=btn.dataset.command
 try{
 commandActions[command]?.(btn,btn.dataset.value)
 }catch(error){
 if(dialog)dialog.element.querySelector('.nc-dialog-error').textContent=error.message
 else announce(error.message)
 }
 }
 function onSubmit(event){
 const formEl=event.target.closest('form[data-form]')
 if(!formEl)return
 event.preventDefault()
 formEl.querySelector('.nc-error').textContent=''
 try{formActions[formEl.dataset.form]?.(formEl,new G.FormData(formEl))}
 catch(error){formEl.querySelector('.nc-error').textContent=error.message}
 }
 function onInput(event){
 const input=event.target.closest('.nc-search input')
 if(input)updateDataset(input.closest('.nc-dataset'))
 }
 root.addEventListener('click',onClick)
 root.addEventListener('submit',onSubmit)
 root.addEventListener('input',onInput)
 go(L.ui.route||'home')
 const timer=G.setInterval(()=>{
 if(disposed||L.version===paintVersion||dialog||root.contains(el.ownerDocument.activeElement))return
 render()
 },750)
 return {
 go:path=>go(path),
 destroy(){
 disposed=true
 G.clearInterval(timer)
 close(false)
 root.removeEventListener('click',onClick)
 root.removeEventListener('submit',onSubmit)
 root.removeEventListener('input',onInput)
 root.remove()
 }
 }
}

const runbooks = {
  source: {
    title: 'Rétablir la relation entre le NAS et RADIUS',
    scope: 'Le NAS émet des tentatives et attend une réponse. Une autre source peut continuer à fonctionner.',
    work: [
      {
        title: 'Établir le périmètre', route: 'counters', label: 'Comparer les NAS',
        body: 'Choisis un poste filaire en défaut et relève son port. Compare un second NAS qui joint le même service, par exemple wlc01. Un échec sur un seul NAS oriente le diagnostic vers son réseau de gestion ou sa déclaration. Un échec sur tous les NAS demande aussi de vérifier la disponibilité et l’écoute du serveur.',
        cli: 'show aaa servers\nshow radius statistics\nshow clock'
      },
      {
        title: 'Confirmer l’adresse réelle', route: 'clients', label: 'Relire les clients',
        body: 'Rapproche la source du paquet de l’adresse enregistrée dans Clients RADIUS. Le champ NAS-IP-Address d’un paquet décrit le NAS, mais le serveur recherche sa relation de confiance à partir de la source reçue. Le laboratoire représente les interfaces de gestion Vlan20 et Vlan10.'
      },
      {
        title: 'Traiter une seule relation', route: 'switch', label: 'Ouvrir AAA',
        body: 'Compare le port de destination, la route et les règles de filtrage du transport. Une fois la source confirmée, vérifie le secret si le diagnostic l’indique. Garde des secrets séparés entre le contrôleur et le commutateur. Coordonne les deux modifications et garde l’accès administratif hors bande.',
        cli: 'configure terminal\nip radius source-interface Vlan20\nend\nshow aaa servers'
      },
      {
        title: 'Relire la tentative complète', route: 'logs/Admission', label: 'Vérifier les nouvelles décisions',
        body: 'Renouvelle un témoin et cherche sa nouvelle entrée dans le journal. Si le défaut de transport disparaît et qu’un autre motif apparaît, traite ce motif dans l’ordre des vérifications. Un refus explicite constitue désormais une réponse du serveur.'
      }
    ],
    evidence: ['NAS et interface source comparés','Écart de port ou identité du client expliqué','Nouvelle admission datée et portée connue']
  },
  certificate: {
    title: 'Restaurer une authentification par certificat',
    scope: 'Le NAS et le serveur se joignent. Le supplicant ou le serveur arrête EAP-TLS.',
    work: [
      {
        title: 'Savoir qui arrête le dialogue', route: 'trace/2', label: 'Suivre la décision',
        body: 'Pour un abandon TLS, cherche le dernier message côté poste et l’étape de validation. Sur un serveur de production, rapproche le journal du supplicant et le journal de sécurité NPS. Dans l’atelier, le pipeline indique où la preuve s’arrête. Note l’horodatage, le NAS et le contexte machine ou utilisateur.'
      },
      {
        title: 'Contrôler le serveur réellement présenté', route: 'server', label: 'Ouvrir le certificat de service',
        body: 'Vérifie le certificat choisi par la méthode EAP de chaque nœud. Compare la chaîne, l’usage Server Authentication, la date et le nom du certificat avec le profil de gestion du poste. Un nom de SSID et un nom de service TLS sont des champs différents. Teste aussi le comportement d’un terminal sans cache d’intermédiaire.'
      },
      {
        title: 'Contrôler la feuille cliente et son contexte', route: 'devices', label: 'Examiner les terminaux',
        body: 'Choisis le magasin utilisé par le service dans ce scénario. Vérifie la présence de la clé, la capacité à signer, l’usage Client Authentication, la validité et la liaison au bon objet. Le cours PKI et certificats couvre le cycle d’émission et de publication. Les cases du simulateur modélisent le résultat du traitement par le parc et la PKI.'
      },
      {
        title: 'Rejouer les deux étapes de la vie du poste', route: 'sessions', label: 'Contrôler les sessions',
        body: 'Valide le démarrage avant connexion et la reprise avec l’utilisateur lorsque les deux contextes existent. Compare les rôles attribués. Observe un refus si l’ancre attendue ou la liaison manque, puis rétablis la configuration de référence.'
      }
    ],
    evidence: ['Certificat et contexte d’exécution confirmés','Chaîne et nom validés sans invite imprévue','Liaison et destination métier vérifiées']
  },
  mab: {
    title: 'Créer ou renouveler une dérogation MAB',
    scope: 'La prise dessert un équipement réellement dépourvu de supplicant utilisable.',
    work: [
      {
        title: 'Confirmer l’équipement et le port', route: 'inventory', label: 'Ouvrir l’inventaire',
        body: 'Identifie le responsable du matériel et retrouve la prise physique. Compare l’adresse de liaison avec les indices DHCP et LLDP. Confirme les écarts avec le parc avant toute approbation. La CLI aide à rapprocher l’annonce avec la table de commutation sans devoir déplacer l’équipement.',
        cli: 'show mac address-table interface Gi1/0/4\nshow lldp neighbors detail'
      },
      {
        title: 'Limiter la portée et l’échéance', route: 'exceptions', label: 'Renseigner la dérogation',
        body: 'Renseigne l’emplacement approuvé, la catégorie, le propriétaire et la durée. Prévois qui vérifie que le matériel est encore présent au renouvellement. Retire l’entrée lors d’une sortie de parc. Une empreinte identique peut être observée ailleurs et ne change pas à elle seule le dossier autorisé.'
      },
      {
        title: 'Configurer l’ordre et les domaines', route: 'ports', label: 'Ouvrir les prises',
        body: 'Garde une première méthode 802.1X sur un port qui dessert aussi un poste géré. Vérifie le VLAN voix, la capacité multi-domain et la portée de la relance. Mesure les délais de silence sur un démarrage complet du périphérique.',
        cli: 'show dot1x interface Gi1/0/4 details\nlab budget Gi1/0/4'
      },
      {
        title: 'Tester le rôle et la dérogation expirée', route: 'matrix', label: 'Vérifier les droits',
        body: 'Valide la destination métier, puis un échec vers Admin. Utilise Projection ou Échéances pour examiner ce que produit une future prise en compte de l’expiration. Le dossier d’exception doit pouvoir être expliqué sans dépendre d’un accès encore en cache.'
      }
    ],
    evidence: ['Propriétaire, prise et échéance consignés','Rôle limité à la destination utile','Aucune permission accordée au dossier inconnu']
  },
  vlan: {
    title: 'Suivre un accord jusqu’à l’application',
    scope: 'Le serveur accepte, mais un terminal ne retrouve pas son service ou présente des droits inattendus.',
    work: [
      {
        title: 'Comparer les attributs et la session', route: 'trace/6', label: 'Lire la caisse',
        body: 'Vérifie VLAN demandé, VLAN effectif, dACL et étiquette. Si un attribut n’a pas été installé, lis l’étape locale de décision avant de chercher un défaut IP. Si la session est correcte, rapproche les informations d’inventaire et le bail obtenu.',
        cli: 'show authentication sessions interface Gi1/0/6 details'
      },
      {
        title: 'Chercher un défaut du trajet', route: 'flow/6', label: 'Tester Paiement',
        body: 'Contrôle d’abord la présence du VLAN local et la liste du trunk. Ensuite, examine le filtre, le bail, le DNS, le routage, la matrice et la destination. Un ping répond à une autre question qu’un test du service de paiement. La vue de flux déroule les étapes du modèle.',
        cli: 'show vlan id 60\nshow interfaces trunk\nlab probe POS-06 Paiement'
      },
      {
        title: 'Vérifier les trois couches d’autorisation', route: 'filters', label: 'Comparer filtres, VLAN et groupes',
        body: 'Une couche restrictive peut cacher une permission accidentelle ailleurs. Vérifie les filtres de préparation, la liste des routes métier et la décision portée par le groupe. Sur le matériel, confirme les capacités et la syntaxe des attributs de politique avant de modifier des règles partagées.'
      },
      {
        title: 'Refaire les tests après le renouvellement', route: 'tests', label: 'Revoir la recette',
        body: 'Après mise en service de la configuration, vérifie les sondes d’accès et de refus de la nouvelle session. Note l’identifiant, le premier point de rupture et les autres dossiers utilisant le même profil.'
      }
    ],
    evidence: ['Accord serveur rapproché de l’installation NAS','Trajet jusqu’à la destination établi','Sonde négative liée à la même session']
  },
  dynamic: {
    title: 'Renouveler un droit par changement dynamique',
    scope: 'La politique de serveur est prête et la session doit être mise à jour localement.',
    work: [
      {
        title: 'Identifier la session avant l’action', route: 'sessions', label: 'Relever le NAS et la session',
        body: 'Choisis le terminal et note NAS, port et identifiant. Pour un point d’accès radio, vérifie le contrôleur réellement responsable. Le même port physique filaire peut porter plusieurs identités. L’action de port aurait une portée différente d’une demande utilisant l’identifiant de session.'
      },
      {
        title: 'Vérifier la confiance en sens inverse', route: 'network', label: 'Contrôler le trajet dynamique',
        body: 'Vérifie le trafic vers le récepteur, sa configuration de pair et la concordance de la clé dynamique. Le port UDP usuel est 3799. Le service d’accès peut rester fonctionnel pendant une panne du chemin inverse. Maintiens le filtre des sources de demande selon le périmètre de gestion.'
      },
      {
        title: 'Envoyer une seule demande et examiner la réponse', route: 'logs/CoA', label: 'Lire ACK et NAK',
        body: 'Sur la fiche terminal, demande un CoA ou un Disconnect selon la procédure de changement. Un NAK avec contexte introuvable oriente vers l’identifiant et le NAS. En cas de silence, examine le trajet et la relation de confiance avant de reproduire la demande.'
      },
      {
        title: 'Prouver l’effet observé', route: 'account', label: 'Vérifier le cycle de vie',
        body: 'Relève le résultat local et les nouveaux droits. Si la demande renouvelle la preuve, rapproche la clôture de la session précédente et le démarrage de la suivante. Vérifie ensuite les destinations de chaque témoin et consigne toute coupure métier observée.'
      }
    ],
    evidence: ['Demande et NAS ciblés','Réponse dynamique et transformation locale confirmées','Sondes liées au résultat actif']
  },
  wireless: {
    title: 'Rétablir une cellule WPA3-Enterprise',
    scope: 'Un terminal éprouve une difficulté d’association, de preuve EAP ou d’accès métier.',
    work: [
      {
        title: 'Qualifier l’association avant RADIUS', route: 'wifi', label: 'Ouvrir le contrôleur',
        body: 'Confirme le SSID, les capacités WPA3-Enterprise du supplicant et la compatibilité PMF. Compare le profil distribué et l’annonce du réseau. Si aucune demande n’est émise, examine les événements d’association avant les conditions de politique serveur.'
      },
      {
        title: 'Rapprocher le bon client RADIUS', route: 'client/wlc01', label: 'Ouvrir le client radio',
        body: 'Compare la source du contrôleur et sa déclaration. Dans une architecture différente, le NAS peut être la borne. Repère le Calling-Station-Id pour distinguer la tablette de la cellule et relève les champs de SSID selon la convention du fournisseur.'
      },
      {
        title: 'Vérifier le contexte et la destination', route: 'device/8', label: 'Ouvrir la tablette',
        body: 'Relis le magasin utilisateur, le nom EAP et l’autorité déployée. Une fois l’accord reçu, vérifie que l’option d’autorisation dynamique applique le VLAN. Regarde ensuite le bail et la destination Tickets. La négociation des clés radio doit aussi se terminer sur les équipements de production.'
      },
      {
        title: 'Exercer les reprises', route: 'history/8', label: 'Comparer les tentatives',
        body: 'Rejoue une admission à froid, un retour de veille et un déplacement entre bornes lorsque la maquette le permet. Corrèle les traces selon le comportement de la plateforme. L’atelier simule la décision du contrôleur et du moteur RADIUS et expose les journaux liés.'
      }
    ],
    evidence: ['Association et PMF vérifiés','Identité et contrôleur corrects dans le journal','Tickets accessible et Admin bloqué']
  },
  wave: {
    title: 'Organiser une vague de fermeture',
    scope: 'Le pilote passe de l’observation à l’impact limité ou fermé avec des services critiques en place.',
    work: [
      {
        title: 'Établir le point de retour', route: 'backup', label: 'Enregistrer la référence',
        body: 'Choisis l’heure, les prises et le contact par activité. Enregistre la configuration et le résultat des sondes de départ. Le point de retour doit être nommé et localisable. Une restauration globale peut toucher des sessions hors lot. Prévois sa portée et l’accès administratif indépendant.'
      },
      {
        title: 'Simuler les deux types de rupture', route: 'outage', label: 'Projeter la perte du serveur',
        body: 'Examine le cas d’un rejet explicite puis celui d’un serveur indisponible. Observe le filtre préalable, les réseaux critiques et les applications encore possibles. Dans le simulateur, la copie de projection ne modifie pas le réseau en service.'
      },
      {
        title: 'Appliquer aux prises approuvées', route: 'rollout', label: 'Monter la vague',
        body: 'Sélectionne les prises d’un même mode cible. Compare les pertes immédiates et les droits en reprise. Valide les paramètres, puis renouvelle les témoins un à un. Sur une prise en multi-domain, les deux appareils sont couverts par la recette.'
      },
      {
        title: 'Appliquer le critère de poursuite', route: 'notes', label: 'Consigner la décision',
        body: 'Compare les sessions, les services attendus et les refus. Si un flux critique ne revient pas, arrête l’élargissement du lot. Restaure les paramètres de la portée prévue et vérifie aussi le retour. Attribue la correction et le nouvel horaire à un responsable.'
      }
    ],
    evidence: ['Point de retour correspondant à l’état de départ','Témoins de chaque rôle validés après reprise','Critère de poursuite ou de retour consigné']
  },
  accounting: {
    title: 'Reconstituer la vie d’une session',
    scope: 'Les admissions sont visibles et l’équipe doit confirmer la collectabilité des événements.',
    work: [
      {
        title: 'Comparer accès et comptabilité', route: 'counters', label: 'Comparer les compteurs',
        body: 'Cherche un état installé avec Start. S’il manque alors que la session est admise, compare la collecte du serveur et l’émission du NAS. Sur UDP classique, l’accès utilise généralement 1812 et la comptabilité 1813. Les paramètres et le filtrage doivent coïncider dans les deux sens.'
      },
      {
        title: 'Relier les enregistrements à une tentative', route: 'logs/Accounting', label: 'Parcourir les lignes brutes',
        body: 'Rapproche l’identité, le NAS, le terminal et Acct-Session-Id. Utilise l’horodatage UTC pour aligner les événements. L’identifiant se lit dans le contexte du NAS. Un Start tardif ou une reprise après un redémarrage demande de contrôler la présence de la session côté NAS.'
      },
      {
        title: 'Observer les mises à jour et la clôture', route: 'forecast', label: 'Projeter un intervalle',
        body: 'Dans l’atelier, règle l’intervalle puis avance explicitement l’horloge. Vérifie Interim-Update sur l’identifiant courant. Si une nouvelle admission se produit, cherche un Stop sur l’ancien identifiant et un Start sur le nouveau. Compare la cause au changement réalisé.',
        cli: 'lab accounting\nlab wait 300\nlab accounting'
      },
      {
        title: 'Consigner les lacunes du journal', route: 'account', label: 'Contrôler les lignes incomplètes',
        body: 'Un enregistrement sans Stop peut résulter d’une coupure de collecte ou d’un arrêt brutal du NAS. Réconcilie le journal avec la table de sessions. Les échantillons de l’atelier sont bornés et servent à la recette. En production, applique la politique de rétention et de protection des données du site.'
      }
    ],
    evidence: ['Transport et émission contrôlés séparément','Corrélation par NAS et identifiant','Fin ou lacune de suivi documentée']
  }
};
function guidePage(L){
 return panel('Procédures de l’atelier','<div class="nc-procedure-grid">'+Object.entries(runbooks).map(([id,r])=>
 '<article class="nc-procedure-tile"><h4>'+esc(r.title)+'</h4><p>'+esc(r.scope)+'</p>'+link('Ouvrir la procédure','case/'+id)+'</article>').join('')+'</div>',
 'Ouvre la procédure correspondant à la première rupture observée. Chaque étape mène au panneau où consulter sa preuve.')+
 panel('Avant un changement',fields({Fenêtre:N.clock(L)+' UTC','Dernière sauvegarde':L.backups[0]?.name||'Aucune','Mode du serveur':L.server.platform})+
 toolbar(link('Sauvegardes','backup'),link('Journal','logs'),link('Incidents isolés','faults')))
}
function runbookPage(L,id){
 const r=runbooks[id]
 return toolbar(link('Toutes les procédures','guide'),link('Consigner une preuve','notes'))+
 panel(r.title,r.work.map((phase,i)=>summary((i+1)+' · '+phase.title,
 '<div class="nc-runbook-phase"><p>'+esc(phase.body)+'</p>'+(phase.cli?code(phase.cli):'')+
 toolbar(link(phase.label,phase.route))+'</div>',i===0)).join(''),r.scope)+
 panel('Éléments à vérifier','<ul class="nc-checklist">'+r.evidence.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>')
}
N.mount=mount;
})(typeof window !== 'undefined' ? window : globalThis);
