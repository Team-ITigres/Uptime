(function (G) {
'use strict';
const labs = G.LABS;
const badges = ['Le bon type','Quatre serveurs et un pingouin','Bienvenue chez Aurora','Fonction de confiance','Périmètre signé','Mémoire de l’annuaire','Cap sur Entra','Le bulletin de 6 h 30'];
G.COURSE = {
  termBanner: G.PW.engine.termBanner + '\nScript : Set-Content -Path x.ps1 -Value @\' , tes lignes, puis \'@ seul (#annuler abandonne).',
  ach: labs.map((l,i) => ['powershell-succes-' + l.n, badges[i], 'Valider la mission « ' + l.title + ' ».']),
  missionAch: Object.fromEntries(labs.map(l => [l.id,'powershell-succes-' + l.n]))
};
const say = (t,b) => ({k:'say',t,b});
const quiz = (q,o,a,e,pari=false) => ({k:'quiz',q,o,a,e,try:pari});
const game = (g,t,b,opts={}) => ({k:'game',g,t,b,opts});
const match = (t,pairs) => game('match',t,'Associe chaque expression à son effet.',{pairs});
const term = (t,goal,example,check,tip,win) => game('pwTerminal',t,'Travaille dans une session indépendante. Tu peux reprendre les commandes de la leçon.',{goal,example,check,tip,win});
const mission = n => ({k:'mission',lab:labs[n-1].id,t:labs[n-1].title,b:labs[n-1].brief.split('</p>')[0]+'</p>'});
const recap = (...pts) => ({k:'recap',pts});
const chapters = G.CHAPTERS = [];
function chapter(title,mins,pitch,learn,scenes,cards) {
  const i = chapters.length;
  chapters.push({id:'c'+i,name:i===0?'Prologue':i===11?'Finale':'Chapitre '+i,title,mins,pitch,learn,scenes,cards});
}
const code = str => '<pre class="cfgx">'+G.GAMEKIT.esc(str)+'</pre>';
const ps = String.raw;

chapter('Le rapport que personne ne veut refaire',9,
'À 9 h 30, le fichier de suivi de Karim contient encore les chiffres de vendredi.',
['Repérer le contexte de la session','Trouver une commande par son nom','Interroger l’aide locale'],[
say('Une capture de trop',ps`<p>Léa t’envoie une capture du Gestionnaire des tâches. « C’était avant ou après le redémarrage ? » Silence. Au même moment, Karim réclame les cinq plus gros consommateurs de mémoire. À la boutique, Thomas attend qu’on débloque sa session. Tu pourrais ouvrir trois outils, recopier cinq nombres et rejoindre la réunion. Demain, la question reviendra.</p>
<p>Tu prends place sur <b>ADM-QL01</b>, le poste d’administration de Quentin. L’objectif de la matinée est de laisser à Léa une procédure qu’elle pourra relancer, avec le nom de la machine, une unité et un résultat vérifiable. À la fin du parcours, la relève trouvera un bulletin complet à 6 h 30.</p>`),
quiz('Dans bash, <code>ps aux | grep sshd</code> fait passer du texte d’une commande à l’autre. Sous PowerShell, <code>Get-Process</code> affiche un tableau de quatre colonnes : Id, nom, temps processeur et mémoire. Que reçoit la commande placée après la barre verticale ?',
['Le texte des lignes affichées, exactement comme dans bash','Chaque processus en entier, y compris des informations hors des colonnes','Uniquement les quatre colonnes visibles, découpées en champs'],1,
'Entre commandes PowerShell, le tuyau transporte des <b>objets</b> : des fiches complètes, dont l’écran ne montre que quelques champs. Le texte n’est fabriqué qu’à l’affichage final. Penser « comme bash » est le réflexe naturel, mais il n’y a ici rien à découper avec cut ou awk. Croire que seules les colonnes visibles voyagent est l’autre piège : la vue est une simple mise en forme.',true),
say('Un objet, c’est une fiche',`<p>Un <b>objet</b> ressemble à une fiche d’inventaire. Chaque case porte un nom et une valeur : ce sont ses <b>propriétés</b>. Le processus <code>pwsh</code> a une propriété <code>Id</code> qui vaut 4420, une propriété <code>Path</code> qui donne le chemin de son programme, une propriété <code>StartTime</code> qui donne son heure de lancement.</p>
<p>L’objet porte aussi des <b>méthodes</b>, des actions qu’il sait faire, par exemple <code>Kill()</code> pour s’arrêter. Le tableau affiché à l’écran n’est qu’un résumé de quelques propriétés. Ouvre une fiche pour le constater.</p>`),
game('pwFiche','Derrière les colonnes','Ouvre les fiches et trouve l’information qu’aucune colonne n’affiche.'),
say('Lire l’invite avant de commencer',ps`<p><code>PS C:\Scripts&gt;</code> indique le dossier courant, comme le <code>~$</code> de bash. Il ne garantit ni ton identité ni la machine ciblée. Le programme <code>pwsh</code> lance PowerShell 7, qui tourne sous Windows comme sous Linux. Sous Windows, <code>powershell.exe</code> lance l’ancien Windows PowerShell 5.1, une autre édition. Ses <b>modules</b>, des paquets de commandes comparables aux paquets apt, peuvent différer : une tâche qui réussit chez toi peut échouer sur un serveur.</p>
${code('$PSVersionTable\nGet-Location')}
<p><code>$PSVersionTable</code> est une variable fournie par PowerShell : elle affiche l’édition et la version du moteur. <code>Get-Location</code> joue le rôle de <code>pwd</code>.</p>`),
say('Verbe-Nom : des noms qui se devinent',`<p>Sous bash, les noms sont courts et historiques : <code>ls</code>, <code>ps</code>, <code>systemctl</code>. Une commande PowerShell, appelée <b>cmdlet</b>, suit le modèle <b>Verbe-Nom</b> : <code>Get-Service</code> lit les services, <code>Stop-Service</code> en arrête un. <code>Get</code> lit, <code>Set</code> modifie, <code>New</code> crée, <code>Remove</code> supprime.</p>
${code('Get-Command -Noun Service\nGet-Command -Verb Stop')}
<p><code>Get-Command</code> cherche parmi les commandes disponibles : <code>-Noun</code> filtre la partie après le tiret, <code>-Verb</code> la partie avant. Un nom trouvé ne garantit pas les droits pour l’exécuter.</p>`),
game('match','Devine la commande','Associe chaque cmdlet à son effet. Le verbe et le nom suffisent.',{pairs:[
['Get-Service','Lire l’état des services'],['Stop-Service','Arrêter un service'],['New-Item','Créer un fichier ou un dossier'],['Remove-Item','Supprimer un fichier'],['Get-Command','Chercher une commande disponible']
]}),
say('Lire une fiche de commande',`<p>Un <b>service</b> Windows est l’équivalent d’une unité systemd : un programme d’arrière-plan qui démarre seul ou à la demande. Tu connais le nom <code>Get-Service</code>, qui joue le rôle de <code>systemctl status</code>. Comme <code>man</code> sous Linux, <code>Get-Help</code> ouvre sa fiche. Demande des exemples, puis lis la syntaxe. Les crochets de la documentation signalent un élément facultatif. Le type <code>String[]</code> accepte plusieurs chaînes. Ne saisis ni les crochets de la syntaxe ni le nom du type à la place de ta valeur.</p>
${code('Get-Help Get-Service -Examples\nGet-Service -Name WinRM,sshd')}
<p>Sur un poste sans aide détaillée installée, la fiche locale peut être réduite. Dans le simulateur, les exemples sont embarqués. Tab complète un nom, la flèche vers le haut rappelle un essai. Utilise les noms complets dans les scripts que tu transmets à Sofiane.</p>`),
term('Première prise en main','Consulte l’aide de Get-Service.','Get-Help Get-Service -Examples',
(L,a)=>a.ev(L,'help',e=>/^Get-Service$/i.test(e.target)),'Passe le nom de la commande après Get-Help. Le paramètre -Examples cible les cas d’usage.',
'Tu as interrogé la bonne fiche. Get-Service seul aurait demandé un inventaire.'),
quiz('Quelle commande cherche les commandes dont le nom métier est Service ?',
['Get-Command -Noun Service','Get-Command -Verb Service','Get-Help Service'],0,
'Le paramètre -Noun filtre la partie située après le tiret. -Verb filtre la partie située avant, comme Get ou Set. Get-Help cherche des rubriques d’aide, sans filtrer les commandes par leur nom.'),
recap('Vérifie l’édition de PowerShell et le dossier actif.','Cherche le verbe et le nom avec Get-Command.','Ouvre les exemples avant d’essayer un paramètre inconnu.')
],[
['Quel exécutable lance PowerShell 7 ?','pwsh ou pwsh.exe sous Windows.'],
['Quelle variable décrit la version du moteur PowerShell ?','$PSVersionTable, notamment PSVersion et PSEdition.'],
['Comment chercher les commandes PowerShell liées aux services ?','Get-Command -Noun Service.'],
['Comment demander les exemples de Get-Service ?','Get-Help Get-Service -Examples.'],
['Que signifie String[] dans une syntaxe PowerShell ?','Un tableau de chaînes de caractères.']
]);

chapter('Sous les colonnes, les objets',27,
'Retrouve les cinq processus les plus gourmands et l’événement qui explique le ticket de Thomas.',
['Explorer un type .NET','Composer un pipeline de tri et de projection','Exporter des mesures et filtrer un journal'],[
say('Ce qui passe dans le tuyau',`<p>Exécute <code>Get-Process</code>. Chaque résultat représente un processus à l’instant de la lecture. Il possède un identifiant numérique <code>Id</code>, un nom <code>ProcessName</code> et un ensemble de travail en mémoire physique <code>WS</code>, exprimé en octets. L’identifiant distingue deux processus portant le même nom sur cette machine à cet instant.</p>
${code('Get-Process | Get-Member\nGet-Process | Select-Object -First 1 ProcessName,Id,WS')}
<p><code>Get-Member</code> inspecte le type reçu. Une <b>Property</b> donne une valeur, une <b>Method</b> représente une opération. En utilisant la barre <code>|</code>, tu laisses PowerShell énumérer la collection. Inspecter le tableau lui-même avec <code>Get-Member -InputObject</code> dans PowerShell réel répondrait à une autre question.</p>`),
term('Le dictionnaire de l’objet','Inspecte le type des processus avec Get-Member.','Get-Process | Get-Member',
(L,a)=>a.ev(L,'gm',e=>e.typeName==='System.Diagnostics.Process'),'Envoie directement la sortie de Get-Process dans Get-Member.',
'System.Diagnostics.Process fournit les mesures. Les membres d’un service seraient différents.'),
say('Garder certaines fiches',`<p>Léa veut exclure les petits processus. <code>Where-Object</code> joue le rôle de <code>grep</code>, mais il teste une propriété au lieu de chercher un mot. Entre les accolades, <code>$_</code> désigne la fiche en cours d’examen et <code>$_.WS</code> sa mémoire. <code>100MB</code> est compris par PowerShell comme 100 mébioctets.</p>
${code('Get-Process | Where-Object { $_.WS -gt 100MB }')}
<p>Les comparaisons s’écrivent comme dans le <code>test</code> de bash : <code>-gt</code> supérieur, <code>-lt</code> inférieur, <code>-eq</code> égal, <code>-ne</code> différent. <code>-and</code> exige deux conditions à la fois.</p>`),
term('Le tamis de Léa','Range dans $gros les processus dont WS dépasse 100MB.','$gros = Get-Process | Where-Object { $_.WS -gt 100MB }; $gros',
L=>Array.isArray(L.psVars?.gros) && L.psVars.gros.length===4 && L.psVars.gros.every(p=>p.WS>100*1048576),
'Commence par $gros = , puis Get-Process, une barre verticale et Where-Object { $_.WS -gt 100MB }. Le signe = range le résultat dans la variable, comme x=$(…) en bash.',
'Quatre fiches passent le filtre, entières : tu peux encore lire $gros[0].Path.'),
say('D’abord les lignes, ensuite les colonnes',`<p>Une fois les lignes choisies, <code>Sort-Object</code> trie comme <code>sort</code> et <code>Select-Object</code> garde certaines fiches et certaines propriétés : <code>-First 3</code> retient les trois premières, comme <code>head -3</code>.</p>
${code('Get-Process | Where-Object { $_.WS -gt 100MB } | Sort-Object WS -Descending | Select-Object -First 3 ProcessName,Id,WS')}
<p>Le tri compare ici des nombres. Le faire après une conversion en chaînes peut placer « 90 » avant « 800 » en ordre décroissant. Autre piège, <code>-First 3</code> avant le tri limite définitivement les candidats. Un tri global doit connaître l’ensemble des objets avant de pouvoir rendre le premier.</p>`),
say('Le contrat du CSV',ps`<p>Karim veut un fichier <b>CSV</b> (<i>Comma-Separated Values</i>), un tableau en texte que son tableur ouvre, avec une colonne <code>RAM_MB</code>. <code>1MB</code> vaut 1 048 576 octets. Pour créer cette colonne, on écrit une <b>propriété calculée</b> sous forme de table de hachage <code>@{clé=valeur; clé=valeur}</code> : <code>Name</code> donne le titre, <code>Expression</code> le calcul fait sur chaque fiche. <code>[math]::Round(x, 1)</code> arrondit à une décimale.</p>
${code(ps`Get-Process | Select-Object ProcessName,Id,@{Name='RAM_MB';Expression={[math]::Round($_.WS / 1MB, 1)}} | Export-Csv -Path C:\Reports\mesures.csv -NoTypeInformation
Import-Csv -Path C:\Reports\mesures.csv | Select-Object -First 2`)}
<p><code>Export-Csv</code> écrit le fichier, <code>Import-Csv</code> le relit. <code>-NoTypeInformation</code> évite une ligne d’en-tête technique dans Windows PowerShell 5.1 ; c’est déjà le comportement par défaut de PowerShell 7. La relecture rend des champs texte. Convertis-les explicitement pour refaire des calculs. <code>Format-Table</code> et <code>Format-List</code> produisent des instructions d’affichage. Réserve-les à la fin de la branche destinée à un humain, sinon le CSV décrira la mise en page.</p>`),
game('pwPipe','Deux lignes, deux propriétés','Compose le pipeline et exporte. Tu peux revenir en arrière et examiner le résultat de chaque étape.'),
quiz('Le CSV contient des champs de mise en page. Quelle correction conserve les données ?',[
'Placer Format-List avant Export-Csv','Ajouter -Descending à Format-Table','Projeter les champs avec Select-Object avant Export-Csv'],2,
'Select-Object rend des objets avec les propriétés choisies. Changer de vue conserve le problème et un ordre de tri ne restaure aucune propriété perdue.'),
say('Active Directory en une minute',`<p>Chez Aurora, les comptes des 400 salariés ne sont pas créés poste par poste. Ils vivent dans <b>Active Directory</b> (AD), l’annuaire de Windows : comptes, mots de passe, groupes et ordinateurs. Le serveur <b>SRV-AD01</b> est un <b>contrôleur de domaine</b> : à chaque ouverture de session, c’est lui qui vérifie le mot de passe.</p>
<p>Après plusieurs mots de passe faux, l’annuaire <b>verrouille</b> le compte pour freiner un essai en rafale. Chaque serveur Windows tient aussi des <b>journaux d’événements</b>, l’équivalent de journalctl : le journal <b>Security</b> note connexions et verrouillages, chacun avec un numéro d’événement.</p>`),
game('match','Le vocabulaire du ticket','Associe chaque terme à son rôle.',{pairs:[
['Active Directory','Annuaire des comptes, groupes et ordinateurs'],['SRV-AD01','Contrôleur de domaine qui vérifie les mots de passe'],['Compte verrouillé','Bloqué après trop de mots de passe faux'],['Journal Security','Historique des connexions et verrouillages']
]}),
say('Le ticket de Thomas',`<p>L’événement Windows <b>4740</b> indique un verrouillage de compte. Interroge le journal Security sur le contrôleur concerné avec <code>Get-WinEvent</code>. <code>-FilterHashtable</code> reçoit les critères sous forme de table de hachage <code>@{clé=valeur}</code>, que tu connais depuis la colonne calculée. Limite ensuite la lecture aux événements récents. Les commandes du module ActiveDirectory suivent le même modèle Verbe-Nom : <code>Get-ADUser</code> lit un compte, <code>Unlock-ADAccount</code> le déverrouille.</p>
${code("Get-WinEvent -ComputerName SRV-AD01 -FilterHashtable @{LogName='Security';Id=4740} -MaxEvents 5 | Format-List TimeCreated,Message\nGet-ADUser -Identity thomas.dubois -Properties LockedOut\nUnlock-ADAccount -Identity thomas.dubois")}
<p>Vérifie le nom, l’heure, le poste appelant et l’identité du demandeur. Dans ce ticket, Léa a confirmé la demande. Déverrouiller laisse le mot de passe inchangé. Si le verrouillage revient, recherche la source des tentatives avec le support avant une nouvelle intervention.</p>`),
mission(1),
recap('Inspecte le type avant de choisir les champs.','Trie les valeurs numériques avant de limiter les lignes.','Sépare la vue écran de l’export puis relis le fichier.')
],[
['Quelle commande inspecte les propriétés et méthodes d’un processus ?','Get-Process | Get-Member.'],
['Que désigne $_ dans le filtre Where-Object ?','L’objet du pipeline en cours d’évaluation.'],
['Comment obtenir les cinq plus grandes valeurs de WS ?','Sort-Object WS -Descending | Select-Object -First 5.'],
['Pourquoi éviter Format-Table avant Export-Csv ?','Le formateur produit des instructions de présentation et perd la structure métier.'],
['Que signale l’événement Windows Security 4740 ?','Un verrouillage de compte. Corréler le compte, l’heure et le poste appelant.']
]);

chapter('Un inventaire qui sait compter',14,
'Le même script doit produire une réponse utile avec zéro, un ou vingt services arrêtés.',
['Capturer une collection stable','Construire une ligne de rapport','Choisir entre condition, boucle et pipeline'],[
say('Donner un nom à une lecture',`<p>Hugo lance deux fois la même requête et obtient deux résultats différents. Un service vient de redémarrer. Pour que le total et le détail racontent la même histoire, réalise une lecture, range son résultat dans une variable puis dérive les deux vues de cette lecture. Contrairement à bash, le nom garde son <code>$</code> même à gauche du signe égal : <code>$services = …</code>. Les objets restent en mémoire dans la session.</p>
${code("$services = @(Get-Service)\n$ko = @($services | Where-Object { $_.Status -ne 'Running' })\n$ko.Count\n$ko | Select-Object Name,Status")}
<p>Une commande peut n’émettre aucun objet, un seul ou plusieurs. <code>@(...)</code> force une collection, même vide. <code>.Count</code> en donne la taille et <code>[0]</code> sélectionne le premier élément. Vérifie la taille avant d’utiliser cet index. Un objet vivant peut évoluer, alors projette les propriétés si tu dois figer leurs valeurs.</p>`),
say('Nom, valeur et guillemets',`<p>Une chaîne entre apostrophes conserve le texte littéral. Les guillemets doubles développent les variables. Pour évaluer une propriété à l’intérieur d’une chaîne, entoure l’expression de <code>$(...)</code>. Sans cette sous-expression, PowerShell peut afficher l’objet suivi du texte « .Name ».</p>
${code("$site = 'Stade'\n$s = Get-Service -Name WinRM\n'$site'\n\"$site • $($s.Name) • $($s.Status)\"")}
<p>Le signe <code>=</code> affecte une valeur. Une condition utilise <code>-eq</code>. Pour une valeur absente, écris <code>$null -eq $valeur</code>. Placer la collection à gauche d’une comparaison peut renvoyer les éléments correspondants au lieu du booléen que tu attendais.</p>`),
quiz('Que fait <code>\'$site\'</code> lorsque $site contient Stade ?',
['Affiche littéralement $site','Affiche Stade','Affiche Stade entre apostrophes'],0,
'Les apostrophes délimitent une chaîne littérale : PowerShell n’y développe aucune variable et n’affiche pas les délimiteurs. Avec des guillemets doubles, $site serait remplacé par Stade.'),
say('Faire une décision par objet',`<p>La propriété <code>StartType</code> d’un service vaut <code>Automatic</code> s’il démarre avec Windows, comme une unité activée par <code>systemctl enable</code>, ou <code>Manual</code> s’il attend qu’on le lance. Le service manuel d’un outil de sauvegarde peut légitimement être arrêté. Un service automatique arrêté appelle une vérification. Exprime les deux conditions ensemble et conserve le nom technique pour la suite.</p>
${code(ps`$n = 0
foreach ($s in $services) {
    if ($s.StartType -eq 'Automatic' -and $s.Status -ne 'Running') {
        $n += 1
        $s.Name
    }
}
if ($n -eq 0) { 'Aucune anomalie détectée' } else { "$n à examiner" }`)}
<p>La logique est celle de <code>for … in … do</code> et <code>if</code> en bash, avec des accolades à la place de <code>do</code> et <code>fi</code>. <code>$n += 1</code> ajoute 1 au compteur. <code>1..4</code> produit la suite 1, 2, 3, 4, bornes comprises. <code>foreach</code> parcourt une collection déjà disponible. <code>ForEach-Object</code> traite les entrées du pipeline à mesure qu’elles arrivent. Pour un gros export, ce second choix évite de conserver toutes les lignes si les étapes suivantes le permettent. Un <code>Sort-Object</code> global réintroduit une attente.</p>`),
term('Le compteur de Hugo','Calcule dans $n la somme des entiers de 1 à 4 avec une boucle.','$n = 0; foreach ($i in 1..4) { $n += $i }; $n',
L=>L.psVars?.n===10,'1..4 inclut les deux bornes. Initialise le compteur avant la boucle et utilise += dans son corps.',
'La valeur finale est 10. Place la remise à zéro avant chaque nouvelle série.'),
say('Une ligne qui garde son sens',ps`<p>Envoie à Karim des propriétés stables. Une table de hachage sert aussi de dictionnaire, par exemple pour associer un service au contact d’astreinte. La conversion <code>[PSCustomObject]</code> en fait un objet dont les clés deviennent les colonnes du rapport.</p>
${code(ps`$contacts = @{ WinRM='Sofiane'; sshd='Hugo' }
Get-Service WinRM,sshd | ForEach-Object {
    [PSCustomObject]@{
        Service = $_.Name
        Contact = $contacts[$_.Name]
        Actif = $_.Status -eq 'Running'
    }
}`)}
<p>Si le nom est inconnu, la recherche peut rendre une valeur nulle. Définis la conduite à tenir avant d’envoyer une alerte. Maintiens les mêmes propriétés dans toutes les lignes. Le premier objet détermine les colonnes d’un export CSV classique.</p>`),
match('Retrouve les quatre formes',[
['@($flux)','Collection même si la source est vide'],['$flux[0]','Premier élément'],['$flux.Count','Nombre d’éléments d’un tableau'],['$contacts[$nom]','Valeur associée à une clé']
]),
recap('Une seule collecte alimente total et détail.','Utilise @() pour prendre en charge les collections vides.','Définis des colonnes stables avec PSCustomObject.')
],[
['Comment initialiser un tableau vide en PowerShell ?','$rows = @().'],
['Comment développer une propriété dans une chaîne PowerShell ?','Avec une sous-expression, par exemple "$($s.Name)".'],
['Comment incrémenter un compteur de trois ?','$n += 3.'],
['Que fait ForEach-Object dans un pipeline ?','Il exécute son bloc pour chaque objet entrant, disponible dans $_.'],
['Comment créer une ligne personnalisée avec une colonne Site ?','[PSCustomObject]@{ Site = "Stade" }.']
]);

chapter('Quatre fenêtres Windows et un serveur Debian',32,
'Une synchronisation a cessé de tourner. Mesure les écarts avant de corriger les deux services approuvés.',
['Distinguer WinRM et SSH','Conserver la provenance des résultats','Mesurer le stockage avec CIM'],[
say('Où s’exécute cette accolade ?',ps`<p>Sofiane a besoin d’une vue d’ensemble depuis ADM-QL01. <code>Invoke-Command</code> exécute un bloc entre accolades sur une autre machine, un peu comme <code>ssh srv 'commande'</code>. Avec <code>-ComputerName</code>, la connexion passe par le protocole <b>WS-Management</b> (WSMan), que Windows implémente dans le service <b>WinRM</b> (<i>Windows Remote Management</i>, port 5985). Il faut une cible préparée, une résolution de nom correcte et des droits.</p>
${code(ps`Invoke-Command -ComputerName SRV-FILE01 -ScriptBlock { Get-Service -Name AuroraSyncAgent }`)}
<p>Le service est lu sur SRV-FILE01. Le résultat revient <b>sérialisé</b> : recopié en données, comme une photocopie de la fiche, avec une propriété de plus, <code>PSComputerName</code>, qui note sa provenance. Les propriétés voyagent, les méthodes vivantes non. Une opération sur un service doit donc être exécutée sur le serveur qui l’héberge.</p>`),
game('pick','Où tourne chaque morceau ?','Ce qui est entre les accolades part sur le serveur. Le reste tourne sur ton poste.',{rounds:[
{p:'<code>Invoke-Command -ComputerName SRV-FILE01 -ScriptBlock { Get-Service }</code><br>Sur quelle machine les services sont-ils lus ?',o:['ADM-QL01','SRV-FILE01'],a:1,w:'Get-Service est dans le bloc : il s’exécute sur SRV-FILE01 et renvoie les services de ce serveur.'},
{p:'<code>$r = Invoke-Command -ComputerName SRV-FILE01 -ScriptBlock { Get-Service }</code><br><code>$r | Where-Object { $_.Status -eq \'Stopped\' }</code><br>Où le filtre Where-Object est-il évalué ?',o:['ADM-QL01','SRV-FILE01'],a:0,w:'La deuxième ligne est hors du bloc : le tri se fait sur ton poste, après le transfert de tous les services. Filtrer dans le bloc réduirait le trafic.'},
{p:'<code>Invoke-Command -ComputerName SRV-FILE01 -ScriptBlock { hostname }</code><br>Quel nom s’affiche ?',o:['ADM-QL01','SRV-FILE01'],a:1,w:'hostname s’exécute dans le bloc, donc sur le serveur. Le résultat revient ensuite s’afficher dans ton terminal.'}
]}),
quiz('Tu envoies un résultat distant à Start-Service sur ton poste. Où le démarrage risque-t-il d’être tenté ?',
['Sur le poste local','Sur la machine indiquée par PSComputerName','Sur le serveur de la dernière session ouverte'],0,
'La commande locale travaille localement et peut aussi refuser l’objet désérialisé. PSComputerName indique une provenance sans créer de routage automatique, et une session ouverte ne sert qu’aux commandes qui la reçoivent. Place Start-Service dans le bloc distant.'),
say('Une session pour plusieurs lectures',ps`<p>Une commande ponctuelle suffit pour une lecture. Une <b>PSSession</b> réutilisable garde un environnement distant entre plusieurs appels. Stocke les sessions dans une variable et vérifie leur état. Attention : le bloc s’exécute sur le serveur, où les variables de ton poste n’existent pas. Pour y transmettre une valeur locale, préfixe-la : <code>$using:nom</code>.</p>
${code(ps`$parc = 'SRV-AD01','SRV-FILE01','SRV-APP01','SRV-NPS01'
$s = New-PSSession -ComputerName $parc
Get-PSSession
$ko = Invoke-Command -Session $s -ScriptBlock {
    Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' }
}
$ko | Select-Object PSComputerName,Name,Status,StartType | Export-Csv -Path C:\Reports\avant.csv -NoTypeInformation`)}
<p>Filtre côté serveur pour limiter le trafic. Vérifie que les quatre cibles ont répondu. Une machine injoignable et une machine sans anomalie peuvent toutes deux produire zéro ligne métier. Ferme les sessions devenues inutiles avec <code>Remove-PSSession -Session $s</code>.</p>`),
quiz('Sur ADM-QL01, $nom contient AuroraSyncAgent. Comment passer sa valeur à Get-Service dans le bloc distant ?',
['Écrire $nom dans le bloc et ouvrir une PSSession','Écrire $using:nom dans le bloc','Écrire $nom tel quel : le bloc emporte les variables du poste'],1,
'$using:nom transmet au bloc distant la valeur du poste appelant. Une PSSession conserve les variables créées sur le serveur : un $nom ordinaire y est cherché, pas sur ton poste. Le bloc n’emporte aucune variable locale par lui-même : sur le serveur, $nom est vide et Get-Service listerait tout.'),
say('WEB01 parle SSH',ps`<p>Pour Debian, emploie <code>-HostName</code> et <code>-UserName</code>. PowerShell Remoting sur SSH suppose le client, le serveur SSH et le sous-système PowerShell configuré sur la cible. Une simple connexion SSH interactive ne prouve pas que le sous-système fonctionne. Vérifie l’identité de l’hôte selon la procédure de l’équipe.</p>
${code(ps`$web = New-PSSession -HostName WEB01 -UserName quentin
Invoke-Command -Session $web -ScriptBlock { systemctl is-active nginx aurora-api; $LASTEXITCODE }`)}
<div class="tip">Get-Service est propre à Windows : sur Debian, PowerShell ne la connaît pas. Interroge systemd avec <code>systemctl is-active</code>, qui écrit <code>active</code> ou <code>inactive</code> pour chaque unité, et lis son code de sortie dans <code>$LASTEXITCODE</code> (0 si toutes sont actives). Ce texte ne porte pas les propriétés d’un objet service Windows.</div>`),
term('Le bon transport','Ouvre une session PowerShell sur WEB01 en SSH.','$web = New-PSSession -HostName WEB01 -UserName quentin',
(L,a)=>a.ev(L,'pssession',e=>e.host==='WEB01'&&e.transport==='SSH'),'Le paramètre -HostName sélectionne SSH. Utilise le compte quentin.',
'La session SSH est établie. Tu peux conserver sa référence pour un second appel.'),
say('Garder la preuve et mesurer la marge',ps`<p>Dans le périmètre approuvé, lance <code>Invoke-Command -ComputerName SRV-FILE01 -ScriptBlock { Start-Service -Name AuroraSyncAgent }</code>. Relis son état et vérifie la reprise fonctionnelle. Procède de même pour AuroraErpBridge sur SRV-APP01. Le fichier « avant » reste inchangé.</p>
${code(ps`Get-CimInstance -ClassName Win32_LogicalDisk -ComputerName SRV-FILE01 | Select-Object PSComputerName,DeviceID,@{Name='FreeGB';Expression={[math]::Round($_.FreeSpace / 1GB,1)}}`)}
<p><b>CIM</b> (<i>Common Information Model</i>) est un catalogue standard : Windows y range ses informations système en <b>classes</b>, une par sorte d’objet. <code>Win32_LogicalDisk</code> décrit les volumes, <code>Win32_OperatingSystem</code> le système. <code>Get-CimInstance</code> lit les objets d’une classe, à distance si besoin. Chaque volume a un <code>DeviceID</code>, une taille et un espace libre. Pour un pourcentage, divise FreeSpace par Size puis multiplie par 100, seulement si Size est strictement positif. Archive le couple machine-volume, car chaque serveur peut avoir son propre disque C.</p>`),
match('Localise chaque responsabilité',[
['-HostName','Transport SSH'],['-ComputerName avec Invoke-Command','Transport WSMan'],['PSComputerName','Provenance du résultat'],['Win32_LogicalDisk','Volumes Windows via CIM']
]),
mission(2),
recap('Exécute le changement dans le bloc distant.','Conserve la provenance et vérifie les hôtes manquants.','Archive les anomalies avant la correction et relis ensuite.')
],[
['Quelle commande ouvre une session PowerShell réutilisable ?','New-PSSession.'],
['Quel paramètre cible SSH dans Invoke-Command ?','-HostName, avec -UserName selon le contexte.'],
['Que conserve PSComputerName sur un résultat distant ?','Le nom de la machine d’origine.'],
['Pourquoi une méthode distante peut-elle manquer après le retour ?','La sérialisation transmet généralement une représentation des propriétés.'],
['Comment obtenir l’espace libre des volumes Windows via CIM ?','Get-CimInstance -ClassName Win32_LogicalDisk puis lire FreeSpace, en octets.']
]);

chapter('Du brouillon au script relançable',16,
'Le fichier des arrivants change chaque semaine. Le traitement doit rester lisible quand Quentin est absent.',
['Déclarer des paramètres typés','Écrire un script depuis le terminal','Encadrer les effets avec ShouldProcess'],[
say('Une fonction possède une interface',ps`<p>Karim reçoit des volumes en octets, en mébioctets et parfois sans unité. Centralise la conversion dans une fonction, comme en bash, mais avec des paramètres nommés et typés déclarés dans <code>param(...)</code>. <code>[long]</code> impose un entier, <code>Mandatory</code> rend le paramètre obligatoire. Toute valeur que la fonction ne range pas dans une variable sort comme résultat, comme un <code>echo</code> capturé par <code>$(…)</code> : une chaîne de diagnostic écrite seule deviendrait un second résultat.</p>
${code(ps`function ConvertTo-AuroraMiB {
    [CmdletBinding()]
    param([Parameter(Mandatory)][long]$Octets)
    [math]::Round($Octets / 1MB, 1)
}
ConvertTo-AuroraMiB -Octets 5MB`)}
<p><code>[CmdletBinding()]</code> donne à la fonction avancée les paramètres communs, notamment <code>-Verbose</code>. Déclare <code>param</code> avant les instructions. Le type contraint la conversion de l’entrée. Ajoute <code>[ValidateSet('Paris','Stade')]</code> pour une liste fermée ou <code>[ValidateNotNullOrEmpty()]</code> pour refuser une chaîne vide.</p>`),
term('Première fonction','Définis Get-Double avec le paramètre entier N et stocke le double de 7 dans $d.',
'function Get-Double { param([int]$N) $N * 2 }; $d = Get-Double -N 7; $d',
(L,a,S)=>L.psVars?.d===14 && !!S.funcs['get-double'],'Déclare la fonction, puis appelle-la à droite de $d =. Le point-virgule sépare deux instructions sur une même ligne.',
'La fonction renvoie un nombre réutilisable. Tu peux vérifier une autre valeur sans modifier sa définition.'),
say('Écrire un fichier sans développer ses variables',ps`<p>Sur le poste d’exercice, le terminal est aussi ton éditeur. Tu connais le heredoc <code>&lt;&lt;'EOF'</code> de bash : PowerShell a la même idée. Une chaîne multiligne délimitée par <code>@'</code> et <code>'@</code> garde les signes dollar jusqu’à l’exécution du fichier. Saisis la première ligne, valide, puis continue dans l’invite <code>&gt;&gt;</code>. Le marqueur final commence en première colonne, seul sur sa ligne. Dans le simulateur, <code>#annuler</code> abandonne la saisie.</p>
${code(ps`Set-Content -Path C:\Scripts\Lire-Site.ps1 -Value @'
param([string]$Site = 'Stade')
"Collecte du site $Site"
'@
Get-Content -Path C:\Scripts\Lire-Site.ps1
C:\Scripts\Lire-Site.ps1 -Site Boutique`)}
<p><code>Set-Content</code> remplace le contenu. <code>Add-Content</code> ajoute une entrée. Relis le fichier avant de le lancer. Pour un chemin contenant des espaces, l’opérateur d’appel <code>&amp;</code> placé avant le chemin entre guillemets permet d’exécuter le fichier.</p>`),
quiz('Une fonction renvoie trois nombres et écrit aussi « Début » comme expression isolée. Combien d’éléments peut recevoir la variable de sortie ?',
['Trois','Quatre','Un seul, le dernier'],1,
'Les quatre expressions alimentent le flux de succès. Place les diagnostics sur le flux détaillé avec Write-Verbose pour conserver une sortie exploitable.'),
say('Simuler une décision',ps`<p>Le paramètre <code>-WhatIf</code> demande une prévisualisation, comme <code>rsync --dry-run</code> : la commande annonce ce qu’elle ferait sans le faire. Pour le proposer, ajoute <code>SupportsShouldProcess</code>. Pour le respecter, appelle <code>$PSCmdlet.ShouldProcess(cible, action)</code> avant chaque effet. En simulation, la méthode décrit l’action et retourne faux. Une lecture préparatoire reste possible.</p>
${code(ps`[CmdletBinding(SupportsShouldProcess)]
param([Parameter(Mandatory)][string]$Chemin)
if ($PSCmdlet.ShouldProcess($Chemin, 'Écrire le bilan')) {
    Set-Content -Path $Chemin -Value 'Collecte terminée'
}`)}
<p>Une API externe appelée hors du bloc peut modifier le monde malgré la simulation. Une commande distante ne reçoit pas automatiquement ton intention locale. Protège aussi l’envoi de la commande. <code>-Confirm</code> demande une décision interactive et ne convient pas à une tâche sans opérateur.</p>`),
quiz('Un script déclare SupportsShouldProcess et fait une écriture via une API externe. Comment faire fonctionner -WhatIf et -Confirm pour cette écriture ?',
['Tester $PSCmdlet.ShouldProcess avant l’appel à l’API','Déclarer SupportsShouldProcess suffit','Ajouter -Confirm au lancement pour obtenir une simulation'],0,
'ShouldProcess retourne faux en prévisualisation ou si l’opérateur refuse. En plaçant l’appel dans le bloc conditionnel, le script protège réellement l’écriture. L’attribut expose les paramètres mais ne détecte pas les appels externes. Avec -Confirm, une réponse positive autorise une écriture réelle.'),
say('Le deuxième passage est un test',ps`<p>Le réseau coupe après la création d’un compte et avant son ajout au groupe. Au redémarrage, un script qui ignore toutes les lignes déjà présentes laisse la personne sans accès. Sépare les deux états attendus. D’abord l’existence du compte, ensuite l’adhésion. À chaque étape, compare l’état réel avec la demande approuvée.</p>
<p>On appelle <b>idempotent</b> un traitement dont la répétition produit le même état cible. L’absence de message rouge ne suffit pas. Compare les membres, les identifiants et les changements enregistrés avant et après deux exécutions. Une simulation réussie ne valide ni les droits d’écriture ni l’absence de conflit concurrent.</p>`),
game('pwDelta','La reprise après coupure','Prépare uniquement les créations et adhésions manquantes, puis réévalue le nouvel état.'),
recap('Garde les diagnostics hors de la sortie métier.','Protège chaque écriture par une décision explicite.','Relance sur un état partiel puis sur un état conforme.')
],[
['Où déclarer les paramètres d’un script PowerShell ?','Dans param(...), au début du script après les attributs éventuels.'],
['Que fournit CmdletBinding à une fonction avancée ?','Le comportement de liaison avancé et les paramètres communs.'],
['Comment écrire une chaîne multiligne littérale en PowerShell ?',"Ouvrir avec @' suivi d’un saut de ligne et fermer avec '@ en début de ligne."],
['Que retourne ShouldProcess lors d’une simulation -WhatIf ?','Faux pour l’action simulée, afin que le bloc protégé ne soit pas exécuté.'],
['Quel test révèle un script de provisionnement non idempotent ?','Le relancer sur un état conforme et rechercher doublons, erreurs ou dérives.']
]);

chapter('Le lot des quatre arrivants',36,
'Le fichier RH attend dans C:\\Scripts. Camille doit avoir accès à la logistique dès son premier matin.',
['Lire le schéma CSV','Résoudre un compte et son unité d’organisation','Réconcilier création et appartenance'],[
say('Lire le contrat des RH',ps`<p>Hélène dépose <code>arrivants-decembre.csv</code>. Ouvre une ligne brute, puis une ligne interprétée. Si les six en-têtes deviennent une seule chaîne contenant des points-virgules, précise <code>-Delimiter ';'</code> lors de l’import. Le fichier du laboratoire utilise la virgule. Les valeurs sont des chaînes, y compris les codes qui ressemblent à des nombres.</p>
${code(ps`$p = 'C:\Scripts\arrivants-decembre.csv'
if (-not (Test-Path -Path $p)) { throw "Fichier absent : $p" }
$lot = @(Import-Csv -Path $p)
$lot | Select-Object -First 1 | Format-List *
$lot.Count`)}
<p><code>throw</code> interrompt le traitement normal. Pour un vrai lot, refuse les colonnes manquantes, les services inconnus, les identifiants dupliqués et les responsables introuvables avant la première création. Quatre lignes lues ne garantissent pas quatre personnes distinctes.</p>`),
term('Contrôle à réception','Charge les quatre lignes du fichier RH dans $lot.',
ps`$lot = @(Import-Csv -Path C:\Scripts\arrivants-decembre.csv); $lot.Count`,
L=>L.psVars?.lot?.length===4 && L.psVars.lot.every(r=>r.Prenom && r.Service),
'Import-Csv transforme les en-têtes en propriétés. Get-Content seul renverrait des lignes de texte.',
'Quatre enregistrements nommés sont disponibles. Inspecte $lot[0] pour vérifier le découpage.'),
say('Identifier sans confondre',ps`<p>Le module <code>ActiveDirectory</code> est installé sur le poste Windows d’Aurora avec les outils d’administration. Vérifie sa présence avec <code>Get-Module -ListAvailable ActiveDirectory</code>, puis charge-le si nécessaire avec <code>Import-Module ActiveDirectory</code>. Les commandes PowerShell 7 réellement disponibles dépendent de la version des outils installés.</p>
${code(ps`$r = $lot[0]
$sam = "$($r.Prenom).$($r.Nom)".ToLower()
$upn = "$sam@aurora-sport.fr"
Get-ADUser -Filter "SamAccountName -eq '$sam'" -ErrorAction Stop`)}
<p>Le <b>SamAccountName</b> est l’identifiant court, celui qu’on tape à l’ouverture de session. Le <b>UserPrincipalName</b> inclut le suffixe de connexion. Un <code>-Filter</code> sans correspondance ne produit aucune ligne, alors qu’une identité introuvable passée à <code>-Identity</code> signale une erreur. Les valeurs du lot sont contrôlées. En production, valide les caractères avant toute construction de filtre et traite les homonymes à partir d’un identifiant RH stable.</p>`),
quiz('Une requête de recherche échoue faute de droits. Que doit faire le traitement de création ?',[
'Considérer que le compte manque','Relancer la recherche en masquant le message d’erreur','Suspendre la ligne et enregistrer l’échec'],2,
'Une lecture refusée ne permet aucune conclusion sur l’existence du compte. Forcer la création risque une collision. Une erreur masquée rendrait le bilan trompeur.'),
say('De la ligne RH à la cible AD',ps`<p>Dans l’annuaire, une <b>unité d’organisation</b> (OU) est un dossier qui range les comptes. Un <b>groupe</b> est une liste de membres à qui l’on donne des droits, comme un groupe Linux. Ranger Camille dans l’OU Logistique ne lui donne aucune adhésion. Déclare une correspondance approuvée et rejette une clé inconnue.</p>
<p>L’adresse d’un objet est son <b>nom distinctif</b> (DN). Il se lit à l’envers d’un chemin Linux : de l’élément le plus précis jusqu’au domaine <code>aurora.local</code>, écrit <code>DC=aurora,DC=local</code>.</p>
${code(ps`$groupes = @{ Logistique='GRP-Logistique'; Boutique='GRP-Boutique'; Billetterie='GRP-Billetterie' }
$groupe = $groupes[$r.Service]
if (-not $groupe) { throw 'Service absent du référentiel' }
$ou = "OU=$($r.Service),OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"
Get-ADGroupMember -Identity $groupe | Select-Object SamAccountName`)}
<p>Dans le lot d’exercice, les services correspondent exactement aux noms des OU. Pour un futur site dont le libellé contiendrait une virgule, préfère un dictionnaire de chemins validés. Une concaténation naïve pourrait changer le sens du chemin.</p>`),
game('order','L’adresse de Camille','Camille sera rangée dans l’OU Logistique, sous Utilisateurs, sous Aurora, dans le domaine aurora.local. Remets les morceaux de son DN dans l’ordre d’écriture.',{items:[
'OU=Logistique','OU=Utilisateurs','OU=Aurora','DC=aurora','DC=local'
]}),
say('Créer puis contrôler séparément',ps`<p>Dans le script avancé du chapitre précédent, rends <code>$CsvPath</code> obligatoire et parcours <code>Import-Csv</code>. Pour chaque nouveau compte, protège la création avec ShouldProcess. La variable <code>$mdp</code> contient le mot de passe initial sous forme de <b>SecureString</b>, une chaîne protégée en mémoire. En production, il vient du processus d’enrôlement. Le laboratoire accepte la valeur factice générée par la première ligne ci-dessous. Ne saisis jamais de vrai secret ici.</p>
${code(ps`$mdp = ConvertTo-SecureString ("A!9z" + [guid]::NewGuid()) -AsPlainText -Force
New-ADUser -Name "$($r.Prenom) $($r.Nom)" -GivenName $r.Prenom -Surname $r.Nom -SamAccountName $sam -UserPrincipalName $upn -Path $ou -Department $r.Service -Title $r.Fonction -City $r.Site -Manager $r.Manager -AccountPassword $mdp -Enabled $true
Add-ADGroupMember -Identity $groupe -Members $sam`)}
<p>Ce sont deux opérations à encadrer séparément. Si la création échoue, n’accorde aucun droit à un homonyme. Si elle a déjà réussi, vérifie l’identité avant de réparer l’adhésion. Termine par une lecture indépendante de l’OU, de Enabled et des membres. Le compte rendu doit permettre de retrouver la première ligne à reprendre.</p>`),
game('order','Préparer le lot','Remets dans l’ordre les dépendances du traitement RH.',{items:[
'Charger et valider le schéma du fichier','Calculer les identifiants à partir des lignes validées','Rechercher les collisions sur ces identifiants','Simuler les seules créations nécessaires','Appliquer le plan approuvé puis relire les adhésions'
]}),
mission(3),
recap('Vérifie les colonnes avant les comptes.','Différencie une recherche vide d’une erreur de lecture.','Contrôle séparément le conteneur et le groupe.')
],[
['Quelle commande transforme un CSV en objets PowerShell ?','Import-Csv, avec -Delimiter si le séparateur diffère de la virgule.'],
['Quel paramètre de New-ADUser désigne le conteneur cible ?','-Path avec le nom distinctif de l’OU.'],
['Que désigne le suffixe d’un UPN ?','La partie située après @ dans le nom de connexion.'],
['Comment ajouter un compte à un groupe avec le module ActiveDirectory ?','Add-ADGroupMember -Identity $groupe -Members $sam.'],
['Quelle commande relit les membres directs d’un groupe AD ?','Get-ADGroupMember -Identity $groupe.']
]);

chapter('AuroraInfra, une commande à partager',35,
'Sofiane veut intégrer ton diagnostic dans son propre rapport sans devoir interpréter une phrase.',
['Lier les entrées du pipeline','Transformer un échec en résultat explicite','Publier et vérifier un module local'],[
say('Une fonction, trois moments',ps`<p>Le diagnostic doit accepter aussi bien un nom qu’une succession de noms. Dans une fonction avancée, <code>begin</code> prépare les ressources une fois, <code>process</code> traite chaque entrée, <code>end</code> termine la collecte. Déclare un paramètre <code>ValueFromPipeline</code> pour accepter directement les valeurs compatibles.</p>
${code(ps`function Get-AuroraLabel {
    [CmdletBinding()]
    param([Parameter(Mandatory,ValueFromPipeline)][string]$ComputerName)
    process {
        [PSCustomObject]@{ ComputerName=$ComputerName; Site='Paris' }
    }
}
'SRV-AD01','SRV-NPS01' | Get-AuroraLabel`)}
<p>Avec <code>ValueFromPipelineByPropertyName</code>, la liaison cherche une propriété portant le nom du paramètre ou un alias compatible. Pour un flux de chaînes, la liaison par valeur suffit. Ajoute un ValidateSet si le mandat est limité à une liste connue de serveurs.</p>`),
say('Un filet sous la commande',ps`<p>En bash, <code>cmd || echo échec</code> réagit à un échec. PowerShell a un filet plus large : le bloc <code>try { … }</code> contient le travail risqué, le bloc <code>catch { … }</code> s’exécute si ce travail s’arrête sur une erreur. <code>throw</code> provoque volontairement une telle erreur, comme dans le contrôle du fichier RH.</p>
${code(ps`try { throw 'Lecture impossible' } catch { 'Récupéré : ' + $_ }`)}
<p>Dans <code>catch</code>, <code>$_</code> désigne l’erreur attrapée. Essaie : le script continue au lieu de s’arrêter net.</p>`),
term('Rendre une erreur exploitable','Intercepte une erreur volontaire avec try/catch et affecte la chaîne Indisponible à $etat dans catch.',
"try { throw 'Lecture impossible' } catch { $etat = 'Indisponible' }; $etat",
L=>L.psVars?.etat==='Indisponible','throw interrompt le chemin normal. Fais l’affectation dans le bloc de récupération.',
'Tu peux produire une ligne d’état même si aucune mesure n’a été obtenue. Conserve aussi le détail technique dans le journal.'),
quiz('Une erreur de lecture apparaît en rouge. Le bloc catch s’exécutera-t-il forcément ?',
['Oui, toute erreur affichée déclenche catch','Non, certaines erreurs laissent la commande continuer','Oui, si le bloc try ne contient qu’une commande'],1,
'PowerShell distingue les erreurs avec arrêt et les erreurs sans arrêt. catch ne reçoit que les erreurs avec arrêt, quel que soit le nombre de commandes dans try. Une erreur sans arrêt s’affiche, puis la commande continue.',true),
say('Une panne de collecte doit se voir',ps`<p>Par défaut, certaines commandes signalent un problème et poursuivent : c’est une erreur <b>sans arrêt</b>, que <code>catch</code> ne voit pas. La variable <code>$ErrorActionPreference</code> fixe ce comportement pour tout le script. Pour une seule lecture obligatoire, ajoute plutôt <code>-ErrorAction Stop</code> à la commande concernée : son erreur devient interceptable. Prends la décision au niveau d’un serveur. Un échec sur SRV-APP01 donnera ainsi une ligne d’erreur sans supprimer la mesure de SRV-NPS01.</p>
${code(ps`try {
    $os = Get-CimInstance -ClassName Win32_OperatingSystem -ComputerName $ComputerName -ErrorAction Stop
    [PSCustomObject]@{ ComputerName=$ComputerName; OS=$os.Caption; Erreur=$null }
} catch {
    [PSCustomObject]@{ ComputerName=$ComputerName; OS=$null; Erreur=$_.Exception.Message }
}`)}
<p>Dans catch, <code>$_</code> représente l’enregistrement d’erreur. Le bloc facultatif <code>finally</code> sert au nettoyage, par exemple pour fermer une session. <code>SilentlyContinue</code> masque un diagnostic sans réparer la cause. Un exécutable natif demande aussi d’examiner son code de sortie, habituellement <code>$LASTEXITCODE</code>.</p>`),
quiz('Tu veux que seule la lecture CIM obligatoire envoie ses erreurs sans arrêt vers catch. Quel réglage choisir ?',
['Fixer $ErrorActionPreference à Stop pour tout le script','Passer -ErrorAction SilentlyContinue à la lecture CIM','Passer -ErrorAction Stop à la lecture CIM'],2,
'-ErrorAction Stop surcharge la préférence pour cette commande et transmet son erreur au bloc catch. Changer $ErrorActionPreference dans le script touche aussi les autres appels de cette portée. SilentlyContinue cache le message et permet à la commande de continuer.'),
say('Définir le schéma avant le fichier',ps`<p>Sofiane a besoin de <code>ComputerName</code>, <code>Reachable</code>, <code>OS</code>, <code>FreeDiskGB</code>, <code>StoppedAuto</code> et <code>Healthy</code>. Ajoute <code>Error</code> sur toutes les lignes, vide en cas de succès. Une panne de collecte doit rendre Healthy faux. Zéro service arrêté signifie quelque chose de très différent d’un contrôle qui n’a jamais abouti.</p>
${code(ps`$disque = Get-CimInstance -ClassName Win32_LogicalDisk -ComputerName $ComputerName -ErrorAction Stop | Select-Object -First 1
$nb = Invoke-Command -ComputerName $ComputerName -ErrorAction Stop -ScriptBlock {
    @(Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' }).Count
}`)}
<p>Dans ce parc d’exercice, le premier volume est le volume système. Pour un parc hétérogène, sélectionne explicitement la lettre système ou parcours chaque disque fixe. Écris clairement ce que signifie Healthy dans ton module. Ici, le contrôle porte sur les services automatiques après une collecte réussie.</p>`),
say('Le module et son manifeste',ps`<p>Crée le dossier du module avec <code>New-Item -ItemType Directory -Force</code>. Place la fonction dans <code>AuroraInfra.psm1</code> avec la technique de chaîne multiligne. Le manifeste <code>.psd1</code> décrit le fichier racine, la version et les fonctions publiques. Limiter les exports évite de publier tes assistants internes.</p>
${code(ps`$base = 'C:\Scripts\Modules\AuroraInfra'
New-ModuleManifest -Path "$base\AuroraInfra.psd1" -RootModule AuroraInfra.psm1 -ModuleVersion 1.2.0 -FunctionsToExport Test-AuroraServerHealth
Test-ModuleManifest -Path "$base\AuroraInfra.psd1"
Import-Module AuroraInfra -Force`)}
<p>Le laboratoire recherche les modules dans <code>C:\Scripts\Modules</code>. Sur une autre machine, vérifie <code>$env:PSModulePath</code> ou importe par le chemin du manifeste. <code>-Force</code> recharge le module pendant les essais. Teste aussi dans une session neuve, sans fonctions résiduelles. Valider le manifeste ne lance aucun test métier.</p>`),
match('Du code à la distribution',[
['.psm1','Implémentation des fonctions'],['.psd1','Manifeste de module'],['process','Travail par entrée'],['finally','Nettoyage après le traitement'],['FunctionsToExport','Interface publique']
]),
mission(4),
recap('Une entrée du pipeline doit produire un résultat identifiable.','Rends les erreurs obligatoires interceptables et conserve leur contexte.','Vérifie le manifeste puis le comportement réel dans une nouvelle session.')
],[
['Dans quel bloc traiter chaque entrée du pipeline ?','process, avec un paramètre lié au pipeline.'],
['Que fait -ErrorAction Stop sur une erreur sans arrêt ?','Il provoque un arrêt interceptable dans un bloc try/catch.'],
['Que contient $_ dans catch ?','L’enregistrement d’erreur courant, notamment Exception.Message.'],
['Quelle extension désigne un module script PowerShell ?','.psm1. Le manifeste associé utilise .psd1.'],
['Quelle propriété du manifeste limite les fonctions publiques ?','FunctionsToExport.']
]);

chapter('Qui peut exécuter quoi ?',40,
'Le connecteur Ondalis contient une clé en clair. Léa veut déverrouiller un compte sans recevoir un poste d’administration complet.',
['Sortir une clé du code','Vérifier la politique et signer un fichier','Décrire et tester une délégation JEA'],[
say('Une clé a déjà circulé',ps`<p>Un technicien a déposé <code>Sync-LegacyErp.ps1</code> dans un ticket. La clé qu’il contient doit être considérée comme exposée. Préviens le propriétaire, fais remplacer la clé, vérifie les usages récents et traite les copies selon la procédure de l’équipe. Déplacer la même valeur dans un coffre ne rend pas les anciennes copies inutilisables.</p>
${code(ps`Register-SecretVault -Name AuroraVault -ModuleName Microsoft.PowerShell.SecretStore -DefaultVault
Get-SecretVault
Set-Secret -Name ErpApiKey -Secret $nouvelleCle -Vault AuroraVault
$cle = Get-Secret -Name ErpApiKey -Vault AuroraVault`)}
<p>SecretManagement fournit l’interface et SecretStore le stockage local de cet exercice. La variable <code>$nouvelleCle</code> représente une valeur fournie de manière protégée. Seule la valeur fictive du laboratoire peut être saisie dans sa solution. N’insère aucune donnée réelle dans un historique, un rapport ou une transcription. Évite <code>-AsPlainText</code> sauf nécessité au dernier point d’utilisation.</p>`),
quiz('Une clé exposée a été déplacée dans un coffre. Quel travail reste indispensable ?',
['Effacer la valeur de l’historique PSReadLine','Restreindre l’accès au coffre à l’équipe IT','Remplacer la valeur exposée et révoquer l’ancienne'],2,
'Les copies du ticket peuvent toujours donner accès au service. Nettoyer l’historique et durcir le coffre restent utiles, mais ne révoquent aucune clé chez le fournisseur.'),
quiz('Le poste exige désormais qu’un script porte une signature numérique pour être lancé : c’est le réglage AllSigned. Quelle conclusion Hélène peut-elle en tirer ?',
['Tout script signé peut administrer les serveurs','Les scripts doivent être signés, les droits restent à vérifier','La signature garantit que le script est sans risque'],1,
'AllSigned impose une signature aux scripts locaux comme téléchargés et aide à éviter certaines exécutions accidentelles. Les droits sur les serveurs dépendent de l’identité et de ses autorisations, même pour un script signé. La signature permet de vérifier l’intégrité et d’identifier le signataire, sans valider le comportement du code.',true),
say('Une politique effective sur Windows',ps`<p>La <b>stratégie d’exécution</b> (ExecutionPolicy) décide quels scripts <code>.ps1</code> Windows accepte de lancer. Lis <code>Get-ExecutionPolicy -List</code> pour comprendre ses portées. Une stratégie de groupe MachinePolicy ou UserPolicy peut primer sur Process, CurrentUser et LocalMachine. <code>Get-ExecutionPolicy</code> sans argument affiche le résultat effectif. Un paramètre de session ne remplace donc pas une stratégie imposée par l’organisation.</p>
<div class="duo"><div><h4>RemoteSigned</h4><p>Les scripts marqués comme provenant d’Internet exigent normalement une signature approuvée. Un fichier local peut être non signé.</p></div><div><h4>AllSigned</h4><p>Les scripts locaux sont eux aussi concernés. Un éditeur encore inconnu peut déclencher une demande de confiance.</p></div></div>
<p>L’ExecutionPolicy protège contre certaines exécutions accidentelles. Elle ne constitue pas une frontière de sécurité ni un contrôle d’autorisation. Le laboratoire reproduit le cas Windows avec un éditeur déjà approuvé.</p>`),
say('Signer la version livrée',ps`<p>Signer un fichier, c’est y apposer une empreinte calculée avec la clé privée d’un <b>certificat de signature de code</b>. PowerShell présente le magasin de certificats comme un lecteur : <code>Cert:\CurrentUser\My</code> se parcourt avec <code>Get-ChildItem</code>, l’équivalent de <code>ls</code>, et <code>Get-Date</code> donne l’instant présent pour écarter un certificat expiré. Le magasin personnel contient deux certificats. Vérifie l’usage de signature de code, la présence de la clé privée, la période de validité et la chaîne approuvée. Dans ce jeu de données, la date de fin distingue les deux candidats. Hors laboratoire, vérifie aussi l’identité attendue du signataire et la politique d’horodatage.</p>
${code(ps`$cert = Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.NotAfter -gt (Get-Date) } | Select-Object -First 1
Set-AuthenticodeSignature -FilePath C:\Scripts\Sync-LegacyErp.ps1 -Certificate $cert
Get-AuthenticodeSignature -FilePath C:\Scripts\Sync-LegacyErp.ps1
Set-ExecutionPolicy -ExecutionPolicy AllSigned -Scope CurrentUser -Force`)}
<p>Une modification des octets signés invalide la vérification d’intégrité. Corrige le fichier, revois la différence puis signe la nouvelle version. Une signature valide renseigne sur l’intégrité et l’identité de signature. Le code peut toujours contenir une erreur métier.</p>`),
term('Contrôler la portée','Passe CurrentUser à AllSigned dans cette session d’exercice et vérifie la politique effective.',
'Set-ExecutionPolicy -ExecutionPolicy AllSigned -Scope CurrentUser -Force; Get-ExecutionPolicy',
(L,a)=>L.hosts['ADM-QL01'].executionPolicy.CurrentUser==='AllSigned' && a.execPolicy(L,'ADM-QL01')==='AllSigned',
'Choisis CurrentUser et vérifie la valeur sans argument. Les stratégies de groupe auraient priorité.',
'La politique effective est AllSigned. Cette modification reste isolée du poste réel et de la prochaine mission.'),
say('Deux fichiers pour une délégation',ps`<p><b>Just Enough Administration</b> limite les opérations exposées par une session distante. Le fichier <code>.psrc</code> définit les capacités d’un rôle. Le fichier <code>.pssc</code> associe des groupes aux rôles et fixe le type de session, l’identité d’exécution et le dossier de transcription. Il faut créer ces fichiers sur la cible puis enregistrer le point d’accès.</p>
${code(ps`New-PSRoleCapabilityFile -Path C:\Scripts\Modules\AuroraJEA\RoleCapabilities\Helpdesk.psrc -VisibleCmdlets Get-ADUser,Unlock-ADAccount
$roles = @{ 'AURORA\GRP-JEA-Helpdesk' = @{ RoleCapabilities='Helpdesk' } }
New-PSSessionConfigurationFile -Path C:\ProgramData\JEAConfiguration\AuroraHelpdesk.pssc -SessionType RestrictedRemoteServer -RunAsVirtualAccount -RoleDefinitions $roles -TranscriptDirectory C:\Logs\JEA
Register-PSSessionConfiguration -Name AuroraHelpdesk -Path C:\ProgramData\JEAConfiguration\AuroraHelpdesk.pssc -Force`)}
<p>Exemple minimal à adapter au mandat. Le rôle doit appartenir à un module découvrable avec son dossier RoleCapabilities. Prépare les répertoires et leurs autorisations. L’enregistrement peut perturber les sessions WinRM. Planifie la fenêtre et garde une voie d’administration indépendante.</p>`),
say('Tester ce qui doit échouer',ps`<p>Examine les capacités effectives de Léa, y compris les groupes imbriqués. Vérifie une lecture permise puis une commande interdite sans déclencher d’action destructive. Contrôle que les transcriptions sont protégées et rattachables à l’opérateur. Une personne peut cumuler les droits de plusieurs rôles.</p>
<div class="tip">Le laboratoire simplifie les rôles et les comptes virtuels. Sur un contrôleur de domaine, un compte virtuel JEA peut recevoir par défaut des privilèges de domaine très élevés. Privilégie une machine de gestion dédiée et des groupes d’exécution explicitement restreints. Encadre aussi les paramètres comme le nom d’un service et les comptes autorisés. Ne déploie pas l’exemple pédagogique tel quel.</div>`),
match('Les pièces du dossier',[
['.psrc','Capacités du rôle JEA'],['.pssc','Configuration de session'],['SecretManagement','Interface commune des coffres'],['Authenticode','Vérification de la signature du fichier']
]),
mission(5),
recap('Remplace une valeur exposée et protège son injection.','Vérifie le fichier final et la stratégie effective.','Teste une permission accordée et une permission refusée sous l’identité déléguée.')
],[
['Quelle commande liste les portées de stratégie d’exécution ?','Get-ExecutionPolicy -List.'],
['Qu’exige AllSigned pour un script local sous Windows ?','Une signature valide avec un éditeur approuvé pour une exécution sans demande de confiance.'],
['Quelle commande vérifie la signature Authenticode d’un fichier ?','Get-AuthenticodeSignature -FilePath suivi du chemin.'],
['Quel fichier JEA définit les capacités d’un rôle ?','Le fichier .psrc dans RoleCapabilities.'],
['Pourquoi changer une clé déjà copiée dans un ticket ?','Le transfert au coffre ne révoque pas les copies existantes.']
]);

chapter('Une quarantaine avec un chemin de retour',32,
'Les RH ont validé une revue à 90 jours. Un compte technique silencieux doit rester opérationnel.',
['Limiter une recherche à deux branches AD','Comparer des dates sans confondre absence et ancienneté','Conserver le chemin de retour avant un déplacement'],[
say('Définir l’ensemble autorisé',ps`<p>Hélène demande une revue des collaborateurs et prestataires. Une requête sur tout le domaine suivie de quelques exclusions oblige à connaître toutes les exceptions présentes et futures. Choisis positivement les deux branches autorisées. Les comptes de service et le niveau d’administration Tier0 restent hors de la collecte.</p>
${code(ps`$base = 'OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local'
$internes = Get-ADUser -Filter 'Enabled -eq $true' -SearchBase $base -Properties LastLogonDate,Department,Description
$internes | Select-Object -First 3 SamAccountName,LastLogonDate,DistinguishedName`)}
<p>Le filtre AD utilise son propre langage d’expression. Les apostrophes extérieures gardent <code>$true</code> dans la chaîne destinée au module. <code>-SearchBase</code> fixe le point de départ. <code>-Properties</code> demande les attributs supplémentaires. Recommence avec <code>OU=Prestataires,OU=Aurora,DC=aurora,DC=local</code> puis réunis les deux tableaux.</p>`),
quiz('Dans une OU volumineuse, comment limiter les comptes renvoyés par AD aux comptes activés ?',
['Ajouter Where-Object après Get-ADUser -Filter *','Sélectionner Enabled avec Select-Object','Utiliser Get-ADUser -Filter avec le critère Enabled'],2,
'Le module transmet le critère de -Filter à AD, qui renvoie les comptes correspondants. Avec Where-Object après -Filter *, le poste reçoit d’abord tous les comptes du périmètre. Select-Object choisit les propriétés visibles sans appliquer de critère sur Enabled.'),
say('Le seuil est un instant',ps`<p>Le jour de la revue, capture une seule référence. À 9 h 30, un compte vu il y a exactement 90 jours à 9 h 30 est à la frontière. « Plus de 90 jours » impose une date strictement antérieure. Compare des valeurs temporelles avant de produire un format lisible, sinon un tri par jour et mois déforme la chronologie.</p>
${code(ps`$seuil = (Get-Date).AddDays(-90)
$lot = @($internes) + @($externes)
$cibles = @($lot | Where-Object { $null -ne $_.LastLogonDate -and $_.LastLogonDate -lt $seuil })`)}
<p>Une date absente justifie une file de vérification distincte. LastLogonDate représente une valeur issue de lastLogonTimestamp, répliquée avec retard. Elle fournit un indice d’inactivité. Confirme les dossiers sensibles avec les responsables et les autres sources d’activité. La mission utilise trois dossiers déjà approuvés.</p>`),
quiz('Une nouvelle recrue a un LastLogonDate vide. Où doit aller son dossier ?',[
'Dans les inactifs, faute de connexion connue','Dans une file de vérification','Dans les actifs, puisque le compte est récent'],1,
'Une date absente ne mesure aucune durée. La recrue peut ne jamais avoir ouvert sa première session, et l’âge du compte ne prouve aucune activité. La règle des 90 jours exige ici une date connue.'),
say('Le nom distinctif va changer',ps`<p>Après un déplacement, l’ancien <code>DistinguishedName</code> ne localise plus l’objet. Écris le CSV pendant que les anciens chemins sont disponibles. En production, ajoute le GUID stable, la description antérieure, le ticket et l’heure de collecte. Protège cet inventaire nominatif et fixe une date de suppression.</p>
${code(ps`$cibles | Select-Object Name,SamAccountName,Department,LastLogonDate,DistinguishedName | Export-Csv -Path C:\Reports\ad-inactifs-90j.csv -NoTypeInformation
Import-Csv -Path C:\Reports\ad-inactifs-90j.csv | Select-Object SamAccountName,DistinguishedName`)}
<p>Compare les trois identifiants avec le mandat. Une longueur de trois ne prouve pas que ce sont les trois bonnes personnes. Si l’export a échoué ou si un nom diffère, arrête la procédure. Prévois une relecture juste avant la mutation si la validation date de plusieurs jours.</p>`),
game('sort','Décider avec une date imparfaite','Classe chaque dossier selon le périmètre et la preuve disponible.',{cats:['Candidat à confirmer','Hors périmètre','Date à vérifier'],items:[
['Prestataire activé, dernière activité il y a 120 jours',0,'La branche est autorisée et le seuil strict est franchi. Le responsable doit confirmer.'],
['Compte du service ERP, inactif depuis 150 jours',1,'Son OU technique est exclue, même si sa date paraît ancienne.'],
['Collaboratrice activée sans date de connexion',2,'Une valeur nulle ne mesure pas une durée.'],
['Administrateur Tier0, dernière activité il y a 180 jours',1,'La branche administrative relève d’une autre procédure.']
]}),
say('Une transition par étape',ps`<p>Pour chaque dossier validé, prépare la trace, désactive puis déplace. L’exemple montre la prévisualisation de trois actions distinctes. En mode réel, une erreur doit interrompre la ligne et laisser une indication de la dernière étape réussie.</p>
${code(ps`$destination = 'OU=Desactives,OU=Aurora,DC=aurora,DC=local'
foreach ($u in $cibles) {
    $trace = "Quarantaine $(Get-Date -Format 'yyyy-MM-dd') depuis $($u.DistinguishedName)"
    Set-ADUser -Identity $u.SamAccountName -Description $trace -WhatIf
    Disable-ADAccount -Identity $u.SamAccountName -WhatIf
    Move-ADObject -Identity $u.DistinguishedName -TargetPath $destination -WhatIf
}`)}
<p>Après autorisation, applique les changements, puis relis par identifiant stable. Une reprise doit aussi rechercher les comptes déjà désactivés qui attendent encore leur déplacement. Le filtre initial sur les seuls actifs ne les retrouverait plus. Une restauration doit respecter l’état initial et obtenir une nouvelle validation.</p>`),
mission(6),
recap('Autorise explicitement les branches de recherche.','Sépare date inconnue et activité ancienne.','Archive les anciens chemins et vérifie chaque transition.')
],[
['Comment reculer de 90 jours dans PowerShell ?','(Get-Date).AddDays(-90).'],
['Quel paramètre AD fixe le point de départ de la recherche ?','-SearchBase avec le nom distinctif du conteneur.'],
['Pourquoi LastLogonDate est-il approximatif ?','Il reflète lastLogonTimestamp dont les mises à jour répliquées peuvent être différées.'],
['Que devient le DistinguishedName après un déplacement AD ?','Il change avec le conteneur, alors que le GUID de l’objet est conservé.'],
['Comment déplacer un objet AD vers une OU ?','Move-ADObject -Identity $dn -TargetPath $ou après validation.']
]);

chapter('Entra par le SDK Microsoft Graph',38,
'Inès, Nicolas et Zoé attendent leur environnement de travail. Deux applications réclament aussi une rotation de secret.',
['Contrôler le contexte Graph','Filtrer les utilisateurs et gérer leurs licences','Auditer les échéances des applications'],[
say('Un second annuaire, dans le cloud',`<p>Les messageries, Teams et les licences Microsoft 365 d’Aurora ne dépendent pas de SRV-AD01. Elles s’appuient sur <b>Microsoft Entra ID</b>, l’annuaire en ligne de Microsoft, anciennement Azure AD. Pour le piloter, on ne se connecte pas à un serveur : on appelle <b>Microsoft Graph</b>, une API web, une adresse HTTPS qui répond en JSON.</p>
<p>Le <b>SDK</b> (<i>Software Development Kit</i>) Microsoft Graph pour PowerShell enveloppe ces appels dans des cmdlets au préfixe <code>Mg</code>. À la connexion, tu demandes des <b>portées</b> (<i>scopes</i>), des permissions nommées comme <code>User.Read.All</code> : lire tous les utilisateurs.</p>`),
game('match','Deux annuaires, deux chemins','Associe chaque élément à son rôle.',{pairs:[
['Active Directory','Annuaire Windows interrogé sur SRV-AD01'],['Entra ID','Annuaire cloud de Microsoft 365'],['Microsoft Graph','API web qui expose Entra et Microsoft 365'],['User.Read.All','Portée : lire tous les utilisateurs'],['Get-MgUser','Cmdlet du SDK qui appelle Graph']
]}),
say('Changer d’annuaire et de contexte',ps`<p>Les trois recrues de l’Événementiel sont gérées dans Entra ID. Les commandes <code>Get-ADUser</code> du poste ciblent l’annuaire Windows. Pour Microsoft Graph, le SDK PowerShell fournit notamment Microsoft.Graph.Authentication et Microsoft.Graph.Users. Les modules nécessaires sont déjà disponibles dans l’exercice.</p>
${code(ps`Connect-MgGraph -Scopes 'User.Read.All' -NoWelcome
Get-MgContext
Get-MgUser -Top 3 -Property Id,DisplayName,UserPrincipalName
Disconnect-MgGraph`)}
<p>En mode délégué, vérifie le locataire, le compte, le mode d’authentification et les portées accordées. Le consentement demandé, les autorisations réellement accordées et les droits de la personne sont trois choses distinctes. Une erreur HTTP 403 (accès refusé) impose d’identifier la permission ou le rôle manquant. Évite d’élargir tous les droits pour faire disparaître le message.</p>`),
term('Première connexion au locataire','Connecte la session avec la seule portée User.Read.All.',
'Connect-MgGraph -Scopes "User.Read.All" -NoWelcome; Get-MgContext',
L=>L.graph.connected && L.graph.scopes.length===1 && L.graph.scopes[0]==='User.Read.All',
'Utilise -Scopes pour demander uniquement la lecture du répertoire des utilisateurs.',
'Cette session de lecture suffit pour l’inventaire demandé. Une modification nécessite une autorisation adaptée.'),
say('Un filtre transmis au service',ps`<p>Graph accepte des filtres au format <b>OData</b>, une syntaxe de requête standard pour les API web. La comparaison d’égalité s’écrit <code>eq</code>, sans tiret. Utilise des apostrophes autour du texte dans la chaîne. Le filtre réduit les lignes au serveur. <code>-Property</code> choisit les champs demandés et <code>-All</code> suit les pages disponibles. Une propriété absente de la réponse ne prouve pas qu’elle est vide dans l’annuaire.</p>
${code(ps`$equipe = Get-MgUser -Filter "department eq 'Événementiel'" -All -Property Id,DisplayName,UserPrincipalName,Department,UsageLocation,AssignedLicenses
$equipe | Select-Object DisplayName,UserPrincipalName,UsageLocation`)}
<p>Inspecte les trois UPN avant de poursuivre. Utilise ensuite Id comme clé des mises à jour. Pour une lecture détaillée en volume, surveille les réponses HTTP 429 (trop de requêtes) et respecte le délai Retry-After indiqué par le service. Une relance immédiate en boucle augmente la pression et prolonge le blocage.</p>`),
quiz('Trois lignes reviennent mais AssignedLicenses manque dans la projection. Quelle conclusion tirer ?',[
'Les trois personnes sont sans licence','Graph a tronqué la réponse, il faut ajouter -All','Il faut demander la propriété avant de décider'],2,
'La projection de Graph peut omettre des champs. -All traite la pagination, tandis que -Property détermine les valeurs à charger. Une donnée absente de la réponse ne justifie aucune attribution.'),
say('Un emplacement, puis une licence',ps`<p>Le scénario d’écriture utilise <code>User.ReadWrite.All</code>, <code>Group.ReadWrite.All</code>, <code>Organization.Read.All</code> et <code>Application.Read.All</code> dans le modèle de permissions du laboratoire. Pour un déploiement réel, sépare les activités et vérifie les permissions minimales de chaque opération, dont LicenseAssignment.ReadWrite.All pour l’attribution de licences, et les rôles requis.</p>
<p>Chaque abonnement acheté est un <b>SKU</b>, une référence commerciale : <code>SPE_E3</code> désigne Microsoft 365 E3. <code>UsageLocation</code> est le pays d’utilisation, obligatoire avant d’attribuer une licence.</p>
${code(ps`$sku = Get-MgSubscribedSku | Where-Object SkuPartNumber -eq 'SPE_E3'
$sku | Select-Object SkuId,ConsumedUnits,PrepaidUnits
Update-MgUser -UserId $u.Id -UsageLocation FR
Set-MgUserLicense -UserId $u.Id -AddLicenses @(@{SkuId=$sku.SkuId}) -RemoveLicenses @()`)}
<p>Ces lignes illustrent le cas d’un utilisateur validé sans licence. Vérifie la capacité et la localisation réelle avant attribution. Teste la présence du SkuId voulu, car une autre licence peut déjà exister. Le tableau vide exprime qu’aucun abonnement ne doit être retiré. Relis les affectations et les plans de service. La seule étiquette E3 ne garantit pas chaque fonctionnalité commerciale.</p>`),
say('Une troisième syntaxe de filtre',ps`<p>Le groupe dynamique doit suivre les futurs changements de service. La règle d’appartenance utilise <code>user.department -eq</code>. C’est une expression Entra transmise comme chaîne au service. Les guillemets intérieurs doivent parvenir intacts au moteur de règles.</p>
${code(ps`New-MgGroup -DisplayName 'GRP-Evenementiel' -MailNickname 'grp-evenementiel' -MailEnabled:$false -SecurityEnabled:$true -GroupTypes @('DynamicMembership') -MembershipRule 'user.department -eq "Événementiel"' -MembershipRuleProcessingState 'On'`)}
<p>Avant création, recherche un groupe déjà géré et conserve son identifiant. Un nom d’affichage peut ne pas être unique. Entra évalue les appartenances en différé et impose des conditions de licence. Le simulateur recalcule immédiatement les membres. Une liste momentanément vide dans le service réel ne justifie pas une deuxième création.</p>`),
game('pwWindow','Le calendrier des secrets','Déplace les bornes, observe les dossiers retenus et valide séparément les deux listes.'),
say('Une ligne par secret, y compris les expirés',ps`<p>Une application peut porter plusieurs <code>PasswordCredentials</code>. Conserve la référence à l’application avant de parcourir ses informations d’identification. Capture la date de référence une seule fois. La comparaison à la borne supérieure inclut aussi les secrets déjà expirés. Une colonne booléenne permet au support de distinguer les priorités.</p>
${code(ps`$maintenant = Get-Date
$limite = $maintenant.AddDays(30)
Get-MgApplication -All | ForEach-Object {
    $app = $_
    foreach ($s in $app.PasswordCredentials) {
        if ($s.EndDateTime -lt $limite) {
            [PSCustomObject]@{ AppName=$app.DisplayName; AppId=$app.AppId; SecretName=$s.DisplayName; EndDateTime=$s.EndDateTime; Expired=($s.EndDateTime -lt $maintenant) }
        }
    }
}`)}
<p>Envoie le flux vers Export-Csv. Ne journalise que les métadonnées nécessaires au suivi. Compare des instants dans un fuseau cohérent et préviens le propriétaire avant le remplacement. Une échéance de certificat demanderait aussi l’examen de KeyCredentials.</p>`),
mission(7),
recap('Inspecte le contexte et demande les seules permissions utiles.','Choisis les lignes, les propriétés et toutes les pages.','Vérifie les identifiants de licence et traite chaque échéance séparément.')
],[
['Quelle commande inspecte la connexion du SDK Graph ?','Get-MgContext.'],
['Quel opérateur exprime une égalité dans un filtre OData Graph ?','eq, sans tiret.'],
['À quoi sert -All dans Get-MgUser ?','À suivre les pages afin de récupérer tous les résultats du filtre.'],
['Quelle propriété utilisateur vérifier avant une attribution de licence ?','UsageLocation, selon le lieu d’utilisation validé.'],
['Où lire la fin de validité d’un secret d’application Graph ?','Dans EndDateTime de chaque entrée de PasswordCredentials.']
]);

chapter('Ce que verra l’astreinte à 6 h 30',20,
'Une tâche marquée comme réussie a livré un rapport vide. Reconstruis la chaîne de preuve.',
['Dériver deux rapports d’un même jeu de données','Assembler une tâche planifiée Windows','Contrôler le dernier résultat et le journal'],[
say('Une collecte pour deux lecteurs',ps`<p>Karim ouvre une page HTML sur sa tablette. Sofiane importe un CSV dans son suivi. Une deuxième collecte entre les deux exports peut introduire des chiffres contradictoires. Construis d’abord une collection de lignes nommées <code>Composant</code>, <code>Categorie</code>, <code>Etat</code> et <code>Detail</code>. Distingue un composant dégradé d’une collecte indisponible.</p>
${code(ps`$rows = @()
$rows += [PSCustomObject]@{ Composant='WEB01'; Categorie='Linux'; Etat='Inconnu'; Detail='Lecture en attente' }
$rows | Export-Csv -Path C:\Reports\bulletin.csv -NoTypeInformation
$rows | ConvertTo-Html -Title 'Bulletin Aurora' | Set-Content -Path C:\Reports\bulletin.html`)}
<p><code>ConvertTo-Html</code> produit du contenu qu’il faut écrire. Garde le balisage de titre sous ton contrôle. Vérifie que le CSV contient les colonnes attendues et que la table HTML contient réellement les hôtes. Pour une grande collecte, préfère capturer les objets produits par une boucle aux ajouts répétés avec +=.</p>`),
term('La preuve par relecture','Exporte tous les services du poste avec les seules colonnes Name et Status dans C:\\Reports\\etat.csv.',
ps`Get-Service | Select-Object Name,Status | Export-Csv -Path C:\Reports\etat.csv -NoTypeInformation`,
(L,a)=>{const rows=a.csv(L,'C:\\Reports\\etat.csv'), services=L.hosts['ADM-QL01'].services;
return rows.length===services.length && services.every(s=>rows.some(r=>r.Name===s.Name && r.Status===s.Status && Object.keys(r).length===2));},
'Projette Name et Status avec Select-Object avant Export-Csv. Vérifie le chemin de destination.',
'Le rapport relu reproduit chaque service avec son état. Tu peux examiner Import-Csv dans cette même session.'),
say('Une tâche a sa propre identité',ps`<p>Le Planificateur de tâches Windows joue le rôle de cron. Il associe une <b>action</b>, un <b>déclencheur</b> et un <b>principal</b>. Fixe l’exécutable, ses arguments, le fuseau horaire et l’identité. Le déclencheur quotidien suit ici l’heure locale configurée à Paris. Vérifie le calendrier lors des changements d’heure et définis la politique de reprise après une exécution manquée.</p>
${code(ps`$act = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument '-NoProfile -NonInteractive -File C:\Scripts\Bilan.ps1'
$trg = New-ScheduledTaskTrigger -Daily -At '06:30'
$prn = New-ScheduledTaskPrincipal -UserId 'NT AUTHORITY\SYSTEM' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName 'Bilan' -TaskPath '\Aurora\' -Action $act -Trigger $trg -Principal $prn`)}
<p>Le laboratoire impose SYSTEM sur un poste fictif. En exploitation, choisis une identité de service aux droits limités. SYSTEM dispose de privilèges locaux étendus et se présente généralement au réseau avec le compte ordinateur du domaine. Un lecteur monté dans ta session ne sera pas forcément visible. Utilise un chemin <b>UNC</b> (<i>Universal Naming Convention</i>) qui nomme le serveur et le partage, par exemple <code>\\SRV-FILE01\IT\Rapports</code>, et contrôle les droits de partage et de fichier.</p>`),
quiz('Le script fonctionne manuellement mais la tâche ne trouve pas le lecteur R:. Quelle vérification faire en premier ?',
['Contrôler le chemin UNC et les droits de l’identité de tâche','Cocher « Exécuter avec les autorisations maximales »','Ajouter -Force à Export-Csv'],0,
'Les lecteurs montés appartiennent à une session de connexion : l’identité de la tâche ne les voit pas. Élever les privilèges ou forcer l’écriture ne rend pas le partage accessible à cette identité.'),
quiz('La collecte Graph doit tourner chaque matin sans qu’une personne ouvre de session. Quel accès préparer ?',
['Une identité applicative avec les permissions d’application requises et consenties','Les mêmes portées déléguées dans Connect-MgGraph -Scopes, sous SYSTEM','Un certificat pour convertir automatiquement les portées déléguées en permissions d’application'],0,
'Une permission d’application permet à Graph d’autoriser une requête au nom de l’application sans utilisateur connecté. Les portées déléguées s’exercent au nom d’une personne, dont les droits comptent aussi. Le compte SYSTEM ne reprend pas la session de Quentin. Le certificat authentifie une application mais ne lui accorde aucune permission Graph.',true),
say('Préparer une exécution sans dialogue',ps`<p><code>-NoProfile</code> évite la dépendance au profil interactif et <code>-NonInteractive</code> empêche d’attendre la réponse d’un humain. Utilise des chemins absolus, préinstalle les modules et prépare la confiance envers le signataire sous l’identité de tâche. En production, renseigne le chemin absolu de pwsh.exe et protège le dossier des scripts contre les écritures non autorisées.</p>
<p>Une session Graph déléguée ouverte par Quentin ne suit pas SYSTEM. Pour une tâche réelle, prépare une identité applicative autorisée, par exemple avec un certificat dont la clé privée est accessible au seul compte prévu, ou une identité managée sur une ressource compatible. Vérifie séparément le contexte Graph, le partage, les autorisations distantes et l’accès au coffre.</p>
<div class="tip">Le laboratoire simule les consentements et réutilise un contexte simplifié. Une ouverture de session déléguée interactive dans une tâche de production resterait bloquée ou échouerait.</div>`),
say('Le journal doit répondre à une question',ps`<p>Attribue un identifiant à chaque passage. Conserve au minimum l’heure, l’hôte, l’opération, le résultat et l’erreur exploitable. Une transcription complète est parfois trop bavarde et peut contenir des données sensibles. Préfère des événements structurés, limite les lecteurs du journal et prévois une rétention.</p>
${code(ps`$debut = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
Add-Content -Path C:\Reports\suivi.log -Value "$debut | début | collecte"
Start-ScheduledTask -TaskName Bilan -TaskPath '\Aurora\'
Get-ScheduledTaskInfo -TaskName Bilan -TaskPath '\Aurora\' | Select-Object LastRunTime,LastTaskResult,NextRunTime`)}
<p>Sur Windows le démarrage est asynchrone. Attends la fin avec une limite de temps et vérifie que LastRunTime a avancé. Zéro indique un retour déclaré réussi. Une erreur absorbée par catch peut malgré tout laisser ce zéro. Signale les échecs critiques au processus appelant et valide séparément les livrables.</p>`),
game('order','Éviter le faux succès','Reconstitue la validation d’un nouveau passage.',{items:[
'Noter LastRunTime avant le test','Déclencher la tâche','Attendre la fin du nouveau passage identifié par son heure','Examiner son code de retour puis relire les livrables','Consigner le verdict de fraîcheur et de complétude'
]}),
recap('Une collection alimente les deux formats.','Teste avec les droits et le profil réels du principal.','Compare le dernier passage, son code et les fichiers publiés.')
],[
['Quelle commande produit une table HTML à partir d’objets ?','ConvertTo-Html, suivi par exemple de Set-Content pour écrire le fichier.'],
['Que définit New-ScheduledTaskTrigger ?','La condition de déclenchement, par exemple -Daily -At 06:30.'],
['À quoi sert -NoProfile lors du lancement de pwsh ?','À ne pas charger les scripts de profil de la session.'],
['Quelle commande lit LastRunTime et LastTaskResult ?','Get-ScheduledTaskInfo avec le nom et le chemin de la tâche.'],
['Pourquoi contrôler le contenu même après un code zéro ?','Une erreur gérée ou un filtre incorrect peut laisser un rapport vide malgré le succès du processus.']
]);

chapter('La météo du jour de match',45,
'Les portes du stade ouvrent ce soir. Livre une relève que Léa peut contrôler sans te rappeler.',
['Assembler un diagnostic hybride','Borner la remédiation au mandat','Démontrer la réussite d’un passage planifié'],[
say('La fiche de relève',ps`<p>La billetterie ouvre dans quelques heures. Léa confirme deux verrouillages et Sofiane les arrêts des deux agents connus. Le périmètre de la simulation est figé. Les quatre machines Windows, WEB01, l’annuaire et Entra doivent chacune laisser une ligne. Construis les sept lignes même si une lecture échoue, avec une erreur explicite dans ce cas.</p>
<ol class="must"><li>Relis la liste des opérations approuvées et les exclusions. Inspecte les symptômes avant de démarrer un service ou de déverrouiller un compte.</li><li>Traite les écarts autorisés, puis réalise une nouvelle collecte. Distingue ce qui a changé de ce qui reste dégradé.</li><li>Publie les deux formats et archive la preuve du passage qui les a réellement produits.</li></ol>
<p>Une mission repart d’un environnement isolé. Ne présume ni la présence du module écrit plus tôt ni une connexion Graph valide. La stratégie AllSigned est active dès le départ.</p>`),
quiz('Le HTML est daté de ce matin. Il affiche six composants au lieu des sept attendus. Quel verdict transmettre ?',
['Conforme, la date prouve la collecte du matin','Incomplet, identifier la source absente','Conforme si le CSV compte aussi six lignes'],1,
'La date prouve la fraîcheur du fichier. Le contrôle de couverture exige aussi les sept composants. Un CSV issu de la même collecte peut avoir exactement le même manque.'),
say('Définir les frontières du script',ps`<p>Déclare <code>SupportsShouldProcess</code> et deux paramètres de destination avec valeurs par défaut. Garde les chemins dans le corps signé ou passe-les explicitement au lancement. Vérifie le contexte Graph avant de lire les abonnements. Dans ce laboratoire, la connexion de lecture peut employer <code>User.Read.All</code> et <code>Organization.Read.All</code>.</p>
${code(ps`$bloques = Search-ADAccount -LockedOut -UsersOnly | Where-Object { $_.DistinguishedName -notlike '*OU=Tier0*' }
$bloques | Select-Object SamAccountName,DistinguishedName
$sku = Get-MgSubscribedSku | Where-Object SkuPartNumber -eq 'SPE_E3'
$sku.ConsumedUnits
$sku.PrepaidUnits.Enabled`)}
<p>Le joker de <code>-notlike</code> écarte ici les chemins contenant Tier0. En exploitation, précise aussi les identifiants autorisés et suspends les cas inconnus. Le déverrouillage automatique et le démarrage généralisé de services arrêtés ne sont pas des politiques de production. Une maintenance peut expliquer un arrêt volontaire.</p>`),
say('Passer le relais sans écraser la preuve',ps`<p>Écris le script avec la chaîne multiligne, relis-le et signe-le après la dernière modification. L’action exécute ce fichier, puis la relève exporte le résultat du Planificateur. Le rapport du passage ne peut pas annoncer son propre code final tant que son processus tourne.</p>
${code(ps`Get-AuthenticodeSignature -FilePath C:\Scripts\Invoke-AuroraMorningHealth.ps1
Get-ScheduledTaskInfo -TaskName Aurora-MorningHealth -TaskPath '\Aurora\' | Select-Object TaskName,LastRunTime,LastTaskResult | Export-Csv -Path C:\Reports\execution.csv -NoTypeInformation
Import-Csv -Path \\SRV-FILE01\IT\Rapports\meteo-quotidienne.csv | Select-Object Composant,Etat`)}
<p>Le Planificateur simulé termine le script pendant Start-ScheduledTask. Sur un serveur réel, attends la fin du passage avant d’exporter son résultat. Si le partage tombe, conserve la copie locale horodatée et signale la publication manquante. Évite de présenter l’ancien bulletin comme celui du jour.</p>`),
game('sort','Le verdict de la relève','Classe le signal selon la première action utile.',{cats:['Corriger la livraison','Examiner la collecte','Valider le passage'],items:[
['Sept lignes à jour en local, partage inaccessible',0,'La collecte est présente. Vérifie le chemin et les autorisations de publication.'],
['CSV et HTML récents sans aucune ligne WEB01',1,'La source SSH manque dans les deux vues issues du même jeu de données.'],
['Heure avancée, retour zéro, sept composants relus et concordants, corrections confirmées',2,'Le contrôle combine l’exécution, les livrables et la vérification fonctionnelle.'],
['Deux fichiers présents mais datés de la veille, aucune nouvelle exécution',1,'Commence par le déclencheur et l’identité. Les fichiers appartiennent au passage précédent.']
]}),
mission(8),
say('Le message à Léa',ps`<p>Tu peux maintenant lui transmettre une note courte. Indique l’heure réellement observée, les composants contrôlés, les actions effectuées, les anomalies encore ouvertes et le chemin des preuves. Ne recopie ni clé ni liste nominative dans un canal général. Conserve le détail dans le ticket autorisé.</p>
<p>Demain, le premier contrôle portera sur le nouveau passage. Un bulletin sans changement est un bon résultat si chaque source a répondu et si les écarts ont été mesurés. Un tableau vide ne suffit jamais à le démontrer.</p>`),
recap('La remédiation suit un mandat vérifié.','Un rapport complet rend les sources manquantes visibles.','La relève contrôle une exécution précise et les données qu’elle a livrées.')
],[
['Comment recenser les comptes utilisateurs verrouillés avec ActiveDirectory ?','Search-ADAccount -LockedOut -UsersOnly, puis appliquer le périmètre autorisé.'],
['Où lire la capacité active d’un abonnement Graph dans le modèle du cours ?','Dans PrepaidUnits.Enabled du SKU, à comparer avec ConsumedUnits.'],
['Quand signer un script de production ?','Après la dernière modification revue et avant la distribution de cette version.'],
['Pourquoi exporter le résultat de tâche depuis un contrôle distinct ?','Le résultat final n’est connu qu’après la fin du processus surveillé.'],
['Quels contrôles rapprocher pour valider un bulletin automatisé ?','Heure du passage, code de retour, fraîcheur, couverture et cohérence des données publiées.']
]);
})(typeof window !== 'undefined' ? window : globalThis);
