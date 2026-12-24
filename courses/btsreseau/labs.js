/* Uptime — cours « Le réseau, de zéro » : les 8 missions. Chaque objectif lit l'état du réseau simulé (câbles, adresses,
   réglages, fichiers écrits), ou un événement réellement produit (ping reçu, page ouverte), jamais la frappe. */
(function (G) {
'use strict';
const X = G.RZ, V = X.vu;
if (!X || !X.moteur) throw new Error('btsreseau : engine.js doit être chargé avant labs.js');
const BOX = '192.168.1.1', IMP = '192.168.1.20', WEB = '203.0.113.10', AURORA = 'www.aurora-sport.fr', BILL = 'billetterie.aurora-sport.fr', TEX = 'commande.textile-nord.example';
const G1 = 'PC-GERANTE', C1 = 'CAISSE-01';
const cr = { t: 'Le compte rendu a ses trois lignes : Fait, Pourquoi, Vérifié', c: (L, api) => api.cr(L) };
const f = (L, api, n) => api.fichier(L, n);
const pingOk = (L, d, ip) => V(L, 'ping', e => (!d || e.d === d) && e.ip === ip && e.ok);
const cable = (L, d, p) => X.cableA(L, d, p), bout = (L, d, p) => { const c = cable(L, d, p); return c ? X.autre(c, d, p) : null; };
const taper = (L, n, lignes) => { const S = X.moteur.session(L, n); lignes.forEach(l => X.moteur.exec(S, l)); };
// Met un poste dans l'état « aucun serveur DHCP n'a répondu »
const secours = (L, X2, n) => { const N = L.D[n].nic; N.bail = null; N.mode = 'dhcp'; N.apipa = '169.254.' + (X2.hachage(N.mac) % 200 + 20) + '.' + (X2.hachage(n) % 200 + 20); };
const crNote = '<p class="mu">Pour finir, écris trois lignes de compte rendu, au terminal ou dans l\'onglet « Ticket ». Elles iront dans ton portfolio.</p>';

G.LABS = [
// ================================================================ 1
{ id: 'btsreseau-1', n: 1, title: 'La caisse est muette', level: 'Fondation', mins: 15,
  routers: { [C1]: {} }, consoles: ['plan', 'ticket'], vues: ['cable'], firstWindow: 'c:plan',
  ticket: { n: 'INC-2041', de: 'Marie', objet: 'La caisse n\'a plus de réseau', h: '9 h 05', texte: '<p>Bonjour, j\'ai déplacé le comptoir ce week-end. Depuis, la caisse affiche « hors ligne ». J\'ouvre demain matin !</p><p class="mu">Note de Léa : la caisse va sur la prise murale P2. Regarde aussi le coffret, Marie a rangé les câbles.</p>' },
  prep: (L, X2) => { X2.debrancher(L, 'c2', 'b'); X2.debrancher(L, 'c6', 'b'); L.D[C1].nic.bail = null; L.D[C1].nic.dernier = null; },
  brief: `<p>Marie, la gérante de la boutique éphémère, a déplacé son comptoir. La caisse n'a plus de réseau. Léa t'envoie sur place.</p><p><b>Rien ne peut casser ici.</b> Le bouton « Réinitialiser », en haut, remet tout comme au départ.</p><ol><li>Dans « Plan et câblage », branche le cordon de la caisse dans la prise murale <b>P2</b>.</li><li>Dans le coffret, relie le port <b>2</b> du panneau au port <b>2</b> du switch.</li><li>Vérifie que le voyant de la caisse s'allume en vert.</li><li>Dans le terminal CAISSE-01, tape <code>ping 192.168.1.1</code>, puis Entrée. C'est une façon de demander à la box : « tu m'entends ? ».</li></ol>${crNote}`,
  objectives: [
    { t: 'Le cordon de la caisse arrive dans la prise murale P2', c: L => { const o = bout(L, C1, 'eth'); return !!o && o.d === 'MUR' && o.p === 'P2'; } },
    { t: 'Le port 2 du panneau est relié à un port du switch', c: L => { const o = bout(L, 'PANNEAU', '2'); return !!o && o.d === 'SW-BOUT'; } },
    { t: 'Le voyant de la caisse est vert : le lien est établi', c: (L, api) => api.lien(L, C1).ok },
    { t: 'La caisse a reçu ses réglages de la box', c: (L, api) => api.bailDe(L, C1) },
    { t: 'La box répond au ping lancé depuis la caisse', c: L => pingOk(L, C1, BOX) }, cr],
  hints: ['Commence par la caisse, à gauche du plan. Son cordon bleu pend dans le vide : le bout libre est entouré.', 'Clique sur ce bout libre pour le prendre en main, puis clique sur la prise P2 dans le mur. Le voyant reste éteint : il manque encore un morceau du chemin.', 'Dans le coffret, un cordon gris pend sous le port 2 du panneau. Prends son bout libre et branche-le sur le port 2 du switch. Le voyant de la caisse devient vert.', 'Ouvre l\'onglet CAISSE-01, tape <code>ping 192.168.1.1</code> puis Entrée : « ping » est la commande, « 192.168.1.1 » est l\'adresse de la box. Quatre réponses, c\'est gagné. Pour le compte rendu, ouvre « Ticket », remplis les trois cases et enregistre.'],
  solutionSteps: ['Plan et câblage : prends le bout libre du cordon de la caisse et branche-le dans la prise P2.', 'Prends le bout libre du cordon gris (port 2 du panneau) et branche-le sur le port 2 du switch : le voyant s\'allume.', 'Terminal CAISSE-01 : <code>ping 192.168.1.1</code>.', 'Ticket : remplis « Fait », « Pourquoi » et « Vérifié », puis enregistre.'],
  solve: L => { if (!cable(L, 'MUR', 'P2')) X.brancher(L, 'c2', 'b', 'MUR', 'P2'); if (!cable(L, 'SW-BOUT', '2')) X.brancher(L, 'c6', 'b', 'SW-BOUT', '2'); taper(L, C1, ['ping 192.168.1.1']); X.ecrireCr(L, { fait: 'cordon de la caisse rebranché en P2, port 2 du panneau relié au switch', pourquoi: 'deux câbles débranchés pendant le déplacement du comptoir', verifie: 'voyant vert et ping de la box réussi' }); } },

// ================================================================ 2
{ id: 'btsreseau-2', n: 2, title: 'La fiche réseau du poste', level: 'Fondation', mins: 20,
  routers: { [G1]: {} }, consoles: ['param', 'ticket'], libres: ['plan', 'web', 'box', 'trames'], vuesLibres: ['cable', 'trajet', 'table', 'catalogue', 'zones'], firstWindow: 't:' + G1,
  ticket: { n: 'DEM-0312', de: 'Hugo', objet: 'Fiche réseau du poste de la gérante', h: '9 h 40', texte: '<p>Salut ! Tant que tu es à la boutique, peux-tu relever les réglages réseau du poste de Marie ? Le jour où il tombera en panne, on saura à quoi il ressemblait quand tout allait bien.</p><p>Il me faut aussi la preuve que la box et l\'imprimante répondent.</p>' },
  brief: `<p>Hugo prépare la documentation de la boutique. Il veut une <b>fiche réseau</b> du poste de Marie, prise un jour où tout fonctionne.</p><ul><li>Enregistre les réglages complets du poste dans <code>fiche.txt</code> : l'adresse IP, mais aussi l'adresse MAC, que Windows appelle « adresse physique » (le chapitre 3 l'expliquera).</li><li>Ajoute à la suite le résultat d'un ping vers la box (<code>192.168.1.1</code>), puis vers l'imprimante (<code>192.168.1.20</code>).</li><li>Fais aussi un ping vers <code>192.168.1.77</code>, une adresse que personne n'utilise, pour voir à quoi ressemble un échec.</li><li>Écris l'adresse de la passerelle, seule, dans <code>passerelle.txt</code>.</li></ul><p>Rappel : <code>commande > fichier</code> crée le fichier, <code>commande >> fichier</code> ajoute à la fin.</p>${crNote}`,
  objectives: [
    { t: 'fiche.txt contient les réglages complets du poste (adresse IP et adresse MAC)', c: (L, api) => { const s = f(L, api, 'fiche.txt'), c = api.conf(L, G1); return !!c.ip && s.includes(c.ip) && s.toLowerCase().includes(c.mac); } },
    { t: 'fiche.txt contient une réponse de la box au ping', c: (L, api) => /Réponse de 192\.168\.1\.1 : octets/.test(f(L, api, 'fiche.txt')) },
    { t: 'fiche.txt contient une réponse de l\'imprimante au ping', c: (L, api) => /Réponse de 192\.168\.1\.20 : octets/.test(f(L, api, 'fiche.txt')) },
    { t: 'L\'adresse 192.168.1.77 a été testée : personne n\'y répond', c: L => V(L, 'ping', e => e.ip === '192.168.1.77' && e.etat === 'injoignable') },
    { t: 'passerelle.txt contient l\'adresse de la passerelle, et rien d\'autre', c: (L, api) => f(L, api, 'passerelle.txt').trim() === api.conf(L, G1).gw }, cr],
  hints: ['La commande qui montre les réglages réseau est <code>ipconfig</code>. Avec l\'option <code>/all</code>, elle montre tout, adresse MAC comprise (la ligne « Adresse physique »). Regarde d\'abord le résultat à l\'écran.', 'Pour envoyer un résultat dans un fichier, ajoute <code>> fiche.txt</code> à la fin de la commande. L\'écran reste vide : c\'est normal, le texte est parti dans le fichier. <code>type fiche.txt</code> le montre.', 'Pour les pings, utilise <code>>></code> : avec un seul chevron, tu effacerais les réglages déjà enregistrés. La passerelle est sur la ligne « Passerelle par défaut ».', 'Dans l\'ordre : <code>ipconfig /all > fiche.txt</code>, <code>ping 192.168.1.1 >> fiche.txt</code>, <code>ping 192.168.1.20 >> fiche.txt</code>, <code>ping 192.168.1.77</code>, <code>echo 192.168.1.1 > passerelle.txt</code>. Puis le compte rendu : <code>echo Fait : … > compte-rendu.txt</code>, et deux lignes de plus avec <code>>></code>.'],
  solution: { [G1]: `hostname
getmac
ipconfig
ipconfig /all
ipconfig /all > fiche.txt
ping 192.168.1.1
ping 192.168.1.1 >> fiche.txt
ping 192.168.1.20 >> fiche.txt
ping 192.168.1.77
type fiche.txt
echo 192.168.1.1 > passerelle.txt
type passerelle.txt
echo Fait : fiche réseau de PC-GERANTE enregistrée dans fiche.txt > compte-rendu.txt
echo Pourquoi : garder un état de référence avant la première panne >> compte-rendu.txt
echo Vérifié : la box et l'imprimante répondent au ping >> compte-rendu.txt
type compte-rendu.txt` } },

// ================================================================ 3
{ id: 'btsreseau-3', n: 3, title: 'Qui se cache derrière cette adresse ?', level: 'Fondation', mins: 20,
  routers: { [G1]: {} }, consoles: ['ticket'], firstWindow: 't:' + G1,
  ticket: { n: 'DEM-0315', de: 'Karim', objet: 'Appareil inconnu en 192.168.1.60', h: '10 h 20', texte: '<p>Je vois un « appareil inconnu » en 192.168.1.60 dans la liste de la box de la boutique. Un voisin branché chez nous, ou un de nos équipements ? Je veux un nom, pas une supposition.</p><p>Profites-en pour vérifier que 192.168.1.20 est bien notre imprimante.</p>' },
  prep: L => { L.D[G1].fichiers['inventaire.txt'] = 'INVENTAIRE DE LA BOUTIQUE (relevé des étiquettes par Hugo)\nNom           Adresse MAC         Emplacement\nPC-GERANTE    A4-BB-6D-1F-30-52   bureau\nCAISSE-01     A4-BB-6D-1F-30-51   comptoir\nIMP-BOUTIQUE  3C-2A-F4-77-0A-20   bureau\nECRAN-PUB     48-8F-5A-6C-11-60   vitrine\nBOX-BOUT      44-A6-1E-90-00-01   coffret\n'; },
  brief: `<p>Karim, le directeur informatique, a repéré un appareil sans nom à l'adresse <code>192.168.1.60</code>. Une adresse IP peut changer ; l'adresse MAC, elle, est écrite sur l'étiquette de chaque appareil. C'est elle qui donnera le nom.</p><ul><li>Fais parler l'appareil avec un ping, puis lis son adresse MAC dans la table ARP.</li><li>Compare-la au fichier <code>inventaire.txt</code>, déjà présent dans le dossier.</li><li>Enregistre la table ARP dans <code>voisins.txt</code> : elle doit contenir la box, l'imprimante et l'inconnu.</li><li>Écris le nom trouvé dans <code>inconnu.txt</code>.</li><li>Garde la preuve pour l'imprimante : sa ligne ARP dans <code>imprimante.txt</code>.</li></ul>${crNote}`,
  objectives: [
    { t: 'Le poste connaît l\'adresse MAC de 192.168.1.60', c: L => !!(L.D[G1].arp['192.168.1.60'] || {}).mac },
    { t: 'voisins.txt montre les adresses MAC de la box, de l\'imprimante et de l\'inconnu', c: (L, api) => ['44-a6-1e-90-00-01', '3c-2a-f4-77-0a-20', '48-8f-5a-6c-11-60'].every(m => f(L, api, 'voisins.txt').toLowerCase().includes(m)) },
    { t: 'inconnu.txt donne le bon nom d\'appareil', c: (L, api) => { const s = f(L, api, 'inconnu.txt').toUpperCase(); return s.includes('ECRAN-PUB') && !/CAISSE|IMP-|BOX-|PC-GER/.test(s); } },
    { t: 'imprimante.txt prouve que 192.168.1.20 est bien l\'imprimante', c: (L, api) => { const s = f(L, api, 'imprimante.txt').toLowerCase(); return s.includes(IMP) && s.includes('3c-2a-f4-77-0a-20'); } }, cr],
  hints: ['Ton poste ne connaît l\'adresse MAC d\'une machine qu\'après lui avoir parlé. Commence donc par un ping vers 192.168.1.60, puis affiche la table avec <code>arp -a</code>.', 'Lis les six groupes de l\'adresse MAC en face de 192.168.1.60. Ouvre l\'inventaire avec <code>type inventaire.txt</code> et cherche la même suite. Majuscules ou minuscules, c\'est la même adresse.', 'Pour que la table contienne les trois appareils, il faut leur avoir parlé à tous les trois : la box (.1), l\'imprimante (.20) et l\'inconnu (.60). Ensuite, <code>arp -a > voisins.txt</code>.', '<code>ping 192.168.1.60</code>, <code>ping 192.168.1.20</code>, <code>ping 192.168.1.1</code>, <code>arp -a > voisins.txt</code>, <code>arp -a 192.168.1.20 > imprimante.txt</code> (une seule adresse, donc une seule ligne), <code>findstr /i 48-8f inventaire.txt</code> qui trouve la ligne de l\'inconnu, puis <code>echo ECRAN-PUB > inconnu.txt</code>.'],
  solution: { [G1]: `type inventaire.txt
hostname
arp -a
ping -n 2 192.168.1.60
arp -a 192.168.1.60
findstr /i 48-8f inventaire.txt
echo ECRAN-PUB > inconnu.txt
ping -n 2 192.168.1.20
ping -n 2 192.168.1.1
arp -a > voisins.txt
arp -a 192.168.1.20 > imprimante.txt
type voisins.txt
echo Fait : appareil 192.168.1.60 identifié, c'est ECRAN-PUB > compte-rendu.txt
echo Pourquoi : il ne donne pas son nom à la box, mais son adresse MAC est dans l'inventaire >> compte-rendu.txt
echo Vérifié : table ARP comparée aux étiquettes, imprimante confirmée >> compte-rendu.txt` } },

// ================================================================ 4
{ id: 'btsreseau-4', n: 4, title: 'Une adresse en 169.254', level: 'Intermédiaire', mins: 25,
  routers: { [G1]: {}, [C1]: {} }, solOrder: [C1, G1], consoles: ['param', 'box', 'ticket'], firstWindow: 't:' + G1,
  ticket: { n: 'INC-2047', de: 'Marie', objet: 'Deux postes sans réseau après la coupure de courant', h: '11 h 15', texte: '<p>Le courant a sauté tôt ce matin. Depuis, mon poste ne va plus sur Internet, et la caisse non plus. Les câbles sont bien branchés, j\'ai vérifié, les voyants sont verts !</p><p class="mu">Note de Hugo : la caisse a servi au siège la semaine dernière, pour une démonstration.</p>' },
  prep: (L, X2) => { secours(L, X2, G1); X2.reglerIp(L, C1, { mode: 'manuel', ip: '10.10.10.77', masque: '255.255.255.0', gw: '10.10.10.1' }); X2.reglerDns(L, C1, { mode: 'manuel', dns: ['10.10.20.10'] }); delete L.D['BOX-BOUT'].dhcp.baux[L.D[C1].nic.mac]; delete L.D['BOX-BOUT'].dhcp.baux[L.D[G1].nic.mac]; },
  brief: `<p>Coupure de courant à la boutique. Les voyants sont verts, mais <b>deux postes n'ont pas de réseau</b>. Même symptôme, deux causes différentes.</p><ul><li>Lis les réglages de chaque poste avant de toucher à quoi que ce soit.</li><li>Répare les deux : à la boutique, tous les postes sont en automatique (DHCP), adresse et DNS.</li><li>Depuis PC-GERANTE, prouve que la caisse répond.</li></ul>${crNote}`,
  objectives: [
    { t: 'PC-GERANTE a reçu une adresse de la box', c: (L, api) => api.bailDe(L, G1) },
    { t: 'CAISSE-01 demande son adresse automatiquement (DHCP)', c: L => L.D[C1].nic.mode === 'dhcp' },
    { t: 'CAISSE-01 reçoit aussi son serveur DNS automatiquement', c: L => L.D[C1].nic.dnsMode === 'dhcp' },
    { t: 'CAISSE-01 a reçu une adresse de la box', c: (L, api) => api.bailDe(L, C1) },
    { t: 'La box répond au ping lancé depuis la caisse', c: L => pingOk(L, C1, BOX) },
    { t: 'La caisse répond au ping lancé depuis PC-GERANTE', c: (L, api) => { const ip = api.conf(L, C1).ip; return ip !== '10.10.10.77' && pingOk(L, G1, ip); } }, cr],
  hints: ['Lance <code>ipconfig</code> sur chacun des deux postes et compare. L\'une des adresses commence par 169.254, l\'autre par 10.10.10. Aucune des deux ne va dans le réseau 192.168.1 de la boutique.', '169.254 : le poste a demandé une adresse et n\'a pas eu de réponse, car la box redémarrait. Il suffit de redemander. 10.10.10.77 : quelqu\'un a écrit cette adresse à la main, au siège. Redemander ne servira à rien tant que la carte n\'est pas repassée en automatique.', 'Sur la caisse, <code>netsh interface ip show config</code> confirme « DHCP activé : Non ». Il y a deux réglages à remettre en automatique : l\'adresse, puis le serveur DNS. Tu peux aussi le faire dans « Paramètres Windows ».', 'Sur PC-GERANTE : <code>ipconfig /renew</code>. Sur CAISSE-01 : <code>netsh interface ip set address name="Ethernet" source=dhcp</code>, puis la même commande avec <code>dns</code> à la place de <code>address</code>. Vérifie avec <code>ping 192.168.1.1</code>. Enfin, relève l\'adresse de la caisse avec <code>ipconfig</code>, et lance un ping vers cette adresse (ou vers le nom <code>caisse-01</code>) depuis PC-GERANTE.'],
  solution: { [C1]: `ipconfig /all
ipconfig /renew
netsh interface ip show config
netsh interface ip set address name="Ethernet" source=dhcp
netsh interface ip set dns name="Ethernet" source=dhcp
netsh interface ip show config
ipconfig
ping 192.168.1.1`, [G1]: `ipconfig
ping 192.168.1.1
ipconfig /renew
ipconfig /all
ping 192.168.1.1
ping caisse-01
arp -a
echo Fait : ipconfig /renew sur PC-GERANTE, caisse repassée en automatique > compte-rendu.txt
echo Pourquoi : la box redémarrait pour l'un, une adresse du siège était écrite à la main sur l'autre >> compte-rendu.txt
echo Vérifié : les deux postes ont une adresse de la box et répondent au ping >> compte-rendu.txt` } },

// ================================================================ 5
{ id: 'btsreseau-5', n: 5, title: 'Le site répond, mais pas à son nom', level: 'Intermédiaire', mins: 25,
  routers: { [G1]: {} }, consoles: ['web', 'param', 'ticket'], garde: [G1], firstWindow: 't:' + G1,
  ticket: { n: 'INC-2052', de: 'Marie', objet: 'Aucun site ne s\'ouvre, et la billetterie est « en panne »', h: '14 h 10', texte: '<p>Plus aucun site ne s\'ouvre. Pourtant, l\'imprimante marche. Un ami est passé hier « accélérer Internet », il a changé un réglage.</p><p>Autre chose : une cliente me montre un prospectus avec l\'adresse <b>boutik.aurora-sport.fr</b>. Elle dit qu\'elle ne marche pas chez elle non plus.</p>' },
  prep: (L, X2) => { X2.reglerDns(L, G1, { mode: 'manuel', dns: ['192.168.1.53'] }); L.D[G1].cdns = { [BILL]: { ip: '203.0.113.70', ttl: 3600 } }; },
  brief: `<p>À la boutique, plus aucun site ne s'ouvre par son nom. L'imprimante, elle, fonctionne. Le réseau local n'est donc pas en cause.</p><ul><li>Prouve que le site d'Aurora répond quand on utilise son adresse, <code>203.0.113.10</code>.</li><li>Interroge l'annuaire de la box, <code>192.168.1.1</code>, pour savoir s'il connaît <code>www.aurora-sport.fr</code>.</li><li>Répare le réglage DNS du poste : retour en automatique.</li><li>La billetterie garde une vieille adresse en mémoire : fais-la oublier.</li><li>Ouvre <code>https://www.aurora-sport.fr</code> et <code>https://billetterie.aurora-sport.fr</code>, au terminal ou dans le navigateur.</li><li>Écris dans <code>nom-faux.txt</code> le nom du prospectus qui n'existe pas dans l'annuaire.</li></ul>${crNote}`,
  objectives: [
    { t: 'Le site d\'Aurora répond au ping par son adresse, 203.0.113.10', c: L => V(L, 'ping', e => e.cible === WEB && e.ok) },
    { t: 'L\'annuaire de la box a donné l\'adresse de www.aurora-sport.fr', c: L => V(L, 'nslookup', e => e.serveur === BOX && e.nom === AURORA && e.ip === WEB) },
    { t: 'PC-GERANTE reçoit son serveur DNS automatiquement', c: L => L.D[G1].nic.dnsMode === 'dhcp' },
    { t: 'La vieille adresse de la billetterie est oubliée', c: L => (L.D[G1].cdns[BILL] || {}).ip !== '203.0.113.70' },
    { t: 'Le site et la billetterie s\'ouvrent par leur nom (code 200)', c: (L, api) => [AURORA, BILL].every(h => V(L, 'web', e => e.host === h && e.code === 200)) && api.site(L, G1, 'https://' + BILL) },
    { t: 'nom-faux.txt contient le nom qui n\'existe pas', c: (L, api) => /boutik\.aurora-sport\.fr/i.test(f(L, api, 'nom-faux.txt')) && V(L, 'nslookup', e => /^boutik/.test(e.nom) && e.err === 'inconnu') }, cr],
  hints: ['Compare deux pings : l\'un vers <code>203.0.113.10</code>, l\'autre vers <code>www.aurora-sport.fr</code>. Le premier passe, le second ne trouve pas l\'hôte. Le chemin est bon ; c\'est la traduction du nom qui échoue.', '<code>nslookup www.aurora-sport.fr</code> montre à qui le poste s\'adresse : 192.168.1.53, une adresse où personne n\'écoute. Ajoute l\'adresse de la box à la fin de la commande pour interroger l\'autre annuaire.', 'Remets le serveur DNS en automatique avec netsh ou dans « Paramètres Windows ». Ensuite, <code>ipconfig /displaydns</code> montre la vieille adresse de la billetterie, encore en mémoire. Une option d\'ipconfig vide cette mémoire.', '<code>ping 203.0.113.10</code>, <code>nslookup www.aurora-sport.fr 192.168.1.1</code>, <code>netsh interface ip set dns name="Ethernet" source=dhcp</code>, <code>ipconfig /flushdns</code> qui vide la mémoire, <code>curl -I https://www.aurora-sport.fr</code>, <code>curl -I https://billetterie.aurora-sport.fr</code>, <code>nslookup boutik.aurora-sport.fr</code>, puis <code>echo boutik.aurora-sport.fr > nom-faux.txt</code>.'],
  solution: { [G1]: `ping www.aurora-sport.fr
ping 203.0.113.10
nslookup www.aurora-sport.fr
nslookup www.aurora-sport.fr 192.168.1.1
netsh interface ip show config
netsh interface ip set dns name="Ethernet" source=dhcp
nslookup www.aurora-sport.fr
ipconfig /displaydns
ping billetterie.aurora-sport.fr
ipconfig /flushdns
ping billetterie.aurora-sport.fr
curl -I https://www.aurora-sport.fr
curl -I https://billetterie.aurora-sport.fr
nslookup boutik.aurora-sport.fr
echo boutik.aurora-sport.fr > nom-faux.txt
echo Fait : serveur DNS remis en automatique et mémoire DNS vidée > compte-rendu.txt
echo Pourquoi : le poste interrogeait 192.168.1.53, une adresse où il n'y a aucun annuaire >> compte-rendu.txt
echo Vérifié : le site et la billetterie s'ouvrent par leur nom, code 200 >> compte-rendu.txt` } },

// ================================================================ 6
{ id: 'btsreseau-6', n: 6, title: 'Où s\'arrête le voyage ?', level: 'Intermédiaire', mins: 25,
  routers: { [G1]: {} }, consoles: ['plan', 'web', 'ticket'], vues: ['trajet'], firstWindow: 't:' + G1,
  ticket: { n: 'INC-2058', de: 'Marie', objet: 'Impossible de commander chez Textile Nord', h: '15 h 30', texte: '<p>Je dois commander 200 maillots avant 18 h, et le site de Textile Nord ne s\'ouvre pas. Leur standard me dit que « ça vient de chez vous ». Les autres sites marchent.</p><p class="mu">Note de Léa : si c\'est au-delà de la box, on passe par Ondalis. Donne-leur l\'endroit exact, pas « ça marche pas ».</p>' },
  prep: L => { L.D['FAI-3'].trou = 'cli'; },
  brief: `<p>Le site de commande de Textile Nord, <code>commande.textile-nord.example</code>, ne s'ouvre plus. Avant d'accuser quelqu'un, trouve <b>où</b> le voyage s'arrête.</p><ul><li>Écarte les causes proches : la box répond-elle ? Le site d'Aurora aussi ?</li><li>Vérifie que l'annuaire connaît le nom du fournisseur.</li><li>Enregistre deux itinéraires : <code>trace-aurora.txt</code> (celui qui marche) et <code>trace-textile.txt</code> (celui qui échoue).</li><li>Écris à Ondalis, dans <code>message-ondalis.txt</code>, l'adresse du <b>dernier routeur qui répond</b> et le nom du site visé.</li></ul><p>Un tracert qui échoue va jusqu'à 30 lignes. L'option <code>-h 8</code> l'arrête à 8 sauts.</p>${crNote}`,
  objectives: [
    { t: 'La box et le site d\'Aurora répondent au ping', c: L => pingOk(L, G1, BOX) && pingOk(L, G1, WEB) },
    { t: 'L\'annuaire donne une adresse pour commande.textile-nord.example', c: L => V(L, 'nslookup', e => e.nom === TEX && !!e.ip) },
    { t: 'trace-aurora.txt contient un itinéraire complet, jusqu\'à 203.0.113.10', c: (L, api) => { const s = f(L, api, 'trace-aurora.txt'); return /Détermination/.test(s) && /^\s*\d+ .*ms.*\[?203\.0\.113\.10\]?/m.test(s); } },
    { t: 'trace-textile.txt montre un itinéraire qui s\'interrompt', c: (L, api) => { const s = f(L, api, 'trace-textile.txt'); return /textile-nord|192\.0\.2\.130/.test(s) && /192\.0\.2\.6/.test(s) && /\*.*Délai/.test(s); } },
    { t: 'message-ondalis.txt cite le dernier routeur qui répond et le site visé', c: (L, api) => { const s = f(L, api, 'message-ondalis.txt'); return /\b192\.0\.2\.6\b/.test(s) && /textile/i.test(s); } }, cr],
  hints: ['Va du plus proche au plus lointain : ping de la box, ping du site d\'Aurora, puis ping du fournisseur. Le premier qui échoue t\'indique de quel côté chercher.', '<code>nslookup commande.textile-nord.example</code> répond : le nom n\'est donc pas en cause. Pour voir le chemin, utilise <code>tracert</code>, suivi du nom.', 'Dans le tracert du fournisseur, les premières lignes ont des temps en millisecondes, puis viennent les étoiles. Le dernier routeur qui répond est sur la dernière ligne avec des temps.', '<code>tracert www.aurora-sport.fr > trace-aurora.txt</code>, <code>tracert -h 8 commande.textile-nord.example > trace-textile.txt</code> (8 sauts au plus), <code>type trace-textile.txt</code>. Le dernier à répondre est 192.0.2.6 : <code>echo Textile Nord injoignable, dernier routeur 192.0.2.6 > message-ondalis.txt</code>.'],
  solution: { [G1]: `ping 192.168.1.1
ping www.aurora-sport.fr
ping commande.textile-nord.example
nslookup commande.textile-nord.example
curl -I https://www.aurora-sport.fr
tracert -d www.aurora-sport.fr
tracert www.aurora-sport.fr
tracert www.aurora-sport.fr > trace-aurora.txt
tracert -h 8 commande.textile-nord.example
tracert -h 8 commande.textile-nord.example > trace-textile.txt
type trace-textile.txt
echo Bonjour, commande.textile-nord.example est injoignable. Dernier routeur qui répond : 192.0.2.6 > message-ondalis.txt
type message-ondalis.txt
echo Fait : itinéraire relevé et transmis à Ondalis > compte-rendu.txt
echo Pourquoi : la coupure est après 192.0.2.6, chez un autre opérateur >> compte-rendu.txt
echo Vérifié : la box et le site d'Aurora répondent, la boutique n'est pas en cause >> compte-rendu.txt` } },

// ================================================================ 7
{ id: 'btsreseau-7', n: 7, title: 'Deux serveurs pour une question', level: 'Avancé', mins: 30,
  routers: { [G1]: {}, [C1]: {} }, consoles: ['trames', 'plan', 'ticket'], vues: ['cable', 'trajet', 'table'], firstWindow: 'c:trames',
  ticket: { n: 'INC-2063', de: 'Léa', objet: 'Internet marche un jour sur deux à la boutique', h: '16 h 20', texte: '<p>Marie n\'a plus Internet, la caisse non plus. Ce matin, tout allait bien. Elle dit que « personne n\'a rien touché », mais un vendeur aurait apporté « un petit boîtier pour capter le Wi-Fi au comptoir ».</p><p>J\'aimerais une preuve. Le lecteur de trames devrait nous la donner.</p>' },
  questions: [{ id: 'pirate', t: 'Adresse du serveur DHCP en trop', ph: 'une adresse IP' }],
  prep: (L, X2) => { X2.boitierPirate(L, 5); for (const n of [G1, C1]) { X2.rendre(L, L.D[n]); X2.bail(L, L.D[n], { complet: true }); } },
  brief: `<p>Les deux postes ont une adresse, les voyants sont verts, et pourtant plus rien ne sort. Quelqu'un d'autre que la box distribue des adresses.</p><ul><li>Démarre une capture sur PC-GERANTE, puis fais-lui demander une adresse neuve : <code>ipconfig /release</code>, puis <code>ipconfig /renew</code>.</li><li>Dans la capture, compte les offres DHCP et repère qui les envoie.</li><li>Note l'adresse du serveur en trop dans le ticket.</li><li>Débranche ce boîtier du switch, sans toucher à la box.</li><li>Fais redemander une adresse aux deux postes.</li><li>Refais une capture sur PC-GERANTE : une seule offre doit rester.</li></ul>${crNote}`,
  objectives: [
    { t: 'Une capture sur PC-GERANTE montre deux serveurs DHCP qui font une offre', c: L => V(L, 'offres', e => e.d === G1 && e.capture && e.serveurs.length > 1) },
    { t: 'Le ticket donne l\'adresse du serveur DHCP en trop', c: (L, api) => api.reponse(L, 'pirate') === '192.168.0.1' },
    { t: 'Le boîtier est débranché, et la box toujours reliée au switch', c: L => !X.lien(L, 'BOITIER-WIFI', 'LAN1').ok && X.lien(L, 'BOX-BOUT', 'LAN1').ok },
    { t: 'PC-GERANTE a de nouveau une adresse de la box', c: (L, api) => api.bailDe(L, G1) },
    { t: 'CAISSE-01 a de nouveau une adresse de la box', c: (L, api) => api.bailDe(L, C1) },
    { t: 'La dernière capture d\'une demande d\'adresse ne montre plus que la box', c: L => { const E = L.ev.filter(e => e.k === 'offres' && e.d === G1 && e.capture), z = E[E.length - 1]; return !!z && z.serveurs.length === 1 && z.serveurs[0] === BOX; } }, cr],
  hints: ['Lance <code>ipconfig /all</code> sur PC-GERANTE. L\'adresse et le « Serveur DHCP » commencent par 192.168.0, alors que la boutique est en 192.168.1. Le poste a écouté quelqu\'un d\'autre.', 'Dans le lecteur, vérifie que le poste choisi est PC-GERANTE et démarre la capture. Au terminal : <code>ipconfig /release</code>, puis <code>ipconfig /renew</code>. Tape <code>dhcp</code> dans la barre de filtre pour ne garder que ces trames.', 'Deux lignes « DHCP Offer » avec deux sources différentes : 192.168.1.1 est la box, l\'autre est l\'intrus. Dans « Plan et câblage », le BOITIER-WIFI est relié au port 5 du switch. Clique sur son câble, puis « Débrancher ».', 'Le serveur en trop est <code>192.168.0.1</code> : note-le dans le ticket. Débranche le câble du boîtier, puis tape <code>ipconfig /renew</code> sur les deux postes. Enfin, redémarre la capture et refais <code>ipconfig /release</code> puis <code>ipconfig /renew</code> sur PC-GERANTE : il ne reste qu\'une offre.'],
  solutionSteps: ['Lecteur de trames : poste PC-GERANTE, démarrer la capture. Terminal : <code>ipconfig /release</code>, <code>ipconfig /renew</code>. Filtre <code>dhcp</code> : deux « DHCP Offer ».', 'Ticket : serveur en trop, <code>192.168.0.1</code>.', 'Plan et câblage : débranche le cordon de BOITIER-WIFI.', '<code>ipconfig /renew</code> sur PC-GERANTE et CAISSE-01.', 'Nouvelle capture, <code>ipconfig /release</code> puis <code>/renew</code> sur PC-GERANTE : une seule offre.', 'Ticket : compte rendu.'],
  solve: L => { X.capture.demarrer(L, G1); taper(L, G1, ['ipconfig /release', 'ipconfig /renew']); const u = L.ui.ticket ||= { p: 'ticket', doc: 'equipements' }; (u.rep ||= {}).pirate = '192.168.0.1'; const c = cable(L, 'BOITIER-WIFI', 'LAN1'); if (c) X.debrancher(L, c.id, c.a && c.a.d === 'BOITIER-WIFI' ? 'a' : 'b'); taper(L, G1, ['ipconfig /renew']); taper(L, C1, ['ipconfig /renew']); X.capture.demarrer(L, G1); taper(L, G1, ['ipconfig /release', 'ipconfig /renew']); u.cr = null; X.ecrireCr(L, { fait: 'boîtier Wi-Fi personnel débranché du port 5 du switch', pourquoi: 'il distribuait des adresses en 192.168.0 et ne menait pas à Internet', verifie: 'une seule offre DHCP dans la capture, celle de la box' }); } },

// ================================================================ 8
{ id: 'btsreseau-8', n: 8, title: 'Ouverture dans une heure', level: 'Avancé', mins: 40,
  routers: { [G1]: {}, [C1]: {} }, consoles: ['plan', 'param', 'web', 'trames', 'ticket'], vues: ['cable', 'trajet', 'table'], firstWindow: 'c:ticket',
  ticket: { n: 'INC-2071', de: 'Marie', objet: 'Plus rien ne marche, j\'ouvre dans une heure', h: '9 h 00', texte: '<p>Un artisan a fait des travaux hier soir. Ce matin : pas d\'Internet, pas de caisse, pas d\'imprimante. J\'ai un peu tout essayé, j\'ai même « mis l\'adresse de l\'imprimante dans mon poste pour qu\'ils se parlent ».</p><p class="mu">Note de Karim : prends ton temps, une couche après l\'autre. Et garde une capture de la recherche du nom de notre site, je veux la montrer à Ondalis.</p>' },
  prep: (L, X2) => { L.C.find(c => c.id === 'c9').bon = false; X2.debrancher(L, 'c7', 'b'); X2.reglerIp(L, G1, { mode: 'manuel', ip: IMP, masque: '255.255.255.0', gw: BOX }); X2.reglerDns(L, G1, { mode: 'manuel', dns: [BOX] }); secours(L, X2, C1); X2.reglerDns(L, C1, { mode: 'manuel', dns: ['192.168.1.254'] }); secours(L, X2, 'IMP-BOUTIQUE'); for (const n of [G1, C1]) delete L.D['BOX-BOUT'].dhcp.baux[L.D[n].nic.mac]; X2.reveiller(L); },
  brief: `<p>Mardi, 9 heures. La boutique ouvre dans une heure et plus rien ne fonctionne. Il y a <b>plusieurs pannes</b>, à des étages différents. Remonte-les dans l'ordre : le câble, le lien, l'adresse, le nom, la page.</p><ul><li>La liaison entre le switch et la box doit être réparée avec un câble en bon état. Teste avant de remplacer.</li><li>L'imprimante doit répondre à son adresse réservée, <code>192.168.1.20</code>.</li><li>Les deux postes doivent être en automatique : adresse et DNS.</li><li>Le site <code>https://www.aurora-sport.fr</code> doit s'ouvrir depuis les deux postes.</li><li>Garde dans le lecteur une capture où l'on voit la réponse de l'annuaire pour <code>www.aurora-sport.fr</code>.</li></ul><p>La documentation de la boutique est dans l'onglet « Ticket ».</p>${crNote}`,
  objectives: [
    { t: 'Le câble coupé a été trouvé avec le testeur', c: L => V(L, 'test-cable', e => !e.bon) },
    { t: 'Le switch et la box sont reliés par un câble en bon état', c: L => { const k = X.lien(L, 'BOX-BOUT', 'LAN1'), a = ['LAN1', 'LAN2', 'LAN3', 'LAN4'].map(p => X.lien(L, 'BOX-BOUT', p)); return (k.ok && k.d === 'SW-BOUT') || a.some(x => x.ok && x.d === 'SW-BOUT'); } },
    { t: 'PC-GERANTE est en automatique et a une adresse de la box', c: (L, api) => api.bailDe(L, G1) && L.D[G1].nic.dnsMode === 'dhcp' },
    { t: 'CAISSE-01 est en automatique et a une adresse de la box', c: (L, api) => api.bailDe(L, C1) && L.D[C1].nic.dnsMode === 'dhcp' },
    { t: 'L\'imprimante répond à son adresse réservée, 192.168.1.20', c: (L, api) => api.bailDe(L, 'IMP-BOUTIQUE') && api.conf(L, 'IMP-BOUTIQUE').ip === IMP && api.joint(L, 'CAISSE-01', IMP) },
    { t: 'Le site d\'Aurora s\'ouvre par son nom depuis les deux postes', c: (L, api) => [G1, C1].every(n => V(L, 'web', e => e.d === n && e.host === AURORA && e.code === 200) && api.site(L, n, 'https://' + AURORA)) },
    { t: 'La capture contient la réponse DNS pour www.aurora-sport.fr', c: (L, api) => api.trames(L).some(t => t.champs['dns.a'] && t.champs['dns.a'].includes(WEB) && t.champs['dns.qry.name'][0] === AURORA) }, cr],
  hints: ['Commence par le bas : le câblage. Sur le plan, deux choses se voient. Le voyant du port 8 du switch, vers la box, est éteint alors que le câble est branché. Et un cordon pend sous le port 3 du panneau : celui de l\'imprimante.', 'Clique sur le câble entre le switch et la box, puis « Tester le câble ». Débranche ses deux bouts, prends un cordon RJ45 neuf dans la boîte à câbles et relie le port 8 du switch au port LAN1 de la box (LAN, <i>local area network</i>, veut dire réseau local). Rebranche aussi le cordon de l\'imprimante sur le port 3 du switch.', 'Passe aux adresses. PC-GERANTE utilise celle de l\'imprimante, écrite à la main. CAISSE-01 est en 169.254, et son serveur DNS est faux. Remets adresse et DNS en automatique, comme dans les missions 4 et 5. Si l\'imprimante n\'a pas repris son adresse, éteins-la puis rallume-la depuis son étiquette.', 'PC-GERANTE : <code>netsh interface ip set address name="Ethernet" source=dhcp</code>, puis la même avec <code>dns</code>. CAISSE-01 : la ligne <code>dns</code>, puis <code>ipconfig /renew</code> pour redemander une adresse. Démarre la capture sur l\'un des postes, tape <code>ipconfig /flushdns</code> pour vider sa mémoire, puis <code>curl -I https://www.aurora-sport.fr</code> : la question et la réponse DNS apparaissent. Refais curl sur l\'autre poste.'],
  solutionSteps: ['Plan : teste le câble entre le port 8 du switch et LAN1, débranche-le, remplace-le par un cordon RJ45 neuf.', 'Plan : rebranche le cordon du port 3 du panneau sur le port 3 du switch. Si besoin, éteins puis rallume l\'imprimante.', 'PC-GERANTE : <code>netsh interface ip set address name="Ethernet" source=dhcp</code> et <code>netsh interface ip set dns name="Ethernet" source=dhcp</code>.', 'CAISSE-01 : <code>netsh interface ip set dns name="Ethernet" source=dhcp</code>, puis <code>ipconfig /renew</code>.', 'Lecteur : démarre la capture sur PC-GERANTE. Terminal : <code>ipconfig /flushdns</code>, puis <code>curl -I https://www.aurora-sport.fr</code> sur les deux postes.', 'Ticket : compte rendu.'],
  solve: L => {
    const c = L.C.find(x => x.id === 'c9'); if (c && !c.bon) { X.tester(L, 'c9'); X.debrancher(L, 'c9', 'a'); X.debrancher(L, 'c9', 'b'); const n = X.nouveauCable(L, 'cat6'); X.brancher(L, n.id, 'a', 'SW-BOUT', '8'); X.brancher(L, n.id, 'b', 'BOX-BOUT', 'LAN1'); } if (!cable(L, 'SW-BOUT', '3')) X.brancher(L, 'c7', 'b', 'SW-BOUT', '3');
    taper(L, G1, ['netsh interface ip set address name="Ethernet" source=dhcp', 'netsh interface ip set dns name="Ethernet" source=dhcp']); taper(L, C1, ['netsh interface ip set dns name="Ethernet" source=dhcp', 'ipconfig /renew']); X.alimenter(L, 'IMP-BOUTIQUE', false); X.alimenter(L, 'IMP-BOUTIQUE', true);
    X.capture.demarrer(L, G1); taper(L, G1, ['ipconfig /flushdns', 'curl -I https://www.aurora-sport.fr']); taper(L, C1, ['ipconfig /flushdns', 'curl -I https://www.aurora-sport.fr']); X.ecrireCr(L, { fait: 'câble switch-box remplacé, imprimante rebranchée, postes remis en automatique', pourquoi: 'câble coupé pendant les travaux, puis réglages changés à la main', verifie: 'le site s\'ouvre depuis les deux postes et l\'imprimante répond' }); } },
];
})(typeof window !== 'undefined' ? window : globalThis);
