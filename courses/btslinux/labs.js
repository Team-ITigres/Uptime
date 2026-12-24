/* Uptime · Linux : premières commandes (BTS SIO SISR) — les 8 missions. Objectifs vérifiés sur l'état simulé, jamais sur la frappe. */
(function (G) {
'use strict';
const X = G.BLX, A = X.api, Hp = X.helpers;
const HOME = '/home/alternant', T = HOME + '/tickets', PWL = 'Velo-Bleu-42', PWS = 'Phare-Vert-77';
const txt = (L, n, p) => (A.file(L, n, p) || '').trim();
const isDir = (L, n, p) => { const x = A.node(L, n, p); return !!x && x.t === 'd'; };
const at = (L, p) => A.exists(L, 'labo', p);
const day = d => Date.UTC(2026, 10, d + 2, 8, 47, 12); // 9 h 47 à Paris
// rappel des commandes déjà vues, pour les missions où l'on enchaîne beaucoup de gestes
const tools = L2 => `<p><b>Ta boîte à outils</b></p><ul>${L2.map(([c, d]) => `<li><code>${c}</code> : ${d}</li>`).join('')}</ul>`;
const reset = '<p class="blx-safe"><b>Tu ne peux rien casser.</b> Le bouton « Réinitialiser », en haut, remet la machine à neuf autant de fois que tu veux.</p>';
const pwNote = (s, h) => `<p>Mot de passe de ton compte <code>alternant</code> sur <b>${h}</b> : <code>${s}</code>. Rien ne s'affiche quand tu le tapes : c'est normal.</p>`;
// contenu attendu pour la mission 3, calculé sur le vrai journal
const LOG = X.PRINTLOG.trim().split('\n'), KO = LOG.filter(l => l.includes('ERREUR'));
const norm = s => s.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
const ticket = (n, who, msg, etat) => `Ticket ${n}\nDemandé par : ${who}\nSujet : ${msg}\nÉtat : ${etat}\n`;

G.LABS = [
// ======================================================================= 1
{ id: 'btslinux-1', n: 1, t0: day(1), title: 'La visite du labo', level: 'Fondation', mins: 12, tag: 'Se repérer',
  routers: { labo: {} },
  brief: `<p>Quentin t'a ouvert un compte sur <b>labo</b>, une machine d'essai. Il a laissé deux messages pour toi : un visible, un caché.</p>
  ${reset}
  <p>Suis ces étapes. Après chaque ligne, appuie sur <kbd>Entrée</kbd> et lis ce qui s'affiche.</p>
  <ol class="must"><li><code>pwd</code> : où es-tu ?</li><li><code>cd /srv/support</code> puis <code>ls</code> : que contient ce dossier ?</li><li><code>cd accueil</code> puis <code>ls</code> : le premier message est là.</li><li><code>cat bienvenue.txt</code> : lis-le.</li><li>Trouve et lis le message caché. <code>ls -a</code> montre tout.</li><li><code>cd</code> tout seul : retour chez toi.</li></ol>`,
  objectives: [
    { t: 'Aller dans le dossier /srv/support', c: L => A.visited(L, 'labo', '/srv/support') || A.visited(L, 'labo', '/srv/support/accueil') },
    { t: 'Lire le message bienvenue.txt', c: L => A.read(L, 'labo', '/srv/support/accueil/bienvenue.txt') },
    { t: 'Afficher tous les fichiers du dossier accueil, cachés compris', c: L => A.listed(L, 'labo', '/srv/support/accueil', 'a') },
    { t: 'Lire le message caché', c: L => A.read(L, 'labo', '/srv/support/accueil/.consigne.txt') },
    { t: 'Finir dans ton dossier personnel, après la lecture', c: L => A.read(L, 'labo', '/srv/support/accueil/.consigne.txt') && A.here(L) === 'labo:' + HOME },
  ],
  hints: ['Regarde l\'invite, à gauche de ce que tu tapes : elle affiche le dossier où tu es. Elle change à chaque <code>cd</code>.', 'Si un nom ne marche pas, tape <code>ls</code> pour voir l\'orthographe exacte. La touche <kbd>Tab</kbd> termine les noms à ta place.', 'Le message caché commence par un point. Dans <code>/srv/support/accueil</code>, tape <code>ls -a</code> : l\'option <code>-a</code> veut dire <i>all</i>, « tout ».', 'Tape <code>cat .consigne.txt</code>, avec le point au début : <code>cat</code> affiche le contenu du fichier. Puis <code>cd</code> tout seul te ramène dans ton dossier personnel.'],
  solution: { labo: 'pwd\ncd /srv/support\nls\ncd accueil\nls\ncat bienvenue.txt\nls -a\ncat .consigne.txt\ncd\npwd' } },
// ======================================================================= 2
{ id: 'btslinux-2', n: 2, t0: day(3), title: 'Les tickets de la semaine', level: 'Fondation', mins: 15, tag: 'Fichiers',
  routers: { labo: {} },
  prep(L) { const H = L.H.labo, w = (n, c) => Hp.write(H, T + '/' + n, c, 0o644, 1000, 1000); Hp.dir(H, T, 0o755, 1000, 1000);
    w('ticket-101.txt', ticket(101, 'Thomas', 'souris sans fil, pile vide', 'résolu')); w('ticket-102.txt', ticket(102, 'Nadia', 'écran noir, câble débranché', 'résolu')); w('ticket-103.txt', ticket(103, 'Sofiane', 'imprimante de l\'accueil en panne', 'à traiter')); w('tiket-104.txt', ticket(104, 'Léa', 'nouveau casque pour la visio', 'à traiter')); w('brouillon.tmp', 'essai essai 1 2 1 2\n'); },
  brief: `<p>Hugo a déposé les tickets de la semaine en vrac dans ton dossier <code>~/tickets</code>. Un <b>ticket</b> est une fiche : une personne demande de l'aide, on note le problème et son état.</p>
  <p>Range tout :</p>
  <ol class="must"><li>Crée deux dossiers dans <code>~/tickets</code> : <code>resolus</code> et <code>a-traiter</code>.</li><li>Lis chaque ticket. Déplace-le dans le bon dossier selon la ligne « État ».</li><li>Un nom de fichier contient une faute. Corrige-le pour suivre le modèle des autres.</li><li>Garde une copie du ticket 103 dans <code>~/copies</code> : Hugo en a besoin.</li><li>Supprime le fichier <code>brouillon.tmp</code>.</li></ol>
  <p>Les noms de dossiers n'ont ni accent ni espace : c'est l'usage sous Linux.</p>
  ${tools([['mkdir', 'créer un dossier'], ['mv', 'déplacer ou renommer'], ['cp', 'copier'], ['rm', 'supprimer, sans corbeille'], ['cat', 'lire un fichier']])}`,
  objectives: [
    { t: 'Les dossiers resolus et a-traiter existent dans ~/tickets', c: L => isDir(L, 'labo', T + '/resolus') && isDir(L, 'labo', T + '/a-traiter') },
    { t: 'Les tickets 101 et 102 sont dans resolus, et plus ailleurs', c: L => [101, 102].every(n => at(L, `${T}/resolus/ticket-${n}.txt`) && !at(L, `${T}/ticket-${n}.txt`)) },
    { t: 'Le ticket 103 est dans a-traiter', c: L => at(L, T + '/a-traiter/ticket-103.txt') && !at(L, T + '/ticket-103.txt') },
    { t: 'Le ticket 104 porte le bon nom, dans a-traiter', c: L => at(L, T + '/a-traiter/ticket-104.txt') && ![T, T + '/a-traiter', T + '/resolus'].some(d => at(L, d + '/tiket-104.txt')) },
    { t: 'Une copie du ticket 103 est dans ~/copies', c: L => /Ticket 103/.test(txt(L, 'labo', HOME + '/copies/ticket-103.txt')) && at(L, T + '/a-traiter/ticket-103.txt') },
    { t: 'brouillon.tmp est supprimé, les quatre tickets sont toujours là', c: L => { const H = L.H.labo; const n = Object.keys(H.fs).filter(k => k.startsWith(T + '/') && /Ticket 10[1-4]/.test(H.fs[k].c || '')).length; return !Object.keys(H.fs).some(k => k.startsWith(HOME) && k.endsWith('brouillon.tmp')) && n >= 4; } },
  ],
  hints: ['Commence par entrer dans le dossier (<code>cd ~/tickets</code>), puis lis tout d\'un coup : <code>cat *.txt</code>. L\'étoile remplace n\'importe quel texte.', '<code>mkdir</code> crée un dossier. <code>mv</code> déplace un fichier, et change aussi son nom. <code>cp</code> copie. <code>rm</code> supprime.', 'Exemples : <code>mkdir resolus a-traiter</code>, puis <code>mv ticket-101.txt ticket-102.txt resolus</code>. Pour le nom fautif : <code>mv tiket-104.txt a-traiter/ticket-104.txt</code> déplace et renomme en une fois.', 'La copie : <code>mkdir ~/copies</code>, puis <code>cp a-traiter/ticket-103.txt ~/copies</code> (d\'abord ce que tu copies, puis où). Enfin <code>rm brouillon.tmp</code> supprime le brouillon, sans corbeille.'],
  solution: { labo: 'cd ~/tickets\nls -l\ncat *.txt\nmkdir resolus a-traiter\nmv ticket-101.txt ticket-102.txt resolus\nmv ticket-103.txt a-traiter\nmv tiket-104.txt a-traiter/ticket-104.txt\nmkdir ~/copies\ncp a-traiter/ticket-103.txt ~/copies\nrm brouillon.tmp\nls -R' } },
// ======================================================================= 3
{ id: 'btslinux-3', n: 3, title: 'L\'imprimante a parlé', level: 'Fondation', mins: 15, tag: 'Lire et filtrer',
  routers: { labo: {} },
  brief: `<p>Vendredi, l'imprimante de l'accueil est tombée en panne. Léa veut savoir <b>depuis quand</b>, <b>combien de fois</b> et <b>pourquoi</b>. La réponse est dans un journal, un fichier où chaque ligne note un événement :</p>
  <p><code>/var/log/aurora/impressions.log</code></p>
  <p>Prépare un dossier <code>~/rapport</code> avec quatre fichiers :</p>
  <ul><li><code>erreurs.txt</code> : toutes les lignes qui contiennent <b>ERREUR</b>, et rien d'autre ;</li><li><code>nombre.txt</code> : le nombre de ces lignes ;</li><li><code>premiere.txt</code> : la première erreur seulement ;</li><li><code>reponse.txt</code> : une phrase pour Léa, avec tes mots. Dis quelle est la cause, et l'heure de la première erreur.</li></ul>
  <p>Léa n'a pas le journal sous les yeux : écris simplement.</p>
  ${tools([['head, tail', 'le début, la fin'], ['grep', 'garder les lignes utiles'], ['wc -l', 'compter les lignes'], ['&gt;', 'envoyer le résultat dans un fichier'], ['nano', 'écrire un texte']])}`,
  objectives: [
    { t: 'Consulter le journal des impressions', c: L => A.read(L, 'labo', '/var/log/aurora/impressions.log') },
    { t: 'erreurs.txt contient toutes les erreurs, et seulement elles', c: L => norm(txt(L, 'labo', HOME + '/rapport/erreurs.txt')) === norm(KO.join('\n')) },
    { t: 'nombre.txt donne le bon nombre d\'erreurs', c: L => new RegExp('(^|\\D)' + KO.length + '(\\D|$)').test(txt(L, 'labo', HOME + '/rapport/nombre.txt')) },
    { t: 'premiere.txt contient la première erreur seulement', c: L => txt(L, 'labo', HOME + '/rapport/premiere.txt') === KO[0] },
    { t: 'reponse.txt explique à Léa la cause (le papier) et l\'heure', c: L => { const t = txt(L, 'labo', HOME + '/rapport/reponse.txt').toLowerCase(); const [h, m] = KO[0].slice(11, 16).split(':'); return t.length >= 30 && /papier|bourrage/.test(t) && new RegExp(`0?${+h}\\s*(:|h|heures?)\\s*${m}`).test(t); } },
  ],
  hints: ['Regarde d\'abord à quoi ressemble le journal : <code>head</code> montre le début, <code>tail</code> la fin. Puis crée le dossier avec <code>mkdir ~/rapport</code>.', '<code>grep ERREUR fichier</code> garde les lignes qui contiennent ERREUR. Pour envoyer le résultat dans un fichier au lieu de l\'écran, ajoute <code>&gt; ~/rapport/erreurs.txt</code> à la fin.', 'Une fois <code>erreurs.txt</code> créé, travaille dessus : <code>wc -l</code> compte ses lignes, <code>head -n 1</code> garde la première. Redirige chaque résultat avec <code>&gt;</code>.', 'Pour la phrase : <code>nano ~/rapport/reponse.txt</code>, ou en une ligne <code>echo "Depuis vendredi…" &gt; ~/rapport/reponse.txt</code> : <code>echo</code> écrit le texte, <code>&gt;</code> le range dans le fichier. L\'heure est au début de la première erreur.'],
  solution: { labo: `head /var/log/aurora/impressions.log\ntail -n 5 /var/log/aurora/impressions.log\nmkdir ~/rapport\ngrep ERREUR /var/log/aurora/impressions.log > ~/rapport/erreurs.txt\ncat ~/rapport/erreurs.txt\nwc -l ~/rapport/erreurs.txt\ngrep -c ERREUR /var/log/aurora/impressions.log > ~/rapport/nombre.txt\nhead -n 1 ~/rapport/erreurs.txt > ~/rapport/premiere.txt\necho "Bonjour Léa, du papier est coincé dans le bac 2 de l'imprimante depuis vendredi ${KO[0].slice(11, 16)}." > ~/rapport/reponse.txt\ncat ~/rapport/reponse.txt` } },
// ======================================================================= 4
{ id: 'btslinux-4', n: 4, t0: day(8), title: 'Un compte pour Inès, Bruno est parti', level: 'Intermédiaire', mins: 18, tag: 'Comptes et groupes',
  routers: { labo: {} },
  brief: `<p>Demande de Karim, le DSI, validée par écrit :</p>
  <ul><li><b>Inès Morel</b>, à l'accueil, va travailler sur labo. Elle a besoin d'un compte <code>ines</code> sur labo, avec un mot de passe provisoire de ton choix.</li><li>L'accueil devient un <b>groupe</b> : <code>accueil</code>. Inès et <b>Hugo</b> en font partie. Hugo reste dans le groupe <code>support</code>.</li><li><b>Bruno</b> a fini son stage vendredi. Son compte ne doit plus servir, mais ses fichiers doivent rester : Hugo n'a pas fini de les trier.</li><li>Personne ne demande que l'accueil soit administrateur.</li></ul>
  ${tools([['groupadd', 'créer un groupe'], ['adduser', 'créer un compte'], ['usermod', 'modifier un compte : ses groupes, son verrou'], ['id', 'vérifier']])}
  ${pwNote(PWL, 'labo')}`,
  objectives: [
    { t: 'Le groupe accueil existe', c: L => !!A.group(L, 'labo', 'accueil') },
    { t: 'Le compte ines existe, avec son dossier personnel', c: L => { const u = A.user(L, 'labo', 'ines'); return !!u && isDir(L, 'labo', u.home) && u.shell === '/bin/bash'; } },
    { t: 'ines a un mot de passe et peut se connecter', c: L => !!A.user(L, 'labo', 'ines') && A.hasPw(L, 'labo', 'ines') && !A.locked(L, 'labo', 'ines') },
    { t: 'ines est dans accueil, sans être administratrice', c: L => { const g = A.groups(L, 'labo', 'ines'); return g.includes('accueil') && !g.includes('sudo'); } },
    { t: 'hugo est dans accueil et toujours dans support', c: L => { const g = A.groups(L, 'labo', 'hugo'); return g.includes('accueil') && g.includes('support'); } },
    { t: 'Le compte bruno est verrouillé, ses fichiers sont gardés', c: L => !!A.user(L, 'labo', 'bruno') && A.locked(L, 'labo', 'bruno') && isDir(L, 'labo', '/home/bruno') },
  ],
  hints: ['Toutes ces actions modifient la machine : chaque commande commence par <code>sudo</code>. Pour vérifier, <code>id ines</code> et <code>id hugo</code> n\'en ont pas besoin.', 'Dans l\'ordre : <code>groupadd</code> crée un groupe, <code>adduser</code> crée un compte et pose les questions (Entrée pour passer), <code>usermod -aG</code> ajoute un compte à un groupe.', 'N\'oublie pas le <code>a</code> de <code>-aG</code> : sans lui, Hugo perdrait son groupe support. Pour Bruno, on verrouille le compte, on ne le supprime pas : cherche la bonne option dans <code>man usermod</code>.', '<code>sudo groupadd accueil</code>, <code>sudo adduser ines</code>, <code>sudo usermod -aG accueil ines</code>, <code>sudo usermod -aG accueil hugo</code>, puis <code>sudo usermod -L bruno</code> : <code>-L</code> veut dire <i>lock</i>, verrouiller.'],
  solution: { labo: `sudo groupadd accueil\n${PWL}\nsudo adduser --comment "Inès Morel" ines\nBienvenue-2026\nBienvenue-2026\nsudo usermod -aG accueil ines\nsudo usermod -aG accueil hugo\nid ines\nid hugo\nsudo usermod -L bruno\nsudo passwd -S bruno\ngetent group accueil` } },
// ======================================================================= 5
{ id: 'btslinux-5', n: 5, t0: day(9), title: 'Chacun sa clé', level: 'Intermédiaire', mins: 20, tag: 'Droits',
  routers: { labo: {} },
  prep(L) { const H = L.H.labo; Hp.edit(H, '/etc/group', c => c + 'accueil:x:1020:lea,hugo\n'); Hp.dir(H, '/srv/paie', 0o755, 0, 1011); Hp.write(H, '/srv/paie/salaires.csv', 'nom;brut\nThomas;2450\nNadia;2780\nSofiane;2310\n', 0o644, 0, 1011); Hp.write(H, HOME + '/planning.txt', 'Accueil, semaine 50\nLundi : Léa\nMardi : Hugo\nMercredi : Léa\nJeudi : Hugo\nVendredi : Léa\n', 0o600, 1000, 1000);
    Hp.write(H, HOME + '/verifier.sh', '#!/bin/bash\n# Contrôle du dossier partagé de l\'accueil\necho "Contrôle de /srv/accueil"\nls -ld /srv/accueil\nls -l /srv/accueil\n', 0o644, 1000, 1000); },
  brief: `<p>Deux demandes pour labo.</p>
  <p><b>1. Un dossier partagé pour l'accueil</b>, <code>/srv/accueil</code> :</p>
  <ul><li>il appartient à <code>lea</code> et au groupe <code>accueil</code> ;</li><li>Léa et le groupe y font tout ; les autres n'y entrent même pas ;</li><li>copie-y le fichier <code>planning.txt</code> de ton dossier. <code>lea</code> le modifie, le groupe <code>accueil</code> le lit, les autres n'ont rien.</li></ul>
  <p><b>2. Une alerte de Nadia, de la paie</b> : « Thomas a vu les salaires ! » Le fichier est <code>/srv/paie/salaires.csv</code>. Le groupe <code>paie</code> doit pouvoir le lire, root le modifie, les autres n'ont rien.</p>
  <p>Pour finir, <b>prouve-le</b> : rends exécutable ton script <code>~/verifier.sh</code> et lance-le, puis essaie d'ouvrir le fichier des salaires avec le compte de <code>thomas</code>.</p>
  ${pwNote(PWL, 'labo')}`,
  objectives: [
    { t: '/srv/accueil appartient à lea et au groupe accueil', c: L => isDir(L, 'labo', '/srv/accueil') && A.owner(L, 'labo', '/srv/accueil').join(':') === 'lea:accueil' },
    { t: 'Léa et le groupe y font tout, les autres n\'y entrent pas', c: L => isDir(L, 'labo', '/srv/accueil') && ['r', 'w', 'x'].every(w => A.can(L, 'labo', 'lea', '/srv/accueil', w) && A.can(L, 'labo', 'hugo', '/srv/accueil', w)) && !['r', 'w', 'x'].some(w => A.can(L, 'labo', 'thomas', '/srv/accueil', w)) },
    { t: 'planning.txt est partagé : lea modifie, le groupe lit, les autres rien', c: L => { const p = '/srv/accueil/planning.txt'; return at(L, p) && A.owner(L, 'labo', p).join(':') === 'lea:accueil' && (A.mode(L, 'labo', p) & 0o777) === 0o640; } },
    { t: 'Le fichier des salaires n\'est plus lisible par tous', c: L => { const p = '/srv/paie/salaires.csv'; return at(L, p) && A.owner(L, 'labo', p).join(':') === 'root:paie' && (A.mode(L, 'labo', p) & 0o777) === 0o640 && A.can(L, 'labo', 'quentin', p, 'r'); } },
    { t: 'verifier.sh est exécutable et a été lancé avec succès', c: L => { const m = A.mode(L, 'labo', HOME + '/verifier.sh'); return m != null && !!(m & 0o100) && A.ok(L, /verifier\.sh/, 'labo') && A.ran(L, /^\s*(sudo\s+)?(\.\/|~\/|\/home\/alternant\/)verifier\.sh/, 'labo'); } },
    { t: 'L\'accès de thomas a été testé, et il est refusé', c: L => A.asUser(L, 'labo', 'thomas') && !A.can(L, 'labo', 'thomas', '/srv/paie/salaires.csv', 'r') },
  ],
  hints: ['Découpe chaque demande en deux questions : <b>à qui</b> est le dossier ou le fichier (<code>chown</code>), et <b>qui peut quoi</b> (<code>chmod</code>). <code>ls -l</code> te montre l\'état actuel, <code>ls -ld</code> celui d\'un dossier.', '« Tout pour le propriétaire et le groupe, rien pour les autres » s\'écrit 770. « Modifier pour l\'un, lire pour le groupe, rien pour les autres » s\'écrit 640.', 'Fais d\'abord les gestes sur le planning, puis ferme le dossier. Sinon, <code>/srv/accueil</code> te sera aussi interdit : tu n\'es pas dans le groupe. Dans ce cas, <code>sudo</code> passe quand même. C\'est aussi ce qui arrive au script : lance-le avec <code>sudo ./verifier.sh</code>.', '<code>sudo mkdir /srv/accueil</code>, <code>sudo cp planning.txt /srv/accueil</code>, <code>sudo chown -R lea:accueil /srv/accueil</code>, <code>sudo chmod 640 /srv/accueil/planning.txt</code>, <code>sudo chmod 770 /srv/accueil</code>, <code>sudo chmod 640 /srv/paie/salaires.csv</code>, <code>chmod u+x verifier.sh</code>. Le test : <code>sudo -u thomas cat /srv/paie/salaires.csv</code> lance <code>cat</code> avec le compte de Thomas.'],
  solution: { labo: `cd\nls -l\nsudo mkdir /srv/accueil\n${PWL}\nsudo cp planning.txt /srv/accueil\nsudo chown -R lea:accueil /srv/accueil\nsudo chmod 640 /srv/accueil/planning.txt\nsudo chmod 770 /srv/accueil\nls -ld /srv/accueil\nls -l /srv/paie\nsudo chmod 640 /srv/paie/salaires.csv\nchmod u+x verifier.sh\nsudo ./verifier.sh\nsudo -u thomas cat /srv/paie/salaires.csv` } },
// ======================================================================= 6
{ id: 'btslinux-6', n: 6, t0: day(11), title: 'La page des guides', level: 'Intermédiaire', mins: 18, tag: 'Paquets et services',
  routers: { labo: {} },
  prep(L) { const H = L.H.labo; H.noLists = true; Hp.install(L, H, 'bastet'); },
  brief: `<p>Hugo veut tester un petit site interne avant de le demander sur un vrai serveur. À toi de monter l'essai sur <b>labo</b>.</p>
  <ul><li>Installe le serveur web <code>nginx</code>.</li><li>Remplace la page d'accueil par la tienne : <code>/var/www/html/index.html</code>. Elle doit contenir le texte <b>Guides du support</b>.</li><li>Le service doit tourner <b>et</b> redémarrer tout seul avec la machine.</li><li>Vérifie le résultat comme un visiteur, avec <code>curl http://localhost</code>.</li></ul>
  <p>Au passage, Quentin a repéré <code>bastet</code>, un jeu installé sur cette machine. La charte informatique d'Aurora interdit les jeux sur les machines de l'entreprise : retire-le.</p>
  ${tools([['apt', 'mettre à jour le catalogue, installer, retirer'], ['systemctl', 'état d\'un service, démarrage'], ['nano', 'écrire ta page, dans ton dossier'], ['sudo cp', 'la mettre en place'], ['curl', 'la voir comme un visiteur']])}
  ${pwNote(PWL, 'labo')}`,
  objectives: [
    { t: 'La liste des paquets a été rafraîchie', c: L => (L.st.aptUpdate || []).includes('labo') },
    { t: 'nginx est installé', c: L => A.pkg(L, 'labo', 'nginx') },
    { t: 'Le service nginx tourne et démarrera avec la machine', c: L => A.active(L, 'labo', 'nginx') === 'active' && A.enabled(L, 'labo', 'nginx') === 'enabled' },
    { t: 'La page d\'accueil contient « Guides du support »', c: L => /guides du support/i.test(txt(L, 'labo', '/var/www/html/index.html')) },
    { t: 'La page a été vérifiée avec curl, et elle est juste', c: L => (L.st.http || []).some(h => h.to === 'labo' && h.code === 200 && /guides du support/i.test(h.body)) },
    { t: 'Le jeu bastet est retiré', c: L => !A.pkg(L, 'labo', 'bastet') },
  ],
  hints: ['Si apt répond <code>Unable to locate package</code>, sa liste de logiciels est vide ou trop vieille. Il faut la rafraîchir avant d\'installer.', 'Sous Debian, un service installé démarre tout seul. Vérifie-le : <code>systemctl status nginx</code>. Regarde les mots <code>enabled</code> et <code>active (running)</code>.', 'Tu ne peux pas écrire directement dans <code>/var/www/html</code> : il appartient à root. Prépare ta page dans ton dossier (avec <code>nano index.html</code> ou <code>echo</code>), puis copie-la avec <code>sudo cp</code>.', '<code>sudo apt update</code> rafraîchit la liste, <code>sudo apt install nginx</code> installe. Puis <code>echo "Guides du support" &gt; index.html</code>, <code>sudo cp index.html /var/www/html/</code>, <code>curl http://localhost</code>, et <code>sudo apt remove bastet</code> retire le jeu.'],
  solution: { labo: `sudo apt update\n${PWL}\nsudo apt install -y nginx\nsystemctl status nginx\necho "<h1>Guides du support</h1>" > index.html\necho "<p>Imprimante, Wi-Fi, visio.</p>" >> index.html\ncat index.html\nsudo cp index.html /var/www/html/\nls -l /var/www/html\ncurl http://localhost\nsudo apt remove -y bastet` } },
// ======================================================================= 7
{ id: 'btslinux-7', n: 7, t0: day(14), title: 'Plus rien ne s\'imprime', level: 'Intermédiaire', mins: 18, tag: 'SSH et services', srv: true,
  routers: { labo: {} },
  prep(L) { Hp.disable(L.H['srv-docs'], 'cups.service'); },
  after(L) { const H = L.H['srv-docs'], t = L.t0 - 2 * 864e5; Hp.log(L, H, 'systemd', 'Stopping cups.service - CUPS Scheduler...', 6, { t: t - 6e4, unit: 'cups.service', pid: 1 }); Hp.log(L, H, 'systemd', 'cups.service: Deactivated successfully.', 6, { t: t - 59e3, unit: 'cups.service', pid: 1 }); Hp.log(L, H, 'systemd', 'Stopped cups.service - CUPS Scheduler.', 6, { t: t - 58e3, unit: 'cups.service', pid: 1 }); H.svc['cups.service'] = { active: 'inactive', sub: 'dead', since: t - 58e3, loaded: null }; },
  brief: `<p>Lundi, 9 h 47. Trois tickets d'un coup : <i>« Plus rien ne s'imprime »</i>. Cette fois, ce n'est pas le papier : <b>toutes</b> les imprimantes sont muettes, depuis la maintenance de samedi.</p>
  <p>Chez Aurora, l'impression passe par le service <code>cups</code> de la machine <b>srv-docs</b> (10.20.10.25). Elle est dans la salle serveurs, fermée à clé.</p>
  <ul><li>Connecte-toi à srv-docs à distance, avec ton compte <code>alternant</code>.</li><li>Trouve ce qui s'est passé : l'état du service, puis son journal.</li><li>Remets l'impression en marche, pour aujourd'hui <b>et</b> pour le prochain redémarrage.</li><li>Reviens sur <b>labo</b> et écris un compte rendu dans <code>~/compte-rendu.txt</code> : la cause, ce que tu as fait, comment tu l'as vérifié.</li></ul>
  ${pwNote(PWS, 'srv-docs')}`,
  objectives: [
    { t: 'Se connecter à srv-docs en SSH', c: L => A.ssh(L, 'srv-docs') },
    { t: 'Lire le journal du service cups sur srv-docs', c: L => A.journal(L, 'srv-docs', 'cups') },
    { t: 'Le service cups tourne', c: L => A.active(L, 'srv-docs', 'cups') === 'active' },
    { t: 'Le service cups démarrera avec la machine', c: L => A.enabled(L, 'srv-docs', 'cups') === 'enabled' },
    { t: 'La session distante est refermée, tu es revenu sur labo', c: L => A.ssh(L, 'srv-docs') && /^labo:/.test(A.here(L)) },
    { t: 'Le compte rendu est sur labo : service, cause, vérification', c: L => { const t = txt(L, 'labo', HOME + '/compte-rendu.txt').toLowerCase(); return t.length >= 80 && /cups/.test(t) && /(arrêt|arret|stopp|désactiv|desactiv|éteint|eteint)/.test(t) && /(vérif|verif|status|contrôl|control|test)/.test(t); } },
  ],
  hints: ['La forme est <code>ssh compte@machine</code>. À la première connexion, on te demande de confirmer l\'empreinte : réponds <code>yes</code> en entier.', 'Une fois connecté, l\'invite affiche <code>srv-docs</code>. Regarde <code>systemctl status cups</code> : lis la ligne <code>Loaded</code> (démarrage automatique) et la ligne <code>Active</code> (en ce moment).', 'Deux réglages différents sont en cause : le service est arrêté <b>et</b> désactivé. <code>start</code> ne règle que le premier, <code>enable</code> que le second. <code>exit</code> referme la session.', '<code>ssh alternant@srv-docs</code>, <code>sudo journalctl -u cups -n 10</code>, <code>sudo systemctl enable --now cups</code> (active et démarre d\'un coup), <code>systemctl status cups</code>, <code>exit</code>. Puis <code>nano compte-rendu.txt</code> : écris trois phrases, <kbd>Ctrl</kbd> <kbd>O</kbd> pour enregistrer, <kbd>Ctrl</kbd> <kbd>X</kbd> pour quitter.'],
  solution: { labo: `ping -c 2 srv-docs\nssh alternant@srv-docs\nyes\n${PWS}\nhostname\nsystemctl status cups\nsudo journalctl -u cups -n 10\n${PWS}\nsudo systemctl start cups\nsudo systemctl enable cups\nsystemctl status cups\nexit\necho "Cause : le service cups de srv-docs était arrêté et désactivé depuis la maintenance de samedi." > compte-rendu.txt\necho "Action : service démarré, puis activé au démarrage." >> compte-rendu.txt\necho "Vérification : systemctl status affiche active (running) et enabled." >> compte-rendu.txt\ncat compte-rendu.txt` } },
// ======================================================================= 8
{ id: 'btslinux-8', n: 8, t0: day(21), title: 'Le lundi de srv-docs', level: 'Avancé', mins: 35, tag: 'Synthèse', srv: true,
  routers: { labo: {} },
  prep(L) { const H = L.H['srv-docs']; Hp.write(H, '/etc/nginx/guides.sauvegarde', X.SITE); Hp.edit(H, '/etc/nginx/sites-available/guides', c => c.replace('listen 80;', 'lisen 80;')); H.fs['/srv/guides/index.html'].m = 0o600; Hp.edit(H, '/etc/group', c => c.replace(/^sudo:x:27:.*$/m, 'sudo:x:27:alternant,quentin,thomas')); },
  brief: `<p>Quentin est en formation toute la journée. Karim te confie <b>srv-docs</b>, avec cette liste :</p>
  <ol class="must"><li>Le site des guides, <code>http://guides.aurora-sport.fr</code>, ne répond plus depuis le redémarrage de samedi. Il doit fonctionner. Quentin garde toujours une bonne copie de sa configuration dans <code>/etc/nginx/guides.sauvegarde</code>.</li><li><b>Nora Petit</b> rejoint l'équipe qui rédige les guides : compte <code>nora</code>, groupe <code>guides</code>, rien de plus.</li><li>Contrôle les administrateurs de la machine : seuls <code>quentin</code> et toi devez l'être. Corrige si besoin.</li><li>Installe les mises à jour en attente.</li><li>Laisse un compte rendu sur <b>srv-docs</b>, dans <code>~/compte-rendu.txt</code>. Karim le lira ce soir.</li></ol>
  <p>Une panne peut en cacher une autre : après chaque correction, <b>teste comme un visiteur</b>. Et avance point par point : coche une demande avant de passer à la suivante.</p>
  <p>Léa doit garder la main sur la page des guides, le groupe <code>guides</code> aussi. Les visiteurs, eux, la lisent seulement.</p>
  ${pwNote(PWS, 'srv-docs')}`,
  objectives: [
    { t: 'Le service nginx de srv-docs tourne', c: L => A.active(L, 'srv-docs', 'nginx') === 'active' },
    { t: 'Le site des guides affiche sa page (code 200)', c: L => A.http(L, 'labo', 'http://guides.aurora-sport.fr/') === 200 },
    { t: 'La page n\'est modifiable que par lea et le groupe guides', c: L => { const p = '/srv/guides/index.html'; const m = A.mode(L, 'srv-docs', p); return m != null && !!(m & 0o004) && !(m & 0o002) && A.can(L, 'srv-docs', 'lea', p, 'w') && !A.can(L, 'srv-docs', 'thomas', p, 'w'); } },
    { t: 'nora existe, dans le groupe guides, sans être administratrice', c: L => { const g = A.user(L, 'srv-docs', 'nora') ? A.groups(L, 'srv-docs', 'nora') : []; return g.includes('guides') && !g.includes('sudo') && A.hasPw(L, 'srv-docs', 'nora'); } },
    { t: 'Seuls quentin et alternant sont administrateurs', c: L => { const g = A.group(L, 'srv-docs', 'sudo'); return !!g && g.mem.slice().sort().join() === 'alternant,quentin' && !!A.user(L, 'srv-docs', 'thomas'); } },
    { t: 'Les mises à jour sont installées', c: L => (L.st.upgraded || []).includes('srv-docs') },
    { t: 'Le compte rendu cite le site, nora, thomas et les mises à jour', c: L => { const t = txt(L, 'srv-docs', HOME + '/compte-rendu.txt').toLowerCase(); return t.length >= 120 && /(nginx|site)/.test(t) && /nora/.test(t) && /thomas/.test(t) && /(mise|màj|maj)/.test(t); } },
  ],
  hints: ['Commence par le site. Depuis srv-docs : <code>systemctl status nginx</code>, puis <code>sudo journalctl -u nginx -n 10</code>. Le journal donne le mot fautif, le fichier et le numéro de ligne.', 'La copie de Quentin est saine : remets-la en place avec <code>sudo cp</code>, puis redémarre le service. Si <code>curl http://guides.aurora-sport.fr</code> répond ensuite <code>403 Forbidden</code>, le serveur marche mais n\'a pas le <b>droit</b> de lire la page : <code>ls -l /srv/guides</code>.', 'Pour les administrateurs : <code>getent group sudo</code> liste les membres, <code>sudo deluser nom groupe</code> en retire un sans supprimer son compte. Pour Nora : <code>adduser</code>, puis <code>usermod -aG</code>. Pour les mises à jour : <code>update</code>, puis <code>upgrade</code>.', '<code>sudo cp /etc/nginx/guides.sauvegarde /etc/nginx/sites-enabled/guides</code>, <code>sudo systemctl restart nginx</code>, <code>sudo chmod 664 /srv/guides/index.html</code> (lea et le groupe modifient, les autres lisent), <code>sudo adduser nora</code>, <code>sudo usermod -aG guides nora</code>, <code>sudo deluser thomas sudo</code>, <code>sudo apt update</code>, <code>sudo apt upgrade</code>, puis ton compte rendu avec <code>nano</code>.'],
  solution: { labo: `curl http://guides.aurora-sport.fr\nssh alternant@srv-docs\nyes\n${PWS}\nsystemctl status nginx\nsudo journalctl -u nginx -n 10\n${PWS}\ncat /etc/nginx/sites-enabled/guides\nsudo cp /etc/nginx/guides.sauvegarde /etc/nginx/sites-enabled/guides\nsudo systemctl restart nginx\ncurl http://guides.aurora-sport.fr\nls -l /srv/guides\nsudo chmod 664 /srv/guides/index.html\ncurl http://guides.aurora-sport.fr\nsudo adduser --comment "Nora Petit" nora\nGuides-Nora-50\nGuides-Nora-50\nsudo usermod -aG guides nora\nid nora\ngetent group sudo\nsudo deluser thomas sudo\nid thomas\nsudo apt update\nsudo apt upgrade -y\necho "Site des guides : faute de frappe dans la configuration de nginx, copie saine remise. Droits de la page corrigés." > compte-rendu.txt\necho "Compte nora créé dans le groupe guides. thomas retiré du groupe sudo. Mises à jour installées." >> compte-rendu.txt\necho "Vérifié avec curl (page affichée), id et getent." >> compte-rendu.txt\ncat compte-rendu.txt` } },
];
})(typeof window !== 'undefined' ? window : globalThis);
