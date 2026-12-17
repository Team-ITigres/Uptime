(function (G) {
'use strict';

const Z = G.ZT; const ENG = G.ENGINE; // référence gardée : G.ENGINE change quand un autre cours se charge
const { MIN, byId } = Z;
const AL = 'allow';
const script = (...lines) => lines.join('\n');
const dnsName = 'acces.aurora-sport.fr';
const salesName = 'billetterie.aurora-sport.fr';
const salesURL = 'https://' + salesName + '/';
const pilot = {
  displayName: 'Billetterie - pilote MFA',
  state: 'enabledForReportingButNotEnforced',
  conditions: {
    users: { includeUsers: ['11000000-0000-4000-8000-000000000002'] },
    applications: { includeApplications: ['31000000-0000-4000-8000-000000000001'] }
  },
  grantControls: { operator: 'AND', builtInControls: ['mfa', 'compliantDevice'] }
};
const KO = 'deny';
const objective = (t, c) => ({ t, c });
const hosts = { q: 'adm-ql01', l: 'sd-lea01', t: 'pc-th01', o: 'ext-on01' };
const actor = (L, device) => byId(L.devices, device);
const verdict = (L, device, app) => Z.decide(L, { device, app, user: actor(L, device).user });
const access = (device, app, expected, code) => L => {
  const d = verdict(L, device, app);
  return d.verdict === expected && (!code || d.code === code);
};
const logged = (kind, fields) => L => L.log.some(row => row.kind === kind && row.version === L.version &&
  Object.entries(fields).every(([key, value]) => row[key] === value));
const event = (kind, test) => L => L.ev.some(row => row.kind === kind && test(row, L));
const mapRule = (L, id) => byId(L.active.rules, id);
const publish = (L, ticket) => {
  if (Z.changes(L).length) Z.commit(L, ticket);
};
const audit = (L, device, app, expected) => ({ device, app, user: actor(L, device).user, expected });
const web = (device, destination, operation = 'visit', data = 'public') => ({ device, destination, operation, data });
const traffic = (request, code, inspection) => L => {
  const d = Z.webDecision(L, request);
  return d.code === code && (!inspection || d.inspection === inspection);
};
const tls = L => Z.stageTls(L, {
  enabled: true, categories: ['travail', 'partage'], exclusions: ['coffre'],
  exceptionUntil: L.now + 60 * MIN
});
const ticketRule = L => Z.stageRule(L, {
  id: 'billetterie-equipe', title: 'Billetterie — équipe', app: 'billetterie', group: 'ticketing',
  posture: 'compliant', mfa: true, context: 'any', risk: 'low', ttl: 20
});
const vendorRule = L => Z.stageRule(L, {
  id: 'maintenance-ondalis', title: 'Maintenance — Ondalis', app: 'maintenance', group: 'vendor',
  posture: 'any', context: 'distance', mfa: true, risk: 'low', ttl: 10
});
const fixL = L => {
  Z.updateEndpoint(L, hosts.l, { edr: true, dns: true });
  Z.attest(L, hosts.l);
  Z.authenticate(L, hosts.l);
};

function mission(n, spec) {
  return {
    id: 'zerotrust-' + n, n, consoles: ['sse'], firstWindow: 'c:sse',
    routers: Object.fromEntries(spec.clients.map(host => [host, {}])),
    ...spec
  };
}

G.LABS = [
mission(1, {
  title: 'Une porte pour la billetterie', level: 'Fondation', mins: 17, clients: [hosts.l, hosts.t, 'entra-admin'],
  brief: `<p>Léa doit administrer les ventes au stade. L’adresse de la billetterie est déjà publiée, mais le refus par défaut est toujours actif. Karim veut ouvrir l’application à l’équipe billetterie seulement, depuis un poste conforme, avec MFA et risque faible. Le rôle commercial de Thomas ne donne aucun droit dans cette application.</p>
  <p>Crée une règle positive propre à la billetterie, durée maximale de 20 minutes. Publie, puis reproduis une tentative sans preuve, une connexion autorisée depuis <code>sd-lea01</code> et un refus depuis <code>pc-th01</code>. Vérifie que le poste commercial garde son accès Intranet.</p>
  <p>Le journal doit être celui de la politique active. Une simulation avec MFA forcée sert à relire le brouillon, puis les terminaux produisent les transactions qui attestent le résultat.</p>
  <p>Dans l’onglet PowerShell <code>entra-admin</code>, prépare aussi un pilote Entra en mode rapport seul pour Léa et l’application Billetterie (ID <code>31000000-0000-4000-8000-000000000001</code>). Ce contrôle en observation complète la politique d’autorisation SSE, qui reste appliquée au point de présence.</p>`,
  objectives: [
    objective('Billetterie réservée au groupe Billetterie, poste conforme, MFA, risque faible, durée maximale 20 minutes.', L => {
      const row = mapRule(L, 'billetterie-equipe');
      return row?.enabled && row.action === AL && row.app === 'billetterie' && row.group === 'ticketing' &&
        row.posture === 'compliant' && row.mfa && row.risk === 'low' && row.ttl <= 20;
    }),
    objective('Une tentative sans preuve MFA a déclenché une demande de confirmation pour Léa.', logged('access', { device: hosts.l, app: 'billetterie', code: 'MFA_REQUIRED' })),
    objective('Léa accède à la billetterie après MFA, avec un test favorable au journal.', L =>
      access(hosts.l, 'billetterie', AL)(L) && logged('access', { device: hosts.l, app: 'billetterie', verdict: AL })(L)),
    objective('Thomas est refusé pour la billetterie, avec un test négatif au journal.', L =>
      access(hosts.t, 'billetterie', KO)(L) && logged('access', { device: hosts.t, app: 'billetterie', verdict: KO })(L)),
    objective('Thomas conserve son accès à l’Intranet.', access(hosts.t, 'intranet', AL))
  ],
  hints: [
    'Dans Applications d’entreprise, vérifie que Billetterie pointe sur le groupe de connecteurs Stade. Une adresse publiée fournit un chemin éventuel, la politique donne le droit.',
    'Dans Stratégies d’accès, choisis une application et un groupe précis. Les signaux de posture et de risque sont évalués avant le contrôle MFA.',
    'Crée <code>billetterie-equipe</code> avec groupe Billetterie, posture Conforme, contexte Indifférent, MFA activée, risque Faible, durée 20. Publie via Publications.',
    'Sur <code>sd-lea01</code>, lance <code>curl -I https://billetterie.aurora-sport.fr/</code> : la réponse 401 signale la MFA manquante. Exécute <code>ztna login</code>, saisis <code>confirmer</code> et relance <code>curl</code>. Sur <code>pc-th01</code>, lance la même requête.'
  ],
  solutionSteps: [
    'Dans Stratégies d’accès, ajoute <code>billetterie-equipe</code>. Sélectionne Billetterie, groupe Billetterie, effet Autoriser, posture Conforme, contexte Indifférent, MFA requise, risque Faible et 20 minutes.',
    'Dans Publications, valide et publie avec le motif <code>CHG-4101 — pilote billetterie</code>. Relis la version active affichée dans le bandeau.',
    'Suis les commandes du terminal dans l’ordre indiqué. Le premier accès de Léa demande MFA et le second réussit. La tentative de Thomas reste au refus par défaut. Cherche les trois lignes dans les journaux de trafic.'
  ],
  solution: {
    'entra-admin': script(
      "Connect-MgGraph -Scopes 'User.Read.All','Device.Read.All','Policy.Read.All','Policy.ReadWrite.ConditionalAccess'",
      'Get-MgUser -All', 'Get-MgDevice -All', 'Get-MgIdentityConditionalAccessPolicy -All',
      "New-MgIdentityConditionalAccessPolicy -BodyParameter (ConvertFrom-Json -AsHashtable '" + JSON.stringify(pilot) + "')",
      'Get-MgIdentityConditionalAccessPolicy -All'),
    [hosts.l]: script('ztna logout', 'ztna attest', 'curl -vI ' + salesURL,
      'ztna login', 'confirmer', 'curl -vI ' + salesURL, 'ss -tpn'),
    [hosts.t]: script('curl -vI ' + salesURL, 'curl -I https://intranet.aurora-sport.fr/')
  },
  solve(L) {
    ticketRule(L);
    publish(L, 'CHG-4101 — pilote billetterie');
    Z.signout(L, hosts.l);
    Z.attest(L, hosts.l);
    Z.connect(L, hosts.l, 'billetterie');
    Z.authenticate(L, hosts.l);
    Z.connect(L, hosts.l, 'billetterie');
    Z.connect(L, hosts.t, 'billetterie');
  }
}),
mission(2, {
  title: 'Le poste de Léa, couche par couche', level: 'Fondation', mins: 21, clients: [hosts.l], firstWindow: 't:' + hosts.l,
  setup(L) {
    ticketRule(L);
    publish(L, 'CHG-4101 — pilote billetterie');
    Z.updateEndpoint(L, hosts.l, { edr: false, dns: false });
    L.ev.length = 0;
  },
  brief: `<p>08 h 10. Léa ouvre un ticket après le redémarrage de son poste de support. Le portail ne charge pas et l’équipe billetterie attend le contrôle des ventes. La règle de la veille est active. Tes premiers tests doivent pouvoir distinguer résolution DNS et conformité.</p>
  <p>Compare la résolution interne et publique, puis vérifie la posture. Rétablis le DNS et l’EDR au terminal ou dans Appareils, rafraîchis l’attestation avec l’agent et reconnecte Léa. Laisse la politique de la billetterie avec posture conforme et MFA. Le Service Desk veut garder dans ses preuves un diagnostic en défaut et un diagnostic rétabli.</p>`,
  objectives: [
    objective('Diagnostic consigné avec le portail sans adresse.', event('dns', row => row.device === hosts.l && row.name === dnsName && row.status === 'TIMEOUT')),
    objective('Lecture de posture consignée avec le signal EDR en défaut.', event('posture-read', row => row.device === hosts.l && row.failed.includes('edr'))),
    objective('Poste de Léa en état conforme, résolveur fonctionnel et attestation publiée.', L =>
      actor(L, hosts.l).dns && Z.posture(L, actor(L, hosts.l)).state === 'compliant' &&
      event('attestation', row => row.device === hosts.l)(L)),
    objective('Un diagnostic consigné retrouve l’adresse du portail.', event('dns', row => row.device === hosts.l && row.name === dnsName && row.address === '192.0.2.42')),
    objective('Test favorable pour Léa et filtre de posture/MFA conservé.', L =>
      mapRule(L, 'billetterie-equipe')?.posture === 'compliant' && mapRule(L, 'billetterie-equipe')?.mfa &&
      access(hosts.l, 'billetterie', AL)(L) && logged('access', { device: hosts.l, app: 'billetterie', verdict: AL })(L))
  ],
  hints: [
    'Une panne de résolution et un refus de politique peuvent coexister. Contrôle les deux couches avant de modifier un paramètre.',
    'Compare <code>dig</code> et <code>curl --resolve</code> pour isoler DNS. Observe l’EDR avec <code>mdatp health</code> et <code>systemctl status mdatp</code>.',
    'Sur <code>eth0</code>, configure le résolveur <code>192.0.2.53</code> et le domaine de routage <code>~aurora-sport.fr</code> avec <code>sudo resolvectl dns</code> et <code>sudo resolvectl domain</code>. Redémarre <code>mdatp</code> puis renouvelle l’attestation.',
    'Après <code>ztna attest</code>, exécute <code>ztna login</code>, confirme et lance <code>curl -I https://billetterie.aurora-sport.fr/</code>. Si une ancienne transaction apparaît, repère la dernière de l’application.'
  ],
  solutionSteps: [
    'Depuis <code>sd-lea01</code>, exécute <code>dig acces.aurora-sport.fr</code> puis <code>mdatp health</code>. La première commande doit expirer et la seconde doit afficher <code>healthy : false</code>.',
    'Ouvre Appareils, modifie <code>sd-lea01</code> et rétablis DNS et EDR. Conserve l’agent actif. Les deux cases représentent ici des signaux du poste.',
    'Reviens au terminal. Exécute <code>ztna attest</code>, <code>resolvectl query acces.aurora-sport.fr</code>, puis <code>ztna login</code> et <code>confirmer</code>. Exécute <code>curl -I https://billetterie.aurora-sport.fr/</code>. Vérifie la dernière transaction dans les journaux de trafic.'
  ],
  solution: { [hosts.l]: script(
    'ip addr', 'ip route', 'resolvectl status', 'dig ' + dnsName,
    'curl -vI --resolve ' + dnsName + ':443:192.0.2.42 https://' + dnsName + '/',
    'systemctl status aurora-ztna', 'systemctl status mdatp', 'mdatp health',
    'lsblk -f', 'sudo cryptsetup status cryptroot', 'sudo ufw status', 'cat /etc/os-release',
    'sudo resolvectl dns eth0 192.0.2.53', 'sudo resolvectl domain eth0 ~aurora-sport.fr',
    'sudo systemctl restart mdatp', 'systemctl is-active mdatp', 'mdatp health --field healthy',
    'journalctl -u mdatp --since "15 min ago"', 'resolvectl query ' + dnsName,
    'dig @192.0.2.53 ' + salesName, 'dig @198.51.100.53 ' + salesName,
    'traceroute -n ' + dnsName, 'ztna attest', 'ztna login', 'confirmer',
    'openssl s_client -connect 192.0.2.42:443 -servername ' + salesName + ' -brief',
    'curl -vI ' + salesURL, 'ss -tpn') },
  solve(L) {
    const S = ENG.session(L, hosts.l);
    for (const command of ['dig acces.aurora-sport.fr', 'mdatp health']) ENG.exec(S, command);
    fixL(L);
    for (const command of ['dig acces.aurora-sport.fr', 'curl -I https://billetterie.aurora-sport.fr/']) ENG.exec(S, command);
  }
}),
mission(3, {
  title: 'Le second connecteur prend le relais', level: 'Intermédiaire', mins: 22, clients: [hosts.l, 'ct-sta01', 'ct-sta02'], firstWindow: 't:ct-sta02',
  setup(L) {
    ticketRule(L);
    publish(L, 'CHG-4101 — pilote billetterie');
    fixL(L);
    Z.connect(L, hosts.l, 'billetterie');
    Z.updateConnector(L, 'ct-sta02', { reachable: ['maintenance'] });
  },
  brief: `<p>Sofiane a planifié une maintenance sur <code>ct-sta01</code>. Une session de Léa utilise ce connecteur. Le deuxième n’a encore aucun chemin déclaré vers l’origine billetterie. Prépare le secours avant de drainer le premier, puis vérifie la reconnexion de Léa via le second.</p>
  <p>Au terminal, simule une mise hors service planifiée en arrêtant le service sur le premier connecteur après validation du secours. En console, utilise le drain. Le drain du laboratoire retire immédiatement le connecteur des chemins éligibles, y compris pour les sessions existantes. En production, vérifie si le produit et le protocole maintiennent les sessions en cours. Ici le journal doit contenir la fermeture sur le premier chemin et une nouvelle session via le secours. Le prestataire ne doit toujours pas entrer dans la billetterie.</p>`,
  objectives: [
    objective('Le second connecteur est en ligne, joint l’origine Billetterie et accepte de nouvelles sessions.', L =>
      Z.candidates(L, Z.appByName(L.active, 'billetterie')).some(node => node.id === 'ct-sta02')),
    objective('Le premier connecteur est drainé ou arrêté après préparation du second.', L => {
      const prepared = L.ev.find(row => row.kind === 'connector' && row.connector === 'ct-sta02' && row.reachable.includes('billetterie') &&
        row.id > (L.log.find(item => item.kind === 'access' && item.app === 'billetterie')?.id ?? Infinity));
      const primary = byId(L.connectors, 'ct-sta01');
      return (primary.drained || !primary.online) && !!prepared &&
        L.ev.some(row => row.id > prepared.id && row.kind === 'connector' && row.connector === 'ct-sta01' && (row.drained || !row.online));
    }),
    objective('La perte du premier chemin a fermé la session, avec motif consigné.', logged('termination', { app: 'billetterie', connector: 'ct-sta01', code: 'CONNECTOR_LOST' })),
    objective('Une session active de Léa utilise le connecteur de secours, consignée dans le journal.', L =>
      L.sessions.some(row => row.state === 'active' && row.device === hosts.l && row.app === 'billetterie' && row.connector === 'ct-sta02') &&
      logged('access', { device: hosts.l, app: 'billetterie', connector: 'ct-sta02', verdict: AL })(L)),
    objective('Ondalis ne peut toujours pas entrer dans la billetterie.', access(hosts.o, 'billetterie', KO))
  ],
  hints: [
    'Ouvre Connecteurs et compare les origines joignables dans le groupe Stade. Vérifie également la session en cours dans Sessions.',
    'Teste <code>nc -vz tickets01.aurora.local 443</code> sur le secours. Le chemin doit être éligible avant l’arrêt ou le drain.',
    'Sur le secours, ajoute la route hôte <code>sudo ip route replace 10.30.10.21/32 via 10.30.0.1 dev eth0</code> et reteste le port 443. Sur le principal, arrête <code>aurora-connector</code> ou active le drain en console.',
    'Depuis le poste de Léa, exécute <code>curl -I https://billetterie.aurora-sport.fr/</code>. Recherche <code>CONNECTOR_LOST</code> et <code>ct-sta02</code> dans Journaux de trafic, puis vérifie la session active.'
  ],
  solutionSteps: [
    'Dans Connecteurs, modifie <code>ct-sta02</code> et ajoute Billetterie aux origines joignables. Laisse le connecteur en ligne et sans drain.',
    'Sur <code>ct-sta01</code>, coche l’état Drain et applique. Dans Sessions, identifie la session révoquée liée à ce connecteur.',
    'Sur <code>sd-lea01</code>, lance <code>curl -I https://billetterie.aurora-sport.fr/</code> et vérifie que le connecteur de la nouvelle session est <code>ct-sta02</code>. Aucun élargissement de la politique d’accès n’est nécessaire.'
  ],
  solOrder: ['ct-sta02', 'ct-sta01', hosts.l],
  solution: {
    'ct-sta02': script('ip addr', 'ip route', 'systemctl status aurora-connector',
      'getent hosts tickets01.aurora.local', 'nc -vz tickets01.aurora.local 443',
      'sudo ip route replace 10.30.10.21/32 via 10.30.0.1 dev eth0', 'ip route show',
      'nc -vz tickets01.aurora.local 443'),
    'ct-sta01': script('systemctl status aurora-connector', 'nc -vz tickets01.aurora.local 443',
      'sudo systemctl stop aurora-connector', 'systemctl is-active aurora-connector',
      'journalctl -u aurora-connector --since "15 min ago"'),
    [hosts.l]: script('resolvectl query ' + salesName, 'curl -vI ' + salesURL, 'ss -tpn')
  },
  solve(L) {
    Z.updateConnector(L, 'ct-sta02', { reachable: ['billetterie', 'maintenance'] });
    Z.updateConnector(L, 'ct-sta01', { drained: true });
    Z.connect(L, hosts.l, 'billetterie');
  }
}),
mission(4, {
  title: 'Une fenêtre pour Ondalis', level: 'Intermédiaire', mins: 24, clients: [hosts.o],
  brief: `<p>Ondalis doit vérifier l’atelier du stade. Son poste externe reste non géré. Accorde un accès navigateur au portail Maintenance depuis le contexte À distance, avec MFA et risque faible. La durée maximale d’une session est 10 minutes. Fixe l’expiration de l’identité à 12 minutes à compter du début de l’exercice.</p>
  <p>Teste l’accès autorisé avec MFA. Avance l’horloge de 12 minutes depuis Intégrité des services et refais le test pour prouver qu’une connexion fraîche est refusée par expiration d’identité. Les accès Intranet et Bastion doivent demeurer inaccessibles au prestataire.</p>`,
  objectives: [
    objective('La politique active Maintenance est limitée à Ondalis, à distance, MFA, risque faible et durée ≤ 10 minutes.', L => {
      const row = mapRule(L, 'maintenance-ondalis');
      return row?.enabled && row.action === AL && row.app === 'maintenance' && row.group === 'vendor' &&
        row.context === 'distance' && row.mfa && row.risk === 'low' && row.ttl <= 10;
    }),
    objective('Ondalis a obtenu une session Maintenance via navigateur.', logged('access', { device: hosts.o, app: 'maintenance', route: 'browser', verdict: AL })),
    objective('L’habilitation initiale a été écourtée et un nouveau test est refusé pour expiration.', L =>
      byId(L.users, 'ondalis').end <= Z.START + 12 * MIN &&
      logged('access', { device: hosts.o, app: 'maintenance', code: 'IDENTITY_EXPIRED' })(L)),
    objective('Aucune session Maintenance du prestataire ne reste active après l’échéance.', L =>
      L.sessions.some(row => row.device === hosts.o && row.app === 'maintenance' && row.state === 'expired') &&
      !L.sessions.some(row => row.device === hosts.o && row.state === 'active')),
    objective('Aucune règle ne donne à Ondalis un accès à l’Intranet ou au Bastion.', L =>
      !L.active.rules.some(row => row.enabled && row.action === AL && row.group === 'vendor' && ['intranet', 'bastion'].includes(row.app)))
  ],
  hints: [
    'Une durée de session plafonne une connexion. Pour empêcher une reconnexion après l’intervention, modifie aussi la date d’habilitation de l’identité.',
    'Dans Utilisateurs, modifie Ondalis et saisis une échéance dans 12 minutes. Dans Stratégies d’accès, choisis Maintenance et le groupe Prestataires Ondalis.',
    'Crée <code>maintenance-ondalis</code>, posture Indifférent, contexte À distance, MFA, risque Faible, durée 10 minutes. Publie. Confirme le MFA sur <code>ext-on01</code> puis teste Maintenance.',
    'Ouvre Intégrité des services et avance l’horloge de 12 minutes. Relance <code>curl -I https://maintenance.aurora-sport.fr/</code>. Cherche <code>IDENTITY_EXPIRED</code> et l’ancienne session expirée.'
  ],
  solutionSteps: [
    'Dans Utilisateurs, modifie Ondalis et fixe l’échéance à 12 minutes. Laisse la posture du poste externe non gérée.',
    'Crée et publie la règle <code>maintenance-ondalis</code> avec les paramètres de l’indice 3. Sur <code>ext-on01</code>, exécute <code>ztna login</code>, <code>confirmer</code>, puis <code>curl -I https://maintenance.aurora-sport.fr/</code>.',
    'Dans Intégrité des services, avance l’horloge de 12 minutes. Répète le test. Contrôle la session expirée et le motif de refus aux journaux de trafic.'
  ],
  solution: { [hosts.o]: script('dig maintenance.aurora-sport.fr', 'ztna login', 'confirmer',
    'curl -vI https://maintenance.aurora-sport.fr/') },
  solve(L) {
    Z.updateIdentity(L, 'ondalis', { end: Z.START + 12 * MIN });
    vendorRule(L);
    publish(L, 'CHG-4104 — fenêtre Ondalis');
    Z.authenticate(L, hosts.o);
    Z.connect(L, hosts.o, 'maintenance');
    Z.advance(L, 12);
    Z.connect(L, hosts.o, 'maintenance');
  }
}),
mission(5, {
  title: 'Inspecter au bon endroit', level: 'Intermédiaire', mins: 26, clients: [hosts.t], firstWindow: 't:' + hosts.t,
  setup(L) {
    tls(L);
    Z.stageWeb(L, { blocked: ['inconnu'], sanctioned: ['espace'], dlp: 'enforce' });
    publish(L, 'CHG-4105 — périmètre inspection');
  },
  brief: `<p>Thomas utilise l’espace projets approuvé et reçoit parfois des liens vers un dépôt externe. Aurora veut conserver la lecture et les transferts publics autorisés, tout en bloquant la sortie de données restreintes vers le dépôt non approuvé. La mutuelle doit rester accessible sans inspection de contenu. Le coffre utilise un certificat épinglé.</p>
  <p>Le SOC vient de publier cette configuration candidate pour la recette. Contrôle l’inspection de Travail et Partage, l’exception Coffre de 60 minutes, le blocage Inconnu et l’approbation du seul Espace projets. Génère des transactions depuis le poste de Thomas. Dans les corps de test, la première ligne <code>Classification: restreint</code> ou <code>Classification: interne</code> marque une donnée synthétique.</p>`,
  objectives: [
    objective('Le dépôt externe refuse un envoi restreint au titre de la DLP et accepte un envoi public inspecté.', L =>
      traffic(web(hosts.t, 'depot', 'upload', 'restreint'), 'DLP_RESTRICTED', 'inspected')(L) &&
      traffic(web(hosts.t, 'depot', 'upload'), 'WEB_OK', 'inspected')(L) &&
      logged('web', { destination: 'depot', code: 'DLP_RESTRICTED', operation: 'upload' })(L) &&
      logged('web', { destination: 'depot', data: 'public', code: 'WEB_OK', operation: 'upload' })(L)),
    objective('La mutuelle s’ouvre sans inspection, avec une preuve dans les journaux de trafic.', L =>
      traffic(web(hosts.t, 'mutuelle'), 'WEB_OK', 'privacy')(L) && logged('web', { destination: 'mutuelle', inspection: 'privacy' })(L)),
    objective('Le coffre utilise une exception ciblée et datée, et la visite aboutit.', L =>
      L.active.tls.exclusions.length === 1 && L.active.tls.exceptionUntil > L.now &&
      L.active.tls.exceptionUntil <= Z.START + 60 * MIN && traffic(web(hosts.t, 'coffre'), 'WEB_OK', 'exception')(L) &&
      logged('web', { destination: 'coffre', verdict: AL, inspection: 'exception' })(L)),
    objective('Une visite à l’annuaire externe est bloquée par le SWG.', L =>
      traffic(web(hosts.t, 'annuaire'), 'SWG_CATEGORY')(L) &&
      logged('web', { destination: 'annuaire', code: 'SWG_CATEGORY' })(L)),
    objective('L’Espace projets reste le seul service approuvé et le transfert interne est possible.', L =>
      L.active.web.sanctioned.join() === 'espace' && traffic(web(hosts.t, 'espace', 'upload', 'interne'), 'WEB_OK', 'inspected')(L) &&
      logged('web', { destination: 'espace', data: 'interne', operation: 'upload', verdict: AL })(L))
  ],
  hints: [
    'Repère les catégories avant de choisir le contrôle. Une catégorie bloquée par le SWG ne permet pas d’observer une décision de DLP.',
    'Le dépôt doit rester inspectable et non approuvé. Le coffre partage sa catégorie avec des services légitimes. Une exception par nom préserve le reste de la catégorie.',
    'Configuration TLS : Travail et Partage, exception Coffre pour 60 minutes. Configuration web : Inconnu bloqué, Espace projets approuvé et DLP Appliquée.',
    'Pour la recette, utilise <code>curl --data-binary @restreint.txt https://depot.example/</code> après avoir créé l’échantillon, puis <code>curl -vI https://mutuelle.example/</code>. Compare les colonnes Inspection et Verdict.'
  ],
  solutionSteps: [
    'Dans Inspection TLS, contrôle l’activation de Travail et Partage et l’exception Coffre de 60 minutes. Repère les catégories Santé et Banque exclues.',
    'Dans Filtrage de contenu web, vérifie la catégorie Inconnu bloquée, le seul service Espace projets approuvé et la DLP en mode Appliqué.',
    'Depuis <code>pc-th01</code>, lance les transactions du script terminal. Dans Journaux de trafic, filtre sur Web pour comparer blocage de contenu, confidentialité et exception.'
  ],
  solution: { [hosts.t]: script(
    'ip route', 'getent hosts depot.example', 'getent hosts espace.aurora-sport.fr',
    "printf '%s' 'Classification: restreint' > restreint.txt",
    "printf '%s' 'Documentation publique' > public.txt",
    "printf '%s' 'Classification: interne' > interne.txt",
    'curl -v --data-binary @restreint.txt https://depot.example/',
    'curl -v --data-binary @public.txt https://depot.example/',
    'curl -vI https://mutuelle.example/', 'curl -vI https://coffre.aurora-sport.fr/',
    'curl -vI https://annuaire.example/',
    'curl -v --data-binary @interne.txt https://espace.aurora-sport.fr/') },
  solve(L) {
    tls(L);
    Z.stageWeb(L, { blocked: ['inconnu'], sanctioned: ['espace'], dlp: 'enforce' });
    publish(L, 'CHG-4105 — périmètre inspection');
    for (const request of [web(hosts.t, 'depot', 'upload', 'restreint'), web(hosts.t, 'depot', 'upload'),
      web(hosts.t, 'mutuelle'), web(hosts.t, 'coffre'), web(hosts.t, 'annuaire'),
      web(hosts.t, 'espace', 'upload', 'interne')]) Z.webTest(L, request);
  }
}),
mission(6, {
  title: 'Les dépendances de la billetterie', level: 'Avancé', mins: 27, clients: [hosts.l, 'fw-sta01', 'billetterie', 'maintenance', 'tickets-db'], firstWindow: 't:fw-sta01',
  setup(L) {
    ticketRule(L);
    Z.stageSegment(L, { id: 'maintenance-db', from: 'maintenance', to: 'tickets-db', port: 5432 });
    publish(L, 'État provisoire du stade');
    fixL(L);
  },
  brief: `<p>L’équipe de la billetterie déplace son traitement de ventes. Le front doit joindre <code>tickets-db</code> sur TCP 5432 et continuer à alimenter <code>mon01</code> sur TCP 443. Une dérogation historique permet encore à Maintenance de joindre la base. Ondalis passe par le portail et n’a aucun besoin de ce flux intercharges.</p>
  <p>Ajoute le flux de production et retire la dérogation. N’autorise aucune connexion inverse initiée par la base. Sur <code>fw-sta01</code>, la chaîne <code>inet segmentation forward</code> applique les flux. Teste depuis les hôtes sources avec <code>nc</code> ou depuis Flux intercharges en console. Enfin vérifie que l’accès ZTNA de Léa à la billetterie fonctionne toujours.</p>`,
  objectives: [
    objective('Flux actif Billetterie vers tickets-db sur TCP 5432, avec preuve positive.', L =>
      Z.segmentDecision(L, 'billetterie', 'tickets-db', 5432).verdict === AL &&
      logged('segment', { from: 'billetterie', to: 'tickets-db', port: 5432, verdict: AL })(L)),
    objective('Maintenance est isolée de tickets-db sur TCP 5432, avec preuve négative.', L =>
      Z.segmentDecision(L, 'maintenance', 'tickets-db', 5432).verdict === KO &&
      logged('segment', { from: 'maintenance', to: 'tickets-db', port: 5432, verdict: KO })(L)),
    objective('Le flux d’observabilité Billetterie → mon01 TCP 443 est conservé.', L =>
      Z.segmentDecision(L, 'billetterie', 'mon01', 443).verdict === AL),
    objective('Aucun flux vers la base hors Billetterie TCP 5432, aucun flux initié par la base.', L => L.active.segments.every(row =>
      row.from !== 'tickets-db' && (row.to !== 'tickets-db' || row.from === 'billetterie' && row.port === 5432))),
    objective('Une tentative ZTNA de Léa vers la billetterie est toujours autorisée.', logged('access', { device: hosts.l, app: 'billetterie', verdict: AL }))
  ],
  hints: [
    'Dessine deux flèches depuis la billetterie. La première va vers la base, la seconde vers la supervision. Le sens correspond à l’initiateur.',
    'Dans Flux intercharges, repère <code>maintenance-db</code>. L’accès utilisateur au portail Maintenance est une politique ZTNA distincte.',
    'Ajoute <code>billetterie-db</code> avec Billetterie, tickets-db et 5432. Retire <code>maintenance-db</code>, conserve <code>suivi</code> et publie.',
    'Au terminal, liste les handles avec <code>sudo nft -a list ruleset</code>. Ajoute la source <code>10.30.10.21</code> pour <code>10.30.20.21:5432</code> et supprime le handle de Maintenance. Exécute les deux tests TCP 5432 depuis les sources, puis <code>curl -I https://billetterie.aurora-sport.fr/</code> depuis <code>sd-lea01</code>. Contrôle les trois transactions dans les journaux de trafic.'
  ],
  solutionSteps: [
    'Dans Flux intercharges, crée <code>billetterie-db</code> de Billetterie vers tickets-db, port 5432. Supprime <code>maintenance-db</code>. Conserve le flux <code>suivi</code>.',
    'Publie, puis teste Billetterie → tickets-db TCP 5432 et Maintenance → tickets-db TCP 5432. Le premier test passe, le second refuse.',
    'Depuis <code>sd-lea01</code>, lance <code>curl -I https://billetterie.aurora-sport.fr/</code>. Vérifie que la version des journaux de trafic correspond à la publication.'
  ],
  solOrder: ['tickets-db', 'fw-sta01', 'billetterie', 'maintenance', hosts.l],
  solution: {
    'tickets-db': script('ip addr', 'sudo ss -tlnp'),
    'fw-sta01': script('sudo nft -a list ruleset',
      'sudo nft add rule inet segmentation forward ip saddr 10.30.10.21 ip daddr 10.30.20.21 tcp dport 5432 accept',
      'sudo nft delete rule inet segmentation forward handle 11', 'sudo nft list ruleset'),
    billetterie: script('ip addr', 'getent hosts tickets-db', 'nc -vz tickets-db 5432', 'nc -vz mon01 443'),
    maintenance: script('ip addr', 'nc -vz tickets-db 5432'),
    [hosts.l]: script('curl -vI ' + salesURL, 'ss -tpn')
  },
  solve(L) {
    Z.stageSegment(L, { id: 'billetterie-db', from: 'billetterie', to: 'tickets-db', port: 5432 });
    if (byId(L.draft.segments, 'maintenance-db')) Z.removeSegment(L, 'maintenance-db');
    publish(L, 'CHG-4106 — flux de vente');
    for (const from of ['billetterie', 'maintenance']) Z.segmentTest(L, from, 'tickets-db', 5432);
    Z.connect(L, hosts.l, 'billetterie');
  }
}),
mission(7, {
  title: 'Le dernier itinéraire du VPN', level: 'Avancé', mins: 29, clients: [hosts.l, hosts.t],
  setup(L) {
    fixL(L);
  },
  brief: `<p>Karim autorise le retrait des routes VPN Intranet et Billetterie. L’équipe infrastructure maintient provisoirement le Bastion dans le périmètre VPN pour un outil TCP ancien, jusqu’à 90 minutes après le début du changement. Associe la dérogation au ticket <code>CHG-4107</code>.</p>
  <p>Mets d’abord en service la règle de billetterie (équipe Billetterie, conformité, MFA, risque faible, 20 minutes). Confirme une transaction ZTNA autorisée pour Léa et une pour Thomas sur l’Intranet, puis réduis le VPN au Bastion. Valide la version finale avec une matrice active comportant Léa/Billetterie autorisée, Thomas/Intranet autorisé et Thomas/Billetterie refusé. Exécute à nouveau les deux transactions positives avec la politique finale pour alimenter les indicateurs.</p>`,
  objectives: [
    objective('La règle de billetterie applique le moindre privilège et demande MFA sur un poste conforme.', L =>
      mapRule(L, 'billetterie-equipe')?.posture === 'compliant' && mapRule(L, 'billetterie-equipe')?.mfa &&
      access(hosts.l, 'billetterie', AL)(L) && access(hosts.t, 'billetterie', KO)(L)),
    objective('Le Bastion est le seul itinéraire VPN et son échéance et ticket sont renseignés.', L =>
      L.active.legacy.applications.join() === 'bastion' && Z.vpnDecision(L, 'bastion') &&
      L.active.legacy.ticket === 'CHG-4107' && L.active.legacy.until <= Z.START + 90 * MIN),
    objective('Les deux chemins ZTNA ont été vérifiés avant le retrait des routes VPN.', L =>
      ['billetterie', 'intranet'].every(app => L.log.some(row =>
        row.kind === 'access' && row.app === app && row.verdict === AL && row.version < L.version))),
    objective('La matrice active finale confirme les trois cas demandés.', event('matrix', (row, L) =>
      !row.draft && row.version === L.version && row.results.every(result => result.pass) &&
      [[hosts.l, 'billetterie', AL], [hosts.t, 'intranet', AL], [hosts.t, 'billetterie', KO]].every(([device, app, expected]) =>
        row.results.some(result => result.device === device && result.app === app && result.expected === expected)))),
    objective('Les deux transactions positives sont présentes sur la version finale.', L =>
      logged('access', { device: hosts.l, app: 'billetterie', verdict: AL })(L) &&
      logged('access', { device: hosts.t, app: 'intranet', verdict: AL })(L))
  ],
  hints: [
    'Le retrait du filet de secours vient après un test d’accès réel. Dissocie les deux publications pour pouvoir dater les preuves.',
    'Publie la règle <code>billetterie-equipe</code>, puis teste Billetterie sur le poste de Léa et Intranet sur celui de Thomas.',
    'Dans Migration VPN, garde uniquement Bastion, ticket <code>CHG-4107</code>, échéance 90 minutes. Publie et rejoue les deux tests.',
    'Dans Matrice de validation, sélectionne Politique active. Ajoute les trois cas du brief avec le sujet correspondant au poste, et exécute. Si tu as laissé un cas par défaut, vérifie aussi son résultat.'
  ],
  solutionSteps: [
    'Crée et publie <code>billetterie-equipe</code>, application Billetterie, groupe Billetterie, conforme, MFA, risque faible, 20 minutes. Lance <code>curl -I https://billetterie.aurora-sport.fr/</code> sur Léa et <code>curl -I https://intranet.aurora-sport.fr/</code> sur Thomas.',
    'Dans Migration VPN, laisse le VPN activé pour Bastion, retire Intranet et Billetterie, renseigne le ticket et 90 minutes. Publie puis répète les deux tests.',
    'Dans la matrice active, ajoute les trois cas du brief et exécute. Consulte les indicateurs pour voir le VPN résiduel et les tests réellement journalisés.'
  ],
  solution: {
    [hosts.l]: script('curl -vI ' + salesURL, 'ss -tpn'),
    [hosts.t]: script('curl -vI https://intranet.aurora-sport.fr/', 'curl -vI ' + salesURL)
  },
  solve(L) {
    ticketRule(L);
    publish(L, 'CHG-4107 — accès pilotes');
    Z.connect(L, hosts.l, 'billetterie');
    Z.connect(L, hosts.t, 'intranet');
    Z.stageLegacy(L, { enabled: true, applications: ['bastion'], ticket: 'CHG-4107', until: Z.START + 90 * MIN });
    publish(L, 'CHG-4107 — retrait de routes VPN');
    Z.saveMatrix(L, [audit(L, hosts.l, 'billetterie', AL), audit(L, hosts.t, 'intranet', AL), audit(L, hosts.t, 'billetterie', KO)]);
    Z.connect(L, hosts.l, 'billetterie');
    Z.connect(L, hosts.t, 'intranet');
  }
}),
mission(8, {
  title: 'Soir de match — décision de bascule', level: 'Avancé', mins: 38, clients: [hosts.l, hosts.q, hosts.t, hosts.o],
  setup(L) {
    Z.updateEndpoint(L, hosts.l, { edr: false, dns: false });
    Z.updateConnector(L, 'ct-sta01', { online: false });
    Z.updateConnector(L, 'ct-sta02', { reachable: ['maintenance'] });
    Z.stageRule(L, { id: 'billetterie-tous', title: 'Dérogation de préparation', app: 'billetterie', group: 'staff' });
    Z.stageSegment(L, { id: 'maintenance-db', from: 'maintenance', to: 'tickets-db', port: 5432 });
    publish(L, 'Configuration héritée avant match');
  },
  brief: `<p>Le stade ouvre dans quarante minutes. Karim attend ta décision de bascule. <code>ct-sta01</code> est isolé pour maintenance, <code>ct-sta02</code> n’a que le chemin Maintenance et Léa ne peut plus résoudre le portail. Une dérogation billetterie trop large a été activée pendant les essais. L’origine de la base reçoit encore un flux du portail Maintenance.</p>
  <ol><li>Rétablis DNS et EDR sur le poste de Léa, puis renouvelle l’attestation et le MFA. Rends Billetterie joignable via le connecteur de secours. Laisse le connecteur en maintenance hors ligne.</li>
  <li>Remplace la règle temporaire par <code>billetterie-equipe</code>, conforme, MFA, risque faible, 20 minutes. Publie le flux Billetterie → tickets-db TCP 5432 et retire Maintenance → tickets-db. Garde la supervision.</li>
  <li>Procède à la réduction finale du VPN. Conserve seulement Bastion avec ticket <code>CHG-4108</code> et échéance de 30 minutes. Publie et valide l’état final avec des tests réels de Léa et Thomas pour Billetterie et un accès Intranet pour Thomas.</li>
  <li>Consigne le refus Maintenance → tickets-db. Capture les indicateurs finaux depuis Indicateurs. Les journaux de trafic étayent l’arbitrage de Karim.</li></ol>`,
  objectives: [
    objective('Le poste de Léa est conforme, avec DNS et preuve MFA fraîche.', L =>
      actor(L, hosts.l).dns && Z.posture(L, actor(L, hosts.l)).state === 'compliant' && Z.clockStatus(L, actor(L, hosts.l), 'lea')),
    objective('Léa rejoint la billetterie via le secours et ct-sta01 reste hors ligne.', L =>
      !byId(L.connectors, 'ct-sta01').online && verdict(L, hosts.l, 'billetterie').connector === 'ct-sta02' &&
      logged('access', { device: hosts.l, app: 'billetterie', connector: 'ct-sta02', verdict: AL })(L)),
    objective('La dérogation large est neutralisée et Thomas est refusé, avec preuve réelle.', L =>
      !mapRule(L, 'billetterie-tous')?.enabled && mapRule(L, 'billetterie-equipe')?.mfa &&
      mapRule(L, 'billetterie-equipe')?.posture === 'compliant' && access(hosts.t, 'billetterie', KO)(L) &&
      logged('access', { device: hosts.t, app: 'billetterie', verdict: KO })(L)),
    objective('La base reçoit le seul flux de vente prévu. Le refus Maintenance a été testé.', L =>
      Z.segmentDecision(L, 'billetterie', 'tickets-db', 5432).verdict === AL &&
      Z.segmentDecision(L, 'maintenance', 'tickets-db', 5432).verdict === KO &&
      Z.segmentDecision(L, 'billetterie', 'mon01', 443).verdict === AL &&
      logged('segment', { from: 'maintenance', to: 'tickets-db', port: 5432, verdict: KO })(L)),
    objective('VPN résiduel limité au Bastion et au ticket CHG-4108 avec échéance ≤ 30 minutes.', L =>
      L.active.legacy.applications.join() === 'bastion' && L.active.legacy.ticket === 'CHG-4108' &&
      Z.vpnDecision(L, 'bastion') && L.active.legacy.until <= Z.START + 30 * MIN),
    objective('Thomas conserve son Intranet avec une transaction favorable en version finale.', logged('access', { device: hosts.t, app: 'intranet', verdict: AL })),
    objective('Indicateurs finaux capturés après les trois transactions.', event('inspect', (row, L) => row.section === 'metrics' && row.version === L.version &&
      row.report.total >= 3 && row.report.allowed >= 2 && row.report.denied >= 1 && row.report.vpn === 1))
  ],
  hints: [
    'Répartis les incidents par couche. Les signaux du poste, la décision de politique et le chemin vers l’origine ont des symptômes distincts.',
    'Dans Appareils, rétablis DNS et EDR. Dans Connecteurs, ajoute Billetterie à ct-sta02. Rafraîchis l’attestation et le MFA de Léa avant les tests positifs.',
    'Dans le brouillon, retire <code>billetterie-tous</code>, crée <code>billetterie-equipe</code> et remplace <code>maintenance-db</code> par <code>billetterie-db</code>. Configure le VPN résiduel avant la publication finale.',
    'Après publication, lance les trois tests d’accès et le test négatif intercharges. Dans Indicateurs, capture la vue une fois les preuves disponibles.'
  ],
  solutionSteps: [
    'Dans Appareils, rétablis DNS et EDR pour Léa, puis exécute <code>ztna attest</code>, <code>ztna login</code> et <code>confirmer</code>. Laisse ct-sta01 hors ligne et ajoute Billetterie aux origines de ct-sta02.',
    'Dans Stratégies d’accès, supprime la dérogation large et crée <code>billetterie-equipe</code>. Dans Flux intercharges, remplace <code>maintenance-db</code> par <code>billetterie-db</code> TCP 5432 et conserve <code>suivi</code>.',
    'Dans Migration VPN, garde seulement Bastion, ticket <code>CHG-4108</code>, échéance 30 minutes. Publie et exécute les trois transactions du script terminal.',
    'Dans Flux intercharges, teste Maintenance → tickets-db TCP 5432. Ouvre Indicateurs et capture les mesures.'
  ],
  solution: { [hosts.l]: 'curl -I ' + salesURL, [hosts.t]: script('curl -I ' + salesURL, 'curl -I https://intranet.aurora-sport.fr/') },
  solve(L) {
    fixL(L);
    Z.updateConnector(L, 'ct-sta02', { reachable: ['maintenance', 'billetterie'] });
    if (byId(L.draft.rules, 'billetterie-tous')) Z.removeRule(L, 'billetterie-tous');
    ticketRule(L);
    if (byId(L.draft.segments, 'maintenance-db')) Z.removeSegment(L, 'maintenance-db');
    Z.stageSegment(L, { id: 'billetterie-db', from: 'billetterie', to: 'tickets-db', port: 5432 });
    Z.stageLegacy(L, { enabled: true, applications: ['bastion'], ticket: 'CHG-4108', until: Z.START + 30 * MIN });
    publish(L, 'CHG-4108 — bascule stade');
    Z.connect(L, hosts.l, 'billetterie');
    Z.connect(L, hosts.t, 'billetterie');
    Z.connect(L, hosts.t, 'intranet');
    Z.segmentTest(L, 'maintenance', 'tickets-db', 5432);
    Z.record(L, 'inspect', { section: 'metrics', version: L.version, minutes: 60, report: Z.metrics(L) });
  }
})
];
})(typeof window !== 'undefined' ? window : globalThis);
