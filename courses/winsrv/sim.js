(function (G) {
'use strict';
// Modèle du socle Windows Server d'Aurora (sans DOM) : annuaire, DNS, DHCP, stratégies de groupe,
// serveurs de fichiers (NTFS, SMB, FSRM, VSS), DFS-N/DFS-R, WSUS et Azure Arc.
const W = (G.WS = {});
const low = (s) => String(s == null ? '' : s).toLowerCase();
const same = (a, b) => low(a) === low(b);
const copy = (o) => JSON.parse(JSON.stringify(o));
W.low = low; W.same = same; W.copy = copy;
W.DOM = 'aurora.local'; W.DN = 'DC=aurora,DC=local'; W.NB = 'AURORA';
W.base = 'mmc.aurora.local/#';
W.KB = 1024; W.MB = 1048576; W.GB = 1073741824; W.TB = 1099511627776;
function need(cond, msg) { if (!cond) throw Error(msg); }
W.need = need;

// ---------------------------------------------------------------- horloge
// Jeudi 17 décembre 2026, 7 h 40 (heure de Paris). L.clock compte les secondes écoulées.
const T0 = Date.UTC(2026, 11, 17, 7, 40, 0);
W.date = (L, back = 0) => new Date(T0 + ((L ? L.clock : 0) - back) * 1000);
const two = (n) => String(n).padStart(2, '0');
W.us = (d) => { // format en-US des serveurs : 12/17/2026 7:40:12 AM
  const h = d.getUTCHours(), h12 = h % 12 || 12;
  return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '/' + d.getUTCFullYear() + ' ' + h12 + ':' + two(d.getUTCMinutes()) + ':' + two(d.getUTCSeconds()) + ' ' + (h < 12 ? 'AM' : 'PM');
};
W.fr = (d) => two(d.getUTCDate()) + '/' + two(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ' ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes());
W.iso = (d) => d.toISOString().slice(0, 19).replace('T', ' ');
W.tick = (L, dt) => {
  L.clock += Math.round(dt / 1000);
  let moved = false;
  for (const p of L.pend.slice()) if (p.at <= L.clock) { L.pend.splice(L.pend.indexOf(p), 1); W.gpupdate(L, p.host, 'both', 'remote'); moved = true; }
  for (const srv of Object.keys(L.dhcp)) for (const f of Object.values(L.dhcp[srv].fo))
    if (f.state === 'CommunicationInterrupted' && f.auto && f.since != null && L.clock - f.since >= f.ssi) { f.state = 'PartnerDown'; moved = true; }
  return moved;
};

// ---------------------------------------------------------------- inventaire
W.SITES = { Siege: ['10.10.10.0/24', '10.10.20.0/24', '10.10.50.0/24', '10.10.60.0/24'], Stade: ['10.10.40.0/24'] };
const OU = (p) => p + ',DC=aurora,DC=local';
W.OUS = [
  ['Domain Controllers', 'OU=Domain Controllers,DC=aurora,DC=local'],
  ['Aurora', OU('OU=Aurora')],
  ['Administration', OU('OU=Administration,OU=Aurora')],
  ['Groupes', OU('OU=Groupes,OU=Aurora')],
  ['Postes', OU('OU=Postes,OU=Aurora')],
  ['Siege', OU('OU=Siege,OU=Postes,OU=Aurora')],
  ['Stade', OU('OU=Stade,OU=Postes,OU=Aurora')],
  ['Boutique', OU('OU=Boutique,OU=Postes,OU=Aurora')],
  ['Pilote', OU('OU=Pilote,OU=Postes,OU=Aurora')],
  ['Serveurs', OU('OU=Serveurs,OU=Aurora')],
  ['Fichiers', OU('OU=Fichiers,OU=Serveurs,OU=Aurora')],
  ['Applications', OU('OU=Applications,OU=Serveurs,OU=Aurora')],
  ['Utilisateurs', OU('OU=Utilisateurs,OU=Aurora')],
  ['Siege', OU('OU=Siege,OU=Utilisateurs,OU=Aurora')],
  ['Stade', OU('OU=Stade,OU=Utilisateurs,OU=Aurora')],
  ['Boutique', OU('OU=Boutique,OU=Utilisateurs,OU=Aurora')],
];
const SRV25 = ['Microsoft Windows Server 2025 Datacenter', '10.0.26100'];
const STD25 = ['Microsoft Windows Server 2025 Standard', '10.0.26100'];
// nom : [ip, [caption, version], ProductType, site, OU, rôle affiché, utilisateur connecté]
W.HOSTS = {
  'SRV-AD01': ['10.10.20.10', SRV25, 2, 'Siege', 'OU=Domain Controllers,DC=aurora,DC=local', 'Contrôleur de domaine, DNS, DHCP (émulateur PDC)'],
  'SRV-AD02': ['10.10.20.11', SRV25, 2, 'Siege', 'OU=Domain Controllers,DC=aurora,DC=local', 'Contrôleur de domaine, DNS, DHCP'],
  'SRV-FICHIERS01': ['10.10.20.30', STD25, 3, 'Siege', OU('OU=Fichiers,OU=Serveurs,OU=Aurora'), 'Serveur de fichiers du siège'],
  'SRV-FICHIERS02': ['10.10.40.30', STD25, 3, 'Stade', OU('OU=Fichiers,OU=Serveurs,OU=Aurora'), 'Serveur de fichiers du stade'],
  'SRV-WSUS01': ['10.10.20.40', ['Microsoft Windows Server 2019 Standard', '10.0.17763'], 3, 'Siege', OU('OU=Applications,OU=Serveurs,OU=Aurora'), 'WSUS (mises à jour)'],
  'PC-LEA': ['10.10.10.57', ['Microsoft Windows 11 Entreprise', '10.0.26200'], 1, 'Siege', OU('OU=Siege,OU=Postes,OU=Aurora'), 'Poste du Service Desk', 'lea'],
  'PC-STADE07': ['10.10.40.107', ['Microsoft Windows 11 Entreprise', '10.0.26100'], 1, 'Stade', OU('OU=Stade,OU=Postes,OU=Aurora'), 'Poste du PC sécurité du stade', 'hugo'],
  'CAISSE-01': ['10.10.50.21', ['Microsoft Windows 10 IoT Entreprise LTSC', '10.0.19044'], 1, 'Siege', OU('OU=Boutique,OU=Postes,OU=Aurora'), 'Caisse de la boutique', 'thomas'],
  'PC-TEST': ['10.10.10.250', ['Microsoft Windows 11 Entreprise', '10.0.26200'], 1, 'Siege', OU('OU=Pilote,OU=Postes,OU=Aurora'), 'Poste de recette'],
};
W.host = (n) => { const k = Object.keys(W.HOSTS).find((x) => same(x, String(n).replace(/\..*$/, '').replace(/\$$/, ''))); return k || null; };
W.hostInfo = (n) => { const k = W.host(n); if (!k) return null; const h = W.HOSTS[k]; return { name: k, ip: h[0], caption: h[1][0], version: h[1][1], pt: h[2], site: h[3], ou: h[4], role: h[5], user: h[6] || null, fqdn: low(k) + '.aurora.local', dc: h[2] === 2 }; };
W.isDC = (n) => !!(W.hostInfo(n) || {}).dc;
W.servers = () => Object.keys(W.HOSTS).filter((k) => W.HOSTS[k][2] > 1);
// sam : [nom affiché, OU, service]
W.USERS = {
  lea: ['Léa', OU('OU=Siege,OU=Utilisateurs,OU=Aurora'), 'Service Desk'],
  hugo: ['Hugo', OU('OU=Stade,OU=Utilisateurs,OU=Aurora'), 'Service Desk'],
  thomas: ['Thomas', OU('OU=Boutique,OU=Utilisateurs,OU=Aurora'), 'Commerce'],
  claire: ['Claire', OU('OU=Siege,OU=Utilisateurs,OU=Aurora'), 'Comptabilité'],
  karim: ['Karim', OU('OU=Siege,OU=Utilisateurs,OU=Aurora'), 'Direction des systèmes d’information'],
  sofiane: ['Sofiane', OU('OU=Siege,OU=Utilisateurs,OU=Aurora'), 'Serveurs'],
  'adm-ql01': ['Quentin (administration)', OU('OU=Administration,OU=Aurora'), 'Administration'],
  'svc-dhcpdns': ['Compte DHCP vers DNS', OU('OU=Administration,OU=Aurora'), 'Service'],
};
W.GROUPS = {
  'GG-Support': ['lea', 'hugo'], 'GG-Boutique': ['thomas'], 'GG-Compta': ['claire'], 'GG-Direction': ['karim'],
  'GG-Serveurs-Admins': ['sofiane'], 'DL-Compta-Modif': ['GG-Compta'], 'DL-Compta-Lecture': ['GG-Direction'],
  'DL-Commun-Modif': ['Domain Users'], 'DL-Direction-Modif': ['GG-Direction'], 'DL-RH-Modif': [],
  'GG-Serveurs-WSUS': ['SRV-FICHIERS01$', 'SRV-FICHIERS02$', 'SRV-WSUS01$'], 'GG-Postes-Pilote': ['PC-TEST$'],
  'Domain Admins': ['adm-ql01'], DnsUpdateProxy: [],
};
W.user = (n) => Object.keys(W.USERS).find((x) => same(x, String(n).replace(/^aurora\\/i, ''))) || null;
W.short = (p) => String(p).replace(/^(AURORA|BUILTIN|NT AUTHORITY)\\/i, '');
W.dnOf = (p) => {
  const h = W.hostInfo(p); if (h) return 'CN=' + h.name + ',' + h.ou;
  const u = W.user(p); if (u) return 'CN=' + W.USERS[u][0].replace(/ \(.*\)$/, '') + ',' + W.USERS[u][1];
  return null;
};
// Appartenances effectives (récursives) d'un principal ; tok = groupes figés dans le jeton Kerberos d'un ordinateur
W.groupsOf = (L, principal, tok) => {
  const p = String(principal).replace(/^aurora\\/i, '');
  const set = new Set(['Everyone', 'Authenticated Users', p]);
  const h = W.hostInfo(p);
  if (h) { set.add(h.name + '$'); if (h.dc) { set.add('Domain Controllers'); set.add('ENTERPRISE DOMAIN CONTROLLERS'); } else set.add('Domain Computers'); }
  else { set.add('Domain Users'); set.add('INTERACTIVE'); }
  const groups = tok || L.ad.groups;
  let changed = true;
  while (changed) {
    changed = false;
    for (const [g, m] of Object.entries(groups)) if (!set.has(g) && m.some((x) => set.has(x))) { set.add(g); changed = true; }
  }
  if (set.has('Domain Users')) set.add('Users');
  if (set.has('Domain Admins')) { set.add('Administrators'); set.add('Users'); }
  return set;
};
W.has = (L, principal, group) => W.groupsOf(L, principal).has(group);
W.token = (L, host) => { const h = W.host(host); return (L.tok[h] ? W.groupsOf(L, h, L.tok[h]) : W.groupsOf(L, h)); };
W.purgeToken = (L, host) => { L.tok[W.host(host)] = copy(L.ad.groups); };

// ---------------------------------------------------------------- DNS
const rr = (n, t, d, ttl = 3600, dyn = false) => ({ n, t, d, ttl, ts: dyn ? 'dyn' : null });
W.dcRecords = (dc) => {
  const h = W.hostInfo(dc), f = h.fqdn, site = h.site, pdc = h.name === 'SRV-AD01';
  const guid = h.name === 'SRV-AD01' ? '4f2c9a7e-1b3d-4e8a-9c5f-2d7b6e1a0c93' : '9b8e1d2f-6a4c-4c7e-8f1a-3e5d7c9b2a41';
  const d = [
    ['aurora.local', rr('@', 'A', h.ip, 600, true)],
    ['aurora.local', rr(low(h.name), 'A', h.ip, 1200, true)],
    ['aurora.local', rr('DomainDnsZones', 'A', h.ip, 600, true)],
    ['aurora.local', rr('ForestDnsZones', 'A', h.ip, 600, true)],
    ['aurora.local', rr('_ldap._tcp', 'SRV', '0 100 389 ' + f, 600, true)],
    ['aurora.local', rr('_kerberos._tcp', 'SRV', '0 100 88 ' + f, 600, true)],
    ['aurora.local', rr('_kerberos._udp', 'SRV', '0 100 88 ' + f, 600, true)],
    ['aurora.local', rr('_kpasswd._tcp', 'SRV', '0 100 464 ' + f, 600, true)],
    ['aurora.local', rr('_gc._tcp', 'SRV', '0 100 3268 ' + f, 600, true)],
    ['aurora.local', rr('_ldap._tcp.' + site + '._sites', 'SRV', '0 100 389 ' + f, 600, true)],
    ['aurora.local', rr('_kerberos._tcp.' + site + '._sites', 'SRV', '0 100 88 ' + f, 600, true)],
    ['_msdcs.aurora.local', rr('_ldap._tcp.dc', 'SRV', '0 100 389 ' + f, 600, true)],
    ['_msdcs.aurora.local', rr('_kerberos._tcp.dc', 'SRV', '0 100 88 ' + f, 600, true)],
    ['_msdcs.aurora.local', rr('_ldap._tcp.' + site + '._sites.dc', 'SRV', '0 100 389 ' + f, 600, true)],
    ['_msdcs.aurora.local', rr('_ldap._tcp.gc', 'SRV', '0 100 3268 ' + f, 600, true)],
    ['_msdcs.aurora.local', rr('gc', 'A', h.ip, 600, true)],
    ['_msdcs.aurora.local', rr(guid, 'CNAME', f, 600, true)],
  ];
  if (pdc) d.push(['_msdcs.aurora.local', rr('_ldap._tcp.pdc', 'SRV', '0 100 389 ' + f, 600, true)]);
  return d;
};
function zone(name, o = {}) {
  return Object.assign({ name, kind: 'Primary', ad: true, scope: 'Domain', srv: [], dyn: 'Secure', rev: /in-addr\.arpa$/.test(name), recs: [], aging: false, master: [], auto: false }, o);
}
function baseDns() {
  const z = {
    'aurora.local': zone('aurora.local', { dyn: 'NonsecureAndSecure' }),
    '_msdcs.aurora.local': zone('_msdcs.aurora.local', { scope: 'Forest' }),
    '20.10.10.in-addr.arpa': zone('20.10.10.in-addr.arpa', { ad: false, scope: null, srv: ['SRV-AD01'], dyn: 'None' }),
    '10.10.10.in-addr.arpa': zone('10.10.10.in-addr.arpa', { dyn: 'Secure' }),
  };
  const A = (n, ip, dyn = true) => z['aurora.local'].recs.push(rr(n, 'A', ip, 1200, dyn));
  z['aurora.local'].recs.push(rr('@', 'NS', 'srv-ad01.aurora.local', 3600), rr('@', 'NS', 'srv-ad02.aurora.local', 3600),
    rr('@', 'SOA', '[47][srv-ad01.aurora.local][hostmaster.aurora.local]', 3600), rr('_msdcs', 'NS', 'srv-ad01.aurora.local', 3600));
  A('srv-fichiers01', '10.10.20.30'); A('srv-fichiers02', '10.10.40.30'); A('srv-wsus01', '10.10.20.40');
  A('pc-lea', '10.10.10.57'); A('pc-stade07', '10.10.40.107'); A('caisse-01', '10.10.50.21'); A('pc-test', '10.10.10.250');
  A('web01', '10.10.20.80', false); A('srv-print01', '10.10.20.35', false);
  z['aurora.local'].recs.push(rr('intranet', 'CNAME', 'web01.aurora.local', 3600));
  z['_msdcs.aurora.local'].recs.push(rr('@', 'NS', 'srv-ad01.aurora.local', 3600), rr('@', 'NS', 'srv-ad02.aurora.local', 3600));
  const P = (o, n) => z['20.10.10.in-addr.arpa'].recs.push(rr(String(o), 'PTR', n + '.aurora.local', 3600));
  P(10, 'srv-ad01'); P(11, 'srv-ad02'); P(30, 'srv-fichiers01'); P(40, 'srv-wsus01'); P(80, 'web01'); P(35, 'srv-print01');
  z['20.10.10.in-addr.arpa'].recs.push(rr('@', 'NS', 'srv-ad01.aurora.local', 3600));
  z['10.10.10.in-addr.arpa'].recs.push(rr('57', 'PTR', 'pc-lea.aurora.local', 1200, true), rr('250', 'PTR', 'pc-test.aurora.local', 1200, true));
  return { zones: z, fwd: ['10.10.20.53', '10.10.20.54'], scav: false };
}
W.zonesOn = (L, server) => Object.values(L.dns.zones).filter((z) => (z.ad ? W.isDC(server) : z.srv.some((s) => same(s, W.host(server)))));
W.zoneOn = (L, server, name) => W.zonesOn(L, server).find((z) => same(z.name, String(name).replace(/\.$/, '')));
W.zoneType = (z) => (z.kind === 'Forwarder' ? 'Forwarder' : z.kind);
W.repScope = (z) => (z.ad ? z.scope : 'None');
W.netlogon = (L, dc) => {
  const h = W.host(dc);
  for (const [zn, r] of W.dcRecords(h)) {
    const z = L.dns.zones[zn]; if (!z) continue;
    if (!z.recs.some((x) => x.n === r.n && x.t === r.t && x.d === r.d)) z.recs.push(r);
  }
  L.dcreg[h] = true;
};
W.dcRegistered = (L, dc) => W.dcRecords(W.host(dc)).every(([zn, r]) => (L.dns.zones[zn]?.recs || []).some((x) => same(x.n, r.n) && x.t === r.t && same(x.d, r.d)));
// Résolution vue depuis un serveur DNS donné
W.fqdnOf = (z, n) => (n === '@' ? z.name : n + '.' + z.name);
W.lookup = (L, server, qname, type) => {
  qname = low(String(qname).replace(/\.$/, ''));
  const zs = W.zonesOn(L, server).filter((z) => z.kind === 'Primary' && (qname === low(z.name) || qname.endsWith('.' + low(z.name))))
    .sort((a, b) => b.name.length - a.name.length);
  const z = zs[0];
  if (!z) {
    const fz = W.zonesOn(L, server).find((x) => x.kind === 'Forwarder' && qname.endsWith(low(x.name)));
    if (fz) return { rcode: 'SERVFAIL', ans: [] };
    if (/\.(fr|com|net|org|microsoft\.com)$/.test(qname) && L.dns.fwd.length) return { rcode: 'NOERROR', ans: [{ name: qname, t: 'A', d: '203.0.113.' + (qname.length * 7 % 200 + 20), ttl: 300 }], ext: true };
    return { rcode: 'NXDOMAIN', ans: [] };
  }
  const rel = qname === low(z.name) ? '@' : qname.slice(0, -(z.name.length + 1));
  let recs = z.recs.filter((r) => low(r.n) === rel);
  const cname = recs.find((r) => r.t === 'CNAME');
  if (cname && type !== 'CNAME') {
    const next = W.lookup(L, server, cname.d, type);
    return { rcode: next.rcode, ans: [{ name: qname, t: 'CNAME', d: cname.d, ttl: cname.ttl }].concat(next.ans), zone: z.name };
  }
  if (!recs.length) {
    const deeper = z.recs.some((r) => low(r.n).endsWith('.' + rel) || (rel === '@' && r.n !== '@'));
    return { rcode: deeper ? 'NOERROR' : 'NXDOMAIN', ans: [], zone: z.name };
  }
  if (type && type !== 'ANY') recs = recs.filter((r) => r.t === type);
  return { rcode: 'NOERROR', ans: recs.map((r) => ({ name: qname, t: r.t, d: r.d, ttl: r.ttl })), zone: z.name };
};
W.ptrName = (ip) => ip.split('.').reverse().join('.') + '.in-addr.arpa';
W.reverseOk = (L, server, ip) => { const r = W.lookup(L, server, W.ptrName(ip), 'PTR'); return r.rcode === 'NOERROR' && r.ans.length > 0; };
// dcdiag /test:dns : Auth, Basc, Forw, Del, Dyn, RReg, Ext
W.dnsTest = (L, dc) => {
  const h = W.host(dc), nic = L.nic[h], z = L.dns.zones['aurora.local'];
  const partner = nic.dns.some((ip) => ip !== '127.0.0.1' && ip !== W.hostInfo(h).ip);
  const res = {
    Auth: 'PASS',
    Basc: nic.dns[0] === '127.0.0.1' || !partner ? 'WARN' : 'PASS',
    Forw: L.dns.fwd.length ? 'PASS' : 'WARN',
    Del: 'PASS',
    Dyn: z.dyn === 'Secure' ? 'PASS' : 'WARN',
    RReg: W.dcRegistered(L, h) ? 'PASS' : 'FAIL',
    Ext: 'n/a',
  };
  res.ok = Object.values(res).every((v) => v === 'PASS' || v === 'n/a');
  res.fail = Object.values(res).includes('FAIL');
  return res;
};

// ---------------------------------------------------------------- DHCP
W.ip2n = (ip) => String(ip).split('.').reduce((a, b) => a * 256 + Number(b), 0);
W.n2ip = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
W.isIp = (s) => /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(String(s)) && String(s).split('.').every((x) => Number(x) <= 255);
W.netOf = (ip, mask) => W.n2ip((W.ip2n(ip) & W.ip2n(mask)) >>> 0);
W.OPTNAMES = { 3: 'Router', 6: 'DNS Servers', 15: 'DNS Domain Name', 42: 'NTP Servers', 51: 'Lease', 66: 'Boot Server Host Name', 67: 'Bootfile Name', 81: 'Client FQDN' };
W.OPTFR = { 3: 'Routeur', 6: 'Serveurs DNS', 15: 'Nom de domaine DNS', 42: 'Serveurs NTP', 66: 'Nom d’hôte du serveur de démarrage', 67: 'Nom du fichier de démarrage' };
function dhcpServer(auth) {
  return { auth, svc: 'Running', sopts: { 6: ['10.10.20.53', '10.10.20.54'], 15: 'aurora.local' }, scopes: {}, fo: {},
    dns: { dyn: 'OnClientRequest', del: true, nameprot: false, older: false }, cred: null };
}
function scope(id, name, start, end, lease, opts) {
  return { id, name, start, end, mask: '255.255.255.0', lease, state: 'Active', excl: [], res: [], opts: opts || {}, desc: '' };
}
function baseDhcp() {
  const a = dhcpServer(true), b = dhcpServer(true);
  a.scopes['10.10.50.0'] = scope('10.10.50.0', 'Boutique', '10.10.50.50', '10.10.50.200', 86400, { 3: ['10.10.50.1'], 6: ['10.10.20.10', '10.10.20.11'], 15: 'aurora.local' });
  a.scopes['10.10.50.0'].res.push({ ip: '10.10.50.60', mac: '00-17-c8-3a-90-12', name: 'imp-bout01', desc: '' });
  b.scopes['10.10.50.0'] = copy(a.scopes['10.10.50.0']);
  const fo = { name: 'AD01-AD02-Boutique', partner: 'SRV-AD02', mode: 'LoadBalance', role: null, lb: 50, reserve: 0, mclt: 3600, ssi: 3600, auto: true, scopes: ['10.10.50.0'], state: 'Normal', since: null };
  a.fo[fo.name] = fo;
  b.fo[fo.name] = Object.assign(copy(fo), { partner: 'SRV-AD01' });
  return { 'SRV-AD01': a, 'SRV-AD02': b };
}
// Clients du centre de formation (VLAN 60) : trois postes et un vidéoprojecteur hors domaine
W.ACAD = [
  ['pc-acad-01', '00-15-5D-60-00-01', true], ['pc-acad-02', '00-15-5D-60-00-02', true],
  ['pc-acad-03', '00-15-5D-60-00-03', true], ['vp-acad01', '2C-41-38-AA-60-01', false],
];
W.dhcpLive = (L, srv) => { const d = L.dhcp[srv]; return !!d && d.auth && d.svc === 'Running'; };
W.foFor = (L, srv, id) => Object.values(L.dhcp[srv]?.fo || {}).find((f) => f.scopes.includes(id)) || null;
// Serveur qui répond aux clients d'une étendue (tient compte du basculement)
W.servingFor = (L, id) => {
  const out = [];
  for (const srv of Object.keys(L.dhcp)) {
    const s = L.dhcp[srv].scopes[id];
    if (!s || s.state !== 'Active' || !W.dhcpLive(L, srv)) continue;
    const f = W.foFor(L, srv, id);
    if (f && f.mode === 'HotStandby' && f.role === 'Standby') {
      const partnerUp = W.dhcpLive(L, f.partner);
      if (partnerUp && f.state === 'Normal') continue;
    }
    out.push(srv);
  }
  return out;
};
W.inExcl = (s, ip) => s.excl.some(([a, b]) => W.ip2n(ip) >= W.ip2n(a) && W.ip2n(ip) <= W.ip2n(b));
W.leases = (L, id) => {
  const srv = W.servingFor(L, id)[0]; if (!srv) return [];
  const s = L.dhcp[srv].scopes[id], out = [];
  const clients = id === '10.10.60.0' ? W.ACAD : [];
  const taken = new Set(s.res.map((r) => r.ip));
  let cur = W.ip2n(s.start);
  for (const [name, mac, dom] of clients) {
    const res = s.res.find((r) => same(r.mac, mac));
    let ip;
    if (res) ip = res.ip;
    else {
      while (cur <= W.ip2n(s.end) && (taken.has(W.n2ip(cur)) || W.inExcl(s, W.n2ip(cur)))) cur++;
      if (cur > W.ip2n(s.end)) continue;
      ip = W.n2ip(cur++);
    }
    out.push({ ip, mac, name: name + (dom ? '.aurora.local' : ''), short: name, dom, state: res ? 'ActiveReservation' : 'Active', srv, scope: id });
  }
  return out;
};
// Mises à jour DNS faites par le serveur DHCP pour les clients hors domaine
W.dhcpDnsSync = (L) => {
  const z = L.dns.zones['aurora.local'];
  for (const id of ['10.10.60.0']) for (const l of W.leases(L, id)) {
    if (l.dom) { if (!z.recs.some((r) => r.n === l.short)) z.recs.push(rr(l.short, 'A', l.ip, 1200, true)); continue; }
    const d = L.dhcp[l.srv].dns;
    const allowed = d.dyn === 'Always' || (d.dyn === 'OnClientRequest' && d.older);
    const secureOk = z.dyn !== 'Secure' || !!L.dhcp[l.srv].cred;
    z.recs = z.recs.filter((r) => !(r.n === l.short && r.t === 'A' && r.d !== l.ip));
    if (allowed && secureOk && !z.recs.some((r) => r.n === l.short)) z.recs.push(Object.assign(rr(l.short, 'A', l.ip, 1200, true), { owner: L.dhcp[l.srv].cred || 'SRV' }));
  }
};
W.effOpts = (L, srv, id, mac) => {
  const d = L.dhcp[srv], s = d.scopes[id]; if (!s) return {};
  const o = Object.assign({}, d.sopts, s.opts);
  const r = mac && s.res.find((x) => same(x.mac, mac));
  if (r && r.opts) Object.assign(o, r.opts);
  return o;
};

// ---------------------------------------------------------------- stratégies de groupe
// Catalogue des paramètres d'administration (ADMX) reproduits dans l'éditeur.
const P_SYS = 'HKLM\\Software\\Policies\\Microsoft\\Windows\\System';
const P_WU = 'HKLM\\Software\\Policies\\Microsoft\\Windows\\WindowsUpdate';
const P_AU = P_WU + '\\AU';
const P_WL = 'HKLM\\Software\\Policies\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon';
const P_POL = 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System';
const P_EXP = 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const U_EXP = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer';
const U_SYS = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System';
const U_DSK = 'HKCU\\Software\\Policies\\Microsoft\\Windows\\Control Panel\\Desktop';
W.PKEYS = { P_SYS, P_WU, P_AU, P_WL, P_POL, P_EXP, U_EXP, U_SYS, U_DSK };
// id, côté, chemin, nom, clé, valeur, type, [valeur activée, valeur désactivée], options éventuelles
W.ADMX = [
  { id: 'syncfg', side: 'c', path: ['Système', 'Ouverture de session'], name: 'Toujours attendre le réseau lors du démarrage de l’ordinateur et de l’ouverture de session', key: P_WL, val: 'SyncForegroundPolicy', type: 'DWord', on: 1, off: 0,
    help: 'Le traitement de premier plan devient synchrone : les extensions qui exigent un démarrage complet (installation de logiciels, redirection de dossiers, mappages de lecteurs en préférence) s’appliquent dès la première ouverture de session.' },
  { id: 'anim', side: 'c', path: ['Système', 'Ouverture de session'], name: 'Afficher l’animation de la première connexion', key: P_POL, val: 'EnableFirstLogonAnimation', type: 'DWord', on: 1, off: 0,
    help: 'Désactivé : les postes partagés n’affichent plus l’animation « Bonjour » à la première ouverture de session de chaque utilisateur.' },
  { id: 'loop', side: 'c', path: ['Système', 'Stratégie de groupe'], name: 'Configurer le mode de traitement par bouclage de la stratégie de groupe utilisateur', key: P_SYS, val: 'UserPolicyMode', type: 'DWord', on: 1, off: null,
    opts: { label: 'Mode', values: [[1, 'Fusionner'], [2, 'Remplacer']] },
    help: 'Applique aux utilisateurs les paramètres « Configuration utilisateur » des GPO qui ciblent l’ordinateur. Remplacer : seuls ces paramètres. Fusionner : ceux de l’utilisateur, puis ceux de l’ordinateur, qui l’emportent.' },
  { id: 'autorun', side: 'c', path: ['Composants Windows', 'Stratégies d’exécution automatique'], name: 'Désactiver l’exécution automatique', key: P_EXP, val: 'NoDriveTypeAutoRun', type: 'DWord', on: 255, off: null,
    help: 'Empêche l’exécution automatique depuis les supports amovibles et lecteurs réseau. Valeur 255 : tous les lecteurs.' },
  { id: 'wuserver', side: 'c', path: ['Composants Windows', 'Windows Update', 'Gérer les mises à jour proposées à partir de Windows Server Update Service'], name: 'Spécifier l’emplacement intranet du service de mise à jour Microsoft', key: P_WU, val: 'WUServer', type: 'String', on: 'http://SRV-WSUS01.aurora.local:8530', off: null, extra: [[P_WU, 'WUStatusServer'], [P_AU, 'UseWUServer', 'DWord', 1]],
    help: 'Désigne le serveur WSUS d’où l’agent Windows Update tire ses approbations. Depuis 2024, Microsoft ne développe plus WSUS : préférer Azure Update Manager pour les serveurs et Windows Autopatch pour les postes.' },
  { id: 'au', side: 'c', path: ['Composants Windows', 'Windows Update', 'Gérer l’expérience de l’utilisateur final'], name: 'Configurer les mises à jour automatiques', key: P_AU, val: 'AUOptions', type: 'DWord', on: 4, off: null,
    opts: { label: 'Configurer la mise à jour automatique', values: [[2, '2 - Notification des téléchargements et installations'], [3, '3 - Téléchargement automatique et notification des installations'], [4, '4 - Téléchargement automatique et planification des installations']] },
    help: 'Sur un serveur de production, Aurora télécharge et notifie (3) : l’installation se fait pendant la fenêtre de maintenance.' },
  { id: 'nocpl', side: 'u', path: ['Panneau de configuration'], name: 'Interdire l’accès au Panneau de configuration et à l’application Paramètres du PC', key: U_EXP, val: 'NoControlPanel', type: 'DWord', on: 1, off: 0,
    help: 'Masque le Panneau de configuration et l’application Paramètres pour l’utilisateur.' },
  { id: 'norun', side: 'u', path: ['Menu Démarrer et barre des tâches'], name: 'Supprimer le menu Exécuter du menu Démarrer', key: U_EXP, val: 'NoRun', type: 'DWord', on: 1, off: 0,
    help: 'Retire la commande Exécuter et la combinaison Windows+R.' },
  { id: 'noreg', side: 'u', path: ['Système'], name: 'Empêcher l’accès aux outils de modification du Registre', key: U_SYS, val: 'DisableRegistryTools', type: 'DWord', on: 1, off: 0,
    help: 'Bloque regedit pour l’utilisateur (valeur 1 : interface et mode silencieux).' },
  { id: 'scrto', side: 'u', path: ['Panneau de configuration', 'Personnalisation'], name: 'Délai d’expiration de l’écran de veille', key: U_DSK, val: 'ScreenSaveTimeOut', type: 'String', on: '600', off: null,
    opts: { label: 'Secondes', values: [['300', '300'], ['600', '600'], ['900', '900']] },
    help: 'Nombre de secondes d’inactivité avant l’écran de veille.' },
  { id: 'scrsec', side: 'u', path: ['Panneau de configuration', 'Personnalisation'], name: 'Protéger l’écran de veille par mot de passe', key: U_DSK, val: 'ScreenSaverIsSecure', type: 'String', on: '1', off: '0',
    help: 'Demande le mot de passe à la sortie de l’écran de veille.' },
];
W.admx = (id) => W.ADMX.find((a) => a.id === id);
W.admxFor = (key, val) => W.ADMX.find((a) => same(a.key, key) && same(a.val, val));
W.WELLKNOWN = { 'Authenticated Users': 'NT AUTHORITY', SYSTEM: 'NT AUTHORITY', 'ENTERPRISE DOMAIN CONTROLLERS': 'NT AUTHORITY', Everyone: '', 'CREATOR OWNER': '', Administrators: 'BUILTIN', Users: 'BUILTIN' };
W.FRNAMES = { 'Authenticated Users': 'Utilisateurs authentifiés', SYSTEM: 'Système', 'ENTERPRISE DOMAIN CONTROLLERS': 'CONTRÔLEURS DE DOMAINE D’ENTREPRISE', Everyone: 'Tout le monde', 'CREATOR OWNER': 'CREATEUR PROPRIETAIRE', Administrators: 'Administrateurs', Users: 'Utilisateurs' };
W.qualify = (t) => { const s = W.short(t); return s in W.WELLKNOWN ? (W.WELLKNOWN[s] ? W.WELLKNOWN[s] + '\\' + s : s) : 'AURORA\\' + s; };
const PERM_DEF = () => [
  { t: 'Authenticated Users', l: 'GpoApply' }, { t: 'Domain Admins', l: 'GpoEditDeleteModifySecurity' },
  { t: 'Enterprise Admins', l: 'GpoEditDeleteModifySecurity' }, { t: 'SYSTEM', l: 'GpoEditDeleteModifySecurity' },
  { t: 'ENTERPRISE DOMAIN CONTROLLERS', l: 'GpoRead' },
];
let guidSeed = 0;
W.guid = (seed) => {
  let x = 0; for (const c of String(seed)) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0;
  const hex = (n, l) => { let s = ''; for (let i = 0; i < l; i++) { x = (Math.imul(x, 1103515245) + 12345 + n) >>> 0; s += (x >>> 24 & 15).toString(16); } return s; };
  return (hex(1, 8) + '-' + hex(2, 4) + '-4' + hex(3, 3) + '-a' + hex(4, 3) + '-' + hex(5, 12)).toUpperCase();
};
const stamp = (name, y0) => { let x = 0; for (const c of name) x = (x * 33 + c.charCodeAt(0)) % 100003; return (1 + x % 12) + '/' + (1 + x % 27) + '/' + (y0 + x % 3) + ' ' + (1 + x % 11) + ':' + String(x % 60).padStart(2, '0') + ':' + String((x >> 3) % 60).padStart(2, '0') + ' ' + (x % 2 ? 'AM' : 'PM'); };
W.newGpo = (name, o = {}) => Object.assign({
  name, id: W.guid(name), status: 'AllSettingsEnabled', wmi: null, comment: '', created: stamp(name, 2021), modified: stamp(name + 'm', 2024),
  owner: 'AURORA\\Domain Admins', perms: PERM_DEF(), ver: { c: 0, u: 0 }, reg: [], sec: [], prefs: [],
}, o);
function gpReg(side, key, val, type, value) { return { side, key, val, type, value }; }
function baseGp() {
  const g = {};
  const add = (x) => { g[x.name] = x; };
  add(W.newGpo('Default Domain Policy', { id: '31B2F340-016D-11D2-945F-00C04FB984F9', created: '3/2/2021 9:41:27 AM', ver: { c: 14, u: 0 },
    sec: [['Stratégies de comptes/Stratégie de mot de passe', 'Longueur minimale du mot de passe', '12 caractères'], ['Stratégies de comptes/Stratégie de mot de passe', 'Antériorité maximale du mot de passe', '0 jours'],
      ['Stratégies de comptes/Stratégie de verrouillage du compte', 'Seuil de verrouillage du compte', '10 tentatives'], ['Stratégies de comptes/Stratégie Kerberos', 'Durée de vie maximale du ticket utilisateur', '10 heures']] }));
  add(W.newGpo('Default Domain Controllers Policy', { id: '6AC1786C-016F-11D2-945F-00C04FB984F9', created: '3/2/2021 9:41:27 AM', ver: { c: 9, u: 0 },
    sec: [['Stratégies locales/Attribution des droits utilisateur', 'Permettre l’ouverture d’une session locale', 'Administrators, Backup Operators, ENTERPRISE DOMAIN CONTROLLERS'], ['Stratégies locales/Stratégie d’audit', 'Auditer les événements de connexion aux comptes', 'Succès, Échec']] }));
  add(W.newGpo('GPO-Postes-Securite', { comment: 'Socle de sécurité des postes de travail', ver: { c: 6, u: 0 }, wmi: 'Windows 10 uniquement', status: 'UserSettingsDisabled',
    reg: [gpReg('c', P_EXP, 'NoDriveTypeAutoRun', 'DWord', 255)] }));
  add(W.newGpo('GPO-Postes-WSUS', { comment: 'Postes : WSUS en attendant Windows Autopatch', ver: { c: 4, u: 0 }, status: 'UserSettingsDisabled',
    reg: [gpReg('c', P_WU, 'WUServer', 'String', 'http://SRV-WSUS01.aurora.local:8530'), gpReg('c', P_WU, 'WUStatusServer', 'String', 'http://SRV-WSUS01.aurora.local:8530'), gpReg('c', P_AU, 'UseWUServer', 'DWord', 1), gpReg('c', P_AU, 'AUOptions', 'DWord', 4)] }));
  add(W.newGpo('GPO-Serveurs-WSUS', { comment: 'Serveurs : WSUS, téléchargement et notification', ver: { c: 5, u: 0 }, status: 'UserSettingsDisabled',
    perms: [{ t: 'Authenticated Users', l: 'GpoRead' }, { t: 'GG-Serveurs-WSUS', l: 'GpoApply' }].concat(PERM_DEF().slice(1)),
    reg: [gpReg('c', P_WU, 'WUServer', 'String', 'http://SRV-WSUS01.aurora.local:8530'), gpReg('c', P_WU, 'WUStatusServer', 'String', 'http://SRV-WSUS01.aurora.local:8530'), gpReg('c', P_AU, 'UseWUServer', 'DWord', 1), gpReg('c', P_AU, 'AUOptions', 'DWord', 3)] }));
  add(W.newGpo('GPO-Utilisateurs-Bureau', { comment: 'Lecteur commun et écran de veille', ver: { c: 0, u: 7 }, status: 'ComputerSettingsDisabled',
    reg: [gpReg('u', U_DSK, 'ScreenSaveTimeOut', 'String', '900'), gpReg('u', U_DSK, 'ScreenSaverIsSecure', 'String', '1')],
    prefs: [{ kind: 'drive', letter: 'S', path: '\\\\SRV-FICHIERS01\\Commun', label: 'Commun', action: 'Mettre à jour', reconnect: true }] }));
  add(W.newGpo('GPO-Support-Lecteurs', { comment: 'Outils du Service Desk', ver: { c: 0, u: 3 }, status: 'ComputerSettingsDisabled',
    perms: [{ t: 'GG-Support', l: 'GpoApply' }].concat(PERM_DEF().slice(1)),
    prefs: [{ kind: 'drive', letter: 'T', path: '\\\\SRV-FICHIERS01\\Support', label: 'Outils support', action: 'Mettre à jour', reconnect: true }] }));
  add(W.newGpo('GPO-Caisses-Kiosque', { comment: 'Caisses : session verrouillée', ver: { c: 0, u: 4 },
    reg: [gpReg('u', U_EXP, 'NoControlPanel', 'DWord', 1), gpReg('u', U_EXP, 'NoRun', 'DWord', 1), gpReg('u', U_SYS, 'DisableRegistryTools', 'DWord', 1), gpReg('u', U_DSK, 'ScreenSaveTimeOut', 'String', '300')] }));
  return {
    gpos: g,
    links: [
      { gpo: 'Default Domain Policy', som: W.DN, on: true, enf: false, order: 1 },
      { gpo: 'Default Domain Controllers Policy', som: 'OU=Domain Controllers,DC=aurora,DC=local', on: true, enf: false, order: 1 },
      { gpo: 'GPO-Postes-Securite', som: OU('OU=Postes,OU=Aurora'), on: true, enf: false, order: 1 },
      { gpo: 'GPO-Postes-WSUS', som: OU('OU=Postes,OU=Aurora'), on: true, enf: false, order: 2 },
      { gpo: 'GPO-Serveurs-WSUS', som: OU('OU=Serveurs,OU=Aurora'), on: true, enf: false, order: 1 },
      { gpo: 'GPO-Utilisateurs-Bureau', som: OU('OU=Utilisateurs,OU=Aurora'), on: true, enf: false, order: 1 },
      { gpo: 'GPO-Support-Lecteurs', som: OU('OU=Utilisateurs,OU=Aurora'), on: true, enf: false, order: 2 },
      { gpo: 'GPO-Caisses-Kiosque', som: OU('OU=Boutique,OU=Postes,OU=Aurora'), on: true, enf: false, order: 1 },
    ],
    block: {},
    wmi: {
      'Windows 10 uniquement': { name: 'Windows 10 uniquement', desc: 'Créé en 2021 pour le déploiement de Windows 10', q: 'SELECT * FROM Win32_OperatingSystem WHERE Version LIKE "10.0.19%"', author: 'adm-jdupont@aurora.local' },
      'Postes de travail': { name: 'Postes de travail', desc: 'Tout système client (ProductType 1)', q: 'SELECT * FROM Win32_OperatingSystem WHERE ProductType = "1"', author: 'adm-ql01@aurora.local' },
    },
    store: false, backups: [],
  };
}
W.gpo = (L, name) => { const k = Object.keys(L.gp.gpos).find((x) => same(x, name)) || Object.keys(L.gp.gpos).find((x) => same(L.gp.gpos[x].id, String(name).replace(/[{}]/g, ''))); return k ? L.gp.gpos[k] : null; };
W.ouName = (dn) => (/^OU=([^,]+)/.exec(dn) || [])[1] || (same(dn, W.DN) ? 'aurora.local' : dn);
W.ouExists = (dn) => same(dn, W.DN) || W.OUS.some((o) => same(o[1], dn));
W.normDn = (dn) => { const s = String(dn).trim().replace(/\s*,\s*/g, ','); if (same(s, W.DN)) return W.DN; const o = W.OUS.find((x) => same(x[1], s)); return o ? o[1] : s; };
W.chain = (containerDn) => {
  const parts = containerDn.split(','), dc = parts.filter((p) => /^DC=/i.test(p)).join(',');
  const ous = parts.filter((p) => /^OU=/i.test(p));
  const out = [dc];
  for (let i = ous.length - 1; i >= 0; i--) out.push(ous.slice(i).join(',') + ',' + dc);
  return out.map(W.normDn);
};
W.containerOf = (p) => { const h = W.hostInfo(p); if (h) return h.ou; const u = W.user(p); return u ? W.USERS[u][1] : null; };
W.linksOf = (L, som) => L.gp.links.filter((k) => same(k.som, som)).sort((a, b) => a.order - b.order);
// Ordre de traitement (le dernier appliqué l'emporte) pour une chaîne de conteneurs (LSDOU, blocage, application forcée)
W.processing = (L, chain) => {
  let normal = []; const enforced = [];
  chain.forEach((som, depth) => {
    if (depth > 0 && L.gp.block[som]) normal = [];
    const links = W.linksOf(L, som).slice().reverse();
    for (const k of links) (k.enf ? enforced : normal).push({ k, som, depth });
  });
  enforced.sort((a, b) => b.depth - a.depth || b.k.order - a.k.order);
  return normal.concat(enforced);
};
W.hasSide = (g, side) => g.reg.some((r) => r.side === side) || (side === 'c' ? g.sec.length > 0 : g.prefs.length > 0);
W.sideOff = (g, side) => g.status === 'AllSettingsDisabled' || (side === 'c' ? g.status === 'ComputerSettingsDisabled' : g.status === 'UserSettingsDisabled');
const LEVELS = ['None', 'GpoRead', 'GpoApply', 'GpoEdit', 'GpoEditDeleteModifySecurity'];
W.LEVELS = LEVELS;
W.canRead = (g, set) => g.perms.some((p) => p.l !== 'None' && set.has(W.short(p.t)));
W.canApply = (g, set) => g.perms.some((p) => p.l === 'GpoApply' && set.has(W.short(p.t)));
// --- Filtres WMI : sous-ensemble WQL sur Win32_OperatingSystem
W.wqlProps = (host) => { const h = W.hostInfo(host); return { Version: h.version, BuildNumber: h.version.split('.')[2], ProductType: String(h.pt), Caption: h.caption, OSArchitecture: '64 bits' }; };
W.wql = (q, host) => {
  const m = /^\s*select\s+\*\s+from\s+(\w+)(?:\s+where\s+(.+))?\s*$/i.exec(q || '');
  if (!m) return { ok: false, err: 'Requête WQL non valide' };
  if (!same(m[1], 'Win32_OperatingSystem')) return { ok: false, err: 'Classe non prise en charge par ce filtre : ' + m[1] };
  if (!m[2]) return { ok: true, v: true };
  const props = W.wqlProps(host);
  const ors = m[2].split(/\s+or\s+/i);
  try {
    const v = ors.some((part) => part.split(/\s+and\s+/i).every((cond) => {
      const c = /^\s*(\w+)\s*(=|<>|!=|>=|<=|>|<|like)\s*(["'])(.*)\3\s*$/i.exec(cond) || /^\s*(\w+)\s*(=|<>|!=|>=|<=|>|<)\s*()(\d+)\s*$/i.exec(cond);
      if (!c) throw Error('Condition non reconnue : ' + cond.trim());
      const key = Object.keys(props).find((k) => same(k, c[1])); if (!key) throw Error('Propriété inconnue : ' + c[1]);
      const a = props[key], b = c[4], op = low(c[2]);
      if (op === 'like') return new RegExp('^' + b.split('%').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/_/g, '.')).join('.*') + '$', 'i').test(a);
      const num = /^\d+$/.test(a) && /^\d+$/.test(b), x = num ? Number(a) : a, y = num ? Number(b) : b;
      return op === '=' ? (num ? x === y : same(x, y)) : op === '<>' || op === '!=' ? !same(x, y) : op === '>=' ? x >= y : op === '<=' ? x <= y : op === '>' ? x > y : x < y;
    }));
    return { ok: true, v };
  } catch (e) { return { ok: false, err: e.message }; }
};
W.wmiPasses = (L, g, host) => { if (!g.wmi) return true; const f = L.gp.wmi[g.wmi]; if (!f) return true; const r = W.wql(f.q, host); return r.ok && r.v; };
// Évaluation d'un côté (ordinateur ou utilisateur) sur une liste de liaisons
function evaluate(L, list, side, principalSet, compSet, host) {
  const applied = [], denied = [], seen = new Map();
  for (const e of list) seen.set(e.k.gpo, e);
  const order = list.filter((e) => seen.get(e.k.gpo) === e);
  for (const e of order) {
    const g = L.gp.gpos[e.k.gpo]; if (!g) continue;
    let why = null;
    if (!e.k.on) why = 'Disabled (Link)';
    else if (W.sideOff(g, side)) why = 'Disabled (GPO)';
    else if (!W.hasSide(g, side)) why = 'Not Applied (Empty)';
    else if (!W.canRead(g, principalSet) || !W.canApply(g, principalSet)) why = 'Denied (Security)';
    else if (side === 'u' && !W.canRead(g, compSet)) why = 'Denied (Security)';
    else if (!W.wmiPasses(L, g, host)) why = 'Denied (WMI Filter)';
    if (why) denied.push({ n: g.name, why, som: e.som }); else applied.push({ n: g.name, som: e.som, enf: e.k.enf });
  }
  denied.push({ n: 'Local Group Policy', why: 'Not Applied (Empty)', som: 'Local' });
  return { applied, denied };
}
W.merge = (L, appliedList, side) => {
  const out = {};
  for (const a of appliedList) {
    const g = L.gp.gpos[a.n]; if (!g) continue;
    for (const r of g.reg.filter((x) => x.side === side)) out[r.key + '|' + r.val] = { key: r.key, val: r.val, value: r.value, type: r.type, gpo: g.name };
    if (side === 'u') for (const p of g.prefs) out['drive|' + p.letter] = { key: 'drive', val: p.letter, value: p.path, gpo: g.name };
  }
  return out;
};
W.rsop = (L, host, user, tokenSet) => {
  const h = W.hostInfo(host);
  const compSet = tokenSet || W.groupsOf(L, h.name);
  const cList = W.processing(L, W.chain(h.ou));
  const c = evaluate(L, cList, 'c', compSet, compSet, h.name);
  c.set = W.merge(L, c.applied, 'c');
  let u = null;
  if (user) {
    const uSet = W.groupsOf(L, user);
    const mode = (c.set[P_SYS + '|UserPolicyMode'] || {}).value;
    let uList = W.processing(L, W.chain(W.containerOf(user)));
    if (mode === 2) uList = cList;
    else if (mode === 1) uList = uList.concat(cList);
    u = evaluate(L, uList, 'u', uSet, compSet, h.name);
    u.set = W.merge(L, u.applied, 'u');
    u.user = W.user(user); u.loopback = mode || 0;
  }
  return { host: h.name, c, u };
};
W.gpupdate = (L, host, target = 'both', how = 'local') => {
  const h = W.hostInfo(host); if (!h) return null;
  const prev = L.applied[h.name] || {};
  const r = W.rsop(L, h.name, h.user, W.token(L, h.name));
  const rec = { at: L.clock, c: target === 'user' ? prev.c : r.c, u: target === 'computer' ? prev.u : r.u, how };
  L.applied[h.name] = rec;
  return rec;
};
W.appliedHas = (L, host, gpo, side = 'c') => !!(L.applied[W.host(host)]?.[side]?.applied || []).some((a) => same(a.n, gpo));
W.ousUnder = (dn) => W.OUS.filter((o) => same(o[1], dn) || low(o[1]).endsWith(',' + low(dn))).map((o) => o[1]);
W.hostsUnder = (dn) => Object.keys(W.HOSTS).filter((k) => same(W.HOSTS[k][4], dn) || low(W.HOSTS[k][4]).endsWith(',' + low(dn)) || same(dn, W.DN));
W.bump = (L, g, side) => { g.ver[side] += 1; g.modified = W.us(W.date(L)); };
W.setReg = (L, g, side, key, val, type, value) => {
  const i = g.reg.findIndex((r) => r.side === side && same(r.key, key) && same(r.val, val));
  const r = gpReg(side, key, val, type, value);
  if (i >= 0) g.reg[i] = r; else g.reg.push(r);
  W.bump(L, g, side);
};
W.delReg = (L, g, side, key, val) => {
  const before = g.reg.length;
  g.reg = g.reg.filter((r) => !(r.side === side && same(r.key, key) && (val == null || same(r.val, val))));
  if (g.reg.length !== before) W.bump(L, g, side);
  return before - g.reg.length;
};
// État d'un paramètre d'administration dans une GPO : 'Activé', 'Désactivé', 'Non configuré'
W.admxState = (g, a) => {
  const r = g.reg.find((x) => x.side === a.side && same(x.key, a.key) && same(x.val, a.val));
  if (!r) return { state: 'Non configuré' };
  if (a.off != null && String(r.value) === String(a.off) && String(a.off) !== String(a.on)) return { state: 'Désactivé', value: r.value };
  return { state: 'Activé', value: r.value };
};
W.setAdmx = (L, g, a, state, value) => {
  W.delReg(L, g, a.side, a.key, a.val);
  for (const [k, v] of a.extra || []) W.delReg(L, g, a.side, k, v);
  if (state === 'Activé') {
    W.setReg(L, g, a.side, a.key, a.val, a.type, value != null ? value : a.on);
    for (const [k, v, t, x] of a.extra || []) W.setReg(L, g, a.side, k, v, t || 'String', x != null ? x : (value != null ? value : a.on));
  } else if (state === 'Désactivé') {
    if (a.off == null) { W.bump(L, g, a.side); return; }
    W.setReg(L, g, a.side, a.key, a.val, a.type, a.off);
  } else W.bump(L, g, a.side);
};
W.linkGpo = (L, name, som, opts = {}) => {
  const g = W.gpo(L, name); need(g, 'GPO not found');
  som = W.normDn(som); need(W.ouExists(som), 'The specified container does not exist');
  need(!L.gp.links.some((k) => same(k.gpo, g.name) && same(k.som, som)), 'The GPO named \'' + g.name + '\' is already linked to a Scope of Management with Path \'' + som + '\'.');
  const list = W.linksOf(L, som);
  let order = opts.order || list.length + 1;
  for (const k of list) if (k.order >= order) k.order++;
  const k = { gpo: g.name, som, on: opts.on !== false, enf: !!opts.enf, order };
  L.gp.links.push(k);
  W.renumber(L, som);
  return k;
};
W.renumber = (L, som) => W.linksOf(L, som).forEach((k, i) => { k.order = i + 1; });
W.unlink = (L, name, som) => {
  const i = L.gp.links.findIndex((k) => same(k.gpo, name) && same(k.som, W.normDn(som)));
  need(i >= 0, 'The GPO is not linked to the specified Scope of Management.');
  L.gp.links.splice(i, 1); W.renumber(L, W.normDn(som));
};
W.setPerm = (L, g, trustee, level, replace) => {
  const t = W.short(trustee);
  const i = g.perms.findIndex((p) => same(W.short(p.t), t));
  if (level === 'None') { if (i >= 0) g.perms.splice(i, 1); return; }
  if (i >= 0) {
    if (!replace && LEVELS.indexOf(g.perms[i].l) >= LEVELS.indexOf(level)) return 'exists';
    g.perms[i].l = level;
  } else g.perms.push({ t, l: level });
};
W.principalExists = (L, t) => { const s = W.short(t); return s in W.WELLKNOWN || !!W.user(s) || !!W.host(s) || s in L.ad.groups || ['Domain Computers', 'Domain Users', 'Domain Controllers', 'Enterprise Admins'].includes(s); };

// ---------------------------------------------------------------- fichiers : NTFS, SMB, FSRM, VSS
const R = { R: 1, X: 2, W: 4, D: 8, P: 16, O: 32, AD: 64, WD: 128 };
W.R = R;
W.MASK = { F: 255, M: 1 | 2 | 4 | 8 | 64 | 128, RX: 3, R: 1, W: 4 | 64 | 128, AD: 64, WD: 128 };
W.maskName = (m) => (m === 255 ? 'F' : m === W.MASK.M ? 'M' : m === 3 ? 'RX' : m === 1 ? 'R' : m === W.MASK.W ? 'W' : m === 64 ? 'AD' : m === 128 ? 'WD' : 'S');
W.rightsName = (m) => ({ F: 'FullControl', M: 'Modify, Synchronize', RX: 'ReadAndExecute, Synchronize', R: 'Read, Synchronize', W: 'Write, Synchronize', AD: 'AppendData', WD: 'CreateFiles' }[W.maskName(m)] || 'Synchronize');
W.rightsFr = (m) => ({ F: 'Contrôle total', M: 'Modification', RX: 'Lecture et exécution', R: 'Lecture', W: 'Écriture', AD: 'Création de dossiers / ajout de données', WD: 'Création de fichiers / écriture de données' }[W.maskName(m)] || 'Spéciales');
const ace = (p, m, o = {}) => Object.assign({ p, m, t: 'A', oi: true, ci: true, io: false }, o);
function volRoot() {
  return [ace('BUILTIN\\Administrators', 255), ace('NT AUTHORITY\\SYSTEM', 255), ace('CREATOR OWNER', 255, { io: true }),
    ace('BUILTIN\\Users', 3), ace('BUILTIN\\Users', 64, { oi: false }), ace('BUILTIN\\Users', 128, { oi: false, io: true })];
}
// Fichiers du dossier Commun (jeu généré, graine fixe) : base du calcul du quota de transit DFS-R
W.communFiles = () => {
  let s = 20261217;
  const r = (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n; };
  const kinds = [['resume-match-j', '.mp4', 380, 920], ['plan-evacuation-tribune-', '.pdf', 4, 30], ['presentation-partenaires-', '.pptx', 40, 210], ['photos-boutique-', '.zip', 120, 640], ['planning-stadiers-s', '.xlsx', 1, 6], ['charte-graphique-v', '.pdf', 18, 60]];
  const out = [];
  for (let i = 0; i < 46; i++) {
    const k = kinds[i % kinds.length];
    out.push({ name: k[0] + (i + 3) + k[1], len: (k[2] + r(k[3] - k[2])) * 1048576 + r(1048576), day: 1 + r(16), min: r(1440) });
  }
  return out;
};
W.largest32 = () => W.communFiles().map((f) => f.len).sort((a, b) => b - a).slice(0, 32).reduce((a, b) => a + b, 0);
function baseFs() {
  const dir = (aces = [], o = {}) => Object.assign({ aces, prot: false, owner: 'BUILTIN\\Administrators' }, o);
  const f1 = {
    vols: { 'C:': { size: 127 * W.GB, used: 31 * W.GB }, 'D:': { size: 500 * W.GB, used: 212 * W.GB } },
    vss: { 'D:': { max: null, shadows: [] }, 'C:': { max: null, shadows: [] } },
    dirs: {
      'D:\\': dir(volRoot(), { prot: true }),
      'D:\\Partages': dir(),
      'D:\\Partages\\Commun': dir([ace('AURORA\\DL-Commun-Modif', W.MASK.M)]),
      'D:\\Partages\\Compta': dir([ace('AURORA\\GG-Compta', W.MASK.M)]),
      'D:\\Partages\\Compta\\Factures': dir(),
      'D:\\Partages\\Compta\\Budget-2027': dir(),
      'D:\\Partages\\Direction': dir([ace('BUILTIN\\Administrators', 255), ace('NT AUTHORITY\\SYSTEM', 255), ace('AURORA\\DL-Direction-Modif', W.MASK.M)], { prot: true }),
      'D:\\Partages\\RH': dir([ace('BUILTIN\\Administrators', 255), ace('NT AUTHORITY\\SYSTEM', 255), ace('AURORA\\DL-RH-Modif', W.MASK.M)], { prot: true }),
      'D:\\Partages\\Support': dir([ace('AURORA\\GG-Support', W.MASK.M)]),
      'C:\\': dir(volRoot(), { prot: true }),
      'C:\\DFSRoots': dir(),
    },
    shares: {
      Commun: { path: 'D:\\Partages\\Commun', desc: 'Espace commun', abe: false, cache: 'Manual', acc: [{ a: 'Everyone', r: 'Full' }] },
      Compta: { path: 'D:\\Partages\\Compta', desc: 'Comptabilité', abe: false, cache: 'Manual', acc: [{ a: 'Everyone', r: 'Read' }] },
      Services: { path: 'D:\\Partages', desc: 'Dossiers des services', abe: false, cache: 'Manual', acc: [{ a: 'Authenticated Users', r: 'Change' }] },
      Support: { path: 'D:\\Partages\\Support', desc: 'Outils du Service Desk', abe: false, cache: 'None', acc: [{ a: 'Authenticated Users', r: 'Change' }] },
    },
    usage: { 'D:\\Partages\\Commun': W.communFiles().reduce((a, f) => a + f.len, 0), 'D:\\Partages\\Compta': 15 * W.GB + 312 * W.MB, 'D:\\Partages\\Direction': 2 * W.GB, 'D:\\Partages\\RH': 6 * W.GB, 'D:\\Partages\\Support': 9 * W.GB },
    fsrm: { quotas: [], screens: [], groups: copy(W.FGROUPS) },
  };
  const f2 = {
    vols: { 'C:': { size: 127 * W.GB, used: 24 * W.GB }, 'D:': { size: 300 * W.GB, used: 8 * W.GB } },
    vss: { 'D:': { max: null, shadows: [] }, 'C:': { max: null, shadows: [] } },
    dirs: { 'D:\\': dir(volRoot(), { prot: true }), 'D:\\Partages': dir(), 'D:\\Partages\\Commun': dir([ace('AURORA\\DL-Commun-Modif', W.MASK.M)]), 'C:\\': dir(volRoot(), { prot: true }), 'C:\\DFSRoots': dir() },
    shares: {}, usage: {}, fsrm: { quotas: [], screens: [], groups: copy(W.FGROUPS) },
  };
  return { 'SRV-FICHIERS01': f1, 'SRV-FICHIERS02': f2 };
}
W.FGROUPS = {
  'Fichiers exécutables': ['*.bat', '*.cmd', '*.com', '*.cpl', '*.exe', '*.inf', '*.js', '*.jse', '*.msh', '*.msi', '*.msp', '*.ocx', '*.pif', '*.pl', '*.scr', '*.vb', '*.vbs', '*.wsf', '*.wsh'],
  'Fichiers audio et vidéo': ['*.aac', '*.avi', '*.flac', '*.m4a', '*.mkv', '*.mov', '*.mp3', '*.mp4', '*.mpeg', '*.wav', '*.wma', '*.wmv'],
  'Fichiers compressés': ['*.7z', '*.cab', '*.gz', '*.rar', '*.tar', '*.zip'],
  'Fichiers temporaires': ['*.tmp', '~*'],
};
W.QTEMPLATES = [
  ['Limite de 100 Mo', 100 * W.MB, false], ['Limite de 200 Mo avec rapport à l’utilisateur', 200 * W.MB, false],
  ['Limite de 200 Mo avec extension de 50 Mo', 200 * W.MB, false], ['Analyser un volume de 200 Go', 200 * W.GB, true],
  ['Analyser un partage de 500 Mo', 500 * W.MB, true], ['Limite de 2 Go', 2 * W.GB, false], ['Limite de 10 Go', 10 * W.GB, false],
];
W.fs = (L, host) => L.fs[W.host(host)] || null;
W.normPath = (p) => { let s = String(p).replace(/\//g, '\\').replace(/\\+$/, ''); if (/^[a-z]:$/i.test(s)) s += '\\'; return s.replace(/^([a-z]):/, (m, d) => d.toUpperCase() + ':'); };
W.dirKey = (fs, p) => { const n = W.normPath(p); return Object.keys(fs.dirs).find((k) => same(k, n)) || null; };
W.parentOf = (p) => { const s = W.normPath(p); if (/^[A-Z]:\\$/.test(s)) return null; const i = s.lastIndexOf('\\'); const par = s.slice(0, i); return /^[A-Z]:$/.test(par) ? par + '\\' : par; };
// ACE effectives d'un dossier : explicites puis héritées (parent d'abord), au format canonique
W.acl = (fs, p) => {
  const k = W.dirKey(fs, p); if (!k) return null;
  const d = fs.dirs[k];
  const own = d.aces.map((a) => Object.assign({}, a, { inh: false }));
  if (d.prot) return own;
  const par = W.parentOf(k); if (!par) return own;
  const up = (W.acl(fs, par) || []).filter((a) => a.ci).map((a) => Object.assign({}, a, { inh: true, io: false }));
  return own.concat(up);
};
W.applies = (a) => !a.io;
// Droits NTFS effectifs d'un principal sur un dossier (ordre canonique : refus explicites, autorisations explicites, puis hérités)
W.ntfs = (L, host, p, principal) => {
  const fs = W.fs(L, host); const list = W.acl(fs, p); if (!list) return 0;
  const set = W.groupsOf(L, principal);
  const mine = list.filter((a) => W.applies(a) && set.has(W.short(a.p)));
  const ordered = [...mine.filter((a) => !a.inh && a.t === 'D'), ...mine.filter((a) => !a.inh && a.t === 'A'), ...mine.filter((a) => a.inh && a.t === 'D'), ...mine.filter((a) => a.inh && a.t === 'A')];
  let granted = 0, denied = 0;
  for (const a of ordered) { if (a.t === 'D') denied |= a.m & ~granted; else granted |= a.m & ~denied; }
  return granted & ~denied;
};
W.SHARE = { Read: 3, Change: W.MASK.M, Full: 255 };
W.shareMask = (L, host, name, principal) => {
  const s = W.share(L, host, name); if (!s) return 0;
  const set = W.groupsOf(L, principal); let g = 0, d = 0;
  for (const a of s.acc) if (set.has(W.short(a.a))) { if (a.deny) d |= W.SHARE[a.r]; else g |= W.SHARE[a.r]; }
  return g & ~d;
};
W.share = (L, host, name) => { const fs = W.fs(L, host); if (!fs) return null; const k = Object.keys(fs.shares).find((x) => same(x, name)); return k ? Object.assign({ name: k }, fs.shares[k]) : null; };
W.shareKey = (L, host, name) => Object.keys(W.fs(L, host).shares).find((x) => same(x, name));
// Accès effectif par le réseau : intersection partage ∩ NTFS
W.effective = (L, host, shareName, sub, principal) => {
  const s = W.share(L, host, shareName); if (!s) return 0;
  const path = sub ? s.path + '\\' + sub : s.path;
  return W.shareMask(L, host, shareName, principal) & W.ntfs(L, host, path, principal);
};
W.canWrite = (m) => (m & 4) === 4 && (m & 8) === 8;
W.canReadM = (m) => (m & 1) === 1;
W.children = (fs, p) => { const n = W.normPath(p); return Object.keys(fs.dirs).filter((k) => same(W.parentOf(k) || '', n)); };
// Ce que voit un utilisateur en ouvrant un partage (énumération basée sur l'accès)
W.listing = (L, host, shareName, principal) => {
  const s = W.share(L, host, shareName); const fs = W.fs(L, host);
  return W.children(fs, s.path).filter((k) => !s.abe || W.canReadM(W.ntfs(L, host, k, principal))).map((k) => k.slice(k.lastIndexOf('\\') + 1));
};
W.quota = (L, host, p) => (W.fs(L, host).fsrm.quotas.find((q) => same(q.path, W.normPath(p))) || null);
W.usage = (L, host, p) => { const fs = W.fs(L, host); const n = W.normPath(p); return Object.entries(fs.usage).filter(([k]) => same(k, n) || low(k).startsWith(low(n) + '\\')).reduce((a, [, v]) => a + v, 0); };
W.screened = (L, host, p, file) => {
  const fs = W.fs(L, host); const n = W.normPath(p);
  return fs.fsrm.screens.filter((s) => s.active && (same(s.path, n) || low(n).startsWith(low(s.path) + '\\')))
    .some((s) => s.groups.some((g) => (fs.fsrm.groups[g] || []).some((pat) => new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i').test(file))));
};
W.vss = (L, host, vol) => W.fs(L, host).vss[W.normPath(vol).slice(0, 2)];

// ---------------------------------------------------------------- DFS
W.unc = (p) => String(p).replace(/\//g, '\\').replace(/\\+$/, '');
W.parseUnc = (p) => { const m = /^\\\\([^\\]+)\\([^\\]+)(?:\\(.*))?$/.exec(W.unc(p)); return m ? { server: m[1], share: m[2], rest: m[3] || '' } : null; };
W.uncOk = (L, p) => {
  const u = W.parseUnc(p); if (!u) return false;
  const h = W.host(u.server); if (!h || !L.fs[h]) return false;
  return !!W.share(L, h, u.share);
};
W.dfsRoot = (L, p) => { const k = Object.keys(L.dfsn.roots).find((x) => same(x, W.unc(p))); return k ? Object.assign({ path: k }, L.dfsn.roots[k]) : null; };
W.dfsFolder = (L, p) => { const k = Object.keys(L.dfsn.folders).find((x) => same(x, W.unc(p))); return k ? Object.assign({ path: k }, L.dfsn.folders[k]) : null; };
W.siteOf = (host) => (W.hostInfo(host) || {}).site || 'Siege';
// Liste de référence remise à un client (coût le plus faible : même site d'abord)
W.referral = (L, path, client) => {
  const f = W.dfsFolder(L, path) || W.dfsRoot(L, path); if (!f) return [];
  const site = W.siteOf(client);
  const cls = { GlobalHigh: 0, SiteCostHigh: 1, SiteCostNormal: 2, SiteCostLow: 3, GlobalLow: 4 };
  return f.targets.filter((t) => t.state === 'Online' && W.uncOk(L, t.path)).map((t) => {
    const srv = W.host(W.parseUnc(t.path).server);
    const insite = W.siteOf(srv) === site;
    return { t, srv, insite, k: [cls[t.cls || 'SiteCostNormal'] === 0 ? 0 : cls[t.cls || 'SiteCostNormal'] === 4 ? 4 : insite ? 1 : 2, cls[t.cls || 'SiteCostNormal']] };
  }).sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1]).map((x) => Object.assign({ server: x.srv, insite: x.insite }, x.t));
};
W.dfsrGroup = (L, n) => { const k = Object.keys(L.dfsr).find((x) => same(x, n)); return k ? L.dfsr[k] : null; };
W.dfsrState = (L, g, folder, member) => {
  const m = g.memb[member + '|' + folder];
  if (!m || !m.path || !g.polled.includes(member)) return 'Uninitialized';
  if (!W.feature(L, member, 'FS-DFS-Replication')) return 'Uninitialized';
  if (m.primary) return 'Normal';
  const prim = g.members.find((x) => g.memb[x + '|' + folder]?.primary);
  if (!prim || W.dfsrState(L, g, folder, prim) !== 'Normal') return 'Waiting';
  if (!g.conns.some((c) => c.src === prim && c.dst === member && c.on)) return 'Waiting';
  return 'Normal';
};
W.backlog = (L, g, folder, src, dst) => {
  const s = W.dfsrState(L, g, folder, src), d = W.dfsrState(L, g, folder, dst);
  if (s === 'Normal' && d === 'Normal') return 0;
  return W.communFiles().length + 7;
};

// ---------------------------------------------------------------- rôles et fonctionnalités, services
// nom : [nom affiché, profondeur, parent]
W.FEATURES = [
  ['AD-Domain-Services', 'Active Directory Domain Services', 0], ['DHCP', 'DHCP Server', 0], ['DNS', 'DNS Server', 0],
  ['FileAndStorage-Services', 'File and Storage Services', 0], ['File-Services', 'File and iSCSI Services', 1], ['FS-FileServer', 'File Server', 2],
  ['FS-DFS-Namespace', 'DFS Namespaces', 2], ['FS-DFS-Replication', 'DFS Replication', 2], ['FS-Resource-Manager', 'File Server Resource Manager', 2],
  ['FS-VSS-Agent', 'File Server VSS Agent Service', 2], ['Storage-Services', 'Storage Services', 1], ['UpdateServices', 'Windows Server Update Services', 0],
  ['UpdateServices-WidDB', 'WID Connectivity', 1], ['UpdateServices-Services', 'WSUS Services', 1], ['Web-Server', 'Web Server (IIS)', 0],
  ['GPMC', 'Group Policy Management', 0], ['RSAT', 'Remote Server Administration Tools', 0], ['RSAT-DFS-Mgmt-Con', 'DFS Management Tools', 2],
  ['RSAT-DHCP', 'DHCP Server Tools', 2], ['RSAT-DNS-Server', 'DNS Server Tools', 2], ['RSAT-FSRM-Mgmt', 'File Server Resource Manager Tools', 2],
  ['UpdateServices-RSAT', 'Windows Server Update Services Tools', 2], ['Windows-Server-Backup', 'Windows Server Backup', 0], ['SMB1Protocol', 'SMB 1.0/CIFS File Sharing Support', 0],
  ['Telnet-Client', 'Telnet Client', 0], ['Windows-Defender', 'Microsoft Defender Antivirus', 0],
];
W.TOOLS = { 'FS-DFS-Namespace': 'RSAT-DFS-Mgmt-Con', 'FS-DFS-Replication': 'RSAT-DFS-Mgmt-Con', DHCP: 'RSAT-DHCP', DNS: 'RSAT-DNS-Server', 'FS-Resource-Manager': 'RSAT-FSRM-Mgmt', UpdateServices: 'UpdateServices-RSAT' };
function baseFeatures() {
  const common = ['FileAndStorage-Services', 'Storage-Services', 'Windows-Defender'];
  const dc = common.concat(['AD-Domain-Services', 'DNS', 'DHCP', 'File-Services', 'FS-FileServer', 'GPMC', 'RSAT', 'RSAT-DHCP', 'RSAT-DNS-Server', 'FS-DFS-Replication']);
  return {
    'SRV-AD01': dc.slice(), 'SRV-AD02': dc.slice(),
    'SRV-FICHIERS01': common.concat(['File-Services', 'FS-FileServer', 'FS-DFS-Namespace', 'FS-DFS-Replication', 'FS-Resource-Manager', 'FS-VSS-Agent', 'RSAT', 'RSAT-DFS-Mgmt-Con', 'RSAT-FSRM-Mgmt', 'Windows-Server-Backup']),
    'SRV-FICHIERS02': common.concat(['File-Services', 'FS-FileServer', 'FS-Resource-Manager', 'RSAT', 'RSAT-FSRM-Mgmt']),
    'SRV-WSUS01': common.concat(['UpdateServices', 'UpdateServices-WidDB', 'UpdateServices-Services', 'Web-Server', 'RSAT', 'UpdateServices-RSAT', 'File-Services', 'FS-FileServer']),
  };
}
W.feature = (L, host, f) => (L.feat[W.host(host)] || []).some((x) => same(x, f));
W.SVC = {
  DNS: ['DNS Server', ['SRV-AD01', 'SRV-AD02']], DHCPServer: ['DHCP Server', ['SRV-AD01', 'SRV-AD02']], NTDS: ['Active Directory Domain Services', ['SRV-AD01', 'SRV-AD02']],
  Netlogon: ['Netlogon', null], DFSR: ['DFS Replication', ['SRV-AD01', 'SRV-AD02', 'SRV-FICHIERS01', 'SRV-FICHIERS02']], Dfs: ['DFS Namespace', ['SRV-FICHIERS01', 'SRV-FICHIERS02']],
  LanmanServer: ['Server', null], LanmanWorkstation: ['Workstation', null], W32Time: ['Windows Time', null], gpsvc: ['Group Policy Client', null],
  SrmSvc: ['File Server Resource Manager', ['SRV-FICHIERS01', 'SRV-FICHIERS02']], VSS: ['Volume Shadow Copy', null], WsusService: ['WSUS Service', ['SRV-WSUS01']],
  W3SVC: ['World Wide Web Publishing Service', ['SRV-WSUS01']], himds: ['Azure Hybrid Instance Metadata Service', ['SRV-FICHIERS01', 'SRV-FICHIERS02', 'SRV-WSUS01']], WinRM: ['Windows Remote Management (WS-Management)', null],
};
W.svcExists = (host, name) => { const k = Object.keys(W.SVC).find((x) => same(x, name)); if (!k) return null; const on = W.SVC[k][1]; return !on || on.includes(W.host(host)) ? k : null; };
W.svcState = (L, host, k) => {
  const h = W.host(host);
  if (k === 'DHCPServer') return L.dhcp[h]?.svc || 'Stopped';
  if (k === 'Dfs') return W.feature(L, h, 'FS-DFS-Namespace') ? 'Running' : 'Stopped';
  if (k === 'DFSR') return W.feature(L, h, 'FS-DFS-Replication') ? 'Running' : 'Stopped';
  if (k === 'VSS') return 'Stopped';
  return (L.svc[h] && L.svc[h][k]) || 'Running';
};

// ---------------------------------------------------------------- WSUS, Arc, pare-feu
// [KB, titre, classification, produit, remplacée par, besoin pilote]
W.UPDATES = [
  ['KB5070881', '2025-10 Mise à jour hors bande pour Windows Server 2019 (KB5070881)', 'Security Updates', 'Windows Server 2019', '', true],
  ['KB5072033', '2026-12 Mise à jour cumulative pour Microsoft server operating system version 24H2 pour systèmes x64 (KB5072033)', 'Security Updates', 'Microsoft Server operating system-24H2', '', true],
  ['KB5068861', '2026-11 Mise à jour cumulative pour Microsoft server operating system version 24H2 pour systèmes x64 (KB5068861)', 'Security Updates', 'Microsoft Server operating system-24H2', 'KB5072033', true],
  ['KB5066835', '2026-10 Mise à jour cumulative pour Microsoft server operating system version 24H2 pour systèmes x64 (KB5066835)', 'Security Updates', 'Microsoft Server operating system-24H2', 'KB5072033', true],
  ['KB5072061', '2026-12 Mise à jour cumulative pour Windows Server 2019 pour systèmes x64 (KB5072061)', 'Security Updates', 'Windows Server 2019', '', true],
  ['KB5068791', '2026-11 Mise à jour cumulative pour Windows Server 2019 pour systèmes x64 (KB5068791)', 'Security Updates', 'Windows Server 2019', 'KB5072061', true],
  ['KB5071999', '2026-12 Mise à jour de la pile de maintenance pour Windows Server 2019 (KB5071999)', 'Critical Updates', 'Windows Server 2019', '', true],
  ['KB5072540', '2026-12 Mise à jour cumulative de .NET Framework 3.5 et 4.8.1 pour Microsoft server operating system version 24H2 (KB5072540)', 'Security Updates', 'Microsoft Server operating system-24H2', '', true],
  ['KB890830', 'Outil de suppression de logiciels malveillants Windows x64 - v5.143 (KB890830)', 'Updates', 'Windows Server 2019', '', true],
  ['KB2267602', 'Mise à jour de l’intelligence de sécurité pour Microsoft Defender Antivirus - KB2267602 (version 1.441.211.0)', 'Definition Updates', 'Microsoft Defender Antivirus', '', true],
  ['KB5065432', '2026-09 Mise à jour cumulative pour Windows 11 Version 24H2 pour systèmes x64 (KB5065432)', 'Security Updates', 'Windows 11', 'KB5072043', false],
  ['KB5072043', '2026-12 Mise à jour cumulative pour Windows 11 Version 24H2 pour systèmes x64 (KB5072043)', 'Security Updates', 'Windows 11', '', false],
  ['KB5034439', '2024-01 Mise à jour de sécurité pour Windows Server 2022 (KB5034439)', 'Security Updates', 'Microsoft Server operating system-21H2', '', false],
  ['KB5062553', 'Pilote Intel - Network - 29.4.0.3', 'Drivers', 'Windows Server 2019', '', false],
];
W.WSUS_CLASS = { Critical: 'Critical Updates', Security: 'Security Updates' };
function baseWsus() {
  return {
    groups: ['Tous les ordinateurs', 'Ordinateurs non attribués', 'Serveurs-Pilote', 'Serveurs-Prod', 'Postes'],
    computers: [
      ['srv-fichiers01.aurora.local', 'Serveurs-Pilote', '10.0.26100.7171'], ['srv-fichiers02.aurora.local', 'Serveurs-Pilote', '10.0.26100.7171'],
      ['srv-wsus01.aurora.local', 'Serveurs-Prod', '10.0.17763.7919'], ['srv-ad01.aurora.local', 'Serveurs-Prod', '10.0.26100.7171'],
      ['srv-ad02.aurora.local', 'Serveurs-Prod', '10.0.26100.7171'], ['pc-lea.aurora.local', 'Postes', '10.0.26200.7462'],
      ['pc-stade07.aurora.local', 'Postes', '10.0.26100.7462'], ['srv-impression.aurora.local', 'Ordinateurs non attribués', '10.0.14393.8519', 211],
      ['pc-accueil02.aurora.local', 'Postes', '10.0.19045.6456', 97],
    ].map(([name, group, ver, stale]) => ({ name, group, ver, last: stale || 0 })),
    updates: W.UPDATES.map(([kb, title, cls, prod, by, pilot]) => ({ kb, title, cls, prod, by, pilot, approvals: {}, declined: false, expired: false })),
    obsolete: 1873, content: 61.4, cleaned: false, sync: '12/17/2026 2:01:47 AM',
  };
}
W.wsusUpdate = (L, kb) => L.wsus.updates.find((u) => same(u.kb, kb));
W.FW = () => [
  { name: 'WSUS-8530-8531', display: 'WSUS (HTTP/HTTPS) - Entrant', enabled: true, dir: 'Inbound', action: 'Allow', proto: 'TCP', ports: ['8530', '8531'], remote: ['Any'], group: 'Windows Server Update Services' },
  { name: 'FPS-SMB-In-TCP', display: 'File and Printer Sharing (SMB-In)', enabled: true, dir: 'Inbound', action: 'Allow', proto: 'TCP', ports: ['445'], remote: ['Any'], group: 'File and Printer Sharing' },
  { name: 'RemoteEventLogSvc-In-TCP', display: 'Remote Event Log Management (RPC)', enabled: true, dir: 'Inbound', action: 'Allow', proto: 'TCP', ports: ['RPC'], remote: ['LocalSubnet'], group: 'Remote Event Log Management' },
  { name: 'WINRM-HTTP-In-TCP', display: 'Windows Remote Management (HTTP-In)', enabled: true, dir: 'Inbound', action: 'Allow', proto: 'TCP', ports: ['5985'], remote: ['10.10.20.0/24'], group: 'Windows Remote Management' },
];
W.inCidr = (ip, cidr) => { if (cidr === 'Any') return true; const [n, b] = cidr.split('/'); if (!b) return ip === n; const m = b === '0' ? 0 : (~0 << (32 - Number(b))) >>> 0; return ((W.ip2n(ip) & m) >>> 0) === ((W.ip2n(n) & m) >>> 0); };
W.reachable = (L, host, port, fromIp) => {
  const rules = (L.fw[W.host(host)] || []).filter((r) => r.enabled && r.dir === 'Inbound' && r.action === 'Allow' && r.ports.includes(String(port)));
  return rules.some((r) => r.remote.some((c) => W.inCidr(fromIp, c)));
};

// ---------------------------------------------------------------- journaux d'événements dérivés de l'état
W.events = (L, host, log) => {
  const h = W.host(host), d = W.date(L), out = [];
  const ev = (id, level, provider, msg, back = 0) => out.push({ TimeCreated: W.us(new Date(d.getTime() - back * 1000)), Id: id, LevelDisplayName: level, ProviderName: provider, Message: msg });
  const l = low(log);
  if (l === 'system') {
    if (W.isDC(h) && !W.dcRegistered(L, h)) ev(5774, 'Error', 'NETLOGON', 'The dynamic registration of the DNS record \'_ldap._tcp.dc._msdcs.aurora.local. 600 IN SRV 0 100 389 ' + low(h) + '.aurora.local.\' failed on the following DNS server: 127.0.0.1. DNS server error status: DNS_ERROR_RCODE_SERVER_FAILURE.', 7200);
    if (L.dhcp[h] && L.dhcp[h].svc !== 'Running') ev(7036, 'Information', 'Service Control Manager', 'The DHCP Server service entered the stopped state.', 5400);
    ev(7036, 'Information', 'Service Control Manager', 'The Windows Modules Installer service entered the running state.', 3600);
  } else if (l === 'microsoft-windows-groupprolicy/operational' || l === 'microsoft-windows-grouppolicy/operational') {
    const a = L.applied[h];
    if (a) {
      ev(8001, 'Information', 'Microsoft-Windows-GroupPolicy', 'Completed periodic policy processing for computer AURORA\\' + h + '$ in 2 seconds.', 60);
      ev(5313, 'Information', 'Microsoft-Windows-GroupPolicy', 'The following Group Policy objects were not applicable as they were filtered out : ' + a.c.denied.map((x) => x.n + ' ' + x.why).join(' ; '), 62);
      ev(5312, 'Information', 'Microsoft-Windows-GroupPolicy', 'The following Group Policy objects were found (in order of precedence) for computer AURORA\\' + h + '$ : ' + a.c.applied.map((x) => x.n).reverse().join(', '), 63);
      ev(4004, 'Information', 'Microsoft-Windows-GroupPolicy', 'Starting computer manual processing policy for computer AURORA\\' + h + '$.', 65);
    }
  } else if (l === 'dfs replication') {
    for (const [gn, g] of Object.entries(L.dfsr)) for (const fo of Object.keys(g.folders)) {
      if (!g.members.includes(h)) continue;
      const st = W.dfsrState(L, g, fo, h), m = g.memb[h + '|' + fo] || {};
      if (st === 'Normal' && m.primary) ev(4112, 'Information', 'DFSR', 'The DFS Replication service successfully initialized the replicated folder at local path ' + m.path + '. This member is the designated primary member for this replicated folder. Replication group: ' + gn + '.', 120);
      else if (st === 'Normal') ev(4104, 'Information', 'DFSR', 'The DFS Replication service successfully finished initial replication on the replicated folder at local path ' + m.path + '. Replication group: ' + gn + '.', 90);
      else if (st === 'Waiting') ev(4102, 'Warning', 'DFSR', 'The DFS Replication service initialized the replicated folder at local path ' + m.path + ' and is waiting to perform initial replication. The replicated folder will remain in this state until it has received replicated data, directly or indirectly, from the designated primary member. Replication group: ' + gn + '.', 300);
      if (m.staging && m.staging * W.MB < W.largest32() && st === 'Normal') ev(4202, 'Warning', 'DFSR', 'The DFS Replication service has detected that the staging space in use for the replicated folder at local path ' + m.path + ' is above the high watermark.', 30);
    }
  }
  return out;
};

// ---------------------------------------------------------------- création des laboratoires
W.create = (spec) => {
  const L = {
    n: (spec && spec.n) || 1, clock: 0, rev: 0, ev: [], ui: { route: '' }, R: {}, files: {}, pend: [],
    ad: { groups: copy(W.GROUPS) }, tok: {}, dns: baseDns(), dcreg: { 'SRV-AD01': true, 'SRV-AD02': false },
    nic: {}, dhcp: baseDhcp(), gp: baseGp(), applied: {}, fs: baseFs(), dfsn: { roots: {}, folders: {} }, dfsr: {},
    feat: baseFeatures(), svc: {}, wsus: baseWsus(), arc: {}, fw: { 'SRV-WSUS01': W.FW() }, backups: [],
  };
  for (const h of Object.keys(W.HOSTS)) L.nic[h] = { alias: W.HOSTS[h][2] === 1 ? 'Ethernet0' : 'Ethernet', ip: W.HOSTS[h][0], dns: ['10.10.20.10', '10.10.20.11'] };
  L.nic['SRV-AD01'].dns = ['10.10.20.11', '127.0.0.1'];
  L.nic['SRV-AD02'].dns = ['127.0.0.1'];
  L.nic['PC-STADE07'].dns = ['10.10.20.11', '10.10.20.10'];
  W.netlogon(L, 'SRV-AD01');
  for (const h of ['SRV-FICHIERS01', 'SRV-FICHIERS02', 'SRV-WSUS01']) L.arc[h] = { installed: true, status: 'Disconnected' };
  for (let k = 1; k < L.n; k++) W.fix[k](L);
  if (L.n === 8) W.break8(L);
  for (const h of Object.keys(W.HOSTS)) { L.tok[h] = copy(L.ad.groups); W.gpupdate(L, h, 'both', 'boot'); }
  W.dhcpDnsSync(L);
  L.ev = []; L.rev = 0; L.clock = 0;
  return L;
};
W.log = (L, kind, data) => { L.ev.push(Object.assign({ kind, at: L.clock }, data || {})); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
W.seen = (L, kind, pred) => L.ev.some((e) => e.kind === kind && (!pred || pred(e)));
W.touch = (L) => { L.rev++; W.dhcpDnsSync(L); };
W.snapshot = (L) => JSON.stringify(L);
W.restore = (spec, s) => { const L = typeof s === 'string' ? JSON.parse(s) : s; L.R = L.R || {}; L.pend = L.pend || []; return L; };

// ---------------------------------------------------------------- états de référence (missions résolues)
W.fix = {};
W.fix[1] = (L) => {
  const z = L.dns.zones['20.10.10.in-addr.arpa'];
  Object.assign(z, { ad: true, scope: 'Domain', srv: [], dyn: 'Secure' });
  L.dns.zones['40.10.10.in-addr.arpa'] = zone('40.10.10.in-addr.arpa', { recs: [rr('@', 'NS', 'srv-ad01.aurora.local', 3600), rr('30', 'PTR', 'srv-fichiers02.aurora.local', 1200, true), rr('107', 'PTR', 'pc-stade07.aurora.local', 1200, true)] });
  L.dns.zones['aurora.local'].dyn = 'Secure';
  L.nic['SRV-AD02'].dns = ['10.10.20.10', '127.0.0.1'];
  W.netlogon(L, 'SRV-AD02');
  W.log(L, 'dcdiag', { dc: 'SRV-AD02', ok: true });
};
W.fix[2] = (L) => {
  for (const srv of ['SRV-AD01', 'SRV-AD02']) { L.dhcp[srv].sopts = { 6: ['10.10.20.10', '10.10.20.11'], 15: 'aurora.local' }; Object.assign(L.dhcp[srv].dns, { dyn: 'Always', del: true, nameprot: true }); L.dhcp[srv].cred = 'AURORA\\svc-dhcpdns'; }
  const s = scope('10.10.60.0', 'Academie', '10.10.60.20', '10.10.60.240', 28800, { 3: ['10.10.60.1'] });
  s.excl.push(['10.10.60.20', '10.10.60.39']);
  s.res.push({ ip: '10.10.60.50', mac: '2c-41-38-aa-60-01', name: 'vp-acad01', desc: 'Vidéoprojecteur salle 1' });
  L.dhcp['SRV-AD01'].scopes['10.10.60.0'] = s;
  L.dhcp['SRV-AD02'].scopes['10.10.60.0'] = copy(s);
  const fo = { name: 'AD01-AD02-Academie', partner: 'SRV-AD02', mode: 'HotStandby', role: 'Active', lb: null, reserve: 5, mclt: 3600, ssi: 3600, auto: true, scopes: ['10.10.60.0'], state: 'Normal', since: null };
  L.dhcp['SRV-AD01'].fo[fo.name] = fo;
  L.dhcp['SRV-AD02'].fo[fo.name] = Object.assign(copy(fo), { partner: 'SRV-AD01', role: 'Standby' });
  W.dhcpDnsSync(L);
  W.log(L, 'leases', { scope: '10.10.60.0' });
};
W.fix[3] = (L) => {
  L.gp.store = true;
  L.gp.backups.push({ id: W.guid('bk' + L.clock), path: 'C:\\Sauvegardes\\GPO', at: W.us(W.date(L)), all: true, count: Object.keys(L.gp.gpos).length });
  const g = W.newGpo('GPO-Postes-Demarrage', { comment: 'Ouverture de session fiable sur les postes', created: W.us(W.date(L)), status: 'UserSettingsDisabled' });
  L.gp.gpos[g.name] = g;
  W.setReg(L, g, 'c', P_WL, 'SyncForegroundPolicy', 'DWord', 1);
  W.setReg(L, g, 'c', P_POL, 'EnableFirstLogonAnimation', 'DWord', 0);
  W.linkGpo(L, g.name, OU('OU=Pilote,OU=Postes,OU=Aurora'));
  W.gpupdate(L, 'PC-TEST', 'both', 'remote');
  W.log(L, 'rsop', { host: 'PC-TEST', user: null, file: 'C:\\Rapports\\rsop-pc-test.html' });
  W.linkGpo(L, g.name, OU('OU=Postes,OU=Aurora'));
  W.unlink(L, g.name, OU('OU=Pilote,OU=Postes,OU=Aurora'));
};
W.fix[4] = (L) => {
  const g = L.gp.gpos['GPO-Support-Lecteurs'];
  W.setPerm(L, g, 'Authenticated Users', 'GpoRead');
  L.gp.gpos['GPO-Postes-Securite'].wmi = 'Postes de travail';
  W.setReg(L, L.gp.gpos['GPO-Caisses-Kiosque'], 'c', P_SYS, 'UserPolicyMode', 'DWord', 2);
  for (const h of ['PC-LEA', 'PC-STADE07', 'CAISSE-01']) W.gpupdate(L, h, 'both', 'remote');
  W.log(L, 'rsop', { host: 'PC-LEA', user: 'lea', how: 'gpmc' });
};
W.fix[5] = (L) => {
  const fs = L.fs['SRV-FICHIERS01'];
  const d = fs.dirs['D:\\Partages\\Compta'];
  d.prot = true;
  d.aces = [ace('BUILTIN\\Administrators', 255), ace('NT AUTHORITY\\SYSTEM', 255), ace('CREATOR OWNER', 255, { io: true }), ace('AURORA\\DL-Compta-Modif', W.MASK.M), ace('AURORA\\DL-Compta-Lecture', 3)];
  fs.shares.Compta.acc = [{ a: 'Authenticated Users', r: 'Change' }, { a: 'Administrators', r: 'Full' }];
  fs.shares.Services.abe = true;
  fs.fsrm.quotas.push({ path: 'D:\\Partages\\Compta', size: 20 * W.GB, soft: false, tmpl: '', desc: '', disabled: false });
  fs.fsrm.screens.push({ path: 'D:\\Partages', groups: ['Fichiers exécutables'], active: true, tmpl: '' });
  fs.vss['D:'].max = 15;
  fs.vss['D:'].shadows.push({ id: '{' + W.guid('vss1').toLowerCase() + '}', at: W.us(W.date(L)), n: 1 });
};
W.fix[6] = (L) => {
  for (const f of ['FS-DFS-Namespace', 'FS-DFS-Replication', 'RSAT-DFS-Mgmt-Con']) if (!W.feature(L, 'SRV-FICHIERS02', f)) L.feat['SRV-FICHIERS02'].push(f);
  const f1 = L.fs['SRV-FICHIERS01'], f2 = L.fs['SRV-FICHIERS02'];
  f1.dirs['C:\\DFSRoots\\Partages'] = { aces: [], prot: false, owner: 'BUILTIN\\Administrators' };
  f2.dirs['C:\\DFSRoots\\Partages'] = { aces: [], prot: false, owner: 'BUILTIN\\Administrators' };
  f1.shares.Partages = { path: 'C:\\DFSRoots\\Partages', desc: '', abe: false, cache: 'Manual', acc: [{ a: 'Everyone', r: 'Read' }] };
  f2.shares.Partages = { path: 'C:\\DFSRoots\\Partages', desc: '', abe: false, cache: 'Manual', acc: [{ a: 'Everyone', r: 'Read' }] };
  f2.shares.Commun = { path: 'D:\\Partages\\Commun', desc: 'Espace commun', abe: false, cache: 'Manual', acc: [{ a: 'Everyone', r: 'Full' }] };
  L.dfsn.roots['\\\\aurora.local\\Partages'] = { type: 'DomainV2', state: 'Online', ttl: 300, sitecost: false, targets: [{ path: '\\\\SRV-FICHIERS01\\Partages', state: 'Online' }, { path: '\\\\SRV-FICHIERS02\\Partages', state: 'Online' }] };
  L.dfsn.folders['\\\\aurora.local\\Partages\\Commun'] = { ttl: 1800, state: 'Online', targets: [{ path: '\\\\SRV-FICHIERS01\\Commun', state: 'Online' }, { path: '\\\\SRV-FICHIERS02\\Commun', state: 'Online' }] };
  L.dfsr['RG-Commun'] = { name: 'RG-Commun', members: ['SRV-FICHIERS01', 'SRV-FICHIERS02'], folders: { Commun: { dfsn: '\\\\aurora.local\\Partages\\Commun' } },
    conns: [{ src: 'SRV-FICHIERS01', dst: 'SRV-FICHIERS02', on: true }, { src: 'SRV-FICHIERS02', dst: 'SRV-FICHIERS01', on: true }],
    memb: { 'SRV-FICHIERS01|Commun': { path: 'D:\\Partages\\Commun', primary: true, staging: 10240, ro: false }, 'SRV-FICHIERS02|Commun': { path: 'D:\\Partages\\Commun', primary: false, staging: 10240, ro: false } },
    polled: ['SRV-FICHIERS01', 'SRV-FICHIERS02'] };
  f2.usage['D:\\Partages\\Commun'] = f1.usage['D:\\Partages\\Commun'];
  W.log(L, 'backlog', { group: 'RG-Commun', n: 0 });
};
W.fix[7] = (L) => {
  for (const u of L.wsus.updates) {
    if (u.by) { u.declined = true; u.approvals = {}; }
    else if (u.pilot && W.WSUS_CLASS.Security === u.cls || (u.pilot && u.cls === 'Critical Updates')) u.approvals['Serveurs-Pilote'] = 'Install';
  }
  L.wsus.cleaned = true; L.wsus.obsolete = 0; L.wsus.content = 23.8;
  L.wsus.computers = L.wsus.computers.filter((c) => !c.last);
  for (const h of ['SRV-FICHIERS01', 'SRV-FICHIERS02']) L.arc[h] = { installed: true, status: 'Connected', rg: 'rg-aurora-serveurs', loc: 'francecentral', at: W.us(W.date(L)) };
  L.ad.groups['GG-Serveurs-WSUS'] = L.ad.groups['GG-Serveurs-WSUS'].filter((x) => !/^SRV-FICHIERS0[12]\$$/.test(x));
  for (const h of ['SRV-FICHIERS01', 'SRV-FICHIERS02']) { W.purgeToken(L, h); W.gpupdate(L, h, 'computer', 'local'); }
  L.fw['SRV-WSUS01'][0].remote = ['10.10.10.0/24', '10.10.20.0/24', '10.10.40.0/24'];
};
// Finale : ce que le week-end de match a laissé derrière lui
W.break8 = (L) => {
  L.dhcp['SRV-AD02'].svc = 'Stopped';
  const fo = L.dhcp['SRV-AD01'].fo['AD01-AD02-Academie'];
  fo.state = 'CommunicationInterrupted'; fo.since = -1800;
  L.dhcp['SRV-AD02'].fo['AD01-AD02-Academie'].state = 'CommunicationInterrupted';
  L.dhcp['SRV-AD01'].scopes['10.10.60.0'].res.push({ ip: '10.10.60.51', mac: '2c-41-38-aa-60-02', name: 'vp-acad02', desc: 'Vidéoprojecteur salle 2' });
  const z = L.dns.zones['aurora.local'];
  z.recs.push(rr('srv-fichiers02', 'A', '10.10.40.31', 3600, false));
  L.dfsn.folders['\\\\aurora.local\\Partages\\Commun'].targets[0].state = 'Offline';
  L.fs['SRV-FICHIERS01'].usage['D:\\Partages\\Compta'] = 20 * W.GB - 3 * W.MB;
  L.gp.block[OU('OU=Stade,OU=Postes,OU=Aurora')] = true;
};

// Contrôles réutilisés par les objectifs et le récapitulatif de la finale
W.check = {
  reverseAd: (L) => { const z = L.dns.zones['20.10.10.in-addr.arpa']; return !!z && z.ad && ['Domain', 'Forest'].includes(z.scope) && z.dyn === 'Secure' && !!W.zoneOn(L, 'SRV-AD02', z.name); },
  reverseStade: (L) => { const z = L.dns.zones['40.10.10.in-addr.arpa']; return !!z && z.ad && ['Domain', 'Forest'].includes(z.scope) && z.dyn === 'Secure'; },
  secure: (L) => L.dns.zones['aurora.local'].dyn === 'Secure',
  ad02Client: (L) => { const d = L.nic['SRV-AD02'].dns; return d[0] === '10.10.20.10' && d.includes('127.0.0.1') && d.indexOf('127.0.0.1') > 0; },
  ad02Srv: (L) => W.dcRegistered(L, 'SRV-AD02'),
  failoverOk: (L) => { const f = W.foFor(L, 'SRV-AD01', '10.10.60.0'); return !!f && f.state === 'Normal' && W.dhcpLive(L, 'SRV-AD02') && (W.foFor(L, 'SRV-AD02', '10.10.60.0') || {}).state === 'Normal'; },
};

// ---------------------------------------------------------------- commandes natives Windows (texte de sortie fidèle)
// Installées par engine.js, qui fournit les assistants de session (hôte courant, écriture de fichier, etc.).
W.installNatives = (H) => {
const { NATIVE, here, writeFile, locate, pollAd, setSvc, lit, sizeStr, gpresultText, dnsFor, DEFSH } = H;
const nat = (n, fn) => { NATIVE[n] = fn; };
const okLine = 'The command completed successfully';
nat('hostname', (S) => here(S));
nat('whoami', (S, args) => (args.includes('/groups') ? ['', 'GROUP INFORMATION', '-----------------', '', 'Group Name                                 Type             Attributes', '========================================== ================ ==================================================', 'Everyone                                   Well-known group Mandatory group, Enabled by default, Enabled group', 'BUILTIN\\Administrators                     Alias            Mandatory group, Enabled by default, Enabled group, Group owner', 'AURORA\\Domain Admins                       Group            Mandatory group, Enabled by default, Enabled group'].join('\n') : 'aurora\\adm-ql01'));
nat('ipconfig', (S, args) => {
  const h = here(S), n = S.L.nic[h], i = W.hostInfo(h), a = low(args[0] || '');
  if (a === '/registerdns') { if (W.isDC(h)) W.log(S.L, 'registerdns', { host: h }); return ['', 'Windows IP Configuration', '', 'Registration of the DNS resource records for all adapters of this computer has been initiated. Any errors will be reported in the Event Viewer in 15 minutes.']; }
  if (a === '/flushdns') return ['', 'Windows IP Configuration', '', 'Successfully flushed the DNS Resolver Cache.'];
  const gw = i.ip.replace(/\.\d+$/, '.1');
  const base = ['', 'Windows IP Configuration', ''];
  if (a === '/all') base.push('   Host Name . . . . . . . . . . . . : ' + h, '   Primary Dns Suffix  . . . . . . . : aurora.local', '   Node Type . . . . . . . . . . . . : Hybrid', '   IP Routing Enabled. . . . . . . . : No', '   WINS Proxy Enabled. . . . . . . . : No', '   DNS Suffix Search List. . . . . . : aurora.local', '');
  base.push('Ethernet adapter ' + n.alias + ':', '', '   Connection-specific DNS Suffix  . : ');
  if (a === '/all') base.push('   Description . . . . . . . . . . . : Microsoft Hyper-V Network Adapter', '   Physical Address. . . . . . . . . : 00-15-5D-14-' + i.ip.split('.')[3].padStart(2, '0').slice(-2) + '-01', '   DHCP Enabled. . . . . . . . . . . : No', '   Autoconfiguration Enabled . . . . : Yes');
  base.push('   IPv4 Address. . . . . . . . . . . : ' + i.ip + (a === '/all' ? '(Preferred)' : ''), '   Subnet Mask . . . . . . . . . . . : 255.255.255.0', '   Default Gateway . . . . . . . . . : ' + gw);
  if (a === '/all') { base.push('   DNS Servers . . . . . . . . . . . : ' + n.dns[0]); for (const d of n.dns.slice(1)) base.push('                                       ' + d); base.push('   NetBIOS over Tcpip. . . . . . . . : Enabled'); }
  return base;
});
nat('nslookup', (S, args) => {
  const h = here(S), name = args.find((x) => !x.startsWith('-')), srvArg = args.filter((x) => !x.startsWith('-'))[1];
  let srv = srvArg ? (W.host(srvArg) || Object.keys(W.HOSTS).find((k) => W.HOSTS[k][0] === srvArg)) : dnsFor(S, h);
  const srvIp = srvArg && W.isIp(srvArg) ? srvArg : S.L.nic[h].dns[0] === '127.0.0.1' && !srvArg ? '127.0.0.1' : W.hostInfo(srv).ip;
  const srvName = srvIp === '127.0.0.1' ? 'localhost' : W.reverseOk(S.L, srv, srvIp) ? low(srv) + '.aurora.local' : 'UnKnown';
  const head = ['Server:  ' + srvName, 'Address:  ' + srvIp, ''];
  if (!name) return head.concat(['> (mode interactif non simulé : passe le nom en argument)']);
  const type = (args.find((x) => /^-type=|^-q(uerytype)?=/i.test(x)) || '').split('=')[1];
  const q = W.isIp(name) ? W.ptrName(name) : name.includes('.') ? name : name + '.aurora.local';
  const r = W.lookup(S.L, srv, q, type ? type.toUpperCase() : (W.isIp(name) ? 'PTR' : 'A'));
  W.log(S.L, 'resolve', { name: q, server: srv, rcode: r.rcode, ans: r.ans.map((x) => x.d) });
  if (r.rcode !== 'NOERROR' || !r.ans.length) return head.concat(['*** ' + srvName + ' can\'t find ' + name + ': ' + (r.rcode === 'NXDOMAIN' ? 'Non-existent domain' : 'No response from server')]);
  if (W.isIp(name)) return head.concat(['Name:    ' + r.ans[0].d, 'Address:  ' + name]);
  if (type && /srv/i.test(type)) return head.concat(r.ans.map((x) => { const [p, w, port, t] = x.d.split(' '); return x.name + '\tSRV service location:\n          priority       = ' + p + '\n          weight         = ' + w + '\n          port           = ' + port + '\n          svr hostname   = ' + t; }));
  const ips = r.ans.filter((x) => x.t === 'A').map((x) => x.d), cn = r.ans.find((x) => x.t === 'CNAME');
  return head.concat(['Name:    ' + (cn ? cn.d : q), ips.length > 1 ? 'Addresses:  ' + ips[0] : 'Address:  ' + ips[0], ...ips.slice(1).map((x) => '          ' + x), ...(cn ? ['Aliases:  ' + q] : []), '']);
});
nat('dcdiag', (S, args) => {
  const h0 = here(S);
  const sArg = args.find((x) => /^\/s:/i.test(x)), test = (args.find((x) => /^\/test:/i.test(x)) || '').slice(6);
  const dc = sArg ? W.host(sArg.slice(3)) : h0;
  if (!dc || !W.isDC(dc)) return ['', 'Directory Server Diagnosis', '', 'Performing initial setup:', '   Trying to find home server...', '   * Identified AD Forest.', '   Done gathering initial info.', '', 'Ldap search capability attribute search failed on server ' + (sArg ? sArg.slice(3) : h0) + ', return value = 81'];
  const out = ['', 'Directory Server Diagnosis', '', 'Performing initial setup:', '   Trying to find home server...', '   Home Server = ' + dc, '   * Identified AD Forest.', '   Done gathering initial info.', '', 'Doing initial required tests', '   ', '   Testing server: Siege\\' + dc, '      Starting test: Connectivity', '         ......................... ' + dc + ' passed test Connectivity', '', 'Doing primary tests', '   ', '   Testing server: Siege\\' + dc];
  if (/^dns$/i.test(test)) {
    const r = W.dnsTest(S.L, dc);
    out.push('', '      Starting test: DNS', '         ', '         DNS Tests are running and not hung. Please wait a few minutes...');
    if (r.Basc === 'WARN') out.push('         Warning: adapter [00000001] Microsoft Hyper-V Network Adapter has invalid DNS server: 127.0.0.1 (' + low(dc) + '.aurora.local) as its only or first DNS server.', '         Warning: no DNS server other than the loopback address is configured first on this domain controller.');
    if (r.Dyn === 'WARN') out.push('         Warning: Dynamic update is enabled on the zone but not secure aurora.local.');
    if (r.RReg === 'FAIL') out.push('         Error: Missing SRV record at DNS server 10.10.20.10 : _ldap._tcp.dc._msdcs.aurora.local', '         Error: Missing SRV record at DNS server 10.10.20.10 : _kerberos._tcp.dc._msdcs.aurora.local', '         Error: Missing CNAME record at DNS server 10.10.20.10 : 9b8e1d2f-6a4c-4c7e-8f1a-3e5d7c9b2a41._msdcs.aurora.local');
    out.push('         ......................... ' + dc + ' ' + (r.fail ? 'failed' : 'passed') + ' test DNS', '', '   Running partition tests on : ForestDnsZones', '', '   Running partition tests on : DomainDnsZones', '', '   Running partition tests on : Schema', '', '   Running partition tests on : Configuration', '', '   Running partition tests on : aurora', '', '   Running enterprise tests on : aurora.local', '      Starting test: DNS', '         Test results for domain controllers:', '            ', '            DC: ' + low(dc) + '.aurora.local', '            Domain: aurora.local', '', '         Summary of test results for DNS servers used by the above domain', '         controllers:', '', '         Summary of DNS test results:', '', '                                            Auth Basc Forw Del  Dyn  RReg Ext', '            _________________________________________________________________', '            Domain: aurora.local', '               ' + dc.padEnd(29) + ['Auth', 'Basc', 'Forw', 'Del', 'Dyn', 'RReg', 'Ext'].map((k) => r[k].padEnd(5)).join('').trimEnd(), '         ', '         ......................... aurora.local ' + (r.fail ? 'failed' : 'passed') + ' test DNS');
    W.log(S.L, 'dcdiag', { dc, ok: r.ok, test: 'dns' });
    return out;
  }
  const r = W.dnsTest(S.L, dc);
  const tests = [['Advertising', true], ['FrsEvent', true], ['DFSREvent', true], ['SysVolCheck', true], ['KccEvent', true], ['KnowsOfRoleHolders', true], ['MachineAccount', true], ['NCSecDesc', true], ['NetLogons', true], ['ObjectsReplicated', true], ['Replications', true], ['RidManager', true], ['Services', true], ['SystemLog', W.dcRegistered(S.L, dc)], ['VerifyReferences', true]];
  for (const [t, ok] of tests.filter(([t]) => !test || same(t, test))) {
    out.push('      Starting test: ' + t);
    if (!ok && t === 'SystemLog') out.push('         An error event occurred.  EventID: 0x0000169E', '            Time Generated: ' + W.us(W.date(S.L, 7200)), '            Event String:', '            The dynamic registration of the DNS record \'_ldap._tcp.dc._msdcs.aurora.local. 600 IN SRV 0 100 389 ' + low(dc) + '.aurora.local.\' failed on the following DNS server:');
    out.push('         ......................... ' + dc + ' ' + (ok ? 'passed' : 'failed') + ' test ' + t);
  }
  if (!test) out.push('', '   Running partition tests on : ForestDnsZones', '      Starting test: CheckSDRefDom', '         ......................... ForestDnsZones passed test CheckSDRefDom', '', '   Running partition tests on : DomainDnsZones', '      Starting test: CrossRefValidation', '         ......................... DomainDnsZones passed test CrossRefValidation', '', '   Running enterprise tests on : aurora.local', '      Starting test: LocatorCheck', '         ......................... aurora.local passed test LocatorCheck', '      Starting test: Intersite', '         ......................... aurora.local passed test Intersite');
  W.log(S.L, 'dcdiag', { dc, ok: r.ok && !test, test: test || 'all' });
  return out;
});
nat('repadmin', (S, args) => {
  const a = low(args[0] || '');
  if (a === '/replsummary') {
    W.log(S.L, 'repadmin', { fails: 0 });
    return ['Replication Summary Start Time: ' + W.iso(W.date(S.L)), '', 'Beginning data collection for replication summary, this may take awhile:', '  .....', '', '', 'Source DSA          largest delta    fails/total %%   error', ' SRV-AD01                  04m:12s    0 /   5    0', ' SRV-AD02                  03m:58s    0 /   5    0', '', '', 'Destination DSA     largest delta    fails/total %%   error', ' SRV-AD01                  03m:58s    0 /   5    0', ' SRV-AD02                  04m:12s    0 /   5    0', ''];
  }
  if (a === '/syncall') { W.log(S.L, 'repadmin', { sync: true }); return ['Syncing all NC\'s held on ' + here(S) + '.', 'Syncing partition: DC=aurora,DC=local', 'CALLBACK MESSAGE: The following replication is in progress:', '    From: 9b8e1d2f-6a4c-4c7e-8f1a-3e5d7c9b2a41._msdcs.aurora.local', '    To  : 4f2c9a7e-1b3d-4e8a-9c5f-2d7b6e1a0c93._msdcs.aurora.local', 'CALLBACK MESSAGE: The following replication completed successfully:', '    From: 9b8e1d2f-6a4c-4c7e-8f1a-3e5d7c9b2a41._msdcs.aurora.local', '    To  : 4f2c9a7e-1b3d-4e8a-9c5f-2d7b6e1a0c93._msdcs.aurora.local', 'CALLBACK MESSAGE: SyncAll Finished.', 'SyncAll terminated with no errors.', '']; }
  if (a === '/showrepl') { const dc = W.host(args[1] || here(S)) || here(S); const other = dc === 'SRV-AD01' ? 'SRV-AD02' : 'SRV-AD01'; return ['', 'Repadmin: running command /showrepl against full DC ' + low(dc) + '.aurora.local', 'Siege\\' + dc, 'DSA Options: IS_GC', 'Site Options: (none)', 'DSA object GUID: ' + (dc === 'SRV-AD01' ? '4f2c9a7e-1b3d-4e8a-9c5f-2d7b6e1a0c93' : '9b8e1d2f-6a4c-4c7e-8f1a-3e5d7c9b2a41'), 'DSA invocationID: ' + low(W.guid(dc)), '', '==== INBOUND NEIGHBORS ======================================', '', ...['DC=aurora,DC=local', 'CN=Configuration,DC=aurora,DC=local', 'CN=Schema,CN=Configuration,DC=aurora,DC=local', 'DC=DomainDnsZones,DC=aurora,DC=local', 'DC=ForestDnsZones,DC=aurora,DC=local'].flatMap((nc) => [nc, '    Siege\\' + other + ' via RPC', '        DSA object GUID: ' + (other === 'SRV-AD01' ? '4f2c9a7e-1b3d-4e8a-9c5f-2d7b6e1a0c93' : '9b8e1d2f-6a4c-4c7e-8f1a-3e5d7c9b2a41'), '        Last attempt @ ' + W.iso(W.date(S.L, 240)) + ' was successful.', ''])]; }
  return ['repadmin running command ' + (args[0] || '') + ' : utilise /replsummary, /showrepl <DC> ou /syncall /AdeP dans ce labo.'];
});
nat('nltest', (S, args) => {
  const a = args.map(low);
  const srvArg = a.find((x) => x.startsWith('/server:'));
  const tgt = srvArg ? W.host(srvArg.slice(8)) : here(S);
  if (a.some((x) => x === '/dsregdns')) {
    if (!tgt || !W.isDC(tgt)) return ['I_NetLogonControl failed: Status = 1717 0x6b5 RPC_S_UNKNOWN_IF'];
    W.netlogon(S.L, tgt); W.log(S.L, 'dsregdns', { dc: tgt });
    return ['Flags: 0', okLine];
  }
  const g = a.find((x) => x.startsWith('/dsgetdc:'));
  if (g) {
    const dc = (a.includes('/force') ? 'SRV-AD01' : W.hostInfo(here(S)).site === 'Stade' ? 'SRV-AD02' : 'SRV-AD01');
    return ['           DC: \\\\' + dc + '.aurora.local', '      Address: \\\\' + W.hostInfo(dc).ip, '     Dom Guid: 3f8a2c41-7d6e-4b9a-8c1f-5e2d0a9b7c64', '     Dom Name: aurora.local', '  Forest Name: aurora.local', ' Dc Site Name: Siege', 'Our Site Name: ' + W.hostInfo(here(S)).site, '        Flags: ' + (dc === 'SRV-AD01' ? 'PDC ' : '') + 'GC DS LDAP KDC TIMESERV WRITABLE DNS_DC DNS_DOMAIN DNS_FOREST CLOSE_SITE FULL_SECRET WS DS_8 DS_9 DS_10 KEYLIST', okLine];
  }
  if (a.find((x) => x.startsWith('/dclist:'))) return ['Get list of DCs in domain \'aurora.local\' from \'\\\\SRV-AD01\'.', '    srv-ad01.aurora.local [PDC]  [DS] Site: Siege', '    srv-ad02.aurora.local        [DS] Site: Siege', okLine];
  if (a.find((x) => x.startsWith('/sc_query:'))) return ['Flags: 30 HAS_IP  HAS_TIMESERV', 'Trusted DC Name \\\\srv-ad01.aurora.local', 'Trusted DC Connection Status Status = 0 0x0 NERR_Success', 'The command completed successfully'];
  return ['Usage: nltest [/OPTIONS]', '    /SERVER:<ServerName> - Specify <ServerName>', '    /DSGETDC:<DomainName> - Call DsGetDcName', '    /DSREGDNS - Force registration of all DC-specific records', '    /DCLIST:<DomainName> - Get list of DC\'s for <DomainName>', '    /SC_QUERY:<DomainName> - Query secure channel for <Domain> on <ServerName>'];
});
nat('gpupdate', (S, args) => {
  const h = here(S), a = args.map(low);
  const t = (a.find((x) => x.startsWith('/target:')) || '/target:both').slice(8);
  W.gpupdate(S.L, h, t === 'computer' ? 'computer' : t === 'user' ? 'user' : 'both', 'local');
  W.log(S.L, 'gpupdate', { host: h, now: true });
  const out = ['Updating policy...', ''];
  if (t !== 'user') out.push('Computer Policy update has completed successfully.', '');
  if (t !== 'computer') out.push('User Policy update has completed successfully.', '');
  return out;
});
nat('gpresult', (S, args) => {
  const a = args.map(low);
  const sIdx = a.indexOf('/s'), uIdx = a.indexOf('/user'), scIdx = a.indexOf('/scope'), hIdx = a.indexOf('/h');
  const h = sIdx >= 0 ? W.host(args[sIdx + 1]) : here(S);
  if (!h) return ['', 'ERROR: The RPC server is unavailable.'];
  if (!a.some((x) => ['/r', '/v', '/z', '/h', '/x'].includes(x))) return ['', 'ERROR: Invalid Syntax. Specify one of the following options: /R, /V, /Z, /H or /X.', 'Type "GPRESULT /?" for usage.'];
  const ap = S.L.applied[h];
  const u = uIdx >= 0 ? W.user(args[uIdx + 1]) : null;
  if (u && (!ap.u || ap.u.user !== u)) return ['', 'INFO: The user "AURORA\\' + (u || args[uIdx + 1]) + '" does not have RSoP data.'];
  const scope = scIdx >= 0 ? low(args[scIdx + 1]) : (sIdx >= 0 && !u ? 'computer' : 'both');
  W.log(S.L, 'gpresult', { host: h, user: u || (ap.u && ap.u.user) });
  if (hIdx >= 0) { writeFile(S, args[hIdx + 1], gpresultText(S, h, ap, scope).join('\n'), false); return []; }
  return gpresultText(S, h, ap, scope);
});
nat('klist', (S, args) => {
  const a = args.map(low);
  const li = a.indexOf('-li');
  if (a[0] === 'purge') {
    const sys = li >= 0 && /^0x3e7$/.test(a[li + 1]);
    if (sys) W.purgeToken(S.L, here(S));
    W.log(S.L, 'klist', { host: here(S), sys });
    return ['', 'Current LogonId is 0:0x5c3a1', sys ? 'Targeted LogonId is 0:0x3e7' : '', '\tDeleting all tickets:', '\tTicket(s) purged!'].filter((x, i) => i !== 2 || x);
  }
  return ['', 'Current LogonId is 0:0x5c3a1', '', 'Cached Tickets: (2)', '', '#0>\tClient: adm-ql01 @ AURORA.LOCAL', '\tServer: krbtgt/AURORA.LOCAL @ AURORA.LOCAL', '\tKerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96', '\tTicket Flags 0x40e10000 -> forwardable renewable initial pre_authent name_canonicalize', '\tStart Time: ' + W.us(W.date(S.L, 3000)) + ' (local)', '\tKdc Called: srv-ad01.aurora.local', '', '#1>\tClient: adm-ql01 @ AURORA.LOCAL', '\tServer: ldap/srv-ad01.aurora.local @ AURORA.LOCAL', '\tKerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96'];
});
// icacls : droits NTFS
const ICR = { f: 255, m: W.MASK.M, rx: 3, r: 1, w: W.MASK.W };
nat('icacls', (S, args) => {
  if (!args.length) return ['Usage: icacls name /grant[:r] Sid:perm[...] | /remove[:g|:d] Sid | /inheritance:e|d|r | /t | /save | /restore'];
  const loc = locate(S, args[0]); const fs = loc && W.fs(S.L, loc[0]); const k = fs && W.dirKey(fs, loc[1]);
  if (!k) return [args[0] + ': The system cannot find the file specified.', 'Successfully processed 0 files; Failed processing 1 files'];
  const d = fs.dirs[k];
  const rest = args.slice(1);
  const rec = rest.some((x) => /^\/t$/i.test(x));
  const show = () => { const list = W.acl(fs, k); const pad = ' '.repeat(k.length + 1); return list.map((x, i) => (i ? pad : k + ' ') + x.p + ':' + (x.inh ? '(I)' : '') + (x.oi ? '(OI)' : '') + (x.ci ? '(CI)' : '') + (x.io ? '(IO)' : '') + (x.t === 'D' ? '(DENY)' : '') + '(' + W.maskName(x.m) + ')').concat(['', 'Successfully processed 1 files; Failed processing 0 files']); };
  if (!rest.filter((x) => !/^\/(t|c|q)$/i.test(x)).length) return show();
  const changed = [k];
  for (let i = 0; i < rest.length; i++) {
    const op = low(rest[i]);
    if (/^\/inheritance:[edr]$/.test(op)) {
      const m = op.slice(-1);
      if (m === 'e') d.prot = false;
      else { if (m === 'd' && !d.prot) d.aces = W.acl(fs, k).map((x) => ({ p: x.p, m: x.m, t: x.t, oi: x.oi, ci: x.ci, io: x.io })); d.prot = true; }
    } else if (/^\/(grant|grant:r|deny)$/.test(op)) {
      const spec = rest[++i] || ''; const mm = /^(.+):((?:\((?:OI|CI|IO|NP|I)\))*)\(?([A-Z,]+)\)?$/i.exec(spec);
      if (!mm) return ['Invalid parameter "' + spec + '"'];
      const p = W.qualify(mm[1].replace(/^"|"$/g, '')); const right = ICR[low(mm[3])];
      if (right == null) return ['Invalid parameter "' + spec + '"'];
      if (!W.principalExists(S.L, p)) return [mm[1] + ': No mapping between account names and security IDs was done.', 'Successfully processed 0 files; Failed processing 1 files'];
      const flags = low(mm[2]);
      if (op === '/grant:r') d.aces = d.aces.filter((x) => !(same(x.p, p) && x.t === 'A'));
      const ace = { p, m: right, t: op === '/deny' ? 'D' : 'A', oi: flags.includes('(oi)'), ci: flags.includes('(ci)'), io: flags.includes('(io)') };
      const ex = d.aces.find((x) => same(x.p, p) && x.t === ace.t && x.oi === ace.oi && x.ci === ace.ci && x.io === ace.io);
      if (ex && op === '/grant') ex.m |= right; else d.aces.push(ace);
    } else if (/^\/remove(:g|:d)?$/.test(op)) {
      const p = W.qualify((rest[++i] || '').replace(/^"|"$/g, ''));
      const kind = op.endsWith(':g') ? 'A' : op.endsWith(':d') ? 'D' : null;
      d.aces = d.aces.filter((x) => !(same(x.p, p) && (!kind || x.t === kind)));
    } else if (/^\/setowner$/.test(op)) { d.owner = W.qualify(rest[++i]); }
    else if (!/^\/(t|c|q)$/.test(op)) return ['Invalid parameter "' + rest[i] + '"'];
  }
  if (rec) for (const c of Object.keys(fs.dirs).filter((x) => low(x).startsWith(low(k) + '\\'))) changed.push(c);
  W.log(S.L, 'icacls', { host: loc[0], path: k });
  return changed.map((c) => 'processed file: ' + c).concat(['Successfully processed ' + changed.length + ' files; Failed processing 0 files']);
});
nat('vssadmin', (S, args) => {
  const h = here(S), fs = W.fs(S.L, h), a = args.map(low);
  const head = ['vssadmin 1.1 - Volume Shadow Copy Service administrative command-line tool', '(C) Copyright 2001-2013 Microsoft Corp.', ''];
  const opt = (k) => { const x = a.find((y) => y.startsWith('/' + k + '=')); return x ? x.split('=')[1] : null; };
  if (!fs) return head.concat(['Error: Invalid command.']);
  const volId = (v) => '\\\\?\\Volume{' + low(W.guid(h + v)) + '}\\';
  if (a[0] === 'list' && a[1] === 'shadowstorage') {
    const rows = Object.entries(fs.vss).filter(([, v]) => v.max != null);
    if (!rows.length) return head.concat(['No items found that satisfy the query.']);
    return head.concat(rows.flatMap(([v, x]) => ['Shadow Copy Storage association', '   For volume: (' + v + ')' + volId(v), '   Shadow Copy Storage volume: (' + v + ')' + volId(v), '   Used Shadow Copy Storage space: ' + (x.shadows.length ? '412 MB (0%)' : '0 bytes (0%)'), '   Allocated Shadow Copy Storage space: ' + (x.shadows.length ? '1.21 GB (0%)' : '0 bytes (0%)'), '   Maximum Shadow Copy Storage space: ' + sizeStr(fs.vols[v].size * x.max / 100) + ' (' + x.max + '%)', '']));
  }
  if (a[0] === 'add' && a[1] === 'shadowstorage' || a[0] === 'resize' && a[1] === 'shadowstorage') {
    const fv = (opt('for') || '').toUpperCase().slice(0, 2), on = (opt('on') || '').toUpperCase().slice(0, 2), max = opt('maxsize');
    if (!fs.vss[fv] || (a[0] === 'add' && !fs.vss[on])) return head.concat(['Error: Invalid option value.']);
    let pct = null;
    if (/^\d+%$/.test(max || '')) pct = Number(max.slice(0, -1));
    else if (/^\d+(\.\d+)?(kb|mb|gb|tb)$/.test(max || '')) pct = Math.round(lit(max) * 100 / fs.vols[fv].size);
    else if (max === 'unbounded') pct = 100;
    if (pct == null) return head.concat(['Error: Invalid option value.']);
    if (a[0] === 'add' && fs.vss[fv].max != null) return head.concat(['Error: The specified shadow copy storage association already exists.']);
    fs.vss[fv].max = pct; W.log(S.L, 'vss', { host: h, vol: fv, pct });
    return head.concat([a[0] === 'add' ? 'Successfully added the shadow copy storage association' : 'Successfully resized the shadow copy storage association']);
  }
  if (a[0] === 'create' && a[1] === 'shadow') {
    const fv = (opt('for') || '').toUpperCase().slice(0, 2); if (!fs.vss[fv]) return head.concat(['Error: Invalid option value.']);
    if (fs.vss[fv].max == null) fs.vss[fv].max = 10;
    const id = '{' + low(W.guid(h + fv + S.L.clock + fs.vss[fv].shadows.length)) + '}';
    fs.vss[fv].shadows.push({ id, at: W.us(W.date(S.L)), n: fs.vss[fv].shadows.length + 1 });
    W.log(S.L, 'vss', { host: h, vol: fv, shadow: true });
    return head.concat(['Successfully created shadow copy for \'' + fv + '\\\'', '    Shadow Copy ID: ' + id, '    Shadow Copy Volume Name: \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy' + fs.vss[fv].shadows.length]);
  }
  if (a[0] === 'list' && a[1] === 'shadows') {
    const all = Object.entries(fs.vss).flatMap(([v, x]) => x.shadows.map((s) => [v, s]));
    if (!all.length) return head.concat(['No items found that satisfy the query.']);
    return head.concat(all.flatMap(([v, s]) => ['Contents of shadow copy set ID: {' + low(W.guid(s.id)) + '}', '   Contained 1 shadow copies at creation time: ' + s.at, '      Shadow Copy ID: ' + s.id, '         Original Volume: (' + v + ')' + volId(v), '         Shadow Copy Volume: \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy' + s.n, '         Originating Machine: ' + low(h) + '.aurora.local', '         Service Machine: ' + low(h) + '.aurora.local', '         Provider: \'Microsoft Software Shadow Copy provider 1.0\'', '         Type: ClientAccessible', '         Attributes: Persistent, Client-accessible, No auto release, No writers, Differential', '']));
  }
  return head.concat(['Error: Invalid command.', '', '---- Commands Supported ----', '', 'Add ShadowStorage     - Add a new volume shadow copy storage association', 'Create Shadow         - Create a new volume shadow copy', 'List ShadowStorage    - List volume shadow copy storage associations', 'List Shadows          - List existing volume shadow copies', 'Resize ShadowStorage  - Resize a volume shadow copy storage association']);
});
nat('net', (S, args) => {
  const h = here(S), fs = W.fs(S.L, h);
  if (low(args[0]) === 'share') {
    const rows = DEFSH(h).filter((x) => x[0] !== 'D$' || fs).map((x) => [x[0], x[1], x[2]]).concat(fs ? Object.entries(fs.shares).map(([n, s]) => [n, s.path, s.desc]) : []);
    return ['', 'Share name   Resource                        Remark', '', '-------------------------------------------------------------------------------', ...rows.map((r) => r[0].padEnd(13) + r[1].padEnd(32) + r[2]), okLine + '.', ''];
  }
  if (low(args[0]) === 'stop' || low(args[0]) === 'start') { const k = W.svcExists(h, args[1] || ''); if (!k) return ['The service name is invalid.', '', 'More help is available by typing NET HELPMSG 2185.']; setSvc(S, h, k, low(args[0]) === 'stop' ? 'stop' : 'start'); return ['The ' + W.SVC[k][0] + ' service was ' + (low(args[0]) === 'stop' ? 'stopped' : 'started') + ' successfully.', '']; }
  return ['The syntax of this command is:', '', 'NET', '    [ ACCOUNTS | COMPUTER | CONFIG | CONTINUE | FILE | GROUP | HELP |', '      HELPMSG | LOCALGROUP | PAUSE | SESSION | SHARE | START |', '      STATISTICS | STOP | TIME | USE | USER | VIEW ]'];
});
nat('dfsrdiag', (S, args) => {
  const a = args.map(low);
  if (a[0] === 'pollad') { const m = a.find((x) => x.startsWith('/member:')); const h = m ? W.host(m.slice(8).replace(/^aurora\\/, '')) : here(S); if (!h || !W.feature(S.L, h, 'FS-DFS-Replication')) return ['[ERROR] Failed to connect to the DFS Replication service on ' + (m ? m.slice(8) : here(S)) + '.', 'Operation Failed']; pollAd(S, [h]); return ['Operation Succeeded']; }
  if (a[0] === 'backlog') { const opt = (k) => (a.find((x) => x.startsWith('/' + k + ':')) || '').split(':')[1] || ''; const g = W.dfsrGroup(S.L, opt('rgname')); if (!g) return ['[ERROR] Cannot find replication group']; const n = W.backlog(S.L, g, Object.keys(g.folders)[0], W.host(opt('smem')), W.host(opt('rmem'))); W.log(S.L, 'backlog', { group: g.name, n }); return n ? ['Member <' + opt('rmem') + '> Backlog File Count: ' + n, 'Backlog File Names (first 100 files)', ...W.communFiles().slice(0, 5).map((f, i) => '     ' + (i + 1) + '. File name: ' + f.name), 'Operation Succeeded'] : ['No Backlog - member <' + opt('rmem') + '> is in sync with partner <' + opt('smem') + '>', 'Operation Succeeded']; }
  return ['Usage: DfsrDiag <command> [command options]', '', '  ReplicationState  - Display the status of replication', '  Backlog           - Display the backlog of files', '  PollAD            - Force the DFS Replication service to poll AD', '  SyncNow           - Force replication immediately'];
});
// Azure Connected Machine agent
const ARC = W.ARC;
nat('azcmagent', (S, args) => {
  const h = here(S), st = S.L.arc[h];
  if (!st) return ['\'azcmagent\' is not recognized as an internal or external command,', 'operable program or batch file.'];
  const a = args.map(low), opt = (k) => { const i = a.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
  if (a[0] === 'show') return ['Resource Name                           : ' + (st.status === 'Connected' ? h : ''), 'Resource Group Name                     : ' + (st.rg || ''), 'Resource Namespace                      : Microsoft.HybridCompute', 'Resource Id                             : ' + (st.status === 'Connected' ? '/subscriptions/' + ARC.sub + '/resourceGroups/' + st.rg + '/providers/Microsoft.HybridCompute/machines/' + h : ''), 'Subscription ID                         : ' + (st.status === 'Connected' ? ARC.sub : ''), 'Tenant ID                               : ' + (st.status === 'Connected' ? ARC.tenant : ''), 'VM ID                                   : ' + (st.status === 'Connected' ? low(W.guid('vm' + h)) : ''), 'Location                                : ' + (st.loc || ''), 'Cloud                                   : AzureCloud', 'Agent Version                           : 1.60.03246.2742', 'Agent Logfile                           : C:\\ProgramData\\AzureConnectedMachineAgent\\Log\\himds.log', 'Agent Status                            : ' + st.status, 'Agent Last Heartbeat                    : ' + (st.status === 'Connected' ? W.date(S.L).toISOString().slice(0, 19) + 'Z' : ''), 'Agent Error Code                        : ', 'Agent Error Details                     : ', 'Agent Error Timestamp                   : ', 'Using HTTPS Proxy                       : ', 'Proxy Bypass List                       : ', 'Cloud Provider                          : N/A', 'Dependent Service Status', '  Agent Service (himds)                 : running', '  Azure Arc Proxy (arcproxy)            : stopped', '  Extension Service (extensionservice)  : running', '  GC Service (gcarcservice)             : running'];
  if (a[0] === 'check') return ['INFO    Testing connectivity to endpoints that are needed to connect to Azure... This might take a few minutes.', 'INFO    Endpoint                                              Reachable  Private  TLS     Proxy', 'INFO    https://agentserviceapi.guestconfiguration.azure.com  true       false    ok      not used', 'INFO    https://francecentral-gas.guestconfiguration.azure.com true      false    ok      not used', 'INFO    https://gbl.his.arc.azure.com                         true       false    ok      not used', 'INFO    https://login.microsoftonline.com                     true       false    ok      not used', 'INFO    https://management.azure.com                          true       false    ok      not used', 'INFO    https://pas.windows.net                               true       false    ok      not used'];
  if (a[0] === 'disconnect') { S.L.arc[h] = { installed: true, status: 'Disconnected' }; return ['INFO    Deleting resource from Azure...', 'INFO    Successfully disconnected machine from Azure']; }
  if (a[0] === 'connect') {
    if (st.status === 'Connected') return ['FATAL   The machine is already connected to Azure. To change the connection, run azcmagent disconnect first.'];
    const missing = ['resource-group', 'tenant-id', 'location', 'subscription-id'].filter((k) => !opt(k));
    if (missing.length) return ['FATAL   Missing required flag(s): ' + missing.map((k) => '--' + k).join(', ')];
    if (!a.includes('--use-device-code') && !(opt('service-principal-id') && opt('service-principal-secret')) && !opt('access-token')) return ['FATAL   No authentication method was specified. Use --use-device-code, --service-principal-id with --service-principal-secret, or --access-token.'];
    if (opt('tenant-id') !== ARC.tenant) return ['ERROR   AADSTS90002: Tenant \'' + opt('tenant-id') + '\' not found. Check to make sure you have the correct tenant ID and are signing into the correct cloud.'];
    if (opt('subscription-id') !== ARC.sub) return ['ERROR   The subscription \'' + opt('subscription-id') + '\' could not be found.'];
    if (!/^(francecentral|francesouth|westeurope|northeurope)$/.test(low(opt('location')))) return ['ERROR   The provided location \'' + opt('location') + '\' is not available for resource type \'Microsoft.HybridCompute/machines\'.'];
    if (low(opt('resource-group')) !== 'rg-aurora-serveurs') return ['ERROR   Resource group \'' + opt('resource-group') + '\' could not be found.'];
    S.L.arc[h] = { installed: true, status: 'Connected', rg: 'rg-aurora-serveurs', loc: low(opt('location')), at: W.us(W.date(S.L)) };
    W.log(S.L, 'arc', { host: h });
    const out = ['INFO    Connecting machine to Azure... This might take a few minutes.', 'INFO    Testing connectivity to endpoints that are needed to connect to Azure... This might take a few minutes.'];
    if (a.includes('--use-device-code')) out.push('INFO    To sign in, use a web browser to open the page https://microsoft.com/devicelogin and enter the code ' + ['F7K2QHB9M', 'C4R8WZT2P', 'H9D3LMX6Q'][h.length % 3] + ' to authenticate.', 'INFO    Authentication completed (Sofiane a validé le code depuis son poste d’administration).');
    out.push('  20% [==>            ] ', '  80% [===========>   ] ', 'INFO    Creating resource in Azure...  Correlation ID=' + low(W.guid('corr' + h)) + ' Resource ID=/subscriptions/' + ARC.sub + '/resourceGroups/rg-aurora-serveurs/providers/Microsoft.HybridCompute/machines/' + h, '  100% [===============] ', 'INFO    Connected machine to Azure', 'INFO    Machine overview page: https://portal.azure.com/#@aurora-sport.fr/resource/subscriptions/' + ARC.sub + '/resourceGroups/rg-aurora-serveurs/providers/Microsoft.HybridCompute/machines/' + h + '/overview');
    return out;
  }
  return ['Azure Connected Machine Agent', '', 'Usage:', '  azcmagent [command]', '', 'Available Commands:', '  check       Run network connectivity checks', '  connect     Connects this machine to Azure', '  disconnect  Disconnects this machine from Azure', '  show        Gets machine metadata and Agent status'];
});
nat('ping', (S, args) => { const h = W.host(args.find((x) => !x.startsWith('-')) || ''); if (!h) return ['Ping request could not find host ' + (args[0] || '') + '. Please check the name and try again.']; const ip = W.hostInfo(h).ip; return ['', 'Pinging ' + low(h) + '.aurora.local [' + ip + '] with 32 bytes of data:', ...[0, 1, 2, 3].map(() => 'Reply from ' + ip + ': bytes=32 time<1ms TTL=128'), '', 'Ping statistics for ' + ip + ':', '    Packets: Sent = 4, Received = 4, Lost = 0 (0% loss),']; });
nat('wsusutil', (S, args) => (here(S) !== 'SRV-WSUS01' ? ['\'wsusutil\' is not recognized as an internal or external command,', 'operable program or batch file.'] : low(args[0]) === 'checkhealth' ? ['Checking health of the WSUS server. Results are written to the Application event log (source: Windows Server Update Services).'] : ['Usage: wsusutil [command]', '  checkhealth  configuressl  export  import  movecontent  postinstall  reset  usecustomwebsite']));

};
// Exemples affichés par Get-Help <commande> -Examples
W.HELPEX = {
  'Get-DnsServerZone': ['Get-DnsServerZone -ComputerName SRV-AD02', 'Get-DnsServerZone -Name aurora.local | Format-List ZoneName,DynamicUpdate,ReplicationScope'],
  'ConvertTo-DnsServerPrimaryZone': ['ConvertTo-DnsServerPrimaryZone -Name 20.10.10.in-addr.arpa -ReplicationScope Domain -Force'],
  'Add-DnsServerPrimaryZone': ['Add-DnsServerPrimaryZone -NetworkId 10.10.40.0/24 -ReplicationScope Domain -DynamicUpdate Secure'],
  'Set-DnsServerPrimaryZone': ['Set-DnsServerPrimaryZone -Name aurora.local -DynamicUpdate Secure'],
  'Set-DnsClientServerAddress': ['Set-DnsClientServerAddress -CimSession SRV-AD02 -InterfaceAlias Ethernet -ServerAddresses 10.10.20.10,127.0.0.1'],
  'Add-DhcpServerv4Scope': ['Add-DhcpServerv4Scope -Name Academie -StartRange 10.10.60.20 -EndRange 10.10.60.240 -SubnetMask 255.255.255.0 -LeaseDuration 08:00:00'],
  'Add-DhcpServerv4Failover': ['Add-DhcpServerv4Failover -Name "AD01-AD02-Academie" -PartnerServer SRV-AD02.aurora.local -ScopeId 10.10.60.0 -ServerRole Active -ReservePercent 5 -MaxClientLeadTime 01:00:00 -SharedSecret "..." -AutoStateTransition $true -StateSwitchInterval 01:00:00'],
  'Set-DhcpServerv4DnsSetting': ['Set-DhcpServerv4DnsSetting -DynamicUpdates Always -DeleteDnsRROnLeaseExpiry $true -NameProtection $true'],
  'New-GPLink': ['New-GPLink -Name "GPO-Postes-Demarrage" -Target "OU=Pilote,OU=Postes,OU=Aurora,DC=aurora,DC=local"', 'Get-GPO -Name X | New-GPLink -Target "OU=Postes,OU=Aurora,DC=aurora,DC=local" -LinkEnabled Yes'],
  'Set-GPRegistryValue': ['Set-GPRegistryValue -Name "GPO-Postes-Demarrage" -Key "HKLM\\Software\\Policies\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" -ValueName SyncForegroundPolicy -Type DWord -Value 1'],
  'Set-GPPermission': ['Set-GPPermission -Name "GPO-Support-Lecteurs" -TargetName "Authenticated Users" -TargetType Group -PermissionLevel GpoRead'],
  'Invoke-GPUpdate': ['Invoke-GPUpdate -Computer PC-TEST -Force -RandomDelayInMinutes 0'],
  'Get-GPResultantSetOfPolicy': ['Get-GPResultantSetOfPolicy -Computer PC-LEA -User lea -ReportType Html -Path C:\\Rapports\\rsop-lea.html'],
  'Backup-GPO': ['New-Item -ItemType Directory -Path C:\\Sauvegardes\\GPO', 'Backup-GPO -All -Path C:\\Sauvegardes\\GPO -Comment "Avant changement"'],
  'New-SmbShare': ['New-SmbShare -Name Commun -Path D:\\Partages\\Commun -FullAccess Everyone -FolderEnumerationMode AccessBased'],
  'Grant-SmbShareAccess': ['Grant-SmbShareAccess -Name Compta -AccountName "Authenticated Users" -AccessRight Change -Force'],
  'New-FsrmQuota': ['New-FsrmQuota -Path D:\\Partages\\Compta -Size 20GB', 'New-FsrmQuota -Path D:\\Profils -Template "Limite de 2 Go"'],
  'New-FsrmFileScreen': ['New-FsrmFileScreen -Path D:\\Partages -IncludeGroup "Fichiers exécutables" -Active'],
  'New-DfsnRoot': ['New-DfsnRoot -Path \\\\aurora.local\\Partages -TargetPath \\\\SRV-FICHIERS01\\Partages -Type DomainV2'],
  'Set-DfsrMembership': ['Set-DfsrMembership -GroupName RG-Commun -FolderName Commun -ComputerName SRV-FICHIERS01 -ContentPath D:\\Partages\\Commun -PrimaryMember $true -StagingPathQuotaInMB 10240 -Force'],
  'Get-DfsrBacklog': ['Get-DfsrBacklog -GroupName RG-Commun -FolderName Commun -SourceComputerName SRV-FICHIERS01 -DestinationComputerName SRV-FICHIERS02 -Verbose'],
  'Get-WsusUpdate': ['Get-WsusUpdate -Classification Security -Approval Unapproved -Status FailedOrNeeded'],
  'Approve-WsusUpdate': ['Get-WsusUpdate -Classification Critical -Approval Unapproved -Status FailedOrNeeded | Approve-WsusUpdate -Action Install -TargetGroupName "Serveurs-Pilote"'],
  'Invoke-WsusServerCleanup': ['Invoke-WsusServerCleanup -CleanupObsoleteUpdates -CleanupUnneededContentFiles -CleanupObsoleteComputers -DeclineExpiredUpdates'],
  'Set-NetFirewallRule': ['Set-NetFirewallRule -Name WSUS-8530-8531 -RemoteAddress 10.10.10.0/24,10.10.20.0/24'],
};
})(typeof window !== 'undefined' ? window : globalThis);
