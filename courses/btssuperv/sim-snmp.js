/* Uptime · Superviser (BTS SIO SISR) — simulateur, partie 4 : les mesures des machines et le protocole SNMP.
   Mesures (processeur, mémoire, débit) calculées pour n'importe quel instant, donc aussi dans le passé : les graphiques s'en servent.
   Agent Net-SNMP 5.9 (snmpd.conf lu au démarrage), base MIB, snmpget, snmpwalk, snmptranslate, sondes en ligne de commande. */
(function (G) {
'use strict';
const X = G.BSU;
const { BIN, C, GB, KINDS, PK, SBIN, can, dfRow, fmt, hash, isRoot, lpad, mkProc, node, opts, pad, pkg, svcOf } = X._;
const { ev, ip4, inNet, cidr, conf, joint, target, resolve, svcOn, nameOf, doc, lc } = X, jlog = X.jlog;

// ===================================================================== mesures : une valeur pour chaque instant
const rnd = (k, t) => hash(k + '|' + t) / 4294967295;
const lisse = (k, t, pas) => { const i = Math.floor(t / pas), f = t / pas - i; return rnd(k, i) * (1 - f) + rnd(k, i + 1) * f; };
const jour = t => { const d = new Date(t + 36e5), h = d.getUTCHours() + d.getUTCMinutes() / 60, w = d.getUTCDay(); return (w === 0 || w === 6 ? 0.35 : 1) * Math.max(0, Math.sin((h - 7) / 12 * Math.PI)); };
const PROF = { cpu: 9, amp: 16, mem: 42, in: 3, out: 5, io: 12 };
const prof = D => Object.assign({}, PROF, D.prof || {});
const pics = (p, t, k) => (p.pics || []).reduce((s, x) => { if (x.m && x.m !== k) return s; if (x.h != null) { const d = new Date(t + 36e5), m = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60, a = x.h * 60; return m >= a && m < a + x.min ? s + x.add : s; } return t >= x.de && t < (x.a == null ? Infinity : x.a) ? s + x.add : s; }, 0);
const borne = v => Math.max(0, Math.min(100, v));
const M = X.mesure = {
  cpu: (D, t) => { const p = prof(D); return borne(p.cpu + p.amp * jour(t) + (lisse(D.name + 'c', t, 24e4) - 0.5) * 9 + pics(p, t, 'cpu')); },
  mem: (D, t) => { const p = prof(D); return borne(p.mem + 6 * jour(t) + (lisse(D.name + 'm', t, 36e5) - 0.5) * 3 + pics(p, t, 'mem')); },
  net: (D, t, sens = 'in', i = 1) => { const p = prof(D), b = sens === 'in' ? p.in : p.out; return borne((b + b * 5 * jour(t)) / Math.sqrt(i) + (lisse(D.name + sens + i, t, 3e5) - 0.5) * b * 1.4 + pics(p, t, 'net')); },
  rta: (D, t) => +(0.35 + (prof(D).rta || 0) + lisse(D.name + 'r', t, 6e4) * 0.4 + pics(prof(D), t, 'rta')).toFixed(3),
  web: (D, t) => +(0.031 + (prof(D).web || 0) + lisse(D.name + 'w', t, 12e4) * 0.04 + pics(prof(D), t, 'web')).toFixed(3),
};
// charge moyenne sur 1, 5 et 15 minutes, tirée de l'occupation du processeur
const coeurs = D => (D.prof || {}).coeurs || 2;
const charge = (D, t) => [60, 300, 900].map(w => +([0, 1, 2, 3].reduce((s, k) => s + M.cpu(D, t - k * w * 250), 0) / 4 / 100 * coeurs(D)).toFixed(2));
// disques d'une machine : ceux du système de fichiers simulé pour Linux, un tableau fixe pour les autres
const disques = D => D.os === 'debian' ? D.mounts.filter(m => m.fs === 'ext4').map(m => { const r = dfRow(D, m); return { mp: m.mp, size: m.size, used: r.used, pct: 100 * r.used / m.size }; }) : (D.disques || []).map(d => ({ mp: d.mp, size: d.size, used: d.size * d.pct / 100, pct: d.pct }));
// occupation d'un disque à un instant passé : la pente connue de la machine, avec un léger bruit
const disqueAt = (L, D, mp, t) => { const d = disques(D).find(x => x.mp === mp); if (!d) return null; const s = ((prof(D).pente || {})[mp]) || 0.02; const bas = ((prof(D).plancher || {})[mp]) || 0; return borne(Math.max(Math.min(bas, d.pct), d.pct - Math.max(0, L.now - t) / 864e5 * s) + (t < L.now - 6e4 ? (rnd(D.name + mp, Math.floor(t / 36e5)) - 0.5) * 0.3 : 0)); };
Object.assign(X, { coeurs, charge, disques, disqueAt });
// cartes réseau, avec leurs compteurs d'octets : le compteur grandit toujours, on lit un débit en comparant deux relevés
function cartes(D) { if (D.ports) return D.ports; return D.os === 'debian' ? [{ i: 1, n: 'lo', sp: 10, up: true }, { i: 2, n: 'ens18', sp: 1000, up: !!D.ip && !D.off }] : [{ i: 1, n: 'eth0', sp: 1000, up: !D.off }]; }
const compteur = (L, D, p, sens) => { if (p.n === 'lo') return 48211 + Math.floor((L.now - D.boot0) / 1000) * 12; let s = 0; const a = L.now - 36e5; for (let k = 0; k < 12; k++) s += M.net(D, a + k * 3e5, sens, p.i) / 100 * p.sp * 1e6 / 8 * 300; return Math.floor((L.now - (D.boot0 || L.boot)) / 36e5 * s / 7) + Math.floor(L.now / 1000) % 100000 * Math.floor(p.sp * 3); };
X.cartes = cartes; X.compteur = compteur;

// ===================================================================== l'arbre des objets (MIB) : nom, OID, lignes d'un appareil
const NOMS = { system: '1.3.6.1.2.1.1', sysDescr: '1.3.6.1.2.1.1.1', sysObjectID: '1.3.6.1.2.1.1.2', sysUpTime: '1.3.6.1.2.1.1.3', sysUpTimeInstance: '1.3.6.1.2.1.1.3.0', sysContact: '1.3.6.1.2.1.1.4', sysName: '1.3.6.1.2.1.1.5', sysLocation: '1.3.6.1.2.1.1.6', interfaces: '1.3.6.1.2.1.2', ifNumber: '1.3.6.1.2.1.2.1', ifTable: '1.3.6.1.2.1.2.2', ifDescr: '1.3.6.1.2.1.2.2.1.2', ifSpeed: '1.3.6.1.2.1.2.2.1.5', ifOperStatus: '1.3.6.1.2.1.2.2.1.8', ifInErrors: '1.3.6.1.2.1.2.2.1.14', ifXTable: '1.3.6.1.2.1.31.1.1', ifHCInOctets: '1.3.6.1.2.1.31.1.1.1.6', ifHCOutOctets: '1.3.6.1.2.1.31.1.1.1.10', ifHighSpeed: '1.3.6.1.2.1.31.1.1.1.15', ifAlias: '1.3.6.1.2.1.31.1.1.1.18', host: '1.3.6.1.2.1.25', hrSystemUptime: '1.3.6.1.2.1.25.1.1', hrSystemProcesses: '1.3.6.1.2.1.25.1.6', hrStorage: '1.3.6.1.2.1.25.2', hrStorageTable: '1.3.6.1.2.1.25.2.3', hrStorageDescr: '1.3.6.1.2.1.25.2.3.1.3', hrStorageAllocationUnits: '1.3.6.1.2.1.25.2.3.1.4', hrStorageSize: '1.3.6.1.2.1.25.2.3.1.5', hrStorageUsed: '1.3.6.1.2.1.25.2.3.1.6', hrProcessorTable: '1.3.6.1.2.1.25.3.3', hrProcessorLoad: '1.3.6.1.2.1.25.3.3.1.2', laTable: '1.3.6.1.4.1.2021.10', laLoad: '1.3.6.1.4.1.2021.10.1.3', cpmCPUTotal5minRev: '1.3.6.1.4.1.9.9.109.1.1.1.1.8', 'mib-2': '1.3.6.1.2.1', enterprises: '1.3.6.1.4.1' };
const MIBOF = n => /^sys/.test(n) ? (n === 'sysUpTimeInstance' ? 'DISMAN-EVENT-MIB' : 'SNMPv2-MIB') : /^if|^interfaces/.test(n) ? 'IF-MIB' : /^(hr|host)/.test(n) ? 'HOST-RESOURCES-MIB' : /^la/.test(n) ? 'UCD-SNMP-MIB' : /^cpm/.test(n) ? 'CISCO-PROCESS-MIB' : 'SNMPv2-SMI';
const oidCmp = (a, b) => { const p = a.split('.').map(Number), q = b.split('.').map(Number); for (let i = 0; i < Math.min(p.length, q.length); i++) if (p[i] !== q[i]) return p[i] - q[i]; return p.length - q.length; };
function toOid(s) { const b = String(s).replace(/^\./, '').replace(/^[\w-]+::/, ''); if (/^\d+(\.\d+)*$/.test(b)) return b; const [n, ...r] = b.split('.'); return NOMS[n] ? [NOMS[n], ...r].join('.') : null; }
function toName(oid) { let best = null; for (const n in NOMS) if ((oid === NOMS[n] || oid.startsWith(NOMS[n] + '.')) && (!best || NOMS[n].length > NOMS[best].length)) best = n; return best ? `${MIBOF(best)}::${best}${oid.slice(NOMS[best].length)}` : `iso${oid.slice(1)}`; }
const ticks = ms => Math.floor(ms / 10);
function tickTxt(n) { const s = Math.floor(n / 100), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, z = k => String(k).padStart(2, '0'); return `(${n}) ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${h}:${z(m)}:${z(x)}.${z(n % 100)}`; }
const DESCR = { switch: 'Cisco IOS Software [Dublin], Catalyst L3 Switch Software (CAT9K_LITE_IOSXE), Version 17.12.4, RELEASE SOFTWARE (fc1)', imprimante: 'HP ETHERNET MULTI-ENVIRONMENT', 'pare-feu': 'Palo Alto Networks PA-3400 series firewall', windows: 'Hardware: Intel64 Family 6 - Software: Windows Version 6.3 (Build 26100 Multiprocessor Free)' };
function lignes(L, D) {
  const o = [], add = (n, sfx, t, v) => o.push({ oid: `${NOMS[n]}${sfx == null ? '' : '.' + sfx}`, t, v }), lin = D.os === 'debian', cfg = lin ? D.snmp || {} : D.snmp || {}, up = L.now - (lin ? D.snmpT || D.boot : L.boot - 5.88e9);
  add('sysDescr', 0, 'STRING', lin ? `Linux ${D.name} ${D.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64` : DESCR[D.kind] || D.kind); add('sysObjectID', 0, 'OID', lin ? 'NET-SNMP-MIB::netSnmpAgentOIDs.10' : `SNMPv2-SMI::enterprises.${D.kind === 'switch' ? '9.1.2694' : D.kind === 'imprimante' ? '11.2.3.9.1' : '311.1.1.3.1.2'}`);
  add('sysUpTimeInstance', null, 'Timeticks', tickTxt(ticks(up))); add('sysContact', 0, 'STRING', cfg.contact || ''); add('sysName', 0, 'STRING', cfg.name || D.name); add('sysLocation', 0, 'STRING', cfg.location || '');
  const P = cartes(D); add('ifNumber', 0, 'INTEGER', P.length); for (const p of P) { add('ifDescr', p.i, 'STRING', p.n); add('ifSpeed', p.i, 'Gauge32', Math.min(4294967295, p.sp * 1e6)); add('ifOperStatus', p.i, 'INTEGER', p.up ? 'up(1)' : 'down(2)'); add('ifInErrors', p.i, 'Counter32', p.err || 0); add('ifHCInOctets', p.i, 'Counter64', p.up ? compteur(L, D, p, 'in') : 0); add('ifHCOutOctets', p.i, 'Counter64', p.up ? compteur(L, D, p, 'out') : 0); add('ifHighSpeed', p.i, 'Gauge32', p.sp); add('ifAlias', p.i, 'STRING', p.d || ''); }
  if (D.kind === 'switch') add('cpmCPUTotal5minRev', 7, 'Gauge32', Math.round(M.cpu(D, L.now)));
  if (lin || D.kind === 'windows') {
    add('hrSystemUptime', 0, 'Timeticks', tickTxt(ticks(L.now - (D.boot || L.boot)))); add('hrSystemProcesses', 0, 'Gauge32', lin ? D.procs.length + 84 : 142); const T = (D.mem || 8192) * 1024, ds = disques(D);
    const st = [[1, 'Physical memory', 1024, T, T * M.mem(D, L.now) / 100], ...ds.map((d, i) => [31 + i, d.mp, 4096, d.size / 4096, d.used / 4096])]; for (const [i, n, u, s, x] of st) { add('hrStorageDescr', i, 'STRING', n); add('hrStorageAllocationUnits', i, 'INTEGER', `${u} Bytes`); add('hrStorageSize', i, 'INTEGER', Math.floor(s)); add('hrStorageUsed', i, 'INTEGER', Math.floor(x)); }
    for (let k = 0; k < coeurs(D); k++) add('hrProcessorLoad', 196608 + k, 'INTEGER', Math.round(borne(M.cpu(D, L.now) + (k % 2 ? 2 : -2))));
  }
  if (lin) charge(D, L.now).forEach((v, i) => add('laLoad', i + 1, 'STRING', v.toFixed(2)));
  return o.sort((a, b) => oidCmp(a.oid, b.oid));
}
X.mib = lignes; X.toOid = toOid; X.toName = toName; X.NOMS = NOMS;

// ===================================================================== snmpd.conf
const SCONF = '/etc/snmp/snmpd.conf', SVAR = '/var/lib/snmp/snmpd.conf';
const SNMPDEF = `###########################################################################
#
# snmpd.conf
# An example configuration file for configuring the Net-SNMP agent ('snmpd')
# See snmpd.conf(5) man page for details
#
###########################################################################
# SECTION: System Information Setup
#
sysLocation    Sitting on the Dock of the Bay
sysContact     Me <me@example.org>
sysServices    72

###########################################################################
# SECTION: Agent Operating Mode
#
master  agentx

# agentaddress: The IP address and port number that the agent will listen on.
#   By default the agent listens to any and all traffic from any
#   interface on the default SNMP port (161).
agentaddress  127.0.0.1,[::1]

###########################################################################
# SECTION: Access Control Setup
#
view   systemonly  included   .1.3.6.1.2.1.1
view   systemonly  included   .1.3.6.1.2.1.25.1

# rocommunity: a SNMPv1/SNMPv2c read-only access community name
#   arguments:  community [default|hostname|network/bits] [oid | -V view]
rocommunity  public default -V systemonly
rocommunity6 public default -V systemonly
`;
const SKW = ['syslocation', 'syscontact', 'sysname', 'sysservices', 'sysdescr', 'master', 'agentaddress', 'view', 'rocommunity', 'rwcommunity', 'rocommunity6', 'rwcommunity6', 'rouser', 'rwuser', 'createuser', 'includedir', 'includefile', 'disk', 'includealldisks', 'load', 'proc', 'dontlogtcpwrappersconnects', 'com2sec', 'group', 'access', 'trapsink', 'trap2sink', 'smuxsocket', 'agentuser', 'agentgroup'];
const mots = l => (l.match(/"[^"]*"|\S+/g) || []).map(w => w.replace(/^"|"$/g, ''));
function snmpdParse(H, files) {
  const o = { listen: null, views: {}, com: [], users: {}, ro: [], warn: [], location: '', contact: '', name: '' };
  const src = files || [[SCONF, (node(H, SCONF) || {}).c], [SVAR, (node(H, SVAR) || {}).c]];
  for (const [f, txt] of src) String(txt || '').split('\n').forEach((l, i) => {
    l = l.replace(/^\s*#.*/, '').trim(); if (!l) return; const w = mots(l), k = lc(w[0]), bad = m => o.warn.push(`${f}: line ${i + 1}: ${m}`);
    if (!SKW.includes(k)) { bad(`Warning: Unknown token: ${w[0]}.`); return; }
    if (k === 'syslocation') o.location = w.slice(1).join(' '); if (k === 'syscontact') o.contact = w.slice(1).join(' '); if (k === 'sysname') o.name = w.slice(1).join(' ');
    if (k === 'agentaddress') { if (!w[1]) return bad('Error: missing agentaddress'); o.listen = (o.listen || []).concat(w[1].split(',').map(a => { const m = /^(?:(udp|tcp|udp6)\d?:)?(?:\[([^\]]*)\]|([\d.]+(?=:|$)|\*|[A-Za-z][\w.-]*)?)?:?(\d+)?$/i.exec(a); if (!m) return { bad: a }; let ip = m[3] || (m[2] != null ? m[2] : '0.0.0.0'), port = +(m[4] || 161); if (/^\d+$/.test(ip) && !m[4]) { port = +ip; ip = '0.0.0.0'; } return { ip: ip === '*' ? '0.0.0.0' : ip, port, v6: m[2] != null || lc(m[1]) === 'udp6' }; })); }
    if (k === 'view') { const oid = toOid(w[3] || ''); if (!w[3] || !/^(included|excluded)$/.test(w[2]) || !oid) return bad(!w[3] ? 'Error: missing arguments' : 'Error: bad SUBTREE object id'); (o.views[w[1]] = o.views[w[1]] || []).push([w[2] === 'included', oid]); }
    if (k === 'rocommunity' || k === 'rwcommunity') { if (!w[1]) return bad('Error: missing COMMUNITY name'); let s = w[2] || 'default', v = null, sub = null; const net = s === 'default' ? { n: 0, l: 0 } : ip4(s) != null ? { n: ip4(s), l: 32 } : cidr(s); if (!net) return bad(`Error: Unknown host or network: ${s}`); if (w[3] === '-V') v = w[4]; else if (w[3]) sub = toOid(w[3]); o.com.push({ c: w[1], net, view: v, sub, rw: k === 'rwcommunity', src: s }); }
    if (k === 'createuser') { let a = w.slice(1); if (a[0] === '-e') a = a.slice(2); if (a[1] && !/^(MD5|SHA(-\d+)?)$/i.test(a[1])) return bad('Error: unknown authentication protocol'); if (a[2] && a[2].length < 8) return bad('Error: could not generate the authentication key from the supplied pass phrase'); if (a[4] && a[4].length < 8) return bad('Error: could not generate the privacy key from the supplied pass phrase'); o.users[a[0]] = { auth: a[1] ? a[1].toUpperCase() : null, ak: a[2], priv: a[3] ? a[3].toUpperCase() : null, pk: a[4] || a[2] }; }
    if (k === 'rouser' || k === 'rwuser') { if (!w[1]) return bad('Error: no USER specified'); const lvl = lc(w[2] || 'auth'), n = { noauth: 0, auth: 1, authnopriv: 1, priv: 2, authpriv: 2 }[lvl]; o.ro.push({ u: w[1], min: n == null ? 1 : n, view: w[3] === '-V' ? w[4] : null, sub: w[3] && w[3] !== '-V' ? toOid(w[3]) : null }); }
  });
  if (!o.listen) o.listen = [{ ip: '0.0.0.0', port: 161 }]; return o;
}
X.snmpdParse = snmpdParse;
X.UNIT['snmpd.service'] = ['Simple Network Management Protocol (SNMP) Daemon.', 'man:snmpd(8)', '/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux,mteTrigger,mteTriggerConf -f', 'multi-user.target'];
pkg('libsnmp-base', '5.9.4+dfsg-2', 'SNMP configuration script, MIBs and documentation', [], { size: 1740 }); pkg('snmpd', '5.9.4+dfsg-2', 'SNMP (Simple Network Management Protocol) agents', [SBIN + 'snmpd'], { units: ['snmpd.service'], size: 162, deps: ['libsnmp-base'], conf: ['/etc/snmp/snmpd.conf'] });
pkg('snmp', '5.9.4+dfsg-2', 'SNMP (Simple Network Management Protocol) applications', [BIN + 'snmpget', BIN + 'snmpwalk', BIN + 'snmptranslate'], { size: 700, deps: ['libsnmp-base'] }); pkg('snmp-mibs-downloader', '1.7', 'install and manage Management Information Base (MIB) files', [], { size: 5400 });
X.PF.snmpd = ({ H, D, F, U }) => { U('Debian-snmp', 114); D('/etc/snmp'); D('/etc/snmp/snmpd.conf.d'); D('/var/lib/snmp', 0o755, 114, 114); F(SCONF, SNMPDEF, 0o600); F(SVAR, '#\n# net-snmp (or ucd-snmp) persistent data file.\n# PLEASE STORE YOUR USER CONFIGURATION OPTIONS ELSEWHERE.\n#\n', 0o600, 114, 114); };
X.PF.snmp = ({ D, F }) => { D('/etc/snmp'); F('/etc/snmp/snmp.conf', '# As the snmp packages come without MIB files due to license reasons, loading\n# of MIBs is disabled by default. If you added the MIBs you can reenable\n# loading them by commenting out the following line.\nmibs :\n'); };
KINDS['snmpd.service'] = { ident: 'snmpd', start(L, H, name) {
  const cfg = snmpdParse(H), pid = H.nextPid, lg = (m, p = 6) => jlog(L, H, 'snmpd', m, p, { unit: name, pid }), bad = cfg.listen.find(a => a.bad || (!a.v6 && !['0.0.0.0', '127.0.0.1', H.ip, 'localhost'].includes(a.ip))); for (const w of cfg.warn) lg(w, 4);
  if (bad) { H.nextPid++; lg(`Error opening specified endpoint "${bad.bad || `udp:${bad.ip}:${bad.port}`}"`, 3); lg('Server Exiting with code 1', 3); return { ok: false, code: '1/FAILURE', exec: { pid, exe: '/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux,mteTrigger,mteTriggerConf -f', code: 1 } }; }
  H.snmp = cfg; H.snmpT = L.now; const p = mkProc(H, { user: 'Debian-+', cmd: '/usr/sbin/snmpd -LOw -u Debian-snmp -g Debian-snmp -I -smux,mteTrigger,mteTriggerConf -f', comm: 'snmpd', svc: name, rss: 13900, mem: 0.4, ports: cfg.listen.filter(a => !a.v6).map(a => ({ proto: 'udp', addr: a.ip === 'localhost' ? '127.0.0.1' : a.ip, port: a.port })) }); lg('NET-SNMP version 5.9.4.pre2'); return { ok: true, pid: p.pid }; } };
C.snmpd = c => { c.err('(simulation) snmpd se pilote avec systemctl.\n'); return 1; };

// ===================================================================== poser une question SNMP à une machine
// cred = { v: '2c', com } ou { v: '3', user, lvl: 'authPriv', a, A, x, X } ; réponse : { err } ou { rows, D }
const vueOk = (cfg, a, oid) => { if (a.sub) return oid === a.sub || oid.startsWith(a.sub + '.'); if (!a.view) return true; let r = false, n = -1; for (const [inc, o] of cfg.views[a.view] || []) if ((oid === o || oid.startsWith(o + '.')) && o.length > n) { r = inc; n = o.length; } return r; };
function snmpAsk(L, from, ip, cred) {
  const TO = { err: 'timeout' }; if (!joint(L, from, ip)) return TO; const D = target(L, from, ip); if (!D || D.off) return TO; const src = inNet(ip, ip4('127.0.0.0'), 8) ? '127.0.0.1' : conf(L, from).ip; let cfg = D.snmp, T = D;
  if (D.os === 'debian') { if (!svcOn(D, 'snmpd') || !cfg.listen.some(a => !a.v6 && a.port === 161 && (a.ip === '0.0.0.0' || a.ip === ip || (a.ip === D.ip && ip === D.ip)))) return TO; } else if (!cfg) return TO;
  if (cred.v === '1' && D.kind === 'switch') return TO;
  if (cred.v !== '3') { const a = cfg.com.find(x => x.c === cred.com && inNet(src, x.net.n, x.net.l)); if (!a) return TO; return { D: T, rows: lignes(L, D).filter(r => vueOk(cfg, a, r.oid)) }; }
  const u = cfg.users[cred.user]; if (!u) return { err: 'Unknown user name' }; const lvl = { noAuthNoPriv: 0, authNoPriv: 1, authPriv: 2 }[cred.lvl || 'noAuthNoPriv'];
  if (lvl >= 1) { if (!cred.A) return { err: 'usage' }; if (!u.auth || (cred.a || 'MD5').toUpperCase() !== u.auth || cred.A !== u.ak) return { err: 'Authentication failure (incorrect password, community or key)' }; } if (lvl === 2 && (!u.priv || !/^AES/.test((cred.x || 'DES').toUpperCase()) !== !/^AES/.test(u.priv) || cred.X !== u.pk)) return TO;
  const a = cfg.ro.find(x => x.u === cred.user && (!x.net || inNet(src, x.net.n, x.net.l))); if (!a || lvl < a.min) return { err: 'authorizationError (access denied to that object)' }; return { D: T, rows: lignes(L, D).filter(r => vueOk(cfg, a, r.oid)) };
}
X.snmpAsk = snmpAsk;
const mibsOn = H => { const n = node(H, '/etc/snmp/snmp.conf'); return !!H.pkgs['snmp-mibs-downloader'] && !(n && /^\s*mibs\s*:/m.test(n.c || '')); };
const val = (r, q) => q ? (r.t === 'Timeticks' ? r.v.replace(/^\(\d+\) /, '') : r.v) : `${r.t}: ${r.v}`;
function snmpCmd(name, walk) {
  return (c, a) => {
    const L = c.L, H = c.H, f = {}, pos = []; let q = '', num = false;
    for (let i = 0; i < a.length; i++) { const x = a[i], m = /^-([vculaAxXtr])(.*)$/.exec(x); if (m) { f[m[1]] = m[2] || a[++i]; continue; } if (/^-O/.test(x)) { q += x.slice(2); continue; } if (x[0] === '-' && x.length > 1) { c.err(`${name}: invalid option -- '${x[1]}'\nUSAGE: ${name} [OPTIONS] AGENT OID\n`); return 1; } pos.push(x); }
    num = q.includes('n'); const v = f.v || '3', ag = pos[0]; if (!['1', '2c', '3'].includes(v)) { c.err(`Invalid version specified after -v flag: ${v}\n`); return 1; } if (!ag) { c.err(`${name}: No hostname specified.\nUSAGE: ${name} [OPTIONS] AGENT OID\n`); return 1; } if (v !== '3' && !f.c) { c.err(`${name}: No community name specified.\n`); return 1; } if (v === '3' && !f.u) { c.err(`${name}: No securityName specified\n`); return 1; } if (!walk && !pos[1]) { c.err('Missing object name\n'); return 1; }
    if (v === '3' && /auth/i.test(f.l || '') && f.l !== 'noAuthNoPriv' && (!f.A || (f.l === 'authPriv' && !f.X))) { c.err(`${name}: Error: passphrase chosen is below the length requirements of the USM (min=8).\n`); return 1; } if (f.l && !['noAuthNoPriv', 'authNoPriv', 'authPriv'].includes(f.l)) { c.err(`Invalid security level specified after -l flag: ${f.l}\n`); return 1; }
    const want = (pos.length > 1 ? pos.slice(1) : ['1.3.6.1.2.1']), on = mibsOn(H), oids = []; for (const w of want) { const isN = /^\.?\d[\d.]*$/.test(w), o = isN || on || w === 'system' ? toOid(w) : null; if (!o) { c.err(`${w}: Unknown Object Identifier${on ? ' (Sub-id not found: (top) -> ' + w.split('.')[0].replace(/^.*::/, '') + ')' : ''}\n`); return 1; } oids.push([o, w]); }
    const r = resolve(L, H, ag); if (!r) { c.err(`${name}: Unknown host (${ag}) (No such file or directory)\n`); return 1; } const cred = v === '3' ? { v, user: f.u, lvl: f.l, a: f.a, A: f.A, x: f.x, X: f.X } : { v, com: f.c }, R = snmpAsk(L, H, r.ip, cred); if (c.S) ev(L, 'snmp', { h: H.name, to: nameOf(L, r.ip), v, com: f.c || null, user: f.u || null, lvl: f.l || null, oid: oids.map(o => o[0]).join(' '), walk, ok: !R.err && R.rows.some(x => oids.some(([o]) => x.oid === o || x.oid.startsWith(o + '.'))), err: R.err || null });
    if (R.err) { L.now += R.err === 'timeout' ? 5000 : 0; c.err(R.err === 'timeout' ? `Timeout: No Response from ${ag}${walk ? '' : '.'}\n` : /^author/.test(R.err) ? `Error in packet.\nReason: ${R.err}\n` : `${name}: ${R.err}\n`); return 1; }
    const nm = o => num ? '.' + o : on ? toName(o) : 'iso' + o.slice(1), line = x => q.includes('v') ? val(x, q.includes('q')) : `${nm(x.oid)}${q.includes('q') ? ' ' : ' = '}${val(x, q.includes('q'))}`; let code = 0;
    for (const [o] of oids) { const rows = walk ? R.rows.filter(x => x.oid === o || x.oid.startsWith(o + '.')) : R.rows.filter(x => x.oid === o); if (!rows.length) { c.out(`${nm(o)} = ${walk ? 'No Such Object available on this agent at this OID' : 'No Such Instance currently exists at this OID'}\n`); continue; } c.out(rows.map(line).join('\n') + '\n'); } return code;
  };
}
C.snmpget = snmpCmd('snmpget', false); C.snmpwalk = snmpCmd('snmpwalk', true);
C.snmptranslate = (c, a) => { const num = a.some(x => /^-O\w*n/.test(x)), w = a.filter(x => x[0] !== '-')[0]; if (!w) { c.err('USAGE: snmptranslate [OPTIONS] OID [OID]...\n'); return 1; } const o = toOid(w); if (!o || (!mibsOn(c.H) && !/^\.?\d/.test(w))) { c.err(`${w}: Unknown Object Identifier\n`); return 2; } if (c.S) ev(c.L, 'translate', { oid: o }); c.out((num ? '.' + o : mibsOn(c.H) ? toName(o) : 'iso' + o.slice(1)) + '\n'); return 0; };
doc('snmpget', 'communicates with a network entity using SNMP GET requests', 'snmpget [COMMON OPTIONS] AGENT OID [OID]...', 'snmpget pose une question précise à un agent SNMP. -v 2c : la version, -c : la communauté, puis la machine, puis l\'objet demandé.', [['-v 1|2c|3', 'specifies SNMP version to use'], ['-c COMMUNITY', 'set the community string'], ['-u USER', 'set security name (v3)'], ['-l LEVEL', 'set security level (noAuthNoPriv|authNoPriv|authPriv)'], ['-a PROTOCOL', 'set authentication protocol'], ['-A PASSPHRASE', 'set authentication protocol pass phrase'], ['-x PROTOCOL', 'set privacy protocol'], ['-X PASSPHRASE', 'set privacy protocol pass phrase']], 1);
doc('snmpwalk', 'retrieve a subtree of management values using SNMP GETNEXT requests', 'snmpwalk [COMMON OPTIONS] AGENT [OID]', 'snmpwalk parcourt toute une branche. Mêmes options que snmpget.', [['-v 1|2c|3', 'specifies SNMP version to use'], ['-c COMMUNITY', 'set the community string'], ['-On', 'print OIDs numerically']], 1);
doc('snmptranslate', 'translate MIB OID names between numeric and textual forms', 'snmptranslate [-On] OID', 'snmptranslate traduit un nom d\'objet en numéro (-On), ou l\'inverse.', [['-On', 'print OIDs numerically']], 1);

// ===================================================================== les sondes, telles que Centreon les lance (code de retour 0, 1, 2 ou 3)
const ETAT = X.ETAT = ['OK', 'WARNING', 'CRITICAL', 'UNKNOWN'];
const seuil = (v, w, c) => c != null && v > c ? 2 : w != null && v > w ? 1 : 0;
const go = b => (b / GB).toFixed(2) + ' GB';
// une sonde : (L, machine qui teste, adresse, réglages) → { st, out, perf, v }
const SONDE = X.SONDE = {
  ping(L, H, ip, o) { const D = target(L, H, ip), ok = joint(L, H, ip) && D && !D.off; const w = o.w || [200, 20], c = o.c || [400, 50]; if (!ok) return { st: 2, v: null, pl: 100, out: 'CRITICAL - Host Unreachable (' + ip + ')', perf: '' }; const t = M.rta(D, L.now), pl = Math.round(pics(prof(D), L.now, 'loss')); const st = t > c[0] || pl >= c[1] ? 2 : t > w[0] || pl >= w[1] ? 1 : 0; return { st, v: t, pl, out: `PING ${ETAT[st]} - Packet loss = ${pl}%, RTA = ${t.toFixed(2)} ms`, perf: `rta=${t.toFixed(6)}ms;${w[0].toFixed(6)};${c[0].toFixed(6)};0.000000 pl=${pl}%;${w[1]};${c[1]};0` }; },
  http(L, H, ip, o) { const m = L.mute; L.mute = true; let r; try { r = X.httpReq(L, H, `http://${o.host || ip}${o.port ? ':' + o.port : ''}${o.uri || '/'}`, () => ({ ip }), 'check_http/v2.4'); } finally { L.mute = m; } if (r.err) return { st: 2, v: null, out: joint(L, H, ip) ? `connect to address ${ip} and port ${o.port || 80}: Connection refused\nHTTP CRITICAL - Unable to open TCP socket` : 'CRITICAL - Socket timeout after 10 seconds', perf: '' }; const D = target(L, H, ip), t = M.web(D, L.now), n = 230 + (r.body || '').length, st = Math.max(r.code >= 500 ? 2 : r.code >= 400 ? 1 : 0, seuil(t, o.w, o.c)); return { st, v: t, code: r.code, out: `HTTP ${ETAT[st]}: HTTP/1.1 ${r.code} ${{ 200: 'OK', 403: 'Forbidden', 404: 'Not Found', 503: 'Service Unavailable' }[r.code] || ''} - ${n} bytes in ${t.toFixed(3)} second response time`, perf: `time=${t.toFixed(6)}s;${o.w != null ? (+o.w).toFixed(6) : ''};${o.c != null ? (+o.c).toFixed(6) : ''};0.000000;10.000000 size=${n}B;;;0` }; },
  tcp(L, H, ip, o) { const D = target(L, H, ip); if (!joint(L, H, ip) || !D) return { st: 2, v: null, out: 'CRITICAL - Socket timeout after 10 seconds', perf: '' }; const on = D.os === 'debian' ? D.procs.some(p => (p.ports || []).some(x => x.proto === 'tcp' && x.port === +o.port && x.addr !== '127.0.0.1')) : (D.tcp || []).includes(+o.port); if (!on) return { st: 2, v: null, out: `connect to address ${ip} and port ${o.port}: Connection refused`, perf: '' }; const t = M.rta(D, L.now) / 1000, st = seuil(t, o.w, o.c); return { st, v: t, out: `TCP ${ETAT[st]} - ${t.toFixed(3)} second response time on ${ip} port ${o.port}`, perf: `time=${t.toFixed(6)}s;;;0.000000;10.000000` }; },
  snmp(L, H, ip, o) { const r = snmpAsk(L, H, ip, o.cred || {}); if (r.err) return { st: 3, v: null, out: r.err === 'timeout' ? 'UNKNOWN: SNMP GET Request: Timeout' : `UNKNOWN: SNMP GET Request: ${r.err}`, perf: '' }; const D = r.D, g = n => r.rows.filter(x => x.oid === NOMS[n] || x.oid.startsWith(NOMS[n] + '.')), rien = { st: 3, v: null, out: 'UNKNOWN: SNMP Table Request: Cant get a single value.', perf: '' }, z = (st, v, out, perf) => ({ st, v, out: `${ETAT[st]}: ${out}`, perf });
    if (o.mode === 'cpu') { const l = D.kind === 'switch' ? g('cpmCPUTotal5minRev') : g('hrProcessorLoad'); if (!l.length) return rien; const v = l.reduce((s, x) => s + x.v, 0) / l.length; return z(seuil(v, o.w, o.c), v, `${l.length} CPU(s) average usage is ${v.toFixed(2)} %`, `'total_cpu_avg'=${v.toFixed(2)}%;${o.w != null ? '0:' + o.w : ''};${o.c != null ? '0:' + o.c : ''};0;100`); }
    if (o.mode === 'memory') { if (!g('hrStorageUsed').length) return rien; const T = (D.mem || 8192) / 1024 * GB, v = M.mem(D, L.now); return z(seuil(v, o.w, o.c), v, `Ram Total: ${go(T)} Used (-buffers/cache): ${go(T * v / 100)} (${v.toFixed(2)}%) Free: ${go(T * (1 - v / 100))} (${(100 - v).toFixed(2)}%)`, `'used'=${Math.round(T * v / 100)}B;${o.w != null ? '0:' + Math.round(T * o.w / 100) : ''};${o.c != null ? '0:' + Math.round(T * o.c / 100) : ''};0;${Math.round(T)}`); }
    if (o.mode === 'load') { const l = g('laLoad'); if (!l.length) return rien; const v = l.map(x => +x.v), w = [].concat(o.w == null ? [] : o.w), k = [].concat(o.c == null ? [] : o.c), st = Math.max(...v.map((x, i) => seuil(x, w[i], k[i]))); return z(st, v[1], `Load average: ${l.map(x => x.v).join(', ')}`, v.map((x, i) => `'load${[1, 5, 15][i]}'=${x.toFixed(2)};${w[i] != null ? '0:' + w[i] : ''};${k[i] != null ? '0:' + k[i] : ''};0;`).join(' ')); }
    if (o.mode === 'storage') { if (!g('hrStorageDescr').length) return rien; const d = disques(D).find(x => x.mp === (o.name || '/')); if (!d) return { st: 3, v: null, out: 'UNKNOWN: No storage found.', perf: '' }; return z(seuil(d.pct, o.w, o.c), d.pct, `Storage '${d.mp}' Usage Total: ${go(d.size)} Used: ${go(d.used)} (${d.pct.toFixed(2)}%) Free: ${go(d.size - d.used)} (${(100 - d.pct).toFixed(2)}%)`, `'used_${d.mp}'=${Math.round(d.used)}B;${o.w != null ? '0:' + Math.round(d.size * o.w / 100) : ''};${o.c != null ? '0:' + Math.round(d.size * o.c / 100) : ''};0;${Math.round(d.size)}`); }
    if (o.mode === 'interfaces') { const n = g('ifDescr').find(x => x.v === o.name); if (!n) return { st: 3, v: null, out: 'UNKNOWN: No entry found.', perf: '' }; const i = +n.oid.split('.').pop(), p = cartes(D).find(x => x.i === i); if (!p.up) return z(2, null, `Interface '${p.n}' Status : down (admin: ${p.adm === false ? 'down' : 'up'})`, ''); const vi = M.net(D, L.now, 'in', i), vo = M.net(D, L.now, 'out', i), b = x => { const m = x / 100 * p.sp; return m >= 1000 ? (m / 1000).toFixed(2) + 'Gb/s' : m.toFixed(2) + 'Mb/s'; }; return z(seuil(Math.max(vi, vo), o.w, o.c), Math.max(vi, vo), `Interface '${p.n}' Traffic In : ${b(vi)} (${vi.toFixed(2)}%), Traffic Out : ${b(vo)} (${vo.toFixed(2)}%)`, `'traffic_in'=${(vi / 100 * p.sp * 1e6).toFixed(2)}b/s;;;0;${p.sp * 1e6} 'traffic_out'=${(vo / 100 * p.sp * 1e6).toFixed(2)}b/s;;;0;${p.sp * 1e6}`); }
    return rien; },
};
// commandes : /usr/lib/nagios/plugins/check_* (monitoring-plugins)
const PLUG = '/usr/lib/nagios/plugins/'; X.PLUG = PLUG;
pkg('monitoring-plugins-basic', '2.4.0-3', 'Plugins for nagios compatible monitoring systems (basic)', [PLUG + 'check_ping', PLUG + 'check_http', PLUG + 'check_tcp', PLUG + 'check_disk', PLUG + 'check_load', PLUG + 'check_procs'], { size: 1900 });
X.PF['monitoring-plugins-basic'] = ({ D }) => { D('/usr/lib/nagios'); D('/usr/lib/nagios/plugins'); };
const sortie = (c, r, k, to) => { c.out(r.out + (r.perf ? '|' + r.perf : '') + '\n'); if (c.S) ev(c.L, 'sonde', { h: c.H.name, p: k, to, st: r.st, code: r.code || null }); return r.st; };
const argus = (c, k, a, allow) => { const f = {}; for (let i = 0; i < a.length; i++) { const m = /^-([a-zA-Z])(.*)$/.exec(a[i]); if (!m || !allow.includes(m[1])) { const l = /^--(\w+)(?:=(.*))?$/.exec(a[i]), map = { warning: 'w', critical: 'c', hostname: 'H', port: 'p', url: 'u', path: 'p' }; if (l && map[l[1]]) { f[map[l[1]]] = l[2] != null ? l[2] : a[++i]; continue; } c.out(`${k}: ${m ? `invalid option -- '${m[1]}'` : `Unknown argument - ${a[i]}`}\nUsage:\n${USE[k]}\n`); return null; } f[m[1]] = m[2] || a[++i]; } return f; };
const USE = { check_ping: ' check_ping -H <host_address> -w <wrta>,<wpl>% -c <crta>,<cpl>%\n [-p packets] [-t timeout] [-4|-6]', check_http: ' check_http -H <vhost> | -I <IP-address> [-u <uri>] [-p <port>]\n       [-w <warn time>] [-c <critical time>] [-t <timeout>]', check_tcp: ' check_tcp -H host -p port [-w <warning time>] [-c <critical time>]', check_disk: ' check_disk -w limit -c limit [-p path]', check_load: ' check_load [-r] -w WLOAD1,WLOAD5,WLOAD15 -c CLOAD1,CLOAD5,CLOAD15', check_procs: ' check_procs -w <range> -c <range> [-C command]' };
const cible = (c, k, n) => { if (!n) { c.out(`${k}: Could not parse arguments\nUsage:\n${USE[k]}\n`); return null; } const r = resolve(c.L, c.H, n); if (!r) { c.out(k === 'check_ping' ? `${k}: Invalid hostname/address - ${n}\nUsage:\n${USE[k]}\n` : 'Name or service not known\n'); return null; } return r.ip; };
C.check_ping = (c, a) => { if (!a.length || a[0] === '-h' || a[0] === '--help') { c.out(`Usage:\n${USE.check_ping}\n`); return 3; } const f = argus(c, 'check_ping', a, 'Hwcpt'); if (!f) return 3; const ip = cible(c, 'check_ping', f.H); if (!ip) return 3; const P = s => { const m = /^([\d.]+),(\d+)%?$/.exec(s || ''); return m ? [+m[1], +m[2]] : null; }, w = P(f.w), k = P(f.c); if (!w || !k) { c.out(`check_ping: ${!w ? 'Warning' : 'Critical'} threshold must be integer or percentage!\n\nUsage:\n${USE.check_ping}\n`); return 3; } const r = SONDE.ping(c.L, c.H, ip, { w, c: k }); return sortie(c, r, 'ping', nameOf(c.L, ip)); };
C.check_http = (c, a) => { if (!a.length || a[0] === '-h' || a[0] === '--help') { c.out(`Usage:\n${USE.check_http}\n`); return 3; } const f = argus(c, 'check_http', a, 'HIupwct'); if (!f) return 3; const ip = cible(c, 'check_http', f.I || f.H); if (!ip) return 3; const r = SONDE.http(c.L, c.H, ip, { host: f.H, uri: f.u, port: f.p ? +f.p : null, w: f.w != null ? +f.w : null, c: f.c != null ? +f.c : null }); return sortie(c, r, 'http', nameOf(c.L, ip)); };
C.check_tcp = (c, a) => { const f = argus(c, 'check_tcp', a, 'Hpwct'); if (!f) return 3; const ip = cible(c, 'check_tcp', f.H); if (!ip) return 3; if (!f.p) { c.out(`check_tcp: Port must be a positive integer\nUsage:\n${USE.check_tcp}\n`); return 3; } return sortie(c, SONDE.tcp(c.L, c.H, ip, { port: f.p, w: f.w != null ? +f.w : null, c: f.c != null ? +f.c : null }), 'tcp', nameOf(c.L, ip)); };
C.check_disk = (c, a) => { const f = argus(c, 'check_disk', a, 'wcp'); if (!f) return 3; const mp = f.p || '/', d = disques(c.H).find(x => x.mp === mp); if (!d) { c.out(`DISK CRITICAL - ${mp} is not accessible: No such file or directory\n`); return 2; } const L1 = s => /^\d+%$/.test(s || '') ? +s.slice(0, -1) : null, w = L1(f.w), k = L1(f.c); if (w == null || k == null) { c.out(`DISK UNKNOWN: Must specify a threshold value\nUsage:\n${USE.check_disk}\n`); return 3; } const free = 100 - d.pct, st = free < k ? 2 : free < w ? 1 : 0, mib = x => Math.round(x / 1048576); return sortie(c, { st, out: `DISK ${ETAT[st]} - free space: ${mp} ${mib(d.size - d.used)}MiB (${Math.round(free)}% inode=97%);`, perf: ` ${mp}=${mib(d.used)}MiB;${mib(d.size * (1 - w / 100))};${mib(d.size * (1 - k / 100))};0;${mib(d.size)}` }, 'disk', c.H.name); };
C.check_load = (c, a) => { const f = argus(c, 'check_load', a.filter(x => x !== '-r'), 'wc'); if (!f || !f.w || !f.c) { if (f) c.out(`check_load: Warning threshold must be float or float triplet!\n\nUsage:\n${USE.check_load}\n`); return 3; } const v = charge(c.H, c.L.now), w = f.w.split(',').map(Number), k = f.c.split(',').map(Number), st = Math.max(...v.map((x, i) => seuil(x, w[i], k[i]))); return sortie(c, { st, out: `LOAD ${ETAT[st]} - total load average: ${v.map(x => x.toFixed(2)).join(', ')}`, perf: v.map((x, i) => `load${[1, 5, 15][i]}=${x.toFixed(3)};${(w[i] || 0).toFixed(3)};${(k[i] || 0).toFixed(3)};0;`).join(' ') }, 'load', c.H.name); };
C.check_procs = (c, a) => { const f = argus(c, 'check_procs', a, 'wcC'); if (!f) return 3; const n = f.C ? c.H.procs.filter(p => p.comm === f.C).length : c.H.procs.length + 84, rg = s => { const m = /^(\d*):?(\d*)$/.exec(s || ''); return !s ? null : s.includes(':') ? [+(m[1] || 0), m[2] ? +m[2] : Infinity] : [0, +s]; }, w = rg(f.w), k = rg(f.c), hors = r => r && (n < r[0] || n > r[1]), st = hors(k) ? 2 : hors(w) ? 1 : 0; return sortie(c, { st, out: `PROCS ${ETAT[st]}: ${n} process${n > 1 ? 'es' : ''}${f.C ? ` with command name '${f.C}'` : ''}`, perf: `procs=${n};${f.w || ''};${f.c || ''};0;` }, 'procs', c.H.name); };
const dp = (n, s, fr) => doc(n, s, USE[n].trim().split('\n'), fr, [], 8);
dp('check_ping', 'check connection statistics for a remote host', 'check_ping teste si une machine répond. -H : la machine, -w et -c : les limites « avertissement » et « critique », en millisecondes et en % de paquets perdus.'); dp('check_http', 'tests the HTTP service on the specified host', 'check_http demande une vraie page web. -H : le nom du site, -w et -c : les limites en secondes.'); dp('check_tcp', 'tests TCP connections with the specified host', 'check_tcp frappe à un port TCP.'); dp('check_disk', 'checks the amount of used disk space', 'check_disk regarde la place libre de cette machine. Attention : ses limites comptent la place libre, pas la place prise.'); dp('check_load', 'tests the current system load average', 'check_load lit la charge de cette machine.'); dp('check_procs', 'checks all processes and generates WARNING or CRITICAL states', 'check_procs compte les programmes qui tournent. -C : seulement ceux de ce nom.');
})(typeof window !== 'undefined' ? window : globalThis);
