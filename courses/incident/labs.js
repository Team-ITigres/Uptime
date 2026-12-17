(function (G) {
'use strict';
const IR = G.IRX;
const objective = (t, c) => ({t, c});
const recorded = (L, id) => Object.hasOwn(L.records, id);
const locked = (L, host) => {
 const pieces = L.pieces.filter(p => p.host === host);
 return pieces.length === 2 && pieces.every(p => p.locked && p.holder === 'Coffre RSSI' &&
  p.checked != null && p.chain.some(m => m.to === p.holder && m.hash === p.hash) &&
  IR.sha256(p.raw) === p.hash);
};
const beforeLimit = (L, id) => {
 const record = L.sent[id];
 return !!record && record.deadline != null && record.at <= record.deadline;
};
const attr = (L, host, k) => L.assets[host].test[k] === true;
const q = s => "'" + s.replace(/'/g, "'\"'\"'") + "'";
const decision = id => {
 const r = IR.rules[id];
 return 'ir decide ' + id + ' ' + [r.decision, r.checks.target, r.checks.control].map(q).join(' ');
};
const windowsReview = [
 'Get-Process -Name vente',
 'Get-CimInstance Win32_Process',
 'Get-NetTCPConnection -State Established',
 "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624,4625} | Format-List",
 "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4688}",
 "Get-WinEvent -FilterHashtable @{LogName='System'; Id=7045}",
 'Get-ScheduledTask',
 'Get-LocalUser',
];
const linuxReview = [
 'date -u',
 'journalctl -u nginx.service --utc --no-pager -n 10',
 'journalctl -u billetterie.service --utc --no-pager -n 10',
];
const firewall = [
 'New-NetFirewallRule -DisplayName IR-T42-Sortie -Direction Outbound -Action Block -RemoteAddress 10.20.30.0/24',
 'New-NetFirewallRule -DisplayName IR-T42-Entree -Direction Inbound -Action Block -RemoteAddress 10.20.30.0/24',
 'Get-NetFirewallRule -DisplayName IR-T42-Sortie,IR-T42-Entree',
 'Get-NetTCPConnection -State Established',
];
const linuxCollection = [
 'date -u',
 'ps auxf > /ir/processes.txt',
 'ss -tpn > /ir/sockets.txt',
 'last -F > /ir/sessions.txt',
 'tar -cf /ir/volatile.tar /ir/processes.txt /ir/sockets.txt /ir/sessions.txt',
 'tar -tf /ir/volatile.tar',
 "journalctl -u billetterie.service --since '2026-12-08 08:05:00 UTC' --until '2026-12-08 08:10:00 UTC' -o export --no-pager > /ir/app.journal-export",
 "journalctl -u nginx.service --since '2026-12-08 08:05:00 UTC' --until '2026-12-08 08:10:00 UTC' -o export --no-pager > /ir/proxy.journal-export",
 'tar -cf /ir/logs.tar /ir/app.journal-export /ir/proxy.journal-export',
 'tar -tf /ir/logs.tar',
 'sha256sum /ir/volatile.tar /ir/logs.tar',
 'cp /ir/volatile.tar /evidence/volatile.tar',
 'cp /ir/logs.tar /evidence/logs.tar',
 'sha256sum /evidence/volatile.tar /evidence/logs.tar',
 "curl -sS -H @/root/.iris.hdr -F file_content=@/evidence/volatile.tar -F file_is_evidence=y 'https://iris.aurora.local/datastore/file/add/1?cid=17'",
 "curl -sS -H @/root/.iris.hdr -F file_content=@/evidence/logs.tar -F file_is_evidence=y 'https://iris.aurora.local/datastore/file/add/1?cid=17'",
];
const windowsCollection = String.raw`Get-CimInstance Win32_Process | Export-Csv C:\IR\processes.csv -NoTypeInformation
Get-NetTCPConnection | Export-Csv C:\IR\sockets.csv -NoTypeInformation
tar.exe -cf C:\IR\volatile.tar C:\IR\processes.csv C:\IR\sockets.csv
tar.exe -tf C:\IR\volatile.tar
wevtutil epl Security C:\IR\Security.evtx
wevtutil epl System C:\IR\System.evtx
tar.exe -cf C:\IR\logs.tar C:\IR\Security.evtx C:\IR\System.evtx
tar.exe -tf C:\IR\logs.tar
Get-FileHash -Path C:\IR\volatile.tar -Algorithm SHA256
Get-FileHash -Path C:\IR\logs.tar -Algorithm SHA256
Copy-Item -Path C:\IR\volatile.tar -Destination E:\Evidence\volatile.tar
Copy-Item -Path C:\IR\logs.tar -Destination E:\Evidence\logs.tar
Get-FileHash -Path E:\Evidence\volatile.tar -Algorithm SHA256
Get-FileHash -Path E:\Evidence\logs.tar -Algorithm SHA256
curl.exe -sS -H @C:\ProgramData\IR\iris.hdr -F file_content=@E:\Evidence\volatile.tar -F file_is_evidence=y "https://iris.aurora.local/datastore/file/add/1?cid=17"
curl.exe -sS -H @C:\ProgramData\IR\iris.hdr -F file_content=@E:\Evidence\logs.tar -F file_is_evidence=y "https://iris.aurora.local/datastore/file/add/1?cid=17"`.split('\n');
const terminal = {
 2: {
  poste01: windowsReview,
  web01: linuxReview,
  mon01: ['journalctl -u metrologie.service --utc --no-pager -n 10'],
  'adm-ql01': IR.scenarios[1].steps.map(decision),
 },
 4: {
  'adm-ql01': [decision('warrant')],
  web01: linuxCollection,
 },
 5: {
  poste01: [...windowsReview.slice(0, 3), ...firewall],
  'adm-id01': [
   'Get-ADUser -Identity svc-export -Properties PasswordLastSet',
   'Disable-ADAccount -Identity svc-export',
   'Get-ADUser -Identity svc-export -Properties PasswordLastSet',
   'Connect-MgGraph -Scopes User.RevokeSessions.All -NoWelcome',
   'Revoke-MgUserSignInSession -UserId svc-export@aurora-sport.fr',
  ],
  web01: [
   'ss -tpn',
   'iptables -I OUTPUT -d 192.0.2.44/32 -p tcp --dport 443 -j DROP',
   'iptables -S OUTPUT',
   'usermod -L svc-export',
   'passwd -S svc-export',
   'curl -i -X DELETE https://billetterie.test/admin/sessions/svc-export',
   'curl -i -X POST https://billetterie.test/recette/exports/T42-TEST',
   'curl -i -X POST https://billetterie.test/recette/billets/B17-TEST',
   'ss -ltnp',
  ],
 },
 7: {
  'adm-id01': [
   decision('root'),
   'Get-ADUser -Identity svc-export -Properties PasswordLastSet',
   'Set-ADAccountPassword -Identity svc-export -Reset -NewPassword (Get-Secret -Name IR-SvcExportNext)',
   'Get-ADUser -Identity svc-export -Properties PasswordLastSet',
   ...['image', 'restore'].map(decision),
  ],
  web01: [
   'curl -i -X POST https://billetterie.test/recette/billets/B17-TEST',
   'curl -i -X POST https://billetterie.test/recette/billets/B17-TEST',
   'journalctl -u billetterie.service --utc --no-pager -n 3',
  ],
  'adm-ql01': [decision('release')],
 },
 8: {
  poste01: [
   decision('reopen'), ...firewall,
   ...windowsReview.slice(3), ...windowsCollection,
   ...['clearance', 'final', 'retro'].map(decision),
  ],
 },
};
function lab(n, level, mins, route, brief, objectives, hints, rationale) {
 const scenario = IR.scenarios[n - 1];
 const extra = n === 3 ? {
  after: L => {
   const t = L.tasks.find(a => a.owner === 'Karim' && a.text.includes('flux résiduels'));
   if (t.closed == null) IR.finish(L, t.id, 'Flux résiduels relevés, file stable lors du contrôle de relève.');
  },
 } : null;
 const solutionSteps = scenario.steps.map((id, i) => {
  const r = IR.rules[id];
  return '<strong>' + r.title + '</strong> — sélectionne « ' + r.decision + ' », puis « ' +
   r.checks.target + ' » et « ' + r.checks.control + ' ». ' + rationale[i];
 });
 if (extra) solutionSteps.push('<strong>Actions</strong> — ouvre A1 et consigne le résultat du contrôle des flux et de la file.');
 return {
  id: 'incident-' + n, n, title: scenario.name, level, mins,
  brief: '<p>' + scenario.brief + '</p>' + brief,
  routers: Object.fromEntries([...new Set(['adm-ql01', ...Object.keys(terminal[n] || {})])].map(host => [host, {}])),
  consoles: ['cell'], firstWindow: 'c:cell',
  start: {cell: route}, objectives, hints, solutionSteps,
  ...(terminal[n] ? {
   solOrder: Object.keys(terminal[n]),
   solution: Object.fromEntries(Object.entries(terminal[n]).map(([host, commands]) => [host, commands.join('\n')])),
  } : {}),
  solve(L, api) {
   for (const id of scenario.steps) if (!recorded(L, id)) {
    const d = api.deadlines(L).find(x => x.id === id);
    const late = d?.due != null && L.now > d.due;
    api.execute(L, id, late ? 'L’horloge de l’exercice a franchi la limite avant le dépôt. Transmission effectuée dès reprise du dossier.' : '');
   }
   extra?.after(L);
  }
 };
}
G.LABS = [
 lab(1, 'Fondation', 18, 'guide',
  `<p><b>Remise attendue.</b> Une garde capable de fonctionner quand l’identité de production est indisponible. Le plan de continuité prévoit une vente sensible et un effectif réduit. Tu disposes d’une référence institutionnelle vérifiée hors de la messagerie et d’un contrat fictif qui impose un intervenant agréé pour les frais couverts.</p>
  <p>Travaille dans <b>Procédures</b> puis <b>Décisions</b>. Pour chaque arbitrage, compare la source, le fait disponible et le contrôle prévu. Réserve ton premier exercice à la perte de SSO. Karim veut mesurer le premier point fiable, c’est-à-dire la première situation partagée avec un responsable identifié et un prochain rendez-vous, plutôt que l’heure du premier clic.</p>
  <p><b>Critère de garde.</b> Un canal indépendant rétablit la coordination seulement si les personnes autorisées peuvent effectivement s’y retrouver. Vérifie également les conditions d’engagement avant d’exposer des traces à un prestataire. L’entraînement s’effectue sur un dossier simulé et les références restent locales.</p>`,
  [
   objective('Léa reprend la garde par rappel téléphonique après dix minutes.', L => L.readiness?.roster?.backup === 'Léa' && L.readiness.roster.delay === 10 && L.readiness.roster.channel === 'Rappel téléphonique'),
   objective('Le canal de repli utilise une identité indépendante et un rappel individuel.', L => L.readiness?.channel?.identity === 'Identité indépendante' && L.readiness.channel.verification === 'Rappel individuel'),
   objective('La délégation cible le lot d’export et fixe une revue à quinze minutes.', L => L.readiness?.mandate?.service === 'Lot d’export' && L.readiness.mandate.review === 15),
   objective('Le contact CERT-FR est vérifié et la remise utilise le canal convenu.', L => L.readiness?.cert?.reference === 'cert.cyber.gouv.fr/contact/' && L.readiness.cert.transfer === 'Canal convenu'),
   objective('La police est appliquée avec intervenant agréé et accord préalable aux frais.', L => L.readiness?.policy?.responder === 'Prestataire agréé' && L.readiness.policy.approval === 'Accord avant frais'),
   objective('L’exercice de perte du SSO mesure le délai du premier point fiable.', L => L.readiness?.exercise?.injection === 'Perte du SSO' && L.readiness.exercise.metric === 'Délai du premier point')
  ],
  [
   'Lis la source « Annuaire de garde ». Une escalade exige une personne et un délai après lequel le suppléant sait qu’il doit prendre la main.',
   'Teste chaque choix avec la même hypothèse : si Entra est indisponible et si Karim ne répond pas, qui a encore la capacité de suspendre l’export ?',
   'Utilise la fiche institutionnelle vérifiée pour le CERT-FR. Pour l’assureur, repère quand l’accord doit être obtenu et qui peut intervenir.',
   'Dans Exercice, compare le délai du premier point à la référence de vingt-sept minutes. La perte du SSO est l’injection prévue.'
  ],
  [
   'Le suppléant confirme la prise de garde. Mesure la durée depuis le premier appel pour disposer d’un seuil interprétable.',
   'Une identité indépendante préserve la coordination si le tenant ordinaire tombe. Le rappel ferme la boucle avec chaque participant.',
   'Une mesure limitée au lot évite de suspendre les entrées au stade. La revue force une décision explicite si le coût métier change.',
   'Vérifie le domaine officiel depuis une source de confiance. Demande le canal de transfert avant de remettre des journaux sensibles.',
   'Le contrat de l’exercice exige un accord avant engagement. Conserve sa référence et son périmètre, y compris les frais d’investigation.',
   'Rejoue le même scénario après correction pour mesurer un progrès sur la coordination et les accès de secours.'
  ]),
 lab(2, 'Fondation', 20, 'temps',
  `<p><b>Question de Léa.</b> « Est-ce un échec d’export ou une extraction terminée ? » Ouvre les capteurs de <code>poste01</code>, <code>web01</code> et <code>mon01</code>. Le portail affiche l’heure de Paris tandis que le collecteur conserve l’UTC. Annote la conversion et garde la valeur d’origine pour qu’un collègue puisse vérifier ton rapprochement.</p>
  <p>Le même identifiant fonctionnel apparaît des deux côtés du service. Le proxy attribue un point de terminaison et l’application indique le statut métier. Compare ces observations avec la demande d’exploitation et le ticket de métrologie. L’adresse de documentation du scénario sert de pivot contextuel, avec une source et un actif associés. Le périmètre établi reste révisable.</p>
  <p><b>Passage au terminal.</b> Sur <code>poste01</code>, rapproche les événements Windows 4624, 4625 et 4688 (<code>Get-WinEvent -FilterHashtable</code>, puis <code>| Format-List</code> pour lire le compte et le processus) et les connexions actives (<code>Get-NetTCPConnection</code>). Attention : PowerShell affiche <code>TimeCreated</code> à l’heure locale de Paris, une heure de plus que l’UTC en décembre. Sur <code>web01</code> et <code>mon01</code>, lis les unités concernées avec <code>journalctl --utc</code>. Consigne les arbitrages sur le bastion.</p>`,
  [
   objective('La référence UTC est choisie et la valeur d’origine est conservée.', L => L.assessment?.clock?.reference === 'UTC' && L.assessment.clock.keepOriginal),
   objective('Le journal applicatif et le proxy sont corroborés.', L => L.assessment?.sources?.includes('Journal applicatif') && L.assessment.sources.includes('Proxy')),
   objective('Les deux actifs associés à T42 ont été examinés.', L => L.seen['poste01/events'] != null && L.seen['web01/events'] != null),
   objective('L’adresse 192.0.2.44 est contextualisée sur web01 avec le pivot T42.', L => L.iocs.some(i => i.host === 'web01' && i.value === '192.0.2.44' && i.status === 'Contextualisé' && i.comment.includes('T42'))),
   objective('Le signal de mon01 a été replacé dans la fenêtre du test.', L => L.seen['mon01/events'] != null && L.records.noise?.target === 'mon01'),
   objective('L’export abouti hors mandat est déclaré dans le dossier.', L => L.assessment?.incident?.confirmed && L.assessment.incident.reason === 'Export abouti' && !L.assessment.incident.authorization)
  ],
  [
   'Commence par le décalage d’une heure entre le portail en CET et le collecteur en UTC. Garde le champ brut.',
   'Compare les unités nginx.service et billetterie.service avec journalctl --utc. Filtre la chronologie sur T42. Compare qui a vu la demande et qui a vu la fin de traitement. Un code de réponse seul peut manquer le statut métier.',
   'Relève le proxy sur web01 et le départ sur poste01. Rattache 192.0.2.44 à la transaction, à l’actif et à la période.',
   'Le test approuvé sur mon01 occupe une autre chaîne explicative. Termine la déclaration avec la confirmation d’absence de mandat.'
  ],
  [
   'Le 8 décembre à Paris, 09 h 07 CET correspond à 08 h 07 UTC. L’heure brute permet une seconde lecture indépendante.',
   'Associe le statut du journal applicatif à la trace proxy. Le même identifiant limite le risque de recoller deux événements voisins sans lien.',
   'Vérifie les deux événements disponibles. Le périmètre de départ donne des pivots au prochain intervenant.',
   'Une adresse seule peut désigner une infrastructure partagée. Le contexte T42 donne un motif de surveillance et une période précise.',
   'Rapproche l’heure de l’alerte et le ticket de métrologie. Le signal est expliqué dans cette fenêtre, avec une justification réexaminable.',
   'Le propriétaire du flux exclut un export légitime. Préserve l’écart entre l’heure de survenue et l’heure de décision.'
  ]),
 lab(3, 'Intermédiaire', 23, 'decisions',
  `<p><b>Arbitrage métier.</b> Les responsables de la billetterie remontent un service disponible mais un lot sort des données clients à chaque nouveau traitement. Sépare la gravité de l’impact, l’urgence à agir et le statut des services. Le dossier contient la matrice locale et le moyen de maintenir les entrées sur une liste signée.</p>
  <p>Attribue les responsabilités avec des noms. Karim assume la décision de cellule, Léa tient les écritures, Quentin conduit la mise en œuvre depuis le bastion. Le mode temporaire a un coût opérationnel : un rapprochement des passages et une mesure des files doivent revenir au prochain point.</p>
  <p><b>Remise attendue.</b> Programme la revue de Karim. Dans <b>Actions</b>, ouvre l’engagement créé, relis son échéance et consigne le résultat simulé, par exemple « Flux résiduels relevés, file stable lors du contrôle de relève. » Une tâche ouverte et un contrôle soldé constituent deux états distincts. L’horloge est réglable via Notifications pour examiner l’effet d’un retard.</p>`,
  [
   objective('La gravité forte de l’impact sur la confidentialité est établie.', L => L.assessment?.impact?.dimension === 'Confidentialité' && L.assessment.impact.level === 'Fort'),
   objective('L’urgence immédiate est motivée par le flux actif.', L => L.assessment?.urgency?.signal === 'Flux actif' && L.assessment.urgency.level === 'Immédiate'),
   objective('La cellule traite l’incident en P1 avec Karim, Léa et Quentin.', L => L.priority === 'P1' && L.roles?.pilot === 'Karim' && L.roles.scribe === 'Léa' && L.roles.ops === 'Quentin'),
   objective('La validation se poursuit en lecture seule sous contrôle métier.', L => L.service.mode === 'lecture seule' && IR.status(L).gates),
   objective('Karim a une revue des flux et files à quinze minutes avec un résultat consigné.', L => L.tasks.some(t => t.owner === 'Karim' && t.due - t.created === 15 && t.closed != null && t.proof.length >= 8))
  ],
  [
   'Demande-toi quelle propriété du service est déjà atteinte. L’écran de disponibilité peut rester vert alors que l’export se poursuit.',
   'Combine la gravité et l’urgence avec la matrice locale. Demande ensuite qui peut arbitrer une suspension et qui conserve la trace.',
   'Dans Continuité, compare le fonctionnement en lecture seule et la validation métier. La liste signée doit être rapprochée du journal local.',
   'La décision Revue crée un engagement. Ouvre-le dans Actions et ajoute un résultat observable avant de le solder.'
  ],
  [
   'Les données clients sortent du périmètre autorisé. L’impact de confidentialité est fort même si le portail répond.',
   'Le compteur progresse. Une mobilisation immédiate se justifie par le dommage encore en cours.',
   'Le seuil P1 provient de la matrice du scénario. Il déclenche la cellule avec une cadence adaptée.',
   'La séparation pilote, secrétaire et opérateur réduit le risque qu’une commande parte sans décision tracée.',
   'Le repli garde la fonction d’entrée avec une référence vérifiée. Le journal des passages permet de rapprocher ensuite.',
   'Une intervention temporaire doit revenir en revue. Le flux résiduel et la file mesurent conjointement sécurité et continuité.'
  ]),
 lab(4, 'Intermédiaire', 25, 'coffre',
  `<p><b>Périmètre autorisé.</b> Le mandat signé porte sur web01 et la fenêtre T42. L’export est suspendu en amont et le canal de gestion reste disponible. Décide du premier relevé en fonction de la durée de vie de l’information. L’acquisition volatile du simulateur consigne l’état des processus et des connexions ; elle représente une collecte ciblée, sans image mémoire complète réelle.</p>
  <p>Exporte ensuite le journal brut avec sa période. Le simulateur produit deux objets horodatés. Recalcule les empreintes, examine le transfert au coffre RSSI et produis une copie de travail avec référence au manifeste. Une concordance témoigne de l’intégrité du flux collecté à partir du point de contrôle. L’origine et les conditions de collecte reposent aussi sur la provenance et le mandat.</p>
  <p><b>Terminal web01.</b> Après le mandat, capture <code>ps auxf</code>, <code>ss -tpn</code> et <code>last -F</code> dans <code>/ir</code>. Regroupe ces relevés dans <code>volatile.tar</code> et les exports <code>journalctl -o export</code> dans <code>logs.tar</code>. Calcule les SHA-256 avant la copie, puis recalcule-les sur le support <code>/evidence</code>. Verse enfin chaque archive dans le dossier 17 de DFIR-IRIS avec l’API du datastore : <code>curl -sS -H @/root/.iris.hdr -F file_content=@/evidence/volatile.tar -F file_is_evidence=y 'https://iris.aurora.local/datastore/file/add/1?cid=17'</code>, puis la même chose pour <code>logs.tar</code>. IRIS recalcule le SHA-256, crée l’entrée dans Evidences et la garde passe au coffre.</p>`,
  [
   objective('Le mandat désigne web01 et la fenêtre T42.', L => L.assessment?.warrant?.host === 'web01' && L.assessment.warrant.window === 'Fenêtre T42'),
   objective('Le manifeste de web01 contient le volatil avant les journaux bruts.', L => L.pieces.filter(p => p.host === 'web01').map(p => p.kind).join(',') === 'volatile,logs'),
   objective('Les deux pièces ont une relecture SHA-256 conforme.', L => L.pieces.length === 2 && L.pieces.every(p => p.checked != null && p.hash === IR.sha256(p.raw) && p.chain.some(c => c.purpose === 'Relecture SHA-256'))),
   objective('Le coffre RSSI détient les deux originaux sous scellé avec trace de remise.', L => locked(L, 'web01')),
   objective('Les copies de travail concordent avec les scellés et sont attribuées à Quentin.', L => L.pieces.length === 2 && L.pieces.every(p => p.copy?.analyst === 'Quentin' && IR.sha256(p.copy.raw) === p.hash))
  ],
  [
   'Commence par identifier l’autorité, la source et la fenêtre. La capture la plus intrusive demande le périmètre le mieux défini.',
   'La suspension amont donne un créneau. Les processus et les connexions changent ou disparaissent au redémarrage ; les journaux ont une rotation.',
   'Dans Scellés, examine le manifeste. La relecture et la remise sont deux étapes. La première doit laisser une preuve vérifiable avant la seconde.',
   'Après le reçu au coffre, délivre une copie. Le chemin /copies apparaît dans le terminal après la duplication ; compare ses condensats au manifeste.'
  ],
  [
   'Le périmètre guide les outils et limite l’acquisition des données de tiers. L’heure UTC figure sur les objets conservés.',
   'Dans ce cas, la stabilité de l’isolement amont permet de prioriser les éléments volatils. Consigne toute exception si l’impact reprend.',
   'Les métadonnées rendent la période et la provenance vérifiables. Garde le brut pour reproduire les traitements.',
   'Le contrôle SHA-256 relit les octets et trace le résultat avant transfert. Un écart ferait suspendre la remise.',
   'Le reçu identifie le détenteur et le motif. La frontière d’accès du coffre protège les originaux contre les analyses répétées.',
   'La copie porte le même condensat. L’analyse suit sa propre attribution et ne modifie pas l’original.'
  ]),
 lab(5, 'Intermédiaire', 25, 'service',
  `<p><b>Contrainte.</b> Arrête la sortie de T42 tout en conservant la validation des tickets et le canal de gestion EDR du poste. L’alimentation de <code>poste01</code> reste en place pour la conservation des traces. <code>fw01</code> distingue les deux usages du frontal. La suspension de <code>svc-export</code> bloque les nouveaux accès ; la décision de révocation traite les sessions qui existaient déjà.</p>
  <p><b>Recette contradictoire.</b> Un lot vide de recette doit échouer sans toucher de données de production. Un billet synthétique doit passer et produire un événement de contrôle. Dans Continuité, compare les résultats, puis dans Chronologie retrouve les mesures prises par le pare-feu, l’agent et les sondes.</p>
  <p>Au terminal, borne les règles Windows entrante et sortante au réseau applicatif <code>10.20.30.0/24</code>. Sur <code>web01</code>, filtre uniquement la sortie TCP/443 vers <code>192.0.2.44</code>. Dans <code>adm-id01</code>, suspends le compte AD puis révoque les sessions de connexion via Microsoft Graph. Invalide ensuite le cache de sessions dans l’application de recette. Pour rester reproductible, transcris le test positif et le test négatif avec l’identifiant témoin et la limite résiduelle.</p>`,
  [
   objective('poste01 est en quarantaine avec l’alimentation et la gestion EDR maintenues.', L => IR.status(L).quarantine && IR.status(L).management && L.assets.poste01.power),
   objective('Le périmètre filtré suspend l’export en laissant le frontal de validation disponible.', L => L.assets.web01.network === 'export suspendu' && !L.service.export && IR.status(L).gates),
   objective('svc-export est suspendu et les sessions existantes sont révoquées.', L => !L.account.enabled && !L.account.sessions),
   objective('La sonde de lot vide confirme le refus et la sortie est bloquée.', L => attr(L, 'web01', 'denied') && !IR.status(L).outgoing),
   objective('Le billet témoin reste accepté avec un passage journalisé.', L => attr(L, 'web01', 'ticket') && IR.status(L).gates)
  ],
  [
   'Commence par les chemins : gestion EDR du poste, validation web et export sont traitables séparément.',
   'Dans Décisions, lis la différence entre suspendre le compte et invalider les sessions. Le fournisseur d’identité et l’application ont des états distincts.',
   'Le test du lot vide exige la quarantaine, la segmentation et la révocation. Consulte ses prérequis plutôt que d’élargir le filtre.',
   'Valide un billet témoin contrôlé, puis lis Continuité. Vérifie la présence d’un résultat d’autorisation refusée et d’un résultat de service maintenu.'
  ],
  [
   'Le canal agent fournit un accusé et permet le suivi. L’isolement agit sur les voies réseau de l’utilisateur.',
   'Le filtre cible l’export. Le service de validation conserve son chemin et son observation indépendante.',
   'La suspension arrête l’obtention de nouvelles sessions. Elle réduit le risque pendant la révocation coordonnée.',
   'Les sessions fournisseur et application sont traitées. Un contrôle résiduel permet de vérifier qu’aucun jeton accepté ne subsiste sur le parcours témoin.',
   'Le lot vide évite une nouvelle exposition de données. Le refus répond à un critère observable après le changement.',
   'Le billet témoin valide le maintien du service utile et son journal, avec un résultat distinct du blocage.'
  ]),
 lab(6, 'Avancé', 24, 'avis',
  `<p><b>Dates d’origine distinctes.</b> Le juridique confirme les hypothèses du scénario : incident important connu le 8 décembre à 08 h 15 UTC, CNIL compétente, prise de connaissance de la violation à 08 h 40 UTC. Le responsable du traitement a évalué un risque élevé pour les personnes. L’équipe ignore encore certains effets transfrontières.</p>
  <p>Prépare le point de direction, l’alerte précoce au CSIRT compétent, la notification détaillée NIS2 et la notification de violation de données. Les délais courent à partir de leurs propres faits générateurs. Le reçu de la notification détaillée fixe ensuite le repère du rapport final, repris dans la mission de clôture.</p>
  <p><b>Deux publics distincts.</b> Le message destiné aux personnes concernées donne des mesures concrètes face aux faux remboursements. Pour la presse, définis ce qui a été confirmé, le service disponible, le point de contact et l’heure de mise à jour. La console propose une version simulée relue avant dépôt. Le projet reste intégralement local ; le reçu est une écriture du dossier.</p>
  <p><b>Conseil de conduite.</b> Reste sur l’instant de travail initial pour réussir les dépôts dans les délais. L’horloge peut servir à observer un dépassement : le simulateur autorise alors un rattrapage motivé et conserve la mention du retard.</p>`,
  [
   objective('La direction reçoit le point d’impact et l’arbitrage sur la pause.', L => !!L.sent.board && L.records.board?.control === 'Décision sur la pause'),
   objective('L’alerte précoce est déposée dans les 24 h à compter de 08 h 15 UTC.', L => beforeLimit(L, 'early') && L.sent.early.deadline === 15 + 24 * 60),
   objective('La CNIL reçoit la notification dans les 72 h à compter de 08 h 40 UTC.', L => beforeLimit(L, 'privacy') && L.sent.privacy.deadline === 40 + 72 * 60),
   objective('Les personnes concernées reçoivent des conseils et un contact.', L => L.sent.people?.recipient === 'Clients' && L.records.people?.control === 'Conseils et contact'),
   objective('La notification NIS2 est déposée dans les 72 h et ouvre l’horloge du rapport final.', L => beforeLimit(L, 'detail') && L.sent.detail.deadline === 15 + 72 * 60 && IR.deadlines(L).find(d => d.id === 'final')?.start === L.sent.detail.at),
   objective('Un porte-parole dispose d’un point de presse appuyé sur les faits et d’une prochaine échéance.', L => !!L.sent.press && L.records.press?.target === 'Porte-parole' && L.records.press.control === 'Faits et prochain point')
  ],
  [
   'Ouvre Notifications avant de déposer. Lis les deux heures de connaissance, leur destinataire et la nature de chaque transmission.',
   'L’alerte à 24 h transmet rapidement le soupçon et la portée connue. La notification détaillée donne ensuite l’évaluation initiale et les indices.',
   'À risque élevé, prépare un message compréhensible pour les personnes. Une ligne à la CNIL et une ligne aux personnes produisent deux reçus distincts.',
   'Le dépôt détaillé règle l’horloge du rapport final. Pour la presse, appuie le texte sur les seuls faits constatés et annonce un prochain point.'
  ],
  [
   'La direction peut arbitrer le maintien de la pause si elle connaît l’impact, le service maintenu et le prochain rendez-vous.',
   'La portée transfrontière peut rester inconnue. Énonce l’incertitude au lieu d’attendre l’enquête définitive.',
   'Expose les catégories, volumes estimés, conséquences, mesures et le contact du DPO. Les compléments peuvent suivre.',
   'Le risque de sollicitations frauduleuses justifie un message directement utilisable sans demander de codes par retour.',
   'Le dépôt comprend l’évaluation initiale et les indicateurs disponibles. Le reçu horodaté démontre son dépôt et ouvre la dernière horloge.',
   'Le porte-parole utilise des faits cohérents avec les messages transmis aux autres publics. L’heure du prochain point réduit les hypothèses publiques.'
  ]),
 lab(7, 'Avancé', 28, 'service',
  `<p><b>Point de départ.</b> Le scénario considère que les preuves de la première intervention ont été remises. La faiblesse confirmée combine un droit d’export trop large, une version de secret exposée et une image qui doit recevoir la correction. Les opérations repartent d’une identité d’administration et d’une source d’image vérifiées.</p>
  <p><b>Recette.</b> Réduit le droit au périmètre du lot et teste la décision d’autorisation avec des données synthétiques. Le coffre de recette du terminal PowerShell fournit le secret de remplacement via <code>Get-Secret</code>. Passe ce secret directement à <code>Set-ADAccountPassword</code>, puis vérifie <code>PasswordLastSet</code>. Les anciennes sessions sont déjà invalidées dans ce scénario. Recrée web01 dans la zone de recette et réconcilie la sauvegarde vérifiée avec le journal du repli : douze minutes séparent le point restauré et l’arrêt, pour un RPO local de quinze minutes. Vérifie la présence des passages en comparant l’état applicatif et le collecteur central.</p>
  <p>Tu disposes d’un billet témoin et d’un guichet pilote. Distingue la preuve d’une première validation, le refus du doublon et l’observation des deux résultats sur le journal central. Le pilote élargira la reprise après observation. La condition de retrait est un double passage ou un échec du contrôle métier prévu.</p>`,
  [
   objective('L’autorisation applique un rôle minimal et un contrôle par lot.', L => !!L.service.least && L.records.root?.control === 'Contrôle par lot'),
   objective('La rotation installe une nouvelle version et l’ancienne reste invalidée.', L => !!L.service.rotated && L.account.version === 2 && !L.account.sessions),
   objective('web01 est reconstruit dans une nouvelle génération avec une image contrôlée.', L => L.assets.web01.generation === 2 && !!L.service.patched),
   objective('La restauration réconcilie les douze minutes du journal de repli.', L => !!L.service.reconciled && L.service.gap === 12),
   objective('La recette confirme l’unicité et reçoit la trace au collecteur central.', L => attr(L, 'web01', 'unique') && attr(L, 'web01', 'audit')),
   objective('Un seul guichet est repris avec surveillance et retrait prévu sur double passage.', L => L.service.mode === 'pilote' && IR.status(L).restored && L.records.release?.target === 'Un guichet' && L.records.release.control === 'Retrait sur double passage')
  ],
  [
   'Avant l’image, lis la cause dans le dossier. Reconstruire sans contrôle d’autorisation remettrait le même défaut dans la nouvelle génération.',
   'Le coffre indépendant et le poste sain permettent une rotation vérifiable. Garde les anciennes sessions invalidées pendant la recette.',
   'Compare le point de restauration et les transactions réellement jouées en repli. Douze minutes respectent le RPO temporel mais exigent encore une réconciliation métier.',
   'Observe les deux tentatives du billet témoin et la réception au collecteur. L’ouverture pilote dépend du test et d’un seuil de retrait connu.'
  ],
  [
   'Le rôle minimal ferme l’accès excessif. Un contrôle par lot exprime précisément le périmètre autorisé.',
   'L’ancienne version est invalidée depuis un poste sain. La séparation du coffre et du tenant réduit le risque de réexposer la nouvelle valeur.',
   'L’image contrôlée place la correction dans une génération vérifiable. La recette isolée protège le trafic réel.',
   'Réintègre le journal des passages de repli et compare les identifiants. Le respect du RPO ne démontre pas à lui seul l’absence de doublons.',
   'La trace indépendante confirme l’action et l’heure. L’unicité vérifie une propriété métier que le seul code HTTP ne suffit pas à démontrer.',
   'Un seul guichet réduit la portée de l’essai. Un double passage conduit à retirer le pilote et à revenir au repli.'
  ]),
 lab(8, 'Avancé', 40, 'releve',
  `<p><b>Situation de relève.</b> La première cellule a documenté ses dépôts. Tu retrouves un premier rapport détaillé au CSIRT daté du 8 décembre à 09 h 30 UTC. Le 10 décembre, un terminal de guichet contient une seconde file qui échappe à l’inventaire initial. Le téléphone de Karim est joignable et Sofiane confirme l’existence d’un terminal de prêt.</p>
  <p><b>Conduite.</b> Réouvre le pilotage avant d’isoler le poste. Protège le canal de gestion et la collecte autorisée. Transfère les deux pièces au coffre, puis neutralise la file en gardant la voie de prêt. Le billet de recette doit laisser un seul passage. Compare la situation de service, les scellés et les écritures avant d’établir le rapport final.</p>
  <p><b>Clôture.</b> Le CSIRT attend une description de la gravité, de l’impact, de la cause probable, des mesures appliquées et des effets transfrontières connus. Le rapport final dépend de l’horloge ouverte par le dépôt détaillé. Les tâches du retour d’expérience doivent avoir des titulaires, des dates et des essais vérifiables. Dans Relève, relis les références qui permettent à la prochaine garde de poursuivre le suivi.</p>
  <p>Dans PowerShell sur <code>poste01</code>, conserve d’abord les processus et les connexions avec <code>Export-Csv</code>, puis exporte les canaux Security et System avec <code>wevtutil epl</code>. Calcule les empreintes des deux archives avant et après copie sur <code>E:\\Evidence</code>, puis verse-les dans DFIR-IRIS avec <code>curl.exe</code> (API du datastore, <code>-F file_is_evidence=y</code>), une archive après l’autre. Le bastion permet de relire les échéances avec <code>ir deadlines</code>. Le rapport final s’articule avec les transmissions précédentes, chacune conservée avec son propre reçu.</p>`,
  [
   objective('La file secondaire déclenche la réouverture P1 avec le pilote informé.', L => L.priority === 'P1' && L.records.reopen?.target === 'Nouvelle file' && L.records.reopen.control === 'Pilote informé'),
   objective('poste01 est isolé avec gestion et alimentation préservées.', L => IR.status(L).quarantine && IR.status(L).management && L.assets.poste01.power),
   objective('Le coffre détient les deux nouveaux scellés avec empreintes vérifiées.', L => locked(L, 'poste01') && L.pieces.map(p => p.kind).join(',') === 'volatile,logs'),
   objective('La file secondaire est neutralisée et le terminal de prêt réussit le test d’unicité.', L => L.service.queue === 'neutralisée' && L.service.mode === 'prêt' && attr(L, 'web01', 'unique')),
   objective('Le rapport final est déposé dans le mois suivant la notification détaillée.', L => beforeLimit(L, 'final') && IR.deadlines(L).find(d => d.id === 'final')?.start === L.sent.detail.at),
   objective('Le RETEX crée un inventaire à J+7 pour Sofiane et un essai à J+14 pour Léa.', L => [['Sofiane', 7, 'Inventorier'], ['Léa', 14, 'Rejouer']].every(([owner, days, action]) => L.tasks.some(t => t.owner === owner && t.due - t.created === days * 1440 && t.text.startsWith(action))))
  ],
  [
   'Dans Relève, distingue les anciennes notifications de la file qui vient d’apparaître. Réouvre une décision P1 avec le motif observé.',
   'La voie de prêt laisse la possibilité de segmenter poste01. Confirme que le canal de gestion reste accessible pour la collecte.',
   'Empaquette les deux exports EVTX dans logs.tar. Relis le manifeste de poste01 avant de neutraliser la file. Le terminal de prêt doit réussir un seul passage, avec une trace de recette.',
   'Le rapport final part du dépôt détaillé, pas de la première alerte. Après le reçu, attribue les deux engagements du RETEX avec leurs horizons locaux.'
  ],
  [
   'Le retour d’un symptôme associé étend le périmètre. La main courante matérialise la nouvelle décision et son responsable.',
   'Le confinement conserve le chemin de collecte et la voie de remplacement. L’isolement préserve les observations nécessaires.',
   'Le modèle produit d’abord un relevé volatil puis les journaux. Les deux transferts inscrivent l’empreinte et le détenteur.',
   'La file historique reste neutralisée pendant la recette de prêt. Le billet témoin confirme l’unicité et l’écriture centrale.',
   'Le rapport rappelle la cause probable et les atténuations, avec le niveau de certitude disponible pour chaque point.',
   'Les échéances J+7 et J+14 rendent la revue observable. Le prochain exercice doit prouver l’inventaire des files et le refus du doublon.'
  ])
];
})(typeof window !== 'undefined' ? window : globalThis);
