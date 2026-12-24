/* Uptime · Tolérer la panne et répartir la charge (BTS SIO SISR) — moteur, seconde partie, sans DOM.
   Le monde autour des répartiteurs : l'application de prêt et ses serveurs, MariaDB et sa réplication, le cluster
   Proxmox VE (trois nœuds, votes, haute disponibilité, réplication, migration), les cartes réseau en agrégat,
   l'alimentation et les câbles de la salle, le trafic des clubs, le suivi des coupures, l'état de départ des missions. */
(function (G) {
'use strict';
const HA = G.BHA;
if (!HA) throw new Error('btsha : sim.js doit être chargé avant sim-monde.js');
const { emit, log, clone } = HA;

/* ====================================================================== fichiers de référence */
HA.STATS_CFG = `listen stats
	bind *:8404
	acl bureau src 10.20.99.0/24 127.0.0.1
	http-request deny unless bureau
	stats enable
	stats uri /stats
	stats refresh 10s
	stats admin if bureau
`;
HA.CHK_CFG = `	option httpchk
	http-check send meth GET uri /sante ver HTTP/1.1 hdr Host ${HA.NAME}
	http-check expect status 200
	default-server inter 2s fall 3 rise 2
`;
// lvl 1 : deux serveurs ; 2 : contrôle de santé et statistiques ; 3 : HTTPS et cookie ; 4 : srv-app03 remplace srv-app01
HA.hapCfg = lvl => {
  const o = [HA.DEB_HAP, 'frontend fe_materiel', '\tbind *:80'];
  if (lvl >= 3) o.push('\tbind *:443 ssl crt /etc/haproxy/certs/materiel.pem', '\thttp-request redirect scheme https code 301 unless { ssl_fc }');
  o.push('\tdefault_backend be_app', '', 'backend be_app', '\tbalance roundrobin');
  if (lvl >= 2) o.push(HA.CHK_CFG.replace(/\n$/, ''));
  if (lvl >= 3) o.push('\toption redispatch', '\tcookie SERVEUR insert indirect nocache');
  const ck = n => lvl >= 3 ? ` cookie a${n}` : '', s = n => `\tserver srv-app0${n} ${HA.HOSTS['srv-app0' + n].ip}:80 check${ck(n)}`;
  o.push(...(lvl >= 4 ? [s(2), s(3)] : [s(1), s(2)]), '');
  if (lvl >= 2) o.push(HA.STATS_CFG);
  return o.join('\n');
};
HA.kaCfg = (hn, o = {}) => {
  const me = HA.HOSTS[hn].ip, peer = o.peer || HA.HOSTS[hn === 'srv-lb01' ? 'srv-lb02' : 'srv-lb01'].ip, first = hn === 'srv-lb01';
  return `global_defs {
    router_id ${hn}
    enable_script_security
    script_user root
}

vrrp_script verif_haproxy {
    script "/usr/bin/systemctl is-active --quiet haproxy"
    interval 2
    fall 2
    rise 2
    weight -30
}

vrrp_instance VI_MATERIEL {
    state ${first ? 'MASTER' : 'BACKUP'}
    interface ens18
    virtual_router_id 30
    priority ${first ? 120 : 100}
    advert_int 1
    unicast_src_ip ${me}
    unicast_peer {
        ${peer}
    }
    virtual_ipaddress {
        ${HA.VIP}/24
    }
    track_script {
        verif_haproxy
    }
}
`;
};
HA.KA_MODELE = HA.kaCfg('srv-lb01').replace('router_id srv-lb01', 'router_id NOM').replace('state MASTER', 'state ETAT').replace('priority 120', 'priority PRIORITE').replace('unicast_src_ip 10.20.10.31', 'unicast_src_ip MOI').replace('        10.20.10.32\n', '        VOISIN\n');
HA.PEM = `-----BEGIN CERTIFICATE-----
MIIDxTCCAq2gAwIBAgIUc2ltdWxhdGV1ci1tYXRlcmllbC1hdXJvcmEwDQYJKoZI
(…certificat de ${HA.NAME}, simulé…)
-----END CERTIFICATE-----
-----BEGIN PRIVATE KEY-----
MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQ
(…clé privée simulée, aucun secret réel…)
-----END PRIVATE KEY-----
`;
const NGINX = `server {
    listen 80 default_server;
    server_name ${HA.NAME};

    add_header X-Servi-Par $hostname always;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
    }
}
`;
HA.envFile = (h, s) => `# Réglages de l'outil de prêt (Ondalis)\nPORT=8080\nDB_HOST=${h}\nDB_SECOURS=${s || ''}\nDB_NAME=materiel\nDB_USER=materiel\nDB_PASSWORD=Kayak-Sable-64\nLOG_LEVEL=info\n`;
HA.netFile = (n, bond) => `# Réseau de pve0${n} (Proxmox VE, ifupdown2)
auto lo
iface lo inet loopback

iface eno1 inet manual

iface eno2 inet manual
${bond ? `
auto bond0
iface bond0 inet manual
	bond-slaves eno1 eno2
	bond-miimon 100
	bond-mode 802.3ad
	bond-xmit-hash-policy layer2+3
` : ''}
auto vmbr0
iface vmbr0 inet static
	address 10.20.99.3${n}/24
	gateway 10.20.99.1
	bridge-ports ${bond ? 'bond0' : 'eno1'}
	bridge-stp off
	bridge-fd 0
	bridge-vlan-aware yes
	bridge-vids 2-4094
`;

/* ====================================================================== une machine */
function mkHost(L, hn) {
  const H = HA.HOSTS[hn];
  const h = { name: hn, ip: H.ip, role: H.role, up: true, files: {}, svc: {}, log: [], boot: -86400 * 12 - HA.hash(hn) % 40000 };
  const f = (p, body, mode = '644', owner = 'root', group = owner) => { h.files[p] = { body, mode, owner, group }; };
  f('/etc/hostname', hn + '\n');
  f('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${hn}.aurora.local\t${hn}\n\n# Outil de prêt de matériel\n${Object.entries(HA.HOSTS).filter(([n]) => n !== 'poste-adm').map(([n, x]) => `${x.ip}\t${n}.aurora.local\t${n}`).join('\n')}\n`);
  f('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n');
  const svc = (u, active = true, enabled = true) => { h.svc[u] = { active: active ? 'active' : 'inactive', enabled, since: -3600 * 30 - HA.hash(hn + u) % 7200, pid: active ? 700 + HA.hash(hn + u) % 900 : null, result: 'success' }; };
  svc('ssh'); svc('cron');
  if (H.role === 'lb') {
    f('/etc/haproxy/haproxy.cfg', HA.DEB_HAP);
    for (const c of [400, 403, 408, 500, 502, 503, 504]) f(`/etc/haproxy/errors/${c}.http`, `HTTP/1.0 ${c} ${HA.HTTP_TXT[c]}\r\nCache-Control: no-cache\r\nConnection: close\r\nContent-Type: text/html\r\n\r\n<html><body><h1>${c} ${HA.HTTP_TXT[c]}</h1>\n${HA.ERR_BODY[c]}\n</body></html>\n`);
    f('/root/modeles/keepalived.conf', HA.KA_MODELE);
    svc('haproxy', false, false); svc('keepalived', false, false); h.hap = null; h.ka = null;
  }
  if (H.role === 'app') {
    f('/etc/nginx/sites-available/materiel', NGINX); f('/etc/nginx/sites-enabled/materiel', NGINX);
    f('/etc/materiel/materiel.env', HA.envFile('10.20.10.51', L.n >= 7 ? '10.20.10.52' : ''), '640', 'root', 'materiel');
    f('/etc/systemd/system/materiel.service', '[Unit]\nDescription=Prêt de matériel Aurora\nAfter=network-online.target\n\n[Service]\nUser=materiel\nEnvironmentFile=/etc/materiel/materiel.env\nExecStart=/opt/materiel/bin/materiel\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n');
    svc('nginx'); svc('materiel'); h.hits = []; h.app = { db: '10.20.10.51', sec: L.n >= 7 ? '10.20.10.52' : '' };
  }
  if (H.role === 'db') {
    f('/etc/mysql/mariadb.conf.d/50-server.cnf', '# Réglages livrés par Debian\n[mariadbd]\nuser                    = mysql\npid-file                = /run/mysqld/mysqld.pid\nbasedir                 = /usr\nbind-address            = 127.0.0.1\nexpire_logs_days        = 10\ncharacter-set-server    = utf8mb4\n');
    svc('mariadb'); h.data = { base: false, n: 0, seq: 0, gtid: null, users: [], repl: null };
  }
  if (H.role === 'mon') svc('centengine');
  if (H.role === 'pve') { const n = +hn.slice(-1); f('/root/modeles/bond0.txt', HA.netFile(1, true).match(/\nauto bond0[\s\S]*?layer2\+3\n/)[0]); f('/etc/network/interfaces', HA.netFile(n, n > 1 || L.n > 1)); f('/etc/debian_version', '13.2\n'); svc('pve-cluster'); svc('corosync'); svc('pve-ha-lrm'); svc('pve-ha-crm'); svc('pveproxy'); }
  if (H.role === 'adm') {
    f('/root/.ipmi', 'Cadenas-Quai-27\n', '600');
    f('/root/notes.txt', `Cartes d'administration à distance des hyperviseurs (IPMI)\n  pve01  10.20.99.41\n  pve02  10.20.99.42\n  pve03  10.20.99.43\nCompte : astreinte. Mot de passe dans ~/.ipmi\n\nSuivi des coupures : ~/suivi.log (mon script regarde le site chaque seconde)\n`);
  }
  return h;
}

/* ====================================================================== l'application et ses codes */
HA.dbHostOf = ip => HA.DBS.find(d => HA.HOSTS[d].ip === ip) || null;
HA.dbReach = (L, ip) => { const d = HA.dbHostOf(ip), h = d && L.H[d]; if (!h || !h.up || !h.db || h.svc.mariadb.active !== 'active' || h.db.bind === '127.0.0.1' || !h.data.base) return null; return { d, h, ro: h.db.ro }; };
// à qui l'application parle-t-elle ? rw : normal, ro : consultation seule, null : aucune base
HA.appDb = (L, hn) => { const a = L.H[hn].app || {}; const p = a.db && HA.dbReach(L, a.db); if (p) return { d: p.d, mode: p.ro ? 'ro' : 'rw' }; const s = a.sec && HA.dbReach(L, a.sec); return s ? { d: s.d, mode: 'ro' } : null; };
HA.webState = (L, hn) => { const h = L.H[hn]; if (!h || !h.up) return 'down'; if (h.svc.nginx.active !== 'active') return 'refused'; const b = h.svc.materiel; if (b.active !== 'active' || (b.warm && L.t < b.warm)) return 'nogw'; const d = HA.appDb(L, hn); return !d ? 'nobase' : d.mode === 'ro' ? 'lecture' : 'ok'; };
HA.OBJETS = [['Barnum 3 × 3 m', 'disponible'], ['Sono portable', 'prêtée'], ['Minibus 9 places', 'disponible'], ['Lot de 40 plots', 'disponible'], ['Table de marque', 'prêtée'], ['Chronomètre géant', 'disponible']];
HA.webRespond = (L, hn, rq) => {
  const st = HA.webState(L, hn);
  if (st === 'down') return { err: 'timeout' };
  if (st === 'refused') return { err: 'refused' };
  const h = L.H[hn]; let code = 200, body = '', type = 'text/html; charset=utf-8', setck = null; const m = rq.method || 'GET';
  const page = (c, t) => `<html>\r\n<head><title>${c} ${t}</title></head>\r\n<body>\r\n<center><h1>${c} ${t}</h1></center>\r\n<hr><center>nginx/${HA.VER.ngx}</center>\r\n</body>\r\n</html>\r\n`;
  if (st === 'nogw') { code = 502; body = page(502, 'Bad Gateway'); }
  else if (rq.path === '/sante') { type = 'application/json'; code = st === 'nobase' ? 503 : 200; body = `{"application":"ok","base":"${st === 'nobase' ? 'injoignable' : 'ok'}","mode":"${st === 'lecture' ? 'consultation' : st === 'nobase' ? 'arret' : 'normal'}","serveur":"${hn}"}\n`; }
  else if (st === 'nobase') { code = 503; body = 'Prêt de matériel : la base de données ne répond pas.\n'; }
  else if (rq.path === '/prets' && m === 'POST') { type = 'application/json'; if (st === 'lecture') { code = 503; body = '{"erreur":"consultation seule : les réservations sont suspendues"}\n'; } else { const d = L.H[HA.appDb(L, hn).d].data; if (!rq.probe) { d.n++; d.seq++; d.gtid = `0-1-${d.seq}`; emit(L, 'pret', { host: hn }); } code = 201; body = `{"pret":${d.n},"etat":"enregistré"}\n`; } }
  else if (/^\/panier(\/\d)?$/.test(rq.path)) { // le panier vit dans la mémoire du serveur qui répond, pas dans la base
    const id = (rq.cookies || {}).PANIER, P = h.paniers ||= {}, k = id || 'p' + (HA.hash(hn + L.t + L.traffic.req) % 9000 + 1000), l = P[k] || []; if (m === 'POST' && !rq.probe) { l.push(+rq.path.split('/')[2] || 0); P[k] = l; }
    type = 'application/json'; body = JSON.stringify({ panier: l, serveur: hn }) + '\n'; if (!id) setck = `PANIER=${k}; path=/`; }
  else if (rq.path === '/' || rq.path === '/prets') body = `Prêt de matériel, Aurora${st === 'lecture' ? '\n*** Consultation seule : les réservations reprendront bientôt ***' : ''}\n${HA.OBJETS.map(([a, b]) => `  ${a.padEnd(20)} ${b}`).join('\n')}\nPage servie par ${hn}\n`;
  else { code = 404; body = page(404, 'Not Found'); }
  const hdrs = [['Server', `nginx/${HA.VER.ngx}`], ['Date', HA.httpDate(L)], ['Content-Type', type], ['Content-Length', String(body.length)], ['Connection', 'keep-alive'], ['X-Servi-Par', hn]];
  if (setck) hdrs.push(['Set-Cookie', setck]);
  if (!rq.probe) { h.hits.push([L.t, rq.src, m, rq.path, code, body.length, rq.ua || 'curl/8.14.1']); if (h.hits.length > 30) h.hits.splice(0, h.hits.length - 30); }
  return { code, hdrs, body, len: body.length, server: hn };
};
// où arrive une visite au nom public ? adresse commune, sinon premier répartiteur, sinon l'ancien serveur unique
HA.entryIp = L => L.viaVip ? HA.VIP : L.n >= 3 ? HA.HOSTS['srv-lb01'].ip : HA.HOSTS['srv-app01'].ip;
HA.entryHost = L => L.viaVip ? HA.vipTarget(L) : HA.byIp(HA.entryIp(L));
// état du service vu par un club, sans rien modifier : OK, LECTURE, PARTIEL, PANNE
HA.service = L => {
  const res = ws => ws === 'ok' ? ['OK', 200] : ws === 'lecture' ? ['LECTURE', 200] : ws === 'nobase' ? ['PANNE', 503] : ws === 'nogw' ? ['PANNE', 502] : ['PANNE', 0];
  const e = HA.entryHost(L), h = e && L.H[e]; if (!h || !h.up) return { st: 'PANNE', code: 0, ko: 1 };
  if (h.role === 'app') { const r = res(HA.webState(L, e)); return { st: r[0], code: r[1], ko: r[0] === 'PANNE' ? 1 : 0, via: e }; }
  if (!HA.hapUp(L, e)) return { st: 'PANNE', code: 0, ko: 1 };
  const srv = Object.values(h.hap.srv).filter(s => s.be === 'be_app' && HA.srvUsable(s)); if (!srv.length) return { st: 'PANNE', code: 503, ko: 1, via: e };
  const all = srv.map(s => { const t = HA.byIp(s.ip); return res(t && L.H[t] ? HA.webState(L, t) : 'down'); });
  const conn = all.filter(r => r[1]); if (!conn.length) return { st: 'PANNE', code: 503, ko: 1, via: e };
  const bad = conn.filter(r => r[0] === 'PANNE'); // une connexion refusée est retentée ailleurs, une erreur 5xx est rendue au visiteur
  if (bad.length === conn.length) return { st: 'PANNE', code: bad[0][1], ko: 1, via: e };
  return { st: bad.length ? 'PARTIEL' : conn.some(r => r[0] === 'LECTURE') ? 'LECTURE' : 'OK', code: 200, ko: bad.length / conn.length, via: e };
};

/* ====================================================================== MariaDB : réglages et réplication */
const CNF = ['user', 'pid_file', 'basedir', 'datadir', 'bind_address', 'expire_logs_days', 'character_set_server', 'server_id', 'log_bin', 'read_only', 'relay_log', 'binlog_format', 'gtid_strict_mode', 'log_basename', 'gtid_domain_id', 'port', 'max_connections', 'innodb_buffer_pool_size', 'log_slave_updates', 'binlog_expire_logs_seconds', 'skip_name_resolve', 'report_host', 'sync_binlog'];
HA.dbConf = (L, hn) => {
  const c = {}, errs = []; const h = L.H[hn];
  for (const p of Object.keys(h.files).filter(p => /^\/etc\/mysql\/mariadb\.conf\.d\/.+\.cnf$/.test(p)).sort()) {
    let sec = null; h.files[p].body.split('\n').forEach((raw, i) => { const l = raw.replace(/[#;].*$/, '').trim(); if (!l) return; const s = l.match(/^\[(.+)\]$/); if (s) { sec = s[1]; return; } if (!sec) { errs.push(`error: Found option without preceding group in config file ${p} at line ${i + 1}!`); return; } if (!/^(mysqld|mariadbd?|server)$/.test(sec)) return; const m = l.match(/^([\w-]+)\s*(?:=\s*(.*))?$/); if (!m) return; const k = m[1].replace(/-/g, '_'); if (!CNF.includes(k)) { errs.push(`[ERROR] /usr/sbin/mariadbd: unknown variable '${m[1]}${m[2] != null ? '=' + m[2] : ''}'`); return; } c[k] = m[2] == null ? true : m[2].replace(/^["']|["']$/g, ''); });
  }
  return { c, errs };
};
HA.dbStart = (L, hn) => { const h = L.H[hn], r = HA.dbConf(L, hn); if (r.errs.length) { log(L, hn, 'mariadbd[' + (L.pid + 1) + ']', r.errs[0] + '\n[ERROR] Aborting', 'mariadb'); return { ok: false }; } const on = v => v === true || /^(1|on|true)$/i.test(String(v || '')); h.db = { sid: +(r.c.server_id || 1), logbin: !!r.c.log_bin && !/^(0|off)$/i.test(r.c.log_bin), ro: on(r.c.read_only), bind: r.c.bind_address || '*' }; log(L, hn, 'mariadbd[' + HA.pidSeq(L) + ']', `[Note] Server socket created on IP: '${h.db.bind}', port: '3306'.\n[Note] /usr/sbin/mariadbd: ready for connections.`, 'mariadb'); const rp = h.data.repl; if (rp) { rp.on = [1, 1]; } return { ok: true }; };
function replTick(L) {
  for (const d of HA.DBS) { const h = L.H[d]; if (!h || !h.up || !h.db || !h.data.repl) continue; const r = h.data.repl, m = HA.dbHostOf(r.host), M = m && L.H[m];
    r.err = ''; r.no = 0; r.serr = ''; r.sno = 0; r.io = 'No'; r.sql = r.on[1] ? 'Yes' : 'No';
    if (r.on[0]) {
      const u = M && M.data && M.data.users.find(x => x.u === r.user && (x.h === '%' || x.h === h.ip || (x.h.includes('%') && h.ip.startsWith(x.h.replace(/%.*$/, '')))));
      const ko = (io, no, t) => { r.io = io; r.no = no; r.err = t; }, pre = `error connecting to master '${r.user}@${r.host}:3306' - retry-time: 60  maximum-retries: 100000  message: `;
      if (!M || !M.up) ko('Connecting', 2003, pre + `Can't connect to server on '${r.host}' (113 "No route to host")`);
      else if (!M.db || M.db.bind === '127.0.0.1') ko('Connecting', 2003, pre + `Can't connect to server on '${r.host}' (111 "Connection refused")`);
      else if (!u || u.p !== r.pass) ko('Connecting', 1045, pre + `Access denied for user '${r.user}'@'${h.ip}' (using password: YES)`);
      else if (!u.g.some(g => /REPLICATION (SLAVE|REPLICA)|ALL/.test(g.p))) ko('No', 1236, "Got fatal error 1236 from master when reading data from binary log: 'Access denied; you need (at least one of) the REPLICATION SLAVE privilege(s) for this operation'");
      else if (!M.db.logbin) ko('No', 1236, "Got fatal error 1236 from master when reading data from binary log: 'Binary log is not open'");
      else if (M.db.sid === h.db.sid) ko('No', 1593, 'Fatal error: The slave I/O thread stops because master and slave have equal MariaDB server ids; these ids must be different for replication to work (or the --replicate-same-server-id option must be used on slave but this does not always make sense; please check the manual before using it).');
      else r.io = 'Yes';
    }
    if (r.sql === 'Yes') { if (!h.data.base && r.io === 'Yes') { r.sql = 'No'; r.sno = 1146; r.serr = "Error 'Table 'materiel.prets' doesn't exist' on query. Default database: 'materiel'. Query: 'INSERT INTO prets …'"; } else if (h.data.base && !h.data.gtid && r.io === 'Yes') { r.sql = 'No'; r.sno = 1062; r.serr = "Error 'Duplicate entry '1' for key 'PRIMARY'' on query. Default database: 'materiel'. Query: 'INSERT INTO prets …'"; } }
    if (r.io === 'Yes' && r.sql === 'Yes') { h.data.seq = M.data.seq; h.data.n = M.data.n; h.data.gtid = M.data.gtid; r.lag = 0; r.last = L.t; if (!r.ok) { r.ok = true; emit(L, 'repl-ok', { host: d }); } } else { r.ok = false; r.lag = r.io === 'Yes' ? L.t - (r.last || L.t) : null; }
  }
}

/* ====================================================================== nœuds Proxmox : alimentation, câbles, votes */
HA.VM = { 101: 'srv-lb01', 102: 'srv-lb02', 111: 'srv-app01', 112: 'srv-app02', 113: 'srv-app03', 121: 'srv-bdd01', 122: 'srv-bdd02', 130: 'mon01' };
HA.vmidOf = hn => (HA.HOSTS[hn] || {}).vmid;
const SW = { eno1: 'sw-serv1', eno2: 'sw-serv2' };
HA.SW_OF = SW;
HA.ethUp = (L, n, e) => { const x = L.px.node[n].eth[e]; return x.admin && x.cable && L.px.sw[SW[e]]; };
HA.slaves = (L, n) => { const net = L.px.node[n].net; return net.bond ? net.bond.slaves : net.port ? [net.port] : []; };
HA.linkUp = (L, n) => HA.slaves(L, n).some(e => HA.ethUp(L, n, e) && !(L.px.node[n].net.bond && L.px.node[n].net.bond.mode !== '802.3ad' && e === 'eno2' && L.px.node[n].net.bond.mode === 'broadcast'));
HA.nodeOn = (L, n) => L.px.node[n].power && !L.px.node[n].self && HA.linkUp(L, n);
HA.quorum = L => { const v = HA.PVES.filter(n => HA.nodeOn(L, n)).length; return { votes: v, expected: 3, quorate: v >= 2 }; };
// lecture de /etc/network/interfaces
HA.parseNet = text => {
  const ifs = {}, errs = []; let cur = null;
  String(text).split('\n').forEach((raw, i) => { const l = raw.replace(/#.*$/, '').trim(); if (!l) return; const w = l.split(/\s+/); if (w[0] === 'auto' || w[0] === 'allow-hotplug') { for (const x of w.slice(1)) (ifs[x] ||= { o: {} }).auto = true; return; } if (w[0] === 'iface') { cur = ifs[w[1]] ||= { o: {} }; cur.def = true; cur.method = w[3]; return; } if (w[0] === 'source' || w[0] === 'source-directory') return; if (!cur) { errs.push(`error: /etc/network/interfaces: line${i + 1}: unsupported keyword '${w[0]}'`); return; } cur.o[w[0].replace(/_/g, '-')] = w.slice(1).join(' '); });
  return { ifs, errs };
};
const MODES = { '0': 'balance-rr', '1': 'active-backup', '2': 'balance-xor', '3': 'broadcast', '4': '802.3ad', '5': 'balance-tlb', '6': 'balance-alb' };
HA.ifreload = (L, n) => {
  const P = HA.parseNet(L.H[n].files['/etc/network/interfaces'].body), br = P.ifs.vmbr0; if (P.errs.length) return { err: P.errs.join('\n'), code: 1 };
  const N = L.px.node[n], port = br && br.o['bridge-ports'], warn = []; let bond = null;
  if (!br || !port || port === 'none') { N.net = { bond: null, port: null }; return { err: "warning: vmbr0: aucun port : le nœud n'est plus joignable", code: 1 }; }
  if (/^bond/.test(port)) { const b = P.ifs[port]; if (!b || !b.def) { N.net = { bond: null, port: null }; return { err: `error: vmbr0: bridge port ${port} does not exist`, code: 1 }; }
    const sl = (b.o['bond-slaves'] || b.o.slaves || '').split(/\s+/).filter(x => SW[x]); let mode = b.o['bond-mode'] || 'balance-rr'; mode = MODES[mode] || mode; if (!Object.values(MODES).includes(mode)) return { err: `error: ${port}: invalid value "${mode}": bond-mode: allowed values: balance-rr active-backup balance-xor broadcast 802.3ad balance-tlb balance-alb`, code: 1 };
    if (!sl.length) { N.net = { bond: null, port: null }; return { err: `error: ${port}: bond requires at least one slave`, code: 1 }; }
    bond = { name: port, slaves: sl, mode, miimon: +(b.o['bond-miimon'] || 0), hash: b.o['bond-xmit-hash-policy'] || 'layer2', auto: !!b.auto }; if (!b.auto) warn.push(`warning: ${port}: interface not marked auto`); }
  else if (!SW[port]) { N.net = { bond: null, port: null }; return { err: `error: vmbr0: bridge port ${port} does not exist`, code: 1 }; }
  N.net = { bond, port: bond ? null : port }; emit(L, 'ifreload', { host: n }); HA.sync(L); return { out: warn.join('\n') };
};

/* ====================================================================== arrêt brutal et démarrage d'une machine */
HA.crash = (L, hn, clean) => { const h = L.H[hn]; if (!h) return; h.alive = false; h.up = false; if (!clean) emit(L, 'crash', { host: hn }); if (clean && h.ka) HA.kaStop(L, hn); h.hap = null; h.ka = null; if (h.db) h.db = null; for (const u of Object.values(h.svc)) { u.active = 'inactive'; u.pid = null; u.since = L.t; } };
HA.bootHost = (L, hn) => { const h = L.H[hn]; h.alive = true; h.up = true; h.boot = L.t; log(L, hn, 'kernel', `Linux version ${h.role === 'pve' ? HA.VER.pvek : HA.VER.kernel} booting`, 'kernel'); for (const [u, s] of Object.entries(h.svc)) if (s.enabled) HA.svcAction(L, hn, u, 'start'); emit(L, 'boot', { host: hn }); };
const vmsOn = (L, n) => Object.entries(L.px.vm).filter(([, v]) => v.node === n);
HA.vmsOn = vmsOn;
HA.task = (L, node, desc, st = 'OK', user = 'root@pam') => { L.px.tasks.push([L.t, node, user, desc, st]); if (L.px.tasks.length > 40) L.px.tasks.shift(); };
HA.sync = L => {
  for (const n of HA.PVES) { const N = L.px.node[n], h = L.H[n], on = N.power && !N.self; if (h.alive !== on) { if (on) HA.bootHost(L, n); else HA.crash(L, n); } h.up = HA.nodeOn(L, n);
    for (const [, v] of vmsOn(L, n)) if (!on && v.st === 'running') { v.st = 'dead'; HA.crash(L, v.n); } }
  for (const v of Object.values(L.px.vm)) { const h = L.H[v.n]; if (!h) continue; if (v.st !== 'running') { h.up = false; continue; } if (v.boot && L.t < v.boot) { h.up = false; continue; } if (!h.alive) { v.boot = 0; HA.bootHost(L, v.n); } h.up = HA.nodeOn(L, v.node); }
};
HA.vmStart = (L, id) => { const v = L.px.vm[id]; v.st = 'running'; v.boot = L.t + 20; };
HA.vmStop = (L, id, clean) => { const v = L.px.vm[id]; if (v.st !== 'running') return; v.st = 'stopped'; HA.crash(L, v.n, clean); L.H[v.n].up = false; };
HA.memUsed = (L, n) => 3 + vmsOn(L, n).filter(([, v]) => v.st === 'running').reduce((a, [, v]) => a + v.mem, 0);
// déplacement à chaud : le nœud d'arrivée doit exister, être en ligne, et avoir la mémoire
HA.migrate = (L, id, to) => { const v = L.px.vm[id]; const from = v.node; HA.step(L, 14); v.node = to; for (const j of Object.values(L.px.rep)) if (j.vm === +id && j.target === to) j.target = from; HA.task(L, from, `VM ${id} - Migrer`); emit(L, 'migrate', { id: +id, from, to, on: v.st === 'running' }); HA.sync(L); };
HA.negatives = (L, id) => Object.values(L.px.ha.rules).filter(r => r.aff === 'negative' && r.res.includes(+id)).flatMap(r => r.res).filter(x => x !== +id);
HA.haTarget = (L, id, not) => { const busy = HA.negatives(L, id).map(x => L.px.vm[x] && L.px.vm[x].node); const reps = Object.values(L.px.rep).filter(j => j.vm === +id && j.last != null).map(j => j.target); const c = HA.PVES.filter(n => n !== not && HA.nodeOn(L, n) && !L.px.node[n].maint && !busy.includes(n)); return c.filter(n => reps.includes(n)).concat(c.filter(n => !reps.includes(n))).map(n => ({ n, rep: reps.includes(n) }))[0] || null; };
function pveTick(L) {
  const q = HA.quorum(L).quorate, H = L.px.ha;
  for (const n of HA.PVES) { const N = L.px.node[n];
    const b = N.net.bond; if (b && b.slaves.length > 1) { const u = b.slaves.filter(e => HA.ethUp(L, n, e)).length; if (u === 1 && !N.leg) { N.leg = true; emit(L, 'une-jambe', { host: n, mode: b.mode }); } if (u > 1) N.leg = false; }
    if (HA.nodeOn(L, n)) { N.dead = null; } else if (N.dead == null) N.dead = L.t;
    // un nœud vivant mais seul, avec des machines protégées : son chien de garde le redémarre au bout d'une minute
    if (N.power && !N.self && !HA.linkUp(L, n) && N.dead != null && L.t - N.dead >= 60 && vmsOn(L, n).some(([id]) => H.res[id])) { N.self = true; N.selfAt = L.t; log(L, n, 'watchdog-mux', 'client watchdog expired - disable watchdog updates', 'pve-ha-lrm'); emit(L, 'self-fence', { host: n }); }
    if (N.self && L.t - N.selfAt >= 90 && HA.linkUp(L, n)) { N.self = false; for (const [, v] of vmsOn(L, n)) if (v.st === 'dead' && v.onboot) { v.st = 'running'; v.boot = L.t + 40; } }
  }
  for (const [id, r] of Object.entries(H.res)) { const v = L.px.vm[id]; if (!v) continue; const N = L.px.node[v.node], ko = !HA.nodeOn(L, v.node);
    if (r.state !== 'started') { r.cur = 'stopped'; continue; }
    if (!ko) { r.cur = 'started'; const away = HA.negatives(L, id).some(x => L.px.vm[x] && L.px.vm[x].node === v.node && H.res[x]);
      if (v.st !== 'running') { r.at = r.at || L.t + 10; r.cur = 'starting'; if (L.t >= r.at) { r.at = null; HA.vmStart(L, id); } }
      else if ((away || N.maint) && q) { r.mv = r.mv || L.t + 6; r.cur = 'migrate'; if (L.t >= r.mv) { r.mv = null; const t = HA.haTarget(L, id, v.node); if (t) { if (N.maint) r.home = v.node; const fr = v.node; v.node = t.n; for (const j of Object.values(L.px.rep)) if (j.vm === +id && j.target === t.n) j.target = fr; HA.task(L, fr, `HA ${id} - Migrer`); emit(L, 'migrate', { id: +id, from: fr, to: t.n, on: true, ha: true }); HA.sync(L); } } }
      else if (r.home && HA.nodeOn(L, r.home) && !L.px.node[r.home].maint) { r.bk = r.bk || L.t + 10; if (L.t >= r.bk) { r.bk = null; const fr = v.node; v.node = r.home; r.home = null; emit(L, 'migrate', { id: +id, from: fr, to: v.node, on: true, ha: true, back: true }); HA.sync(L); } }
      continue; }
    if (!q) { r.cur = 'freeze'; continue; }
    const d = L.t - N.dead; r.cur = d < 60 ? 'started' : d < 120 ? 'fence' : 'recovery';
    if (d >= 120) { const t = HA.haTarget(L, id, v.node); if (t && t.rep) { const j = Object.values(L.px.rep).find(x => x.vm === +id && x.target === t.n); const old = v.node; r.lost = Math.round((N.dead - (j.last || 0)) / 60); v.node = t.n; j.target = old; v.st = 'running'; v.boot = L.t + 25; r.cur = 'started'; log(L, t.n, 'pve-ha-crm[1204]', `recover service 'vm:${id}' from fenced node '${old}' to node '${t.n}'\nservice 'vm:${id}': state changed from 'recovery' to 'started'  (node = ${t.n})`, 'pve-ha-crm'); HA.task(L, t.n, `HA ${id} - Démarrer`); emit(L, 'ha-recover', { id: +id, from: old, to: t.n, lost: r.lost }); } else r.cur = 'error'; }
  }
  for (const j of Object.values(L.px.rep)) { const v = L.px.vm[j.vm]; if (!v || L.t < j.next) continue; j.next = L.t + j.min * 60; if (HA.nodeOn(L, v.node) && HA.nodeOn(L, j.target) && v.node !== j.target) { j.last = L.t; j.st = 'OK'; j.fail = 0; } else { j.st = 'error'; j.fail++; } }
}

/* ====================================================================== trafic, suivi des coupures, horloge */
function trafficTick(L) {
  const S = HA.service(L), T = L.traffic, rate = T.rate; T.req += rate;
  if (S.ko) { T.err += Math.max(1, Math.round(rate * S.ko)); T.errLog.push([L.t, S.code]); if (T.errLog.length > 40) T.errLog.shift(); }
  const last = L.suivi[L.suivi.length - 1]; if (!last || last.st !== S.st) { if (last) last.dur = L.t - last.t; L.suivi.push({ t: L.t, st: S.st, code: S.code }); if (L.suivi.length > 60) L.suivi.shift(); if (last) emit(L, 'suivi', { st: S.st, was: last.st, dur: last.dur }); }
  if ((S.st === 'OK' || S.st === 'PARTIEL') && L.t % 6 === 0) { const d = HA.DBS.find(x => L.H[x] && L.H[x].up && L.H[x].db && !L.H[x].db.ro && L.H[x].data.base && !L.H[x].data.repl); if (d) { const D = L.H[d].data; D.n++; D.seq++; D.gtid = `0-${L.H[d].db.sid}-${D.seq}`; } }
  const e = HA.entryHost(L), hap = e && HA.hapUp(L, e) ? L.H[e].hap : null; if (!hap) return;
  const fe = hap.fe.fe_materiel; if (fe) { fe.stot += rate; fe.req += rate; fe.h2xx += rate; fe.scur = Math.round(rate * 1.6); }
  const srv = Object.values(hap.srv).filter(s => s.be === 'be_app'), us = srv.filter(HA.srvUsable), w = us.reduce((a, s) => a + s.weight, 0) || 1;
  for (const s of srv) { const t = HA.byIp(s.ip), ws = t && L.H[t] ? HA.webState(L, t) : 'down';
    if (HA.srvUsable(s)) { const k = Math.round(rate * s.weight / w); s.stot += k; s.lbtot += k; s.scur = Math.round(k * 1.5) + HA.hash(s.name + L.t) % 3; s.smax = Math.max(s.smax, s.scur); if (ws === 'nogw' || ws === 'nobase') s.h5xx += k; if (ws === 'down' || ws === 'refused') s.econ += k; }
    else if (s.scur > 0) { if (ws !== 'ok' && ws !== 'lecture') { T.err += s.scur; T.errLog.push([L.t, 'coupées']); s.scur = 0; emit(L, 'coupees', { srv: s.name }); } else s.scur = Math.floor(s.scur * (s.admin.maint ? 0.3 : 0.6)); } }
}
HA.step = (L, sec = 1) => { let c = false; for (let i = 0; i < sec; i++) { L.t += 1; HA.sync(L); pveTick(L); for (const hn of HA.LBS) if (L.H[hn] && L.H[hn].up && L.H[hn].hap) c = HA.hapTick(L, hn) || c; c = HA.kaTick(L) || c; replTick(L); trafficTick(L); } return c; };
HA.settle = (L, s) => HA.step(L, s);
HA.dernierArret = L => { const s = L.suivi.filter(x => x.st === 'PANNE' && x.dur != null); return s.length ? s[s.length - 1] : null; };

/* ====================================================================== services systemd */
const U = (desc, file, reload) => ({ desc, file: file || '/usr/lib/systemd/system/', reload });
HA.UNITS = { haproxy: U('HAProxy Load Balancer', 0, 1), keepalived: U('Keepalive Daemon (LVS and VRRP)', 0, 1), nginx: U('A high performance web server and a reverse proxy server', 0, 1), materiel: U('Prêt de matériel Aurora', '/etc/systemd/system/'), mariadb: U('MariaDB 11.8.3 database server'), ssh: U('OpenBSD Secure Shell server', 0, 1), cron: U('Regular background program processing daemon'), centengine: U('Centreon Engine', 0, 1), 'pve-cluster': U('The Proxmox VE cluster filesystem'), corosync: U('Corosync Cluster Engine'), 'pve-ha-lrm': U('PVE Local HA Resource Manager Daemon'), 'pve-ha-crm': U('PVE Cluster HA Resource Manager Daemon'), pveproxy: U('PVE API Proxy Server', 0, 1) };
for (const [k, u] of Object.entries(HA.UNITS)) if (u.file.endsWith('/')) u.file += k + '.service';
HA.svcAction = (L, hn, unit, act) => {
  const h = L.H[hn], u = h.svc[unit], D = HA.UNITS[unit];
  if (!u || !D) return { err: `Failed to ${act} ${unit}.service: Unit ${unit}.service not found.`, code: 5 };
  const job = (v = 'failed') => `Job for ${unit}.service ${v} because the control process exited with error code.\nSee "systemctl status ${unit}.service" and "journalctl -xeu ${unit}.service" for details.`;
  const sysd = m => log(L, hn, 'systemd[1]', m, unit), up = () => Object.assign(u, { active: 'active', since: L.t, pid: HA.pidSeq(L), result: 'success' });
  const fail = () => { Object.assign(u, { active: 'failed', pid: null, since: L.t, result: 'exit-code' }); sysd(`${unit}.service: Main process exited, code=exited, status=1/FAILURE\n${unit}.service: Failed with result 'exit-code'.\nFailed to start ${unit}.service - ${D.desc}.`); emit(L, 'svc-fail', { host: hn, unit }); return { err: job(), code: 1 }; };
  if (act === 'enable' || act === 'disable') { const w = act === 'enable', was = u.enabled; u.enabled = w; if (was === w) return { out: '' }; const l = `/etc/systemd/system/multi-user.target.wants/${unit}.service`; return { out: w ? `Created symlink '${l}' → '${D.file}'.` : `Removed '${l}'.` }; }
  const stop = () => { if (u.active !== 'active') { u.active = 'inactive'; return; } sysd(`Stopping ${unit}.service - ${D.desc}...`); if (unit === 'haproxy') HA.hapStop(L, hn); if (unit === 'keepalived') HA.kaStop(L, hn); if (unit === 'mariadb') h.db = null; Object.assign(u, { active: 'inactive', pid: null, since: L.t }); sysd(`${unit}.service: Deactivated successfully.\nStopped ${unit}.service - ${D.desc}.`); };
  if (act === 'stop') { const was = u.active; stop(); if (was === 'active') emit(L, 'svc-stop', { host: hn, unit }); return { out: '' }; }
  if (act === 'start' || act === 'restart') {
    if (act === 'start' && u.active === 'active') return { out: '' };
    stop(); sysd(`Starting ${unit}.service - ${D.desc}...`);
    if (unit === 'haproxy') { const r = HA.hapRun(L, hn, 'start'); if (!r.ok) { h.hap = null; const p = `[ALERT]    (${L.pid + 1}) : `; log(L, hn, `haproxy[${L.pid + 1}]`, r.check && r.check.errs.length ? r.check.errs.map(e => p + 'config : ' + e).join('\n') + `\n${p}config : Fatal errors found in configuration.` : p + 'config : no <listen> line. Nothing to do !', 'haproxy'); return fail(); } up(); u.pid = h.hap.master; sysd('Started haproxy.service - HAProxy Load Balancer.'); emit(L, act === 'restart' ? 'hap-restart' : 'hap-started', { host: hn }); return { out: '' }; }
    if (unit === 'keepalived') { const r = HA.kaCheck(L, hn); if (r.missing) { sysd('keepalived.service - Keepalive Daemon (LVS and VRRP) was skipped because of an unmet condition check (ConditionFileNotEmpty=/etc/keepalived/keepalived.conf).'); u.cond = true; return { out: '' }; } u.cond = false; if (!r.ok) { log(L, hn, 'Keepalived[' + (L.pid + 1) + ']', r.errs.join('\n'), 'keepalived'); return fail(); } HA.kaStart(L, hn); up(); u.pid = h.ka.pid; sysd('Started keepalived.service - Keepalive Daemon (LVS and VRRP).'); return { out: '' }; }
    if (unit === 'mariadb') { const r = HA.dbStart(L, hn); if (!r.ok) return fail(); up(); sysd(`Started mariadb.service - ${D.desc}.`); emit(L, 'db-start', { host: hn }); return { out: '' }; }
    up(); sysd(`Started ${unit}.service - ${D.desc}.`);
    if (unit === 'materiel') { h.paniers = {}; const t = h.files['/etc/materiel/materiel.env']; const g = k => { const m = t && t.body.match(new RegExp('^' + k + '=(.*)$', 'm')); return m ? m[1].trim().replace(/^["']|["']$/g, '') : ''; }; h.app = { db: g('DB_HOST'), sec: g('DB_SECOURS') }; u.warm = L.t + 4; log(L, hn, `materiel[${u.pid}]`, `Demarrage, port 8080, base ${h.app.db}${h.app.sec ? ', secours ' + h.app.sec : ''}`, 'materiel'); if (!HA.dbReach(L, h.app.db)) log(L, hn, `materiel[${u.pid}]`, `ERROR base injoignable : connexion a ${h.app.db}:3306 impossible`, 'materiel'); emit(L, 'app-start', { host: hn }); }
    return { out: '' };
  }
  if (act === 'reload') {
    if (!D.reload) return { err: `Failed to reload ${unit}.service: Job type reload is not applicable for unit ${unit}.service.`, code: 1 };
    if (u.active !== 'active') return { err: `${unit}.service is not active, cannot reload.`, code: 1 };
    sysd(`Reloading ${unit}.service - ${D.desc}...`);
    if (unit === 'haproxy') { const r = HA.hapRun(L, hn, 'reload'); if (!r.ok) { log(L, hn, `haproxy[${L.pid + 1}]`, r.check.errs.map(e => `[ALERT]    (${L.pid + 1}) : config : ${e}`).join('\n') || 'config : no listener', 'haproxy'); sysd('Reload failed for haproxy.service - HAProxy Load Balancer.'); return { err: job(), code: 1 }; } emit(L, 'hap-reloaded', { host: hn }); }
    if (unit === 'keepalived') { const r = HA.kaCheck(L, hn); if (!r.ok) { log(L, hn, 'Keepalived[' + u.pid + ']', r.errs.join('\n'), 'keepalived'); return { err: job(), code: 1 }; } const old = h.ka; HA.kaStop(L, hn); L.prio0 = null; HA.kaStart(L, hn); if (old) for (const [n, s] of Object.entries(old.inst)) if (h.ka.inst[n]) Object.assign(h.ka.inst[n], { state: s.state, lastHeard: L.t }); }
    sysd(`Reloaded ${unit}.service - ${D.desc}.`); return { out: '' };
  }
  return { err: `Unknown command verb '${act}'.`, code: 1 };
};

/* ====================================================================== état de départ des missions */
const PLACE = { 101: ['pve01', 2, 1, 16], 102: ['pve02', 2, 1, 16], 111: ['pve01', 4, 2, 32], 112: ['pve02', 4, 2, 32], 113: ['pve03', 4, 2, 32], 121: ['pve01', 8, 4, 80], 122: ['pve02', 8, 4, 80], 130: ['pve02', 8, 4, 64] };
HA.base = n => {
  const L = { n, t: 0, t0: HA.START[n] || HA.START[1], H: {}, ev: [], seen: {}, R: {}, ui: {}, pid: 2400 + n * 37, rr: {}, traffic: { rate: 12, req: 0, err: 0, errLog: [] }, arp: null, viaVip: n >= 6, suivi: [], tests: [], px: { node: {}, vm: {}, sw: { 'sw-serv1': true, 'sw-serv2': true }, ha: { res: {}, rules: {} }, rep: {}, tasks: [] } };
  for (const p of HA.PVES) L.px.node[p] = { power: true, maint: false, mem: 64, eth: { eno1: { admin: true, cable: true, fail: 0 }, eno2: { admin: true, cable: true, fail: 0 } }, net: { bond: null, port: 'eno1' }, dead: null };
  const vms = [121, 130].concat(n <= 4 ? [111] : [], n >= 2 ? [101, 112] : [], n >= 4 ? [113] : [], n >= 5 ? [102] : [], n >= 6 ? [122] : []).sort();
  for (const hn of ['poste-adm', ...HA.PVES, ...vms.map(i => HA.VM[i])]) { L.H[hn] = mkHost(L, hn); L.H[hn].alive = true; }
  for (const id of vms) { const [node, mem, cores, disk] = PLACE[id]; L.px.vm[id] = { n: HA.VM[id], node, mem, cores, disk, st: 'running', onboot: true, boot: 0 }; }
  for (const p of HA.PVES) HA.ifreload(L, p);
  const W = (hn, p, body, mode) => { if (L.H[hn]) L.H[hn].files[p] = Object.assign({ mode: '644', owner: 'root', group: 'root' }, L.H[hn].files[p] || {}, { body }, mode ? { mode } : {}); };
  // base de données : srv-bdd01 est la seule jusqu'à la mission 6
  const B1 = L.H['srv-bdd01'], B2 = L.H['srv-bdd02'];
  W('srv-bdd01', '/etc/mysql/mariadb.conf.d/60-aurora.cnf', '# Ouverte aux serveurs d\'application (Quentin)\n[mariadbd]\nbind-address = 10.20.10.51\n');
  const users = [{ u: 'materiel', h: '10.20.10.%', p: 'Kayak-Sable-64', g: [{ p: 'SELECT, INSERT, UPDATE, DELETE', on: '`materiel`.*' }] }];
  B1.data = { base: true, n: 1842 + n * 61, seq: 4210 + n * 175, gtid: null, users, repl: null }; B1.data.gtid = `0-1-${B1.data.seq}`;
  if (B2) W('srv-bdd02', '/etc/mysql/mariadb.conf.d/60-aurora.cnf', '[mariadbd]\nbind-address = 10.20.10.52\n');
  if (n >= 7) {
    W('srv-bdd01', '/etc/mysql/mariadb.conf.d/70-replication.cnf', '[mariadbd]\nserver_id = 1\nlog_bin   = mariadb-bin\n'); W('srv-bdd02', '/etc/mysql/mariadb.conf.d/70-replication.cnf', '[mariadbd]\nserver_id = 2\nlog_bin   = mariadb-bin\nread_only = 1\n');
    users.push({ u: 'copie', h: '10.20.10.52', p: 'Phare-Lichen-88', g: [{ p: 'REPLICATION SLAVE', on: '*.*' }] });
    B2.data = Object.assign(clone(B1.data), { repl: { host: '10.20.10.51', user: 'copie', pass: 'Phare-Lichen-88', on: [1, 1], last: 0 } });
  }
  for (const d of HA.DBS) if (L.H[d]) HA.dbStart(L, d);
  // répartiteurs
  const lvl = [0, 0, 0, 1, 3, 4, 4, 4, 4][n];
  for (const hn of HA.LBS) { const h = L.H[hn]; if (!h) continue; if (n >= 4) W(hn, '/etc/haproxy/certs/materiel.pem', HA.PEM, '600'); if (n >= 6 || (lvl && hn === 'srv-lb01')) W(hn, '/etc/haproxy/haproxy.cfg', HA.hapCfg(lvl)); if (n === 3) h.files['/etc/haproxy/haproxy.cfg'].body += '\n' + HA.STATS_CFG; if (n >= 6) W(hn, '/etc/keepalived/keepalived.conf', HA.kaCfg(hn)); }
  if (n === 5) { L.H['srv-lb02'].svc.haproxy.enabled = true; }
  if (n === 3) { const h = L.H['srv-app02']; h.files['/etc/materiel/materiel.env'].body = HA.envFile('10.20.10.15'); h.app.db = '10.20.10.15'; h.log.push([-1260, 'materiel[1102]', 'Demarrage, port 8080, base 10.20.10.15', 'materiel'], [-1258, 'materiel[1102]', 'ERROR base injoignable : connexion a 10.20.10.15:3306 impossible', 'materiel']); }
  if (n === 8) {
    // veille de match : quatre défauts silencieux
    W('srv-lb02', '/etc/haproxy/haproxy.cfg', HA.hapCfg(3).replace(/\tserver srv-app02.*\n/, ''));
    W('srv-lb02', '/etc/keepalived/keepalived.conf', HA.kaCfg('srv-lb02', { peer: '10.20.10.13' }));
    B2.data.repl.on = [0, 0]; B2.data.n -= 214; B2.data.seq -= 640;
    L.px.vm[102].node = 'pve01';
    L.px.ha.res[130] = { state: 'started', cur: 'started' }; L.px.rep['130-0'] = { vm: 130, target: 'pve03', min: 15, last: -400, next: 500, st: 'OK', fail: 0 };
  }
  if (n === 7) { L.px.vm[102].node = 'pve01'; }
  for (const hn of HA.LBS) { const h = L.H[hn]; if (!h) continue; const run = (n >= 6 || (n >= 3 && hn === 'srv-lb01')); if (!run) continue; for (const u of ['haproxy'].concat(n >= 6 ? ['keepalived'] : [])) { h.svc[u].enabled = true; HA.svcAction(L, hn, u, 'start'); } if (h.hap) h.hap.since = -86400 * 3; }
  HA.settle(L, 14);
  if (n === 8) for (const hn of HA.LBS) if (HA.vipOn(L, hn)) L.arp = 'srv-lb01';
  const past = 86400 * 2;
  for (const h of Object.values(L.H)) { h.log = h.log.map(x => x[0] >= 0 ? [x[0] - past, x[1], x[2], x[3]] : x).sort((a, b) => a[0] - b[0]); for (const u of Object.values(h.svc)) if (u.since >= 0) u.since -= past; if (h.ka) for (const s of Object.values(h.ka.inst)) s.since -= past; if (h.hap) for (const s of Object.values(h.hap.srv)) { s.lastchg = s.lastchg || -past; s.chkfail = s.op === 'UP' ? 0 : s.chkfail; } }
  L.t0 -= L.t; L.ev = []; L.traffic.err = 0; L.traffic.req = 0; L.traffic.errLog = []; L.suivi = [{ t: -past, st: HA.service(L).st, code: HA.service(L).code }]; L.px.tasks = [];
  return L;
};
HA.snapshot = L => JSON.stringify(L);
HA.restore = s => typeof s === 'string' ? JSON.parse(s) : clone(s);
})(typeof window !== 'undefined' ? window : globalThis);
