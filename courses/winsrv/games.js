(function (G) {
'use strict';
// Mini-jeux propres au cours « Windows Server et GPO ».
const { rounds, fb, shuffle, esc } = G.GAMEKIT;
const Wws = G.WS;

// Boutons d'options partagés : verrouille la manche et colore la bonne réponse.
function choose(b, opts, a, why, done) {
  b.addEventListener('click', (e) => {
    const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return;
    b.dataset.lock = 1; const j = +t.dataset.j;
    b.querySelectorAll('[data-j]').forEach((x, k) => { x.disabled = true; if (k === a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); });
    done(j === a, why);
  });
  return opts.map((o, j) => '<button type="button" class="opt" data-j="' + j + '">' + o + '</button>').join('');
}

// ---------------------------------------------------------------- 1. Qui gagne ? (LSDOU, blocage, application forcée)
// Chaque manche décrit une chaîne de conteneurs et les GPO qui y sont liées ; toutes règlent le même paramètre.
G.GAMES.wsLsdou = (el, opts = {}, solve = () => {}) => rounds(el, [
  { q: 'Délai de l’écran de veille pour un poste de <b>OU=Siege,OU=Postes</b>', chain: [['aurora.local', [['GPO-Domaine', '900 s']]], ['Postes', [['GPO-Postes', '600 s']]], ['Siege', [['GPO-Siege', '300 s']]]], o: ['900 s', '600 s', '300 s'], a: 2,
    w: 'Ordre LSDOU : local, site, domaine, puis les OU du haut vers le bas. La dernière appliquée l’emporte : l’OU la plus proche de l’objet, Siege, gagne avec 300 s.' },
  { q: 'Même chaîne, mais le lien de <b>GPO-Domaine</b> est marqué <b>Appliqué</b>', chain: [['aurora.local', [['GPO-Domaine', '900 s', 'enf']]], ['Postes', [['GPO-Postes', '600 s']]], ['Siege', [['GPO-Siege', '300 s']]]], o: ['900 s', '600 s', '300 s'], a: 0,
    w: 'Un lien « Appliqué » (Enforced) est traité après les liens ordinaires : il ne peut pas être écrasé par un conteneur enfant. GPO-Domaine impose 900 s.' },
  { q: 'L’OU <b>Stade</b> bloque l’héritage ; le domaine n’est pas appliqué', chain: [['aurora.local', [['GPO-Domaine', '900 s']]], ['Postes', [['GPO-Postes', '600 s']]], ['Stade', [], 'block']], o: ['900 s', '600 s', 'Aucune valeur : paramètre par défaut'], a: 2,
    w: 'Le blocage de l’héritage écarte toutes les GPO non appliquées des conteneurs parents, y compris la Default Domain Policy. Sans GPO propre, le poste garde la valeur par défaut. C’est exactement la panne de la finale.' },
  { q: 'Deux GPO liées à <b>Postes</b> : ordre des liens 1 et 2', chain: [['aurora.local', []], ['Postes', [['GPO-Ecran (ordre 1)', '600 s'], ['GPO-Ancienne (ordre 2)', '1200 s']]]], o: ['600 s', '1200 s', 'Conflit : aucune ne s’applique'], a: 0,
    w: 'Dans un même conteneur, l’ordre de lien 1 a la priorité la plus haute : il est traité en dernier. GPO-Ecran gagne. Il n’y a jamais de « conflit bloquant » entre GPO.' },
  { q: 'Stade bloque l’héritage, mais <b>GPO-Domaine</b> est Appliqué', chain: [['aurora.local', [['GPO-Domaine', '900 s', 'enf']]], ['Postes', [['GPO-Postes', '600 s']]], ['Stade', [['GPO-Stade', '300 s']], 'block']], o: ['900 s', '600 s', '300 s'], a: 0,
    w: '« Appliqué » traverse le blocage de l’héritage et l’emporte sur la GPO de l’OU. GPO-Postes, elle, est écartée par le blocage.' },
], (b, r, done) => {
  b.innerHTML = '<div class="ws-g ws-glsdou"><p>' + r.q + '</p><ol class="ws-gchain">' + r.chain.map(([n, links, flag]) => '<li><b>' + esc(n) + '</b>' + (flag === 'block' ? ' <span class="ws-gtag">héritage bloqué</span>' : '') + (links.length ? '<ul>' + links.map(([g, v, f]) => '<li>' + esc(g) + ' → <code>' + esc(v) + '</code>' + (f === 'enf' ? ' <span class="ws-gtag ws-genf">Appliqué</span>' : '') + '</li>').join('') + '</ul>' : '<ul><li class="ws-gmuted">aucun lien</li></ul>') + '</li>').join('') + '</ol><div class="yn">' + choose(b, r.o.map(esc), r.a, r.w, done) + '</div></div>';
  b.querySelector('.yn').innerHTML = r.o.map((o, j) => '<button type="button" class="opt" data-j="' + j + '">' + esc(o) + '</button>').join('');
}, solve, 'Quelle valeur le poste applique-t-il finalement ?');

// ---------------------------------------------------------------- 2. Partage ∩ NTFS : accès effectif par le réseau
G.GAMES.wsAcl = (el, opts = {}, solve = () => {}) => rounds(el, [
  { u: 'Claire (GG-Compta → DL-Compta-Modif)', share: 'Tout le monde : Lecture', ntfs: 'DL-Compta-Modif : Modification', o: ['Lecture', 'Modification', 'Aucun accès'], a: 0,
    w: 'Par le réseau, l’accès effectif est l’intersection des deux listes : Lecture ∩ Modification = Lecture. C’était le ticket de Claire.' },
  { u: 'Claire, ouverte en local sur le serveur', share: 'Tout le monde : Lecture', ntfs: 'DL-Compta-Modif : Modification', o: ['Lecture', 'Modification', 'Aucun accès'], a: 1,
    w: 'Les autorisations de partage ne s’appliquent qu’à l’accès par SMB. Sur la console du serveur (ou en RDP), seul NTFS compte : Modification.' },
  { u: 'Léa (Domain Users → BUILTIN\\Users)', share: 'Utilisateurs authentifiés : Modifier', ntfs: 'BUILTIN\\Users : Lecture et exécution (hérité de D:\\)', o: ['Lecture', 'Modification', 'Aucun accès'], a: 0,
    w: 'Le partage laisse passer la modification, mais NTFS ne donne que lecture à BUILTIN\\Users, dont font partie tous les utilisateurs du domaine. C’est la fuite du budget découverte par l’audit.' },
  { u: 'Karim (GG-Direction → DL-Compta-Lecture), avec un refus explicite « Écriture » pour GG-Direction', share: 'Utilisateurs authentifiés : Modifier', ntfs: 'DL-Compta-Lecture : Lecture et exécution · GG-Direction : Refuser Écriture', o: ['Lecture', 'Modification', 'Aucun accès'], a: 0,
    w: 'Le refus porte sur l’écriture seulement : Karim garde la lecture. Un refus explicite l’emporte sur une autorisation, mais il ne retire que ce qu’il nomme.' },
  { u: 'Thomas (GG-Boutique), absent de toutes les entrées NTFS du dossier', share: 'Tout le monde : Contrôle total', ntfs: 'Administrators : Contrôle total · DL-Compta-Modif : Modification', o: ['Lecture', 'Modification', 'Aucun accès'], a: 2,
    w: '« Tout le monde : Contrôle total » sur le partage n’ouvre rien tout seul : sans entrée NTFS qui le concerne, Thomas n’a aucun accès. C’est pourquoi Aurora laisse le partage large et filtre en NTFS.' },
], (b, r, done) => {
  b.innerHTML = '<div class="ws-g"><div class="rcard"><div class="rtitle"><b>' + esc(r.u) + '</b><span>\\\\SRV-FICHIERS01\\Compta</span></div><dl class="ws-gkv"><dt>Autorisations du partage</dt><dd>' + esc(r.share) + '</dd><dt>Autorisations NTFS</dt><dd>' + esc(r.ntfs) + '</dd></dl></div><div class="yn"></div></div>';
  b.querySelector('.yn').innerHTML = choose(b, r.o.map(esc), r.a, r.w, done);
}, solve, 'Quel est l’accès effectif de cet utilisateur ?');

// ---------------------------------------------------------------- 3. Régler un basculement DHCP selon le besoin
G.GAMES.wsFailover = (el, opts = {}, solve = () => {}) => {
  const cases = [
    { t: 'Académie (VLAN 60)', need: 'Karim veut un serveur actif et un secours prêt, sans que les deux distribuent en même temps. Le secours doit pouvoir servir de nouveaux clients pendant une heure de coupure.', mode: 'HotStandby', reserve: [3, 10], mclt: [60, 60] },
    { t: 'Siège (VLAN 10)', need: 'Les deux contrôleurs du même site doivent se partager la charge à parts égales, et chacun doit pouvoir prolonger les baux de l’autre en cas de panne.', mode: 'LoadBalance', reserve: [0, 0], mclt: [60, 60] },
  ];
  const html = cases.map((c, i) => '<fieldset class="ws-gcase" data-i="' + i + '"><legend>' + esc(c.t) + '</legend><p>' + esc(c.need) + '</p><label>Mode <select name="mode"><option value="">Choisir…</option><option value="LoadBalance">Équilibrage de charge</option><option value="HotStandby">Serveur de secours</option></select></label><label>Réserve du secours (%) <input name="res" type="number" min="0" max="50" value="0"></label><label>MCLT (minutes) <input name="mclt" type="number" min="1" max="1440" value="30"></label></fieldset>').join('');
  el.innerHTML = '<div class="game ws-g"><p>Configure chaque relation de basculement comme dans l’assistant « Configurer un basculement ».</p>' + html + '<button type="button" class="btn ws-gcheck">Vérifier</button><div class="gfb" aria-live="polite"></div></div>';
  el.querySelector('.ws-gcheck').addEventListener('click', () => {
    const errs = [];
    el.querySelectorAll('.ws-gcase').forEach((fs) => {
      const c = cases[+fs.dataset.i], mode = fs.querySelector('[name=mode]').value, res = +fs.querySelector('[name=res]').value, mclt = +fs.querySelector('[name=mclt]').value;
      if (mode !== c.mode) errs.push(c.t + ' : le mode ne correspond pas au besoin (' + (c.mode === 'HotStandby' ? 'un seul serveur actif → serveur de secours' : 'partage à parts égales → équilibrage de charge') + ').');
      else if (mode === 'HotStandby' && (res < c.reserve[0] || res > c.reserve[1])) errs.push(c.t + ' : une réserve de 5 % (entre 3 et 10) suffit au secours pour servir les nouveaux clients pendant la coupure.');
      else if (mode === 'LoadBalance' && res !== 0) errs.push(c.t + ' : la réserve ne concerne que le mode serveur de secours ; laisse 0.');
      if (mclt < c.mclt[0] || mclt > c.mclt[1]) errs.push(c.t + ' : la MCLT d’une heure est la valeur par défaut recommandée ; plus courte, elle fragilise la reprise, plus longue, elle retarde le passage en partenaire arrêté.');
    });
    if (errs.length) return fb(el, false, errs.map(esc).join('<br>'));
    fb(el, true, '<b>Exact.</b> Secours à chaud pour l’Académie (actif/en attente, 5 % de réserve), équilibrage 50/50 au siège. La MCLT borne la durée pendant laquelle un serveur peut prolonger un bail au-delà de ce que son partenaire connaît.');
    el.querySelectorAll('input,select,button').forEach((x) => { x.disabled = true; });
    solve();
  });
};

// ---------------------------------------------------------------- 4. Lire le tableau de dcdiag /test:dns
G.GAMES.wsDcdiag = (el, opts = {}, solve = () => {}) => {
  const cols = [
    ['Basc', 'WARN', 'Carte du contrôleur : partenaire d’abord, 127.0.0.1 ensuite (Set-DnsClientServerAddress)'],
    ['Dyn', 'WARN', 'Zone aurora.local en mises à jour sécurisées uniquement (Set-DnsServerPrimaryZone -DynamicUpdate Secure)'],
    ['RReg', 'FAIL', 'Republier les SRV et CNAME du localisateur (nltest /dsregdns ou redémarrer Netlogon)'],
    ['Forw', 'FAIL', 'Rétablir des redirecteurs joignables (Get-DnsServerForwarder, Set-DnsServerForwarder)'],
  ];
  const fixes = shuffle(cols.map((c, k) => k)); // valeur = index : le texte affiché peut être retouché par la typographie (espaces insécables)
  el.innerHTML = '<div class="game ws-g ws-gdc"><pre class="ws-gpre">                                            Auth Basc Forw Del  Dyn  RReg Ext\n            _________________________________________________________________\n            Domain: aurora.local\n               SRV-AD02                     PASS WARN FAIL PASS WARN FAIL n/a</pre><p class="ws-gleg"><b>Auth</b> authentification · <b>Basc</b> base : carte réseau et DNS interrogés par le contrôleur · <b>Forw</b> redirecteurs · <b>Del</b> délégations · <b>Dyn</b> mises à jour dynamiques de la zone · <b>RReg</b> enregistrements du localisateur publiés par Netlogon · <b>Ext</b> résolution de noms externes</p><p>Associe chaque colonne en défaut à la correction qui la remet au vert.</p>' +
    cols.map((c, i) => '<label class="ws-gline"><b>' + c[0] + ' · ' + c[1] + '</b><select data-i="' + i + '"><option value="">Choisir…</option>' + fixes.map((k) => '<option value="' + k + '">' + esc(cols[k][2]) + '</option>').join('') + '</select></label>').join('') + '<button type="button" class="btn ws-gcheck">Vérifier</button><div class="gfb" aria-live="polite"></div></div>';
  el.querySelector('.ws-gcheck').addEventListener('click', () => {
    const bad = [...el.querySelectorAll('select')].filter((s) => s.value !== s.dataset.i);
    if (bad.length) return fb(el, false, bad.length + ' association(s) à revoir. <b>Basc</b> regarde la configuration cliente du contrôleur, <b>Dyn</b> la zone, <b>RReg</b> ce que Netlogon publie, <b>Forw</b> la résolution vers l’extérieur.');
    fb(el, true, '<b>Exact.</b> Le tableau de synthèse se lit colonne par colonne : chaque test vise une couche différente. Un WARN n’empêche pas le test de passer, mais signale une configuration fragile.');
    el.querySelectorAll('select,button').forEach((x) => { x.disabled = true; });
    solve();
  });
};

// ---------------------------------------------------------------- 5. Dimensionner le quota de transit DFS-R
G.GAMES.wsStaging = (el, opts = {}, solve = () => {}) => {
  const files = Wws.communFiles().slice().sort((a, b) => b.len - a.len);
  const sum = files.slice(0, 32).reduce((a, f) => a + f.len, 0), mb = Math.ceil(sum / 1048576);
  el.innerHTML = '<div class="game ws-g"><p>Microsoft recommande un quota de transit au moins égal à la taille cumulée des <b>32 plus gros fichiers</b> du dossier répliqué (16 pour un dossier en lecture seule). Voici les plus gros fichiers de <code>D:\\Partages\\Commun</code>.</p><div class="ws-gfiles">' +
    files.slice(0, 40).map((f, i) => '<span class="' + (i < 32 ? 'in' : '') + '">' + esc(f.name) + ' <b>' + Math.round(f.len / 1048576) + ' Mo</b></span>').join('') + '</div><label class="ws-gline"><b>Somme des 32 plus gros, en Mo (arrondie au-dessus)</b><input type="number" min="0" step="1" class="ws-gin"></label><label class="ws-gline"><b>Quota retenu (Mo)</b><select class="ws-gq"><option value="">Choisir…</option><option>4096</option><option>8192</option><option>10240</option><option>32768</option></select></label><button type="button" class="btn ws-gcheck">Vérifier</button><div class="gfb" aria-live="polite"></div></div>';
  el.querySelector('.ws-gcheck').addEventListener('click', () => {
    const v = +el.querySelector('.ws-gin').value, q = +el.querySelector('.ws-gq').value;
    if (Math.abs(v - mb) > 2) return fb(el, false, 'Pas tout à fait : additionne les 32 premières lignes (en surbrillance). Au terminal : <code>Get-ChildItem … -Recurse | Sort-Object Length -Descending | Select-Object -First 32 | Measure-Object -Property Length -Sum</code>, puis divise par 1MB.');
    if (q < mb) return fb(el, false, 'Le quota choisi est plus petit que la somme : DFS-R purgerait sans cesse le transit (événements 4202 et 4208) et la réplication initiale s’éterniserait.');
    if (q > mb * 3) return fb(el, false, 'Ce quota fonctionne, mais immobilise beaucoup d’espace pour rien : prends la valeur ronde juste au-dessus de la somme.');
    fb(el, true, '<b>Exact.</b> ' + mb + ' Mo de gros fichiers : un quota de ' + q + ' Mo laisse de la marge sans gaspiller le volume. Le quota par défaut (4 096 Mo) aurait été trop juste.');
    el.querySelectorAll('input,select,button').forEach((x) => { x.disabled = true; });
    solve();
  });
};

// ---------------------------------------------------------------- 6. Trier un parc WSUS avant la migration
G.GAMES.wsWsus = (el, opts = {}, solve = () => {}) => rounds(el, [
  { t: '2026-11 Mise à jour cumulative pour Windows Server 2025 (remplacée par celle de décembre)', o: ['Approuver pour Serveurs-Pilote', 'Refuser', 'Laisser non approuvée'], a: 1, w: 'Une cumulative remplacée n’apporte rien que la suivante ne contienne déjà : on la refuse pour alléger la base et les analyses des clients.' },
  { t: '2026-12 Mise à jour de la pile de maintenance pour Windows Server 2019 (critique, nécessaire)', o: ['Approuver pour Serveurs-Pilote', 'Refuser', 'Laisser non approuvée'], a: 0, w: 'Nécessaire, non remplacée et critique : elle part en pilote d’abord, puis en production après validation.' },
  { t: 'Pilote Intel - Network - 29.4.0.3 (non nécessaire)', o: ['Approuver pour Serveurs-Pilote', 'Refuser', 'Laisser non approuvée'], a: 2, w: 'Aucun serveur n’en a besoin : on ne l’approuve pas. La synchronisation des pilotes via WSUS est d’ailleurs dépréciée depuis 2025.' },
  { t: 'Ordinateur srv-impression : dernier rapport il y a 211 jours', o: ['Le garder pour l’historique', 'Le nettoyer avec l’assistant', 'Le déplacer dans Serveurs-Prod'], a: 1, w: 'Un ordinateur muet depuis plus de 30 jours fausse les rapports de conformité : l’assistant de nettoyage le retire. S’il revient, il se réinscrira.' },
], (b, r, done) => {
  b.innerHTML = '<div class="ws-g"><div class="rcard"><div class="rtitle"><b>SRV-WSUS01</b><span>Revue avant migration</span></div><p>' + esc(r.t) + '</p></div><div class="yn"></div></div>';
  b.querySelector('.yn').innerHTML = choose(b, r.o.map(esc), r.a, r.w, done);
}, solve, 'Quelle décision prendre ?');
})(typeof window !== 'undefined' ? window : globalThis);
