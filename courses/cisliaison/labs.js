/* Uptime · Segmenter, relier et communiquer sans fuite (certification CISSP) — les 8 missions (window.LABS), toutes dans la console.
   X.SOL[n](L) applique une solution par les mêmes opérations que l'écran. Chaque objectif relit l'état : rejeu à jour, preuve citée,
   dossier envoyé dans sa version finale. Plusieurs solutions valables sont acceptées ; une saisie incomplète échoue.
   Formes : plan à équiper, enquête, décision sous contrainte, audit, cellule de crise, enquête, politique à construire, dossier complet. */
(function (G) {
'use strict';
const X = G.LIA, { K, M, B, R, C, V, T, Z } = X, act = X.act, keys = Object.keys;
const read = L => X.docsOf(L.n).forEach(d => act(L, 'read', { id: d.id }));
const sets = (L, op, o, base = {}) => keys(o).forEach(k => act(L, op, { ...base, k, v: o[k] }));

// ===================================================================== solutions
X.SOL = {
  1: L => { read(L); Object.entries({ arb: ['air', 'f1a'], adm: ['oob', 'q1a'], reg: ['vrf', 't1a'], fed: ['vdom', 'f1c'], park: ['vpn', 'q1b'], aff: ['vlan', 'q1c'] }).forEach(([c, [t, p]]) => { act(L, 'cl.t', { c, v: t }); act(L, 'cl.p', { c, v: p }); }); ['img', 'ven', 'sup', 'lic'].forEach(k => act(L, 'cl.x', { k })); keys(K.E).forEach(e => act(L, 'cl.run', { e })); act(L, 'chk'); },
  2: L => { read(L); M.CHAIN.forEach(k => act(L, 'ms.ch', { k })); sets(L, 'ms.set', { cause: 'droit', cl: 'g', inn: 'f', src: 'aff', lab: 'deux' }); ['iso', 'rev', 'eti'].forEach(k => act(L, 'ms.do', { k })); act(L, 'chk'); ['r4', 'r6', 'r8'].forEach(k => act(L, 'ms.r', { k })); ['rp', 'we'].forEach(k => act(L, 'ms.sc', { k })); act(L, 'ms.run'); },
  3: L => { read(L); sets(L, 'bo.set', { q: 1080, cdn: 'oui', orig: 'cdn', out: 'liste', inn: 'anti', peer: 'filt', scrub: 'oui' }); sets(L, 'bo.ttl', { vid: 'j1', img: 'j1', prix: 's10', moi: 'non' }); sets(L, 'bo.ren', { quoi: 'k4', qui: 'emma', ph: 'h3b' }); act(L, 'chk'); act(L, 'bo.run'); },
  4: L => { read(L); keys(R.E).forEach(k => act(L, 'ra.hear', { p: R.best(k), b: R.E[k][1] })); keys(R.E).forEach(id => { const e = R.E[id]; sets(L, 'ra.c', { v: e[4], p: e[6][0], l: R.best(id) }, { id }); if (e[5]) act(L, 'ra.c', { id, k: 'a', v: e[5] }); }); act(L, 'chk'); },
  5: L => {
    read(L); act(L, 'cr.new'); act(L, 'cr.li', { l: 'g4', w: 'quentin' }); act(L, 'cr.li', { l: 'leo', w: 'sofiane' }); act(L, 'cr.fl', { f: 'urg', l: 'g4' }); act(L, 'cr.test'); act(L, 'cr.back'); act(L, 'cr.tell'); 
    [['cam', 'c1'], ['sau', 'c2'], ['pub', 'c3'], ['ecr', 'c4']].forEach(([f, p]) => act(L, 'cr.off', { f, p })); act(L, 'cr.call', { v: 'refus' }); while (!C.ready(L.cr, 'leo')) act(L, 'cr.wait', { n: 10 }); act(L, 'cr.vpn', { l: 'leo' }); ['bil', 'pay', 'res'].forEach(f => act(L, 'cr.fl', { f, l: 'leo' })); act(L, 'cr.end');
  },
  6: L => { read(L); act(L, 'vo.h', { k: 'a', v: 22 }); act(L, 'vo.h', { k: 'b', v: 6 }); act(L, 'vo.d', { k: 'sp' }); act(L, 'vo.keep'); sets(L, 'vo.set', { in: 'b', c1: 'f', c2: 'g', who: 'c', why: 'deux' }); act(L, 'chk'); sets(L, 'vo.st', { ext: 'vpn', pw: 'lon', dst: 'lst', nuit: 'plaf', sec: 'deux' }); act(L, 'vo.r1'); sets(L, 'vo.ms', { lien: 'uni', ent: 'nom', att: 'inv', enr: 'org', par: 'ani', bout: 'non' }); act(L, 'vo.r2'); },
  7: L => { read(L); Object.entries({ the: ['app', 'dem'], ope: ['pro', 'perm'], bai: ['acc', 'dem'], que: ['bas', 'perm'], mar: ['vpn', 'jour'], tvh: ['rien'] }).forEach(([w, [v, h]]) => { act(L, 'ac.set', { w, k: 'v', v }); if (h) { act(L, 'ac.set', { w, k: 'h', v: h }); act(L, 'ac.set', { w, k: 'i', v: 'nom' }); } act(L, 'ac.set', { w, k: 'p', v: T.OK[w] }); }); act(L, 'ac.disk', { v: 'gar' }); act(L, 'ac.dph', { v: 'n1' }); act(L, 'ac.run'); act(L, 'chk'); },
  8: L => {
    read(L); [['net', ['vp1']], ['net', ['ct1', 'ct2']], ['reg', ['re1']], ['rad', ['lu1', 'lu2']], ['the', ['th1']]].forEach(([s, l]) => { act(L, 'zz.src', { s }); l.forEach(k => act(L, 'zz.add', { k })); act(L, 'zz.try'); }); keys(Z.L).filter(k => Z.L[k][2]).forEach(k => act(L, 'zz.con', { k, v: Z.L[k][2] }));
    ['vp1', 'vp2', 'cd1', 'ct1', 're1', 'lu2', 'th1', 'sa1'].forEach(k => act(L, 'zz.on', { k })); Z.SRC.forEach(s => act(L, 'zz.pour', { s })); sets(L, 'zz.acc', { l: 'lu1', who: 'ans', comp: 'man', rev: 'j9' }); const t = Z.truth(L); keys(Z.Q).forEach(id => sets(L, 'zz.q', { v: t[id], l: Z.Q[id][1] }, { id })); act(L, 'chk');
  },
};

// ===================================================================== vérifications partagées
const sent = L => !!L.chk && L.chk === X.chkSig(L); // dossier envoyé dans sa version finale
const held = (L, e) => { const c = K.E[e][0]; return L.cl.r[e] === K.sig(L) && !!K.play(L, e)[0] && sent(L) && K.PH[c].includes(L.cl.p[c]); };
const six = L => keys(K.E).every(e => L.cl.r[e] === K.sig(L) && !!K.play(L, e)[0]);
const ms = L => L.ms.ran && L.ms.ran === M.sig(L.ms) ? M.eval(L.ms) : null, ok = a => a.every(x => x[1]);
const bo = L => L.bo.ran && L.bo.ran === B.sig(L.bo) ? B.eval(L.bo) : null, at = (e, l) => !!e && l.every(i => e[i][2]);
const ra = (L, l) => sent(L) && l.every(k => R.found(L).includes(k) && R.right(L, k));
const cr = L => L.cr.end ? C.eval(L.cr) : null;
const v1 = L => L.vo.r1 && L.vo.r1 === JSON.stringify(L.vo.st) ? V.stEval(L.vo.st) : null, v2 = L => L.vo.r2 && L.vo.r2 === JSON.stringify(L.vo.ms) ? V.msEval(L.vo.ms) : null;
const ac = (L, l) => !!L.ac.ran && L.ac.ran === T.sig(L) && T.eval(L.ac.a).filter(r => !l || l.includes(r[0])).every(r => r[2]);
const dry = L => { const on = L.zz.on.slice().sort().join(); return L.zz.on.length > 0 && Z.SRC.every(s => L.zz.pour[s] === on) && !Z.leaks(L.zz.on).length; };
const mk = (n, o) => ({ id: 'cisliaison-' + n, n, routers: {}, consoles: ['lia'], firstWindow: 'c:lia', ...o,
  // la solution repart de l'état initial de la mission : elle s'applique même par-dessus un travail commencé
  solve: L => { const ui = L.ui; keys(L).forEach(k => delete L[k]); Object.assign(L, X.createLab({ n }), { ui }); X.SOL[n](L); } });

G.LABS = [
mk(1, { title: 'Six cloisons, une enveloppe', level: 'Fondation', mins: 30,
  brief: '<p>Lundi 7 juin 2027. La <b>Coupe des Rivages</b> se joue au stade le samedi 26. Six groupes demandent « leur réseau ». Karim a 14 000 € et 11 jours de travail.</p><ul><li>Dans « Cloisons », choisis ce qui sépare chaque compartiment du réseau d’Aurora, et la phrase qui l’impose. Envoie les raisons à Karim.</li><li>Dans « Passages », n’autorise que les flux nécessaires.</li><li>Dans « Épreuves », verse le colorant : chaque incident est rejoué sur ton plan.</li></ul><p>Sept techniques, dont aucune n’est « la meilleure ». Demande-toi ce que les deux côtés partagent encore.</p>',
  objectives: [
    { t: 'Homologation et administration : les épreuves tiennent sur le plan final, et la bonne phrase est envoyée à Karim', c: L => held(L, 'insp') && held(L, 'boucle') },
    { t: 'Régie et Fédération : même exigence', c: L => held(L, 'adr') && held(L, 'regl') },
    { t: 'Parking et écrans : même exigence', c: L => held(L, 'ecoute') && held(L, 'ecran') },
    { t: 'Les quatre besoins sont servis par ce même plan, épreuves comprises', c: L => six(L) && keys(K.N).every(k => K.N[k][1](L.cl.x, L.cl)) },
    { t: 'Le plan qui tient ne contient aucun passage de trop, et reste dans 14 000 € et 11 jours', c: L => six(L) && !keys(K.V).some(k => L.cl.x[k]) && !K.over(L) && keys(K.N).every(k => K.N[k][1](L.cl.x, L.cl)) },
  ],
  hints: [
    'Lis les documents avant de choisir. Chaque demandeur donne une contrainte qu’une seule famille de cloisons respecte.',
    'Cherche le mot qui décide : « aucune connexion », « injoignables », « déjà adressés », « nous-mêmes », « que nous n’administrons pas ».',
    'Trois achats seulement : un réseau à part pour réparer, un pare-feu virtuel pour qui veut ses propres règles, un tunnel chez l’exploitant. Le reste se règle avec l’existant. Pour les passages, les écrans ne lisent rien : on leur envoie tout.',
    'Homologation : aucune liaison. Administration : réseau séparé. Régie : VRF. Fédération : domaine virtuel. Parking : tunnel. Écrans : VLAN filtré (un VRF tient aussi). Passages : images, ventes, surveillance, licences.' ],
  solutionSteps: ['« Cloisons » : homologation, aucune liaison (« aucune connexion, directe ou indirecte ») ; administration, réseau séparé (« injoignables quarante minutes »)', 'Régie : VRF (« adressés en 10.10.20.0/24 ») ; Fédération : domaine virtuel (« nous écrivons nous-mêmes les règles »)', 'Parking : tunnel chiffré (« commutateurs de l’exploitant ») ; écrans : VLAN filtré (« partagent des commutateurs »). « Envoyer les raisons à Karim »', '« Passages » : images, ventes, surveillance et licences ; rien d’autre', '« Épreuves » : « Tout verser »', 'Pourquoi : 11 700 € et 10 jours. Un VRF pour les écrans tiendrait aussi, en 11 jours. Six fois la cloison la plus forte coûterait plus cher et empêcherait de travailler : des écrans sans liaison sont noirs, une Fédération sans liaison ne contrôle plus les licences'] }),

mk(2, { title: 'La borne qui se disait caisse', level: 'Intermédiaire', mins: 35,
  brief: '<p>Jeudi 10 juin. Pendant la répétition, une <b>borne d’affichage</b> du salon VIP a lu la base des caisses. Chaque machine a pourtant son propre pare-feu.</p><ul><li>Dans « Journal », coche les <b>quatre lignes</b> de la chaîne, dans l’ordre. Donne la cause, sa ligne, et la ligne qui met Quentin hors de cause.</li><li>Choisis trois gestes, dans l’ordre, puis envoie le dossier à Karim.</li><li>Dans « Politique », reconstruis : règles, jeton, changement d’étiquette. Puis « Rejeu ».</li></ul><p>L’intrus reviendra avec une copie du nouveau jeton, s’il a été laissé sur la borne.</p>',
  objectives: [
    { t: 'Les quatre lignes de la chaîne sont dans l’ordre, et chacune rend la suivante possible', c: L => sent(L) && L.ms.ch.join() === M.CHAIN.join() },
    { t: 'La cause est nommée, avec la ligne qui la montre, et Quentin est mis hors de cause par une autre', c: L => sent(L) && L.ms.cause === 'droit' && L.ms.cl === 'g' && ['a', 'f'].includes(L.ms.inn) },
    { t: 'Les trois premiers gestes retirent la main à l’intrus et gardent la preuve, avant de réparer', c: L => sent(L) && X.REM[2](L)[4][1] },
    { t: 'Rejeu à jour : les cinq attaques échouent', c: L => { const e = ms(L); return !!e && ok(e.atk); } },
    { t: 'Les sept besoins sont servis par cette même politique', c: L => { const e = ms(L); return !!e && ok(e.atk) && ok(e.need); } },
    { t: 'Rien de superflu ne reste : trois règles retirées, un jeton réduit à deux droits, une étiquette validée à deux', c: L => { const m = L.ms, e = ms(L); return !!e && ok(e.need) && keys(M.R).filter(k => m.off[k]).sort().join() === 'r4,r6,r8' && keys(M.S).filter(k => m.sc[k]).sort().join() === 'rm,wc' && m.lab === 'deux' && m.def === 'refuser'; } },
  ],
  hints: [
    'Pars de la fin : à 12:03, la règle r3 autorise la borne. Or r3 parle des caisses. Qu’est-ce qui a changé entre 11:56 et 12:03 ?',
    'Une ligne qui renseigne l’intrus n’est pas une ligne qui lui ouvre la porte. Et un refus peut innocenter quelqu’un.',
    'Tant que le jeton vit, l’intrus peut défaire ta réparation. Pour la politique, demande-toi depuis quelle machine le jeton doit servir, et si chaque règle a encore un demandeur.',
    'Chaîne : 11:49, 11:58 (étiquette), 11:58 (contrôleur), 12:03. Cause : un jeton pouvait réécrire les étiquettes. Quentin : 11:56. Gestes : révoquer et isoler, puis l’étiquette. Retire r4, r6, r8 ; jeton : lire les machines, écrire le contenu, depuis srv-aff ; validation à deux.' ],
  solutionSteps: ['« Journal » : 11:49 (lecture du jeton), 11:58 (étiquette « caisse »), 11:58 (politique poussée), 12:03 (autorisé par r3)', 'Cause : « Un jeton d’affichage pouvait réécrire les étiquettes », ligne 11:58 de l’étiquette ; Quentin : le refus de 11:56', 'Gestes : isoler la borne, révoquer le jeton, puis rendre l’étiquette. « Envoyer à Karim »', '« Politique » : retire r4, r6 et r8 ; jeton limité à « Lire la liste des machines » et « Écrire le contenu affiché », depuis srv-aff ; validation par une seconde personne', '« Rejeu » : « Rejouer »', 'Pourquoi : dans une politique par étiquettes, changer une étiquette, c’est écrire une règle. Geler tout changement jusqu’à la fin de la coupe aurait bloqué l’intrus, et aussi le remplacement d’une caisse en plein match'] }),

mk(3, { title: 'Quarante mille écrans à 21 heures', level: 'Intermédiaire', mins: 30,
  brief: '<p>Lundi 14 juin. Samedi 26, quarante mille personnes suivront le match en ligne et achèteront des billets. La billetterie tient sur <b>deux serveurs</b>. Karim a 16 000 €.</p><ul><li>Dans « Réglages du bord », décide ce qui entre, ce qui sort, et ce que les relais gardent.</li><li>Dans « Facture », regarde le prix. Tout ne tiendra pas : écris à quoi on renonce, avec qui, et grâce à quelle phrase.</li><li>Dans « La soirée », rejoue dix moments, de 19 h à 22 h.</li></ul><p>Attention : une copie gardée au mauvais endroit peut être pire qu’une panne.</p>',
  objectives: [
    { t: 'Ventes, pages personnelles, porte d’entrée et fausses adresses : les quatre premiers moments se passent bien', c: L => at(bo(L), [0, 1, 2, 3]) },
    { t: 'L’attaque par volume est absorbée, et quarante mille personnes voient le match', c: L => at(bo(L), [4, 5]) },
    { t: 'Rien ne sort sans raison, aucune fausse route n’est crue, et le diffuseur reçoit le signal', c: L => at(bo(L), [6, 7, 8, 9]) },
    { t: 'La soirée entière tient dans 16 000 €', c: L => at(bo(L), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) && B.cost(L.bo).eur <= B.EUR },
    { t: 'Le renoncement est écrit : quoi, avec qui, et la phrase qui le permet', c: L => sent(L) && L.bo.ren.quoi === 'k4' && L.bo.q !== 2160 && L.bo.ren.qui === 'emma' && L.bo.ren.ph === 'h3b' },
  ],
  hints: [
    'Pour chaque contenu, demande : est-ce la même chose pour tout le monde, et pendant combien de temps ?',
    'Un relais ne protège que si l’on ne peut pas passer à côté. Et la sortie mérite autant d’attention que l’entrée.',
    'Le volume livré fait presque toute la facture : compare les trois qualités d’image. Vérifie aussi la date de livraison de ce que tu commandes.',
    '1080p, relais, billetterie réservée aux relais, sortie sur liste, adresses internes refusées à l’entrée, interconnexion filtrée, filtrage chez l’opérateur, lien gardé à 1 Gbit/s. Vidéo et affiches : un jour ; places : 10 secondes ; « Mes billets » : jamais. Renoncer à la 4K, avec Emma.' ],
  solutionSteps: ['« Réglages du bord » : 1080p ; relais « Nappe » ; billetterie réservée aux relais ; interconnexion limitée aux réseaux du contrat', 'Ce que les relais gardent : vidéo et affiches un jour, places restantes 10 secondes, « Mes billets » jamais', 'Sortie sur liste ; adresses internes refusées à l’entrée ; filtrage chez l’opérateur ; lien inchangé', '« Facture » : 15 750 € ; renoncer à la 4K, avec Emma Fontaine, « La 4K est un souhait des partenaires, pas une clause ». Envoyer', '« La soirée » : « Rejouer la soirée »', 'Pourquoi : la 4K triplerait le volume livré, donc la facture. Fermer toute sortie aurait arrêté la fuite de 21 h 20, et les paiements avec elle. Le lien à 10 Gbit/s arriverait en août'] }),

mk(4, { title: 'Ce qui émet dans le stade vide', level: 'Intermédiaire', mins: 35,
  brief: '<p>Mercredi 16 juin. Marion demande un <b>audit radio</b> avant la coupe. Le stade est vide ; l’air ne l’est pas.</p><ul><li>Dans « Relevé », place-toi, choisis une bande, écoute. La batterie tient <b>quatorze écoutes</b> pour vingt-quatre possibles.</li><li>Dans « Rapport », donne pour chaque émetteur un verdict, la ligne de la fiche qui le prouve, le lieu où il est le plus fort, et l’action s’il en faut une.</li><li>Envoie le rapport à Marion.</li></ul><p>Tout ce qui est mal réglé n’est pas malveillant. Tout ce qui est inconnu n’est pas à nous.</p>',
  objectives: [
    { t: 'Les dix émetteurs sont entendus, sans dépasser la batterie', c: L => R.found(L).length === keys(R.E).length },
    { t: 'Le faux réseau est démasqué, localisé et prouvé, avec une action permise', c: L => ra(L, ['jum']) },
    { t: 'Wi-Fi : les deux défauts d’Aurora ont leur preuve, leur lieu et leur correction', c: L => ra(L, ['ben', 'imp']) },
    { t: 'Bluetooth : même exigence', c: L => ra(L, ['cei', 'cas']) },
    { t: 'Zigbee : le défaut est corrigé, et le réseau du voisin est noté sans qu’on y touche', c: L => ra(L, ['lum', 'gym']) },
    { t: 'Les trois émetteurs conformes sont reconnus, preuve à l’appui, dans le même rapport', c: L => ra(L, ['inv', 'tv', 'fro']) },
  ],
  hints: [
    'Où se trouvent les gens et les appareils ? Une ceinture cardiaque s’écoute à l’infirmerie, un casque sur la pelouse.',
    'Un même nom de réseau peut apparaître deux fois. Compare les adresses radio, le chiffrement et le niveau reçu, puis rapproche-toi du plus fort.',
    'Bonnes écoutes : tribune en 5 GHz et en Zigbee, parking en 2,4 GHz et en Zigbee, salon en 2,4 GHz, infirmerie en Bluetooth et en Zigbee, pelouse en Bluetooth, régie en 5 GHz.',
    'Malveillant : Aurora-Invites en 2,4 GHz, au parking (prévenir Mehdi). À corriger : Benevoles, l’imprimante, la ceinture, le casque, les luminaires. Hors périmètre : Arrosage-Gymnase. Conformes : Aurora-Invites en 5 GHz, REGIE-HORIZON, Froid-Infirmerie.' ],
  solutionSteps: ['« Relevé » : tribune (5 GHz, Zigbee), parking (2,4 GHz, Zigbee), salon (2,4 GHz), infirmerie (Bluetooth, Zigbee), pelouse (Bluetooth), régie (5 GHz)', '« Rapport » : Aurora-Invites en 2,4 GHz, malveillant, parking, adresse absente de l’inventaire, prévenir Mehdi', 'Benevoles : un accès par personne, sans lien avec les bureaux ; imprimante : couper sa radio', 'Ceinture : comparaison de chiffres ; casque : associer à l’abri, couper la visibilité ; luminaires : un code par appareil, entrée fermée', 'Arrosage-Gymnase : hors périmètre. Les trois autres : conformes. « Envoyer à Marion »', 'Pourquoi : brouiller ou déconnecter les clients gênerait aussi les secours, et ce serait illégal. Le faux réseau porte le même nom que le vrai : seuls l’adresse radio, le chiffrement et la page d’accueil les distinguent'] }),

mk(5, { title: 'La pelleteuse de la rue des Tribunes', level: 'Avancé', mins: 35,
  brief: '<p>Jeudi 17 juin, 17 h 40. Une pelleteuse a coupé <b>la fibre du stade</b>. Les portes ouvrent à 18 h 30, le match amical commence à 20 h.</p><ul><li>Installe des liens de secours : Quentin et Sofiane ne font qu’une chose à la fois.</li><li>Confie chaque service à un lien, ou suspends-le avec la phrase qui le permet.</li><li>Chaque geste prend du temps. Des nouvelles arrivent toutes seules.</li><li>Va à 20:00, puis lis « Coup d’envoi ». Tu peux recommencer la soirée.</li></ul><p>Tout ne passera pas. Ce n’est pas un échec : c’est la décision à prendre.</p>',
  objectives: [
    { t: 'Le téléphone d’urgence marche à l’ouverture des portes, et l’essai a été fait sur le lien employé à 20 h', c: L => !!cr(L) && !!L.cr.urg && L.cr.urg <= C.GATE && !!L.cr.test && L.cr.test === L.cr.fl.urg },
    { t: 'À 20 h, les quatre services indispensables tiennent, malgré la foule', c: L => { const e = cr(L); return !!e && ok(e.ess); } },
    { t: 'Aucun service en marche ne passe en clair sur le réseau d’un tiers', c: L => { const e = cr(L); return !!e && !e.clear.length && e.ess[3][1]; } },
    { t: 'Les quatre autres services sont servis, ou suspendus avec la phrase qui le permet', c: L => { const e = cr(L); return !!e && ok(e.off); } },
    { t: 'Le faux support est refusé, et le véritable opérateur rappelé au numéro du contrat', c: L => !!cr(L) && L.cr.call === 'refus' && !!L.cr.cb },
    { t: 'Mehdi est prévenu avant 19 h, et les billets se contrôlent quand même à 20 h', c: L => { const e = cr(L); return !!e && !!L.cr.told && L.cr.told <= 1140 && e.ess[1][1]; } },
  ],
  hints: [
    'Commence par ce qui ouvre les portes. Puis lance tout de suite ce qui met longtemps à être prêt.',
    'À 19 h 15, le public arrive avec ses téléphones. Compte ce qu’il restera sur la 4G, et ce que chaque service supporte comme délai.',
    'Un lien prêté ou loué traverse le réseau d’un autre : la Fédération a une exigence là-dessus. Pour suspendre, relis Karim : il a une phrase par service.',
    'Quentin : 4G. Sofiane : satellite en orbite basse. Téléphone sur la 4G, puis essai. Suspends caméras, sauvegarde, Wi-Fi et écrans. Refuse le support, rappelle l’opérateur, préviens Mehdi. Dès que le satellite est prêt : tunnel, puis billets, paiements et résultats.' ],
  solutionSteps: ['17:40 : Quentin installe la 4G, Sofiane l’antenne en orbite basse', 'Dès que la 4G répond : téléphone d’urgence sur la 4G, puis essai d’appel', 'Rappeler l’opérateur au numéro du contrat, prévenir Mehdi, refuser le « support »', 'Suspendre caméras, sauvegarde, Wi-Fi du public et écrans, chacun avec la phrase de Karim', 'Satellite prêt : monter le tunnel, puis y confier billets, paiements et résultats. Aller à 20:00', 'Pourquoi : à 19:15 il ne reste que 2 Mbit/s sur la 4G. Le géostationnaire est trop lent pour la voix et les billets, et la 5G privée ne mène nulle part sans lien vers l’extérieur. Le faisceau vers l’Académie convient aussi : il est prêt vers 19 h 20'] }),

mk(6, { title: 'Une nuit très bavarde', level: 'Avancé', mins: 35,
  brief: '<p>Lundi 21 juin. Deux ennuis le même jour : une <b>facture de téléphone</b> qui a explosé pendant la nuit, et un chiffre confidentiel dans la presse, annoncé en <b>réunion</b> le 18.</p><ul><li>Dans « Journal des appels », construis le filtre qui isole toute la fraude, et elle seule.</li><li>Dans « Enquête », trouve l’entrée de l’intrus, les deux réglages en cause, et la personne de trop en réunion.</li><li>Dans « Téléphonie » et « Réunions », ferme sans rendre muet, puis rejoue.</li></ul><p>L’opérateur refuse une liste qui contient un seul appel légitime.</p>',
  objectives: [
    { t: 'La liste envoyée contient tous les appels frauduleux, et aucun autre', c: L => sent(L) && !!L.vo.kept && V.judge(JSON.parse(L.vo.kept)).ok },
    { t: 'L’entrée de l’intrus et les deux réglages qui l’ont permise sont cités', c: L => sent(L) && L.vo.in === 'b' && [L.vo.c1, L.vo.c2].sort().join() === 'f,g' },
    { t: 'Réunion : la personne de trop est désignée, avec un motif qui n’accuse qu’elle', c: L => sent(L) && L.vo.who === 'c' && L.vo.why === 'deux' },
    { t: 'Téléphonie, rejeu à jour : les trois menaces échouent', c: L => { const e = v1(L); return !!e && ok(e.slice(0, 3)); } },
    { t: 'Réunions, rejeu à jour : les quatre menaces échouent', c: L => { const e = v2(L); return !!e && ok(e.slice(0, 4)); } },
    { t: 'Avec ces mêmes réglages, tous ceux qui doivent téléphoner ou se réunir le peuvent encore', c: L => { const a = v1(L), b = v2(L); return !!a && !!b && ok(a) && ok(b); } },
  ],
  hints: [
    'Regarde d’abord ce qui coûte cher. Puis demande-toi qui appelle ces numéros pour de bonnes raisons, et à quelle heure.',
    'Frapper à la porte n’est pas entrer. Et deux lignes du journal ne sont pas des faits, mais des réglages.',
    'Un nom affiché en réunion est une déclaration. Cherche qui l’a prouvé, et ce qui se passe à 14 h 06.',
    'Filtre : de 22 h à 6 h, satellites et numéros spéciaux. Entrée : 23:41. Réglages : postes acceptés de partout, mot de passe égal au numéro. Réunion : le Gérard de 14:02. Puis VPN, mots de passe longs, destinations par métier, plafond, SIP sur TLS et SRTP ; lien neuf, code par invité, attente pour les invités.' ],
  solutionSteps: ['« Journal des appels » : de 22 h à 6 h, « Satellites et numéros internationaux spéciaux », puis « Garder ce filtre » : 16 appels', '« Enquête » : 20/06, 23:41 ; postes extérieurs acceptés de partout ; mot de passe égal au numéro', 'Réunion : « Gérard Blanc », invité entré à 14:02 ; le même nom est entré deux fois. « Envoyer à Marion »', '« Téléphonie » : par le VPN, mots de passe longs, selon le métier, plafond de nuit, SIP sur TLS et SRTP ; « Rejouer »', '« Réunions » : lien neuf, code par invité, salle d’attente pour les invités, enregistrement par l’organisateur, partage réservé, pas de bout en bout ; « Rejouer »', 'Pourquoi : filtrer sur l’heure seule prendrait le poste de sécurité ; sur la destination seule, le guide de Loïc. Un filtre sur les deux postes et sur la destination convient aussi'] }),

mk(7, { title: 'Six demandes, combien de portes ?', level: 'Avancé', mins: 30,
  brief: '<p>Mercredi 23 juin. Six demandes d’<b>accès à distance</b> attendent une réponse. Les formulaires cochent tous « VPN, permanent ». Marion plafonne l’ensemble à <b>230 heures</b> d’ouverture par semaine.</p><ul><li>Dans « Demandes », choisis pour chacun un chemin, des horaires, une identité, et la phrase qui dicte ce choix.</li><li>Décide du disque en panne de la baie de stockage.</li><li>Envoie le dossier à Karim, puis lance « Rejeu » : onze journées, bonnes et mauvaises.</li></ul><p>Refuser est une réponse. Encore faut-il pouvoir l’expliquer.</p>',
  objectives: [
    { t: 'Thermalis et le constructeur de la baie : leurs cinq journées se passent bien', c: L => ac(L, ['the', 'bai']) },
    { t: 'L’opérateur et Télé-Horizon : leurs trois journées aussi', c: L => ac(L, ['ope', 'tvh']) },
    { t: 'Quentin et Marc travaillent de chez eux, sans rien exposer', c: L => ac(L, ['que', 'mar']) },
    { t: 'Les onze journées tiennent avec 230 heures d’ouverture au plus par semaine', c: L => ac(L) && T.hours(L.ac.a) <= T.CAP },
    { t: 'Chaque accès est justifié par la phrase qui l’impose', c: L => sent(L) && keys(T.W).every(w => (L.ac.a[w] || {}).p === T.OK[w]) },
    { t: 'Le disque en panne ne quitte pas Aurora lisible, et la règle est citée', c: L => sent(L) && L.ac.disk === 'gar' && L.ac.dph === 'n1' },
  ],
  hints: [
    'Pour chaque demande, écris ce que la personne doit atteindre : une page, un serveur, son propre équipement, ou rien.',
    'Trois questions ensuite : à quelle heure ? sous quel nom ? qui regarde ?',
    'L’opérateur entretient une machine à lui : elle n’a rien à faire derrière ton pare-feu. Un technicien accompagné ne peut pas l’être à trois heures du matin.',
    'Thermalis : application, à la demande. Opérateur : son réseau, toujours. Baie : session accompagnée, à la demande. Quentin : bastion, toujours. Marc : VPN, heures de bureau. Télé-Horizon : aucun accès. Identités personnelles partout. Disque : le garder.' ],
  solutionSteps: ['Thermalis : une application publiée, à la demande, identité personnelle, « je règle la consigne sur la page web de l’automate »', 'Liane Télécom : son propre réseau, toujours ouvert, « en quinze minutes, jour et nuit » ; Télé-Horizon : aucun accès', 'Baie de stockage : session accompagnée, à la demande, « l’un de nous suit chaque commande »', 'Quentin : VPN puis bastion, « relue, commande par commande » ; Marc : VPN, heures de bureau, « la comptabilité et le partage »', 'Disque : le garder et le détruire, « Aucun support… ne quitte nos murs ». « Envoyer à Karim », puis « Rejouer »', 'Pourquoi : 226 heures au lieu de 1 008. Le reste du temps, un mot de passe volé tombe sur une porte close. Marc en accès permanent dépasserait le plafond, sauf si Quentin passe à la demande'] }),

mk(8, { title: 'La veille de la coupe', level: 'Avancé', mins: 45,
  brief: '<p>Vendredi 25 juin, 8 heures. Demain, la Coupe des Rivages. Quentin a relevé <b>seize lignes</b> de configuration cette nuit. Il reste <b>seize heures</b> de travail à quatre, et une déclaration à signer.</p><ul><li>« Colorant » : verse-le dans quatre sources, puis explique chacune des <b>sept fuites</b> par les lignes qui l’ont permise.</li><li>« Lignes relevées » : nomme chaque défaut, laisse les lignes saines, choisis les corrections de ce soir.</li><li>« Risque gardé » : ce qui attendra, qui le signe, et jusqu’à quand.</li><li>« Déclaration » : cinq réponses pour la Fédération, avec leur preuve.</li></ul><p>Certains défauts ne se colorent pas. Ils comptent quand même.</p>',
  objectives: [
    { t: 'Les sept fuites sont expliquées, ligne par ligne', c: L => Z.leaks([]).every(([a, b]) => { const l = L.zz.ok[a + '>' + b]; return !!l && Z.trail(a, l).at.includes(b); }) },
    { t: 'Les neuf défauts portent le bon nom, colorés ou non', c: L => keys(Z.L).filter(k => Z.L[k][2]).every(k => Z.conOk(L, k)) },
    { t: 'Aucune ligne saine n’est accusée, dans un relevé d’au moins huit défauts', c: L => keys(L.zz.con).length >= 8 && keys(Z.L).filter(k => !Z.L[k][2]).every(k => Z.conOk(L, k)) },
    { t: 'Colorant versé dans les quatre sources sur le plan final : rien n’atteint ce qu’il faut protéger', c: dry },
    { t: 'Ce même plan ferme aussi le relais trop curieux et le secours en clair, sans dépasser seize heures', c: L => dry(L) && ['cd1', 'sa1'].every(k => L.zz.on.includes(k)) && Z.cost(L.zz.on) <= Z.CAP },
    { t: 'Le risque gardé a son signataire, sa compensation et sa date', c: L => sent(L) && Z.accOk(L) && !L.zz.on.includes('lu1') },
    { t: 'La déclaration dit vrai pour demain matin, et chaque réponse cite sa ligne', c: L => { const t = Z.truth(L); return dry(L) && sent(L) && keys(Z.Q).every(id => { const q = L.zz.q[id] || {}; return q.v === t[id] && q.l === Z.Q[id][1]; }); } },
  ],
  hints: [
    'Verse d’abord dans chaque source, sans rien corriger. Note où le colorant ressort, puis cherche la ligne qui parle de cet endroit.',
    'Celui qui tient le contrôleur n’a pas besoin d’autre défaut : le contrôleur fait normalement son travail, pour lui. Et la tribune passe par deux lignes, pas une.',
    'Compte les heures : tout corriger en prendrait vingt et une. Une correction longue peut attendre si une autre, plus courte, coupe déjà le chemin derrière elle.',
    'Trajets : Internet (groupe de sécurité ; contrôleur puis règles poussées), régie (route importée), tribune (clé, passerelle), Thermalis (tunnel). Corrige tout sauf l’entrée des luminaires : 15 heures. Risque : Anselme, éclairage au tableau, 9 juillet. Réponses : vrai partout, sauf la radio, « pas encore ».' ],
  solutionSteps: ['« Colorant » : Internet, groupe de sécurité ; Internet, contrôleur (jeton) puis règles poussées ; régie, route importée ; tribune, clé par défaut puis passerelle ; Thermalis, tunnel. « Suivre ce trajet » à chaque fois', '« Lignes relevées » : bord contourné, passage trop large, donnée personnelle gardée, plan de commande exposé, fuite entre tables, appairage ouvert, mauvais voisinage, accès de tiers permanent, secours sans chiffrement', 'Corrections : toutes, sauf « un code par luminaire » (15 heures). Verser de nouveau dans les quatre sources', '« Risque gardé » : luminaires, Anselme Quéméré, éclairage commandé au tableau, 9 juillet 2027', '« Déclaration » : vrai, pas encore, vrai, vrai, vrai, avec les lignes homologation, luminaires, régie, Thermalis et secours satellite', 'Pourquoi : la tribune reste colorée jusqu’aux luminaires, et s’arrête là. Le dire vaut mieux que le cacher : Mayeul accepte une réserve datée, pas une déclaration fausse'] }),
];
X.LABT = G.LABS.map(l => l.title); // le récit cite les titres ; G.LABS disparaît après le chargement
})(typeof window !== 'undefined' ? window : globalThis);
