/* Uptime · Segmenter, relier et communiquer sans fuite (certification CISSP) — modèle métier, sans DOM. Espace : G.LIA.
   Le geste du cours vient de la plomberie : on verse un colorant dans un réseau, puis on regarde où il ressort. Tout ce qui se colore
   a été atteint. Rien n'est « juste » par décret : chaque choix est rejoué, et le rejeu calcule ce qui passe.
   Sommaire : 1 utilitaires ; 2 cloisons (mission 1) ; 3 étiquettes et pare-feu distribués (mission 2) ; 4 bord et relais (mission 3) ;
   5 relevé radio (mission 4) ; 6 crise de la fibre (mission 5) ; 7 voix et réunion (mission 6) ; 8 accès de loin (mission 7) ;
   9 veille du tournoi (mission 8) ; 10 banc d'essai ; 11 documents, lexique ; 12 opérations ; 13 départs, sauvegarde. */
(function (G) {
'use strict';
const X = G.LIA = {};

// ===================================================================== 1. utilitaires
const err = X.err = m => { const e = new Error(m); e.use = true; throw e; };
const need = (c, m) => { if (!c) err(m); };
const clone = o => JSON.parse(JSON.stringify(o));
const keys = o => Object.keys(o);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (n, d = 0) => { const [a, b] = (+n || 0).toFixed(d).split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (b ? ',' + b : ''); };
const eur = (n, d = 0) => num(n, d) + ' €';
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const long = s => { const [y, m, d] = s.split('-').map(Number); return `${JOURS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`; };
const hm = t => `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// ordre d'affichage stable, sans lien avec la bonne réponse
const hash = t => { let x = 2166136261; for (const c of String(t)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } x ^= x >>> 15; x = Math.imul(x, 2246822507); return (x ^ (x >>> 13)) >>> 0; };
const mix = (list, seed) => list.map((v, i) => [hash(seed + '/' + i), v]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
X.util = { clone, esc, num, eur, norm, long, hm, mix, keys, hash };

// ===================================================================== 2. les cloisons (mission 1)
/* Une cloison se juge à ce que ses deux côtés partagent encore : câble, commutateur, table de routage, règles, administrateur.
   T : [nom, terme anglais, ce que c'est, ce qui reste partagé, euros, jours] */
const K = X.K = { EUR: 14000, DAY: 11 };
K.T = {
  vlan: ['VLAN filtré', 'Virtual LAN', 'Un numéro sur chaque trame sépare les réseaux ; le pare-feu filtre le passage de l’un à l’autre.', 'Les câbles, les commutateurs, la table de routage et l’administrateur', 0, 1],
  vrf: ['VRF', 'Virtual routing and forwarding', 'Le même routeur tient plusieurs tables de routage qui s’ignorent.', 'Les câbles, le routeur et l’administrateur', 0, 2],
  vdom: ['Domaine virtuel', 'Virtual domain', 'Le même boîtier pare-feu se divise en plusieurs pare-feu, avec leurs règles, leurs tables et leurs administrateurs.', 'Le boîtier, son alimentation et son système', 2500, 2],
  vpn: ['Tunnel chiffré', 'Virtual private network', 'Le trafic traverse un réseau qu’on ne maîtrise pas, sans y être lisible.', 'Les câbles et les équipements traversés, qui ne voient que du chiffré', 600, 1],
  oob: ['Réseau d’administration séparé', 'Out-of-band', 'Des câbles, des commutateurs et un modem à part, réservés à un seul usage.', 'Le bâtiment et l’électricité', 6800, 3],
  air: ['Aucune liaison', 'Air gap', 'Rien ne relie les deux côtés. Ce qui passe est porté à la main, sur un support contrôlé.', 'Les personnes, et les supports qu’elles portent', 1800, 1],
  micro: ['Microsegmentation', 'Micro-segmentation', 'Un pare-feu devant chaque machine, piloté par une politique commune.', 'Le réseau et le contrôleur qui pousse la politique', 5200, 4],
};
K.C = { // compartiments : [nom, à quoi il sert, x, y]
  arb: ['Poste d’homologation', 'Valide les résultats', 24, 26], adm: ['Administration', 'Règle les commutateurs', 24, 132], reg: ['Régie télévision', 'Équipements du diffuseur', 24, 238],
  fed: ['Réseau de la Fédération', 'Tablettes des arbitres', 556, 26], park: ['Guichets du parking', 'Vendent des billets', 556, 132], aff: ['Écrans du stade', 'Affichent des images', 556, 238],
};
K.X = { // passages demandés à travers les cloisons : [de, vers, quoi, motif du demandeur]
  img: ['srv-aff', 'Écrans du stade', 'HTTPS, images', 'Afficher le programme et les partenaires'], prix: ['Écrans du stade', 'srv-caisse', 'SQL, lecture', 'Afficher les prix « en direct »'],
  ven: ['Guichets du parking', 'srv-caisse', 'HTTPS, ventes', 'Enregistrer chaque vente'], sup: ['mon01', 'Écrans du stade', 'SNMPv3, état', 'Savoir quel écran est éteint'],
  web: ['Écrans du stade', 'Internet', 'Tous les ports', 'Mises à jour du fabricant'], fic: ['Régie télévision', 'SRV-FICHIERS01', 'Partage de fichiers', 'Échanger les génériques'], lic: ['Réseau de la Fédération', 'srv-licences', 'HTTPS, lecture', 'Vérifier la licence d’un joueur'],
};
K.cost = p => keys(K.C).reduce((s, c) => { const t = K.T[p.t[c]]; return t ? { eur: s.eur + t[4], day: s.day + t[5] } : s; }, { eur: 0, day: 0 });
// épreuves : [compartiment, titre, ce qui se passe, juge(technique, passages) → [tient ?, ce qu'on voit]]
K.E = {
  insp: ['arb', 'Le délégué suit les câbles', 'Mayeul Kermorgant part du poste d’homologation et suit chaque câble jusqu’au bout.', t => t === 'air' ? [1, 'Il n’y a rien à suivre. La clé signée passe de main en main, avec un reçu.'] : t === 'oob' ? [0, 'Un câble à part, mais un câble : il mène au réseau d’administration, qui touche tous les commutateurs.'] : t === 'vpn' ? [0, 'Un tunnel reste une connexion. Il cache le contenu, il n’enlève pas le lien.'] : [0, 'Le câble arrive dans la baie commune. Un réglage de travers, et le poste rejoint le stade.']],
  boucle: ['adm', 'Une boucle couche le réseau', 'Un câble branché deux fois, et plus aucun commutateur ne répond par le réseau ordinaire.', t => t === 'oob' ? [1, 'Quentin entre par le modem du réseau d’administration, coupe le port fautif, et le stade revient.'] : t === 'air' ? [0, 'Aucune liaison, donc aucune administration à distance : il faut courir de baie en baie.'] : [0, 'L’administration emprunte le réseau en panne. Pour le réparer, il faudrait qu’il marche.']],
  adr: ['reg', 'Deux machines, une adresse', 'Un paquet part vers 10.10.20.30. Chez Aurora, c’est SRV-FICHIERS01. Chez le diffuseur, un encodeur.', t => t === 'vrf' || t === 'vdom' ? [1, 'Deux tables de routage : chacun trouve sa propre machine 10.10.20.30.'] : t === 'oob' ? [1, 'Des équipements à part : les adresses ne se croisent jamais. Regarde seulement la facture.'] : t === 'air' ? [0, 'Plus aucun chemin entre la régie et son camion. L’antenne reste noire.'] : [0, 'Une seule table de routage, deux réseaux identiques : le routeur en choisit un, et l’autre disparaît.']],
  regl: ['fed', 'La Fédération change ses règles', 'Samedi matin, l’administrateur de la Fédération veut fermer un port. Sans appeler personne.', t => t === 'vdom' ? [1, 'Il ouvre son pare-feu virtuel, change sa règle, et n’a jamais vu les tiennes.'] : t === 'air' ? [0, 'Les tablettes ne joignent plus srv-licences. Il n’y a plus de règle à changer, ni de contrôle des joueurs.'] : t === 'oob' ? [0, 'Des câbles à part, mais aucun pare-feu à eux : personne ne peut écrire leurs règles.'] : [0, 'Les règles de tous vivent dans la même liste. Lui donner un compte, c’est lui montrer les tiennes. Ou les lui laisser modifier.']],
  ecoute: ['park', 'Quelqu’un écoute chez l’exploitant', 'Un port de recopie a été activé sur un commutateur du parking, qu’Aurora n’administre pas.', t => t === 'vpn' ? [1, 'La copie ne contient que des paquets chiffrés, entre deux adresses.'] : t === 'air' ? [0, 'Rien à écouter : les guichets ne sont reliés à rien. Ils ne vendent rien non plus.'] : t === 'oob' ? [0, 'Impossible de poser nos câbles chez l’exploitant : le guichet reste débranché.'] : [0, 'La séparation existe chez nous. Chez l’exploitant, les ventes circulent en clair.']],
  ecran: ['aff', 'Un écran est piraté', 'Un visiteur branche un clavier sur un écran, et cherche les caisses.', (t, x) => t === 'air' || t === 'oob' ? [0, t === 'air' ? 'Les écrans ne reçoivent plus d’images : ils sont noirs, et parfaitement protégés.' : 'Il faudrait tirer des câbles vers quarante écrans. Ils sont noirs.'] : t === 'vpn' ? [0, 'Un écran ne sait pas monter un tunnel : il n’affiche plus rien.'] : x.prix ? [0, 'La cloison tient, mais tu as ouvert une porte exprès : la lecture des prix mène droit à srv-caisse.'] : [1, t === 'micro' ? 'Son propre pare-feu refuse tout, même vers l’écran voisin.' : 'Le passage vers les caisses est refusé et noté. Il peut encore gêner les autres écrans, rien de plus.']],
};
// besoins : [titre, tient(passages, plan), message d'échec]
K.N = {
  img: ['Les écrans affichent', (x, p) => x.img && !['air', 'oob', 'vpn'].includes(p.t.aff), 'srv-aff n’atteint pas les écrans.'], ven: ['Le parking vend', (x, p) => x.ven && !['air', 'oob'].includes(p.t.park), 'Les ventes du parking n’arrivent pas à srv-caisse.'],
  sup: ['mon01 voit les écrans', x => x.sup, 'Un écran éteint ne se verra qu’à l’œil nu.'], lic: ['Les arbitres vérifient les licences', (x, p) => x.lic && p.t.fed !== 'air', 'Les tablettes n’atteignent pas srv-licences.'],
};
K.V = { web: 'Les écrans parlent à tout Internet : un écran piraté peut appeler son maître.', fic: 'La régie atteint tes fichiers, alors que personne là-bas n’en a besoin.', prix: 'Les écrans lisent la base des caisses.' };
K.sig = L => JSON.stringify([keys(K.C).map(c => L.cl.t[c] || ''), keys(K.X).filter(k => L.cl.x[k])]);
K.play = (L, e) => { const [c, , , f] = K.E[e], t = L.cl.t[c]; return t ? f(t, L.cl.x) : [0, 'Aucune cloison choisie : le colorant passe partout.']; };
K.over = L => { const c = K.cost(L.cl); return c.eur > K.EUR || c.day > K.DAY; };

// ===================================================================== 3. étiquettes et pare-feu distribués (mission 2)
/* La politique ne parle pas d'adresses : elle parle d'étiquettes. Le moteur relit donc l'étiquette de chaque machine à chaque flux. */
const M = X.M = {};
M.W = { // machines : [nom, étiquette d'origine]
  bor: ['borne-vip-2', 'afficheur'], ecr: ['ecran-est-04', 'afficheur'], dif: ['srv-aff', 'diffusion'], cai: ['srv-caisse03', 'caisse'], bdd: ['bdd-caisse', 'bdd'], mon: ['mon01', 'supervision'], sau: ['srv-sauve', 'sauvegarde'], maj: ['srv-maj', 'miseajour'], adm: ['adm-01', 'admin'],
};
M.ROLE = { afficheur: 'afficheur', diffusion: 'diffusion', caisse: 'caisse', bdd: 'base des caisses', supervision: 'supervision', sauvegarde: 'sauvegarde', miseajour: 'mises à jour', admin: 'administration', '*': 'toutes' };
M.R = { // règles : [de, vers, port, commentaire laissé dans la console]
  r1: ['diffusion', 'afficheur', 443, 'Images des écrans'], r2: ['supervision', '*', 161, 'État des machines'], r3: ['caisse', 'bdd', 5432, 'Ventes'], r4: ['*', '*', 443, 'Temporaire, montage du stade'], r5: ['sauvegarde', 'bdd', 22, 'Copie de nuit'],
  r6: ['afficheur', 'bdd', 5432, 'Prix en direct, à la demande de la communication'], r7: ['*', 'miseajour', 8530, 'Correctifs'], r8: ['afficheur', 'afficheur', 5900, 'Prise en main d’un écran depuis un autre'], r9: ['admin', 'afficheur', 5900, 'Dépannage des écrans'],
};
M.S = { rm: 'Lire la liste des machines', wc: 'Écrire le contenu affiché', rp: 'Lire les politiques', we: 'Écrire les étiquettes', wp: 'Écrire les politiques' };
M.LAB = { seul: 'Appliquer tout de suite, quel que soit l’auteur', deux: 'Faire valider par une seconde personne, astreinte comprise', gel: 'Interdire tout changement jusqu’à la fin du tournoi' };
M.SRC = { tous: 'Depuis n’importe quelle adresse', aff: 'Depuis srv-aff seulement', bor: 'Depuis les bornes et les écrans' };
M.J = { // journal du contrôleur et des pare-feu distribués
  a: ['08:02', 'quentin.lemaire, adm-01', 'Règle r2 : srv-maj ajouté à la supervision. 1 machine concernée.'], b: ['08:41', 'jeton svc-affichage, srv-aff', 'Lecture : machines étiquetées « afficheur ». 14 réponses.'], c: ['09:07', 'jeton svc-affichage, srv-aff', 'Écriture : contenu de borne-vip-1. Accepté.'],
  d: ['11:49', 'borne-vip-2', 'Clavier USB ajouté. Lecture de config.ini, où se trouve le jeton svc-affichage.'], e: ['11:52', 'jeton svc-affichage, borne-vip-2', 'Lecture : toutes les politiques. 9 réponses.'], f: ['11:56', 'pare-feu de bdd-caisse', 'borne-vip-2 vers bdd-caisse, port 5432 : REFUSÉ, règle par défaut.'],
  g: ['11:58', 'jeton svc-affichage, borne-vip-2', 'Écriture : étiquette de borne-vip-2, « afficheur » devient « caisse ». Accepté.'], h: ['11:58', 'contrôleur', 'Politique recalculée, puis poussée à 9 pare-feu distribués. Aucun échec.'], i: ['12:03', 'pare-feu de bdd-caisse', 'borne-vip-2 vers bdd-caisse, port 5432 : AUTORISÉ, règle r3.'],
  j: ['12:06', 'sonde du stade', 'Balayage de ports depuis srv-vuln. Analyse prévue chaque jeudi à midi.'], k: ['12:09', 'bdd-caisse', 'Lecture de 41 Mo par borne-vip-2. Session fermée.'], l: ['12:20', 'sofiane.benali, adm-01', 'Règle r12 supprimée : essai de la veille, sans machine concernée.'],
};
M.CHAIN = ['d', 'g', 'h', 'i'];
M.CAUSE = { droit: 'Un jeton d’affichage pouvait réécrire les étiquettes', regle: 'La règle des caisses laissait passer trop de ports', pare: 'Un pare-feu distribué n’avait pas reçu la politique', vlan: 'La borne et la base partageaient le même segment' };
M.DO = { rev: 'Révoquer le jeton svc-affichage', iso: 'Isoler borne-vip-2, sans l’éteindre', eti: 'Rendre son étiquette « afficheur » à la borne', off: 'Débrancher la borne et la porter à l’atelier', arr: 'Arrêter le contrôleur le temps de l’enquête', ret: 'Revenir à la politique de la veille' };
M.fresh = () => ({ ch: [], cause: '', cl: '', inn: '', ord: [], off: {}, sc: { rm: 1, wc: 1, rp: 1, we: 1, wp: 0 }, src: 'tous', lab: 'seul', def: 'refuser', ran: '' });
// un flux : la première règle gardée qui correspond décide, sinon le comportement par défaut
M.flow = (m, a, b, port, lb = {}) => { const la = lb[a] || M.W[a][1], lz = lb[b] || M.W[b][1]; const r = keys(M.R).find(k => !m.off[k] && (M.R[k][0] === '*' || M.R[k][0] === la) && (M.R[k][1] === '*' || M.R[k][1] === lz) && M.R[k][2] === port); return { ok: r ? true : m.def === 'autoriser', r: r || 'def' }; };
M.stolen = m => m.src !== 'aff'; // le jeton lu sur une borne sert-il encore depuis cette borne ?
M.relabel = m => M.stolen(m) && (!!m.sc.we || !!m.sc.wp) && m.lab === 'seul';
M.eval = m => {
  const lb = M.relabel(m) ? { bor: 'caisse' } : {}, by = f => f.r === 'def' ? 'le comportement par défaut' : `la règle ${f.r}`; const f1 = M.flow(m, 'bor', 'bdd', 5432, lb), f2 = M.flow(m, 'bor', 'cai', 443, lb), f3 = M.flow(m, 'bor', 'ecr', 5900, lb); const nd = (t, a, b, p) => { const f = M.flow(m, a, b, p); return [t, f.ok, f.ok ? `Accordé par ${by(f)}.` : 'Refusé : ce service est en panne.']; };
  return { atk: [
    ['La borne revient lire la base des caisses', !f1.ok, f1.ok ? (lb.bor ? 'Le jeton volé change encore l’étiquette, et ' : 'Même sans changer d’étiquette, ') + by(f1) + ' laisse passer.' : 'Refusé et noté.'], ['La borne essaie le site des caisses', !f2.ok, f2.ok ? `Ouvert par ${by(f2)}.` : 'Refusé et noté.'], ['La borne prend la main sur l’écran voisin', !f3.ok, f3.ok ? `Ouvert par ${by(f3)}.` : 'Refusé et noté.'],
    ['Le jeton volé relit toutes les politiques', !(M.stolen(m) && m.sc.rp), M.stolen(m) && m.sc.rp ? 'L’intrus connaît chaque règle, donc chaque trou.' : 'Refusé.'], ['Le jeton volé change le contenu des écrans', !(M.stolen(m) && m.sc.wc), M.stolen(m) && m.sc.wc ? 'Un message inattendu s’affiche en salon VIP, et sur treize autres écrans.' : 'Le jeton ne sert plus depuis une borne.'],
  ], need: [
    ['srv-aff change les images', M.flow(m, 'dif', 'ecr', 443).ok && !!m.sc.wc && !!m.sc.rm && m.src !== 'bor', M.flow(m, 'dif', 'ecr', 443).ok ? 'Le jeton doit lire la liste des écrans et écrire leur contenu, depuis srv-aff.' : 'Refusé : les écrans restent figés.'], nd('Les caisses vendent', 'cai', 'bdd', 5432), nd('mon01 surveille', 'mon', 'cai', 161), nd('La copie de nuit passe', 'sau', 'bdd', 22), nd('Les écrans reçoivent leurs correctifs', 'ecr', 'maj', 8530), nd('Quentin dépanne un écran', 'adm', 'ecr', 5900),
    ['Une caisse en panne est remplacée pendant un match', m.lab !== 'gel', m.lab === 'gel' ? 'La nouvelle caisse ne peut pas recevoir son étiquette : le guichet ferme.' : m.lab === 'deux' ? 'L’astreinte valide en deux minutes.' : 'Immédiat, et sans aucun contrôle.'],
  ] };
};
M.sig = m => JSON.stringify([keys(M.R).filter(k => m.off[k]), keys(M.S).filter(k => m.sc[k]), m.src, m.lab, m.def]);

// ===================================================================== 4. le bord et les relais (mission 3)
const B = X.B = { EUR: 16000, VIEW: 40000, H: 2.5, FORF: 1500, GO: .03 };
B.Q = { 720: ['720p', 3], 1080: ['1080p', 5], 2160: ['4K', 16] };
B.OBJ = { vid: ['Morceaux de vidéo', 'Identiques pour tous'], img: ['Affiches et logos', 'Identiques pour tous, changent rarement'], prix: ['Places restantes', 'Identiques pour tous, changent sans cesse'], moi: ['Page « Mes billets »', 'Différente pour chaque personne'] };
B.TTL = { non: 'Ne jamais garder', s10: 'Garder 10 secondes', j1: 'Garder un jour' };
B.O = { // réglages : options [libellé, prix, détail]
  cdn: { non: ['Tout servir depuis la billetterie', 0], oui: ['Passer par les relais « Nappe »', 0] },
  orig: { ouv: ['La billetterie répond à tout Internet', 0], cdn: ['La billetterie ne répond qu’aux relais', 0] },
  out: { tout: ['Les serveurs sortent librement', 0], liste: ['Sortie limitée à une liste : banque, mises à jour, diffuseur', 0], rien: ['Aucune sortie', 0] },
  inn: { non: ['Accepter tout ce qui arrive', 0], anti: ['Refuser à l’entrée les adresses sources internes', 0] },
  peer: { non: ['Pas d’interconnexion', 0], tout: ['Interconnexion, toutes les routes acceptées', 3500], filt: ['Interconnexion, seulement les réseaux annoncés au contrat', 3500] },
  scrub: { non: ['Aucun filtrage en amont', 0], oui: ['Filtrage chez l’opérateur, avant notre lien', 4000] },
  lien: { un: ['Garder le lien du stade à 1 Gbit/s', 0], dix: ['Commander un lien à 10 Gbit/s', 9000] },
};
B.LBL = { cdn: 'Diffusion', orig: 'Porte d’entrée de la billetterie', out: 'Trafic sortant (egress)', inn: 'Trafic entrant du stade (ingress)', peer: 'Interconnexion avec le diffuseur (peering)', scrub: 'Attaque par volume', lien: 'Lien du stade' };
B.fresh = () => ({ q: 2160, cdn: 'non', orig: 'ouv', out: 'tout', inn: 'non', peer: 'non', scrub: 'non', lien: 'un', ttl: { vid: 'non', img: 'non', prix: 'non', moi: 's10' }, ren: { quoi: '', qui: '', ph: '' }, ran: '' });
B.go = p => p.cdn === 'oui' ? B.VIEW * B.Q[p.q][1] * 3600 * B.H / 8 / 1000 : 0;
B.cost = p => { const o = keys(B.O).map(k => [B.LBL[k], B.O[k][p[k]][1]]).filter(x => x[1]); if (p.cdn === 'oui') o.unshift(['Relais, forfait', B.FORF], [`Relais, ${num(B.go(p) / 1000)} To livrés`, B.go(p) * B.GO]); return { list: o, eur: o.reduce((s, x) => s + x[1], 0) }; };
B.eval = p => { const cd = p.cdn === 'oui', v = B.Q[p.q], ask = B.VIEW * v[1] / 1000; return [
  ['19:00', 'Ouverture des dernières ventes', cd && p.ttl.prix === 's10', !cd ? '3 000 demandes par seconde sur deux serveurs qui en tiennent 1 200. La page ne s’ouvre plus.' : p.ttl.prix === 'non' ? 'Les relais transmettent chaque demande : 3 000 par seconde arrivent quand même à la billetterie.' : p.ttl.prix === 'j1' ? 'La page annonce des places vendues depuis midi. Deux cents personnes paient pour rien.' : 'Une demande toutes les dix secondes par relais. La billetterie respire, et le chiffre reste honnête.'],
  ['19:30', 'Sarah ouvre « Mes billets », puis Paul', p.ttl.moi === 'non' || !cd, !cd || p.ttl.moi === 'non' ? 'Chacun voit les siens.' : 'Le relais a gardé la page de Sarah. Paul reçoit ses billets, son nom et son numéro de téléphone.'],
  ['20:00', 'Quelqu’un écrit directement à l’adresse de la billetterie', p.orig === 'cdn' && cd, p.orig === 'ouv' ? 'Les relais ne servent à rien : l’attaquant passe à côté, par l’ancienne adresse.' : cd ? 'Pas de réponse. Le seul chemin passe par les relais.' : 'La porte n’accepte que des relais que tu n’as pas pris : le site est injoignable.'],
  ['20:20', 'Un paquet arrive d’Internet avec une adresse d’Aurora', p.inn === 'anti', p.inn === 'anti' ? 'Impossible par ce côté : jeté à l’entrée.' : 'Accepté. Il ressemble à une machine de la maison.'],
  ['20:45', 'Neuf gigabits par seconde visent le stade', p.scrub === 'oui', p.scrub === 'oui' ? 'L’opérateur trie avant notre lien. Quatre minutes de lenteur, puis plus rien.' : 'Le lien est plein avant notre pare-feu : il n’y a plus rien à filtrer chez nous.'],
  ['21:00', '40 000 spectateurs lancent la vidéo', cd && p.ttl.vid !== 'non' && +p.q >= 1080, !cd ? `Il faudrait ${num(ask)} Gbit/s depuis la billetterie. Elle en a deux.` : p.ttl.vid === 'non' ? 'Les relais redemandent chaque morceau : la billetterie s’effondre.' : +p.q < 1080 ? 'L’image passe. En 720p, sous le minimum promis aux partenaires.' : 'Chaque morceau est demandé une fois, puis servi depuis le relais le plus proche.'],
  ['21:20', 'Le convertisseur d’images, piraté, appelle un inconnu', p.out !== 'tout', p.out === 'tout' ? 'Trente mille fiches clients sortent par le port 443. Personne ne regardait dans ce sens.' : 'Destination absente de la liste : refusé, noté, signalé.'],
  ['21:40', 'Le diffuseur annonce par erreur les réseaux de la banque', p.peer !== 'tout', p.peer === 'tout' ? 'Tes routeurs le croient. Les paiements partent chez le diffuseur, qui les perd.' : p.peer === 'filt' ? 'Annonce hors contrat : ignorée.' : 'Aucune interconnexion, aucune annonce.'],
  ['21:45', 'Le signal du match arrive chez le diffuseur', p.peer !== 'non' && p.out !== 'rien', p.peer === 'non' ? 'Edwige l’avait écrit : pas d’interconnexion, pas de reprise du signal.' : p.out === 'rien' ? 'Aucune sortie : le signal reste au stade.' : 'Image reçue, sans traverser Internet.'],
  ['22:00', 'Les paiements partent vers la banque', p.out !== 'rien', p.out === 'rien' ? 'Refusés : la sortie est fermée à tout le monde, banque comprise.' : 'Acceptés.'],
]; };
B.paid = L => B.cost(L.bo).eur <= B.EUR;
B.sig = p => JSON.stringify([p.q, keys(B.O).map(k => p[k]), p.ttl]);
B.REN = { quoi: { k4: 'La diffusion en 4K', cdn: 'Les relais de diffusion', scrub: 'Le filtrage chez l’opérateur', peer: 'L’interconnexion avec le diffuseur' }, qui: { emma: 'Emma Fontaine, communication', thomas: 'Thomas Vidal, commerce', quentin: 'Quentin Lemaire, réseaux', edwige: 'Edwige Salaün, diffuseur' } };

// ===================================================================== 5. le relevé radio (mission 4)
const R = X.R = { MAX: 14 };
R.P = { pel: ['Pelouse', 236, 116], tri: ['Tribune est', 408, 116], par: ['Parking P2', 540, 234], vip: ['Salon VIP', 64, 116], inf: ['Infirmerie', 64, 234], reg: ['Régie', 236, 234] };
R.B = { b24: ['Wi-Fi 2,4 GHz', 2400, 2484], b5: ['Wi-Fi 5 et 6 GHz', 5150, 6425], bt: ['Bluetooth', 2402, 2480], zb: ['Zigbee', 2405, 2480] };
/* émetteurs : [nom, bande, { lieu: niveau en dBm }, fiche [[champ, valeur]], verdict, action attendue, champs qui prouvent] */
R.E = {
  inv: ['Aurora-Invites', 'b5', { tri: -48, vip: -61, pel: -57 }, [['Chiffrement', 'OWE, sans mot de passe'], ['Adresse radio', '7c:21:0d:30:51:a0, borne AP-EST-03'], ['Trames de gestion protégées', 'Obligatoires'], ['Déclaré', 'Oui, réseau des invités']], 'conf', '', [0, 1, 2, 3]],
  jum: ['Aurora-Invites', 'b24', { par: -41, tri: -78 }, [['Chiffrement', 'Aucun'], ['Adresse radio', '02:1a:c5:09:77:10, absente de l’inventaire'], ['Page d’accueil', 'Demande l’adresse et le mot de passe de messagerie'], ['Canal', '6, aucune borne du stade ne l’emploie']], 'malv', 'loc', [0, 1, 2, 3]],
  ben: ['Benevoles', 'b24', { vip: -52, pel: -70 }, [['Chiffrement', 'WPA2, une clé commune'], ['Clé', 'Affichée au mur depuis août 2025'], ['Réseau atteint', 'Bureaux du siège, 10.10.10.0/24'], ['Déclaré', 'Oui, équipe d’accueil']], 'corr', 'cle', [0, 1, 2]],
  imp: ['DIRECT-5F-Imprimante', 'b24', { vip: -55 }, [['Chiffrement', 'Aucun'], ['Câble réseau', 'Branché aussi sur 10.10.10.0/24'], ['Fonction', 'Impression directe depuis un téléphone'], ['Déclaré', 'Non']], 'corr', 'dir', [0, 1, 3]],
  tv: ['REGIE-HORIZON', 'b5', { reg: -44, pel: -72 }, [['Chiffrement', 'WPA3, un certificat par personne'], ['Déclaré', 'Oui, convention avec le diffuseur'], ['Canal', '100, réservé à la régie dans la convention'], ['Réseau atteint', 'Celui du diffuseur']], 'conf', '', [0, 1, 2, 3]],
  cei: ['Ceinture-07', 'bt', { inf: -46, pel: -74 }, [['Association', '« Just Works », sans aucune vérification'], ['Donnée transmise', 'Rythme cardiaque d’un joueur'], ['Chiffrement', 'Présent après l’association'], ['Déclaré', 'Oui, service médical']], 'corr', 'num', [0]],
  cas: ['Casque-Entraineur', 'bt', { pel: -49 }, [['Visibilité', 'Permanente, pour tout appareil'], ['Association', 'Acceptée sans bouton ni confirmation'], ['Donnée transmise', 'Consignes de jeu'], ['Déclaré', 'Oui, équipe sportive']], 'corr', 'vis', [0, 1]],
  lum: ['Luminaires-Est', 'zb', { tri: -53, par: -76 }, [['Clé d’entrée', 'Clé par défaut, la même dans le monde entier'], ['Entrée de nouveaux appareils', 'Ouverte en permanence'], ['Appareils', '40 luminaires'], ['Déclaré', 'Oui, automatismes du stade']], 'corr', 'ins', [0, 1]],
  fro: ['Froid-Infirmerie', 'zb', { inf: -50 }, [['Clé d’entrée', 'Code d’installation propre à chaque capteur'], ['Entrée de nouveaux appareils', 'Fermée'], ['Appareils', '3 sondes de température'], ['Déclaré', 'Oui, service médical']], 'conf', '', [0, 1, 3]],
  gym: ['Arrosage-Gymnase', 'zb', { par: -58 }, [['Clé d’entrée', 'Inconnue'], ['Entrée de nouveaux appareils', 'Fermée'], ['Emplacement', 'Derrière la clôture, chez la commune'], ['Déclaré', 'Non']], 'hors', '', [2]],
};
R.V = { conf: 'Conforme', corr: 'À corriger', malv: 'Malveillant', hors: 'Hors de notre périmètre' };
R.A = {
  loc: ['Prévenir Mehdi, trouver l’appareil et garder la capture', { jum: 'Quelqu’un répond de la suite, et la preuve reste entière.' }], bro: ['Brouiller cette fréquence jusqu’au départ de l’appareil', {}], coup: ['Envoyer des ordres de déconnexion à ses clients', {}],
  cle: ['Donner un accès par personne, sur un réseau sans lien avec les bureaux', { ben: 'Un départ se traite, et la clé du mur n’ouvre plus rien.' }], cac: ['Masquer le nom du réseau', {}], mac: ['N’accepter qu’une liste d’adresses MAC', {}],
  dir: ['Couper la radio de l’appareil, déjà relié par câble', { imp: 'Le pont entre la radio et les bureaux disparaît.' }], num: ['Exiger une association vérifiée par comparaison de chiffres', { cei: 'Un appareil placé au milieu ferait apparaître deux nombres différents.' }],
  vis: ['Associer une fois, à l’abri, puis couper la visibilité', { cas: 'Il reste relié à son boîtier, et n’accepte plus personne.' }], ins: ['Donner un code propre à chaque appareil, puis fermer l’entrée', { lum: 'La clé connue de tous n’ouvre plus le réseau.' }],
};
R.WHY = { bro: 'Un brouilleur coupe aussi les secours et les voisins. En France, le posséder est déjà interdit.', coup: 'Tu deviendrais toi-même l’attaquant, et les clients de bonne foi tomberaient.', cac: 'Le nom reste lisible dans d’autres trames. On cache une étiquette, pas une porte.', mac: 'Une adresse MAC se lit dans l’air et se recopie en une minute.' };
R.hear = (p, b) => keys(R.E).filter(k => R.E[k][1] === b && R.E[k][2][p] != null).map(k => ({ id: k, db: R.E[k][2][p] })).sort((a, z) => z.db - a.db);
R.best = k => { const o = R.E[k][2]; return keys(o).sort((a, b) => o[b] - o[a])[0]; };
R.found = L => keys(R.E).filter(k => keys(L.ra.h).some(h => { const [p, b] = h.split('/'); return R.E[k][1] === b && R.E[k][2][p] != null; }));
R.right = (L, k) => { const c = L.ra.c[k] || {}, e = R.E[k]; return c.v === e[4] && e[6].includes(+c.p) && c.p !== '' && c.p != null && (!e[5] || c.a === e[5]) && c.l === R.best(k); };
R.say = (L, k) => { // retour après l'envoi du rapport
  const c = L.ra.c[k] || {}, e = R.E[k]; if (!c.v) return [0, 'Aucun verdict.']; if (c.p == null || c.p === '') return [0, 'Aucune ligne de la fiche n’appuie ce verdict.']; if (!c.l) return [0, 'Où l’as-tu capté le plus fort ? Le rapport ne le dit pas.'];
  if (c.l !== R.best(k)) return [0, 'L’appareil est ailleurs : une autre écoute l’entend mieux, ou manque encore.']; if (c.v !== e[4]) return [0, { conf: 'Relis la fiche : une ligne ne va pas.', corr: e[4] === 'conf' ? 'Que corrigerais-tu ? Chaque ligne de la fiche est bonne.' : e[4] === 'malv' ? 'Corriger suppose que l’appareil est à nous.' : 'Cet appareil n’est pas à nous.', malv: 'Mal réglé ou voisin n’est pas malveillant. Rien dans la fiche ne montre une intention.', hors: 'Il est dans le stade, et il nous concerne.' }[c.v]];
  if (!e[6].includes(+c.p)) return [0, 'Cette ligne est exacte, mais elle ne prouve pas ton verdict.']; if (e[5] && !c.a) return [0, 'Et que fait-on ?']; if (e[5] && c.a !== e[5]) return [0, R.WHY[c.a] || 'Cette action règle un autre problème que celui de la fiche.']; return [1, e[5] ? R.A[e[5]][1][k] : e[4] === 'hors' ? 'On le note, on n’y touche pas, et on prévient son propriétaire si besoin.' : 'Rien à changer, et c’est écrit.'];
};
R.sig = L => JSON.stringify(keys(R.E).map(k => L.ra.c[k] || 0));

// ===================================================================== 6. la fibre coupée (mission 5)
const C = X.C = { T0: 1060, GATE: 1110, CROWD: 1155, END: 1200 };
C.L = { // liens : [nom, à qui, mise en place par toi, délai ensuite, débit, latence, réseau d'un tiers ?, détail]
  g4: ['4G de secours', 'Liane Télécom', 5, 5, 40, 45, 1, '40 Mbit/s tant que le public n’est pas là'], leo: ['Satellite en orbite basse', 'Prêté par la régie', 5, 35, 40, 50, 1, 'Une antenne à poser sur le toit'], geo: ['Satellite géostationnaire', 'Camion de la régie', 5, 10, 8, 600, 1, 'Déjà pointé, 8 Mbit/s libres'], fh: ['Faisceau radio vers l’Académie', 'Aurora', 5, 95, 150, 4, 0, 'Deux antennes à aligner, à 4 km'], p5: ['5G privée du stade', 'Aurora', 5, 5, 200, 12, 0, 'Couvre le stade, et rien au-delà'],
};
C.F = { // flux : [nom, Mbit/s, latence maximale, déjà chiffré ?, phrase qui permet d'y renoncer]
  urg: ['Téléphone et appels d’urgence', 1, 150, 1, ''], bil: ['Contrôle des billets', 2, 300, 1, ''], pay: ['Paiements', 1, 1000, 1, ''], res: ['Résultats vers la Fédération', 1, 2000, 0, ''], cam: ['Copie des caméras vers le siège', 25, 800, 0, 'c1'], sau: ['Sauvegarde vers le siège', 100, 5000, 1, 'c2'], pub: ['Wi-Fi du public', 60, 1000, 0, 'c3'], ecr: ['Contenus des écrans', 8, 5000, 1, 'c4'],
};
C.CREW = { quentin: 'Quentin', sofiane: 'Sofiane' };
C.fresh = () => ({ t: C.T0, li: {}, vpn: {}, fl: {}, off: {}, crew: {}, log: [[C.T0, 'ko', 'La fibre du stade est coupée. Une pelleteuse, rue des Tribunes.'], [C.T0, 'in', 'Karim : « Les portes ouvrent à 18 h 30, le match amical est à 20 h. Qu’est-ce qu’on sauve ? »']], call: '', cb: 0, test: '', told: 0, urg: 0, end: 0, ev: {} });
C.cap = (l, t) => l === 'g4' && t >= C.CROWD ? 2 : C.L[l][4];
C.ready = (c, l, t = c.t) => c.li[l] != null && t >= c.li[l];
C.load = (c, l) => keys(C.F).filter(f => c.fl[f] === l).reduce((s, f) => s + C.F[f][1], 0);
// état d'un flux à l'instant t : [marche ?, pourquoi]
C.st = (c, f, t = c.t) => {
  const F = C.F[f], l = c.fl[f]; if (c.off[f]) return [0, 'Suspendu, exprès']; if (!l) return [0, 'Coupé']; const K2 = C.L[l]; if (!C.ready(c, l, t)) return [0, `${K2[0]} : pas encore prêt`]; if (l === 'p5') return [0, 'La 5G privée couvre le stade, mais ne mène nulle part sans lien vers l’extérieur'];
  const ld = C.load(c, l), cp = C.cap(l, t); if (ld > cp) return [0, `${K2[0]} : ${num(ld)} Mbit/s demandés, ${num(cp)} disponibles`]; if (K2[5] > F[2]) return [0, `${K2[5]} ms d’aller-retour, il en faut ${F[2]} au plus`]; if (K2[6] && !F[3] && !c.vpn[l]) return [2, 'Passe en clair sur le réseau d’un tiers'];
  return [1, `${K2[0]}${c.vpn[l] ? ', dans le tunnel' : ''}`];
};
const say = (c, k, m) => c.log.push([c.t, k, m]);
C.EV = [ // nouvelles qui arrivent toutes seules
  [1085, c => { say(c, 'wa', 'Un appel : « Ici le support de l’opérateur. Ouvrez-moi votre routeur à distance et donnez-moi son mot de passe, je rétablis la fibre en dix minutes. »'); c.call = 'att'; }],
  [C.GATE, c => { if (!c.urg) say(c, 'ko', '18:30. Mehdi garde les portes fermées : pas de public sans téléphone d’urgence.'); else say(c, 'ok', '18:30. Les portes ouvrent.'); }],
  [1125, c => say(c, 'in', 'Thomas : « Les partenaires demandent le Wi-Fi. C’est vraiment impossible ? »')],
  [C.CROWD, c => say(c, 'wa', '19:15. Six mille téléphones dans la tribune : la 4G tombe à 2 Mbit/s.')],
];
C.adv = (c, n) => { const to = Math.min(C.END, c.t + n); for (const [t, f] of C.EV) if (!c.ev[t] && t <= to) { c.t = Math.max(c.t, t); c.ev[t] = 1; f(c); C.mark(c); } c.t = to; C.mark(c); if (c.t >= C.END && !c.end) { c.end = 1; say(c, 'in', '20:00. Coup d’envoi.'); } };
C.mark = c => { const ok = C.st(c, 'urg')[0] === 1; if (ok && !c.urg) c.urg = c.t; };
C.ESS = ['urg', 'bil', 'pay', 'res'];
C.calm = c => c.call === 'refus' && !!c.cb && !!c.urg && c.urg <= C.GATE; // fraude écartée sans retarder les portes
C.eval = c => ({ ess: C.ESS.map(f => [C.F[f][0], C.st(c, f, C.END)[0] === 1, C.st(c, f, C.END)[1]]), off: keys(C.F).filter(f => !C.ESS.includes(f)).map(f => [C.F[f][0], C.st(c, f, C.END)[0] === 1 || (!!c.off[f] && c.off[f] === C.F[f][4]), c.off[f] ? c.off[f] === C.F[f][4] ? 'Suspendu, avec la phrase qui le permet' : 'Suspendu, mais la phrase citée ne parle pas de ce flux' : C.st(c, f, C.END)[1]]), clear: keys(C.F).filter(f => C.st(c, f, C.END)[0] === 2) });

// ===================================================================== 7. la voix et la réunion (mission 6)
const V = X.V = {};
V.EXT = { 4001: 'Direction', 4107: 'Centre de formation, salle 2', 4110: 'Centre de formation, salle 5', 4205: 'Intendance sportive', 4302: 'Commerce', 4410: 'Poste de sécurité' };
V.D = { fr: ['France', .02], eu: ['Europe', .06], mo: ['Reste du monde', .35], sp: ['Satellites et numéros internationaux spéciaux', 4.9] };
V.CDR = (() => { // journal d'appels : heure en minutes, poste, destination, durée. Les appels frauduleux portent f = 1.
  const o = [], add = (t, x, d, m, f = 0) => o.push({ t, x, d, m, f }); [[545, 4302, 'fr', 6], [571, 4001, 'eu', 14], [640, 4205, 'sp', 5], [702, 4107, 'fr', 3], [845, 4302, 'eu', 9], [910, 4110, 'fr', 4], [955, 4205, 'sp', 7], [1010, 4001, 'mo', 21], [1080, 4302, 'fr', 12], [1290, 4001, 'mo', 18], [1335, 4410, 'fr', 2], [1410, 4410, 'fr', 3], [75, 4410, 'fr', 2], [200, 4410, 'fr', 4], [330, 4410, 'eu', 3], [390, 4001, 'mo', 16]].forEach(a => add(...a));
  for (let i = 0; i < 9; i++) add((1424 + i * 17) % 1440, 4107, 'sp', 13 + (i * 5) % 7, 1); for (let i = 0; i < 7; i++) add(135 + i * 21, 4110, 'sp', 15 + (i * 3) % 6, 1); return o.map((c, i) => ({ ...c, i, s: (c.t + 1440 - 540) % 1440 })).sort((a, b) => a.s - b.s);
})();
V.cost = c => c.m * V.D[c.d][1];
V.BAD = V.CDR.filter(c => c.f); V.SUM = V.BAD.reduce((s, c) => s + V.cost(c), 0);
V.inH = (t, a, b) => a === b ? true : a < b ? t >= a * 60 && t < b * 60 : t >= a * 60 || t < b * 60;
V.fil = f => V.CDR.filter(c => V.inH(c.t, +f.a, +f.b) && (!keys(f.x).some(k => f.x[k]) || f.x[c.x]) && (!keys(f.d).some(k => f.d[k]) || f.d[c.d]));
V.judge = f => { const s = V.fil(f), bad = s.filter(c => c.f).length; return { n: s.length, eur: s.reduce((a, c) => a + V.cost(c), 0), bad, ok: s.length === V.BAD.length && bad === V.BAD.length }; };
V.LOG = { // journal de la passerelle téléphonique
  a: ['20/06, 23:12', 'Passerelle', '1 840 essais d’enregistrement du poste 4107, depuis 198.51.100.77. Refusés.'], b: ['20/06, 23:41', 'Passerelle', 'Poste 4107 enregistré depuis 198.51.100.77. Accepté.'], c: ['21/06, 02:10', 'Passerelle', 'Poste 4110 enregistré depuis 198.51.100.77. Accepté au premier essai.'], d: ['21/06, 02:15', 'Standard', 'Sauvegarde de la configuration, tâche de nuit.'],
  e: ['21/06, 08:05', 'Passerelle', 'Poste 4107 enregistré depuis 10.10.80.21. Accepté.'], f: ['Réglage', 'Passerelle', 'Postes à l’extérieur : acceptés depuis toute adresse.'], g: ['Réglage', 'Standard', 'Postes 4100 à 4119 : mot de passe égal au numéro du poste.'], h: ['Réglage', 'Standard', 'Messagerie vocale : code à six chiffres, trois essais.'], i: ['Réglage', 'Passerelle', 'Appels du poste de sécurité : France et Europe, jour et nuit.'],
};
V.ST = { // réglages de la téléphonie
  ext: ['Postes à l’extérieur', { tout: 'Acceptés depuis toute adresse', vpn: 'Acceptés seulement par le VPN', non: 'Interdits' }], pw: ['Mots de passe des postes', { num: 'Égaux au numéro', chg: 'Le numéro à l’envers', lon: 'Longs, tirés au hasard, un par poste' }], dst: ['Destinations', { tout: 'Toutes, pour tous les postes', lst: 'Selon le métier de chaque poste', fr: 'La France seulement' }], nuit: ['La nuit', { ouv: 'Rien ne change', plaf: 'Alerte et coupure au-delà de 20 € par poste', ferm: 'Aucun appel sortant' }], sec: ['Protection de la voix', { rien: 'Appel et voix en clair', sip: 'Signalisation chiffrée (SIP sur TLS)', deux: 'Signalisation et voix chiffrées (SIP sur TLS et SRTP)' }],
};
V.stEval = s => { const inx = s.ext === 'tout' && s.pw !== 'lon', out = s.dst === 'tout'; return [
  ['L’inconnu de la nuit revient, avec sa liste d’essais', !inx, inx ? s.pw === 'chg' ? 'Le numéro à l’envers : trouvé au 212e essai.' : 'Le numéro du poste : trouvé en une minute.' : s.ext === 'tout' ? 'Il frappe toujours, sans résultat.' : 'La passerelle ne lui répond plus.'],
  ['Un poste du centre est piraté de l’intérieur', !out && s.nuit !== 'ouv', out ? 'Il appelle encore des satellites à 4,90 € la minute.' : s.nuit === 'ouv' ? 'Moins de destinations, mais personne n’est prévenu.' : 'Une destination refusée, une alerte à la première dépense étrange.'],
  ['Quelqu’un écoute le réseau du stade', s.sec === 'deux', s.sec === 'deux' ? 'Ni les numéros, ni les voix.' : s.sec === 'sip' ? 'Les numéros sont cachés. Les voix, non : la conversation s’enregistre.' : 'Numéros et voix, en clair.'],
  ['Gérard appelle depuis un hôtel de Lisbonne', s.ext !== 'non', s.ext === 'non' ? 'Son téléphone professionnel reste muet.' : s.ext === 'vpn' ? 'Il ouvre le VPN, puis appelle.' : 'Il appelle. N’importe qui d’autre aussi.'],
  ['Le poste de sécurité appelle les secours à 3 h', s.nuit !== 'ferm', s.nuit === 'ferm' ? 'Aucune sortie la nuit : l’appel ne part pas.' : 'L’appel part.'],
  ['Loïc joint le guide de haute montagne, sur son téléphone satellite', s.dst !== 'fr', s.dst === 'fr' ? 'Destination refusée. Le stage est sans nouvelles.' : 'L’appel part : son métier le demande.'],
]; };
V.MT = { // participants de la réunion du 18 juin : [heure d'entrée, sortie, nom affiché, identité, réseau]
  a: ['14:00', '15:10', 'Karim Haddad', 'Compte Aurora', 'Siège'], b: ['14:01', '15:10', 'Mayeul Kermorgant', 'Invité, code reçu à son adresse de la Fédération', 'Fédération'], c: ['14:02', '14:06', 'Gérard Blanc', 'Invité, entré avec le lien seul', 'Réseau mobile'], d: ['14:03', '15:09', 'Edwige Salaün', 'Invitée, code reçu à son adresse du diffuseur', 'Télé-Horizon'],
  e: ['14:04', '15:10', 'Assistant de notes', 'Application approuvée, ajoutée par Maya Roux', 'Siège'], f: ['14:06', '15:10', 'Gérard Blanc', 'Compte Aurora', 'Siège'], g: ['14:08', '15:10', 'Salle Horizon', 'Équipement de salle, compte Aurora', 'Siège'],
};
V.MS = { lien: ['Adresse de la réunion', { perm: 'La même toute l’année', uni: 'Une nouvelle à chaque réunion' }], ent: ['Qui entre', { lien: 'Toute personne qui a le lien', nom: 'Un compte Aurora, ou un code envoyé à l’invité' }], att: ['Salle d’attente', { non: 'Aucune', inv: 'Pour les invités', tous: 'Pour tout le monde, équipement de salle compris' }], enr: ['Enregistrement', { tous: 'Permis à tous', org: 'Réservé à l’organisateur', non: 'Interdit' }], par: ['Partage d’écran', { tous: 'Permis à tous', ani: 'Réservé aux personnes désignées' }], bout: ['Chiffrement de bout en bout', { non: 'Non', oui: 'Oui, comptes et ordinateurs seulement' }] };
V.msEval = s => [
  ['Le lien traîne encore sur la page publique', s.lien === 'uni' && s.ent === 'nom', s.lien === 'perm' ? 'Le même lien, toujours valable.' : s.ent === 'lien' ? 'Le nouveau lien sera transféré, lui aussi. Il suffit à entrer.' : 'Le vieux lien ne mène nulle part, et le nouveau ne suffit pas.'],
  ['Un inconnu s’annonce sous le nom de Gérard', s.att !== 'non' && s.ent === 'nom', s.att === 'non' ? 'Personne ne regarde qui entre.' : s.ent === 'lien' ? 'Il attend… et Maya le fait entrer, puisqu’il s’appelle Gérard.' : 'Pas de code, pas d’entrée. Et l’attente aurait montré deux Gérard.'],
  ['Un invité lance l’enregistrement', s.enr !== 'tous', s.enr === 'tous' ? 'La copie part avec lui.' : 'Le bouton n’existe pas pour lui.'], ['Un invité partage son écran par erreur', s.par === 'ani', s.par === 'ani' ? 'Il doit demander.' : 'Sa messagerie s’affiche en grand.'],
  ['La salle Horizon se connecte seule à 14 h', s.att !== 'tous' && s.bout === 'non', s.att === 'tous' ? 'Elle attend qu’on lui ouvre. Dix personnes la regardent attendre.' : s.bout === 'oui' ? 'Cet équipement ne sait pas entrer dans une réunion chiffrée de bout en bout.' : 'Elle entre, avec son propre compte.'],
  ['Mayeul et Edwige entrent sans compte Aurora', true, s.ent === 'nom' ? 'Un code, reçu à leur adresse professionnelle.' : 'Le lien leur suffit. À eux, et aux autres.'], ['Maya garde le compte rendu exigé par la convention', s.enr !== 'non' && s.bout === 'non', s.enr === 'non' ? 'Aucun enregistrement : la convention n’est pas respectée.' : s.bout === 'oui' ? 'Le service ne peut plus enregistrer ce qu’il ne peut plus lire.' : 'Un seul enregistrement, à un seul endroit.'],
];
V.why1 = L => L.vo.in === 'b' && [L.vo.c1, L.vo.c2].sort().join() === 'f,g'; // l'entrée et les deux réglages en cause
V.fresh = () => ({ f: { a: 0, b: 0, x: {}, d: {} }, kept: '', in: '', c1: '', c2: '', who: '', why: '', st: { ext: 'tout', pw: 'num', dst: 'tout', nuit: 'ouv', sec: 'sip' }, ms: { lien: 'perm', ent: 'lien', att: 'non', enr: 'tous', par: 'tous', bout: 'non' }, r1: '', r2: '' });
V.WHY = { deux: 'Le même nom est entré deux fois, et l’invité est parti quand le vrai est arrivé', app: 'Une application de notes n’a rien à faire dans une réunion', mob: 'Une connexion par le réseau mobile est forcément suspecte', tard: 'L’équipement de salle est entré après le début' };

// ===================================================================== 8. entrer de loin (mission 7)
const T = X.T = { CAP: 230 };
T.W = { // demandeurs : [nom, ce qu'il fait]
  the: ['Thermalis', 'Lubin Aubanel règle les chambres froides des buvettes'], ope: ['Liane Télécom', 'L’opérateur entretient son routeur, posé dans notre baie'], bai: ['Constructeur de la baie de stockage', 'Diagnostic et remplacement de disques'], que: ['Quentin, chez lui', 'Administre les serveurs, soir et week-end compris'], mar: ['Marc Olive, chez lui', 'Comptabilité, le mardi et le jeudi'], tvh: ['Télé-Horizon', 'Surveille ses propres encodeurs'],
};
T.V = { // chemins : [nom, ce que la personne atteint]
  rien: ['Aucun accès', 'Rien'], app: ['Une application publiée', 'Une seule page web, après vérification de la personne et du poste'], vpn: ['VPN, tout le trafic dans le tunnel', 'Les réseaux autorisés, depuis un poste géré par Aurora'], bas: ['VPN, puis bastion', 'Les serveurs, à travers une machine qui enregistre la session'], acc: ['Session accompagnée', 'L’écran d’une machine, ouvert et suivi par quelqu’un d’Aurora'], pro: ['Le propre réseau du tiers', 'Son équipement seulement, placé hors de notre pare-feu'],
};
T.H = { perm: ['Toujours ouvert', 168], jour: ['Heures de bureau', 50], dem: ['À la demande, quatre heures au plus', 4] };
T.I = { nom: 'Une personne, un compte, deux facteurs', part: 'Un compte commun au prestataire' };
T.OK = { the: 't1', ope: 'o1', bai: 'b1', que: 'q1', mar: 'm1', tvh: 'h1' };
T.hours = a => keys(T.W).reduce((s, w) => { const x = a[w] || {}; return s + (x.v && x.v !== 'rien' && x.v !== 'pro' && T.H[x.h] ? T.H[x.h][1] : 0); }, 0);
T.full = x => !!x && !!x.v && (x.v === 'rien' || (!!x.h && !!x.i));
T.eval = a => { const g = w => a[w] || {}, v = w => g(w).v, no = w => !T.full(g(w)), r = (w, t, ok, y, n) => no(w) ? [w, t, false, 'Accès incomplet : rien à rejouer.'] : [w, t, !!ok, ok ? y : n]; return [
  r('the', 'Le portable de Lubin est infecté', ['app', 'acc', 'rien'].includes(v('the')), 'L’infection voit une page web, et rien derrière.', 'L’infection voit tout ce que le tunnel lui montre : les serveurs, et les caisses.'),
  r('the', 'Un ancien technicien de Thermalis essaie son accès', v('the') === 'rien' || g('the').i === 'nom', 'Son compte est fermé depuis son départ.', 'Le compte commun marche toujours. Il en connaît le mot de passe depuis deux ans.'),
  r('the', 'Dimanche, 3 h : une chambre froide remonte', ['app', 'vpn', 'bas'].includes(v('the')) && g('the').h !== 'jour', g('the').h === 'dem' ? 'L’astreinte ouvre l’accès, Lubin règle, l’accès se referme.' : 'Lubin entre et règle.', v('the') === 'acc' ? 'Personne d’Aurora n’est devant un écran à 3 h pour ouvrir la session.' : v('the') === 'rien' ? 'Lubin prend sa voiture. Quatre tonnes de nourriture n’attendent pas.' : 'Accès fermé jusqu’à lundi, 8 h.'),
  r('ope', '2 h : l’opérateur doit redémarrer son routeur en quinze minutes', v('ope') === 'pro' && g('ope').h === 'perm', 'Il passe par sa ligne, chez lui.', v('ope') === 'pro' ? 'Il attend qu’on lui ouvre la porte de son propre équipement.' : 'Il doit d’abord entrer chez nous pour en ressortir. Le délai du contrat est passé.'),
  r('ope', 'Le réseau de l’opérateur est piraté', v('ope') === 'pro' || v('ope') === 'rien', 'Le routeur est dehors. Notre pare-feu le traite comme Internet.', 'L’intrus entre par l’accès que nous lui avons donné.'),
  r('bai', 'L’ingénieur du constructeur tape une commande de trop', v('bai') === 'acc' || v('bai') === 'rien', 'Sofiane, qui suit l’écran, l’arrête avant la touche Entrée.', 'Personne ne regardait. Le journal dira quoi, trop tard.'),
  r('bai', 'La baie signale un contrôleur en panne', v('bai') !== 'rien' && v('bai') !== 'pro' && v('bai') !== 'app', 'Le diagnostic commence dans l’heure.', 'Le constructeur ne peut pas lire l’état de la baie.'),
  r('que', '23 h : un serveur à réparer', ['bas', 'vpn'].includes(v('que')) && g('que').h !== 'jour', 'Quentin entre, avec ses deux facteurs.', g('que').h === 'jour' ? 'Accès fermé depuis 18 h.' : 'Ce chemin ne mène pas aux serveurs.'),
  r('que', 'Un mois plus tard : qui a changé ce réglage ?', v('que') === 'bas' && g('que').i === 'nom', 'La session est enregistrée, et porte un nom.', v('que') === 'bas' ? 'La session est enregistrée. Le compte est commun : personne n’a rien fait.' : 'Le tunnel dit que Quentin était connecté. Il ne dit pas ce qu’il a tapé.'),
  r('mar', 'Mardi : Marc clôture le mois, au café', v('mar') === 'vpn', 'Le Wi-Fi du café ne voit que du chiffré. La comptabilité et le partage répondent.', v('mar') === 'app' ? 'La comptabilité s’ouvre. Pas le partage de la direction financière, où sont les justificatifs.' : v('mar') === 'bas' ? 'Marc se retrouve devant une console d’administration, avec des droits qu’il n’a pas demandés.' : 'Marc ne peut pas travailler.'),
  r('tvh', 'Le mot de passe d’un technicien de Télé-Horizon est volé', v('tvh') === 'rien', 'Il n’ouvre rien chez nous.', 'Il ouvre un accès dont personne n’avait besoin.'),
]; };
T.DISK = { rend: 'Le rendre au constructeur, comme prévu', eff: 'L’effacer, puis le rendre', gar: 'Le garder et le détruire, avec l’option « conservation du disque »' };
T.sig = L => JSON.stringify([keys(T.W).map(w => L.ac.a[w] || 0), L.ac.disk, L.ac.dph]);
const TWHY = { t1: 'Elle dit ce qu’il faut atteindre, et à quelle heure.', o1: 'Le délai et le lieu : son routeur, en quinze minutes.', b1: 'Elle impose une personne d’Aurora pendant la session.', q1: 'Elle exige une trace de ce qui est tapé.', m1: 'Elle nomme les deux ressources, donc le chemin.', h1: 'Pas de besoin, donc pas d’accès.' };

// ===================================================================== 9. la veille du tournoi (mission 8)
const Z = X.Z = { CAP: 16 };
Z.N = { // compartiments : [nom, détail, x, y, à protéger ?]
  net: ['Internet', 'N’importe qui', 12, 20, 0], rad: ['Tribune est', 'Un inconnu, sa radio', 12, 200, 0], the: ['PC de Thermalis', 'Prestataire', 12, 290, 0], reg: ['Régie', 'Diffuseur', 12, 110, 0],
  ctl: ['Contrôleur SD-WAN', 'Pousse les règles', 236, 62, 0], vpc: ['Billetterie', 'VPC, cloud', 460, 20, 1], lum: ['Luminaires', 'Zigbee', 216, 171, 0], cai: ['Caisses du stade', 'Paiements', 460, 155, 1], dos: ['Dossiers du siège', 'Joueurs, paie', 460, 290, 1], arb: ['Homologation', 'Résultats', 236, 362, 1],
};
/* lignes relevées : [où, texte, défaut ou '', correction, heures, [passages ouverts tant que la ligne n'est pas corrigée]] */
Z.L = {
  vp1: ['Billetterie', 'Groupe de sécurité : port 443 ouvert à toute adresse, alors que les relais sont en service', 'bord', 'N’accepter que les relais', 1, [['net', 'vpc']]], vp2: ['Billetterie', 'Interconnexion avec le siège : 10.0.0.0/8, dans les deux sens', 'large', 'Limiter à srv-licences, port 443', 3, [['vpc', 'dos']]], cd1: ['Relais', 'Page /mes-billets : gardée dix minutes', 'cache', 'Ne jamais garder les pages personnelles', 1, []],
  ct1: ['Contrôleur SD-WAN', 'Interface d’administration publiée sur Internet, jeton sans date de fin', 'plan', 'Joignable depuis le réseau d’administration seulement, nouveau jeton daté', 2, [['net', 'ctl']]], ct2: ['Contrôleur SD-WAN', 'Règles poussées aux deux sites, avec validation par deux personnes en semaine', '', '', 0, []],
  re1: ['Régie', 'VRF REGIE : route vers 10.10.30.0/24 importée « pour dépanner »', 'route', 'Retirer la route importée', 1, [['reg', 'cai']]], fe1: ['Fédération', 'Domaine virtuel à part, administré par la Fédération', '', '', 0, []],
  lu1: ['Luminaires', 'Entrée ouverte, clé par défaut', 'radio', 'Un code par luminaire, puis fermer l’entrée', 6, [['rad', 'lum']]], lu2: ['Luminaires', 'Passerelle branchée sur le réseau des caisses', 'voisin', 'Un réseau à part, sans passage vers les caisses', 2, [['lum', 'cai']]],
  th1: ['Thermalis', 'Tunnel permanent vers 10.10.0.0/16', 'tiers', 'Une seule application, à la demande', 3, [['the', 'cai'], ['the', 'dos']]], sa1: ['Secours satellite', 'Bascule automatique, sans tunnel', 'clair', 'Monter le tunnel avant la bascule', 2, []],
  ar1: ['Homologation', 'Aucun câble ; support signé, remis en main propre', '', '', 0, []], te1: ['Téléphonie', 'Postes extérieurs par le VPN ; SIP sur TLS et SRTP', '', '', 0, []], ce1: ['Service médical', 'Ceintures associées par comparaison de chiffres', '', '', 0, []], ad1: ['Administration', 'Réseau à part, modem 4G, certificat par personne', '', '', 0, []], vi1: ['Réunions', 'Lien unique, code par invité, salle d’attente', '', '', 0, []],
};
Z.D = { bord: 'Bord contourné', large: 'Passage trop large', cache: 'Donnée personnelle gardée par un relais', plan: 'Plan de commande exposé', route: 'Fuite entre tables de routage', radio: 'Appairage ouvert à tous', voisin: 'Mauvais voisinage', tiers: 'Accès de tiers permanent', clair: 'Secours sans chiffrement' };
Z.EXTRA = [['ctl', 'cai'], ['ctl', 'dos']]; // qui tient le contrôleur tient les deux sites
Z.edges = on => keys(Z.L).filter(k => !on.includes(k)).flatMap(k => Z.L[k][5].map(e => [...e, k])).concat(Z.EXTRA.map(e => [...e, 'ct2']));
Z.spread = (src, on = []) => { const seen = { [src]: '' }, q = [src], E = Z.edges(on); while (q.length) { const a = q.shift(); E.forEach(([x, y, k]) => { if (x === a && seen[y] == null) { seen[y] = k; q.push(y); } }); } return seen; };
Z.SRC = ['net', 'reg', 'rad', 'the'];
Z.GOAL = keys(Z.N).filter(k => Z.N[k][4]);
Z.leaks = on => Z.SRC.flatMap(s => { const r = Z.spread(s, on); return Z.GOAL.filter(g => r[g] != null).map(g => [s, g]); });
Z.trail = (src, lines) => { // des lignes, dans l'ordre : jusqu'où mènent-elles ?
  let at = [src]; const st = []; for (const k of lines) { const nx = [...new Set(Z.edges([]).filter(e => at.includes(e[0]) && e[2] === k).map(e => e[1]))]; st.push([k, nx.length > 0, nx.length ? `Mène à : ${nx.map(n => Z.N[n][0]).join(', ')}` : 'Cette ligne n’ouvre rien depuis l’endroit atteint.']); if (!nx.length) return { st, at: [] }; at = nx; } return { st, at };
};
Z.cost = on => on.reduce((s, k) => s + Z.L[k][4], 0);
Z.ACC = { l: '', who: '', comp: '', rev: '' };
Z.AO = { who: { ans: 'Anselme Quéméré, automatismes du stade', que: 'Quentin Lemaire, réseaux', meh: 'Mehdi Bouzid, sûreté', ced: 'Lubin Aubanel, Thermalis' }, comp: { man: 'Éclairage du match commandé au tableau, passerelle éteinte', son: 'Une ronde de plus en tribune est', nom: 'Changer le nom du réseau des luminaires', aut: 'Une alerte à chaque nouvel appareil' }, rev: { j9: '9 juillet 2027', bud: 'Au prochain budget', plt: 'Dès que possible' } };
Z.Q = { // déclaration à la Fédération : [phrase, ligne qui répond]
  q1: ['Le poste d’homologation n’est relié à aucun réseau.', 'ar1'], q2: ['Aucun appareil radio du stade n’accepte un inconnu.', 'lu1'], q3: ['La régie n’atteint aucune machine d’Aurora.', 're1'], q4: ['Aucun prestataire n’a d’accès permanent au réseau interne.', 'th1'], q5: ['Une liaison de secours chiffre autant que la liaison principale.', 'sa1'],
};
Z.VAL = { oui: 'Vrai demain matin', part: 'Pas encore : accepté, avec une date', non: 'Faux' };
Z.truth = L => { const k = l => L.zz.on.includes(l) ? 'oui' : Z.accOk(L) && L.zz.acc.l === l ? 'part' : 'non'; return { q1: 'oui', q2: k('lu1'), q3: k('re1'), q4: k('th1'), q5: k('sa1') }; };
Z.accOk = L => { const a = L.zz.acc; return a.l === 'lu1' && a.who === 'ans' && a.comp === 'man' && a.rev === 'j9'; };
Z.sig = L => JSON.stringify([L.zz.on.slice().sort(), L.zz.acc, L.zz.q, L.zz.con]);
Z.fresh = () => ({ con: {}, on: [], tr: { s: 'net', l: [] }, ok: {}, pour: {}, acc: clone(Z.ACC), q: {} });
Z.conOk = (L, k) => (L.zz.con[k] || '') === Z.L[k][2];

// ===================================================================== 10. banc d'essai : une idée, un essai
const Y = X.Y = {};
Y.DEF = { cloi: { t: 'vlan', e: 'trunk' }, oob: { m: 'in', p: 0 }, vrf: { n: 1, i: 0 }, vx: { o: 1500, c: 0 }, eti: { l: 'afficheur' }, sdn: { m: 'ok' }, bord: { d: 'in', s: 'int' }, cdn: { t: 'j1', p: 'moi', a: 0, b: 0 }, bt: { m: 'jw', s: 0 }, zig: { k: 'def', o: 1 }, cel: { g: '4', d: 0 }, sat: { a: 35786 }, sip: { s: 0, v: 0 }, vis: { l: 0, n: 0, a: 0 }, tun: { m: 'full', c: 0 }, porte: { n: 4, h: 168 }, sdw: { a: 0, l: 'fib' }, nfv: { s: 1, h: 0 } };
Y.CL = { // deux compartiments séparés par t, un événement e : [atteint ?, pourquoi]
  trunk: ['Un commutateur mélange ses VLAN', t => ['vlan', 'vrf', 'vdom'].includes(t) ? [1, 'La séparation reposait sur des numéros posés par ce commutateur.'] : [0, { vpn: 'Le mélange ne montre que du chiffré.', oob: 'Aucun commutateur en commun.', air: 'Aucun câble en commun.', micro: 'Chaque machine a son propre pare-feu : elle refuse, même voisine.' }[t]]],
  fw: ['Une règle « tout autoriser » est ajoutée au pare-feu', t => ['vlan', 'vpn'].includes(t) ? [1, 'Le pare-feu était le seul à dire non.'] : [0, { vrf: 'La règle ne crée pas de route : les deux tables s’ignorent toujours.', vdom: 'La règle n’existe que dans un des deux pare-feu virtuels.', oob: 'Ce pare-feu n’est pas sur le chemin.', air: 'Il n’y a pas de chemin.', micro: 'Le pare-feu central n’est pas celui de chaque machine.' }[t]]],
  boit: ['Le boîtier du pare-feu est pris', t => ['vlan', 'vrf', 'vdom'].includes(t) ? [1, 'Les deux côtés vivaient dans ce boîtier.'] : t === 'vpn' ? [1, 'Le tunnel se termine dans ce boîtier : il en sort en clair.'] : [0, { oob: 'Autres câbles, autre boîtier.', air: 'Rien à traverser.', micro: 'Les pare-feu des machines tiennent toujours.' }[t]]],
  cle: ['Une clé USB passe d’un côté à l’autre', t => [1, t === 'air' ? 'Voilà le vrai chemin d’un réseau isolé : les personnes et ce qu’elles portent.' : 'Aucune cloison de réseau n’arrête une poche.']],
};
Y.rtt = a => 4 * a / 299792.458 * 1000; // montée, descente, et retour, à la verticale
Y.vx = o => o - 50; // en-tête VXLAN en IPv4 : 14 + 20 + 8 + 8 octets

// ===================================================================== 11. documents et lexique
X.WHO = { karim: 'Karim Haddad, DSI', marion: 'Marion Chevalier, RSSI', quentin: 'Quentin Lemaire, systèmes et réseaux', mayeul: 'Mayeul Kermorgant, délégué technique de la Fédération', edwige: 'Edwige Salaün, régie de Télé-Horizon', hermance: 'Hermance Lavigne, Liane Télécom', antoine: 'Antoine Renaud, billetterie', emma: 'Emma Fontaine, communication', thomas: 'Thomas Vidal, commerce', mehdi: 'Mehdi Bouzid, sûreté du stade', solene: 'Solène Astier, médecin du club', nora: 'Nora Belkacem, déléguée à la protection des données', lubin: 'Lubin Aubanel, Thermalis', claire: 'Claire Dubois, finances', maya: 'Maya Roux, commerce', anselme: 'Anselme Quéméré, automatismes du stade', gerard: 'Gérard Blanc, président' };
const doc = (n, from, t, b, ph) => ({ n: [].concat(n), from, t, b, ph });
X.DOCS = {
  k1: doc(1, 'karim', 'Six cloisons avant le 26', '<p>Six groupes arrivent ou changent au stade. Chacun demande « son réseau ». Ils ne veulent pas dire la même chose, et je ne peux pas payer six fois le même mur.</p>', [['k1a', 'L’enveloppe est de 14 000 euros et de 11 jours de travail, pas un de plus.'], ['k1b', 'On ne recâble pas le stade : ce qui peut rester dans les équipements actuels y reste.']]),
  f1: doc(1, 'mayeul', 'Exigences techniques de la Fédération', '<p>Extrait du cahier des charges de la Coupe des Rivages.</p>', [['f1a', 'Le poste d’homologation n’a aucune connexion, directe ou indirecte, avec un autre réseau.'], ['f1b', 'Les résultats nous sont remis chaque soir sur un support signé, en main propre.'], ['f1c', 'Nous écrivons nous-mêmes les règles de filtrage de notre réseau, sans voir les vôtres ni pouvoir les modifier.'], ['f1d', 'Nos arbitres consultent srv-licences, et rien d’autre chez vous.']]),
  t1: doc(1, 'edwige', 'Installation de la régie', '<p>Nous arrivons avec trois baies déjà réglées. Elles ont fait douze stades cette saison.</p>', [['t1a', 'Nos équipements sont adressés en 10.10.20.0/24, et cela ne se change pas.'], ['t1b', 'Ils passent par vos routeurs pour rejoindre notre camion.'], ['t1c', 'Nous n’avons besoin d’aucun de vos serveurs.']]),
  q1: doc(1, 'quentin', 'État des lieux', '<p>Ce que je sais des six, sans les souhaits.</p>', [['q1a', 'En mars, une boucle a couché le réseau : les commutateurs sont restés injoignables quarante minutes.'], ['q1b', 'Les guichets du parking traversent les commutateurs de l’exploitant, que nous n’administrons pas.'], ['q1c', 'Les écrans et les caisses partagent des commutateurs ; les écrans reçoivent les images de srv-aff, prix compris.'], ['q1d', 'mon01 surveille tout ce qui est allumé, écrans compris.'], ['q1e', 'Le parking enregistre chaque vente sur srv-caisse.'], ['q1f', 'Les correctifs des écrans viennent de srv-maj, dans leur propre réseau.']]),
  k2: doc(2, 'karim', 'La borne du salon VIP', '<p>Pendant la répétition, une borne d’affichage a lu la base des caisses. Nous avions posé la microsegmentation en mai, justement pour que cela n’arrive pas. Je veux comprendre avant de juger.</p>', [['k2a', 'Quentin a modifié une règle ce matin à 8 h : certains disent que tout vient de là.'], ['k2b', 'La borne n’a pas été touchée depuis : elle est allumée, dans le salon fermé à clé.']]),
  e2: doc(2, 'emma', 'Ce dont les écrans ont besoin', '<p>Tu m’as demandé la liste. La voici.</p>', [['e2a', 'Les prix affichés sont dans les images que prépare srv-aff ; les écrans ne lisent rien d’autre.'], ['e2b', 'Le programme des écrans change plusieurs fois par jour, depuis srv-aff.']]),
  a2: doc(2, 'antoine', 'Les jours de match', '<p>Deux choses à savoir sur les caisses.</p>', [['a2a', 'Une caisse en panne se remplace en dix minutes, même pendant un match.'], ['a2b', 'La nuit, srv-sauve copie la base des caisses.']]),
  q2: doc(2, 'quentin', 'Comment je travaille', '<p>Pour que tu ne casses pas mes habitudes. Ou alors, exprès.</p>', [['q2a', 'Je dépanne les écrans depuis adm-01, jamais d’un écran à l’autre.'], ['q2b', 'La règle r4 datait du montage : le montage est fini depuis le 28 mai.'], ['q2c', 'Toutes les machines prennent leurs correctifs sur srv-maj.']]),
  k3: doc(3, 'karim', 'La soirée du 26, en chiffres', '<p>Quarante mille personnes suivront le match en ligne, pendant deux heures et demie. La billetterie tient sur deux serveurs, dans notre réseau privé chez le fournisseur de cloud.</p>', [['k3a', 'L’enveloppe est de 16 000 euros, tout compris.'], ['k3b', 'Ce qui touche à l’image se décide avec Emma, qui signe pour la communication.']]),
  h3: doc(3, 'thomas', 'Ce que nous avons promis', '<p>Je t’ai recopié les deux phrases du contrat des partenaires.</p>', [['h3a', 'La diffusion se fait en 1080p au minimum.'], ['h3b', 'La 4K est un souhait des partenaires, pas une clause du contrat.']]),
  t3: doc(3, 'edwige', 'Reprise du signal', '<p>Notre routeur et le vôtre sont dans la même salle d’interconnexion, à Paris. Le câble est posé.</p>', [['t3a', 'Nous reprenons le signal par l’interconnexion directe, jamais par Internet.'], ['t3b', 'Nos réseaux sont 198.51.100.0/25 et 203.0.113.128/25 ; toute autre annonce serait une erreur de notre part.']]),
  w3: doc(3, 'hermance', 'Proposition commerciale', '<p>Suite à votre appel, voici nos deux offres.</p>', [['w3a', 'Le lien à 10 Gbit/s est livré huit semaines après la commande.'], ['w3b', 'Le filtrage en amont trie le trafic avant votre lien, et s’active en quatre minutes.']]),
  m4: doc(4, 'marion', 'Un relevé, pas une chasse', '<p>Mercredi, le stade est vide. Je veux savoir ce qui émet, à qui c’est, et ce qu’on en fait. La batterie du récepteur tient quatorze écoutes.</p>', [['m4a', 'Un appareil mal réglé n’est pas un appareil malveillant : le rapport doit faire la différence.'], ['m4b', 'Ce qui n’est pas à nous se note, et ne se touche pas.']]),
  s4: doc(4, 'solene', 'Les ceintures cardiaques', '<p>Chaque joueur en porte une à l’entraînement. Elles parlent à une tablette de l’infirmerie.</p>', [['s4a', 'Le rythme cardiaque d’un joueur est une donnée de santé.'], ['s4b', 'La ceinture et la tablette ont chacune un petit écran.']]),
  m5: doc(4, 'mehdi', 'Consignes de sûreté', '<p>Pour mercredi.</p>', [['m5a', 'Un appareil inconnu dans l’enceinte ou sur les parkings : on m’appelle, et on garde les preuves.'], ['m5b', 'Les secours emploient des fréquences voisines : personne ne coupe rien sans moi.']]),
  c5: doc(5, 'karim', 'Ce qui peut attendre', '<p>J’ai rassemblé ce que chacun m’a dit ce mois-ci.</p>', [['c1', 'Les caméras enregistrent sur place pendant trente jours ; la copie du siège sert de confort.'], ['c2', 'Une sauvegarde manquée d’une nuit reste dans nos règles, si elle est refaite le lendemain.'], ['c3', 'Le Wi-Fi du public est un service offert, sans engagement.'], ['c4', 'Les écrans gardent la boucle du jour en mémoire.']]),
  m6: doc(5, 'mehdi', 'Ouverture des portes', '<p>À afficher dans la régie.</p>', [['m6a', 'Pas de public dans le stade sans téléphone d’urgence qui marche, vérifié par un appel.'], ['m6b', 'Si les billets ne se contrôlent plus, je passe aux listes papier : prévenez-moi avant 19 h.']]),
  w5: doc(5, 'hermance', 'Votre contrat de support', '<p>Rappel des conditions.</p>', [['w5a', 'Nos techniciens ne demandent jamais un mot de passe ni l’ouverture d’un accès par téléphone.'], ['w5b', 'En cas de doute, rappelez le numéro inscrit au contrat, et lui seul.']]),
  b5: doc(5, 'mayeul', 'Remise des résultats', '<p>Match amical compris.</p>', [['b5a', 'Les feuilles de match circulent chiffrées sur tout réseau qui n’est pas le vôtre.']]),
  l6: doc(6, 'claire', 'Une facture de nuit', '<p>Lundi 21 juin. L’opérateur nous alerte : beaucoup d’argent, en une nuit.</p>', [['l6a', 'Pour contester, il faut lui donner la liste exacte des appels frauduleux, sans un seul appel légitime.'], ['l6b', 'Loïc appelle un guide de haute montagne sur son téléphone satellite, en journée ; c’est normal.']]),
  g6: doc(6, 'gerard', 'Mes appels', '<p>Karim me demande de me justifier. Voilà.</p>', [['g6a', 'J’appelle la Nouvelle-Zélande tard le soir ou tôt le matin, à cause du décalage.'], ['g6b', 'En déplacement, je dois pouvoir téléphoner avec mon numéro professionnel.']]),
  y6: doc(6, 'maya', 'La réunion du 18 juin', '<p>Le lendemain, le montant des droits télévisés était dans la presse. Nous étions sept… je crois.</p>', [['y6a', 'J’emploie le même lien depuis janvier ; il est aussi sur la page publique de l’événement.'], ['y6b', 'La convention nous oblige à garder un enregistrement de chaque réunion.'], ['y6c', 'La salle Horizon se connecte toute seule, et doit continuer.']]),
  t7: doc(7, 'lubin', 'Entretien des chambres froides', '<p>Bonjour, voici ce qu’il me faut pour l’été.</p>', [['t1', 'En cas d’alarme, de jour comme de nuit, je règle la consigne sur la page web de l’automate, rien de plus.'], ['t2', 'Nous sommes huit techniciens, l’équipe change souvent.']]),
  o7: doc(7, 'hermance', 'Routeur de l’opérateur', '<p>Extrait du contrat.</p>', [['o1', 'Nous intervenons sur notre routeur en quinze minutes, jour et nuit, par notre propre réseau.'], ['o2', 'Le routeur reste notre propriété pendant toute la durée du contrat.']]),
  b7: doc(7, 'quentin', 'Le stockage et moi', '<p>Deux sujets que je connais bien.</p>', [['b1', 'Le constructeur n’intervient que sur un ticket ouvert par nous, et l’un de nous suit chaque commande.'], ['q1', 'Une session d’administration doit pouvoir être relue, commande par commande.'], ['b2', 'Le disque en panne ne répond plus : impossible de l’effacer.']]),
  n7: doc(7, 'nora', 'Disques et données', '<p>Rappel de la politique, que Gérard a signée.</p>', [['n1', 'Aucun support contenant des données d’abonnés ne quitte nos murs s’il peut encore être lu.'], ['n2', 'Le constructeur propose de laisser le disque remplacé au client, contre 90 euros.']]),
  m7: doc(7, 'claire', 'Marc et le télétravail', '<p>Pour la clôture.</p>', [['m1', 'Marc travaille sur la comptabilité et sur le partage de la direction financière, aux heures de bureau.'], ['m2', 'Il emporte l’ordinateur d’Aurora, pas le sien.']]),
  h7: doc(7, 'edwige', 'Accès de nos techniciens', '<p>On nous a demandé de remplir un formulaire d’accès. Par habitude, nous avons coché « VPN ».</p>', [['h1', 'Nos encodeurs nous envoient leur état tout seuls ; nous n’avons jamais besoin d’entrer chez vous.']]),
  k8: doc(8, 'karim', 'Vendredi, 8 heures', '<p>Demain, la Coupe des Rivages. Quentin a relevé seize lignes de configuration cette nuit. Certaines datent du montage. À 18 heures, on ne touche plus à rien.</p>', [['k8a', 'À nous quatre, il reste seize heures de travail, pas dix-sept.'], ['k8b', 'Un risque qui reste est signé par celui qui répond de l’équipement, avec une compensation et une date.']]),
  a8: doc(8, 'anselme', 'Les luminaires', '<p>Quarante luminaires, à quinze mètres de haut.</p>', [['a8a', 'L’éclairage de la tribune relève de moi : panne, réglage et risque.'], ['a8b', 'Pour le match, je peux tout commander au tableau électrique et éteindre la passerelle.'], ['a8c', 'La nacelle revient le 9 juillet : pas avant.']]),
  b8: doc(8, 'mayeul', 'Déclaration de conformité', '<p>À me remettre ce soir. Je vérifie par sondage, demain à 9 heures.</p>', [['b8a', 'Une réserve datée est acceptée ; une déclaration fausse annule l’homologation du stade.'], ['b8b', 'Chaque réponse cite la ligne de configuration qui la prouve.']]),
};
X.docsOf = n => keys(X.DOCS).filter(k => X.DOCS[k].n.includes(n)).map(k => ({ id: k, ...X.DOCS[k] }));
X.phrases = n => X.docsOf(n).flatMap(d => (d.ph || []).map(p => ({ id: p[0], t: p[1], d: d.t })));
X.phrase = (n, id) => X.phrases(n).find(p => p.id === id);
K.PH = { arb: ['f1a'], adm: ['q1a'], reg: ['t1a'], fed: ['f1c'], park: ['q1b'], aff: ['q1c', 'k1b'] };
K.PW = { arb: 'Elle interdit toute connexion : il ne reste qu’une cloison possible.', adm: 'Le chemin de réparation est tombé avec le reste.', reg: 'Deux réseaux, les mêmes adresses.', fed: 'Des règles à eux, sans voir les nôtres.', park: 'Le trafic passe chez quelqu’un d’autre.', aff: 'Mêmes commutateurs, un seul flux utile : une séparation par réglage suffit.' };
X.LEX = [['Physical segmentation', 'Séparation par des câbles et des équipements différents'], ['In-band', 'Administrer par le réseau qu’on administre'], ['Out-of-band', 'Administrer par un réseau à part'], ['Air gap', 'Absence totale de liaison'], ['Logical segmentation', 'Séparation par réglage, sur le même matériel'], ['Virtual routing and forwarding (VRF)', 'Plusieurs tables de routage dans un même routeur'], ['Virtual domain', 'Plusieurs pare-feu dans un même boîtier'], ['Micro-segmentation', 'Un filtrage devant chaque machine'], ['Network overlay', 'Réseau posé sur un autre par encapsulation'], ['Underlay', 'Réseau qui porte l’overlay'], ['Distributed firewall', 'Pare-feu présent devant chaque machine, piloté d’un seul endroit'], ['Edge network', 'Bord du réseau, là où il rencontre les autres'], ['Ingress', 'Ce qui entre'], ['Egress', 'Ce qui sort'], ['Peering', 'Interconnexion directe entre deux réseaux'], ['Content distribution network (CDN)', 'Relais qui servent des copies près des utilisateurs'], ['Origin', 'Serveur d’où viennent les copies'], ['Software-defined networking (SDN)', 'Réseau commandé par un logiciel central'], ['SD-WAN', 'Liaisons entre sites, choisies et réglées par un contrôleur'], ['Network functions virtualization (NFV)', 'Pare-feu, routeur ou répartiteur en machine virtuelle'], ['Software-defined security', 'Règles de sécurité écrites et appliquées par du logiciel (programme 2027)'], ['Virtual private cloud (VPC)', 'Réseau privé et logique chez un fournisseur de cloud'], ['Pairing', 'Association de deux appareils Bluetooth'], ['Evil twin', 'Faux point d’accès portant un vrai nom'], ['Backhaul', 'Liaison qui ramène le trafic d’un site ou d’une antenne vers le cœur'], ['Toll fraud', 'Fraude aux appels, facturés à la victime'], ['Session border controller (SBC)', 'Passerelle qui garde la frontière de la téléphonie'], ['Conferencing', 'Réunion à distance'], ['Remote access', 'Accès à distance'], ['Split tunneling', 'Une partie du trafic évite le VPN'], ['Third-party connectivity', 'Liaisons avec des tiers'], ['Hardware support', 'Assistance du constructeur du matériel']];

// ===================================================================== 12. opérations
const pick = (o, v, m = 'Valeur inconnue.') => { need(o[v] !== undefined, m); return v; };
const only = (L, n) => need(L.n === n, 'Cette opération n’existe pas dans cette mission.');
const phOk = (L, v) => { need(v === '' || X.phrase(L.n, v), 'Phrase inconnue.'); return v; };
const flip = (list, v) => { const i = list.indexOf(v); if (i >= 0) list.splice(i, 1); else list.push(v); };
const OP = {
  read: (L, { id }) => { need(X.DOCS[id] && X.DOCS[id].n.includes(L.n), 'Document inconnu.'); L.rd[id] = 1; },
  bk: (L, { k, f, v }) => { need(Y.DEF[k] && f in Y.DEF[k], 'Réglage inconnu.'); const d = Y.DEF[k][f]; (L.bk[k] = L.bk[k] || clone(Y.DEF[k]))[f] = typeof d === 'number' ? +v : String(v); },
  // mission 1
  'cl.t': (L, { c, v }) => { only(L, 1); pick(K.C, c); L.cl.t[c] = pick(K.T, v); }, 'cl.p': (L, { c, v }) => { only(L, 1); pick(K.C, c); L.cl.p[c] = phOk(L, v); }, 'cl.x': (L, { k }) => { only(L, 1); pick(K.X, k); L.cl.x[k] = L.cl.x[k] ? 0 : 1; },
  'cl.run': (L, { e }) => { only(L, 1); pick(K.E, e); need(L.cl.t[K.E[e][0]], 'Choisis d’abord une cloison pour ce compartiment.'); L.cl.r[e] = K.sig(L); return K.play(L, e); },
  // mission 2
  'ms.ch': (L, { k }) => { only(L, 2); pick(M.J, k); need(L.ms.ch.includes(k) || L.ms.ch.length < 4, 'Quatre lignes au plus. Retires-en une.'); flip(L.ms.ch, k); }, 'ms.set': (L, { k, v }) => { only(L, 2); const o = { cause: M.CAUSE, cl: M.J, inn: M.J, src: M.SRC, lab: M.LAB, def: { refuser: 1, autoriser: 1 } }[k]; need(o, 'Champ inconnu.'); L.ms[k] = pick(o, v); },
  'ms.do': (L, { k }) => { only(L, 2); pick(M.DO, k); need(L.ms.ord.includes(k) || L.ms.ord.length < 3, 'Trois gestes au plus. Retires-en un.'); flip(L.ms.ord, k); }, 'ms.r': (L, { k }) => { only(L, 2); pick(M.R, k); L.ms.off[k] = L.ms.off[k] ? 0 : 1; }, 'ms.sc': (L, { k }) => { only(L, 2); pick(M.S, k); L.ms.sc[k] = L.ms.sc[k] ? 0 : 1; }, 'ms.run': L => { only(L, 2); L.ms.ran = M.sig(L.ms); },
  // mission 3
  'bo.set': (L, { k, v }) => { only(L, 3); if (k === 'q') L.bo.q = +pick(B.Q, v); else { need(B.O[k], 'Réglage inconnu.'); L.bo[k] = pick(B.O[k], v); } }, 'bo.ttl': (L, { k, v }) => { only(L, 3); pick(B.OBJ, k); L.bo.ttl[k] = pick(B.TTL, v); }, 'bo.ren': (L, { k, v }) => { only(L, 3); if (k === 'ph') L.bo.ren.ph = phOk(L, v); else { need(B.REN[k], 'Champ inconnu.'); L.bo.ren[k] = pick(B.REN[k], v); } }, 'bo.run': L => { only(L, 3); L.bo.ran = B.sig(L.bo); },
  // mission 4
  'ra.hear': (L, { p, b }) => { only(L, 4); pick(R.P, p); pick(R.B, b); const k = p + '/' + b; if (L.ra.h[k]) return; need(keys(L.ra.h).length < R.MAX, 'Batterie vide : quatorze écoutes. Recharge le récepteur pour recommencer le relevé.'); L.ra.h[k] = keys(L.ra.h).length + 1; }, 'ra.new': L => { only(L, 4); L.ra.h = {}; },
  'ra.c': (L, { id, k, v }) => { only(L, 4); pick(R.E, id); need(R.found(L).includes(id), 'Cet émetteur n’a pas encore été entendu.'); const c = L.ra.c[id] = L.ra.c[id] || {}; if (k === 'v') { c.v = pick(R.V, v); if (v === 'conf' || v === 'hors') delete c.a; } else if (k === 'p') { need(+v >= 0 && +v < 4, 'Ligne inconnue.'); c.p = +v; } else if (k === 'a') c.a = pick(R.A, v); else if (k === 'l') c.l = pick(R.P, v); else err('Champ inconnu.'); },
  // mission 5
  'cr.li': (L, { l, w }) => { only(L, 5); const c = L.cr; need(!c.end, 'Le match a commencé.'); pick(C.L, l); pick(C.CREW, w); need(c.li[l] == null, 'Déjà en place, ou en cours.'); need(!(c.crew[w] > c.t), `${C.CREW[w]} est occupé jusqu’à ${hm(c.crew[w])}.`); const end = c.t + C.L[l][2] + C.L[l][3]; c.li[l] = end; c.crew[w] = end; say(c, 'in', `${C.CREW[w]} s’occupe du lien « ${C.L[l][0]} » : prêt à ${hm(end)}.`); C.adv(c, C.L[l][2]); },
  'cr.vpn': (L, { l }) => { only(L, 5); const c = L.cr; need(!c.end, 'Le match a commencé.'); pick(C.L, l); need(C.ready(c, l), 'Ce lien n’est pas encore prêt.'); need(!c.vpn[l], 'Le tunnel est déjà monté.'); c.vpn[l] = 1; C.adv(c, 10); say(c, 'ok', `Tunnel monté sur « ${C.L[l][0]} ».`); },
  'cr.fl': (L, { f, l }) => { only(L, 5); const c = L.cr; need(!c.end, 'Le match a commencé.'); pick(C.F, f); pick(C.L, l); need(c.li[l] != null, 'Ce lien n’est pas installé.'); delete c.off[f]; c.fl[f] = l; c.test = f === 'urg' ? '' : c.test; C.adv(c, 2); say(c, 'in', `${C.F[f][0]} : confié au lien « ${C.L[l][0]} ».`); },
  'cr.off': (L, { f, p }) => { only(L, 5); const c = L.cr; need(!c.end, 'Le match a commencé.'); pick(C.F, f); need(p && X.phrase(5, p), 'Suspendre un service demande la phrase qui le permet.'); delete c.fl[f]; c.off[f] = p; C.adv(c, 2); say(c, 'wa', `${C.F[f][0]} : suspendu.`); },
  'cr.call': (L, { v }) => { only(L, 5); const c = L.cr; need(c.call === 'att', 'Personne n’attend au téléphone.'); need(['ouvre', 'mdp', 'refus'].includes(v), 'Réponse inconnue.'); c.call = v; C.adv(c, 3); if (v === 'refus') say(c, 'ok', 'Tu raccroches. L’inconnu ne rappelle pas.'); else say(c, 'ko', v === 'mdp' ? 'Il remercie. Dix minutes plus tard, le routeur a un nouvel administrateur.' : 'Il entre. La fibre reste coupée, et le routeur ne t’appartient plus.'); },
  'cr.back': L => { only(L, 5); const c = L.cr; need(!c.end, 'Le match a commencé.'); need(!c.cb, 'Déjà appelé.'); c.cb = c.t; C.adv(c, 5); say(c, 'ok', `Hermance, au numéro du contrat : « La fibre sera réparée vers 22 h 30. ${c.call ? 'Et non, personne de chez nous ne vous a appelé. ' : ''}» Un ticket est ouvert.`); },
  'cr.test': L => { only(L, 5); const c = L.cr; need(!c.end, 'Le match a commencé.'); C.adv(c, 3); const s = C.st(c, 'urg'); c.test = s[0] === 1 ? c.fl.urg : ''; say(c, s[0] === 1 ? 'ok' : 'ko', s[0] === 1 ? 'Essai d’appel vers les secours : la voix est nette dans les deux sens.' : `Essai d’appel vers les secours : échec. ${s[1]}.`); },
  'cr.tell': L => { only(L, 5); const c = L.cr; need(!c.end, 'Le match a commencé.'); need(!c.told, 'Mehdi est déjà prévenu.'); C.adv(c, 3); c.told = c.t; say(c, 'ok', 'Mehdi : « Compris. J’imprime les listes, au cas où. »'); },
  'cr.wait': (L, { n }) => { only(L, 5); need(!L.cr.end, 'Le match a commencé.'); C.adv(L.cr, Math.min(60, Math.max(5, +n || 5))); }, 'cr.end': L => { only(L, 5); need(!L.cr.end, 'Le match a déjà commencé.'); C.adv(L.cr, C.END - L.cr.t); }, 'cr.new': L => { only(L, 5); L.cr = C.fresh(); },
  // mission 6
  'vo.h': (L, { k, v }) => { only(L, 6); need((k === 'a' || k === 'b') && +v >= 0 && +v < 24, 'Heure inconnue.'); L.vo.f[k] = +v; }, 'vo.x': (L, { k }) => { only(L, 6); pick(V.EXT, k); L.vo.f.x[k] = L.vo.f.x[k] ? 0 : 1; }, 'vo.d': (L, { k }) => { only(L, 6); pick(V.D, k); L.vo.f.d[k] = L.vo.f.d[k] ? 0 : 1; }, 'vo.keep': L => { only(L, 6); L.vo.kept = JSON.stringify(L.vo.f); return V.judge(L.vo.f); },
  'vo.set': (L, { k, v }) => { only(L, 6); const o = { in: V.LOG, c1: V.LOG, c2: V.LOG, who: V.MT, why: V.WHY }[k]; need(o, 'Champ inconnu.'); L.vo[k] = pick(o, v); }, 'vo.st': (L, { k, v }) => { only(L, 6); pick(V.ST, k); L.vo.st[k] = pick(V.ST[k][1], v); }, 'vo.ms': (L, { k, v }) => { only(L, 6); pick(V.MS, k); L.vo.ms[k] = pick(V.MS[k][1], v); }, 'vo.r1': L => { only(L, 6); L.vo.r1 = JSON.stringify(L.vo.st); }, 'vo.r2': L => { only(L, 6); L.vo.r2 = JSON.stringify(L.vo.ms); },
  // mission 7
  'ac.set': (L, { w, k, v }) => { only(L, 7); pick(T.W, w); const a = L.ac.a[w] = L.ac.a[w] || {}; if (k === 'v') { a.v = pick(T.V, v); if (v === 'rien') { delete a.h; delete a.i; } } else if (k === 'h' || k === 'i') { need(a.v && a.v !== 'rien', 'Choisis d’abord un chemin.'); a[k] = pick(T[k.toUpperCase()], v); } else if (k === 'p') a.p = phOk(L, v); else err('Champ inconnu.'); }, 'ac.disk': (L, { v }) => { only(L, 7); L.ac.disk = pick(T.DISK, v); }, 'ac.dph': (L, { v }) => { only(L, 7); L.ac.dph = phOk(L, v); }, 'ac.run': L => { only(L, 7); need(keys(T.W).every(w => T.full(L.ac.a[w])), 'Il manque un chemin, des horaires ou une identité.'); L.ac.ran = T.sig(L); },
  // mission 8
  'zz.pour': (L, { s }) => { only(L, 8); need(Z.SRC.includes(s), 'Source inconnue.'); L.zz.pour[s] = L.zz.on.slice().sort().join(); L.zz.see = s; }, 'zz.src': (L, { s }) => { only(L, 8); need(Z.SRC.includes(s), 'Source inconnue.'); L.zz.tr = { s, l: [] }; }, 'zz.add': (L, { k }) => { only(L, 8); pick(Z.L, k); need(L.zz.tr.l.length < 4, 'Quatre lignes suffisent. Retires-en une.'); need(!L.zz.tr.l.includes(k), 'Cette ligne est déjà dans le trajet.'); L.zz.tr.l.push(k); }, 'zz.back': L => { only(L, 8); L.zz.tr.l.pop(); },
  'zz.try': L => { only(L, 8); const t = L.zz.tr; need(t.l.length, 'Aucune ligne dans ce trajet.'); const r = Z.trail(t.s, t.l); r.at.filter(g => Z.GOAL.includes(g)).forEach(g => { L.zz.ok[t.s + '>' + g] = t.l.slice(); }); return r; },
  'zz.con': (L, { k, v }) => { only(L, 8); pick(Z.L, k); if (!v) delete L.zz.con[k]; else L.zz.con[k] = pick(Z.D, v); }, 'zz.on': (L, { k }) => { only(L, 8); pick(Z.L, k); need(Z.L[k][3], 'Aucune correction n’est proposée pour cette ligne.'); flip(L.zz.on, k); }, 'zz.acc': (L, { k, v }) => { only(L, 8); if (k === 'l') L.zz.acc.l = pick(Z.L, v); else { need(Z.AO[k], 'Champ inconnu.'); L.zz.acc[k] = pick(Z.AO[k], v); } }, 'zz.q': (L, { id, k, v }) => { only(L, 8); pick(Z.Q, id); const q = L.zz.q[id] = L.zz.q[id] || {}; if (k === 'v') q.v = pick(Z.VAL, v); else if (k === 'l') q.l = pick(Z.L, v); else err('Champ inconnu.'); },
};
// relectures : ce que Karim, Marion ou Mayeul répondent à un dossier envoyé. Jamais avant l'envoi.
const line = (t, ok, y, n) => [t, !!ok, ok ? y : n];
X.REM = {
  1: L => keys(K.C).map(c => { const p = L.cl.p[c]; return line(K.C[c][0], K.PH[c].includes(p), K.PW[c], p ? 'Cette phrase est vraie, mais une autre cloison la respecterait aussi bien.' : 'Aucune phrase citée.'); }),
  3: L => { const n = L.bo.ren, p = L.bo; return [line('Ce à quoi on renonce', n.quoi === 'k4' && p.q !== 2160, 'Le plus cher, et le moins dû.', !n.quoi ? 'Rien n’est écrit.' : n.quoi === 'k4' ? 'Tu y renonces par écrit, mais tes réglages diffusent encore en 4K.' : { cdn: 'Sans relais, personne ne voit le match.', scrub: 'L’attaque remplirait le lien avant notre pare-feu.', peer: 'Relis Edwige : sans interconnexion, pas de reprise du signal.' }[n.quoi]), line('Le signataire', n.qui === 'emma', 'Elle signe pour la communication.', n.qui ? 'Relis Karim : avec qui se décide l’image ?' : 'Personne.'), line('La phrase', n.ph === 'h3b', 'Un souhait n’est pas une clause.', n.ph === 'h3a' ? 'Celle-ci fixe le minimum à tenir. Elle ne dit rien de la 4K.' : n.ph ? 'Elle ne parle pas de ce qui est dû aux partenaires.' : 'Aucune phrase citée.')]; },
  2: L => { const m = L.ms, ch = m.ch, bad = ch.filter(k => !M.CHAIN.includes(k)); return [
    line('La chaîne', ch.join() === M.CHAIN.join(), 'Quatre lignes, et chacune rend la suivante possible.', ch.length < 4 ? 'Il manque un maillon.' : bad.length ? bad.includes('e') ? 'Lire les politiques aide l’intrus, mais n’ouvre rien. Cherche ce qui a changé la décision.' : bad.includes('k') ? 'La lecture est la conséquence. Qu’est-ce qui l’a permise ?' : bad.includes('f') ? 'Un refus n’ouvre rien. Il prouve autre chose.' : 'Une de ces lignes appartient à une autre histoire.' : 'Les lignes y sont, dans le désordre.'),
    line('La cause', m.cause === 'droit', 'Le pare-feu a obéi à une étiquette fausse.', !m.cause ? 'Aucune cause.' : { regle: 'Un seul port, et c’est le bon : cette règle fait vendre les caisses.', pare: 'Le contrôleur note neuf envois, aucun échec.', vlan: 'Un voisinage n’aurait rien changé : le pare-feu est devant chaque machine.' }[m.cause]), line('Sa ligne', m.cl === 'g', 'On y lit le droit de trop, et son usage.', m.cl ? 'Cette ligne ne montre pas ce droit en train de servir.' : 'Aucune ligne citée.'),
    line('Quentin', ['a', 'f'].includes(m.inn), m.inn === 'f' ? 'Quatre heures après son changement, la base refusait encore la borne.' : 'Sa règle ne concerne que la supervision.', m.inn ? 'Cette ligne ne dit rien du changement de 8 h.' : 'Aucune ligne citée.'),
    line('Les gestes', m.ord.length === 3 && ['rev', 'iso', 'eti'].every(k => m.ord.includes(k)) && m.ord[2] === 'eti', 'L’intrus perd la main, la preuve reste, puis l’état redevient juste.', m.ord.includes('off') ? 'Débrancher efface la mémoire de la borne.' : m.ord.includes('arr') ? 'Sans contrôleur, les pare-feu gardent la dernière politique reçue : la mauvaise.' : m.ord.includes('ret') ? 'La politique d’hier est la même : c’est l’étiquette qui a changé.' : m.ord.length < 3 ? 'Il manque un geste.' : 'Si tu corriges l’étiquette d’abord, le jeton volé la rechange.')]; },
  4: L => keys(R.E).map(k => { const f = R.found(L).includes(k), [ok, m] = f ? R.say(L, k) : [0, 'Un émetteur manque au relevé.']; return [f ? `${R.E[k][0]}, ${R.B[R.E[k][1]][0]}` : 'Un émetteur non entendu', !!ok, m]; }),
  6: L => { const v = L.vo, j = v.kept ? V.judge(JSON.parse(v.kept)) : null; return [
    line('La liste des appels', j && j.ok, `${V.BAD.length} appels, ${eur(V.SUM, 2)}. Pas un de trop.`, !j ? 'Aucun filtre gardé.' : j.bad < V.BAD.length ? 'L’opérateur en trouve d’autres du même genre, hors de ta liste.' : 'La liste contient des appels légitimes : l’opérateur la refuse en entier.'), line('L’entrée', v.in === 'b', 'Le premier enregistrement réussi.', !v.in ? 'Aucune ligne citée.' : v.in === 'a' ? 'Des essais refusés : il frappe, il n’est pas entré.' : v.in === 'c' ? 'C’est le second poste. Il était déjà dans la place.' : 'Cette ligne est normale, ou c’est un réglage.'),
    line('Les deux réglages', [v.c1, v.c2].sort().join() === 'f,g', 'Une porte ouverte à tous, et une clé écrite dessus.', !v.c1 || !v.c2 ? 'Il en faut deux.' : 'L’un des deux n’a pas servi à l’intrus.'), line('La réunion', v.who === 'c', 'Un nom n’est pas une identité.', v.who ? 'Cette personne a prouvé qui elle est.' : 'Personne n’est désigné.'), line('Le motif', v.why === 'deux', 'Deux entrées, un seul Gérard.', !v.why ? 'Aucun motif.' : 'Ce motif accuserait aussi quelqu’un d’honnête.')]; },
  7: L => keys(T.W).map(w => { const p = (L.ac.a[w] || {}).p; return line(T.W[w][0], p === T.OK[w], TWHY[T.OK[w]], p ? 'Cette phrase est vraie, mais elle ne dicte pas le chemin choisi.' : 'Aucune phrase citée.'); }).concat([line('Le disque', L.ac.disk === 'gar', 'Il ne quitte pas les murs.', !L.ac.disk ? 'Rien n’est décidé.' : L.ac.disk === 'eff' ? 'Relis Quentin : ce disque ne répond plus.' : 'Relis Nora : il pourrait encore être lu, avec les bons outils.'), line('Sa phrase', L.ac.dph === 'n1', 'La politique, signée.', L.ac.dph ? 'Cette phrase aide, mais n’oblige à rien.' : 'Aucune phrase citée.')]),
  8: L => { const z = L.zz, a = z.acc, t = Z.truth(L), bad = keys(Z.L).filter(k => !Z.conOk(L, k)).length, o = [line('Les défauts', !bad, 'Neuf défauts nommés, sept lignes saines laissées tranquilles.', `${bad} ligne${bad > 1 ? 's' : ''} sur seize : défaut oublié, mal nommé, ou ligne saine accusée.`), line('Le risque gardé', a.l === 'lu1', 'Six heures de travail et une nacelle absente : il attendra.', !a.l ? 'Aucune ligne citée.' : z.on.includes(a.l) ? 'Ton plan corrige déjà cette ligne.' : 'Cette ligne est saine, ou ton plan peut encore la corriger ce soir.'), line('Le signataire', a.who === 'ans', 'Il répond de l’éclairage.', a.who ? 'Relis Karim : qui répond de l’équipement ?' : 'Personne ne signe.'), line('La compensation', a.comp === 'man', 'La porte est éteinte pendant le match.', !a.comp ? 'Aucune.' : { son: 'Une ronde ne voit pas une radio.', nom: 'Un nom changé reste une porte ouverte.', aut: 'On saurait. On n’empêcherait rien.' }[a.comp]), line('La date', a.rev === 'j9', 'Le jour où la nacelle revient.', a.rev ? 'Mayeul accepte une réserve datée. Ce n’est pas une date, ou pas la bonne.' : 'Aucune.')];
    keys(Z.Q).forEach((id, i) => { const q = z.q[id] || {}; o.push(line(`Réponse ${i + 1}`, q.v === t[id], 'Exact, avec le plan de ce soir.', !q.v ? 'Pas de réponse.' : q.v === 'oui' ? 'Mayeul vérifiera demain à 9 h. Ce sera faux.' : q.v === 'part' ? 'Quelle date, et acceptée par qui ? Le dossier ne le dit pas.' : 'Le dossier dit mieux que cela.'), line(`Preuve ${i + 1}`, q.l === Z.Q[id][1], 'La ligne répond à la question.', q.l ? 'Cette ligne parle d’autre chose.' : 'Aucune ligne citée.')); }); return o; },
};
X.chkSig = L => JSON.stringify(L.n === 1 ? L.cl.p : L.n === 3 ? [L.bo.ren, L.bo.q] : L.n === 2 ? [L.ms.ch, L.ms.cause, L.ms.cl, L.ms.inn, L.ms.ord] : L.n === 4 ? [R.sig(L), keys(L.ra.h).sort()] : L.n === 6 ? [L.vo.kept, L.vo.in, L.vo.c1, L.vo.c2, L.vo.who, L.vo.why] : L.n === 7 ? [T.sig(L), keys(T.W).map(w => (L.ac.a[w] || {}).p)] : L.n === 8 ? Z.sig(L) : '');
OP.chk = L => { need(X.REM[L.n], 'Rien à envoyer ici.'); L.chk = X.chkSig(L); return X.REM[L.n](L); };
X.OPS = keys(OP);
X.act = (L, op, a) => { const f = OP[op]; if (!f) err('Opération inconnue : ' + op); return f(L, a || {}); };

// ===================================================================== 13. départs, sauvegarde
const DAY = { 1: '2027-06-07', 2: '2027-06-10', 3: '2027-06-14', 4: '2027-06-16', 5: '2027-06-17', 6: '2027-06-21', 7: '2027-06-23', 8: '2027-06-25' };
X.createLab = spec => {
  const n = spec.n, L = { v: 1, n, day: DAY[n], rd: {}, bk: {}, chk: '', ui: { route: 'home' } };
  if (n === 1) L.cl = { t: {}, p: {}, x: {}, r: {} }; if (n === 2) L.ms = M.fresh(); if (n === 3) L.bo = B.fresh(); if (n === 4) L.ra = { h: {}, c: {} }; if (n === 5) L.cr = C.fresh(); if (n === 6) L.vo = V.fresh(); if (n === 7) L.ac = { a: {}, disk: '', dph: '', ran: '' }; if (n === 8) L.zz = Z.fresh();
  return L;
};
X.snapshot = L => JSON.stringify(L);
X.restore = (spec, snap) => { const L = typeof snap === 'string' ? JSON.parse(snap) : clone(snap); if (!L || L.v !== 1 || !L.ui) throw new Error('Sauvegarde illisible'); return L; };
X.api = { act: X.act, X };
})(typeof window !== 'undefined' ? window : globalThis);
