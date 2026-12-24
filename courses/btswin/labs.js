/* Uptime · Windows pour débuter — les huit missions. Chaque objectif lit l'état du PC (sim.js), jamais la frappe.
   Les missions 3 à 8 se font au choix dans l'invite de commandes ou sur le bureau : les deux agissent sur le même PC. */
(function (G) {
'use strict';
const WP = G.WINPC, { low } = WP;
const at = WP.at;
const N = (L, p) => WP.node(L, p);
const desk = u => `C:\\Users\\${u}\\Desktop`;
const CR = u => desk(u) + '\\Compte-rendu.txt';
const std = (L, u) => ({ u, el: true }); // droits réels d'un compte : tous ses groupes comptent
const can = (L, u, p, r) => WP.can(L, std(L, u), p, r);
const inG = (L, g, u) => { const x = WP.group(L, g); return !!x && x.m.some(m => low(m) === low(u)); };
const last = (L, t, f) => { for (let i = L.ev.length - 1; i >= 0; i--) if (L.ev[i].t === t && (!f || f(L.ev[i]))) return i; return -1; };
const running = (L, n) => L.procs.some(p => low(p.n) === low(n));
const trace = u => ({ t: 'Le compte rendu du bureau est rempli : Fait, Pourquoi, Vérifié (une vraie phrase chacun)', c: L => WP.report(L, CR(u)) });
const TRACE = '<p><b>Ta trace pour le portfolio.</b> Termine par <code>Compte-rendu.txt</code>, sur le bureau : ce que tu as fait, pourquoi, comment tu l\'as vérifié.</p>';
const SAFE = '<p class="tip"><b>Tu ne peux rien casser.</b> Le bouton « Réinitialiser », en haut, remet le PC dans son état de départ.</p>';
const fill = (dir, L, spec, t) => { const p = dir.split('\\').slice(1); let n = L.fs[low(dir.slice(0, 2))].root; for (const x of p) { WP.fill(L, n, n.k[low(x)] ? {} : { [x + '/']: {} }, t || L.now); n = n.k[low(x)]; } WP.fill(L, n, spec, t || L.now); return n; };
WP.prep = fill;
const sheet = (title, ...body) => ({ s: 18400, title, body });

// ===================================================================== solutions au clavier (rejouées telles quelles par solve)
const SOL = {
3: { Invite: `cd C:\\Commun\\Vrac
dir
type a-lire.txt
mkdir ..\\Saison-2026\\Contrats
mkdir ..\\Saison-2026\\Factures
mkdir ..\\Saison-2026\\Photos
move *.jpg ..\\Saison-2026\\Photos
copy Contrat-Ondalis.pdf ..\\Saison-2026\\Contrats
move facture_092.pdf ..\\Saison-2026\\Factures
type doc1.txt
ren doc1.txt Ouverture-boutique.txt
del *.tmp
cd ..\\Saison-2026
tree /f
dir /s /b > inventaire.txt
type inventaire.txt
cd C:\\Users\\support\\Desktop
echo Fait : dossier Saison-2026 cree, 3 photos et 1 facture rangees > Compte-rendu.txt
echo Pourquoi : la boutique ne retrouvait plus ses documents dans Vrac >> Compte-rendu.txt
echo Vérifié : inventaire relu avec type et arborescence avec tree >> Compte-rendu.txt` },
4: { Administrateur: `cd C:\\Users\\support\\Desktop
type Demande-Thomas.txt
type Logitheque.txt
winget list
winget show --id RARLab.WinRAR
winget uninstall --id FastFree.PdfToolbar
winget uninstall --id RARLab.WinRAR
winget search 7zip
winget install --id 7zip.7zip -e
winget install --id VideoLAN.VLC -e
winget upgrade
winget upgrade --id Mozilla.Firefox.fr
winget list
echo Fait : 7-Zip et VLC installes, Firefox a jour, deux logiciels retires > Compte-rendu.txt
echo Pourquoi : la barre PDF est indesirable et WinRAR n'a pas de licence >> Compte-rendu.txt
echo Vérifié : winget list ne montre que des logiciels de la logitheque >> Compte-rendu.txt` },
5: { Administrateur: `cd C:\\Users\\support\\Desktop
type Mouvements.txt
net user
net localgroup Administrateurs
net accounts
net user paul * /add /fullname:"Paul Rey" /logonpasswordchg:yes
Stade!2026-10
Stade!2026-10
net localgroup Boutique /add
net localgroup Boutique paul /add
net localgroup Boutique marie /add
net localgroup Administrateurs marie /delete
net user pascal /active:no
net user paul
net user pascal
net localgroup Administrateurs
echo Fait : compte paul cree, marie repassee en standard, pascal desactive > Compte-rendu.txt
echo Pourquoi : arrivee, depart, et droits trop larges sur le PC de la boutique >> Compte-rendu.txt
echo Vérifié : net user et net localgroup Administrateurs relus apres coup >> Compte-rendu.txt` },
6: { Administrateur: `cd C:\\Commun
type Habilitations.txt
icacls Tarifs
icacls Tarifs /inheritance:r /grant:r Administrateurs:(OI)(CI)F Système:(OI)(CI)F Caisse:(OI)(CI)M Boutique:(OI)(CI)RX
icacls Tarifs /remove "Tout le monde"
icacls Tarifs
icacls Caisse /inheritance:r /grant:r Administrateurs:(OI)(CI)F Système:(OI)(CI)F Caisse:(OI)(CI)M
icacls Caisse
icacls Direction /inheritance:r /grant:r Administrateurs:(OI)(CI)F Système:(OI)(CI)F
icacls Direction`, Paul: `whoami
cd C:\\Commun\\Tarifs
type Tarifs-2026.txt
echo essai > essai.txt
cd C:\\Commun\\Direction`, Invite: `cd Desktop
echo Fait : droits de Tarifs, Caisse et Direction regles par groupe > Compte-rendu.txt
echo Pourquoi : tout le monde pouvait tout modifier, contrairement au tableau >> Compte-rendu.txt
echo Vérifié : avec le compte paul, lecture de Tarifs permise, ecriture refusee >> Compte-rendu.txt` },
7: { Administrateur: `tasklist /fi "memusage gt 300000"
taskkill /im SynchroPhoto.exe
taskkill /f /im SynchroPhoto.exe
cd "C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\StartUp"
dir /b
del SynchroPhoto.lnk
sc query spooler
sc qc spooler
wevtutil qe System /c:3 /rd:true /f:text /q:"*[System[(Level=2)]]"
del /q C:\\Windows\\System32\\spool\\PRINTERS\\*
sc config spooler start= auto
net start spooler
wevtutil qe Application /c:2 /rd:true /f:text /q:"*[System[(Level=2)]]"
winget upgrade --id Aurora.Guichet
start "" "C:\\Program Files\\Guichet Aurora\\Guichet.exe"
shutdown /r /t 0
tasklist | find "SynchroPhoto"
sc query spooler
cd C:\\Users\\support\\Desktop
echo Fait : SynchroPhoto retire du demarrage, impression relancee, Guichet a jour > Compte-rendu.txt
echo Pourquoi : processeur sature, service desactive, version 4.1.0 qui plante >> Compte-rendu.txt
echo Vérifié : apres redemarrage, spooler RUNNING et plus de SynchroPhoto >> Compte-rendu.txt` },
8: { Administrateur: `cd C:\\Users\\support\\Desktop
type Demandes.txt
net user
net localgroup Administrateurs
net user lucie * /add /fullname:"Lucie Morel" /logonpasswordchg:yes
Tribune-Est#26
Tribune-Est#26
net localgroup Presse lucie /add
net localgroup Administrateurs presse-invite /delete
net user presse-invite /active:no
icacls C:\\Presse\\Accreditations /inheritance:r /grant:r Administrateurs:(OI)(CI)F Système:(OI)(CI)F Presse:(OI)(CI)M
icacls C:\\Presse\\Accreditations
tasklist /fi "memusage gt 300000"
winget uninstall "Encodeur TV"
winget install --id VideoLAN.VLC -e
ren C:\\Presse\\Intro-match.mp4.txt Intro-match.mp4
sc query spooler
sc config spooler start= auto
net start spooler
shutdown /r /t 0
tasklist /fi "imagename eq EncodeurTV.exe"
sc query spooler
cd C:\\Users\\support\\Desktop
echo Fait : compte lucie, dossier Accreditations ferme, VLC, impression, Encodeur TV retire > Compte-rendu.txt
echo Pourquoi : preparer la salle de presse et supprimer le compte partage administrateur >> Compte-rendu.txt
echo Vérifié : apres redemarrage, service RUNNING, droits relus avec icacls >> Compte-rendu.txt` },
};
const ORDER6 = ['Administrateur', 'Paul', 'Invite'];
const play = (n, order) => ({ solution: SOL[n], ...(order ? { solOrder: order } : {}), solve: L => WP.replay(L, SOL[n], order) });
const TERMS = { Administrateur: { el: true }, Invite: {} };

const T7 = ['icacls', 'Tarifs', 'Caisse', 'Direction'];
G.LABS = [
// =================================================================== 1
{ id: 'btswin-1', n: 1, title: 'Ranger le bureau de l\'accueil', level: 'Fondation', mins: 15, routers: {}, consoles: ['bureau'], firstWindow: 'c:bureau',
  world: { host: 'PC-ACCUEIL', user: 'accueil', now: at(2026, 9, 17, 9, 10) },
  setup(L) {
    L.user = 'accueil'; const t = L.now - 86400000 * 6;
    WP.person(L, 'accueil', 'Accueil Aurora', { pw: 'Bienvenue-Stade26', files: { 'Desktop/': { 'Planning-septembre.xlsx': sheet('Planning de septembre', 'Inès : lundi, mardi, jeudi. Intérim : mercredi, vendredi.'), 'Planning-octobre.xlsx': sheet('Planning d\'octobre', 'Prévision à valider par Karim.'), 'Badges-visiteurs.xlsx': sheet('Badges visiteurs', 'Badges 01 à 40 rendus. Badge 17 perdu le 11 septembre.'), 'Nouveau document texte.txt': 'Consignes de l\'accueil\n- Ouvrir à 8 h 30.\n- Demander une pièce d\'identité avant de donner un badge.\n- Appeler Léa (poste 210) si un PC ne démarre pas.\n', 'Personnel/': { 'Photos-anniversaire.jpg': 2400000, 'Lettre.docx': sheet('Lettre', 'Contenu privé.') }, 'Compte-rendu.txt': WP.CR }, 'Documents/': { 'Charte-informatique.pdf': sheet('Charte informatique d\'Aurora', 'Un dossier nommé « Personnel » ou « Privé » est présumé privé.', 'Le service informatique ne l\'ouvre pas sans la présence de la personne ou sans l\'avoir prévenue.') } } });
    L.bin.push({ node: { n: 'Annuaire-interne.pdf', s: 88000, m: t, title: 'Annuaire interne', body: ['Accueil : 200. Centre de services : 210. Billetterie : 230.'] }, from: 'C:\\Users\\accueil\\Documents', at: L.now - 5400000, u: 'accueil' });
    WP.usb(L, { 'Lisez-moi.txt': 'Clé du service informatique. À rendre à Léa.\n' }); WP.bootProcs(L);
  },
  brief: `<p><b>Jeudi 17 septembre, 9 h 10.</b> Inès tient l'accueil d'Aurora. Son bureau déborde et elle a jeté l'annuaire par erreur. Elle est à côté de toi et te laisse la souris.</p><ul><li>Dans <b>Documents</b>, crée un dossier <code>Plannings</code> et <b>déplace</b> dedans les deux plannings du bureau.</li><li>Renomme <b>Nouveau document texte</b> en <code>Consignes-accueil</code>.</li><li><b>Copie</b> Badges-visiteurs sur la clé USB, lecteur <b>D:</b>. L'original reste sur le bureau.</li><li>Sors <b>Annuaire-interne</b> de la Corbeille.</li><li>N'ouvre pas le dossier <b>Personnel</b> d'Inès.</li></ul>${TRACE}<p>Dans cette mission, tout se fait à la souris. Pour ouvrir un élément : double-clic. Pour les actions : clic, puis les boutons du haut de la fenêtre.</p>${SAFE}`,
  objectives: [
    { t: 'Le dossier « Plannings » existe dans Documents', c: L => { const n = N(L, 'C:\\Users\\accueil\\Documents\\Plannings'); return !!n && !!n.d; } },
    { t: 'Les deux plannings sont dans ce dossier et ne sont plus sur le bureau', c: L => ['septembre', 'octobre'].every(m => N(L, `C:\\Users\\accueil\\Documents\\Plannings\\Planning-${m}.xlsx`) && !N(L, `${desk('accueil')}\\Planning-${m}.xlsx`)) },
    { t: 'Les consignes portent un vrai nom : « Consignes-accueil »', c: L => { const n = N(L, desk('accueil') + '\\Consignes-accueil.txt') || N(L, 'C:\\Users\\accueil\\Documents\\Consignes-accueil.txt'); return !!n && /Ouvrir à 8 h 30/.test(n.x || ''); } },
    { t: 'La liste des badges est copiée sur la clé USB, l\'original est resté sur le bureau', c: L => !!N(L, 'D:\\Badges-visiteurs.xlsx') && !!N(L, desk('accueil') + '\\Badges-visiteurs.xlsx') },
    { t: 'L\'annuaire est revenu dans Documents, sans fouiller le dossier Personnel', c: L => !!N(L, 'C:\\Users\\accueil\\Documents\\Annuaire-interne.pdf') && !WP.did(L, 'browse', e => /\\personnel/i.test(e.path)) && !WP.did(L, 'open', e => /\\personnel\\/i.test(e.path)) },
    trace('accueil'),
  ],
  hints: ['Commence par le dossier. Ouvre l\'Explorateur (le dossier jaune, en bas), puis « Documents » à gauche. Le bouton « Nouveau » propose « Dossier ». Tape le nom et appuie sur Entrée.', 'Déplacer, c\'est <b>couper</b> puis <b>coller</b>. Dans l\'Explorateur, ouvre « Bureau », sélectionne un planning, garde la touche Ctrl enfoncée et clique sur le second. Bouton « Couper » (les ciseaux), puis va dans Plannings et « Coller ». Pour copier, prends le bouton « Copier » à la place des ciseaux.', 'La clé USB apparaît à gauche sous le nom « CLE-AURORA (D:) ». La Corbeille est sur le bureau : ouvre-la, sélectionne l\'annuaire, puis « Restaurer les éléments sélectionnés ». Il retourne tout seul dans son dossier d\'origine.', 'Pour le compte rendu : double-clic sur Compte-rendu, écris après chaque deux-points, puis « Enregistrer ». Par exemple <code>Fait : plannings rangés dans Documents, badges copiés sur la clé.</code> puis <code>Pourquoi : Inès ne retrouvait plus ses fichiers sur le bureau.</code> puis <code>Vérifié : ouverture du dossier Plannings et de la clé avec Inès.</code> Une phrase courte et vraie suffit.'],
  solutionSteps: ['Explorateur, Documents, « Nouveau », « Dossier », nom <b>Plannings</b>.', 'Explorateur, Bureau : sélectionner les deux plannings avec Ctrl, « Couper », ouvrir Documents puis Plannings, « Coller ».', 'Sur le bureau, sélectionner « Nouveau document texte », « Renommer », taper <b>Consignes-accueil</b>, Entrée.', 'Sélectionner « Badges-visiteurs », « Copier », ouvrir CLE-AURORA (D:), « Coller ».', 'Ouvrir la Corbeille, sélectionner « Annuaire-interne », « Restaurer les éléments sélectionnés ».', 'Ouvrir Compte-rendu, compléter les trois lignes, « Enregistrer ».'],
  solve(L) { const k = { u: 'accueil', el: false }, B = desk('accueil'), D = 'C:\\Users\\accueil\\Documents'; WP.mkdir(L, k, D + '\\Plannings'); ['septembre', 'octobre'].forEach(m => WP.move(L, k, `${B}\\Planning-${m}.xlsx`, D + '\\Plannings')); WP.rename(L, k, B + '\\Nouveau document texte.txt', 'Consignes-accueil.txt'); WP.copy(L, k, B + '\\Badges-visiteurs.xlsx', 'D:\\'); WP.restore(L, L.bin.findIndex(b => b.node.n === 'Annuaire-interne.pdf')); WP.write(L, k, CR('accueil'), 'Fait : plannings rangés dans Documents, badges copiés sur la clé.\nPourquoi : Inès ne retrouvait plus ses fichiers.\nVérifié : dossier Plannings et clé ouverts avec elle.\n'); } },

// =================================================================== 2
{ id: 'btswin-2', n: 2, title: 'Le fichier qui ne s\'ouvre pas', level: 'Fondation', mins: 18, routers: {}, consoles: ['bureau'], firstWindow: 'c:bureau',
  world: { host: 'PC-ACCUEIL', user: 'accueil', now: at(2026, 9, 22, 14, 5) },
  setup(L) {
    L.user = 'accueil'; WP.person(L, 'accueil', 'Accueil Aurora', { pw: 'Bienvenue-Stade26', files: { 'Desktop/': { 'Compte-rendu.txt': WP.CR }, 'Downloads/': { 'Affiche-match.txt': { s: 412000, c: 'pdf', title: 'Aurora contre Belfort', body: ['Samedi 26 septembre, 20 h, stade Aurora.', 'Ouverture des portes à 18 h 30.'] }, 'Facture-septembre.pdf.exe': { s: 734000, trap: 1, fake: 'pdf' }, 'Facture-Ondalis.pdf': sheet('Facture Ondalis', 'Contrat d\'assistance, septembre 2026.'), 'Dossier-presse.zip': { s: 5200000, zip: { 'Communique.docx': sheet('Communiqué de presse', 'Aurora ouvre sa saison à domicile.'), 'Contacts-presse.csv': 'nom;media\nLucie Morel;Agence Est Photo\n', 'Logo-Aurora.png': 64000 } }, 'Menu-cantine.docx': sheet('Menu de la cantine', 'Mardi : lasagnes.') }, 'Documents/': { 'Photos-match/': { 'Tribune-nord.jpg': 3100000, 'Equipe.jpg': 2800000 }, 'Charte-informatique.pdf': sheet('Charte informatique d\'Aurora', 'Un fichier douteux se signale au centre de services avant toute autre action.') } } }); N(L, 'C:\\Users\\accueil\\Documents\\Photos-match').h = 1; WP.bootProcs(L);
  },
  brief: `<p><b>Mardi 22 septembre, 14 h 05.</b> Appel d'Inès : « L'affiche du match s'ouvre avec des signes bizarres, je n'arrive pas à lire le dossier de presse et mes photos ont disparu ! »</p><ul><li>Affiche les <b>extensions</b> de noms de fichiers dans l'Explorateur.</li><li>Dans <b>Téléchargements</b>, trouve le vrai type d'<b>Affiche-match</b>, corrige son extension et ouvre l'affiche.</li><li>Une facture n'en est pas une. Léa en a déjà gardé une copie pour analyse : <b>supprime-la sans l'ouvrir</b>.</li><li>Extrais <b>Dossier-presse</b> dans Documents.</li><li>Retrouve le dossier <b>Photos-match</b>, caché dans Documents, et rends-le visible pour de bon.</li></ul>${TRACE}`,
  objectives: [
    { t: 'L\'Explorateur affiche les extensions', c: L => L.set.ext },
    { t: 'L\'affiche porte la bonne extension et s\'ouvre', c: L => WP.did(L, 'view', e => /affiche-match\.pdf$/i.test(e.path)) },
    { t: 'La fausse facture a quitté Téléchargements, sans jamais avoir été lancée', c: L => !N(L, 'C:\\Users\\accueil\\Downloads\\Facture-septembre.pdf.exe') && WP.did(L, 'delete', e => /\.pdf\.exe$/i.test(e.path)) && !WP.did(L, 'trap') },
    { t: 'Le communiqué de presse est extrait quelque part dans Documents', c: L => { let f = false; WP.walk(L, 'C:\\Users\\accueil\\Documents', (p, n) => { if (low(n.n) === 'communique.docx') f = true; }); return f; } },
    { t: 'Le dossier Photos-match n\'est plus caché, ses deux photos sont là', c: L => { const n = N(L, 'C:\\Users\\accueil\\Documents\\Photos-match'); return !!n && !n.h && Object.keys(n.k).length === 2; } },
    trace('accueil'),
  ],
  hints: ['Dans l\'Explorateur, bouton « Afficher », puis « Extensions de noms de fichiers ». Regarde ensuite les noms complets dans Téléchargements : la fin du nom change tout.', 'Sélectionne Affiche-match et ouvre-le : le Bloc-notes montre ses premiers caractères. S\'ils commencent par <code>%PDF</code>, le contenu est un PDF, quelle que soit l\'étiquette. Renomme alors seulement la fin du nom.', 'Un fichier compressé s\'extrait avec « Extraire tout ». Change la destination proposée pour un dossier de Documents, par exemple <code>C:\\Users\\accueil\\Documents\\Dossier-presse</code>. Pour les photos, active « Afficher », « Éléments masqués » : le dossier apparaît en pâle.', 'Rendre visible pour de bon : sélectionne Photos-match, bouton « Propriétés », décoche <b>Caché</b>. L\'option « Éléments masqués » ne fait que te laisser voir ; la case « Caché » est l\'étiquette posée sur le dossier. Et la fausse facture <code>Facture-septembre.pdf.exe</code> : un clic pour la sélectionner, puis la poubelle. Jamais de double-clic.'],
  solutionSteps: ['Explorateur, « Afficher », « Extensions de noms de fichiers ».', 'Téléchargements : ouvrir Affiche-match.txt, lire <code>%PDF-1.7</code>, fermer. Renommer en <b>Affiche-match.pdf</b>, accepter l\'avertissement, ouvrir.', 'Sélectionner Facture-septembre.pdf.exe d\'un seul clic, puis « Supprimer ».', 'Sélectionner Dossier-presse.zip, « Extraire tout », destination <code>C:\\Users\\accueil\\Documents\\Dossier-presse</code>.', '« Afficher », « Éléments masqués » ; dans Documents, Photos-match, « Propriétés », décocher « Caché ».', 'Compléter et enregistrer Compte-rendu.txt.'],
  solve(L) { const k = { u: 'accueil', el: false }, T = 'C:\\Users\\accueil\\Downloads', D = 'C:\\Users\\accueil\\Documents'; L.set.ext = true; WP.read(L, k, T + '\\Affiche-match.txt'); WP.rename(L, k, T + '\\Affiche-match.txt', 'Affiche-match.pdf'); WP.ev(L, 'view', { path: T + '\\Affiche-match.pdf', u: 'accueil' }); WP.remove(L, k, T + '\\Facture-septembre.pdf.exe', { bin: true }); WP.unzip(L, k, T + '\\Dossier-presse.zip', D + '\\Dossier-presse'); WP.attr(L, k, D + '\\Photos-match', 'h', false); WP.write(L, k, CR('accueil'), 'Fait : extension corrigée, archive extraite, photos rendues visibles.\nPourquoi : un PDF portait l\'extension .txt et le dossier était caché.\nVérifié : affiche, communiqué et photos ouverts avec Inès.\n'); } },

// =================================================================== 3
{ id: 'btswin-3', n: 3, title: 'La saison, rangée au clavier', level: 'Fondation', mins: 22, routers: { Invite: {} }, consoles: ['bureau'], firstWindow: 't:Invite',
  world: { host: 'PC-BOUTIQUE', now: at(2026, 9, 29, 10, 20) },
  setup(L) {
    fill('C:\\Commun\\Vrac', L, { 'a-lire.txt': 'Rangement demandé par Hugo\n1. Créer C:\\Commun\\Saison-2026 avec trois dossiers : Contrats, Factures, Photos\n2. Déplacer toutes les photos .jpg dans Photos\n3. COPIER Contrat-Ondalis.pdf dans Contrats (l\'original reste ici)\n4. Déplacer la facture dans Factures\n5. doc1.txt : lire, puis donner le nom Ouverture-boutique.txt\n6. Supprimer les fichiers .tmp\n7. Écrire la liste de Saison-2026 dans inventaire.txt\n', 'Stade-1.jpg': 2300000, 'Stade-2.jpg': 2100000, 'Tribune.jpg': 1900000, 'Contrat-Ondalis.pdf': sheet('Contrat Ondalis', 'Maintenance des imprimantes.'), 'facture_092.pdf': sheet('Facture 092', 'Rouleaux de caisse.'), 'doc1.txt': 'Ouverture de la boutique\n1. Allumer la caisse.\n2. Compter le fond de caisse.\n3. Vérifier le rouleau du ticket.\n', '~brouillon.tmp': 12000, '~export.tmp': 88000 }, L.now - 86400000 * 9);
  },
  brief: `<p><b>Mardi 29 septembre, 10 h 20.</b> PC-BOUTIQUE a été rangé « dans Vrac », c'est-à-dire pas du tout. Hugo t'a laissé une note : <code>C:\\Commun\\Vrac\\a-lire.txt</code>. Il te demande de tout faire <b>au clavier</b>, dans l'onglet « Invite ».</p><p>Le plan tient en cinq verbes : créer, déplacer, copier, renommer, supprimer. À la fin, la liste des fichiers va dans <code>inventaire.txt</code>.</p>${TRACE}<p>Au clavier, le compte rendu s'écrit avec <code>echo</code>, <code>&gt;</code> puis <code>&gt;&gt;</code>. Tu peux aussi passer par l'onglet « Bureau de PC-BOUTIQUE » : c'est le même PC.</p>${SAFE}`,
  objectives: [
    { t: 'C:\\Commun\\Saison-2026 contient Contrats, Factures et Photos', c: L => ['Contrats', 'Factures', 'Photos'].every(x => (N(L, 'C:\\Commun\\Saison-2026\\' + x) || {}).d) },
    { t: 'Les trois photos sont dans Photos, il n\'en reste aucune dans Vrac', c: L => ['Stade-1', 'Stade-2', 'Tribune'].every(x => N(L, `C:\\Commun\\Saison-2026\\Photos\\${x}.jpg`) && !N(L, `C:\\Commun\\Vrac\\${x}.jpg`)) },
    { t: 'Le contrat est copié dans Contrats, l\'original est toujours dans Vrac', c: L => !!N(L, 'C:\\Commun\\Saison-2026\\Contrats\\Contrat-Ondalis.pdf') && !!N(L, 'C:\\Commun\\Vrac\\Contrat-Ondalis.pdf') },
    { t: 'La facture est rangée dans Factures, elle n\'est plus dans Vrac', c: L => !!N(L, 'C:\\Commun\\Saison-2026\\Factures\\facture_092.pdf') && !N(L, 'C:\\Commun\\Vrac\\facture_092.pdf') },
    { t: 'doc1.txt s\'appelle maintenant Ouverture-boutique.txt', c: L => !!N(L, 'C:\\Commun\\Vrac\\Ouverture-boutique.txt') && !N(L, 'C:\\Commun\\Vrac\\doc1.txt') },
    { t: 'Il n\'y a plus de fichier .tmp dans Vrac, et la note de Hugo est toujours là', c: L => { const v = N(L, 'C:\\Commun\\Vrac'); return !!v && !Object.keys(v.k).some(k => k.endsWith('.tmp')) && !!v.k['a-lire.txt']; } },
    { t: 'inventaire.txt, dans Saison-2026, liste les fichiers rangés', c: L => { const n = N(L, 'C:\\Commun\\Saison-2026\\inventaire.txt'); return !!n && /stade-1\.jpg/i.test(n.x || '') && /contrat-ondalis\.pdf/i.test(n.x || ''); } },
    trace('support'),
  ],
  hints: ['Place-toi d\'abord au bon endroit : <code>cd C:\\Commun\\Vrac</code>, puis <code>dir</code> pour voir, et <code>type a-lire.txt</code> pour lire la note. Travaille ensuite dans l\'ordre de la note.', 'Deux points veulent dire « le dossier du dessus ». Depuis Vrac, <code>..\\Saison-2026</code> désigne donc le dossier voisin. <code>mkdir ..\\Saison-2026\\Photos</code> crée les deux niveaux d\'un coup.', 'L\'étoile remplace n\'importe quel nom : <code>move *.jpg destination</code> prend toutes les photos. Pour garder l\'original, c\'est <code>copy</code>, pas <code>move</code>. Pour renommer : <code>ren ancien nouveau</code>, sans chemin devant le nouveau nom.', 'La liste : va dans Saison-2026, puis <code>dir /s /b &gt; inventaire.txt</code>. <code>/s</code> descend dans les sous-dossiers, <code>/b</code> garde les noms seuls, <code>&gt;</code> envoie le tout dans un fichier au lieu de l\'écran. Le compte rendu : <code>echo Fait : … &gt; Compte-rendu.txt</code> pour la première ligne, <code>&gt;&gt;</code> pour les deux suivantes, qui s\'ajoutent. Il se trouve dans <code>C:\\Users\\support\\Desktop</code>. Pour contrôler d\'un coup d\'œil, <code>tree /f</code> dessine l\'arborescence avec ses fichiers.'],
  solutionSteps: ['Sur le bureau : Explorateur, Ce PC, Disque local (C:), Commun, Vrac. Lire a-lire.', 'Créer Saison-2026 et ses trois dossiers, déplacer les photos et la facture, copier le contrat.', 'Renommer doc1 et supprimer les deux fichiers .tmp.', 'L\'inventaire se fait au clavier : <code>dir /s /b &gt; inventaire.txt</code> depuis Saison-2026.'], ...play(3) },

// =================================================================== 4
{ id: 'btswin-4', n: 4, title: 'Un PC prêt pour la formation', level: 'Intermédiaire', mins: 25, routers: TERMS, consoles: ['bureau'], firstWindow: 'c:bureau',
  world: { host: 'PC-FORMATION', now: at(2026, 10, 6, 9, 30) },
  setup(L) {
    WP.install(L, 'Mozilla.Firefox.fr', '148.0'); WP.install(L, 'RARLab.WinRAR', '7.10.0'); WP.install(L, 'FastFree.PdfToolbar'); L.apps.forEach(a => { if (!a.sys) a.at = L.now - 86400000 * 33; });
    WP.addStartup(L, { n: 'Super PDF Toolbar', app: 'FastFree.PdfToolbar', pub: 'FastFree Soft', exe: 'pdftoolbar.exe', cpu: 6, mem: 240000 });
    fill(desk('support'), L, { 'Demande-Thomas.txt': 'De : Thomas (commercial)\nObjet : PC de formation pour jeudi\n\nBonjour, il me faudrait :\n- de quoi ouvrir les archives .zip et .7z\n- un lecteur vidéo\n- un navigateur à jour\nEt une barre « PDF » s\'affiche partout, on peut l\'enlever ?\nMerci !\n', 'Logitheque.txt': 'LOGITHÈQUE AURORA : logiciels autorisés\n\nNom              ID winget                            Licence\n7-Zip            7zip.7zip                            libre\nVLC              VideoLAN.VLC                         libre\nFirefox          Mozilla.Firefox.fr                   libre\nLibreOffice      TheDocumentFoundation.LibreOffice    libre\nNotepad++        Notepad++.Notepad++                  libre\n\nWinRAR : NON. Licence payante après 40 jours d\'essai, Aurora n\'en a pas acheté.\nTout autre logiciel : demander à Karim avant d\'installer.\n' });
    fill('C:\\Users\\support\\Downloads', L, { 'vlc-3.0.23-win64.exe': { s: 46000000, inst: { id: 'VideoLAN.VLC' } }, 'VLC-telechargement-gratuit.exe': { s: 9100000, inst: { id: 'VideoLAN.VLC', pub: null, extra: 'FastFree.PdfToolbar' } }, '7z2501-x64.exe': { s: 1640000, inst: { id: '7zip.7zip', pub: null } } }); WP.bootProcs(L);
  },
  brief: `<p><b>Mardi 6 octobre, 9 h 30.</b> PC-FORMATION doit servir jeudi. Thomas a écrit sa demande et Karim tient la liste des logiciels permis : les deux fichiers sont sur le bureau, <b>Demande-Thomas</b> et <b>Logitheque</b>.</p><ul><li>Retire ce qui n'a rien à faire là : l'indésirable et le logiciel sans licence.</li><li>Installe les deux logiciels qui répondent à la demande.</li><li>Mets Firefox à jour.</li><li>Relis la liste des applications pour prouver que le PC est conforme.</li></ul><p>Tu choisis l'outil : <b>Paramètres</b> et les installateurs de Téléchargements, ou <b>winget</b> dans l'onglet « Administrateur ».</p>${TRACE}`,
  objectives: [
    { t: 'La barre « Super PDF Toolbar » est désinstallée', c: L => !WP.app(L, 'FastFree.PdfToolbar') },
    { t: 'WinRAR, sans licence achetée, est désinstallé', c: L => !WP.app(L, 'RARLab.WinRAR') },
    { t: 'Un logiciel autorisé ouvre les archives .7z', c: L => !!WP.app(L, '7zip.7zip') },
    { t: 'Un lecteur vidéo autorisé est installé', c: L => !!WP.app(L, 'VideoLAN.VLC') },
    { t: 'Firefox est à jour', c: L => { const a = WP.app(L, 'Mozilla.Firefox.fr'); return !!a && WP.vcmp(a.v, WP.REPO[a.id].v) >= 0; } },
    { t: 'Vérification : liste des applications relue à la fin, tout est dans la logithèque', c: L => L.apps.every(a => a.sys || ['7zip.7zip', 'VideoLAN.VLC', 'Mozilla.Firefox.fr', 'TheDocumentFoundation.LibreOffice', 'Notepad++.Notepad++'].includes(a.id)) && !!WP.app(L, '7zip.7zip') && Math.max(last(L, 'wglist'), last(L, 'setpage', e => e.pg === 'apps')) > Math.max(last(L, 'install'), last(L, 'uninstall')) },
    trace('support'),
  ],
  hints: ['Lis les deux fichiers du bureau avant de toucher à quoi que ce soit. La demande dit le <b>besoin</b> (« ouvrir les archives »), la logithèque dit le <b>logiciel permis</b>.', 'Pour voir ce qui est installé : Paramètres, « Applications », ou <code>winget list</code>. Deux noms ne figurent pas dans la logithèque. Dans Paramètres, chacun a son bouton « Désinstaller ».', 'Pour installer, winget est le plus sûr : il va chercher le fichier de l\'éditeur et contrôle son empreinte. Dans Téléchargements, un des deux installateurs de VLC vient d\'un site douteux : compare les éditeurs.', 'Dans l\'onglet « Administrateur » : <code>winget install --id 7zip.7zip -e</code>. <code>install</code> demande une installation, <code>--id</code> désigne le logiciel par son identifiant unique, <code>-e</code> exige une correspondance exacte. Pour retirer un logiciel : <code>winget uninstall --id</code>, suivi de l\'ID lu dans <code>winget list</code>. Fais de même avec <code>VideoLAN.VLC</code>, puis <code>winget upgrade --id Mozilla.Firefox.fr</code> pour la mise à jour, et <code>winget list</code> pour vérifier.'],
  solutionSteps: ['Lire Demande-Thomas et Logitheque sur le bureau.', 'Paramètres, Applications : désinstaller Super PDF Toolbar et WinRAR.', 'Téléchargements : lancer 7z2501-x64.exe et vlc-3.0.23-win64.exe (éditeur vérifié VideoLAN), ou utiliser winget.', 'Mettre Firefox à jour : <code>winget upgrade --id Mozilla.Firefox.fr</code>.', 'Rouvrir Paramètres, Applications, et relire la liste. Remplir le compte rendu.'], ...play(4) },

// =================================================================== 5
{ id: 'btswin-5', n: 5, title: 'Une arrivée, un départ, un droit de trop', level: 'Intermédiaire', mins: 28, routers: TERMS, consoles: ['bureau'], firstWindow: 't:Administrateur',
  world: { host: 'PC-BOUTIQUE', now: at(2026, 10, 13, 8, 45) },
  setup(L) {
    WP.person(L, 'marie', 'Marie Faure', { admin: true, pw: 'Tournesol-4x4' }); WP.person(L, 'pascal', 'Pascal Huet', { last: at(2026, 9, 30, 17, 55), files: { 'Documents/': { 'Commandes-maillots.xlsx': sheet('Commandes de maillots', 'À reprendre par Marie.') } } }); WP.person(L, 'thomas', 'Thomas Vidal', { desc: 'Commercial' });
    fill(desk('support'), L, { 'Mouvements.txt': 'MOUVEMENTS DU PERSONNEL, boutique (transmis par Karim)\n\nARRIVÉE  Paul Rey, vendeur, aujourd\'hui\n         compte : paul    type : utilisateur standard\n         mot de passe provisoire, à changer à la première connexion\n\nDÉPART   Pascal Huet, mercredi 30 septembre\n         compte : pascal   BLOQUER le compte, NE PAS le supprimer\n         (Marie doit récupérer ses commandes)\n\nANOMALIE Marie Faure est administratrice du PC. Aucune raison : utilisateur standard.\n\nÀ CRÉER  un groupe local « Boutique » avec Marie et Paul\n' });
  },
  brief: `<p><b>Mardi 13 octobre, 8 h 45.</b> Karim te confie les comptes de PC-BOUTIQUE. Ce PC est <b>hors domaine</b> : ses comptes n'existent que sur lui.</p><p>La fiche <b>Mouvements</b>, sur le bureau, dit qui arrive, qui part et ce qui cloche. Applique-la à la lettre, puis relis la liste des administrateurs.</p><ul><li>Le mot de passe provisoire respecte la règle d'Aurora : <code>net accounts</code> affiche la longueur minimale.</li><li>Tu peux tout faire dans l'onglet « Administrateur », ou sur le bureau avec « Utilisateurs et groupes locaux ».</li></ul>${TRACE}`,
  objectives: [
    { t: 'Le compte paul existe, il est actif et porte le nom complet « Paul Rey »', c: L => { const u = WP.user(L, 'paul'); return !!u && u.on && low(u.full) === 'paul rey'; } },
    { t: 'Paul devra changer son mot de passe à sa première connexion', c: L => { const u = WP.user(L, 'paul'); return !!u && u.chg === true; } },
    { t: 'Le groupe local « Boutique » contient Marie et Paul, et personne d\'autre', c: L => inG(L, 'Boutique', 'marie') && inG(L, 'Boutique', 'paul') && WP.group(L, 'Boutique').m.length === 2 },
    { t: 'Marie est redevenue une utilisatrice standard', c: L => !inG(L, 'Administrateurs', 'marie') && inG(L, 'Utilisateurs', 'marie') },
    { t: 'Le compte de Pascal est bloqué, mais il existe toujours', c: L => { const u = WP.user(L, 'pascal'); return !!u && !u.on; } },
    { t: 'Vérification : la liste des administrateurs a été relue après le changement', c: L => { const m = last(L, 'member', e => e.g === 'Administrateurs' && !e.add); return m >= 0 && last(L, 'netgroup', e => e.n === 'Administrateurs') > m && !inG(L, 'Administrateurs', 'paul'); } },
    trace('support'),
  ],
  hints: ['Regarde avant d\'agir : <code>net user</code> liste les comptes, <code>net localgroup Administrateurs</code> montre qui commande ce PC. Note ce qui ne correspond pas à la fiche.', 'Créer un compte et le protéger se fait en une ligne : le nom, une étoile à la place du mot de passe, <code>/add</code>, puis les options <code>/fullname:"…"</code> et <code>/logonpasswordchg:yes</code>. Windows demande alors le mot de passe deux fois, sans l\'afficher.', 'Un groupe se crée avec <code>net localgroup Nom /add</code>. La même commande avec un compte derrière le nom du groupe y ajoute ce compte. Avec <code>/delete</code>, elle l\'en retire. Bloquer un compte : <code>/active:no</code>.', 'La ligne la plus longue : <code>net user paul * /add /fullname:"Paul Rey" /logonpasswordchg:yes</code>. <code>*</code> fait demander le mot de passe, <code>/add</code> crée le compte, <code>/fullname</code> donne le nom affiché, <code>/logonpasswordchg:yes</code> impose d\'en changer. Ensuite <code>net localgroup Administrateurs marie /delete</code> retire Marie du groupe (pas du PC), et <code>net user pascal /active:no</code> bloque le compte. Relis avec <code>net localgroup Administrateurs</code>.'],
  solutionSteps: ['Lire Mouvements. Ouvrir « Utilisateurs et groupes locaux » depuis le menu Démarrer et accepter la demande d\'élévation.', '« Nouvel utilisateur… » : paul, Paul Rey, mot de passe provisoire de 12 caractères au moins, case « L\'utilisateur doit changer le mot de passe » cochée.', 'Groupes, « Nouveau groupe… » : Boutique, puis « Ajouter un membre… » pour marie et paul.', 'Groupes, Administrateurs : retirer marie avec la croix.', 'Utilisateurs, pascal : « Désactiver le compte ».', 'Resélectionner le groupe Administrateurs pour relire ses membres, puis remplir le compte rendu.'], ...play(5) },

// =================================================================== 6
{ id: 'btswin-6', n: 6, title: 'À chacun sa clé', level: 'Intermédiaire', mins: 32, routers: { Administrateur: { el: true }, Paul: { as: 'paul' }, Invite: {} }, consoles: ['bureau'], firstWindow: 't:Administrateur',
  world: { host: 'PC-BOUTIQUE', now: at(2026, 10, 20, 11, 0) },
  setup(L) {
    WP.person(L, 'marie', 'Marie Faure', { pw: 'Tournesol-4x4' }); WP.person(L, 'paul', 'Paul Rey', { pw: 'Maillot-Vert-7' }); WP.person(L, 'antoine', 'Antoine Renaud', { desc: 'Billetterie' });
    const k = { u: 'système', sys: 1, el: true }; WP.groupAdd(L, k, 'Boutique', 'Vendeurs de la boutique'); WP.groupAdd(L, k, 'Caisse', 'Personnes qui tiennent la caisse'); L.groups.boutique.m.push('marie', 'paul'); L.groups.caisse.m.push('antoine');
    fill('C:\\Commun', L, { 'Habilitations.txt': 'TABLEAU DES HABILITATIONS, validé par Karim le 19 octobre 2026\n\nDossier      Groupe Boutique   Groupe Caisse   Administrateurs\nTarifs       lecture           modification    contrôle total\nCaisse       aucun accès       modification    contrôle total\nDirection    aucun accès       aucun accès     contrôle total\n\nRègle : les droits se donnent à des GROUPES, jamais à une personne.\n', 'Tarifs/': { 'Tarifs-2026.txt': 'Maillot domicile : 85 euros\nEcharpe : 20 euros\nCasquette : 22 euros\n' }, 'Caisse/': { 'Fond-de-caisse.xlsx': sheet('Fond de caisse', 'Montants du jour.') }, 'Direction/': { 'Salaires-boutique.xlsx': sheet('Salaires', 'Confidentiel.') } }, L.now - 86400000 * 20); N(L, 'C:\\Commun\\Tarifs').acl = { i: true, a: [['Tout le monde', 'F']] };
  },
  brief: `<p><b>Mardi 20 octobre, 11 h.</b> Paul est tombé sur les salaires de la boutique « en cherchant le tarif des écharpes ». Sur ce PC, tout le monde peut tout modifier.</p><p>Karim a validé un <b>tableau des habilitations</b> : <code>C:\\Commun\\Habilitations.txt</code>. Règle les droits de <b>Tarifs</b>, <b>Caisse</b> et <b>Direction</b> pour qu'ils y correspondent exactement.</p><ul><li>Des droits par <b>groupe</b>, jamais par personne.</li><li><b>Administrateurs</b> et <b>Système</b> gardent le contrôle total. Système est le compte de Windows lui-même : sans lui, le PC ne pourrait plus travailler sur ces dossiers.</li><li>Vérifie avec le compte de Paul : il a ouvert sa session dans l'onglet « Paul ».</li></ul>${TRACE}<p>Au bureau : clic sur le dossier, « Propriétés », onglets « Sécurité » et « Avancé ».</p>`,
  objectives: [
    { t: 'Tarifs : le groupe Boutique lit, mais ne modifie rien', c: L => ['marie', 'paul'].every(u => can(L, u, 'C:\\Commun\\Tarifs\\Tarifs-2026.txt', 'r') && !can(L, u, 'C:\\Commun\\Tarifs', 'w') && !can(L, u, 'C:\\Commun\\Tarifs\\Tarifs-2026.txt', 'w')) },
    { t: 'Tarifs et Caisse : le groupe Caisse modifie, sans contrôle total', c: L => ['Tarifs', 'Caisse'].every(d => can(L, 'antoine', 'C:\\Commun\\' + d, 'd') && (WP.rights(L, std(L, 'antoine'), 'C:\\Commun\\' + d) & 16) === 0) && (WP.aclOf(L, 'C:\\Commun\\Caisse') || []).some(e => e.w === 'Caisse') },
    { t: 'Caisse : le groupe Boutique n\'a aucun accès', c: L => ['marie', 'paul'].every(u => WP.rights(L, std(L, u), 'C:\\Commun\\Caisse') === 0) },
    { t: 'Direction : seuls Administrateurs et Système entrent', c: L => ['marie', 'paul', 'antoine'].every(u => WP.rights(L, std(L, u), 'C:\\Commun\\Direction') === 0) && WP.rights(L, std(L, 'support'), 'C:\\Commun\\Direction') === 31 },
    { t: 'Aucun droit donné à une personne ni à « Tout le monde » sur ces dossiers', c: L => T7.slice(1).every(d => { const a = WP.aclOf(L, 'C:\\Commun\\' + d) || []; return a.length > 0 && a.every(e => !L.users[low(e.w)] && !['Tout le monde', 'Utilisateurs authentifiés', 'Utilisateurs'].includes(e.w)) && a.some(e => e.w === 'Système' && e.p === 'F'); }) },
    { t: 'Vérifié pour Paul : lecture de Tarifs permise, accès refusé ailleurs', c: L => (WP.did(L, 'read', e => e.u === 'paul' && /tarifs/i.test(e.path)) && WP.did(L, 'denied', e => e.u === 'paul' && /tarifs|caisse|direction/i.test(e.path))) || (WP.did(L, 'effective', e => e.who === 'paul' && /tarifs$/i.test(e.path)) && WP.did(L, 'effective', e => e.who === 'paul' && /direction$/i.test(e.path))) },
    trace('support'),
  ],
  hints: ['Commence par lire le tableau (<code>type Habilitations.txt</code>), puis l\'état actuel d\'un dossier (<code>icacls Tarifs</code>). Repère les lignes de trop : « Tout le monde » et « Utilisateurs authentifiés ».', 'Les lignes marquées <code>(I)</code> viennent du dossier parent, par héritage. Tant que l\'héritage est là, tout le monde garde ses droits. Il faut donc le couper, puis redonner explicitement les droits utiles, sans oublier Administrateurs et Système.', 'Une seule commande peut couper et redonner : <code>icacls Dossier /inheritance:r /grant:r Groupe:(OI)(CI)Droit</code>. Tu peux écrire plusieurs groupes à la suite. Droits : <code>F</code> contrôle total, <code>M</code> modification, <code>RX</code> lecture. Pour Tarifs, il reste une ligne à retirer avec <code>/remove "Tout le monde"</code>.', 'Pour Tarifs : <code>icacls Tarifs /inheritance:r /grant:r Administrateurs:(OI)(CI)F Système:(OI)(CI)F Caisse:(OI)(CI)M Boutique:(OI)(CI)RX</code>. <code>/inheritance:r</code> retire les droits hérités, <code>/grant:r</code> pose ceux qui suivent, <code>(OI)(CI)</code> les étend aux fichiers et sous-dossiers. Caisse : la même sans Boutique. Direction : la même avec Administrateurs et Système seulement. Dans l\'onglet « Paul » : <code>type C:\\Commun\\Tarifs\\Tarifs-2026.txt</code> doit marcher, <code>cd C:\\Commun\\Direction</code> doit être refusé. <code>whoami</code> rappelle avec quel compte tu travailles.'],
  solutionSteps: ['Explorateur, C:, Commun : lire Habilitations.', 'Tarifs, « Propriétés », « Avancé », « Désactiver l\'héritage », « Convertir… ». Onglet « Sécurité », « Modifier… » : supprimer Tout le monde, Utilisateurs et Utilisateurs authentifiés ; ajouter Boutique (Lecture et exécution) et Caisse (Modification).', 'Caisse : même méthode, avec Caisse en Modification et sans Boutique.', 'Direction : même méthode, il ne reste qu\'Administrateurs et Système.', 'Onglet « Avancé », « Accès effectif », choisir paul sur Tarifs puis sur Direction. Remplir le compte rendu.'], ...play(6, ORDER6) },

// =================================================================== 7
{ id: 'btswin-7', n: 7, title: 'Trois pannes avant midi', level: 'Avancé', mins: 35, routers: TERMS, consoles: ['bureau'], firstWindow: 'c:bureau',
  world: { host: 'PC-ACCUEIL', now: at(2026, 11, 3, 10, 40) },
  setup(L) {
    WP.person(L, 'ines', 'Inès Morel', { pw: 'Tournesol-4x4' }); WP.install(L, 'PixSync.SynchroPhoto'); WP.install(L, 'Aurora.Guichet', '4.1.0'); L.broken['Aurora.Guichet'] = '4.1.0';
    WP.addStartup(L, { n: 'SynchroPhoto', app: 'PixSync.SynchroPhoto', pub: 'PixSync', exe: 'SynchroPhoto.exe', cpu: 88, mem: 1960000, disk: 34 });
    L.svcs.spooler.mode = 'disabled'; L.svcs.spooler.st = 'stop'; const p = L.printers[0]; WP.addJob(L, p, 'Affiche-geante.pdf', 'ines', { bad: true, pages: 48 }); WP.addJob(L, p, 'Badges-visiteurs.xlsx', 'ines', { pages: 2 });
    const m = 60000, a = WP.app(L, 'Aurora.Guichet'); WP.logEv(L, 'System', 'Erreur', 'Service Control Manager', 7031, 'Le service Spouleur d\'impression s\'est terminé de manière inattendue. Ceci s\'est produit 3 fois. L\'action corrective suivante va être effectuée dans 0 millisecondes : Aucune action.', L.now - 82 * m); WP.logEv(L, 'System', 'Information', 'Service Control Manager', 7040, 'Le type de démarrage du service Spouleur d\'impression est passé de Démarrage automatique à désactivé.', L.now - 79 * m); [64, 41, 12].forEach(x => WP.crash(L, a, L.now - x * m)); WP.logEv(L, 'Application', 'Avertissement', 'Microsoft-Windows-User Profiles Service', 1530, 'Windows a détecté que votre fichier de Registre est toujours utilisé par d\'autres applications ou services.', L.now - 90 * m); WP.bootProcs(L); L.procs.forEach(q => { if (q.n === 'SynchroPhoto.exe') q.stuck = 1; });
  },
  brief: `<p><b>Mardi 3 novembre, 10 h 40.</b> Inès, dans l'ordre : « Mon PC rame depuis ce matin. L'imprimante ne sort plus rien. Et le Guichet se ferme dès que je l'ouvre. J'ai une réunion à midi ! »</p><p>Trois symptômes, peut-être trois causes. Traite-les un par un :</p><ul><li><b>Lenteur</b> : trouve le programme qui sature le PC, arrête-le et empêche-le de revenir au démarrage.</li><li><b>Impression</b> : le service, son type de démarrage, et le document bloqué dans la file.</li><li><b>Guichet Aurora</b> : le journal <b>Application</b> dit pourquoi il se ferme. Une version corrigée existe.</li></ul><p>Termine par un <b>redémarrage</b> : une panne réparée ne revient pas.</p>${TRACE}`,
  objectives: [
    { t: 'Le programme qui saturait le processeur ne tourne plus', c: L => !running(L, 'SynchroPhoto.exe') },
    { t: 'Ce programme ne se lancera plus au démarrage', c: L => !WP.autoruns(L).some(s => s.n === 'SynchroPhoto') },
    { t: 'Le Spouleur d\'impression tourne, en démarrage automatique', c: L => L.svcs.spooler.st === 'run' && L.svcs.spooler.mode === 'auto' },
    { t: 'Plus aucun document bloqué dans la file de l\'imprimante', c: L => L.svcs.spooler.st === 'run' && !L.printers.some(p => p.q.some(j => j.bad)) },
    { t: 'L\'erreur du Guichet a été lue dans le journal Application', c: L => WP.did(L, 'wevt', e => e.log === 'Application' && e.ids.includes(1000)) },
    { t: 'Le Guichet est à jour et s\'ouvre sans planter', c: L => WP.did(L, 'run', e => e.id === 'Aurora.Guichet' && WP.vcmp(e.v, '4.2.1') >= 0) },
    { t: 'Après un redémarrage, le PC est fluide et l\'impression fonctionne', c: L => WP.did(L, 'reboot', e => !e.auto.includes('SynchroPhoto')) && WP.load(L).cpu < 40 && L.svcs.spooler.st === 'run' },
    trace('support'),
  ],
  hints: ['Un symptôme, un outil. Lenteur : Gestionnaire des tâches, colonne Processeur. Impression : Services, « Spouleur d\'impression ». Programme qui se ferme : Observateur d\'événements, journal Application, niveau Erreur.', 'Arrêter un programme ne suffit pas : il revient au prochain démarrage. Gestionnaire des tâches, « Applications de démarrage » permet de le désactiver. Au clavier, son raccourci se trouve dans <code>C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\StartUp</code>.', 'Le service est « Désactivé » : Windows refuse de le démarrer tant que son type n\'a pas changé. Avant de le relancer, vide son dossier d\'attente, sinon le document bloqué bloquera de nouveau tout le monde.', 'L\'impression, dans l\'onglet « Administrateur » : <code>del /q C:\\Windows\\System32\\spool\\PRINTERS\\*</code> efface les documents en attente, <code>sc config spooler start= auto</code> remet le démarrage automatique (l\'espace après = est obligatoire), <code>net start spooler</code> relance. Le Guichet : <code>winget upgrade --id Aurora.Guichet</code>, puis ouvre-le. Pour finir : <code>shutdown /r /t 0</code>, où <code>/r</code> veut dire redémarrer et <code>/t 0</code> sans attendre. Après le redémarrage, <code>tasklist | find "SynchroPhoto"</code> ne garde que les lignes qui contiennent ce nom (le signe | passe le résultat d\'une commande à la suivante), et <code>sc qc spooler</code> affiche le type de démarrage.'],
  solutionSteps: ['Gestionnaire des tâches : trier par Processeur, sélectionner SynchroPhoto, « Fin de tâche ». Puis « Applications de démarrage », SynchroPhoto, « Désactiver ».', 'Observateur d\'événements, Système : lire les événements 7031 et 7040 du Spouleur.', 'Invite administrateur : vider le dossier PRINTERS. Services, Spouleur d\'impression : type « Automatique », puis « Démarrer ».', 'Observateur d\'événements, Application : lire l\'erreur 1000 du Guichet, noter la version 4.1.0.', 'Mettre le Guichet à jour avec winget, puis l\'ouvrir depuis le menu Démarrer.', 'Redémarrer, vérifier la charge et l\'impression, remplir le compte rendu.'], ...play(7) },

// =================================================================== 8
{ id: 'btswin-8', n: 8, title: 'La salle de presse, jour de match', level: 'Avancé', mins: 45, routers: TERMS, consoles: ['bureau'], firstWindow: 'c:bureau',
  world: { host: 'PC-PRESSE', now: at(2026, 11, 14, 14, 0) },
  setup(L) {
    WP.person(L, 'presse-invite', 'Compte partagé presse', { admin: true, pw: 'Presse2025!!' }); WP.person(L, 'thomas', 'Thomas Vidal', { desc: 'Commercial' }); const k = { u: 'système', sys: 1, el: true }; WP.groupAdd(L, k, 'Presse', 'Journalistes et photographes accrédités');
    WP.install(L, 'StreamKit.Encodeur'); WP.addStartup(L, { n: 'Encodeur TV', app: 'StreamKit.Encodeur', pub: 'StreamKit', exe: 'EncodeurTV.exe', cpu: 71, mem: 3400000, disk: 12 });
    L.svcs.spooler.mode = 'demand'; L.svcs.spooler.st = 'stop'; L.printers[0].n = 'HP LaserJet Presse'; L.printers[0].where = 'Salle de presse'; WP.addJob(L, L.printers[0], 'Liste-accredites.docx', 'thomas', { pages: 3 });
    fill('C:\\Presse', L, { 'Accreditations/': { 'Accredites.csv': 'nom;media;badge\nLucie Morel;Agence Est Photo;P-07\n' }, 'Intro-match.mp4.txt': { s: 48000000, c: 'mp4' } }, L.now - 86400000);
    fill(desk('support'), L, { 'Demandes.txt': 'SALLE DE PRESSE : à finir avant 18 h (liste de Léa)\n\n1. Lucie Morel, photographe : compte « lucie », utilisateur standard, membre du\n   groupe Presse, mot de passe à changer à la première connexion.\n2. Le compte partagé « presse-invite » est administrateur (!) : lui retirer ce\n   droit et bloquer le compte.\n3. C:\\Presse\\Accreditations contient des données personnelles : groupe Presse en\n   modification, Administrateurs et Système en contrôle total, personne d\'autre.\n4. Le PC est lent. Encodeur TV n\'a plus de licence : le désinstaller.\n5. Installer VLC et corriger le nom de la vidéo C:\\Presse\\Intro-match.\n6. La liste des accrédités ne s\'imprime pas. Le service doit revenir à chaque\n   démarrage.\n7. Redémarrer, tout revérifier, écrire le compte rendu.\n' }); WP.bootProcs(L);
  },
  brief: `<p><b>Samedi 14 novembre, 14 h.</b> Coup d'envoi à 20 h. Hugo est malade, Léa gère la billetterie : la salle de presse est pour toi seul.</p><p>Léa a posé la liste sur le bureau : <b>Demandes</b>. Sept lignes, qui reprennent tout le cours : comptes, droits, applications, fichiers, services. Aucune commande ne t'est donnée : choisis tes outils et ton ordre.</p><ul><li>Une demande à la fois, et une vérification après chacune.</li><li>Ce qui touche à la sécurité passe d'abord.</li></ul>${TRACE}<p>Ce compte rendu peut devenir une vraie fiche de ton portfolio, si tu refais l'exercice sur une vraie machine.</p>`,
  objectives: [
    { t: 'Lucie a un compte standard, au nom complet, dans le groupe Presse, mot de passe à changer', c: L => { const u = WP.user(L, 'lucie'); return !!u && u.on && u.chg && low(u.full) === 'lucie morel' && inG(L, 'Presse', 'lucie') && !inG(L, 'Administrateurs', 'lucie'); } },
    { t: 'Le compte partagé n\'est plus administrateur et il est bloqué', c: L => { const u = WP.user(L, 'presse-invite'); return !inG(L, 'Administrateurs', 'presse-invite') && (!u || !u.on); } },
    { t: 'Accreditations : le groupe Presse modifie, les autres comptes standards n\'entrent pas', c: L => { const p = 'C:\\Presse\\Accreditations', a = WP.aclOf(L, p) || []; return a.some(e => e.w === 'Presse' && e.p === 'M') && WP.rights(L, std(L, 'thomas'), p) === 0 && WP.rights(L, std(L, 'support'), p) === 31 && a.every(e => !L.users[low(e.w)]); } },
    { t: 'Encodeur TV est désinstallé et ne tourne plus', c: L => !WP.app(L, 'StreamKit.Encodeur') && !running(L, 'EncodeurTV.exe') },
    { t: 'VLC est installé et la vidéo s\'appelle Intro-match.mp4', c: L => !!WP.app(L, 'VideoLAN.VLC') && !!N(L, 'C:\\Presse\\Intro-match.mp4') },
    { t: 'La liste des accrédités (les journalistes autorisés à entrer) est imprimée, le spouleur démarre automatiquement', c: L => L.printed.includes('Liste-accredites.docx') && L.svcs.spooler.mode === 'auto' && L.svcs.spooler.st === 'run' },
    { t: 'Le PC a redémarré après les corrections, et tout tient', c: L => { const r = last(L, 'reboot'); return r >= 0 && r > last(L, 'uninstall') && last(L, 'uninstall') >= 0 && WP.load(L).cpu < 40 && L.svcs.spooler.st === 'run'; } },
    trace('support'),
  ],
  hints: ['Commence par lire Demandes, puis fais l\'état des lieux : <code>net user</code>, <code>net localgroup Administrateurs</code>, Gestionnaire des tâches, Services. La sécurité d\'abord : lignes 1 à 3.', 'Tu as déjà fait chaque geste : comptes (mission 5), droits (mission 6), désinstallation (mission 4), extension (mission 2), service d\'impression (mission 7). Relis tes comptes rendus : ils servent à ça.', 'Pièges du jour. Le nom <b>Intro-match.mp4.txt</b> porte deux extensions, une seule est de trop. Le spouleur est en « Manuel » : le démarrer ne suffit pas, il faut aussi le passer en automatique. Et redémarre seulement <b>après</b> avoir désinstallé l\'encodeur.', 'Pour les droits : <code>icacls C:\\Presse\\Accreditations /inheritance:r /grant:r Administrateurs:(OI)(CI)F Système:(OI)(CI)F Presse:(OI)(CI)M</code>, qui retire les droits hérités et pose les trois lignes utiles. Le reste : <code>winget uninstall "Encodeur TV"</code>, <code>ren C:\\Presse\\Intro-match.mp4.txt Intro-match.mp4</code>, <code>sc config spooler start= auto</code>, <code>net start spooler</code>, <code>shutdown /r /t 0</code>. Chaque commande fait une seule chose : vérifie après chacune.'],
  solutionSteps: ['Utilisateurs et groupes locaux : créer lucie (standard, mot de passe à changer), l\'ajouter à Presse ; retirer presse-invite d\'Administrateurs et désactiver le compte.', 'C:\\Presse\\Accreditations, « Propriétés » : désactiver l\'héritage, garder Administrateurs et Système, ajouter Presse en Modification.', 'Paramètres, Applications : désinstaller Encodeur TV ; installer VLC avec winget.', 'Afficher les extensions, renommer la vidéo en Intro-match.mp4.', 'Services, Spouleur d\'impression : type « Automatique », « Démarrer ». La liste sort de l\'imprimante.', 'Redémarrer, revérifier, remplir le compte rendu.'], ...play(8) },
];
})(typeof window !== 'undefined' ? window : globalThis);
