(function (G) {
  'use strict';
  const A = G.EM; const ENG = G.ENGINE; // référence gardée : G.ENGINE change quand un autre cours se charge
  const { domain, relay, supplier, bulk, near } = A;
  const authorizedBulk = 'v=spf1 include:' + supplier + ' -all';
  const enforceSPF = 'v=spf1 ip4:203.0.113.10 -all';
  const policyName = '_dmarc.' + domain;
  const selectorName = '2026._domainkey.' + bulk;
  const tlsReport = '_smtp._tls.' + domain;
  const stsName = '_mta-sts.' + domain;
  const authDestination = domain + '._report._dmarc.rapports.example';
  const dmarcPolicy = mode => 'v=DMARC1; p=' + mode + '; rua=mailto:collecte@rapports.example';
  const initialPolicy = 'v=DMARC1; p=none; rua=mailto:dmarc@' + domain;
  const initialBulkSPF = 'v=spf1 ~all';
  const ns = '@ns01.aurora.local';
  const stsURL = 'https://mta-sts.' + domain + '/.well-known/mta-sts.txt';
  const objective = (t, c) => ({ t, c });
  const evt = (L, kind, condition) => L.ev.some(e => e.kind === kind && condition(e));
  const row = (L, name, type, value) => L.records.some(r => r.name === name && r.type === type && r.value === value);
  const sole = (L, name, pattern, value) => {
    const matches = L.records.filter(r => r.name === name && r.type === 'TXT' && pattern.test(r.value));
    return matches.length === 1 && matches[0].value === value;
  };
  const msg = (L, id) => A.getMessage(L, id);
  const policy = (L, mode) => sole(L, policyName, /^v=DMARC1(?:;|$)/, dmarcPolicy(mode));
  const defenseRule = (L, priority = 10) => L.rules.some(r => r.enabled && r.priority === priority &&
    r.field === 'domain' && r.value === near && r.action === 'quarantine');
  const legit = (L, id) => L.analysis[id]?.auth.dmarc.status === 'pass';
  const read = (L, id) => !!L.analysis[id];
  const parseSPF = /^v=spf1(?:\s|$)/;
  const parseDMARC = /^v=DMARC1(?:;|$)/;
  const parseDKIM = /^v=DKIM1(?:;|$)/;
  const stsValue = 'v=STSv1; id=aurora-20261214';
  const tlsValue = 'v=TLSRPTv1; rua=mailto:tlsrpt@' + domain;
  const depot = 'depot.example';
  const depotMX = 'mx.' + depot;
  const tlsaName = '_25._tcp.' + depotMX;
  const tlsaValue = '3 1 1 ' + 'a7'.repeat(32);
  const admin = 'adm-ql01';
  const script = (...lines) => ({ [admin]: lines.join('\n') });
  const update = (zone, ...changes) => ['nsupdate', 'server ' + ns.slice(1), 'zone ' + zone + '.',
    ...changes.map(change => 'update ' + change), 'send', 'quit'];
  const flush = 'rndc -s resolver.aurora.local flush';
  const addTXT = (name, value) => 'add ' + name + '. 300 TXT "' + value + '"';
  const replaceTXT = (name, old, value) => ['delete ' + name + '. TXT "' + old + '"', addTXT(name, value)];
  const enableBulk = update(bulk, ...replaceTXT(bulk, initialBulkSPF, authorizedBulk));
  const publishKey = update(bulk, addTXT(selectorName, A.key));
  const authorizeReports = update('rapports.example', addTXT(authDestination, 'v=DMARC1'));
  const replacePolicy = (old, value) => update(domain, ...replaceTXT(policyName, old, value));
  const testSPF = (name, ip) => 'spfquery --scope mfrom --identity retours@' + name + ' --ip-address ' + ip;
  const tls = host => 'openssl s_client -starttls smtp -connect ' + host + ':25 -servername ' + host;
  const publishSts = [
    "printf '%s\\n' 'version: STSv1' 'mode: enforce' 'mx: " + relay + "' 'max_age: 86400' > " +
      '/var/www/mta-sts.' + domain + '/.well-known/mta-sts.txt',
    ...update(domain, addTXT(stsName, stsValue), addTXT(tlsReport, tlsValue))
  ];
  const dkimPath = '/etc/opendkim/keys/' + bulk + '/';
  const configureDkim = [
    'opendkim-genkey -b 2048 -s 2026 -d ' + bulk + ' -D ' + dkimPath,
    'cat ' + dkimPath + '2026.txt',
    "printf '%s\\n' '" + selectorName + ' ' + bulk + ':2026:' + dkimPath + "2026.private' >> /etc/opendkim/KeyTable",
    "printf '%s\\n' '*@" + bulk + ' ' + selectorName + "' >> /etc/opendkim/SigningTable",
    'systemctl restart opendkim'
  ];
  const inspectMailbox = "grep -Ei '^(From:|Subject:|Message-ID:|Authentication-Results:| dmarc=)' /var/spool/mail/M301.eml";
  const contain = [
    'mailctl report M301 paiement',
    'Connect-ExchangeOnline',
    'New-TransportRule -Name "Campagne RIB décembre" -Priority 10 -SenderAddressLocation Header ' +
      "-FromAddressMatchesPatterns '@" + near.replace(/\./g, '\\.') + "$' -Quarantine $true",
    'postqueue -i M302',
    'postqueue -i M201',
    'Get-QuarantineMessage -RecipientAddress comptabilite@' + domain,
    'Connect-IPPSSession -EnableSearchOnlySession',
    'New-ComplianceSearch -Name RIB-Decembre -ExchangeLocation daf@' + domain +
      " -ContentMatchQuery '(From:\"facturation@" + near + "\") AND (Subject:\"Signalement BEC • dossier de formation\")'" +
      ' -Description "Retrait ciblé de la campagne rib-decembre après confirmation."',
    'Start-ComplianceSearch -Identity RIB-Decembre',
    'Get-ComplianceSearch -Identity RIB-Decembre',
    'New-ComplianceSearchAction -SearchName RIB-Decembre -Purge -PurgeType SoftDelete -Confirm:$false'
  ];
  function setSPF(L, name, value) { A.updateTXT(L, name, parseSPF, value); }
  function setPolicy(L, mode) { A.updateTXT(L, policyName, parseDMARC, dmarcPolicy(mode)); }
  function setBulkKey(L) { A.updateTXT(L, selectorName, parseDKIM, A.key); }
  function setReports(L) {
    A.updateTXT(L, authDestination, parseDMARC, 'v=DMARC1');
  }
  function setSts(L) {
    A.updateTXT(L, stsName, /^v=STSv1(?:;|$)/, stsValue);
    A.saveSTS(L, domain, { mode: 'enforce', mx: [relay], maxAge: 86400, https: true });
    A.updateTXT(L, tlsReport, /^v=TLSRPTv1(?:;|$)/, tlsValue);
  }
  function quarantineRule(L) {
    A.saveRule(L, { label: 'Campagne RIB décembre', priority: 10, field: 'domain', value: near, action: 'quarantine' });
  }
  function defer(L, ...ids) {
    for (const id of ids) msg(L, id).status = 'deferred';
  }
  function terminal(L, lines) {
    const S = ENG.session(L, admin);
    for (const line of lines) ENG.exec(S, line);
  }
  function lab(n, title, level, mins, spec) {
    return { id: 'email-' + n, n, title, level, mins, routers: { [admin]: {} }, consoles: ['email'],
      firstWindow: 'c:email', ...spec };
  }

  G.LABS = [
    lab(1, 'Rétablir le routage de relève', 'Fondation', 16, {
      brief: `<p>Hugo reçoit un appel de la boutique. Le nom du relais de secours existe, mais un prestataire ne trouve qu’un MX. Tu disposes du navigateur simulé et de la station <code>adm-ql01</code>. Garde <code>${relay}</code> comme cible prioritaire et ajoute <code>mx02.${domain}</code> avec une préférence de 20.</p>
      <p>Consigne ensuite la réponse MX de l’autorité et celle du résolveur. Ce dernier démarre avec une ancienne réponse en cache. Purge ce cache local ou fais avancer l’horloge de l’atelier. Vérifie la route SMTP jusqu’à <code>RCPT</code> sur le relais principal et lis les en-têtes du message légitime <code>M201</code>.</p>
      <p>Travaille dans l’ordre suivant. Publie, compare, vérifie le relais sélectionné, puis relève l’identité d’enveloppe et le verdict de réception. Le serveur de secours est inventorié pour le routage et sa conformité TLS sera traitée plus tard.</p>`,
      setup(L) { A.lookup(L, domain, 'MX'); },
      objectives: [
        objective('Publier le MX de relève de préférence 20 et conserver le MX principal de préférence 10.',
          L => row(L, domain, 'MX', '20 mx02.' + domain) && row(L, domain, 'MX', '10 ' + relay)),
        objective('Consigner une réponse de l’autorité qui contient les deux MX.',
          L => evt(L, 'dns-query', e => e.name === domain && e.type === 'MX' && e.auth && e.answers === 2)),
        objective('Consigner une réponse du résolveur après propagation du nouveau jeu de MX.',
          L => evt(L, 'dns-query', e => e.name === domain && e.type === 'MX' && !e.auth && e.answers === 2)),
        objective('Tester la route SMTP vers le domaine Aurora et constater la sélection du relais principal.',
          L => evt(L, 'smtp-route', e => e.domain === domain && e.host === relay && e.code === 'NOERROR')),
        objective('Analyser M201 et retrouver un verdict DMARC réussi.', L => legit(L, 'M201'))
      ],
      hints: [
        'Dans Zones DNS, sélectionne la zone principale et repère les entrées MX. Un poids numérique plus faible est préféré par SMTP.',
        'Ajoute une ligne MX au même nom propriétaire. Dans Résolveur, compare Autorité et Résolveur récursif pour le type MX.',
        'Le cache contient déjà la réponse initiale. « Vider le cache local » ou une avance de 300 secondes permet de relire le jeu publié.',
        'Depuis le terminal, <code>swaks --to support@' + domain + ' --quit-after RCPT</code> teste l’enveloppe sans transmettre de corps. Dans Explorateur, ouvre M201 puis clique sur Analyser.',
        'Au terminal, <code>help nsupdate</code> donne le point d’entrée pour publier le MX. Utilise <code>rndc -s resolver.aurora.local flushname</code> avec le nom du domaine pour vider sa réponse en cache. Pour comparer autorité et cache, utilise <code>dig</code> avec puis sans serveur explicite.'
      ],
      solution: script(
        'dig ' + domain + ' MX +short',
        ...update(domain, 'add ' + domain + '. 300 MX 20 mx02.' + domain + '.'),
        'dig ' + ns + ' ' + domain + ' SOA +short',
        'dig ' + ns + ' ' + domain + ' MX +short',
        'dig ' + domain + ' MX +short',
        'rndc -s resolver.aurora.local flushname ' + domain,
        'dig ' + domain + ' MX +short',
        'getent hosts mx02.' + domain,
        'swaks --to support@' + domain + ' --quit-after RCPT',
        'postcat -q -eh M201'
      ),
      solutionSteps: [
        'Dans Zones DNS, crée pour aurora-sport.fr un MX de TTL 300, valeur 20 mx02.aurora-sport.fr.',
        'Dans Résolveur, interroge aurora-sport.fr en MX côté Autorité. Vide le cache local et répète côté Résolveur récursif.',
        'Ouvre adm-ql01 et lance swaks --to support@aurora-sport.fr --quit-after RCPT. Contrôle le nom annoncé après Trying et la réponse 250 au RCPT.',
        'Dans Explorateur, ouvre M201 et clique sur Analyser. L’onglet En-têtes distingue From, Return-Path et Received.'
      ],
      solve(L) {
        A.putRecord(L, domain, 'MX', '20 mx02.' + domain);
        terminal(L, ['dig @ns01.aurora.local ' + domain + ' MX +short', flush,
          'dig ' + domain + ' MX +short', 'swaks --to support@' + domain + ' --quit-after RCPT', 'postcat -q M201']);
      }
    }),
    lab(2, 'Autoriser la billetterie sans élargir le siège', 'Fondation', 18, {
      brief: `<p>Ondalis expédie les transactions de la billetterie depuis <code>198.51.100.40</code>. Cette source est documentée et déjà autorisée par le domaine prestataire <code>${supplier}</code>. Le flux du siège reste limité à <code>203.0.113.10</code>.</p>
      <p>Modifie la politique du sous-domaine <code>${bulk}</code> pour réutiliser celle du prestataire via <code>include</code>, puis termine-la par <code>-all</code>. Au siège, conserve exactement l’adresse autorisée et adopte <code>-all</code>. Le siège et la billetterie doivent évoluer indépendamment.</p>
      <p>Tu peux interroger et éditer le DNS depuis la console. Interroge le TXT du sous-domaine puis celui d’Ondalis avec <code>dig</code>. Compte le seul <code>include</code>, puis teste les deux adresses avec le <code>spfquery</code> de Mail::SPF. Termine par un aperçu SPF du message M102.</p>`,
      objectives: [
        objective('Publier un seul SPF pour la billetterie, avec include Ondalis et -all.',
          L => sole(L, bulk, parseSPF, authorizedBulk)),
        objective('Autoriser Ondalis sur la billetterie avec un seul terme DNS.',
          L => { const r = A.spf(A.clone(L), bulk, '198.51.100.40'); return r.status === 'pass' && r.lookups === 1; }),
        objective('Conserver l’IP du siège seule et durcir le défaut du siège.', L => sole(L, domain, parseSPF, enforceSPF)),
        objective('Observer un SPF fail pour 198.51.100.90 sur la billetterie.',
          L => evt(L, 'spf-check', e => e.domain === bulk && e.ip === '198.51.100.90' && e.status === 'fail')),
        objective('Analyser M102 et constater que son SPF utilise la billetterie et réussit.',
          L => L.analysis.M102?.auth.spf.status === 'pass' && L.analysis.M102.auth.spf.domain === bulk)
      ],
      hints: [
        'Pars de MAIL FROM dans M102. Le domaine à corriger n’est pas déduit du sujet ni du serveur qui reçoit le mail.',
        'Édite le TXT SPF existant. Ajouter un second TXT contenant v=spf1 entraîne permerror.',
        'Le mécanisme include correspond si l’évaluation de la politique incluse renvoie pass. Utilise ondalis.example et limite la portée au sous-domaine.',
        'Utilise <code>spfquery --scope mfrom --identity retours@' + bulk + ' --ip-address 198.51.100.90</code> après expiration ou purge du cache.',
        'Au terminal, relève la valeur exacte et le TTL avec <code>dig</code>. Dans <code>nsupdate</code>, prépare ensemble <code>update delete NOM TXT "ancien"</code> et <code>update add NOM TTL TXT "nouveau"</code>, puis valide avec <code>send</code>.'
      ],
      solution: script(
        'dig ' + ns + ' ' + bulk + ' TXT +short',
        'dig +short TXT ' + supplier,
        ...enableBulk,
        ...update(domain, ...replaceTXT(domain, 'v=spf1 ip4:203.0.113.10 ~all', enforceSPF)),
        flush,
        'dig +short TXT ' + bulk,
        'dig +short TXT ' + supplier,
        'dig +short TXT ' + domain,
        testSPF(bulk, '198.51.100.40'),
        testSPF(bulk, '198.51.100.90'),
        'postcat -q -eh M102'
      ),
      solutionSteps: [
        'Dans Zones DNS, choisis billetterie.aurora-sport.fr. Édite le TXT existant en v=spf1 include:ondalis.example -all.',
        'Dans la zone aurora-sport.fr, édite le TXT SPF en v=spf1 ip4:203.0.113.10 -all. Garde les autres TXT.',
        'Vide le cache du résolveur si un diagnostic a déjà mis les anciennes réponses en mémoire.',
        'Lance spfquery --scope mfrom --identity retours@billetterie.aurora-sport.fr --ip-address 198.51.100.90. Le verdict attendu est fail.',
        'Analyse M102 et relève le SPF pass associé au domaine d’enveloppe de la billetterie.'
      ],
      solve(L) {
        setSPF(L, bulk, authorizedBulk);
        setSPF(L, domain, enforceSPF);
        A.flush(L);
        terminal(L, [testSPF(bulk, '198.51.100.90'), 'postcat -q M102']);
      }
    }),
    lab(3, 'Publier le sélecteur DKIM de la billetterie', 'Intermédiaire', 18, {
      brief: `<p>La billetterie a basculé son signataire vers le sélecteur <code>2026</code>. Le nouveau TXT public manque. La chaîne <code>${A.key}</code> est une clé de laboratoire inerte associée au flux M102 dans le simulateur.</p>
      <p>Publie cette valeur au nom exact dérivé de <code>s=2026</code> et de <code>d=${bulk}</code>. Conserve le sélecteur 2025 du flux central et toutes les clés Ondalis. Démontrer les deux parcours avec M101 et M102 évite de masquer un incident de rotation par le seul test du nouveau sélecteur.</p>
      <p>Le flux billetterie a déjà son SPF. La réussite DMARC n’est donc pas une preuve suffisante ici. Vérifie chaque signature dans la section DKIM de l’analyseur.</p>`,
      setup(L) { setSPF(L, bulk, authorizedBulk); },
      objectives: [
        objective('Publier la nouvelle clé au nom 2026._domainkey.billetterie.aurora-sport.fr.',
          L => sole(L, selectorName, parseDKIM, A.key)),
        objective('Conserver la clé 2025 du flux central.', L => row(L, '2025._domainkey.' + domain, 'TXT', A.key)),
        objective('Observer le nouveau TXT sur l’autorité.', L => evt(L, 'dns-query', e => e.name === selectorName && e.type === 'TXT' && e.auth && e.answers === 1)),
        objective('Vérifier DKIM pass sur M102 avec le sélecteur 2026 et le domaine de billetterie.',
          L => L.analysis.M102?.auth.dkim.some(k => k.status === 'pass' && k.selector === '2026' && k.domain === bulk)),
        objective('Vérifier DKIM pass sur M101 avec le sélecteur 2025.',
          L => L.analysis.M101?.auth.dkim.some(k => k.status === 'pass' && k.selector === '2025' && k.domain === domain))
      ],
      hints: [
        'Dans la signature DKIM, le champ d= fournit le domaine signataire. Le champ s= fournit le sélecteur.',
        'Le nom DNS suit le motif <code>&lt;s&gt;._domainkey.&lt;d&gt;</code>. La zone billetterie est distincte de la zone principale dans cet atelier.',
        'Copie le TXT public inerte indiqué dans le brief. Ne modifie pas 2025._domainkey.aurora-sport.fr.',
        'Interroge le TXT depuis Résolveur en mode Autorité, puis, dans l’Explorateur, clique sur Analyser pour M102 et M101, après expiration du cache négatif éventuel.',
        'Au terminal, publie le TXT avec <code>nsupdate</code>, après lecture du fichier public créé par <code>opendkim-genkey</code>. Recharge la configuration avec <code>systemctl restart opendkim</code>, puis utilise <code>opendkim-testkey</code> pour vérifier la clé et <code>postcat -q -h</code> pour vérifier les signatures des deux messages.'
      ],
      solution: script(
        'postcat -q -h M102',
        'dig ' + selectorName + ' TXT +noall +answer +authority',
        ...configureDkim,
        ...publishKey,
        'dig ' + ns + ' ' + selectorName + ' TXT +short',
        flush,
        'opendkim-testkey -d ' + bulk + ' -s 2026 -k ' + dkimPath + '2026.private -vvv',
        'opendkim-testkey -d ' + domain + ' -s 2025 -vvv',
        'postcat -q -h M102',
        'postcat -q -h M101'
      ),
      solutionSteps: [
        'Dans Zones DNS, sélectionne billetterie.aurora-sport.fr. Ajoute le TXT 2026._domainkey.billetterie.aurora-sport.fr.',
        'Renseigne v=DKIM1; k=rsa; p=QUVST1JBLVNJTQ== et publie avec le TTL 300.',
        'Interroge ce nom en TXT côté Autorité. Vide le cache si une réponse négative a déjà été mémorisée.',
        'Analyse M102, puis M101. Contrôle le couple d=/s= et le verdict DKIM de chaque message.'
      ],
      solve(L) {
        setBulkKey(L);
        A.flush(L);
        terminal(L, ['dig @ns01.aurora.local ' + selectorName + ' TXT +short', 'postcat -q M102', 'postcat -q M101']);
      }
    }),
    lab(4, 'Mesurer DMARC avant la mise en quarantaine', 'Intermédiaire', 23, {
      brief: `<p>Karim accepte d’examiner l’opportunité de <code>p=quarantine</code> si le prestataire Rapports a reçu son autorisation DNS et si tu peux montrer pourquoi M103 échoue. Le compte du prestataire SPF est valide, mais le domaine visible appartient à Aurora. Vérifie aussi les deux flux attendus.</p>
      <p>Configure le collecteur <code>collecte@rapports.example</code>. Le domaine de réception doit autoriser <code>${domain}</code> à lui adresser les rapports. Génère ensuite l’agrégat de l’atelier en mode observation. L’échantillon M103 représente un flux historique à traiter avant tout rejet généralisé.</p>
      <p>Laisse finalement une politique <code>p=quarantine</code> sur le domaine principal, avec le même destinataire de rapport. Le passage à reject fait l’objet de la validation finale.</p>`,
      setup(L) { setSPF(L, bulk, authorizedBulk); setBulkKey(L); },
      objectives: [
        objective('Autoriser les rapports de la zone Aurora chez le collecteur externe.',
          L => row(L, authDestination, 'TXT', 'v=DMARC1')),
        objective('Charger un agrégat qui distingue le flux non aligné de M103 et un flux aligné.',
          L => L.observations.some(r => r.simulated && r.spfDomain === supplier && r.spf === 'fail' && r.dkim === 'fail' && r.spfResult === 'pass') &&
            L.observations.some(r => r.simulated && r.spf === 'pass' && r.count > 0)),
        objective('Analyser M103 et démontrer SPF et DKIM pass bruts mais DMARC fail.',
          L => L.analysis.M103?.auth.spf.status === 'pass' && L.analysis.M103.auth.dkim.some(k => k.status === 'pass') &&
            L.analysis.M103.auth.dmarc.status === 'fail'),
        objective('Vérifier l’alignement de la billetterie sur le message M102.', L => legit(L, 'M102')),
        objective('Publier p=quarantine et conserver le collecteur externe dans rua.', L => policy(L, 'quarantine'))
      ],
      hints: [
        'Repère le domaine visible de M103 et compare-le avec smtp.mailfrom et header.d. Un verdict SPF pass peut rester non aligné.',
        'Édite _dmarc.aurora-sport.fr. Commence en p=none et remplace rua par le collecteur Rapports demandé.',
        'Dans rapports.example, le nom d’autorisation commence par le domaine de politique et contient ._report._dmarc.',
        'Dans Rapports DMARC, génère la journée et ouvre le détail de la source Ondalis. Ensuite édite la même politique en p=quarantine.',
        'Au terminal, ajoute le TXT de délégation avec <code>nsupdate</code> et remplace la politique dans une transaction distincte sur la zone Aurora. <code>mailctl aggregate</code> simule la journée de trafic et la réception du rapport. Lis le XML avec <code>unzip -p</code>.'
      ],
      solution: script(
        'dig +short TXT ' + policyName,
        'postcat -q -eh M103',
        ...authorizeReports,
        ...replacePolicy(initialPolicy, dmarcPolicy('none')),
        flush,
        'dig +short TXT ' + authDestination,
        'mailctl aggregate',
        'unzip -p /var/spool/dmarc/aggregate.zip aggregate.xml | grep -E "source_ip|count|policy_evaluated|disposition|spf|dkim|header_from|result"',
        'postcat -q -h M102',
        ...replacePolicy(dmarcPolicy('none'), dmarcPolicy('quarantine')),
        flush,
        'dig +short TXT ' + policyName
      ),
      solutionSteps: [
        'Dans rapports.example, publie aurora-sport.fr._report._dmarc.rapports.example en TXT avec v=DMARC1.',
        'Dans aurora-sport.fr, édite _dmarc.aurora-sport.fr avec v=DMARC1; p=none; rua=mailto:collecte@rapports.example.',
        'Vide le cache si nécessaire. Dans Rapports DMARC, génère les données de la journée.',
        'Analyse M103 et M102. Compare les résultats bruts avec les colonnes SPF et DKIM alignés.',
        'Remplace p=none par p=quarantine en préservant rua. Cette modification n’efface pas les agrégats déjà observés.'
      ],
      solve(L) {
        setReports(L);
        setPolicy(L, 'none');
        A.flush(L);
        A.generateTraffic(L);
        A.inspect(L, 'M103');
        A.inspect(L, 'M102');
        setPolicy(L, 'quarantine');
        A.flush(L);
      }
    }),
    lab(5, 'Autoriser un relais ARC et durcir la protection', 'Intermédiaire', 21, {
      brief: `<p>Le relais <code>transit.example</code> est géré et audité par Aurora. M202 est un compte rendu acheminé par ce relais. Sa liste de diffusion a changé l’objet et le corps du message. Le DMARC du message arrivé échoue, mais le scelleur a enregistré un succès avant modification.</p>
      <p>Confirme l’échec sur M202, ajoute uniquement <code>transit.example</code> aux scelleurs approuvés et relance l’analyse. Le verdict DMARC local doit rester visible. En parallèle, active l’isolation des pièces jointes et la réécriture des URLs, puis traite M303. Ce message provient d’un domaine authentifié et contient un échantillon de formation inerte associé à un verdict de sandbox dangereux.</p>
      <p>Termine avec un M202 distribué selon la dérogation locale et un M303 réellement retenu. La bascule de protection ne vaut pas sans vérification de ces deux chemins.</p>`,
      setup(L) { setPolicy(L, 'quarantine'); setReports(L); defer(L, 'M202', 'M303'); },
      objectives: [
        objective('Limiter la liste de confiance ARC à transit.example.', L => L.arcTrust.length === 1 && L.arcTrust[0] === 'transit.example'),
        objective('Observer DMARC fail et une dérogation ARC sur M202.', L => L.analysis.M202?.auth.dmarc.status === 'fail' &&
          L.analysis.M202.auth.arc.override),
        objective('Distribuer M202 malgré la politique de quarantaine DMARC, grâce à la dérogation locale.',
          L => msg(L, 'M202').status === 'delivered' && L.analysis.M202?.auth.arc.override),
        objective('Activer la sandbox et la réécriture locale des URLs.', L => L.settings.sandbox && L.settings.rewrite),
        objective('Retenir M303 en quarantaine avec un signal sandbox et une URL réécrite.',
          L => msg(L, 'M303').status === 'quarantined' && L.analysis.M303?.filter.rewritten.length === 1 &&
            L.analysis.M303.filter.signals.some(s => s.label.includes('sandbox')))
      ],
      hints: [
        'Dans Explorateur, ouvre M202 et analyse-le. La signature DKIM du message actuel échoue à cause des modifications de la liste.',
        'Dans Stratégies de menace, ajoute transit.example aux Scelleurs ARC approuvés. Une chaîne pass sans scelleur approuvé ne suffit pas.',
        'Active Pièces jointes fiables et Liens fiables dans Stratégies de menace, puis clique sur Enregistrer. Dans Suivi des messages, Traiter applique la décision aux messages en attente.',
        'M202 doit être remis. M303 doit rester visible dans Quarantaine, même si son domaine et sa signature sont authentiques.',
        'Au terminal, connecte-toi au tenant avec <code>Connect-ExchangeOnline</code>. Le tenant de l’atelier possède déjà les politiques Aurora assignées aux destinataires. Modifie-les avec <code>Set-SafeAttachmentPolicy</code> et <code>Set-SafeLinksPolicy</code>. <code>postqueue -i</code> relance une livraison différée par identifiant de file.'
      ],
      solution: script(
        'postcat -q -h M202',
        'Connect-ExchangeOnline',
        'Set-ArcConfig -Identity Default -ArcTrustedSealers transit.example',
        'Set-SafeAttachmentPolicy -Identity Aurora -Enable $true -Action Block',
        'Set-SafeLinksPolicy -Identity Aurora -EnableSafeLinksForEmail $true -DisableUrlRewrite $false',
        'postqueue -i M202',
        'postqueue -i M303',
        'Get-QuarantineMessage -RecipientAddress daf@' + domain,
        'grep -E "M202|M303" /var/log/mail.log'
      ),
      solutionSteps: [
        'Dans Explorateur, ouvre M202, clique sur Analyser et note les identités ainsi que l’échec DMARC.',
        'Dans Stratégies de menace, ajoute transit.example aux Scelleurs ARC approuvés. Active isolation des pièces jointes et réécriture des URLs.',
        'Dans Suivi des messages, clique sur Traiter pour M202 puis M303. Ouvre l’analyse du premier et vérifie la dérogation ARC.',
        'Dans Quarantaine, retrouve M303 (raison Programme malveillant), ouvre-le dans l’Explorateur et confirme le signal sandbox ainsi que l’URL réécrite.'
      ],
      solve(L) {
        A.inspect(L, 'M202');
        A.setTrust(L, 'transit.example', true);
        A.setSetting(L, 'sandbox', true);
        A.setSetting(L, 'rewrite', true);
        A.processMessage(L, 'M202');
        A.processMessage(L, 'M303');
      }
    }),
    lab(6, 'Appliquer le transport TLS et diagnostiquer DANE', 'Avancé', 27, {
      brief: `<p>Sofiane a vérifié le certificat de <code>${relay}</code>. Le second relais est uniquement une cible de diagnostic pour le moment. Publie MTA-STS en mode <code>enforce</code> pour le premier relais, avec <code>max_age: 86400</code>, et publie le TXT de découverte d’identifiant <code>aurora-20261214</code>. Active la réception de rapports TLS sur <code>tlsrpt@${domain}</code>.</p>
      <p>Interroge ensuite le premier relais avec le test TLS. Un test du second relais doit mettre en évidence un écart de politique. Le deuxième volet concerne <code>${depotMX}</code>. Son certificat ne remonte pas à une autorité de confiance WebPKI dans le laboratoire. Publie le TLSA DANE-EE/SPKI/SHA-256 approuvé <code>${tlsaValue}</code> à <code>${tlsaName}</code> et marque la zone depot.example comme validée dans la vue DNSSEC.</p>
      <p>Répète le test du dépôt. Consigne que le transport DANE est autorisé avec cette association, même si la validation WebPKI reste en échec.</p>`,
      objectives: [
        objective('Publier le TXT de découverte STSv1 et la politique HTTPS enforce pour le relais principal.',
          L => row(L, stsName, 'TXT', stsValue) && L.sts[domain]?.mode === 'enforce' &&
            L.sts[domain].https && L.sts[domain].mx.length === 1 && L.sts[domain].mx[0] === relay &&
            L.sts[domain].maxAge === 86400),
        objective('Publier la destination TLS-RPT du domaine principal.', L => row(L, tlsReport, 'TXT', tlsValue)),
        objective('Observer TLS conforme côté relais principal et transport refusé côté second relais.',
          L => L.probes.some(p => p.recipient === domain && p.host === relay && p.mode === 'enforce' && p.trusted && !p.blocked) &&
            L.probes.some(p => p.recipient === domain && p.host === 'mx02.' + domain && p.mode === 'enforce' && p.blocked)),
        objective('Publier le TLSA approuvé dans une zone DNSSEC validée.',
          L => row(L, tlsaName, 'TLSA', tlsaValue) && L.zones[depot].dnssec === 'secure'),
        objective('Confirmer par un test une connexion DANE valide de bout en bout vers le dépôt.',
          L => L.probes.some(p => p.host === depotMX && p.dane && p.starttls && !p.failure && !p.blocked))
      ],
      hints: [
        'MTA-STS nécessite un TXT court sous _mta-sts et un fichier HTTPS distinct. L’activation d’un seul des deux ne suffit pas.',
        'Dans Transport TLS, édite la politique du domaine principal et publie la destination TLS-RPT. Vérifie que le TXT utilise v=TLSRPTv1.',
        'Le nom du TLSA est attaché au relais SMTP et au port. Il contient _25._tcp suivi de mx.depot.example.',
        'Passe la zone depot.example à l’état DNSSEC Validé, purge le cache récursif si nécessaire, et lance le test pour le domaine depot.example avec son propre MX.',
        'Au terminal, écris la politique dans <code>/var/www/mta-sts.aurora-sport.fr/.well-known/mta-sts.txt</code> et publie les enregistrements avec <code>nsupdate</code>. Vérifie STARTTLS avec OpenSSL, puis la décision de l’expéditeur simulé avec <code>mailctl probe DOMAINE MX</code>. <code>mailctl dnssec</code> règle le scénario de validation de la zone fictive.'
      ],
      solution: script(
        'dig ' + domain + ' MX +short',
        "postconf -e 'smtpd_tls_security_level = may'",
        'postconf -n',
        'postfix check',
        'postfix reload',
        ...publishSts,
        flush,
        'dig ' + ns + ' ' + stsName + ' TXT +short',
        'curl -fsS ' + stsURL,
        'dig +short TXT ' + tlsReport,
        tls(relay) + ' -verify_hostname ' + relay + ' -brief',
        'mailctl probe ' + domain + ' ' + relay,
        'mailctl probe ' + domain + ' mx02.' + domain,
        tls(depotMX) + ' -showcerts < /dev/null > /tmp/depot-cert.txt',
        'openssl x509 -pubkey -noout < /tmp/depot-cert.txt | openssl pkey -pubin -outform DER | openssl dgst -sha256',
        ...update(depot, 'add ' + tlsaName + '. 300 TLSA ' + tlsaValue),
        'mailctl dnssec ' + depot + ' secure',
        flush,
        'dig TLSA ' + tlsaName + ' +dnssec',
        'mailctl probe ' + depot + ' ' + depotMX
      ),
      solutionSteps: [
        'Dans la zone aurora-sport.fr, publie _mta-sts.aurora-sport.fr en TXT avec v=STSv1; id=aurora-20261214.',
        'Dans Transport TLS, édite la politique HTTPS. Choisis enforce, ajoute uniquement mx01.aurora-sport.fr, fixe max_age à 86400 et coche le service HTTPS valide.',
        'Ajoute la destination TLS-RPT tlsrpt@aurora-sport.fr. Exécute un test de chaque relais du domaine principal et compare les décisions.',
        'Dans la zone depot.example, publie le TLSA donné dans le brief à _25._tcp.mx.depot.example. Dans DNSSEC, choisis Validé.',
        'Si le dépôt a déjà été testé, vide le cache DNS local. Dans Transport TLS, choisis depot.example et mx.depot.example, puis constate DANE sans écart.'
      ],
      solve(L) {
        setSts(L);
        A.probe(L, domain, relay);
        A.probe(L, domain, 'mx02.' + domain);
        A.putRecord(L, tlsaName, 'TLSA', tlsaValue);
        A.setDnssec(L, depot, 'secure');
        A.flush(L);
        A.probe(L, depot, depotMX);
      }
    }),
    lab(7, 'Contenir la campagne RIB', 'Avancé', 25, {
      brief: `<p>Léa a reçu un signalement de la DAF. La campagne <code>rib-decembre</code> utilise le domaine proche <code>${near}</code>. Le message M301 est visible dans une boîte et M302 attend dans la file différée de Postfix. Le flux M201 d’Ondalis reste légitime.</p>
      <p>Enregistre le signalement pour demande de paiement et analyse M301. Une authentification du domaine proche peut parfaitement réussir. Consigne ce fait, mets M302 en quarantaine par une règle ciblée et retire M301 de la boîte avec une justification. Conserve une trace et vérifie que M201 est distribué sous la même politique.</p>
      <p>La demande de paiement est un libellé de dossier simulé. Le geste métier à recommander est une confirmation par coordonnées préexistantes, à partir de la fiche fournisseur officielle. Le scénario ne transmet aucune donnée à des systèmes réels.</p>`,
      setup(L) { defer(L, 'M302', 'M201'); },
      objectives: [
        objective('Enregistrer un signalement paiement lié au message M301.', L => L.tickets.some(t => t.id === 'M301' && t.reason === 'paiement')),
        objective('Constater un DMARC pass pour le domaine proche à partir du message M301.',
          L => L.analysis.M301?.auth.dmarc.status === 'pass' && L.analysis.M301.auth.dmarc.author === near),
        objective('Activer à la priorité 10 une règle de quarantaine limitée au domaine From aurora-sports.example.', L => defenseRule(L)),
        objective('Purger M301 déjà distribué, avec une trace de disposition et une justification.',
          L => msg(L, 'M301').status === 'purged' && evt(L, 'disposition', e => e.id === 'M301' && e.state === 'purged' && e.reason.length >= 8)),
        objective('Retenir M302 grâce à cette règle tout en distribuant M201.',
          L => msg(L, 'M302').status === 'quarantined' && !!L.analysis.M302?.filter.rule && msg(L, 'M201').status === 'delivered')
      ],
      hints: [
        'Retrouve M301 dans Suivi des messages et ouvre-le dans l’Explorateur. Un vrai domaine voisin est capable de publier sa propre politique et ses clés.',
        'Dans l’Explorateur, clique sur Signaler pour M301 et choisis Demande de paiement. L’onglet Signalés par l’utilisateur de Soumissions relie le signalement au message.',
        'Dans Règles, Ajouter une règle : condition « Le domaine de l’expéditeur (From) est », action « Remettre le message à la quarantaine hébergée », priorité 10.',
        'Traite M302 et M201 depuis Suivi des messages, puis ouvre M301 dans l’Explorateur pour le purger en justifiant la campagne et la portée.',
        'Au terminal, <code>postsuper -h</code> suspend M302 pendant la configuration. Crée la règle avec <code>New-TransportRule</code> et cible le domaine From exact avec un motif ancré. Dans Purview, vérifie le périmètre et le résultat de la recherche avant le <code>SoftDelete</code>.'
      ],
      solution: script(
        'postqueue -p',
        'postsuper -h M302',
        inspectMailbox,
        'postcat -q -eh M302',
        ...contain.slice(0, 3),
        'postsuper -H M302',
        ...contain.slice(3),
        'grep -E "M301|M302|M201" /var/log/mail.log'
      ),
      solutionSteps: [
        'Analyse M301. Relève son From, le verdict DMARC et l’indication de domaine proche.',
        'Signale M301 avec le motif Demande de paiement. Le signalement conserve le lien avec l’ID de message.',
        'Dans Règles, crée à la priorité 10 une règle active : Le domaine de l’expéditeur (From) est aurora-sports.example, action Remettre le message à la quarantaine hébergée.',
        'Traite M302 puis M201. Le premier doit être retenu et le second livré.',
        'Purge M301 avec une justification du type « Retrait ciblé de la campagne rib-decembre après confirmation ». Vérifie le journal.'
      ],
      solve(L) {
        A.inspect(L, 'M301');
        A.reportUser(L, 'M301', 'paiement');
        quarantineRule(L);
        A.processMessage(L, 'M302');
        A.processMessage(L, 'M201');
        A.setStatus(L, 'M301', 'purged', 'Retrait ciblé de la campagne rib-decembre après confirmation.');
      }
    }),
    lab(8, 'Finale · Réouverture sous contrôle', 'Avancé', 38, {
      brief: `<p>Le soir d’un match à guichets fermés, la DSI suspend la réouverture des notifications : le prestataire de sondage n’est plus utilisé, la billetterie ne signe plus correctement, et la campagne RIB circule. Karim n’accepte <code>p=reject</code> qu’après une preuve pour les flux autorisés et un contrôle de la file entrante.</p>
      <p>Certifie les flux M101 et M102. Sur la billetterie, publie un SPF <code>${authorizedBulk}</code> et la clé publique inerte du sélecteur 2026 <code>${A.key}</code>. Mets le domaine central en <code>p=reject</code> avec l’adresse <code>collecte@rapports.example</code> correctement autorisée. Génère la journée et confirme que M103, l’ancien flux, ne survit pas à la politique.</p>
      <p>Publie MTA-STS pour le seul MX principal avec le TXT <code>${stsValue}</code>, une politique HTTPS enforce et <code>max_age=86400</code>. Publie TLS-RPT et teste le flux principal. En parallèle, traite la campagne RIB par une règle ciblée et purge M301, puis confirme que M201 atteint le service desk.</p>`,
      setup(L) { defer(L, 'M302', 'M201'); },
      objectives: [
        objective('Rétablir SPF et DKIM billetterie et vérifier les succès DMARC M101 et M102.',
          L => sole(L, bulk, parseSPF, authorizedBulk) && row(L, selectorName, 'TXT', A.key) &&
            legit(L, 'M101') && legit(L, 'M102') && L.analysis.M102.auth.dkim.some(k => k.status === 'pass')),
        objective('Publier p=reject, autoriser le collecteur et générer un rapport pour la période.',
          L => policy(L, 'reject') && row(L, authDestination, 'TXT', 'v=DMARC1') &&
            L.observations.some(r => r.simulated && r.domain === domain)),
        objective('Appliquer le rejet à l’ancien flux M103 qui échoue à l’alignement.',
          L => msg(L, 'M103').status === 'rejected' && L.analysis.M103?.auth.dmarc.status === 'fail'),
        objective('Publier MTA-STS enforce et TLS-RPT et vérifier le transport TLS sur le relais principal.',
          L => row(L, stsName, 'TXT', stsValue) && row(L, tlsReport, 'TXT', tlsValue) &&
            L.sts[domain]?.mode === 'enforce' && L.sts[domain].maxAge === 86400 && L.sts[domain].mx.length === 1 &&
            L.sts[domain].mx[0] === relay && L.probes.some(p => p.host === relay && p.mode === 'enforce' && p.trusted && !p.blocked)),
        objective('Quarantainer le prochain exemplaire RIB à l’aide de la règle ciblée et purger le premier.',
          L => defenseRule(L) && msg(L, 'M302').status === 'quarantined' && msg(L, 'M301').status === 'purged'),
        objective('Préserver la livraison d’Ondalis et conserver le signalement DAF.',
          L => msg(L, 'M201').status === 'delivered' && L.tickets.some(t => t.id === 'M301' && t.reason === 'paiement'))
      ],
      hints: [
        'Distingue les trois chantiers. Les TXT d’identité sont dans les zones Aurora et Rapports. Les politiques de transport sont dans Transport TLS. Le confinement s’applique à la file et aux boîtes.',
        'Valide d’abord M101 et M102. Vérifie les deux résultats DKIM et l’alignement. Un pass SPF peut cacher une signature absente.',
        'La déclaration rua externe dépend d’un TXT chez le domaine récepteur. Purge le cache local après publication si les diagnostics ont déjà lu les anciens enregistrements.',
        'Traite les messages seulement après avoir contrôlé les nouvelles politiques. Pour M103 vérifie rejected, pour M302 quarantined et pour M201 delivered.',
        'Au terminal, combine <code>nsupdate</code>, <code>curl</code> et les cmdlets Exchange Online et Purview. Le journal Postfix permet de suivre le sort des messages rejoués dans l’atelier.'
      ],
      solution: script(
        ...enableBulk,
        ...publishKey,
        flush,
        'postcat -q -h M101',
        'postcat -q -h M102',
        ...authorizeReports,
        ...replacePolicy(initialPolicy, dmarcPolicy('reject')),
        flush,
        'mailctl aggregate',
        'unzip -p /var/spool/dmarc/aggregate.zip aggregate.xml | grep -E "policy_evaluated|disposition"',
        'mailctl replay M103',
        ...publishSts,
        flush,
        'curl -fsS ' + stsURL,
        tls(relay) + ' -verify_hostname ' + relay + ' -brief',
        'mailctl probe ' + domain + ' ' + relay,
        inspectMailbox,
        ...contain,
        'grep -E "M103|M301|M302|M201" /var/log/mail.log'
      ),
      solutionSteps: [
        'Rétablis le TXT SPF du domaine billetterie et publie le TXT DKIM 2026._domainkey.billetterie.aurora-sport.fr selon le brief.',
        'Valide M101 et M102 après purge du cache, puis autorise le collecteur par le TXT aurora-sport.fr._report._dmarc.rapports.example.',
        'Édite _dmarc.aurora-sport.fr en v=DMARC1; p=reject; rua=mailto:collecte@rapports.example. Vide à nouveau le cache, génère la journée et traite M103.',
        'Publie les TXT _mta-sts et _smtp._tls. Publie la politique HTTPS enforce, limite-la au relais principal et vérifie un test de ce relais.',
        'Signale M301 avec le motif paiement. Ajoute une règle de flux de courrier active de priorité 10 : domaine de l’expéditeur aurora-sports.example, action Remettre le message à la quarantaine hébergée.',
        'Traite M302 et M201, puis purge M301 avec une justification ciblée. Vérifie les trois dispositions et le lien du signalement.'
      ],
      solve(L) {
        setSPF(L, bulk, authorizedBulk);
        setBulkKey(L);
        A.flush(L);
        A.inspect(L, 'M101');
        A.inspect(L, 'M102');
        setReports(L);
        setPolicy(L, 'reject');
        A.flush(L);
        A.generateTraffic(L);
        A.processMessage(L, 'M103');
        setSts(L);
        A.probe(L, domain, relay);
        A.reportUser(L, 'M301', 'paiement');
        quarantineRule(L);
        A.processMessage(L, 'M302');
        A.processMessage(L, 'M201');
        A.setStatus(L, 'M301', 'purged', 'Purge de la campagne rib-decembre validée par la DAF.');
      }
    })
  ];
})(typeof window !== 'undefined' ? window : globalThis);
