/* L'Odyssée VPN — plan pédagogique.
   Règle d'or : aucune notion n'est évaluée avant d'avoir été montrée. Les « intuitions » (try:true) sont des paris sans pénalité. */
(function (G) {
'use strict';
G.COURSE = {
  termBanner: 'IOS simulé (IPsec / IKEv2). Tape « ? » pour l\'aide, Tab pour compléter.',
  ach: [['vpn-adj', 'Premier tunnel', 'Monter ton premier tunnel IPsec'], ['vpn-natt', 'Passe-muraille', 'Traverser une NAT avec NAT-T'], ['vpn-detective', 'Détective IKE', 'Résoudre les trois pannes du chapitre 7'], ['vpn-hub', 'Architecte', 'Construire un hub-and-spoke'], ['vpn-final', 'La nuit du tunnel', 'Vaincre le boss final du cours VPN']],
  missionAch: { 'vpn-1': 'vpn-adj', 'vpn-3': 'vpn-natt', 'vpn-4': 'vpn-detective', 'vpn-5': 'vpn-hub', 'vpn-6': 'vpn-final' },
};
const say = (t, b, o = {}) => ({ k: 'say', t, b, ...o });
const quiz = (q, o, a, e, x = {}) => ({ k: 'quiz', q, o, a, e, ...x });
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
const recap = pts => ({ k: 'recap', pts });
const cfg = s => `<pre class="cfgx">${s}</pre>`;

G.CHAPTERS = [
// =================================================================== 0
{ id: 'c0', name: 'Prologue', title: 'La carte postale', mins: 6,
  pitch: 'Avant de construire un tunnel, il faut comprendre ce qu\'il protège.',
  learn: ['Pourquoi Internet n\'est pas un lieu sûr', 'Les trois promesses d\'un VPN', 'Ce qu\'est un VPN, en une phrase'],
  scenes: [
  say('Une agence à Lyon', `<p>Le réseau <b>Aurora</b> grandit : une agence ouvre à <b>Lyon</b>. Ses employés doivent accéder aux serveurs du siège, à <b>Paris</b>.</p><p>Entre les deux, aucune fibre privée : seulement <b>Internet</b>. Des dizaines d'opérateurs, de routeurs et de points d'échange que personne chez Aurora ne contrôle.</p>`),
  game('sniff', 'Joue le pirate', 'Un paquet sur Internet, c\'est une carte postale : chaque intermédiaire peut la lire. Attrape trois paquets, puis active le tunnel.'),
  say('Les trois promesses', `<p>Un <b>VPN</b> (Virtual Private Network) crée un chemin privé <i>virtuel</i> à travers un réseau public. Il tient trois promesses :</p><div class="idgrid"><div><b>Confidentialité</b><span>Personne ne peut lire le contenu : il est <b>chiffré</b>.</span></div><div><b>Intégrité</b><span>Personne ne peut le modifier en route sans que ça se voie.</span></div><div><b>Authentification</b><span>Tu parles bien à Lyon, pas à un imposteur qui se fait passer pour Lyon.</span></div></div>`),
  quiz('Un pirate modifie le montant d\'un virement dans un paquet, sans pouvoir le lire. Quelle promesse protège contre ça ?', ['La confidentialité', 'L\'intégrité', 'L\'authentification'], 1, 'Modifier sans lire, c\'est une attaque contre l\'<b>intégrité</b>. Un VPN détecte et jette tout paquet altéré.'),
  recap(['Sur Internet, un paquet peut être lu et modifié par les intermédiaires.', 'Un VPN garantit confidentialité, intégrité et authentification.', 'Il crée un réseau privé virtuel par-dessus un réseau public.']),
  ],
  cards: [['Les trois promesses d\'un VPN ?', 'Confidentialité, intégrité, authentification.'], ['Que signifie VPN ?', 'Virtual Private Network : un réseau privé virtuel construit au-dessus d\'un réseau public.']] },
// =================================================================== 1
{ id: 'c1', name: 'Chapitre 1', title: 'Le tunnel', mins: 10,
  pitch: 'Un paquet dans un paquet : l\'idée la plus simple, et la plus puissante.',
  learn: ['L\'encapsulation', 'Underlay et overlay', 'Site à site contre accès distant'],
  scenes: [
  say('Un paquet dans un paquet', `<p>Le PC de Paris (10.1.0.10) écrit au serveur de Lyon (10.2.0.10). Ces adresses sont <b>privées</b> : Internet ne sait pas les acheminer.</p><p>L'astuce : le routeur de Paris <b>emballe</b> le paquet d'origine dans un nouveau paquet, adressé de son adresse publique (203.0.113.1) vers celle de Lyon (198.51.100.2). C'est l'<b>encapsulation</b>. Lyon déballe et livre l'original.</p><div class="enc"><span class="o">IP publique 203.0.113.1 → 198.51.100.2</span><span class="e">En-tête VPN</span><span class="i">IP privée 10.1.0.10 → 10.2.0.10</span><span class="d">Données</span></div>`),
  game('order', 'Emballe le paquet', 'Remets les couches dans l\'ordre, de l\'extérieur vers l\'intérieur.', { items: ['Nouvel en-tête IP (public)', 'En-tête ESP (VPN)', 'En-tête IP d\'origine (privé)', 'Données', 'Fin ESP + contrôle d\'intégrité'] }),
  say('Deux réseaux superposés', `<p>L'<b>underlay</b>, c'est le réseau qui transporte : Internet, avec ses adresses publiques. L'<b>overlay</b>, c'est le réseau qu'on construit par-dessus : les tunnels et les adresses privées des sites.</p><p>Le tunnel seul ne protège rien : un tunnel <b>GRE</b>, par exemple, emballe sans chiffrer. C'est <b>IPsec</b> (ou TLS, ou WireGuard) qui ajoute le chiffrement.</p>`),
  say('Deux grandes familles', `<div class="duo"><div><h4>Site à site</h4><p>Deux routeurs ou pare-feux relient deux réseaux entiers, en permanence. Les utilisateurs ne voient rien. Ici : Paris ↔ Lyon.</p></div><div><h4>Accès distant</h4><p>Un ordinateur portable, n'importe où, se connecte au réseau de l'entreprise avec un logiciel client (GlobalProtect, AnyConnect…). Chapitre 8.</p></div></div>`),
  quiz('Le routeur de Lyon reçoit le paquet chiffré. Quelle adresse de destination voit Internet pendant le trajet ?', ['10.2.0.10, le serveur', '198.51.100.2, l\'adresse publique du routeur de Lyon', 'Aucune, le paquet est caché'], 1, 'Internet ne voit que l\'en-tête extérieur : les deux adresses publiques des routeurs.'),
  quiz('Un tunnel GRE seul garantit-il la confidentialité ?', ['Oui, c\'est un tunnel', 'Non : GRE encapsule sans chiffrer', 'Seulement en IPv6'], 1, 'Encapsuler n\'est pas chiffrer. On combine souvent GRE et IPsec (chapitre 9).'),
  recap(['Encapsulation : le paquet privé voyage à l\'intérieur d\'un paquet public.', 'Underlay = Internet ; overlay = les tunnels et les réseaux privés.', 'Tunnel ≠ chiffrement : IPsec, TLS ou WireGuard chiffrent.', 'Site à site : deux réseaux reliés en permanence. Accès distant : un utilisateur nomade.']),
  ],
  cards: [['Qu\'est-ce que l\'encapsulation ?', 'Mettre le paquet d\'origine à l\'intérieur d\'un nouveau paquet avec un nouvel en-tête.'], ['Underlay / overlay ?', 'Underlay : le réseau de transport (Internet). Overlay : le réseau virtuel construit par-dessus.'], ['GRE chiffre-t-il ?', 'Non. Il encapsule seulement.']] },
// =================================================================== 2
{ id: 'c2', name: 'Chapitre 2', title: 'Les secrets', mins: 16,
  pitch: 'La cryptographie sans équations : ce qu\'il faut vraiment comprendre.',
  learn: ['Chiffrement symétrique et asymétrique', 'Hachage et HMAC', 'Diffie-Hellman, PSK et certificats'],
  scenes: [
  say('Une clé pour tout le monde', `<p><b>Chiffrement symétrique</b> : la même clé chiffre et déchiffre. Très rapide, c'est lui qui chiffre les données du tunnel. Aujourd'hui : <b>AES</b> (128 ou 256 bits), ou <b>ChaCha20</b>.</p><p>Le problème : comment Paris et Lyon peuvent-ils se mettre d'accord sur une clé secrète… en ne se parlant qu'à travers Internet ?</p>`),
  game('dh', 'Le mélange impossible', 'Paris et Lyon vont fabriquer un secret commun sous les yeux d\'un espion.'),
  say('Diffie-Hellman', `<p>Ce que tu viens de faire avec des couleurs, IKE le fait avec des nombres : c'est l'échange <b>Diffie-Hellman</b> (DH). Les deux pairs obtiennent la même clé sans jamais l'envoyer.</p><p>La robustesse dépend du <b>groupe DH</b> : les groupes 1, 2 et 5 sont aujourd'hui trop faibles ; on utilise <b>14</b> (2048 bits), <b>19, 20</b> (courbes elliptiques) ou <b>21</b>.</p>`),
  say('L\'empreinte : le hachage', `<p>Une fonction de <b>hachage</b> (SHA-256, SHA-384…) transforme n'importe quel message en une empreinte courte. Changer une seule lettre change toute l'empreinte.</p><p>Un <b>HMAC</b>, c'est une empreinte calculée avec une clé secrète : seul quelqu'un qui connaît la clé peut la produire. C'est ainsi qu'IPsec garantit l'<b>intégrité</b> de chaque paquet.</p>`),
  say('Prouver qui on est', `<p>Avant de faire confiance au secret DH, chacun doit prouver son identité. Deux méthodes :</p><div class="duo"><div><h4>Clé pré-partagée (PSK)</h4><p>Un mot de passe configuré des deux côtés. Simple, parfait pour quelques sites. Doit être long et unique.</p></div><div><h4>Certificats</h4><p>Une autorité de certification signe l'identité de chaque équipement (chiffrement <b>asymétrique</b> : clé privée gardée, clé publique partagée). L'asymétrique est bien plus lent que le symétrique : il sert à prouver l'identité, jamais à chiffrer le flux. Indispensable à grande échelle et pour les utilisateurs nomades.</p></div></div>`),
  game('match', 'À chaque outil son rôle', 'Associe chaque mécanisme à ce qu\'il apporte.', { pairs: [['AES', 'Chiffrer les données, vite (symétrique)'], ['Diffie-Hellman', 'Fabriquer une clé commune sans l\'envoyer'], ['HMAC-SHA256', 'Prouver que le paquet n\'a pas été modifié'], ['Certificat / PSK', 'Prouver l\'identité du pair']] }),
  quiz('Pourquoi ne pas chiffrer les données du tunnel avec RSA (asymétrique) ?', ['RSA n\'est pas sûr', 'C\'est beaucoup trop lent : l\'asymétrique sert à authentifier et échanger, le symétrique chiffre le volume', 'RSA ne marche pas sur Internet'], 1, 'Chaque famille à sa place : asymétrique et DH pour démarrer, symétrique pour le flux.'),
  quiz('Lequel de ces groupes DH faut-il éviter aujourd\'hui ?', ['Groupe 2', 'Groupe 14', 'Groupe 19'], 0, 'Les groupes 1, 2 et 5 sont trop faibles. 14 est le minimum courant ; 19 et 20 sont recommandés.'),
  recap(['Symétrique (AES) : une seule clé, rapide, chiffre les données.', 'Diffie-Hellman : clé commune fabriquée sans l\'envoyer. Groupes 14, 19, 20 ; jamais 1, 2, 5.', 'Hachage + clé = HMAC : intégrité.', 'Authentification par PSK ou par certificats.']),
  ],
  cards: [['Rôle de Diffie-Hellman ?', 'Obtenir une clé secrète commune sans jamais l\'envoyer sur le réseau.'], ['Groupes DH à proscrire ?', '1, 2 et 5.'], ['Qu\'est-ce qu\'un HMAC ?', 'Une empreinte (hash) calculée avec une clé secrète : prouve l\'intégrité et l\'origine.'], ['PSK ou certificats : lequel pour 200 sites ?', 'Certificats : gestion centralisée et révocation possible.'], ['Algorithme symétrique standard ?', 'AES (128 ou 256 bits).']] },
// =================================================================== 3
{ id: 'c3', name: 'Chapitre 3', title: 'La négociation IKE', mins: 16,
  pitch: 'Avant de chiffrer, les deux routeurs doivent tomber d\'accord.',
  learn: ['IPsec et IKE', 'Les quatre messages d\'IKEv2', 'Ce qui doit correspondre'],
  scenes: [
  say('IPsec, une boîte à outils', `<p><b>IPsec</b> n'est pas un protocole unique, c'est une famille :</p><ul><li><b>IKE</b> (Internet Key Exchange) : la <b>négociation</b>. Les pairs s'authentifient, font Diffie-Hellman et s'accordent sur les algorithmes. UDP <b>500</b>.</li><li><b>ESP</b> : le <b>transport</b> des données chiffrées (chapitre 4).</li></ul><p>Aujourd'hui on utilise <b>IKEv2</b>, plus simple, plus rapide et plus robuste que IKEv1.</p>`),
  game('exchange', 'Rejoue la négociation', 'IKEv2 monte un tunnel en seulement quatre messages. Avance pas à pas.', { names: ['Paris', 'Lyon'], steps: [
    { from: 0, label: 'IKE_SA_INIT (requête)', detail: 'Propositions · clé DH publique · nonce', text: 'Paris propose ses algorithmes (chiffrement, intégrité, groupe DH), envoie sa part du « mélange » Diffie-Hellman et un nombre aléatoire (nonce).' },
    { from: 1, label: 'IKE_SA_INIT (réponse)', detail: 'Proposition choisie · clé DH publique · nonce', text: 'Lyon choisit <b>une</b> proposition compatible et envoie sa part DH. Les deux calculent la même clé : le canal suivant est déjà chiffré. Si rien ne correspond : NO_PROPOSAL_CHOSEN.' },
    { from: 0, label: 'IKE_AUTH (requête)', detail: 'Identité · preuve (PSK ou certificat) · proposition ESP · sélecteurs', text: 'Paris prouve son identité et demande le premier tunnel de données (la <b>Child SA</b>) : algorithmes ESP et trafic concerné (sélecteurs de trafic).' },
    { from: 1, label: 'IKE_AUTH (réponse)', detail: 'Identité · preuve · Child SA acceptée', text: 'Lyon vérifie, prouve à son tour son identité et accepte. <b>Le tunnel est prêt</b> : quatre messages en tout (IKEv1 en demandait six, plus trois).' },
  ] }),
  say('Ce qui doit correspondre', `<ul class="must"><li>une <b>proposition IKE</b> commune : chiffrement, intégrité, <b>groupe DH</b></li><li>la même <b>clé pré-partagée</b> (ou des certificats valides)</li><li>chacun connaît l'<b>adresse du pair</b></li><li>un <b>transform set ESP</b> commun</li><li>des <b>sélecteurs de trafic</b> en miroir (chapitre 5)</li></ul>`),
  game('diff', 'Pourquoi ça ne monte pas ?', 'Compare les deux configurations. Clique sur la ligne qui bloque.', { heads: ['PARIS', 'LYON'], rounds: [
    { f: [['Chiffrement IKE', 'aes-cbc-256', 'aes-cbc-256'], ['Intégrité', 'sha256', 'sha256'], ['Groupe DH', '14', '19'], ['Clé PSK', 'Aur0ra!VPN', 'Aur0ra!VPN']], a: 2, w: 'Aucun groupe DH commun : NO_PROPOSAL_CHOSEN dès IKE_SA_INIT.' },
    { f: [['Chiffrement IKE', 'aes-cbc-256', 'aes-cbc-256'], ['Intégrité', 'sha256', 'sha256'], ['Groupe DH', '14', '14'], ['Clé PSK', 'Aur0ra!VPN', 'Aur0ra!Vpn']], a: 3, w: 'Les clés diffèrent d\'une lettre (casse) : AUTHENTICATION_FAILED à IKE_AUTH.' },
    { f: [['Chiffrement IKE', 'aes-cbc-128', 'aes-cbc-256'], ['Intégrité', 'sha256', 'sha256'], ['Groupe DH', '14', '14'], ['Adresse du pair', '198.51.100.2', '203.0.113.1']], a: 0, w: 'Pas d\'algorithme de chiffrement commun : NO_PROPOSAL_CHOSEN.' },
  ] }),
  quiz('Le message NO_PROPOSAL_CHOSEN apparaît pendant…', ['IKE_SA_INIT', 'IKE_AUTH', 'le transfert de données'], 0, 'C\'est la première étape : le choix des algorithmes. Une erreur de clé apparaîtrait à IKE_AUTH.'),
  quiz('Quel port doit être ouvert pour IKE ?', ['TCP 443', 'UDP 500', 'TCP 500'], 1, 'IKE utilise UDP 500 (et UDP 4500 en cas de NAT, chapitre 6).'),
  recap(['IPsec = IKE (négociation, UDP 500) + ESP (données).', 'IKEv2 : IKE_SA_INIT (algorithmes + DH) puis IKE_AUTH (identités + premier tunnel), 4 messages.', 'Doivent correspondre : proposition IKE, clé ou certificats, transform set, sélecteurs.', 'NO_PROPOSAL_CHOSEN = algorithmes ; AUTHENTICATION_FAILED = identité ou clé.']),
  ],
  cards: [['Les deux échanges initiaux d\'IKEv2 ?', 'IKE_SA_INIT (algorithmes, DH, nonces) puis IKE_AUTH (identités, preuve, première Child SA).'], ['Port d\'IKE ?', 'UDP 500 (UDP 4500 avec NAT-T).'], ['Erreur si aucun algorithme commun ?', 'NO_PROPOSAL_CHOSEN.'], ['Erreur si la clé pré-partagée diffère ?', 'AUTHENTICATION_FAILED.']] },
// =================================================================== 4
{ id: 'c4', name: 'Chapitre 4', title: 'ESP et les SA', mins: 14,
  pitch: 'Le transport des données, et les contrats qui le régissent.',
  learn: ['ESP contre AH', 'Mode tunnel et mode transport', 'SA, SPI, durées de vie et PFS'],
  scenes: [
  say('ESP, le transporteur', `<p><b>ESP</b> (Encapsulating Security Payload, protocole IP <b>50</b>) chiffre et protège l'intégrité de chaque paquet. Son cousin <b>AH</b> (protocole 51) ne fait qu'authentifier, sans chiffrer, et ne supporte pas la NAT : on ne l'utilise presque plus.</p><div class="duo"><div><h4>Mode tunnel</h4><p>Tout le paquet d'origine est chiffré et reçoit un nouvel en-tête IP. C'est le mode des VPN site à site.</p></div><div><h4>Mode transport</h4><p>Seules les données sont protégées ; l'en-tête d'origine est conservé. Utilisé entre deux hôtes, ou sous GRE.</p></div></div>`),
  say('Les SA : des contrats à sens unique', `<p>Une <b>SA</b> (Security Association) est un contrat : algorithmes, clés, durée de vie. Il y en a de deux sortes :</p><ul><li>l'<b>IKE SA</b>, le canal de contrôle (une par paire de pairs) ;</li><li>les <b>IPsec SA</b> (ou Child SA), pour les données. Elles sont <b>unidirectionnelles</b> : il en faut une par sens, donc deux.</li></ul><p>Chaque IPsec SA porte un identifiant, le <b>SPI</b>, écrit dans l'en-tête ESP de chaque paquet.</p>`),
  say('Changer les clés régulièrement', `<p>Les SA ont une <b>durée de vie</b> (en temps et en volume). Avant expiration, les pairs renégocient de nouvelles clés : c'est le <b>rekey</b>.</p><p>Avec la <b>PFS</b> (Perfect Forward Secrecy), chaque rekey refait un échange Diffie-Hellman complet : si une clé est un jour volée, elle ne permet pas de déchiffrer le passé.</p><p>Enfin, chaque paquet ESP porte un numéro de séquence : un paquet rejoué par un attaquant est rejeté (<b>anti-rejeu</b>).</p>`),
  game('pick', 'Vrai ou faux ?', 'Six affirmations, six verdicts.', { rounds: [
    { p: 'Un tunnel IPsec qui fonctionne utilise une seule IPsec SA.', o: ['Vrai', 'Faux'], a: 1, w: 'Il en faut deux : une par sens.' },
    { p: 'AH chiffre les données.', o: ['Vrai', 'Faux'], a: 1, w: 'AH authentifie seulement. C\'est ESP qui chiffre.' },
    { p: 'ESP est le protocole IP numéro 50.', o: ['Vrai', 'Faux'], a: 0, w: 'ESP = 50, AH = 51. Ni TCP ni UDP (sauf encapsulé en NAT-T).' },
    { p: 'Le SPI permet au récepteur de savoir quelle SA (donc quelle clé) utiliser.', o: ['Vrai', 'Faux'], a: 0, w: 'C\'est son unique rôle.' },
    { p: 'Avec PFS, une clé volée permet de déchiffrer tout le trafic passé.', o: ['Vrai', 'Faux'], a: 1, w: 'C\'est précisément ce que la PFS empêche.' },
    { p: 'Un VPN site à site utilise normalement le mode tunnel.', o: ['Vrai', 'Faux'], a: 0, w: 'Le paquet privé entier doit être caché et réadressé entre les routeurs.' },
  ] }),
  recap(['ESP (IP 50) chiffre et protège ; AH (51) n\'est quasiment plus utilisé.', 'Mode tunnel : nouveau paquet IP. Mode transport : en-tête d\'origine conservé.', 'IKE SA (contrôle) + deux IPsec SA (une par sens), identifiées par leur SPI.', 'Rekey régulier ; PFS = nouveau DH à chaque rekey.']),
  ],
  cards: [['Numéro de protocole IP d\'ESP ? d\'AH ?', 'ESP 50, AH 51.'], ['Combien d\'IPsec SA pour un tunnel ?', 'Deux : une par sens (elles sont unidirectionnelles).'], ['À quoi sert le SPI ?', 'Identifier la SA à utiliser pour déchiffrer le paquet.'], ['Qu\'apporte la PFS ?', 'Un nouvel échange DH à chaque rekey : une clé volée ne compromet pas le passé.']] },
// =================================================================== 5
{ id: 'c5', name: 'Chapitre 5', title: 'Deux façons de tracer la route', mins: 30,
  pitch: 'Crypto map ou interface tunnel : deux philosophies, deux missions.',
  learn: ['Policy-based et route-based', 'Les sélecteurs de trafic en miroir', 'Configurer IKEv2 sur IOS, bloc par bloc'],
  scenes: [
  say('Policy-based contre route-based', `<div class="duo"><div><h4>Policy-based : la crypto map</h4><p>Une <b>ACL</b> décrit le trafic à chiffrer (« de 10.1.0.0/24 vers 10.2.0.0/24 »). Tout ce qui correspond part dans le tunnel. Pas d'interface, pas de routage dynamique.</p></div><div><h4>Route-based : l'interface tunnel (VTI)</h4><p>Une interface <b>Tunnel0</b> représente le tunnel. Ce qui est <b>routé</b> vers elle est chiffré. On peut y faire passer OSPF ou BGP. C'est l'approche moderne.</p></div></div>`),
  say('La configuration, bloc par bloc', `${cfg('crypto ikev2 proposal PROP-AURORA      ! 1. algorithmes IKE\n encryption aes-cbc-256\n integrity sha256\n group 14\ncrypto ikev2 policy POL-AURORA         ! 2. active la proposition\n proposal PROP-AURORA\ncrypto ikev2 keyring KR-AURORA         ! 3. les clés, par pair\n peer LYON\n  address 198.51.100.2\n  pre-shared-key Aur0ra!VPN\ncrypto ikev2 profile PROF-LYON         ! 4. qui est le pair, comment l\'authentifier\n match identity remote address 198.51.100.2 255.255.255.255\n authentication remote pre-share\n authentication local pre-share\n keyring local KR-AURORA')}`),
  say('… puis le tunnel de données', `${cfg('crypto ipsec transform-set TS-AES esp-aes 256 esp-sha256-hmac   ! 5. algorithmes ESP\n mode tunnel\ncrypto ipsec profile IPSEC-VTI          ! 6. relie ESP et IKEv2\n set transform-set TS-AES\n set ikev2-profile PROF-LYON\ninterface Tunnel0                      ! 7. l\'interface tunnel\n ip address 172.16.0.1 255.255.255.252\n tunnel source Gi0/0\n tunnel mode ipsec ipv4\n tunnel destination 198.51.100.2\n tunnel protection ipsec profile IPSEC-VTI\nip route 10.2.0.0 255.255.255.0 Tunnel0   ! 8. ce qui doit passer dedans')}<p>Vérification : <code>show crypto ikev2 sa</code> (état READY), <code>show crypto ipsec sa</code> (compteurs encaps/decaps), <code>show crypto session</code>.</p>`),
  mission('vpn-1', 'Mission : ton premier tunnel', 'Paris est prêt. Configure Lyon en miroir et fais passer un ping chiffré.'),
  say('Les sélecteurs en miroir', `<p>Avec une crypto map, chaque côté décrit le trafic <b>de son point de vue</b>. Les deux ACL doivent être <b>exactement en miroir</b> :</p>${cfg('PARIS : permit ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255\nLYON  : permit ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255')}<p>Sinon : <code>TS_UNACCEPTABLE</code> (IKEv2) ou « proxy identities not supported » (IKEv1). Chez Palo Alto ou Fortinet, on parle de <b>proxy-ID</b> ; elles doivent correspondre de la même façon.</p>`),
  game('pick', 'Le bon miroir', 'Quelle ACL faut-il configurer en face ?', { rounds: [
    { p: 'PARIS : <code>permit ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255</code><br>Que configurer sur LYON ?', o: ['permit ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255', 'permit ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255', 'permit ip any any'], a: 1, w: 'Source et destination inversées, masques identiques.' },
    { p: 'PARIS : <code>permit ip 10.1.0.0 0.0.255.255 10.20.0.0 0.0.0.255</code><br>Que configurer sur LYON ?', o: ['permit ip 10.20.0.0 0.0.0.255 10.1.0.0 0.0.0.255', 'permit ip 10.20.0.0 0.0.0.255 10.1.0.0 0.0.255.255', 'permit ip 10.20.0.0 0.0.255.255 10.1.0.0 0.0.255.255'], a: 1, w: 'Les wildcards suivent leur réseau : 10.1.0.0/16 reste /16.' },
    { p: 'PARIS en crypto map, LYON en VTI (sélecteurs 0.0.0.0/0 ↔ 0.0.0.0/0). Résultat ?', o: ['Ça marche', 'TS_UNACCEPTABLE : les sélecteurs ne correspondent pas', 'NO_PROPOSAL_CHOSEN'], a: 1, w: 'Une VTI négocie « tout vers tout » ; la crypto map, des sous-réseaux précis. Il faut le même modèle des deux côtés (ou des sélecteurs identiques).' },
  ] }),
  mission('vpn-2', 'Mission : la crypto map', 'Cette fois, Paris est en policy-based. Écris l\'ACL miroir et la crypto map de Lyon.'),
  quiz('Tu veux faire tourner OSPF entre les sites à travers le tunnel. Quelle approche ?', ['Crypto map', 'Route-based (VTI)', 'Les deux se valent'], 1, 'Une interface tunnel se comporte comme un vrai lien : un protocole de routage peut y former une adjacence.'),
  recap(['Policy-based : une ACL choisit le trafic (crypto map). Route-based : le routage vers Tunnel0 choisit.', 'IOS IKEv2 : proposal → policy → keyring → profile → transform-set → ipsec profile → tunnel → route.', 'Les ACL de crypto map doivent être en miroir exact, sinon TS_UNACCEPTABLE.', 'Pour du routage dynamique : VTI.']),
  ],
  cards: [['Différence policy-based / route-based ?', 'Policy-based : une ACL désigne le trafic chiffré. Route-based : ce qui est routé vers l\'interface tunnel est chiffré.'], ['Erreur IKEv2 si les ACL ne sont pas en miroir ?', 'TS_UNACCEPTABLE.'], ['Commande pour voir les compteurs de paquets chiffrés ?', 'show crypto ipsec sa (encaps/decaps).'], ['Ce qui relie transform-set et profil IKEv2 sur une VTI ?', 'crypto ipsec profile, appliqué par tunnel protection ipsec profile.']] },
// =================================================================== 6
{ id: 'c6', name: 'Chapitre 6', title: 'Les pièges du chemin', mins: 18,
  pitch: 'NAT, pare-feu, MTU : trois raisons pour lesquelles un tunnel parfait ne passe pas.',
  learn: ['NAT-T et UDP 4500', 'Les flux à ouvrir', 'L\'exemption de NAT et la MTU'],
  scenes: [
  say('ESP et la NAT ne s\'aiment pas', `<p>ESP n'est ni TCP ni UDP : il n'a pas de numéro de port. Une box ou un CGNAT, qui traduit des ports, ne sait pas quoi en faire.</p><p>Solution : <b>NAT-T</b> (NAT Traversal). Pendant IKE_SA_INIT, les pairs détectent la présence d'une NAT ; ils basculent alors sur <b>UDP 4500</b> et y encapsulent l'ESP. IKEv2 le fait automatiquement.</p>`),
  game('sort', 'Ouvre le pare-feu', 'Un VPN IPsec site à site doit traverser le pare-feu de bordure. Que faut-il autoriser ?', { cats: ['À autoriser', 'Inutile'], items: [['UDP 500 (IKE)', 0, 'Toujours nécessaire pour IKE.'], ['UDP 4500 (NAT-T)', 0, 'Dès qu\'une NAT est sur le chemin, tout passe par là.'], ['Protocole IP 50 (ESP)', 0, 'Sans NAT, les données voyagent en ESP natif.'], ['TCP 443', 1, 'C\'est pour les VPN SSL d\'accès distant, pas pour IPsec site à site.'], ['TCP 500', 1, 'IKE est en UDP.'], ['Protocole IP 51 (AH)', 1, 'Seulement si on utilise AH, ce qui n\'est presque jamais le cas.']] }),
  say('La NAT qui avale le tunnel', `<p>Sur un routeur IOS, la <b>NAT est appliquée avant la crypto map</b>. Si la règle de NAT Internet (« 10.1.0.0/24 vers tout ») attrape aussi le trafic vers Lyon, sa source devient 203.0.113.1… et ne correspond plus à l'ACL du VPN. Le paquet part en clair vers Internet, et meurt.</p>${cfg('ip access-list extended NAT-INET\n deny   ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255   ! exemption VPN\n permit ip 10.1.0.0 0.0.0.255 any                ! NAT Internet')}<p>C'est l'<b>exemption de NAT</b> (« no-NAT »). Sur un pare-feu, c'est une règle de NAT sans traduction placée au-dessus.</p>`),
  say('La MTU', `<p>Les en-têtes IPsec ajoutent 50 à 70 octets. Un paquet de 1500 octets ne tient plus : il est fragmenté, ou perdu si le bit DF est positionné. Symptôme typique : <b>le ping passe, mais les pages web ou les partages de fichiers se figent</b>.</p>${cfg('interface Tunnel0\n ip mtu 1400\n ip tcp adjust-mss 1360')}`),
  quiz('Le ping traverse le tunnel, mais le partage de fichiers se fige au milieu des transferts. Première piste ?', ['La clé PSK', 'La MTU / MSS', 'Le groupe DH'], 1, 'Les petits paquets passent, les gros non : signature classique d\'un problème de MTU.'),
  mission('vpn-3', 'Mission : la NAT qui avale le tunnel', 'Lyon est passé derrière un CGNAT. Deux erreurs sur Paris empêchent le tunnel, puis le trafic.'),
  recap(['Derrière une NAT : NAT-T, ESP encapsulé dans UDP 4500.', 'À ouvrir : UDP 500, UDP 4500, et ESP (IP 50).', 'La NAT passe avant le chiffrement : il faut une exemption de NAT pour le trafic VPN.', 'Paquets de grande taille bloqués : ip mtu et ip tcp adjust-mss sur le tunnel.']),
  ],
  cards: [['Port de NAT-T ?', 'UDP 4500.'], ['Flux à ouvrir pour un VPN IPsec site à site ?', 'UDP 500, UDP 4500 et le protocole IP 50 (ESP).'], ['Pourquoi une exemption de NAT ?', 'Parce que la NAT traduit la source avant le chiffrement ; le trafic ne correspondrait plus à la politique VPN.'], ['Symptôme d\'un problème de MTU ?', 'Le ping passe, mais les transferts volumineux se figent.']] },
// =================================================================== 7
{ id: 'c7', name: 'Chapitre 7', title: 'Le détective IPsec', mins: 18,
  pitch: 'Chaque message d\'erreur te dit à quelle étape ça casse.',
  learn: ['La méthode étape par étape', 'Lire les erreurs IKEv2', 'Tunnel UP mais rien ne passe'],
  scenes: [
  say('La méthode', `<ol class="rule"><li><b>Le pair répond-il ?</b> Aucune IKE SA, des retransmissions : routage vers l'IP publique, UDP 500/4500 bloqué, mauvaise adresse de pair.</li><li><b>IKE_SA_INIT</b> : <code>NO_PROPOSAL_CHOSEN</code> → propositions IKE.</li><li><b>IKE_AUTH</b> : <code>AUTHENTICATION_FAILED</code> → clé, identité, profil ou keyring.</li><li><b>Child SA</b> : <code>TS_UNACCEPTABLE</code> → ACL non miroir ; <code>NO_PROPOSAL_CHOSEN</code> sur la Child SA → transform set.</li><li><b>Tunnel UP, rien ne passe</b> : routage, exemption de NAT, ACL, MTU. Regarde les compteurs.</li></ol>`),
  say('Lire les compteurs', `${cfg('R# show crypto ipsec sa\n    #pkts encaps: 25, #pkts encrypt: 25\n    #pkts decaps: 0,  #pkts decrypt: 0')}<p><b>encaps qui monte, decaps à 0</b> : tu envoies, mais rien ne revient. Le problème est <b>en face</b> (route retour, NAT, pare-feu sur le chemin).</p><p><b>Les deux à 0</b> : ton trafic n'entre même pas dans le tunnel. Le problème est <b>chez toi</b> (route, ACL de crypto map, NAT).</p>`),
  game('pick', 'Diagnostic express', 'Un symptôme, une cause.', { rounds: [
    { p: '<code>Received NOTIFY payload: NO_PROPOSAL_CHOSEN</code>, aucune IKE SA.', o: ['Clé pré-partagée', 'Algorithmes ou groupe DH IKE', 'ACL de la crypto map'], a: 1, w: 'IKE_SA_INIT : les propositions ne se recoupent pas.' },
    { p: '<code>Received NOTIFY payload: AUTHENTICATION_FAILED</code>', o: ['MTU', 'Clé, identité ou keyring', 'Transform set'], a: 1, w: 'IKE_AUTH : la preuve d\'identité est refusée.' },
    { p: 'IKE SA READY, mais <code>TS_UNACCEPTABLE</code>.', o: ['ACL de crypto map pas en miroir', 'Port 4500 bloqué', 'Groupe DH'], a: 0, w: 'La Child SA est refusée : les sélecteurs de trafic diffèrent.' },
    { p: 'Tunnel UP. Sur Paris : encaps 40, decaps 0.', o: ['Problème chez Paris', 'Problème côté Lyon (retour)', 'Problème de proposition'], a: 1, w: 'Paris envoie bien ; c\'est le retour qui manque.' },
    { p: 'Aucune IKE SA. « Maximum number of retransmissions reached », aucune réponse du pair.', o: ['Clé pré-partagée', 'Le pair ne reçoit pas ou ne répond pas : routage, UDP 500 filtré, mauvaise IP', 'Transform set'], a: 1, w: 'Sans réponse, la négociation n\'a même pas commencé.' },
  ] }),
  mission('vpn-4', 'Mission : le détective', 'Trois erreurs côté Lyon, une par étape. Suis la méthode.'),
  recap(['Pas de réponse → réseau / UDP 500-4500. NO_PROPOSAL_CHOSEN → algorithmes. AUTHENTICATION_FAILED → identité ou clé. TS_UNACCEPTABLE → sélecteurs.', 'encaps sans decaps : regarde en face. Rien du tout : regarde chez toi.', 'Outils : show crypto ikev2 sa, show crypto ipsec sa, debug crypto ikev2.']),
  ],
  cards: [['encaps > 0 et decaps = 0 : où chercher ?', 'Côté pair / chemin retour (route, NAT, pare-feu).'], ['TS_UNACCEPTABLE signifie ?', 'Les sélecteurs de trafic (ACL / proxy-ID) ne sont pas en miroir.'], ['Aucune réponse du pair : 3 causes ?', 'Pas de route vers son IP publique, UDP 500/4500 filtré, mauvaise adresse de pair.']] },
// =================================================================== 8
{ id: 'c8', name: 'Chapitre 8', title: 'Les nomades', mins: 14,
  pitch: 'Un ordinateur portable, un café, et l\'accès au réseau de l\'entreprise.',
  learn: ['VPN SSL/TLS et IPsec d\'accès distant', 'Portail, passerelle et agent', 'Split tunneling, always-on, posture'],
  scenes: [
  say('Le VPN d\'accès distant', `<p>Un salarié en déplacement lance un <b>client VPN</b> sur son poste. Deux grandes technologies :</p><div class="duo"><div><h4>VPN SSL/TLS</h4><p>Le tunnel repose sur TLS (TCP 443), parfois DTLS en UDP. Passe presque partout, même derrière les Wi-Fi d'hôtel. AnyConnect, Fortinet SSL VPN…</p></div><div><h4>IPsec / IKEv2 client</h4><p>Plus performant. GlobalProtect préfère IPsec (UDP 4501) et se replie sur SSL (TCP 443) si ça bloque.</p></div></div>`),
  say('Portail, passerelle, agent', `<p>Chez Palo Alto <b>GlobalProtect</b> :</p><ul><li>le <b>portail</b> authentifie l'utilisateur et distribue la configuration ;</li><li>les <b>passerelles</b> terminent les tunnels (on peut en avoir plusieurs : l'agent choisit la plus proche) ;</li><li>l'<b>agent</b> sur le poste fait le lien, et peut envoyer un rapport de <b>posture</b> (HIP) : antivirus à jour, disque chiffré…</li></ul><p>Authentification moderne : <b>SAML</b> vers l'annuaire (Entra ID, par exemple) + <b>MFA</b>, éventuellement complétée par un <b>certificat machine</b>.</p>`),
  say('Tout dans le tunnel, ou pas ?', `<div class="duo"><div><h4>Full tunnel</h4><p>Tout le trafic du poste passe par l'entreprise : contrôle maximal, mais charge et latence (même YouTube passe par le siège).</p></div><div><h4>Split tunnel</h4><p>Seuls les réseaux internes passent dans le tunnel ; le reste sort en direct. Plus léger, mais moins contrôlé. On peut aussi exclure seulement certaines applications SaaS lourdes (visio).</p></div></div><p><b>Always-on</b> : le tunnel monte dès l'ouverture de session (voire avant, en <i>pre-logon</i>), sans action de l'utilisateur.</p>`),
  game('sort', 'Dans le tunnel ou en direct ?', 'Politique : split tunnel, seules les ressources internes passent dans le VPN.', { cats: ['Dans le tunnel', 'En direct'], items: [['Serveur de fichiers 10.1.0.20', 0], ['ERP interne erp.aurora.local', 0], ['Vidéo YouTube', 1], ['Contrôleur de domaine 10.1.0.5', 0], ['Mises à jour Windows Update', 1, 'Lourdes et publiques : en direct.'], ['Intranet RH (10.1.0.30)', 0]] }),
  quiz('Un consultant est bloqué dans un hôtel qui n\'autorise que le web. Que fait GlobalProtect ?', ['Il abandonne', 'Il se replie sur SSL/TLS (TCP 443)', 'Il passe en AH'], 1, 'C\'est tout l\'intérêt du repli SSL : TCP 443 passe presque partout.'),
  recap(['Accès distant : client VPN sur le poste, en SSL/TLS (TCP 443) ou IPsec.', 'GlobalProtect : portail (configuration), passerelles (tunnels), agent (poste, posture HIP).', 'Authentification : SAML + MFA, certificats machine.', 'Full tunnel = contrôle ; split tunnel = performance. Always-on = sans action de l\'utilisateur.']),
  ],
  cards: [['Rôle du portail GlobalProtect ?', 'Authentifier l\'utilisateur et lui fournir sa configuration (liste des passerelles…).'], ['Split tunnel ?', 'Seul le trafic vers les réseaux internes passe dans le VPN ; le reste sort en direct.'], ['Port d\'un VPN SSL ?', 'TCP 443 (et souvent DTLS en UDP).'], ['Qu\'est-ce qu\'un contrôle HIP / de posture ?', 'Vérifier l\'état du poste (antivirus, chiffrement, patchs) avant d\'autoriser l\'accès.']] },
// =================================================================== 9
{ id: 'c9', name: 'Chapitre 9', title: 'À grande échelle', mins: 18,
  pitch: 'Trois sites, c\'est facile. Trois cents, c\'est une architecture.',
  learn: ['Maillage complet contre hub-and-spoke', 'GRE over IPsec et DMVPN', 'Le passage au SD-WAN'],
  scenes: [
  game('hubspoke', 'L\'explosion des tunnels', 'Ajoute des sites et compare les deux architectures.'),
  say('Hub-and-spoke', `<p>Chaque agence (<b>spoke</b>, rayon) n'a qu'un tunnel : vers le <b>hub</b> (le siège). Pour qu'une agence parle à une autre, le trafic passe par le hub. Il faut donc des <b>routes</b> : chaque rayon envoie tout le trafic inter-sites dans son tunnel, et le hub sait vers quel rayon renvoyer.</p><p>Inconvénient : le hub devient un point de passage obligé (charge, latence, panne).</p>`),
  say('GRE, DMVPN et SD-WAN', `<ul><li><b>GRE over IPsec</b> : GRE transporte le multicast (donc OSPF, EIGRP), IPsec chiffre. Historique, encore très répandu.</li><li><b>DMVPN</b> (Cisco) : un seul tunnel multipoint (mGRE) sur le hub, les rayons s'y enregistrent dynamiquement (<b>NHRP</b>), et peuvent monter un tunnel <b>direct entre eux à la demande</b>, le tout chiffré par <b>IPsec</b>. Configuration du hub qui ne grossit pas avec le nombre d'agences.</li><li><b>SD-WAN</b> : un contrôleur central pousse la configuration, crée les tunnels IPsec automatiquement sur plusieurs liens (fibre, 4G…) et choisit le meilleur chemin par application. C'est la suite logique, souvent intégrée au SASE.</li></ul>`),
  quiz('Avec 30 agences en maillage complet, combien de tunnels ?', ['30', '435', '900'], 1, 'n(n−1)/2 = 30 × 29 / 2 = 435. En hub-and-spoke : 29.'),
  quiz('Pourquoi ajouter GRE sous IPsec ?', ['Pour chiffrer deux fois', 'Pour transporter du multicast et donc des protocoles de routage', 'Pour éviter la NAT'], 1, 'IPsec seul (en crypto map) ne transporte pas le multicast ; GRE oui.'),
  mission('vpn-5', 'Mission : le hub et ses rayons', 'Nantes rejoint le réseau. Construis le rayon, puis le chemin Nantes ↔ Lyon via Paris.'),
  recap(['Maillage complet : n(n−1)/2 tunnels. Hub-and-spoke : n−1.', 'En hub-and-spoke, les routes inter-sites pointent vers le hub.', 'GRE over IPsec pour le multicast ; DMVPN pour l\'échelle et les tunnels directs à la demande.', 'SD-WAN : tunnels IPsec automatisés et pilotés par un contrôleur.']),
  ],
  cards: [['Nombre de tunnels en maillage complet ?', 'n(n−1)/2.'], ['Les 3 briques de DMVPN ?', 'mGRE, NHRP et IPsec.'], ['Pourquoi GRE over IPsec ?', 'Pour transporter le multicast (protocoles de routage) dans un tunnel chiffré.']] },
// =================================================================== 10
{ id: 'c10', name: 'Chapitre 10', title: 'La nouvelle génération', mins: 14,
  pitch: 'WireGuard, ZTNA, post-quantique : où vont les VPN.',
  learn: ['WireGuard et le routage par clé', 'ZTNA contre VPN', 'La menace quantique'],
  scenes: [
  say('WireGuard', `<p>Un VPN moderne, très court (quelques milliers de lignes de code) et rapide. Pas de négociation d'algorithmes : un jeu fixe et moderne (<b>Curve25519</b>, <b>ChaCha20-Poly1305</b>). UDP, souvent sur le port 51820.</p>${cfg('[Interface]\nPrivateKey = (clé privée de Paris)\nAddress = 172.16.0.1/30\nListenPort = 51820\n\n[Peer]\nPublicKey = (clé PUBLIQUE de Lyon)\nEndpoint = 198.51.100.2:51820\nAllowedIPs = 172.16.0.2/32, 10.2.0.0/24')}<p><b>AllowedIPs</b> fait deux choses : ce qui est routé vers ce pair, et ce qu'on accepte de lui. C'est le <i>cryptokey routing</i>.</p>`),
  game('pick', 'Configure WireGuard', 'Trois questions sur la configuration ci-dessus.', { rounds: [
    { p: 'Dans la section <code>[Peer]</code> de Paris, quelle clé met-on ?', o: ['La clé privée de Lyon', 'La clé publique de Lyon', 'La clé publique de Paris'], a: 1, w: 'Une clé privée ne quitte jamais son équipement.' },
    { p: 'Le PC 10.2.0.50 de Lyon envoie un paquet à Paris. Est-il accepté ?', o: ['Oui, 10.2.0.50 est dans AllowedIPs', 'Non, seule 172.16.0.2 est autorisée'], a: 0, w: '10.2.0.0/24 est dans AllowedIPs du pair Lyon.' },
    { p: 'Paris veut aussi joindre 10.3.0.0/24 (Nantes) via Lyon. Que faut-il ?', o: ['Rien', 'Ajouter 10.3.0.0/24 dans AllowedIPs du pair Lyon', 'Changer le port'], a: 1, w: 'AllowedIPs sert de table de routage du tunnel.' },
  ] }),
  say('ZTNA : au-delà du VPN', `<p>Un VPN classique donne accès à un <b>réseau</b> : une fois connecté, on peut souvent tout atteindre. Le <b>ZTNA</b> (Zero Trust Network Access) donne accès à une <b>application</b> précise, après vérification de l'identité, du poste et du contexte, à chaque demande.</p><p>En pratique, de nombreuses entreprises font coexister les deux : ZTNA pour les applications web et SaaS, VPN pour le reste. Le ZTNA est l'une des briques du <b>SASE</b>.</p>`),
  say('La menace quantique', `<p>Un ordinateur quantique suffisamment puissant casserait Diffie-Hellman et RSA. Le risque concret dès aujourd'hui : <b>« enregistrer maintenant, déchiffrer plus tard »</b>. Les standards post-quantiques existent (le NIST a publié <b>ML-KEM</b>), et IKEv2 sait déjà combiner plusieurs échanges de clés (RFC 9370) pour ajouter une couche post-quantique au DH classique.</p>`),
  quiz('Différence essentielle entre VPN d\'accès distant et ZTNA ?', ['Le ZTNA est plus rapide', 'Le VPN ouvre un accès au réseau ; le ZTNA à une application précise, vérifiée à chaque accès', 'Aucune'], 1, 'Moindre privilège : on n\'expose plus le réseau, seulement l\'application.'),
  recap(['WireGuard : clés publiques, algorithmes fixes, UDP 51820, AllowedIPs = routage + filtrage.', 'ZTNA : accès par application, après vérification de l\'identité et du poste.', 'Post-quantique : ML-KEM, et IKEv2 qui combine plusieurs échanges de clés.']),
  ],
  cards: [['Que fait AllowedIPs dans WireGuard ?', 'Définit à la fois ce qui est routé vers le pair et les sources acceptées de lui.'], ['VPN contre ZTNA ?', 'VPN : accès au réseau. ZTNA : accès à une application, vérifié à chaque fois.'], ['Pourquoi s\'inquiéter du quantique dès maintenant ?', '« Enregistrer maintenant, déchiffrer plus tard » : le trafic capturé aujourd\'hui pourrait être déchiffré demain.']] },
// =================================================================== 11
{ id: 'c11', name: 'Finale', title: 'La nuit du tunnel', mins: 20,
  pitch: 'Trois erreurs, deux routeurs, une deadline à 8 h.',
  learn: ['Toute la méthode, d\'un bout à l\'autre', 'Combiner IKE, NAT et sélecteurs', 'Garder la tête froide'],
  scenes: [
  game('order', 'La méthode, une dernière fois', 'Remets les vérifications dans l\'ordre.', { items: ['Le pair répond (UDP 500/4500)', 'IKE_SA_INIT : propositions', 'IKE_AUTH : identité et clé', 'Child SA : transform set et sélecteurs', 'Trafic : routes, NAT, compteurs'] }),
  mission('vpn-6', 'Boss final : la nuit du tunnel', 'Trois erreurs, réparties sur Paris et Lyon. Le directeur présente à 8 h.'),
  say('Et ensuite ?', `<p>Tu sais maintenant construire, sécuriser et dépanner un VPN IPsec, comprendre un VPN d'accès distant, et situer WireGuard et le ZTNA.</p><p>Prochaines étapes logiques : le <b>routage BGP</b> (souvent utilisé sur ces tunnels avec le cloud et le SD-WAN), puis <b>Zero Trust et SASE</b>.</p>`),
  recap(['Méthode : réponse du pair → IKE_SA_INIT → IKE_AUTH → Child SA → trafic.', 'Erreur fréquente en production : la NAT, l\'ACL miroir et une adresse de pair mal saisie.', 'Vérifie toujours les deux côtés et les deux sens.']),
  ],
  cards: [['Les 5 étapes du dépannage IPsec ?', 'Réponse du pair, IKE_SA_INIT, IKE_AUTH, Child SA, trafic (routes / NAT / compteurs).']] },
];
})(window);
