(function (G) {
'use strict';
const X=G.SUP;
const titles=[
  ['premier-controle','Premier contrôle','Confirmer le défaut HTTPS et transmettre sa prise en charge.'],
  ['index-transit','Index de transit','Identifier les compteurs d’interface et appliquer SNMPv3.'],
  ['fraicheur','Résultat frais','Rétablir la collecte passive et maîtriser l’instabilité.'],
  ['relais-paris','Relais mesuré','Collecter le relais parisien et évaluer débit, erreurs et latence.'],
  ['point-observation','Point d’observation','Attribuer le volume IPFIX à la sauvegarde et préparer sFlow.'],
  ['appel-utile','Appel utile','Tester l’envoi à l’astreinte et l’escalade sur la file.'],
  ['marge','Marge de capacité','Publier des tableaux ciblés et chiffrer une décision de capacité.'],
  ['soir-match','Astreinte de match','Confirmer l’incident de billetterie et organiser la passation.']
];
G.COURSE={
  termBanner:'mon01 · Collecteur de supervision Aurora · aide : help',
  ach:titles.map(([id,t,d])=>['supervision-'+id,t,d]),
  missionAch:Object.fromEntries(titles.map(([id],i)=>['supervision-'+(i+1),'supervision-'+id]))
};
const say=(t,b)=>({k:'say',t,b});
const quiz=(q,o,a,e,attempt=false)=>({k:'quiz',q,o,a,e,try:attempt});
const game=(g,t,b,opts={})=>({k:'game',g,t,b,opts});
const match=(t,pairs)=>game('match',t,'Associe chaque constat à son interprétation.',{pairs});
const sort=(t,cats,items)=>game('sort',t,'Classe les observations selon leur rôle.',{cats,items});
const mission=(n,t,b)=>({k:'mission',lab:'supervision-'+n,t,b});
const explore=(n,t,b,goal,c,app='mon')=>({k:'explore',lab:'supervision-'+n,console:app,t,b,goal:{t:goal,c}});
const chapter=(n,title,mins,pitch,learn,scenes,cards,pts)=>({
  id:'c'+n,name:n===0?'Prologue':n===11?'Finale':'Chapitre '+n,title,mins,pitch,learn,scenes:[...scenes,{k:'recap',pts}],cards
});
const opened=(L,page)=>L.ui.route===page||L.ui.graf===page;
const cfg=body=>'<pre class="cfgx"><code>'+body.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</code></pre>';
const ref=(url,name)=>'<p class="tip">Référence&nbsp;: <a href="'+url+'">'+name+'</a>.</p>';

G.CHAPTERS=[
chapter(0,'La billetterie répond-elle ?',10,
  'Le premier signal arrive du guichet, alors que le serveur répond encore au ping.',
  ['Décrire un service à partir du parcours utilisateur','Distinguer observation, vérification et décision','Relier les signaux aux propriétaires de la chaîne'],[
  say('Samedi, portes ouvertes',`<p>Paris, samedi 12 décembre 2026, 20 h 30. Léa ouvre un ticket à la demande du responsable des guichets. La page affiche les places disponibles, mais plusieurs paiements restent en attente. Thomas entend déjà parler de « réseau lent ». Quentin se connecte à <code>mon01</code> (10.20.0.45), le collecteur Centreon hébergé au siège. Le dernier ping de <code>web01</code> est vert.</p>
  <p>Cette première mesure répond à une seule question : depuis mon01, le serveur répond-il à un échange ICMP ? L’histoire qui intéresse Karim, DSI d’Aurora, commence plus loin : « Les spectateurs peuvent-ils réserver, payer et recevoir leur billet avant de se présenter au stade ? » Pour répondre, il faut définir un parcours, ses dépendances et la personne qui peut agir sur chacune d’elles.</p>
  <div class="tip">Dans ce cours, le temps simulé avance lorsque tu le demandes. Le terminal et la console modifient la même mission. Utilise cette horloge pour reproduire des délais de contrôle, pas pour accélérer une opération sur une infrastructure réelle.</div>`),
  quiz('Quel premier résultat rapprocherais-tu du signal des guichets ?',[
    'Le temps de résolution DNS de billetterie.aurora.fr depuis mon01','L’état opérationnel des ports du commutateur du stade','Un test automatique qui rejoue une réservation, ou le taux de transactions abouties'],
    2,'Le test qui rejoue une réservation et le taux de transactions mesurent le service tel que le guichet le vit. Ce test automatique, lancé à intervalle régulier depuis un point choisi, s’appelle un <b>parcours synthétique</b>. DNS et ports expliquent ensuite le défaut, une fois que les signaux orientent vers le réseau.',true),
  say('Le contrat d’observation',`<p>Superviser consiste à produire un verdict régulier sur un objet connu : disponibilité d’un service, état d’un port, fraîcheur d’un résultat ou saturation d’une file. L’observabilité désigne la capacité d’expliquer ce qui se passe à partir des signaux disponibles, y compris lorsque la cause n’a pas été prédéfinie. La gravité d’un ticket dépend du parcours affecté, de son public et du moment.</p>
  <p>Au tableau, Léa écrit « la réservation n’aboutit pas ». Tu ajoutes l’heure, le nombre de guichets concernés et l’étape bloquée. Sofiane pointe <code>fw01</code>, le PA-3410 sur le chemin, et le commutateur du stade. Quentin ajoute le backend de billetterie, la file de paiement et le prestataire. La chaîne sert de carte pour choisir un test, puis de structure pour communiquer quand plusieurs équipes enquêtent en parallèle.</p>
  <p>Un signal doit porter son périmètre et son point de collecte. Un contrôle en DMZ, un contrôle depuis Internet et un contrôle depuis un guichet voient des chemins distincts. Pour éviter qu’une seule panne éteigne toutes les preuves, garde au moins un contrôle indépendant du chemin mesuré et rends les lacunes de collecte visibles.</p>`),
  say('Hôte, service et poller',`<p>Dans l’outil de supervision, <code>web01</code> est un <b>hôte</b> : une machine ou un équipement qu’on surveille. Chaque vérification posée sur cet hôte est un <b>service</b>, nommé <code>hôte/contrôle</code> : <code>web01/ping</code> teste la réponse ICMP, <code>web01/http</code> la page HTTPS, <code>web01/queue</code> la file de paiement. Un même hôte porte donc plusieurs services, chacun avec son propre état.</p>
  <p>Le moteur qui lance ces contrôles à intervalle régulier s’appelle le <b>poller</b> (le collecteur). Chez Aurora, c’est <code>mon01</code> : s’il tombe, plus aucune mesure n’arrive.</p>`),
  say('Deux consoles sur mon01',`<p>Aurora utilise deux outils libres très répandus. <b>Centreon</b> planifie les contrôles et affiche leurs états. <b>Grafana</b> dessine les courbes, les tableaux de bord et gère l’astreinte. Les deux s’ouvrent dans le navigateur de la mission, avec un menu à gauche.</p>
  <div class="idgrid"><div><b>Centreon › Supervision</b><span>Statut des ressources (état de chaque service), Dépendances, Plages de maintenance, Journal d’évènements.</span></div><div><b>Centreon › Configuration</b><span>Hôtes, Services, Notifications, Équipements SNMP, Collecteurs.</span></div><div><b>Grafana › Explorer</b><span>Métriques : interroger les séries mesurées.</span></div><div><b>Grafana › IRM</b><span>Gestion des incidents (<i>Incident Response Management</i>) : astreinte, incidents et Carnet de suivi.</span></div></div>
  <p>Chaque menu sera expliqué au chapitre qui s’en sert. Le bouton « Avancer l’horloge », en haut de la console, fait avancer le temps simulé.</p>`),
  explore(1,'Ouvrir l’inventaire', 'La mission s’ouvre sur la fiche de web01. Retrouve la machine de collecte dans l’inventaire.','Ouvre la fiche de mon01 depuis Hôtes.',L=>opened(L,'hosts/mon01')),
  say('Quoi mesurer à Aurora',`<p>Sur le parcours de paiement, relève le nombre de requêtes, leurs erreurs et leur durée. Sur le relais de Paris, surveille aussi les redirections, les timeouts et la file. Pour les ressources, choisis les symptômes d’épuisement : mémoire disponible, attente disque, perte sur les liens et attente CPU. Un domaine critique mérite un test de bout en bout et un contrôle ciblé sur ses dépendances les plus fragiles.</p>
  <p>Chaque mesure utile a une fiche : unité, source, fréquence, propriétaire et règle de décision. Un résultat HTTP 200 peut coexister avec une transaction refusée. Une mesure de paiement doit choisir ce qui constitue un bon résultat et traiter explicitement les refus légitimes. Distingue les tentatives, les commandes uniques et les opérations réessayées afin de ne pas fausser le dénominateur.</p>
  <p>Pour les terminaux de vente, il est parfois pertinent de comparer les sites pendant les heures de fonctionnement. Un indicateur global étouffe un incident local sous le volume du siège. Un tableau d’exploitation doit donc permettre de passer du service à la zone et de la zone à un signal précis.</p>`),
  match('Choisir le point de mesure',[
    ['Vendeur bloqué après validation du panier','Transaction billetterie'],
    ['Port en défaut sur sw-stade01','État d’interface'],
    ['Les appels du collecteur n’arrivent plus','Santé de collecte'],
    ['Présenter une décision à Karim','Impact, action et responsable']
  ]),
  say('Relier les trois familles de preuves',`<p>Une métrique résume une valeur dans le temps. Un journal décrit un événement avec sa source, son heure, son niveau et des champs structurés. Une trace suit une requête entre composants grâce à des identifiants de corrélation. Pour une transaction lente, les métriques montrent l’étendue, les journaux aident à dater le début et les traces localisent les étapes qui absorbent le temps.</p>
  <p>Les signaux doivent partager une horloge et des identifiants stables, par exemple un environnement, un service et un site. Garde des étiquettes à valeurs bornées dans les métriques. Les identifiants de commande ou de session sont plus adaptés aux journaux et aux traces, selon la politique de conservation et de confidentialité d’Aurora.</p>
  <p>En fin de cours, tu disposeras d’un tableau d’exploitation pour l’astreinte et d’un tableau compact pour Karim. Tu documenteras la source, la fenêtre et la prochaine décision. Cette structure permet à l’équipe suivante de reprendre l’incident à partir des mêmes preuves.</p>`)
],[
  ['Que prouve un ping réussi depuis mon01 ?', 'La cible répond à ICMP depuis le point de mesure. Le paiement demande un autre contrôle.'],
  ['Qu’est-ce qu’un parcours synthétique ?', 'Un test périodique qui reproduit une action utilisateur représentative depuis un point défini.'],
  ['Quels champs rendent une mesure exploitable ?', 'Périmètre, source, unité, fréquence, horodatage et propriétaire.'],
  ['À quoi sert une trace distribuée ?', 'À suivre les étapes d’une requête entre services corrélés.'],
  ['Quelle machine centralise la supervision chez Aurora ?', 'mon01, à l’adresse 10.20.0.45, au siège.']
],['Un service se décrit par un parcours et des critères de succès.','Un signal vaut pour un point d’observation et un périmètre.','Les métriques, journaux et traces répondent à des questions complémentaires.']),

chapter(1,'USE, RED et signaux d’or',16,
  'Choisis des signaux de ressources et de service pour expliquer deux courbes qui évoluent ensemble.',
  ['Appliquer USE à une ressource','Appliquer RED et les signaux d’or à un service','Définir des unités et des seuils interprétables'],[
  say('Trois questions par ressource',`<p>USE signifie <b>Utilization, Saturation, Errors</b>. Pour chaque ressource, observe la part de capacité occupée, ce qui attend faute de capacité et les erreurs. Pour un lien : débit rapporté à une référence, files ou rejets, erreurs de trame. Pour un disque : temps occupé, profondeur de file et erreurs d’entrées-sorties. Pour un CPU : temps non inactif, tâches prêtes à tourner et événements matériels pertinents.</p>
  <p>Utilisation et saturation vivent à des échelles différentes. Une interface à 45 % sur cinq minutes peut perdre des paquets lors de pointes brèves. Une mémoire presque entièrement utilisée peut contenir un cache récupérable. Choisis une granularité qui capte la dynamique, une durée qui évite les accusations sur une seule valeur et un seuil relié à un effet observable.</p>
  <p>Dans Aurora, le débit d’entrée et celui de sortie ont chacun leur capacité de référence. Sur un lien full-duplex à 1 Gbit/s, une entrée à 600 Mbit/s et une sortie à 400 Mbit/s représentent 60 % et 40 % des capacités directionnelles. Leur somme décrit un volume combiné et ne donne pas une saturation unique de 100 %.</p>`),
  quiz('Quelle mesure te paraît la plus proche d’une saturation de la ressource ?',[
    'Le taux d’utilisation CPU moyen sur une heure','La profondeur de la file de paiement qui monte','Le nombre total de requêtes servies depuis minuit'],
    1,'Une file accumule la demande que la ressource ne traite pas immédiatement. Une moyenne horaire lisse les pointes et un cumul depuis minuit décrit le volume, pas l’attente.',true),
  say('RED et les quatre signaux d’or',`<p>RED décrit un service orienté requêtes : <b>Rate</b> (requêtes par seconde), <b>Errors</b> (débit ou fraction de requêtes en échec), <b>Duration</b> (distribution de latence). Si le trafic dépasse le débit soutenable, la durée augmente avant les refus dans beaucoup de systèmes à file. Il faut prendre la mesure à un point précis, par exemple l’entrée du service, puis interpréter les métriques de dépendance séparément.</p>
  <p>Les quatre signaux d’or sont latence, trafic, erreurs et saturation. La saturation relie le symptôme applicatif aux limites d’un composant. Choisis un indicateur qui porte une action : profondeur de file de paiement, concurrence maximale, espace libre ou pression d’une ressource. Sur un graphique, indique la charge actuelle et la référence précédemment vérifiée.</p>
  <p>Un taux de 2 % se lit avec son volume. Deux erreurs sur cent requêtes produisent la même fraction que deux mille erreurs sur cent mille, avec des conséquences et une incertitude différentes. Conserve le nombre de requêtes et la fraction ensemble. Un système peut compter une tentative à chaque réessai, alors que le métier suit une commande unique.</p>`),
  sort('Choisir la famille de signaux',['USE · Ressource','RED · Service'],[
    ['File d’attente d’un disque',0,'La file représente la saturation du stockage.'],
    ['Réservations par seconde',1,'Le débit porte sur le trafic du service.'],
    ['Latence du parcours de paiement',1,'La durée est vue par la transaction.'],
    ['Trames en erreur',0,'Les erreurs sont attachées à l’interface et à son support.'],
    ['Taux de 5xx du service',1,'La fraction décrit les échecs HTTP du service.'],
    ['Coeurs occupés en proportion',0,'Cette mesure représente l’utilisation du CPU.']
  ]),
  say('Un plugin, un verdict',`<p>Pour tester <code>web01</code>, mon01 lance un petit programme appelé <b>plugin</b>. Chacun vérifie une seule chose, affiche une ligne de diagnostic et rend un <b>code de sortie</b> qui donne l’état :</p>
  <div class="idgrid"><div><b>0 · OK</b><span>Tout va bien.</span></div><div><b>1 · WARNING</b><span>Seuil d’avertissement franchi : enquêter.</span></div><div><b>2 · CRITICAL</b><span>Seuil critique franchi : agir.</span></div><div><b>3 · UNKNOWN</b><span>Le plugin n’a pas pu mesurer (argument faux, cible muette).</span></div></div>
  ${cfg('check_ping -H web01 -w 60,20% -c 120,60%   # ICMP : durée en ms et perte en %\ncheck_tcp -H web01 -p 443                 # le port accepte-t-il une connexion TCP ?\ncheck_http -H web01 -S -w 0.3 -c 0.65     # -S : HTTPS (TLS), seuils en secondes')}
  <p><code>-H</code> désigne l’hôte, <code>-w</code> le seuil Warning, <code>-c</code> le seuil Critical.</p>`),
  game('pick','Lire le verdict d’un plugin','Pour chaque relevé, choisis l’état que rend le plugin.',{rounds:[
    {p:'<code>check_http -H web01 -S -w 0.3 -c 0.65</code> obtient la page en <b>0,98 s</b>.',o:['0 · OK','1 · WARNING','2 · CRITICAL','3 · UNKNOWN'],a:2,w:'0,98 s dépasse le seuil Critical de 0,65 s : code 2.'},
    {p:'Le même plugin obtient la page en <b>0,42 s</b>.',o:['0 · OK','1 · WARNING','2 · CRITICAL','3 · UNKNOWN'],a:1,w:'0,42 s dépasse 0,3 s mais reste sous 0,65 s : zone Warning, code 1.'},
    {p:'<code>check_http -H web01 -S -w 0.3 -c rapide</code> s’arrête sur « argument invalide ».',o:['0 · OK','1 · WARNING','2 · CRITICAL','3 · UNKNOWN'],a:3,w:'Le plugin n’a rien mesuré : c’est UNKNOWN, code 3. Le service web01 n’est pas en cause, la commande l’est.'},
    {p:'<code>check_tcp -H web01 -p 443</code> rend OK. Que prouve ce résultat ?',o:['Le port 443 accepte une connexion TCP','La page HTTPS se charge correctement','Le paiement aboutit'],a:0,w:'check_tcp s’arrête à l’ouverture de la connexion. La page demande check_http -S, et le paiement un parcours complet.'}
  ]}),
  say('De la mesure au contrôle',`<p>Un contrôle mon01 associe un hôte, un profil, une unité et des seuils. Pour le HTTPS de web01, définis d’abord ce qui dégrade la promesse : par exemple, une requête de statut dépassant 650 ms. Utilise Warning comme zone d’enquête avec du temps de manœuvre. L’état Critical doit avoir un sens opérationnel distinct : restauration, bascule contrôlée ou décision d’escalade.</p>
  <p>Les doubles unités sont une source fréquente d’incidents. Dans le simulateur, le profil Web affiche 350 ms et 750 ms par défaut. Le plugin <code>check_http</code> prend des secondes pour ses seuils de durée. Une saisie de 350 vise 350 secondes pour le plugin, alors qu’elle représente 350 millisecondes dans la fiche. Vérifie aussi si le seuil concerne le temps de connexion, le temps de réponse ou une transaction complète.</p>
  ${cfg('check_http -H web01 -w 0.3 -c 0.65\ncheck_ping -H web01 -w 60,20% -c 120,60%\ncentreon -u admin -p atelier -o SERVICE -a SHOW -v "web01;http"')}
  <p>La commande CLAPI <code>centreon</code> lit la configuration enregistrée du service : commande, arguments, intervalles et nombre de tentatives. Les plugins constituent un contrôle depuis mon01 à l’instant présent. Leurs mesures et leurs codes restent distincts de l’état confirmé par le planificateur.</p>`),
  quiz('Une file de paiement grossit alors que le CPU reste à 45 %. Quelle décision est cohérente ?',[
    'Comparer arrivée et vidage de la file, timeouts et prestataire','Ajouter deux vCPU au backend de paiement pour absorber la file','Abaisser le seuil CPU à 40 % pour être alerté plus tôt'],
    0,'La file indique une demande non traitée. Le CPU peut rester bas pendant une attente réseau ou applicative : ajouter des cœurs ou durcir un seuil CPU ne localise pas l’endroit où les transactions attendent.'),
  say('Mesurer les extrêmes correctement',`<p>Une moyenne décrit mal une population à plusieurs régimes. Sur mille requêtes, une poignée de timeouts peut peser sur la moyenne sans déplacer fortement la médiane. Le <b>p95</b> (95<sup>e</sup> centile) est la durée sous laquelle tombent 95 % des requêtes : trie cent requêtes de la plus rapide à la plus lente, la 95<sup>e</sup> donne le p95. Il montre ce que vivent les clients les moins chanceux. Pour un indicateur contractuel exprimé « 95 % sous 500 ms », calcule directement la fraction sous 500 ms si le seuil figure dans les classes instrumentées.</p>
  <p>Compare les répliques avec des intervalles et des unités identiques. Une moyenne des p95 locaux donne un résultat biaisé lorsque leurs volumes diffèrent. Si un service reçoit dix fois plus de requêtes que l’autre, il doit contribuer au dénominateur en proportion. Un histogramme agrégé permettra de recomposer cette distribution au chapitre PromQL.</p>
  <p>Quand tu relies une alerte à un seuil, valide-la sur un exemple passé. Observe sa durée, le coût d’une fausse alerte et le délai maximal pour être utile. Une longue temporisation sur une file très courte peut rater une panne réelle, alors qu’une réaction instantanée à un dépassement de quelques millisecondes peut saturer l’astreinte.</p>`),
  say('Confirmer avant d’alerter',`<p>Un seul résultat critique peut être un hoquet. Quand un contrôle échoue, le poller le relance plus vite (<b>nouvelle tentative</b>, par exemple toutes les 30 s au lieu de 60 s) jusqu’au <b>nombre de tentatives</b> prévu. Pendant ce temps, l’état est <b>SOFT</b> : provisoire. À la dernière tentative identique, il devient <b>HARD</b> : confirmé. Seul l’état HARD déclenche une notification. Un retour à OK est pris en compte tout de suite.</p>
  <p>Exemple avec trois tentatives : 20 h 31 min 00 s, CRITICAL 1/3 (SOFT) ; 31 min 30 s, 2/3 (SOFT) ; 32 min 00 s, 3/3 : HARD CRITICAL.</p>`),
  game('supAttempts','Suivre les tentatives de web01/http','Qualifie chaque mesure à son arrivée : SOFT tant que ce n’est pas confirmé, HARD à la troisième.',{cases:[
    {name:'web01/http',unit:'ms',values:[210,980,990,1010,250],w:300,c:650,k:3,expected:['OK','SOFT CRITICAL','SOFT CRITICAL','HARD CRITICAL','OK'],
      brief:'Trois tentatives critiques consécutives confirment le défaut. Le retour OK est immédiat.'}
  ]}),
  quiz('Le ping répond et le parcours HTTPS expire. Quel test exécuter ensuite ?',[
    'check_tcp -H web01 -p 80','check_ping avec des seuils plus stricts','check_http -H web01 -S en TLS'],
    2,'Le plugin HTTPS exerce la négociation TLS et la réponse du service web. check_tcp sur le port 80 ne vérifie qu’une ouverture de connexion, sans chiffrement ni page, et resserrer le ping mesure toujours le seul trajet ICMP.'),
  mission(1,'Un contrôle pour la billetterie','Déploie les seuils HTTPS avec Centreon CLAPI et vérifie la transition dans le journal.')
],[
  ['Que signifie USE ?', 'Utilization, Saturation, Errors : utilisation, saturation et erreurs par ressource.'],
  ['Que signifie RED ?', 'Rate, Errors, Duration : débit, erreurs et durée des requêtes d’un service.'],
  ['Quels sont les quatre signaux d’or ?', 'Latence, trafic, erreurs et saturation.'],
  ['Comment comparer deux taux d’erreur ?', 'Vérifier leurs fenêtres, leurs dénominateurs et le périmètre observé.'],
  ['Quelle est l’unité des seuils de durée de check_http ?', 'La seconde. Le profil de contrôle de l’atelier affiche des millisecondes.']
],['Une ressource et un service appellent des signaux différents.','Un seuil porte une unité et une décision opérationnelle.','Les mesures agrégées gardent la fenêtre et le dénominateur visibles.']),

chapter(2,'SNMP : lire l’objet et son instance',17,
  'Sofiane remplace un profil communautaire par une collecte authentifiée et chiffrée.',
  ['Identifier MIB, OID et instance','Comparer v2c et v3','Calculer un débit avec des compteurs haut débit'],[
  say('Agent, gestionnaire et MIB',`<p><b>SNMP</b> (<i>Simple Network Management Protocol</i>) est le protocole standard pour interroger commutateurs, pare-feu et serveurs. Un <b>agent</b> SNMP, sur l’équipement, expose des objets structurés. Le <b>gestionnaire</b> (ici mon01) envoie des lectures à l’agent. Chaque objet a un <b>OID</b> (<i>Object Identifier</i>), une suite de nombres qui le situe dans un arbre mondial. La <b>MIB</b> (<i>Management Information Base</i>) est le dictionnaire de cet arbre : elle décrit les noms, types et unités des objets dans l’arbre. Elle permet de traduire un nom comme <code>IF-MIB::ifHCInOctets</code> en OID numérique. L’agent renvoie les valeurs et leur type. Le gestionnaire peut interpréter un OID même si le module MIB correspondant n’est pas chargé localement, en utilisant le nombre et la documentation.</p>
  <p>Un scalaire prend typiquement une instance <code>.0</code> : <code>sysName.0</code> correspond à <code>1.3.6.1.2.1.1.5.0</code>. Dans un tableau, les suffixes d’instance représentent la clé de la ligne. Dans IF-MIB, l’instance de <code>ifHCInOctets</code> finit par l’index de l’interface. Les index ne doivent pas être déduits d’un libellé physique sans vérification, particulièrement après remplacement d’équipement ou changement de carte.</p>
  ${ref('https://www.rfc-editor.org/rfc/rfc3416','RFC 3416, opérations SNMP')}`),
  game('match','Lire un OID','Relie chaque morceau à ce qu’il désigne.',{pairs:[
    ['1.3.6.1.2.1.1.5','L’objet sysName : le nom de l’équipement'],
    ['sysName.0','L’unique instance de ce scalaire'],
    ['IF-MIB::ifHCInOctets.1','Les octets entrants de l’interface d’index 1'],
    ['MIB','Le dictionnaire qui traduit noms et numéros'],
    ['Agent','Le logiciel de l’équipement qui répond aux lectures']
  ]}),
  say('Lire une valeur ou parcourir une branche',`<p>Trois commandes de mon01 couvrent presque tout. <code>snmpget</code> lit les instances explicitement demandées (opération GET). <code>snmpwalk</code> parcourt toute une branche dans l’ordre des OID, une valeur après l’autre (GETNEXT). <code>snmpbulkwalk</code> fait le même parcours mais demande plusieurs successeurs par requête (GETBULK), ce qui va plus vite sur une grande table.</p>
  ${cfg('snmpget -v 2c -c aurora-read-lab fw01 sysName.0\nsnmpwalk -v 2c -c aurora-read-lab fw01 IF-MIB::ifXTable\nsnmpbulkwalk -v 2c -c aurora-read-lab fw01 IF-MIB::ifHCInOctets')}
  <p>Une lecture massive d’une table pleine charge aussi l’agent : réserve les parcours complets à l’inventaire.</p>`),
  say('v2c, v3 et chemins de gestion',`<p>SNMPv2c envoie une <b>communauté</b> : un simple mot de passe partagé, associé à des droits de lecture ou d’écriture selon l’agent. Elle est visible sur le chemin réseau. Les droits doivent être limités aux objets utiles et l’accès réduit aux pollers autorisés. Pour une bascule, vérifie d’abord que le v3 délivre les mêmes objets dans la vue en lecture, puis retire l’ancien profil selon la procédure de changement.</p>
  <p>SNMPv3 offre plusieurs niveaux, dont <code>authPriv</code> pour authentifier et chiffrer. Dans ce cours, l’agent connaît le compte de lecture <code>mon-read</code>, SHA-256 et AES. L’authentification vérifie l’origine déclarée et l’intégrité selon le modèle USM (<i>User-based Security Model</i>, la gestion des comptes de SNMPv3). La confidentialité protège le contenu. L’agent et le gestionnaire négocient la découverte et vérifient les paramètres de l’engine. Une erreur de vue ou de clé ne doit pas être diagnostiquée comme une panne générale sans un contrôle de joignabilité.</p>
  <p>Le port courant d’interrogation UDP est 161 et celui de réception de notifications UDP est 162. Le sens du trafic est inversé entre une interrogation et un trap. Utilise un réseau de gestion, une politique explicite de filtrage et des identifiants propres à la collecte. Les valeurs d’atelier figurent dans les exemples pour permettre la simulation.</p>
  ${ref('https://www.rfc-editor.org/rfc/rfc3414','RFC 3414, modèle USM de SNMPv3')}`),
  game('match','Décoder une commande SNMPv3','Une lecture v3 porte toute son identité sur la ligne de commande. Relie chaque option à son rôle.',{pairs:[
    ['-v 3','Choisit la version 3 du protocole'],
    ['-l authPriv','Niveau : authentifier et chiffrer'],
    ['-u mon-read','Compte de lecture déclaré sur l’agent'],
    ['-a SHA-256 -A atelier-auth','Algorithme et secret d’authentification'],
    ['-x AES -X atelier-priv','Algorithme et secret de chiffrement'],
    ['-c aurora-read-lab','Communauté, en v2c seulement']
  ]}),
  quiz('Pourquoi la requête GET sur sysName s’exécute-t-elle avec sysName.0 ?',[
    'Le .0 adresse l’instance unique de l’objet scalaire','Le .0 demande la valeur par défaut de la MIB','Le .0 force la lecture depuis le contexte SNMPv3 par défaut'],
    0,'Le nom de l’objet et son instance ont des OID différents. Un scalaire a une seule instance, notée 0, alors qu’une ligne de tableau porte son index. Le contexte SNMPv3 se choisit par une option distincte.'),
  say('Examiner la table IF-MIB',`<p>Ouvre la fiche de fw01. Repère <code>ifName</code>, <code>ifAlias</code>, <code>ifOperStatus</code> et l’index du transit. L’état administratif exprime une décision de configuration. L’état opérationnel décrit l’état observé du port. Un port désactivé intentionnellement peut rester visible dans l’inventaire sans déclencher le même diagnostic qu’un port attendu actif.</p>
  ${cfg('snmpget -v 2c -c aurora-read-lab fw01 sysName.0\nsnmpwalk -v 3 -l authPriv -u mon-read -a SHA-256 -A atelier-auth -x AES -X atelier-priv fw01 IF-MIB::ifXTable\nsnmptranslate -On IF-MIB::ifHCInOctets.1')}
  <p>Pour un débit entrant : calcule la différence des compteurs d’octets, multiplie par huit et divise par le temps entre mesures. Utilise les compteurs 64 bits pour les liens rapides. Avec 32 bits, un compteur d’octets sur 1 Gbit/s peut boucler en environ 34,4 secondes au débit maximal. Une fenêtre de minute peut alors couvrir plusieurs tours possibles et rendre le delta ambigu.</p>
  <p>Une discontinuité de compteur ou un redémarrage invalide une paire de points à travers l’événement. Compare <code>ifCounterDiscontinuityTime</code> et le temps de fonctionnement de l’agent. Reprends deux mesures après l’événement. Garde aussi la même interface et le même sens. Pour l’utilisation, divise par la capacité documentée du sens observé.</p>
  ${ref('https://www.rfc-editor.org/rfc/rfc2863','RFC 2863, Interfaces Group MIB')}`),
  game('supWireRate','Calculer un débit depuis IF-MIB','Calcule un débit valide ou signale une discontinuité.'),
  explore(2,'Lire un scalaire','La page SNMP permet de lire avec le profil de laboratoire.','Sur fw01, lance GET/2c sur sysName.0.',L=>X.api.observation(L,'snmp','fw01/2c/1.3.6.1.2.1.1.5.0')),
  say('Gérer les erreurs de lecture',`<p>Un <i>timeout</i> peut venir du routage, d’une ACL, d’une communauté inconnue, d’un agent surchargé ou d’une adresse erronée. Reviens à une instance simple et une adresse connue. Si le MIB est absent du poste, essaie l’OID numérique. Un message <i>No Such Instance</i> indique que l’échange a obtenu une réponse, mais que l’instance demandée est absente dans la vue consultée. Vérifie le suffixe et les droits.</p>
  <p>Augmenter trop fortement le nombre de réessais en parallèle peut charger le collecteur et les agents, surtout en incident massif. Les tâches doivent avoir un budget de durée et un intervalle compatibles avec la taille de l’inventaire. Sur Aurora, les contrôles critiques sont prioritaires et les relevés d’inventaire s’étalent hors des pics du stade.</p>
  <p>Quand la migration v3 est terminée, sauvegarde la référence de configuration et documente les objets critiques. Garde une preuve de lecture depuis mon01 et une preuve de couverture dans la console. L’équipe distingue ainsi un agent accessible d’un contrôle déjà migré.</p>`),
  quiz('Comment distinguer une erreur de nom de MIB d’un refus de l’agent ?',[
    'Relancer snmpget avec -t 10 pour écarter un délai trop court','Traduire le nom localement avec snmptranslate -On','Passer en -v 1 pour obtenir un message d’erreur plus explicite'],
    1,'La traduction travaille sur les MIB locales sans joindre l’agent : si elle échoue, le nom est en cause. Allonger le délai ou changer de version interroge encore l’agent et mélange les deux hypothèses.',true),
  mission(2,'Identifier le port de transit','Compare GET, WALK et BULKWALK avant de déployer le profil SNMPv3 de fw01.')
],[
  ['Que décrit une MIB ?', 'Le schéma des objets SNMP, dont nom, OID, type et signification.'],
  ['Quel suffixe identifie l’instance d’un scalaire comme sysName ?', '.0.'],
  ['Que fournit authPriv en SNMPv3 ?', 'Authentification, intégrité et confidentialité selon les paramètres retenus.'],
  ['Comment calculer le débit à partir des octets ?', '8 × delta d’octets ÷ durée en secondes.'],
  ['Pourquoi vérifier ifCounterDiscontinuityTime ?', 'Une discontinuité invalide un delta qui la traverse.']
],['Un OID d’instance combine l’objet et son suffixe.','SNMPv3 authPriv protège les échanges et complète le filtrage de gestion.','Utilise des compteurs haut débit et vérifie leur continuité.']),

chapter(3,'Contrôles actifs, passifs et traps',16,
  'Le rapport NPS se tait tandis qu’un port du stade change d’état.',
  ['Définir une règle de fraîcheur pour une collecte passive','Expliquer l’intérêt et les limites des notifications SNMP','Séparer maintenance, instabilité et résultat du contrôle'],[
  say('Qui déclenche la mesure ?',`<p>En supervision active, mon01 planifie un contrôle et attend sa réponse. L’équipe choisit la périodicité, le point de départ et les délais de relance. En supervision passive, un producteur pousse le résultat quand le calcul s’achève ou quand un événement survient. Le producteur peut être un service batch, un agent ou un collecteur de notifications.</p>
  <p>Un test externe voit l’accessibilité depuis son point de départ, même si le composant ne peut plus émettre. Un producteur passif connaît mieux les étapes internes, par exemple la réussite de la dernière sauvegarde. Ces deux signaux se complètent : un contrôle réseau peut être vert pendant qu’une tâche planifiée échoue, et un dernier message de tâche réussi devient ancien quand le producteur disparaît.</p>
  <p>Choisis un contrat de fraîcheur : cadence nominale de 60 s, marge de livraison et d’ordonnancement, puis âge maximal compatible avec la détection. Dans l’atelier, 150 s laissent deux cycles et 30 s de marge. Un résultat périmé passe à UNKNOWN après évaluation. L’absence de données doit être visible, même si la dernière valeur connue était OK.</p>`),
  say('Traps et informs',`<p>Un trap signale un événement en SNMP sans attendre d’accusé de réception SNMP. Il peut être perdu, dupliqué ou arriver en retard. Un inform attend une réponse du destinataire et peut être réessayé. Ni l’un ni l’autre ne garantit à lui seul un état final exact du système. Un trap <code>linkDown</code> peut déclencher une vérification par lecture d’<code>ifOperStatus</code> et une corrélation avec les contrôles du service aval.</p>
  <p>La notification contient des variables, par exemple <code>sysUpTime.0</code>, <code>snmpTrapOID.0</code> et des identifiants d’instance. Le collecteur choisit une règle selon l’équipement, le type d’événement et l’index de l’interface. Il doit aussi gérer les événements non associés et les rejets. L’horodatage de réception reste distinct de l’instant déclaré par l’agent.</p>
  <p>Sur Aurora, le commutateur du stade alimente un service passif pour son interface critique. Un contrôle actif du lien complète ce mécanisme. Planifie la collecte dans la voie de gestion et évite de déduire qu’une notification est authentique à partir de sa seule adresse source. Dans le simulateur, la sélection de version représente la politique du récepteur et les clés d’accès demeurent propres à l’atelier.</p>
  ${ref('https://www.rfc-editor.org/rfc/rfc3416','RFC 3416, SNMPv2-Trap et InformRequest')}`),
  quiz('Le dernier résultat NPS est OK mais date de quatre minutes pour un contrat de 150 s. Quel statut est adapté ?',[
    'OK, puisque le dernier résultat reçu est bon','CRITICAL, car le serveur NPS ne transmet plus rien','UNKNOWN, la collecte passive est périmée'],
    2,'Après expiration, le résultat ne renseigne plus l’état présent. UNKNOWN rend visible le défaut de couverture sans affirmer une panne : un contrôle indépendant doit ensuite trancher entre arrêt du service et incident de transmission.'),
  say('Contrôle, état et notification',`<p>Le plugin produit un code de sortie. Dans la convention des plugins de supervision, 0 représente OK, 1 Warning, 2 Critical et 3 Unknown. Le texte donne le diagnostic lisible. Les données de performance après <code>|</code> alimentent des séries. Pour un contrôle externe, un délai expiré peut produire un échec du test, alors qu’une erreur de configuration du plugin peut indiquer UNKNOWN.</p>
  <p>Un état SOFT correspond à une tentative en cours de confirmation. Un état HARD est le dernier état confirmé. Dans le modèle de cette console, des résultats consécutifs de même état atteignent le nombre de tentatives demandé, et un retour OK rétablit immédiatement le service. Un contrôle déjà confirmé continue à être exécuté. Vérifie les détails de comportement lors du déploiement d’un produit réel.</p>
  <p>Un acquittement rend visible la prise en charge. La maintenance borne une suppression prévue sur une cible et une durée. Le flapping indique une succession rapide de changements. L’atelier mesure les transitions sur les dernières tentatives avec un seuil haut d’entrée et un seuil bas de sortie, ce qui apporte de l’hystérésis. L’instabilité reste visible et doit devenir un motif d’enquête.</p>`),
  game('supAttempts','Suivre les tentatives','Qualifie chaque résultat avant de décider si l’état confirmé change.'),
  explore(3,'Voir pourquoi une donnée est inconnue','Le contrôle NPS passif n’a pas de résultat frais.','Ouvre la fiche de srv-nps01/agent, puis soumets un résultat OK.',L=>L.services['srv-nps01/agent'].passive?.state==='OK'),
  say('Traiter une oscillation',`<p>Une oscillation à la limite du seuil peut venir d’une granularité mal choisie ou d’un changement réseau réel. Compare le signal brut et l’historique des résultats. Une temporisation et une marge de rétablissement préviennent des transitions inutiles lorsque le signal est juste à la frontière. Si la variation est importante, documente la cause et l’impact au lieu de libérer l’astreinte avec un seuil irréaliste.</p>
  <p>Pour une notification répétée de lien, compte les changements et distingue les interfaces. Un câble, une configuration d’agrégation ou une renégociation peuvent produire des symptômes proches. L’équipe réseau doit vérifier l’erreur physique et les journaux du port. Pour NPS, l’équipe système vérifie d’abord le transport et la date du dernier résultat.</p>
  <p>Si tu prévois une maintenance, limite-la au service concerné. Sur sw-stade01, le contrôle du lien passe en maintenance pendant la mesure optique. La perte et les autres contrôles restent observables. Préviens l’équipe suivante de l’échéance afin de vérifier qu’aucune suppression n’a été prolongée par erreur.</p>`),
  say('Une cause amont, un seul appel',`<p>Quand <code>sw-stade01</code> perd des paquets, <code>web01/ping</code> échoue aussi : deux alertes pour une seule cause. Une <b>dépendance</b> relie l’enfant (<code>web01/ping</code>) à son parent (<code>sw-stade01/loss</code>). Tant que le parent est en défaut, la notification de l’enfant est retenue. Son contrôle continue et son état reste visible : seul l’appel est économisé.</p>
  <p>Dans Centreon, elle se règle depuis la configuration du service enfant. Le chapitre suivant la distingue du parent réseau.</p>`),
  mission(3,'Le silence de la collecte passive','Rétablis le signal NPS et préserve le diagnostic du stade.')
],[
  ['Que surveille la fraîcheur d’un résultat passif ?', 'Le temps écoulé depuis sa dernière réception.'],
  ['Quel statut indique une donnée passive devenue trop ancienne ?', 'UNKNOWN, après évaluation du contrôle.'],
  ['Un trap SNMP attend-il une réponse SNMP ?', 'Un trap n’en attend pas. Un inform reçoit une réponse du destinataire.'],
  ['Quel est le sens du code de sortie 2 des plugins standard ?', 'CRITICAL.'],
  ['Quel effet a une maintenance dans l’atelier ?', 'Elle inhibe les notifications de sa cible pendant la fenêtre en conservant les contrôles.']
],['Dans une collecte passive, configure une fraîcheur et un signal de couverture.','Une notification SNMP est à corréler avec un état vérifiable.','Les états et leurs notifications ont des cycles de vie distincts.']),

chapter(4,'La hiérarchie du poller Centreon',16,
  'Le contrôle amont indique la panne du stade et change la lecture des anomalies aval.',
  ['Modéliser les hôtes et services de mon01','Distinguer parent réseau et dépendance de notification','Diagnostiquer l’effet d’un contrôle sur le journal et l’astreinte'],[
  say('Un hôte est un point de rattachement',`<p>Dans Centreon, l’hôte rattache les contrôles de connectivité et de services à une entité identifiable. Chez Aurora, une convention durable utilise le nom d’inventaire, l’adresse de gestion, un site, un groupe et une équipe. Le service décrit un contrôle précis : <code>web01/http</code> et <code>web01/queue</code> portent des signaux différents sur le même hôte. Modifie le profil d’un service avec connaissance de son unité et de sa période.</p>
  <p>Un modèle de services standardise les commandes et seuils de départ. Sur un équipement critique, documente les exceptions. L’objectif est de reconnaître la même famille de mesures d’un site à l’autre sans masquer les différences de capacité. Une notion de propriété rattache chaque alerte à un responsable et à une action.</p>
  <p>Un poller régional peut améliorer la précision du point de mesure. L’équipe doit suivre ses files d’exécution, ses erreurs réseau et son propre état. Un poller en panne laisse les sources normales sans observations. Une supervision indépendante peut détecter ce défaut de mesure et diriger l’alerte vers l’équipe Plateforme.</p>`),
  explore(3,'Lire la hiérarchie du stade','La topologie reflète le chemin réseau de mon01.','Ouvre la vue Dépendances.',L=>opened(L,'topology')),
  say('Parent réseau et relation métier',`<p>Un parent réseau représente le chemin jusqu’à un hôte. Si <code>sw-stade01</code> devient inaccessible, un hôte derrière lui peut être UNREACHABLE pour mon01. Cet état dit que le collecteur ne peut plus isoler l’état de l’hôte à travers ce chemin. Si le parent répond et que seul l’hôte échoue, l’hypothèse se déplace vers cet équipement ou son segment direct.</p>
  <p>Une dépendance de service route la notification. Dans l’atelier, le contrôle parent non OK inhibe l’appel de l’enfant, mais le contrôle de l’enfant continue. La dépendance n’est utile que si la relation de cause vaut pour le scénario. Rendre HTTPS dépendant du CPU parce que les deux métriques varient est une inférence fragile. Donner la priorité au contrôle d’un lien réellement traversé est plus défendable.</p>
  <p>Une boucle entre deux services prive l’équipe d’une cause amont crédible. La console refuse les cycles. En prod, vérifie aussi le graphe logique qui réunit plusieurs outils. Deux systèmes externes peuvent se bloquer sans boucle visible dans chaque console locale.</p>`),
  match('Qualifier les relations',[
    ['fw01 sur le chemin de sw-stade01','Parent réseau'],
    ['Perte du stade qui inhibe le ping aval','Dépendance de notification'],
    ['Faible latence mesurée depuis Internet','Contrôle d’un parcours'],
    ['Tâche de sauvegarde pousse son verdict','Collecte passive']
  ]),
  say('Diagnostic guidé',`<p>Commence par le dernier état confirmé et le dernier résultat. Le premier dit ce que la supervision a retenu, le second donne le point frais. Regarde ensuite la tentative, la prochaine échéance et l’état du chemin. Identifie la plage de contrôle et la plage de notification. Un service peut être vérifié toute la journée, mais l’alerte peut n’être envoyée que pendant le créneau du match.</p>
  <p>Une dépendance peut inhiber les messages d’un ensemble d’enfants. Garde néanmoins un indicateur d’impact utilisateur affiché dans le tableau, afin que le coordinateur voie la portée réelle. Des chemins redondants rendent la relation plus subtile : une dépendance unique peut être excessive quand l’enfant reste joignable par un autre point de mesure. Modélise alors plusieurs sondes ou un contrôle de service agrégé.</p>
  <p>Vérifie ensuite les filtres de console : l’équipe, l’état, le site et le mode de collecte déterminent le contenu du tableau. Pour une analyse postérieure, le journal doit donner le timestamp, la source et le résultat. Utilise l’horodatage du changement pour choisir une fenêtre cohérente dans Métriques et Flux.</p>`),
  quiz('sw-stade01 est en panne et web01 devient injoignable depuis mon01. Qu’est-ce qui aide le plus l’astreinte ?',[
    'Prioriser le parent réseau et garder visibles les symptômes aval','Une notification par hôte aval pour mesurer l’étendue de la panne','Une maintenance immédiate sur web01 pour faire taire les alertes'],
    0,'Le parent donne la première piste exploitable et les symptômes aval restent nécessaires pour la portée. Une page par enfant disperse l’astreinte, et une maintenance cache un impact réel.'),
  say('Vérifier un changement de contrôle',`<p>Avant d’appliquer un modèle à un groupe d’équipements, compare un exemplaire avec la commande brute et examine les données de performance. Après application, attends la cadence prévue et inspecte le résultat. Utilise une seule modification par hypothèse : si tu changes seuil, protocole et période en même temps, un nouveau résultat ne permet pas de reconnaître le facteur déterminant.</p>
  <p>Dans l’atelier, une modification est enregistrée immédiatement dans le même état que le terminal. En exploitation, la configuration saisie et la configuration active peuvent suivre un cycle d’export et de rechargement du poller. Le contrôle final consiste à voir l’état réellement appliqué par le moteur puis à retrouver un résultat produit sous cette configuration.</p>
  <p>Pour une reprise d’astreinte, documente l’ID du service, l’heure, la valeur, l’état HARD, la raison d’inhibition et le prochain contrôle. Cette synthèse suffit souvent à expliquer pourquoi un message a été acheminé ou retenu. Ne retire pas un contrôle en défaut pour effacer une courbe d’incident.</p>`)
],[
  ['Quel rôle joue un parent réseau ?', 'Il représente une dépendance de joignabilité depuis le poller.'],
  ['Quelle différence entre parent réseau et dépendance de service ?', 'Le parent explique un chemin. La dépendance de service peut inhiber une notification aval.'],
  ['Quel état une panne amont peut-elle entraîner sur un hôte aval ?', 'UNREACHABLE du point de vue du poller.'],
  ['Pourquoi séparer période de contrôle et de notification ?', 'Le moteur peut mesurer en continu et acheminer les alertes dans un créneau approprié.'],
  ['Pourquoi interdire un cycle dans les dépendances ?', 'Une boucle rend les décisions d’inhibition et la remontée de cause incohérentes.']
],['Les hôtes et services ont des identifiants stables et des propriétaires.','Un état aval se lit depuis le point de collecte et la topologie.','Une inhibition de notification conserve des preuves utiles à l’analyse.'])
];
G.CHAPTERS.push(
chapter(5,'Exportateurs et séries temporelles',17,
  'Le relais de Paris doit rejoindre la collecte sans perdre le sens des étiquettes.',
  ['Expliquer exposition, cible et scrape','Différencier jauge, compteur et histogramme','Évaluer une expression PromQL simple'],[
  say('Le chemin d’un échantillon',`<p><b>Prometheus</b> est un logiciel libre qui collecte et stocke des <b>séries temporelles</b> : une valeur numérique mesurée à intervalle régulier, avec son horodatage. L’application expose ses métriques sur une page web, souvent <code>/metrics</code>, ou un <b>exportateur</b> (petit service compagnon) les traduit pour elle. Prometheus tire les données par HTTP à intervalles réguliers. Une cible réunit une adresse, un port, un chemin et des étiquettes. Le job regroupe des cibles apparentées. Chaque série évolue avec son nom et son ensemble d’étiquettes complet. Deux instances qui exposent le même compteur constituent deux séries.</p>
  <p>Un scrape a un résultat propre : <code>up</code> vaut 1 lorsque le dernier scrape de la cible réussit et 0 en cas d’échec. La disparition d’une série n’équivaut pas à la valeur zéro. Une configuration peut omettre la cible. Un réseau peut la rendre inaccessible. Un exportateur peut répondre correctement pendant que l’application métier reste en panne. Compare <code>up</code>, la présence de la métrique attendue et un contrôle synthétique du service.</p>
  ${cfg('curl -fsS http://web01:9187/metrics\ncurl -fsS http://api-paris01:9187/metrics\npromtool query instant http://prom:9090 \'up{job="billetterie"}\'')}
  <p>Sur le vrai serveur, l’API de requête courante se trouve sous <code>/api/v1/query</code>. <code>promtool query instant</code> interroge cette API et affiche chaque série avec sa valeur. Dans Grafana, Connexions › Cibles Prometheus et l’explorateur lisent les mêmes cibles que le terminal.</p>`),
  say('Anatomie d’une série',`<p>Voici trois lignes de <code>http://web01:9187/metrics</code> :</p>
  ${cfg('# TYPE http_requests_total counter\nhttp_requests_total{route="/billets",status="200"} 18452\nhttp_requests_total{route="/billets",status="503"} 37')}
  <p>Le nom dit ce qu’on mesure. Entre accolades, les <b>étiquettes</b> (<i>labels</i>) précisent le cas : ici la route et le code HTTP. Chaque combinaison nom + étiquettes forme une série distincte : 18 452 réussites, 37 erreurs 503. Au scrape, Prometheus ajoute <code>job</code> et <code>instance</code> pour dire d’où vient la mesure.</p>`),
  game('pick','Lire une page /metrics','Réponds à partir des lignes exposées par web01.',{rounds:[
    {p:'<code>http_requests_total{route="/billets",status="503"} 37</code><br>Que représente 37 ?',o:['Les erreurs 503 cumulées sur /billets','Les requêtes de la dernière seconde','Le pourcentage d’erreurs'],a:0,w:'Un compteur cumule depuis le démarrage de l’exportateur. Le débit se calcule plus tard avec rate.'},
    {p:'Combien de séries forment ces deux lignes ?<br><code>http_requests_total{status="200"} 18452</code><br><code>http_requests_total{status="503"} 37</code>',o:['Une seule','Deux'],a:1,w:'Même nom, étiquettes différentes : deux séries.'},
    {p:'Quelle étiquette Prometheus ajoute-t-il pour nommer le groupe de cibles ?',o:['job','route','status'],a:0,w:'job regroupe les cibles d’une même fonction ; instance désigne l’adresse et le port de chacune.'}
  ]}),
  explore(4,'Vérifier la cible actuelle','Dans Grafana, la page Connexions › Cibles Prometheus montre la configuration de collecte et l’exposition brute.','Ouvre web01:9187 et lis /metrics.',L=>X.api.observation(L,'exporter','web01:9187'),'graf'),
  say('Jauge, compteur et distribution',`<p>Une jauge augmente ou diminue. Elle peut mesurer les octets disponibles, la profondeur d’une file ou la mémoire libre. Un compteur cumule des événements depuis un point de départ. Il augmente et peut repartir après redémarrage. Pour le débit de requêtes, dérive un taux sur une fenêtre avec <code>rate(http_requests_total[5m])</code>. Une soustraction manuelle nécessite de traiter le reset et la cadence d’échantillonnage.</p>
  <p>Un histogramme classique rassemble des compteurs de classes cumulatives <code>_bucket</code> avec une étiquette <code>le</code>, un compteur global <code>_count</code> et une somme <code>_sum</code>. Une observation de 200 ms incrémente toutes les classes dont la limite est supérieure ou égale à 200 ms. <code>+Inf</code> inclut toutes les observations. La moyenne peut découler de la pente de la somme divisée par celle du compte. Le p95 se déduit des classes avec une estimation d’interpolation.</p>
  <p>Le choix des classes influence la précision. Si une promesse est exprimée « sous 500 ms », place une limite à 0,5 s. Publie les mêmes limites pour toutes les répliques qui doivent être agrégées. Affiche l’unité et garde le nom stable afin que le tableau de bord survive aux redéploiements. Les sorties de l’atelier ne couvrent que les histogrammes classiques.</p>
  ${ref('https://prometheus.io/docs/concepts/metric_types/','Prometheus, types de métriques')}`),
  match('Reconnaître le type',[
    ['Taille libre de /srv','Jauge en octets'],
    ['Requêtes cumulées depuis le démarrage','Compteur de requêtes'],
    ['Classes cumulatives le + _count','Histogramme classique'],
    ['Dernier scrape à 0 ou 1','Jauge de collecte']
  ]),
  say('Écrire une requête qui s’agrège',`<p>Le sélecteur <code>http_requests_total{job="billetterie",status=~"5.."}</code> isole les erreurs 5xx du job concerné : <code>=</code> exige une valeur exacte, <code>=~</code> accepte une expression régulière, et <code>5..</code> signifie « 5 suivi de deux caractères », donc 500 à 599. <code>sum by (job)</code> additionne les séries en gardant une ligne par job. Dans cet atelier, les statuts sont portés par l’étiquette <code>status</code>. Une évaluation instantanée donne un résultat à l’instant demandé. Une évaluation sur plage répète l’expression à chaque pas. Le range vector <code>[5m]</code> est une fenêtre interne à l’expression, distincte du pas du graphe.</p>
  ${cfg('sum by (job) (rate(http_requests_total[5m]))\n100 * sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))\nhistogram_quantile(0.95, sum by (job, le) (rate(http_request_duration_seconds_bucket[5m])))')}
  <p>Applique <code>rate</code> avant de sommer pour préserver la détection des remises à zéro par série. Pour le taux global, calcule la somme des erreurs sur la somme des requêtes. Pour une ventilation par job, garde <code>job</code> des deux côtés de la division. Pour l’histogramme, conserve <code>le</code> ainsi que les dimensions voulues dans le résultat, puis appelle <code>histogram_quantile</code>.</p>
  <p>Une requête avec un dénominateur nul doit être affichée comme indéterminée ou traitée explicitement. Les tableaux responsables ne convertissent pas l’absence de trafic en réussite mesurée. En période d’activité réduite, montre le nombre d’observations pour permettre une comparaison prudente.</p>
  ${ref('https://prometheus.io/docs/prometheus/latest/querying/functions/','Prometheus, fonctions de requête')}`),
  quiz('Pourquoi calculer rate avant sum lorsqu’on combine des compteurs de plusieurs répliques ?',[
    'Parce que sum ne s’applique pas à un vecteur instantané','Pour détecter la remise à zéro propre à chaque série','Pour aligner les répliques sur le même intervalle de scrape'],
    1,'Lorsqu’une réplique redémarre, son compteur repart de zéro. Une fois les valeurs brutes additionnées, la hausse d’une autre réplique masque cette baisse : rate doit donc s’appliquer série par série.'),
  say('Séries, cardinalité et rétention',`<p>Une seule étiquette très variable peut créer autant de séries que de requêtes. Un chemin avec ID de commande doit être normalisé en route, par exemple <code>/billets/:id</code>. Garde un nombre borné de routes, statuts et répliques. Le taux de nouvelles séries et le coût mémoire du serveur font partie de la santé de la collecte.</p>
  <p>Le choix de la rétention dépend des fenêtres opérationnelles. Une revue de capacité de 90 jours demande des points assez longs et une granularité qui permet encore d’isoler les pics pertinents. Une équipe peut agréger à long terme tout en gardant les détails récents. Vérifie que le passage au stockage historique ne modifie pas les étiquettes ou le sens des unités.</p>
  <p>Dans un atelier isolé tu peux comparer directement une sortie /metrics et une requête. En exploitation, limite l’accès à l’exportateur et réserve les détails qui exposent l’environnement aux identités de collecte autorisées. Vérifie la bibliothèque et les noms réellement exposés avant de reprendre une expression d’exemple.</p>`),
  say('Modifier Prometheus sans le casser',`<p>Les cibles se déclarent dans <code>/etc/prometheus/prometheus.yml</code>, section <code>scrape_configs</code> : un job, son chemin, son intervalle et ses cibles. Les règles d’alerte vivent dans un fichier à part : une expression, et une durée <code>for</code> pendant laquelle elle doit rester vraie.</p>
  ${cfg('  - job_name: relais-paris\n    metrics_path: /metrics\n    scrape_interval: 30s\n    static_configs:\n      - targets: ["api-paris01:9187"]\n\npromtool check rules /etc/prometheus/atelier.rules.yml\npromtool check config /etc/prometheus/prometheus.yml\ncurl -fsS -X POST http://prom:9090/-/reload')}
  <p><code>promtool check</code> valide la syntaxe sans rien toucher. Le POST sur <code>/-/reload</code> recharge ensuite le serveur. Dans la console, Grafana › Connexions › Cibles Prometheus fait la même inscription par formulaire.</p>`),
  quiz('Quand recharger Prometheus après une modification des alertes ?',[
    'Dès que la nouvelle règle apparaît dans Grafana','Après un curl réussi sur /metrics de la cible','Après promtool check rules et check config'],
    2,'Les deux validations couvrent la syntaxe des règles et leur chargement depuis la configuration : un fichier invalide rechargé tel quel serait refusé. /metrics vérifie l’exportateur, et Grafana n’affiche une règle qu’une fois le serveur rechargé.'),
  mission(4,'Mesurer le chemin des requêtes','Inscris le relais Paris, valide les fichiers avec promtool et interroge le taux d’erreur et le p95 via HTTP.')
],[
  ['Comment une cible Prometheus est-elle interrogée ?', 'Le serveur fait un scrape HTTP périodique de l’endpoint de métriques.'],
  ['Que vaut up quand le scrape échoue ?', '0 pour la cible collectée qui échoue. Une cible absente n’émet pas de série correspondante.'],
  ['Quelle fonction transforme un compteur en taux par seconde ?', 'rate sur une fenêtre contenant suffisamment d’échantillons.'],
  ['Quelle étiquette conserver pour agréger les buckets classiques ?', 'le, en plus des dimensions de regroupement voulues.'],
  ['Pourquoi normaliser les chemins HTTP avec paramètres ?', 'Pour éviter une série par identifiant concret et limiter la cardinalité.']
],['Un endpoint joignable, une cible configurée et un service sain sont trois verdicts distincts.','Calcule les taux avant d’agréger les compteurs.','Les histogrammes instrumentés permettent des fractions ou des quantiles sur des classes comparables.']),

chapter(6,'NetFlow, IPFIX et sFlow',17,
  'La file de paiement monte pendant une sauvegarde. Sofiane doit établir ce que les flux démontrent.',
  ['Différencier les mécanismes NetFlow, IPFIX et sFlow','Choisir une fenêtre et un point d’observation','Interpréter le classement avec les limites d’échantillonnage'],[
  say('Un flux est une observation portant sur des paquets',`<p>Un exportateur de flux agrège les paquets qui partagent des propriétés à un point d’observation. Le quintuplet courant combine adresse source, adresse destination, ports et protocole. Les champs additionnels décrivent par exemple l’interface, la direction, le volume, les temps de début et de fin. Les durées d’expiration active et inactive influencent la façon dont un transfert long apparaît en plusieurs enregistrements.</p>
  <p>Trois formats dominent. <b>NetFlow</b>, créé par Cisco, exporte des résumés de flux. <b>IPFIX</b> (<i>IP Flow Information Export</i>) en est la version normalisée par l’IETF. <b>sFlow</b> (<i>sampled flow</i>) prélève un paquet sur N. Le <b>collecteur</b> les reçoit en UDP : souvent 2055 pour NetFlow, 4739 pour IPFIX, 6343 pour sFlow.</p>
  <p>NetFlow v9 utilise des <b>modèles</b> (<i>templates</i>), eux-mêmes exportés, pour décrire les champs des enregistrements. IPFIX standardise une famille de mécanismes apparentés avec des éléments d’information et des domaines d’observation. Pour décoder une donnée, le collecteur doit avoir reçu le modèle applicable dans le bon contexte. Une perte de modèle ou un changement d’exportateur peut créer une fenêtre sans décodage utile.</p>
  <p>sFlow échantillonne des paquets et peut envoyer des compteurs périodiques d’interfaces. Le collecteur peut reconstituer des volumes approximatifs. Les gros transferts apparaissent plus souvent, les petits peuvent passer entre les échantillons. La console du cours présente des estimations reproductibles pour permettre des comparaisons, en conservant le ratio exposé.</p>
  ${ref('https://www.rfc-editor.org/rfc/rfc7011','RFC 7011, protocole IPFIX')}`),
  quiz('Un modèle IPFIX manque au collecteur. Quelle question poser en premier ?',[
    'Le pare-feu applique-t-il un échantillonnage trop fort ?','Le collecteur reçoit-il le modèle pour cet exportateur et ce domaine ?','Le port UDP 2055 est-il saturé par le volume de flux ?'],
    1,'Les enregistrements peuvent arriver sans être décodables tant que le modèle manque. Vérifie la réception, le domaine d’observation et l’expiration du modèle avant d’accuser l’échantillonnage ou le transport.'),
  say('Définir le point de mesure',`<p>Une même sauvegarde peut traverser sw-core01, fw01 et un autre point opérateur. Additionner leurs compteurs compterait le trajet plusieurs fois. Analyse d’abord un seul exportateur et un seul sens. Si tu compares deux points, affiche les séries séparément et vérifie s’ils observent la même plage temporelle, le même réseau et le même sens.</p>
  <p>La traduction d’adresse modifie ce que le flux affiche selon où il est observé. L’équipe doit pouvoir remonter d’une adresse traduite à un équipement côté interne avec une source autorisée. Un port 443 indique du trafic vers une application chiffrée, avec des usages variés. Le classement du collecteur n’identifie donc pas à lui seul une fonction métier ou un contenu.</p>
  <p>Les données représentent des métadonnées et doivent avoir un accès et une rétention adaptés. L’équipe peut partager un classement par groupe, application ou site sans exposer excessivement les adresses à un public de direction. Conserve les détails techniques pour l’enquête et explicite le périmètre dans la passation.</p>`),
  game('supFlowLens','Classer les flux au bon endroit','Choisis l’exportateur, le sens et l’agrégation avant de lire les volumes.'),
  say('Corréler débit, volume et impact',`<p>Les flux indiquent la contribution au trafic. Les compteurs SNMP indiquent le volume ou le débit de l’interface dans un sens. Les signaux applicatifs montrent si le parcours se dégrade. Sur Aurora, superpose à la même fenêtre l’augmentation des octets de sauvegarde, l’utilisation de la sortie et les erreurs de paiement. Vérifie la séquence : le volume doit précéder ou coïncider avec la dégradation si on le soupçonne.</p>
  <p>Compare avec des périodes de trafic comparable. Le lot de sauvegarde peut être normal tous les samedis et devenir problématique seulement lorsque le stade ouvre ses portes plus tôt. Un échantillonnage de 1 sur 256 réduit le volume de télémétrie et augmente l’incertitude sur les petits flux. Marque les valeurs estimées et cherche une confirmation côté interface.</p>
  ${cfg('nfdump -R /var/cache/nfdump/fw01 -s srcip/bytes -n 10\nnfdump -R /var/cache/nfdump/fw01 -c 10 \'src ip 10.20.0.50\'\nsfcapd -D -p 6343 -I sw-stade01 -w /var/cache/nfdump/sw-stade01')}
  <p>Dans la console, applique le filtre et inspecte la liste des enregistrements. La barre en tête donne un groupe, pas la raison de son volume. Cherche ensuite la destination, le port et les tranches horaires. Évite de modifier le réseau avant d’avoir partagé les preuves avec l’équipe propriétaire du lot.</p>`),
  game('match','Lire une commande nfdump','Sur mon01, nfcapd range les captures IPFIX dans un dossier par exportateur, et nfdump les lit. Relie chaque morceau à son effet.',{pairs:[
    ['-R /var/cache/nfdump/fw01','Lit toutes les captures du seul exportateur fw01'],
    ['-s srcip/bytes','Classe les adresses sources par octets'],
    ['-n 10','Garde les dix premiers du classement'],
    ['-c 10 \'src ip 10.20.0.50\'','Affiche dix enregistrements de cette source'],
    ['sfcapd -p 6343 -w …/sw-stade01','Reçoit le sFlow du stade dans son propre dossier']
  ]}),
  quiz('Pourquoi comparer sFlow et les compteurs d’interface avant d’affirmer qu’un petit flux est absent ?',[
    'sFlow n’exporte que les flux TCP','Les compteurs SNMP détaillent chaque conversation','Le petit flux peut n’avoir laissé aucun échantillon'],
    2,'Avec un tirage de 1 sur 256, une communication rare peut échapper à l’échantillon. sFlow couvre tous les protocoles, et les compteurs d’interface ne donnent qu’un total : un test ciblé confirme la communication attendue.'),
  say('Responsabiliser l’utilisation des classements',`<p>Une note d’enquête doit indiquer l’exportateur, la fenêtre, le groupe classé et la métrique de classement. Exemple : « Sur fw01, sortie sur 15 minutes, la source 10.20.0.50 arrive en tête par octets ». Ajoute la destination observée et le niveau de confiance. La sauvegarde est un candidat solide lorsque sa destination connue et son horaire concordent.</p>
  <p>Propose ensuite une vérification qui peut invalider l’hypothèse : comparer le même créneau sans lot, lire la file de sortie ou contrôler le prestataire. La recommandation peut être de déplacer l’heure du lot avec son propriétaire. Mesure ensuite l’effet sur le service et sur le respect de la fenêtre de sauvegarde. La preuve se construit sur les deux effets.</p>
  <p>Pour maintenir la qualité de collecte, surveille les volumes reçus, les erreurs de décodage, les sauts de séquence situés dans le contexte correct, les changements de modèles et le stockage du collecteur. Une heure silencieuse en plein match mérite un contrôle du capteur autant qu’une hypothèse de trafic nul.</p>
  <div class="tip">Dans la console : Grafana › Tableaux de bord › Flux réseau filtre par exportateur, fenêtre et regroupement, et configure le collecteur de chaque équipement. Les seuils d’un lien restent dans la configuration du service Centreon. Les notes d’enquête vont dans Grafana › IRM › Carnet de suivi.</div>`),
  mission(5,'Qui remplit le lien ?','Isole les captures par exportateur avec nfdump et identifie la sauvegarde.')
],[
  ['Quelles informations forment le quintuplet classique ?', 'Adresses et ports source et destination, plus protocole de transport.'],
  ['À quoi sert un modèle IPFIX ?', 'À définir la structure et les éléments d’information des enregistrements.'],
  ['Quel effet a l’échantillonnage de paquets sur les petits flux ?', 'Certains petits flux n’apparaissent dans aucun échantillon.'],
  ['Pourquoi filtrer un seul exportateur pour classer un trafic ?', 'Pour éviter le double comptage du même trafic observé en plusieurs points.'],
  ['Que faut-il donner avec un top talker ?', 'Fenêtre, exportateur, sens, regroupement, unité et indication du caractère estimé.']
],['Les flux déclarent un volume observé en un point.','Le modèle de décodage et la couverture du collecteur affectent le classement.','Une hypothèse de saturation se valide avec les signaux du lien et du service.']),

chapter(7,'Alerter sans fatiguer l’astreinte',18,
  'Hugo reçoit plusieurs appels sur le même incident et cherche une règle qui déclenche une action.',
  ['Construire une alerte orientée action','Tester persistance, inhibition et escalade','Organiser une passation d’astreinte vérifiable'],[
  say('Quelqu’un doit pouvoir agir',`<p>Une notification a besoin d’un problème, d’une équipe en mesure d’agir, d’un lien vers les preuves et d’une prochaine action. Réserver les appels aux cas qui demandent un geste dans le créneau de réponse réduit la fatigue. Une tendance de consommation qui appelle une commande dans deux mois relève en général d’un ticket ou d’une revue de capacité. Une file qui menace la vente à l’ouverture du stade mérite une réaction plus courte.</p>
  <p>Envisage trois canaux : appel ou astreinte pour action immédiate, ticket pour action planifiée, tableau pour lecture et investigation. Le symptôme utilisateur rend souvent une meilleure alerte que les nombreuses causes possibles. Ajoute exceptionnellement une alerte de cause si l’équipe peut agir avant l’impact et si le délai est établi par des observations.</p>
  <p>Rédige une consigne courte. « Vérifie si le prestataire répond et compare le débit de vidage à l’arrivée sur la file » donne un départ concret. La notification doit pointer vers la fenêtre de l’incident et identifier l’objet. Pour tester la qualité, demande à une personne externe au projet de retrouver la première mesure en quelques minutes.</p>`),
  say('Persistance et budget de délai',`<p>Le contrôle a d’abord une cadence et un délai de confirmation. La règle peut ensuite attendre une persistance. Le transport de la notification et la disponibilité de l’opérateur ajoutent leur propre délai. Pour trois tentatives espacées de trente secondes, le délai de confirmation peut dépasser une minute selon le moment où le défaut commence. Avec 120 secondes de persistance, regarde la somme de ces délais avant de promettre une réponse rapide.</p>
  <p>La temporisation évite un appel sur un pic bref. Une condition toujours vraie peut envoyer lors de l’ouverture du créneau si les autres conditions le permettent. L’escalade intervient après un délai d’absence de prise en charge selon le modèle retenu. Dans l’atelier, l’envoi initial doit déjà exister. Une raison d’inhibition comme un acquittement suspend l’escalade tant qu’elle reste applicable.</p>
  <p>Un redémarrage de l’outil ou un changement de règle peut réinitialiser une temporisation selon le produit. Teste le comportement réel avec une fenêtre maîtrisée. Mets aussi une règle de réception permettant de vérifier, indépendamment du flux d’alertes métiers, que le canal ou le service de notification fonctionne toujours.</p>`),
  quiz('Une règle passe de 120 s de persistance à 600 s. Quelle conséquence faut-il vérifier ?',[
    'Le délai de première notification face au temps avant impact','La charge supplémentaire sur le moteur de règles','Le nombre de séries conservées par Prometheus'],
    0,'Une persistance plus longue filtre davantage de pics et repousse la première notification. Compare ce délai au temps dont l’équipe dispose avant que le dommage augmente ; le coût d’évaluation et la rétention ne changent pas.'),
  say('Réduire le bruit d’un incident',`<p>La déduplication regroupe les copies de la même alerte, par exemple une combinaison service, état et périmètre. Le regroupement permet d’envoyer un résumé pour plusieurs alertes liées. L’inhibition retient un enfant quand une condition de cause est active. Un silence programmé concerne un intervalle prévu. Enregistre le motif et la durée de ces politiques afin que l’opérateur comprenne les alertes absentes.</p>
  <p>L’acquittement annonce que quelqu’un a pris la main. Le service reste visible avec son état et ses données. Une résolution est observée quand la condition décroche ou qu’un état OK est confirmé. Un point de situation doit décrire les changements, les vérifications, la personne en charge et le prochain rendez-vous, y compris si l’acquittement doit expirer à une heure précise.</p>
  <p>La fatigue se mesure à partir des envois réels : appels par astreinte, répétitions, alertes non actionnées, délais de prise en charge et nombre d’incidents ayant commencé par un signal utilisateur. Révise les règles qui sollicitent l’équipe sans décision possible, en gardant le signal de diagnostic dans le tableau.</p>`),
  kindOrder(),
  say('Conserver la chaîne de responsabilité',`<p>Le titulaire d’astreinte doit être joignable, connaître le service et disposer d’un accès de diagnostic. Le suppléant couvre une absence ou un incident qui change de nature. La règle indique l’équipe, l’outil d’astreinte connaît le titulaire. Chez Aurora, Plateforme prend la file de paiement et DSI rejoint le traitement quand le délai et l’impact justifient un arbitrage.</p>
  <p>Une bascule de nuit demande une procédure de communication. Léa transmet l’impact client, Sofiane relève l’état du réseau et Quentin vérifie taux d’erreur et file. Karim reçoit un état bref et une demande de décision : conserver le lot, décaler le lot, ou déclencher une procédure de secours approuvée. Le journal de mon01 date les envois et la passation donne le contexte humain.</p>
  <p>Pour tester une escalade, observe l’envoi initial puis laisse expirer le délai avant d’acquitter. Valide aussi le scénario de prise en charge rapide, où l’équipe attend que l’escalade ne soit pas envoyée. Déclenche ces tests sur un récepteur de test et associe chaque événement aux bons identifiants de règle et d’incident.</p>
  <div class="tip">Dans la console, une règle de notification se crée dans Centreon › Configuration › Notifications : cible, état, persistance, période, première équipe, escalade et consigne. Chaque envoi est daté dans Supervision › Journal d’évènements, et le titulaire de l’astreinte se lit dans Grafana › IRM › Astreinte.</div>`),
  quiz('L’astreinte acquitte une file critique dans la console. Que doit voir l’équipe suivante ?',[
    'Le service repassé en OK jusqu’à la clôture de l’incident','Le service critique, avec l’auteur et le commentaire de l’acquittement','Le service retiré de la vue tant que l’acquittement est actif'],
    1,'L’acquittement indique qui intervient sans masquer le problème : l’état reste la preuve. La résolution demande un retour à la normale observé, et un filtre par défaut ne doit pas cacher un défaut pris en charge.'),
  mission(6,'Une alerte qui mérite un appel','Définis et teste un canal et une escalade sur le symptôme opérationnel.')
],[
  ['Quelles informations minimales contient une alerte ?', 'Objet, état, impact ou gravité, périmètre, responsable et première action.'],
  ['À quoi sert une temporisation de persistance ?', 'À retenir les conditions trop brèves avant d’envoyer un appel.'],
  ['Quand une escalade de l’atelier peut-elle partir ?', 'Après l’envoi initial, à échéance du délai, si la condition et les règles d’acheminement restent valides.'],
  ['Quelle trace fournit un acquittement ?', 'Une prise en charge commentée et bornée dans le temps.'],
  ['Quel signal utiliser pour surveiller la fatigue d’alerte ?', 'Par exemple, appels par astreinte et proportion d’appels sans action possible.']
],['Le canal dépend du délai d’action utile.','Les délais de contrôle, confirmation, persistance et escalade s’additionnent.','Évalue la qualité d’une règle avec ses envois effectifs et son action.'])
);
function kindOrder(){
  return game('order','Tester l’acheminement','Place les étapes dans l’ordre du test en laboratoire.',{items:[
    'Identifier le service, le responsable et la condition persistante',
    'Appliquer la règle et le calendrier',
    'Observer l’envoi initial après persistance',
    'Vérifier l’escalade après le délai',
    'Acquitter et vérifier que l’état reste visible'
  ]});
}
G.CHAPTERS.push(
chapter(8,'SLI, SLO et SLA',17,
  'Karim demande un indicateur partagé de la fiabilité, adossé à un périmètre et à une fenêtre.',
  ['Formuler un indicateur de niveau de service','Calculer un budget d’erreur et sa consommation','Expliquer l’écart entre objectif interne et engagement contractuel'],[
  say('Définir l’événement éligible',`<p>Un <b>SLI</b> (<i>Service Level Indicator</i>, indicateur de niveau de service) mesure le service. Exemple de succès : « nombre de requêtes éligibles réussies / nombre de requêtes éligibles ». Donne la source de mesure, les codes considérés comme succès et les exclusions voulues. Un refus métier attendu peut être un succès technique du parcours. Un timeout côté client peut ne pas atteindre le serveur. Une mesure côté navigateur ou un test externe complète la vue du backend.</p>
  <p>Un <b>SLO</b> (<i>Service Level Objective</i>, objectif de niveau de service) est une cible appliquée à un SLI sur une fenêtre, par exemple 99,9 % de requêtes réussies sur 30 jours glissants. Exprime les heures, les sites et les actions incluses. Une métrique d’infrastructure liée au service aide au diagnostic. La cible utilisateur se fonde sur un critère du parcours.</p>
  <p>Un <b>SLA</b> (<i>Service Level Agreement</i>, accord de niveau de service) est un engagement entre parties, généralement avec conditions de mesure, responsabilités, exclusions et conséquences définies. La cible interne peut être plus exigeante pour conserver une marge d’action. L’équipe publie ses conventions de mesure et rapproche les deux vues avant la revue. Pour Aurora, le SLO de billetterie aide à décider de priorités, tandis que le contrat du prestataire définit ses propres événements et périodes.</p>`),
  explore(7,'Vérifier le SLO actuel','Un objectif de succès est déjà enregistré pour la billetterie dans l’application SLO de Grafana.','Ouvre la fiche Succès billetterie depuis Applications › SLO.',L=>opened(L,'slo/billets-dispo'),'graf'),
  say('Le budget en événements',`<p>Avec 100 000 requêtes éligibles et une cible à 99,9 %, 100 requêtes peuvent être mauvaises. Si 68 ont échoué, il reste 32 et 68 % du budget est consommé. La cible est satisfaite lorsque la mesure est au moins égale à l’objectif. Un reste négatif indique un dépassement. Un volume différent change le budget en nombre d’événements.</p>
  <p>Sur un indicateur de disponibilité basé sur le temps, 99,9 % sur 30 jours de 24 heures laisse 43,2 minutes. Ce calcul convient à un dénominateur de durée. Un SLO construit sur les requêtes ne se convertit pas directement en minutes : une minute au pic représente plus d’événements qu’une minute la nuit. Compare toujours l’expression de l’indicateur avec son unité de budget.</p>
  <p>Définis le traitement des périodes sans observations. Si l’échantillon est vide, affiche une mesure indéterminée et un indicateur de couverture. Des trous systématiques peuvent occulter une panne réseau ou une défaillance du collecteur. L’équipe doit examiner les lacunes avant de décider que le niveau de service est atteint.</p>`),
  game('supBudget','Calculer le budget d’erreur','Entre le nombre d’événements restants et le pourcentage consommé.'),
  say('La vitesse de consommation',`<p>Le burn rate d’une fenêtre est la fraction mauvaise observée divisée par la fraction mauvaise permise par la cible. Avec un objectif à 99,9 %, une fraction mauvaise de 1 % correspond à un burn rate de 10. À trafic et qualité constants, ce rythme épuise le budget dix fois plus vite que le rythme admis à long terme. Sur Aurora, le rythme change fortement entre jour de match et heures creuses.</p>
  <p>Deux fenêtres peuvent prévenir deux classes de défaut. Une courte fenêtre détecte une dégradation récente et une fenêtre plus longue confirme qu’elle persiste. Choisis des seuils qui captent une fraction significative du budget et un minimum de volume. Une chute éphémère au faible trafic mérite souvent une observation avant un appel.</p>
  <p>Le budget sert à arbitrer. Quand la consommation dépasse la politique convenue, concentre les changements sur la fiabilité. Une réponse pertinente peut être un contrôle supplémentaire du prestataire, le déplacement d’un lot ou une consolidation du réseau. Le budget, les preuves d’impact et les risques du changement doivent figurer dans le point de décision.</p>
  ${ref('https://sre.google/workbook/alerting-on-slos/','Google SRE Workbook, Alerting on SLOs')}`),
  quiz('Le service a un SLO de 99,9 % de succès et 1 % d’échecs sur une fenêtre. À quel rythme consomme-t-il le budget sur cette fenêtre ?',[
    '0,1 fois','1 fois','10 fois'],
    2,'Le taux permis est 0,1 %. Le taux mesuré est 1 %. Le rapport des deux vaut 10. La projection à plus long terme suppose un rythme et une activité comparables.'),
  say('Latence sous borne et populations',`<p>Un SLO de latence peut compter les événements en dessous d’une borne instrumentée : 95 % sous ou à 500 ms. Avec un histogramme classique, lis le compteur cumulatif correspondant à la limite 0,5 et rapporte son augmentation à l’augmentation du compteur total. Assure-toi que les observations éligibles se retrouvent dans le dénominateur et que le caractère inclusif de la borne est connu.</p>
  <p>Le p95 présente un inverse : à quelle durée correspond le 95e centile estimé ? Un objectif sous borne préserve la lecture en fraction et permet de calculer directement un budget. Il est possible de tenir le taux de succès avec beaucoup de réponses lentes ou d’avoir une latence faible parce qu’un backend refuse rapidement. Le tableau doit donc conserver les deux vues.</p>
  <p>Un objectif de service a un propriétaire et une date de revue. Garde son identifiant lorsque tu ajustes la rédaction, mais trace les changements de définition pour éviter de juxtaposer des mesures incompatibles. Les équipes qui répondent aux guichets et à la direction doivent se mettre d’accord sur la définition avant la période de forte activité.</p>`)
],[
  ['Que mesure un SLI ?', 'Une propriété observable du service sur un périmètre défini.'],
  ['Qu’est-ce qu’un SLO ?', 'Une cible de niveau de service appliquée à un SLI et à une fenêtre.'],
  ['Qu’est-ce qu’un SLA ?', 'Un engagement entre parties qui précise conditions, responsabilités et conséquences.'],
  ['Quel budget donne 99,9 % pour 100 000 événements éligibles ?', '100 événements mauvais admissibles.'],
  ['Comment calculer le burn rate ?', 'Fraction mauvaise observée divisée par la fraction mauvaise autorisée.']
],['Le chiffre de fiabilité dépend de la définition des bons et mauvais événements.','Le budget a l’unité du dénominateur.','Le burn rate indique la vitesse de consommation sur la fenêtre mesurée.']),

chapter(9,'Tableaux et planification de capacité',17,
  'La direction attend une décision de financement tandis que l’équipe cherche où investiguer.',
  ['Adapter les panneaux au public','Transformer une pente de stockage en marge de décision','Documenter les échéances et les hypothèses'],[
  say('Le tableau d’exploitation',`<p>La vue d’astreinte doit répondre rapidement : quels services sont touchés, depuis quand, quel contrôle amont donne la première piste et quelle action est déjà en cours ? Garde un aperçu des états confirmés, des lacunes de collecte, de la dernière notification et des signaux en tendance. Les liens vont vers les hôtes, services, requêtes, journaux et flux avec un périmètre lisible.</p>
  <p>Dans un graphique, indique l’unité, le pas et l’horizon, puis l’origine de la référence. Si un seuil est représenté, donne le sens du dépassement. La couleur accompagne des libellés, un symbole ou une valeur. Une lacune de mesure doit produire un trou ou un statut de couverture, évitant de donner la même impression qu’une activité nulle.</p>
  <p>Segmente les panneaux par question. Pour qualifier une dégradation, relève le trafic, les erreurs, la latence et la saturation. Pour attribuer un volume, affiche le point d’observation et ouvre le détail des flux. Pour expliquer la règle d’alerte, ouvre la condition, le délai, les inhibitions et l’historique des envois. Garde l’accès au clavier et des tables lisibles lorsque le graphe est indisponible.</p>`),
  sort('Adapter la lecture au public',['Équipe d’exploitation','Direction'],[
    ['Dernières tentatives du plugin et état SOFT',0,'La fiche sert à enquêter sur un contrôle.'],
    ['Objectif de succès sur 30 jours et évolution du budget',1,'Cette synthèse soutient les arbitrages du service.'],
    ['Classement des conversations avec ports et exportateur',0,'L’équipe relève le point de mesure et l’impact technique.'],
    ['Risque à 90 jours et décision de financement',1,'La décision doit porter une échéance et un responsable.'],
    ['Point de collecte en échec et chemin HTTP',0,'Le détail du scrape aide à réparer la collecte.']
  ]),
  say('Le tableau de direction',`<p>Karim veut connaître le résultat produit, l’évolution, les risques et les décisions. Présente la disponibilité et la latence dans leurs fenêtres, le périmètre, un verdict et le budget. Ajoute les incidents structurants et la prochaine décision. La direction peut revenir à la preuve par un lien, mais la vue principale doit rester lisible dans une revue de quinze minutes.</p>
  <p>Une moyenne mensuelle peut dissimuler l’incident de l’ouverture des portes. Mets côte à côte une période d’activité comparable et le détail du jour de match. Relève aussi l’échantillon et la couverture. Évite de mettre les compteurs d’interfaces et les séries individuelles dans la synthèse, sauf lorsqu’ils documentent un arbitrage.</p>
  <p>Un tableau se maintient comme un produit d’exploitation. Renomme ou retire les panneaux qui n’ont plus de propriétaire. Valide les requêtes avec les mêmes conventions de mesure que les SLO. Lorsque les menus et graphes pointent vers des sources dynamiques, vérifie la navigation et explique les cas de liste vide, de données inconnues ou de droits d’accès limités.</p>`),
  say('Du niveau courant à l’horizon',`<p>Mesure la capacité utile, le niveau courant, les pics et la tendance par période comparable. Sur un stockage, utilise la capacité réellement allouable et juge la marge qui doit rester pour les maintenances et la réplication. Sur un lien, compare les pointes aux invariants de délai et de perte. Une moyenne faible peut masquer les heures régulières de blocage.</p>
  <p>Une pente de 0,22 point de pourcentage par jour avec une dernière mesure de 65 % donne environ (85 – 65) / 0,22, soit 91 jours avant 85 % si la tendance tient. Compare ensuite cet horizon au délai de mise en service (achat, livraison, installation) : s’il est plus court que ce délai, il faut décider tout de suite. L’outil trace une régression sur les points disponibles et donne un écart résiduel. Un changement de rétention, une importation ou une suppression massive casse les hypothèses de cette projection. Vérifie la distribution et les dates de changement.</p>
  <p>Le p95 indique une valeur représentative du haut de la distribution. Le maximum conserve le pic observé. Ces valeurs doivent partager une plage et un pas, car un relevé lent peut manquer une poussée courte. Pour planifier, évalue également un scénario de croissance forte et le coût d’une capacité temporaire.</p>`),
  explore(7,'Calculer une projection','La fiche Capacité possède les paramètres de l’analyse.','Sur srv-fichiers01/disk, calcule 30 jours et un garde-fou de 85 %.',L=>{
    const r=L.observed['capacity:srv-fichiers01/disk'];return r?.days===30&&r.limit===85;
  }),
  say('Écrire la note de décision',`<p>Commence avec le service : partages métiers d’Aurora. Donne le signal : stockage de srv-fichiers01, fenêtre 30 jours et garde-fou 85 %. Rapporte la pente et l’intervalle estimé de franchissement. Donne le délai d’achat, de livraison et d’intégration de 90 jours, puis l’écart à la marge. Indique la personne qui peut traiter le chiffrage et la date du prochain point.</p>
  <p>Mentionne les hypothèses sensibles : saisonnalité des fichiers, campagnes de billetterie, copies de sauvegarde et évolution des rétentions. Ajoute une vérification qui peut modifier la décision avant le financement. Un transfert ou une relocalisation récente explique parfois la pente. La capacité future doit aussi prendre en compte les reconstructions, les mises à niveau et la marge de fonctionnement dégradé.</p>
  <p>Le tableau de direction garde le résultat et la décision, tandis que le tableau d’exploitation expose la mesure détaillée, la source et les contrôles. Le carnet relie les deux. Dans l’atelier, le délai calculé n’engage pas une commande réelle, mais il force l’opérateur à anticiper la décision en fonction du délai d’exécution.</p>
  <div class="tip">Dans la console : la projection se calcule dans Centreon › Rapports › Capacité, les objectifs dans Grafana › Applications › SLO, les vues dans Grafana › Tableaux de bord › Parcourir.</div>`),
  quiz('Une projection donne 70 jours avant 85 % de stockage. Le délai de mise en service est 90 jours. Quel message transmettre ?',[
    'Marge inférieure de 20 jours au délai : décider maintenant, prévoir une mesure transitoire','Relancer la projection sur 7 jours pour obtenir une pente plus récente avant de conclure','Relever le garde-fou à 90 % pour regagner les 20 jours manquants avant l’achat'],
    0,'La commande doit couvrir le délai complet, validation et installation incluses : la fenêtre d’action est déjà négative. Une fenêtre courte rend la pente instable, et déplacer le garde-fou consomme la marge de maintenance.'),
  mission(7,'Présenter le risque de capacité','Publie les vues de l’équipe et de Karim avec la note de stockage.')
],[
  ['Quelle information distingue un tableau de direction ?', 'Résultat du service, évolution, risque et décision, avec source et fenêtre.'],
  ['Que signifie une pente de 0,22 point par jour ?', 'La part utilisée progresse d’environ 0,22 point de pourcentage par jour.'],
  ['Comment approximer le délai jusqu’à un garde-fou ?', 'Écart jusqu’au garde-fou divisé par la pente positive, sous hypothèse de tendance stable.'],
  ['Pourquoi présenter p95 et maximum ensemble ?', 'Le p95 situe le haut courant de la distribution et le maximum garde le pic observé.'],
  ['Quand lancer une décision de capacité ?', 'Avant que l’horizon projeté soit inférieur au délai total de mise en service.']
],['L’audience décide quels panneaux et quel niveau de détail sont nécessaires.','La prévision porte une période, une pente et des hypothèses.','La prévision devient une décision lorsqu’on la compare au délai disponible.']),

chapter(10,'Enquêter et transmettre avec des preuves',16,
  'Le responsable de quart reconstitue la séquence et prépare les vérifications pour la relève.',
  ['Construire une chronologie vérifiable','Distinguer lacune de collecte et absence de trafic','Écrire une passation et définir un signal de retour à la normale'],[
  say('Aligner les horloges',`<p>Prends la chronologie du premier appel et sélectionne une fenêtre de cinq à quinze minutes qui l’entoure. Dans mon01, les transitions confirmées suivent les tentatives. Dans les flux, l’heure d’export peut être postérieure à la fin de la conversation. Dans le prestataire, l’heure peut être en UTC alors que l’astreinte parle heure de Paris. Note les fenêtres et normalise avant d’établir l’ordre des causes possibles.</p>
  <p>Une règle d’alerte déclenchée plus tard que le premier appel peut rester correctement configurée si elle devait confirmer une persistance. Vérifie latence de collecte, durée de vérification, périodes et destinataires. Ajoute la preuve qu’un signal de couverture était disponible. Une chronologie fiable mentionne la première observation de chaque signal, puis le moment de sa confirmation et celui de l’action.</p>`),
  explore(8,'Première lecture de la soirée','Les journaux, les règles et les vues du collecteur partagent une même horloge.','Ouvre Journaux depuis le menu.',L=>opened(L,'journals')),
  say('Valider la couverture',`<p>Pour chaque hypothèse, repère une preuve indépendante. Un agent SNMP peut répondre alors que l’export de flux est coupé. Un endpoint de métriques peut répondre alors que son job est désactivé. Un contrôle actif peut être normal alors que l’émetteur des résultats passifs s’est arrêté. Le tableau de couverture aide à distinguer le silence du capteur d’un signal opérationnel stable.</p>
  <p>Vérifie si l’absence vient de la source, du transport, du collecteur, de l’agrégation ou du tableau. Une requête PromQL vide peut provenir d’un filtre trop strict. Un historique vide d’un service peut provenir d’une règle ajoutée tardivement. Une lecture sur un autre point d’observation teste une autre hypothèse. Documente la différence de périmètre entre les deux prélèvements.</p>`),
  match('Choisir la preuve indépendante',[
    ['Pas de flux dans le filtre sFlow','Vérifier exportateur, ratio et compteur d’interface'],
    ['PromQL renvoie un vecteur vide','Vérifier cible, scrape et étiquettes'],
    ['Dernier résultat passif très ancien','Vérifier producteur et âge de réception'],
    ['Aucune notification bien que CRITICAL','Vérifier période, dépendance, délai et acquittement']
  ]),
  say('Tracer la validation',`<p>Sur web01, compare le nombre de requêtes, l’erreur et le volume sur la même fenêtre. Sur fw01, sépare le volume du lot et l’utilisation de sortie. Sur sw-stade01, relève la perte et l’état du lien. Pour le relais Paris, attache le SLI de collecte et le SLI de service aux jobs corrects. Le dossier d’incident doit permettre de retrouver les résultats et les hypothèses invalidées.</p>
  <p>Une note de passation utile contient l’impact, les mesures datées, les changements réalisés, les responsables et la prochaine vérification. Pour le retour à la normale, donne un critère mesurable : trois contrôles stables, une file qui revient sous son niveau d’enquête avec trafic normal, et un taux d’erreur acceptable sur une fenêtre récente. L’heure de surveillance et la condition d’escalade évitent les confusions entre les relèves.</p>`),
  quiz('La sortie IPFIX ne montre aucun trafic à cause d’un modèle absent. Quel libellé est approprié dans le bilan ?',[
    'Trafic nul sur le lien pendant la fenêtre','Couverture de collecte insuffisante sur cette fenêtre','Exportateur hors service sur cette fenêtre'],
    1,'L’absence de modèle empêche d’interpréter des enregistrements reçus. Le bilan doit nommer la lacune de couverture. Le trafic du lien et l’état de l’exportateur se vérifient séparément.'),
  say('Fermer la boucle',`<p>Une fois le service rétabli, observe la reprise du trafic et le signal de résolution. Compare avec la demande initiale du guichet et confirme que les transactions aboutissent. Les acquittements peuvent disparaître au rétablissement. Les fenêtres de maintenance doivent expirer. Si une configuration temporaire était nécessaire, assigne sa révision et choisis le ticket où son retrait sera suivi.</p>
  <p>La revue examine quelle alerte a été utile, laquelle est arrivée tard, comment la collecte a réagi et quels contrôles gagneraient à devenir plus précis. Actualise les tableaux et le runbook, puis rejoue un cas contrôlé. Une décision d’amélioration a un propriétaire, une preuve attendue et une date de vérification.</p>`)
],[
  ['Pourquoi normaliser les horodatages avant corrélation ?', 'Les systèmes utilisent des fuseaux et des moments d’émission différents.'],
  ['Que fournit la preuve indépendante dans une enquête ?', 'Un autre signal ou point de mesure pour confirmer ou invalider l’hypothèse.'],
  ['Quel est le risque d’un vecteur PromQL vide assimilé à zéro ?', 'Une rupture de collecte ou un filtre erroné peut être interprété comme une absence d’erreurs.'],
  ['Que contient une passation de quart ?', 'Impact, preuves datées, actions, responsables et prochaine vérification.'],
  ['Quand la restauration est-elle établie ?', 'Lorsque des observations pertinentes confirment durablement la reprise du parcours et la normalité des signaux.']
],['La chronologie distingue détection, confirmation, notification et action.','Une lacune de collecte s’affiche comme une lacune.','La passation fixe les conditions mesurables de la prochaine décision.']),

chapter(11,'Soirée de match',42,
  'Les premières lenteurs arrivent avant le pic. Tu prends en charge la billetterie avec une astreinte distribuée.',
  ['Réunir preuves réseau, synthétiques et applicatives','Appliquer la chaîne de notification et sa vérification','Assembler tableau de situation et passation exploitable'],[
  say('20 h 30 : décision de quart',`<p>Léa confirme que les paiements ralentissent aux guichets. La page d’accueil répond toujours. Sofiane inspecte le lien de stade et voit des pertes. Quentin soupçonne un lot de sauvegarde au même moment. Karim demande un point avant le pic. Ton premier rôle est d’aligner les mesures et de donner à chaque équipe un signal qu’elle peut vérifier.</p>
  <p>Prends une preuve de défaut HTTPS depuis mon01. Compare au contrôle planifié et au signal métier connu. Fixe l’adresse et le point de collecte avant d’explorer les flux. La source dominante n’explique pas automatiquement toutes les plaintes. Vérifie si les erreurs 5xx, les files et la saturation changent dans le même intervalle.</p>`),
  game('order','Prioriser les actions du quart','Remets en ordre la démarche de coordination.',{items:[
    'Confirmer l’impact du parcours et fixer la fenêtre d’enquête',
    'Relever les preuves indépendantes du réseau et de l’application',
    'Appliquer les dépendances et la règle de notification ciblée',
    'Vérifier l’envoi puis consigner la prise en charge',
    'Publier la vue et transmettre les prochaines vérifications'
  ]}),
  say('Conserver des périmètres indépendants',`<p>Le ping de web01 dépend, pour sa notification dans cette mission, de la perte constatée sur le commutateur du stade. Le HTTPS reste un signal propre. Au relais Paris, vérifie le scrape et isole les séries avec <code>job</code>. Ne compare pas les latences d’un job dont le trafic est entièrement différent sans afficher les volumes et la couverture.</p>
  <p>La règle de billetterie porte le symptôme, un délai de persistance et une chaîne d’astreinte. Une fois la première notification visible, acquitte avec un commentaire et une durée. Dans la passation, indique le service, le premier destinataire, l’heure de reprise et les conditions qui justifieraient l’escalade. Le journal de simulation conserve la trace des envois qui ont réellement été produits.</p>`),
  quiz('Le relais Paris a up = 1 et le paiement reste lent. Quelle conclusion peux-tu formuler ?',[
    'Le scrape fonctionne ; reste à lire trafic, erreurs et latence du relais','Le relais est hors de cause, la lenteur vient du prestataire','Le relais répond, donc ses métriques de latence sont sous le seuil'],
    0,'up décrit seulement le résultat de la collecte. La latence, les erreurs et la dépendance prestataire répondent à d’autres questions : relève chacune dans son périmètre.'),
  say('Le point de Karim',`<p>Le tableau d’exploitation affiche incidents, flux, objectifs et couverture. La note nomme le transfert de sauvegarde dominant sur fw01, le contrôle du stade et le relais. Assigne à Réseau la validation du trajet et du taux de perte, à Plateforme la comparaison du parcours et l’analyse de la file, et au support la vérification auprès des guichets.</p>
  <p>La suite immédiate est mesurable : observer le débit de vidage de la file, la qualité au relais, l’évolution des octets de sauvegarde et les retours du support. Après une décision de réduction de charge, vérifie que le pic de latence retombe à volume équivalent. Quand les conditions du service se stabilisent, décris le retour à la normale et précise l’heure du prochain contrôle.</p>`),
  sort('Transmettre le bon signal',['Réseau','Plateforme','Service Desk'],[
    ['Perte du port de transit et volume de sauvegarde',0,'Réseau vérifie les chemins, interfaces et volumes.'],
    ['Durée du paiement et file de traitement',1,'Plateforme vérifie le service et ses dépendances.'],
    ['Guichets touchés et confirmation de reprise',2,'Le support collecte l’impact utilisateur et le retour.'],
    ['Scrape du relais et taux de 5xx par job',1,'Plateforme compare les signaux applicatifs après validation de la collecte.']
  ]),
  mission(8,'Finale · la billetterie en soirée','Remets l’exploitation sous contrôle et prépare la passation de l’astreinte.')
],[
  ['Quelle première mesure confirme la plainte métier ?', 'Un contrôle du parcours utilisateur ou de ses transactions réelles.'],
  ['Pourquoi garder un signal HTTPS indépendant du ping aval ?', 'Il décrit un symptôme applicatif, avec une action qui peut rester utile malgré une cause amont.'],
  ['Que vérifie le premier envoi de règle ?', 'La condition, sa persistance, le calendrier, le routage et la consigne au bon moment.'],
  ['Quels panneaux conduisent l’astreinte du symptôme vers sa preuve ?', 'Incidents, flux, objectifs et couverture avec liens vers les mesures détaillées.'],
  ['Quand finir la passation ?', 'Après avoir consigné les responsables, les preuves, l’action et l’heure du prochain point.']
],['Corrèle les mesures à la même fenêtre et en tenant compte des points de collecte.','Teste l’action de la notification et relève l’état confirmé.','La décision et sa preuve doivent être réutilisables par l’équipe suivante.'])
);
})(typeof window !== 'undefined' ? window : globalThis);
