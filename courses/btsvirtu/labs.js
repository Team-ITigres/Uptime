/* Uptime · Machines virtuelles (BTS SIO SISR) — les 8 missions. Objectifs vérifiés sur l'état simulé, jamais sur la frappe.
   La plupart se font au choix dans la console web ou au terminal : les deux agissent sur le même serveur. */
(function (G) {
'use strict';
const X = G.BVM, A = X.api, E = X.engine, PW = X.PW;
const day = (d, h = 9, m = 5) => Date.UTC(2027, 1, d, h - 1, m, 0) / 1000;
const tools = l => `<p><b>Ta boîte à outils</b></p><ul>${l.map(([c, d]) => `<li><code>${c}</code> : ${d}</li>`).join('')}</ul>`;
const both = '<p>Deux chemins, un seul serveur : la console web <b>pve-labo</b> ou le terminal <b>poste</b>. Choisis, ou mélange.</p>';
const pw = `<p>Compte <code>alternant</code> dans les machines virtuelles, mot de passe <code>${PW}</code>. Rien ne s'affiche pendant la frappe : c'est normal.</p>`;
const note = (L, id, n = 20) => (((A.g(L, id) || { conf: {} }).conf.description || '').trim().length >= n);
const runs = (L, id) => { const g = A.g(L, id); return !!g && g.status === 'running' && A.boot(L, id).st === 'ok'; };
// rejoue une solution écrite pour le terminal, dans une session à part
const replay = (L, txt) => { const S = E.session(L, 'poste'); txt.split('\n').forEach(l => E.exec(S, l)); };
const os = (L, id) => (A.g(L, id) || {}).os || null;
const after = (L, t, f, mark) => { const i = L.ev.findIndex(mark); return i >= 0 && L.ev.slice(i + 1).some(e => e.t === t && f(e)); };
const ssh = (ip, l, first = true) => [`ssh alternant@${ip}`].concat(first ? ['yes'] : [], PW, l, 'exit').join('\n');

const S1 = `ssh root@pve-labo
pveversion
nproc
free -h
pvesm status
qm list
qm config 104
qm start 104
qm status 104
qm set 104 --description "Ancien wiki du support. Rallumé le 1er février pour relire une procédure, à la demande de Léa."
qm list`;
const S3 = `ssh root@pve-labo
qm list
qm guest cmd 102 network-get-interfaces
exit
${ssh('10.10.20.152', 'uptime\nnproc\nfree -h')}
ssh root@pve-labo
free -h
qm set 102 --memory 4096 --cores 2
qm pending 102
qm reboot 102
qm status 102
qm set 102 --description "3 février : mémoire de 1 à 4 Gio, 2 cœurs au lieu de 1. La charge dépassait le processeur et la machine utilisait le swap."
exit
${ssh('10.10.20.152', 'uptime\nfree -h', false)}`;
const S4 = `ssh root@pve-labo
qm list
qm config 105
pvesm status
exit
${ssh('10.10.20.153', 'df -h\nlsblk\nls /srv/photos')}
ssh root@pve-labo
qm disk resize 105 scsi1 +10G
qm set 105 --description "8 février : disque de données scsi1 agrandi de 10 à 20 Gio, système de fichiers étendu avec resize2fs."
exit
${ssh('10.10.20.153', `lsblk\nsudo resize2fs /dev/sdb\n${PW}\ndf -h /srv\necho "test du 8 février" > /srv/photos/essai.txt\nls -l /srv/photos`, false)}`;
const S6 = `ssh root@pve-labo
qm listsnapshot 101
qm snapshot 101 avant-maj --description "Avant la mise à jour de nginx, demandée par Sofiane"
exit
${ssh('10.10.20.151', `sudo apt update\n${PW}\nsudo apt upgrade -y\nsystemctl status nginx\nsudo nginx -t`)}
curl http://10.10.20.151
ssh root@pve-labo
qm rollback 101 avant-maj --start 1
qm delsnapshot 101 essai-2026
qm listsnapshot 101
exit
curl http://10.10.20.151`;
const fix = n => `sudo hostnamectl set-hostname ${n}\n${PW}\nsudo sed -i "s/modele-debian/${n}/g" /etc/hosts\nsudo rm /etc/ssh/ssh_host_*\nsudo dpkg-reconfigure openssh-server\nhostname`;
const S7 = `ssh root@pve-labo
qm config 900
qm listsnapshot 900
qm set 900 --memory 2048
qm delsnapshot 900 propre
qm template 900
qm clone 900 131 --name site-a
qm clone 900 132 --name site-b
qm clone 900 133 --name site-c --full 1
qm start 131
qm start 132
qm guest cmd 131 network-get-interfaces
qm guest cmd 132 network-get-interfaces
exit
${ssh('10.10.20.153', fix('site-a'))}
${ssh('10.10.20.154', fix('site-b'))}`;
const S8 = `ssh root@pve-labo
qm list
cat /etc/network/interfaces
qm clone 900 141 --name bil-web
qm clone 900 142 --name bil-bdd
qm set 141 --cores 2 --net1 virtio,bridge=vmbr1 --startup order=2
qm set 142 --startup order=1
qm start 141
qm start 142
qm guest cmd 141 network-get-interfaces
qm guest cmd 142 network-get-interfaces
exit
${ssh('10.10.20.153', `sudo hostnamectl set-hostname bil-web\n${PW}\nsudo sed -i "s/modele-debian/bil-web/g" /etc/hosts\nsudo apt update\nsudo apt install -y nginx\nprintf 'auto ens19\\niface ens19 inet static\\n  address 192.168.50.10/24\\n' | sudo tee /etc/network/interfaces.d/ens19\nsudo ifup ens19\nip a`)}
${ssh('10.10.20.154', `sudo hostnamectl set-hostname bil-bdd\n${PW}\nsudo sed -i "s/modele-debian/bil-bdd/g" /etc/hosts\nsudo apt update\nsudo apt install -y mariadb-server\nprintf 'auto ens18\\niface ens18 inet static\\n  address 192.168.50.20/24\\n' | sudo tee /etc/network/interfaces`)}
ssh root@pve-labo
qm set 142 --net0 virtio,bridge=vmbr1
qm reboot 142
ping -c 2 192.168.50.20
exit
curl http://10.10.20.153
${ssh('10.10.20.153', 'ping -c 2 192.168.50.20', false)}
ssh root@pve-labo
qm set 141 --description "Maquette billetterie, site. vmbr0 + vmbr1 (192.168.50.10). Demande de Karim, à supprimer le 31 mars."
qm set 142 --description "Maquette billetterie, base. vmbr1 seulement (192.168.50.20). Demande de Karim, à supprimer le 31 mars."
qm snapshot 141 recette
qm snapshot 142 recette
qm list`;

// modèle prêt à cloner, utilisé par les missions 7 et 8
const model = (L, H, o = {}) => { const g = H.addVm(L, 900, 'modele-debian', { mem: o.mem || 2048, cores: 1, os: H.debian('modele-debian', { agent: true, used: 1.7 }), conf: { description: 'Debian 13 à jour, agent QEMU installé, compte alternant. Préparée par Quentin.' } }); return g; };
// installe Debian sans l'écran : mêmes étapes que l'installateur
const autoInstall = (L, g, host) => { const V = [1, 2, 2, 3, { v: host }, { v: 'aurora.local' }, { v: '', w: '' }, { v: 'Alternant' }, { v: 'alternant' }, { v: PW, w: PW }, 0, 0, 0, 0, 0, 1, [0, 0, 0, 0, 1, 1], 0, 0]; V.forEach(v => X.instStep(L, g, v)); };
X.autoInstall = autoInstall;

G.LABS = [
// ======================================================================= 1
{ id: 'btsvirtu-1', n: 1, t0: day(1), title: 'Le tour du propriétaire', level: 'Fondation', mins: 14, tag: 'Lire',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 'c:pve',
  brief: `<p>Léa cherche une vieille procédure. Elle est dans l'ancien wiki du support, sur la machine virtuelle <b>104</b>, éteinte depuis des semaines. Avant de l'allumer, fais le tour du serveur.</p>
  <p class="bvm-safe"><b>Tu ne peux rien casser.</b> Le bouton « Réinitialiser », en haut, remet le serveur à neuf.</p>
  <ol class="must"><li>Dans l'arbre, à gauche, clique <b>Centre de données</b> : la liste de tout ce que porte le serveur s'affiche.</li><li>Clique le stockage <b>local-lvm</b> et regarde la place restante.</li><li>Clique <b>104 (vieux-wiki)</b>, puis <b>Matériel</b> : combien de mémoire a-t-elle ?</li><li>Clique <b>Démarrer</b>, en haut.</li><li>Dans <b>Résumé</b>, ouvre la roue à côté de <b>Notes</b>. Écris une phrase : pourquoi cette machine est allumée, et pour qui.</li></ol>
  <p>Ne touche pas à la 103 : sa licence d'essai de Windows a expiré.</p>
  <p>Même chose au terminal, si tu préfères : l'onglet <b>poste</b>.</p>${tools([['ssh root@pve-labo', 'entrer sur le serveur'], ['qm list', 'lister les machines'], ['qm config 104', 'lire la fiche de la 104'], ['pvesm status', 'voir la place des stockages'], ['qm start 104', 'allumer la 104'], ['qm set 104 --description "…"', 'écrire la note']])}`,
  objectives: [
    { t: 'Afficher la liste des machines du serveur', c: L => A.ev(L, 'list') && (A.ev(L, 'storage') || A.ev(L, 'config') || A.ev(L, 'start')) },
    { t: 'Consulter la place d\'un stockage', c: L => A.ev(L, 'storage') },
    { t: 'Lire le matériel de la machine 104 (page Matériel ou qm config)', c: L => A.ev(L, 'config', e => e.id === 104) },
    { t: 'La machine 104 est allumée', c: L => runs(L, 104) },
    { t: 'Sa note explique pourquoi elle est allumée', c: L => note(L, 104) },
    { t: 'La 103 est restée éteinte, les 101 et 102 tournent toujours', c: L => A.g(L, 103).status === 'stopped' && runs(L, 101) && runs(L, 102) && A.ev(L, 'list') },
  ],
  hints: ['L\'arbre, à gauche, montre le serveur, ses machines et ses stockages. Un triangle vert marque une machine allumée.', 'Clique d\'abord dans l\'arbre, puis dans le menu juste à droite : Résumé, Console, Matériel…', 'Le bouton Démarrer est en haut de la page de la machine 104. La note se modifie dans Résumé : clique la petite roue à droite du mot Notes.', 'Au terminal : <code>ssh root@pve-labo</code> t\'ouvre le serveur, <code>qm list</code> affiche les machines, <code>pvesm status</code> les stockages, <code>qm config 104</code> la fiche, <code>qm start 104</code> allume la machine. Enfin <code>qm set 104 --description "Rallumé pour Léa"</code> écrit la note.'],
  solutionSteps: ['Centre de données : la page Rechercher liste tout.', 'Stockage local-lvm : page Résumé.', '104 (vieux-wiki), page Matériel, puis bouton Démarrer.', 'Page Résumé, roue à côté de Notes : écris la raison, puis OK.'],
  solution: { poste: S1 }, solve: L => replay(L, S1) },
// ======================================================================= 2
{ id: 'btsvirtu-2', n: 2, t0: day(2), title: 'La première machine', level: 'Fondation', mins: 28, tag: 'Créer et installer',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 'c:pve',
  brief: `<p>Hugo a besoin d'un petit serveur pour essayer un site. Tu vas le fabriquer de zéro : la machine, puis son système.</p>
  <p><b>Le bon de commande</b></p><ul><li>VM ID <b>110</b>, nom <b>web-labo</b></li><li>image ISO <code>${X.ISO_DEB}</code></li><li><b>Agent QEMU</b> coché</li><li>disque de <b>20</b> Gio, <b>2</b> cœurs, <b>2048</b> Mio de mémoire</li><li>réseau : pont <b>vmbr0</b></li></ul>
  <p><b>Ensuite</b></p><ol class="must"><li>Démarre la machine et ouvre sa <b>Console</b> : installe Debian. Nom de machine <code>web-labo</code>, compte <code>alternant</code>, mot de passe <code>${PW}</code>, serveur SSH, pas de bureau.</li><li>Matériel, <b>Lecteur CD/DVD</b> : retire l'image ISO (« N'utiliser aucun média »).</li><li>Dans la Console, connecte-toi et installe l'agent : <code>sudo apt update</code>, puis <code>sudo apt install qemu-guest-agent</code>.</li><li>Vérifie dans <b>Résumé</b> : l'adresse IP s'affiche.</li></ol>`,
  objectives: [
    { t: 'La VM 110 web-labo respecte le bon de commande (2 cœurs, 2048 Mio, 20 Gio, vmbr0)', c: L => { const g = A.g(L, 110); return !!g && g.conf.name === 'web-labo' && A.cores(L, 110) === 2 && A.mem(L, 110) === 2048 && A.disk(L, 110, 'scsi0') === 20 && A.net(L, 110).bridge === 'vmbr0'; } },
    { t: 'L\'option Agent QEMU est activée', c: L => /^1|enabled=1/.test(((A.g(L, 110) || { conf: {} }).conf.agent) || '') },
    { t: 'Debian est installé, et la machine s\'appelle web-labo à l\'intérieur aussi', c: L => !!os(L, 110) && os(L, 110).host === 'web-labo' },
    { t: 'Serveur SSH présent, sans bureau graphique', c: L => { const o = os(L, 110); return !!o && !!o.svc.ssh && o.need.m < 1; } },
    { t: 'Le lecteur de CD est vide, et la machine tourne sur son disque', c: L => { const g = A.g(L, 110); return !!g && runs(L, 110) && !/iso\//.test(g.conf[X.cdKey(g.conf)] || ''); } },
    { t: 'L\'agent répond : Proxmox connaît l\'adresse de la machine', c: L => A.boot(L, 110).agent === true && !!A.ip(L, 110) },
  ],
  hints: ['Tout commence par le bouton bleu <b>Créer une VM</b>, en haut à droite. L\'assistant a huit onglets : suis le bon de commande, onglet par onglet.', 'Après la création, la machine est éteinte. Démarrer, puis Console : l\'installateur t\'attend. Sous chaque écran, une aide explique le choix.', 'À l\'écran « Sélection des logiciels », décoche le bureau et GNOME, coche serveur SSH. À la fin, retire l\'ISO : Matériel, ligne Lecteur CD/DVD, Éditer, « N\'utiliser aucun média ».', `L'agent : dans la Console, connecte-toi avec <code>alternant</code> et <code>${PW}</code>. <code>sudo apt update</code> rafraîchit la liste des logiciels, <code>sudo apt install qemu-guest-agent</code> installe l'agent (réponds <code>y</code>). Si tu avais oublié de cocher Agent QEMU : page Options, active-le, puis Arrêter, Redémarrer depuis Proxmox.`],
  solutionSteps: ['Créer une VM : 110, web-labo, ISO Debian, Agent QEMU coché, 20 Gio, 2 cœurs, 2048 Mio, vmbr0. Terminer.', 'Démarrer, puis Console : installe Debian (nom web-labo, serveur SSH, pas de bureau).', 'Matériel, Lecteur CD/DVD, Éditer : N\'utiliser aucun média.', 'Console : <code>sudo apt update</code> puis <code>sudo apt install qemu-guest-agent</code>.', 'Résumé : l\'adresse IP apparaît.'],
  solve: L => { X.run(L, ['qm', 'create', '110', '--name', 'web-labo', '--memory', '2048', '--cores', '2', '--scsi0', 'local-lvm:20,iothread=1', '--ide2', `local:iso/${X.ISO_DEB},media=cdrom`, '--net0', 'virtio,bridge=vmbr0,firewall=1', '--agent', '1', '--ostype', 'l26', '--scsihw', 'virtio-scsi-single']); X.run(L, 'qm start 110'); autoInstall(L, A.g(L, 110), 'web-labo'); X.run(L, ['qm', 'set', '110', '--ide2', 'none,media=cdrom']); X.guestExec(L, A.g(L, 110), ['apt', 'update']); X.guestExec(L, A.g(L, 110), ['apt', 'install', '-y', 'qemu-guest-agent']); } },
// ======================================================================= 3
{ id: 'btsvirtu-3', n: 3, t0: day(3), title: 'La compta rame', level: 'Fondation', mins: 18, tag: 'Ressources',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 't:poste',
  brief: `<p>Nadia, à la comptabilité, essaie la nouvelle version du logiciel sur la machine <b>102</b> (compta-essai). Chaque page met dix secondes à s'ouvrir. Hugo veut une <b>mesure</b> avant, un réglage raisonnable, et une mesure après.</p>
  <ol class="must"><li>Mesure : <code>uptime</code> et <code>free -h</code> dans la machine, ou sa page Résumé.</li><li>Donne-lui ce qu'il lui faut : entre <b>3 et 6 Gio</b> de mémoire, <b>2 à 4 cœurs</b>. Pas plus : le serveur a 32 Gio pour tout le monde.</li><li>Rends le réglage <b>effectif</b> : il attend un redémarrage lancé depuis Proxmox. Nadia est prévenue.</li><li>Note dans la fiche de la machine ce que tu as changé, et pourquoi.</li></ol>${both}
  <p>Les machines 101 et 102 sont toutes les deux utilisées : ne coupe pas la 101.</p>${pw}${tools([['qm guest cmd 102 network-get-interfaces', 'trouver son adresse IP'], ['qm set 102 --memory … --cores …', 'régler (mémoire en mébioctets)'], ['qm pending 102', 'voir ce qui attend'], ['qm reboot 102', 'redémarrer et appliquer'], ['qm set 102 --description "…"', 'écrire la note']])}`,
  objectives: [
    { t: 'Mesurer la charge de la machine 102', c: L => A.ev(L, 'load', e => e.id === 102) },
    { t: 'Mémoire de la 102 : entre 3 et 6 Gio', c: L => { const c = Object.assign({}, A.g(L, 102).conf, A.g(L, 102).pending); return +c.memory >= 3072 && +c.memory <= 6144; } },
    { t: 'Processeur de la 102 : de 2 à 4 cœurs', c: L => { const c = Object.assign({}, A.g(L, 102).conf, A.g(L, 102).pending); const n = +c.cores * +(c.sockets || 1); return n >= 2 && n <= 4; } },
    { t: 'Les réglages sont appliqués et la 102 tourne', c: L => !A.pending(L, 102) && runs(L, 102) && A.mem(L, 102) >= 3072 && A.cores(L, 102) >= 2 },
    { t: 'La 101 n\'a pas été coupée', c: L => runs(L, 101) && A.g(L, 101).boots === 1 && A.ev(L, 'load', e => e.id === 102) },
    { t: 'La note de la 102 raconte le changement', c: L => note(L, 102, 25) },
  ],
  hints: ['Un nombre après « load average » plus grand que le nombre de cœurs veut dire : des tâches attendent. Une ligne Swap utilisée veut dire : la mémoire manque.', 'La mémoire se donne en mébioctets : 4 Gio font 4096. Le réglage part avec <code>qm set</code>, ou dans Matériel, ligne Mémoire puis ligne Processeurs, bouton Éditer.', 'Une valeur en orange attend. Un redémarrage lancé dans la machine (<code>sudo reboot</code>) ne suffit pas : il faut Redémarrer depuis Proxmox, ou <code>qm reboot 102</code>.', 'Sur pve-labo : <code>qm set 102 --memory 4096 --cores 2</code> prépare le réglage, <code>qm reboot 102</code> l\'applique. Puis <code>qm set 102 --description "Mémoire de 1 à 4 Gio, 2 cœurs : la machine manquait de mémoire"</code> garde la trace.'],
  solutionSteps: ['102, Résumé : note le processeur et la mémoire.', 'Matériel : Mémoire, Éditer, 4096. Processeurs, Éditer, 2 cœurs.', 'Arrêter, Redémarrer : les valeurs en orange s\'appliquent.', 'Résumé, Notes : écris le changement et sa raison.'],
  solution: { poste: S3 }, solve: L => replay(L, S3) },
// ======================================================================= 4
{ id: 'btsvirtu-4', n: 4, t0: day(8), title: 'Plus de place pour les photos', level: 'Intermédiaire', mins: 20, tag: 'Disque',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 't:poste',
  prep(L, H) { const o = H.debian('partage-essai', { agent: true, used: 2.1 }); o.disks.scsi1 = { fs: 'ext4', mnt: '/srv', fsG: 9.82, used: 9.82 }; H.FS.mk(o, '/srv/photos', 'alternant'); o.fs['/srv/photos'].o = 'alternant'; ['match-lens.jpg', 'match-rennes.jpg', 'tribune-nord.jpg', 'vestiaires.jpg'].forEach(n => H.FS.put(o, '/srv/photos/' + n, '(image)', 'alternant')); H.FS.put(o, '/etc/fstab', '# disque système\n/dev/sda1 / ext4 errors=remount-ro 0 1\n# données\n/dev/sdb /srv ext4 defaults 0 2\n'); H.addVm(L, 105, 'partage-essai', { mem: 1024, cores: 1, run: true, disks: [20, 10], os: o, conf: { tags: 'test' } }); },
  brief: `<p>Thomas range les photos des matchs sur la machine <b>105</b> (partage-essai). Ce matin : <i>No space left on device</i>, plus de place. Les photos sont dans <code>/srv</code>, un <b>second disque</b> virtuel de 10 Gio.</p>
  <ol class="must"><li>Constate : <code>df -h</code> et <code>lsblk</code> dans la machine.</li><li>Agrandis de <b>10 Gio</b> le disque de données, et lui seul.</li><li>Dans la machine, étends le système de fichiers jusqu'au bout du disque.</li><li>Prouve que c'est réparé : crée le fichier <code>/srv/photos/essai.txt</code>.</li><li>Laisse une note dans la fiche de la 105.</li></ol>
  <p>Aucun arrêt n'est nécessaire. Aucune photo ne doit disparaître.</p>${both}${pw}${tools([['qm config 105', 'reconnaître le disque de données'], ['qm disk resize 105 … +10G', 'agrandir un disque virtuel'], ['sudo resize2fs …', 'étendre le système de fichiers, dans la machine']])}`,
  objectives: [
    { t: 'Le disque de données (scsi1) fait 20 Gio', c: L => A.disk(L, 105, 'scsi1') >= 20 && A.disk(L, 105, 'scsi1') <= 30 },
    { t: 'Le disque système (scsi0) n\'a pas changé', c: L => A.disk(L, 105, 'scsi0') === 20 && A.disk(L, 105, 'scsi1') > 10 },
    { t: 'La machine voit la nouvelle place dans /srv', c: L => A.fsG(L, 105, 'scsi1') >= 19 },
    { t: 'Le fichier /srv/photos/essai.txt existe et contient du texte', c: L => (A.file(L, 105, '/srv/photos/essai.txt') || '').trim().length > 0 },
    { t: 'Les quatre photos sont toujours là, la machine n\'a pas été coupée', c: L => ['match-lens', 'match-rennes', 'tribune-nord', 'vestiaires'].every(n => A.file(L, 105, `/srv/photos/${n}.jpg`)) && A.g(L, 105).boots === 1 && A.disk(L, 105, 'scsi1') > 10 },
    { t: 'La note de la 105 décrit l\'intervention', c: L => note(L, 105, 25) },
  ],
  hints: ['<code>df -h</code> montre quel dossier est plein. <code>lsblk</code> montre quel disque le porte. <code>qm config 105</code> donne les tailles : compare, et tu sauras lequel est scsi1.', 'Deux étages à agrandir, dans l\'ordre : le disque virtuel d\'abord (Proxmox), le système de fichiers ensuite (dans la machine). Le second ne se fait pas tout seul.', 'Côté Proxmox : Matériel, ligne Disque dur (scsi1), Action disque, Redimensionner, 10. Côté machine : <code>lsblk</code> affiche maintenant 20G pour sdb, mais <code>df -h</code> n\'a pas bougé.', '<code>qm disk resize 105 scsi1 +10G</code> ajoute 10 Gio au second disque. Dans la machine, <code>sudo resize2fs /dev/sdb</code> étend le système de fichiers. Puis <code>echo "test" > /srv/photos/essai.txt</code> écrit le fichier de preuve.'],
  solutionSteps: ['105, Matériel, Disque dur (scsi1), Action disque, Redimensionner : 10.', 'Console de la 105 : <code>sudo resize2fs /dev/sdb</code>, puis <code>df -h /srv</code>.', '<code>echo "test" > /srv/photos/essai.txt</code>', 'Résumé, Notes.'],
  solution: { poste: S4 }, solve: L => replay(L, S4) },
// ======================================================================= 5
{ id: 'btsvirtu-5', n: 5, t0: day(10), title: 'Un réseau sous cloche', level: 'Intermédiaire', mins: 22, tag: 'Réseau virtuel',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 'c:pve',
  prep(L, H) { const net = ip => `auto lo\niface lo inet loopback\n\nauto ens18\niface ens18 inet static\n  address ${ip}/24\n  gateway 10.10.20.1\n`; H.addVm(L, 120, 'caisse-copie', { mem: 2048, cores: 1, os: H.debian('caisse', { agent: true, web: '<h1>Caisse de la boutique</h1>', net: net('10.10.20.40') }), conf: { tags: 'maquette', description: 'Copie du serveur de caisse, noms de clients remplacés. ATTENTION : même adresse que la vraie caisse (10.10.20.40).' } }); H.addVm(L, 121, 'poste-caisse', { mem: 1024, cores: 1, os: H.debian('poste-caisse', { agent: true, net: net('10.10.20.41') }), conf: { tags: 'maquette' } }); },
  brief: `<p>Ondalis, le prestataire, veut tester une mise à jour du serveur de caisse. Quentin a préparé une <b>copie</b> : la machine <b>120</b>. Elle a gardé l'adresse de la vraie caisse, <code>10.10.20.40</code>. Si elle démarre sur le réseau d'Aurora, deux machines porteront la même adresse, et la boutique ne pourra plus encaisser.</p>
  <p>Monte un réseau séparé, puis prouve qu'il l'est :</p><ul><li>un pont <b>vmbr1</b>, sans port physique, avec un commentaire ;</li><li>la 120 et la 121 (poste-caisse) branchées dessus <b>avant</b> d'être allumées ;</li><li>depuis la 121, la caisse répond ;</li><li>depuis la 121, la passerelle du réseau d'Aurora (<code>10.10.20.1</code>) ne répond pas.</li></ul>
  <p>Les tests se font dans la <b>Console</b> de la machine 121 : elle n'a plus aucun autre accès, c'est le but.</p>${pw}`,
  objectives: [
    { t: 'Le pont vmbr1 existe, sans port physique, et sa configuration est appliquée', c: L => { const b = A.bridge(L, 'vmbr1'); return !!b && !b.ports; } },
    { t: 'La 120 est branchée sur vmbr1', c: L => A.net(L, 120).bridge === 'vmbr1' },
    { t: 'La 121 est branchée sur vmbr1', c: L => A.net(L, 121).bridge === 'vmbr1' },
    { t: 'Les deux machines tournent, sans adresse en double sur le réseau d\'Aurora', c: L => runs(L, 120) && runs(L, 121) && !X.conflict(L, A.g(L, 120)).length },
    { t: 'Preuve 1 : depuis la 121, la caisse 10.10.20.40 répond au ping', c: L => A.net(L, 120).bridge === 'vmbr1' && A.ev(L, 'ping', e => e.on === 'vm:121' && e.ip === '10.10.20.40' && e.ok) && A.reach(L, 121, '10.10.20.40') },
    { t: 'Preuve 2 : depuis la 121, la passerelle 10.10.20.1 ne répond pas', c: L => A.ev(L, 'ping', e => e.on === 'vm:121' && e.ip === '10.10.20.1' && !e.ok) },
  ],
  hints: ['Un pont est un switch virtuel. Il se crée sur le serveur, pas sur une machine : clique pve-labo dans l\'arbre, puis Réseau.', 'Créer, Pont Linux (bridge). Laisse vide « Ports du pont » : aucun câble vers l\'extérieur. Tant que tu n\'as pas cliqué <b>Appliquer la configuration</b>, le pont n\'existe pas vraiment.', 'Pour chaque machine : Matériel, ligne Carte réseau (net0), Éditer, Pont (bridge) : vmbr1. Seulement ensuite, Démarrer.', `Dans la Console de la 121, connecte-toi (<code>alternant</code>, <code>${PW}</code>). <code>ping -c 2 10.10.20.40</code> envoie deux essais à la caisse : elle répond. <code>ping -c 2 10.10.20.1</code> essaie la passerelle : « Destination Host Unreachable » est ici la bonne réponse.`],
  solutionSteps: ['pve-labo, Réseau, Créer, Pont Linux (bridge) : vmbr1, sans port, commentaire « Maquettes ». Créer.', 'Appliquer la configuration.', '120 et 121, Matériel, Carte réseau (net0), Éditer : vmbr1.', 'Démarrer les deux machines.', 'Console de la 121 : <code>ping -c 2 10.10.20.40</code>, puis <code>ping -c 2 10.10.20.1</code>.'],
  solve: L => { X.addBridge(L, { if: 'vmbr1', cmt: 'Maquettes, isolé' }); X.applyNet(L); [120, 121].forEach(i => { const g = A.g(L, i); X.run(L, ['qm', 'set', String(i), '--net0', g.conf.net0.replace('vmbr0', 'vmbr1')]); X.run(L, `qm start ${i}`); }); X.guestExec(L, A.g(L, 121), ['ping', '-c', '2', '10.10.20.40']); X.guestExec(L, A.g(L, 121), ['ping', '-c', '2', '10.10.20.1']); } },
// ======================================================================= 6
{ id: 'btsvirtu-6', n: 6, t0: day(15), title: 'La mise à jour qui tourne mal', level: 'Intermédiaire', mins: 20, tag: 'Instantanés',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 't:poste',
  prep(L) { const g = L.pve.guests[101]; X.run(L, ['qm', 'snapshot', '101', 'essai-2026', '--description', 'test de Sofiane']); g.snaps[0].t = L.clock - 86400 * 126; g.snaps[0].grow = 6.4; g.os.upg = { pk: [['nginx', '1.30.1-1~trixie', '1.26.3-3+deb13u2'], ['openssl', '3.5.5-1~deb13u3', '3.5.5-1~deb13u2'], ['tzdata', '2027a-0+deb13u1', '2026b-0+deb13u1']], breaks: 'nginx: [emerg] module "/usr/lib/nginx/modules/ngx_aurora_theme.so" version 1026003 instead of 1030001 in /etc/nginx/modules-enabled/60-aurora-theme.conf:1' }; L.pve.tasks.pop(); },
  brief: `<p>Sofiane doit mettre à jour l'intranet de test, machine <b>101</b>, adresse <code>10.10.20.151</code>. Il se méfie : la page utilise un module fait maison, une fonction ajoutée à nginx. À toi de protéger l'essai.</p>
  <ul><li>Prends un instantané nommé <code>avant-maj</code>.</li><li>Lance la mise à jour dans la machine : <code>sudo apt update</code>, puis <code>sudo apt upgrade</code>.</li><li>Vérifie le site depuis ton poste avec <code>curl</code>, et trouve ce qui ne va pas.</li><li>Reviens en arrière. Le site doit répondre de nouveau.</li><li>Un vieil instantané traîne depuis octobre et grossit chaque jour. Supprime-le. Garde <code>avant-maj</code> : Sofiane refera l'essai demain.</li></ul>${both}${pw}`,
  objectives: [
    { t: 'L\'instantané avant-maj a été pris avant la mise à jour', c: L => A.ev(L, 'snapshot', e => e.id === 101 && e.name === 'avant-maj' && e.drift === 0) && A.g(L, 101).snaps.some(s => s.name === 'avant-maj') },
    { t: 'La mise à jour a été lancée dans la machine', c: L => A.ev(L, 'upgrade', e => e.id === 101) },
    { t: 'La panne a été constatée (site muet, ou état du service nginx)', c: L => { const m = e => e.t === 'upgrade'; return after(L, 'curl', e => !e.ok, m) || after(L, 'svcstatus', e => e.s === 'nginx', m); } },
    { t: 'La machine est revenue à avant-maj et tourne', c: L => A.ev(L, 'rollback', e => e.id === 101 && e.name === 'avant-maj') && runs(L, 101) && A.web(L, 101) },
    { t: 'Le site répond de nouveau, vérifié avec curl', c: L => after(L, 'curl', e => e.ok && e.id === 101, e => e.t === 'rollback') && A.web(L, 101) },
    { t: 'Le vieil instantané est supprimé, avant-maj est gardé', c: L => { const s = A.g(L, 101).snaps.map(x => x.name); return !s.includes('essai-2026') && s.includes('avant-maj'); } },
  ],
  hints: ['L\'ordre fait tout : instantané, mise à jour, constat, retour. Page Instantanés de la 101, ou <code>qm snapshot</code>.', 'Après la mise à jour, compare <code>curl http://10.10.20.151</code> et, dans la machine, <code>systemctl status nginx</code>. La dernière ligne donne la cause.', 'Après un retour en arrière sans mémoire vive, la machine est <b>éteinte</b> : pense à la démarrer. Puis refais le même <code>curl</code> qu\'avant.', 'Sur pve-labo : <code>qm snapshot 101 avant-maj</code> prend l\'instantané, <code>qm rollback 101 avant-maj --start 1</code> revient en arrière et démarre la machine, <code>qm delsnapshot 101 essai-2026</code> supprime le vieil instantané sans toucher à l\'état actuel.'],
  solutionSteps: ['101, Instantanés, Créer un instantané : avant-maj.', 'Console de la 101 : <code>sudo apt update</code>, <code>sudo apt upgrade</code>, puis <code>systemctl status nginx</code>.', 'Instantanés, avant-maj, Retour en arrière, puis Démarrer.', 'Instantanés, essai-2026, Supprimer.', 'Terminal poste : <code>curl http://10.10.20.151</code>.'],
  solution: { poste: S6 }, solve: L => replay(L, S6) },
// ======================================================================= 7
{ id: 'btsvirtu-7', n: 7, t0: day(17), title: 'Trois sites, un seul moule', level: 'Avancé', mins: 28, tag: 'Modèle et clones',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 'c:pve',
  prep(L, H) { const g = model(L, H, { mem: 65536 }); X.run(L, ['qm', 'snapshot', '900', 'propre', '--description', 'juste après l\'installation']); g.snaps[0].t = L.clock - 86400 * 9; L.pve.tasks.pop(); },
  brief: `<p>Trois développeurs veulent chacun un serveur identique, cet après-midi. Installer trois fois Debian prendrait la journée. Quentin a préparé la machine <b>900</b> (modele-debian), mais il est parti avant la fin. Il a laissé un mot : « Bizarre, elle ne démarre pas. »</p>
  <p><b>Attendu</b></p><ul><li>la 900 devient un <b>modèle</b>, avec une mémoire raisonnable (2048 Mio) ;</li><li>deux <b>clones liés</b>, allumés : <b>131</b> site-a et <b>132</b> site-b ;</li><li>un <b>clone intégral</b>, éteint : <b>133</b> site-c. Son développeur l'emportera sur un autre serveur ;</li><li>dans la 131 et la 132 : le bon nom de machine, et des clés SSH à elles.</li></ul>
  <p>Corrige la 900 <b>avant</b> de la convertir. Ensuite, elle est figée.</p>${both}${pw}`,
  objectives: [
    { t: 'La 900 est un modèle, avec 4 Gio de mémoire au plus', c: L => A.g(L, 900).tpl && A.mem(L, 900) <= 4096 },
    { t: '131 site-a et 132 site-b sont des clones liés du modèle', c: L => [[131, 'site-a'], [132, 'site-b']].every(([i, n]) => { const g = A.g(L, i); return !!g && g.conf.name === n && g.src && g.src.id === 900 && !g.src.full; }) },
    { t: '133 site-c est un clone intégral, éteint', c: L => { const g = A.g(L, 133); return !!g && g.conf.name === 'site-c' && !!g.src && g.src.id === 900 && g.src.full && g.status === 'stopped'; } },
    { t: 'La 131 et la 132 tournent, avec deux adresses différentes', c: L => runs(L, 131) && runs(L, 132) && A.ip(L, 131) !== A.ip(L, 132) },
    { t: 'Chacune porte son nom à l\'intérieur : site-a, site-b', c: L => !!os(L, 131) && !!os(L, 132) && os(L, 131).host === 'site-a' && os(L, 132).host === 'site-b' },
    { t: 'Chacune a ses propres clés SSH', c: L => { const a = os(L, 131), b = os(L, 132), m = os(L, 900); return !!a && !!b && [a, b].every(o => o.hk !== m.hk && o.fs['/etc/ssh/ssh_host_ed25519_key.pub']) && a.hk !== b.hk; } },
  ],
  hints: ['Lis d\'abord la fiche de la 900 : une valeur est absurde pour un serveur de 32 Gio. Essaie de la démarrer si tu veux voir le message.', 'Une machine avec un instantané ne se convertit pas en modèle. Supprime-le, puis Plus, Convertir en modèle.', 'Clone lié ou intégral se choisit dans la fenêtre Cloner, case Mode. Au terminal, un clone de modèle est lié par défaut ; <code>--full 1</code> demande une copie complète.', 'Dans chaque clone : <code>sudo hostnamectl set-hostname site-a</code> change le nom. <code>sudo sed -i "s/modele-debian/site-a/g" /etc/hosts</code> le corrige dans le carnet d\'adresses. <code>sudo rm /etc/ssh/ssh_host_*</code> supprime les clés copiées, puis <code>sudo dpkg-reconfigure openssh-server</code> en fabrique de neuves.'],
  solutionSteps: ['900 : Matériel, Mémoire, 2048. Instantanés, propre, Supprimer. Plus, Convertir en modèle.', '900, Plus, Cloner : 131 site-a en Clone lié, 132 site-b en Clone lié, 133 site-c en Clone intégral.', 'Démarrer la 131 et la 132.', 'Console de chacune : changer le nom, corriger /etc/hosts, refaire les clés SSH.'],
  solution: { poste: S7 }, solve: L => replay(L, S7) },
// ======================================================================= 8
{ id: 'btsvirtu-8', n: 8, t0: day(24), title: 'La maquette de la billetterie', level: 'Avancé', mins: 45, tag: 'Synthèse',
  routers: { poste: {} }, consoles: ['pve'], firstWindow: 'c:pve',
  prep(L, H) { model(L, H); X.run(L, 'qm template 900'); X.addBridge(L, { if: 'vmbr1', cmt: 'Maquettes, isolé' }); X.applyNet(L); L.pve.tasks.splice(-2); },
  brief: `<p><b>Expression de besoins, signée Karim, DSI</b></p><p>« La billetterie change de logiciel au printemps. Avant de signer, je veux le voir tourner sur une maquette. Deux serveurs : le <b>site</b>, que les postes d'Aurora peuvent ouvrir, et la <b>base de données</b>, que seul le site peut joindre. Quentin fournira les billets de test, sans aucun vrai client. Je veux pouvoir revenir à l'état de départ après chaque essai. »</p>
  <p><b>Spécifications</b></p><div class="tscroll"><table><thead><tr><th></th><th>bil-web (141)</th><th>bil-bdd (142)</th></tr></thead><tbody><tr><td>Origine</td><td>clone du modèle 900</td><td>clone du modèle 900</td></tr><tr><td>Ressources</td><td>2 cœurs, 2048 Mio</td><td>1 cœur, 2048 Mio</td></tr><tr><td>net0 (ens18)</td><td>vmbr0, DHCP</td><td>vmbr1, 192.168.50.20/24</td></tr><tr><td>net1 (ens19)</td><td>vmbr1, 192.168.50.10/24</td><td>aucune</td></tr><tr><td>Logiciel</td><td>nginx</td><td>mariadb-server</td></tr><tr><td>Démarrage</td><td>ordre 2</td><td>ordre 1</td></tr></tbody></table></div>
  <p>À la fin : un instantané <code>recette</code> sur chacune, et une note qui dit à quoi elle sert, pour qui, et jusqu'à quand. Le pont isolé <b>vmbr1</b> existe déjà.</p>
  <p>Conseil de Quentin : la base a besoin d'internet <b>une fois</b>, pour installer son logiciel. Mets-la sous cloche après. Si la maquette devait durer, on referait aussi les clés SSH des clones, comme en mission 7.</p>${pw}
  <p>Une adresse fixe s'écrit dans un fichier. Exemple pour ens19 :</p><pre class="cfgx bvm-cfg">printf 'auto ens19\\niface ens19 inet static\\n  address 192.168.50.10/24\\n' | sudo tee /etc/network/interfaces.d/ens19</pre><p><code>printf</code> écrit le texte, et chaque <code>\\n</code> passe à la ligne. <code>sudo tee</code> le range dans le fichier, avec les droits d'administrateur.</p><p>Pour la base, remplace tout le fichier <code>/etc/network/interfaces</code> de la même façon, avec ens18 et son adresse.</p>`,
  objectives: [
    { t: 'bil-web (141) et bil-bdd (142) sont des clones du modèle, aux ressources demandées', c: L => [[141, 'bil-web', 2], [142, 'bil-bdd', 1]].every(([i, n, c]) => { const g = A.g(L, i); return !!g && g.conf.name === n && !!g.src && g.src.id === 900 && A.cores(L, i) === c && A.mem(L, i) === 2048; }) },
    { t: 'Chaque machine porte son nom à l\'intérieur', c: L => !!os(L, 141) && !!os(L, 142) && os(L, 141).host === 'bil-web' && os(L, 142).host === 'bil-bdd' },
    { t: 'nginx tourne sur bil-web, et sa page s\'ouvre depuis ton poste', c: L => A.web(L, 141) && A.ev(L, 'curl', e => e.on === 'poste' && e.ok && e.id === 141) },
    { t: 'MariaDB tourne sur bil-bdd', c: L => { const o = os(L, 142); return runs(L, 142) && !!o.svc.mariadb && !!o.svc.mariadb.on; } },
    { t: 'bil-bdd n\'est que sur vmbr1 : ni ton poste ni le serveur ne la joignent', c: L => { const g = A.g(L, 142); return !!g && runs(L, 142) && X.netKeys(g.conf).every(k => A.net(L, 142, k).bridge === 'vmbr1') && !A.reach(L, 'poste', '192.168.50.20') && !A.reach(L, 'pve', '192.168.50.20'); } },
    { t: 'Test de recette : bil-web joint la base en 192.168.50.20', c: L => !!A.g(L, 141) && runs(L, 141) && A.reach(L, 141, '192.168.50.20') && A.ev(L, 'ping', e => e.on === 'vm:141' && e.ip === '192.168.50.20' && e.ok) },
    { t: 'La base démarre avant le site (ordre 1, puis 2)', c: L => [141, 142].every(i => A.g(L, i)) && /order=2/.test(A.g(L, 141).conf.startup || '') && /order=1(\D|$)/.test(A.g(L, 142).conf.startup || '') },
    { t: 'Les deux machines ont une note et un instantané recette', c: L => [141, 142].every(i => A.g(L, i) && note(L, i, 25) && A.g(L, i).snaps.some(s => s.name === 'recette')) },
  ],
  hints: ['Découpe : cloner, régler le matériel, démarrer, configurer chaque machine de l\'intérieur, isoler la base, tester, documenter, prendre les instantanés. Ne prends l\'instantané qu\'à la fin, quand tout marche.', 'bil-web a besoin de deux cartes : Matériel, Ajouter, Carte réseau, pont vmbr1. bil-bdd garde une seule carte, d\'abord sur vmbr0 pour installer, puis sur vmbr1.', 'Après avoir écrit l\'adresse de bil-web : <code>sudo ifup ens19</code> allume la carte. Pour bil-bdd : écris l\'adresse, change le pont de net0, puis redémarre la machine. Si la base ne répond pas, ouvre sa Console et tape <code>ip a</code>.', 'Sur pve-labo : <code>qm clone 900 141 --name bil-web</code> crée le clone, <code>qm set 141 --cores 2 --net1 virtio,bridge=vmbr1 --startup order=2</code> règle son matériel. Pour la base : <code>qm set 142 --net0 virtio,bridge=vmbr1</code> la déplace sur le pont isolé, <code>qm reboot 142</code> relance avec sa nouvelle adresse, <code>qm snapshot 142 recette</code> fige l\'état de départ.'],
  solutionSteps: ['900, Plus, Cloner : 141 bil-web et 142 bil-bdd.', '141 : Processeurs à 2 cœurs, Ajouter une carte réseau sur vmbr1. Options, Ordonnancement : 2 pour la 141, 1 pour la 142.', 'Démarrer. Dans bil-web : nom, nginx, adresse de ens19, <code>sudo ifup ens19</code>.', 'Dans bil-bdd : nom, mariadb-server, adresse fixe de ens18.', '142, Matériel, Carte réseau : vmbr1, puis Redémarrer.', 'Tests : <code>curl</code> depuis le poste, <code>ping -c 2 192.168.50.20</code> depuis bil-web.', 'Notes, puis un instantané recette sur chacune.'],
  solution: { poste: S8 }, solve: L => replay(L, S8) },
];
X.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
