(function (G) {
  'use strict';
  const N = G.NAC;
  const R = N.host;
  const rule = (L, id) => L.policies.find(p => p.id === id);
  const probe = (L, id, service) => N.businessTest(L, L.devices[id], service);
  const admit = (L, ...ids) => ids.forEach(id => N.auth(L, L.devices[id], 'Renouvellement ciblé'));
  const checkFlow = (L, id, service, ok = true) => L.ev.some(e =>
    e.id > L.initialSerial && e.type === 'Sonde' && e.device === id &&
    e.session === L.sessions[id]?.sid && e.service === service && e.success === ok &&
    N.flow(L, L.devices[id], service).ok === ok);
  const separated = (L, id, vlan, acl, tag = vlan) => N.restriction(L, id, { vlan, acl, tag });
  const denied = L => N.negativeTest(L, 7);
  const seen = (L, predicate) => L.ev.some(e => e.id > L.initialSerial && predicate(e));
  const coaOK = (L, id) => seen(L, e => e.type === 'CoA' && e.device === id && e.code === 'ACK' && e.operation === 'reauth');
  const pair = (L, id) => N.evidence(L, L.devices[id]).some(x => x.end?.id > L.initialSerial && x.hasStart && x.hasStop);
  const neutral = (L, id) => !N.flow(L, L.devices[id], 'Admin').ok;
  const objective = (t, c) => ({ t, c });
  function make(spec) {
    return {
      ...spec,
      id: 'nac-' + spec.n,
      routers: { [R]: {} },
      consoles: ['radius'],
      firstWindow: spec.firstWindow || 'c:radius'
    };
  }

  G.LABS = [
    make({
      n: 1, title: 'Le client au mauvais endroit', level: 'Fondation', mins: 17,
      firstWindow: 't:' + R,
      setup(L) {
        L.ui.route = 'clients';
        L.switch.source = 'Vlan10';
        Object.assign(L.switch, { account: false, authorize: false, acct: 1814 });
        L.ports[2].mode = 'monitor';
      },
      brief: `<p>Vendredi matin, Quentin pose son portable sur la prise du pilote. Le navigateur finit par répondre sur le poste de Thomas, pourtant le Service Desk ne voit aucune admission réussie pour le commutateur. Le contrôleur radio, lui, continue d’envoyer des accords. Sofiane a déplacé l’interface source pendant la préparation de la supervision.</p>
      <p>La documentation de brassage désigne explicitement <b>Vlan20</b> comme interface de gestion et <b>10.20.0.11</b> comme client filaire. Ramène le commutateur sur cette référence. Conserve la configuration du contrôleur et la vérification d’intégrité. Rétablis l’autorisation réseau et le suivi AAA sur UDP 1813, puis renouvelle les deux postes témoins. Le port de Thomas reste en observation pour cette première intervention.</p>
      <ul><li>Compare <code>show aaa servers</code> et <code>show radius statistics</code> avec Clients RADIUS ; l’interface source se lit dans <code>show running-config</code>. Dans Journaux, isole les demandes de la prise 1 et de la tablette.</li><li>Contrôle les nouvelles sessions par <code>show authentication sessions details</code>. Sur la tablette, la session de départ peut rester en place.</li><li>Teste Admin depuis Quentin et CRM depuis Thomas avec <code>lab probe</code> ou la vue Test de flux. Les journaux doivent relier ces preuves à leurs sessions actuelles.</li></ul>
      <div class="tip">Un poste qui navigue en observation peut encore être sur le VLAN initial. Des résultats applicatifs obtenus à ce stade ne prouvent pas qu’un échange EAP-TLS s’est terminé.</div>`,
      objectives: [
        objective('RADIUS reconnaît la source de gestion attendue sur Vlan20', L => L.switch.source === 'Vlan20' && L.switch.address === '10.20.0.11' && L.clients[R].enabled && L.clients[R].ip === L.switch.address && L.clients[R].key === L.switch.key && L.server.integrity),
        objective('Quentin obtient une admission EAP-TLS et des droits d’administration vérifiés', L => L.sessions[1]?.method === 'TLS' && separated(L, 1, 20, 'ADMIN') && checkFlow(L, 1, 'Admin')),
        objective('Thomas se renouvelle en observation et la sonde CRM réussit sur le VLAN dynamique', L => L.ports[2].mode === 'monitor' && separated(L, 2, 30, 'OFFICE') && checkFlow(L, 2, 'CRM')),
        objective('Les deux admissions filaires ont des enregistrements Start récents', L => [1,2].every(id => seen(L, e => e.type === 'Accounting' && e.status === 'Start' && e.session === L.sessions[id]?.sid))),
        objective('La tablette garde son admission EAP-TLS utilisateur et son service Tickets', L => L.sessions[8]?.method === 'Utilisateur' && separated(L, 8, 70, 'HELP'))
      ],
      hints: [
        'Commence par comparer les demandes du filaire et du Wi-Fi. Une panne de l’autorité de confiance toucherait également la tablette si elle recevait le même certificat.',
        'Ouvre le détail du client <b>sw-acces</b>. Compare la source réellement choisie par le NAS et la déclaration déjà correctement enregistrée sur le serveur.',
        'En configuration, fixe <code>ip radius source-interface Vlan20</code>, rétablis <code>aaa authorization network default group radius</code> et le suivi <code>aaa accounting dot1x default start-stop group radius</code>. Sous <code>radius server NPS01</code>, conserve 10.20.0.21 et 1812, puis fixe le port de suivi à 1813.',
        'Relance <code>Gi1/0/1</code> et <code>Gi1/0/2</code> séparément. Les sondes <code>lab probe adm-ql01 Admin</code> et <code>lab probe LT-Thomas CRM</code> correspondent aux mêmes actions dans Test de flux.'
      ],
      solution: { [R]: `enable
show aaa servers
show aaa method-lists
show radius statistics
show access-session interface Gi1/0/1 details
ping 10.20.0.21 source Vlan20
debug radius authentication
test aaa group radius sonde-inconnue factice new-code
conf t
 ip radius source-interface Vlan20
 radius server NPS01
  address ipv4 10.20.0.21 auth-port 1812 acct-port 1813
 exit
 aaa authorization network default group radius
 aaa accounting dot1x default start-stop group radius
end
test aaa group radius sonde-inconnue factice new-code
clear access-session interface Gi1/0/1
clear access-session interface Gi1/0/2
undebug all
show aaa servers
show authentication sessions
show access-session interface Gi1/0/2 details
lab accounting
lab probe adm-ql01 Admin
lab probe LT-Thomas CRM` },
      solutionSteps: [
        'Dans Clients RADIUS, ouvre sw-acces et note l’adresse déclarée. Dans Commutateur, vérifie que l’interface source indique Vlan10 alors que le chemin de gestion est Vlan20.',
        'Dans Commutateur → AAA et transport, sélectionne Vlan20, fixe le port comptable à 1813 et active l’autorisation réseau et l’envoi de Start et Stop. Examine la projection, puis enregistre. Le client et le serveur utilisent déjà le même secret de laboratoire.',
        'Dans Terminaux, ouvre adm-ql01, puis Réauthentifier et confirme. Répète pour LT-Thomas. Compare les nouvelles sessions avec la tablette avant de lancer les tests.',
        'Dans Test de flux, sélectionne Admin sur Quentin, puis CRM sur Thomas. Dans Comptabilité, rapproche chaque Start de l’identifiant observé dans Sessions. Laisse la prise 2 en mode observation.'
      ],
      solve(L) {
        Object.assign(L.switch, { source: 'Vlan20', account: true, authorize: true, acct: 1813 });
        admit(L, 1, 2);
        probe(L, 1, 'Admin');
        probe(L, 2, 'CRM');
      }
    }),

    make({
      n: 2, title: 'Deux magasins, deux identités', level: 'Fondation', mins: 22,
      setup(L) {
        L.ui.route = 'devices';
        Object.assign(L.devices[2], { scope: 'Utilisateur', mapped: false, key: false });
        Object.assign(L.devices[8], { scope: 'Machine', expected: 'wifi.aurora.local', trust: false });
      },
      brief: `<p>À 8 h 10, Thomas signale qu’il ne retrouve plus son espace de travail après un redémarrage. Léa ouvre en parallèle un ticket pour sa tablette de tournée. Le poste filaire atteint bien RADIUS. La tablette s’associe au réseau et s’arrête pendant TLS. La même chaîne est déjà validée par Quentin.</p>
      <p>Le poste de Thomas doit se connecter dès le démarrage, avant ouverture de session, avec <b>EAP-TLS machine</b>. La fiche de la tablette représente un accès utilisateur. Elle doit reconnaître le serveur <b>srv-nps01.aurora.local</b> en vérifiant la chaîne et le nom, puis présenter son identité depuis le magasin utilisateur.</p>
      <p>Dans les dossiers, les cases de clé et de liaison simulent le résultat de la remise en conformité par la PKI et le parc. Le cours <b>PKI et certificats</b> traite de l’émission, de la publication des listes de révocation et du déploiement des ancres. Ici tu vérifies la preuve réellement consommée par le service d’accès et le contexte d’exécution.</p>
      <ul><li>Rétablis le choix et l’usage des clés dans les bons magasins. Maintiens les contrôles de validation et de révocation.</li><li>Renouvelle les deux dossiers séparément et vérifie CRM sur Thomas, Tickets sur Léa et un refus Admin sur chacun. Vérifie également que le poste d’administration garde son rôle.</li></ul>`,
      objectives: [
        objective('Poste de Thomas lié à son compte machine et capable de prouver la possession de sa clé', L => L.devices[2].scope === 'Machine' && L.devices[2].method === 'TLS' && L.devices[2].key && L.devices[2].mapped && separated(L, 2, 30, 'OFFICE')),
        objective('Tablette configurée avec l’ancre, le nom attendu et le magasin utilisateur', L => L.devices[8].scope === 'Utilisateur' && L.devices[8].method === 'Utilisateur' && L.devices[8].expected === L.server.name && L.devices[8].trust && L.devices[8].validate && separated(L, 8, 70, 'HELP')),
        objective('Validation stricte et contrôle de révocation maintenus', L => L.server.strict && L.server.crl && L.network.crl && L.devices[2].validate && L.devices[8].validate && separated(L,1,20,'ADMIN')),
        objective('Les deux applications métier passent sur les sessions courantes', L => checkFlow(L, 2, 'CRM') && checkFlow(L, 8, 'Tickets')),
        objective('Les deux rôles échouent au test de gestion Admin', L => checkFlow(L, 2, 'Admin', false) && checkFlow(L, 8, 'Admin', false))
      ],
      hints: [
        'Sur chaque fiche, ouvre Décision et regarde la première étape arrêtée. Un abandon TLS côté tablette et un rejet côté serveur sont deux pistes distinctes.',
        'Le profil de Thomas doit ouvrir le réseau avant la connexion de l’utilisateur. Le certificat disponible dans le seul magasin utilisateur ne couvrira jamais ce démarrage.',
        'Dans Certificat et preuves, rétablis la clé et la liaison du poste de Thomas. Pour Léa, utilise Profil 802.1X pour régler l’autorité, le nom approuvé et le magasin.',
        'Examine puis enregistre chaque volet indépendamment. Relance les deux sessions et refais les quatre sondes après la dernière réauthentification, sinon les identifiants enregistrés appartiendront aux anciennes sessions.'
      ],
      solutionSteps: [
        'Ouvre Thomas → Profil 802.1X. Garde TLS et passe Magasin actif à Machine. Dans Certificat et preuves, rétablis Clé privée utilisable et Liaison forte au compte.',
        'Ouvre lea → Profil 802.1X. Garde Utilisateur, sélectionne le magasin Utilisateur et approuve l’autorité distribuée par la gestion de parc. Saisis srv-nps01.aurora.local et laisse la vérification requise.',
        'Dans Service RADIUS, vérifie que la validation du profil et les informations de révocation restent exigées. Le certificat serveur est déjà correct pour ces symptômes.',
        'Réauthentifie Thomas puis Léa. Sonde CRM et Admin pour Thomas et Tickets et Admin pour Léa. Recherche les deux nouveaux Access-Accept, puis contrôle les refus d’accès au bastion dans les sondes applicatives.'
      ],
      solve(L) {
        Object.assign(L.devices[2], { scope: 'Machine', mapped: true, key: true });
        Object.assign(L.devices[8], { scope: 'Utilisateur', expected: L.server.name, trust: true });
        admit(L, 2, 8);
        probe(L, 2, 'CRM');
        probe(L, 8, 'Tickets');
        probe(L, 2, 'Admin');
        probe(L, 8, 'Admin');
      }
    }),

    make({
      n: 3, title: 'Les exceptions du guichet', level: 'Intermédiaire', mins: 27,
      firstWindow: 't:' + R,
      setup(L) {
        L.ui.route = 'exceptions';
        for(const id of [3,4,7]) L.ports[id].mode = 'monitor';
        for (const id of [3,4]) Object.assign(L.ports[id], { auto: false, pae: false, mab: false });
        L.ports[4].domain = 'single-host';
        L.devices[3].registered = false;
        L.devices[3].expires = 0;
        L.devices[4].approvedPort = 3;
        L.devices[4].lldp = 'Station';
      },
      brief: `<p>La billetterie ouvre à midi. Hugo a recensé <b>PRN-BIL</b> au guichet et Sofiane a retrouvé le téléphone <b>TEL-04</b>, déplacé sur la prise 4. Le poste <b>PC-04</b> est derrière ce téléphone. Le constructeur de l’imprimante et le micrologiciel du téléphone ne fournissent aucun supplicant utilisable dans cette vague.</p>
      <p>Le registre doit rendre compte de la vérification physique par les propriétaires. L’imprimante reçoit une dérogation jusqu’à <b>J+14</b> sur la prise 3. Le téléphone conserve son échéance à J+30. Le téléphone rejoint son dossier existant avec l’annonce <b>Telephone</b> et l’emplacement 4. La prise 4 garde le VLAN voix <b>50</b> et doit accueillir les identités voix et données en parallèle. Active le contrôle automatique et le rôle authenticator sur les prises 3 et 4. Commence la négociation par dot1x.</p>
      <p>Conserve le mode observation sur les prises 3 et 4 pendant la recette de cette vague. Sur la prise 7, place le témoin inconnu en mode fermé en gardant MAB disponible, pour qu’il obtienne un refus explicite du registre. Sa tentative doit rester sans service métier. Sur les prises 3 et 4, les droits installés doivent limiter les accès au besoin de chaque identité.</p>
      <ul><li>Sonde Impression depuis l’imprimante, Voix depuis le téléphone et CRM depuis le poste aval.</li><li>Sonde Admin depuis l’inconnu. Vérifie l’absence d’accord et l’échec de ce flux dans l’état renouvelé.</li></ul>`,
      objectives: [
        objective('Dérogation PRN-BIL limitée à la prise 3 et à 14 jours, accès Impression par MAB', L => L.devices[3].expires === 14 && N.registered(L,L.devices[3]) && L.devices[3].approvedPort === 3 && L.sessions[3]?.method === 'MAB' && separated(L,3,40,'PRINT')),
        objective('Téléphone MAB identifié dans le domaine voix, groupe 50 et droits Voix', L => L.ports[4].domain === 'multi-domain' && L.ports[4].voice === 50 && L.devices[4].approvedPort === 4 && N.registered(L,L.devices[4]) && L.sessions[4]?.domain === 'VOICE' && L.sessions[4]?.method === 'MAB' && separated(L,4,50,'VOICE')),
        objective('Poste aval dans le domaine données avec EAP-TLS et CRM', L => L.ports[4].order === 'dot1x mab' && L.sessions[5]?.domain === 'DATA' && L.sessions[5]?.method === 'TLS' && separated(L,5,30,'OFFICE')),
        objective('Les trois services du guichet sont vérifiés en mode observation', L => [3,4].every(n => L.ports[n].mode === 'monitor') && checkFlow(L,3,'Impression') && checkFlow(L,4,'Voix') && checkFlow(L,5,'CRM')),
        objective('Prise 7 fermée et appareil inconnu refusé par le registre MAB', L => L.ports[7].mode === 'closed' && L.sessions[7]?.reason === 'UNKNOWN' && denied(L) && checkFlow(L,7,'Admin',false))
      ],
      hints: [
        'Regarde la prise 4 dans Interfaces. Deux équipements y sont reliés. Réparer la seule identité voix laisserait potentiellement le poste aval sans contrôle.',
        'La lecture du registre précède le choix du rôle. Utilise <code>lab mab approve &lt;device&gt; interface &lt;interface&gt; expires &lt;days&gt;</code> après confirmation du propriétaire. <code>lab lldp TEL-04 telephone</code> simule l’annonce du téléphone après correction du profil de l’équipement.',
        'Sur les prises 3 et 4, utilise <code>authentication port-control auto</code>, <code>dot1x pae authenticator</code> puis <code>authentication order dot1x mab</code> et <code>mab</code>. Configure <code>authentication host-mode multi-domain</code> sur la prise 4 et contrôle le VLAN voix 50.',
        'En mode configuration d’interface, <code>no authentication open</code> ferme la prise 7. Après renouvellement, le code UNKNOWN doit apparaître et la sonde Admin doit échouer.'
      ],
      solution: { [R]: `enable
show interfaces status
show lldp neighbors detail
show mac address-table interface Gi1/0/4
lab mab approve PRN-BIL interface Gi1/0/3 expires 14
lab lldp TEL-04 telephone
lab mab approve TEL-04 interface Gi1/0/4 expires 30
conf t
 interface range Gi1/0/3 - 4
  authentication port-control auto
  dot1x pae authenticator
  authentication order dot1x mab
  mab
 exit
 interface Gi1/0/4
  authentication host-mode multi-domain
  switchport voice vlan 50
 exit
 interface Gi1/0/7
  no authentication open
end
clear access-session interface Gi1/0/3
clear access-session interface Gi1/0/4
clear access-session interface Gi1/0/7
show access-session interface Gi1/0/4 details
show authentication sessions
lab probe PRN-BIL Impression
lab probe TEL-04 Voix
lab probe PC-04 CRM
lab probe Inconnu Admin` },
      solutionSteps: [
        'Dans PRN-BIL → Dérogation MAB, active l’approbation, fixe la fin à J+14 et confirme la prise 3 ainsi que le profil Imprimante. Dans TEL-04, corrige la prise approuvée à 4 et l’annonce LLDP à Telephone.',
        'Dans Interfaces, active le contrôle automatique, le rôle authenticator et MAB sur les prises 3 et 4, avec l’ordre dot1x mab. Sur la prise 4, sélectionne multi-domain. Le VLAN voix doit rester 50.',
        'Renouvelle les prises 3 et 4. La seconde affiche alors deux sessions. Sonde les trois destinations métier depuis les dossiers correspondants.',
        'Ferme la prise 7 avec MAB disponible, renouvelle Inconnu et teste Admin. Contrôle le code UNKNOWN, le refus de service et l’absence de dérogation dans le dossier.'
      ],
      solve(L) {
        Object.assign(L.devices[3], { registered: true, expires: 14 });
        Object.assign(L.devices[4], { approvedPort: 4, lldp: 'Telephone' });
        for (const id of [3,4]) Object.assign(L.ports[id], { auto: true, pae: true, mab: true });
        Object.assign(L.ports[4], { domain: 'multi-domain' });
        L.ports[7].mode = 'closed';
        admit(L, 3, 4, 5, 7);
        probe(L,3,'Impression');
        probe(L,4,'Voix');
        probe(L,5,'CRM');
        probe(L,7,'Admin');
      }
    }),

    make({
      n: 4, title: 'Accord reçu, caisse isolée', level: 'Intermédiaire', mins: 25,
      firstWindow: 't:' + R,
      setup(L) {
        L.ui.route = 'matrix';
        L.switch.trunk = L.switch.trunk.filter(n => n !== 60);
        L.acls.POS = ['*'];
        L.tags[60] = ['*'];
        L.segments[60] = ['Paiement','Admin'];
        rule(L,5).timeout = 86400;
      },
      brief: `<p>La caisse <b>POS-06</b> s’authentifie en EAP-TLS. Le journal serveur dit Access-Accept et le commutateur affiche Authorized avec VLAN 60. Pourtant le test monétique de contrôle échoue. Une ancienne fenêtre d’intervention a retiré le VLAN 60 de la liaison de distribution et laissé des permissions de migration sur plusieurs couches.</p>
      <p>Rétablis le transport de <b>60</b> en conservant les VLAN déjà admis. Le routage du VLAN 60 et la matrice du groupe <b>60</b> ne doivent autoriser que le service métier <b>Paiement</b>. Le filtre <b>POS</b> doit conserver DHCP, DNS, Temps, PKI et Paiement. L’équipe réseau demande une durée de session de <b>1 800 s</b>. La caisse doit revoir sa décision après le changement.</p>
      <ul><li>Dans Décision, distingue le VLAN demandé et l’état local. Dans Droits effectifs, repère la rupture applicative.</li><li>Dans Segmentation, corrige chaque couche séparément. Une sonde négative finale ne suffit pas à valider une autre couche qui serait encore trop ouverte.</li><li>Après renouvellement, teste Paiement et Admin sur la caisse et Paiement sur le poste de Thomas. Ces sondes sont des contrôles synthétiques.</li></ul>`,
      objectives: [
        objective('VLAN 60 local et transporté avec les autres segments du pilote', L => L.switch.vlans.includes(60) && [10,20,30,40,50,60,70,80,90].every(n => L.switch.trunk.includes(n))),
        objective('Le filtre POS laisse exactement passer la préparation et la monétique', L => L.acls.POS.length === 5 && ['DHCP','DNS','Temps','PKI','Paiement'].every(s => L.acls.POS.includes(s))),
        objective('Routage et matrice SGT du segment 60 limités à Paiement', L => L.tags[60].join() === 'Paiement' && L.segments[60].join() === 'Paiement'),
        objective('La session caisse applique VLAN, dACL, SGT et durée demandés', L => rule(L,5)?.timeout === 1800 && L.sessions[6]?.timeout === 1800 && separated(L,6,60,'POS')),
        objective('Paiement passe sur la caisse, Admin y échoue et Thomas ne peut pas payer', L => checkFlow(L,6,'Paiement') && checkFlow(L,6,'Admin',false) && checkFlow(L,2,'Paiement',false))
      ],
      hints: [
        'Compare le verdict RADIUS et la sonde applicative. Le premier s’arrête au droit accordé, la seconde suit le trajet réseau.',
        'En CLI, compare <code>show vlan id 60</code> et <code>show interfaces trunk</code>. En console, ces deux listes figurent dans Commutateur.',
        'Dans Segmentation, ouvre trois objets différents, POS dans les filtres, 60 dans le routage et 60 dans la matrice des groupes. En CLI, utilise <code>lab segmentation &lt;layer&gt; &lt;object&gt; services &lt;services&gt;</code> avec les couches <code>acls</code>, <code>segments</code> et <code>tags</code>. Sépare les services par des virgules sans espaces.',
        'Modifie Session-Timeout dans Monétique avec <code>lab policy "Monétique" session-timeout 1800</code>, puis renouvelle POS-06. Attache les trois sondes aux identifiants encore actifs.'
      ],
      solution: { [R]: `enable
show access-session interface Gi1/0/6 details
show vlan id 60
show interfaces trunk
show ip access-lists POS
show cts role-based sgt-map all
conf t
 interface GigabitEthernet1/0/24
  switchport trunk allowed vlan add 60
end
lab segmentation acls POS services DHCP,DNS,Temps,PKI,Paiement
lab segmentation segments 60 services Paiement
lab segmentation tags 60 services Paiement
lab policy "Monétique" session-timeout 1800
clear access-session interface Gi1/0/6
show interfaces trunk
show access-session interface Gi1/0/6 details
lab probe POS-06 Paiement
lab probe POS-06 Admin
lab probe LT-Thomas Paiement` },
      solutionSteps: [
        'Sous Commutateur → Autorisation dynamique et distribution, complète la liste des VLAN transportés par 60 en gardant le reste. La CLI équivalente de cet atelier configure le trunk Gi1/0/24 avec switchport trunk allowed vlan add 60.',
        'Dans Segmentation, ouvre POS. Décoche Tous les services. Coche DHCP, DNS, Temps, PKI, Paiement. Vérifie la liste dans la projection et valide.',
        'Dans la même vue, sélectionne les deux objets numérotés 60, l’un dans Routage par VLAN, l’autre dans Matrice des groupes. Pour chacun, garde uniquement Paiement.',
        'Ouvre la stratégie Monétique et règle sa durée à 1 800 secondes. Renouvelle POS-06, vérifie le nouveau droit effectif et lance Paiement, Admin, puis Paiement depuis Thomas.'
      ],
      solve(L) {
        L.switch.trunk = [...L.switch.trunk,60].sort((a,b)=>a-b);
        L.acls.POS = ['DHCP','DNS','Temps','PKI','Paiement'];
        L.tags[60] = ['Paiement'];
        L.segments[60] = ['Paiement'];
        rule(L,5).timeout = 1800;
        admit(L,6);
        probe(L,6,'Paiement');
        probe(L,6,'Admin');
        probe(L,2,'Paiement');
      }
    }),

    make({
      n: 5, title: 'Un changement en sens inverse', level: 'Intermédiaire', mins: 26,
      setup(L) {
        L.ui.route = 'account';
        L.network.coa = false;
        L.switch.coaKey = 'Ancien-Pilote';
        L.switch.update = 0;
        L.policies.unshift({...N.policy(19,'Contrôle transitoire ventes','Ventes','TLS',30,'OFFICE',30), timeout:7200});
      },
      brief: `<p>La sécurité demande de raccourcir les sessions commerciales. Le serveur a déjà une stratégie <b>Bureautique</b>, mais une règle de chantier masque ses nouveaux réglages. Le long délai effectif est visible sur deux prises et le compte de secours reste disponible en hors bande. L’équipe veut tester la modification sur <b>LT-Thomas</b> et <b>PC-04</b> sans redémarrage général.</p>
      <p>Désactive la stratégie <b>Contrôle transitoire ventes</b>. Règle <b>Bureautique</b> à <b>1 200 s</b>, garde VLAN 30, OFFICE et groupe 30. Remets le transport de changement dynamique et la clé inverse du commutateur en cohérence avec le secret déclaré pour cette paire dans l’exercice, <b>Pilote-26</b>. Programme des mises à jour de comptabilité toutes les <b>5 minutes</b>.</p>
      <p>Au lieu d’une réauthentification manuelle, envoie un CoA à chaque témoin. Après le changement, attends 300 secondes dans l’horloge du laboratoire et rapproche Start, Interim-Update et Stop par identifiant. Les anciennes sessions se terminent. Les nouvelles continuent avec le CRM disponible. Téléphone et caisse ne doivent pas recevoir de CoA durant l’opération.</p>`,
      objectives: [
        objective('Bureautique sélectionnée et durée de 1 200 secondes sur chaque poste commercial', L => !rule(L,19)?.enabled && rule(L,2)?.timeout === 1200 && [2,5].every(id => L.sessions[id]?.ruleId === 2 && L.sessions[id]?.timeout === 1200 && separated(L,id,30,'OFFICE'))),
        objective('Trajet dynamique et relation inverse correctement configurés', L => L.network.coa && L.switch.coa && L.server.dynamic && L.clients[R].coa && L.switch.coaKey === L.clients[R].key),
        objective('CoA ciblés acquittés pour les deux postes, aucun pour le téléphone ni pour la caisse', L => coaOK(L,2) && coaOK(L,5) && !seen(L,e => e.type === 'CoA' && [4,6].includes(e.device))),
        objective('Anciennes sessions closes et mises à jour de suivi sur les nouvelles', L => L.switch.update === 5 && [2,5].every(id => pair(L,id) && seen(L,e => e.type === 'Accounting' && e.status === 'Interim-Update' && e.session === L.sessions[id]?.sid))),
        objective('CRM vérifié sur les deux nouvelles sessions, monétique préservée', L => checkFlow(L,2,'CRM') && checkFlow(L,5,'CRM') && separated(L,6,60,'POS'))
      ],
      hints: [
        'La règle de chantier a les mêmes conditions et se trouve avant Bureautique. Couverture et Décision montrent la stratégie retenue avant même de reprendre une session.',
        'Le trajet d’accès fonctionne déjà. Cherche le transport dans l’autre sens et la clé du récepteur CoA dans Commutateur.',
        'Dans AAA et transport, règle l’intervalle de suivi à 5. Dans Dépendances, active Autorisation dynamique. Dans Autorisation dynamique et distribution, ajuste la clé du récepteur.',
        'Utilise les boutons CoA de Thomas et PC-04. Avance l’horloge de 300 secondes dans Projection ou avec <code>lab wait 300</code>. Vérifie Comptabilité puis sonde CRM pour les deux postes.'
      ],
      solutionSteps: [
        'Ouvre Stratégies, désactive Contrôle transitoire ventes, puis fixe la durée à 1 200 dans Bureautique. Vérifie la sélection future pour les deux postes.',
        'Dans Dépendances, active Autorisation dynamique. Dans Commutateur, saisis la clé inverse à Pilote-26 et fixe l’intervalle de suivi à 5 minutes, en enregistrant chaque volet.',
        'Dans le dossier de chaque poste commercial, demande CoA. Vérifie ACK dans Journaux → CoA et associe chaque réponse à l’identifiant qui a été remplacé.',
        'Avance de 300 secondes dans Projection. Vérifie que les anciennes lignes ont Stop, puis retrouve Interim-Update sur les nouvelles. Lance CRM depuis les deux dossiers.'
      ],
      solve(L) {
        rule(L,19).enabled = false;
        rule(L,2).timeout = 1200;
        L.network.coa = true;
        L.switch.coaKey = L.clients[R].key;
        L.switch.update = 5;
        for(const id of [2,5]) N.coa(L,L.devices[id]);
        N.advance(L,300);
        probe(L,2,'CRM');
        probe(L,5,'CRM');
      }
    }),

    make({
      n: 6, title: 'Deux preuves et une cellule radio', level: 'Avancé', mins: 28,
      setup(L) {
        L.ui.route = 'wifi';
        L.wifi.pmf = false;
        L.wifi.override = false;
        L.devices[8].ssid = 'Aurora-Visiteurs';
        L.devices[8].pmf = false;
        L.devices[10].userCert = false;
        L.devices[10].userGroup = 'Support';
        L.server.teap = false;
        rule(L,7).enabled = false;
      },
      brief: `<p>Léa doit utiliser Tickets depuis les gradins. Son profil pointe encore vers le réseau visiteurs et le pilote de la tablette est réglé comme avant la migration. Ce lot doit rejoindre <b>Aurora-Interne</b> en WPA3-Enterprise strict avec PMF, en gardant le certificat utilisateur et l’assignation de rôle par RADIUS.</p>
      <p>Au siège, <b>LT-Double</b> doit prouver l’identité du poste et l’identité commerciale dans une même transaction. Le changement de moteur a laissé TEAP désactivé. L’équipe poste confirme que le dossier utilisateur a été corrigé pour le groupe <b>Ventes</b> et qu’une feuille utilisable est disponible. Représente ces vérifications dans le dossier et vérifie la stratégie Double preuve.</p>
      <p>L’ancien poste PEAP <b>thomas</b> sur la prise 9 reste en attente hors périmètre. Laisse sa règle de migration inactive. Le basculement des témoins ne doit pas élargir les droits d’un client qui a seulement obtenu l’association radio.</p>
      <ul><li>Teste Tickets et Admin sur Léa, CRM et Admin sur LT-Double.</li><li>Vérifie le NAS enregistré pour chaque Start. Le contrôleur porte la session radio, le commutateur porte la session filaire.</li></ul>`,
      objectives: [
        objective('Association WPA3-Enterprise avec PMF, dérogations radio écartées', L => L.wifi.enterprise && L.wifi.pmf && L.wifi.override && L.wifi.ssid === 'Aurora-Interne' && L.devices[8].ssid === L.wifi.ssid && L.devices[8].pmf && L.devices[8].wpa3 && separated(L,8,70,'HELP')),
        objective('TEAP exige les preuves machine et Ventes dans le moteur compatible', L => L.server.platform === 'NAC' && L.server.teap && L.devices[10].userCert && L.devices[10].userGroup === 'Ventes' && L.sessions[10]?.method === 'TEAP' && L.sessions[10]?.ruleId === 8 && separated(L,10,30,'OFFICE')),
        objective('Migration PEAP inactive et ancienne identité sans droit métier', L => !rule(L,7)?.enabled && !L.sessions[9]?.authorized && !N.flow(L,L.devices[9]).ok),
        objective('Comptabilité radio et filaire depuis les bons NAS', L => [[8,N.radio],[10,R]].every(([id,nas])=>seen(L,e=>e.type === 'Accounting' && e.status === 'Start' && e.nas === nas && e.session === L.sessions[id]?.sid))),
        objective('Tickets et CRM vérifiés, accès administratifs refusés', L => checkFlow(L,8,'Tickets') && checkFlow(L,10,'CRM') && checkFlow(L,8,'Admin',false) && checkFlow(L,10,'Admin',false))
      ],
      hints: [
        'Observe d’abord le point d’arrêt de Léa. Quand aucun Access-Request ne part, les paramètres de l’association et du profil radio passent avant les stratégies RADIUS.',
        'Côté contrôleur, cherche PMF obligatoire et Autorisation dynamique. Côté dossier Léa, vérifie le réseau enregistré et la capacité du pilote.',
        'Dans Service RADIUS → Preuves et validation, active TEAP. Dans LT-Double → Certificat et preuves, exige la seconde preuve valide et rattache-la au groupe Ventes dans le modèle.',
        'Réauthentifie seulement la tablette et LT-Double. Compare leurs traces et leurs Start, puis provoque les refus Admin via Test de flux.'
      ],
      solutionSteps: [
        'Ouvre Contrôleur Wi-Fi et active PMF obligatoire et Autorisation dynamique. Garde le SSID Aurora-Interne et le profil WPA3-Enterprise strict.',
        'Sur lea, ouvre Association radio et saisis Aurora-Interne. Active la compatibilité PMF dans le modèle. Vérifie que le profil utilisateur déjà déployé reste actif et exige la validation du serveur.',
        'Dans Service RADIUS, active le chaînage TEAP. Dans LT-Double, active la seconde preuve et sélectionne Ventes. Vérifie que Double preuve reste ciblée sur le groupe Double et la méthode TEAP.',
        'Renouvelle les deux témoins et sonde leurs destinations positives et négatives. Observe les Start et vérifie les NAS d’origine. La prise 9 reste en attente.'
      ],
      solve(L) {
        Object.assign(L.wifi,{pmf:true,override:true});
        Object.assign(L.devices[8],{ssid:L.wifi.ssid,pmf:true});
        Object.assign(L.devices[10],{userCert:true,userGroup:'Ventes'});
        L.server.teap = true;
        admit(L,8,10);
        probe(L,8,'Tickets');
        probe(L,8,'Admin');
        probe(L,10,'CRM');
        probe(L,10,'Admin');
      }
    }),

    make({
      n: 7, title: 'Fermer par vagues', level: 'Avancé', mins: 32,
      firstWindow: 't:' + R,
      setup(L) {
        L.ui.route = 'rollout';
        for(const n of [3,4,6,7]) L.ports[n].mode = 'monitor';
        L.ports[6].pre = 'NONE';
        L.ports[6].critical = 10;
        L.devices[6].lease = false;
        L.devices[3].expires = 1;
      },
      brief: `<p>La billetterie et la boutique partagent la prochaine fenêtre. Karim autorise une fermeture sur les <b>prises 3, 4 et 7</b> après contrôle des dossiers. La <b>prise 6</b> reste à impact limité pendant la validation de la nouvelle caisse. Cette prise a un filtre de préparation permissif et un secours resté sur le VLAN ouvert 10. Ramène le filtre à BOOT et le secours sur <b>80</b>, réservé à la préparation. La caisse doit renouveler son bail après l’admission.</p>
      <p>Enregistre un point de retour nommé <b>Avant fermeture</b> avant de modifier les prises. Sur le registre de l’imprimante, fixe l’échéance à <b>J+14</b>, après confirmation par Hugo. Maintiens le rôle voix du téléphone et les droits du poste aval. Ferme l’inconnu et vérifie que son rejet ne lui ouvre aucun réseau critique.</p>
      <p>Dans Perte du serveur, compare le sort de la caisse avec celui de l’inconnu et garde le serveur en service. Le secours de la caisse doit proposer uniquement la préparation sur panne RADIUS. Vérifie le paiement en régime nominal et la recette de billetterie avant la fin de fenêtre.</p>`,
      objectives: [
        objective('Point de retour Avant fermeture enregistré avec les prises en observation', L => L.backups.some(b => b.name==='Avant fermeture' && [3,4,6,7].every(n => b.data.ports[n].mode === 'monitor'))),
        objective('Prises 3 et 4 fermées, services Impression, Voix et CRM validés', L => [3,4].every(n=>L.ports[n].mode==='closed') && L.devices[3].expires === 14 && separated(L,3,40,'PRINT') && separated(L,4,50,'VOICE') && separated(L,5,30,'OFFICE') && checkFlow(L,3,'Impression') && checkFlow(L,4,'Voix') && checkFlow(L,5,'CRM')),
        objective('Caisse en impact limité avec filtre BOOT, VLAN critique 80 et paiement valide', L => L.ports[6].mode==='low' && L.ports[6].pre==='BOOT' && L.ports[6].critical===80 && separated(L,6,60,'POS') && checkFlow(L,6,'Paiement')),
        objective('Perte de RADIUS limitée à la préparation pour la caisse', L => L.server.up && N.outage(L).some(x => x.device===6 && x.result.vlan===80 && x.result.acl==='BOOT' && !x.business.length && x.preparation.includes('PKI'))),
        objective('Prise 7 fermée, sans secours ouvert ni accès Admin', L => L.ports[7].mode==='closed' && L.ports[7].critical===0 && denied(L) && checkFlow(L,7,'Admin',false))
      ],
      hints: [
        'Prends le point de retour avant de modifier le lot. Comparer permet de vérifier ensuite que la sauvegarde contient bien les modes initiaux.',
        'Sur Gi1/0/6, conserve <code>authentication open</code> et applique <code>ip access-group BOOT in</code> pour l’impact limité. Fixe le VLAN critique avec <code>authentication event server dead action authorize vlan 80</code>.',
        'Avant de relancer les prises, prolonge PRN-BIL via <code>lab mab approve</code>. Après admission sur la prise 6, utilise <code>lab dhcp renew POS-06</code>, puis <code>lab outage</code> pour projeter une panne RADIUS.',
        'Réalise deux vagues séparées pour les modes closed et low. Après validation, relance les prises puis teste les cinq flux. La panne projetée n’a pas à être injectée sur le serveur actif.'
      ],
      solution: { [R]: `enable
show authentication sessions
lab backup "Avant fermeture"
lab mab approve PRN-BIL interface Gi1/0/3 expires 14
conf t
 interface Gi1/0/6
  ip access-group BOOT in
  authentication event server dead action authorize vlan 80
end
show running-config interface Gi1/0/6
clear access-session interface Gi1/0/6
lab dhcp renew POS-06
lab outage
lab probe POS-06 Paiement
conf t
 interface range Gi1/0/3 - 4
  no authentication open
 exit
 interface Gi1/0/7
  no authentication open
end
clear access-session interface Gi1/0/3
clear access-session interface Gi1/0/4
clear access-session interface Gi1/0/7
show authentication sessions
show access-session interface Gi1/0/4 details
show access-session interface Gi1/0/7 details
lab probe PRN-BIL Impression
lab probe TEL-04 Voix
lab probe PC-04 CRM
lab probe Inconnu Admin` },
      solutionSteps: [
        'Dans Sauvegardes, crée Avant fermeture. Dans PRN-BIL → Dérogation MAB, règle J+14. Dans POS-06 → Identité et parc, rétablis Bail IP obtenu.',
        'Dans la fiche Gi1/0/6, choisis BOOT comme filtre préalable et 80 comme secours. Déploie l’impact limité sur la seule prise 6 et relance sa session.',
        'Dans Déploiement, sélectionne les prises 3, 4 et 7, puis Fermé. Examine la projection de la deuxième vague. Renouvelle les prises et vérifie la présence des deux identités sur la prise 4.',
        'Vérifie Perte du serveur à partir de la configuration restaurable. Sonde Impression, Voix, CRM sur le poste aval, Paiement et enfin Admin sur l’inconnu. Garde le serveur opérationnel et les demandes du terminal inconnu visibles dans le journal.'
      ],
      solve(L) {
        N.backup(L,'Avant fermeture');
        L.devices[3].expires=14;
        L.devices[6].lease=true;
        Object.assign(L.ports[6],{mode:'low',pre:'BOOT',critical:80});
        for(const n of [3,4,7])L.ports[n].mode='closed';
        admit(L,3,4,5,6,7);
        probe(L,3,'Impression');
        probe(L,4,'Voix');
        probe(L,5,'CRM');
        probe(L,6,'Paiement');
        probe(L,7,'Admin');
      }
    }),

    make({
      n: 8, title: 'Ouverture des portes', level: 'Avancé', mins: 42,
      firstWindow: 't:' + R,
      setup(L) {
        L.ui.route = 'logs';
        L.clients[R].ip = '10.10.0.11';
        L.network.account = false;
        L.switch.trunk = L.switch.trunk.filter(n=>n!==60);
        L.devices[3].registered = false;
        L.devices[4].approvedPort = 3;
        L.devices[8].expected = 'radius-secours.aurora.local';
        rule(L,2).acl = 'NONE';
        rule(L,7).enabled = true;
        L.ports[7].mode = 'monitor';
      },
      brief: `<p>À 10 h 15, avant l’ouverture des portes du stade, le guichet indique des lenteurs et la caisse de contrôle ne passe plus son test. Une répétition nocturne a mêlé des réglages de secours et la configuration active. Karim te confie une fenêtre de <b>42 minutes</b> et Sofiane garde le contact avec la billetterie. L’accès administratif hors bande est disponible.</p>
      <p>Commence par conserver un point <b>Avant ouverture</b>. Le commutateur doit rester source <b>10.20.0.11</b>, avec destination <b>10.20.0.21</b>. Corrige sa déclaration et rétablis le trajet de suivi. Le contrôle d’intégrité et le nom TLS <b>srv-nps01.aurora.local</b> restent obligatoires. Le contrôleur radio garde WPA3-Enterprise strict et PMF. Patricia, côté exploitation, accepte de tester uniquement la transaction synthétique Paiement.</p>
      <ul><li><b>Billetterie.</b> Réinscris PRN-BIL pour 14 jours sur la prise 3. Corrige la prise approuvée de TEL-04. Vérifie que le poste aval EAP-TLS obtient OFFICE sur 30. Les trois rôles restent distincts et les sondes Impression, Voix et CRM réussissent.</li>
      <li><b>Boutique.</b> Rétablis le transport du VLAN 60 sans effacer les autres. Vérifie le paiement et un refus Admin sur la caisse. Ne déplace pas la caisse vers un VLAN général.</li>
      <li><b>Tablette et migration.</b> Corrige le nom attendu de Léa. Désactive la stratégie Migration PEAP et renouvelle la prise 9 sans lui rendre des droits de secours.</li>
      <li><b>Prise inconnue.</b> Ferme la prise 7, conserve le refus MAB du registre et documente l’échec d’Admin.</li></ul>
      <p>Renouvelle les témoins après correction. Depuis Droits effectifs, lance la recette pour obtenir les preuves liées aux sessions en place. Vérifie que les Start sont présents après restauration du transport sur les deux NAS.</p>`,
      objectives: [
        objective('Point de retour Avant ouverture conservé et client filaire rétabli sur sa source documentée', L => L.backups.some(b=>b.name==='Avant ouverture' && b.data.clients[R].ip==='10.10.0.11') && L.clients[R].ip==='10.20.0.11' && L.switch.source==='Vlan20' && L.switch.radius==='10.20.0.21' && L.server.integrity && L.server.strict),
        objective('Imprimante et téléphone MAB restreints, poste aval EAP-TLS isolé par OFFICE', L => N.registered(L,L.devices[3]) && L.devices[3].expires===14 && N.registered(L,L.devices[4]) && L.ports[4].domain==='multi-domain' && L.sessions[5]?.method==='TLS' && separated(L,3,40,'PRINT') && separated(L,4,50,'VOICE') && separated(L,5,30,'OFFICE') && checkFlow(L,3,'Impression') && checkFlow(L,4,'Voix') && checkFlow(L,5,'CRM')),
        objective('Le segment monétique est transporté et Paiement reste cloisonné', L => [10,20,30,40,50,60,70,80,90].every(n=>L.switch.trunk.includes(n)) && separated(L,6,60,'POS') && checkFlow(L,6,'Paiement') && checkFlow(L,6,'Admin',false)),
        objective('Tablette WPA3-Enterprise admise avec validation stricte et Tickets vérifié', L => L.wifi.enterprise && L.wifi.pmf && L.devices[8].validate && L.devices[8].expected===L.server.name && separated(L,8,70,'HELP') && checkFlow(L,8,'Tickets')),
        objective('Prise inconnue fermée et ancienne stratégie PEAP désactivée', L => L.ports[7].mode==='closed' && denied(L) && L.sessions[7]?.reason==='UNKNOWN' && checkFlow(L,7,'Admin',false) && !rule(L,7)?.enabled && !L.sessions[9]?.authorized && neutral(L,9)),
        objective('Comptabilité reprise sur les deux NAS avec Start récents pour les témoins', L => L.network.account && [[3,R],[4,R],[5,R],[6,R],[8,N.radio]].every(([id,nas])=>seen(L,e=>e.type==='Accounting' && e.status==='Start' && e.nas===nas && e.session===L.sessions[id]?.sid)))
      ],
      hints: [
        'Répartis les incidents par couche. Le défaut du client filaire masque les problèmes MAB et les attributs du NAS. Sur la tablette, le dernier message TLS fournit une piste indépendante.',
        'Crée le point de retour avant de corriger Clients RADIUS. Remets la comptabilité dans Dépendances et contrôle la prochaine admission de Quentin avant de toucher la caisse.',
        'Traite les dossiers PRN-BIL et TEL-04, corrige Bureautique vers OFFICE, puis réintroduis 60 sur le trunk. Sur la tablette, modifie le nom attendu en gardant la liste d’autorités.',
        'Après avoir fermé la prise 7 et désactivé Migration PEAP, renouvelle une fois chaque témoin prêt. La recette de la matrice fournit les sondes requises, mais relancer ensuite une prise rend ses anciens identifiants caducs.'
      ],
      solutionSteps: [
        'Crée Avant ouverture dans Sauvegardes. Dans Clients RADIUS, corrige l’adresse source déclarée pour sw-acces à 10.20.0.11. Dans Dépendances, rétablis RADIUS comptabilité. Compare un journal d’admission filaire avec celui de la tablette.',
        'Pour PRN-BIL, approuve la dérogation de 14 jours sur prise 3. Pour TEL-04, sélectionne la prise 4. Vérifie que le commutateur porte encore le domaine voix et le domaine données en parallèle. Remets OFFICE sur la stratégie Bureautique.',
        'En CLI ou dans Commutateur, ajoute le VLAN 60 au transport. Dans le dossier de Léa, remets le nom du certificat de service et maintiens profil utilisateur et validation. Laisse PMF obligatoire sur le contrôleur.',
        'Désactive la stratégie Migration PEAP et ferme la prise 7. Renouvelle les prises 3, 4, 6, 7, 9 et la tablette. Vérifie l’état des sessions avant la recette.',
        'Dans Droits effectifs, lance toutes les sondes. Contrôle la comptabilité des témoins, le paiement depuis la caisse, le poste aval et les refus sur la prise 7. L’absence de service Admin pour la caisse doit être liée à sa session active.'
      ],
      solve(L) {
        N.backup(L,'Avant ouverture');
        L.clients[R].ip='10.20.0.11';
        L.network.account=true;
        Object.assign(L.devices[3],{registered:true,expires:14});
        L.devices[4].approvedPort=4;
        rule(L,2).acl='OFFICE';
        L.switch.trunk=[...L.switch.trunk,60].sort((a,b)=>a-b);
        L.devices[8].expected=L.server.name;
        rule(L,7).enabled=false;
        L.ports[7].mode='closed';
        admit(L,1,2,3,4,5,6,7,8,9,10);
        for(const id of [3,4,5,6,8])probe(L,id,L.devices[id].service);
        probe(L,6,'Admin');
        probe(L,7,'Admin');
      }
    })
  ];
})(typeof window !== 'undefined' ? window : globalThis);
