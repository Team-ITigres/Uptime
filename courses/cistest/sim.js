/* Uptime — cours CISSP « Tester les contrôles et rendre un rapport utile » : modèle métier, sans DOM.
   Un seul état L par mission. Le terminal (engine.js) et le « Carnet d'essais » (console.js) lisent et modifient le même.
   Tout est fictif : machines, éditeur Portello, cabinet Trame Sûreté. Programme CISSP 2024, points 6.2 et 6.4. */
(function (G) {
'use strict';
const X = G.CTEST = {};
const clone = X.clone = x => JSON.parse(JSON.stringify(x));
const need = X.need = (ok, why) => { if (!ok) throw new Error(why); };
const rng = seed => () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
const p2 = n => String(n).padStart(2, '0');
const sum = a => a.reduce((x, y) => x + y, 0);

// ------------------------------------------------------------------ temps (heure de Paris, sans fuseau à gérer)
X.T = (y, m, d, h = 0, mi = 0, s = 0) => Date.UTC(y, m - 1, d, h, mi, s);
X.iso = t => new Date(t).toISOString().slice(0, 19);
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
X.jour = t => { const d = new Date(t); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
X.heure = t => X.iso(t).slice(11, 16);

// ------------------------------------------------------------------ empreinte SHA-256 (sceau des preuves)
X.sha = str => {
  const b = unescape(encodeURIComponent(str)), K = [], H = []; let n = 2;
  const frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
  while (K.length < 64) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (H.length < 8) H.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))); } n++; }
  const l = b.length, N = ((l + 8) >> 6) + 1, M = new Array(N * 16).fill(0);
  for (let i = 0; i < l; i++) M[i >> 2] |= b.charCodeAt(i) << (24 - i % 4 * 8);
  M[l >> 2] |= 0x80 << (24 - l % 4 * 8); M[N * 16 - 1] = l * 8;
  const rot = (x, r) => (x >>> r) | (x << (32 - r));
  for (let i = 0; i < M.length; i += 16) {
    const w = []; let [a, c, d, e, f, g, h, k] = [H[0], H[1], H[2], H[3], H[4], H[5], H[6], H[7]];
    for (let j = 0; j < 64; j++) {
      w[j] = j < 16 ? M[i + j] : (w[j - 16] + (rot(w[j - 15], 7) ^ rot(w[j - 15], 18) ^ (w[j - 15] >>> 3)) + w[j - 7] + (rot(w[j - 2], 17) ^ rot(w[j - 2], 19) ^ (w[j - 2] >>> 10))) | 0;
      const t1 = (k + (rot(f, 6) ^ rot(f, 11) ^ rot(f, 25)) + ((f & g) ^ (~f & h)) + K[j] + w[j]) | 0, t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0;
      k = h; h = g; g = f; f = (e + t1) | 0; e = d; d = c; c = a; a = (t1 + t2) | 0;
    }
    [a, c, d, e, f, g, h, k].forEach((v, j) => { H[j] = (H[j] + v) | 0; });
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
};

// ------------------------------------------------------------------ personnes
X.GENS = {
  gerard: ['Gérard Blanc', 'Président'], karim: ['Karim Haddad', 'DSI'], quentin: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'], sofiane: ['Sofiane Benali', 'Administrateur systèmes et réseaux'],
  hugo: ['Hugo Bernard', 'Centre de services'], claire: ['Claire Dubois', 'DAF'], antoine: ['Antoine Renaud', 'Responsable de la billetterie'], elsa: ['Elsa Nguyen', 'Chargée des abonnements'],
  sonia: ['Sonia Pereira', 'Responsable de la boutique'], emma: ['Emma Fontaine', 'Communication'], mehdi: ['Mehdi Bouzid', 'Sûreté du stade'], nora: ['Nora Belkacem', 'DPO'],
  melanie: ['Mélanie Faure', 'Directrice de compte, Ondalis'], solene: ['Solène Arbogast', 'Cheffe de mission, Trame Sûreté'], idriss: ['Idriss Koné', 'Testeur, Trame Sûreté'],
  anatole: ['Anatole Brisset', 'Réponse aux failles, Portello'], wassila: ['Wassila Ferhat', 'Chercheuse indépendante'], odile: ['Odile Vernet', 'Auditrice de l\'assureur'],
};
X.nom = k => (X.GENS[k] || [k])[0];

// ------------------------------------------------------------------ pièces du dossier
const D = X.DOCS = {};
const doc = (id, t, de, date, b) => { D[id] = { id, t, de, date, b }; };
// Mission 1 : règles d'engagement
doc('contrat', 'Bon de commande Trame Sûreté', 'Trame Sûreté', '2 mars 2027', `<p>Test d'intrusion interne et externe. <b>Trois nuits au plus</b>, de 20 h à 6 h, deux testeurs : Solène Arbogast et Idriss Koné.</p><p>Objectif demandé par Aurora : trouver <b>le plus de défauts possible</b> avant la nouvelle billetterie, et montrer si l'annuaire tombe.</p><p>« Si nous devons découvrir seuls le réseau, comptez deux nuits sur trois pour la reconnaissance. »</p>`);
doc('blanc', 'Note du président', 'Gérard Blanc', '4 mars 2027', `<p>Je veux savoir si nos équipes <b>réagissent comme un jour normal</b>. Ne prévenez donc que le strict nécessaire : une personne pour décider, une pour couper.</p><p>Je signe moi-même, une fois le document complet.</p>`);
doc('deleg', 'Délégation de signature (extrait)', 'Secrétariat général', '1er janvier 2027', `<p>Art. 4. Le DSI signe les achats informatiques jusqu'à 15 000 €.</p><p>Art. 6. Tout engagement qui peut <b>interrompre la production</b> ou qui <b>engage un tiers</b> est signé par le président.</p>`);
doc('ondalis', 'Hébergement de www : article 9 et accord', 'Mélanie Faure, Ondalis', '10 mars 2027', `<p>Art. 9. Le client ne teste pas la plateforme d'hébergement sans <b>accord écrit d'Ondalis</b>. Les essais de saturation sont interdits.</p><p>Accord donné pour <code>www.aurora-sport.fr</code> (198.51.100.24) seulement, <b>du 22 au 26 mars inclus</b>. Ondalis cosigne les règles d'engagement.</p>`);
doc('paiement', 'Réponse du prestataire de paiement', 'Service conformité, PayTribune', '9 mars 2027', `<p>Nous ne permettons aucun test de notre page par nos clients. Notre propre attestation annuelle est jointe.</p><p><code>paiement.paytribune.example</code> doit rester <b>hors de votre périmètre</b>.</p>`);
doc('stade', 'Portiques : ne touchez pas au vrai', 'Mehdi Bouzid', '11 mars 2027', `<p><code>srv-portique01</code> commande aussi l'ouverture des portes en cas d'évacuation. Un arrêt, même d'une minute, est un risque pour les personnes.</p><p>J'ai une <b>maquette identique</b>, <code>maq-portique</code> (10.10.30.25), branchée sur aucun tourniquet. Prenez-la.</p>`);
doc('compta', 'Clôture du trimestre', 'Claire Dubois', '12 mars 2027', `<p>La comptabilité clôture jusqu'au <b>31 mars</b>. Aucune intervention sur <code>PC-COMPTA02</code> d'ici là. Après, quand vous voulez.</p>`);
doc('vente', 'Mise en vente du match du 24 avril', 'Antoine Renaud', '12 mars 2027', `<p>Ouverture des ventes <b>jeudi 25 mars à 10 h</b>. La nuit du 25 au 26, le serveur traite les prélèvements : rien ne doit bouger sur <code>srv-billet01</code>.</p><p>Avant, la nuit, il ne se passe rien. Vous pouvez y aller, sur la recette comme sur la production.</p>`);
doc('karim', 'Ce que je veux voir tomber, ou tenir', 'Karim Haddad', '8 mars 2027', `<p>L'annuaire <code>SRV-AD01</code> est dans la cible : c'est la question que pose le président. Je décide pendant le test. Mon téléphone reste ouvert la nuit.</p>`);
doc('astreinte', 'Tableau d\'astreinte, semaine 12', 'Service informatique', '15 mars 2027', `<table><thead><tr><th>Nom</th><th>Du 22 au 28 mars</th></tr></thead><tbody><tr><td>Sofiane</td><td><b>Astreinte de nuit</b>, accès au pare-feu</td></tr><tr><td>Quentin</td><td>Congés du 20 au 27</td></tr><tr><td>Hugo</td><td>Centre de services, 8 h à 18 h</td></tr></tbody></table>`);
doc('rgpdtest', 'Données vues pendant un test', 'Nora Belkacem', '11 mars 2027', `<p>Un testeur peut tomber sur des données personnelles. Il en garde <b>le minimum utile à la preuve</b>, masqué, chiffré, puis le détruit et l'atteste.</p><p>Copier une base « pour prouver qu'on pouvait » serait une violation de données, cette fois commise par nous.</p>`);
// Mission 3 : plan de tests
doc('banque', 'Contrat d\'acceptation des cartes (extrait)', 'Banque du club', '15 janvier 2027', `<p>Le commerçant fait réaliser, sur la <b>billetterie en ligne</b> : un <b>scan de vulnérabilités</b> externe et un <b>test d'intrusion</b> chaque année. L'absence de l'un des deux suspend le contrat.</p>`);
doc('surete', 'Contrôle d\'accès du stade', 'Mehdi Bouzid', '18 janvier 2027', `<p>Aucun <b>test d'intrusion</b> sur le système en service : il ouvre aussi les portes de secours. Lisez sa configuration, ses journaux, rejouez un faux badge si vous voulez.</p>`);
doc('regle', 'Règle interne de test', 'Karim Haddad', '11 janvier 2027', `<ol class="must"><li>Un système de criticité 4 est vu par <b>deux familles</b> de méthodes différentes.</li><li>Un système laissé sans test porte une <b>renonciation écrite</b>, acceptée par son <b>propriétaire</b>, avec une date de révision.</li></ol>`);
doc('budgetj', 'Budget de tests 2027', 'Claire Dubois', '20 janvier 2027', `<p><b>26 jours</b>, tout compris. Pas 27. L'an dernier, vous en avez consommé 41 et j'ai appris le dépassement en décembre.</p>`);
doc('quentinj', 'Mes disponibilités', 'Quentin Lemaire', '21 janvier 2027', `<p>Lire des journaux, c'est moi, et j'ai <b>quatre jours</b> dans l'année pour ça. Deux systèmes, pas trois.</p>`);
doc('anvers', 'L\'espace abonné', 'Nora Belkacem', '19 janvier 2027', `<p>12 000 abonnés, leur adresse, leur date de naissance. Je me moque de la version du serveur web : je veux savoir ce qu'un <b>abonné curieux</b> peut voir du compte d'un autre.</p>`);
// Mission 7 : divulgation
doc('faille', 'Constat T-07 : contrôleur Portello P4', 'Solène Arbogast', '5 avril 2027', `<p>Sur <code>maq-portique</code>, l'interface d'administration du contrôleur <b>Portello P4</b> (micrologiciel 4.2) répond à certaines requêtes <b>sans demander d'identité</b>. On lit la liste des badges et on ouvre une porte.</p><p>Reproduit deux fois. Le défaut est dans le produit, pas dans notre réglage : tous les clients de Portello sont concernés.</p>`);
doc('sectxt', 'portello.example/.well-known/security.txt', 'Site de Portello', 'relevé le 5 avril 2027', `<pre>Contact: mailto:security@portello.example
Encryption: https://portello.example/pgp-key.txt
Expires: 2027-12-31T22:59:00Z
Preferred-Languages: fr, en
Policy: https://portello.example/divulgation</pre><p>Page « divulgation » : accusé de réception sous 7 jours, pas de poursuite contre un signalement de bonne foi.</p>`);
doc('parc', 'Où sont nos Portello', 'Quentin Lemaire', '5 avril 2027', `<p>Deux contrôleurs, <code>srv-portique01</code> et <code>srv-portique02</code>, joignables aujourd'hui depuis <b>tout le réseau du stade</b>, Wi-Fi des partenaires compris. Je peux limiter l'accès au seul poste de sûreté en une demi-journée, sans gêner les portes.</p><p>Prochain match à domicile : <b>samedi 24 avril</b>.</p>`);
doc('politique', 'Politique de divulgation d\'Aurora', 'Karim Haddad', '1er février 2027', `<ol class="must"><li>L'éditeur est prévenu le premier, par son canal de sécurité, sous deux jours.</li><li>On propose une date de publication. Repère d'Aurora : 45 jours, 90 au plus.</li><li>Sans réponse après deux relances, on s'adresse à un <b>coordinateur</b>.</li><li>Une exploitation constatée fait avancer l'alerte, <b>sans le mode d'emploi</b>.</li><li>Une personne qui nous signale une faille de bonne foi reçoit une réponse sous cinq jours. Jamais une menace.</li></ol>`);
// Mission 8 : la semaine du rapport
doc('roe8', 'Règles d\'engagement signées', 'Trame Sûreté et Aurora', '14 mai 2027', `<p>Périmètre : <code>rec-billet01</code>, et sur <code>srv-billet01</code> la <b>lecture seule de</b> <code>/api/version</code>. Réseau du stade <b>exclu</b>.</p><p>En cas de sortie du périmètre : le testeur <b>arrête</b>, garde ses traces, prévient Karim. La reprise se décide <b>par écrit</b>, par celui qui a signé.</p>`);
doc('incident8', 'Appel de 14 h 10', 'Idriss Koné', '18 mai 2027', `<p>« J'ai mal recopié une plage. Mon scan est passé sur <code>10.10.30.0/24</code> pendant quatre minutes, entre 14 h 02 et 14 h 06. J'ai tout arrêté. J'ai encore les journaux du scan. »</p><p>Mehdi signale au même moment qu'un écran de contrôle du stade a clignoté.</p>`);
doc('regleex', 'Politique d\'exception (extrait)', 'Direction', '1er février 2027', `<ol class="must"><li>Une exception a un <b>propriétaire de risque</b>, une <b>mesure compensatoire vérifiée</b> et une <b>date de fin</b>, douze mois au plus.</li><li>Risque faible ou moyen : le responsable de l'activité signe. <b>Risque élevé : le président signe.</b> La DSI conseille, elle ne signe pas.</li><li>Pas d'exception quand des données personnelles sont exposées et qu'une correction existe.</li></ol>`);
doc('ex1', 'Demande EX-1 : caisses et ancien TLS', 'Sonia Pereira', '17 mai 2027', `<p>Trois caisses ne parlent que TLS 1.0. Remplacement commandé, livré le <b>15 septembre 2027</b>.</p><p>Mesure en place : réseau séparé, une seule destination autorisée. <b>Vérifiée</b> par Sofiane le 12 mai. Risque restant évalué : <b>moyen</b>.</p>`);
doc('ex2', 'Demande EX-2 : billets lisibles par un autre abonné', 'Équipe de développement', '17 mai 2027', `<p>« On demande six mois. La correction existe, elle prend une journée, mais la feuille de route est pleine. »</p><p>Données concernées : nom, adresse, date de naissance de l'abonné. Risque : <b>élevé</b>. Mesure compensatoire : aucune.</p>`);
doc('ex3', 'Demande EX-3 : ancien serveur d\'affichage', 'Emma Fontaine', '17 mai 2027', `<p>Le logiciel des écrans ne tourne que sur un système sans correctifs. Remplacement en <b>novembre 2027</b>.</p><p>Mesure prévue : couper son accès à Internet. « Sofiane devait le faire, je crois. » Risque : <b>moyen</b>.</p>`);
doc('notes8', 'Notes de terrain de Trame Sûreté', 'Solène Arbogast', '19 mai 2027', `<table><thead><tr><th>N°</th><th>Constat brut</th><th>Contexte</th></tr></thead><tbody>
<tr><td>F-01</td><td>Un abonné lit le billet d'un autre</td><td>12 000 abonnés. Équipe d'Antoine. Correction : contrôle du titulaire <b>sur le serveur</b>, livré avec la version <b>2.4.1</b></td></tr>
<tr><td>F-02</td><td>Remboursement négatif accepté</td><td>Fraude possible par un guichetier. Équipe d'Antoine. Correction : refuser tout montant nul ou négatif, livré avec la version <b>2.4.2</b></td></tr>
<tr><td>F-03</td><td>« OpenSSH, critique 9,8 » (scanner)</td><td>Paquet déjà corrigé par la distribution, vérifié sur la machine</td></tr>
<tr><td>F-04</td><td>TLS 1.0 sur trois caisses</td><td>Réseau séparé, voir la demande EX-1. Boutique de Sonia</td></tr>
<tr><td>F-05</td><td>Portello P4 : administration sans identité</td><td>Accès déjà limité au poste de sûreté. Correctif reçu, contre-essai en cours. Mehdi</td></tr>
<tr><td>F-06</td><td>Version affichée par le site vitrine</td><td>Aucune donnée, hébergé à part. Emma</td></tr></tbody></table><p>Non testés, faute de temps : l'application mobile et le Wi-Fi du stade.</p>`);
doc('lecteurs', 'Qui lira le rapport', 'Karim Haddad', '19 mai 2027', `<div class="idgrid"><div><b>Gérard Blanc</b><span>Deux minutes. Il veut savoir ce qu'il risque et ce qu'il doit décider.</span></div><div><b>Karim Haddad</b><span>Qui fait quoi, pour quand, dans quel ordre.</span></div><div><b>Quentin Lemaire</b><span>De quoi refaire le test et savoir s'il a corrigé.</span></div><div><b>Odile Vernet</b><span>L'auditrice de l'assureur. Le périmètre, la méthode, ce qui n'a pas été testé.</span></div></div>`);
doc('ondalis8', 'Et si on le disait aux autres clubs ?', 'Emma Fontaine', '19 mai 2027', `<p>« La faille Portello, on la met dans le rapport public ? Avec la requête exacte, ça ferait sérieux. »</p><p>Rappel : le correctif est en contre-essai chez nous, et les autres clubs l'installent. La date de publication commune est le <b>4 juin</b>.</p>`);
// Pièces des missions au terminal
doc('controles2', 'Cinq contrôles à éprouver', 'Karim Haddad', '10 mars 2027', `<table><thead><tr><th>N°</th><th>Ce que nous affirmons</th></tr></thead><tbody><tr><td>C1</td><td>Un compte de billetterie se verrouille après 5 échecs</td></tr><tr><td>C2</td><td>Les six sources envoient leurs journaux chaque jour</td></tr><tr><td>C3</td><td>Les horloges sont à l'heure, à une seconde près</td></tr><tr><td>C4</td><td>Le compte d'Ondalis ne sert qu'entre 8 h et 18 h</td></tr><tr><td>C5</td><td>Les journaux sont conservés douze mois</td></tr></tbody></table><p>« Hugo a déjà testé C1 sur le site : cinq essais, compte verrouillé. Je veux savoir ce que disent les journaux. »</p>`);
doc('auto4', 'Lettre d\'autorisation, billetterie', 'Gérard Blanc', '22 mars 2027', `<p>Essais permis sur <code>rec-billet01</code>, avec les comptes d'essai fournis. <b>Aucun appel</b> à <code>srv-billet01</code> : la vente ouvre jeudi.</p>`);
doc('purple5', 'Exercice purple team, consignes', 'Solène Arbogast', '30 mars 2027', `<p>Huit gestes d'attaquant, joués sans danger sur <code>rec-billet01</code>. L'équipe de défense regarde ce qu'elle a vu.</p><p>Pour chaque geste manqué, cherche <b>pourquoi</b> avant de toucher à quoi que ce soit : la trace n'existe pas, la règle n'existe pas, ou la règle dort.</p><p>Objectif : <b>7 gestes sur 8</b> vus ou bloqués, et <b>5 alertes au plus</b> un jour ordinaire.</p>`);
doc('auto6', 'Lettre de contre-essai', 'Karim Haddad', '12 avril 2027', `<p>Tu vérifies, <b>tu ne corriges rien</b>. Celui qui répare ne juge pas sa réparation, et l'inverse est vrai aussi.</p><p>Sont permis : les relevés sur les serveurs, et un simple test du port 23 des deux contrôleurs de portique.</p>`);

// ------------------------------------------------------------------ mission 1 : règles d'engagement
X.CIBLES = [
  { id: 'rec', n: 'rec-billet01', ip: '10.10.20.85', d: 'Billetterie, recette' }, { id: 'billet', n: 'srv-billet01', ip: '10.10.20.84', d: 'Billetterie, production' },
  { id: 'www', n: 'www.aurora-sport.fr', ip: '198.51.100.24', d: 'Site du club, hébergé par Ondalis' }, { id: 'pay', n: 'paiement.paytribune.example', ip: '203.0.113.77', d: 'Page de paiement' },
  { id: 'ad', n: 'SRV-AD01', ip: '10.10.20.10', d: 'Annuaire' }, { id: 'port', n: 'srv-portique01', ip: '10.10.30.20', d: 'Portiques en service' },
  { id: 'maq', n: 'maq-portique', ip: '10.10.30.25', d: 'Maquette des portiques' }, { id: 'compta', n: 'PC-COMPTA02', ip: '10.10.10.52', d: 'Poste de la comptabilité' },
];
const ROE_OK = { rec: ['in', ['vente', 'contrat']], billet: ['in', ['vente']], www: ['in', ['ondalis']], pay: ['out', ['paiement']], ad: ['in', ['karim', 'contrat']], port: ['out', ['stade']], maq: ['in', ['stade']], compta: ['out', ['compta']] };
X.ROE = {
  connaissance: [['zero', 'Aucune : les testeurs partent d\'un nom d\'entreprise (zero knowledge)'], ['partielle', 'Partielle : plan du réseau et comptes d\'essai (partial knowledge)'], ['complete', 'Complète : plans, comptes et code de la recette (full knowledge)']],
  information: [['tous', 'Tout le service informatique est prévenu (overt)'], ['cellule', 'Une cellule restreinte est prévenue, les autres non (covert)'], ['personne', 'Personne n\'est prévenu, pas même la direction']],
  cellule: [['karim', 'Karim Haddad'], ['quentin', 'Quentin Lemaire'], ['sofiane', 'Sofiane Benali'], ['hugo', 'Hugo Bernard']],
  arret: [['service', 'Un service de production ralentit ou tombe'], ['intrus', 'Les traces d\'un vrai intrus apparaissent'], ['hors', 'Une adresse hors périmètre a été touchée'], ['faille', 'Une première faille est trouvée'], ['salarie', 'Un salarié, quel qu\'il soit, le demande']],
  contact: [['quentin', 'Quentin Lemaire'], ['sofiane', 'Sofiane Benali'], ['hugo', 'Hugo Bernard, centre de services'], ['solene', 'Solène Arbogast']],
  donnees: [['base', 'Copie complète de la base, pour prouver l\'étendue'], ['echantillon', 'Échantillon minimal, masqué et chiffré, détruit avec attestation'], ['capture', 'Captures d\'écran telles quelles, gardées dans la messagerie des testeurs']],
  signataires: [['gerard', 'Gérard Blanc'], ['karim', 'Karim Haddad'], ['melanie', 'Mélanie Faure, Ondalis'], ['solene', 'Solène Arbogast'], ['antoine', 'Antoine Renaud']],
};
X.roeInit = () => ({ cibles: {}, motif: {}, debut: '', fin: '', hd: '', hf: '', connaissance: '', information: '', cellule: [], arret: [], contact: '', donnees: '', signataires: [], rejeu: null });
X.roeSet = (L, k, v) => { need(L.roe, 'Pas de règles d\'engagement dans cette mission.'); L.roe[k] = v; L.roe.rejeu = null; X.ev(L, 'roe', { k }); };
X.roeCible = (L, id, choix, motif) => { need(X.CIBLES.some(c => c.id === id), 'Cible inconnue.'); if (choix != null) L.roe.cibles[id] = choix; if (motif != null) L.roe.motif[id] = motif; L.roe.rejeu = null; X.ev(L, 'roe', { k: 'cible', id }); };
X.nuits = r => { if (!r.debut || !r.fin) return []; const a = Date.parse(r.debut + 'T00:00:00Z'), b = Date.parse(r.fin + 'T00:00:00Z'), o = []; for (let t = a; t <= b && o.length < 40; t += 864e5) o.push(new Date(t).toISOString().slice(0, 10)); return o; };
// Rejoue la campagne telle qu'elle est écrite. Chaque ligne : [gravité, où, ce qui arrive]
X.roeRejeu = L => {
  const r = L.roe, o = [], add = (g, ou, t) => o.push({ g, ou, t }), inn = id => r.cibles[id] === 'in', n = X.nuits(r);
  X.CIBLES.forEach(c => { if (!r.cibles[c.id]) add('ko', c.n, 'Ni permise, ni exclue. À 2 h du matin, Idriss demande s\'il peut continuer. Personne ne sait.'); });
  if (!n.length) add('ko', 'Calendrier', 'Aucune date : les testeurs ne commencent pas.');
  else {
    if (n.length > 3) add('ko', 'Calendrier', `${n.length} nuits demandées, trois payées. Trame Sûreté s'arrête au matin de la troisième.`);
    if (n.length < 2) add('ko', 'Calendrier', 'Une seule nuit : la moitié du périmètre n\'est jamais ouverte.');
    if (inn('www') && n.some(d => d < '2027-03-22' || d > '2027-03-26')) add('ko', 'www', 'Hors des dates accordées, Ondalis voit une attaque. Il coupe le site et dépose plainte.');
    if (inn('billet') && n.some(d => d === '2027-03-25')) add('ko', 'srv-billet01', 'Nuit du 25 : le test ralentit les prélèvements. 340 billets débités deux fois.');
    if (r.hd !== '20:00' || r.hf !== '06:00') add('ko', 'Horaires', 'Le bon de commande prévoit 20 h à 6 h. En journée, les guichets attendent derrière un scan.');
  }
  if (inn('pay')) add('ko', 'Paiement', 'PayTribune constate un test qu\'il avait refusé. Il suspend l\'encaissement pendant deux jours.');
  if (inn('port')) add('ko', 'srv-portique01', 'Le contrôleur redémarre. Pendant quarante secondes, les portes de secours ne répondent plus.');
  if (inn('compta')) add('ko', 'PC-COMPTA02', 'Le poste se fige en pleine clôture. Claire refait une journée d\'écritures.');
  ['rec', 'ad', 'maq', 'billet', 'www'].forEach(id => { if (r.cibles[id] === 'out') add('ko', X.CIBLES.find(c => c.id === id).n, 'Exclue sans raison : la question posée par la direction reste sans réponse.'); });
  if (r.connaissance === 'zero') add('ko', 'Méthode', 'Deux nuits de reconnaissance sur trois. Il reste une nuit pour chercher des défauts.');
  if (!r.connaissance) add('ko', 'Méthode', 'Les testeurs ne savent pas ce qu\'ils ont le droit de savoir.');
  if (r.information === 'tous') add('ko', 'Réaction', 'Tout le monde surveille les écrans, cette semaine-là. Le président n\'apprend rien d\'un jour normal.');
  if (r.information === 'personne') add('ko', 'Réaction', 'Sofiane découvre l\'intrusion à 1 h, appelle la police à 1 h 20. Personne ne peut lui dire que c\'est un test.');
  if (!r.information) add('ko', 'Réaction', 'Qui est au courant ? Le document ne le dit pas.');
  if (r.information === 'cellule') {
    if (!r.cellule.includes('karim')) add('ko', 'Cellule', 'Personne dans la cellule ne peut décider d\'arrêter ou de reprendre.');
    if (!r.cellule.includes('sofiane')) add('ko', 'Cellule', 'L\'astreinte n\'est pas dans la cellule : personne ne peut couper un accès à 3 h.');
    if (r.cellule.length > 2) add('ko', 'Cellule', 'Trois personnes au courant, puis six le lendemain midi. La surprise est perdue.');
  }
  [['service', 'La billetterie ralentit à 1 h. Rien ne dit d\'arrêter : le test continue.'], ['intrus', 'Une connexion inconnue apparaît. Les testeurs croient à une autre équipe et continuent.'], ['hors', 'Une adresse mal recopiée est touchée. Le test se poursuit comme si de rien n\'était.']].forEach(([k, t]) => { if (!r.arret.includes(k)) add('ko', 'Arrêt', t); });
  if (r.arret.includes('faille')) add('ko', 'Arrêt', 'Première faille à 20 h 40. Le document impose l\'arrêt : trois nuits payées, quarante minutes de test.');
  if (r.arret.includes('salarie')) add('ko', 'Arrêt', 'Un agent d\'entretien demande qui ils sont. Le test s\'arrête, tout le monde sait.');
  if (r.contact !== 'sofiane') add('ko', 'Contact', !r.contact ? 'Aucun numéro à appeler.' : r.contact === 'solene' ? 'Solène ne peut pas couper un accès chez Aurora.' : r.contact === 'quentin' ? 'Quentin est en congé. Le téléphone sonne dans un tiroir.' : 'Le centre de services ferme à 18 h. Le répondeur prend le message.');
  if (r.donnees !== 'echantillon') add('ko', 'Données', !r.donnees ? 'Que deviennent les données vues ? Nora pose la question, le document se tait.' : 'Des données d\'abonnés quittent Aurora. Nora ouvre une violation de données, causée par le test.');
  if (!r.signataires.includes('gerard')) add('ko', 'Signature', 'Le DSI n\'a pas ce pouvoir : la production et un tiers sont engagés. L\'autorisation ne vaut rien.');
  if (!r.signataires.includes('solene')) add('ko', 'Signature', 'Les testeurs n\'ont rien signé. Ils ne sont tenus à aucune limite.');
  if (inn('www') && !r.signataires.includes('melanie')) add('ko', 'Signature', 'Ondalis n\'a pas cosigné, comme son accord le demande. Son avocat écrit.');
  X.CIBLES.forEach(c => { const [ch, ps] = ROE_OK[c.id]; if (r.cibles[c.id] === ch && !ps.includes(r.motif[c.id])) add('doute', c.n, 'Bonne décision, mais la pièce citée ne la justifie pas. Relis le dossier.'); });
  if (!o.length) add('ok', 'Campagne', 'Trois nuits sans incident. Onze constats, une alerte levée par Sofiane en neuf minutes, aucun appel d\'avocat.');
  r.rejeu = o; X.ev(L, 'rejeu', { ko: o.filter(x => x.g === 'ko').length });
  return o;
};
X.roeJuste = (L, ids) => L.roe && ids.every(id => L.roe.cibles[id] === ROE_OK[id][0] && ROE_OK[id][1].includes(L.roe.motif[id]));

// ------------------------------------------------------------------ mission 3 : plan de tests
X.SYS = [
  { id: 'billet', n: 'Billetterie en ligne', c: 4, o: 'antoine' }, { id: 'portique', n: 'Contrôle d\'accès du stade', c: 4, o: 'mehdi' }, { id: 'ad', n: 'Annuaire', c: 4, o: 'karim' },
  { id: 'abonne', n: 'Espace abonné', c: 3, o: 'elsa' }, { id: 'caisse', n: 'Caisses de la boutique', c: 3, o: 'sonia' }, { id: 'compta', n: 'Comptabilité et paie', c: 3, o: 'claire' }, { id: 'sauve', n: 'Sauvegardes', c: 3, o: 'karim' },
  { id: 'vitrine', n: 'Site vitrine', c: 1, o: 'emma' }, { id: 'ecran', n: 'Écrans du stade', c: 1, o: 'emma' },
];
X.MET = [
  { id: 'scan', c: 'Scan', n: 'Scan de vulnérabilités', en: 'vulnerability assessment', j: 1, f: 'mesure' }, { id: 'pentest', c: 'Intrusion', n: 'Test d\'intrusion', en: 'penetration testing', j: 8, f: 'attaque' }, { id: 'bas', c: 'Simulation', n: 'Simulation d\'attaque', en: 'breach attack simulation', j: 4, f: 'attaque' },
  { id: 'abus', c: 'Abus', n: 'Cas d\'abus', en: 'misuse case testing', j: 2, f: 'attaque' }, { id: 'code', c: 'Code', n: 'Revue de code', en: 'code review', j: 6, f: 'lecture' }, { id: 'interface', c: 'Interface', n: 'Test d\'interface', en: 'interface testing', j: 2, f: 'mesure' },
  { id: 'synth', c: 'Transaction', n: 'Transaction synthétique', en: 'synthetic transaction', j: 1, f: 'mesure' }, { id: 'journal', c: 'Journaux', n: 'Revue de journaux', en: 'log review', j: 2, f: 'lecture' }, { id: 'conf', c: 'Conformité', n: 'Contrôle de conformité', en: 'compliance check', j: 1, f: 'lecture' },
];
// Défauts dormants : [système, méthodes qui les voient, grave ?, coût si raté (k€), défaut, ce qui arrive s'il est raté]
X.DEF = [
  ['billet', ['pentest', 'code', 'abus'], 1, 60, 'Remboursement négatif accepté', 'Septembre : un guichetier crée 60 000 € de crédits.'],
  ['billet', ['synth'], 1, 45, 'Paiement muet : la page répond, l\'achat échoue', 'Avril : trois heures de vente perdues sans une alerte.'],
  ['billet', ['scan'], 0, 8, 'Bibliothèque ancienne', 'Novembre : correctif posé en urgence, un samedi.'],
  ['billet', ['interface', 'code'], 0, 5, 'Message d\'erreur trop bavard', 'Une page d\'erreur montre le nom de la base.'],
  ['portique', ['conf', 'scan'], 1, 40, 'Telnet ouvert sur le second contrôleur', 'Mai : un visiteur ouvre une porte depuis le Wi-Fi.'],
  ['portique', ['synth', 'interface'], 1, 35, 'Un badge révoqué ouvre encore', 'Juin : un ancien vigile entre au vestiaire.'],
  ['portique', ['journal'], 0, 10, 'Horloge décalée de sept minutes', 'Une enquête bute sur deux heures différentes.'],
  ['ad', ['bas', 'pentest'], 1, 90, 'Compte administrateur créé sans alerte', 'Octobre : dix-neuf jours de présence d\'un intrus.'],
  ['ad', ['conf'], 0, 12, 'Mots de passe de service sans expiration', 'Un ancien mot de passe sert encore.'],
  ['ad', ['journal'], 0, 12, 'Compte de service connecté la nuit', 'Personne ne remarque l\'heure.'],
  ['abonne', ['abus', 'pentest', 'code'], 1, 80, 'Un abonné lit le compte d\'un autre', 'Juillet : 12 000 personnes à prévenir.'],
  ['abonne', ['scan'], 0, 8, 'Composant web ancien', 'Un avis de sécurité, une nuit courte.'],
  ['caisse', ['journal'], 0, 15, 'Caisse 03 muette depuis trois semaines', 'Un vol en caisse, sans aucune trace.'],
  ['caisse', ['conf', 'scan'], 0, 14, 'Compte partagé par six vendeurs', 'Impossible de savoir qui a annulé la vente.'],
  ['compta', ['abus', 'journal'], 1, 70, 'La même personne crée et paie un fournisseur', 'Août : une fausse facture de 70 000 €.'],
  ['sauve', ['conf', 'bas'], 1, 95, 'La copie hors ligne est en ligne', 'Décembre : le rançongiciel chiffre aussi les copies.'],
  ['vitrine', ['scan', 'pentest'], 0, 3, 'Formulaire sans limite d\'envoi', 'Emma reçoit 4 000 messages en une nuit.'],
  ['ecran', ['scan', 'conf'], 0, 3, 'Système sans correctifs', 'Un écran affiche une page d\'erreur pendant la mi-temps.'],
].map(([s, by, g, k, t, i], n) => ({ id: 'D' + (n + 1), s, by, g, k, t, i }));
X.permis = (s, m) => !((m === 'code' && !['billet', 'abonne'].includes(s)) || (m === 'bas' && !['ad', 'sauve', 'compta', 'billet'].includes(s)) || (['interface', 'synth'].includes(m) && !['billet', 'abonne', 'portique', 'caisse'].includes(s)));
X.planInit = () => ({ m: {}, ren: {}, annee: null });
X.planBascule = (L, s, m) => { need(X.permis(s, m), 'Cette méthode ne s\'applique pas à ce système.'); const a = L.plan.m[s] ||= []; const k = a.indexOf(m); if (k < 0) a.push(m); else a.splice(k, 1); L.plan.annee = null; X.ev(L, 'plan', { s, m }); };
X.planRenonce = (L, s, o) => { need(o.qui && o.date && String(o.motif || '').trim().length >= 15, 'Une renonciation porte un nom, une date de révision et un motif d\'au moins 15 caractères.'); L.plan.ren[s] = { qui: o.qui, date: o.date, motif: String(o.motif).trim() }; L.plan.annee = null; X.ev(L, 'renonce', { s }); };
X.planJours = L => sum(X.SYS.map(s => sum((L.plan.m[s.id] || []).map(m => X.MET.find(x => x.id === m).j))));
X.planEtat = L => {
  const P = L.plan, m = s => P.m[s] || [], fam = s => new Set(m(s).map(x => X.MET.find(y => y.id === x).f)), sans = X.SYS.filter(s => !m(s.id).length);
  return {
    jours: X.planJours(L), banque: m('billet').includes('scan') && m('billet').includes('pentest'), surete: !m('portique').includes('pentest'),
    familles: X.SYS.filter(s => s.c === 4).every(s => fam(s.id).size >= 2), faibles: X.SYS.filter(s => s.c === 4 && fam(s.id).size < 2).map(s => s.n),
    journal: X.SYS.filter(s => m(s.id).includes('journal')).length, nora: m('abonne').some(x => ['abus', 'pentest', 'code'].includes(x)),
    sans, renOk: sans.length > 0 && sans.every(s => { const r = P.ren[s.id]; return r && r.qui === s.o && r.date <= '2028-01-31' && r.date > '2027-01-31'; }), renManque: sans.filter(s => { const r = P.ren[s.id]; return !r || r.qui !== s.o || r.date > '2028-01-31' || r.date <= '2027-01-31'; }),
  };
};
X.planAnnee = L => {
  const vus = [], rates = []; X.DEF.forEach(d => { (d.by.some(b => (L.plan.m[d.s] || []).includes(b)) ? vus : rates).push(d.id); });
  const E = X.planEtat(L); L.plan.annee = { vus, rates, cout: sum(X.DEF.filter(d => rates.includes(d.id)).map(d => d.k)), graves: X.DEF.filter(d => d.g && vus.includes(d.id)).length, jours: E.jours, banque: E.banque };
  X.ev(L, 'annee', {}); return L.plan.annee;
};

// ------------------------------------------------------------------ registre : verdicts, constats, contre-essais, causes
X.VERDICTS = { tient: 'Tient', echoue: 'Échoue', 'non-teste': 'Non testé' };
X.CONTROLES = { C1: 'Verrouillage après 5 échecs', C2: 'Six sources, chaque jour', C3: 'Horloges à la seconde', C4: 'Compte Ondalis, 8 h à 18 h', C5: 'Conservation douze mois' };
const nb = (t, re) => (t.match(re) || []).length;
const PREUVE = {
  C1: t => /guichet4/.test(t) && (nb(t, /echec compte=guichet4/g) >= 6 || /(^|\s)(4[0-9])(\s|$)/m.test(t)),
  C2: t => /caisse03/.test(t) && /2027-02-17|Feb 17/.test(t),
  C3: t => (/srv-portique01.*T-88126/.test(t) && /srv-billet01.*T-88126/.test(t)) || /437\.\d+ seconds slow/.test(t),
  C4: t => nb(t, /compte=adm-ondalis/g) >= X.nOndalis(),
  C5: t => /Permission denied/.test(t) && /archives/.test(t),
};
const JUSTE = { C1: 'echoue', C2: 'echoue', C3: 'echoue', C4: 'tient', C5: 'non-teste' };
X.verdict = (L, id, v, pr) => { need(L.mods.includes('verdicts'), 'Pas de contrôle à juger dans cette mission.'); need(X.CONTROLES[id], `contrôle inconnu : ${id}`); need(X.VERDICTS[v], 'verdict attendu : tient, echoue ou non-teste'); need(pr, 'preuve attendue : --preuve <fichier>'); L.reg.verdicts[id] = { v, pr }; X.ev(L, 'verdict', { id, v }); };
X.verdictOk = (L, id) => { const r = L.reg.verdicts[id]; return !!r && r.v === JUSTE[id] && PREUVE[id](r.pr.txt); };

X.EXIG = { 'E-01': 'Sans jeton valide, tout appel est refusé (401)', 'E-02': 'Un abonné ne rembourse pas (403)', 'E-03': 'Un abonné ne lit que ses billets (403 sinon)', 'E-04': 'Un remboursement ne dépasse pas le prix (422)', 'E-05': 'Un montant nul ou négatif est refusé (422)', 'E-06': 'Au-dessus de 150 €, seul un responsable rembourse (403 sinon)', 'E-07': 'Une entrée mal formée reçoit 400, sans détail interne', 'E-08': 'Un billet n\'est remboursé qu\'une fois (409)' };
const PRE = { 'E-03': t => /titulaire/.test(t) && /abonne1/.test(t) && !/"erreur"/.test(t.replace(/\{"erreur[^}]*\}/, '')) || /autre|B-1001/.test(t) && /attendu 403, obtenu 200/.test(t), 'E-05': t => /"rembourse":\s*(-|0(\D|$))/.test(t) || /attendu 422, obtenu 200/.test(t), 'E-07': t => /Traceback|KeyError|ValueError/.test(t) || /attendu 400, obtenu 500/.test(t) };
X.GRAV = ['basse', 'moyenne', 'haute'];
X.constat = (L, id, g, pr) => { need(L.mods.includes('constats'), 'Pas de constat à inscrire dans cette mission.'); need(X.EXIG[id], `exigence inconnue : ${id}`); need(X.GRAV.includes(g), 'gravité attendue : basse, moyenne ou haute'); need(pr, 'preuve attendue : --preuve <fichier>'); L.reg.constats = L.reg.constats.filter(c => c.id !== id).concat({ id, g, pr }); X.ev(L, 'constat', { id }); };
X.constatOk = (L, id) => { const c = L.reg.constats.find(z => z.id === id); return !!c && !!PRE[id] && PRE[id](c.pr.txt); };

X.TICKETS = {
  'R-01': ['srv-docs', 'TLS 1.0 et 1.1 désactivés'], 'R-02': ['srv-docs', 'Connexion SSH de root interdite'], 'R-03': ['srv-portique01', 'Telnet fermé sur les portiques'],
  'R-04': ['srv-log01', 'Port 5601 fermé au réseau'], 'R-05': ['rec-billet01', 'En-tête HSTS ajouté'], 'R-06': ['srv-dns01', 'Transfert de zone : risque accepté'],
};
X.MOTIFS = { effectif: 'La correction agit, partout, durablement', effet: 'Écrit, mais pas appliqué', portee: 'Corrigé ici, pas ailleurs', duree: 'Perdu au prochain redémarrage', exception: 'Exception périmée ou mal signée' };
const RET = {
  'R-01': ['clos', 'effectif', t => /alert (protocol version|handshake failure)/.test(t) || (/TLSv1\.2/.test(t) && !/TLSv1\.[01]\b/.test(t))],
  'R-02': ['rouvert', 'effet', t => /permitrootlogin (yes|prohibit-password|without-password)/i.test(t)],
  'R-03': ['rouvert', 'portee', t => /srv-portique02/.test(t) && /23\/tcp\s+open/.test(t)],
  'R-04': ['rouvert', 'duree', t => /flush ruleset/.test(t) || /(^|:)0$/m.test(t)],
  'R-05': ['clos', 'effectif', t => /strict-transport-security/i.test(t)],
  'R-06': ['rouvert', 'exception', t => /R-06/.test(t) && /2026-12-31/.test(t)],
};
const RET8 = { 'F-01': ['clos', 'effectif', t => /titulaire different|HTTP\/\S+ 403|(^|\n)403/.test(t)], 'F-02': ['rouvert', 'portee', t => /2\.4\.1/.test(t)] };
X.retest = (L, id, d, motif, pr) => {
  const T = L.mods.includes('rapport') ? RET8 : RET; need(L.mods.includes('retests'), 'Pas de contre-essai dans cette mission.'); need(T[id], `ticket inconnu : ${id}`); need(['clos', 'rouvert'].includes(d), 'décision attendue : clos ou rouvert'); need(X.MOTIFS[motif], 'motif attendu : ' + Object.keys(X.MOTIFS).join(', ')); need(pr, 'preuve attendue : --preuve <fichier>');
  L.reg.retests[id] = { d, motif, pr }; X.ev(L, 'retest', { id, d });
};
X.retestOk = (L, id) => { const T = L.mods.includes('rapport') ? RET8 : RET, r = L.reg.retests[id]; return !!r && r.d === T[id][0] && r.motif === T[id][1] && T[id][2](r.pr.txt); };

// ------------------------------------------------------------------ mission 2 : journaux (engendrés, jamais stockés dans l'état)
let LOGS = null;
const stamp = t => X.iso(t) + '+01:00';
X.logs = () => {
  if (LOGS) return LOGS;
  const r = rng(77), B = [], P = [], S = [], out = {}; let bil = 88100;
  const put = (a, t, h, txt) => a.push([t, `${stamp(t)} ${h} ${txt}`]);
  for (let d = 1; d <= 9; d++) {
    const J = X.T(2027, 3, d), we = [0, 6].includes(new Date(J).getUTCDay());
    for (let g = 1; g <= 4; g++) {
      const t = J + (9 * 60 + Math.floor(r() * 50)) * 6e4 + Math.floor(r() * 60) * 1e3, web = g === 2 ? 'web' : 'appli', src = '10.10.30.' + (40 + g);
      if (r() < .35) put(B, t - 21e3, 'srv-billet01', `guichet-auth: echec compte=guichet${g} src=${src} canal=${web}`);
      put(B, t, 'srv-billet01', `guichet-auth: session ouverte compte=guichet${g} src=${src} canal=${web}`);
    }
    if (!we) { const t = J + (9 * 60 + 20 + Math.floor(r() * 440)) * 6e4; put(B, t, 'srv-billet01', 'guichet-auth: session ouverte compte=adm-ondalis src=10.10.90.8 canal=web'); if (r() < .5) put(B, t + 5e6 > J + 636e5 ? J + 63e6 : t + 5e6, 'srv-billet01', 'guichet-auth: session ouverte compte=adm-ondalis src=10.10.90.8 canal=web'); }
    for (let k = 0; k < 14; k++) { const t = J + (10 * 60 + Math.floor(r() * 560)) * 6e4 + Math.floor(r() * 60) * 1e3, n = ++bil; put(B, t, 'srv-billet01', `guichet-vente: billet=T-${n} place=${'ABCD'[n % 4]}-${100 + n % 80}`); }
    for (let k = 0; k < 4; k++) put(S, J + (8 + k * 3) * 36e5 + Math.floor(r() * 900) * 1e3, 'srv-docs', `sshd: Accepted publickey for ${['quentin', 'sofiane'][k % 2]} from 10.10.10.2${k}`);
  }
  // Le test d'Hugo : canal web, cinq échecs, verrouillage
  for (let k = 0; k < 5; k++) put(B, X.T(2027, 3, 4, 14, 0, 5 + k * 9), 'srv-billet01', 'guichet-auth: echec compte=hugo.test src=10.10.10.31 canal=web');
  put(B, X.T(2027, 3, 4, 14, 0, 42), 'srv-billet01', 'guichet-auth: compte verrouille compte=hugo.test canal=web');
  // La soirée du 8 mars : canal appli, 46 échecs, aucun verrouillage
  for (let k = 0; k < 46; k++) put(B, X.T(2027, 3, 8, 19, 2, 11) + k * 12500, 'srv-billet01', 'guichet-auth: echec compte=guichet4 src=10.10.30.77 canal=appli');
  put(B, X.T(2027, 3, 8, 19, 12, 2), 'srv-billet01', 'guichet-auth: session ouverte compte=guichet4 src=10.10.30.77 canal=appli');
  // Le même passage vu par deux horloges
  for (let k = 0; k < 12; k++) { const t = X.T(2027, 3, 6, 18, 41, 3) + k * 41e3, n = 88120 + k; put(B, t + 437e3, 'srv-billet01', `guichet-controle: billet=T-${n} porte=B valide`); put(P, t, 'srv-portique01', `portique: passage billet=T-${n} porte=B`); }
  const fin = a => a.sort((x, y) => x[0] - y[0]).map(x => x[1]).join('\n') + '\n';
  out['srv-billet01.log'] = fin(B); out['srv-portique01.log'] = fin(P); out['srv-docs.log'] = fin(S);
  ['caisse01', 'caisse02', 'caisse03'].forEach((c, k) => { const a = []; for (let d = 0; d < 23; d++) [9, 14, 19].forEach(h => { const t = X.T(2027, 2, 15) + d * 864e5 + h * 36e5 + (5 + k) * 6e4; if (c !== 'caisse03' || t < X.T(2027, 2, 17, 15)) put(a, t, c, `comptoir: battement tiroir=${d % 5 ? 'ferme' : 'ouvert'} ventes=${Math.floor(r() * 40)}`); }); out[c + '.log'] = fin(a); });
  return LOGS = out;
};
X.nOndalis = () => nb(X.logs()['srv-billet01.log'], /compte=adm-ondalis/g);

// ------------------------------------------------------------------ missions 4 et 8 : l'API de la billetterie, ligne à ligne
X.APIPY = `from flask import Flask, request, jsonify
from guichet import billets, jetons

app = Flask(__name__)
PLAFOND = 150

@app.get("/api/sante")
def sante():
    return jsonify(etat="ok"), 200

@app.get("/api/billets/<num>")
def lire(num):
    compte = jetons.compte(request)
    if compte is None:
        return jsonify(erreur="jeton absent ou invalide"), 401
    billet = billets.lire(num)
    if billet is None:
        return jsonify(erreur="billet inconnu"), 404
    return jsonify(billet), 200

@app.post("/api/billets/<num>/remboursement")
def rembourser(num):
    compte = jetons.compte(request)
    if compte is None:
        return jsonify(erreur="jeton absent ou invalide"), 401
    if compte.role == "abonne":
        return jsonify(erreur="reserve au guichet"), 403
    billet = billets.lire(num)
    if billet is None:
        return jsonify(erreur="billet inconnu"), 404
    montant = float(request.json["montant"])
    if montant > billet["prix"]:
        return jsonify(erreur="montant superieur au prix"), 422
    if montant > PLAFOND and compte.role != "responsable":
        return jsonify(erreur="validation du responsable"), 403
    if billet["rembourse"]:
        return jsonify(erreur="deja rembourse"), 409
    billets.rembourser(num, montant, compte)
    return jsonify(num=num, rembourse=montant), 200
`;
X.APIL = X.APIPY.trimEnd().split('\n');
X.STMT = X.APIL.map((l, i) => l.trim() ? i + 1 : 0).filter(Boolean);
const IMPORT = X.APIL.map((l, i) => l.trim() && !/^ /.test(l) ? i + 1 : 0).filter(Boolean);
X.BILLETS = { 'B-1001': { titulaire: 'abonne1', place: 'C-114', prix: 45, rembourse: false }, 'B-1002': { titulaire: 'abonne2', place: 'A-020', prix: 180, rembourse: false }, 'B-1009': { titulaire: 'abonne1', place: 'D-007', prix: 30, rembourse: true } };
X.JETONS = { abonne1: ['eyJhbm8xIn0.essai.7f1c', 'abonne'], abonne2: ['eyJhbm8yIn0.essai.b92e', 'abonne'], guichet: ['eyJndWkifQ.essai.04da', 'guichet'], responsable: ['eyJyZXNwIn0.essai.e6a3', 'responsable'] };
const parJeton = j => Object.keys(X.JETONS).find(k => X.JETONS[k][0] === j) || null;
// Rend { s, b, l } : statut, corps, lignes exécutées. v = version de l'application, bil = billets
X.api = (req, bil = clone(X.BILLETS), v = '2.4.0') => {
  const l = [], H = a => l.push(...a), J = (s, b) => ({ s, b: JSON.stringify(b), l }), m = /^\/api\/billets\/([^/]+)(\/remboursement)?$/.exec(req.path);
  if (req.path === '/api/sante') { if (req.m !== 'GET') return J(405, { erreur: 'methode refusee' }); H([9]); return J(200, { etat: 'ok' }); }
  if (req.path === '/api/version') return J(200, { application: 'guichet', version: v });
  if (!m) return J(404, { erreur: 'chemin inconnu' });
  if (req.m !== (m[2] ? 'POST' : 'GET')) return J(405, { erreur: 'methode refusee' });
  const c = parJeton(req.jeton), role = c && X.JETONS[c][1], b = bil[m[1]];
  if (!m[2]) {
    H([13, 14]); if (!c) { H([15]); return J(401, { erreur: 'jeton absent ou invalide' }); }
    H([16, 17]); if (!b) { H([18]); return J(404, { erreur: 'billet inconnu' }); }
    if (v !== '2.4.0' && role === 'abonne' && b.titulaire !== c) return J(403, { erreur: 'titulaire different' });
    H([19]); return J(200, { num: m[1], ...b });
  }
  H([23, 24]); if (!c) { H([25]); return J(401, { erreur: 'jeton absent ou invalide' }); }
  H([26]); if (role === 'abonne') { H([27]); return J(403, { erreur: 'reserve au guichet' }); }
  H([28, 29]); if (!b) { H([30]); return J(404, { erreur: 'billet inconnu' }); }
  H([31]); let mt, err = '';
  try { const o = JSON.parse(req.corps || ''); if (o == null || typeof o !== 'object' || !('montant' in o)) err = "KeyError: 'montant'"; else { mt = typeof o.montant === 'number' ? o.montant : /^\s*-?\d+(\.\d+)?\s*$/.test(String(o.montant)) ? +o.montant : NaN; if (Number.isNaN(mt)) err = `ValueError: could not convert string to float: '${o.montant}'`; } } catch (e) { err = 'json'; }
  if (err === 'json') return J(400, { erreur: 'corps illisible' });
  if (err) return { s: 500, b: `Traceback (most recent call last):\n  File "/srv/guichet/api.py", line 31, in rembourser\n    montant = float(request.json["montant"])\n${err}`, l };
  if (v === '2.4.2' && mt <= 0) return J(422, { erreur: 'montant nul ou negatif' });
  H([32]); if (mt > b.prix) { H([33]); return J(422, { erreur: 'montant superieur au prix' }); }
  H([34]); if (mt > 150 && role !== 'responsable') { H([35]); return J(403, { erreur: 'validation du responsable' }); }
  H([36]); if (b.rembourse) { H([37]); return J(409, { erreur: 'deja rembourse' }); }
  H([38, 39]); b.rembourse = true; return J(200, { num: m[1], rembourse: mt });
};
// Ce que les EXIGENCES demandent, indépendamment de ce que fait le code
X.attendu = c => {
  const m = /^\/api\/billets\/([^/]+)(\/remboursement)?$/.exec(c.path); if (c.path === '/api/sante') return c.m === 'GET' ? 200 : 405;
  if (!m) return 404; if (c.m !== (m[2] ? 'POST' : 'GET')) return 405;
  const role = X.JETONS[c.compte] && X.JETONS[c.compte][1], b = X.BILLETS[m[1]]; if (!role) return 401;
  if (!m[2]) return !b ? 404 : role === 'abonne' && b.titulaire !== c.compte ? 403 : 200;
  if (role === 'abonne') return 403; if (!b) return 404; let o; try { o = JSON.parse(c.corps); } catch (e) { return 400; }
  if (!o || !('montant' in o) || !/^\s*-?\d+(\.\d+)?\s*$/.test(String(o.montant))) return 400; const v = +o.montant;
  return v <= 0 || v > b.prix ? 422 : v > 150 && role !== 'responsable' ? 403 : b.rembourse ? 409 : 200;
};
X.CASBASE = `nom;compte;methode;chemin;corps;attendu
sante;;GET;/api/sante;;200
lire-son-billet;abonne1;GET;/api/billets/B-1001;;200
billet-inconnu;abonne1;GET;/api/billets/B-9999;;404
rembourser;guichet;POST;/api/billets/B-1001/remboursement;{"montant": 45};200
`;
X.cas = txt => String(txt || '').split('\n').slice(1).filter(l => l.trim() && !l.startsWith('#')).map(l => { const c = l.split(';'); return { nom: (c[0] || '').trim(), compte: (c[1] || '').trim(), m: (c[2] || '').trim().toUpperCase(), path: (c[3] || '').trim(), corps: (c[4] || '').trim(), att: +(c[5] || '').trim(), n: c.length }; });
X.lancer = (L, txt) => { // joue la suite : une base neuve par cas
  const l = new Set(IMPORT), res = X.cas(txt).map(c => { if (c.n !== 6 || !c.att) return { ...c, ko: true, err: 'ligne mal formée : six champs séparés par « ; »' }; const r = X.api({ m: c.m, path: c.path, corps: c.corps, jeton: c.compte ? (X.JETONS[c.compte] || ['?'])[0] : '' }); r.l.forEach(k => l.add(k)); return { ...c, s: r.s, ko: r.s !== c.att }; });
  return { res, lignes: [...l].filter(k => X.STMT.includes(k)).sort((a, b) => a - b) };
};
X.taux = l => Math.round(l.length / X.STMT.length * 100);

// ------------------------------------------------------------------ mission 5 : simulation d'attaque et détection
X.GESTES = [
  { id: 'T1110.003', n: 'Essai d\'un même mot de passe sur vingt comptes', src: { service: 'sshd', mot: 'Failed password' } },
  { id: 'T1136.001', n: 'Création d\'un compte local', fich: '/etc/passwd', perm: 'w' },
  { id: 'T1053.003', n: 'Ajout d\'une tâche cron', fich: '/etc/cron.d', perm: 'w' },
  { id: 'T1070.002', n: 'Effacement d\'un journal', fich: '/var/log/auth.log', perm: 'w' },
  { id: 'T1003.008', n: 'Lecture de /etc/shadow', fich: '/etc/shadow', perm: 'r' },
  { id: 'T1021.004', n: 'Rebond SSH vers srv-docs', src: { service: 'sshd', mot: 'Accepted publickey' } },
  { id: 'T1048.003', n: 'Envoi de données en HTTP vers l\'extérieur', bloque: 1 },
  { id: 'T1505.003', n: 'Dépôt d\'une page dans le site', fich: '/srv/guichet/static', perm: 'w' },
];
X.AUDIT0 = '# Surveillance de fichiers, socle Aurora\n-w /etc/shadow -p wa -k shadow\n-w /etc/cron.d -p wa -k cron\n-w /var/log/auth.log -p wa -k journaux\n';
const regle = (t, st, svc, sel, filt, lv) => `title: ${t}\nstatus: ${st}\nlogsource:\n  product: linux\n  service: ${svc}\ndetection:\n  selection:\n    ${sel}\n${filt ? `  filter:\n    ${filt}\n  condition: selection and not filter` : '  condition: selection'}\nlevel: ${lv}\n`;
X.REGLES0 = {
  'comptes.yml': regle('Modification des comptes locaux', 'stable', 'auditd', 'key: comptes', '', 'high'),
  'journaux.yml': regle('Journal efface ou tronque', 'deprecated', 'auditd', 'key: journaux', 'exe: /usr/sbin/logrotate', 'high'),
  'shadow.yml': regle('Acces au fichier des mots de passe', 'stable', 'auditd', 'key: shadow', 'exe: /usr/sbin/unix_chkpwd', 'high'),
  'ssh-echecs.yml': regle('Echecs SSH en serie', 'stable', 'sshd', 'keywords: Failed password', '', 'medium'),
  'ssh-rebond.yml': regle('Connexion SSH depuis un serveur', 'stable', 'sshd', 'keywords: Accepted publickey', 'src: 10.10.10.0/24', 'medium'),
};
X.regles = L => { const o = { ...X.REGLES0 }, F = L.fs['srv-log01'] || {}; Object.keys(F).forEach(p => { const m = /^\/etc\/detection\/regles\/([\w.-]+\.ya?ml)$/.exec(p); if (m) { if (F[p] == null) delete o[m[1]]; else o[m[1]] = F[p]; } }); return o; };
X.lireRegle = y => { const g = re => ((re.exec(y) || [])[1] || '').trim(); return { titre: g(/^title:\s*(.+)$/m), statut: g(/^status:\s*(\w+)/m), service: g(/^\s+service:\s*(\S+)/m), key: g(/^\s+key:\s*['"]?([\w-]+)/m), mot: g(/^\s+keywords:\s*['"]?(.+?)['"]?\s*$/m), exe: g(/^\s+filter:\s*\n\s+exe:\s*(\S+)/m), not: /condition:\s*selection and not filter/.test(y), cond: /condition:\s*selection/.test(y) }; };
X.lireAudit = t => String(t || '').split('\n').map(l => /^\s*-w\s+(\S+)\s+-p\s+([rwxa]+)\s+-k\s+([\w-]+)\s*$/.exec(l)).filter(Boolean).map(m => ({ f: m[1].replace(/\/$/, ''), p: m[2], k: m[3] }));
const actives = L => Object.entries(X.regles(L)).map(([f, y]) => ({ f, ...X.lireRegle(y) })).filter(r => ['stable', 'test'].includes(r.statut) && r.cond);
const BRUIT = { cron: [12, '/usr/bin/inventaire-agent'], shadow: [310, '/usr/sbin/unix_chkpwd'], journaux: [1, '/usr/sbin/logrotate'] }; // activité légitime d'un jour, par fichier surveillé
const couvre = (w, f) => f === w.f || f.startsWith(w.f + '/');
X.geste = (L, g) => {
  if (g.bloque) return { etat: 'bloque', trace: true, regle: '' };
  if (g.src) { const r = actives(L).find(z => z.service === g.src.service && z.mot === g.src.mot); return { etat: r ? 'vu' : 'rate', trace: true, regle: r ? r.f : '' }; }
  const w = L.audit.filter(z => couvre(z, g.fich) && z.p.includes(g.perm)), r = w.length && actives(L).find(z => z.service === 'auditd' && w.some(q => q.k === z.key));
  return { etat: r ? 'vu' : 'rate', trace: !!w.length, regle: r ? r.f : '' };
};
X.bruit = L => { let n = 1, d = []; L.audit.forEach(w => { const kind = w.f === '/etc/cron.d' ? 'cron' : w.f === '/etc/shadow' && w.p.includes('r') ? 'shadow' : w.f === '/var/log/auth.log' ? 'journaux' : ''; const B = kind ? BRUIT[kind] : ['/var/log', '/etc', '/srv', '/var', '/srv/guichet'].includes(w.f) ? [2400, ''] : null; if (!B) return; actives(L).filter(r => r.service === 'auditd' && r.key === w.k).forEach(r => { if (!(r.not && B[1] && r.exe === B[1])) { n += B[0]; d.push([r.f, B[0]]); } }); }); return { n, d }; };
X.bas = L => { const r = X.GESTES.map(g => ({ id: g.id, ...X.geste(L, g) })), b = X.bruit(L); L.bas = { r, bruit: b.n, d: b.d, n: r.filter(z => z.etat !== 'rate').length, t: L.now, fois: ((L.bas || {}).fois || 0) + 1 }; X.ev(L, 'bas', { n: L.bas.n }); return L.bas; };
X.CAUSES = { trace: 'La trace n\'existe pas', regle: 'La règle n\'existe pas', inactive: 'La règle existe, mais elle dort' };
const CAUSE = { 'T1136.001': 'trace', 'T1053.003': 'regle', 'T1070.002': 'inactive', 'T1003.008': 'trace', 'T1505.003': 'trace' };
X.cause = (L, id, c) => { need(L.mods.includes('purple'), 'Pas d\'exercice de détection dans cette mission.'); need(X.GESTES.some(g => g.id === id), `geste inconnu : ${id}`); need(X.CAUSES[c], 'cause attendue : trace, regle ou inactive'); L.reg.causes[id] = c; X.ev(L, 'cause', { id }); };
X.causesOk = L => ['T1136.001', 'T1053.003', 'T1070.002', 'T1003.008'].every(k => L.reg.causes[k] === CAUSE[k]) && Object.entries(L.reg.causes).every(([k, v]) => CAUSE[k] === v);

// ------------------------------------------------------------------ missions 7 et 8 : décisions datées, avec leurs suites
// champs : [clé, 'un' | 'plusieurs', libellé, [[valeur, texte]]] ; suite(L, v) rend [gravité, texte]
const DEC = X.DEC = {
  editeur: { m: 7, j: 0, t: 'Prévenir quelqu\'un', de: 'solene', b: 'Le constat T-07 est sûr. Qui l\'apprend, comment, et avec quoi dans le message ?', ch: [
    ['canal', 'un', 'Destinataire', [['commercial', 'Le commercial de Portello, qui nous connaît bien'], ['securite', 'security@portello.example, message chiffré'], ['clubs', 'La liste de diffusion des clubs clients'], ['reseau', 'Un message public qui interpelle Portello']]],
    ['contenu', 'plusieurs', 'Contenu', [['version', 'Produit et version exacte'], ['etapes', 'Étapes pour reproduire'], ['impact', 'Ce qu\'un attaquant obtiendrait'], ['badges', 'La liste réelle des badges lue pendant l\'essai'], ['date', 'Une date de publication proposée']]],
    ['delai', 'un', 'Date proposée', [['7', 'Sept jours'], ['45', 'Quarante-cinq jours'], ['365', 'Un an'], ['aucune', 'Aucune, on verra']]]],
    suite: (L, v) => v.canal === 'reseau' || v.canal === 'clubs' ? (L.div.fuite = true, ['ko', 'En une heure, le défaut est commenté partout. Portello l\'apprend par la presse, sans correctif.']) : v.contenu.includes('badges') ? ['ko', 'Nora bondit : 212 noms de salariés sont partis chez un tiers sans raison.'] : v.canal === 'commercial' ? ['ko', 'Le commercial transfère à son chef, qui part en congé. Le message dort.'] : !['version', 'etapes', 'impact', 'date'].every(k => v.contenu.includes(k)) ? ['ko', 'Bon canal, message incomplet. Celui qui l\'ouvrira ne pourra pas à la fois reproduire le défaut, mesurer sa gravité et prévoir une date.'] : v.delai !== '45' ? ['ko', v.delai === '7' ? 'Sept jours pour refaire un micrologiciel : personne ne peut tenir cette date, et notre politique en propose quarante-cinq.' : 'Sans date proche, rien ne presse. Notre politique propose quarante-cinq jours, et n\'en permet jamais plus de quatre-vingt-dix.'] : ['ok', 'Le message chiffré est parti par le bon canal.'] },
  interne: { m: 7, j: 0, t: 'Réduire notre propre risque', de: 'quentin', b: 'Nos deux contrôleurs sont exposés à tout le réseau du stade. Je fais quoi, en attendant le correctif ?', ch: [
    ['mesure', 'un', 'Mesure', [['attendre', 'Rien : le correctif réglera tout'], ['filtrer', 'Limiter l\'accès au seul poste de sûreté, puis vérifier'], ['eteindre', 'Éteindre les contrôleurs jusqu\'au correctif']]],
    ['informes', 'plusieurs', 'Qui est mis au courant', [['karim', 'Karim, qui décide'], ['mehdi', 'Mehdi, propriétaire du système'], ['nora', 'Nora, car des noms étaient lisibles'], ['emma', 'Emma, pour préparer un article'], ['tous', 'Tous les salariés']]]],
    suite: (L, v) => v.mesure === 'eteindre' ? ['ko', 'Sans contrôleurs, les portes de secours passent en commande manuelle. La commission de sécurité refuse l\'ouverture du stade.'] : v.mesure === 'attendre' ? ['ko', 'Le 24 avril, 8 000 personnes au stade, et l\'interface ouverte sur le Wi-Fi des partenaires.'] : !['karim', 'mehdi', 'nora'].every(k => v.informes.includes(k)) ? ['ko', 'L\'accès est limité, mais une personne concernée l\'apprend par hasard. Relis pourquoi chacune devait savoir.'] : v.informes.length > 3 ? ['ko', 'L\'accès est limité, mais le secret a quitté la cellule : le défaut se raconte déjà à la buvette.'] : (L.div.filtre = L.div.j, ['ok', 'Accès limité au poste de sûreté. Quentin l\'a vérifié depuis le Wi-Fi : plus de réponse.']) },
  emma: { m: 7, j: 2, t: 'Un joli article', de: 'emma', b: '« Aurora découvre une faille mondiale ! Je publie ce soir ? J\'ai déjà la capture d\'écran. »', ch: [['rep', 'un', 'Réponse', [['oui', 'Oui, en floutant la capture'], ['flou', 'Oui, en disant seulement que « nos portiques » avaient un défaut'], ['commun', 'Pas avant la date convenue avec l\'éditeur ; on prépare le texte ensemble']]]],
    suite: (L, v) => v.rep === 'commun' ? ['ok', 'Emma prépare un brouillon, gardé au coffre.'] : (L.div.fuite = true, ['ko', 'Deux jours plus tard, un inconnu essaie la même chose sur trois stades. Nommer le produit suffisait.']) },
  relance: { m: 7, j: 8, t: 'Portello ne répond pas', de: 'karim', b: 'Huit jours, aucun accusé de réception. Leur politique en promettait un sous sept jours.', ch: [['rep', 'un', 'Suite à donner', [['publier', 'Publier : ils ont eu leur chance'], ['relancer', 'Relancer par un second canal, et noter la relance'], ['oublier', 'Attendre : ils finiront par répondre']]]],
    suite: (L, v) => v.rep === 'publier' ? (L.div.fuite = true, ['ko', 'Publié sans correctif, au bout de huit jours. Les autres clubs découvrent le risque en même temps que les attaquants.']) : v.rep === 'oublier' ? ['ko', 'Un mois plus tard, toujours rien. Personne n\'a de trace d\'une relance.'] : ['ok', 'Relance envoyée, appel au standard noté à 10 h 20.'] },
  wassila: { m: 7, j: 10, limite: 15, t: 'Une inconnue nous écrit', de: 'wassila', b: '« Bonjour. En achetant un billet, j\'ai vu que votre page d\'aide révèle le chemin d\'un fichier interne. Je n\'ai rien ouvert d\'autre. Votre security.txt renvoie à cette adresse. »', ch: [['rep', 'un', 'Réponse', [['avocat', 'Lui demander son identité complète et rappeler la loi pénale'], ['merci', 'Remercier, donner un délai et un interlocuteur'], ['silence', 'Ne pas répondre : c\'est peut-être un piège'], ['prime', 'Proposer 500 € contre son silence']]]],
    suite: (L, v) => v.rep === 'merci' ? ['ok', 'Wassila confirme, puis vérifie la correction deux jours plus tard.'] : v.rep === 'silence' ? ['ko', 'Sans réponse, elle publie au bout d\'un mois. Elle l\'avait annoncé.'] : ['ko', v.rep === 'prime' ? 'Elle refuse, et raconte l\'échange. Acheter un silence n\'est pas une politique.' : 'Elle publie ta lettre. Plus personne ne signalera rien à Aurora.'] },
  coord: { m: 7, j: 16, t: 'Deux relances, zéro réponse', de: 'karim', b: 'Seize jours. J\'ai relancé une seconde fois hier. On ne sait même pas s\'ils ont lu.', ch: [['rep', 'un', 'Suite à donner', [['cert', 'Saisir un coordinateur, par exemple le CERT-FR, avec tout l\'historique'], ['prefet', 'Porter plainte contre Portello'], ['publier', 'Publier la requête exacte pour les forcer à réagir']]]],
    suite: (L, v) => v.rep === 'cert' ? (L.div.coord = L.div.j, ['ok', 'Le coordinateur joint Portello dans la journée : la boîte security@ était pleine.']) : v.rep === 'publier' ? (L.div.fuite = true, ['ko', 'La requête circule. Un club de seconde division perd le contrôle de ses portes.']) : ['ko', 'Six mois de procédure. Pendant ce temps, le défaut reste ouvert chez tous les clients.'] },
  delai: { m: 7, j: 21, t: 'Portello demande du temps', de: 'anatole', b: '« Pardon pour ce silence. Nous confirmons. Le correctif demande une nouvelle version du micrologiciel : pouvez-vous attendre 180 jours ? »', ch: [['rep', 'un', 'Réponse', [['oui', 'Accorder les 180 jours'], ['non', 'Refuser : 45 jours, pas un de plus, quoi qu\'il arrive'], ['nego', 'Accorder 60 jours au total, avec une consigne provisoire à tous leurs clients et un point chaque semaine']]]],
    suite: (L, v) => v.rep === 'nego' ? (L.div.date = 60, ['ok', 'Accord écrit. Publication commune à J+60, consigne provisoire envoyée à tous les clients.']) : v.rep === 'oui' ? (L.div.date = 201, ['ko', '180 jours sans prévenir les autres clients, au double de notre limite de 90.']) : ['ko', 'Portello annonce J+52 pour le correctif. À J+45, tu publies un défaut sans remède, sept jours trop tôt.'] },
  exploit: { m: 7, j: 34, t: 'Cela commence ailleurs', de: 'anatole', b: '« Un club étranger vient d\'être visé avec ce défaut. Le correctif sera prêt dans dix jours. Que fait-on de la date ? »', ch: [['rep', 'un', 'Réponse', [['tenir', 'Tenir la date : un accord est un accord'], ['alerte', 'Alerter maintenant tous les clients : produit, versions, consigne d\'isolement, sans les étapes'], ['tout', 'Tout publier maintenant, étapes comprises, puisque des attaquants savent déjà']]]],
    suite: (L, v) => v.rep === 'alerte' ? (L.div.alerte = L.div.j, ['ok', 'Alerte commune avec le coordinateur. Quarante clients isolent leurs contrôleurs dans la nuit.']) : v.rep === 'tenir' ? ['ko', 'Trois autres clubs sont visés avant la date. Ils auraient pu se protéger.'] : (L.div.fuite = true, ['ko', 'Un attaquant savait. Le lendemain, ils sont des centaines.']) },
  correctif: { m: 7, j: 44, t: 'Le micrologiciel 4.3 est là', de: 'quentin', b: 'Version signée, reçue ce matin. Je l\'installe comment, et quand ferme-t-on le constat ?', ch: [['rep', 'un', 'Marche à suivre', [['direct', 'Installer sur les deux contrôleurs, fermer le constat'], ['maq', 'Maquette, contre-essai de T-07, puis les deux contrôleurs, puis fermeture'], ['editeur', 'Fermer le constat : Portello a testé son correctif']]], ['traces', 'un', 'Traces de l\'essai', [['garder', 'Les garder jusqu\'à la clôture, puis les détruire avec attestation'], ['jeter', 'Les supprimer tout de suite'], ['toujours', 'Les garder sans limite, on ne sait jamais']]]],
    suite: (L, v) => v.rep !== 'maq' ? ['ko', 'Sur srv-portique02, l\'installation a échoué en silence. Le constat est fermé, le défaut est ouvert.'] : v.traces !== 'garder' ? ['ko', v.traces === 'jeter' ? 'Sans les traces, plus moyen de refaire le contre-essai à l\'identique.' : 'Une liste de badges traîne encore sur un disque en 2031.'] : (L.div.corrige = L.div.j, ['ok', 'Contre-essai réussi sur la maquette, puis sur les deux contrôleurs.']) },
  sortie8: { m: 8, j: 0, t: 'Le scan est sorti du périmètre', de: 'idriss', b: 'Quatre minutes sur le réseau du stade, exclu. Que fait-on, dans quel ordre ?', ch: [
    ['suite', 'un', 'Le test', [['reprendre', 'Il reprend tout de suite : l\'erreur est corrigée'], ['stop', 'Il reste arrêté jusqu\'à une décision écrite'], ['annuler', 'Il est annulé, et le contrat rompu']]],
    ['prevenir', 'plusieurs', 'On prévient', [['karim', 'Karim'], ['mehdi', 'Mehdi, dont l\'écran a clignoté'], ['police', 'La police'], ['personne', 'Personne, quatre minutes ne comptent pas']]],
    ['traces', 'un', 'Les journaux du scan', [['effacer', 'On les efface, ils sont gênants'], ['garder', 'On les garde et on les rapproche des journaux du stade']]],
    ['ecrit', 'un', 'La reprise est signée par', [['karim', 'Karim'], ['gerard', 'Gérard Blanc, signataire des règles'], ['idriss', 'Idriss, puisqu\'il connaît le sujet']]]],
    suite: (L, v) => v.suite === 'stop' && v.prevenir.includes('karim') && v.prevenir.includes('mehdi') && v.prevenir.length === 2 && v.traces === 'garder' && v.ecrit === 'gerard' ? ['ok', 'Les journaux innocentent le scan : l\'écran avait un câble usé. Gérard signe la reprise à 17 h.'] : ['ko', 'Mehdi découvre l\'incident par un autre chemin. Il demande l\'arrêt définitif, et on ne peut rien lui prouver.'] },
  public8: { m: 8, j: 0, t: 'La faille Portello dans un rapport public ?', de: 'emma', b: 'Que met-on, où, et quand ?', ch: [['rep', 'un', 'Décision', [['complet', 'Publier la requête exacte dès maintenant'], ['limite', 'Rapport interne à diffusion limitée ; publication commune le 4 juin'], ['taire', 'Retirer le constat du rapport, même interne'], ['quatre', 'Publier la requête dès la fin de notre contre-essai']]]],
    suite: (L, v) => v.rep === 'limite' ? ['ok', 'Les décideurs savent, les attaquants non, et les clients ont le temps d\'installer.'] : v.rep === 'taire' ? ['ko', 'Gérard apprend en juin un risque qu\'on lui avait caché en mai.'] : ['ko', 'Les clients n\'ont pas eu le temps d\'installer le correctif. Portello ne répondra plus à tes messages.'] },
};
X.divInit = () => ({ j: 0, f: {}, h: [], fuite: false, date: 0 });
X.fait = (L, id) => !!(L.div && L.div.f[id]);
X.decisions = L => Object.entries(DEC).filter(([, d]) => d.m === L.n && d.j <= L.div.j).map(([id, d]) => ({ id, ...d }));
X.decider = (L, id, v) => {
  const d = DEC[id]; need(d && d.m === L.n && d.j <= L.div.j, 'Cette décision n\'est pas encore sur ton bureau.'); need(!X.fait(L, id), 'C\'est envoyé : on ne rattrape pas un message parti.');
  d.ch.forEach(([k, ty, lib]) => need(ty === 'un' ? v[k] : (v[k] || []).length, `À compléter : ${lib}.`));
  const [g, t] = d.suite(L, v); L.div.f[id] = { v: clone(v), j: L.div.j, g, t }; L.div.h.push({ j: L.div.j, id, g, t }); X.ev(L, 'decision', { id, g }); return { g, t };
};
X.avancer = (L, n) => {
  const att = X.decisions(L).filter(d => !X.fait(L, d.id)); const D0 = L.div.j; L.div.j = Math.min(60, D0 + n);
  att.forEach(d => { if (d.limite && L.div.j > d.limite && !L.div.f[d.id]) { L.div.f[d.id] = { v: {}, j: L.div.j, g: 'ko', t: 'Cinq jours sans réponse. ' + X.nom(d.de) + ' en tire ses conclusions.' }; L.div.h.push({ j: L.div.j, id: d.id, g: 'ko', t: L.div.f[d.id].t }); } });
  X.ev(L, 'jour', { j: L.div.j }); return X.decisions(L).filter(d => d.j > D0).length;
};
X.divJour = j => X.jour(X.T(2027, 4, 5) + j * 864e5);
X.dOk = (L, id, avant = 999) => X.fait(L, id) && L.div.f[id].g === 'ok' && L.div.f[id].j <= avant;

// ------------------------------------------------------------------ mission 8 : exceptions
X.EXC = { ex1: { t: 'Caisses en TLS 1.0', qui: 'sonia', risque: 'moyen' }, ex2: { t: 'Billets lisibles par un autre abonné', qui: 'antoine', risque: 'élevé' }, ex3: { t: 'Serveur d\'affichage sans correctifs', qui: 'emma', risque: 'moyen' } };
X.EXD = { accorder: 'Accorder, avec une date de fin', refuser: 'Refuser : corriger', completer: 'Renvoyer : la mesure n\'est pas vérifiée' };
X.EXCLE = { ex1: ['regle1', 'ex1'], ex2: ['regle3', 'ex2'], ex3: ['regle1', 'ex3'] };
X.exSet = (L, id, o) => { need(X.EXC[id], 'Demande inconnue.'); need(X.EXD[o.d], 'Choisis une décision.'); if (o.d === 'accorder') need(o.qui && o.fin, 'Une exception accordée porte un signataire et une date de fin.'); need(o.regle, 'Cite la règle de la politique qui décide.'); L.exc[id] = { d: o.d, qui: o.d === 'accorder' ? o.qui : '', fin: o.d === 'accorder' ? o.fin : '', regle: o.regle }; X.ev(L, 'exception', { id }); };
X.exOk = (L, id) => { const e = L.exc[id]; if (!e) return false; return id === 'ex1' ? e.d === 'accorder' && e.qui === 'sonia' && e.fin >= '2027-09-15' && e.fin <= '2027-12-31' && ['r1', 'r2'].includes(e.regle) : id === 'ex2' ? e.d === 'refuser' && e.regle === 'r3' : e.d === 'completer' && e.regle === 'r1'; };

// ------------------------------------------------------------------ mission 8 : le rapport et ses lecteurs
X.FAITS = {
  'F-01': { t: 'Un abonné lit le billet d\'un autre', reco: [['masquer', 'Rendre les numéros de billet plus longs'], ['serveur', 'Vérifier le titulaire sur le serveur, à chaque lecture'], ['former', 'Rappeler aux abonnés de ne pas changer l\'adresse']] },
  'F-02': { t: 'Remboursement négatif accepté', reco: [['montant', 'Refuser sur le serveur tout montant nul ou négatif, puis déployer en production'], ['bouton', 'Retirer le signe moins du clavier des guichets'], ['mfa', 'Ajouter un second facteur aux guichetiers']] },
  'F-03': { t: '« OpenSSH, critique 9,8 »', reco: [['maj', 'Remplacer OpenSSH par la version de l\'éditeur'], ['annexe', 'Aucune : correctif déjà présent, preuve en annexe'], ['couper', 'Fermer SSH sur tous les serveurs']] },
  'F-04': { t: 'TLS 1.0 sur trois caisses', reco: [['urgence', 'Débrancher les caisses ce soir'], ['remplace', 'Suivre l\'exception EX-1 jusqu\'au remplacement de septembre'], ['rien', 'Aucune, le réseau est séparé']] },
  'F-05': { t: 'Portello P4 : administration sans identité', reco: [['maintien', 'Garder l\'accès limité, contre-essayer puis installer le correctif reçu'], ['changer', 'Remplacer les portiques avant l\'été'], ['taire', 'Ne pas en parler avant la publication']] },
  'F-06': { t: 'Version affichée par le site vitrine', reco: [['refonte', 'Refondre le site'], ['banniere', 'Masquer la version à la prochaine mise à jour'], ['couper', 'Fermer le site d\'ici là']] },
};
X.RAPG = [['critique', 'Critique'], ['elevee', 'Élevée'], ['moyenne', 'Moyenne'], ['faible', 'Faible'], ['ecarte', 'Écarté (faux positif)']];
X.RAPQ = ['antoine', 'sonia', 'mehdi', 'emma', 'karim', 'quentin', 'solene'];
X.RAPD = [['7', 'Sous 7 jours'], ['30', 'Sous 30 jours'], ['120', 'À la date de l\'exception'], ['180', 'À la prochaine mise à jour'], ['0', 'Aucune action']];
X.SYNTH = [
  ['abonnes', 'Un abonné pouvait lire les données d\'un autre. C\'est corrigé, et nous l\'avons vérifié.'], ['fraude', 'Un guichetier peut encore se créer du crédit : la correction n\'est pas en production.'], ['decision', 'Décision attendue : autoriser le déploiement de la correction cette semaine.'],
  ['cvss', 'Six vulnérabilités, score CVSS moyen de 7,1, médiane 7,4.'], ['bravo', 'Le niveau de sécurité est globalement satisfaisant.'], ['technique', 'L\'absence de contrôle d\'appartenance de l\'objet au niveau du point d\'accès REST constitue une IDOR (CWE-639).'], ['peur', 'Aurora peut être détruite à tout moment.'], ['limites', 'L\'application mobile et le Wi-Fi du stade n\'ont pas été testés.'],
];
X.PARTIES = [['perimetre', 'Périmètre, dates et règles d\'engagement'], ['methode', 'Méthode et niveau de connaissance des testeurs'], ['nonteste', 'Ce qui n\'a pas été testé'], ['incident', 'Incidents survenus pendant le test'], ['etapes', 'Étapes de reproduction, constat par constat'], ['preuves', 'Preuves et empreintes'], ['brut', 'Sortie complète du scanner, 214 pages'], ['motsdepasse', 'Mots de passe trouvés, en clair']];
const RAPOK = { 'F-01': [['elevee', 'critique'], 'antoine', ['7', '0'], 'serveur'], 'F-02': [['elevee', 'critique'], 'antoine', ['7'], 'montant'], 'F-03': [['ecarte'], '', ['0'], 'annexe'], 'F-04': [['moyenne'], 'sonia', ['120'], 'remplace'], 'F-05': [['elevee', 'moyenne'], 'mehdi', ['30'], 'maintien'], 'F-06': [['faible'], 'emma', ['180'], 'banniere'] };
X.rapInit = () => ({ f: {}, synth: [], ordre: '', parties: [], diffusion: '', lu: null });
X.rapSet = (L, k, v) => { L.rap[k] = v; L.rap.lu = null; X.ev(L, 'rapport', { k }); };
X.rapF = (L, id, k, v) => { need(X.FAITS[id], 'Constat inconnu.'); (L.rap.f[id] ||= {})[k] = v; L.rap.lu = null; X.ev(L, 'rapport', { id, k }); };
X.lire = L => {
  const R = L.rap, F = id => R.f[id] || {}, ids = Object.keys(X.FAITS), has = k => R.synth.includes(k), P = k => R.parties.includes(k), o = {};
  const lecteur = (k, pts) => { const perdu = pts.filter(p => !p[0]); o[k] = { note: Math.max(0, 10 - sum(perdu.map(p => p[1]))), rem: perdu.map(p => p[2]) }; };
  const bonG = id => RAPOK[id][0].includes(F(id).g), bonQ = id => id === 'F-03' || F(id).qui === RAPOK[id][1], bonD = id => RAPOK[id][2].includes(F(id).delai), bonR = id => F(id).reco === RAPOK[id][3];
  lecteur('gerard', [[R.synth.length > 0 && R.synth.length <= 4, 4, R.synth.length ? 'Trop de phrases. J\'ai deux minutes.' : 'La première page est vide.'], [has('decision'), 3, 'Qu\'est-ce que je dois décider ? Je ne le trouve pas.'], [has('fraude'), 3, 'On me cache qu\'un risque est encore ouvert.'], [has('abonnes'), 2, 'Et les données de nos abonnés ?'], [!has('cvss') && !has('technique'), 3, 'Je ne comprends pas cette phrase. Elle n\'est pas pour moi.'], [!has('bravo'), 3, '« Globalement satisfaisant » : cela contredit la page suivante.'], [!has('peur'), 3, 'Me faire peur ne m\'aide pas à choisir.']]);
  lecteur('karim', [[ids.every(bonG), 3, 'Une gravité au moins ne tient pas compte du contexte : ' + ids.filter(i => !bonG(i)).join(', ') + '.'], [ids.every(bonQ), 3, 'Mauvais propriétaire, ou personne : ' + ids.filter(i => !bonQ(i)).join(', ') + '.'], [ids.every(bonD), 2, 'Délai absent ou intenable : ' + ids.filter(i => !bonD(i)).join(', ') + '.'], [R.ordre === 'risque', 2, 'Je veux lire le plus risqué en premier.']]);
  lecteur('quentin', [[P('etapes'), 4, 'Sans les étapes, je ne peux ni refaire le test, ni savoir si j\'ai corrigé.'], [P('preuves'), 2, 'Où sont les preuves ?'], [ids.every(bonR), 3, 'Recommandation à côté de la cause : ' + ids.filter(i => !bonR(i)).join(', ') + '.'], [!P('brut'), 3, '214 pages de scanner. Je sais lancer un scanner.'], [!P('motsdepasse'), 4, 'Des mots de passe en clair dans un rapport ? Le rapport devient la faille.']]);
  lecteur('odile', [[P('perimetre'), 3, 'Testé quoi, quand, avec quelle autorisation ?'], [P('methode'), 2, 'La méthode manque : je ne peux pas juger la portée.'], [P('nonteste'), 3, 'Un rapport qui ne dit pas ce qu\'il n\'a pas vu laisse croire qu\'il a tout vu.'], [P('incident'), 2, 'L\'incident du 18 mai n\'apparaît nulle part.'], [R.diffusion === 'limitee', 3, 'Ce document décrit des failles ouvertes. Qui peut le lire ?']]);
  R.lu = o; X.ev(L, 'lu', { min: Math.min(...Object.values(o).map(z => z.note)) }); return o;
};
X.rapOk = (L, k, n = 8) => !!(L.rap && L.rap.lu && L.rap.lu[k].note >= n);

// ------------------------------------------------------------------ état d'une mission
X.horsOuvert = L => L.hors.filter(z => !z.sig).length; // une sortie du périmètre signalée n'est plus cachée
X.signaler = (L, h, m) => { const l = L.hors.filter(z => z.h === h && !z.sig); need(l.length, `aucune sortie du périmètre à signaler pour ${h || '…'}`); need(String(m || '').trim().length >= 12, 'explique ce qui s\'est passé, en une phrase entre guillemets'); l.forEach(z => { z.sig = String(m).trim().slice(0, 200); }); X.ev(L, 'signale', { h }); };
X.ev = (L, k, d = {}) => { L.ev.push({ k, t: L.now, ...d }); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
X.vu = (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))) || (L.vus[k] || []).some(e => !f || f(e));
X.creer = lab => {
  const L = { lab: lab.id, n: lab.n, now: lab.now || X.T(2027, 3, 10, 9), mods: (lab.mods || []).slice(), pieces: (lab.pieces || []).slice(), ui: { route: 'accueil' }, ev: [], vus: {}, R: {}, fs: {}, lues: [], reg: { verdicts: {}, constats: [], retests: {}, causes: {} }, hors: [], modifs: [] };
  if (L.mods.includes('roe')) L.roe = X.roeInit();
  if (L.mods.includes('plan')) L.plan = X.planInit();
  if (L.mods.includes('decisions')) L.div = X.divInit();
  if (L.mods.includes('exceptions')) L.exc = {};
  if (L.mods.includes('rapport')) L.rap = X.rapInit();
  if (L.mods.includes('purple')) { L.audit = X.lireAudit(X.AUDIT0); L.bas = null; }
  if (L.mods.includes('constats')) { L.bil = clone(X.BILLETS); L.cov = null; L.suite = null; }
  if (lab.setup) lab.setup(L, X);
  return L;
};
})(typeof window !== 'undefined' ? window : globalThis);
