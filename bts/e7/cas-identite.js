/* Uptime — module E7, cas court « nom de domaine, courriels et certificat ». Organisation, personnes et adresses inventées.
   Texte officiel cité : Cybermalveillance.gouv.fr, relevé le 24/12/2026. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-identite'] = {
  id: 'cas-identite', org: 'Fromagerie des Trois Vaux', title: 'Nom de domaine et courriels au nom de l\'entreprise', minutes: 35,
  contexte: [
    'La fromagerie des Trois Vaux, 27 salariés, vend ses fromages en ligne. Chaque semaine, elle envoie une lettre d\'information à 8 600 clients.',
    'Tu travailles chez **Lumis Conseil**, son prestataire informatique. La responsable des ventes, Capucine Hamel, t\'appelle le 22 novembre 2027 : des clients reçoivent de fausses promotions, la lettre d\'information arrive dans les indésirables, et la nouvelle boutique affiche un avertissement.',
  ],
  lexique: [['SPF', 'Enregistrement DNS qui liste les serveurs autorisés à envoyer du courrier pour un domaine'], ['DKIM', 'Signature ajoutée au courriel par le serveur d\'envoi, au nom d\'un domaine'], ['DMARC', 'Enregistrement DNS qui dit quoi faire d\'un courriel qui échoue aux contrôles, et à qui envoyer des rapports'], ['Certificat', 'Document électronique qui permet au navigateur de vérifier le nom d\'un site et de chiffrer l\'échange']],
  docs: [
    { id: 'dns', title: 'Enregistrements DNS de troisvaux.example', body: [
      { pre: 'troisvaux.example.         MX   10 relais.troisvaux.example.\nrelais.troisvaux.example.  A    203.0.113.60\ntroisvaux.example.         TXT  "v=spf1 ip4:203.0.113.60 ~all"\n_dmarc.troisvaux.example.  TXT  "v=DMARC1; p=none; rua=mailto:rapports@troisvaux.example"' },
      { ul: ['**SPF** se lit de gauche à droite. `~all` déclare les autres serveurs suspects, `-all` les refuse.', '**DMARC** : `p=none` ne rien faire, `p=quarantine` mettre à l\'écart, `p=reject` refuser. Un courriel passe si SPF **ou** DKIM réussit au nom du même domaine que l\'expéditeur affiché.', '`rua` donne l\'adresse où arrivent les rapports.'] },
      'Depuis le 1er novembre, la lettre d\'information est envoyée par la société **Courrielle**, depuis ses serveurs `192.0.2.0/28`. L\'expéditeur et l\'adresse de retour sont en `@troisvaux.example`. Courrielle signe en DKIM avec son propre domaine. Elle peut signer au nom de son client, si celui-ci publie une clé dans son DNS.',
    ] },
    { id: 'rapport', title: 'Rapport DMARC, semaine du 15 au 21 novembre 2027', body: [
      { t: ['Serveur d\'envoi', 'Courriels', 'SPF pour troisvaux.example', 'DKIM pour troisvaux.example'], r: [['203.0.113.60', '1 240', 'réussi', 'réussi'], ['192.0.2.10', '8 600', 'échec', 'échec'], ['198.51.100.91', '3 150', 'échec', 'échec']] },
      'Tous ces courriels affichent un expéditeur en `@troisvaux.example`. Personne à la fromagerie ni chez Courrielle ne connaît `198.51.100.91`.',
    ] },
    { id: 'sites', title: 'Trois sites et leurs certificats', body: [
      { t: ['Site', 'Noms inscrits dans le certificat', 'Fin de validité', 'Autorité', 'Navigateur'], cap: 'Relevé du 22 novembre 2027', r: [['www.troisvaux.example', 'troisvaux.example, www.troisvaux.example', '14/01/2028', 'Reconnue', 'Cadenas'], ['boutique.troisvaux.example', 'troisvaux.example, www.troisvaux.example', '14/01/2028', 'Reconnue', 'Avertissement'], ['trois-vaux.example', 'trois-vaux.example', '02/02/2028', 'Reconnue', 'Cadenas']] },
      'Les deux premiers sites appartiennent à la fromagerie. Le troisième a été créé le 9 novembre par un inconnu : il copie la boutique et encaisse des commandes jamais livrées.',
      { loi: ['Capucine Hamel : « Le faux site a le cadenas et pas notre boutique ! Les clients vont croire que c\'est nous, les escrocs. »'] },
    ] },
    { id: 'reagir', title: 'Réagir à un site qui usurpe le nom d\'une entreprise', src: ['Cybermalveillance.gouv.fr, usurpation d\'identité professionnelle par un site frauduleux', 'https://www.cybermalveillance.gouv.fr/tous-nos-contenus/fiches-reflexes/usurpation-site-internet-professionnel'], body: [
      { ul: ['Conserver les preuves : adresse, mentions légales, captures d\'écran, témoignages de clients.', 'Trouver l\'hébergeur et le bureau d\'enregistrement du nom grâce au service public Whois ou RDAP, puis leur demander la fermeture du site et le blocage du nom.', 'Déposer plainte. L\'escroquerie, l\'usurpation d\'identité et la contrefaçon de marque peuvent être retenues.', 'Signaler le site à Phishing Initiative, et le moyen de paiement à la société qui l\'encaisse.', 'Prévenir les clients.'] },
      'Il existe aussi des procédures payantes pour obtenir la suppression d\'un nom de domaine ou sa récupération : auprès de l\'Afnic pour les noms en `.fr`, et la procédure UDRP pour les noms en `.com`, `.net` ou `.org`.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Protection du nom de la fromagerie', missions: [{ title: 'Courriels, certificat et faux site', docs: ['dns', 'rapport', 'sites', 'reagir'], intro: 'Tu réponds aux trois inquiétudes de Capucine Hamel, dans l\'ordre des preuves.', qs: [
    { id: 'A.1.1', comp: 'B3.2.a', lignes: 4, q: 'Identifier dans le rapport le serveur du fraudeur, puis expliquer pourquoi les courriels de Courrielle échouent aussi.',
      champs: [{ id: 'ip', label: 'Serveur du fraudeur', type: 'ip', ok: ['198.51.100.91'], pts: 1 }], grille: [[1, 'SPF : les serveurs de Courrielle ne sont pas dans la liste.'], [1, 'DKIM : Courrielle signe avec son propre domaine, pas celui de la fromagerie.']],
      rep: ['**`198.51.100.91`** : inconnu de tous, 3 150 courriels. `192.0.2.10` appartient à la plage de Courrielle, et son volume est celui de la lettre d\'information.', 'Courrielle est légitime, mais mal déclarée. Ses serveurs manquent dans SPF. Sa signature DKIM porte un autre nom que l\'expéditeur affiché. Aucun des deux contrôles ne réussit.'],
      err: ['Désigner `192.0.2.10` parce qu\'il envoie le plus : c\'est le prestataire du client.', 'Conclure que tout échec est une fraude.'], voir: ['btsidentite'] },
    { id: 'A.1.2', comp: 'B3.2.a', q: 'Écrire l\'enregistrement SPF qui autorise le relais et les serveurs de Courrielle, et refuse tous les autres.',
      champs: [{ id: 'spf', label: 'Enregistrement SPF', type: 'txt', ok: ['v=spf1 ip4:203.0.113.60 ip4:192.0.2.0/28 -all', 'v=spf1 ip4:192.0.2.0/28 ip4:203.0.113.60 -all', 'v=spf1 mx ip4:192.0.2.0/28 -all', 'v=spf1 ip4:192.0.2.0/28 mx -all', 'v=spf1 ip4:203.0.113.60/32 ip4:192.0.2.0/28 -all', 'v=spf1 a:relais.troisvaux.example ip4:192.0.2.0/28 -all'], pts: 2, ex: 'v=spf1 …' }],
      rep: [{ pre: 'v=spf1 ip4:203.0.113.60 ip4:192.0.2.0/28 -all' }, 'On modifie l\'enregistrement existant. En plus, Courrielle doit signer en DKIM au nom de `troisvaux.example` : la signature résiste mieux aux transferts de courriels que SPF.'],
      err: ['Ajouter un second enregistrement SPF : un domaine ne doit en avoir qu\'un, sinon le contrôle échoue.', 'Autoriser seulement `192.0.2.10` : Courrielle peut envoyer depuis toute sa plage.', 'Garder `~all` : la question demande un refus.'], voir: ['btsidentite'] },
    { id: 'A.1.3', comp: 'B3.2.a', lignes: 5, q: 'Expliquer ce qui arriverait si DMARC passait à `p=reject` dès aujourd\'hui, puis proposer un ordre de mise en place.',
      grille: [[1, 'Les 8 600 lettres d\'information seraient refusées, en même temps que la fraude.'], [1, 'L\'ordre : corriger SPF et DKIM, vérifier un rapport, passer à `quarantine`, puis à `reject`.']],
      rep: ['Les courriels du fraudeur seraient refusés, mais aussi les 8 600 lettres de Courrielle, qui échouent aux mêmes contrôles.', { ol: ['Corriger SPF, et faire signer Courrielle au nom de la fromagerie.', 'Lire le rapport suivant : tous les envois légitimes doivent réussir.', 'Passer à `p=quarantine` et surveiller deux ou trois semaines.', 'Passer à `p=reject`.'] }],
      err: ['Rester en `p=none` par prudence : les faux courriels continuent d\'arriver.', 'Croire que `reject` arrêtera aussi le faux site : il utilise un autre domaine.'], voir: ['btsidentite'] },
    { id: 'A.1.4', comp: 'B3.2.a', lignes: 5, q: 'Identifier la cause de l\'avertissement sur la boutique, puis répondre à la remarque de Capucine Hamel sur le cadenas.',
      champs: [{ id: 'c', label: 'Cause de l\'avertissement', type: 'choix', options: ['Certificat expiré', 'Nom du site absent du certificat', 'Autorité inconnue'], ok: ['Nom du site absent du certificat'], pts: 1 }], grille: [[1, 'La correction : un certificat qui contient `boutique.troisvaux.example`.'], [1, 'Le cadenas : l\'échange est chiffré avec le site dont le nom est affiché ; il ne dit rien de l\'honnêteté de son propriétaire.']],
      rep: ['Le certificat installé couvre `troisvaux.example` et `www`, pas `boutique`. Il faut en demander un qui contient ce nom, puis prévoir son renouvellement automatique avant l\'échéance.', 'Le cadenas du faux site est normal : son propriétaire contrôle bien `trois-vaux.example`, il a donc pu obtenir un certificat pour ce nom. Le cadenas garantit que l\'on parle à ce site, sans être écouté. Il ne garantit pas que ce site est honnête. C\'est le **nom** qu\'il faut lire.'],
      err: ['Conseiller aux clients d\'ignorer l\'avertissement : ils s\'habitueraient à le faire partout.', 'Répondre « certificat expiré » : il est valable jusqu\'en janvier.'], voir: ['btsidentite', 'btsweb'] },
    { id: 'A.1.5', comp: 'B3.2.a', lignes: 5, q: 'Proposer deux démarches pour faire cesser le faux site, en précisant ce qu\'il faut réunir avant.',
      grille: [[1, 'Les preuves d\'abord : captures datées, adresse, mentions, témoignages et paiements de clients.'], [1, 'Deux démarches adaptées : signalement à l\'hébergeur ou au bureau d\'enregistrement, plainte, Phishing Initiative, société de paiement.']],
      rep: ['**Avant tout** : captures datées du faux site, adresse exacte, date de création du nom, commandes et témoignages de clients trompés. Une fois le site fermé, il sera trop tard.', { ul: ['**Demander la fermeture** à l\'hébergeur et le blocage du nom au bureau d\'enregistrement, trouvés grâce au Whois.', '**Déposer plainte** et signaler le site à Phishing Initiative, pour que les navigateurs l\'affichent comme dangereux.'] }, 'En parallèle, un message aux clients rappelle la seule bonne adresse, sans tiret.'],
      err: ['Demander la suppression du nom à son propre bureau d\'enregistrement : il ne gère pas forcément celui du fraudeur.', 'Se contenter d\'acheter d\'autres noms proches : utile pour la suite, sans effet sur le site actuel.'], voir: ['btsidentite', 'btsusages'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);
