/* L'Odyssée BGP — plan pédagogique.
   Règle d'or : aucune notion n'est évaluée avant d'avoir été montrée. Les « intuitions » (try:true) sont des paris sans pénalité. */
(function (G) {
'use strict';
G.COURSE = {
  termBanner: 'IOS simulé (BGP-4). Tape « ? » pour l\'aide, Tab pour compléter.',
  ach: [['bgp-adj', 'Premier voisin', 'Établir ta première session eBGP'], ['bgp-ibgp', 'Diplomate interne', 'Réparer une session iBGP et son next-hop'], ['bgp-prepend', 'Maître des entrées', 'Faire basculer le trafic entrant par prepending'], ['bgp-transit', 'Bon citoyen', 'Empêcher Aurora de devenir un transit'], ['bgp-final', 'La nuit BGP', 'Vaincre le boss final du cours BGP']],
  missionAch: { 'bgp-1': 'bgp-adj', 'bgp-3': 'bgp-ibgp', 'bgp-5': 'bgp-prepend', 'bgp-6': 'bgp-transit', 'bgp-7': 'bgp-final' },
};
const say = (t, b, o = {}) => ({ k: 'say', t, b, ...o });
const quiz = (q, o, a, e, x = {}) => ({ k: 'quiz', q, o, a, e, ...x });
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
const recap = pts => ({ k: 'recap', pts });
const cfg = s => `<pre class="cfgx">${s}</pre>`;
const P = (w, lp, as, o = 'i', x = {}) => ({ w, lp, as, o, ...x });

G.CHAPTERS = [
// =================================================================== 0
{ id: 'c0', name: 'Prologue', title: 'Les îles', mins: 8,
  pitch: 'Internet n\'est pas un réseau : c\'est un archipel de réseaux qui se parlent.',
  learn: ['Ce qu\'est un système autonome (AS)', 'Pourquoi OSPF ne suffit pas entre entreprises', 'L\'idée du « vecteur de chemins »'],
  scenes: [
  say('Un archipel', `<p>Ton entreprise, ton opérateur, Google, la Banque de France : chacun gère son propre réseau, avec ses propres règles. Chacun de ces réseaux s'appelle un <b>système autonome</b> (<b>AS</b>, Autonomous System).</p><p>Il y en a plus de <b>75 000</b> sur Internet. Chacun porte un numéro unique, l'<b>ASN</b>, attribué par un registre (en Europe : le <b>RIPE NCC</b>). Les numéros 64512 à 65534 sont <b>privés</b>, comme les adresses 10.x.</p>`),
  quiz('Intuition : pourquoi ne pas faire tourner un seul grand OSPF sur tout Internet ?', ['OSPF est trop lent', 'Personne ne veut que des inconnus voient et influencent sa topologie interne', 'OSPF ne gère pas IPv4'], 1, 'Exactement : entre organisations, on veut échanger des <b>routes</b>, pas sa topologie, et garder le <b>contrôle</b> sur ce qu\'on accepte et ce qu\'on annonce. Il faut donc un autre protocole.', { try: true }),
  say('BGP, la langue des îles', `<p><b>BGP</b> (Border Gateway Protocol, version 4) est le protocole qui relie les AS. C'est le seul utilisé entre opérateurs sur Internet.</p><div class="duo"><div><h4>IGP (OSPF, IS-IS)</h4><p>À l'intérieur d'un AS. Objectif : le chemin le plus <b>rapide</b>. Tout le monde se fait confiance.</p></div><div><h4>EGP (BGP)</h4><p>Entre AS. Objectif : appliquer des <b>politiques</b> (coût, contrats, sécurité). Personne ne fait confiance à personne.</p></div></div>`),
  say('Le vecteur de chemins', `<p>OSPF connaît toute la carte. BGP, lui, ne connaît que des <b>chemins d'AS</b> : « pour joindre 203.0.113.0/24, passe par AS 64500, puis AS 65001 ».</p><p>Cette liste s'appelle l'<b>AS_PATH</b>. Chaque AS qui transmet une annonce ajoute <b>son numéro devant</b>. C'est pour ça qu'on dit que BGP est un protocole à <b>vecteur de chemins</b> (path-vector).</p>`),
  game('islands', 'Propage l\'annonce', 'Aurora (AS 65001) vient d\'obtenir son bloc 203.0.113.0/24. Fais-le connaître à tout l\'archipel.'),
  quiz('AS 64999 reçoit une annonce dont l\'AS_PATH est « 64500 64999 65001 ». Que fait-il ?', ['Il l\'accepte : le chemin est valide', 'Il la rejette : son propre numéro y figure, ce serait une boucle', 'Il retire 64999 et la garde'], 1, 'Un AS qui voit son propre ASN dans l\'AS_PATH rejette l\'annonce. C\'est le mécanisme anti-boucle de BGP.'),
  recap(['Un AS = un réseau sous une même administration, avec un ASN unique.', 'BGP relie les AS ; OSPF et IS-IS restent à l\'intérieur.', 'BGP échange des chemins d\'AS (AS_PATH), pas une carte.', 'Un AS rejette une annonce qui contient déjà son ASN : pas de boucle.']),
  ],
  cards: [['Qu\'est-ce qu\'un AS ?', 'Un ensemble de réseaux sous une même administration et une même politique de routage, identifié par un ASN.'], ['Plage d\'ASN privés (16 bits) ?', '64512 à 65534.'], ['Comment BGP évite-t-il les boucles entre AS ?', 'Un AS rejette toute annonce dont l\'AS_PATH contient son propre ASN.'], ['IGP ou BGP : lequel optimise des politiques ?', 'BGP. Un IGP cherche le chemin le plus court ; BGP applique des politiques.']] },
// =================================================================== 1
{ id: 'c1', name: 'Chapitre 1', title: 'La poignée de main', mins: 12,
  pitch: 'Avant d\'échanger une seule route, deux routeurs doivent devenir voisins.',
  learn: ['BGP voyage sur TCP 179', 'Les quatre messages BGP', 'Les états de la session, d\'Idle à Established'],
  scenes: [
  say('Un protocole bavard mais poli', `<p>Contrairement à OSPF, BGP ne découvre <b>personne</b> tout seul : chaque voisin (<b>peer</b>) est configuré à la main, avec son adresse et son AS.</p><p>Et BGP ne fabrique pas son propre transport : il ouvre une connexion <b>TCP sur le port 179</b>. TCP garantit que rien ne se perd ; BGP n'a plus qu'à envoyer les <b>changements</b>, sans rafraîchissement périodique.</p>`),
  quiz('Deux routeurs eBGP se voient, mais un pare-feu entre eux bloque TCP 179. Que se passe-t-il ?', ['La session monte quand même, en UDP', 'La session ne s\'établit jamais', 'Elle monte, mais sans routes'], 1, 'Pas de TCP 179, pas de BGP. C\'est une cause classique de session bloquée.'),
  say('Quatre messages', `<div class="idgrid"><div><b>OPEN</b><span>« Je suis AS 65001, mon identifiant est 1.1.1.1, je propose un hold time de 180 s. »</span></div><div><b>KEEPALIVE</b><span>« Toujours là. » Toutes les 60 s ; sans nouvelles pendant le hold time (180 s), la session tombe.</span></div><div><b>UPDATE</b><span>« Voici de nouvelles routes, avec leurs attributs » ou « retire celles-ci ».</span></div><div><b>NOTIFICATION</b><span>« Erreur, je ferme. » Avec un code : mauvais AS, hold time expiré…</span></div></div>`),
  game('exchange', 'Rejoue l\'ouverture', 'De la connexion TCP aux premières routes.', { names: ['R1 · AS 65001', 'ISP1 · AS 64500'], steps: [
    { from: 0, label: 'TCP SYN → port 179', detail: 'État : Connect', text: 'R1 tente d\'ouvrir une connexion TCP vers 192.0.2.1:179. Si elle échoue, il passe en <b>Active</b> et réessaie.' },
    { from: 0, label: 'OPEN', detail: 'AS 65001 · BGP ID 1.1.1.1 · hold 180', text: 'Connexion TCP ouverte : R1 envoie son OPEN et passe en <b>OpenSent</b>.' },
    { from: 1, label: 'OPEN', detail: 'AS 64500 · BGP ID 9.9.9.1 · hold 180', text: 'ISP1 vérifie que R1 est bien dans l\'AS qu\'il attend. S\'il attendait 65002 : NOTIFICATION « peer in wrong AS ». Sinon, il répond avec son propre OPEN.' },
    { from: 0, label: 'KEEPALIVE', detail: 'État : OpenConfirm → Established', text: 'Chacun confirme l\'OPEN de l\'autre par un KEEPALIVE. La session est <b>Established</b>.' },
    { from: 1, label: 'UPDATE', detail: '198.18.0.0/24 · AS_PATH 64500 · NEXT_HOP 192.0.2.1', text: 'Les routes commencent à arriver. Ensuite, seuls les changements seront envoyés.' },
  ] }),
  game('order', 'La machine à états', 'Remets les états d\'une session BGP dans l\'ordre.', { items: ['Idle', 'Connect', 'OpenSent', 'OpenConfirm', 'Established'] }),
  say('Le piège de « Active »', `<p>En anglais, « active » sonne bien. En BGP, c'est l'inverse : l'état <b>Active</b> signifie que le routeur <b>n'arrive pas</b> à établir la connexion TCP et réessaie.</p><p>Une session qui oscille entre Idle et Active pointe presque toujours vers : une mauvaise adresse de voisin, pas de route vers lui, TCP 179 filtré, ou un mot de passe MD5 différent.</p><p>Ce mot de passe protège la session TCP contre l'injection de faux segments. Il se configure des deux côtés, à l'identique :</p>${cfg('router bgp 65001\n neighbor 192.0.2.1 password Un-Secret-Partag3')}<p>S'il diffère, TCP rejette chaque segment et le journal affiche <code>%TCP-6-BADAUTH</code>.</p>`),
  quiz('« show ip bgp summary » affiche « Active » pour un voisin. Qu\'en conclus-tu ?', ['Tout va bien, la session travaille', 'La connexion TCP ne s\'établit pas : vérifie l\'adresse, la route et le filtrage', 'Le voisin envoie trop de routes'], 1, 'Active = échec TCP en boucle. Quand tout va bien, la colonne affiche un <b>nombre de préfixes reçus</b>.'),
  recap(['Voisins configurés à la main, transport TCP 179.', 'Messages : OPEN, KEEPALIVE (60 s), UPDATE, NOTIFICATION. Hold time 180 s.', 'États : Idle → Connect → (Active) → OpenSent → OpenConfirm → Established.', '« Active » = la session n\'arrive PAS à monter.']),
  ],
  cards: [['Port de BGP ?', 'TCP 179.'], ['Les 4 messages BGP ?', 'OPEN, KEEPALIVE, UPDATE, NOTIFICATION.'], ['Que signifie l\'état Active ?', 'Le routeur tente d\'établir la connexion TCP et échoue : la session n\'est pas montée.'], ['Keepalive et hold time par défaut (Cisco) ?', '60 s et 180 s.'], ['Que contient un OPEN ?', 'Version, ASN, hold time, BGP identifier (router-id), capacités.']] },
// =================================================================== 2
{ id: 'c2', name: 'Chapitre 2', title: 'Annoncer son réseau', mins: 18,
  pitch: 'Ta première session eBGP, et le piège que tout le monde rencontre.',
  learn: ['Configurer une session eBGP', 'La commande network et sa règle stricte', 'Lire show ip bgp'],
  scenes: [
  say('Trois lignes', `<p>Une session eBGP minimale tient en trois commandes :</p>${cfg('router bgp 65001                       <span class="cm">! mon AS</span>\n neighbor 192.0.2.1 remote-as 64500     <span class="cm">! le voisin et SON AS</span>\n network 203.0.113.0 mask 255.255.255.0 <span class="cm">! ce que j\'annonce</span>')}<p><b>remote-as</b> différent du tien : c'est de l'<b>eBGP</b> (externe). Identique : de l'<b>iBGP</b> (interne, chapitre 5).</p>`),
  say('La règle de network', `<p>Piège n°1 de BGP : <code>network</code> n'<b>invente</b> rien. Il annonce un préfixe <b>seulement s'il existe exactement</b> (même réseau, même masque) dans la table de routage.</p><p>Tu veux annoncer un agrégat (un /23 alors que tu n'as que deux /24) ? On crée une route statique vers <b>Null0</b> : elle met le /23 dans la table, et ne sert jamais vraiment, car les /24, plus précis, gagnent toujours.</p>${cfg('ip route 203.0.112.0 255.255.254.0 Null0\nrouter bgp 65001\n network 203.0.112.0 mask 255.255.254.0')}`),
  game('pick', 'Annoncé ou pas ?', 'La table de routage contient : 203.0.113.0/24 (Lo1) et 10.0.0.0/8 (statique).', { rounds: [
    { p: '<code>network 203.0.113.0 mask 255.255.255.0</code>', o: ['Annoncé', 'Pas annoncé'], a: 0, w: 'Correspondance exacte : annoncé.' },
    { p: '<code>network 203.0.112.0 mask 255.255.254.0</code>', o: ['Annoncé', 'Pas annoncé'], a: 1, w: 'Aucun /23 dans la table. Il faudrait une statique vers Null0.' },
    { p: '<code>network 10.1.0.0 mask 255.255.0.0</code>', o: ['Annoncé', 'Pas annoncé'], a: 1, w: '10.1.0.0/16 n\'existe pas en tant que tel : il n\'y a que le /8.' },
    { p: '<code>network 203.0.113.0</code> (sans mask)', o: ['Annoncé', 'Pas annoncé'], a: 0, w: 'Sans mask, IOS prend le masque de classe : 203.x est une classe C, donc /24. Ça tombe juste… mais précise toujours le masque.' },
  ] }),
  say('Lire la table BGP', `${cfg(` <b>*></b>  198.18.0.0/24    192.0.2.1          0             0 <b>64500 i</b>\n <b>*></b>  203.0.113.0/24   0.0.0.0            0         32768 <b>i</b>`)}<ul><li><b>*</b> : le chemin est <b>valide</b> (next-hop joignable). <b>></b> : c'est le <b>meilleur</b>.</li><li><b>Next Hop 0.0.0.0</b> : route créée localement.</li><li><b>Weight 32768</b> : valeur donnée par Cisco aux routes locales.</li><li><b>Path</b> : l'AS_PATH, puis l'<b>origin</b> (<code>i</code> = IGP, c'est-à-dire via network ; <code>?</code> = incomplete, via redistribution).</li></ul>`),
  quiz('Une ligne de « show ip bgp » commence par « * » sans « > ». Que signifie-t-elle ?', ['Le chemin est invalide', 'Le chemin est valide mais un autre a été préféré', 'La route est supprimée'], 1, '* = valide, > = meilleur. Un « * » seul est un chemin de secours.'),
  mission('bgp-1', 'Mission 1 : première session', 'Monte la session avec l\'opérateur et annonce ton bloc.'),
  mission('bgp-2', 'Mission 2 : pourquoi personne ne me voit ?', 'Deux erreurs de stagiaire : à toi de les trouver.'),
  recap(['router bgp <ASN>, neighbor <ip> remote-as <ASN>, network <préfixe> mask <masque>.', 'network exige une correspondance EXACTE dans la table de routage.', 'Agrégat : statique vers Null0 + network.', '*> = valide et meilleur. Next-hop 0.0.0.0 = local.']),
  ],
  cards: [['Condition pour qu\'une commande network annonce un préfixe ?', 'Le préfixe doit exister exactement (même masque) dans la table de routage.'], ['Pourquoi une statique vers Null0 en BGP ?', 'Pour faire exister un agrégat dans la table de routage afin de pouvoir l\'annoncer.'], ['Que signifie « *> » ?', 'Chemin valide (*) et meilleur (>).'], ['Origin « i » contre « ? »', 'i : annoncé par network (IGP). ? : incomplete, issu d\'une redistribution.'], ['eBGP ou iBGP ?', 'remote-as différent de son AS : eBGP. Identique : iBGP.']] },
// =================================================================== 3
{ id: 'c3', name: 'Chapitre 3', title: 'Les attributs', mins: 14,
  pitch: 'Chaque route BGP voyage avec une étiquette. C\'est elle qui fait tout.',
  learn: ['AS_PATH, NEXT_HOP, ORIGIN', 'LOCAL_PREF et MED', 'WEIGHT, spécifique à Cisco'],
  scenes: [
  say('Une route, une fiche', `<p>Une annonce BGP, c'est un <b>préfixe</b> accompagné d'<b>attributs</b>. Trois sont toujours présents :</p><div class="idgrid"><div><b>AS_PATH</b><span>La liste des AS traversés. Sert à éviter les boucles et à préférer les chemins courts.</span></div><div><b>NEXT_HOP</b><span>L'adresse IP à laquelle envoyer le trafic. En eBGP : l'adresse du voisin qui annonce.</span></div><div><b>ORIGIN</b><span>Comment la route est entrée dans BGP : i (network), ? (redistribution), e (historique).</span></div></div>`),
  say('Deux leviers de politique', `<div class="duo"><div><h4>LOCAL_PREF</h4><p>« Par où <b>je sors</b> ». Valeur partagée entre tous les routeurs de <b>mon</b> AS, jamais envoyée à l'extérieur. <b>Plus haute = préférée</b>. Défaut : 100.</p></div><div><h4>MED</h4><p>« Par où <b>entrer chez moi</b> ». Suggestion envoyée à un AS voisin qui a plusieurs liens avec toi. <b>Plus basse = préférée</b>. Il peut l'ignorer.</p></div></div>`),
  say('WEIGHT, l\'attribut maison', `<p>Cisco ajoute le <b>weight</b> : il ne quitte <b>jamais le routeur</b> et passe avant tout le reste. <b>Plus haut = préféré</b>. Défaut 0, et 32768 pour les routes locales.</p><p>Pratique pour forcer un choix sur un seul routeur ; pour une politique d'AS, on utilise LOCAL_PREF.</p>`),
  game('sort', 'Plus haut ou plus bas ?', 'Pour chaque attribut, quelle valeur gagne ?', { cats: ['Plus haut gagne', 'Plus bas / plus court gagne'], items: [['WEIGHT', 0, 'Le plus haut gagne, et il ne quitte jamais le routeur.'], ['LOCAL_PREF', 0, 'Le plus haut gagne, dans tout l\'AS.'], ['AS_PATH', 1, 'Le chemin le plus court gagne.'], ['MED', 1, 'Comme une métrique : la plus basse gagne.'], ['ORIGIN', 1, 'i (0) avant e (1) avant ? (2).']] }),
  game('match', 'Qui voit quoi ?', 'Associe chaque attribut à sa portée.', { pairs: [['WEIGHT', 'Le routeur seul'], ['LOCAL_PREF', 'Tous les routeurs de mon AS'], ['MED', 'L\'AS voisin, pour choisir son entrée chez moi'], ['AS_PATH', 'Tout Internet']] }),
  quiz('Tu veux que ton AS entier préfère sortir par le routeur R1. Quel attribut ?', ['WEIGHT sur R1', 'LOCAL_PREF plus haute sur les routes apprises par R1', 'MED plus bas'], 1, 'LOCAL_PREF est partagé en iBGP : tous tes routeurs suivent. Le weight ne quitte pas R1.'),
  recap(['Attributs obligatoires : AS_PATH, NEXT_HOP, ORIGIN.', 'LOCAL_PREF : sortie de mon AS, plus haute gagne, défaut 100.', 'MED : entrée suggérée au voisin, plus basse gagne.', 'WEIGHT (Cisco) : local au routeur, plus haut gagne.']),
  ],
  cards: [['LOCAL_PREF : plus haute ou plus basse ?', 'Plus haute gagne. Défaut 100. Partagée dans l\'AS seulement.'], ['MED : plus haute ou plus basse ?', 'Plus basse gagne. Envoyée à l\'AS voisin.'], ['Portée du weight ?', 'Le routeur local uniquement (spécifique Cisco).'], ['Les 3 attributs obligatoires ?', 'AS_PATH, NEXT_HOP, ORIGIN.'], ['Ordre de préférence de l\'ORIGIN ?', 'i (IGP) < e (EGP) < ? (incomplete).']] },
// =================================================================== 4
{ id: 'c4', name: 'Chapitre 4', title: 'Le grand tournoi', mins: 14,
  pitch: 'Plusieurs chemins pour le même réseau : un seul gagne. Voici l\'arbitre.',
  learn: ['L\'algorithme de meilleur chemin, dans l\'ordre', 'Un moyen mnémotechnique', 'Lire qui gagne et pourquoi'],
  scenes: [
  say('L\'arbitre', `<p>Quand un routeur connaît plusieurs chemins <b>valides</b> pour un même préfixe, il les compare critère par critère. <b>Le premier critère qui départage gagne</b> ; les suivants ne sont même pas regardés.</p><ol class="must"><li><b>W</b>eight le plus haut</li><li><b>L</b>ocal-pref la plus haute</li><li>Route <b>O</b>riginée localement</li><li><b>A</b>S_PATH le plus court</li><li><b>O</b>rigin le plus bas (i, e, ?)</li><li><b>M</b>ED le plus bas</li><li><b>e</b>BGP préféré à iBGP</li><li>IGP le plus proche du next-hop</li><li><b>R</b>outer-ID le plus bas</li></ol>`),
  say('Pour s\'en souvenir', `<p>Une phrase : <b>« We Love Oranges AS Oranges Mean Pure Refreshment »</b>.</p><p><b>W</b>eight, <b>L</b>ocal-pref, <b>O</b>riginate, <b>AS</b> path, <b>O</b>rigin, <b>M</b>ED, <b>P</b>aths (eBGP avant iBGP), <b>R</b>outer-ID. En français, retiens au moins l'ordre des trois grands : <b>weight, local-pref, longueur d'AS_PATH</b>.</p>`),
  game('order', 'Remets l\'arbitre en ordre', 'Les critères principaux, du premier au dernier.', { items: ['Weight', 'Local-pref', 'Originé localement', 'Longueur d\'AS_PATH', 'Origin', 'MED', 'eBGP avant iBGP', 'Router-ID'] }),
  game('duel', 'Duels', 'Cinq duels entre deux chemins pour 198.18.0.0/24. Le critère décisif s\'allume après ta réponse.', { rounds: [
    { A: P(0, 100, '64500 64999'), B: P(0, 100, '64510 64700 64999'), a: 0, k: 'as', w: 'Même weight, même local-pref : l\'AS_PATH le plus court gagne (2 contre 3).' },
    { A: P(0, 100, '64500 64999'), B: P(0, 200, '64510 64700 64999'), a: 1, k: 'lp', w: 'Local-pref passe AVANT l\'AS_PATH : 200 l\'emporte, même avec un chemin plus long.' },
    { A: P(50, 100, '64500 64700 64800 64999'), B: P(0, 300, '64510 64999'), a: 0, k: 'w', w: 'Le weight est regardé en premier, avant tout le reste.' },
    { A: P(0, 100, '64500 64999', '?'), B: P(0, 100, '64510 64999', 'i'), a: 1, k: 'o', w: 'Tout est égal jusqu\'à l\'origin : i (IGP) bat ? (incomplete).' },
    { A: P(0, 100, '64500 64999', 'i', { t: 'iBGP' }), B: P(0, 100, '64510 64999', 'i', { t: 'eBGP' }), a: 1, k: 't', w: 'Tout est égal : un chemin appris en eBGP est préféré à un chemin iBGP.' },
  ] }),
  quiz('Deux chemins appris en iBGP sont égaux sur tous les critères jusqu\'au router-ID. Lequel gagne ?', ['Le plus ancien', 'Celui du voisin au plus petit router-id', 'Les deux, en partage de charge'], 1, 'Dernier départage : le plus petit router-id (puis la plus petite adresse de voisin). Le partage de charge (maximum-paths) existe, mais doit être activé. Détail Cisco : entre deux chemins <b>eBGP</b>, le plus ancien est préféré avant le router-ID, pour éviter les bascules inutiles.'),
  recap(['Comparaison critère par critère, le premier qui départage gagne.', 'Weight > Local-pref > Local > AS_PATH > Origin > MED > eBGP > IGP > Router-ID.', '« show ip bgp <préfixe> » montre tous les chemins et lequel est « best ».']),
  ],
  cards: [['Ordre du meilleur chemin (Cisco) ?', 'Weight, Local-pref, Originé localement, AS_PATH, Origin, MED, eBGP>iBGP, IGP vers next-hop, Router-ID.'], ['Un chemin avec local-pref 200 et AS_PATH long contre local-pref 100 et AS_PATH court ?', 'Le local-pref 200 gagne : regardé avant l\'AS_PATH.'], ['eBGP ou iBGP, à égalité ?', 'eBGP préféré.'], ['Dernier critère ?', 'Plus petit router-id, puis plus petite adresse de voisin.']] },
// =================================================================== 5
{ id: 'c5', name: 'Chapitre 5', title: 'iBGP', mins: 18,
  pitch: 'Ton AS a plusieurs routeurs. Il faut qu\'ils racontent tous la même histoire.',
  learn: ['Pourquoi iBGP et la règle du split horizon', 'update-source et sessions sur loopbacks', 'next-hop-self et les route reflectors'],
  scenes: [
  say('Parler en interne', `<p>R1 apprend Internet de l'opérateur. R2, au cœur du réseau, doit le savoir aussi. On les relie par une session <b>iBGP</b> : même AS des deux côtés.</p><p>L'iBGP ne remplace pas OSPF : OSPF (ou des statiques) assure que les routeurs <b>se joignent</b>, BGP transporte les <b>routes externes</b> par-dessus.</p><p>Dans la table de routage, BGP n'a pas la même distance administrative selon la session : <b>20</b> pour une route apprise en <b>eBGP</b> (plus fiable qu'OSPF, à 110), <b>200</b> pour une route apprise en <b>iBGP</b> (moins fiable que tout IGP : ce que l'IGP sait de l'intérieur passe d'abord).</p>`),
  say('La règle d\'or de l\'iBGP', `<p>Comme l'AS_PATH ne change pas en interne, il ne peut pas détecter les boucles. D'où une règle stricte : <b>une route apprise en iBGP n'est jamais retransmise à un autre voisin iBGP</b> (split horizon).</p><p>Conséquence : tous les routeurs iBGP doivent être voisins de <b>tous</b> les autres (<b>full mesh</b>). Avec 20 routeurs : 20 × 19 / 2 = <b>190 sessions</b>.</p>`),
  game('pick', 'Combien de sessions ?', 'Full mesh iBGP : n × (n − 1) / 2.', { rounds: [
    { p: '4 routeurs dans l\'AS', o: ['4', '6', '12'], a: 1, w: '4 × 3 / 2 = 6.' },
    { p: '10 routeurs', o: ['20', '45', '90'], a: 1, w: '10 × 9 / 2 = 45.' },
    { p: '10 routeurs, avec un route reflector (et un seul client par routeur)', o: ['9', '45', '10'], a: 0, w: 'Chaque client n\'a qu\'une session vers le reflector : 9 sessions.' },
  ] }),
  say('Le route reflector', `<p>Un <b>route reflector</b> (RR) a le droit d'enfreindre la règle : il <b>réfléchit</b> à ses clients les routes apprises d'autres voisins iBGP. Les clients ne parlent qu'au RR (on en met deux, pour la redondance).</p>${cfg('router bgp 65001\n neighbor 10.0.0.3 route-reflector-client')}`),
  say('Les loopbacks', `<p>En iBGP, on monte les sessions entre <b>loopbacks</b> : une loopback ne tombe jamais, et si un lien casse, OSPF trouve un autre chemin vers elle, la session survit.</p><p>Mais par défaut, un routeur ouvre la connexion depuis l'interface <b>de sortie</b>. Le voisin attend la loopback et refuse. Il faut dire à chaque côté d'utiliser sa loopback :</p>${cfg('neighbor 2.2.2.2 remote-as 65001\nneighbor 2.2.2.2 update-source Loopback0')}`),
  say('Le next-hop perdu', `<p>Quand R1 transmet à R2 une route reçue de l'opérateur, il <b>garde le NEXT_HOP d'origine</b> : 192.0.2.1, l'adresse de l'opérateur. R2 ne connaît pas ce réseau : la route est <b>invalide</b> (pas d'étoile dans show ip bgp).</p><p>Deux solutions : annoncer le lien opérateur dans OSPF, ou, plus courant, demander à R1 de se mettre lui-même comme next-hop :</p>${cfg('neighbor 2.2.2.2 next-hop-self')}`),
  quiz('Sur R2, une route iBGP apparaît sans « * » ni « > ». Première chose à vérifier ?', ['Le weight', 'Que le NEXT_HOP est joignable dans la table de routage de R2', 'Le MED'], 1, 'Un chemin dont le next-hop est injoignable est invalide et ne peut jamais être choisi.'),
  quiz('Une route BGP apprise en iBGP entre dans la table de routage avec quelle distance administrative ?', ['20', '110', '200'], 2, 'eBGP : 20 (plus fiable qu\'OSPF). iBGP : 200 (moins fiable que tout IGP). Dans show ip route, tu lis « [20/0] » pour une route eBGP et « [200/0] » pour une route iBGP.'),
  mission('bgp-3', 'Mission 3 : iBGP et le next-hop perdu', 'R2 n\'a pas Internet. Une erreur sur chaque routeur.'),
  recap(['iBGP : même AS. Une route iBGP n\'est pas relayée à un autre pair iBGP → full mesh ou route reflector.', 'Sessions entre loopbacks : update-source Loopback0 des deux côtés.', 'Le NEXT_HOP eBGP est conservé en iBGP → next-hop-self.', 'Distance : eBGP 20, iBGP 200.']),
  ],
  cards: [['Règle du split horizon iBGP ?', 'Une route apprise d\'un pair iBGP n\'est pas retransmise à un autre pair iBGP.'], ['À quoi sert update-source ?', 'À ouvrir la session BGP depuis une interface donnée (souvent la loopback).'], ['Pourquoi next-hop-self ?', 'Le next-hop eBGP est conservé en iBGP ; s\'il est injoignable en interne, la route est invalide.'], ['Distance administrative eBGP / iBGP ?', '20 / 200.'], ['Alternative au full mesh iBGP ?', 'Les route reflectors (ou les confédérations).']] },
// =================================================================== 6
{ id: 'c6', name: 'Chapitre 6', title: 'Choisir sa sortie', mins: 16,
  pitch: 'Deux opérateurs. Ton trafic sortant ira où TU le décides.',
  learn: ['Les route-maps', 'Les prefix-lists', 'LOCAL_PREF en pratique et le soft reset'],
  scenes: [
  say('Le multi-homing', `<p>Aurora se raccorde à <b>deux opérateurs</b> pour ne jamais tomber. Nouvelle question : par où sortir ? Par où entrer ? BGP répond avec des <b>politiques</b>, et l'outil des politiques, c'est la <b>route-map</b>.</p>`),
  say('La route-map', `<p>Une route-map est une liste de blocs numérotés. Chaque bloc dit : <b>si</b> la route correspond (<code>match</code>), <b>alors</b> modifier ses attributs (<code>set</code>).</p>${cfg('route-map FROM-ISP1 permit 10\n match ip address prefix-list CLOUD   <span class="cm">! si…</span>\n set local-preference 300            <span class="cm">! alors…</span>\nroute-map FROM-ISP1 permit 20\n set local-preference 200            <span class="cm">! sans match : tout le reste</span>')}<p>Piège : une route-map se termine par un <b>deny implicite</b>. Une route qui ne correspond à aucun bloc est <b>rejetée</b>.</p>`),
  say('La prefix-list', `<p>Pour désigner des préfixes, on utilise une <b>prefix-list</b> : un réseau, une longueur, et éventuellement une plage de longueurs.</p>${cfg('ip prefix-list CLOUD seq 5 permit 52.0.0.0/8 le 24\n<span class="cm">! tout ce qui est dans 52.0.0.0/8, du /8 au /24</span>\nip prefix-list MOI seq 5 permit 203.0.113.0/24\n<span class="cm">! exactement ce /24, rien d\'autre</span>')}`),
  game('pick', 'Correspond ou pas ?', 'ip prefix-list P permit 10.0.0.0/8 ge 16 le 24', { rounds: [
    { p: '10.1.0.0/16', o: ['Correspond', 'Ne correspond pas'], a: 0, w: 'Dans 10/8, longueur 16 : dans [16, 24].' },
    { p: '10.0.0.0/8', o: ['Correspond', 'Ne correspond pas'], a: 1, w: 'Longueur 8 : en dessous de ge 16.' },
    { p: '10.20.30.0/24', o: ['Correspond', 'Ne correspond pas'], a: 0, w: 'Longueur 24, dans la plage.' },
    { p: '10.20.30.128/25', o: ['Correspond', 'Ne correspond pas'], a: 1, w: '/25 : au-dessus de le 24.' },
    { p: '11.0.0.0/16', o: ['Correspond', 'Ne correspond pas'], a: 1, w: 'Pas dans 10.0.0.0/8.' },
  ] }),
  say('Appliquer et rafraîchir', `<p>On attache la route-map à un voisin, dans un sens : <b>in</b> (ce que je reçois) ou <b>out</b> (ce que j'envoie).</p>${cfg('router bgp 65001\n neighbor 192.0.2.1 route-map FROM-ISP1 in\n!\nclear ip bgp * soft')}<p>BGP n'envoie que les changements : une nouvelle politique ne s'applique qu'aux <b>prochaines</b> mises à jour. <code>clear ip bgp * soft</code> redemande les routes au voisin <b>sans couper la session</b>. Sans « soft », la session tombe : en production, c'est une coupure.</p>`),
  quiz('Tu ajoutes « neighbor X route-map POL in » et… rien ne change dans show ip bgp. Pourquoi ?', ['La route-map est fausse', 'Les routes déjà reçues ne sont pas réévaluées : il faut « clear ip bgp * soft »', 'Il faut redémarrer le routeur'], 1, 'C\'est le piège le plus fréquent. Le simulateur te le rappelle à chaque fois.'),
  mission('bgp-4', 'Mission 4 : choisir sa sortie', 'Tout le trafic sortant par l\'Opérateur 1, le lien rapide.'),
  recap(['route-map : blocs numérotés, match puis set, deny implicite à la fin.', 'prefix-list : réseau/longueur, avec ge et le pour une plage.', 'LOCAL_PREF en entrée (in) sur un lien = toute l\'AS sort par là.', 'Nouvelle politique → clear ip bgp * soft (sans couper).']),
  ],
  cards: [['Que se passe-t-il pour une route qui ne correspond à aucun bloc de route-map ?', 'Elle est rejetée (deny implicite).'], ['Que signifie « permit 10.0.0.0/8 le 24 » ?', 'Tout préfixe contenu dans 10.0.0.0/8 de longueur 8 à 24.'], ['Comment appliquer une politique sans couper la session ?', 'clear ip bgp * soft (ou soft in / soft out).'], ['Pour choisir la sortie de l\'AS, quel attribut et quel sens ?', 'LOCAL_PREF, en entrée (in) sur le lien préféré.']] },
// =================================================================== 7
{ id: 'c7', name: 'Chapitre 7', title: 'Choisir son entrée', mins: 14,
  pitch: 'Le trafic entrant, c\'est le reste d\'Internet qui décide. Tu ne peux que l\'influencer.',
  learn: ['Pourquoi l\'entrée est plus dure que la sortie', 'L\'AS-path prepending', 'MED et préfixes plus spécifiques'],
  scenes: [
  quiz('Intuition : pour que le trafic entre chez toi par l\'Opérateur 1, peux-tu utiliser LOCAL_PREF ?', ['Oui, c\'est son rôle', 'Non : LOCAL_PREF ne sort jamais de ton AS, les autres ne le voient pas', 'Oui, avec un weight'], 1, 'Pour l\'entrée, il faut modifier ce que <b>les autres</b> reçoivent : un attribut qui voyage.', { try: true }),
  say('Allonger le chemin', `<p>Les autres AS préfèrent en général le chemin le plus court. Tu ne peux pas raccourcir un chemin, mais tu peux <b>allonger</b> celui que tu ne veux pas : en ajoutant ton propre ASN plusieurs fois. C'est l'<b>AS-path prepending</b>.</p>${cfg('route-map TO-ISP2 permit 10\n set as-path prepend 65001 65001 65001\nrouter bgp 65001\n neighbor 198.51.100.1 route-map TO-ISP2 out')}`),
  game('prepend', 'Fais basculer Internet', 'Ajoute des prepends sur l\'annonce vers l\'Opérateur 2 jusqu\'à ce qu\'Internet préfère l\'Opérateur 1.'),
  say('Les autres outils', `<div class="duo"><div><h4>MED</h4><p>Si tu as <b>deux liens vers le même opérateur</b>, tu lui suggères lequel utiliser (MED plus bas). Il n'est comparé qu'entre chemins venant du même AS voisin.</p></div><div><h4>Plus spécifique</h4><p>Le routage choisit toujours le préfixe le plus long. Annonce le /24 partout et deux /25 seulement chez l'Opérateur 1 : tout entre par l'Opérateur 1, le /24 sert de secours. Efficace, mais ça encombre la table mondiale (et beaucoup d'opérateurs filtrent au-delà de /24).</p></div></div><p>Enfin, les opérateurs proposent souvent des <b>communities</b> : des étiquettes qu'on colle à une annonce pour leur demander une action (baisser la préférence, ne pas annoncer à tel pays…).</p>`),
  quiz('Le prepend s\'applique à quel sens de la session vers l\'opérateur ?', ['in', 'out', 'les deux'], 1, 'On modifie ce qu\'on envoie : out.'),
  mission('bgp-5', 'Mission 5 : choisir son entrée', 'Fais entrer le trafic par l\'Opérateur 1.'),
  recap(['Entrée = décision des autres : on ne peut que l\'influencer.', 'AS-path prepending en sortie (out) vers le lien à rendre moins attractif.', 'MED : entre deux liens vers le même voisin.', 'Préfixes plus spécifiques : le plus efficace, mais à utiliser avec modération.']),
  ],
  cards: [['Outil principal pour influencer le trafic entrant ?', 'L\'AS-path prepending (en out), puis MED, préfixes plus spécifiques, communities.'], ['Pourquoi LOCAL_PREF n\'agit pas sur l\'entrée ?', 'Il n\'est jamais transmis hors de l\'AS.'], ['MED : entre quels chemins est-il comparé ?', 'Par défaut, seulement entre chemins venant du même AS voisin.']] },
// =================================================================== 8
{ id: 'c8', name: 'Chapitre 8', title: 'Bon citoyen d\'Internet', mins: 16,
  pitch: 'Une erreur BGP peut couper la moitié d\'Internet. Ça arrive. Voici comment ne pas en être la cause.',
  learn: ['Ne pas devenir un transit', 'Filtrer ce qu\'on reçoit', 'Fuites, détournements et RPKI'],
  scenes: [
  say('Le transit involontaire', `<p>Par défaut, BGP annonce à chaque voisin eBGP <b>tout ce qu'il connaît</b>. Aurora, raccordée à deux opérateurs, réannonce donc à l'Opérateur 1 les routes de l'Opérateur 2 : elle devient un <b>chemin de transit</b>, gratuit, via son petit lien.</p><p>Règle d'une entreprise : <b>n'annoncer que ses propres préfixes</b>.</p>`),
  say('Deux façons de filtrer', `<div class="duo"><div><h4>Par l'AS_PATH</h4>${cfg('ip as-path access-list 1 permit ^$\nneighbor X filter-list 1 out')}<p><code>^$</code> = AS_PATH <b>vide</b> = routes nées chez moi. Robuste même si mes préfixes changent.</p></div><div><h4>Par préfixe</h4>${cfg('ip prefix-list MOI permit 203.0.113.0/24\nneighbor X prefix-list MOI out')}<p>Explicite. À mettre à jour à chaque nouveau préfixe.</p></div></div>`),
  game('pick', 'Lis la regex', 'Expressions régulières d\'AS_PATH.', { rounds: [
    { p: '<code>^$</code>', o: ['Routes de mon AS', 'Toutes les routes', 'Routes de mes voisins directs'], a: 0, w: 'Début et fin collés : AS_PATH vide.' },
    { p: '<code>^64500_</code>', o: ['Routes reçues de l\'AS 64500 (voisin direct)', 'Routes nées dans l\'AS 64500', 'Routes qui passent par 64500 n\'importe où'], a: 0, w: '^ = premier AS du chemin, donc le voisin qui l\'a envoyée.' },
    { p: '<code>_64999$</code>', o: ['Routes nées dans l\'AS 64999', 'Routes reçues de 64999'], a: 0, w: '$ = dernier AS = l\'AS d\'origine.' },
    { p: '<code>.*</code>', o: ['Rien', 'Tout'], a: 1, w: 'N\'importe quoi, y compris vide.' },
  ] }),
  say('Filtrer ce qu\'on reçoit', `<p>Côté réception, les bonnes pratiques (le programme <b>MANRS</b> les résume) :</p><ul><li>Refuser les <b>bogons</b> : adresses privées (10/8, 192.168/16…), réservées, et ses propres préfixes revenus de l'extérieur.</li><li>Refuser les préfixes trop longs (plus de /24 en IPv4).</li><li>Limiter le nombre de routes : <code>neighbor X maximum-prefix 1000</code>. Si l'opérateur se trompe et t'envoie tout Internet (environ un million de routes IPv4), la session coupe au lieu de saturer ton routeur.</li></ul>`),
  say('Détournements et RPKI', `<p>BGP croit ce qu'on lui dit. Si un AS annonce par erreur (ou volontairement) <b>ton</b> préfixe, une partie d'Internet le suit : c'est un <b>détournement</b> (hijack). Si un AS réannonce des routes qu'il ne devrait pas : c'est une <b>fuite</b> (route leak).</p><p>La parade moderne : le <b>RPKI</b>. Tu publies dans ton registre (RIPE) un <b>ROA</b> : « 203.0.113.0/24 ne peut être annoncé que par l'AS 65001, jusqu'à /24 ». Les opérateurs qui font la validation (<b>ROV</b>) jettent les annonces <b>invalides</b>. C'est la colonne « RPKI validation codes » que tu as vue dans show ip bgp.</p>`),
  game('sort', 'Valide, invalide ou inconnu ?', 'ROA publié : 203.0.113.0/24, AS 65001, longueur maximale /24.', { cats: ['Valid', 'Invalid', 'Not found'], items: [['203.0.113.0/24 annoncé par AS 65001', 0, 'Bon AS, bonne longueur.'], ['203.0.113.0/24 annoncé par AS 666', 1, 'Mauvais AS d\'origine : détournement probable.'], ['203.0.113.0/25 annoncé par AS 65001', 1, 'Bon AS, mais /25 dépasse la longueur maximale /24.'], ['198.18.0.0/24 annoncé par AS 64999', 2, 'Aucun ROA ne couvre ce préfixe.']] }),
  mission('bgp-6', 'Mission 6 : ne deviens pas un transit', 'L\'Opérateur 1 a vu passer un client de l\'Opérateur 2 par chez toi.'),
  recap(['Une entreprise n\'annonce que ses préfixes : filter-list ^$ ou prefix-list en out.', 'En entrée : pas de bogons, pas plus long que /24, maximum-prefix.', 'Détournement = mauvais AS d\'origine. Fuite = réannonce interdite.', 'RPKI : ROA publié, ROV chez les opérateurs, annonces invalides rejetées.']),
  ],
  cards: [['Regex d\'AS_PATH pour « mes propres routes » ?', '^$ (AS_PATH vide).'], ['Que fait maximum-prefix ?', 'Coupe la session si le voisin envoie plus de N préfixes.'], ['Qu\'est-ce qu\'un ROA ?', 'Un objet RPKI signé : tel préfixe, tel AS d\'origine, telle longueur maximale.'], ['Hijack ou leak ?', 'Hijack : annoncer un préfixe qui n\'est pas à soi. Leak : réannoncer des routes en violation de la politique (ex. transit involontaire).'], ['Longueur maximale généralement acceptée en IPv4 sur Internet ?', '/24.']] },
// =================================================================== 9
{ id: 'c9', name: 'Chapitre 9', title: 'BGP partout', mins: 10,
  pitch: 'BGP n\'est plus seulement le protocole d\'Internet. Il est dans ton datacenter, ton cloud et ton SD-WAN.',
  learn: ['MP-BGP et les familles d\'adresses', 'BGP dans le datacenter et le cloud', 'Où tu le croiseras demain'],
  scenes: [
  say('Un transporteur universel', `<p><b>MP-BGP</b> (multiprotocole) permet à une même session de transporter d'autres choses que des routes IPv4 : <b>IPv6</b>, des routes de <b>VPN</b> d'opérateur (MPLS L3VPN), des adresses <b>MAC</b> (EVPN). Chaque type est une <b>famille d'adresses</b> (address-family).</p>${cfg('router bgp 65001\n address-family ipv6 unicast\n  neighbor 2001:db8::1 activate')}`),
  say('Dans ton datacenter', `<p>Les datacenters modernes (architecture <b>leaf-spine</b>) font souvent tourner <b>eBGP entre chaque switch</b> : un ASN par leaf, simple et prévisible (RFC 7938). Et <b>VXLAN EVPN</b> utilise BGP pour apprendre où se trouve chaque machine virtuelle. (Tu y reviendras dans le cours Fabric VXLAN EVPN.)</p>`),
  say('Dans le cloud et sur ton pare-feu', `<p>Un VPN ou un lien dédié vers <b>AWS</b>, <b>Azure</b> ou <b>GCP</b> échange ses routes en BGP : tu y retrouves ASN privés, AS_PATH et prepending (Azure ExpressRoute, AWS Direct Connect). Les solutions <b>SD-WAN</b> utilisent aussi BGP, ou un protocole inspiré, pour distribuer les routes entre sites.</p><p>Les pare-feux d'entreprise, Palo Alto compris, parlent BGP sur leurs routeurs virtuels : les mêmes notions, une autre syntaxe.</p>`),
  game('match', 'Qui utilise quoi ?', 'Associe chaque contexte à l\'usage de BGP.', { pairs: [['Internet', 'eBGP entre opérateurs, AS publics'], ['Datacenter leaf-spine', 'eBGP entre switches, un ASN par leaf'], ['VXLAN EVPN', 'MP-BGP transporte des adresses MAC'], ['Cloud (ExpressRoute, Direct Connect)', 'eBGP avec ASN privé côté client']] }),
  quiz('Quel mécanisme permet à une session BGP de transporter de l\'IPv6 ?', ['Une deuxième version de BGP', 'MP-BGP et l\'address-family ipv6', 'OSPFv3'], 1, 'BGP-4 avec les extensions multiprotocoles (RFC 4760).'),
  recap(['MP-BGP : une session, plusieurs familles d\'adresses (IPv4, IPv6, VPN, EVPN).', 'Datacenter : eBGP leaf-spine, EVPN.', 'Cloud et SD-WAN : BGP pour échanger les routes avec le fournisseur.']),
  ],
  cards: [['Qu\'est-ce que MP-BGP ?', 'Les extensions multiprotocoles de BGP : une session transporte plusieurs familles d\'adresses.'], ['Quel protocole EVPN utilise-t-il pour son plan de contrôle ?', 'MP-BGP.'], ['RFC du BGP dans les datacenters ?', 'RFC 7938.']] },
// =================================================================== 10
{ id: 'c10', name: 'Finale', title: 'La nuit BGP', mins: 22,
  pitch: 'Trois erreurs après une maintenance de nuit. Les clients se réveillent à 7 h.',
  learn: ['Toute la méthode de dépannage', 'Session, attributs, politiques', 'Garder la tête froide'],
  scenes: [
  game('order', 'La méthode', 'Remets les vérifications dans l\'ordre.', { items: ['La session est-elle Established ? (summary, logging)', 'La route est-elle reçue ? (show ip bgp)', 'Est-elle valide ? (next-hop joignable)', 'Est-elle la meilleure ? (attributs, politiques)', 'Est-elle annoncée ? (advertised-routes)'] }),
  mission('bgp-7', 'Boss final : la nuit BGP', 'Trois erreurs, réparties sur R1 et R2.'),
  say('Et ensuite ?', `<p>Tu sais maintenant monter des sessions eBGP et iBGP, annoncer tes réseaux, piloter les entrées et sorties d'un AS multi-opérateurs, et protéger Internet de tes erreurs.</p><p>Suite logique dans ta série : <b>Automatisation réseau</b> (pour ne plus taper tout ça à la main), puis <b>Fabric datacenter VXLAN EVPN</b>, où BGP joue le premier rôle.</p>`),
  recap(['Méthode : session → réception → validité → sélection → annonce.', 'Les grands classiques : AS ou adresse du voisin, mot de passe MD5, update-source, next-hop-self, network sans route exacte, politique sans soft reset.', 'Toujours vérifier les deux côtés.']),
  ],
  cards: [['Les 5 étapes du dépannage BGP ?', 'Session Established, route reçue, route valide, route meilleure, route annoncée.'], ['Message de log pour un mot de passe BGP différent ?', '%TCP-6-BADAUTH (Invalid / No MD5 digest).']] },
];
})(window);
