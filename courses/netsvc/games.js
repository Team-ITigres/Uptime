/* Uptime — cours « DNS, DHCP et NTP » : mini-jeux propres au métier.
   nsZoneLint relit chaque fichier de zone avec l'analyseur du simulateur (le même que named-checkzone) :
   le message affiché est celui que produirait le vrai outil. Les autres jeux calculent la réponse attendue
   (heures d'expiration des caches, adresses des messages DHCP relayés, strates, écarts d'horloge, vues BIND). */
(function (G) {
'use strict';
const K = G.GAMEKIT, esc = K.esc, N = G.NSV;
// Le chargeur efface G.ENGINE et G.LABS après le chargement du cours : on garde une référence pour l'exercice au terminal.
const ENG = G.ENGINE, LABS = G.LABS;
// manches par défaut, ou seulement celles d'indices opts.only (pour répartir un jeu sur plusieurs chapitres)
const sel = (opts, D) => opts.rounds || (opts.only ? opts.only.map(i => D[i]) : D);
const $ = (r, s) => r.querySelector(s);
let uid = 0;
const code = s => `<code class="ns-mono">${esc(s)}</code>`;
function lockAll(b) { b.dataset.lock = 1; b.querySelectorAll('button, input, select').forEach(x => { x.disabled = true; }); }
// champ de saisie validé par une fonction (ok, explication)
function ask(b, html, label, ph, check, done) {
  const id = 'nsg' + (++uid);
  b.innerHTML = `<div class="ns-g">${html}<div class="ns-g-row"><label for="${id}">${esc(label)}</label><input id="${id}" class="ns-g-in" autocomplete="off" spellcheck="false" placeholder="${esc(ph)}"><button type="button" class="btn ns-g-ok">Valider</button></div></div>`;
  const inp = $(b, 'input'), btn = $(b, '.ns-g-ok');
  const go = () => { if (b.dataset.lock || !inp.value.trim()) return; const [ok, why] = check(inp.value.trim()); inp.classList.add(ok ? 'ns-ok' : 'ns-ko'); lockAll(b); done(ok, why); };
  btn.addEventListener('click', go); inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { /* aperçu */ } }, 30);
}
function choose(b, html, opts, a, w, done) {
  b.innerHTML = `<div class="ns-g">${html}<div class="ns-g-opts" role="group">${opts.map((o, j) => `<button type="button" class="opt ns-opt" data-j="${j}">${o}</button>`).join('')}</div></div>`;
  b.addEventListener('click', e => { const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return; const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { if (k === a) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); }); lockAll(b); done(j === a, w); });
}
const hhmm = s => { const m = String(s).trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})$/); return m ? (+m[1]) * 60 + (+m[2]) : null; };
const fmt = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

// ------------------------------------------------------------------ 1. relecture de fichiers de zone
const ZH = '$TTL 3600\n@   IN  SOA ns1.aurora-sport.fr. hostmaster.aurora-sport.fr. ( 2026121601 3600 900 1209600 300 )\n    IN  NS  ns1.aurora-sport.fr.\nns1 IN  A   10.10.20.53';
const ZR = [
  { z: 'aurora-sport.fr', t: ZH + '\nweb02 IN A 10.10.20.81\nwww IN CNAME web02.aurora-sport.fr\nmx1 IN A 10.10.20.25', bad: 5, w: 'Sans point final, le nom est relatif : BIND ajoute l\'origine et publie <code>www → web02.aurora-sport.fr.aurora-sport.fr.</code>, qui n\'existe pas. Le piège : named-checkzone répond « OK », la syntaxe est valide. Seul un <code>dig www.aurora-sport.fr</code> le révèle.' },
  { z: 'aurora-sport.fr', t: ZH + '\nweb01 IN A 10.10.20.80\nweb02 IN A 10.10.20.281\nintranet IN CNAME web01', bad: 5, w: 'Un octet ne dépasse jamais 255 : <code>10.10.20.281</code> fait échouer le chargement de toute la zone, pas seulement de cette ligne. Avec <code>rndc reload</code>, BIND garde l\'ancienne version et l\'écrit dans le journal : ceux qui ne lisent pas le journal croient que tout est en ligne.' },
  { z: 'aurora-sport.fr', t: ZH + '\nweb01 IN A 10.10.20.80\nintranet IN CNAME web01\nintranet IN TXT "portail RH"', bad: 6, w: 'Un nom qui porte un CNAME ne peut rien porter d\'autre (RFC 1034 § 3.6.2) : le CNAME dit « ce nom est un autre nom ». Le TXT doit aller sur la cible, <code>web01</code>.' },
  { z: 'aurora-sport.fr', t: ZH + '\n    IN  NS  ns2.aurora-sport.fr.\nweb01 IN A 10.10.20.80\nmx1 IN A 10.10.20.25', bad: 4, p: 'Rappel : un serveur de noms (NS) dont le nom est <b>dans</b> la zone doit y avoir son adresse (enregistrement A).', w: 'Un serveur de noms publié dans la zone, avec un nom dans la zone, doit y avoir son adresse. Sans <code>ns2 IN A 10.10.20.54</code>, named-checkzone refuse : « NS \'ns2.aurora-sport.fr\' has no address records ».' },
  { z: 'aurora-sport.fr', t: ZH + '\nweb01 IN A 10.10.20.80\nstade IN NS ns1.stade\nns1.stade IN A 10.10.40.35', bad: 6, p: 'Le serveur DNS de l\'automate du stade répond à l\'adresse <code>10.10.40.53</code>.', w: 'La délégation est syntaxiquement parfaite : c\'est la colle (<em>glue</em>) qui ment. Le serveur du stade est en <code>10.10.40.53</code> ; à <code>.35</code>, personne ne répond et les résolveurs renvoient SERVFAIL (« délégation boiteuse »). Aucun outil de syntaxe ne le voit : il faut interroger le serveur délégué.' },
];
G.GAMES.nsZoneLint = (el, opts = {}, solve = () => {}) => K.rounds(el, sel(opts, ZR), (b, r, done) => {
  const lines = r.t.split('\n');
  b.innerHTML = `<div class="ns-g">${r.p ? `<p>${r.p}</p>` : ''}<p>Zone ${code(r.z)} : clique sur la ligne fautive.</p><div class="ns-zone" role="group" aria-label="Fichier de zone">${lines.map((l, j) => `<button type="button" class="ns-zl" data-j="${j}"><span class="ns-ln">${j + 1}</span><span>${esc(l)}</span></button>`).join('')}</div><pre class="ns-out" aria-live="polite" hidden></pre></div>`;
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-j]'); if (!t || b.dataset.lock) return;
    const j = +t.dataset.j; b.querySelectorAll('[data-j]').forEach((x, k) => { if (k === r.bad) x.classList.add('right'); else if (k === j) x.classList.add('wrong'); });
    const out = $(b, '.ns-out'); const p = N.parseZone(r.t, r.z, 'db.' + r.z); out.hidden = false; out.textContent = '$ named-checkzone ' + r.z + ' db.' + r.z + '\n' + p.out.join('\n') + (p.ok ? '\nOK' : '');
    lockAll(b); done(j === r.bad, r.w);
  });
}, solve, opts.intro || 'Chaque extrait contient une seule erreur. Après ton choix, le simulateur lance named-checkzone sur le fichier : regarde ce que l\'outil voit… et ce qu\'il ne voit pas.');

// ------------------------------------------------------------------ 2. TTL et caches
G.GAMES.nsTtl = (el, opts = {}, solve = () => {}) => K.rounds(el, opts.rounds || [
  { p: `<code>web01</code> a un TTL de <b>3600 s</b>. Le résolveur srv-dns01 l'a mis en cache à <b>10:12</b>. Tu changes l'adresse à <b>10:30</b> (et tu recharges la zone). À quelle heure, au plus tard, tous les clients de ce résolveur voient-ils la nouvelle adresse ?`, a: 11 * 60 + 12, w: 'Le cache se moque de l\'heure de ta modification : l\'entrée vit 3600 s à partir de 10:12, donc jusqu\'à 11:12. Les caches des postes (systemd-resolved, client DNS Windows) peuvent ajouter leur propre durée, plafonnée par le TTL restant.' },
  { p: `L'enregistrement <code>billetterie</code> avait un TTL de <b>86400 s</b>. Mardi à <b>09:00</b>, tu le baisses à 300 s pour préparer une migration. Le lendemain, à partir de quelle heure peux-tu basculer sans qu'aucun cache ne garde l'ancienne valeur ?`, a: 9 * 60, w: 'Un résolveur qui a lu l\'enregistrement à 08:59 mardi le garde 24 h, jusqu\'à 08:59 mercredi. À partir de mercredi 09:00, tous les caches ont relu la version à 300 s : la bascule est sûre. Baisser le TTL ne sert que si on le fait <b>au moins un ancien TTL</b> à l\'avance.' },
  { p: `Le SOA de la zone se termine par <code>300 )</code> (TTL négatif). À <b>14:00</b>, quelqu'un interroge <code>web03</code>, qui n'existe pas encore. Tu le crées à <b>14:02</b>. À quelle heure le résolveur répond-il enfin ?`, a: 14 * 60 + 5, w: 'La réponse NXDOMAIN est elle aussi mise en cache (RFC 2308), pour la durée minimale entre le TTL du SOA et son dernier champ : 300 s. Le « non » de 14:00 reste servi jusqu\'à 14:05.' },
  { p: `<code>billetterie 300 IN CNAME web02</code>, et <code>web02</code> a un TTL de <b>3600 s</b>. Un résolveur a tout mis en cache à <b>17:50</b>. À <b>18:00</b>, tu changes l'adresse de <b>web02</b>. À quelle heure ce résolveur donne-t-il la nouvelle adresse pour <code>billetterie</code> ?`, a: 18 * 60 + 50, w: 'Chaque enregistrement de la chaîne a son propre TTL. Le CNAME expire à 17:55, mais le résolveur relit alors seulement le CNAME : l\'enregistrement A de web02, lui, reste valable jusqu\'à 18:50. Un TTL court sur l\'alias ne protège rien si la cible a un TTL long.' },
  { p: `À <b>10:00:00</b>, <code>dig</code> via le résolveur affiche <code>web01.aurora-sport.fr. 1742 IN A 10.10.20.80</code>. À quelle heure (HH:MM) le résolveur interrogera-t-il de nouveau le serveur faisant autorité ?`, a: 10 * 60 + 29, w: 'Dans une réponse issue du cache, le TTL affiché est le temps <b>restant</b> : 1742 s, soit 29 min 2 s. Le résolveur repart chercher la donnée à 10:29:02. Deux <code>dig</code> successifs dont le TTL baisse prouvent que tu lis un cache.' },
], (b, r, done) => ask(b, `<p>${r.p}</p>`, 'Heure (HH:MM)', 'ex. 09:30', v => { const m = hhmm(v); if (m == null) return [false, `Écris une heure au format HH:MM. Réponse : ${fmt(r.a)}. ${r.w}`]; return [m === r.a, (m === r.a ? '' : `Réponse : ${fmt(r.a)}. `) + r.w]; }, done), solve, opts.intro || 'Les caches DNS obéissent au TTL, pas à ta montre. Calcule les heures exactes.');

// ------------------------------------------------------------------ 3. adresses d'un échange DHCP relayé
const IPS = ['0.0.0.0', '255.255.255.255', '10.10.40.1', '10.10.255.1', '10.10.20.67', '10.10.40.137'];
G.GAMES.nsDora = (el, opts = {}, solve = () => {}) => K.rounds(el, opts.rounds || [
  { m: 'DHCPDISCOVER', who: 'la borne → son VLAN', a: ['0.0.0.0', '255.255.255.255', '0.0.0.0'], w: 'La borne n\'a pas encore d\'adresse : source 0.0.0.0, destination diffusion. giaddr est vide, c\'est le relais qui le remplira.' },
  { m: 'DHCPDISCOVER', who: 'rt-stade → srv-dhcp01', a: ['10.10.255.1', '10.10.20.67', '10.10.40.1'], w: 'Le relais IOS émet depuis l\'interface de sortie (le lien de transit, 10.10.255.1) mais écrit dans <b>giaddr</b> l\'adresse de l\'interface qui a reçu la requête : 10.10.40.1. C\'est giaddr, pas l\'adresse source, qui permet à Kea de choisir le sous-réseau 10.10.40.0/24.' },
  { m: 'DHCPOFFER', who: 'srv-dhcp01 → rt-stade', a: ['10.10.20.67', '10.10.40.1', '10.10.40.1'], w: 'Le serveur répond à l\'adresse giaddr, en unicast vers le port 67 du relais. Si un pare-feu entre les deux ne laisse pas passer UDP 67 vers 10.10.40.1, les bornes reçoivent… rien.' },
  { m: 'DHCPOFFER', who: 'rt-stade → la borne (bit broadcast positionné)', a: ['10.10.40.1', '255.255.255.255', '10.10.40.1'], w: 'La borne a demandé une réponse diffusée (bit broadcast) : le relais émet depuis 10.10.40.1 vers 255.255.255.255. Le champ giaddr reste dans le message, il n\'est pas effacé.' },
  { m: 'DHCPREQUEST', who: 'la borne → son VLAN (après l\'offre)', a: ['0.0.0.0', '255.255.255.255', '0.0.0.0'], w: 'Le REQUEST est encore diffusé : la borne n\'a pas d\'adresse tant que l\'ACK n\'est pas arrivé, et la diffusion prévient les autres serveurs éventuels que leur offre est déclinée (l\'option 54 désigne l\'élu).' },
  { m: 'DHCPREQUEST (renouvellement à T1)', who: 'la borne → srv-dhcp01, quatre heures plus tard', a: ['10.10.40.137', '10.10.20.67', '0.0.0.0'], w: 'À T1 (50 % du bail), le client a une adresse et parle <b>directement</b> au serveur qui la lui a donnée, en unicast, sans relais : giaddr vaut 0. Un pare-feu qui bloque ce flux fait échouer les renouvellements, puis les baux expirent tous en même temps.' },
], (b, r, done) => {
  const sel = (k, lbl) => `<label class="ns-sel"><span>${lbl}</span><select data-k="${k}"><option value="">—</option>${IPS.map(x => `<option>${x}</option>`).join('')}</select></label>`;
  b.innerHTML = `<div class="ns-g"><p><b>${esc(r.m)}</b> — ${esc(r.who)}</p><p class="ns-mute">Borne du VLAN 40, relais <code>rt-stade</code> (Gi0/0/1 = 10.10.40.1, transit = 10.10.255.1), serveur Kea 10.10.20.67, adresse offerte 10.10.40.137.</p><div class="ns-sels">${sel(0, 'IP source')}${sel(1, 'IP destination')}${sel(2, 'giaddr')}</div><button type="button" class="btn ns-g-ok">Valider</button></div>`;
  $(b, '.ns-g-ok').addEventListener('click', () => {
    if (b.dataset.lock) return; const v = [...b.querySelectorAll('select')].map(s => s.value);
    if (v.some(x => !x)) return;
    const ok = v.every((x, i) => x === r.a[i]);
    b.querySelectorAll('select').forEach((s, i) => s.classList.add(v[i] === r.a[i] ? 'ns-ok' : 'ns-ko'));
    lockAll(b); done(ok, (ok ? '' : `Attendu : source ${r.a[0]}, destination ${r.a[1]}, giaddr ${r.a[2]}. `) + r.w);
  });
}, solve, opts.intro || 'Pour chaque message, choisis l\'adresse source, l\'adresse destination et le champ giaddr.');

// ------------------------------------------------------------------ 4. strates, pas d'horloge, Kerberos, TSIG
const TR = [
  { p: 'Le récepteur GPS d\'un serveur public est en strate 0, ce serveur en strate 1. srv-dns01 se synchronise sur un serveur public de strate 2, et adm-ql01 sur srv-dns01. Quelle strate annonce <b>adm-ql01</b> ?', n: 4, w: 'Chaque saut ajoute 1 : public strate 2 → srv-dns01 strate 3 → adm-ql01 strate 4. La strate mesure la distance à l\'horloge de référence, pas la précision : un serveur interne strate 3 sur le LAN est souvent plus stable qu\'un strate 1 lointain.' },
  { p: 'Le contrôleur de domaine affiche 09:41:07, le poste 09:46:30. Kerberos (tolérance par défaut : 5 minutes) accepte-t-il l\'authentification ?', o: ['Oui, l\'écart reste dans la tolérance', 'Non : 5 min 23 s d\'écart, KRB_AP_ERR_SKEW'], a: 1, w: 'L\'écart est de 5 min 23 s, au-delà des 300 s. Le KDC refuse (« Clock skew too great » sur Linux, erreurs d\'authentification en cascade côté Windows). Le mot de passe n\'y est pour rien.' },
  { p: 'chrony vient de démarrer avec <code>makestep 1 3</code>. À la première mise à jour, il mesure un écart de <b>0,4 s</b>. Que fait-il ?', o: ['Il saute directement à la bonne heure (step)', 'Il corrige progressivement en accélérant ou ralentissant l\'horloge (slew)'], a: 1, w: '<code>makestep 1 3</code> : saut autorisé seulement si l\'écart dépasse 1 s, et seulement pendant les 3 premières mises à jour. 0,4 s se corrige en douceur, sans faire reculer le temps (ce qui perturberait journaux et bases de données).' },
  { p: 'Même configuration, mais l\'écart de <b>12 s</b> n\'est découvert qu\'à la dixième mise à jour (le serveur était injoignable au démarrage). Que fait chrony ?', o: ['Il saute directement à la bonne heure (step)', 'Il corrige progressivement (slew)'], a: 1, w: 'Passé trois mises à jour, plus de saut automatique : chrony ralentit ou accélère l\'horloge, au plus 83 333 ppm par défaut (soit environ 2 min 30 pour 12 s). Pour sauter tout de suite : <code>sudo chronyc makestep</code>.' },
  { p: 'Transfert de zone signé TSIG (fenêtre de tolérance par défaut : 300 s). Le primaire est à 10:00:00, le secondaire à <b>10:04:40</b>. Le transfert passe-t-il ?', o: ['Oui', 'Non, BADTIME'], a: 0, w: '280 s d\'écart : dans la fenêtre <em>fudge</em> de 300 s, la signature est acceptée. Une minute de plus et le primaire répond BADTIME : un secondaire dont l\'horloge dérive cesse silencieusement de se mettre à jour.' },
  { p: 'Un VLAN compte un serveur de strate 3 bien réglé. Un administrateur ajoute <code>local stratum 10</code> sur un second serveur coupé d\'Internet. Cette directive de chrony lui fait servir sa propre horloge, en annonçant la strate indiquée, quand il n\'a plus aucune source. Quelle strate ce second serveur annonce-t-il à ses clients tant qu\'il n\'a aucune source ?', n: 10, w: 'La directive <code>local</code> fait servir l\'horloge locale avec la strate indiquée : 10 est volontairement mauvais, pour que les clients préfèrent toujours une vraie source (strate 3) dès qu\'elle est disponible.' },
];
G.GAMES.nsTime = (el, opts = {}, solve = () => {}) => K.rounds(el, sel(opts, TR), (b, r, done) => r.o ? choose(b, `<p>${r.p}</p>`, r.o, r.a, r.w, done) : ask(b, `<p>${r.p}</p>`, 'Strate', 'nombre', v => [+v === r.n, (+v === r.n ? '' : `Réponse : ${r.n}. `) + r.w], done), solve, opts.intro || 'Le temps est une chaîne : une erreur en haut se propage en bas.');

// ------------------------------------------------------------------ 5. vues BIND (split-horizon)
const VIEWCFG = (first) => `acl internes { 127.0.0.1; 10.10.0.0/16; };
${first === 'ext' ? `view "externe" {
    match-clients { any; };
    recursion no;
    zone "aurora-sport.fr" { type primary; file "db.aurora-sport.fr.externe"; };
};
view "interne" {
    match-clients { internes; };
    recursion yes;
    zone "aurora-sport.fr" { type primary; file "db.aurora-sport.fr"; };
};` : `view "interne" {
    match-clients { internes; };
    recursion yes;
    zone "aurora-sport.fr" { type primary; file "db.aurora-sport.fr"; };
};
view "externe" {
    match-clients { any; };
    recursion no;
    zone "aurora-sport.fr" { type primary; file "db.aurora-sport.fr.externe"; };
};`}`;
const VOPT = ['10.10.20.81 (vue interne)', '203.0.113.80 (vue externe)', 'NXDOMAIN', 'REFUSED'];
G.GAMES.nsView = (el, opts = {}, solve = () => {}) => K.rounds(el, opts.rounds || [
  { c: 'int', from: '10.10.10.42 (adm-ql01)', q: 'billetterie.aurora-sport.fr', a: 0, w: '10.10.10.42 appartient à l\'ACL <code>internes</code> : la première vue qui correspond est « interne », qui publie l\'adresse privée de web02.' },
  { c: 'int', from: '198.51.100.77 (vps-sonde, Internet)', q: 'billetterie.aurora-sport.fr', a: 1, w: 'L\'adresse publique ne correspond pas à <code>internes</code> ; la vue suivante, « externe », accepte <code>any</code> et publie l\'adresse publique.' },
  { c: 'int', from: '198.51.100.77 (vps-sonde, Internet)', q: 'intranet.aurora-sport.fr', a: 2, w: 'Le fichier externe ne contient pas <code>intranet</code> : réponse NXDOMAIN faisant autorité. C\'est exactement le but : Internet ignore jusqu\'à l\'existence des noms internes.' },
  { c: 'int', from: '198.51.100.77 (vps-sonde, Internet)', q: 'deb.debian.org', a: 3, w: '<code>recursion no</code> dans la vue externe : le serveur ne résout pas les noms des autres pour les inconnus. Il répond REFUSED. Un résolveur ouvert sert de relais aux attaques par amplification.' },
  { c: 'ext', from: '10.10.10.42 (adm-ql01)', q: 'billetterie.aurora-sport.fr', a: 1, w: 'Les vues sont évaluées <b>dans l\'ordre</b> et la première qui correspond gagne. Avec « externe » (<code>any</code>) en tête, même les postes internes reçoivent l\'adresse publique et perdent la récursion. La vue la plus large se place toujours en dernier.' },
  { c: 'int', from: '10.10.20.54 (srv-dns02, transfert de zone)', q: 'aurora-sport.fr (AXFR)', a: 0, w: 'Le secondaire est dans <code>internes</code> : il transfère la version interne de la zone. Avec des vues, chaque transfert « voit » la vue qui correspond à son adresse (ou à sa clé TSIG, si on l\'utilise dans <code>match-clients</code>).' },
], (b, r, done) => choose(b, `<pre class="ns-cfg">${esc(VIEWCFG(r.c))}</pre><p>Requête de <b>${esc(r.from)}</b> pour ${code(r.q)} : que répond srv-dns01 ?</p>`, VOPT, r.a, r.w, done), solve, opts.intro || 'srv-dns01 sert deux versions de la même zone. Pour chaque requête, trouve la vue choisie… et la réponse.');
// ------------------------------------------------------------------ 6. adresses et noms (prologue, premier contact)
const MACH = [
  ['Poste de Quentin', 'adm-ql01', '10.10.10.42', 'Un ordinateur de bureau, au siège.'],
  ['Intranet', 'intranet.aurora-sport.fr', '10.10.20.80', 'Le site interne des salariés (la machine s\'appelle web01).'],
  ['Serveur DNS', 'srv-dns01', '10.10.20.53', 'Il traduit les noms en adresses.'],
  ['Borne du hall nord', 'borne-n07', '10.10.40.137', 'Une borne de billetterie du stade.'],
];
const AR = [
  { reveal: true },
  { p: 'Le navigateur de Quentin veut ouvrir <code>intranet.aurora-sport.fr</code>. Sur le réseau, les messages ne voyagent qu\'avec des adresses. Quelle adresse doit-il joindre ?', o: ['10.10.20.80', '10.10.20.53', '10.10.10.42'], a: 0, w: 'Le nom est fait pour les humains ; le réseau, lui, achemine vers <code>10.10.20.80</code>. Quelqu\'un doit faire la traduction à chaque fois : c\'est le travail du serveur DNS (<code>10.10.20.53</code>), pas sa destination. <code>10.10.10.42</code>, c\'est le poste de Quentin lui-même.' },
  { p: 'Une adresse IPv4 s\'écrit avec quatre nombres de 0 à 255. Laquelle est impossible ?', o: ['192.168.8.104', '10.10.40.137', '10.10.20.281'], a: 2, w: 'Chacun des quatre nombres tient sur un octet (8 bits) : il va de 0 à 255. <code>281</code> est donc impossible. Les deux autres sont valides, même si <code>192.168.8.104</code> n\'appartient pas à Aurora.' },
  { p: 'Toutes les machines d\'Aurora ont une adresse qui commence par <code>10.10.</code> Une borne du stade affiche <code>169.254.12.7</code>. Que peux-tu en dire ?', o: ['C\'est une adresse d\'Aurora, rangée dans une autre zone du stade', 'Ce n\'est pas une adresse distribuée par Aurora : la borne l\'a obtenue ailleurs'], a: 1, w: 'Elle ne commence pas par <code>10.10.</code> : personne chez Aurora ne la lui a donnée. D\'où vient-elle ? C\'est la question de l\'écran suivant.' },
];
G.GAMES.nsAddr = (el, opts = {}, solve = () => {}) => K.rounds(el, AR, (b, r, done) => {
  if (!r.reveal) return choose(b, `<p>${r.p}</p>`, r.o.map(esc), r.a, r.w, done);
  b.innerHTML = `<div class="ns-g"><p>Clique sur chaque machine pour lire sa carte d'identité réseau.</p><div class="ns-cards">${MACH.map((m, j) => `<button type="button" class="ns-card" data-j="${j}" aria-expanded="false"><b>${esc(m[0])}</b><span class="ns-card-k" hidden>Nom : ${code(m[1])}<br>Adresse IP : ${code(m[2])}<br><small>${esc(m[3])}</small></span><span class="ns-card-q">Voir sa carte</span></button>`).join('')}</div></div>`;
  const seen = new Set();
  b.addEventListener('click', e => {
    const t = e.target.closest('[data-j]'); if (!t || seen.has(t.dataset.j)) return;
    seen.add(t.dataset.j); t.classList.add('on'); t.setAttribute('aria-expanded', 'true'); $(t, '.ns-card-k').hidden = false; $(t, '.ns-card-q').remove();
    if (seen.size === MACH.length) done(true, 'Chaque machine a <b>un nom</b>, pratique pour les humains, et <b>une adresse IP</b>, la seule chose que le réseau sait acheminer, comme un numéro de téléphone. Les machines d\'un même service se ressemblent : les serveurs en <code>10.10.20.x</code>, le stade en <code>10.10.40.x</code>.');
  });
}, solve, opts.intro || 'Sur un réseau, chaque machine a une <b>adresse IP</b> : quatre nombres séparés par des points, comme <code>10.10.20.80</code>. Découvre celles d\'Aurora.');

// ------------------------------------------------------------------ 7. le trajet d'une question de nom (hosts, cache, résolveurs)
const STG = [
  ['L\'application', 'ping, le navigateur… demandent au système'],
  ['/etc/hosts', 'un petit fichier local de correspondances nom → adresse'],
  ['Résolveur local 127.0.0.53', 'sur le poste, avec son cache'],
  ['Résolveur d\'Aurora', 'srv-dns01, qui sait chercher'],
  ['Serveur faisant autorité', 'celui qui détient la vraie réponse'],
];
G.GAMES.nsLookup = (el, opts = {}, solve = () => {}) => {
  let line = true, cache = false, busy = false; const did = { pingHosts: false, dig: false, pingDns: false };
  el.innerHTML = `<div class="ns-g ns-lk">
    <p>Sur <b>adm-ql01</b>, le fichier <code>/etc/hosts</code> contient une ligne oubliée. Lance les commandes et regarde quels étages chacune traverse.</p>
    <label class="ns-lk-tg"><input type="checkbox" checked> Ligne présente dans /etc/hosts : <code>10.10.20.79 intranet.aurora-sport.fr</code></label>
    <div class="ns-lk-btns"><button type="button" class="btn" data-c="ping">ping intranet.aurora-sport.fr</button><button type="button" class="btn" data-c="dig">dig intranet.aurora-sport.fr</button></div>
    <ol class="ns-lk-st">${STG.map((s, j) => `<li data-s="${j}"><b>${esc(s[0])}</b><span>${esc(s[1])}</span><em></em></li>`).join('')}</ol>
    <p class="ns-lk-res" aria-live="polite">Aucune commande lancée.</p>
    <ul class="ns-lk-todo"><li data-t="pingHosts">ping avec la ligne présente</li><li data-t="dig">dig avec la ligne présente</li><li data-t="pingDns">ping après avoir retiré la ligne</li></ul><div class="gfb"></div></div>`;
  const st = [...el.querySelectorAll('[data-s]')], res = $(el, '.ns-lk-res'), box = $(el, 'input');
  const mark = (j, cls, note) => { st[j].classList.add(cls); $(st[j], 'em').textContent = note || ''; };
  const run = c => {
    if (busy) return; busy = true; st.forEach(x => { x.className = ''; $(x, 'em').textContent = ''; });
    const steps = [];
    if (c === 'ping') {
      steps.push([0, 'pass', 'demande au système']);
      if (line) { steps.push([1, 'hit', 'trouvé : 10.10.20.79']); for (let j = 2; j < 5; j++) steps.push([j, 'skip', 'pas consulté']); }
      else { steps.push([1, 'pass', 'rien pour ce nom']); if (cache) { steps.push([2, 'hit', 'en cache : 10.10.20.80']); steps.push([3, 'skip', 'pas besoin']); steps.push([4, 'skip', 'pas besoin']); } else { steps.push([2, 'pass', 'cache vide']); steps.push([3, 'pass', 'cherche']); steps.push([4, 'hit', 'répond 10.10.20.80']); } }
    } else {
      steps.push([0, 'skip', 'dig ne passe pas par là']); steps.push([1, 'skip', 'jamais lu par dig']);
      if (cache) { steps.push([2, 'hit', 'en cache : 10.10.20.80']); steps.push([3, 'skip', 'pas besoin']); steps.push([4, 'skip', 'pas besoin']); }
      else { steps.push([2, 'pass', 'cache vide']); steps.push([3, 'pass', 'cherche']); steps.push([4, 'hit', 'répond 10.10.20.80']); }
    }
    const fin = () => {
      busy = false; const hosts = c === 'ping' && line;
      if (!hosts) cache = true;
      if (c === 'ping' && line) { did.pingHosts = true; res.innerHTML = '<b>ping part vers 10.10.20.79</b>, l\'ancien serveur : la ligne de <code>/etc/hosts</code> a répondu avant même que le DNS soit consulté.'; }
      else if (c === 'dig') { did.dig = did.dig || line; res.innerHTML = '<b>dig répond 10.10.20.80</b>. dig est l\'outil des administrateurs pour interroger le DNS <b>directement</b> : il ignore <code>/etc/hosts</code>. ' + (steps[2][1] === 'hit' ? 'Cette fois, la réponse sort du cache du résolveur local : personne d\'autre n\'a été dérangé.' : 'La réponse est maintenant gardée en <b>cache</b> (en mémoire) par le résolveur local.'); }
      else { did.pingDns = true; res.innerHTML = '<b>ping part vers 10.10.20.80</b> : sans la ligne, le système demande au DNS. ' + (steps[2][1] === 'hit' ? 'La réponse sortait du <b>cache</b> : rapide, mais si l\'adresse change, le cache garde l\'ancienne jusqu\'à son expiration.' : ''); }
      Object.keys(did).forEach(k => { if (did[k]) $(el, `[data-t="${k}"]`).classList.add('ok'); });
      if (did.pingHosts && did.dig && did.pingDns) { K.fb(el, true, '<b>Vu.</b> Les applications lisent <code>/etc/hosts</code> avant le DNS ; dig, non. Quand ping et dig ne donnent pas la même adresse, pense à ce fichier.'); solve(); }
    };
    const fast = K.reduce && K.reduce();
    let k = 0; const nx = () => { if (k >= steps.length) return fin(); const [j, cl, n] = steps[k++]; mark(j, cl, n); if (fast) nx(); else setTimeout(nx, 260); };
    nx();
  };
  el.addEventListener('click', e => { const t = e.target.closest('[data-c]'); if (t) run(t.dataset.c); });
  box.addEventListener('change', () => { line = box.checked; res.textContent = line ? 'Ligne remise dans /etc/hosts.' : 'Ligne retirée de /etc/hosts. Relance ping.'; });
};

// ------------------------------------------------------------------ 8. premier exercice au terminal (vrai simulateur du cours)
G.GAMES.nsShell = (el, opts = {}, solve = () => {}) => {
  const U = G.Uptime, lab = (LABS || []).find(l => l.id === (opts.lab || 'netsvc-1')), host = opts.host || 'adm-ql01';
  const steps = opts.steps || [];
  if (!U || !U.term || !ENG || !lab) { el.innerHTML = '<div class="ns-g"><p>Le terminal de cet exercice n\'a pas pu démarrer.</p></div>'; solve(); return; }
  const L = ENG.createLab(lab); let i = 0;
  el.innerHTML = `<div class="ns-g ns-sh"><ol class="ns-sh-steps">${steps.map((s, j) => `<li data-j="${j}">${s.t}</li>`).join('')}</ol><div class="ns-sh-term"></div><p class="ns-sh-note" aria-live="polite"></p><div class="gfb"></div></div>`;
  const li = [...el.querySelectorAll('.ns-sh-steps li')], note = $(el, '.ns-sh-note');
  const paint = () => li.forEach((x, j) => { x.classList.toggle('ok', j < i); x.classList.toggle('cur', j === i); });
  const T = U.term.create({ E: ENG, L, name: host, banner: opts.banner || `Terminal de ${host}. Tape la commande demandée puis Entrée.`, onCommand(line, r) {
    const s = steps[i]; if (!s) return; const out = (r && r.out) || '';
    if (s.re.test(line.trim()) && !(s.bad && s.bad.test(out))) { note.innerHTML = s.w || ''; i++; paint(); if (i >= steps.length) { K.fb(el, true, opts.end || '<b>Bien joué.</b>'); solve(); } }
    else if (line.trim()) note.innerHTML = 'Pas tout à fait : relis la consigne en gras. ' + (s.tip || '');
  } });
  $(el, '.ns-sh-term').appendChild(T.el); T.show && T.show(); paint();
};
})(typeof window !== 'undefined' ? window : globalThis);
