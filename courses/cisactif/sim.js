/* Uptime · CISSP domaine 2 (Asset Security) — modèle métier du cours « Classer, conserver et détruire l'information », sans DOM.
   Un seul état L, en JSON pur : fiches de classification, matrice de manipulation, rôles, durées, supports, fins de support,
   protections, constats. Les preuves sont des phrases de pièces (L.cite[emplacement] = 'pièce:phrase').
   Règles d'assainissement : NIST SP 800-88 révision 2 (septembre 2025), schéma de décision de la figure 1. */
(function (G) {
'use strict';
const X = G.PINF = {};
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const eur = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' €';
const plur = (n, s, p) => `${n} ${n > 1 ? (p || s + 's') : s}`;
const months = n => { n = +n; if (!n) return 'non fixée'; if (n >= 999) return 'sans limite'; if (n === .25) return '1 semaine'; if (n === .5) return '15 jours'; if (n < 24 && n !== 12) return n + ' mois'; const a = n / 12; return a + (a > 1 ? ' ans' : ' an'); };
X.util = { clone, esc, eur, plur, months };

// ===================================================================== vocabulaire
X.LV = ['Public', 'Interne', 'Confidentiel', 'Restreint'];
X.LVEN = ['Public', 'Internal', 'Confidential', 'Restricted'];
X.LVD = ['Destiné à être lu dehors. Une diffusion ne coûte rien.', 'Pour tout le personnel. Une fuite gêne, sans plus.', 'Pour un groupe précis. Une fuite coûte de l\'argent, un contrat ou une négociation.', 'Pour des personnes nommées. Une fuite met des gens en danger ou l\'entreprise en péril.'];
X.WHY = [
  ['pub', 'Sa publication a été décidée : la diffuser ne coûte rien'],
  ['int', 'Utile à tout le personnel, gêne limitée si elle sort'],
  ['perte', 'Sa fuite coûterait de l\'argent ou une négociation à Aurora'],
  ['contrat', 'Un engagement écrit envers un tiers impose le secret'],
  ['pers', 'Sa fuite atteindrait gravement des personnes'],
  ['sec', 'Elle aiderait quelqu\'un à s\'introduire ou à attaquer'],
  ['tampon', 'Le document porte déjà un tampon'],
  ['chef', 'Elle vient d\'un membre de la direction'],
  ['taille', 'Le fichier est volumineux et difficile à refaire'],
];

// ===================================================================== pièces : chaque phrase est citable ; « #clé|texte » lui donne un nom stable
X.DOCS = {
  // ---- mission 1
  politique: { t: 'Politique de classification, extrait', k: 'Politique', from: 'Karim Haddad', d: '15 février 2027', lines: [
    '#crit|Le niveau se choisit d\'après le tort causé si l\'information est divulguée, modifiée ou perdue. Jamais d\'après le grade de son auteur.',
    '#n0|Public : la diffusion a été décidée par le propriétaire. Elle ne cause aucun tort.',
    '#n1|Interne : utile à tout le personnel. Une fuite cause une gêne limitée.',
    '#n2|Confidentiel : réservé à un groupe. Une fuite cause une perte sérieuse ou viole un engagement écrit.',
    '#n3|Restreint : réservé à des personnes nommées. Une fuite met des personnes en danger ou menace la survie de l\'entreprise.',
    '#heri|Un matériel prend le niveau de l\'information la plus sensible qu\'il contient.',
    '#date|Une information dont la sensibilité prend fin à une date connue porte cette date sur son étiquette.'] },
  frequ: { t: 'Fréquentation par mois, 2026', k: 'Tableau', from: 'Antoine Renaud', d: '11 janvier 2027', lines: [
    '#tampon|Tampon rouge en haut de page : « CONFIDENTIEL ».',
    'Entrées par mois, sans aucun nom : 21 400 en janvier, 18 950 en février, et ainsi de suite.',
    '#publie|Note d\'Emma : ces totaux figurent déjà page 14 du rapport annuel, en ligne depuis le 5 février.'] },
  annuaire: { t: 'Annuaire des services', k: 'Note', from: 'Inès Morel', d: '1er février 2027', lines: [
    'Numéros de poste et bureaux des services, 400 lignes.',
    '#tous|Affiché sur l\'intranet : chaque salarié en a besoin tous les jours.',
    '#demarche|L\'an dernier, une copie est sortie : nous avons reçu quelques appels de démarchage, sans autre suite.'] },
  maillot: { t: 'Lancement du nouveau maillot', k: 'Courriel', from: 'Emma Fontaine', d: '22 février 2027', lines: [
    'Bonjour à tous, voici le visuel définitif et le prix de vente.',
    '#clause|Le contrat avec l\'équipementier est clair : aucune image avant la présentation, sous peine d\'une pénalité de 40 000 €.',
    '#embargo|La présentation officielle a lieu le 12 mars 2027 à 11 h. À partir de là, tout le monde peut publier.'] },
  sante: { t: 'Fiches sanitaires, stage de Pâques', k: 'Tableau', from: 'Loïc Marchand', d: '24 février 2027', lines: [
    'Une ligne par enfant : 64 inscrits du 30 mars au 2 avril.',
    '#allergie|Colonnes : nom, date de naissance, allergies, traitements en cours, personne à prévenir.',
    '#deux|Seuls Loïc et l\'infirmière du stage s\'en servent, le matin et en cas d\'accident.'] },
  budget: { t: 'Budget billetterie, version de travail', k: 'Tableau', from: 'Claire Dubois', d: '18 février 2027', lines: [
    'Hypothèses de recettes et prix plancher par match.',
    '#nego|Nous négocions en ce moment avec deux plateformes de revente. Si elles lisent notre prix plancher, nous perdons la main.',
    'Diffusion voulue : Claire, Antoine et Gérard Blanc.'] },
  rondes: { t: 'Plan des issues et horaires des rondes', k: 'Plan', from: 'Mehdi Bouzid', d: '10 février 2027', lines: [
    'Plan du stade au 1/200, avec les issues de service.',
    '#rondes|Heures de passage des agents, angles morts des caméras et code de la porte quai C.',
    '#foule|Un soir de match, 8 000 personnes sont dans l\'enceinte.'] },
  badge: { t: 'Comment demander un badge', k: 'Note', from: 'Amandine Brun', d: '4 janvier 2027', lines: [
    '#proc|Trois étapes : remplir le formulaire, le faire signer par son responsable, passer au bureau de la sûreté.',
    '#neuf|Remise à chaque nouvel arrivant avec le livret d\'accueil. Elle ne contient ni code ni plan.'] },
  sponsor: { t: 'Contrat Brasserie du Lac, article 9', k: 'Contrat', from: 'Thomas Vidal', d: '3 décembre 2026', lines: [
    'Montant annuel du partenariat et remises accordées.',
    '#art9|Article 9 : « Chaque partie garde secrets les montants et les remises pendant la durée du contrat et deux ans après. »',
    'Trois personnes le consultent : Thomas, Claire et Gérard Blanc.'] },
  // ---- mission 2
  plaintes2: { t: 'Trois plaintes en une semaine', k: 'Courriel', from: 'Karim Haddad', d: '5 mars 2027', lines: [
    '#emma|Emma : « Il me faut un accord écrit pour envoyer une affiche à la mairie. Sérieusement ? »',
    '#nora|Nora : « Une fiche sanitaire est partie dans la corbeille du gymnase, et une autre sur une clé non chiffrée. »',
    '#claire|Claire : « Le budget est lisible par toute l\'entreprise. J\'ai vérifié depuis le poste d\'Inès. »',
    '#echelle|Une seule contrainte de forme : quand on monte d\'un niveau, aucune règle ne doit devenir plus faible.',
    '#util|Une règle que personne ne peut suivre ne protège rien. Elle apprend aux gens à la contourner.'] },
  // ---- mission 3
  mailkarim: { t: 'Qui répond de quoi ?', k: 'Courriel', from: 'Karim Haddad', d: '19 mars 2027', lines: [
    'Je ne veux plus lire « propriétaire : le service informatique » en face de quarante lignes.',
    '#regle|Le propriétaire est un responsable du métier : il fixe le niveau, autorise les accès et répond des dégâts.',
    '#depot|Mes équipes gardent, sauvegardent et appliquent. Elles ne décident pas qui a le droit de lire la paie.'] },
  orga: { t: 'Lettre de mission des directions', k: 'Note', from: 'Gérard Blanc', d: '4 janvier 2027', lines: [
    '#abo|Antoine Renaud répond de la billetterie : ventes, abonnés, et tout ce que nous savons d\'eux.',
    '#rh|Amandine Brun répond des dossiers du personnel, y compris des bulletins que Nadia prépare.',
    '#bout|Sonia Pereira répond de la boutique, de ses ventes et de son serveur.',
    '#marque|Je garde moi-même la marque Aurora Sport et le nom de domaine : personne d\'autre ne les engage.',
    '#stage|Loïc Marchand répond des stages, inscriptions et fiches sanitaires comprises.',
    '#appli|Karim Haddad répond des logiciels développés en interne, code compris.'] },
  exploit: { t: 'Tableau d\'exploitation', k: 'Tableau', from: 'Quentin Lemaire', d: '15 mars 2027', lines: [
    '#sof|Base des abonnés et code source : sauvegarde et droits techniques tenus par Sofiane Benali.',
    '#quen|Dossiers du personnel et fiches sanitaires (SRV-FICHIERS01) : sauvegarde et droits techniques tenus par Quentin Lemaire.',
    '#onda|SRV-BOUT01 : exploité par Ondalis depuis 2025, contrat d\'infogérance.',
    '#dom|Nom de domaine : le compte du bureau d\'enregistrement est administré par Sofiane Benali.',
    'Ancienne colonne « propriétaire », non tenue à jour : Quentin partout.'] },
  campagne: { t: 'Contrat Courrieline, extraits', k: 'Contrat', from: 'Emma Fontaine', d: '12 janvier 2027', lines: [
    '#instr|Courrieline envoie la lettre d\'information aux 11 200 abonnés d\'Aurora, sur instruction écrite d\'Aurora.',
    '#but|Aurora fixe le contenu, la fréquence et la liste des destinataires.',
    '#nonpropre|Courrieline s\'interdit d\'utiliser les adresses pour son propre compte.'] },
  ligue: { t: 'Convention avec la Ligue régionale', k: 'Contrat', from: 'Loïc Marchand', d: '8 septembre 2026', lines: [
    'Aurora transmet chaque année la liste de ses 310 licenciés.',
    '#propre|La Ligue tient son propre fichier, pour ses statistiques et ses sélections. Elle en fixe seule l\'usage et la durée.',
    'Aucune des deux parties ne donne d\'instruction à l\'autre sur ce fichier.'] },
  releve: { t: 'Relevé de terrain', k: 'Note', from: 'Hugo Bernard', d: '17 mars 2027', lines: [
    '#nas|Atelier : un boîtier de stockage de 4 To sous l\'établi d\'Agathe, branché au réseau. Il contient les plans de flocage et 900 bons clients. Il n\'est dans aucun inventaire.',
    '#saas|Commerce : Maya utilise Formulix, un service en ligne gratuit, pour inscrire les invités des partenaires. Nom, téléphone, régime alimentaire. Personne n\'est au courant.',
    '#alias|Accueil : l\'« ordinateur du hall » sans étiquette est en réalité PC-ACCUEIL, déjà inscrit : même numéro de série.',
    '#ecran|Réserve : un carton de souris neuves, moins de 10 € pièce, sans mémoire.'] },
  // ---- mission 4
  textes: { t: 'Rappel des textes et recommandations (France)', k: 'Note', from: 'Nora Belkacem', d: '1er avril 2027', lines: [
    '#cc|Pièces comptables : dix ans à compter de la clôture de l\'exercice (code de commerce, article L123-22). Au-delà d\'un an ou deux, elles n\'ont plus à rester dans l\'outil courant.',
    '#ct|Double des bulletins de paie gardé par l\'employeur : cinq ans à compter de leur remise (code du travail, article L3243-4). Un bulletin électronique doit en plus rester disponible pour le salarié bien plus longtemps (article D3243-8) : c\'est un autre jeu de données.',
    '#cnilrh|Vivier de candidats non retenus : deux ans au plus après le dernier contact, si la personne ne s\'y oppose pas (recommandation de la CNIL).',
    '#csi|Images des caméras : un mois au plus, hors procédure (code de la sécurité intérieure, article L252-5).',
    '#log|Journaux de connexion : entre six mois et un an dans le cas courant (CNIL, délibération 2021-122).',
    '#presc|Contrats commerciaux : une action reste en général possible pendant cinq ans (code de commerce, article L110-4). Par prudence, Aurora compte à partir de la fin du contrat.',
    '#discri|Hors de ce calendrier : l\'avocat garde à part de quoi répondre à une action en discrimination, cinq ans après que le poste a été pourvu (code du travail, article L1134-5).',
    '#min|Aucun texte ne justifie « on ne sait jamais ».'] },
  metier: { t: 'Ce que disent les services', k: 'Note', from: 'L\'administrateur', d: '2 avril 2027', lines: [
    'Marc, comptabilité : « Je rouvre une facture pendant deux ans, trois au grand maximum. »',
    'Julie, RH : « Je rappelle parfois un candidat six mois après. Mais je rouvre le fichier chaque semaine, donc il est toujours récent. »',
    'Mehdi, sûreté : « Un incident m\'est signalé dans les cinq jours. »',
    '#loic|Loïc, sport : « L\'assureur du stage peut réclamer la fiche sanitaire deux mois après la fin. Ensuite, plus jamais. »',
    'Thomas, commerce : « Nos contrats durent trois ans en général. »'] },
  alertes: { t: 'Dossiers signalés cette semaine', k: 'Courriel', from: 'Nora Belkacem', d: '5 avril 2027', lines: [
    '#vannier|Rodolphe Vannier, candidat écarté en 2024, a saisi le conseil de prud\'hommes le 22 mars. Son dossier est une pièce du litige.',
    '#police|La police a demandé par réquisition l\'extrait de la caméra 7 du 3 avril.',
    '#lac|L\'ancien contrat Autocars Delta, terminé en 2021, fait l\'objet d\'une assignation reçue le 30 mars.',
    '#marc|Marc aimerait garder les factures de 2014 « au cas où ».',
    '#quentin|Quentin trouve les journaux de 2024 pratiques pour comparer les pics de charge.'] },
  sauvegarde: { t: 'Politique de sauvegarde, extrait', k: 'Politique', from: 'Sofiane Benali', d: '12 janvier 2027', lines: [
    '#rot|Une sauvegarde vit 90 jours, puis elle est écrasée. Elle est verrouillée contre toute modification pendant ce temps.',
    '#rejeu|Le journal des suppressions est conservé à part, avec les seuls identifiants techniques. Il peut être rejoué après une restauration.',
    'Dernière restauration complète : 8 février 2027.'] },
  // ---- mission 5
  annonce: { t: 'Message d\'un acheteur', k: 'Courriel', from: 'D. Kermorvan', d: '23 avril 2027', lines: [
    'Bonjour, j\'ai acheté samedi un disque d\'occasion sur une brocante en ligne. Il contient des documents à votre nom.',
    '#phy|C\'est un disque mécanique de 320 Go, au format 2,5 pouces. L\'étiquette porte « OEM Imprex, usage interne ».',
    '#noms|Les 1 140 fichiers s\'appellent scan_0001.pdf, scan_0002.pdf… Aucun tableur, aucun courriel.',
    '#date|Le plus récent est daté du 19 février 2027.',
    '#chiffre|Je l\'ai simplement branché : rien n\'était chiffré.',
    '#rendre|Je ne l\'ai montré à personne et je peux vous le rendre.'] },
  recycleur: { t: 'Bordereau Écobloc', k: 'Certificat', from: 'Écobloc Recyclage', d: '2 février 2027', lines: [
    '#enlev|Enlèvement le 28 janvier 2027 : 14 disques de 3,5 pouces, 1 à 4 To.',
    '#serie|14 numéros de série relevés, 14 disques fondus, attestation jointe.',
    'Aucun autre passage depuis.'] },
  copieur: { t: 'Fin de location du copieur du 2e étage', k: 'Contrat', from: 'Imprex Location', d: '24 février 2027', lines: [
    '#retour|Copieur multifonction Imprex C450, repris le 24 février 2027 par notre transporteur.',
    '#disque|Caractéristiques : numérisation, télécopie, file d\'attente sur disque interne de 320 Go.',
    '#option|Option non souscrite : chiffrement du disque et effacement en fin de contrat.',
    '#garder|Le client peut conserver le disque en fin de location, pour 90 €.'] },
  registre: { t: 'Registre des sorties, premier trimestre', k: 'Tableau', from: 'Hugo Bernard', d: '31 mars 2027', lines: [
    '#cle|11 février : clé USB de 32 Go perdue par Loïc, retrouvée le 15 dans sa voiture, scellé intact.',
    '#portable|22 février : portable du commerce rendu, disque SSD de 512 Go chiffré depuis sa livraison, toujours au coffre.',
    '#bande|1er mars : quatre bandes de sauvegarde sorties du robot, rangées au coffre du siège.',
    '#rien|Copieurs et imprimantes : aucune ligne. Hugo : « Ce ne sont pas des ordinateurs, je ne les inscris pas. »'] },
  regle88: { t: 'Règle d\'assainissement d\'Aurora', k: 'Politique', from: 'Karim Haddad', d: '15 avril 2027', lines: [
    '#fig|Le choix suit le schéma du guide NIST SP 800-88, révision 2 : réemploi ou non, niveau, sortie ou non de l\'entreprise.',
    '#non|Aucun réemploi prévu : détruire.',
    '#bas|Niveau bas ou modéré : effacer (clear) si le support reste chez nous, purger (purge) s\'il sort.',
    '#haut|Niveau élevé : purger si le support reste, détruire (destroy) s\'il sort.',
    '#broy|Le broyage d\'un disque ou d\'un SSD est réservé au niveau bas. Au-dessus : fusion ou incinération. Notre démagnétiseur de 2009 n\'est pas un matériel évalué : il ne remplace aucune des deux.',
    '#deux|Deux signatures : celui qui vérifie que l\'outil a fini, celui qui valide que le résultat suffit.'] },
  // ---- mission 6
  parc6: { t: 'Dates de fin annoncées par les fournisseurs', k: 'Tableau', from: 'Sofiane Benali', d: '3 mai 2027', lines: [
    '#eol|EOL (End of Life), dans ce tableau : le fournisseur ne vend plus le produit. EOS (End of Support) : plus aucun correctif.',
    '#bill|SRV-BILL02, vente en ligne : système de 2016, EOS le 12 janvier 2027. Répond directement sur Internet.',
    '#vpn|Boîtier d\'accès distant de la boutique : EOS le 31 mai 2027. En bordure du réseau.',
    '#caisse|Logiciel de caisse Comptoir 7 : EOS le 30 juin 2027. Joignable du seul réseau de la boutique.',
    '#mur|Mur d\'écrans du hall : EOL le 1er mars 2027, EOS le 31 mars 2031.',
    '#badge|Contrôleur de badges du stade : EOS le 30 septembre 2026. Remplaçant livré en cinq mois.',
    '#tab|Quinze tablettes de guichet : EOS le 31 août 2027.',
    '#atelier|srv-atelier-old : EOS en 2023, allumé, aucune connexion depuis 14 mois.'] },
  compta6: { t: 'Ancienne comptabilité Factura 9', k: 'Courriel', from: 'Claire Dubois', d: '4 mai 2027', lines: [
    '#garde|Les exercices 2017 à 2023 ne sont lisibles que dans Factura 9. Je dois pouvoir les produire dix ans après chaque clôture.',
    '#eos|L\'éditeur a cessé tout support en décembre 2025.',
    '#export|Il propose un export complet, avec un visualiseur libre, pour 4 500 €.'] },
  blanc6: { t: 'Le hall doit impressionner', k: 'Courriel', from: 'Gérard Blanc', d: '5 mai 2027', lines: [
    '#envie|On me dit que notre mur d\'écrans est « en fin de vie ». Changez-le avant l\'été, 22 000 €, c\'est une priorité.',
    'Je signe ce que Karim me présente, à condition de comprendre à quoi je renonce.'] },
  enveloppe6: { t: 'Enveloppe et calendrier', k: 'Note', from: 'Karim Haddad', d: '6 mai 2027', lines: [
    '#eur|45 000 € jusqu\'à décembre. Pas un euro de plus.',
    '#jours|40 jours de travail disponibles dans l\'équipe d\'ici fin août.',
    '#signe|Un équipement hors support qui reste en service demande une signature : celle du propriétaire métier, pas celle de l\'informatique.'] },
  // ---- mission 7
  politique7: { t: 'Déclaration des contrôles, janvier 2027', k: 'Politique', from: 'Ondalis pour Aurora', d: '18 janvier 2027', lines: [
    'C1. Tout document confidentiel ou restreint porte une étiquette lisible par les outils.',
    'C2. Les supports amovibles sont chiffrés.',
    'C3. Les partages externes sont revus chaque trimestre par le propriétaire.',
    'C4. Les portables sont chiffrés au repos.',
    'C5. Les alertes de la DLP sont traitées sous deux jours ouvrés.',
    'C6. Les échanges avec le cabinet comptable sont chiffrés en transit.'] },
  releve7: { t: 'Relevés du 27 mai', k: 'Tableau', from: 'L\'administrateur', d: '27 mai 2027', lines: [
    '#etiq|Sur 60 documents confidentiels ou restreints tirés au sort, 41 portent la mention en pied de page. Parmi eux, 9 seulement portent aussi l\'étiquette dans leurs propriétés.',
    '#usb|Clés remises par l\'informatique : 38 sur 38 chiffrées, contrôle par numéro de série.',
    '#usb2|Ports USB des postes : toute autre clé est acceptée, en lecture et en écriture.',
    '#bl|Portables : 212 sur 212 chiffrés selon la console de gestion, export daté du 27 mai.',
    '#tls|Cabinet comptable : TLS exigé, certificat vérifié, 30 envois sur 30 conformes.'] },
  dires7: { t: 'Réponses des équipes', k: 'Note', from: 'Entretiens du 26 mai', d: '26 mai 2027', lines: [
    '#revue|Ondalis, sur la revue des partages : « Elle est faite, bien sûr. » Aucun compte rendu, aucune date, aucun nom.',
    '#file|Hugo, sur les alertes : « La file en compte 640. La plus ancienne est de février. Personne ne me l\'a confiée. »',
    '#mot|Ondalis, sur la DLP : « Elle cherche le mot confidentiel. C\'est ce que fait tout le monde. »'] },
  tailor7: { t: 'Adaptation du socle, tableau d\'Ondalis', k: 'Tableau', from: 'Ondalis pour Aurora', d: '18 janvier 2027', lines: [
    '#t1|Contrôles des réseaux sans fil au dépôt : écartés, il n\'y a aucun réseau sans fil au dépôt.',
    '#t2|Journalisation de l\'accès aux fiches sanitaires : écartée, trop coûteuse.',
    '#t3|Verrouillage de session : réglé à 10 minutes au siège, 2 minutes aux guichets.',
    '#t4|Chiffrement du poste de caisse, impossible sur ce matériel : remplacé par un local fermé, un disque scellé et un contrôle mensuel tracé.',
    '#t5|Contrôle d\'accès multifacteur des administrateurs : écarté, les administrateurs le trouvent pénible.',
    '#t6|Sauvegarde du poste d\'affichage : écartée, il ne stocke rien et se réinstalle en dix minutes.',
    '#t7|Destruction des supports : remplacée par « une vigilance accrue ».'] },
  // ---- mission 8
  cession: { t: 'Contrat de cession des stages, extraits', k: 'Contrat', from: 'Gérard Blanc et Cap Vallée', d: '14 juin 2027', lines: [
    '#date|Le 30 juin 2027 à minuit, l\'activité « stages et école de sport » passe d\'Aurora à l\'association Cap Vallée.',
    '#a4|Article 4 : les inscriptions aux stages qui commencent après le 30 juin 2027 sont transmises à Cap Vallée, fiches sanitaires comprises, après information des familles.',
    '#a5|Article 5 : à cette date, Cap Vallée décide seule de l\'usage de ces données.',
    '#a6|Article 6 : Aurora conserve ses propres factures et ses obligations comptables.',
    '#a7|Article 7 : Aurora efface toute autre donnée des stages et en apporte la preuve.',
    '#a8|Article 8 : jusqu\'au 31 décembre 2027, Aurora héberge l\'application d\'inscription pour Cap Vallée, sur ses instructions écrites.'] },
  nora8: { t: 'Ce que je veux voir au dossier', k: 'Courriel', from: 'Nora Belkacem', d: '18 juin 2027', lines: [
    '#photo|Les parents ont accepté les photos pour le site d\'Aurora, et pour rien d\'autre. Cap Vallée n\'est pas Aurora.',
    '#finies|Les fiches sanitaires du stage de Pâques, terminé le 2 avril, ne servent plus à personne depuis le 2 juin.',
    '#litige|Un parent conteste une facture du stage de février. Sa facture et son contrat restent chez nous.',
    '#noir|Ce qui échappe à notre main doit être écrit noir sur blanc. Ne promets pas ce que tu ne peux pas vérifier.'] },
  loic8: { t: 'Où sont les données des stages', k: 'Note', from: 'Loïc Marchand', d: '17 juin 2027', lines: [
    '#app|L\'application d\'inscription, sur srv-app01. C\'est la référence.',
    '#exp|Un export « stages_2027.xlsx » sur le partage Sport, pour les plannings.',
    '#bk|Les sauvegardes : verrouillées 90 jours, puis écrasées.',
    '#test|Ah oui : en mars, Sofiane a copié la base dans l\'environnement de test, avec les vrais noms.',
    '#tab|La tablette des encadrants, chiffrée depuis l\'achat. Cap Vallée la récupère.',
    '#tel|Certains animateurs ont photographié la liste avec leur propre téléphone. Je ne sais pas lesquels.',
    '#nuage|Les photos sont dans un espace de stockage en ligne. Nous détenons la clé de chiffrement, l\'hébergeur n\'a que des données illisibles.'] },
  tarif8: { t: 'Grille tarifaire et marges des stages', k: 'Tableau', from: 'Claire Dubois', d: '10 juin 2027', lines: [
    'Coût de revient, marge par semaine, remises aux comités d\'entreprise.',
    '#nda|Accord signé le 2 juin avec Cap Vallée : ces chiffres restent secrets jusqu\'à la fin de 2029.'] },
  presse8: { t: 'Communiqué de la cession', k: 'Note', from: 'Emma Fontaine', d: '16 juin 2027', lines: [
    '#emb|Diffusion libre à partir du 1er juillet 2027, 9 h. Avant, seuls les signataires sont au courant.',
    '#perso|Deux animateurs apprendront ce jour-là qu\'ils changent d\'employeur : ils doivent l\'entendre de nous d\'abord.'] },
  sante8: { t: 'Inscriptions des stages d\'été', k: 'Tableau', from: 'Loïc Marchand', d: '18 juin 2027', lines: [
    '#ete|142 enfants, stages du 5 juillet au 27 août. Allergies, traitements, contacts des parents.',
    'Accès : Loïc, l\'infirmière, deux animateurs référents.'] },
  affiche8: { t: 'Affiche « Stages d\'été »', k: 'Note', from: 'Emma Fontaine', d: '3 mai 2027', lines: [
    '#mur|Affichée dans la boutique, au stade et sur le site depuis le 3 mai.',
    'Dates, tarifs et numéro de téléphone du club.'] },
};
// phrase → { key, text } ; ref = 'pièce:clé'
X.linesOf = id => ((X.DOCS[id] || {}).lines || []).map((s, i) => { const m = /^#(\w+)\|([\s\S]*)$/.exec(s); return m ? { key: m[1], text: m[2] } : { key: String(i), text: s }; });
X.quote = ref => { const [d, k] = String(ref || '').split(':'); const l = X.linesOf(d).find(x => x.key === k); return l ? { doc: X.DOCS[d].t, text: l.text } : null; };

// ===================================================================== 1. classification des informations (2.1)
X.ITEMS = {
  frequ: { n: 'Fréquentation par mois', doc: 'frequ', lvl: 0, why: ['pub'], cites: ['frequ:publie'], over: 'Emma attend trois jours une autorisation pour citer un chiffre qui est déjà en ligne. Les gens apprennent à ignorer le tampon.' },
  annuaire: { n: 'Annuaire des services', doc: 'annuaire', lvl: 1, why: ['int'], cites: ['annuaire:tous', 'annuaire:demarche'], under: 'Publié sur le site, l\'annuaire nourrit des appels qui se font passer pour l\'informatique.', over: 'Quatre cents personnes demandent un accès nominatif pour trouver un numéro de poste.' },
  maillot: { n: 'Visuel du nouveau maillot', doc: 'maillot', lvl: 2, why: ['contrat', 'perte'], cites: ['maillot:clause'], until: '2027-03-12', under: 'Un vendeur partage le visuel dix jours trop tôt. L\'équipementier réclame 40 000 €.', over: 'Trois personnes nommées seulement : l\'imprimeur ne reçoit pas le fichier et l\'affiche sera en retard.' },
  sante: { n: 'Fiches sanitaires du stage', doc: 'sante', lvl: 3, why: ['pers'], cites: ['sante:allergie'], under: 'Le tableur circule dans l\'équipe. Un parent retrouve le traitement de sa fille dans un groupe de discussion.' },
  budget: { n: 'Budget billetterie, version de travail', doc: 'budget', lvl: 2, why: ['perte'], cites: ['budget:nego'], under: 'Une plateforme de revente connaît le prix plancher avant la réunion. La négociation est finie.', over: 'Le coffre à accès nominatif ralentit trois personnes qui travaillent ensemble tous les jours.' },
  rondes: { n: 'Plan des issues et des rondes', doc: 'rondes', lvl: 3, why: ['sec', 'pers'], cites: ['rondes:rondes', 'rondes:foule'], under: 'Le plan passe de main en main chez les saisonniers. Un soir de match, quelqu\'un entre par le quai C.' },
  badge: { n: 'Procédure de demande de badge', doc: 'badge', lvl: 1, why: ['int'], cites: ['badge:neuf', 'badge:proc'], under: 'Publiée dehors, elle explique à un inconnu quel formulaire imiter.', over: 'Le nouvel arrivant ne peut pas lire la procédure qui lui donnerait accès à la procédure.' },
  sponsor: { n: 'Contrat Brasserie du Lac', doc: 'sponsor', lvl: 2, why: ['contrat'], cites: ['sponsor:art9'], under: 'Un autre partenaire apprend les remises accordées. Aurora a rompu l\'article 9.', over: 'Claire doit demander une dérogation à chaque facture du partenaire.' },
  affiche8: { n: 'Affiche des stages d\'été', doc: 'affiche8', lvl: 0, why: ['pub'], cites: ['affiche8:mur'], over: 'La boutique décroche une affiche que tout le quartier a déjà lue.' },
  sante8: { n: 'Inscriptions des stages d\'été', doc: 'sante8', lvl: 3, why: ['pers'], cites: ['sante8:ete'], under: 'La liste part en pièce jointe à toute l\'équipe d\'animation, allergies comprises.' },
  tarif8: { n: 'Grille tarifaire et marges', doc: 'tarif8', lvl: 2, why: ['contrat'], cites: ['tarif8:nda'], under: 'Un comité d\'entreprise lit la marge exacte et renégocie. L\'accord de secret est rompu.', over: 'Claire et Cap Vallée ne peuvent plus préparer la transition ensemble.' },
  presse8: { n: 'Communiqué de la cession', doc: 'presse8', lvl: 2, why: ['pers', 'perte'], cites: ['presse8:emb', 'presse8:perso'], until: '2027-07-01', under: 'Deux animateurs découvrent leur changement d\'employeur dans le journal.', over: 'Emma n\'arrive pas à préparer l\'annonce avec l\'agence de presse.' },
};
X.ASSETS = {
  srvfic: { n: 'SRV-FICHIERS01', d: 'Serveur de fichiers du siège', holds: ['annuaire', 'budget', 'sante'] },
  cleloic: { n: 'Clé USB de Loïc', d: 'Emportée au gymnase', holds: ['sante'] },
  affich: { n: 'Écran du hall', d: 'Affiche en boucle', holds: ['frequ'] },
  portemma: { n: 'Portable d\'Emma', d: 'Communication', holds: ['frequ', 'maillot', 'badge'] },
};
const clsNew = () => ({ lvl: null, why: '', until: '' });
X.assetLvl = a => Math.max(...X.ASSETS[a].holds.map(i => X.ITEMS[i].lvl));
X.clsGaps = (L, id) => { const s = L.cls[id], t = X.ITEMS[id], g = []; if (!s) return ['absent']; if (s.lvl !== t.lvl) g.push('lvl'); if (!t.why.includes(s.why)) g.push('why'); if (!t.cites.includes(L.cite['cls:' + id])) g.push('cite'); if ((t.until || '') !== (s.until || '')) g.push('until'); return g; };
// ce qui arrive dans le mois, avec l'étiquette choisie par l'apprenant
X.playCls = L => Object.keys(L.cls).map(id => { const s = L.cls[id], t = X.ITEMS[id]; if (s.lvl == null) return { id, k: 'none', x: 'Sans étiquette, chacun décide à sa façon. Rien ne se passe, jusqu\'au jour où.' };
  if (s.lvl < t.lvl) return { id, k: 'leak', x: t.under }; if (s.lvl > t.lvl) return { id, k: 'over', x: t.over };
  if (t.until && !s.until) return { id, k: 'over', x: 'Six mois plus tard, l\'étiquette est toujours là alors que tout est public. Plus personne ne la prend au sérieux.' };
  if (s.until && !t.until) return { id, k: 'leak', x: 'L\'étiquette tombe à la date inscrite, alors que rien dans la pièce n\'annonce une fin.' };
  return { id, k: 'ok', x: 'L\'étiquette dit ce qu\'il faut, à ceux qu\'il faut.' }; });

// ===================================================================== 2. matrice de manipulation (2.2)
X.ACTS = [
  ['marq', 'Marquer', 'Marking', ['Rien', 'Mention lisible en pied de page', 'Mention et étiquette lisible par les outils', 'Mention, étiquette et filigrane au nom du lecteur']],
  ['stoc', 'Ranger', 'Storage', ['N\'importe où, compte personnel compris', 'Espaces d\'Aurora', 'Espace du service, chiffré', 'Coffre à accès nominatif et journalisé']],
  ['envo', 'Envoyer dehors', 'Transfer', ['Librement', 'Depuis la messagerie d\'Aurora', 'Lien nominatif qui expire, destinataire sous contrat', 'Interdit, sauf accord écrit du propriétaire']],
  ['papi', 'Imprimer', 'Hard copy', ['Librement', 'Impression libérée au badge', 'Badge et armoire fermée', 'Exemplaires numérotés, remis en main propre']],
  ['tran', 'Transporter', 'Media transport', ['Sans condition', 'Support fourni par Aurora', 'Support chiffré', 'Support chiffré, remis contre signature']],
  ['detr', 'Détruire', 'Disposal', ['Corbeille', 'Corbeille fermée ou suppression simple', 'Broyeur ou effacement, avec trace', 'Purge ou destruction, avec certificat']],
];
// chaque cas : case de la matrice [niveau, geste], force minimale et maximale acceptées
X.CASES = [
  { id: 'k1', l: 0, a: 'envo', lo: 0, hi: 0, t: 'Emma envoie l\'affiche du match à la mairie.', weak: '', strong: 'La mairie attend un lien, un code, un accord écrit. L\'affiche arrive après le match.' },
  { id: 'k2', l: 0, a: 'papi', lo: 0, hi: 1, t: 'La boutique imprime 300 affiches.', strong: 'Sonia numérote trois cents affiches destinées à la rue.' },
  { id: 'k17', l: 0, a: 'stoc', lo: 1, hi: 1, t: 'L\'imprimeur demande l\'affiche officielle, prix compris.', weak: 'L\'original traînait dans un dossier personnel partagé. Quelqu\'un a changé le prix : trois cents affiches fausses. Public ne veut pas dire « sans importance ».', strong: 'L\'affiche est enfermée dans l\'espace chiffré d\'un seul service. La boutique ne la trouve pas et en refait une, avec l\'ancien prix.' },
  { id: 'k3', l: 1, a: 'envo', lo: 1, hi: 1, t: 'Hugo envoie la procédure de badge à un technicien d\'Ondalis.', weak: 'La procédure part depuis une adresse personnelle. Personne ne sait plus où elle est.', strong: 'Le technicien attend deux jours un document que tout le personnel peut lire.' },
  { id: 'k4', l: 1, a: 'stoc', lo: 1, hi: 1, t: 'Un vendeur cherche l\'annuaire depuis la boutique.', weak: 'La seule copie à jour est sur le compte personnel d\'un ancien stagiaire.', strong: 'L\'annuaire est au coffre : le vendeur appelle l\'accueil, qui appelle l\'informatique.' },
  { id: 'k5', l: 2, a: 'marq', lo: 2, hi: 2, t: 'L\'outil de messagerie doit reconnaître le contrat Brasserie du Lac.', weak: 'La mention est une image en bas de page. L\'outil ne la lit pas et laisse passer le fichier.', strong: 'Un filigrane nominatif sur chaque version de travail : le contrat devient illisible.' },
  { id: 'k6', l: 2, a: 'envo', lo: 2, hi: 2, t: 'Claire envoie le budget au cabinet comptable, sous contrat.', weak: 'Le fichier part en pièce jointe. Le cabinet le transfère, sans trace ni date de fin.', strong: 'Il faut un accord écrit à chaque envoi, chaque semaine. Claire finit par utiliser sa messagerie personnelle.' },
  { id: 'k7', l: 2, a: 'papi', lo: 1, hi: 2, t: 'Thomas imprime un contrat pour une signature.', weak: 'Le contrat attend dans le bac de l\'imprimante du couloir, tout l\'après-midi.', strong: 'Un registre et une remise en main propre pour un document que deux parties signent le jour même.' },
  { id: 'k8', l: 2, a: 'stoc', lo: 2, hi: 2, t: 'Marc et Claire modifient le budget ensemble.', weak: 'Le budget est lisible par les 400 comptes de l\'entreprise.', strong: 'Le coffre n\'ouvre le fichier qu\'à une personne à la fois. Ils en font une copie sur le bureau.' },
  { id: 'k9', l: 3, a: 'stoc', lo: 3, hi: 3, t: 'Après une fuite, Nora demande qui a ouvert les fiches sanitaires.', weak: 'Aucun journal d\'accès. Impossible de dire qui a lu la fiche.' },
  { id: 'k10', l: 3, a: 'envo', lo: 3, hi: 3, t: 'Un inconnu, « assureur du stage », demande les fiches par courriel.', weak: 'Un lien part vers une adresse que personne n\'a vérifiée.' },
  { id: 'k11', l: 3, a: 'tran', lo: 2, hi: 3, t: 'Loïc emporte les fiches au gymnase et oublie sa sacoche dans le tram.', weak: 'La clé se lit sur n\'importe quel ordinateur. Soixante-quatre familles à prévenir.' },
  { id: 'k12', l: 3, a: 'papi', lo: 2, hi: 3, t: 'Mehdi imprime le plan des rondes pour six agents.', weak: 'Un septième exemplaire traîne au vestiaire. Personne ne sait combien il y en avait.' },
  { id: 'k13', l: 3, a: 'detr', lo: 3, hi: 3, t: 'Le disque qui portait les fiches part au recyclage.', weak: 'Le disque sort sans certificat. Six mois plus tard, personne ne peut prouver qu\'il a été traité.' },
  { id: 'k14', l: 2, a: 'detr', lo: 2, hi: 3, t: 'L\'ancien contrat papier d\'un partenaire est jeté.', weak: 'Le contrat est lu dans la benne, un soir de sortie des poubelles.' },
  { id: 'k15', l: 1, a: 'detr', lo: 1, hi: 2, t: 'L\'accueil jette l\'annuaire de l\'an dernier.', weak: 'L\'annuaire est posé sur la pile de brouillons, à la portée des visiteurs.', strong: 'Un certificat de destruction pour une liste de numéros de poste. L\'accueil garde tout dans un placard.' },
  { id: 'k16', l: 1, a: 'marq', lo: 1, hi: 2, t: 'Un salarié se demande s\'il peut montrer une note à son voisin.', weak: 'Rien sur la note. Il suppose qu\'elle est publique.', strong: 'Un filigrane à son nom sur le menu de la cantine.' },
];
X.playMat = L => X.CASES.map(c => { const v = L.mat[c.l][c.a]; return { id: c.id, k: v < c.lo ? 'leak' : v > c.hi ? 'over' : 'ok', c, v, x: v < c.lo ? c.weak : v > c.hi ? c.strong : 'La règle tient, et le travail se fait.' }; });
X.matMono = L => X.ACTS.every(([a]) => [1, 2, 3].every(l => L.mat[l][a] >= L.mat[l - 1][a]));
X.MAT0 = () => [{ marq: 0, stoc: 2, envo: 2, papi: 1, tran: 1, detr: 1 }, { marq: 1, stoc: 2, envo: 2, papi: 1, tran: 1, detr: 1 }, { marq: 1, stoc: 1, envo: 1, papi: 1, tran: 1, detr: 1 }, { marq: 1, stoc: 2, envo: 2, papi: 1, tran: 0, detr: 2 }];

// ===================================================================== 3. inventaire et rôles (2.3, 2.4)
X.PEOPLE = ['Antoine Renaud', 'Amandine Brun', 'Sonia Pereira', 'Gérard Blanc', 'Loïc Marchand', 'Karim Haddad', 'Sofiane Benali', 'Quentin Lemaire', 'Ondalis', 'Nora Belkacem', 'Emma Fontaine', 'Claire Dubois'];
X.INV = {
  abo: { n: 'Base des abonnés', d: '11 200 personnes, serveur de la billetterie', kind: 'int', own: 'Antoine Renaud', cus: 'Sofiane Benali', cites: ['orga:abo'] },
  rh: { n: 'Dossiers du personnel', d: 'Contrats, paie, évaluations', kind: 'int', own: 'Amandine Brun', cus: 'Quentin Lemaire', cites: ['orga:rh'] },
  srvb: { n: 'SRV-BOUT01', d: 'Serveur de la boutique, une machine dans la réserve', kind: 'tan', own: 'Sonia Pereira', cus: 'Ondalis', cites: ['orga:bout'] },
  dom: { n: 'Marque et nom de domaine', d: 'aurora-sport.fr et le nom Aurora Sport', kind: 'int', own: 'Gérard Blanc', cus: 'Sofiane Benali', cites: ['orga:marque'] },
  san: { n: 'Fiches sanitaires des stages', d: 'Santé des enfants inscrits', kind: 'int', own: 'Loïc Marchand', cus: 'Quentin Lemaire', cites: ['orga:stage'] },
  code: { n: 'Code source de l\'application de prêt', d: 'Écrit en interne depuis 2024', kind: 'int', own: 'Karim Haddad', cus: 'Sofiane Benali', cites: ['orga:appli'] },
};
X.KIND = [['tan', 'Tangible : on peut le toucher'], ['int', 'Intangible : une donnée, un droit, une réputation']];
X.FOUND = {
  nas: { n: 'Boîtier de stockage de l\'atelier', truth: 'add', x: { skip: 'Trois mois plus tard, le boîtier tombe en panne. Neuf cents bons clients disparaissent et personne ne savait qu\'ils existaient.', link: 'Rattaché à une fiche qui n\'a rien à voir, le boîtier reste invisible pour la sauvegarde.' } },
  saas: { n: 'Formulix, service en ligne du commerce', truth: 'add', x: { skip: 'Le service gratuit ferme en juin. Les régimes alimentaires des invités sont toujours chez lui.', link: 'Confondu avec un outil déjà connu, le service n\'est ni évalué ni encadré par un contrat.' } },
  alias: { n: 'L\'« ordinateur du hall »', truth: 'link', x: { add: 'Deux fiches pour une machine : la moitié des correctifs part vers un fantôme.', skip: 'Écarté sans rapprochement, il sera redécouvert au prochain relevé.' } },
  souris: { n: 'Carton de souris neuves', truth: 'skip', x: { add: 'Quarante fiches de plus à tenir, pour du matériel sans donnée ni valeur. L\'inventaire devient illisible.', link: 'Rattachées à un poste, les souris suivent sa fiche jusqu\'au recyclage. Pour rien.' } },
};
X.FOUNDV = [['add', 'Inscrire à l\'inventaire'], ['link', 'Rattacher à une fiche existante'], ['skip', 'Écarter : hors du périmètre']];
X.ROLES = [['ctrl', 'Controller : décide du but et des moyens'], ['proc', 'Processor : traite pour le compte d\'un autre, sur instruction'], ['subj', 'Data subject : la personne dont parlent les données'], ['cust', 'Custodian : garde et applique, en interne']];
X.PARTIES = {
  aur: { n: 'Aurora, pour la lettre d\'information', truth: 'ctrl', cites: ['campagne:but', 'campagne:instr'] },
  cour: { n: 'Courrieline, pour la lettre d\'information', truth: 'proc', cites: ['campagne:instr', 'campagne:nonpropre', 'campagne:but'] },
  abon: { n: 'Un abonné qui reçoit la lettre', truth: 'subj', cites: ['campagne:instr'] },
  lig: { n: 'La Ligue, pour son fichier de licenciés', truth: 'ctrl', cites: ['ligue:propre'] },
  aur8: { n: 'Aurora, pour ses factures de stages, après le 30 juin', truth: 'ctrl', cites: ['cession:a6'] },
  cap8: { n: 'Cap Vallée, pour les inscriptions de l\'été, après le 30 juin', truth: 'ctrl', cites: ['cession:a5'] },
  heb8: { n: 'Aurora, quand elle héberge l\'application pour Cap Vallée', truth: 'proc', cites: ['cession:a8'] },
};
X.invGaps = (L, id) => { const s = L.inv[id], t = X.INV[id], g = []; if (s.kind !== t.kind) g.push('kind'); if (s.own !== t.own) g.push('own'); if (s.cus !== t.cus) g.push('cus'); if (!t.cites.includes(L.cite['inv:' + id])) g.push('cite'); return g; };
X.parOk = (L, id) => L.par[id] === X.PARTIES[id].truth && X.PARTIES[id].cites.includes(L.cite['par:' + id]);
// une semaine de demandes : chacune arrive chez le propriétaire inscrit au registre
X.WEEK = [
  { a: 'abo', t: 'Lundi. Un partenaire veut la liste des abonnés pour « une offre commune ».', ok: 'Antoine refuse : ce n\'est pas l\'usage annoncé aux abonnés.' },
  { a: 'rh', t: 'Mardi. Un chef de service demande à lire les évaluations de son équipe.', ok: 'Amandine accorde la lecture, pour cette équipe et pour un mois.' },
  { a: 'srvb', t: 'Mercredi. Ondalis propose d\'arrêter SRV-BOUT01 samedi à 15 h.', ok: 'Sonia déplace l\'arrêt à dimanche : samedi, la boutique fait un tiers de sa semaine.' },
  { a: 'dom', t: 'Jeudi. Une agence veut enregistrer « aurora-sport.shop ».', ok: 'Gérard Blanc accepte, au nom d\'Aurora et pas de l\'agence.' },
  { a: 'san', t: 'Vendredi. L\'infirmière demande l\'accès pour sa remplaçante.', ok: 'Loïc ouvre un accès nominatif, jusqu\'à la fin du stage.' },
  { a: 'code', t: 'Samedi. Un club voisin aimerait recevoir le code de l\'application.', ok: 'Karim fait d\'abord vérifier les licences et ce que le code révèle.' },
];
X.playWeek = L => X.WEEK.map(w => { const s = L.inv[w.a], t = X.INV[w.a]; if (!s) return null; if (!s.own) return { id: w.a, k: 'none', t: w.t, x: 'Aucun propriétaire inscrit. La demande fait le tour des bureaux pendant neuf jours.' };
  if (s.own === t.own) return { id: w.a, k: 'ok', t: w.t, x: w.ok }; if (s.own === t.cus) return { id: w.a, k: 'leak', t: w.t, x: `${s.own} sait ouvrir l'accès, alors l'accès est ouvert. Personne n'a demandé s'il le fallait.` };
  return { id: w.a, k: 'over', t: w.t, x: `La demande attend chez ${s.own}, qui n'a pas autorité sur cet actif et ne répond pas.` }; }).filter(Boolean);

// ===================================================================== 4. conservation (2.4)
X.DUR = [.25, .5, 1, 3, 6, 12, 24, 36, 60, 72, 120, 132, 240, 999];
X.ENDS = [['sup', 'Supprimer, sauvegardes comprises à leur expiration'], ['ano', 'Anonymiser, puis garder les totaux'], ['lais', 'Laisser en place, accès retiré']];
X.FATES = [['transf', 'Transférer au repreneur'], ['garder', 'Conserver chez Aurora'], ['detr', 'Détruire et prouver']];
X.SETS = {
  fact: { n: 'Factures et pièces comptables', own: 'Claire Dubois', lo: 120, hi: 132, alo: 12, ahi: 36, start: 'clot', ends: ['sup'], cites: ['textes:cc'],
    starts: [['clot', 'Clôture de l\'exercice', 0], ['emis', 'Émission de la facture', -9], ['ouv', 'Dernière ouverture du fichier', 60]],
    need: 'Mai 2037. Un contrôle porte sur l\'exercice 2027, clos il y a neuf ans et cinq mois.', needOk: 'La pièce est dans l\'archive. Le contrôle dure une heure.', needKo: 'La pièce a été détruite trop tôt. Aurora ne peut plus se justifier.',
    risk: 'Juin 2039. Une fuite touche l\'archive comptable.', riskOk: 'Les années qui n\'étaient plus dues n\'y étaient plus.', riskKo: 'Quinze ans de clients en plus dans la fuite. Aucun texte ne demandait de les garder.' },
  paie: { n: 'Double des bulletins de paie', own: 'Amandine Brun', lo: 60, hi: 72, alo: 1, ahi: 36, start: 'rem', ends: ['sup'], cites: ['textes:ct'],
    starts: [['rem', 'Remise du bulletin', 0], ['dep', 'Départ du salarié', 48], ['ouv', 'Dernière ouverture du fichier', 60]],
    need: 'Mars 2032. L\'inspection du travail demande un double de 2027.', needOk: 'Nadia le sort de l\'archive.', needKo: 'Le double a disparu avant la fin des cinq ans.',
    risk: 'Janvier 2036. Un compte RH est compromis.', riskOk: 'Les bulletins périmés n\'existent plus.', riskKo: 'Des salariés partis depuis huit ans apprennent que leur salaire circule.' },
  cand: { n: 'Vivier de candidats non retenus', own: 'Amandine Brun', lo: 6, hi: 24, alo: 1, ahi: 24, start: 'cont', ends: ['sup', 'ano'], cites: ['textes:cnilrh'],
    starts: [['cont', 'Dernier contact avec la personne', 0], ['ouv', 'Dernière ouverture du fichier par Julie', 48], ['rec', 'Fin de l\'année en cours', 6]],
    need: 'Octobre 2027. Julie veut rappeler une candidate reçue en avril.', needOk: 'Le dossier est encore là.', needKo: 'Le dossier est parti trop vite, la candidate aussi.',
    risk: 'Mai 2029. Un candidat de 2027 demande ce qu\'Aurora garde sur lui.', riskOk: 'Plus rien dans le vivier, et c\'est écrit au registre.', riskKo: 'Son CV est toujours là. « Le compteur repart à chaque ouverture », explique Julie.' },
  video: { n: 'Images des caméras', own: 'Mehdi Bouzid', lo: .25, hi: 1, alo: .25, ahi: 1, start: 'enr', ends: ['sup'], cites: ['textes:csi'],
    starts: [['enr', 'Enregistrement', 0], ['sig', 'Signalement d\'un incident', 1], ['ouv', 'Dernière consultation', 6]],
    need: '15 avril 2027. Un vol est signalé cinq jours après les faits.', needOk: 'Les images sont encore là.', needKo: 'Elles sont déjà effacées.',
    risk: 'Juin 2027. Un contrôle compare la règle affichée et le disque.', riskOk: 'Aucune image de plus d\'un mois.', riskKo: 'Des mois d\'images de spectateurs, sans raison de les avoir.' },
  logs: { n: 'Journaux de connexion', own: 'Karim Haddad', lo: 6, hi: 12, alo: 1, ahi: 12, start: 'ecr', ends: ['sup'], cites: ['textes:log'],
    starts: [['ecr', 'Écriture de la ligne', 0], ['ouv', 'Dernière analyse', 12], ['alert', 'Première alerte', 24]],
    need: 'Octobre 2027. Une intrusion est découverte ; elle a commencé cinq mois plus tôt.', needOk: 'Le premier accès se retrouve en une heure.', needKo: 'Les journaux s\'arrêtent avant le début. L\'enquête aussi.',
    risk: 'Juillet 2028. Un salarié conteste une sanction appuyée sur de vieux journaux.', riskOk: 'Rien au-delà d\'un an : la question ne se pose pas.', riskKo: 'Aurora doit expliquer pourquoi elle garde les horaires de chacun depuis des années.' },
  sante: { n: 'Fiches sanitaires des stages', own: 'Loïc Marchand', lo: 3, hi: 6, alo: .5, ahi: 6, start: 'fin', ends: ['sup'], cites: ['metier:loic'],
    starts: [['fin', 'Fin du stage', 0], ['insc', 'Date de l\'inscription', -3], ['maj', 'Majorité de l\'enfant', 96]],
    need: '28 mai 2027. L\'assureur du stage de Pâques réclame une fiche.', needOk: 'Loïc la retrouve dans l\'archive.', needKo: 'La fiche n\'existe plus, l\'accident n\'est pas indemnisé.',
    risk: 'Mai 2028. Le portable de Loïc est volé.', riskOk: 'Une seule saison concernée, celle en cours.', riskKo: 'Des enfants de saisons passées sont aussi sur la liste.' },
  contrat: { n: 'Contrats des partenaires', own: 'Thomas Vidal', lo: 60, hi: 72, alo: 1, ahi: 36, start: 'fin', ends: ['sup'], cites: ['textes:presc'],
    starts: [['fin', 'Fin du contrat', 0], ['sig', 'Signature', -36], ['ouv', 'Dernière ouverture du fichier', 36]],
    need: 'Quatre ans et demi après la fin d\'un contrat, le partenaire réclame une somme.', needOk: 'Le contrat signé règle la question.', needKo: 'Compté depuis la signature, le délai est passé avant la réclamation. Le contrat a été détruit.',
    risk: 'Huit ans après, l\'espace de stockage de Thomas est exposé.', riskOk: 'Seuls des contrats encore utiles s\'y trouvent.', riskKo: 'Les remises de partenaires oubliés sont en ligne.' },
  // mission 8 : le sort d'abord, la durée ensuite s'il y a lieu
  ete8: { n: 'Inscriptions et fiches de l\'été 2027', own: 'Loïc Marchand', fate: 'transf', cites: ['cession:a4'], x: { garder: 'Aurora garde la santé de 142 enfants pour une activité qu\'elle n\'exerce plus.', detr: 'Le 5 juillet, Cap Vallée accueille les enfants sans savoir qui est allergique.' } },
  paq8: { n: 'Fiches sanitaires du stage de Pâques', own: 'Loïc Marchand', fate: 'detr', cites: ['nora8:finies', 'cession:a7'], x: { garder: 'Personne ne s\'en sert. Elles attendent la prochaine fuite.', transf: 'Cap Vallée reçoit la santé d\'enfants qu\'elle n\'accueillera jamais. L\'article 4 ne le prévoit pas.' } },
  fac8: { n: 'Factures des stages, 2023 à 2027', own: 'Claire Dubois', fate: 'garder', lo: 120, hi: 132, cites: ['cession:a6', 'nora8:litige'], x: { transf: 'Les factures d\'Aurora sont chez un tiers le jour du contrôle.', detr: 'Plus aucune pièce pour justifier quatre ans de recettes.' } },
  pho8: { n: 'Photos des enfants', own: 'Emma Fontaine', fate: 'detr', cites: ['nora8:photo'], x: { transf: 'Une mère reconnaît sa fille sur l\'affiche de Cap Vallée. Elle n\'avait dit oui qu\'à Aurora.', garder: 'L\'activité est cédée. Le but annoncé aux parents n\'existe plus.' } },
};
X.HOLDS = {
  vannier: { n: 'Candidature de Rodolphe Vannier, 2024', set: 'cand', truth: true, x: 'La règle a effacé une pièce du procès. Le juge demande pourquoi.' },
  cam7: { n: 'Extrait de la caméra 7, 3 avril', set: 'video', truth: true, x: 'L\'extrait demandé par la police a disparu avec les autres.' },
  transv: { n: 'Contrat Autocars Delta, terminé en 2021', set: 'contrat', truth: true, x: 'Le contrat est détruit pendant l\'assignation.' },
  f2014: { n: 'Factures de 2014', set: 'fact', truth: false, x: 'Gel sans litige : des factures de 2014 restent « au cas où », pour toujours.' },
  l2024: { n: 'Journaux de 2024', set: 'logs', truth: false, x: 'Gel sans litige : trois ans de connexions gardés pour un graphique.' },
};
X.BK = [['', 'À décider'], ['rien', 'Ne rien prévoir'], ['purge', 'Effacer la ligne dans chaque sauvegarde existante'], ['rejeu', 'Laisser expirer en 90 jours et rejouer les suppressions après une restauration']];
X.eff = (id, r) => { const s = X.SETS[id].starts.find(x => x[0] === r.start); return (+r.n || 0) + (s && +r.n < 999 ? s[2] : 0); };
X.retGaps = (L, id) => { const T = X.SETS[id], r = L.ret[id], g = [];
  if (T.fate) { if (r.fate !== T.fate) g.push('fate'); if (T.fate === 'garder' && !(+r.n >= T.lo && +r.n <= T.hi)) g.push('n'); } else { const e = X.eff(id, r); if (!r.start || r.start !== T.start) g.push('start'); if (!(e >= T.lo && e <= T.hi)) g.push('n'); if (!(+r.act >= T.alo && +r.act <= Math.min(T.ahi, +r.n))) g.push('act'); if (!T.ends.includes(r.end)) g.push('end'); }
  if (!T.cites.includes(L.cite['ret:' + id])) g.push('cite'); return g; };
X.playRet = L => { const out = [];
  Object.keys(L.ret).forEach(id => { const T = X.SETS[id], r = L.ret[id];
    if (T.fate) { out.push(!r.fate ? { id, k: 'none', t: T.n, x: 'Aucune décision. Le 1er juillet, personne ne sait à qui sont ces données.' } : r.fate !== T.fate ? { id, k: 'leak', t: T.n, x: T.x[r.fate] } : T.fate === 'garder' && !(+r.n >= T.lo && +r.n <= T.hi) ? { id, k: +r.n > T.hi ? 'over' : 'leak', t: T.n, x: +r.n > T.hi ? 'Conservées au-delà de l\'obligation, sans raison.' : 'Détruites avant la fin des dix ans.' } : { id, k: 'ok', t: T.n, x: 'La clause du contrat est respectée, et on peut le montrer.' }); return; }
    if (!r.start || !r.n) { out.push({ id, k: 'none', t: T.n, x: 'Sans règle, tout reste. Rien n\'est introuvable, et rien n\'est défendable.' }); return; }
    const e = X.eff(id, r); out.push({ id, k: e >= T.lo ? 'ok' : 'leak', t: T.need, x: e >= T.lo ? T.needOk : T.needKo }); const kept = e > T.hi || r.end === 'lais' || !r.end; out.push({ id, k: kept ? 'over' : 'ok', t: T.risk, x: kept ? (e <= T.hi ? 'L\'accès est retiré, mais les données sont toujours sur le disque. La fuite les emporte.' : T.riskKo) : T.riskOk });
    if (!(+r.act >= T.alo && +r.act <= T.ahi)) out.push({ id, k: 'over', t: `${T.n} : accès courant`, x: +r.act > T.ahi ? 'Tout le service lit des dossiers clos depuis longtemps. L\'archive à accès restreint ne sert à rien.' : 'Le service doit demander l\'archive pour son travail de tous les jours.' }); });
  Object.keys(L.holds).forEach(h => { const H = X.HOLDS[h]; if (L.holds[h] !== H.truth) out.push({ id: H.set, k: H.truth ? 'leak' : 'over', t: H.n, x: H.x }); });
  if (L.bk != null) out.push(L.bk === 'rejeu' ? { id: 'bk', k: 'ok', t: 'Panne en novembre 2027 : restauration de la semaine précédente.', x: 'Les suppressions de la semaine sont rejouées. Rien ne revient d\'entre les morts.' } : { id: 'bk', k: L.bk === 'purge' ? 'over' : 'leak', t: 'Panne en novembre 2027 : restauration de la semaine précédente.', x: L.bk === 'purge' ? 'Les sauvegardes sont verrouillées : l\'effacement ligne à ligne échoue. Et une sauvegarde qu\'on retouche ne prouve plus rien.' : 'Tout ce qui avait été supprimé dans la semaine réapparaît, sans que personne le voie.' });
  return out; };

// ===================================================================== 5. supports et assainissement (2.4)
X.METH = ['Aucune', 'Effacer (clear)', 'Purger (purge)', 'Détruire (destroy)'];
X.TECH = [
  ['fmt', 'Formatage rapide', 'Réécrit l\'index du système de fichiers.'],
  ['ow1', 'Réécriture complète, une passe', 'Écrit une valeur neutre partout où le système peut écrire.'],
  ['ow7', 'Réécriture, sept passes', 'La même chose, sept fois.'],
  ['san', 'Commande sanitize du contrôleur', 'Demande au support de tout effacer lui-même, zones de réserve comprises.'],
  ['ce', 'Effacement cryptographique', 'Détruit la clé qui déchiffre les données (cryptographic erase).'],
  ['deg', 'Démagnétisation', 'Champ magnétique puissant (degaussing). Démagnétiseur d\'Aurora : modèle de 2009, non évalué.'],
  ['shr', 'Broyage', 'Réduit le support en morceaux de quelques millimètres.'],
  ['inc', 'Fusion ou incinération', 'Le support n\'existe plus. Opérateur spécialisé, sous témoin.'],
];
X.MTYPE = { hdd: 'Disque mécanique', ssd: 'SSD', lto: 'Bande magnétique', papier: 'Papier', cle: 'Clé USB', cloud: 'Stockage en ligne', tab: 'Tablette' };
X.MEDIA = {
  imprex: { n: 'Disque du copieur, rendu par l\'acheteur', sn: 'IPX-320-77145', type: 'hdd', lvl: 2, reuse: true, leave: true, note: 'Numérisations de dossiers du personnel et de fiches sanitaires. Imprex veut le récupérer, mais accepte 90 € à la place.' },
  accueil: { n: 'SSD du poste d\'accueil', sn: 'S5-0412', type: 'ssd', lvl: 0, reuse: true, leave: false, note: 'Annuaire et menus. Il ira dans un autre poste du siège.' },
  don: { n: 'SSD du portable du commerce', sn: 'NV-88120', type: 'ssd', sed: true, lvl: 1, reuse: true, leave: true, note: 'Chiffré depuis sa livraison, avant la première donnée. Promis à un lycée.' },
  mort: { n: 'Disque de serveur en panne', sn: 'HD-2T-0091', type: 'hdd', lvl: 1, dead: true, reuse: false, leave: true, note: 'Ne répond plus. Ventes de la boutique, 2019 à 2024.' },
  revente: { n: 'SSD d\'un ancien poste de Claire', sn: 'S5-0733', type: 'ssd', sed: true, clair: true, glitch: true, lvl: 1, reuse: true, leave: true, note: 'Utilisé sans chiffrement de 2022 à 2025, puis chiffré. À vendre à un reconditionneur.' },
  bandes: { n: 'Quatre bandes de sauvegarde', sn: 'LTO-A7 à A10', type: 'lto', lvl: 2, reuse: false, leave: true, note: 'Sauvegardes complètes de 2023. Le lecteur a été vendu.' },
  tab8: { n: 'Tablette des encadrants', sn: 'TAB-019', type: 'tab', sed: true, lvl: 1, reuse: true, leave: true, note: 'Chiffrée depuis l\'achat. Cap Vallée la récupère le 30 juin.' },
  nuage8: { n: 'Espace en ligne « stages-photos »', sn: 'objet-stages-photos', type: 'cloud', sed: true, lvl: 2, reuse: true, leave: true, req: 2, note: 'Chiffré avec une clé qu\'Aurora détient seule. Les disques sont chez l\'hébergeur, partagés avec d\'autres clients.' },
  cle8: { n: 'Clé USB des animateurs', sn: 'USB-044', type: 'cle', lvl: 2, reuse: false, leave: true, note: 'Non chiffrée. Fiches sanitaires de Pâques. Personne n\'en veut plus.' },
  test8: { n: 'SSD du serveur de test', sn: 'NV-90417', type: 'ssd', lvl: 1, reuse: true, leave: false, note: 'A reçu une copie de la base avec les vrais noms. Il reste au siège, pour un autre usage.' },
};
X.CONF = ['bas', 'modéré', 'élevé'];
// schéma de décision de la figure 1 du guide NIST SP 800-88r2
X.needMeth = m => m.req || (!m.reuse ? 3 : m.lvl === 2 ? (m.leave ? 3 : 2) : m.leave ? 2 : 1);
// effet réel d'une technique : méthode atteinte, blocs encore lisibles (vis : par le système ; hid : zones cachées), support utilisable ou non
X.sanitize = (id, t, runs) => { const m = X.MEDIA[id], R = (meth, vis, hid, use, why) => ({ meth, vis, hid, use, why }); const flash = m.type === 'ssd' || m.type === 'cle' || m.type === 'tab', phys = m.type !== 'cloud';
  if (['fmt', 'ow1', 'ow7', 'san', 'ce'].includes(t)) {
    if (m.type === 'papier') return R(0, 96, 0, true, 'Du papier : aucune commande ne s\'applique.');
    if (m.dead || (m.type === 'lto')) return R(0, 96, 12, !m.dead, m.dead ? 'Le support ne répond plus : la commande n\'est jamais arrivée.' : 'Plus aucun lecteur pour ces bandes : la commande n\'a rien touché.'); }
  if (t === 'fmt') return R(0, 96, flash || m.type === 'hdd' ? 12 : 0, true, 'L\'index est vide, les données sont intactes. Un logiciel gratuit les relit.');
  if (t === 'ow1' || t === 'ow7') { if (m.type === 'cloud') return R(0, 40, 12, true, 'Tu réécris des objets, l\'hébergeur en garde des versions et des copies que tu ne vois pas.'); return R(1, 0, flash ? 9 : 2, true, flash ? 'Les cellules de réserve ne sont pas visibles du système : elles n\'ont pas été réécrites.' + (t === 'ow7' ? ' Sept passes n\'y changent rien, elles usent le support.' : '') : 'Tout l\'espace visible est réécrit. Restent quelques secteurs mis de côté par le disque.'); }
  if (t === 'san') { if (m.type === 'cloud' || m.type === 'cle' || m.type === 'tab') return R(0, 96, 12, true, 'Ce support n\'expose pas cette commande.'); if (m.glitch && runs < 2) return R(0, 36, 12, true, 'Interrompu à 62 % : une partie du support n\'a pas été traitée.'); return R(2, 0, 0, true, 'Le contrôleur a effacé toutes les cellules, réserve comprise.'); }
  if (t === 'ce') { if (!m.sed) return R(0, 96, 12, true, 'Ce support n\'était pas chiffré. Il n\'y a aucune clé à détruire.'); if (m.clair) return R(0, 0, 12, true, 'La clé est détruite. Mais des données ont été écrites en clair avant le chiffrement, et certaines dorment encore dans la réserve.'); return R(2, 0, 0, true, 'La clé est détruite : il ne reste que du bruit, partout, copies comprises.'); }
  if (t === 'deg') { if (!phys) return R(0, 96, 12, true, 'Aucun support physique entre tes mains.'); if (m.type === 'lto') return R(2, 0, 0, false, 'Bandes anciennes, champ suffisant : les données sont purgées et les bandes inutilisables.'); if (m.type === 'hdd') return R(0, 60, 12, false, 'Disque récent, champ trop faible : la mécanique est détruite, une partie des données est toujours sur les plateaux.'); return R(0, 96, 12, true, 'Aucun effet : une mémoire flash n\'est pas magnétique.'); }
  if (t === 'shr') { if (!phys) return R(0, 96, 12, true, 'Aucun support physique entre tes mains.'); if (m.type === 'papier') return R(3, 0, 0, false, 'Coupe croisée, confettis de quelques millimètres.'); if (m.lvl === 0) return R(3, 0, 0, false, 'Broyé. Suffisant pour ce niveau.'); return R(1, 0, 6, false, 'Des fragments de quelques millimètres portent encore des millions de bits. À ce niveau, le guide déconseille le broyage.'); }
  if (t === 'inc') { if (!phys) return R(0, 96, 12, true, 'Aucun support physique entre tes mains.'); return R(3, 0, 0, false, 'Le support est réduit à l\'état de lingot ou de cendre.'); }
  return R(0, 96, 12, true, ''); };
const medNew = () => ({ tech: '', runs: 0, res: null, ver: false, tried: '', dec: '', by: '', need: 0 });
X.medOk = (L, id) => { const s = L.med[id], m = X.MEDIA[id]; return !!(s && s.res && s.ver && s.dec === 'ok' && s.tried === 'lab' && s.need === X.needMeth(m) && s.res.meth >= X.needMeth(m)); };
// ce que la validation a produit, six mois plus tard : la suite se lit sur le certificat
X.medAfter = (L, id) => { const s = L.med[id], m = X.MEDIA[id], n = X.needMeth(m), left = s.res.vis + s.res.hid; if (s.res.meth < n) return { k: 'err', x: left ? `Six mois plus tard, un inconnu relit ${plur(left, 'bloc')} de ce support${m.leave ? '' : ', oublié dans un tiroir'}. Le certificat porte la signature de ${s.by}.` : 'Six mois plus tard, un auditeur compare la règle et le certificat. La méthode atteinte ne suffit pas pour ce support : tout le lot est à reprendre.' }; if (s.need !== n) return { k: 'warn', x: 'Six mois plus tard, un auditeur relit la fiche : niveau, avenir, trajet. La méthode exigée, telle que tu l\'as notée, n\'est pas celle de la règle. Le résultat tient peut-être, mais par chance.' }; return X.medWaste(L, id) ? { k: 'warn', x: 'Six mois plus tard, rien ne se relit. Mais on rachète un support qui aurait pu resservir.' } : { k: 'ok', x: 'Six mois plus tard, un auditeur relit la fiche, la règle et le certificat. Les trois disent la même chose.' }; };
X.medWaste = (L, id) => { const s = L.med[id], m = X.MEDIA[id]; return !!(s && s.res && m.reuse && X.needMeth(m) < 3 && !s.res.use); };

// ===================================================================== 6. enquête : le disque revenu
X.PATHS = {
  eco: { n: 'Les disques remis à Écobloc le 28 janvier', truth: 'non', cites: ['annonce:date', 'recycleur:enlev', 'recycleur:serie', 'annonce:phy'], w: 'Ils ont quitté Aurora avant la date du dernier fichier.' },
  cle: { n: 'La clé perdue par Loïc', truth: 'non', cites: ['annonce:phy', 'registre:cle'], w: 'Une clé de 32 Go n\'est pas un disque de 320 Go.' },
  port: { n: 'Le portable rendu par le commerce', truth: 'non', cites: ['registre:portable', 'annonce:chiffre', 'annonce:phy'], w: 'Il est chiffré, et toujours au coffre.' },
  copi: { n: 'Le copieur rendu à Imprex', truth: 'oui', cites: ['copieur:disque', 'annonce:noms', 'annonce:phy'], w: 'Même capacité, même marque, et des noms de numérisation.' },
  band: { n: 'Les bandes de sauvegarde', truth: 'non', cites: ['registre:bande', 'annonce:phy'], w: 'Elles sont au coffre, et ce ne sont pas des disques.' },
};
X.CHRONO = [['e1', 'Écobloc enlève et fond 14 disques'], ['e2', 'Dernière numérisation enregistrée sur le disque'], ['e3', 'Le transporteur d\'Imprex reprend le copieur'], ['e4', 'Hugo clôt le registre des sorties, sans ligne « copieur »'], ['e5', 'L\'acheteur écrit à Aurora']];
X.CONCL = {
  cause: { t: 'Cause première (root cause)', o: [['inv', 'Le copieur n\'a jamais été inscrit comme support de données, donc personne ne l\'a traité'], ['eco', 'Le recycleur a revendu un disque au lieu de le fondre'], ['imp', 'Imprex a commis une faute en revendant son propre matériel'], ['hugo', 'Hugo a oublié une ligne dans le registre']], a: 'inv', cites: ['registre:rien'] },
  first: { t: 'À faire d\'abord (FIRST)', o: [['recup', 'Récupérer le disque contre reçu, le sceller et prévenir Nora le jour même'], ['plainte', 'Porter plainte contre l\'acheteur, qui a lu les fichiers'], ['form', 'Former tout le personnel aux risques des copieurs'], ['effa', 'Demander à l\'acheteur d\'effacer le disque et de le garder']], a: 'recup', cites: ['annonce:rendre', 'annonce:chiffre'] },
  durab: { t: 'Correction durable', o: [['clause', 'Inscrire tout appareil à mémoire, et prévoir le sort du disque dès le contrat de location'], ['achat', 'Ne plus louer de matériel, tout acheter'], ['pc', 'Rappeler à Hugo de mieux tenir son registre'], ['sonde', 'Surveiller les sites de vente d\'occasion chaque semaine']], a: 'clause', cites: ['copieur:option', 'copieur:garder'] },
};

// ===================================================================== 7. fin de vie, fin de support (2.5)
X.EOSLIM = { eur: 45000, j: 40 };
const O = (l, eur, j, st, x) => ({ l, eur, j, st, x }); // st : ok | exp (exposé) | acc (toléré avec signature) | perte
X.EOS = {
  bill: { n: 'SRV-BILL02, vente en ligne', own: 'Antoine Renaud', m: 'Juin', o: { rien: O('Attendre', 0, 0, 'exp', 'Une faille publiée le 8 juin reste ouverte pour toujours. Le 11, la vente en ligne affiche une demande de rançon.'), ext: O('Acheter un support prolongé d\'un an', 3500, 2, 'ok', 'Le correctif arrive par le contrat prolongé. Il faudra tout de même migrer avant mai 2028.'), isol: O('Isoler du réseau', 1000, 2, 'perte', 'Isolé, le serveur ne vend plus rien : c\'était son métier.'), rempl: O('Migrer vers un système supporté', 14000, 12, 'ok', 'Le correctif est posé le lendemain de sa sortie.') } },
  vpn: { n: 'Boîtier d\'accès distant de la boutique', own: 'Sonia Pereira', m: 'Juillet', o: { rien: O('Attendre', 0, 0, 'exp', 'Le boîtier en bordure de réseau n\'aura plus de correctif. Il est attaqué le 3 juillet, et par lui tout le réseau de la boutique.'), isol: O('Limiter les adresses autorisées', 300, 1, 'exp', 'Le filtrage réduit le bruit. La faille est dans le boîtier lui-même, et il écoute toujours sur Internet.'), rempl: O('Remplacer le boîtier', 2800, 2, 'ok', 'Le nouveau boîtier reçoit ses correctifs jusqu\'en 2033.') } },
  caisse: { n: 'Logiciel de caisse Comptoir 7', own: 'Sonia Pereira', m: 'Septembre', o: { rien: O('Attendre', 0, 0, 'exp', 'Un poste de la boutique est infecté. La caisse, sans correctif et joignable de partout, tombe avec lui.'), isol: O('Isoler la caisse dans son propre réseau', 800, 2, 'acc', 'Le poste infecté ne voit pas la caisse. Elle tient, sous surveillance, jusqu\'au remplacement.'), rempl: O('Passer à Comptoir 8', 9000, 8, 'ok', 'Nouvelle version, support jusqu\'en 2032.') } },
  compta: { n: 'Ancienne comptabilité Factura 9', own: 'Claire Dubois', m: 'Octobre', o: { rien: O('Attendre', 0, 0, 'exp', 'Le serveur de 2016 tombe en panne. Sept exercices deviennent illisibles.'), eff: O('Retirer le serveur tout de suite', 200, 1, 'perte', 'Le contrôle demande l\'exercice 2021. Le serveur est parti à la casse, avec lui la seule façon de lire les données.'), isol: O('Isoler et garder allumé', 1200, 3, 'acc', 'Claire produit la pièce depuis la machine isolée. Celle-ci n\'est plus joignable que d\'un poste.'), exp: O('Exporter, vérifier la lecture, puis retirer', 4500, 6, 'ok', 'Claire ouvre l\'exercice 2021 dans le visualiseur. Le vieux serveur n\'existe plus.') } },
  mur: { n: 'Mur d\'écrans du hall', own: 'Gérard Blanc', m: 'Août', o: { rien: O('Garder : plus vendu, mais supporté jusqu\'en 2031', 0, 0, 'ok', 'Le fabricant publie un correctif. Il est installé. « Fin de vie » voulait dire « plus au catalogue ».'), rempl: O('Remplacer', 22000, 5, 'luxe', 'Les visiteurs admirent le nouveau mur. L\'ancien aurait reçu ses correctifs pendant quatre ans encore.') } },
  badge: { n: 'Contrôleur de badges du stade', own: 'Mehdi Bouzid', m: 'Novembre', o: { rien: O('Attendre', 0, 0, 'exp', 'Un visiteur branche un ordinateur dans une loge et ouvre les portes du stade.'), isol: O('Isoler, surveiller et contrôler les accès', 3000, 3, 'acc', 'La prise de la loge ne mène plus au contrôleur. L\'essai est journalisé, Mehdi est prévenu.'), rempl: O('Remplacer', 26000, 10, 'ok', 'Livré en octobre, posé en novembre.') } },
  tab: { n: 'Quinze tablettes de guichet', own: 'Antoine Renaud', m: 'Septembre', o: { rien: O('Attendre', 0, 0, 'exp', 'L\'éditeur de la billetterie bloque les systèmes périmés. Quinze guichets s\'arrêtent un samedi.'), isol: O('Bloquer tout sauf la billetterie', 600, 2, 'acc', 'Les tablettes ne parlent plus qu\'à la billetterie. L\'éditeur accorde six mois.'), rempl: O('Remplacer', 7500, 4, 'ok', 'Les nouvelles tablettes sont prêtes pour la reprise.') } },
  vieux: { n: 'srv-atelier-old, sans usage', own: 'Agathe Simon', m: 'Juillet', o: { rien: O('Attendre', 0, 0, 'exp', 'Personne ne le regarde : c\'est par lui qu\'un intrus entre, et il reste onze jours.'), ret: O('Retirer : sauvegarde, purge du disque, sortie du parc', 300, 1, 'ok', 'Une machine de moins à défendre.'), rempl: O('Remplacer', 3200, 4, 'luxe', 'Un serveur neuf que personne n\'utilise.') } },
};
X.eosTot = L => Object.keys(L.eos).reduce((a, id) => { const o = X.EOS[id].o[L.eos[id].v]; return o ? { eur: a.eur + o.eur, j: a.j + o.j } : a; }, { eur: 0, j: 0 });
X.eosSt = (L, id) => { const o = X.EOS[id].o[L.eos[id].v]; return o ? o.st : 'exp'; };
X.playEos = L => { const M = ['Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre']; return Object.keys(L.eos).map(id => { const T = X.EOS[id], o = T.o[L.eos[id].v] || T.o.rien, acc = o.st === 'acc' && L.eos[id].by !== T.own; return { id, m: T.m, k: o.st === 'ok' ? 'ok' : o.st === 'acc' ? (acc ? 'over' : 'ok') : o.st === 'luxe' ? 'over' : 'leak', t: T.n, x: o.x + (acc ? ' Mais personne n\'a accepté ce risque par écrit : à la première alerte, chacun découvre qu\'il n\'a pas été consulté.' : '') }; }).sort((a, b) => M.indexOf(a.m) - M.indexOf(b.m)); };

// ===================================================================== 8. états, adaptation, protections (2.6)
X.CRIT = [['mot', 'Le mot « confidentiel » dans le texte'], ['motif', 'Un motif reconnu : IBAN, numéro de sécurité sociale'], ['etiq', 'L\'étiquette de classification']];
X.ACTN = ['Journaliser', 'Avertir et demander un motif', 'Bloquer'];
X.CHAN = [['mail', 'Messagerie'], ['web', 'Web et messageries personnelles'], ['usb', 'Clés et supports amovibles'], ['prn', 'Impression']];
X.PROT0 = () => ({ mail: { on: true, c: 'mot', a: 2 }, web: { on: true, c: 'mot', a: 0 }, usb: { on: false, c: 'mot', a: 0 }, prn: { on: false, c: 'mot', a: 0 }, seuil: 3, auto: false, api: false, proxy: false, shadow: false, drm: 0, off: false, rest: true, tls: true, resid: '' });
X.RESID = [['', 'À préciser'], ['photo', 'Une personne autorisée photographie son écran'], ['usb', 'Une copie sur une clé personnelle'], ['vol', 'Le vol d\'un portable éteint'], ['lien', 'Un lien de partage resté ouvert à tous']];
// flux : l niveau, lab étiqueté, pat motif reconnu, mot contient « confidentiel », leg légitime, mal volontaire
X.FLOWS = {
  f1: { w: 'Claire', t: 'envoie le budget au cabinet comptable, sous contrat', ch: 'mail', st: 'transit', l: 2, lab: true, mot: true, leg: true },
  f2: { w: 'Julie', t: 'se trompe de destinataire : un bulletin de paie part chez un inconnu', ch: 'mail', st: 'transit', l: 2, pat: true },
  f3: { w: 'Un commercial sur le départ', t: 'dépose le fichier des partenaires sur sa messagerie personnelle', ch: 'web', st: 'transit', l: 2, lab: true, mal: true },
  f4: { w: 'Emma', t: 'répond à un appel d\'offres ; le formulaire contient « document non confidentiel »', ch: 'web', st: 'transit', l: 0, lab: true, mot: true, leg: true },
  f5: { w: 'Le même commercial', t: 'copie les contrats sur une clé achetée au supermarché', ch: 'usb', st: 'transit', l: 2, lab: true, mal: true },
  f6: { w: 'Loïc', t: 'copie les horaires des terrains sur une clé, pour le gardien', ch: 'usb', st: 'transit', l: 1, lab: true, leg: true },
  f7: { w: 'Maxime', t: 'lance l\'impression des fiches sanitaires sur le copieur du hall', ch: 'prn', st: 'use', l: 3, lab: true },
  f8: { w: 'Mehdi', t: 'imprime le plan des rondes pour son équipe', ch: 'prn', st: 'use', l: 3, lab: true, leg: true },
  f9: { w: 'Un partage oublié', t: 'laisse « contrats 2026 » ouvert à toute personne qui a le lien, dans l\'espace en ligne d\'Aurora', ch: 'share', st: 'rest', l: 2, lab: true },
  f10: { w: 'Maya', t: 'importe la liste des invités dans un service en ligne inconnu', ch: 'shadow', st: 'transit', l: 2 },
  f11: { w: 'Un compte volé', t: 'télécharge le dossier RH depuis un ordinateur personnel', ch: 'perso', st: 'transit', l: 3, lab: true, mal: true },
  f12: { w: 'Un ancien partenaire', t: 'rouvre un plan de sûreté, trois mois après la fin de son contrat', ch: 'apres', st: 'use', l: 3, lab: true, mal: true },
  f13: { w: 'Mehdi', t: 'ouvre le plan des rondes dans le train, sans réseau', ch: 'hors', st: 'use', l: 3, lab: true, leg: true },
  f14: { w: 'Une saisonnière', t: 'lit le planning interne sur la tablette du guichet', ch: 'apres', st: 'use', l: 1, lab: true, leg: true },
  f15: { w: 'Un voleur', t: 'part avec un portable éteint', ch: 'vol', st: 'rest', l: 3, lab: true, mal: true },
  f16: { w: 'Un agent autorisé', t: 'photographie son écran avec son téléphone', ch: 'photo', st: 'use', l: 3, lab: true, mal: true },
  g1: { w: 'Loïc', t: 'envoie les inscriptions de l\'été à la directrice de Cap Vallée, comme prévu à l\'article 4', ch: 'mail', st: 'transit', l: 3, lab: true, leg: true },
  g2: { w: 'Un animateur', t: 'dépose la liste des enfants sur sa messagerie personnelle, « pour garder le contact »', ch: 'web', st: 'transit', l: 3, lab: true, mal: true },
  g3: { w: 'Claire', t: 'partage la grille des marges avec un lien ouvert à tous', ch: 'share', st: 'rest', l: 2, lab: true },
  g4: { w: 'Un ancien salarié de Cap Vallée', t: 'rouvre les fiches sanitaires en novembre', ch: 'apres', st: 'use', l: 3, lab: true, mal: true },
  g5: { w: 'Emma', t: 'publie l\'affiche des stages sur un site d\'annonces', ch: 'web', st: 'transit', l: 0, lab: true, leg: true },
  g6: { w: 'Un animateur', t: 'copie les fiches sur une clé personnelle', ch: 'usb', st: 'transit', l: 3, lab: true, mal: true },
};
// verdict d'un flux face aux réglages : ok | leak | over, et l'outil qui a parlé
X.judge = (P, f) => { const det = c => c === 'mot' ? !!f.mot : c === 'motif' ? !!f.pat : ((f.lab || (P.auto && f.pat)) && f.l >= P.seuil);
  const pass = (by, x) => ({ k: f.leg ? 'ok' : 'leak', by, x }), stop = (by, x) => ({ k: f.leg ? 'over' : 'ok', by, x });
  if (X.CHAN.some(c => c[0] === f.ch)) { const R = P[f.ch]; if (!R.on) return pass('', f.leg ? 'Le travail se fait.' : 'Aucune règle sur ce canal.'); if (!det(R.c)) return pass('DLP', f.leg ? 'La règle ne se déclenche pas, à raison.' : 'La règle ne reconnaît pas ce contenu.');
    if (R.a === 2) return stop('DLP', f.leg ? 'Bloqué, alors que l\'envoi est normal.' : 'Bloqué avant la sortie.'); if (R.a === 1) return f.leg ? pass('DLP', 'Un motif est demandé, puis l\'envoi part, tracé.') : f.mal ? pass('DLP', 'Averti, il écrit « besoin professionnel » et continue.') : stop('DLP', 'L\'avertissement suffit : la personne voit son erreur et annule.');
    return pass('DLP', f.leg ? 'L\'envoi part, une ligne de journal en plus.' : 'Tout est noté dans le journal. La donnée, elle, est partie.'); }
  if (f.ch === 'share') return P.api ? stop('CASB', 'Le CASB relit l\'espace en ligne par son API, voit le lien ouvert et le referme.') : pass('', 'La DLP des postes ne voit pas ce qui dort déjà dans le cloud.');
  if (f.ch === 'shadow') return P.shadow ? stop('CASB', 'Service inconnu : l\'envoi est arrêté, un outil approuvé est proposé.') : pass('', 'Le service n\'est même pas connu d\'Aurora.');
  if (f.ch === 'perso') return P.proxy ? stop('CASB', 'Session relayée : lecture possible, téléchargement refusé sur un appareil non géré.') : pass('', 'Le cloud a vu un mot de passe juste. Le reste ne le regarde pas.');
  if (f.ch === 'apres' || f.ch === 'hors') { const on = P.drm > 0 && f.l >= P.drm; if (f.ch === 'hors') return on && !P.off ? stop('DRM', 'Le fichier veut joindre le serveur de licences. Pas de réseau, pas de plan.') : pass(on ? 'DRM' : '', on ? 'La licence en cache vaut trois jours. Le plan s\'ouvre.' : 'Le fichier s\'ouvre, sans protection particulière.'); return on ? stop('DRM', f.leg ? 'Le planning demande une licence que les saisonniers n\'ont pas.' : 'Le droit d\'ouverture a été retiré. Le fichier est là, illisible.') : pass('', f.leg ? 'Le planning s\'ouvre.' : 'Une fois le fichier envoyé, Aurora n\'a plus la main dessus.'); }
  if (f.ch === 'vol') return P.rest ? stop('Chiffrement', 'Portable éteint, disque chiffré : le voleur a un joli presse-papiers.') : pass('', 'Le disque se lit dans un autre ordinateur.');
  return { k: 'resid', by: '', x: 'Aucun outil ne voit un téléphone levé devant un écran. Filigrane, clause et confiance réduisent ce risque, rien ne l\'annule.' }; };
X.playProt = L => Object.keys(L.flows).map(id => Object.assign({ id, f: X.FLOWS[id] }, X.judge(L.prot, X.FLOWS[id])));

X.CLAIMS = {
  c1: { n: 'C1. Étiquette lisible par les outils', truth: 'nc', grav: [2], cites: ['releve7:etiq'] },
  c2: { n: 'C2. Supports amovibles chiffrés', truth: 'nc', grav: [1, 2], cites: ['releve7:usb2'] },
  c3: { n: 'C3. Revue trimestrielle des partages', truth: 'sp', grav: [1, 2], cites: ['dires7:revue'] },
  c4: { n: 'C4. Portables chiffrés au repos', truth: 'ok', grav: [0], cites: ['releve7:bl'] },
  c5: { n: 'C5. Alertes de la DLP traitées', truth: 'nc', grav: [2], cites: ['dires7:file'] },
  c6: { n: 'C6. Échanges chiffrés en transit', truth: 'ok', grav: [0], cites: ['releve7:tls'] },
};
X.VERD = [['ok', 'Conforme, preuve à l\'appui'], ['nc', 'Non conforme : le relevé contredit la règle'], ['sp', 'Non démontré : aucune preuve']];
X.GRAV = ['Aucune', 'Mineure', 'Majeure'];
X.TAILOR = {
  t1: { n: 'Sans-fil du dépôt, écarté', truth: 'scop', w: 'Le contrôle vise une technologie absente : il ne s\'applique pas.' },
  t2: { n: 'Journal des fiches sanitaires, écarté', truth: 'non', w: 'Le coût pèse dans le choix du moyen, il ne fait pas disparaître le besoin. Rien ne compense.' },
  t3: { n: 'Verrouillage de session, réglé par lieu', truth: 'param', w: 'Le contrôle reste, sa valeur s\'adapte au risque du lieu.' },
  t4: { n: 'Caisse non chiffrable, protégée autrement', truth: 'comp', w: 'L\'objectif est tenu par d\'autres moyens, vérifiables.' },
  t5: { n: 'Multifacteur des administrateurs, écarté', truth: 'non', w: 'Le confort n\'est pas un critère d\'applicabilité.' },
  t6: { n: 'Sauvegarde de l\'affichage, écartée', truth: 'scop', w: 'Rien à perdre sur ce poste : le contrôle n\'a pas d\'objet.' },
  t7: { n: 'Destruction des supports, « vigilance accrue »', truth: 'non', w: 'Une intention ne se vérifie pas : ce n\'est pas un contrôle.' },
};
X.TVERD = [['scop', 'Scoping valable : le contrôle ne s\'applique pas ici'], ['param', 'Ajustement valable : même contrôle, autre valeur'], ['comp', 'Compensation valable : autre moyen, même effet'], ['non', 'Refusé : le besoin existe et rien ne le couvre']];

// ===================================================================== 9. carte des copies (2.4 : location, maintenance)
X.STATE = [['rest', 'Au repos (at rest)'], ['transit', 'En transit (in transit)'], ['use', 'En cours d\'usage (in use)']];
X.CFATE = [['transf', 'Transférer, puis effacer l\'original à la fin de l\'hébergement'], ['effa', 'Effacer maintenant, avec trace'], ['expi', 'Laisser expirer, et rejouer les suppressions en cas de restauration'], ['cle', 'Détruire la clé de chiffrement'], ['ecrit', 'Déclarer hors de portée : demande écrite et risque accepté']];
X.MAPS = {
  abonnes: { t: 'Fiche d\'une abonnée, Mme Rivière', nodes: [
    ['src', 'Formulaire du guichet', 'use', 100, 60, 'Saisie au guichet : l\'agent a la fiche à l\'écran.'], ['base', 'Base des abonnés', 'rest', 300, 60, 'La référence. Une correction se fait ici.'], ['bk', 'Sauvegarde de nuit', 'rest', 510, 40, 'Une copie par nuit, pendant 90 jours.'], ['flux', 'Envoi vers Courrieline', 'transit', 510, 130, 'Chaque lundi, 11 200 lignes traversent Internet.'], ['exp', 'Export d\'Elsa', 'rest', 300, 200, 'Un tableur sur le partage, vieux de quatre mois. Mme Rivière a déménagé depuis.'], ['prn', 'Page numérisée au copieur', 'rest', 100, 200, 'Une copie sur le disque du copieur. Personne n\'y pense.']], links: [['src', 'base'], ['base', 'bk'], ['base', 'flux'], ['base', 'exp'], ['exp', 'prn']] },
  stages: { t: 'Fiche sanitaire d\'un enfant inscrit', fate: true, nodes: [
    ['app', 'Application d\'inscription', 'rest', 300, 40, 'La référence, sur srv-app01.', 'transf', ['cession:a4', 'cession:a8']], ['exp', 'Export du partage Sport', 'rest', 100, 40, 'stages_2027.xlsx, pour les plannings.', 'effa', ['cession:a7', 'loic8:exp']], ['bk', 'Sauvegardes', 'rest', 510, 40, 'Verrouillées 90 jours, puis écrasées.', 'expi', ['loic8:bk']], ['test', 'Environnement de test', 'rest', 510, 200, 'Copie de mars, avec les vrais noms.', 'effa', ['loic8:test', 'cession:a7']], ['tel', 'Téléphones d\'animateurs', 'rest', 100, 200, 'Des photos de la liste, sur des appareils personnels.', 'ecrit', ['loic8:tel', 'nora8:noir']], ['nuage', 'Photos en ligne', 'rest', 300, 200, 'Stockage loué. Aurora détient la clé.', 'cle', ['loic8:nuage']]], links: [['app', 'exp'], ['app', 'bk'], ['app', 'test'], ['exp', 'tel'], ['app', 'nuage']] },
};
X.nodeOf = (L, id) => X.MAPS[L.map.id].nodes.find(n => n[0] === id);

// ===================================================================== état, opérations, journal
X.createLab = spec => { const S = (spec && spec.data) || {}, o = (a, f) => (a || []).reduce((r, k) => { r[k] = f(k); return r; }, {});
  const L = { id: spec && spec.id, now: S.now || 'Lundi 1er mars 2027', docs: (S.docs || []).slice(), cite: {}, ev: [], ui: {}, rep: {}, seen: {},
    cls: o(S.cls, clsNew), as: o(S.as, () => null), inv: o(S.inv, () => ({ kind: '', own: '', cus: '' })), found: o(S.found, () => ''), par: o(S.par, () => ''),
    ret: o(S.ret, () => ({ start: '', act: '', n: '', end: '', fate: '' })), holds: o(S.holds, () => false), bk: S.bk ? '' : null, med: o(S.med, medNew), path: o(S.path, () => ''), chrono: (S.chrono || []).slice(), concl: S.concl ? { cause: '', first: '', durab: '' } : null,
    eos: o(S.eos, () => ({ v: 'rien', by: '' })), flows: o(S.flows, () => 1), prot: S.flows ? X.PROT0() : null, aud: o(S.aud, () => ({ v: '', g: '' })), tail: o(S.tail, () => ''), mat: S.mat ? X.MAT0() : null, map: S.map ? { id: S.map, fate: {}, open: {} } : null };
  if (spec && spec.setup) spec.setup(L); return L; };
const sig = o => JSON.stringify(o);
const partOf = (L, m) => ({ cls: [L.cls, L.as], mat: L.mat, inv: [L.inv, L.found], ret: [L.ret, L.holds, L.bk], eos: L.eos, prot: L.prot }[m]);
X.PLAY = { cls: L => X.playCls(L), mat: L => X.playMat(L), inv: L => X.playWeek(L).concat(Object.keys(L.found).filter(k => L.found[k] && L.found[k] !== X.FOUND[k].truth).map(k => ({ id: k, k: L.found[k] === 'add' ? 'over' : 'leak', t: X.FOUND[k].n, x: X.FOUND[k].x[L.found[k]] }))), ret: X.playRet, eos: X.playEos, prot: X.playProt };
X.fresh = (L, m) => !!L.rep[m] && L.rep[m].sig === sig(partOf(L, m));
X.clean = (L, m) => X.fresh(L, m) && L.rep[m].bad === 0;
const has = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const OPS = {
  'doc.open': (L, a) => { if (!L.docs.includes(a.id)) return 'Pièce absente de ce dossier.'; L.seen[a.id] = 1; return true; },
  cite: (L, a) => { if (!a.ref) { delete L.cite[a.slot]; return true; } if (!X.quote(a.ref) || !L.docs.includes(a.ref.split(':')[0])) return 'Cette phrase n\'est pas dans les pièces.'; L.cite[a.slot] = a.ref; return true; },
  'cls.set': (L, a) => { if (!has(L.cls, a.id)) return 'Fiche inconnue.'; if (a.k === 'lvl') L.cls[a.id].lvl = a.v === '' || a.v == null ? null : +a.v; else L.cls[a.id][a.k] = a.v || ''; return true; },
  'as.set': (L, a) => { if (!has(L.as, a.id)) return 'Matériel inconnu.'; L.as[a.id] = a.v === '' || a.v == null ? null : +a.v; return true; },
  'mat.set': (L, a) => { if (!L.mat || !L.mat[a.l] || !has(L.mat[a.l], a.a) || !(+a.v >= 0 && +a.v <= 3)) return 'Case inconnue.'; L.mat[a.l][a.a] = +a.v; return true; },
  'inv.set': (L, a) => { if (!has(L.inv, a.id)) return 'Actif inconnu.'; L.inv[a.id][a.k] = a.v || ''; return true; },
  'found.set': (L, a) => { if (!has(L.found, a.id)) return 'Découverte inconnue.'; L.found[a.id] = a.v || ''; return true; },
  'par.set': (L, a) => { if (!has(L.par, a.id)) return 'Partie inconnue.'; L.par[a.id] = a.v || ''; return true; },
  'ret.set': (L, a) => { if (!has(L.ret, a.id)) return 'Jeu de données inconnu.'; L.ret[a.id][a.k] = a.v || ''; return true; },
  'hold.set': (L, a) => { if (!has(L.holds, a.id)) return 'Dossier inconnu.'; L.holds[a.id] = !!a.v; return true; },
  'bk.set': (L, a) => { if (L.bk == null) return 'Sans objet ici.'; L.bk = a.v || ''; return true; },
  play: (L, a) => { if (!X.PLAY[a.m] || !partOf(L, a.m)) return 'Rien à rejouer ici.'; const r = X.PLAY[a.m](L); L.rep[a.m] = { sig: sig(partOf(L, a.m)), bad: r.filter(x => !['ok', 'resid'].includes(x.k)).length, n: r.length }; return true; },
  'med.run': (L, a) => { const s = L.med[a.id]; if (!s) return 'Support inconnu.'; if (!X.TECH.some(t => t[0] === a.t)) return 'Choisis une technique.'; if (s.res && !s.res.use) return 'Ce support est physiquement hors d\'usage. Pour essayer autre chose, reprends un support identique.'; if (s.dec === 'ok') return 'Ce support est validé et sorti de l\'atelier.'; s.runs = s.tech === a.t ? s.runs + 1 : 1; s.tech = a.t; s.res = X.sanitize(a.id, a.t, s.runs); s.ver = false; s.tried = ''; s.dec = ''; s.by = ''; s.need = 0; return true; },
  'med.ver': (L, a) => { const s = L.med[a.id]; if (!s || !s.res) return 'Lance d\'abord une technique.'; s.ver = true; return true; },
  'med.try': (L, a) => { const s = L.med[a.id]; if (!s) return 'Support inconnu.'; s.tried = a.v === 'lab' ? 'lab' : 'sys'; if (s.res && s.tried === 'lab') { const T = (L.tries = L.tries || {}), k = T[a.id] = (T[a.id] || []).slice(-7); k.push([s.tech, clone(s.res)]); } return true; },
  'med.dec': (L, a) => { const s = L.med[a.id]; if (!s || !s.res) return 'Rien à valider : aucune technique n\'a été lancée.'; if (!s.ver) return 'Vérifie d\'abord que l\'outil a terminé son travail. La validation vient après.'; if (!a.by) return 'Choisis qui valide.'; if (a.by === 'Hugo Bernard') return 'Hugo a lancé l\'outil et vérifié le résultat. La règle demande une deuxième personne pour valider.'; if (a.v === 'ok' && s.tried !== 'lab') return 'Personne n\'a encore essayé de relire ce support comme un laboratoire. Tente la récupération avant de valider.'; if (a.v === 'ok' && !(+a.need >= 1 && +a.need <= 3)) return 'Indique la méthode que la règle exige pour ce support. On ne valide pas un résultat sans savoir à quoi le comparer.'; s.need = +a.need || 0; s.dec = a.v === 'ok' ? 'ok' : 'ko'; s.by = a.by; if (s.dec === 'ko') { s.res = s.res.use ? null : s.res; s.ver = false; } return true; },
  'med.new': (L, a) => { if (!has(L.med, a.id)) return 'Support inconnu.'; L.med[a.id] = medNew(); return true; },
  'path.set': (L, a) => { if (!has(L.path, a.id)) return 'Piste inconnue.'; L.path[a.id] = a.v || ''; return true; },
  'chrono.up': (L, a) => { const i = L.chrono.indexOf(a.id); if (i < 1) return 'Déjà en tête.'; L.chrono.splice(i, 1); L.chrono.splice(i - 1, 0, a.id); return true; },
  'concl.set': (L, a) => { if (!L.concl || !has(L.concl, a.k)) return 'Rubrique inconnue.'; L.concl[a.k] = a.v || ''; return true; },
  'eos.set': (L, a) => { if (!has(L.eos, a.id) || !X.EOS[a.id].o[a.v]) return 'Décision inconnue.'; L.eos[a.id].v = a.v; if (X.EOS[a.id].o[a.v].st !== 'acc') L.eos[a.id].by = ''; return true; },
  'eos.by': (L, a) => { if (!has(L.eos, a.id)) return 'Actif inconnu.'; if (X.eosSt(L, a.id) !== 'acc') return 'Cette décision ne laisse pas de risque à accepter.'; L.eos[a.id].by = a.v || ''; return true; },
  'prot.set': (L, a) => { if (!L.prot) return 'Sans objet ici.'; const [k, s] = a.k.split('.'); if (!has(L.prot, k)) return 'Réglage inconnu.'; if (s) L.prot[k][s] = a.v; else L.prot[k] = a.v; return true; },
  'aud.set': (L, a) => { if (!has(L.aud, a.id)) return 'Contrôle inconnu.'; L.aud[a.id][a.k] = a.v; return true; },
  'tail.set': (L, a) => { if (!has(L.tail, a.id)) return 'Ligne inconnue.'; L.tail[a.id] = a.v || ''; return true; },
  'map.open': (L, a) => { if (!L.map || !X.nodeOf(L, a.id)) return 'Copie inconnue.'; L.map.open[a.id] = 1; return true; },
  'map.state': (L, a) => { if (!L.map || !X.nodeOf(L, a.id)) return 'Copie inconnue.'; L.map.open[a.id] = a.v; return true; },
  'map.fate': (L, a) => { if (!L.map || !X.nodeOf(L, a.id)) return 'Copie inconnue.'; L.map.fate[a.id] = a.v || ''; return true; },
  'map.fix': (L, a) => { if (!L.map || !X.nodeOf(L, a.id)) return 'Copie inconnue.'; (L.map.fix = L.map.fix || {})[a.id] = a.v; return true; },
  'cia.set': (L, a) => { if (!has(L.cls, a.id) || !['c', 'i', 'a'].includes(a.k) || !(a.v >= 0 && a.v <= 2)) return 'Impact inconnu.'; L.cia = L.cia || {}; (L.cia[a.id] = L.cia[a.id] || {})[a.k] = a.v; return true; },
  'eos.plan': L => { L.plans = (L.plans || []).slice(-2).concat([clone(L.eos)]); return true; },
  'eos.back': (L, a) => { const p = (L.plans || [])[a.i]; if (!p) return 'Plan introuvable.'; L.eos = clone(p); return true; },
  'drm.view': (L, a) => { L.drmv = { who: a.who, when: a.when }; L.seen['drm:' + a.who + ':' + a.when] = 1; return true; },
};
const LABEL = { cite: 'Phrase citée', 'cls.set': 'Classification modifiée', 'as.set': 'Matériel classé', 'mat.set': 'Règle de manipulation modifiée', 'inv.set': 'Fiche d\'actif modifiée', 'found.set': 'Découverte traitée', 'par.set': 'Rôle attribué', 'ret.set': 'Règle de conservation modifiée', 'hold.set': 'Gel modifié', 'bk.set': 'Règle de sauvegarde modifiée', play: 'Simulation rejouée', 'med.run': 'Technique lancée', 'med.ver': 'Résultat vérifié', 'med.try': 'Récupération tentée', 'med.dec': 'Décision de validation', 'med.new': 'Support identique repris', 'path.set': 'Piste jugée', 'chrono.up': 'Chronologie modifiée', 'concl.set': 'Conclusion modifiée', 'eos.set': 'Décision de fin de support', 'eos.by': 'Risque accepté', 'prot.set': 'Protection réglée', 'aud.set': 'Constat modifié', 'tail.set': 'Adaptation jugée', 'map.fix': 'Copie corrigée', 'cia.set': 'Impact estimé', 'eos.plan': 'Plan mis de côté', 'eos.back': 'Plan repris', 'map.fate': 'Sort d\'une copie fixé', 'map.state': 'État d\'une copie noté' };
X.act = (L, op, a = {}) => { const f = OPS[op]; if (!f) return 'Opération inconnue.'; let r; try { r = f(L, a); } catch (e) { return 'Opération impossible : ' + e.message; } if (r === true && LABEL[op]) { L.ev.push({ op, l: LABEL[op], a: a.id || a.slot || a.m || a.k || a.a || '' }); if (L.ev.length > 250) L.ev.splice(0, 50); } return r; };
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, s) => { const o = typeof s === 'string' ? JSON.parse(s) : clone(s), L = X.createLab(spec); Object.keys(o).forEach(k => { L[k] = o[k]; }); return L; };
X.api = { act: X.act, X };
})(typeof window !== 'undefined' ? window : globalThis);
