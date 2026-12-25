/* Uptime — lab blanc CCIE, module Design, scénario 1. AMORCE : cinq questions pour prouver le socle, à remplacer par un scénario
   complet (une vingtaine de questions). Format : tools/certif/LAB.md. */
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
L.ccie['des-1'] = {
  title: 'Un stade de plus',
  draft: 1,
  docs: [
    { id: 'karim', t: 'Courriel de Karim', body: [
      { meta: [['De', 'Karim, DSI'], ['Objet', 'Raccordement du stade Arena Nord']] },
      'Aurora reprend l\'exploitation du stade Arena Nord en mars. Il faut le raccorder au siège, en IPv4 et en IPv6.',
      { list: [
        'Une coupure doit être détectée en moins de 500 millisecondes.',
        'Nous n\'ajoutons aucun protocole de routage : l\'équipe n\'en exploite qu\'un, OSPF.',
        'Aucune route statique vers les sites : le dernier incident venait de là.',
        'Un incident au stade ne doit pas se voir dans les tables du siège : une seule route par famille suffit.',
      ] },
      'Personne n\'est d\'astreinte le dimanche, jour de match.',
    ] },
    { id: 'schema', t: 'Schéma du réseau', body: [
      { svg: '<svg viewBox="0 0 560 210" role="img" aria-label="Schéma du réseau"><path class="l" d="M110 100H210M290 100H430"/><rect class="n" x="30" y="76" width="80" height="48" rx="10"/><rect class="n" x="210" y="76" width="80" height="48" rx="10"/><rect class="n" x="430" y="76" width="90" height="48" rx="10"/><text x="70" y="105" text-anchor="middle">COEUR</text><text x="250" y="105" text-anchor="middle">S1</text><text x="475" y="105" text-anchor="middle">N1</text><text class="s" x="160" y="90" text-anchor="middle">area 0</text><text class="s" x="360" y="90" text-anchor="middle">fibre Nord</text><text class="s" x="70" y="150" text-anchor="middle">siège</text><text class="s" x="250" y="150" text-anchor="middle">siège, bordure</text><text class="s" x="475" y="150" text-anchor="middle">stade</text></svg>',
        alt: 'COEUR et S1 sont au siège, dans l\'area 0. La fibre Nord relie S1 à N1, le seul routeur du stade.' },
      { code: ['S1# show running-config | section router ospf', 'router ospfv3 1', ' address-family ipv4 unicast', ' address-family ipv6 unicast'] },
    ] },
    { id: 'liens', t: 'Offre de l\'opérateur', body: [
      { table: { head: ['Liaison', 'Débit', 'MTU IP', 'Remarque'], rows: [['Fibre Nord', '1 Gbit/s', '1500', 'Une coupure chez l\'opérateur ne fait pas tomber le port du client']] } },
      'Le lien traverse deux commutateurs de l\'opérateur, sans accès pour le client.',
    ] },
    { id: 'secours', t: 'Second courriel de l\'opérateur', at: 'q4', body: [
      { meta: [['De', 'Opérateur Nord'], ['Objet', 'Liaison de secours 5G']] },
      'La liaison de secours 5G sera livrée en même temps que la fibre, entre S1 et N1.',
      { list: [
        'Elle transporte des paquets IP de 1400 octets au plus et jette les autres sans prévenir.',
        'Elle est facturée au volume : elle ne doit servir que si la fibre est coupée.',
        'La visioconférence du stade y passera aussi, en UDP et en IPv6.',
      ] },
    ] },
  ],
  qs: [
    { id: 'q1', pt: '1.4.c', see: 'cciigp', pts: 2,
      q: 'Comment intégrer le stade au routage d\'Aurora ?',
      o: [
        { t: 'Étendre l\'area 0 jusqu\'à N1', why: 'Dans une même area, chaque routeur a tous les détails : impossible de résumer entre S1 et COEUR.', ref: ['karim', 'une seule route par famille suffit.'] },
        { t: 'Créer une area 1 et résumer les réseaux du stade sur S1', ok: 1, why: 'S1 devient ABR. Un résumé par famille cache au siège les changements internes au stade.', ref: ['karim', 'Un incident au stade ne doit pas se voir dans les tables du siège'] },
        { t: 'Utiliser EIGRP au stade et redistribuer sur S1', why: 'Le résumé serait possible, mais l\'équipe devrait exploiter un second protocole.', ref: ['karim', 'Nous n\'ajoutons aucun protocole de routage'] },
        { t: 'Poser une route statique par famille sur S1 et la redistribuer', why: 'Une seule route apparaîtrait bien au siège, mais elle serait statique.', ref: ['karim', 'Aucune route statique vers les sites'] },
      ] },
    { id: 'q2', pt: '1.2.j', see: 'cciroute', pts: 2,
      q: 'Quel mécanisme détecte une coupure de la fibre dans le délai demandé ?',
      o: [
        { t: 'BFD entre S1 et N1, associé à OSPF', ok: 1, why: 'Trois paquets perdus à 150 ms d\'intervalle suffisent : la coupure est vue en 450 ms environ, même si le port reste allumé.', ref: ['karim', 'Une coupure doit être détectée en moins de 500 millisecondes.'] },
        { t: '`carrier-delay msec 0` sur les deux interfaces', why: 'Ce réglage accélère la réaction à une perte de signal. Ici, le signal ne disparaît pas.', ref: ['liens', 'Une coupure chez l\'opérateur ne fait pas tomber le port du client'] },
        { t: 'Des hello OSPF rapides, avec `dead-interval minimal`', why: 'Le délai de détection de ces hello rapides est d\'une seconde, soit deux fois trop.', ref: ['karim', 'en moins de 500 millisecondes'] },
        { t: 'Une sonde IP SLA toutes les secondes, suivie par un objet', why: 'La sonde part au mieux une fois par seconde, et un objet suivi ne retire pas une route OSPF.', ref: ['karim', 'en moins de 500 millisecondes'] },
      ] },
    { id: 'q3', pt: '1.4.c', see: 'cciigp', pts: 3,
      q: 'Karim retient une area 1 pour le stade, portée par la fibre Nord. Quel est le rôle OSPF de chaque routeur ?',
      opts: ['ABR', 'ASBR', 'Routeur interne à l\'area 0', 'Routeur interne à l\'area 1'],
      rows: [
        { t: 'COEUR', a: 2, why: 'Toutes ses interfaces restent dans l\'area 0.', ref: ['schema', 'COEUR et S1 sont au siège, dans l\'area 0.'] },
        { t: 'S1', a: 0, why: 'Il a une interface dans l\'area 0 et une autre dans l\'area 1 : c\'est lui qui résume.', ref: ['schema', 'La fibre Nord relie S1 à N1'] },
        { t: 'N1', a: 3, why: 'Il est seul au stade, avec toutes ses interfaces dans l\'area 1. Rien n\'y est redistribué, donc il n\'est pas ASBR.', ref: ['schema', 'N1, le seul routeur du stade.'] },
      ] },
    { id: 'q4', pt: '1.2.k', see: 'cciroute', pts: 3, pick: 2,
      q: 'Quels réglages, posés aux deux bouts de la liaison 5G, évitent que des paquets disparaissent sans prévenir ?',
      o: [
        { t: '`ip ospf mtu-ignore`', why: 'Le voisinage monterait malgré des MTU différentes, mais les gros paquets seraient toujours jetés.', ref: ['secours', 'jette les autres sans prévenir'] },
        { t: '`ip mtu 1400`', ok: 1, why: 'Le routeur fragmente ou prévient l\'émetteur avant que l\'opérateur ne jette le paquet IPv4.', ref: ['secours', 'des paquets IP de 1400 octets au plus'] },
        { t: '`ip tcp adjust-mss 1360`', why: 'Ce réglage ne protège que les connexions TCP. La visioconférence n\'en profite pas.', ref: ['secours', 'La visioconférence du stade y passera aussi, en UDP et en IPv6.'] },
        { t: '`ipv6 mtu 1400`', ok: 1, why: 'L\'IPv6 a sa propre MTU : le routeur renvoie alors un message Packet Too Big à l\'émetteur.', ref: ['secours', 'en UDP et en IPv6'] },
        { t: '`mtu 9000`', why: 'Le routeur enverrait des paquets encore plus gros, que l\'opérateur jetterait.', ref: ['secours', '1400 octets au plus'] },
      ] },
    { id: 'q5', pt: '1.4.d', see: 'cciigp', pts: 2,
      q: 'Comment réserver la liaison 5G au secours ?',
      o: [
        { t: 'Relever le coût OSPF de la 5G sur N1 seulement', why: 'S1 répartirait encore le trafic vers le stade entre les deux liaisons : le coût se règle dans chaque sens.', ref: ['secours', 'elle ne doit servir que si la fibre est coupée.'] },
        { t: 'Laisser l\'interface 5G en `shutdown` et l\'activer au besoin', why: 'La bascule dépendrait d\'une personne présente au bon moment.', ref: ['karim', 'Personne n\'est d\'astreinte le dimanche'] },
        { t: 'Relever la distance administrative d\'OSPF sur S1', why: 'Les deux chemins viennent du même processus OSPF : la distance ne les départage pas, seul le coût le fait.', ref: ['secours', 'elle ne doit servir que si la fibre est coupée.'] },
        { t: 'Relever le coût OSPF de la 5G sur S1 et sur N1, dans les deux familles', ok: 1, why: 'La fibre gagne dans les deux sens. La 5G prend le relais toute seule si la fibre tombe.', ref: ['secours', 'Elle est facturée au volume'] },
      ] },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);
