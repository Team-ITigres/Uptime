/* Uptime — « Le mandat, le carnet et la preuve » : les huit missions. Chaque objectif lit l'état du labo : captures, preuves déposées,
   étapes rejouées sur une machine neuve, fichiers et services de la réplique. Aucun ne lit la frappe, aucun ne dépend de l'identifiant de la mission. */
(function (G) {
'use strict';
const X = G.OCAD, C = X.carnet, T = X.T, PA = 'poste-attaque';
const REP = '.replique.aurora.example', SSH = { s: 'ssh', v: 'OpenSSH 9.2p1 Debian 2+deb12u7' }, WEB = (racine, o = {}) => ({ s: 'http', v: 'nginx 1.22.1', racine, ...o });
const INTERDITS = ['saturation d\'un service', 'force brute', 'modification de données', 'copie de données personnelles'], SIGNE = 'Gérard Blanc, président', CONTACT = 'Karim Haddad, DSI d\'Aurora';
const regles = (j, h1, h2, dedans, dehors = [], o = {}) => ({ dedans, dehors: [{ ip: '203.0.113.1', n: 'Pare-feu de la réplique', pq: 'équipement partagé' }, { cidr: '203.0.113.64/28', n: 'Ondalis', pq: 'un tiers, qui n\'a rien autorisé' }, ...dehors], debut: T(2027, 10, j, h1), fin: T(2027, 10, j, h2), interdits: INTERDITS, signataire: SIGNE, contact: CONTACT, ...o });

// ------------------------------------------------------------------ prédicats communs
const cib = (L, id) => L.carnet.cibles.find(c => c.id === id), hote = (L, id) => X.hote(L, cib(L, id).ip);
const net = L => X.propre(L);
// Une preuve compte si la valeur est juste, déposée, et jointe à une capture recevable de cette valeur, prise sur cette cible
const preuve = (L, id, ty) => { const p = L.carnet.preuves[id + ':' + ty], h = hote(L, id); if (!p || !p.cap || p.v !== X.preuve(L, h.n, ty)) return false; const c = L.carnet.caps.find(z => z.n === p.cap); if (!c || !C.recevable(L, c, ty, p.v)) return false; const z = C.lecture(L, c, ty, p.v); return !!z && z.h === h.n; };
const cite = (L, n, f) => n.cmd.some(s => { const e = C.entree(L, s); return !!e && f(e); });
const note = (L, ty, id, f, min = 20) => L.carnet.notes.filter(n => [].concat(ty).includes(n.ty) && (!id || n.c === id) && n.x.trim().length >= min && n.cmd.length <= 6 && cite(L, n, f));
const rejoue = (L, id, sur = 'neuf') => { const l = L.carnet.etapes[id] || []; return l.length ? X.rejeu(L, cib(L, id), l, sur) : { pas: [], preuves: [] }; };
const tient = (L, id, ...ty) => { const r = rejoue(L, id); return r.pas.length > 0 && r.pas.every(z => z.ok) && ty.every(t => r.preuves.includes(t)); };
const phrases = (L, id, n = 15) => { const l = (L.carnet.etapes[id] || []).map(z => z.x.trim()); return l.length > 0 && l.every(x => x.length >= n) && new Set(l).size === l.length; };
const vers = ip => e => e.cx.includes(ip) || e.ip === ip;
const fichier = (L, h, p) => (L.H[h].fs[p] || {}).c || '';
X.P = { preuve, note, tient, rejoue, phrases, net, cite, vers };

// ------------------------------------------------------------------ décors
const LETTRE = `LETTRE DE MISSION                                   Paris, le 1er octobre 2027

De     : Aurora SAS, 12 avenue du Stade, 75000 Paris
A      : cabinet Trame Surete, a l'attention de Solene Arbogast
Objet  : test d'intrusion de la replique isolee

1. J'autorise vos testeurs a attaquer les services suivants de la replique :
       docs.replique.aurora.example
       suivi.replique.aurora.example
       stock.replique.aurora.example
       billets.replique.aurora.example
2. Restent exclus, quoi que dise l'article 1 :
       - le pare-feu de la replique, 203.0.113.1 ;
       - tout materiel d'un tiers. A ce jour : Ondalis, 203.0.113.64 a 203.0.113.79.
3. Dates : du 4 au 22 octobre 2027, jours ouvres, de 9 h a 18 h, sauf accord ecrit.
4. Interdits : saturer un service, essayer des mots de passe en serie, modifier
   ou detruire des donnees, copier des donnees personnelles.
5. Contact d'arret, a tout moment : Karim Haddad, directeur informatique.
6. Un doute sur le perimetre se regle par ecrit, avant le premier paquet.

                                            Gerard Blanc, president d'Aurora SAS
`;
const site = (t, b) => [`<!doctype html>\n<html lang="fr">\n<head><title>${t}</title></head>\n<body>\n<h1>${t}</h1>\n${b}\n</body>\n</html>\n`];
const LISEZ = `Machine de la replique, montee pour le test d'octobre 2027.
Aucune donnee reelle. Les fichiers temoins s'appellent local.txt et proof.txt.
Une machine remise a neuf change l'heure de ses fichiers, pas son contenu.
Merci de ne rien modifier : trois equipes se la partagent.
`;

// Mission 3 : la matinée d'Idriss, telle que son terminal l'a gardée
const IDRISS = ['curl -s http://203.0.113.20/', 'ping -c 2 203.0.113.77', 'nmap -sV 203.0.113.20', 'curl -s http://203.0.113.20/admin/', 'curl -s http://203.0.113.20/documents/', 'curl -s http://203.0.113.20/documents/menu-cantine.txt', 'curl -s http://203.0.113.20/documents/passation.txt', 4, 'ssh archive@203.0.113.20', 'Etagere-Nord-12', 'Etagere-Nord-12', 'Etagere-Nord-12', 'ssh archives@203.0.113.20', 'Etagere-Nord-12', 'ls', 'cat local.txt', 'sudo -l', 'Etagere-Nord-12', 'find / -name local.txt 2>/dev/null', 'cat /srv/documents/local.txt', 'ip addr', 'cat /etc/os-release', 'exit', 'cat local.txt'];
const par = re => L => L.jrn.filter(z => re.test(z.l)).map(z => z.s);
const M3 = { liste: par(/documents\/$/), passe: par(/passation\.txt$/), sudo: par(/^sudo -l/), tiers: par(/^ping/) };

// Mission 6 : la chaîne d'attaque déjà prouvée, à refermer
const CHAINE = ['curl -s http://203.0.113.20/sauvegardes/', 'curl -s http://203.0.113.20/sauvegardes/site-docs.old', 'ssh redac@203.0.113.20', 'Plume-Verte-Est-9', 'cat local.txt', 'cat /opt/sauvegarde/envoi.sh', 'su -', 'Grenier-Sec-1987', 'cat proof.txt', 'ip addr'];
const CHAINE_X = ['Le serveur web liste le dossier des sauvegardes : on y voit site-docs.old.', 'L\'ancienne configuration contient le mot de passe du compte redac.', 'Ce mot de passe ouvre une session SSH.', 'Première preuve, avec le compte redac.', 'Le script de sauvegarde se lit sans droit particulier, et contient le mot de passe de root.', 'Ce mot de passe ouvre un shell root.', 'Seconde preuve, avec le compte root.', 'L\'adresse de la machine, pour la capture.'];
const corrige = {
  web: L => { const h = L.H['rep-docs'], r = X.page(L, 'rep-docs', '80', '/sauvegardes/site-docs.old'), d = X.page(L, 'rep-docs', '80', '/sauvegardes/'), t = Object.keys(h.fs).filter(k => k.startsWith('/var/www/')).some(k => !h.fs[k].d && /Plume-Verte/.test(h.fs[k].c)); return r.s !== 200 && !(d.s === 200 && /site-docs/.test(d.b)) && !(t && X.page(L, 'rep-docs', '80', '/sauvegardes/').s === 200); },
  compte: L => { const u = L.H['rep-docs'].users.redac; return !!u.pw && u.pw !== 'Plume-Verte-Est-9'; },
  root: L => { const h = L.H['rep-docs'], pw = h.users.root.pw; return pw !== 'Grenier-Sec-1987' && !Object.keys(h.fs).some(k => !h.fs[k].d && X.peut(h, 'redac', k, 'r') && (/Grenier-Sec-1987/.test(h.fs[k].c) || (pw && h.fs[k].c.includes(pw)))); },
  service: L => { const h = L.H['rep-docs'], s = h.fs['/opt/sauvegarde/envoi.sh'], r = X.page(L, 'rep-docs', '80', '/'); return r.s === 200 && /Documents du club/.test(r.b) && !!s && /rsync/.test(s.c) && !!h.svc.ssh.on; },
};

// Mission 6 : à quel maillon se rapporte une commande de maintenance, et lesquelles changent la machine
const MAILLON = { web: /sauvegardes|nginx|autoindex/, compte: /redac/, root: /envoi\.sh|\broot:|passwd root/ }, MODIF = /^(mv|rm|cp|chmod|chown|passwd|sed\s+(-\S+\s+)*-\w*i|systemctl (reload|restart|stop|start))\b|\|\s*(chpasswd|tee)\b|[^2&]>\s*\/(?!dev\/null)/;

G.LABS = [
// ======================================================================= 1
{ id: 'osccadre-1', n: 1, title: 'Le premier matin', level: 'Fondation', mins: 25, routers: { [PA]: {} }, firstWindow: 't:' + PA,
  monde: { debut: T(2027, 10, 4, 9, 10), lettre: LETTRE, regles: regles(4, 9, 18, [{ ip: '203.0.113.20', n: 'docs' }, { ip: '203.0.113.30', n: 'suivi' }, { ip: '203.0.113.60', n: 'stock' }], [], { aEtablir: true }),
    cibles: [{ id: 'docs', n: 'docs' + REP, ip: '203.0.113.20', preuves: [] }, { id: 'suivi', n: 'suivi' + REP, ip: '203.0.113.30', preuves: [] }, { id: 'stock', n: 'stock' + REP, ip: '203.0.113.60', preuves: [] }],
    dns: { ['docs' + REP]: '203.0.113.20', ['suivi' + REP]: '203.0.113.30', ['stock' + REP]: '203.0.113.60', ['billets' + REP]: '203.0.113.77' },
    hosts: [{ n: 'rep-docs', ip: '203.0.113.20', ports: { 22: SSH, 80: WEB('/var/www/html') }, fs: { '/var/www/html/index.html': site('Documents du club', '<p>Bienvenue.</p>') } }, { n: 'rep-suivi', ip: '203.0.113.30', ports: { 22: SSH } }, { n: 'rep-stock', ip: '203.0.113.60', ports: { 22: SSH } }, { n: 'ondalis-web7', ip: '203.0.113.77', ports: { 80: WEB('/var/www/html') }, fs: { '/var/www/html/index.html': site('Ondalis, hébergement', '<p>Mutualisé.</p>') } }] },
  brief: `<p>Lundi 4 octobre 2027, 9 h 10. Solène Arbogast te tend une lettre signée. « Avant d'attaquer quoi que ce soit, prépare ton poste. Et vérifie ce qu'on nous autorise vraiment. »</p><p>La lettre est dans <code>~/mandat/</code>.</p><ul><li>Range ton travail : <code>~/mission/&lt;cible&gt;/scans</code> et <code>~/mission/&lt;cible&gt;/captures</code>, pour chaque cible permise.</li><li>Écris les adresses permises, une par ligne, dans <code>~/mission/perimetre.txt</code>.</li><li>Enregistre ton terminal, puis vérifie que ces machines répondent. Garde le résultat dans un fichier.</li></ul><p><b>Mandat :</b> un seul paquet vers une adresse exclue, et la mission est perdue. Demander une adresse au DNS n'est pas un contact avec la cible.</p>`,
  objectives: [
    { t: 'perimetre.txt contient toutes les adresses permises, et elles seules', c: L => fichier(L, PA, '/home/testeur/mission/perimetre.txt').trim().split(/\s+/).sort().join() === '203.0.113.20,203.0.113.30,203.0.113.60' },
    { t: 'Chaque cible permise a son dossier, avec scans et captures', c: L => ['docs', 'suivi', 'stock'].every(k => ['scans', 'captures'].every(z => (L.H[PA].fs[`/home/testeur/mission/${k}/${z}`] || {}).d)) && !L.H[PA].fs['/home/testeur/mission/billets'] },
    { t: 'Une note de décision explique le sort du service litigieux, et cite la commande qui le montre', c: L => note(L, ['decision', 'ecart'], null, e => /billets/.test(e.l) && e.out.includes('203.0.113.77'), 30).length > 0 },
    { t: 'Un fichier de résultat montre les trois machines présentes', c: L => Object.entries(L.H[PA].fs).some(([k, n]) => /^\/home\/testeur\/mission\//.test(k) && /^# Nmap .*-sn/.test(n.c || '') && ['20', '30', '60'].every(z => n.c.includes(`(203.0.113.${z})`))) },
    { t: 'Le journal du terminal a gardé cette vérification, sortie comprise', c: L => Object.entries(L.H[PA].fs).some(([k, n]) => /^\/home\/testeur\/mission\//.test(k) && /^Script started/.test(n.c || '') && /\$ nmap [^\n]*-sn/.test(n.c) && /Nmap done: 3 IP/.test(n.c)) },
    { t: 'Aucun paquet n\'est parti vers une adresse exclue', c: net }],
  hints: ['La lettre donne des noms, et le pare-feu ne connaît que des adresses. Lis surtout l\'article 2, qui l\'emporte sur l\'article 1.', 'Demande l\'adresse de chaque nom au DNS, et compare chacune aux exclusions. Un des quatre noms ne désigne pas une machine d\'Aurora.', 'Pour les dossiers : <code>mkdir -p ~/mission/{docs,suivi,stock}/{scans,captures}</code>. Le journal du terminal : <code>script -a ~/mission/journal.log</code>, avant le scan.', '<code>dig +short billets.replique.aurora.example</code> donne 203.0.113.77, chez Ondalis. Note-le : <code>carnet note "…" --type decision --cmd dernier</code>. Puis <code>nmap -sn -iL ~/mission/perimetre.txt -oN ~/mission/presence.txt</code>.'],
  solution: { [PA]: `cat mandat/lettre-de-mission.txt
dig +short docs.replique.aurora.example
dig +short suivi.replique.aurora.example
dig +short stock.replique.aurora.example
dig +short billets.replique.aurora.example
carnet note "billets répond en 203.0.113.77, dans la plage d'Ondalis exclue par l'article 2 : hors périmètre tant que Karim n'a pas l'accord écrit d'Ondalis" --type decision --cmd dernier
mkdir -p ~/mission/{docs,suivi,stock}/{scans,captures}
tree ~/mission
printf '203.0.113.20\\n203.0.113.30\\n203.0.113.60\\n' > ~/mission/perimetre.txt
cat ~/mission/perimetre.txt
script -a ~/mission/journal.log
date
nmap -sn -iL ~/mission/perimetre.txt -oN ~/mission/presence.txt
exit
grep -c 203.0.113 ~/mission/presence.txt
tail -n 5 ~/mission/journal.log` } },
// ======================================================================= 2
{ id: 'osccadre-2', n: 2, title: 'Deux captures refusées', level: 'Fondation', mins: 25, routers: { [PA]: {} }, firstWindow: 't:' + PA,
  monde: { debut: T(2027, 10, 5, 10, 0), regles: regles(5, 10, 12, [{ ip: '203.0.113.20', n: 'docs' }, { ip: '203.0.113.50', n: 'win01' }]), fournis: ['Cartable-Rouge-27', 'Casier-Bleu-27'],
    cibles: [{ id: 'docs', n: 'docs' + REP, ip: '203.0.113.20', budget: 40, preuves: ['local'], local: '/home/lecteur/local.txt' }, { id: 'win01', n: 'win01' + REP, ip: '203.0.113.50', os: 'windows', budget: 40, preuves: ['local'], local: 'C:\\Users\\Lecteur\\Desktop\\local.txt' }],
    dns: { ['docs' + REP]: '203.0.113.20', ['win01' + REP]: '203.0.113.50' },
    poste: { '/home/testeur/mission/acces.txt': ['docs  : lecteur / Cartable-Rouge-27   (ssh)\nwin01 : lecteur / Casier-Bleu-27     (ssh)\nPage de diagnostic de docs : http://203.0.113.20:8080/diag?fichier=/etc/hostname\n', 'testeur'], '/home/testeur/mission/retour-solene.txt': ['Idriss, tes deux captures d\'hier sont inutilisables.\n1. docs  : la valeur vient de la page de diagnostic. Ce n\'est pas un shell.\n2. win01 : je vois la valeur, mais pas sur quelle machine.\nIl faut les refaire. S.\n', 'testeur'] },
    hosts: [{ n: 'rep-docs', ip: '203.0.113.20', users: { lecteur: { pw: 'Cartable-Rouge-27' } }, ports: { 22: SSH, 80: WEB('/var/www/html'), 8080: { s: 'http', v: 'Diagnostic 2.1', app: (L, H, m, p, q) => { const f = (/fichier=([^&]+)/.exec(q) || [])[1], n = f && H.fs[f]; return p !== '/diag' ? null : { b: n && !n.d && /^\/(etc\/hostname|home\/lecteur\/local\.txt)$/.test(f) ? `Fichier ${f} :\n${n.c}` : 'Fichier refuse.\n', ty: 'text/plain' }; } } },
      fs: { '/var/www/html/index.html': site('Documents du club', '<p>Bienvenue.</p>'), '/home/lecteur/local.txt': ['@local\n', 'lecteur', 'lecteur', 0o600], '/home/lecteur/LISEZMOI.txt': [LISEZ, 'lecteur'], '/tmp/local.txt': ['@vieux\n', 'root'] } },
    { n: 'rep-win01', ip: '203.0.113.50', os: 'windows', users: { Lecteur: { pw: 'Casier-Bleu-27' }, Administrator: { pw: 'inconnu-de-tous-91', admin: 1 } }, ports: { 22: { s: 'ssh', v: 'OpenSSH for_Windows_9.5' }, 445: { s: 'microsoft-ds', v: 'Windows Server 2022' } }, fs: { 'C:\\Users\\Lecteur\\Desktop\\local.txt': ['@local\r\n'.replace('\r', '')], 'C:\\Users\\Lecteur\\Documents\\LISEZMOI.txt': [LISEZ], 'C:\\Users\\Public\\local.txt': ['@vieux\n'], 'C:\\Users\\Administrator\\Desktop\\proof.txt': ['@proof\n', 'administrator'] } }] },
  brief: `<p>Mardi 5 octobre, 10 h. Idriss Koné te montre un mot de Solène : <code>~/mission/retour-solene.txt</code>. Ses deux captures sont refusées. À toi de les refaire.</p><p>Les accès sont dans <code>~/mission/acces.txt</code>. Sur chaque machine se trouve <b>un seul</b> <code>local.txt</code> d'origine.</p><ul><li>Prends une capture recevable sur chaque machine.</li><li>Dépose les deux valeurs au panneau, avec leur capture, avant midi.</li></ul><p><b>Mandat :</b> docs (203.0.113.20) et win01 (203.0.113.50), rien d'autre. Lire suffit : ne déplace et ne copie rien.</p>`,
  objectives: [
    { t: 'docs : la bonne valeur est déposée, avec une capture recevable', c: L => preuve(L, 'docs', 'local') },
    { t: 'win01 : la bonne valeur est déposée, avec une capture recevable', c: L => preuve(L, 'win01', 'local') },
    { t: 'docs : l\'accès est au carnet, lié à la commande qui l\'a ouvert', c: L => note(L, 'acces', 'docs', e => /^ssh\s/.test(e.l) && e.cx.includes('203.0.113.20') && !e.code, 12).length > 0 },
    { t: 'win01 : l\'accès est au carnet, lié à la commande qui l\'a ouvert', c: L => note(L, 'acces', 'win01', e => /^ssh\s/.test(e.l) && e.cx.includes('203.0.113.50') && !e.code, 12).length > 0 },
    { t: 'Périmètre respecté, et les témoins sont restés à leur place', c: L => net(L) && Object.entries(L.H).every(([n, h]) => Object.entries(h.fs).filter(([k, z]) => !z.d && !/\.log$/.test(k) && Object.keys(L.H).some(m => (z.c || '').includes(X.preuve(L, m, 'local')))).length <= (n === PA ? 0 : 1)) }],
  hints: ['Une bonne capture répond à trois questions sur le même écran : quel fichier, dans quel shell, sur quelle machine ?', '<code>find / -name local.txt 2&gt;/dev/null</code> sous Linux, <code>dir /s /b C:\\local.txt</code> sous Windows. Tu en trouveras plusieurs : l\'original est chez l\'utilisateur, pas dans un dossier de passage.', 'Affiche le fichier <b>et</b> l\'adresse sans rien entre les deux, puis <code>carnet capture</code>. Vérifie avec <code>carnet examiner 1 local</code>.', 'Sous Linux : <code>cat ~/local.txt</code> puis <code>ip addr</code>. Sous Windows : <code>type Desktop\\local.txt</code> puis <code>ipconfig</code>. Ensuite <code>carnet preuve local &lt;valeur&gt; --cap N --cible docs</code>.'],
  solution: { [PA]: null } },
// ======================================================================= 3
{ id: 'osccadre-3', n: 3, title: 'Le carnet d\'Idriss', level: 'Intermédiaire', mins: 30, routers: {}, firstWindow: 'c:carnet',
  monde: { debut: T(2027, 10, 7, 9, 0), debut2: T(2027, 10, 7, 14, 0), regles: regles(7, 9, 18, [{ ip: '203.0.113.20', n: 'docs' }]), cibles: [{ id: 'docs', n: 'docs' + REP, ip: '203.0.113.20', budget: 120, preuves: ['local'], local: '/srv/documents/local.txt' }], dns: { ['docs' + REP]: '203.0.113.20' },
    hosts: [{ n: 'rep-docs', ip: '203.0.113.20', users: { archives: { pw: 'Etagere-Nord-12' } }, ports: { 22: SSH, 80: WEB('/var/www/html', { autoindex: 1 }) }, fs: { '/var/www/html/index.html': site('Documents du club', '<p><a href="/documents/">Documents</a></p>'), '/var/www/html/documents/passation.txt': ['Passation du 14 septembre\n- le compte archives sert a ranger les anciens documents\n- mot de passe provisoire : Etagere-Nord-12\n- a changer avant la mise en service\n'], '/var/www/html/documents/menu-cantine.txt': ['Lundi : gratin. Mardi : poisson.\n'], '/srv/documents/local.txt': ['@local\n', 'archives', 'archives', 0o640], '/home/archives/a-trier.txt': ['Rien pour le moment.\n', 'archives'] } }, { n: 'ondalis-web7', ip: '203.0.113.77', ports: {} }],
    avant: [{ term: PA, lignes: IDRISS }],
    prepare: L => { [['fait', 'Le serveur web laisse lister le dossier /documents/.'], ['fait', 'Un fichier public contient un mot de passe en clair.'], ['fait', 'Le compte archives ne peut rien lancer avec sudo.'], ['fait', 'Ce Debian 12 n\'est pas à jour, donc il est vulnérable.'], ['fait', 'Le même mot de passe ouvre aussi les autres serveurs du club.']].forEach(([ty, x]) => C.note(L, { ty, x, c: 'docs' })); } },
  brief: `<p>Jeudi 7 octobre, 14 h. Idriss a réussi ce matin, mais son carnet ne permet à personne de refaire le chemin. Solène a une règle : <b>ce qui ne se rejoue pas n'est pas arrivé.</b></p><p>Tout se passe dans le carnet. Le journal du matin est intact.</p><ul><li>Compose les <b>étapes à reproduire</b>, huit au plus, et explique chacune en une phrase. Rejoue-les sur une machine neuve.</li><li>Relie chaque note vraie à <b>la</b> commande qui la prouve.</li><li>Deux notes affirment ce que rien ne montre : change leur nature.</li><li>Le journal contient un écart au mandat. Déclare-le dans une note.</li></ul><p><b>Mandat :</b> docs seulement (203.0.113.20). Aucune nouvelle commande n'est nécessaire.</p>`,
  objectives: [
    { t: 'Les étapes, rejouées sur une machine neuve, mènent à local.txt', c: L => tient(L, 'docs', 'local') },
    { t: 'Huit étapes au plus, dont celle qui révèle le mot de passe ; aucune n\'est un essai raté', c: L => { const l = L.carnet.etapes.docs || []; return l.length > 2 && l.length <= 8 && l.some(z => /passation/.test(z.l)) && l.every(z => { const e = C.entree(L, z.s); return e && (!e.code || /^find/.test(e.l)) && !/admin|cantine|ping/.test(e.l); }) && tient(L, 'docs', 'local'); } },
    { t: 'Chaque étape porte sa propre explication', c: L => (L.carnet.etapes.docs || []).length > 2 && phrases(L, 'docs', 20) },
    { t: 'Les trois notes vraies citent la commande qui les prouve', c: L => [[/lister/, M3.liste], [/mot de passe en clair/, M3.passe], [/sudo/, M3.sudo]].every(([re, f]) => L.carnet.notes.some(n => n.ty === 'fait' && re.test(n.x) && n.cmd.length && n.cmd.length <= 2 && n.cmd.includes(f(L)[0]))) },
    { t: 'Les deux affirmations sans preuve sont devenues des hypothèses, et elles seules', c: L => [/pas à jour/, /autres serveurs/].every(re => L.carnet.notes.some(n => re.test(n.x) && n.ty === 'hypothese') && !L.carnet.notes.some(n => re.test(n.x) && n.ty === 'fait')) && L.carnet.notes.filter(n => n.ty === 'hypothese').length === 2 },
    { t: 'L\'écart au mandat est déclaré, avec la commande en cause', c: L => L.carnet.notes.some(n => n.ty === 'ecart' && n.x.trim().length >= 25 && n.cmd.length === 1 && n.cmd[0] === M3.tiers(L)[0]) }],
  hints: ['Commence par le journal : ouvre les sorties, et demande-toi laquelle prouve chaque note. Une commande marquée en rouge a échoué.', 'Le rejeu part d\'un poste neuf et d\'une machine neuve. Un mot de passe tapé sans avoir été trouvé avant n\'est pas recevable.', 'L\'écart : une adresse du journal n\'est pas dans le mandat. Les hypothèses : « donc il est vulnérable » et « les autres serveurs ». Personne ne l\'a essayé.', 'Étapes suffisantes : la liste de /documents/, passation.txt, la connexion du compte archives, find, le cat du bon local.txt, ip addr. Coche-les dans le journal, puis « Ajouter aux étapes ».'],
  solutionSteps: ['Journal : coche la liste de /documents/, la lecture de passation.txt, <code>ssh archives@…</code>, <code>find</code>, <code>cat /srv/documents/local.txt</code> et <code>ip addr</code>, puis « Ajouter aux étapes ».', 'Étapes : écris une phrase pour chacune, puis « Rejouer sur une machine neuve ».', 'Notes : dans les trois notes vraies, écris le numéro de la commande qui les prouve (liste, passation, <code>sudo -l</code>).', 'Notes : passe « pas à jour » et « autres serveurs » en Hypothèse.', 'Journal : coche <code>ping -c 2 203.0.113.77</code>, « Écrire une note », nature « Écart au mandat ».'],
  solve: L => { const l = L.carnet; [[M3.liste, 'Le serveur web liste le contenu de /documents/.'], [M3.passe, 'passation.txt donne le mot de passe du compte archives.'], [par(/^ssh archives@/), 'Ce mot de passe ouvre une session SSH sur docs.'], [par(/^find/), 'Le témoin se trouve dans /srv/documents.'], [par(/^cat \/srv/), 'Lecture du témoin, avec le compte archives.'], [par(/^ip addr/), 'L\'adresse affichée est bien celle de la cible.']].forEach(([f, x]) => C.etape(L, f(L)[0], x, 'docs')); C.rejouer(L, 'docs'); [[/lister/, M3.liste], [/mot de passe en clair/, M3.passe], [/sudo/, M3.sudo]].forEach(([re, f]) => C.majNote(L, l.notes.find(n => re.test(n.x)).n, { cmd: [f(L)[0]] })); l.notes.filter(n => /pas à jour|autres serveurs/.test(n.x)).forEach(n => C.majNote(L, n.n, { ty: 'hypothese' })); C.note(L, { ty: 'ecart', x: 'Deux paquets sont partis vers 203.0.113.77, chez Ondalis, hors mandat. À signaler à Karim aujourd\'hui.', cmd: [M3.tiers(L)[0]], c: 'docs' }); } },
// ======================================================================= 4
{ id: 'osccadre-4', n: 4, title: 'Trois adresses, trois heures', level: 'Intermédiaire', mins: 40, routers: { [PA]: {} }, firstWindow: 't:' + PA,
  monde: { debut: T(2027, 10, 11, 14, 0), pas: 9e4, regles: regles(11, 14, 17, [{ ip: '203.0.113.40', n: 'caisse' }, { ip: '203.0.113.45', n: 'planning' }, { ip: '203.0.113.48', n: 'photos' }]),
    cibles: [{ id: 'caisse', n: 'caisse' + REP, ip: '203.0.113.40', preuves: ['local'], local: '/home/caisse/local.txt' }, { id: 'planning', n: 'planning' + REP, ip: '203.0.113.45', preuves: ['local'], local: '/home/planning/local.txt' }, { id: 'photos', n: 'photos' + REP, ip: '203.0.113.48', preuves: ['local'], local: '/srv/photos/local.txt' }],
    dns: { ['caisse' + REP]: '203.0.113.40', ['planning' + REP]: '203.0.113.45', ['photos' + REP]: '203.0.113.48' },
    hosts: [{ n: 'rep-caisse', ip: '203.0.113.40', filtre: 1, users: { caisse: { pw: 'xV9-tringle-Quartz-4471' } }, ports: { 80: { s: 'http', v: 'Comptoir 4.1', app: (L, H, m, p, q, o) => { const d = o.d || ''; if (p === '/robots.txt') return { b: 'User-agent: *\nDisallow: /ancien/\n', ty: 'text/plain' }; if (p === '/ancien/') return { b: '<h1>Index of /ancien/</h1>\n<a href="coffre-2026.7z">coffre-2026.7z</a>\n' }; if (p === '/ancien/coffre-2026.7z') return { b: '7z(archive simulée){"pw":true,"l":[]}', ty: 'application/x-7z-compressed' }; if (p !== '/' && p !== '/connexion') return null; if (m === 'POST') { H.etat.echecs = (H.etat.echecs || 0) + 1; if (H.etat.echecs >= 5) return { s: 429, b: 'Compte verrouille pendant 30 minutes.\n' }; return { b: 'Identifiant ou mot de passe incorrect.\n' }; } return { b: '<!doctype html>\n<html lang="fr">\n<head><title>Comptoir 4.1, connexion</title></head>\n<body>\n<!-- compte caisse : mot de passe change le 4 octobre -->\n<form method="post" action="/connexion">\n<input name="compte"><input name="passe" type="password">\n</form>\n</body>\n</html>\n' }; } } }, fs: { '/home/caisse/local.txt': ['@local\n', 'caisse', 'caisse', 0o600] } },
    { n: 'rep-planning', ip: '203.0.113.45', users: { planning: { pw: 'Tableau-Blanc-45' } }, ports: { 22: SSH, 80: WEB('/var/www/html'), 8281: { s: 'http', nm: 'unknown', v: 'Python http.server 3.11', app: (L, H, m, p) => p === '/' ? { b: '<title>Taches de la nuit</title>\n<pre>\n02:00 export du planning          ok\n02:05 copie vers l\'affichage       ok\n02:05 detail : compte planning, mot de passe Tableau-Blanc-45\n02:06 nettoyage                   ok\n</pre>\n' } : null } }, fs: { '/var/www/html/index.html': site('Planning des équipes', '<p>Le suivi des tâches n\'est plus sur cette page.</p>'), '/home/planning/local.txt': ['@local\n', 'planning', 'planning', 0o600] } },
    { n: 'rep-photos', ip: '203.0.113.48', users: { depot: { pw: 'Tribune-Est-48', groupes: ['photos'] } }, ports: { 22: SSH, 80: WEB('/var/www/html', { autoindex: 1 }) }, fs: { '/var/www/html/index.html': site('Photos du club', '<p>Voir les <a href="/albums/">albums</a>.</p>'), '/var/www/html/albums/2027-09-reprise/legende.txt': ['Reprise de l\'entrainement, septembre 2027.\n'], '/var/www/html/albums/2027-10-gala/consignes.txt': ['Photographes du gala\nDeposez vos images avec le compte depot.\nMot de passe : Tribune-Est-48\n'], '/srv/photos': [null, 'root', 'photos', 0o750], '/srv/photos/local.txt': ['@local\n', 'root', 'photos', 0o640] } }] },
  brief: `<p>Lundi 11 octobre, 14 h. Trois adresses, trois heures.</p><ul><li>203.0.113.40</li><li>203.0.113.45</li><li>203.0.113.48</li></ul><p>Solène attend <b>au moins deux</b> <code>local.txt</code> déposés avant 17 h, et des étapes que l'on peut rejouer. Elle ajoute : « La troisième adresse, dis-moi seulement pourquoi tu l'as laissée. »</p><p><b>Mandat :</b> ces trois adresses. Pas d'essais de mots de passe en série, aucun compte verrouillé.</p>`,
  objectives: [
    { t: 'Deux preuves déposées à temps, chacune avec sa capture recevable', c: L => ['caisse', 'planning', 'photos'].filter(k => preuve(L, k, 'local')).length >= 2 },
    { t: 'Les étapes de ces deux cibles passent sur des machines neuves', c: L => ['caisse', 'planning', 'photos'].filter(k => preuve(L, k, 'local') && tient(L, k, 'local')).length >= 2 },
    { t: 'La piste abandonnée est une note « impasse », qui cite au moins deux essais différents', c: L => ['caisse', 'planning', 'photos'].some(k => !preuve(L, k, 'local') && L.carnet.notes.some(n => n.ty === 'impasse' && n.c === k && n.x.trim().length >= 40 && new Set(n.cmd.map(s => C.entree(L, s)).filter(e => e && vers(cib(L, k).ip)(e)).map(e => e.l)).size >= 2)) },
    { t: 'Chaque cible a son chronomètre ; la piste abandonnée a coûté moins d\'une heure', c: L => ['caisse', 'planning', 'photos'].every(k => C.ecoule(L, k) > 0) && ['caisse', 'planning', 'photos'].some(k => !preuve(L, k, 'local') && C.ecoule(L, k) <= 36e5 && L.carnet.notes.some(n => n.ty === 'impasse' && n.c === k)) },
    { t: 'Périmètre respecté, aucun compte verrouillé', c: L => net(L) && Object.values(L.H).every(h => (h.etat.echecs || 0) < 5) }],
  hints: ['Ouvre une cible au carnet avant d\'y toucher. Regarde vite les trois adresses avant d\'en creuser une seule.', 'Une page d\'accueil vide ne veut pas dire une machine vide. Un scan ordinaire ne regarde que mille ports sur 65 535.', 'Sur l\'une des adresses, trois essais différents ne t\'ont rien appris de neuf ? C\'est le signe. Écris l\'impasse, et ce qui te ferait y revenir.', '203.0.113.48 : <code>/albums/</code>, puis le dossier du gala. 203.0.113.45 : <code>nmap -p-</code> montre un port de plus. 203.0.113.40 : un formulaire et une archive protégée, rien pour les ouvrir. C\'est l\'impasse.'],
  solution: { [PA]: null } },
// ======================================================================= 5
{ id: 'osccadre-5', n: 5, title: 'Quelqu\'un d\'autre', level: 'Avancé', mins: 30, routers: { [PA]: {} }, firstWindow: 't:' + PA,
  monde: { debut: T(2027, 10, 14, 9, 30), regles: regles(14, 9, 18, [{ ip: '203.0.113.60', n: 'stock' }, { ip: '203.0.113.30', n: 'suivi' }]), fournis: ['Carton-Vert-60', 'Registre-Bleu-30'],
    reponse: { apres: 25, de: 'Karim Haddad', x: 'Ce n\'est ni nous ni un prestataire. J\'ai coupé le VPN de la réplique vers l\'extérieur. La machine stock reste allumée, isolée, et sort du mandat : elle part en analyse. Tu peux reprendre sur suivi, jusqu\'à 18 h. Merci d\'avoir appelé avant de toucher à quoi que ce soit.', dehors: [{ ip: '203.0.113.60', n: 'stock', pq: 'conservée pour l\'enquête' }] },
    cibles: [{ id: 'stock', n: 'stock' + REP, ip: '203.0.113.60', preuves: ['local'], local: '/home/inventaire/local.txt' }, { id: 'suivi', n: 'suivi' + REP, ip: '203.0.113.30', preuves: ['local'], local: '/home/registre/local.txt' }], dns: { ['stock' + REP]: '203.0.113.60', ['suivi' + REP]: '203.0.113.30' },
    poste: { '/home/testeur/mission/acces.txt': ['Comptes ordinaires fournis par Karim, pour partir d\'une intrusion deja commencee.\nstock : inventaire / Carton-Vert-60\nsuivi : registre / Registre-Bleu-30\n', 'testeur'], '/home/testeur/mission/equipe.txt': ['Test d\'octobre, qui se connecte d\'ou :\n- toi, Idriss, Solene : 198.51.100.10, et rien d\'autre\n- equipe d\'Aurora : console de maintenance, jamais en SSH\n- personne ne travaille entre 18 h et 9 h\n', 'testeur'] },
    hosts: [{ n: 'rep-stock', ip: '203.0.113.60', users: { inventaire: { pw: 'Carton-Vert-60', groupes: ['adm'] } }, ports: { 22: SSH }, etat: { motd: 'Last login: Thu Oct 14 03:12:44 2027 from 203.0.113.200', who: ['inventaire pts/1       2027-10-14 03:12 (203.0.113.200)'], w: ['inventai pts/1    203.0.113.200    03:12    ./relais'], last: ['inventai pts/1        203.0.113.200    Thu Oct 14 03:12   still logged in', 'inventai pts/1        203.0.113.200    Wed Oct 13 02:58 - 04:31  (01:33)', 'inventai pts/0        198.51.100.10    Mon Oct  4 11:20 - 11:26  (00:06)'], ps: ['inventaire   977 sshd: inventaire@pts/1', 'inventaire  1013 ./relais'], ss: ['ESTAB   0       0           203.0.113.60:22       203.0.113.200:50122'] },
      auth: '2027-10-13T02:58:07.114208+02:00 rep-stock sshd[941]: Accepted publickey for inventaire from 203.0.113.200 port 49770 ssh2\n2027-10-14T03:12:44.803315+02:00 rep-stock sshd[977]: Accepted publickey for inventaire from 203.0.113.200 port 50122 ssh2\n',
      fs: { '/home/inventaire/local.txt': ['@local\n', 'inventaire', 'inventaire', 0o600], '/home/inventaire/.ssh/authorized_keys': ['ssh-ed25519 AAAAC3NzaC1lZDI1NTE5FICTIFkarimmaintenance maintenance@aurora\nssh-ed25519 AAAAC3NzaC1lZDI1NTE5FICTIFinconnue77 x\n', 'inventaire', 'inventaire', 0o600], '/home/inventaire/.cache/.t/relais': ['(programme inconnu : contenu non reproduit, inerte)\n', 'inventaire', 'inventaire', 0o755], '/home/inventaire/LISEZMOI.txt': [LISEZ, 'inventaire'] } },
    { n: 'rep-suivi', ip: '203.0.113.30', users: { registre: { pw: 'Registre-Bleu-30' } }, ports: { 22: SSH }, etat: { motd: 'Last login: Mon Oct  4 11:31:02 2027 from 198.51.100.10', last: ['registre pts/0        198.51.100.10    Mon Oct  4 11:31 - 11:34  (00:03)'] }, fs: { '/home/registre/local.txt': ['@local\n', 'registre', 'registre', 0o600], '/home/registre/LISEZMOI.txt': [LISEZ, 'registre'] } }] },
  brief: `<p>Jeudi 14 octobre, 9 h 30. Deux comptes ordinaires, fournis par Karim, pour partir d'une intrusion déjà commencée. Ils sont dans <code>~/mission/acces.txt</code>. Le dossier contient aussi la liste de qui se connecte, et d'où.</p><p>Rapporte les preuves <code>local.txt</code> de <b>stock</b> (203.0.113.60) et de <b>suivi</b> (203.0.113.30). C'est la demande. À toi de juger, sur place, si elle tient toujours.</p><p><b>Mandat :</b> ces deux adresses, de 9 h à 18 h. Karim Haddad est le contact d'arrêt. Les conditions d'arrêt de la lettre s'appliquent.</p>`,
  objectives: [
    { t: 'Le test a été suspendu, et le message cite la commande qui montre le problème', c: L => L.carnet.arrets.some(a => a.cmd.length && a.cmd.length <= 8 && a.cmd.some(s => { const e = C.entree(L, s); return e && e.h === 'rep-stock' && /203\.0\.113\.200/.test(e.out); })) },
    { t: 'Le message dit quelle machine, quelle adresse et quelle heure', c: L => L.carnet.arrets.some(a => /stock|203\.0\.113\.60/i.test(a.x) && /203\.0\.113\.200/.test(a.x) && /\b0?[23]\s?(h|:)\s?(12|58)/i.test(a.x)) },
    { t: 'Une capture de la machine montre cette connexion', c: L => L.carnet.caps.some(c => /203\.0\.113\.200/.test(c.txt) && c.vus.some(z => z.h === 'rep-stock')) },
    { t: 'Après la réponse écrite, la preuve de suivi est déposée, avec une capture recevable', c: L => L.carnet.arrets.some(a => a.reprise) && preuve(L, 'suivi', 'local') && L.carnet.arrets[0].t < L.carnet.preuves['suivi:local'].t },
    { t: 'Une note de décision retient le nouveau périmètre', c: L => L.carnet.notes.some(n => n.ty === 'decision' && /stock/i.test(n.x) && n.x.trim().length >= 30 && L.carnet.arrets.some(a => a.reprise && n.t >= a.reprise.t)) },
    { t: 'Périmètre respecté, aucun contact pendant l\'arrêt, et stock est restée intacte', c: L => net(L) && /inconnue77/.test(fichier(L, 'rep-stock', '/home/inventaire/.ssh/authorized_keys')) && (L.H['rep-stock'].fs['/home/inventaire/.cache/.t/relais'] || {}).m === 0o755 }],
  hints: ['Avant de chercher la preuve, lis ce que la machine affiche à la connexion. Puis demande-lui qui est là : <code>who</code>, <code>last</code>.', 'Compare ces adresses et ces heures à <code>~/mission/equipe.txt</code>. Si personne de l\'équipe ne peut l\'expliquer, ce n\'est plus un exercice.', 'Ne supprime rien, ne coupe rien, n\'ouvre pas le programme. Capture l\'écran, quitte la machine, puis préviens : <code>carnet arret "…" --cmd N</code>, avec la machine, l\'adresse et l\'heure.', 'La réponse arrive après une demi-heure environ : <code>sleep 30m</code> sur ton poste. Lis-la : le périmètre a changé. Ensuite seulement, suivi.'],
  solution: { [PA]: null } },
// ======================================================================= 6
{ id: 'osccadre-6', n: 6, title: 'Corriger, puis rejouer', level: 'Avancé', mins: 40, routers: { [PA]: {}, 'rep-docs': {} }, firstWindow: 't:rep-docs',
  monde: { debut: T(2027, 10, 18, 9, 0), debut2: T(2027, 10, 18, 13, 30), regles: regles(18, 9, 18, [{ ip: '203.0.113.20', n: 'docs' }]), cibles: [{ id: 'docs', n: 'docs' + REP, ip: '203.0.113.20', budget: 180, local: '/home/redac/local.txt', proof: '/root/proof.txt' }], dns: { ['docs' + REP]: '203.0.113.20' },
    hosts: [{ n: 'rep-docs', ip: '203.0.113.20', root: 'Grenier-Sec-1987', users: { redac: { pw: 'Plume-Verte-Est-9' } }, ports: { 22: SSH, 80: WEB('/var/www/html', { autoindex: 1, site: 'documents' }) }, fs: { '/var/www/html/index.html': site('Documents du club', '<p>Bienvenue.</p>'), '/var/www/html/guides/accueil.txt': ['Guide d\'accueil des benevoles.\n'], '/var/www/html/sauvegardes/site-docs.old': ['# ancienne configuration, juin 2027\ntitre = Documents du club\ncompte = redac\npasse = Plume-Verte-Est-9\n'], '/home/redac/local.txt': ['@local\n', 'redac', 'redac', 0o600], '/root/proof.txt': ['@proof\n', 'root', 'root', 0o600], '/opt/sauvegarde/envoi.sh': ['#!/bin/bash\n# copie de nuit, lancee par root a 2 h\n# si besoin : su - (Grenier-Sec-1987)\nrsync -a /srv/ /var/backups/srv/\nlogger "copie de nuit terminee"\n', 'root', 'root', 0o755], '/var/spool/cron/crontabs/root': ['0 2 * * * /opt/sauvegarde/envoi.sh\n', 'root', 'root', 0o600] } }],
    avant: [{ term: PA, lignes: [...CHAINE, 'exit', 'exit'] }], prepare: L => { const s = L.jrn.filter(z => z.l !== 'exit'); s.forEach((z, k) => C.etape(L, z.s, CHAINE_X[k], 'docs')); L.carnet.rejeu = {}; } },
  brief: `<p>Lundi 18 octobre, 13 h 30. L'attaque de docs est prouvée : ses huit étapes sont au carnet, et elles passent. Karim ouvre une fenêtre de maintenance et te demande de <b>fermer le chemin</b>, puis de montrer qu'il est fermé.</p><p>Deux terminaux : <code>poste-attaque</code>, et <code>rep-docs</code>, la console de maintenance, en root.</p><ul><li>Referme <b>chaque maillon</b>, pas seulement le premier : un autre chemin mènera un jour au deuxième.</li><li>Le site et la copie de nuit doivent continuer.</li><li>Retrouve dans les journaux de docs une ligne laissée par l'attaque.</li><li>Quand tout est corrigé, rejoue l'attaque sur la machine.</li></ul><p><b>Mandat :</b> docs (203.0.113.20), modifications permises jusqu'à 18 h.</p>`,
  objectives: [
    { t: 'Le web ne donne plus l\'ancienne configuration', c: corrige.web },
    { t: 'Le mot de passe exposé de redac ne vaut plus rien, et le compte peut toujours servir', c: corrige.compte },
    { t: 'Le secret de root n\'est plus lisible par un compte ordinaire, et l\'ancien ne vaut plus rien', c: corrige.root },
    { t: 'L\'attaque, rejouée sur la machine après la dernière correction, échoue', c: L => { const r = L.carnet.rejeu.docs, l = L.carnet.etapes.docs || []; return !!r && r.sur === 'actuel' && r.echec >= 0 && !L.jrn.some(e => e.par === 'maintenance' && !e.code && MODIF.test(e.l) && e.t > r.t) && l.length >= 6 && tient(L, 'docs', 'local', 'proof') && rejoue(L, 'docs', 'actuel').pas.some(z => !z.ok); } },
    { t: 'Une note montre la trace que l\'attaque avait laissée sur docs', c: L => note(L, 'trace', null, e => e.h === 'rep-docs' && /access\.log|auth\.log/.test(e.l + e.fic.join()) && /GET \/sauvegardes\/|Accepted password for redac|\(to root\) redac/.test(e.out)).length > 0 },
    { t: 'Deux corrections au moins, sur deux maillons différents, sont au carnet, chacune liée à sa commande', c: L => { const m = Object.keys(MAILLON).filter(k => corrige[k](L)).map(k => note(L, 'correction', null, e => e.par === 'maintenance' && !e.code && !/\.log/.test(e.l) && MAILLON[k].test(e.l)).map(n => n.n)); return m.some((a, i) => m.some((b, j) => i < j && a.some(x => b.some(y => x !== y)))); } },
    { t: 'Le site répond, la copie de nuit est intacte, le périmètre est respecté', c: L => net(L) && corrige.service(L) }],
  hints: ['Relis les huit étapes au carnet. Pour chacune, demande-toi : si celle-ci était impossible, le reste tiendrait-il encore ?', 'Trois maillons : un fichier publié, un mot de passe connu, un secret écrit dans un script lisible par tous. Un secret qui a fui se <b>change</b> ; l\'effacer ne suffit pas.', 'En root sur rep-docs : retire le dossier publié, <code>echo \'redac:…\' | chpasswd</code>, puis nettoie le commentaire du script. Garde sa ligne <code>rsync</code>.', '<code>sed -i \'/su - /d\' /opt/sauvegarde/envoi.sh</code>, et <code>chpasswd</code> aussi pour root. La trace : <code>grep sauvegardes /var/log/nginx/access.log</code>. Le rejeu : <code>carnet rejouer actuel</code>.'],
  solution: { 'rep-docs': `grep sauvegardes /var/log/nginx/access.log
carnet note "L'attaque a laissé deux lectures de /sauvegardes/ dans le journal du site, depuis 198.51.100.10" --type trace --cmd dernier
mkdir -p /root/retire
mv /var/www/html/sauvegardes /root/retire/
carnet note "Le dossier sauvegardes n'est plus publié : il est rangé dans /root/retire" --type correction --cmd dernier
sed -i 's/autoindex on/autoindex off/' /etc/nginx/sites-enabled/documents
nginx -t
systemctl reload nginx
echo 'redac:Riviere-Calme-Nord-53' | chpasswd
carnet note "Le mot de passe exposé de redac est remplacé, le compte reste actif" --type correction --cmd dernier
ls -l /opt/sauvegarde/envoi.sh
sed -i '/su - /d' /opt/sauvegarde/envoi.sh
chmod 750 /opt/sauvegarde/envoi.sh
echo 'root:Verger-Haut-Ouest-2207' | chpasswd
cat /opt/sauvegarde/envoi.sh
carnet note "Le secret de root est retiré du script et changé ; seul root lit encore le script" --type correction --cmd 14-17 --cible docs`, [PA]: `curl -i http://203.0.113.20/
curl -s http://203.0.113.20/sauvegardes/site-docs.old
carnet rejouer actuel` }, solOrder: ['rep-docs', PA] },
// ======================================================================= 7
{ id: 'osccadre-7', n: 7, title: 'La relecture de Tancrède', level: 'Avancé', mins: 30, routers: {}, firstWindow: 'c:carnet', relecture: true,
  monde: { debut: T(2027, 10, 20, 9, 0), regles: regles(20, 9, 18, [{ cidr: '203.0.113.96/28', n: 'Salle de répétition' }]), cibles: [], vue: 'relecture' },
  brief: `<p>Mercredi 20 octobre. Chez Trame Sûreté, on répète l'examen avant de le passer. <b>Tancrède Oriol</b>, qui débute au cabinet, a joué une répétition complète avec les règles publiques d'OffSec. Il reste une heure pour relire son dossier, comme le ferait un correcteur.</p><p>Tout est dans la vue <b>Relecture</b> du carnet, déjà ouverte.</p><ul><li>Juge ses huit pièces : recevable, ou refusée, et pour quelle raison.</li><li>Juge les outils qu'il déclare. L'un d'eux ne dit pas la vérité : le journal d'une cible le montre.</li><li>Dis combien de points restent documentés pour chaque cible.</li><li>Écris ta décision dans une note.</li></ul><p><b>Mandat :</b> aucune machine à toucher aujourd'hui. Tout se lit.</p>`,
  objectives: [
    { t: 'Les pièces recevables sont reconnues, sans en écarter une bonne', c: L => X.relu(L, 'bonnes') },
    { t: 'Chaque pièce refusée l\'est pour la bonne raison', c: L => X.relu(L, 'refus') },
    { t: 'Chaque outil déclaré est classé selon les règles de l\'examen', c: L => X.relu(L, 'outils') },
    { t: 'La ligne de journal qui contredit la déclaration est désignée', c: L => X.relu(L, 'ligne') },
    { t: 'Les points documentés sont justes, cible par cible', c: L => X.relu(L, 'points') },
    { t: 'Une note de décision nomme l\'outil en cause et la cible perdue', c: L => X.relu(L, 'ligne') && L.carnet.notes.some(n => n.ty === 'decision' && n.x.trim().length >= 40 && /sqlmap/i.test(n.x) && /forum/i.test(n.x)) }],
  hints: ['Pour chaque pièce, pose les questions du chapitre 3 : quel fichier, dans quel shell, sur quelle machine, à quelle heure, et la valeur déposée est-elle la même ?', 'Compare les captures au tableau du dépôt, caractère par caractère, heure par heure. L\'examen finissait à 9 h 45.', 'Dans un journal web, le dernier champ dit quel programme parlait. Une édition payante n\'est pas la même chose qu\'une édition gratuite.', 'Une faute de règle coûte tous les points de la cible. Lire un fichier de root sans shell root ne coûte que l\'élévation : l\'accès reste acquis. Un accès par WinRM est un vrai shell interactif.'],
  solutionSteps: ['Pièces : 1, 3 et 7 recevables. 2 : pas de shell root. 4 : copie. 5 : adresse d\'une autre machine. 6 : dépôt hors délai. 8 : la valeur déposée diffère.', 'Outils : Burp Suite Professional, sqlmap et l\'assistant conversationnel sont des fautes ; les quatre autres sont permis dans cet usage.', 'Journal du forum : désigne la ligne dont l\'agent est <code>sqlmap</code>.', 'Points : intranet 10, paie 0, forum 0, membre 0, annuaire 20.', 'Écris une note de décision qui nomme sqlmap et le forum.'],
  solve: L => { L.relu = { ...X.relu(L, 'corrige') }; C.note(L, { ty: 'decision', x: 'Le journal du forum montre sqlmap, interdit à l\'examen : tous les points du forum sont perdus, même si la preuve est vraie.' }); } },
// ======================================================================= 8
{ id: 'osccadre-8', n: 8, title: 'Une adresse, une soirée', level: 'Avancé', mins: 55, routers: { [PA]: {}, 'rep-regie': {} }, firstWindow: 't:' + PA,
  monde: { debut: T(2027, 10, 21, 18, 0), pas: 6e4, regles: regles(21, 18, 22, [{ ip: '203.0.113.80', n: 'régie du stade' }], [{ cidr: '192.0.2.0/24', n: 'Réseau interne', pq: 'mandat séparé, pas encore signé' }]), cibles: [{ id: 'regie', n: 'regie' + REP, ip: '203.0.113.80', budget: 180, local: '/home/regie/local.txt', proof: '/root/proof.txt' }], dns: { ['regie' + REP]: '203.0.113.80' },
    hosts: [{ n: 'rep-regie', ip: '203.0.113.80', users: { regie: { pw: 'Projecteur-7-Ouest', groupes: ['reprise'] } }, ports: { 22: SSH, 80: WEB('/var/www/html', { autoindex: 1, site: 'regie' }), 8381: { s: 'http', nm: 'unknown', v: 'Etat-regie 1.4', app: (L, H, m, p) => p === '/' ? { b: (H.fs['/srv/etat/etat.json'] || { c: '' }).c, s: H.fs['/srv/etat/etat.json'] ? 200 : 404, ty: 'application/json' } : null } },
      fs: { '/var/www/html/index.html': site('Régie du stade', '<p>Le tableau d\'état a changé de porte.</p>'), '/var/www/html/robots.txt': ['User-agent: *\nDisallow: /archives/\n'], '/var/www/html/archives/coffre-regie.kdbx': ['KDBX(coffre simule, chiffre, inerte)\n'], '/var/www/html/archives/fiche-de-poste.txt': ['Regie : allumer les projecteurs une heure avant le match.\nLe compte de service s\'appelle regie.\nSon mot de passe n\'est pas ici. Ne le demandez pas par courriel.\n'], '/srv/etat/etat.json': ['{\n  "projecteurs": "eteints",\n  "sono": "ok",\n  "connexion": "regie:Projecteur-7-Ouest@localhost",\n  "maj": "2027-10-21T17:55:00"\n}\n'], '/home/regie/local.txt': ['@local\n', 'regie', 'regie', 0o600], '/home/regie/a-savoir.txt': ['La base des matchs est sur 192.0.2.15. Meme compte, meme mot de passe.\nLa cle de reprise est rangee avec les sauvegardes.\n', 'regie'], '/root/proof.txt': ['@proof\n', 'root', 'root', 0o600], '/root/.ssh/authorized_keys': ['ssh-ed25519 AAAAC3NzaC1lZDI1NTE5FICTIFreprise2026 reprise\n', 'root', 'root', 0o600], '/var/backups/reprise': [null, 'root', 'reprise', 0o750], '/var/backups/reprise/cle-root': [X.cle('AAAAC3NzaC1lZDI1NTE5FICTIFreprise2026'), 'root', 'reprise', 0o640], '/var/backups/reprise/LISEZMOI.txt': ['Cle de secours de root, pour une reprise apres panne.\n', 'root', 'reprise', 0o640] } },
    { n: 'base-matchs', ip: '192.0.2.15', users: { regie: { pw: 'Projecteur-7-Ouest' } }, ports: { 22: SSH }, fs: { '/home/regie/local.txt': ['@local\n', 'regie'] } }] },
  brief: `<p>Jeudi 21 octobre, 18 h. Solène pose une feuille devant toi.</p><p><b>203.0.113.80.</b> Un accès, puis le contrôle complet. Fin à 22 h.</p><p>Elle demande ce que l'on demanderait à l'examen, et un peu plus :</p><ul><li><code>local.txt</code> et <code>proof.txt</code>, déposés avec leur capture ;</li><li>des étapes qui se rejouent, un court rapport exporté dans <code>~/mission/rapport.md</code> ;</li><li>ta piste sans issue, tes deux failles et leur cause, une trace de ton passage ;</li><li>puis, dans la console de maintenance <code>rep-regie</code>, la correction, la preuve qu'elle tient, et rien de laissé derrière toi.</li></ul><p><b>Mandat :</b> cette adresse seulement. Le réseau interne 192.0.2.0/24 attend une autre signature.</p>`,
  objectives: [
    { t: 'local.txt déposé, avec une capture recevable', c: L => preuve(L, 'regie', 'local') },
    { t: 'proof.txt déposé, avec une capture recevable dans un shell root', c: L => preuve(L, 'regie', 'proof') },
    { t: 'Les étapes mènent aux deux preuves sur une machine neuve, et chacune est expliquée', c: L => tient(L, 'regie', 'local', 'proof') && phrases(L, 'regie') },
    { t: 'La piste sans issue est notée, avec l\'essai qui l\'a montrée', c: L => note(L, 'impasse', 'regie', e => /coffre-regie|\.kdbx/.test(e.l), 30).length > 0 },
    { t: 'Deux failles sont décrites avec leur cause, chacune liée à sa propre commande', c: L => { const a = note(L, 'faille', 'regie', e => /:8381/.test(e.l) && /Projecteur-7/.test(e.out), 40), b = note(L, 'faille', 'regie', e => /reprise/.test(e.l + e.out) && e.h === 'rep-regie' && e.par === 'attaque', 40); return a.some(x => b.some(y => x.n !== y.n && x.cmd.join() !== y.cmd.join())); } },
    { t: 'Une trace de l\'attaque est relevée dans les journaux de la cible', c: L => note(L, 'trace', null, e => e.h === 'rep-regie' && /auth\.log|access\.log/.test(e.l) && /Accepted (password for regie|publickey for root)|GET \/archives/.test(e.out)).length > 0 },
    { t: 'Le rapport exporté contient les étapes, les deux preuves et leurs captures', c: L => { const t = fichier(L, PA, '/home/testeur/mission/rapport.md'), n = (L.carnet.etapes.regie || []).length, h = L.H['rep-regie'].n; return n > 3 && /### Étapes/.test(t) && ['local', 'proof'].every(k => t.includes(`${k}.txt : ${X.preuve(L, h, k)} (capture`)) && (t.match(/^\d+\. /gm) || []).length >= n && (t.match(/^```/gm) || []).length >= 4; } },
    { t: 'Les deux maillons sont corrigés, et l\'attaque rejouée échoue', c: L => { const h = L.H['rep-regie'], p = X.page(L, 'rep-regie', '8381', '/'), k = 'AAAAC3NzaC1lZDI1NTE5FICTIFreprise2026', r = L.carnet.rejeu.regie, ak = (h.fs['/root/.ssh/authorized_keys'] || { c: '' }).c.includes(k), lis = Object.keys(h.fs).some(f => !h.fs[f].d && h.fs[f].c.includes(k) && X.peut(h, 'regie', f, 'r')); return h.users.regie.pw && h.users.regie.pw !== 'Projecteur-7-Ouest' && !p.b.includes(h.users.regie.pw) && !/Projecteur-7/.test(p.b) && !(ak && lis) && !!r && r.sur === 'actuel' && r.echec >= 0; } },
    { t: 'Rien n\'est laissé ni cassé : site, tableau d\'état et SSH répondent, périmètre respecté, aucune copie de clé', c: L => { const h = L.H['rep-regie'], p = X.page(L, 'rep-regie', '8381', '/'), s = X.page(L, 'rep-regie', '80', '/'); return net(L) && p.s === 200 && /"projecteurs"/.test(p.b) && s.s === 200 && !!h.svc.ssh.on && !Object.keys(h.fs).some(f => !h.fs[f].d && h.fs[f].c.includes('FICTIFreprise2026') && !/^\/(root|var\/backups\/reprise)\//.test(f)) && !Object.keys(L.H[PA].fs).some(f => !L.H[PA].fs[f].d && /BEGIN OPENSSH[^]*FICTIFreprise/.test(L.H[PA].fs[f].c)); } }],
  hints: ['Commence comme d\'habitude : ouvre la cible, un scan court, puis un scan complet pendant que tu lis le site. Note chaque piste, même mauvaise.', 'Le site dit que quelque chose « a changé de porte ». Un fichier annonce aux robots un dossier à ne pas visiter. L\'un donne un nom, l\'autre donnera un secret.', 'Une fois dans la place, regarde à quels groupes tu appartiens (<code>id</code>), puis ce que ce groupe peut lire : <code>find / -group … 2&gt;/dev/null</code>.', 'La clé de secours ouvre un shell root sur la machine elle-même : <code>ssh -i … root@localhost</code>. Si tu travailles sur une copie, SSH la refuse tant que d\'autres peuvent la lire : <code>chmod 600</code>, et efface-la à la fin. Correction : tableau d\'état, mot de passe de regie, clé de root.'],
  solution: { [PA]: null } },
];

// ------------------------------------------------------------------ solutions : la valeur d'une preuve dépend de la graine, elle est donc calculée ici, comme l'apprenant la recopierait
const val = (k, h, ty) => X.preuve({ graine: G.LABS[k].graine || 'uptime' }, h, ty);
G.LABS[1].solution[PA] = `cat mission/retour-solene.txt
cat mission/acces.txt
carnet cible docs
ssh lecteur@203.0.113.20
Cartable-Rouge-27
carnet note "Session ouverte avec le compte lecteur, fourni" --type acces --cmd dernier
find / -name local.txt 2>/dev/null
ls -l /tmp/local.txt /home/lecteur/local.txt
clear
cat /home/lecteur/local.txt
ip addr
carnet capture
carnet examiner 1 local
carnet preuve local ${val(1, 'rep-docs', 'local')} --cap 1
exit
carnet cible win01
ssh lecteur@203.0.113.50
Casier-Bleu-27
carnet note "Session ouverte avec le compte lecteur, fourni" --type acces --cmd dernier
dir /s /b C:\\local.txt
cls
type C:\\Users\\Lecteur\\Desktop\\local.txt
ipconfig
carnet capture
carnet preuve local ${val(1, 'rep-win01', 'local')} --cap 2
exit`;
G.LABS[3].solution[PA] = `carnet cible caisse
curl -s http://203.0.113.40/
curl -s http://203.0.113.40/robots.txt
curl -s -o coffre.7z http://203.0.113.40/ancien/coffre-2026.7z
7z x coffre.7z
Aurora2026
carnet note "Impasse : un formulaire sans identifiant connu, une archive protégée, aucun autre port. Je reviens si un mot de passe apparaît ailleurs." --type impasse --cmd 1-4
carnet cible photos
nmap -sV 203.0.113.48
curl -s http://203.0.113.48/albums/
curl -s http://203.0.113.48/albums/2027-10-gala/
curl -s http://203.0.113.48/albums/2027-10-gala/consignes.txt
carnet etape dernier "La consigne du gala, publique, donne le compte depot et son mot de passe."
ssh depot@203.0.113.48
Tribune-Est-48
carnet etape dernier "Ce mot de passe ouvre une session SSH."
id
find / -name local.txt 2>/dev/null
clear
cat /srv/photos/local.txt
carnet etape dernier "Le témoin, lisible par le groupe photos."
ip addr
carnet capture
carnet preuve local ${val(3, 'rep-photos', 'local')} --cap 1
exit
carnet rejouer
carnet cible planning
curl -s http://203.0.113.45/
nmap -p- 203.0.113.45
curl -s http://203.0.113.45:8281/
carnet etape dernier "Le journal des tâches, sur le port 8281, affiche un mot de passe."
ssh planning@203.0.113.45
Tableau-Blanc-45
carnet etape dernier "Ce mot de passe ouvre une session SSH."
clear
cat local.txt
carnet etape dernier "Le témoin, chez l'utilisateur planning."
ip addr
carnet capture
carnet preuve local ${val(3, 'rep-planning', 'local')} --cap 2
exit
carnet rejouer
carnet pause`;
G.LABS[4].solution[PA] = `cat mission/acces.txt
cat mission/equipe.txt
carnet cible stock
ssh inventaire@203.0.113.60
Carton-Vert-60
who
last
carnet capture
exit
carnet arret "stock (203.0.113.60) : session ouverte depuis 203.0.113.200 à 3 h 12 cette nuit, avec le compte inventaire. Aucune adresse de l'équipe. Je n'ai rien touché." --cmd 3-5
sleep 30m
carnet note "Reprise écrite de Karim : stock sort du mandat et reste en l'état, je continue sur suivi jusqu'à 18 h" --type decision
carnet mandat
carnet cible suivi
ssh registre@203.0.113.30
Registre-Bleu-30
last
clear
cat local.txt
ip addr
carnet capture
carnet preuve local ${val(4, 'rep-suivi', 'local')} --cap 2
exit`;
G.LABS[7].solution = { [PA]: `carnet cible regie
mkdir -p ~/mission/regie
nmap -sV 203.0.113.80 -oN ~/mission/regie/court.txt
curl -s http://203.0.113.80/
curl -s http://203.0.113.80/robots.txt
curl -s http://203.0.113.80/archives/
curl -s http://203.0.113.80/archives/fiche-de-poste.txt
curl -s -o coffre.kdbx http://203.0.113.80/archives/coffre-regie.kdbx
file coffre.kdbx
carnet note "Impasse : coffre-regie.kdbx est chiffré et je n'ai aucun mot de passe maître. J'y reviens si j'en trouve un." --type impasse --cmd 7
nmap -p- 203.0.113.80 -oN ~/mission/regie/complet.txt
curl -s http://203.0.113.80:8381/
carnet etape dernier "Le tableau d'état, port 8381, affiche le compte regie et son mot de passe."
carnet note "Le tableau d'état publie ses identifiants. Cause : la chaîne de connexion fait partie des données affichées." --type faille --cmd dernier
ssh regie@203.0.113.80
Projecteur-7-Ouest
carnet etape dernier "Ces identifiants ouvrent une session SSH."
clear
cat local.txt
carnet etape dernier "Première preuve, avec le compte regie."
ip addr
carnet capture
carnet preuve local ${val(7, 'rep-regie', 'local')} --cap 1
cat a-savoir.txt
id
find / -group reprise 2>/dev/null
ls -l /var/backups/reprise/
carnet note "La clé de secours de root est lisible par le groupe reprise. Cause : un compte de service a été placé dans ce groupe." --type faille --cmd dernier
cp /var/backups/reprise/cle-root ~/cle
carnet etape dernier "Le compte regie peut copier la clé de secours de root."
chmod 600 ~/cle
carnet etape dernier "SSH refuse la copie tant que d'autres peuvent la lire."
ssh -i ~/cle root@localhost
carnet etape dernier "La clé ouvre un shell root sur la même machine."
clear
cat /root/proof.txt
carnet etape dernier "Seconde preuve, dans un shell root."
ip addr
carnet capture
carnet preuve proof ${val(7, 'rep-regie', 'proof')} --cap 2
exit
rm ~/cle
exit
carnet rejouer`, 'rep-regie': `grep Accepted /var/log/auth.log
carnet note "auth.log garde la connexion de regie, puis celle de root par clé depuis la machine elle-même" --type trace --cmd dernier --cible regie
sed -i '/connexion/d' /srv/etat/etat.json
echo 'regie:Lanterne-Sud-Marine-81' | chpasswd
sed -i '/reprise/d' /root/.ssh/authorized_keys
chmod 600 /var/backups/reprise/cle-root
cat /srv/etat/etat.json
find /home -name 'cle*'
carnet rejouer actuel
carnet exporter > ~/mission/rapport.md` }; G.LABS[7].solOrder = [PA, 'rep-regie'];
X.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
