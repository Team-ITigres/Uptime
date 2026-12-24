/* Uptime · Premiers scripts d'administration (BTS SIO SISR) — les 8 missions.
   Un objectif essaie le script sur une copie des machines (api.trial, api.wtrial) ou lit l'état : il ne regarde jamais la frappe. */
(function (G) {
'use strict';
const X = G.BSX, A = X.api, SH = X.SH, PW = X.PW;
const HOME = '/home/alternant', SC = HOME + '/scripts', LX = 'srv-outils', WN = 'ADM-ALT01', PWD = 'Velo-Bleu-42', NEW = 'Aurora-Saison-2027!';
const day = (d, h = 8) => Date.UTC(2027, 2, d, h, 12, 5); // heure UTC : une heure de moins qu'à Paris en mars
const SAIS = SH.SAIS, FIN = Date.UTC(2027, 9, 1), LATE = ['Maëlle Jacob', 'Ilyes Ferrand', 'Chloé Vidal'].map((n, i) => SH.person(n, i, '2027-10-01'));
const read = (L, p) => A.file(L, p) || '', x = (L, p) => ((A.mode(L, p) || 0) & 0o100) !== 0, base = p => p.slice(p.lastIndexOf('/') + 1);
const iso = L => new Date(L.wnow).toISOString().slice(0, 10);
// rejoue la solution dans les terminaux de la mission : bouton « Appliquer la solution »
const replay = (sol, order) => L => { for (const r of order || Object.keys(sol)) { const S = X.engine.session(L, r); for (const l of sol[r].split('\n')) X.engine.exec(S, l); } };
const reset = '<p class="bsx-safe"><b>Tu ne peux rien casser.</b> « Réinitialiser », en haut, remet les deux machines à neuf autant de fois que tu veux.</p>';
const pw = `<p>Mot de passe demandé par <code>sudo</code> : <code>${PWD}</code>. Rien ne s'affiche pendant la frappe.</p>`;
const tools = L2 => `<p><b>Ta boîte à outils</b></p><ul>${L2.map(([c, d]) => `<li><code>${c}</code> : ${d}</li>`).join('')}</ul>`;
const cr = T => ({ t: `Le compte rendu ${T.n} dit ce qui a été fait, avec quel script, et comment c'est vérifié`, c: L => X.crOk(read(L, X.crPath(T)), T.need) });
const heredoc = (p, t) => `cat > ${p} <<'FIN'\n${t}\nFIN`, here = (p, t) => `@'\n${t}\n'@ | Set-Content -Path ${p}`;
// le corrigé écrit les fichiers d'une traite : dire ce que veut dire cette écriture, que l'apprenant n'a pas à connaître
const lab = o => {
  o.solve = replay(o.solution, o.solOrder); const t = Object.values(o.solution).join('\n');
  if (/<<'FIN'/.test(t)) o.solutionSteps.push('Pour lire la solution bash : <code>cat &gt; fichier &lt;&lt;\'FIN\'</code> écrit dans le fichier tout ce qui suit, jusqu\'au mot FIN. C\'est la même chose que de taper ces lignes dans nano ou dans l\'éditeur.');
  if (/^@'$/m.test(t)) o.solutionSteps.push('Pour lire la solution PowerShell : le texte placé entre <code>@\'</code> et <code>\'@</code> est envoyé tel quel dans le fichier par <code>Set-Content</code>. Écris-le plutôt dans l\'éditeur.');
  return o;
};

// ===================================================================== les scripts des solutions
const S1 = `#!/bin/bash
# Affiche l'état de srv-outils pour le point du matin
echo "État de la machine :"
hostname
date
df -h /`;
const S2 = `#!/bin/bash
# Copie un dossier partagé dans /srv/sauvegardes, avec la date du jour
source="$1"
nom=$(basename "$source")
jour=$(date +%F)
cp -r "$source" "/srv/sauvegardes/$nom-$jour"
echo "Copie terminée : $nom-$jour"`;
const S3 = `#!/bin/bash
# Vérifie qu'un service tourne. Codes : 0 il tourne, 1 il est arrêté, 2 mauvais usage
if [ $# -ne 1 ]; then
  echo "Usage : ./verif.sh nom-du-service"
  exit 2
fi
if systemctl is-active --quiet "$1"; then
  echo "OK : $1 tourne"
  exit 0
else
  echo "ALERTE : $1 est arrêté"
  exit 1
fi`;
const S4 = `#!/bin/bash
# Crée les comptes des saisonniers à partir de la liste des RH
liste=/srv/rh/saisonniers.csv
if [ "$(id -u)" -ne 0 ]; then
  echo "Lance ce script avec sudo."
  exit 1
fi
if ! getent group saison > /dev/null; then
  groupadd saison
fi
tail -n +2 "$liste" | tr -d '\\r' | while IFS=';' read -r prenom nom login equipe fin; do
  if id "$login" > /dev/null 2>&1; then
    echo "Déjà là : $login"
    usermod -aG saison "$login"
  else
    useradd -m -s /bin/bash -G saison -c "$prenom $nom" -e "$fin" "$login"
    echo "Créé : $login"
  fi
done`;
const S5 = `#!/bin/bash
# Supprime les fichiers .tmp de plus de 7 jours dans /srv/depot. Option -n : montre sans supprimer
set -u
dossier=/srv/depot
journal=${HOME}/journaux/menage.log
mkdir -p ${HOME}/journaux

noter() {
  echo "$(date '+%F %T') $1" >> "$journal"
}

if [ "\${1:-}" = "-n" ]; then
  echo "Essai : ces fichiers seraient supprimés"
  find "$dossier" -name '*.tmp' -mtime +7
  exit 0
fi

noter "Début du ménage"
nombre=$(find "$dossier" -name '*.tmp' -mtime +7 | wc -l)
find "$dossier" -name '*.tmp' -mtime +7 -delete
noter "Fin du ménage : $nombre fichiers supprimés"`;
const S6 = `# Crée les comptes des saisonniers dans l'annuaire, à partir de la liste des RH
param(
    [string]$Chemin = 'C:\\RH\\saisonniers.csv',
    [switch]$Essai
)
$ou = 'OU=Saisonniers,OU=Aurora,DC=aurora,DC=local'
$journal = 'C:\\Journaux\\comptes.log'

function Write-Journal($texte) {
    $ligne = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $texte"
    Write-Host $ligne
    if (-not $Essai) { Add-Content -Path $journal -Value $ligne }
}

$liste = Import-Csv -Path $Chemin -Delimiter ';'
$motDePasse = Read-Host 'Mot de passe provisoire' -AsSecureString

foreach ($p in $liste) {
    $deja = Get-ADUser -Filter "SamAccountName -eq '$($p.login)'"
    if ($deja) {
        Write-Journal "Déjà là : $($p.login)"
        continue
    }
    try {
        New-ADUser -Name "$($p.prenom) $($p.nom)" -GivenName $p.prenom -Surname $p.nom -SamAccountName $p.login -UserPrincipalName "$($p.login)@aurora-sport.fr" -Path $ou -AccountPassword $motDePasse -ChangePasswordAtLogon $true -AccountExpirationDate ([datetime]$p.fin) -Enabled $true -WhatIf:$Essai -ErrorAction Stop
        if (-not $Essai) {
            Add-ADGroupMember -Identity 'GG_Saisonniers' -Members $p.login -ErrorAction Stop
            Add-ADGroupMember -Identity "GG_$($p.equipe)" -Members $p.login -ErrorAction Stop
            Write-Journal "Créé : $($p.login)"
        }
    } catch {
        Write-Journal "ERREUR pour $($p.login) : $($_.Exception.Message)"
    }
}`;
const S7 = `# Désactive les comptes de saisonniers dont la date de fin est passée
param([switch]$Essai)
$ou = 'OU=Saisonniers,OU=Aurora,DC=aurora,DC=local'
$journal = 'C:\\Journaux\\fin-contrats.log'
$comptes = Search-ADAccount -AccountExpired -UsersOnly -SearchBase $ou | Where-Object { $_.Enabled }

foreach ($c in $comptes) {
    Disable-ADAccount -Identity $c.SamAccountName -WhatIf:$Essai
    if (-not $Essai) {
        Add-Content -Path $journal -Value "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Désactivé : $($c.SamAccountName)"
    }
}`;
// le script laissé par Bruno : un then oublié, un chemin sans guillemets, aucune trace
const B8 = `#!/bin/bash
# Sauvegarde des photos du stade - Bruno
source="/srv/partage/photos stade"
cible=/srv/sauvegardes/photos-$(date +%F)
if [ -d "$cible" ]
  echo "Sauvegarde déjà faite aujourd'hui"
  exit 0
fi
mkdir -p "$cible"
cp $source/*.jpg "$cible"
echo "Sauvegarde terminée"
`;
const S8 = `#!/bin/bash
# Sauvegarde des photos du stade
source="/srv/partage/photos stade"
cible=/srv/sauvegardes/photos-$(date +%F)
journal=${HOME}/journaux/photos.log
mkdir -p ${HOME}/journaux
if [ -d "$cible" ]; then
  echo "$(date '+%F %T') Déjà fait aujourd'hui" >> "$journal"
  exit 0
fi
mkdir -p "$cible"
if cp "$source"/*.jpg "$cible"; then
  echo "$(date '+%F %T') Sauvegarde terminée : $cible" >> "$journal"
else
  echo "$(date '+%F %T') ERREUR pendant la copie" >> "$journal"
  exit 1
fi`;

// ===================================================================== les demandes reçues
const T1 = { n: 'T-2101', qui: 'Léa', titre: 'Le point du matin sur srv-outils', prio: 'Basse', texte: '<p>Chaque matin, je tape les trois mêmes commandes sur srv-outils : le nom de la machine, l\'heure, la place sur le disque. Tu peux m\'en faire une seule ?</p>' };
const T2 = { n: 'T-2104', qui: 'Hugo', titre: 'Garder une copie datée des dossiers partagés', texte: '<p>Avant chaque match, je copie un dossier de <code>/srv/partage</code> à la main. La semaine dernière, j\'ai écrasé la copie de la veille. Il me faut un script qui prend le dossier de mon choix et met la date dans le nom.</p>' };
const T3 = { n: 'T-2109', qui: 'Nadia', titre: 'La billetterie n\'imprime plus', type: 'Incident', prio: 'Haute', h: 1, texte: '<p>Plus aucun billet ne sort depuis ce matin. Le service d\'impression, c\'est chez vous ?</p>', suivi: [['Hugo', '<p>L\'impression passe par <b>cups</b> sur srv-outils. Troisième fois ce mois-ci. J\'aimerais un petit contrôle qu\'on lance avant l\'ouverture.</p>']] };
const T4 = { n: 'T-2112', qui: 'Samir', titre: 'Douze saisonniers arrivent lundi', prio: 'Haute', texte: '<p>Les saisonniers déposeront leurs photos et leurs plannings sur srv-outils. Il leur faut un compte chacun. La liste des RH est prête.</p>', suivi: [['Quentin', '<p>Un groupe <b>saison</b> pour tout le monde, un dossier personnel, et l\'accès s\'arrête à la date de la colonne <b>fin</b>. Lina Morel était là cet hiver : son compte existe déjà, on n\'y touche pas, sauf pour le groupe.</p>']] };
const T5 = { n: 'T-2118', qui: 'Quentin', titre: 'Faire le ménage dans le dépôt, la nuit', texte: '<p>Les exports de la billetterie laissent des fichiers <code>.tmp</code> dans <code>/srv/depot</code>. Au bout d\'une semaine, ils ne servent plus. Le reste ne doit pas bouger, même vieux : il y a les plannings de Samir.</p><p>Je veux pouvoir l\'essayer sans rien supprimer, et retrouver demain ce qui a été fait cette nuit.</p>', cr: 'Trois ou quatre phrases pour Quentin : ce que fait le script, quand il passe, et où lire son journal.' };
const T6 = { n: 'T-2121', qui: 'Samir', titre: 'Les saisonniers dans l\'annuaire', prio: 'Haute', texte: '<p>Les mêmes douze personnes doivent ouvrir une session sur les postes de la boutique, de la billetterie et du stade.</p>', suivi: [['Karim', '<p>Comptes dans l\'unité <b>Saisonniers</b>, fin d\'accès à la date de la liste, mot de passe à changer dès la première connexion. Et aucun mot de passe écrit dans un script : je relirai.</p>']] };
const T7 = { n: 'T-2130', qui: 'Karim', titre: 'Des comptes terminés encore actifs', prio: 'Haute', texte: '<p>Les contrats d\'hiver se sont finis le 14 mars, et des comptes sont encore actifs dans l\'annuaire. Un compte oublié est une porte ouverte. Je veux que ce contrôle se fasse tous les matins à <b>6 h 30</b>, sans personne.</p>', suivi: [['Quentin', '<p>Pour la tâche, prends le compte de service <code>AURORA\\gmsa-scripts$</code>. Il a les droits sur l\'unité Saisonniers, et Windows gère son mot de passe tout seul.</p>']], cr: 'Pour Karim : ce qui a été trouvé, ce qui a été fait, ce qui tournera demain. Sans jargon.' };
const T8 = { n: 'T-2137', qui: 'Karim', titre: 'Reprendre les scripts de Bruno', prio: 'Haute', type: 'Incident', texte: '<p>Bruno est parti hier. Demain, c\'est l\'ouverture. Quentin est en déplacement.</p><ul><li>La sauvegarde des photos du stade ne se fait plus.</li><li>Trois retardataires n\'ont pas de compte dans l\'annuaire.</li></ul>', suivi: [['Léa', '<p>Bruno lançait <code>sauve-photos.sh</code> toutes les nuits à 2 h. Pour les retardataires, il m\'a envoyé un script par messagerie : je ne l\'ai pas ouvert.</p>']], cr: 'Pour Karim : la cause de la panne, ce que tu as corrigé, et comment tu sais que cela marchera cette nuit.', need: [/guillemet|espace|then|chemin|syntaxe/i, /retardataire|compte/i] };

// l'ancienne équipe d'hiver, pour la mission 7
const HIVER = [['Paul Renaud', 'prenaud', 15, true], ['Anaïs Leroy', 'aleroy', 15, true], ['Kevin Marchand', 'kmarchand', 15, true], ['Julie Bonnet', 'jbonnet', 1, false]];
const OUVERTS = ['lmorel', 'abenali', 'zlefevre'];
const winter = (L, H) => { HIVER.forEach(([name, sam, d, enabled]) => H.user(L, { name, sam, enabled, accountExpirationDate: Date.UTC(2027, 2, d), description: 'Saison d\'hiver', groups: ['GG_Saisonniers'] })); SAIS.slice(1, 3).forEach(p => H.user(L, { name: `${p.prenom} ${p.nom}`, sam: p.login, accountExpirationDate: FIN, groups: ['GG_Saisonniers'] })); };
const depot = (L, H) => { H.dir(L, '/srv/depot', 0o775, 1000, 1010); const f = (n, d) => H.write(L, '/srv/depot/' + n, n + '\n', 0o664, 1000, 1010, { mt: L.t0 - d * 864e5 }); f('export-0301.tmp', 17); f('export-0304.tmp', 14); f('caisse-0308.tmp', 10); f('export-0316.tmp', 2); f('caisse-0317.tmp', 1); f('planning-mars.txt', 21); f('plan-stade.txt', 40); };
const OLD = ['export-0301.tmp', 'export-0304.tmp', 'caisse-0308.tmp'], KEEP = ['export-0316.tmp', 'caisse-0317.tmp', 'planning-mars.txt', 'plan-stade.txt'];
const fake = (M, n, d) => { M.H[LX].fs['/srv/depot/' + n] = { t: 'f', m: 0o664, u: 1000, g: 1010, c: 'x\n', mt: M.now - d * 864e5 }; };
const daily = (j, h, m) => j.sets && j.sets[0].size === 1 && j.sets[0].has(m) && j.sets[1].size === 1 && j.sets[1].has(h) && j.sets[2].size === 31 && j.sets[3].size === 12 && j.sets[4].size === 7;

G.LABS = [
// ======================================================================= 1
lab({ id: 'btsscript-1', n: 1, t0: day(15), title: 'Trois commandes en une', level: 'Fondation', mins: 15, tag: 'Premier script', ticket: T1,
  routers: { [LX]: {} }, consoles: ['dm', 'ed'], firstWindow: 't:' + LX,
  brief: `<p>Léa tape chaque matin les trois mêmes commandes sur <b>srv-outils</b>. Range-les dans un script, <code>etat.sh</code>.</p>${reset}
  <p>Suis ces étapes :</p><ol class="must"><li><code>mkdir scripts</code> puis <code>cd scripts</code> : un dossier pour tes scripts.</li><li><code>nano etat.sh</code> : l'éditeur s'ouvre. Recopie les lignes ci-dessous, enregistre, quitte.</li><li><code>bash -n etat.sh</code> : relecture. Pas de réponse, pas de faute.</li><li><code>chmod u+x etat.sh</code> : tu as le droit de le lancer.</li><li><code>./etat.sh</code> : regarde les réponses s'enchaîner.</li></ol><pre class="cfgx bsx-cfg">${S1.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</pre>
  <p>Tu préfères une grande fenêtre ? L'onglet <b>Éditeur</b> ouvre les mêmes fichiers.</p>`,
  objectives: [
    { t: 'Le dossier ~/scripts existe', c: L => A.isDir(L, SC) },
    { t: 'etat.sh commence par #!/bin/bash et contient un commentaire qui dit à quoi il sert', c: L => { const l = read(L, SC + '/etat.sh').split('\n'); return l[0] === '#!/bin/bash' && l.slice(1).some(z => /^\s*#\s*\S.{8,}/.test(z)); } },
    { t: 'Le script passe la relecture de bash -n', c: L => !!read(L, SC + '/etat.sh') && A.trial(L, 'bash -n scripts/etat.sh').code === 0 },
    { t: 'Tu as le droit de l\'exécuter', c: L => x(L, SC + '/etat.sh') },
    { t: 'Lancé, il affiche le nom de la machine, la date et la place sur le disque', c: L => A.runs(L, r => r.p === SC + '/etat.sh' && r.c === 0 && /srv-outils/.test(r.o) && /2027/.test(r.o) && /\/dev\/sda2/.test(r.o)).length > 0 },
  ],
  hints: ['Le dossier où tu es s\'affiche dans l\'invite. Après <code>cd scripts</code>, elle montre <code>~/scripts</code>.', 'Dans nano, le bouton Enregistrer écrit le fichier, Quitter ferme. Vérifie ensuite avec <code>cat etat.sh</code>.', 'Si la machine répond <code>Permission denied</code>, le droit d\'exécution manque : <code>ls -l etat.sh</code> doit montrer un <code>x</code>.', 'Les dernières commandes : <code>chmod u+x etat.sh</code> donne au propriétaire (u) le droit d\'exécuter (x), puis <code>./etat.sh</code> lance le fichier etat.sh du dossier où tu es (le point).'],
  solutionSteps: ['Dans l\'éditeur, bouton + à côté de SRV-OUTILS : crée <code>/home/alternant/scripts/etat.sh</code>.', 'Écris les six lignes du brief, puis enregistre.', 'Clique les droits, en bas à droite, et coche « exécuter » pour le propriétaire.', 'Lance avec le triangle, et lis la sortie.'],
  solution: { [LX]: `mkdir scripts\ncd scripts\n${heredoc('etat.sh', S1)}\ncat etat.sh\nbash -n etat.sh\nchmod u+x etat.sh\nls -l etat.sh\n./etat.sh` } }),
// ======================================================================= 2
lab({ id: 'btsscript-2', n: 2, t0: day(16), title: 'Une copie par jour', level: 'Fondation', mins: 20, tag: 'Variables et arguments', ticket: T2,
  routers: { [LX]: {} }, consoles: ['dm', 'ed'], firstWindow: 'c:ed', ed: SC + '/copie.sh',
  prep(L, H) { H.write(L, SC + '/copie.sh', '#!/bin/bash\n# Copie un dossier partagé dans /srv/sauvegardes, avec la date du jour\n', 0o744); },
  brief: `<p>Hugo veut un script <code>~/scripts/copie.sh</code>. Le début est déjà écrit : complète-le.</p><p>Il l'utilisera ainsi :</p><pre class="cfgx bsx-cfg">./copie.sh "/srv/partage/photos stade"</pre><p>et doit obtenir le dossier <code>/srv/sauvegardes/photos stade-2027-03-16</code> : le nom du dossier, un tiret, la date du jour.</p><ol class="must"><li>Range le premier argument dans une variable.</li><li>Récupère le nom du dossier, sans son chemin, avec <code>basename</code>.</li><li>Récupère la date avec <code>date +%F</code>.</li><li>Copie le dossier entier avec <code>cp -r</code>.</li><li>Lance-le pour de vrai sur <b>photos stade</b>.</li></ol><p>Attention à l'espace dans « photos stade ».</p>${tools([['"$1"', 'le premier argument'], ['nom=$(commande)', 'garder la réponse d\'une commande'], ['cp -r "source" "cible"', 'copier un dossier']])}`,
  objectives: [
    { t: 'copie.sh passe la relecture et peut être exécuté', c: L => x(L, SC + '/copie.sh') && /cp\b/.test(read(L, SC + '/copie.sh')) && A.trial(L, 'bash -n scripts/copie.sh').code === 0 },
    { t: 'Il copie le dossier donné en argument, quel qu\'il soit', c: L => { if (!/cp\b/.test(read(L, SC + '/copie.sh'))) return false; const M = A.trial(L, `bash ${SC}/copie.sh /srv/partage/affiches`).L; return ['ouverture.txt', 'tarifs.txt'].every(f => A.exists(M, `/srv/sauvegardes/affiches-${iso(L)}/${f}`)); } },
    { t: 'La date vient de l\'horloge : demain, le nom changera tout seul', c: L => { if (!/cp\b/.test(read(L, SC + '/copie.sh'))) return false; const M = A.trial(L, `bash ${SC}/copie.sh /srv/partage/affiches`, { before: M => { M.now += 864e5; } }).L; return A.isDir(M, `/srv/sauvegardes/affiches-${iso(M)}`) && !A.isDir(M, '/srv/sauvegardes/affiches-' + iso(L)); } },
    { t: 'Les trois photos de « photos stade » sont dans leur copie datée', c: L => A.ls(L, '/srv/sauvegardes').some(d => /^photos stade-2027-03-\d\d$/.test(d) && A.ls(L, '/srv/sauvegardes/' + d).length === 3) },
    { t: 'Les originaux sont intacts', c: L => A.ls(L, '/srv/partage/photos stade').length === 3 && A.runs(L, r => r.p === SC + '/copie.sh').length > 0 },
  ],
  hints: ['Commence petit : <code>source="$1"</code> puis <code>echo "$source"</code>. Lance le script, et vérifie qu\'il affiche bien le chemin entier.', 'Pour garder la réponse d\'une commande : <code>jour=$(date +%F)</code>. Même chose avec <code>basename "$source"</code>, qui rend « photos stade ».', 'Chaque variable entre guillemets : <code>cp -r "$source" "/srv/sauvegardes/$nom-$jour"</code>. Sans eux, l\'espace coupe le nom en deux.', 'Il manque quatre lignes : <code>source="$1"</code>, <code>nom=$(basename "$source")</code>, <code>jour=$(date +%F)</code>, puis <code>cp -r "$source" "/srv/sauvegardes/$nom-$jour"</code>, qui copie (cp) le dossier entier (-r) sous son nouveau nom.'],
  solutionSteps: ['Complète <code>copie.sh</code> dans l\'éditeur avec les quatre lignes de la solution, puis enregistre.', 'Vue « Exécuter et déboguer » : écris <code>"/srv/partage/photos stade"</code> dans Arguments, avec les guillemets.', 'Exécute, puis vérifie avec <code>ls /srv/sauvegardes</code>.'],
  solution: { [LX]: `cd scripts\nls -l /srv/partage\n${heredoc('copie.sh', S2)}\nbash -n copie.sh\n./copie.sh "/srv/partage/photos stade"\nls /srv/sauvegardes\nls -l /srv/sauvegardes/photos*` } }),
// ======================================================================= 3
lab({ id: 'btsscript-3', n: 3, t0: day(17, 7), title: 'La billetterie n\'imprime plus', level: 'Intermédiaire', mins: 25, tag: 'Conditions et codes de retour', ticket: T3,
  routers: { [LX]: {} }, consoles: ['dm', 'ed'], firstWindow: 'c:dm', prep(L, H) { H.dir(L, SC); }, after(L, H) { H.at(L, L.t0 - 52 * 6e4, () => H.stop(L, 'cups')); },
  brief: `<p>Lis la demande de Nadia et le suivi de Hugo dans l'onglet <b>Demande</b>.</p><p>Deux choses à faire, dans cet ordre :</p><ol class="must"><li><b>Rétablir</b> l'impression : le service <code>cups</code> est arrêté.</li><li><b>Écrire le contrôle</b> que Hugo réclame : <code>~/scripts/verif.sh</code>, qui reçoit le nom d'un service.</li></ol><p>Le contrôle répond par une phrase <b>et</b> par un code de retour :</p><ul><li>le service tourne : <code>OK : cups tourne</code>, code <b>0</b> ;</li><li>il est arrêté : <code>ALERTE : cups est arrêté</code>, code <b>1</b> ;</li><li>on a oublié le nom : un rappel d'usage, code <b>2</b>.</li></ul>${pw}${tools([['systemctl is-active --quiet nom', 'code 0 si le service tourne'], ['$#', 'le nombre d\'arguments'], ['echo $?', 'lire le dernier code de retour']])}`,
  objectives: [
    { t: 'Le service d\'impression cups tourne de nouveau', c: L => A.active(L, 'cups') === 'active' },
    { t: 'verif.sh peut être exécuté et passe la relecture', c: L => x(L, SC + '/verif.sh') && A.trial(L, 'bash -n scripts/verif.sh').code === 0 },
    { t: 'Service en marche : il répond OK et rend le code 0', c: L => { if (!read(L, SC + '/verif.sh')) return false; const r = A.trial(L, `bash ${SC}/verif.sh ssh`); return r.code === 0 && /OK/.test(r.out) && /ssh/.test(r.out) && !/ALERTE/.test(r.out); } },
    { t: 'Service arrêté : il répond ALERTE et rend le code 1', c: L => { if (!read(L, SC + '/verif.sh')) return false; const r = A.trial(L, `bash ${SC}/verif.sh cups`, { before: M => { M.H[LX].svc['cups.service'].active = 'inactive'; } }); return r.code === 1 && /ALERTE/.test(r.out) && /cups/.test(r.out); } },
    { t: 'Sans argument : il rappelle son usage et rend le code 2', c: L => { if (!read(L, SC + '/verif.sh')) return false; const r = A.trial(L, `bash ${SC}/verif.sh`); return r.code === 2 && /usage/i.test(r.out); } },
    { t: 'Tu l\'as lancé sur cups après la réparation', c: L => A.runs(L, r => r.p === SC + '/verif.sh' && r.a[0] === 'cups' && r.c === 0).length > 0 },
  ],
  hints: ['Répare d\'abord : <code>sudo systemctl start cups</code>, puis <code>systemctl status cups</code>. Nadia attend, le script peut suivre.', 'Une commande peut servir de condition : <code>if systemctl is-active --quiet "$1"; then</code>. Le if regarde son code de retour.', 'Traite d\'abord le cas « pas d\'argument » : <code>if [ $# -ne 1 ]; then</code>, un echo, <code>exit 2</code>, <code>fi</code>. <code>exit</code> arrête le script et fixe le code.', 'Le cœur du script : <code>if systemctl is-active --quiet "$1"; then echo "OK : $1 tourne"; exit 0; else echo "ALERTE : $1 est arrêté"; exit 1; fi</code>. Le <code>--quiet</code> empêche la commande d\'écrire : seul son code compte. Teste ensuite <code>./verif.sh cups; echo $?</code>.'],
  solutionSteps: ['Dans le terminal : <code>sudo systemctl start cups</code>.', 'Dans l\'éditeur, crée <code>~/scripts/verif.sh</code> avec les deux conditions, puis rends-le exécutable.', 'Exécute-le trois fois : avec <code>cups</code>, avec <code>ssh</code>, et sans argument. Lis le code affiché.'],
  solution: { [LX]: `systemctl status cups\nsudo systemctl start cups\n${PWD}\nsystemctl is-active cups\ncd scripts\n${heredoc('verif.sh', S3)}\nchmod u+x verif.sh\nbash -n verif.sh\n./verif.sh cups\necho $?\n./verif.sh\necho $?` } }),
// ======================================================================= 4
lab({ id: 'btsscript-4', n: 4, t0: day(18), title: 'Douze comptes avant lundi', level: 'Intermédiaire', mins: 30, tag: 'Boucle et fichier CSV', ticket: T4,
  routers: { [LX]: {} }, consoles: ['dm', 'ed'], firstWindow: 'c:dm', prep(L, H) { H.dir(L, SC); }, after(L, H) { H.run(L, 'root', 'useradd -m -s /bin/bash -c "Lina Morel" -e 2027-10-01 lmorel'); },
  brief: `<p>La liste des RH est dans <code>/srv/rh/saisonniers.csv</code>. Elle vient d'un tableur sous Windows.</p><p>Écris <code>~/scripts/comptes.sh</code>. Pour chaque personne de la liste, il doit :</p><ul><li>créer son compte, avec un dossier personnel, le nom complet et le groupe <code>saison</code> ;</li><li>fixer la fin d'accès à la date de la colonne <code>fin</code> ;</li><li>si le compte existe déjà, le garder tel quel et l'ajouter seulement au groupe.</li></ul><p>On doit pouvoir le relancer sans erreur : les RH enverront sûrement une seconde liste.</p><p>Cette liste contient des données personnelles : ne la copie pas dans ton dossier, lis-la où elle est.</p>${pw}${tools([['tail -n +2', 'sauter la ligne de titres'], ["tr -d '\\r'", 'retirer les fins de ligne Windows'], ["while IFS=';' read -r a b c; do", 'une ligne, des colonnes'], ['id nom', 'code 0 si le compte existe'], ['useradd -m -G groupe -c "Nom" -e date', 'créer']])}`,
  objectives: [
    { t: 'Le groupe saison existe', c: L => !!A.group(L, 'saison') },
    { t: 'Les douze comptes existent, chacun avec son dossier personnel', c: L => SAIS.every(p => { const u = A.user(L, p.login); return u && A.isDir(L, u.home); }) },
    { t: 'Tous les douze sont dans le groupe saison', c: L => SAIS.every(p => A.user(L, p.login) && A.groups(L, p.login).includes('saison')) },
    { t: 'Leur accès s\'arrête le 1er octobre 2027', c: L => SAIS.every(p => A.user(L, p.login) && A.expires(L, p.login) === FIN / 864e5) },
    { t: 'Aucun compte en trop : ni « login », ni nom mal découpé', c: L => A.user(L, 'abenali') && A.users(L).every(u => ['alternant', 'quentin', 'lea', 'hugo', ...SAIS.map(p => p.login)].includes(u)) },
    { t: 'comptes.sh se relance sans erreur et sans rien changer', c: L => { if (!/read/.test(read(L, SC + '/comptes.sh')) || !A.user(L, 'ycolin')) return false; const r = A.trial(L, `bash ${SC}/comptes.sh`, { user: 'root' }); return r.code === 0 && !/already exists|does not exist|invalid|command not found/.test(r.out) && A.users(r.L).length === A.users(L).length; } },
  ],
  hints: ['Regarde la liste avant d\'écrire : <code>cat -A /srv/rh/saisonniers.csv | head -n 3</code>. Tu y verras le séparateur, la ligne de titres et les <code>^M</code>.', 'Commence par une boucle qui ne fait qu\'afficher : <code>echo "$login | $fin"</code>. Quand les douze lignes sont justes, remplace l\'echo par la vraie commande.', 'Dans la boucle, une condition : <code>if id "$login" > /dev/null 2>&1; then</code> le compte existe, <code>else</code> on le crée. Le groupe se crée une fois, avant la boucle, avec la même question : <code>getent group saison</code> rend le code 0 s\'il existe.', 'La ligne de création : <code>useradd -m -s /bin/bash -G saison -c "$prenom $nom" -e "$fin" "$login"</code>. -m crée le dossier, -G donne le groupe, -c le nom complet, -e la date de fin. Lance le script avec <code>sudo ./comptes.sh</code>.'],
  solutionSteps: ['Ouvre <code>/srv/rh/saisonniers.csv</code> dans l\'éditeur, en vue tableau : note le séparateur et les fins de ligne.', 'Crée <code>~/scripts/comptes.sh</code>. L\'extrait « Lire un CSV » donne la boucle.', 'Essaie-le en pas à pas : il tourne sur une copie. Puis exécute-le avec sudo, deux fois.'],
  solution: { [LX]: `cat -A /srv/rh/saisonniers.csv | head -n 3\ncd scripts\n${heredoc('comptes.sh', S4)}\nchmod u+x comptes.sh\nbash -n comptes.sh\nsudo ./comptes.sh\n${PWD}\nsudo ./comptes.sh\ngetent group saison\nid zlefevre\nsudo chage -l abenali` } }),
// ======================================================================= 5
lab({ id: 'btsscript-5', n: 5, t0: day(18, 13), title: 'Le ménage de nuit', level: 'Intermédiaire', mins: 35, tag: 'Essai à blanc, journal, cron', ticket: T5,
  routers: { [LX]: {} }, consoles: ['dm', 'ed'], firstWindow: 'c:dm', prep(L, H) { H.dir(L, SC); depot(L, H); },
  brief: `<p>Quentin attend un script <code>~/scripts/menage.sh</code> qui tourne seul, chaque nuit. Voici ce qu'il a validé :</p><ul><li>sans option, il supprime les <code>.tmp</code> de <code>/srv/depot</code> vieux de plus de <b>7 jours</b>, et rien d'autre ;</li><li>avec <code>-n</code>, il affiche ce qu'il supprimerait, sans rien toucher ;</li><li>à chaque vrai passage, il écrit au moins une ligne datée dans <code>~/journaux/menage.log</code> ;</li><li>il passe tous les jours à <b>2 h 30</b>.</li></ul><p>Essaie à blanc avant de planifier. Puis laisse passer une nuit, avec <code>sleep 1d</code> ou l'horloge de l'éditeur, et vérifie au matin. Termine par le compte rendu, dans l'onglet Demande.</p>`,
  objectives: [
    { t: 'Avec -n, il montre les vieux .tmp et ne supprime rien', c: L => { if (!/find/.test(read(L, SC + '/menage.sh'))) return false; const r = A.trial(L, `bash ${SC}/menage.sh -n`, { before: M => { fake(M, 'vieux.tmp', 12); fake(M, 'neuf.tmp', 2); } }); return r.code === 0 && /vieux\.tmp/.test(r.out) && !/neuf\.tmp|planning/.test(r.out) && A.exists(r.L, '/srv/depot/vieux.tmp'); } },
    { t: 'Tu as fait un essai à blanc sur le vrai dépôt', c: L => A.runs(L, r => r.p === SC + '/menage.sh' && r.a[0] === '-n' && r.c === 0 && /\.tmp/.test(r.o)).length > 0 },
    { t: 'Sans option, il supprime les .tmp de plus de 7 jours, et eux seuls', c: L => { if (!/find/.test(read(L, SC + '/menage.sh'))) return false; const M = A.trial(L, `bash ${SC}/menage.sh`, { before: M => { fake(M, 'vieux.tmp', 12); fake(M, 'neuf.tmp', 2); fake(M, 'vieux.txt', 30); } }).L; return !A.exists(M, '/srv/depot/vieux.tmp') && A.exists(M, '/srv/depot/neuf.tmp') && A.exists(M, '/srv/depot/vieux.txt'); } },
    { t: 'Chaque vrai passage laisse une ligne datée dans menage.log', c: L => { if (!/find/.test(read(L, SC + '/menage.sh'))) return false; const p = HOME + '/journaux/menage.log', M = A.trial(L, `bash ${SC}/menage.sh`).L, a = read(L, p).length, b = read(M, p); return b.length > a && b.slice(a).includes(iso(L)); } },
    { t: 'Une ligne cron le lance tous les jours à 2 h 30, avec un chemin complet', c: L => A.jobs(L).some(j => daily(j, 2, 30) && j.cmd.includes(SC + '/menage.sh') && !/menage\.sh\s+-n/.test(j.cmd)) },
    { t: 'La nuit est passée : cron l\'a exécuté, le dépôt est propre, le reste est là', c: L => A.cron(L).some(c => /menage\.sh/.test(c.cmd) && c.c === 0) && OLD.every(f => !A.exists(L, '/srv/depot/' + f)) && KEEP.every(f => A.exists(L, '/srv/depot/' + f)) },
    cr(T5),
  ],
  hints: ['Écris d\'abord la commande qui trouve les bons fichiers, à la main : <code>find /srv/depot -name \'*.tmp\' -mtime +7</code>. Trois noms doivent sortir.', 'Deux chemins dans le script : si le premier argument vaut <code>-n</code>, on affiche et on sort avec <code>exit 0</code>. Sinon, on supprime et on note. <code>find … -delete</code> supprime ce qu\'il trouve.', 'La ligne du journal : <code>echo "$(date \'+%F %T\') Ménage terminé" >> /home/alternant/journaux/menage.log</code>. Le dossier <code>journaux</code> doit exister : <code>mkdir -p</code> le crée sans se plaindre.', 'La ligne cron : <code>30 2 * * * /home/alternant/scripts/menage.sh</code>. Minute 30, heure 2, puis trois étoiles : tous les jours. <code>crontab -e</code> ouvre la table, <code>crontab -l</code> la relit. N\'oublie pas <code>chmod u+x</code> : cron lance le fichier directement.'],
  solutionSteps: ['Écris <code>menage.sh</code> dans l\'éditeur, rends-le exécutable, lance-le avec l\'argument <code>-n</code>.', 'Menu Édition, « Ajouter une ligne cron… » : 30 2 * * *, puis enregistre la table.', 'Clique l\'horloge en bas : « Aller à demain, 8 h ». Lis <code>~/journaux/menage.log</code>.', 'Onglet Demande : écris et enregistre le compte rendu.'],
  solution: { [LX]: `find /srv/depot -name '*.tmp' -mtime +7\ncd scripts\n${heredoc('menage.sh', S5)}\nchmod u+x menage.sh\nbash -n menage.sh\n./menage.sh -n\nls /srv/depot\ncrontab -e\n30 2 * * * ${SC}/menage.sh\n\ncrontab -l\nsleep 1d\ncat ~/journaux/menage.log\nls /srv/depot\njournalctl -t CRON -n 3\nmkdir -p ~/comptes-rendus\n${heredoc('~/comptes-rendus/T-2118.txt', 'J\'ai écrit menage.sh, qui supprime les fichiers .tmp de plus de 7 jours dans /srv/depot.\nIl passe tous les jours à 2 h 30.\nJ\'ai fait un essai à blanc avec -n, puis vérifié au matin : trois fichiers supprimés, les plannings sont intacts.\nSon journal est dans /home/alternant/journaux/menage.log.')}` } }),
// ======================================================================= 6
lab({ id: 'btsscript-6', n: 6, t0: day(19), title: 'Les mêmes, dans l\'annuaire', level: 'Avancé', mins: 40, tag: 'PowerShell et annuaire', ticket: T6,
  routers: { [WN]: {} }, consoles: ['dm', 'ed', 'ad'], firstWindow: 'c:dm',
  brief: `<p>Même liste, autre monde : l'annuaire <b>aurora.local</b>, depuis <b>ADM-ALT01</b>. Écris <code>C:\\Scripts\\Nouveaux-Comptes.ps1</code>, qui lit <code>C:\\RH\\saisonniers.csv</code>.</p><p>Pour chaque personne qui n'a pas encore de compte :</p><ul><li>un compte actif dans l'unité <code>OU=Saisonniers,OU=Aurora,DC=aurora,DC=local</code> ;</li><li>fin d'accès à la date de la liste, mot de passe à changer à la première connexion ;</li><li>membre de <code>GG_Saisonniers</code> et du groupe de son équipe : <code>GG_Boutique</code>, <code>GG_Billetterie</code> ou <code>GG_Stade</code> ;</li><li>une ligne datée dans <code>C:\\Journaux\\comptes.log</code>.</li></ul><p>Le script accepte <code>-Essai</code> : dans ce cas, il annonce et ne crée rien. Il demande le mot de passe provisoire au clavier. Utilise <code>${NEW}</code>.</p><p>Vérifie dans l'onglet <b>Annuaire</b>.</p>`,
  objectives: [
    { t: 'Un essai à blanc a annoncé les créations sans rien créer', c: L => { const e = A.wev(L, 'whatif', z => z.cmd === 'New'), r = A.wruns(L, 'C:\\Scripts\\Nouveaux-Comptes.ps1'); return e.length > 0 && r.length > 0; } },
    { t: 'Les douze saisonniers ont un compte dans l\'unité Saisonniers, et personne d\'autre', c: L => { const s = A.sais(L); return s.length === 12 && SAIS.every(p => s.some(u => u.sam === p.login)); } },
    { t: 'Les nouveaux comptes sont actifs, avec un mot de passe à changer', c: L => SAIS.slice(1).every(p => { const u = A.adUser(L, p.login); return u && u.enabled && u.mustChange; }) },
    { t: 'Leur accès s\'arrête à la date de la liste', c: L => SAIS.every(p => { const u = A.adUser(L, p.login); return u && u.accountExpirationDate === FIN; }) },
    { t: 'Chacun est dans GG_Saisonniers et dans le groupe de son équipe', c: L => SAIS.every(p => A.inGroup(L, 'GG_Saisonniers', p.login) && A.inGroup(L, 'GG_' + p.equipe, p.login)) },
    { t: 'Le script se relance sans erreur et sans doublon', c: L => { if (A.sais(L).length < 12 || !A.wfile(L, 'C:\\Scripts\\Nouveaux-Comptes.ps1')) return false; const r = A.wtrial(L, 'C:\\Scripts\\Nouveaux-Comptes.ps1', { given: [NEW, NEW] }); return r.code === 0 && !r.errs && !/ERREUR/.test(r.out) && A.sais(r.L).length === 12; } },
    { t: 'Un journal daté cite les créations, et aucun mot de passe n\'est écrit nulle part', c: L => { const j = A.wfile(L, 'C:\\Journaux\\comptes.log') || '', s = A.wfile(L, 'C:\\Scripts\\Nouveaux-Comptes.ps1') || ''; return SAIS.slice(1).every(p => j.includes(p.login)) && /2027-03-19/.test(j) && !(j + s).includes(NEW) && !/ConvertTo-SecureString/i.test(s); } },
  ],
  hints: ['Avance par étapes. D\'abord, seulement la lecture : <code>Import-Csv -Path C:\\RH\\saisonniers.csv -Delimiter \';\'</code>, une boucle, un <code>Write-Host $p.login</code>. Le reste vient ensuite.', 'Lina a déjà un compte. Cherche avant de créer : <code>$deja = Get-ADUser -Filter "SamAccountName -eq \'$($p.login)\'"</code>. Si <code>$deja</code> n\'est pas vide, <code>continue</code> passe à la personne suivante.', 'Pour l\'essai : <code>param([switch]$Essai)</code> en tête, puis <code>-WhatIf:$Essai</code> sur New-ADUser. Le groupe et le journal vont dans <code>if (-not $Essai) { … }</code>, car le compte n\'existe pas encore pendant l\'essai.', 'La création complète : <code>New-ADUser -Name "$($p.prenom) $($p.nom)" -SamAccountName $p.login -Path $ou -AccountPassword $motDePasse -ChangePasswordAtLogon $true -AccountExpirationDate ([datetime]$p.fin) -Enabled $true -WhatIf:$Essai</code>. Puis deux <code>Add-ADGroupMember -Identity groupe -Members $p.login</code>, dont un avec <code>"GG_$($p.equipe)"</code>. Le mot de passe vient de <code>Read-Host \'Mot de passe provisoire\' -AsSecureString</code>.'],
  solutionSteps: ['Dans l\'éditeur, crée <code>C:\\Scripts\\Nouveaux-Comptes.ps1</code> à partir des extraits « Paramètre d\'essai » et « Lire un CSV ».', 'Exécute avec l\'argument <code>-Essai</code>, et compte les lignes « What if ».', 'Exécute sans argument, puis ouvre l\'onglet Annuaire, unité Saisonniers.'],
  solution: { [WN]: `Import-Csv -Path C:\\RH\\saisonniers.csv -Delimiter ';' | Select-Object -First 2\n${here('C:\\Scripts\\Nouveaux-Comptes.ps1', S6)}\n.\\Nouveaux-Comptes.ps1 -Essai\n${NEW}\n.\\Nouveaux-Comptes.ps1\n${NEW}\nGet-ADUser -Filter * -SearchBase 'OU=Saisonniers,OU=Aurora,DC=aurora,DC=local' | Measure-Object\nGet-ADGroupMember -Identity GG_Saisonniers | Select-Object Name\nGet-Content -Path C:\\Journaux\\comptes.log -Tail 3` } }),
// ======================================================================= 7
lab({ id: 'btsscript-7', n: 7, t0: day(25), title: 'Les comptes qui auraient dû s\'éteindre', level: 'Avancé', mins: 40, tag: 'Tâche planifiée Windows', ticket: T7,
  routers: { [WN]: {}, [LX]: {} }, consoles: ['dm', 'ed', 'tp', 'ad'], firstWindow: 'c:dm', win: winter,
  brief: `<p>Karim s'inquiète, avec raison. Lis sa demande, puis regarde l'unité <b>Saisonniers</b> dans l'annuaire.</p><p>Écris <code>C:\\Scripts\\Fin-Contrats.ps1</code> :</p><ul><li>il trouve, dans cette unité, les comptes <b>expirés</b> et encore <b>actifs</b> ;</li><li>il les désactive. Il ne supprime rien : leurs fichiers doivent rester accessibles ;</li><li>avec <code>-Essai</code>, il annonce seulement ;</li><li>il écrit une ligne datée par compte dans <code>C:\\Journaux\\fin-contrats.log</code>.</li></ul><p>Puis planifie-le tous les jours à <b>6 h 30</b>, et prouve qu'il tourne sans toi : laisse passer une nuit. Rends compte à Karim dans l'onglet Demande.</p>${tools([['Search-ADAccount -AccountExpired', 'les comptes dont la date est passée'], ['Disable-ADAccount', 'désactiver sans supprimer'], ['Register-ScheduledTask', 'enregistrer la tâche'], ['Start-Sleep -Duration (New-TimeSpan -Days 1)', 'laisser passer un jour']])}`,
  objectives: [
    { t: 'Un essai à blanc a annoncé les désactivations sans les faire', c: L => A.wev(L, 'whatif', e => e.cmd === 'Set').length > 0 && A.wruns(L, 'C:\\Scripts\\Fin-Contrats.ps1').length > 0 },
    { t: 'Les trois comptes expirés sont désactivés, et toujours dans l\'annuaire', c: L => HIVER.every(h => { const u = A.adUser(L, h[1]); return u && !u.enabled; }) },
    { t: 'Les saisonniers en contrat gardent leur accès', c: L => OUVERTS.every(s => { const u = A.adUser(L, s); return u && u.enabled; }) && A.wruns(L, 'C:\\Scripts\\Fin-Contrats.ps1').length > 0 },
    { t: 'Le journal cite les trois comptes, avec la date', c: L => { const j = A.wfile(L, 'C:\\Journaux\\fin-contrats.log') || ''; return HIVER.slice(0, 3).every(h => j.includes(h[1])) && /2027-03-2\d|2\d\/03\/2027/.test(j); } },
    { t: 'Une tâche lance le script tous les jours à 6 h 30, avec PowerShell 7 et un chemin complet', c: L => A.tasks(L).some(t => t.State !== 'Disabled' && t.Trigger.Frequency === 'Daily' && t.Trigger.At === '06:30' && /pwsh/i.test(t.Execute) && /-File\s+"?C:\\Scripts\\Fin-Contrats\.ps1/i.test(t.Arguments) && !/-Essai/i.test(t.Arguments)) },
    { t: 'La tâche tourne même sans session ouverte, avec un compte qui a les droits', c: L => A.tasks(L).some(t => /Fin-Contrats/i.test(t.Arguments) && !/Interactive/i.test(t.Principal.LogonType) && !/SYSTEM|SERVICE/i.test(t.Principal.UserId)) },
    { t: 'Elle est passée à l\'heure prévue, avec le résultat 0', c: L => A.tasks(L).some(t => /Fin-Contrats/i.test(t.Arguments) && (t.hist || []).some(h => h.by === 'heure' && h.code === 0)) },
    cr(T7),
  ],
  hints: ['Cherche d\'abord à la main : <code>Search-ADAccount -AccountExpired -UsersOnly -SearchBase \'OU=Saisonniers,OU=Aurora,DC=aurora,DC=local\'</code>. Quatre comptes sortent, dont un déjà désactivé : <code>Where-Object { $_.Enabled }</code> l\'écarte.', 'Le script tient en une boucle : <code>Disable-ADAccount -Identity $c.SamAccountName -WhatIf:$Essai</code>, puis le journal si ce n\'est pas un essai.', 'Une tâche, c\'est trois réponses : quoi (<code>New-ScheduledTaskAction</code>), quand (<code>New-ScheduledTaskTrigger</code>), avec quel compte (<code>New-ScheduledTaskPrincipal</code>). Sans la troisième, elle attend que tu ouvres une session.', 'Les quatre lignes : <code>$quoi = New-ScheduledTaskAction -Execute \'pwsh.exe\' -Argument \'-NoProfile -File C:\\Scripts\\Fin-Contrats.ps1\'</code>, <code>$quand = New-ScheduledTaskTrigger -Daily -At \'06:30\'</code>, <code>$qui = New-ScheduledTaskPrincipal -UserId \'AURORA\\gmsa-scripts$\' -LogonType Password</code>, puis <code>Register-ScheduledTask -TaskName \'Fin de contrats\' -Action $quoi -Trigger $quand -Principal $qui</code>.'],
  solutionSteps: ['Écris <code>Fin-Contrats.ps1</code>, essaie-le avec <code>-Essai</code>, puis pour de vrai.', 'Planificateur de tâches : « Créer une tâche… ». Général : compte <code>gmsa-scripts$</code>, même sans session. Déclencheurs : tous les jours, 06:30. Actions : <code>pwsh.exe</code>, argument <code>-NoProfile -File C:\\Scripts\\Fin-Contrats.ps1</code>.', 'Horloge, « Demain, 8 h », puis onglet Historique de la tâche.', 'Onglet Demande : compte rendu pour Karim.'],
  solOrder: [WN, LX],
  solution: { [WN]: `Search-ADAccount -AccountExpired -UsersOnly -SearchBase 'OU=Saisonniers,OU=Aurora,DC=aurora,DC=local' | Select-Object SamAccountName, Enabled\n${here('C:\\Scripts\\Fin-Contrats.ps1', S7)}\n.\\Fin-Contrats.ps1 -Essai\n.\\Fin-Contrats.ps1\nGet-Content -Path C:\\Journaux\\fin-contrats.log\n$quoi = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument '-NoProfile -File C:\\Scripts\\Fin-Contrats.ps1'\n$quand = New-ScheduledTaskTrigger -Daily -At '06:30'\n$qui = New-ScheduledTaskPrincipal -UserId 'AURORA\\gmsa-scripts$' -LogonType Password\nRegister-ScheduledTask -TaskName 'Fin de contrats' -Action $quoi -Trigger $quand -Principal $qui -Description 'Désactive les saisonniers expirés'\nStart-Sleep -Duration (New-TimeSpan -Days 1)\nGet-ScheduledTaskInfo -TaskName 'Fin de contrats'`,
    [LX]: `mkdir -p ~/comptes-rendus\n${heredoc('~/comptes-rendus/T-2130.txt', 'Trois comptes d\'hiver étaient encore actifs : je les ai désactivés, sans les supprimer.\nLe script Fin-Contrats.ps1 fait maintenant ce contrôle tous les matins à 6 h 30.\nJ\'ai vérifié le lendemain : la tâche est passée seule, avec le résultat 0.\nChaque désactivation est notée dans un journal, sur ADM-ALT01.')}` } }),
// ======================================================================= 8
lab({ id: 'btsscript-8', n: 8, t0: day(26, 13), title: 'La relève de Bruno', level: 'Avancé', mins: 50, tag: 'Mission de synthèse', ticket: T8,
  routers: { [LX]: {}, [WN]: {} }, consoles: ['dm', 'ed', 'tp', 'ad'], firstWindow: 'c:dm',
  prep(L, H) { H.write(L, SC + '/sauve-photos.sh', B8, 0o644); H.tab(L, 'alternant', '# Sauvegarde des photos (Bruno)\n0 2 * * * ./sauve-photos.sh\n'); },
  win(L, H) { H.write(L, 'C:\\Scripts\\Nouveaux-Comptes.ps1', S6 + '\n'); H.write(L, 'C:\\RH\\retardataires.csv', SH.csv(LATE).replace(/;/g, ',')); SAIS.slice(1).forEach(p => H.user(L, { name: `${p.prenom} ${p.nom}`, sam: p.login, accountExpirationDate: FIN, groups: ['GG_Saisonniers', 'GG_' + p.equipe] })); H.write(L, 'C:\\Users\\adm-alt01\\Downloads\\Retardataires.ps1', '# vite fait - Bruno\n$mdp = ConvertTo-SecureString \'Ete2027!Ete2027!\' -AsPlainText -Force\nipcsv C:\\RH\\retardataires.csv | % { New-ADUser -Name $_.nom -SamAccountName $_.login -AccountPassword $mdp -Enabled $true }\n', { web: 1 }); },
  brief: `<p>Bruno est parti, l'ouverture est demain, et tu es seul. Lis la demande de Karim et la note de Léa.</p><p><b>Sur srv-outils</b>, la sauvegarde des photos :</p><ul><li><code>~/scripts/sauve-photos.sh</code> doit copier les photos de « photos stade » dans <code>/srv/sauvegardes/photos-</code> suivi de la date ;</li><li>chaque passage laisse une ligne datée dans <code>~/journaux/photos.log</code> ;</li><li>il tourne chaque nuit à 2 h. Vérifie-le après une nuit.</li></ul><p><b>Dans l'annuaire</b>, les trois retardataires de <code>C:\\RH\\retardataires.csv</code> :</p><ul><li>ton script <code>C:\\Scripts\\Nouveaux-Comptes.ps1</code> est là. Il accepte <code>-Chemin</code> et <code>-Essai</code> ;</li><li>regarde le fichier avant de t'en servir ;</li><li>lis ce que Bruno a envoyé, dans <code>C:\\Users\\adm-alt01\\Downloads</code>, puis décide de son sort.</li></ul><p>Termine par le compte rendu. Mot de passe provisoire : <code>${NEW}</code>.</p>`,
  objectives: [
    { t: 'sauve-photos.sh passe la relecture et peut être exécuté', c: L => x(L, SC + '/sauve-photos.sh') && A.trial(L, `bash -n ${SC}/sauve-photos.sh`).code === 0 },
    { t: 'Il copie les trois photos, même avec l\'espace dans le nom du dossier', c: L => { const r = A.trial(L, `bash ${SC}/sauve-photos.sh`, { before: M => { M.now += 40 * 864e5; } }); return r.code === 0 && A.ls(r.L, '/srv/sauvegardes/photos-' + iso(r.L)).length === 3; } },
    { t: 'Chaque passage laisse une ligne datée dans photos.log', c: L => { const p = HOME + '/journaux/photos.log', M = A.trial(L, `bash ${SC}/sauve-photos.sh`).L, a = read(L, p).length, b = read(M, p); return b.length > a && b.slice(a).includes(iso(L)); } },
    { t: 'Cron l\'a lancé à 2 h, avec succès', c: L => A.jobs(L).some(j => daily(j, 2, 0) && j.cmd.includes(SC + '/sauve-photos.sh')) && A.cron(L).some(c => c.cmd.includes(SC + '/sauve-photos.sh') && c.c === 0) },
    { t: 'Les trois retardataires sont dans l\'unité Saisonniers, actifs, avec leur date de fin et leurs groupes', c: L => LATE.every(p => { const u = A.adUser(L, p.login); return u && u.enabled && u.mustChange && u.dn.endsWith(PW.OU_SAIS) && u.accountExpirationDate === FIN && A.inGroup(L, 'GG_Saisonniers', p.login) && A.inGroup(L, 'GG_' + p.equipe, p.login); }) },
    { t: 'Aucun compte mal formé ou en trop dans l\'unité', c: L => A.sais(L).length === 15 },
    { t: 'Le mot de passe écrit en clair par Bruno n\'est plus sur le poste', c: L => !Object.values(L.hosts[WN].fs).some(n => /Ete2027!/.test(n.c || '')) },
    cr(T8),
  ],
  hints: ['Pour la sauvegarde, laisse parler les outils : <code>bash -n scripts/sauve-photos.sh</code> donne une ligne. Corrige, relance, lis l\'erreur suivante. Il y a plus d\'un défaut.', 'Le script a un <code>if</code> sans <code>then</code>, puis un chemin à espace sans guillemets : <code>cp "$source"/*.jpg "$cible"</code>, l\'étoile restant dehors. Dans la table cron, <code>./sauve-photos.sh</code> part du dossier personnel, où le script n\'est pas. Et le fichier n\'est pas exécutable.', 'Le fichier des retardataires est séparé par des virgules, ton script attend des points-virgules. Une solution simple : <code>(Get-Content C:\\RH\\retardataires.csv) -replace \',\', \';\' | Set-Content C:\\RH\\retardataires.csv</code>, ou une copie corrigée dans l\'éditeur.', 'Les commandes de la fin : <code>crontab -e</code> avec <code>0 2 * * * /home/alternant/scripts/sauve-photos.sh</code> (chemin complet), puis <code>.\\Nouveaux-Comptes.ps1 -Chemin C:\\RH\\retardataires.csv -Essai</code>, la même sans <code>-Essai</code>, et <code>Remove-Item C:\\Users\\adm-alt01\\Downloads\\Retardataires.ps1</code> : ce script crée des comptes mal rangés et contient un mot de passe.'],
  solutionSteps: ['Ouvre <code>sauve-photos.sh</code> : le panneau Problèmes montre les défauts. Corrige, ajoute le journal, rends-le exécutable.', 'Ouvre « crontab de alternant » : mets le chemin complet, enregistre.', 'Ouvre <code>retardataires.csv</code>, remplace les virgules par des points-virgules (Ctrl F), enregistre.', 'Exécute <code>Nouveaux-Comptes.ps1</code> avec <code>-Chemin C:\\RH\\retardataires.csv -Essai</code>, puis sans <code>-Essai</code>.', 'Lis puis supprime le script de Bruno. Avance l\'horloge à demain, vérifie le journal, rends compte.'],
  solOrder: [LX, WN],
  solution: { [LX]: `cd scripts\nbash -n sauve-photos.sh\n${heredoc('sauve-photos.sh', S8)}\nchmod u+x sauve-photos.sh\nbash -n sauve-photos.sh\n./sauve-photos.sh\nls /srv/sauvegardes\necho '0 2 * * * ${SC}/sauve-photos.sh' > ~/table.txt\ncrontab ~/table.txt\ncrontab -l\nsleep 1d\ncat ~/journaux/photos.log\nmkdir -p ~/comptes-rendus\n${heredoc('~/comptes-rendus/T-2137.txt', 'La sauvegarde ne partait plus pour deux raisons : un then manquait dans sauve-photos.sh, et cron cherchait le script au mauvais chemin.\nJ\'ai corrigé le script, mis des guillemets autour du dossier qui contient une espace, et ajouté un journal.\nJ\'ai vérifié après une nuit : la copie de 2 h est là, avec les trois photos.\nLes trois retardataires ont leur compte. J\'ai supprimé le script reçu par messagerie : il contenait un mot de passe en clair.')}`,
    [WN]: `Get-Content -Path C:\\RH\\retardataires.csv\n(Get-Content C:\\RH\\retardataires.csv) -replace ',', ';' | Set-Content -Path C:\\RH\\retardataires.csv\n.\\Nouveaux-Comptes.ps1 -Chemin C:\\RH\\retardataires.csv -Essai\n${NEW}\n.\\Nouveaux-Comptes.ps1 -Chemin C:\\RH\\retardataires.csv\n${NEW}\nGet-ADUser -Identity mjacob -Properties AccountExpirationDate\nGet-Content C:\\Users\\adm-alt01\\Downloads\\Retardataires.ps1\nRemove-Item -Path C:\\Users\\adm-alt01\\Downloads\\Retardataires.ps1` } }),
];
Object.assign(X, { texts: { S1, S2, S3, S4, S5, S6, S7, S8, B8 } });
})(typeof window !== 'undefined' ? window : globalThis);
