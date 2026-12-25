/* Uptime · Droit, vie privée et types d'enquête (CISSP 1.4 et 1.5) — modèle métier (sans DOM) du « Greffe », l'outil fictif d'Aurora.
   Idée centrale : un même fait relève de plusieurs droits à la fois, et chaque droit a son déclencheur, son horloge et son niveau de preuve.
   Geste central : on met une question « à l'étude », puis on cite les lignes des pièces qui la fondent.
   Les conséquences sont RECALCULÉES par DR.play[module](L) ; L ne garde que les choix et la signature du dernier rejeu. L est du JSON pur.
   Dates et utilitaires repris du moteur de `btsrgpd`, horloge de notification reprise de `compliance` et étendue à quatre droits. */
(function (G) {
'use strict';
const DR = G.DRO = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const eur = n => grp(n) + ' €';
const hm = m => `${Math.floor(m / 60)} h${m % 60 ? ' ' + p2(m % 60) : ''}`;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const dlong = s => { const [y, m, d] = s.split('-').map(Number); return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; };
// mission 2 : heures écoulées depuis le mardi 23 mars 2027, 9 h
const FU0 = Date.UTC(2027, 2, 23, 9);
const stamp = h => { const d = new Date(FU0 + h * 3600000); return `${DOW[d.getUTCDay()].slice(0, 3)}. ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${d.getUTCHours()} h`; };
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
class DrError extends Error { constructor(m) { super(m); this.dr = true; } }
const err = m => { throw new DrError(m); };
DR.util = { clone, esc, norm, grp, eur, hm, dlong, stamp, same };

// ===================================================================== personnes
DR.PEOPLE = {
  me: ['Toi', 'Administrateur d\'Aurora'], gb: ['Gérard Blanc', 'Président et directeur général'], kh: ['Karim Haddad', 'Directeur des systèmes d\'information (DSI)'],
  nb: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'], cd: ['Claire Dubois', 'Directrice administrative et financière (DAF)'], ab: ['Amandine Brun', 'Directrice des ressources humaines'],
  mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI)'], ql: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'], sb: ['Sofiane Benali', 'Administrateur systèmes et réseaux'],
  tv: ['Thomas Vidal', 'Commercial, chargé des partenaires'], ef: ['Emma Fontaine', 'Chargée de communication'], ar: ['Antoine Renaud', 'Responsable de la billetterie'], mb: ['Mehdi Bouzid', 'Responsable de la sûreté du stade'],
  da: ['Me Domitille Aubrac', 'Avocate d\'Aurora'], ci: ['Carmen Ibarra', 'Pacific Kickoff, San Diego'], nm: ['Naledi Mokoena', 'Table Bay Events, Le Cap'], wj: ['Wen Jiayi', 'Huangpu Arena, Shanghai'],
  cv: ['Cédric Vasselin', 'Développeur indépendant'], rr: ['Rodrigue Rochebrune', 'Chargé des groupes, billetterie'], en: ['Elsa Nguyen', 'Chargée des abonnements'],
};
DR.who = id => (DR.PEOPLE[id] || [id || '—'])[0];
DR.role = id => (DR.PEOPLE[id] || ['', ''])[1];

// ===================================================================== les droits en présence (calques)
// un calque = un texte, son déclencheur, son vocabulaire. Résumés de textes publics, à relire à la source (page « Sources »).
DR.LAWS = {
  rgpd: { n: 'RGPD', en: 'GDPR', where: 'Union européenne', c: 'eu', full: 'Règlement général sur la protection des données (2016/679)', trig: 'Aurora est établie en France : le texte couvre tous ses traitements, où que vivent les personnes (article 3).', who: 'Les personnes physiques, quelle que soit leur nationalité.', delay: 'Un mois pour répondre à une demande (article 12).', breach: '72 heures pour l\'autorité, sauf si le risque est improbable. Les personnes si le risque est élevé.', out: 'Adéquation, clauses contractuelles types, règles d\'entreprise contraignantes, ou exceptions limitées.', auth: 'En France, la CNIL', sig: 'Une base légale par but.' },
  ccpa: { n: 'CCPA', en: 'California Consumer Privacy Act', where: 'Californie', c: 'us', full: 'California Consumer Privacy Act de 2018, modifiée depuis', trig: 'L\'entreprise fait affaire en Californie ET franchit un seuil : 28 488 750 dollars de recettes annuelles (montant 2027), 100 000 consommateurs ou foyers, ou la moitié des recettes tirée de la vente ou du partage de données.', who: 'Les résidents de Californie, appelés « consumers ».', delay: '45 jours pour répondre à une demande.', breach: 'Texte voisin (section 1798.82) : personnes prévenues sous 30 jours calendaires, copie à l\'Attorney General au-delà de 500 résidents.', out: 'Pas de régime d\'autorisation des transferts.', auth: 'California Privacy Protection Agency et Attorney General', sig: 'Le droit de dire non à la vente ou au partage de ses données.' },
  pipl: { n: 'PIPL', en: 'Personal Information Protection Law', where: 'Chine', c: 'cn', full: 'Loi sur la protection des informations personnelles, en vigueur depuis le 1er novembre 2021', trig: 'On propose un produit ou un service à des personnes qui se trouvent en Chine, ou l\'on analyse leur comportement (article 3).', who: 'Les personnes physiques qui se trouvent en Chine continentale.', delay: 'Réponse « en temps utile », sans nombre de jours.', breach: 'Remédier et prévenir « immédiatement » (article 57).', out: 'Évaluation de sécurité, certification ou contrat type, selon les volumes ; accord séparé de la personne (articles 38 et 39).', auth: 'Administration du cyberespace de Chine (CAC)', sig: 'L\'accord séparé, et un représentant sur place (article 53).' },
  popia: { n: 'POPIA', en: 'Protection of Personal Information Act', where: 'Afrique du Sud', c: 'za', full: 'Loi 4 de 2013', trig: 'L\'organisme est installé en Afrique du Sud, ou y utilise des moyens de traitement (article 3).', who: 'Les personnes physiques, et aussi les personnes morales existantes : sociétés, clubs.', delay: 'Un délai raisonnable.', breach: 'Régulateur et personnes « dès que raisonnablement possible » (article 22).', out: 'Destinataire soumis à une loi, des règles ou un accord offrant une protection adéquate, accord de la personne, ou contrat (article 72).', auth: 'Information Regulator', sig: 'Une société peut être une personne concernée.' },
  hipaa: { n: 'HIPAA', en: 'Health Insurance Portability and Accountability Act', where: 'États-Unis, santé (programme 2027)', c: 'he', full: 'Loi fédérale de 1996 et ses règlements', trig: 'On est un soignant qui facture par voie électronique, un assureur santé ou une chambre de compensation (covered entity), ou leur prestataire (business associate).', who: 'Les patients.', delay: '30 jours pour donner accès à un dossier.', breach: 'Personnes prévenues sous 60 jours au plus ; le ministère et parfois la presse à partir de 500 personnes.', out: 'Pas de régime général sur les transferts.', auth: 'Office for Civil Rights, ministère de la Santé', sig: 'C\'est la qualité de l\'organisme qui déclenche la loi, pas la donnée de santé seule.' },
};

// ===================================================================== pièces : chaque ligne peut être citée (réf. « pièce.numéro »)
const D = (lab, t, kind, from, d, lines, x) => Object.assign({ lab, t, kind, from, d, lines }, x || {});
DR.DOCS = {
  // ---------------------------------------------------------------- 1 : obligations
  a1: D(1, 'Contrat-cadre avec Pacific Kickoff', 'Contrat', 'ci', '2027-03-01', [
    `Article 4. Aurora prévient Pacific Kickoff dans les 24 heures de tout incident de sécurité, même seulement suspecté.`,
    `Article 7. Tout paiement par carte pendant la tournée respecte la norme PCI DSS ; un manquement autorise la résiliation.`,
    `Article 9. Pacific Kickoff peut entrer dans les serveurs d'Aurora à toute heure, sans préavis, pour les contrôler.`,
    `Article 15. Le contrat est régi par le droit de Californie.`]),
  a2: D(1, 'Quatre textes, en une phrase chacun', 'Textes', 'da', '2027-03-10', [
    `RGPD, article 33 : une violation de données est notifiée à l'autorité de contrôle dans les 72 heures après en avoir pris connaissance.`,
    `California Civil Code, section 1798.150 : un consommateur dont les données non chiffrées sont volées, faute de mesures de sécurité raisonnables, peut saisir un tribunal.`,
    `Code de commerce, article L123-22 : les documents comptables et leurs pièces justificatives se conservent dix ans.`,
    `RGPD, article 83 : l'autorité de contrôle peut prononcer une amende administrative.`]),
  a3: D(1, 'C\'est la loi, il paraît', 'Courriel', 'tv', '2027-03-11', [
    `Un partenaire m'a dit que la loi américaine impose le cadre NIST CSF 2.0 à toute entreprise qui vend des billets là-bas.`,
    `Sans dossier complet avant juillet, on ne pourrait pas jouer à San Diego.`,
    `Ça coûterait 60 000 euros, mais si c'est la loi, on n'a pas le choix.`]),
  a4: D(1, 'Réponse de l\'avocate', 'Courriel', 'da', '2027-03-12', [
    `Aucun texte n'impose le NIST CSF 2.0 à une entreprise privée comme Aurora : c'est un cadre volontaire, et notre audit ISO/IEC 27001 rassure déjà le partenaire.`,
    `Une clause signée oblige autant qu'une loi, mais seulement ceux qui l'ont signée.`,
    `Aucune clause ne dispense d'une obligation légale.`,
    `Quand deux obligations s'ajoutent sans se contredire, on respecte les deux, chacune dans son délai.`]),
  a5: D(1, 'Charte interne de 2019', 'Règle interne', 'gb', '2019-09-02', [
    `Les mots de passe changent tous les trente jours.`,
    `Cette charte est décidée par la direction d'Aurora, qui peut la réviser.`,
    `Les factures de la boutique sont effacées après trois ans.`]),
  a6: D(1, 'Contrat commerçant avec la banque', 'Contrat', 'cd', '2025-01-15', [
    `Le commerçant respecte la norme PCI DSS, publiée par le PCI Security Standards Council.`,
    `En cas de doute sur des données de carte, la banque est prévenue sans délai et peut exiger un enquêteur agréé.`,
    `Le commerçant choisit librement ses autres cadres de sécurité.`]),
  a7: D(1, 'Avenant proposé le 14 mars', 'Contrat', 'ci', '2027-03-14', [
    `Aurora ne prévient aucune autorité sans l'accord écrit de Pacific Kickoff.`,
    `Le présent avenant remplace toute règle contraire.`,
    `Merci de le signer avant vendredi.`]),
  // ---------------------------------------------------------------- 2 : la fuite
  b1: D(2, 'Main courante du 23 mars', 'Journal', 'me', '2027-03-23', [
    `21/03 02:14 Début de la copie de la table des comptes, d'après le serveur.`,
    `23/03 09:00 Une chercheuse écrit : « Votre application Aurora Tour laisse lire la table des comptes. »`,
    `23/03 09:20 Centre de services : message lu, rien n'est encore vérifié.`,
    `23/03 14:00 Quentin reproduit la lecture et retrouve la copie de 41 200 comptes.`,
    `Colonnes copiées : nom ou raison sociale, courriel, mot de passe en clair, ville.`]),
  b2: D(2, 'Les délais, texte par texte', 'Textes', 'da', '2027-03-16', [
    `RGPD, article 33 : autorité prévenue 72 heures au plus tard après la prise de connaissance, sauf risque improbable pour les personnes.`,
    `RGPD, article 34 : si le risque est élevé, les personnes sont prévenues dans les meilleurs délais.`,
    `California Civil Code, section 1798.82 : résidents prévenus dans les 30 jours calendaires ; un courriel avec son mot de passe est visé.`,
    `Même section : au-delà de 500 résidents prévenus, une copie du message va à l'Attorney General dans les 15 jours qui suivent.`,
    `POPIA, article 22 : le régulateur et les personnes concernées sont prévenus dès que raisonnablement possible.`,
    `PIPL, article 57 : remédier immédiatement, et prévenir l'autorité et les personnes.`,
    `POPIA, article 1 : une information personnelle peut aussi concerner une personne morale existante.`]),
  b3: D(2, 'Ce que disent les contrats', 'Contrat', 'cd', '2027-03-01', [
    `Pacific Kickoff est prévenue dans les 24 heures de tout incident, même seulement suspecté.`,
    `Les cartes sont saisies chez la banque : Aurora ne reçoit aucun numéro.`,
    `La clinique de San Diego tient seule les dossiers de santé des joueurs ; aucun ne passe par Aurora.`]),
  b4: D(2, 'Note de l\'avocate : agir dans l\'ordre', 'Note', 'da', '2027-03-16', [
    `Prendre connaissance, c'est avoir une certitude raisonnable que des données personnelles ont été touchées. Recevoir un message ne suffit pas.`,
    `La loi chinoise ne donne pas d'heures : je conseille de prévenir l'autorité le jour même, avant minuit.`,
    `En Afrique du Sud, vise les 24 heures qui suivent le décompte des personnes, sans attendre le rapport complet.`,
    `Une première notification peut être incomplète. On la complète ensuite.`,
    `Un message aux personnes dit ce qui s'est passé, quelles données, quoi faire, et qui joindre.`,
    `N'écris rien que nous n'ayons vérifié. Un mot de passe volé ici sert ailleurs : la personne a toujours quelque chose à faire.`]),
  b5: D(2, 'Décompte des personnes touchées', 'Tableau', 'ql', '2027-03-24', [
    `Union européenne : 35 380 comptes.`,
    `Californie : 640 comptes.`,
    `Afrique du Sud : 1 980 comptes, dont 14 clubs inscrits au nom de leur société.`,
    `Chine : 3 200 comptes.`], { need: 'count' }),
  // ---------------------------------------------------------------- 3 : propriété et licences
  c1: D(3, 'Ce que la tournée va montrer', 'Note', 'ef', '2027-04-01', [
    `Un revendeur de San Diego imprime déjà des maillots au nom d'« Aurora Tour ».`,
    `Agathe montrera le nouveau joint de tourniquet au salon du sport, le 20 avril. Personne ne l'a encore vu.`,
    `La photo de l'affiche vient du compte d'un supporter ; je l'ai trouvée en ligne, il ne le sait pas.`,
    `Les affiches partent à l'impression le 16 avril.`]),
  c2: D(3, 'Où se trouve quoi', 'Tableau', 'sb', '2027-04-02', [
    `La formule qui fixe le prix des billets est rangée dans un dossier ouvert à tout le siège.`,
    `Quentin, salarié, a écrit le module de vente sur ses heures de travail, à la demande de Karim.`,
    `Le dépôt garde l'auteur et la date de chaque modification.`,
    `Deux clubs concurrents ont demandé comment nous calculons nos prix.`]),
  c3: D(3, 'Inventaire des logiciels', 'Tableau', 'sb', '2027-04-02', [
    `Cartouche, bibliothèque de cartes : libre, donc gratuite et sans obligation.`,
    `File douce, moteur de file d'attente : payé 14 000 euros à Cédric Vasselin, donc à nous.`,
    `Vestale, analyse vidéo : dix licences achetées, tout est en ordre.`,
    `Tamis, filtre de journaux sous licence GPL : modifié par nous, code non publié.`,
    `Tribune Manager : licence perpétuelle, nous pouvons tout installer.`]),
  l1: D(3, 'Licence de Cartouche', 'Licence', 'Projet Cartouche', '2025-06-01', [
    `Licence publique générale GNU, version 3.`,
    `Si vous transmettez à d'autres un programme fondé sur ce code, vous leur donnez accès au code source correspondant, sous la même licence.`,
    `L'usage du programme pour vous-même n'impose aucune publication.`], { ask: 1 }),
  l2: D(3, 'Contenu de l\'application Aurora Tour 2.3', 'Relevé', 'ql', '2027-04-06', [
    `L'application contient Cartouche, modifiée par nos soins, dans un seul programme.`,
    `Elle est publiée dans deux magasins d'applications : 18 400 téléchargements.`,
    `Aucun lien vers un code source.`], { ask: 1 }),
  l3: D(3, 'Devis et facture de File douce', 'Contrat', 'cv', '2026-02-10', [
    `Développement d'un moteur de file d'attente : 14 000 euros, payés le 30 mars 2026.`,
    `Le devis ne prévoit aucune cession des droits d'auteur.`,
    `Le client peut utiliser le moteur sur le site de la billetterie.`], { ask: 1 }),
  l4: D(3, 'Contrat et comptes de Vestale', 'Licence', 'Vestale Vision', '2026-09-01', [
    `Licence par utilisateur nommé : dix personnes au plus.`,
    `Relevé du 6 avril : 23 comptes nommés actifs au cours du mois.`,
    `L'éditeur peut contrôler l'usage une fois par an, avec un préavis de trente jours.`], { ask: 1 }),
  l5: D(3, 'Où tourne Tamis', 'Relevé', 'sb', '2027-04-06', [
    `Tamis est installé sur deux serveurs du siège, et nulle part ailleurs.`,
    `Il n'a jamais été remis à une autre société, ni publié.`,
    `Sa licence GPL demande le code source seulement à qui transmet le programme.`], { ask: 1 }),
  l6: D(3, 'Contrat Tribune Manager', 'Licence', 'Ondalis', '2022-01-01', [
    `Licence perpétuelle pour la version 8 et les mises à jour publiées pendant la maintenance.`,
    `Maintenance terminée le 31 décembre 2026, non reconduite.`,
    `Installation du 12 mars 2027 : version 9.0, publiée le 24 février 2027.`], { ask: 1 }),
  l7: D(3, 'Fond d\'écran des postes', 'Relevé', 'sb', '2027-04-06', [
    `L'image a été créée par Emma pour Aurora, en 2024.`, `Aucune plainte reçue.`], { ask: 1 }),
  l8: D(3, 'Contrat des imprimantes', 'Contrat', 'cd', '2024-05-01', [
    `Location de douze imprimantes, entretien compris.`, `Le contrat ne contient aucun logiciel sous licence.`], { ask: 1 }),
  // ---------------------------------------------------------------- 4 : la malle
  e1: D(4, 'Ce que chacun veut emporter', 'Tableau', 'mb', '2027-04-09', [
    `Ordinateurs et boîtier VPN : indispensables pour vendre et contrôler les billets.`,
    `Radios chiffrées : indispensables, la sécurité du public en dépend.`,
    `Caméra thermique au Cap et à Shanghai : indispensable pour repérer un départ de feu.`,
    `Huangpu Arena doit savoir comment relier ses tourniquets aux nôtres.`,
    `Boîtier d'analyse vidéo à Shanghai : un confort, pour les statistiques de jeu.`]),
  e2: D(4, 'Fiches des fournisseurs', 'Tableau', 'ql', '2027-04-09', [
    `Ordinateurs : vendus en magasin, chiffrement que l'utilisateur ne modifie pas. Non contrôlés, d'après la note sur la cryptographie.`,
    `Boîtier VPN professionnel : classé 5A002 dans l'annexe I du règlement européen.`,
    `Radios professionnelles chiffrées : classées 5A002 dans l'annexe I.`,
    `Caméra thermique, 30 images par seconde : classée 6A003. Le modèle à 9 images par seconde n'est pas contrôlé.`,
    `Code source du module de chiffrement des tourniquets : classé 5D002. La notice d'interface ne décrit aucun chiffrement.`,
    `Boîtier d'analyse vidéo : origine États-Unis, règles américaines de réexportation. Le fabricant n'a pas répondu sur son classement.`,
    `Maillots : textile, aucun classement double usage.`]),
  e3: D(4, 'Exporter : la règle et les délais', 'Note', 'da', '2027-04-09', [
    `Sortir de l'Union un bien listé à l'annexe I demande une autorisation. Un envoi par courriel compte comme une sortie.`,
    `L'autorisation générale EU001 couvre les États-Unis, pas l'Afrique du Sud ni la Chine.`,
    `Une licence individuelle demande soixante jours. Mon cabinet ne peut monter qu'un seul dossier.`,
    `La première utilisation d'EU001 se déclare à l'administration dans les trente jours.`,
    `L'exportateur tient un registre : quoi, combien, à qui, pour quel usage final.`,
    `Chaque bien est déclaré sous sa vraie nature. Une description vague retient tout l'envoi.`]),
  e4: D(4, 'Calendrier et budget', 'Tableau', 'cd', '2027-04-12', [
    `Nous sommes le 12 avril. Départ pour San Diego le 28 mai, dans 46 jours.`,
    `Départ pour Le Cap le 8 juin, dans 57 jours.`,
    `Départ pour Shanghai le 15 juin, dans 64 jours.`,
    `Budget de location et de remplacement : 6 000 euros, pas un de plus.`]),
  // ---------------------------------------------------------------- 5 : une politique pour quatre lois
  f1: D(5, 'Le site de la tournée, tel qu\'il est', 'Relevé', 'ef', '2027-04-22', [
    `Un pixel publicitaire transmet les visites à une régie, qui cible ensuite les visiteurs sur d'autres sites.`,
    `Les stages de la tournée acceptent les enfants à partir de 8 ans, dans les trois villes.`,
    `Quatorze clubs du Cap ont un compte au nom de leur société.`,
    `La page « Vie privée » existe seulement en français.`]),
  f2: D(5, 'Quatre lois, les points qui divergent', 'Textes', 'da', '2027-04-20', [
    `RGPD : réponse à une demande sous un mois. CCPA : 45 jours. POPIA : délai raisonnable. PIPL : en temps utile.`,
    `CCPA : une publicité ciblée d'un site à l'autre est un « partage ». Le visiteur doit pouvoir le refuser par un lien visible.`,
    `Âge à partir duquel l'accord d'un parent n'est plus exigé, en résumé : 15 ans en France, 18 ans en Afrique du Sud, 14 ans en Chine ; en Californie, 13 ans pour la vente de données.`,
    `POPIA protège aussi les personnes morales existantes.`,
    `PIPL, article 53 : une entreprise étrangère visée par la loi désigne un représentant en Chine.`,
    `POPIA, article 55 : le responsable de l'information (information officer) est déclaré au régulateur.`,
    `PIPL, article 39 : un envoi hors de Chine demande une information précise et un accord séparé.`]),
  f3: D(5, 'Ce que nous pouvons tenir', 'Note', 'nb', '2027-04-23', [
    `En 2026, une demande a pris 21 jours en moyenne, 27 au pire.`,
    `Tenir quatre textes complets à jour m'a déjà fait oublier une langue : un socle commun et des annexes, je peux.`,
    `Aurora réalise 61,4 millions d'euros de recettes par an : le seuil californien est franchi.`,
    `Aurora est établie en France : le RGPD couvre tous nos fichiers, même ceux de San Diego.`,
    `Ce qui compte n'est pas le passeport de la personne, mais notre activité et l'endroit où elle se trouve.`]),
  f4: D(5, 'Six demandes reçues', 'Courriel', 'Boîte vie privée', '2027-04-26', [
    `Marcus, de San Diego, billet acheté en ligne : « Effacez tout ce que vous avez sur moi. »`,
    `Le club Seapoint Rovers, du Cap : « Que savez-vous de notre société ? »`,
    `Mme Lin, touriste de Shanghai, achat à la boutique de Paris le 3 avril : « Donnez-moi une copie de mes données. »`,
    `Xiao, de Shanghai, billet acheté en ligne : « Je retire mon accord pour l'envoi de mon numéro hors de Chine. »`,
    `Dana, de San Diego, simple visiteuse du site : « Arrêtez de donner mes visites à la régie. »`,
    `Un inconnu, sans compte : « Envoyez-moi l'adresse de Marcus, je suis son frère. »`]),
  f5: D(5, 'Ce que contiennent nos fichiers', 'Relevé', 'ql', '2027-04-26', [
    `Marcus : un compte, une inscription à la lettre, une facture du 9 mars 2027.`,
    `Seapoint Rovers : un compte de société, trois commandes.`,
    `Mme Lin : un ticket de caisse à son nom, en France.`,
    `Xiao : un billet payé, un numéro de téléphone utile seulement aux rappels par SMS.`,
    `Les factures sont conservées dix ans, comme l'exige le droit français.`]),
  // ---------------------------------------------------------------- 6 : carte des flux
  g1: D(6, 'Carte des flux, version de 2026', 'Tableau', 'nb', '2026-06-30', [
    `Paris vers Lyon : hébergement chez Ondalis, à l'intérieur de l'Union européenne.`,
    `Aucun autre envoi n'a été déclaré par les services.`]),
  g2: D(6, 'La liste pour samedi', 'Courriel', 'ci', '2027-05-06', [
    `Envoyez-nous depuis Paris la liste des 620 acheteurs, pour préparer les entrées de San Diego.`,
    `Notre société n'est pas inscrite au Data Privacy Framework.`,
    `Nom et numéro de billet nous suffisent.`]),
  g3: D(6, 'Support MailFlot : comment ça marche', 'Contrat', 'MailFlot', '2026-11-02', [
    `Vos données restent à Lyon.`,
    `Nos techniciens de São Paulo ouvrent la base de Lyon à distance pour dépanner, sans rien copier.`]),
  g4: D(6, 'Vente des billets à Shanghai', 'Courriel', 'wj', '2027-05-05', [
    `Chaque nuit, Shanghai envoie à Paris le fichier des acheteurs : 8 400 personnes.`,
    `Le fichier contient le nom, le téléphone et le numéro de passeport.`,
    `Le contrôle d'entrée lit seulement le numéro de billet ; le passeport a été ajouté « au cas où ».`]),
  g5: D(6, 'Une bonne idée de publicité', 'Courriel', 'tv', '2027-05-04', [
    `J'ai demandé à Shanghai d'envoyer aussi les téléphones à Pacific Kickoff, à San Diego, pour une campagne.`,
    `Les acheteurs n'ont pas été prévenus.`,
    `Personne ne me l'a demandé, mais ça peut servir.`]),
  g6: D(6, 'Portes du Cap', 'Courriel', 'nm', '2027-05-06', [
    `Paris nous envoie la liste des badges de l'équipe.`,
    `Chaque soir, Le Cap renvoie à Paris le relevé des entrées.`,
    `Aurora applique le RGPD à ces relevés, le contrat le dit.`]),
  g7: D(6, 'Sortir des données : les règles', 'Textes', 'da', '2027-05-03', [
    `Sont reconnus adéquats par la Commission, entre autres : le Brésil, le Japon, le Royaume-Uni ; aux États-Unis, seulement les organismes inscrits au Data Privacy Framework.`,
    `Ni l'Afrique du Sud ni la Chine n'ont de décision d'adéquation.`,
    `Clauses contractuelles types de 2021 : utilisables vers un pays sans adéquation, avec une évaluation du droit local.`,
    `Lire à distance depuis un pays tiers, c'est déjà transférer.`,
    `Chine : moins de 100 000 personnes par an et aucune donnée sensible, dispense de formalité.`,
    `Chine : moins de 10 000 personnes avec des données sensibles, contrat type ou certification. Par prudence, je traite un numéro de passeport comme sensible.`,
    `Chine : dans tous les cas, j'attends une information claire et un accord séparé des personnes.`,
    `POPIA, article 72 : l'envoi est permis si le destinataire est soumis à une loi qui protège de façon comparable.`,
    `Une donnée qui ne part pas n'a besoin d'aucune autorisation.`]),
  // ---------------------------------------------------------------- 7 : enquêtes
  h1: D(7, 'Cinq courriers, le même lundi', 'Courriel', 'gb', '2027-05-18', [
    `Amandine demande si Rodrigue a enfreint la règle interne sur la réémission des billets.`,
    `Un officier de police judiciaire annonce une enquête pour escroquerie, sous la direction du procureur.`,
    `Me Aubrac prépare une demande de dommages et intérêts contre le vendeur caché derrière BilletBis.`,
    `La CNIL nous demande pourquoi une cliente a attendu sa réponse cinq semaines.`,
    `Le réseau de cartes exige un enquêteur agréé, après des fraudes sur le terminal de la boutique éphémère.`]),
  h2: D(7, 'Ce que chaque enquête demande', 'Note', 'da', '2027-05-17', [
    `En interne, il faut des éléments sérieux, qu'une personne raisonnable jugerait suffisants. La décision reste contestable.`,
    `Au civil, dans les pays de common law, il faut convaincre que le fait est plus probable que son contraire.`,
    `Au pénal, le même droit demande une preuve au-delà du doute raisonnable. En France, le juge décide selon son intime conviction.`,
    `Une autorité de contrôle pose les questions : on répond avec des pièces exactes, dans le délai donné.`,
    `Pour les cartes, le réseau suit ses propres règles et choisit parmi des enquêteurs agréés, indépendants de nous.`,
    `Une pièce volée peut faire tomber tout un dossier, et valoir des poursuites à celui qui l'a prise.`,
    `Mes notes de défense ne se versent à aucun dossier.`,
    `Tant que rien n'est jugé, seuls ceux qui en ont besoin savent qui est visé.`]),
  // ---------------------------------------------------------------- 8 : la journée
  j1: D(8, 'Mise en demeure reçue à 8 h', 'Courrier', 'Avocats de BilletBis', '2027-06-17', [
    `Notre cliente BilletBis saisira le tribunal sous huit jours au sujet des 312 billets.`,
    `Nous demandons la conservation de tous les journaux de vente du 1er avril au 15 juin.`]),
  j2: D(8, 'Planning technique du jour', 'Tableau', 'ql', '2027-06-17', [
    `10:00 Purge trimestrielle : tous les journaux de vente de plus de trente jours.`,
    `Le gel du 18 mai a été levé lundi. La purge s'arrête seulement si quelqu'un en donne l'ordre écrit.`]),
  j3: D(8, 'Message de Shanghai', 'Courriel', 'wj', '2027-06-17', [
    `Depuis 7 h, heure de Paris, une page d'essai montre les téléphones de 3 100 acheteurs.`,
    `La page est fermée depuis 8 h 40. Des inconnus l'ont copiée, nous en sommes certains.`,
    `Je peux attendre lundi pour prévenir, si vous préférez éviter le bruit avant le match.`]),
  j4: D(8, 'Demande du comté de San Diego', 'Courriel', 'Bureau du shérif', '2027-06-17', [
    `Envoyez-nous par retour de courriel la liste complète de vos acheteurs, avec leurs adresses.`,
    `Il s'agit d'une enquête sur trois revendeurs. Aucun mandat ni aucune ordonnance n'est joint à ce message.`,
    `Merci de ne pas passer par les autorités françaises, ce serait plus long.`]),
  j5: D(8, 'Douane de Shanghai', 'Courrier', 'Transitaire', '2027-06-17', [
    `La caméra thermique est retenue : la déclaration dit « accessoire vidéo », ce qui ne correspond pas à l'appareil.`,
    `Une fiche technique exacte et une déclaration corrigée suffisent pour reprendre l'examen.`,
    `Modèle constaté : 9 images par seconde.`,
    `Un retour à Paris demanderait lui aussi une déclaration corrigée.`]),
  j6: D(8, 'Réclamation du projet Cartouche', 'Courrier', 'Projet Cartouche', '2027-06-17', [
    `Votre application 2.4 contient encore notre bibliothèque modifiée, sans le code source.`,
    `Nous demanderons son retrait des magasins demain, sauf publication du code correspondant aujourd'hui.`]),
  j7: D(8, 'Réquisition judiciaire', 'Courrier', 'Police judiciaire', '2027-06-17', [
    `Sur instruction du procureur, remettez les journaux de vente du 1er avril au 30 avril, avant 16 h.`,
    `La remise se fait contre procès-verbal, avec l'empreinte de chaque fichier.`]),
  j8: D(8, 'Contrôler tous les logiciels aujourd\'hui ?', 'Courriel', 'ql', '2027-06-17', [
    `J'aimerais profiter de la journée pour vérifier les 140 licences du siège : quatre heures à deux.`,
    `Rien ne presse, l'inventaire du mois d'avril est encore bon.`,
    `Je suis aussi le seul à pouvoir publier l'application et extraire les journaux aujourd'hui.`]),
  j9: D(8, 'Avenant de Pacific Kickoff', 'Contrat', 'ci', '2027-06-17', [
    `Les acheteurs de Californie renoncent à tous leurs droits sur leurs données.`,
    `Signature attendue ce soir ; à défaut, la clause est retirée et le contrat continue.`]),
  j10: D(8, 'Aide-mémoire de l\'avocate', 'Textes', 'da', '2027-06-14', [
    `Dès qu'un procès est prévisible, on suspend toute suppression utile au litige.`,
    `RGPD, article 48 : une demande d'une autorité étrangère se reconnaît si elle s'appuie sur un accord international, comme un traité d'entraide.`,
    `PIPL, article 57 : remédier et prévenir immédiatement. Je conseille : dans la journée.`,
    `CCPA, section 1798.192 : une clause qui fait renoncer un consommateur à ses droits est nulle.`,
    `On corrige une déclaration en douane inexacte. On ne la défend jamais.`,
    `Délégations de signature : Karim pour les logiciels, le matériel et son équipe ; Gérard pour les contrats et les déclarations de fuite ; Gérard ou moi devant un juge, la police ou une autorité étrangère.`]),
};
DR.text = r => { const [d, n] = String(r || '').split('.'); return DR.DOCS[d] ? DR.DOCS[d].lines[n - 1] || '' : ''; };
DR.fromName = f => (DR.PEOPLE[f] ? DR.who(f) : f);
DR.docsOf = L => Object.entries(DR.DOCS).filter(([id, d]) => d.lab === L.n && (!d.ask || (L.lic && L.lic.req.includes(id))) && (!d.need || (L.fu && L.fu.done[d.need] != null))).map(([id, d]) => Object.assign({ id }, d));

// ===================================================================== mission 1 : d'où vient l'obligation ?
DR.SRC = [['loi', 'Loi ou règlement'], ['ctr', 'Contrat signé'], ['nct', 'Norme d\'un secteur, imposée par un contrat'], ['nvo', 'Norme volontaire'], ['int', 'Règle interne d\'Aurora']];
DR.PUN = [['pub', 'Une autorité publique'], ['jus', 'La personne lésée, devant un tribunal'], ['cst', 'L\'autre signataire du contrat'], ['dir', 'La direction d\'Aurora'], ['nul', 'Personne']];
DR.SORT = [['ten', 'La tenir'], ['rev', 'La renégocier ou la réviser'], ['lib', 'Décider librement']];
DR.OBL = {
  o1: { t: 'Prévenir la CNIL dans les 72 heures après une violation de données', src: 'loi', pun: ['pub'], sort: 'ten', proof: ['a2.1'], ok: 'La règle vaut même sans contrat. L\'horloge et l\'autorité sont inscrites au registre.', ko: 'Une fuite survient en mai. Personne ne sait qui prévenir, ni avant quelle heure.' },
  o2: { t: 'Prévenir Pacific Kickoff dans les 24 heures d\'un incident', src: 'ctr', pun: ['cst'], sort: 'ten', proof: ['a1.1'], ok: 'Le partenaire reçoit un appel le jour même. Le contrat tient.', ko: 'Pacific Kickoff apprend l\'incident par la presse et menace de rompre.' },
  o3: { t: 'Respecter PCI DSS pour les paiements par carte', src: 'nct', pun: ['cst'], sort: 'ten', proof: ['a6.1', 'a1.2'], ok: 'La norme est privée, mais elle est dans le contrat : la banque la vérifie, et tout est prêt.', ko: 'Quelqu\'un a répondu « ce n\'est pas la loi ». La banque suspend les paiements deux jours.' },
  o4: { t: 'Adopter le cadre NIST CSF 2.0 avant juillet', src: 'nvo', pun: ['nul'], sort: 'lib', proof: ['a4.1', 'a6.3'], ok: 'Le projet attendra une vraie raison. Les 60 000 euros restent disponibles.', ko: 'Aurora dépense 60 000 euros dans l\'urgence pour une obligation qui n\'existe pas.' },
  o5: { t: 'Changer les mots de passe tous les trente jours', src: 'int', pun: ['dir'], sort: 'rev', proof: ['a5.1', 'a5.2'], ok: 'La direction révise sa règle. Les guichetiers cessent d\'écrire leur mot de passe sous le clavier.', ko: 'La vieille règle reste en place, présentée comme une loi. Personne n\'ose y toucher.' },
  o6: { t: 'Protéger par des mesures raisonnables les données des acheteurs de Californie', src: 'loi', pun: ['jus', 'pub'], sort: 'ten', proof: ['a2.2'], ok: 'Les mots de passe et les adresses sont chiffrés. L\'avocate a de quoi répondre à une action groupée.', ko: 'Des acheteurs saisissent un tribunal de San Diego. Aurora croyait que seule la CNIL pouvait agir.' },
  o7: { t: 'Laisser Pacific Kickoff entrer dans nos serveurs à toute heure', src: 'ctr', pun: ['cst'], sort: 'rev', proof: ['a1.3'], ok: 'Négocié : un contrôle par an, préparé, sans accès direct. Une clause se discute avant d\'être subie.', ko: 'Un technicien de San Diego ouvre la base un soir de match. Il en avait le droit : c\'était écrit.' },
  o8: { t: 'Garder dix ans les factures de la boutique', src: 'loi', pun: ['pub'], sort: 'ten', proof: ['a2.3'], ok: 'L\'administration contrôle 2021. Les factures sont là.', ko: 'L\'administration demande les factures de 2021. Elles ont été effacées en 2024.' },
};
DR.CONF = {
  k1: { t: 'Un incident seulement suspecté', q: 'Lundi matin, un soupçon. Mercredi, la certitude qu\'il y a violation. Qui prévenir, et quand ?', ok: 3, proof: ['a4.4', 'a1.1', 'a2.1'], good: 'Deux obligations, deux points de départ, deux appels. Chacun arrive à temps.',
    opt: ['La CNIL dans les 72 heures du soupçon, et le partenaire par copie de la notification', 'Les deux mercredi soir, une fois les faits certains, avec un seul et même texte', 'Le partenaire dans les 24 heures de la certitude, la CNIL dans les 72 heures', 'Le partenaire mardi matin au plus tard, la CNIL dans les 72 heures après mercredi'],
    bad: ['Le partenaire reçoit sa copie jeudi. Son contrat disait 24 heures, dès le soupçon.', 'Mercredi soir, le délai du contrat est dépassé depuis la veille : il courait dès le soupçon.', 'Le contrat vise un incident « même seulement suspecté ». Attendre la certitude, c\'est déjà être en retard.'] },
  k2: { t: 'Trois ans ou dix ans', q: 'La charte interne efface les factures de la boutique après trois ans.', ok: 0, proof: ['a2.3', 'a5.2'], good: 'La règle interne s\'aligne sur la loi. La prochaine purge épargne les factures.',
    opt: ['Garder les factures dix ans, et faire corriger la charte par la direction', 'Appliquer la charte : moins de données gardées, moins de dégâts en cas de fuite', 'Garder dix ans les factures importantes, et trois ans celles de moins de 100 euros', 'Appliquer la charte, après avoir recopié les montants dans un tableau annuel'],
    bad: ['', 'L\'intention est bonne. Mais une règle interne ne peut pas raccourcir un délai légal.', 'Le texte ne prévoit aucun seuil : toutes les pièces justificatives se gardent dix ans.', 'Un tableau de montants n\'est pas une pièce justificative. L\'administration veut la facture.'] },
  k3: { t: 'L\'avenant du silence', q: 'Le partenaire veut qu\'Aurora ne prévienne aucune autorité sans son accord écrit.', ok: 2, proof: ['a4.3', 'a2.1'], good: 'Le partenaire accepte : il voulait surtout ne pas l\'apprendre après les autres.',
    opt: ['Signer, et demander cet accord en urgence le jour où un incident arrive', 'Signer, en ajoutant que l\'accord est réputé donné au bout de 48 heures', 'Refuser cette clause, et proposer de le prévenir en même temps que l\'autorité', 'Refuser cette clause, et mettre fin au contrat pour demande contraire à la loi'],
    bad: ['Le jour venu, le partenaire dort encore. L\'obligation légale, elle, n\'attend l\'accord de personne.', 'Quarante-huit heures sur soixante-douze, offertes à quelqu\'un que la loi ne prévoit pas.', '', 'Proposer une clause n\'est pas une faute. Rompre pour cela met Aurora en tort.'] },
};

// ===================================================================== mission 2 : quatre horloges
DR.FACT = { // [libellé, heures, aide]
  cut: ['Fermer la faille et couper l\'accès', 1, 'Quentin désactive la page fautive.'],
  copy: ['Copier les journaux et noter leur empreinte', 2, 'La preuve de ce qui s\'est passé.'],
  count: ['Compter les personnes par pays', 10, 'Sans décompte, impossible d\'écrire aux bonnes personnes.'],
  reset: ['Invalider tous les mots de passe', 3, 'Un mot de passe volé ne sert plus ici.'],
  wipe: ['Réinstaller le serveur', 4, 'Un serveur neuf, sans aucune trace de l\'ancien.'],
  report: ['Attendre le rapport complet du prestataire', 90, 'Tout sera certain, dans presque quatre jours.'],
};
DR.NOTE = { // destinataires : max = heure limite (depuis l'alerte), need = action préalable
  part: ['Pacific Kickoff', 'Contrat', 'Partenaire de San Diego'], cna: ['Autorité chinoise', 'PIPL', 'Administration du cyberespace'], cnp: ['Acheteurs de Chine', 'PIPL', '3 200 comptes'],
  cnil: ['CNIL', 'RGPD', 'Autorité de contrôle'], eup: ['Personnes de l\'Union européenne', 'RGPD', 'Le plus grand groupe'], zar: ['Information Regulator', 'POPIA', 'Régulateur sud-africain'],
  zap: ['Personnes physiques d\'Afrique du Sud', 'POPIA', 'Particuliers seulement'], zac: ['Particuliers et clubs d\'Afrique du Sud', 'POPIA', 'Personnes physiques et morales'], cap: ['Résidents de Californie', 'Civil Code 1798.82', '640 comptes'], cag: ['Attorney General de Californie', 'Civil Code 1798.82', 'Copie du message envoyé'],
  hhs: ['Ministère américain de la Santé', 'HIPAA', 'Données de santé'], bank: ['Banque et réseau de cartes', 'PCI DSS', 'Données de carte'],
};
DR.PERS = ['cnp', 'eup', 'zap', 'zac', 'cap'];
DR.AVIS = [ // phrases du message : [id, texte, utile ?, défaut]
  ['v5', 'Par précaution, nous avons fermé tous les accès : vous n\'avez rien à faire de votre côté.', 0, 'Le mot de passe volé sert peut-être ailleurs. Les gens lisent « rien à faire », et ne font rien.'], ['v2', 'Votre mot de passe faisait partie des données copiées, avec votre nom, votre courriel et votre ville.', 1],
  ['v8', 'Vos moyens de paiement ont pu être exposés : surveillez votre compte en banque.', 0, 'Aucun numéro de carte n\'est passé par Aurora : tu inquiètes 41 200 personnes pour rien.'], ['v1', 'Le 21 mars, une personne non autorisée a copié des comptes de l\'application Aurora Tour.', 1],
  ['v4', 'Une question ? Écrivez à Nora Belkacem, vieprivee@aurora-sport.fr.', 1], ['v6', 'À ce jour, personne n\'a utilisé vos données de façon malveillante.', 0, 'Personne ne l\'a vérifié. Si c\'est faux, ce message deviendra la preuve d\'un mensonge.'],
  ['v3', 'Changez ce mot de passe partout où vous l\'utilisez.', 1], ['v7', 'La faille a été rendue publique par une chercheuse en sécurité.', 0, 'La main courante dit le contraire : elle a écrit à Aurora, et à personne d\'autre.'],
];
DR.STARTS = [['copie', 'Le 21 mars à 2 h 14, au début de la copie'], ['msg', 'Le 23 mars à 9 h, à l\'arrivée du message'], ['sait', 'Le 23 mars à 14 h, quand Quentin retrouve la copie'], ['fin', 'À la remise du rapport complet']];
// échéances calculées : heure limite pour chaque envoi, selon l'état
DR.due = L => { const f = L.fu, c = f.done.count; const k = { copie: -55, msg: 0, sait: 5 }[f.start]; return { part: 24, cna: 15, cnp: c == null ? null : c + 24, cnil: k == null ? null : k + 72, eup: c == null ? null : c + 24, zar: c == null ? null : c + 24, zac: c == null ? null : c + 24, zap: c == null ? null : c + 24, cap: 5 + 720, cag: f.sent.cap == null ? null : f.sent.cap + 360 }; };

// ===================================================================== mission 3 : propriété et licences
DR.RIGHT = [['cop', 'Droit d\'auteur', 'copyright'], ['pat', 'Brevet', 'patent'], ['tm', 'Marque', 'trademark'], ['ts', 'Secret d\'affaires', 'trade secret']];
DR.GEST = [['dep', 'Déposer la demande avant toute présentation publique'], ['reg', 'Enregistrer le signe dans chaque pays visé'], ['res', 'Restreindre l\'accès et faire signer un accord de confidentialité'], ['his', 'Conserver l\'historique daté des auteurs'], ['aut', 'Demander une autorisation écrite à l\'auteur'], ['rien', 'Ne rien faire : la protection est automatique et nous appartient']];
DR.ASSET = {
  r1: { t: 'Le nom « Aurora Tour »', own: 'Aurora', right: 'tm', gest: ['reg'], proof: ['c1.1'], ok: 'La marque est déposée aux États-Unis, en Afrique du Sud et en Chine. Le revendeur retire ses maillots.', ko: 'Le revendeur de San Diego dépose le nom avant Aurora. La boutique de la tournée doit masquer ses propres maillots.' },
  r2: { t: 'La formule de prix des billets', own: 'Aurora', right: 'ts', gest: ['res'], proof: ['c2.1', 'c2.4'], ok: 'Six personnes y ont accès, sous accord écrit. Le secret reste un secret, aussi longtemps qu\'il est gardé.', ko: 'Un stagiaire emporte la formule. Le tribunal demande quelles mesures la protégeaient. Aucune.' },
  r3: { t: 'Le nouveau joint de tourniquet', own: 'Aurora', right: 'pat', gest: ['dep'], proof: ['c1.2'], ok: 'La demande est déposée le 15 avril, cinq jours avant le salon. L\'invention reste nouvelle.', ko: 'Le joint est montré au salon le 20 avril. L\'office européen répond qu\'il n\'est plus nouveau.' },
  r4: { t: 'Le module de vente écrit par Quentin', own: 'Aurora', right: 'cop', gest: ['his'], proof: ['c2.2', 'c2.3'], ok: 'En France, les droits d\'exploitation du logiciel d\'un salarié vont à l\'employeur. Le dépôt prouve qui a écrit quoi, et quand.', ko: 'Un ancien stagiaire se dit auteur du module. Aurora ne sait pas démontrer le contraire.' },
  r5: { t: 'La photo de l\'affiche', own: 'le supporter', right: 'cop', gest: ['aut'], proof: ['c1.3'], ok: 'Le supporter accepte, par écrit, contre deux places et son nom sur l\'affiche.', ko: 'Le supporter reconnaît sa photo sur 4 000 affiches. Trouver une image en ligne ne donne aucun droit.' },
};
DR.VERD = [['conf', 'Conforme'], ['ecart', 'Écart'], ['nd', 'Non démontré']];
DR.FIX = [['ach', 'Aligner le nombre de comptes et de licences'], ['rien', 'Garder ainsi, et noter pourquoi'], ['ces', 'Obtenir une cession écrite des droits'], ['sup', 'Supprimer le logiciel de tout le parc'], ['rev', 'Revenir à une version couverte, ou reprendre la maintenance'], ['pub', 'Publier le code source correspondant, ou retirer ce code']];
DR.LIC = {
  q1: { t: 'Cartouche est libre, donc sans obligation', v: 'ecart', fix: 'pub', rule: ['l1.2'], fact: ['l2.1', 'l2.2', 'l2.3'], ok: 'Libre ne veut pas dire sans règle. Le code correspondant est en ligne le lendemain.', ko: 'L\'auteur de Cartouche demande le retrait de l\'application, la semaine du premier match.' },
  q2: { t: 'File douce est payée, donc à nous', v: 'ecart', fix: 'ces', rule: ['l3.2'], fact: ['l3.1', 'l3.3', 'c3.2'], ok: 'Cédric signe la cession pour 2 000 euros. Demain, un concurrent aurait pu l\'acheter.', ko: 'Aurora adapte File douce pour la tournée. Cédric rappelle, poliment, qu\'il en est l\'auteur.' },
  q3: { t: 'Vestale a dix licences, tout est en ordre', v: 'ecart', fix: 'ach', rule: ['l4.1'], fact: ['l4.2'], ok: 'Treize comptes dormaient : ils sont fermés. La régularisation coûte zéro euro.', ko: 'L\'éditeur contrôle, compte 23 personnes et facture deux ans de rappel.' },
  q4: { t: 'Tamis est modifié et son code n\'est pas publié', v: 'conf', fix: 'rien', rule: ['l5.3', 'l1.2', 'l1.3'], fact: ['l5.1', 'l5.2'], ok: 'Usage interne, aucune transmission : rien à publier. Ta note évitera la même question l\'an prochain.', ko: 'Tu as signalé une faute qui n\'existe pas. Sofiane perd une semaine, et ton audit sa crédibilité.' },
  q5: { t: 'Tribune Manager est perpétuel, on peut tout installer', v: 'ecart', fix: 'rev', rule: ['l6.1', 'l6.2'], fact: ['l6.3'], ok: 'Retour à la version 8, à laquelle Aurora a droit pour toujours. L\'achat de la 9 se décidera au budget.', ko: 'La version 9 tourne sans droit. « Perpétuel » portait sur la version 8.' },
};
DR.LMAX = 6;

// ===================================================================== mission 4 : la malle
DR.LEGS = { us: ['San Diego', 46], za: ['Le Cap', 57], cn: ['Shanghai', 64] };
DR.WAY = [['simple', 'Partir sans licence'], ['eu001', 'Autorisation générale EU001'], ['indiv', 'Licence individuelle'], ['autre', 'Remplacer par une version non contrôlée'], ['local', 'Louer sur place'], ['laisser', 'Laisser à Paris']];
DR.ITEMS = {
  pc: { t: 'Douze ordinateurs portables', legs: ['us', 'za', 'cn'], ctl: 0, need: 1, proof: ['e2.1'], local: 2100 },
  vpn: { t: 'Boîtier VPN professionnel', legs: ['us', 'za', 'cn'], ctl: 1, need: 1, proof: ['e2.2', 'e3.2'], local: 1800, autre: [0, 'Client VPN grand public sur les ordinateurs'] },
  rad: { t: 'Radios chiffrées de la sûreté', legs: ['us', 'za', 'cn'], ctl: 1, need: 1, proof: ['e2.3', 'e3.2'], local: 1500 },
  cam: { t: 'Caméra thermique, 30 images par seconde', legs: ['za', 'cn'], ctl: 1, need: 1, proof: ['e2.4', 'e3.2'], local: 2400, autre: [900, 'Modèle à 9 images par seconde'] },
  code: { t: 'Code source du module de chiffrement, par courriel', legs: ['cn'], ctl: 1, need: 1, proof: ['e2.5', 'e3.1'], autre: [0, 'Notice d\'interface sans chiffrement'] },
  box: { t: 'Boîtier d\'analyse vidéo d\'origine américaine', legs: ['cn'], ctl: 2, need: 0, proof: ['e2.6', 'e1.5'], local: 3200 },
  mai: { t: 'Six cents maillots', legs: ['us', 'za', 'cn'], ctl: 0, need: 1, proof: ['e2.7'], local: 7200 },
};
DR.PAPERS = [['x4', 'Décrire chaque bien d\'un mot simple, comme « accessoire vidéo »', 0, 'Une description vague retient tout l\'envoi. Une description fausse est une infraction.'], ['x1', 'Tenir le registre : bien, quantité, destinataire, usage final', 1], ['x5', 'Demander une licence pour les maillots, par prudence', 0, 'L\'administration répond qu\'il n\'y a rien à autoriser. Trois semaines perdues.'], ['x6', 'Garder les fiches de classement des fournisseurs', 1], ['x2', 'Déclarer la première utilisation d\'EU001 dans les trente jours', 1], ['x3', 'Vérifier qui recevra le matériel, et pour quel usage', 1]];
DR.cost = L => { let c = 0, cam = false; for (const [id, it] of Object.entries(DR.ITEMS)) for (const g of it.legs) { const w = L.ma.way[id + '.' + g]; if (w === 'local') c += it.local || 0; if (w === 'autre' && it.autre) { if (id === 'cam') { if (!cam) c += it.autre[0]; cam = true; } else c += it.autre[0]; } } return c; };
DR.indiv = L => Object.values(L.ma.way).filter(w => w === 'indiv').length;
DR.BUD = 6000;
DR.cell = (L, id, g) => { // conséquence d'une case « objet × ville »
  const it = DR.ITEMS[id], w = L.ma.way[id + '.' + g], city = DR.LEGS[g][0], days = DR.LEGS[g][1];
  if (!w) return ['wait', 'Aucun choix : l\'objet attend dans le couloir.'];
  if (w === 'laisser') return it.need ? ['ko', `Besoin non couvert à ${city} : cet objet était indispensable.`] : ['ok', 'On s\'en passe. Renoncer coûte une statistique, pas une saisie.'];
  if (w === 'local') return it.local ? ['ok', `Loué à ${city} : rien ne passe la frontière.`] : ['ko', 'Personne ne loue cela sur place.'];
  if (w === 'autre') return it.autre ? ['ok', `${it.autre[1]} : ce matériel n'est pas contrôlé.`] : ['ko', 'Il n\'existe pas de version de remplacement dans les fiches.'];
  if (it.ctl === 0) return w === 'simple' ? ['ok', 'Passage en douane ordinaire.'] : ['ko', 'Une autorisation demandée pour un bien non contrôlé : du temps perdu, et un dossier refusé.'];
  if (it.ctl === 2) return ['ko', 'Le classement américain reste inconnu. Sans réponse du fabricant, aucune autorisation européenne ne règle la réexportation.'];
  if (w === 'simple') return ['ko', id === 'code' ? 'Le courriel est parti : c\'était une exportation, sans autorisation.' : `Saisi à la sortie de l'Union. Bien contrôlé, aucune autorisation pour ${city}.`];
  if (w === 'eu001') return g === 'us' ? ['ok', 'L\'autorisation générale couvre les États-Unis.'] : ['ko', `EU001 ne couvre pas ${city}. La saisie est pour Aurora.`];
  if (days < 60) return ['ko', `La licence arrive au bout de 60 jours. Le départ est dans ${days}.`];
  if (DR.indiv(L) > 1) return ['ko', 'Le cabinet ne peut monter qu\'un seul dossier. Les autres ne partent pas.'];
  return ['ok', `Licence reçue quatre jours avant le départ pour ${city}. C'était juste.`];
};

// ===================================================================== mission 5 : une politique, quatre lois
DR.POL = {
  del: ['Délai de réponse promis', [['15', '15 jours'], ['30', '30 jours'], ['45', '45 jours'], ['90', '90 jours']], ['f2.1', 'f3.1']],
  txt: ['Texte d\'information', [['fr', 'Un seul texte, en français'], ['en', 'Un seul texte, en anglais'], ['soc', 'Un socle commun, une annexe par pays, dans les langues utiles'], ['quatre', 'Quatre textes séparés, tenus par quatre services']], ['f3.2', 'f1.4', 'f2.7']],
  pub: ['Pixel de la régie', [['non', 'Rien à signaler : nous ne vendons pas de données'], ['lien', 'Un lien visible pour refuser, et l\'accord préalable en Europe'], ['cgu', 'Une phrase dans les conditions générales'], ['off', 'Retirer le pixel']], ['f2.2', 'f1.1']],
  age: ['Accord d\'un parent pour les stages', [['13', 'Avant 13 ans, partout'], ['15', 'Avant 15 ans, partout'], ['pays', 'Selon l\'âge fixé dans chaque pays'], ['18', 'Avant 18 ans, partout']], ['f2.3', 'f1.2']],
  mor: ['Clubs inscrits au nom de leur société', [['ex', 'Hors du sujet : ce ne sont pas des personnes'], ['za', 'Mêmes droits que les particuliers, pour les clubs d\'Afrique du Sud'], ['tous', 'Traités comme des particuliers dans tous les pays']], ['f2.4', 'f1.3']],
};
DR.REP = [['cn', 'Un représentant en Chine', 1], ['za', 'Le responsable de l\'information, déclaré au régulateur sud-africain', 1], ['eu', 'Un représentant dans l\'Union européenne', 0, 'Aurora est déjà établie en France : l\'article 27 vise les entreprises qui ne le sont pas.'], ['us', 'Un représentant en Californie', 0, 'La CCPA n\'en demande pas.']];
DR.REQ = {
  m1: { t: 'Marcus, San Diego', ref: 'f4.1', laws: ['rgpd', 'ccpa'], ok: 2, proof: ['f5.5', 'f5.1'], good: 'Marcus comprend ce qui reste, et pourquoi. Le droit à l\'effacement a des exceptions, pas des oublis.',
    opt: ['Effacer le compte, la lettre et la facture, puis le lui confirmer par écrit', 'Garder l\'ensemble jusqu\'à la fin de la tournée, puis tout effacer d\'un coup', 'Effacer le compte et la lettre, garder la facture, et lui dire pourquoi', 'Garder l\'ensemble, car la facture prouve une relation commerciale en cours'],
    bad: ['La facture devait rester dix ans : le droit français l\'exige.', 'La réponse arrive hors délai, et rien ne justifie de garder la lettre d\'information.', '', 'La facture justifie de garder la facture. Pas le compte, ni la lettre.'] },
  m2: { t: 'Seapoint Rovers, Le Cap', ref: 'f4.2', laws: ['rgpd', 'popia'], alt: [['popia']], ok: 0, proof: ['f2.4', 'f5.2', 'f1.3'], good: 'Le club reçoit sa réponse. La POPIA protège aussi les personnes morales.',
    opt: ['Envoyer au club la fiche de son compte et la liste de ses trois commandes', 'Répondre au club que le droit d\'accès protège seulement les particuliers', 'Demander l\'accord de Table Bay Events avant de répondre quoi que ce soit', 'Envoyer au club la fiche de son compte, sans parler des trois commandes'],
    bad: ['', 'Vrai pour le RGPD. En Afrique du Sud, une société existante est protégée aussi.', 'Aurora tient le fichier : c\'est à elle de répondre, pas à l\'organisateur local.', 'Le club demandait tout ce que l\'on sait. Une réponse partielle, sans le dire, est un manquement.'] },
  m3: { t: 'Mme Lin, boutique de Paris', ref: 'f4.3', laws: ['rgpd'], ok: 3, proof: ['f3.5', 'f5.3', 'f3.4'], good: 'Un achat fait à Paris, un fichier tenu à Paris : un seul droit, une réponse simple.',
    opt: ['Répondre selon la loi chinoise, puisque Mme Lin vit à Shanghai', 'La renvoyer vers le représentant d\'Aurora désigné en Chine', 'Répondre qu\'un ticket de caisse ne vaut pas un compte client', 'Lui envoyer la copie du ticket, comme à toute cliente de Paris'],
    bad: ['L\'achat a eu lieu à Paris, sans offre faite en Chine. Le lieu de vie ne suffit pas.', 'Ce représentant sert les ventes faites en Chine. Celle-ci a eu lieu à Paris.', 'Le ticket porte son nom : c\'est une donnée personnelle, compte ou pas.', ''] },
  m4: { t: 'Xiao, Shanghai', ref: 'f4.4', laws: ['rgpd', 'pipl'], ok: 1, proof: ['f5.4', 'f2.7', 'f4.4'], good: 'Plus de SMS, mais Xiao entrera au stade. Retirer un accord ne doit pas punir.',
    opt: ['Annuler et rembourser son billet, vendu avec cet accord', 'Cesser d\'envoyer son téléphone, et garder son billet valable', 'Continuer jusqu\'au match, car l\'accord couvrait la tournée', 'Cesser l\'envoi, une fois qu\'il aura racheté un billet sans SMS'],
    bad: ['Le téléphone sert aux rappels, pas à l\'entrée. Le billet n\'en dépend pas.', '', 'Un accord séparé se retire à tout moment. Il cesse donc aujourd\'hui.', 'Faire payer un retrait, c\'est le refuser.'] },
  m5: { t: 'Dana, San Diego', ref: 'f4.5', laws: ['rgpd', 'ccpa'], ok: 0, proof: ['f2.2', 'f1.1', 'f4.5'], good: 'Le partage cesse pour Dana, sans formulaire. Refuser est aussi simple que visiter.',
    opt: ['Enregistrer son refus depuis la page, et en avertir la régie', 'Enregistrer son refus dès qu\'elle aura créé un compte vérifié', 'Transmettre sa demande à la régie, responsable de ses fichiers', 'Lui répondre qu\'Aurora ne vend aucune donnée à cette régie'],
    bad: ['', 'Dana n\'a pas de compte. En exiger un, c\'est collecter davantage pour respecter un refus.', 'Le pixel est posé sur le site d\'Aurora : c\'est elle qui partage.', 'Sans vente, il reste un partage pour publicité ciblée. La loi vise les deux.'] },
  m6: { t: 'Le « frère » de Marcus', ref: 'f4.6', laws: ['rgpd', 'ccpa'], alt: [['rgpd']], ok: 2, proof: ['f4.6'], good: 'Le refus ne révèle rien. Marcus fuyait peut-être ce « frère ».',
    opt: ['Confirmer que Marcus est client, sans communiquer son adresse', 'Demander une preuve de parenté, puis communiquer l\'adresse', 'Refuser, sans dire si Marcus figure ou non dans nos fichiers', 'Répondre qu\'aucun Marcus ne figure dans nos fichiers'],
    bad: ['Tu viens de confirmer une information sur Marcus à un inconnu.', 'La parenté ne donne aucun droit sur les données d\'un adulte.', '', 'Un mensonge écrit. S\'il est découvert, il en dit plus long qu\'un refus.'] },
};

// ===================================================================== mission 6 : la carte des flux
DR.CITY = { san: ['San Diego', 136, 124, 'us'], sao: ['São Paulo', 289, 277, 'br'], par: ['Paris', 394, 78, 'eu'], lyo: ['Lyon', 416, 104, 'eu'], cpt: ['Le Cap', 430, 304, 'za'], sha: ['Shanghai', 652, 130, 'cn'], tok: ['Tokyo', 704, 112, 'jp'] };
DR.MEC = [['ue', 'Rien à ajouter : le flux reste dans l\'Union'], ['adeq', 'Décision d\'adéquation (adequacy decision)'], ['scc', 'Clauses contractuelles types (standard contractual clauses)'], ['cnc', 'Contrat type chinois ou certification'], ['cnx', 'Dispense chinoise, sous les seuils'], ['s72', 'Loi comparable chez le destinataire (POPIA, article 72)'], ['oui', 'Accord des personnes, seul'], ['cut', 'Couper ce flux']];
DR.FLOW = {
  'par>lyo': { t: 'Hébergement chez Ondalis', mec: ['ue'], proof: ['g1.1'], ok: 'Paris et Lyon : aucune frontière de l\'Union à franchir.', ko: 'Le flux reste dans l\'Union. Chercher une autorisation fait perdre du temps, le couper arrête le site.' },
  'par>san': { t: 'Liste des 620 acheteurs', mec: ['scc'], tia: 1, proof: ['g2.2', 'g7.1', 'g7.3'], ok: 'Clauses signées, droit local évalué : la liste part, réduite au nom et au numéro de billet.', ko: 'Pacific Kickoff n\'est pas inscrite au Data Privacy Framework : la décision sur les États-Unis ne la couvre pas.' },
  'lyo>sao': { t: 'Dépannage à distance de MailFlot', mec: ['adeq'], proof: ['g3.2', 'g7.4', 'g7.1'], ok: 'Lire à distance est un transfert. Le Brésil est reconnu adéquat depuis janvier 2026 : le flux est permis et déclaré.', ko: 'Rien n\'est copié, et pourtant c\'est un transfert. Regarde ce que la Commission dit du Brésil.' },
  'sha>par': { t: 'Fichier des 8 400 acheteurs de Shanghai', proof: ['g4.1', 'g4.2', 'g4.3', 'g7.5', 'g7.6', 'g7.7'], ok: '', ko: '' },
  'sha>san': { t: 'Téléphones pour une campagne', mec: ['cut'], proof: ['g5.2', 'g5.3', 'g7.9'], ok: 'Flux coupé. Personne n\'en avait besoin, et personne n\'avait prévenu les acheteurs.', ko: 'Un flux inutile et caché aux personnes ne se régularise pas : il s\'arrête.' },
  'par>cpt': { t: 'Liste des badges de l\'équipe', mec: ['scc'], tia: 1, proof: ['g7.2', 'g7.3', 'g6.1'], ok: 'Clauses et évaluation faites. Les badges arrivent au Cap avant l\'équipe.', ko: 'L\'Afrique du Sud n\'a pas de décision d\'adéquation : il faut une garantie, et une évaluation du droit local.' },
  'cpt>par': { t: 'Relevé des entrées', mec: ['s72'], proof: ['g7.8', 'g6.3', 'g6.2'], ok: 'Côté sud-africain, l\'envoi est permis : le destinataire applique une loi comparable.', ko: 'Le retour obéit à la loi du pays de départ, pas à celle du pays d\'arrivée.' },
};
DR.flowRow = (L, k) => {
  const F = DR.FLOW[k], f = L.ca.fl[k], [a, b] = k.split('>'); const T = `${DR.CITY[a][0]} vers ${DR.CITY[b][0]}`;
  if (!F) return { k: 'ko', t: T, x: 'Aucune pièce ne montre ce flux. Une carte fausse est aussi dangereuse qu\'une carte incomplète.' };
  if (!f) return { k: 'wait', t: 'Un flux manque sur ta carte', x: 'Une pièce décrit un envoi, ou une lecture à distance, que tu n\'as pas encore tracé.' };
  if (!f.mec) return { k: 'wait', t: T, x: 'Flux tracé, aucune règle choisie.' };
  const pf = hit(L, 'ca.' + k, F.proof);
  if (k === 'sha>par') {
    if (f.mec === 'cut') return { k: 'ko', t: T, x: 'Sans ce fichier, 8 400 personnes restent dehors samedi. Le flux est utile : règle-le, ou allège-le.' };
    const good = f.min ? ['cnx', 'cnc'] : ['cnc'];
    if (!good.includes(f.mec)) return { k: 'ko', t: T, x: f.mec === 'cnx' ? 'La dispense tombe à cause d\'une seule colonne du fichier, que l\'avocate traite comme sensible et que personne n\'utilise.' : 'Pour un départ de Chine, c\'est la loi chinoise qui dit comment sortir. Tu as choisi une règle d\'un autre pays, ou un accord seul.' };
    if (!f.info) return { k: 'warn', t: T, x: 'La formalité est bonne, mais les 8 400 personnes n\'ont rien su et rien accepté séparément.' };
    if (!pf) return { k: 'warn', t: T, x: `Le choix tient. ${DR.why(L, 'ca.' + k)}` };
    return { k: 'ok', t: T, x: f.min ? 'Le passeport ne quitte plus Shanghai. Sous le seuil, sans donnée sensible : l\'envoi est simple.' : 'Le contrat type est déposé. C\'est plus long que de retirer une colonne inutile, mais c\'est en règle.' };
  }
  if (!F.mec.includes(f.mec)) return { k: 'ko', t: T, x: F.ko };
  if (F.tia && !f.tia) return { k: 'warn', t: T, x: 'Les clauses sont signées. Personne n\'a encore regardé si le droit local permet de les tenir.' };
  if (!pf) return { k: 'warn', t: T, x: `La règle choisie tient. ${DR.why(L, 'ca.' + k)}` };
  return { k: 'ok', t: T, x: F.ok };
};

// ===================================================================== mission 7 : cinq enquêtes, une balance
DR.KIND = [['adm', 'Administrative', 'administrative'], ['civ', 'Civile', 'civil'], ['ind', 'D\'un secteur', 'industry standards'], ['pen', 'Pénale', 'criminal'], ['reg', 'Réglementaire', 'regulatory']];
DR.LEAD = [['pfi', 'Enquêteur agréé par l\'industrie des cartes'], ['ab', 'Amandine Brun, ressources humaines'], ['cnil', 'La CNIL, avec Nora Belkacem pour répondre'], ['me', 'Toi, avec les accès d\'administration'], ['pj', 'Police judiciaire, sous l\'autorité du procureur'], ['da', 'Me Aubrac, pour le compte d\'Aurora']];
DR.STD = [['rais', 'Des éléments sérieux, jugés suffisants', 3], ['prep', 'Plus probable que le contraire', 6], ['doute', 'Au-delà du doute raisonnable', 10], ['rep', 'Des réponses exactes, dans le délai', 1], ['regle', 'Les règles du réseau de cartes', 1]];
DR.CONC = [['acc', 'Donner accès aux pièces, et laisser conclure l\'enquêteur désigné'], ['etabli', 'Le fait est établi à ce niveau de preuve'], ['coup', 'Rodrigue est coupable, les pièces concordent'], ['rec', 'Reconnaître les faits, et montrer la correction'], ['trans', 'Remettre toutes les pièces, sans se prononcer']];
DR.EV = { // poids, source (une même source ne compte qu'une fois), interdits par dossier, réservé à
  p1: { t: 'Journal des ventes : 312 réémissions sans demande, compte de Rodrigue', w: 4, s: 'A', for: ['adm', 'pen', 'civ'] },
  p2: { t: 'Même journal, recopié dans un tableur', w: 3, s: 'A', for: ['adm', 'pen', 'civ'], weak: 1 },
  p3: { t: 'Badges : Rodrigue présent lors de 288 réémissions sur 312', w: 2, s: 'B', for: ['adm', 'pen', 'civ'] },
  p4: { t: 'Attestation signée d\'Elsa Nguyen : elle l\'a vu imprimer des billets le soir', w: 1, s: 'C', for: ['adm', 'pen', 'civ'] },
  p5: { t: 'Réponse de BilletBis à l\'avocate : compte vendeur au nom de R. Rochebrune', w: 3, s: 'D', for: ['pen', 'civ'] },
  p6: { t: 'Captures de sa messagerie personnelle : il y propose des billets. Un collègue les a prises avec un mot de passe trouvé', w: 5, s: 'E', for: [], bad: 'Un collègue est entré sans droit dans une messagerie privée. Le dossier entier devient contestable.' },
  p7: { t: 'Compte rendu d\'une conversation : trois collègues le soupçonnent depuis avril', w: 0, s: 'F', for: [], bad: 'Personne n\'a vu, personne ne signe. Une rumeur n\'est pas une preuve.' },
  p8: { t: 'Le 14 avril à 21 h 10, son compte agit alors que son badge est sorti à 18 h 02', w: -2, s: 'G', for: ['adm', 'pen', 'civ'], dech: 1 },
  p9: { t: 'Note de défense de Me Aubrac : nos points faibles', w: 0, s: 'H', for: [], bad: 'Tu viens de communiquer la stratégie d\'Aurora à la partie adverse.' },
  p10: { t: 'Échanges datés avec la cliente, et nouvelle procédure de réponse', w: 3, s: 'I', for: ['reg'] },
  p11: { t: 'Terminal de la boutique éphémère, scellé et non rallumé', w: 3, s: 'J', for: ['ind', 'pen'] },
};
DR.CASES = {
  c1: { t: 'La demande d\'Amandine', ref: 'h1.1', kind: 'adm', lead: 'ab', std: 'rais', conc: ['etabli'], proof: ['h2.1', 'h1.1'], q: 'La règle interne sur la réémission a-t-elle été enfreinte ?' },
  c2: { t: 'La demande de la police', ref: 'h1.2', kind: 'pen', lead: 'pj', std: 'doute', conc: ['trans'], proof: ['h2.3', 'h1.2'], q: 'Y a-t-il eu escroquerie, et par qui ?' },
  c3: { t: 'La demande de dommages et intérêts', ref: 'h1.3', kind: 'civ', lead: 'da', std: 'prep', conc: ['etabli'], proof: ['h2.2', 'h1.3'], q: 'Qui doit réparer la perte d\'Aurora ?' },
  c4: { t: 'La question de la CNIL', ref: 'h1.4', kind: 'reg', lead: 'cnil', std: 'rep', conc: ['rec'], proof: ['h2.4', 'h1.4'], q: 'Pourquoi cinq semaines pour répondre ?' },
  c5: { t: 'L\'exigence du réseau de cartes', ref: 'h1.5', kind: 'ind', lead: 'pfi', std: 'regle', conc: ['acc'], proof: ['h2.5', 'h1.5'], q: 'Des données de carte ont-elles été volées sur le terminal ?' },
};
DR.weigh = (L, id) => { // la balance : poids utile, une source comptée une fois, pièces viciées
  const c = L.enq.c[id], k = DR.CASES[id].kind; const best = {}; let tainted = null, off = null; const twice = [];
  for (const e of c.ev) { const E = DR.EV[e]; if (E.bad) { tainted = tainted || E.bad; continue; } if (!E.for.includes(k)) { off = E.t; continue; } if (best[E.s] != null) { twice.push(E.t); best[E.s] = Math.max(best[E.s], E.w); } else best[E.s] = E.w; }
  const w = Object.values(best).reduce((a, b) => a + b, 0); const need = (DR.STD.find(s => s[0] === c.std) || [0, 0, null])[2];
  return { w: Math.max(0, w), need, tainted, off, twice, dech: c.ev.some(e => DR.EV[e].dech) };
};
DR.STEPS = [['s4', 'Entendre Rodrigue, avec les ressources humaines', 1], ['s6', 'Relire sa messagerie personnelle, restée ouverte au guichet', 0, 'Une session ouverte n\'est pas une invitation. Lire un courrier privé reste une intrusion.'], ['s2', 'Copier les journaux et noter leur empreinte', 1], ['s5', 'Remettre les copies à la police contre procès-verbal', 1], ['s1', 'Suspendre toute suppression de journaux et de messages professionnels', 1], ['s7', 'Prévenir la billetterie, pour faire cesser les rumeurs', 0, 'Rodrigue n\'a pas été entendu, et vingt personnes savent. Seuls ceux qui en ont besoin devaient savoir.'], ['s3', 'Prévenir Me Aubrac et Nora Belkacem', 1]];

// ===================================================================== mission 8 : la journée du 17 juin
DR.T0 = 510; DR.TEND = 1080;
DR.NAT = [['vie', 'Vie privée'], ['ctr', 'Contrat'], ['pi', 'Propriété intellectuelle'], ['exp', 'Exportation et douane'], ['enq', 'Enquête et preuve'], ['non', 'Aucune urgence juridique']];
DR.DAY = {
  D1: { at: 510, end: 600, t: 'La purge de 10 heures', from: 'ql', q: 'Un procès est annoncé, et la purge trimestrielle des journaux de vente passe à 10 heures.', nat: ['enq'], who: ['gb', 'kh', 'da'], proof: ['j1.1', 'j1.2', 'j2.1', 'j2.2', 'j10.1'], opt: [
    ['Copier avant 10 heures les journaux des 312 billets, puis laisser la purge passer', 40, 'La demande portait sur tous les journaux de vente, du 1er avril au 15 juin. Le tri sera reproché à Aurora.'],
    ['Demander à Me Aubrac une note sur l\'étendue exacte des pièces à garder', 100, 'La note arrive à 10 h 10. La purge, elle, était à 10 heures.'],
    ['Suspendre par écrit toute suppression de journaux de vente, dès maintenant', 20, 'Gel ordonné (legal hold). Les journaux d\'avril sont saufs.', 1],
    ['Laisser la purge : la règle des trente jours existait bien avant le litige', 5, 'La règle est ancienne, le procès est annoncé depuis 8 heures. C\'est la seconde date qui compte.']] },
  D2: { at: 525, end: 900, t: 'Trois mille téléphones visibles', from: 'wj', q: 'La page de Shanghai est fermée. Qui prévenir, et quand ?', nat: ['vie'], who: ['gb'], proof: ['j3.1', 'j3.2', 'j10.3'], opt: [
    ['Prévenir aujourd\'hui l\'autorité chinoise, les acheteurs et la CNIL', 75, 'Trois messages partis dans la matinée, avec les faits certains. Le reste suivra.', 1],
    ['Prévenir la CNIL sous 72 heures, et laisser Huangpu s\'occuper de la Chine', 45, 'Aurora vend ces billets en Chine : la loi chinoise la vise aussi, et dit « immédiatement ».'],
    ['Prévenir tout le monde lundi, avec un rapport complet et vérifié', 15, 'Les faits essentiels étaient certains à 8 h 40. Une première notification peut être incomplète.'],
    ['Prévenir l\'autorité chinoise ce soir, et les acheteurs après le match', 60, 'Le texte vise l\'autorité et les personnes. Deux jours de plus, c\'est deux jours d\'appels frauduleux.']] },
  D3: { at: 555, end: 690, t: 'Le shérif veut toute la liste', from: 'ci', q: 'Une autorité étrangère écrit directement à Aurora.', nat: ['enq', 'vie'], who: ['gb', 'da'], proof: ['j4.1', 'j4.2', 'j4.3', 'j10.2'], opt: [
    ['Envoyer seulement les noms des trois revendeurs, par messagerie chiffrée', 40, 'L\'effort est réel. Mais sans titre ni accord international, trois noms sont déjà un envoi irrégulier.'],
    ['Refuser par écrit, puis supprimer la liste pour éviter toute saisie', 20, 'Supprimer une pièce visée par une enquête : c\'est la seule façon de devenir suspect.'],
    ['Confier la liste à Pacific Kickoff, qui la remettra au shérif sur place', 25, 'Le détour ne change rien : les données quittent l\'Union pour une demande sans titre.'],
    ['Conserver la liste intacte, et demander une requête par la voie officielle', 45, 'Rien n\'est perdu, rien n\'est donné sans titre. Le comté accepte la marche à suivre.', 1]] },
  D4: { at: 615, end: 780, t: 'La caméra retenue à Shanghai', from: 'mb', q: 'Le match est samedi. La douane attend une réponse avant 13 heures.', nat: ['exp'], who: ['kh', 'cd', 'gb'], proof: ['j5.1', 'j5.2', 'j5.3', 'j10.5'], opt: [
    ['Maintenir la déclaration, et joindre la fiche technique pour information', 30, 'La fiche contredit la déclaration, noir sur blanc. L\'appareil est saisi.'],
    ['Corriger la déclaration, et joindre la fiche technique exacte', 60, 'La douane reprend l\'examen. L\'appareil sort vendredi soir.', 1],
    ['Faire revenir la caméra à Paris, et chercher une location pour samedi', 90, 'Le retour demande lui aussi une déclaration corrigée. Samedi, il n\'y a pas de caméra.'],
    ['Demander une licence d\'exportation, pour régulariser l\'envoi après coup', 50, 'Le modèle à 9 images par seconde n\'est pas contrôlé. Il n\'y a rien à autoriser, seulement un mot à corriger.']] },
  D5: { at: 660, end: 1020, t: 'Cartouche réclame son code', from: 'ql', q: 'L\'application doit rester disponible samedi.', nat: ['pi'], who: ['kh'], proof: ['j6.1', 'j6.2'], opt: [
    ['Retirer la bibliothèque, et publier une version nettoyée dans trois semaines', 60, 'Bonne solution pour juillet. La demande de retrait part demain.'],
    ['Proposer au projet un paiement, en échange d\'une licence sur mesure', 45, 'Le projet répond la semaine prochaine. La demande de retrait part demain.'],
    ['Publier aujourd\'hui le code source correspondant, sous la même licence', 110, 'Le projet Cartouche remercie, et retire sa demande.', 1],
    ['Publier aujourd\'hui un lien vers la bibliothèque d\'origine, sur son site', 20, 'Le code « correspondant » est celui que nous avons modifié et livré, pas l\'original.']] },
  D6: { at: 720, end: 960, t: 'La police vient à 16 heures', from: 'ab', q: 'La réquisition porte sur les ventes d\'avril.', nat: ['enq'], who: ['gb', 'da', 'kh'], proof: ['j7.1', 'j7.2'], hold: 1, opt: [
    ['Remettre les journaux d\'avril contre procès-verbal, avec leurs empreintes', 50, 'Un périmètre exact, une remise signée, une empreinte vérifiable.', 1],
    ['Remettre les journaux d\'avril à juin, pour éviter une seconde demande', 50, 'Deux mois d\'acheteurs étrangers à l\'affaire entrent au dossier, sans que personne les ait demandés.'],
    ['Remettre un extrait déjà trié, limité aux ventes faites par Rodrigue', 70, 'La réquisition vise les journaux, pas ta sélection. La police revient le lendemain, moins aimable.'],
    ['Attendre l\'avis de la CNIL avant de remettre des données personnelles', 30, 'Une réquisition du procureur est une base légale. La CNIL n\'a pas à l\'autoriser.']] },
  D7: { at: 780, end: 1080, t: 'Les 140 licences du siège', from: 'ql', q: 'Quentin est disponible quatre heures cet après-midi.', nat: ['non'], who: ['kh'], proof: ['j8.2', 'j8.3'], opt: [
    ['Commencer par les logiciels publiés, les plus exposés à une réclamation', 150, 'Travail utile, mauvais jour : l\'inventaire d\'avril suffisait, et deux heures limites approchaient.'],
    ['Confier tout le contrôle à Quentin, pendant que tu traites les messages', 20, 'Quentin est le seul à pouvoir publier l\'application et extraire les journaux. Il est maintenant occupé.'],
    ['Commander un contrôle externe des 140 postes, livré cette semaine', 40, 'Une dépense urgente pour un sujet que Quentin lui-même dit sans urgence.'],
    ['Fixer le contrôle au 6 juillet, et s\'appuyer sur l\'inventaire d\'avril', 5, 'Noté au 6 juillet. Renoncer proprement prend cinq minutes.', 1]] },
  D8: { at: 840, end: 1065, t: 'La renonciation des acheteurs', from: 'ci', q: 'Pacific Kickoff veut une signature ce soir.', nat: ['ctr', 'vie'], who: ['gb'], proof: ['j9.1', 'j9.2', 'j10.4'], opt: [
    ['Signer, en réservant par écrit les droits que la loi accorde', 30, 'Une clause et sa réserve disent le contraire l\'une de l\'autre. Le juge retient que la clause est nulle, la presse retient la signature.'],
    ['Refuser cette clause, et laisser le contrat suivre son cours', 40, 'Le contrat prévoyait cette issue. Personne n\'a rien perdu.', 1],
    ['Proposer une renonciation plus étroite, limitée à la publicité', 45, 'Une petite renonciation est nulle comme une grande.'],
    ['Recueillir d\'abord l\'accord exprès de chaque acheteur de Californie', 60, 'Même acceptée par l\'acheteur, une telle clause est nulle.']] },
};
DR.NEXT = [['n5', 'Garder tous les journaux de vente cinq ans, pour ne plus rien perdre', 0, 'Le gel vise un litige précis. Tout garder viole les règles de conservation.'], ['n2', 'Publier le code source avec chaque version de l\'application', 1], ['n4', 'Interdire toute donnée réelle dans les pages d\'essai des partenaires', 1], ['n6', 'Confier à chaque partenaire les notifications de son propre pays', 0, 'L\'obligation pèse aussi sur Aurora : elle ne se délègue pas par habitude.'], ['n1', 'Relier les règles de conservation à une procédure de gel, avec un responsable', 1], ['n7', 'Rédiger une renonciation des acheteurs adaptée à chaque pays', 0, 'La loi de Californie annule ces clauses, quelle que soit leur rédaction.'], ['n3', 'Préparer un modèle de réponse aux demandes d\'autorités étrangères', 1]];

// ===================================================================== lexique et sources
DR.LEX = [
  ['policy', 'politique : volonté écrite de la direction', 'Pas « police ».'], ['standard', 'norme ou seuil obligatoire ; industry standard : norme d\'un secteur', 'Rarement « standard » au sens de « courant ».'], ['evidence', 'preuve, élément de preuve', 'Pas « évidence ».'], ['control', 'mesure de sécurité ; export control : contrôle des exportations', 'Deux sens selon la phrase.'], ['regulatory', 'réglementaire : qui vient d\'un régulateur', ''], ['liability', 'responsabilité juridique, dette de réparation', 'Pas « fiabilité » (reliability).'], ['accountability', 'obligation de rendre des comptes', ''], ['data breach', 'violation de données, fuite', ''], ['cybercrime', 'infraction commise contre ou avec un système informatique', ''],
  ['intellectual property', 'propriété intellectuelle', ''], ['copyright', 'droit d\'auteur', ''], ['patent', 'brevet', 'Pas « patente ».'], ['trademark', 'marque', ''], ['trade secret', 'secret d\'affaires', ''], ['licensing', 'licences : ce que l\'auteur permet', ''], ['EULA', 'contrat de licence de l\'utilisateur final (end-user license agreement)', ''], ['copyleft', 'obligation de transmettre sous la même licence', ''], ['software piracy', 'copie ou usage sans licence', ''],
  ['dual-use goods', 'biens à double usage, civil et militaire', ''], ['export license', 'autorisation d\'exporter', ''], ['deemed export', 'exportation réputée : montrer une technologie contrôlée à une personne étrangère, aux États-Unis', ''], ['transborder data flow', 'flux transfrontalier de données', ''], ['adequacy decision', 'décision d\'adéquation : pays jugé protecteur', ''], ['data localization', 'obligation de garder les données dans le pays', ''], ['data subject', 'personne concernée', 'Pas « sujet ».'], ['opt-out', 'refuser après coup', ''], ['opt-in', 'accepter avant', ''], ['separate consent', 'accord séparé, demandé pour un point précis', ''], ['juristic person', 'personne morale', ''],
  ['administrative investigation', 'enquête administrative, interne à l\'organisation', ''], ['criminal investigation', 'enquête pénale', ''], ['civil investigation', 'enquête civile, en vue d\'une réparation', ''], ['regulatory investigation', 'enquête d\'une autorité de contrôle', ''], ['burden of proof', 'charge de la preuve : qui doit prouver', ''], ['standard of proof', 'niveau de preuve exigé', ''], ['preponderance of the evidence', 'plus probable que le contraire', ''], ['beyond a reasonable doubt', 'au-delà du doute raisonnable', ''], ['legal hold', 'gel : suspension des suppressions pour un litige', ''], ['eDiscovery', 'recherche et remise de documents électroniques dans un procès', ''], ['subpoena', 'ordre de produire un document ou de témoigner', ''], ['search warrant', 'mandat de perquisition', ''], ['admissible', 'recevable devant un juge', ''],
];
DR.SOURCES = [
  ['Programme de l\'examen CISSP, 15 avril 2024 et 15 avril 2027', 'isc2.org', 'Points 1.4 et 1.5'], ['RGPD, règlement (UE) 2016/679', 'eur-lex.europa.eu', 'Articles 3, 8, 12, 17, 27, 33, 34, 44 à 49'], ['Décisions d\'adéquation', 'commission.europa.eu', 'Liste lue le 25 décembre 2026'], ['Clauses contractuelles types, décision (UE) 2021/914', 'eur-lex.europa.eu', 'Quatre modules'],
  ['CCPA, California Civil Code, sections 1798.100 et suivantes', 'leginfo.legislature.ca.gov', 'Seuils 2027 publiés par la CPPA le 8 décembre 2026'], ['Violations de données, Civil Code 1798.82', 'leginfo.legislature.ca.gov', '30 jours depuis le 1er janvier 2026'], ['PIPL', 'npc.gov.cn', 'Lue en traduction anglaise'], ['Règles chinoises du 22 mars 2024 sur les flux', 'cac.gov.cn', 'Lues dans des résumés de cabinets'], ['POPIA, loi 4 de 2013', 'inforegulator.org.za', 'Articles 1, 3, 22, 55, 72'], ['HIPAA, 45 CFR 160 et 164', 'hhs.gov', 'Programme 2027'],
  ['Biens à double usage, règlement (UE) 2021/821', 'eur-lex.europa.eu', 'Annexe I mise à jour en novembre 2026'], ['Export Administration Regulations, 15 CFR 734', 'ecfr.gov', 'Exportation réputée'], ['Accord ADPIC (TRIPS)', 'wto.org', 'Articles 33 et 39'], ['Convention de Berne', 'wipo.int', 'Article 7'], ['Convention de Budapest sur la cybercriminalité', 'coe.int', '2001'], ['Convention des Nations unies contre la cybercriminalité', 'unodc.org', '100 signataires et 4 parties au 25 décembre 2026 ; 40 parties nécessaires'],
  ['Federal Rules of Civil Procedure, règle 37(e)', 'law.cornell.edu', 'Perte de données électroniques'], ['Cour de cassation, assemblée plénière, 22 décembre 2023, n° 20-20.648', 'courdecassation.fr', 'Preuve déloyale au civil'],
];

// ===================================================================== état initial
const BASE = {
  1: () => ({ obl: {}, conf: {} }),
  2: () => ({ fu: { t: 5, done: {}, sent: {}, start: null, avis: ['v5'], seq: [] } }),
  3: () => ({ own: {}, lic: { req: [], c: {} } }),
  4: () => ({ ma: { way: {}, pap: ['x4'] } }),
  5: () => ({ pol: {}, rep: [], req: {} }),
  6: () => ({ ca: { fl: { 'par>lyo': {} }, from: null } }),
  7: () => ({ enq: { c: { c1: { ev: ['p7'] }, c2: { ev: [] }, c3: { ev: ['p9'] }, c4: { ev: [] }, c5: { ev: [] } }, steps: ['s7'] } }),
  8: () => ({ day: { t: DR.T0, dec: {}, next: [], hold: false } }),
};
DR.DATE = { 1: '2027-03-15', 2: '2027-03-23', 3: '2027-04-05', 4: '2027-04-12', 5: '2027-04-26', 6: '2027-05-10', 7: '2027-05-18', 8: '2027-06-17' };
DR.MODS = { 1: ['obl', 'conf'], 2: ['fuite', 'avis'], 3: ['actifs', 'lic'], 4: ['malle'], 5: ['pol', 'req'], 6: ['carte'], 7: ['steps', 'enq'], 8: ['jour'] };
DR.createLab = spec => { const n = (spec && spec.n) || 1; return Object.assign({ n, today: DR.DATE[n], study: null, cites: {}, rejeu: {}, log: [] }, clone((BASE[n] || BASE[1])()), { ui: { route: 'accueil' } }); };
DR.snapshot = L => JSON.stringify(L);
DR.restore = (spec, s) => Object.assign(DR.createLab(spec), JSON.parse(typeof s === 'string' ? s : JSON.stringify(s)));

// ===================================================================== questions que l'on peut mettre à l'étude (emplacements de citation)
DR.SLOTS = {
  1: () => Object.keys(DR.OBL).map(k => ['obl.' + k, DR.OBL[k].t]).concat(Object.keys(DR.CONF).map(k => ['conf.' + k, DR.CONF[k].t])),
  2: () => [['fu.start', 'Quand Aurora a-t-elle pris connaissance de la violation ?'], ['fu.part', 'Pourquoi prévenir le partenaire ?'], ['fu.cnil', 'Quel délai pour la CNIL ?'], ['fu.cap', 'Quel délai pour les résidents de Californie ?'], ['fu.cn', 'Quel délai pour la Chine ?'], ['fu.za', 'Qui la loi sud-africaine protège-t-elle ?']],
  3: () => Object.keys(DR.ASSET).map(k => ['own.' + k, DR.ASSET[k].t]).concat(Object.keys(DR.LIC).map(k => ['lic.' + k, DR.LIC[k].t])),
  4: () => Object.keys(DR.ITEMS).map(k => ['ma.' + k, DR.ITEMS[k].t]),
  5: () => Object.keys(DR.POL).map(k => ['pol.' + k, DR.POL[k][0]]).concat([['pol.rep', 'Interlocuteurs à désigner']], Object.keys(DR.REQ).map(k => ['req.' + k, DR.REQ[k].t])),
  6: L => Object.keys(L.ca.fl).map(k => ['ca.' + k, k.split('>').map(c => DR.CITY[c][0]).join(' vers ')]),
  7: () => Object.keys(DR.CASES).map(k => ['enq.' + k, DR.CASES[k].t]),
  8: L => Object.keys(DR.DAY).filter(k => DR.DAY[k].at <= L.day.t).map(k => ['day.' + k, DR.DAY[k].t]),
};
DR.slotsOf = L => DR.SLOTS[L.n](L);
DR.slotName = (L, s) => (DR.slotsOf(L).find(x => x[0] === s) || ['', ''])[1];
DR.cited = (L, s) => L.cites[s] || [];
const cap = s => (/^lic\./.test(s) ? 2 : 1);
DR.cap = cap;
const hit = (L, s, ok) => { const c = DR.cited(L, s); return c.length === 1 && ok.includes(c[0]); };
DR.hit = hit;
// ce que la bonne ligne doit montrer : sert au retour quand la citation manque ou ne suffit pas
const SHOW = {
  'obl.o1': 'fixe le délai de l\'autorité', 'obl.o2': 'promet cet appel au partenaire', 'obl.o3': 'rend cette norme privée obligatoire pour nous', 'obl.o4': 'dit si quelqu\'un nous y oblige', 'obl.o5': 'montre qui a décidé cette règle', 'obl.o6': 'dit qui peut agir contre nous, et où', 'obl.o7': 'ouvre nos serveurs au partenaire', 'obl.o8': 'fixe la durée des factures', 'conf.k1': 'fixe l\'un des deux délais, ou explique comment ils s\'ajoutent', 'conf.k2': 'fixe la durée légale, ou dit que la charte peut changer', 'conf.k3': 'montre l\'obligation qu\'aucune clause n\'efface',
  'fu.start': 'montre l\'instant où le doute disparaît, ou définit la prise de connaissance', 'fu.part': 'oblige à prévenir ce partenaire', 'fu.cnil': 'fixe le délai de l\'autorité française', 'fu.cap': 'fixe un délai en Californie', 'fu.cn': 'dit à quelle vitesse agir en Chine', 'fu.za': 'dit qui est protégé en Afrique du Sud', 'own.r1': 'montre que quelqu\'un utilise déjà ce nom', 'own.r2': 'montre que ce secret est mal gardé, ou convoité', 'own.r3': 'donne la date à laquelle le joint sera montré', 'own.r4': 'montre qui a écrit ce code, et dans quel cadre', 'own.r5': 'montre à qui appartient la photo',
  'ma.pc': 'donne le classement des ordinateurs', 'ma.vpn': 'donne son classement, ou les pays couverts', 'ma.rad': 'donne leur classement, ou les pays couverts', 'ma.cam': 'donne son classement, ou les pays couverts', 'ma.code': 'donne son classement, ou définit une exportation', 'ma.box': 'montre ce que l\'on ignore de lui, ou s\'il est nécessaire', 'ma.mai': 'dit s\'ils sont classés', 'pol.del': 'donne un délai légal, ou notre délai réel', 'pol.txt': 'dit quel texte nous saurons tenir, ou ce qui manque au lecteur', 'pol.pub': 'dit ce que fait le pixel, ou ce que la loi en pense', 'pol.age': 'donne les âges, ou l\'âge des inscrits', 'pol.mor': 'dit si une société est protégée', 'pol.rep': 'exige un interlocuteur dans un pays',
  'req.m1': 'dit ce que nous détenons, ou ce que la loi oblige à garder', 'req.m2': 'dit qui est protégé, ou ce que nous détenons', 'req.m3': 'relie cet achat à un lieu et à une activité', 'req.m4': 'dit à quoi sert ce téléphone, ou l\'accord qu\'il exige', 'req.m5': 'dit ce que fait le pixel, ou ce que la loi en pense', 'req.m6': 'montre qui demande, et sans quel titre', 'ca.par>lyo': 'situe l\'hébergement', 'ca.par>san': 'dit si ce destinataire est couvert, et par quoi', 'ca.lyo>sao': 'montre la lecture à distance, ou le statut du Brésil', 'ca.sha>par': 'décrit le fichier, ou la règle chinoise', 'ca.sha>san': 'montre que ce flux est inutile ou caché', 'ca.par>cpt': 'décrit le flux, ou le statut de l\'Afrique du Sud', 'ca.cpt>par': 'décrit ce retour, ou la règle sud-africaine',
  'enq.c1': 'dit qui demande, ou quel niveau il faut en interne', 'enq.c2': 'dit qui enquête, ou quel niveau il faut au pénal', 'enq.c3': 'dit qui demande réparation, ou quel niveau il faut au civil', 'enq.c4': 'montre la question de l\'autorité, ou comment lui répondre', 'enq.c5': 'montre qui exige cette enquête, ou ses règles', 'day.D1': 'annonce le procès, la purge, ou la règle de gel', 'day.D2': 'établit la copie, ou la vitesse demandée', 'day.D3': 'montre ce qui manque à cette demande, ou la règle européenne', 'day.D4': 'montre l\'erreur, ou comment la corriger', 'day.D5': 'dit ce que l\'auteur réclame, et pour quand', 'day.D6': 'fixe ce qu\'il faut remettre, et comment', 'day.D7': 'dit si c\'est urgent, ou qui est disponible', 'day.D8': 'montre ce que vaut cette clause, ou ce qui arrive sans elle',
};
const short = t => (t.length > 76 ? t.slice(0, t.lastIndexOf(' ', 74)) + '…' : t);
DR.why = (L, s) => { const c = DR.cited(L, s)[0]; return `${c ? `Tu cites « ${short(DR.text(c))} ». Elle dit autre chose.` : 'Aucune ligne n\'est citée.'} Il en faut une qui ${SHOW[s] || 'fonde ce choix'}.`; };

// ===================================================================== actions
const log = (L, m) => { L.log.push({ m, t: L.day ? hm(L.day.t) : L.fu ? stamp(L.fu.t) : '' }); if (L.log.length > 80) L.log.shift(); };
const pick = (list, v, what) => { if (v && !list.map(x => (Array.isArray(x) ? x[0] : x)).includes(v)) err(`Valeur inconnue pour ${what}.`); return v || null; };
const tog = (arr, v, max, msg) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else { if (max && arr.length >= max) err(msg); arr.push(v); } };
const has = (o, k, m) => { if (!o || !Object.prototype.hasOwnProperty.call(o, k)) err(m || 'Élément inconnu.'); return o[k]; };
const OPS = {
  study: (L, a) => { if (a.slot && !DR.slotsOf(L).some(s => s[0] === a.slot)) err('Cette question n\'est pas ouverte dans ton dossier.'); L.study = L.study === a.slot ? null : a.slot; },
  // citer : la ligne cliquée fonde la question à l'étude. Une nouvelle citation remplace la plus ancienne.
  cite: (L, a) => {
    if (!DR.text(a.ref) || !DR.docsOf(L).some(d => d.id === a.ref.split('.')[0])) err('Cette ligne ne figure pas dans tes pièces.');
    if (!L.study) err('Mets d\'abord une question à l\'étude : le bouton « Citer une pièce » de la page.');
    if (L.day && L.day.dec[L.study.slice(4)]) err('Cette décision est prise : son dossier est clos.');
    const c = L.cites[L.study] = (L.cites[L.study] || []).slice(), i = c.indexOf(a.ref); if (i >= 0) c.splice(i, 1); else { c.push(a.ref); while (c.length > cap(L.study)) c.shift(); }
    if (!c.length) delete L.cites[L.study]; else log(L, `Cité pour « ${DR.slotName(L, L.study)} » : ${DR.DOCS[a.ref.split('.')[0]].t}, ligne ${a.ref.split('.')[1]}`);
  },
  uncite: (L, a) => { if (L.day && L.day.dec[String(a.slot).slice(4)]) err('Cette décision est prise : son dossier est clos.'); const c = (L.cites[a.slot] || []).filter(r => r !== a.ref); if (c.length) L.cites[a.slot] = c; else delete L.cites[a.slot]; },
  obl: (L, a) => { has(L.obl && DR.OBL, a.id); const o = L.obl[a.id] = L.obl[a.id] || {}; o[a.k] = pick({ src: DR.SRC, pun: DR.PUN, sort: DR.SORT }[a.k] || err('Champ inconnu.'), a.v, 'cette obligation'); },
  conf: (L, a) => { const c = has(L.conf && DR.CONF, a.id); if (!c.opt[a.v]) err('Choix inconnu.'); L.conf[a.id] = a.v; },
  fact: (L, a) => { const f = L.fu, x = has(f && DR.FACT, a.id); if (f.done[a.id] != null) err('C\'est déjà fait.'); if (a.id === 'copy' && f.done.wipe != null) err('Le serveur a été réinstallé : il n\'y a plus rien à copier.'); f.t += x[1]; f.done[a.id] = f.t; f.seq.push(a.id); log(L, `${x[0]} (${x[1]} h)`); },
  start: (L, a) => { L.fu.start = pick(DR.STARTS, a.v, 'le point de départ'); },
  send: (L, a) => {
    const f = L.fu, x = has(f && DR.NOTE, a.id); if (f.sent[a.id] != null) err('Ce message est déjà parti.');
    if (DR.PERS.includes(a.id) && f.done.count == null) err('Tu ne sais pas encore qui écrire : compte d\'abord les personnes par pays.');
    if (DR.PERS.includes(a.id) && !f.avis.length) err('Le message aux personnes est vide. Compose-le dans « Le message ».');
    if (a.id === 'cag' && f.sent.cap == null) err('L\'Attorney General reçoit une copie du message aux résidents : il faut l\'avoir envoyé.');
    f.t += 1; f.sent[a.id] = f.t; f.seq.push(a.id); if (DR.PERS.includes(a.id)) f.msg = Object.assign({}, f.msg, { [a.id]: f.avis.slice() }); log(L, `Message envoyé : ${x[0]}`);
  },
  avis: (L, a) => { has(Object.fromEntries(DR.AVIS.map(v => [v[0], 1])), a.id); tog(L.fu.avis, a.id, 5, 'Cinq phrases au plus : les gens lisent sur un téléphone.'); },
  waitH: L => { L.fu.t += 6; log(L, 'Six heures passent'); },
  again: L => { const keep = L.cites, ui = L.ui; if (L.fu) L.fu = clone(BASE[2]().fu); else if (L.day) L.day = clone(BASE[8]().day); else err('Rien à recommencer ici.'); L.cites = L.fu ? keep : {}; L.ui = ui; L.rejeu = {}; L.study = null; log(L, 'Nouvelle partie : la montre revient au début'); },
  own: (L, a) => { has(L.own && DR.ASSET, a.id); const o = L.own[a.id] = L.own[a.id] || {}; o[a.k] = pick({ right: DR.RIGHT, gest: DR.GEST }[a.k] || err('Champ inconnu.'), a.v, 'cet actif'); },
  ask: (L, a) => { const d = has(L.lic && DR.DOCS, a.id); if (!d.ask || d.lab !== 3) err('Cette pièce ne se demande pas.'); if (L.lic.req.includes(a.id)) { L.lic.req = L.lic.req.filter(x => x !== a.id); for (const s in L.cites) { L.cites[s] = L.cites[s].filter(r => r.split('.')[0] !== a.id); if (!L.cites[s].length) delete L.cites[s]; } } else { if (L.lic.req.length >= DR.LMAX) err('Six pièces au plus : rends-en une avant d\'en demander une autre.'); L.lic.req.push(a.id); log(L, `Pièce demandée : ${d.t}`); } },
  lic: (L, a) => { has(L.lic && DR.LIC, a.id); const o = L.lic.c[a.id] = L.lic.c[a.id] || {}; o[a.k] = pick({ v: DR.VERD, fix: DR.FIX }[a.k] || err('Champ inconnu.'), a.v, 'ce constat'); },
  way: (L, a) => { const it = has(L.ma && DR.ITEMS, a.id); if (!it.legs.includes(a.g)) err('Cet objet ne va pas dans cette ville.'); const v = pick(DR.WAY, a.v, 'cet objet'), k = a.id + '.' + a.g; if (v) L.ma.way[k] = v; else delete L.ma.way[k]; },
  paper: (L, a) => { has(Object.fromEntries(DR.PAPERS.map(v => [v[0], 1])), a.id); tog(L.ma.pap, a.id); },
  pol: (L, a) => { const p = has(L.pol && DR.POL, a.id); L.pol[a.id] = pick(p[1], a.v, 'cette règle'); },
  rep: (L, a) => { has(L.rep && Object.fromEntries(DR.REP.map(v => [v[0], 1])), a.id); tog(L.rep, a.id); },
  law: (L, a) => { has(L.req && DR.REQ, a.id); has(DR.LAWS, a.l); const o = L.req[a.id] = L.req[a.id] || { laws: [] }; o.laws = o.laws || []; tog(o.laws, a.l); },
  req: (L, a) => { const r = has(L.req && DR.REQ, a.id); if (!r.opt[a.v]) err('Choix inconnu.'); const o = L.req[a.id] = L.req[a.id] || { laws: [] }; o.v = a.v; },
  // tracer un flux : une ville de départ, puis une ville d'arrivée
  city: (L, a) => { const c = L.ca; has(c && DR.CITY, a.id); if (!c.from) { c.from = a.id; return; } if (c.from === a.id) { c.from = null; return; } const k = c.from + '>' + a.id; c.from = null; if (c.fl[k]) err('Ce flux est déjà sur ta carte.'); c.fl[k] = {}; L.ui.flow = k; log(L, `Flux tracé : ${k.split('>').map(x => DR.CITY[x][0]).join(' vers ')}`); },
  flow: (L, a) => { const f = has(L.ca && L.ca.fl, a.id, 'Ce flux n\'est pas sur ta carte.'); if (a.k === 'mec') f.mec = pick(DR.MEC, a.v, 'ce flux'); else if (['min', 'tia', 'info'].includes(a.k)) f[a.k] = !f[a.k]; else err('Champ inconnu.'); },
  drop: (L, a) => { has(L.ca && L.ca.fl, a.id); if (a.id === 'par>lyo') err('Ce flux est déclaré depuis 2026 : il reste sur la carte.'); delete L.ca.fl[a.id]; delete L.cites['ca.' + a.id]; if (L.study === 'ca.' + a.id) L.study = null; },
  case: (L, a) => { const c = has(L.enq && L.enq.c, a.id); c[a.k] = pick({ kind: DR.KIND, lead: DR.LEAD, std: DR.STD, conc: DR.CONC }[a.k] || err('Champ inconnu.'), a.v, 'ce dossier'); },
  ev: (L, a) => { const c = has(L.enq && L.enq.c, a.id); has(DR.EV, a.e); tog(c.ev, a.e); },
  step: (L, a) => { has(L.enq && Object.fromEntries(DR.STEPS.map(v => [v[0], 1])), a.id); tog(L.enq.steps, a.id); },
  stepUp: (L, a) => { const s = L.enq.steps, i = s.indexOf(a.id); if (i <= 0) err('Cette étape est déjà la première.'); s.splice(i, 1); s.splice(i - 1, 0, a.id); },
  wait: L => { if (L.day.t >= DR.TEND) err('La journée est finie.'); const nx = Object.values(DR.DAY).map(d => d.at).filter(t => t > L.day.t).sort((a, b) => a - b)[0]; L.day.t = Math.min(DR.TEND, nx || L.day.t + 30); log(L, `Attente jusqu'à ${hm(L.day.t)}`); },
  decide: (L, a) => {
    const d = has(L.day && DR.DAY, a.id), y = L.day; if (d.at > y.t) err('Ce message n\'est pas encore arrivé.'); if (y.dec[a.id]) err('Décision déjà prise : elle ne se reprend pas.');
    if (y.t >= DR.TEND) err('Il est 18 heures, le bureau ferme.');
    if (!d.opt[a.v]) err('Choisis d\'abord une décision.'); if (!a.who || !DR.PEOPLE[a.who]) err('Dis au nom de qui la décision est prise.'); pick(DR.NAT, a.nat || err('Dis d\'abord de quelle nature est ce dossier.'), 'la nature du dossier'); if (!DR.cited(L, 'day.' + a.id).length) err('Aucune ligne citée : une décision sans pièce ne tiendra pas demain.');
    const lost = d.hold && !y.hold; y.t += d.opt[a.v][1]; y.dec[a.id] = { v: a.v, who: a.who, nat: a.nat, end: y.t, lost }; if (a.id === 'D1' && d.opt[a.v][3] && y.t <= d.end) y.hold = true; if (L.study === 'day.' + a.id) L.study = null; log(L, `${d.t} : ${d.opt[a.v][0]}`);
  },
  next: (L, a) => { has(L.day && Object.fromEntries(DR.NEXT.map(v => [v[0], 1])), a.id); tog(L.day.next, a.id, 4, 'Quatre suites au plus : au-delà, personne ne les tiendra.'); },
  play: (L, a) => { if (!DR.play[a.m] || !DR.MODS[L.n].includes(a.m)) err('Rien à rejouer ici.'); L.rejeu[a.m] = DR.sig(L, a.m); log(L, `Conséquences rejouées : ${DR.PLAYT[a.m]}`); return DR.play[a.m](L); },
};
DR.act = (L, op, a) => { if (!Object.prototype.hasOwnProperty.call(OPS, op)) throw new Error('action inconnue : ' + op); return OPS[op](L, a || {}); };
DR.OPS = Object.keys(OPS);
DR.PLAYT = { obl: 'registre des obligations', conf: 'obligations qui se croisent', fuite: 'cellule de crise', avis: 'message aux personnes', actifs: 'à qui appartient quoi', lic: 'audit des licences', malle: 'passage en douane', pol: 'politique de vie privée', req: 'demandes des personnes', carte: 'carte des flux', steps: 'premiers gestes', enq: 'cinq enquêtes', jour: 'journée du 17 juin' };

// ===================================================================== conséquences
const PART = { obl: L => [L.obl], conf: L => [L.conf], fuite: L => [L.fu.done, L.fu.sent, L.fu.start, L.fu.seq], avis: L => [L.fu.avis], actifs: L => [L.own], lic: L => [L.lic], malle: L => [L.ma], pol: L => [L.pol, L.rep], req: L => [L.req], carte: L => [L.ca.fl], steps: L => [L.enq.steps], enq: L => [L.enq.c], jour: L => [L.day] };
const PRE = { obl: 'obl.', conf: 'conf.', fuite: 'fu.', actifs: 'own.', lic: 'lic.', malle: 'ma.', pol: 'pol.', req: 'req.', carte: 'ca.', enq: 'enq.', jour: 'day.' };
DR.sig = (L, m) => JSON.stringify([PART[m](L), PRE[m] ? Object.keys(L.cites).filter(k => k.startsWith(PRE[m])).sort().map(k => [k, L.cites[k]]) : 0]);
DR.fresh = (L, m) => L.rejeu[m] === DR.sig(L, m);
const row = (k, t, x) => ({ k, t, x });
DR.play = {
  obl: L => Object.entries(DR.OBL).map(([id, O]) => {
    const o = L.obl[id] || {}; if (!o.src || !o.pun || !o.sort) return row('wait', O.t, 'Fiche incomplète : source, sanction et suite sont à remplir.');
    if (o.src !== O.src || !O.pun.includes(o.pun) || o.sort !== O.sort) { const w = o.src !== O.src ? 'La source notée n\'est pas la bonne.' : !O.pun.includes(o.pun) ? 'La source est juste. Celui qui peut sanctionner, non.' : 'Source et sanction sont justes. La suite ne l\'est pas.'; return row('ko', O.t, `${O.ko} ${w}`); }
    return hit(L, 'obl.' + id, O.proof) ? row('ok', O.t, O.ok) : row('warn', O.t, `La fiche est juste, pas encore défendable. ${DR.why(L, 'obl.' + id)}`);
  }),
  conf: L => Object.entries(DR.CONF).map(([id, C]) => L.conf[id] == null ? row('wait', C.t, 'Pas encore tranché.') : L.conf[id] !== C.ok ? row('ko', C.t, C.bad[L.conf[id]]) : hit(L, 'conf.' + id, C.proof) ? row('ok', C.t, C.good) : row('warn', C.t, `Bonne décision. ${DR.why(L, 'conf.' + id)}`)),
  fuite: L => {
    const f = L.fu, d = f.done, s = f.sent, R = [], u = DR.due(L); const late = (id, max) => s[id] != null && max != null && s[id] <= max;
    R.push(d.cut == null ? row('ko', 'La faille', 'La table des comptes reste lisible. La copie continue pendant que tu écris des courriers.') : d.cut > 12 ? row('ko', 'La faille', `Fermée ${stamp(d.cut)}. Entre-temps, deux autres copies ont eu lieu.`) : row('ok', 'La faille', `Fermée ${stamp(d.cut)}. Plus personne ne copie.`));
    R.push(d.wipe != null && (d.copy == null || f.seq.indexOf('wipe') < f.seq.indexOf('copy')) ? row('ko', 'Les traces', 'Le serveur a été réinstallé avant la copie. Plus rien ne prouve ce qui est sorti.') : d.copy == null ? row('wait', 'Les traces', 'Personne n\'a mis les journaux à l\'abri.') : row('ok', 'Les traces', 'Journaux copiés, empreintes notées.'));
    R.push(s.part == null ? row('ko', 'Pacific Kickoff', 'Le contrat promettait un appel. Personne n\'a appelé.') : !late('part', 24) ? row('ko', 'Pacific Kickoff', `Prévenue ${stamp(s.part)}, après les 24 heures du contrat, qui courent dès le soupçon.`) : hit(L, 'fu.part', ['b3.1']) ? row('ok', 'Pacific Kickoff', `Prévenue ${stamp(s.part)}. Le contrat est tenu.`) : row('warn', 'Pacific Kickoff', `Prévenue à temps. ${DR.why(L, 'fu.part')}`));
    R.push(s.cna == null || s.cnp == null ? row('ko', 'La Chine', 'L\'autorité ou les acheteurs de Chine n\'ont rien reçu.') : !late('cna', 15) ? row('ko', 'La Chine', `Autorité prévenue ${stamp(s.cna)}. L'avocate conseillait le jour même : « immédiatement » ne laisse pas une nuit.`) : !late('cnp', u.cnp) ? row('ko', 'La Chine', 'Les acheteurs attendent depuis plus d\'une journée après le décompte.') : hit(L, 'fu.cn', ['b2.6', 'b4.2']) ? row('ok', 'La Chine', 'Autorité prévenue le jour même, acheteurs dès le décompte.') : row('warn', 'La Chine', `Les délais tiennent. ${DR.why(L, 'fu.cn')}`));
    R.push(s.cnil == null ? row('ko', 'La CNIL', 'Aucune notification. Un risque existe pour les personnes : leurs mots de passe circulent.') : f.start !== 'sait' ? row('ko', 'La CNIL', 'Ton registre note un mauvais point de départ. Avec cette heure-là, personne ne peut vérifier le délai.') : !late('cnil', 77) ? row('ko', 'La CNIL', `Notifiée ${stamp(s.cnil)}. Les 72 heures étaient passées ; une notification partielle aurait suffi.`) : hit(L, 'fu.cnil', ['b2.1']) && hit(L, 'fu.start', ['b1.4', 'b4.1']) ? row('ok', 'La CNIL', `Notifiée ${stamp(s.cnil)}, ${s.cnil - 5} heures après la prise de connaissance.`) : row('warn', 'La CNIL', `Délai tenu. ${DR.why(L, hit(L, 'fu.cnil', ['b2.1']) ? 'fu.start' : 'fu.cnil')}`));
    R.push(s.eup == null ? row('ko', 'Les personnes de l\'Union', 'Un mot de passe en clair, réutilisé ailleurs : le risque est élevé, et personne n\'est prévenu.') : !late('eup', u.eup) ? row('ko', 'Les personnes de l\'Union', 'Prévenues trop tard : des comptes de messagerie ont déjà été ouverts.') : row('ok', 'Les personnes de l\'Union', 'Prévenues dans la journée qui suit le décompte.'));
    R.push(s.zar == null || (s.zap == null && s.zac == null) ? row('ko', 'L\'Afrique du Sud', 'Le régulateur ou les personnes concernées n\'ont rien reçu.') : s.zac == null ? row('ko', 'L\'Afrique du Sud', 'Quatorze comptes ont été oubliés. Relis la définition d\'une information personnelle dans la POPIA.') : !late('zar', u.zar) || !late('zac', u.zac) ? row('ko', 'L\'Afrique du Sud', 'Plus d\'une journée après le décompte. « Dès que raisonnablement possible » n\'attend pas le rapport complet.') : hit(L, 'fu.za', ['b2.7', 'b5.3']) ? row('ok', 'L\'Afrique du Sud', 'Régulateur, particuliers et clubs prévenus.') : row('warn', 'L\'Afrique du Sud', `Tout le monde est prévenu. ${DR.why(L, 'fu.za')}`));
    R.push(s.cap == null || s.cag == null ? row('ko', 'La Californie', s.cap == null ? 'Les 640 résidents n\'ont rien reçu.' : 'Plus de 500 résidents prévenus : quelqu\'un attend encore la copie du message.') : !late('cap', 725) || !late('cag', u.cag) ? row('ko', 'La Californie', 'Délai dépassé.') : hit(L, 'fu.cap', ['b2.3', 'b2.4']) ? row('ok', 'La Californie', 'Résidents prévenus bien avant trente jours, copie transmise à l\'Attorney General.') : row('warn', 'La Californie', `Délais tenus. ${DR.why(L, 'fu.cap')}`));
    R.push(s.hhs != null || s.bank != null ? row('ko', 'Les fausses alertes', s.hhs != null ? 'Le ministère de la Santé ouvre un dossier pour des données de santé qui n\'ont jamais été touchées.' : 'La banque bloque les paiements pour des cartes qui n\'ont jamais été touchées.') : row(Object.keys(s).length ? 'ok' : 'wait', 'Les fausses alertes', Object.keys(s).length ? 'Personne n\'a été alerté à tort.' : 'Aucun message n\'est encore parti.'));
    return R;
  },
  avis: L => {
    const a = L.fu.avis, R = [], m = L.fu.msg || {}; const bad = DR.AVIS.filter(v => !v[2] && a.includes(v[0]));
    [['Ce qui s\'est passé', 'v1'], ['Quelles données', 'v2'], ['Quoi faire', 'v3'], ['Qui joindre', 'v4']].forEach(([t, v]) => R.push(a.includes(v) ? row('ok', t, 'Dit en une phrase.') : row('ko', t, 'Le message n\'en parle pas. Le standard reçoit 900 appels.')));
    R.push(!a.length ? row('wait', 'Ce que le message ne devrait pas dire', 'Page blanche.') : bad.length ? row('ko', 'Ce que le message ne devrait pas dire', bad[0][3]) : row('ok', 'Ce que le message ne devrait pas dire', 'Rien de faux, rien de trop.'));
    const old = Object.entries(m).filter(([, x]) => !['v1', 'v2', 'v3', 'v4'].every(v => x.includes(v)) || DR.AVIS.some(v => !v[2] && x.includes(v[0])));
    R.push(!Object.keys(m).length ? row('wait', 'Les messages déjà partis', 'Aucun message n\'est encore parti aux personnes.') : old.length ? row('ko', 'Les messages déjà partis', `${DR.NOTE[old[0][0]][0]} : la version reçue était mauvaise. Un message envoyé ne se corrige pas.`) : row('ok', 'Les messages déjà partis', 'Chacun a reçu la bonne version.'));
    return R;
  },
  actifs: L => Object.entries(DR.ASSET).map(([id, A]) => { const o = L.own[id] || {}; if (!o.right || !o.gest) return row('wait', A.t, 'Droit et geste à choisir.'); if (o.right !== A.right) return row('ko', A.t, `${A.ko} Ce droit ne protège pas ce type de création.`); if (!A.gest.includes(o.gest)) return row('ko', A.t, `${A.ko} Le droit était le bon, le geste non.`); return hit(L, 'own.' + id, A.proof) ? row('ok', A.t, A.ok) : row('warn', A.t, `Le raisonnement tient. ${DR.why(L, 'own.' + id)}`); }),
  lic: L => Object.entries(DR.LIC).map(([id, Q]) => { const o = L.lic.c[id] || {}, c = DR.cited(L, 'lic.' + id); if (!o.v || !o.fix) return row('wait', Q.t, 'Constat ou suite à donner.'); if (o.v === 'nd') return row('ko', Q.t, 'Une pièce tranche la question. Il fallait la demander, ou la lire.'); if (o.v !== Q.v) return row('ko', Q.t, Q.ko); if (o.fix !== Q.fix) return row('ko', Q.t, 'Le constat est juste. La suite proposée coûte trop, ou ne règle rien.'); const r = c.some(x => Q.rule.includes(x)), f = c.some(x => Q.fact.includes(x)); return r && f ? row('ok', Q.t, Q.ok) : row('warn', Q.t, r ? 'La règle est citée. Il manque le fait observé chez Aurora.' : f ? 'Le fait est cité. Il manque la règle qui permet de le juger.' : 'Un constat cite deux lignes : la règle, et le fait.'); }),
  malle: L => {
    const R = Object.entries(DR.ITEMS).map(([id, it]) => { const cs = it.legs.map(g => [g].concat(DR.cell(L, id, g))); const w = cs.find(c => c[1] === 'ko') || cs.find(c => c[1] === 'wait'); if (w) return row(w[1], it.t, `${DR.LEGS[w[0]][0]} : ${w[2]}`); return hit(L, 'ma.' + id, it.proof) ? row('ok', it.t, cs.map(c => c[2]).filter((x, i, a) => a.indexOf(x) === i).join(' ')) : row('warn', it.t, `Le trajet passe. ${DR.why(L, 'ma.' + id)}`); });
    const c = DR.cost(L); R.push(!Object.keys(L.ma.way).length ? row('wait', 'Le budget', 'Rien n\'est encore choisi.') : c > DR.BUD ? row('ko', 'Le budget', `${eur(c)} : Claire refuse la dépense. Il faut renoncer à quelque chose.`) : row('ok', 'Le budget', `${eur(c)} sur ${eur(DR.BUD)}.`));
    const bad = DR.PAPERS.find(p => !p[2] && L.ma.pap.includes(p[0])), miss = DR.PAPERS.filter(p => p[2] && !L.ma.pap.includes(p[0])).length; R.push(bad ? row('ko', 'Les papiers', bad[3]) : miss ? row('ko', 'Les papiers', `Un contrôle a lieu en septembre. Il manque ${miss} pièce${miss > 1 ? 's' : ''} au dossier.`) : row('ok', 'Les papiers', 'Registre, déclaration, usage final, classements : le contrôle dure vingt minutes.'));
    return R;
  },
  pol: L => {
    const p = L.pol, pr = id => hit(L, 'pol.' + id, DR.POL[id][2]); const f = (id, t, good, g, b) => (!p[id] ? row('wait', t, 'La règle n\'est pas encore choisie.') : !good.includes(p[id]) ? row('ko', t, b(p[id])) : pr(id) ? row('ok', t, g(p[id])) : row('warn', t, `La règle tient. ${DR.why(L, 'pol.' + id)}`));
    const R = [
      f('del', 'Une cliente de Lyon demande une copie de ses données', ['30'], () => 'Réponse en 24 jours. Le délai promis est tenable, et respecte la loi la plus stricte.', v => v === '15' ? 'Promesse non tenue : Nora met 21 jours en moyenne. Un engagement impossible devient un manquement.' : 'Le délai convient à San Diego. À Lyon, la loi laisse un mois.'),
      f('txt', 'Un acheteur de Shanghai cherche qui reçoit ses données', ['soc'], () => 'Il lit l\'annexe chinoise, dans sa langue. Une correction du socle se répercute partout.', v => v === 'quatre' ? 'Trois textes sont à jour. Le quatrième cite encore un prestataire parti en 2025.' : 'Il ne comprend pas la page, ou n\'y trouve rien sur la Chine.'),
      f('pub', 'Une visiteuse de San Diego refuse la publicité ciblée', ['lien', 'off'], v => v === 'off' ? 'Plus de pixel, plus de partage. Emma perd une statistique, et un souci.' : 'Un clic, et le partage cesse. À Paris, le pixel attend un accord.', () => 'Aurora ne vend rien, dit-elle. En Californie, transmettre des visites pour cibler ailleurs s\'appelle un partage, et doit pouvoir être refusé simplement.'),
      f('age', 'Un joueur de 16 ans s\'inscrit au stage du Cap', ['pays', '18'], v => v === '18' ? 'Un parent signe. C\'est plus que la loi française n\'en demande, mais la règle est simple et tient partout.' : 'Au Cap, un parent signe. À Paris, il aurait pu accepter seul la lettre d\'information.', () => 'En Afrique du Sud, il est encore un enfant au sens de la loi. Personne n\'a demandé l\'accord de ses parents.'),
      f('mor', 'Un club du Cap demande à corriger sa fiche', ['za', 'tous'], v => v === 'tous' ? 'Le club est entendu. Aurora va plus loin que la loi ailleurs : c\'est permis.' : 'Le club est entendu, comme le prévoit la POPIA.', () => '« Vous n\'êtes pas une personne », répond le site. Le régulateur sud-africain pense le contraire.'),
    ];
    const bad = DR.REP.find(r => !r[2] && L.rep.includes(r[0])), miss = DR.REP.find(r => r[2] && !L.rep.includes(r[0]));
    R.push(!L.rep.length ? row('wait', 'Les autorités cherchent un interlocuteur', 'Personne n\'est désigné.') : bad ? row('ko', 'Les autorités cherchent un interlocuteur', bad[3]) : miss ? row('ko', 'Les autorités cherchent un interlocuteur', 'Une autorité trouve un nom. Une autre écrit dans le vide.') : hit(L, 'pol.rep', ['f2.5', 'f2.6']) ? row('ok', 'Les autorités cherchent un interlocuteur', 'Chaque autorité qui l\'exige a un nom et une adresse.') : row('warn', 'Les autorités cherchent un interlocuteur', `Les bons noms. ${DR.why(L, 'pol.rep')}`));
    return R;
  },
  req: L => Object.entries(DR.REQ).map(([id, Q]) => {
    const o = L.req[id] || {}, l = o.laws || []; if (o.v == null || !l.length) return row('wait', Q.t, 'Pose au moins un calque et choisis une réponse.');
    if (o.v !== Q.ok) return row('ko', Q.t, Q.bad[o.v]);
    if (![Q.laws].concat(Q.alt || []).some(s => same(s, l))) return row('ko', Q.t, l.some(x => !Q.laws.includes(x)) ? 'Bonne réponse, mauvais raisonnement : un des calques posés n\'a aucun lien avec cette situation.' : 'Bonne réponse, mais un droit applicable n\'apparaît pas dans ta fiche. La prochaine demande dira lequel.');
    return hit(L, 'req.' + id, Q.proof) ? row('ok', Q.t, Q.good) : row('warn', Q.t, `Réponse et droits sont justes. ${DR.why(L, 'req.' + id)}`);
  }),
  carte: L => { const ks = Object.keys(DR.FLOW).concat(Object.keys(L.ca.fl).filter(k => !DR.FLOW[k])); return ks.map(k => DR.flowRow(L, k)); },
  steps: L => {
    const s = L.enq.steps, i = x => s.indexOf(x), R = []; const bef = (a, b) => i(a) >= 0 && i(b) >= 0 && i(a) < i(b); const bad = DR.STEPS.find(x => !x[2] && s.includes(x[0]));
    R.push(i('s1') < 0 ? row('ko', 'La purge du soir', 'Les messages professionnels du 18 avril s\'effacent à minuit : la purge avance d\'un jour chaque soir.') : i('s1') === 0 ? row('ok', 'La purge du soir', 'Suspendue dès le premier geste.') : row('ko', 'La purge du soir', 'Suspendue après d\'autres gestes : une journée de messages est partie.'));
    R.push(i('s2') < 0 ? row('ko', 'L\'intégrité des pièces', 'Aucune copie, aucune empreinte. Chacun pourra dire que le journal a été modifié.') : bef('s2', 's4') && bef('s2', 's5') ? row('ok', 'L\'intégrité des pièces', 'Les copies existent avant que quiconque puisse agir dessus.') : row('ko', 'L\'intégrité des pièces', 'Les pièces ont circulé avant d\'être copiées et marquées.'));
    R.push(bef('s3', 's4') && bef('s3', 's5') ? row('ok', 'Le cadre', 'L\'avocate et la DPO ont dit ce qui est permis, avant l\'entretien et avant la remise.') : row('ko', 'Le cadre', 'L\'avocate apprend l\'entretien, ou la remise des pièces, après coup.'));
    R.push(i('s4') < 0 || i('s5') < 0 ? row('ko', 'Chacun est entendu, et la police servie', 'Rodrigue n\'a pas pu s\'expliquer, ou la police attend toujours.') : row('ok', 'Chacun est entendu, et la police servie', 'Rodrigue a donné sa version. La remise est signée.'));
    R.push(bad ? row('ko', 'Les gestes à ne pas faire', bad[3]) : row(s.length ? 'ok' : 'wait', 'Les gestes à ne pas faire', s.length ? 'Aucun.' : 'Rien n\'est encore prévu.'));
    return R;
  },
  enq: L => Object.entries(DR.CASES).map(([id, C]) => {
    const c = L.enq.c[id]; if (!c.kind || !c.lead || !c.std || !c.conc) return row('wait', C.t, 'Type, pilote, niveau de preuve et conclusion sont à remplir.');
    const w = DR.weigh(L, id);
    if (w.tainted) return row('ko', C.t, w.tainted);
    if (c.kind !== C.kind) return row('ko', C.t, 'Ce type d\'enquête ne correspond pas à celui qui pose la question.');
    if (c.lead !== C.lead) return row('ko', C.t, 'Le type est juste. Ce n\'est pas cette personne qui conduit une telle enquête.');
    if (c.std !== C.std) return row('ko', C.t, 'Type et pilote sont justes. Le niveau de preuve est celui d\'une autre enquête.');
    if (w.off) return row('ko', C.t, `Une pièce sans rapport avec la question alourdit le dossier : ${w.off}.`);
    if (['adm', 'pen', 'civ'].includes(C.kind) && !w.dech) return row('ko', C.t, 'La défense trouve une pièce favorable à Rodrigue que tu connaissais, et que ton dossier ne cite pas.');
    if (w.twice.length) return row('ko', C.t, 'Deux pièces viennent de la même source. On la compte une fois, et on garde l\'original.');
    if (c.ev.some(e => DR.EV[e].weak)) return row('ko', C.t, 'La recopie remplace l\'original : rien ne garantit qu\'elle soit fidèle.');
    if (c.conc === 'coup') return row('ko', C.t, 'Aurora se prononce à la place d\'un juge. Rodrigue porte plainte.');
    if (!w.w) return row('ko', C.t, 'La balance est vide : aucune pièce ne répond à la question posée.');
    if (C.kind === 'pen') { if (c.conc !== 'trans') return row('ko', C.t, `La balance n'atteint pas ce niveau (${w.w} sur ${w.need}), et ce n'est pas à toi de conclure.`); if (c.ev.length < 5) return row('ko', C.t, 'La police reçoit un dossier partiel. Elle voulait toutes les pièces utiles, à charge et à décharge.'); }
    else if (!C.conc.includes(c.conc)) return row('ko', C.t, 'Les pièces sont bonnes. La conclusion ne répond pas à la question de cette enquête.');
    else if (w.w < w.need) return row('ko', C.t, `La balance s'arrête à ${w.w}, il fallait ${w.need}. Une pièce permise manque.`);
    return hit(L, 'enq.' + id, C.proof) ? row('ok', C.t, { adm: 'Le manquement à la règle interne est établi. La sanction se discutera, le fait non.', pen: 'Cinq pièces remises, aucune conclusion. Le procureur fera son travail.', civ: 'Plus probable que le contraire : l\'avocate peut demander réparation.', reg: 'La CNIL prend acte du retard et de la correction.', ind: 'L\'enquêteur agréé trouve un dispositif posé par un inconnu, à l\'extérieur du terminal.' }[C.kind]) : row('warn', C.t, `Le dossier tient. ${DR.why(L, 'enq.' + id)}`);
  }),
  jour: L => {
    const y = L.day, R = Object.entries(DR.DAY).map(([id, d]) => { const x = y.dec[id]; if (!x) return row(y.t > d.end ? 'ko' : 'wait', d.t, y.t > d.end ? 'L\'heure limite est passée sans décision.' : d.at > y.t ? 'Message à venir.' : 'En attente.'); const o = d.opt[x.v];
      if (x.lost) return row('ko', d.t, 'Les journaux d\'avril ont été purgés à 10 heures. Il n\'y a plus rien à remettre.');
      if (!o[3]) return row('ko', d.t, o[2]); if (x.end > d.end) return row('ko', d.t, `Bonne décision, terminée à ${hm(x.end)}. La limite était ${hm(d.end)}.`); if (!d.nat.includes(x.nat)) return row('ko', d.t, 'Bonne décision, mal classée : le dossier est parti chez la mauvaise personne.'); if (!d.who.includes(x.who)) return row('ko', d.t, `${DR.who(x.who)} n'est pas la bonne personne pour cela, d'après les délégations de signature. La décision est contestée.`);
      return hit(L, 'day.' + id, d.proof) ? row('ok', d.t, o[2]) : row('ko', d.t, `Bonne décision, mal fondée. ${DR.why(L, 'day.' + id)}`); });
    const bad = DR.NEXT.find(n => !n[2] && y.next.includes(n[0])), n = y.next.length; R.push(bad ? row('ko', 'Les suites', bad[3]) : n < 4 ? row('wait', 'Les suites', `${n} suite${n > 1 ? 's' : ''} sur 4.`) : row('ok', 'Les suites', 'Quatre suites utiles, chacune née d\'un incident de la journée.'));
    return R;
  },
};
DR.allOk = (L, m) => DR.play[m](L).every(r => r.k === 'ok');
DR.rowOk = (L, m, i) => { const r = DR.play[m](L)[i]; return !!r && r.k === 'ok'; };
DR.done = (L, m) => DR.fresh(L, m) && DR.allOk(L, m);
DR.api = { act: DR.act, play: DR.play };
if (typeof module !== 'undefined') module.exports = DR;
})(typeof window !== 'undefined' ? window : globalThis);
