/* Uptime · Haute disponibilité — 8 missions. Chaque objectif vérifie l'état réel du laboratoire (configuration chargée
   par les démons, état des sondes, maître VRRP, règles nftables, placement Pacemaker), jamais la frappe. */
(function (G) {
'use strict';
const HA = G.HA;
const o = (t, c) => ({ t, c });
const ev = (L, k, p) => HA.ev(L, k, p);
const evs = (L, k, p) => L.ev.filter(e => e.k === k && (!p || p(e)));
const hap = (L, hn) => (L.H[hn] && HA.hapUp(L, hn)) ? L.H[hn].hap : null;
const px = (L, hn, name) => { const h = hap(L, hn); return h ? h.cfg.px[name] : null; };
const srv = (L, hn, key) => { const h = hap(L, hn); return h ? h.srv[key] : null; };
const fe = (L, hn) => px(L, hn, 'fe_billetterie');
const bindsOn = (P, ip, port) => !!P && P.binds.some(b => b.port === port && (b.addr === ip || b.addr === '*'));
const ipOf = n => HA.HOSTS[n].ip;
const isUp = s => !!s && s.op === 'UP' && !s.admin.maint && !s.admin.drain;
const loadedIsFile = (L, hn) => { const h = hap(L, hn); return !!h && h.text === HA.fileOf(L, hn, '/etc/haproxy/haproxy.cfg'); };
const sinceCount = (L, k, p) => evs(L, k, p).length;
const httpchkOk = P => !!P && P.opts.httpchk && ((P.chkSend && P.chkSend.uri === '/health' && /aurora-sport\.fr/.test(P.chkSend.hdrs.host || '')) || (P.chk && P.chk.uri === '/health')) && (!P.chkExpect || (P.chkExpect.type === 'status' && P.chkExpect.val === '200') || (P.chkExpect.type === 'string' && /ok/.test(P.chkExpect.val)));
const fwdOn = (L, hn) => { const f = fe(L, hn), b = px(L, hn, 'be_web'); return !!((f && f.opts.forwardfor) || (b && b.opts.forwardfor)); };
const ka = (L, hn) => L.H[hn] && L.H[hn].ka ? HA.kaInst(L, hn) : null;
const kaCfg = (L, hn) => { const i = ka(L, hn); return i ? i.I : null; };
const tracksHap = (L, hn) => { const k = L.H[hn].ka; const I = kaCfg(L, hn); if (!I) return null; for (const t of I.track) { const sc = k.cfg.scripts[t.name]; const st = k.scripts[t.name]; if (sc && st && st.valid.ok && /haproxy/.test(sc.script || '')) return { w: t.weight != null ? t.weight : sc.weight }; } return null; };
const nonlocal = (L, hn) => L.H[hn].sysctl['net.ipv4.ip_nonlocal_bind'] === 1 && Object.entries(L.H[hn].files).some(([p, f]) => /^\/etc\/sysctl\.(d\/.+\.conf|conf)$/.test(p) && /^\s*net\.ipv4\.ip_nonlocal_bind\s*=\s*1\s*$/m.test(f.body));
const pemOk = (L, hn) => { const f = L.H[hn].files['/etc/haproxy/certs/billetterie.pem']; return !!f && /BEGIN CERTIFICATE/.test(f.body) && /PRIVATE KEY/.test(f.body) && /^[46]00$/.test(f.mode); };
const vipCurl = (L, via) => ev(L, 'curl', e => e.code >= 200 && e.code < 400 && e.via === via && (e.ip === HA.VIP || e.ip === HA.NAME || /10\.10\.20\.90|billetterie/.test(e.url)));

G.LABS = [
/* ====================================================================== 1 */
{
  id: 'ha-1', n: 1, title: 'Un répartiteur devant la billetterie', level: 'Fondation', mins: 20,
  routers: { lb01: {} }, firstWindow: 't:lb01',
  brief: `<p>Aujourd'hui, le pare-feu <code>fw01</code> envoie tout le trafic public de la billetterie vers <b>un seul serveur</b>, <code>web01</code>. Karim veut un répartiteur devant <code>web01</code> et <code>web02</code> avant la reprise des ventes. Le serveur <code>lb01</code> (10.10.20.91) est installé avec HAProxy 3.0 et la configuration par défaut de Debian, sans aucun frontal.</p>
<ul><li>Ajoute un frontal <code>fe_billetterie</code> qui écoute sur <code>10.10.20.91:80</code> et un backend <code>be_web</code> en <i>roundrobin</i> vers <code>web01</code> (10.10.20.80) et <code>web02</code> (10.10.20.81), port 80, avec sonde.</li>
<li>Valide le fichier avec <code>haproxy -c</code> avant de démarrer, active le service au démarrage.</li>
<li>Prouve la répartition : deux requêtes à travers lb01 doivent être servies par deux frontaux différents (en-tête <code>x-served-by</code>).</li></ul>
<p>Quentin basculera la traduction d'adresse de <code>fw01</code> vers lb01 quand tu auras fini.</p>`,
  objectives: [
    o('lb01 écoute sur 10.10.20.91:80 avec un frontal fe_billetterie', L => bindsOn(fe(L, 'lb01'), ipOf('lb01'), 80)),
    o('Le backend par défaut répartit entre web01 et web02 (port 80) en roundrobin', L => { const f = fe(L, 'lb01'); const b = f && f.defBe && px(L, 'lb01', f.defBe); return !!b && /^roundrobin/.test(b.balance) && ['web01', 'web02'].every(w => b.servers.some(s => s.ip === ipOf(w) && (s.port || 80) === 80)); }),
    o('Les deux serveurs sont sondés et UP', L => { const f = fe(L, 'lb01'); const be = f && f.defBe; return !!be && ['web01', 'web02'].every(w => { const s = Object.values(hap(L, 'lb01').srv).find(x => x.be === be && x.ip === ipOf(w)); return s && s.check && isUp(s); }); }),
    o('La configuration chargée a été validée par haproxy -c', L => { const h = hap(L, 'lb01'); return !!h && ev(L, 'hapcheck', e => e.host === 'lb01' && e.ok && e.sha === HA.sha256(h.text)); }),
    o('HAProxy actif et activé au démarrage', L => !!hap(L, 'lb01') && L.H.lb01.svc.haproxy.enabled),
    o('Réponses 200 de web01 et de web02 obtenues à travers lb01', L => ['web01', 'web02'].every(w => ev(L, 'curl', e => e.via === 'lb01' && e.code === 200 && e.server === w))),
  ],
  hints: [
    'Commence par regarder ce qui existe : <code>cat /etc/haproxy/haproxy.cfg</code>, puis <code>haproxy -c -f /etc/haproxy/haproxy.cfg</code>. Le message « no listener » dit qu\'il manque un frontal.',
    'Un frontal reçoit (<code>bind</code>) et choisit un backend (<code>default_backend</code>) ; un backend liste ses serveurs (<code>server NOM IP:PORT check</code>) et son algorithme (<code>balance roundrobin</code>). Ajoute les deux sections à la fin du fichier avec <code>nano</code> ou <code>cat &gt;&gt; /etc/haproxy/haproxy.cfg &lt;&lt;\'EOF\'</code>.',
    'Après <code>haproxy -c -f /etc/haproxy/haproxy.cfg</code> (« Configuration file is valid »), lance <code>systemctl enable haproxy</code> puis <code>systemctl restart haproxy</code>.',
    'Teste deux fois : <code>curl -sI http://10.10.20.91/</code>. L\'en-tête <code>x-served-by</code> doit alterner. Contrôle les sondes : <code>echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18</code>.',
  ],
  solution: { lb01: [
    'cat /etc/haproxy/haproxy.cfg',
    'haproxy -c -f /etc/haproxy/haproxy.cfg',
    'ip -br a',
    'curl -sI http://10.10.20.80/',
    'curl -sI http://10.10.20.81/',
    "cat >> /etc/haproxy/haproxy.cfg <<'EOF'",
    '',
    'frontend fe_billetterie',
    '\tbind 10.10.20.91:80',
    '\tdefault_backend be_web',
    '',
    'backend be_web',
    '\tbalance roundrobin',
    '\tserver web01 10.10.20.80:80 check',
    '\tserver web02 10.10.20.81:80 check',
    'EOF',
    'haproxy -c -f /etc/haproxy/haproxy.cfg',
    'systemctl enable haproxy',
    'systemctl restart haproxy',
    'systemctl status haproxy --no-pager',
    'ss -tlnp',
    'curl -sI http://10.10.20.91/',
    'curl -sI http://10.10.20.91/',
    'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18',
  ].join('\n') },
},
/* ====================================================================== 2 */
{
  id: 'ha-2', n: 2, title: 'Des sondes qui disent la vérité', level: 'Fondation', mins: 25,
  routers: { lb01: {}, web02: {} }, firstWindow: 't:lb01', solOrder: ['lb01', 'web02'],
  brief: `<p>Depuis vingt minutes, Léa reçoit des appels : « une fois sur deux, la billetterie affiche <i>502 Bad Gateway</i> ». Pourtant, la page de statistiques de lb01 montre <code>web01</code> et <code>web02</code> tous les deux <b>UP</b>.</p>
<ul><li>Trouve pourquoi HAProxy continue d'envoyer des clients à un serveur qui répond 502.</li>
<li>Remplace la sonde de <code>be_web</code> par une vraie sonde applicative : <code>GET /health</code> en HTTP/1.1 avec l'en-tête <code>Host: billetterie.aurora-sport.fr</code>, statut <b>200</b> attendu, toutes les 2 s, 3 échecs pour sortir, 2 succès pour revenir.</li>
<li>Applique la configuration <b>sans couper</b> les connexions en cours, constate que web02 sort de la rotation, puis répare web02 et regarde-le revenir seul.</li></ul>`,
  objectives: [
    o('be_web sonde GET /health (HTTP/1.1, Host de la billetterie) et attend un 200', L => httpchkOk(px(L, 'lb01', 'be_web'))),
    o('Rythme des sondes : inter 2 s au plus, fall 3, rise 2 sur chaque serveur de be_web', L => { const b = px(L, 'lb01', 'be_web'); return !!b && b.servers.length >= 2 && b.servers.every(s => s.check && (s.inter || 2) <= 2 && s.fall === 3 && s.rise === 2); }),
    o('La nouvelle sonde a sorti web02 de la rotation tant qu\'il répondait 502', L => ev(L, 'srv-down', e => e.host === 'lb01' && e.srv === 'be_web/web02')),
    o('Configuration appliquée par un rechargement (reload), sans redémarrage', L => ev(L, 'hap-reloaded', e => e.host === 'lb01') && !ev(L, 'hap-restart') && !ev(L, 'hap-stop') && loadedIsFile(L, 'lb01')),
    o('Cause traitée : l\'application billetterie de web02 est relancée', L => L.H.web02.svc.billetterie.active === 'active' && HA.webState(L, 'web02') === 'ok'),
    o('web02 est revenu UP de lui-même après deux sondes réussies', L => ev(L, 'srv-up', e => e.host === 'lb01' && e.srv === 'be_web/web02') && isUp(srv(L, 'lb01', 'be_web/web02'))),
  ],
  hints: [
    'Mesure le symptôme : répète <code>curl -s -o /dev/null -w "%{http_code}\\n" http://10.10.20.91/</code>. Puis regarde la colonne <code>check_status</code> : <code>echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18,37</code>. <b>L4OK</b> veut dire « le port TCP répond », rien de plus.',
    'Sur web02 : <code>curl -s http://127.0.0.1/health</code>, <code>systemctl status billetterie</code> et <code>journalctl -u billetterie -n 12 --no-pager</code>. nginx répond, l\'application derrière est morte.',
    'Dans <code>be_web</code>, ajoute <code>option httpchk</code>, <code>http-check send meth GET uri /health ver HTTP/1.1 hdr Host billetterie.aurora-sport.fr</code>, <code>http-check expect status 200</code> et <code>default-server inter 2s fall 3 rise 2</code> (avant les lignes <code>server</code>). Valide avec <code>haproxy -c</code> puis <code>systemctl reload haproxy</code>.',
    'Après le rechargement, <code>journalctl -u haproxy -n 4 --no-pager</code> doit montrer « Server be_web/web02 is DOWN, reason: Layer7 wrong status, code: 502 ». Sur web02 : <code>systemctl restart billetterie</code>, puis attends quelques secondes et relis l\'état des serveurs.',
  ],
  solution: {
    lb01: [
      'curl -s -o /dev/null -w "%{http_code}\\n" http://10.10.20.91/',
      'curl -s -o /dev/null -w "%{http_code}\\n" http://10.10.20.91/',
      'curl -s -o /dev/null -w "%{http_code}\\n" http://10.10.20.91/',
      'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18,37',
      'grep -n -A4 "^backend be_web" /etc/haproxy/haproxy.cfg',
      "sed -i '/^backend be_web/,$d' /etc/haproxy/haproxy.cfg",
      "cat >> /etc/haproxy/haproxy.cfg <<'EOF'",
      'backend be_web',
      '\tbalance roundrobin',
      '\toption httpchk',
      '\thttp-check send meth GET uri /health ver HTTP/1.1 hdr Host billetterie.aurora-sport.fr',
      '\thttp-check expect status 200',
      '\tdefault-server inter 2s fall 3 rise 2',
      '\tserver web01 10.10.20.80:80 check',
      '\tserver web02 10.10.20.81:80 check',
      'EOF',
      'haproxy -c -f /etc/haproxy/haproxy.cfg',
      'systemctl reload haproxy',
      'sleep 3',
      'echo "show servers state be_web" | socat stdio /run/haproxy/admin.sock',
      'journalctl -u haproxy -n 4 --no-pager',
    ].join('\n'),
    web02: [
      'curl -s http://127.0.0.1/health',
      'systemctl status billetterie --no-pager',
      'journalctl -u billetterie -n 12 --no-pager',
      'systemctl restart billetterie',
      'systemctl is-active billetterie',
      'sleep 10',
      'curl -s http://127.0.0.1/health',
      'ssh lb01 journalctl -u haproxy -n 2 --no-pager',
    ].join('\n'),
  },
},
/* ====================================================================== 3 */
{
  id: 'ha-3', n: 3, title: 'Le panier qui se vide', level: 'Intermédiaire', mins: 30,
  routers: { lb01: {}, web01: {}, web02: {} }, firstWindow: 't:lb01', solOrder: ['lb01', 'web01', 'web02'],
  brief: `<p>Thomas remonte deux plaintes de supporters : leur <b>panier se vide</b> au milieu d'un achat, et le module anti-fraude bloque tout le monde d'un coup. L'application garde les paniers <b>en mémoire locale</b> sur chaque frontal (pas de session partagée avant la refonte de 2027), et ses journaux ne voient qu'une seule adresse cliente : celle de lb01.</p>
<ul><li>Rends la répartition <b>persistante</b> : HAProxy insère un cookie <code>SRVID</code> (valeurs <code>w1</code>, <code>w2</code>), sans cache, invisible du JavaScript.</li>
<li>Transmets l'adresse du client dans <code>X-Forwarded-For</code>, et fais confiance à cet en-tête sur web01 et web02 <b>uniquement s'il vient des répartiteurs</b> (10.10.20.91 et 10.10.20.92).</li>
<li>Envoie les appels <code>/api/</code> vers un backend <code>be_api</code> en <i>leastconn</i>, sondé comme <code>be_web</code>.</li></ul>`,
  objectives: [
    o('be_web insère un cookie SRVID (insert, indirect, nocache) avec une valeur distincte par serveur', L => { const b = px(L, 'lb01', 'be_web'); if (!b || !b.cookie || b.cookie.name !== 'SRVID' || b.cookie.mode !== 'insert' || !b.cookie.indirect || !b.cookie.nocache) return false; const v = b.servers.map(s => s.cookie).filter(Boolean); return v.length === b.servers.length && new Set(v).size === v.length; }),
    o('Persistance prouvée : un client qui présente SRVID est servi par le frontal désigné', L => ev(L, 'curl', e => e.via === 'lb01' && e.code === 200 && e.cookies && e.cookies.SRVID && (() => { const b = px(L, 'lb01', 'be_web'); const s = b && b.servers.find(x => x.cookie === e.cookies.SRVID); return !!s && HA.byIp(s.ip) === e.server; })())),
    o('HAProxy ajoute X-Forwarded-For vers les frontaux', L => fwdOn(L, 'lb01')),
    o('web01 et web02 journalisent la vraie adresse des clients (real_ip limité aux répartiteurs)', L => ['web01', 'web02'].every(w => { const r = L.H[w].ngx.realip; return !!r && r.header && r.header.toLowerCase() === 'x-forwarded-for' && r.from.includes(ipOf('lb01')) && !r.from.some(c => /\/(0|8|16)$/.test(c)); })),
    o('/api/ part vers be_api (leastconn, sondé) et une requête API y a été servie', L => { const f = fe(L, 'lb01'), b = px(L, 'lb01', 'be_api'); return !!f && !!b && /^leastconn/.test(b.balance) && b.servers.length >= 2 && b.servers.every(s => s.check) && f.useBe.some(u => u.be === 'be_api') && ev(L, 'curl', e => e.be === 'be_api' && e.code === 200); }),
    o('nginx -t validé puis nginx rechargé sur web01 et web02', L => ['web01', 'web02'].every(w => ev(L, 'nginx-t', e => e.host === w && e.ok) && ev(L, 'nginx-start', e => e.host === w))),
  ],
  hints: [
    'Constate : <code>curl -sI http://10.10.20.91/</code> plusieurs fois (le serveur change à chaque requête) et, sur web01, <code>tail -n 3 /var/log/nginx/access.log</code> (toutes les requêtes viennent de 10.10.20.91).',
    'La persistance par cookie se règle dans le backend : <code>cookie SRVID insert indirect nocache httponly</code>, puis <code>cookie w1</code> / <code>cookie w2</code> au bout de chaque ligne <code>server</code>. L\'en-tête client se règle par <code>option forwardfor</code>.',
    'Pour l\'API : dans le frontal, <code>acl is_api path_beg /api/</code> et <code>use_backend be_api if is_api</code> avant <code>default_backend</code> ; crée <code>backend be_api</code> avec <code>balance leastconn</code> et la même sonde. Valide, puis <code>systemctl reload haproxy</code>. Teste avec <code>curl -sI -b "SRVID=w2" http://10.10.20.91/</code>.',
    'Sur chaque frontal, crée <code>/etc/nginx/conf.d/realip.conf</code> avec <code>set_real_ip_from 10.10.20.91;</code>, <code>set_real_ip_from 10.10.20.92;</code> et <code>real_ip_header X-Forwarded-For;</code>, puis <code>nginx -t</code> et <code>systemctl reload nginx</code>.',
  ],
  solution: {
    lb01: [
      'curl -sI http://10.10.20.91/',
      'curl -sI http://10.10.20.91/',
      'ssh web01 tail -n 3 /var/log/nginx/access.log',
      "sed -i '/^frontend fe_billetterie/,$d' /etc/haproxy/haproxy.cfg",
      "cat >> /etc/haproxy/haproxy.cfg <<'EOF'",
      'frontend fe_billetterie',
      '\tbind 10.10.20.91:80',
      '\toption forwardfor',
      '\tacl is_api path_beg /api/',
      '\tuse_backend be_api if is_api',
      '\tdefault_backend be_web',
      '',
      'backend be_web',
      '\tbalance roundrobin',
      '\toption httpchk',
      '\thttp-check send meth GET uri /health ver HTTP/1.1 hdr Host billetterie.aurora-sport.fr',
      '\thttp-check expect status 200',
      '\tdefault-server inter 2s fall 3 rise 2',
      '\tcookie SRVID insert indirect nocache httponly',
      '\tserver web01 10.10.20.80:80 check cookie w1',
      '\tserver web02 10.10.20.81:80 check cookie w2',
      '',
      'backend be_api',
      '\tbalance leastconn',
      '\toption httpchk',
      '\thttp-check send meth GET uri /health ver HTTP/1.1 hdr Host billetterie.aurora-sport.fr',
      '\thttp-check expect status 200',
      '\tdefault-server inter 2s fall 3 rise 2',
      '\tserver web01 10.10.20.80:80 check',
      '\tserver web02 10.10.20.81:80 check',
      'EOF',
      'haproxy -c -f /etc/haproxy/haproxy.cfg',
      'systemctl reload haproxy',
      'sleep 2',
      'curl -sI http://10.10.20.91/',
      'curl -sI -b "SRVID=w2" http://10.10.20.91/',
      'curl -sI -b "SRVID=w2" http://10.10.20.91/',
      'curl -s http://10.10.20.91/api/places?match=derby',
    ].join('\n'),
    web01: [
      'tail -n 3 /var/log/nginx/access.log',
      "cat > /etc/nginx/conf.d/realip.conf <<'EOF'",
      'set_real_ip_from 10.10.20.91;',
      'set_real_ip_from 10.10.20.92;',
      'real_ip_header X-Forwarded-For;',
      'EOF',
      'nginx -t',
      'systemctl reload nginx',
      'sleep 4',
      'tail -n 3 /var/log/nginx/access.log',
    ].join('\n'),
    web02: [
      "cat > /etc/nginx/conf.d/realip.conf <<'EOF'",
      'set_real_ip_from 10.10.20.91;',
      'set_real_ip_from 10.10.20.92;',
      'real_ip_header X-Forwarded-For;',
      'EOF',
      'nginx -t',
      'systemctl reload nginx',
      'tail -n 2 /var/log/nginx/access.log',
    ].join('\n'),
  },
},
/* ====================================================================== 4 */
{
  id: 'ha-4', n: 4, title: 'HTTPS au répartiteur', level: 'Intermédiaire', mins: 30,
  routers: { lb01: {} }, firstWindow: 't:lb01',
  brief: `<p>Le certificat Let's Encrypt de la billetterie est arrivé : <code>/etc/ssl/aurora/billetterie.crt</code> (certificat + intermédiaire R12) et sa clé <code>/etc/ssl/private/billetterie.key</code>. Karim veut que le TLS se termine sur le répartiteur, pas sur chaque frontal.</p>
<ul><li>Prépare le fichier PEM attendu par HAProxy dans <code>/etc/haproxy/certs/billetterie.pem</code>, lisible par root seul.</li>
<li>Fais écouter <code>fe_billetterie</code> en HTTPS sur 10.10.20.91:443 avec ce certificat et l'ALPN <code>h2,http/1.1</code> ; redirige tout HTTP vers HTTPS par une <b>301</b> ; envoie l'en-tête HSTS (un an) et transmets <code>X-Forwarded-Proto: https</code> aux frontaux.</li>
<li>Publie la page de statistiques sur le port <b>8404</b>, chemin <code>/stats</code>, rafraîchie toutes les 10 s, <b>réservée</b> au réseau d'administration 10.10.10.0/24 (et à lb01 lui-même).</li></ul>`,
  objectives: [
    o('PEM complet (certificat, intermédiaire, clé) dans /etc/haproxy/certs/billetterie.pem, mode 600', L => pemOk(L, 'lb01')),
    o('fe_billetterie écoute en HTTPS sur 10.10.20.91:443 avec ce PEM et l\'ALPN h2,http/1.1', L => { const f = fe(L, 'lb01'); return !!f && f.binds.some(b => b.port === 443 && b.ssl && /billetterie\.pem$/.test(b.crt || '') && /h2/.test(b.alpn || '') && (b.addr === ipOf('lb01') || b.addr === '*')); }),
    o('HTTP redirigé vers HTTPS par une 301', L => ev(L, 'curl', e => e.via === 'lb01' && e.code === 301 && e.hdrs && e.hdrs.some(([k, v]) => k === 'location' && /^https:/.test(v)))),
    o('Réponse HTTPS 200 en HTTP/2 avec HSTS', L => ev(L, 'curl', e => e.via === 'lb01' && e.tls && e.h2 && e.code === 200 && e.hdrs.some(([k, v]) => k === 'strict-transport-security' && /max-age=\d{7,}/.test(v)))),
    o('X-Forwarded-Proto: https transmis aux frontaux pour les requêtes TLS', L => { const f = fe(L, 'lb01'); return !!f && f.httpReq.some(r => r.act === 'set-header' && /^x-forwarded-proto$/i.test(r.args[0]) && r.args[1] === 'https'); }),
    o('Statistiques sur :8404/stats, rafraîchies, refusées hors 10.10.10.0/24', L => { const h = hap(L, 'lb01'); if (!h) return false; const P = Object.values(h.cfg.px).find(p => p.type !== 'backend' && p.stats && p.stats.enable && p.stats.uri === '/stats' && p.binds.some(b => b.port === 8404)); if (!P || !P.stats.refresh) return false; const allowed = src => !P.httpReq.some(r => r.act === 'deny' && HA.evalCond(r.cond, { path: '/stats', src, host: '', ssl: false, method: 'GET' }, P, h.cfg)); return allowed('10.10.10.42') && !allowed('10.10.20.80') && !allowed('203.0.113.77'); }),
  ],
  hints: [
    'HAProxy veut <b>un seul fichier</b> qui contient le certificat, sa chaîne et la clé privée. Regarde d\'abord ce que tu as : <code>openssl x509 -in /etc/ssl/aurora/billetterie.crt -noout -subject -issuer -enddate</code>.',
    'Concatène : <code>cat /etc/ssl/aurora/billetterie.crt /etc/ssl/private/billetterie.key &gt; /etc/haproxy/certs/billetterie.pem</code>, puis <code>chmod 600</code>. Ajoute ensuite au frontal <code>bind 10.10.20.91:443 ssl crt /etc/haproxy/certs/billetterie.pem alpn h2,http/1.1</code>.',
    'Redirection : <code>http-request redirect scheme https code 301 unless { ssl_fc }</code>. En-têtes : <code>http-request set-header X-Forwarded-Proto https if { ssl_fc }</code> et <code>http-response set-header Strict-Transport-Security "max-age=31536000"</code>.',
    'Statistiques : un <code>frontend stats</code> avec <code>bind *:8404</code>, <code>acl adm src 10.10.10.0/24 127.0.0.1</code>, <code>http-request deny unless adm</code>, <code>stats enable</code>, <code>stats uri /stats</code>, <code>stats refresh 10s</code>. Teste HTTPS avec <code>curl -sI --resolve billetterie.aurora-sport.fr:443:10.10.20.91 https://billetterie.aurora-sport.fr/</code>.',
  ],
  solution: { lb01: [
    'ls -l /etc/haproxy/certs/',
    'openssl x509 -in /etc/ssl/aurora/billetterie.crt -noout -subject -issuer -enddate',
    'openssl x509 -in /etc/ssl/aurora/billetterie.crt -noout -ext subjectAltName',
    'cat /etc/ssl/aurora/billetterie.crt /etc/ssl/private/billetterie.key > /etc/haproxy/certs/billetterie.pem',
    'chmod 600 /etc/haproxy/certs/billetterie.pem',
    'grep -c "BEGIN" /etc/haproxy/certs/billetterie.pem',
    "sed -i '/^frontend fe_billetterie/,/^$/d' /etc/haproxy/haproxy.cfg",
    "cat >> /etc/haproxy/haproxy.cfg <<'EOF'",
    '',
    'frontend fe_billetterie',
    '\tbind 10.10.20.91:80',
    '\tbind 10.10.20.91:443 ssl crt /etc/haproxy/certs/billetterie.pem alpn h2,http/1.1',
    '\thttp-request redirect scheme https code 301 unless { ssl_fc }',
    '\thttp-request set-header X-Forwarded-Proto https if { ssl_fc }',
    '\thttp-response set-header Strict-Transport-Security "max-age=31536000"',
    '\tacl is_api path_beg /api/',
    '\tuse_backend be_api if is_api',
    '\tdefault_backend be_web',
    '',
    'frontend stats',
    '\tbind *:8404',
    '\tacl adm src 10.10.10.0/24 127.0.0.1',
    '\thttp-request deny unless adm',
    '\tstats enable',
    '\tstats uri /stats',
    '\tstats refresh 10s',
    '\tstats admin if adm',
    'EOF',
    'haproxy -c -f /etc/haproxy/haproxy.cfg',
    'systemctl reload haproxy',
    'ss -tlnp',
    'curl -sI -H "Host: billetterie.aurora-sport.fr" http://10.10.20.91/',
    'curl -sI --resolve billetterie.aurora-sport.fr:443:10.10.20.91 https://billetterie.aurora-sport.fr/',
    'curl -s -o /dev/null -w "%{http_code}\\n" http://127.0.0.1:8404/stats',
    'curl -s "http://127.0.0.1:8404/stats;csv" | cut -d, -f1,2,18 | head -n 6',
  ].join('\n') },
},
/* ====================================================================== 5 */
{
  id: 'ha-5', n: 5, title: 'Opérer sans couper', level: 'Intermédiaire', mins: 35,
  routers: { lb01: {}, web02: {}, web03: {} }, firstWindow: 't:lb01',
  brief: `<p>Deux opérations ce matin, <b>en pleine journée de ventes</b> (40 requêtes par seconde) : Ondalis a livré un correctif de l'application à appliquer sur <code>web02</code>, et le nouveau frontal <code>web03</code> (10.10.20.82, prêt et testé) doit entrer dans la rotation. Aucune erreur visible par les clients n'est acceptée.</p>
<ul><li>Vide web02 proprement par le socket d'administration (<code>/run/haproxy/admin.sock</code>) : plus de nouvelles sessions, attends que les sessions en cours se terminent, puis passe-le en maintenance avant de redémarrer son application (<code>systemctl restart billetterie</code>). Remets-le ensuite en service.</li>
<li>Ajoute web03 <b>à chaud</b> par le socket (cookie <code>w3</code>, sondé), sans recharger HAProxy, puis inscris-le dans <code>haproxy.cfg</code> et recharge pour que l'ajout survive.</li>
<li>HAProxy ne doit jamais être redémarré.</li></ul>`,
  objectives: [
    o('web02 vidé avant l\'intervention : DRAIN d\'abord, MAINT seulement une fois ses sessions à zéro', L => { const d = evs(L, 'setstate', e => e.srv === 'be_web/web02' && e.st === 'drain')[0]; return !!d && ev(L, 'setstate', e => e.srv === 'be_web/web02' && e.st === 'maint' && e.scur === 0 && e.t >= d.t); }),
    o('Application de web02 redémarrée pendant sa maintenance', L => { const m = evs(L, 'setstate', e => e.srv === 'be_web/web02' && e.st === 'maint' && e.scur === 0)[0]; return !!m && ev(L, 'app-start', e => e.host === 'web02' && e.t >= m.t); }),
    o('web02 remis en service et UP, sans aucune erreur vue par les clients', L => isUp(srv(L, 'lb01', 'be_web/web02')) && ev(L, 'app-start', e => e.host === 'web02') && L.traffic.err === 0),
    o('web03 ajouté à chaud par le socket et passé UP avant tout rechargement', L => { const a = evs(L, 'addserver', e => e.srv === 'be_web/web03')[0]; if (!a) return false; const up = evs(L, 'srv-up', e => e.srv === 'be_web/web03' && e.t >= a.t)[0]; const rl = evs(L, 'hap-reloaded', e => e.t >= a.t)[0]; return !!up && (!rl || up.t <= rl.t); }),
    o('web03 inscrit dans haproxy.cfg (be_web, sondé, cookie w3), configuration rechargée et web03 UP', L => { const b = px(L, 'lb01', 'be_web'); return !!b && b.servers.some(s => s.ip === ipOf('web03') && s.check && s.cookie === 'w3') && loadedIsFile(L, 'lb01') && isUp(srv(L, 'lb01', 'be_web/web03')); }),
    o('HAProxy n\'a jamais été redémarré pendant l\'opération', L => !ev(L, 'hap-restart') && !ev(L, 'hap-stop') && ev(L, 'addserver')),
  ],
  hints: [
    'Tout passe par le socket : <code>echo "show servers state be_web" | socat stdio /run/haproxy/admin.sock</code>. La colonne <code>srv_admin_state</code> vaut 0 (prêt), 8 (DRAIN) ou 1 (MAINT).',
    '<code>echo "set server be_web/web02 state drain" | socat stdio /run/haproxy/admin.sock</code>, puis surveille les sessions (5ᵉ champ de <code>show stat</code>, ou <code>show servers conn be_web</code>) jusqu\'à 0, et seulement alors <code>state maint</code>.',
    'Le redémarrage de l\'application peut se lancer depuis lb01 : <code>ssh web02 systemctl restart billetterie</code>. Puis <code>set server be_web/web02 state ready</code> : le serveur repasse par deux sondes avant d\'être UP.',
    'web03 : <code>echo "add server be_web/web03 10.10.20.82:80 check cookie w3" | socat stdio /run/haproxy/admin.sock</code> (il arrive en maintenance, sondes coupées), puis <code>enable health be_web/web03</code> et <code>set server be_web/web03 state ready</code>. Ensuite seulement, ajoute la ligne <code>server web03 …</code> au fichier, <code>haproxy -c</code> et <code>systemctl reload haproxy</code>.',
  ],
  solution: { lb01: [
    'echo "show servers state be_web" | socat stdio /run/haproxy/admin.sock',
    'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,5,18 | grep be_web',
    'echo "set server be_web/web02 state drain" | socat stdio /run/haproxy/admin.sock',
    'sleep 10',
    'echo "show servers conn be_web" | socat stdio /run/haproxy/admin.sock',
    'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,5,18 | grep web02',
    'echo "set server be_web/web02 state maint" | socat stdio /run/haproxy/admin.sock',
    'ssh web02 systemctl restart billetterie',
    'sleep 10',
    'ssh web02 curl -s http://127.0.0.1/health',
    'echo "set server be_web/web02 state ready" | socat stdio /run/haproxy/admin.sock',
    'sleep 5',
    'curl -s http://10.10.20.82/health',
    'echo "add server be_web/web03 10.10.20.82:80 check cookie w3" | socat stdio /run/haproxy/admin.sock',
    'echo "enable health be_web/web03" | socat stdio /run/haproxy/admin.sock',
    'echo "set server be_web/web03 state ready" | socat stdio /run/haproxy/admin.sock',
    'sleep 5',
    'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18 | grep be_web',
    "sed -i '/server web02 10.10.20.81:80 check cookie w2/a \\tserver web03 10.10.20.82:80 check cookie w3' /etc/haproxy/haproxy.cfg",
    'grep -n "server web0" /etc/haproxy/haproxy.cfg',
    'haproxy -c -f /etc/haproxy/haproxy.cfg',
    'systemctl reload haproxy',
    'sleep 5',
    'echo "show servers state be_web" | socat stdio /run/haproxy/admin.sock',
  ].join('\n') },
},
/* ====================================================================== 6 */
{
  id: 'ha-6', n: 6, title: 'Deux répartiteurs, une adresse', level: 'Avancé', mins: 40,
  routers: { lb01: {}, lb02: {} }, firstWindow: 't:lb01', solOrder: ['lb01', 'lb02'],
  brief: `<p>lb01 est devenu à son tour un <b>point unique de défaillance</b>. lb02 (10.10.20.92) vient d'être installé : HAProxy et keepalived sont là, sans configuration. Le pare-feu des deux nœuds laisse déjà passer VRRP entre eux.</p>
<ul><li>La billetterie sera servie sur l'adresse virtuelle <b>10.10.20.90</b> (ports 80 et 443), portée par un seul nœud à la fois grâce à VRRP (instance <code>VI_BIL</code>, VRID 90, annonces en <b>unicast</b> entre les deux nœuds).</li>
<li>lb01 est prioritaire (120), lb02 secours (100). Si HAProxy meurt sur lb01, la VIP doit passer sur lb02 : suis HAProxy par un <code>vrrp_script</code>.</li>
<li>Les deux nœuds doivent avoir la <b>même</b> configuration HAProxy et le même certificat, et HAProxy doit pouvoir démarrer sur le nœud qui ne porte pas la VIP.</li>
<li>Éprouve la bascule (HAProxy arrêté sur lb01) et le retour.</li></ul>`,
  objectives: [
    o('HAProxy écoute sur la VIP (80 et 443) sur les deux nœuds, avec des configurations identiques', L => HA.LBS.every(n => { const f = fe(L, n); return bindsOn(f, HA.VIP, 80) && bindsOn(f, HA.VIP, 443) && loadedIsFile(L, n); }) && hap(L, 'lb01').text === hap(L, 'lb02').text),
    o('Chaque nœud peut lier la VIP sans la porter (ip_nonlocal_bind=1 appliqué et persistant)', L => HA.LBS.every(n => { const f = fe(L, n); const star = f && f.binds.every(b => b.addr === '*'); return star || nonlocal(L, n); })),
    o('keepalived actif et activé sur les deux nœuds : même VRID, lb01 prioritaire', L => HA.LBS.every(n => L.H[n].svc.keepalived.active === 'active' && L.H[n].svc.keepalived.enabled && kaCfg(L, n)) && kaCfg(L, 'lb01').vrid === kaCfg(L, 'lb02').vrid && kaCfg(L, 'lb01').prio > kaCfg(L, 'lb02').prio),
    o('HAProxy suivi sur les deux nœuds : sa perte fait passer lb01 sous la priorité de lb02', L => { const t1 = tracksHap(L, 'lb01'), t2 = tracksHap(L, 'lb02'); if (!t1 || !t2) return false; const a = kaCfg(L, 'lb01'), b = kaCfg(L, 'lb02'); return t1.w === 0 || a.prio + t1.w < b.prio; }),
    o('Bascule éprouvée : HAProxy arrêté sur lb01, la VIP a répondu depuis lb02', L => ev(L, 'svc-stop', e => e.host === 'lb01' && e.unit === 'haproxy') && vipCurl(L, 'lb02')),
    o('Retour à la normale : HAProxy relancé sur lb01, seul maître et porteur de la VIP', L => HA.hapUp(L, 'lb01') && HA.vipHolders(L).join() === 'lb01' && vipCurl(L, 'lb02') && vipCurl(L, 'lb01')),
  ],
  hints: [
    'Sur lb01, remplace l\'adresse de bind : <code>sed -i \'s/bind 10.10.20.91:/bind 10.10.20.90:/\' /etc/haproxy/haproxy.cfg</code>. Le nœud qui ne porte pas la VIP refusera de démarrer (« Cannot assign requested address ») sans <code>net.ipv4.ip_nonlocal_bind = 1</code> dans <code>/etc/sysctl.d/99-haproxy.conf</code> (puis <code>sysctl --system</code>).',
    'Écris <code>/etc/keepalived/keepalived.conf</code> : <code>global_defs</code> (avec <code>enable_script_security</code> et <code>script_user keepalived_script</code>), un <code>vrrp_script chk_haproxy</code> qui lance <code>/usr/bin/systemctl is-active --quiet haproxy</code> (interval 2, fall 2, rise 2, weight -30), et <code>vrrp_instance VI_BIL</code> (interface ens18, VRID 90, priorité, <code>unicast_src_ip</code>, <code>unicast_peer</code>, <code>virtual_ipaddress { 10.10.20.90/24 dev ens18 }</code>, <code>track_script</code>). Contrôle avec <code>keepalived -t</code>.',
    'Copie la configuration et le PEM : <code>scp /etc/haproxy/haproxy.cfg lb02:/etc/haproxy/haproxy.cfg</code> et <code>scp /etc/haproxy/certs/billetterie.pem lb02:/etc/haproxy/certs/</code>. Vérifie avec <code>sha256sum</code> des deux côtés.',
    'Test depuis lb02 : <code>ssh lb01 systemctl stop haproxy</code>, <code>sleep 6</code>, <code>ip -br a</code> puis <code>curl -sI http://10.10.20.90/</code>. Relance avec <code>ssh lb01 systemctl start haproxy</code>, attends, et vérifie que la VIP est revenue sur lb01.',
  ],
  solution: {
    lb01: [
      'ip -br a',
      'grep -n "bind" /etc/haproxy/haproxy.cfg',
      "sed -i 's/bind 10.10.20.91:/bind 10.10.20.90:/' /etc/haproxy/haproxy.cfg",
      'echo "net.ipv4.ip_nonlocal_bind = 1" > /etc/sysctl.d/99-haproxy.conf',
      'sysctl --system',
      'haproxy -c -f /etc/haproxy/haproxy.cfg',
      'systemctl reload haproxy',
      "cat > /etc/keepalived/keepalived.conf <<'EOF'",
      ...HA.kaCfg('lb01').replace(/\n$/, '').split('\n'),
      'EOF',
      'keepalived -t',
      'systemctl enable keepalived',
      'systemctl start keepalived',
      'scp /etc/haproxy/haproxy.cfg lb02:/etc/haproxy/haproxy.cfg',
      'scp /etc/haproxy/certs/billetterie.pem lb02:/etc/haproxy/certs/',
      'sleep 4',
      'ip -br a',
      'journalctl -u keepalived -n 4 --no-pager',
    ].join('\n'),
    lb02: [
      'sha256sum /etc/haproxy/haproxy.cfg',
      'ssh lb01 sha256sum /etc/haproxy/haproxy.cfg',
      'ls -l /etc/haproxy/certs/',
      'echo "net.ipv4.ip_nonlocal_bind = 1" > /etc/sysctl.d/99-haproxy.conf',
      'sysctl --system',
      'haproxy -c -f /etc/haproxy/haproxy.cfg',
      'systemctl enable haproxy',
      'systemctl restart haproxy',
      "cat > /etc/keepalived/keepalived.conf <<'EOF'",
      ...HA.kaCfg('lb02').replace(/\n$/, '').split('\n'),
      'EOF',
      'keepalived -t',
      'systemctl enable --now keepalived',
      'sleep 4',
      'ip -br a',
      'tcpdump -ni ens18 vrrp -c 3',
      'ssh lb01 systemctl stop haproxy',
      'sleep 6',
      'ip -br a',
      'curl -sI http://10.10.20.90/',
      'ssh lb01 systemctl start haproxy',
      'sleep 6',
      'ssh lb01 ip -br a',
      'curl -sI http://10.10.20.90/',
    ].join('\n'),
  },
},
/* ====================================================================== 7 */
{
  id: 'ha-7', n: 7, title: 'Le cluster de paiement', level: 'Avancé', mins: 40,
  routers: { pay01: {}, pay02: {}, pay03: {} }, firstWindow: 't:pay01', solOrder: ['pay03', 'pay01'],
  brief: `<p>La passerelle de paiement (<code>psp-gw</code>) tourne sur un cluster Pacemaker/Corosync de trois nœuds, <code>cl-pay</code>, monté il y a deux ans par un prestataire disparu depuis. Avant le derby, Karim veut savoir s'il <b>bascule vraiment</b>. Premier coup d'œil : la passerelle et son adresse virtuelle 10.10.20.100 ne sont pas sur le même nœud, un échec traîne sur pay02, et personne ne sait si la clôture fonctionne.</p>
<ul><li>Rends la clôture opérationnelle : un agent <code>fence_pve</code> par nœud (hyperviseur <code>pve01.aurora.local</code>, compte <code>fence@pve</code>, mot de passe lu par <code>/usr/local/sbin/pve-fence-pass</code>, VMID 231, 232, 233), chacun hébergé ailleurs que sur le nœud qu'il clôture, puis active STONITH.</li>
<li>psp-gw doit démarrer <b>après</b> vip-pay et <b>sur le même nœud</b>. Trouve et corrige la cause de l'échec sur pay02 avant d'effacer le compteur.</li>
<li>Seul Pacemaker doit démarrer la passerelle : aucun nœud ne doit la lancer par systemd au démarrage. Évite les allers-retours inutiles (collant de 100).</li>
<li>Éprouve la bascule en mettant le nœud actif en <i>standby</i>, puis réintègre-le.</li></ul>`,
  objectives: [
    o('Un agent fence_pve par nœud (bon VMID, pcmk_host_list), démarré, et stonith-enabled=true', L => { const pc = L.pc; return pc.props['stonith-enabled'] === 'true' && HA.PAYS.every(n => Object.values(pc.stonith).some(d => d.role === 'Started' && String(d.attrs.plug) === String(HA.HOSTS[n].vmid) && (d.attrs.pcmk_host_list || '').split(/[ ,]+/).includes(n) && d.attrs.ip)); }),
    o('Aucun agent de clôture ne tourne sur le nœud qu\'il doit clôturer', L => { const pc = L.pc; const ds = Object.values(pc.stonith); return ds.length >= 3 && ds.every(d => d.role === 'Started' && !(d.attrs.pcmk_host_list || '').split(/[ ,]+/).includes(d.node)); }),
    o('psp-gw démarre après vip-pay et sur le même nœud (contraintes ou groupe)', L => { const pc = L.pc; const grp = Object.values(pc.groups).some(g => g.indexOf('vip-pay') >= 0 && g.indexOf('psp-gw') > g.indexOf('vip-pay')); const cons = pc.col.some(c => c.a === 'psp-gw' && c.b === 'vip-pay' && c.score === 'INFINITY') && pc.ord.some(c => c.first === 'vip-pay' && c.second === 'psp-gw'); return (grp || cons) && HA.pcRunning(L, 'psp-gw') && HA.pcRunning(L, 'psp-gw') === HA.pcRunning(L, 'vip-pay'); }),
    o('Dépendance cachée corrigée : gw.env présent sur les trois nœuds, plus aucun échec enregistré', L => HA.PAYS.every(n => !!L.H[n].files['/etc/aurora-psp/gw.env']) && !Object.keys(L.pc.fail).length),
    o('aurora-psp-gw n\'est activé dans systemd sur aucun nœud', L => HA.PAYS.every(n => !L.H[n].svc['aurora-psp-gw'].enabled)),
    o('resource-stickiness à 100 ou plus', L => +(L.pc.defaults['resource-stickiness'] || 0) >= 100),
    o('Bascule éprouvée : nœud actif en standby, vip-pay et psp-gw repris ensemble ailleurs, nœud réintégré', L => ev(L, 'pc-move', e => e.standby.length === 1 && e.place['vip-pay'] && e.place['vip-pay'] === e.place['psp-gw'] && !e.standby.includes(e.place['vip-pay'])) && HA.PAYS.every(n => !L.pc.nodes[n].standby)),
  ],
  hints: [
    'État des lieux : <code>pcs status</code>, <code>crm_mon -1rf</code> (compteurs d\'échec), <code>pcs constraint</code>, <code>pcs property config</code>. Sur pay02 : <code>systemctl status aurora-psp-gw</code> et <code>journalctl -u aurora-psp-gw --no-pager</code>.',
    'pay02 n\'a pas son fichier <code>/etc/aurora-psp/gw.env</code> : <code>scp /etc/aurora-psp/gw.env pay02:/etc/aurora-psp/gw.env</code> depuis pay01, puis <code>pcs resource cleanup psp-gw</code>. Sur chaque nœud, <code>systemctl is-enabled aurora-psp-gw</code> doit répondre <i>disabled</i>.',
    'Clôture : <code>pcs stonith create fence-pay01 fence_pve ip=pve01.aurora.local username=fence@pve password_script=/usr/local/sbin/pve-fence-pass plug=231 pcmk_host_list=pay01</code> (idem 232/pay02, 233/pay03), puis <code>pcs constraint location fence-pay01 avoids pay01</code>… et enfin <code>pcs property set stonith-enabled=true</code>. Vérifie avec <code>crm_verify -L -V</code>.',
    'Placement : <code>pcs constraint colocation add psp-gw with vip-pay INFINITY</code> et <code>pcs constraint order vip-pay then psp-gw</code> (ou un groupe), <code>pcs resource defaults update resource-stickiness=100</code>. Test : <code>pcs node standby pay01</code>, <code>pcs status</code>, puis <code>pcs node unstandby pay01</code>.',
  ],
  solution: {
    pay03: [
      'systemctl is-enabled aurora-psp-gw',
      'systemctl status aurora-psp-gw --no-pager',
      'systemctl disable aurora-psp-gw',
      'systemctl is-enabled aurora-psp-gw',
    ].join('\n'),
    pay01: [
      'pcs status',
      'crm_mon -1rf',
      'pcs constraint',
      'pcs property config',
      'ssh pay02 journalctl -u aurora-psp-gw -n 4 --no-pager',
      'ssh pay02 ls -l /etc/aurora-psp/',
      'scp /etc/aurora-psp/gw.env pay02:/etc/aurora-psp/gw.env',
      'ssh pay02 systemctl is-enabled aurora-psp-gw',
      'pcs resource cleanup psp-gw',
      'fence_pve --ip=pve01.aurora.local --username=fence@pve --password-script=/usr/local/sbin/pve-fence-pass --plug=231 -o status',
      'pcs stonith create fence-pay01 fence_pve ip=pve01.aurora.local username=fence@pve password_script=/usr/local/sbin/pve-fence-pass plug=231 pcmk_host_list=pay01',
      'pcs stonith create fence-pay02 fence_pve ip=pve01.aurora.local username=fence@pve password_script=/usr/local/sbin/pve-fence-pass plug=232 pcmk_host_list=pay02',
      'pcs stonith create fence-pay03 fence_pve ip=pve01.aurora.local username=fence@pve password_script=/usr/local/sbin/pve-fence-pass plug=233 pcmk_host_list=pay03',
      'pcs constraint location fence-pay01 avoids pay01',
      'pcs constraint location fence-pay02 avoids pay02',
      'pcs constraint location fence-pay03 avoids pay03',
      'pcs property set stonith-enabled=true',
      'crm_verify -L -V',
      'pcs constraint colocation add psp-gw with vip-pay INFINITY',
      'pcs constraint order vip-pay then psp-gw',
      'pcs resource defaults update resource-stickiness=100',
      'pcs status',
      'pcs node standby pay01',
      'pcs status',
      'crm_resource --locate -r psp-gw',
      'pcs node unstandby pay01',
      'pcs status',
    ].join('\n'),
  },
},
/* ====================================================================== 8 */
{
  id: 'ha-8', n: 8, title: 'Veille de derby', level: 'Avancé', mins: 45,
  routers: { lb01: {}, lb02: {} }, firstWindow: 't:lb01', solOrder: ['lb01', 'lb02'],
  brief: `<p>Vendredi 18 décembre, 17 h 30. Le derby se joue demain, les ventes rouvrent à 10 h. La supervision clignote depuis hier soir : <b>la VIP 10.10.20.90 apparaît sur les deux répartiteurs</b>, et les clients tombent tantôt sur lb01, tantôt sur lb02. Hier, Ondalis a appliqué son nouveau référentiel de durcissement sur lb02.</p>
<ul><li>Rétablis un maître VRRP unique, et rends le correctif <b>persistant</b> et vérifié.</li>
<li>Assure-toi que les deux répartiteurs servent exactement la même configuration HAProxy, et que les trois frontaux sont dans la rotation.</li>
<li>Karim ne veut <b>aucun retour automatique</b> de la VIP pendant le match : si elle bascule, elle reste où elle est jusqu'à décision humaine. lb01 reste le nœud préféré au démarrage.</li>
<li>Termine par un exercice de bascule réel (keepalived arrêté sur le maître), prouve que la billetterie a répondu par la VIP depuis l'autre nœud, puis remets tout en marche.</li></ul>`,
  objectives: [
    o('Un seul maître VRRP : lb02 accepte de nouveau les annonces de lb01', L => HA.vipHolders(L).length === 1 && HA.nftAccepts(L.H.lb02.nft.rules, L.H.lb02.nft.policy, { src: ipOf('lb01'), dst: ipOf('lb02') })),
    o('Correctif persistant : /etc/nftables.conf de lb02 accepte VRRP de lb01 et passe nft -c', L => { const r = HA.parseNftFile(HA.fileOf(L, 'lb02', '/etc/nftables.conf') || ''); return r.ok && r.chains.input && HA.nftAccepts(r.chains.input.rules, r.chains.input.policy, { src: ipOf('lb01'), dst: ipOf('lb02') }) && ev(L, 'nftcheck', e => e.host === 'lb02' && e.check); }),
    o('Configurations HAProxy identiques sur lb01 et lb02, et chargées par les deux', L => loadedIsFile(L, 'lb01') && loadedIsFile(L, 'lb02') && hap(L, 'lb01').text === hap(L, 'lb02').text),
    o('web01, web02 et web03 UP dans be_web sur les deux répartiteurs', L => HA.LBS.every(n => HA.WEBS.every(w => isUp(srv(L, n, 'be_web/' + w))))),
    o('Pas de retour automatique : nopreempt (état initial BACKUP) sur les deux nœuds, lb01 prioritaire', L => HA.LBS.every(n => { const I = kaCfg(L, n); return I && I.nopreempt && I.state === 'BACKUP'; }) && kaCfg(L, 'lb01').prio > kaCfg(L, 'lb02').prio),
    o('Exercice : keepalived arrêté sur le maître, la VIP a servi la billetterie depuis l\'autre nœud', L => evs(L, 'ka-stop').some(s => evs(L, 'curl', e => e.t >= s.t && e.code >= 200 && e.code < 400 && e.via && e.via !== s.host && /10\.10\.20\.90|billetterie/.test(e.url)).length)),
    o('Fin d\'exercice : keepalived et HAProxy actifs sur les deux nœuds, un seul maître', L => HA.LBS.every(n => L.H[n].svc.keepalived.active === 'active' && HA.hapUp(L, n)) && HA.vipHolders(L).length === 1 && ev(L, 'ka-stop')),
  ],
  hints: [
    'Constate : <code>ip -br a</code> sur les deux nœuds, <code>journalctl -u keepalived -n 8 --no-pager</code>. Puis sur lb02 : <code>tcpdump -ni ens18 vrrp -c 4</code>. Si les annonces de lb01 <b>arrivent</b> sur l\'interface mais que keepalived ne les entend pas, regarde ce qui se trouve entre les deux : <code>nft list chain inet filter input</code>.',
    'Correctif immédiat : <code>nft insert rule inet filter input ip saddr 10.10.20.91 ip protocol vrrp accept</code>. Persistant : ajoute la même règle dans <code>/etc/nftables.conf</code> (dans <code>chain input</code>) et valide avec <code>nft -c -f /etc/nftables.conf</code>.',
    'Compare les configurations : <code>sha256sum /etc/haproxy/haproxy.cfg</code> des deux côtés, <code>diff</code> après un <code>scp</code> dans <code>/tmp</code>. Pousse celle de lb01, puis <code>systemctl reload haproxy</code> sur lb02. web01 est resté en maintenance : <code>set server be_web/web01 state ready</code> par le socket.',
    'nopreempt ne fonctionne qu\'avec <code>state BACKUP</code> : sur lb01, <code>sed -i \'s/state MASTER/state BACKUP/\'</code> ; sur les deux, ajoute <code>nopreempt</code> dans <code>vrrp_instance</code>, <code>keepalived -t</code>, <code>systemctl reload keepalived</code>. Exercice : <code>ssh lb01 systemctl stop keepalived</code>, <code>curl -sI http://10.10.20.90/</code> depuis lb02, puis <code>ssh lb01 systemctl start keepalived</code>.',
  ],
  solution: {
    lb01: [
      'ip -br a',
      'journalctl -u keepalived -n 8 --no-pager',
      'ssh lb02 ip -br a',
      'tcpdump -ni ens18 vrrp -c 4',
      'echo "show servers state be_web" | socat stdio /run/haproxy/admin.sock',
      'echo "set server be_web/web01 state ready" | socat stdio /run/haproxy/admin.sock',
      'sha256sum /etc/haproxy/haproxy.cfg',
      'ssh lb02 sha256sum /etc/haproxy/haproxy.cfg',
      'scp lb02:/etc/haproxy/haproxy.cfg /tmp/haproxy.cfg.lb02',
      'diff /tmp/haproxy.cfg.lb02 /etc/haproxy/haproxy.cfg',
      'scp /etc/haproxy/haproxy.cfg lb02:/etc/haproxy/haproxy.cfg',
      "sed -i 's/^    state MASTER$/    state BACKUP/' /etc/keepalived/keepalived.conf",
      "sed -i 's/^    advert_int 1$/    advert_int 1\\n    nopreempt/' /etc/keepalived/keepalived.conf",
      'grep -n -E "state|nopreempt|priority" /etc/keepalived/keepalived.conf',
      'keepalived -t',
      'systemctl reload keepalived',
    ].join('\n'),
    lb02: [
      'tcpdump -ni ens18 vrrp -c 4',
      'nft -a list chain inet filter input',
      'nft insert rule inet filter input ip saddr 10.10.20.91 ip protocol vrrp accept',
      'sleep 3',
      'ip -br a',
      "sed -i '/icmp type/a \\t\\tip saddr 10.10.20.91 ip protocol vrrp accept' /etc/nftables.conf",
      'nft -c -f /etc/nftables.conf',
      'haproxy -c -f /etc/haproxy/haproxy.cfg',
      'systemctl reload haproxy',
      'sleep 4',
      'echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18 | grep be_web',
      "sed -i 's/^    advert_int 1$/    advert_int 1\\n    nopreempt/' /etc/keepalived/keepalived.conf",
      'keepalived -t',
      'systemctl reload keepalived',
      'ssh lb01 systemctl stop keepalived',
      'sleep 2',
      'ip -br a',
      'curl -sI http://10.10.20.90/',
      'ssh lb01 systemctl start keepalived',
      'sleep 5',
      'ip -br a',
      'ssh lb01 ip -br a',
    ].join('\n'),
  },
},
];
})(typeof window !== 'undefined' ? window : globalThis);
