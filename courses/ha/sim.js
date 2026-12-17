/* Uptime · Haute disponibilité et répartition de charge — modèle de simulation (sans DOM).
   Le siège d'Aurora : deux répartiteurs Debian 13 (lb01, lb02) avec HAProxy 3.0 et keepalived 2.3, trois frontaux
   de la billetterie (web01..web03, nginx + application), un cluster Pacemaker/Corosync de trois nœuds pour la
   passerelle de paiement (pay01..pay03). Tout l'état vit dans L (JSON pur) : fichiers, services, configuration
   chargée par chaque démon, état des sondes, élection VRRP, règles nftables, ressources du cluster, trafic.
   L'interpréteur (engine.js) lit et modifie cet état ; les objectifs des missions (labs.js) le vérifient. */
(function (G) {
'use strict';
const HA = G.HA = {};

/* ====================================================================== constantes de l'univers Aurora */
HA.HOSTS = {
  lb01: { ip: '10.10.20.91', role: 'lb', mac: 'bc:24:11:20:91:01', label: 'Répartiteur 1 (HAProxy + keepalived)', vmid: 191 },
  lb02: { ip: '10.10.20.92', role: 'lb', mac: 'bc:24:11:20:92:01', label: 'Répartiteur 2 (HAProxy + keepalived)', vmid: 192 },
  web01: { ip: '10.10.20.80', role: 'web', mac: 'bc:24:11:20:80:01', label: 'Frontal billetterie 1', vmid: 180 },
  web02: { ip: '10.10.20.81', role: 'web', mac: 'bc:24:11:20:81:01', label: 'Frontal billetterie 2', vmid: 181 },
  web03: { ip: '10.10.20.82', role: 'web', mac: 'bc:24:11:20:82:01', label: 'Frontal billetterie 3', vmid: 182 },
  pay01: { ip: '10.10.20.101', role: 'pay', mac: 'bc:24:11:20:a1:01', label: 'Nœud de cluster paiement 1', vmid: 231 },
  pay02: { ip: '10.10.20.102', role: 'pay', mac: 'bc:24:11:20:a2:01', label: 'Nœud de cluster paiement 2', vmid: 232 },
  pay03: { ip: '10.10.20.103', role: 'pay', mac: 'bc:24:11:20:a3:01', label: 'Nœud de cluster paiement 3', vmid: 233 },
};
HA.VIP = '10.10.20.90';
HA.PAYVIP = '10.10.20.100';
HA.GW = '10.10.20.1';
HA.NAME = 'billetterie.aurora-sport.fr';
HA.PUBLIC = '203.0.113.10';
HA.LBS = ['lb01', 'lb02'];
HA.WEBS = ['web01', 'web02', 'web03'];
HA.PAYS = ['pay01', 'pay02', 'pay03'];
HA.VER = { hap: '3.0.11-1', ka: '2.3.3', ngx: '1.26.3', pcm: '3.0.0', pcs: '0.12.0.2', coro: '3.1.9', kernel: '6.12.57+deb13-amd64' };
// Début de chaque mission (heure de Paris, en secondes depuis l'époque Unix)
const T0 = Date.UTC(2026, 10, 16, 8, 30, 0) / 1000; // lundi 16 novembre 2026, 9 h 30 à Paris
HA.START = [0, T0, T0 + 86400 * 2 + 3600, T0 + 86400 * 7, T0 + 86400 * 9 + 1800, T0 + 86400 * 14 + 5400, T0 + 86400 * 21, T0 + 86400 * 23 + 3600, T0 + 86400 * 32 + 28800];

/* ====================================================================== utilitaires */
HA.clone = o => JSON.parse(JSON.stringify(o));
const pad = (n, w = 2) => String(n).padStart(w, '0');
HA.pad = pad;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
HA.MON = MON; HA.DAY = DAY;
// heure locale de Paris (CET, UTC+1 en novembre-décembre)
const loc = t => new Date((t + 3600) * 1000);
HA.now = L => L.t0 + L.t;
HA.sysDate = (L, dt = 0) => { const d = loc(HA.now(L) + dt); return `${MON[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
HA.clock = (L, dt = 0) => { const d = loc(HA.now(L) + dt); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
HA.httpDate = L => { const d = new Date(HA.now(L) * 1000); return `${DAY[d.getUTCDay()]}, ${pad(d.getUTCDate())} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} GMT`; };
HA.longDate = (L, dt = 0) => { const d = loc(HA.now(L) + dt); return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${d.getUTCFullYear()}`; };
HA.dateCmd = L => { const d = loc(HA.now(L)); return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} CET ${d.getUTCFullYear()}`; };
HA.nginxDate = (L, dt = 0) => { const d = loc(HA.now(L) + dt); return `${pad(d.getUTCDate())}/${MON[d.getUTCMonth()]}/${d.getUTCFullYear()}:${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0100`; };
HA.dur = s => { s = Math.max(0, Math.round(s)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return d ? `${d}d${h}h` : h ? `${h}h${m}m` : m ? `${m}m${x}s` : `${x}s`; };
HA.ago = s => { s = Math.max(0, Math.round(s)); if (s < 60) return `${s}s ago`; if (s < 3600) return `${Math.floor(s / 60)}min ${s % 60}s ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}min ago`; return `${Math.floor(s / 86400)} days ago`; };
HA.ip2n = ip => { const p = String(ip).split('.').map(Number); if (p.length !== 4 || p.some(x => !(x >= 0 && x <= 255) || Number.isNaN(x))) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
HA.isIp = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(String(s)) && HA.ip2n(s) != null;
HA.inCidr = (ip, cidr) => { const [net, len = '32'] = String(cidr).split('/'); const a = HA.ip2n(ip), b = HA.ip2n(net), l = +len; if (a == null || b == null || !(l >= 0 && l <= 32)) return false; const m = l === 0 ? 0 : (~0 << (32 - l)) >>> 0; return ((a & m) >>> 0) === ((b & m) >>> 0); };
HA.byIp = ip => Object.keys(HA.HOSTS).find(h => HA.HOSTS[h].ip === ip) || null;
HA.hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
HA.sha256 = s => { let a = HA.hash(s), out = ''; for (let i = 0; i < 8; i++) { a = Math.imul(a ^ (a >>> 15), 2246822507) >>> 0; a = Math.imul(a ^ (a >>> 13), 3266489909) >>> 0; a = (a ^ (a >>> 16)) >>> 0; out += a.toString(16).padStart(8, '0'); a = (a + HA.hash(s + i)) >>> 0; } return out; };
HA.md5 = s => HA.sha256(s).slice(0, 32);
const lev = (a, b) => { const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; };
HA.suggest = (w, list) => { let best = null, bd = 99; for (const x of list) { const v = lev(w, x); if (v < bd) { bd = v; best = x; } } return bd <= Math.max(2, Math.floor(w.length / 3)) ? best : null; };
HA.timeVal = v => { const m = String(v || '').match(/^(\d+)(us|ms|s|m|h|d)?$/); if (!m) return null; const n = +m[1], u = m[2] || 'ms'; return u === 'us' ? n / 1e6 : u === 'ms' ? n / 1000 : u === 's' ? n : u === 'm' ? n * 60 : u === 'h' ? n * 3600 : n * 86400; };
HA.lc = s => String(s == null ? '' : s).toLowerCase();

/* ====================================================================== journal d'événements et journaux système */
HA.ev = (L, k, p) => L.ev.some(e => e.k === k && (!p || p(e)));
HA.emit = (L, k, data = {}) => { L.ev.push(Object.assign({ k, t: L.t }, data)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
// journal système d'un hôte : [horodatage relatif, identifiant (ex. haproxy[1234]), message, unité]
HA.log = (L, hn, ident, msg, unit) => { const h = L.H[hn]; if (!h) return; for (const m of String(msg).split('\n')) h.log.push([L.t, ident, m, unit || ident.replace(/\[\d+\]$/, '')]); if (h.log.length > 260) h.log.splice(0, h.log.length - 260); };
HA.pidSeq = (L) => { L.pid = (L.pid || 2400) + 1 + (L.pid % 7); return L.pid; };

/* ====================================================================== fichiers de référence */
HA.DEB_HAP = `global
	log /dev/log	local0
	log /dev/log	local1 notice
	chroot /var/lib/haproxy
	stats socket /run/haproxy/admin.sock mode 660 level admin
	stats timeout 30s
	user haproxy
	group haproxy
	daemon

	# Default SSL material locations
	ca-base /etc/ssl/certs
	crt-base /etc/ssl/private

	# See: https://ssl-config.mozilla.org/#server=haproxy&server-version=2.0.3&config=intermediate
	ssl-default-bind-ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384
	ssl-default-bind-ciphersuites TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256
	ssl-default-bind-options ssl-min-ver TLSv1.2 no-tls-tickets

defaults
	log	global
	mode	http
	option	httplog
	option	dontlognull
	timeout connect 5000
	timeout client  50000
	timeout server  50000
	errorfile 400 /etc/haproxy/errors/400.http
	errorfile 403 /etc/haproxy/errors/403.http
	errorfile 408 /etc/haproxy/errors/408.http
	errorfile 500 /etc/haproxy/errors/500.http
	errorfile 502 /etc/haproxy/errors/502.http
	errorfile 503 /etc/haproxy/errors/503.http
	errorfile 504 /etc/haproxy/errors/504.http
`;

// Configuration d'Aurora telle qu'elle est à la fin de chaque mission (sert à construire l'état des missions suivantes).
HA.hapCfg = (lvl, o = {}) => {
  const vipBind = lvl >= 6;
  const a = vipBind ? HA.VIP : HA.HOSTS.lb01.ip;
  const lines = [HA.DEB_HAP.replace('defaults\n', 'defaults\n').replace('\ttimeout server  50000\n', '\ttimeout server  50000\n' + (lvl >= 3 ? '\toption\tforwardfor\n\toption\tredispatch\n\tretries 3\n' : ''))];
  lines.push('frontend fe_billetterie');
  lines.push(`\tbind ${a}:80`);
  if (lvl >= 4) {
    lines.push(`\tbind ${a}:443 ssl crt /etc/haproxy/certs/billetterie.pem alpn h2,http/1.1`);
    lines.push('\thttp-request redirect scheme https code 301 unless { ssl_fc }');
    lines.push('\thttp-request set-header X-Forwarded-Proto https if { ssl_fc }');
    lines.push('\thttp-response set-header Strict-Transport-Security "max-age=31536000"');
  }
  if (lvl >= 3) { lines.push('\tacl is_api path_beg /api/'); lines.push('\tuse_backend be_api if is_api'); }
  lines.push('\tdefault_backend be_web', '');
  lines.push('backend be_web', '\tbalance roundrobin');
  if (lvl >= 2) {
    lines.push('\toption httpchk', `\thttp-check send meth GET uri /health ver HTTP/1.1 hdr Host ${HA.NAME}`, '\thttp-check expect status 200');
    lines.push('\tdefault-server inter 2s fall 3 rise 2');
  }
  if (lvl >= 3) lines.push('\tcookie SRVID insert indirect nocache httponly');
  const ck = n => lvl >= 3 ? ` cookie w${n}` : '';
  lines.push(`\tserver web01 ${HA.HOSTS.web01.ip}:80 check${ck(1)}`, `\tserver web02 ${HA.HOSTS.web02.ip}:80 check${ck(2)}`);
  if (lvl >= 5 && !o.noWeb03) lines.push(`\tserver web03 ${HA.HOSTS.web03.ip}:80 check${ck(3)}`);
  lines.push('');
  if (lvl >= 3) {
    lines.push('backend be_api', '\tbalance leastconn', '\toption httpchk', `\thttp-check send meth GET uri /health ver HTTP/1.1 hdr Host ${HA.NAME}`, '\thttp-check expect status 200', '\tdefault-server inter 2s fall 3 rise 2');
    lines.push(`\tserver web01 ${HA.HOSTS.web01.ip}:80 check`, `\tserver web02 ${HA.HOSTS.web02.ip}:80 check`);
    if (lvl >= 5 && !o.noWeb03) lines.push(`\tserver web03 ${HA.HOSTS.web03.ip}:80 check`);
    lines.push('');
  }
  if (lvl >= 4) {
    lines.push('frontend stats', '\tbind *:8404', '\tacl adm src 10.10.10.0/24 127.0.0.1', '\thttp-request deny unless adm', '\tstats enable', '\tstats uri /stats', '\tstats refresh 10s', '\tstats admin if adm', '');
  }
  return lines.join('\n');
};

HA.NGINX_SITE = h => `upstream billetterie_app {
    server 127.0.0.1:8000;
    keepalive 16;
}

server {
    listen 80 default_server;
    server_name ${HA.NAME};
    root /srv/billetterie/static;

    add_header X-Served-By $hostname always;

    location /static/ {
        expires 7d;
    }

    location / {
        proxy_pass http://billetterie_app;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }
}
`;
HA.NFT_LB = (vrrp, peer) => `#!/usr/sbin/nft -f
# Pare-feu local des répartiteurs (Ondalis, référentiel de durcissement v4)

flush ruleset

table inet filter {
	chain input {
		type filter hook input priority filter; policy drop;
		ct state established,related accept
		ct state invalid drop
		iifname "lo" accept
		ip saddr 10.10.10.0/24 tcp dport 22 accept
		tcp dport { 80, 443 } accept
		ip saddr { 10.10.10.0/24, 127.0.0.1 } tcp dport 8404 accept
		icmp type { echo-request, destination-unreachable, time-exceeded } accept${vrrp ? `\n		ip saddr ${peer} ip protocol vrrp accept` : ''}
	}
	chain forward {
		type filter hook forward priority filter; policy drop;
	}
	chain output {
		type filter hook output priority filter; policy accept;
	}
}
`;
HA.kaCfg = (hn, o = {}) => {
  const me = HA.HOSTS[hn].ip, peer = HA.HOSTS[hn === 'lb01' ? 'lb02' : 'lb01'].ip;
  const master = hn === 'lb01';
  const state = o.nopreempt ? 'BACKUP' : master ? 'MASTER' : 'BACKUP';
  return `! keepalived — ${hn} (billetterie)
global_defs {
    router_id ${hn}
    enable_script_security
    script_user keepalived_script
}

vrrp_script chk_haproxy {
    script "/usr/bin/systemctl is-active --quiet haproxy"
    interval 2
    fall 2
    rise 2
    weight -30
}

vrrp_instance VI_BIL {
    state ${state}
    interface ens18
    virtual_router_id 90
    priority ${master ? 120 : 100}
    advert_int 1${o.nopreempt ? '\n    nopreempt' : ''}
    unicast_src_ip ${me}
    unicast_peer {
        ${peer}
    }
    virtual_ipaddress {
        ${HA.VIP}/24 dev ens18
    }
    track_script {
        chk_haproxy
    }
}
`;
};
HA.PEM_CERT = `-----BEGIN CERTIFICATE-----
MIIFUzCCBDugAwIBAgISBNtq9n8u1t7pVd0v4a2S3uVvMA0GCSqGSIb3DQEBCwUA
MDMxCzAJBgNVBAYTAlVTMRYwFAYDVQQKEw1MZXQncyBFbmNyeXB0MQwwCgYDVQQD
EwNSMTIwHhcNMjYxMDI2MDcxMjQxWhcNMjcwMTI0MDcxMjQwWjAmMSQwIgYDVQQD
ExtiaWxsZXR0ZXJpZS5hdXJvcmEtc3BvcnQuZnIwggEiMA0GCSqGSIb3DQEBAQUA
(…certificat feuille, 1 842 octets…)
-----END CERTIFICATE-----
-----BEGIN CERTIFICATE-----
MIIFBjCCAu6gAwIBAgIRAIp9PhPWLzDvI4a9KQdrNPgwDQYJKoZIhvcNAQELBQAw
(…certificat intermédiaire R12, 1 826 octets…)
-----END CERTIFICATE-----
`;
HA.PEM_KEY = `-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQC7Y3dGc2ltdWxl
(…clé privée RSA 2048 bits — simulée, aucun secret réel…)
-----END PRIVATE KEY-----
`;

/* ====================================================================== analyse de haproxy.cfg */
const HAP_KW = {
  global: ['log', 'chroot', 'stats', 'user', 'group', 'daemon', 'ca-base', 'crt-base', 'ssl-default-bind-ciphers', 'ssl-default-bind-ciphersuites', 'ssl-default-bind-options', 'ssl-default-server-options', 'maxconn', 'nbthread', 'pidfile', 'hard-stop-after', 'tune.ssl.default-dh-param', 'server-state-file', 'server-state-base', 'master-worker', 'cpu-map', 'log-send-hostname', 'setenv', 'presetenv', 'expose-experimental-directives', 'tune.bufsize', 'ulimit-n'],
  proxy: ['log', 'mode', 'option', 'no', 'timeout', 'errorfile', 'bind', 'default_backend', 'use_backend', 'acl', 'http-request', 'http-response', 'balance', 'server', 'default-server', 'cookie', 'http-check', 'tcp-check', 'stats', 'maxconn', 'retries', 'redirect', 'hash-type', 'stick-table', 'stick', 'fullconn', 'description', 'capture', 'monitor-uri', 'compression', 'http-reuse', 'load-server-state-from-file', 'tcp-request', 'http-after-response', 'filter', 'errorfiles', 'unique-id-format', 'log-format', 'http-error', 'dynamic-cookie-key', 'enabled', 'disabled'],
};
const SRV_KW = ['check', 'inter', 'fastinter', 'downinter', 'fall', 'rise', 'weight', 'cookie', 'backup', 'send-proxy', 'send-proxy-v2', 'maxconn', 'disabled', 'ssl', 'verify', 'sni', 'check-ssl', 'port', 'addr', 'slowstart', 'on-marked-down', 'on-marked-up', 'observe', 'error-limit', 'resolvers', 'init-addr', 'track', 'agent-check', 'agent-port', 'agent-inter', 'alpn', 'proto', 'check-send-proxy', 'enabled', 'id', 'maxqueue', 'minconn', 'no-check', 'pool-max-conn'];
const SRV_ARG = { inter: 1, fastinter: 1, downinter: 1, fall: 1, rise: 1, weight: 1, cookie: 1, maxconn: 1, verify: 1, sni: 1, port: 1, addr: 1, slowstart: 1, 'on-marked-down': 1, 'on-marked-up': 1, observe: 1, 'error-limit': 1, resolvers: 1, 'init-addr': 1, track: 1, 'agent-port': 1, 'agent-inter': 1, alpn: 1, proto: 1, id: 1, maxqueue: 1, minconn: 1, 'pool-max-conn': 1 };
const BIND_KW = ['ssl', 'crt', 'alpn', 'accept-proxy', 'transparent', 'v4v6', 'v6only', 'name', 'maxconn', 'ca-file', 'verify', 'crt-list', 'strict-sni', 'ssl-min-ver', 'ciphers', 'ciphersuites', 'npn', 'process', 'thread', 'defer-accept', 'tfo', 'interface', 'curves', 'allow-0rtt', 'quic-cc-algo', 'mode', 'user', 'group', 'level', 'expose-fd'];
const BIND_ARG = { crt: 1, alpn: 1, name: 1, maxconn: 1, 'ca-file': 1, verify: 1, 'crt-list': 1, 'ssl-min-ver': 1, ciphers: 1, ciphersuites: 1, npn: 1, process: 1, thread: 1, interface: 1, curves: 1, 'quic-cc-algo': 1, mode: 1, user: 1, group: 1, level: 1 };
const OPT_KW = ['httplog', 'dontlognull', 'forwardfor', 'redispatch', 'httpchk', 'http-server-close', 'http-keep-alive', 'httpclose', 'tcplog', 'tcp-check', 'log-health-checks', 'abortonclose', 'allbackups', 'persist', 'splice-auto', 'http-buffer-request', 'logasap', 'tcpka', 'clitcpka', 'srvtcpka', 'independent-streams', 'redis-check', 'mysql-check', 'pgsql-check', 'ssl-hello-chk', 'smtpchk', 'ldap-check', 'socket-stats', 'http-no-delay', 'nolinger', 'checkcache', 'log-separate-errors', 'originalto', 'prefer-last-server', 'h1-case-adjust-bogus-client'];
const BAL = ['roundrobin', 'static-rr', 'leastconn', 'first', 'source', 'uri', 'url_param', 'random', 'hash'];
const ACL_CRIT = ['path_beg', 'path', 'path_end', 'path_reg', 'path_sub', 'url_beg', 'hdr', 'hdr_beg', 'hdr_end', 'hdr_dom', 'hdr_sub', 'src', 'ssl_fc', 'method', 'req.hdr', 'dst_port', 'base_beg', 'always_true', 'always_false', 'nbsrv', 'path_dir'];
HA.HAP_KW = HAP_KW; HA.SRV_KW = SRV_KW; HA.OPT_KW = OPT_KW;

function tokHap(line) {
  const t = []; let cur = null, i = 0;
  while (i < line.length) {
    const c = line[i];
    if (c === '#' && cur === null) break;
    if (c === ' ' || c === '\t') { if (cur !== null) { t.push(cur); cur = null; } i++; continue; }
    if (c === '"' || c === "'") { const j = line.indexOf(c, i + 1); if (j < 0) return { err: `unmatched quote at position ${i + 1}` }; cur = (cur || '') + line.slice(i + 1, j); i = j + 1; continue; }
    if (c === '\\' && line[i + 1] === ' ') { cur = (cur || '') + ' '; i += 2; continue; }
    cur = (cur || '') + c; i++;
  }
  if (cur !== null) t.push(cur);
  return { t };
}
// condition « if/unless … » : tableau de termes { neg, acl | inline:[crit,args…] }, groupes séparés par « or »/« || »
function parseCond(toks, k) {
  if (!toks[k]) return { cond: null, k };
  const kind = toks[k]; if (kind !== 'if' && kind !== 'unless') return { cond: null, k, bad: toks[k] };
  const groups = [[]]; let i = k + 1;
  while (i < toks.length) {
    let x = toks[i];
    if (x === 'or' || x === '||') { groups.push([]); i++; continue; }
    let neg = false; if (x === '!') { neg = true; x = toks[++i]; } else if (x.startsWith('!') && x.length > 1) { neg = true; x = x.slice(1); }
    if (x === '{') { const j = toks.indexOf('}', i + 1); if (j < 0) return { cond: null, k, err: "missing closing '}' in condition" }; groups[groups.length - 1].push({ neg, inline: toks.slice(i + 1, j) }); i = j + 1; continue; }
    if (x === undefined) break;
    groups[groups.length - 1].push({ neg, acl: x }); i++;
  }
  return { cond: { unless: kind === 'unless', groups }, k: toks.length };
}
HA.parseCond = parseCond;

function emptyProxy(type, name, line, defs) {
  const d = defs || {};
  return { type, name, line, mode: d.mode || 'tcp', binds: [], defBe: null, useBe: [], acls: {}, httpReq: [], httpRes: [], balance: d.balance || 'roundrobin', servers: [], defSrv: HA.clone(d.defSrv || {}), chk: d.chk ? HA.clone(d.chk) : null, cookie: null, opts: HA.clone(d.opts || {}), stats: null, timeouts: HA.clone(d.timeouts || {}), retries: d.retries == null ? 3 : d.retries, maxconn: null, stick: null, chkSend: d.chkSend ? HA.clone(d.chkSend) : null, chkExpect: d.chkExpect ? HA.clone(d.chkExpect) : null, redirects: [] };
}

// files : fonction (chemin) → contenu ou null ; resolve : nom → IP ou null
HA.parseHap = (text, o = {}) => {
  const file = o.file || '/etc/haproxy/haproxy.cfg';
  const exists = o.exists || (() => true), readf = o.read || (() => null), resolve = o.resolve || (n => HA.isIp(n) ? n : null);
  const errs = [], warns = [];
  const at = n => `parsing [${file}:${n}]`;
  const cfg = { global: { stats: [], log: [], opts: {} }, defaults: { mode: 'tcp', opts: {}, timeouts: {}, defSrv: {}, retries: 3 }, px: {}, order: [] };
  let sec = null, cur = null;
  const lines = String(text).split('\n');
  lines.forEach((raw, idx) => {
    const n = idx + 1; const tk = tokHap(raw);
    if (tk.err) { errs.push(`${at(n)} : ${tk.err}.`); return; }
    const t = tk.t; if (!t.length) return;
    const kw = t[0];
    if (kw === 'global') { sec = 'global'; cur = null; return; }
    if (kw === 'defaults') { sec = 'defaults'; cur = null; return; }
    if (kw === 'frontend' || kw === 'backend' || kw === 'listen') {
      sec = kw;
      if (!t[1]) { errs.push(`${at(n)} : '${kw}' expects <name> as argument.`); cur = emptyProxy(kw, '?', n, cfg.defaults); return; }
      const old = cfg.px[t[1]];
      if (old && (old.type === kw || old.type === 'listen' || kw === 'listen')) errs.push(`${at(n)}: ${kw} '${t[1]}' has the same name as ${old.type} '${t[1]}' declared at ${file}:${old.line}.`);
      cur = emptyProxy(kw, t[1], n, cfg.defaults); cfg.px[t[1]] = cur; cfg.order.push(t[1]);
      if (kw === 'frontend' || kw === 'listen') cur.chk = null;
      return;
    }
    if (['userlist', 'peers', 'resolvers', 'mailers', 'program', 'http-errors', 'ring', 'cache'].includes(kw)) { sec = 'other'; cur = null; return; }
    if (!sec) { errs.push(`${at(n)} : unknown keyword '${kw}' out of section.`); return; }
    if (sec === 'other') return;
    if (sec === 'global') {
      if (!HAP_KW.global.includes(kw)) { const s = HA.suggest(kw, HAP_KW.global); errs.push(`${at(n)} : unknown keyword '${kw}' in 'global' section${s ? `; did you mean '${s}' maybe ?` : ''}`); return; }
      if (kw === 'stats' && t[1] === 'socket') {
        const so = { path: t[2], mode: '0600', level: 'user', line: n };
        for (let i = 3; i < t.length; i++) { if (t[i] === 'mode') so.mode = t[++i]; else if (t[i] === 'level') so.level = t[++i]; else if (t[i] === 'expose-fd') i++; }
        if (!['user', 'operator', 'admin'].includes(so.level)) errs.push(`${at(n)} : 'stats socket' 'level' only supports 'user', 'operator', and 'admin'.`);
        cfg.global.stats.push(so);
      } else if (kw === 'log') cfg.global.log.push(t.slice(1).join(' '));
      else if (kw === 'server-state-file') cfg.global.stateFile = t[1];
      else cfg.global.opts[kw] = t.slice(1).join(' ');
      return;
    }
    // defaults ou proxy
    const P = sec === 'defaults' ? null : cur; const D = cfg.defaults;
    const secName = sec === 'defaults' ? 'defaults' : sec;
    if (!HAP_KW.proxy.includes(kw)) { const s = HA.suggest(kw, HAP_KW.proxy); errs.push(`${at(n)} : unknown keyword '${kw}' in '${secName}' section${s ? `; did you mean '${s}' maybe ?` : ''}`); return; }
    const tgt = P || D;
    switch (kw) {
      case 'mode': if (!['http', 'tcp', 'log', 'spop'].includes(t[1])) { errs.push(`${at(n)} : unknown proxy mode '${t[1] || ''}'.`); break; } tgt.mode = t[1]; break;
      case 'option': {
        let name = t[1]; if (!name) { errs.push(`${at(n)} : 'option' expects an option name.`); break; }
        if (!OPT_KW.includes(name)) { const s = HA.suggest(name, OPT_KW); errs.push(`${at(n)} : unknown option '${name}'.${s ? ` Did you mean '${s}' maybe ?` : ''}`); break; }
        tgt.opts[name] = true;
        if (name === 'httpchk') {
          const c = { meth: 'OPTIONS', uri: '/', ver: 'HTTP/1.0', hdrs: {} };
          if (t[2] && !t[3]) c.uri = t[2]; else if (t[2]) { c.meth = t[2]; c.uri = t[3] || '/'; if (t[4]) c.ver = t[4]; }
          tgt.chk = c; tgt.opts.httpchk = true;
        }
        if (name === 'tcp-check') tgt.chk = null;
        break;
      }
      case 'no': if (t[1] === 'option' && t[2]) delete tgt.opts[t[2]]; break;
      case 'timeout': {
        const what = t[1], v = HA.timeVal(t[2]);
        if (!['connect', 'client', 'server', 'http-request', 'http-keep-alive', 'queue', 'check', 'tunnel', 'client-fin', 'server-fin', 'tarpit'].includes(what)) { errs.push(`${at(n)} : 'timeout' supports 'client', 'server', 'connect', 'check', 'queue', 'http-keep-alive', 'http-request', 'tunnel', 'tarpit', 'client-fin' and 'server-fin' (got '${what || ''}')`); break; }
        if (v == null) { errs.push(`${at(n)} : 'timeout ${what}' expects an integer value (in milliseconds) (got '${t[2] || ''}')`); break; }
        tgt.timeouts[what] = v; break;
      }
      case 'retries': tgt.retries = +t[1]; break;
      case 'balance': {
        const b = t[1] || ''; const base = b.replace(/\(.*$/, '');
        if (!BAL.includes(base) && !['hdr', 'rdp-cookie'].includes(base)) { errs.push(`${at(n)} : 'balance' only supports 'roundrobin', 'static-rr', 'leastconn', 'source', 'uri', 'url_param', 'hash', 'hdr(name)' and 'rdp-cookie(name)' options.`); break; }
        tgt.balance = b; break;
      }
      case 'default-server': { const r = parseServerOpts(t, 1, n, at, errs, `default-server`); Object.assign(tgt.defSrv, r); break; }
      case 'http-check': {
        if (t[1] === 'send') { const c = { meth: 'GET', uri: '/', ver: 'HTTP/1.0', hdrs: {} }; for (let i = 2; i < t.length; i++) { if (t[i] === 'meth') c.meth = t[++i]; else if (t[i] === 'uri') c.uri = t[++i]; else if (t[i] === 'ver') c.ver = t[++i]; else if (t[i] === 'hdr') { c.hdrs[HA.lc(t[i + 1])] = t[i + 2]; i += 2; } else { errs.push(`${at(n)} : 'http-check send' : unknown parameter '${t[i]}'. expects 'meth', 'uri', 'ver', 'hdr' and 'body'.`); break; } } tgt.chkSend = c; }
        else if (t[1] === 'expect') { let i = 2, neg = false; if (t[i] === '!') { neg = true; i++; } const type = t[i], val = t[i + 1]; if (!['status', 'rstatus', 'string', 'rstring', 'hdr', 'fhdr'].includes(type) || val == null) { errs.push(`${at(n)} : 'http-check expect' : unknown pattern type '${type || ''}' (expects 'status', 'rstatus', 'string', 'rstring', 'hdr' or 'fhdr').`); break; } tgt.chkExpect = { type, val, neg }; }
        else if (t[1] === 'disable-on-404' || t[1] === 'connect' || t[1] === 'comment' || t[1] === 'set-var' || t[1] === 'unset-var') { /* accepté */ }
        else errs.push(`${at(n)} : 'http-check' only supports 'disable-on-404', 'send-state', 'comment', 'connect', 'send', 'expect', 'set-var' and 'unset-var' (got '${t[1] || ''}').`);
        break;
      }
      case 'log': if (P) P.log = t.slice(1).join(' '); else D.log = t.slice(1).join(' '); break;
      case 'errorfile': case 'errorfiles': case 'description': case 'capture': case 'compression': case 'http-reuse': case 'hash-type': case 'fullconn': case 'filter': case 'unique-id-format': case 'log-format': case 'http-error': case 'dynamic-cookie-key': case 'tcp-request': case 'http-after-response': case 'load-server-state-from-file': case 'enabled': case 'disabled':
        if (P) (P.misc ||= {})[kw] = t.slice(1).join(' '); else (D.misc ||= {})[kw] = t.slice(1).join(' ');
        if (kw === 'load-server-state-from-file') tgt.loadState = t[1];
        break;
      case 'maxconn': tgt.maxconn = +t[1]; break;
      default: {
        if (!P) { errs.push(`${at(n)} : '${kw}' not allowed in 'defaults' section.`); break; }
        proxyKw(P, t, n, at, errs, warns, o);
      }
    }
  });
  if (sec === null && !errs.length) { /* fichier vide */ }
  const D = cfg.defaults;
  // vérifications globales
  const px = Object.values(cfg.px);
  for (const p of px) {
    if (p.type !== 'backend') {
      for (const b of p.binds) {
        if (b.ssl && !b.crt) errs.push(`Proxy '${p.name}': no SSL certificate specified for bind '${b.raw}' at [${file}:${b.line}] (use 'crt').`);
        if (b.crt) {
          const crt = b.crt.startsWith('/') ? b.crt : (cfg.global.opts['crt-base'] || '/etc/haproxy') + '/' + b.crt;
          if (!exists(crt)) errs.push(`${at(b.line)} : 'bind ${b.raw}' in section '${p.type}' : 'crt' : unable to stat SSL certificate from file '${crt}' : No such file or directory.`);
          else { const body = readf(crt) || ''; if (!/BEGIN CERTIFICATE/.test(body)) errs.push(`${at(b.line)} : 'bind ${b.raw}' in section '${p.type}' : 'crt' : unable to load certificate from file '${crt}'.`); else if (!/BEGIN (RSA |EC )?PRIVATE KEY/.test(body)) errs.push(`${at(b.line)} : 'bind ${b.raw}' in section '${p.type}' : 'crt' : unable to load SSL private key from PEM file '${crt}'.`); }
        }
      }
      if (p.defBe && !cfg.px[p.defBe]) errs.push(`Proxy '${p.name}': unable to find required default_backend: '${p.defBe}'.`);
      for (const u of p.useBe) if (!cfg.px[u.be]) errs.push(`Proxy '${p.name}': unable to find required use_backend: '${u.be}'.`);
      if (p.binds.length && p.mode === 'http' && (!p.timeouts.client)) warns.push(`missing timeouts for ${p.type} '${p.name}'.\n   | While not properly invalid, you will certainly encounter various problems\n   | with such a configuration. To fix this, please ensure that all following\n   | timeouts are set to a non-zero value: 'client', 'connect', 'server'.`);
    }
    // ACL utilisées mais non déclarées
    const known = a => !!p.acls[a] || ['TRUE', 'FALSE', 'LOCALHOST', 'HTTP', 'HTTP_1.0', 'HTTP_1.1', 'METH_GET', 'METH_POST', 'HTTP_URL_ABS', 'HTTP_URL_SLASH', 'HTTP_CONTENT', 'REQ_CONTENT', 'WAIT_END', 'METH_CONNECT', 'METH_HEAD', 'METH_OPTIONS', 'METH_PUT', 'METH_DELETE', 'RDP_COOKIE', 'HTTP_2.0'].includes(a);
    const chkCond = (c, line, what) => { if (!c) return; for (const g of c.groups) for (const x of g) { if (x.acl && !known(x.acl)) errs.push(`${at(line)} : error detected while parsing ${what} condition : no such ACL : '${x.acl}'.`); if (x.inline && !ACL_CRIT.includes(x.inline[0])) errs.push(`${at(line)} : error detected while parsing ${what} condition : unknown fetch method '${x.inline[0]}' in ACL expression '${x.inline[0]}'.`); } };
    for (const u of p.useBe) chkCond(u.cond, u.line, 'switching rule');
    for (const r of p.httpReq) chkCond(r.cond, r.line, `an 'http-request ${r.act}'`);
    for (const r of p.httpRes) chkCond(r.cond, r.line, `an 'http-response ${r.act}'`);
    if (p.stats && p.stats.admin) chkCond(p.stats.admin, p.stats.adminLine, "a 'stats admin'");
    if (p.type !== 'frontend') {
      for (const s of p.servers) {
        if (!s.ip) errs.push(`${at(s.line)} : 'server ${s.name}' : could not resolve address '${s.host}'.`);
        if (s.cookie && !p.cookie) { /* ignoré silencieusement par HAProxy */ }
      }
      const names = {}; for (const s of p.servers) { if (names[s.name]) errs.push(`${at(s.line)} : backend '${p.name}' : already found another server named '${s.name}' at line ${names[s.name]}, please use distinct names.`); names[s.name] = s.line; }
      if ((p.chkSend || p.chkExpect) && !p.opts.httpchk) warns.push(`${file}:${p.line} : 'http-check' rules ignored for proxy '${p.name}' because 'option httpchk' is not set.`);
      if (p.opts.forwardfor && p.mode !== 'http') warns.push(`'option forwardfor' ignored for proxy '${p.name}' as it requires HTTP mode.`);
    }
  }
  const listeners = px.filter(p => p.type !== 'backend' && p.binds.length).length;
  return { cfg, errs, warns, listeners, ok: !errs.length };
};

function parseServerOpts(t, k, n, at, errs, what) {
  const r = {};
  for (let i = k; i < t.length; i++) {
    const x = t[i];
    if (!SRV_KW.includes(x)) { const s = HA.suggest(x, SRV_KW); errs.push(`${at(n)} : '${what}' unknown keyword '${x}'.${s ? ` Did you mean '${s}' maybe ?` : ''}`); continue; }
    if (SRV_ARG[x]) { const v = t[++i]; if (v == null) { errs.push(`${at(n)} : '${what}' : '${x}' expects an argument.`); continue; }
      if (['inter', 'fastinter', 'downinter', 'slowstart'].includes(x)) { const tv = HA.timeVal(v); if (tv == null) { errs.push(`${at(n)} : '${what}' : '${x}' : invalid time value '${v}'.`); continue; } r[x] = tv; }
      else if (['fall', 'rise', 'weight', 'maxconn', 'port', 'maxqueue', 'minconn', 'id'].includes(x)) { if (!/^\d+$/.test(v)) { errs.push(`${at(n)} : '${what}' : '${x}' expects an integer argument.`); continue; } r[x] = +v; if (x === 'weight' && +v > 256) errs.push(`${at(n)} : '${what}' : 'weight' : weight of ${v} is out of range (0..256).`); }
      else r[x] = v;
    } else r[x] = true;
  }
  return r;
}

function proxyKw(P, t, n, at, errs, warns, o) {
  const kw = t[0], isFe = P.type !== 'backend', isBe = P.type !== 'frontend';
  const onlyFe = () => { if (!isFe) { warns.push(`${at(n)} : '${kw}' ignored because backend '${P.name}' has no frontend capability.`); return false; } return true; };
  const onlyBe = () => { if (!isBe) { warns.push(`${at(n)} : '${kw}' ignored because frontend '${P.name}' has no backend capability.`); return false; } return true; };
  switch (kw) {
    case 'bind': {
      if (!onlyFe()) return;
      const a = t[1]; if (!a) { errs.push(`${at(n)} : 'bind' expects {<path>|[addr1]:port1[-end1]}{,[addr]:port[-end]}... as arguments.`); return; }
      const m = a.match(/^(.*):(\d+)$/); if (!m) { errs.push(`${at(n)} : 'bind ${a}' : missing port number: '${a}'`); return; }
      const b = { addr: m[1] === '' || m[1] === '*' ? '*' : m[1], port: +m[2], raw: a, line: n };
      if (b.addr !== '*' && b.addr !== '::' && !HA.isIp(b.addr)) { errs.push(`${at(n)} : 'bind' : invalid address: '${a}' in '${a}'`); return; }
      for (let i = 2; i < t.length; i++) {
        const x = t[i];
        if (!BIND_KW.includes(x)) { const s = HA.suggest(x, BIND_KW); errs.push(`${at(n)} : 'bind ${a}' unknown keyword '${x}'.${s ? ` Did you mean '${s}' maybe ?` : ''}`); continue; }
        if (BIND_ARG[x]) { b[x] = t[++i]; if (b[x] == null) errs.push(`${at(n)} : 'bind ${a}' : missing argument for '${x}'.`); } else b[x === 'accept-proxy' ? 'acceptProxy' : x] = true;
      }
      P.binds.push(b); return;
    }
    case 'default_backend': if (!onlyFe()) return; P.defBe = t[1]; return;
    case 'use_backend': {
      if (!onlyFe()) return;
      const r = parseCond(t, 2); if (r.err) { errs.push(`${at(n)} : ${r.err}`); return; }
      if (r.bad) { errs.push(`${at(n)} : 'use_backend' : expects 'if' or 'unless' followed by a condition but found '${r.bad}'.`); return; }
      P.useBe.push({ be: t[1], cond: r.cond, line: n }); return;
    }
    case 'acl': {
      const name = t[1], crit = t[2];
      if (!name || !crit) { errs.push(`${at(n)} : 'acl' expects a name and a criterion.`); return; }
      const base = crit.replace(/\(.*\)$/, '');
      if (!ACL_CRIT.includes(base) && !ACL_CRIT.includes(crit)) { errs.push(`${at(n)} : error detected while parsing ACL '${name}' : unknown fetch method '${base}' in ACL expression '${crit}'.`); return; }
      let i = 3; const flags = []; while (t[i] && /^-[im]$/.test(t[i])) { flags.push(t[i]); if (t[i] === '-m') i++; i++; }
      (P.acls[name] ||= []).push({ crit, args: t.slice(i), i: flags.includes('-i') }); return;
    }
    case 'http-request': case 'http-response': {
      const act = t[1]; const list = kw === 'http-request' ? P.httpReq : P.httpRes;
      const ACTS = kw === 'http-request' ? ['redirect', 'set-header', 'add-header', 'del-header', 'deny', 'allow', 'return', 'set-path', 'replace-header', 'auth', 'tarpit', 'set-var', 'capture', 'track-sc0', 'track-sc1', 'set-log-level', 'normalize-uri', 'set-src', 'set-uri', 'lua', 'use-service'] : ['set-header', 'add-header', 'del-header', 'replace-header', 'deny', 'allow', 'set-status', 'return', 'set-var', 'capture'];
      if (!ACTS.includes(act)) { const s = HA.suggest(act || '', ACTS); errs.push(`${at(n)} : '${kw}' expects ${ACTS.slice(0, 8).map(x => `'${x}'`).join(', ')}, ... but got '${act || ''}'${s ? `; did you mean '${s}' maybe ?` : ''}.`); return; }
      const ci = t.findIndex((x, j) => j > 1 && (x === 'if' || x === 'unless'));
      const args = ci < 0 ? t.slice(2) : t.slice(2, ci);
      const r = ci < 0 ? { cond: null } : parseCond(t, ci); if (r.err) { errs.push(`${at(n)} : ${r.err}`); return; }
      const rule = { act, args, cond: r.cond, line: n };
      if (act === 'redirect') {
        const R = { type: args[0], val: args[1], code: 302 };
        for (let i = 2; i < args.length; i++) if (args[i] === 'code') R.code = +args[++i];
        if (!['scheme', 'location', 'prefix'].includes(R.type) || !R.val) { errs.push(`${at(n)} : error detected in ${P.type} '${P.name}' while parsing 'http-request redirect' rule : expects 'location', 'prefix', or 'scheme', followed by a value.`); return; }
        if (![301, 302, 303, 307, 308].includes(R.code)) { errs.push(`${at(n)} : error detected in ${P.type} '${P.name}' while parsing 'http-request redirect' rule : invalid return code '${R.code}', expects 301, 302, 303, 307 or 308.`); return; }
        rule.redir = R;
      }
      if ((act === 'set-header' || act === 'add-header') && args.length < 2) { errs.push(`${at(n)} : error detected in ${P.type} '${P.name}' while parsing '${kw} ${act}' rule : expects exactly 2 arguments.`); return; }
      list.push(rule); return;
    }
    case 'redirect': {
      if (!onlyFe()) return;
      const ci = t.findIndex((x, j) => j > 1 && (x === 'if' || x === 'unless'));
      const args = ci < 0 ? t.slice(1) : t.slice(1, ci); const r = ci < 0 ? { cond: null } : parseCond(t, ci);
      const R = { type: args[0], val: args[1], code: 302 }; for (let i = 2; i < args.length; i++) if (args[i] === 'code') R.code = +args[++i];
      P.httpReq.push({ act: 'redirect', args, cond: r.cond, line: n, redir: R }); return;
    }
    case 'server': {
      if (!onlyBe()) return;
      const name = t[1], a = t[2];
      if (!name || !a) { errs.push(`${at(n)} : 'server' expects <name> and <addr>[:<port>] as arguments.`); return; }
      const m = a.match(/^([^:]+)(?::(\d+))?$/); const host = m ? m[1] : a; const ip = o.resolve ? o.resolve(host) : (HA.isIp(host) ? host : null);
      const opts = parseServerOpts(t, 3, n, at, errs, `server ${name}`);
      P.servers.push(Object.assign({}, P.defSrv, opts, { name, host, ip, port: m && m[2] ? +m[2] : null, line: n }));
      return;
    }
    case 'cookie': {
      if (!onlyBe()) return;
      const c = { name: t[1], mode: 'insert', indirect: false, nocache: false, httponly: false, secure: false };
      for (let i = 2; i < t.length; i++) { const x = t[i]; if (['insert', 'rewrite', 'prefix'].includes(x)) c.mode = x; else if (['indirect', 'nocache', 'httponly', 'secure', 'postonly', 'preserve', 'dynamic'].includes(x)) c[x] = true; else if (['domain', 'maxidle', 'maxlife', 'attr'].includes(x)) i++; else { errs.push(`${at(n)} : 'cookie' supports 'rewrite', 'insert', 'prefix', 'indirect', 'nocache', 'postonly', 'domain', 'maxidle', 'dynamic', 'maxlife' and 'attr' options.`); return; } }
      if (!c.name) { errs.push(`${at(n)} : 'cookie' expects <cookie_name> as argument.`); return; }
      P.cookie = c; return;
    }
    case 'stats': {
      P.stats ||= { enable: false, uri: '/haproxy?stats', refresh: 0, admin: null, realm: null };
      const w = t[1];
      if (w === 'enable') P.stats.enable = true;
      else if (w === 'uri') { P.stats.uri = t[2]; P.stats.enable = true; }
      else if (w === 'refresh') { P.stats.refresh = HA.timeVal(t[2]) || 0; P.stats.enable = true; }
      else if (w === 'admin') { const r = parseCond(t, 2); if (!r.cond) { errs.push(`${at(n)} : 'stats admin' requires either 'if <cond>' or 'unless <cond>' followed by a condition.`); return; } P.stats.admin = r.cond; P.stats.adminLine = n; }
      else if (w === 'auth') { P.stats.auth = t[2]; P.stats.enable = true; }
      else if (w === 'realm') P.stats.realm = t.slice(2).join(' ');
      else if (['hide-version', 'show-legends', 'show-node', 'show-desc', 'scope', 'http-request', 'show-modules'].includes(w)) P.stats[w] = true;
      else errs.push(`${at(n)} : 'stats' expects 'admin', 'auth', 'enable', 'hide-version', 'http-request', 'realm', 'refresh', 'scope', 'show-desc', 'show-legends', 'show-modules', 'show-node' or 'uri' (got '${w || ''}').`);
      return;
    }
    case 'stick-table': P.stick = Object.assign(P.stick || {}, { table: t.slice(1).join(' ') }); return;
    case 'stick': P.stick = Object.assign(P.stick || {}, { on: t.slice(1).join(' ') }); return;
    case 'monitor-uri': P.monitor = t[1]; return;
    case 'tcp-check': return;
    default: return;
  }
}

/* ====================================================================== évaluation des ACL sur une requête */
// rq : { path, host, src, ssl, method, port, hdrs }
function critMatch(cr, rq, P, cfg) {
  const crit = cr.crit, args = cr.args, ci = cr.i;
  const cmp = (a, b) => ci ? HA.lc(a) === HA.lc(b) : a === b;
  const hdrName = (crit.match(/\(([^)]+)\)/) || [])[1];
  const hv = hdrName ? (HA.lc(hdrName) === 'host' ? rq.host : (rq.hdrs || {})[HA.lc(hdrName)] || '') : '';
  switch (crit.replace(/\(.*\)$/, '')) {
    case 'path_beg': case 'url_beg': case 'base_beg': return args.some(a => ci ? HA.lc(rq.path).startsWith(HA.lc(a)) : rq.path.startsWith(a));
    case 'path': return args.some(a => cmp(rq.path, a));
    case 'path_end': return args.some(a => rq.path.endsWith(a));
    case 'path_sub': return args.some(a => rq.path.includes(a));
    case 'path_dir': return args.some(a => rq.path.split('/').includes(a.replace(/\//g, '')));
    case 'path_reg': return args.some(a => { try { return new RegExp(a, ci ? 'i' : '').test(rq.path); } catch (e) { return false; } });
    case 'hdr': case 'req.hdr': return args.some(a => cmp(hv, a));
    case 'hdr_beg': return args.some(a => HA.lc(hv).startsWith(HA.lc(a)));
    case 'hdr_end': return args.some(a => HA.lc(hv).endsWith(HA.lc(a)));
    case 'hdr_dom': return args.some(a => HA.lc(hv) === HA.lc(a) || HA.lc(hv).endsWith('.' + HA.lc(a)));
    case 'hdr_sub': return args.some(a => HA.lc(hv).includes(HA.lc(a)));
    case 'src': return args.some(a => a.includes('/') ? HA.inCidr(rq.src, a) : rq.src === a);
    case 'ssl_fc': return !!rq.ssl;
    case 'method': return args.some(a => cmp(rq.method || 'GET', a));
    case 'dst_port': return args.some(a => +a === rq.port);
    case 'always_true': return true;
    case 'always_false': return false;
    case 'nbsrv': { const be = hdrName; const n = cfg && cfg.__nbsrv ? cfg.__nbsrv(be) : 1; return args.some(a => /^lt\s*\d+$/.test(a) ? n < +a.replace(/\D/g, '') : n === +a); }
    default: return false;
  }
}
const PREDEF = { TRUE: () => true, FALSE: () => false, LOCALHOST: rq => HA.inCidr(rq.src, '127.0.0.1/8'), METH_GET: rq => ['GET', 'HEAD'].includes(rq.method || 'GET'), METH_POST: rq => rq.method === 'POST', METH_HEAD: rq => rq.method === 'HEAD', HTTP: () => true, 'HTTP_1.1': () => true };
HA.evalCond = (cond, rq, P, cfg) => {
  if (!cond) return true;
  const term = x => { let v; if (x.inline) v = critMatch({ crit: x.inline[0], args: x.inline.slice(1).filter(a => !/^-[im]$/.test(a)), i: x.inline.includes('-i') }, rq, P, cfg); else if (P.acls[x.acl]) v = P.acls[x.acl].some(cr => critMatch(cr, rq, P, cfg)); else v = PREDEF[x.acl] ? PREDEF[x.acl](rq) : false; return x.neg ? !v : v; };
  const r = cond.groups.some(g => g.every(term));
  return cond.unless ? !r : r;
};

/* ====================================================================== analyse de keepalived.conf */
const KA_TOP = ['global_defs', 'vrrp_script', 'vrrp_instance', 'vrrp_sync_group', 'virtual_server', 'include', 'vrrp_track_process', 'track_file', 'static_ipaddress', 'static_routes'];
const KA_GLOBAL = ['router_id', 'enable_script_security', 'script_user', 'notification_email', 'notification_email_from', 'smtp_server', 'smtp_connect_timeout', 'vrrp_skip_check_adv_addr', 'vrrp_strict', 'vrrp_garp_interval', 'vrrp_gna_interval', 'vrrp_garp_master_refresh', 'vrrp_garp_master_delay', 'vrrp_version', 'max_auto_priority', 'vrrp_startup_delay', 'enable_traps', 'lvs_id'];
const KA_SCRIPT = ['script', 'interval', 'timeout', 'weight', 'fall', 'rise', 'user', 'init_fail'];
const KA_INST = ['state', 'interface', 'virtual_router_id', 'priority', 'advert_int', 'nopreempt', 'preempt_delay', 'unicast_src_ip', 'unicast_peer', 'virtual_ipaddress', 'virtual_ipaddress_excluded', 'track_script', 'track_interface', 'authentication', 'notify_master', 'notify_backup', 'notify_fault', 'notify_stop', 'notify', 'garp_master_delay', 'garp_master_refresh', 'use_vmac', 'version', 'smtp_alert', 'dont_track_primary', 'mcast_src_ip', 'virtual_routes', 'track_process', 'debug', 'skip_check_adv_addr', 'strict_mode'];
HA.KA_INST = KA_INST; HA.KA_SCRIPT = KA_SCRIPT;
HA.parseKa = (text, o = {}) => {
  const file = o.file || '/etc/keepalived/keepalived.conf';
  const errs = [], warns = [];
  const cfg = { global: {}, scripts: {}, inst: {} };
  // découpage en jetons avec { } et chaînes
  const toks = []; String(text).split('\n').forEach((raw, idx) => {
    const line = raw.replace(/(^|\s)[!#].*$/, ''); let i = 0, cur = null;
    while (i < line.length) { const c = line[i]; if (c === ' ' || c === '\t') { if (cur !== null) { toks.push({ w: cur, n: idx + 1 }); cur = null; } i++; continue; } if (c === '"') { const j = line.indexOf('"', i + 1); const s = j < 0 ? line.slice(i + 1) : line.slice(i + 1, j); toks.push({ w: s, n: idx + 1, q: true }); i = j < 0 ? line.length : j + 1; continue; } if (c === '{' || c === '}') { if (cur !== null) { toks.push({ w: cur, n: idx + 1 }); cur = null; } toks.push({ w: c, n: idx + 1, br: true }); i++; continue; } cur = (cur || '') + c; i++; }
    if (cur !== null) toks.push({ w: cur, n: idx + 1 }); toks.push({ nl: true, n: idx + 1 });
  });
  let p = 0;
  const err = (n, m) => errs.push(`(${file}: Line ${n}) ${m}`);
  const lineToks = () => { const r = []; while (p < toks.length && !toks[p].nl && !(toks[p].br && toks[p].w === '}')) { if (toks[p].br && toks[p].w === '{') break; r.push(toks[p]); p++; } return r; };
  const skipNl = () => { while (p < toks.length && toks[p].nl) p++; };
  const block = (onKw) => { // attend « { », lit jusqu'à « } »
    skipNl(); if (!toks[p] || toks[p].w !== '{') { err(toks[p] ? toks[p].n : 0, 'Missing \'{\' at beginning of configuration block'); return; } p++;
    for (;;) { skipNl(); const t = toks[p]; if (!t) { errs.push(`(${file}) Missing '}' at end of configuration block`); return; } if (t.br && t.w === '}') { p++; return; } if (t.br && t.w === '{') { p++; continue; } p++; const args = lineToks(); onKw(t, args); }
  };
  const list = () => { const out = []; block((t, args) => { out.push([t.w, ...args.map(a => a.w)].join(' ')); }); return out; };
  for (;;) {
    skipNl(); const t = toks[p]; if (!t) break; p++;
    if (t.br) { if (t.w === '}') err(t.n, 'Configuration error: unexpected \'}\' - possibly missing \'{\''); continue; }
    const args = lineToks();
    if (!KA_TOP.includes(t.w)) { err(t.n, `Unknown keyword '${t.w}'`); if (toks[p] && toks[p].w === '{') { let d = 0; do { if (toks[p].w === '{') d++; if (toks[p].w === '}') d--; p++; } while (p < toks.length && d > 0); } continue; }
    if (t.w === 'global_defs') { block((k, a) => { if (!KA_GLOBAL.includes(k.w)) { if (k.w === 'notification_email' && toks[p] && toks[p].w === '{') list(); else err(k.n, `Unknown keyword '${k.w}'`); return; } cfg.global[k.w] = a.length ? a.map(x => x.w).join(' ') : true; if (k.w === 'notification_email' && toks[p] && toks[p].w === '{') list(); }); continue; }
    if (t.w === 'vrrp_script') {
      const name = args[0] && args[0].w; const sc = { name, script: null, interval: 1, timeout: null, weight: 0, fall: 1, rise: 1, line: t.n };
      block((k, a) => { if (!KA_SCRIPT.includes(k.w)) { err(k.n, `Unknown keyword '${k.w}'`); return; } const v = a.map(x => x.w).join(' '); if (k.w === 'script') sc.script = v; else if (k.w === 'user') sc.user = v; else if (k.w === 'init_fail') sc.initFail = true; else { if (!/^-?\d+$/.test(v)) { err(k.n, `vrrp_script ${name} ${k.w} '${v}' invalid - must be an integer`); return; } sc[k.w] = +v; if (k.w === 'weight' && Math.abs(+v) > 254) err(k.n, `vrrp_script ${name} weight ${v} must be in [-253, 253]`); } });
      if (!name) err(t.n, 'vrrp_script requires a name'); else { if (!sc.script) err(t.n, `vrrp_script ${name} - no script specified`); cfg.scripts[name] = sc; }
      continue;
    }
    if (t.w === 'vrrp_instance') {
      const name = args[0] && args[0].w; const I = { name, state: 'BACKUP', iface: null, vrid: null, prio: 100, advert: 1, nopreempt: false, preemptDelay: 0, unicastSrc: null, peers: [], vips: [], track: [], trackIf: [], notify: {}, line: t.n, auth: null, version: null };
      block((k, a) => {
        if (!KA_INST.includes(k.w)) { const s = HA.suggest(k.w, KA_INST); err(k.n, `Unknown keyword '${k.w}'${s ? ` - did you mean '${s}'?` : ''}`); if (toks[p] && toks[p].w === '{') list(); return; }
        const v = a.map(x => x.w);
        switch (k.w) {
          case 'state': if (!['MASTER', 'BACKUP'].includes(v[0])) err(k.n, `(${name}) unknown state '${v[0]}', defaulting to BACKUP`); else I.state = v[0]; break;
          case 'interface': I.iface = v[0]; break;
          case 'virtual_router_id': if (!/^\d+$/.test(v[0] || '') || +v[0] < 1 || +v[0] > 255) err(k.n, `(${name}) VRID '${v[0]}' not valid - must be between 1 & 255`); else I.vrid = +v[0]; break;
          case 'priority': if (!/^\d+$/.test(v[0] || '') || +v[0] < 1 || +v[0] > 255) err(k.n, `(${name}) Priority not valid! must be between 1 & 255. Reconfigure !`); else I.prio = +v[0]; break;
          case 'advert_int': if (!/^\d+(\.\d+)?$/.test(v[0] || '')) err(k.n, `(${name}) Advert interval (${v[0]}) not valid! Must be between 0.01 and 255`); else I.advert = +v[0]; break;
          case 'nopreempt': I.nopreempt = true; break;
          case 'preempt_delay': I.preemptDelay = +v[0] || 0; break;
          case 'unicast_src_ip': I.unicastSrc = v[0]; break;
          case 'unicast_peer': I.peers = list().map(x => x.split(' ')[0]); break;
          case 'virtual_ipaddress': I.vips = list().map(x => x.split(' ')[0]); break;
          case 'virtual_ipaddress_excluded': list(); break;
          case 'track_script': I.track = list().map(x => { const q = x.split(' '); return { name: q[0], weight: q[1] === 'weight' ? +q[2] : null }; }); break;
          case 'track_interface': I.trackIf = list().map(x => x.split(' ')[0]); break;
          case 'track_process': case 'virtual_routes': list(); break;
          case 'authentication': I.auth = list().join('; '); break;
          case 'version': I.version = +v[0]; break;
          default: if (/^notify/.test(k.w)) I.notify[k.w] = v.join(' ');
        }
      });
      if (!name) err(t.n, 'vrrp_instance requires a name');
      else {
        if (!I.vrid) errs.push(`(${name}) the virtual router id must be set`);
        if (!I.iface) errs.push(`(${name}) No interface specified - using ens18`), I.iface = I.iface || 'ens18';
        if (I.nopreempt && I.state === 'MASTER') warns.push(`(${name}) Warning - nopreempt will not work with initial state MASTER - clearing`), I.nopreempt = false;
        if (I.auth) warns.push(`(${name}) Warning - authentication is deprecated (RFC 3768 removed it) and unsupported with VRRPv3`);
        for (const tr of I.track) if (!cfg.scripts[tr.name]) warns.push(`(${name}) track script ${tr.name} not found, ignoring...`);
        cfg.inst[name] = I;
      }
      continue;
    }
    if (toks[p] && toks[p].w === '{') list();
  }
  const ver = +(cfg.global.vrrp_version || 2);
  for (const I of Object.values(cfg.inst)) I.version = I.version || ver;
  return { cfg, errs, warns, ok: !errs.length };
};

/* ====================================================================== nftables : règles de la chaîne input */
// Une règle est une chaîne nft ; on en extrait les conditions utiles (adresse source/destination, protocole, port)
HA.parseRule = r => {
  const s = ' ' + r.replace(/\s+/g, ' ').trim() + ' ';
  const set = v => v ? v.replace(/^\{|\}$/g, '').split(',').map(x => x.trim()).filter(Boolean) : null;
  const m = (re) => { const x = s.match(re); return x ? x[1] : null; };
  return {
    verdict: /\saccept\s*$/.test(s) ? 'accept' : /\s(drop|reject)\s*$/.test(s) ? 'drop' : null,
    saddr: set(m(/ ip saddr (\{[^}]*\}|\S+)/)), daddr: set(m(/ ip daddr (\{[^}]*\}|\S+)/)),
    proto: set(m(/ (?:ip protocol|meta l4proto) (\{[^}]*\}|\S+)/)),
    tcp: / tcp /.test(s) || / udp /.test(s), ct: m(/ ct state (\S+)/), iif: m(/ iifname "?([^"\s]+)"?/), icmp: / icmp /.test(s),
  };
};
// le paquet VRRP (protocole 112) venu de src vers dst est-il accepté par la chaîne ?
HA.nftAccepts = (rules, policy, pkt) => {
  for (const r of rules) {
    const R = HA.parseRule(r); if (!R.verdict) continue;
    if (R.tcp || R.icmp) continue;
    if (R.ct && !R.ct.split(',').includes('new')) continue;
    if (R.iif && R.iif !== 'ens18') continue;
    if (R.saddr && !R.saddr.some(a => a.includes('/') ? HA.inCidr(pkt.src, a) : a === pkt.src)) continue;
    if (R.daddr && !R.daddr.some(a => a.includes('/') ? HA.inCidr(pkt.dst, a) : a === pkt.dst)) continue;
    if (R.proto && !R.proto.some(p => ['vrrp', '112'].includes(p))) continue;
    return R.verdict === 'accept';
  }
  return policy !== 'drop';
};
HA.parseNftFile = text => {
  const errs = []; const lines = String(text).split('\n'); let inTable = false, chain = null; const chains = {};
  lines.forEach((raw, i) => {
    const l = raw.replace(/#.*$/, '').trim(); if (!l) return;
    if (/^flush ruleset$/.test(l) || /^#!/.test(raw)) return;
    if (/^table inet filter \{$/.test(l)) { inTable = true; return; }
    if (/^chain (\w+) \{$/.test(l)) { chain = l.match(/^chain (\w+)/)[1]; chains[chain] = { rules: [], policy: 'accept', hook: null }; return; }
    if (l === '}') { if (chain) chain = null; else inTable = false; return; }
    if (!chain) { errs.push(`${i + 1}:1-${l.length}: Error: syntax error, unexpected ${l.split(' ')[0]}`); return; }
    const hk = l.match(/^type filter hook (\w+) priority (\S+?); policy (accept|drop);$/);
    if (hk) { chains[chain].hook = hk[1]; chains[chain].policy = hk[3]; return; }
    const v = HA.nftRuleErr(l); if (v) { errs.push(`/etc/nftables.conf:${i + 1}:${v.col}-${v.col + v.len - 1}: Error: ${v.msg}\n${raw}\n${' '.repeat(raw.length - raw.trimStart().length + v.col - 1)}${'^'.repeat(v.len)}`); return; }
    chains[chain].rules.push(l);
  });
  if (inTable || chain) errs.push(`/etc/nftables.conf:${lines.length}:1: Error: syntax error, unexpected end of file`);
  return { chains, errs, ok: !errs.length };
};
// validation d'une règle : renvoie null si elle est acceptable
HA.nftRuleErr = l => {
  const w = l.split(/\s+/);
  const known = ['ip', 'saddr', 'daddr', 'protocol', 'meta', 'l4proto', 'tcp', 'udp', 'dport', 'sport', 'ct', 'state', 'accept', 'drop', 'reject', 'counter', 'iifname', 'oifname', 'icmp', 'type', 'log', 'prefix', 'comment', 'limit', 'rate', 'jump', 'return', 'ip6', 'icmpv6', 'iif', 'oif', 'nexthdr'];
  for (let i = 0; i < w.length; i++) {
    const x = w[i];
    const parts = x.replace(/[{}]/g, '').split(',').filter(Boolean);
    if (parts.length && parts.every(y => known.includes(y) || /^[\d./]+$/.test(y) || /^(vrrp|tcp|udp|icmp|established|related|new|invalid|untracked|echo-request|echo-reply|destination-unreachable|time-exceeded)$/.test(y))) continue;
    if (known.includes(x) || /^[\d./,{}]+$/.test(x) || /^\{|\}$|,$/.test(x) || /^"/.test(x) || /^(vrrp|tcp|udp|icmp|established|related|new|invalid|echo-request|destination-unreachable|time-exceeded|\d+)$/.test(x.replace(/[{},]/g, '')) || /^\d+\/(second|minute)$/.test(x)) continue;
    if (i > 0 && ['comment', 'prefix'].includes(w[i - 1])) continue;
    const col = l.indexOf(x) + 1;
    if (w[i - 1] === 'protocol' || w[i - 1] === 'l4proto') return { col, len: x.length, msg: `Could not parse ${w[i - 1] === 'protocol' ? 'Internet protocol' : 'Layer 4 protocol'}\n(ip protocol accepte « vrrp » ou « 112 »)` };
    return { col, len: x.length, msg: 'syntax error, unexpected string' };
  }
  if (!/(accept|drop|reject|return|jump \S+)$/.test(l) && !/counter$/.test(l)) return null;
  return null;
};

/* ====================================================================== construction de l'état d'une mission */
function mkHost(L, hn) {
  const front = L.n <= 5 ? HA.HOSTS.lb01.ip : HA.VIP;
  const H = HA.HOSTS[hn];
  const h = { name: hn, ip: H.ip, role: H.role, up: true, files: {}, svc: {}, log: [], sysctl: { 'net.ipv4.ip_nonlocal_bind': 0, 'net.ipv4.ip_forward': 0 }, sysctlFile: {}, boot: -86400 * 12 - HA.hash(hn) % 40000 };
  const f = (p, body, mode = '644', owner = 'root', group = owner) => { h.files[p] = { body, mode, owner, group }; };
  f('/etc/hostname', hn + '\n');
  f('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${hn}.aurora.local\t${hn}\n\n# Billetterie (VLAN 20, DMZ applicative)\n${Object.entries(HA.HOSTS).map(([n, x]) => `${x.ip}\t${n}.aurora.local\t${n}`).join('\n')}\n${front}\t${HA.NAME}\n${HA.PAYVIP}\tpay.aurora.local\n`);
  f('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nDEBIAN_VERSION_FULL=13.2\nID=debian\nHOME_URL="https://www.debian.org/"\n');
  f('/etc/resolv.conf', 'search aurora.local\nnameserver 10.10.20.53\nnameserver 10.10.20.54\n');
  f('/etc/sysctl.conf', '#\n# /etc/sysctl.conf - Configuration file for setting system variables\n# See /etc/sysctl.d/ for additional system variables.\n# See sysctl.conf (5) for information.\n#\n');
  f('/root/.bash_history', '', '600');
  const svc = (u, active = true, enabled = true) => { h.svc[u] = { active: active ? 'active' : 'inactive', enabled, since: -3600 * 30 - HA.hash(hn + u) % 7200, pid: active ? 700 + HA.hash(hn + u) % 900 : null, result: 'success' }; };
  svc('ssh'); svc('cron'); svc('systemd-journald');
  if (H.role === 'lb') {
    f('/etc/haproxy/haproxy.cfg', HA.DEB_HAP);
    for (const c of [400, 403, 408, 500, 502, 503, 504]) f(`/etc/haproxy/errors/${c}.http`, `HTTP/1.0 ${c} ${HTTP_TXT[c]}\r\nCache-Control: no-cache\r\nConnection: close\r\nContent-Type: text/html\r\n\r\n<html><body><h1>${c} ${HTTP_TXT[c]}</h1>\n${ERR_BODY[c]}\n</body></html>\n`);
    f('/etc/default/haproxy', '# Defaults file for HAProxy\n#\n# This is sourced by both, the initscript and the systemd unit file, so do not\n# treat it as a shell script fragment.\n\n# Change the config file location if needed\n#CONFIG="/etc/haproxy/haproxy.cfg"\n\n# Add extra flags here, see haproxy(1) for a few options\n#EXTRAOPTS="-de -m 16"\n');
    f('/etc/nftables.conf', HA.NFT_LB(true, HA.HOSTS[hn === 'lb01' ? 'lb02' : 'lb01'].ip), '755');
    svc('haproxy', false, true); svc('keepalived', false, true); svc('nftables', true, true);
    h.svc.nftables.oneshot = true;
    h.hap = null; h.ka = null;
    { const rr = HA.parseNftFile(h.files['/etc/nftables.conf'].body).chains.input.rules; h.nft = { policy: 'drop', rules: rr, hs: rr.map((_, i) => i + 4) }; }
  }
  if (H.role === 'web') {
    f('/etc/nginx/sites-available/billetterie', HA.NGINX_SITE(hn)); f('/etc/nginx/sites-enabled/billetterie', HA.NGINX_SITE(hn));
    f('/etc/nginx/nginx.conf', 'user www-data;\nworker_processes auto;\npid /run/nginx.pid;\nerror_log /var/log/nginx/error.log;\ninclude /etc/nginx/modules-enabled/*.conf;\n\nevents {\n\tworker_connections 768;\n}\n\nhttp {\n\tsendfile on;\n\ttcp_nopush on;\n\ttypes_hash_max_size 2048;\n\tinclude /etc/nginx/mime.types;\n\tdefault_type application/octet-stream;\n\tssl_protocols TLSv1.2 TLSv1.3;\n\tssl_prefer_server_ciphers off;\n\taccess_log /var/log/nginx/access.log;\n\tgzip on;\n\tinclude /etc/nginx/conf.d/*.conf;\n\tinclude /etc/nginx/sites-enabled/*;\n}\n');
    f('/etc/billetterie/app.env', 'DATABASE_URL=postgresql://bil_app@10.20.10.21:5432/billetterie?sslmode=require\nSESSION_BACKEND=local\nWORKERS=8\n', '640', 'root', 'billetterie');
    f('/etc/systemd/system/billetterie.service', '[Unit]\nDescription=Billetterie Aurora (gunicorn)\nAfter=network-online.target\n\n[Service]\nUser=billetterie\nEnvironmentFile=/etc/billetterie/app.env\nExecStart=/opt/billetterie/venv/bin/gunicorn -w 8 -b 127.0.0.1:8000 billetterie.wsgi\nRestart=on-failure\n\n[Install]\nWantedBy=multi-user.target\n');
    svc('nginx'); svc('billetterie');
    h.ngx = { realip: null }; h.hits = [];
  }
  if (H.role === 'pay') {
    f('/etc/aurora-psp/gw.env', 'PSP_ENDPOINT=https://api.psp-partenaire.example/v3\nPSP_MERCHANT_ID=AURORA-SPORT-0142\nLISTEN=0.0.0.0:8443\nTLS_CERT=/etc/aurora-psp/gw.pem\n', '640', 'root', 'psp');
    f('/etc/systemd/system/aurora-psp-gw.service', '[Unit]\nDescription=Passerelle de paiement Aurora (PSP)\nAfter=network-online.target\n\n[Service]\nUser=psp\nEnvironmentFile=/etc/aurora-psp/gw.env\nExecStart=/opt/aurora-psp/bin/psp-gw --config /etc/aurora-psp/gw.env\n\n[Install]\nWantedBy=multi-user.target\n');
    f('/etc/corosync/corosync.conf', `totem {\n    version: 2\n    cluster_name: cl-pay\n    transport: knet\n    crypto_cipher: aes256\n    crypto_hash: sha256\n}\n\nnodelist {\n    node {\n        ring0_addr: pay01\n        name: pay01\n        nodeid: 1\n    }\n\n    node {\n        ring0_addr: pay02\n        name: pay02\n        nodeid: 2\n    }\n\n    node {\n        ring0_addr: pay03\n        name: pay03\n        nodeid: 3\n    }\n}\n\nquorum {\n    provider: corosync_votequorum\n}\n\nlogging {\n    to_logfile: yes\n    logfile: /var/log/corosync/corosync.log\n    to_syslog: yes\n    timestamp: on\n}\n`);
    f('/usr/local/sbin/pve-fence-pass', '#!/bin/sh\n# Mot de passe du compte fence@pve, lu dans le coffre local (simulé)\ncat /etc/cluster/fence-pve.secret\n', '700');
    svc('corosync'); svc('pacemaker'); svc('pcsd'); svc('aurora-psp-gw', false, false);
  }
  return h;
}
const HTTP_TXT = { 200: 'OK', 301: 'Moved Permanently', 302: 'Found', 400: 'Bad request', 403: 'Forbidden', 404: 'Not Found', 408: 'Request Time-out', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Time-out' };
const ERR_BODY = { 400: 'Your browser sent an invalid request.', 403: 'Request forbidden by administrative rules.', 408: 'Your browser didn\'t send a complete request in time.', 500: 'An internal server error occurred.', 502: 'The server returned an invalid or incomplete response.', 503: 'No server is available to handle this request.', 504: 'The server didn\'t respond in time.' };
HA.HTTP_TXT = HTTP_TXT; HA.ERR_BODY = ERR_BODY;

HA.base = n => {
  const L = { n, t: 0, t0: HA.START[n] || HA.START[1], H: {}, ev: [], seen: {}, R: {}, ui: {}, pid: 2400 + n * 37, rr: {}, traffic: { rate: 40, err: 0, errLog: [] }, arp: null, pc: null, seq: 0 };
  const hosts = n === 7 ? HA.PAYS : n <= 5 ? ['lb01', 'web01', 'web02', 'web03'] : ['lb01', 'lb02', 'web01', 'web02', 'web03'];
  for (const hn of hosts) L.H[hn] = mkHost(L, hn);
  const W = (hn, p, body, mode) => { if (L.H[hn]) L.H[hn].files[p] = Object.assign({ mode: '644', owner: 'root', group: 'root' }, L.H[hn].files[p] || {}, { body }, mode ? { mode } : {}); };
  const lvl = Math.min(n - 1, 5);
  if (n === 7) { HA.pcInit(L); return L; }
  // web03 n'existe qu'à partir de la mission 5 (il arrive « neuf ») ; avant, il est éteint
  if (n < 5) { L.H.web03.up = false; }
  if (n >= 4) for (const hn of ['lb01', 'lb02']) if (L.H[hn]) { W(hn, '/etc/ssl/aurora/billetterie.crt', HA.PEM_CERT); W(hn, '/etc/ssl/private/billetterie.key', HA.PEM_KEY, '600'); }
  if (n >= 5) W('lb01', '/etc/haproxy/certs/billetterie.pem', HA.PEM_CERT + HA.PEM_KEY, '600');
  if (n >= 4) for (const w of HA.WEBS) W(w, '/etc/nginx/conf.d/realip.conf', 'set_real_ip_from 10.10.20.91;\nset_real_ip_from 10.10.20.92;\nreal_ip_header X-Forwarded-For;\n'), L.H[w].ngx.realip = { from: ['10.10.20.91', '10.10.20.92'], header: 'X-Forwarded-For' };
  if (n >= 2) { W('lb01', '/etc/haproxy/haproxy.cfg', HA.hapCfg(lvl)); }
  if (n >= 6) {
    W('lb01', '/etc/haproxy/haproxy.cfg', HA.hapCfg(5)); // lié encore à l'adresse propre de lb01
    for (const hn of ['lb01', 'lb02']) { W(hn, '/etc/ssl/aurora/billetterie.crt', HA.PEM_CERT); W(hn, '/etc/ssl/private/billetterie.key', HA.PEM_KEY, '600'); }
  }
  if (n === 8) {
    for (const hn of ['lb01', 'lb02']) { W(hn, '/etc/haproxy/certs/billetterie.pem', HA.PEM_CERT + HA.PEM_KEY, '600'); W(hn, '/etc/sysctl.d/99-haproxy.conf', 'net.ipv4.ip_nonlocal_bind = 1\n'); L.H[hn].sysctl['net.ipv4.ip_nonlocal_bind'] = 1; W(hn, '/etc/keepalived/keepalived.conf', HA.kaCfg(hn)); }
    W('lb01', '/etc/haproxy/haproxy.cfg', HA.hapCfg(6));
    // dérive : lb02 a gardé une ancienne configuration (sans web03, sonde TCP seule sur be_web)
    W('lb02', '/etc/haproxy/haproxy.cfg', HA.hapCfg(6, { noWeb03: true }).replace(`\toption httpchk\n\thttp-check send meth GET uri /health ver HTTP/1.1 hdr Host ${HA.NAME}\n\thttp-check expect status 200\n\tdefault-server inter 2s fall 3 rise 2\n\tcookie`, '\tdefault-server inter 2s fall 3 rise 2\n\tcookie'));
    // durcissement Ondalis d'hier : la règle VRRP a disparu du pare-feu de lb02
    W('lb02', '/etc/nftables.conf', HA.NFT_LB(false));
    HA.loadNft(L, 'lb02');
  }
  // démarrage des démons tels qu'ils tournent au début de la mission
  const start = hn => { const h = L.H[hn]; if (!h) return; const r = HA.hapCheck(L, hn); if (r.ok && r.listeners) { HA.hapRun(L, hn, 'boot'); h.svc.haproxy.active = 'active'; h.svc.haproxy.enabled = true; } };
  if (n >= 2) start('lb01');
  if (n === 8) { start('lb02'); for (const hn of HA.LBS) { HA.kaStart(L, hn, 'boot'); Object.assign(L.H[hn].svc.keepalived, { active: 'active', enabled: true, pid: L.H[hn].ka.pid }); } }
  for (const hn of HA.LBS) if (L.H[hn] && L.H[hn].hap) { L.H[hn].svc.haproxy.pid = L.H[hn].hap.master; L.H[hn].hap.since = -86400 * 3; for (const s of Object.values(L.H[hn].hap.srv)) s.lastchg = s.lastchg || -86400 * 3 + 7; }
  if (n === 2) {
    L.H.web02.svc.billetterie = { active: 'failed', enabled: true, since: -1260, pid: null, result: 'oom-kill' };
    const lg = (dt, id, m) => L.H.web02.log.push([dt, id, m, 'billetterie']);
    lg(-1290, 'kernel', 'Out of memory: Killed process 1102 (gunicorn) total-vm:2489312kB, anon-rss:1861244kB, file-rss:0kB, shmem-rss:0kB, UID:998 pgtables:4212kB oom_score_adj:0');
    lg(-1290, 'systemd[1]', 'billetterie.service: A process of this unit has been killed by the OOM killer.');
    lg(-1290, 'systemd[1]', 'billetterie.service: Main process exited, code=killed, status=9/KILL');
    lg(-1290, 'systemd[1]', "billetterie.service: Failed with result 'oom-kill'.");
    for (let k = 1; k <= 5; k++) { lg(-1290 + k * 6, 'systemd[1]', `billetterie.service: Scheduled restart job, restart counter is at ${k}.`); lg(-1289 + k * 6, 'systemd[1]', 'billetterie.service: Main process exited, code=killed, status=9/KILL'); }
    lg(-1260, 'systemd[1]', 'billetterie.service: Start request repeated too quickly.');
    lg(-1260, 'systemd[1]', "billetterie.service: Failed with result 'oom-kill'.");
    lg(-1260, 'systemd[1]', 'Failed to start billetterie.service - Billetterie Aurora (gunicorn).');
  }
  if (n === 5) { /* web03 neuf : installé, nginx et application prêts, pas encore dans la rotation */ }
  if (n === 8) {
    // web01 laissé en maintenance après le correctif de mardi
    for (const hn of HA.LBS) { const s = L.H[hn].hap && L.H[hn].hap.srv['be_web/web01']; if (s) { s.admin.maint = true; s.lastchg = -3600 * 52; s.chk = { st: 'L7OK', code: 200, desc: 'Layer7 check passed', dur: 1 }; s.stot = 412377; s.lbtot = 412377; } }
  }
  HA.settle(L, n === 8 ? 12 : 6);
  // l'état de départ est « installé depuis longtemps » : les journaux de mise en route sont repoussés dans le passé
  const past = n === 8 ? 86400 - 4000 : 86400 * 3;
  for (const h of Object.values(L.H)) h.log = h.log.map(x => x[0] >= 0 ? [x[0] - past, x[1], x[2], x[3]] : x).sort((a, b) => a[0] - b[0]);
  L.t0 -= L.t; L.ev = []; L.traffic.err = 0; L.traffic.errLog = []; L.traffic.down = 0;
  return L;
};

/* ====================================================================== HAProxy : vérification, démarrage, rechargement */
HA.fileOf = (L, hn, p) => { const h = L.H[hn]; const f = h && h.files[p]; return f ? f.body : null; };
HA.resolver = (L, hn) => name => { if (HA.isIp(name)) return name; if (name === 'localhost') return '127.0.0.1'; const hosts = HA.fileOf(L, hn, '/etc/hosts') || ''; const m = hosts.split('\n').find(l => !/^\s*#/.test(l) && l.split(/\s+/).slice(1).includes(name)); if (m) return m.split(/\s+/)[0]; const host = String(name).replace(/\.aurora\.local$/, ''); if (HA.HOSTS[host]) return HA.HOSTS[host].ip; if (name === HA.NAME) return HA.VIP; return null; };
HA.hapCheck = (L, hn, file = '/etc/haproxy/haproxy.cfg') => {
  const text = HA.fileOf(L, hn, file);
  if (text == null) return { ok: false, missing: true, errs: [`Cannot open configuration file/directory ${file} : No such file or directory`], warns: [], listeners: 0 };
  return HA.parseHap(text, { file, exists: p => !!L.H[hn].files[p], read: p => HA.fileOf(L, hn, p), resolve: HA.resolver(L, hn) });
};
HA.localAddrs = (L, hn) => { const h = L.H[hn]; const a = [h.ip, '127.0.0.1']; if (HA.vipOn(L, hn)) a.push(HA.VIP); if (L.pc && L.pc.res['vip-pay'] && L.pc.res['vip-pay'].node === hn) a.push(HA.PAYVIP); return a; };
// Démarre ou recharge HAProxy ; renvoie { ok, msg } — msg : message d'erreur fidèle (bind impossible)
HA.hapRun = (L, hn, mode) => {
  const h = L.H[hn]; const r = HA.hapCheck(L, hn);
  if (!r.ok || !r.listeners) return { ok: false, check: r };
  const cfg = r.cfg; const old = h.hap;
  // bind : l'adresse doit être locale, sauf ip_nonlocal_bind=1
  for (const p of Object.values(cfg.px)) for (const b of p.binds) {
    if (b.addr !== '*' && !HA.localAddrs(L, hn).includes(b.addr) && !h.sysctl['net.ipv4.ip_nonlocal_bind']) {
      return { ok: false, bind: true, msg: `[ALERT]    (${L.pid + 1}) : Binding [/etc/haproxy/haproxy.cfg:${b.line}] for ${p.type === 'listen' ? 'proxy' : p.type} ${p.name}: cannot bind socket (Cannot assign requested address) for [${b.addr}:${b.port}]\n[ALERT]    (${L.pid + 1}) : [/usr/sbin/haproxy.main()] Some protocols failed to start their listeners! Exiting.` };
    }
  }
  const pid = HA.pidSeq(L);
  const hap = { pid, master: old && mode === 'reload' ? old.master : pid - 1, cfg, since: L.t, reloads: old && mode === 'reload' ? old.reloads + 1 : 0, srv: {}, fe: {}, sock: cfg.global.stats[0] || null, text: HA.fileOf(L, hn, '/etc/haproxy/haproxy.cfg') };
  for (const p of Object.values(cfg.px)) {
    hap.fe[p.name] = { stot: old && old.fe[p.name] && mode === 'reload' ? old.fe[p.name].stot : 0, scur: 0, req: 0, h2xx: 0, h3xx: 0, h4xx: 0, h5xx: 0, bin: 0, bout: 0 };
    if (p.type === 'frontend') continue;
    for (const s of p.servers) {
      const key = p.name + '/' + s.name;
      const prev = old && old.srv[key];
      hap.srv[key] = { be: p.name, name: s.name, ip: s.ip, port: s.port || 80, check: !!s.check, inter: s.inter || 2, fall: s.fall || 3, rise: s.rise || 2, weight: s.weight == null ? 1 : s.weight, iweight: s.weight == null ? 1 : s.weight, cookie: s.cookie || null, backup: !!s.backup,
        op: 'UP', init: true, okc: 0, koc: 0, next: 0, admin: { maint: !!s.disabled, drain: false }, chk: { st: s.check ? 'INI' : null, code: null, desc: '', dur: 0 }, lastchg: 0, downtime: 0, downSince: null, scur: 0, smax: 0, stot: 0, lbtot: 0, chkfail: 0, chkdown: 0, h5xx: 0, eresp: 0, econ: 0, dyn: false };
      if (prev && mode === 'reload' && prev.op === 'DOWN') { /* sans server-state-file, l'état repart de la configuration */ }
    }
  }
  h.hap = hap;
  HA.emit(L, 'hap-' + (mode === 'reload' ? 'reload' : 'start'), { host: hn });
  if (mode === 'reload') { HA.log(L, hn, `haproxy[${hap.master}]`, `[NOTICE]   (${hap.master}) : Reloading HAProxy\n[NOTICE]   (${hap.master}) : haproxy version is ${HA.VER.hap}\n[NOTICE]   (${hap.master}) : path to executable is /usr/sbin/haproxy\n[NOTICE]   (${hap.master}) : New worker (${pid}) forked\n[NOTICE]   (${hap.master}) : Loading success.`, 'haproxy'); if (old) HA.log(L, hn, `haproxy[${hap.master}]`, `[WARNING]  (${hap.master}) : Former worker (${old.pid}) exited with code 0 (Exit)`, 'haproxy'); }
  else HA.log(L, hn, `haproxy[${hap.master}]`, `[NOTICE]   (${hap.master}) : New worker (${pid}) forked\n[NOTICE]   (${hap.master}) : Loading success.`, 'haproxy');
  for (const w of r.warns) HA.log(L, hn, `haproxy[${hap.master}]`, `[WARNING]  (${hap.master}) : config : ${w.split('\n')[0]}`, 'haproxy');
  // les sondes démarrent tout de suite (première sonde dans la seconde)
  for (const s of Object.values(hap.srv)) s.next = L.t + 0.5;
  return { ok: true, check: r };
};
HA.hapStop = (L, hn) => { const h = L.H[hn]; if (h.hap) { HA.log(L, hn, `haproxy[${h.hap.master}]`, `[WARNING]  (${h.hap.master}) : Exiting Master process...\n[NOTICE]   (${h.hap.master}) : haproxy version is ${HA.VER.hap}\n[ALERT]    (${h.hap.master}) : Current worker (${h.hap.pid}) exited with code 143 (Terminated)\n[WARNING]  (${h.hap.master}) : All workers exited. Exiting... (0)`, 'haproxy'); } h.hap = null; HA.emit(L, 'hap-stop', { host: hn }); };
HA.hapUp = (L, hn) => !!(L.H[hn] && L.H[hn].up && L.H[hn].hap && L.H[hn].svc.haproxy && L.H[hn].svc.haproxy.active === 'active');

/* ====================================================================== nginx et application des frontaux */
HA.webState = (L, hn) => { const h = L.H[hn]; if (!h || !h.up) return 'down'; if (h.svc.nginx.active !== 'active') return 'refused'; const b = h.svc.billetterie; if (b.active !== 'active' || (b.warm && L.t < b.warm)) return 'nogw'; return 'ok'; };
HA.parseRealip = text => {
  const errs = []; const r = { from: [], header: null, recursive: false };
  String(text).split('\n').forEach((raw, i) => {
    const l = raw.replace(/#.*$/, '').trim(); if (!l) return;
    if (!l.endsWith(';')) { errs.push(`nginx: [emerg] directive "${l.split(/\s+/)[0]}" is not terminated by ";" in /etc/nginx/conf.d/realip.conf:${i + 1}`); return; }
    const w = l.slice(0, -1).trim().split(/\s+/);
    if (w[0] === 'set_real_ip_from') { if (!w[1] || !(HA.isIp(w[1].split('/')[0]))) errs.push(`nginx: [emerg] host not found in set_real_ip_from "${w[1] || ''}" in /etc/nginx/conf.d/realip.conf:${i + 1}`); else r.from.push(w[1]); }
    else if (w[0] === 'real_ip_header') r.header = w[1];
    else if (w[0] === 'real_ip_recursive') r.recursive = w[1] === 'on';
    else errs.push(`nginx: [emerg] unknown directive "${w[0]}" in /etc/nginx/conf.d/realip.conf:${i + 1}`);
  });
  return { r, errs };
};
HA.nginxTest = (L, hn) => {
  const h = L.H[hn]; const errs = [];
  for (const [p, f] of Object.entries(h.files)) if (/^\/etc\/nginx\/conf\.d\/.+\.conf$/.test(p)) { const x = HA.parseRealip(f.body); errs.push(...x.errs); }
  return { ok: !errs.length, errs };
};
HA.nginxLoad = (L, hn) => {
  const h = L.H[hn]; let ri = null;
  const f = h.files['/etc/nginx/conf.d/realip.conf']; if (f) { const x = HA.parseRealip(f.body); if (x.r.header || x.r.from.length) ri = x.r; }
  h.ngx.realip = ri;
};
// Réponse d'un frontal à une requête (vue de nginx)
HA.webRespond = (L, hn, rq) => {
  const st = HA.webState(L, hn);
  if (st === 'down') return { err: 'timeout' };
  if (st === 'refused') return { err: 'refused' };
  const h = L.H[hn];
  const xff = (rq.hdrs || {})['x-forwarded-for'];
  let client = rq.src;
  if (h.ngx.realip && xff && h.ngx.realip.from.some(c => c.includes('/') ? HA.inCidr(rq.src, c) : c === rq.src) && HA.lc(h.ngx.realip.header) === 'x-forwarded-for') client = xff.split(',').map(x => x.trim()).pop();
  let code = 200, body = '', type = 'text/html; charset=utf-8';
  const health = rq.path === '/health';
  if (st === 'nogw') { code = 502; body = `<html>\r\n<head><title>502 Bad Gateway</title></head>\r\n<body>\r\n<center><h1>502 Bad Gateway</h1></center>\r\n<hr><center>nginx/${HA.VER.ngx}</center>\r\n</body>\r\n</html>\r\n`; }
  else if (health) { type = 'application/json'; body = '{"status":"ok","db":"ok","version":"4.12.3"}\n'; }
  else if (rq.path.startsWith('/api/')) { type = 'application/json'; body = '{"matchs":[{"id":"2026-12-19-derby","places_restantes":4127}]}\n'; }
  else if (rq.path === '/') { body = '<!doctype html><html lang="fr"><head><title>Billetterie Aurora</title>…</html>\n'; }
  else { code = 404; body = `<html>\r\n<head><title>404 Not Found</title></head>\r\n<body>\r\n<center><h1>404 Not Found</h1></center>\r\n<hr><center>nginx/${HA.VER.ngx}</center>\r\n</body>\r\n</html>\r\n`; }
  const len = code === 200 && rq.path === '/' ? 18734 : body.length;
  const hdrs = [['Server', `nginx/${HA.VER.ngx}`], ['Date', HA.httpDate(L)], ['Content-Type', type], ['Content-Length', String(len)], ['Connection', 'keep-alive'], ['X-Served-By', hn]];
  if (code === 200 && rq.path === '/') hdrs.push(['Cache-Control', 'private']);
  if (!rq.probe) { h.hits.push([L.t, client, rq.method || 'GET', rq.path, code, len, rq.ua || 'curl/8.14.1']); if (h.hits.length > 60) h.hits.splice(0, h.hits.length - 60); }
  return { code, hdrs, body, len, server: hn };
};

/* ====================================================================== sondes de santé HAProxy */
function probe(L, hn, srv, P) {
  const tgt = HA.byIp(srv.ip); const t = tgt && L.H[tgt];
  if (!t || !t.up) return { ok: false, st: 'L4TOUT', desc: 'Layer4 timeout', dur: 2001, info: null };
  if (srv.port !== 80 || t.role !== 'web') return { ok: false, st: 'L4CON', desc: 'Layer4 connection problem', info: 'Connection refused', dur: 0 };
  const ws = HA.webState(L, tgt);
  if (ws === 'refused') return { ok: false, st: 'L4CON', desc: 'Layer4 connection problem', info: 'Connection refused', dur: 0 };
  if (!P.opts.httpchk) return { ok: true, st: 'L4OK', desc: 'Layer4 check passed', dur: 0 };
  const send = P.chkSend || P.chk || { meth: 'OPTIONS', uri: '/', ver: 'HTTP/1.0', hdrs: {} };
  const r = HA.webRespond(L, tgt, { src: L.H[hn].ip, path: send.uri || '/', method: send.meth, probe: true, hdrs: send.hdrs || {} });
  const ex = P.chkExpect; let ok;
  if (!ex) ok = r.code >= 200 && r.code < 400;
  else if (ex.type === 'status') ok = ex.val.split(',').some(v => v.includes('-') ? (r.code >= +v.split('-')[0] && r.code <= +v.split('-')[1]) : +v === r.code);
  else if (ex.type === 'rstatus') { try { ok = new RegExp(ex.val).test(String(r.code)); } catch (e) { ok = false; } }
  else if (ex.type === 'string') ok = r.body.includes(ex.val);
  else if (ex.type === 'rstring') { try { ok = new RegExp(ex.val).test(r.body); } catch (e) { ok = false; } }
  else ok = r.code < 400;
  if (ex && ex.neg) ok = !ok;
  return ok ? { ok: true, st: 'L7OK', code: r.code, desc: 'Layer7 check passed', dur: 1 + HA.hash(srv.name + L.t) % 3 }
    : { ok: false, st: 'L7STS', code: r.code, desc: 'Layer7 wrong status', info: HTTP_TXT[r.code] || '', dur: 1 + HA.hash(srv.name + L.t) % 4 };
}
HA.srvUsable = s => s.op === 'UP' && !s.admin.maint && !s.admin.drain && s.weight > 0;
HA.activeCount = (hap, be) => Object.values(hap.srv).filter(s => s.be === be && s.op === 'UP' && !s.admin.maint && !s.backup).length;
function hapTick(L, hn) {
  const h = L.H[hn]; const hap = h.hap; if (!hap) return false; let changed = false;
  for (const s of Object.values(hap.srv)) {
    if (!s.check || s.admin.maint || s.chkOff) continue;
    if (L.t < s.next) continue;
    s.next = L.t + s.inter;
    const P = hap.cfg.px[s.be]; if (!P) continue;
    const r = probe(L, hn, s, P);
    s.chk = { st: r.st, code: r.code || null, desc: r.desc, dur: r.dur, info: r.info };
    if (r.ok) { s.okc++; s.koc = 0; if (s.op === 'DOWN' && s.okc >= s.rise) { s.op = 'UP'; s.lastchg = L.t; if (s.downSince != null) { s.downtime += L.t - s.downSince; s.downSince = null; } changed = true;
        HA.log(L, hn, `haproxy[${hap.pid}]`, `[WARNING]  (${hap.pid}) : Server ${s.be}/${s.name} is UP, reason: ${r.desc}${r.code ? `, code: ${r.code}` : ''}, check duration: ${r.dur}ms. ${HA.activeCount(hap, s.be)} active and 0 backup servers online. 0 sessions requeued, 0 total in queue.`, 'haproxy'); HA.emit(L, 'srv-up', { host: hn, srv: s.be + '/' + s.name }); }
      s.init = false;
    } else {
      s.koc++; s.okc = 0; s.chkfail++;
      if (s.op === 'UP' && (s.init || s.koc >= s.fall)) { s.op = 'DOWN'; s.lastchg = L.t; s.downSince = L.t; s.chkdown++; changed = true;
        const left = HA.activeCount(hap, s.be);
        HA.log(L, hn, `haproxy[${hap.pid}]`, `[WARNING]  (${hap.pid}) : Server ${s.be}/${s.name} is DOWN, reason: ${r.desc}${r.code ? `, code: ${r.code}` : ''}${r.info ? `, info: "${r.info}"` : ''}, check duration: ${r.dur}ms. ${left} active and 0 backup servers left. ${s.scur} sessions active, 0 requeued, 0 remaining in queue.`, 'haproxy');
        if (!left) HA.log(L, hn, `haproxy[${hap.pid}]`, `[ALERT]    (${hap.pid}) : backend '${s.be}' has no server available!`, 'haproxy');
        HA.emit(L, 'srv-down', { host: hn, srv: s.be + '/' + s.name }); s.scur = 0; }
      s.init = false;
    }
  }
  return changed;
}

/* ====================================================================== acheminement d'une requête HTTP à travers HAProxy */
HA.pickServer = (L, hn, P, rq) => {
  const hap = L.H[hn].hap;
  const all = P.servers.map(s => hap.srv[P.name + '/' + s.name]).filter(Boolean).concat(Object.values(hap.srv).filter(s => s.dyn && s.be === P.name));
  // persistance par cookie : le serveur désigné est utilisé même s'il est en DRAIN
  if (P.cookie && rq.cookies && rq.cookies[P.cookie.name]) {
    const v = rq.cookies[P.cookie.name]; const s = all.find(x => x.cookie === v && x.op === 'UP' && !x.admin.maint);
    if (s) return { s, persist: true };
  }
  const ok = all.filter(HA.srvUsable).filter(s => !s.backup);
  const pool = ok.length ? ok : all.filter(HA.srvUsable).filter(s => s.backup);
  if (!pool.length) return { s: null };
  const alg = P.balance.replace(/\(.*$/, '');
  let s;
  if (alg === 'leastconn') s = pool.slice().sort((a, b) => a.scur / a.weight - b.scur / b.weight || (L.rr[P.name] || 0) % 2)[0];
  else if (alg === 'source') s = pool[HA.hash(rq.src) % pool.length];
  else if (alg === 'first') s = pool[0];
  else { // roundrobin pondéré
    const k = hn + '/' + P.name; const seq = []; for (const x of pool) for (let i = 0; i < Math.max(1, x.weight); i++) seq.push(x);
    L.rr[k] = ((L.rr[k] == null ? -1 : L.rr[k]) + 1) % seq.length; s = seq[L.rr[k]];
  }
  return { s };
};
// Requête vue depuis un hôte du réseau : renvoie { code, hdrs:[[k,v]], body, via, server } ou { err }
HA.httpRequest = (L, from, url, o = {}) => {
  const m = String(url).match(/^(https?):\/\/([^/:]+)(?::(\d+))?(\/[^?#]*)?(\?[^#]*)?/); if (!m) return { err: 'badurl' };
  const scheme = m[1], hostname = m[2], port = +(m[3] || (scheme === 'https' ? 443 : 80)), path = (m[4] || '/') + (m[5] || '');
  const ip = o.resolveTo || HA.resolver(L, from)(hostname);
  if (!ip) return { err: 'resolve', host: hostname };
  const src = ip === '127.0.0.1' ? '127.0.0.1' : (L.H[from] && L.H[from].ip) || '10.10.10.42';
  const hdrs = Object.assign({ host: o.hostHdr || hostname + (m[3] ? ':' + m[3] : ''), 'user-agent': 'curl/8.14.1', accept: '*/*' }, o.hdrs || {});
  // qui reçoit le paquet ?
  let target = null;
  if (ip === '127.0.0.1') target = from;
  else if (ip === HA.VIP) target = HA.vipTarget(L);
  else if (ip === HA.PAYVIP) target = L.pc && L.pc.res['vip-pay'] && L.pc.res['vip-pay'].node;
  else target = HA.byIp(ip);
  if (!target || !L.H[target] || !L.H[target].up) return { err: 'timeout', ip, port };
  const T = L.H[target];
  if (T.role === 'web') {
    if (port !== 80) return { err: 'refused', ip, port };
    if (scheme === 'https') return { err: 'refused', ip, port };
    const r = HA.webRespond(L, target, { src, path: path.split('?')[0], method: o.method || 'GET', hdrs });
    if (r.err) return { err: r.err === 'timeout' ? 'timeout' : 'refused', ip, port };
    return Object.assign(r, { via: null });
  }
  if (T.role === 'pay') {
    if (port !== 8443 || !(L.pc && HA.pcRunning(L, 'psp-gw') === target)) return { err: 'refused', ip, port };
    return { code: 200, hdrs: [['content-type', 'application/json'], ['date', HA.httpDate(L)]], body: '{"service":"psp-gw","etat":"pret","noeud":"' + target + '"}\n', via: target };
  }
  if (T.role !== 'lb' || !HA.hapUp(L, target)) return { err: 'refused', ip, port };
  const hap = T.hap; const cfg = hap.cfg;
  const fe = Object.values(cfg.px).find(p => p.type !== 'backend' && p.binds.some(b => b.port === port && (b.addr === '*' || b.addr === ip || (ip === '127.0.0.1' && b.addr === '*'))));
  if (!fe) return { err: 'refused', ip, port };
  const bind = fe.binds.find(b => b.port === port && (b.addr === '*' || b.addr === ip));
  if (scheme === 'https' && !bind.ssl) return { err: 'ssl', ip, port, sslerr: 'wrong version number' };
  if (scheme === 'http' && bind.ssl) return { code: 400, hdrs: [['content-length', '90'], ['cache-control', 'no-cache'], ['content-type', 'text/html']], body: '<html><body><h1>400 Bad request</h1>\nYour browser sent an invalid request.\n</body></html>\n', via: target, fe: fe.name };
  const rq = { path: path.split('?')[0], host: String(hdrs.host || '').replace(/:\d+$/, ''), src, ssl: !!bind.ssl, method: o.method || 'GET', port, hdrs, cookies: o.cookies || {} };
  const fs = hap.fe[fe.name]; fs.stot++; fs.req++;
  // statistiques
  if (fe.stats && fe.stats.enable && rq.path === fe.stats.uri.split(';')[0]) {
    for (const r of fe.httpReq) if (r.act === 'deny' && HA.evalCond(r.cond, rq, fe, cfg)) { fs.h4xx++; return { code: 403, hdrs: [['content-length', '93'], ['cache-control', 'no-cache'], ['content-type', 'text/html']], body: '<html><body><h1>403 Forbidden</h1>\nRequest forbidden by administrative rules.\n</body></html>\n', via: target, fe: fe.name }; }
    fs.h2xx++;
    const csv = /;csv/.test(path);
    return { code: 200, hdrs: [['content-type', csv ? 'text/plain' : 'text/html'], ['cache-control', 'no-cache']].concat(fe.stats.refresh ? [['refresh', String(fe.stats.refresh)]] : []), body: csv ? HA.statCsv(L, target) : HA.statText(L, target, fe), via: target, fe: fe.name, stats: true, admin: !!(fe.stats.admin && HA.evalCond(fe.stats.admin, rq, fe, cfg)) };
  }
  if (fe.monitor && rq.path === fe.monitor) { fs.h2xx++; return { code: 200, hdrs: [['content-length', '58'], ['cache-control', 'no-cache'], ['content-type', 'text/html']], body: '<html><body><h1>200 OK</h1>\nService ready.\n</body></html>\n', via: target, fe: fe.name }; }
  // règles http-request
  const add = {}; const fwdHdrs = Object.assign({}, hdrs);
  for (const r of fe.httpReq) {
    if (!HA.evalCond(r.cond, rq, fe, cfg)) continue;
    if (r.act === 'deny') { fs.h4xx++; return { code: 403, hdrs: [['content-length', '93'], ['cache-control', 'no-cache'], ['content-type', 'text/html']], body: '<html><body><h1>403 Forbidden</h1>\nRequest forbidden by administrative rules.\n</body></html>\n', via: target, fe: fe.name }; }
    if (r.act === 'redirect') {
      const R = r.redir; let loc;
      if (R.type === 'scheme') loc = `${R.val}://${rq.host}${path}`; else if (R.type === 'prefix') loc = R.val + path; else loc = R.val;
      fs.h3xx++;
      return { code: R.code, hdrs: [['content-length', '0'], ['location', loc], ['cache-control', 'no-cache']], body: '', via: target, fe: fe.name, redirect: loc };
    }
    if (r.act === 'set-header' || r.act === 'add-header') fwdHdrs[HA.lc(r.args[0])] = r.args[1];
    if (r.act === 'del-header') delete fwdHdrs[HA.lc(r.args[0])];
  }
  let beName = fe.type === 'listen' ? fe.name : null;
  for (const u of fe.useBe) if (HA.evalCond(u.cond, rq, fe, cfg)) { beName = u.be; break; }
  beName = beName || fe.defBe;
  const be = beName && cfg.px[beName];
  if (!be) { fs.h5xx++; return { code: 503, hdrs: [['content-length', '107'], ['cache-control', 'no-cache'], ['content-type', 'text/html']], body: '<html><body><h1>503 Service Unavailable</h1>\nNo server is available to handle this request.\n</body></html>\n', via: target, fe: fe.name }; }
  if (fe.opts.forwardfor || be.opts.forwardfor) fwdHdrs['x-forwarded-for'] = rq.src;
  for (const r of be.httpReq) if (HA.evalCond(r.cond, rq, be, cfg) && (r.act === 'set-header' || r.act === 'add-header')) fwdHdrs[HA.lc(r.args[0])] = r.args[1];
  // choix du serveur, avec nouvelle tentative (retries) et redispatch
  let tries = 0, pick = HA.pickServer(L, target, be, rq), resp = null, used = null;
  while (pick.s && tries <= be.retries) {
    const s = pick.s; const tgt = HA.byIp(s.ip);
    const r = HA.webRespond(L, tgt, { src: L.H[target].ip, path: rq.path, method: rq.method, hdrs: fwdHdrs });
    if (r.err) { s.econ++; tries++; if (be.opts.redispatch && tries >= 1) { const keep = s.op; s.op = 'DOWN'; pick = HA.pickServer(L, target, be, Object.assign({}, rq, { cookies: {} })); s.op = keep; } if (!be.opts.redispatch || !pick.s || pick.s === s) { if (tries > be.retries || !be.opts.redispatch) { resp = { code: 503, conn: true }; used = s; break; } } continue; }
    resp = r; used = s; break;
  }
  if (!pick.s && !resp) { fs.h5xx++; return { code: 503, hdrs: [['content-length', '107'], ['cache-control', 'no-cache'], ['content-type', 'text/html']], body: '<html><body><h1>503 Service Unavailable</h1>\nNo server is available to handle this request.\n</body></html>\n', via: target, fe: fe.name, be: be.name }; }
  if (resp.conn) { fs.h5xx++; return { code: 503, hdrs: [['content-length', '107'], ['cache-control', 'no-cache'], ['content-type', 'text/html']], body: '<html><body><h1>503 Service Unavailable</h1>\nNo server is available to handle this request.\n</body></html>\n', via: target, fe: fe.name, be: be.name }; }
  used.stot++; used.lbtot++; if (resp.code >= 500) { used.h5xx++; fs.h5xx++; } else fs.h2xx++;
  // en-têtes renvoyés au client : HAProxy (HTX) les émet en minuscules
  const out = resp.hdrs.filter(([k]) => HA.lc(k) !== 'connection').map(([k, v]) => [HA.lc(k), v]);
  if (be.cookie && be.cookie.mode === 'insert' && used.cookie && !(rq.cookies[be.cookie.name] === used.cookie)) {
    out.push(['set-cookie', `${be.cookie.name}=${used.cookie}; path=/${be.cookie.httponly ? '; HttpOnly' : ''}${be.cookie.secure ? '; Secure' : ''}`]);
    if (be.cookie.nocache) out.push(['cache-control', 'private']);
  }
  for (const P of [be, fe]) for (const r of P.httpRes) if (HA.evalCond(r.cond, rq, P, cfg) && (r.act === 'set-header' || r.act === 'add-header')) { const k = HA.lc(r.args[0]); const i = out.findIndex(x => x[0] === k); if (i >= 0 && r.act === 'set-header') out[i] = [k, r.args[1]]; else out.push([k, r.args[1]]); }
  return { code: resp.code, hdrs: out, body: resp.body, via: target, fe: fe.name, be: be.name, server: used.name, srvHost: HA.byIp(used.ip), alpn: bind.alpn };
};

/* ====================================================================== pages de statistiques */
HA.statRows = (L, hn) => {
  const hap = L.H[hn].hap; if (!hap) return [];
  const rows = [];
  for (const name of hap.cfg.order) {
    const P = hap.cfg.px[name]; const F = hap.fe[name] || {};
    if (P.type !== 'backend') rows.push({ px: name, sv: 'FRONTEND', type: 0, status: 'OPEN', scur: F.scur || 0, smax: Math.max(F.scur || 0, 12), stot: F.stot || 0, slim: P.maxconn || 262119, req: F.req || 0, h2: F.h2xx, h3: F.h3xx, h4: F.h4xx, h5: F.h5xx, mode: P.mode });
    if (P.type === 'frontend') continue;
    const S = Object.values(hap.srv).filter(s => s.be === name);
    for (const s of S) rows.push({ px: name, sv: s.name, type: 2, s, status: HA.srvStatus(s), scur: s.scur, smax: Math.max(s.smax, s.scur), stot: s.stot, lbtot: s.lbtot, weight: s.weight, act: s.backup ? 0 : 1, bck: s.backup ? 1 : 0, chkfail: s.chkfail, chkdown: s.chkdown, lastchg: L.t - s.lastchg + (s.lastchg <= 0 ? 0 : 0), downtime: s.downtime + (s.downSince != null ? L.t - s.downSince : 0), check: s.chk, h5: s.h5xx, eresp: s.eresp, econ: s.econ, mode: P.mode });
    const up = S.filter(s => s.op === 'UP' && !s.admin.maint);
    rows.push({ px: name, sv: 'BACKEND', type: 1, status: up.length ? 'UP' : 'DOWN', scur: S.reduce((a, s) => a + s.scur, 0), smax: S.reduce((a, s) => a + Math.max(s.smax, s.scur), 0), stot: S.reduce((a, s) => a + s.stot, 0), lbtot: S.reduce((a, s) => a + s.lbtot, 0), weight: up.reduce((a, s) => a + s.weight, 0), act: up.filter(s => !s.backup).length, bck: up.filter(s => s.backup).length, chkdown: S.reduce((a, s) => a + s.chkdown, 0), lastchg: L.t - Math.max(0, ...S.map(s => s.lastchg)), downtime: 0, h5: S.reduce((a, s) => a + s.h5xx, 0), mode: P.mode });
  }
  return rows;
};
HA.srvStatus = s => {
  if (s.admin.maint) return 'MAINT';
  if (!s.check) return s.admin.drain ? 'DRAIN' : 'no check';
  if (s.admin.drain) return s.op === 'UP' ? 'DRAIN' : 'DOWN';
  if (s.op === 'UP') return s.koc > 0 ? `UP ${s.fall - s.koc}/${s.fall}` : 'UP';
  return s.okc > 0 ? `DOWN ${s.okc}/${s.rise}` : 'DOWN';
};
HA.chkStr = s => s.check ? (s.chk.st === 'INI' ? '* INI' : `${s.chk.st}${s.chk.code ? '/' + s.chk.code : ''} in ${s.chk.dur}ms`) : '';
HA.CSV_HEAD = '# pxname,svname,qcur,qmax,scur,smax,slim,stot,bin,bout,dreq,dresp,ereq,econ,eresp,wretr,wredis,status,weight,act,bck,chkfail,chkdown,lastchg,downtime,qlimit,pid,iid,sid,throttle,lbtot,tracked,type,rate,rate_lim,rate_max,check_status,check_code,check_duration,hrsp_1xx,hrsp_2xx,hrsp_3xx,hrsp_4xx,hrsp_5xx,hrsp_other,hanafail,req_rate,req_rate_max,req_tot,cli_abrt,srv_abrt,';
HA.statCsv = (L, hn) => {
  const hap = L.H[hn].hap; if (!hap) return '';
  const ids = {}; let iid = 0; const sids = {};
  return HA.CSV_HEAD + '\n' + HA.statRows(L, hn).map(r => {
    if (ids[r.px] == null) ids[r.px] = ++iid; const sid = r.type === 2 ? (sids[r.px] = (sids[r.px] || 0) + 1) : 0;
    const bin = r.stot * 412, bout = r.stot * 19843;
    const ck = r.s && r.s.check ? [r.s.chk.st === 'INI' ? '* INI' : r.s.chk.st, r.s.chk.code || '', r.s.chk.dur] : ['', '', ''];
    const f = [r.px, r.sv, r.type ? 0 : '', r.type ? 0 : '', r.scur, r.smax, r.type === 2 ? '' : r.slim || '', r.stot, bin, bout, 0, 0, r.type === 0 ? 0 : '', r.type ? (r.econ || 0) : '', r.type ? (r.eresp || 0) : '', r.type ? 0 : '', r.type ? 0 : '', r.status, r.type ? r.weight : '', r.type ? r.act : '', r.type ? r.bck : '', r.type === 2 ? r.chkfail : '', r.type ? r.chkdown : '', r.type ? r.lastchg : '', r.type ? r.downtime : '', '', 1, ids[r.px], sid, '', r.type ? r.lbtot : '', '', r.type, 0, '', 3, ...ck, 0, r.h2 || 0, r.h3 || 0, r.h4 || 0, r.h5 || 0, 0, r.type === 2 ? 0 : '', r.type === 0 ? 0 : '', r.type === 0 ? 4 : '', r.type === 0 ? (r.req || 0) : '', 0, 0];
    return f.join(',') + ',';
  }).join('\n') + '\n';
};
HA.statText = (L, hn, fe) => `<html><head><title>Statistics Report for HAProxy on ${hn}</title>…</head>\n<body><h1>HAProxy version ${HA.VER.hap}, released 2025/06/09</h1>\n<h2>Statistics Report for pid ${L.H[hn].hap.pid} on ${hn}</h2>\n… (page HTML : ouvre-la dans un navigateur, ou ajoute ;csv à l'URI pour la version texte) …\n</body></html>\n`;

/* ====================================================================== keepalived : démarrage et élection VRRP */
HA.kaCheck = (L, hn) => { const text = HA.fileOf(L, hn, '/etc/keepalived/keepalived.conf'); if (text == null) return { ok: false, missing: true, errs: [], warns: [] }; return HA.parseKa(text); };
HA.kaStart = (L, hn, mode) => {
  const h = L.H[hn]; const r = HA.kaCheck(L, hn); if (r.missing) return { ok: false, cond: true };
  const pid = HA.pidSeq(L);
  const ka = { pid, vpid: pid + 1, cfg: r.cfg, since: L.t, inst: {}, scripts: {}, text: HA.fileOf(L, hn, '/etc/keepalived/keepalived.conf') };
  for (const sc of Object.values(r.cfg.scripts)) ka.scripts[sc.name] = { ok: null, okc: 0, koc: 0, next: L.t + 0.2, valid: HA.scriptValid(L, hn, sc, r.cfg) };
  for (const I of Object.values(r.cfg.inst)) ka.inst[I.name] = { state: 'INIT', since: L.t, lastHeard: L.t, prio: I.prio, pending: null };
  h.ka = ka;
  HA.log(L, hn, `Keepalived[${pid}]`, `Starting Keepalived v${HA.VER.ka} (06/05,2025)\nRunning on Linux ${HA.VER.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) (built for Linux 6.12.27)\nCommand line: '/usr/sbin/keepalived' '--dont-fork'\nConfiguration file /etc/keepalived/keepalived.conf\nNOTICE: setting config option max_auto_priority should result in better keepalived performance\nStarting VRRP child process, pid=${pid + 1}\nStartup complete`, 'keepalived');
  for (const w of r.warns) HA.log(L, hn, `Keepalived_vrrp[${pid + 1}]`, w, 'keepalived');
  for (const e of r.errs) HA.log(L, hn, `Keepalived_vrrp[${pid + 1}]`, e, 'keepalived');
  for (const [n, s] of Object.entries(ka.scripts)) if (!s.valid.ok) HA.log(L, hn, `Keepalived_vrrp[${pid + 1}]`, s.valid.msg, 'keepalived');
  if (!r.cfg.global.enable_script_security && Object.keys(r.cfg.scripts).length) HA.log(L, hn, `Keepalived_vrrp[${pid + 1}]`, 'WARNING - default user \'keepalived_script\' for script execution does not exist - please create.\nSECURITY VIOLATION - scripts are being executed but script_security not enabled.', 'keepalived');
  for (const I of Object.values(r.cfg.inst)) { HA.log(L, hn, `Keepalived_vrrp[${pid + 1}]`, `(${I.name}) Entering BACKUP STATE (init)`, 'keepalived'); ka.inst[I.name].state = 'BACKUP'; if (I.state === 'MASTER') ka.inst[I.name].lastHeard = L.t - 99; }
  HA.emit(L, 'ka-start', { host: hn });
  return { ok: true };
};
HA.kaStop = (L, hn) => {
  const h = L.H[hn]; if (!h.ka) return;
  const ka = h.ka;
  for (const [n, s] of Object.entries(ka.inst)) if (s.state === 'MASTER') { HA.log(L, hn, `Keepalived_vrrp[${ka.vpid}]`, `(${n}) sent 0 priority\n(${n}) removing VIPs.`, 'keepalived'); }
  HA.log(L, hn, `Keepalived[${ka.pid}]`, 'Stopping\nCPU usage (self/children) user: 0.021000/0.014000 system: 0.032000/0.018000\nStopped Keepalived v' + HA.VER.ka + ' (06/05,2025)', 'keepalived');
  // VRRP envoie une priorité 0 en partant : le secours prend la main tout de suite
  for (const [n, s] of Object.entries(ka.inst)) if (s.state === 'MASTER') L.prio0 = { vrid: ka.cfg.inst[n].vrid, t: L.t, from: hn };
  h.ka = null; HA.emit(L, 'ka-stop', { host: hn });
};
// Le script de suivi est-il exécutable et à quoi correspond-il ?
HA.scriptValid = (L, hn, sc, cfg) => {
  const s = sc.script || ''; const bin = s.split(/\s+/)[0];
  const known = { '/usr/bin/systemctl': 1, '/bin/systemctl': 1, '/usr/bin/pidof': 1, '/bin/pidof': 1, '/usr/bin/killall': 1, '/usr/bin/pgrep': 1, '/usr/bin/curl': 1, '/bin/kill': 1, '/usr/bin/kill': 1 };
  if (!bin.startsWith('/')) return { ok: false, msg: `WARNING - script '${bin}' resolved by path search to '/usr/bin/${bin}'. Please specify full path.` , soft: true };
  if (!known[bin] && !L.H[hn].files[bin]) return { ok: false, msg: `WARNING - script '${bin}' cannot be found/accessed. Disabling track script ${sc.name} since not found/accessible` };
  if (bin === '/usr/bin/killall') return { ok: false, msg: `WARNING - script '/usr/bin/killall' cannot be found/accessed. Disabling track script ${sc.name} since not found/accessible\n(paquet psmisc absent de ce serveur)` };
  return { ok: true };
};
HA.scriptResult = (L, hn, sc) => {
  const s = sc.script || ''; const h = L.H[hn];
  const target = /haproxy/.test(s) ? 'haproxy' : /nginx/.test(s) ? 'nginx' : /keepalived/.test(s) ? 'keepalived' : null;
  if (/curl/.test(s)) { const m = s.match(/https?:\/\/\S+/); if (!m) return false; const r = HA.httpRequest(L, hn, m[0]); return !r.err && r.code < 400; }
  if (!target) return true;
  return !!(h.svc[target] && h.svc[target].active === 'active');
};
// L'instance i (sur hn) entend-elle les annonces de l'instance j (sur hm) ?
HA.hears = (L, hn, I, hm, J) => {
  if (I.vrid !== J.vrid) return false;
  const a = L.H[hn], b = L.H[hm]; if (!a.up || !b.up) return false;
  const srcIp = J.unicastSrc || b.ip;
  let dst;
  if (J.peers.length) { if (!J.peers.includes(a.ip)) return false; dst = a.ip; } else dst = '224.0.0.18';
  if (I.peers.length && !J.peers.length) return false; // en unicast, keepalived ignore les annonces multicast
  if (I.peers.length && !I.peers.includes(srcIp)) return false; // annonce d'un pair inconnu : ignorée
  if (I.version !== J.version) return false;
  return HA.nftAccepts(a.nft ? a.nft.rules : [], a.nft ? a.nft.policy : 'accept', { src: srcIp, dst });
};
HA.effPrio = (L, hn, name) => {
  const ka = L.H[hn].ka; const I = ka.cfg.inst[name]; let p = I.prio, fault = false;
  for (const tr of I.track) { const sc = ka.cfg.scripts[tr.name]; const st = ka.scripts[tr.name]; if (!sc || !st || !st.valid.ok || st.ok == null) continue; const w = tr.weight != null ? tr.weight : sc.weight; if (w === 0) { if (st.ok === false) fault = true; } else if (w < 0) { if (st.ok === false) p += w; } else if (st.ok) p += w; }
  if (I.iface && I.iface !== 'ens18') fault = true;
  return { prio: Math.max(1, Math.min(254, p)), fault };
};
function kaTick(L) {
  let changed = false;
  const lbs = Object.keys(L.H).filter(hn => L.H[hn].role === 'lb');
  // scripts de suivi
  for (const hn of lbs) {
    const ka = L.H[hn].ka; if (!ka || !L.H[hn].up) continue;
    for (const [name, st] of Object.entries(ka.scripts)) {
      if (L.t < st.next || !st.valid.ok) continue; const sc = ka.cfg.scripts[name]; st.next = L.t + (sc.interval || 1);
      const ok = HA.scriptResult(L, hn, sc);
      if (ok) { st.okc++; st.koc = 0; if (st.ok !== true && (st.ok === null || st.okc >= sc.rise)) { st.ok = true; HA.log(L, hn, `Keepalived_vrrp[${ka.vpid}]`, `Script \`${name}\` now returning 0`, 'keepalived'); changed = true; } }
      else { st.koc++; st.okc = 0; if (st.ok !== false && (st.ok === null || st.koc >= sc.fall)) { st.ok = false; HA.log(L, hn, `Keepalived_vrrp[${ka.vpid}]`, `Script \`${name}\` now returning 3\nVRRP_Script(${name}) failed (exited with status 3)`, 'keepalived'); changed = true; } }
    }
  }
  // élection
  const all = []; for (const hn of lbs) { const ka = L.H[hn].ka; if (!ka || !L.H[hn].up) continue; for (const [name, s] of Object.entries(ka.inst)) all.push({ hn, name, I: ka.cfg.inst[name], s, ka }); }
  for (const x of all) { const e = HA.effPrio(L, x.hn, x.name); if (e.prio !== x.s.prio && x.s.state !== 'FAULT') { const was = x.s.prio; x.s.prio = e.prio; HA.log(L, x.hn, `Keepalived_vrrp[${x.ka.vpid}]`, `(${x.name}) Changing effective priority from ${was} to ${e.prio}`, 'keepalived'); changed = true; } x.fault = e.fault; }
  const better = (a, b) => a.s.prio > b.s.prio || (a.s.prio === b.s.prio && HA.ip2n(a.I.unicastSrc || L.H[a.hn].ip) > HA.ip2n(b.I.unicastSrc || L.H[b.hn].ip));
  const transitions = [];
  for (const x of all) {
    if (x.fault) { if (x.s.state !== 'FAULT') transitions.push([x, 'FAULT']); continue; }
    if (x.s.state === 'FAULT') { transitions.push([x, 'BACKUP']); continue; }
    const heard = all.filter(y => y !== x && y.s.state === 'MASTER' && !y.fault && HA.hears(L, x.hn, x.I, y.hn, y.I));
    if (x.s.state === 'MASTER') {
      const hi = heard.find(y => better(y, x));
      if (hi) transitions.push([x, 'BACKUP', `(${x.name}) Master received advert from ${hi.I.unicastSrc || L.H[hi.hn].ip} with higher priority ${hi.s.prio}, ours ${x.s.prio}`]);
      else if (heard.length) { const lo = heard[0]; if (!x.s.lowLog || L.t - x.s.lowLog > 30) { x.s.lowLog = L.t; HA.log(L, x.hn, `Keepalived_vrrp[${x.ka.vpid}]`, `(${x.name}) Received advert from ${lo.I.unicastSrc || L.H[lo.hn].ip} with lower priority ${lo.s.prio}, ours ${x.s.prio}, forcing new election`, 'keepalived'); } }
      continue;
    }
    // BACKUP
    const p0 = L.prio0 && L.prio0.vrid === x.I.vrid && L.t - L.prio0.t <= 2 && L.prio0.from !== x.hn;
    if (heard.length && !p0) {
      x.s.lastHeard = L.t;
      const m = heard[0];
      if (!x.I.nopreempt && better(x, m)) {
        if (!x.s.pending) x.s.pending = L.t;
        if (L.t - x.s.pending >= (x.I.preemptDelay || 0)) transitions.push([x, 'MASTER', `(${x.name}) received lower priority (${m.s.prio}) advert from ${m.I.unicastSrc || L.H[m.hn].ip} - discarding`]);
      } else x.s.pending = null;
    } else {
      const mdi = 3 * x.I.advert + (256 - x.s.prio) / 256 * x.I.advert;
      if (p0 || L.t - x.s.lastHeard >= mdi) transitions.push([x, 'MASTER', p0 ? null : `(${x.name}) Receive advertisement timeout`]);
    }
  }
  for (const [x, st, why] of transitions) {
    if (x.s.state === st) continue;
    // deux BACKUP qui passent MASTER au même instant : le meilleur gagne, l'autre l'entendra au tour suivant
    if (st === 'MASTER') { const rival = transitions.find(([y, s2]) => y !== x && s2 === 'MASTER' && y.I.vrid === x.I.vrid && better(y, x) && HA.hears(L, x.hn, x.I, y.hn, y.I)); if (rival) continue; }
    if (why) HA.log(L, x.hn, `Keepalived_vrrp[${x.ka.vpid}]`, why, 'keepalived');
    x.s.state = st; x.s.since = L.t; x.s.pending = null; changed = true;
    if (st === 'MASTER') { HA.log(L, x.hn, `Keepalived_vrrp[${x.ka.vpid}]`, `(${x.name}) Entering MASTER STATE\n(${x.name}) setting VIPs.\n(${x.name}) Sending/queueing gratuitous ARPs on ens18 for ${x.I.vips.map(v => v.split('/')[0]).join(', ')}`, 'keepalived'); L.arp = x.hn; HA.emit(L, 'vrrp-master', { host: x.hn }); }
    else if (st === 'BACKUP') { HA.log(L, x.hn, `Keepalived_vrrp[${x.ka.vpid}]`, `(${x.name}) Entering BACKUP STATE`, 'keepalived'); x.s.lastHeard = L.t; }
    else HA.log(L, x.hn, `Keepalived_vrrp[${x.ka.vpid}]`, `(${x.name}) Entering FAULT STATE`, 'keepalived');
  }
  return changed;
}
HA.kaInst = (L, hn) => { const ka = L.H[hn] && L.H[hn].ka; if (!ka) return null; const n = Object.keys(ka.inst)[0]; return n ? Object.assign({ name: n, I: ka.cfg.inst[n] }, ka.inst[n]) : null; };
HA.vipOn = (L, hn) => { const h = L.H[hn]; if (!h || !h.up || !h.ka) return false; return Object.entries(h.ka.inst).some(([n, s]) => s.state === 'MASTER' && h.ka.cfg.inst[n].vips.some(v => v.split('/')[0] === HA.VIP)); };
HA.vipHolders = L => Object.keys(L.H).filter(hn => HA.vipOn(L, hn));
// l'adresse MAC de la VIP dans le cache ARP des voisins : celle du dernier maître à avoir émis un ARP gratuit
HA.vipTarget = L => { const hs = HA.vipHolders(L); if (!hs.length) return null; if (L.arp && hs.includes(L.arp)) return L.arp; return hs[0]; };

/* ====================================================================== Pacemaker / Corosync (cluster cl-pay) */
HA.pcInit = L => {
  L.pc = {
    name: 'cl-pay', dc: 'pay01', nodes: { pay01: { online: true, standby: false }, pay02: { online: true, standby: false }, pay03: { online: true, standby: false } },
    props: { 'cluster-infrastructure': 'corosync', 'cluster-name': 'cl-pay', 'dc-version': `${HA.VER.pcm}-${'d8d7215'}`, 'have-watchdog': 'false', 'stonith-enabled': 'false', 'last-lrm-refresh': '1765921267' },
    defaults: { 'resource-stickiness': '1' },
    res: {
      'vip-pay': { agent: 'ocf:heartbeat:IPaddr2', attrs: { ip: HA.PAYVIP, cidr_netmask: '24' }, ops: 'monitor interval=10s timeout=20s', node: 'pay01', role: 'Started', order: 0 },
      'psp-gw': { agent: 'systemd:aurora-psp-gw', attrs: {}, ops: 'monitor interval=60 timeout=100', node: 'pay03', role: 'Started', order: 1 },
    },
    stonith: {}, groups: {}, col: [], ord: [], loc: [],
    fail: { 'psp-gw': { pay02: { count: 'INFINITY', t: -42600, rc: 'error', code: 1, reason: '', exec: 2154, call: 31 } } },
    log: [], changes: 0,
  };
  // aurora-psp-gw.service tourne là où Pacemaker l'a lancé ; sur pay03 il a été « enable » à la main (hors cluster)
  for (const n of HA.PAYS) { L.H[n].svc['aurora-psp-gw'] = { active: 'inactive', enabled: n === 'pay03', since: -42600, pid: null, result: 'success' }; }
  L.H.pay03.svc['aurora-psp-gw'] = { active: 'active', enabled: true, since: -42580, pid: 3141, result: 'success' };
  L.H.pay02.svc['aurora-psp-gw'] = { active: 'failed', enabled: false, since: -42600, pid: null, result: 'exit-code' };
  delete L.H.pay02.files['/etc/aurora-psp/gw.env'];
  L.H.pay02.log.push([-42601, 'systemd[1]', 'Started aurora-psp-gw.service - Passerelle de paiement Aurora (PSP).', 'aurora-psp-gw'], [-42601, 'systemd[1]', 'aurora-psp-gw.service: Failed to load environment files: No such file or directory', 'aurora-psp-gw'], [-42601, 'systemd[1]', 'aurora-psp-gw.service: Failed to spawn \'start\' task: No such file or directory', 'aurora-psp-gw'], [-42600, 'systemd[1]', 'aurora-psp-gw.service: Failed with result \'resources\'.', 'aurora-psp-gw'], [-42600, 'pacemaker-controld[1288]', 'notice: Result of start operation for psp-gw on pay02: error', 'pacemaker']);
  for (const n of HA.PAYS) { L.H[n].files['/etc/cluster/fence-pve.secret'] = { body: '(secret du compte fence@pve — simulé)\n', mode: '600', owner: 'root', group: 'root' }; }
  L.H.pay01.log.push([-42500, 'pacemaker-schedulerd[1290]', 'warning: Forcing psp-gw away from pay02 after 1000000 failures (max=1000000)', 'pacemaker']);
};
HA.pcRunning = (L, r) => { const x = L.pc && L.pc.res[r]; return x && x.role === 'Started' ? x.node : null; };
HA.pcEligible = (L, node) => { const N = L.pc.nodes[node]; return N && N.online && !N.standby && L.H[node].up; };
// Le service peut-il démarrer sur ce nœud ? (dépendance cachée : le fichier d'environnement doit exister)
HA.pcCanStart = (L, r, node) => { if (r === 'psp-gw') return !!L.H[node].files['/etc/aurora-psp/gw.env']; return true; };
HA.quorum = L => { const on = HA.PAYS.filter(n => L.pc.nodes[n].online && L.H[n].up).length; return { votes: on, expected: 3, quorate: on >= 2 }; };
// Le placement : recalcule où tourne chaque ressource (après chaque changement)
HA.pcPlace = L => {
  const pc = L.pc; const before = JSON.stringify(Object.fromEntries(Object.entries(pc.res).map(([k, v]) => [k, [v.node, v.role]])));
  const fencing = pc.props['stonith-enabled'] !== 'false';
  const nStonith = Object.keys(pc.stonith).length;
  const blocked = (fencing && !nStonith) || !HA.quorum(L).quorate;
  const stick = +(pc.defaults['resource-stickiness'] || 0);
  const load = {}; for (const n of HA.PAYS) load[n] = 0;
  // stonith : un par nœud, de préférence ailleurs que sur le nœud qu'il clôture
  for (const [name, d] of Object.entries(pc.stonith)) {
    const avoid = pc.loc.filter(c => c.r === name && c.score < 0).map(c => c.node);
    const cand = HA.PAYS.filter(n => HA.pcEligible(L, n) && !avoid.includes(n));
    if (!cand.length || !HA.quorum(L).quorate) { d.node = null; d.role = 'Stopped'; continue; }
    const keep = d.node && cand.includes(d.node) ? d.node : null;
    d.node = keep || cand.sort((a, b) => load[a] - load[b] || a.localeCompare(b))[0]; d.role = 'Started'; load[d.node]++;
  }
  // ressources, dans l'ordre de dépendance : d'abord celles dont d'autres dépendent
  const grpOf = r => Object.keys(pc.groups).find(g => pc.groups[g].includes(r));
  const withOf = r => { const g = grpOf(r); if (g) { const i = pc.groups[g].indexOf(r); if (i > 0) return pc.groups[g][i - 1]; } const c = pc.col.find(x => x.a === r && x.score === 'INFINITY'); return c ? c.b : null; };
  const order = Object.keys(pc.res).sort((a, b) => (withOf(a) === b ? 1 : withOf(b) === a ? -1 : pc.res[a].order - pc.res[b].order));
  const after = r => { const g = grpOf(r); if (g) { const i = pc.groups[g].indexOf(r); if (i > 0) return pc.groups[g][i - 1]; } const o = pc.ord.find(x => x.second === r); return o ? o.first : null; };
  for (const r of order) {
    const x = pc.res[r];
    if (blocked) { x.node = null; x.role = 'Stopped'; continue; }
    const fails = pc.fail[r] || {};
    const banned = n => fails[n] && fails[n].count === 'INFINITY';
    const locScore = n => pc.loc.filter(c => c.r === r && c.node === n).reduce((a, c) => a + c.score, 0);
    let cand = HA.PAYS.filter(n => HA.pcEligible(L, n) && !banned(n) && locScore(n) > -1e6);
    const w = withOf(r);
    if (w) { const wn = pc.res[w] && pc.res[w].role === 'Started' ? pc.res[w].node : null; cand = wn && cand.includes(wn) ? [wn] : []; }
    const dep = after(r); if (dep && !(pc.res[dep] && pc.res[dep].role === 'Started')) cand = [];
    if (!cand.length) { x.node = null; x.role = 'Stopped'; continue; }
    const score = n => locScore(n) + (x.node === n && x.role === 'Started' ? stick : 0) - load[n] * 0.5;
    const pick = cand.slice().sort((a, b) => score(b) - score(a) || a.localeCompare(b))[0];
    if (!HA.pcCanStart(L, r, pick)) {
      // échec de démarrage : compteur d'échecs à INFINITY sur ce nœud, puis nouvel essai ailleurs
      pc.fail[r] = Object.assign(pc.fail[r] || {}, { [pick]: { count: 'INFINITY', t: L.t, rc: 'error', code: 1, reason: '', exec: 2088, call: 40 + Object.keys(pc.fail[r] || {}).length } });
      HA.log(L, pick, 'pacemaker-controld[1288]', `notice: Result of start operation for ${r} on ${pick}: error`, 'pacemaker');
      HA.log(L, pick, 'systemd[1]', `${r === 'psp-gw' ? 'aurora-psp-gw' : r}.service: Failed to load environment files: No such file or directory`, 'aurora-psp-gw');
      L.H[pick].svc['aurora-psp-gw'] = Object.assign(L.H[pick].svc['aurora-psp-gw'] || {}, { active: 'failed', pid: null, since: L.t, result: 'resources' });
      x.node = null; x.role = 'Stopped';
      return HA.pcPlace(L);
    }
    x.node = pick; x.role = 'Started'; load[pick]++;
  }
  // les services systemd suivent ce que décide Pacemaker
  for (const n of HA.PAYS) { const sv = L.H[n].svc['aurora-psp-gw']; const run = pc.res['psp-gw'].role === 'Started' && pc.res['psp-gw'].node === n; if (run && sv.active !== 'active') Object.assign(sv, { active: 'active', since: L.t, pid: 3000 + HA.hash(n + L.t) % 900, result: 'success' }); if (!run && sv.active === 'active') Object.assign(sv, { active: 'inactive', since: L.t, pid: null }); }
  const now = JSON.stringify(Object.fromEntries(Object.entries(pc.res).map(([k, v]) => [k, [v.node, v.role]])));
  if (now !== before) { pc.changes++; HA.emit(L, 'pc-move', { place: Object.fromEntries(Object.entries(pc.res).map(([k, v]) => [k, v.role === 'Started' ? v.node : null])), standby: HA.PAYS.filter(n => pc.nodes[n].standby) }); }
  return true;
};

/* ====================================================================== trafic des clients et horloge */
// Trafic public simulé (≈ rate requêtes/s via la VIP ou lb01) : remplit les compteurs et compte les erreurs vues par les clients
function trafficTick(L) {
  const entry = L.n <= 5 ? 'lb01' : HA.vipTarget(L);
  if (!entry || !HA.hapUp(L, entry)) { if (L.n !== 7 && Object.keys(L.H).includes('lb01')) { L.traffic.down = (L.traffic.down || 0) + 1; } return; }
  const hap = L.H[entry].hap; const P = hap.cfg.px.be_web; if (!P) return;
  const rate = L.traffic.rate; const fe = hap.fe.fe_billetterie; if (fe) { fe.stot += rate; fe.req += rate; fe.h2xx += rate; fe.scur = Math.round(rate * 1.6); }
  const srv = Object.values(hap.srv).filter(s => s.be === 'be_web');
  const usable = srv.filter(HA.srvUsable); const wsum = usable.reduce((a, s) => a + s.weight, 0) || 1;
  for (const s of srv) {
    const tgt = HA.byIp(s.ip); const ws = tgt && L.H[tgt] ? HA.webState(L, tgt) : 'down';
    if (HA.srvUsable(s)) {
      const share = Math.round(rate * s.weight / wsum); s.stot += share; s.lbtot += share; s.scur = Math.round(share * 1.5) + HA.hash(s.name + L.t) % 3; s.smax = Math.max(s.smax, s.scur);
      if (ws === 'nogw') { s.h5xx += share; L.traffic.err += share; L.traffic.errLog.push([L.t, s.name, 502]); }
      else if (ws === 'refused' || ws === 'down') { if (!P.opts.redispatch) { L.traffic.err += share; L.traffic.errLog.push([L.t, s.name, 503]); } s.econ += share; }
      const fwd = (hap.cfg.px.fe_billetterie && hap.cfg.px.fe_billetterie.opts.forwardfor) || P.opts.forwardfor;
      const ri = tgt && L.H[tgt] && L.H[tgt].ngx && L.H[tgt].ngx.realip;
      const pub = `${[81, 90, 109, 176, 92][HA.hash(L.t + s.name) % 5]}.${HA.hash(s.name) % 200 + 12}.${HA.hash(L.t) % 250}.${HA.hash(L.t + 'x') % 250}`;
      const seen = fwd && ri && ri.from.some(c => c.includes('/') ? HA.inCidr(L.H[entry].ip, c) : c === L.H[entry].ip) ? pub : L.H[entry].ip;
      if (tgt && L.H[tgt] && ws !== 'down' && ws !== 'refused' && HA.hash(L.t + s.name) % 3 === 0) L.H[tgt].hits.push([L.t, seen, 'GET', ['/', '/matchs/2026-12-19-derby', '/api/places?match=derby', '/static/app.css'][HA.hash(L.t * 7 + s.name) % 4], ws === 'nogw' ? 502 : 200, 18734, 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', true]);
    } else {
      // DRAIN : plus de nouvelles sessions ; les sessions persistantes s'éteignent en quelques secondes
      if (s.scur > 0) { if (ws === 'nogw' || ws === 'refused' || ws === 'down') { L.traffic.err += s.scur; L.traffic.errLog.push([L.t, s.name, 'abort']); s.scur = 0; } else s.scur = s.admin.maint ? Math.floor(s.scur * 0.3) : Math.floor(s.scur * 0.55); }
    }
    if (tgt && L.H[tgt] && L.H[tgt].hits.length > 60) L.H[tgt].hits.splice(0, L.H[tgt].hits.length - 60);
  }
  if (L.traffic.errLog.length > 50) L.traffic.errLog.splice(0, L.traffic.errLog.length - 50);
}
HA.step = (L, sec = 1) => {
  let changed = false;
  for (let i = 0; i < sec; i++) {
    L.t += 1;
    for (const hn of Object.keys(L.H)) if (L.H[hn].role === 'lb' && L.H[hn].up && L.H[hn].hap) changed = hapTick(L, hn) || changed;
    changed = kaTick(L) || changed;
    if (L.n !== 7) trafficTick(L);
  }
  return changed;
};
HA.settle = (L, sec) => { for (let i = 0; i < sec; i++) HA.step(L, 1); };

/* ====================================================================== services systemd */
HA.UNITS = {
  haproxy: { desc: 'HAProxy Load Balancer', doc: 'man:haproxy(1)\n             file:/usr/share/doc/haproxy/configuration.txt.gz', file: '/usr/lib/systemd/system/haproxy.service', reload: true },
  keepalived: { desc: 'Keepalive Daemon (LVS and VRRP)', doc: 'man:keepalived(8)\n             man:keepalived.conf(5)\n             man:genhash(1)\n             https://keepalived.org', file: '/usr/lib/systemd/system/keepalived.service', reload: true },
  nginx: { desc: 'A high performance web server and a reverse proxy server', doc: 'man:nginx(8)', file: '/usr/lib/systemd/system/nginx.service', reload: true },
  billetterie: { desc: 'Billetterie Aurora (gunicorn)', file: '/etc/systemd/system/billetterie.service' },
  nftables: { desc: 'nftables', doc: 'man:nft(8)\n             http://wiki.nftables.org', file: '/usr/lib/systemd/system/nftables.service', reload: true, oneshot: true },
  ssh: { desc: 'OpenBSD Secure Shell server', doc: 'man:sshd(8)\n             man:sshd_config(5)', file: '/usr/lib/systemd/system/ssh.service', reload: true },
  cron: { desc: 'Regular background program processing daemon', doc: 'man:cron(8)', file: '/usr/lib/systemd/system/cron.service' },
  'systemd-journald': { desc: 'Journal Service', doc: 'man:systemd-journald.service(8)\n             man:journald.conf(5)', file: '/usr/lib/systemd/system/systemd-journald.service' },
  corosync: { desc: 'Corosync Cluster Engine', doc: 'man:corosync\n             man:corosync.conf\n             man:corosync_overview', file: '/usr/lib/systemd/system/corosync.service' },
  pacemaker: { desc: 'Pacemaker High Availability Cluster Manager', doc: 'man:pacemakerd\n             https://clusterlabs.org/pacemaker/doc/', file: '/usr/lib/systemd/system/pacemaker.service' },
  pcsd: { desc: 'PCS GUI and remote configuration interface', doc: 'man:pcsd(8)\n             man:pcs(8)', file: '/usr/lib/systemd/system/pcsd.service' },
  'aurora-psp-gw': { desc: 'Passerelle de paiement Aurora (PSP)', file: '/etc/systemd/system/aurora-psp-gw.service' },
};
// Action systemctl : renvoie { out, err, code }
HA.svcAction = (L, hn, unit, act) => {
  const h = L.H[hn]; const u = h.svc[unit]; const U = HA.UNITS[unit];
  if (!u || !U) return { err: `Failed to ${act} ${unit}.service: Unit ${unit}.service not found.`, code: 5 };
  const job = `Job for ${unit}.service failed because the control process exited with error code.\nSee "systemctl status ${unit}.service" and "journalctl -xeu ${unit}.service" for details.`;
  const sysd = m => HA.log(L, hn, 'systemd[1]', m, unit);
  const setActive = () => { u.active = 'active'; u.since = L.t; u.pid = HA.pidSeq(L); u.result = 'success'; };
  if (act === 'enable' || act === 'disable') {
    const want = act === 'enable'; const was = u.enabled; u.enabled = want;
    if (was === want) return { out: '' };
    const target = 'multi-user.target';
    return { out: want ? `Synchronizing state of ${unit}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install enable ${unit}\nCreated symlink '/etc/systemd/system/${target}.wants/${unit}.service' → '${U.file}'.` : `Synchronizing state of ${unit}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install disable ${unit}\nRemoved '/etc/systemd/system/${target}.wants/${unit}.service'.` };
  }
  if (act === 'stop') {
    if (u.active === 'inactive' || u.active === 'failed') { u.active = 'inactive'; return { out: '' }; }
    sysd(`Stopping ${unit}.service - ${U.desc}...`);
    if (unit === 'haproxy') HA.hapStop(L, hn);
    if (unit === 'keepalived') HA.kaStop(L, hn);
    u.active = 'inactive'; u.pid = null; u.since = L.t;
    sysd(`${unit}.service: Deactivated successfully.\nStopped ${unit}.service - ${U.desc}.`);
    HA.emit(L, 'svc-stop', { host: hn, unit });
    return { out: '' };
  }
  if (act === 'start' || act === 'restart') {
    if (act === 'start' && u.active === 'active') return { out: '' };
    if (act === 'restart' && u.active === 'active') { sysd(`Stopping ${unit}.service - ${U.desc}...`); if (unit === 'haproxy') HA.hapStop(L, hn); if (unit === 'keepalived') HA.kaStop(L, hn); sysd(`${unit}.service: Deactivated successfully.\nStopped ${unit}.service - ${U.desc}.`); if (unit === 'billetterie') HA.emit(L, 'app-stop', { host: hn }); }
    sysd(`Starting ${unit}.service - ${U.desc}...`);
    if (unit === 'haproxy') {
      const r = HA.hapRun(L, hn, 'start');
      if (!r.ok) {
        u.active = 'failed'; u.pid = null; u.since = L.t; u.result = 'exit-code'; h.hap = null;
        const lines = r.bind ? r.msg : (r.check.errs.length ? r.check.errs.map(e => `[ALERT]    (${L.pid + 1}) : config : ${e}`).join('\n') + `\n[ALERT]    (${L.pid + 1}) : config : Fatal errors found in configuration.` : `[ALERT]    (${L.pid + 1}) : config : no <listen> line. Nothing to do !\n[ALERT]    (${L.pid + 1}) : config : Fatal errors found in configuration.`);
        HA.log(L, hn, `haproxy[${L.pid + 1}]`, lines, 'haproxy');
        sysd(`haproxy.service: Main process exited, code=exited, status=1/FAILURE\nhaproxy.service: Failed with result 'exit-code'.\nFailed to start haproxy.service - HAProxy Load Balancer.`);
        HA.emit(L, 'svc-fail', { host: hn, unit });
        return { err: job, code: 1 };
      }
      setActive(); u.pid = h.hap.master;
      sysd('Started haproxy.service - HAProxy Load Balancer.');
      HA.emit(L, act === 'restart' ? 'hap-restart' : 'hap-started', { host: hn });
      return { out: '' };
    }
    if (unit === 'keepalived') {
      const r = HA.kaCheck(L, hn);
      if (r.missing) { sysd('keepalived.service - Keepalive Daemon (LVS and VRRP) was skipped because of an unmet condition check (ConditionFileNotEmpty=/etc/keepalived/keepalived.conf).'); u.active = 'inactive'; u.cond = true; return { out: '' }; }
      u.cond = false; HA.kaStart(L, hn); setActive(); u.pid = h.ka.pid;
      sysd('Started keepalived.service - Keepalive Daemon (LVS and VRRP).');
      return { out: '' };
    }
    if (unit === 'nginx') {
      const t = HA.nginxTest(L, hn);
      if (!t.ok) { u.active = 'failed'; u.result = 'exit-code'; u.pid = null; HA.log(L, hn, 'nginx[' + (L.pid + 1) + ']', t.errs[0], 'nginx'); sysd(`nginx.service: Control process exited, code=exited, status=1/FAILURE\nnginx.service: Failed with result 'exit-code'.\nFailed to start nginx.service - ${U.desc}.`); return { err: job, code: 1 }; }
      HA.nginxLoad(L, hn); setActive(); sysd(`Started nginx.service - ${U.desc}.`); HA.emit(L, 'nginx-start', { host: hn, act }); return { out: '' };
    }
    if (unit === 'nftables') { const r = HA.loadNft(L, hn); if (!r.ok) { u.active = 'failed'; u.result = 'exit-code'; sysd(`nftables.service: Main process exited, code=exited, status=1/FAILURE\nnftables.service: Failed with result 'exit-code'.\nFailed to start nftables.service - nftables.`); return { err: job, code: 1 }; } setActive(); u.pid = null; sysd('Finished nftables.service - nftables.'); return { out: '' }; }
    if (unit === 'aurora-psp-gw' && L.pc) {
      if (!h.files['/etc/aurora-psp/gw.env']) { u.active = 'failed'; u.result = 'resources'; sysd('aurora-psp-gw.service: Failed to load environment files: No such file or directory\naurora-psp-gw.service: Failed with result \'resources\'.\nFailed to start aurora-psp-gw.service - Passerelle de paiement Aurora (PSP).'); return { err: `Job for aurora-psp-gw.service failed because of unavailable resources or another system error.\nSee "systemctl status aurora-psp-gw.service" and "journalctl -xeu aurora-psp-gw.service" for details.`, code: 1 }; }
      setActive(); sysd('Started aurora-psp-gw.service - Passerelle de paiement Aurora (PSP).'); HA.emit(L, 'psp-manual', { host: hn }); return { out: '' };
    }
    setActive(); sysd(`Started ${unit}.service - ${U.desc}.`);
    if (unit === 'billetterie') { u.warm = L.t + 8; HA.log(L, hn, `gunicorn[${u.pid}]`, `[INFO] Starting gunicorn 23.0.0\n[INFO] Listening at: http://127.0.0.1:8000 (${u.pid})\n[INFO] Using worker: sync`, 'billetterie'); HA.emit(L, 'app-start', { host: hn }); }
    return { out: '' };
  }
  if (act === 'reload') {
    if (!U.reload) return { err: `Failed to reload ${unit}.service: Job type reload is not applicable for unit ${unit}.service.`, code: 1 };
    if (u.active !== 'active') return { err: `${unit}.service is not active, cannot reload.`, code: 1 };
    sysd(`Reloading ${unit}.service - ${U.desc}...`);
    if (unit === 'haproxy') {
      const r = HA.hapRun(L, hn, 'reload');
      if (!r.ok) { const msg = r.bind ? r.msg : r.check.errs.map(e => `[ALERT]    (${L.pid + 1}) : config : ${e}`).join('\n'); HA.log(L, hn, `haproxy[${L.pid + 1}]`, msg, 'haproxy'); sysd(`haproxy.service: Control process exited, code=exited, status=1/FAILURE\nReload failed for haproxy.service - HAProxy Load Balancer.`); return { err: `Job for haproxy.service failed because the control process exited with error code.\nSee "systemctl status haproxy.service" and "journalctl -xeu haproxy.service" for details.`, code: 1 }; }
      sysd('Reloaded haproxy.service - HAProxy Load Balancer.'); u.reloads = (u.reloads || 0) + 1; HA.emit(L, 'hap-reloaded', { host: hn });
      return { out: '' };
    }
    if (unit === 'keepalived') { const r = HA.kaCheck(L, hn); const old = h.ka; HA.kaStop(L, hn); L.prio0 = null; HA.kaStart(L, hn); if (old) for (const [n, s] of Object.entries(old.inst)) if (h.ka.inst[n]) Object.assign(h.ka.inst[n], { state: s.state, lastHeard: L.t }); sysd('Reloaded keepalived.service - Keepalive Daemon (LVS and VRRP).'); return { out: '' }; }
    if (unit === 'nginx') { const t = HA.nginxTest(L, hn); if (!t.ok) { HA.log(L, hn, 'nginx[' + u.pid + ']', t.errs[0], 'nginx'); sysd('nginx.service: Control process exited, code=exited, status=1/FAILURE\nReload failed for nginx.service - ' + U.desc + '.'); return { err: `Job for nginx.service failed because the control process exited with error code.\nSee "systemctl status nginx.service" and "journalctl -xeu nginx.service" for details.`, code: 1 }; } HA.nginxLoad(L, hn); sysd(`Reloaded nginx.service - ${U.desc}.`); HA.emit(L, 'nginx-start', { host: hn, act: 'reload' }); return { out: '' }; }
    if (unit === 'nftables') { const r = HA.loadNft(L, hn); if (!r.ok) return { err: `Job for nftables.service failed because the control process exited with error code.\nSee "systemctl status nftables.service" and "journalctl -xeu nftables.service" for details.`, code: 1 }; sysd('Reloaded nftables.service - nftables.'); return { out: '' }; }
    sysd(`Reloaded ${unit}.service - ${U.desc}.`); return { out: '' };
  }
  return { err: `Unknown command verb '${act}'.`, code: 1 };
};
HA.loadNft = (L, hn) => {
  const h = L.H[hn]; const text = HA.fileOf(L, hn, '/etc/nftables.conf'); if (text == null) return { ok: false, errs: ['/etc/nftables.conf: No such file or directory'] };
  const r = HA.parseNftFile(text); if (!r.ok) return { ok: false, errs: r.errs };
  const inp = r.chains.input || { rules: [], policy: 'accept' };
  h.nft = { policy: inp.policy, rules: inp.rules.slice(), hs: inp.rules.map((_, i) => i + 4) };
  HA.emit(L, 'nft-load', { host: hn });
  return { ok: true };
};

/* ====================================================================== instantané */
HA.snapshot = L => JSON.stringify(L);
HA.restore = snap => typeof snap === 'string' ? JSON.parse(snap) : HA.clone(snap);
})(typeof window !== 'undefined' ? window : globalThis);
