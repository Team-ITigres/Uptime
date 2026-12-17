(function (G) {
'use strict';
const X=G.SUP; const ENG=G.ENGINE; // référence gardée : G.ENGINE change quand un autre cours se charge
const A=X.api;
const act=(L,name,args)=>A.act(L,name,args,'solution');
const svc=(L,id)=>L.services[id];
const config=(L,id,fields)=>act(L,'service',{...svc(L,id),...fields});
const wait=(L,seconds)=>act(L,'time',{seconds});
const seen=(L,kind,key)=>L.observed[kind+':'+key];
const run=(L,...lines)=>{
  const S=ENG.session(L,'mon01');
  for(const line of lines) ENG.exec(S,line);
};
const snmp3='-v 3 -l authPriv -u mon-read -a SHA-256 -A atelier-auth -x AES -X atelier-priv';
const errors='100 * sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))';
const p95='histogram_quantile(0.95, sum by (job, le) (rate(http_request_duration_seconds_bucket[5m])))';
const objective=(t,c)=>({t,c});
const checkRule=(L,id,fields)=>!!L.rules[id]&&Object.entries(fields).every(([key,v])=>L.rules[id][key]===v);
const rule=(L,args)=>act(L,'rule',{state:'CRITICAL',enabled:true,period:'24x7',escalate:'',escalateAfter:0,...args});
const note=(L,id,topic,title,body)=>act(L,'note',{id,topic,title,body});
const flowProof=L=>seen(L,'flows','fw01')?.first==='10.20.0.50';
const article=(title,body)=>'<h4>'+title+'</h4>'+body;
// Les pages Grafana (métriques, flux, tableaux de bord, IRM) s'ouvrent dans la console graf ; le reste dans Centreon.
const grafana=route=>X.grafRoutes.includes(String(route).split('/')[0]);
const mission=(n,title,level,mins,start,body)=>({id:'supervision-'+n,n,title,level,mins,routers:{mon01:{}},consoles:['mon','graf'],
  ...(grafana(start)?{start:'home',grafStart:start,firstWindow:'c:graf'}:{start,firstWindow:'c:mon'}),...body});

G.LABS=[
mission(1,'Un contrôle pour la billetterie','Fondation',18,'hosts/web01',{
  brief:`<p>Samedi, 20 h 30. Léa reçoit des appels sur le parcours de réservation. Depuis mon01, le serveur répond à ICMP. L’équipe billetterie attend une mesure HTTPS et une confirmation fondée sur le service. Quentin te passe l’inventaire d’Aurora et ouvre le terminal de mon01.</p>
  ${article('Cahier de contrôle', '<p>La billetterie publique tourne sur <code>web01</code> (DMZ du stade). Le contrôle existant <code>web01/http</code> doit passer à 300 ms pour Warning et 650 ms pour Critical. Le poller doit faire trois tentatives, séparées de 30 secondes en cas de défaut, puis reprendre un intervalle normal de 60 secondes. La période reste permanente.</p><p>Le contrôle ICMP reste actif comme aide au diagnostic. Lance un plugin HTTP indépendant depuis mon01 pour corroborer le verdict de l’interface et utilise le journal pour dater la transition confirmée. L’appel HTTPS prend actuellement près d’une seconde dans le scénario.</p>')}
  ${article('Vérification et passation','<p>Observe le résultat immédiat et le code du plugin. Les options <code>-w</code> et <code>-c</code> de <code>check_http</code> reçoivent des secondes. Les champs du profil dans la console affichent des millisecondes. L’horloge du scénario doit avancer pour laisser les contrôles confirmer le défaut.</p><p>Une fois le service confirmé critique, acquitte-le avec un commentaire exploitable pour Léa, en mode persistant (<em>sticky</em>) : l’acquittement tiendra jusqu’au retour à OK, même si l’état passe de Critique à Avertissement. Un acquittement signale la prise en charge et laisse l’état du service visible.</p>')}`,
  setup(L){L.conditions['web01/http']={delta:750,since:L.now+15};},
  objectives:[
    objective('Configurer Warning à 300 ms et Critical à 650 ms sur le contrôle HTTPS actif.',L=>{
      const s=svc(L,'web01/http');return s.warning===300&&s.critical===650&&s.mode==='active'&&s.enabled;
    }),
    objective('Conserver trois tentatives, un intervalle normal de 60 s et une nouvelle tentative de 30 s.',L=>{
      const s=svc(L,'web01/http');return s.attempts===3&&s.interval===60&&s.retry===30&&s.enabled;
    }),
    objective('Relever un verdict CRITICAL avec check_http sur web01.',L=>seen(L,'plugin','check_http/web01')?.code===2),
    objective('Obtenir un état HARD CRITICAL confirmé sur web01/http.',L=>svc(L,'web01/http').hard==='CRITICAL'),
    objective('Acquitter le défaut en mode persistant (sticky) avec un commentaire.',L=>{
      const a=svc(L,'web01/http').ack;return A.ackActive(a,L.now)&&a.sticky&&a.text.length>=12;
    })
  ],
  hints:[
    'Pars de la fiche de web01 et distingue la joignabilité ICMP de la santé HTTPS.',
    'Dans Services, ouvre web01/http, puis Configure. Les seuils de cette console sont en millisecondes.',
    'Avance l’horloge de deux minutes pour laisser trois contrôles converger. En terminal, compare avec <code>check_http -H web01 -w 0.3 -c 0.65</code>.',
    'Dans Statut des ressources, sélectionne web01/http puis Acquitter. Garde « Sticky » coché et identifie l’intervention dans le commentaire.'
  ],
  solutionSteps:[
    'Dans Centreon, ouvre Supervision → Statut des ressources → web01/http, puis Modifier la configuration. Applique 300/650 ms, trois contrôles avant validation, 60 s d’intervalle normal et 30 s d’intervalle non régulier.',
    'Avance de 120 s. Depuis mon01, lance <code>check_http -H web01 -w 0.3 -c 0.65</code> et relève le code 2.',
    'Dans le volet de web01/http, confirme la tentative 3/3 (H). Acquitte avec « Sticky » coché et le commentaire « Léa informée, vérification billetterie en cours ».'
  ],
  solve(L){config(L,'web01/http',{warning:300,critical:650,attempts:3,interval:60,retry:30});wait(L,120);run(L,'check_http -H web01 -w 0.3 -c 0.65');act(L,'ack',{id:'web01/http',text:'Léa informée, vérification billetterie en cours'});}
}),
mission(2,'Identifier le port de transit','Fondation',22,'snmp/fw01',{
  brief:`<p>Sofiane prépare le passage de la collecte de <code>fw01</code> à SNMPv3. Le poller reçoit encore un ancien profil communautaire. Il veut une preuve que mon01 interroge le bon équipement et repère la bonne ligne dans la MIB avant de changer la collecte.</p>
  ${article('Fenêtre de bascule','<p>Les deux versions répondent sur fw01 pendant ce chevauchement. Le commutateur du stade exige déjà v3. Utilise v2c uniquement pour comparer le scalaire <code>sysName.0</code> sur fw01 et documenter le point de départ. Le motif attendu est un nom complet dans <code>aurora.local</code>. La communauté fictive <code>aurora-read-lab</code> est fournie pour ce monde isolé.</p><p>En v3, utilise le compte de lecture <code>mon-read</code>, le niveau <code>authPriv</code>, SHA-256 et AES. Les deux valeurs fictives sont <code>atelier-auth</code> et <code>atelier-priv</code>. Un terminal de production chargerait ces paramètres depuis une configuration protégée ou un gestionnaire de secrets.</p>')}
  ${article('Preuves de bout en bout','<p>Parcours <code>IF-MIB::ifXTable</code> pour associer le port de transit à son index. Lis ensuite <code>IF-MIB::ifHCInOctets.1</code> et <code>IF-MIB::ifHCOutOctets.1</code> avec une requête GET. Publie ces deux observations avant de changer le profil du poller. Le point de contrôle reste le lien de fw01, jamais un changement de configuration sur le pare-feu.</p><p>Pour un débit réel, prélève deux valeurs à distance connue et examine une éventuelle discontinuité de compteur. Ici, les objectifs demandent les instances et le profil, de sorte que la vérification n’exige aucun calcul manuel.</p>')}`,
  objectives:[
    objective('Lire sysName.0 de fw01 en SNMPv2c depuis mon01.',L=>seen(L,'snmp','fw01/2c/1.3.6.1.2.1.1.5.0')?.count===1),
    objective('Parcourir la table IF-MIB::ifXTable de fw01 en SNMPv3.',L=>seen(L,'snmp','fw01/3/1.3.6.1.2.1.31.1.1')?.count>=12),
    objective('Lire le compteur 64 bits entrant de l’interface 1 en SNMPv3.',L=>seen(L,'snmp','fw01/3/1.3.6.1.2.1.31.1.1.1.6.1')?.count===1),
    objective('Lire le compteur 64 bits sortant de l’interface 1 en SNMPv3.',L=>seen(L,'snmp','fw01/3/1.3.6.1.2.1.31.1.1.1.10.1')?.count===1),
    objective('Appliquer le profil de collecte SNMPv3 à fw01.',L=>L.snmp.fw01.pollVersion==='3')
  ],
  hints:[
    'Le suffixe .0 identifie l’instance d’un scalaire. Le suffixe .1 des compteurs identifie le port du tableau.',
    'Depuis SNMP → fw01, sélectionne 2c et GET pour le scalaire. Pour la table, passe à 3 et WALK.',
    'Dans le terminal, <code>snmpwalk '+snmp3+' fw01 IF-MIB::ifXTable</code> donne les colonnes haut débit.',
    'Le formulaire Configurer la collecte change le profil du poller. L’essai GET/WALK conserve son propre choix de version.'
  ],
  solutionSteps:[
    'Dans SNMP → fw01, lance GET/2c sur sysName.0, puis WALK/3 sur IF-MIB::ifXTable.',
    'Lance GET/3 sur IF-MIB::ifHCInOctets.1 puis IF-MIB::ifHCOutOctets.1. Le terminal accepte les deux OID dans une même commande snmpget.',
    'Ouvre Configurer la collecte, sélectionne 3 et enregistre le profil de fw01.'
  ],
  solve(L){
    run(L,'snmpget -v 2c -c aurora-read-lab fw01 sysName.0',
      'snmpwalk '+snmp3+' fw01 IF-MIB::ifXTable',
      'snmpget '+snmp3+' fw01 IF-MIB::ifHCInOctets.1 IF-MIB::ifHCOutOctets.1');
    act(L,'snmp',{host:'fw01',version:'3'});
  }
}),
mission(3,'Le silence de la collecte passive','Intermédiaire',24,'services/srv-nps01%2Fagent',{
  passiveMissing:['srv-nps01/agent'],
  brief:`<p>Les contrôles actifs de <code>srv-nps01</code> répondent, mais le dernier résultat passif a disparu lors d’une mise à jour. Hugo te montre l’état UNKNOWN. À côté, le lien du stade alterne et la perte de paquets est déjà confirmée. Une indisponibilité amont et une lacune de collecte doivent rester distinctes dans mon01.</p>
  ${article('Contrat de fraîcheur','<p>L’application d’authentification publie toutes les 60 secondes. Autorise 150 secondes de silence et garde le mode passif. Injecte le résultat de rétablissement du producteur, code 0, avec une sortie qui identifie NPS. Une vérification ultérieure au-delà de cette limite ferait de nouveau apparaître UNKNOWN si aucun rapport ne parvenait au poller.</p><p>Le contrôle <code>sw-stade01/loss</code> est le parent de diagnostic choisi pour les notifications de <code>web01/ping</code>. Il doit inhiber l’aval tant qu’il est en défaut. Le ping de web01 doit continuer d’être exécuté en actif.</p>')}
  ${article('Changement limité','<p>Ondalis annonce une mesure optique sur <code>sw-stade01/link</code>. Planifie 20 minutes de maintenance sur ce seul contrôle, avec un motif. Le reste du commutateur demeure visible. Avant de conclure, observe au moins huit alternances sur le contrôle <code>sw-stade01/link</code> : dans le simulateur, une nouvelle mesure toutes les 30 secondes révèle cette oscillation.</p><p>Cette mission valide la séparation entre fraîcheur des données, modèle de dépendance et suppression temporaire. Pour une exploitation réelle, une mesure optique serait enregistrée dans le changement et l’équipe vérifierait le retour à l’état stable après la fenêtre.</p>')}`,
  setup(L){
    L.conditions['sw-stade01/link']={alternate:64,since:L.now};
    L.conditions['sw-stade01/loss']={delta:9,since:L.now};
  },
  objectives:[
    objective('Conserver srv-nps01/agent en passif avec une fraîcheur maximale de 150 s.',L=>svc(L,'srv-nps01/agent').mode==='passive'&&svc(L,'srv-nps01/agent').freshness===150),
    objective('Recevoir une preuve récente de rétablissement NPS et obtenir OK.',L=>{
      const s=svc(L,'srv-nps01/agent');return s.hard==='OK'&&s.passive?.state==='OK'&&L.now-s.passive.time<150&&s.passive.output.includes('NPS');
    }),
    objective('Inhiber web01/ping par sw-stade01/loss en conservant le contrôle actif.',L=>{
      const s=svc(L,'web01/ping');return s.mode==='active'&&s.enabled&&s.dependency==='sw-stade01/loss'&&A.suppression(L,s)==='Dépendance sw-stade01/loss';
    }),
    objective('Planifier une maintenance ciblée de 20 min sur sw-stade01/link.',L=>Object.values(L.windows).some(w=>w.target==='sw-stade01/link'&&w.end-w.start===1200&&w.end>L.now)),
    objective('Observer le flapping de sw-stade01/link à partir des tentatives.',L=>svc(L,'sw-stade01/link').flap&&A.serviceView(L,svc(L,'sw-stade01/link')).flapChanges>=8)
  ],
  hints:[
    'UNKNOWN peut représenter un résultat périmé. Ouvre l’historique de NPS et vérifie le mode du service.',
    'Sur le lien du stade, ramène l’intervalle et la nouvelle tentative à 30 s. Avance l’horloge d’environ cinq minutes.',
    'Depuis la fiche de web01/ping, configure sw-stade01/loss comme dépendance. Depuis Maintenances, choisis le contrôle du lien, durée 1200 s.',
    'Soumets le résultat NPS après l’avance de l’horloge pour qu’il reste frais à la fin de la mission.'
  ],
  solutionSteps:[
    'Configure srv-nps01/agent en passif avec une fraîcheur de 150 s. Configure la dépendance de web01/ping vers sw-stade01/loss.',
    'Planifie immédiatement 1200 s pour sw-stade01/link, motif « Mesure optique Ondalis ». Configure les deux intervalles de ce contrôle à 30 s.',
    'Avance de 330 s et inspecte le nombre de bascules. Soumets sur srv-nps01/agent un résultat de code 0 avec la sortie « NPS : livraison normale ».'
  ],
  solve(L){
    config(L,'srv-nps01/agent',{freshness:150});
    config(L,'web01/ping',{dependency:'sw-stade01/loss'});
    act(L,'window',{target:'sw-stade01/link',delay:0,duration:1200,reason:'Mesure optique Ondalis'});
    config(L,'sw-stade01/link',{interval:30,retry:30});
    wait(L,330);
    act(L,'passive',{id:'srv-nps01/agent',code:0,output:'NPS : livraison normale'});
  }
}),
mission(4,'Mesurer le chemin des requêtes','Intermédiaire',24,'targets',{
  brief:`<p>La billetterie sort de sa première analyse. Quentin dispose déjà de l’exportateur applicatif sur <code>web01:9187</code>. Le relais de Paris a été installé, mais sa cible applicative reste hors du plan de collecte. Tu dois distinguer le signal de collecte de l’évolution effective des requêtes.</p>
  ${article('Chaîne à vérifier','<p>Depuis mon01, lis <code>http://api-paris01:9187/metrics</code> avec curl. Cherche les déclarations <code># TYPE</code> et vérifie la présence de l’histogramme. L’exportateur Node sur le port 9100 mesure les ressources du système. La mission concerne le flux de requêtes du relais, servi au port 9187.</p><p>Ajoute ensuite une cible au job <code>relais-paris</code>, intervalle de 30 secondes. <code>up{job="relais-paris"}</code> doit donner 1, ce qui correspond à une collecte réussie. La lecture directe et la cible enregistrée sont deux preuves distinctes.</p>')}
  ${article('PromQL de diagnostic','<p>Compare le débit d’erreurs à celui de toutes les requêtes. Le dénominateur doit inclure les succès et les erreurs sur la même fenêtre. Pour la latence, estime le p95 par job avec les histogrammes classiques. Applique le débit à chaque série cumulative avant de sommer en conservant <code>le</code>.</p><p>Tu peux évaluer ces expressions dans Métriques, ou utiliser la commande <code>promql</code> du simulateur. La formule du pourcentage et celle de l’histogramme sont proposées dans l’explorateur. Une fenêtre de cinq minutes avec une collecte de 30 secondes donne suffisamment de points dans ce scénario.</p>')}`,
  setup(L){L.conditions['web01/http']={delta:440,since:L.now-2700,errorRatio:0.035};},
  objectives:[
    objective('Relever une exposition HTTP 200 sur api-paris01:9187/metrics.',L=>seen(L,'exporter','api-paris01:9187')?.status===200),
    objective('Collecter la cible relais-paris toutes les 30 s.',L=>{
      const t=L.targets['api-paris01:9187'];return t?.enabled&&t.job==='relais-paris'&&t.interval===30&&t.path==='/metrics'&&A.endpoint(L,t.host,t.port,t.path).status===200;
    }),
    objective('Évaluer le signal de collecte du job relais-paris et obtenir une série.',L=>seen(L,'prom','up{job="relais-paris"}')?.size===1),
    objective('Évaluer un taux global d’erreurs 5xx sur cinq minutes.',L=>seen(L,'prom',errors)?.size>=1),
    objective('Évaluer la latence p95 sur cinq minutes par job.',L=>seen(L,'prom',p95)?.size>=2)
  ],
  hints:[
    'Le port 9187 de Paris expose la télémétrie applicative. Le port 9100 sert le système.',
    'Crée une cible avec le job relais-paris. Attends deux minutes si une série manque de points.',
    'Le sélecteur <code>up{job="relais-paris"}</code> isole le scrape. Un endpoint qui répond n’est pas encore une cible configurée.',
    'Utilise les préréglages Taux d’erreur HTTP et Latence p95 par job. Exécute les requêtes séparément.'
  ],
  solutionSteps:[
    'Lance <code>curl -fsS http://api-paris01:9187/metrics</code> depuis mon01, puis enregistre la cible api-paris01:9187, job relais-paris, chemin /metrics, intervalle 30 s.',
    'Avance l’horloge de deux minutes pour accumuler des scrapes. Exécute <code>up{job="relais-paris"}</code> dans Métriques et vérifie la présence de la cible.',
    'Exécute <code>'+errors+'</code>, puis <code>'+p95+'</code>. Le second résultat distingue la billetterie du relais.'
  ],
  solve(L){
    run(L,'curl -fsS http://api-paris01:9187/metrics');
    act(L,'target',{host:'api-paris01',port:9187,job:'relais-paris',path:'/metrics',interval:30});
    wait(L,120);
    run(L,...['up{job="relais-paris"}',errors,p95].map(e=>`promtool query instant http://prom:9090 '${e}'`));
  }
}),
mission(5,'Qui remplit le lien ?','Intermédiaire',26,'flows/fw01',{
  brief:`<p>Thomas signale des lenteurs au moment du lot de sauvegarde. Sur <code>fw01</code>, le trafic grimpe. L’export IPFIX est actif et le commutateur de distribution exporte une partie des mêmes communications dans un autre format. Karim demande un diagnostic avec point d’observation explicite.</p>
  ${article('Mesure comparable','<p>Prends 15 minutes sur le seul exportateur fw01 et regroupe par source. La sauvegarde <code>10.20.0.50</code> envoie vers <code>198.51.100.40</code>. Vérifie sa place par volume et relève la destination. Si tu passes au regroupement par conversation, les deux extrémités doivent être visibles côte à côte.</p><p>Le stade attend l’activation de sFlow avec 1 paquet sur 256. Configure le collecteur du commutateur <code>sw-stade01</code> puis consulte ses enregistrements à part. Les volumes sont des estimations. Les petits flux peuvent être absents de l’échantillon observé.</p>')}
  ${article('Réponse à préparer','<p>Le contrôle de lien sur fw01 doit avertir à 70 % et devenir critique à 85 %. Cette mesure sert à détecter une saturation. Le classement du collecteur identifie la source qui explique le volume au point observé. Conserve IPFIX sur fw01 et laisse l’intervalle de contrôle inchangé.</p><p>Documente dans le carnet, identifiant <code>flux-sauvegarde</code>, catégorie Diagnostic, les deux adresses, le point de mesure et la prochaine action avec le propriétaire de la sauvegarde. Le bon diagnostic confirme l’origine du volume avant de proposer un décalage. Le carnet garde la preuve lisible par l’astreinte suivante.</p>')}`,
  setup(L){L.conditions['fw01/link']={delta:55,since:L.now-1200};},
  objectives:[
    objective('Identifier 10.20.0.50 comme première source sur fw01.',L=>flowProof(L)&&seen(L,'flows','fw01').count>0),
    objective('Activer sFlow à 1 sur 256 sur sw-stade01.',L=>L.collectors['sw-stade01'].enabled&&L.collectors['sw-stade01'].protocol==='sFlow'&&L.collectors['sw-stade01'].sampling===256),
    objective('Appliquer 70 % et 85 % au contrôle de lien fw01.',L=>svc(L,'fw01/link').warning===70&&svc(L,'fw01/link').critical===85),
    objective('Collecter une observation spécifique au commutateur du stade.',L=>seen(L,'flows','sw-stade01')?.count>0),
    objective('Consigner la source, la destination et le point de collecte dans flux-sauvegarde.',L=>{
      const r=L.notes['flux-sauvegarde'];return r?.topic==='investigation'&&['10.20.0.50','198.51.100.40','fw01'].every(s=>r.body.includes(s));
    })
  ],
  hints:[
    'Entre dans Flux réseau et choisis un exportateur unique. Garde le tri par octets.',
    'Applique le filtre fw01, 15 minutes, source. Une vue combinée peut additionner des observations du même trajet.',
    'Configure sw-stade01 en sFlow à 256 puis applique un filtre sur cet exportateur pour relever un lot.',
    'Configure les deux limites du service fw01/link et crée la note flux-sauvegarde dans le Carnet.'
  ],
  solutionSteps:[
    'Filtre fw01 sur 15 minutes. Regroupe par source et classe par octets. Vérifie le couple 10.20.0.50 → 198.51.100.40 dans les enregistrements.',
    'Active l’export sFlow du stade, ratio 1/256. Applique un filtre sw-stade01 sur sa fenêtre de 15 minutes.',
    'Configure fw01/link à 70/85 %. Ajoute la note flux-sauvegarde avec preuve de flux et action proposée.'
  ],
  solve(L){
    run(L,'nfdump -R /var/cache/nfdump/fw01 -s srcip/bytes -n 10');
    act(L,'collector',{host:'sw-stade01',protocol:'sFlow',sampling:256,enabled:true});
    run(L,'nfdump -R /var/cache/nfdump/sw-stade01 -s srcip/bytes -n 10');
    config(L,'fw01/link',{warning:70,critical:85});
    note(L,'flux-sauvegarde','investigation','Volume de sauvegarde','Sur fw01, 10.20.0.50 vers 198.51.100.40 arrive en tête sur 15 minutes. Vérifier la concurrence avec la billetterie, puis convenir d’un décalage de lot avec Quentin.');
  }
}),
mission(6,'Une alerte qui mérite un appel','Avancé',27,'rules',{
  brief:`<p>Hugo reçoit plusieurs messages pendant la même panne de paiement. La file de paiement est franchement dégradée et le lien du stade produit un symptôme séparé. Tu dois faire partir une notification ciblée, vérifier son escalade et prendre en charge le cas sans effacer le signal.</p>
  ${article('Contrat de notification','<p>Crée <code>paiement-match</code> pour <code>web01/queue</code> en CRITICAL. La condition doit durer 120 secondes. La destination initiale est Plateforme, la période <code>match</code>, l’escalade vers DSI au bout de 300 secondes après le premier envoi. Inscris une action immédiate : vérifier les nouvelles tentatives de paiement et la disponibilité du prestataire.</p><p>La notification d’origine sur <code>web01/cpu</code> se nomme <code>cpu-bavard</code>. Elle est activée dans le scénario. Désactive-la en conservant le contrôle et son historique. Le CPU peut aider à diagnostiquer la panne, tandis que la file représente le symptôme opérationnel choisi dans cet atelier.</p>')}
  ${article('Vérification contrôlée','<p>Le calendrier de départ se situe pendant le match. Avance d’abord assez pour que l’envoi initial soit visible. Lis le destinataire, la cible et l’instruction. Avance jusqu’à l’escalade et vérifie dans les journaux qu’elle a été adressée à DSI. Puis acquitte le contrôle de file en mode persistant. Observe que la métrique et l’état Critique restent présents.</p><p>Une astreinte réelle doit avoir un titulaire joignable, un suppléant et un canal de secours. La règle volontairement testée ici donne à l’équipe une trace de l’étape qui a effectivement envoyé l’appel. Le test doit rester borné à la simulation.</p>')}`,
  setup(L){
    L.conditions['web01/queue']={delta:160,since:L.now};
    A.act(L,'rule',{id:'cpu-bavard',target:'web01/cpu',state:'WARNING',hold:0,period:'24x7',team:'Plateforme',escalate:'',escalateAfter:0,runbook:'Consulter le graphe CPU.'});
  },
  objectives:[
    objective('Créer paiement-match avec cible web01/queue, CRITICAL, 120 s et période match.',L=>checkRule(L,'paiement-match',{target:'web01/queue',state:'CRITICAL',hold:120,period:'match',enabled:true})),
    objective('Router vers Plateforme puis DSI après 300 s avec une consigne exploitable.',L=>checkRule(L,'paiement-match',{team:'Plateforme',escalate:'DSI',escalateAfter:300})&&L.rules['paiement-match'].runbook.length>=30),
    objective('Désactiver cpu-bavard en conservant la mesure CPU.',L=>L.rules['cpu-bavard'].enabled===false&&svc(L,'web01/cpu').enabled),
    objective('Constater un envoi et une escalade temporisée dans le journal.',L=>{
      const events=L.ev.filter(e=>e.kind==='notification'&&e.message.endsWith(': paiement-match'));
      const first=events.find(e=>e.source==='Plateforme'&&e.message.startsWith('Notification'));
      const second=events.find(e=>e.source==='DSI'&&e.message.startsWith('Escalade'));
      return !!first&&!!second&&second.time-first.time>=300;
    }),
    objective('Acquitter la file critique (sticky) après vérification de l’escalade.',L=>{
      const a=svc(L,'web01/queue').ack;return svc(L,'web01/queue').hard==='CRITICAL'&&A.ackActive(a,L.now)&&a.sticky&&a.time>=L.alerts['paiement-match']?.escalated;
    })
  ],
  hints:[
    'Ancre l’appel sur la file de paiement, le symptôme retenu. La règle CPU peut rester disponible en configuration désactivée.',
    'La période match contrôle les envois. Les seuils du service et les tentatives contrôlent l’état confirmé.',
    'Après création, avance de trois minutes puis de cinq minutes. Lis les deux événements sous Règles d’alerte.',
    'Acquitte la file seulement après l’escalade, avec « Sticky » coché et un commentaire qui nomme l’intervenant.'
  ],
  solutionSteps:[
    'Désactive cpu-bavard. Ajoute paiement-match avec cible web01/queue, CRITICAL, persistance 120 s, période match et première équipe Plateforme.',
    'Ajoute une escalade DSI à 300 s et le runbook « Vérifier les nouvelles tentatives et la disponibilité du prestataire de paiement ».',
    'Avance de 450 s. Vérifie les deux événements, puis acquitte web01/queue en mode sticky.'
  ],
  solve(L){
    act(L,'rule',{...L.rules['cpu-bavard'],enabled:false});
    rule(L,{id:'paiement-match',target:'web01/queue',hold:120,period:'match',team:'Plateforme',escalate:'DSI',escalateAfter:300,
      runbook:'Vérifier les nouvelles tentatives et la disponibilité du prestataire de paiement.'});
    wait(L,450);
    act(L,'ack',{id:'web01/queue',text:'Quentin vérifie le PSP après escalade à Karim.'});
  }
}),
mission(7,'Présenter le risque de capacité','Avancé',28,'capacity/srv-fichiers01%2Fdisk',{
  brief:`<p>Karim prépare l’arbitrage d’infrastructure du mois prochain. La direction veut une lecture du niveau de service de la billetterie et de la capacité des partages. Quentin garde une vue technique distincte pour les investigations. Les mesures doivent pouvoir être retrouvées depuis les deux tableaux.</p>
  ${article('Objectifs et publics','<p>Sur la billetterie publique, ajoute <code>billets-latence</code> : 95 % des observations de latence au plus à 500 ms, fenêtre de 30 jours, responsable Plateforme. Conserve l’objectif existant de succès. Le panneau Objectifs de service montre les deux indicateurs. Dans la revue, explique qu’un taux de succès peut tenir alors que la latence dépasse l’objectif.</p><p>Crée <code>revue-direction</code> pour la direction sur 720 heures, avec Objectifs de service, Tendances de capacité et Suivi opérationnel. Ajoute Principaux émetteurs et Couverture de collecte à <code>exploitation</code>, sans retirer Santé des contrôles ni Incidents confirmés.</p>')}
  ${article('Chiffrage et décision','<p>Mesure <code>srv-fichiers01/disk</code> sur 30 jours, garde-fou opérationnel de 85 %, délai de mise en service de 90 jours. Le scénario donne une pente proche de 0,22 point par jour. Compare la projection à la marge d’achat et indique ce que la pente suppose. Passe le bilan en revue avec Sofiane si l’échantillon continue à dériver.</p><p>Consigne la conclusion sous <code>stockage-90j</code>, catégorie Capacité, avec le garde-fou de 85 %, le délai de 90 jours et au moins un indicateur (pente ou p95). Ajoute la prochaine vérification. La projection est un horizon conditionnel, sensible à la croissance, aux campagnes et aux politiques de rétention.</p>')}`,
  objectives:[
    objective('Définir l’objectif billets-latence à 95 % sous 500 ms sur 30 jours.',L=>{
      const s=L.slos['billets-latence'];return s?.host==='web01'&&s.goal===95&&s.window===30&&s.type==='latency'&&s.limit===0.5&&s.owner==='Plateforme'&&A.sloReport(L,s).total>0;
    }),
    objective('Publier revue-direction, 720 h, avec SLO, capacité et suivi.',L=>{
      const d=L.boards['revue-direction'];return d?.audience==='direction'&&d.horizon===720&&['slo','capacity','work'].every(k=>d.panels.includes(k));
    }),
    objective('Enrichir exploitation en conservant les contrôles et les incidents.',L=>['health','incidents','coverage','flows'].every(k=>L.boards.exploitation.panels.includes(k))),
    objective('Évaluer le stockage de srv-fichiers01 sur 30 j, garde-fou 85 %, délai 90 j.',L=>{
      const r=seen(L,'capacity','srv-fichiers01/disk');return r?.days===30&&r.limit===85&&r.lead===90&&r.daysUntil>0;
    }),
    objective('Consigner le risque et la marge dans la note stockage-90j.',L=>{
      const r=L.notes['stockage-90j'];return r?.topic==='capacity'&&/85/.test(r.body)&&/90/.test(r.body)&&/pente|p95/i.test(r.body);
    })
  ],
  hints:[
    'Le filtre de Capacité propose la période, le garde-fou et le délai. Clique sur Calculer pour produire le relevé.',
    'Le SLO porte sur un ratio d’observations sous une borne instrumentée. Choisis l’indicateur de latence dans Objectifs de service.',
    'Crée une vue direction avec une fenêtre de 720 h. La fenêtre propre au SLO reste définie dans sa fiche.',
    'Dans le carnet, fige les hypothèses, la décision et la date de révision sous l’identifiant demandé.'
  ],
  solutionSteps:[
    'Ajoute billets-latence, web01, 95 %, 30 jours, latence à 500 ms, propriétaire Plateforme.',
    'Crée revue-direction, public Direction, 720 h, panneaux Objectifs de service, Tendances de capacité et Suivi opérationnel. Sur exploitation, ajoute les flux.',
    'Ouvre Capacité sur srv-fichiers01/disk. Renseigne 30 j, 85 % et 90 j, puis calcule.',
    'Enregistre stockage-90j avec un résultat chiffré, l’hypothèse de pente et la prochaine mesure.'
  ],
  solve(L){
    act(L,'slo',{id:'billets-latence',host:'web01',title:'Latence billetterie',goal:95,window:30,type:'latency',limit:0.5,owner:'Plateforme'});
    act(L,'dashboard',{id:'revue-direction',title:'Revue de service Aurora',audience:'direction',horizon:720,panels:['slo','capacity','work']});
    act(L,'dashboard',{...L.boards.exploitation,panels:['health','incidents','coverage','flows']});
    run(L,'monctl capacity srv-fichiers01/disk 30 85 90');
    note(L,'stockage-90j','capacity','Stockage et délai d’achat','Au garde-fou 85 %, la pente proche de 0,22 point/jour laisse environ 90 jours. Ouvrir le chiffrage maintenant et vérifier le p95 dans une semaine.');
  }
}),
mission(8,'Finale · la billetterie en soirée','Avancé',40,'dashboard',{
  brief:`<p>Samedi, soirée de match. Léa suit les appels, Sofiane a les accès réseau et Karim assure la décision d’escalade. La billetterie cumule lenteur HTTPS, file de paiement et collision avec un transfert de sauvegarde. mon01 reste accessible. Tu dois laisser un système de mesure exploitable et une passation qui hiérarchise les actions.</p>
  ${article('Première lecture','<p>Depuis mon01, confirme le défaut HTTPS par un plugin et relève le classement IPFIX de <code>fw01</code> par source. Le lien du stade présente un incident de perte de paquets qui doit inhiber les notifications de <code>web01/ping</code>. Garde ce ping actif. Le contrôle amont de référence est <code>sw-stade01/loss</code>.</p><p>Le relais de Paris répond sur <code>api-paris01:9187/metrics</code>. Rattache-le au job <code>relais-paris</code>, collecte toutes les 30 secondes, et vérifie son <code>up</code>. La présence du relais dans le jeu de métriques permet à Quentin de comparer les instances lorsqu’il examine la latence.</p>')}
  ${article('Astreinte et décision','<p>Crée la règle <code>billetterie-live</code> sur <code>web01/http</code> en CRITICAL avec 90 secondes de persistance, Plateforme en première ligne, période match et DSI en escalade à 300 secondes. Le runbook oriente vers la file de paiement et le prestataire. Avance l’horloge pour constater le premier envoi avant d’acquitter le contrôle. Garde son état et sa tendance consultables.</p><p>Prépare un tableau <code>soir-match</code> de type exploitation sur 6 heures. Il doit présenter les incidents, les principaux émetteurs, les objectifs de service et la couverture de collecte. La note <code>passation-match</code> doit citer la sauvegarde, le relais Paris, Plateforme et le lien du stade. Donne à chaque équipe un signal de retour à la normale qu’elle peut vérifier au prochain point.</p>')}
  ${article('Contraintes','<p>Garde les contrôles actifs et les périmètres séparés. Une hausse de bande passante n’explique pas à elle seule chaque erreur de paiement. Observe l’ordre des événements, vérifie les mesures auprès des propriétaires des services et établis un prochain point de décision. La simulation évalue tes preuves techniques et la configuration résultante.</p>')}`,
  setup(L){
    L.conditions['web01/http']={delta:890,since:L.now-2400,errorRatio:0.05};
    L.conditions['web01/queue']={delta:175,since:L.now-2400};
    L.conditions['sw-stade01/loss']={delta:8,since:L.now-1000};
    L.conditions['fw01/link']={delta:58,since:L.now-2700};
  },
  objectives:[
    objective('Corroborer le défaut HTTPS et identifier la première source IPFIX sur fw01.',L=>seen(L,'plugin','check_http/web01')?.code===2&&flowProof(L)),
    objective('Appliquer la dépendance sw-stade01/loss en gardant web01/ping actif.',L=>{
      const s=svc(L,'web01/ping');return s.enabled&&s.mode==='active'&&s.dependency==='sw-stade01/loss'&&!!A.suppression(L,s);
    }),
    objective('Collecter api-paris01:9187 à 30 s et relever up pour relais-paris.',L=>{
      const t=L.targets['api-paris01:9187'];return t?.enabled&&t.path==='/metrics'&&t.interval===30&&t.job==='relais-paris'&&seen(L,'prom','up{job="relais-paris"}')?.size===1;
    }),
    objective('Configurer billetterie-live et observer l’envoi à Plateforme.',L=>checkRule(L,'billetterie-live',{
      target:'web01/http',state:'CRITICAL',hold:90,period:'match',team:'Plateforme',escalate:'DSI',escalateAfter:300,enabled:true
    })&&L.rules['billetterie-live'].runbook.length>=25&&L.alerts['billetterie-live']?.sent!=null),
    objective('Acquitter HTTPS après l’envoi en conservant l’état CRITICAL.',L=>{
      const s=svc(L,'web01/http');return s.hard==='CRITICAL'&&A.ackActive(s.ack,L.now)&&s.ack.time>=L.alerts['billetterie-live']?.sent;
    }),
    objective('Créer soir-match en exploitation avec incidents, flux, SLO et couverture sur 6 h.',L=>{
      const d=L.boards['soir-match'];return d?.audience==='operations'&&d.horizon===6&&['incidents','flows','slo','coverage'].every(p=>d.panels.includes(p));
    }),
    objective('Préparer la note passation-match avec source, relais et responsables.',L=>{
      const r=L.notes['passation-match'];return r?.topic==='handoff'&&['10.20.0.50','api-paris01','Plateforme','sw-stade01'].every(p=>r.body.includes(p));
    })
  ],
  hints:[
    'D’abord, vérifie qu’il existe deux preuves distinctes pour le symptôme utilisateur et la charge réseau.',
    'Configure les dépendances avant l’alerte. La dépendance concerne le ping et laisse le symptôme HTTPS indépendant.',
    'Inscris la cible de Paris. Configure la règle d’alerte, laisse-la persister et observe le premier envoi avant d’acquitter.',
    'Le tableau et le carnet clôturent la passation. Conserve une même fenêtre et des liens vers les signaux techniques.'
  ],
  solutionSteps:[
    'Exécute le plugin HTTP sur web01 et applique la vue de flux source sur fw01. Confirme 10.20.0.50 en tête.',
    'Configure web01/ping avec dépendance sw-stade01/loss. Ajoute api-paris01:9187 au job relais-paris toutes les 30 s. Exécute <code>up{job="relais-paris"}</code>.',
    'Ajoute billetterie-live avec les délais 90 s et 300 s, la période match, Plateforme et DSI. Avance de 120 s, relève l’envoi et acquitte web01/http.',
    'Crée soir-match sur 6 h avec les quatre panneaux. Rédige passation-match et précise la prochaine vérification de chaque équipe.'
  ],
  solve(L){
    run(L,'check_http -H web01 -w 0.35 -c 0.75','nfdump -R /var/cache/nfdump/fw01 -s srcip/bytes -n 10');
    config(L,'web01/ping',{dependency:'sw-stade01/loss'});
    act(L,'target',{host:'api-paris01',port:9187,job:'relais-paris',path:'/metrics',interval:30});
    rule(L,{id:'billetterie-live',target:'web01/http',hold:90,period:'match',team:'Plateforme',escalate:'DSI',escalateAfter:300,
      runbook:'Contrôler la file de paiement et joindre le prestataire si elle continue de croître.'});
    wait(L,120);
    run(L,`promtool query instant http://prom:9090 'up{job="relais-paris"}'`);
    act(L,'ack',{id:'web01/http',text:'Plateforme prend la main sur le parcours de paiement.'});
    act(L,'dashboard',{id:'soir-match',title:'Point opérationnel du match',audience:'operations',horizon:6,panels:['incidents','flows','slo','coverage']});
    note(L,'passation-match','handoff','Passation au point de 21 h','10.20.0.50 domine les flux sur fw01. Réseau vérifie sw-stade01 et la perte. Plateforme compare les erreurs de la billetterie au relais api-paris01 et vérifie la décroissance de la file de paiement.');
  }
})
];
const clapi='centreon -u admin -p atelier';
const plugins='/usr/lib/nagios/plugins/';
const prom=(expression)=>"curl -fsS -G --data-urlencode 'query="+expression+"' http://prom:9090/api/v1/query";
const terminal = {
  1: [
    'getent hosts web01',
    plugins+'check_ping -H web01 -w 100,20% -c 300,60%',
    plugins+'check_tcp -H web01 -p 443 -w 0.1 -c 0.3',
    plugins+'check_http -H web01 -S -C 30,14',
    plugins+'check_load -w 5,4,3 -c 10,8,6',
    'systemctl status centengine',
    clapi+' -o INSTANCE -a SHOW',
    clapi+' -o HOST -a SHOW | grep web01',
    clapi+' -o SERVICE -a SHOW | grep http',
    clapi+' -o SERVICE -a SETPARAM -v "web01;http;check_command_arguments;!0.3!0.65"',
    clapi+' -o SERVICE -a SETPARAM -v "web01;http;max_check_attempts;3"',
    clapi+' -o SERVICE -a SETPARAM -v "web01;http;normal_check_interval;2"',
    clapi+' -o SERVICE -a SETPARAM -v "web01;http;retry_check_interval;1"',
    clapi+' -a APPLYCFG -v Central',
    'sleep 120',
    plugins+'check_http -H web01 -S -w 0.3 -c 0.65',
    'echo $?',
    'journalctl -u centengine --since "3 min ago" --no-pager | grep "web01.*http"',
    clapi+' -o RTACKNOWLEDGEMENT -a ADD -v "SVC;web01,http;Léa informée, vérification billetterie en cours;2;1;1"',
    clapi+' -o RTACKNOWLEDGEMENT -a SHOW -v "SVC;web01,http"'
  ],
  2: [
    'getent hosts fw01',
    'ss -ulnp',
    'systemctl status snmptrapd',
    'journalctl -u snmptrapd --since "15 min ago"',
    'cat /etc/snmp/snmp.conf',
    'snmptranslate -On SNMPv2-MIB::sysName.0',
    'snmpget -v2c -c aurora-read-lab fw01 sysName.0',
    plugins+'check_snmp -H fw01 -P 2c -C aurora-read-lab -o .1.3.6.1.2.1.1.5.0',
    'snmptranslate -On IF-MIB::ifHCInOctets',
    'snmpwalk '+snmp3+' fw01 IF-MIB::ifXTable',
    'snmpbulkwalk '+snmp3+' fw01 IF-MIB::ifHCInOctets',
    'snmpget '+snmp3+' fw01 IF-MIB::ifHCInOctets.1 IF-MIB::ifHCOutOctets.1',
    'snmpwalk -v3 -l authPriv -u mon-read -a SHA -A atelier-auth -x AES -X atelier-priv fw01 IF-MIB::ifHCInOctets',
    clapi+' -o HOST -a SETPARAM -v "fw01;snmp_version;3"',
    clapi+' -a APPLYCFG -v Central',
    'sleep 30',
    'snmpget '+snmp3+' fw01 IF-MIB::ifHCInOctets.1 IF-MIB::ifHCOutOctets.1',
    'journalctl -u centengine --since "3 min ago"',
    'snmptranslate -On IF-MIB::ifHCOutOctets.1',
    'snmpget '+snmp3+' -On fw01 IF-MIB::ifHCOutOctets.1'
  ],
  4: [
    'getent hosts api-paris01',
    'curl -fsS http://api-paris01:9187/metrics | grep "^# TYPE"',
    plugins+'check_tcp -H api-paris01 -p 9187 -w 0.1 -c 0.3',
    'systemctl status prometheus',
    'curl -fsS http://prom:9090/api/v1/targets',
    'cat /etc/prometheus/prometheus.yml > /tmp/prometheus.before.yml',
    'cat /tmp/prometheus.before.yml',
    'printf \'  - job_name: relais-paris\\n    metrics_path: /metrics\\n    scrape_interval: 30s\\n    static_configs:\\n      - targets: ["api-paris01:9187"]\\n\' >> /etc/prometheus/prometheus.yml',
    'printf \'groups:\\n  - name: billetterie\\n    rules:\\n      - alert: RelaisParisDown\\n        expr: up{job="relais-paris"} == 0\\n        for: 2m\\n\' > /etc/prometheus/atelier.rules.yml',
    'cat /etc/prometheus/atelier.rules.yml',
    'promtool check rules /etc/prometheus/atelier.rules.yml',
    'promtool check config /etc/prometheus/prometheus.yml',
    'curl -fsS -X POST http://prom:9090/-/reload',
    'curl -fsS http://prom:9090/api/v1/rules',
    'journalctl -u prometheus --since "5 min ago"',
    'sleep 120',
    'curl -fsS http://prom:9090/api/v1/targets',
    prom('up{job="relais-paris"}'),
    prom(errors),
    prom(p95),
    "curl -fsS 'http://prom:9090/api/v1/query?query=up'"
  ],
  5: [
    'date +%s',
    'ss -ulnp | grep 2055',
    'systemctl status nfcapd',
    'ls -l /var/cache/nfdump',
    'nfdump -R /var/cache/nfdump -s ip/bytes -n 10',
    'nfdump -R /var/cache/nfdump/fw01 -s srcip/bytes -n 10',
    "nfdump -R /var/cache/nfdump/fw01 -c 10 'dst port 443'",
    'nfdump -R /var/cache/nfdump/fw01 -s dstip/bytes -n 10',
    'getent hosts sw-stade01',
    'sfcapd -D -p 6343 -I sw-stade01 -S 1 -w /var/cache/nfdump/sw-stade01',
    'ss -ulnp | grep 6343',
    'sleep 60',
    'nfdump -R /var/cache/nfdump/sw-stade01 -s srcip/bytes -n 10',
    clapi+' -o HOST -a ADD -v "sonde-flux01;Sonde de flux;10.20.0.46;generic-host;Central;"',
    clapi+' -o HOST -a APPLYTPL -v sonde-flux01',
    clapi+' -o SERVICE -a ADD -v "sonde-flux01;ping;ping"',
    clapi+' -o SERVICE -a SETPARAM -v "fw01;link;check_command_arguments;!70!85"',
    clapi+' -a APPLYCFG -v Central',
    'sudo systemctl restart centengine',
    'systemctl status centengine',
    'sleep 60',
    'journalctl -u centengine --since "5 min ago" | grep fw01',
    'monctl note flux-sauvegarde investigation "Volume de sauvegarde" "Sur fw01, 10.20.0.50 vers 198.51.100.40 arrive en tête sur 15 minutes. Confirmer le créneau du lot avec son propriétaire avant de le décaler."',
    clapi+' -o SERVICE -a SHOW -v "fw01;link"'
  ]
};
for (const lab of G.LABS) {
  const script=terminal[lab.n];
  if (!script) continue;
  lab.solution={mon01:script.join('\n')};
  lab.brief += article('Parcours terminal',{
    1:'<p>Sur mon01, le compte CLAPI de l’atelier est <code>admin</code>, mot de passe <code>atelier</code>. Le poller <code>Central</code> utilise une unité de 30 secondes. Le modèle HTTPS reçoit les seuils en secondes dans <code>check_command_arguments</code>, séparés par des points d’exclamation. Vérifie aussi le certificat avec <code>check_http -S -C 30,14</code>. L’acquittement passe par l’objet temps réel <code>RTACKNOWLEDGEMENT</code> de CLAPI (sticky à 2, notification à 1, persistant à 1) et s’applique sans export de configuration.</p>',
    2:'<p>Compare WALK et BULKWALK puis déploie la version SNMP du poller Central avec CLAPI. Le compte fictif de fw01 accepte SHA-256 et SHA pour comparer les deux syntaxes.</p>',
    4:'<p>Le serveur <code>prom:9090</code> accepte le rechargement HTTP. Ajoute le job à <code>/etc/prometheus/prometheus.yml</code> et une règle <code>RelaisParisDown</code> dans <code>/etc/prometheus/atelier.rules.yml</code> avec une attente de deux minutes. Après le rechargement, vérifie les règles, les cibles et les séries via l’API.</p>',
    5:'<p>Les captures des deux exportateurs sont rangées dans des répertoires distincts sous <code>/var/cache/nfdump</code>. Pour vérifier le déploiement CLAPI du poller Central, ajoute aussi la sonde de contrôle <code>sonde-flux01</code> à <code>10.20.0.46</code> et son service ping. Côté stade, démarre le collecteur <code>sfcapd</code> sur UDP/6343 avec le répertoire de <code>sw-stade01</code> : le commutateur exporte déjà 1 paquet sur 256. Le carnet reste une action propre à l’atelier (<code>monctl note</code>).</p>'
  }[lab.n]);
  lab.hints.push({
    1:'Sur mon01, le poller Central utilise une unité de 30 secondes. Déploie les SETPARAM avec APPLYCFG avant de mesurer les tentatives.',
    2:'HOST SETPARAM modifie snmp_version. Déploie la configuration du poller après tes lectures GET, WALK et BULKWALK.',
    4:'Ajoute le job dans scrape_configs, valide les règles et la configuration avec promtool, puis recharge via POST sur /-/reload.',
    5:'Utilise -s srcip/bytes sur chaque sous-répertoire. Le classement ip/bytes agrège les deux extrémités. sfcapd -D -p 6343 -w /var/cache/nfdump/sw-stade01 démarre la réception sFlow.'
  }[lab.n]);
}
})(typeof window !== 'undefined' ? window : globalThis);
