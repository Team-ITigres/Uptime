/* Uptime · Tolérer la panne et répartir la charge (BTS SIO SISR) — les huit missions.
   Chaque objectif lit l'état réel du laboratoire : configuration chargée par les programmes, porteur de l'adresse commune,
   réplication en marche, place des machines virtuelles, coupures mesurées. Jamais la frappe. */
(function (G) {
'use strict';
const HA = G.BHA;
const o = (t, c) => ({ t, c });
const ev = (L, k, p) => HA.ev(L, k, p);
const ip = n => HA.HOSTS[n].ip;
const file = (L, hn, p) => HA.fileOf(L, hn, p);
const hap = (L, hn) => L.H[hn] && HA.hapUp(L, hn) ? L.H[hn].hap : null;
const px = (L, hn, n) => { const h = hap(L, hn); return h ? h.cfg.px[n] : null; };
const back = (L, hn) => { const h = hap(L, hn), f = h && Object.values(h.cfg.px).find(p => p.type !== 'backend' && !p.stats && p.binds.some(b => b.port === 80)); return f && f.defBe ? h.cfg.px[f.defBe] : null; };
const srvOf = (L, hn, m) => { const h = hap(L, hn), b = back(L, hn); return h && b ? Object.values(h.srv).find(s => s.be === b.name && s.ip === ip(m)) : null; };
const up = s => !!s && s.op === 'UP' && !s.admin.maint && !s.admin.drain;
const running = (L, hn, u) => L.H[hn].svc[u] && L.H[hn].svc[u].active === 'active';
const starts = (L, hn, u) => running(L, hn, u) && L.H[hn].svc[u].enabled;
const sante = P => !!P && P.opts.httpchk && ((P.chkSend && P.chkSend.uri === '/sante') || (P.chk && P.chk.uri === '/sante')) && (!P.chkExpect || (P.chkExpect.type === 'status' && P.chkExpect.val === '200'));
const pannes = L => L.suivi.filter(s => s.st === 'PANNE' && s.dur != null && s.t >= 0);
const ka = (L, hn) => HA.kaInst(L, hn);
const same = (L, p) => file(L, 'srv-lb01', p) === file(L, 'srv-lb02', p);
const repl = L => L.H['srv-bdd02'].data.repl;
const vm = (L, id) => L.px.vm[id];
const J = a => a.join('\n');

G.LABS = [
/* ====================================================================== 1 */
{ id: 'btsha-1', n: 1, title: 'Deux câbles plutôt qu\'un', level: 'Fondation', mins: 20,
  routers: { pve01: {} }, consoles: ['pve', 'salle', 'site'], firstWindow: 't:pve01',
  brief: `<p><code>pve01</code> porte tout l'outil de prêt, et il est relié au réseau par <b>un seul câble</b>. Il a pourtant deux cartes : <code>eno1</code> et <code>eno2</code>. Quentin a branché le second câble ce matin et préparé les switchs.</p><p>Tu es en <b>root</b>, l'administrateur total, sur cette machine. « Réinitialiser » remet tout à neuf : tu ne peux rien casser. Suis l'ordre :</p>
<ol><li>Regarde les cartes : <code>ip -br link</code>, puis le fichier réseau : <code>cat /etc/network/interfaces</code>.</li><li>Garde une copie : <code>cp /etc/network/interfaces /root/interfaces.avant</code>.</li><li>Ajoute l'agrégat, déjà écrit dans un modèle : <code>cat /root/modeles/bond0.txt &gt;&gt; /etc/network/interfaces</code>.</li><li>Branche le pont dessus : <code>sed -i 's/bridge-ports eno1/bridge-ports bond0/' /etc/network/interfaces</code>.</li><li>Applique : <code>ifreload -a</code>, puis lis <code>/proc/net/bonding/bond0</code>.</li><li>Coupe un câble : <code>ip link set eno1 down</code>. Fais un <code>ping -c 2 10.20.99.1</code>, relis l'état, puis remets la carte : <code>ip link set eno1 up</code>.</li></ol>`,
  objectives: [
    o('Une copie de l\'ancien fichier réseau existe dans /root', L => { const t = file(L, 'pve01', '/root/interfaces.avant'); return !!t && /bridge-ports eno1/.test(t); }),
    o('bond0 réunit eno1 et eno2, en mode 802.3ad', L => { const b = L.px.node.pve01.net.bond; return !!b && b.mode === '802.3ad' && b.slaves.length === 2; }),
    o('Les câbles sont vérifiés toutes les 100 ms (miimon)', L => { const b = L.px.node.pve01.net.bond; return !!b && b.miimon > 0 && b.miimon <= 200; }),
    o('L\'agrégat reviendra seul après un redémarrage', L => { const b = L.px.node.pve01.net.bond; return !!b && b.auto; }),
    o('Un câble a été coupé, et pve01 est resté joignable', L => ev(L, 'une-jambe', e => e.host === 'pve01' && e.mode === '802.3ad')),
    o('À la fin, les deux câbles travaillent', L => { const b = L.px.node.pve01.net.bond; return !!b && b.slaves.length === 2 && b.slaves.every(e => HA.ethUp(L, 'pve01', e)) && ev(L, 'une-jambe'); }),
  ],
  hints: [
    'Tout est dans le brief, dans l\'ordre. Le fichier <code>/etc/network/interfaces</code> décrit le réseau ; rien ne change tant que tu n\'as pas lancé <code>ifreload -a</code>.',
    'Le modèle décrit <code>bond0</code>. Il reste à dire au pont <code>vmbr0</code> de s\'y brancher : sa ligne <code>bridge-ports</code> doit citer <code>bond0</code>, plus <code>eno1</code>.',
    'Pour vérifier : <code>cat /proc/net/bonding/bond0</code> doit montrer <b>IEEE 802.3ad</b> et deux blocs « Slave Interface », tous deux avec « MII Status: up ».',
    'L\'essai de panne : <code>ip link set eno1 down</code> éteint la première carte, <code>ping -c 2 10.20.99.1</code> prouve que la seconde suffit, <code>ip link set eno1 up</code> la rallume. Sans ce dernier geste, tu laisses pve01 sur une jambe.',
  ],
  solution: { pve01: J(['ip -br link', 'cat /etc/network/interfaces', 'cp /etc/network/interfaces /root/interfaces.avant', 'cat /root/modeles/bond0.txt >> /etc/network/interfaces', "sed -i 's/bridge-ports eno1/bridge-ports bond0/' /etc/network/interfaces", 'ifreload -a', 'cat /proc/net/bonding/bond0', 'ip link set eno1 down', 'ping -c 2 10.20.99.1', 'cat /proc/net/bonding/bond0', 'ip link set eno1 up', 'ip -br link']) },
},
/* ====================================================================== 2 */
{ id: 'btsha-2', n: 2, title: 'Le premier aiguillage', level: 'Fondation', mins: 25,
  routers: { 'srv-lb01': {}, 'poste-adm': {} }, consoles: ['salle', 'site'], firstWindow: 't:srv-lb01',
  brief: `<p>L'outil de prêt a maintenant deux serveurs : <code>srv-app01</code> (10.20.10.40) et <code>srv-app02</code> (10.20.10.42). Il manque quelqu'un pour répartir les visites. C'est le rôle de <code>srv-lb01</code> (10.20.10.31), une machine neuve où HAProxy est installé, mais pas réglé.</p><p>Personne ne passe encore par elle : le service tourne pendant que tu travailles.</p>
<ul><li>Sur <b>srv-lb01</b>, ajoute à la fin de <code>/etc/haproxy/haproxy.cfg</code> un <code>frontend fe_materiel</code> qui écoute sur le port 80, et un <code>backend be_app</code> qui répartit à tour de rôle entre les deux serveurs, port 80, avec <code>check</code>.</li><li>Fais vérifier le fichier <b>avant</b> de démarrer, puis active et démarre le service.</li><li>Depuis <b>poste-adm</b>, prouve que deux visites arrivent sur deux serveurs différents : l'en-tête <code>x-servi-par</code> donne le nom.</li></ul>`,
  objectives: [
    o('srv-lb01 reçoit les visites sur le port 80', L => { const f = px(L, 'srv-lb01', 'fe_materiel'); return !!f && f.binds.some(b => b.port === 80); }),
    o('Elles sont réparties à tour de rôle entre srv-app01 et srv-app02', L => { const b = back(L, 'srv-lb01'); return !!b && /^roundrobin/.test(b.balance) && ['srv-app01', 'srv-app02'].every(m => b.servers.some(s => s.ip === ip(m) && (s.port || 80) === 80)); }),
    o('Les deux serveurs sont surveillés, et en service', L => ['srv-app01', 'srv-app02'].every(m => { const s = srvOf(L, 'srv-lb01', m); return up(s) && s.check; })),
    o('Le fichier utilisé avait été vérifié par haproxy -c', L => { const h = hap(L, 'srv-lb01'); return !!h && ev(L, 'hapcheck', e => e.host === 'srv-lb01' && e.ok && e.sha === HA.sha256(h.text)); }),
    o('HAProxy tourne et repartira avec la machine', L => starts(L, 'srv-lb01', 'haproxy')),
    o('Depuis poste-adm, les deux serveurs ont répondu à travers srv-lb01', L => ['srv-app01', 'srv-app02'].every(m => ev(L, 'curl', e => e.host === 'poste-adm' && e.via === 'srv-lb01' && e.code === 200 && e.server === m))),
  ],
  hints: [
    'Regarde d\'abord le fichier livré par Debian : <code>cat /etc/haproxy/haproxy.cfg</code>. Il contient <code>global</code> et <code>defaults</code>. On n\'y touche pas : on ajoute deux blocs à la fin.',
    'Un <code>frontend</code> dit où recevoir (<code>bind *:80</code>) et à qui transmettre (<code>default_backend be_app</code>). Un <code>backend</code> dit comment répartir (<code>balance roundrobin</code>) et liste les machines (<code>server NOM ADRESSE:80 check</code>).',
    'Ouvre le fichier avec <code>nano /etc/haproxy/haproxy.cfg</code>, ou ajoute le bloc avec <code>cat &gt;&gt; /etc/haproxy/haproxy.cfg &lt;&lt;\'EOF\'</code> : tout ce que tu tapes ensuite part dans le fichier, jusqu\'à une ligne contenant seulement <code>EOF</code>. Puis <code>haproxy -c -f /etc/haproxy/haproxy.cfg</code>, <code>systemctl enable haproxy</code> et <code>systemctl restart haproxy</code>.',
    'Sur poste-adm, lance deux fois <code>curl -sI http://10.20.10.31/</code> : <code>-s</code> pour silencieux, <code>-I</code> pour ne demander que les en-têtes. La ligne <code>x-servi-par</code> doit changer.',
  ],
  solOrder: ['srv-lb01', 'poste-adm'],
  solution: { 'srv-lb01': J(['cat /etc/haproxy/haproxy.cfg', 'haproxy -c -f /etc/haproxy/haproxy.cfg', 'curl -sI http://10.20.10.40/', 'curl -sI http://10.20.10.42/', "cat >> /etc/haproxy/haproxy.cfg <<'EOF'", '', 'frontend fe_materiel', '\tbind *:80', '\tdefault_backend be_app', '', 'backend be_app', '\tbalance roundrobin', '\tserver srv-app01 10.20.10.40:80 check', '\tserver srv-app02 10.20.10.42:80 check', 'EOF', 'haproxy -c -f /etc/haproxy/haproxy.cfg', 'systemctl enable haproxy', 'systemctl restart haproxy', 'systemctl status haproxy --no-pager', 'ss -tlnp']), 'poste-adm': J(['curl -sI http://10.20.10.31/', 'curl -sI http://10.20.10.31/']) },
},
/* ====================================================================== 3 */
{ id: 'btsha-3', n: 3, title: 'Une fois sur deux', level: 'Fondation', mins: 25,
  routers: { 'srv-lb01': {}, 'srv-app02': {}, 'poste-adm': {} }, consoles: ['stats', 'site', 'salle'], firstWindow: 'c:stats',
  brief: `<p>Jeudi, 10 h. Le nom public mène désormais à <code>srv-lb01</code>. Léa a six appels : « La page marche une fois sur deux. » Pourtant, dans la page de statistiques, les deux serveurs sont en vert.</p>
<ul><li>Trouve lequel des deux serveurs répond mal, et avec quel code.</li><li>Remplace la surveillance trop simple par un vrai contrôle de santé dans <code>be_app</code> : demander <code>/sante</code> et exiger un <b>200</b>, toutes les 2 secondes, 3 échecs pour sortir, 2 succès pour revenir.</li><li>Applique le réglage <b>sans couper</b> les visites en cours. Le mauvais serveur doit sortir tout seul.</li><li>Répare ce serveur. Il doit revenir tout seul.</li></ul>`,
  objectives: [
    o('Le contrôle de santé demande /sante et exige un 200', L => sante(back(L, 'srv-lb01'))),
    o('Il passe toutes les 2 s, avec 3 échecs pour sortir et 2 succès pour revenir', L => { const b = back(L, 'srv-lb01'); return !!b && b.servers.length === 2 && b.servers.every(s => s.check && (s.inter || 2) <= 2 && s.fall === 3 && s.rise === 2) && sante(b); }),
    o('Le mauvais serveur est sorti tout seul', L => ev(L, 'srv-down', e => e.host === 'srv-lb01' && /srv-app02$/.test(e.srv))),
    o('Le réglage a été appliqué sans redémarrer HAProxy', L => ev(L, 'hap-reloaded', e => e.host === 'srv-lb01') && !ev(L, 'hap-restart') && !ev(L, 'hap-stop')),
    o('srv-app02 parle de nouveau à la bonne base', L => L.H['srv-app02'].app.db === ip('srv-bdd01') && HA.webState(L, 'srv-app02') === 'ok'),
    o('Il est revenu dans la répartition tout seul', L => ev(L, 'srv-up', e => e.host === 'srv-lb01' && /srv-app02$/.test(e.srv)) && up(srvOf(L, 'srv-lb01', 'srv-app02'))),
  ],
  hints: [
    'Mesure avant de toucher : depuis poste-adm, demande <code>/sante</code> à chaque serveur, sans passer par le répartiteur : <code>curl -s http://10.20.10.40/sante</code>, puis <code>.42</code>.',
    'Dans la page de statistiques, la colonne LastChk dit <b>L4OK</b> : HAProxy a seulement vérifié que la porte 80 s\'ouvre. nginx l\'ouvre très bien, même quand l\'application derrière lui n\'a plus de base.',
    'Dans <code>backend be_app</code>, avant les lignes <code>server</code> : <code>option httpchk</code>, <code>http-check send meth GET uri /sante ver HTTP/1.1 hdr Host materiel.aurora-sport.fr</code>, <code>http-check expect status 200</code>, <code>default-server inter 2s fall 3 rise 2</code>. Puis <code>haproxy -c</code> et <code>systemctl reload haproxy</code>.',
    'Sur srv-app02, <code>journalctl -u materiel -n 3</code> donne la cause : une mauvaise adresse de base. Corrige-la : <code>sed -i \'s/^DB_HOST=.*/DB_HOST=10.20.10.51/\' /etc/materiel/materiel.env</code>, puis <code>systemctl restart materiel</code>. Un service ne relit ses réglages qu\'au démarrage.',
  ],
  solOrder: ['poste-adm', 'srv-lb01', 'srv-app02'],
  solution: { 'poste-adm': J(['curl -s http://10.20.10.40/sante', 'curl -s http://10.20.10.42/sante', 'tail -n 3 suivi.log']),
    'srv-lb01': J(['echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18,37', 'cp /etc/haproxy/haproxy.cfg /root/haproxy.avant', "sed -i '/^\\tbalance roundrobin/a\\\\toption httpchk\\n\\thttp-check send meth GET uri /sante ver HTTP/1.1 hdr Host materiel.aurora-sport.fr\\n\\thttp-check expect status 200\\n\\tdefault-server inter 2s fall 3 rise 2' /etc/haproxy/haproxy.cfg", 'grep -A 9 "^backend be_app" /etc/haproxy/haproxy.cfg', 'haproxy -c -f /etc/haproxy/haproxy.cfg', 'systemctl reload haproxy', 'sleep 4', 'journalctl -u haproxy -n 3 --no-pager']),
    'srv-app02': J(['journalctl -u materiel -n 3 --no-pager', 'grep DB_HOST /etc/materiel/materiel.env', "sed -i 's/^DB_HOST=.*/DB_HOST=10.20.10.51/' /etc/materiel/materiel.env", 'systemctl restart materiel', 'sleep 10', 'curl -s http://127.0.0.1/sante']) },
},
/* ====================================================================== 4 */
{ id: 'btsha-4', n: 4, title: 'Changer un serveur en plein jour', level: 'Intermédiaire', mins: 30,
  routers: { 'srv-lb01': {}, 'poste-adm': {} }, consoles: ['stats', 'site', 'pve', 'salle'], firstWindow: 't:srv-lb01',
  brief: `<p>Lundi, 14 h 30. <code>srv-app01</code> a fait son temps. Son remplaçant, <code>srv-app03</code> (10.20.10.43), est installé et testé. Karim veut l'échange <b>maintenant</b>, pendant que les clubs réservent, sans une seule erreur visible.</p>
<ul><li>Fais entrer <code>srv-app03</code> dans <code>be_app</code>, avec le cookie <code>a3</code>. Attends qu'il soit en service.</li><li>Vide <code>srv-app01</code> : plus de nouveaux visiteurs, on laisse partir ceux qui sont là. Quand il n'a plus aucune session, mets-le en maintenance.</li><li>Retire sa ligne du fichier et recharge.</li><li>Arrête sa machine virtuelle : la <b>111</b>, sur pve01. Depuis poste-adm : <code>ssh pve01 qm shutdown 111</code>.</li></ul><p>La page de statistiques permet les mêmes gestes à la souris : choisis ta façon.</p>`,
  objectives: [
    o('srv-app03 est dans la répartition, avec son propre cookie', L => { const s = srvOf(L, 'srv-lb01', 'srv-app03'), b = back(L, 'srv-lb01'); return up(s) && !!s.cookie && b.servers.filter(x => x.cookie === s.cookie).length === 1; }),
    o('srv-app01 a d\'abord été vidé (DRAIN)', L => ev(L, 'setstate', e => /srv-app01$/.test(e.srv) && e.st === 'drain')),
    o('Il est passé en maintenance quand plus personne n\'y était', L => ev(L, 'setstate', e => /srv-app01$/.test(e.srv) && e.st === 'maint' && e.scur === 0)),
    o('Sa ligne a disparu de la configuration en marche', L => { const b = back(L, 'srv-lb01'); return !!b && !b.servers.some(s => s.ip === ip('srv-app01')) && b.servers.length >= 2; }),
    o('Sa machine virtuelle est arrêtée', L => vm(L, 111).st === 'stopped'),
    o('Aucun visiteur n\'a reçu d\'erreur, du début à la fin', L => L.traffic.err === 0 && vm(L, 111).st === 'stopped'),
    o('HAProxy a été rechargé, jamais redémarré', L => ev(L, 'hap-reloaded') && !ev(L, 'hap-restart') && !ev(L, 'hap-stop')),
  ],
  hints: [
    'L\'ordre fait tout : on ajoute avant de retirer. Commence par la ligne de srv-app03, copiée sur celle de srv-app02 : <code>server srv-app03 10.20.10.43:80 check cookie a3</code>.',
    'Après <code>haproxy -c</code> et <code>systemctl reload haproxy</code>, vérifie que srv-app03 est UP. Ensuite : <code>echo "set server be_app/srv-app01 state drain" | socat stdio /run/haproxy/admin.sock</code>.',
    'Compte les sessions, 5e colonne : <code>echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,5,18</code>. Attends zéro avec <code>sleep 5</code>, puis envoie <code>state maint</code>.',
    'Retire la ligne : <code>sed -i \'/server srv-app01/d\' /etc/haproxy/haproxy.cfg</code>. Vérifie, recharge, puis sur poste-adm : <code>ssh pve01 qm shutdown 111</code>. <code>shutdown</code> demande poliment à la machine de s\'éteindre.',
  ],
  solOrder: ['srv-lb01', 'poste-adm'],
  solution: { 'srv-lb01': J(['curl -s http://10.20.10.43/sante', "sed -i '/server srv-app02/a\\\\tserver srv-app03 10.20.10.43:80 check cookie a3' /etc/haproxy/haproxy.cfg", 'tail -n 16 /etc/haproxy/haproxy.cfg', 'haproxy -c -f /etc/haproxy/haproxy.cfg', 'systemctl reload haproxy', 'sleep 5', 'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,5,18', 'echo "set server be_app/srv-app01 state drain" | socat stdio /run/haproxy/admin.sock', 'sleep 15', 'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,5,18', 'echo "set server be_app/srv-app01 state maint" | socat stdio /run/haproxy/admin.sock', "sed -i '/server srv-app01/d' /etc/haproxy/haproxy.cfg", 'haproxy -c -f /etc/haproxy/haproxy.cfg', 'systemctl reload haproxy']), 'poste-adm': J(['ssh pve01 qm shutdown 111', 'curl -sI https://materiel.aurora-sport.fr/', 'cat suivi.log']) },
  solutionSteps: ['Terminal de srv-lb01 : ajoute la ligne <code>server srv-app03 10.20.10.43:80 check cookie a3</code>, vérifie, recharge.', 'Page de statistiques : coche <b>srv-app01</b>, choisis « Set state to DRAIN », puis « Apply ».', 'Attends que sa colonne Sessions, Cur, affiche 0. Coche-le de nouveau : « Set state to MAINT », « Apply ».', 'Terminal de srv-lb01 : retire la ligne de srv-app01, vérifie, recharge.', 'Console Proxmox : nœud pve01, VM 111, bouton « Arrêter ».'],
},
/* ====================================================================== 5 */
{ id: 'btsha-5', n: 5, title: 'Deux gardiens, une adresse', level: 'Intermédiaire', mins: 35,
  routers: { 'srv-lb01': {}, 'srv-lb02': {}, 'poste-adm': {} }, consoles: ['stats', 'site', 'salle'], firstWindow: 't:srv-lb02',
  brief: `<p>Tous les clubs passent par <code>srv-lb01</code> : c'est devenu le nouveau point faible. <code>srv-lb02</code> (10.20.10.32) est prêt, avec HAProxy et keepalived installés, mais pas réglés.</p>
<ul><li>Donne à <b>srv-lb02</b> exactement la même configuration HAProxy que srv-lb01, puis active et démarre le service.</li><li>Sur <b>les deux</b>, écris <code>/etc/keepalived/keepalived.conf</code> à partir du modèle <code>/root/modeles/keepalived.conf</code>. Cinq mots à remplacer : <code>NOM</code>, <code>ETAT</code>, <code>PRIORITE</code>, <code>MOI</code> (sa propre adresse) et <code>VOISIN</code> (celle de l'autre). srv-lb01 : <code>MASTER</code>, 120. srv-lb02 : <code>BACKUP</code>, 100.</li><li>Active et démarre keepalived des deux côtés. L'adresse commune est <b>10.20.10.30</b>. Dès qu'elle répond, Quentin y fait pointer le nom public.</li><li>Prouve la relève : arrête HAProxy sur srv-lb01, visite le site depuis poste-adm, lis la durée de la coupure dans <code>suivi.log</code>, puis remets srv-lb01 en service.</li></ul>`,
  objectives: [
    o('Les deux répartiteurs ont la même configuration HAProxy, en marche', L => same(L, '/etc/haproxy/haproxy.cfg') && HA.LBS.every(n => starts(L, n, 'haproxy') && hap(L, n).text === file(L, n, '/etc/haproxy/haproxy.cfg'))),
    o('keepalived tourne sur les deux, et repartira avec eux', L => HA.LBS.every(n => starts(L, n, 'keepalived'))),
    o('Priorités 120 et 100, même groupe, même adresse 10.20.10.30', L => { const a = ka(L, 'srv-lb01'), b = ka(L, 'srv-lb02'); return !!a && !!b && a.I.prio === 120 && b.I.prio === 100 && a.I.vrid === b.I.vrid && [a, b].every(x => x.I.vips.some(v => v.split('/')[0] === HA.VIP)); }),
    o('Chacun surveille son propre HAProxy', L => HA.LBS.every(n => { const k = L.H[n].ka, i = ka(L, n); return !!i && i.I.track.some(t => k.cfg.scripts[t.name] && /haproxy/.test(k.cfg.scripts[t.name].script || '')); })),
    o('Pendant l\'essai, srv-lb02 a servi le site', L => ev(L, 'curl', e => e.host === 'poste-adm' && e.via === 'srv-lb02' && e.code === 200)),
    o('La coupure mesurée ne dépasse pas 10 secondes', L => { const p = pannes(L); return ev(L, 'svc-stop', e => e.host === 'srv-lb01' && e.unit === 'haproxy') && p.length > 0 && p.every(x => x.dur <= 10); }),
    o('À la fin, srv-lb01 porte l\'adresse, et lui seul', L => { const h = HA.vipHolders(L); return h.length === 1 && h[0] === 'srv-lb01' && HA.hapUp(L, 'srv-lb01') && ev(L, 'vrrp-master', e => e.host === 'srv-lb02'); }),
  ],
  hints: [
    'Commence par srv-lb02. Un répartiteur de secours avec une autre configuration est un piège : copie le fichier, ne le retape pas. <code>scp srv-lb01:/etc/haproxy/haproxy.cfg /etc/haproxy/haproxy.cfg</code>.',
    'Le modèle : <code>cp /root/modeles/keepalived.conf /etc/keepalived/</code>, puis remplace les cinq mots avec <code>nano</code>, ou avec <code>sed -i \'s/NOM/srv-lb02/; s/ETAT/BACKUP/; …\'</code>. Attention : MOI et VOISIN s\'inversent d\'une machine à l\'autre.',
    '<code>keepalived -t</code> vérifie le fichier : aucun message, tout va bien. Puis <code>systemctl enable --now keepalived</code>. <code>ip -br a</code> montre qui porte 10.20.10.30.',
    'L\'essai, depuis poste-adm : <code>ssh srv-lb01 systemctl stop haproxy</code>, <code>sleep 6</code>, <code>curl -sI https://materiel.aurora-sport.fr/</code>, <code>tail -n 3 suivi.log</code>. Puis <code>ssh srv-lb01 systemctl start haproxy</code> : après deux contrôles réussis, srv-lb01 reprend l\'adresse.',
  ],
  solOrder: ['srv-lb02', 'srv-lb01', 'poste-adm'],
  solution: { 'srv-lb02': J(['scp srv-lb01:/etc/haproxy/haproxy.cfg /etc/haproxy/haproxy.cfg', 'haproxy -c -f /etc/haproxy/haproxy.cfg', 'systemctl enable --now haproxy', 'cp /root/modeles/keepalived.conf /etc/keepalived/keepalived.conf', "sed -i 's/NOM/srv-lb02/; s/ETAT/BACKUP/; s/PRIORITE/100/; s/MOI/10.20.10.32/; s/VOISIN/10.20.10.31/' /etc/keepalived/keepalived.conf", 'cat /etc/keepalived/keepalived.conf', 'keepalived -t', 'systemctl enable --now keepalived']),
    'srv-lb01': J(['cp /root/modeles/keepalived.conf /etc/keepalived/keepalived.conf', "sed -i 's/NOM/srv-lb01/; s/ETAT/MASTER/; s/PRIORITE/120/; s/MOI/10.20.10.31/; s/VOISIN/10.20.10.32/' /etc/keepalived/keepalived.conf", 'keepalived -t', 'systemctl enable --now keepalived', 'sleep 6', 'ip -br a', 'tcpdump -ni ens18 vrrp -c 3', 'journalctl -u keepalived -n 4 --no-pager']),
    'poste-adm': J(['curl -sI https://materiel.aurora-sport.fr/', 'ssh srv-lb01 systemctl stop haproxy', 'sleep 6', 'curl -sI https://materiel.aurora-sport.fr/', 'ssh srv-lb02 ip -br a', 'tail -n 3 suivi.log', 'ssh srv-lb01 systemctl start haproxy', 'sleep 10', 'ssh srv-lb01 ip -br a']) },
},
/* ====================================================================== 6 */
{ id: 'btsha-6', n: 6, title: 'La base en double', level: 'Intermédiaire', mins: 35,
  routers: { 'srv-bdd01': {}, 'srv-bdd02': {}, 'poste-adm': {} }, consoles: ['site', 'salle'], firstWindow: 't:srv-bdd01',
  brief: `<p>Deux répartiteurs, deux serveurs d'application… et <b>une seule base</b>, <code>srv-bdd01</code>. <code>srv-bdd02</code> (10.20.10.52) est installée, vide. Fais-en une copie vivante.</p>
<ul><li><b>srv-bdd01, la principale.</b> Dans <code>/etc/mysql/mariadb.conf.d/70-replication.cnf</code> : <code>server_id = 1</code> et <code>log_bin = mariadb-bin</code>, sous <code>[mariadbd]</code>. Redémarre MariaDB : deux secondes de coupure, annoncées aux clubs.</li><li>Crée le compte <code>copie</code>, valable depuis <b>10.20.10.52 seulement</b>, avec le seul droit <code>REPLICATION SLAVE</code>. Mot de passe du coffre : <code>Phare-Lichen-88</code>.</li><li>Fais une copie de départ avec <code>mariadb-dump</code>, et envoie-la à srv-bdd02.</li><li><b>srv-bdd02, la copie.</b> Même fichier, avec <code>server_id = 2</code>, <code>log_bin = mariadb-bin</code> et <code>read_only = 1</code>. Redémarre, charge la copie de départ, indique la principale, lance la réplication.</li><li>Prouve que ça marche : l'état de la réplication, et le même nombre de prêts des deux côtés.</li></ul>`,
  objectives: [
    o('srv-bdd01 a le numéro 1 et tient son journal des écritures', L => { const d = L.H['srv-bdd01'].db; return !!d && d.sid === 1 && d.logbin && !d.ro; }),
    o('Le compte copie n\'existe que pour srv-bdd02, avec un seul droit', L => { const u = L.H['srv-bdd01'].data.users.filter(x => x.u === 'copie'); return u.length === 1 && u[0].h === ip('srv-bdd02') && u[0].g.length === 1 && u[0].g[0].p === 'REPLICATION SLAVE'; }),
    o('srv-bdd02 a le numéro 2 et refuse les écritures, même après un redémarrage', L => { const d = L.H['srv-bdd02'].db, c = HA.dbConf(L, 'srv-bdd02').c; return !!d && d.sid === 2 && d.ro && /^(1|on|true)$/i.test(String(c.read_only)); }),
    o('Les deux moitiés de la réplication tournent', L => { const r = repl(L); return !!r && r.io === 'Yes' && r.sql === 'Yes'; }),
    o('Les prêts de srv-bdd01 arrivent sur srv-bdd02, sans retard', L => { const a = L.H['srv-bdd01'].data, b = L.H['srv-bdd02'].data, r = repl(L); return b.base && !!r && r.ok && a.n - b.n <= 1; }),
    o('Tu as lu l\'état de la réplication, et il était bon', L => ev(L, 'replstatus', e => e.host === 'srv-bdd02' && e.ok)),
    o('Le nombre de prêts a été compté des deux côtés', L => ev(L, 'count', e => e.host === 'srv-bdd01') && ev(L, 'count', e => e.host === 'srv-bdd02')),
  ],
  hints: [
    'Fais tout srv-bdd01 d\'abord, puis tout srv-bdd02. Un fichier de réglages MariaDB commence par le nom du bloc : <code>[mariadbd]</code>. Après <code>systemctl restart mariadb</code>, contrôle : <code>mariadb -e "SHOW VARIABLES LIKE \'server_id\'"</code>.',
    'Le compte : <code>CREATE USER \'copie\'@\'10.20.10.52\' IDENTIFIED BY \'…\';</code> puis <code>GRANT REPLICATION SLAVE ON *.* TO \'copie\'@\'10.20.10.52\';</code>. Ce droit porte sur tout le serveur, d\'où <code>*.*</code>.',
    'La copie de départ : <code>mariadb-dump --single-transaction --master-data --gtid --databases materiel &gt; copie.sql</code>, puis <code>scp copie.sql srv-bdd02:</code>. Sur srv-bdd02 : <code>mariadb &lt; copie.sql</code>. Sans <code>--gtid</code>, la copie ne sait pas à partir d\'où continuer.',
    'Sur srv-bdd02 : <code>CHANGE MASTER TO MASTER_HOST=\'10.20.10.51\', MASTER_USER=\'copie\', MASTER_PASSWORD=\'Phare-Lichen-88\', MASTER_USE_GTID=slave_pos;</code> dit où aller chercher. <code>START REPLICA;</code> démarre. <code>SHOW REPLICA STATUS\\G</code> doit montrer deux fois <b>Yes</b>.',
  ],
  solOrder: ['srv-bdd01', 'srv-bdd02', 'poste-adm'],
  solution: { 'srv-bdd01': J(["cat > /etc/mysql/mariadb.conf.d/70-replication.cnf <<'EOF'", '[mariadbd]', 'server_id = 1', 'log_bin   = mariadb-bin', 'EOF', 'systemctl restart mariadb', 'mariadb', "CREATE USER 'copie'@'10.20.10.52' IDENTIFIED BY 'Phare-Lichen-88';", "GRANT REPLICATION SLAVE ON *.* TO 'copie'@'10.20.10.52';", 'exit', 'mariadb-dump --single-transaction --master-data --gtid --databases materiel > copie.sql', 'scp copie.sql srv-bdd02:']),
    'srv-bdd02': J(["cat > /etc/mysql/mariadb.conf.d/70-replication.cnf <<'EOF'", '[mariadbd]', 'server_id = 2', 'log_bin   = mariadb-bin', 'read_only = 1', 'EOF', 'systemctl restart mariadb', 'mariadb < copie.sql', 'mariadb', "CHANGE MASTER TO MASTER_HOST='10.20.10.51', MASTER_USER='copie', MASTER_PASSWORD='Phare-Lichen-88', MASTER_USE_GTID=slave_pos;", 'START REPLICA;', 'SHOW REPLICA STATUS\\G', 'exit', 'mariadb -e "SELECT COUNT(*) FROM materiel.prets"']),
    'poste-adm': J(['curl -s -X POST https://materiel.aurora-sport.fr/prets', 'ssh srv-bdd01 \'mariadb -e "SELECT COUNT(*) FROM materiel.prets"\'', 'ssh srv-bdd02 \'mariadb -e "SELECT COUNT(*) FROM materiel.prets"\'', 'cat suivi.log']) },
},
/* ====================================================================== 7 */
{ id: 'btsha-7', n: 7, title: 'À trois, on vote', level: 'Avancé', mins: 35,
  routers: { pve01: {}, 'poste-adm': {} }, consoles: ['pve', 'salle', 'site', 'stats'], firstWindow: 'c:pve',
  brief: `<p>Les trois hyperviseurs forment un cluster. Il reste deux défauts. Les deux répartiteurs tournent sur le <b>même</b> nœud. Et la supervision, <code>mon01</code> (VM <b>130</b>), n'existe qu'en un exemplaire : si pve02 meurt, plus personne ne voit rien.</p>
<ul><li>Recopie les VM <b>130</b>, <b>101</b> et <b>102</b> sur <b>pve03</b>, au moins toutes les 15 minutes : sans copie de son disque, une machine ne peut pas renaître ailleurs. Attends une première copie réussie.</li><li>Confie ces trois VM à la haute disponibilité de Proxmox.</li><li>Écris une règle qui garde 101 et 102 sur des nœuds différents. Proxmox les séparera lui-même.</li><li>Le grand essai, annoncé et surveillé : coupe l'alimentation de <b>pve02</b>. mon01 doit renaître sur pve03. Mesure, puis rallume pve02.</li></ul><p>Console ou terminal : les deux agissent sur le même cluster. Pour couper le courant : l'onglet « Banc d'essai, salle serveurs », ou <code>ipmitool</code> depuis poste-adm (voir <code>notes.txt</code>). Cette commande parle à la <b>carte d'administration</b> du serveur : un tout petit ordinateur à part, qui reste sous tension même quand le serveur est éteint.</p>`,
  objectives: [
    o('Les VM 130, 101 et 102 ont une copie sur un autre nœud, toutes les 15 minutes au plus', L => [130, 101, 102].every(i => Object.values(L.px.rep).some(j => j.vm === i && j.min <= 15 && j.target !== vm(L, i).node && j.last != null) && (ev(L, 'rep-add', e => e.id === i && e.target === 'pve03')))),
    o('Les VM 130, 101 et 102 sont confiées à la haute disponibilité', L => [130, 101, 102].every(i => L.px.ha.res[i] && L.px.ha.res[i].state === 'started')),
    o('Une règle garde les deux répartiteurs séparés', L => HA.negatives(L, 101).includes(102)),
    o('Les deux répartiteurs sont sur deux nœuds différents', L => vm(L, 101).node !== vm(L, 102).node),
    o('pve02 est tombé, et mon01 a redémarré ailleurs toute seule', L => ev(L, 'power', e => e.node === 'pve02' && !e.on) && ev(L, 'ha-recover', e => e.id === 130 && e.from === 'pve02')),
    o('Pendant l\'essai, les clubs n\'ont pas attendu plus de 10 secondes', L => ev(L, 'ha-recover') && pannes(L).every(p => p.dur <= 10) && HA.service(L).st === 'OK'),
    o('À la fin, trois votes sur trois et aucune machine arrêtée', L => HA.quorum(L).votes === 3 && ev(L, 'ha-recover') && Object.values(L.px.vm).every(v => v.st === 'running')),
  ],
  hints: [
    'Regarde d\'abord : <code>pvecm status</code> (trois votes), <code>qm list</code> sur pve01 (101 et 102 y sont toutes les deux). La réplication d\'abord, la haute disponibilité ensuite.',
    'La copie : <code>pvesr create-local-job 130-0 pve03 --schedule "*/15"</code>, puis de même avec 101-0 et 102-0. Attends une demi-minute. Puis <code>ha-manager add vm:130</code>, et de même pour 101 et 102.',
    'La règle : <code>ha-manager rules add resource-affinity repartiteurs-separes --affinity negative --resources vm:101,vm:102</code>. Quelques secondes après, <code>ha-manager status</code> montre deux nœuds différents.',
    'L\'essai, depuis poste-adm : <code>ipmitool -I lanplus -H 10.20.99.42 -U astreinte -f ~/.ipmi chassis power off</code>. Proxmox attend environ deux minutes avant d\'agir : <code>sleep 120</code>, puis <code>sleep 60</code>. Vérifie avec <code>ssh pve01 ha-manager status</code>, et rallume avec <code>chassis power on</code>.',
  ],
  solOrder: ['pve01', 'poste-adm'],
  solution: { pve01: J(['pvecm status', 'qm list', 'pvesr create-local-job 130-0 pve03 --schedule "*/15"', 'pvesr create-local-job 101-0 pve03 --schedule "*/15"', 'pvesr create-local-job 102-0 pve03 --schedule "*/15"', 'sleep 30', 'pvesr list', 'ha-manager add vm:130', 'ha-manager add vm:101', 'ha-manager add vm:102', 'ha-manager rules add resource-affinity repartiteurs-separes --affinity negative --resources vm:101,vm:102', 'sleep 20', 'ha-manager status', 'ha-manager rules config']), 'poste-adm': J(['cat notes.txt', 'ipmitool -I lanplus -H 10.20.99.42 -U astreinte -f ~/.ipmi chassis power off', 'sleep 120', 'sleep 60', 'ssh pve01 ha-manager status', 'ssh pve01 pvecm status', 'cat suivi.log', 'ipmitool -I lanplus -H 10.20.99.42 -U astreinte -f ~/.ipmi chassis power on', 'sleep 90', 'ssh pve01 ha-manager status']) },
  solutionSteps: ['Console Proxmox, centre de données, « Réplication » : « Ajouter » un travail pour chacune des VM 130, 101 et 102, cible pve03, planification */15. Attends la première synchronisation.', 'Centre de données, « HA » : « Ajouter » les ressources 130, 101 et 102, état « started ».', '« Règles d\'affinité » : ajoute une règle « Séparer » avec 101 et 102.', 'Banc d\'essai, La salle : débranche l\'alimentation de pve02. Attends environ deux minutes : mon01 redémarre sur pve03.', 'Rebranche pve02, et attends les trois votes.'],
},
/* ====================================================================== 8 */
{ id: 'btsha-8', n: 8, title: 'Veille de match', level: 'Avancé', mins: 45,
  routers: { 'poste-adm': {}, 'srv-lb01': {}, 'srv-lb02': {}, 'srv-bdd02': {}, pve01: {} }, consoles: ['salle', 'stats', 'pve', 'site'], firstWindow: 'c:salle',
  brief: `<p>Vendredi, 9 h. Demain, 140 clubs viennent chercher leur matériel avant le derby. Tout est au vert, personne ne se plaint. Karim : « Je ne veux pas savoir si ça marche. Je veux savoir si ça <b>tiendra</b>. »</p><p>Depuis mardi, Quentin a fait changer la mémoire d'un nœud et retouché plusieurs réglages. Pour les travaux, il a sorti les répartiteurs de la haute disponibilité. « J'ai tout remis. Enfin, je crois. »</p><p>Contrôle chaque secours. Il y a des défauts : aucun ne se voit tant que rien ne tombe.</p>
<ul><li><b>Répartiteurs</b> : même configuration des deux côtés, une adresse commune portée par un seul, deux hyperviseurs différents.</li><li><b>Base</b> : la copie est vivante et à jour.</li><li><b>Essai 1</b> : coupe <code>srv-lb01</code> net, comme une panne (<code>qm stop 101</code>, sur le nœud qui la porte). Le site doit revenir en 10 secondes au plus. Rallume-la.</li><li><b>Essai 2</b> : arrête MariaDB sur <code>srv-bdd01</code>. Le site doit passer en consultation seule. Remets-la en marche.</li><li>Écris le compte rendu pour Karim dans <code>~/essais.txt</code>, sur poste-adm : une ligne par essai, avec la machine arrêtée, ce que les clubs ont vu, et la <b>durée mesurée</b> en secondes. Finis par une phrase de conclusion.</li></ul>`,
  objectives: [
    o('Les deux répartiteurs ont la même configuration, chargée', L => same(L, '/etc/haproxy/haproxy.cfg') && HA.LBS.every(n => hap(L, n) && hap(L, n).text === file(L, n, '/etc/haproxy/haproxy.cfg') && back(L, n) && ['srv-app02', 'srv-app03'].every(m => up(srvOf(L, n, m))))),
    o('L\'adresse commune n\'a plus qu\'un porteur : srv-lb01', L => { const h = HA.vipHolders(L), b = ka(L, 'srv-lb02'); return h.length === 1 && h[0] === 'srv-lb01' && !!b && b.I.peers.includes(ip('srv-lb01')); }),
    o('La copie de la base est vivante et à jour', L => { const r = repl(L), a = L.H['srv-bdd01'].data, b = L.H['srv-bdd02'].data; return !!r && r.ok && a.n - b.n <= 1; }),
    o('Les deux répartiteurs sont sur deux hyperviseurs différents', L => vm(L, 101).node !== vm(L, 102).node),
    o('Essai 1 : srv-lb01 coupée net, le site revenu en 10 s au plus, puis srv-lb01 rallumée', L => { const e = L.ev.find(x => x.k === 'vmstop' && x.id === 101 && x.hard); return !!e && L.suivi.some(s => s.st === 'PANNE' && s.t >= e.t && s.dur != null && s.dur <= 10) && vm(L, 101).st === 'running' && HA.hapUp(L, 'srv-lb01'); }),
    o('Essai 2 : srv-bdd01 arrêtée, consultation seule, puis tout est revenu', L => ev(L, 'svc-stop', e => e.host === 'srv-bdd01' && e.unit === 'mariadb') && L.suivi.some(s => s.st === 'LECTURE' && s.dur != null) && HA.service(L).st === 'OK' && running(L, 'srv-bdd01', 'mariadb')),
    o('Karim a son compte rendu, avec les durées réellement mesurées', L => { const t = file(L, 'poste-adm', '/root/essais.txt') || ''; const nums = (t.match(/\d+/g) || []).map(Number), near = d => nums.some(n => Math.abs(n - d) <= 1), e = L.ev.find(x => x.k === 'vmstop' && x.id === 101 && x.hard); const p = e && L.suivi.find(s => s.st === 'PANNE' && s.t >= e.t && s.dur != null), l = L.suivi.find(s => s.st === 'LECTURE' && s.dur != null); return t.trim().split('\n').filter(x => x.trim().length > 20).length >= 3 && /srv-lb01/.test(t) && /srv-bdd01/.test(t) && /consult|lecture/i.test(t) && !!p && !!l && near(p.dur) && near(l.dur); }),
  ],
  hints: [
    'Compare au lieu de deviner. Le même contrôle sur les deux répartiteurs : <code>sha256sum /etc/haproxy/haproxy.cfg</code>, <code>ip -br a</code>. Sur srv-bdd02 : <code>mariadb -e "SHOW REPLICA STATUS\\G"</code>. Sur pve01 : <code>qm list</code>.',
    'Deux porteurs de la même adresse : chacun croit l\'autre mort. Ils ne s\'entendent pas. Relis le bloc <code>unicast_peer</code> de chaque <code>keepalived.conf</code> : l\'adresse du voisin est-elle la bonne ?',
    'Réparations : <code>scp srv-lb01:/etc/haproxy/haproxy.cfg /etc/haproxy/</code> puis un <code>reload</code> ; <code>sed -i \'s/10.20.10.13/10.20.10.31/\'</code> dans keepalived.conf puis un <code>restart</code> ; <code>START REPLICA;</code> ; <code>qm migrate 102 pve02 --online --with-local-disks</code>, qui déplace la machine 102 vers pve02 sans l\'arrêter, disques compris.',
    'Les essais, depuis poste-adm : <code>ssh pve01 qm stop 101</code>, <code>sleep 15</code>, <code>tail -n 2 suivi.log</code>, <code>ssh pve01 qm start 101</code>. Puis <code>ssh srv-bdd01 systemctl stop mariadb</code>, <code>sleep 20</code>, <code>ssh srv-bdd01 systemctl start mariadb</code>. Les durées sont dans suivi.log, après le mot « apres ». Écris le compte rendu avec <code>nano essais.txt</code>.',
  ],
  solOrder: ['srv-lb01', 'srv-lb02', 'srv-bdd02', 'pve01', 'poste-adm'],
  solution: { 'srv-lb01': J(['sha256sum /etc/haproxy/haproxy.cfg', 'ip -br a', 'grep -A 2 unicast_peer /etc/keepalived/keepalived.conf']),
    'srv-lb02': J(['sha256sum /etc/haproxy/haproxy.cfg', 'ip -br a', 'cp /etc/haproxy/haproxy.cfg /root/haproxy.avant', 'scp srv-lb01:/etc/haproxy/haproxy.cfg /etc/haproxy/haproxy.cfg', 'diff /root/haproxy.avant /etc/haproxy/haproxy.cfg', 'haproxy -c -f /etc/haproxy/haproxy.cfg', 'systemctl reload haproxy', 'grep -A 2 unicast_peer /etc/keepalived/keepalived.conf', "sed -i 's/10.20.10.13/10.20.10.31/' /etc/keepalived/keepalived.conf", 'keepalived -t', 'systemctl restart keepalived', 'sleep 5', 'ip -br a']),
    'srv-bdd02': J(['mariadb -e "SHOW REPLICA STATUS\\G"', 'mariadb -e "START REPLICA"', 'mariadb -e "SHOW REPLICA STATUS\\G"']),
    pve01: J(['pvecm status', 'qm list', 'qm migrate 102 pve02 --online --with-local-disks', 'qm list']),
    'poste-adm': J(['ssh pve01 qm stop 101', 'sleep 15', 'ssh pve01 qm start 101', 'sleep 40', 'tail -n 3 suivi.log', 'ssh srv-bdd01 systemctl stop mariadb', 'sleep 20', 'curl -s https://materiel.aurora-sport.fr/', 'ssh srv-bdd01 systemctl start mariadb', 'sleep 5', 'tail -n 4 suivi.log', "cat > essais.txt <<'EOF'", 'Essai 1 : srv-lb01 coupee net. Le site n\'a plus repondu pendant 3 secondes, puis srv-lb02 a pris le relais.', 'Essai 2 : srv-bdd01 arretee. Les clubs ont pu consulter, sans reserver, pendant 23 secondes.', 'Conclusion : une panne de repartiteur ou de base ne vide pas le guichet demain.', 'EOF', 'cat essais.txt', 'ssh srv-bdd02 \'mariadb -e "SHOW REPLICA STATUS\\G"\'']) },
},
];
// Une mission peut aussi être appliquée d'un bloc : la même solution, rejouée par le même interpréteur.
for (const l of G.LABS) l.solve = L => { for (const r of l.solOrder || Object.keys(l.solution)) { const S = HA.engine.session(L, r); for (const x of l.solution[r].split('\n')) HA.engine.exec(S, x); } };
HA.labs = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);
